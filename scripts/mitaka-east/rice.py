"""おむすび売り場。通路の折れに合わせて袖を落とし、木の面材に腰窓を切る。"""

from math import pi
from random import Random

import numpy as np
from detail import plate, row
from display import Front, oval
from equipment import canopy, chiller
from lettering import raised
from shopfitting import caption, price
from workshop import X, Z, m, unit

FRONT = 24.35
CENTER = 5.3


def musubi(kind):
    f = Front()
    m.part = f"Musubi{kind}"
    # 三角形の各辺に接するよう、三つの角を円弧でつないでから厚みを持たせる。
    points = np.array([[0, 0.034], [-0.032, -0.019], [0.032, -0.019]])
    edge = unit(np.roll(points, -1, axis=0) - points)
    normal = np.column_stack((edge[:, 1], -edge[:, 0]))
    angles = np.unwrap(np.arctan2(normal[:, 1], normal[:, 0]))
    u = []
    p = []
    for i, vertex in enumerate(points):
        a = np.linspace(angles[i - 1] - (2 * pi if i == 0 else 0), angles[i], 24)
        n = np.column_stack((np.cos(a), np.sin(a)))
        p.extend(vertex + n * 0.0121)
        u.extend(n)
    m.sweep(
        "RiceGrains",
        [f(0, 0.034, -0.02), f(0, 0.034, 0.02)],
        f.n,
        f.u,
        (np.asarray(p), np.asarray(u), 0.000031),
        0.0044,
        uv_scale=1.42,
    )
    # 海苔の折り返しと、上辺にのぞく具。小さな米粒は外から見える面に付ける。
    f.box("Laver", 0, 0.004, 0, 0.054, 0.006, 0.047)
    for k in (-1, 1):
        f.box("Laver", 0, 0.025, k * 0.022, 0.054, 0.044, 0.004, 0.00154)
        for j in (-1, 1):
            f.box("Laver", 0.024 * j, 0.022, 0.019 * k, 0.011, 0.041, 0.008)
    rng = Random(kind + 67)
    for i in range(26):
        x = rng.uniform(-0.026, 0.026)
        g = f.local(
            x,
            0.075 - abs(x) * 1.56 - rng.random() * 0.009,
            0.019,
            yaw=rng.uniform(-0.12, 0.12),
            roll=rng.uniform(-0.77, 0.77),
        )
        oval("RiceGrains", g.origin, (0.0018, 0.003, 0.0017), 0.09, i, basis=g.basis)
    oval(
        ("SalmonSlice", "BerrySkin", "TunaSlice", "HerbLeaf")[kind],
        f(0, 0.075, 0.001),
        (0.013, 0.008, 0.013),
        0.094,
        kind,
    )
    if kind == 3:
        for i in range(7):
            oval(
                "Sesame",
                f(0.003 * i - 0.009, 0.061, 0.021),
                (0.0012, 0.0015, 0.0013),
                0.096,
                i,
            )
    row(f, "Gifts", 0, 0.028, 0.025, 0.021, 0.019, (4, 4), 1, kind + 8)
    for k in (-1, 1):
        g = f.local(0.022 * k, 0.051, 0.001, roll=0.536 * k)
        g.box("Sleeve", 0, 0, 0, 0.007, 0.082, 0.047, 0.0021)
        g.box("Sleeve", -0.003 * k, 0, 0.022, 0.008, 0.084, 0.005, 0.00189)


def board(f):
    # 端の低い脚を支点に、札の上端を引き戸に預ける。
    g = f.local(1.53, 0.393, 0.13, tilt=-0.301)
    g.box("OakLip", 0, 0, 0, 0.511, 0.766, 0.031)
    g.box("LunchTrim", 0, 0, 0.016, 0.493, 0.751, 0.014)
    g.mark("RiceDeal", 0, 0, 0.027, 0.474, 0.736)
    for k in (-1, 1):
        g.box("Seal", k * 0.19, -0.377, 0, 0.054, 0.028, 0.049)
        g.round("Satin", k * 0.064, 0.387, 0, 0.006, 0.038, n=24)
    g.round("LunchTrim", 0, 0.405, 0, 0.005, 0.13, X, n=22)
    f.mark("RiceNote", 0.451, 1.164, 0.031, 0.251, 0.138)
    f.mark("ChilledSeal", 0.662, 1.147, 0.036, 0.121, 0.127)
    f.mark("Queue", 0.819, 1.128, 0.031, 0.18, 0.089)


def table(f):
    h = f.local(-0.2825, 0, 0.269)
    h.box("TeaWood", 0, 0.781, 0, 0.367, 0.032, 0.39, 0.0042)
    h.box("RiceAsh", 0, 0.774, -0.001, 0.358, 0.029, 0.384)
    h.box("TeaWood", 0, 0.286, -0.002, 0.324, 0.024, 0.369)
    for i in (-1, 1):
        for j in (-1, 1):
            p = h.local(0.168 * i, 0, 0.179 * j)
            p.box("LunchTrim", 0, 0.394, 0, 0.024, 0.774, 0.023)
            p.box("Seal", 0, 0.018, 0, 0.028, 0.026, 0.031)
            p.round("Satin", 0, 0.265, 0.014, 0.004, 0.007, Z, n=21)
        for y in (0.029, 0.269, 0.743):
            h.box("Frame", 0, y, 0.179 * i, 0.34, 0.023, 0.023)
        h.box("LunchTrim", 0.168 * i, 0.747, 0, 0.024, 0.027, 0.36)


def case(f):
    rng = Random(1357)
    for j in range(2):
        g = f.local(-1.337 + 0.897 * j, 0.009, -0.208)
        g.place("RiceCase", 0, 0, 0)
        for z in (-1, 1):
            g.box("LunchTrim", 0.449 * z, 1.219, -0.176, 0.036, 2.396, 0.134)
        g.box("OakWall", 0, 0.287, -0.01, 0.89, 0.343, 0.049)
        for k in range(22):
            g.box("Birch", 0, 0.124 + 0.0149 * k, 0.013, 0.878, 0.006, 0.014, 0.0021)
        g.box("AmberStrip", 0, 0.092, -0.018, 0.91, 0.017, 0.061)
        for h, y in enumerate((0.52, 0.788, 1.061)):
            for col in range(3):
                u = 0.288 * (col - 1)
                g.place("CoolPan", u, y + 0.004, -0.422, scale=(0.938, 1, 0.939))
                item = (col + 2 * j + h * 3) % 8
                for n in range(4):
                    for i in (-1, 0, 1):
                        if i == 1 and n == 0 and h == 0:
                            continue
                        q = g.local(
                            u + i * 0.089,
                            y + 0.029,
                            -0.224 - 0.084 * n - 0.037 * h,
                            yaw=rng.uniform(-0.123, 0.12),
                        )
                        q.place(f"Musubi{item % 4}", 0, 0, 0)
                price(
                    g.local(u + 0.036, y + 0.061, -0.16 - 0.035 * h, tilt=-0.168),
                    28 + item,
                    0.146,
                )
    f.place("Register", -0.269, 1.368, -0.688)
    f.place("Reader", -0.69, 1.363, -0.612)
    caption(f.local(-1.241, 1.547, -0.678, tilt=-0.109), "RiceMenu", 0.297, 0.403)
    f.box("Satin", -1.241, 1.37, -0.698, 0.271, 0.031, 0.173)
    for v in (-0.931, -0.176):
        f.box("LunchTrim", -1.811, 1.684, v, 0.057, 1.552, 0.051)
    f.box("RiceAsh", -1.811, 0.656, -0.529, 0.067, 1.302, 0.893)
    g = f.local(-1.768, 0, -0.68, yaw=pi / 2)
    g.box("CoolPane", 0, 1.84, 0.04, 0.871, 1.097, 0.015)
    g.mark("RiceMenu", 0.247, 1.679, 0.066, 0.213, 0.314)
    g.round("Ivory", -0.144, 1.727, 0.056, 0.087, 0.008, Z, n=73)
    g.mark("ChilledSeal", -0.319, 1.588, 0.056, 0.127, 0.088)
    g.box("LunchTrim", 0, 2.399, 0.045, 0.936, 0.046, 0.048)
    g.box("RiceAsh", 0, 1.04, 0.027, 0.896, 0.554, 0.066)
    g.box("LunchTrim", 0, 2.081, 0.058, 0.936, 0.037, 0.046)
    g.box("LunchTrim", 0, 1.377, 0.058, 0.936, 0.046, 0.046)
    f.box("Polish", -0.904, 2.294, -0.208, 1.794, 0.067, 0.117)
    f.box("ColdTube", -0.904, 2.244, -0.21, 1.759, 0.038, 0.069)
    for i in range(3):
        g = f.local(-1.557 + 0.443 * i, 2.094, -0.264)
        caption(g, "RiceMenu" if i == 1 else "MealOffer", 0.349, 0.231)
        g.box("LunchTrim", 0, 0.203, -0.093, 0.016, 0.36, 0.022)


def frame(f):
    canopy(f, 4.244, drop=2.437)
    raised(
        f,
        "CaseFoot",
        -0.226,
        2.685,
        0.089,
        "ほんのり屋",
        0.204,
        depth=0.026,
        weight=6,
        divisions=54,
    )
    # 店名の横には丸みの違う二枚の短冊を重ねる。
    for j in (0, 1):
        q = f.local(
            -0.947 + 0.079 * j, 2.684, 0.116 + 0.019 * j, roll=-0.217 + 0.449 * j
        )
        plate(q, "Accent", 0, 0, 0, 0.11, 0.207, 0.026, 0.041)
    f.box("WarmWall", 0, 2.946, -0.789, 4.239, 1.107, 1.345)
    f.box("CoolWhite", 0, 2.456, -0.762, 4.235, 0.073, 1.375)
    f.box("Satin", 0, 2.412, -0.045, 4.251, 0.061, 0.071)
    f.box("RiceAsh", 0, 1.224, -1.371, 4.62, 2.469, 0.119)
    f.box("Brush", 0, 0.923, -1.179, 4.123, 0.103, 0.419)
    for i in range(6):
        f.place("Spot", 0.661 * (i - 2.5), 2.417, -0.41)
    for k in (-1, 1):
        corner = f.local(2.46 * k, 0, -0.34, yaw=k * pi / 4)
        canopy(corner, 0.967, drop=2.437)
        corner.box("SushiPost", 0, 1.222, -0.115, 0.968, 2.461, 0.23)
        corner.box("Kick", 0, 0.052, -0.026, 0.966, 0.108, 0.083)
        corner.box("LunchTrim", -0.462 * k, 1.219, 0.01, 0.046, 2.457, 0.032)
        h = f.local(2.8 * k, 0, -1.066, yaw=k * pi / 2)
        canopy(h, 0.783, drop=2.437)
        h.box("RiceAsh", 0, 1.222, -0.111, 0.777, 2.451, 0.22)
        h.box("Kick", 0, 0.052, -0.013, 0.773, 0.109, 0.062)
        h.box("Satin", -0.348 * k, 1.222, 0, 0.087, 2.443, 0.037)
        h.mark("RiceLabel", 0, 1.576, 0.004, 0.533, 0.156)
        f.box("SushiPost", k * 2.047, 1.215, -0.053, 0.137, 2.434, 0.141)
        f.box("RiceWall", 2.009 * k, 1.212, -0.883, 0.24, 2.418, 0.938)
        if k < 0:
            f.box("Fascia", -1.97, 1.724, -0.504, 0.068, 1.374, 0.925)
            g = f.local(-1.917, 1.757, -0.571, yaw=pi / 2)
            g.mark("RiceDeal", 0, 0, 0.008, 0.251, 0.349)
            g.mark("Certificate", -0.243, -0.098, 0.009, 0.21, 0.139)
        f.box("SushiPost", 1.912 * k, 1.221, -0.096, 0.118, 2.451, 0.199)
    for y, h in [(0.522, 1.044), (1.998, 0.878)]:
        for i in range(5):
            u = 0.276 + 0.348 * i
            f.box(
                "RiceAsh",
                u,
                y,
                -0.057,
                0.346,
                h,
                0.118,
                0.0031,
                tint=0.91 + 0.024 * ((i * 7) % 5),
            )
        f.box("LunchTrim", 0.973, y - h / 2, -0.028, 1.76, 0.027, 0.119)
    f.box("Kick", 0.973, 0.051, 0.014, 1.784, 0.099, 0.028)
    f.box("MistPane", 0.973, 1.301, -0.017, 1.766, 0.512, 0.011)
    for y in (1.048, 1.562):
        f.box("LunchTrim", 0.973, y, -0.014, 1.797, 0.04, 0.118)
    for x in (0.076, 1.875):
        f.box("LunchTrim", x, 1.213, -0.068, 0.053, 2.423, 0.204)
    for y in (1.109, 1.374):
        f.box("Satin", 0.986, y, -0.329, 1.726, 0.035, 0.472)
        for j in range(7):
            for n in range(2):
                f.box(
                    "PaperBox",
                    0.255 + 0.238 * j,
                    y + 0.049 + 0.061 * n,
                    -0.301,
                    0.228,
                    0.056,
                    0.284,
                )
                f.box(
                    "LabelPaper",
                    0.255 + 0.238 * j,
                    y + 0.077 + 0.061 * n,
                    -0.301,
                    0.232,
                    0.009,
                    0.285,
                )
    for x in (0.226, 0.945, 1.562):
        f.box("Brush", x, 1.663, -0.927, 0.119, 1.289, 0.053)
        f.mark("Certificate", x, 1.926, -0.885, 0.382, 0.271)


def build():
    for i in range(4):
        musubi(i)
    chiller(
        "RiceCase", 0.897, (0.52, 0.788, 1.061), top=1.332, bend=0.201, body="Birch"
    )
    m.part = "LunchShop"
    f = Front(FRONT, 6.013, CENTER, -X)
    frame(f)
    case(f)
    board(f)
    table(f)
