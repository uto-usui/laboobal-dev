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
    # 眼窩の上縁、頬骨弓とその下のくぼみ。
    brow = 0.0017 * patch(0.032, 1.599, 0.024, 0.006) - 0.0015 * patch(
        0.031, 1.591, 0.016, 0.0041
    )
    cheek = 0.0019 * patch(0.044, 1.559, 0.022, 0.019) - 0.00084 * patch(
        0.048, 1.531, 0.018, 0.021
    )
    x += 0.0016 * np.tanh(x / 0.01) * patch(0.055, 1.556, 0.015, 0.017) * front
    x += (
        0.0038
        * np.tanh(x / 0.01)
        * patch(0.05, 1.495, 0.016, 0.021)
        * smooth((z - 0.02) / 0.05)
    )
    # 鼻翼の付け根から口角の外側を通る曲線。溝の外は頬、内は口輪筋。
    fold = 0.017 + 0.014 * smooth((1.546 - y) / 0.042)
    mouth = 0.0021 * patch(0.01, 1.514, 0.023, 0.015)
    mouth += 0.0009 * patch(fold + 0.007, 1.526, 0.007, 0.016)
    mouth -= 0.00085 * patch(fold, 1.526, 0.0038, 0.016)
    mouth -= 0.00094 * patch(0.024, 1.507, 0.004, 0.0036)
    mouth += 0.00061 * patch(0.0045, 1.524, 0.0029, 0.006) - 0.00034 * patch(
        0, 1.523, 0.003, 0.006
    )
    mouth -= 0.0014 * patch(0, 1.496, 0.018, 0.0047)
    mouth += 0.00155 * patch(0.007, 1.482, 0.02, 0.009)
    # 額は中心を通る一つの曲面にし、側光の明暗が片側で急に切れないようにする。
    forehead = 0.0027 * patch(0, 1.631, 0.046, 0.026)
    z += front * (brow + cheek + mouth + forehead)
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
