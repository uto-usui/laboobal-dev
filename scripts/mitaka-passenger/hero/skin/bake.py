# /// script
# dependencies = ["numpy", "scipy", "numba", "pillow"]
# ///
"""頭部スキャンの色むらと毛穴を、主人公の肌の反射率と法線に焼く。

uv run bake.py <展開した hero.glb のフォルダ> <スキャンのフォルダ> <出力先>
"""

import sys
from pathlib import Path

import numpy as np
from align import correspond, position_map
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter
from surface import bilinear, encode, hero, linear, scan

Image.MAX_IMAGE_PIXELS = None
SIZE = 2048
# 日本人男性 51 人の測定値の中央値（ISSA、鏡面反射を含む測り方）。Lab から線形の sRGB に直した。
MEASURED = {
    "cheek": (0.464, 0.266, 0.196),
    "forehead": (0.397, 0.226, 0.151),
    "chin": (0.431, 0.245, 0.165),
    "neck": (0.433, 0.268, 0.167),
    "hand": (0.425, 0.252, 0.160),
}
# 測定値に含まれる表面の反射。材質の鏡面反射と二重にしないよう引く。
# 測定器が拾った量は公開されていないので、屈折率 1.4 の面に垂直に当てたときの値で代える。
SURFACE = 0.028
# 毛穴の深さの目安。スキャンの凹凸には長さの単位が無いので、見た目で決めた。
RELIEF = 0.04


def ramp(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def spot(x, y, at, extent):
    return np.exp(-(((x - at[0]) / extent[0]) ** 2) - ((y - at[1]) / extent[1]) ** 2)


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), np.float32) / 255


def enlarge(image, size):
    row, column = (np.mgrid[0:size, 0:size] + 0.5) / size
    h, w = image.shape[:2]
    return bilinear(image.astype(np.float32), column * w, row * h)


def blur(image, mm, weight=None):
    """UV の横と縦で 1 画素の長さが違うので、mm で指定してぼかす。"""
    sigma = mm * SIZE / 310, mm * SIZE / 210
    if image.ndim == 3:
        sigma = *sigma, 0
    if weight is None:
        return gaussian_filter(image, sigma)
    w = weight[..., None] if image.ndim == 3 else weight
    total = gaussian_filter(w.astype(np.float32), sigma)
    return gaussian_filter(image * w, sigma) / np.maximum(total, 1e-4)


def regions(where):
    """頭の上の位置（mm）から、スキャンを使う所と元の画像を残す所を分ける。"""
    x, y, z = np.moveaxis(where, -1, 0)
    a = abs(x)
    face = ramp(y, 1412, 1432) * (1 - ramp(y, 1640, 1664))
    # 後頭部は髪に隠れる。うなじから下だけに使う。
    face *= np.maximum(ramp(z, -45, -20), 1 - ramp(y, 1496, 1516))
    # 耳は形が違いすぎて重ならない。
    face *= 1 - ramp(a, 74, 79) * ramp(y, 1528, 1536) * (1 - ramp(y, 1600, 1606))
    # 鼻の下は、鼻の穴だけを残す。
    nostril = spot(a, y, (10, 1541), (6.5, 3.4)).clip(0, 1)
    lips = ramp(1.22 - np.hypot(a / 27, (y - 1519) / 8.6), 0, 0.16)
    lids = ramp(1.3 - np.hypot((a - 32) / 21.5, (y - 1585.5) / 8), 0, 0.3)
    brow = ramp(1.4 - np.hypot((a - 33) / 27, (y - 1600) / 7.5), 0, 0.4)
    keep = np.maximum.reduce([ramp(nostril, 0.3, 0.8), lips, lids]) * ramp(z, 0, 20)
    beard = np.maximum(
        ramp(1530 - y + 0.25 * (a - 20).clip(0), 0, 26) * ramp(z, 30, 60),
        spot(a, y, (8, 1533), (24, 6)),
    )
    # 頬の横から耳の前にもひげがある。
    beard = np.maximum(beard, ramp(a, 50, 62) * (1 - ramp(y, 1556, 1578)))
    # 下まぶたは目の開き方が違い、しわが筋になってずれる。
    crease = ramp(1.7 - np.hypot((a - 32) / 21, (y - 1576) / 7), 0, 1)
    # 小鼻の溝も位置が少しずれ、二重の線になる。
    wing = spot(a, y, (16, 1547), (8, 8))
    relief = np.maximum(face * (1 - keep), 0.7 * lips * ramp(z, 0, 20))
    relief *= (1 - brow) * (1 - 0.9 * crease) * (1 - 0.9 * wing)
    relief *= 1 - 0.5 * beard.clip(0, 1) * (1 - lips)
    return face * (1 - keep), brow, beard.clip(0, 1), keep, lids, crease, lips, relief


def oval(where, at, extent):
    """左右の同じ所にある楕円の範囲。縁は半径の半分の幅でぼかす。"""
    a, y = abs(where[..., 0]), where[..., 1]
    return ramp(
        1.5 - np.hypot((a - at[0]) / extent[0], (y - at[1]) / extent[1]), 0, 0.5
    )


def fold(where, lips):
    """小鼻の横から口角の外へ下りる溝の範囲。小鼻と唇は含めない。"""
    a, y = abs(where[..., 0]), where[..., 1]
    top, way = np.array((25, 1541)), np.array((12, -21))
    t = (((a - top[0]) * way[0] + (y - top[1]) * way[1]) / (way @ way)).clip(0, 1)
    gap = np.hypot(a - top[0] - t * way[0], y - top[1] - t * way[1])
    wing = ramp(spot(a, y, (16, 1547), (8, 8)), 0.1, 0.4)
    return (
        (1 - ramp(gap, 5, 10)) * ramp(where[..., 2], 20, 40) * (1 - wing) * (1 - lips)
    )


def throat(where):
    """首の範囲。横では耳の下まで首なので、正面より高い所まで含める。"""
    y, z = where[..., 1], where[..., 2]
    side = 1 - ramp(z, 35, 85)
    low = 1452 + 36 * side
    return 1 - ramp(y, low, low + 22 + 16 * side)


def tone(where):
    y = where[..., 1]
    values = {k: np.log(np.array(v) - SURFACE) for k, v in MEASURED.items()}
    up = ramp(y, 1575, 1605)[..., None]
    down = (1 - ramp(y, 1492, 1522))[..., None]
    neck = throat(where)[..., None]
    mix = values["cheek"] * (1 - up) + values["forehead"] * up
    mix = mix * (1 - down) + values["chin"] * down
    return (mix * (1 - neck) + values["neck"] * neck).astype(np.float32)


def shave(log, brow, beard):
    """ひげ、眉、ほくろの細い影を弱める。肌の濃淡は残す。"""
    small = log[::4, ::4]
    around = np.stack([median_filter(small[..., k], 11) for k in range(3)], -1)
    around = enlarge(gaussian_filter(around, (1.5, 1.5, 0)), SIZE)
    # ほくろ、傷、赤い点は、その人だけの特徴なので残さない。
    detail = (log - around).clip(-0.16, 0.07)
    dark = detail.mean(-1, keepdims=True)
    limit = 0.05
    over = np.minimum(dark + limit, 0)
    detail = (detail - over * (0.55 + 0.37 * beard)[..., None]) * (1 - 0.6 * beard)[
        ..., None
    ]
    return around + detail * (1 - brow)[..., None]


def borrow(image, trust, down, strength=1.0):
    """スキャンを使えない所を、同じ側の頬の細部で埋める。down は借りる所までの下向きの長さ（mm）。"""
    row, column = np.mgrid[0:SIZE, 0:SIZE]
    row = (row + round(SIZE * down / 310)).clip(0, SIZE - 1)
    column = column + np.where(column < SIZE / 2, 1, -1) * round(SIZE * 0.108)
    weight = trust if image.ndim == 2 else trust[..., None]
    return image * weight + (image * weight)[row, column] * (1 - weight) * strength


def main():
    source, folder, out = map(Path, sys.argv[1:4])
    model = hero(source)
    points, normals, uv, faces = model
    found, _, trust, _ = correspond(model, scan(folder / "head.OBJ"))
    where, _ = position_map(points, uv, faces, 1024)
    where = enlarge(where, SIZE)
    coords = enlarge(found, SIZE)
    trust = enlarge(trust[..., None], SIZE)[..., 0]
    mask, brow, beard, keep, lids, crease, lips, relief = regions(where)
    # 目尻と眉間のしわは、その人の年齢が出るので使わない。
    corner = oval(where, (60, 1584), (15, 13))
    bridge = oval(where, (0, 1591), (11, 8))

    def detail(image):
        # 目尻の肌は頬よりきめが細かいので、借りた細部を弱める。
        image = borrow(borrow(image, trust, 20), 1 - corner, 42, 0.5)
        calm = 1 - 0.8 * bridge
        return image * (calm if image.ndim == 2 else calm[..., None])

    skin = linear(load(folder / "lambertian.jpg")).astype(np.float32)
    n = skin.shape[0]
    log = np.log(bilinear(skin, coords[..., 0] * n, coords[..., 1] * n).clip(0.01))
    log = shave(log, brow, beard)

    # 広い色の差は、スキャンした人の平均からの違いだけを使う。ひげの青みはさらに弱める。
    # 眉の下には、まわりの肌の色を広げる。
    sure = trust * (1 - corner) * (1 - bridge)
    clear = mask * sure * (1 - brow) ** 2 + 1e-3
    broad = blur(log, 9, clear)
    mean = (broad * clear[..., None]).sum((0, 1)) / clear.sum()
    middle = blur(log, 1.6, clear) - broad
    fine = log - middle - broad
    middle *= ((1 - brow) * (1 - 0.7 * crease))[..., None]
    fine *= ((1 - brow) * (1 - 0.8 * crease))[..., None]
    zone = (broad - mean) * (0.4 - 0.32 * beard)[..., None]
    # この人は頬と鼻の赤みが強い。赤と緑の差は、測定値の人たちに合わせて半分にする。
    level = zone.mean(-1, keepdims=True)
    # 鼻筋の両脇の濃淡と、鼻筋に沿った明るい帯は、撮影の光と陰が残ったもの。毛穴だけを使う。
    nose = oval(where, (0, 1570), (17, 16))[..., None]
    middle *= 1 - 0.75 * nose
    fine -= gaussian_filter(fine, (40, 1.5, 0)) * nose
    zone = level * (1 - 0.7 * nose) + (zone - level) * 0.5
    # 首の広い濃淡は、撮影の陰と、横のしわの赤みが大半を占める。
    neck = throat(where)[..., None]
    zone *= 1 - 0.8 * neck
    middle *= 1 - 0.5 * neck
    # 鼻筋の白い線は、撮影の照明の映り込みが残ったもの。
    ridge = spot(where[..., 0], where[..., 1], (0, 1568), (7, 20))
    middle *= ((0.9 - 0.65 * beard) * (1 - 0.8 * ridge))[..., None]
    near = blur(zone, 9, mask * sure + 1e-4)
    sure = sure[..., None]
    zone = zone * sure + near * (1 - sure)
    made = tone(where) + zone + middle * sure + detail(fine) * 1.3

    # 元の画像は、額の色が測定値に重なる倍率を掛けて明るさをそろえる。
    old = linear(enlarge(load(source / "Complexion.ppm"), SIZE)).astype(np.float32)
    u, v = int(SIZE * 0.5), int(SIZE * (1 - (1620 - 1405) / 310))
    sample = old[v - 30 : v + 30, u - 60 : u + 60].mean((0, 1))
    scale = (np.array(MEASURED["forehead"]) - SURFACE) / sample
    print("元の画像に掛ける倍率", scale.round(3))
    # 元の画像の左上の四角は手の色。手の甲の測定値に合わせる。
    side = round(SIZE * 184 / 1536)
    hand = old[:side, :side]
    hand *= (np.array(MEASURED["hand"]) - SURFACE) / hand.mean((0, 1)) / scale
    # もみあげと後頭部には、毛束のすき間を埋める髪の色が描いてある。
    dark = 1 - ramp(blur(old.mean(-1), 1.2), 0.30, 0.50)
    mask *= 1 - dark * ramp(abs(where[..., 0]), 48, 60)
    rest = np.log((old * scale).clip(0.002))
    # 唇、まぶた、鼻の穴は、まわりの肌との色の差を保ったまま新しい肌の色に寄せる。
    # まぶたの絵には、描いたときの光の斑点が残っているので、差を半分にする。
    near = mask * (1 - brow) + 1e-4
    around, shift = blur(made, 5, near), blur(made - rest, 5, near)
    moved = around + (rest + shift - around) * (0.85 - 0.4 * lids)[..., None]
    rest += (moved - rest) * keep[..., None]
    color = np.exp(rest + (made - rest) * mask[..., None])

    height = np.asarray(Image.open(folder / "bump.png"), np.float32)[..., None] / 65535
    n = height.shape[0]
    height = bilinear(height, coords[..., 0] * n, coords[..., 1] * n)[..., 0]
    height = height - blur(height, 1.4)
    cheek = (mask > 0.95) & (where[..., 1] > 1545) & (where[..., 1] < 1572)
    height *= RELIEF / height[cheek].std()
    groove = fold(where, lips)
    height = detail(height.clip(-0.2, 0.13)) * relief * (1 - 0.5 * groove)
    # 頬の横では UV が伸びる。頭の表面での実際の長さで傾きを求める。
    right, below = (np.gradient(blur(where, 1), axis=k) for k in (1, 0))
    across = np.linalg.norm(right, axis=-1).clip(0.05)
    along = np.linalg.norm(below, axis=-1).clip(0.05)
    slope = np.stack(
        [-np.gradient(height, axis=1) / across, np.gradient(height, axis=0) / along],
        -1,
    )
    normal = enlarge(load(source / "FlameNormal.ppm"), SIZE) * 2 - 1
    # 元の法線からは、計算で足した毛穴、額の線、唇の縦の線を除き、鼻と口の広い形だけを使う。
    normal = normal[..., :2] / normal[..., 2:].clip(0.2)
    smooth = np.maximum.reduce([mask, lips, corner])[..., None]
    normal *= 1 - 0.5 * groove[..., None]
    # 頭の形にも溝があり、横から日が当たると傷のような筋になる。なだらかな面へ向ける傾きを足して浅く見せる。
    face, _ = position_map(points, uv, faces, 1024, normals)
    face = enlarge(face, SIZE)
    face /= np.linalg.norm(face, axis=-1, keepdims=True)
    even = blur(face, 5)
    # シェーダーと同じく、法線に直交する 2 つの向きで傾きを表す。
    aside = right - (right * face).sum(-1, keepdims=True) * face
    aside /= np.linalg.norm(aside, axis=-1, keepdims=True).clip(1e-4)
    frame = np.stack([aside, np.cross(face, aside)], -2)
    lean = (frame @ even[..., None])[..., 0]
    lean /= (even * face).sum(-1, keepdims=True).clip(0.2)
    slope += lean * (0.9 * groove)[..., None]
    slope += blur(normal, 1.3) * smooth + normal * (1 - smooth)
    normal = np.concatenate([slope, np.ones_like(slope[..., :1])], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)

    out.mkdir(parents=True, exist_ok=True)
    pictures = {"color": encode(color), "normal": normal * 0.5 + 0.5}
    for name, image in pictures.items():
        data = (image * 255).round().clip(0, 255).astype(np.uint8)
        Image.fromarray(data).save(out / f"{name}.png")
        Image.fromarray(data).save(out / f"{name}.webp", quality=92, method=4)
    # 保存した画像を読み直して測る。首は正面だけを使う。
    color = linear(load(out / "color.webp"))
    spots = {
        "頬": (45, 1553),
        "額": (0, 1620),
        "鼻": (0, 1552),
        "顎": (0, 1478),
        "首": (0, 1445),
    }
    for name, at in spots.items():
        near = np.hypot(where[..., 0] - at[0], where[..., 1] - at[1]) < 5
        near &= (mask > 0.9) & (where[..., 2] > 22)
        c = np.median(color[near], 0)
        print(name, c.round(3), "赤と緑の比", round(float(c[0] / c[1]), 2))


main()
