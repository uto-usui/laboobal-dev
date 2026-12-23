"""設定画の正面を基準に、瞳の傾きを除いた目と眉の形を取り出す。"""

import argparse
import json
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision
from PIL import Image
from settings import check_boxes, profile

# 両目とも目頭から目尻、眉頭から眉尻。上下は両端を共有する。
LOOPS = {
    "right": [
        [133, 173, 157, 158, 159, 160, 161, 246, 33],
        [133, 155, 154, 153, 145, 144, 163, 7, 33],
        [107, 66, 105, 63, 70],
        [55, 65, 52, 53, 46],
    ],
    "left": [
        [362, 398, 384, 385, 386, 387, 388, 466, 263],
        [362, 382, 381, 380, 374, 373, 390, 249, 263],
        [336, 296, 334, 293, 300],
        [285, 295, 282, 283, 276],
    ],
}


def measure(points):
    # 既存の頭の瞳間距離は 62 mm。ロールを戻し、虹彩の中心を原点にする。
    axis = points[473] - points[468]
    unit = axis / np.linalg.norm(axis)
    rot = np.array([unit, [unit[1], -unit[0]]])
    result = {}
    for side, (key, loops) in zip((-1, 1), LOOPS.items(), strict=True):
        iris = points[468 if side < 0 else 473]
        local = (points - iris) @ rot.T * (62 / np.linalg.norm(axis))
        local[:, 0] = local[:, 0] * side + 31
        curves = []
        for indices in loops:
            xy = local[indices]
            if not np.all(np.diff(xy[:, 0]) > 0):
                raise ValueError("目と眉の輪郭を見直してください")
            curves.append(np.round(xy, 3).tolist())
        result[key] = dict(
            lid_scale=0.975,
            **dict(zip(("upper", "lower", "arch", "base"), curves, strict=True)),
        )
    return result


def main():
    p = argparse.ArgumentParser()
    p.add_argument("sheet", type=Path)
    p.add_argument("model", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--number", type=int, default=11)
    p.add_argument(
        "--oblique", action="store_true", help="斜めの目頭と目尻の X 座標も表示する"
    )
    args = p.parse_args()
    data = profile(args.number)
    x, y, span = data["landmarker"]
    box = (x - span // 2, y, x - span // 2 + span, y + span)
    with Image.open(args.sheet) as im:
        check_boxes(*im.size, [box])
        crop = im.crop(box).convert("RGB")
    options = vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model))
    )
    with vision.FaceLandmarker.create_from_options(options) as detector:
        result = detector.detect(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=np.array(crop))
        )
        if args.oblique:
            # 転写時の斜めの制約は、元の画素数に関わらず Colab と同じ 1024 角で取る。
            with Image.open(args.sheet) as im:
                slanted = (
                    im.crop(data["crops"]["three_quarter"])
                    .convert("RGB")
                    .resize((1024, 1024), Image.Resampling.LANCZOS)
                )
            face = detector.detect(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(slanted))
            )
            if not face.face_landmarks:
                raise ValueError("斜めの切り出し範囲を確認してください")
            print(
                "fit.oblique_corners",
                [
                    round(face.face_landmarks[0][i].x * 1024, 2)
                    for i in [133, 33, 362, 263]
                ],
            )
    if not result.face_landmarks or len(result.face_landmarks[0]) != 478:
        raise ValueError("正面の顔を含む切り出し範囲を指定してください")
    pts = np.array([(p.x * span, p.y * span) for p in result.face_landmarks[0]])
    result = measure(pts)
    for key in result:
        result[key]["lid_scale"] = data["eyes"][key]["lid_scale"]
    args.output.write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main()
