"""ホーム下のレール、締結具、砕石、向かいの広告と塀。"""

from math import cos, pi
from random import Random

import numpy as np
from display import Front, rotate
from form import elbow
from workshop import X, Y, Z, m, unit


def stone_patch(index):
    # 割れた石の輪郭は不等辺。角ごとに小さく円弧を取ってから上面も面取りする。
    m.part = "Stone" + str(index)
    rng = Random(3733 + index)
    for i in range(15):
        for j in range(14):
            size = rng.uniform(0.032, 0.067)
            height = size * rng.uniform(0.482, 1.152)
            n = rng.randint(4, 7)
            x = (i - 7) * 1.25 / 15 + rng.uniform(-0.026, 0.026)
            z = (j - 6.5) * 1.12 / 14 + rng.uniform(-0.027, 0.027)
            offset = -0.003 + rng.uniform(-0.016, 0.021)
            angles = 2 * pi * np.arange(n) / n + np.array(
                [rng.uniform(-0.261, 0.261) for _ in range(n)]
            )
            nodes = np.stack([np.cos(angles), np.sin(angles)], axis=1)
            # 各辺の外向き法線の間を補い、礫の割れ目を丸める。
            lines = unit(np.roll(nodes, -1, axis=0) - nodes)
            normals = np.column_stack((lines[:, 1], -lines[:, 0]))
            ul = np.arctan2(normals[:, 1], normals[:, 0])
            dif = (ul - np.roll(ul, 1)) % (2 * pi)
            # ホームより約 1 m 低い軌道では、石の角と端を二分割しても
            # カメラから見た丸みのずれは半画素に収まる。
            steps = 2
            t = ul[:, None] + dif[:, None] * np.linspace(-1, 0, steps + 1)
            shape = np.stack([np.cos(t), np.sin(t)], axis=-1)
            r = 0.00216
            p = (
                nodes[:, None] * np.array([size, size * rng.uniform(0.68, 1.12)])
                + r * shape
            )
            section = (
                p.reshape(-1, 2),
                shape.reshape(-1, 2),
                r * (1 - cos(dif.max() / (2 * steps))),
            )
            q = rotate(
                rng.random() * pi, rng.uniform(-0.44, 0.44), rng.uniform(-0.56, 0.56)
            )
            center = np.array([x, offset, z])
            axis = q[:, 1]
            m.sweep(
                "Rock",
                [center - axis * height / 2, center + axis * height / 2],
                axis,
                q[:, 0],
                section,
                0.00152,
                tint=rng.uniform(0.526, 1.07),
                uv_scale=1.3,
                end_steps=2,
            )


def fasteners():
    m.part = "TrackSleeper"
    f = Front()
    f.box("SleepWood", 0, 0.026, 0, 0.227, 0.144, 2.337, 0.0047)
    for k in (-1, 1):
        g = f.local(0, 0.092, k * 0.535)
        g.box("TiePlate", 0, 0.016, 0, 0.249, 0.037, 0.378, 0.0032)
        g.box("Ink", 0, 0.04, 0, 0.176, 0.019, 0.181)
        for j in (-1, 1):
            g.round("Oxide", 0, 0.047, j * 0.121, 0.043, 0.029, n=28)
            g.round("TrackBolt", 0, 0.068, j * 0.121, 0.031, 0.039, n=24)
            g.box("TrackSteel", 0, 0.079, j * 0.079, 0.095, 0.015, 0.085)
            # ばねクリップは軌道の底面の縁を上から押さえる。
            points = [
                (-0.084, 0.067, j * 0.071),
                (-0.084, 0.067, j * 0.158),
                (0.084, 0.067, j * 0.158),
                (0.084, 0.067, j * 0.071),
            ]
            elbow("Rust", [g(*p) for p in points], Y, 0.032, 0.0092, 22)
    m.part = "SteelRail"
    f.box("RailWear", 0, 0.176, 0, 4.04, 0.161, 0.024, 0.0036)
    f.box("Rust", 0, 0.151, 0, 4.045, 0.029, 0.146, 0.0046)
    f.box("RailWear", 0, 0.163, 0, 4.051, 0.026, 0.069, 0.004)
    f.box("RailHead", 0, 0.237, 0, 4.045, 0.043, 0.072, 0.0048)
    for k in [-1, 1]:
        f.box("TrackSteel", 0, 0.257, 0.013 * k, 4.043, 0.009, 0.029, 0.0036)
        f.box("Rust", 0, 0.213, 0.021 * k, 4.033, 0.016, 0.035)
    m.part = "CableTrough"
    f.box("PodStone", 0, 0.012, 0, 0.618, 0.066, 0.225)
    f.box("Cement", 0, 0.047, 0, 0.612, 0.017, 0.228)
    for k in [-1, 1]:
        f.round("TiePlate", k * 0.232, 0.057, 0.062, 0.012, 0.006, n=22)
    m.part = "BraceSignal"
    f.box("Alert", 0, 0.091, 0, 0.322, 0.156, 0.411, 0.0049)
    f.box("Coal", 0, 0.031, 0, 0.397, 0.047, 0.497)
    f.box("SafetyOchre", 0, 0.167, 0, 0.294, 0.016, 0.37)
    for k in [-1, 1]:
        for j in [-1, 1]:
            f.round("TrackBolt", k * 0.119, 0.179, j * 0.158, 0.018, 0.021, n=23)
    f.local(0, 0.182, 0, tilt=-pi / 2).mark("Service", 0, 0, 0, 0.216, 0.126)


def track():
    fasteners()
    stone_patch(0)
    stone_patch(1)
    m.part = "TrackBed"
    f = Front()
    rng = Random(484)
    bed_y = -1.123
    for z in (-26.25, -11.75, -7.25):
        # 軌条の頭は従来の車輪と同じ高さ。道床との間にまくらぎを挟む。
        f.box("StoneBed", -84.514, -1.084, z, 97.084, 0.082, 4.515)
        for j in range(78):
            x = -36.56 - j * 1.25
            for k in [-1.5, -0.5, 0.5, 1.5]:
                f.place(
                    f"Stone{j % 2}",
                    x,
                    -1.013,
                    z + k * 1.12,
                    yaw=pi * (rng.random() > 0.5),
                    tint=(rng.uniform(0.74, 1.02),) * 3,
                )
        for j in range(152):
            f.place("TrackSleeper", -36.31 - 0.638 * j, bed_y, z)
        for k in (-1, 1):
            for j in range(24):
                f.place("SteelRail", -38.018 - j * 4.04, bed_y, z + 0.535 * k)
        for k in range(7):
            x = -43.33 - k * 13.298
            f.place("BraceSignal", x, -0.993, z)
    for i in range(157):
        f.place("CableTrough", -36.269 - 0.618 * i, -1.015, -9.5)
    for j in range(8):
        x = -40.142 - 11.884 * j
        f.tube("Cable", (x, -0.914, -12.797), (x - 0.519, -0.937, -6.911), 0.014, 27)
        f.box("RailWear", x - 0.238, -0.903, -9.44, 0.119, 0.047, 0.472)
    for k in range(14):
        x = -32.76 - k * 7.422
        g = Front(x, 0, -28.651)
        g.box("BaseIron", 0, 2.771, 0, 0.117, 7.721, 0.14)
        g.box("IronPaint", 0, 4.857, 1.624, 0.091, 0.113, 3.413)
        g.beam("Cable", (0, 5.615, 0.103), (0, 4.883, 3.114), 0.028, 0.033, axis=X)
        for j in (1.67, 2.311, 3.009):
            g.round("Coal", 0, 4.609, j, 0.034, 0.513, n=28)
            for h in range(6):
                g.round("Ivory", 0, 4.664 + h * 0.034, j, 0.061, 0.017, n=35)


def garden():
    # 塀の割れ目と看板の足元に草が伸びる。葉脈に沿って曲げた板の両面を閉じる。
    rng = Random(23943)
    for i in range(3):
        m.part = f"Grass{i}"
        for j in range(6):
            h = rng.uniform(1.174, 2.379)
            seed = np.array(
                [rng.uniform(-0.39, 0.39), -0.041, rng.uniform(-0.175, 0.161)]
            )
            end = seed + [rng.uniform(-0.387, 0.387), h, rng.uniform(-0.17, 0.184)]
            m.pipe("Reed", seed, end, 0.0042, 18)
            for k in range(6):
                p = seed + (end - seed) * (0.324 + 0.131 * k)
                f = Front(
                    *p,
                    basis=rotate(
                        rng.uniform(-2, 2),
                        rng.uniform(-0.76, 0.324),
                        rng.uniform(-1.22, 1.22),
                    ),
                )
                l = rng.uniform(0.077, 0.138)
                r = rng.uniform(0.017, 0.043)
                ts = np.linspace(0, 1, 19)
                path = np.array([f(0, t * l, 0.025 * t * t) for t in ts])
                v = unit(np.gradient(path, axis=0))
                section = m.rect(r, 0.0034, 0.00145, 4)
                m.sweep(
                    "Twig",
                    path,
                    v,
                    f.u,
                    section,
                    0.00117,
                    rng.uniform(0.684, 1.187),
                    path_error=0.000049,
                )


def wall():
    m.part = "Boundary"
    f = Front()
    f.box("Retaining", 0, -0.572, 0, 4.653, 1.032, 0.204)
    f.box("PodStone", 0, -0.051, 0.029, 4.648, 0.083, 0.283)
    for i in range(12):
        x = (i - 5.5) * 0.388
        f.box("PodStone", x, -0.172, 0.121, 0.38, 0.212, 0.047)
        for k in range(4):
            f.box("Ink", x + (k - 1.5) * 0.073, -0.159, 0.149, 0.034, 0.09, 0.011)
    for j in range(2):
        f.box("Mortar", 0, -0.46 - j * 0.389, 0.106, 4.621, 0.018, 0.018)
    for x in (-2.264, 0, 2.264):
        f.box("BeamEdge", x, 0.286, 0.11, 0.066, 1.83, 0.071)
        f.box("PodStone", x, -0.158, 0.112, 0.147, 0.342, 0.175)
        f.round("Steel", x, 0.717, 0.158, 0.016, 0.032, Z, n=24)
    for h in range(5):
        f.round("Steel", 0, 0.158 + h * 0.202, 0.139, 0.013, 4.665, X, n=28)
    m.part = "WallBay"
    f.box("StationTile", 0, 3.89, 0, 4.659, 9.859, 0.373)
    for y in [0, 3.224, 6.392]:
        f.box("BrickTrim", 0, y, 0.236, 4.644, 0.156, 0.343)
        f.box("Brush", 0, y + 0.082, 0.311, 4.647, 0.034, 0.237)
        for i in [-1, 1]:
            f.box("Seal", 1.128 * i, y + 1.701, 0.207, 1.767, 1.332, 0.118)
            f.box("BluePane", 1.128 * i, y + 1.701, 0.296, 1.692, 1.277, 0.064)
            f.box("BaseIron", 1.128 * i, y + 1.701, 0.327, 0.039, 1.244, 0.031)
            for k in (-1, 1):
                f.box(
                    "Gutter",
                    1.128 * i,
                    y + 1.701 + k * 0.634,
                    0.347,
                    1.746,
                    0.039,
                    0.043,
                )
        for k in range(13):
            f.box("Alloy", (k - 6) * 0.356, y + 0.609, 0.753, 0.024, 1.112, 0.038)
        f.box("Stanchion", 0, y + 1.183, 0.757, 4.657, 0.066, 0.064)
        f.box("Gutter", 0, y + 0.024, 0.492, 4.665, 0.157, 0.621)
    f.round("PipeSkin", 2.204, 3.482, 0.418, 0.056, 8.985, n=48)
    m.part = "AdFrame"
    f.box("Angle", 0, 1.827, 0, 3.253, 1.777, 0.181)
    for k in (-1, 1):
        f.box("Gutter", 0, 1.827 + k * 0.863, 0.081, 3.259, 0.046, 0.067)
        f.box("LightMetal", 1.606 * k, 1.827, 0.083, 0.044, 1.762, 0.069)
        f.box("BaseIron", k * 1.162, 0.716, -0.084, 0.091, 2.824, 0.127)
        f.box("Steel", k * 1.162, 0.039, -0.086, 0.274, 0.066, 0.263)
        f.beam(
            "Stanchion",
            (k * 1.163, 1.265, -0.135),
            (k * 1.171, 0.012, -0.758),
            0.046,
            0.049,
            axis=X,
        )
        f.box("IronPaint", k * 1.228, 2.774, 0.163, 0.051, 0.118, 0.376)
    f.box("Alloy", 0, 2.808, 0.337, 3.289, 0.091, 0.108)
    f.box("Lamp", 0, 2.752, 0.328, 3.192, 0.021, 0.052)
    for j in range(10):
        for k in (-1, 1):
            f.round(
                "TrackBolt",
                (j - 4.5) * 0.316,
                1.826 + k * 0.85,
                0.12,
                0.005,
                0.008,
                Z,
                n=22,
            )


def outskirts():
    garden()
    wall()
    m.part = "Street"
    rng = Random(780)
    for j in range(21):
        x = -35.43 - 4.65 * j
        f = Front(x, 0, -29.34)
        f.place("Boundary", 0, 0, 0)
        for i in range(6):
            f.place(
                f"Grass{(j + i) % 3}",
                rng.uniform(-2.17, 2.17),
                -0.984,
                rng.uniform(0.48, 1.021),
                yaw=rng.uniform(-pi, pi),
                scale=(1, rng.uniform(0.784, 1.394), 1),
            )
        if j in [3, 4, 5, 6, 7, 8, 9, 15, 16, 17]:
            f.place("WallBay", 0, 0, -0.991, tint=(rng.uniform(0.687, 0.983),) * 3)
        else:
            f.box("StationTile", 0, 3.114, -0.824, 4.649, 8.325, 0.47)
            for k in (-1, 1):
                f.round("Oxide", k * 1.87, 2.962, -0.522, 0.085, 7.843, n=57)
                for h in range(5):
                    f.round(
                        "Stanchion",
                        k * 1.87,
                        -0.052 + h * 1.341,
                        -0.514,
                        0.097,
                        0.066,
                        n=52,
                    )
            for u in range(5):
                f.box("BrickTrim", 0.891 * (u - 2), 2.891, -0.583, 0.026, 7.736, 0.021)
    # 緑の壁と看板の列を線路より奥に置く。表は通常の文字と自作した図柄。
    for j, key in enumerate((4, 2, 5, None, 0, 2, 1, 2, 3, 1, 2, 5, 0, 3)):
        x = -97.24 + j * 5.016
        if key is None:
            continue
        f = Front(x, 0, -28.633)
        f.place("AdFrame", 0, -0.303, 0, scale=(1.493, 1.428, 1))
        f.mark(f"Ad{key}", 0, 2.306, 0.095, 4.737, 2.366)
        f.box("NameFilm", 0, 2.306, 0.103, 4.758, 2.384, 0.009)
    for i in range(9):
        f = Front(-103.571 - i * 2.704, 0, -28.711)
        f.box("GreenPaint", 0, 0.361, 0, 2.698, 1.057, 0.031)
        f.box("StationTile", 0, 2.834, -1.332, 2.717, 7.804, 0.349)
        if i % 2:
            f.box("BluePane", 0, 2.998, -1.116, 1.347, 0.966, 0.148)
            f.box("Stanchion", 0, 2.497, -0.949, 1.591, 0.078, 0.381)
        for k in [-1, 1]:
            f.box("BaseIron", 1.315 * k, 0.017, 0, 0.055, 1.817, 0.066)
    f = Front(-68.6, 0, -3.51, -Z)
    f.box("StationTile", 0, 6.528, -1.57, 18.468, 3.911, 4.176)
    for j in range(-3, 4):
        g = f.local(j * 2.491, 6.452, 0.539)
        g.box(
            "GlowingPane" if j in (-2, 1) else "BluePane", 0, 0, 0, 1.815, 1.434, 0.073
        )
        g.box("Flashing", 0, -0.669, 0.068, 1.898, 0.079, 0.238)
        for k in [-1, 0, 1]:
            g.box("Gutter", k * 0.883, 0, 0.051, 0.051, 1.466, 0.044)
        g.box("Stanchion", 0, -0.283, 0.102, 1.77, 0.044, 0.043)
        g.box("ApronSteel", 0, -1.094, 0.112, 2.492, 0.117, 0.081)
        for k in (-1, 1):
            g.box("Stanchion", k * 1.21, -1.53, 0.087, 0.032, 1.41, 0.057)
    f.box("Gutter", 0, 4.54, 0.276, 18.559, 0.231, 1.306)
    for i in range(6):
        g = Front(-59.682 - i * 3.019, 0, 9.258, -Z)
        g.box("StationTile", 0, 1.644, -0.319, 3.018, 3.294, 0.579)
        g.box("Retaining", 0, -0.537, -0.217, 3.016, 1.124, 0.662)
        g.box("Porcelain", 0, 1.849, 0.017, 2.961, 2.744, 0.142)
        g.box("Joint", 0, 0.272, 0.087, 2.969, 0.457, 0.189)
        g.box("Satin", 0, 3.347, 0.061, 3.017, 0.228, 0.317)
        g.box("Lamp", 0, 3.191, 0.204, 2.593, 0.033, 0.096)
        for side in [-1, 1]:
            x = side * 0.673
            g.box("Brush", x, 1.313, 0.109, 1.301, 2.478, 0.055)
            g.box("FrameWhite", x, 1.313, 0.157, 1.204, 2.393, 0.063)
            g.box("Coal", x, 1.212, 0.202, 0.262, 0.073, 0.056)
            g.sign(
                "Recycling" if side < 0 else "RoomRules",
                x,
                1.618,
                0.214,
                0.542,
                0.339,
                "Aluminium",
                0.024,
                0.013,
                True,
            )
        g.box("BeamPaint", 1.458, 1.898, 0.262, 0.154, 3.792, 0.168)
        g.box("PodStone", 1.452, 0.298, 0.262, 0.236, 0.582, 0.232)
        g.tube("PipeSkin", (-1.381, 0.012, 0.243), (-1.381, 3.545, 0.243), 0.056, 38)

    f.box("BeamPaint", 0, 8.491, 0.42, 18.463, 0.222, 1.116)


def build():
    track()
    outskirts()
