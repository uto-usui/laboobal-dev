from math import cos, exp, pi, sin, tau

import bpy
import numpy as np
from anatomy import collar_top, neck_section, shoulder_line
from mathutils.bvhtree import BVHTree
from mesh import Surface, blend, ease, material, relief, texture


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


def relax_shoulder(shirt):
    # UV の切れ目の両側を同じ点として扱い、袖と身頃をまたいで曲率をならす。
    lookup = {}
    ids = []
    for point in shirt.v:
        ids.append(lookup.setdefault(tuple(np.round(point, 8)), len(lookup)))
    vertices = np.array(list(lookup))
    quads = np.array(ids)[shirt.f]
    a, b = quads.ravel(), np.roll(quads, 1, axis=1).ravel()
    source, dest = np.r_[a, b], np.r_[b, a]
    counts = np.maximum(1, np.bincount(dest, minlength=len(vertices)))
    x, y, z = vertices.T
    amount = (
        0.61
        * np.clip((y - 1.212) / 0.091, 0, 1)
        * np.clip((abs(x) - 0.076) / 0.035, 0, 1)
    )
    for _ in range(18):
        avg = np.stack(
            [
                np.bincount(dest, weights=c[source], minlength=len(vertices)) / counts
                for c in vertices.T
            ],
            axis=1,
        )
        vertices += (avg - vertices) * amount[:, None]
    shirt.v = vertices[ids]


def shirt(points, faces, arm, skin):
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
            [0.998, 0.152, 0.111, 0.022],
            [1.012, 0.166, 0.121, 0.021],
            [1.028, 0.164, 0.122, 0.021],
            [1.065, 0.152, 0.111, 0.019],
            [1.132, 0.15, 0.112, 0.017],
            [1.22, 0.163, 0.122, 0.015],
            [1.292, 0.17, 0.115, 0.009],
            [1.352, 0.179, 0.093, 0.006],
            [1.387, 0.174, 0.078, 0.008],
            [1.405, 0.151, 0.070, 0.012],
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

    # 身頃の腕ぐりを一周する72点。袖山を同じ順で結び、両側の重みもそろえる。
    def seam(s, k):
        k = (k * s) % 72
        j = np.interp(k, [0, 10, 26, 46, 62, 72], [50, 40, 40, 60, 60, 50])
        i = np.interp(k, [0, 10, 26, 46, 62, 72], [8, 8, -8, -8, 8, 8])
        return int(j) * 97 + 48 + s * (24 + int(i))

    def panel(side, s, cols, rows):
        panels.append((len(pattern.v), cols, rows, side))

        def cut(u, v):
            a = (u - 0.5) * tau
            if side:
                idx = seam(s, round(u * cols))
                join = np.array(pattern.v[idx])
                y = 0.824 + 0.59 * v + (join[1] - 1.414) * v**3
                rx, rz, cx, cz = profile(sleeve, y)
                f = ease((y - 0.882) / 0.03) * ease((1.32 - y) / 0.08)
                r = f * (
                    0.0019 * cos(7 * a + y * 15)
                    + 0.001 * sleeve_folds(a, y * 1000, s)
                    + 0.006 * roll((y - 0.916 + 0.014 * sin(2 * a + s)) / 0.015)
                )
                x, z = s * cx + (rx + r) * sin(a), cz + (rz + r) * cos(a)
                t = ease((v - 0.865) / 0.135)
                x += t * (join[0] - x)
                z += t * (join[2] - z)
                # 肩の外側は袖山の頂点までふくらみを保つ。
                outside = max(0, s * sin(a))
                arc = sin(pi * max(0, (v - 0.837) / 0.163))
                x += s * 0.018 * outside * arc
                y += 0.019 * outside * arc
                w = arm_weight(y, side)
                if v > 0.9:
                    weight = ease((v - 0.90) / 0.10)
                    w = {k: value * (1 - weight) for k, value in w.items()}
                    w["spine_03"] = weight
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
                r += 0.001 * waist_folds(a, y * 1000 - 1032) * ease((y - 0.99) / 0.022)
                x, z = (rx + r) * sin(a), cz + (rz + r) * cos(a)
                # ボタンの左右に斜めの引きじわが集まる。
                crease = (y - 1.011 - 0.23 * abs(x) + 0.036) % 0.074 - 0.037
                z += (
                    0.0032
                    * exp(-(((abs(x) - 0.046) / 0.042) ** 2))
                    * ease(z / 0.089)
                    * exp(-((crease / 0.008) ** 2))
                )
                w = trunk(y)
                pin = 0.37 + 0.62 * max(
                    ease((1.038 - y) / 0.045),
                    ease((y - 1.325) / 0.04),
                    ease((0.024 - abs(a)) / 0.016),
                )
            pins.append(1 if u in (0, 1) else pin)
            pattern.add((x, y, z), w, (u, v))

        pattern.grid(cols, rows, cut)

    sleeve_cols = 36
    panel(None, 0, 96, 64)
    panel("l", 1, 2 * sleeve_cols, 76)
    panel("r", -1, 2 * sleeve_cols, 76)
    for start, cols, rows, side in panels:
        for j in range(rows + 1):
            i = start + j * (cols + 1)
            pattern.stitches.append((i, i + cols))
        if side:
            sign = 1 if side == "l" else -1
            for k in range(cols):
                pattern.stitches.append((start + rows * (cols + 1) + k, seam(sign, k)))
    cloth = settle(pattern, pins, guide)
    bpy.data.objects.remove(collider, do_unlink=True)
    shirt = Surface()
    sleeves = {}
    # 高密度と再分割した低密度の差を法線方向に投影し、縫い目と織りを重ねる。
    size = 1536
    v, u = np.mgrid[:size, :size] / size
    # 縦糸と横糸の交点で上下が入れ替わる平織り。
    warp, weft = 2 * pi * 364 * u, 2 * pi * 282 * v
    height = 0.000025 * (np.cos(warp) + np.cos(weft)) + 0.000031 * np.sin(
        0.5 * warp
    ) * np.sin(0.5 * weft)
    height += np.random.default_rng(739).normal(0, 0.000012, height.shape)
    tile_size = size // 3
    for tile, (start, cols, rows, side) in enumerate(panels):
        high = cloth[start : start + (rows + 1) * (cols + 1)].reshape(
            rows + 1, cols + 1, 3
        )
        high[:, 0] = high[:, -1] = (high[:, 0] + high[:, -1]) * 0.5
        if side:
            for k in range(cols + 1):
                high[rows, k] = cloth[seam(1 if side == "l" else -1, k)]
        low = high.copy()
        # 腰と肘だけは細かい列を残す。腕ぐりの境界は身頃と袖を同じ間隔で間引く。
        dense = range(10, 54) if side else range(4, 22)
        sampled = [j for j in range(rows + 1) if j % 2 == 0 or j in dense]
        low[1::2] = (low[:-2:2] + low[2::2]) * 0.5
        low[dense] = high[dense]
        low[:, 1::2] = (low[:, :-2:2] + low[:, 2::2]) * 0.5
        dy, dx = np.gradient(low, axis=(0, 1))
        normals = np.cross(dx, dy)
        normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=2, keepdims=True))
        residual = np.sum((high - low) * normals, axis=2)
        a, b = tile * tile_size, (tile + 1) * tile_size
        h = np.array(
            [
                np.interp(np.linspace(0, cols, size), np.arange(cols + 1), line)
                for line in residual
            ]
        )
        height[a:b] += (
            0.115
            * np.array(
                [
                    np.interp(
                        np.linspace(0, rows, tile_size), np.arange(rows + 1), line
                    )
                    for line in h.T
                ]
            ).T
        )
        height[a:b] += 0.0004 * np.exp(
            -(((abs(u[a:b] - 0.5) - (0.245 if side else 0.016)) / 0.0027) ** 2)
        )

        if side:
            height[a:b] += 0.00053 * np.exp(
                -(((v[a:b] * 3 - tile - 0.975) / 0.004) ** 2)
            )

        def fit(u, v):
            i, j = round(u * cols), sampled[round(v * (len(sampled) - 1))]
            v = j / rows
            x, y, z = high[j, i]
            # 布が重なる部分だけ少し暗くして縫い目の奥行きを出す。
            if side:
                shade = (
                    1
                    - 0.20 * exp(-(((v - 0.976) / 0.017) ** 2))
                    - 0.1 * exp(-(((y - 0.889) / 0.009) ** 2))
                )
                a = (u - 0.5) * tau
                sign = 1 if side == "l" else -1
                shade -= 0.16 * exp(-(((y - 1.077) / 0.069) ** 2)) * max(0, cos(a))
                shade += 0.026 * min(0, sleeve_folds(a, y * 1000, sign))
                shade -= 0.09 * max(0, -sin(a) * sign)
            else:
                shade = (
                    1
                    - 0.22 * exp(-(((y - 1.0) / 0.014) ** 2))
                    - 0.11 * exp(-(((abs(x) - 0.015) / 0.003) ** 2)) * ease(z / 0.1)
                )
                shade -= 0.44 * ease((y - 1.34) / 0.076) * exp(-((x / 0.091) ** 2))
                shade -= (
                    0.15
                    * exp(-(((abs(x) - 0.132) / 0.024) ** 2))
                    * exp(-(((y - 1.238) / 0.113) ** 2))
                )
                fold = waist_folds((u - 0.5) * tau, y * 1000 - 1032)
                shade += 0.029 * min(0, fold)
            # 袖の縫い目と裾の折り返しには細いかげが残る。
            if side:
                shade -= 0.075 * exp(-(((y - 0.903) / 0.009) ** 2))
            else:
                shade -= 0.112 * exp(
                    -(((abs(x) - 0.048) / 0.023) ** 2) - ((y - 1.36) / 0.032) ** 2
                )
            shirt.add(
                (x, y, z),
                pattern.w[start + j * (cols + 1) + i],
                (u, (tile + 0.01 + 0.98 * v) / 3),
                np.array([0.733, 0.768, 0.793]) * shade,
            )

        offset = len(shirt.v)
        shirt.grid(cols // 2, len(sampled) - 1, fit)
        if side:
            sleeves[1 if side == "l" else -1] = range(offset, len(shirt.v))
        else:
            # 袖に覆われる身頃の面を抜く。端の頂点は袖と共有する位置に残す。
            def opening(face):
                j, i = divmod(face[0], cols // 2 + 1)
                return 40 <= sampled[j] < 60 and (8 <= i < 16 or 32 <= i < 40)

            shirt.f = [face for face in shirt.f if not opening(face)]
    relax_shoulder(shirt)
    shoulder_line(shirt)
    cotton = material(
        "Poplin",
        (1, 1, 1),
        0.91,
        relief("ShirtNormal", height, 0.78, 1.55),
        vertex=True,
    )
    tree = cotton.node_tree
    yarn = tree.nodes.new("ShaderNodeTexImage")
    rough = np.clip(0.865 + height * 341, 0.68, 0.99)
    yarn.image = texture("YarnRoughness", np.stack([rough] * 3, axis=-1))
    tree.links.new(
        yarn.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Roughness"]
    )
    obj = shirt.build("Shirt", cotton, arm)
    elbow_creases(obj, sleeves, sleeve_cols, 1.0)
    details = Surface()

    # 首に沿う台襟と、前で開く折り襟は別の面にする。
    def fitted(a, y, clearance):
        # 台襟の円周を実際に書き出す首から測る。顎には当てない。
        dx, dz = sin(a), cos(a)
        hit = skin.ray_cast((0, y, 0.021), (dx, 0, dz), 0.094)[0]
        if hit is None:
            return neck_section(a, y, clearance)
        return hit.x + clearance * dx, y, hit.z + clearance * dz

    surface = BVHTree.FromPolygons(shirt.v.tolist(), shirt.f)

    def band(u, v):
        a = tau * u
        top = collar_top(a)
        details.add(
            fitted(a, top - 0.040 * (1 - v), 0.001 + 0.005 * (1 - v)),
            trunk(top),
            (u, v),
        )

    details.grid(128, 12, band)

    # 台襟の下端を身頃まで延ばし、前立ての両脇から肌がのぞかないようにする。
    def join(u, v):
        a = (u - 0.5) * 1.24
        h = collar_top(a) - 0.040
        start = np.array(fitted(a, h, 0.006))
        dx, dz = sin(a), cos(a)
        stop = surface.ray_cast((0, h - 0.013, 0.021), (dx, 0, dz), 0.18)[0]
        if stop is None:
            stop = fitted(a, h - 0.013, 0.001)
        p = start + (np.array(stop) - start) * v
        p[0] += 0.0014 * dx * sin(pi * v)
        p[2] += 0.0014 * dz * sin(pi * v)
        details.add(p, trunk(h), (u, v))

    details.grid(34, 4, join)

    def facing(u, v):
        a = tau * u
        top = collar_top(a)
        details.add(fitted(a, top - 0.0015 * v, 0.001 - 0.004 * v), trunk(top), (u, v))

    details.grid(128, 4, facing)

    # 台襟の前中心で左右を重ね、下端を前立てに収める。
    def overlap(u, v):
        a = (u - 0.5) * 0.57
        top = collar_top(a)
        x, y, z = fitted(a, top - 0.038 * (1 - v), 0.0024 + 0.008 * (1 - v))
        details.add((x, y, z), trunk(y), (u, v))

    details.grid(20, 12, overlap)

    def collar(u, v):
        distance = min(u, 1 - u)
        a = (
            0.187
            + (tau - 0.374) * u
            + 0.29 * v * (1 if u < 0.5 else -1) * exp(-((distance / 0.063) ** 2))
        )
        point = exp(-((distance / 0.072) ** 1.3))
        top = collar_top(a)
        y = top - (0.034 + 0.034 * point) * v + 0.002 * sin(pi * v)
        x, _, z = fitted(
            a, y, 0.0016 + 0.014 * v + 0.011 * point * v + 0.002 * sin(pi * v)
        )
        z += 0.012 * point * v * cos(a)
        # 前の襟先は胸に沿わせる。台襟の折り返しから徐々に表面に近づける。
        if cos(a) > 0.45:
            hit = surface.ray_cast((x, y, 0.24), (0, 0, -1))[0]
            if hit:
                t = ease((v - 0.14) / 0.78) * ease((cos(a) - 0.45) / 0.25)
                z += (hit.z + 0.0035 - z) * t
        # 肩に載る縁は、布を落とした後の身頃より数 mm 上に保つ。
        above = surface.ray_cast((x, 1.49, z), (0, -1, 0))[0]
        if above is not None:
            y += ease(v / 0.55) * max(0, above.y + 0.003 - y)
        details.add((x, y, z), trunk(y), (u, v))

    start = len(details.v)
    details.grid(144, 18, collar, True)
    # 1本ずつ当たりを取った襟の縁は、隣同士の高さもそろえて縫い目を滑らかにする。
    lapel = np.array(details.v[start:]).reshape(19, 145, 3)
    for _ in range(4):
        lapel[1:, 1:-1] = 0.5 * lapel[1:, 1:-1] + 0.25 * (
            lapel[1:, :-2] + lapel[1:, 2:]
        )
    details.v[start:] = list(lapel.reshape(-1, 3))

    # 前立て沿いに折り返す。縁は縫い代の分だけ表へ出す。
    def placket(u, v):
        i = round(v * 55 + 5) * 97 + 48
        p = (cloth[i - 97] + 2 * cloth[i] + cloth[i + 97]) / 4
        p[0] += (u - 0.5) * 0.031
        p[2] += 0.0028 + 0.0017 * ease(min(u, 1 - u) / 0.10) + 0.00023 * cos(4 * pi * u)
        return p

    details.grid(
        16, 55, lambda u, v: details.add(placket(u, v), trunk(placket(u, v)[1]), (u, v))
    )
    buttons = Surface()
    thread = Surface()
    button = fitted(0, collar_top(0) - 0.019, 0.009)
    buttons.oval(button, (0.0053, 0.0053, 0.0017), trunk(button[1]))
    for i in range(6):
        p = placket(0.5, (2 + i * 10) / 55)
        buttons.oval(p + [0, 0, 0.0018], (0.0056, 0.0056, 0.0022), trunk(p[1]))
        for dx in [-0.001, 0.001]:
            for dy in [-0.001, 0.001]:
                thread.oval(
                    p + [dx, dy, 0.00386], (0.00053, 0.00053, 0.0003), trunk(p[1])
                )
    thread.build("Buttonholes", material("Thread", (0.18, 0.20, 0.21), 0.89), arm)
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
    details.build(
        "Collar",
        material(
            "Cotton",
            (0.78, 0.814, 0.845),
            0.87,
            relief("CollarWeave", height[:384, :384], 0.23, 0.28),
        ),
        arm,
    )
    buttons.build("Pearl", material("Pearl", (0.49, 0.53, 0.55), 0.33), arm)


def roll(t):
    # 折り返した布は山の下側が急に引っ込み、反対側は広く張る。
    return exp(-t * t) - 0.69 * exp(-((t + 1.28) / 0.68) ** 2)


def waist_folds(a, h):
    """ベルトや裾で止まった布の余り。h と戻り値は mm、正面を角度 0 とする。"""
    side = sin(a)
    # 左右でたまりの高さをずらし、脇から前立てへ向かうほど薄くする。
    line = h - 14 * sin(3 * a + 0.55) - 8 * sin(5 * a)
    gathered = 8 * roll(line / 15) + 5 * roll((line - 33 + 22 * side) / 13)
    drag = h - 59 + 38 * sin(2 * a) + 16 * side
    return (gathered + 4.5 * roll(drag / 12)) * ease(abs(a) / 0.48)


def sleeve_folds(a, y, sign):
    """肘を伸ばしても残る斜めの折り目。袖山から袖口へ縦に落ちるひだに重ねる。"""
    outside = sign * sin(a)
    h = y - 1077 + 6 * sign
    folds = (
        5.8 * roll((h - 41 + 31 * outside) / 15)
        + 4.7 * roll((h + 48 - 26 * outside) / 14)
        + 3.2 * roll((h + 82 + 23 * sin(2 * a)) / 12)
    ) * ease((cos(a) + 0.94) / 1.3)
    diagonal = 4.6 * roll((h + 28 + 33 * cos(a) - 9 * sign) / 14)
    return folds + diagonal * ease((outside + 0.15) / 0.86)


def elbow_creases(obj, sleeves, cols, strength):
    obj.shape_key_add(name="Basis")
    for side, sign in [("l", 1), ("r", -1)]:
        # 直前に作った左の変形が右にも混ざらないよう、毎回 Basis から始める。
        key = obj.shape_key_add(name="Elbow_" + side, from_mix=False)
        key.value = 0
        # 身頃と内袖は脇で同じ X 座標になるので、型紙の頂点番号で区別する。
        for k, i in enumerate(sleeves[sign]):
            v = key.data[i].co
            h = v.z * 1000 - 1077
            if abs(h) > 110:
                continue
            a = tau * ((k % (cols + 1)) / cols - 0.5)
            outside, front = sign * sin(a), cos(a)
            inner = ease((front + 0.75) / 1.55)
            # 曲げるほど内肘の谷へ両側の布が寄る。外肘では肘頭に沿って面を張る。
            line = h + 21 * outside + 6 * sign
            tuck = 10 * roll((line - 13) / 13) + 8 * roll((-line - 19) / 14)
            tuck += 6 * roll((h - 49 - 23 * outside) / 15)
            d = strength * inner * tuck + 4 * max(0, -front) * exp(-((h / 43) ** 2))
            taper = ease((110 - abs(h)) / 20)
            d *= taper
            v.x += 0.001 * d * sin(a)
            v.y -= 0.001 * d * front
            v.z -= 0.00014 * inner * h * exp(-((h / 56) ** 2)) * taper


def knee_creases(obj, strength):
    obj.shape_key_add(name="Basis")
    for side, sign in [("l", 1), ("r", -1)]:
        key = obj.shape_key_add(name="Knee_" + side, from_mix=False)
        key.value = 0
        for point in key.data:
            x, depth, y = point.co
            if sign * x <= 0 or abs(y - 0.491) > 0.15:
                continue
            h = y - 0.491
            outside = (sign * x - 0.087) / 0.061
            rear = ease((depth + 0.05) / 0.075)
            # 膝頭を覆う前側は一枚の面で張り、裏の二つの山を脇へ扇形に開く。
            folds = roll((h - 0.025 - 0.021 * outside) / 0.016)
            folds += 0.83 * roll((-h - 0.031 - 0.012 * outside) / 0.017)
            point.co.y += strength * 0.009 * rear * folds
            point.co.y -= 0.008 * exp(-((h / 0.047) ** 2)) * (1 - rear)
            point.co.x += sign * 0.004 * outside * rear * folds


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
            if y < 0.73:
                w = blend("calf_" + side, "thigh_" + side, ease((y - 0.41) / 0.16))
            else:
                # 左右の筒が合わさる列からは中央の縫い目に同じ骨の重みを渡す。
                if u in (0, 1) and y >= 0.764:
                    x = 0
                seat = ease((y - 0.748) / 0.161)
                left = ease(0.5 + x / 0.098)
                w = {
                    "pelvis": seat,
                    "thigh_l": (1 - seat) * left,
                    "thigh_r": (1 - seat) * (1 - left),
                }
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
    slacks = wool.build("Slacks", material("Wool", (0.042, 0.048, 0.059), 0.86), arm)
    knee_creases(slacks, 0.8)
    leather = material("Leather", (0.027, 0.019, 0.016), 0.32)
    belt.build("Belt", leather, arm)
    shoes.build("Oxfords", leather, arm)
    laces.build("Laces", material("Laces", (0.009, 0.008, 0.007), 0.77), arm)
    sole.build("Soles", material("Rubber", (0.012, 0.011, 0.011)), arm)
