"""発車階への案内と、通路側の額に合わせて描いた架空の広告。"""

from math import cos, pi, sin
from random import Random

from coatings import ink, surface, text
from paper import (
    arrow,
    black,
    blue,
    common,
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

finishes = {
    **common,
    "Platinum": surface("drawn", "bdbaa9", 0.857, 0.36),
    "Grit": surface("rubber", "4c4d50", 0.17, 0.84),
    "GripBase": surface("rubber", "38373b", 0.09, 0.91),
    "LipYellow": surface("paint", "e4c441", 0.05, 0.69),
    "OakFrame": surface("timber", "b48c72", 0.02, 0.237),
    "CedarPanel": surface("timber", "d7bd95", 0, 0.372),
    "SignalRed": surface("paint", "be4243", 0.11, 0.42),
    "Cable": surface("rubber", "3e4346", 0.07, 0.533),
    "GlassBay": surface("glass", "4b5261", 0.37, 0.18),
    "PlatformStone": surface("granite", "d6d4c8", 0.03, 0.41),
    "Tarmac": surface("rubber", "47484a", 0.07, 0.61),
}


def lane():
    p, d = ink((512, 752), white)
    d.rounded_rectangle((37, 23, 475, 462), 20, blue)
    d.line((248, 47, 248, 431), white, 11)
    arrow(d, 146, 294, 181, "down", white)
    arrow(d, 365, 194, 192, "up", white)
    for u in (124, 157, 345, 378):
        d.rounded_rectangle(
            (u, 91 if u < 200 else 356, u + 22, 134 if u < 200 else 399), 8, gold
        )
    text(d, 256, 552, "右側通行", 98, black)
    text(d, 256, 671, "にご協力ください", 49, black)
    return p


def stairs_sign():
    pic, d = ink((5504, 744), blue)
    d.rectangle((3176, 0, 5504, 744), "#ba3c42")
    for up, x, at in [(True, 1266, 2106), (False, 3781, 4667)]:
        arrow(d, x, 366, 544, "up" if up else "down", navy)
        arrow(d, x, 366, 463, "up" if up else "down", gold)
        text(d, at, 238, "のぼり口" if up else "おり口", 278, white)
        text(d, at, 539, "Up" if up else "Down", 195, white, 4)
    return pic


def plate_sign(n):
    p, d = ink((3456, 544), "#9d383c")
    for side in (-1, 1):
        x = 1728 + 863 * side
        text(d, 1728 + 1508 * side, 278, str(n + int(side > 0)), 401, white, 4)
        text(d, x - side * 123, 151, "中央線（快速）", 129, white)
        text(d, x - side * 125, 271, "Chūō Line  (Rapid)", 58, white, 4)
        text(
            d,
            x - side * 91,
            386,
            "中野・新宿・東京方面" if n == 5 else "立川・八王子・高尾方面",
            87,
            white,
        )
        d.rounded_rectangle(
            (x + side * 428 - 78, 97, x + side * 428 + 78, 238), 14, None, white, 9
        )
        text(d, x + side * 428, 172, "JC", 84, white)
    d.line((1728, 0, 1728, 544), black, 29)
    return p


def direction(name):
    green = name == "Descend"
    up_key = name in ["FloorEntry", "RoundEntry", "RedEntry"]
    h = 1472 if name.startswith("Floor") else 928
    back = (
        blue
        if name.startswith("Blue")
        else red
        if name.startswith("Red")
        else "#b5b19d"
    )
    p, d = ink((928, h), back)
    fg = gold
    if name in ["Ascend", "Descend"]:
        d.rectangle((0, 0, 928, h), white)
        band = teal if green else "#903a4c"
        arrow(d, 464, 464, 903, "down" if green else "up", band)
        d.rectangle((323, 62, 600, h - 63), white)
        for i, c in enumerate("おり口" if green else "のぼり口"):
            text(d, 466, 157 + i * 182, c, 152, band)
    elif name.endswith("Turn"):
        shift = name.startswith("Red")

        def turn(cx, cy, r, mir):
            return (cx + r * mir, cy)

        for b, col in [(62, black), (0, gold)]:
            x = 265 if shift else 677
            dx = 1 if shift else -1
            d.line(
                (*turn(x, 176 - b, 0, dx), x, 611, x + dx * 211, 611),
                col,
                143 + b,
                joint="curve",
            )
            arrow(d, x + dx * 262, 608, 414 + 2 * b, "right" if shift else "left", col)
    else:
        if name.startswith("Round"):
            d.ellipse((13, 13, 915, 915), white if up_key else gold, black, 15)
            fg = gold if up_key else white
        if name.startswith("Floor"):
            d.rectangle((22, 12, 908, h - 10), None, "#8a8170", 14)
        for span, col in [(801, black), (711, fg)]:
            arrow(d, 464, h * 0.51, span, "up" if up_key else "down", col)
    return p


def town():
    # 板の左右で消失点を分け、バルコニーの入隅と窓の奥を段ごとに描く。
    image = landscape(8, 2720, 1144)
    d = ImageDraw.Draw(image)
    rng = Random(3351)
    d.rectangle((0, 0, 1517, 1143), "#d9dfd9")
    for j in range(40):
        x, y = rng.randrange(1476), rng.randrange(1144)
        d.line((x, y, x + 383, y + rng.randrange(-133, 106)), white, 5)
    for i in range(4):
        for k in range(21):
            dx = 17 * i + 11 * k
            d.ellipse(
                (56 + dx, 70 + 21 * k, 98 + dx, 96 + 21 * k),
                rng.choice(["#878d38", teal, "#97b959", "#b4c07a"]),
            )
    for side in [-1, 1]:

        def point(i, j, side=side):
            scale = 1 / (1 + i * 0.132)
            return 2145 + side * 205 * i * scale, 1074 + (72 + j * 82 - 1074) * scale

        def quad(i, j, w, h, col):
            d.polygon(
                [point(i, j), point(i + w, j), point(i + w, j + h), point(i, j + h)],
                col,
            )

        for j in range(13):
            for i in range(5):
                quad(i, j, 0.999, 0.993, "#c0b8aa" if side > 0 else "#5f5a55")
                quad(
                    i + 0.064,
                    j + 0.037,
                    0.83,
                    0.739,
                    rng.choice([navy, "#566a77", "#785243", "#364658"]),
                )
                for k in range(5):
                    quad(i + 0.066 + 0.156 * k, j + 0.054, 0.014, 0.721, "#9b9a95")
                quad(i + 0.041, j + 0.647, 0.932, 0.23, "#536475")
                quad(i, j + 0.638, 0.984, 0.021, "#bdc3bd")
                quad(i, j + 0.828, 1, 0.039, "#ceccc4")
                for k in range(12):
                    quad(i + 0.077 * k, j + 0.667, 0.006, 0.162, "#8c8988")
                quad(i, j + 0.839, 1, 0.142, "#aea18c" if side > 0 else "#746960")
    d.rectangle((0, 968, 2720, 1144), navy)
    text(d, 863, 268, "中央線と暮らす", 157, navy, 4)
    text(d, 846, 523, "駅からの帰り道に、緑の庭。", 91, teal)
    text(d, 799, 741, "新しい住まいの見学会", 109, navy)
    text(d, 794, 875, "今週末　10:00 〜 17:00　　予約受付中", 48, teal)
    text(
        d,
        1323,
        1055,
        "水辺のレジデンス　　　駅前案内所で間取りと風景をご覧いただけます",
        71,
        white,
    )
    return image


def grove():
    image = landscape(6, 2720, 1144)
    d = ImageDraw.Draw(image)
    rng = Random(2096)
    for j in range(2750):
        x, y = rng.randrange(1318), rng.randrange(926)
        r = rng.randrange(3, 64)
        d.ellipse(
            (x - r, y - r, x + r, y + r),
            rng.choice(
                [
                    "#465844",
                    "#394a50",
                    "#8a9e58",
                    "#637345",
                    "#b6aa6a",
                    "#294347" if y < 600 else "#374533",
                ]
            ),
        )
    for x in [42, 192, 371, 495, 785, 948, 1187]:
        u = x + rng.randrange(-186, 170)
        d.line((x, -2, u, 944), "#645446", 37)
        d.line((x - 9, -3, u - 4, 944), "#ae9c75", 9)
        for i in range(38):
            t = rng.random()
            a, b = x + t * (u - x), t * 944
            d.line(
                (a, b, a + rng.randint(-343, 359), b - rng.randint(36, 286)),
                "#584736",
                rng.randint(4, 12),
            )
    d.rectangle((0, 904, 2720, 1144), white)
    d.rectangle((678, 0, 690, 909), white)
    d.rectangle((1341, 0, 1355, 909), white)
    d.rectangle((2065, 0, 2076, 909), white)
    for u in [332, 997]:
        text(d, u, 968, "谷を歩く", 71, navy, 4)
        text(d, u, 1087, "紅葉の足音　　朝の散策", 36, teal)
    for u in [1692, 2391]:
        text(d, u, 989, "海へ、ひと駅。", 74, blue)
        text(d, u, 1092, "冬の湊と灯台をめぐる", 36, black)
        for x in range(-5, 6):
            px = u + 47 * x
            d.ellipse((px, 611 + 3 * x, px + 72, 829 + 3 * x), "#425d68")
            d.ellipse((px + 9, 618 + 3 * x, px + 54, 793 + 3 * x), "#7e9397")
    return image


def brochure(i):
    if i == 1:
        return town()
    if i == 2:
        return grove()
    # 額には横長の写真枠、書名、会期、交通と問い合わせの欄を組む。
    p, d = ink((2720, 1144), white)
    rng = Random(41 + i)
    for j in range(4):
        offset = 680 * j
        badge = (teal, orange, "#7a4056", blue)[(i + j) % 4]
        scene = landscape(3 * j + 2 * i, 671, 805 if j != 2 else 916)
        p.paste(scene, (offset + 4, 51))
        if j == 2:
            for k in range(12):
                u = offset + 149 + round(171 * sin(k * 117))
                v = 188 + k * 59
                d.line((u, v, u + 259, v + 128), badge, 3)
                for n in range(20):
                    x = u + round(n * 12.5)
                    y = v + n * 6
                    d.ellipse(
                        (x, y, x + 41, y + 23),
                        rng.choice([teal, "#9e8753", gold, "#b9cc75"]),
                    )
        for s in (0, 1):
            d.rectangle((offset + 44, 748 + s * 48, offset + 392, 785 + s * 48), white)
            text(
                d,
                offset + 211,
                767 + s * 48,
                "中央線からの小旅行" if s == 0 else "土曜日の特別公開",
                29,
                navy,
            )
        text(
            d,
            offset + 316,
            919,
            ["庭　園", "水　辺", "沿　線", "高　原"][(i + 3 * j) % 4],
            74,
            black,
            4,
        )
        text(
            d,
            offset + 319,
            1016,
            ["四季の緑を訪ねる", "川の音を聴きに", "陽だまりの小径", "風景の記憶"][j],
            44,
            badge,
        )
        text(
            d,
            offset + 301,
            1093,
            "週末の日帰りきっぷ　　　駅の旅だより　 No." + str(i * 4 + j + 1),
            20,
            black,
            4,
        )
        d.line((offset, 12, offset, 1132), "#7c8176", 5)
    if i in (0, 3):
        d.rectangle((4, 7, 1308, 1139), gold if i == 0 else "#a8d1d1")
        for n in range(30):
            t = n * pi / 15
            d.polygon(
                [
                    (436, 476),
                    (436 + 529 * cos(t), 476 + 529 * sin(t)),
                    (436 + 604 * cos(t + 0.07), 476 + 604 * sin(t + 0.07)),
                ],
                "#e4cc75" if i == 0 else "#d7e5dd",
            )
        d.rounded_rectangle((55, 90, 1251, 505), 23, white)
        text(
            d,
            644,
            231,
            "沿線　大感謝祭" if i == 0 else "手しごとの時間",
            137,
            red if i == 0 else blue,
            8,
        )
        text(
            d,
            655,
            396,
            "お買い物をすると、くじに挑戦できます"
            if i == 0
            else "ことばと器を集めた、冬の五日間",
            58,
            black,
        )
        d.rounded_rectangle((104, 563, 1216, 951), 25, "#87344c" if i == 0 else teal)
        text(d, 667, 692, "1,000 円分" if i == 0 else "12.18 – 22", 168, white, 8)
        text(
            d,
            664,
            861,
            "お買い物券　抽選で 500 名に"
            if i == 0
            else "駅のギャラリー　午前 10 時から",
            62,
            white,
        )
        text(d, 639, 1046, "お申し込み方法は館内のお知らせをご覧ください", 39, black)
    return p


def promotion(optical):
    p, d = ink((4224, 1600), white)
    if optical:
        d.rectangle((671, 44, 4186, 703), blue)
        for k in range(4):
            d.ellipse(
                (38 + 61 * k, 55 + 29 * k, 596 - 29 * k, 634 - 66 * k),
                None,
                "#589ba7",
                14,
            )
        text(d, 2463, 335, "めがねとレンズの相談室", 248, white)
        text(
            d,
            2413,
            562,
            "視力測定   /   フレームのお直し   /   お手入れ用品",
            101,
            white,
        )
        text(d, 349, 518, "lumière", 92, navy)
        arrow(d, 463, 1140, 703, "left", red)
        d.rectangle((458, 819, 1500, 1420), red)
        text(d, 962, 1017, "西口の駅ビル", 166, white)
        text(d, 982, 1276, "通路を出て左", 111, white)
        text(d, 2751, 1047, "改札を出てすぐ", 244, navy)
        text(d, 2804, 1332, "営業時間 10:00 〜 20:00　　4 階", 113, red)
        return p
    text(d, 1221, 351, "日々のいつもを", 266, navy, 4)
    text(d, 1267, 717, "その先へ。", 267, navy, 4)
    text(d, 1181, 981, "まちの毎日を、見えないところから。", 98, navy, 4)
    text(d, 675, 1163, "OUR TOWN  /  OUR FUTURE", 78, red, 6)
    text(
        d,
        1286,
        1280,
        "建物の保守・設備管理・清掃を一緒に支える仲間を募集しています。",
        58,
        navy,
        4,
    )
    for j in range(7):
        x = 2711 + 139 * j
        y = 582 + 206 * sin(j * 0.86)
        d.arc((x - 387, y - 361, x + 688, y + 416), 138, 313, "#67899e", 4)
        d.polygon(
            [
                (x - 97, y - 29),
                (x + 93, y - 44),
                (x + 35, y + 13),
                (x + 6, y + 65),
                (x - 8, y + 9),
            ],
            red,
        )
    d.rounded_rectangle((3202, 382, 3833, 1007), 12, "#aa3e44")
    text(d, 3518, 671, "北の空", 148, white)
    text(d, 3514, 842, "S O R A", 77, white)
    d.rectangle((29, 1383, 4195, 1576), red)
    text(
        d,
        1150,
        1478,
        "北の空ビルサービス　　安全で気持ちのよいまちをつくろう",
        73,
        white,
    )
    text(d, 3067, 1476, "正社員募集中　採用情報はこちら", 96, white, 8)
    return p


def caution():
    p, d = ink((750, 896), red)
    for i in range(7):
        d.line((i * 144 - 111, 8, i * 144 - 297, 165), white, 56)
        d.line((i * 144 + 13, 719, i * 144 - 173, 889), white, 54)
    text(d, 381, 315, "STOP", 194, white, 8)
    text(d, 389, 492, "非常停止", 127, white)
    text(d, 378, 623, "列車を止めるとき", 69, white)
    return p


def queue():
    p, d = ink((608, 2560), white)
    for j, col in enumerate([teal, orange, teal]):
        y = 24 + j * 841
        d.rectangle((7, y, 601, y + 809), col)
        d.ellipse((168, y + 56, 438, y + 326), white)
        text(d, 305, y + 191, ["12", "10", "8"][j], 147, navy)
        text(d, 309, y + 466, "乗車位置", 112, white)
        text(d, 308, y + 648, "ここに並ぶ", 80, white)
    return p


def vertical(i):
    p = landscape(i, 1136, 1616)
    d = ImageDraw.Draw(p)
    a = [blue, teal, red, navy, "#9e693b"][i % 5]
    d.rectangle((31, 31, 1105, 553), white)
    text(
        d,
        567,
        167,
        ["まちの学校", "絵とことば", "一冊の旅", "花のたより", "冬のしごと"][i],
        149,
        a,
    )
    text(
        d,
        567,
        381,
        [
            "見学会・説明会",
            "週末の絵画展",
            "駅前の小さな本市",
            "庭の小さな音楽会",
            "仲間を募集しています",
        ][i],
        94,
        navy,
    )
    d.rectangle((62, 1127, 1078, 1511), a)
    text(d, 560, 1235, "12/21　駅前広場", 107, white)
    text(d, 556, 1398, "入場無料　どなたでも", 73, white)
    return p


posters = {
    "RightLane": register(lane),
    "Security": register(
        label("防犯カメラ作動中", color=teal, bg=white, size=(592, 128))
    ),
    "SplitLine": register(stairs_sign, 0.482),
    "Care": register(lambda: promotion(False), 0.17),
    "Optical": register(lambda: promotion(True), 0.192),
    "Lower56": register(lambda: plate_sign(5), 0.36),
    "Lower34": register(lambda: plate_sign(3), 0.36),
    "Halt": register(caution, 0.081),
    "Queue": register(queue),
    "College": register(
        label(
            "まちのアート教室",
            "体験会  開催中　駅から歩いて3分",
            size=(3584, 891),
            color=blue,
            bg=white,
        ),
        0.22,
    ),
    "GardenTour": register(
        label(
            "緑の庭をめぐる日",
            "土曜・日曜は小さな家を公開します",
            size=(3584, 891),
            color=white,
            bg=teal,
        ),
        0.21,
    ),
    "EveningClass": register(
        label(
            "夜の星空案内",
            "天文台の一般公開　午後6時から",
            size=(3584, 891),
            color=navy,
            bg=white,
        ),
        0.23,
    ),
    "Shop": register(
        label("KALDI", "COFFEE  FARM", size=(2048, 704), color=gold, bg=blue), 0.21
    ),
    **{
        k: register(lambda i=i: vertical(i), 0.12)
        for i, k in enumerate(["School", "ArtFair", "BooksTall", "Spring", "Promotion"])
    },
    **{
        k: register(lambda k=k: direction(k))
        for k in (
            "Ascend",
            "Descend",
            "BlueTurn",
            "RedEntry",
            "RedTurn",
            "RoundEntry",
            "RoundExit",
            "FloorEntry",
            "FloorExit",
        )
    },
    **{
        k: (lambda i=i: brochure(i), {"emission": [0.062] * 3, "range": (64, 195)})
        for i, k in enumerate(["Books", "Walk", "Rail", "Coastline"])
    },
}
