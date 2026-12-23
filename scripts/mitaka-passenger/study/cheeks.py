"""左右の瞳を基準に、設定画と主改札で同じ位置の頬を測る。"""

import argparse
from math import hypot
from pathlib import Path
from statistics import median

from PIL import Image
from settings import profile


def cheeks(path, eyes):
    x1, y1, x2, y2 = eyes
    dx, dy = x2 - x1, y2 - y1
    if dx <= 0:
        raise ValueError("瞳の中心を画像の左、右の順で指定してください")
    radius = round(hypot(dx, dy) * 0.093)
    if radius < 2:
        raise ValueError("顔が小さすぎます。接写を使ってください")
    sides = []
    with Image.open(path) as src:
        for t in (-0.19, 1.19):
            # 瞳の少し外側で鼻の照りと髪の影を避ける。傾きも瞳の線に合わせる。
            x = round(x1 + t * dx - 0.46 * dy)
            y = round(y1 + t * dy + 0.46 * dx)
            box = (x - radius, y - radius, x + radius, y + radius)
            if min(box) < 0 or box[2] > src.width or box[3] > src.height:
                raise ValueError("頬の範囲が画像の外です")
            patch = src.crop(box).convert("RGB")
            sides.append(tuple(median(ch.tobytes()) for ch in patch.split()))
            print(box, sides[-1])
    return tuple((a + b) / 2 for a, b in zip(*sides, strict=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("number", type=int)
    parser.add_argument("render", type=Path)
    parser.add_argument("--eyes", nargs=4, type=float, required=True)
    args = parser.parse_args()
    ref = profile(args.number)["reference"]
    eyes = []
    for name in ("iris_r", "iris_l"):
        x, y = ref["front"][name]
        eyes.extend((x + ref["left"][0], y + ref["top"]))
    sheet = Path(__file__).resolve().parents[3] / ".work/people-sheets/hires"
    print("設定画", cheeks(sheet / f"{args.number:02d}.jpg", eyes))
    print("主改札", cheeks(args.render, args.eyes))


if __name__ == "__main__":
    main()
