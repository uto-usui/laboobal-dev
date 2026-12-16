"""架空の顔を頭の正面に投影し、肌の色、接空間法線、粗さを同じ UV で焼く。"""

from pathlib import Path

import bpy
import numpy as np

from mesh import ease, material, relief, texture

WIDTH, HEIGHT = 0.210, 0.310
ORIGIN = 1.405
SKIN = np.array([0.863, 0.661, 0.534], dtype=np.float32)


def project_uv(x, y, z):
    # 正面は X と高さをそのまま使い、頬の外だけを耳の後ろへ回す。
    # 後頭部に一つだけ継ぎ目を置く。額や顎で左右を別々に引き伸ばさない。
    if y < 1.39:
        return (0.045 + x * 0.092, 0.92 + (y - 0.74) * 0.36)
    front = 0.5 + x / WIDTH
    angle = np.arctan2(x, z - 0.022)
    blend = ease((0.103 - z) / 0.074)
    # こめかみで UV が折り返さないよう、側面にも投影幅を割り当てる。
    bend = np.sign(angle) * (0.344 + 0.156 * (abs(angle) - 1.08) / (np.pi - 1.08))
    side = 0.5 + bend * ease(abs(angle) / 1.08)
    return front + (side - front) * blend, (y - ORIGIN) / HEIGHT


# 正面から見たバインド姿勢の座標 (mm) と生成画像上の座標 (px、左上原点)。
# 左右の目頭、目尻と眉は画像上で別々に取る。鼻先と口元は造形後の高さ。
LANDMARKS = {
    "forehead": (0, 1637, 634, 139),
    "temple_r": (-56, 1609, 282, 300),
    "temple_l": (56, 1609, 982, 306),
    "brow_inner_r": (-12, 1596, 565, 400),
    "brow_inner_l": (12, 1596, 711, 398),
    "brow_arch_r": (-34, 1598, 423, 375),
    "brow_arch_l": (34, 1598, 850, 376),
    "brow_outer_r": (-52, 1594, 295, 407),
    "brow_outer_l": (52, 1594, 982, 406),
    "canthus_outer_r": (-44.9, 1583.81, 355, 499),
    "canthus_inner_r": (-18.1, 1582.83, 541, 514),
    "canthus_inner_l": (18.1, 1582.83, 747, 514),
    "canthus_outer_l": (44.9, 1583.81, 924, 501),
    "iris_r": (-31, 1584.35, 456, 490),
    "iris_l": (31, 1584.35, 823, 493),
    "cheek_r": (-48, 1556, 330, 652),
    "cheek_l": (48, 1556, 945, 654),
    "nose": (0, 1546.2, 646, 702),
    "ala_r": (-17, 1541, 531, 749),
    "ala_l": (17, 1541, 758, 749),
    "septum": (0, 1534, 648, 780),
    "cupid_r": (-6, 1518, 605, 881),
    "cupid_l": (6, 1518, 688, 882),
    "lip_center": (0, 1510, 646, 936),
    "corner_r": (-23, 1507, 497, 935),
    "corner_l": (23, 1507, 792, 942),
    "lower_lip": (0, 1503, 644, 998),
    "jaw_r": (-43, 1486, 375, 1060),
    "jaw_l": (43, 1486, 887, 1068),
    "chin": (0, 1457, 636, 1200),
}


def portrait_transform(landmarks=LANDMARKS):
    # 薄板スプラインを逆向きに解き、UV 上の各点に対する元絵の座標を求める。
    marks = np.array(list(landmarks.values()))
    origin = np.array([0, 1550])
    anchors = (marks[:, :2] - origin) / 100

    def basis(xy):
        r2 = np.sum((xy[:, None, :] - anchors) ** 2, axis=2)
        return np.column_stack(
            [r2 * np.log(np.maximum(r2, 1e-14)), np.ones(len(xy)), xy]
        )

    kernel = basis(anchors)
    system = np.vstack((kernel, np.column_stack((kernel[:, -3:].T, np.zeros((3, 3))))))
    coeff = np.linalg.solve(system, np.vstack((marks[:, 2:], np.zeros((3, 2)))))

    def transform(xy):
        return basis((xy - origin) / 100) @ coeff

    assert np.max(abs(transform(marks[:, :2]) - marks[:, 2:])) < 0.001
    return transform


def portrait_pixels(x, y, landmarks=LANDMARKS):
    # 0.5 mm ごとの座標だけを補間し、元画像の色は最終画素で一度だけ読む。
    sample = portrait_transform(landmarks)
    grid_y, grid_x = np.mgrid[1450:1651:0.5, -80:81:0.5]
    lut = sample(np.column_stack([grid_x.ravel(), grid_y.ravel()])).reshape(
        *grid_x.shape, 2
    )
    marks = np.array(list(landmarks.values()))
    check = bilinear(lut, (marks[:, 0] + 80) * 2, (marks[:, 1] - 1450) * 2)
    error = np.max(np.linalg.norm(check - marks[:, 2:], axis=1))
    print("投影の補間誤差 (px)", error)
    assert error < 0.25
    return bilinear(lut, (x * 1000 + 80) * 2, (y * 1000 - 1450) * 2)


def bilinear(data, x, y):
    h, w = data.shape[:2]
    x, y = np.clip(x, 0, w - 2), np.clip(y, 0, h - 2)
    i, j = x.astype(int), y.astype(int)
    u, v = (x - i)[..., None], (y - j)[..., None]

    def row(k):
        return (1 - u) * data[k, i] + u * data[k, i + 1]

    return ((1 - v) * row(j) + v * row(j + 1)).astype(np.float32)


def sample_portrait(x, y):
    source = bpy.data.images.load(
        str(Path(__file__).with_name("complexion-source.png"))
    )
    source.colorspace_settings.name = "Non-Color"
    w, h = source.size
    assert (w, h) == (1254, 1254)
    data = np.empty(w * h * 4, dtype=np.float32)
    source.pixels.foreach_get(data)
    pixels = data.reshape(h, w, 4)[::-1, :, :3]
    sx, sy = np.moveaxis(portrait_pixels(x, y), -1, 0)

    # 元絵の眉、まつげとその影は丸ごと除外し、立体の毛やまぶたと二重にしない。
    def mask(cx, cy, width, height):
        radius = np.hypot((sx - cx) / width, (sy - cy) / height)
        t = np.clip((radius - 1) / 0.27, 0, 1)
        return t * t * (3 - 2 * t)

    clean = mask(441, 389, 185, 57) * mask(845, 390, 182, 56)
    clean *= mask(451, 497, 120, 58) * mask(831, 500, 120, 58)
    return bilinear(pixels, sx, sy), clean


def face_material(
    sample=sample_portrait, *, photo_relief=0.00019, measured_brows=False
):
    size = 3072
    rng = np.random.default_rng(392)
    axis = (np.arange(size, dtype=np.float32) + 0.5) / size
    y = ORIGIN + axis[:, None] * HEIGHT
    x = (axis[None, :] - 0.5) * WIDTH
    a = np.hypot(x, 0.0012)

    def patch(h, v, w, t):
        return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2)

    def ramp(value):
        s = np.clip(value, 0, 1)
        return s * s * (3 - 2 * s)

    # 目と眉は立体で描く。生え際と耳の外側にも元絵を持ち込まない。
    coverage = (
        ramp((y - 1.459) / 0.014)
        * ramp((1.647 - y) / 0.026)
        * ramp((0.067 - a - 0.021 * ramp((y - 1.587) / 0.042)) / 0.019)
    )
    original, clean = sample(x, y)
    coverage *= clean
    # 正面光の影を弱めて色の変化と細部を残す。鼻の穴と唇の境は頂点色で付ける。
    rgb = original / np.array([0.824, 0.673, 0.586], dtype=np.float32)
    value = rgb.mean(axis=2)
    pigment = rgb / (0.42 + 0.58 * value[..., None])
    color = SKIN * (1 + coverage[..., None] * (np.clip(pigment, 0.76, 1.21) - 1) * 0.78)
    red = patch(0.041, 1.553, 0.023, 0.017) + 0.75 * patch(0.008, 1.548, 0.012, 0.009)
    dark = patch(0.032, 1.574, 0.017, 0.0055)
    beard = patch(0.031, 1.485, 0.034, 0.016) + patch(0.012, 1.522, 0.015, 0.004)
    line = 1.510 - 0.0023 * (a / 0.023) ** 2 + 0.00058 * np.sin(205 * a)
    # 上唇は中央が少しくぼみ、下唇は両端で急に細くなる。
    taper = ramp((0.024 - a) / 0.018)
    top = line + taper * (0.0049 + 0.0016 * patch(0.005, 1.515, 0.0033, 0.009))
    bottom = line - 0.0067 * taper
    lips = ramp((top - y + 0.001) / 0.002) * ramp((y - bottom + 0.001) / 0.002)
    lips *= ramp((0.024 - a) / 0.005)
    wet = lips * (0.37 + 0.63 * patch(0.006, line - 0.0034, 0.015, 0.0023))
    furrow = (
        lips
        * np.maximum(0, np.sin(4160 * x + 1.2 * np.sin(y * 582) + 2 * np.sin(x * 530)))
        ** 9
    )
    # 色、毛穴の凹凸、反射の強弱を同じ細部にそろえる。
    high = (
        value - sum(np.roll(value, n, axis=k) for n in [-2, 2] for k in [0, 1]) * 0.25
    )
    pores = rng.normal(0, 1, (size, size)).astype(np.float32)
    stubble = beard * (rng.random((size, size)) < 0.065)

    # 毛穴より大きい皮膚の起伏と、その下の血色のむらを別の間隔で作る。
    # 接写を離れても、細部を平均した色と反射が一様にならないようにする。
    def field(step):
        n = size // step + 2
        data = rng.standard_normal((n, n, 1), dtype=np.float32)
        uv = axis * size / step
        return bilinear(data, uv[None, :], uv[:, None])[:, :, 0]

    grain = field(6)
    mottling = field(21)
    blood = 0.65 * field(52) + 0.35 * field(118)
    face = ramp((y - 1.445) / 0.025) * ramp((1.676 - y) / 0.035)
    pores_mask = face * (0.68 + 0.32 * red) * (1 - 0.61 * lips)
    pits = ramp((-pores - 1.2) / 0.93) * pores_mask
    blush = red * (1 + 0.36 * blood) + 0.41 * blood * face
    color += (
        blush[..., None] * [0.019, -0.013, -0.010]
        - dark[..., None] * [0.016, 0.025, 0.018]
        - lips[..., None] * [0.041, 0.092, 0.072]
        - beard[..., None] * [0.048, 0.025, 0.008]
    )
    # 眉弓の下、鼻翼の際、唇の合わせ目には周囲からの光が届きにくい。
    socket = patch(0.029, 1.587, 0.023, 0.011)
    bridge = patch(0.012, 1.564, 0.0065, 0.018)
    ala = patch(0.009, 1.539, 0.005, 0.0027)
    corner = patch(0.023, 1.508, 0.004, 0.003)
    seam = patch(0, line, 0.021, 0.00155)
    upper = patch(0.006, line + 0.003, 0.014, 0.0026)
    # 個々の眉毛より小さく映る距離でも、毛と毛の間に落ちる影は残る。
    brow_t = np.clip((a - 0.011) / 0.041, 0, 1)
    brow_y = 1.596 + 0.00315 * np.sin(np.pi * brow_t) - 0.0031 * brow_t**2
    brow = patch(0.029, brow_y, 0.022, 0.0028) * ramp((a - 0.009) / 0.009)
    if not measured_brows:
        color *= 1 - (0.20 * brow)[..., None]
    # 鼻孔の縁は小鼻の外へ向かうほど高く、鼻柱の下は肌色を残す。
    nostril = patch(0.0095, 1.5379 + 0.23 * (a - 0.0095), 0.0046, 0.0016)
    # 眼窩、目頭、鼻翼と口角は隣の面が環境光を遮る。細い溝と周りの広い陰を分ける。
    orbit = patch(0.026, 1.589 - 0.012 * a, 0.018, 0.0067)
    tear = patch(0.019, 1.581, 0.006, 0.009)
    nose = patch(0.0175, 1.544, 0.0028, 0.0056)
    fold = 0.017 + 0.014 * ramp((1.546 - y) / 0.042)
    groove = patch(fold, 1.527, 0.0024, 0.015)
    contour = (
        patch(0.009, top, 0.011, 0.00053) + patch(0.009, bottom, 0.011, 0.00068)
    ) * taper
    color *= (
        1
        - 0.068 * orbit
        - 0.086 * tear
        - 0.12 * nose
        - 0.058 * groove
        - 0.069 * contour
        - 0.091 * patch(0.022, 1.508, 0.0031, 0.0015)
    )[..., None]
    color *= (
        1
        - (
            0.089 * socket
            + 0.076 * bridge
            + 0.15 * ala
            + 0.32 * nostril
            + 0.12 * corner
            + 0.18 * seam
            + 0.072 * upper
        )[..., None]
    )
    color += (
        0.009 * pores
        + 0.26 * coverage * high
        - 0.15 * stubble
        - 0.044 * furrow
        + face * (0.009 * grain + 0.008 * mottling)
        - 0.076 * pits
    )[..., None]
    relief_map = (
        0.000006 * pores
        + photo_relief * coverage * high
        + 0.000056 * stubble
        - 0.000078 * furrow
        + pores_mask * (0.000018 * grain + 0.000036 * mottling)
        - 0.000043 * pits
    )
    # 毛穴に加えて目尻のしわと唇の縦じわを高さから接空間の法線へ変換する。
    crease = np.zeros_like(pores)
    for slope in (-0.44, -0.17, 0.20):
        edge = 1.583 + slope * (a - 0.045) + 0.00021 * np.sin(613 * x)
        crease += patch(0.050, edge, 0.0053, 0.00039)
    crease += patch(0.033, 1.575 + 14 * (a - 0.032) ** 2, 0.013, 0.00055)
    relief_map -= 0.000092 * crease + 0.000075 * groove - 0.000093 * contour
    color -= (0.038 * crease + 0.012 * groove)[..., None]
    for h in (1.612, 1.621, 1.628):
        relief_map -= 0.000052 * patch(
            0.012, h + 0.001 * np.sin(165 * a), 0.035, 0.00053
        )
    rough = 0.591 + 0.017 * pores - 0.13 * coverage * high + 0.058 * stubble
    rough -= 0.28 * patch(0.003, 1.558, 0.014, 0.032) + 0.19 * patch(
        0.008, 1.622, 0.047, 0.024
    )
    rough += 0.065 * dark - 0.308 * wet + 0.056 * furrow
    rough += 0.076 * pits + face * (0.033 * mottling - 0.042 * blood)
    rough += 0.10 * patch(0.044, 1.548, 0.021, 0.021) - 0.115 * patch(
        0.025, 1.564, 0.014, 0.012
    )
    mat = material("Skin", (1, 1, 1), 0.6, relief("Pores", relief_map, WIDTH, HEIGHT))
    tree = mat.node_tree
    for name, slot, texels in [
        ("Complexion", "Base Color", np.clip(color, 0, 1)),
        (
            "SkinRoughness",
            "Roughness",
            np.repeat(np.clip(rough, 0.25, 0.86)[..., None], 3, axis=2),
        ),
    ]:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = texture(name, texels)
        tree.links.new(
            node.outputs["Color"], tree.nodes.get("Principled BSDF").inputs[slot]
        )
    return mat
