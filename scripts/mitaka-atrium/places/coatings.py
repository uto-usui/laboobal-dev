"""共通の PBR 素材と、区画ごとの地肌・印刷物を焼く。"""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from math import ceil
from pathlib import Path
from unicodedata import normalize

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import textures


@lru_cache(maxsize=180)
def font(size, weight=6):
    key = (
        normalize("NFD", f"ヒラギノ角ゴシック W{weight}.ttc")
        if isinstance(weight, int)
        else weight + ".ttf"
    )
    return ImageFont.truetype(key, round(size))


def text(draw, x, y, caption, size, color, weight=6, anchor="mm", **opts):
    draw.text(
        (x, y), caption, fill=color, font=font(size, weight), anchor=anchor, **opts
    )


def ink(size, bg):
    pic = Image.new("RGB", size, bg)
    return pic, ImageDraw.Draw(pic)


def surface(kind, tint, metal=0, depth=0.42, **attrs):
    return (kind, tint, metal, depth, attrs)


def stone():
    size = 1024
    rng = np.random.default_rng(314)
    grain = rng.normal(size=(size, size))
    grains = textures.periodic(rng, size, 606, 567)
    dust = textures.periodic(rng, size, 83, 96)
    mineral = np.clip(grains * 0.19 - 0.32, -0.9, 0.9)
    crack = textures.periodic(rng, size, 221, 189)
    l = (
        213
        + grain * 9.5
        + dust * 3
        + grains * 11
        - 57 * (mineral < -0.58)
        - 21 * (crack > 1.6)
    )
    rgb = np.stack((l + grain, l + 2, l + 4 * crack), axis=-1)
    h = grain * 0.19 + grains * 0.26 + crack * 0.12
    normals = np.stack(
        [np.roll(h, 1, i) - np.roll(h, -1, i) for i in (1, 0)]
        + [np.ones_like(l) * 2.3],
        axis=-1,
    )
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    mr = np.stack(
        [
            0.95 + 0.035 * grains,
            np.clip(0.48 + 0.072 * grain + 0.056 * dust, 0.28, 0.92),
            np.ones_like(l),
        ],
        axis=-1,
    )
    return np.clip(rgb, 53, 232), 127.5 * (normals + 1), np.clip(mr, 0, 1) * 255


def build(site, palette, art, custom=None):
    base = Path(".work") / site
    textures.WORK = work = base / "maps"
    work.mkdir(exist_ok=True, parents=True)
    needs = json.loads((base / "used.json").read_text())
    common = {k: (*v, {}) for k, v in textures.SURFACES.items() if v[1]}
    common["Glazing"] = surface("glass", "b1cfc2", 0, 0.12, alpha=0.118)
    common.update(palette)
    names = []
    manifest = {}
    skins = set()
    for key in needs:
        if key in art:
            skin = "silk"
            kind = key.lower()
            pic, attrs = art[key]
            image = pic()
            low, high = attrs.get("range", (50, 214))
            colors = Image.fromarray(
                np.uint8(np.clip(np.asarray(image.convert("RGB")), low, high))
            )
            name = kind + "-color"
            colors.save(work / (name + ".png"), compress_level=2)
            names.append(name)
            attrs = {**attrs, "weave": [ceil(d / 460) for d in image.size]}
            tint, metal, depth = "dcdcdc", 0, 0.24
            repeat = 1
        else:
            kind, tint, metal, depth, attrs = common[key]
            skin = kind
            resolution = textures.FINISHES.get(kind, (0, 1024))[1]
            repeat = attrs.get("density", 2048) / resolution
        skins.add(skin)
        factor = [
            min(1, ((v + 14.025) / (220 + 14.025)) ** 2.4) for v in bytes.fromhex(tint)
        ]
        manifest[key] = {
            "kind": kind,
            "skin": skin,
            "factor": factor,
            "metal": metal,
            "depth": depth,
            "repeat": repeat,
            **attrs,
        }
    for kind in sorted(skins):
        mats = {"granite": stone, **(custom or {})}
        layers = mats[kind]() if kind in mats else textures.make(kind)
        for label, layer in zip(("color", "normal", "orm"), layers):
            name = kind + "-" + label
            Image.fromarray(np.uint8(np.round(layer))).save(
                work / (name + ".png"), compress_level=2
            )
            names.append(name)
    (base / "materials.json").write_text(json.dumps(manifest))
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name, amount in zip(names, pool.map(textures.encode, names)):
            print(name, amount, flush=True)


def crust():
    """同じ凹凸から衣の気泡、焼き色と油の残る部分を作る。"""
    size = 512
    rng = np.random.default_rng(618)
    cracking = textures.periodic(rng, size, 8, 9)
    glaze = textures.periodic(rng, size, 36, 43)
    salt = textures.periodic(rng, size, 159, 173)
    flour = rng.standard_normal((size, size))
    pit = np.maximum(0, -glaze - 0.86)
    skin = glaze * 0.59 + salt * 0.43 + flour * 0.24 - pit * 0.64
    heat = np.clip(
        0.87 * cracking + 0.49 * glaze + 0.24 * salt + 0.082 * flour, -2.2, 1.6
    )
    pigments = 191 + heat[..., None] * np.array([28, 37, 44]) - 11 * pit[..., None]
    norm = np.stack(
        [np.roll(skin, 1, i) - np.roll(skin, -1, i) for i in (1, 0)]
        + [np.full_like(skin, 2.18)],
        axis=-1,
    )
    norm /= np.linalg.norm(norm, axis=-1, keepdims=True)
    gloss = np.clip(
        0.397 + 0.077 * salt + 0.056 * glaze - 0.073 * cracking, 0.103, 0.85
    )
    mr = np.stack(
        [np.clip(0.946 + 0.08 * skin, 0.56, 1), gloss, np.ones_like(gloss)], axis=-1
    )
    return np.clip(pigments, 148, 227), 127.5 * (norm + 1), 255 * mr


def woven():
    size = 512
    y, x = np.indices((size, size)) / size
    rng = np.random.default_rng(542)
    slubs = textures.periodic(rng, size, 11, 17)
    twist = textures.periodic(rng, size, 58, 62)
    grain = rng.standard_normal(x.shape)
    across = np.cos(2 * np.pi * (x * 95 + 0.018 * twist))
    along = np.sin(2 * np.pi * (y * 93 + 0.021 * slubs))
    weave = (across + along) * 0.46 + 0.15 * grain + 0.031 * slubs
    gray = 208 + 6.68 * weave + 3.2 * twist + 1.55 * grain
    norm = np.stack(
        [np.roll(weave, 1, i) - np.roll(weave, -1, i) for i in (1, 0)]
        + [np.full_like(weave, 3.1)],
        axis=-1,
    )
    norm /= np.linalg.norm(norm, axis=-1, keepdims=True)
    mr = np.stack(
        [
            np.clip(0.96 + 0.049 * weave, 0.81, 1),
            np.clip(0.65 + 0.062 * grain + 0.064 * twist, 0.27, 0.94),
            np.ones_like(gray),
        ],
        axis=-1,
    )
    return (
        np.clip(gray[..., None] * [1, 0.997, 0.99], 82, 232),
        127.5 * (norm + 1),
        255 * mr,
    )
