"""にぎりの魚の反り、巻きずしの断面と、冷蔵ケースに並べる折り。"""

from math import cos, pi, sin
from random import Random

import numpy as np
from detail import plate
from display import Front, bead, oval, rings, turned
from form import deviation
from workshop import m


def topping(kind):
    # 切り身の長手に沿って断面を落とす。腹側は重みで端が垂れる。
    def shape(n):
        a, t = np.meshgrid(
            np.linspace(0, 2 * pi, 2 * n + 1), np.linspace(-1, 1, 2 * n + 1)
        )
        w = np.cos(a)
        z = (1.0 - 0.337 * t**4) * w * (0.163 + w * w) ** (-0.217) * 0.019
        across = np.sin(a)
        y = -0.0071 * across * (0.042 + across * across) ** (-0.179)
        y += (
            0.029
            - 0.0116 * t**4
            - 0.0021 * w * w
            + 0.00081 * np.sin(t * 9 + kind * 0.873)
        )
        x = 0.042 * t
        p = np.stack((x, y, z + 0.0026 * np.sin(t * 3.4 + kind)), axis=-1)
        p[:, -1] = p[:, 0]
        return p

    for sections in range(28, 99, 4):
        fine = shape(sections)
        err = deviation(fine)
        if err < 0.000099:
            break
    assert err < 0.000099
    rings(("SalmonSlice", "TunaSlice", "Prawn")[kind], fine[::2, ::2], err)


def fish(kind):
    m.part = ["Salmon", "Tuna", "Shrimp"][kind]
    rng = Random(1688 + kind)
    f = Front()
    oval("RiceGrains", f(0, 0.014, 0), (0.031, 0.015, 0.015), 0.108, 8, power=0.742)
    for i in range(22):
        a = 2 * pi * i / 22
        g = f.local(
            0.0293 * cos(a),
            0.012 + rng.uniform(-0.003, 0.003),
            0.014 * sin(a),
            yaw=-a,
            roll=rng.uniform(-0.58, 0.58),
        )
        oval("RiceGrains", g.origin, (0.002, 0.0023, 0.0031), 0.118, i, basis=g.basis)
    topping(kind)
    if kind == 0:
        for i in range(-2, 3):
            x = 0.0138 * i
            f.tube(
                "FishFat",
                (x - 0.006, 0.0351 - 0.0015 * abs(i), 0.0141),
                (x + 0.006, 0.0356 - 0.0013 * abs(i), -0.0138),
                0.00131,
                n=18,
                bevel=0.001,
            )
    if kind == 2:
        for i in range(-3, 4):
            h = f.local(i * 0.009, 0.032 - 0.00052 * i * i, 0, roll=-0.057 * i)
            oval(
                "PrawnBand", h.origin, (0.0038, 0.0055, 0.0188), 0.102, i, basis=h.basis
            )
        for k in (-1, 1):
            h = f.local(0.042, 0.021, 0.005 * k, yaw=-0.579 * k, roll=0.283)
            oval(
                "SalmonSlice", h.origin, (0.012, 0.003, 0.006), 0.115, k, basis=h.basis
            )


def maki():
    m.part = "CucumberRoll"
    f = Front()
    f.round("Laver", 0, 0.019, 0, 0.019, 0.037, n=42, bevel=0.0019)
    f.round("RiceGrains", 0, 0.037, 0, 0.017, 0.005, n=42)
    f.round("TunaSlice", 0, 0.039, 0, 0.008, 0.004, n=28)
    f.box("HerbLeaf", 0.006, 0.041, 0.003, 0.009, 0.005, 0.01, 0.00168)
    f.box("EggGlaze", 0.001, 0.041, -0.006, 0.009, 0.004, 0.007, 0.00161)
    for i in range(12):
        g = f.local(0, 0.039, 0, yaw=pi * i / 6)
        oval(
            "RiceGrains",
            g(0, 0, 0.0128),
            (0.003, 0.0021, 0.0017),
            0.107,
            i,
            basis=g.basis,
        )
    m.part = "SalmonRoe"
    oval("RiceGrains", f(0, 0.012, 0), (0.026, 0.012, 0.019), 0.083, 4)
    # 軍艦の海苔は楕円。縁を小さく返して、中に粒を載せる。
    u = np.linspace(0, 2 * pi, 65)
    profile = []
    for h, r in (
        (0.001, 0.016),
        (0.003, 0.018),
        (0.031, 0.018),
        (0.034, 0.0178),
        (0.035, 0.0168),
        (0.034, 0.0156),
        (0.021, 0.015),
    ):
        profile.append(
            np.stack(
                [1.52 * r * np.cos(u), h + 0.00077 * np.sin(u * 7), -r * np.sin(u)],
                axis=-1,
            )
        )
    rings("Laver", np.array(profile), 0.000079)
    for i in range(13):
        a = pi * i / 6.5
        oval(
            "Roe",
            f(0.018 * cos(a), 0.033 + 0.002 * sin(a * 3), 0.011 * sin(a)),
            (0.0049, 0.0046, 0.0049),
            0.048,
            i,
        )
    for i in range(6):
        oval(
            "Roe",
            f(0.008 * cos(i), 0.037, 0.005 * sin(i)),
            (0.0046, 0.0049, 0.0046),
            0.02,
            i,
        )
    oval("Roe", f(0, 0.041, 0), (0.005, 0.005, 0.005), 0.07, 1)


def trays():
    f = Front()
    m.part = "SushiFold"
    g = f.local(0, 0.004, 0, tilt=-pi / 2)
    plate(g, "Lacquer", 0, 0, 0, 0.256, 0.169, 0.009, 0.018)
    plate(g, "GoldFoil", 0, 0, 0.006, 0.249, 0.162, 0.005, 0.016)
    plate(g, "Lacquer", 0, 0, 0.009, 0.243, 0.151, 0.006, 0.013)
    for k in [-1, 1]:
        g.box("Lacquer", 0, 0.078 * k, 0.013, 0.231, 0.008, 0.018)
        g.box("Lacquer", 0.123 * k, 0, 0.013, 0.009, 0.148, 0.021)
        for j in range(8):
            g.box(
                "Sleeve",
                k * 0.119,
                (j - 3.5) * 0.014,
                0.037,
                0.006,
                0.008,
                0.031,
                0.00176,
            )
        for j in range(5):
            g.box("Sleeve", j * 0.046 - 0.092, 0.078 * k, 0.021, 0.029, 0.009, 0.008)
    for h in (0.019, 0.023):
        plate(g, "Sleeve", 0, 0, h, 0.263, 0.173, 0.004, 0.014)
    plate(g, "Package", 0, 0, 0.044, 0.245, 0.158, 0.042, 0.021, 0.0031)
    plate(g, "Sleeve", 0, 0, 0.066, 0.211, 0.136, 0.004, 0.019)
    g.mark("ChilledSeal", 0.079, 0.021, 0.072, 0.057, 0.041)
    g.box("BakeRed", -0.086, 0, 0.072, 0.024, 0.152, 0.005)
    g.box("GoldFoil", -0.088, 0, 0.075, 0.01, 0.147, 0.004, 0.00151)
    g.box("BakeRed", -0.086, -0.079, 0.05, 0.024, 0.006, 0.051)
    for j in range(3):
        oval(
            "Pickle",
            g(0.097, -0.038 + 0.009 * j, 0.024),
            (0.011, 0.009, 0.009),
            0.174,
            j,
            basis=g.basis,
        )
    for j in range(-3, 4):
        h = g.local(-0.1 + j * 0.004, 0.042, 0.032, roll=0.173 * j)
        oval("HerbLeaf", h.origin, (0.005, 0.023, 0.013), 0.103, j, basis=h.basis)
    m.part = "SushiBowl"
    turned(
        "Lacquer",
        [
            (0.001, 0.061),
            (0.003, 0.069),
            (0.008, 0.076),
            (0.046, 0.089),
            (0.051, 0.091),
            (0.054, 0.088),
            (0.053, 0.084),
            (0.037, 0.079),
        ],
        sides=79,
    )
    bead("GoldFoil", f(0, 0.052, 0), 0.089, 0.0024)
    f.round("RiceGrains", 0, 0.042, 0, 0.077, 0.019, n=75)
    for j in range(12):
        h = f.local(0, 0, 0, yaw=pi * j / 6).local(
            0, 0.057, 0.046, yaw=0.266, roll=0.146
        )
        oval(
            ["TunaSlice", "SalmonSlice", "EggGlaze", "Prawn"][j % 4],
            h.origin,
            (0.015, 0.01, 0.029),
            0.107,
            j,
            basis=h.basis,
        )
    for j in range(6):
        h = f.local(0, 0.061, 0, yaw=pi * j / 3)
        oval(
            "HerbLeaf",
            h(0, 0.004, 0.015),
            (0.009, 0.01, 0.026),
            0.114,
            j,
            basis=h.basis,
        )
    turned(
        "Package",
        [
            (0.048, 0.091),
            (0.049, 0.094),
            (0.055, 0.094),
            (0.059, 0.092),
            (0.081, 0.079),
            (0.084, 0.074),
            (0.085, 0.071),
        ],
        sides=74,
    )
    g = f.local(0.02, 0.088, 0.021, tilt=-pi / 2, roll=0.353)
    g.mark("ChilledSeal", 0, 0, 0, 0.053, 0.042)


def pack(f, kind):
    f.place("SushiFold", 0, 0, 0)
    # 一つの折りに六貫。容器の縁と押さえを避け、列ごとに向きをわずかに変える。
    menus = [
        ("Tuna", "Tuna", "Tuna", "Tuna", "Tuna", "Tuna"),
        ("Salmon", "Tuna", "Shrimp", "Tuna", "SalmonRoe", "Salmon"),
        ("Salmon", "Salmon", "Salmon", "SalmonRoe", "SalmonRoe", "Salmon"),
        ("Shrimp", "Tuna", "Shrimp", "Shrimp", "Tuna", "Shrimp"),
        ("CucumberRoll",) * 6,
        ("CucumberRoll", "Tuna", "CucumberRoll", "Tuna", "CucumberRoll", "SalmonRoe"),
        ("Salmon", "CucumberRoll", "Tuna", "CucumberRoll", "Shrimp", "CucumberRoll"),
    ]
    for j, name in enumerate(menus[kind % len(menus)]):
        g = f.local(
            (j % 3 - 1) * 0.068,
            0.021,
            0.058 * (j // 3 - 0.5),
            yaw=0.06 * sin(3 * j + kind),
        )
        if name == "CucumberRoll":
            for offset in (-0.019, 0.019):
                g.place(name, offset, 0, 0, scale=(0.921, 1, 0.921))
        else:
            g.place(name, 0, 0, 0, 0.048, scale=(0.758, 1.0, 1.046))


def build():
    for i in range(3):
        fish(i)
    maki()
    trays()
