# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""表示用の頂点がパンツの中に入った数を、骨だけ、計算したまま、圧縮したあとの順に数える。

    uv run through.py <布のフォルダ> <計算の名前>...
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pose
from measure import signed
from pack import direct, load, shown
from replay import Cloth

if __name__ == "__main__":
    folder, *names = sys.argv[1:]
    cloth = Cloth(folder)
    takes = [load(n) for n in names]
    M = dict(np.load(pose.WORK / f"{takes[0]['mesh']}.npz"))
    V = len(M["v"])
    for t in takes:
        t["D"] = pose.unskin(t["x"], M["w"], t["R"], t["T"]) - M["v"]
    low = np.nonzero((M["show"][:, 1] < 1.0) & (abs(M["show"][:, 0]) < 0.24))[0]
    # 表の面だけを数える。折り返しの裏は、もともとパンツに近い
    p = M["show"][M["show_f"]]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    N = np.zeros_like(M["show"])
    for k in range(3):
        np.add.at(N, M["show_f"][:, k], n)
    face = (N[low] * (M["show"][low] * [1, 0, 1])).sum(1) > 0
    off = np.linalg.norm(M["show"] - (M["v"][M["bind_i"]] * M["bind_b"][:, :, None]).sum(1), axis=1)
    print("表示用の形と粗い布の隔たり mm（裾まわり）", np.percentile(off[low] * 1000, [50, 90, 99]).round(1))
    for t in takes:
        q = np.arange(0, len(t["at"]), 7)
        D = t["D"][q]
        clip = lambda i: dict(id=t["opt"]["clip"], mirrored=bool(t["opt"].get("mirrored")), time=t["at"][i])
        back = np.array([cloth.shape(cloth.at(clip(i)), 1) for i in q])
        R, T = t["R"][q], t["T"][q]
        ways = {
            "骨だけ": pose.skin(M["show"], M["show_w"], R, T),
            "計算したまま": direct(M, t["x"][q], R, T),
            "骨へ戻して足す": shown(M, D, R, T),
            "書き出した布": shown(M, back, R, T),
        }
        pants = pose.skin(M["check_v"], M["check_w"], R, T).astype(float)
        print(t["name"])
        for k, x in ways.items():
            g = np.array([signed(x[f][low].astype(float), pants[f], M["check_f"]) for f in range(len(q))]) * 1000
            bad = g < -0.5
            print(f"    {k}: 表 {100 * bad[:, face].mean():.2f}%（多いコマ {100 * bad[:, face].mean(1).max():.1f}%）、裏 {100 * bad[:, ~face].mean():.2f}%、最も深い所 {max(0, -g.min()):.1f} mm")
