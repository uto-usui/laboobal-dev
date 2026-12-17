"""北通路の正面。柱と曲がり角の両面で目地の高さをそろえる。"""

from math import cos, pi, sin

import numpy as np
from display import Front, bead, medallion
from lettering import raised
from workshop import X, Y, Z, cone, m, unit


def border(f, w):
    f.box("Lime", 0, 2.746, -0.052, w, 0.575, 0.318, 0.004)
    f.box("Satin", 0, 2.457, 0.081, w, 0.026, 0.103)
    f.box("Joint", 0, 2.471, 0.117, w, 0.012, 0.024)
    f.box("Polish", 0, 3.048, 0.127, w, 0.024, 0.082)
    f.box("Strip", 0, 3.031, 0.129, w, 0.012, 0.028)
    # 結晶のように交差する白い押し縁と、波打つ細い稜線。
    count = max(1, round(w / 1.06))
    for i in range(count):
        span = w / count
        left = -w / 2 + i * span
        f.box("Lime", left + 0.5 * span, 2.744, 0.111, span - 0.003, 0.534, 0.021)
        for k, (a, b, c, d) in enumerate(
            [
                (0.046, 0.01, 0.216, 0.994),
                (0.404, 0.01, 0.921, 0.994),
                (0.163, 0.994, 0.572, 0.01),
                (0.792, 0.01, 0.684, 0.99),
            ]
        ):
            f.beam(
                "Relief",
                (left + a * span, 2.478 + b * 0.531, 0.128),
                (left + c * span, 2.478 + d * 0.531, 0.128),
                0.014,
                0.019 if k < 2 else 0.011,
                0.002,
            )
        u = np.linspace(0, 1, 70)
        p = np.array(
            [f(left + t * span, 2.584 + 0.031 * sin(2 * pi * t), 0.126) for t in u]
        )
        m.sweep(
            "Relief",
            p,
            unit(np.gradient(p, axis=0)),
            f.n,
            m.rect(0.011, 0.014, 0.002),
            0.0014,
            path_error=0.000035,
        )
        f.box("Relief", left, 2.758, 0.122, 0.012, 0.538, 0.013)


def lower(f, width, front=False):
    f.box("Steel", 0, 0.388, -0.114, width, 0.762, 0.183, 0.004)
    f.box("Kick", 0, 0.043, -0.016, width, 0.078, 0.054)
    f.box("Sun", 0, 0.411, -0.008, width - 0.008, 0.672, 0.027)
    if front:
        f.mark("ShopApron", 0, 0.414, 0.009, width - 0.022, 0.662, thick=0.007)
        for i in (-1, 0, 1):
            for j in (-1, 1):
                f.screw(0.853 * i, 0.414 + j * 0.289, 0.013)
    for s in (-1, 1):
        f.box("Satin", s * (width * 0.5 - 0.005), 0.405, 0.002, 0.013, 0.681, 0.022)
    f.box("Aluminium", 0, 0.779, -0.264, width, 0.065, 0.657, 0.0045)
    f.box("Quartz", 0, 0.804, -0.264, width + 0.004, 0.031, 0.667, 0.0045)
    f.box("Satin", 0, 0.787, 0.071, width, 0.032, 0.013, 0.003)
    f.box("Sunlight", 0, 0.75, 0.044, width - 0.012, 0.017, 0.024)
    f.box("Polish", 0, 0.767, 0.046, width, 0.007, 0.056, 0.003)
    f.box("Porcelain", 0, 0.067, 0.017, width, 0.02, 0.026, 0.003)


def stanchions(f):
    m.part = "Queue"
    for i, (x, z) in enumerate([(-1.425, 0.49), (1.425, 0.49), (2.423, -0.149)]):
        p = f.local(x, 0, z)
        p.round("Rubber", 0, 0.011, 0, 0.173, 0.014, n=148, bevel=0.0024)
        p.round("Satin", 0, 0.021, 0, 0.168, 0.017, n=148, bevel=0.0022)
        cone("Steel", p(0, 0.028, 0), p(0, 0.038, 0), 0.16, 0.074, 120)
        cone("Polish", p(0, 0.036, 0), p(0, 0.083, 0), 0.048, 0.025, 80)
        p.round("Steel", 0, 0.467, 0, 0.023, 0.808, n=48)
        p.round("Satin", 0, 0.881, 0, 0.037, 0.125, n=56)
        p.round("Polish", 0, 0.938, 0, 0.038, 0.014, n=56)
        p.round("Ink", 0, 0.946, 0, 0.035, 0.007, n=56)
        bead("Casing", p(0, 0.822, 0), 0.035, 0.002)
        for j in range(4):
            q = p.local(0, 0, 0, j * pi / 2)
            q.box("Ink", 0, 0.88, 0.035, 0.028, 0.098, 0.016)
            q.box("Graphite", 0, 0.881, 0.041, 0.017, 0.076, 0.011)
            if j % 2 == 0:
                q.screw(0, 0.853, 0.048)
        if i < 2:
            p.box("Ink", 0.041 * (1 - 2 * i), 0.887, 0, 0.037, 0.059, 0.025)
    # 織りベルトを両端の取付口の間で約3cmたるませる。
    fraction = np.linspace(0, 1, 84)
    path = np.array(
        [f(2.743 * (u - 0.5), 0.889 - 0.123 * u * (1 - u), 0.49) for u in fraction]
    )
    m.sweep(
        "Ribbon",
        path,
        unit(np.gradient(path, axis=0)),
        f.n,
        m.rect(0.005, 0.047, 0.0017),
        0.0011,
        path_error=0.000005,
    )
    for k in (-1, 1):
        m.sweep(
            "Binding",
            path + k * 0.0203 * Y,
            unit(np.gradient(path, axis=0)),
            f.n,
            m.rect(0.006, 0.0036, 0.0014),
            0.0011,
            path_error=0.000005,
        )


def communication():
    f = Front()
    m.part = "Speak"
    f.round("Polish", 0, 0, 0.001, 0.057, 0.027, Z, n=72)
    f.round("Carbon", 0, 0, 0.016, 0.047, 0.009, Z, n=72)
    f.round("Aluminium", 0, 0, 0.022, 0.042, 0.009, Z, n=66)
    for i, n in [(1, 6), (2, 12), (3, 18), (4, 24)]:
        for a in np.arange(n) * 2 * pi / n:
            f.round(
                "Graphite",
                0.0088 * i * cos(a),
                0.0088 * i * sin(a),
                0.026,
                0.00265,
                0.0037,
                Z,
                16,
                0.0011,
            )
    f.round("Ink", 0, 0, 0.026, 0.0027, 0.0036, Z)


def curved_corner(f, side):
    m.part = "Corner"
    border(f, 1.059)
    lower(f, 0.969)
    f.box("Sun", 0, 1.612, -0.091, 0.947, 1.692, 0.097)
    f.box("Graphite", 0, 2.213, -0.032, 0.917, 0.478, 0.083)
    for k in (-1, 1):
        f.box("Steel", k * 0.461, 1.233, -0.009, 0.088, 2.471, 0.134, 0.005)
        f.box("Ink", k * 0.425, 1.645, 0.017, 0.009, 1.608, 0.051)
        f.box("Polish", k * 0.424, 1.233, 0.057, 0.015, 2.389, 0.011)
        for v in (0.134, 0.835, 1.885, 2.315):
            f.screw(k * 0.46, v, 0.06)
        a = f.local(0.199 * k, 1.38, -0.016, yaw=k * 0.019)
        a.sign(
            "Gift" if k == side else "Festival",
            0,
            0,
            0,
            0.379,
            0.826,
            "Gold",
            0.029,
            0.011,
            True,
        )
    f.box("CasePane", 0, 1.624, 0.015, 0.811, 1.597, 0.013, 0.003)
    f.box("Strip", 0, 1.814, -0.012, 0.817, 0.014, 0.028)
    # 側面の箱の背面を開けず、壁内のレールへ金具を差し込む。
    if side < 0:
        for j in (-1, 1):
            f.box("Satin", 0.172 * j, 2.106, 0.063, 0.022, 0.158, 0.119)
        f.round("Porcelain", 0, 2.054, 0.123, 0.322, 0.087, Z, n=192, bevel=0.003)
        f.round("Polish", 0, 2.054, 0.17, 0.319, 0.022, Z, n=192, bevel=0.0022)
        f.round("SkyGlow", 0, 2.054, 0.187, 0.306, 0.018, Z, n=192, bevel=0.0027)
        medallion(f, "Roundel", 0, 2.054, 0.201, 0.294, 0.011)
        bead("SkyGlow", f(0, 2.054, 0.192), 0.304, 0.0061, f.n)
    else:
        for i in range(9):
            f.box("Angle", 0, 2.21 + i * 0.017, 0.014, 0.73, 0.007, 0.018, 0.002)


def counter(f):
    m.part = "Counter"
    border(f, 4.367)
    # 店名を通常の活字で組む。端の文字も壁に沿う位置で取り付ける。
    title = "ビアードパパの作りたて工房"
    for j, ch in enumerate(title):
        raised(
            f,
            "Letters",
            0.21 * (j - (len(title) - 1) * 0.5),
            2.724,
            0.132,
            ch,
            0.331,
            0.034,
            6,
            divisions=112,
            rim=0.0011,
            steps=3,
        )
    lower(f, 3.788, True)
    f.box("Steel", 0, 0.727, -0.749, 3.772, 0.166, 0.337)
    f.box("Quartz", 0, 0.81, -0.673, 3.766, 0.021, 0.447)
    f.box("Steel", 0, 0.39, -0.666, 3.741, 0.765, 0.402)
    f.box("CasePane", 0, 1.372, -0.009, 3.773, 1.083, 0.013)
    f.box("Gasket", 0, 1.891, -0.004, 3.751, 0.016, 0.022)
    f.box("Satin", 0, 0.839, 0.002, 3.762, 0.023, 0.044)
    f.box("Chassis", 0, 2.167, -0.113, 3.792, 0.595, 0.17)
    for i in range(3):
        p = f.local((i - 1) * 1.014, 2.168, 0)
        p.sign(
            ("BerryOffer", "Assorted", "CocoaOffer")[i],
            0,
            0,
            0.007,
            0.992,
            0.552,
            "Ink",
            0.074,
            0.011,
        )
        p.box("Cover", 0, 0, 0.017, 1.002, 0.551, 0.007)
        p.box("Green", 0.472, -0.28, 0.013, 0.017, 0.005, 0.007)
        for j in [-1, 1]:
            p.screw(0.433 * j, -0.282, 0.009)
    for s in [-1, 1]:
        p = f.local(2.031 * s, 0, 0)
        p.box("Steel", 0, 1.226, -0.122, 0.277, 2.455, 0.27, 0.004)
        p.box("Stainless", 0, 1.244, 0.017, 0.227, 2.339, 0.014)
        p.box("Kick", 0, 0.049, -0.116, 0.284, 0.096, 0.295)
        for y in (0.114, 1.982, 2.305):
            p.box("Satin", 0, y, 0.022, 0.236, 0.006, 0.006)
            p.screw(0.092, y - 0.029, 0.025)
        for k in [-1, 1]:
            p.box("Seal", 0.119 * k, 1.254, 0.021, 0.009, 2.32, 0.011)
            p.box("Polish", 0.131 * k, 1.241, 0.02, 0.016, 2.389, 0.018, 0.003)
        p.box("Lime", 0, 1.224, -1.571, 0.171, 2.448, 2.16)
        p.box("Satin", 0, 0.083, -1.571, 0.199, 0.161, 2.162)
        p.box("Edge", 0, 2.403, -0.841, 0.21, 0.082, 1.638)
        f.box("Satin", s * 1.867, 1.351, 0.008, 0.041, 1.112, 0.066)
        f.box("Quartz", s * 1.854, 1.033, -0.429, 0.06, 0.414, 0.409)
        for i in range(8):
            f.box("Lens", s * 1.702, 2.037 + i * 0.025, -0.023, 0.254, 0.014, 0.021)
    for x in (-0.412, 0.962):
        f.place("Speak", x, 1.531, 0.009)
        f.box("Satin", x, 1.605, 0.001, 0.123, 0.098, 0.019)
        f.box("Seal", x, 1.564, 0.008, 0.114, 0.014, 0.013)
        f.sign(
            "Order" if x < 0 else "Cash",
            x,
            1.751,
            0.02,
            0.229,
            0.146,
            "Ink",
            0.023,
            0.007,
        )
        f.mark("Comms", x, 1.631, 0.012, 0.127, 0.063)
        f.box("Steel", x, 1.851, 0.007, 0.015, 0.079, 0.017)
        for k in (-1, 1):
            f.screw(x + 0.091 * k, 1.808, 0.027)
            f.box("Ink", x + 0.058 * k, 1.628, 0.014, 0.008, 0.06, 0.0032, 0.0014)
    f.sign("Steps", 0.235, 1.739, 0.018, 0.737, 0.172, "Aluminium", 0.022, 0.009)
    for v in (-1, 1):
        f.screw(0.235 + v * 0.35, 1.799, 0.025)
    # 受け台の角の消毒液。先端に細い吐出口を付ける。
    p = f.local(1.263, 0.82, 0.016)
    p.round("White", 0, 0.09, -0.056, 0.048, 0.177, n=48, bevel=0.0031)
    cone("White", p(0, 0.169, -0.056), p(0, 0.195, -0.056), 0.048, 0.022, 64)
    p.round("White", 0, 0.214, -0.056, 0.021, 0.044)
    p.round("Satin", 0, 0.239, -0.056, 0.012, 0.027)
    p.box("White", 0.024, 0.255, -0.056, 0.094, 0.012, 0.019, 0.003)
    p.round("White", 0.063, 0.245, -0.056, 0.006, 0.014)
    p.round("Ink", 0.063, 0.238, -0.056, 0.004, 0.003)
    p.mark("Wash", 0, 0.097, -0.007, 0.071, 0.079, 0.004)
    p.box("Steel", 0, 0.001, -0.05, 0.135, 0.01, 0.108)


def facade(f):
    communication()
    counter(f)
    stanchions(f)
    for s in (-1, 1):
        n = unit(-X + s * Z)
        curved_corner(Front(23.49, 6, -10.25 + s * 2.46, n), s)
        m.part = "Flanks"
        wall = Front(24.816, 6, -10.25 + s * 2.8, s * Z)
        border(wall, 1.985)
        for i in (-1, 0, 1):
            wall.box("Lime", i * 0.658, 1.229, -0.076, 0.655, 2.459, 0.145)
        wall.box("Satin", 0, 0.077, 0.003, 1.973, 0.151, 0.034)
        wall.box("Stainless", -s * 0.927, 1.236, 0.004, 0.134, 2.468, 0.076)
        flag = Front(23.726, 6, -10.25 + s * 2.82, -X)
        flag.box("Polish", 0, 2.409, 0, 0.377, 0.019, 0.022)
        flag.box("Satin", -0.138 * s, 2.416, 0.021, 0.048, 0.075, 0.083)
        flag.screw(-0.138 * s, 2.421, 0.061)
        flag.mark(
            "Pennant",
            0,
            2.167,
            0.011,
            0.327,
            0.467,
            0.006,
            bend=lambda u, v: (
                0.006 * np.sin((u * 2.11 + 0.053 * v) * 2 * pi) * (0.37 + v * 0.61)
            ),
        )
        flag.box("Aluminium", 0, 1.928, 0.011, 0.332, 0.019, 0.018)


def paving():
    # 店先は約 30 cm 幅の石を半枚ずつずらし、誘導線との間だけ細い見切りを打つ。
    m.part = "ShopFloor"
    f = Front(21.516, 6, -13.42)
    length = 2.334
    width = 21 * 0.305
    f.box("Grout", length / 2, -0.008, width / 2, length, 0.031, width)
    for j in range(21):
        start = 0.0
        while start < length - 0.005:
            end = min(
                length, start + ((0.139 if j % 2 else 0.444) if start == 0 else 0.61)
            )
            f.box(
                "FloorClay",
                (start + end) / 2,
                0.002,
                (j + 0.5) * width / 21,
                end - start - 0.003,
                0.019,
                width / 21 - 0.003,
                0.0025,
                tint=0.898 + 0.14 * cos(39.86 * start + j * 4.92),
            )
            start = end
    f.box("Satin", 0, 0.006, width / 2, 0.014, 0.012, width)
