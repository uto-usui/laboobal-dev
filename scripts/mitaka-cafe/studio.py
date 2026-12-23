"""カフェの掲示用に、グラスと白いカップを実際の立体から切り抜く。"""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

base = Path(__file__).resolve().parent
sys.path[:0] = [str(base), str(base.parent / "mitaka-atrium" / "places")]
import drinks
from display import rotate
from workshop import m

root = Path(".work/cafe")
colours = {
    "BeverageGlass": ("f6e5e4", 0.095),
    "Whip": ("ecd2b2", 0.47),
    "Cacao": ("a56040", 0.32),
    "Ganache": ("35130d", 0.163),
    "Caramel": ("bb652b", 0.27),
    "DarkChoc": ("4c2415", 0.38),
    "Head": ("efcc9b", 0.67),
    "China": ("f9eee3", 0.226),
    "Latte": ("ba662f", 0.56),
}


def studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    drinks.make()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 1
    scene.cycles.samples = 40
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = 459
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.render.resolution_x = 1152
    scene.render.resolution_y = 1792
    scene.render.resolution_percentage = 100
    scene.render.dither_intensity = 0
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.41
    scene.world = bpy.data.worlds.new("Cocoa")
    scene.world.color = (0.42, 0.375, 0.321)
    cam = bpy.data.objects.new("Studio", bpy.data.cameras.new("Studio"))
    scene.collection.objects.link(cam)
    cam.data.lens = 57
    cam.location = (0.084, -0.61, 0.333)
    cam.rotation_euler = (
        (Vector((0, 0.045, 0.106)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    )
    scene.camera = cam
    for (group, key), parts in m.arrays.items():
        p, n, f, uv, c = m.combine(parts)
        if group == "Cappuccino":
            q = rotate(0.152)
            p = p @ q.T + [-0.079, 0.038, -0.192]
            n = n @ q.T
        else:
            p = p + [0.023, 0, 0.078]
        obj = m.blender_mesh(group + key, key, p, n, f, uv, c)
        mat = obj.data.materials[0]
        raw, rough = colours[key]
        col = tuple((v / 255) ** 2.2 for v in bytes.fromhex(raw))
        bs = mat.node_tree.nodes.get("Principled BSDF")
        bs.inputs["Base Color"].default_value = (*col, 1)
        bs.inputs["Roughness"].default_value = rough
        if key == "BeverageGlass":
            bs.inputs["IOR"].default_value = 1.456
            bs.inputs["Transmission Weight"].default_value = 0.964
        if key == "Whip":
            bs.inputs["Subsurface Weight"].default_value = 0.091
    for pos, power, colour, size in [
        ((0.22, -0.25, 0.406), 4.73, (1, 0.857, 0.763), 0.257),
        ((-0.156, 0.23, 0.41), 5.6, (0.883, 0.923, 1), 0.161),
        ((-0.252, -0.237, 0.168), 2.11, (1, 0.822, 0.643), 0.26),
    ]:
        light = bpy.data.lights.new("Soft box", "AREA")
        light.energy = power
        light.color = colour
        light.shape = "DISK"
        light.size = size
        body = bpy.data.objects.new("Light", light)
        scene.collection.objects.link(body)
        body.location = pos
        body.rotation_euler = (
            (Vector((0, 0, 0.099)) - body.location).to_track_quat("-Z", "Y").to_euler()
        )
    scene.render.filepath = str((root / "drinks.png").resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    studio()
