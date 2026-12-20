"""売り場ごとの値札と、季節の催し。商品名と値段は展示用の作例。"""

from math import cos, pi, sin
from random import Random

from coatings import ink, text
from paper import black, blue, gold, label, navy, orange, red, register, teal, white

cream = "#e6ddc7"
rust = "#aa5e3a"
claret = "#913341"
jade = "#457768"
straw = "#e3bf78"
cocoa = "#604539"
pink = "#dcb4ae"
deep = "#353938"
sage = "#91a08c"

# 横一列が一つの棚に対応する。紙を切り分ける幅はケースの奥行きに合わせる。
items = [
    (
        "季節の焼き菓子",
        claret,
        [
            ("さつまいものパイ", 450),
            ("木の実のラスク", 480),
            ("林檎の焼き菓子", 428),
            ("福袋の詰め合わせ", 980),
        ],
    ),
    (
        "おすすめのワイン",
        cocoa,
        [
            ("山の果実酒", 1620),
            ("白葡萄のワイン", 2098),
            ("赤葡萄のワイン", 2180),
            ("ロゼスパークリング", 2380),
        ],
    ),
    (
        "冬の食卓",
        rust,
        [
            ("ポタージュ", 358),
            ("あずきと栗の甘煮", 548),
            ("香草のソース", 438),
            ("ショコラ詰め合わせ", 1250),
        ],
    ),
    (
        "本日のにぎり",
        claret,
        [
            ("本まぐろ盛り", 1198),
            ("冬のおすすめ", 982),
            ("炙り鮭といくら", 936),
            ("海老とまぐろ", 798),
        ],
    ),
    (
        "持ち帰り寿司",
        navy,
        [
            ("鉄火巻の盛り合わせ", 698),
            ("まぐろと細巻", 720),
            ("にぎりと太巻", 1040),
            ("彩り海鮮ちらし", 920),
        ],
    ),
    (
        "季節の洋菓子",
        teal,
        [
            ("苺のショートケーキ", 648),
            ("モンブラン", 580),
            ("苺のタルト", 620),
            ("ショコラタルト", 702),
        ],
    ),
    (
        "本日の甘味",
        cocoa,
        [
            ("焼きチーズケーキ", 398),
            ("紅玉りんごのパイ", 518),
            ("窯焼きポテト", 549),
            ("チョコクロワッサン", 650),
        ],
    ),
    (
        "おむすび",
        jade,
        [("炙りたらこ", 237), ("紀州南高梅", 218), ("焼鮭はらす", 285), ("高菜", 158)],
    ),
    (
        "おむすび",
        rust,
        [("焼たらこ", 246), ("しそ梅", 235), ("鮭ごはん", 268), ("菜めし", 221)],
    ),
]


def price_cards():
    p, d = ink((2048, 256 * len(items)), white)
    for j, (category, accent, menu) in enumerate(items):
        for i, (name, price) in enumerate(menu):
            x, y = i * 512, j * 256
            fg = claret if j in (0, 3) and i % 2 == 0 else accent
            d.rectangle(
                (x + 2, y + 2, x + 509, y + 253),
                cream if j in (0, 1, 5, 7) else white,
                accent,
                5,
            )
            d.rectangle((x + 3, y + 4, x + 508, y + 52), accent)
            text(d, x + 255, y + 30, category, 29, white)
            text(d, x + 256, y + 103, name, min(54, 449 // len(name)), black, 7)
            d.line((x + 22, y + 143, x + 486, y + 143), accent, 3)
            text(d, x + 201, y + 191, f"{price:,}", 91, fg, 8)
            text(d, x + 397, y + 201, "円（税込）", 28, black)
            for k in range(4):
                d.line(
                    (x + 27 + k * 6, y + 164, x + 27 + k * 6, y + 222), fg, 2 + k % 2
                )
    return p


def twig(d, x, y, angle, l, col, fruit):
    c, s = cos(angle), sin(angle)

    def at(u, v):
        return x + l * (u * c - v * s), y + l * (u * s + v * c)

    d.line((at(0, 0), at(1, 0)), col, round(0.024 * l))
    for i in range(8):
        u = 0.094 * i
        for side in [-1, 1]:
            d.polygon(
                [
                    at(u, 0),
                    at(u + 0.043, 0.108 * side),
                    at(u + 0.27, 0.229 * side),
                    at(u + 0.154, 0.051 * side),
                ],
                col,
            )
    for i in range(4):
        a, b = at(0.134 + 0.164 * i, 0.068 * (-1) ** i)
        r = 0.069 * l
        d.ellipse((a - r, b - r, a + r, b + r), fruit)
        d.ellipse((a - 0.5 * r, b - 0.54 * r, a - 0.03 * r, b - 0.072 * r), cream)


def winter():
    p, d = ink((1040, 1504), claret)
    rng = Random(3271)
    for _ in range(270):
        x, y = rng.randrange(1040), rng.randrange(1504)
        r = rng.randrange(2, 7)
        d.ellipse(
            (x - r, y - r, x + r, y + r), rng.choice(["#b94a50", straw, "#bb7163"])
        )
    d.rounded_rectangle((25, 29, 1015, 1475), 39, None, straw, 7)
    for side in [-1, 1]:
        for j in range(3):
            twig(
                d,
                520 + side * 431,
                61 + j * 445,
                pi / 2 + side * 0.526,
                274,
                jade if j % 2 else deep,
                red if j else straw,
            )
        twig(d, 520 + side * 412, 1450, -pi / 2 - side * 0.934, 287, jade, straw)
    text(d, 520, 157, "DINNER  TABLE", 77, straw, 5)
    text(d, 520, 311, "冬の食卓", 154, cream, 8)
    text(d, 520, 451, "ごちそうを囲んで", 71, cream)
    for j, col in enumerate((deep, white, sage, cream)):
        d.ellipse((114 + 19 * j, 568 + 17 * j, 926 - 19 * j, 1157 - 17 * j), col)
    for i in range(58):
        a = i * pi / 29
        x, y = 521 + 294 * cos(a), 863 + 181 * sin(a)
        r = rng.randrange(14, 37)
        d.ellipse((x - r, y - r, x + r, y + r), rng.choice([red, gold, jade, teal]))
    for i in range(7):
        x = 286 + 61 * i
        y = 722 + int(54 * sin(i * 0.48))
        d.rounded_rectangle((x - 43, y - 43, x + 139, y + 191), 76, cocoa)
        d.rounded_rectangle((x - 21, y - 28, x + 128, y + 177), 69, rust)
        d.arc((x + 2, y - 16, x + 89, y + 142), 95, 261, straw, 9)
        for _ in range(11):
            u, v = x + 28 + rng.randrange(66), y + rng.randrange(132)
            d.ellipse((u - 3, v - 4, u + 4, v + 3), cocoa)
    text(d, 521, 1246, "12.18  —  12.25", 88, cream, 7)
    text(d, 520, 1360, "売り場でご予約を承ります", 46, straw)
    return p


def cellar():
    p, d = ink((1536, 816), cream)
    for i, (colour, mark, title, product) in enumerate(
        [
            (claret, white, "LE VERGER", "林檎の季節"),
            (cream, cocoa, "KOSHU", "庭の白葡萄"),
            (jade, cream, "PINOT", "夜の赤葡萄"),
        ]
    ):
        x = i * 512
        d.rectangle((x, 0, x + 511, 815), colour)
        d.rectangle((x + 17, 19, x + 494, 795), None, mark, 6)
        d.rectangle((x + 33, 33, x + 478, 781), None, mark, 2)
        text(d, x + 257, 145, title, min(82, 429 // len(title)), mark)
        text(d, x + 256, 263, "V I N E Y A R D", 34, mark, 4)
        twig(
            d, x + 131, 361, 0.273, 249, teal if i == 1 else straw, red if i else cream
        )
        text(d, x + 257, 558, product, 56, mark)
        text(d, x + 256, 696, "2025    750 mL", 38, mark, 4)
    return p


def sparkling():
    p, d = ink((2064, 840), "#d9cdba")
    rng = Random(743)
    for j in range(178):
        x, y = rng.randrange(2064), rng.randrange(835)
        r = rng.randrange(9, 56)
        d.ellipse(
            (x - r, y - r, x + r, y + r),
            outline=rng.choice([white, cream, straw]),
            width=rng.randrange(1, 5),
        )
    for x in (52, 2012):
        twig(d, x, 60, 1.57 + (0.61 if x == 2012 else -0.61), 468, jade, claret)
    d.rounded_rectangle((218, 143, 1846, 685), 28, "#e5dccc")
    text(d, 1032, 304, "果実の祝杯", 213, claret, 7)
    text(d, 1032, 539, "SPARKLING   COLLECTION", 97, teal, 4)
    return p


def potato():
    p, d = ink((1040, 900), "#373934")
    d.rounded_rectangle((18, 18, 1021, 882), 24, None, straw, 5)
    text(d, 529, 112, "熟成さつまいも", 87, white)
    text(d, 521, 246, "窯焼きの甘み", 133, straw, 7)
    rng = Random(7)
    for i in range(5):
        x, y = 223 + 155 * i, 564 + 93 * sin(i * 1.73)
        d.ellipse((x - 136, y - 129, x + 130, y + 143), claret)
        d.ellipse((x - 114, y - 118, x + 127, y + 101), rust)
        d.ellipse((x - 103, y - 111, x + 112, y + 81), gold)
        for _ in range(59):
            a, r = rng.random() * 2 * pi, rng.uniform(4, 78)
            u, v = x + 1.19 * r * cos(a), y - 15 + r * sin(a)
            d.ellipse(
                (u - 8, v - 5, u + 7, v + 5), rng.choice([straw, "#d4953b", cream])
            )
    text(d, 525, 816, "ひとくちパイ  450 円", 72, cream)
    return p


def stock():
    p, d = ink((2048, 2048), cream)
    for k, (title, accent) in enumerate(
        zip(
            [
                "苺のサブレ",
                "冬りんご",
                "深い焙煎",
                "蜂蜜と紅茶",
                "はちみつ",
                "塩とバター",
                "果実のタルト",
                "木の実の森",
                "朝のミルク",
                "ゆずの香り",
                "小さな贈り物",
                "ロールケーキ",
                "玄米のおかし",
                "北海道小豆",
                "抹茶のしずく",
                "海のしお",
            ],
            [
                claret,
                red,
                deep,
                jade,
                rust,
                blue,
                orange,
                teal,
                navy,
                gold,
                claret,
                cocoa,
                sage,
                claret,
                jade,
                blue,
            ],
            strict=True,
        )
    ):
        x, y = (k % 4) * 512, (k // 4) * 512
        tone = [pink, cream, white, straw][k % 4]
        if k % 4 == 0:
            d.rectangle((x, y, x + 511, y + 511), accent)
            for u in range(25):
                a = x + 55 + 101 * (u % 5)
                b = y + 63 + 97 * (u // 5)
                d.ellipse((a - 12, b - 12, a + 12, b + 12), tone)
            d.ellipse((x + 76, y + 77, x + 436, y + 443), tone, straw, 8)
            d.ellipse((x + 94, y + 93, x + 418, y + 425), outline=accent, width=3)
            twig(d, x + 171, y + 174, 0.32, 142, jade, red)
            text(d, x + 256, y + 293, title, 302 // len(title), deep, 7)
            text(d, x + 256, y + 368, "MITAKA", 32, accent, 5)
        elif k % 4 == 1:
            d.rectangle((x, y, x + 511, y + 511), tone)
            d.rectangle((x + 22, y + 19, x + 489, y + 490), None, accent, 5)
            d.rectangle((x + 30, y + 289, x + 481, y + 411), accent)
            for j in range(3):
                a = x + 138 + 118 * j
                b = y + 186 - 47 * (j % 2)
                d.ellipse((a - 71, b - 66, a + 68, b + 72), accent, cocoa, 4)
                d.ellipse((a - 31, b - 48, a - 12, b - 27), straw)
                d.polygon(
                    [
                        (a - 4, b - 61),
                        (a - 14, b - 91),
                        (a + 12, b - 107),
                        (a + 17, b - 84),
                    ],
                    jade,
                )
            text(d, x + 256, y + 353, title, min(62, 411 // len(title)), white, 7)
            text(d, x + 256, y + 447, "FRUIT    COLLECTION", 32, deep, 4)
        elif k % 4 == 2:
            d.rectangle((x, y, x + 511, y + 511), accent)
            for i in range(10):
                d.rectangle(
                    (x + i * 51 + 2, y, x + i * 51 + 19, y + 511),
                    straw if k == 10 else rust,
                )
            d.rounded_rectangle((x + 58, y + 108, x + 453, y + 412), 23, white, deep, 6)
            for s in (-1, 1):
                twig(d, x + 256 + 137 * s, y + 179, pi / 2 + 0.71 * s, 105, accent, red)
            text(d, x + 256, y + 254, title, min(59, 350 // len(title)), deep, 6)
            text(d, x + 256, y + 359, "M I T A K A", 39, cocoa)
        else:
            d.rectangle((x, y, x + 511, y + 511), accent)
            d.rectangle((x + 19, y + 19, x + 489, y + 491), None, cream, 6)
            d.rounded_rectangle((x + 39, y + 31, x + 474, y + 278), 36, tone)
            for n in (157, 249, 342):
                d.ellipse((x + n - 76, y + 71, x + n + 76, y + 242), rust, cocoa, 5)
                for j in range(7):
                    a, b = n + 43 * cos(j * 0.919), 154 + 53 * sin(j * 0.919)
                    d.ellipse((x + a - 6, y + b - 6, x + a + 7, y + b + 7), cocoa)
            text(d, x + 256, y + 363, title, min(63, 421 // len(title)), white, 6)
            text(d, x + 256, y + 447, "MITAKA   " + str(12 + k), 32, cream, 4)
    return p


def strip():
    p, d = ink((256, 1024), cream)
    d.rectangle((0, 0, 255, 208), gold)
    text(d, 128, 93, "本日", 76, claret, 7)
    text(d, 128, 284, "焼菓子", 49, cocoa)
    for j in range(9):
        d.line((24, 372 + j * 29, 229 - 19 * (j % 3), 372 + j * 29), deep, 9)
    text(d, 128, 712, "450", 78, claret, 8)
    for i in range(28):
        d.line(
            (34 + i * 7, 801, 34 + i * 7, 962 - 10 * (i % 3)), black, 2 + (i * 17) % 5
        )
    return p


prints = {
    "ShelfCards": register(price_cards, 0.102),
    "Holiday": register(winter, 0.146),
    "Cellar": register(cellar),
    "Gifts": register(stock),
    "PaperSeal": register(strip, 0.067),
    "Collection": register(sparkling, 0.145),
    "BakedTuber": register(potato, 0.094),
    "MarketFront": register(
        label(
            "QUEEN’S ISETAN",
            size=(4384, 820),
            color=black,
            bg=cream,
            weight=7,
            ratio=0.632,
        ),
        0.204,
    ),
    "BottleNote": register(
        label("白  2025", "辛口", size=(348, 704), bg=white, color=navy, weight=6),
        0.085,
    ),
    "EntryCard": register(
        label(
            "季節のおすすめ",
            "いつもの食卓に",
            size=(1096, 512),
            bg=teal,
            color=white,
            weight=5,
        ),
        0.171,
    ),
    "ReceiptDesk": register(
        label("４    お会計", "Check-out", size=(1196, 740), color=white, bg=navy),
        0.381,
    ),
    "Fresh": register(
        label(
            "乳製品    ・    デザート",
            "MILK     YOGURT     CHEESE",
            size=(2880, 576),
            color=navy,
            bg=white,
        ),
        0.27,
    ),
    "TeaTime": register(
        label(
            "あたたかい冬の贈りもの",
            "COFFEE  &  TEA",
            size=(2256, 688),
            color=claret,
            bg=cream,
        ),
        0.169,
    ),
    "Collect": register(
        label("お会計の後にお受け取りください", size=(1536, 284), color=navy, bg=white),
        0.04,
    ),
    "Pickup": register(
        label(
            "こちらからお並びください",
            "Please line up here",
            size=(1360, 480),
            color=white,
            bg=teal,
        ),
        0.16,
    ),
}


def nigiri_plate():
    p, d = ink((1144, 1648), navy)
    rng = Random(7335)
    d.rectangle((19, 20, 1125, 1629), None, straw, 8)
    for _ in range(113):
        x, y = rng.randrange(54, 1087), rng.randrange(55, 1598)
        r = rng.randrange(3, 16)
        d.polygon(
            [(x - r, y), (x + 3, y - r), (x + r, y + 8), (x - 3, y + r)], "#897751"
        )
    text(d, 572, 139, "本日のおすすめ", 107, white, 7)
    text(d, 572, 358, "冬の握り", 207, straw, 8)
    d.ellipse((67, 510, 1077, 1261), deep, gold, 11)
    for j in range(3):
        for i in range(3):
            x, y = 320 + 254 * i, 704 + 179 * j
            c = [red, orange, "#cc866a", claret, rust, "#d5a979", orange, red, teal][
                3 * j + i
            ]
            d.rounded_rectangle((x - 91, y - 23, x + 107, y + 76), 43, cream)
            d.rounded_rectangle((x - 112, y - 71, x + 113, y + 19), 41, c)
            for k in range(-2, 3):
                u = x + k * 32
                d.line((u + 17, y - 56, u - 21, y + 12), pink if c != teal else sage, 8)
    text(d, 572, 1383, "９貫   982 円", 134, white, 7)
    text(d, 572, 1531, "お持ち帰り用    数量限定", 51, straw)
    return p


def assortment():
    p, d = ink((1576, 996), cream)
    d.rectangle((12, 13, 1564, 977), None, claret, 11)
    d.rectangle((23, 22, 1555, 253), claret)
    text(d, 790, 133, "旬を楽しむ盛り合わせ", 120, white, 7)
    for i, name in enumerate(("まぐろ", "いくら", "太巻")):
        x = 291 + i * 499
        d.rounded_rectangle((x - 224, 293, x + 222, 718), 87, deep)
        d.rounded_rectangle((x - 212, 303, x + 211, 705), 84, None, straw, 6)
        for k in range(6):
            u = x + 114 * ((k % 3) - 1)
            v = 412 + k // 3 * 187
            if not i:
                d.rounded_rectangle((u - 49, v - 68, u + 41, v + 73), 38, white)
                d.rounded_rectangle((u - 39, v - 79, u + 49, v + 58), 32, red)
                for j in range(4):
                    d.line((u - 28, v - 33 + j * 18, u + 48, v - 46 + j * 18), pink, 5)
            else:
                d.ellipse((u - 57, v - 68, u + 57, v + 68), teal, gold, 3)
                d.ellipse((u - 44, v - 59, u + 44, v + 56), cream)
                for j in range(10):
                    a = j * 1.73
                    col = orange if i == 1 else (red, jade, gold)[j % 3]
                    rr = 14 if i == 1 else 16
                    cx, cy = u + 25 * sin(a), v + 29 * cos(a)
                    d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), col)
        text(d, x, 781, name, 71, claret)
        text(d, x, 904, ["1,198 円", "936 円", "698 円"][i], 101, black)
    return p


prints.update(
    {
        "Nigiri": register(nigiri_plate, 0.213),
        "Assortment": register(assortment, 0.203),
        "SushiPanel": register(
            label(
                "千代田鮨",
                "お持ち帰り寿司",
                size=(1752, 624),
                bg=straw,
                color=deep,
                weight=6,
                ratio=0.506,
            ),
            0.304,
        ),
        "SushiSide": register(
            label("すし", "握り・海苔巻", size=(768, 736), bg=straw, color=navy), 0.292
        ),
        "Kelp": register(
            label(
                "巻きたての海苔巻き",
                "まぐろときゅうり",
                size=(1168, 512),
                color=cream,
                bg=navy,
            ),
            0.104,
        ),
        "SushiDeal": register(
            label(
                "只今  値引中",
                "本日のおすすめ",
                size=(1056, 704),
                color=claret,
                bg=white,
                weight=8,
            ),
            0.32,
        ),
        "AtreUp": register(
            label(
                "上の階へ",
                "SHOPPING   4F",
                size=(1496, 420),
                color=white,
                bg="#65594f",
                weight=5,
            ),
            0.238,
        ),
        "StepNotice": register(
            label("足元にご注意ください", size=(1192, 292), color=deep, bg=straw), 0.141
        ),
        "TodaySushi": register(
            label(
                "お好みでお詰めします",
                "お持ち帰り 鮨",
                size=(1392, 463),
                color=white,
                bg=claret,
            ),
            0.167,
        ),
    }
)


def rice_board():
    p, d = ink((984, 1416), cream)
    d.rectangle((11, 9, 970, 1401), None, teal, 11)
    d.rectangle((32, 31, 946, 247), jade)
    text(d, 492, 143, "本日のおすすめ", 93, white)
    for i in range(2):
        x = 337 + 342 * i
        y = 424
        d.ellipse((x - 111, y - 106, x + 114, y + 108), teal)
        d.polygon([(x, y - 76), (x + 81, y + 53), (x - 81, y + 53)], white)
        d.rectangle((x - 38, y + 27, x + 38, y + 73), deep)
        d.ellipse((x - 19, y - 33, x + 19, y + 8), red if i else orange)
    text(d, 492, 617, "おむすび 全品", 119, teal, 7)
    text(d, 412, 865, "30", 367, rust, 8)
    text(d, 776, 829, "%", 177, rust, 8)
    text(d, 763, 959, "OFF", 73, rust, 8)
    text(d, 492, 1126, "表示価格からお値引き", 78, jade)
    d.line((49, 1200, 919, 1200), deep, 4)
    text(d, 494, 1289, "本日分がなくなり次第終了します", 48, deep, 4)
    return p


def flavours():
    p, d = ink((1184, 1520), white)
    d.rectangle((0, 0, 1183, 187), deep)
    text(d, 592, 96, "おむすびのご案内", 94, cream, 7)
    rng = Random(478)
    for i, (title, cost) in enumerate(items[7][2] + items[8][2]):
        x = 276 + 613 * (i % 2)
        y = 331 + 314 * (i // 2)
        c = [red, rust, orange, cream, deep, rust, teal, orange][i]
        d.ellipse((x - 121, y - 71, x + 119, y + 92), sage)
        for _ in range(435):
            h = rng.uniform(-76, 37)
            w = (81 + 0.623 * h) * rng.uniform(-1, 1)
            d.ellipse(
                (x + w - 14, y + h - 14, x + w + 14, y + h + 16),
                rng.choice([cream, white, "#dad3be"]),
            )
        d.rectangle((x - 47, y + 10, x + 49, y + 65), deep)
        d.ellipse((x - 31, y - 83, x + 30, y - 45), c)
        text(d, x, y + 153, title + "  " + str(cost) + "円", 48, deep, 6)
        d.line((x - 239, y + 197, x + 241, y + 197), jade, 3)
    return p


prints.update(
    {
        "RiceDeal": register(rice_board, 0.051),
        "RiceMenu": register(flavours, 0.115),
        "RiceLabel": register(
            label(
                "ほんのり屋",
                size=(1552, 426),
                color=deep,
                bg=cream,
                weight=6,
                ratio=0.68,
            ),
            0.243,
        ),
        "RiceNote": register(
            label(
                "ご予約を承ります",
                "お受け取りはこちら",
                size=(896, 512),
                color=jade,
                bg=white,
            ),
            0.116,
        ),
        "MealOffer": register(
            label(
                "おむすび と お茶",
                "本日のおすすめ",
                size=(976, 368),
                color=cream,
                bg=teal,
            ),
            0.22,
        ),
    }
)


def patisserie():
    p, d = ink((1488, 1064), "#3d777f")
    for j in range(11):
        y = 114 + 88 * j
        d.arc((-342, y - 387, 1897, y + 173), 16, 168, "#49949d", 8)
    # 店名は通常の書体にし、飾りは波とうずまきで組み立てる。
    for a, r in ((-1.8, 203), (-1.73, 164), (-1.71, 119)):
        d.arc((742 - r, 379 - r, 742 + r, 379 + r), 19, 319, cream, 9)
        d.ellipse(
            (
                743 + r * cos(a) - 16,
                378 + r * sin(a) - 16,
                743 + r * cos(a) + 16,
                378 + r * sin(a) + 16,
            ),
            straw,
        )
    for i in range(5):
        y = 413 + i * 33
        d.line([(513 + j, y + 34 * sin(j * 0.014)) for j in range(473)], cream, 9)
    text(d, 743, 704, "PÂTISSERIE", 53, cream, 5)
    text(d, 744, 863, "Atelier de Mar", 146, white, 6)
    return p


def sweets_window(dark):
    p, d = ink((1096, 1480), navy if dark else "#90b6bb")
    c = cream if dark else deep
    d.rectangle((19, 17, 1075, 1459), None, straw if dark else white, 6)
    text(d, 551, 147, "季節の甘み" if dark else "冬のタルト", 127, c)
    text(d, 544, 299, "CHEESE CAKE" if dark else "FRAISE", 66, c, 4)
    d.ellipse((117, 751, 1004, 1182), white, sage, 9)
    for i in range(7):
        col = [rust, straw, white, straw, rust, cream, white][i]
        y = 934 - i * 39
        d.rectangle((255, y - 51, 838, y + 19), col)
        d.ellipse((255, y - 193, 838, y + 33), col)
    for j in range(11):
        a = pi * 2 * j / 11
        x, y = 546 + 218 * cos(a), 594 + 71 * sin(a)
        d.ellipse((x - 58, y - 91, x + 48, y + 51), cocoa if dark else red, rust, 4)
        d.arc((x - 42, y - 53, x + 31, y + 12), 187, 286, cream, 9)
        if not dark:
            d.ellipse((x - 26, y - 97, x + 9, y - 71), teal)
    text(d, 547, 1274, "数量限定  お持ち帰り用", 61, c)
    return p


def sugar_box():
    p, d = ink((1272, 880), "#383342")
    d.rectangle((26, 23, 1244, 853), None, straw, 4)
    d.ellipse((503, 114, 769, 380), None, straw, 11)
    for i in range(7):
        a = pi * 2 * i / 7
        x, y = 636 + 75 * cos(a), 247 + 75 * sin(a)
        d.ellipse((x - 23, y - 23, x + 23, y + 23), None, straw, 9)
    text(d, 636, 531, "木の葉菓子店", 119, straw, 5)
    text(d, 636, 712, "K O N O H A", 58, cream)
    return p


prints.update(
    {
        "MarPanel": register(patisserie, 0.234),
        "CakeCampaign": register(lambda: sweets_window(True), 0.118),
        "BerryCampaign": register(lambda: sweets_window(False), 0.177),
        "GoldGift": register(sugar_box, 0.061),
        "BlackMenu": register(
            label(
                "冬のチーズケーキ", "贈りものに", size=(1424, 502), bg=deep, color=straw
            ),
            0.152,
        ),
        "Petit": register(
            label(
                "焼き菓子の詰め合わせ",
                "ギフト包装いたします",
                size=(1200, 512),
                bg=teal,
                color=white,
                weight=5,
            ),
            0.179,
        ),
    }
)
