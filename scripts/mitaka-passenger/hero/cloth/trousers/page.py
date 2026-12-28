# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""../record.mjs が書き出したページの姿勢に、書き出したズボンを着せて、靴と靴下の突き抜けと形の飛びを数える。

    uv run page.py <布のフォルダ> <布の名前> <record.mjs の出力>...

足を床に留めたあとの姿勢なので、計算したときの姿勢とは脚の向きが違う。
布の骨の重み、三角形、表示用の頂点との対応は、画面と同じく、書き出したファイルから読む。
着せた形は .work/cloth/sim-page-<出力の名前>.npz に残すので、draw.py で描ける。
"""

import gzip
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envelope
import pose
from check import flat, library, pierce
from count import Feet, sides, swaps
from replay import Cloth, bones

EVERY = 3
BONES = "thigh", "calf", "foot"


def stored(folder, M):
    """M の布の側を、書き出したファイルの値に入れ替える"""
    info = json.loads((Path(folder) / "cloth.json").read_text())
    raw = gzip.decompress((Path(folder) / "cloth.bin.gzip").read_bytes())
    get = lambda k, t: np.frombuffer(raw, t, info["parts"][k][1], info["parts"][k][0])
    each, names = info["hull"]["each"], info["hull"]["names"]
    j, w = get("joints", np.uint8).reshape(-1, each), get("weights", "<u2").reshape(-1, each) / 65535
    full = np.zeros((info["verts"], len(names)))
    np.add.at(full, (np.arange(len(j))[:, None], j), w)
    share = get("share", "<u2").reshape(-1, 2) / 65535
    return M | dict(
        v=get("rest", "<f4").reshape(-1, 3),
        w=full[:, [names.index(n) for n in pose.NAMES]],
        tris=get("tris", "<u2").reshape(-1, 3).astype(np.int32),
        bind_i=get("bind", "<u2").reshape(-1, 3).astype(int),
        bind_b=np.concatenate([1 - share.sum(1, keepdims=True), share], 1),
    )


def key(f):
    return "今の足運び" if f["fallback"] else (f["current"]["id"], f["current"]["mirrored"]) if f["current"] else None


def turned(rec, R):
    """腿、脛、足の向きが、今の収録の同じ時刻から何度変わったか（コマ、6 本）。体の向きの差は腰で除く"""
    out, cache = np.full((len(R), 6), np.nan), {}
    names = [f"{b}_{s}" for b in BONES for s in "lr"]
    at, pel = [pose.NAMES.index(n) for n in names], pose.NAMES.index("pelvis")
    for i, f in enumerate(rec["frames"]):
        c = f["current"]
        if f["fallback"] or not c or f["blend"] < 0.99:
            continue
        k = c["id"], c["mirrored"]
        if k not in cache:
            cache[k] = pose.clip(*k)
        G, _ = pose.world(pose.sample(cache[k], np.array([c["time"]])))
        a, b = (np.einsum("ba,jbc->jac", X[pel], X[at]) for X in (R[i], G[0]))
        cos = (np.einsum("jab,jab->j", a, b) - 1) / 2
        out[i] = np.degrees(np.arccos(np.clip(cos, -1, 1)))
    return out, names


def measure(job):
    folder, mesh, path = job
    lib, cloth = library(), Cloth(folder)
    M, rec = stored(folder, dict(np.load(pose.WORK / f"{mesh}.npz"))), json.loads(Path(path).read_text())
    R, T = bones(rec)
    coef, amount = cloth.play(rec["frames"])
    D = np.array([cloth.shape(c, a) for c, a in zip(coef, amount)], np.float32)
    worn = [envelope.wear(M, None, None, D[f], R[f], T[f], 0)[1] for f in range(len(R))]
    np.savez(pose.WORK / f"sim-page-{Path(path).stem}.npz", x=np.array(worn, np.float32), at=np.arange(len(R)) / 60, R=R, T=T, mesh=mesh, options="{}")
    lines = [
        f"\n{Path(path).stem}: {len(R)} コマ。今の足運び {cloth.legacy}、布が無い {cloth.missing}、計算した範囲の外 {cloth.outside}、"
        f"布が全部は効いていない {(amount < 1).sum()}"
    ]
    turn, names = turned(rec, R)
    for k in range(0, 6, 2):
        q = turn[:, k : k + 2]
        if np.isfinite(q).any():
            i = np.unravel_index(np.nanargmax(q), q.shape)
            lines.append(f"  収録からの向きの変化（切り替えがほぼ終わった {np.isfinite(turn[:, 0]).sum()} コマ） {names[k][:-2]}: 平均 {np.nanmean(q):.1f} 度、最大 {q[i]:.1f} 度（{i[0]} コマ目、{'左右'[i[1]]}）")
    look = np.arange(0, len(R), EVERY)
    feet, t = Feet(M), flat(M["tris"], np.int32)
    e = sides(t)
    for name, on in (("今のズボン", 0), ("布", 1)):
        rows = []
        for f in look:
            plain, x, _ = envelope.wear(M, None, None, on * D[f], R[f], T[f], 0)
            deep, cross = feet.look(envelope.dress(M, plain, x, R[f], T[f]), R[f], T[f])
            P = pierce(lib, x, e, t)
            rows.append([(deep > 1).sum(), deep.max(), cross, *swaps(M["rest"], e, t, P)])
        rows = np.array(rows, float)
        say = lambda k, u: f"平均 {rows[:, k].mean():.1f}{u}、最悪 {rows[:, k].max():.1f}{u}（{look[rows[:, k].argmax()]} コマ目）"
        lines += [
            f"  {name}: 靴と靴下に 1 mm より深く入った裾の頂点（{len(feet.low)} 個のうち） {say(0, ' 個')}",
            f"    深さ {say(1, ' mm')}",
            f"    靴、靴下と布の交差 {say(2, ' 組')}",
            f"    左右の脚の入れ違い {say(3, ' 組')}",
            f"    股をまたぐ面や辺の入れ違い {say(4, ' 組')}",
        ]
    v = np.linalg.norm(np.diff(D, axis=0), axis=2) * 1000
    F = rec["frames"]
    cut = [i for i in range(1, len(F)) if key(F[i]) != key(F[i - 1]) or F[i]["blend"] < F[i - 1]["blend"]]
    near = np.zeros(len(v), bool)
    for i in cut:
        near[max(0, i - 1) : i + 12] = True
    q = lambda a: f"平均 {a.mean():.1f}、上位 1% {np.percentile(a, 99):.1f}、最大 {a.max():.0f} mm" if a.size else "なし"
    lines.append(f"  1 コマの動き（骨に対して）: 切り替えのあと 0.2 秒 {q(v[near])}。それ以外 {q(v[~near])}。切り替え {len(cut)} 回")
    return "\n".join(lines)


if __name__ == "__main__":
    folder, mesh, *paths = sys.argv[1:]
    library()
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(measure, [(folder, mesh, p) for p in paths]):
            print(line)
