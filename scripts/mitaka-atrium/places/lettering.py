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
    tri = np.array([p.vertices for p in shape.loop_triangles], dtype=np.uint32)
    # 立体文字は表裏と側面を別々に作る。同じ位置をつないでから面を減らし、
    # 実際に残した輪郭を最後に高密度の書体と突き合わせる。
    points, ids = np.unique(points.astype(np.float32), axis=0, return_inverse=True)
    tri = ids.ravel()[tri].astype(np.uint32)
    data_in = points.tobytes() + tri.tobytes()
    points = points.astype(float)
    locked = np.zeros(len(points), dtype=np.uint8)
    # 筆先や縁が元の点から 0.14 mm を超えて離れたら、近くの点を固定する。
    # 制限内に収まらないときは未加工の面を使う。
    for _ in range(18):
        faces = check_output(
            ["node", Path(__file__).with_suffix(".mjs"), str(len(points))],
            input=data_in + locked.tobytes(),
        )
        reduced = np.frombuffer(faces, dtype=np.uint32).reshape(-1, 3)
        test = BVHTree.FromPolygons(
            points.tolist(), reduced.tolist(), all_triangles=True
        )
        distant = np.array([test.find_nearest(v)[3] > 0.00014 for v in points])
        pa, pb, pc = points[reduced].transpose(1, 0, 2)
        flat = np.linalg.norm(np.cross(pb - pa, pc - pa), axis=1) <= 1e-12
        if not distant.any() and not flat.any():
            tri = reduced
            break
        distant[reduced[flat]] = True
        protect = tri[distant[tri].any(axis=1)]
        if locked[protect].all():
            break
        locked[protect] = 1
    p = points[tri]
    # 細い縦の画でも UV が線にならないように面ごとに投影軸を選ぶ。
    a, b = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    norm = np.cross(a, b)
    assert (np.linalg.norm(norm, axis=1) > 1e-12).all(), label
    u = unit(a)
    v = np.cross(unit(norm), u)
    uv = (p - p[:, :1]) @ np.stack((v, u), axis=-1)
    # 細長い三角形では、Blender で V を 1 から引くときの丸めで紙目がつぶれる。
    # 各面の底辺に対し、高さが 0.2 µm に満たない部分だけを UV 上で広げる。
    uv[:, 2, 0] = np.maximum(uv[:, 2, 0], 2e-7)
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
