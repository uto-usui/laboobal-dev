"""全身設定画から直接切り出し、写真由来の色ときめを頭部に写す。"""

import bpy
import numpy as np

from complexion import LANDMARKS, bilinear, portrait_pixels


def crops(path, left, top):
    image = bpy.data.images.load(str(path.resolve()))
    try:
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        if (w, h) != (6144, 6144):
            raise ValueError("設定画は6144角の原寸で指定してください")
        pixels = np.empty((h, w, 4), np.float32)
        image.pixels.foreach_get(pixels.ravel())
        return [pixels[::-1][top : top + 845, x : x + 720, :3].copy() for x in left]
    finally:
        bpy.data.images.remove(image)


def sample_views(views, front_points, masks, cheek_start, profile_start):
    front, angle, side = views
    marks = {key: (*LANDMARKS[key][:2], *uv) for key, uv in front_points.items()}

    def sample(x, y):
        sx, sy = np.moveaxis(portrait_pixels(x, y, marks), -1, 0)
        color = bilinear(front, sx, sy)
        # 目、眉、まつげ、前髪は立体で載せる。額に落ちた髪の影も避ける。
        clean = np.clip((sy - 353) / 48, 0, 1)
        for cx, cy, rx, ry in masks:
            clean *= np.clip((np.hypot((sx - cx) / rx, (sy - cy) / ry) - 1) * 4, 0, 1)
        # 斜めと横は見えている頬を両側へ回す。目より下、髭より外だけを使う。
        t = np.clip((abs(x) - 0.027) / 0.037, 0, 1)
        row = (1.584 - y) * 2900
        cheek = bilinear(angle, cheek_start[0] - 143 * t, cheek_start[1] + row)
        profile = bilinear(side, profile_start[0] - 112 * t, profile_start[1] + row)
        blend = (
            t * np.clip((1.574 - y) / 0.021, 0, 1) * np.clip((y - 1.472) / 0.026, 0, 1)
        )
        color += (0.56 * cheek + 0.44 * profile - color) * blend[..., None]
        # 元の頬のきめを残し、色を平滑化する共通の照明補正に合わせて弱い濃淡を戻す。
        neutral = np.array([0.824, 0.673, 0.586], np.float32)
        color = neutral + (color - neutral) * 1.38
        # 毛穴・無精髭は明るさの細かい成分を元の画素間隔で拾う。
        fine = (
            bilinear(front, sx, sy)
            - sum(
                bilinear(front, sx + dx, sy + dy)
                for dx, dy in [(2, 0), (-2, 0), (0, 2), (0, -2)]
            )
            / 4
        )
        color += fine * (1 - t[..., None]) * 1.45
        return np.clip(color, 0.02, 1.12), clean

    return sample
