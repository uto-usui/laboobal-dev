"""瞳を基準にした採寸値から、左右それぞれのまぶたと眉を引く。"""

import json
from pathlib import Path

import numpy as np


class Curve:
    def __init__(self, points):
        self.x, self.y = np.array(points, dtype=float).T
        if not np.all(np.diff(self.x) > 0):
            raise ValueError("曲線の点を内側から外側へ並べてください")
        self.slope = np.gradient(self.y, self.x)

    def __call__(self, x):
        # 眼瞼の縁が点ごとに折れないよう、接線を共有する三次補間。
        i = np.searchsorted(self.x, x).clip(1, len(self.x) - 1) - 1
        h = self.x[i + 1] - self.x[i]
        t = np.clip((x - self.x[i]) / h, 0, 1)
        return (
            self.y[i] * (1 - t) ** 2 * (1 + 2 * t)
            + self.y[i + 1] * t * t * (3 - 2 * t)
            + h * t * (1 - t) * ((1 - t) * self.slope[i] - t * self.slope[i + 1])
        )


class EyeShape:
    def __init__(self, measurements):
        self.upper, self.lower, self.arch, self.base = (
            Curve(measurements[k]) for k in ("upper", "lower", "arch", "base")
        )

    def lid(self, u, v):
        # 眼窩との継ぎ目は維持。実測の横幅を既存の目頭と目尻の間に収める。
        x = self.upper.x[0] + (self.upper.x[-1] - self.upper.x[0]) * u
        height = (1 - v) * self.lower(x) + v * self.upper(x)
        # 頭の変形後の開口を測り、共通の眼窩で縦に伸びる分を入力側で戻す。
        return 1.05 + height * 0.975

    def brow(self, t):
        start = (self.arch.x[0] + self.base.x[0]) / 2
        stop = (self.arch.x[-1] + self.base.x[-1]) / 2
        x = start + (stop - start) * t
        upper, lower = self.arch(x), self.base(x)
        # 眉弓の変形後に資料の高さに来るよう、変形前の座標に戻す。
        y = 1585 + (upper + lower) * 0.5 - 3.8
        return x * 0.001, y * 0.001, (upper - lower) * 0.001


def load_eyes(path: Path):
    data = json.loads(path.read_text())
    return {-1: EyeShape(data["right"]), 1: EyeShape(data["left"])}
