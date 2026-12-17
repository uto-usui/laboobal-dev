"""駅の約 1 m の格子で拾えない接合部の遮蔽と、植え込みの内側の暗さ。"""

from math import cos, pi, sin, sqrt

import numpy as np
from assembly import center
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def occluders(meshes, instances):
    vertices, faces = [], []
    start = 0
    for (group, material), (p, _, tri, _, _) in meshes.items():
        if (
            group in instances
            or group == "Treads"
            or material in ("Glass", "Downlight", "Diffuser")
        ):
            continue
        # 小さい面取りまで全て反射の遮蔽物にすると、隣の面の裏まで自己遮蔽する。
        a, b, c = (p[tri[:, i]] for i in range(3))
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        keep = tri[area > 1.6e-5]
        if not len(keep):
            continue
        ids, remapped = np.unique(keep, return_inverse=True)
        vertices.append(p[ids])
        faces.append(start + remapped.reshape(-1, 3))
        start += len(ids)
    return BVHTree.FromPolygons(
        np.vstack(vertices).tolist(), np.vstack(faces).tolist(), all_triangles=True
    )


def ambient(tree, origin, normal, points):
    norm = Vector(normal)
    at = Vector(origin) + norm * 0.0028
    blocked = weight = 0.0
    for direction in points:
        cosine = norm.dot(direction)
        if cosine <= 0.03:
            continue
        weight += cosine
        hit = tree.ray_cast(at, direction, 0.52)[3]
        if hit is not None:
            blocked += cosine * (1.0 - hit / 0.52) ** 2
    return 1.0 - 0.52 * blocked / weight


def undergrowth(instances):
    # 葉をインスタンスのまま残すため、葉柄の密度を平滑化して光の通りにくさを推定する。
    ids = [name for name in instances if name.startswith("Hedera")]
    all_positions = np.vstack([np.array(instances[name])[:, :3] for name in ids])
    base = all_positions.min(axis=0)
    cell = 0.056
    coords = np.floor((all_positions - base) / cell).astype(int) + 3
    field = np.zeros(coords.max(axis=0) + 4)
    np.add.at(field, tuple(coords.T), 1.0)
    for _ in range(2):
        for dim in range(3):
            field = (
                np.roll(field, 1, dim) + 2 * field + np.roll(field, -1, dim)
            ) * 0.25
    for name in ids:
        for row in instances[name]:
            key = np.floor((row[:3] - base) / cell).astype(int) + 3
            above = field[tuple(key + [0, 1, 0])]
            density = field[tuple(key)]
            shadow = 0.39 + 0.61 * np.exp(-1.32 * density - 1.69 * above)
            row[10:] = [v * shadow for v in row[10:]]


def bake(meshes, instances, report):
    tree = occluders(meshes, instances)
    report("Built occluders")
    if any(name.startswith("Hedera") for name in instances):
        undergrowth(instances)
    count = 32
    vectors = []
    for i in range(count):
        y = (i + 0.5) * 2 / count - 1
        r = sqrt(1 - y * y)
        a = i * pi * (3 - sqrt(5))
        vectors.append(Vector((r * cos(a), y, r * sin(a))))
    samples = 0
    for (group, mat), (p, n, _, _, tint) in meshes.items():
        if (
            group in instances
            or group == "Treads"
            or mat in ("Glass", "Downlight", "Diffuser", "Opal")
        ):
            continue
        # 同じ継ぎ目で 2 つの面が別々に暗くならないよう位置と法線をそろえる。
        keys = np.rint(np.hstack((p / 0.014, n * 1.4))).astype(np.int16)
        _, ids, index = np.unique(keys, axis=0, return_index=True, return_inverse=True)
        values = np.array([ambient(tree, p[k], n[k], vectors) for k in ids])
        occlusion = values[index.ravel(), None]
        samples += len(ids)
        # 遮られた面にも上から回り込む薄紫の光が残る。
        radius = np.linalg.norm((p - center)[:, [0, 2]], axis=1)
        gap = (radius[:, None] - 1.86) ** 2 + (0.24 + p[:, 1:2] - center[1]) ** 2
        ambient_rose = np.array([1, 0.75, 0.96]) * (0.11 / (1 + gap * 0.18))
        tint *= occlusion + (1.0 - occlusion) * ambient_rose
        if len(ids) > 13000:
            report(
                group,
                mat,
                len(ids),
                "samples, mean AO",
                round(float(occlusion.mean()), 4),
            )
    report("AO", samples, "positions")
