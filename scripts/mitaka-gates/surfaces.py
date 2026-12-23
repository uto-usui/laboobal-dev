"""発券、改札、自由通路の印刷物。表示額・時刻・宣伝は架空の例。"""

import sys
from math import sin
from pathlib import Path
from random import Random

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
from coatings import build, ink, surface, text
from paper import (
    arrow,
    artwork,
    black,
    blue,
    common,
    gold,
    label,
    landscape,
    navy,
    network,
    orange,
    red,
    register,
    teal,
    white,
)
from PIL import Image, ImageDraw

palette = {
    **common,
    "Apple": surface("paint", "73aa45", 0.17, 0.404),
    "GateBlue": surface("drawn", "40445a", 0.46, 0.38),
    "Lattice": surface("silk", "ded9be", 0.11, 0.32, emission=[0.33, 0.31, 0.29]),
    "Petal": surface("paint", "48865b", 0.14, 0.47),
    "ReaderGlass": surface("glass", "999cb4", 0.14, 0.26),
    "RedDisk": surface("paint", "c63a3b", 0.09, 0.312),
    "ScanLED": surface("glass", "ccd4e0", 0.04, 0.32, emission=[0.714, 0.794, 1]),
    "TapLED": surface("glass", "4b7de0", 0.014, 0.28, emission=[0.29, 0.579, 0.98]),
    "Threshold": surface("granite", "88847f", 0.04, 0.63),
    "WarmPanel": surface("paint", "d8d4c9", 0.11, 0.337),
}


def crossings(south):
    pic, d = ink((7936, 1104), "#deb43c")
    for y in (31, 1068):
        d.line((28, y, 7907, y), "#ceb24e", 6)
    if south:
        arrow(d, 554, 547, 805, "left")
        names = [
            ("三鷹市", "Mitaka City"),
            ("杏林大学病院", "Kyorin Univ. Hospital"),
            ("神代植物公園", "Jindai Botanical Gardens"),
            ("三鷹の森ジブリ美術館", "Ghibli Museum"),
            ("三鷹公共職業安定所", "Mitaka Employment Office"),
            ("三鷹市美術ギャラリー", "Mitaka City Gallery of Art"),
            ("浄水場", "Waterworks"),
            ("三鷹警察署", "Mitaka Police Station"),
            ("三鷹市役所", "Mitaka City Office"),
            ("神社前", "Jinjamae"),
            ("調布市", "Chofu City"),
            ("市場前", "Ichibamae"),
        ]
        anchor = 1449
    else:
        arrow(d, 7342, 547, 803, "right")
        names = [
            ("バス", "Bus"),
            ("タクシー", "Taxi"),
            ("コインロッカー", "Coin Lockers"),
            ("武蔵野市民文化会館", "Musashino Civic Hall"),
            ("武蔵野郵便局", "Musashino Post Office"),
            ("中央市政センター", "Civic Service Center"),
            ("武蔵野市立総合体育館", "Musashino Gymnasium"),
            ("武蔵野市役所", "Musashino City Office"),
            ("武蔵野中央公園", "Musashino Central Park"),
            ("武蔵野市", "Musashino City"),
            ("中央通り", "Chuo Street"),
            ("成蹊大学", "Seikei University"),
        ]
        anchor = 6332
    text(d, anchor, 306, "南口" if south else "北口", 324, black)
    text(d, anchor, 654, "South Exit" if south else "North Exit", 197, black)
    text(
        d,
        anchor,
        891,
        "南出口　남쪽 출구" if south else "北出口　북쪽 출구",
        110,
        black,
        "AppleGothic",
    )
    xx = [2148, 3358, 5260, 6598] if south else [224, 1512, 3235, 5036]
    for i, (jp, en) in enumerate(names):
        x = xx[i // 3]
        y = 158 + 317 * (i % 3)
        text(d, x, y, jp, 142 if i // 3 != 3 else 133, black, 6, "lm")
        text(d, x, y + 128, en, 85, navy, 4, "lm")
    return pic


def passage(south):
    pic, d = ink((6912, 768), white)
    left = 0 if south else 1540
    d.rectangle((left, 0, left + 4768, 768), gold)
    arrow(d, left + 336, 367, 523, "up")
    text(d, left + 1046, 252, "南口" if south else "北口", 317, black)
    text(d, left + 1046, 518, "South Exit" if south else "North Exit", 132, black)
    for n, caption in enumerate(
        [
            "三鷹市",
            "杏林大学病院",
            "天文台",
            "三鷹市役所",
            "井の頭公園",
            "深大寺",
            "調布市",
            "吉祥寺通り",
            "タクシー",
        ]
        if south
        else [
            "武蔵野市",
            "武蔵野市役所",
            "市民会館",
            "中央通り",
            "郵便局",
            "市民体育館",
            "成蹊大学",
            "中央公園",
            "バス",
        ]
    ):
        text(
            d,
            left + 1741 + n // 3 * 993,
            149 + n % 3 * 234,
            caption,
            124,
            black,
            6,
            "lm",
        )
    if not south:
        arrow(d, 182, 369, 312, "left")
        text(d, 919, 294, "みどりの窓口", 181, teal)
        text(d, 919, 539, "Ticket Office", 118, navy)
    x = left + 5135
    arrow(d, x, 401, 427, "up")
    text(d, x + 368, 258, "バス", 159, black, 6, "lm")
    text(d, x + 368, 489, "タクシー", 107, black, 6, "lm")
    if south:
        text(d, 6156, 302, "きっぷうりば", 149, black)
        text(d, 6156, 518, "Tickets", 105, black)
        arrow(d, 6697, 387, 368, "right")
    return pic


def transit():
    pic, d = ink((2560, 1440), "#abbcda")
    d.rectangle((0, 0, 851, 1439), "#cbd5e1")
    text(d, 401, 152, "中央線快速", 126, navy)
    text(d, 414, 285, "Chuo Line (Rapid)", 71, navy)
    text(d, 206, 504, "運行情報", 85, teal)
    text(d, 321, 691, "平常どおり", 101, blue)
    for n, colour in enumerate([orange, teal, blue]):
        points = [
            (870 + 228 * i, 791 + 68 * n + int(330 * sin(i * 0.86))) for i in range(8)
        ]
        d.line(points, colour, 42)
        for i, (x, y) in enumerate(points):
            d.ellipse((x - 18, y - 18, x + 18, y + 18), white, navy, 4)
            if n == 0:
                text(
                    d,
                    x,
                    y - 64,
                    [
                        "八王子",
                        "立川",
                        "三鷹",
                        "中野",
                        "新宿",
                        "四ツ谷",
                        "神田",
                        "東京",
                    ][i],
                    56,
                    navy,
                    6,
                    stroke_width=4,
                    stroke_fill=white,
                )
    d.rectangle((0, 1213, 2560, 1440), navy)
    text(d, 1280, 1328, "列車の運行状況をお知らせしています", 96, white)
    return pic


def pass_sign():
    p, d = ink((3680, 560), "#585652")
    for i, words in enumerate(
        [("車椅子でご利用の方", "For Wheelchair"), ("きっぷをお持ちの方", "Tickets")]
    ):
        left = 1840 * i
        d.rounded_rectangle((left + 38, 110, left + 370, 448), 19, white)
        d.ellipse((left + 86, 239, left + 293, 406), None, navy, 22)
        d.ellipse((left + 162, 143, left + 218, 194), navy)
        d.line(
            (left + 187, 205, left + 204, 289, left + 275, 289, left + 317, 369),
            navy,
            28,
        )
        text(d, left + 423, 192, words[0], 141, white, 6, "lm")
        text(d, left + 423, 362, words[1], 94, white, 4, "lm")
    return p


def poster(k):
    if k == 6:
        p = landscape(1, 3984, 1280)
        d = ImageDraw.Draw(p)
        d.rounded_rectangle((214, 183, 2365, 1075), 45, white)
        text(d, 1291, 440, "星空の読書会", 277, navy)
        text(d, 1229, 852, "中央通り図書室　毎週土曜", 136, teal)
        return p
    if k in (4, 5):
        pic, d = ink((3904, 1216), "#dce3e6")
        d.rectangle((0, 995, 3904, 1216), teal if k == 4 else blue)
        text(d, 1711, 1107, "三鷹駅から徒歩 5 分　　ご案内は窓口へ", 102, white)
        if k == 4:
            text(d, 1747, 462, "湖畔のまちで過ごす休日", 198, navy)
            text(d, 1767, 785, "美しい自然をめぐる散歩道", 126, teal)
            d.polygon([(2972, 871), (3447, 341), (3823, 878)], teal)
        else:
            text(d, 1991, 437, "三鷹まちかど眼科", 257, navy)
            text(d, 1890, 804, "土曜午後も診療しています", 149, blue)
            d.ellipse((178, 107, 744, 897), blue)
            d.ellipse((251, 221, 679, 763), white)
        return pic
    pic = landscape(k, 2400, 2400)
    d = ImageDraw.Draw(pic)
    h = ["水辺の音楽会", "冬空の街へ", "渓谷を歩く", "沿線めぐり"][k]
    text(d, 1200, 438, h, 287, white, 8, stroke_width=7, stroke_fill=navy)
    text(d, 1200, 734, "毎日が、ちいさな旅になる。", 105, white, 4)
    d.rectangle((0, 1937, 2400, 2400), ["#923b44", navy, teal, "#c69644"][k])
    text(d, 1200, 2097, "1.10   ─   2.28      駅から歩こう", 113, white)
    text(d, 1200, 2287, "中央線沿線  まち歩きの会", 81, white, 4)
    return pic


def directory():
    pic, d = ink((1600, 2112), "#dddeda")
    rng = Random(411)
    for j in range(3):
        y = 95 + 658 * j
        text(d, 247, y + 120, f"{4 - j}F", 113, teal)
        for i in range(28):
            x = 446 + 174 * (i % 4)
            z = y + 73 * (i // 4)
            d.rectangle(
                (x, z, x + rng.randint(137, 171), z + 69),
                rng.choice(["#9fb5b5", "#68acbe", "#d0ac8b", "#bebdb0"]),
            )
        for i in range(12):
            text(d, 1350, y + 44 * i, "パン・お菓子　　食品", 28, navy, 4)
    return pic


def device(key):
    p, d = ink((512, 512), "#31333b")
    if key == "TopRule":
        p, d = ink((128, 1800), gold)
        for i, c in enumerate("かけこみ禁止"):
            text(d, 64, 189 + i * 130, c, 87, black)
        d.polygon([(13, 1100), (64, 977), (115, 1100)], black)
        for i, c in enumerate("扉にご注意"):
            text(d, 64, 1188 + i * 118, c, 86, black)
    if key == "Scanner":
        p, d = ink((512, 184), black)
        text(d, 259, 92, "読取  QR", 112, white, 8)
    if key == "Caution":
        p, d = ink((512, 352), gold)
        d.polygon([(28, 212), (121, 15), (215, 212)], black)
        text(d, 123, 148, "!", 114, white)
        text(d, 357, 147, "注意", 99, black, 8)
        d.rectangle((0, 239, 512, 352), black)
        text(d, 256, 296, "とびらにご注意", 58, white)
    if key == "Tap":
        p, d = ink((512, 512), "#303e9b")
        for r in (241, 171):
            d.ellipse((256 - r, 256 - r, 256 + r, 256 + r), None, "#79a5cc", 9)
        d.rounded_rectangle((148, 194, 365, 314), 31, white)
        text(d, 256, 253, "IC", 96, blue)
        text(d, 256, 391, "タッチ", 46, white)
    if key == "Balance":
        p, d = ink((448, 544), "#3d4964")
        d.rectangle((14, 16, 432, 123), blue)
        text(d, 218, 68, "SF利用", 69, white)
        text(d, 220, 172, "残額    Card balance", 37, gold)
        text(d, 222, 256, "1,480 円", 84, white)
        for y in range(328, 529, 5):
            d.line((23, y, 413, y), "#434c65", 2)
    if key == "Pickup":
        p, d = ink((548, 320), black)
        d.polygon([(0, 137), (268, 7), (548, 137)], gold)
        text(d, 275, 229, "きっぷ TICKET", 71, white)
    if key == "Keypad":
        p, d = ink((896, 636), "#95afbe")
        d.rectangle((0, 0, 896, 118), blue)
        text(d, 448, 58, "きっぷをお選びください", 48, white)
        for i in range(16):
            x = 15 + (i % 4) * 219
            y = 142 + i // 4 * 117
            d.rounded_rectangle((x, y, x + 204, y + 105), 12, white)
            text(d, x + 98, y + 54, str(150 + i * 20), 46, navy)
    if key in ["CardScreen", "ArrowScreen"]:
        mask = Image.new("L", (512, 512))
        b = ImageDraw.Draw(mask)
        if key == "ArrowScreen":
            arrow(b, 256, 256, 489, "up", 255)
        else:
            text(b, 256, 232, "IC", 318, 255, 8)
        for x in range(15, 508, 19):
            for y in range(15, 508, 19):
                lit = mask.getpixel((x, y))
                color = (
                    ("#73dd41" if key == "ArrowScreen" else "#db723a")
                    if lit
                    else "#414343"
                )
                d.ellipse((x - 8, y - 8, x + 8, y + 8), color)
    if key == "Numbers":
        p, d = ink((1288, 288), white)
        for i in range(14):
            text(d, (i % 7) * 184 + 92, i // 7 * 144 + 72, str(i + 1), 106, black, 6)
    return p


art = {
    **artwork,
    **{
        k: register(
            lambda k=k: device(k),
            0.75
            if k in ("Balance", "Keypad", "CardScreen", "ArrowScreen", "Tap")
            else 0,
        )
        for k in (
            "TopRule",
            "Scanner",
            "Caution",
            "Tap",
            "CardScreen",
            "ArrowScreen",
            "Balance",
            "Keypad",
            "Numbers",
        )
    },
    **{
        k: register(lambda i=i: poster(i), 0.324)
        for i, k in enumerate(
            ("Rivers", "Winter", "Outing", "Exploration", "Park", "Clinic", "Library")
        )
    },
    "OfficeName": register(
        label("みどりの窓口", bg=white, color=teal, size=(3632, 688), ratio=0.782),
        0.274,
    ),
    "Pharmacy": register(
        label("コクミン薬局", bg="#c3af92", size=(4288, 608), ratio=0.77), 0.64
    ),
    "MarketLetters": register(
        label("食品と珈琲の店", bg="#b59d7d", size=(4256, 600)), 0.54
    ),
    "South": register(lambda: crossings(True), 0.72),
    "North": register(lambda: crossings(False), 0.72),
    "PassageNorth": register(lambda: passage(False), 0.68),
    "PassageSouth": register(lambda: passage(True), 0.68),
    "Staff": register(pass_sign, 0.187),
    "Transit": register(transit, 0.57),
    "Opening": register(
        label("ご案内", "Information", size=(1408, 1808), bg=white, color=teal)
    ),
    "Lanes": register(
        label("通路のご案内", "Gates", size=(944, 1264), bg=white, color=red)
    ),
    "Code": register(
        label("QR", color=white, bg=red, size=(512, 256), weight=8, ratio=0.843)
    ),
    "Notice": register(
        label("防犯カメラ", "作動中", bg=white, color=blue, size=(512, 512))
    ),
    "YellowRule": register(label("注意", color=black, bg=gold, size=(96, 576))),
    "Inlet": register(label("きっぷ   TICKET", color=white, bg=black, size=(698, 128))),
    "Pickup": register(lambda: device("Pickup")),
    "TapLabel": register(
        label("しっかりタッチ", color=black, bg=white, size=(512, 160))
    ),
    "BlueAtm": register(label("ATM", "CASH", bg=blue, size=(1600, 1040)), 0.36),
    "GreenAtm": register(label("銀行ATM", "BANK", bg=teal, size=(1600, 1040)), 0.36),
    "TicketTitle": register(
        label("指定席・自由席", "Tickets", size=(1344, 400), bg=teal), 0.4
    ),
    "Fare": register(lambda: network(4768, 2016), 0.24),
    "TicketMap": register(lambda: network(4592, 3224, True), 0.24),
    "DirectoryHall": register(directory, 0.531),
    "Emblem": register(label("中央線", color=teal, bg=white, size=(832, 148))),
}


def header(i):
    p, d = ink((3360, 336), "#3a393f")
    name = ["中央線（快速）", "中央線（快速）", "中央・総武線（各駅停車）"][i]
    direction = [
        "中野・新宿・東京方面",
        "立川・八王子・高尾方面",
        "中野・新宿・千葉方面",
    ][i]
    subtitle = [
        "Nakano, Shinjuku & Tokyo",
        "Tachikawa, Hachioji & Takao",
        "Nakano, Shinjuku & Chiba",
    ][i]
    text(d, 850, 111, name, 127, white)
    text(
        d,
        850,
        253,
        "Chuo-Sobu Line (Local)" if i == 2 else "Chuo Line (Rapid)",
        72,
        white,
        4,
    )
    d.rectangle((1612, 48, 1695, 283), orange if i != 2 else gold)
    text(d, 2440, 111, direction, 137, white)
    text(d, 2440, 253, subtitle, 78, white, 4)
    return p


def stops(i):
    p, d = ink((3440, 592), white)
    names = (
        "東京 神田 御茶ノ水 四ツ谷 新宿 中野 高円寺 阿佐ケ谷 荻窪 西荻窪 吉祥寺 三鷹"
        if not i
        else "武蔵境 東小金井 武蔵小金井 国分寺 西国分寺 国立 立川 日野 豊田 八王子 西八王子 高尾"
    ).split()
    for j, color in enumerate([teal, blue, orange]):
        d.line((44, 173 + 82 * j, 3346, 173 + 82 * j), color, 48)
        arrow(d, 3344, 173 + 82 * j, 98, "right", color)
    for j, name in enumerate(names):
        big = name in ["三鷹", "国分寺", "立川", "八王子", "新宿", "中野", "高尾"]
        y = 169 if big else 261
        x = 137 + j * 268
        base = red if name == "三鷹" else white
        d.rounded_rectangle((x - 84, y - 69, x + 84, 547), 22, base, "#8f938f", 4)
        h = (525 - y + 54) / len(name)
        for k, t in enumerate(name):
            text(
                d,
                x,
                y - 48 + h * (0.5 + k),
                t,
                min(110, int(h * 0.9)),
                white if name == "三鷹" else black,
            )
    text(d, 806, 56, "中央線快速　停車駅のご案内", 70, navy)
    return p


for i in range(3):
    art["Heading" + str(i)] = register(lambda i=i: header(i), 0.31)
    art["Times" + str(i)] = register(
        label("中央線" if i < 2 else "総武線", "発車時刻", size=(3456, 792)), 0.6
    )
    if i < 2:
        art["RailMap" + str(i)] = register(lambda i=i: stops(i), 0.13)
art["LiveClock"] = register(label("時 刻", size=(896, 896), color=black, bg=gold), 0.46)

build("gates", palette, art)
