"""はかり、レジ、受け渡し口、保冷庫と陳列の照明。"""

from math import cos, pi

import numpy as np
from display import Front, downlight
from workshop import Z, cone, m

TILE_TOP = 0.0115
TILE_THICKNESS = 0.015


def scale():
    m.part = "Till"
    f = Front()
    f.box("Rubber", 0, 0.012, 0, 0.339, 0.023, 0.264, 0.005)
    f.box("Stainless", 0, 0.04, 0, 0.365, 0.042, 0.281, 0.005)
    f.box("Pearl", 0, 0.097, -0.03, 0.353, 0.099, 0.189, 0.0047)
    f.box("Satin", 0, 0.159, -0.037, 0.374, 0.029, 0.21, 0.004)
    f.box("Polish", 0, 0.174, -0.037, 0.366, 0.012, 0.202, 0.004)
    f.box("Ink", 0, 0.116, 0.084, 0.318, 0.144, 0.057, 0.0045)
    p = f.local(0, 0.122, 0.117, tilt=-0.142)
    p.sign("Scale", 0, 0, 0.017, 0.271, 0.106, "Pearl", 0.051, 0.014)
    p.box("CardFilm", 0, 0, 0.023, 0.271, 0.106, 0.0043)
    f.box("Cream", 0, 0.039, 0.152, 0.352, 0.063, 0.056)
    for i in range(4):
        f.round(
            "Green" if i % 2 == 0 else "Orange",
            0.022 * i + 0.077,
            0.021,
            0.182,
            0.007,
            0.006,
            Z,
        )
    for s in [-1, 1]:
        for y in [0.031, 0.148]:
            f.round("Brushed", s * 0.168, y, 0.15, 0.005, 0.006, Z)
    for j in range(7):
        f.box("Angle", 0, 0.071 + 0.01 * j, -0.128, 0.21, 0.004, 0.012)


def printer(f):
    f.box("Paper", 0, 0.061, 0, 0.183, 0.122, 0.224, 0.005)
    f.box("Brushed", 0, 0.126, 0.022, 0.162, 0.013, 0.097)
    f.box("Ink", 0, 0.129, 0.028, 0.114, 0.013, 0.009)
    f.box("Paper", 0, 0.164, 0.029, 0.105, 0.069, 0.004, 0.0016)
    f.sign("Notice", 0, 0.06, 0.115, 0.134, 0.051, "Aluminium", 0.019, 0.006)
    f.round("Green", 0.069, 0.107, 0.115, 0.006, 0.01, Z)


def service(f):
    scale()
    m.part = "Service"
    # ガラスの曲げ終わりから先に平らな受け台を置く。
    for u, number in [(-0.224, 5), (1.04, 6), (3.518, 7), (5.852, 8)]:
        p = f.local(u, 1.227, -0.716)
        p.box("Brushed", 0, 0.009, 0, 0.508, 0.018, 0.394, 0.004)
        p.place("Till", 0, 0.018, 0)
        p.round("Steel", -0.154, 0.258, -0.103, 0.011, 0.493)
        p.box("Satin", -0.154, 0.391, -0.103, 0.104, 0.119, 0.026)
        p.mark(
            "StationNo",
            -0.154,
            0.391,
            -0.088,
            0.093,
            0.109,
            area=((number - 5) / 4, 0, (number - 4) / 4, 1),
        )
        p.box("Satin", -0.153, 0.454, -0.10, 0.118, 0.012, 0.045)
        p.box("Satin", -0.15, 0.243, 0.087, 0.019, 0.163, 0.044)
        p.sign("Pay", -0.15, 0.286, 0.108, 0.12, 0.18, "White", 0.033, 0.005)
        side = -1 if number % 2 else 1
        if number != 6:
            printer(p.local(0.308 * side, 0, -0.046))
        if number in (5, 7):
            p.box("Pearl", 0.117, 0.196, -0.064, 0.136, 0.193, 0.16)
            p.box("Casing", 0.122, 0.268, 0.016, 0.14, 0.026, 0.026)
    for i, u in enumerate([0.221, 0.616, 3.896, 5.475]):
        p = f.local(u, 1.23, -0.589)
        p.box("Satin", 0, 0.012, 0, 0.289, 0.017, 0.09)
        p.sign(
            "Bag" if i % 2 else "New",
            0,
            0.121,
            0.027,
            0.248,
            0.196,
            "White",
            0.026,
            0.006,
            True,
        )
    for i, u in enumerate([-0.692, 2.776, 3.145, 6.271]):
        p = f.local(u, 1.227, -0.721)
        for n in range(6):
            p.box("Paper", 0, 0.011 + n * 0.017, 0, 0.241, 0.018, 0.172)
            p.box("Lip", 0, 0.019 + n * 0.017, 0, 0.245, 0.004, 0.181)
        p.box("Corner", 0, 0.058, 0.094, 0.031, 0.103, 0.004)
    p = Front(8.199, 7.228, 8.187, unit_direction())
    p.place("Till", 0, 0, 0)
    printer(p.local(0.273, 0, -0.028))
    q = p.local(-0.376, 0, -0.047, yaw=-0.119)
    q.box("Steel", 0, 0.026, 0, 0.386, 0.051, 0.195)
    q.round("Steel", 0, 0.173, -0.007, 0.033, 0.253)
    display = q.local(0, 0.288, 0.019, tilt=-0.224)
    display.sign("Register", 0, 0, 0.021, 0.381, 0.257, "White", 0.061, 0.025, True)
    f.box("Seal", 2.523, 1.239, -0.477, 0.092, 2.478, 0.171)
    f.box("Steel", 2.523, 1.377, -0.411, 0.114, 2.195, 0.076)
    f.box("Aluminium", 2.523, 1.821, -0.364, 0.138, 0.286, 0.021)
    f.mark("Box", 2.523, 1.821, -0.35, 0.113, 0.259)


def unit_direction():
    return np.array([-0.6482, 0, -0.7614]) / np.hypot(0.6482, 0.7614)


def ceiling(f):
    downlight()
    m.part = "Ceiling"
    for j in range(8):
        for i in range(18):
            u = -2.339 + 0.587 * i
            z = -0.355 - 0.591 * j
            p = f.local(u, 0, z)
            p.box(
                "Gypsum",
                0,
                2.479,
                0,
                0.584,
                0.031,
                0.588,
                0.003,
                tint=0.953 + 0.04 * cos(i * 17 + j),
            )
            if (i + 3 * j) % 13 == 0:
                p.box("Angle", 0, 2.458, 0, 0.394, 0.026, 0.36)
                for s in range(14):
                    p.box("Porcelain", 0.026 * (s - 6.5), 2.442, 0, 0.011, 0.018, 0.349)
                p.box("Seal", 0, 2.438, 0, 0.251, 0.016, 0.21)
                p.box("Pearl", 0, 2.425, 0, 0.249, 0.013, 0.209)
            elif i % 2 == j % 2:
                p.place("PotLight", 0, 2.463, 0)
            elif (i + j * 3) % 3 == 0:
                p.box("Brushed", 0, 2.461, 0, 0.543, 0.017, 0.095)
                p.box("Warm", 0, 2.449, 0, 0.501, 0.012, 0.065)
    for i in range(3):
        f.box("Steel", -1.417 + 0.036 * i, 2.455, -1.943, 0.013, 0.018, 3.597)


def prep(f, w):
    f.box("White", 0, 1.22, -2.746, w, 2.46, 0.124)
    f.box("Brushed", 0, 0.511, -2.295, w - 0.012, 1.027, 0.704)
    f.box("Bone", 0, 1.038, -2.29, w, 0.066, 0.758, 0.005)
    for i in range(6):
        u = (i - 2.5) * w / 6
        f.box("Stainless", u, 0.539, -1.924, w / 6 - 0.011, 0.927, 0.052)
        f.box("Carbon", u, 0.823, -1.894, 0.289, 0.064, 0.023)
        f.box("Polish", u, 0.824, -1.871, 0.288, 0.017, 0.042)
    for side in [-1, 1]:
        p = f.local(side * (w / 2 - 0.512), 0, -2.403)
        p.box("Satin", 0, 1.768, 0, 0.936, 1.39, 0.47, 0.005)
        p.box("Pearl", 0, 1.814, 0.242, 0.91, 1.121, 0.036, 0.004)
        p.box("Aluminium", side * 0.377, 1.781, 0.281, 0.043, 0.426, 0.066)
        p.box("Gasket", 0, 1.236, 0.255, 0.849, 0.014, 0.064)
        for j in range(12):
            p.box("Shade", 0, 1.132 + 0.014 * j, 0.246, 0.553, 0.006, 0.017)
        p.sign(
            "Procedures" if side > 0 else "Calendar",
            0,
            1.759,
            0.279,
            0.421,
            0.573,
            "Aluminium",
            0.034,
            0.008,
            True,
        )
        for k in [-1, 1]:
            p.box("Steel", k * 0.42, 1.251, 0.241, 0.041, 0.068, 0.039)
        p.round("Green", 0.24, 2.301, 0.261, 0.018, 0.009, Z)
    for i in range(3):
        f.box("Brushed", 0, 1.297 + 0.314 * i, -2.428, w - 1.912, 0.041, 0.451)
        for j in range(5):
            u = (j - 2) * 0.388
            for n in range(2 + (j + i) % 3):
                p = f.local(u, 1.321 + 0.314 * i + 0.054 * n, -2.435)
                p.box("Satin", 0, 0.02, 0, 0.356, 0.041, 0.327, 0.004)
                p.box("Porcelain", 0, 0.044, 0, 0.366, 0.014, 0.337)
                p.box("Stainless", 0, 0.019, 0.178, 0.131, 0.021, 0.038)
    f.sign("Wall", -0.94, 1.647, -2.069, 0.625, 1.08, "Steel", 0.074, 0.026)
    f.box("Aluminium", -0.94, 1.641, -2.151, 0.713, 1.206, 0.101)
    for j in range(5):
        u = 0.459 + j * 0.182
        p = f.local(u, 1.071, -2.041)
        cone("Tub", p(0, 0, 0), p(0, 0.233, 0), 0.069, 0.078, 60)
        p.round("White", 0, 0.226, 0, 0.081, 0.014)
        p.mark("BottleTag", 0, 0.117, 0.077, 0.102, 0.093)


def room(f):
    ceiling(f)
    m.part = "Prep"
    prep(f.local(0.537, 0, -0.84), 4.141)
    prep(f.local(5.388, 0, 0), 4.817)
    for j in range(2):
        v = -0.825 - 1.504 * j
        f.box("White", 7.986, 1.23, v, 0.224, 2.456, 1.634)
        f.box("Brushed", 7.867, 0.117, v, 0.077, 0.223, 1.639)
    f.box("Pearl", 7.967, 1.219, -3.969, 0.184, 2.44, 3.098)
    # 化粧板の踏み込みと床の切れ目。目地の上に並び位置の小さな印を入れる。
    m.part = "Tiles"
    f.box("Grout", 2.728, -0.006, 0.17, 10.634, 0.025, 1.272)
    for k in range(3):
        for i in range(26):
            u = -2.378 + 0.41 * i
            f.box(
                "Terracotta" if k == 2 else "Travertine",
                u,
                TILE_TOP - TILE_THICKNESS / 2,
                -0.245 + k * 0.412,
                0.407,
                TILE_THICKNESS,
                0.409,
                0.0024,
                tint=0.931 + 0.058 * cos(i * 35 + k),
            )
    for i in range(4):
        f.local(-0.27 + 0.421 * i, TILE_TOP + 0.0025, 0.136, tilt=-pi / 2).mark(
            "Queue", 0, 0, 0, 0.37, 0.236, 0.005
        )
    # 対角のケースに沿って奥まで同じ床で受ける。
    for k in range(8):
        for i in range(7):
            p = Front(7.805 + 0.407 * i, 6, 7.681 - 0.41 * k)
            p.box(
                "Travertine",
                0,
                TILE_TOP - TILE_THICKNESS / 2,
                0,
                0.403,
                TILE_THICKNESS,
                0.406,
                0.0021,
                tint=0.94 + 0.05 * cos(i * 6 + k),
            )
    f.box("Satin", 2.698, 0.012, 0.792, 10.655, 0.011, 0.015)
