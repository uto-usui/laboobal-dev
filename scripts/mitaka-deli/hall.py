"""腰板の角に沿う照明、軒、柱の上の吊り棚。緑の文字は普通の活字で組む。"""

from math import pi, sin

import numpy as np
import vines
from display import Front, medallion
from lettering import raised
from workshop import X, Y, Z, cone, m, unit


def lintel(f, width):
    f.box("Blush", 0, 2.784, -0.096, width, 0.562, 0.182, 0.004)
    f.box("Brushed", 0, 2.503, -0.014, width, 0.032, 0.101)
    f.box("Milk", 0, 3.021, 0.009, width, 0.018, 0.028)
    for j in range(round(width / 1.163)):
        step = width / round(width / 1.163)
        start = -width * 0.5 + j * step
        for i, (u, v) in enumerate(
            [(0, 0.132), (0.125, 0.623), (0.61, 0.779), (0.631, 1.001)]
        ):
            p = (start + u * step, 2.521, 0.001)
            q = (start + v * step, 3.041, 0.001)
            if i == 1:
                q = (q[0], 2.522, q[2])
                p = (p[0], 3.036, p[2])
            f.beam("Sill", p, q, 0.014, 0.014, 0.0021)
        u = np.linspace(0, 1, 82)
        pts = np.array(
            [
                f(start + step * t, 2.622 + 0.025 * sin((1 - t) * pi * 2), 0.009)
                for t in u
            ]
        )
        m.sweep(
            "Sill",
            pts,
            unit(np.gradient(pts, axis=0)),
            f.n,
            m.rect(0.014, 0.016, 0.002),
            0.00145,
            path_error=0.000022,
        )
    f.box("Bakelite", 0, 3.653, -0.206, width, 1.168, 0.036)
    f.box("AmberLite", 0, 3.397, -0.182, width, 0.638, 0.011)
    # 奥行きのある横桟の上面には間接照明。吊りつけのピッチだけを揃える。
    for j in range(6):
        h = 3.134 + j * 0.181
        f.box("Maple" if j < 4 else "Walnut", 0, h, -0.063, width, 0.074, 0.164, 0.004)
        f.box("OakTip", 0, h - 0.033, 0.02, width, 0.009, 0.017)
        f.box("CanopyGlow", 0, h + 0.041, -0.112, width - 0.06, 0.014, 0.048)
    for j in range(round(width / 1.025)):
        u = -width * 0.5 + 0.291 + j * 1.029
        f.box("Edge", u, 3.625, 0.038, 0.026, 1.138, 0.033)
        for k in range(6):
            h = 3.116 + 0.181 * k
            f.box("Bronze", u, h, 0.019, 0.048, 0.037, 0.074)
            f.screw(u, h, 0.057)
    f.box("Porcelain", 0, 4.146, -0.071, width, 0.083, 0.173, 0.0035)


def planters(f):
    for j, profile in enumerate(vines.forms):
        vines.leaf_mesh(j, profile)
    m.pipe("Stalk", -0.012 * X, 0.012 * X, 0.00142, 12, 0.001, group="Petiole")
    m.part = "DeliVines"
    # 上階の床端に吊り、写真で垂れた先端の高さだけをそろえずに散らす。
    p = f.local(-0.207, 0, 0.597)
    p.box("Satin", 0, 4.061, 0, 4.327, 0.044, 0.342)
    p.box("Matte", 0, 4.096, 0.172, 4.336, 0.098, 0.026)
    p.box("Ink", 0, 4.093, -0.152, 4.324, 0.082, 0.037)
    for k in range(7):
        u = (k - 3) * 0.683
        p.box("Polish", u, 4.046, 0, 0.052, 0.053, 0.372)
        p.box("Steel", u, 4.272, -0.161, 0.06, 0.488, 0.057)
        p.beam("Satin", (u, 4.066, 0.172), (u, 4.321, -0.14), 0.031, 0.034, axis=X)
        for y in [4.268, 4.452]:
            p.screw(u, y, -0.124)
    for j in range(12):
        u = 0.357 * (j - 5.5)
        q = p.local(u, 0, 0.011)
        cone("Bone", q(0, 4.083, 0), q(0, 4.237, 0), 0.082, 0.122, 80)
        q.round("Matte", 0, 4.224, 0, 0.128, 0.032, n=86)
        q.round("Soil", 0, 4.245, 0, 0.117, 0.017, n=83)
        for i in range(6):
            root = q((i - 2.5) * 0.035, 4.245, 0.068)
            length = (
                0.114
                + vines.uniform(0.02, 0.111)
                + (0.36 if i == 2 and j in (2, 7, 10) else 0)
            )
            vines.strand(
                root,
                q.n,
                q.u,
                length,
                vines.uniform(0.117, 0.173),
                vines.uniform(-0.089, 0.087),
                0,
                0.745,
            )
    for u in (-1.845, 1.964):
        p.box("Polish", u, 4.174, -0.006, 0.062, 0.241, 0.141)
        p.round("Rubber", u, 4.298, 0, 0.028, 0.044)


def canopy(f):
    m.part = "Fascia"
    lintel(f.local(2.73, 0, 0), 10.83)
    lintel(Front(9.095, 6, 6.019, -Z), 3.91)
    for text, centre, mat in [
        ("Green", -0.664, "Forest"),
        ("gourmet", 0.514, "LimeGreen"),
    ]:
        raised(
            f,
            mat,
            centre,
            2.786,
            0.019,
            text,
            0.397,
            0.042,
            "Georgia Bold",
            divisions=92,
            rim=0.00138,
            steps=3,
        )
    for x in (-1.712, 0.408, 1.992, 3.802, 5.597, 7.806):
        p = f.local(x, 2.534, 0.066)
        p.box("Satin", 0, 0, 0, 0.097, 0.022, 0.137)
        p.tube("Polish", (0, -0.009, 0.023), (0, -0.026, 0.316), 0.0089)
        p.box("Steel", 0, -0.031, 0.307, 0.17, 0.033, 0.045)
        p.box("Milk", 0, -0.051, 0.303, 0.148, 0.012, 0.034)
    for z in [6.17, 11.21, 16.71]:
        p = Front(6.174, 6, z, -X)
        # 先に作った角柱に木の桟を固定する。前から見た継ぎ目とボルトの位置。
        p.box("Matte", 0, 3.716, 0, 0.209, 0.332, 0.041, 0.005)
        for j in range(3):
            for k in range(4):
                p.screw((j - 1) * 0.059, 3.604 + 0.075 * k, 0.022, Z, "Stud")
        p.box("Stainless", 0, 2.007, -0.174, 0.327, 0.019, 0.409)
        p.box("Seal", 0, 1.991, -0.177, 0.321, 0.006, 0.408)
        p.box("Satin", 0, 0.137, -0.167, 0.348, 0.256, 0.414)
        for side in [-1, 1]:
            p.box("Brushed", side * 0.149, 0.989, -0.167, 0.018, 1.954, 0.377)
    planters(f)


def suspended():
    m.part = "LightRail"
    runs = [
        ((10.994, 6.694), (9.703, 6.692)),
        ((9.703, 6.692), (7.811, 8.387)),
        ((7.811, 8.387), (7.811, 16.511)),
    ]
    for start, end in runs:
        a = np.array([start[0], 7.978, start[1]])
        b = np.array([end[0], 7.978, end[1]])
        d = unit(b - a)
        l = np.linalg.norm(b - a)
        p = Front(*((a + b) / 2), np.cross(d, Y))
        p.box("Stainless", 0, 0, 0, l + 0.038, 0.164, 0.607, 0.005)
        p.box("Brushed", 0, 0.009, 0.308, l + 0.022, 0.142, 0.021)
        p.box("Polish", 0, -0.078, 0.314, l + 0.018, 0.013, 0.023)
        p.box("Ink", 0, -0.089, 0, l, 0.014, 0.541)
        for j in range(round(l / 0.414)):
            u = (j + 0.5) * l / round(l / 0.414) - l / 2
            p.box("Aluminium", u, -0.107, 0, 0.172, 0.049, 0.459)
            p.box("Warm", u, -0.137, 0, 0.147, 0.011, 0.431)
        for i in range(round(l / 1.46) + 1):
            x = (l - 0.313) * (i / max(1, round(l / 1.46)) - 0.5)
            for j in [-1, 1]:
                p.round("Polish", x, 0.291, 0.21 * j, 0.013, 0.454)
                for h in [0.093, 0.48]:
                    p.round("Satin", x, h, 0.21 * j, 0.037, 0.044)
            p.box("Steel", x, 0.478, 0, 0.056, 0.049, 0.542)
    for u in (-0.04, 5.153):
        f = Front(7.498, 6, 8.69 + u, -X)
        medallion(f, "RoundLeaf", 0, 1.984, 0.036, 0.081, 0.011, 64)
        f.round("Polish", 0, 1.984, 0.015, 0.087, 0.041, Z, n=72)
        f.sign("DeliName", 1.34, 1.979, 0.023, 0.763, 0.105, "Satin", 0.031, 0.008)


def build(f):
    canopy(f)
    suspended()
