"""同じ座標から、膨らんだ皮の形、割れ目の焼き色、糖衣と粉糖の凹凸を作る。"""

from math import pi
from pathlib import Path

import numpy as np

flavours = ["Custard", "Cacao", "Berry", "Cookie"]
dimensions = (1536, 1024)
source = Path(".work/choux/oven")


def spherical(u, v):
    phi = (v - 0.5) * (pi - 0.037)
    r = np.cos(phi)
    return r * np.cos(u * 2 * pi), np.sin(phi), -r * np.sin(u * 2 * pi)


def wrinkle(x, y, z, k):
    # 生地を絞る向きと、焼けて膨らむ向きがずれて亀裂の谷ができる。
    a = 1.537 * k
    twist = np.sin(3.4 * y + 2.3 * z + a)
    seam = np.sin(5.2 * x + 1.58 * y + twist + 1.4 * a)
    seam += 0.81 * np.sin(5.86 * z - 2.48 * y + 0.26 * a)
    seam += 0.68 * np.sin(6.43 * y - 2.8 * x - 0.8 * z + 1.05 * a)
    crease = np.exp(-3.76 * seam * seam)
    hill = 0.34 * np.sin(5.12 * x + 3.24 * z + a) + 0.27 * np.cos(
        3.58 * y - 4.9 * z + 1.75 * a
    )
    hill += 0.34 * np.sin(3.93 * y + 3.42 * x - a) + 0.21 * np.cos(
        8.65 * z - 6.21 * x + 2.06 * a
    )
    grain = np.cos(14.6 * y + 7.7 * x - 4.3 * z + 1.01 * a) * np.sin(
        17.81 * z + 9.29 * y + a
    )
    return hill, crease, grain


def form(k, u, v):
    x, y, z = spherical(u, v)
    hill, crease, grain = wrinkle(x, y, z, k)
    r = 1 + 0.116 * hill - 0.073 * crease + 0.026 * grain
    # 底に焼き皿の平らな跡を残す。底面に近づくほど山の振れ幅を抑える。
    h = 0.0448 * y * (1 + (r - 1) * 1.23 * (1.02 - y * y))
    h = 0.5 * (h - 0.036 + np.sqrt((h + 0.036) ** 2 + 0.0000023))
    waist = r * (1 - 0.136 * y - 0.073 * y * y) * 0.0526
    return np.stack(
        (x * waist, h, z * waist * (0.941 + 0.042 * np.sin(k * 3.3))), axis=-1
    )


def blend(a, b, t):
    return np.asarray(a) + (np.asarray(b) - np.asarray(a)) * t[..., None]


def layers(k):
    w, h = dimensions
    u, v = np.meshgrid((0.5 + np.arange(w)) / w, (0.5 + np.arange(h)) / h)
    x, y, z = spherical(u, v)
    hill, crease, grain = wrinkle(x, y, z, k)
    rng = np.random.default_rng(34897 + k)
    a = k * 0.892
    # 一周して継ぎ目が出ないよう、大きな筋は球面上で組む。
    flake = (
        np.sin(39.6 * x + 21 * z + 1.2 * np.sin(46 * y) + a)
        + 0.61 * np.cos(61 * y - 17 * x + a)
        + 0.74 * np.sin(65.3 * z + y * 51 + 4 * hill + a)
    )
    pores = np.cos(166.1 * z + 39.1 * y - 31.0 * x + a) * np.cos(
        148.0 * x - 81.41 * y + 3.11 * flake
    )
    coarse = rng.standard_normal((h // 4, w // 4)).repeat(4, 0).repeat(4, 1)
    grain2 = rng.standard_normal((h, w))
    small = 0.32 * coarse + 0.216 * grain2 + 0.44 * pores
    blister = np.maximum(0, flake + 0.52 * small)
    pit = np.exp(-8.44 * (flake + 0.23 * pores) ** 2)
    # 上掛けしたクッキー生地が離れた縁は薄く、盛り上がりは濃いきつね色になる。
    cracks = np.sin(x * 23.05 + 2.2 * np.cos(37.0 * y + 6.7 * z) + grain) + np.cos(
        28.3 * z + 19.72 * y + 1.8 * hill + a
    )
    split = np.exp(-21 * (cracks + 0.135 * flake) ** 2)
    sugar = np.clip(
        (0.72 * y + 0.28 * hill + 0.25 * grain + 0.41 * small + 0.065 * grain2 - 0.583)
        * 2.96,
        0,
        1,
    )
    pale = np.clip(
        0.982 * crease
        + 0.27 * hill
        + 0.086
        + 0.34 * pit
        + 0.135 * small
        + 0.096 * grain,
        0,
        1,
    )
    shade = np.clip(
        0.44 + 0.32 * y + 0.21 * grain + 0.11 * flake + 0.09 * small, 0.12, 1
    )
    toasted = blend([113, 68, 54], [208, 134, 67], shade)
    skin = blend(toasted, [232, 180, 101], pale)
    height = blister * 0.328 - pit * 0.181 + 0.17 * pores + 0.38 * small + 0.28 * grain
    rough = 0.415 + 0.073 * grain + 0.062 * flake + 0.079 * small
    if k == 3:
        skin = blend(skin, [218, 166, 95], np.clip(blister * 0.32, 0, 1))
        height += 0.26 * blister
        sugar *= 0.74
    if k in [1, 2]:
        # 糖衣の縁は高さを少しずつ変え、ところどころ下へ垂らす。
        drip = (
            0.144
            + 0.073 * np.cos(17 * x + 4.54 * z + a)
            + 0.063 * np.sin(14 * z + 8 * x + grain + a)
        )
        coat = np.clip((y - drip) * 42, 0, 1)
        crack = np.clip(
            0.31 + hill * 0.26 + grain * 0.13 + 0.17 * flake + 0.062 * small, 0, 1
        )
        cocoa = blend([73, 54, 53], [132, 79, 62], crack)
        berry = blend([164, 61, 81], [238, 166, 166], crack)
        skin = blend(skin, cocoa if k == 1 else berry, coat)
        rough = rough * (1 - coat) + (0.235 + 0.11 * small + 0.046 * grain) * coat
        height = height * (1 - 0.81 * coat) + 1.37 * coat
        sugar *= 0.43
    mask = np.clip(1.0 - coat, 0, 1) if k in [1, 2] else 1.0
    skin = blend(skin, [228, 183, 115], mask * split * 0.79)
    skin = (
        skin
        * (1.0 - np.exp(-13.0 * (np.abs(cracks) - 0.33) ** 2) * 0.114 * mask)[..., None]
    )
    height += mask * (1.0 - split) * 0.85
    skin = blend(skin, [231, 220, 206], sugar)
    height += sugar * 0.42
    skin += np.clip(small[..., None] * [18, 17, 10], -24, 22)
    # 材質の設定は sRGB。ごく細い亀裂の KTX2 変換分をあらかじめ残す。
    skin = np.clip(skin, 61, 218)
    dx = (np.roll(height, 1, 1) - np.roll(height, -1, 1)) * 0.73
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.81
    normal = np.stack([dx, dy, np.ones_like(dx)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    mask = np.stack(
        [
            np.clip(1 - 0.126 * crease - 0.088 * pit + 0.038 * small, 0.69, 1),
            np.clip(rough, 0.102, 0.86),
            np.ones_like(x),
        ],
        axis=-1,
    )
    return skin, (normal + 1) * 127.5, mask * 255


if __name__ == "__main__":
    from PIL import Image

    source.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(flavours):
        for kind, pixels in zip(("color", "normal", "orm"), layers(i)):
            Image.fromarray(np.uint8(np.rint(pixels))).save(
                source / f"{name}-{kind}.png", compress_level=1
            )
