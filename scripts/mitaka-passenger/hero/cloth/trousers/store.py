# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算したズボンを、骨の動きを除いた差に直し、主成分で圧縮して書き出す。圧縮の前後の誤差も測る。

    uv run store.py <主成分の数> <書き出し先。- なら書き出さない> <計算の名前>... [--check 32,64]

形式は上着の ../pack.py と同じで、読む側も同じ next/cloth/library.ts。押し出しの表は空にする。
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envelope
import pose
from pack import RATE, coarse, components, load, quantize, report
from run import ease

# 曲げた膝の裏の横線と、外側の角を弱める。膝の骨から上下に near（m）までは布の形を keep 倍にし、far（m）で元に戻す
KNEE = dict(keep=0.4, near=0.05, far=0.11)
# 裾が反対の足に押されて上がる収録では、膝下の下半分を骨だけの形にする。コマごとに切り替えると裾が動いて見えるので、
# 計算した範囲の全体で決める。裾の下から edge（m）の頂点が脛の向きに上がった量の、中央値が middle（mm）を超えるか、
# 上位 5% が top（mm）を time 秒以上続けて超えたら当てはまる。初期姿勢の高さが low（m）より下を戻し、high へ向けて布の形を残す
RAISED = dict(edge=0.03, middle=50, top=35, time=0.3, low=0.30, high=0.45)


def knee_share(M):
    """頂点ごとの、膝で布の形を残す割合"""
    y = [pose.REST[pose.NAMES.index(f"calf_{s}")][1] for s in "lr"]
    far = abs(M["v"][:, 1] - np.where(M["v"][:, 0] > 0, *y))
    return KNEE["keep"] + (1 - KNEE["keep"]) * ease((far - KNEE["near"]) / (KNEE["far"] - KNEE["near"]))


def raised(M, t):
    """裾が上がった量。左右の、中央値の最大（mm）と、上位 5% が続けて上がっている時間の最大（秒）"""
    v, out = M["v"], []
    low = np.nonzero(v[:, 1] < v[:, 1].min() + RAISED["edge"])[0]
    for s, on in (("l", v[low, 0] > 0), ("r", v[low, 0] <= 0)):
        k = low[on]
        d = t["x"][:, k] - pose.skin(v[k], M["w"][k], t["R"], t["T"])
        up = np.einsum("fvb,fb->fv", d, t["R"][:, pose.NAMES.index(f"calf_{s}"), :, 1]) * 1000
        run = most = 0
        for over in np.percentile(up, 95, 1) > RAISED["top"]:
            run = run + 1 if over else 0
            most = max(most, run)
        out.append((np.median(up, 1).max(), most / pose.FPS))
    return np.max(out, 0)


def shown(M, D, R, T):
    """差 D (F,V,3) を着せた表示用の頂点。next/cloth/dress.ts と同じ手順"""
    out = np.empty((len(D), len(M["show"]), 3))
    for f in range(len(D)):
        plain, x, _ = envelope.wear(M, None, None, D[f], R[f], T[f], 0)
        out[f] = envelope.dress(M, plain, x, R[f], T[f])
    return out


if __name__ == "__main__":
    args, check = sys.argv[1:], []
    if "--check" in args:
        k = args.index("--check")
        check = [int(v) for v in args[k + 1].split(",")]
        args = args[:k] + args[k + 2 :]
    top, folder, *names = args
    top = int(top)
    with np.load(pose.WORK / f"sim-{names[0]}.npz") as S:
        M = dict(np.load(pose.WORK / f"{S['mesh']}.npz"))
    V, y = len(M["v"]), np.where(M["above"], 1, M["rest"][M["bind_i"][:, 0], 1])
    region = {"動く所": y < 0.72, "膝": (y > 0.38) & (y < 0.6), "裾": y < 0.15}
    # 全部のコマを持つと、110 本では 20 GB を超える。1 本ずつ読み、残すコマだけを取り出す
    takes, share = [], knee_share(M).astype(np.float32)[:, None]
    hem = ease((M["v"][:, 1] - RAISED["low"]) / (RAISED["high"] - RAISED["low"])).astype(np.float32)[:, None]
    for name in names:
        t = load(name)
        takes.append(t)
        middle, long = raised(M, t)
        D = (pose.unskin(t.pop("x"), M["w"], t["R"], t["T"]) - M["v"]).astype(np.float32) * share
        if middle > RAISED["middle"] or long >= RAISED["time"]:
            print(f"裾を骨だけの形に戻す: {name}（中央値 {middle:.0f} mm、上位 5% が {long:.2f} 秒）")
            D *= hem
        n = int(np.floor(round((t["at"][-1] - t["at"][0]) * RATE, 4))) + 1
        t["grid"] = t["at"][0] + np.arange(n) / RATE
        f = np.interp(t["grid"], t["at"], np.arange(len(t["at"])))
        i = np.minimum(f.astype(int), len(t["at"]) - 2)
        g = (f - i)[:, None, None].astype(np.float32)
        t["K"] = D[i] * (1 - g) + D[i + 1] * g
        # 誤差は 7 コマおきに見る。保存したコマと、その間のコマの両方が入る
        t["q"] = np.arange(0, len(t["at"]), 7)
        t["D"] = D[t["q"]]
    A = np.concatenate([t.pop("K") for t in takes]).reshape(-1, V * 3)
    print(f"{len(takes)} 本、{len(A)} コマ（{len(A) / RATE:.1f} 秒）、{V} 頂点")
    mean, basis, coef = components(A, max([top, *check]))

    def pack(K):
        K = min(K, len(basis))
        qb, sb = quantize(basis[:K], 8, 1)
        return (*quantize(mean, 16), qb, sb, *coarse(coef[:, :K], qb * sb))

    def unpack(p):
        qm, sm, qb, sb, qc, sc = p
        return qm * sm + (qc * sc) @ (qb * sb)

    def error(rows):
        es, k = [], 0
        for t in takes:
            q, n = t["q"], len(t["grid"])
            D = rows[k : k + n].reshape(n, V, 3)
            k += n
            # 読む側は 30 コマ/秒の間を直線でつなぐ
            f = np.clip((t["at"][q] - t["grid"][0]) * RATE, 0, n - 1)
            i = np.minimum(f.astype(int), n - 2)
            g = (f - i)[:, None, None]
            a, b = (shown(M, d, t["R"][q], t["T"][q]) for d in (t["D"], D[i] * (1 - g) + D[i + 1] * g))
            es.append(np.linalg.norm(a - b, axis=2).astype(np.float32))
        return np.concatenate(es)

    for K in check:
        p = pack(K)
        size = len(gzip.compress(b"".join(q.tobytes() for q in p[::2]), 9))
        report(f"主成分 {len(p[2])} 個、gzip {size / 1e6:.2f} MB", error(unpack(p)), region)
    if folder == "-":
        sys.exit()
    p = pack(top)
    qm, sm, qb, sb, qc, sc = p
    report(f"書き出す形、主成分 {len(qb)} 個", error(unpack(p)), region)
    # 多いほうから 6 本の骨だけを使う
    each = 6
    j = np.argsort(-M["w"], axis=1)[:, :each]
    w = np.take_along_axis(M["w"], j, 1)
    none = np.zeros(0, "<f4")
    blocks = dict(
        mean=qm,
        coef=qc,
        rest=M["v"].astype("<f4"),
        tris=M["tris"].astype("<u2"),
        bind=M["bind_i"].astype("<u2"),
        share=np.round(M["bind_b"][:, 1:] * 65535).astype("<u2"),
        basis=qb,
        joints=j.astype(np.uint8),
        weights=np.round(w / w.sum(1, keepdims=True) * 65535).astype("<u2"),
        # 上着と違い、押し出す頂点は無い
        **{k: none for k in ("edge", "lean", "pants", "pantsJoints", "pantsWeights")},
    )
    # 4 の倍数の長さに切り上げて、読む側で型付き配列をそのまま重ねられるようにする
    raw, at = b"", {}
    for k, a in blocks.items():
        b = np.ascontiguousarray(a).tobytes()
        at[k] = [len(raw), int(a.size)]
        raw += b + b"\0" * (-len(b) % 4)
    clips, k = [], 0
    for t in takes:
        clips.append(dict(id=t["opt"]["clip"], mirrored=bool(t["opt"].get("mirrored")), start=round(float(t["grid"][0]), 4), first=k, frames=len(t["grid"])))  # fmt: skip
        k += len(t["grid"])
    info = dict(rate=RATE, verts=V, shown=len(M["show"]), components=len(qb), mean=float(sm), basis=[float(v) for v in sb.ravel()], coef=[float(v) for v in sc.ravel()], parts=at, clips=clips)  # fmt: skip
    # 押し出しは使わないが、読む側が骨の名前と数をここから取る
    e = envelope
    info["hull"] = dict(turns=e.TURNS, steps=e.STEPS, low=e.LOW, high=e.HIGH, axis=e.AXIS, slope=e.SLOPE, reach=e.REACH, flat=e.FLAT, again=e.AGAIN, each=each, names=pose.NAMES)  # fmt: skip
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "cloth.bin.gzip").write_bytes(gzip.compress(raw, 9, mtime=0))
    (folder / "cloth.json").write_text(json.dumps(info, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"書き出し {len(raw) / 1e6:.2f} MB、gzip {(folder / 'cloth.bin.gzip').stat().st_size / 1e6:.2f} MB")
