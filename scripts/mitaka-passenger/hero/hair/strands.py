"""毛束の画像を描く。uv run --no-project --with numpy --with pillow python strands.py <strands.webp> [確認用の PNG]

8 列を横に並べ、濃淡、不透明度、毛の向き、重なりの 4 枚を縦に積んだ 1 枚の白黒画像にする。
RGBA の WebP にすると、canvas で読み戻すときに不透明度が掛かって色が崩れるため。
列の役割は、0〜2 が厚い束、3 が割れた束、4 と 5 がまばらな束、6 が 1〜3 本の毛を 4 組、7 が下毛。
"""

import sys

import numpy as np
from PIL import Image

COLS, TW, TH = 8, 256, 1024
rng = np.random.default_rng(812)
color, alpha, height, flow = (np.zeros((TH, TW * COLS)) for _ in range(4))
t = np.linspace(0, 1, TH)  # 0 が根元


def ease(v):
    v = np.clip(v, 0, 1)
    return v * v * (3 - 2 * v)


def strand(col, x0, x1, width, start, end, depth, tone, wave, bend=1.6, blunt=0.6, lo=0.03, hi=0.97):
    """列の中に 1 本描く。x は 0〜1。blunt が 1 なら、はさみで切ったように太いまま終わる。"""
    s = np.clip((t - start) / (end - start), 0, 1)
    phase = rng.uniform(0, 6.28)
    x = x0 + (x1 - x0) * s**bend + wave * np.sin(phase + s * rng.uniform(3, 8)) * s
    px = (np.clip(x, lo, hi) + col) * TW
    w = width * (1 - (0.85 - 0.62 * blunt) * s ** (3 + 4 * blunt)) * np.clip((t - start) * TH / 5, 0, 1)
    live = (t >= start) & (t <= end)
    slope = np.gradient(px)
    for dx in range(-6, 7):
        ix = np.floor(px).astype(int) + dx
        d = abs(ix + 0.5 - px)
        cover = np.clip(w + 0.5 - d, 0, 1) * live
        bulge = np.sqrt(np.clip(1 - (d / (w + 0.6)) ** 2, 0, 1))
        z = depth + 0.10 * bulge
        rows = np.nonzero(cover > 0.02)[0]
        c = np.clip(ix[rows], col * TW + 3, (col + 1) * TW - 4)
        over = z[rows] * (cover[rows] > 0.18) > height[rows, c]
        r, q = rows[over], c[over]
        height[r, q] = z[rows][over]
        color[r, q] = tone * (0.72 + 0.28 * bulge[rows][over])
        flow[r, q] = slope[rows][over]
        alpha[rows, c] = np.maximum(alpha[rows, c], cover[rows])


def lock(col, count, half, tips, width, wave, stray=0.10):
    """tips は、寄っていく先の (中心, 半幅, 終わり, 割合)。房ごとに長さも幅もそろえない。"""
    share = np.array([tip[3] for tip in tips])
    centres = np.array([tip[0] for tip in tips])
    for i in range(count):
        x0 = 0.5 + rng.uniform(-1, 1) * half
        # 近い房へ入りやすくし、毛どうしの交差を減らす。
        chance = share * np.exp(-(((x0 - centres) / 0.22) ** 2)) + 1e-6
        centre, spread, end, _ = tips[rng.choice(len(tips), p=chance / chance.sum())]
        loose = rng.random() < stray
        x1 = centre + rng.uniform(-1, 1) * spread * (2.2 if loose else 1)
        stop = end - abs(rng.normal(0, 0.085)) - (rng.uniform(0, 0.25) if rng.random() < 0.22 else 0)
        strand(
            col, x0, x1, width * float(np.clip(rng.lognormal(0, 0.28), 0.5, 1.9)), rng.uniform(0, 0.12),
            float(np.clip(stop, 0.3, 0.978)), 0.12 + 0.7 * i / count, rng.uniform(0.60, 1.28), wave,
            bend=rng.uniform(1.2, 2.0), blunt=0.7 if rng.random() < (0.38 if col < 3 else 0.12) else 0.05,
        )


lock(0, 235, 0.42, [(0.30, 0.15, 0.93, 1.0), (0.66, 0.20, 0.975, 1.3)], 1.45, 0.010)
lock(1, 215, 0.42, [(0.20, 0.09, 0.80, 0.6), (0.48, 0.14, 0.96, 1.2), (0.80, 0.10, 0.88, 0.8)], 1.45, 0.013)
lock(2, 200, 0.40, [(0.36, 0.22, 0.97, 1.4), (0.76, 0.11, 0.74, 0.7)], 1.45, 0.012)
lock(3, 140, 0.38, [(0.14, 0.06, 0.78, 0.6), (0.36, 0.08, 0.95, 1.0), (0.60, 0.05, 0.86, 0.6), (0.83, 0.08, 0.97, 0.9)], 1.4, 0.018, 0.18)
lock(4, 60, 0.32, [(0.28, 0.12, 0.90, 1.0), (0.68, 0.17, 0.97, 1.0)], 1.35, 0.022, 0.25)
lock(5, 30, 0.30, [(0.20, 0.10, 0.84, 0.8), (0.50, 0.12, 0.97, 1.0), (0.82, 0.08, 0.90, 0.7)], 1.3, 0.030, 0.35)
# 1〜3 本の毛。板の幅が 1〜2 mm しかないので、列の 1/4 に引き伸ばして描く。
for group in range(4):
    lo, hi = group / 4 + 0.028, (group + 1) / 4 - 0.028
    for k in range([1, 2, 1, 3][group]):
        x0 = rng.uniform(lo + 0.05, hi - 0.05)
        strand(
            6, x0, rng.uniform(lo + 0.02, hi - 0.02), rng.uniform(3.4, 6.2), 0, rng.uniform(0.80, 0.975), 0.5 + 0.1 * k,
            rng.uniform(0.85, 1.25), 0.02, blunt=0.25, lo=lo, hi=hi,
        )
for i in range(620):
    a, x = rng.uniform(-0.05, 0.80), rng.uniform(0.02, 0.98)
    strand(
        7, x, x + rng.normal(0, 0.035), 2.1, max(a, 0), min(a + rng.uniform(0.13, 0.30), 0.955), 0.1 + 0.7 * i / 620,
        rng.uniform(0.6, 1.25), 0.006, 1, 0.1,
    )
solid = np.clip((0.70 - t) / 0.08, 0, 1)[:, None]
alpha[:, 7 * TW + 2 : -2] = np.maximum(alpha[:, 7 * TW + 2 : -2], solid)
color[:, 7 * TW :] = np.where(color[:, 7 * TW :] > 0, color[:, 7 * TW :], 0.55)


def bleed(layers, known, rounds):
    """透明な画素にも近くの毛の値を広げる。縮小したときに縁が黒くにじまないようにするため。"""
    layers, known = layers.copy(), known.copy()
    for _ in range(rounds):
        total, count = np.zeros_like(layers), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(layers, (dy, dx), (0, 1)) * k[..., None]
            count += k
        fill = ~known & (count > 0)
        layers[fill] = total[fill] / count[fill][:, None]
        known |= fill
    return layers, known


layers, known = bleed(np.stack([color, height, flow], -1), alpha > 0.3, 40)
color = np.where(known, layers[..., 0], 0.8)
height, flow = layers[..., 1], layers[..., 2]
# 下毛は上の束より少しだけ沈ませる。暗くしすぎると、束のすき間が黒い点に見える。
height[:, 7 * TW :] = 0.22 + 0.52 * height[:, 7 * TW :]
height *= 0.30 + 0.70 * ease(t / 0.42)[:, None]
turn = flow / np.sqrt(flow**2 + 1)
# 毛先が画像の上に来る向きで積む。
planes = [color / 1.35, alpha, turn * 0.5 + 0.5, height]
sheet = (np.clip(np.concatenate([p[::-1] for p in planes]), 0, 1) * 255 + 0.5).astype(np.uint8)
Image.fromarray(sheet, 'L').save(sys.argv[1], quality=80, method=6)
if len(sys.argv) > 2:
    Image.fromarray(sheet, 'L').save(sys.argv[2])
print('>> cover', alpha.mean(0).reshape(COLS, TW).mean(1).round(2))
