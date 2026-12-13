"""三鷹駅の乗客の顔。座標と各部の変位は、造形中だけ mm で扱う。"""

from dataclasses import dataclass

import numpy as np
from complexion import HEIGHT, ORIGIN, WIDTH, bilinear
from mathutils.bvhtree import BVHTree
from mesh import texture
from portrait import skin


@dataclass(frozen=True)
class Portrait:
    sex: str
    age: str
    # 顎の片側の幅、顎先の高さ、頬の厚み、鼻の高さ、口角の位置の差。
    jaw: float
    chin: float
    cheek: float
    nose: float
    corner: float
    # 目の間隔の片側の差、目尻の傾き、開きの倍率、眉山の高さ。
    spacing: float
    tilt: float
    opening: float
    arch: float
    tone: tuple
    seed: int


PROFILES = {
    "oval": Portrait(
        "f", "adult", -9, 10, 3.7, -3.3, 1.8, 1, 1.6, 1.32, 4.3, (1.02, 1.033, 1.07), 41
    ),
    "lean-older": Portrait(
        "m",
        "older",
        -4,
        -1,
        -3.4,
        3.8,
        -0.4,
        -1,
        -1.5,
        0.96,
        1.8,
        (0.89, 0.88, 0.84),
        73,
    ),
    "round": Portrait(
        "f", "adult", -3, 13, 6.5, -6, 1.3, -1.5, -0.7, 1.13, 2, (0.952, 0.94, 0.91), 59
    ),
    "soft-older": Portrait(
        "f",
        "older",
        -5,
        6,
        1.4,
        -0.8,
        -0.8,
        1.5,
        -2.7,
        0.96,
        4.6,
        (0.99, 0.96, 0.92),
        65,
    ),
    "broad": Portrait(
        "m", "adult", 3.5, 3, 3.3, -1.7, 1, 2, 1, 1.09, -1, (0.925, 0.89, 0.87), 87
    ),
}
VARIANTS = {
    key: {"slot": "face", "sex": p.sex, "age": p.age} for key, p in PROFILES.items()
}


def ramp(t):
    u = np.clip(t, 0, 1)
    return u * u * (3 - 2 * u)


def bell(t, spread):
    return np.exp(-((t / spread) ** 2))


def fold_path(y):
    return 17 + 14 * ramp((1546 - y) / 42)


def shape(x, y, z, p):
    """目・まぶた・毛・口の奥にも同じ変位を与えて接合を保つ。"""
    a = np.hypot(x, 1.6)
    s = np.tanh(x / 8)
    front = ramp((z - 52) / 52)
    lower = ramp((z - 14) / 56)
    older = p.age == "older"
    female = p.sex == "f"

    def patch(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    # 正面から見た顎先の幅と、耳の下から続く下顎の角は別に絞る。
    dx = p.jaw * lower * (patch(49, 1496, 21, 31) + 0.52 * patch(26, 1478, 15, 22))
    if female:
        # 顎先の両脇と下唇の下で、角張った輪郭を丸くする。
        dx -= 2.1 * lower * patch(31, 1482, 21, 23)
        dy_chin = 1.8 * patch(32, 1475, 19, 19) * lower
    else:
        dy_chin = 0
    dx += front * (
        (-2.2 if female else 1.5) * patch(15, 1544, 9, 10)
        + (0.5 * p.cheek - 1) * patch(23, 1512, 15, 13)
    )
    dy = dy_chin + p.chin * ramp((z - 47) / 60) * ramp((1544 - y) / 80)
    dy += front * (
        p.corner * patch(24, 1509, 10, 9)
        + (0.5 if female else -1.5) * patch(0, 1545, 18, 14)
    )
    dz = p.cheek * patch(46, 1533, 22, 25) - 0.36 * p.cheek * patch(44, 1559, 20, 13)
    dz += p.nose * (patch(0, 1546, 14, 13) + 0.58 * patch(0, 1567, 10, 19))
    dz += (1.4 if female else -0.4) * patch(5, 1509, 18, 8) - 0.38 * p.chin * patch(
        4, 1479, 25, 15
    )
    if female:
        dz -= 0.95 * patch(26, 1480, 16, 16) + 1.6 * patch(46, 1558, 19, 15)
        dz += 1.3 * patch(5, 1497, 20, 6)
        dy += front * (1.5 * patch(5, 1546, 15, 11) - 0.9 * patch(4, 1505, 14, 6))
    dz += (-2.9 if female else 1.2) * patch(32, 1599, 25, 9)
    dz += (1.9 if female else -0.6) * patch(7, 1625, 44, 23)

    # 眼裂の内側を起点に目尻を上下させ、眉の外側に山を置く。
    # 上まぶたの縁の奥に浅い折れ込みを作る。
    lid = 1589.3 - 0.014 * (a - 32) ** 2 + 0.04 * (a - 32)
    dz -= (0.55 if female else 0.38) * patch(32, lid, 13, 1.05)
    orbit = patch(32, 1585, 28, 19)
    dx += front * p.spacing * orbit
    dy += front * (
        p.tilt * (a - 19) / 25 * orbit
        + (p.opening - 1) * (y - 1583.5) * patch(31, 1583.5, 19, 8)
        + p.arch * patch(36, 1598, 19, 7)
    )
    if older:
        # 頬の脂肪が下がった分を口元の外と下顎に残す。
        dy -= (3.6 if female else 5.1) * patch(46, 1527, 20, 37) * lower
        dx += (1.65 if female else 2.9) * patch(48, 1496, 16, 15) * lower
        dz += 2.0 * patch(fold_path(y) + 7, 1521, 9, 18) - 1.55 * patch(
            fold_path(y), 1526, 3.5, 17
        )
        dz -= 1.15 * patch(26, 1499, 3.2, 9) + 1.5 * patch(10, 1509, 19, 7)
        dz += 1.25 * patch(33, 1575, 13, 4) - 0.66 * patch(32, 1570, 15, 3)
        dz += (0.85 if female else -0.9) * patch(40, 1541, 17, 21)
        dz -= 1.5 * patch(52, 1593, 12, 19)
        dy -= 3.2 * patch(77, 1543, 11, 16) * bell(z - 28, 18)
    else:
        dz += 0.62 * patch(fold_path(y), 1526, 4, 16)

    # 左右の口角と眉頭はわずかにずらす。髪と接する側頭部は動かさない。
    dy += (
        s
        * np.sin(p.seed)
        * front
        * (0.75 * patch(23, 1509, 9, 8) + 0.94 * patch(19, 1598, 14, 7))
    )
    return x + s * dx, y + dy, z + front * dz


def coloring(mesh, x, y, z, p):
    # 基準体の髪の密度や襟の影は引き継がず、耳の穴、眼窩、口元に陰を残す。
    a = np.hypot(x, 1)
    front = ramp((z - 65) / 38)

    def spot(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    shadow = 0.23 * spot(31, 1587, 23, 10) + 0.21 * spot(18, 1542, 3, 6)
    shadow += 0.46 * spot(10, 1537, 5, 2.6) + 0.20 * spot(0, 1497, 17, 4)
    shadow += 0.35 * spot(0, 1510 - 2.3 * (a / 23) ** 2, 24, 1.4) + 0.32 * spot(
        23, 1507, 4, 3
    )
    shadow += (0.23 if p.age == "older" else 0.075) * spot(fold_path(y), 1526, 3, 18)
    ear = ramp((a - 65) / 11) * bell(z - 29, 20) * bell(y - 1564, 39)
    shadow *= front
    shadow += ear * (0.13 + 0.39 * bell(z - 33, 9) * bell(y - 1560, 14))
    shadow += (
        0.26 * ramp((1492 - y) / 31) * ramp((122 - z) / 65) * ramp((y - 1390) / 30)
    )
    color = np.ones((len(x), 4), np.float32)
    color[:, :3] -= shadow[:, None]
    color[:, :3] += ear[:, None] * [0.095, -0.038, -0.036]
    # 手の甲と指先は顔と同じ肌色を土台にする。
    hand = y < 1000
    color[hand, :3] *= [0.96, 0.925, 0.909]
    mesh.color_attributes["Color"].data.foreach_set("color", color.ravel())


def lines(x, y, a):
    # 目尻、下まぶた、額、口角の細い溝。位置は変形前の UV に合わせる。
    jitter = 0.13 * np.sin(x * 0.82 + y * 0.24) + 0.08 * np.cos(x * 0.36 - y * 0.8)
    folds = np.zeros_like(x + y)
    for i, level in enumerate((1611, 1619, 1625, 1632)):
        h = level + 1.6 * np.sin(0.12 * a + i * 0.38) + jitter
        folds += 0.55 * bell(y - h, 0.32) * bell(a - 15, 26)
    for slope in (-0.69, -0.29, 0.1, 0.47):
        h = 1584 + (a - 45) * slope + jitter
        folds += 0.85 * bell(y - h, 0.35) * bell(a - 51, 5.5)
    h = 1571 + 0.018 * (a - 32) ** 2 + jitter
    folds += bell(y - h, 0.55) * bell(a - 32, 12) + 0.48 * bell(
        y - h + 2.1, 0.35
    ) * bell(a - 31, 11)
    folds += 0.83 * bell(a - fold_path(y) - jitter, 0.72) * bell(y - 1524, 16)
    folds += 0.69 * bell(a - 26 + 0.25 * (y - 1501) - jitter, 0.55) * bell(y - 1501, 9)
    folds += 0.61 * bell(a - 4 - 0.15 * (y - 1600) - jitter, 0.48) * bell(y - 1602, 7)
    return folds


def complexion(mat, p):
    # 既存の30点投影は変形前の面に固定する。鼻や口を動かしても色がずれない。
    images = {
        n.image.name.split(".")[0]: n
        for n in mat.node_tree.nodes
        if n.type == "TEX_IMAGE"
    }
    width, height = images["Complexion"].image.size
    rng = np.random.default_rng(p.seed)
    x = ((np.arange(width, dtype=np.float32) + 0.5) / width - 0.5) * WIDTH * 1000
    y = (
        ORIGIN + (np.arange(height, dtype=np.float32)[:, None] + 0.5) / height * HEIGHT
    ) * 1000
    a = np.hypot(x, 1.2)
    older = p.age == "older"
    female = p.sex == "f"

    def pixels(name):
        data = np.empty((height, width, 4), np.float32)
        images[name].image.pixels.foreach_get(data.ravel())
        return data[:, :, :3].copy()

    def replace(name, rgb):
        images[name].image = texture(name + "-" + str(p.seed), np.clip(rgb, 0, 1))

    color = pixels("Complexion")
    rough = pixels("SkinRoughness")[:, :, 0]
    normal = 2 * pixels("Pores") - 1
    cheeks = bell(a - 43, 19) * bell(y - 1553, 16)
    under = bell(a - 31, 18) * bell(y - 1574, 5)
    lips = bell(a, 21) * bell(y - 1510 + 2.3 * (a / 23) ** 2, 6)
    color *= p.tone
    color += cheeks[:, :, None] * [0.025, -0.009, -0.006]
    crease = bell(y - 1589.3 + 0.014 * (a - 32) ** 2 - 0.04 * (a - 32), 0.83) * bell(
        a - 32, 13
    )
    color -= crease[:, :, None] * [0.084, 0.096, 0.083]
    # 虹彩の周りが白く浮かないよう、目のくぼみから眉の下にかけて陰をつなぐ。
    orbit = bell(a - 32, 21) * bell(y - 1587, 10)
    color -= orbit[:, :, None] * [0.035, 0.048, 0.042]
    color -= under[:, :, None] * [0.041, 0.058, 0.046] * (1.55 if older else 0.85)
    if female:
        beard = bell(a - 31, 34) * bell(y - 1485, 16) + bell(a - 12, 15) * bell(
            y - 1522, 4
        )
        color += beard[:, :, None] * [0.036, 0.025, 0.014]
        normal[:, :, :2] *= 1 - 0.65 * beard[:, :, None]
        color += lips[:, :, None] * [0.025, -0.104, -0.083]
        rough -= 0.08 * lips
    # 肌のきめに加え、左右で位置の異なる色むらと小さなしみを散らす。
    marks = np.zeros_like(rough)
    for _ in range(126 if older else 52):
        cx = rng.choice([-1, 1]) * rng.uniform(24, 62)
        cy = rng.normal(1559, 13)
        r = rng.uniform(0.22, 1.42 if older else 0.78)
        cols = np.abs(x - cx) < 3 * r
        rows = np.abs(y[:, 0] - cy) < 3 * r
        marks[np.ix_(rows, cols)] += (
            rng.uniform(0.2, 1) * bell(x[cols] - cx, r) * bell(y[rows] - cy, 0.78 * r)
        )
    # 毛穴より大きい粒度も混ぜ、頬やこめかみに細かな色の濃淡をつける。
    for scale, contrast in [(3, 0.012), (13, 0.008), (36, 0.006)]:
        noise = rng.standard_normal(
            (height // scale + 2, width // scale + 2, 1), dtype=np.float32
        )
        color += contrast * bilinear(
            noise, np.arange(width)[None, :] / scale, np.arange(height)[:, None] / scale
        )
    color -= marks[:, :, None] * [0.065, 0.080, 0.071]
    if older:
        grooves = lines(x, y, a)
        color -= grooves[:, :, None] * [0.092, 0.099, 0.084]
        rough += 0.046 + 0.064 * grooves
        dv, du = np.gradient(0.000091 * grooves, HEIGHT / height, WIDTH / width)
        normal[:, :, 0] += du
        normal[:, :, 1] += dv
    # 手は小さな UV 領域を使うので、顔用の細かな凹凸や色むらが筋状に伸びる。
    hands = (x < -78) & (y > 1660)
    color[hands] = np.array([0.91, 0.741, 0.617]) * p.tone
    rough[hands] = 0.61
    normal[hands] = [0, 0, 1]
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    replace("Pores", 0.5 + 0.5 * normal)
    replace("SkinRoughness", np.repeat(rough[:, :, None], 3, axis=2))
    replace("Complexion", color)


def smooth_jaw(mesh, co, y, z):
    # 顎を短くしたときに、喉へ戻る面に折れ目が残らないようにする。
    # 接合に使う首の断面と、唇の細かい起伏は動かさない。
    factor = ramp((z - 84) / 21) * ramp((1499 - y) / 16) * ramp((y - 1445) / 10)
    edges = np.empty((len(mesh.edges), 2), np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    src, dst = np.concatenate((edges, edges[:, ::-1])).T
    keep = factor[dst] > 0
    src, dst = src[keep], dst[keep]
    ids, rows, counts = np.unique(dst, return_inverse=True, return_counts=True)
    for _ in range(12):
        sums = np.zeros((len(ids), 3), np.float32)
        np.add.at(sums, rows, co[src])
        co[ids] += 0.55 * factor[ids, None] * (sums / counts[:, None] - co[ids])


def build(ctx, key):
    p = PROFILES[key]
    before = set(ctx.arm.children)
    # 基準体は生成時に入力の奥行きを変更する。衣服に渡す座標は共有しない。
    skin(ctx.points.copy(), ctx.faces, ctx.weights, ctx.arm)
    objects = {o.name.split(".")[0]: o for o in ctx.arm.children if o not in before}
    body = objects["Skin"]
    complexion(body.data.materials[0], p)
    for name, obj in objects.items():
        mesh = obj.data
        co = np.empty((len(mesh.vertices), 3), np.float32)
        mesh.vertices.foreach_get("co", co.ravel())
        x, y, z = co[:, 0] * 1000, co[:, 2] * 1000, -co[:, 1] * 1000
        if name == "Skin":
            coloring(mesh, x, y, z, p)
        u, v, w = shape(x, y, z, p)
        if name == "Eye":
            # 目の開きに合わせて虹彩を円に戻し、上まぶたに近い白目を暗くする。
            cx = np.sign(x) * (31 + p.spacing)
            cy = 1584.35 + 0.48 * p.tilt
            angle = np.arctan2(v - cy, u - cx)
            r = np.hypot(v - cy, u - cx)
            colors = np.ones((len(x), 4), np.float32)
            iris = (
                np.array([0.079, 0.038, 0.018])
                * (
                    1
                    + 0.17 * np.sin(47 * angle + 2.6 * r)
                    + 0.09 * np.cos(83 * angle - r)
                )[:, None]
            )
            iris *= (0.46 + 0.54 * ramp((5.98 - r) / 1.47))[:, None]
            iris *= (0.11 + 0.89 * ramp((r - 2.18) / 0.46))[:, None]
            edge = ramp((r - 5.21) / 0.66)
            shade = (1 - 0.47 * ramp((y - 1582.9) / 3.5)) * (
                1 - 0.43 * ramp((abs(abs(x) - 31) - 6) / 6)
            )
            colors[:, :3] = (
                iris * (1 - edge[:, None]) + edge[:, None] * [0.32, 0.278, 0.257]
            ) * shade[:, None]
            mesh.color_attributes["Color"].data.foreach_set("color", colors.ravel())
        if name == "Brow":
            # 年配の眉は黒さを抑える。
            rgb = (0.088, 0.063, 0.049) if p.age == "older" else (0.042, 0.023, 0.017)
            obj.data.materials[0].node_tree.nodes["Principled BSDF"].inputs[
                "Base Color"
            ].default_value = (*rgb, 1)
        # 顎下と喉の境を滑らかにつなぐ。台襟の高さまでは基準体のまま。
        amount = np.maximum(
            ramp((y - 1466) / 27), ramp((z - 84) / 43) * ramp((y - 1442) / 14)
        )
        co += np.column_stack((u - x, z - w, v - y)) * (amount[:, None] * 0.001)
        if name == "Skin" and p.sex == "f":
            smooth_jaw(mesh, co, y, z)
        mesh.vertices.foreach_set("co", co.ravel())
        mesh.update()
    # Catmull-Clark の補間で手指の境に5本以上の重みが生じる。
    mesh = body.data
    for vert in mesh.vertices:
        if len(vert.groups) <= 4 and abs(sum(g.weight for g in vert.groups) - 1) < 1e-6:
            continue
        groups = sorted(((g.weight, g.group) for g in vert.groups), reverse=True)
        for _, index in groups[4:]:
            body.vertex_groups[index].remove([vert.index])
        total = sum(w for w, _ in groups[:4])
        for weight, index in groups[:4]:
            body.vertex_groups[index].add([vert.index], weight / total, "REPLACE")
    mesh.calc_loop_triangles()
    return BVHTree.FromPolygons(
        [(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices],
        [tuple(f.vertices) for f in mesh.loop_triangles],
        all_triangles=True,
    )
