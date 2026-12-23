"""店の札とロッカーの説明、窓の前の広告はすべて架空の紙面。"""

import sys
from math import cos, pi, sin
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
from coatings import build, crust, ink, surface, text, woven

palette = {"NorthPanel": surface("drawn", "c6bfb5", 0.35, 0.19)}


def family(kind, swatches, metal=0, depth=0.42, **kw):
    for name, colour in swatches.items():
        palette[name] = surface(kind, colour, metal, depth, **kw)


family(
    "paint",
    {
        "Porcelain": "dad7d1",
        "Grout": "655f5a",
        "Powder": "d5d8dd",
        "China": "d6d5c8",
        "Vermilion": "c83450",
        "Berry": "9f3538",
        "Wax": "ddd4c3",
        "Sky": "488bc3",
        "Mikan": "e38739",
        "Wattle": "e0ca34",
        "Poppy": "bb3745",
        "Grape": "884981",
        "LineGreen": "376e54",
        "Mullion": "b47441",
        "PetPaper": "d5cec2",
        "RicePaper": "d3c193",
        "Sage": "86a445",
        "LeafTea": "41623d",
        "Shiso": "3d533e",
    },
)
family(
    "porcelain",
    {
        "Biscuit": "d2cabc",
        "Plaster": "beb6aa",
        "Kitchen": "4a6c78",
        "BlueBlack": "384453",
    },
)
family(
    "rubber",
    {"Rubber": "38343a", "Ink": "393439", "Carbon": "424247", "Graphite": "453e40"},
)
family("drawn", {"Polish": "c7cbcc", "TrayGold": "c09051"}, 0.84, 0.29)
family(
    "timber",
    {
        "Cedar": "814337",
        "Bamboo": "d2a46a",
        "Honey": "c59250",
        "Elm": "ceb389",
        "Lacquer": "733237",
        "Wine": "633339",
    },
)
family(
    "woven",
    {"Flax": "aaa4a2", "Lemon": "dac966", "Linen": "d5d3c7"},
    0,
    0.51,
    density=5300,
)
family(
    "glass",
    {"TinBlack": "443b37", "Navy": "354057", "GlassLip": "548977"},
    0.115,
    0.085,
)
family(
    "crust",
    {
        "Crumb": "d39052",
        "Crisp": "dcac69",
        "Sear": "714347",
        "Mince": "bf7449",
        "Rice": "dfd4aa",
        "Bean": "894c4a",
        "Leek": "cad584",
        "Chestnut": "ddac4e",
        "Teriyaki": "a85646",
        "Soy": "784746",
    },
    0,
    0.68,
    density=9100,
)
for k, tint, alpha in [
    ("Pet", "d3d4cd", 0.052),
    ("PetRib", "dbdede", 0.138),
    ("CasePane", "abc8bc", 0.063),
    ("Window", "778a9c", 0.173),
]:
    palette[k] = surface("glass", tint, 0.02, 0.104, alpha=alpha)
for k, tint, emission in [
    ("Lamp", "d4d4cc", [0.865, 0.864, 0.799]),
    ("Brite", "ddd1a3", [1, 0.858, 0.579]),
    ("Steady", "e2dcca", [0.758, 0.697, 0.566]),
    ("Glow", "d09141", [0.958, 0.577, 0.238]),
    ("Green", "40c493", [0.27, 1, 0.712]),
]:
    palette[k] = surface("silk", tint, 0, 0.12, emission=emission)

paper = "#ece8dc"
white = "#e4e5de"
dark = "#383438"
indigo = "#374460"
red = "#ad3543"
leaf = "#3a7657"
gold = "#ce9748"
teal = "#3d8292"
apricot = "#d6823e"


def speckle(pic, amount=2, wood=0):
    rng = np.random.default_rng(717)
    h, w = pic.height, pic.width
    dots = rng.normal(0, amount, (h, w))
    if wood:
        x, y = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
        rings = (
            y * 140
            + 0.33 * np.sin(x * 5.6 + 2 * np.cos(y * 7))
            + 0.28 * np.sin(5 * y + x * 7)
        )
        dots += wood * (
            0.51 * np.cos(2 * pi * rings)
            + 0.38 * np.sin(4 * pi * rings)
            + rng.normal(0, 0.92, (h, 1))
        )
    return Image.fromarray(np.uint8(np.clip(np.asarray(pic) + dots[..., None], 0, 255)))


def vertical(d, x, y, word, size, gap=0, color=dark, weight=5):
    for j, c in enumerate(word):
        text(d, x, y + j * (size + gap), c, size, color, weight)


def labels(key):
    if key == "Tickets":
        pic, d = ink((1024, 1728), white)
        flavours = [
            "もも串",
            "炭火ねぎま",
            "つくね",
            "ふりそで",
            "塩こうじ",
            "皮たれ",
            "鶏唐揚げ",
            "串焼き重",
            "栗おこわ",
            "季節御膳",
            "春の折詰",
            "竹の子御膳",
            "もも盛合",
            "つくね串",
            "鶏唐揚げ",
            "ねぎま串",
        ]
        prices = [
            198,
            216,
            224,
            212,
            190,
            162,
            486,
            864,
            540,
            320,
            918,
            1080,
            648,
            562,
            486,
            626,
        ]
        for j, title in enumerate(flavours):
            x, y = 256 * (j % 4), 432 * (j // 4)
            c = indigo if j < 8 else red
            d.rectangle((x + 8, y + 7, x + 247, y + 425), None, c, 6)
            vertical(d, x + 147, y + 60, title, 59, -3, weight=8)
            vertical(d, x + 47, y + 51, "季節のご案内", 23, 3, c)
            text(d, x + 130, y + 340, "税込", 22, c)
            text(d, x + 130, y + 382, "¥" + f"{prices[j]:,}", 45, dark, 6)
        return pic
    if key.startswith(("Ingredients", "Expiry")):
        i = int(key[-1])
        title = ["もも串 盛り合わせ", "つくね串", "鶏の唐揚げ", "ねぎま串"][i]
        price = [600, 520, 450, 580][i]
        tax = round(price * 1.08)
    if key.startswith("Ingredients"):
        pic, d = ink((448, 768), white)
        text(d, 224, 51, title, 35, dark, 8)
        for i, (a, b) in enumerate(
            [
                ("名称", "そうざい"),
                ("内容量", "1パック"),
                ("原材料", "鶏肉、ねぎ、醤油、砂糖"),
                ("", "しょうが、みりん、でん粉"),
                ("保存", "涼しい所に保管してください"),
                ("本体価格", f"￥ {price}"),
                ("税込", f"￥ {tax}"),
            ]
        ):
            y = 86 + 64 * i
            d.rectangle((18, y, 428, y + 64), None, dark, 2)
            d.line((116, y, 116, y + 64), dark, 2)
            text(d, 69, y + 30, a, 21, dark)
            text(d, 128, y + 30, b, 24 if i != 4 else 21, dark, 4, "lm")
        rng = Random(658)
        for x in range(41, 401, 6):
            d.rectangle((x, 563, x + rng.randrange(1, 5), 677), dark)
        text(d, 224, 714, "お買い上げ当日にお召し上がりください", 19, dark, 5)
        return pic
    if key.startswith("Expiry"):
        pic, d = ink((360, 224), white)
        text(d, 180, 39, title, 26, red)
        text(d, 180, 113, f"{tax} 円", 68, dark, 8)
        text(d, 180, 188, f"本体価格 {price} 円", 24, dark)
        return pic
    if key == "Daily":
        pic, d = ink((228, 288), gold)
        d.rounded_rectangle((8, 7, 220, 280), 21, apricot, paper, 7)
        text(d, 112, 62, "店仕込み", 41, white, 8)
        text(d, 112, 148, "本日", 75, white, 8)
        text(d, 112, 234, "おすすめ", 42, paper)
        return pic
    if key.startswith("Wrapper") or key == "BoxSeal":
        j = int(key[-1]) if key[-1].isdigit() else 3
        pic, d = ink((196, 512), [paper, red, indigo, paper][j])
        if j == 3:
            text(d, 98, 143, "米八", 67, red, 6)
            text(d, 98, 263, "お弁当", 45, dark)
            text(d, 98, 367, "御献立", 41, dark, 4)
        else:
            for s in [8, 180]:
                d.line((s, 8, s, 503), gold, 5)
            vertical(
                d,
                103,
                67,
                ["栗おこわ", "季節御膳", "春の折詰"][j],
                58,
                18,
                red if j == 0 else white,
            )
            text(d, 98, 452, "米 八", 37, gold)
        return pic
    if key in ("Entry", "Exit"):
        pic, d = ink((548, 306), paper)
        text(d, 274, 123, "入 口" if key == "Entry" else "出 口", 144, red)
        text(d, 274, 245, "ENTRANCE" if key == "Entry" else "EXIT", 35, dark)
        return pic


def emblems(key):
    if key == "GrillName":
        pic, d = ink((2320, 632), "#dfc89c")
        text(d, 1431, 294, "鶏 三 和", 287, dark, 8)
        text(d, 1416, 93, "炭 火 焼 き  と  惣 菜", 67, dark, 4)
        text(d, 1422, 539, "店仕込み　・　持ち帰り", 74, dark)
        for j in range(3):
            for i in range(3):
                x, y = 239 + i * 134 + (j % 2) * 62, 171 + j * 112
                d.regular_polygon((x, y, 71), 6, 30, None, dark, 11)
            d.line((165, 508 - j * 42, 614, 129 - j * 43), dark, 14)
        return speckle(pic, 2, 3.1)
    if key == "RiceName":
        pic, d = ink((1416, 328), white)
        text(d, 709, 143, "米　八", 238, dark, 8)
        return pic
    if key == "Noren":
        pic, d = ink((1232, 1536), paper)
        d.ellipse((-113, 527, 1345, 1919), fill=red)
        d.polygon(
            [
                (0, 1071),
                (411, 1211),
                (1011, 1028),
                (1232, 1073),
                (1232, 1536),
                (0, 1536),
            ],
            indigo,
        )
        d.ellipse((873, 236, 937, 300), fill=red)
        vertical(d, 957, 311, "おこわ", 64, 13)
        return speckle(pic, 4)
    if key in ["BambooFrieze", "GoldLeaf"]:
        is_long = key == "BambooFrieze"
        w, h = (2336, 384) if is_long else (1408, 576)
        pic, d = ink((w, h), "#ce9a55" if not is_long else "#e9c78f")
        rng = Random(1789)
        for j in range(7):
            x0 = rng.uniform(-w * 0.2, w)
            y0 = 0.04 * h if j % 2 else 1.19 * h
            a = (rng.uniform(0.15, 0.81) + 0.5 * (j % 3)) * pi
            c = [dark, "#ac703b", "#e9c178"][j % 3]
            for k in range(19):
                u, v = (
                    x0 + k * h * 0.061,
                    y0 + h * (0.037 * cos(k * 0.16) - 0.047 * k) * sin(a),
                )
                d.line((u, v, u + h * 0.064, v - h * 0.049 * sin(a)), c, 4)
                if k % 2:
                    for t in [-1, 1]:
                        phi = t * 0.66 - 0.41 * sin(a)
                        d.polygon(
                            [
                                (u, v),
                                (
                                    u + 0.07 * h * cos(phi) - 0.016 * h * sin(phi),
                                    v + 0.07 * h * sin(phi) + 0.016 * h * cos(phi),
                                ),
                                (u + 0.16 * h * cos(phi), v + 0.16 * h * sin(phi)),
                                (
                                    u + 0.05 * h * cos(phi) + 0.026 * h * sin(phi),
                                    v + 0.05 * h * sin(phi) - 0.026 * h * cos(phi),
                                ),
                            ],
                            fill=c,
                        )
        return speckle(pic, 3)
    raise KeyError(key)


def dinner(pic, chicken=False):
    # 広告の皿も手描き。焦げ目と粒の上に、同じ向きからの照りを入れる。
    rng = Random(1615 + int(chicken))
    plate = Image.new("RGBA", (836, 706))
    d = ImageDraw.Draw(plate)
    for r, c in [
        (0, "#47332d"),
        (9, "#a36737"),
        (16, "#ce8c4d"),
        (24, "#655135"),
        (32, "#454338"),
    ]:
        d.ellipse((r + 5, r + 15, 831 - r, 699 - r), fill=c)
    for j in range(25):
        angle = j * pi * 2 / 25
        a = 406 + 326 * cos(angle)
        b = 363 + 264 * sin(angle)
        for k in range(5):
            d.polygon(
                [
                    (a, b),
                    (a + 59 * cos(angle - 0.5), b + 47 * sin(angle - 0.5)),
                    (a + 74 * cos(angle + 0.071 * k), b + 63 * sin(angle + 0.071 * k)),
                    (a + 52 * cos(angle + 0.4), b + 58 * sin(angle + 0.4)),
                ],
                fill=["#729248", "#596331", "#667c39", "#8a9f54"][k % 4],
            )
    if chicken:
        for x in range(5):
            a, b = 136 + x * 125, 226 - 33 * x
            d.line((a, b, a + 184, b + 497), "#ddb781", 15)
            for y in range(4):
                cx, cy = a + 39 * y, b + 96 * y
                radius = rng.uniform(52, 72)
                n = 23
                shape = []
                for k in range(n):
                    v = k * 2 * pi / n
                    r = radius * rng.uniform(0.863, 1.198)
                    shape.append([cx + r * cos(v), cy + 0.78 * r * sin(v)])
                for scale, col in [
                    (1.04, "#51362f"),
                    (0.973, "#803c27"),
                    (0.9, "#b55528"),
                    (0.78, "#b66f35"),
                ]:
                    d.polygon(
                        [
                            (
                                cx + scale * (u - cx),
                                (cy + scale * (v - cy)) - 13 * (1 - scale),
                            )
                            for u, v in shape
                        ],
                        fill=col,
                    )
                for j in range(133):
                    u = rng.uniform(-0.82, 0.82)
                    v = rng.uniform(-0.73, 0.73)
                    if u * u + v * v > 0.74:
                        continue
                    p = cx + u * radius
                    q = cy + v * radius
                    delta = rng.uniform(3, 16)
                    c = rng.choice(
                        [
                            "#7a3724",
                            "#9c4f2a",
                            "#bb602b",
                            "#cf843b",
                            "#d79857",
                            "#5c392e",
                        ]
                        if v > 0.05
                        else ["#ab5e30", "#c47733", "#e0883a", "#e4ad63", "#eccf8d"]
                    )
                    d.ellipse(
                        (p - delta, q - delta * 0.34, p + delta, q + delta * 0.41),
                        fill=c,
                    )
                for j in range(5):
                    u, v = cx - 38 + rng.uniform(-8, 28), cy - 31 + rng.uniform(-7, 17)
                    d.ellipse((u, v, u + 11, v + 5), fill="#eedcc3")
    else:
        for i in range(1950):
            a, r = rng.random() * pi * 2, rng.random() ** 0.5
            x, y = 418 + 347 * r * cos(a), 352 + 267 * r * sin(a)
            c = rng.choice(
                ["#cf985b", "#debb81", "#e5c58e", "#dfb480", "#b48559", "#893935"]
            )
            d.ellipse((x - 13, y - 9, x + 13, y + 7), fill="#905330")
            d.ellipse((x - 13, y - 10, x + 12, y + 4), fill=c)
            d.line((x - 9, y - 5, x + 4, y - 6), fill="#ecd5ae", width=3)
        for j in range(11):
            x, y = 405 + 246 * cos(j * 2.17), 361 + 143 * sin(j * 2.17)
            for r in range(44, 5, -2):
                t = 44 - r
                d.ellipse(
                    (x - r, y - r * 0.771, x + r, y + r * 0.74),
                    fill=(190 + t, 111 + t * 2, 49 + t),
                )
        for j in range(87):
            x, y = rng.gauss(422, 68), rng.gauss(346, 40)
            d.line(
                (x, y, x + rng.gauss(11, 14), y + rng.gauss(-9, 9)),
                fill=rng.choice(["#436033", "#729846", "#629347"]),
                width=8,
            )
    pic.paste(plate, (30, 328), plate)


def poster(key):
    base, tag, name, number = {
        "MenuGrill": ("#403639", "香ばしく、炭火で", "串 焼 き", "一本　198 円から"),
        "TableGrill": (paper, "あたたかい食卓", "鶏の唐揚げ", "一折　562 円"),
        "MenuRice": (paper, "今月の御献立", "栗のおこわ", "一折　540 円"),
        "Summer": ("#65b7ba", "米 八   季節便り", "旬のおこわ", "お持ち帰り"),
        "Season": (paper, "春の限定", "さくら御膳", "一折　918 円"),
        "Meal": ("#dbd4bc", "お昼のお弁当", "炊き込み重", "一折　864 円"),
    }[key]
    pic, d = ink((896, 1336), base)
    main = paper if key in ["MenuGrill", "Summer"] else dark
    accent = gold if key == "MenuGrill" else red
    for off in [14, 27]:
        d.rectangle((off, off, 896 - off, 1336 - off), None, accent, 4)
    text(d, 448, 104, tag, 51, main, 5)
    text(d, 448, 224, name, 123, main, 8)
    d.line((108, 319, 788, 319), accent, 4)
    dinner(pic, key in ["MenuGrill", "Meal", "TableGrill"])
    d.rounded_rectangle((104, 1051, 792, 1183), 11, accent)
    text(d, 448, 1118, number, 65, paper, 8)
    text(d, 448, 1253, "できたての味を、そのままに。", 38, main, 5)
    return speckle(pic, 4)


def screens(key):
    if key == "DoorId":
        pic, d = ink((1280, 320), "#bdc3bb")
        for i in range(40):
            text(d, 80 + (i % 8) * 160, 32 + i // 8 * 64, str(101 + i), 52, dark, 8)
        return pic
    if key == "LockerPanel":
        pic, d = ink((740, 1960), paper)
        text(d, 370, 93, "お荷物のお預け", 67, teal)
        for j in range(6):
            text(
                d,
                370,
                295 + 280 * j,
                [
                    "日本語   ENGLISH   中文",
                    "利用する扉を選ぶ",
                    "お支払い方法を選ぶ",
                    "ICカード",
                    "現金払い",
                    "レシートをお取りください",
                ][j],
                34,
                dark,
            )
        return pic
    if key in ("Select", "Register", "Information"):
        board = key == "Information"
        pic, d = ink(
            (2560, 1440) if board else (640, 544), "#6495cd" if board else "#7fbfc6"
        )
        if board:
            d.rounded_rectangle((332, 334, 2228, 682), 66, "#8eb8dc")
            text(d, 1029, 503, "お荷物のお預け", 122, indigo)
            d.rounded_rectangle((1680, 431, 2063, 584), 73, apricot)
            text(d, 1873, 507, "受付中", 74, paper)
            text(d, 1280, 808, "重い荷物を預けて、身軽におでかけ。", 54, indigo, 5)
            for j, x in enumerate([425, 998, 1571]):
                d.rounded_rectangle(
                    (x, 973, x + 536, 1197), 21, ["#8272a4", teal, "#5882b5"][j]
                )
                text(d, x + 267, 1051, ["小型", "中型", "大型"][j], 54, paper)
                text(
                    d,
                    x + 267,
                    1136,
                    ["S　400 円", "M　500 円", "L　700 円"][j],
                    45,
                    paper,
                )
            text(d, 1280, 1307, "北通路　｜　荷物預かりサービス", 46, indigo)
        else:
            d.rectangle((7, 9, 633, 84), indigo)
            text(
                d,
                321,
                46,
                "お買い上げ" if key == "Register" else "ロッカーのご利用",
                34,
                paper,
            )
            for i in range(3):
                for j in range(4):
                    x, y = 50 + 178 * i, 122 + 85 * j
                    d.rounded_rectangle(
                        (x, y, x + 167, y + 69),
                        7,
                        [teal, "#d18790", "#7797bd", paper][(j + i) % 4],
                    )
                    text(d, x + 84, y + 35, str(i * 4 + j + 1).zfill(2), 29, dark)
            text(d, 320, 501, "レシートをお受け取りください", 26, indigo)
        return pic
    if key in ["Rules", "Luggage", "Sticker", "Spectrum", "Keep"]:
        w, h = {
            "Luggage": (656, 301),
            "Sticker": (640, 480),
            "Spectrum": (632, 528),
            "Rules": (568, 920),
            "Keep": (1280, 1648),
        }[key]
        pic, d = ink((w, h), gold if key == "Luggage" else paper)
        if key == "Spectrum":
            for i in range(5):
                d.rectangle(
                    (78 + i * 78, 285 - i * 52, 213 + i * 78, 396 - i * 52),
                    ["#d4bc42", apricot, red, "#764a84", teal][i],
                )
            text(d, 316, 451, "荷物お預かり", 47, indigo)
        elif key == "Keep":
            d.rectangle((7, 7, w - 8, h - 8), None, dark, 21)
            text(d, w / 2, 269, "右側通行", 239, dark, 8)
            text(d, w / 2, 486, "KEEP RIGHT", 113, red)
            for j in range(7):
                x, y = 181 + 149 * j, 1403 - 103 * j
                d.polygon(
                    [
                        (x - 127, y - 58),
                        (x + 37, y - 152),
                        (x + 125, y + 2),
                        (x - 36, y + 91),
                    ],
                    [dark, apricot][j % 2],
                )
            d.polygon([(783, 682), (1143, 659), (1159, 1003), (1067, 854)], dark)
        else:
            text(
                d,
                w / 2,
                72,
                {
                    "Sticker": "ご利用上の注意",
                    "Rules": "お荷物の預け方",
                    "Luggage": "お預けできます",
                }[key],
                58,
                indigo,
                8,
            )
            for i, row in enumerate(
                [
                    "扉を閉めてからお支払いください",
                    "ご利用時間は当日の終電まで",
                    "取り出しには控えが必要です",
                    "貴重品はお手元に",
                    "扉番号をお確かめください",
                    "ご利用ありがとうございます",
                ]
            ):
                y = 151 + i * 133
                if y > h - 24:
                    break
                d.rectangle((25, y - 14, 58, y + 22), red)
                text(d, 78, y, row, 28, dark, 5, "lm")
                for r in range(2):
                    d.rectangle(
                        (83, y + 38 + r * 19, w - 45 - r * 31, y + 45 + r * 19),
                        teal if i % 2 else dark,
                    )
        return pic
    if key == "Striped":
        pic, d = ink((384, 321), gold)
        for i in range(-4, 7):
            d.polygon(
                [
                    (76 * i, 0),
                    (76 * i + 43, 0),
                    (76 * i - 150, 321),
                    (76 * i - 198, 321),
                ],
                dark,
            )
        return pic
    if key == "Events":
        pic, d = ink((1488, 734), paper)
        for j in range(3):
            c = [red, teal, indigo][j]
            p = 496 * j
            d.rectangle((p, 0, p + 492, 117), c)
            text(d, p + 248, 63, ["週末特集", "街あるき", "演奏会"][j], 58, paper)
            for i in range(3):
                for k in range(2):
                    a, b = p + 26 + 226 * k, 155 + i * 157
                    d.rectangle(
                        (a, b, a + 208, b + 112),
                        ["#cc9851", c, "#637c87", "#cf675e"][(i + k + j) % 4],
                    )
                    d.ellipse((a + 71, b + 12, a + 151, b + 94), fill=paper)
                    d.rectangle((a, b + 118, a + 177, b + 130), dark)
            text(d, p + 246, 667, "4 月号　ご自由に", 36, dark)
        return pic
    if key in ["Straight", "Corner"]:
        pic, d = ink((1080, 1080), red)
        if key == "Straight":
            points = [
                (393, 949),
                (393, 501),
                (151, 501),
                (540, 119),
                (929, 501),
                (683, 501),
                (683, 949),
            ]
        else:
            points = [
                (752, 932),
                (752, 639),
                (435, 639),
                (435, 882),
                (67, 511),
                (435, 135),
                (435, 363),
                (986, 363),
                (986, 932),
            ]
        d.polygon(points, fill="#dfb641", outline=dark, width=49)
        return pic
    raise ValueError(key)


def hoarding(key):
    idx = ["Study", "Spring", "Travel"].index(key)
    c, col = ["#4b973f", "#d7437e", "#ce3542"][idx], ["#d6d64d", paper, paper][idx]
    pic, d = ink((3872, 1224), c)
    d.rectangle((22, 20, 3850, 1205), None, paper, 15)
    d.rectangle((48, 919, 3823, 1179), paper)
    text(
        d,
        146,
        259,
        ["春の発見教室", "水辺の音楽祭", "週末のおでかけ"][idx],
        255,
        col,
        8,
        "lm",
    )
    text(
        d,
        153,
        634,
        ["親子で楽しむ自然観察", "芝生の上で聴く  春の調べ", "海辺を走る 特別バス"][
            idx
        ],
        163,
        white,
        8,
        "lm",
    )
    d.rounded_rectangle((117, 965, 745, 1138), 35, c)
    text(d, 430, 1054, ["参加受付中", "入場無料", "自由乗降"][idx], 96, paper, 8)
    text(
        d,
        865,
        1054,
        [
            "四季の森  ｜  4月の土日・全 8 回",
            "4.19　日曜  午後 2 時開演    湖畔の広場",
            "駅前から  9 時 〜 17 時   30 分間隔で運行",
        ][idx],
        93,
        indigo,
        6,
        "lm",
    )
    x = 3014
    if idx == 2:
        d.rounded_rectangle((2579, 224, 3709, 737), 88, paper)
        d.rectangle((2580, 542, 3708, 658), teal)
        for i in range(5):
            u = 2614 + 213 * i
            d.rounded_rectangle((u, 278, u + 188, 491), 26, indigo)
            d.line((u + 87, 278, u + 65, 491), teal, 14)
        for u in (2791, 3502):
            d.ellipse((u - 104, 631, u + 104, 839), dark)
            d.ellipse((u - 57, 678, u + 57, 792), white)
        text(d, 3167, 601, "浜辺へ", 72, paper, 8)
    elif idx == 1:
        for j in range(5):
            d.line((2477, 331 + j * 83, 3743, 108 + j * 83), white, 9)
        for j in range(4):
            x, y = 2547 + j * 314, 611 - int(155 * sin(j * 2.27))
            d.ellipse((x, y - 77, x + 158, y + 44), gold)
            d.line((x + 139, y - 21, x + 139, y - 333), gold, 24)
    else:
        for j in range(5):
            a = j * 2.399
            x, y = 3042 + 217 * cos(a), 448 + 213 * sin(a)
            d.ellipse((x - 157, y - 153, x + 157, y + 153), white)
        d.ellipse((2867, 289, 3217, 638), gold)
    # 下段に開催日と会場を分けて、歩きながらでも見出しが読める字数にする。
    d.rounded_rectangle((119, 763, 2302, 892), 13, col)
    text(
        d,
        1207,
        825,
        [
            "観察ノート付き　　申込は公園の案内所へ",
            "午後は室内楽　　雨天時は市民ホールへ",
            "みなと公園　・　水族館　・　灯台前",
        ][idx],
        78,
        indigo,
        6,
    )
    return speckle(pic, 1.5)


art = {}
for fn, keys in [
    (
        labels,
        "Ingredients0 Ingredients1 Ingredients2 Ingredients3 Expiry0 Expiry1 Expiry2 Expiry3 Tickets Daily Wrapper0 Wrapper1 Wrapper2 BoxSeal Entry Exit",
    ),
    (emblems, "RiceName GrillName BambooFrieze Noren GoldLeaf"),
    (poster, "MenuRice MenuGrill TableGrill Meal Summer Season"),
    (
        screens,
        "Information LockerPanel Select Register DoorId Luggage Sticker Events Rules Spectrum Corner Straight Striped Keep",
    ),
    (hoarding, "Study Spring Travel"),
]:
    for key in keys.split():
        attrs = {"range": (55, 215)}
        if key in ["Information", "Select", "Register", "Summer", "RiceName"]:
            attrs["emission"] = [0.35, 0.39, 0.44]
        if fn is poster:
            attrs["range"] = (68, 201)
        if fn is hoarding:
            attrs["emission"] = [0.33, 0.29, 0.29]
        art[key] = (lambda key=key, fn=fn: fn(key), attrs)
build("market", palette, art, {"crust": crust, "woven": woven})
