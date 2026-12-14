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


def gaze(hull, arm, complexion):
    rng = np.random.default_rng(238)
    white, lids, brows, tear, lash = [Surface() for _ in range(5)]
    feather = []
    for side in (-1, 1):
        # 眼球のうち見える範囲だけを張る。虹彩を球の上に重ねて白目から浮くのを防ぐ。
        def lens(u, v, side=side):
            a = (u - 0.5) * 0.0268
            dy = lid_height(u, v) * 0.001
            # 目尻は奥へ回り込み、瞳の前の角膜だけが光を鋭く返す。
            z = (
                0.13992
                - 0.145 * a
                - 0.0039 * (a / 0.0134) ** 2
                - 0.00063 * ((dy - 0.0006) / 0.004) ** 2
            )
            z += 0.00105 * exp(
                -(((a + 0.00045) / 0.0057) ** 2) - ((dy - 0.00075) / 0.0057) ** 2
            )
            z += socket(0.0315 + a, 1.5835 + dy)
            return np.array([side * (0.0315 + a), 1.5835 + dy, z])

        for i in range(87):
            for j in range(27):
                u, v = i / 86, j / 26
                p = lens(u, v)
                r = np.hypot(p[0] - side * 0.031, p[1] - 1.58463)
                shade = (0.31 + 0.69 * sin(pi * (0.74 * v + 0.26))) * (
                    0.69 + 0.31 * sin(pi * u)
                )
                sclera = np.array([0.303, 0.258, 0.231]) * shade
                angle = np.arctan2(p[1] - 1.58463, p[0] - side * 0.031)
                pigment = np.array([0.063, 0.031, 0.014]) * (
                    0.86 + 0.14 * sin(63 * angle + 710 * r)
                )
                pigment *= 0.43 + 0.57 * ease((0.00595 - r) / 0.00155)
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
                    p = lens(u, v * 0.034)
                    p[2] += 0.00029 + 0.00014 * sin(pi * v)
                    tear.add(p, HEAD)

                tear.grid(64, 5, liquid, side < 0)
            for _ in range(66 if sign > 0 else 26):
                root = rng.uniform(0.105, 0.97)
                length = rng.uniform(0.0017, 0.00325) * (1 if sign > 0 else 0.49)

                def cilium(u, v, root=root, length=length, sign=sign, side=side):
                    p = np.array(rim(root, 0.03))
                    p[0] += side * (
                        v * length * (0.18 + 0.48 * root)
                        + (u - 0.5) * 0.00011 * (1 - 0.9 * v)
                    )
                    p[1] += sign * length * (0.44 * v * v - 0.13 * sin(pi * v))
                    p[2] += length * v
                    lash.add(p, HEAD)

                lash.grid(1, 4, cilium, side < 0)
        tear.oval(lens(0.04, 0.45), (0.00135, 0.00079, 0.00048), HEAD)
        # 眉頭から眉尻へ一本ずつ寝かせ、外側を薄くする。
        for _ in range(475):
            offset = rng.uniform(0.002, 0.948)
            h = rng.normal(0, 0.00144) * sin(pi * offset) ** 0.4
            size = rng.uniform(0.00019, 0.00049)

            def hair(u, v, side=side, offset=offset, h=h, size=size):
                t = offset + v * (0.024 + 0.053 * offset)
                x = side * (0.011 + 0.041 * t)
                y = (
                    1.596
                    + 0.00315 * sin(pi * t)
                    - 0.0031 * t * t
                    + h
                    + 0.002 * v * (1 - 1.44 * t)
                    + size * (u - 0.5) * (1 - 0.82 * v)
                )
                p = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                brows.add((x, y, p.z + 0.00029 + 0.00032 * sin(pi * v)), HEAD)

            brows.grid(1, 3, hair, side > 0)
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
    for mesh, name, c, r in [
        (white, "Eye", None, 0.125),
        (lash, "Lash", (0.032, 0.017, 0.011), 0.62),
        (brows, "Brow", (0.035, 0.018, 0.012), 0.76),
        (tear, "Tear", (0.473, 0.289, 0.227), 0.125),
    ]:
        mesh.build(name, material(name, c or (1, 1, 1), r, vertex=c is None), arm)
