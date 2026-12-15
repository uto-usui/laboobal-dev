"""評価済みの毛の束を、曲がったカードと固有のアトラスに投影する。"""

import bpy
import numpy as np
from complexion import bilinear
from mathutils.bvhtree import BVHTree
from mesh import Surface, blend, ease, material, texture, xyz
from study.settings import person
from study.transfer import coordinates, nearest, ramp
from study.waves import cheek_lock, envelope, part_lock, smooth_locks

COLS = 64
W, H = 32, 80
# ミップの境界が隣の毛先を拾わないよう、束の上下左右に透明な余白を置く。
PAD = 4


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def clusters(features, indices, count):
    # 根元だけで選ぶと、分け目の反対側の毛まで同じ板に乗る。
    # 根・中間・先端の9次元で分散の大きな方向を順に分ける。
    if count == 1:
        yield indices
        return
    a = features[indices]
    a = a - a.mean(0)
    direction = np.linalg.eigh(a.T @ a)[1][:, -1]
    if direction[np.argmax(abs(direction))] < 0:
        direction = -direction
    left = count // 2
    n = round(len(indices) * left / count)
    order = indices[np.argpartition(a @ direction, n)]
    yield from clusters(features, order[:n], left)
    yield from clusters(features, order[n:], count - left)


def bundles(name, levels):
    obj = bpy.data.objects[name]
    curves = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    guides = np.empty(len(curves.curves), np.int32)
    curves.attributes["guide"].data.foreach_get("value", guides)
    count = np.count_nonzero(guides == 0)
    assert np.all(guides == np.arange(len(guides)) // count * count)
    pos = np.empty((len(curves.points), 3), "f")
    curves.position_data.foreach_get("vector", pos.ravel())
    radius = np.empty(len(pos), "f")
    curves.attributes["radius"].data.foreach_get("value", radius)
    pos = (pos[:, [0, 2, 1]] * [1, 1, -1]).reshape(-1, count, 13, 3)
    radius = radius.reshape(-1, count, 13)
    guide = pos.mean(axis=1)
    features = guide[:, [0, 6, 12]].reshape(len(guide), 9)
    # 短い毛を内側に残し、長い輪郭の束は細かく分ける。
    length = np.linalg.norm(np.diff(guide, axis=1), axis=2).sum(axis=1)
    split = round(len(guide) * 0.56)
    for layer, num in enumerate(levels):
        if not num:
            continue
        ids = np.arange(len(guide))
        if name == "Crop":
            order = np.argsort(length)
            ids = order[:split] if layer == 0 else order[split:]
        for members in clusters(features, ids, num):
            yield (
                layer,
                pos[members].reshape(-1, 13, 3),
                radius[members].reshape(-1, 13),
            )


def frame(paths):
    center = paths.mean(0)
    tangent = unit(np.gradient(center, axis=0))
    # 頭皮の外向きに板を曲げる。根から先へ平行移動してねじれと反転を避ける。
    up = unit((center - [0, 1.604, 0.034]) * [1.1, 0.86, 0.85])
    if person["hair"]["style"] == "waves":
        up = unit(
            (center - [0, 1.604, 0.034])
            * np.stack(
                [
                    np.full(len(center), 1.1),
                    0.86 * ramp((center[:, 1] - 1.45) / 0.16),
                    np.full(len(center), 0.85),
                ],
                axis=1,
            )
        )
    across = unit(np.cross(up, tangent))
    for i in range(1, len(center)):
        prev = across[i - 1]
        projected = unit(prev - tangent[i] * (tangent[i] @ prev))
        axis = across[i]
        if projected @ axis < 0:
            axis = -axis
        across[i] = unit(0.73 * projected + 0.27 * axis)
    normal = unit(np.cross(tangent, across))
    offset = paths - center
    u = np.sum(offset * across, axis=2)
    depth = np.sum(offset * normal, axis=2)
    width = 2 * np.maximum(0.00135, np.percentile(abs(u), 97, axis=0) + 0.00021)
    width = np.clip(width, 0.0027, 0.021)
    width *= 1 - 0.38 * np.linspace(0, 1, len(width)) ** 3
    width[1:-1] = 0.5 * width[1:-1] + 0.25 * (width[:-2] + width[2:])
    return center, across, normal, up, width, u, depth


def raster(center, width, u, depth, radii, layer, name):
    # 各線と画素の交差を根元から先まで積分する。線の太さは評価後の半径から測る。
    # 1画素より細い線にも被覆量を残し、二値化は描画時のMSAAに任せる。
    length = np.cumsum(np.r_[0, np.linalg.norm(np.diff(center, axis=0), axis=1)])
    axis = np.arange(PAD, H - PAD)
    v = (axis - PAD + 0.5) / (H - 2 * PAD)
    row = v * 12
    i = row.astype(int)
    t = row - i

    def sample(a):
        return a[..., i] * (1 - t) + a[..., i + 1] * t

    span = sample(width)
    col = sample(u) / span + 0.5
    z = sample(depth)
    du = np.gradient(u, axis=1)
    ds = np.maximum(np.gradient(length), 0.00006)
    slope = np.clip(sample(du) / sample(ds), -4, 4)
    dx = slope / np.sqrt(1 + slope * slope)
    thickness = sample(radii) * 2 * (W - 2 * PAD) / span
    x = PAD + col * (W - 2 * PAD) - 0.5
    base = np.floor(x).astype(int)
    image = np.zeros((H, W, 4), "f")
    # 奥の毛にも色を持たせ、密な中心とまばらな境界の明るさを変える。
    tone = np.clip(0.92 + z / 0.028, 0.52, 1.32)
    for step in (-1, 0, 1):
        j = base + step
        hits = np.maximum(0, 1 - abs(x - j)) * thickness
        hits *= np.logical_and(j >= PAD, j < W - PAD)
        idx = (j.clip(0, W - 1) + axis * W).ravel()
        for k, values in enumerate((hits, hits * dx, hits * z, hits * tone)):
            image[:, :, k] += np.bincount(idx, values.ravel(), minlength=W * H).reshape(
                H, W
            )
    coverage = image[:, :, 0]
    mean = image[:, :, 1:] / np.maximum(coverage[:, :, None], 1e-8)
    # 透明画素のRGBも髪色にして、縮小時の黒い縁を防ぐ。
    # 耳や襟足のごく短い毛は根元を地肌にも焼く。板の端が黒い点にならないよう
    # 毛の長さで色と被覆率を連続的に変える。
    short = 1 - ramp((length[-1] - 0.005) / 0.021)
    shift = np.where(coverage > 0, mean[:, :, 2], 0.9)
    pigment = (0.76 + 0.32 * np.sin(np.pi * (np.arange(H) + 0.5) / H))[:, None] * shift
    rgba = np.empty_like(image)
    color = np.array(person["hair"]["cardColor"]) + short * np.array(
        [0.132, 0.100, 0.082]
    )
    rgba[:, :, :3] = pigment[:, :, None] * color
    # 明るい額やもみあげの根元ではベースの色との段差を避ける。
    x, y, z = center[0]
    boundary = ramp((1.657 - y) / 0.035) * ramp((z - 0.02) / 0.05)
    rgba[:, :, :3] += (
        np.exp(-((np.arange(H)[:, None, None] / 22) ** 2))
        * boundary
        * np.array([0.141, 0.096, 0.067])
    )
    envelope = np.clip((np.arange(H) - PAD + 0.5) / 2, 0, 1) * np.clip(
        (H - PAD - np.arange(H) - 0.5) / 6, 0, 1
    )
    envelope *= ramp((np.arange(H) - PAD + 0.5) / (9 + short * 13))
    envelope *= ramp((H - PAD - np.arange(H) - 0.5) / 15)
    # 細い毛は色を薄く、根元と先端の間には切り抜きに十分な被覆率を残す。
    gain = {"Flyaway": 2.15, "Fringe": 1.85, "Mantle": 1.95, "Tips": 0.95}.get(name, 1)
    if layer == 2:
        rgba[:, :, :3] *= 1 + 0.43 * np.linspace(0, 1, H)[:, None, None]
    opacity = 1 - np.exp(-coverage * (1.28, 1.22, 0.88)[layer] * gain)
    opacity = 0.65 * opacity + 0.175 * (
        np.roll(opacity, -1, 1) + np.roll(opacity, 1, 1)
    )
    # 長い束は1画素に入る毛が少ない。下毛を連続させ、毛先と外の遊び毛だけを透かす。
    if person["hair"]["style"] == "waves" and layer != 2 and name != "Crop":
        core = ramp((0.965 - np.arange(H) / H) / 0.17)[:, None]
        middle = np.sin(np.pi * (np.arange(W) + 0.5) / W) ** 3
        opacity += (1 - opacity) * core * middle * (0.32 if name == "Fringe" else 0.60)
    if person["hair"]["style"] == "waves" and name in ("Mantle", "Drape", "Fringe"):
        # 肩口の短い層と長い毛先で、最後に抜ける位置を分ける。
        fade = 0.36 if name == "Mantle" else 0.26
        opacity *= ramp((0.99 - np.arange(H) / H) / fade)[:, None]
    # 帯の直線が見えないよう、縁の数画素で被覆率を連続的に落とす。
    edge = ramp((np.minimum(np.arange(W), W - 1 - np.arange(W)) - PAD + 0.5) / 3)
    rgba[:, :, 3] = opacity * envelope[:, None] * (1 - 0.89 * short) * edge
    field = np.empty_like(image)
    field[:, :, 0] = 0.5 + 0.5 * mean[:, :, 0]
    field[:, :, 1] = 0.5 + 0.5 * np.sqrt(np.maximum(0, 1 - mean[:, :, 0] ** 2))
    field[:, :, 2] = np.clip(0.5 + mean[:, :, 1] / 0.024, 0, 1)
    field[:, :, 3] = np.clip((np.arange(H) - PAD + 0.5) / (H - 2 * PAD), 0, 1)[:, None]
    if person["hair"]["style"] == "waves":
        # 細い毛はまとまって途中で抜ける。耳を覆う下毛の中央は連続したままにする。
        along = np.clip((np.arange(H)[:, None] - PAD) / (H - 2 * PAD), 0, 1)
        across = np.linspace(-1, 1, W)[None, :]
        seed = center[3, 0] * 1453 + center[0, 2] * 672
        s = across + 0.076 * np.sin(along * 7 + seed)
        stripe = np.cos(s * 27 + seed) * np.sin(s * 13 - along * 3)
        tip = ramp((along - 0.54) / 0.29)
        edge = ramp((abs(across) - 0.22) / 0.40)
        rgba[:, :, 3] *= np.clip(
            1 + (0.83 * tip + 0.58 * edge) * stripe - 0.21 * edge, 0, 1.0
        )
        # 緩やかな根元から毛先までの変化を残し、流れと奥行きは近い値をまとめる。
        field[:, :, :3] = np.round(field[:, :, :3] * 20) / 20
    return rgba, field


def undergrowth(groups):
    # 表面に近い短い毛を同じ肌の UV に落とす。面の裏側や手首の UV には描かない。
    skin = bpy.data.objects["Skin"].data
    v = coordinates(skin)
    f = np.array([tri.vertices[:] for tri in skin.loop_triangles])
    loops = np.array([tri.loops[:] for tri in skin.loop_triangles])
    uv = np.empty((len(skin.loops), 2), "f")
    skin.uv_layers.active.data.foreach_get("uv", uv.ravel())
    tree = BVHTree.FromPolygons(v, f, all_triangles=True)
    size = 1024
    area = np.zeros(size * size)
    for points, radii in groups:
        sample = points[:, ::2].reshape(-1, 3)
        radius = radii[:, ::2].ravel()
        hit, i = nearest(tree, sample)
        a, b, c = v[f[i]].transpose(1, 0, 2)
        axes = np.stack([b - a, c - a], axis=1)
        coeff = np.linalg.solve(
            axes @ axes.transpose(0, 2, 1) + np.eye(2) * 1e-15,
            axes @ (hit - a)[:, :, None],
        )[:, :, 0]
        st = np.sum(
            uv[loops[i]] * np.column_stack([1 - coeff.sum(1), coeff])[:, :, None],
            axis=1,
        )
        allowed = (hit[:, 1] > 1.47) & (np.linalg.norm(hit - sample, axis=1) < 0.006)
        allowed &= ~((st[:, 0] < 0.12) & (st[:, 1] > 0.88))
        cols, rows = (np.floor(st[allowed] * size).astype(int) % size).T
        area += np.bincount(
            rows * size + cols, weights=radius[allowed] * 1e4, minlength=size * size
        )
    density = area.reshape(size, size)
    fine = density.copy()
    for axis in (0, 1):
        fine = (np.roll(fine, 1, axis) + 2 * fine + np.roll(fine, -1, axis)) * 0.25
    for radius in [1, 2, 3, 5, 8]:
        for axis in (0, 1):
            density = (
                np.roll(density, radius, axis)
                + 2 * density
                + np.roll(density, -radius, axis)
            ) * 0.25
    # 首筋と耳の後ろを透かすため濃さには上限を設ける。
    opacity = 0.39 * (1 - np.exp(-density * 1.35)) + 0.29 * (1 - np.exp(-fine * 1.1))
    # 分け目はカードを間引いた状態でも根元の影を残す。
    tint = skin.color_attributes["Color"].data
    for i in np.flatnonzero(v[:, 1] > 1.635):
        x, y, z = v[i]
        factor = ramp((y - 1.635) / 0.038) * ramp((0.137 - z) / 0.054)
        tint[i].color = (*((1 - 0.69 * factor) * np.array(tint[i].color[:3])), 1)
    source = bpy.data.images["Neutral"]
    w, h = source.size
    source.colorspace_settings.name = "Non-Color"
    pixels = np.empty((h, w, 4), "f")
    source.pixels.foreach_get(pixels.ravel())
    for top in range(0, h, 128):
        y, x = np.mgrid[top : min(top + 128, h), :w]
        blend = bilinear(
            opacity[:, :, None], (x + 0.5) * size / w - 0.5, (y + 0.5) * size / h - 0.5
        )
        pixels[top : top + 128, :, :3] *= 1 - blend
    source.pixels.foreach_set(pixels.ravel())
    source.update()
    source.pack()


def bake(arm):
    cards = Surface()
    tiles = []
    normals = []
    bundle_ids = []
    # ID 順に下毛、中間、輪郭。頭頂と前髪には長い束を多く割り当てる。
    layout = person["hair"]["cards"]

    short = []
    for name, counts in layout.items():
        if not any(counts):
            continue
        for index, (layer, paths, radii) in enumerate(bundles(name, counts)):
            lock = (
                person["hair"]["style"] == "waves"
                and name == "Fringe"
                and "curtain" in person["hair"]
                and index % 7 in (0, 2)
            )
            split = name == "Fringe" and "envelope" in person["hair"] and index % 7 == 1
            if split:
                lock = True
                paths = part_lock(paths, index, person["hair"]["envelope"])
            elif lock:
                paths = cheek_lock(paths, index, person["hair"])
                radii = radii * (0.19 if index % 7 == 2 else 0.40)
            near = np.linalg.norm(np.diff(paths, axis=1), axis=2).sum(axis=1) < 0.028
            if near.any():
                short.append((paths[near], radii[near]))
            center, across, normal, up, width, u, depth = frame(paths)
            # 束の末端ほど板を細くし、毛の半径も一緒に落として先端の黒い塊を防ぐ。
            taper = person["hair"].get("taper", 0)
            if taper and name != "Nape":
                t = np.linspace(0, 1, len(width))
                scale = 1 - taper * (0.18 + 0.82 * t * t)
                width *= scale
                u *= scale
                radii = radii * scale * (1 - 0.52 * taper * t)
            rgba, field = raster(center, width, u, depth, radii, layer, name)
            if lock:
                # 頬の外に出る短い毛だけを段階的に細くし、束の端を四角く残さない。
                rgba[:, :, 3] *= 1 - 0.79 * ramp(
                    (np.arange(H)[:, None] / H - 0.46) / 0.47
                )
            if rgba[:, :, 3].max() > 0.185:
                if person["hair"]["style"] == "waves":
                    # 表面の細い束だけ少し明るくして流れを見せる。
                    rgba[:, :, :3] *= (
                        1.09 if lock else 1 + 0.036 * np.sign(np.cos(index * 2.37))
                    )
                tiles.append(
                    (layer, center, across, normal, up, width, rgba, field, lock, name)
                )
        print(name, len(tiles), "cards so far")
    if short:
        undergrowth(short)
    rows = (len(tiles) + COLS - 1) // COLS
    atlas = np.zeros((rows * H, COLS * W, 4), "f")
    flow = np.zeros_like(atlas)
    ids = np.ones((rows, COLS, 3), "f")
    tiles.sort(key=lambda tile: tile[0])
    for j, (
        layer,
        center,
        across,
        normal,
        up,
        width,
        rgba,
        field,
        lock,
        name,
    ) in enumerate(tiles):
        y, x = divmod(j, COLS)
        tile = np.s_[y * H : (y + 1) * H, x * W : (x + 1) * W]
        atlas[tile], flow[tile] = rgba, field
        ids[y, x] = [j % 256 / 255, j // 256 / 255, layer / 255]
        for k in range(13):
            for edge in [-1, 0, 1]:
                p = (
                    center[k]
                    + across[k] * width[k] * edge * 0.5
                    - normal[k] * width[k] * edge**2 * 0.053
                )
                uv = (
                    (x * W + PAD + (W - 2 * PAD) * (edge + 1) * 0.5) / (W * COLS),
                    (y * H + PAD + (H - 2 * PAD) * k / 12) / (H * rows),
                )
                weight = {"head": 1}
                if person["hair"]["style"] == "waves" and not lock:
                    # 束の中心だけでなく左右の端にも襟からの間隔を取る。
                    axis = p[[0, 2]] - [0, 0.023]
                    length = np.linalg.norm(axis)
                    clearance = 0.098 * ease((1.54 - p[1]) / 0.043)
                    if length < clearance:
                        p[[0, 2]] += axis * (clearance / max(length, 1e-6) - 1)
                    # 前髪の内側は胸の丸みに、真横の短い層は肩の縫い目に沿わせる。
                    if center[-1, 1] < 1.398 and center[-1, 2] > 0.065:
                        front = 0.164 - 0.048 * ease((abs(p[0]) - 0.049) / 0.090)
                        p[2] += max(0, front - p[2]) * ease((1.45 - p[1]) / 0.075)
                    elif abs(p[2] - 0.023) < 0.093:
                        shoulder = 1.447 - 0.016 * ease((abs(p[0]) - 0.094) / 0.049)
                        p[1] += max(0, shoulder - p[1]) * ease(
                            (0.096 - abs(p[2] - 0.023)) / 0.036
                        )
                    # うねりは毛の線で一度だけ作る。板ごとに振り直すと山が細かく割れる。
                    side = np.sign(center[-1, 0])
                    front = ease((p[2] - 0.065) / 0.045)
                    if name == "Fringe":
                        # 額は分け目から外へ流し、頬の外側に幅を残す。
                        drop = ease((1.635 - p[1]) / 0.079) * ease(
                            (p[1] - 1.432) / 0.068
                        )
                        hold = 0.081 + 0.013 * np.sin(1.63 * j)
                        p[0] += (side * hold - center[k, 0]) * drop
                        p[2] += (0.108 + 0.013 * np.sin(j * 3.7) - center[k, 2]) * drop
                        p[0] -= (
                            side
                            * (0.013 + 0.004 * np.cos(j))
                            * ease(abs(p[0]) / 0.048)
                            * np.exp(-(((p[1] - 1.617) / 0.036) ** 2))
                        )
                    else:
                        p[0] += (
                            side
                            * front
                            * 0.004
                            * np.exp(-(((p[1] - 1.55) / 0.052) ** 2))
                        )
                    if center[-1, 2] > 0.065:
                        p[0] += (
                            side
                            * max(0, 0.065 - side * p[0])
                            * ease((1.56 - p[1]) / 0.045)
                        )
                    # 耳輪の外端を越えるまで、頬から襟足へ連続して下毛も外に逃がす。
                    limit = person["hair"]["ear_clearance"]
                    mask = ease((abs(p[0]) - 0.039) / 0.022)
                    mask *= ease((0.073 - abs(p[2] - 0.035)) / 0.030)
                    mask *= ease((0.096 - abs(p[1] - 1.567)) / 0.039)
                    p[0] += np.sign(p[0]) * mask * max(0, limit - abs(p[0]))
                    if name == "Mantle" and j % 3 == 0 and center[-1, 2] > -0.020:
                        # 表層から離れた耳の前に下毛を回す。正面と斜めの隙間もふさぐ。
                        depth = np.sin(1.31 * j)
                        cover = ease((1.656 - p[1]) / 0.061) * ease(
                            (p[1] - 1.442) / 0.072
                        )
                        x0 = 0.080 + 0.012 * depth
                        z0 = 0.089 - 0.014 * depth
                        p[0] += (side * x0 - center[k, 0]) * cover
                        p[2] += (z0 - center[k, 2]) * cover
                    if name in ("Drape", "Fringe", "Flyaway"):
                        # 肩の手前はいったんすぼめる。隣り合う毛先は同じ高さで終わらせない。
                        tip = ease((1.425 - p[1]) / 0.090)
                        spread = 0.014 * np.cos(1.7 * j)
                        # 頬から肩にかけて内側へ曲がる。耳より上はまっすぐ残す。
                        if name == "Fringe":
                            p[0] += (
                                side
                                * 0.008
                                * np.sin(
                                    (p[1] - 1.462)
                                    * 2
                                    * np.pi
                                    / person["hair"]["wavelength"]
                                )
                                * ease((1.53 - p[1]) / 0.055)
                            )
                        if name == "Drape":
                            p[0] += (
                                0.009
                                * np.sin(
                                    (p[1] - 1.40)
                                    * 2
                                    * np.pi
                                    / person["hair"]["wavelength"]
                                    + center[0, 0] * 38
                                )
                                * ease((1.56 - p[1]) / 0.09)
                            )
                        span = ease(abs(center[k, 0]) / 0.090)
                        p[0] += (
                            side
                            * span
                            * (
                                (0.012 + spread) * tip
                                - 0.009 * np.exp(-(((p[1] - 1.419) / 0.052) ** 2))
                            )
                        )
                        p[1] += tip * (0.021 * np.sin(j * 1.5) + 0.006 * span)
                    # 頭頂の高い束ほど外側へ。短い毛先をそろえず丸みを残す。
                    crown = ease((p[1] - 1.627) / 0.062)
                    p[1] += crown * (
                        0.005
                        + 0.0018 * np.cos(5.1 * j)
                        - 0.010 * ease(abs(p[0]) / 0.055)
                    )
                    p[0] += np.sign(p[0]) * crown * 0.003
                    if "envelope" in person["hair"]:
                        envelope(
                            p,
                            center,
                            k,
                            name,
                            j,
                            person["hair"]["envelope"],
                            across[k] * width[k] * edge * 0.5,
                        )
                    if center[-1, 2] < -0.05 and not (name == "Mantle" and j % 3 == 1):
                        # 肩から下で内側に巻いた束も、背中の編み地の外に残す。
                        p[2] -= max(0, p[2] + 0.109) * ease((1.45 - p[1]) / 0.063)
                    # 肩にかかる部分を胸に追従させる。根元は頭の回転を保つ。
                    if center[-1, 2] > 0.065 and not (name == "Mantle" and j % 3 == 1):
                        p[2] = max(
                            p[2],
                            (0.153 - 0.033 * ease((abs(p[0]) - 0.055) / 0.080))
                            * ease((1.49 - p[1]) / 0.088),
                        )
                    if name != "Fringe" and abs(p[2] - 0.022) < 0.09 and p[1] < 1.50:
                        p[0] += (
                            side
                            * max(0, 0.100 - side * p[0])
                            * ease((1.50 - p[1]) / 0.040)
                        )
                    weight = blend("spine_03", "head", ease((p[1] - 1.437) / 0.105))
                index = cards.add(p, weight, uv)
                normals.append(xyz(unit(up[k] + across[k] * edge * 0.12)))
                bundle_ids.append(j)
                if k and edge > -1:
                    cards.f.append((index - 4, index - 1, index, index - 3))
    if person["hair"]["style"] == "waves":
        # 転写後の額を使って、短い下毛が頭皮の内側へ潜らないようにする。
        skin = bpy.data.objects["Skin"].data
        tree = BVHTree.FromPolygons(
            coordinates(skin), [tuple(poly.vertices) for poly in skin.polygons]
        )
        locks = np.array([tile[8] for tile in tiles])
        cards.v = smooth_locks(
            cards.v, locks, tree, person.get("inspection", {}).get("eye")
        )
    assert len(tiles) <= 3000 and np.isfinite(atlas).all()
    for obj in list(bpy.context.scene.objects):
        if obj.type == "CURVES":
            bpy.data.objects.remove(obj, do_unlink=True)
    hair = texture("Strands-Cards", atlas)
    hair.alpha_mode = "CHANNEL_PACKED"
    mesh = cards.build(
        "HairCards", material("HairCards", (1, 1, 1), 0.56, hair=hair), arm
    ).data
    mesh.normals_split_custom_set_from_vertices(normals)
    mesh.attributes.new("_bundle", "FLOAT", "POINT").data.foreach_set(
        "value", np.array(bundle_ids, "f")
    )
    return flow, ids
