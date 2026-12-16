"""長い濃色の髪を、同じ投影・同じ行・同じ明度の境界で比べる。"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from settings import profile

MIN_RUN = 8


def contour(image, threshold, bounds):
    a = np.asarray(image.convert("L")) < threshold
    a[:, : bounds[0]] = False
    a[:, bounds[1] :] = False
    # 一本だけの遊び毛と白いニットの模様を外す。8画素以上続く区間の外縁を取る。
    run = MIN_RUN
    total = np.pad(a.cumsum(axis=1), ((0, 0), (1, 0)))
    mask = total[:, run:] - total[:, :-run] == run
    left = np.argmax(mask, axis=1)
    right = mask.shape[1] - np.argmax(mask[:, ::-1], axis=1) + run - 2
    valid = mask.any(axis=1)
    candidates = np.flatnonzero(
        np.convolve(valid.astype(int), np.ones(6), "valid") == 6
    )
    if not len(candidates):
        raise ValueError("髪を検出できません。背景色と明度の境界を確認してください")
    top = int(candidates[0])
    return left, right, valid, top


def evaluate(image, rows, threshold, bounds, color, plot):
    left, right, valid, top = contour(image, threshold, bounds)
    if top == 0:
        raise ValueError("頭頂が画面をはみ出していないか確認してください")
    overlay = image.copy()
    pen = ImageDraw.Draw(overlay)
    result = {"top": top, "crown": rows["eye"] - top}
    pen.line((bounds[0], top, bounds[1], top), color, 3)
    for label, y in rows.items():
        series = slice(y - 5, y + 6)
        ok = valid[series]
        if ok.sum() < 6:
            raise ValueError(f"{label} で髪の境界を判別できません")
        l, r = [int(np.median(edge[series][ok])) for edge in [left, right]]
        if l <= bounds[0] or r >= bounds[1] - 1:
            raise ValueError(f"{label} の髪が測定範囲をはみ出しています")
        result[label] = {"left": l, "right": r, "width": r - l}
        pen.line((l, y, r, y), color, 2)
        for x in [l, r]:
            plot.ellipse((x - 6, y - 6, x + 6, y + 6), color)
            pen.ellipse((x - 6, y - 6, x + 6, y + 6), color, "#142329", 2)
    # 片側の毛が顔に隠れると境界が反対側や口元に飛ぶ。離れた点は結ばない。
    for edge in (left, right):
        for y in range(top + 1, min(len(valid), rows["shoulder"] + 1)):
            if valid[y - 1] and valid[y] and abs(edge[y] - edge[y - 1]) <= MIN_RUN:
                plot.line((int(edge[y - 1]), y - 1, int(edge[y]), y), color, 3)
    return result, overlay


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--threshold", type=int, default=113)
    parser.add_argument("--bounds", type=int, nargs=2, default=(0, 1300))
    args = parser.parse_args()
    if not 0 <= args.bounds[0] < args.bounds[1] <= 1536:
        raise ValueError("横方向の検査範囲は広げた画像の内側で指定してください")
    folder = args.folder
    number = json.loads((folder / "camera.json").read_text())["number"]
    marks = json.loads((folder / "landmarks.json").read_text())
    boxes = profile(number)["crops"]
    source = (
        Path(__file__).resolve().parents[3]
        / f".work/people-sheets/hires/{number:02d}.jpg"
    )
    summary = {}
    with Image.open(source) as im:
        for key, name in [("front", "front"), ("three_quarter", "angle")]:
            x, y, r, b = boxes[key]
            margin = (r - x) / 4
            box = (x - margin, y - margin, r + margin, b + margin)
            # 元の設定画の外まで広げる場合、黒い余白を髪に含めない。
            photo = Image.new("RGB", (1536, 1536), "white")
            l, t = max(box[0], 0), max(box[1], 0)
            crop = im.crop((l, t, min(box[2], im.width), min(box[3], im.height)))
            factor = 1024 / (r - x)
            photo.paste(
                crop.resize(
                    tuple(round(i * factor) for i in crop.size),
                    Image.Resampling.LANCZOS,
                ),
                (round((l - box[0]) * factor), round((t - box[1]) * factor)),
            )
            model = Image.open(folder / "lighting" / f"hair-{name}.png").convert("RGB")
            if model.size != photo.size:
                raise ValueError("比較用の拡張画像を作り直してください")
            pts = np.asarray(marks[key]["sheet"]["points"])

            def height(ids, pts=pts):
                return round(float(pts[ids, 1].mean())) + 256

            rows = {
                "eye": height([468, 473]),
                "mouth": height([61, 291]),
                "chin": height([152]),
            }
            # 背中へ下ろした髪は肩の陰に隠れる。両方で襟足が見える高さを指定できる。
            ratio = profile(number).get("inspection", {}).get("shoulder", 0.48)
            rows["shoulder"] = rows["chin"] + round(
                (rows["chin"] - rows["eye"]) * ratio
            )
            plot = Image.new("RGB", photo.size, "#13212d")
            draw = ImageDraw.Draw(plot)
            board = Image.new("RGB", (3072, 1536))
            summary[key] = {"rows": rows}
            for i, (label, picture, color) in enumerate(
                [("sheet", photo, "#ffc449"), ("glb", model, "#57efce")]
            ):
                result, overlay = evaluate(
                    picture, rows, args.threshold, args.bounds, color, draw
                )
                board.paste(overlay, (i * 1536, 0))
                summary[key][label] = result
                print(
                    key,
                    label,
                    "頭頂から目、目・口・顎・肩の幅",
                    result["crown"],
                    *[result[k]["width"] for k in rows],
                )
            board.save(folder / f"ref-hair-{name}.webp", quality=94)
            plot.save(folder / f"hair-lines-{name}.png")
    (folder / "hair-outline.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main()
