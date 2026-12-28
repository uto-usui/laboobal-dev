# /// script
# dependencies = ["pillow"]
# ///
"""画像と動画のコマに名前を付けて、1 枚に並べる。

uv run sheet.py <出力> <列の数> <1 枚の幅> 名前=ファイル[@秒][#x,y,幅,高さ] ...
"""

import io
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = (
    "/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
    "NotoSansCJK-Regular.ttc",
)


def label_font():
    for name in FONTS:
        try:
            return ImageFont.truetype(name, 18)
        except OSError:
            pass
    sys.exit(f"日本語のフォントが見つからない: {', '.join(FONTS)}")


def load(source, width):
    source, _, crop = source.partition("#")
    path, _, second = source.partition("@")
    if second:
        command = ["ffmpeg", "-v", "error", "-ss", second, "-i", path]
        command += ["-frames:v", "1", "-c:v", "png", "-f", "image2pipe", "-"]
        frame = subprocess.run(command, capture_output=True, check=True).stdout
        path = io.BytesIO(frame)
    image = Image.open(path).convert("RGB")
    if crop:
        x, y, w, h = map(int, crop.split(","))
        image = image.crop((x, y, x + w, y + h))
    return image.resize((width, round(image.height * width / image.width)))


out, columns, width = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
cells = [argument.split("=", 1) for argument in sys.argv[4:]]
images = [(name, load(source, width)) for name, source in cells]
rows = [images[i : i + columns] for i in range(0, len(images), columns)]
heights = [max(image.height for _, image in row) for row in rows]
sheet = Image.new("RGB", (columns * width, sum(heights)))
draw = ImageDraw.Draw(sheet)
font = label_font()
top = 0
for row, height in zip(rows, heights):
    for column, (name, image) in enumerate(row):
        left = column * width
        sheet.paste(image, (left, top))
        right = left + draw.textlength(name, font=font) + 10
        draw.rectangle((left, top, right, top + 26), fill="black")
        draw.text((left + 5, top + 3), name, fill="white", font=font)
    top += height
sheet.save(out, quality=90)
