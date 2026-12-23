"""店と同じシューを柔らかい側光で撮影し、液晶とカードの原画を作る。"""

import sys
from math import cos, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

base = Path(__file__).resolve().parent
sys.path[:0] = [str(base), str(base.parent / "mitaka-atrium" / "places")]
from shell import flavours, source
from workshop import m


def finish(mat, key):
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")

    def image(label):
        slot = tree.nodes.new("ShaderNodeTexImage")
        slot.image = bpy.data.images.load(
            str((source / f"{key}-{label}.png").resolve())
        )
        if label != "color":
            slot.image.colorspace_settings.name = "Non-Color"
        return slot.outputs[0]

    tree.links.new(image("color"), bs.inputs["Base Color"])
    relief = tree.nodes.new("ShaderNodeNormalMap")
    relief.inputs["Strength"].default_value = 1.03
    tree.links.new(image("normal"), relief.inputs["Color"])
    tree.links.new(relief.outputs["Normal"], bs.inputs["Normal"])
    parts = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(image("orm"), parts.inputs[0])
    tree.links.new(parts.outputs[1], bs.inputs["Roughness"])


def filled_centre(key):
    # 断面を見せる見本だけ、皮を上下に割ってクリームの絞り跡を入れる。
    from workshop import unit

    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 360), np.linspace(-1.55, 1.55, 89))
    ridges = np.cos(12 * a + 2.84 * b) + 0.27 * np.cos(24 * a + 4.62 * b)
    r = (
        (0.053 + 0.0029 * ridges + 0.0017 * np.sin(3.71 * b))
        * (0.99 - 0.052 * np.sin(5 * b))
        * np.cos(b) ** 0.31
    )
    q = np.stack(
        [
            np.cos(a) * r,
            -0.0029 + 0.0188 * np.sin(b) + 0.0016 * np.cos(13 * a) * np.cos(b),
            -np.sin(a) * r,
        ],
        axis=2,
    )
    n = unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)))
    uv = np.stack([a / (2 * np.pi), 0.5 + b / np.pi], axis=2)
    cream = m.blender_mesh(
        "Syrup",
        "Piping" + key,
        q.reshape(-1, 3),
        n.reshape(-1, 3),
        m.grid(*a.shape),
        uv.reshape(-1, 2),
        np.ones((a.size, 3)),
    )
    mat = cream.data.materials[0]
    bs = mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = 0.32
    bs.inputs["Base Color"].default_value = (
        (0.98, 0.623, 0.171, 1) if key == "Custard" else (0.921, 0.813, 0.624, 1)
    )
    return cream


def still():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 1
    scene.cycles.samples = 22
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.seed = 9842
    scene.cycles.max_bounces = 3
    scene.render.dither_intensity = 0
    scene.render.resolution_x = scene.render.resolution_y = 1792
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Bounce")
    scene.world.color = (0.13, 0.126, 0.114)
    cam = bpy.data.objects.new("Studio", bpy.data.cameras.new("Studio"))
    scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 0.281
    cam.location = (0, -1, 0.311)
    cam.rotation_euler = (-cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    vertical = Vector((0, 0.311, 1)).normalized()
    for i, key in enumerate(flavours):
        p, n, tri, uv, tint = m.combine(m.arrays[("Bun" + key, key)])
        if i in [0, 3]:
            objs = [filled_centre(key)]
            upper = p[tri, 1].mean(axis=1) > 0
            for mask, delta in [(upper, 0.010), (~upper, -0.0084)]:
                shape = p.copy()
                shape[:, 1] += delta
                objs.append(
                    m.blender_mesh("Biscuit", key, shape, n, tri[mask], uv, tint)
                )
        else:
            objs = [m.blender_mesh(key, key, p, n, tri, uv, tint)]
        finish(objs[-1].data.materials[0], key)
        for obj in objs:
            obj.location = vertical * (0.069 - 0.1405 * (i // 2)) + Vector(
                (0.07025 * (2 * (i % 2) - 1), 0, 0)
            )
            obj.rotation_euler = (0.08 * sin(i), 0.074 * cos(i), i * 1.88)
    for i, (xyz, power, colour, size) in enumerate(
        [
            ((-0.27, -0.263, 0.287), 3.12, (1, 0.862, 0.736), 0.194),
            ((0.071, 0.227, 0.205), 3.4, (1, 0.89, 0.793), 0.126),
            ((0.271, -0.215, 0.077), 1.28, (0.738, 0.869, 1), 0.29),
        ]
    ):
        light = bpy.data.lights.new("Soft box", "AREA")
        light.energy = power
        light.color = colour
        light.shape = "DISK"
        light.size = size
        body = bpy.data.objects.new("Soft box", light)
        scene.collection.objects.link(body)
        body.location = xyz
        body.rotation_euler = (-body.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str((source / "catalogue.png").resolve())
    bpy.ops.render.render(write_still=True)
    # 皿の上に並べる前に、撮影だけに使った灯体やマップをシーンから外す。
    bpy.ops.wm.read_factory_settings(use_empty=True)


if __name__ == "__main__":
    from puffs import prototypes

    bpy.ops.wm.read_factory_settings(use_empty=True)
    prototypes()
    still()
