"""印刷面は図形・文字・乱数で組み立てる。元の場所の写真を読み込まない。"""

from math import cos, pi, sin
from random import Random

from coatings import ink, surface, text
from PIL import Image, ImageDraw

navy = "#293746"
white = "#e1e4df"
black = "#292c32"
gold = "#dfb439"
red = "#ba3b37"
blue = "#37599a"
teal = "#33756c"
orange = "#ce6435"
common = {
    "Alert": surface("paint", "e0bb41", 0.08, 0.31),
    "BlueCloth": surface("silk", "387c8a", 0.02, 0.61),
    "BlueBlack": surface("paint", "3d4657", 0.1, 0.33),
    "Ceil": surface("paint", "cccac2", 0.19, 0.21),
    "Charcoal": surface("drawn", "46474b", 0.6, 0.53),
    "ForestSign": surface("paint", "387251", 0.18, 0.28),
    "GateGlass": surface("glass", "9da8c4", 0.02, 0.118, alpha=0.156),
    "GateSteel": surface("drawn", "b9bab8", 0.86, 0.47),
    "GateStone": surface("granite", "c2bfb3", 0.02, 0.49),
    "Graphite": surface("drawn", "3a3d42", 0.36, 0.37),
    "GroutPanel": surface("porcelain", "aca999", 0.02, 0.47),
    "Ink": surface("rubber", "3f4043", 0.04, 0.55),
    "Kick": surface("drawn", "66665f", 0.69, 0.55),
    "LabelPaper": surface("silk", "d6d5cc", 0, 0.32),
    "Lamp": surface("silk", "deded7", 0, 0.14, emission=[0.98, 0.99, 1]),
    "MarketLight": surface("silk", "dfd9cc", 0, 0.25, emission=[1, 0.895, 0.73]),
    "Mortar": surface("porcelain", "6b685f", 0, 0.48),
    "NameMetal": surface("drawn", "a8acaf", 0.86, 0.39),
    "OakWall": surface("timber", "ceb68e", 0, 0.25),
    "Plaster": surface("porcelain", "d6d2c7", 0, 0.69),
    "Porcelain": surface("porcelain", "d4d4cc", 0.05, 0.28),
    "Scarlet": surface("paint", "ba4542", 0.14, 0.39),
    "Seal": surface("rubber", "3a393c", 0, 0.6),
    "SetGlass": surface("glass", "608197", 0, 0.25, alpha=0.63),
    "Shadow": surface("paint", "494749", 0.06, 0.46),
    "ShopWall": surface("paint", "62646c", 0, 0.55),
    "TactileDot": surface("paint", "d7af4e", 0.06, 0.6),
    "TactileTile": surface("paint", "d0ac50", 0.04, 0.46),
    "TileEdge": surface("porcelain", "887e74", 0.12, 0.49),
}


def arrow(d, x, y, span, direction, fill=black):
    angle = {"left": pi, "right": 0, "up": -pi / 2, "down": pi / 2}[direction]
    a, b = cos(angle), sin(angle)
    points = [
        (-0.47, -0.087),
        (0.126, -0.087),
        (-0.108, -0.336),
        (0.016, -0.458),
        (0.476, 0),
        (0.016, 0.458),
        (-0.108, 0.336),
        (0.126, 0.087),
        (-0.47, 0.087),
    ]
    d.polygon(
        [(x + span * (a * u - b * v), y + span * (a * v + b * u)) for u, v in points],
        fill,
    )


def stock():
    colors = [teal, "#c29463", red, "#4466ad", "#9b4c62", "#875e42"]
    pic, d = ink((1536, 1152), white)
    for i in range(18):
        col = colors[(i + i // 3) % 6]
        x = 256 * (i % 6)
        y = 384 * (i // 6)
        d.rectangle((x, y, x + 255, y + 383), col if i % 2 else "#dbcdab")
        for j in range(9):
            d.line(
                (x + 10, y + 13 + j * 4, x + 246, y + 13 + j * 4),
                white if j % 2 else col,
                2,
            )
        d.rounded_rectangle((x + 16, y + 62, x + 241, y + 317), 18, white, navy, 4)
        text(
            d,
            x + 128,
            y + 102,
            ["薬用", "すっきり", "美　白", "天然水", "麦　茶", "やさい"][i % 6],
            45,
            col,
        )
        for j in range(5):
            d.ellipse(
                (
                    x + 40 + 21 * j,
                    y + 160 + 15 * sin(j),
                    x + 130 + 21 * j,
                    y + 244 + 15 * sin(j),
                ),
                colors[(i + j // 3) % 6],
                white,
                4,
            )
        text(
            d, x + 128, y + 278, ["ALL DAY", "REFRESH", "CLEAN CARE"][i // 6], 24, navy
        )
        d.rectangle((x + 29, y + 340, x + 227, y + 360), navy)
    return pic


def landscape(idx, w=1024, h=1328):
    """空の階調と重なる山の稜線、木々や灯りは掲示ごとに描き分ける。"""
    rng = Random(787 + idx)
    skies = [
        ("#346094", "#c3d3da"),
        ("#5d546e", "#e9b790"),
        ("#334258", "#7c9caa"),
        ("#468a96", "#c5d3b6"),
        ("#b65948", "#e6bd7e"),
    ]
    a, b = skies[idx % len(skies)]
    pic = Image.linear_gradient("L").resize((w, h))
    pic = Image.composite(Image.new("RGB", (w, h), b), Image.new("RGB", (w, h), a), pic)
    d = ImageDraw.Draw(pic)

    def polygon(v, c):
        d.polygon([(int(x * w), int(y * h)) for x, y in v], c)

    x = w * (0.35 + 0.4 * (idx % 2))
    y = h * 0.31
    d.ellipse((x - 0.1 * w, y - 0.1 * w, x + 0.1 * w, y + 0.1 * w), "#e4d0a1")
    for k in range(73):
        v = rng.random() * h * 0.52
        x1 = rng.random() * w
        d.ellipse(
            (x1, v, x1 + rng.random() * w * 0.33, v + 1 + rng.random() * h * 0.005),
            "#c8c6bd" if idx % 3 else "#a7bcd4",
        )
    for k in range(5):
        phase = idx + 1.7 * k
        p = []
        for j in range(361):
            x = j / 360
            t = (
                0.366
                + 0.097 * k
                + 0.074 * sin(4 * x + phase)
                + 0.009 * cos(x * 93 + phase)
                + 0.018 * sin(37 * x + phase)
            )
            p.append((x, t + 0.012 * rng.random()))
        polygon(
            [*p, (1, 1), (0, 1)],
            ["#a3acb6", "#7f949f", "#547986", "#48645e", "#354943"][k],
        )
        if k > 1:
            for j in range(300):
                x, y = rng.choice(p)
                r = 0.01 + 0.016 * rng.random()
                polygon(
                    [(x - r * 0.33, y + 0.02), (x, y - r), (x + r * 0.33, y + 0.02)],
                    rng.choice(["#3d544d", "#537169", "#506b56"]),
                )
    if idx % 3:
        for j in range(64):
            x = w * rng.random()
            hh = rng.random() * h * 0.194
            ww = w * (0.018 + 0.067 * rng.random())
            y = h * 0.812 - hh
            d.rectangle(
                (x, y, x + ww, h * 0.824), rng.choice(["#535453", "#705f53", "#3f4a52"])
            )
            for u in range(5):
                for v in range(int(hh / 16)):
                    left = x + u * ww / 5
                    d.rectangle(
                        (left, y + 5 + 16 * v, left + 0.106 * ww, y + 10 + 16 * v),
                        rng.choice(["#dfae76", navy, "#e4c697"]),
                    )
    else:
        polygon([(0, 0.812), (0.634, 0.652), (1, 0.74), (1, 1), (0, 1)], "#658e83")
    for j in range(860):
        x, y = w * rng.random(), h * (0.807 + 0.193 * rng.random())
        d.line(
            (x, y, x + 0.057 * w * rng.random(), y),
            rng.choice(["#68888a", "#c6cba6", "#648c9a", "#c39363"]),
            rng.randrange(1, 5),
        )
    return pic


def flier(index):
    pic = landscape(index, 448, 704)
    d = ImageDraw.Draw(pic)
    d.rectangle((0, 567, 448, 704), white)
    word = [
        "渓谷",
        "山歩き",
        "ひと駅先",
        "空と海",
        "工芸市",
        "列車の旅",
        "高原",
        "文　学",
    ][index % 8]
    text(d, 224, 117, word, 69, white, 8)
    text(d, 224, 193, "沿線の小さな旅", 34, white)
    text(d, 224, 607, "12.14  −  2.28", 36, navy)
    text(d, 224, 663, "駅からはじまる休日", 28, teal, 4)
    return pic


def flyers():
    pic = Image.new("RGB", (1792, 1408))
    for i in range(8):
        pic.paste(flier(i), ((i % 4) * 448, (i // 4) * 704))
    return pic


def umbrellas(top=False):
    pic, d = ink((1024, 336), blue if top else gold)
    text(
        d,
        512,
        90,
        "雨の日の貸し傘" if top else "一日  150円",
        97,
        white if top else black,
    )
    text(
        d,
        512,
        234,
        "駅で借りて 駅で返す" if top else "ご利用方法はこちらから",
        59,
        white if top else navy,
        4,
    )
    return pic


def register(fn, emit=0):
    return fn, {"emission": [emit] * 3} if emit else {}


def label(
    caption, sub=None, *, color=white, bg=navy, size=(1024, 256), ratio=0.54, weight=6
):
    def draw():
        w, h = size
        pic, d = ink(size, bg)
        scale = min(int(h * ratio), int(w * 0.89 / len(caption)))
        text(d, w * 0.5, h * (0.36 if sub else 0.5), caption, scale, color, weight)
        if sub:
            text(
                d,
                w * 0.5,
                h * 0.773,
                sub,
                min(int(h * 0.219), int(w * 1.5 / len(sub))),
                color,
                4,
            )
        return pic

    return draw


def network(width=4096, height=2048, tall=False):
    pic, d = ink((width, height), white)
    rng = Random(7279)

    def pt(x, y):
        return int(x * width), int(y * height)

    text(
        d,
        width * 0.5,
        height * 0.065,
        "三鷹駅周辺のご案内" if tall else "近距離きっぷ　きっぷ運賃表",
        int(min(height * 0.072, width * 0.066)),
        navy,
    )
    if tall:
        for i in range(220):
            x, y = rng.uniform(0.09, 0.91), rng.uniform(0.14, 0.89)
            d.rectangle(
                (*pt(x, y), *pt(x + 0.044, y + 0.024)),
                rng.choice(["#c4cdc8", "#8eaf99", "#b6c6ba", "#dbccc1"]),
            )
        for i in range(9):
            d.line([pt(0.04, 0.18 + 0.081 * i), pt(0.928, 0.19 + 0.085 * i)], navy, 4)
        for i in range(8):
            d.line(
                [pt(0.08 + 0.121 * i, 0.142), pt(0.078 + 0.123 * i, 0.91)], "#668eab", 6
            )
        for i, t in enumerate(
            ["三鷹駅", "北口", "南口", "市役所", "五日市街道", "井の頭公園", "中央通り"]
        ):
            x, y = pt(0.235 + 0.37 * (i % 2), 0.283 + 0.14 * (i // 2))
            text(d, x, y, t, 49, navy, 6, stroke_width=6, stroke_fill=white)
    else:
        for j in range(7):
            path = []
            for i in range(18):
                x = 0.053 + 0.052 * i
                y = 0.211 + 0.093 * j + 0.023 * sin(j + 2 * i)
                path.append(pt(x, y))
            d.line(
                path,
                [red, blue, teal, orange, "#82464d", "#499755", "#98923d"][j],
                int(height * 0.009),
            )
            for i, (x, y) in enumerate(path):
                r = int(height * 0.007)
                d.ellipse((x - r, y - r, x + r, y + r), white, navy, 3)
                text(
                    d,
                    x,
                    y - int(height * 0.025),
                    str(150 + 20 * abs(i - 7)),
                    int(height * 0.017),
                    black,
                )
            if j == 3:
                for i, stop in enumerate(
                    [
                        "青梅",
                        "立川",
                        "国立",
                        "国分寺",
                        "武蔵小金井",
                        "東小金井",
                        "武蔵境",
                        "三鷹",
                        "吉祥寺",
                        "西荻窪",
                        "荻窪",
                        "中野",
                        "新宿",
                        "四ツ谷",
                        "御茶ノ水",
                        "神田",
                        "東京",
                        "品川",
                    ]
                ):
                    x, y = path[i]
                    text(
                        d,
                        x,
                        y + int(height * 0.024),
                        stop,
                        int(min(width * 0.0084, height * 0.022)),
                        black,
                    )
    d.rectangle((*pt(0.04, 0.94), *pt(0.96, 0.97)), teal)
    return pic


artwork = {
    "Flyers": register(flyers),
    "Goods": register(stock),
    "Umbrellas": register(umbrellas),
    "UmbrellaTop": register(lambda: umbrellas(True)),
}
