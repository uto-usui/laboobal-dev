# /// script
# dependencies = ["numpy", "pillow"]
# ///
"""画像の一部の明るさと色を測る。

uv run region.py <ファイル[@秒]> [ファイル ...] -- <x,y,幅,高さ> [範囲 ...]
"""

import io
import subprocess
import sys

import numpy as np
from PIL import Image


def load(source):
    path, _, second = source.partition("@")
    if second:
        command = ["ffmpeg", "-v", "error", "-ss", second, "-i", path]
        command += ["-frames:v", "1", "-c:v", "png", "-f", "image2pipe", "-"]
        frame = subprocess.run(command, capture_output=True, check=True).stdout
        path = io.BytesIO(frame)
    return np.asarray(Image.open(path).convert("RGB")).astype(float)


split = sys.argv.index("--")
sources, areas = sys.argv[1:split], sys.argv[split + 1 :]
print("| 範囲 | 画像 | 輝度 | RGB | 緑÷赤 | 赤÷緑 |")
print("| --- | --- | --- | --- | --- | --- |")
images = [(source, load(source)) for source in sources]
for area in areas:
    x, y, w, h = map(int, area.split(","))
    for source, image in images:
        if min(x, y) < 0 or min(w, h) <= 0 or y + h > image.shape[0] or x + w > image.shape[1]:
            sys.exit(f"{area} は {source} の中に収まっていない")
        part = image[y : y + h, x : x + w] / 255
        linear = np.where(part <= 0.04045, part / 12.92, ((part + 0.055) / 1.055) ** 2.4)
        light = (linear @ [0.2126, 0.7152, 0.0722]).mean()
        red, green, blue = part.reshape(-1, 3).mean(0) * 255
        color = f"{red:.0f}, {green:.0f}, {blue:.0f}"
        ratios = " | ".join(f"{a / b:.2f}" if b else "なし" for a, b in ((green, red), (red, green)))
        print(f"| {area} | {source} | {light:.3f} | {color} | {ratios} |")
