"""額の片側から斜めに流し、耳上と襟足まで毛を残した短髪。"""

from math import cos, pi, sin, tau

import numpy as np
from mathutils import Vector

from mesh import ease, material
from parts.hair import FINE, LOCK, WISP, Groom, direction, strands


def outline(a):
    a = (a + pi) % tau - pi
    # 耳輪の上だけ下げ幅を小さくし、もみあげと襟足へ回り込む。
    edge = np.interp(
        abs(a),
        [0, 0.25, 0.55, 0.78, 0.95, 1.06, 1.16, 1.26, 1.46, 1.8, 1.94, 2.16, 2.56, pi],
        [
            0.247,
            0.259,
            0.276,
            0.111,
            -0.11,
            -0.289,
            -0.496,
            -0.334,
            -0.137,
            -0.19,
            -0.393,
            -0.908,
            -0.966,
            -0.985,
        ],
    )
    # 襟足は首に沿って角度が急変する。額の細かな凹凸を後ろまで引き延ばさない。
    fringe = -0.049 * sin(3 * a) + 0.025 * sin(8 * a) + 0.011 * cos(19 * a)
    nape = 0.013 * sin(13 * a) + 0.009 * cos(22 * a)
    return (
        edge
        + fringe * np.clip((1.52 - abs(a)) / 0.55, 0, 1)
        + nape * np.clip((abs(a) - 2) / 0.45, 0, 1)
    )


def grow(hull, arm):
    groom = Groom(hull, "base")
    groom.undercoat(outline)
    r = groom.rng

    def tuft(a, b, turn, drop, rise, spread, loose=False):
        # 束の芯から細い毛先へ。途中までは同じ弧を通り、先端だけ長さと向きをばらす。
        for i in range(5):
            shift = r.normal(0, 0.027)
            length = r.uniform(0.95, 1.045)
            arch = rise * r.uniform(0.84, 1.12)
            curl = r.normal(0, 0.035)
            path = []
            for j in range(9):
                t = j / 8
                angle = a + shift + turn * t * length + curl * t * t
                lat = max(
                    -0.975 + 0.018 * sin(23 * angle),
                    b + shift * 0.56 - drop * t * length + spread * sin(pi * t),
                )
                lift = 0.00065 + arch * sin((1.74 if loose else 2.70) * t)
                path.append(groom.scalp(direction(angle, lat), lift))
            groom.ribbon(
                path,
                (0.005, 0.0037, 0.0029, 0.002, 0.0013)[i],
                (LOCK, WISP, WISP, FINE, FINE)[i],
                0.39,
                0.975,
            )

    # 耳の上では耳輪に沿い、後ろはつむじから襟足へ流す。
    for _ in range(890):
        a = r.uniform(-pi, pi)
        if abs(a) < 0.86:
            continue
        edge = outline(a)
        tip = r.uniform(edge + 0.03, 1.12)
        depth = ease((tip - edge) / 0.74)
        b = min(1.55, tip + r.uniform(0.24, 0.6))
        turn = 0.125 * sin(2 * a) + r.normal(0, 0.067)
        tuft(
            a - turn,
            b,
            turn,
            b - tip,
            0.003 + (0.005 + 0.012 * sin(a) ** 2) * depth,
            0.015,
        )
    # つむじが放射状に割れないように後頭部と額の毛を交差させる。
    for _ in range(202):
        a = r.uniform(-pi, pi)
        b = r.uniform(1.16, 1.71)
        tuft(
            a,
            b,
            r.normal(0.31, 0.26),
            r.uniform(0.3, 0.75),
            r.uniform(0.009, 0.021),
            0.044,
        )
    # 額の左から右に流れる長い束と、分け目で逆を向く短い束。
    for i in range(345):
        a = r.uniform(-0.75, 0.48)
        turn = r.uniform(0.31, 0.73) if a > -0.54 else r.uniform(-0.51, -0.13)
        end = a + turn
        tip = max(0.12, outline(end) + r.uniform(-0.008, 0.37))
        b = r.uniform(max(0.71, tip + 0.15), 1.45)
        rise = r.uniform(0.013, 0.026) * (1 - 0.42 * ease((abs(end) - 0.54) / 0.55))
        tuft(a, b, turn, b - tip, rise, r.uniform(0.012, 0.11), i % 3 == 0)
    for _ in range(48):
        a = r.uniform(-0.83, 0.12)
        tuft(
            a,
            r.uniform(0.61, 1.04),
            r.uniform(0.33, 0.78),
            r.uniform(-0.23, 0.16),
            r.uniform(0.020, 0.036),
            0.054,
            True,
        )
    # 生え際を太い束で切り揃えず、根元に沿う短い毛を異なる長さで残す。
    for i in range(1500):
        a = r.uniform(-pi, pi)
        front = ease((cos(a) - 0.49) / 0.39)
        edge = outline(a)
        turn = r.normal(0.07, 0.038) + front * (0.33 if a > -0.5 else -0.19)
        height = r.uniform(0.001, 0.005) + front * r.uniform(0.002, 0.010)
        # 短い産毛は下毛の縁で生やし、長い束の下からのぞかせる。
        short = i % 3 == 0
        if short:
            turn *= 0.27
            height *= 0.28
        root = outline(a - turn)
        start = (
            root + r.uniform(0.006, 0.09)
            if short
            else max(root, edge) + r.uniform(0.14, 0.33)
        )
        # 首のくびれに向けて毛が急に伸びるため、襟足だけ先端の振れ幅を絞る。
        finish = edge - r.uniform(-0.025, 0.044) * (0.37 if edge < -0.92 else 1)
        path = []
        for j in range(7):
            t = j / 6
            n = direction(a - turn * (1 - t), start + (finish - start) * t)
            path.append(groom.scalp(n, 0.0007 + height * sin(2.72 * t)))
        groom.ribbon(
            path,
            r.uniform(0.0014, 0.0035),
            FINE if short or i % 2 or edge < -0.85 else WISP,
            0.51,
            0.96,
        )
    # 頭皮から離れる前髪は額の曲面をなぞらず、根元から毛先まで弧を描く。
    for _ in range(135):
        side = r.uniform(-0.63, 0.78)
        end = Vector(
            (
                0.065 * side,
                1.649 + r.uniform(-0.016, 0.015) - 0.032 * side,
                0.16 - 0.034 * side**2 + r.uniform(-0.008, 0.009),
            )
        )
        root = direction(side * 0.6 - 0.43, r.uniform(0.71, 1.21))
        origin = groom.scalp(root, 0)[0]
        elbow = Vector((end.x - 0.037, r.uniform(1.68, 1.719), end.z - 0.005))
        for j in range(6):
            tip = end + Vector(r.normal(0, 0.0036, 3))
            base = origin + Vector(r.normal(0, 0.003, 3))
            mid = elbow + Vector(r.normal(0, 0.004, 3))
            path = []
            for t in np.linspace(0, 1, 10):
                pt = base * (1 - t) ** 2 + mid * 2 * t * (1 - t) + tip * t * t
                path.append((pt, (pt - Vector((0, 1.606, 0.036))).normalized()))
            groom.ribbon(
                path, r.uniform(0.0015, 0.0046), WISP if j < 3 else FINE, 0.56, 0.97
            )

    # 分け目から立つ毛と、こめかみから耳に向かう細い毛を混ぜる。
    for i in range(370):
        a = (
            r.uniform(-0.83, -0.32)
            if i < 100
            else r.choice([-1, 1]) * r.uniform(0.88, 1.59)
        )
        rise = r.uniform(0.019, 0.032) if i < 100 else r.uniform(0.006, 0.014)
        b = r.uniform(0.67, 1.10)
        edge = r.uniform(0.048, 0.54) if i >= 100 else r.uniform(1.03, 1.31)
        turn = r.uniform(0.04, 0.31) * np.sign(a)
        path = []
        for t in np.linspace(0, 1, 9):
            lat = b + (edge - b) * t
            n = direction(a + t * turn, lat)
            path.append(groom.scalp(n, 0.001 + rise * sin(2.25 * t)))
        groom.ribbon(
            path, r.uniform(0.0013, 0.0037), FINE if i % 2 else WISP, 0.6, 0.93
        )
    groom.wisps()
    mat = material("HairCards", (1, 1, 1), 0.55, hair=strands("hero"))
    groom.cards.build("HairCards", mat, arm)
