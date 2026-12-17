"""カフェで出す飲み物の断面。ポスターにも同じグラスを使う。"""

from math import cos, pi, sin

import numpy as np
from display import Front, bead, rings, rotate, turned
from workshop import X, Y, Z, m, unit


def topping(centre, flavour):
    # 絞り口の七つの溝を保ち、最後だけ持ち上げて細く切る。
    t = np.linspace(0, 1, 343)
    a = t * 5.44 * pi + 0.62
    radial = np.cos(a[:, None]) * X - np.sin(a[:, None]) * Z
    stem = 0.0336 - 0.027 * t
    path = centre + stem[:, None] * radial + Y * (0.0555 * t + 0.006 * t**12)[:, None]
    forward = unit(np.gradient(path, axis=0))
    axis = unit(np.cross(forward, radial))
    radial = unit(np.cross(axis, forward))
    b = np.linspace(0, 2 * pi, 73)[None, :]
    h = 0.0137 * (1 - 0.26 * t - 0.615 * t**11)
    width = h[:, None] * (1 + 0.119 * np.cos(7 * b + t[:, None] * 3.1))
    p = path[:, None, :] + width[..., None] * (
        radial[:, None, :] * np.cos(b)[..., None]
        + axis[:, None, :] * np.sin(b)[..., None]
    )
    rings("Whip", p, 0.000162)
    rng = np.random.default_rng(134 + flavour)
    sauce = "Ganache" if flavour == 0 else "BerrySyrup"
    # 絞ったクリームの外周をなぞる。折れ目の谷でソースが裏返らないよう溝の平均を取る。
    for i in range(8):
        start = i * 38 + 3
        stop = start + int(rng.integers(19, 46))
        arc = p[start:stop:4, (65 + i * 4) % 72]
        m.cable(sauce, arc, 0.0022, 18)
    for i in range(18):
        j = i * 16 + 8
        groove = np.linspace(-1.32, 1.261, 10)
        indic = np.arange(j, j + len(groove))
        offset = (
            radial[indic] * np.cos(groove[:, None])
            + axis[indic] * np.sin(groove[:, None])
        ) * (h[indic] * 0.989)[:, None]
        m.cable("Ganache", path[indic] + offset, 0.00174, 16)
    for i in range(72):
        j = int(rng.integers(11, 313))
        k = int(rng.integers(0, 72))
        pos = p[j, k]
        chip = Front(*pos, basis=rotate(*rng.uniform(0, pi, 3)))
        chip.box(
            "DarkChoc" if i % 3 else "Caramel",
            0,
            0,
            0,
            0.008 if i % 2 else 0.005,
            0.0034,
            0.005,
            0.00138,
        )


def mocha():
    f = Front()
    m.part = "Mocha"
    base = 0.004
    f.round("BeverageGlass", 0, base, 0, 0.034, 0.008, bevel=0.002)
    turned(
        "BeverageGlass",
        [
            (0.003, 0.034),
            (0.0035, 0.035),
            (0.005, 0.0357),
            (0.13, 0.046),
            (0.133, 0.0469),
            (0.135, 0.0467),
            (0.136, 0.0456),
            (0.136, 0.0446),
            (0.135, 0.0436),
            (0.133, 0.0434),
            (0.008, 0.033),
            (0.005, 0.0325),
            (0.003, 0.034),
        ],
    )
    bead("BeverageGlass", 0.134 * Y, 0.046, 0.0027)
    turned(
        "Cacao",
        [
            (0.006, 0.030),
            (0.007, 0.032),
            (0.009, 0.0327),
            (0.122, 0.0426),
            (0.129, 0.0429),
            (0.131, 0.0415),
        ],
    )
    for i in range(12):
        a = i * 2 * pi / 12
        pts = []
        for j in range(7):
            t = j / 6
            h = (
                0.051
                + 0.046 * (0.51 + 0.48 * sin(13 * a))
                + t * (0.076 - 0.046 * (0.51 + 0.48 * sin(13 * a)))
            )
            center = a + 0.087 * sin(t * 5 + i)
            pts.append(
                Y * h + (0.0324 + 0.083 * h) * (cos(center) * X - sin(center) * Z)
            )
        m.cable("Ganache", pts, 0.0022, 14)
    topping(0.135 * Y, 0)
    straw = unit(X * 0.218 + Y)
    f.tube(
        "Cacao",
        (0.022, 0.128, -0.011),
        np.array([0.022, 0.128, -0.011]) + straw * 0.111,
        0.0049,
        28,
    )
    f.tube(
        "DarkChoc",
        (0.022, 0.128, -0.011) + straw * 0.108,
        (0.022, 0.128, -0.011) + straw * 0.112,
        0.0034,
        24,
    )


def cappuccino():
    m.part = "Cappuccino"
    f = Front()
    turned(
        "China",
        [
            (0, 0.025),
            (0.001, 0.027),
            (0.004, 0.029),
            (0.013, 0.036),
            (0.026, 0.042),
            (0.042, 0.045),
            (0.077, 0.046),
            (0.08, 0.046),
            (0.081, 0.045),
            (0.081, 0.043),
            (0.08, 0.042),
            (0.077, 0.042),
            (0.041, 0.04),
            (0.023, 0.036),
            (0.013, 0.029),
            (0.01, 0.026),
        ],
    )
    bead("China", Y * 0.08, 0.044, 0.0022)
    f.round("Latte", 0, 0.071, 0, 0.042, 0.009, bevel=0.0024)
    for i in range(4):
        a = np.linspace(-2.44, 2.44, 38)
        r = 0.027 - i * 0.006
        points = (
            (0.075 + 0.00026 * i) * Y
            + X * (r * np.sin(a))[:, None]
            + Z * ((r * 0.62) * np.cos(a) + 0.006 - i * 0.0036)[:, None]
        )
        m.cable("Head", points, 0.00157, 16)
    grip = [
        (0.041, 0.059, 0),
        (0.068, 0.073, 0),
        (0.08, 0.05, 0),
        (0.066, 0.023, 0),
        (0.038, 0.02, 0),
    ]
    m.cable("China", grip, 0.0062, 28)


def make():
    mocha()
    cappuccino()
