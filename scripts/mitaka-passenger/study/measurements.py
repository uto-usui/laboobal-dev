"""同じカメラの設定画と配布モデルを比較する。出力には設定画が写るため手元でのみ使う。"""

import argparse
import json
from pathlib import Path

import mediapipe as mp
import numpy as np
from landmarks import LOOPS
from mediapipe.tasks.python import vision
from PIL import Image, ImageDraw
from settings import profile

MOUTH = [
    61,
    185,
    40,
    39,
    37,
    0,
    267,
    269,
    270,
    409,
    291,
    375,
    321,
    405,
    314,
    17,
    84,
    181,
    91,
    146,
    61,
]
NOSE = [98, 97, 2, 326, 327]


def skin_contrast(points, image):
    pixels = np.array(image, dtype=float)
    radius = max(1, round(np.linalg.norm(points[473] - points[468]) * 0.035))

    def rgb(q):
        x, y = np.rint(q).astype(int)
        patch = pixels[
            max(0, y - radius) : y + radius + 1, max(0, x - radius) : x + radius + 1
        ]
        if not patch.size:
            raise ValueError("顔の計測範囲が画面の外にあります")
        return np.median(patch, (0, 1))

    def redness(q):
        r, g, _ = rgb(q)
        return r - g

    lip = np.mean(
        [
            redness(points[14] * 0.52 + points[17] * 0.48),
            redness((points[13] + points[0]) * 0.5),
        ]
    )
    cheek = np.mean([redness(points[i]) for i in [50, 280]])
    return float(lip - cheek)


def measurements(points):
    axis = points[473] - points[468]
    d = np.linalg.norm(axis)
    h = (points - points[[468, 473]].mean(0)) @ np.array([-axis[1], axis[0]]) / d

    def distance(a, b):
        return float(np.linalg.norm(points[b] - points[a]))

    return {
        "eye_width": [distance(33, 133), distance(362, 263)],
        "opening": [distance(159, 145), distance(386, 374)],
        "mouth_width": distance(61, 291),
        "corner_lift": float(h[[13, 14]].mean() - h[[61, 291]].mean()),
        "nose_width": distance(98, 327),
        "brow_height": float(-h[[105, 52, 334, 282]].mean()),
        "brow_depth": (distance(105, 52) + distance(334, 282)) / 2,
    }


def detect(detector, image):
    sample = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.array(image))
    found = detector.detect(sample).face_landmarks
    if len(found) != 1 or len(found[0]) != 478:
        raise ValueError("顔が1人だけ写った画像を指定してください")
    return np.array([(p.x * image.width, p.y * image.height) for p in found[0]])


def draw(image, points, color):
    output = image.copy()
    pen = ImageDraw.Draw(output)
    for ids in [*LOOPS["right"], *LOOPS["left"], NOSE, MOUTH, [61, 13, 291]]:
        coords = [tuple(p) for p in points[ids]]
        pen.line(coords, fill=color, width=1)
        for x, y in coords:
            pen.ellipse((x - 2, y - 2, x + 2, y + 2), fill=color, outline="#142329")
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("model", type=Path)
    args = parser.parse_args()
    n = json.loads((args.folder / "camera.json").read_text())["number"]
    sheet = (
        Path(__file__).resolve().parents[3] / f".work/people-sheets/hires/{n:02d}.jpg"
    )
    options = vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model))
    )
    results = {}
    with (
        vision.FaceLandmarker.create_from_options(options) as detector,
        Image.open(sheet) as reference,
    ):
        for view, shot in [("front", "flame"), ("three_quarter", "angle")]:
            box = profile(n)["crops"][view]
            photo = (
                reference.crop(box)
                .convert("RGB")
                .resize((1024, 1024), Image.Resampling.LANCZOS)
            )
            model = Image.open(args.folder / "lighting" / (shot + ".png")).convert(
                "RGB"
            )
            if model.size != photo.size:
                raise ValueError("1024 角の比較画像が必要です")
            board = Image.new("RGB", (2048, 1024))
            pair = {}
            for name, img, x, col in [
                ("sheet", photo, 0, "#ffbb43"),
                ("model", model, 1024, "#36f7db"),
            ]:
                points = detect(detector, img)
                pair[name] = {
                    "px": measurements(points),
                    "lip_redness": skin_contrast(points, img),
                    "points": points.round(3).tolist(),
                }
                board.paste(draw(img, points, col), (x, 0))
            board.save(args.folder / f"ref-{view}.png")
            results[view] = pair
            print(
                view,
                "唇と頬の赤みの差 (R-G)",
                *[round(data["lip_redness"], 1) for data in pair.values()],
            )
            for key, before in pair["sheet"]["px"].items():
                actual = pair["model"]["px"][key]
                print(
                    view,
                    key,
                    "設定画",
                    np.round(before, 1),
                    "GLB",
                    np.round(actual, 1),
                    "差",
                    np.round(np.subtract(actual, before), 1),
                )
    (args.folder / "landmarks.json").write_text(json.dumps(results))


if __name__ == "__main__":
    main()
