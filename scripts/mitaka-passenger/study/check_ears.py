"""頭を移し替えるときに、耳の付け根が頬の内側へ折り込まれていないか調べる。"""

import numpy as np
from mathutils.bvhtree import BVHTree


def overlaps(mesh, vertices):
    faces = np.array([tri.vertices[:] for tri in mesh.loop_triangles])
    x, y, z = vertices[faces].mean(1).T
    region = (abs(x) > 0.062) & (y > 1.52) & (y < 1.61) & (z < 0.075) & (z > 0.004)
    faces = faces[region]
    tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
    return sum(
        i < j and set(faces[i]).isdisjoint(faces[j]) for i, j in tree.overlap(tree)
    )


def safe_transfer(mesh, original, proposed):
    if not overlaps(mesh, proposed):
        return proposed
    # 頬、額、首を動かさず、耳の周囲だけ元の網目へ少しずつ戻す。
    x, y, z = original.T * 1000

    def ramp(d):
        t = np.clip(d, 0, 1)
        return t * t * (3 - 2 * t)

    mask = (
        ramp((abs(x) - 56) / 14)
        * ramp((y - 1505) / 23)
        * ramp((1625 - y) / 26)
        * ramp((z + 2) / 21)
        * ramp((90 - z) / 26)
    )
    for fraction in (0.8, 0.6, 0.4, 0.2, 0):
        test = proposed + (original - proposed) * ((1 - fraction) * mask[:, None])
        if not overlaps(mesh, test):
            print("耳まわりの変位を調整", fraction)
            return test
    raise ValueError("耳と頬に交差が残っています。仮合わせの耳の位置を見直してください")
