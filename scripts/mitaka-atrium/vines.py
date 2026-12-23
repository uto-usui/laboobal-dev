"""葉の厚み、折れと葉脈を持つヘデラ。節から伸びる葉柄も蔓の実形状に含める。"""

from math import cos, pi, sin
from random import Random

import numpy as np
import profiles as m
from assembly import beam, center
from profiles import TAU, X, Y, Z, add, grid, place, unit

rng = Random(13047)
uniform = rng.uniform
forms = (
    (
        0.08,
        0.64,
        0.92,
        1.0,
        0.62,
        0.57,
        0.76,
        0.82,
        0.58,
        0.36,
        0.33,
        0.25,
        0.12,
        0.024,
    ),
    (
        0.08,
        0.56,
        0.76,
        0.92,
        0.97,
        0.88,
        0.78,
        0.67,
        0.59,
        0.49,
        0.41,
        0.32,
        0.14,
        0.023,
    ),
    (
        0.09,
        0.55,
        0.94,
        0.81,
        0.62,
        0.56,
        0.78,
        1.0,
        0.56,
        0.31,
        0.28,
        0.21,
        0.12,
        0.026,
    ),
    (
        0.06,
        0.51,
        0.76,
        0.82,
        0.69,
        0.69,
        0.76,
        0.62,
        0.51,
        0.44,
        0.43,
        0.24,
        0.16,
        0.024,
    ),
)


def leaf_mesh(variant, half):
    # 横からも葉先が反る。稜を対称にせず、右と左で葉縁の位置をずらす。
    group = "Hedera" + str(variant)
    w = np.array(half)[:, None]
    t = np.array(
        [
            0,
            0.059,
            0.114,
            0.172,
            0.217,
            0.273,
            0.36,
            0.412,
            0.484,
            0.55,
            0.648,
            0.769,
            0.92,
            1.0,
        ]
    )[:, None]
    u = np.array([-1, -0.61, -0.12, 0, 0.12, 0.61, 1])[None, :]
    x = 0.046 * w * u * (1 + 0.06 * u * np.cos(8 * t + variant))
    y = 0.094 * (t - 0.145 * (1 - t) * abs(u) * w + 0.016 * w * u * np.sin(t * 7))
    z = 0.094 * (
        0.126 * np.sin(3.85 * t)
        - 0.104 * abs(u) * w
        + 0.036 * np.sin(6 * t + variant) * u * w
        + 0.028 * u * u * w * np.sin(15 * t + variant)
        - 0.078 * t**5
    )
    p = np.stack((x, y, z), axis=-1)
    p -= p[0, 3].copy()
    n = unit(
        np.cross(np.gradient(p, u.ravel(), axis=1), np.gradient(p, t.ravel(), axis=0))
    )
    tex = np.stack([0.5 + x / 0.107, (y + 0.014) / 0.111], axis=-1)
    m.part = group
    for side in (-1, 1):
        q = p + side * 0.00041 * Z
        add(
            "Leaf",
            q,
            side * n,
            grid(len(t), u.size)[:, ::side],
            tex,
            (1.0, 1.0, 1.0) if side == 1 else (0.90, 0.93, 0.83),
        )
    # 小口を閉じる。表と裏で輪郭の頂点は共用する。
    for i in [
        [(j, 0) for j in range(len(t))],
        [(len(t) - 1, j) for j in range(u.size)],
        [(j, -1) for j in range(len(t) - 1, -1, -1)],
        [(0, j) for j in range(u.size - 1, -1, -1)],
    ]:
        ids = tuple(np.array(i).T)
        points = np.stack([p[ids] - 0.00041 * Z, p[ids] + 0.00041 * Z])
        ns = unit(np.cross(Z, np.gradient(p[ids], axis=0)))
        uv = np.stack(np.meshgrid(m.lengths(p[ids]), [0, 0.00082]), axis=-1) / 0.11
        add("Leaf", points, np.stack([ns, ns]), grid(2, len(i))[:, ::-1], uv)


def strand(start, out, tangent, run, width, drift, drop, strength):
    segments = max(6, int(run / 0.078))
    amp = uniform(0.009, 0.031)
    phase = uniform(-pi, pi)

    def point(t):
        offset = width * (1 - np.exp(-6 * t)) + amp * sin(7 * t + phase) * t
        lateral = drift * t + amp * sin(11 * t + phase) * t
        yoff = run * (drop * t - 1.32 * t**1.65) if drop > 0 else -run * t
        if drop <= 0:
            # 鉢の縁までいったん伸びてから、重みで手前に垂れる。
            d = t * (run + 0.095)
            f = min(d / 0.151, 1.0)
            offset = width * sin(pi * 0.5 * f) + amp * t * sin(6 * t + phase)
            yoff = 0.061 * sin(pi * f) - max(0.0, d - 0.11)
        return start + out * offset + tangent * lateral + Y * yoff

    pts = np.array([point(s) for s in np.linspace(0, 1, segments + 1)])
    # 節が折り返した所に短い辺が集まると、葉柄より細い管の内側が反転する。
    for _ in range(2):
        pts[1:-1] = (pts[:-2] + pts[2:] + 2 * pts[1:-1]) * 0.25
    pts = m.cable("Stalk", pts, 0.00255, 8, tint=uniform(0.6, 1.0))
    arc = m.lengths(pts)
    count = max(5, round(arc[-1] / uniform(0.021, 0.043)))
    for j in range(count):
        t = (j + 1) / count
        # 葉の根は補間した蔓の中心線上に置く。
        k = np.searchsorted(arc, t * arc[-1]) - 1
        base = pts[k] + (pts[k + 1] - pts[k]) * (
            (t * arc[-1] - arc[k]) / (arc[k + 1] - arc[k])
        )
        phi = phase + 2.398 * j + uniform(-0.4, 0.4)
        side = cos(phi) * tangent + sin(phi) * out
        stem = unit(0.61 * out + side + uniform(-0.52, 0.86) * Y)
        direction = unit(
            0.49 * stem + 0.81 * side + uniform(-1.51, 0.36) * Y + out * 0.23
        )
        normal = unit(
            out * 0.7 + Y * uniform(-1.18, 0.95) + tangent * uniform(-0.6, 0.6)
        )
        right = unit(np.cross(direction, normal))
        basis = np.column_stack((right, direction, np.cross(right, direction)))
        # 葉柄の付け根を蔓まで戻す。位置と回転は葉ごとに異なる。
        size = strength * uniform(0.69, 1.08) * (1 - 0.47 * t**4)
        pos = base + stem * size * 0.023
        place("Petiole", (base + pos) * 0.5, m.frame(stem), [size, 1, 1])
        warmth = uniform(-0.14, 0.16)
        colour = np.array([0.79 + warmth, 0.89, 0.75 - warmth]) * uniform(0.68, 1)
        place(
            "Hedera" + str(rng.randrange(len(forms))),
            pos,
            basis,
            size
            * np.array([uniform(0.74, 1.12), uniform(0.85, 1.17), uniform(0.89, 1.18)]),
            np.minimum(1.0, colour),
        )


def grow():
    for i, w in enumerate(forms):
        leaf_mesh(i, w)
    m.pipe("Stalk", [-0.012, 0, 0], [0.012, 0, 0], 0.00142, 8, 0.001, group="Petiole")
    m.part = "BasketVines"
    for i in range(385):
        a = i * TAU / 385 + uniform(-0.005, 0.005)
        rad = np.array([cos(a), 0, sin(a)])
        tangent = np.cross(rad, Y)
        root = center - 0.896 * Y + uniform(1.21, 1.297) * rad
        # 正面に隙間を残し、長い蔓は左右と奥にまとめる。
        dense = 0.5 + 0.5 * cos(2 * (a - 0.937))
        bunch = (0.5 + 0.5 * cos(7 * a + 0.61)) ** 2.3
        if i % 11 == 0:
            strand(
                root,
                rad,
                tangent,
                uniform(0.21, 0.33),
                uniform(0.10, 0.165),
                uniform(-0.16, 0.16),
                0,
                0.91,
            )
        elif i % 5 == 0:
            run = uniform(0.33, 0.57)
            strand(
                root,
                -rad,
                tangent,
                run,
                uniform(0.08, 0.18),
                uniform(-0.18, 0.18),
                0.95,
                0.87,
            )
        elif i % 3 == 1:
            strand(
                root,
                rad,
                tangent,
                uniform(0.21, 0.46),
                uniform(0.12, 0.25),
                uniform(-0.14, 0.14),
                1.18,
                1.0,
            )
        else:
            run = 0.22 + uniform(0.45, 1.37) * (1.25 - 0.71 * dense) * (
                0.44 + 1.04 * bunch
            )
            if cos(a - 4.06) > 0.76 and i % 7 in [1, 4]:
                run = uniform(0.67, 1.48)
            strand(
                root,
                rad,
                tangent,
                run,
                uniform(0.158, 0.263),
                uniform(-0.2, 0.2),
                0,
                0.814,
            )
    # 手前に長く伸びた数本は、短い新芽と並べて束の間にも光を通す。
    for j, run in enumerate(
        (1.32, 0.82, 1.57, 0.73, 1.09, 1.39, 0.71, 1.15, 1.6, 0.73, 1.08, 1.55, 1.31)
    ):
        a = 3.52 + j * 0.092
        radial = np.array([cos(a), 0, sin(a)])
        root = center - 0.893 * Y + 1.273 * radial
        strand(
            root,
            radial,
            np.cross(radial, Y),
            run,
            0.276,
            uniform(-0.235, 0.235),
            0,
            0.86,
        )
    m.part = "BeamVines"
    x, y = beam["x"], beam["y"]
    for i in range(44):
        z = -9.81 + i * 0.478 + uniform(-0.082, 0.077)
        run = uniform(0.24, 0.647)
        for j in range(rng.randint(9, 14)):
            base = np.array([x - 0.047, y - 0.11, z + uniform(-0.084, 0.084)])
            if j < 2:
                strand(
                    base, +X, Z, run * 0.57, 0.198, uniform(-0.095, 0.095), 0.97, 0.67
                )
            elif j % 3 == 0:
                strand(base, -X, Z, 0.27, 0.178, uniform(-0.17, 0.17), 1.17, 0.71)
            else:
                length = run * uniform(0.42, 1.45)
                if -5.85 < z < -3.43:
                    length *= 0.58
                strand(
                    base,
                    -X,
                    Z,
                    length,
                    uniform(0.174, 0.232),
                    uniform(-0.146, 0.146),
                    0,
                    0.71,
                )
