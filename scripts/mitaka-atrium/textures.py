"""材質の色、微細な凹凸、摩耗に沿った粗さを同じ乱数場から作る。"""

import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image
from prints import posters

# 材質名と共通の地肌、仕上げの sRGB、金属度、法線の振幅。
SURFACES = {
    "Enamel": ("paint", "d4d4ca", 0, 0.38),
    "Joint": ("paint", "afb0a5", 0.14, 0.44),
    "Ivory": ("paint", "d5cfc2", 0, 0.26),
    "Bronze": ("drawn", "423539", 0.69, 0.4),
    "Angle": ("drawn", "574b4d", 0.78, 0.38),
    "Steel": ("drawn", "b7b7b5", 0.92, 0.42),
    "Satin": ("drawn", "959599", 0.87, 0.6),
    "Aluminium": ("drawn", "bfbfbc", 0.77, 0.65),
    "Gold": ("drawn", "d4a661", 0.76, 0.5),
    "Panel": ("porcelain", "d7ccba", 0.02, 0.32),
    "Veneer": ("timber", "d7945c", 0, 0.48),
    "Edge": ("timber", "78533f", 0, 0.49),
    "Glass": ("glass", "a6c1b7", 0, 0.12),
    "Frost": ("glass", "cbd0c8", 0, 0.45),
    "Trim": ("glass", "48655e", 0.32, 0.24),
    "Opal": ("silk", "ded3c8", 0, 0.21),
    "Diffuser": ("silk", "dfd3de", 0, 0.18),
    "Spot": ("glass", "dfd9d2", 0.05, 0.08),
    "Downlight": ("glass", "dbd3cc", 0.05, 0.08),
    "Lens": ("glass", "41414c", 0.24, 0.14),
    "Casing": ("rubber", "3e3943", 0.11, 0.58),
    "BeltUp": ("rubber", "37343d", 0.09, 0.56),
    "BeltDown": ("rubber", "37343d", 0.09, 0.56),
    "Tread": ("grooves", "57555b", 0.75, 0.62),
    "Plate": ("grooves", "979698", 0.8, 0.44),
    "Amber": ("paint", "dbac43", 0.1, 0.42),
    "Stop": ("paint", "be393c", 0.1, 0.37),
    "Leaf": ("leaf", None, 0, 0.66),
    "Stalk": ("timber", "65703f", 0, 0.56),
    "Soil": ("porcelain", "534539", 0, 0.91),
    "Banner": ("banner", None, 0, 0.56),
    "Market": ("market", None, 0, 0.38),
    "Schedule": ("schedule", None, 0, 0.34),
    "Directory": ("directory", None, 0, 0.38),
    "Safety": ("safety", None, 0, 0.33),
    "Platform": ("platform", None, 0, 0.205),
    "Stairs": ("stairs", None, 0, 0.22),
    "Notice": ("notice", None, 0.2, 0.36),
    "Direction": ("direction", None, 0, 0.42),
    "Crimson": ("paint", "a2324f", 0.19, 0.27),
}
# この 3 枚は同じ UV。粗さの B は金属基材が露出する割合。塗装面では係数を 0 にする。
FINISHES = {
    "paint": (0.54, 512),
    "drawn": (0.32, 512),
    "porcelain": (0.52, 512),
    "timber": (0.51, 1024),
    "glass": (0.21, 512),
    "silk": (0.47, 512),
    "rubber": (0.36, 512),
    "grooves": (0.42, 512),
    "leaf": (0.48, 256),
}
ROOT = Path(".work/atrium")
WORK = ROOT / "maps"
PI = np.pi


def norm(v):
    return (v - v.mean()) / max(1e-7, v.std())


def periodic(rng, n, w, h):
    rows = rng.standard_normal((h, w))
    x, y = np.arange(n) * (w / n), np.arange(n) * (h / n)

    def blend(at, a):
        i = at.astype(int)
        d = at - i
        d = d * d * (3 - 2 * d)
        return a[:, i] + d * (a[:, (i + 1) % a.shape[1]] - a[:, i])

    return norm(blend(y, blend(x, rows).T).T)


def wear(rng, x, y):
    # 拭いた跡は円弧、指紋は流線を曲げ、指先だけに残す。
    dust = x * 0
    for _ in range(7):
        dx, dy = [(u - rng.random() + 0.5) % 1 - 0.5 for u in (x, y)]
        t = rng.random() * PI
        u, v = np.cos(t) * dx - np.sin(t) * dy, np.sin(t) * dx + np.cos(t) * dy
        d = np.hypot(u, (v - 0.007 * np.sin(u * 84)) * 0.71)
        dust += np.exp(-((d / 0.031) ** 3)) * (0.8 + 0.44 * np.sin(d * 1190))
    scratch = x * 0
    for _ in range(24):
        dx, dy = [(u - rng.random() + 0.5) % 1 - 0.5 for u in (x, y)]
        arc = np.hypot(dx, dy)
        scratch += np.exp(
            -(((arc - rng.uniform(0.1, 0.41)) * rng.uniform(340, 800)) ** 2)
            - (dx / rng.uniform(0.024, 0.11)) ** 2
        )
    return dust, scratch


def ivy(rng, x, y, fine, grain):
    u, v = (x - 0.5) * 2.0, y
    # 三つの側脈を葉の裂片まで伸ばし、主脈の左右で小脈の始まる位置をずらす。
    dist = abs(u)
    primary = np.exp(-((u / (0.022 - 0.014 * v)) ** 2))
    for slope, reach, base in (
        (0.15, 0.93, 0.21),
        (0.52, 0.83, 0.25),
        (1.17, 0.54, 0.45),
    ):
        vein = v - base - dist * slope + 0.105 * dist**2
        primary += np.exp(-((vein * 116) ** 2) - (dist / reach) ** 6)
    small = abs((13 * (v - 0.51 * dist + 0.15 * dist**2) + 0.05 * grain) % 1 - 0.5)
    hair = np.exp(-((small / 0.065) ** 2))
    glow = 0.4 * np.exp(-dist * 2) + 0.16 * grain + 0.13 * fine
    colour = np.array([56, 92, 54]) + glow[..., None] * [26, 24, 15]
    colour += (primary + 0.38 * hair)[..., None] * [64, 49, 28]
    # 葉先と縁の細い斑。葉形によって白斑にかかる面積が変わる。
    edge = np.clip(
        (dist + 1.23 * np.maximum(0, v - 0.46) + 0.095 * grain + 0.052 * fine - 0.815)
        * 9,
        0,
        1,
    )
    colour += edge[..., None] * [101, 79, 96]
    relief = 0.72 * primary + 0.13 * hair + 0.061 * fine + 0.15 * grain
    return colour, relief


def make(kind):
    mean, size = FINISHES[kind]
    rng = np.random.default_rng(409 + list(FINISHES).index(kind))
    y, x = np.indices((size, size)) / size
    dust, scratch = wear(rng, x, y)
    fleck = rng.standard_normal(x.shape)
    fine = periodic(rng, size, 103, 103)
    grain = periodic(rng, size, 15, 15)
    clouds = periodic(rng, size, 5, 6)
    fibres = periodic(rng, size, 3, size)
    relief = 0.48 * fine + 0.52 * fleck
    patina = 0.29 * clouds + 0.24 * grain + 0.34 * fine + 0.47 * fleck
    grey = 4.2 * grain + 1.35 * fine + 2 * fleck - 3 * scratch
    if kind == "drawn" or kind == "glass":
        patina += 1.1 * dust + 0.44 * scratch + 0.25 * fibres
        grey = 0.45 * grey - 3 * dust + 5.7 * fibres
        relief = 0.93 * fibres + 0.32 * fleck - 0.35 * scratch
        if kind == "glass":
            relief = 0.74 * clouds + 0.07 * fine + 0.22 * scratch
            grey *= 0.38
    elif kind == "timber":
        field = y * 60 + 0.21 * clouds + 0.064 * grain
        veins = np.sin(2 * PI * field) + 0.28 * np.sin(6 * PI * field)
        grey = 6 * fibres + 3 * veins + 3 * grain + 4 * periodic(rng, size, 3, 74)
        patina += 0.45 * fibres + 0.3 * veins
        relief = fibres + 0.3 * veins + 0.15 * fleck
    elif kind == "silk":
        relief = 0.72 * (
            np.cos(2 * PI * (x * 161 + 0.21 * grain)) + np.sin(2 * PI * y * 153)
        )
        patina += 0.22 * relief
        grey = 0.88 * relief + 0.73 * grain + 1.23 * fleck
    elif kind == "rubber":
        grey = 1.5 * fine + 2 * fleck + 2 * fibres + 4 * dust
        patina += 0.51 * fibres + 1.3 * dust + 0.42 * scratch
        relief += scratch - 0.27 * dust
    elif kind == "grooves":
        grey = 1.5 * fine + 3 * fleck + 3 * fibres
        patina += 0.24 * fibres + 0.65 * dust
        relief += 0.43 * fibres
    elif kind == "porcelain":
        grey = 1.55 * fine + 1.55 * clouds + 1.77 * fleck
        relief = 0.27 * fine + 0.8 * fleck
    else:
        patina += 0.19 * scratch
        grey += np.minimum(-0.35, 2 * clouds)
    if kind == "leaf":
        colour, relief = ivy(rng, x, y, fine, grain)
    else:
        colour = 220 + grey[..., None] * [0.94, 1, 1.02]
    a = np.stack(
        [np.roll(relief, 1, axis) - np.roll(relief, -1, axis) for axis in (1, 0)],
        axis=-1,
    ) * [0.17, -0.17]
    normal = np.dstack((a, np.ones_like(x)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    occlusion = np.clip(0.98 + 0.025 * relief, 0.78, 1)
    rough = np.clip(mean + 0.084 * norm(patina), 0.085, 0.93)
    mask = np.clip(0.95 - 0.10 * dust - 0.043 * scratch + 0.028 * fine, 0.5, 1)
    return [
        np.clip(colour, 40, 235),
        (normal * 0.5 + 0.5) * 255,
        np.dstack((occlusion, rough, mask)) * 255,
    ]


def encode(name):
    base = WORK / (name + ".png")
    color = name.endswith("-color")
    options = [
        "-ktx2",
        "-mipmap",
        "-mip_filter",
        "box",
        "-uastc",
        "-uastc_level",
        "2",
        "-uastc_rdo_l",
        ".58",
        "-uastc_rdo_m",
        # 複数のスレッドで同じ掲示を圧縮すると、結果が変わることがある。
        # 画像ごとに 1 スレッドに固定し、別の画像は並行して処理する。
        "-max_threads",
        "1",
        "-ktx2_zstandard_level",
        "14",
    ]
    options.extend(["-mip_srgb"] if color else ["-linear", "-mip_linear"])
    stamp = sha256(base.read_bytes() + str(options).encode()).hexdigest()
    target = base.with_suffix(".ktx2")
    saved = base.with_suffix(".sha256")
    if not target.exists() or not saved.exists() or saved.read_text() != stamp:
        subprocess.run(
            [
                os.getenv("BASISU", "basisu"),
                *options,
                "-file",
                str(base),
                "-output_file",
                str(target),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        saved.write_text(stamp)
    return target.stat().st_size


def main():
    WORK.mkdir(exist_ok=True, parents=True)
    manifest = {}
    names = []
    for kind in FINISHES:
        for channel, layer in zip(("color", "normal", "orm"), make(kind)):
            name = kind + "-" + channel
            pixels = np.uint8(np.round(layer))
            Image.fromarray(pixels).save(WORK / (name + ".png"), compress_level=2)
            names.append(name)
    for kind, pic in posters():
        name = kind + "-color"
        # 小さな活字の境界は UASTC 変換時に明暗が振れやすいので、インクに余裕を取る。
        low, high = (54, 210) if kind == "schedule" else (48, 219)
        Image.fromarray(np.uint8(np.clip(np.asarray(pic), low, high))).save(
            WORK / (name + ".png")
        )
        names.append(name)
    for name, (kind, tint, metal, depth) in SURFACES.items():
        rgb = list(bytes.fromhex(tint)) if tint else [220] * 3
        factor = [min(1, ((v + 14.025) / (220 + 14.025)) ** 2.4) for v in rgb]
        skin = kind if kind in FINISHES else "silk"
        manifest[name] = {
            "kind": kind,
            "skin": skin,
            "factor": factor,
            "metal": metal,
            "depth": depth,
            "repeat": 2048 / FINISHES[skin][1] if tint else 1,
        }
    (ROOT / "materials.json").write_text(json.dumps(manifest))
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name, size in zip(names, pool.map(encode, names)):
            print(name, size, flush=True)


if __name__ == "__main__":
    main()
