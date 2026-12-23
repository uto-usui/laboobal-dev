"""全身設定画から直接切り出し、写真由来の色ときめを頭部に写す。"""

import bpy
import numpy as np

from complexion import LANDMARKS, bilinear, portrait_pixels
from study.settings import check_boxes


def crops(path, left, top, size):
    image = bpy.data.images.load(str(path.resolve()))
    try:
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        width, height = size
        check_boxes(w, h, [(x, top, x + width, top + height) for x in left])
        pixels = np.empty((h, w, 4), np.float32)
        image.pixels.foreach_get(pixels.ravel())
        return [
            pixels[::-1][top : top + height, x : x + width, :3].copy() for x in left
        ]
    finally:
        bpy.data.images.remove(image)


def sample_views(views, front_points, masks, cheek_start, profile_start):
    front, angle, side = views
    # 目印は切り出しの左上から測った原寸の画素座標。下地の掃除と頬の参照幅だけを換算する。
    scale = front.shape[1] / 720
    marks = {key: (*LANDMARKS[key][:2], *uv) for key, uv in front_points.items()}

    def sample(x, y):
        sx, sy = np.moveaxis(portrait_pixels(x, y, marks), -1, 0)
        color = bilinear(front, sx, sy)
        # 目、眉、まつげ、前髪は立体で載せる。額に落ちた髪の影も避ける。
        clean = np.clip((sy / scale - 353) / 48, 0, 1)
        for cx, cy, rx, ry in masks:
            clean *= np.clip((np.hypot((sx - cx) / rx, (sy - cy) / ry) - 1) * 4, 0, 1)
        # 斜めと横は見えている頬を両側へ回す。目より下、髭より外だけを使う。
        t = np.clip((abs(x) - 0.027) / 0.037, 0, 1)
        row = (1.584 - y) * 2900 * scale
        cheek = bilinear(angle, cheek_start[0] - 143 * t * scale, cheek_start[1] + row)
        profile = bilinear(
            side, profile_start[0] - 112 * t * scale, profile_start[1] + row
        )
        blend = (
            t * np.clip((1.574 - y) / 0.021, 0, 1) * np.clip((y - 1.472) / 0.026, 0, 1)
        )
        color += (0.56 * cheek + 0.44 * profile - color) * blend[..., None]
        return color, clean

    return sample
