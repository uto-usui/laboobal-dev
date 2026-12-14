"""額の片側から斜めに流し、耳上と襟足まで毛を残した短髪。"""

from math import cos, pi, sin, tau

import numpy as np
from mathutils import Vector

from mesh import ease, material
from parts.hair import FINE, LOCK, WISP, Groom, direction, strands


def outline(a):
    a = (a + pi) % tau - pi
    # 額から襟足へ、方位ごとに頭皮の中心から見た生え際の仰角を指定する。
    edge = np.interp(
        abs(a),
        [
            0,
            0.19,
            0.32,
            0.46,
            0.56,
            0.7,
            0.84,
            0.95,
            1.07,
            1.17,
            1.28,
            1.46,
            1.68,
            1.8,
            1.93,
            2.06,
            2.21,
            2.49,
            2.84,
            pi,
        ],
        [
            0.164,
            0.14,
            0.133,
            0.14,
            0.09,
            -0.025,
            -0.161,
            -0.325,
            -0.527,
            -0.69,
            -0.4,
            -0.225,
            -0.234,
            -0.345,
            -0.725,
            -1.005,
            -1.068,
            -1.060,
            -1.058,
            -1.048,
        ],
    )
    # 分け目は片側を広く開け、細い毛束の間にも額がのぞく段差を残す。
    part = 0.102 * np.exp(-(((a + 0.46) / 0.135) ** 2)) + 0.035 * np.exp(
        -(((a - 0.18) / 0.077) ** 2)
    )
    fringe = -0.042 * sin(3 * a) + 0.034 * sin(8 * a) + 0.017 * cos(19 * a)
    nape = 0.004 * sin(13 * a) + 0.003 * cos(22 * a)
    return (
        edge
        + part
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
                    -1.034 + 0.011 * sin(23 * angle),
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
        tip = max(0.06, outline(end) + r.uniform(-0.042, 0.38))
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
    fine_edges(groom, outline)
    # 頭皮から離れる前髪は額の曲面をなぞらず、根元から毛先まで弧を描く。
    for _ in range(135):
        side = r.uniform(-0.63, 0.78)
        end = Vector(
            (
                0.065 * side,
                1.641
                + r.uniform(-0.009, 0.011)
                - 0.027 * side
                + 0.008 * sin(11 * side)
                + 0.004 * cos(26 * side),
                0.16 - 0.034 * side**2 + r.uniform(-0.008, 0.009),
            )
        )
        root = direction(side * 0.6 - 0.43, r.uniform(0.71, 1.21))
        origin = groom.scalp(root, 0)[0]
        elbow = Vector((end.x - 0.029, r.uniform(1.68, 1.719), end.z - 0.005))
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


def fine_edges(groom, outline):
    r = groom.rng
    # 襟足の密度を変えても額側の毛束の配置が変わらないよう別の乱数列を使う。
    nape = np.random.default_rng(612)
    # 生え際を太い束で切り揃えず、根元に沿う短い毛を異なる長さで残す。
    for i in range(1500):
        a = r.uniform(-pi, pi)
        front = ease((cos(a) - 0.49) / 0.39)
        edge = outline(a)
        turn = r.normal(0.07, 0.038) + front * (
            0.225 + 0.078 * sin(11 * a) if a > -0.5 else -0.17
        )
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
        length = r.uniform(-0.025, 0.044)
        low = edge < -0.92
        if low:
            length = (
                nape.uniform(-0.046, 0.006) if not short else nape.uniform(-0.013, 0.01)
            )
            turn += nape.normal(0, 0.031)
            start = max(root + 0.076, start)
        elif not short:
            length += front * (0.054 * sin(21 * a) + 0.019 * sin(42 * a) + 0.018)
        finish = edge - length
        path = []
        for j in range(7):
            t = j / 6
            angle = a - turn * (1 - t)
            if low:
                # 角度を等分すると首の下側だけが長く伸びる。根元を浮かせて先端ほど細かく刻む。
                lat = finish + (start - finish) * (1 - t) ** 2.14
                normal = direction(angle, 0)
                point, _ = groom.scalp(direction(angle, lat), 0)
                path.append(
                    (point + normal * (0.0032 + height * sin(2.98 * t)), normal)
                )
            else:
                n = direction(angle, start + (finish - start) * t)
                path.append(groom.scalp(n, 0.0007 + height * sin(2.72 * t)))
        width = r.uniform(0.0014, 0.0035)
        tile = FINE if short or i % 2 else WISP
        if low:
            width *= 1.16
            tile = FINE if short else WISP
        groom.ribbon(path, width, tile, 0.51, 0.985 if low else 0.955)
