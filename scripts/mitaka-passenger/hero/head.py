"""設定画から起こした顔の3方向を、共通の眼球に合わせて頭部へ投影する。"""

from math import cos, pi, sin
from pathlib import Path

import bpy
import numpy as np
from complexion import LANDMARKS, bilinear, face_material, portrait_pixels
from mesh import ease, material
from parts.hair import Groom, LOCK, WISP, FINE, direction, strands
from portrait import skin

# 顔の目印ごとの画素座標。画面左が本人の右側。
FRONT = {
    "forehead": (647, 45), "temple_r": (228, 185), "temple_l": (1061, 185),
    "brow_inner_r": (564, 301), "brow_inner_l": (754, 301),
    "brow_arch_r": (410, 273), "brow_arch_l": (887, 273),
    "brow_outer_r": (269, 303), "brow_outer_l": (1042, 307),
    "canthus_outer_r": (350, 419), "canthus_inner_r": (549, 436),
    "canthus_inner_l": (780, 434), "canthus_outer_l": (967, 418),
    "iris_r": (455, 408), "iris_l": (867, 407),
    "cheek_r": (310, 622), "cheek_l": (1008, 619),
    "nose": (664, 648), "ala_r": (532, 698), "ala_l": (793, 699),
    "septum": (664, 730), "cupid_r": (619, 841), "cupid_l": (710, 838),
    "lip_center": (666, 888), "corner_r": (499, 896), "corner_l": (832, 888),
    "lower_lip": (666, 936), "jaw_r": (345, 1040), "jaw_l": (964, 1040),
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
    blend = lateral * np.clip((1.576 - y) / 0.025, 0, 1) * np.clip((y - 1.476) / 0.03, 0, 1)
    front += (cheek * 0.62 + profile * 0.38 - front) * blend[..., None] * 0.77
    return front, clean


def build(points, faces, weights, arm):
    # 頬と下顎の丸みを足す。目の周りと関節位置は動かさない。
    x, y, z = points.T
    def spot(h, v, w, t):
        return np.exp(-(((abs(x)-h)/w)**2+((y-v)/t)**2))*np.clip((z-.044)/.05,0,1)
    x += np.sign(x)*(.0032*spot(.052,1.541,.028,.032)+.0023*spot(.047,1.492,.021,.022))
    z += .0029*spot(.042,1.543,.023,.03)+.0024*spot(.002,1.55,.011,.012)
    z -= .0025*spot(.018,1.478,.03,.018)
    hull = skin(points, faces, weights, arm, complexion=lambda: face_material(photograph))
    # こめかみと襟足は短く、つむじから前へ立ち上げて本人の左へ流す。
    groom = Groom(hull, "fade")
    groom.undercoat()
    groom.fade()
    rng = groom.rng
    for i in range(1150):
        a = rng.uniform(-pi, pi)
        b = rng.uniform(.43, 1.56)
        front = ease((cos(a)+.35)/.85)
        lift = (.006+.018*front)*ease((b-.39)/.47)*rng.uniform(.52,1.17)
        length = (.29+.23*front)*rng.uniform(.68,1.15)
        sweep = (.53 if a>-.74 else -.27)*front + .07*sin(4*a)+rng.normal(0,.095)
        path = []
        for j in range(8):
            t = j/7
            n = direction(a+sweep*t, b-length*t*ease((b-.49)/.66))
            path.append(groom.scalp(n, .001+lift*sin(2.24*t)+.004*t))
        groom.ribbon(path, rng.uniform(.0035,.0085), [LOCK, WISP, FINE][i%3], .34, .68)
    groom.wisps()
    mat = material("HairCards", (1,1,1), .55, hair=strands("fade"))
    groom.cards.build("HairCards", mat, arm)
