"""架空の顔を頭の正面に投影し、肌の色、接空間法線、粗さを同じ UV で焼く。"""

from pathlib import Path

import bpy
import numpy as np
from mesh import ease, material, relief, texture

WIDTH, HEIGHT = 0.210, 0.310
ORIGIN = 1.405


def project_uv(x, y, z):
    # 頬より後ろは余白へ送る。手は顔の目鼻の色が載らない帯に置く。
    if y < 1.39:
        return (0.045 + x * 0.092, 0.92 + (y - 0.74) * 0.36)
    w = ease((0.11 - z) / 0.052)
    edge = np.copysign(0.084 + 0.014 * min(1, abs(z - 0.06) / 0.14), x)
    return (0.5 + ((1 - w) * x + w * edge) / WIDTH, (y - ORIGIN) / HEIGHT)


def sample_portrait(x, y):
    source = bpy.data.images.load(
        str(Path(__file__).with_name("complexion-source.png"))
    )
    source.colorspace_settings.name = "Non-Color"
    w, h = source.size
    data = np.empty(w * h * 4, dtype=np.float32)
    source.pixels.foreach_get(data)
    source_pixels = data.reshape(h, w, 4)[::-1, :, :3]
    # 元絵の顎、口、鼻下、目、眉と額の高さをモデルに合わせてから補間する。
    row = np.interp(
        y,
        [1.463, 1.486, 1.513, 1.537, 1.548, 1.5835, 1.598, 1.64, 1.661],
        [0.968, 0.888, 0.746, 0.602, 0.55, 0.394, 0.305, 0.105, 0.025],
    )
    center = np.interp(
        y, [1.46, 1.51, 1.55, 1.585, 1.65], [0.501, 0.515, 0.514, 0.508, 0.505]
    )
    stretch = np.interp(
        y, [1.47, 1.513, 1.544, 1.584, 1.627], [4.75, 5.19, 4.96, 4.63, 4.79]
    )
    sx = np.clip((center + x * stretch) * w, 0, w - 2)
    sy = np.clip(row * h, 0, h - 2)
    i, j = sx.astype(int), sy.astype(int)
    u, v = (sx - i)[..., None], (sy - j)[..., None]

    def line(k):
        return (1 - u) * source_pixels[k, i] + u * source_pixels[k, i + 1]

    return ((1 - v) * line(j) + v * line(j + 1)).astype(np.float32)


def face_material():
    size = 2048
    rng = np.random.default_rng(392)
    axis = (np.arange(size, dtype=np.float32) + 0.5) / size
    y = ORIGIN + axis[:, None] * HEIGHT
    x = (axis[None, :] - 0.5) * WIDTH
    a = abs(x)

    def patch(h, v, w, t):
        return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2)

    def ramp(value):
        s = np.clip(value, 0, 1)
        return s * s * (3 - 2 * s)

    # 目と眉は立体で描く。生え際と耳の外側にも元絵を持ち込まない。
    coverage = (
        ramp((y - 1.473) / 0.014)
        * ramp((1.647 - y) / 0.026)
        * ramp((0.067 - a - 0.021 * ramp((y - 1.587) / 0.042)) / 0.019)
    )
    eye = patch(0.031, 1.584, 0.016, 0.0058)
    brow = patch(0.031, 1.598, 0.022, 0.0058)
    coverage *= 1 - ramp(eye * 3.5)
    coverage *= 1 - ramp(brow * 2.4)
    original = sample_portrait(x, y)
    # 正面光の影を弱めて色の変化と細部を残す。鼻の穴と唇の境は頂点色で付ける。
    rgb = original / np.array([0.824, 0.673, 0.586], dtype=np.float32)
    value = rgb.mean(axis=2)
    pigment = rgb / (0.42 + 0.58 * value[..., None])
    skin = np.array([0.91, 0.741, 0.617], dtype=np.float32)
    color = skin * (1 + coverage[..., None] * (np.clip(pigment, 0.59, 1.23) - 1) * 0.66)
    red = patch(0.041, 1.553, 0.023, 0.017) + 0.75 * patch(0.008, 1.548, 0.012, 0.009)
    dark = patch(0.032, 1.574, 0.017, 0.0055)
    beard = patch(0.031, 1.493, 0.034, 0.016) + patch(0.012, 1.525, 0.015, 0.004)
    line = 1.513 - 0.0023 * (a / 0.023) ** 2 + 0.00088 * np.sin(205 * a)
    lips = patch(0.002, line, 0.022, 0.0062)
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
    color += (
        red[..., None] * [0.018, -0.009, -0.006]
        - dark[..., None] * [0.041, 0.043, 0.032]
        - lips[..., None] * [0.009, 0.051, 0.045]
        - beard[..., None] * [0.028, 0.017, 0.006]
    )
    color += (
        0.008 * pores + 0.23 * coverage * high - 0.114 * stubble - 0.036 * furrow
    )[..., None]
    relief_map = (
        0.000008 * pores
        + 0.000155 * coverage * high
        + 0.000054 * stubble
        - 0.000054 * furrow
    )
    for h in (1.612, 1.621, 1.628):
        relief_map -= 0.000052 * patch(
            0.012, h + 0.001 * np.sin(165 * a), 0.035, 0.00053
        )
    rough = 0.576 + 0.017 * pores - 0.13 * coverage * high + 0.058 * stubble
    rough -= 0.21 * patch(0.003, 1.558, 0.014, 0.024) + 0.114 * patch(
        0.008, 1.622, 0.047, 0.024
    )
    rough += 0.065 * dark - 0.145 * lips + 0.056 * furrow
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
