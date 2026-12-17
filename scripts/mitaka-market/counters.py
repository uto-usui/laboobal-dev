"""南通路に面した二つの店。水平のガラス棚と、客の手前にある折り畳み卓。"""

from math import cos, pi, sin

import numpy as np
from display import Front, bead, cloth, downlight, oval, rotate
from lettering import raised
from meals import pack, rice
from workshop import Z, cone, m


def tables():
    m.part = "Folding"
    base = Front(13.50, 6, 5.205, -Z)
    for side in (-1, 1):
        f = base.local(side * 0.41, 0, 0)
        for i in (-1, 1):
            a = 0.357 * i
            for j in (-1, 1):
                b = 0.173 * j
                f.round("Ink", a, 0.403, b, 0.012, 0.698)
                f.round("Steel", a, 0.068, b, 0.013, 0.028)
                f.round("Casing", a, 0.027, b, 0.026, 0.021, Z, 36, 0.0023)
                f.round("Satin", a, 0.027, b, 0.011, 0.028, Z)
                for k in (-1, 1):
                    f.box("Ink", a, 0.05, b + 0.014 * k, 0.017, 0.046, 0.005)
                f.box("Ink", a, 0.705, b, 0.042, 0.049, 0.044)
                f.tube("Ink", (a, 0.349, b), (a * 0.57, 0.737, b), 0.0063)
                f.screw(a, 0.689, b + j * 0.023, Z * j)
            f.box("Ink", a, 0.15, 0, 0.023, 0.019, 0.371)
            f.box("Satin", a, 0.718, 0, 0.019, 0.029, 0.405)
        f.tube("Ink", (-0.357, 0.273, -0.173), (0.357, 0.273, -0.173), 0.009)
        f.box("Edge", 0, 0.752, 0, 0.802, 0.031, 0.448, 0.0045)
        mat = "Linen" if side > 0 else "Lemon"
        f.box(mat, 0, 0.768, 0, 0.813, 0.013, 0.46, 0.004)
        cloth(f, 0, 0.773, 0.231, 0.8, 0.459 if side > 0 else 0.424, mat)
        for j in (-1, 1):
            p = f.local(j * 0.406, 0, 0, yaw=j * pi / 2)
            cloth(p, 0, 0.772, 0, 0.446, 0.143, mat)
        for u in range(3):
            for h in range((1, 2, 1, 3, 2, 2)[u + 3 * int(side > 0)]):
                rice(
                    f.local(
                        -0.245 + 0.251 * u,
                        0.774 + 0.057 * h,
                        -0.022 + 0.016 * sin(u),
                        0.052 * sin(5 * u + side + h),
                    ),
                    u + (side + 1),
                )
            f.place(
                f"Price{8 + ((u + (side + 1)) % 3)}",
                -0.214 + 0.238 * u,
                0.775,
                0.16,
                -0.064 * u,
                scale=(1.29, 1, 1),
            )
        at = f.local(0.434 * side, 0, -0.15)
        at.round("Satin", 0, 0.011, 0, 0.143, 0.021, bevel=0.003)
        at.round("Steel", 0, 0.024, 0, 0.105, 0.009)
        at.round("Steel", 0, 0.557, 0, 0.022, 1.087)
        at.round("Polish", 0, 0.057, 0, 0.034, 0.067)
        at.round("Steel", 0, 0.974, 0, 0.028, 0.045)
        at.sign(
            "Entry" if side < 0 else "Exit",
            0,
            1.135,
            0.037,
            0.222,
            0.124,
            "Steel",
            0.024,
            0.007,
        )
    # 布の縫い目の下に、2台の平台を寄せる。
    m.part = "Packs"
    f = Front(16.34, 6, 5.405, -Z)
    for k in [-1, 1]:
        f.box("Edge", k * 0.375, 0.393, 0, 0.728, 0.768, 0.416)
        f.box("Flax", k * 0.375, 0.781, 0, 0.749, 0.039, 0.452, 0.0045)
        cloth(f, k * 0.375, 0.795, 0.233, 0.749, 0.774, "Flax", False)
        cloth(
            f.local(0.758 * k, 0, 0, yaw=k * pi / 2),
            0,
            0.795,
            0,
            0.45,
            0.774,
            "Flax",
            False,
        )
    for i in range(6):
        for j in range(2):
            for h in range((2, 1, 3, 2, 1, 2)[(i + 3 * j) % 6]):
                x = 0.245 * (i - 2.5) + 0.005 * sin(i * 3 + h * 5.2)
                y = 0.801 + 0.065 * h
                v = (j - 0.5) * 0.192 + 0.006 * sin(i + 2 * h)
                pack(
                    f.local(x, y, v, 0.032 * cos(17 * i + 9 * j + h)),
                    (4, 0, 2, 1, 5, 3)[i],
                    i % 4 == 0,
                )
        if i in (0, 1, 2, 4):
            f.place(
                "Price" + str((13, 12, 14, 13, 15, 14)[i]),
                0.242 * (i - 2.40),
                0.801,
                0.217,
                0.071 * sin(i * 7),
                scale=(1.03, 1.02, 1.02),
            )


def casement(f, width, height, wood):
    # 棚ごとに入る蛍光管と反射板。客側にはガラスの小口が見える。
    f.box("Ink", 0, 0.094, -0.299, width - 0.144, 0.182, 0.53)
    f.box("Satin", 0, 0.032, -0.303, width - 0.091, 0.056, 0.552)
    f.box(wood, 0, 0.31, -0.328, width, 0.364, 0.643, 0.005)
    for s in [-1, 1]:
        u = s * (width / 2 - 0.025)
        f.box(wood, u, height * 0.5, -0.315, 0.05, height, 0.629)
        f.box("Gold", u, 0.682, -0.021, 0.039, 0.928, 0.017)
        f.box("Steel", u, 0.84, -0.317, 0.037, 0.038, 0.581)
        for y in [0.562, 0.805, 1.026]:
            f.box("Steel", u, y, -0.033, 0.06, 0.057, 0.096)
            f.screw(u, y, 0.015)
    f.box(
        "CasePane",
        0,
        (height + 0.443) / 2,
        -0.011,
        width - 0.088,
        height - 0.421,
        0.011,
        0.0035,
    )
    f.box("Trim", 0, height, -0.012, width - 0.058, 0.01, 0.019)
    f.box("Cedar", 0, height, -0.332, width - 0.019, 0.048, 0.641, 0.0045)
    f.box("Steel", 0, height - 0.02, -0.034, width, 0.025, 0.046)
    f.box("Brite", 0, height - 0.048, -0.111, width - 0.13, 0.022, 0.018)
    f.box("Wax", 0, height + 0.026, -0.311, width, 0.016, 0.642)
    for s in (-1, 1):
        f.box(
            "Polish",
            s * width * 0.252,
            height - 0.058,
            -0.017,
            width * 0.49,
            0.015,
            0.017,
        )
        f.box(
            "CasePane",
            s * width * 0.249,
            height - 0.04,
            -0.009,
            width * 0.497,
            0.087,
            0.015,
        )
    for h in (0.494, 0.792):
        f.box("Steel", 0, h, -0.318, width - 0.085, 0.021, 0.533)
        f.box("China", 0, h + 0.011, -0.312, width - 0.087, 0.017, 0.54)
        f.box("Gold", 0, h + 0.005, -0.037, width - 0.07, 0.028, 0.025)
        f.box("Trim", 0, h + 0.026, -0.042, width - 0.11, 0.008, 0.021)
        f.box("Brite", 0, h - 0.012, -0.082, width - 0.126, 0.011, 0.029)
        for k in (-1, 1):
            f.box(
                "CasePane",
                k * (width * 0.5 - 0.031),
                h + 0.141,
                -0.31,
                0.009,
                0.282,
                0.536,
            )
    f.box("CasePane", 0, 0.781, -0.584, width - 0.05, 0.584, 0.014)
    for x in (-width * 0.248, 0, width * 0.248):
        f.box("Steel", x, 0.78, -0.578, 0.013, 0.569, 0.02)
    for j in range(2):
        f.box("Steel", 0, 0.708 + j * 0.287, -0.566, width - 0.108, 0.024, 0.041)
        f.box("Brite", 0, 0.697 + j * 0.287, -0.562, width - 0.122, 0.016, 0.017)
    f.box("Glazing", 0, 0.927, -0.299, width - 0.107, 0.009, 0.502)
    f.box("Edge", 0, 0.42, -0.028, width, 0.044, 0.038)


def worktop(f, w):
    f.box("Steel", 0, 0.499, -1.833, w - 0.14, 0.989, 0.715)
    f.box("Ivory", 0, 1, -1.805, w - 0.117, 0.074, 0.776, 0.004)
    for i in range(6):
        u = (i - 2.5) * (w - 0.18) / 6
        f.box("Aluminium", u, 0.523, -1.464, (w - 0.206) / 6, 0.813, 0.04)
        f.box("Satin", u, 0.84, -1.426, 0.176, 0.021, 0.051)
        for j in (-1, 1):
            f.box("Satin", u + 0.076 * j, 0.842, -1.438, 0.012, 0.018, 0.049)
    for j, s in enumerate([-1, 1]):
        for i in range(3):
            p = f.local(s * 0.992 + 0.081 * i, 1.038, -1.643 - 0.017 * i)
            p.round("Soy", 0, 0.117, 0, 0.035, 0.225)
            p.round("Vermilion", 0, 0.249, 0, 0.023, 0.044)
            p.round("Ivory", 0, 0.123, 0, 0.0356, 0.078)
            p.round("Edge", 0, 0.181, 0, 0.0358, 0.014)
        for i in range(6):
            u = s * 0.243
            f.round("China", u, 1.055 + 0.026 * i, -1.762, 0.151, 0.032, bevel=0.004)
            bead("Edge", f(u, 1.062 + 0.026 * i, -1.762), 0.151, 0.0027)


def terminal(f, base):
    f.box("Steel", 0, base + 0.025, 0, 0.424, 0.053, 0.268, 0.005)
    f.box("Carbon", 0, base + 0.138, 0, 0.382, 0.219, 0.231, 0.005)
    f.box("Ink", 0, base + 0.148, 0.108, 0.319, 0.197, 0.035, 0.004)
    f.sign("Register", 0, base + 0.15, 0.13, 0.258, 0.151, "Satin", 0.024, 0.009, True)
    f.box("Aluminium", 0, base + 0.257, 0, 0.392, 0.021, 0.252, 0.0045)
    f.box("Ink", -0.029, base + 0.266, 0.023, 0.165, 0.007, 0.099)
    for j in range(16):
        f.box(
            "Lens", -0.19 + 0.009 * j, base + 0.094, 0.117, 0.0034, 0.061, 0.005, 0.0014
        )


def stems(f):
    rng = np.random.default_rng(31)
    for j in (0, 1):
        m.part = "Sprig" + str(j)
        p = Front()
        for k in range(3):
            end = np.array([0.12 + 0.038 * k, 0.176 - 0.056 * k, 0.033])
            p.tube("Stalk", (0, 0, 0), end, 0.0028)
            for i in range(6):
                loc = end * (0.38 + i * 0.121)
                angle = i * 2.047 + 0.41 * k
                d = np.array([cos(angle), sin(angle), 0.22])
                oval(
                    "LeafTea" if i % 3 else "Sage",
                    loc + 0.016 * d,
                    [0.028, 0.0019, 0.007 + (i % 2) * 0.003],
                    0.04,
                    i,
                    rotate(0.35, rng.uniform(0.39, 0.88), angle),
                )
                if (k + i) % 2:
                    for t in range(3):
                        a = loc + rng.uniform(-0.012, 0.012, 3)
                        oval(
                            "Berry" if (i + t) % 3 else "Vermilion",
                            a,
                            [0.0081, 0.0095, 0.0073],
                            0.072,
                            2.3 * i + t,
                        )
    m.part = "RiceShop"
    for i in range(14):
        k = i - 6.5
        f.place(
            "Sprig" + str(i % 2),
            0.046 * k,
            2.128,
            0.04,
            0.31 * sin(k) if k > 0 else pi + 0.24 * cos(k),
            roll=0.48 * sin(k * 12),
        )


def rice_shop():
    m.part = "RiceShop"
    f = Front(12.792, 6, 6.77, -Z)
    w = 3.431
    casement(f, w, 1.057, "Lacquer")
    f.box("Wine", 0, 0.349, 0.008, w - 0.039, 0.361, 0.029)
    for j in [0, 1]:
        # 深い塗りの引き戸の奥に包装用の折箱を交互に積む。
        f.box("Wine", 0, 0.628 + 0.283 * j, -0.517, w - 0.09, 0.261, 0.132)
        f.box("Wine", 0, 0.497 + 0.298 * j, -0.044, w - 0.041, 0.065, 0.054)
        for k in range(8):
            for i in range(2 + (k + 2 * j) % 2):
                p = f.local(
                    (k - 3.5) * 0.397, 0.55 + j * 0.298 + 0.039 * i, -0.39, 0.018 * i
                )
                p.box("Lacquer" if k % 2 else "Cedar", 0, 0, 0, 0.293, 0.039, 0.127)
                p.box("TrayGold", 0, 0.015, 0, 0.295, 0.008, 0.129)
                p.box("RicePaper", 0.043, 0, 0.067, 0.046, 0.038, 0.004, 0.0016)
    for j in (-1, 1):
        f.sign(
            "GoldLeaf",
            0.86 * j,
            0.351,
            0.04,
            0.843,
            0.312,
            "Bronze",
            0.026,
            0.014,
            True,
        )
    for j in range(2):
        for i in range(12):
            p = f.local(
                (i - 5.5) * 0.265,
                0.517 + j * 0.298,
                -0.225 + 0.018 * sin(i * 12),
                0.026 * sin(i * 91),
            )
            rice(p, (j + i) % 3)
            if i % 3 != 2:
                f.place(
                    "Price" + str(8 + (i + j) % 3),
                    (i - 5.44) * 0.269,
                    0.514 + j * 0.298,
                    -0.076,
                    0.04 * sin(i),
                    scale=(1.29, 1, 1),
                )
    for j in range(5):
        for i in range(j % 3 + 2):
            rice(f.local(-1.48 + 0.242 * j, 1.092 + 0.057 * i, -0.231), i + j)
    f.box("Cedar", -0.916, 1.401, -0.246, 1.534, 0.048, 0.389)
    for i in range(5):
        for j in range(3):
            p = f.local(-1.511 + i * 0.287, 1.445 + j * 0.019, -0.276)
            p.box("RicePaper", 0, 0, 0, 0.231, 0.02, 0.176)
            p.box("Lacquer", 0, 0.008, 0, 0.235, 0.006, 0.179)
            p.box("Wine", 0.021, 0.007, 0.093, 0.046, 0.02, 0.009)
    f.box("Brite", -0.918, 1.372, -0.118, 1.511, 0.012, 0.082)
    f.box("Mullion", -0.916, 1.255, -0.285, 1.492, 0.219, 0.008)
    f.mark("BambooFrieze", -0.916, 1.252, -0.102, 1.489, 0.211)
    for i in [-1, 1]:
        f.box("Gold", -0.916 + i * 0.741, 1.235, -0.155, 0.021, 0.32, 0.024)
    for i in range(5):
        f.place("Price" + str(7 + i), -1.541 + 0.239 * i, 1.429, -0.117, 0.047 * i)
    for j, (u, t) in enumerate(
        [(-1.434, "MenuRice"), (-1.186, "Meal"), (0.299, "Meal"), (1.049, "Season")]
    ):
        holder = f.local(
            u, 1.333, -0.037, yaw=0.085 * sin(j * 6), roll=0.055 * cos(j * 12)
        )
        holder.sign(t, 0, 0, 0, 0.213, 0.328, "Pet", 0.014, 0.006)
        holder.box("Satin", 0, 0.172, 0, 0.058, 0.029, 0.025)
        f.box("Steel", u, 1.282, -0.062, 0.009, 0.415, 0.01)
    terminal(f.local(0.817, 0, -0.427), 1.093)
    f.box("Porcelain", 0, 1.258, -2.434, w, 2.5, 0.078)
    for i in (-1, 1):
        f.box("Ink", i * 1.662, 1.752, -0.476, 0.043, 1.446, 0.041)

    for i in range(4):
        f.box("Bamboo", 1.483, 1.074 + 0.072 * i, -1.781, 0.289, 0.074, 0.396)
        f.box("Edge", 1.483, 1.108 + 0.072 * i, -1.781, 0.293, 0.008, 0.401)
    worktop(f, w)
    for i, art in enumerate(("MenuRice", "Summer", "Season")):
        f.sign(
            art,
            -1.173 + i * 0.689,
            1.704,
            -2.306,
            0.464,
            0.676,
            "Ink",
            0.108,
            0.021,
            True,
        )
    for i in range(6):
        f.box("Ink", 0.764 + 0.172 * i, 1.561, -2.262, 0.028, 1.79, 0.045)
    for i in range(8):
        f.box("Ink", 1.192, 0.852 + 0.202 * i, -2.268, 0.891, 0.027, 0.038)
    for i in (-1, 1):
        f.local(1.008 + 0.202 * i, 1.52, -2.201).mark(
            "Noren",
            0,
            0,
            0,
            0.40,
            1.034,
            0.007,
            area=(0.5 * (i > 0), 0, 0.5 + 0.5 * (i > 0), 1),
            bend=lambda u, v: 0.007 * np.sin(11 * u + v * 1.27),
        )
    above = f.local(-0.715, 0, -0.277)
    for v in (-1, 1):
        f.box("Cedar", 0, 2.084, -0.299 + 0.019 * v, w, 0.119, 0.087)
    for i in range(5):
        f.box("Satin", 0.837 * (i - 2), 2.286, -0.326, 0.022, 0.447, 0.029)
    for i in range(4):
        f.box("CasePane", 0.834 * (i - 1.5), 2.298, -0.325, 0.822, 0.286, 0.013)
    stems(above)
    above.sign("RiceName", 0, 2.087, 0.111, 0.75, 0.174, "Ink", 0.116, 0.019, True)
    for u in (-1.592, -0.272, 1.493):
        f.box("CasePane", u, 1.552, -0.269, 0.022, 0.995, 0.017)


def grill():
    m.part = "Grill"
    f = Front(16.111, 6, 7.16, -Z)
    w = 3.09
    casement(f, w, 1.191, "Elm")
    f.box("Bamboo", 0, 0.426, 0.006, w, 0.13, 0.029)
    for i in range(5):
        f.box("Elm", 0, 0.183 + i * 0.042, 0.019, w, 0.026, 0.04, 0.004)
        f.box("Edge", 0, 0.167 + i * 0.042, 0.011, w, 0.012, 0.021)
    f.mark("GrillName", -0.43, 0.431, 0.029, 0.55, 0.139)
    for j in range(2):
        for i in range(10):
            u = (i - 4.5) * 0.294
            for k in (-1, 1):
                tray = f.local(
                    u, 0.511 + 0.298 * j, -0.30 + 0.115 * k, 0.016 * sin(3 * i)
                )
                tray.place("BambooTray", 0, 0, 0)
                count = (3, 4, 3, 4, 3, 2, 4, 3, 4, 3)[(i + 3 * j) % 10]
                if i >= 8 and j == 0:
                    continue
                for tier in range((1, 2, 1, 3, 2, 2, 1, 3, 2, 1)[(i * 7 + j) % 10]):
                    for a in range(count - tier):
                        # 上の串は下の二本にまたがり、柄だけが皿の縁に出る。
                        skewer = (i + j * 4) % 6
                        across = (a - (count - tier - 1) * 0.5) * 0.039
                        seed = i * 17 + 7 * a + j * 29 + tier
                        tray.place(
                            "Yakitori" + str(skewer),
                            -0.008 + 0.007 * sin(seed),
                            0.012 + 0.028 * tier,
                            across + 0.003 * sin(seed * 3),
                            pi * 0.499 + 0.067 * sin(seed * 0.61),
                            tilt=0.034 * sin(seed * 7),
                            scale=(
                                1,
                                0.991 + 0.041 * cos(seed),
                                1.15 + 0.068 * sin(seed),
                            ),
                            tint=(
                                0.82 + 0.17 * cos(seed),
                                0.89 + 0.134 * sin(seed),
                                0.83 + 0.17 * sin(7 * seed),
                            ),
                        )
            if not (j == 0 and i >= 8):
                f.place(
                    "Price" + str((j * 3 + i) % 8),
                    u - 0.093,
                    0.518 + 0.298 * j,
                    -0.055,
                    -0.054 * cos(i),
                    scale=(1.26, 1.24, 1.15),
                )
    for i in (-1, 1):
        f.box("GlassLip", 0, 0.633 + 0.15 * i, -0.033, w - 0.079, 0.014, 0.013)
        f.box("CasePane", 0, 0.633 + 0.15 * i, -0.032, w - 0.111, 0.014, 0.021)
    worktop(f, w)
    terminal(f.local(0.263, 0, -0.337), 1.227)
    # レジ脇に立てた包材の束、割り箸、受け皿。
    for i in range(8):
        p = f.local(-0.52 + 0.012 * i, 1.342, -0.42, 0.08 * cos(i), roll=0.102)
        p.box("RicePaper", 0, 0, 0, 0.012, 0.232, 0.188)
        p.box("Edge", 0, -0.034, 0.097, 0.01, 0.007, 0.005)
    f.box("Satin", -0.474, 1.271, -0.429, 0.153, 0.093, 0.224)
    for j in range(12):
        f.round(
            "Bamboo",
            1.161 + 0.054 * cos(j * 2),
            1.333,
            -0.386 + 0.051 * sin(j * 2),
            0.006,
            0.21 + j * 0.003,
        )
    f.round("Cedar", 1.161, 1.293, -0.386, 0.077, 0.132)
    f.box("Navy", 1.231, 1.238, -0.116, 0.376, 0.024, 0.193)
    f.box("Kitchen", 1.231, 1.249, -0.116, 0.353, 0.011, 0.166)

    for j in range(3):
        for i in range(4):
            f.round(
                "Porcelain",
                -0.847 + j * 0.32,
                1.246 + 0.031 * i,
                -0.397,
                0.132,
                0.037,
                bevel=0.0036,
            )
    for i in range(6):
        f.place(
            "Price" + str(i),
            [-1.341, -1.09, -0.373, -0.179, -0.066, 0.962][i],
            1.228,
            -0.133,
            0.09 * cos(i),
        )
    f.sign("MenuGrill", 0.727, 1.393, -0.165, 0.266, 0.349, "Elm", 0.026, 0.009, True)
    f.box("Elm", 0, 1.238, -2.449, w, 2.483, 0.166)
    f.box("Porcelain", -0.741, 1.568, -2.351, 1.55, 1.82, 0.036)
    for j in (0, 1):
        f.sign(
            ("MenuGrill", "TableGrill")[j],
            -1.161 + 0.675 * j,
            1.696,
            -2.247,
            0.573,
            0.782,
            "Elm",
            0.105,
            0.018,
            True,
        )
        u = 0.362 + 0.612 * j
        f.box("Kitchen", u, 1.544, -2.327, 0.605, 1.651, 0.064)
        f.box("CasePane", u, 1.533, -2.251, 0.614, 1.604, 0.015)
        for i in (-1, 1):
            f.box("Elm", u + i * 0.293, 1.581, -2.198, 0.047, 1.606, 0.043)
            f.box("Elm", u + 0.123 * i, 1.581, -2.212, 0.021, 1.6, 0.03)
            f.box("Elm", u, 1.59 + 0.793 * i, -2.212, 0.59, 0.05, 0.054)
        for i in range(6):
            f.box("Elm", u, 0.961 + 0.23 * i, -2.20, 0.608, 0.027, 0.032)
        f.box("Polish", u + 0.24, 1.58, -2.175, 0.015, 0.156, 0.018)
        for k in range(5):
            f.box("Satin", u, 1.1 + 0.211 * k, -2.29, 0.587, 0.028, 0.049)
    # 杉の薄板を重ねた吊り灯。上の二本だけで木の看板を支える。
    for k in [-1.31, -0.376, 0.715]:
        p = f.local(k, 0, -0.303)
        cone("Bronze", p(0, 2.411, 0), p(0, 2.492, 0), 0.017, 0.057)
        if k > -1:
            p.round("Bronze", 0, 2.331, 0, 0.006, 0.177)
        if k < -1:
            p.tube("Bronze", (0, 2.418, 0), (0, 2.418, -0.569), 0.0067)
            p.round("Bronze", 0, 2.333, -0.569, 0.013, 0.033)
        p.box("Brite", 0, 1.887, -0.569, 0.153, 0.258, 0.148)
        p.round("Ink", 0, 2.239, -0.569, 0.005, 0.499)
        for i in range(15):
            p.box("Honey", 0, 1.756 + 0.018 * i, -0.566, 0.171, 0.011, 0.162, 0.003)
        for a in (-1, 1):
            p.box("Gold", a * 0.077, 1.883, -0.499, 0.009, 0.265, 0.013)
    f.sign("GrillName", 0.136, 2.139, -0.24, 1.293, 0.352, "Elm", 0.092, 0.022)
    for j in [0, 1]:
        f.box("Steel", -0.526 + j * 0.771, 1.13, -1.708, 0.656, 0.187, 0.479)
        f.box("Ink", -0.526 + j * 0.771, 1.234, -1.709, 0.637, 0.037, 0.435)
        for k in range(14):
            f.box(
                "Satin",
                -0.817 + 0.0441 * k + j * 0.771,
                1.257,
                -1.709,
                0.009,
                0.018,
                0.415,
            )
        for k in range(3):
            f.round(
                "Bronze", -0.714 + k * 0.162 + j * 0.771, 1.134, -1.449, 0.035, 0.049, Z
            )


def shared():
    downlight()
    m.part = "Canopy"
    f = Front(14.373, 6, 5.49, -Z)
    f.box("Ivory", 0, 2.52, -0.65, 6.659, 0.092, 1.345, 0.005)
    for u in [-1.724, 1.56]:
        f.box("Porcelain", u, 2.491, -2.351, 3.24, 0.069, 2.828)
        for j in range(3):
            for i in range(6):
                f.place("PotLight", u + (i - 2.5) * 0.549, 2.463, -1.376 - 0.914 * j)
        for c in (-1, 1):
            f.box("Satin", u + 0.75 * c, 2.451, -1.02, 1.26, 0.02, 0.071)
            f.box("Angle", u + 0.75 * c, 2.441, -1.015, 1.196, 0.014, 0.039)
        f.round("Enamel", u + 0.138, 2.437, -1.292, 0.081, 0.025)
        f.round("Satin", u + 0.138, 2.427, -1.292, 0.049, 0.015)
        f.box("Satin", u - 0.54, 2.462, -0.684, 0.474, 0.037, 0.474)
        f.box("Ivory", u - 0.54, 2.439, -0.684, 0.452, 0.014, 0.452)
    for k in range(18):
        f.place("PotLight", (k - 8.5) * 0.373, 2.476, -0.352)
    f.box("Satin", 0, 2.564, -0.001, 6.66, 0.055, 0.062)
    f.box("Steady", 0, 2.597, -0.024, 6.64, 0.017, 0.043)
    f.box("Elm", 0, 3.187, -0.241, 6.68, 0.104, 0.446)
    f.box("Brite", 0, 3.129, -0.012, 6.621, 0.03, 0.041)
    f.box("Kitchen", -1.748, 2.839, -0.372, 3.18, 0.568, 0.091)
    f.box("Window", -1.748, 2.839, -0.327, 3.165, 0.568, 0.026)
    for j in range(4):
        f.box("Aluminium", -3.298 + j * 1.052, 2.831, -0.183, 0.034, 0.558, 0.332)
    f.box("Porcelain", 1.586, 2.864, -0.073, 3.446, 0.633, 0.106)
    for j in range(7):
        u = 0.11 + j * 0.461
        f.beam(
            "Ivory",
            (u - 0.113, 2.567, -0.013),
            (u + 0.017, 3.133, -0.013),
            0.014,
            0.013,
        )
        f.beam(
            "Ivory", (u - 0.24, 2.701, -0.012), (u + 0.22, 3.044, -0.012), 0.014, 0.012
        )
    raised(f, "Crimson", 1.221, 2.949, -0.02, "おこわ", 0.204, 0.038, 8)
    raised(f, "Crimson", 1.551, 2.735, -0.02, "米 八", 0.289, 0.044, 8)
    for x, z, a, b in [(14.715, 5.50, 0.21, 0.24), (17.645, 5.60, 0.15, 0.18)]:
        post = Front(x, 6, z, -Z)
        post.box("Elm", 0, 1.244, 0, a, 2.483, b, 0.004)
        post.box("Ivory", 0, 1.234, 0.5 * b, a - 0.034, 2.446, 0.014)
        post.box("Satin", 0, 0.076, 0, a + 0.03, 0.151, b + 0.03)
        post.box("Angle", 0, 2.449, 0, a + 0.013, 0.067, b + 0.011)
        for k in [-1, 1]:
            post.box("Polish", k * (a / 2 - 0.011), 1.285, b * 0.5, 0.021, 2.316, 0.024)
            post.screw(k * 0.043, 0.115, b * 0.5 + 0.017)
    for x in [11.093, 14.57]:
        q = Front(x, 6, 6.806, -Z)
        q.box("Edge", 0, 0.509, -1.862, 0.074, 1.023, 3.817)
        q.box("Elm", 0, 1.027, -1.862, 0.098, 0.042, 3.82)
        q.box("CasePane", 0, 1.396, -1.862, 0.013, 0.711, 3.749)
        for k in range(4):
            q.box("Aluminium", 0, 1.411, -1.259 * k, 0.035, 0.752, 0.033)
        q.box("Satin", 0, 1.773, -1.862, 0.039, 0.024, 3.78)
        q.box("Cedar", 0, 1.24, 0.031, 0.083, 2.483, 0.073)


def serving_floor():
    # 客が立つ部分だけ通路の茶色い石から白い目地に切り替わる。
    m.part = "Tiles"
    nx, nz = 22, 8
    a, b = 6.628 / nx, 2.416 / nz
    f = Front(14.375, 6, 6.128)
    f.box("Grout", 0, -0.006, 0, 6.627, 0.027, 2.415, 0.003)
    for i in range(nx):
        for j in range(nz):
            f.box(
                "Biscuit",
                (i + 0.5 - 0.5 * nx) * a,
                0.001,
                (j + 0.5 - 0.5 * nz) * b,
                a - 0.0034,
                0.019,
                b - 0.0034,
                0.0019,
                tint=0.956 + 0.041 * cos(i * 7.34 + j * 4.69),
            )
    f.box("Polish", 0, 0.004, -1.201, 6.63, 0.016, 0.014, 0.0021)
