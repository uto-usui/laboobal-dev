"""Blender の作業フォルダに主人公だけを書き出す。"""

import sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from body import fit
from mesh import rig_object
from motion import pack
from hero.head import build

args = sys.argv[sys.argv.index("--") + 1 :]
folder, output = [Path(p).resolve() for p in args[:2]]
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
points, faces, weights, rig = fit(folder)
if "--reuse-head" in args:
    bpy.ops.wm.open_mainfile(filepath=str(output / "head.blend"))
    arm = bpy.data.objects["Passenger"]
else:
    arm = rig_object(rig)
    build(points, faces, weights, arm)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "head.blend"))
if "--head" not in args:
    from hero.jacket import dress

    dress(arm, Path(args[2]))
    bpy.context.scene.frame_set(1)
    bpy.ops.export_scene.gltf(
        filepath=str(output / "mesh.glb"),
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_skins=True,
        export_morph=True,
        export_vertex_color="ACTIVE",
        export_tangents=True,
        export_image_format="AUTO",
    )
    pack(folder, output / "hero.glb", rig, mesh=output / "mesh.glb")
