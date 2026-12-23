import sys
from math import cos, pi, sin
from pathlib import Path
from random import Random

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
import drink_art
from coatings import build, ink, surface, text
from panels import finishes, posters

paper = "#e3dfce"
dark = "#343844"
white = "#e0e4dc"
red = "#bf4341"
blue = "#315791"
yellow = "#ddb63b"
palette = {
    "Brush": surface("drawn", "bfc1c1", 0.9, 0.6),
    "Polish": surface("drawn", "cccfcd", 0.965, 0.19),
    "Seal": surface("rubber", "453e3c", 0.04, 0.34),
    "Charcoal": surface("drawn", "474c51", 0.73, 0.38),
    "Kick": surface("drawn", "65615e", 0.74, 0.68),
    "Concrete": surface("paint", "aea497", 0.06, 0.67),
    "Plaster": surface("porcelain", "d9d7cb", 0, 0.57),
    "Terrazzo": surface("granite", "d5d3ca", 0.02, 0.4),
    "Granite": surface("granite", "bcb6ab", 0.11, 0.49),
    "Carborundum": surface("rubber", "514e48", 0.03, 0.84),
    "Mortar": surface("porcelain", "625950", 0.04, 0.38),
    "Warning": surface("paint", "dbb34b", 0.09, 0.56),
    "Clinker": surface("paint", "d8b455", 0.04, 0.76),
    "Lamp": surface("silk", "d8dcdb", 0, 0.14, emission=[0.91, 0.93, 0.95]),
    "Navy": surface("paint", "394655", 0.24, 0.53),
}


def arrow(d, x, y, up, color, s=1):
    poly = [
        (-59, 239),
        (-59, -23),
        (-209, 109),
        (-209, -30),
        (0, -247),
        (209, -30),
        (209, 109),
        (59, -23),
        (59, 239),
    ]
    d.polygon([(x + s * u, y + s * v * (1 if up else -1)) for u, v in poly], color)


def wayfinding(name):
    if name == "Inspection":
        pic, d = ink((900, 312), "#393f42")
        d.rectangle((22, 22, 878, 290), None, white, 6)
        text(d, 450, 94, "設備点検口", 85, white)
        text(d, 450, 216, "保守係員専用　　M  03", 53, paper, 4)
    elif name in ("PillarA", "PillarB"):
        pic, d = ink((1344, 512), "#394655")
        text(d, 328, 218, "三　鷹", 131, white)
        text(d, 335, 372, "M I T A K A", 62, paper, 4)
        d.line((672, 55, 672, 436), paper, 5)
        text(d, 1020, 236, "01" if name == "PillarA" else "02", 311, white)
    elif name in ("Go", "Back"):
        pic, d = ink((640, 640), "#b9b29b")
        d.ellipse((13, 13, 627, 627), yellow if name == "Go" else white, dark, 13)
        arrow(d, 320, 320, name == "Go", dark, 0.92)
        arrow(d, 320, 320, name == "Go", white if name == "Go" else yellow, 0.73)
    elif name == "UpDown":
        pic, d = ink((5376, 736), blue)
        d.rectangle((2688, 0, 5376, 736), "#bf354d")
        for i, key in enumerate(["のぼり口", "おり口"]):
            x = 2688 * i
            arrow(d, x + 451, 361, i == 0, dark, 1.15)
            arrow(d, x + 451, 361, i == 0, yellow, 0.99)
            text(d, x + 1672, 221, key, 306, white)
            text(d, x + 1672, 543, "Up" if i == 0 else "Down", 196, white, 4)
    else:
        local = name.startswith("Local")
        pic, d = ink((4608, 736), white if local else "#d95e33")
        for side in (-1, 1):
            value = (1 if local else 3 if name.startswith("Rapid") else 5) + int(
                (side < 0) == name.endswith("East")
            )
            mid = 2304 + side * 1196
            code = 2304 + side * 1649
            dest = 2304 + side * 939
            if local:
                d.rectangle((mid - 753, 0, mid + 753, 466), "#dcd950")
                d.rectangle((mid - 753, 466, mid + 753, 736), blue)
                text(d, dest, 123, "中央・総武線", 130, dark)
                text(d, dest, 262, "（各駅停車）", 104, dark)
                text(d, dest, 382, "Chūō-Sōbu Line  (Local)", 74, dark, 4)
                text(d, mid, 541, "地下鉄東西線", 112, white)
                text(d, mid, 663, "飯田橋・大手町・西船橋方面", 81, white)
                text(d, code, 391, "中野・新宿・西船橋・千葉方面", 34, dark)
            else:
                text(d, dest, 161, "中央線（快速）", 147, white)
                text(d, dest, 319, "Chūō Line (Rapid)", 85, white, 4)
                text(
                    d,
                    mid,
                    513,
                    "立川・八王子・高尾方面" if value < 5 else "中野・新宿・東京方面",
                    114,
                    white,
                )
                text(
                    d,
                    mid,
                    647,
                    "for Tachikawa, Hachiōji & Takao"
                    if value < 5
                    else "for Nakano, Shinjuku & Tōkyō",
                    75,
                    white,
                    4,
                )
            d.rectangle((code - 141, 91, code + 141, 334), white)
            d.rectangle(
                (code - 124, 109, code + 124, 317),
                None,
                "#d3ad36" if local else "#da652e",
                15,
            )
            text(d, code, 206, "JB" if local else "JC", 122, dark)
            text(
                d, 2304 + side * 2088, 356, str(value), 632, dark if local else white, 4
            )
        d.rectangle((1965, 0, 2643, 736), white)
        arrow(d, 2304, 368, False, dark, 0.98)
    return pic


def poster(key):
    # 枠の寸法から先に版面を取る。絵、施設名、催しは全て架空。
    wide = key in ("Transit", "Coast")
    tall = key in ("Patisserie", "Gallery", "Tsubaki", "Hike")
    width, height = (4800, 1664) if wide else (1152, 1728) if tall else (2520, 1088)
    i = [
        "Garden",
        "Evening",
        "Tea",
        "Museum",
        "Hike",
        "Tsubaki",
        "Patisserie",
        "Gallery",
        "Transit",
        "Coast",
    ].index(key)
    rng = Random(4705 + i)
    bg = [
        "#305f4a",
        "#334060",
        "#913937",
        "#286a80",
        "#334b77",
        "#8e374c",
        "#dfbeae",
        "#a44157",
        "#2e5490",
        "#be3841",
    ][i]
    title = [
        "水辺の散歩道",
        "星を結ぶ夜",
        "桜のお茶会",
        "風のかたち",
        "森と湖の旅",
        "椿の小径",
        "果実とタルト",
        "春の版画展",
        "春の自転車旅",
        "海まち往復きっぷ",
    ][i]
    tag = [
        "WATERSIDE WALK",
        "NIGHT SKY",
        "TEA & BLOSSOM",
        "KINETIC ART",
        "HIKING",
        "CAMELLIA",
        "PATISSERIE",
        "WOODCUTS",
        "CYCLING DAYS",
        "SEASIDE WEEK",
    ][i]
    pic, d = ink((width, height), bg)
    x0, y0, w, h = (
        (0, 0, int(width * 0.52), height)
        if not tall
        else (0, int(height * 0.29), width, int(0.62 * height))
    )

    def rect(x, y, a, b, c):
        d.rectangle((x0 + w * x, y0 + h * y, x0 + w * a, y0 + h * b), c)

    def oval(x, y, r, q, c):
        d.ellipse(
            (x0 + w * (x - r), y0 + h * (y - q), x0 + w * (x + r), y0 + h * (y + q)), c
        )

    if i in (0, 1, 4, 8, 9):
        sky = "#34517c" if i == 1 else "#76aed1" if i in (8, 9) else "#629692"
        rect(0, 0, 1, 1, sky)
        oval(0.653, 0.251, 0.115, 0.14, "#e8cf93")
        for k in range(130 if i == 1 else 19):
            x, y = rng.uniform(0.04, 0.95), rng.uniform(0.03, 0.406)
            oval(
                x,
                y,
                rng.uniform(0.002, 0.004 if i == 1 else 0.042),
                0.004 if i == 1 else 0.009,
                paper,
            )
        for j, c in enumerate(["#53787e", "#435d70", "#2e474f"]):
            points = [
                (
                    x0 + x * w / 100,
                    y0
                    + h
                    * (
                        0.421
                        + j * 0.079
                        + 0.087 * cos(0.133 * x + 1.92 * j)
                        + 0.015 * rng.random()
                    ),
                )
                for x in range(101)
            ]
            d.polygon([*points, (w, y0 + h), (0, y0 + h)], c)
        rect(0, 0.641, 1, 1, "#4e7e9c" if i != 1 else "#3c4666")
        for k in range(120):
            x, y = rng.uniform(0.01, 0.96), rng.uniform(0.653, 0.994)
            rect(
                x,
                y,
                x + 0.039,
                y + 0.003,
                rng.choice(["#a4c3cd", "#e3c59c", "#568eae"]),
            )
        if i == 8:
            rect(0, 0.836, 1, 1, "#465660")
            for x in [0.35, 0.695]:
                xc = x * w
                yc = 0.719 * h
                r = 0.176 * h
                for j in range(18):
                    a = j * pi / 9
                    d.line((xc, yc, xc + r * cos(a), yc + r * sin(a)), "#a6b7b7", 4)
                d.ellipse((xc - r, yc - r, xc + r, yc + r), None, dark, 42)
                d.ellipse(
                    (xc - r + 38, yc - r + 38, xc + r - 38, yc + r - 38),
                    None,
                    paper,
                    13,
                )
            pts = [
                (0.35, 0.719),
                (0.523, 0.719),
                (0.464, 0.44),
                (0.35, 0.719),
                (0.637, 0.451),
                (0.523, 0.719),
                (0.637, 0.451),
                (0.695, 0.719),
            ]
            d.line([(w * x, h * y) for x, y in pts], yellow, 36, joint="curve")
            d.line((0.464 * w, 0.44 * h, 0.425 * w, 0.34 * h), dark, 28)
            d.rounded_rectangle(
                (0.35 * w, 0.32 * h, 0.50 * w, 0.364 * h), 16, "#884b38"
            )
            d.line(
                [
                    (0.637 * w, 0.451 * h),
                    (0.61 * w, 0.306 * h),
                    (0.692 * w, 0.306 * h),
                    (0.692 * w, 0.374 * h),
                ],
                paper,
                29,
            )
        elif i == 9:
            d.polygon(
                [
                    (w * 0.28, h * 0.76),
                    (w * 0.79, h * 0.76),
                    (w * 0.668, h * 0.86),
                    (w * 0.38, h * 0.86),
                ],
                paper,
            )
            d.polygon(
                [(w * 0.54, h * 0.31), (w * 0.54, h * 0.73), (w * 0.765, h * 0.73)], red
            )
            d.polygon(
                [(w * 0.516, h * 0.44), (w * 0.516, h * 0.73), (w * 0.37, h * 0.73)],
                white,
            )
        else:
            for k in range(31):
                x = rng.random()
                size = rng.uniform(0.05, 0.28)
                d.polygon(
                    [
                        (w * x, y0 + 0.665 * h),
                        (w * (x + 0.04), y0 + 0.665 * h),
                        (w * (x + 0.02), y0 + (0.65 - size) * h),
                    ],
                    "#2d5242",
                )
    elif i in (2, 5, 6):
        rect(0, 0, 1, 1, "#e7c6aa")
        for k in range(26):
            x, y = rng.uniform(0.07, 0.93), rng.uniform(0.14, 0.91)
            r = rng.uniform(0.025, 0.119)
            for j in range(5):
                t = j * 2 * pi / 5
                oval(
                    x + r * cos(t),
                    y + r * sin(t),
                    r * 0.84,
                    r * 0.85,
                    rng.choice([red, "#d3717a", "#df9e9d", paper]),
                )
            oval(x, y, r * 0.54, r * 0.54, yellow)
        if i in (2, 6):
            oval(0.48, 0.56, 0.304, 0.331, white)
            oval(0.48, 0.56, 0.273, 0.292, "#bf8843")
            oval(0.48, 0.56, 0.237, 0.258, "#715340" if i == 2 else "#e5c793")
            if i == 6:
                for j in range(16):
                    a = j * 2 * pi / 16
                    oval(0.48 + 0.19 * cos(a), 0.56 + 0.19 * sin(a), 0.052, 0.056, red)
                    oval(
                        0.47 + 0.19 * cos(a), 0.54 + 0.19 * sin(a), 0.012, 0.011, paper
                    )
    else:
        rect(0, 0, 1, 1, "#e3d8b6")
        for j in range(21):
            a = j * pi / 9
            xc, yc = w * (0.51 + 0.233 * cos(a)), y0 + h * (0.48 + 0.207 * sin(a))
            r = h * (0.406 - j * 0.011)
            d.arc(
                (xc - r, yc - r, xc + r, yc + r),
                j * 27,
                j * 27 + 213,
                [bg, "#d1a248", "#406983"][j % 3],
                int(h * 0.024),
            )
    cx = int(0.762 * width) if not tall else width // 2
    ty = height * 0.127 if tall else height * 0.386
    c = dark if i == 6 else white
    text(
        d,
        cx,
        ty - height * (0.081 if tall else 0.205),
        tag,
        round(height * (0.033 if tall else 0.068)),
        c,
        "Georgia Bold",
    )
    text(
        d,
        cx,
        ty,
        title,
        int(min((width * (0.9 if tall else 0.42)) / len(title), height * 0.154)),
        c,
        8,
    )
    text(
        d,
        cx,
        height * (0.942 if tall else 0.681),
        "4.12 SAT   —   5.11 SUN",
        int(height * (0.032 if tall else 0.065)),
        c,
        6,
    )
    if not tall:
        d.rounded_rectangle(
            (width * 0.551, height * 0.807, width * 0.974, height * 0.937),
            23,
            "#dcaf48",
        )
        text(
            d,
            cx,
            height * 0.873,
            "三鷹  ・  週末のおでかけ",
            int(0.066 * height),
            dark,
            6,
        )
    d.rectangle((5, 5, width - 6, height - 6), None, paper, 10)
    return pic


art = {}
for k in (
    "Inspection",
    "PillarA",
    "PillarB",
    "Go",
    "Back",
    "LocalWest",
    "LocalEast",
    "RapidWest",
    "ExpressEast",
    "ExpressWest",
    "UpDown",
):
    art[k] = (
        lambda k=k: wayfinding(k),
        {"emission": [0.56, 0.61, 0.64]}
        if k.startswith(("Express", "Local", "Rapid"))
        else {},
    )
for k in (
    "Garden",
    "Evening",
    "Tea",
    "Museum",
    "Hike",
    "Patisserie",
    "Gallery",
    "Tsubaki",
    "Transit",
    "Coast",
):
    art[k] = (lambda k=k: poster(k), {"range": (62, 205)} if k == "Transit" else {})
build(
    "stairs",
    {**finishes, **drink_art.finishes, **palette},
    {**art, **posters, **drink_art.art},
)
