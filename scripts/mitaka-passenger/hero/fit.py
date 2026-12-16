"""設定画と顔の三面図から頭の変位を解く。単位は mm、奥から手前を +Z とする。"""

import numpy as np

from study.settings import profile


def solve(settings=None):
    if settings is None:
        settings = profile(11)["fit"]
    eye_compression = settings["eye_compression"]
    corner_lift = settings["corner_lift"]
    # 左右対称のガウス基底で、輪郭と各パーツを同時に近似。局所的な折れを抑える。
    pairs = np.array(settings["anchors"], dtype=float)
    pairs = np.concatenate([pairs, pairs[pairs[:, 0, 0] > 0] * [-1, 1, 1]])
    source, target = pairs.transpose(1, 0, 2)
    scale = np.array([29, 24, 39])
    centers = source / scale

    def basis(xyz):
        p = xyz / scale
        d2 = (
            (p * p).sum(axis=1)[:, None]
            + (centers * centers).sum(axis=1)
            - 2 * p @ centers.T
        )
        return np.exp(-0.5 * d2)

    kernel = basis(source)
    weights = np.linalg.solve(kernel + np.eye(len(source)) * 0.11, target - source)

    def fitted(xyz):
        out = xyz.copy()
        for i in range(0, len(xyz), 8192):
            part = slice(i, i + 8192)
            out[part] += basis(xyz[part]) @ weights
        # まぶたと眼球の見える高さを同じ割合で下げる。隣接する面でも変位は連続。
        x, y, z = out.T
        a = abs(x)

        def patch(h, v, w, t):
            return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2) * np.clip(
                (z - 93) / 27, 0, 1
            )

        y -= eye_compression * (y - 1585) * patch(31, 1585, 19, 8)
        # 資料の目の下は頬まで緩くつながる。涙袋の直下を持ち上げて段差をなくす。
        z += 1.85 * patch(33, 1568, 14, 8) - 0.35 * patch(32, 1577, 15, 4)
        z -= 1.65 * patch(28, 1596, 22, 8)
        z += 0.8 * patch(31, 1585, 16, 5)
        y += corner_lift * patch(23, 1516, 10, 8)
        z += 1.35 * patch(18 + 14 * np.clip((1546 - y) / 37, 0, 1), 1530, 5, 16)
        return out

    return fitted
