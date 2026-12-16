"""線の髪を評価して主人公の単体モデルを作る。入力シーンは保存し直さない。"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from body import fit
from mesh import texture
from motion import pack
from study import cards, surfaces
from study.settings import person

args = sys.argv[sys.argv.index("--") + 1 :]
folder, flame, out = (Path(path).resolve() for path in args[:3])
out.mkdir(parents=True, exist_ok=True)
if bpy.context.scene.get("sheet") != person["number"]:
    raise ValueError(
        "設定とシーンの人物が一致しません。build.py から作り直してください"
    )
arm = bpy.data.objects["Passenger"]
flow, ids = cards.bake(arm)
cavity, micro = surfaces.skin(flame)
surfaces.eye()
if "--finish" in args:
    from study.finish import finish

    finish()


def store(name, values):
    image = texture(name, values)
    image.alpha_mode = "CHANNEL_PACKED"
    image.filepath_raw = str(out / (name + ".png"))
    image.file_format = "PNG"
    image.save()


store("BundleFlow", flow)
store("Strands-ID", ids)
store("Cavity", np.repeat(cavity[:, :, None], 3, axis=2))
store("Micro", micro)
bpy.ops.wm.save_as_mainfile(filepath=str(out / "cards.blend"))
# シーンにあるカメラと照明を含めず、元の骨・表情キー・ウェイトを書き出す。
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
for obj in arm.children:
    if obj.type == "MESH":
        obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(out / "mesh.glb"),
    export_format="GLB",
    export_yup=True,
    export_animations=False,
    export_skins=True,
    export_morph=True,
    use_selection=True,
    export_vertex_color="ACTIVE",
    export_tangents=True,
    export_image_format="AUTO",
    export_attributes=True,
)
pack(folder, out / (person["asset"] + ".glb"), fit(folder)[3], mesh=out / "mesh.glb")
