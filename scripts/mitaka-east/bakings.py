"""折り込んだパン生地、焼き菓子とトレー。"""

from math import pi
from random import Random

import numpy as np
from detail import plate, row
from display import Front, oval, rings
from form import deviation
from workshop import m


def croissant(variant):
    m.part = "Roll" + str(variant)

    # 生地を巻いた段差を輪郭まで通す。端へ近づくと巻きの間隔が狭くなる。
    def shell(n):
        a, t = np.meshgrid(
            np.linspace(0, 2 * pi, 2 * n + 1), np.linspace(-1, 1, 6 * n + 1)
        )
        spiral = pi * (6.7 * t + 1.36 * t**3) + a + 0.4 * variant
        lamination = (0.5 + 0.5 * np.sin(spiral)) ** 3
        crease = 0.0008 * np.cos(spiral) + 0.00162 * lamination
        lobe = 0.0189 * (1 - 0.782 * t * t) + 0.0009 * np.cos(
            pi * 2.6 * t + 0.4 * variant
        )
        radius = lobe + crease + 0.00033 * np.cos(a * 5 + 7 * t)
        x = 0.051 * t
        y = 0.0184 - 0.0068 * t * t + 0.937 * radius * np.cos(a)
        z = 0.0238 * t * t + 0.003 * np.sin(t * 4 + variant) + radius * np.sin(a) * 1.12
        # 天板と接した下面には、小口につながる平らな面を残す。
        y = 0.5 * (y + np.sqrt(y * y + 0.0000045))
        p = np.stack((x, y, z), axis=-1)
        p[:, -1] = p[:, 0]
        return p

    for sections in range(52, 161, 8):
        fine = shell(sections)
        err = deviation(fine)
        if err < 0.000086:
            break
    assert err < 0.000086
    rings("Chocolate" if variant else "Pastry", fine[::2, ::2], err)
    if variant:
        for i in range(-3, 4):
            oval(
                "Dough",
                np.array([i * 0.006, 0.0352 - 0.0006 * i * i, 0.0011 * i]),
                (0.0031, 0.0016, 0.002),
                0.063,
                i + 6,
            )


def sweets():
    rng = Random(617)
    f = Front()
    m.part = "Roasted"
    oval("PotatoSkin", f(0, 0.012, 0), (0.046, 0.014, 0.021), 0.152, 4, power=0.85)
    oval("EggGlaze", f(0.001, 0.019, 0), (0.043, 0.015, 0.018), 0.097, 2, power=0.792)
    for k in range(8):
        x = rng.uniform(-0.015, 0.016)
        y = 0.034 - 0.003 * (x / 0.022) ** 2
        g = f.local(x, y, rng.uniform(-0.005, 0.005), yaw=rng.uniform(0, pi))
        oval("Sesame", g.origin, (0.0023, 0.0014, 0.0015), 0.081, k, basis=g.basis)
    m.part = "BakedPear"
    oval("Dough", f(0, 0.018, 0), (0.042, 0.018, 0.026), 0.157, 3, power=0.835)
    oval("Syrup", f(0, 0.028, 0.003), (0.034, 0.009, 0.019), 0.078, 1)
    for j in range(4):
        g = f.local(0.0111 * j - 0.017, 0.035, 0.001, yaw=0.106 * (j - 2), roll=0.484)
        oval("EggGlaze", g.origin, (0.009, 0.004, 0.019), 0.092, j, basis=g.basis)


def packages():
    f = Front()
    for i in (2, 3, 4):
        m.part = "GiftBox" + str(i)
        color = ["GreenCrate", "BakeRed", "PaperBox", "Chest", "BlueBlack", "TeaWood"][
            i
        ]
        plate(f, color, 0, 0.062, 0, 0.103, 0.122, 0.063, 0.006)
        plate(f, "LabelPaper", 0, 0.123, 0, 0.106, 0.014, 0.066, 0.005)
        row(f, "Wrapping", 0, 0.071, 0.034, 0.091, 0.067, (3, 2), 1, i)
        f.box("GoldFoil", 0, 0.025, 0.032, 0.102, 0.006, 0.004, 0.0016)
        for k in (-1, 1):
            f.box("LabelPaper", 0.051 * k, 0.056, 0, 0.004, 0.092, 0.048, 0.0016)
        f.mark("ChilledSeal", 0, 0.063, -0.033, 0.086, 0.056)
    m.part = "CoolPan"
    strip = f.local(0, 0.008, 0, tilt=-pi / 2)
    plate(strip, "CaseFoot", 0, 0, 0, 0.299, 0.491, 0.017, 0.018, 0.0031)
    for sign in [-1, 1]:
        f.box("Gasket", 0, 0.021, 0.237 * sign, 0.274, 0.019, 0.009)
        f.box("Stanchion", 0.145 * sign, 0.021, 0, 0.008, 0.019, 0.464)
    for j in range(12):
        f.box("Kick", 0.022 * j - 0.121, 0.019, 0, 0.004, 0.005, 0.439, 0.00168)


def build():
    croissant(0)
    croissant(1)
    sweets()
    packages()
