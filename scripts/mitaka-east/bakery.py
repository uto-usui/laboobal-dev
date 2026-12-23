"""パン屋の南面。天板を載せた台車、作業台の内側、横から入る半扉まで。"""

from math import pi
from random import Random

from detail import plate, row
from display import Front, oval, turned
from equipment import canopy, label, ribbed
from form import elbow
from workshop import X, Y, Z, m


def appliances():
    f = Front()
    m.part = "BakingTray"
    for side in [-1, 1]:
        f.box("Stanchion", side * 0.292, 0.003, 0.012, 0.033, 0.022, 0.703)
        f.box("Satin", side * 0.278, 0.018, 0.01, 0.008, 0.036, 0.71)
        f.box("Polish", side * 0.287, 0.016, 0.358, 0.042, 0.046, 0.032)
    tray = f.local(0, 0.029, 0, tilt=-pi / 2)
    plate(tray, "Aluminium", 0, 0, 0, 0.567, 0.709, 0.016, 0.015, 0.0024)
    for k in (-1, 1):
        f.box("Steel", 0, 0.041, 0.349 * k, 0.574, 0.029, 0.014)
        f.box("Frame", 0, 0.055, 0.349 * k, 0.574, 0.006, 0.019, 0.00191)
        f.box("Brush", 0.281 * k, 0.04, 0, 0.012, 0.033, 0.684)
    m.part = "HotOven"
    plate(f, "Brush", 0, 0, 0, 0.824, 0.738, 0.728, 0.021, 0.004)
    plate(f, "ShaftDark", 0.049, 0.013, 0.373, 0.656, 0.638, 0.029, 0.031)
    plate(f, "Seal", 0.047, 0.014, 0.392, 0.602, 0.584, 0.021, 0.018)
    plate(f, "BakerLens", 0.049, 0.014, 0.407, 0.578, 0.562, 0.021, 0.016)
    g = f.local(-0.324, 0, 0.391)
    plate(g, "CaseFoot", 0, 0, 0, 0.139, 0.665, 0.042, 0.013)
    g.mark("Payment", 0, 0.163, 0.031, 0.119, 0.087)
    g.mark("Certificate", 0, 0.288, 0.031, 0.107, 0.075)
    for j in range(12):
        x = (j % 3 - 1) * 0.039
        y = 0.039 - 0.042 * (j // 3)
        g.round(
            "SignalRed" if j % 7 == 1 else "Satin", x, y, 0.029, 0.012, 0.014, Z, n=25
        )
    for h in (-0.164, -0.264):
        g.round("Satin", 0, h, 0.048, 0.035, 0.068, Z, n=53)
        g.box("Charcoal", 0, h, 0.085, 0.007, 0.058, 0.01)
    for j in (-1, 1):
        f.box("Satin", 0.386, 0.217 * j, 0.389, 0.043, 0.143, 0.065)
        f.round("LiftSteel", 0.384, 0.218 * j, 0.42, 0.023, 0.161, Y, n=41)
    elbow(
        "Satin",
        [
            f(-0.211, -0.104, 0.399),
            f(-0.211, -0.104, 0.501),
            f(-0.211, 0.168, 0.501),
            f(-0.211, 0.168, 0.399),
        ],
        X,
        0.032,
        0.012,
        39,
    )
    for i in range(7):
        f.box("Seal", 0.044, -0.342 + 0.008 * i, 0.368, 0.502, 0.004, 0.009, 0.00171)
    m.part = "Globe"
    turned(
        "Satin",
        [
            (0.043, 0.015),
            (0.051, 0.019),
            (0.059, 0.015),
            (0.069, 0.014),
            (0.073, 0.009),
            (0.084, 0.008),
        ],
        sides=49,
    )
    oval("WarmGlobe", f(0, 0, 0), (0.073, 0.073, 0.073), limit=0.000046)
    f.round("Polish", 0, 0.064, 0, 0.021, 0.015, n=47)


def rack(f):
    for k in (-1, 1):
        for j in (-1, 1):
            x = 0.303 * k
            z = j * 0.342
            f.place("Caster", x, 0.014, z, yaw=0.14 * k)
            f.box("Brush", x, 0.997, z, 0.029, 1.779, 0.039)
            f.box("Satin", x, 0.146, z, 0.046, 0.069, 0.053)
        f.box("Frame", 0, 1.878, k * 0.342, 0.636, 0.038, 0.044)
        f.box("Steel", 0, 0.164, k * 0.342, 0.65, 0.056, 0.058)
        f.box("Steel", 0.307 * k, 0.172, 0, 0.033, 0.061, 0.731)
        f.box("Satin", 0.307 * k, 1.883, 0, 0.031, 0.032, 0.717)
    for i in range(20):
        f.place("BakingTray", 0, 0.226 + 0.0821 * i, 0.008 * (i % 3))


def scale(f):
    ribbed(f.local(0, 0.109, -0.027), 0.747, 0.788)
    f.box("Satin", 0, 0.066, -0.404, 0.75, 0.129, 0.693)
    f.box("AmberStrip", 0, 0.114, -0.052, 0.707, 0.017, 0.036)
    f.box("CaseFoot", 0, 0.786, -0.542, 0.741, 0.229, 0.513)
    f.box("Angle", 0, 0.909, -0.411, 0.755, 0.031, 0.809)
    f.box("Satin", 0, 0.929, -0.411, 0.749, 0.018, 0.799)
    f.place("ShopScale", -0.014, 0.941, -0.319)
    f.place("Reader", 0.283, 0.939, -0.317)
    f.place("Reader", -0.286, 0.94, -0.348, scale=(0.813, 0.816, 0.816))
    f.sign(
        "Certificate", 0.198, 0.719, -0.002, 0.288, 0.181, "Satin", 0.027, 0.009, True
    )
    for j in (-1, 1):
        g = f.local(0.115 * j, 0.916, -0.015)
        row(g, "Wrapping", 0, 0, 0.021, 0.136, 0.058, (3, 2), 1, j + 2)
    f.mark("Queue", -0.183, 0.81, 0.002, 0.112, 0.051)
    f.box("LabelPaper", -0.309, 0.809, 0, 0.091, 0.165, 0.008)
    f.mark("ChilledSeal", -0.31, 0.82, 0.007, 0.078, 0.105)


def doorway(f):
    f.box("ServiceDoor", 0, 1.242, -0.167, 0.623, 2.472, 0.312)
    f.box("BakeRed", 0, 0.462, -0.163, 0.628, 0.179, 0.331)
    f.mark("BakedToday", 0, 1.402, 0.003, 0.563, 1.204)
    f.box("Brush", 0.304, 1.248, -0.004, 0.031, 2.48, 0.026)
    f.box("Brush", -0.306, 1.252, -0.013, 0.031, 2.488, 0.024)
    f.box("Steel", 0, 0.029, -0.151, 0.632, 0.047, 0.296)
    f.box("Satin", 0.567, 2.127, -0.041, 0.473, 0.073, 0.061)
    f.box("Gutter", 0.721, 2.274, -0.039, 0.037, 0.346, 0.046)
    f.sign("MiniSign", 0.697, 1.999, 0.029, 0.476, 0.55, "Frame", 0.138, 0.021, True)
    f.local(0.697, 1.999, -0.118, yaw=pi).mark("MiniSign", 0, 0, 0, 0.431, 0.507)
    # 扉と壁の赤い帯の高さを通す。薄い地金は角まで巻く。
    door = f.local(1.728, 0, -0.037, yaw=0.254)
    door.box("ServiceDoor", -0.396, 0.496, -0.015, 0.785, 0.621, 0.041)
    door.box("BakeRed", -0.397, 0.542, -0.011, 0.792, 0.219, 0.049)
    door.box("Satin", -0.396, 0.801, -0.014, 0.793, 0.024, 0.057)
    door.box("Brush", -0.789, 0.493, -0.018, 0.017, 0.626, 0.046)
    door.box("Frame", 0, 0.496, -0.018, 0.033, 0.987, 0.067)
    for y in (0.292, 0.723):
        door.box("Satin", -0.018, y, -0.014, 0.081, 0.113, 0.066)
        door.round("Polish", 0, y, 0.014, 0.018, 0.119, n=41)
    f.box("Polish", 1.025, 0.022, 0.002, 1.417, 0.008, 0.038)
    side = f.local(0.449, 0, -1.671, yaw=pi / 2)
    side.box("Ivory", 0, 0.082, -0.111, 2.283, 0.151, 0.725)
    side.box("Ivory", 0, 0.949, -0.114, 2.34, 0.073, 0.719)
    for x in [-1.122, -0.389, 0.344, 1.118]:
        side.box("Ivory", x, 0.55, -0.169, 0.028, 0.872, 0.678)
    for y in (0.413, 0.693):
        side.box("Ivory", 0, y, -0.128, 2.228, 0.037, 0.687)
    for j in range(3):
        side.box("PaperBox", 0.737 * (j - 1), 0.283, 0.074, 0.541, 0.211, 0.269)
        side.box("Satin", 0.737 * (j - 1), 0.278, 0.211, 0.093, 0.029, 0.012)
    for x in (-0.558, 0.089, 0.681):
        for k in range(3):
            side.box("LabelPaper", x, 0.472 + 0.049 * k, -0.041, 0.344, 0.046, 0.362)
    side.place("Register", 0.714, 0.991, -0.011, yaw=-pi * 0.74)
    side.place("ShopScale", 0.039, 0.988, -0.036)
    side.place("Reader", 0.411, 0.987, -0.072)
    elbow(
        "Coal",
        [
            side(1.131, 0.916, 0.019),
            side(1.176, 0.427, 0.019),
            side(1.564, 0.272, 0.019),
            side(1.717, 0.261, 0.019),
        ],
        side.n,
        0.083,
        0.005,
        24,
    )


def oven_line(f):
    f.box("Satin", 0.047, 1.267, -0.527, 5.49, 2.537, 0.133)
    f.box("LightTile", -1.467, 1.309, -0.427, 2.701, 2.45, 0.118)
    f.mark("BakedToday", -1.681, 1.642, -0.358, 0.963, 1.321)
    f.box("Gasket", -0.014, 1.132, -0.414, 1.008, 2.126, 0.107)
    f.box("FrostShelf", -0.018, 1.26, -0.345, 0.984, 1.799, 0.046)
    f.box("ChilledGlass", -0.018, 1.307, -0.311, 0.928, 1.739, 0.016)
    for k in range(3):
        f.box("RiceWall", 0, 1.091 + 0.128 * k, -0.281, 0.969, 0.041, 0.023)
    for x in (-0.524, 0.497, 1.412, 2.373):
        f.box("Frame", x, 1.255, -0.201, 0.088, 2.517, 0.536)
        f.box("Polish", x, 1.257, 0.071, 0.076, 2.515, 0.019)
    f.box("Steel", 0.976, 2.288, -0.177, 3.796, 0.682, 0.762)
    f.box("Satin", 0.976, 1.981, 0.222, 3.81, 0.117, 0.088)
    for i in range(2):
        for j in range(2):
            f.place("HotOven", 0.966 + 0.916 * i, 0.788 + 0.76 * j, 0.009)
        f.box("Brush", 0.976 + 0.903 * i, 0.206, 0.018, 0.864, 0.41, 0.719)
        f.box("Seal", 0.976 + 0.903 * i, 0.323, 0.384, 0.323, 0.043, 0.033)
    f.box("LightTile", -0.896, 2.027, 0.036, 0.81, 0.856, 0.229)
    rack(f.local(-0.953, 0, 0.828, yaw=0.048))
    f.box("Stanchion", 2.498, 0.457, 0.143, 0.424, 0.913, 0.804)
    f.box("Frame", 2.514, 0.922, 0.192, 0.458, 0.082, 0.846)
    f.box("ColdTube", 0.766, 2.221, 0.437, 2.662, 0.032, 0.056)
    for i in range(3):
        f.box("LabelPaper", 0.55, 1.58 - i * 0.221, 0.321, 0.139, 0.159, 0.006)
        f.mark("ChilledSeal", 0.549, 1.581 - i * 0.221, 0.329, 0.123, 0.106)


def fill(f, idx):
    rng = Random(761 + idx)
    for level, y in enumerate((0.516, 0.813, 1.065)):
        for col in range(3):
            key = (idx * 3 + col + level + 2) % 4
            u = (col - 1) * 0.347
            f.place("CoolPan", u, y + 0.005, -0.415)
            kind = ["Roll0", "Roll1", "Roasted", "BakedPear"][key]
            count = 6 if level < 2 else 3
            for j in range(count):
                for i in (-1, 0, 1):
                    if idx == 1 and col == 1 and level == 0 and j < 4:
                        continue
                    scale = 0.82 + rng.random() * 0.052
                    shift = rng.uniform(-0.003, 0.003)
                    f.place(
                        kind,
                        u + i * 0.09 + shift,
                        y + 0.027,
                        -0.211 - j * 0.077,
                        rng.uniform(-0.148, 0.148),
                        scale=(scale, 0.973, scale),
                        tint=(1, 0.912 + rng.random() * 0.113, 0.936),
                    )
            label(f.local(u + 0.089, y + 0.063, -0.155, tilt=-0.207), key, 0.118)
    for j in (-1, 1):
        if idx != 0 or j > 0:
            f.place("GiftBox" + str(idx + 2), 0.207 * j, 1.192, -0.443)
        else:
            q = f.local(-0.209, 1.194, -0.419, tilt=-0.137)
            q.box("Satin", 0, 0.004, 0, 0.221, 0.02, 0.189)
            q.box("LabelPaper", 0, 0.112, 0, 0.163, 0.218, 0.009)
            q.mark("BakedToday", 0, 0.112, 0.012, 0.154, 0.207)


def side_case(f):
    for j in (-1, 0, 1):
        h = f.local(j * 1.047, 0, 0)
        h.box("Gutter", 0, 0.053, -0.267, 1.046, 0.098, 0.47)
        h.box("ServiceDoor", 0, 0.307, -0.331, 1.044, 0.431, 0.635)
        h.box("BakeRed", 0, 0.361, -0.01, 1.043, 0.109, 0.014)
        h.box("Seal", 0, 0.164, -0.008, 1.037, 0.021, 0.021)
        h.box("AmberStrip", 0, 0.094, -0.028, 1.037, 0.018, 0.024)
        for k in (-1, 1):
            h.box("Polish", k * 0.513, 0.878, -0.036, 0.021, 0.781, 0.042)
            h.box("Frame", k * 0.513, 0.876, -0.605, 0.023, 0.789, 0.046)
        h.box("CaseGlass", 0, 0.893, -0.036, 0.999, 0.743, 0.009)
        h.box("CaseGlass", 0, 1.256, -0.308, 1.049, 0.011, 0.587)
        h.box("Satin", 0, 1.239, -0.027, 1.039, 0.044, 0.043)
        h.box("Lamp", 0, 1.217, -0.053, 1.033, 0.022, 0.034)
        for n in range(2):
            y = 0.561 + n * 0.301
            h.box("Ivory", 0, y, -0.307, 1.024, 0.025, 0.549)
            h.box("MarketLight", 0, y - 0.022, -0.113, 1.014, 0.026, 0.032)
            for k in (-1, 0, 1):
                u = k * 0.326
                h.place("CoolPan", u, y + 0.018, -0.332)
                label(h.local(u, y + 0.082, -0.085, tilt=-0.221), (j + n + 1) % 4)
                for i in range(5):
                    for m_ in range(3):
                        h.place(
                            "Roll" + str((n + 1 + j) % 2),
                            u + 0.09 * (m_ - 1),
                            y + 0.047,
                            -0.138 - i * 0.091,
                            0.037 * m_,
                            scale=(0.84, 1, 0.91),
                        )


def build():
    appliances()
    m.part = "PastryCounter"
    f = Front(7.15, 6, -12.2, Z)
    canopy(f.local(2.91, 0, 0), 5.81)
    f.mark("BakerName", 1.062, 2.762, 0.089, 1.942, 0.383)
    f.box("ServiceDoor", 2.903, 2.559, -2.33, 5.802, 0.14, 4.661)
    f.box("Panel", 2.907, 3.463, -2.322, 5.795, 1.679, 4.633)
    f.box("WarmWall", 2.903, 1.589, -4.567, 5.814, 3.192, 0.141)
    f.box("LinenStone", 2.896, 0.009, -2.329, 5.797, 0.02, 4.617)
    f.box("Satin", 2.902, 0.024, -0.044, 5.799, 0.011, 0.036)
    f.box("ServiceDoor", 5.741, 1.313, -2.32, 0.129, 2.643, 4.64)
    for i in range(6):
        for j in range(4):
            f.place("Spot", 0.566 + 0.928 * i, 2.485, -0.329 - 0.977 * j)
    f.place("Dome", 2.965, 2.483, -0.657)
    f.place("Vent", 3.501, 2.489, -2.32)
    doorway(f.local(0.352, 0, 0))
    scale(f.local(2.453, 0, 0))
    oven_line(f.local(2.724, 0, -2.291))
    for k in range(3):
        u = 3.38 + k * 1.093
        case = f.local(u, 0.019, 0.013)
        case.place("BakerCase", 0, 0, 0)
        case.box("AmberStrip", 0, 0.092, -0.051, 1.086, 0.024, 0.052)
        fill(case, k)
    # 球灯の吊り長さは別々。写真の正面からも重ならない高さにする。
    for j in range(3):
        u = 3.183 + 0.173 * j
        h = [1.964, 2.093, 1.911][j]
        f.place("Globe", u, h, -0.868)
        f.round("Steel", u, (2.488 + h) / 2, -0.868, 0.004, 2.488 - h, n=24)
        f.round("ShaftDark", u, 2.461, -0.868, 0.028, 0.073, n=41)
    side = Front(7.15, 6, -14.52, -X)
    canopy(side, 4.64, "LoafName", 2.128)
    side_case(side.local(-0.238, 0, 0))
    side.box("ServiceDoor", -1.971, 1.237, -0.083, 0.731, 2.461, 0.176)
    side.mark("BakedToday", -1.964, 1.572, 0.009, 0.541, 0.866)
    for k in range(5):
        x = k * 0.699 - 1.595
        side.round("Satin", x, 2.236, -0.493, 0.008, 0.556, Y, n=22)
        side.round("WarmShade", x, 1.917, -0.493, 0.073, 0.43, Y, n=58, bevel=0.0042)
        side.round("WarmGlobe", x, 1.706, -0.493, 0.057, 0.021, Y, n=48)
    side.box("ServiceDoor", 1.846, 1.224, -0.087, 0.956, 2.442, 0.183)
