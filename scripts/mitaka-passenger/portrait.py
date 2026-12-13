from math import cos, exp, pi, sin, tau

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mesh import Surface, ease, material, relief, texture

HEAD = {"head": 1}


def skin(points, faces, weights, arm):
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
                c = np.array([0.57, 0.305, 0.188])
                if y > 1.39:

                    def spot(h, v, w, t):
                        return exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2) * ease(
                            (z - 0.06) / 0.043
                        )

                    c += np.array([0.052, -0.025, -0.011]) * spot(
                        0.046, 1.557, 0.026, 0.023
                    )
                    c *= (
                        1
                        - 0.37 * spot(0.031, 1.589, 0.027, 0.013)
                        - 0.29 * spot(0.011, 1.537, 0.007, 0.003)
                    )
                    c *= 1 - 0.34 * spot(0, 1.51, 0.028, 0.002)
                    c *= 1 - 0.28 * spot(0, 1.487, 0.06, 0.019)
                    c *= 1 - 0.45 * ease((1.49 - y) / 0.045)
                    c += np.array([-0.075, -0.15, -0.07]) * spot(0, 1.512, 0.026, 0.007)
                    c *= 1 - 0.32 * ease((a - 0.065) / 0.019) * ease(
                        (1.603 - y) / 0.024
                    )
                    c *= 1 - 0.22 * ease((1.517 - y) / 0.02) * ease((z - 0.115) / 0.02)
                    c *= 1 - 0.16 * spot(0.018, 1.533, 0.026, 0.004)
                    c *= 1 - 0.12 * spot(0.04, 1.574, 0.017, 0.004)
                    c += np.array([0.034, -0.003, -0.01]) * spot(
                        0.022, 1.542, 0.025, 0.014
                    )
                    c *= 1 + 0.025 * sin(x * 622 + y * 382) * cos(z * 822)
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
                        0, 1 - 0.054 / max(0.001, r)
                    )
                    pos[0] *= k
                    pos[2] = 0.022 + (z - 0.022) * k
                indices[i] = body.add(
                    pos, w, (x * 4 + 0.5, (y - 1.45) * 4), np.maximum(0.009, c)
                )
            new.append(indices[i])
        body.f.append(new)
    grain = np.random.default_rng(91).normal(0, 0.000012, (512, 512))
    mat = material(
        "Skin", (1, 1, 1), 0.53, relief("Pores", grain, 0.25, 0.25), vertex=True
    )
    v, u = np.mgrid[:512, :512] / 512
    rough = 0.58 + 0.055 * np.sin(12 * u) * np.sin(11 * v) + grain * 2200
    rough -= 0.20 * np.exp(-(((u - 0.5) / 0.082) ** 2) - ((v - 0.405) / 0.109) ** 2)
    rough -= 0.12 * np.exp(-(((u - 0.5) / 0.22) ** 2) - ((v - 0.74) / 0.109) ** 2)
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = texture("SkinRoughness", np.stack([rough] * 3, axis=-1))
    tree.links.new(
        node.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Roughness"]
    )
    body.build("Skin", mat, arm)
    eyes, iris, pupil, brows, tear = [Surface() for _ in range(5)]
    hull = BVHTree.FromPolygons(points.tolist(), faces)
    lids, lash = Surface(), Surface()
    for side in [-1, 1]:
        x, y, z = side * 0.031, 1.583, 0.1260
        eyes.oval((x, y, z), (0.014, 0.0097, 0.0133), HEAD)
        iris.oval((x, y, z + 0.0131), (0.0051, 0.0043, 0.0006), HEAD)
        pupil.oval((x, y, z + 0.0136), (0.00236, 0.00228, 0.00026), HEAD)
        # 上下のまぶたを角膜に沿わせ、外周を目の周りの面に沈める。
        for sign in [1, -1]:

            def rim(u, v):
                a = (u - 0.5) * 0.031
                opening = (0.00355 if sign == 1 else 0.00295) * sin(pi * u) ** 0.8
                dy = sign * (opening + v * (0.009 - opening)) + 0.0016 * (u - 0.5)
                zz = (
                    z
                    + 0.01335 * max(0, 1 - (a / 0.014) ** 2 - (dy / 0.0108) ** 2) ** 0.5
                )
                pt = hull.ray_cast((x + side * a, y + dy, 0.21), (0, 0, -1))[0]
                front = max(
                    zz + 0.00055,
                    pt.z + 0.0004,
                    z + 0.01442 - abs(a) * 0.14 - abs(dy) * 0.11,
                )
                fade = max(ease(v * 1.66), ease((abs(u - 0.5) - 0.31) * 5.6))
                return (
                    x + side * a,
                    y + dy,
                    front * (1 - fade) + (pt.z - 0.00055) * fade,
                )

            lids.grid(
                32, 10, lambda u, v: lids.add(rim(u, v), HEAD, (u, v)), sign * side < 0
            )
            if sign == 1:

                def line(u, v):
                    px, py, pz = rim(u, 0.082 * v)
                    lash.add((px, py, pz + 0.00035), HEAD)

                lash.grid(32, 2, line, side < 0)

        def eyebrow(u, v):
            a = 0.012 + 0.041 * u
            b = (
                1.598
                + 0.004 * sin(pi * u)
                - 0.001 * u
                + 0.0041 * (v - 0.5) * sin(pi * u) ** 0.45
            )
            pos = hull.ray_cast((side * a, b, 0.24), (0, 0, -1))[0]
            brows.add((side * a, b, pos.z + 0.00065), HEAD, (u, v))

        brows.grid(36, 4, eyebrow, side < 0)
        tear.oval((side * 0.019, 1.581, 0.136), (0.0019, 0.001, 0.0011), HEAD)
    for obj, name, c, r in [
        (lids, "Lid", (0.419, 0.205, 0.139), 0.56),
        (lash, "Lash", (0.063, 0.029, 0.015), 0.54),
        (eyes, "Sclera", (0.38, 0.33, 0.28), 0.22),
        (iris, "Iris", (0.068, 0.029, 0.012), 0.25),
        (pupil, "Pupil", (0.004, 0.003, 0.003), 0.14),
        (brows, "Brow", (0.062, 0.033, 0.026), 0.7),
        (tear, "Tear", (0.45, 0.17, 0.14), 0.21),
    ]:
        obj.build(name, material(name, c, r), arm)
    return hull


def locks(hull, arm):
    rng = np.random.default_rng(129)
    # 根元が密で、毛先に向かって透ける毛束を4種類用意する。
    v, u = np.mgrid[0:512, 0:512] / 512
    alpha = np.zeros_like(v)
    tint = np.zeros_like(v)
    for i in range(4):
        x = u[:, 128 * i : 128 * (i + 1)] * 4 - i
        y = v[:, :128]
        for _ in range(84):
            start = rng.normal(0.5, 0.175)
            strand = (
                0.5
                + (start - 0.5) * (1 - 0.47 * y)
                + rng.uniform(-0.09, 0.09) * np.sin(4 * y)
                + 0.034 * i * y * y
            )
            mask = np.clip(1.8 - abs(x - strand) * 155, 0, 1) * np.clip(
                (rng.uniform(0.7, 1.02) - y) * 12, 0, 1
            )
            alpha[:, 128 * i : 128 * (i + 1)] += mask
            tint[:, 128 * i : 128 * (i + 1)] += mask * rng.uniform(0.65, 1.4)
    tone = (0.08 + 0.12 * v) * tint / np.maximum(0.1, alpha)
    rgba = np.stack([tone, tone * 0.81, tone * 0.72, np.minimum(1, alpha)], axis=-1)
    mat = material("HairCards", (1, 1, 1), 0.45, hair=texture("Strands", rgba))
    origin = Vector((0, 1.606, 0.036))

    def scalp(a, b):
        direction = Vector((sin(a) * cos(b), sin(b), cos(a) * cos(b)))
        p, _, *_ = hull.ray_cast(origin, direction)
        if p is None:
            raise ValueError("頭皮との交点がありません")
        return p, direction

    def edge(a):
        # こめかみから耳を避け、耳裏で襟足へ下げる。
        return (
            0.52 * cos(a)
            - 0.055
            + 0.18 * exp(-(((abs(a) - 1.6) / 0.3) ** 2))
            - 0.24 * exp(-(((abs(a) - 1.21) / 0.16) ** 2))
            + 0.044 * sin(5 * a)
            + 0.04 * cos(8 * a)
        )

    base = Surface()

    def cap(u, v):
        a = tau * (u - 0.5)
        b = edge(a) + (0.5 * pi - edge(a)) * v
        p, n = scalp(a, b)
        base.add(p + n * (-0.0003 + 0.006 * v), HEAD, (u, v))

    base.grid(94, 34, cap)
    base.build("Roots", material("Roots", (0.018, 0.011, 0.009), 0.72), arm)
    cards = Surface()
    for k in range(1850):
        a = rng.uniform(-pi, pi)
        b = (
            rng.uniform(edge(a) + 0.015, pi * 0.5)
            if k < 1400
            else edge(a) + rng.uniform(0.01, 0.21)
        )
        groom = ease((b + 0.15) / 1.2)
        length = rng.uniform(0.18, 0.39) + 0.27 * groom
        width = rng.uniform(0.005, 0.015) if k < 1420 else rng.uniform(0.002, 0.006)
        bend = rng.normal(0.055, 0.1) + 0.51 * groom
        height = rng.uniform(0.003, 0.008) + 0.011 * groom
        tile = k % 4
        tip = edge(a) - rng.uniform(0.055, 0.185)
        prev = None
        for j in range(8):
            t = j / 7
            angle = a + bend * t
            lat = b + (max(tip, b - length) - b) * t
            p, n = scalp(angle, lat)
            across = Vector((cos(angle), 0, -sin(angle)))
            center = p + n * (-0.0017 + height * sin(t * 2.7) + 0.003 * t)
            pair = [
                cards.add(
                    center + sign * 0.5 * width * across, HEAD, ((tile + u) / 4, t)
                )
                for sign, u in [(-1, 0), (1, 1)]
            ]
            if prev:
                cards.f.append((prev[0], pair[0], pair[1], prev[1]))
            prev = pair
    cards.build("HairCards", mat, arm)
