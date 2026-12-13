from math import cos, exp, pi, sin, tau

import bpy
import numpy as np
from mesh import Surface, blend, ease, material, relief


def trunk(y):
    if y < 1.04:
        return blend("pelvis", "spine_01", ease((y - 0.955) / 0.085))
    if y < 1.10:
        return blend("spine_01", "spine_02", ease((y - 1.04) / 0.06))
    return blend("spine_02", "spine_03", ease((y - 1.10) / 0.09))


def arm_weight(y, side):
    names = [
        "hand",
        "lowerarm_twist",
        "lowerarm",
        "upperarm_twist",
        "upperarm",
        "clavicle",
    ]
    h = [0.793, 0.911, 1.062, 1.18, 1.30, 1.415]
    i = min(4, max(0, np.searchsorted(h, y) - 1))
    return blend(
        names[i] + "_" + side,
        names[i + 1] + "_" + side,
        ease((y - h[i]) / (h[i + 1] - h[i])),
    )


def profile(rows, t):
    return [np.interp(t, rows[:, 0], col) for col in rows.T[1:]]


def settle(pattern, pins, mat):
    # 大じわが残るまで布を落とし、同じ UV の格子を間引いて動かす面にする。
    obj = pattern.build("Pattern", mat)
    group = obj.vertex_groups.new(name="Stitches")
    for i, value in enumerate(pins):
        group.add([i], value, "REPLACE")
    cloth = obj.modifiers.new("Drape", "CLOTH")
    cloth.settings.quality = 6
    cloth.settings.use_sewing_springs = True
    cloth.settings.sewing_force_max = 1.25
    cloth.settings.mass = 0.18
    cloth.settings.bending_stiffness = 0.45
    cloth.settings.vertex_group_mass = group.name
    cloth.collision_settings.distance_min = 0.003
    cloth.point_cache.frame_end = 14
    for frame in range(1, 15):
        bpy.context.scene.frame_set(frame)
        ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        ev.data.vertices[0].co.copy()
    result = np.array([(v.co.x, v.co.z, -v.co.y) for v in ev.data.vertices])
    delta = result - np.array(pattern.v)
    assert np.isfinite(delta).all()
    print(
        "布の変位 (mm, 中央値/最大)",
        np.percentile(np.linalg.norm(delta, axis=1), [50, 100]) * 1000,
    )
    bpy.data.objects.remove(obj, do_unlink=True)
    # 脇で衝突面に挟まれた点が飛び出すのを抑える。
    return (
        np.array(pattern.v)
        + delta
        * np.minimum(1, 0.012 / np.maximum(1e-6, np.linalg.norm(delta, axis=1)))[
            :, None
        ]
    )


def shirt(points, faces, arm):
    coll = Surface()
    coll.v = points[: max(max(f) for f in faces) + 1]
    coll.f = faces
    coll.uv = [(0, 0)] * len(coll.v)
    guide = material("Pattern", (1, 1, 1))
    collider = coll.build("Fitting", guide)
    collider.modifiers.new("Body", "COLLISION")
    collider.collision.thickness_outer = 0.003
    pattern, pins, panels = Surface(), [], []
    torso = np.array(
        [
            [0.959, 0.135, 0.102, 0.023],
            [0.987, 0.145, 0.109, 0.023],
            [1.015, 0.161, 0.116, 0.021],
            [1.065, 0.152, 0.111, 0.019],
            [1.132, 0.15, 0.112, 0.017],
            [1.22, 0.163, 0.122, 0.015],
            [1.292, 0.17, 0.115, 0.009],
            [1.352, 0.179, 0.093, 0.006],
            [1.387, 0.174, 0.078, 0.008],
            [1.405, 0.13, 0.068, 0.012],
            [1.433, 0.068, 0.061, 0.022],
        ]
    )
    sleeve = np.array(
        [
            [0.824, 0.032, 0.039, 0.211, 0.037],
            [0.883, 0.035, 0.042, 0.21, 0.021],
            [0.897, 0.046, 0.052, 0.209, 0.017],
            [0.924, 0.045, 0.055, 0.207, 0.011],
            [1.02, 0.046, 0.053, 0.203, -0.018],
            [1.08, 0.05, 0.055, 0.201, -0.028],
            [1.14, 0.049, 0.058, 0.193, -0.02],
            [1.24, 0.054, 0.062, 0.182, 0.002],
            [1.32, 0.058, 0.072, 0.172, 0.009],
            [1.365, 0.055, 0.064, 0.167, 0.01],
            [1.387, 0.046, 0.051, 0.16, 0.012],
            [1.407, 0.018, 0.024, 0.141, 0.012],
            [1.414, 0.001, 0.001, 0.138, 0.01],
        ]
    )

    def panel(side, s, cols, rows):
        panels.append((len(pattern.v), cols, rows, side))

        def cut(u, v):
            a = (u - 0.5) * tau
            if side:
                y = 0.824 + 0.59 * v
                rx, rz, cx, cz = profile(sleeve, y)
                f = ease((y - 0.882) / 0.03) * ease((1.32 - y) / 0.08)
                r = f * (
                    0.0028
                    * sin(y * 126 + 3 * sin(2 * a) + s)
                    * exp(-(((y - 1.065) / 0.089) ** 2))
                    + 0.003
                    * sin(y * 168 + 2 * cos(3 * a))
                    * exp(-(((y - 0.934) / 0.07) ** 2))
                    + 0.0019 * cos(7 * a + y * 15)
                )
                x, z = s * cx + (rx + r) * sin(a), cz + (rz + r) * cos(a)
                w = arm_weight(y, side)
                pin = 0.42 + 0.56 * max(
                    ease((0.92 - y) / 0.05), ease((y - 1.295) / 0.06)
                )
            else:
                y = 0.959 + 0.474 * v
                rx, rz, cz = profile(torso, y)
                r = (0.004 * sin(13 * a + y * 9) + 0.003 * cos(21 * a - 8 * y)) * exp(
                    -(((y - 1.064) / 0.117) ** 2)
                )
                r += (
                    0.0045
                    * sin(y * 103 + 4 * sin(3 * a))
                    * exp(-(((y - 1.044) / 0.084) ** 2))
                )
                r += 0.002 * cos(11 * a + sin(y * 17))
                # 肩甲骨から腰へ向かう、浅い斜めのしわ。
                r += (
                    0.0042
                    * sin(17 * abs(a) + 22 * y + sin(6 * a))
                    * exp(-(((y - 1.215) / 0.135) ** 2))
                    * ease((abs(a) - 0.5) / 0.45)
                )
                x, z = (rx + r) * sin(a), cz + (rz + r) * cos(a)
                w = trunk(y)
                pin = 0.37 + 0.62 * max(
                    ease((1.038 - y) / 0.045),
                    ease((y - 1.325) / 0.04),
                    ease((0.024 - abs(a)) / 0.016),
                )
            pins.append(1 if u in (0, 1) else pin)
            pattern.add((x, y, z), w, (u, v))

        pattern.grid(cols, rows, cut)

    panel(None, 0, 96, 64)
    panel("l", 1, 48, 76)
    panel("r", -1, 48, 76)
    # 袖山の内側から身頃へ縫い糸を渡す。反対側の袖を拾わないよう左右を分ける。
    torso_points = np.array(pattern.v[: panels[1][0]])
    for start, cols, rows, side in panels:
        for j in range(rows + 1):
            i = start + j * (cols + 1)
            pattern.stitches.append((i, i + cols))
        if not side:
            continue
        sign = 1 if side == "l" else -1
        for k in range(cols):
            a = tau * (k / cols - 0.5)
            j = round(rows * (0.872 + 0.092 * sign * sin(a)))
            i = start + j * (cols + 1) + k
            d = np.linalg.norm(torso_points - pattern.v[i], axis=1)
            if d.min() < 0.043:
                pattern.stitches.append((i, int(d.argmin())))
    cloth = settle(pattern, pins, guide)
    bpy.data.objects.remove(collider, do_unlink=True)
    shirt = Surface()
    # 高密度と再分割した低密度の差を法線方向に投影し、縫い目と織りを重ねる。
    size = 768
    v, u = np.mgrid[:size, :size] / size
    height = 0.000033 * np.sin(2 * pi * 230 * u) * np.cos(2 * pi * 126 * v)
    for tile, (start, cols, rows, side) in enumerate(panels):
        high = cloth[start : start + (rows + 1) * (cols + 1)].reshape(
            rows + 1, cols + 1, 3
        )
        high[:, 0] = high[:, -1] = (high[:, 0] + high[:, -1]) * 0.5
        low = high.copy()
        low[1::2] = (low[:-2:2] + low[2::2]) * 0.5
        low[:, 1::2] = (low[:, :-2:2] + low[:, 2::2]) * 0.5
        dy, dx = np.gradient(low, axis=(0, 1))
        normals = np.cross(dx, dy)
        normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=2, keepdims=True))
        residual = np.sum((high - low) * normals, axis=2)
        a, b = tile * 256, (tile + 1) * 256
        h = np.array(
            [
                np.interp(np.linspace(0, cols, size), np.arange(cols + 1), line)
                for line in residual
            ]
        )
        height[a:b] += (
            0.19
            * np.array(
                [
                    np.interp(np.linspace(0, rows, 256), np.arange(rows + 1), line)
                    for line in h.T
                ]
            ).T
        )
        height[a:b] += 0.0004 * np.exp(
            -(((abs(u[a:b] - 0.5) - (0.245 if side else 0.016)) / 0.0027) ** 2)
        )

        def fit(u, v):
            i, j = round(u * cols), round(v * rows)
            shirt.add(
                high[j, i],
                pattern.w[start + j * (cols + 1) + i],
                (u, (tile + 0.01 + 0.98 * v) / 3),
            )

        shirt.grid(cols // 2, rows // 2, fit)
    cotton = material(
        "Poplin", (0.82, 0.849, 0.86), 0.76, relief("ShirtNormal", height, 0.78, 1.55)
    )
    obj = shirt.build("Shirt", cotton, arm)
    creases(obj, 1.08, "Elbow", 0.156)
    details = Surface()

    def yoke(u, v):
        a = tau * u
        y = 1.445 - 0.056 * v**1.55 - 0.006 * cos(a)
        x = (0.05 + 0.137 * v) * sin(a)
        z = 0.023 - 0.016 * v + (0.055 + 0.031 * v) * cos(a)
        details.add((x, y, z), trunk(y), (u, v))

    details.grid(80, 10, yoke, True)

    def collar(u, v):
        a = (u - 0.5) * 5.85 + pi
        tip = exp(-(((abs(u - 0.5) - 0.423) / 0.049) ** 2))
        y = 1.458 - 0.018 * cos(a) - v * (0.043 + 0.038 * tip)
        r = 0.063 + 0.026 * v + 0.008 * tip
        details.add(
            (r * sin(a), y, 0.024 + (r + 0.016 * v * tip) * cos(a)), trunk(y), (u, v)
        )

    details.grid(68, 10, collar, True)

    def band(u, v):
        a = tau * u
        details.add(
            (0.066 * sin(a), 1.407 + 0.05 * v - 0.012 * cos(a), 0.022 + 0.065 * cos(a)),
            trunk(1.4),
            (u, v),
        )

    details.grid(64, 4, band)

    # 前立てはシミュレーション後の前身頃から直接拾う。
    def placket(u, v):
        p = cloth[round(v * 58 + 3) * 97 + 48].copy()
        p[0] += (u - 0.5) * 0.028
        p[2] += 0.003 + 0.001 * sin(pi * u)
        return p

    details.grid(
        6, 58, lambda u, v: details.add(placket(u, v), trunk(placket(u, v)[1]), (u, v))
    )
    buttons = Surface()
    for i in range(6):
        p = placket(0.5, (3 + i * 10) / 58)
        buttons.oval(p + [0, 0, 0.0014], (0.0051, 0.0051, 0.0018), trunk(p[1]))
    for side, s in [("l", 1), ("r", -1)]:

        def cuff(u, v):
            a = tau * u
            y = 0.826 + 0.059 * v
            details.add(
                (
                    s * 0.211 + (0.036 + 0.002 * v) * sin(a),
                    y,
                    0.037 - 0.015 * v + 0.046 * cos(a),
                ),
                arm_weight(y, side),
                (u, v),
            )

        details.grid(34, 5, cuff)
        buttons.oval(
            (s * 0.247, 0.856, 0.023), (0.002, 0.005, 0.005), arm_weight(0.856, side)
        )
    details.build("Collar", material("Cotton", (0.86, 0.875, 0.886), 0.7), arm)
    buttons.build("Pearl", material("Pearl", (0.63, 0.658, 0.661), 0.31), arm)


def creases(obj, y, name, threshold):
    obj.shape_key_add(name="Basis")
    for suffix, sign in [("l", 1), ("r", -1)]:
        key = obj.shape_key_add(name=name + "_" + suffix)
        for v in key.data:
            x, _, h = v.co
            if x * sign > threshold:
                v.co.y += (
                    0.007 * sin(108 * (h - y) + x * 32) * exp(-(((h - y) / 0.057) ** 2))
                )


def trousers(arm):
    wool = Surface()
    belt = Surface()
    shoes = Surface()
    sole = Surface()
    metal = Surface()
    laces = Surface()
    rows = np.array(
        [
            [0.081, 0.06, 0.075, 0.087, 0.01],
            [0.11, 0.062, 0.073, 0.087, 0.015],
            [0.145, 0.061, 0.066, 0.087, 0.006],
            [0.19, 0.057, 0.061, 0.087, 0.002],
            [0.335, 0.059, 0.065, 0.088, 0.003],
            [0.454, 0.061, 0.067, 0.088, 0.013],
            [0.49, 0.064, 0.071, 0.087, 0.022],
            [0.535, 0.062, 0.069, 0.088, 0.023],
            [0.64, 0.072, 0.081, 0.089, 0.019],
            [0.772, 0.085, 0.099, 0.09, 0.017],
            [0.824, 0.089, 0.112, 0.086, 0.016],
            [0.897, 0.089, 0.12, 0.084, 0.013],
            [0.97, 0.076, 0.112, 0.077, 0.02],
            [0.997, 0.075, 0.11, 0.075, 0.02],
        ]
    )
    for side, s in [("l", 1), ("r", -1)]:

        def leg(u, v):
            a = tau * (u - 0.5)
            y = 0.081 + 0.916 * v
            rx, rz, cx, cz = profile(rows, y)
            r = (
                0.0052
                * sin(110 * y + 3 * sin(2 * a) + s)
                * exp(-(((y - 0.145) / 0.069) ** 2))
            )
            r += (
                0.0035
                * cos(88 * y + 3 * sin(2 * a))
                * exp(-(((y - 0.488) / 0.063) ** 2))
            )
            r += 0.0047 * exp(-((cos(a) / 0.108) ** 2)) * ease((0.805 - y) / 0.078)
            t = ease((y - 0.764) / 0.113)
            a = tau * u
            x = s * (cx - (rx + r) * cos(a))
            z = cz + (rz + r) * sin(a)
            # 内股の縫い目を中央で合わせ、腰回りは一周する楕円にする。
            b = pi * min(1, max(0, (u - 0.16) / 0.68))
            x = x * (1 - t) + t * s * (rx + cx) * sin(b)
            z = z * (1 - t) + t * (cz + rz * cos(b))
            w = blend("calf_" + side, "thigh_" + side, ease((y - 0.41) / 0.16))
            if y > 0.73:
                w = blend("thigh_" + side, "pelvis", ease((y - 0.748) / 0.161))
            wool.add((x, y, z), w, (u, v))

        wool.grid(52, 98, leg, s < 0)

        def shoe(part, u, v):
            a = tau * u
            z = -0.064 + 0.267 * v
            width = np.interp(
                v,
                [0, 0.038, 0.135, 0.43, 0.65, 0.83, 0.946, 1],
                [0.003, 0.032, 0.041, 0.042, 0.053, 0.049, 0.033, 0.002],
            )
            top = np.interp(
                v,
                [0, 0.05, 0.21, 0.34, 0.51, 0.68, 0.86, 0.96, 1],
                [0.062, 0.107, 0.117, 0.11, 0.083, 0.061, 0.052, 0.043, 0.028],
            )
            w = blend("foot_" + side, "ball_" + side, ease((z - 0.1) / 0.04))
            x = 0.087 * s + width * sin(a)
            if part is shoes:
                part.add(
                    (x, 0.014 + (top - 0.014) * (0.5 + 0.5 * cos(a)) ** 0.69, z),
                    w,
                    (u, v),
                )
            else:
                part.add(
                    (
                        0.087 * s + 1.033 * width * sin(a),
                        0.012 * (1 + cos(a)) + 0.012 * ease((z - 0.12) / 0.083),
                        z,
                    ),
                    w,
                    (u, v),
                )

        for part in [shoes, sole]:
            part.grid(36, 42, lambda u, v: shoe(part, u, v), True)
        for i in range(4):
            laces.oval(
                (0.087 * s, 0.104 - 0.006 * i, 0.035 + 0.011 * i),
                (0.029, 0.0025, 0.0025),
                {"foot_" + side: 1},
            )

    def waist(u, v):
        a = tau * u
        belt.add(
            (0.159 * sin(a), 0.96 + 0.036 * v - 0.005 * cos(a), 0.02 + 0.122 * cos(a)),
            {"pelvis": 1},
            (u, v),
        )

    belt.grid(72, 4, waist)
    for y in [0.959, 0.989]:
        metal.oval((0, y, 0.145), (0.026, 0.002, 0.003), {"pelvis": 1})
    for x in [-0.023, 0.023]:
        metal.oval((x, 0.974, 0.145), (0.002, 0.016, 0.003), {"pelvis": 1})
    metal.build("Buckle", material("Buckle", (0.25, 0.23, 0.21), 0.26), arm)
    creases(
        wool.build("Slacks", material("Wool", (0.042, 0.048, 0.059), 0.86), arm),
        0.49,
        "Knee",
        0,
    )
    leather = material("Leather", (0.027, 0.019, 0.016), 0.32)
    belt.build("Belt", leather, arm)
    shoes.build("Oxfords", leather, arm)
    laces.build("Laces", material("Laces", (0.009, 0.008, 0.007), 0.77), arm)
    sole.build("Soles", material("Rubber", (0.012, 0.011, 0.011)), arm)
