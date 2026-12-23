"""blender --background --factory-startup --python-exit-code 1 --python scripts/mitaka-atrium/generate.py"""

import json
import subprocess
import sys
import time
from pathlib import Path

import bpy
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import assembly
import escalator
import gallery
import lantern
import profiles
import truss
import vines

out = Path(".work/atrium")
out.mkdir(exist_ok=True, parents=True)
draft = "--draft" in sys.argv
start = time.monotonic()


def report(*args):
    print(f"{time.monotonic() - start:.2f}s", *args, flush=True)


def build():
    assembly.fasteners()
    lantern.ring_set()
    lantern.column()
    truss.gate()
    truss.cross_truss()
    truss.longitudinal()
    truss.roof()
    truss.flag()
    gallery.balcony()
    gallery.directory()
    gallery.stair_edge()
    escalator.build()
    vines.grow()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if not draft or not (out / "materials.json").exists():
        subprocess.run(["python3", here / "textures.py"], check=True)
    surfaces = json.loads((out / "materials.json").read_text())
    build()
    meshes = {key: profiles.combine(parts) for key, parts in profiles.arrays.items()}
    profiles.arrays.clear()
    report("Geometry", len(meshes))
    if not draft:
        from bounce import bake

        bake(meshes, profiles.instances, report)
    else:
        report("Draft without baked occlusion")
    for (group, material), (p, n, f, uv, c) in meshes.items():
        assert np.isfinite(p).all() and np.isfinite(uv).all()
        assert np.isfinite(n).all() and np.all(np.linalg.norm(n, axis=1) > 0.99), (
            group,
            material,
        )
        obj = profiles.blender_mesh(
            group + "-" + material,
            material,
            p,
            n,
            f,
            uv * surfaces[material]["repeat"],
            c,
        )
        obj["assembly"] = group
    measurements = {
        k: [len(v), min(v), max(v)] for k, v in profiles.measurements.items()
    }
    (out / "fabrication.json").write_text(json.dumps(measurements, indent=2))
    (out / "curves.json").write_text(json.dumps(profiles.curves))
    (out / "instances.json").write_text(json.dumps(profiles.instances))
    report("Exporting", sum(len(v[2]) for v in meshes.values()), "triangles")
    if "--blend" in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str((out / "work.blend").resolve()))
    bpy.ops.export_scene.gltf(
        filepath=str((out / "raw" / "atrium.glb").resolve()),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_extras=True,
        export_animations=False,
    )
    report("Packing")
    subprocess.run(["node", here / "pack.mjs"], check=True)
    report("Done")


if __name__ == "__main__":
    (out / "raw").mkdir(exist_ok=True)
    main()
