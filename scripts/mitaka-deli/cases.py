"""折れ曲がるショーケース。平面の角度からガラスと化粧板の留め切りを決める。"""

import itertools
from math import atan2, cos, pi, sin, tan

import numpy as np
from display import Front
from workshop import X, Y, Z, m, unit


def shape(f, mat, radius, width, depth, at=0, high=False, skin=False):
    # 腰板から背面までガラスを一枚で曲げる。カーブの両端で直線部と接する。
    samples = 76
    if high:
        a = np.linspace(0.14, pi / 2, samples + 1)
        top = 1.638
        points = [(0.555, 0.044), (0.768, 0.044 + 0.213 * tan(0.14))]
        start = top - radius + radius * sin(0.14)
        v = 0.044 + (start - 0.555) * tan(0.14)
        center = v + radius * cos(0.14)
    else:
        a = np.linspace(0, pi / 2, samples + 1)
        top = 1.221
        points = [(0.555, 0.039), (0.639, 0.039)]
        center = 0.039 + radius
    points += list(zip(top - radius + radius * np.sin(a), center - radius * np.cos(a)))
    points += [(top, 0.756), (top, 0.826)]
    arc = np.array([f(at, y, -z) for y, z in points])
    tangent = np.array(
        [
            f.up * cos(angle) - f.n * sin(angle)
            for angle in (a[0], a[0], *a, a[-1], a[-1])
        ]
    )
    rim = 0.003 if skin else 0.0025
    section = m.rect(width, depth, rim, 4)
    error = (radius + depth / 2) * (1 - cos((a[-1] - a[0]) / (2 * samples)))
    m.sweep(mat, arc, tangent, f.u, section, 0.0018, path_error=error)


def miter(f, span, left, right):
    # 内側の辺を角の二等分線まで縮める。法線は同じ変形の逆転置で戻す。
    if not (left or right):
        return

    def adjust(points):
        u, _, v = ((points - f.origin) @ f.basis).T
        slope = 0.5 * (left - right) - u * (left + right) / span
        scale = 1 + v * (left + right) / span
        assert scale.min() > 0.5
        return points - (v * slope)[:, None] * f.u, scale, slope

    lower = np.full(3, np.inf)
    upper = -lower
    stretch = 1.0
    for (name, mat), batch in m.arrays.items():
        if name != m.part:
            continue
        for j, (p, n, tri, uv, c) in enumerate(batch):
            points, scales, slopes = adjust(p)
            lower = np.minimum(lower, points.min(axis=0))
            upper = np.maximum(upper, points.max(axis=0))
            total = 1.0 + scales**2 + slopes**2
            stretch = max(
                stretch,
                np.sqrt(
                    (total + np.sqrt(np.maximum(0, total**2 - 4 * scales**2))) * 0.5
                ).max(),
            )
            normal = n @ f.basis
            normal[:, 0] /= scales
            normal[:, 2] += normal[:, 0] * slopes
            batch[j] = (points, unit(normal @ f.basis.T), tri, uv * 1.27, c)
    # 深度の上限には留め切り後の端部も含める。
    for row in m.curves:
        if row[0] != m.part:
            continue
        row[1] *= stretch
        row[2:] = [*lower, *upper]


def shell(f, span, left, right, high, case):
    m.part = f"Case{case}"
    # 隣の区画と交差しないよう、帯の端と同じ隅で内側のトレーまで落とし込む。
    f.box("Rubber", 0, 0.026, -0.435, span - 0.014, 0.053, 0.756)
    f.box("Stainless", 0, 0.093, -0.444, span - 0.008, 0.111, 0.814, 0.004, segments=6)
    f.box("Walnut", 0, 0.274, -0.423, span - 0.003, 0.284, 0.851, 0.0047, segments=6)
    f.box("Edge", 0, 0.414, -0.413, span - 0.003, 0.018, 0.827)
    f.box("Pearl", 0, 0.476, -0.431, span - 0.003, 0.115, 0.863, 0.0044, segments=6)
    f.box("Brushed", 0, 0.427, -0.404, span - 0.003, 0.009, 0.821)
    f.box("Polish", 0, 0.446, -0.001, span - 0.003, 0.017, 0.018)
    f.box("Aluminium", 0, 0.533, -0.424, span - 0.004, 0.019, 0.861)
    f.box("Rubber", 0, 0.546, -0.042, span - 0.004, 0.011, 0.038)
    for j in range(2):
        n = round(span / 0.034)
        for i in range(n):
            stripe = (i * 127 + j * 73) % 13
            f.box(
                ("Mosaic", "Frost", "Satin", "GlassLip", "Mosaic", "Aluminium")[
                    stripe % 6
                ],
                (i - (n - 1) / 2) * span / n,
                0.421 + 0.014 * j,
                0.005,
                span / n - 0.002,
                0.012,
                0.007,
                0.0018,
                tint=0.72 + 0.02 * stripe,
            )
    for h in [0.582, 0.811, 1.048, 1.283, 1.479] if high else [0.578, 0.824, 1.033]:
        recess = (h - 0.53) * (0.21 if high else 0.515)
        depth = 0.75 - recess
        mid = -0.812 + depth / 2
        f.box("Steel", 0, h - 0.012, mid, span - 0.021, 0.018, depth)
        f.box("Deck", 0, h, mid, span - 0.024, 0.015, depth - 0.014)
        f.box(
            "Warm" if not high else "Ice",
            0,
            h - 0.029,
            -0.795 + depth,
            span - 0.093,
            0.014,
            0.025,
        )
        f.box("Polish", 0, h - 0.018, -0.81 + depth, span - 0.036, 0.025, 0.024)
        f.box("Mirror", 0, h + 0.006, -0.802 + depth, span - 0.038, 0.023, 0.011)
        for sign in [-1, 1]:
            u = sign * (span / 2 - 0.066)
            f.box("Satin", u, h - 0.044, mid, 0.027, 0.046, depth - 0.042)
            f.beam(
                "Steel",
                (u, h - 0.132, -0.782),
                (u, h - 0.044, -0.42),
                0.018,
                0.018,
                axis=X,
            )
    if high:
        f.box("IceWall", 0, 1.075, -0.825, span - 0.021, 1.068, 0.038)
        for i in range(11):
            f.box(
                "Shade", 0, 0.61 + i * 0.088, -0.788, span - 0.102, 0.003, 0.009, 0.0014
            )
        for j in range(12):
            for k in range(4):
                f.round(
                    "Rubber",
                    (k - 1.5) * span * 0.229,
                    0.613 + 0.082 * j,
                    -0.804,
                    0.004,
                    0.006,
                    Z,
                )
    else:
        f.box("CoolGlass", 0, 0.847, -0.825, span - 0.018, 0.599, 0.009)
    top = 1.638 if high else 1.221
    rad = 0.269 if high else 0.355
    shape(
        f,
        "CoolGlass" if high else "CurvePane",
        rad,
        span - 0.013,
        0.011,
        high=high,
        skin=True,
    )
    f.box("Gasket", 0, top, -0.813, span - 0.032, 0.012, 0.036)
    f.box("Steel", 0, top - 0.003, -0.841, span - 0.005, 0.024, 0.057)
    f.box("Ice" if high else "Warm", 0, top - 0.019, -0.795, span - 0.055, 0.016, 0.033)
    for side in (-1, 1):
        u = side * (span * 0.5 - 0.0117)
        f.box("Satin", u, (top + 0.541) * 0.5, -0.823, 0.025, top - 0.529, 0.047)
        shape(f, "Polish", rad, 0.023, 0.033, at=u, high=high)
        shape(f, "Gasket", rad, 0.007, 0.018, at=u - side * 0.016, high=high)
    n = max(1, round(span / (0.381 if high else 1.447)))
    for j in range(1, n):
        u = span * (j / n - 0.5)
        shape(f, "Steel", rad, 0.029, 0.03, at=u, high=high)
        for s in (-1, 1):
            shape(f, "Rubber", rad, 0.006, 0.023, at=u + 0.016 * s, high=high)
        f.box("Aluminium", u, 0.572, -0.032, 0.046, 0.071, 0.046)
        f.round("Satin", u, 0.573, -0.006, 0.009, 0.012, Z)
    miter(f, span, left, right)


def line(points, refrigerated, start):
    points = np.array([[x, 6, z] for x, z in points])
    spans = np.diff(points, axis=0)
    directions = unit(spans)
    cut = [0.0]
    for t, v in itertools.pairwise(directions):
        cut.append(tan(0.5 * atan2(np.linalg.norm(np.cross(t, v)), np.dot(t, v))))
    cut.append(0.0)
    parts = []
    for j, axis in enumerate(directions):
        mid = (points[j] + points[j + 1]) * 0.5
        f = Front(*mid, np.cross(axis, Y))
        w = np.linalg.norm(spans[j])
        cold = j in refrigerated
        shell(f, w, cut[j], cut[j + 1], cold, start + j)
        parts.append((f, w, cut[j], cut[j + 1], cold, start + j))
    return parts


def build():
    # 角を回る4台で一つのカウンター。柱寄りに背の高い冷蔵棚が続く。
    first = line(
        [
            (11.041, 6.078),
            (10.043, 6.078),
            (8.259, 7.344),
            (7.23, 8.22),
            (7.23, 10.203),
            (7.23, 11.224),
        ],
        [4],
        0,
    )
    second = line(
        [(7.23, 11.224), (7.23, 13.62), (7.23, 15.423), (7.23, 16.663)], [2], 5
    )
    m.part = "Showroom"
    for f, w, _, _, high, i in first + second:
        for s in (-1, 1):
            for h in (0.093, 0.267, 0.495):
                f.screw((0.5 * w - 0.058) * s, h, 0.002 if h > 0.17 else -0.033)
        f.box("Steel", 0, 0.062, -0.035, w - 0.051, 0.005, 0.012)
    return first + second
