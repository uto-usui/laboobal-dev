"""platform.glb と箱の床に対して、白い拡散面に届く光を測る。"""

import json
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

root = Path(".work/light")
start = time.perf_counter()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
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
    lamp = None
    for i, part in enumerate(data["parts"]):
        name = part["material"]
        mat = material(name, part["color"])
        xyz = np.fromfile(root / f"{i}.xyz", "f").reshape(-1, 3)
        faces = np.fromfile(root / f"{i}.tri", "i").reshape(-1, 3)
        meshes.append(geometry(name, xyz, faces, mat))
    for obj in data["objects"]:
        mesh = meshes[obj["mesh"]]
        if obj["name"] == "LampTube-Lamp":
            tree = mesh.materials[0].node_tree
            lamp = tree.nodes.new("ShaderNodeEmission")
            lamp.inputs[0].default_value = (1, .96, .87, 1)
            lamp.inputs[1].default_value = 0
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
    for box in data["boxes"]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=box["center"])
        cube = bpy.context.object
        cube.scale = box["size"]
        cube.data.materials.append(material("Floor", [*box["color"], 1]))
    assert lamp is not None
    return lamp


def probes():
    z, y, x = np.indices((24, 10, 176))
    grid = np.stack((x * .5 - 115.75, y * .4 + .2, z * .5 - 5.75), -1).reshape(-1, 3)
    normals = np.repeat(np.eye(3), 2, axis=0)
    normals[1::2] *= -1
    points = np.repeat(grid, 6, axis=0)
    directions = np.tile(normals, (len(grid), 1))
    row, col = np.indices((240, 1760))
    floor = np.stack((col * .05 - 115.975, col * 0 + .035, row * .05 - 5.975), -1)
    return (
        np.vstack((points, floor.reshape(-1, 3))),
        np.vstack((directions, np.tile([0, 1, 0], (row.size, 1)))),
        len(points),
    )


def receiver(points, directions):
    width = 1760
    height = len(points) // width
    assert height * width == len(points)
    u = np.roll(directions, 1, axis=1)
    v = np.cross(directions, u)
    # 各画素の中央に小面を置き、周囲の光を遮らないようにする。
    offsets = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
    xyz = points[:, None] + .001 * (offsets @ np.stack((u, v), 1))
    mat = material("Probe", (1, 1, 1, 1))
    mesh = geometry("Probe", xyz.reshape(-1, 3), np.arange(len(points) * 4).reshape(-1, 4), mat)
    uv = mesh.uv_layers.new()
    centers = np.indices((height, width))[::-1].reshape(2, -1).T + .5
    coords = (centers[:, None] + .49 * offsets) / [width, height]
    uv.data.foreach_set("uv", coords.astype("f").ravel())
    obj = link("Probes", mesh)
    obj.visible_shadow = obj.visible_diffuse = obj.visible_camera = False
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    image = bpy.data.images.new("Light", width, height, float_buffer=True)
    target = mat.node_tree.nodes.new("ShaderNodeTexImage")
    target.image = image
    mat.node_tree.nodes.active = target
    return image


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
        floor = rgb[split:].reshape(240, 1760, 3)[::-1]
        preview = bpy.data.images.new(name, 1760, 240, float_buffer=True)
        pixels = np.ones((240, 1760, 4), "f")
        pixels[:, :, :3] = floor
        preview.pixels.foreach_set(pixels.ravel())
        preview.file_format = "PNG"
        preview.filepath_raw = str((root / f"{name}.png").resolve())
        preview.save()
    return rgb


lamp = station()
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
lamp.inputs[1].default_value = 12
background.default_value = (.31, .38, .5, 1)
sky = measure("sky", {"DIRECT", "INDIRECT"})
(bounce + sky).astype("<f2").tofile(root / "light.bin")
print("total", time.perf_counter() - start)
