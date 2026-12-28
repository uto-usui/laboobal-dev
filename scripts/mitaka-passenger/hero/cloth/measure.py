# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算した布の、裾の長さ、縮み、体への突き抜けを測る。

    uv run measure.py <計算の名前>...
"""

import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pose

pct = lambda v, *q: " / ".join(f"{a:.1f}" for a in np.percentile(v, q))


def loop(quads, inside):
    """inside の頂点だけを通る縁の辺"""
    count = {}
    for q in quads.tolist():
        q = [i for i in q if i >= 0]
        for a, b in zip(q, q[1:] + q[:1]):
            k = (min(a, b), max(a, b))
            count[k] = count.get(k, 0) + 1
    e = np.array([k for k, n in count.items() if n == 1])
    return e[inside[e].all(1)]


def rim(f):
    """切り口の縁にある頂点"""
    e, n = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0, return_counts=True)
    return np.unique(e[n == 1])


def signed(p, v, f):
    """面 (v, f) の外側を正とした距離（m）。近い面の法線で内外を決める。切り口の先にある点は外とみなす"""
    edge = np.isin(f, rim(f))
    c = v[f]
    n = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    _, near = cKDTree(c.mean(1)).query(p, k=12)
    a, b, d = (c[near][:, :, k] for k in range(3))
    q, best = p[:, None], None
    ab, ac, ap = b - a, d - a, q - a
    d1, d2 = (ab * ap).sum(-1), (ac * ap).sum(-1)
    aa, bb, cc = (ab * ab).sum(-1), (ab * ac).sum(-1), (ac * ac).sum(-1)
    det = np.maximum(aa * cc - bb * bb, 1e-18)
    s, t = (cc * d1 - bb * d2) / det, (aa * d2 - bb * d1) / det
    inside = (s >= 0) & (t >= 0) & (s + t <= 1)
    points = [a + ab * s[..., None] + ac * t[..., None]]
    share = [np.stack([1 - s - t, s, t], -1)]
    for (o, e), (i, j) in (((a, b), (0, 1)), ((a, d), (0, 2)), ((b, d), (1, 2))):
        k = np.clip(((q - o) * (e - o)).sum(-1) / np.maximum(((e - o) ** 2).sum(-1), 1e-18), 0, 1)
        points.append(o + (e - o) * k[..., None])
        w = np.zeros((*k.shape, 3))
        w[..., i], w[..., j] = 1 - k, k
        share.append(w)
    dist = np.stack([np.linalg.norm(q - r, axis=-1) for r in points], -1)
    dist[..., 0] = np.where(inside, dist[..., 0], np.inf)
    k = dist.reshape(len(p), -1).argmin(1)
    r = np.stack(points, 2).reshape(len(p), -1, 3)[np.arange(len(p)), k]
    face = near[np.arange(len(p)), k // 4]
    nn = n[face]
    gap = np.linalg.norm(p - r, axis=1)
    along = ((p - r) * nn).sum(1)
    # いちばん近いのが切り口の辺か頂点なら、面の先へ外れている
    use = np.stack(share, 2).reshape(len(p), -1, 3)[np.arange(len(p)), k] > 1e-6
    past = (k % 4 > 0) & (edge[face] | ~use).all(1)
    return np.where((along < 0) & (-along > 0.5 * gap) & ~past, -gap, gap)


def main(name):
    S = np.load(pose.WORK / f"sim-{name}.npz")
    M = np.load(pose.WORK / f"{S['mesh']}.npz")
    x, rest, J = S["x"], M["rest"], int(M["jacket"])
    first = pose.LEAD if "\"clip\"" in str(S["options"]) else 0
    span = range(first, len(x), 3)
    hem = loop(M["quads"], (M["g_hem"] > 0.5) & (np.arange(len(rest)) < J))
    size = lambda p, e: np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    base = size(rest, hem).sum()
    ratio = [100 * size(x[f], hem).sum() / base for f in span]
    print(f"\n{name}: {len(x) / float(S['seconds']):.2f} コマ/秒、測ったコマ {len(ratio)}")
    print(f"  裾の長さ 裁断 {base * 100:.1f} cm、初め {size(x[0], hem).sum() * 100:.1f} cm、動きの中 最小 {min(ratio):.1f}% 最大 {max(ratio):.1f}%")
    q = M["tris"]
    q = q[(q < J).all(1)]
    e = np.unique(np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]), 1), axis=0)
    r0 = size(rest, e)
    stretch = np.concatenate([size(x[f], e) / r0 for f in span])
    print(f"  辺の伸び（裁断との比 %）1/50/99 パーセント点 {pct(stretch * 100, 1, 50, 99)}、最大 {stretch.max() * 100:.0f}")
    # 背中の中心で、襟ぐりから裾までの高さ。裾が持ち上がると減る
    mid = (abs(rest[:, 0]) < 0.03) & (rest[:, 2] < 0) & (np.arange(len(rest)) < J)
    low = mid & (rest[:, 1] < 0.81)
    top = mid & (rest[:, 1] > 1.36)
    drop = lambda p: (p[top, 1].mean() - p[low, 1].mean()) * 100
    d = [drop(x[f]) for f in span]
    print(f"  背中の丈 裁断 {drop(rest):.1f} cm、初め {drop(x[0]):.1f} cm、動きの中 {min(d):.1f}〜{max(d):.1f} cm")
    for tag in ("body", "check"):
        far = []
        for f in range(first, len(x), 6):
            b = pose.skin(M[f"{tag}_v"], M[f"{tag}_w"], S["R"][f : f + 1], S["T"][f : f + 1])[0]
            g = signed(x[f][:J].astype(float), b.astype(float), M[f"{tag}_f"])
            far.append(g)
        far = np.array(far) * 1000
        bad = far < -1
        worst = far.min()
        k = np.unravel_index(far.argmin(), far.shape)
        deep = f"（裁断座標 {rest[k[1]].round(2).tolist()}、{first + 6 * k[0]} コマ目）" if worst < -1 else ""
        print(f"  {'体' if tag == 'body' else 'パンツ'}の内側に 1 mm 以上入った頂点 平均 {100 * bad.mean():.2f}%、最も多いコマ {100 * bad.mean(1).max():.2f}%、最も深い所 {max(0, -worst):.1f} mm{deep}")


if __name__ == "__main__":
    for n in sys.argv[1:]:
        main(n)
