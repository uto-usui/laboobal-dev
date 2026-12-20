"""東西の売り場の間に通す下がり天井、通路の石、昇降路の向こうの乗降口。"""

from math import pi
from random import Random

from detail import camera_dome, ceiling_pot, plate, raised_dots, vent
from display import Front
from form import elbow
from workshop import X, Z, m

BAYS = ((-25, -13.35), (-7.45, 2.5), (8.1, 25))


def templates():
    f = Front()
    m.part = "AisleTile"
    f.box("AisleStone", 0, -0.022, 0, 0.606, 0.067, 0.301, 0.0025)
    raised_dots("Branch")
    raised_dots("Line", True)
    m.part = "Dome"
    camera_dome(f)
    m.part = "Spot"
    ceiling_pot(f)
    m.part = "Vent"
    vent(f)
    m.part = "RoundSpeaker"
    f.round("Aluminium", 0, 0, 0, 0.113, 0.03, n=78)
    f.round("Angle", 0, -0.017, 0, 0.099, 0.012, n=76)
    for i in range(-9, 10):
        length = (0.094**2 - (i * 0.0096) ** 2) ** 0.5 * 2
        f.box("Satin", 0, -0.026, i * 0.0096, length, 0.006, 0.006)
    m.part = "CeilingHatch"
    f.box("Joint", 0, 0.01, 0, 0.533, 0.061, 0.536)
    f.box("LiftSteel", 0, -0.019, 0, 0.548, 0.017, 0.547)
    f.box("Satin", 0, -0.026, 0, 0.516, 0.012, 0.513)
    f.box("Plastic", 0, -0.036, 0, 0.505, 0.018, 0.502)
    for h in [-0.196, 0.196]:
        for s in [-0.19, 0.19]:
            f.round("Brush", h, -0.041, s, 0.008, 0.014, n=27)
    m.part = "Grille"
    f.box("Stanchion", 0, 0.016, 0, 0.316, 0.068, 0.274)
    f.box("Seal", 0, -0.015, 0, 0.306, 0.019, 0.264)
    for i in range(20):
        f.local(0, -0.038, (i - 9.5) * 0.0124, tilt=0.55).box(
            "Joint", 0, 0, 0, 0.301, 0.013, 0.006
        )
    m.part = "CeilingRow"
    for i in range(18):
        f.box("Slat", 0, 0.016, (i - 8.5) * 0.135, 6.828, 0.064, 0.131, 0.003)


def tiles():
    f = Front(0, 6, 0)
    m.part = "Aisle"
    rng = Random(24356)
    # 昇降路を挟んで目地を通す。端の半枚だけその場で寸法を切る。
    f.box("Grout", 22.522, -0.019, -0.062, 6.827, 0.056, 49.872)
    for a, b in BAYS:
        f.box("Grout", 27.251, -0.019, (a + b) / 2, 2.926, 0.056, b - a - 0.134)
    for j in range(-82, 82):
        z = (j + 0.5) * 0.305
        lo = 19.12 if z < 16.84 else 20.597
        hi = 28.58 if any(a + 0.062 < z < b - 0.062 for a, b in BAYS) else 25.861
        for i in range(-1, 17):
            a = 19.12 + 0.61 * i + 0.305 * (j % 2)
            b = a + 0.61
            left = max(lo, a)
            right = min(hi, b)
            if right - left < 0.032:
                continue
            x = (left + right) * 0.5
            tint = rng.uniform(0.829, 1.081)
            if right - left < 0.609:
                f.box("AisleStone", x, -0.022, z, right - left - 0.004, 0.067, 0.301)
            else:
                f.place(
                    "AisleTile",
                    x,
                    0,
                    z,
                    tint=(
                        tint,
                        tint * rng.uniform(0.961, 1.013),
                        tint * rng.uniform(0.915, 1.019),
                    ),
                )
    for i in range(-63, 64):
        z = i * 19 / 63
        turn = i in (-63, 0, 63)
        x = 20.305 if z < -12.1 else 21.211
        f.place("Branch" if turn or i in (-40, -41) else "Line", x, 0.01, z, yaw=pi / 2)
    for x in (20.305, 20.607, 20.909):
        f.place("Branch", x, 0.01, -40 * 19 / 63)
    for x in (20.607, 20.909, 21.211):
        f.place("Line", x, 0.01, -19)
    for z in [-19, 0, 19]:
        f.place("Branch", 21.515, 0.01, z)
        f.place("Branch", 21.819, 0.01, z)
        for k in [-1, 1]:
            f.place("Branch", 21.515, 0.01, z + k * 0.303)


def soffit():
    m.part = "ConcourseCap"
    f = Front(22.59, 9.039, 0)
    f.box("Panel", 0, 0.554, 0, 6.84, 1.064, 49.969)
    for i in range(-10, 11):
        z = 2.43 * i
        f.place("CeilingRow", 0, 0, z)
        f.box("Satin", 0, -0.02, z - 1.215, 6.838, 0.012, 0.007)
        for j in range(3):
            u = (j - 1) * 2.271
            f.box("Satin", u, -0.017, z, 0.007, 0.009, 2.429)
        for u in (-2.024, 0.243, 2.402):
            if abs(z - 19 * round(z / 19)) < 1.572 and u == 0.243:
                continue
            f.place("Spot", u, -0.02, z)
        if i % 2 == 0:
            f.place("Vent", -1.147, -0.019, z + 0.603)
            f.place("Vent", 1.317, -0.019, z + 0.534)
            f.place("CeilingHatch", -1.24, -0.002, z - 0.6)
        if i % 3 == 0:
            f.place("Dome", -0.76, -0.022, z - 0.119)
            f.place("RoundSpeaker", 0.968, -0.017, z - 0.664)
            f.place("Grille", 1.413, -0.017, z - 0.664)
            f.round("Ivory", -0.572, -0.024, z + 0.534, 0.047, 0.025, n=44)
            f.round("Brush", -0.572, -0.036, z + 0.534, 0.039, 0.013, n=38)
    for a, b in BAYS:
        depth = b - a
        h = Front(27.362, 9.041, 0.5 * (a + b))
        h.box("Ivory", 0, 0.561, 0, 2.872, 1.124, depth)
        first, last = round(a / 0.135), round(b / 0.135)
        for j in range(first, last):
            v = (j + 0.5) * 0.135 - (a + b) / 2
            h.box("Slat", 0, 0.018, v, 2.836, 0.067, 0.131)
        for u in (-0.776, 0.761):
            for i in range(round(depth / 2.43)):
                t = (i + 0.5) * 2.43 - depth * 0.5
                h.place("Spot", u, -0.018, t)
                if i == 1:
                    h.place("Vent", u, -0.017, t - 0.957)
    for x, z, az in [
        (20.962, -6.93, pi),
        (20.996, 1.817, pi),
        (21.463, 12.328, 0),
        (21.586, -20.238, pi),
    ]:
        for side in (0, pi):
            g = Front(x, 8.851, z).local(0, 0, 0, yaw=az + side)
            g.box("Frame", 0, 0, 0, 0.281, 0.283, 0.051)
            g.mark(
                "EmergencyEast" if side == 0 else "EmergencyWest",
                0,
                0,
                0.029,
                0.239,
                0.241,
            )
            g.box("Aluminium", 0, 0.143, 0, 0.308, 0.044, 0.083)
    # 軒の端の面発光の見切り。通路側から見ると天井に色が映る。
    for x, z, span in [
        (19.632, -15.845, 6.814),
        (20.426, 19.282, 3.991),
    ]:
        g = Front(x, 8.973, z, X)
        g.box("Panel", 0, -0.151, 0, span, 0.315, 0.167)
        g.box("MarketLight", 0, -0.041, 0.093, span - 0.035, 0.062, 0.032)
        g.box("Satin", 0, -0.091, 0.072, span, 0.038, 0.096)


def barrier(x, z, length):
    f = Front(x, 6, z)
    for side in [-1, 1]:
        u = side * (length * 0.5 - 0.026)
        f.round("Brush", u, 0.031, 0, 0.067, 0.034, n=52)
        f.round("Satin", u, 0.054, 0, 0.056, 0.027, n=49)
    elbow(
        "Polish",
        [
            f(-length / 2, 0.042, 0),
            f(-length / 2, 0.919, 0),
            f(length / 2, 0.919, 0),
            f(length / 2, 0.042, 0),
        ],
        Z,
        0.127,
        0.024,
        52,
    )
    f.round("Satin", 0, 0.164, 0, 0.017, length, X, n=41)
    count = int(length / 0.126)
    for j in range(1, count):
        u = length * (j / count - 0.5)
        f.round("Satin", u, 0.533, 0, 0.013, 0.753, n=29)
        f.round("Joint", u, 0.158, 0, 0.016, 0.033, n=29)
    for offset in (-0.203, 0.203):
        f.box("Steel", offset, 0.889, 0, 0.043, 0.069, 0.071)


def extinguisher(f):
    f.box("SignalRed", 0, 0.047, 0, 0.261, 0.068, 0.242)
    f.round("SignalRed", 0, 0.244, 0, 0.082, 0.351, n=62, bevel=0.004)
    f.round("Satin", 0, 0.416, 0, 0.059, 0.069, n=52)
    f.round("Coal", 0, 0.471, 0, 0.027, 0.077, n=33)
    f.local(0, 0.501, 0, roll=-0.194).box("SignalRed", 0, 0, 0, 0.208, 0.026, 0.033)
    f.mark("Extinct", 0, 0.264, 0.086, 0.119, 0.162)
    elbow(
        "Ink",
        [
            f(0.061, 0.136, 0),
            f(0.144, 0.246, 0),
            f(0.124, 0.468, 0),
            f(0.038, 0.459, 0),
        ],
        f.n,
        0.053,
        0.011,
        30,
    )
    f.box("Satin", 0, 0.518, -0.112, 0.023, 0.938, 0.027)
    f.mark("Extinct", 0, 0.901, -0.089, 0.247, 0.162)


def portal(z):
    east = 28.8 if z < 0 else 28.2
    m.part = "PassageEntry"
    f = Front(east - 0.245, 6, z, -X)
    f.box("LightTile", 0, 2.708, -0.186, 3.256, 0.682, 0.779)
    f.box("Seal", 0, 2.734, 0.204, 2.972, 0.531, 0.049)
    f.sign(
        "Door56" if z < 0 else "Door34" if not z else "Door12",
        0,
        2.735,
        0.263,
        2.791,
        0.427,
        "LiftSteel",
        0.048,
        0.017,
    )
    f.box("Lamp", 0, 2.41, 0.041, 3.38, 0.058, 0.107)
    for side in (-1, 1):
        p = f.local(side * 1.273, 0, 0)
        p.box("LightTile", 0, 1.272, -0.119, 0.453, 2.553, 0.548)
        p.box("Satin", 0, 0.071, 0.143, 0.482, 0.126, 0.05)
        p.box("Brush", -side * 0.213, 1.329, 0.164, 0.034, 2.624, 0.049)
        p.sign(
            "Direction56" if z < 0 else "Direction34" if not z else "Direction12",
            0,
            1.586,
            0.192,
            0.378,
            0.393,
            "Satin",
            0.032,
            0.012,
            True,
        )
        p.sign("DoorSafety", 0, 1.188, 0.177, 0.327, 0.176, "Satin", 0.032, 0.008)
        g = f.local(side * 1.129, 0, -1.461, yaw=-side * pi / 2)
        g.box("BayWall", 0, 1.197, 0, 3.369, 2.413, 0.069)
        for j in range(7):
            g.box("Satin", j * 0.46 - 1.373, 1.207, 0.032, 0.009, 2.402, 0.017)
        g.box("Gutter", 0, 0.077, 0.039, 3.342, 0.166, 0.035)
        g.sign(
            "StarDate" if side < 0 else "LiftRule",
            0.382,
            1.538,
            0.116,
            0.711,
            1.038,
            "LiftSteel",
            0.076,
            0.019,
            True,
        )
        g.box("Lamp", 0, 2.321, 0.058, 3.33, 0.047, 0.059)
    roof = f.local(0, 2.432, -1.443)
    roof.box("Panel", 0, 0, 0, 2.247, 0.195, 3.351)
    for i in range(23):
        roof.box("CeilingStrip", 0, -0.098, i * 0.143 - 1.61, 2.252, 0.042, 0.139)
    for s in (-1, 1):
        roof.place("Spot", 0, -0.121, 0.746 * s)
    for k in range(-3, 4):
        f.place("Branch", k * 0.307, 0.008, 0.399)
    f.local(0.384, 0.016, 0.906, tilt=-pi / 2).mark("FloorArrow", 0, 0, 0, 0.347, 0.347)
    if z < 0:
        barrier(27.44, -19.82, 1.27)
    else:
        barrier(26.978, z - 0.807, 1.23)
    ceiling = f.local(0, 2.939, 1.664)
    ceiling.place("Dome", 0, 0, 0)
    for u in (-0.94, 0.94):
        g = ceiling.local(u, -0.112, 0.231)
        g.round("Coal", 0, 0.058, 0, 0.014, 0.246, n=28)
        g.local(0, 0, 0, tilt=0.402).round("Angle", 0, 0, 0, 0.059, 0.213, Z, n=54)
        g.local(0, 0, 0, tilt=0.402).round("Lamp", 0, 0, 0.103, 0.049, 0.034, Z, n=48)


def lockers():
    m.part = "LockerUnit"
    f = Front()
    f.box("Angle", 0, 1.031, -0.124, 1.819, 2.038, 0.586)
    f.box("Kick", 0, 0.059, 0.173, 1.851, 0.103, 0.082)
    for i in range(6):
        for j in range(5):
            x = (i - 2.5) * 0.298
            y = 0.306 + j * 0.371
            f.box("Porcelain", x, y, 0.199, 0.291, 0.365, 0.084)
            f.box("Steel", x, y - 0.119, 0.238, 0.247, 0.018, 0.023)
            plate(f, "Coal", x + 0.097, y + 0.026, 0.257, 0.052, 0.123, 0.04, 0.009)
            f.round("IndicatorLED", x + 0.097, y + 0.053, 0.28, 0.011, 0.009, Z, n=23)
            f.round("Satin", x + 0.097, y - 0.003, 0.283, 0.012, 0.012, Z, n=27)
            f.mark("LockerNumber", x - 0.038, y + 0.124, 0.242, 0.139, 0.066)
    for k in (-1, 1):
        f.box("Ivory", k * 0.9, 1.055, -0.041, 0.043, 2.069, 0.602)
    f.sign("LockerTop", 0, 2.02, 0.273, 1.796, 0.158, "Satin", 0.081, 0.012)
    Front(28.143, 6, -21.318, -X).place("LockerUnit", 0, 0, 0, scale=(0.965, 1, 0.917))


def north():
    m.part = "NorthWall"
    f = Front(20.982, 6, -22.871, Z)
    f.box("Plaster", 0, 1.46, -0.965, 2.804, 2.917, 1.89)
    f.box("Kick", 0, 0.067, -0.004, 2.801, 0.126, 0.046)
    f.box("WarmWall", 0, 2.64, 0.077, 3.847, 0.666, 0.365)
    f.box("Lamp", 0, 2.982, 0.277, 3.836, 0.043, 0.065)
    f.mark("SuperName", -0.115, 1.486, 0.006, 2.256, 0.587)
    for j in range(16):
        f.local(-1.803 + 0.246 * j, 2.636, 0.261, roll=(-1) ** j * 0.499).box(
            "Panel", 0, 0, 0, 0.012, 0.719, 0.019
        )
    f.box("Satin", 1.396, 1.14, 0.016, 0.072, 2.282, 0.085)
    f.sign("Guide", 1.195, 1.395, 0.037, 0.264, 0.381, "Satin", 0.03, 0.011)
    for i in range(5):
        g = Front(28.565, 6, -16.601 + i * 0.685, -X)
        g.box("WarmWall", 0, 1.519, 0, 0.682, 3.026, 0.049)
        g.box("Brush", 0, 0.076, 0.029, 0.686, 0.144, 0.031)
        g.box("Joint", 0.34, 1.62, 0.028, 0.008, 2.798, 0.013)
        if i == 2:
            g.sign("Berry", 0, 1.562, 0.079, 0.636, 0.923, "Satin", 0.041, 0.019, True)
    for j in (0, 19):
        f = Front(28.565, 6, j - 3.011, -X)
        f.box("WarmWall", 0, 1.515, -0.025, 2.996, 3.031, 0.049)
        f.box("Brush", 0, 0.087, 0.006, 2.977, 0.163, 0.046)
        for i in [-1, 0, 1]:
            f.box("Joint", 0.88 * i, 1.535, 0.002, 0.007, 3.02, 0.007)
        f.sign(
            "Berry", 0.612, 1.562, 0.047, 0.686, 1.001, "LiftSteel", 0.044, 0.022, True
        )
        f.sign("StarDate", 0.89, 2.367, 0.069, 0.469, 0.537, "LiftSteel", 0.041, 0.017)
    for z, near, far in [(0, -7.45, 2.5), (19, 8.1, 25)]:
        for a, b in [(near, z - 4.508), (z + 1.521, far)]:
            n = round((b - a) / 0.661)
            for i in range(n):
                g = Front(28.565, 6, a + (b - a) * (i + 0.5) / n, -X)
                g.box("WarmWall", 0, 1.52, 0, (b - a) / n - 0.003, 3.032, 0.057)
                g.box("Kick", 0, 0.073, 0.012, (b - a) / n, 0.141, 0.063)
        for side in [-1, 1]:
            g = Front(28.36, 6, z + side * 1.333, -X)
            g.box("LightTile", 0, 1.512, -0.003, 0.451, 3.021, 0.512)
            g.box("Gutter", 0, 0.078, 0.013, 0.462, 0.151, 0.541)
        g = Front(27.156, 6, near + 0.233)
        g.box("LightTile", 0, 1.517, 0, 2.82, 3.024, 0.075)
        g.box("Kick", 0, 0.079, 0.034, 2.863, 0.146, 0.061)
        for i in (-1, 0, 1):
            g.box("Gutter", i * 0.702, 1.518, 0.036, 0.009, 3.011, 0.012)
        g.sign("Berry", -0.414, 1.561, 0.071, 0.73, 1.008, "Steel", 0.042, 0.024, True)
    extinguisher(Front(27.724, 6, -20.519, -X))
    extinguisher(Front(26.223, 6, -7.036, -X))
    # 店の角にある出口と化粧室の矢印は、通路の両側から読む。
    for z in (-9.62, 4.06):
        f = Front(20.487, 8.696, z, -X)
        size = 3.346 if z < 0 else 2.842
        for side in (-1, 1):
            f.local(0, 0, 0, yaw=0 if side > 0 else pi).sign(
                "ExitGuide" if z > 0 and side < 0 else "Transfer",
                0,
                0,
                0.067,
                size,
                0.446,
                "ShaftDark",
                0.104,
                0.024,
            )
        for k in (-1, 1):
            f.box("Angle", k * size * 0.339, 0.312, 0, 0.031, 0.233, 0.034)


def hall():
    tiles()
    soffit()
    for z in [-19, 0, 19]:
        portal(z)
    lockers()
    north()
