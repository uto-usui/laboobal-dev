"""サラダ、温菜と冷蔵パック。葉、切った野菜、具材をそれぞれ立体で盛る。"""

from math import cos, pi, sin
from random import Random

import numpy as np
from display import Front, cloth, oval, rings, rotate, turned
from kitchen import TILE_TOP
from meals import mould
from workshop import X, Y, Z, m, unit

rng = Random(1415)
rand = rng.uniform


def gauged(mat, shape, n, k):
    # 折れや反りの大きい葉は、高さ方向と輪郭の両方を細かくした見本でも比較する。
    while True:
        fine = shape(
            *np.meshgrid(np.linspace(0, 1, n * 2 + 1), np.linspace(0, 1, k * 2 + 1))
        )
        p = fine[::2, ::2]
        err = max(
            np.linalg.norm(mid - (a + b) * 0.5, axis=-1).max()
            for mid, a, b in (
                (fine[::2, 1::2], p[:, :-1], p[:, 1:]),
                (fine[1::2, ::2], p[:-1], p[1:]),
                (fine[1::2, 1::2], p[:-1, 1:], p[1:, :-1]),
            )
        )
        if err < 0.000186:
            break
        n += 4
        k += 5
        assert n <= 168, mat
    p[:, -1] = p[:, 0]
    rings(mat, p, err + 0.000003)


def leaves():
    for j, leaf in enumerate(["Frisee", "Purple", "Romaine"]):
        m.part = "Greens" + str(j)
        length = [0.047, 0.038, 0.052][j]
        width = [0.017, 0.022, 0.013][j]

        def shape(u, t, j=j, length=length, width=width):
            rim = np.sin(pi * t)
            c = np.cos(u * 2 * pi)
            q = (0.17 + 0.84 * rim) * width
            x = q * c * (1 + 0.079 * np.sin(8 * pi * t + 2 * j + c) * rim)
            y = length * t
            z = -0.00165 * np.sin(u * 2 * pi) + 0.011 * t * t - 0.003 * rim
            z += rim * (
                0.0051 * c * c
                + 0.00277 * c * np.sin(t * 21 + j)
                + 0.0014 * np.cos(c * 5 + t * 9)
            )
            return np.stack((x, y, z), axis=2)

        gauged(leaf, shape, 48, 57)
        # 葉脈の根元だけ少し厚く、先は葉と一緒に反る。
        pts = [
            np.array(
                [
                    0,
                    t * length,
                    0.011 * t * t
                    - 0.003 * sin(pi * t)
                    + 0.0014 * cos(9 * t) * sin(pi * t),
                ]
            )
            for t in np.linspace(0.01, 0.83, 7)
        ]
        m.cable("Vein", pts, 0.0015, 16)


def macaroni():
    m.part = "Penne"
    # 曲がったマカロニに穴を通し、端のリムから内側の壁へ戻す。
    t = np.linspace(-1.036, 1.036, 28)
    end = 0.00112 / 0.016
    profile = [
        (-1.036 - end, 0.00431),
        (-1.036 - end * 0.8, 0.00513),
        (-1.036, 0.00549),
    ]
    profile += [(a, 0.00549) for a in t[1:]]
    profile += [
        (1.036 + end * 0.8, 0.00513),
        (1.036 + end, 0.00431),
        (1.036 + end * 0.8, 0.00351),
        (1.036, 0.00313),
    ]
    profile += [(a, 0.00313) for a in t[-2::-1]]
    profile += [(-1.036 - end * 0.8, 0.00351), profile[0]]
    a, r = np.array(profile).T
    axis = np.sin(a[:, None]) * X - np.cos(a[:, None]) * Z
    t = np.cos(a[:, None]) * X + np.sin(a[:, None]) * Z
    b = np.linspace(0, pi * 2, 29)[None, :]
    path = axis * 0.016 + 0.011 * Z
    p = path[:, None, :] + r[:, None, None] * (
        Y * np.cos(b)[..., None] + np.cross(t, Y)[:, None, :] * np.sin(b)[..., None]
    )
    rings("Pasta", p, 0.000162, closed=True)


def shrimp():
    m.part = "Prawn"

    def shape(u, t):
        a = -1.61 + 3.61 * t
        radius = 0.019
        radial = np.stack((np.sin(a), np.zeros_like(a), -np.cos(a)), axis=-1)
        tangent = np.stack((np.cos(a), np.zeros_like(a), np.sin(a)), axis=-1)
        side = np.cross(tangent, Y)
        center = radial * radius + Z * 0.011
        r = (
            0.0104
            * (0.34 + 1.29 * np.sin((0.389 + 0.611 * t) * pi))
            * (1 + 0.094 * np.cos(9.25 * pi * t))
        )
        r *= 0.43 + 0.57 * np.tanh(11.0 * t)
        return center + r[..., None] * (
            np.cos(2 * pi * u)[..., None] * Y + np.sin(2 * pi * u)[..., None] * side
        )

    gauged("PrawnMeat", shape, 28, 65)
    for j in range(5):
        t = 0.153 + j * 0.158
        a = -1.61 + 3.61 * t
        pos = 0.019 * (sin(a) * X - cos(a) * Z) + Z * 0.011
        r = 0.0104 * (0.34 + 1.29 * sin((0.389 + 0.611 * t) * pi))
        oval("Coral", pos, [0.0032, r * 1.018, r * 1.062], 0.03, j, rotate(-a))


def shreds():
    # 大きな葉とは別に、断面が巻いた細切りの葉と紫キャベツを用意する。
    for k, mat in enumerate(["Frisee", "Romaine", "Purple", "Carrot"]):
        m.part = "Shred" + str(k)
        t = np.linspace(-1, 1, 19)
        a = t * 1.139 + 0.37 * k
        p = np.stack(
            [
                0.016 * np.sin(a),
                0.0034 * np.sin(t * 2.08 + k),
                0.0145 * np.cos(a) - 0.011,
            ],
            axis=-1,
        )
        axis = unit(np.gradient(p, axis=0))
        normal = np.stack(
            [0.42 * np.sin(a), np.ones_like(a), 0.43 * np.cos(a)], axis=-1
        )
        m.sweep(
            mat,
            p,
            axis,
            unit(np.cross(axis, normal)),
            m.rect(0.0089, 0.0033, 0.0015),
            0.0012,
            path_error=0.000048,
        )


def elements():
    f = Front()
    leaves()
    shreds()
    shrimp()
    macaroni()
    m.part = "TomatoHalf"
    t = np.linspace(-pi / 2 + 0.077, 0.0, 16)
    turned("Tomato", [(0.0154 * sin(a), 0.017 * cos(a)) for a in t], sides=38)
    f.round("Flesh", 0, 0.0003, 0, 0.015, 0.003, n=34)
    for j in range(4):
        a = 0.5 * pi * j
        oval(
            "Juice",
            np.array([0.0084 * cos(a), 0.00132, 0.0084 * sin(a)]),
            [0.00441, 0.00147, 0.0053],
            0.021,
            j,
            rotate(-a),
        )
        for i in [-1, 1]:
            oval(
                "Seed",
                0.0083 * (cos(a + i * 0.232) * X + sin(a + i * 0.232) * Z) + 0.0028 * Y,
                [0.00152, 0.00094, 0.00212],
                basis=rotate(0.251 + j * 1.324),
            )
    m.part = "TomatoWhole"
    oval("Tomato", np.zeros(3), [0.015, 0.014, 0.0147], 0.037, 1.34)
    for j in range(5):
        a = j * 2 * pi / 5
        oval(
            "Herb",
            np.array([0.004 * cos(a), 0.013, 0.004 * sin(a)]),
            [0.0061, 0.00151, 0.0026],
            basis=rotate(-a),
        )
    m.part = "Cucumber"
    f.round("Herb", 0, 0, 0, 0.018, 0.008, n=36)
    f.round("Cucumber", 0, 0.0005, 0, 0.016, 0.009, n=36)
    for j in range(6):
        a = j * pi / 3
        oval(
            "Seed",
            np.array([0.0069 * cos(a), 0.0047, 0.0069 * sin(a)]),
            [0.0041, 0.00144, 0.00225],
            basis=rotate(-a),
        )
    m.part = "Egg"
    t = np.linspace(-pi / 2 + 0.044, 0, 18)
    turned("Albumen", [(0.019 * sin(a), 0.0217 * cos(a)) for a in t], sides=44)
    oval("Yolk", np.array([0.0, 0.0007, 0.0]), [0.0146, 0.0037, 0.0143], 0.109, 1.46)
    m.part = "Pumpkin"
    f.box("Skin", 0, -0.008, 0.001, 0.029, 0.006, 0.02, 0.0028)
    f.box("Squash", 0, 0.002, 0, 0.032, 0.017, 0.021, 0.0039)
    m.part = "Pepper"
    p = np.linspace(-1.77, 1.268, 33)
    q = np.stack(
        (0.026 * np.sin(p), 0.002 * np.cos(p * 2.31), -0.027 * np.cos(p)), axis=1
    )
    tangent = unit(np.gradient(q, axis=0))
    m.sweep(
        "Pepper",
        q,
        tangent,
        unit(Y - tangent * tangent[:, 1:2]),
        m.rect(0.012, 0.005, 0.002),
        0.0015,
        path_error=0.000039,
    )
    m.part = "Croquette"
    oval("Crumb", np.zeros(3), [0.041, 0.02, 0.028], 0.047, 2.43, power=0.885)
    for j in range(25):
        a = j * 2.441
        z = 0.024 * cos(a)
        x = 0.036 * sin(a)
        r = 0.85 + 0.172 * sin(22 * j)
        y = 0.02 * np.sqrt(max(0.005, 1 - (x * r / 0.041) ** 2 - (z * r / 0.028) ** 2))
        oval(
            "Flakes",
            np.array([x * r, y, z * r]),
            [0.0037, 0.0028, 0.0021],
            0.117,
            j,
            rotate(0.76 * j),
        )
    m.part = "Chicken"
    oval("Glaze", np.zeros(3), [0.027, 0.018, 0.021], 0.143, 1.73, power=0.83)
    for j in range(8):
        a = 2.371 * j
        oval(
            "Sear",
            0.018 * sin(a) * X + 0.012 * Y + 0.013 * cos(a) * Z,
            [0.006, 0.004, 0.009],
            0.084,
            j,
            rotate(0.4 * j),
        )
    for j in range(11):
        a = j * 2.2951
        oval(
            "Sesame",
            np.array([0.013 * cos(a), 0.016, 0.011 * sin(a)]),
            [0.00243, 0.00128, 0.00155],
            basis=rotate(a),
        )
    m.part = "Olive"
    oval("Olive", np.zeros(3), [0.009, 0.008, 0.01], 0.072)
    m.part = "Carrot"
    f.beam("Carrot", (-0.019, 0, 0), (0.019, 0.002, 0.003), 0.004, 0.004, 0.0018)
    m.part = "Mozzarella"
    oval("Albumen", np.zeros(3), [0.0136, 0.0117, 0.0136], 0.091, 1.96)
    m.part = "Potatoes"
    oval("Potato", np.zeros(3), [0.022, 0.016, 0.018], 0.093, 2.38, power=0.713)


def platters():
    f = Front()
    for key, mat in (("Tray", "China"), ("Bento", "TrayBlack")):
        m.part = key
        size, depth = (0.311, 0.25) if key == "Tray" else (0.19, 0.135)
        mould(
            mat,
            [
                (0.0, -0.014),
                (0.001, -0.012),
                (0.003, -0.01),
                (0.032, 0),
                (0.034, 0.001),
                (0.037, 0.003),
                (0.039, 0.003),
                (0.04, 0.002),
                (0.04, 0),
                (0.039, -0.002),
                (0.037, -0.003),
                (0.033, -0.004),
                (0.009, -0.012),
                (0.006, -0.015),
            ],
            size,
            depth,
            0.022,
        )
        for i in range(16):
            f.box(
                mat,
                0,
                0.006,
                (i - 7.5) * (depth - 0.034) / 16,
                size - 0.038,
                0.007,
                0.005,
                0.0014,
            )
    m.part = "Lid"
    mould(
        "SaladPET",
        [
            (0.033, 0.005),
            (0.034, 0.006),
            (0.036, 0.0065),
            (0.039, 0.004),
            (0.041, 0.0),
            (0.063, -0.007),
            (0.065, -0.01),
            (0.066, -0.012),
            (0.065, -0.013),
            (0.062, -0.013),
            (0.061, -0.01),
            (0.041, -0.004),
            (0.037, -0.002),
            (0.033, 0.005),
        ],
        0.19,
        0.135,
        0.017,
    )
    f.box("SaladPET", 0, 0.064, 0, 0.17, 0.0038, 0.113, 0.0015)
    for s in [-1, 1]:
        for i in range(24):
            x = (i - 11.5) * 0.0068
            f.beam(
                "Lip",
                (x, 0.038, s * 0.069),
                (x, 0.063, s * 0.059),
                0.0036,
                0.0033,
                0.0014,
            )
    f.local(0.037, 0.067, 0, tilt=-pi / 2).mark(
        "PaperBand", 0, 0, 0, 0.049, 0.113, 0.003
    )
    f.mark("Pack", 0.037, 0.049, 0.064, 0.049, 0.032, 0.003)
    for j in range(10):
        m.part = f"Ticket{j}"
        f.box("Polish", 0, 0.005, 0, 0.129, 0.009, 0.051)
        g = f.local(0, 0.045, 0, tilt=-0.312)
        g.box("Ink", 0, 0, 0, 0.128, 0.086, 0.012)
        g.mark(
            "PriceList",
            0,
            0,
            0.007,
            0.123,
            0.079,
            0.004,
            area=((j % 5) / 5, (j // 5) / 2, (j % 5 + 1) / 5, (j // 5 + 1) / 2),
        )
        g.box("CardFilm", 0, 0, 0.011, 0.125, 0.081, 0.003, 0.0014)


def stock():
    elements()
    platters()
    f = Front()
    # 葉や球根の下に残る刻み野菜の層。ケースの途中で料理ごと皿が変わる。
    for i, mat in enumerate(["Mesclun", "Rice", "Potato", "Chicory"]):
        m.part = "Bed" + str(i)
        for j in range(15):
            x = (j % 5 - 2) * 0.052
            z = (j // 5 - 1) * 0.065
            oval(
                mat,
                np.array([x, 0.019 + 0.002 * cos(j * 16), z]),
                [0.037, 0.016, 0.042],
                0.041,
                0.943 * j + 0.512 * i,
                rotate(0.12 * cos(j)),
            )
    m.part = "Utensil"
    for side in [-1, 1]:
        f.beam(
            "Stainless",
            (0, 0, -0.079),
            (0.024 * side, 0.002, 0.074),
            0.012,
            0.005,
            0.0019,
            axis=X,
        )
        f.box("Brushed", side * 0.024, 0.004, 0.079, 0.024, 0.006, 0.037)
        for i in [-1, 0, 1]:
            f.tube(
                "Polish",
                (side * 0.024 + 0.007 * i, 0.003, 0.082),
                (side * 0.024 + 0.007 * i, 0.006, 0.108),
                0.0025,
            )
    f.round("Brushed", 0, 0, -0.079, 0.01, 0.013)
    f.round("Carbon", 0, 0.007, -0.079, 0.005, 0.004)


DISHES = [
    ["TomatoHalf", "Mozzarella", "TomatoWhole", "Greens0", "Olive"],
    ["Prawn", "Egg", "Greens2", "Cucumber", "Greens1"],
    ["Chicken", "Chicken", "Greens0", "Carrot", "Pepper"],
    ["Penne", "TomatoHalf", "Penne", "Penne", "Olive"],
    ["Croquette", "Greens2", "Greens0", "Croquette", "Pepper"],
    ["Pumpkin", "Potatoes", "Greens1", "Mozzarella", "Olive"],
    ["Egg", "TomatoHalf", "Cucumber", "Greens0", "Carrot"],
    ["Potatoes", "Prawn", "Greens2", "TomatoWhole", "Greens1"],
    ["Carrot", "Pepper", "Greens1", "Greens0", "Egg"],
    ["Chicken", "Pumpkin", "Penne", "Greens0", "TomatoHalf"],
]


def support(name, scale):
    # 2 mm ごとに器の中の最も高い点を残す。下地を通路から見た左右と奥行きで参照する。
    grid = np.full((212, 188), 0.009)
    for (part, _), pieces in m.arrays.items():
        if part != name:
            continue
        for points, *_ in pieces:
            coords = points * scale
            x, z = indices(coords)
            np.maximum.at(grid, (x, z), coords[:, 1])
    for i in (0, 1):
        grid = np.maximum.reduce([grid, np.roll(grid, 1, i), np.roll(grid, -1, i)])
    return grid


def indices(points):
    return np.rint(points[:, [0, 2]] / 0.002 + [106, 94]).astype(int).T


def garnish(f, samples, food, x, z, rotation, scale, colour, packed):
    body = samples[food]
    points = (body * scale) @ rotation.T + [x, 0, z]
    a, b = indices(points)
    y = (samples["fill"][a, b] - points[:, 1]).max() - 0.0028
    if packed:
        y = min(y, 0.057 - points[:, 1].max())
    m.place(food, f(x, y, z), f.basis @ rotation, [scale] * 3, colour)
    np.maximum.at(samples["high"], (a, b), points[:, 1] + y)


def fill(f, recipe, package, samples):
    bed = (0, 3, 1, 2, 0, 0, 3, 0, 0, 1)[recipe]
    f.place(
        "Bed" + str(bed), 0, 0, 0, scale=(0.586, 0.643, 0.477) if package else (1, 1, 1)
    )
    samples["fill"] = samples[(package, bed)].copy()
    samples["high"] = samples["fill"].copy()
    f.place("Bento" if package else "Tray", 0, 0, 0)
    if package:
        f.place("Lid", 0, 0, 0)
    radius = 0.609 if package else 1.0
    # 葉柄を切り口の間から少しだけのぞかせる。最上段の前縁を低くして札が隠れないようにする。
    count = 9 if package else 37
    for i in range(count):
        a = i * 2.412
        # 四隅まで行き渡るように、外側ほどトレーの輪郭に沿わせる。
        x = 0.114 * np.sign(cos(a)) * abs(cos(a)) ** 0.53
        z = 0.086 * np.sign(sin(a)) * abs(sin(a)) ** 0.53
        s = radius * rand(0.86, 1.05)
        key = "Shred" + str(
            rng.choice([0, 0, 1, 1, 2, 3] if recipe != 8 else [0, 2, 3, 3, 3])
        )
        garnish(
            f,
            samples,
            key,
            x * s,
            z * s,
            rotate(rand(-pi, pi), rand(-0.563, 0.695), rand(-0.825, 0.664)),
            s,
            (rand(0.78, 0.99), rand(0.829, 0.99), rand(0.72, 1)),
            package,
        )
    count = 7 if package else 26
    for i in range(count):
        a = 2.3999 * i + rand(-0.28, 0.28)
        r = (i / count) ** 0.48
        s = radius * rand(0.826, 1.044)
        x = 0.111 * r * cos(a) * radius
        z = 0.085 * r * sin(a) * radius
        key = "Greens" + str(rng.choice([0, 0, 1, 2, 2]))
        spin = rotate(rand(-pi, pi), rand(-1.27, 1.29), rand(-0.972, 0.914))
        garnish(
            f,
            samples,
            key,
            x,
            z,
            spin,
            s,
            (rand(0.64, 1.0), rand(0.74, 1.0), rand(0.68, 0.96)),
            package,
        )
    samples["fill"] = np.minimum(samples["high"], 0.024 if package else 0.048)
    count = 14 if package else (63 if recipe == 3 else 41)
    if recipe == 4:
        # 揚げ物は台の奥から一列ずつ売れていく。手前の札から品物を隠さない高さでそろえる。
        for i in range(4 if package else 8):
            x = (i % 2 - 0.5) * 0.068 if package else (i % 4 - 1.5) * 0.065
            z = (i // (2 if package else 4) - 0.5) * (0.039 if package else 0.082)
            garnish(
                f,
                samples,
                "Croquette",
                x,
                z,
                rotate(pi * 0.5 + rand(-0.133, 0.117), rand(-0.151, 0.164), 0.073),
                0.521 if package else rand(0.887, 1.023),
                (1.0, rand(0.851, 0.991), rand(0.739, 0.952)),
                package,
            )
        return
    for i in range(count):
        food = rng.choice(DISHES[recipe])
        a = i * 2.3993 + rand(-0.16, 0.18)
        r = (i / count) ** 0.474
        x = 0.118 * r * cos(a)
        z = 0.083 * r * sin(a)
        s = rand(0.812, 1.041) * radius
        tilt = rand(-0.52, 0.71)
        roll = rand(-0.45, 0.52)
        if food in ("Egg", "TomatoHalf", "Cucumber"):
            tilt = rand(0.263, 1.08)
        if food == "Egg" and not package:
            s *= 1.06
        if food.startswith("Greens"):
            tilt = rand(-1.24, 1.38)
        garnish(
            f,
            samples,
            food,
            x * radius,
            z * radius,
            rotate(rand(-pi, pi), tilt, roll),
            s,
            (rand(0.805, 0.999), rand(0.881, 0.999), rand(0.714, 0.988)),
            package,
        )


def display(parts):
    stock()
    samples = {}
    names = {name for recipe in DISHES for name in recipe}
    names.update(["Utensil", *(f"Shred{i}" for i in range(4))])
    for key in names:
        samples[key] = np.vstack(
            [
                p[0]
                for (part, _), pieces in m.arrays.items()
                if part == key
                for p in pieces
            ]
        )
    for i in range(4):
        for packed in [True, False]:
            samples[packed, i] = support(
                "Bed" + str(i), [0.586, 0.643, 0.477] if packed else [1, 1, 1]
            )
    trolleys(samples)
    for f, w, left, right, cold, index in parts:
        tiers = [0.582, 0.811, 1.048, 1.283, 1.479] if cold else [0.578, 0.824, 1.033]
        for j, h in enumerate(tiers):
            depth = 0.21 * (h - 0.53) if cold else 0.515 * (h - 0.53)
            v = depth + (0.185 if cold else 0.233)
            start = -w * 0.5 + (v + 0.16) * left + 0.032
            end = w * 0.5 - (v + 0.16) * right - 0.032
            n = int((end - start) / (0.217 if cold else 0.332))
            for i in range(n):
                u = start + (i + 0.5) * (end - start) / n
                recipe = (index * 7 + i + 3 * j) % 10
                if cold and (i + j + index) % 6 == 2:
                    continue
                if not cold and index == 3 and (j, i) in [(1, 2), (0, 4)]:
                    continue
                pos = f.local(u, h + 0.008, -v, rand(-0.028, 0.028))
                fill(pos, recipe, cold, samples)
                if cold and (i + j) % 4 == 0 and j < 4:
                    fill(pos.local(0, 0.067, 0, 0.037), recipe, True, samples)
                if not cold and (i + 2 * j + index) % 5 == 0:
                    samples["fill"] = samples["high"].copy()
                    garnish(
                        pos,
                        samples,
                        "Utensil",
                        0.087,
                        0.006,
                        rotate(-0.187, 0.14),
                        1,
                        (1, 1, 1),
                        False,
                    )
                if not cold and j == 0 and (i + index) % 3:
                    sub = f.local(u + 0.008, h + 0.008, -0.528, rand(-0.113, 0.117))
                    fill(sub, recipe, True, samples)
                f.place(
                    "Ticket" + str(recipe),
                    u + rand(-0.024, 0.023),
                    h + 0.008,
                    -v + (0.106 if cold else 0.154),
                    rand(-0.052, 0.042),
                    scale=(0.9, 0.93, 0.89) if cold else (1, 1, 1),
                )


def caster(p):
    # 車軸をタイヤの半径の高さに置き、下端に必ず頂点を取る。
    radius = 0.038
    rubber = m.arrays[(m.part, "Rubber")]
    start = len(rubber)
    p.round("Rubber", 0, radius, 0, radius, 0.031, X, n=48, bevel=0.003)
    bottom = min(points[:, 1].min() for points, *_ in rubber[start:])
    assert abs(bottom - p.origin[1]) < 1e-6
    p.round("Steel", 0, radius, 0, 0.021, 0.035, X, n=36)
    p.round("Brushed", 0, radius, 0, 0.008, 0.054, X, n=28)
    for side in [-1, 1]:
        p.box("Satin", side * 0.020, 0.054, 0, 0.005, 0.058, 0.027)
        p.round("Polish", side * 0.024, radius, 0, 0.011, 0.004, X, n=32)
    p.box("Satin", 0, 0.082, 0, 0.047, 0.009, 0.035)
    p.round("Steel", 0, 0.089, 0, 0.019, 0.009, n=40)


def trolleys(samples):
    m.part = "Cart"
    for i, (x, z, yaw) in enumerate([(7.575, 6.392, -0.031), (8.597, 6.416, 0.086)]):
        f = Front(x, 6 + TILE_TOP, z, -Z).local(0, 0, 0, yaw)
        for a in (-1, 1):
            u = 0.356 * a
            f.tube("Polish", (u, 0.154, -0.185), (u, 0.154, 0.185), 0.008)
            for b in (-1, 1):
                v = 0.173 * b
                caster(f.local(u, 0, v, 0.31 * a - 0.12 * b + 0.17 * i))
                f.round("Stainless", u, 0.421, v, 0.013, 0.668)
                f.screw(u, 0.149, v + 0.014 * b, b * Z)
        for b in (-1, 1):
            f.tube(
                "Satin", (-0.357, 0.221, 0.173 * b), (0.357, 0.221, 0.173 * b), 0.008
            )
        f.box("Maple", 0, 0.729, 0, 0.809, 0.031, 0.438)
        f.box("Linen", 0, 0.749, 0, 0.818, 0.019, 0.447)
        for b in (-1, 1):
            cloth(
                f.local(0, 0.759, 0.226 * b, 0 if b > 0 else pi),
                0,
                0,
                0,
                0.817,
                0.156,
                "Linen",
                False,
            )
            cloth(
                f.local(b * 0.411, 0.759, 0, pi * 0.5 * b),
                0,
                0,
                0,
                0.457,
                0.196,
                "Linen",
                False,
            )
        for k in range(3):
            u = 0.231 * (k - 1)
            for n in range(1 + (k * 7 + i) % 3):
                fill(
                    f.local(u, 0.759 + n * 0.067, -0.044, 0.077 * cos(k + i + n)),
                    (k + 7 * i) % 10,
                    True,
                    samples,
                )
            f.place(
                "Ticket" + str((k + 7 * i) % 10), u, 0.759, 0.137, 0.053 * sin(k * i)
            )
