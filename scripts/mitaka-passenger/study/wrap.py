"""片脇で寄せた巻きワンピースと、かかとと前足部を分けたサンダル。"""

from math import cos, exp, pi, sin, tau

import numpy as np
from anatomy import neck_section
from complexion import project_uv
from mesh import Surface, blend, ease, material, relief
from parts.lower import SIDES, leg_weight, sections
from tailor import arm_weight, trunk


def bell(v):
    return exp(-v * v)


SKIN = np.array([0.972, 0.632, 0.522])
OAT = np.array([0.968, 0.755, 0.605])


def knit():
    # 二本の糸の撚りと編み目。凹凸は実寸で作り、色と粗さは同じ法線画像を参照する。
    v, u = np.mgrid[:512, :512] * (tau / 512)
    rng = np.random.default_rng(3309)
    twist = np.sin(61 * u + 1.72 * np.cos(v * 44))
    yarn = np.cos(44 * v + 1.67 * np.sin(61 * u))
    grain = rng.normal(0, 0.000035, v.shape)
    return relief("OatKnit", grain + 0.000063 * twist + 0.000045 * yarn, 0.162, 0.137)


def wrists(skin):
    # 手の開いた端を一周する。境界の点と骨の重みを前腕にもそのまま渡すと、
    # 手を返す途中で袖口のない手首に隙間が開かない。
    mesh = skin.data
    indices = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("edge_index", indices)
    border = np.flatnonzero(np.bincount(indices, minlength=len(mesh.edges)) == 1)
    edges = {-1: {}, 1: {}}
    for i in border:
        a, b = mesh.edges[i].vertices
        x, _, h = mesh.vertices[a].co
        if 0.8 < h < 0.9:
            ring = edges[1 if x > 0 else -1]
            ring.setdefault(a, []).append(b)
            ring.setdefault(b, []).append(a)
    result = {}
    for sign, ring in edges.items():
        if len(ring) < 12 or any(len(pair) != 2 for pair in ring.values()):
            raise ValueError("手首の境界を確認してください")
        # 親指の付け根では円周上の角度が前後する。面が裏返らないよう、辺の順に歩く。
        ids = [min(ring)]
        while True:
            a, b = ring[ids[-1]]
            following = b if len(ids) > 1 and a == ids[-2] else a
            if following == ids[0]:
                break
            ids.append(following)
        assert len(ids) == len(ring)
        vertices = [mesh.vertices[i] for i in ids]
        positions = np.array([(v.co.x, v.co.z, -v.co.y) for v in vertices])
        x, _, z = (positions - positions.mean(0)).T
        angles = np.unwrap(np.arctan2(x, z))
        if angles[-1] < angles[0]:
            vertices.reverse()
            positions = positions[::-1]
            angles = angles[::-1]
        result[sign] = [
            (
                a,
                point,
                {skin.vertex_groups[g.group].name: g.weight for g in v.groups},
                v.normal.copy(),
            )
            for a, point, v in zip(angles, positions, vertices, strict=True)
        ]
    return result


def cloth(arm):
    fabric = material("OatKnit", (1, 1, 1), 0.78, knit(), vertex=True)
    top = Surface()
    body = sections(
        [
            (0.95, 0.173, 0.133, 0.014),
            (1.006, 0.136, 0.109, 0.022),
            (1.080, 0.116, 0.094, 0.024),
            (1.153, 0.129, 0.103, 0.024),
            (1.223, 0.153, 0.125, 0.029),
            (1.27, 0.156, 0.124, 0.028),
            (1.323, 0.156, 0.106, 0.022),
            (1.387, 0.177, 0.092, 0.020),
            (1.425, 0.125, 0.073, 0.022),
            (1.454, 0.054, 0.057, 0.022),
        ]
    )

    # 胸の開きの内側から首まで、袖口から手首までは肌が見える。
    def chest(u, v):
        a = tau * (u - 0.5)
        h = 1.201 + v * 0.235
        rx, rz, cz = body(h)
        cap = ease((h - 1.36) / 0.066)
        pos = np.array([(rx - 0.009) * sin(a), h, cz + (rz - 0.006) * cos(a)])
        meet = np.array(neck_section(a, h, -0.004 - 0.016 * ease((h - 1.404) / 0.031)))
        pos += (meet - pos) * cap
        top.add(
            pos,
            blend("spine_03", "neck_01", cap * 0.67),
            (u, v),
            SKIN * np.array([1.0, 0.948, 0.945]) * (1.01 - 0.015 * cap),
        )

    top.grid(76, 45, chest)
    bodice = Surface()

    def panel(u, v):
        a = tau * (u - 0.5)
        s, c = sin(a), cos(a)
        # 斜めの合わせは腰の一点に集め、そこから反対の肩へ伸ばす。
        opening = 0.153 * max(0, 1 - abs(s) / 0.64) ** 1.12 if c > 0 else 0
        # 肩の先は腕の球面に沿って落とし、合わせ目の先端を立たせない。
        opening += 0.018 * bell((abs(s) - 0.75) / 0.205)
        h = 0.967 + v * (
            1.419 - 0.967 - opening - 0.022 * abs(s) ** 2 - 0.017 * abs(s) ** 4
        )
        rx, rz, cz = body(h)
        x = rx * s
        # 合わせの端を左肩から胸の V、脇の結び目へ下ろす。厚みのすぐ下に陰を置く。
        dx = 0.116 - x
        d = h - 1.038 - 1.94 * dx
        front = max(c, 0)
        seam = 0.011 * bell(d / 0.016) - 0.003 * bell((d - 0.022) / 0.012)
        fan = (h - 1.039) / (0.076 + max(0.012, dx))
        folds = bell((h - 1.062) / 0.137)
        gathers = sin(25 * fan + 2.8 * sin(a * 2.1) + 0.27 * sin(h * 109))
        overlap = sin(111 * d + 1.43 * sin(h * 37)) * bell((d + 0.047) / 0.122)
        fold = 0.0018 * sin(22 * a + 42 * h) * folds + 0.0028 * bell((1 - v) / 0.014)
        fold += front * (seam + 0.0043 * overlap + 0.0065 * gathers * folds)
        shade = 1 - front * (
            0.41 * bell((d - 0.022) / 0.012)
            + 0.135 * (1 - overlap) * abs(overlap)
            + 0.142 * folds * (1 - gathers)
        )
        shade -= 0.14 * abs(s) ** 6
        z = (
            cz
            + (rz + fold) * c
            + 0.012
            * bell((h - 1.254) / 0.054)
            * bell((abs(s) - 0.36) / 0.35)
            * max(c, 0)
        )
        bodice.add(((rx + fold) * s, h, z), trunk(h), (u * 5, v * 3), OAT * shade)

    columns = 192
    bodice.grid(columns, 129, panel)
    edge_start = len(bodice.v) - (columns + 1)

    # 開いた衿の端から肩へ折り返す見返し。正面の V の深さは保つ。
    def facing(u, v):
        k = edge_start + round(u * columns)
        x, h, z = bodice.v[k]
        a = tau * (u - 0.5)
        shoulder = ease((0.8 - cos(a)) / 0.46)
        # 首の断面まで布をつなぎ、腕を振っても肩の裏側が開かないようにする。
        height = 1.407 + 0.007 * max(-cos(a), 0)
        end = np.array(neck_section(a, height, -0.005))
        edge = np.array([x * 0.992, h - 0.012, z - 0.011])
        target = edge + shoulder * (end - edge)
        pos = (1 - v) * np.array([x, h, z]) + v * target
        pos[1] += 0.003 * sin(pi * v)
        bodice.add(pos, trunk(pos[1]), (5 * u, 3 + v * 0.21), OAT * (1 - 0.145 * v))

    bodice.grid(columns, 11, facing)

    # 同じウェイトを持つ小さな輪を重ね、歩いても腰から離れないようにする。
    def knot(u, v):
        a, b = u * tau, v * tau
        r = 0.016 + 0.009 * cos(b) + 0.002 * sin(3 * a + b)
        x = 0.113 + r * cos(a) * 0.73
        h = 1.038 + 1.25 * r * sin(a)
        bodice.add(
            (x, h, 0.075 + 0.012 * sin(b) - 0.73 * (x - 0.113)),
            trunk(h),
            (u, v),
            OAT * (0.87 + 0.1 * cos(3 * a)),
        )

    bodice.grid(44, 22, knot)
    armshape = sections(
        [
            (0.812, 0.199, 0.026, 0.017),
            (0.85, 0.206, 0.025, 0.026),
            (0.885, 0.208, 0.019, 0.024),
            (0.952, 0.208, 0.001, 0.032),
            (1.030, 0.203, -0.020, 0.036),
            (1.055, 0.202, -0.023, 0.035),
            (1.089, 0.201, -0.027, 0.036),
            (1.165, 0.193, -0.013, 0.041),
            (1.25, 0.185, 0.004, 0.045),
            (1.324, 0.17, 0.011, 0.046),
        ]
    )
    skin = next(obj for obj in arm.children if obj.name == "Skin")
    outline = wrists(skin)
    arms = Surface()
    ends = {}
    for side, sign in SIDES:
        ring = outline[sign]

        def arm_skin(u, v, side=side, sign=sign, ring=ring):
            count = len(ring)
            index = round(u * count) % count
            a, wrist, weights, normal = ring[index]
            if not v:
                ends[len(arms.v)] = normal
            h = wrist[1] + (1.305 - wrist[1]) * v
            a += (ring[0][0] + tau * index / count - a) * ease(v / 0.12)
            cx, z, r = armshape(h)
            underarm = ease((h - 1.147) / 0.095)
            across = sign * r * sin(a)
            across += underarm * (0.006 - 0.65 * min(0, across))
            # 肘の外側と前腕の親指側をわずかにふくらませる。
            outside = max(0, sign * sin(a))
            x = sign * (cx + across + 0.0023 * outside * bell((h - 1.046) / 0.067))
            z += 1.21 * r * cos(a) - 0.005 * bell((h - 1.084) / 0.028) * max(0, -cos(a))
            meet = ease((h - wrist[1]) / 0.056)
            x += (wrist[0] - x) * (1 - meet)
            z += (wrist[2] - z) * (1 - meet)
            blend_weights = {
                key: amount * (1 - meet) for key, amount in weights.items()
            }
            for key, amount in arm_weight(h, side).items():
                blend_weights[key] = blend_weights.get(key, 0) + amount * meet
            shade = 1 - 0.3 * v**9 - 0.12 * underarm * max(0, -sign * sin(a))
            arms.add(
                (x, h, z),
                blend_weights,
                project_uv(x, 0.858 - abs(h - 0.858) * 0.15, z),
                (shade,) * 3,
            )

        # 輪の終点は始点を使い、前腕の縦に法線の切れ目を残さない。
        count = len(ring)
        for row in range(47):
            for i in range(count):
                k = len(arms.v)
                arm_skin(i / count, row / 46)
                if row:
                    nxt = k + 1 if i < count - 1 else k + 1 - count
                    arms.f.append((k - count, nxt - count, nxt, k))

        def sleeve(u, v, side=side, sign=sign):
            a = u * tau
            outer = sin(a) * sign
            h = 1.287 + v * 0.117 + 0.011 * outer * (1 - v)
            cx, cz, r = armshape(h)
            cap = ease((h - 1.324) / 0.080)
            r = (
                0.054
                + 0.003 * v
                + 0.0015 * sin(9 * a + 4 * v)
                + 0.002 * bell((v - 0.024) / 0.015)
            ) * (1 - cap**3)
            w = {k: q * (1 - cap) for k, q in arm_weight(h, side).items()}
            w["spine_03"] = cap
            bodice.add(
                (
                    sign * (cx + 0.003 - 0.045 * cap) + r * sin(a),
                    h,
                    cz + r * 1.18 * cos(a),
                ),
                w,
                (u * 2, v * 2),
                OAT * (0.97 - 0.18 * max(0, -outer)),
            )

        bodice.grid(48, 34, sleeve)
    top.build("Arms", material("BareSkin", (1, 1, 1), 0.68, vertex=True), arm)
    forearm = arms.build("Forearms", skin.active_material, arm).data
    forearm.normals_split_custom_set_from_vertices(
        [ends.get(v.index, v.normal) for v in forearm.vertices]
    )
    bodice.build("Outer", fabric, arm)
    skirt = Surface()
    cut = sections(
        [
            (0.373, 0.171, 0.129, 0.014),
            (0.48, 0.170, 0.130, 0.02),
            (0.65, 0.177, 0.133, 0.017),
            (0.836, 0.188, 0.145, 0.01),
            (0.902, 0.185, 0.141, 0.009),
            (0.955, 0.172, 0.133, 0.017),
            (1.012, 0.138, 0.111, 0.025),
            (1.047, 0.126, 0.104, 0.023),
        ]
    )

    def hem(u, v):
        a = (u - 0.5) * tau
        s, c = sin(a), cos(a)
        h = 0.373 + v * 0.674
        rx, rz, cz = cut(h)
        shift = h - 1.035 + 0.46 * (0.113 - rx * s)
        fold = (0.003 * sin(10 * a + 4 * v) + 0.002 * sin(17 * a - 5 * v)) * (1 - v)
        fold += 0.002 * bell((h - 0.379) / 0.003)
        fold += (
            0.0074
            * bell(shift / 0.148)
            * sin(shift * (104 + 17 * s) + 0.7 * sin(8 * a))
            * max(0, c)
        )
        x = (rx + fold) * s
        # 膝を曲げたときに中央の布は渡し、左右の裾はそれぞれの脛へ追従させる。
        l = ease(0.5 + x / 0.116)
        shin = ease((0.57 - h) / 0.12)
        hips = ease((h - 0.73) / 0.19)
        w = {"pelvis": hips}
        for side, q in (("l", l), ("r", 1 - l)):
            w["calf_" + side] = q * shin
            w["thigh_" + side] = q * (1 - hips - shin)
        if h > 0.955:
            w = trunk(h)
        shade = (
            1
            - 0.22 * bell((h - 0.970) / 0.008)
            - 0.17 * bell((abs(a) - pi / 2) / 0.016)
            + fold * 19
        )
        skirt.add(
            (x, h + 0.002 * sin(5 * a) * (1 - v), cz + (rz + fold) * c),
            w,
            (u * 5, v * 4),
            OAT * shade,
        )

    skirt.grid(100, 76, hem)
    skirt.build("PleatedSkirt", fabric, arm)


def sandals(arm, shoe):
    legs, shoes, metal = Surface(), Surface(), Surface()
    ankle = 0.078 + shoe["rise"]
    angle = shoe["pitch"]
    leather = np.array([0.746, 0.494, 0.304])
    shin = sections(
        [
            (0.075, 0.027, 0.035, 0),
            (0.135, 0.025, 0.032, -0.003),
            (0.225, 0.034, 0.046, -0.005),
            (0.306, 0.045, 0.053, -0.008),
            (0.39, 0.044, 0.052, 0.002),
            (0.456, 0.041, 0.047, 0.016),
        ]
    )
    for side, sign in SIDES:
        foot = {"foot_" + side: 1}
        cx = sign * 0.087

        # 足首の初期角度は実行時に骨で付ける。靴型を逆に回して同じ支点へ戻す。
        def rest(x, y, z, cx=cx):
            y -= ankle
            return (
                cx + x,
                0.078 + cos(angle) * y + sin(angle) * z,
                cos(angle) * z - sin(angle) * y,
            )

        def calf(u, v, side=side, cx=cx):
            h = 0.068 + v * 0.39
            r, rz, z = shin(h)
            x = cx + r * sin(u * tau)
            w = leg_weight(side, h, x)
            if h < 0.2:
                w = blend("foot_" + side, "calf_" + side, ease((h - 0.072) / 0.063))
            legs.add(
                (x, h, z + rz * cos(u * tau)), w, (u, v), SKIN * (0.95 - 0.46 * v**12)
            )

        legs.grid(44, 44, calf)

        def sole(z):
            return (
                0.005
                + shoe["rise"] * (1 - ease((z - 0.002) / 0.112))
                + 0.49 * max(0, z - shoe["ball"])
            )

        for surface, base, high in [(shoes, leather, 0.005), (legs, SKIN, 0.021)]:

            def bed(
                u,
                v,
                surface=surface,
                high=high,
                base=base,
                foot=foot,
                rest=rest,
                sole=sole,
            ):
                a = u * tau
                z = -0.058 + 0.226 * v
                r = (
                    0.034
                    + 0.012 * bell((z - 0.118) / 0.044)
                    - 0.008 * bell((z - 0.047) / 0.029)
                ) * (1 - 0.99 * (abs(2 * v - 1) ** 10))
                arch = 0.038 * bell((z - 0.005) / 0.053) if surface is legs else 0
                y = (
                    sole(z)
                    + (0.019 + arch if surface is legs else 0)
                    + (high + arch) * cos(a)
                )
                surface.add(
                    rest(r * sin(a), y, z), foot, (u, v), base * (0.86 + 0.14 * cos(a))
                )

            surface.grid(44, 60, bed)

        def heel(u, v, rest=rest, foot=foot):
            a = u * tau
            r = 0.0055 + 0.017 * v**4
            shoes.add(
                rest(r * sin(a), 0.076 * v, shoe["heel"] + 0.011 * v + r * cos(a)),
                foot,
                (u, v),
                leather * (0.55 + 0.45 * v),
            )

        shoes.grid(24, 20, heel)
        for band in range(3):

            def strap(u, v, band=band, foot=foot, rest=rest, sole=sole):
                a = u * tau
                if band == 0:
                    z = 0.118 + 0.023 * v
                    pt = rest(0.0465 * sin(a), sole(z) + 0.022 + 0.024 * cos(a), z)
                elif band == 1:
                    pt = rest(0.031 * sin(a), ankle + 0.007 + 0.014 * v, 0.039 * cos(a))
                else:
                    a = pi * (u + 0.5)
                    pt = rest(0.036 * sin(a), 0.075 + 0.08 * v, -0.017 + 0.037 * cos(a))
                shoes.add(pt, foot, (u, v), leather * (0.86 + 0.14 * sin(v * pi)))

            shoes.grid(52, 6, strap, band == 0)
        metal.oval(
            rest(0.032 * sign, ankle + 0.015, 0.004), [0.003, 0.008, 0.011], foot
        )
    legs.build("Stockings", material("Legs", (1, 1, 1), 0.74, vertex=True), arm)
    shoes.build("Uppers", material("Sandal", (1, 1, 1), 0.37, vertex=True), arm)
    metal.build("Buckle", material("Gold", (0.84, 0.59, 0.19), 0.24), arm)


def dress(arm, shoe):
    cloth(arm)
    sandals(arm, shoe)
