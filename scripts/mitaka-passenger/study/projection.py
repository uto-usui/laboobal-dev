"""中立形の三角形上の位置を表情ごとの対応点に移し、既存の UV に肌色を焼く。"""

import bpy
import numpy as np
from complexion import bilinear, texture
from mathutils.bvhtree import BVHTree
from study.settings import person
from study.transfer import nearest, ply, ramp, read


def camera(folder, key, faces, v=None):
    if v is None:
        v, f = ply(folder / f"posed_{key}.ply")
        assert np.array_equal(f, faces)
    data = read(folder / f"camera_{key}.json")
    pose, cam = data["flame"], data["camera"]
    # posed は表情込みだが剛体回転は別。6D の2行を正規直交化してからビュー変換する。
    a, b = np.array(pose["R"]).reshape(2, 3)
    a /= np.linalg.norm(a)
    b -= a * (a @ b)
    b /= np.linalg.norm(b)
    v = v @ np.array([a, b, np.cross(a, b)]).T + pose["t"][0]
    v = v @ np.array(cam["R_base_0"][0]).T + cam["t_base_0"][0]
    return v, cam


def project(q, cam, crop, box, size):
    uv = (
        q[:, :2] / -q[:, 2:] * cam["fl"][0][0] * [1, -1]
        + np.array(cam["pp"][0]) * [0.5, -0.5]
        + 0.5
    )
    start = np.array([crop["xmin"], crop["ymin"]])
    span = np.array([crop["xmax"], crop["ymax"]]) - start
    return box[:2] + (start + uv * span) / size * (box[2:] - box[:2])


def correspondence(tree, target, surface, points):
    hit, indices = nearest(tree, points)
    ids = surface[indices]
    a, b, c = target[ids].transpose(1, 0, 2)
    edges = np.stack([b - a, c - a], axis=1)
    # 三角形内の重心座標を、撮影時の変形前に保存する。
    gram = edges @ edges.transpose(0, 2, 1)
    uv = (np.linalg.solve(gram, (edges @ (hit - a)[:, :, None])))[:, :, 0]
    return ids, np.column_stack([1 - uv.sum(1), uv])


def image_colors(folder, path, points, target, surface, faces, tree, detail):
    source = bpy.data.images.load(str(path.resolve()))
    source.colorspace_settings.name = "Non-Color"
    w, h = source.size
    pixels = np.empty((h, w, 4), "f")
    source.pixels.foreach_get(pixels.ravel())
    bpy.data.images.remove(source)
    sheet = pixels[::-1, :, :3]
    crop = read(folder / "crop.json")
    boxes = read(folder / "crops.json")["boxes_xyxy_in_sheet"]
    x, y, z = points.T
    # 頬骨の下で、3方向から共通に見える肌を測る。小鼻、唇、髭、こめかみを含めない。
    patch = (x < -0.032) & (x > -0.052) & (y > 1.531) & (y < 1.563) & (z > 0.102)
    # 首と同じ肌の下地色を、正面の柔らかい照明に合わせて少し落とす。
    tone = np.array(person["skin"]["projection"])
    neutral = ramp((1.576 - y) / 0.032) * ramp((y - 1.462) / 0.026)
    cheeks = ramp((abs(x) - 0.014) / 0.026)
    rgb = np.zeros_like(points)
    total = np.zeros(len(points))
    ids, bary = correspondence(tree, target, surface, points)
    front_ids, front_bary = ids, bary
    direct = None
    for key, name in read(folder / "views.json").items():
        ids, bary = front_ids, front_bary
        vertices, cam = camera(folder, key, faces)
        profile = name == "profile"
        if profile:
            # 見えている片頬を反対側にも使う。鼻の中心線は正面の色を残す。
            mirror = points.copy()
            mirror[:, 0] = -abs(x)
            ids, bary = correspondence(tree, target, surface, mirror)
        abc = vertices[ids]
        q = np.sum(abc * bary[:, :, None], axis=1)
        n = np.cross(abc[:, 1] - abc[:, 0], abc[:, 2] - abc[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        facing = -(n * q).sum(1) / np.linalg.norm(q, axis=1)
        # 最初に当たる面との距離で、鼻の裏、口の内側や遠い側の輪郭を除く。
        ztree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
        depth = np.array([ztree.ray_cast((0, 0, 0), v)[3] or 0 for v in q])
        weight = ramp((facing - 0.06) / 0.54) * ramp(
            1 - abs(depth - np.linalg.norm(q, axis=1)) / 0.0018
        )
        if profile:
            weight *= (
                neutral
                * (1 + (6 if person["smile"] else 1) * cheeks)
                * ramp((abs(x) - 0.003) / 0.013)
            )
        else:
            weight *= (0.63 if name == "three_quarter" else 1) * (
                1 - (0.74 if name in person["smile"] else 0) * neutral * cheeks
            )
        if name in person["smile"] and len(person["smile"]) == 3:
            # 3枚とも笑顔なら、使える無表情のビューがない。口角と頬の折れは下地を優先する。
            fold = np.exp(
                -(((abs(x) - 0.029) / 0.012) ** 2) - ((y - 1.531) / 0.026) ** 2
            )
            weight *= 1 - 0.84 * fold
        box = np.array(boxes[f"face_{name}.jpg"])
        uv = project(q, cam, crop, box, 1024)
        color = bilinear(sheet, *uv.T)
        weight *= ramp((color[:, 0] - 0.25) / 0.17)
        # 画面の白い反射を肌色に焼き込まないよう、中央値で露出と色を合わせ、
        # 反射の強い部分ほど元絵の明るさの寄与を小さくする。
        samples = color[patch & (weight > 0.15)]
        if len(samples) < 100:
            raise ValueError(f"{name}: 頬の共通領域が不足しています")
        middle = np.median(samples, axis=0)
        if name == "front" and detail is not None:
            # 目と唇の位置を正面の表情へ移した後は、その座標で読む。
            # 同じ頬の反射色へそろえ、別方向と混ざる境界に照明の差を残さない。
            scale, *offset = bpy.context.scene["flame_transform"]
            aligned = points
            if "mouth_scale" in person["fit"]:
                # 口角の幅を変えた分だけ唇の採色位置も元の表情へ戻す。
                aligned = points.copy()
                mouth = ramp((0.040 - abs(x)) / 0.013) * ramp(
                    (0.026 - abs(y - 1.52)) / 0.014
                )
                aligned[:, 0] *= 1 + mouth * (1 / person["fit"]["mouth_scale"] - 1)
            positions, _ = camera(folder, key, faces, (aligned - offset) / scale)
            xy = project(positions, cam, crop, box, 1024)
            direct = np.clip(tone * bilinear(sheet, *xy.T) / middle, 0, 1)
        ratio = color / middle
        strength = 0.75 - 0.49 * ramp((ratio.mean(1) - 1) / 0.29)
        corrected = tone * (1 + (ratio - 1) * strength[:, None])
        print(name, "median", middle, len(samples))
        rgb += weight[:, None] * np.clip(corrected, 0, 1) ** 2.2
        total += weight
        print(name, "visible", np.count_nonzero(weight > 0.01))
    colors = (rgb / np.maximum(total[:, None], 1e-6)) ** (1 / 2.2)
    confidence = ramp(total / 0.4)
    if direct is not None:
        strength = detail * (1 - 0.40 * ramp((y - 1.595) / 0.005))
        colors += (direct - colors) * strength[:, None]
        confidence += (1 - confidence) * strength
    return colors, confidence


UV_SIZE = 1024


def uv_samples(mesh, result):
    size = UV_SIZE
    # UV の折り返しはループごとに扱う。表側から最初に見える肌だけを対象にする。
    uv = np.empty((len(mesh.loops), 2), "f")
    mesh.uv_layers.active.data.foreach_get("uv", uv.ravel())
    loops = np.empty(len(uv), np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    tris = np.array([tri.loops[:] for tri in mesh.loop_triangles])
    xyz = result[loops]
    valid = (xyz[:, 2] > 0.04) & (xyz[:, 1] > 1.446) & (xyz[:, 1] < 1.68)
    faces_uv = tris[valid[tris].all(1)]
    # 原画の顔幅に合わせて UV 上を細かく標本化し、三角形上で対応を取り直す。
    space = BVHTree.FromPolygons(
        np.column_stack([uv, xyz[:, 2]]), faces_uv, all_triangles=True
    )
    rows, cols = np.mgrid[144:876, 108:916]
    coords = np.column_stack(
        [
            ((cols + 0.5) / size).ravel(),
            ((rows + 0.5) / size).ravel(),
            np.ones(rows.size),
        ]
    )
    hits = [space.ray_cast(p, (0, 0, -1)) for p in coords]
    use = np.array([h[2] is not None for h in hits])
    idx = faces_uv[[h[2] for h in hits if h[2] is not None]]
    a, b, c = uv[idx].transpose(1, 0, 2)
    coeff = np.linalg.solve(
        np.stack([b - a, c - a], axis=2), (coords[use, :2] - a)[:, :, None]
    )[:, :, 0]
    bary = np.column_stack([1 - coeff.sum(1), coeff])
    pos = np.sum(xyz[idx] * bary[:, :, None], axis=1)
    return pos, idx, bary, rows.ravel()[use], cols.ravel()[use]


def bake(folder, path, mesh, result, target, surface, faces, tree):
    size = UV_SIZE
    pos, _, _, rows, cols = uv_samples(mesh, result)
    x, y, z = pos.T
    eye = np.exp(-(((abs(x) - 0.032) / 0.024) ** 4) - ((y - 1.588) / 0.016) ** 2)
    alpha = (
        ramp((y - 1.47) / 0.022)
        * ramp((1.599 - y) / 0.024)
        * ramp((z - 0.064) / 0.041)
        * (1 - eye)
    )
    # まぶた・眉・鼻孔の影を肌に二重に焼かない。
    nose = np.exp(-(((y - 1.541) / 0.009) ** 2) - (x / 0.020) ** 4)
    alpha *= 1 - 0.88 * nose
    if len(person["smile"]) == 3:
        alpha *= 1 - 0.92 * np.exp(
            -(((abs(x) - 0.028) / 0.013) ** 2) - ((y - 1.528) / 0.019) ** 2
        )
    detail = None
    if "mouth_anchors" in person["fit"]:
        # 三方向の笑みに共通する口角は残す。上下の唇を中立面の同じ一点に
        # 吸い付けないよう、正面の表情へ合わせた領域は直接そのカメラで投影する。
        lip = (
            ramp((0.041 - abs(x)) / 0.010)
            * ramp((0.023 - abs(y - 1.517)) / 0.009)
            * ramp((z - 0.100) / 0.022)
        )
        socket = (
            ramp((0.031 - abs(abs(x) - 0.032)) / 0.010)
            * ramp((0.024 - abs(y - 1.589)) / 0.010)
            * ramp((z - 0.097) / 0.020)
        )
        opening = np.exp(
            -(((abs(x) - 0.032) / 0.016) ** 4) - ((y - 1.584) / 0.007) ** 4
        )
        detail = np.maximum(lip, socket * (1 - opening))
        alpha = np.maximum(alpha, detail)
    active = alpha > 0.001
    colors, confidence = image_colors(
        folder,
        path,
        pos[active],
        target,
        surface,
        faces,
        tree,
        None if detail is None else detail[active],
    )
    # 落ちる光は Cycles に任せ、肌の色差だけを緩やかに残す。
    lut = np.zeros((size, size, 4), "f")
    weight = alpha[active] * confidence * 0.84
    lut[rows[active], cols[active]] = np.column_stack(
        [weight[:, None] * colors, weight]
    )
    # 視線が輪郭をかすめるところの信頼度を数画素でなじませる。
    for axis in (0, 1, 0, 1):
        lut = (np.roll(lut, 1, axis) + 2 * lut + np.roll(lut, -1, axis)) * 0.25
    mat = bpy.data.materials["Skin"]
    old = bpy.data.images["Complexion"]
    w, h = old.size
    data = np.empty((h, w, 4), "f")
    old.pixels.foreach_get(data.ravel())

    for top in range(0, h, 128):
        y, x = np.mgrid[top : min(top + 128, h), :w]
        layer = bilinear(lut, (x + 0.5) * size / w - 0.5, (y + 0.5) * size / h - 0.5)
        part = data[top : top + 128, :, :3]
        # 額や顎へ抜ける境界でも下地の明るさを合わせ、首との境目で徐々に戻す。
        height = 1.405 + 0.310 * (y + 0.5) / h
        u = abs((x + 0.5) / w - 0.5) * 0.210
        mask = (
            ramp((height - 1.458) / 0.06)
            * ramp((0.085 - u) / 0.040)
            * ramp((1.692 - height) / 0.033)
        )
        part *= 1 - mask[:, :, None] * np.array([0.079, 0.118, 0.143])
        # 顎の下では同じUVを頬の外縁と首が分け合う。投影の切れ目をまたいで
        # 元絵の背景や顎の暗い縁を首へ持ち込まない。
        jaw = (
            ramp((1.535 - height) / 0.056)
            * ramp((height - 1.432) / 0.037)
            * ramp((u - 0.022) / 0.023)
        )
        blend = ramp((0.08 - u) / 0.016) * jaw
        base = np.array([0.863, 0.661, 0.534]) * (
            1 - mask[:, :, None] * np.array([0.079, 0.118, 0.143])
        )
        part[:] = part * (1 - layer[:, :, 3:]) + layer[:, :, :3]
        if "mouth_anchors" in person["fit"]:
            blend *= 1 - ramp((0.036 - abs(height - 1.514)) / 0.020) * ramp(
                (0.044 - u) / 0.02
            )
        part[:] += (base - part) * blend[:, :, None] * 0.90
    fresh = texture("Neutral", data[:, :, :3])
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image == old:
            n.image = fresh
