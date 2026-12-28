"""再生のときに裾をパンツの外へ押し出すための、距離と骨の重みの格子。

足を床に留める処理で、腿の向きは収録から 6 度ほど変わる。計算した布はその変化を知らないので、
描く前に粗い布の頂点だけを押し出す。index.ts も同じ手順で動く。
"""

import numpy as np
import pose
from measure import signed
from scipy.spatial import cKDTree

LOW, SIZE, STEP = np.array([-0.25, 0.64, -0.21]), np.array([51, 40, 46]), 0.01
# 距離 1 目盛りの長さ（m）
UNIT = 0.0005
# 押す量の上限と、押すのをやめる深さ（m）。腿のあいだでは左右どちらの腿とも読め、深さが 1 コマで大きく変わる
MOST, STOP = 0.02, 0.05
THIGHS = [pose.NAMES.index(n) for n in ("thigh_l", "thigh_r")]
PELVIS = pose.NAMES.index("pelvis")


def bake(M):
    """格子 (Z,Y,X,3)。距離、左腿の重み、右腿の重み。残りの重みは腰とみなす"""
    z, y, x = np.meshgrid(*(np.arange(n) for n in SIZE[::-1]), indexing="ij")
    p = np.stack([x, y, z], -1).reshape(-1, 3) * STEP + LOW
    v = M["pants_v"].astype(float)
    d = np.clip(np.round(signed(p, v, M["pants_f"]) / UNIT), -127, 127)
    gap, near = cKDTree(v).query(p, k=6)
    k = 1 / (gap + 0.005) ** 2
    w = (M["pants_w"][near][..., THIGHS] * k[..., None]).sum(1) / k.sum(1, keepdims=True)
    return np.concatenate([d[:, None], np.round(w * 127)], 1).astype(np.int8).reshape(*SIZE[::-1], 3)


def read(grid, q):
    f = np.clip((q - LOW) / STEP, 0, SIZE - 1.001)
    i = f.astype(int)
    t = f - i
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2])
        k = np.where(o, t, 1 - t).prod(1)
        a = i + o
        out = out + grid[a[:, 2], a[:, 1], a[:, 0]] * k[:, None]
    return out * [UNIT, 1 / 127, 1 / 127]


def rows(M):
    """押し出す頂点（袖とフードを除く、腰から下）"""
    r = M["rest"]
    return np.nonzero((np.arange(len(r)) < int(M["jacket"])) & (abs(r[:, 0]) < 0.235) & (r[:, 1] < 1.0))[0]


def push(grid, M, at, D, R, T, margin=0.01, amount=1.0):
    """差 D (V,3) を、骨の姿勢 R, T のパンツの外へ直して返す"""
    A, b = pose.blend(R, T, M["w"][at])
    p = np.einsum("vab,vb->va", A, M["v"][at] + D[at]) + b
    J = [PELVIS, *THIGHS]
    q = np.einsum("ba,vb->va", R[PELVIS], p - T[PELVIS])
    for _ in range(3):
        g = read(grid, q)
        w = np.stack([1 - g[:, 1] - g[:, 2], g[:, 1], g[:, 2]], 1)
        B, c = np.einsum("vj,jab->vab", w, R[J]), w @ T[J]
        q = np.linalg.solve(B, (p - c)[..., None])[..., 0]
    d = read(grid, q)[:, 0]
    e = STEP * 0.75
    n = np.stack([read(grid, q + o)[:, 0] - read(grid, q - o)[:, 0] for o in np.eye(3) * e], 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    # 格子の外は触れていない
    inside = ((q > LOW) & (q < LOW + (SIZE - 1) * STEP)).all(1)
    move = np.maximum(0, margin - d)
    move = np.minimum(move, MOST * np.clip((STOP - move) / (STOP - MOST), 0, 1))
    move = np.where(inside, move, 0) * min(1, amount * 3)
    out = D.copy()
    out[at] += np.linalg.solve(A, np.einsum("vab,vb->va", B, n * move[:, None])[..., None])[..., 0]
    return out, move
