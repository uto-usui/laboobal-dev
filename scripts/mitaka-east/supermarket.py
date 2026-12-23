"""北通路に向くスーパー。レジ脇とワイン棚の両側から店の奥が見える。"""

from math import pi
from random import Random

from detail import row
from display import Front
from equipment import canopy
from shopfitting import caption, checkout, hang, price
from workshop import X, Z, m


def cabinets():
    f = Front()
    m.part = "ColdShelf"
    f.box("CaseFoot", 0, 0.073, -0.369, 1.189, 0.124, 0.659)
    f.box("CoolWhite", 0, 0.181, -0.375, 1.189, 0.117, 0.749)
    f.box("CoolWhite", 0, 1.086, -0.705, 1.188, 1.846, 0.117)
    for j in range(24):
        f.box("Gutter", (j - 11.5) * 0.046, 1.058, -0.643, 0.004, 1.652, 0.01)
    f.box("CoolWhite", 0, 1.971, -0.38, 1.199, 0.219, 0.743)
    f.box("Satin", 0, 1.889, -0.026, 1.195, 0.04, 0.042)
    f.box("ColdTube", 0, 1.852, -0.132, 1.171, 0.04, 0.083)
    for j in range(6):
        g = f.local(0, 0.255 + 0.264 * j, -0.026 * j)
        g.box("Aluminium", 0, 0, -0.352, 1.174, 0.039, 0.632)
        g.box("CoolWhite", 0, 0.014, -0.353, 1.164, 0.028, 0.624)
        g.box("CounterRail", 0, 0.006, -0.021, 1.177, 0.062, 0.045)
        g.box("ColdTube", 0, -0.027, -0.073, 1.157, 0.018, 0.032)
        for k in (-1, 1):
            g.box("Brush", k * 0.548, -0.048, -0.477, 0.041, 0.084, 0.326)
            price(g.local(k * 0.36, 0.004, 0.009), 8 + ((j + k) % 4), 0.113)
        g.box("Sleeve", 0, 0.058, -0.059, 1.164, 0.064, 0.006)
    for k in (-1, 1):
        f.box("Satin", k * 0.585, 1.052, -0.681, 0.023, 1.744, 0.197)
        f.box("CaseGlass", k * 0.583, 1.084, -0.376, 0.011, 1.641, 0.577)
        f.box("ColdTube", k * 0.569, 1.063, -0.583, 0.019, 1.61, 0.058)
    f.box("Satin", 0, 0.109, -0.019, 1.17, 0.022, 0.019)
    for j in range(6):
        f.box("Kick", 0, 0.15 + j * 0.011, 0.002, 1.104, 0.006, 0.009)
    m.part = "PantryShelf"
    f.box("CaseFoot", 0, 0.5, 0, 0.978, 0.969, 0.356)
    f.box("CaseFoot", 0, 1.368, -0.156, 0.991, 0.835, 0.071)
    for i in range(7):
        y = 0.083 + 0.239 * i
        g = f.local(0, y, 0.188)
        g.box("Gasket", 0, 0, -0.057, 0.997, 0.044, 0.548)
        g.box("CoolWhite", 0, 0.017, -0.053, 0.995, 0.014, 0.542)
        g.box("Coal", 0, 0.011, 0.212, 0.996, 0.073, 0.022)
        for j in range(4):
            row(
                g,
                "ShelfCards",
                -0.364 + 0.239 * j,
                0.015,
                0.229,
                0.149,
                0.061,
                (4, 9),
                1,
                8 + (i + j) % 4,
            )
        g.box("Sleeve", 0, 0.019, 0.232, 0.976, 0.078, 0.009)
    for k in (-1, 1):
        f.box("Coal", k * 0.486, 0.939, -0.168, 0.038, 1.831, 0.081)
        for j in range(12):
            f.box("Seal", k * 0.483, 0.242 + 0.13 * j, -0.124, 0.017, 0.073, 0.013)
    m.part = "GroceryTile"
    f.box("CoolWhite", 0, -0.004, 0, 0.452, 0.038, 0.293, 0.0031)
    m.part = "CeilingTube"
    f.box("Aluminium", 0, 0, 0, 1.803, 0.061, 0.117)
    f.box("Lamp", 0, -0.037, 0, 1.779, 0.036, 0.093)
    for k in (-1, 1):
        f.box("Satin", 0.902 * k, 0, 0, 0.017, 0.065, 0.118)
        f.box("CoolWhite", 0.896 * k, -0.018, 0, 0.006, 0.04, 0.106)


def chilled(f, index, sections=6, depth=1):
    f.place("ColdShelf", 0, 0, 0, scale=(1, 1, depth))
    for j in range(sections):
        g = f.local(0, 0.284 + j * 0.264, (-0.172 - j * 0.026) * depth)
        if (j + index) % 5 == 0:
            for i in range(13):
                g.place("Dairy", (i - 6) * 0.082, 0, 0)
        elif (j + index) % 3 == 1:
            for i in range(14):
                g.place("Drink", (i - 6.5) * 0.076, 0, 0)
        else:
            for i in range(9):
                g.place(f"Parcel{(i // 3 + 3 * j + index) % 16}", (i - 4) * 0.121, 0, 0)
    if index % 2:
        f.mark("Fresh", 0, 1.987, -0.002, 1.121, 0.199)
    for k in (-1, 1):
        f.place("Dairy", k * 0.534, 0.283, -0.336)


def rack(f, seed):
    f.place("PantryShelf", 0, 0, 0)
    for i in range(7):
        for j in range(8):
            size = 0.884 + 0.043 * ((i + seed) % 3)
            f.place(
                f"Parcel{(seed + 2 * i + j // 3) % 16}",
                0.115 * (j - 3.5),
                0.113 + 0.239 * i,
                0.321,
                scale=(size, 0.927 + 0.11 * ((i + j) % 3), 0.913),
            )


def roof():
    m.part = "GroceryShell"
    # 5・6番線の開口を囲う三辺。手前の梁はレジの天井と同じ木目。
    for a, b, c, d in [
        (12.95, 19.58, -16.84, -12.2),
        (19.16, 19.58, -21.16, -16.84),
        (7.15, 19.58, -24.76, -21.16),
    ]:
        f = Front((a + b) / 2, 6, (c + d) / 2)
        f.box("Panel", 0, 3.421, 0, b - a - 0.006, 1.872, d - c - 0.004)
        f.box("CoolWhite", 0, 2.563, 0, b - a, 0.127, d - c)
        f.box("GroutPanel", 0, -0.022, 0, b - a, 0.067, d - c)
        for i in range(int((b - a) / 0.456)):
            for j in range(int((d - c) / 0.297)):
                u, v = a + 0.232 + i * 0.456, d - 0.148 - j * 0.297
                tint = (0.957, 1.0, 0.972, 0.997, 0.921, 0.861)[
                    (i * 7 + j * 19 + (i + 3 * j) % 5) % 6
                ]
                Front(u, 6.009, v).place(
                    "GroceryTile", 0, 0, 0, tint=(tint, tint, tint)
                )
    f = Front(16.675, 6, -12.2)
    f.box("Birch", -0.41, 2.494, -0.497, 6.621, 0.091, 1.154)
    f.box("Birch", -3.049, 2.453, -2.818, 1.321, 0.165, 3.663)
    f.box("Birch", 2.298, 2.453, -2.818, 1.231, 0.165, 3.663)
    for i in range(-4, 4):
        f.place("Spot", i * 0.804, 2.443, -0.419)
        f.place("Spot", i * 0.801 - 0.11, 2.444, -0.927)
    for j in range(5):
        for k in (-1, 1):
            f.place("Spot", (-3.241 if k < 0 else 2.461), 2.368, -1.491 - 0.681 * j)
    for x in (-1.337, 1.953):
        f.place("Dome", x, 2.441, -0.808)
    for j in range(7):
        z = -1.183 - 0.524 * j
        for i in range(3):
            f.place("CeilingTube", -0.064 + 1.81 * (i - 1), 2.491, z)
        if j % 3 == 1:
            f.place("Vent", 0.323, 2.465, z - 0.267)
        if j in (1, 4):
            f.place("CeilingHatch", -1.481, 2.482, z - 0.251, scale=(0.71, 1, 0.71))
    for j in range(6):
        f.box("Trim", -0.443 + 0.707 * j, 2.488, -2.796, 0.01, 0.019, 3.436)
    for j in range(3):
        q = f.local(2.539, 2.077, -1.266 - 1.084 * j, yaw=-1.079)
        hang(q, "Holiday" if j == 2 else "EntryCard", 0.491, 0.311, 0.246, reverse=True)
    canopy(f.local(-0.41, 0, 0.006), 6.623, "MarketFront", 2.982)
    # 上半分をガラスにし、階段開口の向こうの冷蔵棚まで見通せるようにする。
    for z in (-16.746, -21.29):
        u = Front(16.082, 6, z)
        u.box("CoolWhite", 0, 0.583, 0, 6.015, 1.165, 0.124)
        u.box("Satin", 0, 1.166, 0, 6.068, 0.054, 0.157)
        u.box("CoolWhite", 0, 2.443, 0, 6.034, 0.117, 0.202)
        for i in range(4):
            q = u.local((i - 1.5) * 1.506, 0, 0)
            q.box("Sleeve", 0, 1.774, 0, 1.489, 1.196, 0.01)
            q.box("Frame", 0.748, 1.776, 0, 0.017, 1.219, 0.036)
        u.box("Ivory", 0, 3.462, 0, 6.11, 1.956, 0.228)
    for i in range(6):
        chilled(Front(12.749 + 1.196 * i, 6.026, -23.946), i)
    for x in [13.318, 17.067, 18.321]:
        chilled(Front(x, 6.026, -15.806), 1 if x == 18.321 else 2)
    for j in range(6):
        for i in range(3):
            g = Front(16.264 + 1.81 * (i - 1), 8.478, -17.38 - j * 0.616)
            g.place("CeilingTube", 0, 0, 0)
            g.box("Satin", 0, 0.105, 0, 1.813, 0.172, 0.124)
    # 開口上の照明は階段の人の頭より高い位置でつなぐ。
    f.box("CoolWhite", -0.591, 2.55, -6.814, 6.053, 0.128, 4.557)
    f.box("LabelPaper", -1.54, 0.523, -4.381, 2.64, 1.01, 0.433)
    f.box("Satin", -1.54, 1.068, -4.379, 2.703, 0.078, 0.482)
    f.box("BakeRed", -1.54, 1.118, -4.143, 2.636, 0.062, 0.052)
    for i in range(20):
        f.place("Drink", i * 0.081 - 2.351, 1.107, -4.389)
    for i in range(11):
        f.place(
            f"Parcel{(i // 3 + 9) % 16}",
            i * 0.131 - 2.157,
            1.11,
            -4.23,
            scale=(0.928, 0.896, 1.0),
        )
    g = f.local(-1.503, 0, -4.162)
    for j in range(3):
        y = 0.154 + 0.305 * j
        g.box("Gutter", 0, y, 0.147, 2.611, 0.041, 0.328)
        g.box("ColdTube", 0, y - 0.025, 0.253, 2.573, 0.018, 0.044)
        for k in range(18):
            u = 0.131 * (k - 8.5)
            if j == 0:
                g.place("Dairy", u, y + 0.022, 0.222)
            elif j == 1:
                g.place("Drink", u, y + 0.022, 0.209)
            else:
                g.place(f"Parcel{(k // 4 + j * 2) % 16}", u, y + 0.022, 0.219)
            if k % 3 == 1:
                price(g.local(u, y + 0.027, 0.332), 8 + k % 4, 0.122)
        g.box("Sleeve", 0, y + 0.033, 0.309, 2.61, 0.071, 0.013)
    g.box("Coal", 0, 0.137, 0.192, 2.626, 0.119, 0.256)
    g.box("ColdTube", 0, 1.019, 0.274, 2.603, 0.031, 0.056)
    f.box("Satin", -0.574, 2.342, -4.522, 5.928, 0.128, 0.113)
    f.box("ColdTube", -0.574, 2.284, -4.48, 5.925, 0.018, 0.047)
    for j in range(3):
        h = Front(19.031, 6.024, -13.835 - j * 1.196, -X)
        chilled(h, j, depth=0.712)
        if j < 2:
            caption(h.local(0, 2.144, -0.098, tilt=0.123), "TeaTime", 0.676, 0.276)
    # 角で見切れる冷蔵庫の背面にも腰板を回す。
    f.box("RiceWall", 2.641, 1.231, -0.569, 0.521, 2.441, 1.147)
    f.box("Kick", 2.639, 0.064, -0.569, 0.549, 0.136, 1.163)
    f.mark("Holiday", 2.644, 1.493, 0.011, 0.448, 0.694)
    for x in (-3.681, 2.873):
        f.box("Polish", x, 1.235, -0.084, 0.076, 2.454, 0.211)
    side = Front(19.58, 6, -18.48, X)
    canopy(side, 12.56)
    # 横の通路からはガラス越しに、開口裏の棚と平行な通路が見える。
    for j in range(12):
        q = side.local((j - 5.5) * 1.046, 0, 0)
        q.box("Satin", 0.503, 1.24, -0.009, 0.045, 2.483, 0.074)
        q.box("Kick", 0, 0.064, -0.011, 1.037, 0.124, 0.083)
        q.box("ChilledGlass", 0, 1.268, -0.013, 1.012, 2.284, 0.014)
        q.box("Polish", 0, 1.033, 0.007, 1.041, 0.045, 0.045)
        q.box("EndFilm", 0, 0.56, -0.02, 1.018, 0.896, 0.017)
        if j % 3 == 0:
            q.mark("SuperName", 0, 1.172, 0.005, 0.621, 0.136)
    side.box("Ivory", 0.521, 1.227, -0.353, 4.32, 2.46, 0.132)
    for j in range(4):
        g = side.local(0.518 + (j - 1.5) * 1.017, 0, -0.215)
        g.box("RiceWall", 0, 1.082, 0, 0.972, 2.153, 0.092)
        g.mark(
            "Holiday" if j % 2 == 1 else "TeaTime",
            0,
            1.667,
            0.053,
            0.518,
            0.709 if j % 2 == 1 else 0.223,
        )
        g.box("Satin", 0, 1.147, 0.034, 0.914, 0.017, 0.172)
        for k in range(6):
            g.place(f"Parcel{(j * 3 + k) % 16}", (k - 2.5) * 0.146, 1.162, 0.071)
    back = Front(13.775, 6, -21.16)
    back.box("WarmWall", -3.947, 1.24, -0.075, 5.362, 2.48, 0.15)
    back.box("Satin", -3.947, 0.089, 0.007, 5.36, 0.163, 0.028)
    end = Front(7.15, 6, -22.96, -X)
    canopy(end, 3.599, "MarketFront", 2.817)
    end.box("Birch", 0, 1.232, -0.08, 3.593, 2.486, 0.149)
    end.box("Kick", 0, 0.068, -0.019, 3.597, 0.136, 0.059)
    end.sign("Holiday", 0, 1.389, 0.047, 0.722, 1.086, "Satin", 0.051, 0.018, True)
    for j in range(6):
        z = -0.468 - 1.443 * (j % 2)
        back.place("CeilingTube", 2.004 * (j - 2.5) - 0.418, 2.476, z)
        if j < 3:
            rack(Front(8.324 + 1.853 * j, 6.027, -22.927, X), 81 + j)


def till():
    m.part = "MarketTills"
    f = Front(14.021, 6.022, -12.2, X)
    f.box("Birch", 2.378, 1.244, -0.965, 4.525, 2.461, 0.156)
    f.box("Birch", 3.661, 1.21, -0.536, 1.568, 2.42, 1.074)
    f.box("Birch", 0.064, 1.224, -0.868, 0.157, 2.439, 0.404)
    f.box("Kick", 0.16, 0.058, -0.877, 0.252, 0.118, 0.397)
    for j in range(2):
        checkout(f.local(0.759 + 1.427 * j, 0, -0.107))
    g = Front(13.494, 6, -14.792)
    g.box("Birch", 0, 1.237, -0.039, 1.123, 2.439, 0.151)
    g.sign(
        "ReceiptDesk", -0.099, 1.796, 0.071, 0.675, 0.373, "Coal", 0.093, 0.021, True
    )
    g.mark("ChilledSeal", 0.394, 1.528, 0.048, 0.194, 0.347)
    g.mark("Queue", 0.393, 1.822, 0.048, 0.192, 0.096)
    g.mark("Collect", 0.159, 1.389, 0.051, 0.406, 0.091)
    for x in (-0.511, 0.514):
        g.box("OakLip", x, 1.229, 0.037, 0.016, 2.447, 0.012)
    g.box("Gutter", 0, 0.047, 0.012, 1.097, 0.065, 0.041)
    h = Front(15.012, 6.03, -12.882)
    h.box("Gasket", -0.131, 0.001, 0, 1.476, 0.011, 1.576, 0.0041)
    h.box("EntryMat", -0.131, 0.006, 0, 1.448, 0.009, 1.549, 0.0031)
    h.box("Satin", -0.131, 0.008, 0.789, 1.456, 0.008, 0.016)
    for x in (0.476, 0.793):
        h.place("BeltPost", x, 0, 0.528)
    h.box("Belt", 0.633, 0.868, 0.528, 0.264, 0.069, 0.008)
    h.box("GoldFoil", 0.633, 0.898, 0.528, 0.253, 0.006, 0.009, 0.0021)


def dolly(f, seed):
    rng = Random(seed)
    for i in (-1, 1):
        for j in (-1, 1):
            f.place("Caster", 0.178 * i, 0, 0.241 * j, yaw=0.018 * i)
    f.box("Stanchion", 0, 0.137, 0, 0.467, 0.032, 0.595, 0.004)
    for k in range(2):
        f.place("Crate", 0, 0.153 + 0.201 * k, 0)
    for i in range(3):
        for j in range(8):
            q = f.local(
                0.127 * (i - 1),
                0.54 + rng.uniform(-0.014, 0.021),
                0.215 - j * 0.063,
                yaw=rng.uniform(-0.13, 0.13),
                tilt=-rng.uniform(0.126, 0.449),
                roll=rng.uniform(-0.18, 0.18),
            )
            q.place("FoldPacket", 0, 0, 0)
            if j < 5:
                q.place("FoldPacket", 0.007, 0.128, -0.036, yaw=0.097, roll=0.091)
    for j in range(7):
        f.place(
            "FoldPacket",
            0.048 * (j - 3),
            0.8,
            -0.117,
            -0.493 + j * 0.128,
            tilt=-0.846,
            roll=0.126,
        )
    for i in range(8):
        f.place(
            "FoldPacket",
            -0.179,
            0.567,
            -0.232 + 0.061 * i,
            -pi / 2,
            tilt=-0.836,
            roll=rng.uniform(-0.056, 0.086),
        )
        f.place(
            "FoldPacket",
            -0.176,
            0.705,
            -0.223 + 0.063 * i,
            -pi / 2,
            tilt=-0.894,
            roll=rng.uniform(-0.105, 0.245),
        )


def traycart(f):
    rng = Random(342)
    f.place("BasketRack", 0, 0, 0)
    for i in (-1, 1):
        for j in (-1, 1):
            f.place("Caster", i * 0.297, 0.012, j * 0.177, scale=(0.949, 1.05, 0.949))
    for layer in range(2):
        for x in range(3):
            for j in range(2):
                for k in range(3 if not layer else 6):
                    g = f.local(
                        0.228 * (x - 1) + rng.uniform(-0.015, 0.015),
                        0.201 + 0.277 * layer + 0.069 * k,
                        0.086 * (j * 2 - 1) + rng.uniform(-0.007, 0.007),
                        yaw=0.021 * (j - 1) + rng.uniform(-0.12, 0.12),
                    )
                    g.place("LiddedTray", 0, 0, 0)
                    g.place("PiePair", 0, 0.006, 0)
    for i in range(3):
        g = f.local(
            (i - 1) * 0.189,
            0.885 + 0.036 * (i % 2),
            0.022,
            yaw=-0.293 - 0.377 * i,
            roll=(1 - i) * 0.167,
        )
        g.place("LiddedTray", 0, 0, 0)
        g.place("PiePair", 0, 0.006, 0)
    price(f.local(0.03, 0.557, 0.184), 0, 0.151)
    f.box("Satin", 0.03, 0.503, 0.191, 0.021, 0.093, 0.012)
    f.round("Satin", -0.084, 1.512, -0.175, 0.006, 1.919, n=24)
    caption(f.local(-0.105, 0.978, -0.121, tilt=-0.157), "BakedTuber", 0.307, 0.274)


def wreaths(f, seed):
    rng = Random(seed)
    f.place("BreadBasket", 0, 0, 0)
    for j in range(6):
        h = f.local(0, 0.014, 0, yaw=pi * j / 3)
        q = h.local(0, 0, 0.092, yaw=0.186, tilt=0.176 + rng.uniform(-0.09, 0.196))
        q.place("TwistBag", 0, 0, 0)
        q.place("CookieStack", 0, 0, 0)
    q = f.local(0, 0.034, 0.012, tilt=-0.18)
    q.place("TwistBag", 0, 0, 0)
    q.place("CookieStack", 0, 0, 0)
    price(f.local(-0.008, 0.086, 0.159, tilt=-0.28), 1 + seed % 3, 0.093)


def table():
    m.part = "MarketTable"
    rng = Random(731)
    f = Front(16.62, 6.021, -12.622)
    f.box("CaseFoot", 0, 0.053, -0.382, 1.986, 0.105, 0.784)
    f.box("Birch", 0, 0.42, -0.378, 2.017, 0.696, 0.798)
    f.box("OakLip", 0, 0.738, -0.38, 2.052, 0.046, 0.833)
    f.box("BakeryWall", 0, 0.823, -0.392, 2.039, 0.139, 0.804)
    f.box("Birch", 0, 1.015, -0.684, 2.016, 0.354, 0.151)
    f.box("RiceWall", 0, 1.227, -0.499, 2.044, 0.078, 0.536)
    f.box("Satin", 0, 1.243, -0.233, 2.04, 0.05, 0.041)
    f.box("AmberStrip", 0, 1.207, -0.267, 2.032, 0.013, 0.021)
    f.box("BackGlass", 0, 1.351, -0.706, 2.002, 0.992, 0.029)
    f.sign("Collection", 0.371, 1.663, -0.629, 1.241, 0.493, "Birch", 0.039, 0.018)
    f.sign("Holiday", -0.593, 1.668, -0.627, 0.673, 0.54, "Birch", 0.048, 0.015)
    for j in range(3):
        g = f.local(j * 0.67 - 0.671, 0, 0)
        g.mark("SuperName", 0, 0.834, 0.015, 0.497, 0.091)
        g.box("AmberStrip", 0, 0.742, 0.017, 0.658, 0.014, 0.014)
        for k in (-1, 1):
            g.box("Birch", k * 0.323, 0.824, 0.025, 0.034, 0.129, 0.038)
    for level, y in enumerate((0.894, 1.268)):
        count = 6 if not level else 4
        for j in range(count):
            u = 0.464 + j * 0.091
            for k in range(3):
                kind = 0 if j < 2 else 2 if j == 2 and not level else 1
                f.place(
                    "Wine" + str(kind),
                    u,
                    y,
                    -0.085 - 0.092 * k - 0.217 * level,
                    yaw=rng.uniform(-0.267, 0.269),
                    scale=(1.032, 1.141 + 0.036 * (k % 2), 1.032),
                )
            if level == 0 and not j % 2:
                f.box("LabelPaper", u + 0.008, y + 0.127, -0.034, 0.061, 0.248, 0.019)
                f.mark(
                    "Cellar",
                    u + 0.008,
                    y + 0.129,
                    -0.019,
                    0.05,
                    0.208,
                    area=(kind / 3 + 0.002, 0, (kind + 1) / 3 - 0.002, 1),
                )
            if not j % 2:
                g = f.local(u - 0.045, y + 0.04, -0.011 - 0.211 * level, tilt=-0.067)
                price(g, 4 + kind, 0.103)
                g.box("Sleeve", 0, -0.046, -0.019, 0.092, 0.008, 0.092)
        for i in range(11):
            u = -0.926 + i * 0.121
            for k in range(3):
                if not level and i < 4 and k > 0:
                    continue
                if level and i < 5 and k == 2:
                    continue
                w = 1.167 if k == 2 else 0.94
                idx = (i // 2 + k // 2 + 6 * level) % 13
                f.place(
                    "Parcel" + str(idx),
                    u,
                    y,
                    -0.082 - 0.104 * k - 0.215 * level,
                    scale=(0.97, w, 1.02),
                )
                if (k == 2 or i % 5 == 0) and (not level or i > 4):
                    f.place(
                        "Parcel" + str(idx),
                        u,
                        y + 0.13 * w,
                        -0.082 - 0.104 * k - 0.215 * level,
                        scale=(0.97, w, 1.02),
                    )
            if i % 2 == 1:
                price(
                    f.local(u, y + 0.042, -0.013 - 0.222 * level, tilt=-0.138),
                    8 + i % 4,
                    0.104,
                )
    for i in range(5):
        for j in range(4):
            f.place(
                "Parcel" + str(10 if i % 2 == 0 else 3),
                -0.935 + i * 0.125,
                1.268 + 0.13 * j,
                -0.536,
            )
    # 支柱の台座とワゴンの間に収め、かごの後ろは一段高い棚にする。
    f.box("Birch", 0.019, 0.198, 0.205, 1.322, 0.367, 0.407)
    f.box("Runner", 0.019, 0.382, 0.211, 1.365, 0.027, 0.455, 0.004)
    f.box("Runner", 0.019, 0.191, 0.433, 1.365, 0.381, 0.019)
    for sign in (-1, 1):
        f.box("Runner", 0.019 + 0.672 * sign, 0.191, 0.212, 0.018, 0.378, 0.433)
    for i in range(11):
        g = f.local(-0.621 + 0.128 * i, 0.195, 0.443, yaw=0.018 * i - 0.074)
        g.box("Runner", 0, 0, 0, 0.035, 0.365, 0.013, 0.004)
    for j in range(4):
        wreaths(f.local(-0.476 + 0.329 * j, 0.396, 0.269), 46 + j)
    f.box("Birch", -0.132, 0.441, 0.055, 1.697, 0.091, 0.078)
    for i in range(13):
        g = f.local(-0.919 + i * 0.123, 0.486, 0.065)
        for j in range(2):
            g.place(
                "Parcel" + str((i * 3 // 5) % 8),
                0,
                0.123 * j,
                0,
                scale=(1, 0.939, 0.941),
                yaw=(-1) ** j * 0.043,
            )
        if i % 2 == 0:
            price(g.local(0, 0.159, 0.061), 1 + i % 3, 0.092)
    # 左端にはかご一つ分の幅がないので、カップを載せる棚を独立させる。
    f.box("Birch", -0.781, 0.871, 0.059, 0.491, 0.044, 0.247)
    for x in (-0.954, -0.616):
        f.box("OakLip", x, 0.799, 0.075, 0.03, 0.134, 0.113)
    for i in range(4):
        q = f.local(-0.921, 0.895 + 0.131 * i, -0.183)
        for j in range(4 - i):
            q.place("Parcel10", j * 0.138, 0, 0, yaw=0.098 * (1 - j))
            q.place("Parcel0", j * 0.138, 0, -0.157, yaw=0.089 * (1 - j))
    for i in range(9):
        q = f.local(
            -0.92 + 0.097 * i, 0.9, -0.009, tilt=0.138, roll=0.091 * (i % 3 - 1)
        )
        q.place("TwistBag", 0, 0, 0)
        q.place("CookieStack", 0, 0, 0)
    caption(f.local(-0.125, 0.734, 0.057, tilt=-0.118), "BakedToday", 0.123, 0.197)
    f.box("ShelfSteel", 1.203, 0.426, -0.352, 0.469, 0.845, 0.707)
    f.box("Frame", 1.193, 0.856, -0.34, 0.463, 0.043, 0.713)
    for i in range(4):
        for j in range(2):
            f.place(
                "Wine" + str(0 if i < 2 else 1),
                1.021 + 0.091 * i,
                0.88,
                -0.064 - j * 0.088,
            )
    f.box("Birch", 0.771, 0.379, 0.112, 0.479, 0.044, 0.278)
    f.box("RiceWall", 0.954, 0.213, 0.093, 0.107, 0.377, 0.219)
    for j in range(3):
        g = f.local(1.234, 0.899 + 0.342 * j, -0.623)
        g.box("Frame", 0, -0.018, 0, 0.395, 0.027, 0.372)
        g.round("Polish", -0.167, 0.151, -0.172, 0.008, 0.363, n=23)
        g.round("Polish", 0.167, 0.151, -0.172, 0.008, 0.363, n=23)
        wreaths(g, 8 + j)
    for k in range(3):
        for j in range(3):
            h = f.local(
                0.62 + 0.137 * j, 0.413 + 0.143 * k, 0.106, roll=0.044 * (j - 1)
            )
            h.place("FoldPacket", 0, 0, 0)
    for i in range(4):
        for j in range(3):
            f.place(
                "BakeryCup",
                -0.976 + 0.11 * i,
                0.894 + j * 0.111,
                0.104 + (0.013 if i % 2 else 0),
            )
    for j in range(5):
        g = f.local(-0.878 + 0.188 * j, 0.043, 0.002)
        g.box("Angle", 0, 0.116, 0, 0.184, 0.212, 0.11)
        g.box("Birch", 0, 0.124, 0.069, 0.171, 0.202, 0.029)
        g.round("Polish", 0, 0.188, 0.091, 0.011, 0.021, Z, n=24)
    for j in range(3):
        g = f.local(0.475 + 0.182 * j, 0.92, 0.063)
        g.mark("BottleNote", 0, 0.084, 0.0, 0.068, 0.171)
        g.box("Sleeve", 0, 0.003, -0.029, 0.077, 0.007, 0.079)
        g.box("Sleeve", 0, 0.081, 0.003, 0.081, 0.169, 0.008)
    dolly(Front(15.379, 6.021, -12.821), 321)
    dolly(Front(18.438, 6.021, -12.812), 21)
    traycart(Front(17.929, 6.028, -12.454))
    # 短い辺が正面を向く吊り下げ札。上下には透明な押さえを付ける。
    g = Front(17.846, 7.912, -12.909).local(0, 0, 0, yaw=1.328)
    hang(g, "Holiday", 0.348, 0.574, 0.241, reverse=True)
    g = Front(15.942, 8.062, -12.21).local(0, 0, 0, yaw=-1.123)
    hang(g, "Holiday", 0.347, 0.545, 0.133, reverse=True)
    for j in range(2):
        rack(Front(16.092 + j * 0.997, 6.021, -15.422), j + 2)
    caption(Front(16.592, 7.921, -15.07), "TeaTime", 1.739, 0.362)
    for i in range(2):
        for j in range(3):
            q = f.local(1.688, 0.943 + 0.309 * i, -0.27 - j * 0.56)
            q.box("CaseFoot", 0, -0.034, 0, 0.419, 0.037, 0.529)
            q.box("Stanchion", -0.206, -0.474, 0, 0.026, 0.934, 0.42)
            wreaths(q, j + i + 8)
    for sign in (-1, 1):
        f.round("Brush", 0.531 * sign, 1.732, -2.521, 0.013, 0.576, n=26)


def build():
    cabinets()
    roof()
    till()
    table()
