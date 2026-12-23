"""缶やボトルの品名、値札と自販機のパネルを描く。"""

from math import cos, sin
from random import Random

from coatings import ink, surface, text
from paper import black, blue, gold, label, navy, red, register, teal, white


def wrap(i):
    colors = [
        "#3072ad",
        "#388553",
        "#be7842",
        "#a54147",
        "#578b9b",
        "#3b3835",
        "#ab633a",
        "#643f61",
    ]
    name = ["源の水", "緑 茶", "麦の香", "林 檎", "炭 酸", "珈 琲", "カフェ", "ミルク"][
        i
    ]
    hue = colors[i]
    p, d = ink((640, 368), hue)
    for j in range(7):
        y = 53 * j
        d.line([(x, y + 16 * sin(x * 0.034 + j)) for x in range(640)], white, 2)
    for x in range(19, 135, 5):
        d.rectangle((x, 127, x + (x % 3), 232), white)
    d.rounded_rectangle((219, 34, 419, 328), 38, white)
    for j, c in enumerate(name):
        text(d, 319, 88 + 89 * j, c, 74, hue, 8)
    text(d, 116, 298, "MITAKA", 28, white)
    for t in range(9):
        d.line((483, 62 + t * 27, 603, 62 + t * 27), white, 6)
    return p


def water():
    pic, d = ink((1088, 1120), "#b6d0dd")
    for i in range(7):
        pts = [
            (x, round(501 + i * 68 + 123 * cos(x * 0.0045 + i * 0.45)))
            for x in range(1088)
        ]
        d.polygon(
            [(0, 1119), *pts, (1087, 1119)],
            ["#92c6d5", "#77b9d0", "#569dc6", "#3183ad", "#365d8e", "#304875", navy][i],
        )
    text(d, 541, 176, "みたかの水", 151, blue)
    text(d, 545, 326, "Fresh from the hills", 61, navy, 4)
    rng = Random(73)
    for i in range(83):
        x, y = rng.randrange(1088), rng.randrange(350, 1095)
        r = rng.randint(3, 18)
        d.ellipse((x - r, y - r, x + r, y + r), None, white, 3)
    return pic


def tea():
    pic, d = ink((1536, 464), "#a74238")
    for side in (0, 1):
        for k in range(7):
            x = 28 + side * 1240 + k * 37
            y = 232 + 72 * sin(1.91 * k)
            d.rounded_rectangle(
                (x, y - 98, x + 53, y + 106), 15, [gold, white, teal][k % 3]
            )
            d.rectangle((x + 12, y - 121, x + 41, y - 89), gold)
    text(d, 772, 168, "季節のひとやすみ", 111, white)
    text(d, 770, 332, "温かいお茶と、深煎り珈琲", 54, gold)
    return pic


finishes = {
    "Mist": surface("glass", "9bbfaa", 0.21, 0.233),
    "Jade": surface("paint", "468350", 0.04, 0.32),
    "Matcha": surface("glass", "66804b", 0.08, 0.39),
    "HoneyTea": surface("glass", "985632", 0.07, 0.32),
    "Cider": surface("glass", "a9c2d3", 0.1, 0.289),
    "DrinksLED": surface("glass", "d5dee2", 0.17, 0.19, emission=[0.521, 0.61, 0.94]),
    "VendGlass": surface("glass", "a7b5c4", 0.07, 0.147, alpha=0.49),
    "IceCase": surface("silk", "cad3d8", 0.09, 0.37, emission=[1.13, 1.2, 1.271]),
    "SignalRed": surface("paint", "be4243", 0.11, 0.42),
}
art = {
    **{
        f"Drink{i}": (
            lambda i=i: wrap(i),
            {"emission": [0.55, 0.56, 0.65], "range": (56, 200)},
        )
        for i in range(8)
    },
    "Water": register(water, 0.24),
    "NewTea": register(tea, 0.644),
    "WarmPrice": register(label("温　160円", size=(224, 80), bg=red), 0.53),
    "IcePrice": register(label("冷　150円", size=(224, 80), bg=blue), 0.47),
    "VendName": register(
        label("清　泉", "CLEAR WATER", size=(896, 320), bg=white, color=teal)
    ),
    "Service": register(
        label("お問い合わせ", "飲料販売機", size=(512, 320), bg=white, color=black)
    ),
    "Payment": register(label("IC", "タッチ", size=(480, 448), bg=blue), 0.671),
    "Money": register(label("千円", "お札", size=(384, 240), bg=black)),
}
