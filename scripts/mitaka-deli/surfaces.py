"""野菜の葉脈と量り売りの札。料理の名前、金額、催しはこの陳列のための作例。"""

import json
import sys
from math import cos, pi, sin
from pathlib import Path

import numpy as np

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
from coatings import build, crust, ink, surface, text, textures

palette = {"Linen": surface("silk", "bccd54", 0, 0.553, density=3440)}
white = "#e5e3d8"
pink = "#d5a493"
green = "#417046"
sage = "#819946"
apple = "#a4ad4c"
red = "#ae3a42"
amber = "#d8993c"
dark = "#383c43"
blue = "#466483"
lettuce = "#739951"


def family(kind, swatches, metal=0, relief=0.38, **kw):
    for name, col in swatches.items():
        palette[name] = surface(kind, col, metal, relief, **kw)


family(
    "paint",
    {
        "Blush": "d9cbbf",
        "Bone": "c6b6a8",
        "Bakelite": "7b5346",
        "Cream": "e0d6c9",
        "White": "dddad8",
        "Matte": "aaa59e",
        "Paper": "d7cbc7",
        "Forest": "3b7948",
        "LimeGreen": "87ab3d",
        "Sill": "cbb8ac",
        "Pearl": "dcd7d3",
        "Corner": "b34e47",
        "Tub": "cbc3b4",
        "Gypsum": "ddd8d4",
    },
)
family("timber", {"OakTip": "754834", "Maple": "b57549", "Walnut": "573637"})
family(
    "drawn",
    {
        "Polish": "d1ceca",
        "Stainless": "bdbdc1",
        "Brushed": "bdb3ae",
        "Mosaic": "d2e1d4",
        "Mirror": "99b4b3",
    },
    0.854,
    0.376,
)
family(
    "rubber",
    {
        "Carbon": "3c3a3e",
        "Shade": "4d4645",
        "Rubber": "36363a",
        "Seal": "414036",
        "Ink": "38363d",
        "Gasket": "34353a",
    },
)
family(
    "porcelain",
    {
        "China": "dadad0",
        "Porcelain": "dbd9d2",
        "TrayBlack": "393a3d",
        "Grout": "70615a",
        "Travertine": "cbbaa8",
        "Terracotta": "a47153",
    },
)
family(
    "greens",
    {
        "Frisee": "89b141",
        "Romaine": "628538",
        "Purple": "8f415e",
        "Mesclun": "617739",
        "Chicory": "646a37",
        "Herb": "45834b",
        "Skin": "547535",
        "Vein": "c7cf75",
    },
    0,
    0.68,
    density=11264,
)
family(
    "glass",
    {
        "Cucumber": "baca74",
        "PrawnMeat": "deaf99",
        "Coral": "cb664b",
        "Albumen": "e1d9b8",
        "Olive": "50443c",
        "Tomato": "dc4134",
        "Flesh": "c94a40",
        "Juice": "e78e4b",
        "Carrot": "d16a35",
        "Pepper": "cc4137",
        "Seed": "dcc685",
        "Sesame": "e7ce95",
        "GlassLip": "537f72",
    },
    0.008,
    0.26,
    density=5682,
)
family(
    "crust",
    {
        "Potato": "e0c89a",
        "Pasta": "e2bf71",
        "Rice": "e6d6ae",
        "Yolk": "e4a449",
        "Squash": "d49843",
        "Glaze": "b36149",
        "Sear": "864942",
        "Crumb": "d69a4b",
        "Flakes": "e7b759",
    },
    0,
    0.613,
    density=8670,
)
textures.FINISHES["leaf"] = (0.48, 512)
palette["Leaf"] = surface("leaf", "dcdcdc", 0, 0.68, density=512)
for k, alpha in [
    ("CardFilm", 0.093),
    ("CoolGlass", 0.079),
    ("CurvePane", 0.108),
    ("Lip", 0.123),
    ("SaladPET", 0.073),
]:
    palette[k] = surface("glass", "bfcbca", 0.034, 0.063, alpha=alpha, density=2560)
for k, tint, emission in [
    ("Lamp", "ded8d1", [1, 0.905, 0.85]),
    ("Ice", "b4ccdf", [0.725, 0.856, 0.978]),
    ("Milk", "ddcec9", [0.86, 0.72, 0.63]),
    ("Warm", "decaad", [0.96, 0.747, 0.521]),
    ("Green", "55d593", [0.288, 1, 0.47]),
    ("Orange", "da8134", [1, 0.64, 0.31]),
    ("AmberLite", "deb988", [0.964, 0.749, 0.472]),
    ("CanopyGlow", "e2ca9e", [0.987, 0.742, 0.438]),
]:
    palette[k] = surface("silk", tint, 0, 0.124, emission=emission)


palette["Deck"] = surface("shelf", "ded9d1", 0.023, 0.243, density=1536)
palette["IceWall"] = surface(
    "porcelain", "bbcedd", 0.078, 0.302, emission=[0.212, 0.298, 0.389]
)


def shelf():
    # 棚五段を縦に並べた遮蔽マップ。法線と粗さは板の木目ごとに繰り返す。
    colour, normal, orm = textures.make("porcelain")
    w, h = 1536, 1536
    shade = np.ones((h, w))
    for kind, rows in json.loads(Path(".work/deli/contacts.json").read_text()).items():
        a, b, reach = (
            (0.143, 0.113, 0.032)
            if kind == "Tray"
            else (0.092, 0.062, 0.024)
            if kind == "Bento"
            else (0.064, 0.025, 0.015)
        )
        for row in rows:
            x, y, z, i, j, k, q = row[:7]
            level = np.argmin(
                np.abs(np.array([0.58, 0.82, 1.04, 1.283, 1.479]) + 0.008 - (y - 6))
            )
            if abs(y - 6 - [0.58, 0.82, 1.04, 1.283, 1.479][level]) > 0.041:
                continue
            c, s = 1.0 - 2 * (j * j + k * k), 2 * (j * q + i * k)
            l = max(0, int((z - 5.6) / 11.6 * w) - 38)
            r = min(w, l + 76)
            t = max(0, int((level + (x - 6.9) / 4.61) * h / 5) - 18)
            end = min(h, t + 36)
            dz = 5.6 + (np.arange(l, r) + 0.5) * 11.6 / w - z
            dx = 6.9 + ((np.arange(t, end) + 0.5) * 5 / h - level) * 4.61 - x
            left = np.maximum(0, np.abs(c * dx[:, None] - s * dz[None, :]) - a)
            right = np.maximum(0, np.abs(s * dx[:, None] + c * dz[None, :]) - b)
            distance = np.hypot(left, right)
            shade[t:end, l:r] *= (
                1.0
                - 0.61 * np.exp(-((distance / reach) ** 2))
                - 0.146 * np.exp(-((distance / (reach * 2.35)) ** 2))
            )
    maps = [np.tile(t, (3, 3, 1)) for t in [colour, normal, orm]]
    maps[-1][..., 0] = shade * 255
    return maps


def greens():
    s = 512
    rng = np.random.default_rng(417)
    a, b = np.indices((s, s)) / s
    juice = textures.periodic(rng, s, 12, 16)
    dust = textures.periodic(rng, s, 58, 50)
    fine = rng.normal(size=(s, s))
    ribs = np.abs(np.sin((b * 14 + a * 7 + 0.026 * juice) * pi))
    veins = np.exp(-((ribs * 4) ** 2))
    rough = np.clip(0.347 + 0.063 * dust + 0.056 * juice + 0.031 * fine, 0.108, 0.826)
    base = 195 + veins * 29 + 10 * juice + 6 * dust + 3 * fine
    rgb = np.clip(base[..., None] * [1.0, 1.05, 0.97], 151, 231)
    h = juice * 0.46 + 0.63 * veins + 0.15 * fine + 0.44 * dust
    n = np.dstack(
        [np.roll(h, 1, ax) - np.roll(h, -1, ax) for ax in (1, 0)]
        + [np.full_like(h, 2.15)]
    )
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    orm = np.stack(
        [np.clip(0.968 + 0.031 * h, 0.78, 1), rough, np.ones_like(h)], axis=-1
    )
    return rgb, 127.5 * (1 + n), 255 * orm


def sprout(d, x, y, r):
    d.ellipse((x - r, y - r, x + r, y + r), fill=green)
    for i in (-1, 1):
        p = [(x, y + 0.082 * r)]
        for a in np.linspace(0.038, pi * 2, 48):
            t = (1 - cos(a)) * 0.5
            p.append(
                (
                    x + i * (0.773 * r * t - 0.083 * r * sin(a)),
                    y - r * (0.467 * t + 0.213 * sin(a)),
                )
            )
        d.polygon(p, fill=white if i < 0 else "#d5c860")
    d.line((x, y - 0.111 * r, x, y + 0.717 * r), white, max(2, int(0.079 * r)))


def tickets():
    pic, d = ink((2200, 548), white)
    rows = [
        ("トマトとチーズ", 368),
        ("海老の彩りサラダ", 486),
        ("照り焼きチキン", 421),
        ("野菜のマカロニ", 345),
        ("揚げたてコロッケ", 216),
        ("南瓜のロースト", 356),
        ("たまごと緑の野菜", 398),
        ("海老と新じゃが", 432),
        ("人参のマリネ", 302),
        ("鶏と南瓜の温菜", 475),
    ]
    for i, (label, value) in enumerate(rows):
        x = 440 * (i % 5)
        y = 274 * (i // 5)
        col = [green, red, amber, sage][i % 4]
        d.rectangle((x + 5, y + 5, x + 434, y + 267), None, col, 4)
        d.rectangle((x + 6, y + 6, x + 433, y + 57), col)
        text(
            d,
            x + 215,
            y + 32,
            "旬のおすすめ" if i % 3 else "本日のサラダ",
            27,
            white,
            8,
        )
        text(d, x + 221, y + 108, label, 44, dark, 8)
        text(d, x + 108, y + 179, "1 個" if i == 4 else "100 g", 33, green)
        text(d, x + 288, y + 187, str(value) + " 円", 58, red, 8)
        text(d, x + 221, y + 241, "表示は税込価格です", 22, dark, 4)
    return pic


def art(key):
    if key == "PriceList":
        return tickets()
    if key == "RoundLeaf":
        pic, d = ink((896, 896), white)
        sprout(d, 448, 448, 445)
        return pic
    if key == "DeliName":
        pic, d = ink((1440, 216), "#c2c2bf")
        text(d, 312, 108, "Green", 166, green, "Georgia Bold")
        text(d, 975, 108, "gourmet", 159, sage, "Georgia Bold")
        return pic
    if key == "StationNo":
        pic, d = ink((1136, 384), green)
        for i in range(4):
            text(d, 142 + 284 * i, 151, str(5 + i), 244, white, 8)
            text(d, 142 + 284 * i, 311, "お会計", 44, white)
        return pic
    if key == "Scale":
        pic, d = ink((768, 340), "#90b7d3")
        d.rectangle((13, 12, 754, 78), blue)
        text(d, 384, 45, "お買い上げ明細", 46, white)
        for i, title in enumerate(["重量", "単価", "合計"]):
            x = 18 + 245 * i
            d.rectangle((x, 96, x + 237, 299), "#c2ced1", blue, 3)
            text(d, x + 118, 147, title, 38, dark)
            text(d, x + 118, 233, ["185g", "368", "681"][i], 67, dark)
        return pic
    if key == "Register":
        pic, d = ink((946, 644), "#647e91")
        text(d, 473, 50, "お会計", 62, white)
        for i, label in enumerate(["本日のサラダ", "コロッケ", "お持ち帰り袋", "合計"]):
            y = 104 + 114 * i
            d.rectangle((24, y, 922, y + 102), white)
            text(d, 82, y + 52, label, 48, blue, 6, "lm")
            text(d, 761, y + 51, str([681, 216, 5, 902][i]) + " 円", 56, dark)
        return pic
    if key in ("Procedures", "Calendar", "Wall"):
        pic, d = ink((1024, 1680), white if key != "Wall" else "#b8d5e1")
        if key == "Wall":
            sprout(d, 511, 702, 293)
            text(d, 512, 1151, "Green", 173, green, "Georgia Bold")
            text(d, 512, 1310, "gourmet", 160, sage, "Georgia Bold")
            return pic
        c = blue if key == "Procedures" else green
        d.rectangle((43, 36, 981, 215), c)
        text(d, 512, 125, "本日の予定" if c == green else "作業内容の確認", 106, white)
        for j in range(12):
            y = 269 + j * 111
            d.rectangle((48, y, 976, y + 102), None, c, 4)
            for k in range(4):
                d.line((291 + k * 167, y, 291 + k * 167, y + 103), c, 3)
            text(d, 174, y + 49, str(8 + j) + " 時", 46, dark)
            text(d, 371, y + 47, ["確認", "点検", "清掃"][j % 3], 41, c)
            d.line((527, y + 48, 553, y + 76, 593, y + 19), red, 11)
        return pic
    if key == "Queue":
        pic, d = ink((808, 518), green)
        d.rectangle((13, 16, 795, 504), None, white, 7)
        text(d, 381, 344, "こちらでお待ちください", 58, white)
        for u in (-1, 1):
            x = 439 + 85 * u
            d.rounded_rectangle((x - 52, 81, x + 52, 243), 51, white)
            d.ellipse((x - 42, 246, x + 42, 286), white)
        return pic
    if key in ("New", "Bag", "Pay", "Box"):
        pic, d = ink((734, 715), white)
        c = red if key == "Bag" else green
        d.rectangle((12, 11, 722, 702), None, c, 12)
        title = {
            "Bag": "レジ袋のご案内",
            "New": "本日のおすすめ",
            "Pay": "お支払い",
            "Box": "お受け取り",
        }[key]
        text(d, 367, 134, title, 83, c, 8)
        sprout(d, 364, 346, 109)
        text(
            d,
            364,
            572,
            {
                "Bag": "1 枚  5 円",
                "New": "季節のサラダ",
                "Pay": "電子マネー対応",
                "Box": "こちらでどうぞ",
            }[key],
            59,
            dark,
            6,
        )
        return pic
    if key in ("Pack", "BottleTag", "PaperBand", "Notice"):
        w, h = {
            "Pack": (336, 212),
            "BottleTag": (256, 232),
            "PaperBand": (314, 721),
            "Notice": (488, 189),
        }[key]
        pic, d = ink((w, h), white)
        d.rectangle((6, 7, w - 7, h - 8), None, green, 7)
        if key == "PaperBand":
            sprout(d, w * 0.5, 128, 83)
            for i, ch in enumerate("旬のサラダ"):
                text(d, w * 0.5, 254 + i * 86, ch, 71, dark)
        else:
            text(
                d,
                w * 0.5,
                h * 0.293,
                "Green gourmet",
                int(w * 0.104),
                green,
                "Georgia Bold",
            )
            text(
                d,
                w * 0.5,
                h * 0.613,
                {
                    "Pack": "店内仕込み",
                    "Notice": "明細はこちら",
                    "BottleTag": "ドレッシング",
                }[key],
                int(w * 0.112),
                dark,
            )
        return pic
    raise KeyError(key)


artwork = {}
for key in [
    "Bag",
    "BottleTag",
    "Box",
    "Calendar",
    "DeliName",
    "New",
    "Notice",
    "Pack",
    "PaperBand",
    "Pay",
    "PriceList",
    "Procedures",
    "Queue",
    "Register",
    "RoundLeaf",
    "Scale",
    "StationNo",
    "Wall",
]:
    props = {"range": (55, 209)}
    if key in ["Wall", "Scale", "Register", "StationNo"]:
        props["emission"] = [0.481, 0.542, 0.589]
    artwork[key] = (lambda key=key: art(key), props)
build("deli", palette, artwork, {"greens": greens, "crust": crust, "shelf": shelf})
