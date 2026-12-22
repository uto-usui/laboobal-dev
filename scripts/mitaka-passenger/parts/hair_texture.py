"""乗客が共用する毛束。画像の下端が毛根、上端が毛先。"""

import numpy as np
from mesh import texture


def stubble(rng, u, v):
    # 5 列目は下毛。刈り上げを肌色で塗ると、顔ごとに生え際の色がずれる。
    # 地肌を見せる量を、毛の密度と不規則な先端の位置で決める。
    grains = rng.random((len(v), u.size))
    x = u + 0.021 * np.sin(9 * v + 5 * u) + 0.012 * np.sin(29 * u - 8 * v)
    tips = np.interp(x, u[0], rng.normal(0, 1, u.size))
    depth = v + 0.024 * tips + 0.136 * (grains - 0.5)
    tone = (0.108 + 0.056 * grains) * (1.0 + 0.24 * tips)
    layer = np.empty((*tone.shape, 4), np.float32)
    layer[:, :, :3] = tone[:, :, None] * np.array([1.0, 0.88, 0.81])
    layer[:, :, 3] = np.clip((0.955 - depth) / 0.4, 0, 1) ** 1.25
    return layer


def fibers():
    # 8 列。内側、表面、細い房、浮き毛、下毛、明るい側の表面・細い房・浮き毛。
    # 明るい列には無彩色の毛を混ぜておき、駅で年代に応じて明るさを変える。
    h, w = 1024, 256
    atlas = np.zeros((h, 8 * w, 4), np.float32)
    rng = np.random.default_rng(1824)
    v = (np.arange(h)[:, None] + 0.5) / h
    u = (np.arange(w)[None, :] + 0.5) / w
    rows = np.arange(h)[:, None]
    for i in range(8):
        tile = atlas[:, i * w : (i + 1) * w]
        if i == 4:
            tile[:] = stubble(rng, u, v)
            continue
        kind = i % 4
        # 同じ房の数本は途中で寄ってからほどける。列の左右には縮小時の余白を残す。
        for j in range((322, 115, 41, 13)[kind]):
            x = rng.uniform(-0.438, 0.438)
            bend = np.sin(39 * x + i) + 0.56 * np.sin(81 * x)
            axis = 0.5 + x * (0.91 - 0.09 * v)
            axis += (0.015 * bend + rng.normal(0, 0.008)) * np.sin(4.5 * v)
            axis += rng.uniform(-0.073, 0.073) * v**2
            axis += rng.uniform(-0.0048, 0.0048) * np.sin(rng.uniform(6, 16) * v)
            # 束の外側と内側で毛先の長さを変える。毛根も横一列にそろえない。
            root = rng.uniform(0.005, 0.054) + 0.082 * abs(x)
            tip = rng.uniform(0.734, 0.933) - 0.096 * abs(x) + 0.015 * bend
            thick = rng.uniform(0.89, 1.59) * (1 - (0.21 if not kind else 0.46) * v)
            thick *= np.clip((tip - v) * 9, 0, 1) * np.clip((v - root) * 18, 0, 1)
            centers = axis * w - 0.5
            columns = np.clip(
                np.floor(centers).astype(int) + np.arange(-2, 4), 0, w - 1
            )
            stroke = np.clip(thick + 0.42 - abs(columns - centers), 0, 1)
            stroke *= np.clip(thick * 2.7, 0, 1) * min(1, (0.45 - abs(x)) * 14)
            dark = rng.uniform(0.108, 0.242) * (1 + 0.195 * bend)
            color = dark * np.array([1, 0.84, 0.754])
            if rng.random() < (0.31 if i > 4 else 0.026):
                color = rng.uniform(0.37, 0.68) * np.array([1, 0.98, 0.946])
            tile[rows, columns, :3] += stroke[:, :, None] * color
            tile[rows, columns, 3] += stroke
        tile[:, :, :3] /= np.maximum(0.001, tile[:, :, 3:])
        # 根元の遮蔽。側面の毛は根元ほど周りの暗い束に埋もれる。
        tile[:, :, :3] *= (0.74 + 0.37 * np.sin(1.8 * v))[:, :, None]
        # 縮小時に透明部分の黒を毛に混ぜない。完全に透明な画素は書き出し時に黒に戻る。
        tile[tile[:, :, 3] < 0.001, :3] = [0.148, 0.121, 0.107]
        tile[:, :, 3] = np.maximum(1 / 255, 1 - np.exp(-1.43 * tile[:, :, 3]))
    return texture("Strands-Crowd", np.minimum(1, atlas))
