"""売り場の値札、掲示金具、レジ周りの繰り返し使う部品。"""

from math import pi

from detail import plate, row
from display import Front, turned
from form import elbow
from workshop import X, Z, m


def price(f, kind, width=0.129):
    f.box("LabelPaper", 0, 0, -0.005, width + 0.009, width * 0.5 + 0.006, 0.009)
    row(f, "ShelfCards", 0, 0, 0.003, width, width * 0.5, (4, 9), 1, kind)
    f.box("Sleeve", 0, 0, 0.008, width + 0.009, 0.5 * width + 0.007, 0.004, 0.0014)
    f.box("Satin", 0, -0.25 * width, 0.004, width + 0.015, 0.009, 0.028)


def caption(f, art, w, h):
    plate(f, "Ivory", 0, 0, 0, w, h, 0.016, 0.009)
    f.mark(art, 0, 0, 0.012, w - 0.011, h - 0.011)
    for s in (-1, 1):
        f.box("Aluminium", s * w * 0.358, -h / 2 - 0.019, -0.002, 0.036, 0.067, 0.031)


def hang(f, art, w, h, length, *, reverse=False):
    for s in (-1, 1):
        x = w * 0.417 * s
        f.round("Satin", x, 0.5 * h + 0.5 * length, 0, 0.003, length + 0.02, n=21)
        f.round("Steel", x, 0.5 * h + length, 0, 0.014, 0.031, n=29)
        f.box("Steel", x, 0.5 * h, 0.002, 0.028, 0.043, 0.033)
        f.screw(x, 0.5 * h, 0.021)
        f.box("Frame", 0, 0.5 * h * s, 0, w + 0.024, 0.02, 0.018)
    f.mark(art, 0, 0, 0.001, w, h, 0.006)
    if reverse:
        f.local(0, 0, -0.006, yaw=pi).mark(art, 0, 0, 0, w, h, 0.005)


def kiosk():
    f = Front()
    m.part = "BeltPost"
    turned(
        "Brush",
        [
            (0.002, 0.128),
            (0.005, 0.138),
            (0.011, 0.142),
            (0.02, 0.141),
            (0.027, 0.138),
            (0.033, 0.121),
            (0.041, 0.071),
            (0.046, 0.042),
            (0.053, 0.038),
            (0.061, 0.036),
        ],
        sides=106,
    )
    f.round("Polish", 0, 0.452, 0, 0.031, 0.799, n=46)
    for h in (0.075, 0.79):
        f.round("Brush", 0, h, 0, 0.037, 0.05, n=51)
    f.round("Stanchion", 0, 0.86, 0, 0.047, 0.113, n=57)
    f.round("Satin", 0, 0.918, 0, 0.044, 0.014, n=53)
    for j in range(4):
        g = f.local(0, 0.865, 0, yaw=j * pi / 2)
        g.box("Gasket", 0, 0, 0.049, 0.019, 0.094, 0.014)
        g.box("Coal", 0, 0, 0.059, 0.009, 0.076, 0.009)
    m.part = "Checkout"
    f.box("Gasket", 0, 0.076, -0.339, 1.272, 0.142, 0.573)
    f.box("Birch", 0, 0.496, -0.429, 1.289, 0.779, 0.432)
    f.box("Porcelain", 0, 0.918, -0.331, 1.367, 0.072, 0.756, 0.0043)
    f.box("Fascia", 0, 0.776, -0.038, 1.331, 0.056, 0.175)
    f.box("Birch", 0, 0.446, -0.07, 1.302, 0.056, 0.294)
    f.box("RiceWall", 0, 0.131, -0.114, 1.294, 0.052, 0.207)
    for k in (-1, 0, 1):
        f.box("Birch", k * 0.642, 0.452, -0.087, 0.033, 0.641, 0.268)
        f.box("Polish", k * 0.642, 0.448, 0.045, 0.036, 0.643, 0.014)
    for k in (-1, 1):
        f.box("Stanchion", k * 0.34, 0.839, 0.018, 0.021, 0.121, 0.054)
        f.box("Aluminium", 0.328 * k, 0.731, 0.019, 0.453, 0.018, 0.079)
        f.box("Brush", 0.328 * k, 0.51, -0.146, 0.477, 0.022, 0.067)
    plate(f, "ServiceDoor", 0, 1.034, -0.358, 0.508, 0.161, 0.406, 0.021)
    plate(f, "Angle", 0, 1.124, -0.357, 0.469, 0.026, 0.371, 0.009)
    f.box("Gutter", 0, 0.868, 0.035, 1.342, 0.031, 0.011)
    f.mark("Collect", 0.113, 0.831, 0.051, 0.648, 0.095)
    # 台の外側の透明なガード。下に品物を受け取る高さを残す。
    f.round("Satin", -0.618, 1.344, -0.091, 0.016, 0.812, n=31)
    f.box("ChilledGlass", -0.309, 1.573, -0.098, 0.618, 0.356, 0.009)
    f.box("Polish", -0.316, 1.757, -0.1, 0.626, 0.009, 0.022)
    m.part = "BasketRack"
    for k in (-1, 1):
        for j in (-1, 1):
            x = k * 0.302
            f.round("Polish", x, 0.312, j * 0.176, 0.011, 0.461, n=34)
            f.round("Gasket", x, 0.552, j * 0.176, 0.013, 0.009, n=34)
            for y in (0.164, 0.441):
                f.round("Stanchion", x, y, j * 0.176, 0.017, 0.044, n=31)
    for y in (0.163, 0.44):
        for k in (-1, 1):
            elbow(
                "Polish",
                [
                    f(0.294 * k, y, -0.183),
                    f(0.307 * k, y, -0.176),
                    f(0.307 * k, y, 0.176),
                    f(0.294 * k, y, 0.183),
                ],
                f.up,
                0.008,
                0.0038,
                24,
            )
            for h in (0.008, 0.031):
                f.round("Polish", 0, y + h, k * 0.183, 0.0039, 0.601, X, n=20)
            for j in range(14):
                u = -0.29 + j * 0.041
                f.tube(
                    "Satin",
                    (u, y + 0.008, k * 0.183),
                    (u + 0.021, y + 0.031, k * 0.183),
                    0.0024,
                    17,
                )
                f.tube(
                    "Satin",
                    (u + 0.021, y + 0.031, k * 0.183),
                    (u + 0.041, y + 0.008, k * 0.183),
                    0.0024,
                    17,
                )
        for j in range(27):
            f.round("Polish", 0.0215 * (j - 13), y + 0.03, 0, 0.0024, 0.36, Z, n=19)
    m.part = "Crate"
    f.box("GreenCrate", 0, 0.007, 0, 0.432, 0.014, 0.572)
    for i in range(4):
        g = f.local(0, 0, 0, yaw=i * pi / 2)
        span = 0.426 if i % 2 == 0 else 0.568
        z = 0.283 if i % 2 == 0 else 0.213
        for j in range(4):
            g.box("GreenCrate", 0, 0.033 + j * 0.042, z, span, 0.013, 0.012)
        g.box("GreenCrate", 0, 0.19, z, span + 0.018, 0.022, 0.024)
        for j in range(13):
            g.box("GreenCrate", (j - 6) * span / 12, 0.101, z, 0.009, 0.189, 0.01)
        g.box("ForestSign", 0, 0.179, z + 0.007, span, 0.005, 0.008)
        for k in (-1, 1):
            g.box("GreenCrate", span * 0.5 * k, 0.1, z, 0.021, 0.183, 0.026)
    f.box("LabelPaper", -0.103, 0.09, 0.291, 0.123, 0.057, 0.003, 0.00138)
    f.mark("ChilledSeal", -0.103, 0.09, 0.296, 0.118, 0.054)


def checkout(f):
    f.place("Checkout", 0, 0, 0)
    f.place("Register", 0.066, 1.14, -0.267)
    f.place("Reader", 0.494, 0.962, -0.128)
    f.place("Parcel5", -0.427, 0.954, -0.153)
    f.place("Parcel3", -0.425, 0.954, -0.273)
    for k in (-1, 1):
        for h in (0.154, 0.479):
            for j in range(3):
                f.place(
                    "Parcel" + str((j + 3 * k) % 16),
                    0.309 * k + 0.123 * (j - 1),
                    h,
                    -0.087,
                )
