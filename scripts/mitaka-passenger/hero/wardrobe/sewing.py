"""縫い目、糸、ふくらみを高さと色の面に描く。長さの単位は m。"""

from garment import *
from scipy.ndimage import gaussian_filter


class Sewing:
    def __init__(self, shape):
        self.h, self.thread, self.dark = (np.zeros(shape) for _ in range(3))
        self.line = np.random.default_rng(4).random(4096) * 2 - 1

    def n1(self, s, scale):
        q = s / scale + 2000
        i = np.floor(q).astype(int)
        f = q - i
        f = f * f * (3 - 2 * f)
        return self.line[i % 4096] * (1 - f) + self.line[(i + 1) % 4096] * f

    def stitch(self, d, s, m, off, period=0.0034):
        w = np.exp(-(((d - off) / 0.00055) ** 2)) * m
        on = ease((abs(((s / period) % 1) - 0.5) * -2 + 1 - 0.18) / 0.25)
        self.h += w * (on * 0.00035 - 0.00022)
        self.thread = np.maximum(self.thread, w * on)

    def seam(self, d, s, m, rows=(0.0016, 0.0072), lap=0.0085, puck=0.00055, wide=0.011):
        m = m.astype(float)
        self.h -= m * 0.0009 * np.exp(-((d / 0.0010) ** 2))
        self.dark = np.maximum(self.dark, m * np.exp(-((d / 0.0011) ** 2)) * 0.75)
        self.h += m * 0.00045 * ease((d + 0.0004) / 0.0008) * ease((lap - d) / 0.0012)
        pucker = self.n1(s, 0.011) + 0.6 * self.n1(s + 7, 0.006)
        self.h += m * puck * pucker * np.exp(-(((d - 0.003) / wide) ** 2))
        for o in rows:
            self.stitch(d, s, m, o)

    def shade(self, m):
        self.dark = np.maximum(self.dark, m)


def flatten(nrm):
    """別の面を拾った画素の法線を平らに戻す"""
    n = nrm * 2 - 1
    k = ease((n[..., 2] - 0.45) / 0.3)[..., None]
    n = n * k + np.array([0, 0, 1.0]) * (1 - k)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def calm(n, hit, sigma=6):
    """布計算の格子（約 14 画素）の粒を消し、それより大きなしわだけを残す"""
    m = gaussian_filter(hit.astype(float), sigma) + 1e-4
    n = np.stack([gaussian_filter(n[..., k] * hit, sigma) / m for k in range(3)], -1)
    n = np.where(hit[..., None], n, [0, 0, 1.0])
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)


def crumple(q, scale, seed):
    """着ているうちに付く折りじわ。乱数の零点を尾根にして、鋭い山と広い谷を作る"""
    a = noise3(q, scale, seed) + 0.35 * noise3(q, scale * 0.47, seed + 50)
    return np.sqrt(np.clip(1 - 2.1 * abs(a), 0, 1) + 0.02) - 0.35


def ridge(q, texel, seed, width, density=0.5):
    """薄い布の折れ線。乱数の零点までの距離から、鋭い峰と平らな面を作る。q は折れ線の間隔を 1 とした座標"""
    a = noise3(q, 1.0, seed) + 0.25 * noise3(q, 0.43, seed + 50)
    gy, gx = np.gradient(a)
    d = a * texel / np.maximum(np.hypot(gx, gy), 1e-4)
    # 折れ線は途中で消える。全部つなげると格子や網目に見える
    live = ease((noise3(q * [0.9, 0.9, 0.9], 1.7, seed + 90) + density) / 0.5)
    # 片側を急に、反対側をなだらかに落とす
    side = np.where(d > 0, width * 0.55, width * 1.7)
    return np.exp(-abs(d) / side) * live


def convexity(n):
    c = -(np.gradient(n[..., 0], axis=1) + np.gradient(n[..., 1], axis=0))
    c = gaussian_filter(c, 8) / (gaussian_filter(abs(c), 40) + 1e-4)
    return np.clip(c * 1.6, -1.3, 2)


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return a * (1 - t) + np.asarray(b) * t
