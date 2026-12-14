from math import atan2, cos, exp, pi, sin

import bpy
import numpy as np
from anatomy import collar_top, neck_section, sculpt
from complexion import face_material, project_uv
from features import gaze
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
            0.421,
            0.413,
            0.452,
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
    z += 0.0028 * local(0.045, 1.557, 0.021, 0.017) - 0.0013 * local(
        0.045, 1.53, 0.018, 0.021
    )
    z += 0.0023 * local(0, 1.487, 0.029, 0.014)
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
                a = np.hypot(x, 0.0012)
                c = np.array([1.0, 1.0, 1.0])
                if y > 1.39:

                    def spot(h, v, w, t, a=a, y=y, z=z):
                        return exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2) * ease(
                            (z - 0.06) / 0.043
                        )

                    c *= 1 - 0.26 * spot(0.031, 1.588, 0.023, 0.01)
                    c *= (
                        1
                        - 0.45 * spot(0.0105, 1.537, 0.005, 0.0025)
                        - 0.20 * spot(0.018, 1.542, 0.0027, 0.005)
                    )
                    boundary = (
                        1.513 - 0.0023 * (a / 0.023) ** 2 + 0.00058 * sin(205 * a)
                    )
                    c *= (
                        1
                        - 0.42 * spot(0, boundary, 0.025, 0.0013)
                        - 0.32 * spot(0.023, 1.511, 0.003, 0.003)
                    )
                    c *= 1 - 0.18 * spot(0, 1.5, 0.021, 0.0037)
                    c *= 1 - 0.33 * ease((1.491 - y) / 0.033) * ease(
                        (0.122 - z) / 0.067
                    )
                    # 顎下の陰と台襟による遮蔽は別々に付ける。
                    angle = atan2(x, z - 0.022)
                    top = collar_top(angle)
                    c *= 1 - 0.49 * ease((top + 0.013 - y) / 0.014)
                    ear = ease((a - 0.065) / 0.012) * ease((1.616 - y) / 0.019)
                    c *= 1 - ear * (
                        0.23
                        + 0.31
                        * exp(-(((z - 0.033) / 0.009) ** 2) - ((y - 1.56) / 0.016) ** 2)
                    )
                    c *= np.array([1.0, 1 - 0.115 * ear, 1 - 0.105 * ear])
                    # 地肌の頂点色から根元まで連続させ、毛先が透けても黒い縁を作らない。
                    az = atan2(x, z - 0.036)
                    latitude = atan2(y - 1.606, np.hypot(x, z - 0.036))
                    density = ease((latitude - edge(az) + 0.05) / 0.211)
                    c = c * (1 - density) + np.array([0.024, 0.016, 0.012]) * density
                    w = {
                        k: v for k, v in weights[i].items() if k in arm.data.bones
                    } or HEAD
                else:
                    w = weights[i]
                pos = points[i].copy()
                if 1.385 < y < 1.509:
                    # 顎先を巻き込まないように首の後側だけを耳の下までつなぐ。
                    angle = atan2(x, z - 0.022)
                    limit = 1.48 + 0.029 * ease((abs(angle) - 0.95) / 0.62)
                    t = ease((limit - y) / 0.023)
                    shape = np.array(neck_section(angle, y))
                    pos += (shape - pos) * t
                    if y < collar_top(angle) + 0.012:
                        follow = ease((y - collar_top(angle)) / 0.012)
                        w = {key: value * follow for key, value in w.items()}
                        w["spine_03"] = w.get("spine_03", 0) + 1 - follow
                indices[i] = body.add(pos, w, project_uv(x, y, z), np.maximum(0.009, c))
            new.append(indices[i])
        body.f.append(new)
    obj = body.build("Skin", material("Fit", (1, 1, 1)), arm)
    # 変形前に細分割を確定させ、眉と生え際も書き出す面に沿わせる。
    bpy.context.view_layer.objects.active = obj
    smooth = obj.modifiers.new("Silhouette", "SUBSURF")
    smooth.levels = 2
    smooth.uv_smooth = "PRESERVE_BOUNDARIES"
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    sculpt(obj.data)
    # 細分割が終わった実座標を投影し、左右に分かれた元メッシュの UV は使わない。
    uv = obj.data.uv_layers.active.data
    for loop in obj.data.loops:
        x, z, y = obj.data.vertices[loop.vertex_index].co
        uv[loop.index].uv = project_uv(x, y, -z)
    # 後頭部は左右の UV を端で折り返し、顔の中央を横断する面を作らない。
    for polygon in obj.data.polygons:
        if (
            max(uv[k].uv.x for k in polygon.loop_indices)
            - min(uv[k].uv.x for k in polygon.loop_indices)
            > 0.5
        ):
            for k in polygon.loop_indices:
                if uv[k].uv.x < 0.5:
                    uv[k].uv.x += 1
    obj.data.materials[0] = face_material()
    hull = BVHTree.FromPolygons(
        [(v.co.x, v.co.z, -v.co.y) for v in obj.data.vertices],
        [tuple(f.vertices) for f in obj.data.polygons],
    )
    gaze(hull, arm, obj.data.materials[0])
    return hull


def locks(hull, arm):
    rng = np.random.default_rng(129)
    # 4種類の毛束を横に並べる。下毛は密にし、生え際には細い束を使う。
    size = 1024
    alpha = np.zeros((size, size))
    tint = np.zeros_like(alpha)
    y, x = (np.arange(size)[:, None] / size, np.arange(256)[None, :] / 256)
    for i, count in enumerate([76, 42, 22, 11]):
        mask = alpha[:, 256 * i : 256 * (i + 1)]
        color = tint[:, 256 * i : 256 * (i + 1)]
        for _ in range(count):
            start = rng.uniform(0.084, 0.916)
            strand = (
                0.5
                + (start - 0.5) * (1 - 0.14 * y)
                + rng.uniform(-0.021, 0.021) * np.sin(3.0 * y)
            )
            tip = rng.uniform(0.62, 1)
            amount = np.clip(1.45 - abs(x - strand) * 248 / (1 - 0.72 * y), 0, 1)
            amount *= np.clip((tip - y) * 7, 0, 1) * np.clip(y * 6.8, 0.09, 1)
            mask += amount
            color += amount * rng.uniform(0.57, 1.46)
    tones = (0.067 + 0.104 * y) * tint / np.maximum(0.1, alpha)
    rgba = np.stack(
        [tones, tones * 0.811, tones * 0.704, np.minimum(1, alpha)], axis=-1
    )
    mat = material("HairCards", (1, 1, 1), 0.40, hair=texture("Strands", rgba))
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
                    center + across * (u - 0.5) * width * (1 - 0.58 * t),
                    HEAD,
                    ((tile + 0.012 + 0.976 * u) / 4, 0.008 + 0.984 * t),
                )
                for u in [0, 1]
            ]
            if previous:
                cards.f.append((previous[0], pair[0], pair[1], previous[1]))
            previous = pair

    for layer, count in enumerate([4600, 3200, 2850]):
        for _ in range(count):
            a = rng.uniform(-pi, pi)
            boundary = edge(a)
            if layer == 1:
                # 耳際と襟足に短い毛を多く置き、輪郭は根元から少しずつ薄くする。
                b = boundary + rng.uniform(-0.024, 0.265)
            else:
                b = rng.uniform(boundary + 0.157, pi / 2 - 0.006)
            top = ease((b - 0.18) / 0.93)
            fringe = ease((cos(a) - 0.31) / 0.6)
            if layer == 0:
                arc = rng.uniform(0.12, 0.31)
                sweep = 0.044 + 0.14 * top
                lift = 0.0025 + 0.0024 * top
                width = 0.0055
                tile = 0 if b - boundary > 0.38 else 2
            elif layer == 1:
                arc = rng.uniform(0.046, 0.125)
                sweep = 0.023 * sin(a) + 0.062 * fringe
                lift = rng.uniform(0.00087, 0.0026)
                width = rng.uniform(0.0018, 0.0044)
                tile = 3 if b - boundary < 0.095 else 2
            else:
                # こめかみ上の分け目から額を横切らせ、側頭部では後ろへ寝かせる。
                arc = rng.uniform(0.24, 0.41) + 0.33 * top
                sweep = (0.19 * sin(a) + fringe * (0.55 if a > -0.65 else -0.28)) * (
                    0.38 + 0.83 * top
                )
                lift = (0.0018 + 0.0085 * top + 0.0067 * fringe) * rng.uniform(
                    0.77, 1.18
                )
                width = rng.uniform(0.0035, 0.0074)
                tile = 1 if rng.random() < 0.72 else 2
            sweep += rng.normal(0, 0.014)
            end = max(b - arc, edge(a + sweep) + rng.uniform(0.054, 0.268))
            if layer == 1:
                end = b + (arc if fringe > 0.68 else -arc)
            if layer == 2 and fringe > 0.55:
                end = max(b - arc, edge(a + sweep) + rng.uniform(-0.11, 0.165))
            if layer != 1 and end > b - 0.035:
                continue
            if layer != 1 and end - edge(a + sweep) < 0.19 and fringe < 0.55:
                tile = 2
                width *= 0.6
            path = []
            segments = 7 if layer == 2 else 4
            for j in range(segments + 1):
                t = j / segments
                theta = a + sweep * t
                lat = b + (end - b) * t
                p, n = scalp(theta, lat)
                offset = -0.00027 + lift * sin(2.68 * t) + 0.00074 * t
                path.append((p + n * offset, n))
            ribbon(path, width, tile)
    cards.build("HairCards", mat, arm)
