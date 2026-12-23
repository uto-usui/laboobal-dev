"""自作のシューの断面を使い、液晶、紙の卓上メニュー、角の袖看板を印刷する。"""

import sys
from functools import lru_cache
from math import cos, pi, sin
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
import itertools

from coatings import build, ink, surface, text, woven
from shell import flavours, source

blue = "#344795"
navy = "#343764"
sky = "#92c2dd"
red = "#bf394a"
green = "#376951"
gold = "#dea63f"
amber = "#e6bc3a"
rose = "#dd8491"
ivory = "#e5dfd0"
pale = "#e2e3e3"
brown = "#683f35"
colour = ["#d0873c", "#89503d", "#bc445c", "#487298"]
names = ["カスタード", "ショコラ", "苺ミルク", "クッキー"]
prices = ["280", "350", "350", "300"]
palette = {
    "FloorClay": surface("granite", "c49773", 0.04, 0.55),
    "Grout": surface("porcelain", "756350", 0, 0.41),
}


def family(kind, codes, metal=0, depth=0.38, **attrs):
    for k, col in codes.items():
        palette[k] = surface(kind, col, metal, depth, **attrs)


family(
    "paint",
    {
        "Lime": "d8d5ce",
        "White": "dddcda",
        "Relief": "e2e0dc",
        "Sun": "efbc35",
        "Ochre": "c78637",
        "Carton": "deb937",
        "Graphite": "3e4146",
        "Chassis": "463e3a",
        "Letters": "37468e",
        "Cream": "ddd2c0",
        "Grease": "dcc48d",
        "Occlusion": "996737",
    },
)
family(
    "drawn", {"Polish": "c6c6c8", "Stainless": "bcb9b8", "Kick": "838183"}, 0.897, 0.43
)
family(
    "rubber",
    {
        "Seal": "373639",
        "Casing": "3f3b3e",
        "Rubber": "363638",
        "Ink": "37373d",
        "Gasket": "403f44",
        "Carbon": "353741",
    },
    0,
    0.33,
)
family("porcelain", {"Porcelain": "d5d7d6", "Quartz": "ddd5c6"}, 0.018, 0.26)
family("woven", {"Ribbon": "b53743", "Binding": "9f373d"}, 0, 0.47, density=7830)
for mat, alpha in [("Pet", 0.069), ("CasePane", 0.074), ("Cover", 0.118)]:
    palette[mat] = surface("glass", "b7c9cc", 0.021, 0.171, alpha=alpha)
for mat, c, emission in [
    ("Lamp", "d8dede", [0.783, 0.8, 0.84]),
    ("SkyGlow", "7cc7dd", [0.46, 0.88, 0.96]),
    ("Green", "66c787", [0.38, 0.97, 0.68]),
    ("Strip", "dddcca", [0.78, 0.79, 0.74]),
    ("Sunlight", "e2d669", [0.91, 0.892, 0.52]),
]:
    palette[mat] = surface("silk", c, 0, 0.26, emission=emission)


def pastry(key):
    # メニューの撮影には元画像を使い、ショーケース内は 1 m に 1024 画素以上を残す。
    def maps():
        return [
            np.asarray(
                Image.open(source / f"{key}-{label}.png")
                .convert("RGB")
                .resize((1024, 684), Image.Resampling.LANCZOS)
            )
            for label in ("color", "normal", "orm")
        ]

    return maps


for k in flavours:
    palette[k] = surface(k.lower(), "dcdcdc", 0, 0.86, density=1024)


@lru_cache
def photograph(i):
    with Image.open(source / "catalogue.png") as page:
        w = page.width // 2
        cell = page.crop(
            (w * (i % 2), w * (i // 2), w * (1 + i % 2), w * (1 + i // 2))
        ).convert("RGBA")
        return cell.crop(cell.getbbox())


def dish(pic, index, x, y, width, angle=0):
    source = photograph(index)
    bun = source.resize(
        (int(width), round(width * source.height / source.width)),
        Image.Resampling.LANCZOS,
    )
    if angle:
        bun = bun.rotate(angle, Image.Resampling.BICUBIC, expand=True)
    sx, sy = round(x - 0.5 * bun.width), round(y - 0.5 * bun.height)
    shade = Image.new("L", pic.size)
    layer = bun.getchannel("A")
    shade.paste(layer, (sx + round(0.013 * width), sy + round(0.021 * width)))
    shade = shade.filter(ImageFilter.GaussianBlur(width * 0.022)).point(
        lambda p: round(0.44 * p)
    )
    pic.paste(brown, (0, 0, pic.width, pic.height), shade)
    pic.paste(bun, (sx, sy), layer)


def star(d, x, y, r, col, points=4):
    p = []
    for i in range(points * 2):
        t = pi * i / points
        q = r * (0.311 if i % 2 else 1.0)
        p.append((x + q * sin(t), y - q * cos(t)))
    d.polygon(p, fill=col)


def sparkle(d, w, h, seed=111, n=123):
    rng = Random(seed)
    for i in range(n):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        r = rng.uniform(0.009, 0.039) * h
        star(d, x, y, r, [ivory, sky, rose, gold][i % 4], 5 if i % 3 else 4)
        if i % 3 == 0:
            d.ellipse(
                (x + 2 * r, y - r, x + 3 * r, y), None, pale, max(1, int(0.14 * r))
            )


def emblem(d, x, y, r, foreground=blue, background=pale):
    # 麦の紋の中に、クリームの渦を描いた焼き菓子を置く。
    def point(a, b):
        return (x + r * a, y + r * b)

    def oval(u, v, rx, ry, col, line=0, w=0.04):
        d.ellipse(
            (*point(u - rx, v - ry), *point(u + rx, v + ry)),
            col,
            line or None,
            max(1, round(r * w)),
        )

    def stroke(points, w, col):
        d.line([point(a, b) for a, b in points], col, round(r * w), joint="curve")
        for a, b in points:
            oval(a, b, w * 0.499, w * 0.499, col)

    for s in (-1, 1):
        stem = [
            (0.231 * s, 0.75),
            (0.658 * s, 0.563),
            (0.874 * s, 0.189),
            (0.897 * s, -0.147),
        ]
        stroke(stem, 0.029, foreground)
        for i in range(9):
            a = 0.36 + i * 0.132
            u, v = 0.869 * sin(a) * s, 0.782 * cos(a)
            for sign in (-1, 1):
                t = a - 0.34 * sign
                delta = 0.19
                d.polygon(
                    [
                        point(u, v),
                        point(
                            u + 0.061 * sign * s * cos(t) + delta * 0.55 * s * cos(a),
                            v + 0.053 * sign * sin(t) - delta * 0.51 * sin(a),
                        ),
                        point(u + delta * s * cos(t), v - delta * sin(t)),
                    ],
                    fill=foreground,
                )
    oval(0, 0.284, 0.592, 0.341, foreground)
    oval(0, 0.248, 0.562, 0.264, background)
    stroke(
        [(-0.52 + 0.046 * t, 0.257 + 0.044 * sin(t * 0.921)) for t in range(24)],
        0.068,
        foreground,
    )
    top = [
        (-0.633, 0.064),
        (-0.58, -0.173),
        (-0.438, -0.274),
        (-0.359, -0.431),
        (-0.18, -0.458),
        (0.021, -0.619),
        (0.221, -0.441),
        (0.392, -0.402),
        (0.49, -0.238),
        (0.611, -0.154),
        (0.639, 0.064),
    ]
    # 角の間を丸くふくらませる。曲面を見上げても頂部の筋がつながるようにする。
    scallops = []
    for (a, b), (c, e) in itertools.pairwise(top):
        for t in np.linspace(0, 1, 32, endpoint=False):
            scallops.append(
                (
                    a * (1 - t) + c * t + 0.191 * t * (1 - t) * (e - b) / 0.25,
                    b * (1 - t) + e * t - 0.166 * t * (1 - t) * (c - a) / 0.25,
                )
            )
    top = scallops + [top[-1]]
    d.polygon([point(*v) for v in top], fill=background)
    stroke(top + [top[0]], 0.055, foreground)
    stroke([(-0.29, -0.187), (-0.19, -0.237), (-0.13, -0.369)], 0.037, foreground)
    stroke([(0.053, -0.421), (0.164, -0.273), (0.238, -0.233)], 0.037, foreground)
    for a, b, q in [
        (-0.652, -0.476, 0.117),
        (0.479, -0.676, 0.073),
        (-0.11, -0.816, 0.091),
    ]:
        star(d, *point(a, b), q * r, foreground)


def badge(key):
    if key == "Roundel":
        pic, d = ink((1280, 1280), sky)
        for i, c in [
            (19, navy),
            (31, sky),
            (144, blue),
            (156, amber),
            (179, pale),
            (196, amber),
        ]:
            d.ellipse((i, i, 1280 - i, 1280 - i), c)
        emblem(d, 641, 652, 432)
        for side in [-1, 1]:
            star(d, 641 + side * 540, 632, 47, blue)
        for top, label in [(1, "CHOU   ATELIER"), (-1, "焼きたて  シュー工房")]:
            for j, ch in enumerate(label):
                a = (j - (len(label) - 1) * 0.5) * (2.39 / len(label))
                x, y = 640 + 547 * sin(a), 640 - top * 547 * cos(a)
                letter = Image.new("RGBA", (160, 160))
                text(ImageDraw.Draw(letter), 80, 80, ch, 76 if top > 0 else 64, blue, 8)
                letter = letter.rotate(-a * 180 / pi * top, Image.Resampling.BICUBIC)
                pic.paste(letter, (int(x) - 80, int(y) - 80), letter)
        return pic
    if key == "ShopApron":
        pic, d = ink((5888, 1080), amber)
        emblem(d, 1872, 527, 693, navy, pale)
        text(
            d, 3341, 336, "beard papa", 263, blue, 8, stroke_width=18, stroke_fill=pale
        )
        text(d, 3331, 606, "焼きたての皮と、なめらかなクリーム", 74, navy, 6)
        for j in range(67):
            x = 2831 + 33 * j
            y = 724 + 0.081 * (x - 3920) ** 2 / 500
            d.ellipse((x - 9, y - 8, x + 9, y + 8), pale)
        for x, y, r in [
            (1097, 199, 76),
            (1204, 666, 65),
            (4381, 515, 85),
            (2647, 388, 57),
            (4469, 296, 42),
        ]:
            star(d, x, y, r, pale)
        return pic
    if key == "Pennant":
        pic, d = ink((684, 976), red)
        sparkle(d, 684, 976, n=58)
        d.rectangle((19, 16, 664, 953), None, pale, 9)
        text(d, 342, 130, "WINTER", 125, pale, 8)
        text(d, 342, 243, "SELECTION", 82, pale, 6)
        d.ellipse((86, 283, 598, 795), green, pale, 9)
        emblem(d, 342, 544, 229, pale, green)
        text(d, 342, 872, "冬のおやつ便", 73, pale)
        return pic
    raise ValueError(key)


def lcd(key):
    middle = key == "Assorted"
    berry = key == "BerryOffer"
    index = 2 if berry else 1
    pic, d = ink((1728, 960), "#d62c3b" if key != "CocoaOffer" else "#c7343e")
    sparkle(d, 1728, 960, 114 + index, n=74)
    for i in range(8):
        x = 52 + 229 * i
        d.polygon(
            [(x, 399), (x + 85, 937), (x + 128, 937), (x + 46, 388)], fill="#d9656f"
        )
    d.rounded_rectangle((52, 210, 1676, 919), 57, "#779ad2" if middle else "#ebbf5c")
    d.rounded_rectangle((65, 219, 1663, 907), 48, None, ivory, 7)
    d.rounded_rectangle((493, 18, 1215, 103), 51, green)
    text(d, 854, 60, "WINTER   •   CHOU   ATELIER", 39, pale, "Georgia Bold")
    title = (
        "冬の食べくらべセット"
        if middle
        else "苺のミルクシュー"
        if berry
        else "香ばしショコラ"
    )
    text(
        d,
        863,
        196,
        title,
        137 if middle else 153,
        green if middle else navy,
        8,
        stroke_width=15,
        stroke_fill=ivory,
    )
    if middle:
        for i in range(4):
            dish(pic, [0, 2, 3, 1][i], 290 + 374 * i, 534, 443, 7 - i * 5)
        d.rounded_rectangle((127, 735, 636, 872), 63, green)
        text(d, 383, 797, "6 個入り", 89, ivory, 8)
        text(d, 763, 815, "税込", 64, navy)
        text(d, 1189, 789, "1,580", 208, green, 8)
        text(d, 1548, 827, "円", 88, green, 8)
    else:
        dish(pic, index, 505, 588, 729, 11)
        dish(pic, 3 if berry else 0, 1002, 607, 694, -13)
        d.ellipse((1265, 461, 1642, 856), red, ivory, 10)
        text(d, 1450, 570, "税込 1 個", 48, ivory, 8)
        text(d, 1450, 683, "350", 127, ivory, 8)
        text(d, 1450, 786, "円", 67, ivory)
    return pic


def placard(i):
    scheme = [green, green, red, red, blue, blue][i]
    pic, d = ink((928, 694), scheme)
    sparkle(d, 928, 694, 49 + i, n=42)
    d.rounded_rectangle((13, 207, 915, 680), 23, pale)
    d.rectangle((21, 16, 907, 675), None, ivory, 4)
    text(d, 463, 64, "CHOU    •    WINTER    SELECTION", 35, ivory, "Georgia Bold")
    text(
        d,
        462,
        145,
        [
            "焼きたてセット",
            "冬の贈りもの",
            "よくばり三種",
            "冬の食べくらべ",
            "バラエティ",
            "季節のシュー",
        ][i],
        82,
        ivory,
        8,
    )
    for n in range(4):
        j = [0, 3, 1, 2][(n + i) % 4]
        dish(pic, j, 135 + 214 * n, 361, 253, 8 * sin(i + n))
    text(d, 460, 516, "お好きな味の組み合わせをお楽しみください", 31, brown)
    d.rounded_rectangle((45, 568, 335, 650), 32, scheme)
    text(d, 188, 606, str([6, 8, 6, 6, 5, 5][i]) + " 個入り", 48, ivory, 8)
    text(d, 392, 622, "税込", 34, red, 6)
    text(
        d,
        655,
        599,
        ["1,680", "2,250", "1,650", "1,580", "1,450", "1,500"][i] + " 円",
        81,
        red,
        8,
    )
    return pic


def ticket(key):
    if key == "Cards":
        pic, d = ink((2784, 1388), pale)
        for i in range(6):
            pic.paste(placard(i), (i % 3 * 928, i // 3 * 694))
        return pic
    if key in ("Gift", "Festival"):
        code = green if key == "Gift" else red
        pic, d = ink((864, 1848), code)
        sparkle(d, 864, 1848, n=64)
        text(d, 432, 125, "冬の限定", 153, ivory, 8)
        text(d, 432, 258, "Christmas  Selection", 61, pale, "Georgia Bold")
        d.ellipse((126, 339, 738, 951), amber)
        dish(pic, 1 if key == "Gift" else 2, 457, 691, 664, 14)
        d.rounded_rectangle((64, 1023, 805, 1758), 45, ivory)
        text(
            d,
            437,
            1124,
            "春を待つ苺" if key == "Festival" else "おやつ便",
            103,
            code,
            8,
        )
        text(d, 429, 1284, "お持ち帰り　受付中", 55, navy)
        dish(pic, 0, 285, 1432, 286, 14)
        dish(pic, 3, 588, 1432, 302, -13)
        text(d, 431, 1650, "3 個  930 円", 86, red, 8)
        return pic
    if key == "MenuTall":
        pic, d = ink((1080, 2048), ivory)
        pic.paste(placard(3).resize((1080, 806), Image.Resampling.LANCZOS))
        for i in range(4):
            y = 958 + i * 296
            d.line((47, y + 129, 1034, y + 129), gold, 4)
            dish(pic, i, 218, y, 309)
            text(d, 703, y - 54, names[i], 81, navy, 8)
            text(d, 703, y + 45, prices[i] + " 円", 86, red, 8)
        return pic
    if key == "Flavors":
        pic, d = ink((3584, 188), ivory)
        for i, k in enumerate((0, 1, 3, 2, 1, 2, 0)):
            x = 512 * i
            d.rectangle((x + 2, 1, x + 509, 186), None, colour[k], 6)
            dish(pic, k, x + 116, 91, 204)
            text(d, x + 364, 50, names[k], 44, navy, 8)
            text(d, x + 360, 129, prices[k] + " 円", 54, red, 8)
        return pic
    if key in ("Order", "Cash"):
        pic, d = ink((560, 358), amber)
        text(d, 280, 76, "ATELIER   CHOU", 37, navy, "Georgia Bold")
        text(d, 280, 173, "ご注文口" if key == "Order" else "お会計口", 103, navy, 8)
        text(d, 280, 278, "ORDER HERE" if key == "Order" else "PAY HERE", 44, navy)
        return pic
    if key in ["Wash", "Comms", "Tap", "Stock"]:
        pic, d = ink((474, 222), ivory)
        c = red if key == "Wash" else green
        d.rectangle((6, 5, 466, 215), None, c, 9)
        text(
            d,
            237,
            109,
            {
                "Wash": "アルコール",
                "Tap": "カード",
                "Comms": "通話口",
                "Stock": "仕込み分",
            }[key],
            72,
            c,
            8,
        )
        return pic
    if key == "Steps":
        pic, d = ink((1488, 388), pale)
        text(d, 744, 83, "ご注文の流れ", 57, navy, 8)
        for j, word in enumerate(("① 種類を選ぶ", "② 個数を伝える", "③ お会計")):
            text(d, 267 + 474 * j, 201, word, 49, red, 8)
        for u in (487, 1008):
            d.line((u - 36, 200, u + 21, 200), red, 10)
            d.polygon([(u + 9, 172), (u + 46, 200), (u + 9, 228)], red)
        text(d, 744, 319, "ご注文のあと、ひとつずつクリームをお詰めします", 39, brown)
        return pic
    if key == "Procedures":
        pic, d = ink((1280, 1736), pale)
        for i, heading in enumerate(("仕込み表", "本日の予定", "焼成時刻", "確認表")):
            x = 640 * (i % 2)
            y = 868 * (i // 2)
            d.rectangle((x + 39, y + 31, x + 601, y + 151), colour[i])
            text(d, x + 314, y + 87, heading, 69, ivory, 8)
            for k in range(11):
                a = y + 184 + 55 * k
                d.rectangle((x + 46, a, x + 589, a + 49), None, navy, 2)
                text(d, x + 134, a + 25, str(8 + k) + " 時", 26, navy)
                text(d, x + 367, a + 25, names[(k + i) % 4], 28, brown)
                d.line((x + 226, a, x + 226, a + 46), navy, 3)
                d.rectangle((x + 507, a + 8, x + 546, a + 41), None, red, 3)
        return pic
    if key == "Pay":
        pic, d = ink((728, 576), "#8ca5b4")
        d.rectangle((19, 17, 709, 124), navy)
        text(d, 362, 67, "お会計", 63, pale, 8)
        for j in range(5):
            d.rectangle(
                (22, 141 + 62 * j, 712, 198 + 62 * j), ivory if j % 2 else "#c7c9d4"
            )
            text(d, 78, 166 + 62 * j, names[j % 4], 31, navy, 5, "lm")
            text(d, 593, 166 + 62 * j, prices[j % 4] + " 円", 32, brown, 5)
        d.rectangle((24, 473, 708, 555), green)
        text(d, 367, 512, "合計　　1,560 円", 51, pale, 8)
        return pic
    if key in ("Heat", "Timer"):
        pic, d = ink((464, 224), "#393e41")
        text(d, 232, 114, "182°C" if key == "Heat" else "04:19", 107, "#e08a4c", 6)
        return pic
    raise ValueError(key)


art = {}
for fn, keys in [
    (lcd, "Assorted BerryOffer CocoaOffer"),
    (badge, "ShopApron Roundel Pennant"),
    (
        ticket,
        "Cards Gift Festival Flavors Order Cash Comms MenuTall Wash Steps Stock Pay Heat Timer Procedures Tap",
    ),
]:
    for key in keys.split():
        settings = {"range": (61, 201)}
        if fn is lcd or key in ("Roundel", "Heat", "Timer", "Pay"):
            settings["emission"] = [0.817, 0.841, 0.958]
        art[key] = (lambda key=key, fn=fn: fn(key), settings)
build(
    "choux", palette, art, {"woven": woven, **{k.lower(): pastry(k) for k in flavours}}
)
