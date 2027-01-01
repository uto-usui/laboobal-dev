"""ホーム、階段、橋の形を使い、空間と床で、白い拡散面に届く光を測る。"""

import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from layout import floor_y, grid, height, origins, root, step, width

start = time.perf_counter()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.world = bpy.data.worlds.new("Sky")
background = scene.world.node_tree.nodes["Background"].inputs[0]
background.default_value = (0, 0, 0, 1)


def material(name, color):
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    shader = tree.nodes.new(
        "ShaderNodeBsdfDiffuse" if color[3] == 1 else "ShaderNodeBsdfTransparent"
    )
    shader.inputs[0].default_value = color if color[3] == 1 else (.91, .93, .94, 1)
    tree.links.new(shader.outputs[0], tree.nodes["Material Output"].inputs[0])
    return mat


def geometry(name, xyz, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(xyz))
    mesh.vertices.foreach_set("co", xyz.astype("f").ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype("i").ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(len(faces), dtype="i") * faces.shape[1])
    mesh.update()
    mesh.materials.append(mat)
    return mesh


def link(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


def station():
    data = json.loads((root / "scene.json").read_text())
    meshes = []
    lamps = []
    for i, part in enumerate(data["parts"]):
        name = part["material"]
        mat = material(name, part["color"])
        xyz = np.fromfile(root / f"{i}.xyz", "f").reshape(-1, 3)
        faces = np.fromfile(root / f"{i}.tri", "i").reshape(-1, 3)
        meshes.append(geometry(name, xyz, faces, mat))
    for obj in data["objects"]:
        mesh = meshes[obj["mesh"]]
        if obj["name"] in ("LampTube-Lamp", "PlatformTube-Lamp"):
            tree = mesh.materials[0].node_tree
            lamp = tree.nodes.new("ShaderNodeEmission")
            lamp.inputs[0].default_value = (1, .96, .87, 1)
            lamp.inputs[1].default_value = 0
            lamps.append(lamp)
            tree.links.new(lamp.outputs[0], tree.nodes["Material Output"].inputs[0])
        if "translation" not in obj:
            link(obj["name"], mesh)
            continue
        for pos, rot, scale in zip(
            np.reshape(obj["translation"], (-1, 3)),
            np.reshape(obj["rotation"], (-1, 4)),
            np.reshape(obj["scale"], (-1, 3)),
            strict=True,
        ):
            item = link(obj["name"], mesh)
            item.location = pos
            item.rotation_mode = "QUATERNION"
            item.rotation_quaternion = (rot[3], *rot[:3])
            item.scale = scale
    assert len(lamps) == 2
    return lamps


def probes():
    normals = np.repeat(np.eye(3), 2, axis=0)
    normals[1::2] *= -1
    points = np.repeat(grid, 6, axis=0)
    directions = np.tile(normals, (len(grid), 1))
    row, col = np.indices((height, width))
    floor = np.stack([
        np.stack(
            (origin[0] + (col + .5) * step, np.full(col.shape, floor_y), origin[2] + (row + .5) * step),
            -1,
        )
        for origin in origins
    ]).reshape(-1, 3)
    return (
        np.vstack((points, floor)),
        np.vstack((directions, np.tile([0, 1, 0], (len(floor), 1)))),
        len(points),
    )


def receiver(points, directions):
    rows = len(points) // width
    assert rows * width == len(points)
    u = np.roll(directions, 1, axis=1)
    v = np.cross(directions, u)
    # 各画素の中央に小面を置き、周囲の光を遮らないようにする。
    offsets = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
    xyz = points[:, None] + .001 * (offsets @ np.stack((u, v), 1))
    mat = material("Probe", (1, 1, 1, 1))
    mesh = geometry("Probe", xyz.reshape(-1, 3), np.arange(len(points) * 4).reshape(-1, 4), mat)
    uv = mesh.uv_layers.new()
    centers = np.indices((rows, width))[::-1].reshape(2, -1).T + .5
    coords = (centers[:, None] + .49 * offsets) / [width, rows]
    uv.data.foreach_set("uv", coords.astype("f").ravel())
    obj = link("Probes", mesh)
    obj.visible_shadow = obj.visible_diffuse = obj.visible_camera = False
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    image = bpy.data.images.new("Light", width, rows, float_buffer=True)
    target = mat.node_tree.nodes.new("ShaderNodeTexImage")
    target.image = image
    mat.node_tree.nodes.active = target
    return image


def daylight():
    # render.ts の空を全天画像にする。太陽の円は直射と重なるため含めない。
    w, h = 1024, 512
    v, u = np.indices((h, w))
    lon = np.pi * (1 - 2 * (u + .5) / w)
    lat = np.pi * ((v + .5) / h - .5)
    x, y, z = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)
    west = np.maximum(0, -x) ** 2
    horizon = np.array([.63, .59, .59]) + west[..., None] * [.85, -.03, -.367]
    t = np.clip(y / .56, 0, 1)
    blend = (t * t * (3 - 2 * t))[..., None]
    rgb = horizon * (1 - blend) + blend * [.10, .223, .411]
    sun_dir = np.array([-1, .17, .14])
    d = np.linalg.norm(np.stack((x, y, z), -1) - sun_dir / np.linalg.norm(sun_dir), axis=2)
    rgb += (.048 / np.maximum(.02, d))[..., None] * [1, .49, .12]
    ridge = np.array([.265, .292, .36]) + west[..., None] * [.238, .005, -.137]
    rgb[y < .04] = ridge[y < .04]
    sky = bpy.data.images.new("Sky", w, h, float_buffer=True)
    pixels = np.ones((h, w, 4), "f")
    pixels[:, :, :3] = rgb
    sky.pixels.foreach_set(pixels.ravel())
    tree = scene.world.node_tree
    texture = tree.nodes.new("ShaderNodeTexEnvironment")
    texture.image = sky
    tree.links.new(texture.outputs[0], background)


def measure(name, passes):
    before = time.perf_counter()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0)
    rgba = np.empty(image.size[0] * image.size[1] * 4, "f")
    image.pixels.foreach_get(rgba)
    rgb = rgba.reshape(-1, 4)[:, :3].copy()
    print(name, time.perf_counter() - before, rgb.mean(0), rgb.max(), flush=True)
    assert np.isfinite(rgb).all() and rgb.max() > 0
    np.save(root / name, rgb)
    if name != "sun":
        # 駅の北を画像の上にそろえる。
        floor = rgb[split:].reshape(-1, width, 3)[::-1]
        preview = bpy.data.images.new(name, width, len(floor), float_buffer=True)
        pixels = np.ones((len(floor), width, 4), "f")
        pixels[:, :, :3] = floor
        preview.pixels.foreach_set(pixels.ravel())
        preview.file_format = "PNG"
        preview.filepath_raw = str((root / f"{name}.png").resolve())
        preview.save()
    return rgb


lamps = station()
sun = link("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.rotation_euler = Vector((-1, .17, .14)).to_track_quat("Z", "Y").to_euler()
sun.data.color = (1, .628, .31)
sun.data.energy = 24.5
points, directions, split = probes()
image = receiver(points, directions)
print("setup", time.perf_counter() - start, split // 6, len(points) - split, flush=True)
direct = measure("direct", {"DIRECT"})
bounce = measure("bounce", {"INDIRECT"})
combined = measure("sun", {"DIRECT", "INDIRECT"})
residual = np.abs(combined - direct - bounce).max()
print("sun residual", residual, flush=True)
assert residual < 1e-5
# 太陽と反対側の面に空や蛍光灯の光が混ざっていないか確かめる。
assert not direct[:split].reshape(-1, 6, 3)[:, [0, 3, 5]].any()
sun.data.energy = 0
for lamp in lamps:
    lamp.inputs[1].default_value = 12
measure("lamps", {"DIRECT", "INDIRECT"})
for lamp in lamps:
    lamp.inputs[1].default_value = 0
daylight()
measure("sky", {"DIRECT", "INDIRECT"})

print("total", time.perf_counter() - start)
