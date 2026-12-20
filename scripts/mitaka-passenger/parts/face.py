"""三鷹駅の乗客の顔。座標と各部の変位は、造形中だけ mm で扱う。"""

import json
import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from complexion import (
    HEIGHT,
    LANDMARKS,
    ORIGIN,
    SKIN,
    WIDTH,
    bilinear,
    face_material,
    portrait_pixels,
)
from features import OPENING, lid_height
from mathutils.bvhtree import BVHTree
from mesh import texture
from portrait import skin
from sheet import crops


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
    mouth: float
    # 目の間隔の片側の差、目尻の傾き、上下の開き、眉山の高さ、上まぶたの折れ目の強さ。
    spacing: float
    tilt: float
    opening: float
    arch: float
    crease: float
    tone: tuple
    seed: int
    sheet: str


# 眼球・毛根の位置は共通のまま、瞳間を 62 mm とした設定画の
# 顎先、口角の高さと幅を目安に正面の変位を決める。値は mm。
BASE = Portrait(
    sex="m",
    age="adult",
    jaw=-3.4,
    chin=11.2,
    cheek=0.4,
    nose=-1.5,
    corner=1.75,
    mouth=1.2,
    spacing=0,
    tilt=0.8,
    opening=7.65,
    arch=3.6,
    crease=0.34,
    tone=(1, 1, 1),
    seed=37,
    sheet="10",
)
PROFILES = {
    "oval": Portrait(
        sex="f",
        age="adult",
        jaw=-5.2,
        chin=14,
        cheek=2.3,
        nose=-3.3,
        corner=2.45,
        mouth=2.9,
        spacing=1,
        tilt=1.55,
        opening=8.15,
        arch=4.57,
        crease=1.0,
        tone=(1, 0.987, 0.996),
        seed=41,
        sheet="17",
    ),
    "round": Portrait(
        sex="f",
        age="adult",
        jaw=-1.7,
        chin=16,
        cheek=4.2,
        nose=-5.2,
        corner=3.12,
        mouth=3.7,
        spacing=-0.7,
        tilt=1.1,
        opening=8.32,
        arch=3.65,
        crease=0.05,
        tone=(0.947, 0.918, 0.91),
        seed=59,
        sheet="20",
    ),
    "soft-older": Portrait(
        sex="f",
        age="older",
        jaw=-3.65,
        chin=15.4,
        cheek=1.36,
        nose=-3.7,
        corner=2.58,
        mouth=2.72,
        spacing=0.6,
        tilt=-0.28,
        opening=6.1,
        arch=4.24,
        crease=0.86,
        tone=(0.968, 0.936, 0.90),
        seed=65,
        sheet="04",
    ),
    "lean-older": Portrait(
        sex="m",
        age="older",
        jaw=-2.2,
        chin=11.3,
        cheek=-0.4,
        nose=0.9,
        corner=1.54,
        mouth=2.5,
        spacing=-0.65,
        tilt=0.33,
        opening=6.25,
        arch=3.9,
        crease=0.57,
        tone=(0.89, 0.88, 0.84),
        seed=73,
        sheet="13",
    ),
    "broad": Portrait(
        sex="m",
        age="adult",
        jaw=2.35,
        chin=10.1,
        cheek=2.65,
        nose=-0.9,
        corner=2.82,
        mouth=3.8,
        spacing=1.23,
        tilt=1.52,
        opening=7.46,
        arch=2.2,
        crease=0.12,
        tone=(0.925, 0.89, 0.87),
        seed=87,
        sheet="08",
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


def lip_edges(a):
    # 上唇の山と下唇の丸みを別々に取る。端に向けて厚みをなくす。
    center = 1510 - 2.3 * (a / 23) ** 2 + 0.55 * np.sin(0.205 * a)
    taper = ramp((24 - a) / 18)
    return center, center + (4.7 + 1.7 * bell(a - 5, 3.4)) * taper, center - 6.3 * taper


def eyelid(a):
    return 1592.4 - 0.022 * (a - 32) ** 2 + 0.065 * (a - 32)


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
        dx -= (
            3.5 * lower * patch(32, 1471, 21, 18)
            + 0.9 * patch(58, 1527, 20, 25) * lower
            + 1.1 * patch(63, 1553, 14, 23) * lower
        )
        dy_chin = 2.82 * patch(32, 1475, 19, 19) * lower
    else:
        dy_chin = 0
    dx += front * (
        (-2.2 if female else 1.5) * patch(15, 1544, 9, 10)
        + p.mouth * patch(21, 1510, 19, 15)
    )
    # 唇の高さを変えずに口から顎を持ち上げる。唇を上下で別々に
    # 移すと下唇と口角の厚みが失われ、口を横に引いた表情になる。
    height = 0.43 * ramp((1548 - y) / 29) + 0.57 * ramp((1502 - y) / 42)
    dy = dy_chin + p.chin * ramp((z - 49) / 65) * height
    dy += front * (
        p.corner * patch(23, 1509, 12, 11)
        + (0.5 if female else -1.5) * patch(0, 1545, 18, 14)
    )
    dz = p.cheek * patch(46, 1533, 22, 25) - 0.36 * p.cheek * patch(44, 1559, 20, 13)
    dz += p.nose * (patch(0, 1546, 14, 13) + 0.58 * patch(0, 1567, 10, 19))
    dz += (-0.7 if female else -0.4) * patch(5, 1509, 18, 8) - 0.21 * p.chin * patch(
        4, 1479, 25, 15
    )
    if female:
        # 頬骨から口角までをふっくらさせ、顎先と口の間を短くする。
        dz += 1.7 * patch(35, 1548, 20, 18) + 0.7 * patch(48, 1522, 17, 18)
        center, upper, bottom = lip_edges(a)
        dz += 1.15 * patch(6, upper - 2.1, 13, 2.9) + 1.4 * patch(
            3, bottom + 2.6, 15, 3.7
        )
        dy += front * -0.12 * (y - center) * patch(0, center, 18, 10)
        dz -= 0.95 * patch(26, 1480, 16, 16) + 1.6 * patch(46, 1558, 19, 15)
        dz += 1.3 * patch(5, 1497, 20, 6)
        dy += front * (1.5 * patch(5, 1546, 15, 11) - 0.16 * patch(4, 1505, 14, 6))
    # 共通の頭は眉弓と頬骨が強く突き出している。上まぶたを埋めないよう、
    # 眉下と頬の下半分の厚みを別々に調整し、こめかみで髪に接する面は保つ。
    dz -= (7.5 if female else 6.25) * patch(26, 1598, 33, 10)
    dz -= 2.9 * patch(12, 1618, 43, 17)
    dz -= 4.1 * patch(39, 1560, 25, 14)
    dz += 2.12 * patch(47, 1531, 23, 24) + 0.64 * patch(50, 1513, 19, 23)
    dz -= 2.1 * patch(0, 1566, 9, 18)
    dz -= 2.6 * patch(28, 1471, 26, 22)
    dx += 1.95 * lower * patch(59, 1535, 19, 32)
    # 口の両端を頬へなじませ、下唇の下に顎へ切り替わるくぼみを残す。
    dz += 1.14 * patch(23, 1508, 6, 6) - 1.66 * patch(10, 1489, 20, 8)
    dz -= 0.93 * patch(16, 1522, 21, 8)
    dx -= 2.9 * lower * patch(29, 1467, 17, 13)
    dx += front * 1.3 * np.tanh((a - 32) / 9) * patch(32, 1585, 26, 13)

    # 目の中央は基準の開きから調整する。眉弓の変形でも少し動く。
    # 目頭・目尻と上下のまぶたは同じ曲面に沿って動かし、折れ目の有無と開きを分ける。
    orbit = patch(32, 1585, 28, 19)
    dx += front * p.spacing * orbit
    offset = y - 1583.55
    wide = ramp((16 - abs(a - 31.5)) / 9)
    rise = np.clip(offset, -3.5, 4.5) * ramp((15 - abs(offset)) / 11)
    dy += front * (
        p.tilt * (a - 19) / 25 * orbit
        + (p.opening / OPENING - 1) * wide * rise
        + p.arch * patch(36, 1598, 21, 8)
    )
    dz -= 0.74 * p.crease * patch(32, eyelid(a), 13, 1.02)
    dz += (0.16 + 0.29 * p.crease) * patch(32, 1589.3, 14, 1.35)
    # 顎角から口の外側へつながる稜を残し、頬骨の下を斜めに絞る。
    dx -= lower * (1.4 if female else 0.9) * patch(55, 1520, 17, 28)
    dz -= (0.26 if older else 0.59) * patch(44 + 0.28 * (y - 1534), 1534, 14, 17)
    if older:
        # 頬の脂肪が下がった分を口元の外と下顎に残す。
        dy -= (3.6 if female else 5.1) * patch(46, 1527, 20, 37) * lower
        dx += (1.65 if female else 2.9) * patch(48, 1496, 16, 15) * lower
        dz += 0.56 * patch(fold_path(y) + 7, 1521, 9, 18) - 0.19 * patch(
            fold_path(y), 1526, 3.5, 17
        )
        dz -= 1.15 * patch(26, 1499, 3.2, 9) + 1.5 * patch(10, 1509, 19, 7)
        dz += 0.53 * patch(33, 1575, 14, 5.4) + 0.18 * patch(32, 1570, 15, 4)
        dz += (0.85 if female else -0.9) * patch(40, 1541, 17, 21)
        dz -= 1.5 * patch(52, 1593, 12, 19)
        # 大きな起伏は面にもつけ、溝の底やしみの細かい凹凸は法線に残す。
        dz -= 0.24 * lines(x, y, a, 2.4)
        neck = neck_lines(a, y, 3.5) * ramp((90 - z) / 20) * ramp((z + 8) / 33)
        dx -= 0.57 * neck
        dz -= 0.53 * neck
        dy -= 3.2 * patch(77, 1543, 11, 16) * bell(z - 28, 18)
    else:
        dz += 0.25 * patch(fold_path(y), 1526, 4, 16)

    # 左右の口角と眉頭はわずかにずらす。髪と接する側頭部は動かさない。
    dy += (
        s
        * np.sin(p.seed)
        * front
        * (0.64 * patch(23, 1509, 9, 8) + 0.89 * patch(19, 1598, 14, 7))
    )
    # 瞼より少し上の眉山を横へ伸ばす。眼球の対応点は動かさない。
    dx += front * 2.55 * patch(47, 1599, 14, 8)
    # 頬骨の下の面をなだらかにする。耳の前から首までの線を保つ。
    dx -= lower * 1.8 * patch(54, 1504, 17, 18)
    dz += 0.91 * patch(48, 1535, 19, 14)
    return x + s * dx, y + dy, z + front * dz


def coloring(mesh, x, y, z, p):
    # 基準体の髪の密度や襟の影は引き継がず、耳の穴、眼窩、口元に陰を残す。
    a = np.hypot(x, 1)
    front = ramp((z - 65) / 38)

    def spot(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    shadow = 0.10 * spot(31, 1587, 23, 10) + 0.13 * spot(18, 1542, 3, 6)
    shadow += 0.36 * spot(10, 1537, 5, 2.6) + 0.15 * spot(0, 1497, 17, 4)
    shadow += 0.23 * spot(0, 1510 - 2.3 * (a / 23) ** 2, 24, 1.4) + 0.20 * spot(
        23, 1507, 4, 3
    )
    shadow += (0.13 if p.age == "older" else 0.044) * spot(fold_path(y), 1526, 3, 18)
    ear = ramp((a - 65) / 11) * bell(z - 29, 20) * bell(y - 1564, 39)
    shadow *= front
    shadow += ear * (0.13 + 0.39 * bell(z - 33, 9) * bell(y - 1560, 14))
    shadow += (
        0.26 * ramp((1492 - y) / 31) * ramp((122 - z) / 65) * ramp((y - 1390) / 30)
    )
    color = np.ones((len(x), 4), np.float32)
    if p.age == "older":
        shadow += (
            0.26 * neck_lines(a, y, 2.85) * ramp((97 - z) / 19) * ramp((z + 8) / 33)
        )
    color[:, :3] -= shadow[:, None]
    color[:, :3] += ear[:, None] * [0.095, -0.038, -0.036]
    # 手の甲と指先は顔と同じ肌色を土台にする。
    hand = y < 1000
    color[hand, :3] *= [0.96, 0.925, 0.909]
    mesh.color_attributes["Color"].data.foreach_set("color", color.ravel())


def neck_lines(a, y, scale):
    folds = 0
    for level, strength in [(1470, 0.69), (1478, 1), (1490, 0.39)]:
        h = level + 0.00064 * a * a + 1.1 * np.cos(a * 0.13 + level)
        folds += strength * bell(y - h, 0.61 * scale)
    return folds * ramp((y - 1466) / 6) * ramp((88 - a) / 23)


def lines(x, y, a, scale=1):
    # 目尻、下まぶた、額、口角の細い溝。位置は変形前の UV に合わせる。
    jitter = 0.13 * np.sin(x * 0.82 + y * 0.24) + 0.08 * np.cos(x * 0.36 - y * 0.8)
    folds = np.zeros_like(x + y)
    for i, level in enumerate((1611, 1619, 1625, 1632)):
        h = level + 1.6 * np.sin(0.12 * a + i * 0.38) + jitter
        folds += 0.83 * bell(y - h, 0.50 * scale) * bell(a - 15, 26)
    for slope in (-0.69, -0.29, 0.1, 0.47):
        h = 1584 + (a - 45) * slope + jitter
        folds += 0.85 * bell(y - h, 0.4 * scale) * bell(a - 51, 6.1)
    h = 1571 + 0.018 * (a - 32) ** 2 + jitter
    folds += bell(y - h, 0.62 * scale) * bell(a - 32, 12) + 0.48 * bell(
        y - h + 2.1, 0.35
    ) * bell(a - 31, 11)
    folds += 0.83 * bell(a - fold_path(y) - jitter, 0.72 * scale) * bell(y - 1524, 16)
    folds += 0.69 * bell(a - 26 + 0.25 * (y - 1501) - jitter, 0.55) * bell(y - 1501, 9)
    folds += (
        0.61
        * bell(a - 4 - 0.15 * (y - 1600) - jitter, 0.48 * scale)
        * bell(y - 1602, 7)
    )
    return folds


def complexion_source(p):
    folder = os.environ.get("MITAKA_PORTRAITS")
    if not folder:
        return face_material()
    # 設定画の正面から色だけを採る。眉と目は立体、毛穴と皺の法線は
    # 別の工程で作るので、設定画の明暗を法線に写さない。
    points = json.loads(
        Path(__file__).with_name("face").joinpath("marks.json").read_text()
    )
    markers = {k: (*LANDMARKS[k][:2], *v) for k, v in points[p.sheet].items()}
    (source,) = crops(
        Path(folder) / "people-sheets" / "hires" / (p.sheet + ".jpg"),
        [0],
        0,
        [2048, 2048],
    )

    def sample(x, y):
        sx, sy = np.moveaxis(portrait_pixels(x, y, markers), -1, 0)
        pixels = bilinear(source, sx, sy)
        # 片頬の光が強くても、立体に重ねたとき左右の陰が二重にならないよう
        # 頬の色を左右別々に測り、こめかみと生え際の髪を除外する。
        a = abs(x)
        cheeks = (a > 0.024) & (a < 0.047) & (y > 1.535) & (y < 1.558)
        left = np.median(pixels[cheeks & (x < 0)], axis=0)
        right = np.median(pixels[cheeks & (x > 0)], axis=0)
        level = left + (right - left) * ramp((x + 0.037) / 0.074)[..., None]
        # 背景の無彩色が顎の縁に入らないように、赤みのない画素も外す。
        clean = ramp((pixels[:, :, 0] - 0.27) / 0.16)
        clean *= ramp((pixels[:, :, 0] - pixels[:, :, 2] - 0.039) / 0.096)
        clean *= ramp((y - 1.461) / 0.021)
        clean *= ramp((np.hypot((a - 0.032) / 0.019, (y - 1.584) / 0.007) - 1) / 0.37)
        clean *= ramp((np.hypot((a - 0.032) / 0.026, (y - 1.599) / 0.008) - 1) / 0.36)
        clean *= ramp((1.632 - y) / 0.021)
        if p.sheet == "10":
            clean *= ramp((1.587 - y) / 0.013)
        return pixels * ([0.824, 0.673, 0.586] / level), clean

    return face_material(sample, photo_relief=0, measured_brows=True)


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
    center, upper, bottom = lip_edges(a)
    lips = (
        ramp((upper - y + 1.4) / 2.2)
        * ramp((y - bottom + 1.35) / 2.2)
        * ramp((24 - a) / 5)
    )
    color *= p.tone
    color += cheeks[:, :, None] * [0.014, -0.008, -0.006]
    crease = bell(y - eyelid(a), 0.74) * bell(a - 32, 13)
    color -= p.crease * crease[:, :, None] * [0.067, 0.073, 0.057]
    beard = bell(a - 27, 35) * bell(y - 1484, 17) + bell(a - 11, 14) * bell(y - 1523, 5)
    # 剃り跡は唇を外し、ひげの根元の粒とその周りの青みを分ける。
    beard *= (1 - lips) * ramp((y - 1460) / 16)
    # 虹彩の周りが白く浮かないよう、目のくぼみから眉の下にかけて陰をつなぐ。
    orbit = bell(a - 32, 21) * bell(y - 1587, 10)
    color -= orbit[:, :, None] * [0.032, 0.044, 0.033]
    # 実際の毛より広い範囲に眉下の薄い影を残す。遠くで毛の隙間がつぶれても眉山が欠けにくい。
    slope = np.clip((a - 11) / 41, 0, 1)
    arch = 1596 + 3.15 * np.sin(np.pi * slope) - 3.1 * slope**2
    shade = bell(y - arch, 3.05) * ramp((a - 8) / 11) * ramp((54 - a) / 12)
    color *= 1 - (0.26 if older else 0.33) * shade[:, :, None]
    color -= under[:, :, None] * [0.024, 0.038, 0.032] * (0.62 if older else 0.31)
    if female:
        color += beard[:, :, None] * [0.036, 0.025, 0.014]
        normal[:, :, :2] *= 1 - 0.65 * beard[:, :, None]
        color += (lips * (0.49 if older else 1))[:, :, None] * [0.008, -0.049, -0.025]
        color -= (0.065 * bell(a - 6, 16) * bell(y - center - 2.9, 2.1))[:, :, None]
    else:
        roots = beard * (rng.random(rough.shape) < 0.075)
        color -= beard[:, :, None] * [0.085, 0.050, 0.017] + roots[:, :, None] * 0.163
        rough += 0.12 * roots
    # 鼻と額、唇には狭い反射を、頬には幅のある弱い反射を残す。
    oil = np.maximum(
        bell(a, 14) * bell(y - 1558, 27), 0.78 * bell(a, 45) * bell(y - 1621, 22)
    )
    oil = np.maximum(oil, lips * 0.91)
    pores = rng.standard_normal(rough.shape, dtype=np.float32)
    texture_mask = ramp((y - 1455) / 25) * ramp((1665 - y) / 28)
    pits = (pores < -1.43) * texture_mask * (0.55 + 0.45 * cheeks)
    rough += 0.04 * cheeks - 0.115 * oil + 0.094 * pits
    color -= 0.075 * pits[:, :, None]
    height_map = -0.000052 * pits
    gloss = 0.72 + 0.28 * oil - 0.11 * cheeks - 0.15 * pits
    # 肌のきめに加え、左右で位置の異なる色むらと小さなしみを散らす。
    marks = np.zeros_like(rough)
    for _ in range(184 if older else 52):
        cx = rng.choice([-1, 1]) * rng.uniform(24, 62)
        cy = rng.normal(1615 if older and rng.random() < 0.19 else 1559, 15)
        r = rng.uniform(0.22, 1.75 if older else 0.78)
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
    color -= marks[:, :, None] * [0.063, 0.072, 0.054]
    if older:
        grooves = lines(x, y, a) + 0.56 * neck_lines(a, y, 1) * ramp((a - 65) / 12)
        color -= grooves[:, :, None] * [0.095, 0.111, 0.093]
        rough += 0.046 + 0.064 * grooves
        height_map -= 0.000153 * grooves + 0.000035 * marks
        gloss -= 0.08 * grooves + 0.07 * marks
    dv, du = np.gradient(height_map, HEIGHT / height, WIDTH / width)
    normal[:, :, 0] -= du
    normal[:, :, 1] -= dv
    rough = np.clip(rough, 0.245, 0.84)
    # KHR_materials_specular の色テクスチャは無彩色で反射の強さだけを変える。
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = texture(
        "SkinGloss", np.repeat(np.clip(gloss, 0.25, 1)[:, :, None], 3, axis=2)
    )
    tree.links.new(
        node.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Specular Tint"]
    )
    # 手は小さな UV 領域を使うので、顔用の細かな凹凸や色むらが筋状に伸びる。
    hands = (x < -78) & (y > 1660)
    color[hands] = SKIN * p.tone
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


def eyes(name, mesh, x, y, z, u, v, w, p):
    if name == "Eye":
        # 目の開きに合わせて虹彩を円に戻し、上まぶたに近い白目を暗くする。
        cx = np.sign(x) * (31 + p.spacing)
        cy = 1584.95 + 0.48 * p.tilt
        angle = np.arctan2(v - cy, u - cx)
        r = np.hypot(v - cy, u - cx)
        colors = np.ones((len(x), 4), np.float32)
        iris = (
            np.array([0.052, 0.026, 0.014])
            * (1 + 0.17 * np.sin(47 * angle + 2.6 * r) + 0.09 * np.cos(83 * angle - r))[
                :, None
            ]
        )
        iris *= (0.46 + 0.54 * ramp((5.98 - r) / 1.47))[:, None]
        iris *= (0.11 + 0.89 * ramp((r - 2.18) / 0.46))[:, None]
        edge = ramp((r - 5.21) / 0.66)
        shade = (1 - 0.47 * ramp((y - 1582.9) / 3.5)) * (
            1 - 0.43 * ramp((abs(abs(x) - 31) - 6) / 6)
        )
        colors[:, :3] = (
            iris * (1 - edge[:, None]) + edge[:, None] * [0.41, 0.37, 0.33]
        ) * shade[:, None]
        t = (abs(x) - 18.1) / 26.8
        tint = ramp((abs(t - 0.5) - 0.25) / 0.25)
        colors[:, :3] *= 1 - tint[:, None] * [0.13, 0.46, 0.47]
        lid = 1583.5 + lid_height(t, 1)
        colors[:, :3] *= 1 - 0.64 * ramp((y - lid + 2.7) / 2.6)[:, None]
        mesh.color_attributes["Color"].data.foreach_set("color", colors.ravel())
    if name == "Lash" and p.sex == "f":
        # 上まつげを外へ反らせ、根元にごく細いアイラインを残す。
        upper = ramp((y - 1584) / 2.2)
        w += upper * ramp((z - 137) / 4) * 1.45
        v += upper * ramp((z - 138) / 3) * 1.34
    if name in ("Eye", "Lid") and p.sex == "f":
        t = (abs(x) - 18.1) / 26.8
        line = 1583.5 + lid_height(t, 1)
        if name == "Lid":
            dark = bell(y - line, 0.51) * ramp(t / 0.27) * ramp((1 - t) / 0.12)
            attr = mesh.color_attributes["Color"].data
            rgba = np.empty((len(x), 4), np.float32)
            attr.foreach_get("color", rgba.ravel())
            rgba[:, :3] *= 1 - 0.82 * dark[:, None]
            w += (
                0.18
                * bell(y - line - 2.1, 1.25)
                * ramp(t / 0.18)
                * ramp((1 - t) / 0.18)
            )
            attr.foreach_set("color", rgba.ravel())
        else:
            rim = ramp((y - line + 0.41) / 0.3) * ramp(t / 0.26) * ramp((1 - t) / 0.08)
            colors[:, :3] *= 1 - 0.9 * rim[:, None]
            mesh.color_attributes["Color"].data.foreach_set("color", colors.ravel())


def upper_lid(mesh, p):
    # 基準体では上まぶたの縁を芯にして皮膚が一度奥に入る。
    # 一重では折り込みを浅くし、まつげの根元から眉下へ一つの曲面でつなぐ。
    if p.crease > 0.1:
        return
    co = np.empty((len(mesh.vertices), 3), np.float32)
    mesh.vertices.foreach_get("co", co.ravel())
    attr = mesh.color_attributes["Color"].data
    colors = np.empty((len(co), 4), np.float32)
    attr.foreach_get("color", colors.ravel())
    # features.gaze が片目ずつ上下のまぶたと水際を 52 分割で張る。
    for side in co.reshape(2, -1, 53, 3):
        lid = side[:15]
        y = lid[:, :, 2]
        t = np.clip((y - y[0]) / np.maximum(y[-1] - y[0], 1e-6), 0, 1)
        middle = ramp(np.minimum(np.arange(53), 52 - np.arange(53)) / 10)
        blend = middle * ramp(t / 0.12) * ramp((1 - t) / 0.25)
        depth = lid[:, :, 1]
        depth += blend * (
            (1 - t) * depth[0] + t * depth[-1] - 0.00062 * np.sin(np.pi * t) - depth
        )
    # 一重の面に以前の折れ目の陰とカスタム法線を残さない。
    colors.reshape(2, -1, 53, 4)[:, 2:13, :, :3] = [0.89, 0.84, 0.81]
    attr.foreach_set("color", colors.ravel())
    mesh.vertices.foreach_set("co", co.ravel())
    mesh.update()
    mesh.normals_split_custom_set_from_vertices([v.normal for v in mesh.vertices])


def contour(mesh, co, p):
    # 肌の下地の角ばった顎と頬骨を、個別モデルで使った中立の面へ寄せる。
    # 目と唇は開きと厚みを残す。頭皮と襟には移動量を渡さない。
    folder = os.environ.get("MITAKA_PORTRAITS")
    if not folder:
        return
    from study.check_ears import safe_transfer
    from study.finish import colors, ear
    from study.transfer import nearest, normalize, ply

    guides = {
        "04": "35",
        "17": "33",
        "20": "35",
        "13": "18",
        "10": "18",
        "08": "",
    }
    path = Path(folder) / "colab" / ("out-flame" + guides[p.sheet])
    models = list(path.rglob("flame_canonical.ply"))
    if len(models) != 1:
        raise ValueError(f"{path} に flame_canonical.ply を 1 つだけ置いてください")
    vertices, faces = ply(models[0])
    source = co[:, [0, 2, 1]] * [1, 1, -1]
    target = normalize(vertices, source)
    tree = BVHTree.FromPolygons(target, faces[faces.max(1) < 3931], all_triangles=True)
    x, y, z = (source * 1000).T
    a = abs(x)
    temple = ramp((z - 41) / 64)
    edge = ramp((y - 1500 + 57 * temple) / 31) * ramp((1642 - y) / 39)
    edge *= ramp((z - 28) / 55)
    eye = np.exp(-(((a - 31) / 23) ** 4) - ((y - 1585) / 13) ** 2)
    mouth = np.exp(-((a / 28) ** 4) - ((y - 1516) / 9) ** 2)
    nose = bell(a, 19) * bell(y - 1547, 14)
    blend = edge * (1 - eye) * (1 - 0.96 * mouth) * (1 - 0.59 * nose)
    mask = blend > 0
    closest, _ = nearest(tree, source[mask])
    delta = closest - source[mask]
    # 口腔の奥や鼻の穴は無理に表へ引き出さない。
    shift = np.zeros_like(source)
    trust = ramp((0.018 - np.linalg.norm(delta, axis=1)) / 0.01)
    shift[mask] = delta * (blend[mask] * trust)[:, None]
    edges = np.empty((len(mesh.edges), 2), np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    src, dst = np.concatenate([edges, edges[:, ::-1]]).T
    count = np.maximum(1, np.bincount(dst, minlength=len(source)))

    def smooth(vec):
        return np.column_stack(
            [
                np.bincount(dst, weights=q[src], minlength=len(source)) / count
                for q in vec.T
            ]
        )

    offset = shift
    for _ in range(25):
        offset = 0.073 * shift + 0.927 * smooth(offset)
    result = source + offset * (0.64 if p.age == "older" else 0.79)
    # 首と顎の境で、元の首の断面に戻る段差を消す。
    mask = ramp((y - 1454) / 20) * ramp((1540 - y) / 35) * ramp((z - 23) / 45)
    mask *= (1 - ramp((z - 91) / 28)) + ramp((z - 91) / 28) * ramp((a - 22) / 25)
    for _ in range(17):
        result += (smooth(result) - result) * (0.71 * mask)[:, None]
    tint = colors(mesh)
    points = result * 1000
    ear(mesh, points, tint, 0.78)
    mesh.calc_loop_triangles()
    result = safe_transfer(mesh, result, points * 0.001)
    mesh.color_attributes["Color"].data.foreach_set("color", tint.ravel())
    co[:] = result[:, [0, 2, 1]] * [1, -1, 1]


def build(ctx, key):
    # 基準体は生成時に入力の奥行きを変更する。衣服に渡す座標は共有しない。
    return fit_head(ctx.points.copy(), ctx.faces, ctx.weights, ctx.arm, PROFILES[key])


def fit_head(points, faces, weights, arm, p=BASE):
    before = set(arm.children)
    skin(points, faces, weights, arm, complexion=lambda: complexion_source(p))
    objects = {o.name.split(".")[0]: o for o in arm.children if o not in before}
    body = objects["Skin"]
    if p is not BASE:
        complexion(body.data.materials[0], p)
    for name, obj in objects.items():
        mesh = obj.data
        co = np.empty((len(mesh.vertices), 3), np.float32)
        mesh.vertices.foreach_get("co", co.ravel())
        x, y, z = co[:, 0] * 1000, co[:, 2] * 1000, -co[:, 1] * 1000
        if name == "Skin" and p is not BASE:
            coloring(mesh, x, y, z, p)
        u, v, w = shape(x, y, z, p)
        if name in ("Eye", "Lid", "Lash"):
            eyes(name, mesh, x, y, z, u, v, w, p)
        if name == "Brow":
            # 年配の眉は黒さを抑える。
            rgb = (0.088, 0.063, 0.049) if p.age == "older" else (0.042, 0.023, 0.017)
            obj.data.materials[0].node_tree.nodes["Principled BSDF"].inputs[
                "Base Color"
            ].default_value = (*rgb, 1)
        # 顎下と喉の境を滑らかにつなぐ。台襟の高さまでは基準体のまま。
        amount = np.maximum(
            ramp((y - 1466) / 27), ramp((z - 73) / 42) * ramp((y - 1442) / 14)
        )
        co += np.column_stack((u - x, z - w, v - y)) * (amount[:, None] * 0.001)
        if name == "Skin":
            smooth_jaw(mesh, co, y, z)
            contour(mesh, co, p)
        elif name == "OralShadow":
            # 幅の広い口でも、口腔の端が引き上げた口角からのぞかないようにする。
            co[:, 1] += 0.002 + 0.009 * ramp((abs(x) - 11) / 14)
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
    hull = BVHTree.FromPolygons(
        [(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices],
        [tuple(f.vertices) for f in mesh.loop_triangles],
        all_triangles=True,
    )

    refine_brow(objects["Brow"].data, hull, p)
    upper_lid(objects["Lid"].data, p)
    return hull


def refine_brow(mesh, hull, p):
    # 眉の太さを変えたら、眉弓の新しい位置から各毛の根元を取り直す。
    for vert in mesh.vertices:
        x, _, y = vert.co
        t = (abs(x) * 1000 - 11) / 41
        center = (
            1596
            + 3.15 * np.sin(np.pi * t)
            - 3.1 * t * t
            + p.arch * bell(t - 0.61, 0.48)
        )
        spread = 0.78 if p.sex == "f" else 1.02
        y = (
            center + 1.7 - 0.96 * np.sin(np.pi * t) + spread * (y * 1000 - center)
        ) / 1000
        hit = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
        vert.co = (x, -hit.z - 0.00035, y)
    mesh.update()
