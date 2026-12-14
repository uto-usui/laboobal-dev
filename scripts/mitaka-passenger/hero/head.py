"""設定画から起こした顔の3方向を、共通の眼球に合わせて頭部へ投影する。"""

from math import cos, pi, sin
from pathlib import Path

import bpy
import numpy as np
from complexion import LANDMARKS, bilinear, face_material, portrait_pixels
from mesh import ease, material
from parts.hair import Groom, LOCK, WISP, FINE, direction, strands
from portrait import skin
from mathutils.bvhtree import BVHTree
from complexion import project_uv
from hero.fit import solve

# 顔の目印ごとの画素座標。画面左が本人の右側。
FRONT = {
    "forehead": (647, 45),
    "temple_r": (228, 185),
    "temple_l": (1061, 185),
    "brow_inner_r": (564, 301),
    "brow_inner_l": (754, 301),
    "brow_arch_r": (410, 273),
    "brow_arch_l": (887, 273),
    "brow_outer_r": (269, 303),
    "brow_outer_l": (1042, 307),
    "canthus_outer_r": (350, 419),
    "canthus_inner_r": (549, 436),
    "canthus_inner_l": (780, 434),
    "canthus_outer_l": (967, 418),
    "iris_r": (455, 408),
    "iris_l": (867, 407),
    "cheek_r": (310, 622),
    "cheek_l": (1008, 619),
    "nose": (664, 648),
    "ala_r": (532, 698),
    "ala_l": (793, 699),
    "septum": (664, 730),
    "cupid_r": (619, 841),
    "cupid_l": (710, 838),
    "lip_center": (666, 888),
    "corner_r": (499, 896),
    "corner_l": (832, 888),
    "lower_lip": (666, 936),
    "jaw_r": (345, 1040),
    "jaw_l": (964, 1040),
    "chin": (652, 1182),
}


def pixels(file):
    source = bpy.data.images.load(str(Path(__file__).with_name(file)))
    source.colorspace_settings.name = "Non-Color"
    w, h = source.size
    data = np.empty(w * h * 4, dtype=np.float32)
    source.pixels.foreach_get(data)
    return data.reshape(h, w, 4)[::-1, :, :3]


def photograph(x, y):
    marks = {key: (*LANDMARKS[key][:2], *uv) for key, uv in FRONT.items()}
    sx, sy = np.moveaxis(portrait_pixels(x, y, marks), -1, 0)
    front = bilinear(pixels("face.png"), sx, sy)

    # 目と眉は3Dで作るため写真の目元を抜く。髪の生え際は毛束側に任せる。
    def mask(cx, cy, width, height):
        d = np.hypot((sx - cx) / width, (sy - cy) / height)
        return np.clip((d - 1) * 5, 0, 1)

    clean = mask(425, 283, 192, 60) * mask(894, 280, 185, 64)
    clean *= mask(445, 412, 123, 59) * mask(877, 411, 125, 57)
    # 頬骨から顎角に向かって、斜めと横の肌色へ移る。鼻や耳の影は焼き込まない。
    side = pixels("views.png")
    a = np.abs(x)
    v = 331 - (y - 1.584) * 2110
    lateral = np.clip((a - 0.032) / 0.03, 0, 1)
    cheek = bilinear(side, 1132 - 103 * lateral, v)
    profile = bilinear(side, 1951 - 100 * lateral, v)
    blend = (
        lateral * np.clip((1.576 - y) / 0.025, 0, 1) * np.clip((y - 1.476) / 0.03, 0, 1)
    )
    front += (cheek * 0.62 + profile * 0.38 - front) * blend[..., None] * 0.77
    # 目の下に写真の陰と眼窩の陰が二重に乗らないようにする。
    clean *= 1 - 0.62 * np.exp(
        -(((a - 0.031) / 0.02) ** 2) - ((y - 1.574) / 0.008) ** 2
    )
    return front, clean


def reproject(mesh):
    # 共通の肌の毛穴・唇・目の周囲のマスクは元の UV 上にある。
    # フィット後の顔を同じ目印に戻し、写真と法線の位置をそろえる。
    xyz = np.array([v.co[:] for v in mesh.vertices])
    x, z, y = xyz.T
    mouth = np.exp(-((x / 0.037) ** 2 + ((y - 1.516) / 0.024) ** 2))
    height = np.interp(
        y,
        [0, 1.405, 1.468, 1.5165, 1.537, 1.547, 1.585, 1.602, 1.64, 1.72],
        [0, 1.405, 1.457, 1.51, 1.534, 1.546, 1.584, 1.598, 1.637, 1.72],
    )
    height -= 0.0035 * mouth * np.minimum((x / 0.025) ** 2, 1)
    coords = [project_uv(u, h, -v) for u, h, v in zip(x * (1 - 0.1 * mouth), height, z)]
    uv = mesh.uv_layers.active.data
    for loop in mesh.loops:
        u, v = coords[loop.vertex_index]
        uv[loop.index].uv = (u + 1 if u < 0.5 and uv[loop.index].uv.x > 0.95 else u, v)


def profile(arm):
    fit = solve()
    hull = None
    # 目、角膜、眉も肌と同じ変位を使う。目の高さを基準に、顎と頬の硬い稜線を丸める。
    for obj in arm.children:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        xyz = np.empty((len(mesh.vertices), 3), dtype=np.float32)
        mesh.vertices.foreach_get("co", xyz.ravel())
        x, y, z = xyz[:, 0] * 1000, xyz[:, 2] * 1000, -xyz[:, 1] * 1000
        a = abs(x)

        def fade(t):
            t = t.clip(0, 1)
            return t * t * (3 - 2 * t)

        def patch(h, v, w, t):
            return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2)

        front = fade((z - 49) / 53)
        head = fade((y - 1480) / 45)
        neck = fade((1509 - y) / 31) * fade((y - 1416) / 46) * (1 - front)
        sign = np.tanh(x / 16)
        dx = sign * (
            head * (3.6 * patch(66, 1635, 26, 50) - 3.4 * patch(69, 1559, 22, 20))
            - neck * 5
        )
        dx += (
            front
            * sign
            * (
                1.9 * patch(43, 1585, 14, 10)
                - 1.7 * patch(19, 1584, 9, 7)
                + 2 * patch(19, 1510, 19, 15)
            )
        )
        dx += 0.065 * x * fade((y - 1555) / 68) * fade((a - 34) / 34)
        dy = front * (8.3 * fade((1580 - y) / 122) + 1.8 * patch(23, 1509, 13, 11))
        dy += front * (3.8 * patch(32, 1600, 34, 12) + 1.6 * patch(40, 1599, 18, 14))
        dy += head * fade((y - 1610) / 90) * 3
        dz = front * (
            -5.6 * patch(44, 1560, 25, 17)
            + 4.8 * patch(48, 1532, 22, 20)
            - 4.1 * patch(0, 1565, 11, 24)
            + 1.7 * patch(12, 1542, 7, 7)
            - 0.9 * patch(34, 1599, 26, 8)
        )
        # 丸首からのぞく喉を伸ばす。元の首の下端はシャツの台襟の高さ。
        base = fade((1465 - y) / 57) * fade((y - 1320) / 60)
        dy -= base * 40
        dz += neck * (-3) + base * 3 * fade((z - 26) / 48)
        # 袖のゆとりに合わせ、手を太もものポケットの外側に下ろす。
        dx += (
            sign
            * (17 + np.where(x > 0, 21, 11) * fade((848 - y) / 91))
            * fade((895 - y) / 56)
        )
        xyz += np.column_stack((dx, -dz, dy)) * 0.001
        head = xyz[:, 2] > 1.40
        p = xyz[head][:, [0, 2, 1]] * [1000, 1000, -1000]
        xyz[head] = fit(p)[:, [0, 2, 1]] * [0.001, -0.001, 0.001]
        mesh.vertices.foreach_set("co", xyz.ravel())
        if obj.name in ("Skin", "Lid"):
            reproject(mesh)
        if obj.name == "Skin":
            hull = BVHTree.FromPolygons(
                [(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices],
                [tuple(f.vertices) for f in mesh.polygons],
            )
        mesh.update()
    return hull


def build(points, faces, weights, arm):
    # 頬と下顎の丸みを足す。目の周りと関節位置は動かさない。
    x, y, z = points.T

    def spot(h, v, w, t):
        return np.exp(-(((abs(x) - h) / w) ** 2 + ((y - v) / t) ** 2)) * np.clip(
            (z - 0.044) / 0.05, 0, 1
        )

    x += np.sign(x) * (
        0.0032 * spot(0.052, 1.541, 0.028, 0.032)
        + 0.0023 * spot(0.047, 1.492, 0.021, 0.022)
    )
    z += 0.0029 * spot(0.042, 1.543, 0.023, 0.03) + 0.0024 * spot(
        0.002, 1.55, 0.011, 0.012
    )
    z -= 0.0025 * spot(0.018, 1.478, 0.03, 0.018)
    skin(points, faces, weights, arm, complexion=lambda: face_material(photograph))
    hull = profile(arm)
    # こめかみと襟足は短く、つむじから前へ立ち上げて本人の左へ流す。
    groom = Groom(hull, "fade")
    groom.undercoat()
    groom.fade()
    rng = groom.rng
    for i in range(1150):
        a = rng.uniform(-pi, pi)
        b = rng.uniform(0.43, 1.56)
        front = ease((cos(a) + 0.35) / 0.85)
        lift = (
            (0.006 + 0.018 * front) * ease((b - 0.39) / 0.47) * rng.uniform(0.52, 1.17)
        )
        length = (0.29 + 0.23 * front) * rng.uniform(0.68, 1.15)
        sweep = (
            (0.53 if a > -0.74 else -0.27) * front
            + 0.07 * sin(4 * a)
            + rng.normal(0, 0.095)
        )
        path = []
        for j in range(8):
            t = j / 7
            n = direction(a + sweep * t, b - length * t * ease((b - 0.49) / 0.66))
            path.append(groom.scalp(n, 0.001 + lift * sin(2.24 * t) + 0.004 * t))
        groom.ribbon(
            path, rng.uniform(0.0035, 0.0085), [LOCK, WISP, FINE][i % 3], 0.34, 0.68
        )
    # 後頭部の放射状の分け目を散らし、襟足と耳の上に短い毛を重ねる。
    for _ in range(2050):
        a = rng.uniform(-pi, pi)
        b = rng.uniform(0.60, 1.29)
        length = rng.uniform(0.38, 0.64)
        top = ease((b - 0.53) / 0.65)
        side = 0.78 if a > -0.83 else -0.56
        front = ease((cos(a) - 0.14) / 0.70)
        path = []
        height = (rng.uniform(0.004, 0.008) + 0.014 * top) * (0.58 + 0.56 * front)
        length *= 0.65 + 0.27 * front
        for j in range(8):
            t = j / 7
            angle = a + t * (side * front * 0.77 + 0.24 * sin(2 * a))
            n = direction(angle, b - length * t * (1 - 0.46 * front))
            path.append(groom.scalp(n, 0.002 + height * sin(t * 2.48)))
        groom.ribbon(
            path, rng.uniform(0.003, 0.007), [WISP, LOCK, FINE][_ % 3], 0.38, 0.83
        )
    # 額の中央だけ粗く立ち上がる毛先を混ぜる。側頭部から急に張り出さないようにする。
    for i in range(610):
        a = rng.uniform(-0.86, 0.80)
        b = rng.uniform(0.46, 0.92)
        length = rng.uniform(0.19, 0.50)
        height = rng.uniform(0.009, 0.024)
        path = []
        for j in range(8):
            t = j / 7
            p = direction(
                a + t * length,
                0.45 + (b - 0.45) * (1 - t) + 0.18 * t + 0.053 * sin(16 * a) * t,
            )
            path.append(groom.scalp(p, 0.001 + height * sin(1.91 * t)))
        groom.ribbon(
            path, rng.uniform(0.002, 0.005), FINE if i % 2 else WISP, 0.44, 0.78
        )
    # 生え際の額にかかる部分は短く細くし、根元の直線を隠す。
    for _ in range(780):
        a = rng.uniform(-1.08, 1.08)
        b = 0.395 + 0.061 * sin(2.4 * a) ** 2
        y = rng.uniform(-0.025, 0.039)
        path = []
        for j in range(6):
            t = j / 5
            n = direction(a + 0.21 * t, b + 0.13 - (0.19 + y) * t)
            path.append(groom.scalp(n, 0.0015 + 0.005 * sin(t * 2.86)))
        groom.ribbon(path, rng.uniform(0.0015, 0.004), FINE, 0.48, 0.89)
    mat = material("HairCards", (1, 1, 1), 0.55, hair=strands("fade"))
    groom.cards.build("HairCards", mat, arm)
