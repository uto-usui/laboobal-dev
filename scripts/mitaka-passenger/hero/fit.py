"""設定画と顔の三面図から頭の変位を解く。単位は mm、奥から手前を +Z とする。"""

import numpy as np

# 変形前の目印、設定画11の正面 (u,v) と横 (u)、顔三面図の正面 (u,v) と横 (u)。
# 目の中心で位置と縮尺を合わせる。口は設定画の笑顔より閉口時の位置を重く扱う。
POINTS = {
    "iris": ((31, 1585, 136), (326, 311, 1355), (469, 331, 1987)),
    "brow": ((35, 1603, 142), (330, 292, 1369), (480, 281, 2011)),
    "nose": ((0, 1548, 166), (298, 349, 1386), (396, 420, 2064)),
    "ala": ((17, 1543, 149), (315, 352, 1369), (437, 435, 2010)),
    "lip": ((0, 1515, 150), (298, 374, 1377), (396, 498, 2044)),
    "corner": ((25, 1514, 138), (326, 372, 1356), (455, 499, 1996)),
    "chin": ((0, 1484, 146), (298, 406, 1366), (396, 586, 2032)),
    "ear": ((85, 1565, 29), (380, 335, 1255), (596, 385, 1745)),
}


def controls():
    for name, (source, sheet, views) in POINTS.items():
        offsets = (
            np.subtract(sheet, (298, 311, 1355)) / 0.94,
            np.subtract(views, (396, 331, 1987)) / 2.42,
        )
        ratio = 0.22 if name in ("lip", "corner") else 0.4
        dest = (0, 1585, 136) + np.array([1, -1, 1]) * (
            ratio * offsets[0] + (1 - ratio) * offsets[1]
        )
        # 眉の上と口元で読めるのは毛先と唇の外縁。内側の面の厚みを差し引く。
        if name == "brow":
            dest -= (0, 3, 6)
        elif name == "lip":
            dest[2] -= 5
        yield source, dest

    # 正面で髪と耳を除いた左右の輪郭、斜めで頬にかかる接線。
    # 斜めの瞳間距離は正面の約 0.86 倍。遠い側の頬の位置から奥行きを求める。
    for source, width, u in [
        ((50, 1560, 136), 45, 1278),
        ((50, 1544, 136), 45, 1277),
        ((50, 1524, 129), 46, 1273),
        ((40, 1495, 128), 37, 1258),
    ]:
        # 斜めの両瞳の中点を原点に取り、鼻先に近い部分を奥へ引く。
        depth = 136 + ((u - 1193.5) / 2.42 - width * 0.86) / 0.51
        yield source, (width, source[1], depth)
    for x, y, z, radius in [
        (80, 1628, 57, 74),
        (79, 1603, 65, 73),
        (73, 1585, 82, 69),
        (70, 1560, 88, 66),
        (68, 1540, 90, 63),
        (65, 1520, 92, 60),
        (57, 1495, 90, 53),
        (44, 1485, 114, 41),
    ]:
        yield (x, y, z), (radius, y, z)
    # 眼瞼の開口と鼻柱の根元を残し、顎下は首に向けて滑らかにつなぐ。
    yield (17, 1583, 136), (17, 1583, 136)
    yield (47, 1585, 131), (46, 1586, 131)
    yield (0, 1537, 148), (0, 1537, 150)
    yield (0, 1463, 112), (0, 1469, 117)
    yield (0, 1480, 78), (0, 1480, 78)


def solve(landmarks=controls, *, eye_compression=0.215, corner_lift=1.4):
    # 左右対称のガウス基底で、輪郭と各パーツを同時に近似。局所的な折れを抑える。
    pairs = np.array(list(landmarks()), dtype=float)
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
