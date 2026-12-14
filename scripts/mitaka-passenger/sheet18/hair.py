"""設定画18の、分け目からこめかみへ流れる髪。"""

from math import cos, pi, sin, tau

import numpy as np

from hero.hair import fine_edges
from mesh import ease, material
from parts.hair import FINE, LOCK, WISP, Groom, direction, strands


def outline(a):
    a = (a + pi) % tau - pi
    # 18 の横顔の耳の高さは 453–627 px。もみあげは耳の前で 600 px まで届く。
    # 背面は耳の後ろを包み、首側は 750 px 付近で切れる。
    edge = np.interp(
        abs(a),
        [
            0,
            0.28,
            0.46,
            0.66,
            0.84,
            0.975,
            1.055,
            1.21,
            1.36,
            1.6,
            1.79,
            1.90,
            2.07,
            2.32,
            2.66,
            pi,
        ],
        [
            0.234,
            0.202,
            0.15,
            -0.033,
            -0.388,
            -0.69,
            -0.759,
            -0.42,
            -0.31,
            -0.25,
            -0.52,
            -0.895,
            -1.081,
            -1.083,
            -1.072,
            -1.058,
        ],
    )
    return (
        edge
        + (
            0.047 * cos(7 * a)
            + 0.015 * sin(21 * a)
            + 0.178 * np.exp(-(((a + 0.26) / 0.17) ** 2))
        )
        * np.clip((1.4 - abs(a)) / 0.65, 0, 1)
        + 0.003 * cos(13 * a)
    )


def grow(hull, arm):
    groom = Groom(hull, "base")
    groom.undercoat(outline)
    r = groom.rng

    def lock(a, b, end, tip, arch, part=False):
        for i in range(5):
            lift = arch * r.uniform(0.81, 1.16)
            delta = r.normal(0, 0.033)
            drift = r.normal(0, 0.043)
            drop = r.uniform(-0.07, 0.06)
            path = []
            for j in range(10):
                t = j / 9
                h = t * (1.45 - 0.45 * t)
                angle = a + (end - a) * h + delta + drift * t
                lat = b + (tip + drop - b) * t + 0.085 * sin(pi * t)
                lat = max(-1.026, lat)
                height = 0.001 + lift * sin(t * (2.69 if part else 2.49))
                path.append(groom.scalp(direction(angle, lat), height))
            groom.ribbon(
                path,
                (0.006, 0.005, 0.0035, 0.0027, 0.0017)[i],
                (LOCK, LOCK, WISP, WISP, FINE)[i],
                0.51,
                0.89,
            )

    # 後頭部はつむじを中心に分け、顔の両側では耳を包むように落とす。
    for _ in range(770):
        end = r.choice([-1, 1]) * r.uniform(0.85, pi)
        tip = r.uniform(outline(end) + 0.045, 1.03)
        b = min(1.57, tip + r.uniform(0.45, 0.91))
        a = end - 0.18 * sin(2 * end) - r.normal(0, 0.093)
        lift = (0.008 + 0.004 * ease((tip + 0.4) / 0.72)) * r.uniform(0.75, 1.2)
        lock(a, b, end, tip, lift)
    # 左寄りの分け目で立ち上げ、長い毛が眉の手前で下がる。
    for i in range(440):
        s = 1 if i % 5 < 3 else -1
        a = r.uniform(-0.49, -0.22)
        end = a + s * r.uniform(0.36, 1.68)
        tip = max(-0.16, outline(end) + r.uniform(0.065, 0.49))
        lock(a, r.uniform(0.97, 1.56), end, tip, r.uniform(0.009, 0.022), True)
    for _ in range(180):
        a = r.uniform(-pi, pi)
        lock(
            a,
            1.58,
            a + r.uniform(0.24, 0.76),
            r.uniform(0.62, 1.14),
            r.uniform(0.009, 0.018),
        )
    fine_edges(groom, outline)
    # 分け目のすき間から額にかかる細い毛。
    for _ in range(340):
        a = r.uniform(-0.41, -0.16)
        end = a + r.uniform(0.36, 1.12)
        b = r.uniform(0.71, 1.2)
        tip = 0.017 + 0.063 * sin(15 * end) + r.uniform(-0.07, 0.15)
        lift = r.uniform(0.012, 0.026)
        path = []
        for t in np.linspace(0, 1, 10):
            direction_at = direction(a + (end - a) * t, b + (tip - b) * t)
            path.append(groom.scalp(direction_at, 0.001 + lift * sin(t * 2.29)))
        groom.ribbon(path, r.uniform(0.0015, 0.0043), FINE, 0.6, 0.96)
    # 額の上を横切る束は根元から少し立ち上げ、先は細く不揃いに落とす。
    for i in range(156):
        a = r.uniform(-0.56, -0.23)
        end = r.choice([-0.59, 0.023, 0.34, 0.51, 0.65]) + r.normal(0, 0.04)
        stop = r.uniform(-0.076, 0.152)
        tips = r.uniform(0.011, 0.031)
        path = []
        for t in np.linspace(0, 1, 10):
            n = direction(a + (end - a) * t, 0.92 + (stop - 0.92) * t)
            path.append(groom.scalp(n, 0.001 + tips * sin(2.5 * t)))
        groom.ribbon(path, 0.0039, FINE if i % 3 else WISP, 0.6, 0.975)
    # つむじを囲む短い浮き毛。真横で額の上に少しだけ張り出す。
    for i in range(340):
        a = r.uniform(-1.12, 1.14)
        start = r.uniform(0.79, 1.5)
        tip = r.uniform(0.27, 0.73)
        drift = r.uniform(0.17, 0.52) * (1 if a > -0.33 else -1)
        height = r.uniform(0.011, 0.026)
        path = []
        for t in np.linspace(0, 1, 9):
            path.append(
                groom.scalp(
                    direction(a + t * drift, start + (tip - start) * t),
                    0.0006 + height * sin(2.05 * t),
                )
            )
        groom.ribbon(
            path, r.uniform(0.001, 0.0033), FINE if i % 3 else WISP, 0.62, 0.95
        )
    # 逆光でも耳の後ろに地肌が抜けないよう、襟足の上に斜めの束を重ねる。
    for i in range(210):
        a = r.uniform(1.89, 2 * pi - 1.89)
        end = outline(a) + r.uniform(0.01, 0.086)
        path = []
        for t in np.linspace(0, 1, 8):
            lat = end + (-0.38 - end) * (1 - t) ** 2
            path.append(
                groom.scalp(
                    direction(a + 0.08 * (1 - t), lat), 0.0025 + 0.004 * sin(2.8 * t)
                )
            )
        groom.ribbon(path, 0.0046, WISP if i % 2 else LOCK, 0.31, 0.86)
    groom.wisps()
    groom.cards.build(
        "HairCards", material("HairCards", (1, 1, 1), 0.51, hair=strands("hero")), arm
    )
