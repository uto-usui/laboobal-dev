"""単位は m。設計座標は駅と同じ東、上、南の順で、Blender に渡すときだけ Z を上にする。"""

from collections import defaultdict
from functools import lru_cache
from math import ceil, pi

import bpy
import numpy as np
from mathutils import Matrix

X, Y, Z = np.eye(3)
TAU = 2 * pi
arrays = defaultdict(list)
instances = defaultdict(list)
measurements = defaultdict(list)
part = "Structure"
# 改札の読取部など、手元まで寄って見る物には細かい四分円を使う。
corner_steps = 3
curves = []


def curve_extent(points, error, group=None):
    pts = np.asarray(points).reshape(-1, 3)
    curves.append(
        [group or part, float(error), *pts.min(0).tolist(), *pts.max(0).tolist()]
    )


def disc(material, contour, normal):
    points = contour[:-1]
    center = points.mean(axis=0)
    p = np.vstack([points, center])
    idx = np.arange(len(points))
    f = np.stack((np.full_like(idx, len(points)), idx, (idx + 1) % len(points)), axis=1)
    if np.cross(p[0] - center, p[1] - center).dot(normal) < 0:
        f = f[:, ::-1]
    add(material, p, normal, f, (p - center) @ frame(normal)[:, 1:])


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(axis, up=None):
    t = unit(axis)
    if up is None:
        up = Y if abs(t[1]) < 0.92 else Z
    v = unit(np.cross(t, up))
    return np.column_stack((t, np.cross(v, t), v))


def place(name, center, basis=None, scale=(1, 1, 1), tint=(1, 1, 1)):
    q = Matrix(basis.tolist()).to_quaternion() if basis is not None else (1, 0, 0, 0)
    instances[name].append([*center, *q[1:], q[0], *scale, *tint])


def add(material, p, n, triangles, uv, tint=1.0, group=None):
    p = np.asarray(p).reshape(-1, 3)
    n = np.broadcast_to(np.asarray(n).reshape(-1, 3), p.shape)
    color = np.broadcast_to(np.asarray(tint, dtype=float), p.shape)
    arrays[(group or part, material)].append(
        (
            p,
            n,
            np.asarray(triangles).reshape(-1, 3),
            np.asarray(uv).reshape(-1, 2),
            color,
        )
    )


@lru_cache(maxsize=1000)
def rect(w, h, r, steps=3):
    # 圧延材の角と切り口を別に丸める。最後の列は UV の継ぎ目用。
    assert 0.001 <= r <= 0.005
    a = (np.arange(4)[:, None] + np.linspace(0, 1, steps + 1)) * pi / 2
    n = np.column_stack((np.cos(a.ravel()), np.sin(a.ravel())))
    corner = np.repeat([[1, 1], [-1, 1], [-1, -1], [1, -1]], steps + 1, axis=0)
    p = corner * (np.array((w, h)) * 0.5 - r) + n * r
    return p, n, r * (1 - np.cos(pi / (4 * steps)))


@lru_cache(maxsize=500)
def round_section(radius, sides):
    a = TAU * np.arange(sides) / sides
    n = np.column_stack((np.cos(a), np.sin(a)))
    return radius * n, n, radius * (1 - np.cos(pi / sides))


@lru_cache(maxsize=250)
def grid(rows, columns):
    a = np.arange((rows - 1) * columns).reshape(-1, columns)[:, :-1].ravel()
    # 同じ四角形に属する二つの三角形が並ぶ順で書き出す。
    return np.column_stack(
        (a, a + 1, a + columns, a + columns, a + 1, a + columns + 1)
    ).reshape(-1, 3)


def lengths(points):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def sweep(
    material,
    path,
    directions,
    across,
    section,
    bevel=0.0012,
    tint=1,
    group=None,
    uv_scale=1,
    path_error=0,
    end_steps=None,
):
    path, directions, across = (np.asarray(v) for v in (path, directions, across))
    across = np.broadcast_to(across, path.shape)
    directions = np.broadcast_to(directions, path.shape)
    shape, normal, profile_error = section
    shape, normal = (np.vstack((p, p[0])) for p in (shape, normal))
    across_len = lengths(shape)
    edge = 0
    steps = end_steps or corner_steps
    # 曲がり材の小口も閉じる。環状のときだけ始終端を同じ断面でつなぐ。
    if bevel:
        measurements["end_radius"].append(bevel)
        a = np.linspace(0, pi / 2, steps + 1)[:-1]
        edge = len(a)
        run = bevel * (1 - np.cos(a))
        path = np.vstack(
            (
                path[0] + run[:, None] * directions[0],
                path[0] + bevel * directions[0],
                path[1:-1],
                path[-1] - bevel * directions[-1],
                path[-1] - run[::-1, None] * directions[-1],
            )
        )
        directions, across = (
            np.pad(v, ((edge, edge), (0, 0)), mode="edge") for v in (directions, across)
        )
    columns, rows = len(shape), len(path)
    s = np.ones(rows)
    d = np.zeros(rows)
    if edge:
        s[:edge] = np.sin(a)
        s[-edge:] = s[:edge][::-1]
        d[:edge] = -np.cos(a)
        d[-edge:] = -d[:edge][::-1]
    section_frame = np.stack((across, np.cross(directions, across)), axis=1)
    side = normal @ section_frame
    offset = shape @ section_frame - side * (bevel * (1 - s))[:, None, None]
    vertices = path[:, None, :] + offset
    curve_extent(
        vertices,
        profile_error + bevel * (1 - np.cos(pi / (4 * steps))) + path_error,
        group,
    )
    normals = side * s[:, None, None] + directions[:, None, :] * d[:, None, None]
    uv = np.stack(np.meshgrid(lengths(path), across_len, indexing="ij"), axis=-1)
    if edge:
        # 端部の UV は四分円の弧長で測る。
        delta = bevel * (pi / 2 - 1)
        uv[..., 0] += delta
        uv[:edge, :, 0] = (bevel * a)[:, None]
        uv[-edge:, :, 0] = uv[-1, 0, 0] + delta - (bevel * a[::-1])[:, None]
    add(material, vertices, normals, grid(rows, columns), uv * uv_scale, tint, group)
    if edge:
        for index, sign in ((0, -1), (-1, 1)):
            i = np.arange(columns - 1)
            faces = np.column_stack(
                (np.full_like(i, columns - 1), i, (i + 1) % (columns - 1))
            )
            cap = np.vstack((vertices[index, :-1], path[index]))
            planar = np.vstack((shape[:-1] - normal[:-1] * bevel, (0, 0)))
            add(
                material,
                cap,
                directions[index] * sign,
                faces[:, ::sign],
                planar * uv_scale,
                tint,
                group,
            )


def member(
    material,
    start,
    end,
    width,
    depth,
    up=None,
    radius=0.0026,
    bevel=None,
    tint=1,
    group=None,
    segments=3,
):
    axis = np.subtract(end, start)
    radius = min(radius, 0.475 * min(width, depth))
    bevel = min(
        bevel or min(radius * 0.78, 0.003), radius * 0.92, np.linalg.norm(axis) * 0.46
    )
    assert min(bevel, radius) >= 0.000999, (
        material,
        start,
        end,
        width,
        depth,
        radius,
        bevel,
    )
    measurements["shoulder_radius"].append(radius)
    basis = frame(axis, up)
    sweep(
        material,
        [start, end],
        basis[:, 0],
        basis[:, 1],
        rect(width, depth, radius, max(segments, corner_steps)),
        bevel,
        tint,
        group,
    )


def panel(material, center, size, radius=0.0026, tint=1, group=None):
    d = np.argmax(size)
    delta = np.eye(3)[d] * (size[d] / 2)
    member(
        material,
        center - delta,
        center + delta,
        size[(d + 1) % 3],
        size[(d + 2) % 3],
        up=np.eye(3)[(d + 1) % 3],
        radius=radius,
        tint=tint,
        group=group,
    )


def pipe(material, start, end, radius, sides=None, bevel=0.0012, tint=1, group=None):
    axis = np.subtract(end, start)
    basis = frame(axis)
    sides = sides or max(12, ceil(pi / np.arccos(1 - min(0.00032 / radius, 0.25))))
    bevel = min(bevel, radius * 0.83, np.linalg.norm(axis) * 0.44)
    assert bevel >= 0.000999, (start, end, radius, bevel)
    measurements["sagitta"].append(radius * (1 - np.cos(pi / sides)))
    sweep(
        material,
        [start, end],
        basis[:, 0],
        basis[:, 1],
        round_section(radius, sides),
        bevel,
        tint,
        group,
    )


def hoop(
    material,
    center,
    radius,
    width,
    height,
    fillet=0.002,
    start=0,
    end=TAU,
    sides=288,
    tint=1,
    group=None,
):
    segments = max(3, ceil((end - start) * sides / TAU))
    a = np.linspace(start, end, segments + 1)
    across = np.column_stack((np.cos(a), a * 0, np.sin(a)))
    path = np.array(center) + radius * across
    outer = radius + width / 2
    deviation = outer * (1 - np.cos((end - start) * 0.5 / segments))
    measurements["sagitta"].append(deviation)
    fillet = min(fillet, 0.47 * min(width, height))
    assert fillet >= 0.0012
    closed = abs(end - start - TAU) < 1e-7
    sweep(
        material,
        path,
        np.cross(across, Y),
        across,
        rect(width, height, fillet),
        0 if closed else min(0.0015, fillet * 0.9),
        tint,
        group,
        outer / radius,
        deviation,
    )


def cable(material, points, radius, sides=12, tint=1, group=None):
    # 二次ベジエの制御点と弦の中点の距離から、各曲がりの分割数を選ぶ。
    pts = np.asarray(points)
    path = [pts[0]]
    drift = 0.0
    for i, mid in enumerate(pts[1:-1], 1):
        a = pts[0] if i == 1 else (mid + pts[i - 1]) * 0.5
        b = pts[-1] if i == len(pts) - 2 else (mid + pts[i + 1]) * 0.5
        error = np.linalg.norm((a + b) * 0.5 - mid) * 0.5
        steps = max(1, ceil(np.sqrt(error / 0.00014)))
        drift = max(drift, error / (steps * steps))
        for j in range(1, steps + 1):
            f = j / steps
            path.append((1 - f) ** 2 * a + 2 * f * (1 - f) * mid + f * f * b)
    path = np.asarray(path)
    t = unit(np.gradient(path, axis=0))
    # 平行移動した断面を使い、接線が鉛直になっても管がねじれないようにする。
    basis = frame(t[0])[:, 1]
    across = []
    for v in t:
        basis = unit(basis - basis.dot(v) * v)
        across.append(basis)
    sides = max(sides, ceil(pi / np.arccos(1 - 0.000138 / radius)))
    sweep(
        material,
        path,
        t,
        across,
        round_section(radius, sides),
        0.001,
        tint,
        group,
        path_error=drift,
    )
    return path


def combine(parts):
    p, n, f, uv, color = zip(*parts)
    offsets = np.cumsum([0] + [len(v) for v in p[:-1]])
    faces = np.vstack([tri + offset for tri, offset in zip(f, offsets)])
    return np.vstack(p), np.vstack(n), faces, np.vstack(uv), np.vstack(color)


def blender_mesh(name, material, p, n, triangles, uv, color):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material not in bpy.data.materials:
        bpy.data.materials.new(material)
    mesh.materials.append(bpy.data.materials[material])
    change_axes = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    mesh.vertices.add(len(p))
    mesh.vertices.foreach_set(
        "co", np.ascontiguousarray(p @ change_axes, np.float32).ravel()
    )
    mesh.loops.add(triangles.size)
    mesh.loops.foreach_set(
        "vertex_index", np.ascontiguousarray(triangles, np.int32).ravel()
    )
    mesh.polygons.add(len(triangles))
    mesh.polygons.foreach_set(
        "loop_start", np.arange(0, triangles.size, 3, dtype=np.int32)
    )
    mesh.polygons.foreach_set("use_smooth", np.ones(len(triangles), dtype=bool))
    mesh.update()
    mesh.normals_split_custom_set_from_vertices((n @ change_axes).tolist())
    coords = mesh.uv_layers.new()
    uv = uv.copy()
    uv[:, 1] = 1 - uv[:, 1]
    coords.uv.foreach_set(
        "vector", np.ascontiguousarray(uv[triangles], np.float32).ravel()
    )
    shade = mesh.color_attributes.new(name="Relief", type="FLOAT_COLOR", domain="POINT")
    rgba = np.ones((len(p), 4), np.float32)
    rgba[:, :3] = color
    shade.data.foreach_set("color", rgba.ravel())
    mesh.update()
    return obj
