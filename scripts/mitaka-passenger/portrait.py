from math import atan2, cos, exp, pi, sin

import bpy
import numpy as np
from anatomy import collar_top, neck_section, sculpt
from complexion import face_material, project_uv
from features import gaze
from mathutils.bvhtree import BVHTree
from mesh import Surface, ease, material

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


def skin(
    points,
    faces,
    weights,
    arm,
    *,
    complexion=face_material,
    hair_edge=edge,
    eyes=None,
    grooming=None,
):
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
                    density = ease((latitude - hair_edge(az) + 0.05) / 0.211)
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
    obj.data.materials[0] = complexion()
    hull = BVHTree.FromPolygons(
        [(v.co.x, v.co.z, -v.co.y) for v in obj.data.vertices],
        [tuple(f.vertices) for f in obj.data.polygons],
    )
    gaze(hull, arm, obj.data.materials[0], eyes, grooming=grooming)
    return hull


def locks(hull, arm):
    from parts.hair import grow

    grow(hull, arm, "base")
