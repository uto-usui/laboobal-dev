"""乗客の鞄。型紙と金具の寸法は mm、骨とメッシュに渡す位置は m。"""

from itertools import pairwise
from math import cos, sin, tau

import numpy as np
from mesh import Surface, blend, ease, material, relief
from tailor import trunk

VARIANTS = {
    "none": {"slot": "bag"},
    "backpack": {"slot": "bag"},
    "shoulder": {"slot": "bag"},
    "tote": {
        "slot": "bag",
        "grip": {
            "side": "l",
            "upperarm": [0, 0, 0.174],
            "lowerarm": [0.02, 0, 0.04],
            "hand": [-0.02, 0, -0.162],
        },
    },
}

INK = (0.012, 0.014, 0.018)
WEB = (0.024, 0.026, 0.032)
NICKEL = (0.34, 0.31, 0.27)
BRASS = (0.46, 0.27, 0.106)
FRONT = (0, 0, 1)
BACK = (0, 0, -1)


def shoulder_weight(p):
    side = "l" if p[0] > 0 else "r"
    return blend("spine_03", "clavicle_" + side, 0.68 * ease((p[1] - 1310) / 100))


def unit(v):
    return v / np.linalg.norm(v)


def path(rows, steps):
    # 肩で紐がねじれるので、通過点と表の向きを一緒に補間する。
    rows = np.array([rows[0], *rows, rows[-1]], dtype=float)
    for a, b, c, d in zip(rows, rows[1:], rows[2:], rows[3:]):
        for i in range(steps):
            t = i / steps
            yield b + t * 0.5 * (
                c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))
            )
    yield rows[-1]


class Bag:
    def __init__(self, weight, fit=lambda p: p):
        self.layers = {
            name: Surface() for name in ("BagCloth", "BagLeather", "BagMetal")
        }
        self.weight = weight
        self.fit = fit

    def point(self, layer, p, uv, color, weight):
        world = self.fit(p)
        return layer.add(
            world * 0.001, (weight or self.weight)(world), np.array(uv) / 100, color
        )

    def panel(
        self, center, size, radius, color, *, leather=False, metal=False, shape=None
    ):
        """マチと表を丸くつなぎ、角の小さい金具も同じ方法で作る。"""
        layer = self.layers[
            "BagMetal" if metal else "BagLeather" if leather else "BagCloth"
        ]
        half = np.array(size) * 0.5
        inset = half - radius

        def samples(axis):
            r, h = inset[axis], half[axis]
            n = max(1, round(2 * r / 8))
            return np.r_[-h, -(h + r) / 2, np.linspace(-r, r, n + 1), (h + r) / 2, h]

        def face(i, sign):
            a, b = (i + 1) % 3, (i + 2) % 3
            us, vs = samples(a), samples(b)

            def at(u, v):
                p = np.zeros(3)
                p[i], p[a], p[b] = (
                    sign * half[i],
                    us[round(u * (len(us) - 1))],
                    vs[round(v * (len(vs) - 1))],
                )
                q = np.clip(p, -inset, inset)
                p = q + radius * unit(p - q)
                xyz = center + p
                if shape:
                    xyz = shape(*xyz)
                self.point(layer, xyz, p[[a, b]], color, None)

            layer.grid(len(us) - 1, len(vs) - 1, at, flip=sign < 0)

        for axis in range(3):
            face(axis, 1)
            face(axis, -1)

    def band(
        self,
        points,
        width,
        depth,
        color,
        *,
        normal=FRONT,
        leather=False,
        metal=False,
        weight=None,
        steps=5,
        piping=False,
    ):
        """紐の断面に厚みを持たせ、両縁を丸める。細い玉縁と引き手にも使う。"""
        layer = self.layers[
            "BagMetal" if metal else "BagLeather" if leather else "BagCloth"
        ]
        rows = np.array(list(path(points, steps)))
        tangents = np.gradient(rows[:, :3], axis=0)
        lengths = np.r_[
            0, np.cumsum(np.linalg.norm(np.diff(rows[:, :3], axis=0), axis=1))
        ]
        flat = width > 2 * depth
        count = 16 if flat else 10
        edges = [[], []]
        first = len(layer.v)
        for j, (row, t) in enumerate(zip(rows, tangents)):
            n = row[3:6] if len(row) > 3 else normal
            across = unit(np.cross(t, n))
            out = unit(np.cross(across, t))
            if piping:
                for side, edge in zip((-1, 1), edges):
                    edge.append(
                        [
                            *(
                                row[:3]
                                + across * side * (width / 2 - 2.8)
                                + out * depth * 0.41
                            ),
                            *out,
                        ]
                    )
            for i in range(count):
                angle = tau * i / count
                x, y = sin(angle), cos(angle)
                if flat:
                    x, y = np.sign([x, y]) * np.abs(np.round([x, y], 10)) ** 0.42
                dx = x * width * 0.5
                p = row[:3] + across * dx + out * (y * depth * 0.5)
                tone = 1.25 if flat and i in (3, 13) else 1
                k = self.point(
                    layer, p, (dx, lengths[j]), np.array(color) * tone, weight
                )
                if j:
                    l = k + 1 if i + 1 < count else k + 1 - count
                    layer.f.append((k - count, l - count, l, k))
        # 端面は独立した UV にして三角形に分け、法線マップの接線を保つ。
        for start, sign in [(first, 1), (len(layer.v) - count, -1)]:
            rim = []
            for i in range(count):
                k = start + i
                a = tau * i / count
                rim.append(
                    layer.add(
                        layer.v[k], layer.w[k], (0.5 * sin(a), 0.5 * cos(a)), color
                    )
                )
            for i in range(1, count - 1):
                layer.f.append((rim[0], rim[i], rim[i + 1])[::sign])

        if piping:
            for edge in edges:
                self.band(
                    edge, 2.6, 2.4, np.array(color) * 0.55, weight=weight, steps=1
                )

    def stitching(self, line, color, normal=FRONT):
        # 布が曲がっても針目がそろうよう、変形後の長さで区切る。
        layer = self.layers["BagLeather"]
        for a, b in pairwise(line):
            n = max(1, round(np.linalg.norm(b - a) / 4))
            width = unit(np.cross(b - a, normal)) * 0.38
            for i in range(n):
                p = a + (b - a) * (i + 0.12) / n
                q = a + (b - a) * (i + 0.88) / n
                loop = [p - width, p + width, q + width, q - width]
                layer.f.append(
                    tuple(
                        self.point(layer, v, uv, color, None)
                        for v, uv in zip(loop, [(0, 0), (1, 0), (1, 3), (0, 3)])
                    )
                )

    def build(self, arm):
        v, u = np.mgrid[:384, :384] / 384
        grain = np.random.default_rng(177).normal(0, 0.000012, v.shape)
        weave = 0.000027 * (
            np.cos(tau * 112 * u) + np.cos(tau * 112 * v)
        ) + 0.000015 * np.sin(tau * 56 * (u + v))
        for name, layer in self.layers.items():
            if not layer.v:
                continue
            metal = name == "BagMetal"
            cloth = name == "BagCloth"
            normal = (
                None
                if metal
                else relief(
                    name + "Normal", grain + weave if cloth else grain, 0.1, 0.1
                )
            )
            mat = material(
                name,
                (1, 1, 1),
                0.74 if cloth else 0.34 if metal else 0.45,
                normal=normal,
                vertex=True,
            )
            if metal:
                mat.node_tree.nodes["Principled BSDF"].inputs[
                    "Metallic"
                ].default_value = 0.78
            layer.build(name, mat, arm)


def backpack():
    bag = Bag(lambda p: {"spine_03": 1})
    navy = (0.022, 0.034, 0.063)

    def settle(x, y, z):
        # 上端を肩幅よりも細くし、荷物の膨らみを下に寄せる。
        t = (y - 970) / 416
        r = ease((-z - 108) / 75)
        x *= 1 - 0.085 * t - 0.12 * ease((t - 0.78) / 0.22)
        x += (1.3 * sin(y * 0.066) + 1.1 * cos(z * 0.061 + y * 0.027)) * r
        z += r * (
            22 * t * t
            + 2.3 * sin(x * 0.048 + 0.015 * y)
            + 1.4 * cos(0.062 * y + 0.027 * x)
        )
        y += r * (0.00046 * x * x * (1 - 2 * t) + 3.1 * sin(x * 0.031))
        return np.array([x, y, z])

    bag.panel((0, 1178, -166), (288, 416, 128), 38, navy, shape=settle)
    bag.panel((0, 1083, -232), (258, 197, 57), 24, (0.03, 0.045, 0.078), shape=settle)
    bag.panel((0, 1001, -173), (283, 61, 132), 26, INK, shape=settle)
    bag.band(
        [
            (-48, 1355, -130),
            (-43, 1401, -125),
            (-23, 1411, -121),
            (26, 1411, -123),
            (45, 1399, -124),
            (48, 1355, -130),
        ],
        19,
        7,
        WEB,
        normal=BACK,
    )
    for z in (-165, -192):
        line = [
            (-144, 1110),
            (-144, 1260),
            (-144, 1345),
            (-133, 1375),
            (-104, 1386),
            (0, 1386),
            (104, 1386),
            (133, 1375),
            (144, 1345),
            (144, 1260),
            (144, 1110),
        ]
        # 角の丸みに沿って天面から両脇に回す。
        line = [
            (*settle(x, y, z), x / 144, max(0, (y - 1340) / 42), -0.4) for x, y in line
        ]
        bag.band(line, 12, 3, INK)
        bag.band(line, 3, 4, (0.048, 0.047, 0.05))
    for s in (-1, 1):
        bag.panel(
            (137 * s, 1056, -169),
            (32, 131, 107),
            15,
            (0.019, 0.027, 0.05),
            shape=settle,
        )
        bag.band(
            [
                (*settle(s * x, 1115, z), s, 0, 0)
                for x, z in [
                    (133, -118),
                    (149, -130),
                    (153, -167),
                    (149, -207),
                    (133, -219),
                ]
            ],
            12,
            5,
            WEB,
        )
        bag.band(
            [
                (*settle(s * 124, y, z), s, 0, -1)
                for y, z in [
                    (1008, -250),
                    (1033, -251),
                    (1113, -251),
                    (1153, -249),
                    (1173, -239),
                ]
            ],
            4,
            4,
            INK,
        )
        strap = [
            (71, 1353, -132, 0.25, 0.1, -1),
            (89, 1384, -72, 0.52, 0.58, -0.84),
            (101, 1417, -22, 0.58, 1, -0.43),
            (105, 1427, 15, 0.58, 1, 0),
            (108, 1414, 55, 0.56, 1, 0.68),
            (106, 1377, 82, 0.54, 0.44, 1),
            (104, 1313, 103, 0.64, 0.26, 1),
            (101, 1248, 127, 0.72, 0.18, 1),
            (106, 1195, 141, 0.84, -0.1, 1),
            (117, 1144, 129, 1, -0.18, 1),
        ]
        strap = [(s * x, y, z, s * nx, ny, nz) for x, y, z, nx, ny, nz in strap]
        bag.band(strap, 48, 14, navy, weight=shoulder_weight, piping=True)
        # 下の細い紐は厚い上着でも胴と袖の間を通るよう、前後にも通過点を置く。
        bag.band(
            [
                strap[-2],
                strap[-1],
                (156 * s, 1095, 99, s, 0, 0.66),
                (179 * s, 1065, 27, s, 0, 0),
                (168 * s, 1045, -54, s, 0, -0.4),
                (119 * s, 1021, -139, s, 0, -0.6),
            ],
            22,
            4,
            WEB,
            weight=lambda p: trunk(p[1] * 0.001),
        )
        bag.band(
            [(s * 112, 1165, 139, s, 0, 1), (s * 119, 1140, 130, s, 0, 1)], 33, 12, INK
        )
        bag.band(
            [
                (s * 114, 1156, 141, s, 0, 1),
                (s * 126, 1123, 131, s, 0, 1),
                (s * 139, 1085, 123, s, 0, 1),
            ],
            20,
            4,
            WEB,
        )
    zipline = [settle(x, 1144 - 0.07 * x, -261) for x in range(-104, 105, 8)]
    bag.band(zipline, 10, 3.5, INK, normal=BACK, steps=2)
    bag.band(zipline, 3, 5, (0.064, 0.061, 0.059), normal=BACK, steps=2)
    for x, z in [(61, -192), (84, -165)]:
        bag.band(
            [
                settle(x, 1387, z),
                settle(x - 2, 1391, z - 6),
                settle(x - 4, 1389, z - 13),
            ],
            7,
            5,
            NICKEL,
            metal=True,
            normal=(0, 1, 0),
        )
        bag.band(
            [
                settle(x - 3, 1390, z - 10),
                settle(x - 9, 1386, -213),
                settle(x - 17, 1375, -225),
                settle(x - 21, 1349, -232),
            ],
            8,
            3,
            (0.115, 0.052, 0.026),
            leather=True,
            normal=(1, 0, 0),
        )
    x, y, z = -78, 1150, -261
    bag.band(
        [settle(x, y, z), settle(x - 3, y + 2, z - 12), settle(x - 6, y - 11, z - 17)],
        7,
        5,
        NICKEL,
        metal=True,
        normal=BACK,
    )
    bag.band(
        [
            settle(x - 6, y - 9, z - 17),
            settle(x - 11, y - 28, z - 17),
            settle(x - 15, y - 53, z - 14),
        ],
        8,
        3,
        (0.115, 0.052, 0.026),
        leather=True,
        normal=BACK,
    )
    bag.panel(
        (65, 1049, -262),
        (42, 34, 6),
        2,
        (0.195, 0.107, 0.048),
        leather=True,
        shape=settle,
    )
    bag.stitching(
        [
            settle(x, y, -265.6)
            for x, y in [(47, 1035), (83, 1035), (83, 1063), (47, 1063), (47, 1035)]
        ],
        (0.41, 0.239, 0.112),
        BACK,
    )
    return bag


def shoulder():
    # 左肩から右腰へ。肩から下がる部分は胸に沿わせ、袋は腰と一緒に動かす。
    def weights(p):
        if p[1] > 1310:
            return shoulder_weight(p)
        return trunk(p[1] * 0.001)

    bag = Bag(weights)
    canvas = (0.345, 0.273, 0.161)
    binding = (0.159, 0.106, 0.057)
    leather = (0.089, 0.032, 0.016)

    def drape(x, y, z):
        t = (y - 853) / 190
        x *= 0.97 + 0.03 * t
        y += 0.00048 * x * x + 1.7 * sin(0.03 * x)
        z += (
            -0.00062 * x * x
            + 2.4 * sin(y * 0.042 + x * 0.051)
            + 1.1 * sin(0.13 * x - 0.02 * y)
        ) * ease((z - 145) / 37)
        return np.array(
            [x * 0.992 - y * 0.126 + 68, y * 0.992 + x * 0.126, z + 9 + 0.25 * x]
        )

    bag.panel((0, 950, 178), (244, 182, 87), 26, canvas, shape=drape)
    bag.panel((0, 989, 222), (247, 124, 21), 10, (0.414, 0.333, 0.209), shape=drape)

    # 角の丸みに合わせ、袋とふたの玉縁も布と同じ間隔で曲げる。
    for x, y, z, r, top, width in [
        (120, 931, 230, 8, 1031, 6),
        (111, 870, 217, 15, 946, 4),
    ]:
        side = [(x, h) for h in range(top, y + r, -8)]
        side.extend(
            (x - r + r * cos(t), y + r - r * sin(t)) for t in np.linspace(0, tau / 4, 6)
        )
        line = [(-u, h) for u, h in side]
        line.extend((u, y) for u in np.arange(-x + r + 8, x - r, 8))
        line.extend(reversed(side))
        bag.band([drape(u, h, z) for u, h in line], width, width, binding, steps=2)

    bag.stitching(
        [drape(x, 936, 233.1) for x in range(-112, 113, 8)], (0.193, 0.133, 0.07)
    )
    for s in (-1, 1):
        bag.panel(
            (s * 72, 929, 231), (22, 61, 10), 4, leather, leather=True, shape=drape
        )
        bag.panel((s * 72, 921, 237), (13, 14, 6), 2.6, BRASS, metal=True, shape=drape)
    front = drape(57, 1040, 175)
    back = drape(-105, 1025, 171)
    strap = [
        (*front, 0, 0, 1),
        (5, 1081, 170, 0, 0.38, 1),
        (12, 1133, 150, 0, 0.17, 1),
        (29, 1198, 147, 0.04, 0, 1),
        (52, 1274, 137, 0.22, 0.2, 1),
        (85, 1352, 106, 0.39, 0.39, 1),
        (105, 1395, 76, 0.54, 0.85, 0.85),
        (111, 1419, 40, 0.64, 1, 0.27),
        (114, 1420, 2, 0.63, 1, -0.23),
        (110, 1400, -38, 0.55, 1, -0.71),
        (84, 1355, -90, 0.3, 0.62, -1),
        (31, 1281, -110, 0, 0, -1),
        (-60, 1174, -102, -0.3, 0, -1),
        (-146, 1110, -86, -0.9, 0, -1),
        (-177, 1083, -21, -1, 0, 0),
        (-181, 1054, 53, -1, 0, 0.23),
        (-171, 1030, 117, -1, 0, 0.17),
        (*back, -1, 0, 0.2),
    ]
    bag.band(strap, 32, 6, binding, piping=True)
    bag.band(
        [(22, 1170, 148, 0, 0, 1), (29, 1195, 148, 0, 0, 1)], 40, 10, BRASS, metal=True
    )
    bag.band([(16, 1148, 154), (23, 1176, 154), (28, 1191, 154)], 29, 3, binding)
    for point in [front, back]:
        bag.band(
            [point + (0, 15, 0), point, point + (0, -8, -2)],
            24,
            10,
            leather,
            leather=True,
        )
        bag.band([point + (-14, 11, 4), point + (14, 11, 4)], 5, 5, BRASS, metal=True)
    return bag


def tote():
    # 掌の小指側から人差し指側へ約18度傾く。手首のひねりで袋の長辺が進行方向に戻る。
    def palm(p):
        x, y, z = p
        return np.array(
            [184 + 0.305 * x + 0.952 * z, 733 + y, 36 - 0.952 * x + 0.305 * z]
        )

    bag = Bag(lambda p: {"hand_l": 1}, palm)
    hide = (0.087, 0.028, 0.021)
    edge = (0.031, 0.009, 0.008)

    def fold(x, y, z):
        t = (y + 410) / 264
        x *= 0.93 + 0.1 * t
        y += 0.00036 * x * x * (t**2) + 2.1 * sin(x * 0.031)
        z *= (
            1
            - 0.25 * t
            + 0.055 * cos(0.045 * x + 0.019 * y)
            + 0.045 * sin(0.077 * x - 0.023 * y)
        )
        return np.array([x, y, z])

    bag.panel((0, -278, 0), (316, 264, 91), 16, hide, leather=True, shape=fold)
    bag.panel((0, -149, 0), (298, 11, 47), 5, edge, leather=True, shape=fold)
    bag.band(
        [fold(x, -142, 0) for x in (-142, -99, 0, 99, 142)], 5, 5, NICKEL, metal=True
    )
    for s in (-1, 1):
        bag.stitching(
            [fold(x, -166, 46.3 * s) for x in range(-144, 145, 8)],
            (0.19, 0.081, 0.047),
            (0, 0, s),
        )
        bag.band(
            [fold(x, -151, s * 38) for x in (-151, -106, -54, 0, 54, 106, 151)],
            7,
            6,
            edge,
            leather=True,
        )
        bag.band(
            [
                fold(x, y, s * 45)
                for x, y in [
                    (-152, -163),
                    (-152, -231),
                    (-152, -325),
                    (-148, -388),
                    (-139, -403),
                    (-73, -405),
                    (0, -405),
                    (73, -405),
                    (139, -403),
                    (148, -388),
                    (152, -325),
                    (152, -231),
                    (152, -163),
                ]
            ],
            4,
            4,
            edge,
            leather=True,
        )
        for x in (-81, 81):
            bag.panel((x, -186, 46 * s), (22, 82, 7), 3, edge, leather=True, shape=fold)
            bag.stitching(
                [
                    fold(x + dx, y, 50.1 * s)
                    for dx, y in [(-8, -168), (-8, -222), (8, -222), (8, -168)]
                ],
                (0.153, 0.068, 0.034),
                (0, 0, s),
            )
            for y in [-210, -166]:
                bag.panel(
                    (x, y, 50 * s), (7, 7, 5), 2.35, BRASS, metal=True, shape=fold
                )
        handle = [
            (-82, -163, 36),
            (-81, -119, 29),
            (-72, -41, 14),
            (-60, -10, 7),
            (-39, -2, 5),
            (0, 0, 5),
            (46, 3, 5),
            (66, -10, 9),
            (77, -47, 17),
            (80, -116, 29),
            (82, -163, 36),
        ]
        bag.band([(x, y, s * z) for x, y, z in handle], 14, 10, edge, leather=True)
    return bag


def build(ctx, key):
    if key == "none":
        return
    {"backpack": backpack, "shoulder": shoulder, "tote": tote}[key]().build(ctx.arm)
