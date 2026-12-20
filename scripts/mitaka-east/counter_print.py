"""パン屋の値札、包装紙、宣伝を文字と図形で描く。"""

from random import Random

from coatings import ink, text
from paper import black, blue, gold, label, navy, register, teal, white

cream = "#e5deca"
amber = "#bd7036"
claret = "#922f3e"
apricot = "#e4ac75"
kelp = "#464638"
jade = "#45776c"
honey = "#e2bf73"
cocoa = "#653f35"
muted = "#716c65"

# 透明なホルダーの中に入れる札は一枚にまとめる。
goods = (
    (
        ("焼きたてミニクロワッサン", 216),
        ("チョコクロワッサン", 268),
        ("窯焼きスイートポテト", 305),
        ("りんごの焼き菓子", 312),
    ),
)


def tags():
    pic, d = ink((2048, 256), white)
    for row, items in enumerate(goods):
        color = claret
        for col, (name, cost) in enumerate(items):
            x, y = 512 * col, 256 * row
            d.rectangle(
                (x + 5, y + 5, x + 506, y + 250),
                cream if row in (0, 3) else white,
                color,
                5,
            )
            d.rectangle((x + 6, y + 6, x + 505, y + 54), color)
            text(d, x + 249, y + 30, "量り売り   100g", 28, white, 6)
            text(d, x + 256, y + 104, name, min(47, 439 // len(name)), black, 7)
            text(d, x + 219, y + 193, f"{cost:,}", 87, claret if col % 2 else color, 8)
            text(d, x + 378, y + 200, "円（税込）", 29, black)
            d.line((x + 24, y + 141, x + 487, y + 141), muted, 2)
    return pic


def ticket():
    p, d = ink((988, 608), white)
    text(d, 490, 65, "季節のおすすめ  お持ち帰り用", 48, black, 6)
    d.rectangle((31, 112, 949, 128), black)
    for i, line in enumerate(
        (
            "直射日光・高温多湿を避けて保存してください。",
            "お買い上げ後はお早めにお召し上がりください。",
            "原材料に含まれるものは、棚の表示をご確認ください。",
        )
    ):
        text(d, 488, 172 + 62 * i, line, 31, black, 4)
    rng = Random(132)
    x = 56
    while x < 551:
        w = rng.choice([3, 8, 12])
        d.rectangle((x, 360, x + w, 522 - (x % 4) * 7), black)
        x += w + rng.choice([3, 7, 9])
    text(d, 294, 561, "0  918642  017289", 39, black, 4)
    text(d, 745, 383, "保存方法", 51, black)
    text(d, 754, 481, "要冷蔵", 96, claret)
    return p


def baked():
    p, d = ink((1088, 1504), cream)
    d.rectangle((0, 0, 1088, 311), claret)
    text(d, 550, 113, "焼きあがりました", 104, cream)
    text(d, 545, 240, "FROM THE OVEN", 58, honey, 5)
    for i in range(3):
        x = 288 + 233 * i
        y = 571 + i * 143
        for a in range(-4, 5):
            u = x + a * 59
            v = y + a * a * 8
            r = 127 - abs(a) * 16
            d.ellipse((u - 75, v - r, u + 71, v + r), amber, cocoa, 5)
            d.arc((u - 52, v - r + 9, u + 53, v + r - 17), 207, 306, honey, 13)
            d.arc((u - 41, v - r + 23, u + 51, v + r - 21), 49, 124, apricot, 9)
    text(d, 544, 1179, "ミニクロワッサン", 98, cocoa)
    text(d, 544, 1304, "100 g    216 円（税込）", 78, claret)
    d.line((78, 1389, 1010, 1389), claret, 7)
    text(d, 545, 1458, "量り売りでお好きな数をどうぞ", 43, black)
    return p


def wrappers():
    p, d = ink((1536, 768), cream)
    for i in range(6):
        x, y = 512 * (i % 3), 384 * (i // 3)
        col = [jade, claret, cocoa, "#995135", blue, amber][i]
        d.rectangle((x, y, x + 511, y + 383), col)
        d.rectangle((x + 13, y + 13, x + 498, y + 370), None, cream, 6)
        text(
            d,
            x + 257,
            y + 114,
            ["バター", "林檎", "珈琲", "生姜", "しお", "蜂蜜"][i],
            97,
            cream,
            7,
        )
        text(
            d,
            x + 254,
            y + 243,
            ["BUTTER", "APPLE", "COFFEE", "GINGER", "SEA SALT", "HONEY"][i],
            64,
            honey,
        )
        for j in range(10):
            u = x + 76 + 40 * j
            d.ellipse((u - 6, y + 320, u + 6, y + 332), honey)
    return p


def point():
    p, d = ink((1024, 744), navy)
    d.rectangle((0, 0, 1024, 97), teal)
    text(d, 498, 50, "お支払い方法", 69, white, 6)
    text(d, 511, 189, "お買い上げ合計", 67, white)
    text(d, 517, 319, "1,296 円", 135, gold)
    for i in range(3):
        x = 48 + 321 * i
        d.rounded_rectangle((x, 426, x + 285, 676), 27, white)
        text(d, x + 141, 497, ["現金", "カード", "交通系"][i], 67, black, 6)
        text(d, x + 144, 596, ["CASH", "CARD", "IC"][i], 47, teal)
    return p


prints = {
    "TagBook": register(tags, 0.093),
    "ChilledSeal": register(ticket),
    "Wrapping": register(wrappers),
    "BakedToday": register(baked, 0.158),
    "Payment": register(point, 0.467),
    "MiniSign": register(
        label("Mini One", size=(1248, 1248), bg=claret, color=cream, weight=7), 0.513
    ),
    "BakerName": register(
        label(
            "Mini One", size=(3200, 832), bg=white, color=claret, weight=7, ratio=0.798
        ),
        0.195,
    ),
    "LoafName": register(
        label(
            "Mini One", size=(3088, 688), bg=claret, color=cream, weight=6, ratio=0.687
        ),
        0.463,
    ),
    "Queue": register(
        label(
            "こちらからお並びください",
            "Please line up here",
            size=(1264, 548),
            bg=teal,
            color=white,
            weight=6,
        ),
        0.128,
    ),
    "Certificate": register(
        label(
            "衛生管理表",
            "責任者が毎日点検しています",
            size=(992, 672),
            bg=white,
            color=navy,
        ),
        0.051,
    ),
}
