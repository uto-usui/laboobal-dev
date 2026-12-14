"""Blender の作業フォルダに設定画の人物を1人ずつ書き出す。"""

import sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from body import fit
from mesh import rig_object
from motion import pack
from hero.head import build, sample_sheet

args = sys.argv[sys.argv.index("--") + 1 :]
folder, output = [Path(p).resolve() for p in args[:2]]
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
points, faces, weights, rig = fit(folder)
sheet = Path(args[2]) if len(args) > 2 and not args[2].startswith("--") else None
number18 = "--sheet18" in args
name = "sheet18" if number18 else "hero"
head_file = output / ("sheet18.blend" if number18 else "head.blend")
if "--reuse-head" in args:
    bpy.ops.wm.open_mainfile(filepath=str(head_file))
    arm = bpy.data.objects["Passenger"]
else:
    arm = rig_object(rig)
    if number18:
        from sheet18.face import head

        head(points, faces, weights, arm, sheet)
    else:
        if "--face" not in args:
            raise ValueError(
                "主人公の顔には --face で設定画11の拡大版を指定してください"
            )
        build(
            points,
            faces,
            weights,
            arm,
            sample=sample_sheet(Path(args[args.index("--face") + 1])),
        )
    bpy.ops.wm.save_as_mainfile(filepath=str(head_file))
if "--head" not in args:
    if number18:
        from sheet18.shirt import dress

        dress(arm, points, faces, weights)
    else:
        from hero.jacket import dress

        dress(arm, sheet)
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
    pack(folder, output / f"{name}.glb", rig, mesh=output / "mesh.glb")
