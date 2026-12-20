"""売り場で共用する冷蔵ケース、レジ、秤、通路から見える天井の見切り。"""

from itertools import pairwise
from math import ceil, cos, pi, sin

import numpy as np
from detail import plate, row
from display import Front
from form import elbow
from workshop import X, Z, m


def label(f, kind, width=0.164):
    # 札は背板と透明カバーで挟む。下辺だけをレールに入れる。
    f.box("LabelPaper", 0, 0, -0.007, width + 0.014, width * 0.5 + 0.012, 0.011)
    row(f, "TagBook", 0, 0, 0.002, width, 0.5 * width, (4, 1), 1, kind)
    f.box("Sleeve", 0, 0, 0.006, width + 0.008, 0.5 * width + 0.003, 0.004)
    f.box("Brush", 0, -0.245 * width, 0.005, width + 0.011, 0.012, 0.014)


def canopy(f, span, brand=None, board_width=2.43, *, drop=2.48, depth=0.427):
    # 照明の光を隠さないよう、軒の下端と天井を受ける金物を分ける。
    h = 3.018 - drop
    f.box("Panel", 0, drop + h / 2, -depth / 2, span, h, depth)
    f.box("Fascia", 0, drop + h * 0.498, 0.015, span - 0.016, h - 0.017, 0.044)
    f.box("MarketLight", 0, 3.001, 0.037, span - 0.02, 0.036, 0.054)
    f.box("Polish", 0, drop + 0.014, 0.025, span, 0.024, 0.056)
    f.box("Aluminium", 0, drop - 0.012, -0.139, span, 0.017, 0.048)
    f.box("Lamp", 0, drop - 0.022, -0.13, span - 0.024, 0.012, 0.023)
    # 灯りの先で浮き上がる軒飾りを、隅まで連続する折れ線にする。
    count = ceil(span / 0.791)
    for j in range(count):
        u = span * (j / count - 0.5)
        w = span / count
        points = [
            (u, drop + 0.079 + 0.174 * (j % 2), 0.047),
            (u + w * 0.231, drop + 0.341, 0.047),
            (u + w * 0.75, drop + 0.119, 0.047),
            (u + w, drop + 0.079 + 0.174 * ((j + 1) % 2), 0.047),
        ]
        for p, q in pairwise(points):
            f.beam("Trim", p, q, 0.011, 0.012, 0.0016)
        f.beam(
            "Ivory",
            (u + w * 0.231, drop + 0.341, 0.047),
            (u + w * 0.548, 3.001, 0.047),
            0.014,
            0.012,
            0.0018,
        )
        f.beam(
            "Trim",
            (u + w * 0.75, drop + 0.119, 0.047),
            (u + w * 0.632, drop + 0.023, 0.047),
            0.012,
            0.012,
            0.0018,
        )
        f.box("Joint", u, drop + h * 0.5, 0.037, 0.004, h - 0.032, 0.005)
    if brand:
        width = min(board_width, span - 0.13)
        f.box("Ivory", 0, drop + h * 0.495, 0.066, width + 0.03, h * 0.681, 0.042)
        f.mark(brand, 0, drop + h * 0.495, 0.092, width, h * 0.651)
        for i in (-1, 1):
            f.screw(i * (width * 0.5 + 0.007), drop + 0.101, 0.088)


def ribbed(f, span, height, material="CaseFoot"):
    f.box(material, 0, height / 2, -0.213, span, height, 0.425)
    count = int(height / 0.025)
    for i in range(count):
        h = 0.014 + 0.025 * i
        f.local(0, h, 0.003, tilt=0.274).box(
            "Rib", 0, 0, 0, span - 0.012, 0.015, 0.021, 0.0029
        )


def register():
    f = Front()
    m.part = "Register"
    plate(f, "Coal", 0, 0.029, 0, 0.368, 0.058, 0.228, 0.018)
    f.box("Gasket", 0, 0.056, 0, 0.293, 0.019, 0.177)
    f.round("Brush", 0, 0.123, -0.033, 0.034, 0.143, n=43)
    f.round("Coal", 0, 0.132, -0.038, 0.043, 0.128, n=44)
    head = f.local(0, 0.218, -0.009, tilt=-0.282)
    plate(head, "Stanchion", 0, 0, 0, 0.352, 0.246, 0.062, 0.019)
    plate(head, "Seal", 0, -0.003, 0.028, 0.338, 0.221, 0.013, 0.015)
    head.mark("Payment", 0, 0, 0.036, 0.294, 0.195)
    head.box("ClearDoor", 0, 0, 0.042, 0.302, 0.199, 0.008)
    head.round("IndicatorLED", 0.152, -0.109, 0.039, 0.004, 0.008, Z, n=27)
    reverse = f.local(0, 0.273, -0.21, yaw=pi, tilt=-0.37)
    plate(reverse, "Frame", 0, 0, 0, 0.414, 0.299, 0.068, 0.018)
    plate(reverse, "Coal", 0, 0, 0.035, 0.391, 0.275, 0.019, 0.016)
    reverse.mark("Payment", 0, 0, 0.049, 0.366, 0.254)
    reverse.box("ClearDoor", 0, 0, 0.052, 0.365, 0.253, 0.004)
    f.round("Brush", 0, 0.134, -0.216, 0.03, 0.274, n=42)
    f.box("Stanchion", 0, 0.036, -0.155, 0.166, 0.064, 0.213)
    for j in (-1, 1):
        f.box("CaseFoot", j * 0.113, 0.02, 0.068, 0.085, 0.031, 0.046)
    # コードはスタンドの背後を回り、天板の貫通部へ下ろす。
    elbow(
        "Ink",
        [
            f(0.089, 0.231, -0.059),
            f(0.089, 0.172, -0.104),
            f(0.089, 0.104, -0.268),
            f(0.089, -0.075, -0.279),
        ],
        X,
        0.023,
        0.005,
        26,
    )
    m.part = "Reader"
    plate(f, "Stanchion", 0, 0.092, 0, 0.149, 0.178, 0.138, 0.017)
    f.box("ShaftDark", 0, 0.155, 0.017, 0.128, 0.08, 0.149)
    g = f.local(0, 0.159, 0.097, tilt=-0.24)
    g.mark("Payment", 0, 0, 0.004, 0.114, 0.071)
    for i in range(4):
        f.round(
            "IndicatorLED" if i == 0 else "Gasket",
            0.023 * i - 0.037,
            0.09,
            0.073,
            0.005,
            0.007,
            Z,
            n=22,
        )
    f.box("Coal", 0, 0.049, 0.078, 0.119, 0.03, 0.029)
    f.box("Seal", 0, 0.052, 0.093, 0.094, 0.006, 0.007)
    m.part = "ShopScale"
    plate(f, "CaseFoot", 0, 0.121, -0.006, 0.434, 0.212, 0.377, 0.032, 0.004)
    plate(f, "Coal", 0, 0.124, 0.187, 0.389, 0.137, 0.027, 0.015)
    f.mark("Payment", 0, 0.126, 0.207, 0.221, 0.116)
    f.box("ClearDoor", 0, 0.122, 0.213, 0.229, 0.119, 0.008)
    for side in (-1, 1):
        for k in range(3):
            f.box("Angle", side * 0.157, 0.085 + k * 0.038, 0.203, 0.061, 0.024, 0.011)
        f.box("Gasket", side * 0.146, 0.009, 0, 0.056, 0.018, 0.322)
    f.box("Gasket", 0, 0.219, 0, 0.397, 0.067, 0.303)
    g = f.local(0, 0.262, 0, tilt=-pi / 2)
    plate(g, "Frame", 0, 0, 0, 0.462, 0.421, 0.036, 0.029, 0.004)
    plate(g, "Polish", 0, 0, 0.019, 0.432, 0.391, 0.009, 0.022)
    for k in range(9):
        f.box("Satin", 0, 0.151 - 0.01 * k, -0.196, 0.283, 0.005, 0.013)


def curve(f, mat, u, width, thick, top, radius, front):
    count = 84
    base = top - radius
    angles = np.linspace(0, pi / 2, count + 1)
    elbow_path = [
        f(u, base + radius * sin(a), front - radius * (1 - cos(a))) for a in angles
    ]
    path = [
        f(u, 0.463, front),
        f(u, 0.531, front),
        *elbow_path,
        f(u, top, -0.765),
        f(u, top, -0.835),
    ]
    vectors = [f.up * cos(a) - f.n * sin(a) for a in [0, 0, *angles, pi / 2, pi / 2]]
    sag = (radius + thick / 2) * (1 - cos(pi / (4 * count)))
    m.sweep(
        mat,
        path,
        vectors,
        f.u,
        m.rect(width, thick, 0.0021, 4),
        0.00152,
        path_error=sag,
        uv_scale=1.26,
    )


def chiller(name, span, levels, *, top=1.253, bend=0.332, body=None):
    m.part = name
    f = Front()
    f.box("Stanchion", 0, 0.252, -0.449, span - 0.028, 0.397, 0.733)
    f.box("ShaftDark", 0, 0.071, -0.391, span - 0.03, 0.142, 0.539)
    f.box("Gasket", 0, 0.034, -0.127, span - 0.028, 0.067, 0.066)
    if body is None:
        ribbed(f.local(0, 0.067, -0.036), span - 0.015, 0.398)
    else:
        f.box(body, 0, 0.262, -0.062, span - 0.012, 0.392, 0.061)
        f.box("Seal", 0, 0.284, -0.026, span - 0.004, 0.011, 0.014)
        f.box("Kick", 0, 0.066, -0.046, span - 0.009, 0.046, 0.049)
        f.box("Satin", 0, 0.072, -0.022, span - 0.02, 0.011, 0.012)
        f.round("Polish", span * 0.38, 0.217, -0.024, 0.014, 0.016, Z, n=31)
        f.box("Seal", span * 0.38, 0.217, -0.014, 0.005, 0.016, 0.006, 0.00164)
        for j in range(9):
            f.box(
                "Coal", 0, 0.308 + 0.0127 * j, -0.029, span - 0.062, 0.005, 0.018, 0.002
            )
        f.box("ColdTube", 0, 0.464, -0.052, span - 0.015, 0.016, 0.049)
    f.box("Brush", 0, 0.458, -0.424, span, 0.059, 0.788)
    f.box("Polish", 0, 0.479, -0.041, span - 0.008, 0.024, 0.068)
    f.box("ShaftDark", 0, 0.824, -0.814, span, 0.688, 0.041)
    for v in levels:
        f.box("Gutter", 0, v - 0.018, -0.461, span - 0.042, 0.034, 0.661)
        f.box("FrostShelf", 0, v - 0.002, -0.457, span - 0.054, 0.012, 0.637)
        f.box("Polish", 0, v - 0.016, -0.118, span - 0.028, 0.03, 0.024)
        f.box("Seal", 0, v - 0.019, -0.103, span - 0.031, 0.021, 0.011)
        f.box("ColdTube", 0, v - 0.033, -0.166, span - 0.047, 0.016, 0.029)
        for k in (-1, 1):
            f.box(
                "Satin", k * (span / 2 - 0.03), v - 0.058, -0.506, 0.023, 0.092, 0.531
            )
            f.box(
                "Gasket", k * (span / 2 - 0.029), v - 0.092, -0.612, 0.044, 0.023, 0.336
            )
    # 一続きの曲げガラスと、同じ中心半径の細いパッキンで合わせる。
    curve(f, "CaseGlass", 0, span - 0.027, 0.012, top, bend, -0.037)
    for sign in (-1, 1):
        x = sign * (span / 2 - 0.011)
        curve(f, "Coal", x, 0.024, 0.023, top + 0.006, bend + 0.006, -0.031)
        curve(f, "Polish", x, 0.009, 0.009, top + 0.019, bend + 0.019, -0.018)
        f.box("Brush", x, top * 0.5 + 0.209, -0.821, 0.032, top - 0.412, 0.039)
        f.box("Steel", x, 0.473, -0.056, 0.037, 0.061, 0.093)
        f.round("Satin", x, 0.479, -0.011, 0.008, 0.013, Z, n=24)
        f.box("Sleeve", x, 0.497 + (top - 0.54) / 2, -0.627, 0.01, top - 0.539, 0.376)
        f.box("Sleeve", x, 0.631, -0.251, 0.012, 0.282, 0.374)
    f.box("Gasket", 0, top - 0.024, -0.805, span, 0.071, 0.086)
    f.box("Polish", 0, top + 0.009, -0.808, span, 0.023, 0.075)
    f.box("ColdTube", 0, top - 0.037, -0.424, span - 0.044, 0.028, 0.038)
    f.box("Brush", 0, top - 0.018, -0.413, span - 0.043, 0.032, 0.066)
    f.box("Seal", 0, top - 0.036, -0.38, span - 0.047, 0.034, 0.02)
    for i in range(17):
        f.box(
            "Angle", 0, 0.497, -0.773 + 0.0059 * i, span - 0.072, 0.005, 0.003, 0.0014
        )


def caster():
    f = Front()
    m.part = "Caster"
    f.round("Seal", 0, 0.039, 0, 0.039, 0.033, X, n=48)
    f.round("Satin", 0, 0.039, 0, 0.019, 0.054, X, n=42)
    for k in (-1, 1):
        f.box("Brush", k * 0.022, 0.064, 0.002, 0.008, 0.069, 0.029)
        f.round("Polish", k * 0.028, 0.039, 0, 0.009, 0.009, X, n=28)
    f.round("Satin", 0, 0.103, 0, 0.031, 0.019, n=47)
    f.round("Angle", 0, 0.117, 0, 0.017, 0.033, n=35)


def templates():
    caster()
    register()
    chiller("BakerCase", 1.093, (0.516, 0.813, 1.065), top=1.184, bend=0.219)
