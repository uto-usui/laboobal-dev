"""目の開口部を角膜の曲面で切り、まぶたを同じ曲線から張る。"""

from math import exp, pi, sin

import numpy as np
from mesh import Surface, ease, material, relief, texture

HEAD = {"head": 1}


def gaze(hull, arm):
    rng = np.random.default_rng(238)
    white, lids, brows, tear, lash = [Surface() for _ in range(5)]
    for side in (-1, 1):
        # 眼球のうち見える範囲だけを張る。虹彩を球の上に重ねて白目から浮くのを防ぐ。
        def lens(u, v):
            a = (u - 0.5) * 0.0268
            width = sin(pi * u) ** 0.83
            h = (0.00565 * v - 0.0027) * width
            dy = h + 0.0011 * (u - 0.5) - 0.0007 * (u - 0.42) ** 2
            z = (
                0.1403
                - 0.19 * a
                - 0.0047 * (a / 0.0134) ** 2
                - 0.0008 * (dy / 0.004) ** 2
            )
            return np.array([side * (0.0315 + a), 1.5835 + dy, z])

        for i in range(87):
            for j in range(27):
                u, v = i / 86, j / 26
                p = lens(u, v)
                r = np.hypot(p[0] - side * 0.031, p[1] - 1.5841)
                shade = (0.57 + 0.43 * sin(pi * (0.84 * v + 0.14))) * (
                    0.69 + 0.31 * sin(pi * u)
                )
                sclera = np.array([0.286, 0.255, 0.217]) * shade
                angle = np.arctan2(p[1] - 1.5841, p[0] - side * 0.031)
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
                    * (0.0076 if sign > 0 else 0.0046)
                    * (0.38 + 0.62 * sin(pi * u))
                )
                pt = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                # まぶたの水際には厚みを持たせ、奥の皮膚へ滑らかに戻す。
                depth = z + 0.00022 + (0.00095 if sign > 0 else 0.00055) * sin(pi * v)
                blend = max(ease((v - 0.13) / 0.87), ease((abs(u - 0.5) - 0.4) * 10))
                depth = depth * (1 - blend) + (pt.z - 0.00055) * blend
                depth += 0.00028 * exp(-(((v - 0.19) / 0.13) ** 2))
                return x, y, depth

            def lid(u, v):
                color = np.array([0.355, 0.163, 0.108]) * (0.78 + 0.22 * ease(v / 0.5))
                if sign > 0:
                    color *= 1 - 0.31 * exp(-(((v - 0.58) / 0.1) ** 2))
                lids.add(rim(u, v), HEAD, (u, v), color)

            lids.grid(52, 14, lid, sign * side < 0)
            if sign > 0:

                def edge(u, v):
                    p = np.array(rim(u, v * 0.074))
                    p[2] += 0.00015
                    lash.add(p, HEAD)

                lash.grid(52, 2, edge, side < 0)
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
    for mesh, name, c, r in [
        (white, "Eye", None, 0.19),
        (lids, "Lid", None, 0.58),
        (lash, "Lash", (0.032, 0.017, 0.011), 0.62),
        (brows, "Brow", (0.035, 0.018, 0.012), 0.76),
        (tear, "Tear", (0.33, 0.113, 0.092), 0.19),
    ]:
        mesh.build(name, material(name, c or (1, 1, 1), r, vertex=c is None), arm)


def face_material():
    # こめかみや後頭部に鼻や髭の分布が重ならないよう、頭を円筒に展開する。
    rng = np.random.default_rng(914)
    y, x = np.mgrid[:1024, :1024] / 1024
    az = (x - 0.5) * 2 * pi
    x = 0.11 * abs(np.sin(az))
    y = 1.405 + y * 0.31
    front = np.clip(3 * np.cos(az) - 1.5, 0, 1)

    def patch(a, b, w, h):
        return front * np.exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)

    pores = rng.normal(0, 0.000018, x.shape)
    beard = patch(0.031, 1.496, 0.039, 0.021) + patch(0.009, 1.526, 0.016, 0.004)
    stubble = beard * (rng.random(x.shape) < 0.15)
    rough = 0.595 + 0.035 * np.sin(170 * x) * np.sin(84 * y) + pores * 1630
    rough -= 0.196 * patch(0, 1.555, 0.015, 0.035) + 0.112 * patch(
        0.007, 1.623, 0.055, 0.026
    )
    rough -= 0.11 * patch(0.009, 1.511, 0.018, 0.004)
    relief_map = pores * (1 + 0.53 * patch(0.036, 1.554, 0.016, 0.012))
    relief_map += 0.000077 * stubble
    for h in [1.613, 1.621, 1.629]:
        relief_map -= 0.000052 * patch(
            0.012, h + 0.001 * np.sin(165 * x), 0.035, 0.00053
        )
    mat = material("Skin", (1, 1, 1), 0.58, relief("Pores", relief_map, 0.57, 0.31))
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = texture("SkinRoughness", np.stack([rough] * 3, axis=-1))
    tree.links.new(
        node.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Roughness"]
    )
    # 肌のきめに合わせて色にもわずかなむらを付け、口の周りだけ青みを残す。
    base = 0.976 + pores * 1190 - 0.21 * stubble - 0.044 * beard
    base -= 0.026 * patch(0.035, 1.568, 0.023, 0.007)
    base -= 0.061 * patch(0.026, 1.524, 0.0025, 0.015)
    base -= 0.10 * patch(0.041, 1.584, 0.014, 0.006)
    tone = tree.nodes.new("ShaderNodeTexImage")
    tone.image = texture(
        "Complexion",
        np.clip(
            np.stack([base - 0.036 * beard, base, base + 0.021 * beard], axis=-1), 0, 1
        ),
    )
    tree.links.new(
        tone.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Base Color"]
    )
    return mat
