"""主人公の最終調整。寸法は中立姿勢の mm、頂点番号・重みと UV は維持する。"""

from itertools import pairwise

import bpy
import numpy as np
from complexion import HEIGHT, ORIGIN, WIDTH, bilinear
from mathutils.bvhtree import BVHTree
from study.check_ears import overlaps
from study.settings import person
from study.transfer import assign, coordinates, ramp


def colors(mesh):
    data = mesh.color_attributes["Color"].data
    tint = np.empty((len(data), 4), "f")
    data.foreach_get("color", tint.ravel())
    return tint


def ear(mesh, points, tint, strength=None):
    if strength is None:
        strength = person["fit"]["ear"]
    # 元の耳は耳輪から耳珠までが一枚の斜面になっている。外周は残して
    # 奥行きを耳の表裏まとめて変え、折り返した面同士が交差するのを避ける。
    x, y, z = points.T
    u = abs(x)
    mask = (
        ramp((u - 64) / 10)
        * ramp((y - 1528) / 13)
        * ramp((1612 - y) / 15)
        * ramp((z - 6) / 12)
        * ramp((73 - z) / 15)
    )

    def spot(z0, y0, w, h):
        return np.exp(-(((z - z0) / w) ** 2) - ((y - y0) / h) ** 2)

    def ridge(nodes, width):
        d2 = np.full(len(x), 1e5)
        for (a, b), (c, d) in pairwise(nodes):
            t = np.clip(
                ((z - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2),
                0,
                1,
            )
            d2 = np.minimum(d2, (z - a - t * (c - a)) ** 2 + (y - b - t * (d - b)) ** 2)
        return np.exp(-d2 / width**2)

    helix = ridge(
        [
            (26, 1558),
            (22, 1564),
            (20, 1574),
            (21, 1584),
            (25, 1590),
            (31, 1593),
            (37, 1593),
            (43, 1590),
            (47, 1586),
            (49, 1580),
            (48, 1576),
            (41, 1572),
        ],
        2.65,
    )
    fold = ridge(
        [
            (28, 1561),
            (25, 1570),
            (25, 1581),
            (28, 1586),
            (33, 1589),
            (39, 1588),
            (44, 1584),
        ],
        2.4,
    )
    anti = ridge(
        [
            (41, 1556),
            (36, 1557),
            (32, 1562),
            (30, 1569),
            (32, 1575),
            (37, 1579),
            (44, 1584),
        ],
        2.45,
    )
    fork = ridge([(31, 1570), (30, 1579), (32, 1585)], 1.85)
    bowl = spot(41, 1565, 9.6, 8.2)
    canal = spot(47.1 - (y - 1564.2) * 0.22, 1564.2, 3.1, 4.63)
    tragus = spot(51.3, 1565.6, 2.8, 4.7)
    notch = spot(46, 1557.3, 4, 2.5)
    recess = spot(38, 1583, 5.1, 4.4)
    depth = (
        2.1 * helix
        - 2.4 * fold
        + 3.35 * anti
        + 1.57 * fork
        - 5.3 * bowl
        - 6.95 * canal
        + 4.65 * tragus
        - 1.5 * notch
        - 3.65 * recess
        + 1.5 * spot(41, 1551, 11, 7)
    )
    # 付け根は動かさず、横顔の幅を詰めて耳垂をわずかに下げる。
    z += mask * ((43 - z) * 0.18 + 1.3)
    y -= mask * (2.0 + 1.7 * ramp((1555 - y) / 12))
    # 対輪の分岐で裏面の三角形が交差しないように、位置ではなく移動量を一度だけならす。
    edges = np.empty((len(mesh.edges), 2), np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    i, j = np.concatenate([edges, edges[:, ::-1]]).T
    offset = np.sign(x) * mask * depth * strength
    neighbors = np.bincount(i, weights=offset[j], minlength=len(x)) / np.maximum(
        1, np.bincount(i, minlength=len(x))
    )
    x += 0.55 * offset + 0.45 * neighbors
    shadow = np.exp(
        -strength * 0.44 * fold
        - 0.64 * bowl
        - 2.57 * canal
        - 0.74 * recess
        - 0.3 * notch
    )
    gain = shadow * (1.0 + 0.28 * helix + 0.33 * anti)
    tint[:, :3] *= 1 + mask[:, None] * (gain[:, None] * [1.0, 0.82, 0.77] - 1)


def lower_lid(points, tint):
    x, y, z = points.T
    u = (abs(x) - 31.5) / 15.5
    zone = np.exp(-(u**4)) * ramp((z - 114) / 13)
    line = 1577.8 + 2.0 * u * u - 0.58 * u
    # ふくらみを下まぶたの縁で止め、涙の縁と角膜の間隔を保つ。
    roll = zone * np.exp(-(((y - line) / 2.6) ** 2)) * ramp((1582 - y) / 2.2)
    hollow = zone * np.exp(-(((y - line + 3.5) / 1.97) ** 2))
    rise, depth, light, shadow = person["skin"]["eyebag"]
    z += rise * roll - depth * hollow
    tint[:, :3] *= (1 + light * roll - shadow * hollow)[:, None]


def brows(fitted):
    # 正面と斜めから両瞳の傾きを除いて採寸した上縁と下縁。
    # 投影の横ずれや笑顔の差を抑えるため、眉尻以外ではほぼ一定の幅を残す。
    measurements = person["brows"]
    knots = measurements["knots"]
    mesh = bpy.data.objects["Brow"].data
    strips = coordinates(mesh).reshape(-1, 5, 2, 3)
    rng = np.random.default_rng(measurements["seed"])
    for sign, key in [(-1, "right"), (1, "left")]:
        high, low = measurements[key]
        mask = strips[:, 0, 0, 0] * sign > 0
        n = mask.sum()
        t = np.linspace(0, 1, 5)
        # 眉頭で立ち上げ、上下から中央へ寝かせる。帯の幅は毛先ほど狭くする。
        across = rng.uniform(0, 1, (n, 1))
        base = 10 + 43 * across
        root = rng.uniform(0, 1, (n, 1))
        run = (2.3 + 4.6 * ramp(across * 3)) * rng.uniform(0.6, 1.2, (n, 1))
        x = base + t * run
        row = root + t * (
            (0.5 - root) * 0.64 + 0.50 * (1 - ramp(across * 4)) - 0.22 * across
        )
        y = (
            1585
            + np.interp(x, knots, low)
            + (np.interp(x, knots, high) - np.interp(x, knots, low)) * row
        )
        y += rng.normal(0, 0.46, (n, 1)) + 0.43 * np.sin(t * np.pi)
        thick = rng.uniform(0.076, 0.138, (n, 1)) * (1 - 0.84 * t)
        if "spread" in measurements:
            y += (root - 0.5) * measurements["spread"]
            thick *= 1.16
        strips[mask, :, :, 0] = sign * x[:, :, None] * 0.001
        strips[mask, :, :, 1] = (
            y[:, :, None] + thick[:, :, None] * [-0.5, 0.5]
        ) * 0.001
    v = strips.reshape(-1, 3)
    for i, (x, y, _) in enumerate(v):
        hit = fitted.ray_cast((x, y, 0.25), (0, 0, -1))[0]
        if hit:
            v[i, 2] = hit.z + 0.00014 + 0.00029 * np.sin(np.pi * ((i // 2) % 5) / 4)
    assign(mesh, v)
    bs = bpy.data.objects["Brow"].active_material.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*measurements["color"], 1)


def albedo():
    image = bpy.data.images["Complexion"]
    w, h = image.size
    rgba = np.empty((h, w, 4), "f")
    image.pixels.foreach_get(rgba.ravel())
    # 投影に残った照明は、線形に戻してから肌だけで平滑化して見積もる。
    # 唇や髪の色を光と取り違えないように、赤みの強い所と暗い画素は除く。
    rgb = rgba[:, :, :3]
    linear = np.where(rgb < 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    stride = 12
    small = linear.reshape(h // stride, stride, w // stride, stride, 3).mean((1, 3))
    valid = ramp((small[:, :, 0] - 0.18) / 0.17) * ramp((small[:, :, 1] - 0.10) / 0.09)
    valid *= ramp((small[:, :, 1] - 0.26 * small[:, :, 0]) / 0.052)
    light = np.dstack([small * valid[:, :, None], valid])
    for radius in (1, 2, 4, 8, 12):
        for axis in (0, 1):
            light = (
                np.roll(light, -radius, axis) + 2 * light + np.roll(light, radius, axis)
            ) * 0.25
    for top in range(0, h, 128):
        i, j = np.mgrid[top : min(h, top + 128), :w]
        height = 1000 * (ORIGIN + HEIGHT * (i + 0.5) / h)
        x = abs((j + 0.5) / w - 0.5) * WIDTH * 1000
        patch = linear[top : top + 128]
        level = bilinear(light, (j + 0.5) / stride - 0.5, (i + 0.5) / stride - 0.5)
        illumination = level[:, :, :3] / np.maximum(level[:, :, 3:], 0.02)
        # 用意された白色照明の額、左右の頬、首の中央値を基準にした反射色。
        target = np.array(person["skin"]["albedo"])
        neck = ramp((1480 - height) / 30)
        forehead = ramp((height - 1580) / 34)
        target = target * (
            1
            + neck[:, :, None] * person["skin"]["neck"]
            - forehead[:, :, None] * person["skin"]["forehead"]
        )
        # 光のむらを除いた後で、唇の赤みと口のまわりの青みを戻す。
        lift = person["fit"].get("smile_lift", 0)
        center = 1515 + lift * ((x / 22) ** 2 - 0.5)
        lip = ramp((26 - x) / 10) * np.exp(-(((height - center) / 7) ** 2))
        if "mouth_anchors" in person["fit"]:
            # 唇の赤と肌の比を、光を除いた後でも境界の目安にする。
            red = (patch[:, :, 0] / np.maximum(patch[:, :, 1], 0.01)) / (
                illumination[:, :, 0] / np.maximum(illumination[:, :, 1], 0.01)
            )
            pigment = (
                ramp((red - 1.03) / 0.36)
                * ramp((28 - x) / 7)
                * ramp((18 - abs(height - 1510)) / 6)
            )
            lip = np.maximum(0.56 * lip, pigment)
        stubble = (
            np.exp(-(((height - 1501) / 33) ** 2)) * ramp((52 - x) / 26) * (1 - lip)
        )
        cheek = np.exp(-(((x - 41) / 23) ** 2) - ((height - 1558) / 17) ** 2)
        target = target * (
            1
            - lip[:, :, None] * person["skin"].get("lip", [0.04, 0.27, 0.13])
            - stubble[:, :, None] * person["skin"]["stubble"]
            + cheek[:, :, None] * person["skin"]["cheek"]
        )
        ratio = patch / np.maximum(illumination, 0.10)
        amount = (
            ramp((height - 1405) / 14)
            * ramp((1705 - height) / 42)
            * ramp((100 - x) / 14)
        )
        amount *= ramp((level[:, :, 3] - 0.08) / 0.46)
        # 手は別の光の下でも服の袖とつながるよう、手専用の予約領域は触らない。
        amount[(j / w < 0.12) & (i / h > 0.88)] = 0
        # こめかみにかかる毛を肌の色として残さない。立体の毛束の下には近くの地色を使う。
        if "temple_clean" in person["skin"]:
            clear = np.exp(-(((x - 52) / 14) ** 4) - ((height - 1580) / 14) ** 4)
            ratio += (1 - ratio) * (clear * person["skin"]["temple_clean"])[:, :, None]
        if "midtone" in person["skin"]:
            # 照明を除いた局所の色の差だけを使う。目の下から鼻筋までを残し、
            # 唇やまつ毛の暗さ、こめかみに映り込む髪は強めない。
            mid = ramp((height - 1534) / 16) * ramp((1594 - height) / 12)
            mid *= ramp((55 - x) / 14)
            ratio += (
                person["skin"]["midtone"]
                * mid[:, :, None]
                * np.clip(ratio - 1, -0.32, 0.24)
            )
        if pigment := person["brows"].get("pigment"):
            # 毛の隙間と、遠距離で眉を間引いたときにも下地の暗さを残す。
            brows = person["brows"]
            upper, lower = np.mean([brows[key] for key in ("left", "right")], axis=0)
            center = np.interp(x, brows["knots"], (upper + lower) * 0.5) + 1585
            span = np.interp(x, brows["knots"], (upper - lower) * 0.51)
            brow = np.exp(-(((height - center) / np.maximum(1.0, span)) ** 2))
            brow *= ramp((x - 11) / 7) * ramp((60 - x) / 10)
            target *= 1 - brow[:, :, None] * pigment
        if shadow := person["skin"].get("malar"):
            # 目から口へ向かう途中の頬骨の下。正面照明で失う陰を反射色に少し残す。
            hollow = np.exp(
                -(((x - 48) / 14) ** 2) - ((height - 1532 - 0.36 * (x - 42)) / 12) ** 2
            )
            target *= 1 - shadow * hollow[:, :, None]
        balance = target * ratio
        if "throat_shadow" in person["skin"]:
            # 赤の飽和で頬の起伏が消える。白色点に近い画素の明度を
            # 色相を変えずになだらかに圧縮し、照明の強さは描画時に決める。
            peak = balance.max(axis=2, keepdims=True)
            over = np.maximum(0, peak - 0.78)
            balance *= (peak - over + 0.22 * over / (0.22 + over)) / np.maximum(
                peak, 1e-6
            )
        patch += (balance - patch) * amount[:, :, None]
        # 刈り上げの下毛まで肌と同じ比率で明るくしない。耳輪の上で
        # 下毛を徐々に濃くして、カードの端と地肌が接する場所を減らす。
        temple = (
            ramp((x - 64) / 11)
            * ramp((97 - x) / 9)
            * ramp((height - 1590) / 22)
            * ramp((1678 - height) / 30)
        )
        patch *= 1 - temple[:, :, None] * [0.61, 0.43, 0.28]
    linear = np.clip(linear, 0, 1)
    rgb[:] = np.where(
        linear < 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055
    )
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()


def eyeliner(rows, width):
    """まつ毛を角膜や転写後の肌に埋めず、目頭から目尻へ根元を太くする。"""
    trees = []
    for name in ("Skin", "Lid", "Cornea", "Eye"):
        mesh = bpy.data.objects[name].data
        trees.append(
            BVHTree.FromPolygons(
                coordinates(mesh), [tuple(p.vertices) for p in mesh.polygons]
            )
        )
    for side in rows:
        edge = side[:159].reshape(3, 53, 3)
        t = np.linspace(0, 1, 53)
        roots = edge[0].copy()
        thickness = width * np.sin(np.pi * t) ** 0.48 * (0.7 + 0.66 * t)
        for i in range(3):
            edge[i, :, 1] = roots[:, 1] + thickness * (i / 2 - 0.19)
            edge[i, :, 2] = roots[:, 2] + 0.00033
            edge[i, :, 0] += np.sign(roots[:, 0]) * 0.0031 * t**5 * i / 2
            for p in edge[i]:
                for tree in trees:
                    hit = tree.ray_cast((p[0], p[1], 0.24), (0, 0, -1))[0]
                    if hit:
                        p[2] = max(p[2], hit.z + 0.00026)
        hairs = side[159 : 159 + 930].reshape(93, 5, 2, 3)
        root = hairs[:, 0].mean(axis=1)
        centers = hairs.mean(axis=2, keepdims=True)
        hairs += (hairs - centers) * 0.51
        u = np.interp(abs(root[:, 0]), abs(edge[0, :, 0]), t)
        edge_points = np.stack(
            [np.interp(u, t, edge[1, :, axis]) for axis in range(3)], axis=-1
        )
        hairs += (edge_points - root)[:, None, None, :]
        hairs[:, :, :, 0] += (
            np.sign(root[:, 0])[:, None, None]
            * u[:, None, None] ** 2
            * 0.002
            * np.linspace(0, 1, 5)[None, :, None]
        )


def finish():
    for name in ["Skin", "Lid"]:
        mesh = bpy.data.objects[name].data
        v = coordinates(mesh) * 1000
        tint = colors(mesh)
        if name == "Skin":
            ear(mesh, v, tint)
            # 顎下の影が地色に二重にかかっていた。首の付け根を残して浅くする。
            x, y, z = v.T
            neck = ramp((y - 1397) / 25) * ramp((1485 - y) / 27) * ramp((z - 7) / 44)
            tint[:, :3] += np.maximum(0, 0.99 - tint[:, :3]) * neck[:, None] * 0.94
            # 正面では小鼻の外端を少し上げ、鼻先は残す。頬骨は頬の側面でなだらかに戻す。
            wing = np.exp(-(((abs(x) - 15) / 8) ** 2) - ((y - 1543) / 8) ** 2) * ramp(
                (z - 124) / 13
            )
            cheek = np.exp(
                -(((abs(x) - 52) / 16) ** 2) - ((y - 1559) / 15) ** 2
            ) * ramp((z - 81) / 17)
            x += np.sign(x) * (
                person["fit"]["wing"] * wing - person["fit"]["cheek"] * cheek
            )
            y += wing * 1.47 * (person["fit"]["wing"] / 0.97)
            z += cheek * 1.46 * (person["fit"]["cheek"] / 1.15)
            # 中立の頭に口を閉じた笑みを戻す。口角の高さを唇の色にも反映する。
            lift = person["fit"].get("smile_lift", 0)
            lip = np.exp(-(((abs(x) - 21) / 12) ** 2) - ((y - 1516) / 9) ** 2)
            apple = np.exp(-(((abs(x) - 37) / 21) ** 2) - ((y - 1550) / 16) ** 2)
            apple *= person["fit"].get("cheek_lift", 1)
            y += lift * (lip + 0.61 * apple) * ramp((z - 95) / 25)
            z += lift * (0.66 * apple - 0.35 * lip) * ramp((z - 95) / 25)
            if "jaw" in person["skin"]:
                # 白い襟の手前で、顎下に隠れる首だけ照り返しを抑える。
                throat = (
                    ramp((1512 - y) / 32) * ramp((y - 1410) / 32) * ramp((116 - z) / 29)
                )
                tint[:, :3] *= (
                    1 - person["skin"].get("throat_shadow", 0.56) * throat[:, None]
                )
                # 頬に合わせた光の補正が顎の下や口角の影まで赤くしないようにする。
                lower = ramp((1542 - y) / 28) * ramp((y - 1450) / 30)
                # 唇と周囲の明暗差は残す。
                lower *= 1 - 0.54 * np.exp(-((x / 25) ** 4) - ((y - 1515) / 9) ** 2)
                tint[:, :3] *= 1 + lower[:, None] * person["skin"]["jaw"]
            if "occlusion" in person["skin"]:
                from study.ambient import ambient

                ambient(mesh, v / 1000, tint, person["skin"]["occlusion"])
        elif "sclera" in person["skin"]:
            # features.py の左右・上下の順。まつ毛の根元の2列を落とし、目頭側へぼかす。
            upper = tint.reshape(2, 2, 19, 53, 4)[:, 0, :, :, :3]
            cover = np.sin(np.linspace(0, np.pi, 53)) ** 0.55
            upper[:, :3] *= (
                1
                - np.array([0.94, 0.78, 0.38])[None, :, None, None]
                * cover[None, None, :, None]
            )
            upper[:, 15:] *= 1 - 0.8 * cover[None, None, :, None]
            if "mouth_anchors" in person["fit"]:
                # 写真から読んだ上まぶたの線を、明るい涙の縁と分けて残す。
                upper[:, :3] *= np.array([0.14, 0.29, 0.68])[None, :, None, None]
        lower_lid(v, tint)
        # 上まぶたの弧に沿った浅い二重の折れ目。
        fold = person["fit"].get("fold", 0)
        if fold:
            x, y, z = v.T
            u = (abs(x) - 32) / 16
            line = 1594.1 - 5.1 * u**2 + 1.4 * u
            crease = np.exp(-(((y - line) / 1.1) ** 2) - u**4) * ramp((z - 106) / 19)
            z -= fold * crease
            tint[:, :3] *= 1 - fold * crease[:, None]
        # 密集する眉の根元を薄く落とし、隙間から地肌だけが明るく見えるのを防ぐ。
        x, y, z = v.T
        u = abs(x)
        axis = np.interp(u, person["brows"]["shadeX"], person["brows"]["shade"])
        width = 3.5 - ramp((u - 44) / 14) * 1.73
        if "mouth_anchors" in person["fit"]:
            bounds = np.mean(
                [person["brows"][side] for side in ("right", "left")], axis=0
            )
            width = np.interp(u, person["brows"]["knots"], bounds[0] - bounds[1]) * 0.45
        brow = (
            np.exp(-(((y - axis) / width) ** 2))
            * ramp((u - 9) / 11)
            * ramp((58 - u) / 13)
            * ramp((z - 100) / 17)
        )
        # 眉の地色を画像に持つときは頂点の広い影を重ね過ぎない。
        shade = 0.28 if "pigment" in person["brows"] else 0.61
        tint[:, :3] *= 1 - shade * brow[:, None]
        mesh.color_attributes["Color"].data.foreach_set("color", tint.ravel())
        assign(mesh, v / 1000)
    if "lash" in person["fit"]:
        # features.py の左右の順。上の縁、上まつ毛、下まつ毛の順に並ぶ。
        lashes = bpy.data.objects["Lash"].data
        rows = coordinates(lashes).reshape(2, -1, 3)
        for side in rows:
            edge = side[:159].reshape(3, 53, 3)
            edge[:, :, 2] += 0.00028
            edge[1:, :, 1] += np.array([0.00016, 0.00034])[:, None]
            fans = side[159 : 159 + 31 * 3 * 10].reshape(93, 5, 2, 3)
            center = fans.mean(axis=2, keepdims=True)
            fans += (fans - center) * 0.82
            t = np.linspace(0, 1, 5)[None, :, None]
            fans[:, :, :, 2] += 0.00032 + 0.0005 * t
            fans[:, :, :, 1] += (
                person["fit"]["lash"]
                * t**2
                * (0.73 + 0.27 * np.cos(1.33 * np.arange(93)))[:, None, None]
            )
        if width := person["fit"].get("liner"):
            eyeliner(rows, width)
            bs = bpy.data.objects["Lash"].active_material.node_tree.nodes[
                "Principled BSDF"
            ]
            bs.inputs["Base Color"].default_value = (0.006, 0.003, 0.004, 1.0)
        assign(lashes, rows.reshape(-1, 3))
    mesh = bpy.data.objects["Skin"].data
    fitted = BVHTree.FromPolygons(
        coordinates(mesh), [tuple(p.vertices) for p in mesh.polygons]
    )
    if overlaps(mesh, coordinates(mesh)):
        raise ValueError("耳の仕上げで交差が発生しました。fit.ear を調整してください")
    brows(fitted)
    albedo()
