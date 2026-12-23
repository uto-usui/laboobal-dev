"""3・4番線、5・6番線の西口。下り方向が西、案内板の右が北。"""

from math import acos, ceil, cos, pi, tan

import dispenser
import numpy as np
from detail import fixture, plate, raised_dots
from display import Front
from workshop import X, Y, Z, m, unit


def handrail(points, axis, rounding=0.105, diameter=0.048, material="Polish"):
    # 直線と曲げの境で接線を合わせる。支柱はパイプが水平なところに当てる。
    pts = np.asarray(points)
    path = [pts[0]]
    vec = [unit(pts[1] - pts[0])]
    drift = 0
    for before, knee, after in zip(pts, pts[1:], pts[2:]):
        a = unit(knee - before)
        b = unit(after - knee)
        angle = acos(np.clip(a @ b, -1, 1))
        if angle < 0.0001:
            continue
        radius = min(
            rounding,
            0.446
            * min(np.linalg.norm(knee - before), np.linalg.norm(after - knee))
            / tan(angle / 2),
        )
        tangent = knee - radius * tan(angle / 2) * a
        off = unit(b - a * (a @ b))
        count = max(8, ceil(angle / 0.029))
        t = np.linspace(0, angle, count + 1)[:, None]
        drift = max(drift, (radius + diameter / 2) * (1 - cos(angle / (2 * count))))
        path.extend(tangent + radius * (np.sin(t) * a + (1 - np.cos(t)) * off))
        vec.extend(np.cos(t) * a + np.sin(t) * off)
    path.append(pts[-1])
    vec.append(unit(pts[-1] - pts[-2]))
    m.sweep(
        material,
        path,
        vec,
        axis,
        m.round_section(diameter * 0.5, 64 if diameter > 0.035 else 38),
        0.00125,
        path_error=drift,
    )


def templates():
    f = Front()
    dispenser.templates()
    raised_dots("LandingDots")
    raised_dots("LandingGuide", True)
    m.part = "PlatformTube"
    fixture(f, 1.59)
    m.part = "WallLamp"
    f.box("Joint", 0, 0.012, -0.013, 1.251, 0.142, 0.066)
    f.box("Satin", 0, 0, 0.041, 1.251, 0.087, 0.099)
    f.box("Lamp", 0, -0.009, 0.09, 1.198, 0.052, 0.022, 0.0031)
    for k in (-1, 1):
        f.box("Steel", k * 0.613, 0, 0.041, 0.031, 0.103, 0.132)
        f.round("Seal", k * 0.611, 0, 0.11, 0.006, 0.006, Z, n=24)
        f.box("Ivory", k * 0.574, 0.036, 0.019, 0.054, 0.032, 0.128)
    m.part = "Strap"
    f.round("Satin", 0, 0, 0, 0.051, 0.021, Z, n=64)
    f.round("Brush", 0, 0, 0.013, 0.044, 0.013, Z, n=64)
    for k in (-1, 1):
        f.round("Steel", k * 0.031, 0, 0.019, 0.006, 0.007, Z, n=28)
        f.box("Seal", k * 0.031, 0, 0.023, 0.008, 0.003, 0.003, 0.00131)
    handrail([[0, 0, 0.017], [0, 0, 0.111], [0, 0.092, 0.111]], X, 0.052, 0.025)
    m.part = "FootRing"
    f.round("Satin", 0, 0.006, 0, 0.058, 0.011, n=72)
    f.round("Brush", 0, 0.014, 0, 0.045, 0.007, n=64)
    f.round("Polish", 0, 0.035, 0, 0.028, 0.041, n=64)
    for i in range(3):
        g = f.local(0, 0, 0, yaw=i * 2 * pi / 3)
        g.round("Joint", 0, 0.017, 0.038, 0.005, 0.008, n=28)
        g.box("Seal", 0, 0.021, 0.038, 0.006, 0.003, 0.003, 0.00131)
    m.part = "Baluster"
    f.box("Brush", 0, 0.493, 0, 0.028, 0.932, 0.025, 0.0038)
    f.box("Polish", 0, 0.019, 0, 0.042, 0.029, 0.051)
    f.round("Satin", 0, 0.952, 0, 0.017, 0.036, X, n=40)
    m.part = "UpperBeam"
    f.box("Ivory", 0, 0, 0, 0.148, 0.209, 6.83)
    for k in (-1, 1):
        f.box("Aluminium", 0, k * 0.099, 0, 0.192, 0.022, 6.83)
        for z in (-2.972, 0, 2.965):
            f.box("Joint", k * 0.096, 0, z, 0.017, 0.184, 0.29)
            for i in (-1, 1):
                for j in (-1, 1):
                    f.round(
                        "Steel",
                        k * 0.109,
                        i * 0.054,
                        z + j * 0.092,
                        0.013,
                        0.015,
                        X,
                        n=22,
                    )
    m.part = "CeilingSlat"
    f.box("Ivory", 0, 0, 0, 17.189, 0.048, 0.121, 0.0031)
    f.box("Satin", 0, -0.027, 0.053, 17.19, 0.012, 0.013)


def newel(a, side, z):
    # 半円の断面を正面まで通し、内側の管だけを壁面で折り返す。
    f = Front(*a, normal=X)
    plate(
        f,
        "Platinum",
        0,
        0.59,
        0.018,
        0.288,
        1.176,
        0.074,
        [0.143, 0.143, 0.005, 0.005],
        0.0022,
    )
    f.box("Brush", 0, 0.026, 0.057, 0.291, 0.051, 0.027)
    f.box("Satin", 0, 1.025, 0.057, 0.274, 0.011, 0.012)
    if (side < 0 and z == 0) or (side > 0 and z < 0):
        f.mark("RightLane", 0, 0.639, 0.058, 0.199, 0.282)
        f.mark("Security", 0, 0.993, 0.058, 0.261, 0.051)
        f.box("Ink", -0.085, 0.825, 0.062, 0.025, 0.07, 0.012)
        f.round("Satin", -0.085, 0.806, 0.069, 0.005, 0.004, Z, n=24)
    for h in (0.072, 0.953):
        for s in (-1, 1):
            f.screw(0.103 * s, h, 0.057)
    f.box("Brush", -side * 0.169, 0.57, -0.007, 0.051, 0.922, 0.062)
    f.box("Aluminium", -side * 0.197, 0.568, -0.031, 0.012, 0.904, 0.096)
    f.box("Brush", -side * 0.11, 0.511, -4.26, 0.044, 1.018, 8.49)
    f.box("Satin", -side * 0.129, 0.057, -4.26, 0.022, 0.113, 8.49)
    f.box("Plaster", side * 0.097, 0.517, -4.25, 0.096, 1.021, 8.489)


def billboard(center, normal, step, side, idx):
    f = Front(*center, normal)
    p = 1 - idx if side < 0 else idx
    width = step - 0.057
    f.box("Seal", 0, 0.012, 0.092, width + 0.026, 0.88, 0.116)
    for s in (-1, 1):
        f.box("Polish", 0, 0.012 + s * 0.424, 0.151, width, 0.045, 0.031)
        f.box("Satin", s * (width * 0.5 - 0.006), 0.012, 0.139, 0.026, 0.837, 0.062)
        for h in (-0.32, 0.33):
            f.screw(s * (width * 0.5 - 0.005), h, 0.171)
    f.box("Satin", 0, 0.012, 0.148, 0.022, 0.85, 0.047)
    for k in (-1, 1):
        key = ["Books", "Walk", "Rail", "Coastline"][
            (p * 2 + (k + 1) // 2 + (2 if side < 0 else 0)) % 4
        ]
        f.sign(
            key,
            k * (width / 4 - 0.003),
            0.012,
            0.158,
            width / 2 - 0.034,
            0.799,
            "Aluminium",
            0.025,
            0.011,
            True,
        )
        for u in (-0.61, 0.61):
            x = k * width / 4 + u
            f.box("Brush", x, 0.442, 0.152, 0.17, 0.021, 0.027)
            f.round("Steel", x, 0.448, 0.164, 0.008, 0.156, X, n=28)
        f.round("Angle", k * width / 4, -0.408, 0.172, 0.014, 0.014, Z, n=36)


def nosing(p, i, z):
    # 黄色い直線の端は、支柱の周囲と踏面の継ぎ目に合わせて離す。
    split = -0.39 if z == 0 else -0.473
    divided = i in [0, 2, 5, 8, 11, 14, 15, 16, 19, 22, 25, 28, 30]
    strips = (
        [(-1.906, split - 0.069), (split + 0.069, 1.906)]
        if divided
        else [(-1.906, 1.906)]
    )
    for left, right in strips:
        for a, b in zip([-2, -1, 0, 1], [-1, 0, 1, 2]):
            lo = max(a + 0.002, left)
            hi = min(b - 0.002, right)
            if hi - lo < 0.03:
                continue
            mid = p + Z * (lo + hi) * 0.5
            m.panel("GripBase", mid + Y * 0.001, (0.057, 0.0037, hi - lo), 0.0013)
            m.panel(
                "LipYellow", mid + Y * 0.0031, (0.026, 0.0034, hi - lo - 0.003), 0.0013
            )
            for k in (-1, 1):
                m.panel(
                    "Grit",
                    mid + Y * 0.0033 + k * 0.018 * X,
                    (0.0036, 0.003, hi - lo - 0.004),
                    0.00131,
                )


def wall(e, wall, n, level, side, z, d):
    f = Front(*(wall - 0.159 * n), normal=-n)
    # 左右の広告の高さを同じ段から測る。
    signs = (
        ("School", "ArtFair", "Hike", "Tsubaki")
        if side < 0
        else ("BooksTall", "Spring", "Patisserie", "Gallery")
    )
    for i, s in enumerate((2.96, 4.12, 5.47, 7.99)):
        y = level(s) + 1.762
        f.sign(
            signs[i], side * s, y, -0.057, 0.736, 1.06, "Aluminium", 0.039, 0.018, True
        )
        for k in (-1, 1):
            f.screw(side * s + 0.32 * k, y + 0.509, -0.037)
    for j, s in enumerate((3.212, 6.68)):
        y = (6.464, 5.671)[j]
        f.place("WallLamp", s * side, y, -0.034)
        f.tube(
            "Satin", (s * side, y + 0.024, -0.059), (s * side, 6.916, -0.061), 0.009, 28
        )
        for i in range(2):
            f.box("Satin", s * side, y + 0.195 + 0.194 * i, -0.068, 0.053, 0.029, 0.036)
    f.tube(
        "Satin", (side * 0.152, 6.925, -0.078), (side * 8.203, 6.925, -0.078), 0.01, 32
    )
    for u in (0.172, 0.218):
        f.tube("Satin", (side * u, 6.93, -0.078), (side * u, 7.034, -0.078), 0.009, 28)
    f.box("Plaster", side * 4.23, 5.993, -0.104, 8.382, 0.034, 0.012)
    for h in [6.975, 7.005]:
        f.tube("Polish", (side * 0.031, h, 0.013), (side * 8.392, h, 0.013), 0.014, 38)

    # 端の水平な部分は壁へ返し、斜めの長い部分は踊り場で分ける。
    def p(s, y):
        return wall + e * s + Y * y - n * 0.172

    h = 0.888
    for s, t, y in [(-0.122, 0, 6), (12.194, 12, 0)]:
        q = p(s, y + h)
        handrail([q + n * 0.114, q, p(t, y + h)], Y, 0.055)
        m.pipe("Polish", q + n * 0.099, q + n * 0.117, 0.045, 60)
    for a, b, ya, yb in [(0, d, 6, 3), (d, 12 - d, 3, 3), (12 - d, 12, 3, 0)]:
        m.pipe("Polish", p(a, ya + h), p(b, yb + h), 0.024, 64)
    for s in [d, 12 - d]:
        m.pipe("Brush", p(s - 0.035, 3 + h), p(s + 0.035, 3 + h), 0.025, 64)
    for s in [0.17, 1.18, 2.201, 3.221, 4.244, 5.22, 6.45, 7.65, 8.824]:
        y = 6 - 3 * min(1, s / d) - 3 * max(0, (s - 12 + d) / d)
        f.place("Strap", side * s, y + h - 0.092, -0.054)
    # 最後の数段は壁の代わりに格子があり、左右の列車が見える。
    for i in range(25):
        s = 9.061 + i * 0.123
        height = max(0.007, level(s) - 0.072)
        f.place("Baluster", side * s, height, 0.008)
        f.box("Kick", side * s, height + 0.039, 0.008, 0.126, 0.121, 0.081)
    for a, b in [(9.028, 10.65), (10.65, 12.05)]:
        for h in [0.114, 0.919]:
            m.pipe("Brush", p(a, level(a) + h), p(b, level(min(12, b)) + h), 0.016, 37)
    f.box("Steel", side * 9.028, 2.986, -0.034, 0.093, 5.97, 0.045)


def middle(center, z, level, spans):
    m.part = "Divider"
    m.corner_steps = 5
    line = center - Z * (0.39 if z == 0 else 0.473)

    def p(s, y):
        return line - X * s + Y * y

    def leg(s, y, at):
        foot = p(s, y + (0.027 if s < 0 else 0.018 if s > 12 else -0.0008))
        m.place("FootRing", foot)
        if at > 0:
            m.pipe("Polish", foot, foot + Y * at, 0.0221, 56)
            m.pipe("Brush", foot + Y * (at - 0.062), foot + Y * (at - 0.043), 0.023, 56)

    for start, end in (spans[0], spans[2]):
        a = -0.26 if start == 0 else 6.47
        b = 5.53 if start == 0 else 12.26
        ya = level(start)
        yb = level(end)
        h = 0.906
        round_edge = 0.107
        for s, y, q in [(a, ya, start), (b, yb, end)]:
            leg(s, y, 0)
            handrail([p(s, y + 0.023), p(s, y + h), p(q, y + h)], Z, round_edge)
        m.pipe("Polish", p(start, ya + h), p(end, yb + h), 0.024, 64)
        for idx in (1, 5, 9, 13):
            s = start + (idx + 0.5) * (end - start) / 15
            y = level(s)
            leg(s, y, h + ya + (yb - ya) * (s - start) / (end - start) - y - 0.007)
    m.corner_steps = 3


def lintel(o, z):
    f = Front(*o, normal=X)
    f.sign(
        "Care" if z < 0 else "Optical",
        0,
        6.364,
        0.069,
        3.186,
        1.196,
        "OakFrame",
        0.068,
        0.046,
        True,
    )
    f.sign("SplitLine", 0, 5.459, 0.032, 3.828, 0.492, "Satin", 0.039, 0.016)
    f.box("Aluminium", 0, 5.124, 0.051, 3.893, 0.048, 0.087)
    f.box("Lamp", 0, 5.054, 0.019, 3.796, 0.029, 0.052)
    for i in range(-8, 9):
        f.screw(i * 0.221, 5.133, 0.099)
    for side in (-1, 1):
        f.tube(
            "Satin",
            (1.762 * side, 5.722, 0.056),
            (1.762 * side, 7.067, 0.056),
            0.012,
            32,
        )
        f.box("Brush", 1.769 * side, 6.964, 0.067, 0.086, 0.083, 0.053)
        f.screw(1.768 * side, 6.966, 0.095)
    for k in (-1, 1):
        f.box("Satin", k * 0.536, 4.758, -0.593, 0.029, 0.252, 0.039)
        f.box("Aluminium", k * 0.536, 4.647, -0.593, 0.087, 0.032, 0.137)
    f.place("PlatformTube", 0, 4.619, -0.593)


def floor_directions(center, z):
    f = Front(*center, normal=X)

    def arrow(key, u, d, size):
        f.local(u, 6.012, d, tilt=-pi / 2).mark(key, 0, 0, 0, size, size, thick=0.006)

    if z == 0:
        arrow("RoundExit", -0.912, 1.093, 0.431)
        arrow("RoundEntry", 1.318, 1.093, 0.432)
    else:
        arrow("BlueTurn", -0.421, 1.222, 0.714)
        arrow("RedEntry", 1.279, 1.222, 0.711)
        arrow("RedTurn", -0.418, 2.13, 0.712)
        arrow("RedEntry", 1.276, 2.13, 0.711)
    f.box("Granite", 0, 5.938, 0.051, 3.825, 0.122, 0.099)
    f.box("GripBase", 0, 6.001, 0.042, 3.811, 0.004, 0.065)
    f.box("LipYellow", 0, 6.003, 0.042, 3.801, 0.004, 0.035)


def platform(center, z):
    m.part = "LowerRoom"
    f = Front(-20, 0, z, X)
    # 支柱と電線管に囲まれた降り口。柱の赤白の帯は塗り分け、案内札は別に掛ける。
    for side in (-1, 1):
        pole = f.local(side * 2.272, 0, -0.378)
        pole.round("Plaster", 0, 2.753, 0, 0.242, 5.512, n=114)
        for height in (0.133, 0.73, 1.88, 4.51):
            pole.round("Steel", 0, height, 0, 0.251, 0.048, n=116)
        for h in (0.81, 1.456):
            pole.round("SignalRed", 0, h, 0, 0.248, 0.133, n=116)
            for j in range(12):
                g = pole.local(0, 0, 0, yaw=j * pi / 6)
                g.local(0, h, 0.248, roll=-0.49).box(
                    "Ivory", 0, 0, 0, 0.057, 0.143, 0.006
                )
        pole.sign("Halt", 0, 1.131, 0.266, 0.344, 0.431, "Satin", 0.071, 0.017)
        pole.tube(
            "Polish",
            (side * 0.237, 0.096, 0.161),
            (side * 0.237, 4.893, 0.161),
            0.019,
            42,
        )
        pole.box("Aluminium", 0, 4.917, 0, 0.598, 0.289, 0.671)
        pole.box("Joint", 0, 4.721, 0, 0.503, 0.102, 0.679)
        # 有効幅を確保し、ホームの方向を示す小さな丸札を吊る。
        b = f.local(side * 1.718, 3.051, -1.131)
        b.round("Polish", 0, 0, 0, 0.226, 0.046, Z, n=125)
        b.round("Ivory", 0, 0, 0.026, 0.216, 0.017, Z, n=125)
        b.mark("Ascend" if side < 0 else "Descend", 0, 0, 0.038, 0.349, 0.349)
        b.box("Brush", 0, 0.824, 0, 0.036, 1.321, 0.036)
        b.round("Satin", 0, 0.216, 0, 0.039, 0.072, n=52)
    for i in range(4):
        g = f.local(0, 4.53, -0.786 - i * 3.502)
        g.box("Angle", 0, 0.038, 0, 5.306, 0.139, 0.237)
        for x in (-2.17, -0.84, 0.84, 2.17):
            g.box("Joint", x, 0.742, 0.009, 0.154, 1.433, 0.158)
            for k in (-1, 1):
                g.round("Steel", x + k * 0.039, 0.171, 0.097, 0.019, 0.043, Z, n=32)
        g.place("PlatformTube", 0, -0.109, 0.081)
    f.box("Ink", 0, 2.919, -1.336, 3.871, 0.447, 0.148)
    f.sign(
        "Lower56" if z < 0 else "Lower34",
        0.606,
        2.919,
        -1.254,
        2.536,
        0.402,
        "Aluminium",
        0.088,
        0.018,
    )
    f.box("Charcoal", -1.28, 2.919, -1.251, 1.195, 0.415, 0.051)
    for s in (-1, 1):
        f.box("Kick", s * 1.233, 3.784, -1.337, 0.039, 1.373, 0.091)
    for i in range(-6, 7):
        for j in range(2):
            f.place("LandingDots", i * 0.3, 0.005, -0.166 - j * 0.3)
    for i in range(-13, 14):
        f.place("LandingGuide", i * 0.3, 0.005, -2.312)
    for i in range(5):
        f.place("LandingGuide", -1.42, 0.005, -0.785 - 0.3 * i, yaw=pi / 2)
    for side in (-1, 1):
        f.local(0.331 + side * 0.983, 0.011, -1.427, tilt=-pi / 2).mark(
            "FloorExit" if side < 0 else "FloorEntry",
            0,
            0,
            0,
            0.744,
            1.258,
            thick=0.006,
        )
        for i in range(2):
            f.box(
                "Brush", side * (2.059 + i * 0.177), 4.252, -6.212, 0.112, 0.27, 11.348
            )
        for j in range(4):
            f.tube(
                "Cable",
                (side * (1.869 + j * 0.061), 4.309, -0.474),
                (side * (1.869 + j * 0.061), 4.309, -11.634),
                0.028,
                32,
            )
    f.box("PlatformStone", 0, 0.001, -8.397, 6.234, 0.012, 16.75)
    for k in (-1, 1):
        for i in range(8):
            u = k * 2.91
            f.local(u, 0.009, -1.534 - i * 1.993, tilt=-pi / 2).mark(
                "Queue", 0, 0, 0, 0.363, 1.985
            )
        f.box("Tarmac", k * 3.553, -0.002, -8.397, 0.877, 0.014, 16.758)
        f.box("Steel", k * 3.989, 0.003, -8.397, 0.011, 0.011, 16.759)


def sign_back(f):
    # 出発点から正面に見える広告灯の裏。写真には表しか写らないので、納まりは推定。
    # 番線案内の裏と同じく、灯具を替える蓋、放熱口、電線の引き込みを付ける。
    for y in (-0.281, 0.281):
        f.box("Satin", 0, y, 0.006, 2.681, 0.024, 0.02)
    for x in (-1.329, 1.329):
        f.box("Satin", x, 0, 0.006, 0.024, 0.586, 0.02)
    for i in (-1, 0, 1):
        g = f.local(i * 0.872, 0, 0.007)
        g.box("Angle", 0, 0, 0, 0.852, 0.516, 0.014)
        for u in (-1, 1):
            g.box("Satin", u * 0.424, 0, 0.003, 0.007, 0.518, 0.015, 0.0018)
            for v in (-1, 0, 1):
                g.screw(u * 0.396, v * 0.226, 0.009)
        for k in range(9):
            g.box("Seal", 0, 0.112 + k * 0.014, 0.0075, 0.43, 0.0055, 0.003, 0.00131)
        g.round("Steel", -0.33, -0.012, 0.012, 0.014, 0.011, Z, n=40)
        g.box("Seal", -0.33, -0.012, 0.0185, 0.015, 0.003, 0.003, 0.00131)
    f.box("Joint", 0.52, 0.249, 0.032, 0.164, 0.094, 0.046)
    f.tube("Cable", (0.52, 0.29, 0.032), (0.52, 0.516, 0.032), 0.011, 28)
    f.sign("Inspection", -0.86, -0.13, 0.022, 0.196, 0.071, "Steel", 0.009, 0.009)


def gallery():
    m.part = "WestRoof"
    # 写真で3・4番線の上にも梁が続く。以前の吹き抜けの端から南へ天井を延ばす。
    f = Front(-12.4, 0, 0)
    f.box("Ivory", 0, 14.568, 3.44, 17.2, 0.143, 6.893)
    for i in range(55):
        f.place("CeilingSlat", 0, 14.47, 0.061 + i * 0.125)
    for t in np.arange(-8.52, 8.55, 1.43):
        f.place("UpperBeam", t, 14.32, 3.446)
    f.box("Plaster", 0, 12.46, 6.898, 17.206, 4.144, 0.143)
    f.box("Plaster", -8.601, 13.52, 3.44, 0.227, 2.037, 6.941)
    for h in (13.14, 14.04):
        f.box("Navy", -8.471, h, 3.44, 0.034, 0.237, 6.896)
        f.box("Navy", 0, h, 6.777, 17.195, 0.237, 0.036)
    for i in range(11):
        x = -8.536 + i * 1.696
        f.box("Brush", x, 12.436, 6.733, 0.019, 3.963, 0.041)
        f.box("GlassBay", x + 0.842, 13.694, 6.737, 1.658, 0.592, 0.059)
        f.box("Angle", x + 0.842, 13.321, 6.694, 1.681, 0.039, 0.062)
        f.box("Brush", x + 0.842, 13.67, 6.685, 0.034, 0.678, 0.071)
    for x in (-7.961, -2.501, 4.472):
        # 斜材の荷重は下弦の継手へ落ちる。吊り板の棒はその下から出す。
        for y in (11.492, 14.031):
            f.box("Ivory", x, y, 3.44, 0.142, 0.166, 6.896)
            for k in (-1, 1):
                f.box("Ivory", x, y + k * 0.078, 3.44, 0.207, 0.018, 6.898)
        for i in range(3):
            c = 0.021 + 2.274 * i
            f.beam("Ivory", (x, 11.51, c), (x, 13.956, c + 2.264), 0.094, 0.118, axis=X)
            f.beam("Ivory", (x, 13.956, c), (x, 11.51, c + 2.264), 0.083, 0.092, axis=X)
            f.box("Ivory", x, 12.77, c, 0.13, 2.412, 0.13)
            for y in (11.524, 13.941):
                f.box("Ivory", x, y, c, 0.227, 0.302, 0.274)
                for k in (-1, 1):
                    for j in (-1, 1):
                        f.round(
                            "Steel",
                            x + 0.119,
                            y + 0.077 * k,
                            c + 0.072 * j,
                            0.014,
                            0.039,
                            X,
                            n=24,
                        )
        for i in (-1, 1):
            f.tube("Brush", (x, 10.401, i * 1.49), (x, 11.49, i * 1.49), 0.022, 24)
        for i in range(4):
            f.place("PlatformTube", x, 11.269, 0.895 + i * 1.653, yaw=pi / 2)
    # 天井と額の間に口が開かないように、低い側からも見切りを入れる。
    for k in range(8):
        f.box("Aluminium", -8.47, 12.329, k * 0.942, 0.051, 0.057, 0.935)
    f.box("Plaster", -0.25, 11.451, 6.621, 17.834, 1.969, 0.281)
    f.box("Lamp", -0.25, 10.423, 6.532, 17.821, 0.039, 0.162)
    b = Front(-13.716, 0, 0.162, X)
    b.box("Plaster", 0, 11.073, 0, 13.216, 1.383, 0.218)
    b.box("Panel", 0, 12.898, -0.181, 13.216, 2.286, 0.249)
    b.box("Navy", 0, 13.116, -0.036, 13.21, 0.274, 0.051)
    b.box("Steel", 0, 10.389, 0.105, 13.221, 0.083, 0.194)
    b.box("Lamp", 0, 10.33, 0.116, 13.183, 0.038, 0.116)
    b.box("Brush", 0, 11.754, 0.116, 13.213, 0.02, 0.061)
    for j in range(-5, 6):
        b.box("Joint", 1.237 * j, 11.072, 0.113, 0.011, 1.313, 0.014)
        b.box("Brush", 1.237 * j, 12.913, -0.039, 0.027, 2.351, 0.047)
        b.screw(1.237 * j, 10.569, 0.126)
        b.screw(1.237 * j, 11.57, 0.126)
    for j, name in enumerate(("College", "GardenTour", "EveningClass")):
        b.sign(
            name,
            -3.321 + j * 2.903,
            9.856,
            0.109,
            2.647,
            0.557,
            "Charcoal",
            0.102,
            0.037,
            True,
        )
        for k in (-1, 1):
            b.box(
                "Steel",
                -3.32 + j * 2.903 + k * 1.174,
                10.351,
                0.041,
                0.043,
                0.371,
                0.05,
            )
        sign_back(b.local(-3.321 + j * 2.903, 9.856, 0.006, yaw=pi))
    # 改札南側から見える食品店の庇に合わせて、売場の奥を一段暗くする。
    stall = Front(-26.474, 6, 11.315, X)
    stall.box("Ivory", 0, 1.676, -0.746, 4.314, 3.344, 1.155)
    stall.box("OakFrame", 0, 2.73, -0.054, 4.536, 0.98, 0.388)
    stall.box("Cable", 0, 1.148, -0.153, 4.361, 2.281, 0.011)
    stall.sign("Shop", 0, 2.795, 0.169, 1.528, 0.465, "Bronze", 0.031, 0.023)
    stall.box("Lamp", 0, 2.235, 0.057, 4.29, 0.024, 0.139)
    for j in range(8):
        x = 0.531 * (j - 3.5)
        stall.box("CedarPanel", x - 0.264, 1.102, -0.084, 0.019, 2.197, 0.142)
        for i in range(6):
            y = 0.204 + i * 0.307
            stall.box("OakFrame", x, y, -0.029, 0.523, 0.019, 0.223)
            stall.box("LabelPaper", x, y + 0.008, 0.071, 0.229, 0.044, 0.012)
            for k in range(5):
                stall.place(
                    "Sample" + str((k // 3 + j + 2 * i) % 8),
                    x + (k - 2) * 0.09,
                    y + 0.013,
                    -0.007,
                    yaw=0.076 * k,
                )
    for j in range(6):
        stall.box("Plaster", -0.618 * j + 1.549, 2.793, 0.147, 0.014, 0.981, 0.015)
    stall.sign(
        "Promotion", 1.65, 1.56, 0.117, 0.684, 0.951, "Aluminium", 0.053, 0.018, True
    )
    stall.box("Glazing", 0, 1.143, 0.094, 4.344, 2.215, 0.012)


def north_end():
    m.part = "NorthCeiling"
    for i in range(7):
        x = -19.596 + 2.342 * i
        f = Front(x, 10.221, -19, X)
        f.box("Ivory", 0, 0, 0, 5.402, 0.213, 0.138)
        for h in (-0.099, 0.099):
            f.box("Satin", 0, h, 0, 5.4, 0.026, 0.196)
        f.box("Joint", 0, 0, 0, 0.379, 0.224, 0.192)
        for s in (-1, 1):
            for k in (-1, 1):
                f.screw(s * 0.112, k * 0.061, 0.099)
        if i % 2 == 0:
            f.place("PlatformTube", -0.806, -0.171, 0.066)
            f.place("PlatformTube", 0.806, -0.171, 0.066)
    f = Front(-25.687, 6, -18.978, X)
    f.box("OakFrame", 0, 1.534, -0.34, 4.079, 3.089, 0.72)
    for i in range(7):
        f.box(
            "CedarPanel",
            (i - 3) * 0.613,
            1.434,
            0.077,
            0.604,
            2.862,
            0.081,
            tint=0.873 + 0.017 * i,
        )
    f.box("Joint", 0, 3.032, 0.117, 4.318, 0.194, 0.097)
    f.box("Lamp", 0, 3.107, 0.169, 4.217, 0.023, 0.018)
    for i in range(5):
        f.box("Ivory", 0, 2.817 + i * 0.041, 0.176, 4.262, 0.038, 0.037)
    f.sign("Promotion", 0.969, 1.37, 0.169, 0.817, 1.164, "Angle", 0.048, 0.023, True)
    for i in range(3):
        f.sign(
            "School",
            -0.617 * i - 0.204,
            1.414,
            0.154,
            0.57,
            0.828,
            "Aluminium",
            0.031,
            0.014,
            True,
        )
    f.box("Navy", -0.075, 0.561, 0.568, 4.416, 1.113, 0.82)
    f.box("Brush", -0.075, 1.137, 0.568, 4.424, 0.071, 0.878)
    f.box("Ivory", -0.074, 1.184, 0.568, 4.446, 0.026, 0.937)
    dispenser.cabinet(Front(-20.99, 6, -17.269, X))
    m.part = "NorthCeiling"
    # 西から見て北を塞ぐ店の側壁。建具には乳白ガラスを交互に挟む。
    g = Front(-12.182, 6, -20.904, Z)
    # 裏は階段室の漆喰の壁。面をそろえると、どちらが手前か決まらず点滅する。
    g.box("OakFrame", 0, 2.857, -0.068, 8.461, 2.812, 0.151)
    for j in range(10):
        q = (j - 4.5) * 0.829
        g.box("CedarPanel", q, 2.705, 0.035, 0.777, 2.839, 0.052)
        for u in (-0.366, 0.366):
            g.box("Bronze", q + u, 2.73, 0.093, 0.048, 2.881, 0.071)
        g.box("SetGlass", q, 2.888, 0.085, 0.691, 2.257, 0.029)
    g.box("Ivory", 0, 4.267, 0.071, 8.36, 0.16, 0.111)
    g.box("Plaster", 4.236, 2.224, 0.031, 0.265, 4.475, 0.392)
    g.sign("Security", 4.233, 1.373, 0.235, 0.194, 0.067, "Angle", 0.012, 0.008)
