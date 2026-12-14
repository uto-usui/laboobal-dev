"""静止時の体表を m 単位で整える。服と肌で首の断面を共有する。"""

from math import atan2, cos, exp, sin

import numpy as np
from mesh import ease

# AIST/HQL 2003 青年男性の頚付根幅、頚側点高、肩峰高。単位は m。
ROOT_WIDTH = 0.1423
SIDE_NECK = 1.4316
SHOULDER = 1.3635


def collar_top(angle):
    return SIDE_NECK + 0.022 - 0.012 * cos(angle)


def neck_section(angle, y, clearance=0):
    side = abs(atan2(sin(angle), cos(angle)))
    upper = ease((y - SIDE_NECK) / 0.05)
    base = ease((SIDE_NECK - y) / 0.032)
    width = ROOT_WIDTH * 0.5 - 0.0125 * upper + 0.007 * base
    depth = 0.061 - 0.003 * upper + 0.006 * base
    # 鎖骨側の二つの起始から耳の下へ。上ほど後方に回り込む。
    u = ease((y - 1.414) / 0.112)
    path = 0.30 + 1.13 * u
    scm = 0.00325 * exp(-(((side - path) / 0.175) ** 2)) + 0.0018 * exp(
        -(((side - path - 0.21) / 0.17) ** 2)
    )
    throat = 0.0033 * exp(-((side / 0.24) ** 2) - ((y - 1.459) / 0.011) ** 2)
    hollow = 0.0025 * exp(-((side / 0.18) ** 2) - ((y - 1.434) / 0.016) ** 2)
    offset = clearance + scm + throat - hollow
    # 付け根から喉へ少し前傾する。
    return (
        (width + offset) * sin(angle),
        y,
        0.017 + 0.009 * upper + (depth + offset) * cos(angle),
    )


def socket(x, y):
    # 肌と角膜を同じ量だけ奥へ引く。目頭から鼻根へ続くくぼみは深めにする。
    a = np.abs(x)
    return -0.0028 * np.exp(
        -(((a - 0.031) / 0.021) ** 2) - ((y - 1.585) / 0.012) ** 2
    ) - 0.0019 * np.exp(-(((a - 0.017) / 0.009) ** 2) - ((y - 1.586) / 0.012) ** 2)


def sculpt(mesh):
    # 細分割後の座標で細い溝を作る。元の疎な頂点に施すと鼻唇溝が途切れる。
    co = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", co)
    x, neg_z, y = co.reshape(-1, 3).T
    z = -neg_z
    # 正中で絶対値の傾きが反転しないよう、左右の起伏を滑らかにつなぐ。
    a = np.hypot(x, 0.0018)

    def smooth(t):
        u = np.clip(t, 0, 1)
        return u * u * (3 - 2 * u)

    def patch(h, v, w, t):
        return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2)

    front = smooth((z - 0.081) / 0.029)
    # 下顎の下端を 12 mm、口角を 3 mm 下げる。頭頂と目の高さは固定。
    y -= front * (
        0.003 * smooth((1.541 - y) / 0.018) + 0.009 * smooth((1.510 - y) / 0.036)
    )
    # 前頭部からこめかみへ絞り、耳の上と後頭部に丸みをつける。
    skull = smooth((y - 1.49) / 0.04)
    side = np.tanh(x / 0.012)
    x += (
        skull
        * side
        * (
            0.0016 * patch(0.063, 1.641, 0.022, 0.039) * smooth((0.092 - z) / 0.06)
            - 0.0022 * patch(0.062, 1.599, 0.015, 0.025) * smooth((z - 0.047) / 0.038)
        )
    )
    z -= skull * 0.003 * patch(0, 1.613, 0.056, 0.051) * smooth((-z - 0.006) / 0.031)
    forehead = 0.0018 * patch(0, 1.636, 0.046, 0.029)
    brow = 0.0021 * patch(0.026, 1.599, 0.023, 0.0065)
    brow += 0.0014 * patch(0.009, 1.597, 0.01, 0.009) + socket(x, y)
    # 下まぶたの下縁は目頭から斜め下に走り、頬骨の前で消える。
    trough = 1.578 - 0.013 * smooth((a - 0.014) / 0.027)
    cheek = 0.0012 * patch(0.033, 1.576, 0.013, 0.0032)
    cheek -= 0.00115 * patch(0.026, trough, 0.014, 0.0044)
    cheek += 0.0023 * patch(0.044, 1.561, 0.019, 0.014)
    cheek += 0.0014 * patch(0.029, 1.549, 0.014, 0.016)
    cheek -= 0.0035 * patch(0.047 + 0.31 * (y - 1.532), 1.532, 0.016, 0.020)
    x += side * front * 0.0013 * patch(0.055, 1.56, 0.015, 0.017)
    # 首と台襟の接合に使う断面では、顎から耳の下へつながる元の幅を保つ。
    jaw_width = 0.0038 - 0.0024 * smooth((y - 1.468) / 0.022)
    x += (
        jaw_width
        * np.tanh(x / 0.01)
        * patch(0.05, 1.495, 0.016, 0.021)
        * smooth((z - 0.02) / 0.05)
    )
    # 鼻背の幅は鼻根で絞り、鼻尖と左右の鼻翼の間には浅い溝を残す。
    nose = 0.0037 * patch(0, 1.565, 0.0073, 0.023)
    nose += 0.0031 * patch(0, 1.547, 0.0084, 0.008)
    nose -= 0.0017 * patch(0.011, 1.553, 0.0048, 0.012)
    nose -= 0.0022 * patch(0.013, 1.546, 0.0056, 0.0064)
    nose -= 0.0013 * patch(0.018, 1.544, 0.0035, 0.007)
    nose -= 0.0016 * patch(0.009, 1.539, 0.0033, 0.0026)
    # 上唇が横から見て鼻先まで突き出ないように口輪筋全体を引く。
    fold = 0.017 + 0.014 * smooth((1.546 - y) / 0.042)
    mouth = -0.0026 * patch(0, 1.518, 0.025, 0.016)
    mouth += 0.0012 * patch(fold + 0.007, 1.526, 0.007, 0.016)
    mouth -= 0.00175 * patch(fold, 1.526, 0.0038, 0.016)
    mouth -= 0.00185 * patch(0.023, 1.508, 0.0042, 0.0037)
    mouth += 0.00086 * patch(0.0045, 1.524, 0.0029, 0.006)
    mouth -= 0.00053 * patch(0, 1.523, 0.003, 0.006)
    mouth += 0.0008 * patch(0.006, 1.505, 0.012, 0.003)
    mouth -= 0.00145 * patch(0, 1.496, 0.018, 0.005)
    mouth += 0.0024 * patch(0.007, 1.481, 0.02, 0.012)
    # 台襟に近い喉側へ顎先の変位が漏れないようにする。
    chin = 0.00155 * patch(0.007, 1.482, 0.02, 0.009)
    face = np.maximum(smooth((y - 1.468) / 0.016), smooth((z - 0.104) / 0.024))
    z += front * (chin + face * (brow + cheek + nose + mouth + forehead - chin))
    # 鎖骨から喉へ上がる小さな起伏を、肌を細分割した後にも残す。
    for i in np.flatnonzero((y > 1.399) & (y < 1.492) & (z < 0.101)):
        angle = atan2(x[i], z[i] - 0.021)
        t = smooth((1.478 - y[i]) / 0.018) * smooth((0.101 - z[i]) / 0.013)
        px, _, pz = neck_section(angle, y[i])
        x[i] += t * (px - x[i])
        z[i] += t * (pz - z[i])
    neg_z[:] = -z
    mesh.vertices.foreach_set("co", co)
    mesh.update()


def shoulder_line(shirt):
    # 頚側点から肩峰へかけて僧帽筋の傾きに沿わせる。脇より下には影響させない。
    x, y, z = shirt.v.T
    side = np.clip((np.abs(x) - ROOT_WIDTH * 0.5) / (0.1983 - ROOT_WIDTH * 0.5), 0, 1)
    rise = (SIDE_NECK - SHOULDER) * (1 - side)
    height = SHOULDER + rise + 0.008 - 0.007 * np.sin(np.pi * side)
    mask = np.clip((y - 1.298) / 0.105, 0, 1) * np.clip(
        (0.214 - np.abs(x)) / 0.022, 0, 1
    )
    top = np.exp(-(((z - 0.014) / 0.064) ** 2))
    # 最大高だけを合わせ、肩先までの断面は布を落とした形を残す。
    offsets = np.linspace(0.064, 0.202, 32)
    ridge = np.array(
        [
            max(y[(abs(abs(x) - x0) < 0.006) & (abs(z - 0.014) < 0.048)], default=1.385)
            for x0 in offsets
        ]
    )
    ridge = np.convolve(
        np.pad(ridge, (2, 2), mode="edge"), [0.1, 0.2, 0.4, 0.2, 0.1], mode="valid"
    )
    y += mask * top * (height - np.interp(abs(x), offsets, ridge))
    # 身頃の上端は台襟の下に折り込み、台襟の前で布同士が交差するのを防ぐ。
    fold = (
        np.clip((y - 1.401) / 0.029, 0, 1)
        * np.clip((0.087 - np.abs(x)) / 0.038, 0, 1)
        * np.clip((z - 0.043) / 0.03, 0, 1)
    )
    z -= 0.016 * fold**2
