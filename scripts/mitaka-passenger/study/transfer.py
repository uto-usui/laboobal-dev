"""既存の頭部の接続と UV を残し、中立形状と撮影時の対応を使う。"""

import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def ply(path):
    header, blob = path.read_bytes().split(b"end_header\n", 1)
    if b"format binary_little_endian 1.0" not in header:
        raise ValueError("binary little endian PLY を指定してください")
    meta = {
        row.split()[1]: int(row.split()[2])
        for row in header.splitlines()
        if row.startswith(b"element ")
    }
    n = meta[b"vertex"]
    v = np.frombuffer(blob, "<f4", count=n * 3).reshape(n, 3).astype(float)
    faces = np.frombuffer(
        blob, dtype=[("size", "u1"), ("ids", "<i4", 3)], offset=12 * n
    )
    assert len(faces) == meta[b"face"] and np.all(faces["size"] == 3)
    return v, faces["ids"].copy()


def read(path):
    return json.loads(path.read_text())


def coordinates(mesh):
    v = np.empty((len(mesh.vertices), 3), "f")
    mesh.vertices.foreach_get("co", v.ravel())
    return v[:, [0, 2, 1]] * [1, 1, -1]


def ramp(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def normalize(v, skin):
    # 肩を含む下端や独立した眼球を顎と誤認しない。鼻の向きは +Z、高さは Y。
    x, y, z = v.T
    chin = np.min(y[(z > 0) & (abs(x) < 0.03)])
    bottom = min(skin[skin[:, 2] > 0.108, 1])
    height = max(skin[:, 1]) - bottom
    scale = height / (max(y) - chin)
    # 左右の眼球の中心を結ぶ線で位置を決める。眼球は各546点で頭皮から独立する。
    eyes = v[3931:].reshape(2, 546, 3).mean(1)
    center = eyes.mean(0)
    offset = np.array(
        [0, max(skin[:, 1]) - scale * max(y), 0.137 - scale * (center[2] + 0.012)]
    )
    print(
        "scale", scale, "height", height, "chin", chin, "eyes", eyes, "offset", offset
    )
    return v * scale + offset


def coarse(p):
    # 頬、口唇、眉弓と耳の位置を先に合わせ、最近点が耳の裏や眼窩に飛ぶのを防ぐ。
    x, y, z = (p * 1000).T

    def spot(a, b, c, w, h, d):
        return np.exp(
            -(((abs(x) - a) / w) ** 2) - ((y - b) / h) ** 2 - ((z - c) / d) ** 2
        )

    ear = spot(83, 1562, 34, 33, 56, 33)
    cheek = spot(58, 1554, 105, 33, 59, 41)
    brow = spot(29, 1602, 142, 38, 10, 22)
    chin = spot(12, 1481, 141, 32, 23, 38)
    lip = spot(6, 1515, 151, 25, 14, 28)
    dx = np.sign(x) * (12 * ear + 4 * cheek + 2 * brow)
    dy = 5 * ear - 4 * brow + 1.8 * lip
    dz = 7 * ear + 5 * cheek - 7 * brow - 4 * chin - 3 * lip
    return p + np.column_stack((dx, dy, dz)) * 0.001


def weights(p):
    x, y, z = p.T
    front = ramp((z - 0.067) / 0.043)
    # 下顎の前は顎下まで寄せ、首の後ろは耳の直下まで元の断面を保つ。
    envelope = ramp((y - 1.501 + front * 0.049) / (0.042 - 0.023 * front))
    eye = np.exp(-(((abs(x) - 0.031) / 0.022) ** 4) - ((y - 1.585) / 0.015) ** 2)
    mouth = np.exp(-((x / 0.027) ** 4) - ((y - 1.516) / 0.006) ** 2)
    return envelope, 1 - front * (0.998 * eye + 0.85 * mouth)


def nearest(tree, p):
    hits = [tree.find_nearest(q) for q in p]
    return np.array([a[0] for a in hits]), np.array([a[2] for a in hits])


def deform(mesh, tree, target_mesh):
    v = coordinates(mesh)
    mask, detail = weights(v)
    use = mask > 0
    aligned = coarse(v)
    target, _ = nearest(tree, aligned[use])
    shift = np.zeros_like(v)
    # MPFB の口腔の奥には中立面上の対応点がない。遠い頬や顎へ吸着させない。
    distance = np.linalg.norm(target - aligned[use], axis=1)
    confidence = ramp((0.030 - distance) / 0.014)
    shift[use] = (target - aligned[use]) * (detail[use] * confidence)[:, None]
    # 頂点を直接吸着すると鼻翼や耳が一つの辺に潰れるため、変位だけを隣接面でならす。
    edges = np.empty((len(mesh.edges), 2), np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    a, b = np.concatenate([edges, edges[:, ::-1]]).T
    degree = np.maximum(1, np.bincount(a, minlength=len(v)))
    delta = shift
    for _ in range(15):
        average = np.column_stack(
            [np.bincount(a, weights=q[b], minlength=len(v)) / degree for q in delta.T]
        )
        delta = 0.88 * average + 0.12 * shift
    result = v + (aligned + delta - v) * mask[:, None]
    x, y, z = v.T
    # 耳輪の折り返しは最近点だけだと耳の裏面に吸い付く。耳の外周の寸法から
    # 左右別に拡大・移動し、耳の付け根だけを頭側の変位と混ぜる。
    for sign in [-1, 1]:

        def rim(p, limit, sign=sign):
            u, h, d = p.T
            return p[
                (sign * u > limit)
                & (h > 1.52)
                & (h < 1.599)
                & (d > 0.005)
                & (d < 0.065)
            ]

        src = rim(v, 0.078)
        dst = rim(target_mesh, 0.087)
        ear = v.copy()
        ear[:, 0] += sign * (max(sign * dst[:, 0]) - max(sign * src[:, 0]))
        for i in (1, 2):
            ear[:, i] = (ear[:, i] - src[:, i].min()) * np.ptp(dst[:, i]) / np.ptp(
                src[:, i]
            ) + dst[:, i].min()
        weight = (
            ramp((sign * x - 0.066) / 0.012)
            * ramp((1.608 - y) / 0.017)
            * ramp((y - 1.522) / 0.017)
            * ramp((0.074 - z) / 0.017)
            * ramp((z - 0.005) / 0.019)
        )
        # 耳垂は耳輪の下で内側に回る。外側の端を直線で切らない。
        weight *= 0.80 * ramp((y - 1.532) / 0.027)
        result += (ear - result) * weight[:, None]
    # 鼻翼と口角の近くで急に向きが変わる変位だけを緩める。
    region = (
        ramp((z - 0.104) / 0.026) * ramp((1.573 - y) / 0.02) * ramp((y - 1.483) / 0.025)
    )
    # 鼻の穴の奥や口の内側は、鼻翼や頬からの変位に追従させる。
    nose = np.exp(
        -(((abs(x) - 0.014) / 0.016) ** 2) - ((y - 1.542) / 0.014) ** 2
    ) * ramp((z - 0.109) / 0.02)
    result += (aligned - result) * 0.74 * nose[:, None]
    for _ in range(43):
        offset = result - v
        avg = np.column_stack(
            [np.bincount(a, weights=q[b], minlength=len(v)) / degree for q in offset.T]
        )
        result += 0.67 * (avg - offset) * region[:, None]
    for label, p in [("before", v), ("after", result)]:
        active = (mask > 0.98) & (detail > 0.86) & (v[:, 2] > 0.088)
        hit, _ = nearest(tree, p[active])
        print(
            label,
            "surface distance mm",
            np.percentile(np.linalg.norm(hit - p[active], axis=1) * 1000, [50, 90, 95]),
        )
    assert np.array_equal(result[~use], v[~use])
    assert np.max(np.linalg.norm(result - v, axis=1)) < 0.035
    return result


def assign(mesh, v):
    mesh.vertices.foreach_set(
        "co", np.ascontiguousarray(v[:, [0, 2, 1]] * [1, -1, 1], dtype="f").ravel()
    )
    mesh.update()


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    folder, out = map(Path, args[:2])
    mesh = bpy.data.objects["Skin"].data
    head, faces = ply(folder / "flame_canonical.ply")
    assert head.shape == (5023, 3) and faces.shape == (9976, 3)
    target = normalize(head, coordinates(mesh))
    surface = faces[np.max(faces, axis=1) < 3931]
    tree = BVHTree.FromPolygons(target, surface, all_triangles=True)
    result = deform(mesh, tree, target)
    assign(mesh, result)
    fitted = BVHTree.FromPolygons(result, [tuple(p.vertices) for p in mesh.polygons])
    # 従来の低い生え際の下毛色が、出した額に残るのを避ける。
    from study.groom import boundary

    tint = mesh.color_attributes["Color"].data
    for i in np.flatnonzero((result[:, 1] > 1.607) & (result[:, 2] > 0.083)):
        x, y, z = result[i] - [0, 1.606, 0.036]
        a = np.arctan2(x, z)
        if abs(a) < 0.96:
            edge = boundary(a, True)
            d = np.arctan2(y, np.hypot(x, z)) - edge
            t = ramp((d + 0.005) / 0.125)
            tint[i].color = (*((1 - t) + np.array([0.024, 0.016, 0.012]) * t), 1)
    for name in ("Eye", "Lid", "Cornea", "Lash", "Tear", "Brow", "OralShadow"):
        feature = bpy.data.objects[name].data
        v = coordinates(feature)
        q = coarse(v)
        if name == "Brow":
            # 眉山の形は保ち、毛束の上下の厚みを抑える。
            from eye_shape import load_eyes

            shapes = load_eyes(Path(__file__).with_name("eyes11.json"))
            for sign, shape in shapes.items():
                use = sign * q[:, 0] > 0
                x = abs(q[use, 0]) * 1000
                center = (1585 + (shape.arch(x) + shape.base(x)) * 0.5) * 0.001
                q[use, 1] = center + 0.68 * (q[use, 1] - center)
            mesh_brow = bpy.data.objects[name]
            mat = mesh_brow.active_material.node_tree.nodes["Principled BSDF"]
            mat.inputs["Base Color"].default_value = (0.094, 0.077, 0.067, 1)
            q = q.reshape(-1, 2, 3)
            q = q.mean(axis=1, keepdims=True) + 0.61 * (
                q - q.mean(axis=1, keepdims=True)
            )
            q = q.reshape(-1, 3)
            for i, (x, y, z) in enumerate(q):
                hit = fitted.ray_cast((x, y, 0.24), (0, 0, -1))[0]
                if hit:
                    q[i, 2] = hit.z + 0.00065
        assign(feature, q)
    if "--geometry-only" not in args:
        from study.projection import bake

        bake(folder, Path(args[2]), mesh, result, target, surface, faces, tree)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "body.blend"))


if __name__ == "__main__":
    main()
