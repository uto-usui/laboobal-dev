"""横通路の洋菓子店。黒い幕の掛かる曲げガラスと、角の四角いケース。"""

from math import pi
from random import Random

import numpy as np
from detail import plate, row
from display import Front, bead, cloth, oval, turned
from equipment import canopy, chiller
from lettering import raised
from shopfitting import caption, hang, price
from workshop import X, Z, m, unit

CAKE_LEVELS = (0.548, 0.811, 1.058)
CASE_WIDTH = 0.982
WINDOW = 1.154


def cakes():
    f = Front()
    for i in range(2):
        m.part = f"Tart{i}"
        turned(
            "Pastry",
            [
                (0, 0.029),
                (0.002, 0.033),
                (0.004, 0.034),
                (0.019, 0.038),
                (0.024, 0.039),
                (0.026, 0.0385),
                (0.028, 0.0355),
                (0.028, 0.031),
                (0.018, 0.028),
                (0.011, 0.025),
                (0.008, 0.021),
            ],
            sides=54,
        )
        oval("Mousse", f(0, 0.027, 0), (0.037, 0.018, 0.037), 0.03, 2)
        for j in range(7):
            g = f.local(0, 0, 0, yaw=2 * pi * j / 7)
            berry = g.local(0, 0.052, 0.022, tilt=-0.233)
            oval(
                "Strawberry" if i == 0 else "Chocolate",
                berry.origin,
                (0.009, 0.016, 0.009),
                0.101,
                j,
                basis=berry.basis,
            )
            oval(
                "HerbLeaf" if not i else "EggGlaze",
                g(0, 0.063, 0.02),
                (0.006, 0.002, 0.005),
                0.127,
                j,
            )
        oval(
            "Sponge" if i else "Mousse", f(0, 0.052, 0), (0.014, 0.013, 0.014), 0.097, 4
        )
        bead("Dough", f(0, 0.031, 0), 0.033, 0.0038)
    m.part = "CreamCake"
    for i in range(4):
        plate(
            f,
            "Sponge" if i % 2 == 0 else "Foam",
            0,
            0.011 + 0.02 * i,
            0,
            0.079,
            0.021,
            0.083,
            0.006,
            0.00154,
        )
        if i % 2 == 1:
            for j in (-1, 0, 1):
                oval(
                    "BerrySkin",
                    f(0.022 * j, 0.01 + 0.02 * i, 0.041),
                    (0.009, 0.008, 0.0024),
                    0.084,
                    j,
                )
    oval("Mousse", f(0, 0.082, 0), (0.029, 0.008, 0.031), 0.13, 8)
    oval("Strawberry", f(0, 0.096, 0), (0.015, 0.019, 0.013), 0.063, 1)
    m.part = "Chestnut"
    f.round("Dough", 0, 0.012, 0, 0.036, 0.022, n=43)
    oval("Mousse", f(0, 0.038, 0), (0.032, 0.036, 0.032), 0.064, 3)
    # 絞り口から落ちるクリームを下から一巻きずつ積み、上端に栗を置く。
    u = np.linspace(0, 1, 432)
    radius = 0.035 - 0.021 * u**1.5
    angle = pi * 12 * u
    coil = np.stack(
        (radius * np.cos(angle), 0.024 + 0.054 * u, -radius * np.sin(angle)), axis=1
    )
    # 半径が狭まるところでも断面をらせんの接線に垂直に保つ。
    direction = unit(np.gradient(coil, axis=0))
    tangent = np.pad(direction, ((1, 1), (0, 0)), mode="edge")
    path = np.vstack(
        [coil[0] - 0.003 * direction[0], coil, coil[-1] + 0.003 * direction[-1]]
    )
    side = unit(np.cross(tangent, [0, 1, 0]))
    m.sweep(
        "Pastry",
        path,
        tangent,
        side,
        m.round_section(0.0048, 21),
        0.0012,
        path_error=0.000056,
        uv_scale=1.324,
    )
    oval("Syrup", f(0.002, 0.085, 0.002), (0.014, 0.011, 0.012), 0.148)
    m.part = "Cheesecake"
    f.round("Dough", 0, 0.008, 0, 0.042, 0.013, n=60)
    f.round("Mousse", 0, 0.031, 0, 0.041, 0.044, n=60, bevel=0.003)
    f.round("Syrup", 0, 0.053, 0, 0.039, 0.007, n=58, bevel=0.002)
    oval("Foam", f(0, 0.058, 0), (0.022, 0.008, 0.019), 0.114, 7)
    oval("HerbLeaf", f(0.009, 0.067, 0), (0.016, 0.003, 0.005), 0.105, 4)
    m.part = "CakeCaddy"
    dish = f.local(0, 0.008, 0, tilt=-pi / 2)
    plate(dish, "Aluminium", 0, 0, 0, 0.283, 0.432, 0.014, 0.016)
    plate(dish, "LabelPaper", 0, 0, 0.009, 0.271, 0.419, 0.005, 0.014)
    for j in range(4):
        f.box("Satin", 0, 0.021, 0.103 * j - 0.161, 0.276, 0.01, 0.006)
    m.part = "DarkGift"
    plate(f, "CocoaCard", 0, 0.112, 0, 0.164, 0.222, 0.081, 0.008)
    f.mark("GoldGift", 0, 0.113, 0.044, 0.151, 0.12)
    f.box("GoldFoil", 0, 0.036, 0.043, 0.164, 0.006, 0.005)
    f.box("GoldFoil", 0, 0.19, 0.043, 0.164, 0.005, 0.005)
    f.box("Satin", 0, 0.223, 0, 0.157, 0.007, 0.08)
    f.mark("ChilledSeal", 0, 0.039, -0.043, 0.106, 0.052)


def window():
    m.part = "ColdWindow"
    f = Front()
    w = WINDOW
    f.box("CoolMachine", 0, 0.243, -0.381, w - 0.014, 0.416, 0.68)
    f.box("Kick", 0, 0.043, -0.404, w - 0.014, 0.086, 0.612)
    f.box("Confection", 0, 0.282, -0.043, w - 0.008, 0.431, 0.077)
    f.box("Polish", 0, 0.081, -0.012, w - 0.009, 0.023, 0.026)
    f.box("MarineTube", 0, 0.055, -0.047, w - 0.018, 0.024, 0.047)
    f.box("Satin", 0, 0.507, -0.373, w, 0.029, 0.741)
    f.box("SeaFoam", 0, 0.516, -0.361, w - 0.009, 0.024, 0.702)
    f.box("CaseGlass", 0, 0.932, -0.023, w - 0.013, 0.813, 0.011)
    f.box("CaseGlass", 0, 1.343, -0.402, w, 0.013, 0.765)
    f.box("Satin", 0, 1.337, -0.023, w, 0.029, 0.033)
    f.box("MarineTube", 0, 1.302, -0.064, w, 0.024, 0.026)
    for y in (0.548, 0.814, 1.08):
        f.box("CoolPane", 0, y - 0.018, -0.378, w - 0.049, 0.019, 0.611)
        f.box("Polish", 0, y - 0.02, -0.069, w - 0.043, 0.022, 0.016)
        f.box("MarineTube", 0, y - 0.038, -0.134, w - 0.049, 0.011, 0.028)
    for side in [-1, 1]:
        for z in (-0.763, -0.014):
            f.box("Satin", 0.567 * side, 0.93, z, 0.014, 0.849, 0.021)
            for j in range(3):
                f.round(
                    "Polish",
                    0.567 * side,
                    0.731 + j * 0.263,
                    z + 0.013,
                    0.004,
                    0.007,
                    Z,
                    n=21,
                )
        f.box("CoolPane", 0.565 * side, 0.923, -0.381, 0.009, 0.831, 0.727)
        f.box("CoolPane", 0.282 * side, 0.928, -0.749, 0.562, 0.848, 0.009)
        f.box("MarineTube", side * 0.558, 0.931, -0.632, 0.016, 0.801, 0.023)
        f.box("Polish", 0.569 * side, 0.928, -0.394, 0.016, 0.033, 0.741)


def stand():
    m.part = "PastryStand"
    f = Front()
    for k in [-1, 1]:
        g = f.local(k * 0.184, 0, 0)
        g.tube("GoldFoil", (0, 0, 0.182), (0, 0.469, -0.173), 0.008, n=31)
        g.tube("GoldFoil", (0, 0.01, -0.146), (0, 0.46, -0.164), 0.009, n=31)
        g.box("GoldFoil", 0, 0.015, 0, 0.023, 0.024, 0.412)
    for j in range(3):
        g = f.local(0, 0.1 + 0.138 * j, 0.114 - 0.108 * j, tilt=-0.149)
        g.box("BakeryWall", 0, 0, 0, 0.4, 0.021, 0.193)
        g.box("Satin", 0, 0.029, 0.094, 0.398, 0.017, 0.008)
        g.box("Sleeve", 0, 0.037, 0.084, 0.394, 0.057, 0.008)
        for i in range(3):
            g.box("LabelPaper", (i - 1) * 0.123, 0.041, 0, 0.115, 0.061, 0.14)
            row(
                g,
                "Gifts",
                (i - 1) * 0.123,
                0.041,
                0.073,
                0.099,
                0.053,
                (4, 4),
                1,
                (i + 7 * j) % 16,
            )
    m.part = "Garland"
    rng = Random(7934)
    f.round("Tinsel", 0, 0, 0, 0.016, 0.488, X, n=32)
    for i in range(127):
        g = f.local(
            0.0038 * (i - 63), 0, 0, tilt=i * 2.399, roll=rng.uniform(-0.37, 0.37)
        )
        g.box(
            "Tinsel",
            0,
            0.021,
            0,
            rng.uniform(0.004, 0.009),
            rng.uniform(0.021, 0.054),
            0.004,
            0.0016,
        )


def display(f, number, flat=False):
    f.place("ColdWindow" if flat else "SweetCase", 0, 0, 0)
    rng = Random(8021 + number)
    # 陳列の端には売り切れた列があり、トレーの縁が見える。
    products = (
        "CreamCake",
        "Chestnut",
        "Tart0",
        "Tart1",
        "Cheesecake",
        "BakedPear",
        "Roasted",
        "Roll1",
    )
    for h, y in enumerate((0.548, 0.814, 1.08) if flat else CAKE_LEVELS):
        for k in (-1, 0, 1):
            u = k * (0.341 if flat else 0.309)
            kind = (k + 2 * h + number) % (4 if flat else 8)
            dessert = products[kind]
            g = f.local(u, y + 0.003, -0.391)
            g.place("CakeCaddy", 0, 0, 0)
            count = (5, 2, 8, 4, 0, 6, 7, 3)[(h * 2 + k + number * 3) % 8]
            for j in range(count):
                a = g.local(0.103 * (j % 2 - 0.5), 0.019, 0.15 - 0.103 * (j // 2))
                a.place(
                    dessert,
                    0,
                    0,
                    0,
                    rng.uniform(-0.25, 0.22),
                    scale=(0.937, 1.0, 0.948),
                    tint=(1, rng.uniform(0.89, 1.035), rng.uniform(0.929, 1.08)),
                )
            price(
                f.local(u + 0.036, y + 0.061, -0.132 - 0.026 * h, tilt=-0.22),
                20 + kind,
                0.141,
            )
    if not flat:
        for k in (-1, 1):
            f.place("Garland", 0.244 * k, 0.478, 0.017)


def cash_desk(f):
    f.box("SeaFoam", 0, 0.53, -0.427, 1.043, 0.973, 0.843)
    f.box("CaseFoot", 0, 0.046, -0.433, 1.003, 0.091, 0.774)
    f.box("MarineTube", 0, 0.064, -0.014, 1.031, 0.031, 0.029)
    f.box("Satin", 0, 0.984, -0.418, 1.04, 0.074, 0.832)
    f.box("MarketLight", 0, 0.957, -0.013, 1.03, 0.029, 0.033)
    f.mark("MarPanel", 0, 0.546, 0.006, 0.943, 0.794)
    f.box("CoolPane", 0, 1.202, -0.038, 1.059, 0.361, 0.011)
    f.box("Satin", 0, 1.387, -0.021, 1.046, 0.022, 0.021)
    f.place("Register", 0.076, 1.03, -0.56)
    f.place("Reader", -0.326, 1.026, -0.116)
    for j in range(4):
        f.place("DarkGift", 0.194 * j - 0.198, 1.024, -0.131, 0.035 * j)
        f.place("Parcel" + str((3 * j + 2) % 16), 0.186 * j - 0.176, 1.027, -0.256)


def blue_shop():
    m.part = "SeaFoamCounter"
    f = Front(20.4, 6.019, -0.526, X)
    canopy(f.local(-0.017, 0, 0.033), 4.512, drop=2.417)
    # 正面の細い曲線は、ケースに寄った視点でも縁の角が見えないように分ける。
    raised(
        f,
        "GoldFoil",
        -0.421,
        2.682,
        0.114,
        "Atelier de Mar",
        0.25,
        depth=0.019,
        weight=5,
        divisions=59,
    )
    f.box("CoolWhite", 0, 2.431, -0.883, 4.46, 0.05, 1.786)
    for j in range(6):
        f.place("Spot", 0.714 * (j - 2.5), 2.398, -0.382)
    f.box("SeaFoam", 0, 1.227, -1.829, 4.512, 2.446, 0.083)
    for i in range(4):
        x = 0.939 * (i - 1.5) - 0.173
        g = f.local(x, 0, -1.737)
        g.sign(
            "CakeCampaign" if i % 2 else "BerryCampaign",
            0,
            1.784,
            0.007,
            0.658,
            0.851,
            "Frame",
            0.037,
            0.017,
            True,
        )
        g.box("MarineTube", 0, 2.257, 0.081, 0.637, 0.019, 0.051)
        g.box("Ivory", 0, 0.527, 0.244, 0.924, 0.986, 0.341)
        g.box("Satin", 0, 1.039, 0.235, 0.936, 0.051, 0.38)
        for j in range(5):
            g.place(f"Parcel{(i + j * 2) % 16}", 0.144 * (j - 2), 1.084, 0.256)
    for j in range(2):
        g = f.local(j * WINDOW - 0.51, 0, -0.086)
        display(g, j, True)
        if j == 0:
            g.place("PastryStand", 0.086, 1.357, -0.476)
            g.place("DarkGift", -0.36, 1.352, -0.172)
        else:
            g.place("DarkGift", -0.234, 1.353, -0.316)
            g.place("DarkGift", -0.024, 1.353, -0.316)
            caption(g.local(0.334, 1.447, -0.34, tilt=-0.13), "Petit", 0.398, 0.191)
    cash_desk(f.local(-1.643, 0, -0.086))
    # レジの上だけを開ける。北からも隣のガラス棚と作業台が見通せる。
    f.box("SeaFoam", 1.754, 0.509, -0.516, 1.046, 0.989, 0.863)
    f.box("MarineTube", 1.754, 0.052, -0.081, 1.043, 0.022, 0.054)
    f.box("CoolWhite", 1.747, 1.026, -0.511, 1.064, 0.053, 0.861)
    f.box("CoolPane", 1.75, 1.195, -0.083, 1.056, 0.345, 0.013)
    f.box("Satin", 1.75, 1.375, -0.089, 1.072, 0.023, 0.026)
    f.place("Register", 1.887, 1.062, -0.551)
    f.place("Reader", 1.371, 1.062, -0.33)
    f.mark("MarPanel", 1.707, 0.584, -0.079, 0.793, 0.467)
    for j in range(4):
        f.place(f"Parcel{3 + j}", 1.447 + 0.154 * j, 1.057, -0.169)
    f.box("SeaFoam", 2.172, 1.598, -1.618, 0.162, 1.63, 0.302)
    f.box("MarineTube", 2.172, 1.658, -1.464, 0.086, 1.337, 0.033)
    f.mark("BerryCampaign", 1.84, 1.567, -1.689, 0.438, 0.684)
    f.box("SushiPost", -2.258, 1.211, -0.366, 0.422, 2.423, 0.763)
    f.box("Satin", -2.249, 1.206, 0.021, 0.393, 2.414, 0.012)
    f.box("Polish", -2.063, 1.201, 0.029, 0.018, 2.409, 0.014)
    g = f.local(-2.082, 0, -0.092, yaw=-pi / 2)
    g.box("SeaFoam", 0, 1.196, -0.016, 0.161, 2.307, 0.023)
    hang(f.local(-2.061, 2.128, 0.11), "Holiday", 0.225, 0.419, 0.092, reverse=True)
    # 角の柱の見付けは南側の売り場の白い棚まで回り込む。
    corner = Front(19.689, 6.013, 2.008)
    corner.box("SushiPost", 0.496, 1.197, -0.038, 0.443, 2.403, 0.111)
    corner.box("Polish", 0.28, 1.201, 0.019, 0.017, 2.4, 0.034)
    corner.box("Ivory", -0.071, 0.425, -0.113, 0.702, 0.821, 0.221)
    corner.box("Satin", -0.069, 0.081, 0.006, 0.701, 0.063, 0.042)
    corner.box("Apron", -0.064, 0.841, -0.147, 0.709, 0.034, 0.321)
    corner.box("Confection", -0.074, 1.705, -0.381, 0.686, 1.479, 0.044)
    corner.box("CoolWhite", -0.329, 1.597, -0.391, 0.949, 1.631, 0.053)
    corner.mark("BerryCampaign", -0.512, 1.788, -0.359, 0.414, 0.564)
    for j in range(4):
        corner.box("GoldFoil", -0.809 + 0.354 * j, 1.648, -0.334, 0.013, 1.501, 0.015)
    for j in range(2):
        corner.box("Ivory", -0.048, 0.999 + 0.178 * j, -0.206, 0.668, 0.024, 0.261)
        for k in range(4):
            corner.place(
                f"Parcel{j + 3 * k}", -0.288 + 0.147 * k, 1.014 + 0.178 * j, -0.15
            )
    caption(corner.local(-0.049, 1.512, -0.171), "Petit", 0.453, 0.246)
    corner.box("Frame", -0.049, 1.331, -0.182, 0.024, 0.371, 0.028)
    corner.box("Lamp", -0.073, 1.987, -0.146, 0.671, 0.027, 0.059)
    hang(
        corner.local(0.285, 2.073, 0.083), "Holiday", 0.271, 0.416, 0.113, reverse=True
    )


def black_shop():
    m.part = "Koto"
    f = Front(20.4, 6.019, -5.586, X)
    canopy(f.local(0, 0, 0.021), 5.623, drop=2.416)
    raised(
        f,
        "CaseFoot",
        -0.407,
        2.703,
        0.104,
        "コトイチ",
        0.224,
        depth=0.019,
        weight=6,
        divisions=45,
    )
    f.box("CoolWhite", 0, 2.431, -0.91, 5.617, 0.056, 1.837)
    for i in range(7):
        for j in range(2):
            f.place("Spot", 0.763 * (i - 3), 2.393, -0.34 - j * 0.932)
    f.box("WarmWall", 0.031, 1.198, -1.817, 5.366, 2.399, 0.08)
    f.box("Polish", -0.814, 1.858, -1.757, 3.772, 0.066, 0.417)
    f.box("ColdTube", -0.819, 1.823, -1.572, 3.68, 0.021, 0.049)
    for j in range(4):
        g = f.local((j - 1.5) * CASE_WIDTH - 0.473, 0, -0.147)
        display(g, j)
        if j in (0, 2, 3):
            g.place("DarkGift", -0.247, 1.343, -0.214, yaw=-0.16)
            g.place("DarkGift", 0.043, 1.343, -0.342)
            caption(g.local(0.295, 1.459, -0.3, tilt=-0.16), "BlackMenu", 0.306, 0.201)
        else:
            g.place("PastryStand", 0, 1.342, -0.446)
    # 黒い布の両端はケースの外に丸めて収める。銀の飾りはガラスの縁から吊る。
    cloth(f, -0.471, 0.474, -0.096, 3.913, 0.424, "SilkBlack", False)
    f.mark("GoldGift", -0.452, 0.265, -0.078, 0.357, 0.229)
    f.mark("BlackMenu", 0.837, 0.279, -0.078, 0.68, 0.194)
    f.box("MarineTube", -0.473, 0.04, -0.148, 3.886, 0.033, 0.054)
    for i in range(5):
        g = f.local(-1.946 + i * 0.79, 0, -1.731)
        g.box("Birch", 0, 0.542, 0.177, 0.773, 1.047, 0.363)
        g.box("Confection", 0, 1.078, 0.198, 0.781, 0.048, 0.417)
        for j in range(4):
            g.place("DarkGift", 0.168 * (j - 1.5), 1.102, 0.204)
        g.box("TeaWood", 0, 1.404, 0.183, 0.782, 0.031, 0.347)
        if i in (0, 1, 2):
            g.mark(
                "CakeCampaign" if i == 1 else "GoldGift", 0, 1.614, 0.061, 0.551, 0.387
            )
        else:
            for j in range(5):
                g.place(f"Parcel{j + 1}", 0.134 * (j - 2), 1.42, 0.194)
    f.box("CaseFoot", 1.996, 0.549, -0.474, 0.969, 1.092, 0.845)
    f.box("Satin", 1.996, 1.109, -0.454, 0.959, 0.037, 0.897)
    f.box("CoolMachine", 2.488, 1.202, -0.647, 0.138, 2.396, 1.222)
    f.place("Register", 2.021, 1.13, -0.382)
    f.place("Reader", 1.679, 1.132, -0.144)
    f.mark("BlackMenu", 1.993, 0.711, -0.044, 0.789, 0.258)
    f.box("Polish", -2.589, 0.531, -0.529, 0.218, 1.063, 0.831)
    f.box("SeaFoam", -2.596, 1.219, -1.248, 0.188, 2.372, 0.209)
    f.box("MarineTube", -2.599, 1.215, -1.127, 0.099, 2.194, 0.017)
    for s in (-1, 1):
        f.box("Polish", -2.596 + 0.066 * s, 1.221, -1.128, 0.013, 2.397, 0.023)


def build():
    cakes()
    stand()
    window()
    chiller(
        "SweetCase", CASE_WIDTH, CAKE_LEVELS, top=1.321, bend=0.267, body="CaseFoot"
    )
    blue_shop()
    black_shop()
