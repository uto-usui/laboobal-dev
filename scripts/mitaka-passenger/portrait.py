from math import atan2, cos, exp, pi, sin

import numpy as np
from features import face_material, gaze
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mesh import Surface, ease, material, texture

HEAD = {"head": 1}


def edge(a):
    # 角度は正面を 0 として耳を回り、左右の襟足で合流する。
    line = np.interp(
        abs(a),
        [0, 0.42, 0.69, 0.88, 1.05, 1.19, 1.31, 1.46, 1.64, 1.82, 2.04, 2.25, 2.66, pi],
        [
            0.49,
            0.47,
            0.51,
            0.405,
            0.255,
            0.02,
            -0.225,
            0.036,
            0.062,
            0.022,
            -0.27,
            -0.54,
            -0.743,
            -0.785,
        ],
    )
    return line + 0.021 * sin(4 * a) + 0.013 * sin(9 * a) + 0.006 * cos(17 * a)


def skin(points, faces, weights, arm):
    # 眉弓、眼窩、鼻翼、頬骨の高さを別々に整える。目の開口の外側は残す。
    x, y, z = points.T
    a = np.abs(x)

    def local(h, v, w, t):
        return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2) * np.clip(
            (z - 0.078) / 0.036, 0, 1
        )

    z += 0.0034 * local(0.029, 1.599, 0.026, 0.007) - 0.0036 * local(
        0.031, 1.584, 0.015, 0.0048
    )
    z += 0.0028 * local(0.014, 1.544, 0.004, 0.005) - 0.0015 * local(
        0.019, 1.541, 0.003, 0.005
    )
    z += 0.0032 * local(0.045, 1.557, 0.016, 0.012) - 0.0029 * local(
        0.045, 1.53, 0.018, 0.021
    )
    z += 0.003 * local(0, 1.487, 0.026, 0.011)
    body = Surface()
    indices = {}
    for face in faces:
        x, y, z = points[face].mean(axis=0)
        hand = 0.61 < y < 0.857 and all(
            any(
                k.startswith(
                    ("lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")
                )
                and val > 0.05
                for k, val in weights[i].items()
            )
            for i in face
        )
        if not hand and (y < 1.401 or (y < 1.435 and abs(x) > 0.088)):
            continue
        new = []
        for i in face:
            if i not in indices:
                x, y, z = points[i]
                a = abs(x)
                c = np.array([0.484, 0.259, 0.163])
                if y > 1.39:

                    def spot(h, v, w, t):
                        return exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2) * ease(
                            (z - 0.06) / 0.043
                        )

                    c += np.array([0.052, -0.016, -0.009]) * spot(
                        0.043, 1.552, 0.022, 0.022
                    )
                    c *= (
                        1
                        - 0.48 * spot(0.031, 1.589, 0.023, 0.010)
                        - 0.24 * spot(0.034, 1.575, 0.017, 0.005)
                    )
                    c *= (
                        1
                        - 0.64 * spot(0.0105, 1.537, 0.005, 0.0025)
                        - 0.32 * spot(0.018, 1.542, 0.0027, 0.005)
                    )
                    c *= 1 - 0.24 * spot(
                        0.019 + 0.54 * (1.54 - y), 1.526, 0.0027, 0.014
                    )
                    boundary = (
                        1.513 - 0.0023 * (a / 0.023) ** 2 + 0.00088 * sin(205 * a)
                    )
                    c += np.array([-0.029, -0.105, -0.048]) * spot(
                        0, boundary, 0.023, 0.006
                    )
                    c *= (
                        1
                        - 0.63 * spot(0, boundary, 0.025, 0.0013)
                        - 0.25 * spot(0.023, 1.511, 0.003, 0.003)
                    )
                    c *= (
                        1
                        - 0.34 * spot(0, 1.5, 0.021, 0.0037)
                        - 0.17 * spot(0.006, 1.527, 0.003, 0.005)
                    )
                    c *= 1 - 0.53 * ease((1.488 - y) / 0.03) * ease((0.122 - z) / 0.05)
                    c *= (
                        1
                        - 0.29 * spot(0.038, 1.499, 0.033, 0.024)
                        - 0.18 * spot(0.009, 1.525, 0.018, 0.005)
                    )
                    ear = ease((a - 0.065) / 0.012) * ease((1.616 - y) / 0.019)
                    c *= 1 - ear * (
                        0.36
                        + 0.31
                        * exp(-(((z - 0.033) / 0.009) ** 2) - ((y - 1.56) / 0.016) ** 2)
                    )
                    c *= 1 + 0.042 * sin(x * 622 + y * 382) * cos(z * 822)
                    # 地肌の頂点色から根元まで連続させ、毛先が透けても黒い縁を作らない。
                    az = atan2(x, z - 0.036)
                    latitude = atan2(y - 1.606, np.hypot(x, z - 0.036))
                    density = ease((latitude - edge(az) + 0.085) / 0.33)
                    c = c * (1 - density) + np.array([0.024, 0.016, 0.012]) * density
                    w = {
                        k: v for k, v in weights[i].items() if k in arm.data.bones
                    } or HEAD
                else:
                    w = weights[i]
                pos = points[i].copy()
                # 襟の内側まで首を残す。肩へ広がる面は台襟の内側に収める。
                if 1.385 < y < 1.483:
                    r = np.hypot(x, z - 0.022)
                    k = 1 - ease((1.483 - y) / 0.031) * max(
                        0, 1 - 0.0585 / max(0.001, r)
                    )
                    pos[0] *= k
                    pos[2] = 0.022 + (z - 0.022) * k
                indices[i] = body.add(
                    pos,
                    w,
                    (
                        (atan2(x, z - 0.03) / (2 * pi) + 0.5, (y - 1.405) / 0.31)
                        if y > 1.39
                        else (x, 0.89 + y - 0.83)
                    ),
                    np.maximum(0.009, c),
                )
            new.append(indices[i])
        body.f.append(new)
    body.build("Skin", face_material(), arm)
    hull = BVHTree.FromPolygons(points.tolist(), faces)
    gaze(hull, arm)
    return hull


def locks(hull, arm):
    rng = np.random.default_rng(129)
    # 4種類の毛束を横に並べる。下毛は密にし、生え際には細い束を使う。
    size = 1024
    alpha = np.zeros((size, size))
    tint = np.zeros_like(alpha)
    y, x = (np.arange(size)[:, None] / size, np.arange(256)[None, :] / 256)
    for i, count in enumerate([100, 59, 19, 7]):
        mask = alpha[:, 256 * i : 256 * (i + 1)]
        color = tint[:, 256 * i : 256 * (i + 1)]
        for _ in range(count):
            start = rng.uniform(0.084, 0.916)
            strand = (
                0.5
                + (start - 0.5) * (1 - 0.38 * y)
                + rng.uniform(-0.072, 0.072) * np.sin(3.7 * y)
            )
            tip = rng.uniform(0.62, 1)
            amount = np.clip(1.65 - abs(x - strand) * 163, 0, 1) * np.clip(
                (tip - y) * 17, 0, 1
            )
            mask += amount
            color += amount * rng.uniform(0.57, 1.46)
    tones = (0.104 + 0.158 * y) * tint / np.maximum(0.1, alpha)
    rgba = np.stack(
        [tones, tones * 0.811, tones * 0.704, np.minimum(1, alpha)], axis=-1
    )
    mat = material("HairCards", (1, 1, 1), 0.54, hair=texture("Strands", rgba))
    origin = Vector((0, 1.606, 0.036))

    def scalp(a, b):
        n = Vector((sin(a) * cos(b), sin(b), cos(a) * cos(b)))
        point = hull.ray_cast(origin, n)[0]
        if point is None:
            raise ValueError("頭皮との交点がありません")
        return point, n

    cards = Surface()

    def ribbon(path, width, tile):
        # 束の横方向を毛流れと直交させる。UV の V 軸が常に根元から毛先を向く。
        previous = None
        for j, (center, normal) in enumerate(path):
            t = j / (len(path) - 1)
            tangent = path[min(j + 1, len(path) - 1)][0] - path[max(j - 1, 0)][0]
            across = normal.cross(tangent).normalized()
            pair = [
                cards.add(
                    center + across * (u - 0.5) * width * (1 - 0.32 * t),
                    HEAD,
                    ((tile + 0.012 + 0.976 * u) / 4, 0.008 + 0.984 * t),
                )
                for u in [0, 1]
            ]
            if previous:
                cards.f.append((previous[0], pair[0], pair[1], previous[1]))
            previous = pair

    for layer, count in enumerate([2500, 2650, 1630]):
        for _ in range(count):
            a = rng.uniform(-pi, pi)
            boundary = edge(a)
            if layer == 1:
                # 耳際と襟足に短い毛を多く置き、輪郭は根元から少しずつ薄くする。
                b = boundary + rng.uniform(-0.08, 0.25)
            else:
                b = rng.uniform(boundary + 0.21, pi / 2 - 0.006)
            top = ease((b - 0.18) / 0.93)
            fringe = ease((cos(a) - 0.31) / 0.6)
            if layer == 0:
                arc = rng.uniform(0.12, 0.31)
                sweep = 0.057 + 0.11 * top
                lift = 0.0025 + 0.0024 * top
                width = 0.0076
                tile = 0 if b - boundary > 0.38 else 2
            elif layer == 1:
                arc = rng.uniform(0.046, 0.125)
                sweep = 0.023 * sin(a) + 0.062 * fringe
                lift = rng.uniform(0.00087, 0.0026)
                width = rng.uniform(0.0027, 0.0063)
                tile = 3 if b - boundary < 0.095 else 2
            else:
                # こめかみ上の分け目から額を横切らせ、側頭部では後ろへ寝かせる。
                arc = rng.uniform(0.21, 0.39) + 0.33 * top
                sweep = (0.19 * sin(a) + fringe * (0.74 if a > -0.65 else -0.33)) * (
                    0.38 + 0.83 * top
                )
                lift = (0.0024 + 0.008 * top + 0.0051 * fringe) * rng.uniform(
                    0.77, 1.18
                )
                width = rng.uniform(0.003, 0.009)
                tile = 1 if rng.random() < 0.72 else 2
            sweep += rng.normal(0, 0.027)
            end = max(b - arc, edge(a + sweep) + rng.uniform(0.054, 0.268))
            if layer == 1:
                end = b + (arc if fringe > 0.68 else -arc)
            if layer == 2 and fringe > 0.55:
                end = max(b - arc, edge(a + sweep) + rng.uniform(-0.047, 0.198))
            if layer != 1 and end > b - 0.035:
                continue
            if layer != 1 and end - edge(a + sweep) < 0.19 and fringe < 0.55:
                tile = 2
                width *= 0.6
            path = []
            for j in range(7):
                t = j / 6
                theta = a + sweep * t
                lat = b + (end - b) * t + 0.068 * fringe * sin(pi * t) * (layer == 2)
                p, n = scalp(theta, lat)
                offset = -0.00044 + lift * sin(2.57 * t) + 0.00096 * t
                path.append((p + n * offset, n))
            ribbon(path, width, tile)
    cards.build("HairCards", mat, arm)
