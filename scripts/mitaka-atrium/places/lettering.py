"""通常の書体で立体の店名を作る。書体ファイルの場所は描画に使う環境から得る。"""

from functools import lru_cache
from pathlib import Path
from subprocess import check_output

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from workshop import m, unit


@lru_cache
def typeface(weight):
    base = Path(__file__).resolve().parent
    path = check_output(
        [
            "python3",
            "-c",
            f"from coatings import font; print(font(40,{weight!r}).path)",
        ],
        cwd=base,
        text=True,
    ).strip()
    return bpy.data.fonts.load(path)


def raised(
    f,
    mat,
    x,
    y,
    z,
    label,
    size,
    depth=0.035,
    weight=6,
    divisions=44,
    rim=0.0014,
    steps=4,
):
    data = bpy.data.curves.new("Lettering", "FONT")
    data.font = typeface(weight)
    data.body = label
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    data.size = size
    data.bevel_depth = rim
    data.bevel_resolution = steps
    data.extrude = depth / 2
    data.resolution_u = divisions
    obj = bpy.data.objects.new("Lettering", data)
    bpy.context.collection.objects.link(obj)
    dep = bpy.context.evaluated_depsgraph_get()
    shape = obj.evaluated_get(dep).to_mesh()
    shape.calc_loop_triangles()
    points = np.array([v.co for v in shape.vertices])
    center = (points.max(axis=0) + points.min(axis=0)) / 2
    points -= center
    tri = np.array([p.vertices for p in shape.loop_triangles])
    p = points[tri]
    # 細い縦の画でも UV が線にならないように面ごとに投影軸を選ぶ。
    a, b = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    norm = np.cross(a, b)
    assert (np.linalg.norm(norm, axis=1) > 1e-12).all(), label
    u = unit(a)
    v = np.cross(unit(norm), u)
    uv = (p - p[:, :1]) @ np.stack((v, u), axis=-1)
    uv *= 1.31
    n = np.broadcast_to(unit(norm)[:, None], p.shape)
    # 細い筆の先を単精度の頂点でも残すため原点で作り、最後に壁へ据える。
    part = f"Sign{len(m.instances)}"
    # フォントの輪郭を128分割、丸い縁を2倍に刻んだ場合の最近面までの距離を調べる。
    reference = BVHTree.FromPolygons(points.tolist(), tri.tolist(), all_triangles=True)
    data.resolution_u = 128
    data.bevel_resolution *= 2
    dep.update()
    refined = obj.evaluated_get(dep).to_mesh()
    offset = Vector(center)
    error = max(reference.find_nearest(v.co - offset)[3] for v in refined.vertices)
    m.curve_extent(p, error * 1.25 + 0.000002, part)
    m.add(mat, p, n, np.arange(p.size // 3).reshape(-1, 3), uv, group=part)
    f.place(part, x, y, z + depth / 2)
    print(
        "Name", label, len(tri), np.ptp(points, axis=0), "deviation", error, flush=True
    )
    bpy.data.objects.remove(obj, do_unlink=True)
