"""床タイル、縁石、乗車位置、ホーム端。乗車位置は車両の扉から求める。"""

from math import pi
from random import Random

from detail import plate, raised_dots
from display import Front
from workshop import X, Z, m


def templates():
    raised_dots("PlatformDots")
    f = Front()
    for key, mat in [
        ("Paver", "Paving"),
        ("Repair", "Cement"),
        ("Border", "DeckEdge"),
        ("DarkEdge", "Tarmac"),
    ]:
        m.part = key
        f.box(mat, 0, -0.023, 0, 89 / 296 - 0.0038, 0.061, 0.296, 0.0021)
    m.part = "Coping"
    f.box("Coping", 0, -0.026, 0, 89 / 296 - 0.003, 0.061, 0.589, 0.0028)
    f.box("OrangeBand", 0, 0.005, 0.237, 89 / 296 - 0.0031, 0.009, 0.117)
    for x in [-0.122, 0.122]:
        f.round("BoltIron", x, 0.009, 0.226, 0.006, 0.0036, n=23)
    m.part = "Slot"
    f.box("Coal", 0, 0.004, 0, 0.296, 0.011, 0.412)
    for i in range(12):
        f.box("LightMetal", (i - 5.5) * 0.024, 0.011, 0, 0.015, 0.021, 0.405)
    f.box("OrangeBand", 0, 0.011, 0.237, 0.297, 0.013, 0.117)
    m.part = "DeckEnd"
    f.box("Cement", 0, -0.169, 0, 2.224, 0.314, 0.371)
    f.box("BeamEdge", 0, -0.334, 0.141, 2.22, 0.071, 0.061)
    f.box("Gutter", 0, -0.418, 0.186, 2.219, 0.083, 0.125)
    f.box("Alert", 0, -0.583, 0.014, 2.22, 0.041, 0.032)
    for i in range(6):
        x = (i - 2.5) * 0.371
        f.box("PodStone", x, -0.116, 0.201, 0.363, 0.165, 0.054)
        for s in (-1, 1):
            f.round("BoltIron", x + 0.136 * s, -0.136, 0.237, 0.013, 0.026, Z, n=24)
    for s in (-1, 1):
        f.box("Stanchion", s * 0.977, -0.392, 0.17, 0.056, 0.208, 0.134)
        f.box("Stanchion", s * 0.977, -0.169, 0.218, 0.069, 0.328, 0.03)
        f.round("Steel", s * 0.977, -0.256, 0.254, 0.017, 0.02, Z, n=28)
    m.part = "SupportBay"
    f.box("PodStone", 0, -0.741, 0, 4.444, 0.655, 0.434)
    for i in range(12):
        x = (i - 5.5) * 0.37
        f.box("Flashing", x, -0.446, 0.231, 0.362, 0.152, 0.029)
        for s in (-1, 1):
            f.round("BoltIron", x + s * 0.124, -0.473, 0.261, 0.011, 0.023, Z, n=20)
    f.box("Alert", 0, -0.639, 0.233, 4.446, 0.049, 0.027)
    for j in range(2):
        f.round("Cable", 0, -0.537 + j * 0.034, 0.258, 0.016, 4.452, X, n=24)
    m.part = "PanelLine"
    # 床の塗装。浮かせると側面と下の影が 1 画素前後で見え隠れし、遠くで点滅する。
    f.box("SafetyOchre", 0, -0.003, 0, 0.036, 0.003, 1.42, 0.0014)
    m.part = "ArrowUp"
    f.local(0, 0.012, 0, tilt=-pi / 2).mark("ArrowStop", 0, 0, 0, 0.244, 0.244)
    m.part = "PatchTile"
    f.box("WearMetal", 0, 0.012, 0, 1.584, 0.006, 0.11)
    for v in [-0.031, 0, 0.031]:
        f.box("Satin", 0, 0.015, v, 1.541, 0.003, 0.005, 0.00136)
    m.part = "Discard"
    f.box("Satin", 0, 0.04, 0, 1.358, 0.069, 0.614)
    for k in range(3):
        x = (k - 1) * 0.45
        f.box("Bronze", x, 0.532, 0, 0.441, 0.94, 0.589)
        f.box("Brush", x, 0.507, 0, 0.418, 0.778, 0.606)
        f.box("Ivory", x, 0.853, 0, 0.437, 0.132, 0.608)
        for s in [-1, 1]:
            g = f.local(x, 0, s * 0.307, yaw=0 if s > 0 else pi)
            plate(g, "Ink", 0, 0.955, 0, 0.339, 0.118, 0.041, 0.043)
            plate(g, "Seal", 0, 0.965, 0.024, 0.293, 0.094, 0.02, 0.039)
            g.mark("Recycling", 0, 0.766, 0.005, 0.362, 0.172)
            g.box("Smoke", 0, 0.381, 0.014, 0.357, 0.412, 0.017)
            g.box("Brush", 0, 0.224, 0.026, 0.337, 0.029, 0.029)
        f.box("Satin", x, 1.015, 0, 0.445, 0.083, 0.577)
        f.box("Steel", x, 1.057, 0, 0.441, 0.012, 0.59)
    m.part = "FireCase"
    plate(f, "SignalRed", 0, 0.455, 0, 0.369, 0.885, 0.294, 0.013)
    f.box("Ink", 0, 0.453, 0.157, 0.306, 0.688, 0.033)
    f.round("SignalRed", -0.057, 0.424, 0.191, 0.082, 0.463, n=49)
    f.round("Satin", -0.057, 0.693, 0.19, 0.039, 0.086, n=36)
    f.box("Coal", -0.014, 0.737, 0.186, 0.157, 0.017, 0.038)
    f.box("Smoke", 0, 0.472, 0.284, 0.341, 0.722, 0.009)
    f.box("Steel", 0.162, 0.494, 0.291, 0.029, 0.216, 0.052)
    f.box("Stanchion", 0, 1.115, 0, 0.039, 0.622, 0.05)
    f.sign("Fire", 0, 1.418, 0.044, 0.292, 0.188, "FrameWhite", 0.064, 0.014)


def lay(z):
    rng = Random(2223 + z)
    f = Front(0, 0, z)
    m.part = "WestDeck"
    f.box("BedJoint", -80.494, -0.038, 0, 89.011, 0.082, 11.003)
    f.box("Retaining", -80.5, -0.556, 0, 88.998, 1.092, 10.379)
    w = 89 / 296
    for i in range(296):
        x = -125 + (i + 0.5) * w
        for j in range(-15, 15):
            at = (j + 0.5) * 0.3
            under = abs(x + 53.57) < 2.287 and abs(at) < 1.12
            repair = (
                (x < -115 and abs(at) < 2.02)
                or under
                or (-76.86 < x < -72.24 and abs(at) < 1.286)
            )
            mat = "Repair" if repair else "DarkEdge" if abs(j + 0.5) > 14 else "Paver"
            if abs(x + 65.459) < 0.551 and not repair:
                mat = "Border"
            if mat == "DarkEdge" and (i % 66 < 8 or (i > 135 and i < 232)):
                mat = "Border"
            tint = rng.uniform(0.902, 1.025)
            f.place(
                mat,
                x,
                0,
                at,
                tint=(
                    tint,
                    tint * rng.uniform(0.95, 1.027),
                    tint * rng.uniform(0.95, 1.013),
                ),
            )
        for side in (-1, 1):
            f.place("PlatformDots", x, 0.006, side * 4.65, scale=(1.001, 1, 1))
            f.place(
                "Coping",
                x,
                0,
                side * 5.203,
                yaw=0 if side > 0 else pi,
                tint=(0.97 + 0.027 * (i % 3),) * 3,
            )
            f.place(
                "Slot" if i % 9 == 2 else "Border",
                x,
                0,
                side * 4.957,
                yaw=0 if side > 0 else pi,
            )
            if i % 6 == 2:
                f.box("Ivory", x, 0.009, side * 5.16, 0.088, 0.007, 0.059)
    for side in (-1, 1):
        for j in range(40):
            f.place(
                "DeckEnd",
                -125 + (j + 0.5) * 2.225,
                -0.006,
                5.254 * side,
                yaw=0 if side > 0 else pi,
            )
        for j in range(20):
            f.place(
                "SupportBay",
                -125 + (j + 0.5) * 4.45,
                0,
                5.208 * side,
                yaw=0 if side > 0 else pi,
            )
    # 4・5号車の二階建ては東側。ここでは通常車の4つの扉に合わせる。
    for car in range(8, 13):
        center = (13 - 2 * car) * 10
        for offset in (-6.75, -2.25, 2.25, 6.75):
            door = center - offset + (0.41 if car == 12 else 0)
            if not -123 < door < -36:
                continue
            for side in (-1, 1):
                g = f.local(door, 0.013, side * 3.468, yaw=pi if side > 0 else 0)
                g.local(0, 0.002, 0, tilt=-pi / 2).mark(
                    f"Queue{car}", 0, 0, 0, 1.648, 0.466
                )
                for k in (-1, 1):
                    g.place("ArrowUp", k * 0.189, 0, 0.421)
                    for j in range(2):
                        g.place("PanelLine", k * (0.473 + 0.32 * j), 0, 0.99)
                if (car + round(offset)) % 3 == 0:
                    g.place("PatchTile", 0, 0.002, -0.64)
    f.place("Discard", -87.292, 0.006, 0)
    f.place("FireCase", -45.137, 0.008, -0.077)
    for x in [-76, -50]:
        for side in [-1, 1]:
            g = f.local(x, 0.007, 3.71 * side)
            g.box("DarkGrout", 0, 0.004, 0, 0.852, 0.008, 0.407)
            g.box("WearMetal", 0, 0.011, 0, 0.804, 0.008, 0.364)
            for j in range(10):
                g.box("Coal", j * 0.067 - 0.306, 0.015, 0, 0.026, 0.007, 0.212)
    for k in range(11):
        g = f.local(-114.708 - k * 0.637, 0.015, 0.114, tilt=-pi / 2)
        g.mark("WarningMark", 0, 0, 0, 1.743, 0.443)
    f.local(-114.08, 0.019, 0.003, yaw=pi / 2, tilt=-pi / 2).mark(
        "NoRide", 0, 0, 0, 2.51, 0.386
    )
    safety(z)


def safety(z):
    m.part = "Tail"
    f = Front(-124.874, 0, z, X)
    f.box("BaseIron", 0, 0.153, 0, 10.263, 0.241, 0.114)
    for j in range(6):
        x = (j - 2.5) * 1.688
        f.box("GreenPaint", x, 0.227, 0.038, 1.671, 0.316, 0.048)
        for h in (0.416, 1.157):
            f.box("GreenPaint", x, h, 0, 1.704, 0.044, 0.063)
        for k in (-1, 1):
            u = x + k * 0.842
            f.box("GreenPaint", u, 0.612, 0.031, 0.054, 1.192, 0.081)
            f.box("Brush", u, 0.046, 0.019, 0.167, 0.077, 0.186)
        for k in range(32):
            f.box("GreenPaint", x + (k - 15.5) * 0.052, 0.779, 0, 0.007, 0.731, 0.009)
        for v in range(10):
            f.box("GreenPaint", x, 0.469 + 0.068 * v, 0.012, 1.644, 0.006, 0.009)
    for x in (-2.79, 0, 2.791):
        f.sign("KeepOut", x, 0.834, 0.059, 0.492, 0.284, "Steel", 0.033, 0.014, True)
    for k in (-1, 1):
        g = f.local(k * 2.053, 3.112, 2.145, tilt=-0.167)
        g.box("BeamPaint", 0, 0, 0, 1.124, 0.846, 0.379)
        g.box("BeamEdge", 0, -0.413, 0.122, 1.154, 0.037, 0.264)
        for j in range(4):
            g.box("Brush", 0, 0.291 - 0.047 * j, 0.19, 1.016, 0.023, 0.033)
        g.box("Gutter", 0, 0.434, 0, 0.562, 0.036, 0.396)
        for u in (-0.392, 0.392):
            g.box("Angle", u, 0.612, 0, 0.034, 0.407, 0.029)
    f.box("BeamPaint", 0, 4.341, 0.456, 10.889, 0.178, 1.017)
    f.box("Gutter", 0, 4.283, -0.021, 10.897, 0.298, 0.193)
    # ホームの奥で架線柱と保守用の足場が重なる。
    for at in (-4.15, -12.42, -26.817):
        for side in (-1, 1):
            f.box("IronPaint", side * 3.786, 2.51, at, 0.131, 7.159, 0.134)
            f.box("PodStone", side * 3.786, -0.366, at, 0.435, 1.457, 0.467)
        f.box("Gutter", 0, 5.722, at, 12.322, 0.166, 0.141)
        for j in range(-7, 8):
            f.beam(
                "Angle",
                (0.776 * j, 5.613, at),
                (0.776 * j + 0.684, 4.965, at),
                0.057,
                0.068,
            )
        f.box("BeamEdge", 0, 4.951, at, 11.976, 0.09, 0.086)
    for side in (-1, 1):
        f.box("StationTile", side * 2.212, 2.714, -6.9, 3.17, 7.53, 1.817)
        f.box("IronPaint", side * 2.282, 1.93, -5.818, 3.891, 0.119, 0.726)
        f.box("BluePane", side * 2.074, 3.334, -5.927, 2.764, 1.247, 0.135)
        for i in range(5):
            f.box(
                "Gutter", side * (0.94 + i * 0.604), 3.345, -5.834, 0.051, 1.282, 0.048
            )
        f.box("BaseIron", side * 3.102, 0.271, -1.54, 0.875, 2.512, 2.894)
        f.box("BluePane", side * 3.091, 0.171, -0.078, 0.762, 1.563, 0.023)
    f.box("StationTile", 0, 0.961, -12.812, 3.251, 4.101, 3.769)
    for j in range(3):
        q = Front(-151.922 - j * 12.918, 0, z + 2.893 + j * 2.358, X)
        q.box("StationTile", 0, 4.194, -3.16, 6.554, 11.33, 6.165)
        for i in range(4):
            for n in range(-2, 3):
                q.box(
                    "GlowingPane" if (n + i + j * 2) % 4 == 0 else "BluePane",
                    n * 1.289,
                    1.213 + 2.556 * i,
                    -0.044,
                    0.884,
                    1.176,
                    0.116,
                )
                q.box("Gutter", n * 1.289, 0.594 + 2.556 * i, 0.042, 1.013, 0.09, 0.342)
    for k in range(7):
        q = Front(-140.264 - k * 2.967, 0, z - 3.653 - 1.263 * k, X)
        q.box("Stanchion", 0, 1.162, 0, 0.139, 4.335, 0.153)
        q.box("LightMetal", 0, 3.211, 0.231, 0.229, 0.101, 0.604)
        q.box("Lamp", 0, 3.137, 0.443, 0.18, 0.069, 0.223)
    f.box("BluePane", 0, 2.527, -4.21, 1.997, 1.353, 0.259)
    f.box("Gutter", 0, 3.19, -4.022, 2.477, 0.239, 0.697)
    f.box("StationTile", 0, 1.017, -4.694, 3.336, 1.656, 1.401)
    f.box("BeamPaint", 0, 2.938, -11.0, 3.561, 0.411, 1.963)
    for j in range(6):
        f.box("Gutter", 0, 1.339 + j * 0.237, -10.773, 3.073, 0.072, 0.051)
    for side in (-1, 1):
        g = f.local(side * 6.412, 0, -4.752)
        g.round("IronPaint", 0, 1.823, 0, 0.079, 5.344, n=45)
        plate(g, "Coal", 0, 3.725, 0.062, 0.541, 1.506, 0.228, 0.265, 0.004)
        for j in range(3):
            g.round("Ink", 0, 3.224 + 0.497 * j, 0.169, 0.201, 0.264, Z, n=63)
            g.round(
                "SignalLamp" if j == 2 else "Lens",
                0,
                3.226 + 0.497 * j,
                0.31,
                0.149,
                0.054,
                Z,
                n=68,
            )
            g.box("Coal", 0, 3.37 + 0.497 * j, 0.367, 0.335, 0.031, 0.264)
        g.box("PodStone", 0, -0.541, 0, 0.367, 1.057, 0.306)

    f.box("Steel", 0, 4.121, -0.007, 10.894, 0.051, 0.244)
    f.box("BeamPaint", 0, 3.866, 1.058, 10.618, 0.249, 0.221)
    for k in (-1, 1):
        f.box("Pillar", k * 2.572, 1.935, 1.182, 0.186, 3.862, 0.181)
        f.box("ColumnBase", k * 2.572, 0.314, 1.182, 0.201, 0.612, 0.212)
    for j in range(5):
        f.round("Cable", (j - 2) * 0.046, 3.79, 1.093, 0.014, 0.918, n=26)
    f.place("LampTube", 0, 3.655, 1.147)
