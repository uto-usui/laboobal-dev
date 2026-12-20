"""窓口、案内カウンター、自由通路の売場、主改札の吊り帯。"""

from math import pi
from random import Random

import numpy as np
import workshop as w
from detail import (
    brochures,
    camera_dome,
    ceiling_pot,
    fixture,
    plate,
    raised_dots,
    row,
    umbrella_bank,
)
from display import Front
from workshop import X, Z, m


def ticket():
    m.part = "TicketMachine"
    f = Front()
    f.box("Kick", 0, 0.091, -0.186, 0.783, 0.18, 0.375)
    f.box("WarmPanel", 0, 0.943, -0.203, 0.78, 1.624, 0.448)
    f.box("Satin", 0, 0.477, 0.036, 0.775, 0.692, 0.061)
    f.box("Steel", 0, 0.802, 0.083, 0.775, 0.072, 0.221)
    plate(f, "Seal", 0, 0.911, 0.049, 0.612, 0.109, 0.041, 0.016)
    f.box("Satin", 0, 0.926, 0.078, 0.568, 0.013, 0.066)
    for k in (-1, 1):
        f.box("Steel", k * 0.383, 1.23, 0.085, 0.017, 0.887, 0.217)
    key = f.local(0, 1.084, 0.147, tilt=-0.912)
    key.box("Plaster", 0, 0, -0.076, 0.747, 0.428, 0.186)
    key.box("Ink", -0.054, 0, 0.026, 0.435, 0.313, 0.032)
    key.mark("Keypad", -0.054, 0, 0.047, 0.408, 0.283)
    key.box("Glazing", -0.054, 0, 0.056, 0.423, 0.302, 0.007)
    for u in (-0.304, 0.209, 0.29):
        key.box("Satin", u, 0.047, 0.021, 0.054, 0.163, 0.019)
        for i in range(5):
            key.box("Opal", u, i * 0.027 - 0.009, 0.033, 0.041, 0.021, 0.012)
    f.box("Graphite", 0, 1.447, 0.053, 0.71, 0.403, 0.076)
    for x in [-0.242, -0.0001, 0.244]:
        f.box("Satin", x, 1.47, 0.106, 0.212, 0.271, 0.049)
        f.box("Ink", x, 1.491, 0.138, 0.173, 0.059, 0.024)
        f.box("TapLED", x, 1.548, 0.134, 0.083, 0.01, 0.017)
        f.box("LabelPaper", x, 1.398, 0.133, 0.154, 0.037, 0.014)
        for k in (-1, 1):
            f.round("Ink", x + k * 0.077, 1.579, 0.135, 0.009, 0.007, Z, n=24)
    f.box("ForestSign", 0, 1.807, 0.019, 0.766, 0.275, 0.057)
    f.mark("TicketTitle", 0, 1.809, 0.051, 0.736, 0.213)


def shutter():
    m.part = "PorticoSlat"
    f = Front()
    f.box("Porcelain", 0, 0, 0, 2.63, 0.048, 0.018)
    f.box("WarmPanel", 0, 0.014, 0.009, 2.631, 0.013, 0.009)
    f.box("Satin", 0, -0.018, 0.011, 2.627, 0.005, 0.012)
    m.part = "SingleBook"
    f.box("Edge", 0, 0.53, -0.117, 0.681, 1.06, 0.222)
    for j in range(5):
        z = 0.052 + j * 0.035
        for i in range(3):
            g = f.local((i - 1) * 0.214, 0.894 - 0.169 * j, z, tilt=-0.159)
            row(g, "Flyers", 0, 0.006, 0, 0.203, 0.268, (4, 2), 1, (j * 3 + i) % 8)
        f.box("Glazing", 0, 0.806 - 0.169 * j, z + 0.022, 0.664, 0.095, 0.005)
        f.box("Satin", 0, 0.861 - 0.169 * j, z + 0.029, 0.669, 0.011, 0.016)
    for k in (-1, 1):
        f.box("Ivory", k * 0.337, 0.582, 0.056, 0.019, 1.156, 0.37)
    f.box("Ivory", 0, 0.114, 0.232, 0.687, 0.212, 0.023)
    f.box("GateSteel", 0, 0.013, 0.077, 0.682, 0.022, 0.296)
    m.part = "Office"
    wall = Front(-36.92, 6, -0.69, X)
    wall.box("Bronze", 0, 1.682, -0.275, 6.298, 3.372, 0.59)
    wall.box("Porcelain", 0, 1.693, 0.034, 6.064, 3.321, 0.114)
    wall.box("Ink", 0, 1.385, 0.138, 5.583, 2.833, 0.086)
    for k in (-1, 1):
        wall.box("Steel", k * 2.861, 1.454, 0.132, 0.12, 2.894, 0.178)
        for j in range(54):
            wall.place(
                "PorticoSlat",
                1.37 * k,
                0.034 + 0.05 * j,
                0.196,
                tint=(0.98 + j % 5 * 0.004,) * 3,
            )
        wall.box("Satin", 1.37 * k, 0.042, 0.214, 2.634, 0.067, 0.039)
    # 窓口と指定席券売機の間にある細い返し。外光が隙間から入らないようにする。
    wall.box("Porcelain", -3.471, 1.701, 0.112, 0.822, 3.402, 0.262)
    wall.box("Bronze", 0, 1.386, 0.219, 0.201, 2.771, 0.097)
    wall.box("Steel", 0, 2.823, 0.185, 5.832, 0.108, 0.104)
    wall.mark("OfficeName", 0, 3.088, 0.097, 2.343, 0.373)
    wall.box("Lamp", 0, 3.296, 0.097, 5.883, 0.016, 0.023)
    for i in [-1, 0, 1]:
        wall.place("SingleBook", -0.973 + 0.687 * i, 0.01, 0.55)
    for x, key in [(-2.462, "Exploration"), (0.18, "Winter"), (2.46, "Rivers")]:
        g = wall.local(x, 0, 0.651)
        for s in (-1, 1):
            g.box("Angle", s * 0.324, 0.745, 0, 0.019, 1.45, 0.028)
            g.box("Angle", s * 0.324, 0.074, 0, 0.036, 0.036, 0.421)
            for j in (-1, 1):
                g.round("Seal", s * 0.324, 0.043, j * 0.155, 0.037, 0.024, X, n=48)
                g.round("Satin", s * 0.324, 0.043, j * 0.155, 0.018, 0.03, X, n=32)
        g.sign(key, 0, 1.139, 0.029, 0.693, 0.987, "Aluminium", 0.055, 0.021, True)
        g.box("Angle", 0, 0.348, 0.014, 0.664, 0.047, 0.013)
    umbrella_bank(wall.local(-3.328, 0, 0.751))
    counter = Front(-36.87, 6, 6.336, X)
    counter.box("Satin", 0, 1.624, -0.48, 6.198, 3.231, 0.94)
    for j in range(7):
        counter.place("TicketMachine", (j - 3) * 0.818, 0, 0.561)
    for i, c in enumerate([-1.57, 1.57]):
        counter.sign(
            ["Fare", "TicketMap"][i],
            c,
            2.556,
            0.489,
            3.031,
            1.197,
            "Aluminium",
            0.146,
            0.019,
            True,
        )
    for j in range(5):
        counter.box("LabelPaper", 0.64 * j - 0.92, 0.015, 1.784, 0.012, 0.012, 0.844)
    for s in (-1, 1):
        counter.box("SetGlass", 3.107 * s, 1.611, 0.079, 0.036, 3.22, 0.223)
    for j in range(3):
        counter.box("Lamp", 2.018 * (j - 1), 3.198, 0.633, 1.991, 0.023, 0.043)


def rack():
    rng = Random(82948)
    m.part = "Rack"
    f = Front()
    f.box("Ivory", 0, 0.858, -0.243, 0.878, 1.705, 0.078)
    for i in range(6):
        f.box("GateSteel", 0, 0.181 + i * 0.246, -0.138, 0.892, 0.017, 0.349)
        f.box("Panel", 0, 0.192 + i * 0.246, 0.032, 0.886, 0.049, 0.023)
        for j in range(6):
            x = (j - 2.5) * 0.144
            size = rng.uniform(0.124, 0.208)
            y = 0.194 + i * 0.246 + size / 2
            f.box(
                ("Scarlet", "ForestSign", "LabelPaper", "Apple", "Alert", "BlueCloth")[
                    (i + j) % 6
                ],
                x,
                y,
                -0.069,
                0.125,
                size,
                0.146,
            )
            row(f, "Goods", x, y, 0.006, 0.124, size, (6, 3), 1, rng.randint(0, 17))
            f.box(
                "Alert" if (j + i) % 4 == 0 else "Enamel",
                x,
                0.202 + i * 0.246,
                0.052,
                0.107,
                0.033,
                0.011,
            )
    f.box("MarketLight", 0, 1.659, -0.046, 0.897, 0.12, 0.127)
    for i in (-1, 1):
        f.box("Satin", 0.445 * i, 0.842, -0.164, 0.019, 1.68, 0.264)
        f.round("Ink", i * 0.337, 0.067, -0.109, 0.059, 0.036, X, n=48)
    m.part = "WestRetail"
    for s in (-1, 1):
        shop = Front(-37.28, 6, (-7.82 if s == -1 else 12.52), X)
        shop.box("OakWall", 0, 2.779, 0.029, 6.99, 0.684, 0.652)
        shop.box("Opal", 0, 2.445, 0.362, 6.96, 0.016, 0.024)
        shop.box("ShopWall", 0, 1.42, -0.332, 6.98, 2.794, 0.219)
        for i in range(7):
            shop.place("Rack", (i - 3) * 0.926, 0, 0.199)
            shop.box("Panel", i * 0.953 - 3.0, 2.256, 0.121, 0.022, 0.371, 0.024)
        for i in range(22):
            q = (i - 10.5) * 0.293
            shop.box("Bronze", q, 2.79, 0.365, 0.012, 0.64, 0.009)
            for k in range(2):
                z = 1.907 + 0.167 * k
                row(
                    shop,
                    "Goods",
                    q,
                    z,
                    0.279,
                    0.219,
                    0.159,
                    (6, 3),
                    1,
                    (k * 4 + i) % 18,
                )
        for i in range(3):
            shop.place("Rack", -0.74 + i * 0.936, 0, 0.904 + 0.068 * i, yaw=0.121)
        shop.mark(
            "Pharmacy" if s < 0 else "MarketLetters", 0, 2.789, 0.362, 2.731, 0.36
        )
        for k in (-1, 1):
            shop.box("Ivory", k * 3.466, 1.282, 0.093, 0.162, 2.551, 0.579)
            shop.box("Steel", k * 3.466, 1.274, 0.378, 0.104, 2.526, 0.036)
    for u, name in [(9.67, "BlueAtm"), (10.6, "GreenAtm")]:
        front = Front(-36.21, 6, u, X)
        front.box("Charcoal", 0, 1.21, -0.23, 0.913, 2.42, 0.535)
        front.local(0, 2.283, 0.176, tilt=-0.184).mark(name, 0, 0, 0, 0.851, 0.61)
        front.place("TicketMachine", 0, 0, 0.282)


def booth():
    m.part = "Attendants"
    f = Front(-28.238, 6, -8.673, X)
    f.box("GroutPanel", 0, 0.007, 0.027, 4.057, 0.019, 3.952)
    f.box("WarmPanel", 0, 2.804, 0, 4.208, 0.642, 4.14)
    f.box("Satin", 0, 2.503, 0, 4.202, 0.069, 4.148)
    f.box("Plaster", 1.22, 1.42, 0, 1.716, 2.77, 4.105)
    f.box("WarmPanel", 0, 3.726, 0.054, 4.166, 1.224, 3.749)
    for k in (-1, 1):
        g = f.local(0, 0, 2.047 * k, yaw=pi if k < 0 else 0)
        g.mark("Staff", -0.918 * k, 2.668, 0.032, 2.317, 0.236)
        for u in (-2.046, 0.37, -0.587):
            g.box("GateSteel", k * u, 1.249, 0, 0.061, 2.49, 0.081)
            g.box("Aluminium", k * u, 0.074, 0.034, 0.092, 0.131, 0.089)
        g.box("GateSteel", -0.794 * k, 2.449, 0, 2.408, 0.084, 0.149)
        g.box("Glazing", -1.282 * k, 1.252, 0.028, 1.415, 2.376, 0.014)
        for i in (-1, 1):
            g.box("Satin", -1.282 * k, 0.063 + i * 0.021, 0.063, 1.465, 0.021, 0.023)
        g.box("Plaster", 1.194 * k, 1.3, 0.006, 1.641, 2.589, 0.097)
        if k < 0:
            g.sign(
                "TicketMap",
                1.176 * k,
                1.494,
                0.117,
                1.397,
                1.94,
                "Angle",
                0.093,
                0.029,
                True,
            )
            g.box("ForestSign", 1.176 * k, 2.562, 0.127, 1.498, 0.167, 0.055)
        else:
            g.sign(
                "Opening",
                1.227,
                1.708,
                0.075,
                0.777,
                1.115,
                "Satin",
                0.036,
                0.016,
                True,
            )
            g.sign("Lanes", -0.946, 1.139, 0.116, 0.487, 0.627, "Satin", 0.016, 0.008)
            g.box("Steel", -0.946, 0.423, 0.078, 0.039, 0.844, 0.041)
            g.round("Steel", -0.946, 0.017, 0.067, 0.194, 0.033, n=97)
        for j in range(3):
            g.round("Kick", 0.565 + j * 0.411, 2.812, 0.043, 0.068, 0.027, Z, n=56)
    side = f.local(-2.075, 0, 0, yaw=-pi / 2)
    side.box("Glazing", 0, 1.307, 0, 4.071, 2.476, 0.018)
    for i in range(4):
        u = (i - 1.5) * 1.032
        side.box("WarmPanel", u, 0.472, -0.321, 1.028, 0.846, 0.573)
        side.box("Panel", u, 0.504, -0.02, 0.983, 0.688, 0.042)
        side.box("Joint", u, 0.673, 0.016, 0.136, 0.013, 0.039)
        side.box("Satin", u, 0.083, 0.004, 1.027, 0.11, 0.038)
        if i in [0, 2]:
            side.local(u, 1.177, -0.251, tilt=-0.188).box(
                "Graphite", 0, 0, 0, 0.424, 0.288, 0.086
            )
            side.box("Seal", u, 1.045, -0.249, 0.073, 0.246, 0.052)
    for i in (-1, 0, 1):
        side.box("GateSteel", i * 2.039, 1.249, 0.021, 0.059, 2.49, 0.085)
        side.box("GateSteel", 0, 1.253 + i * 1.19, 0.014, 4.084, 0.056, 0.077)
        side.sign(
            ["Winter", "Outing", "Opening"][i + 1],
            -1.06 + i * 0.521,
            1.601,
            -0.936,
            0.489,
            0.664,
            "Satin",
            0.023,
            0.009,
        )
    side.box("Steel", 0, 0.981, 0.123, 4.062, 0.067, 0.427)
    side.box("Porcelain", 0, 1.012, 0.124, 4.079, 0.028, 0.431)
    for u in range(5):
        side.place("Pot", u * 0.747 - 1.469, 2.47, -0.571)
    # 操作卓はガラスの奥。カウンター側から見えるコード、伝票、端末、受け皿。
    for i in (-1, 1):
        g = f.local(-0.26, 0, i * 1.23, yaw=i * pi / 2)
        g.box("WarmPanel", 0, 0.458, 0.109, 0.987, 0.883, 0.475)
        g.box("Aluminium", 0, 0.919, 0.126, 1.067, 0.057, 0.581)
        g.box("Ink", 0, 1.08, 0.191, 0.068, 0.307, 0.081)
        g.local(0, 1.216, 0.231, tilt=-0.173).box(
            "Graphite", 0, 0, 0, 0.528, 0.328, 0.052
        )
        g.local(0, 1.216, 0.231, tilt=-0.173).mark("Keypad", 0, 0, 0.029, 0.478, 0.296)
        g.box("BlueBlack", 0.32, 1.103, 0.195, 0.19, 0.129, 0.192)
        g.box("Seal", 0, 0.964, 0.346, 0.337, 0.038, 0.144)
        for j in range(5):
            g.box("LabelPaper", -0.341, 0.966 + j * 0.034, 0.141, 0.236, 0.03, 0.306)
        g.box("GateSteel", 0, 0.748, 0.367, 0.73, 0.028, 0.039)
        for j in [-1, 1]:
            g.box("Satin", 0.42 * j, 0.44, 0.35, 0.018, 0.772, 0.018)
    for x in (-0.69, -0.19, 0.29, 0.87):
        wall = f.local(0.302, 0, x, yaw=-pi / 2)
        wall.sign("Flyers", 0, 1.661, 0.051, 0.456, 0.464, "Steel", 0.034, 0.013)
        wall.box("WarmPanel", 0, 1.02, 0.03, 0.397, 1.97, 0.08)
    front = f.local(0, 0, 2.16)
    front.box("GateSteel", 1.217, 1.17, 0, 0.881, 0.086, 0.093)
    front.sign("Opening", 1.222, 1.67, 0.036, 0.713, 0.849, "Bronze", 0.051, 0.021)
    front.sign(
        "Transit", 1.22, 0.826, 0.036, 0.644, 0.36, "Aluminium", 0.041, 0.014, True
    )
    front.box("ScanLED", 0.035, 2.467, 0.074, 0.064, 0.018, 0.072)
    front.box("GateGlass", 1.191, 1.675, 0.063, 0.643, 0.815, 0.007)
    for x in (-1.175, -0.775):
        rack = front.local(x, 0, 0.127)
        rack.round("GateSteel", 0, 0.036, 0, 0.151, 0.033, n=84)
        rack.round("GateSteel", 0, 0.471, 0, 0.023, 0.914, n=42)
        rack.sign("Flyers", 0, 1.197, 0, 0.334, 0.626, "Aluminium", 0.043, 0.015, True)
    for j in range(4):
        a = side.local(-1.293 + j * 0.807, 0, 0.068)
        a.box("Joint", 0, 1.017, 0.09, 0.681, 0.022, 0.334)
        a.box("GateSteel", 0, 1.046, 0, 0.638, 0.031, 0.208)
        a.mark("Lanes", 0, 1.259, 0, 0.221, 0.24)
        a.round("Ink", 0.219, 1.161, 0, 0.014, 0.218, n=24)
        a.round("Satin", 0.219, 1.265, 0.038, 0.018, 0.085, Z, n=24)
    # 改札内の路線図の下の白い紙入れと、取り付け金具。
    m.corner_steps = 5
    south = Front(-26.991, 6, 7.357, -Z)
    south.box("OakWall", 0, 1.707, -0.802, 2.861, 3.414, 1.752)
    south.box("Satin", 0, 0.053, 0.093, 2.839, 0.104, 0.061)
    # 後ろの上がり壁と接するまで木目の見切りを通す。
    south.box("WarmPanel", 0, 3.86, -0.836, 2.861, 0.91, 1.78)
    sidepaper = south.local(-1.439, 0, -0.864, yaw=-pi / 2)
    sidepaper.sign("Winter", 0, 1.59, 0.026, 0.824, 1.121, "Angle", 0.051, 0.018, True)
    sidepaper.box("Satin", 0, 0.066, 0.025, 1.709, 0.129, 0.06)
    for x in (-1.391, -1.031, 0.012, 1.39):
        south.box("Bronze", x, 1.634, 0.091, 0.027, 3.269, 0.034)
    for y in [0.681, 1.29, 1.92, 2.51, 3.162]:
        south.box("Bronze", -1.21, y, 0.107, 0.362, 0.023, 0.024)
    south.box("Bronze", 0, 0.738, 0.091, 2.813, 0.016, 0.022)
    south.sign(
        "DirectoryHall", -0.49, 1.508, 0.143, 0.82, 1.213, "Angle", 0.054, 0.028, True
    )
    for x, name in ((0.319, "Rivers"), (1.021, "Outing")):
        south.sign(name, x, 1.534, 0.142, 0.636, 0.944, "GateSteel", 0.048, 0.016, True)
    brochures(south.local(-0.49, 0.719, 0.141), 6, 0.816)
    south.box("OakWall", 0.004, 3.027, 0.106, 3.018, 0.612, 0.274)
    for row_index in range(10):
        south.local(
            -1.327 + row_index * 0.286, 3.027, 0.249, roll=(-1) ** row_index * 0.48
        ).box("Porcelain", 0, 0, 0, 0.008, 0.686, 0.013)
    for i in range(13):
        u = -0.89 + 0.063 * i
        v = 0.634 if i % 2 == 0 else 0.775
        south.beam("Bronze", (u, v, 0.255), (u + 0.063, 1.409 - v, 0.255), 0.013, 0.013)
    south.sign("Notice", -0.497, 2.287, 0.113, 0.181, 0.186, "Satin", 0.021, 0.006)
    # 壁の小口から見える売り場。入口側には冊子の置き台が続く。
    m.corner_steps = 4
    bay = Front(-28.653, 6, 10.08, -X)
    bay.box("WarmPanel", 0, 1.327, -1.586, 4.972, 2.711, 0.187)
    bay.box("OakWall", 0, 2.813, -0.148, 5.717, 0.727, 0.837)
    bay.mark("MarketLetters", 0, 2.78, 0.281, 2.54, 0.348)
    for i in range(5):
        bay.place("Rack", i * 0.914 - 1.833, 0, 0.03)
        bay.place("Pot", i * 0.96 - 1.756, 2.449, -0.112)
    bay.box("OakWall", -1.759, 1.227, 0.452, 1.441, 2.454, 0.37)
    bay.sign("Outing", -1.782, 1.571, 0.659, 0.826, 1.194, "Bronze", 0.044, 0.014, True)
    bay.box("MarketLight", 0.891, 2.436, 0.497, 3.927, 0.033, 0.068)
    bay.box("Bronze", -0.915, 1.228, 0.562, 0.119, 2.456, 0.146)
    for j in range(22):
        bay.local(-2.723 + j * 0.254, 2.788, 0.277, roll=(-1) ** j * 0.532).box(
            "Bronze", 0, 0, 0, 0.006, 0.741, 0.018
        )
    for offset in [0.025, 0.068]:
        bay.box("Bronze", -1.759, offset, 0.649, 1.457, 0.026, 0.031)
    lcd = Front(-27.931, 6, 6.251, -X)
    lcd.sign("Transit", 0, 2.974, 0, 1.152, 0.649, "Graphite", 0.136, 0.021, True)
    for s in (-1, 1):
        lcd.box("Ink", s * 0.337, 3.498, 0, 0.068, 0.417, 0.08)
        lcd.box("Steel", s * 0.337, 3.637, 0, 0.137, 0.054, 0.136)
    for u in (-2.426, 2.391):
        bay.box("OakWall", u, 1.228, 0.088, 0.306, 2.452, 0.547)
        for k in (-1, 0, 1):
            bay.box("Bronze", u + 0.141 * k, 1.219, 0.371, 0.015, 2.438, 0.017)


def signage():
    m.part = "Welcome"
    f = Front(-28.014, 6, 0, -X)
    # 天井高の違うコンコースと自由通路の隙間に、照明を抱く下がり壁がある。
    f.box("Ceil", 0, 3.923, -0.158, 14.48, 0.828, 0.269)
    f.box("Satin", 0, 4.293, -0.303, 14.46, 0.128, 0.055)
    f.box("Lamp", 0, 4.255, -0.351, 14.39, 0.023, 0.041)
    for i in range(-9, 10):
        f.box("Angle", i * 0.768, 3.95, -0.297, 0.018, 0.658, 0.017)
    f.box("WarmPanel", 0, 3.258, 0, 9.208, 0.765, 0.461)
    f.box("Satin", 0, 3.248, 0.231, 9.167, 0.709, 0.028)
    # 凹凸のある乳白の帯の下にも乳白の小口とステンレスの縁を回す。
    f.box("Lattice", 0, 3.255, 0.256, 9.066, 0.636, 0.034)
    # ガラス越しに反対側の案内を透かさないよう、駅名の裏にも帯を回す。
    for k in (-1, 1):
        f.box("Porcelain", 4.967 * k, 3.266, -0.163, 1.054, 0.72, 0.179)
        f.box("Satin", 4.964 * k, 2.929, -0.083, 1.061, 0.064, 0.056)
        f.box("Lamp", 4.964 * k, 2.91, -0.124, 1.047, 0.025, 0.091)
    for s in (-1, 1):
        f.box("Enamel", 0, 3.255 + s * 0.344, 0.251, 9.198, 0.046, 0.069)
        f.box("Lamp", 0, 3.255 + s * 0.318, 0.277, 9.003, 0.011, 0.012)
        f.box("Aluminium", 4.565 * s, 3.255, 0.272, 0.079, 0.697, 0.074)
    from lettering import raised

    raised(
        f,
        "NameMetal",
        -1.173,
        3.287,
        0.29,
        "三鷹駅",
        0.601,
        0.034,
        weight=6,
        divisions=58,
        rim=0.00106,
        steps=5,
    )
    raised(
        f,
        "NameMetal",
        0.296,
        3.25,
        0.291,
        "Mitaka Station",
        0.32,
        0.033,
        weight=6,
        rim=0.00105,
        divisions=54,
        steps=5,
    )
    raised(
        f,
        "NameMetal",
        1.458,
        3.341,
        0.291,
        "入口",
        0.23,
        0.033,
        weight=6,
        rim=0.00105,
        divisions=54,
        steps=5,
    )
    raised(
        f,
        "NameMetal",
        1.536,
        3.193,
        0.291,
        "Entrance",
        0.13,
        0.033,
        weight=6,
        rim=0.00105,
        divisions=48,
        steps=5,
    )
    for k in range(-2, 3):
        f.box("GateSteel", k * 1.866, 3.991, 0, 0.039, 0.753, 0.043)
        f.box("Angle", k * 1.866, 3.76, 0, 0.094, 0.073, 0.083)
    # 実在のマークを使わず、3本のレールを組み合わせた架空の印。
    for i in (-1, 0, 1):
        f.local(-2.065 + i * 0.121, 3.339, 0.299, roll=-0.37).box(
            "ForestSign", 0, 0, 0, 0.074, 0.222, 0.036, 0.004
        )
    f.mark("Emblem", -2.058, 3.149, 0.305, 0.42, 0.063)
    g = Front(-27.724, 6, 0, X)
    for s in (-1, 1):
        g.sign(
            "South" if s < 0 else "North",
            s * 2.696,
            3.27,
            0,
            5.327,
            0.712,
            "Porcelain",
            0.15,
            0.031,
        )
        g.box("Opal", 2.689 * s, 2.912, 0.009, 5.312, 0.021, 0.022)
        for i in (-1, 1):
            g.box("GateSteel", s * 2.739 + i * 2.19, 3.918, -0.056, 0.031, 0.814, 0.041)
    for k in (-1, 1):
        p = Front(-33.028, 6, k * (10.056 if k > 0 else 13.42), -k * Z)
        width = 4.722
        p.sign(
            "PassageSouth" if k > 0 else "PassageNorth",
            0,
            2.721,
            0,
            width,
            0.49,
            "Charcoal",
            0.116,
            0.037,
        )
        for i in (-1, 1):
            p.box("GateSteel", 2.183 * i, 3.48, -0.046, 0.023, 1.067, 0.023)
    panel = Front(-24.386, 6, -5.458, X)
    for s in (-1, 1):
        monitor = panel.local(0, 0, 0, yaw=0 if s == 1 else pi)
        monitor.sign(
            "Transit", 0, 2.997, 0.089, 1.309, 0.728, "Graphite", 0.087, 0.027, True
        )
        monitor.box("Ink", 0.396 * s, 3.773, 0, 0.045, 0.867, 0.066)
        monitor.box("Satin", 0.396 * s, 4.177, 0, 0.118, 0.053, 0.114)
    # 上端の振れ止めと方立の前に薄いガラスを置く。
    for i in range(3):
        frame = Front(-25.582, 6, -5.149 + i * 0.211, X)
        frame.round("Satin", 0, 4.053, 0, 0.012, 0.438, n=32)
        frame.box("Ink", 0, 3.827, 0, 0.031, 0.041, 0.113)
    # 大きな吊り帯の上には、エアダクトと点検口を通す。
    for d in (-1, 1):
        g = Front(-20.948, 6, 0, d * X)
        g.box("Plaster", 0, 5.549, 0, 13.934, 2.246, 0.315)
        g.box("Shadow", 0, 4.584, 0.165, 14.037, 0.222, 0.057)
        g.box("Steel", 0, 4.392, 0.137, 14.074, 0.11, 0.283)
        g.box("Lamp", 0, 4.343, 0.211, 14.023, 0.037, 0.06)
        if d > 0:
            for j, key in enumerate(("Clinic", "Park", "Library")):
                g.sign(
                    key,
                    (j - 1) * 2.783,
                    5.062,
                    0.241,
                    2.613,
                    0.813,
                    "Angle",
                    0.065,
                    0.022,
                    True,
                )
        for j in range(-4, 5):
            g.box("Satin", j * 1.499, 5.809, 0.162, 0.012, 1.624, 0.018)


def ceiling():
    m.part = "PorticoLamp"
    fixture(Front(), 2.52)
    m.part = "Pot"
    ceiling_pot(Front())
    m.part = "Sensor"
    camera_dome(Front())
    raised_dots("RoadMark", True)
    raised_dots("Junction")
    m.part = "Passage"
    f = Front(-33, 6, 0)
    # 自由通路の端は吊り天井の先に続く。駅務室横の見切りまで裏壁を通す。
    f.box("WarmPanel", -4.933, 1.924, 0, 0.099, 3.866, 34.394)
    for s in (-1, 1):
        f.box("ShopWall", 3.831, 2.012, s * 13.658, 2.55, 4.036, 7.284)
        f.box("Bronze", 3.815, 0.093, s * 13.658, 2.563, 0.184, 7.279)
        f.box("Satin", 4.192, 3.965, s * 12.981, 1.841, 0.159, 7.984)
    for i in range(-6, 7):
        f.box("Ceil", 0, 3.753, i * 2.545, 9.935, 0.142, 2.541)
        f.box("Angle", 0, 3.675, i * 2.545, 9.931, 0.024, 0.024)
        for k in range(3):
            f.place("PorticoLamp", -3.533 + 3.454 * k, 3.584, i * 2.545, yaw=pi / 2)
        for s in [-1, 1]:
            f.place("Pot", s * 1.629, 3.677, i * 2.545)
        for s in [-1, 1]:
            g = f.local(s * 4.856, 3.411, i * 2.545, yaw=-s * pi / 2)
            g.box("Porcelain", 0, 0, 0, 2.545, 0.716, 0.134)
            g.box("Aluminium", 0, -0.292, 0.089, 2.544, 0.042, 0.093)
        if i % 3 == 0:
            f.place("Sensor", 1.021, 3.664, i * 2.545 - 0.633)
        for x in (-3.529, -0.073, 3.375):
            for s in [-1, 1]:
                f.box("Satin", x, 3.631, i * 2.545 + s * 0.911, 0.032, 0.105, 0.041)
    # 改札越しに見える自由通路。手前の案内の奥は天井が一段低い。
    for s in (-1, 1):
        outer = Front(-30.459, 6, s * 11.252, -X)
        outer.box("Porcelain", s * 1.153, 1.887, 0.026, 4.984, 3.484, 0.136)
        outer.box("Satin", s * 1.144, 0.147, 0.057, 4.976, 0.227, 0.117)
        for i in range(6):
            outer.box(
                "Bronze", s * (0.823 * i - 1.32), 1.836, 0.109, 0.013, 3.451, 0.026
            )
        for i, key in enumerate(("DirectoryHall", "Outing", "Winter", "Rivers")):
            u = s * (0.91 * i - 0.468)
            outer.sign(key, u, 1.584, 0.149, 0.782, 1.123, "Angle", 0.081, 0.025, True)
            outer.box("MarketLight", u, 2.217, 0.18, 0.79, 0.019, 0.06)
        outer.box("OakWall", s * 0.827, 2.657, 0.166, 3.72, 0.59, 0.216)
        outer.mark("MarketLetters", s * 0.823, 2.655, 0.28, 2.516, 0.333)
        outer.box("MarketLight", s * 0.827, 2.355, 0.195, 3.719, 0.019, 0.188)
        outer.box("GateSteel", s * 0.827, 0.828, 0.227, 3.724, 0.033, 0.144)
        start = 16.492
        end = 29.617
        hall = Front(-33, 6, s * start, -s * Z)
        hall.box("GateStone", 0, -0.057, -6.55, 9.993, 0.118, 13.313)
        hall.box("WarmPanel", 0, 3.406, -6.616, 10.073, 0.386, 13.329)
        for i in range(6):
            t = -0.324 - 2.359 * i
            hall.box("Satin", 0, 3.032, t, 10.004, 0.336, 0.324)
            hall.box("Ceil", 0, 3.014, t + 0.164, 9.897, 0.256, 0.043)
            for k in (-1, 1):
                hall.box("WarmPanel", k * 4.697, 1.618, t, 0.418, 3.237, 2.361)
                hall.box("Bronze", k * 4.378, 1.521, t, 0.328, 3.059, 0.318)
                hall.box("Kick", k * 4.378, 0.121, t, 0.412, 0.242, 0.339)
                hall.place(
                    "PorticoLamp", k * 1.683, 2.799, t, yaw=pi / 2, scale=(0.886, 1, 1)
                )
                hall.local(k * 4.364, 1.571, t - 0.966, yaw=-k * pi / 2).sign(
                    ["Clinic", "Park", "Library"][i % 3],
                    0,
                    0,
                    0,
                    1.359,
                    0.912,
                    "Aluminium",
                    0.035,
                    0.014,
                    True,
                )
                hall.place("Rack", k * 3.947, 0.017, t - 0.834, yaw=-k * pi / 2)
        hall.box("ShopWall", 0, 1.677, start - end, 10.1, 3.452, 0.255)
        for j in range(8):
            u = (j - 3.5) * 1.074
            hall.box("Charcoal", u, 1.503, -12.828, 1.067, 2.963, 0.083)
            hall.box("Glazing", u, 1.603, -12.767, 1.016, 2.543, 0.012)
            hall.box("Satin", u + 0.526, 1.521, -12.744, 0.048, 3.024, 0.092)
            hall.box("Aluminium", u, 0.266, -12.749, 1.074, 0.376, 0.112)
            hall.box("ForestSign", u, 1.321, -12.747, 1.047, 0.131, 0.052)
            hall.box("Lamp", u, 2.832, -12.681, 0.926, 0.018, 0.046)
        hall.sign(
            "PassageSouth" if s > 0 else "PassageNorth",
            0,
            2.579,
            -6.366,
            3.517,
            0.398,
            "Charcoal",
            0.131,
            0.021,
        )
        for k in (-1, 1):
            hall.box("Steel", k * 1.23, 2.998, -6.385, 0.038, 0.449, 0.038)
    # 柱の出隅は木の縦縁と巾木で囲う。
    for s in (-1, 1):
        edge = Front(-30.421, 6, s * 10.024, -s * Z)
        edge.box("WarmPanel", 0, 1.896, 0.174, 0.296, 3.536, 0.386)
        edge.box("Satin", 0, 0.095, 0.161, 0.301, 0.19, 0.417)
        edge.box("Steel", -0.127 * s, 1.739, 0.377, 0.026, 3.101, 0.026)
    # 改札側の壁に警告板と配管を重ねる。
    for k in (-1, 1):
        side = Front(-29.6, 6, k * 6.721, -X)
        side.sign("Lanes", 0, 0.671, 0.061, 0.32, 0.267, "Satin", 0.021, 0.008)
        side.box("GateSteel", 0, 0.359, 0.023, 0.025, 0.556, 0.025)
        side.round("Satin", 0, 0.034, 0.013, 0.119, 0.025, n=96)
    # ダクトは乗客の上の位置。導き線は縦方向に一本、券売機と窓口まで横に分岐する。
    for j in range(-97, 98):
        f.place(
            "Junction" if j in (-21, -20, 0, 1, 22) else "RoadMark",
            1.269,
            0.004,
            j * 0.3,
            yaw=pi / 2,
        )
    for j in range(12):
        for z in (0.3, 6.6):
            f.place("RoadMark", 0.971 - 0.3 * j, 0.004, z)
    for j in range(8):
        f.place("RoadMark", 1.571 + 0.3 * j, 0.004, -6.537)
    for x in [-25.612, -23.77, -22.21]:
        for k in range(-3, 4):
            w.place(
                "PorticoLamp",
                [x, 10.245, 2.52 * k],
                basis=np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float),
            )
    for k in [-1, 1]:
        w.place("Sensor", [-25.223, 10.325, k * 6.286])
    rng = Random(438)
    for i in range(15):
        x = -28.991 - i * 0.558
        w.panel(
            "TileEdge",
            [x, 6.007, -6.537],
            (0.55, 0.012, 0.013),
            tint=rng.uniform(0.72, 0.98),
        )


def departures():
    m.part = "TrainTimes"
    for j, (z, width) in enumerate([(-0.41, 2.08), (1.786, 2.08), (4.576, 2.18)]):
        f = Front(-23.671, 9.045, z, -X)
        f.box("Charcoal", 0, 0.081, 0, width, 0.753, 0.251, 0.0044)
        for k in (-1, 1):
            g = f.local(0, 0, 0, yaw=0 if k == 1 else pi)
            g.mark("Heading" + str(j), 0, 0.334, 0.129, width - 0.031, 0.201)
            g.mark("Times" + str(j), 0, -0.023, 0.131, width - 0.077, 0.461)
            g.box("Satin", 0, 0.227, 0.132, width - 0.028, 0.012, 0.023)
            g.box("GateGlass", 0, -0.026, 0.141, width - 0.061, 0.466, 0.012)
            for side in (-1, 1):
                g.box(
                    "Kick",
                    side * (width / 2 - 0.016),
                    0.081,
                    0.127,
                    0.031,
                    0.737,
                    0.019,
                )
                g.screw(side * (width / 2 - 0.016), 0.342, 0.139)
            for i in range(3):
                g.box("Ink", width * 0.34, 0.367 + i * 0.022, 0.136, 0.189, 0.008, 0.01)
            if j != 2:
                g.mark("RailMap" + str(j), 0, -0.489, 0.029, width - 0.034, 0.332)
        if j != 2:
            f.box("Porcelain", 0, -0.482, 0, width - 0.023, 0.369, 0.049)
            for height in (-0.665, -0.306):
                f.round("Steel", 0, height, 0, 0.021, width + 0.017, X, n=40)
        for side in (-1, 1):
            u = side * (width * 0.386)
            f.box("GateSteel", u, 0.952, 0, 0.039, 1.029, 0.043)
            f.box("Angle", u, 0.48, 0, 0.093, 0.062, 0.133)
            f.box("Satin", u, 1.413, 0, 0.144, 0.065, 0.134)
    f = Front(-23.671, 9.119, 3.161, -X)
    f.box("Graphite", 0, 0, 0, 0.531, 0.54, 0.208)
    f.round("Satin", 0, 0.763, 0, 0.024, 1.011, n=44)
    for side in (-1, 1):
        g = f.local(0, 0, 0, yaw=0 if side == 1 else pi)
        g.mark("LiveClock", 0, 0, 0.11, 0.462, 0.461)
        g.box("GateGlass", 0, 0, 0.124, 0.471, 0.471, 0.012)


def concourse():
    ceiling()
    ticket()
    shutter()
    rack()
    booth()
    signage()
    departures()
