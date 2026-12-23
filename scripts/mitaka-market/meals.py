"""串、折箱、持ち帰り用の容器。卓上の品をケースにも並べる。"""

from math import cos, pi, sin

import numpy as np
from display import Front, oval, rings, rotate
from workshop import X, Z, m


def mould(mat, levels, width, depth, r):
    # 四隅の逃げをそろえた絞り型。ふたは折り返しから裏側へ戻る。
    angles = (np.arange(4)[:, None] + np.linspace(0, 1, 12)) * pi / 2
    corners = np.repeat([[1, 1], [-1, 1], [-1, -1], [1, -1]], 12, axis=0)
    center = corners * np.array([width / 2 - r, depth / 2 - r])
    normals = np.stack([np.cos(angles.ravel()), np.sin(angles.ravel())], axis=1)
    rows = []
    for h, d in levels:
        x, z = (center + normals * (r + d)).T
        row = np.column_stack((x, np.full_like(x, h), -z))
        rows.append(np.vstack((row, row[0])))
    rings(
        mat,
        np.array(rows),
        r * (1 - cos(pi / 44)) + 0.000054,
        closed=levels[0] == levels[-1],
    )


def trays():
    m.part = "Wrap"
    f = Front()
    mould(
        "TinBlack",
        [
            (0, -0.011),
            (0.001, -0.009),
            (0.003, -0.007),
            (0.019, 0),
            (0.021, 0.002),
            (0.022, 0.003),
            (0.024, 0.003),
            (0.025, 0.002),
            (0.025, -0.001),
            (0.024, -0.002),
            (0.017, -0.004),
            (0.005, -0.01),
        ],
        0.232,
        0.169,
        0.017,
    )
    mould(
        "Pet",
        [
            (0.0238, 0.004),
            (0.0242, 0.005),
            (0.0258, 0.005),
            (0.027, 0.004),
            (0.028, 0.0002),
            (0.029, -0.002),
            (0.059, -0.009),
            (0.061, -0.010),
            (0.062, -0.011),
            (0.062, -0.014),
            (0.061, -0.015),
            (0.06, -0.015),
            (0.059, -0.014),
            (0.057, -0.0125),
            (0.03, -0.006),
            (0.027, -0.005),
            (0.024, -0.003),
            (0.0238, 0.004),
        ],
        0.232,
        0.169,
        0.019,
    )
    f.box("Pet", 0, 0.0607, 0, 0.207, 0.144e-1 / 4, 0.144, 0.0015)
    # 端の押し出しと中央の平らな部分で反射を切る。
    for s in (-1, 1):
        for i in range(25):
            x = 0.00755 * (i - 12)
            f.beam(
                "PetRib",
                (x, 0.028, 0.082 * s),
                (x, 0.058, 0.075 * s),
                0.0036,
                0.0036,
                0.00145,
            )
        for i in range(17):
            z = 0.00735 * (i - 8)
            f.beam(
                "PetRib",
                (0.114 * s, 0.028, z),
                (0.107 * s, 0.058, z),
                0.0038,
                0.0035,
                0.0015,
                X,
            )
        for i in range(3):
            f.box(
                "PetRib",
                0,
                0.0622,
                (0.068 - i * 0.0036) * s,
                0.197,
                0.0032,
                0.0033,
                0.0014,
            )
    for j in (-1, 1):
        f.box("PetRib", 0.106 * j, 0.025, 0.074, 0.029, 0.004, 0.027, 0.0017)
    # ふたの上に、単価・原材料・日付のシールをまたがせる。
    for variation in range(4):
        m.part = f"Offer{variation}"
        p = f.local(0.038 - 0.018 * variation, 0, 0)
        g = p.local(0, 0.0645, 0.014, 0, -pi / 2)
        g.mark("Ingredients" + str(variation), 0, 0, 0, 0.066, 0.116, 0.003)
        p.local(0, 0.044, 0.08, 0, -0.24).mark(
            "Expiry" + str(variation), 0, 0, 0.001, 0.066, 0.041, 0.003
        )
        f.local(-0.078 + 0.012 * cos(variation), 0.0647, 0.031, 0.23, -pi / 2).mark(
            "Daily", 0, 0, 0, 0.037, 0.048, 0.003
        )
    for i, mat in enumerate(("PetPaper", "TinBlack")):
        m.part = f"Insert{i}"
        f.box(mat, 0, 0.0042, 0, 0.215, 0.0084, 0.152, 0.003)
        for n in range(16):
            f.box(mat, 0.0128 * (n - 7.5), 0.008, 0, 0.005, 0.004, 0.142, 0.0018)
    m.part = "BambooTray"
    f.box("China", 0, 0.004, 0, 0.268, 0.008, 0.196, 0.0036)
    for k in [-1, 1]:
        f.box("China", 0, 0.012, k * 0.098, 0.281, 0.024, 0.011, 0.0045)
        f.box("China", k * 0.136, 0.012, 0, 0.011, 0.024, 0.196, 0.0045)
    f.box("Shiso", 0, 0.009, 0, 0.227, 0.005, 0.176)
    for j in range(6):
        f.box("Sage", 0, 0.012, 0.024 * j - 0.065, 0.215, 0.003, 0.0035, 0.0014)


def cook():
    f = Front()
    rng = np.random.default_rng(734)
    for i, mat in enumerate(["Teriyaki", "Soy", "Crumb", "Crumb", "Mince", "Leek"]):
        m.part = "Yakitori" + str(i)
        f.round("Bamboo", 0, 0.018, 0, 0.0024, 0.155, Z)
        f.box("Bamboo", 0, 0.018, -0.059, 0.009, 0.0038, 0.034, 0.00155)
        for j in range(4):
            at = np.array([0.0021 * sin(i * 7 + j), 0.018, 0.060 - j * 0.029])
            raw = "Leek" if i == 5 and j % 2 else "Teriyaki" if i == 5 else mat
            oval(
                raw,
                at,
                [0.0177, 0.0167, 0.0169],
                0.153 if i in (2, 3) else 0.103,
                3.671 * i + j,
                rotate(0.191 * j, 0.22 * j, 0.35 * i),
                0.94 if i != 1 else 0.74,
            )
            if raw != "Leek":
                for k in range(4):
                    angle = (k - 1.35) * 0.64 + rng.uniform(-0.21, 0.16)
                    t = at + np.array(
                        [
                            0.015 * sin(angle),
                            0.0145 * cos(angle),
                            rng.uniform(-0.006, 0.006),
                        ]
                    )
                    crumb = i in (2, 3)
                    oval(
                        "Crumb" if crumb else "Sear",
                        t,
                        [0.0039, 0.0034 if crumb else 0.00183, 0.0052],
                        0.138 if crumb else 0.037,
                        k + i / 3,
                        rotate(0.071 * i, 0.135, -angle),
                    )
    for i in range(3):
        m.part = "Fritter" + str(i)
        rnd = np.random.default_rng(114 + i)
        oval(
            "Crumb",
            np.zeros(3),
            [0.0275, 0.0205, 0.0254],
            0.176,
            1.1 + i,
            rotate(0.638 * i),
            0.91,
        )
        for j in range(19):
            a = j * 2.401
            b = np.arcsin((j + 0.35) / 20.0)
            p = np.array(
                [0.0249 * cos(a) * cos(b), 0.019 * sin(b), 0.023 * sin(a) * cos(b)]
            )
            oval(
                "Crumb" if j % 5 else "Crisp",
                p,
                rnd.uniform(0.003, 0.008, 3),
                0.18,
                1 + j * 0.91,
                rotate(a, b, 0.23 * j),
                0.94,
            )
    # 米粒を少しずつずらし、豆、栗、青菜を盛る。
    for i in [0, 1]:
        m.part = f"Okowa{i}"
        mat = "Chestnut" if i == 0 else "Bean"
        f.box("Rice", 0, 0.009, 0, 0.081, 0.018, 0.108, 0.0045)
        for h in range(12):
            for j in range(8):
                p = np.array(
                    [
                        0.0098 * (j - 3.5),
                        0.0195 + 0.0017 * cos(j * 3 + h),
                        0.0089 * (h - 5.5),
                    ]
                ) + rng.uniform(-0.0015, 0.0015, 3)
                oval(
                    "Rice" if (h * 3 + j * 7 + i) % 13 else "Bean",
                    p,
                    [0.0049, 0.0031, 0.0055],
                    0.039,
                    j / 2,
                    rotate(rng.uniform(-0.75, 0.8)),
                )
        for j in range(6):
            angle = j * 2.443
            p = np.array([cos(angle) * 0.024, 0.023, sin(angle) * 0.031])
            oval(
                "Sage" if j % 3 == 1 else mat,
                p,
                [0.011, 0.006, 0.009],
                0.071,
                j,
                rotate(angle),
            )
    for i, (side, bottom) in enumerate(
        [("Bamboo", "TrayGold"), ("Lacquer", "RicePaper"), ("Cedar", "Lacquer")]
    ):
        m.part = f"CookBox{i}"
        f.box(bottom, 0, 0.005, 0, 0.185, 0.01, 0.133, 0.004)
        for hand in (-1, 1):
            f.box(side, hand * 0.093, 0.025, 0, 0.008, 0.05, 0.136)
            f.box(side, 0, 0.025, 0.068 * hand, 0.194, 0.05, 0.007)
            f.box("TrayGold", 0, 0.048, 0.068 * hand, 0.194, 0.004, 0.008, 0.0017)
            if i == 1:
                for h in range(4):
                    f.box(
                        "Edge",
                        0,
                        0.01 + 0.007 * h,
                        0.0718 * hand,
                        0.191,
                        0.003,
                        0.003,
                        0.0014,
                    )
        f.box("Bamboo", 0, 0.022, 0, 0.005, 0.04, 0.131)
        f.box("Pet", 0, 0.0526, 0, 0.194, 0.005, 0.143, 0.002)
        f.local(-0.029, 0.0564, 0, 0, -pi / 2).mark(
            "Wrapper" + str(i), 0, 0, 0, 0.048, 0.14, 0.003
        )
        f.mark("BoxSeal", -0.029, 0.03, 0.073, 0.048, 0.047, 0.003)
        f.local(0.058, 0.0565, 0.039, 0, -pi / 2).mark(
            "Daily", 0, 0, 0, 0.05, 0.041, 0.003
        )


def label_stock():
    f = Front()
    for j in range(16):
        m.part = f"Price{j}"
        f.box("Casing", 0, 0.005, 0, 0.073, 0.01, 0.044)
        upright = f.local(0, 0.059, 0.002, 0, -0.19)
        upright.box("Satin" if j >= 8 else "Ink", 0, 0, 0, 0.074, 0.121, 0.011)
        upright.mark(
            "Tickets",
            0,
            0,
            0.006,
            0.06,
            0.103,
            area=((j % 4) / 4, (j // 4) / 4, (j % 4 + 1) / 4, (j // 4 + 1) / 4),
        )
        upright.box("Pet", 0, 0, 0.009, 0.069, 0.112, 0.0033, 0.0015)


def pack(at, flavour=0, light=False):
    at.place("Wrap", 0, 0, 0)
    at.place("Offer" + str((0, 1, 2, 2, 1, 3)[flavour]), 0, 0, 0)
    at.place("Insert" + str(int(not light)), 0, 0, 0)
    if flavour not in (2, 3):
        for i in range(5):
            at.place(
                "Yakitori" + str((flavour + int(i > 3 and flavour == 0)) % 6),
                (i - 2) * 0.039,
                0.01,
                0.001,
                0.012 * cos(i),
                tint=(0.9 + 0.07 * cos(i), 0.94, 0.93),
            )
    else:
        for i in range(4):
            for j in range(2):
                at.place(
                    "Fritter" + str((i + j) % 3),
                    0.049 * (i - 1.5),
                    0.030,
                    (j - 0.5) * 0.061,
                    0.53 * (i + 2 * j),
                    tint=(0.942, 0.89 + 0.093 * sin(i), 0.83 + 0.14 * sin(j)),
                )


def rice(at, k):
    at.place("CookBox" + str(k % 3), 0, 0, 0)
    for side in [-1, 1]:
        if (k + side) % 3:
            at.place("Okowa" + str((k + int(side > 0)) % 2), side * 0.046, 0.011, 0)
        else:
            for j in (-1, 1):
                at.place(
                    "Fritter" + str((k + j) % 3),
                    side * 0.046,
                    0.031,
                    j * 0.029,
                    0.19 * j,
                    scale=(0.92, 0.83, 0.93),
                )


def arrange():
    trays()
    cook()
    label_stock()
