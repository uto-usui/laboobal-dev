"""駅の筐体、裏板付きの掲示、照明、店やホームで使う小物。"""

from math import ceil, cos, pi

import numpy as np
from display import Front
from workshop import X, Z, m


def plate(
    f,
    mat,
    x,
    y,
    z,
    width,
    height,
    depth,
    radius,
    bevel=0.0013,
    tint=1,
    tolerance=0.00005,
):
    """正面の輪郭を先に決める。輪郭の丸みとは別に板の小口にも面を取る。"""
    radii = np.broadcast_to(radius, 4)
    shape = []
    normals = []
    max_error = 0
    for i, r in enumerate(radii):
        steps = max(4, ceil(pi / (4 * np.arccos(1 - min(tolerance / r, 0.1)))))
        a = i * pi / 2 + np.linspace(0, pi / 2, steps + 1)
        n = np.column_stack((np.cos(a), np.sin(a)))
        sign = np.array([(1, 1), (-1, 1), (-1, -1), (1, -1)][i])
        shape.append(sign * ([width * 0.5, height * 0.5] - r) + n * r)
        normals.append(n)
        max_error = max(max_error, r * (1 - cos(pi / (4 * steps))))
    section = (np.vstack(shape), np.vstack(normals), max_error)
    m.sweep(
        mat,
        [f(x, y, z - depth / 2), f(x, y, z + depth / 2)],
        f.n,
        f.u,
        section,
        bevel,
        tint,
    )


def stripe(f, mat, x, y, z, width, height, depth=0.006, tint=1):
    f.box(mat, x, y, z, width, height, depth, r=min(0.0021, depth * 0.43), tint=tint)


def row(f, mat, x, y, z, width, height, cells, count, kind=0, depth=0.004):
    cols, rows = cells
    col, i = kind % cols, kind // cols
    # 印刷の端の絵がフィルターで隣の札に移らないよう、四辺を内側へ寄せる。
    edge = 0.004
    for j in range(count):
        f.mark(
            mat,
            x + j * width,
            y,
            z,
            width - 0.003,
            height,
            depth,
            (
                (col + edge) / cols,
                (i + edge) / rows,
                (col + 1 - edge) / cols,
                (i + 1 - edge) / rows,
            ),
        )


def fixture(f, span=2.36):
    """鋼板の笠、白い蛍光管、ソケットと配線用の穴。"""
    f.box("Satin", 0, 0.023, 0, span, 0.052, 0.145)
    f.box("Joint", 0, -0.004, 0, span - 0.023, 0.018, 0.121)
    f.box("Seal", 0, -0.016, 0, span - 0.088, 0.009, 0.095)
    for k in (-1, 1):
        f.box("Ivory", k * (span / 2 - 0.034), -0.037, 0, 0.048, 0.066, 0.113)
        for s in (-1, 1):
            f.round(
                "Steel",
                k * (span / 2 - 0.063),
                -0.048,
                s * 0.029,
                0.017,
                0.025,
                X,
                n=36,
            )
    for s in (-1, 1):
        f.round("Lamp", 0, -0.048, s * 0.029, 0.014, span - 0.144, X, n=36)
    for k in (-1, 1):
        f.box("Steel", k * (span * 0.351), 0.062, 0, 0.088, 0.036, 0.183)


def bar(f, mat, start, end, w, h, axis=Z, r=0.002):
    f.beam(mat, start, end, w, h, r, axis)


def raised_dots(name="Tactile", lines=False):
    m.part = name
    f = Front()
    f.box("TactileTile", 0, 0.005, 0, 0.297, 0.016, 0.297)
    if lines:
        for k in (-0.1125, -0.0375, 0.0375, 0.1125):
            f.box("TactileDot", 0, 0.015, k, 0.268, 0.007, 0.021, 0.0031)
    else:
        for x in range(-2, 3):
            for z in range(-2, 3):
                f.round(
                    "TactileDot",
                    x * 0.057,
                    0.014,
                    z * 0.057,
                    0.0115,
                    0.0085,
                    n=28,
                    bevel=0.0029,
                )


def brochures(f, n, width, source="Flyers"):
    """段差を付けたラックに折りパンフレットを一枚ずつ差す。"""
    step = width / n
    f.box("Joint", 0, 0, 0, width + 0.036, 0.289, 0.048)
    for j in range(n):
        x = step * (j - (n - 1) / 2)
        for k in range(3):
            slot = f.local(
                x + 0.001 * k,
                0.019 * k + 0.005 * cos(3.4 * j),
                0.034 + 0.008 * k,
                tilt=0.085,
                roll=0.037 * cos(j + k),
            )
            row(slot, source, 0, 0, 0, step - 0.006, 0.26, (4, 2), 1, (j + 4 + k) % 8)
        f.box("Steel", x + step * 0.5, -0.048, 0.049, 0.006, 0.177, 0.068)
    f.box("Glazing", 0, -0.057, 0.083, width, 0.153, 0.006)
    for y in (-0.14, 0.021):
        f.box("Aluminium", 0, y, 0.086, width, 0.012, 0.012)


def umbrella_bank(f):
    for i in [-1, 1]:
        x = 0.257 * i
        f.box("Ivory", x, 0.512, -0.12, 0.507, 1.006, 0.405)
        f.box("Satin", x, 0.067, 0.098, 0.503, 0.107, 0.041)
        f.box("Seal", x, 0.546, 0.089, 0.428, 0.835, 0.058)
        f.box("Ivory", x - 0.105, 0.425, 0.128, 0.28, 0.759, 0.029)
        for k in range(5):
            u = x - 0.195 + k * 0.092
            f.round("BlueCloth", u, 0.566, 0.115, 0.035, 0.598, n=22)
            f.round("Ink", u, 0.951, 0.115, 0.011, 0.23, n=20)
            m.cable(
                "Ink",
                [
                    f(u, 1.046, 0.115),
                    f(u, 1.145, 0.115),
                    f(u - 0.071, 1.142, 0.115),
                    f(u - 0.078, 1.078, 0.115),
                ],
                0.010,
                22,
            )
        f.sign("Umbrellas", x, 0.867, 0.176, 0.482, 0.131, "Steel", 0.021, 0.006)
        f.mark("UmbrellaTop", x, 1.212, 0.054, 0.498, 0.166)
        f.box("Steel", x, 1.112, -0.012, 0.024, 0.327, 0.033)


def ceiling_pot(f):
    f.round("Satin", 0, 0.017, 0, 0.099, 0.053, n=72)
    f.round("Seal", 0, -0.009, 0, 0.086, 0.018, n=72)
    f.round("Aluminium", 0, -0.019, 0, 0.079, 0.012, n=64)
    f.round("Lamp", 0, -0.027, 0, 0.065, 0.017, n=72)


def camera_dome(f):
    for i, (h, r, col) in enumerate(
        (
            (0.014, 0.101, "Steel"),
            (0.035, 0.098, "Ivory"),
            (0.06, 0.081, "Ivory"),
            (0.079, 0.071, "Lens"),
        )
    ):
        f.round(col, 0, -h, 0, r, 0.031, n=68)
    from display import oval

    oval("Lens", f(0, -0.091, 0), (0.061, 0.059, 0.061))
    f.round("Ink", 0, -0.115, 0.047, 0.014, 0.024, Z, n=32)


def vent(f):
    f.box("Ivory", 0, 0, 0, 0.398, 0.027, 0.398)
    f.box("Seal", 0, -0.016, 0, 0.352, 0.017, 0.352)
    for i in range(4):
        length = 0.343 - 0.083 * i
        for k in range(4):
            g = f.local(0, 0, 0, yaw=pi * k / 2)
            g.local(0, -0.023, length / 2 - 0.008, tilt=-0.33).box(
                "Ivory", 0, 0, 0, length, 0.047, 0.015
            )
    f.box("Enamel", 0, -0.037, 0, 0.065, 0.028, 0.065)
