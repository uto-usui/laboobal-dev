"""同じ範囲の床を比べる。写真を含む出力は作業用のフォルダーに限る。"""

import json
from argparse import ArgumentParser
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

review = Path(".work/east/review")
views = json.loads(Path(__file__).with_name("views.json").read_text())
# 写真と前後の描画のいずれも、誘導ブロックや人物を避けて石と目地を切り出す。
regions = {
    "0930": (0.548, 0.766, 0.809, 0.966),
    "0931": (0.12, 0.774, 0.54, 0.96),
    "0932": (0.294, 0.804, 0.702, 0.94),
    "0933": (0.18, 0.811, 0.81, 0.965),
    "0934": (0.096, 0.819, 0.704, 0.97),
    "0935": (0.32, 0.829, 0.766, 0.943),
    "0936": (0.269, 0.811, 0.488, 0.976),
}


def inspect(image):
    rgb = np.asarray(image.convert("RGB"), dtype=float)
    light = rgb @ np.array([0.2126, 0.7152, 0.0722])
    return {
        "median": np.median(rgb, axis=(0, 1)).tolist(),
        "spread": round(float(light.std()), 2),
    }


def compare(source):
    report = {}
    sheet = Image.new("RGB", (3 * 767, 224 * len(regions)), "#151c20")
    pen = ImageDraw.Draw(sheet)
    for index, (key, rect) in enumerate(regions.items()):
        x, y, end, bottom = (
            round(v * d) for v, d in zip(rect, [1200, 1080, 1200, 1080], strict=True)
        )
        report[key] = {"rect": [x, y, end, bottom]}
        top = views[key][-1]
        for column, phase in enumerate(["photo", "before", "after"]):
            if phase == "photo":
                (original,) = source.glob(f"2026-12-17-*/IMG_{key}.*")
                with Image.open(original) as img:
                    target = ImageOps.exif_transpose(img).resize(
                        (1200, 1600), Image.Resampling.LANCZOS
                    )
                crop = target.crop((x, y + top, end, bottom + top))
            else:
                with Image.open(review / "survey" / phase / (key + ".png")) as img:
                    assert img.size == (1920, 1080)
                    crop = img.crop((x + 360, y, end + 360, bottom))
            values = inspect(crop)
            report[key][phase] = values
            pen.text(
                (column * 767 + 6, index * 224 + 3),
                f"{key} / {phase}   RGB {values['median']}   SD {values['spread']}",
                fill="#cae3e4",
                font_size=17,
            )
            crop.thumbnail((752, 189), Image.Resampling.LANCZOS)
            sheet.paste(crop, (column * 767 + 6, index * 224 + 27))
    (review / "floor.json").write_text(json.dumps(report, indent=2))
    sheet.save(review / "floor.webp", quality=96)


if __name__ == "__main__":
    args = ArgumentParser()
    args.add_argument("--photos", type=Path, required=True)
    compare(args.parse_args().photos)
