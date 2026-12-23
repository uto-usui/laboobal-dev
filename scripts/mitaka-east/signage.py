"""通路の案内。広告は図形と文字、種を固定した模様から描く。"""

from math import cos, pi, sin
from random import Random

from coatings import ink, text
from paper import (
    arrow,
    artwork,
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


def way(first, top):
    p, d = ink((4360, 760), white)
    local = first == 1
    dest = {
        5: "中野・新宿・東京方面",
        3: "立川・八王子・高尾方面",
        1: "中野・新宿・西船橋・千葉方面",
    }[first]
    for k in (-1, 1):
        x = 2180 + k * 1256
        n = first + int(k < 0)
        if local:
            d.rectangle((x - 889, 0, x + 889, 756), gold)
            d.rectangle((x - 889, 486, x + 889, 760), blue)
            d.rectangle((x + k * 607 - 241, 0, x + k * 607 + 241, 760), white)
            text(d, x - k * 224, 136, "中央・総武線（各駅停車）", 99, black)
            text(d, x - k * 224, 257, "Chūō-Sōbu Line  (Local)", 74, navy)
            text(d, x - k * 224, 392, dest, 88, black)
            text(d, x - k * 224, 572, "地下鉄東西線", 101, white)
            text(d, x - k * 224, 687, "飯田橋・大手町・西船橋方面", 72, white)
        else:
            d.rectangle((x - 889, 0, x + 889, 760), orange)
            text(d, x - k * 312, 169, "中央線（快速）", 131, white)
            text(d, x - k * 312, 321, "Chūō Line (Rapid)", 92, white)
            text(d, x - k * 232, 488, dest, 99, white)
            text(
                d,
                x - k * 232,
                634,
                "for Nakano, Shinjuku & Tokyo"
                if first == 5
                else "for Tachikawa, Hachioji & Takao",
                66,
                white,
            )
            at = x + k * 247
            d.rounded_rectangle((at - 137, 106, at + 137, 374), 37, white)
            d.rounded_rectangle((at - 111, 130, at + 111, 347), 29, None, orange, 13)
            text(d, at, 247, "JC", 129, navy)
        text(d, x + k * 609, 391, str(n), 617, black if local else white, 4)
    arrow(d, 2180, 389, 497, "down" if top else "up", navy)
    return p


def directions(cross):
    p, d = ink((5120, 784), white)
    d.rectangle((0, 0, 1391, 784), gold)
    arrow(d, 282, 337, 439, "up" if cross else "left")
    text(d, 895, 216, "出口", 297, black)
    text(d, 891, 516, "Exit", 147, black, 4)
    text(d, 888, 685, "改札口", 91, black)
    arrow(d, 1628, 387, 369, "up")
    text(d, 2159, 254, "化粧室", 179, black)
    text(d, 2154, 494, "Restrooms", 89, black)
    for x, col in [(2627, red), (2881, blue)]:
        d.ellipse((x - 63, 163, x + 63, 289), col)
        d.rounded_rectangle((x - 94, 306, x + 94, 488), 23, col)
        for u in (-41, 41):
            d.rounded_rectangle((x + u - 31, 471, x + u + 31, 632), 13, col)
    for x in [1408, 3104]:
        d.line((x, 32, x, 751), navy, 9)
    if cross:
        text(d, 3763, 242, "中央線（快速）", 163, black)
        text(d, 3754, 488, "Chūō Line (Rapid)", 101, black, 4)
        d.rectangle((4396, 104, 4489, 661), orange)
        arrow(d, 4796, 382, 484, "right")
    else:
        for i in range(3):
            a = 3418 + 532 * i
            text(d, a, 253, ["6・5", "4・3", "2・1"][i], 153, black)
            d.rectangle((a - 231, 379, a + 231, 437), gold if i == 2 else orange)
            arrow(d, a, 589, 204, "left" if i == 0 else "right")
    return p


def lift_map():
    p, d = ink((1024, 1416), white)
    d.rectangle((42, 44, 982, 291), teal)
    text(d, 513, 125, "エレベーター", 121, white)
    text(d, 514, 234, "Elevator", 64, white, 4)
    for i, caption in enumerate(("改札階", "店舗", "ホーム")):
        y = 386 + 318 * i
        d.rectangle((79, y, 347, y + 252), navy)
        text(d, 213, y + 124, f"{3 - i}F", 131, white)
        text(d, 409, y + 68, caption, 98, black, 6, "lm")
        text(
            d,
            407,
            y + 181,
            ["Ticket gates", "Shopping", "Platforms"][i],
            68,
            teal,
            4,
            "lm",
        )
        d.line((81, y + 284, 967, y + 284), "#91a4a3", 7)
    return p


def optic(reduction):
    p, d = ink((1200, 1616), white)
    bg = "#44874a" if reduction else "#435995"
    d.rectangle((11, 14, 1189, 732), bg)
    text(
        d,
        600,
        119,
        "眼とめがねの相談会" if reduction else "駅からはじめる新しい視界",
        76,
        white,
    )
    text(d, 600, 271, "週末のご案内" if reduction else "レンズ交換の季節", 101, white)
    for k in [-1, 1]:
        x = 600 + 235 * k
        d.rounded_rectangle((x - 195, 399, x + 195, 648), 94, white, navy, 18)
        for i in range(6):
            d.arc((x - 157 + 14 * i, 431 + 6 * i, x + 64, 616), 89, 236, "#89b5bd", 5)
    d.line((579, 482, 620, 482), navy, 27)
    d.rounded_rectangle((41, 789, 1158, 952), 19, red)
    text(d, 596, 867, "新しいフレームも入荷しています", 62, white)
    d.rounded_rectangle((41, 983, 1158, 1448), 38, "#90ae53" if not reduction else blue)
    text(d, 601, 1111, "フレームとレンズ", 88, white)
    text(d, 605, 1316, "2 本目から半額" if reduction else "学生割引も", 126, white, 8)
    text(d, 589, 1524, "メガネの森　　北口駅前　　10時から19時まで", 42, navy)
    return p


def berry():
    # 三段のスポンジ、果肉とクリームを個別に重ねる。
    pic, d = ink((1328, 1856), "#634141")
    rng = Random(563)
    for i in range(1300):
        x, y = rng.random() * 1328, rng.random() * 1856
        r = rng.random() * 23 + 1
        d.ellipse(
            (x - r, y - r, x + r, y + r),
            rng.choice(["#744c42", "#604039", "#835b44", "#7a453d"]),
        )
    for x, y, r in [
        (812, 286, 368),
        (462, 893, 361),
        (903, 1343, 257),
        (92, 1569, 194),
    ]:
        d.ellipse((x - r, y - r * 0.369, x + r, y + r * 0.426), navy)
        for j in range(3):
            h = y - (j + 1) * r * 0.174
            a = r * 0.863
            d.rectangle((x - a, h, x + a, h + r * 0.148), "#c88242")
            d.ellipse((x - a, h - r * 0.267, x + a, h + r * 0.333), "#daaa62")
            d.ellipse((x - a, h - r * 0.303, x + a, h + r * 0.286), white)
        for j in range(9):
            a = j * pi * 2 / 9
            u = x + cos(a) * r * 0.631
            v = h + sin(a) * r * 0.229
            d.ellipse(
                (u - 0.147 * r, v - 0.164 * r, u + 0.141 * r, v + 0.108 * r), "#ded0b6"
            )
            d.ellipse((u - r * 0.133, v - r * 0.263, u + r * 0.133, v + r * 0.054), red)
            for k in range(12):
                s = rng.uniform(-r * 0.076, r * 0.076)
                t = rng.uniform(-r * 0.191, -r * 0.01)
                d.ellipse((u + s - 3, v + t - 3, u + s + 3, v + t + 4), "#e9c391")
    text(
        d,
        680,
        611,
        "冬いちごの便り",
        123,
        white,
        6,
        stroke_width=5,
        stroke_fill="#6a313b",
    )
    d.rectangle((26, 1614, 1301, 1828), "#603238")
    text(d, 664, 1682, "冬のおくりもの　12.15 – 25", 77, white)
    text(d, 664, 1782, "洋菓子工房  しろい森", 62, white)
    return pic


def poster(number):
    p = landscape(number + 3, 1248, 1696)
    d = ImageDraw.Draw(p)
    if number == 0:
        d.rectangle((16, 16, 1232, 1680), white)
        d.rectangle((20, 47, 1228, 207), teal)
        text(d, 624, 127, "駅ビルからのお知らせ", 85, white)
        text(d, 624, 315, "館内案内図", 124, red)
        for j in range(3):
            x = 61 + j * 393
            y = 459
            d.rectangle((x, y, x + 346, 1272), "#cad8ce", teal, 7)
            text(d, x + 164, y + 78, f"{j + 2} 階", 69, navy)
            for k in range(12):
                a = x + 36 + 141 * (k % 2)
                b = y + 168 + 95 * (k // 2)
                d.rectangle(
                    (a, b, a + 124, b + 81), [teal, blue, gold, "#7d9fa5"][k % 4]
                )
                text(d, a + 61, b + 44, str(12 * j + k + 1), 42, white)
        text(d, 614, 1428, "店舗と設備のご案内", 91, teal)
        text(d, 622, 1557, "お困りのときは係員にお声がけください", 51, navy)
    else:
        col = [navy, "#936530", teal, red, "#563674"][number]
        d.rectangle((0, 0, 1248, 308), col)
        text(
            d,
            628,
            147,
            ["", "緑の教室", "冬のまち歩き", "星空案内", "音の贈り物"][number],
            143,
            white,
        )
        d.rounded_rectangle((83, 1131, 1165, 1618), 39, white)
        text(d, 624, 1282, "12 月の週末", 107, col)
        text(d, 624, 1467, "三鷹の駅から出かけよう", 74, black)
    return p


def movement(key):
    p, d = ink(
        (640, 640),
        white
        if key == "FloorArrow"
        else navy
        if key.startswith("Press")
        else "#cff0d3",
    )
    if key == "FloorArrow":
        d.ellipse((5, 5, 635, 635), gold, navy, 15)
        arrow(d, 317, 315, 506, "up", navy)
        arrow(d, 317, 315, 434, "up", white)
    else:
        direction = {
            "EmergencyEast": "right",
            "EmergencyWest": "left",
            "PressUp": "up",
            "PressDown": "down",
        }[key]
        arrow(d, 320, 315, 463, direction, white if key.startswith("Press") else teal)
        if not key.startswith("Press"):
            d.rectangle((11, 12, 629, 628), None, teal, 11)
            d.rectangle((266, 495, 352, 598), teal)
    return p


def notice():
    p, d = ink((912, 604), white)
    d.rectangle((10, 10, 901, 593), None, red, 34)
    text(d, 457, 142, "お知らせ", 118, red, 8)
    for j, line in enumerate(
        ["扉の前に立ち止まらず", "お進みください", "ご協力をお願いします"]
    ):
        text(d, 454, 278 + 100 * j, line, 63, black)
    return p


boards = {
    **artwork,
    **{
        f"East{k}": register(
            label(
                "中央線" if k != "12" else "中央・総武線", "発車案内", size=(2688, 912)
            ),
            0.746,
        )
        for k in ("12", "34", "43", "56")
    },
    **{
        k: register(
            lambda k=k: movement(k), 0.72 if k.startswith("Emergency") else 0.156
        )
        for k in (
            "EmergencyEast",
            "EmergencyWest",
            "PressUp",
            "PressDown",
            "FloorArrow",
        )
    },
    "EastClock": register(
        label("時刻", size=(1024, 1024), bg=white, color=black), 0.54
    ),
    "KeepClear": register(notice),
    "Guide": register(lift_map),
    "LiftTitle": register(
        label(
            "エレベーター   Elevator",
            "ゆずり合ってお乗りください",
            size=(3504, 688),
            bg=navy,
        ),
        0.321,
    ),
    "LiftRule": register(lambda: poster(4)),
    "CallUnit": register(label("ご案内", size=(480, 208), bg=white, color=black)),
    "DoorSafety": register(
        label(
            "ドアにご注意ください",
            "Watch the doors",
            size=(974, 352),
            bg=gold,
            color=black,
        )
    ),
    "Indicator": register(label("１   ↑", size=(832, 376), bg=navy, color=gold), 0.641),
    "LensOffer": register(lambda: optic(False), 0.17),
    "HalfPrice": register(lambda: optic(True), 0.181),
    "Berry": register(berry, 0.173),
    "ServiceMap": register(lambda: poster(0), 0.118),
    "ForestClass": register(lambda: poster(1), 0.183),
    "WinterDate": register(lambda: poster(2), 0.193),
    "StarDate": register(lambda: poster(3), 0.159),
    "Extinct": register(
        label("消火器", "Fire Extinguisher", size=(552, 378), color=white, bg=red)
    ),
    "LockerNumber": register(label("使用中", size=(448, 233), bg=white, color=navy)),
    "LockerTop": register(
        label("コインロッカー   Lockers", size=(2672, 332), color=teal, bg=white)
    ),
    "SuperName": register(
        label(
            "QUEEN’S ISETAN",
            size=(3584, 740),
            color=black,
            bg=white,
            ratio=0.648,
            weight=8,
        ),
        0.202,
    ),
    "MallNameEast": register(
        label(
            "atré vie",
            size=(3248, 528),
            color=white,
            bg="#665b54",
            weight=4,
            ratio=0.74,
        ),
        0.817,
    ),
    "Transfer": register(lambda: directions(False), 0.537),
    "ExitGuide": register(lambda: directions(True), 0.511),
}
for number in [1, 3, 5]:
    pair = str(number) + str(number + 1)
    boards["Door" + pair] = register(lambda number=number: way(number, True), 0.571)
    boards["Way" + pair] = register(lambda number=number: way(number, False), 0.458)
    boards["Direction" + pair] = register(
        label(
            "中央・総武線" if number == 1 else "中央線（快速）",
            pair[0] + "・" + pair[1] + " 番線",
            size=(736, 688),
            color=white,
            bg=navy,
        ),
        0.169,
    )
