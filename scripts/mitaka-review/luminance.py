# /// script
# dependencies = ["numpy", "pillow"]
# ///
"""画面の明るさを測る。動画は「ファイル@秒」で 1 コマを指定する。"""

import io
import subprocess
import sys

import numpy as np
from PIL import Image


def load(source):
    path, _, second = source.partition("@")
    if not second:
        return Image.open(path).convert("RGB")
    command = ["ffmpeg", "-v", "error", "-ss", second, "-i", path]
    command += ["-frames:v", "1", "-c:v", "png", "-f", "image2pipe", "-"]
    frame = subprocess.run(command, capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(frame)).convert("RGB")


print("| 画面 | 5% 目 | 中央値 | 95% 目 | 差（段） |")
print("| --- | --- | --- | --- | --- |")
for source in sys.argv[1:]:
    image = load(source)
    image = image.resize((640, int(640 * image.height / image.width)))
    srgb = np.asarray(image).astype(float) / 255
    linear = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
    dark, middle, bright = np.percentile(
        linear @ [0.2126, 0.7152, 0.0722], [5, 50, 95]
    )
    stops = np.log2(bright / max(dark, 1e-4))
    name = source.rsplit("/", 1)[-1]
    print(f"| {name} | {dark:.3f} | {middle:.2f} | {bright:.2f} | {stops:.1f} |")
