"""駅の各区画に共通する断面、組み立て、遮蔽の焼き込みと書き出し。"""

import json
import subprocess
import sys
from math import cos, pi
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import profiles as m
from assembly import bolt, fasteners, sheet
from bounce import bake
from profiles import X, Y, Z, member, panel, pipe, place, unit

__all__ = [
    "X",
    "Y",
    "Z",
    "bolt",
    "button",
    "cone",
    "finish",
    "m",
    "member",
    "pane",
    "panel",
    "pipe",
    "place",
    "sheet",
    "trim",
    "unit",
]


def report(*args):
    print(*args, flush=True)


def finish(site, build, shaded=()):
    base = Path(".work") / site
    (base / "raw").mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    draft = "--draft" in sys.argv
    fasteners()
    build()
    items = {
        key: m.combine(parts)
        for key, parts in m.arrays.items()
        if key[0] not in ("Stud", "Bolt", "Screw") or key[0] in m.instances
    }
    m.arrays.clear()
    used = sorted({mat for _, mat in items})
    (base / "used.json").write_text(json.dumps(used))
    source = Path("scripts") / f"mitaka-{site}"
    if (
        not draft
        or not (base / "materials.json").exists()
        or sorted(json.loads((base / "materials.json").read_text())) != used
        or max(
            p.stat().st_mtime
            # 区画ごとに分けた掲示の版と、共用の飲料などの変更も試作に反映する。
            for p in (*source.glob("*.py"), *Path(__file__).parent.glob("*.py"))
        )
        > (base / "materials.json").stat().st_mtime
    ):
        subprocess.run(["python3", source / "surfaces.py"], check=True)
    spec = json.loads((base / "materials.json").read_text())
    if not draft:
        bake(items, m.instances, report)
        if shaded:
            from occlusion import interior

            interior(items, m.instances, shaded)
    for (name, mat), (p, n, indices, uv, c) in items.items():
        assert np.isfinite(p).all() and np.isfinite(uv).all()
        assert (np.linalg.norm(n, axis=1) > 0.99).all(), (name, mat)
        obj = m.blender_mesh(
            name + "-" + mat, mat, p, n, indices, uv * spec[mat]["repeat"], c
        )
        obj["assembly"] = name
    checks = {k: [len(v), min(v), max(v)] for k, v in m.measurements.items()}
    for label, data in [
        ("curves", m.curves),
        ("fabrication", checks),
        ("instances", m.instances),
    ]:
        (base / (label + ".json")).write_text(json.dumps(data))
    if "--blend" in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str((base / "work.blend").resolve()))
    bpy.ops.export_scene.gltf(
        filepath=str((base / "raw" / f"{site}.glb").resolve()),
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_vertex_color="ACTIVE",
        export_extras=True,
        export_animations=False,
    )
    subprocess.run(["node", "scripts/mitaka-atrium/pack.mjs", site], check=True)


def button(material, origin, direction, radius, depth, sides=None, group=None):
    axis = unit(direction)
    pipe(
        material,
        origin,
        origin + depth * axis,
        radius,
        sides or max(16, int(pi / (max(0.00001, 0.00016 / radius)) ** 0.5) + 1),
        min(depth * 0.37, 0.002),
        group=group,
    )


def trim(material, p, w, h, thickness, border, u=Z, v=Y):
    # 額縁の四隅は縦枠を通し、水平材の切り口を隠す。
    p = np.asarray(p)
    for side in [-1, 1]:
        a = p + (w - border) * 0.5 * side * u
        member(
            material,
            a - h * 0.5 * v,
            a + h * 0.5 * v,
            border,
            thickness,
            u,
            radius=min(0.003, 0.42 * border),
        )
        b = p + (h - border) * 0.5 * side * v
        member(
            material,
            b - (w / 2 - border + 0.001) * u,
            b + (w / 2 - border + 0.001) * u,
            border,
            thickness,
            v,
            radius=min(0.003, 0.42 * border),
        )


def pane(
    art,
    center,
    w,
    h,
    look,
    frame="Aluminium",
    depth=0.038,
    border=0.016,
    thick=0.006,
    glazing=False,
):
    n = unit(look)
    across = np.cross(Y, n)
    center = np.array(center, dtype=float)
    member(
        frame, center - n * depth, center, w + border * 2, h + border * 2, across, 0.004
    )
    trim(
        frame, center + n * 0.002, w + border * 2, h + border * 2, 0.017, border, across
    )
    sheet(art, center + n * (thick / 2 - 0.001), across * w, -h * Y, thick=thick)
    if glazing:
        member("Glazing", center + n * 0.005, center + n * 0.010, w, h, across, 0.003)


def cone(mat, start, end, r1, r2, count=48, r=0.0014):
    # 前後の端面は接線が水平に戻るように丸める。
    start, end = np.asarray(start), np.asarray(end)
    t = unit(end - start)
    length = np.linalg.norm(end - start)
    u, v = m.frame(t)[:, 1:].T
    angle = np.linspace(0, 2 * pi, count + 1)
    radial = np.cos(angle[:, None]) * u + np.sin(angle[:, None]) * v
    a = np.linspace(0, pi / 2, 5)
    s = np.r_[r * (1 - np.cos(a)), length - r * (1 - np.cos(a[::-1]))]
    radii = np.r_[r1 - r + r * np.sin(a), r2 - r + r * np.sin(a[::-1])]
    pts = start + t * s[:, None, None] + radii[:, None, None] * radial
    n = unit(np.cross(np.gradient(pts, axis=1), np.gradient(pts, axis=0)))
    n[0] = -t
    n[-1] = t
    uv = np.stack(np.meshgrid(max(r1, r2) * angle, m.lengths(pts[:, 0, :])), axis=-1)
    m.add(mat, pts, n, m.grid(len(s), len(angle)), uv)
    m.disc(mat, pts[0], -t)
    m.disc(mat, pts[-1], t)
    m.curve_extent(pts, max(r1, r2) * (1 - cos(pi / count)) + r * (1 - cos(pi / 16)))
