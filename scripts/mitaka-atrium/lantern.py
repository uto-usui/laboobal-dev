"""吹き抜けの四重灯と中央の角柱。"""

import itertools
from math import cos, pi, sin

import numpy as np
import profiles as m
from assembly import bolt, ceiling, center, gallery, lantern
from profiles import TAU, X, Y, Z, hoop, member, panel, pipe


def ring_set():
    m.part = "Lamp"
    outer = lantern["radius"]
    # 灯具の下端。輪の幅と段差は外径に対する写真上の幅で決めた。
    for i, (inset, drop) in enumerate(lantern["rings"]):
        radius = outer - inset
        pivot = center - Y * drop
        for side in (0, -0.159):
            hoop(
                "Bronze", pivot + 0.011 * Y, radius + side - 0.011, 0.019, 0.037, 0.0028
            )
            hoop(
                "Bronze", pivot + 0.127 * Y, radius + side - 0.011, 0.024, 0.023, 0.0028
            )
            hoop(
                "Bronze", pivot - 0.004 * Y, radius + side - 0.011, 0.031, 0.018, 0.003
            )
        hoop("Opal", pivot + 0.071 * Y, radius - 0.013, 0.013, 0.098)
        hoop("Opal", pivot + 0.071 * Y, radius - 0.167, 0.013, 0.098)
        hoop("Bronze", pivot + 0.135 * Y, radius - 0.09, 0.18, 0.019)
        # 接合部は白いパッキンを 2 枚の乳白板で挟む。
        divs = [24, 22, 20, 18][i]
        pitch = TAU / divs
        for j in range(divs):
            angle = pitch * j + 0.104
            half = 0.0028 / radius
            hoop(
                "Diffuser",
                pivot + 0.017 * Y,
                radius - 0.09,
                0.135,
                0.034,
                0.003,
                angle + half,
                angle + pitch - half,
            )
            hoop(
                "Opal",
                pivot + 0.017 * Y,
                radius - 0.09,
                0.136,
                0.028,
                0.0016,
                angle - half,
                angle + half,
            )
            a = np.array([cos(angle), 0, sin(angle)])
            member(
                "Angle",
                pivot + a * (radius - 0.20) + Y * 0.152,
                pivot + a * (radius + 0.02) + Y * 0.152,
                0.013,
                0.048,
            )
            for r in [radius - 0.022, radius - 0.158]:
                bolt(pivot + a * r - 0.013 * Y, -Y, "Screw")
    for j in range(8):
        angle = pi * 0.25 * j + 0.132
        u = np.array([cos(angle), 0, sin(angle)])
        v = np.cross(u, Y)
        base = center + u * 2.26
        anchor = center + (ceiling - center[1]) * Y + u * 2.26
        # 顎付きの取付座、ナットと割りピン。棹の端を横桟の中まで通す。
        pipe("Bronze", anchor - 0.024 * Y, anchor + 0.008 * Y, 0.104)
        pipe("Steel", anchor - 0.071 * Y, anchor - 0.022 * Y, 0.045)
        pipe("Angle", anchor - 0.068 * Y, base + 0.145 * Y, 0.0155)
        pipe("Steel", base + 0.18 * Y, base + 0.327 * Y, 0.024)
        pipe("Bronze", base + 0.159 * Y, base + 0.20 * Y, 0.043)
        for s in (-1, 1):
            bolt(base + Y * 0.269 + s * v * 0.021, s * v, "Bolt", 0.91)
        member(
            "Bronze",
            center + u * 0.42 + 0.217 * Y,
            center + u * 2.422 + 0.217 * Y,
            0.088,
            0.055,
        )
        for inset, drop in lantern["rings"]:
            radius = outer - inset - 0.09
            p = center + radius * u
            q = p + Y * (0.118 - drop)
            member("Bronze", p + 0.223 * Y, q, 0.043, 0.048, u)
            member("Angle", q - 0.104 * u, q + 0.104 * u, 0.034, 0.063)
            for s in (-1, 1):
                bolt(q + s * 0.032 * v, s * v, "Screw")
        # 小型スポットには奥に引っ込んだレンズと遮光筒がある。
        foot = center + 1.296 * u
        pipe("Angle", foot + 0.233 * Y, foot - 0.52 * Y, 0.012)
        pipe("Bronze", foot - 0.506 * Y, foot - 0.654 * Y, 0.078)
        pipe("Steel", foot - 0.628 * Y, foot - 0.661 * Y, 0.069)
        pipe("Spot", foot - 0.646 * Y, foot - 0.667 * Y, 0.059)
        pipe("Angle", foot - 0.489 * Y, foot - 0.515 * Y, 0.053)
        if j % 2 == 0:
            points = [
                foot + 0.21 * Y + v * 0.042,
                foot + 0.18 * Y + v * 0.078,
                foot + 0.08 * Y + v * 0.094,
                foot - 0.19 * Y + v * 0.082,
                foot - 0.304 * Y + v * 0.069,
                foot - 0.496 * Y + v * 0.03,
            ]
            m.cable("Casing", points, 0.0052)
    # 平行に走る細い金物は各段の縁をまたぎ、背面の給電レールへつながる。
    for a in (4.45, 4.613, 4.776, 1.309, 1.472, 1.635):
        u = np.array([cos(a), 0, sin(a)])
        v = np.cross(u, Y)
        points = []
        for inset, drop in lantern["rings"]:
            p = center + u * (outer - inset - 0.09) - Y * drop
            points.append(p)
            member(
                "Bronze",
                p - 0.111 * u - 0.016 * Y,
                p + 0.111 * u - 0.016 * Y,
                0.028,
                0.031,
            )
            for sign in (-1, 1):
                bolt(p - 0.029 * Y + sign * 0.081 * u, -Y, "Screw")
                member(
                    "Bronze",
                    p + 0.103 * u * sign - 0.014 * Y,
                    p + 0.103 * u * sign + 0.148 * Y,
                    0.024,
                    0.038,
                    u,
                )
        for p, q in itertools.pairwise(points):
            member(
                "Bronze",
                p - 0.091 * u + 0.101 * Y,
                q + 0.094 * u + 0.086 * Y,
                0.052,
                0.034,
                v,
            )
        member(
            "Angle",
            points[0] + Y * 0.15,
            points[0] + Y * (ceiling - center[1]),
            0.032,
            0.049,
            u,
        )
    for a in (2.762, 5.39):
        u = np.array([cos(a), 0, sin(a)])
        at = center + 1.32 * u
        member("Bronze", at + 0.218 * Y, at - 0.57 * Y, 0.034, 0.034)
        pipe("Angle", at - 0.54 * Y, at - 0.694 * Y, 0.083)
        pipe("Satin", at - 0.675 * Y, at - 0.701 * Y, 0.076)
        pipe("Spot", at - 0.696 * Y, at - 0.708 * Y, 0.063)
    # スポットを支える桟と照明用の配線。
    for a in (-1.0, 1.0):
        at = center + Z * a * 0.51
        member(
            "Bronze", at - X * 1.23 + Y * 0.199, at + X * 1.23 + Y * 0.199, 0.057, 0.069
        )
        for x in (-0.66, 0.66):
            pipe(
                "Angle",
                at + X * x + Y * 0.202,
                at + X * x + Y * (ceiling - center[1]),
                0.014,
            )
    for x in (-0.78, 0.84):
        for z in (-0.68, 0.68):
            p = center + X * x + Z * z
            pipe("Bronze", p + Y * 0.202, p - 0.419 * Y, 0.012)
            pipe("Angle", p - Y * 0.37, p - Y * 0.529, 0.071)
            pipe("Spot", p - Y * 0.52, p - Y * 0.537, 0.053)
    trough()


def trough():
    m.part = "Basket"
    mid = center - 0.967 * Y
    for radius in (1.115, 1.314):
        hoop("Bronze", mid, radius, 0.018, 0.169, 0.0034)
        hoop("Angle", mid + 0.086 * Y, radius, 0.039, 0.021)
        hoop("Angle", mid - 0.076 * Y, radius, 0.028, 0.018)
    hoop("Soil", mid + 0.043 * Y, 1.215, 0.19, 0.05, 0.004)
    hoop("Angle", mid - 0.07 * Y, 1.218, 0.219, 0.022)
    for i in range(8):
        angle = TAU * i / 8 + 0.132
        a = np.array([cos(angle), 0, sin(angle)])
        b = np.cross(a, Y)
        at = mid + 1.302 * a
        member(
            "Bronze",
            at - 0.202 * a - 0.097 * Y,
            at + 0.028 * a - 0.097 * Y,
            0.023,
            0.044,
        )
        for s in (-1, 1):
            p = at + s * 0.033 * b
            pipe("Satin", p - 0.099 * Y, p + 1.182 * Y, 0.005)
            pipe("Steel", p + 0.253 * Y, p + 0.358 * Y, 0.011)
            bolt(p - 0.099 * Y, -Y, "Bolt", 0.9)


def column():
    m.part = "Pier"
    x, z = lantern["x"] + 0.234, lantern["z"]
    base, top = 9.15, lantern["y"] - 0.64
    # 黒い押し縁と、内側の石目板を別の奥行きにする。
    panel("Panel", (x, (base + top) / 2, z), (1.391, top - base, 0.96), 0.0045)
    for i in (-1, 1):
        for j in (-1, 1):
            panel(
                "Bronze",
                (x + i * 0.711, (base + top) / 2, z + j * 0.487),
                (0.062, top - base, 0.061),
            )
            panel(
                "Angle",
                (x + i * 0.717, (base + top) / 2, z + j * 0.450),
                (0.021, top - base, 0.017),
            )
        for level in (9.178, 9.356, 10.651, 10.795, 11.643, 11.767, top):
            panel("Bronze", (x, level, z + 0.493 * i), (1.436, 0.036, 0.043))
            panel("Bronze", (x + 0.711 * i, level, z), (0.046, 0.036, 0.969))
    # 1 階上の床の縁は、柱の手前から折れてエスカレーター脇に回る。
    for dx in (0, 0.065):
        panel("Angle", (gallery + 0.16 + dx, 10.38, z), (0.052, 0.075, 0.838))
