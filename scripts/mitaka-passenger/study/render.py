"""髪と肌を同じ照明で確認するための Cycles 撮影。"""

import argparse
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def light(name, pos, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (
        (Vector((0, 0, 1.47)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    )


def setup(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    if "METAL" in [x[0] for x in prefs.get_device_types(bpy.context)]:
        prefs.compute_device_type = "METAL"
        prefs.refresh_devices()
        if any(d.type == "METAL" for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == "METAL"
            scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles_curves.shape = "THICK"
    scene.cycles_curves.subdivisions = 2
    scene.cycles.max_bounces = 7
    scene.cycles.transparent_max_bounces = 6
    scene.cycles.use_adaptive_sampling = False
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = bpy.data.worlds.new("Soft grey")
    world.use_nodes = True
    nodes = world.node_tree.nodes
    lightpath = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMixRGB")
    mix.inputs[1].default_value = (0.132, 0.136, 0.15, 1)
    mix.inputs[2].default_value = (0.48, 0.47, 0.46, 1)
    world.node_tree.links.new(lightpath.outputs["Is Camera Ray"], mix.inputs[0])
    world.node_tree.links.new(mix.outputs[0], nodes["Background"].inputs["Color"])
    scene.world = world
    light("Softbox", (1.05, -1.35, 2.42), 38, 1.12, (1, 0.957, 0.91))
    light("Bounce", (-1.22, -1.05, 1.76), 13, 1.25, (0.91, 0.95, 1))
    light("Top", (-0.34, 0.66, 2.81), 11, 1.12, (1, 0.97, 0.945))
    light("Eye light", (0.24, -1.24, 1.98), 1.55, 0.11, (1, 1, 1))
    skin = bpy.data.materials["Skin"].node_tree
    bs = skin.nodes["Principled BSDF"]
    bs.subsurface_method = "RANDOM_WALK"
    bs.inputs["Subsurface Weight"].default_value = 0.40
    bs.inputs["Subsurface Radius"].default_value = (1, 0.47, 0.28)
    bs.inputs["Subsurface Scale"].default_value = 0.00185
    bs.inputs["Specular IOR Level"].default_value = 0.33
    base = bs.inputs["Base Color"]
    img = base.links[0].from_node
    # 書き出し用の色は sRGB の数値で保持されている。頂点色の遮蔽は線形空間で掛ける。
    img.image.colorspace_settings.name = "sRGB"
    tint = skin.nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "Color"
    multiply = skin.nodes.new("ShaderNodeMixRGB")
    multiply.blend_type = "MULTIPLY"
    multiply.inputs[0].default_value = 1
    skin.links.new(img.outputs[0], multiply.inputs[1])
    skin.links.new(tint.outputs[0], multiply.inputs[2])
    skin.links.new(multiply.outputs[0], base)
    glass = bpy.data.materials["Cornea"].node_tree
    coat = glass.nodes["Principled BSDF"]
    coat.inputs["Base Color"].default_value = (0.995, 0.998, 1, 1)
    coat.inputs["Transmission Weight"].default_value = 1
    coat.inputs["IOR"].default_value = 1.376
    # 虹彩と白目は既存の頂点色を使い、ハイライトが角膜と二重にならないようにする。
    eye = bpy.data.objects["Eye"]
    eye.active_material.node_tree.nodes["Principled BSDF"].inputs[
        "Specular IOR Level"
    ].default_value = 0.035
    for c in eye.data.color_attributes["Color"].data:
        r, g, b, a = c.color
        w = 0.5 if r > 0.14 else 0.35
        c.color = (r * w, g * w, b * w, a)
    coat.inputs["Alpha"].default_value = 0.7
    coat.inputs["Roughness"].default_value = 0.042
    bpy.data.objects["Cornea"].visible_shadow = False
    bpy.data.objects["Tear"].active_material.node_tree.nodes["Principled BSDF"].inputs[
        "Roughness"
    ].default_value = 0.26
    camera = bpy.data.objects.new("Portrait", bpy.data.cameras.new("Portrait"))
    bpy.context.collection.objects.link(camera)
    camera.data.type = "ORTHO"
    camera.data.clip_start = 0.03
    scene.camera = camera
    return camera


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument(
        "--angles", nargs="+", default=["front", "angle", "side", "back"]
    )
    parser.add_argument("--skin", type=Path)
    parser.add_argument("--frame", nargs=2, type=float, default=(1.58, 0.335))
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--save", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    args.output.mkdir(exist_ok=True, parents=True)
    scene = bpy.context.scene
    if args.skin:
        # 同一の形、光、カメラで肌の画像だけを比較する。
        names = ["Complexion", "Pores", "SkinRoughness"]
        with bpy.data.libraries.load(str(args.skin), link=False) as (_, dest):
            dest.images = names.copy()
        images = dict(zip(names, dest.images, strict=True))
        for node in bpy.data.materials["Skin"].node_tree.nodes:
            if node.type == "TEX_IMAGE":
                node.image = images[node.image.name]
    pose = scene.get("sheet_pose", [-0.61, 0.315, 0.447])
    cam = setup(scene)
    scene.cycles.samples = args.samples
    scene.render.resolution_x = scene.render.resolution_y = args.size
    scene.render.use_persistent_data = True
    bpy.context.view_layer.update()
    lights = [(o, o.matrix_world.copy()) for o in scene.objects if o.type == "LIGHT"]
    for label in args.angles:
        yaw = {
            "front": 0,
            "angle": pose[0],
            "side": pi / 2,
            "back": pi,
            "eye": 0,
            "cheek": 0.55,
        }[label]
        # 設定画の2枚目は肩が左へ向き、顔はカメラに少しずれて戻る。
        bones = bpy.data.objects["Passenger"].pose.bones
        for key, turn in [("neck_01", pose[1]), ("head", pose[2])]:
            bone = bones[key]
            bone.rotation_mode = "QUATERNION"
            axes = bone.bone.matrix_local.to_3x3()
            bone.rotation_quaternion = (
                axes.inverted()
                @ Matrix.Rotation(turn if label == "angle" else 0, 3, "Z")
                @ axes
            ).to_quaternion()
        bpy.context.view_layer.update()
        delta = bones["head"].matrix @ bones["head"].bone.matrix_local.inverted()
        for obj in scene.objects:
            if obj.type == "CURVES":
                obj.matrix_world = delta
        for lamp, base in lights:
            lamp.matrix_world = Matrix.Rotation(-yaw, 4, "Z") @ base
        center = Vector((0, -0.044, args.frame[0]))
        cam.data.ortho_scale = args.frame[1]
        if label == "eye":
            center = Vector((0, -0.127, 1.585))
            cam.data.ortho_scale = 0.15
        if label == "cheek":
            center = Vector((-0.028, -0.116, 1.545))
            cam.data.ortho_scale = 0.135
        center = delta @ center
        if args.full:
            center = Vector((0, -0.012, 0.872))
            cam.data.ortho_scale = 1.926
            scene.render.resolution_x = round(args.size * 0.375)
            for sign, side in [(1, "l"), (-1, "r")]:
                bones["foot_" + side].rotation_mode = "XYZ"
                bones["foot_" + side].rotation_euler.y = sign * 0.18
                if "heel_pitch" in scene:
                    bones["foot_" + side].rotation_euler.x = scene["heel_pitch"]
                bones["thigh_" + side].rotation_mode = "XYZ"
                bones["thigh_" + side].rotation_euler.z = sign * 0.033
        cam.location = center + Vector((-sin(yaw), -cos(yaw), 0)) * 2
        cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(args.output / (label + ".png"))
        if args.save:
            bpy.ops.wm.save_as_mainfile(filepath=str(args.output / "portrait.blend"))
            args.save = False
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
