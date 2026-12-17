"""ホームまで通る昇降路。戸は西側、発車標は通路に面した側壁に付く。"""

from math import pi

from detail import brochures, plate, row, umbrella_bank
from display import Front, medallion
from workshop import X, Z, m


def core():
    f = Front()
    m.part = "Cabin"
    # ホームに着いたかごの上には巻き上げ機と、上から見える梁・レールを残す。
    f.box("ShaftDark", 0, -1.674, 0, 2.28, 3.286, 2.747)
    f.box("LightTile", 0, -4.671, 0, 2.248, 2.689, 2.809)
    f.box("Ivory", 0, 0.029, 0, 2.331, 0.072, 2.787)
    f.box("ShaftDark", 0, 0.102, 0, 1.853, 0.114, 2.097)
    f.box("ShaftDark", 0, 2.967, 0, 2.292, 0.138, 2.842)
    for i in [-1, 1]:
        f.box("LiftSteel", 0, 2.863, i * 1.203, 2.122, 0.218, 0.146)
        f.box("Angle", 0, 2.756, i * 1.203, 2.123, 0.028, 0.171)
        f.box("ShaftDark", i * 1.074, 2.891, 0, 0.123, 0.181, 2.583)
        f.box("ShaftDark", i * 1.029, 1.534, -0.164, 0.114, 2.998, 0.131)
        f.box("Polish", i * 0.954, 1.53, -0.164, 0.046, 3.01, 0.041)
        f.box("ShaftDark", 0, 1.419, i * 1.298, 0.076, 2.783, 0.093)
        f.box("Steel", 0, 1.519, i * 1.253, 0.026, 2.943, 0.029)
        for side in [-1, 1]:
            q = f.local(1.036 * side, 0, i * 1.262)
            q.box("Angle", 0, 1.448, 0, 0.162, 2.881, 0.154)
            q.box("LiftSteel", 0, 1.463, i * 0.077, 0.19, 2.934, 0.029)
            for h in (0.116, 1.182, 2.617):
                q.box("ShaftDark", 0, h, 0, 0.198, 0.136, 0.212)
                for k in [-1, 1]:
                    q.round("Steel", k * 0.063, h, i * 0.115, 0.014, 0.022, Z, n=29)
        for h in (0.232, 0.823, 1.633, 2.413):
            f.box("ShaftDark", 0, h, i * 1.263, 0.244, 0.078, 0.129)
            f.box("Satin", i * 1.036, h, -0.163, 0.178, 0.028, 0.445)
        for j in range(5):
            x = i * (0.316 + 0.044 * j)
            f.round("Cable", x, 1.52, 0.481, 0.011, 2.916, n=26)
            f.round("Brush", x, 0.214, 0.481, 0.019, 0.203, n=33)
        f.round("ShaftDark", i * 0.571, 0.24, 0.554, 0.154, 0.221, Z, n=83)
        f.round("Steel", i * 0.571, 0.24, 0.683, 0.107, 0.056, Z, n=74)
        f.round("Ink", i * 0.571, 0.24, 0.717, 0.046, 0.032, Z, n=48)
        f.box("Angle", i * 0.493, 2.754, 0, 0.134, 0.194, 2.317)
    for h in (0.317, 0.692, 1.067, 1.442, 1.817, 2.192, 2.567):
        f.box("Angle", 0.761, h, 0.675, 0.421, 0.061, 0.272)
        f.box("Cable", 0.761, h + 0.036, 0.675, 0.361, 0.011, 0.179)
    for i in range(7):
        f.round("Cable", 0.627 + 0.046 * i, 1.507, 0.707, 0.012, 2.986, n=31)


def portal():
    m.part = "LiftPortal"
    f = Front()
    for side in (-1, 1):
        u = side * 1.056
        f.box("ShaftDark", u, 1.471, -0.126, 0.72, 2.934, 0.261)
        f.box("LiftSteel", u, 1.492, 0.004, 0.717, 2.974, 0.041)
        f.box("Brush", side * 1.379, 1.481, 0.031, 0.089, 2.939, 0.034)
        f.box("LiftSteel", side * 0.687, 1.253, 0.038, 0.128, 2.494, 0.133)
        f.box("Joint", side * 0.637, 1.267, 0.107, 0.015, 2.523, 0.025)
        f.box("Seal", side * 0.62, 1.234, 0.056, 0.037, 2.453, 0.123)
        f.box("Polish", side * 0.718, 1.286, 0.117, 0.037, 2.565, 0.028)
        f.box("Kick", u, 0.07, 0.029, 0.73, 0.128, 0.061)
    f.box("LiftSteel", 0, 2.753, 0.021, 2.797, 0.543, 0.072)
    f.box("Angle", 0, 2.523, 0.048, 1.338, 0.146, 0.106)
    f.box("Steel", 0, 2.43, 0.074, 1.506, 0.115, 0.15)
    f.box("Ink", 0, 2.325, 0.012, 1.289, 0.171, 0.111)
    f.box("Satin", 0, 0.026, 0.111, 1.318, 0.042, 0.292)
    for i in range(8):
        f.box("Coal", 0, 0.047, 0.004 + 0.032 * i, 1.274, 0.006, 0.009)
    for side in (-1, 1):
        p = f.local(0.304 * side, 0, -0.039)
        p.box("Satin", 0, 1.183, 0, 0.599, 2.275, 0.057)
        p.box("LiftPanel", 0, 0.641, 0.031, 0.591, 1.161, 0.013)
        p.box("Kick", 0, 0.131, 0.039, 0.585, 0.172, 0.021)
        p.box("Joint", 0, 1.616, 0.049, 0.531, 0.96, 0.032)
        p.box("Ink", 0, 1.611, 0.052, 0.486, 0.912, 0.022)
        p.box("DoorPane", 0, 1.616, 0.068, 0.471, 0.899, 0.012)
        for k in (-1, 1):
            p.box("Polish", 0, 1.617 + 0.456 * k, 0.074, 0.521, 0.022, 0.018)
            p.box("LiftSteel", 0.243 * k, 1.603, 0.069, 0.023, 0.896, 0.036)
        p.box("Alert", side * 0.261, 1.172, 0.062, 0.022, 2.206, 0.011)
        p.box("Seal", -side * 0.297, 1.167, 0.046, 0.009, 2.157, 0.026)
        for j in range(5):
            p.box("Brush", 0, 0.241 + 0.024 * j, 0.049, 0.473, 0.007, 0.013)
        p.mark("DoorSafety", 0, 1.01, 0.043, 0.471, 0.19)
    plate(f, "Coal", 0, 2.285, 0.088, 0.462, 0.179, 0.073, 0.016)
    f.mark("Indicator", 0, 2.286, 0.127, 0.413, 0.135)
    f.box("ClearDoor", 0, 2.288, 0.134, 0.424, 0.147, 0.009)
    f.sign("LiftTitle", 0, 2.679, 0.096, 1.812, 0.316, "LiftSteel", 0.052, 0.014)
    f.sign("Guide", -0.979, 1.385, 0.047, 0.398, 0.539, "Angle", 0.031, 0.016, True)
    f.mark("LiftRule", -0.98, 1.972, 0.032, 0.357, 0.312)
    for i in range(6):
        f.round("Satin", 0.976 + 0.032 * i, 1.835, 0.039, 0.004, 0.007, Z, n=22)
    p = f.local(0.851, 1.229, 0.079)
    plate(p, "Angle", 0, 0, 0, 0.168, 0.707, 0.083, 0.024, 0.0032)
    plate(p, "LiftSteel", 0, 0, 0.041, 0.149, 0.689, 0.012, 0.018)
    for h in (-0.142, 0.131):
        p.round("Ink", 0, h, 0.057, 0.049, 0.036, Z, n=48)
        p.round("Halo", 0, h, 0.078, 0.041, 0.012, Z, n=48)
        p.round("Satin", 0, h, 0.085, 0.038, 0.011, Z, n=48)
        p.mark("PressUp" if h > 0 else "PressDown", 0, h, 0.094, 0.046, 0.044)
        for j in range(6):
            p.round(
                "Polish",
                -0.026 + (j // 2) * 0.019,
                h - 0.087 + (j % 2) * 0.013,
                0.052,
                0.0021,
                0.004,
                Z,
                n=18,
                bevel=0.0012,
            )
    for k in (-1, 1):
        p.round("Satin", 0, k * 0.313, 0.049, 0.006, 0.008, Z, n=26)
        p.box("Seal", 0, k * 0.313, 0.057, 0.008, 0.003, 0.003, 0.00138)
    f.box("Satin", 1.123, 0.991, 0.046, 0.229, 0.224, 0.067)
    f.box("Seal", 1.123, 0.991, 0.091, 0.161, 0.138, 0.034)
    f.round("DrinksLED", 1.123, 0.991, 0.115, 0.051, 0.014, Z, n=56)


def frames():
    m.part = "SideGlass"
    f = Front()
    for x in [-1.186, -0.736, 0.736, 1.186]:
        f.box("LiftSteel", x, 1.508, 0, 0.046, 3.015, 0.061)
        f.box("Satin", x, 1.504, 0.032, 0.024, 3.002, 0.015)
        for k in [-1, 1]:
            f.box("Seal", x + 0.026 * k, 1.521, 0.008, 0.007, 2.839, 0.023)
            f.round("BoltIron", x, 1.518 + 1.363 * k, 0.044, 0.007, 0.009, Z, n=24)
    f.box("Brush", 0, 0.056, 0.008, 2.421, 0.108, 0.064)
    f.box("Polish", 0, 0.108, 0.013, 2.396, 0.013, 0.051)
    f.box("Ink", 0, 0.011, 0.014, 2.426, 0.016, 0.059)
    f.box("LiftSteel", 0, 2.999, 0.01, 2.423, 0.056, 0.062)


def screen(face, key):
    frame = face.local(0, 2.641, 0.147)
    frame.box("ShaftDark", 0, 0, 0, 1.741, 0.641, 0.174, 0.0047)
    frame.box("Angle", 0, -0.018, 0.084, 1.688, 0.577, 0.026)
    frame.mark(key, 0, 0, 0.103, 1.636, 0.556)
    frame.box("BoardLens", 0, -0.037, 0.112, 1.648, 0.497, 0.009)
    for k in (-1, 1):
        frame.box("Stanchion", k * 0.842, 0, 0.098, 0.037, 0.629, 0.047)
        frame.box("Ink", k * 0.724, 0.367, -0.036, 0.042, 0.148, 0.071)
        frame.box("Angle", k * 0.724, 0.424, -0.038, 0.126, 0.032, 0.153)
        frame.screw(k * 0.844, 0.247, 0.126)
        frame.screw(k * 0.844, -0.247, 0.126)
        for h in range(5):
            frame.box(
                "Coal", k * 0.442, -0.322, -0.057 + 0.021 * h, 0.297, 0.011, 0.007
            )


def pier(z):
    f = Front(24.102, 6, z - 1.139, -Z)
    f.box("WarmWall", 0, 1.522, 0, 0.911, 3.044, 1.779)
    f.box("Satin", 0, 0.079, 0, 0.934, 0.147, 1.796)
    f.box("LiftSteel", 0, 0.153, 0.899, 0.918, 0.014, 0.024)
    for i in (-1, 1):
        f.box("Polish", i * 0.448, 1.548, 0.889, 0.034, 2.964, 0.036)
        f.box("Brush", i * 0.452, 1.56, -0.871, 0.031, 2.955, 0.036)
    f.sign(
        "ForestClass" if z else "ServiceMap",
        0,
        1.451,
        0.966,
        0.714,
        0.991,
        "Aluminium",
        0.077,
        0.029,
        True,
    )
    for side in [-1, 1]:
        g = f.local(side * 0.463, 0, 0, yaw=side * pi / 2)
        g.sign(
            "Berry" if not z else "WinterDate",
            0.134,
            1.476,
            0.044,
            0.623,
            0.947,
            "Satin",
            0.051,
            0.018,
            True,
        )
    f.box("Lamp", 0, 2.967, 0.902, 0.861, 0.022, 0.033)
    for y in (0.637, 1.212, 1.79, 2.364):
        f.box("Panel", 0, y, 0.892, 0.882, 0.006, 0.006)


def shaft(z):
    f = Front(23, 6, z)
    f.place("Cabin", 0, 0, 0)
    f.place("LiftPortal", -1.214, 0, 0, yaw=-pi / 2)
    f.place("LiftPortal", -1.212, -5.987, 0, yaw=-pi / 2)
    m.part = "ShaftWindows"
    for side in [-1, 1]:
        g = f.local(0, 0, 1.44 * side, yaw=0 if side > 0 else pi)
        g.place("SideGlass", 0, 0, 0)
        for x, w in [(-0.962, 0.414), (0, 1.429), (0.962, 0.414)]:
            g.box("LiftGlass", x, 1.537, -0.002, w, 2.882, 0.017, 0.0032)
        if side > 0 and z <= 0:
            screen(g, "East56" if z else "East34")
            for k in (-1, 1):
                key = (
                    ("LensOffer" if k < 0 else "Berry")
                    if z
                    else ("HalfPrice" if k < 0 else "LensOffer")
                )
                g.sign(
                    key,
                    k * 0.404,
                    1.802,
                    0.136,
                    0.753,
                    0.99,
                    "LiftSteel",
                    0.073,
                    0.02,
                    True,
                )
                for j in (-1, 1):
                    g.local(k * 0.404, 2.319, 0.132).round(
                        "Satin", j * 0.268, 0, 0, 0.012, 0.094, X, n=28
                    )
            brochures(g.local(0, 1.173, 0.086), 8, 1.594)
        if side < 0 and z >= 0:
            screen(g.local(0.231, 0, 0), "East12" if z else "East43")
            if z == 0:
                g.sign(
                    "KeepClear",
                    0.306,
                    1.336,
                    0.044,
                    0.347,
                    0.25,
                    "Aluminium",
                    0.017,
                    0.009,
                )
    back = f.local(1.217, 0, 0, yaw=pi / 2)
    for u in (-1.416, -0.923, 0.923, 1.416):
        back.box("LiftSteel", u, 1.514, 0.011, 0.053, 3.014, 0.06)
    for u, w in [(-1.17, 0.463), (0, 1.79), (1.17, 0.463)]:
        back.box("LiftGlass", u, 1.525, -0.011, w, 2.861, 0.016, 0.0031)
    back.box("Brush", 0, 0.069, 0, 2.871, 0.121, 0.078)
    back.box("Satin", 0, 2.989, 0, 2.872, 0.079, 0.072)
    back.sign(
        "Way56" if z < 0 else "Way34" if not z else "Way12",
        0,
        2.11,
        0.061,
        2.763,
        0.448,
        "Polish",
        0.067,
        0.017,
    )
    inner = f.local(-1.193, 0, 0, yaw=-pi / 2)
    inner.sign(
        "Way56" if z < 0 else "Way34" if not z else "Way12",
        0,
        -2.942,
        0.205,
        2.579,
        0.499,
        "LiftSteel",
        0.164,
        0.028,
    )
    for k in [-1, 1]:
        g = f.local(0, 0, k * 1.388, yaw=0 if k > 0 else pi)
        g.box("LightTile", 0, -2.988, 0.005, 2.397, 5.966, 0.089)
        g.box("Kick", 0, -5.897, 0.036, 2.41, 0.172, 0.069)
        g.sign(
            "ForestClass" if k > 0 else "ServiceMap",
            0.19,
            -4.501,
            0.093,
            0.79,
            1.147,
            "Brush",
            0.054,
            0.024,
            True,
        )
        g.tube("LiftSteel", (-1.117, -5.933, 0.093), (-1.117, -0.244, 0.093), 0.022, 42)
        for y in (-5.051, -3.264, -1.477):
            g.box("Satin", -0.112, y, 0.048, 2.191, 0.014, 0.008)
    east = f.local(1.166, 0, 0, yaw=pi / 2)
    east.box("LightTile", 0, -3.022, 0.017, 2.896, 5.982, 0.103)
    for i in range(7):
        east.box("Grout", i * 0.399 - 1.21, -3.181, 0.072, 0.004, 5.54, 0.006)
    east.box("Satin", 0, -5.916, 0.077, 2.887, 0.157, 0.019)
    east.sign("LiftTitle", 0, -3.615, 0.127, 2.031, 0.344, "Angle", 0.037, 0.018, True)
    if z >= 0:
        pier(z)


def southern():
    m.part = "Umbrella"
    umbrella_bank(Front())
    f = Front(22.638, 6, 17.311, -Z)
    f.place("Umbrella", 0, 0.013, 0)
    m.part = "SouthWindows"
    h = f.local(-0.702, 0, 0)
    h.box("Brush", 0, 0.043, -0.093, 0.289, 0.046, 0.382)
    for x in (-0.128, 0.128):
        h.tube("Polish", (x, 0.021, -0.138), (x, 1.429, -0.138), 0.012, 26)
    for i in range(5):
        q = h.local(0, 1.182 - i * 0.216, -0.098 + 0.035 * i, tilt=-0.177)
        q.box("Aluminium", 0, -0.107, -0.026, 0.277, 0.021, 0.085)
        row(q, "Flyers", 0, 0.016, 0.008, 0.235, 0.337, (4, 2), 1, (i + 1) % 8)
        q.box("Glazing", 0, -0.055, 0.026, 0.261, 0.159, 0.005)
        q.box("Satin", 0, 0.019, 0.037, 0.279, 0.013, 0.014)
    # ガラスの戸締まりの札。屋外の窓明かりは奥行きの異なる2列にする。
    wall = Front(22.535, 6, 24.976, -Z)
    for k in range(-2, 6):
        u = (k - 2.5) * 1.157
        wall.box("Gasket", u, 1.501, 0.024, 1.148, 3.003, 0.071)
        wall.box("NightPane", u, 1.873, 0.081, 1.099, 2.174, 0.037)
        wall.box("EndFilm", u, 0.515, 0.096, 1.097, 0.957, 0.011)
        wall.box("StreetGlass", u, 1.558, 0.156, 1.097, 2.853, 0.019)
        for x in (-0.557, 0.557):
            wall.box("LiftSteel", u + x, 1.521, 0.153, 0.044, 3.042, 0.085)
        for h in (0.068, 1.091, 1.901, 2.627):
            wall.box("Satin", u, h, 0.163, 1.164, 0.042, 0.074)
        if k in (0, 3, 4):
            wall.sign("KeepClear", u, 0.994, 0.192, 0.386, 0.211, "Satin", 0.025, 0.011)
        for j in range(3):
            wall.box(
                "LightDot",
                u + 0.139 * (j - 1) + 0.12 * (k % 2),
                1.316 + 0.253 * ((k + j) % 3),
                0.107,
                0.061 + 0.017 * j,
                0.044,
                0.012,
            )
    wall.box("Steel", 1.934, 2.569, 0.306, 2.281, 0.021, 0.013)
    wall.mark("MallNameEast", 1.893, 2.716, 0.315, 2.021, 0.318)
    for i in (-1, 1):
        wall.box("Steel", 1.88 + i * 0.847, 2.789, 0.304, 0.017, 0.517, 0.02)
    g = wall.local(-2.287, 0, 1.136, yaw=0.136)
    g.sign("ServiceMap", 0, 1.43, 0, 0.944, 1.216, "Brush", 0.068, 0.029, True)
    for i in [-1, 1]:
        g.box("Gutter", i * 0.405, 0.526, 0, 0.036, 0.99, 0.041)
        g.box("Satin", i * 0.405, 0.068, 0, 0.064, 0.059, 0.572)
        for j in (-1, 1):
            g.round("Ink", i * 0.405, 0.043, 0.212 * j, 0.034, 0.036, X, n=38)


def build():
    core()
    portal()
    frames()
    for z in (-19, 0, 19):
        shaft(z)
    southern()
    m.part = "AisleClock"
    c = Front(21.44, 8.699, 1.517)
    c.round("WalnutCase", 0, 0, 0, 0.288, 0.14, Z, n=138, bevel=0.0046)
    c.round("Polish", 0, 0, 0.064, 0.279, 0.029, Z, n=128)
    medallion(c, "EastClock", 0, 0, 0.081, 0.257, 0.009, n=136)
    c.round("BoardLens", 0, 0, 0.094, 0.259, 0.011, Z, n=144)
    c.tube("Satin", (0, 0.247, 0), (0, 0.341, 0), 0.018, 36)
