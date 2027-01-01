# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算したズボンを、同じ収録で計算した上着と重ね、交差の数を骨だけのズボンと比べる。

    uv run over.py <上着の計算と布があるフォルダ> <ズボンの計算>=<上着の計算>...

上着は、骨だけで動くズボンに合わせて計算した粗い布で、ページで行う押し出しは入っていない。
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pose
from check import flat, library, pierce
from count import show, sides

EVERY = 4


def measure(job):
    folder, name, other = job
    lib, folder = library(), Path(folder)
    S, C = np.load(pose.WORK / f"sim-{name}.npz"), np.load(folder / f"sim-{other}.npz")
    M, G = dict(np.load(pose.WORK / f"{S['mesh']}.npz")), np.load(folder / f"{C['mesh']}.npz")
    a, b = (json.loads(str(k["options"])) for k in (S, C))
    if (a.get("clip"), bool(a.get("mirrored"))) != (b.get("clip"), bool(b.get("mirrored"))):
        raise SystemExit(f"{name} と {other} は、収録か左右反転が違います")
    part = np.nonzero((M["show"][:, 1] > 0.45) & (M["show"][:, 1] < 0.85))[0]
    new = np.full(len(M["show"]), -1)
    new[part] = np.arange(len(part))
    f = new[M["show_f"]]
    a, b = f[(f >= 0).all(1)], G["tris"] + len(part)
    b = b[G["rest"][G["tris"], 1].max(1) < 1.05]
    tri = flat(np.concatenate([a, b]), np.int32)
    edge = np.concatenate([sides(a), sides(b)]).astype(np.int32)
    rows, at = [], []
    for i in range(pose.LEAD, len(S["at"]), EVERY):
        # 計算の始まりが違っても、収録の同じ時刻どうしを重ねる
        k = pose.LEAD + int(np.abs(C["at"][pose.LEAD :] - S["at"][i]).argmin())
        if abs(C["at"][k] - S["at"][i]) > 0.01:
            continue
        R, T, x = S["R"][i], S["T"][i], S["x"][i].astype(float)
        # 進む距離は計算の始まりで変わるので、腰の骨でそろえる
        j = pose.NAMES.index("pelvis")
        turn = R[j] @ C["R"][k][j].T
        origin = lambda R, T: R[j] @ pose.REST[j] + T[j]
        coat = (C["x"][k] - origin(C["R"][k], C["T"][k])) @ turn.T + origin(R, T)
        bone = pose.skin(M["v"], M["w"], R[None], T[None])[0].astype(float)
        row = []
        for p in (bone, x):
            P = pierce(lib, np.concatenate([show(M, p, bone, R, T)[part], coat]), edge, tri, 60000)
            row.append(((edge[P[:, 0], 0] < len(part)) != (tri[P[:, 1], 0] < len(part))).sum())
        rows.append(row)
        at.append(i)
    return name, np.array(at), np.array(rows)


if __name__ == "__main__":
    folder, *pairs = sys.argv[1:]
    library()
    with ProcessPoolExecutor(6) as pool:
        for name, at, rows in pool.map(measure, [(folder, *p.split("=")) for p in pairs]):
            if not len(rows):
                print(f"{name}: 重なる時刻がありません")
                continue
            say = lambda v: f"平均 {v.mean():.1f} 組、最多 {v.max()} 組（{at[v.argmax()]} コマ目）"
            print(f"{name}: {len(at)} コマ。骨だけのズボン {say(rows[:, 0])}。計算したズボン {say(rows[:, 1])}")
