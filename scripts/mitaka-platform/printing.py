"""柱の駅名、中央線の停車駅、足元の案内。"""

from math import cos, pi, sin
from random import Random

from coatings import ink, text
from paper import (
    arrow,
    black,
    blue,
    gold,
    label,
    landscape,
    navy,
    orange,
    red,
    register,
    teal,
    white,
)
from PIL import ImageDraw


def name():
    pic, d = ink((752, 4448), "#dbd9d3")
    d.rectangle((181, 0, 571, 636), "#b57145")
    for i, c in enumerate("みたか"):
        text(d, 376, 1020 + i * 451, c, 412, "#30313b", 8)
    d.rounded_rectangle((144, 3406, 608, 3850), 43, None, "#a75431", 49)
    text(d, 375, 3532, "JC", 158, black, 8)
    text(d, 376, 3701, "12", 178, black, 8)
    text(d, 376, 4032, "Mitaka", 145, black, 8)
    text(d, 376, 4207, "三鷹", 103, black, 6)
    text(d, 376, 4351, "미타카", 127, black, "AppleGothic")
    return pic


def route():
    stations = [
        "東京",
        "神田",
        "御茶ノ水",
        "水道橋",
        "飯田橋",
        "市ケ谷",
        "四ツ谷",
        "信濃町",
        "千駄ケ谷",
        "代々木",
        "新宿",
        "大久保",
        "東中野",
        "中野",
        "高円寺",
        "阿佐ケ谷",
        "荻窪",
        "西荻窪",
        "吉祥寺",
        "三鷹",
        "武蔵境",
        "東小金井",
        "武蔵小金井",
        "国分寺",
        "西国分寺",
        "国立",
        "立川",
        "日野",
        "豊田",
        "八王子",
        "西八王子",
        "高尾",
        "相模湖",
        "藤野",
        "上野原",
        "四方津",
        "梁川",
        "鳥沢",
        "猿橋",
        "大月",
    ]
    roman = [
        "Tokyo",
        "Kanda",
        "Ochanomizu",
        "Suidobashi",
        "Iidabashi",
        "Ichigaya",
        "Yotsuya",
        "Shinanomachi",
        "Sendagaya",
        "Yoyogi",
        "Shinjuku",
        "Okubo",
        "Higashi-Nakano",
        "Nakano",
        "Koenji",
        "Asagaya",
        "Ogikubo",
        "Nishi-Ogikubo",
        "Kichijoji",
        "Mitaka",
        "Musashi-Sakai",
        "Higashi-Koganei",
        "Musashi-Koganei",
        "Kokubunji",
        "Nishi-Kokubunji",
        "Kunitachi",
        "Tachikawa",
        "Hino",
        "Toyoda",
        "Hachioji",
        "Nishi-Hachioji",
        "Takao",
        "Sagamiko",
        "Fujino",
        "Uenohara",
        "Shiotsu",
        "Yanagawa",
        "Torisawa",
        "Saruhashi",
        "Otsuki",
    ]
    pic, d = ink((1136, 6608), "#dadbd7")
    text(d, 568, 218, "中央線停車駅", 122, black, 8)
    text(d, 568, 363, "Chūō Line", 84, black)
    for i, t in enumerate(
        ["通勤快速は下りのみの運転です。", "通勤特快は上りのみの運転です。"]
    ):
        text(d, 139, 501 + i * 105, "・" + t, 39, black, 6, "lm")
        text(
            d,
            154,
            551 + i * 105,
            "Commuter Rapid  /  Outbound only"
            if not i
            else "Commuter Special Rapid  /  Inbound only",
            22,
            navy,
            4,
            "lm",
        )
    colors = ["#4d8d4d", red, blue, "#6d4674", orange, orange]
    start = 968

    def px(j):
        return 113 + 93 * j

    def py(i):
        return start + i * 139

    for j, title in enumerate(
        ["青梅特快", "通勤特快", "中央特快", "通勤快速", "快　速"]
    ):
        if j < 4:
            text(d, px(j), 772, title[:2], 36, colors[j])
            text(d, px(j), 819, title[2:], 36, colors[j])
            text(
                d, px(j), 872, ["Ōme", "Commuter", "Chūō", "Commuter"][j], 16, colors[j]
            )
            text(d, px(j), 892, "Special" if j < 3 else "Rapid", 17, colors[j])
        else:
            text(d, px(4) + 48, 806, title, 44, colors[j])
            text(d, px(4) + 48, 852, "Rapid", 24, colors[j])
        d.rectangle(
            (px(j) - 10, py(0) - 24, px(j) + 9, py(26 if j == 0 else 39) + 59),
            colors[j],
        )
    for j, t in [(4, "土休日"), (5, "平日")]:
        d.rectangle((px(j) - 42, py(0) - 69, px(j) + 41, py(39) + 79), colors[j])
        text(d, px(j), 885, t, 22, black)
    for i, c in enumerate("青梅線内各駅停車"):
        text(d, px(0), py(26) + 143 + i * 44, c, 39, black)
    number = 0
    for i, (station, en) in enumerate(zip(stations, roman, strict=True)):
        y = py(i)
        rapid = i not in [3, 4, 5, 7, 8, 9, 11, 12]
        if rapid:
            number += 1
            d.rounded_rectangle((644, y - 38, 723, y + 39), 5, None, red, 5)
            text(d, 685, y - 17, "JC", 27, navy)
            text(d, 685, y + 15, f"{number:02}", 33, black)
        text(d, 746, y - 20, station, 42 if len(station) > 4 else 49, black, 6, "lm")
        text(d, 746, y + 29, en, 27, navy, 4, "lm")
        basic = i <= 2 or i in [6, 10, 13, 19, 23, 26]
        express = basic or i >= 27
        weekend = rapid and i not in [14, 15, 17]
        for j, stops in enumerate(
            [
                basic,
                (basic and i not in [13, 19]) or i == 29 or i >= 31,
                express,
                express or i in [16, 18],
                weekend,
                rapid,
            ]
        ):
            if stops:
                r = 22
                d.ellipse(
                    (px(j) - r, y - r, px(j) + r, y + r), colors[j] if j < 4 else white
                )
        if station == "三鷹":
            arrow(d, 1047, y, 98, "left", red)
            arrow(d, 1047, y - 134, 99, "up", red)
            d.rectangle((983, y - 205, 1111, y + 64), None, "#b2a699", 4)
    return pic


def board(number, back=False):
    p, d = ink((2432, 1072), "#494a4d")
    left = (number in (3, 5)) != back
    a = 368 if left else 2066
    x = 1482 if left else 957
    text(d, a, 526, str(number), 786, white, 4)
    b = a + (297 if left else -298)
    d.rectangle((b - 97, 87, b + 88, 973), "#c75331")
    text(d, x, 271, "中央線（快速）", 192, white)
    text(d, x, 487, "Chūō Line  (Rapid)", 123, white, 4)
    text(
        d,
        x,
        712,
        "中野・新宿・東京方面" if number >= 5 else "立川・八王子・高尾方面",
        123,
        white,
        6,
    )
    text(
        d,
        x,
        852,
        "for Nakano, Shinjuku & Tokyo"
        if number >= 5
        else "for Tachikawa, Hachioji & Takao",
        76,
        white,
        4,
    )
    return p


def stop(small):
    p, d = ink((768, 1824 if small else 768), white if small else red)
    if small:
        d.rectangle((38, 36, 730, 741), red)
    text(d, 379, 181, "STOP", 194, white, 8)
    d.rounded_rectangle((142, 297, 383, 531), 47, None, white, 25)
    d.rectangle((177, 336, 349, 421), white)
    for u in (186, 337):
        d.ellipse((u - 22, 463, u + 22, 506), white)
    for u in (171, 357):
        d.line((u, 531, u + (39 if u > 250 else -39), 594), white, 29)
    d.ellipse((509, 292, 623, 406), white)
    d.line((569, 368, 569, 604), white, 52)
    d.rounded_rectangle((458, 478, 653, 641), 48, white)
    if small:
        for j, word in enumerate(["非常停止", "ボタン"]):
            text(d, 384, 859 + j * 175, word, 146, black)
        for j, word in enumerate(["Emergency", "Train Stop", "Button"]):
            text(d, 383, 1220 + j * 95, word, 78, red, 4)
        arrow(d, 387, 1612, 258, "down", red)
    return p


def boarding(n):
    p, d = ink((2176, 728), teal)
    d.rectangle((0, 225, 2176, 475), "#c26639")
    text(d, 1086, 111, "電車を降りるお客さまが先です", 96, white)
    text(d, 1098, 356, "整　 列　 位　 置", 159, white)
    text(d, 1090, 575, "２列でお待ちください", 112, white)
    for i in (-1, 1):
        x = 1091 + i * 817
        d.rounded_rectangle((x - 124, 264, x + 124, 441), 16, white)
        text(d, x, 355, str(n) + "号車", 66, black)
    for x in (76, 2100):
        arrow(d, x, 558, 126, "up", gold)
    return p


def floor_arrow():
    p, d = ink((640, 640), "#c9c6aa")
    d.ellipse((9, 9, 630, 630), white, black, 14)
    arrow(d, 313, 324, 524, "up", navy)
    arrow(d, 313, 324, 457, "up", gold)
    return p


class Poster:
    """元の見出しの配置を保ち、額の寸法に合わせて文字・図形を拡大して描く。"""

    def __init__(self, pic):
        self.d = ImageDraw.Draw(pic)

    def text(self, xy, caption, font, **opts):
        x, y = xy
        if "stroke_width" in opts:
            opts["stroke_width"] = round(opts["stroke_width"] * 1.5)
        self.d.text(
            (x * 1.5, y * 1.5),
            caption,
            font=font.font_variant(size=round(font.size * 1.5)),
            **opts,
        )

    def polygon(self, points, fill):
        self.d.polygon([(x * 1.5, y * 1.5) for x, y in points], fill)

    def ellipse(self, points, fill, outline=None, width=1):
        self.d.ellipse([x * 1.5 for x in points], fill, outline, round(1.5 * width))

    def rectangle(self, points, fill, outline=None, width=1):
        self.d.rectangle([x * 1.5 for x in points], fill, outline, round(1.5 * width))

    def arc(self, points, start, end, color, width):
        self.d.arc([x * 1.5 for x in points], start, end, color, round(1.5 * width))


def billboard(i):
    p, _ = ink(
        (5952, 2976),
        ["#36559d", "#e0cbd6", "#3687ab", "#dcdddc", "#4c5261", "#d9d2b6"][i],
    )
    d = Poster(p)
    if i == 0:
        for j in range(5):
            t = j * 1.257
            x, y = 1953 + 340 * cos(t), 514 + 321 * sin(t)
            d.ellipse((x - 214, y - 224, x + 217, y + 214), white)
        d.ellipse((1758, 305, 2141, 701), gold)
        text(d, 1968, 1261, "北の花", 438, gold, 8)
        text(d, 1984, 1683, "F L O W E R   A N D   G A R D E N", 133, white)
    elif i == 1:
        for j in range(16):
            v = (j * 131) % 1723
            d.ellipse(
                (1837 + 138 * j, v, 2445 + 127 * j, v + 527), "#c87f99", white, 19
            )
        d.ellipse((2302, 241, 3801, 1742), "#cd526c", white, 35)
        rng = Random(45)
        for _ in range(122):
            a = rng.random() * pi * 2
            r = rng.random() ** 0.5 * 622
            u = 3054 + r * cos(a)
            v = 989 + r * sin(a)
            d.ellipse((u - 24, v - 15, u + 25, v + 15), white)
        text(d, 1128, 469, "いちごのお菓子と", 196, navy)
        text(
            d,
            1136,
            944,
            "冬 の 市",
            420,
            "#ad3b73",
            8,
            stroke_width=27,
            stroke_fill=white,
        )
        text(
            d,
            1093,
            1385,
            "駅前広場  12.20 日",
            211,
            blue,
            6,
            stroke_width=18,
            stroke_fill=white,
        )
        text(d, 1127, 1699, "まちのお店が集まります", 111, "#78354b")
    elif i == 2:
        for j in range(34):
            u, v = 1983 + 2600 * cos(j * 0.185), 964 + 2352 * sin(j * 0.185)
            d.polygon([(2192, 865), (u, v), (u + 217, v + 85)], "#5ea3b5")
        p.paste(landscape(4, 1995, 2372), (3700, 353))
        d.rectangle((2465, 231, 3801, 1816), None, white, 35)
        text(
            d,
            1195,
            374,
            "地元で見つける",
            232,
            white,
            8,
            stroke_width=19,
            stroke_fill=blue,
        )
        text(d, 1195, 876, "しごと", 541, gold, 8, stroke_width=25, stroke_fill=navy)
        text(
            d, 1199, 1387, "の見学会", 372, white, 8, stroke_width=25, stroke_fill=blue
        )
        text(d, 1198, 1756, "お申込みは駅前案内所で", 129, white)
    elif i == 3:
        d.rectangle((49, 43, 3914, 1947), None, "#633839", 42)
        text(d, 1990, 503, "広告募集", 427, red, 8)
        text(d, 1984, 1078, "No. 59", 274, navy, 6)
        text(d, 1982, 1553, "三 鷹 駅    掲 示 案 内", 161, black, 4)
    elif i == 4:
        p = landscape(8, 5952, 2976)
        d = Poster(p)
        text(d, 1914, 541, "星降る丘", 400, white, 4, stroke_width=5, stroke_fill=navy)
        text(d, 1919, 1113, "夜 の ま ち を 歩 く", 175, white)
        d.rectangle((247, 1576, 3741, 1778), navy)
        text(d, 1996, 1676, "12 月の金曜日　集合は改札前", 109, white)
    else:
        for j in range(18):
            d.arc(
                (33 + j * 170, -281 + j * 71, 2221 + j * 118, 2391), 27, 293, teal, 42
            )
        d.rectangle((636, 437, 3512, 1645), white)
        text(d, 2083, 820, "建物の魅力をめぐる", 248, teal)
        text(d, 2083, 1246, "中央線　小さな美術館", 214, navy)
    return p


art = {
    "Mitaka": register(name, 0.091),
    "Chuo": register(route, 0.162),
    "Halt": register(lambda: stop(False), 0.159),
    "HelpPoint": register(lambda: stop(True), 0.208),
    "CallUnit": register(
        label("非常停止ボタン", "STOP", size=(512, 864), bg=gold, color=black)
    ),
    "NoSmoke": register(
        label("禁 煙", "No Smoking", size=(384, 768), color=red, bg=white)
    ),
    "ArrowStop": register(floor_arrow),
    "LineName": register(
        label(
            "み た か",
            "三鷹     MITAKA    JC 12",
            size=(3520, 992),
            bg=white,
            color=black,
        ),
        0.436,
    ),
    "KeepOut": register(
        label("立入禁止", "Keep Out", size=(826, 480), bg=white, color=red)
    ),
    "WarningMark": register(
        label(
            "ご注意", "足元をお確かめください", size=(2656, 688), color=black, bg=gold
        )
    ),
    "NoRide": register(
        label(
            "この先からは乗車できません",
            "ホーム中央へお進みください",
            size=(3584, 512),
            color=black,
            bg=gold,
        )
    ),
    **{f"Track{i}": register(lambda i=i: board(i), 0.218) for i in range(3, 7)},
    **{f"Return{i}": register(lambda i=i: board(i, True), 0.233) for i in range(3, 7)},
    **{
        f"Ad{i}": (
            lambda i=i: billboard(i),
            {"range": (60, 203), "emission": [0.16, 0.17, 0.193]},
        )
        for i in range(6)
    },
    **{f"Queue{i}": register(lambda i=i: boarding(i)) for i in range(7, 13)},
}
