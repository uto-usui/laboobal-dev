"""壁面の案内、飲み物の掲示と、戸口から見える木や布の質感。"""

import json
import sys
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
from coatings import build, ink, surface, text, textures, woven

work = Path(".work/cafe")
ivory = "#e6e1d4"
pale = "#e0e6e8"
forest = "#336448"
jade = "#357456"
cocoa = "#583b35"
navy = "#354361"
blue = "#446699"
gold = "#d6a262"
rose = "#a03c47"
inkstone = "#37383c"
palette = {}


def family(texture, swatches, metal=0, strength=0.41, **props):
    for name, colour in swatches.items():
        palette[name] = surface(texture, colour, metal, strength, **props)


family(
    "porcelain",
    {
        "Lime": "d7cdc1",
        "Travertine": "dbccae",
        "Portal": "c8b39b",
        "Quartz": "cdc0ab",
        "Pastel": "ae8983",
        "China": "e1dacd",
    },
)
family(
    "paint",
    {
        "White": "dcdcdc",
        "Paper": "d5c6aa",
        "Hydrant": "d5d0bc",
        "Emerald": "387658",
        "Moss": "39533b",
        "Cream": "dec79a",
        "Orange": "ba463b",
        "Whip": "e3d7bf",
        "Caramel": "c07a39",
        "Latte": "b78546",
        "Head": "dfcda3",
    },
)
family(
    "drawn",
    {
        "Iron": "3b393a",
        "Brass": "b59361",
        "Stainless": "aaa69d",
        "Polish": "c3c3c9",
        "Graphite": "46484b",
    },
    0.842,
    0.39,
)
family(
    "glass", {"Cacao": "945037", "Ganache": "5f3535", "DarkChoc": "4b3334"}, 0.09, 0.21
)
family(
    "rubber",
    {
        "Seal": "3c3837",
        "Ink": "34383b",
        "Rubber": "3a3937",
        "Roaster": "815538",
        "Carbon": "423d3d",
    },
    0.053,
    0.31,
)
family(
    "timber",
    {
        "Oak": "af7547",
        "Walnut": "604334",
        "Beech": "926039",
        "Honey": "ce995f",
        "Cork": "906745",
        "Canopy": "b88556",
    },
    0,
    0.49,
)
family("woven", {"Piping": "6d4c3f", "Hide": "9d6344"}, 0, 0.382, density=4490)
palette["FloorOak"] = surface("flooroak", "765239", 0, 0.48, density=2048)
palette["Leaf"] = surface("leaf", "dcdcdc", 0, 0.635, density=512)
palette["Needle"] = surface("porcelain", "3f533d", 0, 0.87)
textures.FINISHES["leaf"] = (0.482, 512)
for name, tint, amount in [
    ("Window", "9bbcbb", 0.146),
    ("BookGlass", "b1c4ce", 0.105),
    ("BannerFilm", "d2ced5", 0.086),
    ("BeverageGlass", "d2d6d6", 0.16),
]:
    palette[name] = surface("glass", tint, 0, 0.097, alpha=amount)
for name, tint, emission in [
    ("Milk", "dcd5c1", [0.924, 0.801, 0.596]),
    ("PanelLight", "dcd6c8", [0.831, 0.747, 0.648]),
    ("Cove", "dfbf87", [0.968, 0.709, 0.338]),
    ("Green", "50ba7e", [0.27, 1, 0.4]),
    ("Ruby", "cf3534", [1, 0.1, 0.14]),
    ("Lamp", "d9d7d3", [1, 0.921, 0.752]),
    ("MallName", "dcdce1", [0.831, 0.968, 1]),
]:
    palette[name] = surface("silk", tint, 0, 0.149, emission=emission)


def wooden_floor():
    # 大きな床面に細かな杢目を繰り返す。遮蔽だけは床全体の座標を使う。
    rgb, normal, orm = textures.make("timber")
    h, w = orm.shape[:2]
    shade = np.ones((h, w))
    for x, z, r, s in json.loads((work / "contacts.json").read_text()):
        diameter = max(r, s) * 3.5
        lo, hi = (
            max(0, int((x - diameter) / 12 * w)),
            min(w, int((x + diameter) / 12 * w) + 1),
        )
        top, bottom = (
            max(0, int((z - diameter) / 8 * h)),
            min(h, int((z + diameter) / 8 * h) + 1),
        )
        u = (np.arange(lo, hi) + 0.5) * 12 / w - x
        v = (np.arange(top, bottom) + 0.5) * 8 / h - z
        d = np.hypot(u[None, :], v[:, None])
        ring = np.exp(-((np.maximum(0, d - r) / (0.069 if r > 0.08 else 0.021)) ** 2))
        a = 0.28 if r == 0.127 else 0.67
        shade[top:bottom, lo:hi] *= (1 - a * ring) * (
            1 - 0.294 * np.exp(-((d / s) ** 2))
        )
    orm[..., 0] = shade * 255
    return rgb, normal, orm


def bird(d, x, y, r, frame=True):
    def circle(cx, cy, r, c):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=c)

    def p(u, v):
        return x + u * r, y + v * r

    def path(points, c=ivory):
        d.polygon([p(a, b) for a, b in points], fill=c)

    if frame:
        for radius, col in [
            (1, forest),
            (0.963, ivory),
            (0.946, forest),
            (0.697, ivory),
            (0.676, forest),
        ]:
            circle(x, y, radius * r, col)
    # 枝から飛び立つ燕。羽の隙間に細い地色を残す。
    path(
        [
            (-0.598, -0.365),
            (-0.296, -0.271),
            (-0.102, -0.311),
            (0.078, -0.173),
            (0.253, -0.277),
            (0.432, -0.259),
            (0.618, -0.141),
            (0.434, -0.11),
            (0.289, 0.031),
            (0.078, 0.08),
            (-0.189, 0.073),
            (-0.451, 0.267),
            (-0.393, 0.014),
            (-0.612, 0.011),
            (-0.303, -0.108),
            (-0.481, -0.219),
        ]
    )
    path([(-0.249, -0.153), (-0.176, -0.618), (-0.071, -0.503), (0.171, -0.081)])
    path([(-0.163, -0.098), (-0.494, -0.24), (-0.248, -0.049)], forest)
    path(
        [
            (-0.276, -0.007),
            (-0.121, -0.069),
            (0.07, -0.028),
            (0.167, -0.046),
            (0.013, 0.067),
        ],
        gold,
    )
    circle(*p(0.363, -0.183), 0.027 * r, forest)
    prior = None
    for k in range(21):
        a = (k - 10) * 0.095
        q = p(0.569 * sin(a), 0.477 * cos(a))
        if prior is not None:
            d.line((prior, q), ivory, int(0.017 * r))
        prior = q
        if k % 2:
            for sign in [-1, 1]:
                x0 = 0.569 * sin(a)
                y0 = 0.477 * cos(a)
                theta = -a + sign * 0.623
                path(
                    [
                        (x0, y0),
                        (x0 + 0.036, 0.043 * sign + y0),
                        (x0 + 0.124 * cos(theta), y0 + 0.124 * sin(theta)),
                        (x0 + 0.061, y0 + 0.017 * sign),
                    ],
                    ivory,
                )
    for sign in [-1, 1]:
        circle(*p(0.266 * sign, 0.282), 0.044 * r, gold)


def sign(key):
    if key == "Swallow":
        pic, d = ink((1344, 1344), forest)
        bird(d, 672, 672, 671)
        for j, title in [(1, "KOGANE  TSUBAME"), (-1, "COFFEE  ROASTERY")]:
            for k, ch in enumerate(title):
                a = (k - (len(title) - 1) * 0.5) * 2.66 / len(title)
                layer = Image.new("RGBA", (164, 164))
                text(ImageDraw.Draw(layer), 82, 82, ch, 82, ivory, "Georgia Bold")
                layer = layer.rotate(-a * j * 180 / pi, Image.Resampling.BICUBIC)
                pic.paste(
                    layer,
                    (round(590 + 553 * sin(a)), round(590 - j * 553 * cos(a))),
                    layer,
                )
        for k in (-1, 1):
            d.regular_polygon((672 + 554 * k, 672, 31), 6, 0, gold)
        return pic
    if key == "CacaoPoster":
        w, h = 1136, 2560
        y, x = np.mgrid[:h, :w]
        u = np.clip(y / (h * 0.94) + 0.04 * np.sin(11 * x / w), 0, 1)
        data = (
            np.array([220, 193, 175])
            + (np.array([148, 48, 43]) - [220, 193, 175]) * u[..., None]
        )
        data += np.random.default_rng(381).normal(0, 2.1, (h, w, 1))
        pic = Image.fromarray(np.uint8(np.clip(data, 0, 255)))
        layer = Image.open(work / "drinks.png").convert("RGBA")
        layer = layer.crop(layer.getbbox())
        # クリームのひだを印刷の白の上限に合わせる。
        rgba = np.array(layer)
        rgba[..., :3] = np.uint8(
            np.interp(rgba[..., :3], [0, 73, 137, 224, 255], [53, 69, 117, 181, 208])
        )
        layer = Image.fromarray(rgba)
        layer = layer.resize(
            (round(1786 * layer.width / layer.height), 1786), Image.Resampling.LANCZOS
        )
        pos = (round((w - layer.width) * 0.5), 146)
        shadow = Image.new("L", (w, h))
        shadow.paste(layer.getchannel("A"), (pos[0] + 33, pos[1] + 55))
        pic.paste(
            "#512624",
            (0, 0, w, h),
            shadow.filter(ImageFilter.GaussianBlur(35)).point(
                lambda t: round(t * 0.51)
            ),
        )
        pic.paste(layer, pos, layer.getchannel("A"))
        d = ImageDraw.Draw(pic)
        bird(d, 699, 1453, 146)
        text(d, w / 2, 78, "K O G A N E    T S U B A M E", 53, cocoa, "Georgia Bold")
        text(d, w / 2, 2013, "冬のダブルショコラ", 91, ivory, 8)
        text(d, w / 2, 2153, "DOUBLE", 153, ivory, "Georgia Bold")
        text(d, w / 2, 2304, "CACAO", 165, ivory, "Georgia Bold")
        text(d, w / 2, 2466, "I C E   /   H O T　　 ¥ 680", 57, ivory, 6)
        return pic
    if key == "Beans":
        pic, d = ink((928, 2024), cocoa)
        bird(d, 464, 536, 378)
        text(d, 464, 1111, "こがね燕", 144, ivory, 8)
        text(d, 464, 1338, "COFFEE", 134, gold, "Georgia Bold")
        text(d, 464, 1563, "街角の焙煎店", 82, ivory)
        d.line((85, 1739, 843, 1739), gold, 7)
        text(d, 464, 1856, "季節の一杯をどうぞ", 67, ivory)
        return pic
    if key == "Seat":
        pic, d = ink((1136, 2048), ivory)
        d.rectangle((0, 0, 1135, 283), forest)
        text(d, 568, 126, "KOGANE TSUBAME", 93, pale, "Georgia Bold")
        text(d, 568, 224, "こがね燕　珈琲店", 53, pale)
        text(d, 568, 438, "店内をご利用のお客さまへ", 72, forest, 8)
        for j, (message, en) in enumerate(
            [
                ("お席を先にお取りください", "Find your seat first"),
                ("カウンターでご注文ください", "Order at the counter"),
                ("返却台をご利用ください", "Return your tray here"),
            ]
        ):
            y = 634 + 373 * j
            d.rounded_rectangle((53, y, 1083, y + 296), 38, "#d1d9c9")
            d.ellipse((88, y + 66, 254, y + 232), forest)
            text(d, 171, y + 149, str(j + 1), 102, pale, 8)
            text(d, 671, y + 99, message, 54, inkstone, 6)
            text(d, 671, y + 191, en, 42, forest, 4)
        d.rectangle((0, 1829, 1135, 2048), forest)
        text(d, 568, 1938, "OPEN    7:00  —  21:30", 67, pale)
        return pic
    raise ValueError(key)


def notices(key):
    if key == "Guide":
        pic, d = ink((1344, 2496), "#b0c4db")
        d.rectangle((5, 12, 1337, 2473), None, navy, 13)
        d.rectangle((23, 62, 1320, 219), navy)
        text(d, 664, 137, "FLOOR GUIDE   /   館内のご案内", 69, pale)
        for j, (floor, group) in enumerate(
            [
                ("4F", "レストランと書籍"),
                ("3F", "お弁当とおやつ"),
                ("2F", "暮らしと雑貨"),
                ("1F", "食料品と花"),
            ]
        ):
            y = 245 + j * 533
            d.rectangle((46, y, 1304, y + 497), "#c5d1e0", navy, 4)
            d.rectangle((46, y, 251, y + 149), blue)
            text(d, 150, y + 75, floor, 99, pale, 8)
            text(d, 301, y + 71, group, 61, navy, 6, "lm")
            for k in range(6):
                x = 68 + 202 * k
                col = [cocoa, forest, rose, blue, navy, inkstone][(k + j) % 6]
                d.rectangle((x, y + 167, x + 191, y + 471), None, blue, 3)
                d.rectangle((x + 7, y + 174, x + 184, y + 316), col)
                text(
                    d,
                    x + 95,
                    y + 247,
                    ["しおり", "HANA", "るり", "こがね燕", "麦の実", "森の巣"][
                        (j + k * 5) % 6
                    ],
                    39,
                    ivory,
                    6,
                )
                text(d, x + 95, y + 363, "10時〜21時", 27, navy)
                text(d, x + 95, y + 423, "店舗のご案内", 24, navy)
        for j in range(21):
            d.line((45 + 61 * j, 2428, 75 + 61 * j, 2396, 106 + 61 * j, 2428), blue, 8)
        return pic
    if key == "Flyers":
        pic, d = ink((1720, 688), pale)
        for j, headline in enumerate(
            ("日々の花", "絵本の森", "楽市", "おやつ", "とりどり")
        ):
            x = 344 * j
            col = [rose, forest, cocoa, blue, navy][j]
            d.rectangle(
                (x + 5, 4, x + 339, 683),
                [gold, ivory, "#7a9fc1", gold, ivory][j],
                col,
                5,
            )
            text(d, x + 173, 84, headline, 68, col, 8)
            for k in range(11):
                u = x + 171 + 78 * cos(k * 2.398)
                v = 302 + 69 * sin(k * 2.398)
                d.ellipse(
                    (u - 35, v - 35, u + 35, v + 35), [col, rose, jade, ivory][k % 4]
                )
            text(d, x + 171, 514, "今月の特集", 45, col, 8)
            text(d, x + 171, 602, "駅前通り　広場", 32, navy)
        return pic
    if key in ["GateNotice", "AtriumNotice"]:
        pic, d = ink((808, 1398 if key == "AtriumNotice" else 1024), ivory)
        d.rectangle((34, 39, 775, 181), rose)
        text(d, 406, 112, "お出かけの前に", 77, pale)
        text(d, 402, 335, "IC カード専用", 99, cocoa, 8)
        for i in range(7):
            d.rectangle((113, 464 + i * 62, 696 - i % 3 * 41, 477 + i * 62), cocoa)
        d.rectangle((33, pic.height - 120, 776, pic.height - 43), navy)
        text(d, 404, pic.height - 80, "お手元のカードをご確認ください", 36, pale)
        return pic
    if key == "Tag":
        pic, d = ink((336, 496), ivory)
        bird(d, 168, 172, 113)
        text(d, 168, 342, "こがね燕", 57, cocoa, 8)
        text(d, 168, 423, "深煎りブレンド", 36, rose)
        return pic
    if key in ("Fire", "Alarm"):
        pic, d = ink((851, 240), ivory)
        if key == "Alarm":
            d.rectangle((11, 11, 840, 229), forest)
            text(d, 424, 121, "消火設備", 146, ivory)
        else:
            text(d, 425, 126, "消　火　栓", 128, rose, 6)
        return pic
    raise KeyError(key)


def menu(key):
    k = ["Coffee", "MilkMenu", "BakeMenu"].index(key)
    pic, d = ink((2304, 1412), inkstone)
    d.rectangle((27, 26, 2277, 1385), None, gold, 7)
    text(
        d, 1152, 178, ["COFFEE", "TEA & MILK", "BAKERY"][k], 127, ivory, "Georgia Bold"
    )
    rows = [
        [
            "本日のブレンド",
            "カフェラテ",
            "キャラメルマキアート",
            "ダブルショコラ",
            "カプチーノ",
            "エスプレッソ",
        ],
        ["紅茶", "苺ミルク", "ほうじ茶ラテ", "黒糖ミルク", "抹茶ラテ", "柚子のソーダ"],
        [
            "ハムのサンドイッチ",
            "塩バターロール",
            "チョコレートのパイ",
            "カカオスコーン",
            "ミルクパン",
            "チーズケーキ",
        ],
    ][k]
    for i, name in enumerate(rows):
        y = 389 + 155 * i
        d.line((122, y + 77, 2181, y + 77), gold, 3)
        text(d, 133, y, name, 89, ivory, 5, "lm")
        text(d, 1967, y, "¥ " + str([460, 540, 580, 680, 540, 410][i]), 88, pale)
    return pic


art = {}
for fn, keys in [
    (notices, "Guide Flyers GateNotice AtriumNotice Tag Fire Alarm"),
    (sign, "Swallow CacaoPoster Beans Seat"),
    (menu, "Coffee MilkMenu BakeMenu"),
]:
    for key in keys.split():
        props = {"range": (54, 214)}
        if fn == menu:
            props["emission"] = [0.255, 0.193, 0.139]
        if key == "Guide":
            props["emission"] = [0.425, 0.525, 0.671]
        if key == "Swallow":
            props["emission"] = [0.284, 0.497, 0.324]
        if key == "CacaoPoster":
            props["range"] = (61, 207)
        art[key] = (lambda key=key, fn=fn: fn(key), props)
build("cafe", palette, art, {"woven": woven, "flooroak": wooden_floor})
