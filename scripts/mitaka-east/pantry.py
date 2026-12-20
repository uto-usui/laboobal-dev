"""瓶、包装、かご、平台に重ねた通い箱。座標は置く面の中央を原点とする。"""

from math import cos, pi

import numpy as np
from detail import plate, row
from display import Front, bead, oval, rings, turned
from form import deviation
from workshop import Y, Z, m, unit


def champagne(kind):
    f = Front()
    m.part = f"Wine{kind}"
    foil = ("RoseFoil", "GoldFoil", "Satin")[kind]
    # 肩の傾きは胴と首に接する所でゼロにする。底の高台も断面に含める。
    shoulder = [
        (0.166 + 0.082 * u, 0.015 + 0.012 * (1 + cos(pi * u)))
        for u in np.linspace(0, 1, 36)
    ]
    turned(
        "Bottle" if kind else "RoseBottle",
        [
            (0.013, 0.011),
            (0.01, 0.019),
            (0.006, 0.026),
            (0.002, 0.032),
            (0.001, 0.035),
            (0.0015, 0.0367),
            (0.003, 0.038),
            (0.005, 0.0387),
            (0.009, 0.039),
            *shoulder,
            (0.278, 0.015),
            (0.284, 0.016),
            (0.287, 0.018),
            (0.294, 0.018),
            (0.297, 0.017),
            (0.299, 0.015),
        ],
        sides=68,
        edge_error=0.000078,
    )
    f.round("BottleCork", 0, 0.301, 0, 0.013, 0.011, n=38)
    turned(
        foil,
        [
            (0.244, 0.0159),
            (0.245, 0.0164),
            (0.25, 0.0164),
            (0.253, 0.0159),
            (0.284, 0.0169),
            (0.288, 0.019),
            (0.294, 0.0195),
            (0.302, 0.0188),
            (0.306, 0.0176),
            (0.307, 0.0163),
        ],
        sides=48,
    )
    for y, r in ((0.244, 0.0164), (0.263, 0.0164), (0.294, 0.0192)):
        bead(foil, f(0, y, 0), r, 0.00145)
    for j in range(16):
        g = f.local(0, 0.276, 0, yaw=j * pi / 8)
        g.box(foil, 0, 0, 0.0162, 0.0031, 0.029, 0.003, 0.00144)

    # 表示の中央を正面に向け、端を胴の円周に沿わせる。
    def wrap(u, _v):
        return np.sqrt(0.0402**2 - ((u - 0.5) * 0.0618) ** 2) - 0.0402

    f.mark(
        "Cellar",
        0,
        0.089,
        0.0402,
        0.0618,
        0.092,
        0.0032,
        (kind / 3 + 0.002, 0, (kind + 1) / 3 - 0.002, 1),
        bend=wrap,
    )
    for y in (0.04, 0.138):
        bead(foil, f(0, y, 0), 0.0389, 0.00132)
    f.round(foil, 0, 0.196, 0, 0.036, 0.017, n=52)
    for k in (-1, 1):
        g = f.local(k * 0.013, 0.177, 0.037, roll=0.783 * k)
        g.box(foil, 0, 0, 0, 0.004, 0.056, 0.004, 0.0017)
    f.mark("ChilledSeal", 0, 0.053, -0.04, 0.038, 0.049)
    f.round("BakeRed", 0, 0.191, 0.037, 0.011, 0.007, Z, n=31)


def parcel(kind):
    f = Front()
    m.part = f"Parcel{kind}"
    base = [
        "BakeRed",
        "BakeRed",
        "Chest",
        "GreenCrate",
        "PaperBox",
        "BlueBlack",
        "Chest",
        "SweetBlue",
        "CoolWhite",
        "TeaWood",
        "BakeRed",
        "Apron",
        "Birch",
        "BakeRed",
        "GreenCrate",
        "BlueBlack",
    ][kind]
    plate(f, base, 0, 0.063, 0, 0.112, 0.126, 0.089, 0.009)
    f.box("LabelPaper", 0, 0.125, 0, 0.113, 0.012, 0.092)
    f.box("GoldFoil", 0, 0.118, 0.044, 0.109, 0.004, 0.004, 0.00163)
    row(f, "Gifts", 0, 0.063, 0.047, 0.108, 0.109, (4, 4), 1, kind)
    f.mark("ChilledSeal", 0, 0.069, -0.046, 0.083, 0.066)
    for k in (-1, 1):
        side = f.local(k * 0.056, 0.057, 0, yaw=k * pi / 2)
        side.box("LabelPaper", 0, 0, 0, 0.06, 0.086, 0.003, 0.0014)
        side.mark("ChilledSeal", 0, 0.006, 0.004, 0.055, 0.051)
    if kind in (0, 1, 10):
        f.box("GoldFoil", 0.024, 0.133, 0, 0.012, 0.005, 0.093)
        f.box("GoldFoil", 0.024, 0.066, 0.05, 0.012, 0.13, 0.004, 0.0014)
        for k in (-1, 1):
            loop = f.local(0.024 + 0.019 * k, 0.142, 0.003, roll=0.293 * k)
            oval(
                "Runner", loop.origin, (0.019, 0.007, 0.009), 0.105, k, basis=loop.basis
            )


def carton():
    f = Front()
    m.part = "Dairy"
    f.box("CoolWhite", 0, 0.082, 0, 0.073, 0.163, 0.073)
    for k in (-1, 1):
        g = f.local(0.018 * k, 0.177, 0, roll=-k * 0.767)
        g.box("CoolWhite", 0, 0, 0, 0.051, 0.006, 0.073)
        h = f.local(0, 0.078, 0.037 * k, yaw=0 if k > 0 else pi)
        row(h, "Gifts", 0, 0, 0, 0.073, 0.119, (4, 4), 1, 8)
    f.box("LabelPaper", 0, 0.2, 0, 0.007, 0.019, 0.073)
    f.box("BlueBlack", 0, 0.205, 0, 0.01, 0.006, 0.075)
    m.part = "Drink"
    turned(
        "CoolWhite",
        [
            (0.001, 0.023),
            (0.002, 0.028),
            (0.006, 0.031),
            (0.014, 0.032),
            (0.105, 0.032),
            (0.113, 0.03),
            (0.142, 0.019),
            (0.149, 0.018),
            (0.161, 0.018),
        ],
        sides=39,
    )
    f.round("Scarlet", 0, 0.163, 0, 0.021, 0.017, n=33)
    f.round("SweetBlue", 0, 0.067, 0, 0.0326, 0.069, n=46)
    for j in (-1, 1):
        bead("Ivory", f(0, 0.067 + 0.029 * j, 0), 0.032, 0.002)
    f.round("LabelPaper", 0, 0.067, 0.033, 0.016, 0.005, Z, n=34)


def container():
    m.part = "LiddedTray"
    g = Front().local(0, 0.004, 0, tilt=-pi / 2)
    plate(g, "CaseShell", 0, 0, 0, 0.211, 0.141, 0.008, 0.02)
    plate(g, "Polish", 0, 0, 0.005, 0.2, 0.131, 0.004, 0.015)
    for h in (0.011, 0.017):
        plate(g, "Sleeve", 0, 0, h, 0.219, 0.146, 0.004, 0.017)
    plate(g, "Package", 0, 0, 0.039, 0.207, 0.138, 0.043, 0.02, 0.0041)
    plate(g, "Sleeve", 0, 0, 0.062, 0.184, 0.116, 0.004, 0.013)
    for s in (-1, 1):
        for j in range(8):
            g.box(
                "Sleeve",
                s * 0.105,
                (j - 3.5) * 0.011,
                0.037,
                0.007,
                0.005,
                0.035,
                0.0018,
            )
        g.box("Package", 0, 0.069 * s, 0.021, 0.206, 0.007, 0.021)
        g.box("LabelPaper", 0.061, 0.073 * s, 0.035, 0.026, 0.004, 0.057, 0.0017)
        strip = g.local(0.061, 0.075 * s, 0.033, tilt=-s * pi / 2)
        strip.mark("PaperSeal", 0, 0, 0.002, 0.024, 0.055, 0.003)
    g.mark("ChilledSeal", -0.058, 0.027, 0.066, 0.052, 0.034)
    g.mark("PaperSeal", 0.061, 0, 0.067, 0.026, 0.143)
    m.part = "PiePair"
    for i in range(2):
        for j in range(2):
            h = Front().local(
                0.086 * i - 0.047, 0.026, 0.052 * j - 0.025, yaw=0.081 * (i - j)
            )
            oval(
                "PotatoSkin",
                h.origin,
                (0.041, 0.016, 0.025),
                0.154,
                i + j,
                basis=h.basis,
            )
            oval(
                "EggGlaze",
                h(0, 0.01, 0),
                (0.039, 0.018, 0.019),
                0.135,
                2 * i + j,
                basis=h.basis,
            )
            for n in (-1, 0, 1):
                oval(
                    "Sesame",
                    h(0.009 * n, 0.027, 0.003 * n),
                    (0.0015, 0.0013, 0.003),
                    0.052,
                    i + j,
                )


def sachet():
    # 絞った部分だけをねじる。菓子の厚みから底が離れないよう、底辺は水平にする。
    m.part = "TwistBag"
    f = Front()

    def form(n):
        a, t = np.meshgrid(
            np.linspace(0, 2 * pi, n * 2 + 1), np.linspace(0, 1, 2 * n + 1)
        )
        neck = np.exp(-(((t - 0.792) / 0.102) ** 2))
        turn = a + 1.39 * t * t
        radius = (
            0.049
            - 0.041 * neck
            + 0.006 * np.sin(pi * t)
            - 0.013 * np.exp(-((t / 0.118) ** 2))
        )
        radius += (
            0.0025 * np.sin(11 * turn)
            + 0.0032 * np.cos(7 * turn + 0.81 * t)
            + 0.0018 * np.sin(2 * turn)
        )
        y = 0.179 * t + 0.0038 * np.sin(pi * t) * t**3 * np.sin(8 * turn + 2 * t)
        p = np.stack((radius * np.cos(a), y, -0.781 * radius * np.sin(a)), axis=2)
        p[:, -1] = p[:, 0]
        return p

    for n in range(88, 256, 8):
        fine = form(n)
        error = deviation(fine)
        if error < 0.000094:
            break
    assert error < 0.000094, error
    # 断面の両端を水平にして底と袋口をふさぐ。
    bag = fine[::2, ::2]
    bag[-1, :, 1] = 0.179
    rings("Package", bag, error)
    f.round("GoldFoil", 0, 0.142, 0, 0.017, 0.013, n=31)
    for k in (-1, 1):
        q = f.local(k * 0.02, 0.146, 0.006, roll=k * 0.295)
        oval("Runner", q.origin, (0.017, 0.006, 0.007), 0.117, k, basis=q.basis)
    row(f, "Wrapping", 0, 0.061, 0.043, 0.062, 0.048, (3, 2), 1, 5)
    m.part = "CookieStack"
    for j in range(4):
        oval(
            "Pastry" if j % 2 else "Dough",
            f(0, 0.016 + j * 0.028, 0),
            (0.045, 0.0147, 0.032),
            0.134,
            j,
            power=0.819,
        )
    m.part = "BakeryCup"
    turned(
        "Ivory",
        [
            (0.001, 0.031),
            (0.002, 0.033),
            (0.086, 0.043),
            (0.094, 0.045),
            (0.098, 0.046),
            (0.101, 0.044),
            (0.101, 0.041),
            (0.097, 0.04),
            (0.006, 0.03),
        ],
        sides=52,
    )
    f.round("RoseFoil", 0, 0.056, 0, 0.041, 0.055, n=49)
    f.round("Sleeve", 0, 0.104, 0, 0.047, 0.015, n=49)
    f.round("PaperBox", 0, 0.101, 0, 0.044, 0.009, n=48)
    f.round("Ivory", 0, 0.058, 0.039, 0.025, 0.004, Z, n=33)
    row(f, "Gifts", 0, 0.061, 0.044, 0.041, 0.047, (4, 4), 1, 10)
    m.part = "FoldPacket"
    g = f.local(0, 0.076, 0)
    plate(g, "Sleeve", 0, 0, 0, 0.119, 0.149, 0.028, 0.009)
    for k in (-1, 1):
        g.box("Package", 0, 0.072 * k, 0, 0.12, 0.022, 0.009)
        for j in range(13):
            g.box(
                "Sleeve",
                0.0086 * j - 0.052,
                0.072 * k,
                0.003,
                0.004,
                0.018,
                0.008,
                0.00146,
            )
    oval("Sponge", g.origin, (0.05, 0.059, 0.014), 0.116, 7, power=0.731)
    g.mark("ChilledSeal", 0, 0.028, 0.016, 0.071, 0.04)
    row(g, "Wrapping", 0, -0.021, 0.017, 0.073, 0.039, (3, 2), 1, 3)


def wicker():
    f = Front()
    m.part = "BreadBasket"
    turned(
        "Basket",
        [
            (0, 0.101),
            (0.002, 0.111),
            (0.004, 0.116),
            (0.012, 0.119),
            (0.019, 0.125),
            (0.071, 0.154),
            (0.075, 0.154),
            (0.078, 0.151),
            (0.077, 0.148),
            (0.019, 0.112),
            (0.012, 0.105),
            (0.01, 0.092),
        ],
        sides=99,
    )
    # 縦芯の外と内を交互に渡る横糸。上下段で半周期ずらす。
    for k in range(32):
        g = f.local(0, 0, 0, yaw=k * pi / 16)
        g.tube("Rattan", (0, 0.01, 0.118), (0, 0.075, 0.156), 0.0035, 22)
    for j in range(9):
        n = 432
        u = np.linspace(0, 2 * pi, n, endpoint=False)
        r = 0.121 + 0.00418 * j + 0.0034 * np.cos(16 * u + j * pi)
        path = np.stack(
            (r * np.cos(u), u * 0 + 0.016 + 0.0067 * j, -r * np.sin(u)), axis=1
        )
        tangent = unit(np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0))
        m.sweep(
            "Basket",
            np.vstack((path, path[0])),
            np.vstack((tangent, tangent[0])),
            Y,
            m.round_section(0.0034, 16),
            0,
            path_error=0.000048,
            uv_scale=1.19,
        )
    for k in (-1, 1):
        bead("Rattan", f(0, 0.074 + 0.006 * k, 0), 0.155, 0.0048)


def produce():
    for i in range(3):
        champagne(i)
    for k in range(16):
        parcel(k)
    carton()
    container()
    sachet()
    wicker()
