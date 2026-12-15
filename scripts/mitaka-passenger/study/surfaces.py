"""中立形状の接空間法線を既存の UV に焼き、毛穴、粗さ、虹彩を配布用に整える。"""

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

from complexion import bilinear
from mesh import material, texture
from study.cards import unit
from study.projection import UV_SIZE, correspondence, uv_samples
from study.transfer import coordinates, ply, ramp


def pixels(image):
    w, h = image.size
    data = np.empty((h, w, 4), "f")
    image.pixels.foreach_get(data.ravel())
    return data


def face_normals(mesh, folder):
    v, f = ply(folder / "flame_canonical.ply")
    if v.shape != (5023, 3) or f.shape != (9976, 3):
        raise ValueError("Unexpected FLAME topology")
    # R10 で保存した変換を使う。転写後の顎から縮尺を再計算すると、元の面とずれる。
    transform = bpy.context.scene.get("flame_transform")
    if transform is None:
        raise ValueError("transfer.py で中立形状の変換を記録してください")
    v = v * transform[0] + np.array(transform[1:])
    surface = f[f.max(1) < 3931]
    tri = v[surface]
    weighted = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    normals = np.zeros_like(v)
    for col in surface.T:
        np.add.at(normals, col, weighted)
    normals = unit(normals)
    tree = BVHTree.FromPolygons(v, surface, all_triangles=True)
    size = UV_SIZE
    points, loops, bary, rows, cols = uv_samples(mesh, coordinates(mesh))
    ids, weights = correspondence(tree, v, surface, points)
    high = unit(np.sum(normals[ids] * weights[:, :, None], axis=1))
    on_surface = np.sum(v[ids] * weights[:, :, None], axis=1)
    distance = np.linalg.norm(on_surface - points, axis=1)
    mesh.calc_tangents()

    def vectors(attr):
        values = np.empty((len(mesh.loops), 3), "f")
        mesh.loops.foreach_get(attr, values.ravel())
        return unit(np.sum(values[loops] * bary[:, :, None], axis=1))

    n = vectors("normal")
    t = vectors("tangent")
    b = vectors("bitangent")
    high = high[:, [0, 2, 1]] * [1, -1, 1]
    mapped = np.stack([np.sum(high * axis, axis=1) for axis in (t, b, n)], axis=1)
    # 目・唇や、元の面に対応しない口腔には貼らない。角度差の大きい所で弱める。
    x, y, z = points.T
    alpha = ramp((0.008 - distance) / 0.006) * ramp((mapped[:, 2] - 0.55) / 0.35)
    alpha *= (
        ramp((z - 0.072) / 0.044) * ramp((y - 1.463) / 0.027) * ramp((1.656 - y) / 0.03)
    )
    alpha *= 1 - np.exp(-(((abs(x) - 0.032) / 0.022) ** 4) - ((y - 1.586) / 0.014) ** 2)
    alpha *= 1 - np.exp(-((x / 0.028) ** 4) - ((y - 1.516) / 0.011) ** 2)
    lut = np.zeros((size, size, 3), "f")
    lut[rows, cols, :2] = mapped[:, :2] * alpha[:, None] * 0.58
    # くぼみでだけ弱くする鏡面反射用のマスク。3週目の描画に渡す。
    lut[rows, cols, 2] = (
        np.clip(
            np.sum((on_surface - points) * n[:, [0, 2, 1]] * [1, 1, -1], axis=1) * 380,
            0,
            1,
        )
        * alpha
    )
    for axis in (0, 1, 0, 1):
        lut = (2 * lut + np.roll(lut, 1, axis) + np.roll(lut, -1, axis)) * 0.25
    print("FLAME normal samples", len(points), "mean influence", alpha.mean())
    return lut


def skin(folder):
    mesh = bpy.data.objects["Skin"].data
    lut = face_normals(mesh, folder)
    # R11 の Pores は写真の輝度を使わず、手続き的な毛穴と産毛だけから作ったもの。
    pores = 2 * pixels(bpy.data.images["Pores"])[:, :, :3] - 1
    micro = pores[1610:1866, 884:1140].copy()
    h, w = pores.shape[:2]
    for top in range(0, h, 128):
        y, x = np.mgrid[top : min(top + 128, h), :w]
        layer = bilinear(
            lut, (x + 0.5) * len(lut) / w - 0.5, (y + 0.5) * len(lut) / h - 0.5
        )
        part = pores[top : top + 128]
        part[:, :, :2] += layer[:, :, :2] * part[:, :, 2:]
        part[:] = unit(part)
    normal = texture("FlameNormal", 0.5 + 0.5 * pores)
    mat = material("SkinGLTF", (1, 1, 1), 0.6, normal)
    tree = mat.node_tree
    for image, slot in [
        (bpy.data.images["Neutral"], "Base Color"),
        (bpy.data.images["SkinRoughness"], "Roughness"),
    ]:
        if slot == "Base Color":
            image.name = "Complexion"
            image.colorspace_settings.name = "Non-Color"
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        tree.links.new(
            node.outputs["Color"], tree.nodes["Principled BSDF"].inputs[slot]
        )
    old = bpy.data.materials["Skin"]
    old.name = "CyclesSkin"
    mat.name = "Skin"
    # 袖をまくった服では前腕も同じ肌を参照する。旧材質を残すと毛穴の画像も二重になる。
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            for slot in obj.material_slots:
                if slot.material == old:
                    slot.material = mat
    return 1 - lut[:, :, 2], 0.5 + 0.5 * micro


def eye():
    # R11 の開口、虹彩中心、独立した角膜は動かさない。眼球の色から虹彩の半径を測った
    # 共通の局所座標で、左右の虹彩に同じ放射状の繊維と外周の暗い輪を載せる。
    obj = bpy.data.objects["Eye"]
    mesh = obj.data
    v, u = np.mgrid[-1:1:512j, -1:1:512j]
    r = np.hypot(u, v)
    phi = np.arctan2(u, v)
    grain = np.sin(phi * 142 + np.sin(23 * phi) + r * 16) + 0.53 * np.sin(
        303 * phi + r * 31
    )
    tone = 1 + (0.22 * grain + 0.15) * ramp((r - 0.27) / 0.15) * ramp((0.79 - r) / 0.18)
    tone -= 0.19 * np.exp(-(((r - 0.72) / 0.05) ** 2))
    pigment = (1 - ramp((r - 0.62) / 0.13)) * ramp((r - 0.22) / 0.12)
    rgb = (
        np.array([0.84, 0.84, 0.84])
        + np.array([0.084, 0.033, -0.034]) * pigment[:, :, None]
    )
    iris = texture("Iris", np.clip(rgb * tone[:, :, None], 0.25, 1))
    # Eye は横87×縦27の格子で、u は目頭から目尻、v は下から上。
    uv = mesh.uv_layers.active.data
    eyes = coordinates(mesh).reshape(2, 87, 27, 3)
    offsets = eyes[:, :, :, :2] - eyes[:, 41:42, 14:15, :2]
    coords = 0.5 + offsets.reshape(-1, 2) / 0.016
    for loop in mesh.loops:
        uv[loop.index].uv = coords[loop.vertex_index]
    mat = obj.active_material
    tree = mat.node_tree
    image = tree.nodes.new("ShaderNodeTexImage")
    image.image = iris
    image.extension = "EXTEND"
    tree.links.new(
        image.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"]
    )
    # Cycles で角膜の反射用に下げた頂点色を戻す。glTF の色テクスチャは sRGB。
    for c in mesh.color_attributes["Color"].data:
        a, b, d, _ = c.color
        gain = 1.44 / (0.5 if a > 0.07 else 0.35)
        c.color = (a * gain, b * gain, d * gain, 1)
    glass = bpy.data.objects["Cornea"]
    glass.active_material.name = "CyclesCornea"
    mat = material("Cornea", (0.008, 0.009, 0.011), 0.082)
    mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.16
    mat.use_backface_culling = True
    glass.data.materials[0] = mat
