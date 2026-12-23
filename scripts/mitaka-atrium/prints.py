"""架空の催し、フロア案内、乗り口の注意書きを図形と活字だけで描く。"""

from math import cos, sin, tau
from random import Random
from unicodedata import normalize

from PIL import Image, ImageDraw, ImageFont


def posters():
    ivory, ink, pink, gold = "#f5e7cf", "#442d3b", "#f8afa2", "#e8ae55"
    red, blue, leaf = "#cd3749", "#28788a", "#699771"
    rng = Random(147)

    def text(x, y, s, size, color, font=6, anchor="mm", stroke=0):
        file = (
            normalize("NFD", f"ヒラギノ角ゴシック W{font}.ttc")
            if isinstance(font, int)
            else font + ".ttf"
        )
        f = ImageFont.truetype(str(file), size)
        d.text((x, y), s, color, f, anchor=anchor, stroke_width=stroke, stroke_fill=ink)

    def oval(x, y, a, b, color, border=0):
        d.ellipse(
            (x - a, y - b, x + a, y + b),
            color,
            outline=ink if border else None,
            width=border,
        )

    def flower(x, y, r, color):
        a = rng.random() * tau
        for i in range(5):
            t = a + tau * i / 5
            oval(
                x + 0.58 * r * cos(t),
                y + 0.58 * r * sin(t),
                0.46 * r,
                0.46 * r,
                color,
                int(r / 26),
            )
        oval(x, y, 0.31 * r, 0.31 * r, gold, int(r / 28))
        for i in range(7):
            oval(
                x + 0.2 * r * cos(i * tau / 7),
                y + 0.2 * r * sin(i * tau / 7),
                0.037 * r,
                0.037 * r,
                ink,
            )

    def note(x, y, scale, color):
        d.line(
            (x, y, x, y - 170 * scale, x + 82 * scale, y - 123 * scale),
            color,
            int(20 * scale),
            joint="curve",
        )
        oval(x - 24 * scale, y, 37 * scale, 28 * scale, color)

    def bird(x, y, r, color, side):
        def polygon(coords, tint):
            pts = [(x + side * r * a, y + r * b) for a, b in coords]
            d.polygon(pts, tint)
            d.line([*pts, pts[0]], ink, int(0.024 * r), joint="curve")

        polygon(
            [(-0.6, 0.22), (-1.57, 0.02), (-1.32, 0.33), (-1.6, 0.52), (-0.55, 0.54)],
            color,
        )
        oval(x, y, r, r * 0.83, color, int(r * 0.024))
        oval(x + 0.14 * side * r, y + 0.28 * r, 0.74 * r, 0.52 * r, ivory)
        oval(
            x + 0.38 * side * r, y - 0.54 * r, 0.60 * r, 0.55 * r, color, int(0.023 * r)
        )
        oval(x + 0.55 * side * r, y - 0.59 * r, 0.085 * r, 0.085 * r, ink)
        oval(x + 0.57 * side * r, y - 0.62 * r, 0.025 * r, 0.025 * r, ivory)
        oval(x + 0.4 * side * r, y - 0.37 * r, 0.134 * r, 0.08 * r, pink)
        polygon(
            [(0.92, -0.58), (1.29, -0.66), (0.97, -0.42), (1.21, -0.28), (0.91, -0.32)],
            gold,
        )
        oval(
            x - 0.40 * side * r,
            y + 0.018 * r,
            0.6 * r,
            0.34 * r,
            "#39716b",
            int(0.02 * r),
        )
        for k in range(3):
            oval(
                x - (0.65 - 0.18 * k) * side * r,
                y + (0.12 - 0.048 * k) * r,
                r * 0.042,
                r * 0.091,
                gold,
            )
        for dx in (-0.14, 0.18):
            cx = x + dx * r
            d.line(
                (cx, y + 0.78 * r, cx, y + 0.97 * r, cx + 0.16 * r, y + 0.97 * r),
                ink,
                int(0.032 * r),
            )

    art = Image.new("RGB", (3072, 4608), red)
    d = ImageDraw.Draw(art)
    for i in range(230):
        x, y = rng.randrange(3072), rng.randrange(4608)
        if 300 < x < 2750 and y < 1410:
            continue
        k = rng.randint(7, 26)
        oval(x, y, k, k, rng.choice((gold, ivory, pink)))
    for x in (0, 3072):
        flower(x, 70, 314, pink)
        flower(x, 4580, 475, gold)
    text(1536, 246, "M I T A K A", 136, gold, "Georgia Bold")
    text(1536, 740, "春の音楽市", 462, ivory, 8, stroke=13)
    text(1536, 1194, "SPRING  MELODIES", 199, ivory, "Georgia Bold")
    for j in range(5):
        pts = [(x, 1720 + j * 57 + 145 * sin(0.00335 * x)) for x in range(0, 3074, 4)]
        d.line(pts, pink, 9)
    for i, x in enumerate((186, 457, 895, 1109, 1347, 1802, 2330, 2602, 2896)):
        note(x, 1813 + 166 * sin(0.00335 * x) + i % 3 * 38, 1.42, (gold, ivory)[i % 2])
    for k in range(16):
        a = k * tau / 16
        oval(1536 + 1120 * cos(a), 3137 + 950 * sin(a), 232, 220, "#ec9168")
    oval(1536, 3137, 1171, 1020, ivory, 19)
    d.line((80, 4009, 1202, 3675, 2880, 3663), ink, 60, joint="curve")
    for x, y, c in [(900, 3523, -1), (2020, 3486, 1), (1186, 3475, 1)]:
        d.line((x, 3773, x + 360 * c, y - 349), ink, 34)
    bird(1854, 3061, 619, blue, -1)
    bird(824, 3430, 339, gold, 1)
    for x, y, r in [
        (84, 2732, 384),
        (265, 3313, 278),
        (550, 2447, 250),
        (2840, 3370, 300),
        (3040, 2696, 452),
        (2547, 3860, 270),
        (1537, 3877, 187),
        (335, 3994, 313),
    ]:
        for s in (-1, 1):
            d.polygon(
                [
                    (x, y),
                    (x + 0.94 * r * s, y - r),
                    (x + 1.69 * r * s, y - r),
                    (x + 1.13 * r * s, y - 0.24 * r),
                ],
                leaf,
            )
        flower(x, y, r, rng.choice((pink, ivory, gold)))
    note(1184, 2520, 1.15, red)
    note(954, 2857, 0.9, blue)
    d.rounded_rectangle((484, 4132, 2588, 4447), 146, ink)
    text(1536, 4284, "4.12 – 4.19　花と小鳥の演奏会", 126, ivory)
    yield "banner", art

    card = Image.new("RGB", (1024, 1792), "#803545")
    d = ImageDraw.Draw(card)
    card.paste(art.resize((938, 1407), Image.Resampling.LANCZOS), (43, 41))
    text(512, 1546, "三鷹　春のお便り", 75, ivory)
    text(512, 1680, "4階　イベントスペース", 46, pink, 4)
    yield "schedule", card

    card = Image.new("RGB", (1024, 1536), "#e5e2d9")
    d = ImageDraw.Draw(card)
    d.rectangle((0, 0, 1024, 342), blue)
    text(109, 161, "4F", 193, ivory, "Georgia Bold", "lm")
    text(651, 126, "フロア案内", 49, ivory)
    text(651, 219, "FLOOR GUIDE", 32, ivory, "Georgia Bold")
    for i, (name, tint) in enumerate(
        [
            ("生活雑貨", red),
            ("本と文具", blue),
            ("喫茶室", leaf),
            ("季節の催し", "#a24956"),
        ]
    ):
        y = 431 + i * 123
        d.rounded_rectangle((78, y - 44, 189, y + 44), 13, tint)
        text(133, y, str(i + 1), 49, ivory)
        text(237, y, name, 55, ink, 6, "lm")
        text(933, y, "10:00  —  21:00", 35, ink, 4, "rm")
    d.rectangle((75, 950, 949, 1375), "#c7c8bf")
    for i, (x, y, w, h) in enumerate(
        (
            (94, 970, 320, 176),
            (443, 970, 233, 176),
            (710, 970, 213, 379),
            (94, 1179, 398, 171),
        )
    ):
        d.rectangle((x, y, x + w, y + h), [red, blue, leaf, "#b4625c"][i])
        text(x + w // 2, y + h // 2, str(i + 1), 45, ivory)
    text(515, 1454, "↑　エスカレーターで上の階へ", 41, ink)
    yield "directory", card

    card = Image.new("RGB", (1024, 1536), "#a1323a")
    d = ImageDraw.Draw(card)
    d.rectangle((41, 41, 983, 1495), ivory)
    d.rectangle((41, 41, 983, 314), red)
    text(512, 130, "おいしい春の市", 90, ivory, 8)
    text(512, 242, "S P R I N G    T A B L E", 38, ivory, "Georgia Bold")
    text(512, 396, "三 鷹 の お や つ め ぐ り", 51, ink)
    for i, name in enumerate(
        [
            "桜もち",
            "苺大福",
            "みたらし",
            "あんぱん",
            "抹茶ロール",
            "豆富焼",
            "プディング",
            "チョコパイ",
            "カヌレ",
        ]
    ):
        x = 216 + i % 3 * 298
        y = 609 + i // 3 * 272
        d.rounded_rectangle(
            (x - 127, y - 114, x + 127, y + 83),
            12,
            ["#dccaaa", "#e1bb8c", "#dca381"][i % 3],
        )
        oval(x, y - 18, 108, 76, ivory)
        for j in range(3):
            yy = y - (101 if j == 1 else 37)
            oval(
                x + (j - 1) * 51,
                yy + 25,
                43,
                34,
                [
                    pink,
                    "#da6142",
                    "#b97537",
                    gold,
                    leaf,
                    "#bc764c",
                    "#ecb763",
                    ink,
                    "#82513e",
                ][i],
            )
            oval(x + (j - 1) * 51 - 7, yy + 15, 17, 8, ivory)
        text(x, y + 119, name, 33, ink)
    d.rectangle((74, 1330, 950, 1463), red)
    text(512, 1390, "4 階　ひだまり広場　10:00〜", 46, ivory)
    yield "market", card

    card = Image.new("RGB", (1024, 512), "#e2e2de")
    d = ImageDraw.Draw(card)
    for i in range(3):
        x = 180 + i * 334
        oval(x, 188, 143, 143, blue if i == 0 else ivory, 5)
        k = ivory if i == 0 else ink
        oval(x, 111, 23, 23, k)
        d.line((x, 160, x, 220, x - 30, 281), k, 26)
        d.line((x, 222, x + 37, 280), k, 21)
        d.line((x - 57, 148, x, 178, x + 64, 169), k, 18)
        if i != 0:
            d.ellipse((x - 145, 43, x + 145, 333), None, red, 20)
            d.line((x - 100, 88, x + 100, 288), red, 17)
        text(x, 406, ["手すりを持つ", "歩かない", "乗り出さない"][i], 44, ink)
    yield "safety", card
    card = Image.new("RGB", (512, 256), "#383840")
    d = ImageDraw.Draw(card)
    for i in range(2):
        u = 128 + i * 256
        oval(u, 128, 108, 108, ("#53bc8e", red)[i])
        if i == 0:
            d.polygon(
                [
                    (u - 64, 125),
                    (u, 55),
                    (u + 64, 125),
                    (u + 22, 125),
                    (u + 22, 202),
                    (u - 22, 202),
                    (u - 22, 125),
                ],
                ivory,
            )
        else:
            d.rectangle((u - 64, 109, u + 64, 147), ivory)
    yield "direction", card

    card = Image.new("RGB", (768, 472), "#433d42")
    d = ImageDraw.Draw(card)
    d.rounded_rectangle((13, 13, 754, 458), 17, None, "#bdb5aa", 7)
    text(384, 108, "エスカレーター", 65, ivory, 6)
    d.line((56, 182, 712, 182), gold, 5)
    text(384, 260, "手すりにつかまり", 52, ivory)
    text(384, 358, "足元にご注意ください", 52, ivory)
    yield "notice", card

    # 既存の案内と同じ番線・行先を、取り付ける板の縦横比で組み直す。
    orange, white, navy = "#d95633", "#f1f1e8", "#303744"

    def arrow(x, y, up, color):
        delta = 1 if up else -1
        shape = [
            (-66, 232),
            (-66, -11),
            (-232, 142),
            (-232, -7),
            (0, -244),
            (232, -7),
            (232, 142),
            (66, -11),
            (66, 232),
        ]
        d.polygon([(x + a, y + delta * b) for a, b in shape], color)

    card = Image.new("RGB", (5120, 784), orange)
    d = ImageDraw.Draw(card)
    d.rectangle((2204, 0, 2916, 784), white)
    arrow(2560, 392, False, navy)
    for sign, number in [(-1, "4"), (1, "3")]:
        x = 2560 + sign * 2312
        text(x, 405, number, 698, white, 4)
        code = 2560 + sign * 1810
        d.rectangle((code - 141, 115, code + 141, 384), white)
        d.rectangle((code - 126, 130, code + 126, 369), None, orange, 15)
        text(code, 248, "JC", 122, navy, 6)
        text(2560 + sign * 1024, 180, "中央線（快速）", 155, white, 6)
        text(2560 + sign * 1024, 357, "Chūō Line (Rapid)", 94, white, 4)
        text(2560 + sign * 1210, 548, "立川・八王子・高尾方面", 122, white, 6)
        text(2560 + sign * 1210, 701, "for Tachikawa, Hachiōji & Takao", 78, white, 4)
    yield "platform", card
    card = Image.new("RGB", (5376, 672), "#3265a2")
    d = ImageDraw.Draw(card)
    d.rectangle((2688, 0, 5376, 672), "#b72e41")
    for i in (0, 1):
        x = 2688 * i
        arrow(x + 397, 336, i == 0, "#e7bc48")
        text(x + 1520, 194, "おり口" if i else "のぼり口", 291, white)
        text(x + 1520, 506, "Down" if i else "Up", 181, white, 4)
    yield "stairs", card
