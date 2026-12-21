"""目の開口部を角膜の曲面で切り、まぶたを同じ曲線から張る。"""

from math import exp, pi, sin

import numpy as np
from anatomy import socket
from complexion import project_uv
from mathutils import Vector
from mesh import Surface, ease, material, xyz

HEAD = {"head": 1}


# 目頭から目尻までの位置 u で、上と下のまぶたの頂点を少しずらす。
# 顔ごとの変形とアイラインにも同じ曲線を使う。単位は mm。
OPENING = 7.7


def lid_height(u, v):
    width = np.maximum(0, np.sin(np.pi * u)) ** 0.78
    slope = 1.35 * (u - 0.5) - 0.7 * (u - 0.42) ** 2
    return slope + (OPENING * v - 3.35 - 1.65 * (u - 0.5)) * width


def gaze(hull, arm, complexion, eyes=None, *, grooming=None):
    rng = np.random.default_rng(238 if grooming is None else grooming.seed)
    white, lids, brows, tear, lash = [Surface() for _ in range(5)]
    cornea = Surface()
    feather = []
    for side in (-1, 1):
        shape = eyes[side] if eyes else None

        # 眼球のうち見える範囲だけを張る。虹彩を球の上に重ねて白目から浮くのを防ぐ。
        def lens(u, v, side=side, shape=shape):
            a = (u - 0.5) * 0.0268
            dy = (shape.lid(u, v) if shape else lid_height(u, v)) * 0.001
            # 目尻は奥へ回り込み、瞳の前の角膜だけが光を鋭く返す。
            z = (
                0.13942
                - 0.145 * a
                - 0.0039 * (a / 0.0134) ** 2
                - 0.00063 * ((dy - 0.0006) / 0.004) ** 2
            )
            z += 0.00050 * exp(
                -(((a + 0.00045) / 0.0057) ** 2) - ((dy - 0.00075) / 0.0057) ** 2
            )
            z += socket(0.0315 + a, 1.5835 + dy)
            return np.array([side * (0.0315 + a), 1.5835 + dy, z])

        # 虹彩の上だけ角膜が前へ出る。縁の厚みをなくしてまぶたの内側に収める。
        def dome(u, v, side=side):
            pos = lens(u, v)
            r = np.hypot(pos[0] - side * 0.031, pos[1] - 1.58463)
            cap = 0.00016 + 0.00082 * exp(-((r / 0.0058) ** 2))
            pos[2] += 0.00003 + cap * ease(min(u, 1 - u) / 0.25) * ease(
                min(v, 1 - v) / 0.19
            )
            cornea.add(pos, HEAD, (u, v))

        cornea.grid(52, 18, dome, side < 0)
        for i in range(87):
            for j in range(27):
                u, v = i / 86, j / 26
                p = lens(u, v)
                r = np.hypot(p[0] - side * 0.031, p[1] - 1.58463)
                shade = (0.31 + 0.69 * sin(pi * (0.74 * v + 0.26))) * (
                    0.69 + 0.31 * sin(pi * u)
                )
                # 目頭・目尻に寄るほど血色が増し、上まぶたの直下には影が落ちる。
                shade *= 1 - 0.62 * ease((v - 0.61) / 0.38)
                tint = ease((abs(u - 0.5) - 0.25) / 0.25)
                sclera = (
                    np.array([0.43, 0.392, 0.35])
                    + tint * np.array([-0.06, -0.18, -0.16])
                ) * shade
                angle = np.arctan2(p[1] - 1.58463, p[0] - side * 0.031)
                pigment = np.array([0.083, 0.043, 0.019]) * (
                    0.86 + 0.14 * sin(63 * angle + 710 * r)
                )
                pigment *= 0.24 + 0.76 * ease((0.00592 - r) / 0.00145)
                pigment *= 0.15 + 0.85 * ease((r - 0.00215) / 0.00038)
                t = ease((r - 0.00538) / 0.00048)
                color = (1 - t) * pigment * shade + t * sclera
                white.add(p, HEAD, (u, v), color)
                if i and j:
                    k = len(white.v) - 1
                    face = (k - 28, k - 1, k, k - 27)
                    white.f.append(face if side > 0 else face[::-1])
        for sign in (1, -1):

            def rim(u, v, sign=sign):
                base = lens(u, 1 if sign > 0 else 0)
                x, y, z = base
                y += (
                    sign
                    * v
                    * (0.0084 if sign > 0 else 0.006)
                    * (0.38 + 0.62 * sin(pi * u))
                )
                pt = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                # 角膜を包む縁、上の折り返し、下のふくらみを別の断面にする。
                # 開口越しに奥の面を拾った場合は眼窩の底へ引き込まない。
                outside = ease((abs(u - 0.5) - 0.35) / 0.15)
                blend = max(ease((v - 0.08) / 0.92), outside)
                target = max(pt.z - 0.00019, z - 0.0035)
                depth = (z + 0.00046) * (1 - blend) + target * blend
                roll = exp(-(((v - 0.21) / 0.18) ** 2))
                fold = exp(-(((v - 0.51) / 0.095) ** 2))
                if sign > 0:
                    depth += (0.00054 * roll - 0.00072 * fold) * (1 - outside)
                else:
                    depth += 0.00039 * roll * (1 - outside)
                return x, y, depth

            def lid(u, v, sign=sign):
                pos = rim(u, v)
                feather.append(
                    max(ease((v - 0.23) / 0.59), ease((abs(u - 0.5) - 0.36) / 0.14))
                )
                shade = 0.50 + 0.40 * ease(v / 0.48)
                if sign > 0:
                    shade *= 1 - 0.39 * exp(-(((v - 0.51) / 0.11) ** 2))
                lids.add(
                    pos, HEAD, project_uv(*pos), np.array([0.94, 0.81, 0.775]) * shade
                )

            lids.grid(52, 14, lid, sign * side < 0)
            if sign > 0:

                def edge(u, v):
                    p = np.array(rim(u, v * 0.090))
                    p[2] += 0.00015
                    lash.add(p, HEAD)

                lash.grid(52, 2, edge, side < 0)

            # 角膜の縁からまぶたまで、内側の厚みを埋める。
            def margin(u, v, sign=sign):
                a = lens(u, 1 if sign > 0 else 0)
                b = np.array(rim(u, 0))
                a[2] -= 0.00017
                pos = a + (b - a) * v
                feather.append(0)
                lids.add(pos, HEAD, project_uv(*pos), (0.86, 0.576, 0.545))

            lids.grid(52, 3, margin, sign * side < 0)
            if sign < 0:

                def liquid(u, v):
                    p = lens(u, v * (0.043 if grooming else 0.065))
                    p[2] += 0.00035 + 0.00021 * sin(pi * v)
                    # 下まぶたに沿う方向と水際の幅を、涙の反射の位置に使う。
                    tear.add(p, HEAD, (u, v))

                tear.grid(64, 5, liquid, side < 0)
            # 同じ根元の周りに長さと向きの違う毛を束ね、先端だけ外へ反らす。
            for center in np.linspace(0.13, 0.95, 31 if sign > 0 else 15):
                if grooming:
                    # 束の間隔と伏せる角度をずらす。下まつ毛を等間隔に置くと
                    # 縁の手前で線が並び、瞬きのたびに縞が目立ってしまう。
                    center += rng.uniform(-0.014, 0.014)
                    reach = rng.uniform(0.71, 1.22) * sin(pi * center) ** 0.38
                    reach *= (
                        (1.49 if grooming.sex == "f" else 1.21) if sign > 0 else 0.67
                    )
                for fan in (-1, 0, 1):
                    root = center + rng.uniform(-0.007, 0.007)
                    length = rng.uniform(0.0025, 0.0046) * (1 if sign > 0 else 0.49)
                    slant = 0.06 + 0.52 * center + 0.14 * fan
                    if grooming:
                        length *= reach
                        slant += rng.uniform(-0.27, 0.27)
                    base = np.array(rim(root, 0.022))

                    def cilium(
                        u,
                        v,
                        base=base,
                        length=length,
                        sign=sign,
                        side=side,
                        slant=slant,
                        root=root,
                    ):
                        width = (u - 0.5) * 0.00021 * (1 - 0.94 * v)
                        rise = sign * length * (0.57 * v * v - 0.11 * sin(pi * v))
                        if grooming:
                            width *= (1.22 if sign > 0 else 0.67) * (1 - 0.28 * v)
                            rise *= 0.83 + 0.31 * sin(root * 57)
                        pos = base + [
                            side * (v * length * slant + width),
                            rise,
                            length * v,
                        ]
                        lash.add(pos, HEAD, (u, v))

                    lash.grid(1, 4, cilium, side < 0)
        tear.oval(lens(0.04, 0.45), (0.00135, 0.00079, 0.00048), HEAD)
        # 眉頭では毛を立て、眉山を越えるとこめかみへ寝かせる。
        count = 65 if grooming else 275 if shape else 228
        for _ in range(count):
            root = rng.uniform(0.018, 0.907)
            spread = sin(pi * root) ** 0.45
            sigma = shape.brow(root)[2] * 0.36 if shape else 0.00153
            band = rng.normal(0, sigma) * spread
            for strand in (-1, 0, 1):
                start = root + rng.uniform(-0.006, 0.006)
                h = band + strand * 0.00019
                size = rng.uniform(0.00016, 0.00029)
                length = rng.uniform(0.068, 0.13) * (0.38 + 0.62 * ease(root / 0.38))
                lift = 0.0033 * (1 - 1.37 * root) + 0.00051 * strand - 0.34 * h

                if grooming:
                    # 眉頭の短い毛を立て、眉尻へ向かってなだらかに寝かせる。
                    size *= rng.uniform(0.55, 0.89)
                    length *= 1.09
                    lift = lift * 0.64 + rng.normal(0, 0.00051)
                if shape:
                    lift += rng.normal(0, 0.00064)
                    size *= 0.83

                def hair(
                    u,
                    v,
                    side=side,
                    start=start,
                    h=h,
                    size=size,
                    length=length,
                    lift=lift,
                    shape=shape,
                ):
                    t = start + length * v
                    if shape:
                        bx, by, _ = shape.brow(t)
                        x = side * bx
                    else:
                        x = side * (0.011 + 0.041 * t)
                        by = 1.5954 + 0.00315 * sin(pi * t) - 0.0031 * t * t
                    y = (
                        by
                        + h
                        + v * lift
                        + 0.00053 * sin(pi * v)
                        + size * (u - 0.5) * (1 - 0.91 * v)
                    )
                    p = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                    brows.add(
                        (x, y, p.z + 0.00015 + 0.00040 * sin(pi * v)), HEAD, (u, v)
                    )

                brows.grid(1, 4, hair, side > 0)
    lid_mesh = lids.build("Lid", complexion, arm).data
    # 接合部の法線を頬・眉弓に近づけ、別メッシュの輪郭に沿った暗い線を防ぐ。
    normals = []
    for vert, (x, y, z), weight in zip(lid_mesh.vertices, lids.v, feather, strict=True):
        n = hull.ray_cast((x, y, 0.24), (0, 0, -1))[1]
        normals.append(vert.normal.lerp(Vector(xyz(n)), weight).normalized())
    lid_mesh.normals_split_custom_set_from_vertices(normals)
    # 口の奥に光が回り込んでも、上下の唇の間は暗く保つ。
    mouth = Surface()

    def opening(u, v):
        # 口角は中央より低く奥にある。唇の裏側で頬まで届くように弧を描く。
        t = 2 * u - 1
        mouth.add(
            (
                0.026 * t,
                1.509 - 0.002 * t * t + 0.009 * (v - 0.5),
                0.1428 - 0.009 * t * t,
            ),
            HEAD,
        )

    mouth.grid(48, 4, opening)
    mouth.build("OralShadow", material("OralShadow", (0.049, 0.011, 0.009), 0.8), arm)
    glass = material("Cornea", (0.008, 0.009, 0.011), 0.082)
    glass.use_backface_culling = True
    glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.16
    cornea.build("Cornea", glass, arm)
    for mesh, name, c, r in [
        (white, "Eye", None, 0.48),
        (lash, "Lash", (0.032, 0.017, 0.011), 0.62),
        (brows, "Brow", (0.035, 0.018, 0.012), 0.76),
        (tear, "Tear", (0.298, 0.136, 0.111), 0.125),
    ]:
        mesh.build(name, material(name, c or (1, 1, 1), r, vertex=c is None), arm)
