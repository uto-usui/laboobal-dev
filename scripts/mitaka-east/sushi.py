"""寿司の売り場。通路の角で木の会計台へ折れ、反対端で上階への階段に接する。"""

from math import pi
from random import Random

from detail import plate
from display import Front
from equipment import canopy, chiller
from form import elbow
from lettering import raised
from nigiri import build as nigiri
from nigiri import pack
from shopfitting import caption, hang, price
from workshop import X, Z, m

SPAN = 0.622
LEVELS = (0.508, 0.736, 0.966)


def templates():
    nigiri()
    chiller("SushiCase", SPAN, LEVELS, top=1.191, bend=0.251, body="Lacquer")
    f = Front()
    m.part = "FishTray"
    tray = f.local(0, 0, 0, tilt=-pi / 2)
    plate(tray, "Gutter", 0, 0, 0.015, 0.356, 0.216, 0.03, 0.011)
    plate(tray, "Satin", 0, 0, 0.033, 0.379, 0.227, 0.009, 0.008)
    for j in range(7):
        f.box("Seal", (j - 3) * 0.044, 0.019, 0.108, 0.016, 0.009, 0.005)
    m.part = "TrayStack"
    for k in range(5):
        f.box("Brush", 0, 0.021 + k * 0.037, 0, 0.357, 0.029, 0.254, 0.004)
        f.box("Polish", 0, 0.036 + k * 0.037, 0, 0.374, 0.01, 0.268)
        for s in (-1, 1):
            f.box("Coal", 0.13 * s, 0.023 + k * 0.037, 0.129, 0.058, 0.011, 0.005)
    m.part = "SushiSpot"
    f.round("CoolMachine", 0, 0, 0, 0.045, 0.045, n=51)
    f.round("Satin", 0, -0.024, 0, 0.053, 0.024, n=51)
    f.round("Lamp", 0, -0.036, 0, 0.039, 0.012, n=44)
    m.part = "CaseLamp"
    f.box("Satin", 0, 0, 0, 0.601, 0.025, 0.036)
    for i in range(10):
        f.round("ColdTube", 0.056 * i - 0.252, -0.018, 0, 0.012, 0.011, n=29)


def service_steps():
    # 階段は売り場裏の開口から見える範囲。歩行できる東通路は手前の枠まで。
    m.part = "ShopStair"
    f = Front(20.571, 6, 12.479, X)
    f.box("Shutter", 0, 1.703, -3.356, 1.793, 3.462, 0.186)
    f.box("Coal", -0.821, 1.352, -1.712, 0.184, 2.736, 3.326)
    f.box("WalnutCase", 0.818, 1.36, -1.732, 0.166, 2.744, 3.366)
    f.box("ServiceTread", 0, 0.009, -0.226, 1.689, 0.023, 0.477)
    for i in range(10):
        z = -0.472 - 0.279 * i
        y = 0.17 * (i + 1)
        f.box("ServiceTread", 0, y * 0.5, z - 0.131, 1.536, y, 0.278, 0.0038)
        f.box("Satin", 0, y - 0.009, z + 0.009, 1.537, 0.027, 0.054)
        for j in range(3):
            f.box(
                "Seal",
                0,
                y + 0.001,
                z - 0.053 - 0.012 * j,
                1.537,
                0.004,
                0.005,
                0.00174,
            )
        if i % 2:
            for k in (-1, 1):
                f.round("Coal", 0.675 * k, y + 0.466, z - 0.093, 0.024, 0.952, n=37)
                f.round("Charcoal", 0.675 * k, y + 0.032, z - 0.093, 0.046, 0.058, n=43)
                for j in range(3):
                    f.round(
                        "Charcoal",
                        0.675 * k,
                        y + 0.359 - 0.049 * j,
                        z - 0.162 - 0.081 * j,
                        0.009,
                        0.92,
                        n=24,
                    )
    for k in (-1, 1):
        elbow(
            "Stanchion",
            [
                f(k * 0.675, 0.144, -0.462),
                f(k * 0.675, 1.012, -0.462),
                f(k * 0.675, 2.534, -3.003),
                f(k * 0.675, 2.534, -3.3),
            ],
            f.u,
            0.161,
            0.032,
            54,
        )
        f.tube(
            "Polish", (k * 0.652, 0.779, -0.559), (k * 0.652, 2.329, -3.094), 0.019, 38
        )
    f.box("Coal", 0, 2.792, -1.565, 1.64, 0.529, 3.236)
    f.box("Satin", 0, 2.706, 0.006, 1.855, 0.606, 0.19)
    f.box("Angle", 0.92, 2.706, 0.018, 0.147, 0.623, 0.216)
    for i in (-1, 1):
        f.box("Steel", 0, 2.772 + i * 0.171, 0.129, 1.39, 0.015, 0.023)
        f.tube(
            "Polish", (i * 0.629, 2.374, 0.123), (i * 0.629, 3.045, 0.123), 0.007, 26
        )
    f.mark("AtreUp", 0, 2.753, 0.13, 1.19, 0.311)
    f.mark("StepNotice", 0, 0.096, -0.454, 0.569, 0.133)


def frame():
    m.part = "SushiWalls"
    f = Front(20.612, 6, 9.274, X)
    canopy(f.local(0.795, 0, 0.023), 5.62, drop=2.423)
    raised(
        f,
        "SteelLetter",
        0.308,
        2.723,
        0.102,
        "CHIYODA   SUSHI",
        0.36,
        depth=0.029,
        weight=7,
        divisions=49,
    )
    canopy(Front(19.149, 6, 6.039, -Z), 2.927, drop=2.423)
    f.box("CoolWhite", 0.582, 2.507, -1.478, 5.176, 0.177, 2.918)
    # 横の階段を隔てる化粧柱。中央の目地は折り返した左右の板の重なり。
    for x, z, width in [(-2.116, -0.194, 0.509), (3.034, -0.103, 0.246)]:
        column = f.local(x, 0, z)
        column.box("SushiPost", 0, 1.224, 0, width, 2.449, 0.38)
        column.box("Kick", 0, 0.051, 0.011, width + 0.001, 0.1, 0.383)
        column.box("Angle", 0, 1.224, 0.195, 0.007, 2.434, 0.011)
        for k in (-1, 1):
            column.box(
                "Polish", k * (width * 0.5 - 0.023), 1.214, 0.191, 0.022, 2.425, 0.018
            )
    hang(
        f.local(-1.496, 2.064, 0.151, yaw=1.36),
        "Holiday",
        0.229,
        0.496,
        0.127,
        reverse=True,
    )
    hang(
        f.local(3.033, 2.124, 0.137, yaw=-0.047),
        "Holiday",
        0.287,
        0.438,
        0.073,
        reverse=True,
    )
    f.box("CherryWood", -1.782, 1.184, -1.983, 0.183, 2.417, 1.644)
    f.box("Satin", -1.775, 1.202, -1.141, 0.187, 2.428, 0.052)
    f.sign("Nigiri", -1.669, 1.593, -1.089, 0.367, 0.521, "Angle", 0.03, 0.012, True)
    for j in range(4):
        for i in range(8):
            g = f.local(0.639 * (i - 3) + 0.239, 2.415, -0.362 - 0.647 * j)
            g.place("Spot" if (i + j) % 4 == 1 else "SushiSpot", 0, 0, 0)
    for j in range(4):
        f.box("Seam", 0.545, 2.419, -0.068 - 0.706 * j, 5.309, 0.019, 0.012)
    f.box("Satin", 0.097, 2.406, -0.548, 3.228, 0.064, 0.23)
    f.box("ShaftDark", 0.097, 2.373, -0.547, 3.048, 0.019, 0.158)
    for j in range(8):
        f.box("Satin", 0.097, 2.361, -0.612 + 0.018 * j, 3.014, 0.009, 0.009)
    # 見上げる視点では屋根の下から腰壁の先まで見える。
    z, w = 14.995, 3.679
    g = Front(20.604, 6, z, X)
    canopy(g, w)
    g.box("RiceWall", 0, 1.219, -0.162, w, 2.46, 0.307)
    g.box("Satin", 0, 0.046, -0.001, w, 0.092, 0.04)
    for i in range(-2, 3):
        g.box("SushiPost", 0.742 * i, 1.221, 0.003, 0.021, 2.447, 0.014)
        g.box("Fascia", 0.742 * i, 1.328, 0.017, 0.697, 2.187, 0.042)
    g.sign("Assortment", 0.643, 1.547, 0.072, 1.083, 0.681, "Satin", 0.052, 0.018, True)
    g.box("Birch", -0.871, 1.219, 0.03, 1.437, 2.407, 0.068)
    g.box("Satin", -1.609, 1.221, 0.047, 0.073, 2.443, 0.138)
    g.box("Satin", -0.127, 1.221, 0.047, 0.073, 2.443, 0.138)
    g.box("CoolPane", -0.866, 1.363, 0.091, 1.367, 1.816, 0.013)
    g.mark("Nigiri", -0.927, 1.394, 0.078, 0.574, 0.807)
    g.box("MarketLight", -0.919, 2.331, 0.092, 1.289, 0.024, 0.049)
    g.mark("SushiDeal", -1.382, 1.824, 0.112, 0.239, 0.149)
    for j in (-1, 1):
        g.box("Satin", -0.866, 1.363 + 0.887 * j, 0.109, 1.38, 0.036, 0.036)
    hang(g.local(-1.494, 2.128, 0.093), "Holiday", 0.277, 0.416, 0.134)
    g = Front(13.875, 6, 16.84, Z)
    g.box("RiceWall", 0, 2.215, -0.068, 13.45, 4.462, 0.141)
    g.box("Kick", 0, 0.083, 0.008, 13.462, 0.153, 0.028)
    for j in range(18):
        g.box("Trim", 0.7472 * (j - 8.5), 1.254, 0.004, 0.014, 2.483, 0.016)
    f.box("LinenStone", 0.644, 0.009, -1.399, 5.242, 0.021, 2.804)
    for j in range(11):
        f.box("Grout", 0.471 * j - 1.856, 0.018, -1.361, 0.006, 0.006, 2.79)
    for j in range(7):
        f.box("Grout", 0.519, 0.018, -0.345 * j, 4.726, 0.006, 0.006)


def back_room():
    m.part = "SushiKitchen"
    f = Front(17.943, 6, 9.206, X)
    # 腰壁は隣の作業場との境。ガラスの欄間越しに照明のついた調理台が見える。
    f.box("Birch", 0, 0.531, -0.043, 4.216, 1.06, 0.114)
    f.box("Satin", 0, 1.032, 0.016, 4.238, 0.073, 0.142)
    f.box("CoolMachine", 0.128, 2.315, 0.069, 3.893, 0.277, 0.427)
    for i in range(5):
        x = (i - 2) * 0.779
        p = f.local(x, 0, 0)
        p.box("CoolPane", 0, 1.656, -0.032, 0.766, 1.216, 0.017)
        p.box("Satin", -0.388, 1.648, -0.013, 0.031, 1.216, 0.052)
        p.box("Polish", 0, 2.116, 0.016, 0.784, 0.021, 0.024)
        p.box("CoolMachine", 0, 0.549, 0.352, 0.77, 0.936, 0.699)
        p.box("Satin", 0, 1.036, 0.346, 0.776, 0.059, 0.762)
        p.box("CoolMachine", 0, 0.527, 0.705, 0.764, 0.836, 0.023)
        for k in (-1, 1):
            p.box("Gasket", k * 0.21, 0.888, 0.723, 0.123, 0.029, 0.019)
            p.box("Polish", k * 0.21, 0.897, 0.733, 0.117, 0.019, 0.019)
        p.box("ColdTube", 0, 2.132, 0.308, 0.778, 0.032, 0.046)
        if i % 2 == 0:
            for k in (-1, 1):
                p.place("TrayStack", k * 0.187, 1.073, 0.441)
                if k < 0:
                    p.place("TrayStack", k * 0.187, 1.258, 0.441)
        else:
            p.box("BlueSteel", 0, 1.474, 0.172, 0.596, 0.796, 0.282)
            p.box("CoolMachine", 0, 1.477, 0.322, 0.55, 0.719, 0.041)
            p.box("CoolPane", 0, 1.477, 0.351, 0.487, 0.501, 0.022)
            p.round("IndicatorLED", -0.206, 1.154, 0.356, 0.016, 0.021, Z, n=29)
            elbow(
                "Satin",
                [
                    p(0.162, 1.254, 0.371),
                    p(0.162, 1.254, 0.418),
                    p(0.162, 1.719, 0.418),
                    p(0.162, 1.719, 0.371),
                ],
                p.u,
                0.023,
                0.012,
                36,
            )
        if i in (1, 3):
            g = p.local(0.073, 1.523, 0.485)
            caption(g, "ChilledSeal", 0.249, 0.157)
            g.box("Frame", 0, -0.287, -0.016, 0.016, 0.447, 0.017)
    h = Front(18.183, 6, 10.986, X)
    h.box("CoolMachine", 0, 1.206, 0.097, 0.531, 2.376, 0.73)
    h.box("Satin", 0, 1.109, 0.479, 0.483, 2.113, 0.043)
    h.box("CoolPane", 0, 1.571, 0.504, 0.358, 0.78, 0.013)
    h.mark("Certificate", 0, 0.91, 0.506, 0.324, 0.24)
    h.box("Ink", 0, 2.242, 0.462, 0.392, 0.083, 0.033)
    h.box("IndicatorLED", 0.094, 2.238, 0.487, 0.092, 0.037, 0.009)
    for i in range(6):
        h.box("Seal", 0, 2.301 + 0.012 * i, 0.467, 0.371, 0.006, 0.018)
    # 奥の列の手前には巻きすとステンレスのトレーを重ねる。
    g = Front(19.186, 6, 9.331, X)
    g.box("CoolMachine", -0.684, 0.526, -0.216, 1.952, 0.993, 0.485)
    g.box("Satin", -0.694, 1.037, -0.208, 1.984, 0.061, 0.507)
    for j in range(4):
        g.place("FishTray", -0.335, 1.076 + 0.039 * j, -0.218)
    g.place("TrayStack", -1.363, 1.067, -0.289)
    for j in range(21):
        g.round("TeaWood", -0.932 + 0.014 * j, 1.083, -0.224, 0.006, 0.274, Z, n=24)


def counter():
    m.part = "SushiCounter"
    f = Front(20.421, 6.018, 9.274, X)
    # 一区切りは隣のパッキンまで。三段の陳列と照明を曲げガラスに合わせる。
    rng = Random(56743)
    for j in range(6):
        g = f.local(SPAN * (j - 2.5), 0, 0)
        g.place("SushiCase", 0, 0, 0)
        g.place("CaseLamp", 0, 1.153, -0.287)
        for h, level in enumerate(LEVELS):
            for i in range(2):
                k = 12 + (i + j + h * 2) % 8
                u = (i - 0.5) * 0.275
                for a in range(3):
                    if (j, h, i) in [(5, 2, 1), (3, 0, 0), (4, 1, 1)] and a < 2:
                        continue
                    t = g.local(
                        u,
                        level + 0.007,
                        -0.227 - 0.192 * a - 0.047 * h,
                        yaw=rng.uniform(-0.044, 0.044),
                    )
                    if k == 19:
                        t.place("SushiBowl", 0, 0, 0)
                    else:
                        pack(t, k - 12)
                price(
                    g.local(u, level + 0.029, -0.091 - 0.024 * h, tilt=-0.188), k, 0.147
                )
        if j in (1, 4):
            g.place("FishTray", 0.068, 1.197, -0.461)
            g.place("FishTray", 0.068, 1.235, -0.461)
        if j == 0:
            g.place("TrayStack", 0.178, 1.191, -0.579)
            g.place("TrayStack", -0.191, 1.191, -0.603)
            g.place("FishTray", -0.197, 1.38, -0.605)
        if j in (2, 3, 4):
            q = g.local(-0.028, 1.355 if j != 4 else 1.295, -0.411, tilt=-0.111)
            if j == 3:
                caption(q, "Assortment", 0.483, 0.293)
            elif j == 4:
                caption(q, "Kelp", 0.347, 0.163)
            else:
                caption(q, "Nigiri", 0.239, 0.319)
            q.box("Satin", 0, -0.143 if j != 4 else -0.082, -0.036, 0.123, 0.012, 0.137)
    g = f.local(0.349, 0, -0.417)
    g.box("CaseFoot", 0, 1.944, 0, 4.473, 0.166, 0.189)
    g.box("Satin", 0, 1.857, 0.004, 4.411, 0.017, 0.091)
    g.box("ColdTube", 0, 1.839, 0, 4.397, 0.027, 0.039)
    for k in range(5):
        g.box("CaseFoot", k * 1.063 - 2.097, 2.191, 0, 0.041, 0.473, 0.064)
        g.box("Angle", k * 1.063 - 2.097, 2.372, 0, 0.173, 0.041, 0.126)
        if k < 4:
            g.box("CoolPane", k * 1.063 - 1.568, 2.194, 0, 1.03, 0.345, 0.016)
    g.sign("SushiPanel", -0.428, 2.004, 0.124, 1.0, 0.357, "OakLip", 0.072, 0.011)
    g.sign("SushiDeal", 0.583, 1.724, 0.085, 0.263, 0.189, "Satin", 0.028, 0.013)
    for j in (-0.089, 0.089):
        g.round("Satin", 0.584 + j, 1.835, 0.002, 0.003, 0.085, n=24)
    h = Front(19.536, 6.021, 6.421, -Z)
    h.box("CaseFoot", 0.112, 1.942, 0, 1.872, 0.166, 0.173)
    h.box("ColdTube", 0.153, 1.843, 0, 1.701, 0.019, 0.034)
    h.sign("SushiSide", 0.101, 2.002, 0.117, 0.593, 0.367, "OakLip", 0.059, 0.014)
    for i in (-1, 1):
        h.box("CaseFoot", 0.112 + i * 0.834, 2.193, 0, 0.039, 0.441, 0.047)
    h = Front(19.163, 6.018, 6.292, -Z)
    h.box("CaseShell", 0.012, 0.077, -0.583, 2.607, 0.134, 1.047)
    h.box("Birch", 0, 0.548, -0.562, 2.707, 0.853, 1.085, 0.0042)
    h.box("TeaWood", 0, 0.958, -0.562, 2.723, 0.059, 1.107)
    h.box("OakLip", 0, 0.287, -0.017, 2.709, 0.026, 0.033)
    h.box("Satin", 0, 0.939, -0.011, 2.714, 0.019, 0.026)
    h.box("Sleeve", 0, 0.997, -0.569, 2.706, 0.017, 1.103)
    for i in range(3):
        h.box("Shutter", 0.664 * i - 0.665, 0.528, -0.018, 0.008, 0.858, 0.018)
    h.place("Register", -0.167, 1.012, -0.312)
    h.place("Reader", -0.562, 1.014, -0.201)
    h.place("Reader", 0.223, 1.014, -0.153)
    h.sign("TodaySushi", 0.874, 0.681, 0.0, 0.746, 0.266, "Birch", 0.033, 0.008)
    q = h.local(-1.341, 0, -0.516, yaw=-pi / 2)
    q.box("Birch", 0, 0.531, 0.014, 1.034, 0.857, 0.038)
    q.box("OakLip", 0, 0.287, 0.028, 1.046, 0.029, 0.038)
    q.mark("Nigiri", 0.093, 0.624, 0.039, 0.33, 0.476)
    q.mark("Pickup", -0.24, 0.721, 0.039, 0.219, 0.094)
    for i in range(7):
        g = q.local((i - 3) * 0.126, 1.01, -0.227, yaw=0.076 * (i - 2))
        g.place("FoldPacket", 0, 0, 0)
    for j in range(3):
        for i in range(5 - j):
            h.place(
                "Parcel" + str((i + 3) % 16),
                0.565 + i * 0.134,
                1.009 + 0.132 * j,
                -0.141 - j * 0.063,
                scale=(0.91, 0.982, 0.944),
            )
    caption(h.local(-0.883, 1.121, -0.168, tilt=-0.127), "SushiDeal", 0.199, 0.206)
    h.place("TrayStack", -1.003, 1.008, -0.537)
    h.place("Reader", -1.029, 1.211, -0.55)
    q = h.local(-1.37, 0, -0.306, yaw=-pi / 2)
    q.mark("SushiDeal", 0.018, 1.131, 0, 0.198, 0.122)
    q.box("Seal", 0, 1.02, -0.015, 0.183, 0.023, 0.076)
    q.box("Sleeve", 0, 1.091, -0.001, 0.209, 0.193, 0.014)


def build():
    templates()
    service_steps()
    frame()
    back_room()
    counter()
