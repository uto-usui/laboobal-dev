"""アトレ口とカフェの外装。通路と窓の間の見付けを案内の幅から決める。"""

from math import cos, pi, sin

import numpy as np
import vines
from display import bead, downlight, medallion
from lettering import raised
from workshop import X, Y, Z, cone, m


def foliage(f):
    for i, form in enumerate(vines.forms):
        vines.leaf_mesh(i, form)
    m.pipe("Stalk", [-0.012, 0, 0], [0.012, 0, 0], 0.00142, 12, 0.001, group="Petiole")
    m.part = "Foliage"
    rand = vines.uniform
    f.box("Moss", 0.038, 3.248, 0.171, 3.408, 0.381, 0.252)
    f.box("Needle", 0.038, 3.248, 0.315, 3.394, 0.336, 0.031)
    for j in range(130):
        u = 0.038 + 3.331 * ((j + 0.5) / 130 - 0.5)
        long = abs(u - 0.198) > 0.735
        front = rand(0.238, 0.316)
        run = rand(0.252, 0.471) + (0.39 * rand(0.0, 1.0) ** 3 if long else 0)
        vines.strand(
            f(u, 3.401, front),
            f.n,
            f.u,
            run,
            rand(0.097, 0.177) if long else rand(0.061, 0.101),
            rand(-0.121, 0.121),
            0,
            0.94,
        )
    for j in range(45):
        u = rand(-1.567, 1.67)
        vines.strand(
            f(u, 3.258, 0.285),
            f.n,
            f.u,
            rand(0.168, 0.332),
            rand(0.122, 0.208),
            rand(-0.115, 0.115),
            0,
            0.813,
        )
    # 入口を斜めから見たときも鉢の側板が葉のあいだから露出しないよう回り込ませる。
    for s in (-1, 1):
        for j in range(26):
            u = 0.038 + 1.681 * s
            vines.strand(
                f(u, 3.406, 0.064 + 0.0095 * j),
                f.u * s,
                f.n,
                rand(0.296, 0.594),
                rand(0.084, 0.159),
                rand(-0.098, 0.115),
                0,
                0.961,
            )
    f.box("Moss", 0.217, 3.218, 0.379, 1.337, 0.246, 0.199)
    for i in range(3):
        f.box("Satin", 0.21 + (i - 1) * 0.532, 3.228, 0.43, 0.037, 0.246, 0.184)
    # 葉の上に浮かせる文字を、裏の金物まで連続した乳白の断面で作る。
    f.box("Iron", 0.19, 3.251, 0.501, 1.37, 0.092, 0.057)
    for i, ch in enumerate("atré vie"):
        if ch != " ":
            raised(
                f,
                "MallName",
                0.192 + (i - 3.5) * 0.157,
                3.268,
                0.529,
                ch,
                0.421 if ch in "atri" else 0.448,
                0.05,
                6,
                divisions=112,
                rim=0.0011,
                steps=3,
            )
    f.box("Milk", 0.174, 3.077, 0.536, 1.27, 0.017, 0.024)
    for i in [-1, 1]:
        f.box("Graphite", 0.186 + 0.506 * i, 3.086, 0.418, 0.019, 0.021, 0.235)


def awning(f):
    downlight()
    m.part = "Canopy"
    f.box("Oak", 4.08, 3.589, 0.443, 13.62, 0.159, 1.246)
    for j in range(12):
        u = -2.736 + (j + 0.5) * 1.136
        f.box("Canopy", u, 3.504, 0.443, 1.132, 0.024, 1.238)
        f.box(
            "Honey",
            u,
            3.895,
            0.993,
            1.132,
            0.568,
            0.131,
            0.003,
            tint=0.953 + 0.043 * cos(17 * j),
        )
        f.box("Iron", u - 0.567, 3.898, 0.998, 0.004, 0.574, 0.123, 0.0017)
        for h in (3.698, 4.122):
            f.screw(u - 0.537, h, 1.061)
    f.box("Satin", 4.08, 3.604, 1.054, 13.62, 0.017, 0.027)
    f.box("Lime", 4.08, 4.301, 0.963, 13.62, 0.232, 0.236)
    f.box("Cove", 4.08, 4.183, 1.072, 13.62, 0.029, 0.039)
    f.box("Polish", 4.08, 4.205, 1.086, 13.62, 0.013, 0.026)
    f.box("Enamel", 4.08, 4.467, 0.887, 13.62, 0.066, 0.371)
    for i in range(9):
        u = -1.89 + i * 1.53
        f.place("PotLight", u, 3.491, 0.548)
        f.round("Polish", u, 3.491, 0.548, 0.083, 0.012, n=78)
    for j in range(3):
        u = 2.642 * j + 0.123
        f.box("Brass", u, 3.493, 0.586, 0.507, 0.017, 0.478)
        f.box("Canopy", u, 3.485, 0.586, 0.494, 0.014, 0.466)
        for side in (-1, 1):
            f.screw(u + 0.2 * side, 3.475, 0.747, -Y)
    for x in (-1.14, 1.45, 8.9):
        f.box("Steel", x, 4.447, 2.939, 0.083, 0.11, 3.877)
        f.box("Graphite", x, 4.385, 2.939, 0.031, 0.019, 3.889)
        for k in range(5):
            f.box("Polish", x, 4.443, 1.376 + 0.797 * k, 0.102, 0.121, 0.055)
            f.screw(x, 4.376, 1.376 + 0.797 * k, -Y)
    cam = f.local(3.0, 4.291, 2.45)
    cam.round("Lime", 0, 0.138, 0, 0.096, 0.143, n=92)
    cam.round("Steel", 0, 0.061, 0, 0.101, 0.021, n=90)
    cone("Aluminium", cam(0, -0.011, 0), cam(0, 0.058, 0), 0.072, 0.095, 86)
    cam.round("Lens", 0, -0.041, 0, 0.071, 0.066, n=73)
    cam.round("Window", 0, -0.076, 0, 0.057, 0.019)


def cabinet(f):
    m.part = "Hydrant"
    a = f.local(-2.346, 0, 0.136)
    a.box("Lime", 0, 1.748, -0.088, 1.061, 3.493, 0.183)
    a.box("Bronze", 0, 0.059, 0.018, 1.078, 0.119, 0.044)
    a.box("Steel", 0, 0.823, 0.011, 0.782, 1.439, 0.027)
    a.box("Seal", 0, 0.818, 0.027, 0.758, 1.415, 0.017)
    a.box("Hydrant", 0, 0.639, 0.042, 0.743, 1.053, 0.029)
    a.box("Hydrant", 0, 1.353, 0.042, 0.743, 0.362, 0.029)
    a.mark("Fire", 0, 0.949, 0.059, 0.414, 0.119)
    a.box("Steel", 0.29, 0.541, 0.059, 0.041, 0.162, 0.021)
    a.box("Ink", 0.288, 0.541, 0.072, 0.023, 0.149, 0.013)
    a.box("Polish", 0.304, 0.531, 0.083, 0.01, 0.122, 0.018)
    for i in [-1, 1]:
        u = i * 0.187
        a.round("Brass", u, 1.326, 0.058, 0.069, 0.014, Z)
        a.round("Hydrant", u, 1.326, 0.068, 0.066, 0.009, Z)
        for j in range(1, 6):
            for n in range(j * 6):
                v = 2 * pi * n / (j * 6)
                a.round(
                    "Carbon",
                    u + j * 0.0101 * cos(v),
                    1.326 + j * 0.0101 * sin(v),
                    0.072,
                    0.00237,
                    0.0036,
                    Z,
                    n=14,
                    bevel=0.001,
                )
        for v in [0.153, 1.135, 1.49]:
            a.screw(0.343 * i, v, 0.057)
    a.round("Orange", 0, 1.284, 0.068, 0.079, 0.021, Z, n=74)
    a.round("Ink", 0, 1.284, 0.082, 0.048, 0.01, Z)
    a.round("Orange", 0, 1.284, 0.09, 0.039, 0.017, Z)
    a.round("Ruby", 0, 1.432, 0.066, 0.043, 0.031, Z)
    cone("Ruby", a(0, 1.432, 0.08), a(0, 1.432, 0.104), 0.044, 0.031)
    a.mark("Alarm", 0, 1.593, 0.015, 0.241, 0.05)


def windows(f):
    m.part = "Windows"
    for i in range(4):
        u = 2.09 + i * 2.85
        f.box("Honey", u, 1.735, -0.087, 0.531, 3.467, 0.234)
        for j in range(5):
            f.box("Walnut", u + 0.121 * (j - 2), 1.747, 0.059, 0.023, 3.486, 0.062)
            f.box("Iron", u + 0.121 * (j - 2), 1.758, 0.093, 0.018, 3.452, 0.013)
        for h in [0.146, 0.856, 1.28, 2.148, 3.046]:
            f.box("Iron", u, h, 0.06, 0.521, 0.022, 0.073)
        f.box("Satin", u, 0.064, 0.071, 0.529, 0.121, 0.087)
        if i == 3:
            continue
        center = u + 1.425
        # 各段に 12 mm の独立したガラス。黒ゴムをアルミの押縁の奥に納める。
        levels = [0.137, 1.117, 2.087, 3.223]
        for h in levels:
            f.box("Iron", center, h, -0.033, 2.346, 0.076, 0.126)
            f.box("Ivory", center, h, 0.028, 2.339, 0.057, 0.075)
            f.box("Polish", center, h - 0.027, 0.064, 2.34, 0.009, 0.014)
            f.box("Aluminium", center, h + 0.028, 0.061, 2.34, 0.007, 0.012)
            for side in [-1, 1]:
                f.screw(center + side * 1.089, h, 0.065)
                f.box("Satin", center + side * 1.126, h, 0.035, 0.034, 0.081, 0.072)
        for j in range(3):
            low, high = levels[j], levels[j + 1]
            h = (high + low) * 0.5
            f.box("Window", center, h, -0.039, 2.291, high - low - 0.035, 0.012, 0.003)
            for side in (-1, 1):
                f.box(
                    "Seal",
                    center + 1.129 * side,
                    h,
                    -0.016,
                    0.021,
                    high - low - 0.055,
                    0.052,
                )
                f.box(
                    "Satin",
                    center + 1.148 * side,
                    h,
                    -0.001,
                    0.028,
                    high - low - 0.059,
                    0.078,
                )
        f.box("Steel", center, 0.065, -0.022, 2.36, 0.123, 0.168)
        f.box("Oak", center, 3.365, -0.019, 2.352, 0.246, 0.149)
        for sign in [-1, 1]:
            f.box("Ivory", center + 1.119 * sign, 1.694, 0.031, 0.025, 3.135, 0.066)
    f.box("Satin", 6.32, 0.073, 0.087, 8.658, 0.084, 0.177)
    f.box("Polish", 6.32, 0.121, 0.16, 8.658, 0.015, 0.027)
    f.box("Casing", 6.32, 0.028, 0.133, 8.656, 0.036, 0.093)
    f.box("Satin", 6.32, 3.423, 0.125, 8.657, 0.114, 0.197)


def directory(f):
    m.part = "Directory"
    p = f.local(2.013, 0, 0.134)
    p.box("Iron", 0, 1.378, 0, 0.729, 1.733, 0.163, 0.004)
    p.box("Graphite", 0, 1.496, 0.086, 0.674, 1.296, 0.033, 0.004)
    p.sign("Guide", 0, 1.521, 0.111, 0.617, 1.191, "Iron", 0.054, 0.022, True)
    for i in (-1, 1):
        p.box("Bronze", i * 0.357, 1.374, 0.082, 0.022, 1.706, 0.041)
        for j in range(4):
            p.screw(i * 0.351, 0.637 + 0.488 * j, 0.109)
        p.box("Bronze", 0, 1.519 + i * 0.619, 0.112, 0.659, 0.028, 0.016)
        for j in range(9):
            p.box(
                "Steel",
                0.044 * (j - 4),
                1.519 + i * 0.616,
                0.126,
                0.019,
                0.004,
                0.006,
                0.00155,
            )
    p.box("Walnut", 0, 0.665, 0.112, 0.707, 0.242, 0.107)
    for i in range(5):
        u = (i - 2) * 0.132
        at = p.local(
            u,
            0.71 + 0.014 * sin(i * 9),
            0.184,
            yaw=0.032 * sin(i * 13.45),
            roll=0.052 * cos(i * 9),
        )
        for j in range(5):
            at.box(
                "Paper",
                0.0017 * j,
                -j * 0.002,
                -0.0039 * j,
                0.117,
                0.236,
                0.0032,
                0.00145,
            )
        at.mark(
            "Flyers", 0, 0, 0.004, 0.117, 0.236, area=(i * 0.2, 0, (i + 1) * 0.2, 1)
        )
    p.box("BookGlass", 0, 0.621, 0.216, 0.675, 0.169, 0.008)
    for i in range(10):
        for sign in (-1, 1):
            a = (i - 4.5) * 0.0648
            p.tube(
                "Iron",
                (a - 0.031 * sign, 0.532, 0.226),
                (a + 0.031 * sign, 0.722, 0.226),
                0.0043,
            )
    for y in (0.537, 0.721):
        p.box("Iron", 0, y, 0.226, 0.708, 0.015, 0.024)
    p.box("Iron", 0, 0.531, 0.174, 0.708, 0.025, 0.129)
    p.box("Seal", 0, 0.851, 0.127, 0.682, 0.151, 0.013)
    for j in range(3):
        p.round("Green", 0.224 + 0.019 * j, 0.834, 0.141, 0.0045, 0.019, Z)
    for s in (-1, 1):
        p.box("Steel", 0.324 * s, 0.642, 0.174, 0.052, 0.213, 0.114)


def flyers(f):
    m.part = "Signs"
    # 内照看板の背面を小口まで巻き、2本の金具を窓上の梁に差し込む。
    p = f.local(3.52, 0, -0.197)
    for side in [-1, 1]:
        u = 0.153 * side
        p.box("Iron", u, 3.071, 0, 0.023, 0.617, 0.042)
        p.box("Bronze", u, 3.346, 0, 0.092, 0.073, 0.137)
        p.screw(u, 3.346, 0.072)
        p.box("Stainless", u, 2.826, 0, 0.064, 0.064, 0.09)
    p.round("Iron", 0, 2.534, 0, 0.349, 0.149, Z, n=192, bevel=0.004)
    p.round("Polish", 0, 2.534, 0.078, 0.345, 0.008, Z, n=192, bevel=0.002)
    p.round("Emerald", 0, 2.534, 0.088, 0.341, 0.018, Z, n=192)
    medallion(p, "Swallow", 0, 2.534, 0.102, 0.333, 0.011)
    bead("Iron", p(0, 2.534, 0.104), 0.338, 0.0062, p.n)
    for i in range(8):
        a = pi / 4 * i + 0.193
        p.screw(0.342 * cos(a), 2.534 + 0.342 * sin(a), 0.087)
    # 手前の垂れ幕はポールを挟んで表裏で異なる生地。
    p = f.local(3.34, 0, 0.452)
    p.round("Rubber", 0, 0.016, 0, 0.179, 0.017, n=145)
    p.round("Iron", 0, 0.028, 0, 0.181, 0.016, n=145, bevel=0.003)
    cone("Iron", p(0, 0.031, 0), p(0, 0.045, 0), 0.17, 0.076, 136)
    p.round("Iron", 0, 0.817, 0, 0.017, 1.574, n=38)
    p.round("Bronze", 0, 0.063, 0, 0.028, 0.064, n=46)
    for h in (0.412, 1.621):
        p.box("Iron", 0, h, 0.007, 0.561, 0.026, 0.102, 0.0047)
        p.box("Bronze", 0, h, 0.056, 0.514, 0.009, 0.012, 0.0027)
        for k in [-1, 1]:
            p.box("Iron", k * 0.273, h, 0.006, 0.014, 0.033, 0.107)
            p.screw(k * 0.221, h, 0.06)
    for s in [-1, 1]:
        edge = p.local(0, 1.016, 0.048 * s, 0 if s > 0 else pi)

        def curve(x, y):
            return 0.0072 * np.sin(pi * y) * np.cos(
                6.41 * x - 0.48 * y
            ) + 0.0015 * np.sin(11 * x + 5.53 * y)

        edge.mark(
            "CacaoPoster" if s > 0 else "Beans",
            0,
            0,
            0,
            0.523,
            1.202,
            0.006,
            bend=curve,
        )
        edge.mark("BannerFilm", 0, 0, 0.006, 0.522, 1.201, 0.004, bend=curve)
    p = f.local(5.815, 0, 0.394)
    p.sign("Seat", 0, 1.134, 0.027, 0.664, 1.207, "Satin", 0.056, 0.021, True)
    for hand in [-1, 1]:
        x = 0.343 * hand
        p.tube("Polish", (x, 0.064, 0), (x, 1.764, 0), 0.014, 36)
        p.box("Satin", x, 0.077, 0, 0.043, 0.036, 0.493)
        p.round("Steel", x, 0.113, 0, 0.021, 0.064)
        for k in [-1, 1]:
            p.round("Rubber", x, 0.039, 0.208 * k, 0.033, 0.024, X, 48)
            p.round("Aluminium", x, 0.039, 0.208 * k, 0.015, 0.033, X, 32)
            p.screw(x + 0.019 * hand, 0.039, 0.208 * k, X * hand)
            p.box("Steel", x - 0.016, 0.066, 0.208 * k, 0.011, 0.052, 0.031)
            p.box("Satin", x, 1.126 + k * 0.523, 0, 0.059, 0.044, 0.062)
            p.screw(x, 1.126 + k * 0.523, 0.036)
    p.box("Steel", 0, 0.168, 0, 0.673, 0.016, 0.023)


def path(f):
    m.part = "Entry"
    for side, edge in [(-1, -1.17), (1, 1.48)]:
        span = abs(edge - 1.825 * side)
        u = (edge + 1.825 * side) * 0.5
        f.box("Honey", u, 1.511, -0.247, span, 3.013, 0.647)
        f.box("Steel", edge, 1.5, 0.101, 0.066, 3.012, 0.242, 0.004)
        f.box("Polish", edge, 1.5, 0.218, 0.054, 3.012, 0.022, 0.0037)
        f.box("Iron", u, 0.105, 0.074, span, 0.135, 0.101)
        for k in range(1, 6):
            f.box(
                "Walnut",
                edge + side * 0.012,
                1.505,
                0.087 - 0.125 * k,
                0.031,
                3.002,
                0.019,
            )
        for k in range(round(span / 0.12) + 1):
            x = edge + side * span * k / round(span / 0.12)
            f.box("Iron", x, 1.514, 0.084, 0.023, 3.018, 0.041)
        for h in (0.109, 1.122, 2.086, 2.996):
            f.box("Iron", u, h, 0.087, span, 0.021, 0.039)
    f.box("Polish", 0.155, 2.993, 0.098, 2.73, 0.059, 0.242, 0.004)
    f.box("Iron", 0.155, 3.024, 0.216, 2.699, 0.011, 0.017)
    # 左右のすき間から見える奥の通路。改札機と赤い案内は既存の駅側で描く。
    f.box("Lime", 0, 3.426, -4.88, 3.651, 0.127, 10.15)
    f.box("Lime", 0, 1.692, -9.89, 3.841, 3.386, 0.104)
    for j in range(18):
        for k in range(6):
            f.box(
                "Travertine",
                (k - 2.5) * 0.61,
                -0.002,
                -0.55 * j - 0.249,
                0.606,
                0.026,
                0.547,
                0.0022,
                tint=0.95 + 0.068 * cos(7 * j + k),
            )
    for j in range(3):
        f.box("Steel", 0, 0.011, -0.04 * j, 3.619, 0.021, 0.021)
    for side in [-1, 1]:
        p = f.local(side * 1.836, 0, -4.926, yaw=-side * pi / 2)
        p.box("Lime", 0, 1.685, -0.056, 9.93, 3.371, 0.113)
        p.box("Aluminium", 0, 0.061, 0.011, 9.93, 0.124, 0.031)
        for i in range(10):
            u = i - 4.5
            p.box("Travertine", u, 1.733, 0.007, 0.995, 3.219, 0.014)
            p.box("Brass", u - 0.497, 1.69, 0.019, 0.009, 3.354, 0.017)
            f.box("White", side * 0.741, 3.353, -0.551 - 0.969 * i, 0.642, 0.021, 0.29)
            f.box(
                "PanelLight",
                side * 0.741,
                3.334,
                -0.551 - 0.969 * i,
                0.576,
                0.022,
                0.219,
            )
            for k in [-1, 1]:
                f.box(
                    "Aluminium",
                    side * 0.741 + 0.301 * k,
                    3.335,
                    -0.551 - 0.969 * i,
                    0.022,
                    0.024,
                    0.22,
                )
        for j in range(6):
            u = side * (0.934 + 0.161 * j)
            f.round("Steel", u, 0.494, -2.16, 0.016, 0.967, n=32)
            f.round("Satin", u, 0.024, -2.16, 0.041, 0.024, n=54)
        for h in (0.137, 0.964):
            f.tube(
                "Polish", (side * 0.912, h, -2.16), (side * 1.783, h, -2.16), 0.022, 36
            )
        f.box("Satin", 1.36 * side, 1.173, -2.167, 0.018, 0.486, 0.033)
        f.sign(
            "GateNotice",
            1.361 * side,
            1.278,
            -2.134,
            0.397,
            0.499,
            "Brass",
            0.056,
            0.018,
            True,
        )
        f.box("Lime", 1.418 * side, 1.698, -6.53, 0.64, 3.408, 0.601)
        f.sign(
            "AtriumNotice",
            side * 1.42,
            2.12,
            -6.178,
            0.416,
            0.714,
            "Walnut",
            0.066,
            0.028,
        )
    for i in range(5):
        u = (i - 2) * 0.697
        f.box("Pastel", u, 1.729, -9.764, 0.684, 3.033, 0.068)
        f.box("Satin", u + 0.339, 1.671, -9.721, 0.034, 3.342, 0.092)
        f.box("Cove", u, 2.938, -9.723, 0.657, 0.034, 0.043)
    # 見切りより奥は小さな長方形のベージュの石を敷く。
    f.box("Iron", 4.12, -0.011, 0.697, 13.731, 0.035, 1.398)
    for j in range(23):
        for k in range(4):
            f.box(
                "Portal",
                -2.428 + j * 0.595,
                0.002,
                0.174 + k * 0.348,
                0.591,
                0.017,
                0.345,
                0.0023,
                tint=0.883 + 0.093 * cos(j * 18.352 + k * 5.41),
            )
    f.box("Polish", 4.12, 0.006, 1.391, 13.736, 0.012, 0.019)
