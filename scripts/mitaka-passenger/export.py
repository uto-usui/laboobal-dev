"""blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export.py -- INPUT"""

import sys
from pathlib import Path

import bpy

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from body import fit
from mesh import rig_object
from motion import pack
from parts.face import fit_head
from portrait import locks
from tailor import shirt, trousers

folder = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
target = folder / "passenger.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
points, faces, weights, rig = fit(folder)
arm = rig_object(rig)
hull = fit_head(points, faces, weights, arm)
locks(hull, arm)
shirt(points, faces, arm, hull)
trousers(arm)
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "passenger.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(folder / "mesh.glb"),
    export_format="GLB",
    export_yup=True,
    export_animations=False,
    export_skins=True,
    export_morph=True,
    export_vertex_color="ACTIVE",
    export_tangents=True,
    export_image_format="AUTO",
)


pack(folder, target, rig)
