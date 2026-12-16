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


def appearance(points, image):
    """瞳間距離に比例した帯で、目の縁と眉が頬から何階調沈むかを測る。"""
    distance = np.linalg.norm(points[473] - points[468])
    pixels = np.asarray(image, dtype=float)
    light = pixels @ np.array([0.299, 0.587, 0.114])
    cheeks = []
    for index in [50, 280]:
        x, y = np.rint(points[index]).astype(int)
        r = max(2, round(distance * 0.046))
        cheeks.append(
            np.median(pixels[y - r : y + r + 1, x - r : x + r + 1], axis=(0, 1))
        )
    cheek = np.mean(cheeks, axis=0)
    base = float(cheek @ np.array([0.299, 0.587, 0.114]))
    result = {"cheeks": cheek.tolist()}
    for kind in ["liner", "brows"]:
        values = []
        for upper, _, arch, bottom in LOOPS.values():
            mask = Image.new("1", image.size)
            pen = ImageDraw.Draw(mask)
            if kind == "liner":
                # 黒目自体を測らないように目の上の帯を取る。
                curve = points[upper[1:-1]] - [0, distance * 0.013]
                pen.line(
                    [tuple(q) for q in curve],
                    fill=1,
                    width=max(2, round(distance * 0.038)),
                )
            else:
                pen.polygon([tuple(q) for q in points[arch + bottom[::-1]]], fill=1)
            values.append(
                float(base - np.percentile(light[np.asarray(mask, dtype=bool)], 25))
            )
        result[kind] = values
    return result


face = [
    127,
    234,
    93,
    132,
    58,
    172,
    136,
    150,
    149,
    176,
    148,
    152,
    377,
    400,
    378,
    379,
    365,
    397,
    288,
    361,
    323,
    454,
    356,
    389,
    251,
    284,
    332,
    297,
    338,
    10,
    109,
    67,
    103,
    54,
    21,
    162,
]


def widths(points, rows):
    """左右の輪郭を同じ高さで切る。こめかみは前髪で隠れるので推定値。"""
    a = points[face]
    b = np.roll(a, -1, axis=0)
    result = {}
    for name, y in rows.items():
        use = (a[:, 1] > y) != (b[:, 1] > y)
        x = a[use, 0] + (b[use, 0] - a[use, 0]) * (y - a[use, 1]) / (
            b[use, 1] - a[use, 1]
        )
        result[name] = float(np.ptp(x)) if len(x) >= 2 else None
    return result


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
                    "appearance": appearance(points, img),
                    "lip_redness": skin_contrast(points, img),
                    "points": points.round(3).tolist(),
                }
                board.paste(draw(img, points, col), (x, 0))
            board.save(args.folder / f"ref-{view}.png")
            if view == "front":
                eye = np.asarray(pair["sheet"]["points"])[[468, 473]]
                distance = np.linalg.norm(eye[0] - eye[1])
                rows = {
                    label: round(float(eye[:, 1].mean() + k * distance))
                    for label, k in [
                        ("temple", -0.08),
                        ("cheekbone", 0.50),
                        ("angle", 1.02),
                        ("jaw", 1.25),
                        ("chin", 1.5),
                    ]
                }
                for label, data in pair.items():
                    data["outline_rows"] = rows
                    data["widths"] = widths(np.asarray(data["points"]), rows)
                    print(label, "輪郭", data["widths"])
            results[view] = pair
            for key, reference_value in pair["sheet"]["appearance"].items():
                model = pair["model"]["appearance"][key]
                delta = np.subtract(model, reference_value)
                print(
                    view,
                    key,
                    "設定画",
                    np.round(reference_value, 1),
                    "GLB",
                    np.round(model, 1),
                    "差",
                    np.round(delta, 1),
                    "平均絶対差",
                    round(float(np.abs(delta).mean()), 1),
                )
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
