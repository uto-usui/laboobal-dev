"""目の開口部を角膜の曲面で切り、まぶたを同じ曲線から張る。"""

from math import exp, pi, sin

import numpy as np
from anatomy import socket
from complexion import project_uv
from mathutils import Vector
from mesh import Surface, ease, material, xyz

HEAD = {"head": 1}


def gaze(hull, arm, complexion):
    rng = np.random.default_rng(238)
    white, lids, brows, tear, lash = [Surface() for _ in range(5)]
    feather = []
    for side in (-1, 1):
        # 眼球のうち見える範囲だけを張る。虹彩を球の上に重ねて白目から浮くのを防ぐ。
        def lens(u, v):
            a = (u - 0.5) * 0.0268
            width = sin(pi * u) ** 0.83
            h = (0.00608 * v - 0.00295) * width
            dy = h + 0.0011 * (u - 0.5) - 0.0007 * (u - 0.42) ** 2
            z = (
                0.13872
                - 0.19 * a
                - 0.00381 * (a / 0.0134) ** 2
                - 0.0008 * (dy / 0.004) ** 2
            )
            # 虹彩を覆う角膜の頂点と、外側の白目との高さの差。
            z += 0.00083 * exp(
                -(((a + 0.0005) / 0.0059) ** 2) - ((dy - 0.00085) / 0.0059) ** 2
            )
            z += socket(0.0315 + a, 1.5835 + dy)
            return np.array([side * (0.0315 + a), 1.5835 + dy, z])

        for i in range(87):
            for j in range(27):
                u, v = i / 86, j / 26
                p = lens(u, v)
                r = np.hypot(p[0] - side * 0.031, p[1] - 1.58435)
                shade = (0.57 + 0.43 * sin(pi * (0.84 * v + 0.14))) * (
                    0.69 + 0.31 * sin(pi * u)
                )
                sclera = np.array([0.426, 0.397, 0.373]) * shade
                angle = np.arctan2(p[1] - 1.58435, p[0] - side * 0.031)
                pigment = np.array([0.086, 0.041, 0.017]) * (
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

            def rim(u, v):
                base = lens(u, 1 if sign > 0 else 0)
                x, y, z = base
                y += (
                    sign
                    * v
                    * (0.0084 if sign > 0 else 0.006)
                    * (0.38 + 0.62 * sin(pi * u))
                )
                pt = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                # まぶたの水際には厚みを持たせ、奥の皮膚へ滑らかに戻す。
                depth = z + 0.00026 + (0.00055 if sign > 0 else 0.00009) * sin(pi * v)
                blend = max(ease((v - 0.13) / 0.87), ease((abs(u - 0.5) - 0.4) * 10))
                depth = depth * (1 - blend) + (pt.z - 0.00023) * blend
                depth += 0.00018 * exp(-(((v - 0.19) / 0.13) ** 2))
                return x, y, depth

            def lid(u, v):
                pos = rim(u, v)
                feather.append(
                    max(ease((v - 0.23) / 0.59), ease((abs(u - 0.5) - 0.36) / 0.14))
                )
                shade = 0.82 + 0.15 * ease(v / 0.5)
                if sign > 0:
                    shade *= 1 - 0.195 * exp(-(((v - 0.58) / 0.13) ** 2))
                lids.add(
                    pos, HEAD, project_uv(*pos), np.array([0.985, 0.915, 0.907]) * shade
                )

            lids.grid(52, 14, lid, sign * side < 0)
            if sign > 0:

                def edge(u, v):
                    p = np.array(rim(u, v * 0.053))
                    p[2] += 0.00015
                    lash.add(p, HEAD)

                lash.grid(52, 2, edge, side < 0)

            # 角膜の縁からまぶたまで、内側の厚みを埋める。
            def margin(u, v):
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

                def cilium(u, v):
                    p = np.array(rim(root, 0.03))
                    p[0] += side * (
                        v * length * (0.18 + 0.48 * root)
                        + (u - 0.5) * 0.000135 * (1 - 0.9 * v)
                    )
                    p[1] += sign * length * (0.32 * v * v - 0.11 * sin(pi * v))
                    p[2] += length * v
                    lash.add(p, HEAD)

                lash.grid(1, 4, cilium, side < 0)
        tear.oval(lens(0.04, 0.45), (0.00135, 0.00079, 0.00048), HEAD)
        # 眉頭から眉尻へ一本ずつ寝かせ、外側を薄くする。
        for _ in range(390):
            offset = rng.uniform(0.002, 0.948)
            h = rng.normal(0, 0.00123) * sin(pi * offset) ** 0.4
            size = rng.uniform(0.00022, 0.00057)

            def hair(u, v):
                t = offset + v * (0.024 + 0.053 * offset)
                x = side * (0.011 + 0.041 * t)
                y = (
                    1.596
                    + 0.00225 * sin(pi * t)
                    - 0.002 * t * t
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
    mouth.oval((0, 1.5098, 0.135), (0.0195, 0.00185, 0.001), HEAD)
    mouth.build("OralShadow", material("OralShadow", (0.12, 0.033, 0.029), 0.8), arm)
    for mesh, name, c, r in [
        (white, "Eye", None, 0.125),
        (lash, "Lash", (0.032, 0.017, 0.011), 0.62),
        (brows, "Brow", (0.035, 0.018, 0.012), 0.76),
        (tear, "Tear", (0.473, 0.289, 0.227), 0.125),
    ]:
        mesh.build(name, material(name, c or (1, 1, 1), r, vertex=c is None), arm)
