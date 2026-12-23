"""棚に繰り返し置く小さな品は、実寸に合わせて各々の隙間の遮蔽を計算する。"""

from math import cos, pi, sin, sqrt

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def interior(items, instances, prefixes):
    count = 24
    rays = []
    for i in range(count):
        y = (i + 0.5) * 2 / count - 1
        radius = sqrt(1 - y * y)
        theta = i * pi * (3 - sqrt(5))
        rays.append(Vector((radius * cos(theta), y, radius * sin(theta))))
    for key in instances:
        if not key.startswith(prefixes):
            continue
        surfaces = [
            v
            for (name, mat), v in items.items()
            if name == key and mat not in ("Pet", "CasePane", "Glazing")
        ]
        vertices = []
        faces = []
        offset = 0
        for p, _, tri, _, _ in surfaces:
            faces.append(tri + offset)
            vertices.append(p)
            offset += len(p)
        if not faces:
            continue
        tree = BVHTree.FromPolygons(
            np.vstack(vertices).tolist(), np.vstack(faces).tolist(), all_triangles=True
        )

        def sample(pos, axis, tree=tree):
            n = Vector(axis)
            at = Vector(pos) + 0.00028 * n
            dark = weight = 0.0
            for ray in rays:
                cosine = n.dot(ray)
                if cosine <= 0.018:
                    continue
                weight += cosine
                hit = tree.ray_cast(at, ray, 0.037)[3]
                if hit is not None:
                    dark += cosine * (1 - hit / 0.037) ** 2
            return 1 - 0.65 * dark / weight

        for p, n, _, _, tint in surfaces:
            grid = np.round(np.c_[p / 0.00197, n * 1.86]).astype(np.int16)
            _, indices, restore = np.unique(
                grid, axis=0, return_index=True, return_inverse=True
            )
            values = np.array([sample(p[i], n[i]) for i in indices])
            tint *= values[restore.ravel(), None]
