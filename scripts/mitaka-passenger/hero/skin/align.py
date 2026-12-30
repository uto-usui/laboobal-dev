"""スキャンした頭を主人公の頭に重ね、主人公の UV の各点がスキャンのどこに当たるかを求める。"""

import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import (
    binary_dilation,
    distance_transform_edt,
    gaussian_filter,
)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from surface import gather, raster

# 正面から見た位置。主人公は mm、スキャンは配布された OBJ の単位。
# 左右は画面で見た向き。
FRONT = {
    "forehead": ((0, 1628), (0.0018, 0.054)),
    "glabella": ((0, 1594), (-0.0006, 0.0097)),
    "nasion": ((0, 1584), (-0.0006, -0.002)),
    "brow_left": ((-57, 1596), (-0.0598, 0.0064)),
    "brow_right": ((57, 1596), (0.0582, 0.0064)),
    "eye_outer_left": ((-50.6, 1582.3), (-0.0519, -0.0043)),
    "eye_inner_left": ((-14, 1582.3), (-0.0188, -0.0011)),
    "eye_inner_right": ((14, 1582.3), (0.0167, -0.0011)),
    "eye_outer_right": ((51.3, 1582.3), (0.0503, -0.0043)),
    "nose": ((0, 1552.4), (-0.0006, -0.0384)),
    "ala_left": ((-21.5, 1547.6), (-0.0188, -0.0463)),
    "ala_right": ((22.2, 1547.6), (0.0176, -0.0463)),
    "septum": ((0, 1539.7), (-0.0006, -0.0533)),
    "mouth_left": ((-25.7, 1519.7), (-0.0211, -0.0729)),
    "mouth_right": ((25.9, 1519.7), (0.0228, -0.0729)),
    "lip_top": ((0, 1526.8), (0.0008, -0.0636)),
    "lip_middle": ((0, 1519.2), (0.0008, -0.072)),
    "lip_bottom": ((0, 1511.6), (0.0008, -0.0776)),
    "chin": ((0, 1488.9), (0.0008, -0.107)),
}
# 横から見た (z, y)。左右に同じ点を置く。
SIDE = {
    "temple": ((96.7, 1608.7), (-0.007, 0.0213)),
    "cheek_bone": ((96.7, 1563.3), (-0.0023, -0.0253)),
    "ear_front": ((46, 1560), (-0.063, -0.0277)),
    "ear": ((26, 1560), (-0.0793, -0.0277)),
    "jaw": ((50, 1499.3), (-0.056, -0.0953)),
    "neck": ((55, 1451.3), (-0.066, -0.1653)),
}


def surface_point(points, faces, view, at, outward):
    """正面か横から見た位置で、いちばん手前の面の点を返す。"""
    axes = (0, 1, 2) if view == "front" else (2, 1, 0)
    t = points[faces][:, :, list(axes)]
    a, b, c = t[:, 0, :2], t[:, 1, :2], t[:, 2, :2]
    p = np.asarray(at)

    def cross(u, v):
        return u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]

    area = cross(b - a, c - a)
    area[abs(area) < 1e-14] = np.inf
    u, v = cross(b - p, c - p) / area, cross(c - p, a - p) / area
    inside = (u >= 0) & (v >= 0) & (u + v <= 1)
    depth = u * t[:, 0, 2] + v * t[:, 1, 2] + (1 - u - v) * t[:, 2, 2]
    depth = depth[inside]
    if not len(depth):
        raise ValueError(f"面の外にある目印 {view} {at}")
    found = np.empty(3)
    found[list(axes)] = [*p, depth.max() if outward > 0 else depth.min()]
    return found


def outside(scan_uv, corners):
    """口の中と眼窩の奥の面を除く。UV が顔の表面とつながっていないので、いちばん広い面だけを残す。"""
    # OBJ は面ごとに UV を書き出しているので、同じ位置の点を先にまとめる。
    same = np.unique(scan_uv.round(5), axis=0, return_inverse=True)[1].ravel()
    original, corners = corners, same[corners]
    edges = corners[:, [0, 1, 1, 2]].reshape(-1, 2).T
    count = corners.max() + 1
    graph = coo_matrix((np.ones(edges.shape[1]), edges), shape=(count, count))
    label = connected_components(graph, directed=False)[1][corners[:, 0]]
    # 鼻の穴の奥は表面とつながっているので、画像の上の位置で除く。
    u, v = np.moveaxis(scan_uv[original].mean(axis=1), -1, 0)
    nostril = np.hypot((abs(u - 0.4995) - 0.0205) / 0.014, (v - 0.398) / 0.016) < 1
    return (label == np.bincount(label).argmax()) & ~nostril


def pairs(points, faces, scan_points, scan_faces):
    source, target = [], []
    for a, b in FRONT.values():
        source.append(surface_point(points, faces, "front", a, 1))
        target.append(surface_point(scan_points, scan_faces, "front", b, 1))
    for a, b in SIDE.values():
        for side in (-1, 1):
            source.append(surface_point(points, faces, "side", a, side))
            target.append(surface_point(scan_points, scan_faces, "side", b, side))
    return np.array(source), np.array(target)


def position_map(points, uv, faces, size, values=None):
    """UV の各画素に当たる頭の表面の位置。values を渡すと、位置の代わりにその値を写す。

    面の無い画素は近くの値で埋める。
    """
    head = (points[faces][:, :, 1] > 1405).all(axis=1)
    faces = faces[head]
    t = uv[faces].astype(np.float64) * size
    # 口の中と眼窩の奥は、外側の皮膚と同じ UV に重なっている。頭の軸から遠い面を残す。
    away = np.hypot(points[faces][:, :, 0], points[faces][:, :, 2] - 22)
    face, bary = raster(t, away, (size, size))
    where = gather((points if values is None else values)[faces], face, bary)
    covered = face >= 0
    nearest = distance_transform_edt(
        ~covered, return_distances=False, return_indices=True
    )
    return where[tuple(nearest)], covered


def correspond(hero, scan, coarse=512, dense=2048):
    points, _, uv, faces = hero
    scan_points, scan_uv, scan_faces, corners = scan
    keep = outside(scan_uv, corners)
    print("スキャンの面", len(keep), "うち使う面", keep.sum())
    scan_faces, corners = scan_faces[keep], corners[keep]
    source, target = pairs(points, faces, scan_points, scan_faces)
    # スキャンの 1 単位を mm に直した倍率。目尻の間隔ではなく、目印全体の広がりから求める。
    scale = np.linalg.norm(source - source.mean(0)) / np.linalg.norm(
        target - target.mean(0)
    )
    warp = RBFInterpolator(
        source, target * scale, kernel="linear", degree=1, smoothing=1.5
    )
    where, covered = position_map(points, uv, faces, coarse)
    t = scan_uv[corners] * dense
    face, bary = raster(t, np.zeros(corners.shape), (dense, dense))
    surface = gather(scan_points[scan_faces] * scale, face, bary)[face >= 0]
    row, column = np.nonzero(face >= 0)
    tree = cKDTree(surface)
    distance, index = tree.query(warp(where.reshape(-1, 3)), workers=6)
    found = np.stack([column[index], row[index]], -1).reshape(coarse, coarse, 2)
    # 表面から遠い所と、隣の点でスキャンの UV が大きく飛ぶ所は、細部を使わない。
    jump = np.zeros((coarse, coarse), bool)
    for axis in (0, 1):
        jump |= abs(np.gradient(found.astype(float), axis=axis)).max(-1) > dense / 60
    distance = distance.reshape(coarse, coarse)
    far = binary_dilation(jump, iterations=4) | (distance > 18) | ~covered
    trust = gaussian_filter(1 - far.astype(np.float32), 2)
    trust = (2 * trust - 1).clip(0, 1)
    # いちばん近い点は画素単位で飛ぶ。元の画像を読む前に、位置だけをなめらかにする。
    found = gaussian_filter((found + 0.5) / dense, (1.5, 1.5, 0))
    return found, distance, trust, scale
