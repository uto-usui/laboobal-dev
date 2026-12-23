"""顔と前髪で遮られる空の割合を、ポーズで動く頭の頂点に記録する。"""

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from study.transfer import coordinates, ramp


def ambient(mesh, points, tint, strength, *, include_hair=True):
    # 全方位を均一にサンプルする。カードの透明な余白にも当たるので毛の遮蔽は弱める。
    if include_hair:
        hair = bpy.data.objects["HairCards"].data
        cap = BVHTree.FromPolygons(
            coordinates(hair), [tuple(p.vertices) for p in hair.polygons]
        )
    face = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in mesh.polygons])
    x, y, z = points.T
    zone = (
        ramp((y - 1.411) / 0.049)
        * ramp((1.705 - y) / 0.065)
        * ramp((z - 0.043) / 0.045)
    )
    ids = np.flatnonzero(zone > 0)
    normal = np.empty(points.shape, "f")
    mesh.vertices.foreach_get("normal", normal.ravel())
    normal = normal[:, [0, 2, 1]] * [1, 1, -1]
    count = 64
    values = np.zeros(len(points))
    start = points + normal * 0.001

    def blocked(tree, limit, origins, d):
        lengths = np.fromiter(
            (tree.ray_cast(p, d, limit)[3] or limit for p in origins),
            float,
            count=len(origins),
        )
        return ramp(1 - lengths / limit)

    for i in range(count):
        h = (i + 0.5) * 2 / count - 1
        radius = np.sqrt(1 - h * h)
        d = np.array([radius * np.cos(i * 2.39996), h, radius * np.sin(i * 2.39996)])
        active = ids[(normal[ids] @ d) > 0]
        origins = start[active]

        cover = blocked(face, 0.042, origins, d)
        if include_hair:
            cover = np.maximum(cover, 0.74 * blocked(cap, 0.086, origins, d))
        values[active] += (normal[active] @ d) * (1 + h * 0.56) * cover * 4 / count
    # 頬骨の下や顎先の、天井を向かない面にまで環境光が回りすぎるのを抑える。
    # 口角と小鼻を境界にしないよう、顔全体でなめらかに重みを移す。
    lower = ramp((1.551 - y) / 0.045) * ramp((y - 1.447) / 0.033)
    side = ramp((abs(x) - 0.016) / 0.024)
    values += 0.21 * lower * side * ramp((0.32 - normal[:, 1]) / 0.52)
    # 角膜の周りなど、わずかな隙間の影は隣の頂点と混ぜて段差を避ける。
    edges = np.empty((len(mesh.edges), 2), "i")
    mesh.edges.foreach_get("vertices", edges.ravel())
    i, j = np.concatenate([edges, edges[:, ::-1]]).T
    degree = np.maximum(1, np.bincount(i, minlength=len(values)))
    for _ in range(4):
        values = (
            0.4 * values
            + 0.6 * np.bincount(i, weights=values[j], minlength=len(values)) / degree
        )
    tint[:, :3] *= np.exp(-strength * zone * values)[:, None]
    print("head visibility", len(ids), np.percentile(values[ids], [10, 50, 95]))
