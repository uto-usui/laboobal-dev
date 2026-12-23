"""窓から見える曲げ木の椅子と丸テーブル。脚の配置をそのまま床の陰に使う。"""

import json
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from display import Front, bead, oval, rotate, turned
from workshop import X, Y, Z, m, unit


def chair():
    m.part = "Bentwood"
    f = Front()
    for sign in [-1, 1]:
        # 後ろ脚の根元から背もたれまで木目を切らずに立ち上げる。
        a = sign * 0.178
        f.beam(
            "Beech",
            (sign * 0.186, 0.014, 0.163),
            (sign * 0.157, 0.406, 0.138),
            0.034,
            0.033,
            0.004,
        )
        pts = np.array(
            [
                (
                    sign * (0.163 + 0.016 * cos(t * 1.38 * pi)),
                    0.014 + 0.854 * t,
                    -0.153 - 0.049 * (2 * t - 1) ** 2 + 0.019 * sin(4 * t),
                )
                for t in np.linspace(0, 1, 79)
            ]
        )
        m.sweep(
            "Beech",
            pts,
            unit(np.gradient(pts, axis=0)),
            unit(np.cross(np.gradient(pts, axis=0), Z)),
            m.rect(0.038, 0.033, 0.004),
            0.0023,
            path_error=0.000037,
        )
        f.tube("Walnut", (a, 0.199, -0.165), (a * 0.963, 0.181, 0.145), 0.011)
        for u, v in ((a * 0.95, 0.146), (0.177 * sign, -0.153)):
            f.round("Steel", u, 0.372, v, 0.009, 0.043)
        for x, z in [(sign * 0.186, 0.163), (sign * 0.179, -0.202)]:
            f.round("Rubber", x, 0.009, z, 0.021, 0.018)
            f.round("Bronze", x, 0.021, z, 0.023, 0.026)
        for y in [0.223, 0.359]:
            x = sign * (0.203 - 0.074 * y)
            z = 0.164 - 0.061 * y
            f.round("Brass", x, y, z, 0.007, 0.006, X)
            f.box("Iron", x + sign * 0.003, y, z, 0.003, 0.009, 0.003, 0.0014)
    f.tube("Walnut", (-0.174, 0.185, 0.145), (0.174, 0.185, 0.145), 0.011)
    f.tube("Walnut", (-0.166, 0.181, -0.17), (0.167, 0.181, -0.17), 0.014)
    f.round("Beech", 0, 0.404, 0, 0.218, 0.042, n=130, bevel=0.003)
    f.round("Walnut", 0, 0.426, 0, 0.212, 0.012, n=130, bevel=0.003)
    oval(
        "Hide", np.array([0, 0.442, 0]), [0.217, 0.037, 0.213], 0.004, 1.93, power=0.914
    )
    bead("Piping", Y * 0.44, 0.216, 0.0031)
    for j, (height, width) in enumerate(
        [(0.829, 0.081), (0.712, 0.044), (0.575, 0.036)]
    ):
        ang = np.linspace(-0.91, 0.91, 51)
        path = np.stack(
            [
                0.217 * np.sin(ang),
                height + 0.013 * np.cos(ang),
                -0.268 + 0.199 * (1 - np.cos(ang)),
            ],
            axis=1,
        )
        m.sweep(
            "Beech" if not j else "Walnut",
            path,
            unit(np.gradient(path, axis=0)),
            unit(
                Y
                - unit(np.gradient(path, axis=0))
                * unit(np.gradient(path, axis=0))[:, 1:2]
            ),
            m.rect(width, 0.021, 0.004),
            0.0026,
            path_error=0.000045,
        )
        for hand in (-1, 1):
            for h in [-0.011, 0.011]:
                p = path[0 if hand < 0 else -1] + Y * h
                f.round("Brass", *(p - 0.012 * Z), 0.005, 0.006, Z)
    for s in (-1, 1):
        f.beam(
            "Beech",
            (0.161 * s, 0.55, -0.19),
            (0.16 * s, 0.649, -0.189),
            0.032,
            0.026,
            0.004,
        )
        for h in (0.588, 0.72, 0.842):
            f.beam(
                "Walnut",
                (0.167 * s, h, -0.214),
                (0.165 * s, h, -0.157),
                0.018,
                0.024,
                0.004,
                axis=Y,
            )


def pedestal():
    m.part = "Footing"
    f = Front()
    f.round("Rubber", 0, 0.007, 0, 0.212, 0.014, n=156)
    turned(
        "Iron",
        [
            (0.011, 0.209),
            (0.012, 0.214),
            (0.014, 0.216),
            (0.016, 0.216),
            (0.021, 0.211),
            (0.024, 0.195),
            (0.038, 0.077),
            (0.042, 0.064),
            (0.047, 0.053),
            (0.06, 0.045),
            (0.069, 0.042),
            (0.073, 0.039),
        ],
        sides=148,
    )
    f.round("Iron", 0, 0.379, 0, 0.033, 0.637, n=60)
    bead("Gold", 0.043 * Y, 0.055, 0.0032)
    f.round("Iron", 0, 0.673, 0, 0.072, 0.039, n=82)
    f.round("Iron", 0, 0.69, 0, 0.135, 0.016, n=115)
    for i in range(8):
        ang = i * pi / 4
        f.round("Satin", 0.098 * cos(ang), 0.68, 0.098 * sin(ang), 0.007, 0.011)
    m.part = "OakTop"
    turned(
        "Oak",
        [
            (0.696, 0.389),
            (0.697, 0.395),
            (0.7, 0.398),
            (0.704, 0.399),
            (0.73, 0.399),
            (0.734, 0.398),
            (0.737, 0.396),
            (0.738, 0.393),
        ],
        sides=208,
    )
    bead("Beech", 0.701 * Y, 0.396, 0.0037)
    bead("Oak", 0.731 * Y, 0.398, 0.0028)


def seating(f):
    chair()
    pedestal()
    m.part = "Seating"
    shade = []
    # 店内の配置は写真に見える前列を基準に、窓枠の後ろにも同じ大きさで回す。
    for i, (x, z, d, turn) in enumerate(
        [
            (3.65, -0.723, 0.727, 0.37),
            (5.718, -0.792, 0.807, -0.22),
            (7.37, -0.704, 0.722, 0.11),
            (9.36, -0.777, 0.763, -0.26),
            (3.18, -2.32, 0.689, -0.46),
            (4.87, -2.526, 0.712, 0.12),
            (6.73, -2.442, 0.778, 0.21),
            (8.856, -2.418, 0.723, -0.25),
            (3.154, -3.949, 0.716, 0.24),
            (9.532, -3.956, 0.782, -0.4),
        ]
    ):
        f.place("Footing", x, 0.011, z)
        radius = d / 0.798
        f.place(
            "OakTop",
            x,
            0.011,
            z,
            0.29 * i,
            scale=(radius, 1, radius),
            tint=(0.96, 0.89 + 0.079 * cos(17 * i), 0.88 + 0.108 * cos(11 * i)),
        )
        shade.append((x, -z, 0.209, 0.39))
        for side in [-1, 1]:
            pull = d * 0.5 + 0.157 + 0.049 * sin(i * 12 + side)
            u = x + side * pull * cos(turn)
            v = z + side * pull * sin(turn)
            if u < 2.55 or (u > 9.942 and z < -3):
                continue
            yaw = -side * pi / 2 - turn + 0.168 * cos(i * 3 + side)
            f.place(
                "Bentwood",
                u,
                0.012,
                v,
                yaw,
                tint=(0.91 + 0.09 * sin(i), 0.906 + 0.071 * cos(i * 2 + side), 0.941),
            )
            shade.append((u, -v, 0.127, 0.24))
            for a in (-1, 1):
                for leg in ((a * 0.186, 0, 0.163), (a * 0.179, 0, -0.202)):
                    lx, _, lz = rotate(yaw) @ leg
                    shade.append((u + lx, -v - lz, 0.023, 0.042))
        if i % 3 == 0:
            f.place("Mocha", x - 0.101, 0.755, z + 0.136, -0.17 * i)
            f.round("Cork", x - 0.101, 0.751, z + 0.136, 0.062, 0.006, n=64)
        if i % 3 != 2:
            g = f.local(x + 0.106, 0.749, z - 0.049, yaw=0.54 * i)
            turned(
                "China",
                [
                    (0, 0.042),
                    (0.001, 0.052),
                    (0.006, 0.081),
                    (0.009, 0.087),
                    (0.012, 0.086),
                    (0.0125, 0.082),
                    (0.009, 0.072),
                    (0.006, 0.051),
                ],
                g.origin,
                92,
            )
            g.place("Cappuccino", 0, 0.006, 0, 0.103)
            g.box("Cream", -0.135, 0.002, -0.03, 0.091, 0.004, 0.142, 0.0018)
            g.tube("Satin", (-0.153, 0.007, -0.086), (-0.13, 0.007, 0.029), 0.0034)
            oval(
                "Steel", g(-0.127, 0.009, 0.043), [0.012, 0.0028, 0.018], basis=g.basis
            )
    Path(".work/cafe/contacts.json").write_text(json.dumps(shade))
