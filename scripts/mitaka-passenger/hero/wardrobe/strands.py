"""毛束のアトラス。列ごとに密度の違う束を描き、色と透過、毛流れ・重なり・毛先の露出を別の画像に書く。
下端が根元、上端が毛先。0-3 は厚い束、4-5 は中くらい、6 は細い浮き毛、7 は隙間のない下毛。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from export import *

COLS, TW, TH = 8, 256, 1024
rng = np.random.default_rng(50)
color = np.zeros((TH, TW * COLS))
alpha = np.zeros((TH, TW * COLS))
height = np.zeros((TH, TW * COLS))
flowx = np.zeros((TH, TW * COLS))
t = np.linspace(0, 1, TH)  # 0 が根元


def strand(col, x0, x1, width, start, end, depth, tone, wave, bend=1.6):
    """列 col の中に 1 本描く。x は 0..1"""
    s = np.clip((t - start) / (end - start), 0, 1)
    phase = rng.uniform(0, 6.28)
    x = x0 + (x1 - x0) * s**bend + wave * np.sin(phase + s * rng.uniform(4, 9)) * s
    px = (np.clip(x, 0.035, 0.965) + col) * TW
    w = width * (1 - 0.82 * s**3) * np.clip((t - start) * TH / 5, 0, 1)
    live = (t >= start) & (t <= end)
    slope = np.gradient(px) / 1.0
    for dx in range(-6, 7):
        ix = np.floor(px).astype(int) + dx
        d = abs(ix + 0.5 - px)
        cover = np.clip(w + 0.5 - d, 0, 1) * live
        round_ = np.sqrt(np.clip(1 - (d / (w + 0.6)) ** 2, 0, 1))
        z = depth + 0.10 * round_
        rows = np.nonzero(cover > 0.02)[0]
        c = np.clip(ix[rows], col * TW + 3, (col + 1) * TW - 4)
        over = z[rows] * (cover[rows] > 0.18) > height[rows, c]
        r, q = rows[over], c[over]
        height[r, q] = z[rows][over]
        color[r, q] = tone * (0.72 + 0.28 * round_[rows][over])
        flowx[r, q] = slope[rows][over]
        alpha[rows, c] = np.maximum(alpha[rows, c], cover[rows])


def lock(col, count, spread, tip, ends, width, wave):
    # 太い芯から細い表の毛へ、奥から順に重ねる。先は数本ずつの小さな房に分かれる。
    fans = rng.uniform(0.5 - tip, 0.5 + tip, 7)
    for i in range(count):
        k = i / count
        x0 = 0.5 + rng.uniform(-1, 1) * spread
        f = fans[np.argmin(abs(fans - (0.5 + (x0 - 0.5) * tip / spread) + rng.normal(0, 0.05, 7)))]
        x1 = f + rng.normal(0, 0.030)
        end = np.clip(rng.uniform(*ends) - 0.25 * abs(x0 - 0.5), 0.3, 0.975)
        strand(
            col,
            x0,
            x1,
            width * rng.uniform(0.75, 1.25),
            rng.uniform(0, 0.13),
            end,
            0.12 + 0.7 * k,
            rng.uniform(0.62, 1.25),
            wave,
        )


lock(0, 150, 0.40, 0.24, (0.70, 0.97), 2.3, 0.010)
lock(1, 135, 0.38, 0.30, (0.62, 0.97), 2.3, 0.014)
lock(2, 125, 0.36, 0.20, (0.74, 0.97), 2.2, 0.010)
lock(3, 120, 0.40, 0.34, (0.58, 0.96), 2.2, 0.016)
lock(4, 58, 0.30, 0.26, (0.55, 0.97), 1.9, 0.020)
lock(5, 44, 0.26, 0.32, (0.50, 0.96), 1.8, 0.024)
for i in range(11):
    strand(
        6,
        0.5 + rng.uniform(-0.2, 0.2),
        0.5 + rng.uniform(-0.38, 0.38),
        rng.uniform(1.3, 1.9),
        0,
        rng.uniform(0.6, 0.97),
        0.3 + 0.04 * i,
        rng.uniform(0.8, 1.3),
        0.03,
    )
for i in range(620):
    a = rng.uniform(-0.05, 0.80)
    x = rng.uniform(0.02, 0.98)
    strand(
        7,
        x,
        x + rng.normal(0, 0.035),
        2.1,
        max(a, 0),
        min(a + rng.uniform(0.13, 0.30), 0.955),
        0.1 + 0.7 * i / 620,
        rng.uniform(0.6, 1.25),
        0.006,
        1,
    )
solid = np.clip((0.70 - t) / 0.08, 0, 1)[:, None]
alpha[:, 7 * TW + 2 : -2] = np.maximum(alpha[:, 7 * TW + 2 : -2], solid)
color[:, 7 * TW :] = np.where(color[:, 7 * TW :] > 0, color[:, 7 * TW :], 0.55)

# 透明な画素にも近くの毛の色を広げ、縮小したときに縁が黒くにじまないようにする
img = np.stack([color, height, flowx], -1)
img = spread(img, alpha > 0.3, 24)
color = np.where(img[..., 0] > 0, img[..., 0], 0.8)
height, flowx = img[..., 1], img[..., 2]
# 下毛は束の陰に沈ませる。明るいままだと、つむじに白い照りが出る
height[:, 7 * TW :] *= 0.42
color[:, 7 * TW :] *= 0.8
root = 0.36 + 0.64 * ease(t / 0.5)
base = np.array([0.0180, 0.0163, 0.0165])
rgb = base * (color * root[:, None])[..., None] * (1 + 0.35 * ease((t - 0.55) / 0.45))[:, None, None]
srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
n = np.stack([flowx, np.ones_like(flowx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
# 根元は上の束の陰に入る。ここが光ると、板の切り口が四角く見える
height *= 0.30 + 0.70 * ease(t / 0.42)[:, None]
tip = np.clip(0.18 + 0.82 * t[:, None] * np.ones_like(height), 0, 1) * (0.65 + 0.35 * height)
from PIL import Image

u8 = lambda a: (np.clip(a, 0, 1)[::-1] * 255 + 0.5).astype(np.uint8)
Image.fromarray(u8(np.concatenate([srgb, alpha[..., None]], -1)[::-1]), 'RGBA').transpose(
    Image.FLIP_TOP_BOTTOM
).save(OUT + '/Strands-Cards.png')
Image.fromarray(
    u8(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, height, tip], -1)[::-1]), 'RGBA'
).transpose(Image.FLIP_TOP_BOTTOM).save(OUT + '/BundleFlow.png')
print('>> atlas', alpha.mean(0).reshape(COLS, TW).mean(1).round(2))
