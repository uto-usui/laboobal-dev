# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy"]
# ///
"""計算した布どうしを、収録の同じ時刻で比べる。再生速度を変えたときに、1 倍の布を当ててよいかを見る。

    uv run compare.py <基準の計算> <比べる計算>...
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pose


def parts(M):
    """見た目の部位。裁断した形の座標で分ける"""
    r, jacket = M["rest"], np.arange(len(M["rest"])) < int(M["jacket"])
    arm = jacket & (abs(r[:, 0]) > 0.235)
    low = jacket & ~arm & (r[:, 1] < 1.0)
    return {
        "全体": np.ones(len(r), bool),
        "裾まわり": low,
        "袖": arm,
        "背中と胸": jacket & ~arm & ~low,
        "フード": ~jacket,
    }


def on_clip(S, at):
    """収録の時刻 at の布。骨に対する差で持ち、体の位置の違いは入れない"""
    M = np.load(pose.WORK / f"{S['mesh']}.npz")
    k = pose.LEAD
    d = pose.unskin(S["x"][k:].astype(float), M["w"], S["R"][k:], S["T"][k:])
    f = np.clip(np.interp(at, S["at"][k:], np.arange(len(d))), 0, len(d) - 1)
    i = np.minimum(f.astype(int), len(d) - 2)
    t = (f - i)[:, None, None]
    return d[i] * (1 - t) + d[i + 1] * t


def line(name, e):
    q = np.percentile(e, [50, 99])
    print(f"    {name}: 平均 {e.mean():.1f}、中央値 {q[0]:.1f}、上位 1% {q[1]:.1f}、最大 {e.max():.1f} mm")


if __name__ == "__main__":
    base, *names = sys.argv[1:]
    A = np.load(pose.WORK / f"sim-{base}.npz")
    M = np.load(pose.WORK / f"{A['mesh']}.npz")
    # 助走の影響が残る先頭 0.5 秒は除く
    end = float(A["at"][-1])
    at = np.arange(0.5, end, 1 / 60)
    a = on_clip(A, at)
    still = a.mean(0)
    print(f"{base} の揺れの大きさ（平均の形からの離れ）")
    for k, q in parts(M).items():
        line(k, np.linalg.norm(a - still, axis=2)[:, q] * 1000)
    for n in names:
        b = on_clip(np.load(pose.WORK / f"sim-{n}.npz"), at)
        print(f"{n} と {base} の差")
        for k, q in parts(M).items():
            line(k, np.linalg.norm(b - a, axis=2)[:, q] * 1000)
        # 何秒ずらすと、いちばん合うか
        lag = [(np.linalg.norm(on_clip(np.load(pose.WORK / f"sim-{n}.npz"), at + s)[10:-10] - a[10:-10], axis=2).mean(), s) for s in np.arange(-6, 7) / 60]
        print(f"    いちばん合うずれ {min(lag)[1] * 1000:.0f} ミリ秒（平均 {min(lag)[0] * 1000:.1f} mm）")
