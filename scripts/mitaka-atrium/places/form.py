"""厚みを持つ成形板と、曲げ半径を指定した管の共通部品。"""

from math import acos, ceil, cos, pi, tan

import numpy as np
from workshop import m, unit


def elbow(
    mat, points, axis, rounding, radius=0.017, sides=48, section=None, accuracy=0.000031
):
    # 曲げ部の接線を直線につなぎ、曲がり角の外周を基準に分割する。
    pts = np.asarray(points)
    path = [pts[0]]
    vec = [unit(pts[1] - pts[0])]
    drift = 0.0
    for before, knee, after in zip(pts, pts[1:], pts[2:]):
        a = unit(knee - before)
        b = unit(after - knee)
        angle = acos(np.clip(a @ b, -1, 1))
        if angle < 0.0001:
            continue
        bend = min(
            rounding,
            0.457
            * min(np.linalg.norm(knee - before), np.linalg.norm(after - knee))
            / tan(angle / 2),
        )
        assert bend > radius, (mat, bend, radius)
        p = knee - bend * tan(angle / 2) * a
        off = unit(b - a * (a @ b))
        count = max(8, ceil(angle / (2 * acos(1 - accuracy / (bend + radius)))))
        t = np.linspace(0, angle, count + 1)[:, None]
        drift = max(drift, (bend + radius) * (1 - cos(angle / (2 * count))))
        path.extend(p + bend * (np.sin(t) * a + (1 - np.cos(t)) * off))
        vec.extend(np.cos(t) * a + np.sin(t) * off)
    path.append(pts[-1])
    vec.append(unit(pts[-1] - pts[-2]))
    m.sweep(
        mat,
        path,
        vec,
        axis,
        section or m.round_section(radius, sides),
        0.00128,
        path_error=drift,
        uv_scale=1.25,
    )


def normals(p):
    return unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))


def skin(mat, p, n=None, uv=None, tint=1.0, reverse=False, mask=None):
    n = normals(p) if n is None else n
    tri = m.grid(*p.shape[:2])
    if mask is not None:
        tri = tri[np.repeat(mask.flatten(), 2)]
    if reverse:
        tri = tri[:, ::-1]
    if uv is None:

        def along(k):
            dist = np.linalg.norm(np.diff(p, axis=k), axis=-1).max(axis=1 - k)
            return np.r_[0, np.cumsum(dist)]

        uv = np.stack(np.meshgrid(along(1), along(0)), axis=-1) * 1.42
    m.add(mat, p, n, tri, uv, tint)


def boundary(rows, columns):
    data = np.arange(rows * columns).reshape(rows, columns)
    return np.r_[data[0, :-1], data[:-1, -1], data[-1, :0:-1], data[:0:-1, 0]]


def lip(mat, edge, normal, thick, bevel=0.0032, steps=10, tint=1.0):
    # 表側から裏側へ、同じ端の輪郭を使う。穴では輪郭の順番を逆にする。
    t = unit(np.roll(edge, -1, axis=0) - np.roll(edge, 1, axis=0))
    outward = unit(np.cross(t, normal))
    a = np.linspace(0, pi / 2, steps + 1)
    angle = np.r_[a, pi - a[::-1]][:, None, None]
    z = np.r_[bevel * (np.cos(a) - 1), (bevel - thick) - bevel * np.cos(a[::-1])][
        :, None, None
    ]
    p = edge + outward * (bevel * np.sin(angle)) + z * normal
    n = outward * np.sin(angle) + normal * np.cos(angle)
    p = np.concatenate([p, p[:, :1]], axis=1)
    n = np.concatenate([n, n[:, :1]], axis=1)
    m.measurements["end_radius"].append(bevel)
    skin(mat, p, n, tint=tint, reverse=True)
    m.curve_extent(p, bevel * (1 - cos(pi / (4 * steps))))


def deviation(fine):
    p = fine[::2, ::2]
    return max(
        float(np.linalg.norm(mid - (a + b) * 0.5, axis=-1).max())
        for mid, a, b in (
            (fine[::2, 1::2], p[:, :-1], p[:, 1:]),
            (fine[1::2, ::2], p[:-1], p[1:]),
            (fine[1::2, 1::2], p[1:, :-1], p[:-1, 1:]),
        )
    )
