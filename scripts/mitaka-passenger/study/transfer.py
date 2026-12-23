"""既存の頭部の接続と UV を残し、中立形状と撮影時の対応を使う。"""

import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


from study.check_ears import safe_transfer
from study.settings import person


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
    # 変形後の顎や髪から再計算せず、法線の転写でも同じ変換を使う。
    bpy.context.scene["flame_transform"] = [float(scale), *offset.tolist()]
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
            * ramp((1.62 - y) / 0.035)
            * ramp((y - 1.522) / 0.017)
            * ramp((0.074 - z) / 0.017)
            * ramp((z - 0.005) / 0.019)
        )
        # 耳垂は耳輪の下で内側に回る。外側の端を直線で切らない。
        weight *= 0.80 * ramp((y - 1.532) / 0.027)
        result += (ear - result) * weight[:, None]
    # 正面の両耳幅は瞳間距離の約3倍。耳輪だけを内側へ、少し後ろへ寝かせる。
    u, h, d = result.T
    outer = (
        ramp((abs(u) - 0.071) / 0.031)
        * ramp((1.621 - h) / 0.032)
        * ramp((h - 1.521) / 0.023)
        * ramp((0.084 - d) / 0.023)
    )
    result[:, 0] -= np.sign(x) * outer * np.where(x < 0, 0.010, 0.0078)
    result[:, 2] -= outer * 0.008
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
    # 口腔を避けて弱めた変位が下唇の下で輪状に残る。周囲の曲率を局所的に
    # 当てはめ、くぼみの段差だけをなじませる。唇と顎先は範囲から外す。
    x, y, z = result.T
    u = x / 0.009
    h = (y - 1.500) / 0.005
    r = np.hypot(u, h)
    nearby = (r < 1.32) & (z > 0.138)
    basis = np.column_stack((np.ones(len(u)), u, h, u * h, u * u, h * h, h**3))
    coeff = np.linalg.lstsq(basis[nearby], z[nearby], rcond=None)[0]
    z[nearby] += ramp((1.21 - r[nearby]) / 0.74) * (basis[nearby] @ coeff - z[nearby])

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


def open_lids(points):
    # 転写後に瞳の上で測ると、まつげと涙の縁を除いた開口は約 5.7 mm。
    # 目頭と目尻を残し、上まぶた側を多めに開く。角膜も肌も同じ座標変換を使う。
    x, y, z = points.T
    across = (abs(x) - 0.032) / 0.016
    vertical = (y - 1.585) / 0.011
    area = np.exp(-(across**4 + vertical**4)) * ramp((z - 0.10) / 0.023)
    # 目尻側を少し下げ、眉弓の下でも左右の瞳が同じだけ見えるようにする。
    y += area * (0.00065 + person["fit"]["opening"] * (y - 1.585) - 0.00069 * across)
    # 虹彩の中心は固定し、目頭と目尻を同時に広げる。眼球と肌の境に隙間を残さない。
    if "eye_width" in person["fit"]:
        zone = np.exp(-((across / 1.32) ** 6 + vertical**4)) * ramp((z - 0.10) / 0.023)
        x += np.sign(x) * (abs(x) - 0.032) * (person["fit"]["eye_width"] - 1) * zone
    # 虹彩の中心と下まぶたを保って上側だけを下げる。
    y -= (
        area
        * ramp((y - 1.585) / 0.0035)
        * person["fit"].get("upper_drop_mm", 0)
        * 0.001
    )
    return points


def brows(points, fitted):
    # 元の帯の頂点数・順番を維持しながら、眉頭は斜め上、眉尻は外へ流す。
    from eye_shape import load_eyes

    shapes = load_eyes(person["eyes"])
    rng = np.random.default_rng(11)
    hair = points.reshape(-1, 5, 2, 3)
    for sign, shape in shapes.items():
        mask = sign * hair[:, 0, 0, 0] > 0
        fibers = hair[mask]
        count = len(fibers)
        start = np.clip((abs(fibers[:, 0, :, 0].mean(1)) - 0.014) / 0.041, 0, 1)
        # 低偏差の列で上下にも根を分散し、中央を厚く両端を細くする。
        phase = np.arange(count) * 0.61803398875 % 1 - 0.5
        u = np.linspace(0, 1, 5)
        # 眉尻をこめかみまで引き延ばさず、内側は立った短い毛を残す。
        raw = abs(fibers[:, :, :, 0].mean(2))
        x = 0.013 + (raw - 0.013) * 0.904 + rng.normal(0, 0.0005, (count, 1))
        fibers[:, :, :, 0] = sign * x[:, :, None]
        mm = x * 1000
        center = (shape.arch(mm) + shape.base(mm)) * 0.5
        width = (
            np.clip(shape.arch(mm) - shape.base(mm), 3, 7)
            * np.sin(np.pi * np.clip((mm - 11) / 49, 0, 1)) ** 0.46
        )
        rise = (2.7 - 3.6 * start + rng.normal(0, 0.86, count))[:, None]
        y = (
            1584.3
            + center
            + phase[:, None] * width * 0.73
            + rng.normal(0, 0.44, (count, 1))
            + rise * (u - 0.5)
            + 0.4 * np.sin(np.pi * u)
        ) * 0.001
        thickness = rng.uniform(0.000065, 0.00013, (count, 1)) * (1 - 0.9 * u)
        fibers[:, :, :, 1] = y[:, :, None] + thickness[:, :, None] * np.array(
            [-0.5, 0.5]
        )
        hair[mask] = fibers
    for i, (x, y, z) in enumerate(points):
        hit = fitted.ray_cast((x, y, 0.24), (0, 0, -1))[0]
        if hit:
            points[i, 2] = (
                hit.z + 0.00016 + 0.00029 * np.sin(np.pi * ((i // 2) % 5) / 4)
            )
    return points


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
    align = open_lids
    if "mouth_anchors" in person["fit"]:
        from study.expression import lid_transfer

        grid = coarse(coordinates(bpy.data.objects["Eye"].data)).reshape(2, 87, 27, 3)
        align = lid_transfer(grid, folder, bpy.context.scene["flame_transform"], person)
    result = align(deform(mesh, tree, target))
    result = safe_transfer(mesh, coordinates(mesh), result)
    expression = None
    if anchors := person["fit"].get("mouth_anchors"):
        from study.expression import mouth_transfer

        expression = mouth_transfer(
            result,
            folder,
            bpy.context.scene["flame_transform"],
            anchors,
            person["fit"].get("mouth_scale", 1),
        )
        result = expression(result)
    assign(mesh, result)
    fitted = BVHTree.FromPolygons(result, [tuple(p.vertices) for p in mesh.polygons])
    # 旧モデルには首まで下毛の色が焼き込まれている。新しい境界の両側で、
    # 元の頬・耳の陰から短い毛が透ける下地、密な部分の色へ連続的につなぐ。
    from study.groom import boundary

    tint = mesh.color_attributes["Color"].data
    for i in np.flatnonzero(result[:, 1] > 1.441):
        x, y, z = result[i] - [0, 1.606, 0.036]
        a = abs(np.arctan2(x, z))
        back = ramp((a - 1.7) / 0.44)
        side = ramp((a - 0.81) / 0.3)
        blend = max(ramp((y + 0.021) / 0.026), side * ramp((y + 0.165) / 0.047))
        if blend == 0:
            continue
        d = np.arctan2(y, np.hypot(x, z)) - boundary(
            np.arctan2(x, z), person["hair"]["style"] == "raised"
        )
        front_of_ear = ramp((1.40 - a) / 0.15)
        fade = ramp(
            (d + 0.01)
            / (0.115 + 0.235 * side + 0.195 * back - 0.125 * side * front_of_ear)
        )
        fade *= 1 - 0.19 * side * ramp((0.037 - y) / 0.04)
        if person["hair"]["style"] == "fringe":
            # 長い毛で覆われる側頭部は、カードの隙間から刈り上げの地肌を出さない。
            fade = max(fade, ramp((d + 0.055) / 0.18) * ramp((a - 0.45) / 0.50))
        old = np.array(tint[i].color[:3])
        base = 1 - side * ramp((0.044 - y) / 0.09) * np.array([0.13, 0.17, 0.18])
        shade = base * (1 - fade) + np.array([0.033, 0.026, 0.022]) * fade
        # 耳輪のくぼみには陰を残す。
        ear = ramp((abs(x) - 0.071) / 0.012) * ramp((0.0 - y) / 0.021)
        shade += (np.maximum(0.44, old) - shade) * ear * (1 - fade) * 0.58
        tint[i].color = (*(old + (shade - old) * blend), 1)
    for name in ("Eye", "Lid", "Cornea", "Lash", "Tear", "Brow", "OralShadow"):
        feature = bpy.data.objects[name].data
        v = coordinates(feature)
        q = align(coarse(v))
        if name == "OralShadow" and expression:
            q = expression(q)
        if name == "Eye":
            # 虹彩の茶と暗い瞳孔が照明の下でも分かれるよう、虹彩の明るい部分だけを戻す。
            for color in feature.color_attributes["Color"].data:
                r, g, b, a = color.color
                if r > 1.45 * g and r > 0.012:
                    color.color = (r * 1.42, g * 1.35, b * 1.31, a)
        if name == "Brow":
            q = brows(q, fitted)
            mat = bpy.data.objects[name].active_material.node_tree.nodes[
                "Principled BSDF"
            ]
            mat.inputs["Base Color"].default_value = (0.096, 0.073, 0.064, 1)
        if name == "Lid":
            # 端に近いほど頬の位置・明るさ・法線へ寄せ、まぶたの縁は残す。
            from mathutils import Vector

            normals = []
            for i, (x, y, z) in enumerate(q):
                weight = ramp((abs(y - 1.585) - 0.0044) / 0.0035)
                hit, n, _, _ = fitted.ray_cast((x, y, 0.24), (0, 0, -1))
                normal = feature.vertices[i].normal
                if hit and hit.z > 0.112:
                    q[i, 2] += weight * (hit.z - 0.00025 - z)
                    c = feature.color_attributes["Color"].data[i]
                    c.color = tuple((1 - weight) * s + weight for s in c.color)
                    normal = normal.lerp(Vector((n.x, -n.z, n.y)), weight).normalized()
                normals.append(normal)
        assign(feature, q)
        if name == "Lid":
            feature.normals_split_custom_set_from_vertices(normals)
    if "--geometry-only" not in args:
        from study.projection import bake

        bake(folder, Path(args[2]), mesh, result, target, surface, faces, tree)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "body.blend"))


if __name__ == "__main__":
    main()
