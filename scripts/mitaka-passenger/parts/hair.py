"""選んだ顔の頭皮から毛束を生やす。角度は額が 0、本人の左耳が π/2。"""

from math import cos, exp, pi, sin, tau
from typing import NamedTuple

import numpy as np
from mathutils import Vector
from mesh import Surface, blend, ease, material, texture
from parts.hair_texture import fibers
from parts.hair_volume import HairVolume

# variantOf を付けた部品は元の 7 型で顔と衣服を決めた後に割り当てる。
VARIANTS = {
    "brush-up": {"slot": "hair", "sex": "m", "variantOf": "hair/fade", "age": "adult"},
    "half-up": {"slot": "hair", "sex": "f", "variantOf": "hair/ponytail"},
    "bob": {"slot": "hair", "sex": "f"},
    "center-part": {"slot": "hair", "sex": "m"},
    "comb-over": {"slot": "hair", "sex": "m", "variantOf": "hair/side-part"},
    "fade": {"slot": "hair", "sex": "m"},
    "lob": {"slot": "hair", "sex": "f", "variantOf": "hair/bob"},
    "long": {"slot": "hair", "sex": "f", "variantOf": "hair/bob", "age": "adult"},
    "low-bun": {"slot": "hair", "sex": "f", "variantOf": "hair/ponytail"},
    "pixie": {"slot": "hair", "sex": "f", "variantOf": "hair/bob"},
    "ponytail": {"slot": "hair", "sex": "f"},
    "salt-pepper": {"slot": "hair", "sex": "m"},
    "side-part": {"slot": "hair", "sex": "m"},
    "thinning": {
        "slot": "hair",
        "sex": "m",
        "variantOf": "hair/salt-pepper",
        "age": "older",
    },
    "two-block": {"slot": "hair", "sex": "m", "variantOf": "hair/fade", "age": "adult"},
}

ORIGIN = Vector((0, 1.606, 0.036))
HEAD = {"head": 1}
DOWN = Vector((0, -1, 0))
DENSE, LOCK, WISP, FINE = range(4)


def strands(key):
    # 同じ密度でも明るさと白髪の割合を変え、隣の束との境に濃淡を残す。
    rng = np.random.default_rng(784)
    h, w = 1024, 192
    atlas = np.zeros((h, 8 * w, 4), dtype=np.float32)
    v = (np.arange(h)[:, None] + 0.5) / h
    u = (np.arange(w)[None, :] + 0.5) / w
    for i in range(8):
        tile = atlas[:, i * w : (i + 1) * w]
        if i == 4:
            # 下毛の末端は太い黒線が出ないよう、刈り跡の色に寄せていく。
            grain = rng.uniform(0.84, 1.16, (h, w))
            grain *= 1 + 0.028 * np.sin(170 * u + 4 * v)
            root = 0.19 if key == "salt-pepper" else 0.108
            tone = root * np.array([1, 0.83, 0.75])
            # 生え際では束ごとに終点をずらす。刈り上げた短い毛は
            # 濃い根元、地肌が透ける先端の順に細くする。
            thread = u + 0.027 * np.sin(6 * v + 3 * u) + 0.005 * np.sin(39 * u + 9 * v)
            tips = rng.normal(0, 1, w)
            tufts = np.interp(thread, u[0], tips)
            jitter = 0.008 if key == "fade" else 0.019
            edge = v + jitter * tufts + 0.17 * (grain - 1)
            fade = np.clip((edge - 0.55) / 0.45, 0, 1) ** 1.52
            tile[:, :, :3] = grain[:, :, None] * (
                tone + fade[:, :, None] * (np.array([0.74, 0.56, 0.47]) - tone)
            )
            tile[:, :, 3] = np.clip((0.913 - edge) * 6, 0, 1)
            continue
        tinted = i >= 4
        level = 0.206 if tinted else 0.146
        if key == "fade":
            level *= 1.085 if tinted else 0.84
        if key == "bob":
            level *= 1.04
        if key in ("ponytail", "center-part", "hero"):
            level *= 1.23
        for _ in range((206, 102, 53, 19)[i % 4]):
            # 太い束の中でも数本ずつ寄り、根元と先端で少しほどける。
            start = rng.uniform(0.028, 0.972)
            cluster = np.sin(39 * start + 0.9) + 0.65 * np.sin(81 * start)
            line = 0.5 + (start - 0.5) * (1 - 0.18 * v)
            line += rng.uniform(-0.022, 0.022) * np.sin(v * 4)
            line += 0.019 * cluster * np.sin(v * 3) + rng.uniform(-0.056, 0.056) * v**2
            tip = rng.uniform(0.735, 0.908)
            root = rng.uniform(0.005, 0.081)
            opacity = np.clip(1.75 - abs(u - line) * w - v * 0.64, 0, 1)
            opacity *= np.clip((tip - v) * 14, 0, 1) * np.clip((v - root) * 16, 0, 1)
            tone = rng.uniform(0.65, 1.48) * (1 + 0.14 * cluster)
            color = level * tone * np.array([1, 0.852, 0.795])
            if key == "salt-pepper" and rng.random() < (0.59 if tinted else 0.19):
                color = rng.uniform(0.32, 0.57) * np.array([1, 0.986, 0.954])
            tile[:, :, :3] += color * opacity[:, :, None]
            tile[:, :, 3] += opacity
        tile[:, :, :3] /= np.maximum(0.01, tile[:, :, 3:])
        tile[:, :, :3] *= (0.67 + 0.47 * np.sin(v * 2.23))[:, :, None]
        tile[:, :, 3] = 1 - np.exp(-1.52 * tile[:, :, 3])
    return texture("Strands-" + key, np.minimum(1, atlas))


def direction(a, b):
    return Vector((sin(a) * cos(b), sin(b), cos(a) * cos(b)))


class Trim(NamedTuple):
    # 耳の上と後ろで長い毛を切る仰角、下毛が濃くなるまでの幅、もみあげの下端。
    temple: float
    back: float
    blend: float
    sideburn: float

    def outline(self, a):
        # 耳の手前で細く下がり、耳輪の上を弧でかわしてから襟足へ。
        # 襟足の中央と左右のくぼみは、上からかぶせる毛とは違う位置にする。
        x = abs(a)
        tip = self.sideburn
        angle = np.interp(
            x,
            [
                0.83,
                0.95,
                1.04,
                1.10,
                1.17,
                1.22,
                1.28,
                1.35,
                1.46,
                1.57,
                1.70,
                1.84,
                1.99,
                2.21,
                2.43,
                2.64,
                2.91,
                pi,
            ],
            [
                0.424,
                0.334,
                0.184,
                -0.074,
                tip + 0.031,
                tip,
                tip + 0.051,
                -0.192,
                -0.133,
                -0.117,
                -0.22,
                -0.363,
                -0.49,
                -0.64,
                -0.78,
                -0.823,
                -0.768,
                -0.81,
            ],
        )
        rear = ease((x - 1.86) / 0.58)
        angle += rear * (0.13 * (self.blend - 0.46) + 0.019 * cos(17 * a))
        return angle + 0.016 * sin(6 * a) + 0.008 * sin(19 * a) + 0.007 * cos(37 * a)

    def ledge(self, a):
        # 耳の真上で少し持ち上げる。後頭部では左右から斜めに重なる。
        x = abs((a + pi) % tau - pi)
        rear = ease((x - 1.49) / 1.36)
        return (
            self.temple
            + (self.back - self.temple) * rear
            + 0.06 * cos(3 * (x - 1.6))
            + 0.042 * sin(5 * a)
            + 0.02 * sin(13 * a)
        )


TRIMS = {
    "two-block": Trim(0.26, -0.12, 1.28, -0.38),
    "comb-over": Trim(0.14, -0.40, 0.91, -0.50),
    "side-part": Trim(0.215, -0.46, 0.96, -0.47),
    "center-part": Trim(-0.012, -0.61, 0.66, -0.52),
    "base": Trim(0.32, -0.26, 1.07, -0.45),
    "brush-up": Trim(0.36, -0.23, 1.13, -0.46),
    "fade": Trim(0.46, 0.14, 1.51, -0.325),
    "thinning": Trim(0.18, -0.46, 0.61, -0.46),
    "salt-pepper": Trim(0.15, -0.38, 0.68, -0.52),
}


def hairline(a, key=None):
    # 耳輪の上を通し、もみあげと耳の後ろで別々に下げる。
    a = (a + pi) % tau - pi
    b = np.interp(
        abs(a),
        [
            0,
            0.28,
            0.6,
            0.83,
            1.02,
            1.13,
            1.24,
            1.32,
            1.45,
            1.73,
            1.93,
            2.12,
            2.45,
            2.83,
            pi,
        ],
        [
            0.39,
            0.416,
            0.479,
            0.424,
            0.19,
            -0.074,
            -0.196,
            -0.158,
            -0.052,
            -0.04,
            -0.21,
            -0.52,
            -0.76,
            -0.825,
            -0.794,
        ],
    )
    if key in ("ponytail", "low-bun"):
        # 分け目から額をななめに回り込み、耳の前を少しだけ下げる。
        b -= 0.018 * exp(-(((a - 0.08) / 0.55) ** 2))
        b += 0.047 * exp(-(((a + 0.60) / 0.21) ** 2))
    if key == "salt-pepper":
        b += 0.16 * exp(-(((abs(a) - 0.64) / 0.38) ** 2))
    if key == "thinning":
        b += 0.245 * exp(-(((abs(a) - 0.57) / 0.54) ** 2)) + 0.10 * exp(
            -((a / 0.34) ** 2)
        )
    edge = b + 0.019 * sin(6 * a) + 0.011 * sin(15 * a) + 0.007 * cos(24 * a)
    if key in TRIMS and abs(a) > 0.83:
        # 後退した額からこめかみへ急に落とすと角が立つ。
        side = TRIMS[key].outline(a)
        if key in ("salt-pepper", "thinning"):
            return edge + (side - edge) * ease((abs(a) - 0.83) / 0.32)
        return side
    return edge


class Groom:
    def __init__(self, hull, key):
        self.hull = hull
        self.key = key
        self.cards = Surface()
        self.rng = np.random.default_rng(371)

    def scalp(self, n, lift):
        point = self.hull.ray_cast(ORIGIN, n)[0]
        if point is None:
            raise ValueError(f"頭皮との交点がありません {n}")
        return point + n * lift, n

    def undercoat(self, outline=None):
        # 最初の毛束より前に、頭皮に沿う下毛を一周分だけ置く。
        # V は書き出し後も 0.98 未満に収め、遠景で毛束の間隔が広がっても残す。
        sectors = 12
        for sector in range(sectors):

            def at(u, v, sector=sector):
                a = tau * (sector + u) / sectors - pi
                edge = outline(a) if outline else hairline(a, self.key)
                front = ease((cos(a) - 0.34) / 0.42)
                # 額では生え際を細く、耳上と襟足では刈り上げの幅を広くする。
                span = 0.49 if self.key != "fade" else 1.08
                span += (0.28 - span) * front
                b = pi / 2 + (edge - pi / 2) * (v * (1.52 - 0.52 * v))
                depth = (b - edge) / span
                lift = 0.00027 + 0.0029 * ease(depth)
                p, _ = self.scalp(direction(a, b), lift)
                shade = 0.96 - 0.37 * min(1, depth) - 0.53 * (1 - v)
                self.cards.add(p, HEAD, ((4.06 + 0.88 * u) / 8, shade))

            # 頭頂の一列だけは同じ座標に集まるため三角形で閉じる。
            first = len(self.cards.f)
            self.cards.grid(8, 20, at, flip=True)
            for i in range(first, first + 8):
                self.cards.f[i] = self.cards.f[i][:3]

    def ribbon(self, path, width, density, light=0.33, taper=0.4):
        # V 軸が根元から毛先を向くようにし、折り返しでも帯の左右を保つ。
        tile = density + (4 if self.rng.random() < light and density != DENSE else 0)
        prev = None
        for j, (center, normal) in enumerate(path):
            t = j / (len(path) - 1)
            tangent = path[min(j + 1, len(path) - 1)][0] - path[max(j - 1, 0)][0]
            across = normal.cross(tangent).normalized()
            if prev is not None and prev.dot(across) < 0:
                across.negate()
            prev = across
            weight = HEAD
            if self.key in ("bob", "ponytail") and center.y < 1.54:
                weight = blend("head", "neck_01", 0.44 * ease((1.54 - center.y) / 0.1))
            # 遠くの細い毛は粗いミップを読む。毛先に余白を取り、反対端の毛根を拾うのを防ぐ。
            for u in (0, 1):
                p = center + across * ((u - 0.5) * width * (1 - taper * t**2))
                k = self.cards.add(
                    p, weight, ((tile + 0.01 + 0.98 * u) / 8, 0.004 + 0.906 * t)
                )
            if j:
                self.cards.f.append((k - 3, k - 1, k, k - 2))

    def wisps(self):
        # 輪郭に沿う少数の細い毛は、下の束から浮かせて先をばらす。
        r = self.rng
        for _ in range(226):
            a = r.uniform(-pi, pi)
            b = r.uniform(0.68, 1.53)
            spread = r.normal(0, 0.135)
            height = r.uniform(0.012, 0.021)
            if self.key == "center-part":
                height *= 0.58
            if self.key == "salt-pepper":
                height *= 0.82
            if self.key == "ponytail":
                spread += 0.6 * sin(a)
            end = max(hairline(a + spread, self.key), b - r.uniform(0.26, 0.88))
            path = []
            for j in range(10):
                t = j / 9
                n = direction(a + spread * t, b + (end - b) * t)
                path.append(self.scalp(n, -0.00031 + height * sin(t * 2.17)))
            self.ribbon(path, r.uniform(0.001, 0.0021), FINE, taper=0.84)


# 分け目の左右位置（頭の中心から見た方向）と立ち上がり（m）。
# 同じ分け目でも前に下ろす長さと耳の見せ方を変える。
PARTS = {
    "base": (-0.28, 0.013),
    "side-part": (0.395, 0.021),
    "center-part": (0.024, 0.020),
    "two-block": (-0.145, 0.018),
    "comb-over": (-0.415, 0.024),
    "pixie": (0.30, 0.022),
    "bob": (-0.21, 0.017),
    "lob": (0.32, 0.022),
    "long": (-0.12, 0.015),
    "half-up": (0.04, 0.015),
}
LOOSE = ("bob", "lob", "long", "half-up")
TIED = ("ponytail", "low-bun")
CLOSE = ("two-block", "fade", "brush-up")
FLOWING = (*LOOSE, "ponytail")


class PassengerHair(Groom):
    def __init__(self, hull, key):
        super().__init__(hull, key)
        self.layers = [[], [], [], []]
        self.tips = np.random.default_rng(673)
        self.swing_rng = np.random.default_rng(317)
        self.trim = TRIMS.get(key)
        self.gray = key in ("thinning", "salt-pepper")
        self.volume = HairVolume(key, ORIGIN)

    def scalp(self, n, lift):
        # 頭皮に沿う根元から、頭頂と後頭部で長い毛の弧を持ち上げる。
        # 襟足と耳の脇では元の高さに戻し、薄い型ではつむじを覆わない。
        rear = ease((-n.z - 0.18) / 0.54)
        crown = ease((n.y - 0.12 + 0.42 * rear) / 0.77)
        volume = 0.38 + 0.11 * rear
        if self.key == "thinning":
            volume *= 1 - 0.77 * ease((n.y - 0.50) / 0.35)
        lift *= 1 + volume * crown
        if self.trim:
            # 額の立ち上がりを保ち、こめかみと後頭部の下半分は頭皮の近くに巻く。
            # 先の細い浮き毛にも同じ制約をかける。
            flank = 1 - ease((n.z - 0.36) / 0.36)
            tall = ease((n.y - 0.16 + 0.19 * rear) / 0.78)
            cut = (0.25 + 0.47 * rear) * tall + (0.65 - 0.47 * rear) * tall**2
            if self.key == "two-block":
                cut += 0.56 * ease((n.y - 0.16) / 0.21) * (1 - tall)
            lift *= 1 - flank * (0.75 - 0.75 * cut)
            if self.key == "center-part":
                crest = ease((n.z + 0.05) / 0.44) * ease((n.y - 0.18) / 0.53)
                part = exp(-(((n.x - 0.018) / 0.143) ** 2))
                lift *= 1 + (0.32 - 0.87 * part) * crest
            if self.key == "base":
                lift *= 1 - 0.21 * ease((n.z + 0.05) / 0.45)
        return super().scalp(n, lift)

    def foundation(self):
        # 頭頂を一律に覆わない。分け目に向かって下毛を減らし、
        # つむじが薄い型では頭の中心より少し後ろに地肌を広く見せる。
        key = self.key
        sectors, cols = 16, 6

        def at(u, v):
            a = tau * (sector + u) / sectors - pi
            edge = hairline(a, key)
            front = ease((cos(a) - 0.41) / 0.41)
            span = 0.40
            if self.trim:
                # 耳の上は幅を狭く、もみあげは広くぼかす。下端だけを一様に
                # 延ばすと耳の前が濃い三角形になり、刈った毛の長さが出ない。
                ear = ease((abs(a) - 1.26) / 0.18) * ease((2.31 - abs(a)) / 0.63)
                span = self.trim.blend * (1.06 - 0.39 * ear)
                span += 0.24 * exp(-(((abs(a) - 1.18) / 0.142) ** 2))
            span += (0.19 - span) * front
            b = pi / 2 + (edge - pi / 2) * (v * (1.38 - 0.38 * v))
            depth = ease((b - edge) / span)
            n = direction(a, b)
            lift = 0.00051 + 0.00321 * depth
            if self.trim:
                # 髪型は顔の違う乗客も共用する。もみあげは頬骨の幅の差を見込む。
                lift += 0.0023 * ease((1.39 - abs(a)) / 0.17) * ease(-b / 0.37)
            p, _ = Groom.scalp(self, n, lift)
            shade = 0.947 - 0.54 * depth
            if self.trim:
                side = ease((abs(a) - 0.87) / 0.17)
                # 末端から長い束の下まで、刈り跡の濃さを連続的に増やす。
                fade = 0.924 - 0.472 * min(1, max(0, (b - edge) / span))
                fade -= (
                    0.09
                    * ease((b + 0.22) / 0.42)
                    * exp(-(((abs(a) - 1.16) / 0.238) ** 2))
                )
                shade += side * (fade - shade)
            if key in PARTS and n.y > 0:
                x = PARTS[key][0] * ease((n.z + 0.62) / 0.78)
                gap = 0.063 if key in ("comb-over", "long", "lob") else 0.049
                if key == "center-part":
                    gap = 0.033
                shade += (
                    0.388
                    * exp(-(((n.x - x) / gap) ** 2))
                    * ease((n.z + 0.55) / 0.32)
                    * depth
                )
            elif key == "thinning":
                spot = ((n.x + 0.1) / 0.51) ** 2 + ((n.z + 0.28) / 0.57) ** 2
                spot += 0.061 * sin(15 * n.x + 8 * n.z) + 0.063 * cos(13 * n.z)
                shade += 0.57 * ease((1.53 - spot) / 1.41) * ease((n.y - 0.42) / 0.31)
            raised, shade = self.volume.undercoat(p, min(0.96, shade))
            self.cards.add(raised, self.weights(p), ((4.04 + 0.92 * u) / 8, shade))

        for sector in range(sectors):
            first = len(self.cards.f)
            self.cards.grid(cols, 14, at, flip=True)
            for i in range(first, first + cols):
                self.cards.f[i] = self.cards.f[i][:3]

    def weights(self, p):
        # 肩より下では胸を基準にする。振り向くときに毛先が襟の中を横切らない。
        if p.y >= 1.577:
            return HEAD
        if -0.063 < p.z < 0.008 and p.y > 1.523:
            return blend("head", "neck_01", 0.62 * ease((1.576 - p.y) / 0.052))
        if self.key not in FLOWING:
            return HEAD
        free = ease((1.568 - p.y) / 0.135)
        if self.key == "bob":
            return blend("head", "neck_01", 0.39 * free)
        back = ease((0.023 - p.z) / 0.096)
        chest = free * back * 0.92
        neck = (free - chest) * 0.66
        return {"head": 1 - neck - chest, "neck_01": neck, "spine_03": chest}

    def motion(self, tip):
        # 近い束がばらばらに動かないよう、揺れの大半を毛先の位置で決める。
        # 細くまとまるひとつ結びは、短い間隔で揺れ方を変える。
        x, y, z = tip
        rate = 137 if self.key == "ponytail" else 75
        wave = sin(x * rate + z * 56 + 0.58 * sin(161 * x))
        lag = 0.5 + 0.37 * wave + self.swing_rng.uniform(-0.12, 0.12)
        gain = 1 + 0.21 * cos(124 * x + 59 * y) + self.swing_rng.uniform(-0.09, 0.09)
        return lag, gain

    def group(
        self,
        path,
        width,
        density=LOCK,
        light=0.24,
        taper=0.77,
        inner=False,
        fringe=False,
    ):
        # 太い芯の曲がり方を周囲の数本にも渡す。外の細い束ほど先で
        # 長さと向きをずらし、遠景では芯だけでも輪郭が残るようにする。
        r = self.rng
        if len(path) > 18 and self.key in (*LOOSE, *TIED):
            # 頭皮に沿う部分から重力で下ろす部分へつながる曲率をなだらかにする。
            for _ in range(2):
                path = [
                    path[0],
                    *[
                        (
                            (a[0] + 2 * p + b[0]) * 0.25,
                            (a[1] + 2 * n + b[1]).normalized(),
                        )
                        for a, (p, n), b in zip(path, path[1:], path[2:])
                    ],
                    path[-1],
                ]
        axis = []
        for i, (p, n) in enumerate(path):
            forward = path[min(i + 1, len(path) - 1)][0] - path[max(i - 1, 0)][0]
            across = n.cross(forward).normalized()
            if axis and across.dot(axis[-1]) < 0:
                across.negate()
            axis.append(across)

        # 芯とそこから分けた毛は同じ遅れで揺らす。首より高い毛には揺れを付けない。
        tip = path[-1][0]
        falling = self.key in FLOWING and tip.y < 1.533
        response = self.motion(tip) if falling else (0, 0)

        def filament(kind, width, offset, lift, split, length, taper, seed=r):
            tile = kind + (4 if kind and seed.random() < light else 0)
            if fringe:
                tips = self.tips
                width *= (1.19, 0.59, 0.75, 0.78)[kind] * tips.uniform(0.77, 1.14)
                taper = (
                    tips.uniform(0.83, 0.99)
                    if kind < WISP
                    else tips.uniform(0.44, 0.78)
                )
                length -= (0.204, 0.107, 0.032, 0.009)[kind] + tips.normal(0, 0.046)
                split += tips.normal(0, 0.0039)
                bow = tips.normal(0, 0.0029)
            elif falling:
                tips = self.tips
                # 内側の束は手前で収め、表面の細い束が先で斜めにほどけるようにする。
                taper = (
                    tips.uniform(0.46, 0.64)
                    if kind == DENSE
                    else tips.uniform(0.71, 0.89)
                )
                length += (-0.011, 0, 0.007, 0.024)[kind]
                split += tips.normal(0, 0.0014 + 0.00049 * kind)
                bow = tips.normal(0, 0.00176)
            points = []
            for i, ((p, n), across) in enumerate(zip(path, axis)):
                t = i / (len(path) - 1)
                if fringe and length < 0:
                    # 太い芯は手前で終え、別の房と長さをそろえない。頭に沿う弧の
                    # 途中を使うと、短くしても額の中を横切らない。
                    q = max(0, i * (1 + length * ease(t)))
                    lo = int(q)
                    p = path[lo][0].lerp(path[min(lo + 1, len(path) - 1)][0], q - lo)
                spread = sin(2.38 * t)
                delta = offset * spread + split * t * t
                if fringe:
                    delta += bow * sin(5.9 * t) * ease(t)
                elif falling:
                    delta += bow * sin(8.4 * t) * ease((t - 0.55) / 0.36)
                vertical = lift * sin(2.89 * t)
                center = p + across * delta + n * vertical
                if length and not (fringe and length < 0):
                    center += (p - path[0][0]) * (length * t * t)
                narrowing = t**1.53
                if fringe:
                    narrowing = ease((t - 0.26) / 0.63)
                half = (
                    width
                    * 0.5
                    * (1 - taper * narrowing)
                    * (0.61 + 0.39 * ease(t / 0.26))
                )
                points.append(
                    (center, across * half, self.weights(center), 0.004 + 0.906 * t)
                )
            self.layers[kind].append((tile, points, response))

        filament(density, width, 0, 0, 0, 0, taper)
        if fringe:
            # 芯の横で長さを変えた細い毛を散らし、額の上でほどく。
            tips = self.tips
            for j in range(3 if density < WISP else 2):
                filament(
                    WISP if j == 0 else FINE,
                    tips.uniform(0.00136, 0.00271),
                    tips.normal(0, 0.0038),
                    tips.uniform(0.0009, 0.0027),
                    tips.normal(0, 0.0036),
                    tips.uniform(-0.092, 0.054),
                    tips.uniform(0.56, 0.88),
                    tips,
                )
        if inner or density >= WISP:
            return
        if falling and density == DENSE and self.key != "lob":
            tips = self.tips
            filament(
                WISP,
                tips.uniform(0.0014, 0.0032),
                tips.normal(0, 0.0027),
                tips.uniform(0.0014, 0.0032),
                tips.normal(0, 0.0051),
                tips.uniform(0.007, 0.047),
                0.81,
                tips,
            )
        for j in range(3 if density == DENSE else 2):
            kind = j + 1 if density == DENSE else j + 2
            side = -1 if r.random() < 0.5 else 1
            radius = width * (0.31 if kind == LOCK else 0.56)
            filament(
                kind,
                width * r.uniform(0.47, 0.78)
                if kind == LOCK
                else r.uniform(0.0012, 0.0033),
                side * radius * r.uniform(0.21, 1.03),
                r.uniform(0.0005, 0.00179) * kind,
                r.normal(0, 0.00135 * kind),
                r.uniform(-0.041, 0.063) if kind < FINE else r.uniform(-0.083, 0.061),
                r.uniform(0.66, 0.96),
            )

    def clear(self, p, v):
        # 毛束の中心だけを頭に合わせると両端が耳やこめかみに入る。
        # 外側から耳も含む頭皮へ線を戻し、両端を別々に沿わせる。
        if self.key in LOOSE:
            # 顔の幅と耳輪の高さは顔ごとに異なる。頬の横をすぐ落ちる毛だけ
            # 外へ逃がし、髪全体を大きくするのを避ける。
            side = 1 if p.x > 0 else -1
            x = abs(p.x)
            ear = ease((0.057 - abs(p.z - 0.035)) / 0.032) * ease(
                (0.074 - abs(p.y - 1.567)) / 0.038
            )
            cheek = (
                ease((p.z - 0.037) / 0.034)
                * ease((0.127 - p.z) / 0.035)
                * ease((1.61 - p.y) / 0.051)
            )
            margin = 0.069 + 0.023 * ear + 0.008 * cheek
            reach = (
                ease((x - 0.046) / 0.02)
                * ease((p.z - 0.002) / 0.023)
                * ease((1.641 - p.y) / 0.043)
            )
            p.x += side * reach * max(0.0, margin - x + 0.0015)
            if self.key == "bob":
                # 襟の高い服で下を向いても、内巻きの先は首の手前で止まる。
                arc = ease((0.036 - p.z) / 0.056) * ease((1.556 - p.y) / 0.053)
                back = 0.079 - 0.037 * ease((x - 0.035) / 0.062)
                p.z -= (0.003 + max(0, back + p.z)) * arc
                p.y += 0.009 * arc * ease((1.512 - p.y) / 0.026)
            if self.key != "bob":
                # 顔の脇の段は肩で返し、襟へ向かう途中の毛だけを持ち上げる。
                shoulder = ease((p.z + 0.095) / 0.064)
                rise = 0.017 if self.key == "lob" else 0.029
                p.y += shoulder * rise * ease((1.497 - p.y) / 0.071)
            if self.key in ("half-up", "long"):
                p.x += (
                    side
                    * 0.011
                    * ease((1.52 - p.y) / 0.061)
                    * ease((x - 0.062) / 0.019)
                    * (ease((p.z + 0.09) / 0.061) if self.key == "long" else 1)
                )
        if self.trim and p.y < 1.61:
            # 耳の上をまたぐ細い房は耳輪に差し込まない。前に垂れるもみあげは残す。
            ear = ease((0.024 - abs(p.z - 0.042)) / 0.013) * ease(
                (abs(p.x) - 0.059) / 0.009
            )
            p.y += max(0, 1.598 - p.y) * ear
        # 開いた目を通る線は眼窩の内側に当たる。眉の上の丸みに沿って毛先を下ろす。
        if p.z > 0.091 and abs(p.x) < 0.061 and 1.557 < p.y < 1.626:
            brow = 0.153 - 10.7 * p.x**2
            p.z = max(p.z, brow)
        if p.y < 1.513:
            return p
        n = (p - ORIGIN).normalized()
        q = self.hull.ray_cast(ORIGIN + n * 0.168, -n, 0.13)[0]
        if q is None or q.y < 1.50:
            return p
        tip = ease((v - 0.015) / 0.20)
        margin = 0.00031 + 0.00178 * tip
        if p.z > 0.10 and p.y < 1.633:
            margin += 0.0036 * tip
        if abs(q.x) > 0.068 and q.y < 1.609:
            if self.trim:
                margin += (
                    0.0017
                    * tip
                    * ease((q.z - 0.042) / 0.024)
                    * ease((1.606 - q.y) / 0.045)
                )
            else:
                margin += 0.0026 * tip
        if q.z < 0.012 and q.y < 1.566:
            margin += 0.0021 * tip
        return p + n * max(0, margin + (q - p).dot(n))

    def finish(self):
        # 振り向いたときに細い手前の毛が内側を隠し切らないよう、下毛から順に並べる。
        swing = [(0, 0)] * len(self.cards.v) if self.key in FLOWING else None
        for layer in self.layers:
            for tile, points, response in layer:
                if swing is not None:
                    swing.extend([response] * (2 * len(points)))
                for i, (p, radius, weights, v) in enumerate(points):
                    # 帯の両端を一緒に広げて毛束の間が開かないようにする。
                    # 同じ芯から分かれた毛は、もとの骨の重みと揺れを共有する。
                    left = self.volume.shape(self.clear(p - radius, v), v)
                    right = self.volume.shape(self.clear(p + radius, v), v)
                    self.cards.add(left, weights, ((tile + 0.012) / 8, v))
                    k = self.cards.add(right, weights, ((tile + 0.988) / 8, v))
                    if i:
                        self.cards.f.append((k - 3, k - 1, k, k - 2))
        return swing

    def edge(self):
        # 額は奥向きの生え始めを、耳の前と襟足は手前に落ちる短い毛先を重ねる。
        r = self.rng
        close = self.key in CLOSE
        for i in range(562):
            a = r.uniform(-pi, pi) if i < 240 else r.uniform(-1.38, 1.38)
            edge = hairline(a, self.key)
            if 1.31 < abs(a) < 1.88 or (self.trim and abs(a) > 1.04):
                continue
            front = abs(a) < 0.97
            rise = front and (
                self.key in (*TIED, "brush-up", "comb-over", "salt-pepper", "thinning")
                or r.random() < 0.77
            )
            b = edge + r.uniform(-0.019, 0.116) - 0.042 * rise
            length = r.uniform(0.077, 0.215) * (0.51 if close else 1)
            turn = r.uniform(0.01, 0.17) * sin(a) + r.normal(0, 0.026)
            end = (
                b + length if rise else max(edge - r.uniform(0.014, 0.058), b - length)
            )
            arc = r.uniform(0.0016, 0.004)
            path = [
                self.scalp(
                    direction(a + turn * t, b + (end - b) * t),
                    arc * sin(2.33 * t) + 0.0001,
                )
                for t in (0, 0.25, 0.5, 0.75, 1)
            ]
            self.group(
                path,
                r.uniform(0.0009, 0.0021),
                WISP if i % 4 == 1 else FINE,
                taper=0.92,
            )

    def parting(self):
        # 分け目から左右に倒れる短い毛で、地肌を細く切れ切れに見せる。
        r = self.rng
        part = PARTS[self.key][0]
        for i in range(302):
            side = -1 if i % 2 else 1
            angle = r.uniform(-0.36, 1.10)
            x = part * ease((sin(angle) + 0.62) / 0.78) + r.normal(0, 0.022)
            root = Vector((x, cos(angle), sin(angle))).normalized()
            reach = r.uniform(0.087, 0.32)
            slope = r.uniform(-0.085, 0.15)
            height = r.uniform(0.0035, 0.0084)
            path = []
            for j in range(6):
                t = j / 5
                n = root + Vector((side * reach * t, 0, slope * t))
                path.append(
                    self.scalp(n.normalized(), 0.00014 + height * sin(2.21 * t))
                )
            self.group(path, r.uniform(0.00092, 0.0024), WISP if i % 4 < 2 else FINE)

    def taper(self):
        # 刈り跡から頭頂の長い毛につなぐ。下段ほど短く細くし、耳の上では
        # 根元を少し前に寄せて後ろへ流す。長い束だけで耳を覆わない。
        r = self.rng
        trim = self.trim
        for i in range(642):
            a = 1.04 + (tau - 2.08) * (i + r.random()) / 642
            bottom = hairline(a, self.key)
            top = trim.ledge(a)
            end = bottom + (top - bottom + 0.31) * r.uniform(0.32, 1)
            depth = ease((end - bottom) / (0.8 * trim.blend))
            turn = (0.017 + 0.196 * depth) * sin(a) + r.normal(0, 0.035)
            length = r.uniform(0.067, 0.103) + depth * r.uniform(0.17, 0.37)
            start = max(end + length, hairline(a - turn, self.key) + 0.036)
            height = r.uniform(0.003, 0.006) + 0.007 * depth
            path = []
            for j in range(6):
                t = j / 5
                n = direction(
                    a - turn * (1 - t) + 0.015 * depth * sin(14 * a) * sin(pi * t),
                    start + (end - start) * t,
                )
                path.append(self.scalp(n, 0.00018 + height * sin(2.83 * t)))
            kind = LOCK if depth > 0.42 and i % 3 else WISP
            self.group(
                path,
                r.uniform(0.00057, 0.00098) + depth * 0.0038,
                kind,
                0.67 if self.gray else 0.23,
                0.84,
                inner=True,
            )

    def sideburns(self):
        # 頬側の短い毛は先で少し耳に向かう。左右とも先端だけを細く残す。
        r = self.rng
        long = self.key in ("center-part", "comb-over", "salt-pepper")
        for side in (-1, 1):
            for i in range(64):
                a = 1.215 + r.uniform(-0.112, 0.102)
                edge = hairline(a * side, self.key)
                end = edge + r.uniform(0.012, 0.39) + (0 if long else 0.026)
                slant = r.normal(0.018, 0.027)
                start = end + r.uniform(0.127, 0.22)
                path = []
                for j in range(6):
                    t = j / 5
                    n = direction(
                        side * (a - slant * (1 - t)), start + (end - start) * t
                    )
                    path.append(self.scalp(n, 0.002 + 0.0071 * sin(2.71 * t)))
                kind = LOCK if i % 3 == 0 and long else WISP
                self.group(
                    path,
                    r.uniform(0.00121, 0.00237),
                    kind,
                    0.59 if self.gray else 0.21,
                    0.88,
                    inner=True,
                )

        # 額を出す型では、こめかみにも短い毛の生え始めが見える。
        if self.key in ("brush-up", "fade"):
            for side in (-1, 1):
                for i in range(61):
                    a = r.uniform(0.92, 1.32)
                    b = max(-0.021, hairline(a * side, self.key)) + r.uniform(
                        0.024, 0.23
                    )
                    turn = r.uniform(0.063, 0.24)
                    rise = (
                        r.uniform(0.18, 0.41)
                        if self.key == "brush-up"
                        else r.uniform(0.08, 0.21)
                    )
                    path = []
                    for j in range(7):
                        t = j / 6
                        n = direction((a + turn * t) * side, b + rise * t)
                        path.append(self.scalp(n, 0.00023 + 0.008 * sin(2.43 * t)))
                    self.group(
                        path,
                        r.uniform(0.0011, 0.0026),
                        WISP if i % 3 else FINE,
                        0.31,
                        0.81,
                    )

    def nape(self):
        r = self.rng
        trim = self.trim
        # 耳の後ろで、上の長い毛と下の短い毛の間に斜めの流れを渡す。
        # 長い毛と同じところで切ると、暗い帯がぐるりと一周してしまう。
        for i in range(201):
            a = 1.21 + (tau - 2.42) * (i + r.random()) / 201
            bottom = hairline(a, self.key)
            border = trim.ledge(a)
            fall = r.uniform(0.08, 0.47) if self.key in CLOSE else r.uniform(0.14, 0.59)
            end = border + (bottom - border) * fall
            start = border + r.uniform(0.09, 0.45)
            sweep = 0.24 * sin(a) - 0.115 * sin(4 * a) + r.uniform(-0.039, 0.062)
            if self.key == "fade":
                sweep *= 0.55
            height = r.uniform(0.0036, 0.0056)
            path = []
            for j in range(8):
                t = j / 7
                n = direction(a - sweep * (1 - t), start + (end - start) * t)
                path.append(Groom.scalp(self, n, 0.00019 + height * sin(2.95 * t)))
            kind = WISP if self.key in CLOSE or i % 2 == 0 or fall > 0.43 else LOCK
            self.group(
                path,
                r.uniform(0.0017, 0.0035),
                kind,
                0.64 if self.gray else 0.27,
                0.85,
                inner=True,
            )

    def sides(self):
        # 耳の前でいったん短くし、後ろではえり足へ斜めに重ねる。
        r = self.rng
        for _ in range(273):
            a = 0.9 + (tau - 1.8) * r.random()
            edge = hairline(a, self.key)
            depth = r.uniform(0.12, 0.55)
            b = edge + depth
            turn = sin(a) * r.uniform(0.075, 0.33)
            end = max(
                hairline(a + turn, self.key) + r.uniform(0.003, 0.087),
                b - r.uniform(0.31, 0.56),
            )
            if end > b - 0.036:
                continue
            height = 0.0058 * r.uniform(0.64, 1.1)
            steps = 6
            path = []
            for j in range(steps + 1):
                t = j / steps
                n = direction(a + turn * t, b + (end - b) * t)
                path.append(self.scalp(n, 0.00012 + height * sin(2.38 * t)))
            self.group(path, r.uniform(0.0025, 0.0049), LOCK, 0.33, 0.89)

    def sweep(self, side, f, layer, wave):
        # 七三や耳に掛けた長い髪は、毛先を額の真ん中に落とさない。
        # 分け目からいったん前へ流し、こめかみで耳に回り込ませる。
        r = self.rng
        key = self.key
        part, volume = PARTS[key]
        wide = side * part < 0
        rise, sag, fall = {
            "comb-over": (0.54, 0.308, 0.17),
            "side-part": (0.33, 0.13, 0.09),
            "lob": (0.18, -0.095, -0.24),
            "long": (0.36, 0.098, -0.26),
            "pixie": (0.16, -0.095, -0.245),
        }[key]
        if not wide:
            rise += 0.084
            sag += 0.176
            fall += 0.13
        # 分け目に沿って起点を上下させ、前の束ほど低い円弧を描く。
        s = 1.102 - 0.79 * f + r.uniform(-0.026, 0.026)
        root = Vector(
            (part + side * r.uniform(-0.024, 0.032), cos(s), sin(s))
        ).normalized()
        q = 0.036 * wave + r.normal(0, 0.015)
        middle = direction(0.73 * part + 0.083 * side, rise + (0.98 - rise) * f + q)
        outer = direction(0.88 * side, sag + (0.70 - sag) * f + q)
        tip = direction(
            side * (1.19 + 0.36 * f + r.uniform(-0.08, 0.06)), fall + 0.14 * f + q
        )
        height = volume * (0.44 + 0.52 * f + 0.11 * layer + 0.13 * wave)
        path = []
        for j in range(17):
            t = j / 16
            inv = 1 - t
            n = (
                root * inv**3
                + middle * (3 * t * inv**2)
                + outer * (3 * t**2 * inv)
                + tip * t**3
            )
            arc = sin(pi * t)
            n.y -= (0.036 * wave + 0.092 * (1 - f) ** 2) * arc
            n.x += side * 0.059 * wave * sin(2 * pi * t)
            if key == "comb-over" and wide:
                # 広い側で根元を起こし、こめかみで寝かせる。
                height_scale = 0.89 + 0.74 * sin(pi * t) * (1 - 0.63 * f)
            else:
                height_scale = 1
            lift = height * height_scale * sin(2.90 * t) + 0.001 * arc
            path.append(self.scalp(n.normalized(), lift + 0.00025))
        kind = (DENSE, LOCK, WISP)[layer]
        # 少し透ける短い毛だけを額の下側まで出す。
        if f < 0.16:
            kind = WISP if f > 0.11 else FINE
        width = (
            (0.011, 0.006, 0.0036)[layer]
            * r.uniform(0.69, 1.18)
            * (0.21 + 0.79 * ease(f / 0.19))
        )
        self.group(path, width, kind, 0.18 + 0.08 * layer, 0.86)

    def fringe(self, side, f, part):
        # 分け目の左右で額へ掛かる長さを変える。中央分けは根元に空きを残す。
        wide = side * part <= 0
        roll = sin(pi * f)
        angle = part + (side * 1.19 - part) * f
        if self.key == "base":
            angle += 0.135 * (1 - f) + 0.061 * sin(12 * f)
            b = 0.232 - 0.108 * roll - 0.045 * f if wide else 0.256 - 0.085 * f
            b += 0.056 * sin(18 * f + side)
            bow = -0.07
        elif self.key == "center-part":
            angle += side * (0.084 + 0.081 * roll) * (1 - f)
            b = 0.362 * exp(-((f / 0.29) ** 2)) - 0.106 - 0.183 * f + 0.032 * side
            bow = -0.137
        elif self.key == "two-block":
            b = -0.028 - 0.142 * roll + 0.059 * (side + 1) + 0.139 * f**3
            angle += 0.208 * (1 - f) + 0.035 * sin(13 * f)
            bow = -0.043
        elif self.key == "half-up":
            angle += 0.081 * roll + 0.057 * (1 - f) + 0.015 * sin(11 * f)
            b = 0.061 - 0.14 * roll - 0.151 * f + 0.063 * sin(12 * f + side)
            bow = -0.093
        elif self.key == "side-part":
            angle += side * (0.41 + 0.18 * roll) * (1 - f)
            b = 0.231 - 0.278 * roll - 0.224 * f
            bow = -0.205
        elif self.key == "pixie":
            angle += side * (0.31 + 0.12 * roll) * (1 - f)
            b = 0.18 - 0.189 * roll - 0.301 * f**2
            bow = -0.19
        elif self.key == "lob":
            angle += side * (0.40 + 0.15 * roll) * (1 - f)
            b = 0.222 - 0.229 * roll - 0.49 * f * f
            bow = -0.136
        else:
            angle += (0.066 + 0.033 * side) * (1 - f)
            b = -0.018 - 0.078 * roll - 0.32 * f**3 + 0.066 * exp(-((f / 0.24) ** 2))
            bow = -0.14
        return angle, b, bow * ease(f / 0.53)

    def canopy(self):
        r = self.rng
        key = self.key
        part, volume = PARTS[key]
        loose = key in LOOSE
        close = key == "two-block"
        # 遠景にも残る芯より表面の房を密にする。横へ流す髪は前髪の
        # 枝分かれが少ないため、流す側に多く植える。
        for side in (-1, 1):
            swept = key in ("comb-over", "long") or (
                key in ("side-part", "pixie", "lob") and side * part > 0
            )
            counts = (125, 144, 106) if swept else (117, 137, 94)
            for layer, count in enumerate(counts):
                for i in range(count):
                    f = (i + r.random()) / count
                    a = f * pi
                    fringe = a < 1.16
                    back = ease((a - 1.58) / 1.02)
                    sideburn = 1 - ease((a - 1.1) / 0.7)
                    wave = sin(15 * a + 0.72 * side + 0.46 * sin(29 * a))
                    curl = cos(9 * a + side)
                    if fringe and swept:
                        self.sweep(side, a / 1.16, layer, wave)
                        continue
                    if fringe:
                        angle, end, bow = self.fringe(side, a / 1.16, part)
                        end += (
                            0.028 * wave
                            + 0.025 * sin(37 * a)
                            + r.uniform(-0.052, 0.055)
                        )
                        end += (0.082, 0.007, -0.082)[layer]
                        if not loose:
                            end = max(end, -0.188 if abs(angle) < 0.74 else -0.27)
                    else:
                        angle = side * (a + 0.037 * sin(a) + 0.022 * wave)
                        if self.trim:
                            end = self.trim.ledge(angle)
                            if key == "comb-over":
                                end += 0.088 * (1 - back) * (-side)
                            angle += (
                                side
                                * (0.13 * sin(a) + 0.043 * curl)
                                * ease((a - 1.19) / 0.58)
                            )
                            # 長い束を同じ高さで止めると、襟足に黒い縁が出る。
                            # 芯は早めに切り、外の細い房を刈り跡に重ねる。
                            end += (0.084, -0.047, -0.146)[layer]
                        elif key == "pixie":
                            end = -0.22 + (hairline(angle, key) + 0.081) * back
                        else:
                            end = 0.096
                        end += 0.054 * wave + r.uniform(-0.085, 0.071)
                        if self.trim:
                            end += back * (0.075 * curl + r.uniform(-0.056, 0.076))
                        bow = 0.11 * sin(a) + 0.085 * curl
                        if self.trim:
                            bow += 0.13 * sin(a) * back - 0.101 * (1 - back)
                    angle += r.normal(0, 0.043 if fringe else 0.023)
                    if loose and not fringe:
                        # 耳を覆う髪は肩へ下ろす前に鉛直に近づける。
                        start = (
                            1.25
                            if key == "half-up"
                            else 0.78
                            if key == "long"
                            else 0.86
                        )
                        angle = (
                            side * (start + (pi - start) * (a - 1.16) / (pi - 1.16))
                            + 0.022 * wave
                        )
                        end = 0.096
                    # 耳上を通る束と前髪が同じ根元から自然に分かれるようにする。
                    s = 0.776 - 1.26 * f + 0.033 * curl + r.normal(0, 0.061)
                    if self.trim:
                        s -= 0.16 * back
                        if key == "base":
                            s += 0.212 * sideburn + 0.043 * wave
                    x = part * ease((sin(s) + 0.62) / 0.78)
                    x += side * r.uniform(-0.017, 0.026) + 0.013 * sin(7 * s)
                    root = Vector((x, cos(s), sin(s))).normalized()

                    # 外側の毛も地肌から生やす。内側より少しずつ高く弧を描く。
                    height = volume * (0.74 + 0.15 * layer + 0.15 * wave + 0.125 * curl)
                    height += r.uniform(-0.0014, 0.0017)
                    if close:
                        height += (0.004 - 0.008 * ease((a - 0.48) / 0.65)) * sideburn
                    if fringe:
                        if key in ("pixie", "lob"):
                            height *= 0.75
                        if key == "center-part":
                            height *= 1.08 + 0.072 * side - 0.16 * a
                        if key == "side-part":
                            height *= 0.87 - 0.17 * a
                    else:
                        height *= 1 - 0.14 * back
                        if self.trim:
                            height *= 0.73 if key != "two-block" else 0.96
                            if key in ("side-part", "comb-over") and part * side > 0:
                                height *= 0.62
                    tip = direction(angle, end)
                    lower = key == "half-up" and not fringe
                    steps = 6 if lower else 14 if loose else 12
                    path = []
                    for j in range(steps + 1):
                        t = j / steps
                        arch = sin(pi * t)
                        place = t + 0.066 * arch if fringe else t
                        n = root.slerp(tip, place)
                        n.x += side * (bow + 0.034 * wave) * arch
                        if fringe:
                            n.x += (
                                0.048
                                * curl
                                * sin(2.31 * pi * t)
                                * ease((t - 0.22) / 0.58)
                            )
                        n.z += (0.141 * sideburn - 0.096 * back + 0.025 * wave) * arch
                        if self.trim and not fringe:
                            n.z += (0.059 * curl - 0.056 * sin(a)) * arch
                        if fringe and key == "center-part":
                            n.x += side * (0.093 * sin(tau * t) + 0.061) * arch
                        n.normalize()
                        if lower:
                            # 下ろす段は耳の上から生やし、束ねる段と頭頂で交差させない。
                            n = direction(
                                angle - 0.051 * (1 - t) * side, 0.51 - 0.414 * t
                            )
                            lift = 0.003 + (height - 0.001) * ease(t)
                        elif fringe:
                            # 額を離れて伸びた毛も、眉の上で内側に巻いて顔に近づける。
                            inward = ease((t - 0.42) / 0.58)
                            lift = height * sin(3.06 * t) * (1 - 0.38 * inward)
                            lift += 0.0041 * inward
                        elif loose:
                            lift = height * sin(1.68 * t) + 0.002 * t**3
                        else:
                            lift = height * sin(2.69 * t) + 0.002 * arch
                        path.append(self.scalp(n, lift + 0.00031))
                    if loose and not fringe:
                        self.cascade(path, angle, layer, wave)
                    tile = (DENSE, LOCK, WISP)[layer]
                    width = (0.0144, 0.0073, 0.0036)[layer] * r.uniform(0.75, 1.21)
                    if self.trim and not fringe:
                        # 外側へ広げたときも太い芯の間から向こうの景色を見せない。
                        width *= 0.83 if not layer else 0.71
                    self.group(
                        path,
                        width
                        * (
                            (0.58 if key in ("side-part", "pixie", "lob") else 0.72)
                            if fringe
                            else 1
                        ),
                        tile,
                        0.19 + 0.11 * layer,
                        0.885 if fringe else 0.43 if not layer else 0.81,
                        fringe=fringe,
                    )

    def temples(self):
        # 分け目から耳へ払う内側の毛。下ろす前髪と短い側頭部の境を斜めにつなぐ。
        part, height = PARTS[self.key]
        r = self.rng
        for sign in (-1, 1):
            for i in range(52):
                u = (i + r.random()) / 52
                s = 0.59 - 0.69 * u + r.normal(0, 0.061)
                start = Vector((part + sign * 0.078, cos(s), sin(s))).normalized()
                a = sign * (0.91 + 0.92 * u)
                edge = self.trim.ledge(a)
                b = max(hairline(a, self.key) + 0.07, edge + r.uniform(-0.13, 0.066))
                end = direction(a, b)
                peak = height * (0.56 + r.uniform(-0.143, 0.26))
                path = []
                for j in range(12):
                    t = j / 11
                    n = start.slerp(end, t)
                    n.z += 0.22 * sin(pi * t) + 0.035 * sin(14 * u + 5 * t)
                    path.append(
                        self.scalp(n.normalized(), 0.00027 + peak * sin(t * 2.76))
                    )
                self.group(
                    path,
                    r.uniform(0.005, 0.009) * (1.5 if i % 2 else 1),
                    DENSE if i % 2 else LOCK,
                    0.18,
                    0.89,
                    inner=True,
                )

    def sweep_lining(self):
        # 額を横切る前髪と耳へ下ろす毛の間は、上から背景が見えやすい。
        # 分け目の脇から斜めに芯を渡し、七三分けでは毛先を額の上で止める。
        part, height = PARTS[self.key]
        high = self.key == "comb-over"
        for i in range(24):
            u = (i + 0.5) / 24
            s = 0.47 + (0.45 if high else 0.64) * u
            root = Vector((part + 0.055, cos(s), sin(s))).normalized()
            end = direction(1.28, 0.58 - (0.23 if high else 0.49) * u)
            peak = height * (0.61 + 0.14 * u + 0.051 * sin(24 * u))
            path = []
            for j in range(13):
                t = j / 12
                n = root.slerp(end, t)
                n.z += (0.22 * u + 0.061) * sin(t * pi)
                lift = 0.0004 + peak * sin(2.68 * t)
                path.append(self.scalp(n.normalized(), lift))
            self.group(path, 0.013, DENSE, taper=0.61, inner=True)

    def inner_layer(self):
        # 耳から下は地肌に沿う下毛がない。表面と少し異なる向きに重ね、
        # 横から見たときも首の後ろまで細い束のすき間が貫通しないようにする。
        outer = self.layers[DENSE]
        self.layers[DENSE] = []
        r = self.rng
        edge = 1.43 if self.key == "half-up" else 1.01 if self.key == "long" else 0.934
        for i in range(154):
            angle = edge + (tau - 2 * edge) * (i + r.uniform(0.14, 0.86)) / 154
            a = angle - tau if angle > pi else angle
            path = []
            for j in range(6):
                t = j / 5
                n = direction(a - 0.14 * sin(a) * (1 - t), 0.606 - 0.51 * t)
                path.append(self.scalp(n, 0.002 + 0.008 * ease(t)))
            self.cascade(path, a, 1.25, 0.43 * sin(8 * a + 1.8))
            self.group(path, r.uniform(0.016, 0.022), DENSE, taper=0.51, inner=True)
        self.layers[DENSE].extend(outer)

    def cascade(self, path, a, layer, wave):
        r = self.rng
        key = self.key
        first, n = path[-1]
        side = 1 if a > 0 else -1
        front = 1 - ease((abs(a) - 0.83) / 0.83)
        back = ease((abs(a) - 1.33) / 0.86)
        drop = ease(
            (abs(a) - (1.02 if key == "long" else 1.25))
            / (1.03 if key == "long" else 0.81)
        )
        # 頬の横から始まる一段目は顎で返し、下の段は耳の後ろを通して背に流す。
        # 毛を一本ずつ乱すだけでは、離れて見ると平均の高さで切りそろって見える。
        # 束の集まりごとに長さと内巻きの向きを変え、その中でさらに長短を付ける。
        lock = sin(7 * a + 0.61 * cos(14 * a) + 0.73 * layer)
        lock += 0.38 * sin(18 * a + 0.5 - 1.17 * layer)
        center = ease((abs(a) - 1.88) / 1.28)
        if key == "bob":
            length = 0.134 - 0.013 * back + 0.018 * front + 0.0045 * lock
        elif key == "half-up":
            length = 0.157 + 0.04 * back + 0.022 * center + 0.0105 * lock
        elif key == "lob":
            length = 0.153 + 0.041 * drop + 0.003 * lock
        else:
            length = 0.114 + 0.159 * drop + 0.029 * back - 0.021 * front
            length += 0.041 * center + 0.012 * lock
        length *= (
            1 + 0.029 * wave + 0.018 * sin(19 * a) - 0.037 * layer + r.normal(0, 0.036)
        )
        bend = r.uniform(0.016, 0.024) + 0.006 * cos(12 * a)
        drift = 0.012 * front + 0.006 * wave + r.normal(0, 0.0039)
        steps = 21 if key == "long" else 16
        for j in range(1, steps + 1):
            t = j / steps
            d = length * t
            arc = sin(pi * t)
            # 耳の前を通る毛は耳たぶより外へ。肩の高さで首へ折り返さない。
            radius = 0.004 * arc + 0.0036 * wave * sin(t * 5)
            if key == "bob":
                radius -= bend * t * t
            elif key == "lob":
                radius += bend * (1.19 * ease((t - 0.59) / 0.41) - 0.55 * arc)
            else:
                radius += 0.0057 * sin(2.74 * pi * t + 1.72 * a) * ease(t / 0.44)
                radius -= bend * (1 - drop) * t * t
            p = first + DOWN * d + n * radius
            p.z += drift * t * t
            if key == "lob":
                p.z += 0.008 * sin(2.86 * t + 6 * a) * arc
                p.x += side * 0.006 * sin(15 * a + 3 * t) * arc
            if key == "bob":
                p.z += 0.008 * cos(a * 5) * arc + 0.006 * t * t
            elif key == "long":
                p.z += 0.005 * front * arc - 0.017 * front * t * t
            p.x += side * 0.004 * wave * arc
            curl = ease((t - 0.61) / 0.39)
            p.x += (
                (0.0061 if key in ("long", "half-up") else 0.0028)
                * curl
                * sin(9 * a + 4 * t)
            )
            p.z -= 0.006 * curl * cos(12 * a + 1.1) * front
            pull = ease((d - 0.018) / 0.152)
            if key != "bob":
                # 背中側は襟をよけ、側面は肩の上で自然に広がる。
                outer = ease((abs(a) - 1.08) / 0.98)
                p.z -= (
                    pull * outer * (0.009 + 0.043 * (1 - ease((abs(a) - 2.045) / 1.08)))
                )
                p.x += side * 0.011 * pull * sin(abs(a))
            if key in ("long", "half-up"):
                # 鎖骨より下の毛先は背中の丸みに沿わせる。
                fall = ease((d - 0.088) / 0.156)
                target = -0.098 - 0.054 * ease((d - 0.15) / 0.19) + 0.017 * (1 - back)
                over = 0.005 * sin(abs(a)) * ease((d - 0.119) / 0.17)
                p.z += (target - p.z + 0.009 * wave + radius * n.z - over) * fall
                p.z -= (0.0041 * lock + 0.004) * curl * back
                p.z -= (
                    0.029
                    * ease((d - 0.051) / 0.093)
                    * ease((abs(a) - 1.14) / 0.7)
                    * (1 - fall)
                )
                p.x += side * 0.008 * sin(abs(a)) * fall
                p.x += (0.0057 * sin(12 * a - layer * 0.93 + 4.2 * t)) * curl * back
            path.append((p, n))

    def gather(self):
        r = self.rng
        bun = self.key == "low-bun"
        anchor = direction(pi, -0.40 if bun else -0.28)
        knot = self.scalp(anchor, 0.021 if bun else 0.029)[0]
        # こめかみから耳の上へ、襟足からは上向きにすくい、後頭部で束ねる。
        for i in range(466):
            a = tau * (i + r.random()) / 466 - pi
            front = ease((cos(a) - 0.28) / 0.62)
            start = direction(a, hairline(a, self.key) + r.uniform(-0.018, 0.086))
            mid = Vector(
                (
                    1.05 * sin(a) + 0.21 * front,
                    0.31 + 0.87 * cos(a),
                    -0.45 + 0.7 * cos(a),
                )
            ).normalized()
            height = 0.012 + 0.0013 * sin(17 * a) + r.uniform(-0.0014, 0.0021)
            if bun:
                height += 0.0007
            fan = Vector((sin(a + 0.18), cos(a + 0.18), 0))
            target = knot + fan * r.uniform(0.007, 0.016)
            path = []
            for j in range(23):
                t = j / 22
                n = (
                    start * (1 - t) ** 2 + mid * (2 * t * (1 - t)) + anchor * t * t
                ).normalized()
                lift = height * sin(2.5 * t) + 0.00027
                p, n = self.scalp(n, lift)
                gather = ease((t - 0.68) / 0.32)
                path.append((p.lerp(target, gather), n.lerp(fan, gather).normalized()))
            self.group(
                path,
                r.uniform(0.0072, 0.011),
                DENSE if i % 2 == 0 else LOCK,
                0.24,
                0.68,
            )

        # 分け目から一度額に沿って下ろし、横へ払う。耳の前には束ねない短い毛も残す。
        part = 0.16 if bun else -0.36
        for side in (-1, 1):
            wide = part * side < 0
            count = 88 if wide else 46
            for i in range(count):
                f = (i + r.random()) / count
                root = direction(part + r.uniform(-0.17, 0.17), 0.97 - 0.49 * f)
                low = (0.28 if wide else 0.34) + 0.28 * (1 - f) ** 1.18
                low += 0.019 * sin(16 * f) + r.uniform(-0.034, 0.034)
                if bun:
                    low += 0.12 * f
                center = direction(0.35 * side if wide else 0.72 * side, low)
                tip = direction(
                    side * r.uniform(1.20, 1.54), low - r.uniform(0.061, 0.198)
                )
                height = 0.013 - 0.006 * f + r.uniform(-0.0027, 0.0021)
                path = []
                for j in range(15):
                    t = j / 14
                    n = root * (1 - t) ** 2 + center * (2.8 * t * (1 - t)) + tip * t * t
                    n.y -= (
                        0.014 + (0.012 if bun else 0.064) * f + 0.023 * sin(15 * f)
                    ) * sin(pi * t)
                    n.x += side * 0.052 * sin(2 * pi * t)
                    path.append(
                        self.scalp(n.normalized(), height * sin(2.72 * t) + 0.00021)
                    )
                self.group(
                    path,
                    r.uniform(0.0027, 0.0056) * (1 - 0.72 * ease((f - 0.56) / 0.36)),
                    DENSE
                    if f < 0.44 and i % 2 == 0
                    else LOCK
                    if f < 0.61
                    else WISP
                    if f < 0.81
                    else FINE,
                    0.24,
                    0.88,
                )
            for i in range(52):
                a = side * r.uniform(0.98, 1.23)
                b = r.uniform(0.17, 0.43)
                length = r.uniform(0.39, 0.88) + (0.16 if bun else 0)
                path = []
                for j in range(12):
                    t = j / 11
                    n = direction(
                        a + side * (0.081 * sin(5 * t) - 0.046 * t), b - length * t
                    )
                    path.append(self.scalp(n, 0.007 * sin(2.4 * t) + 0.00021))
                self.group(
                    path, r.uniform(0.00084, 0.0028), WISP if i % 4 == 0 else FINE
                )

        count = 193 if bun else 166
        for i in range(count):
            angle = tau * (i + r.random()) / count
            path = []
            radius = r.uniform(0.014, 0.022)
            if bun:
                # 結び目を中心にひねって巻く。後ろから見た輪の真ん中に毛先を差し込む。
                turn = r.uniform(2.21, 3.72)
                for j in range(23):
                    t = j / 22
                    phi = angle + turn * t
                    size = 0.012 + (0.021 + 0.49 * radius) * sin(3.69 * t)
                    n = Vector(
                        (
                            sin(phi) * sin(pi * t * 1.48),
                            cos(phi) * sin(pi * t * 1.48),
                            cos(pi * t * 1.48),
                        )
                    )
                    p = knot + Vector(
                        (
                            sin(phi) * size * 1.17,
                            cos(phi) * size * 0.89 - 0.007,
                            -0.059 * ease(t / 0.83) + 0.022 * t**6,
                        )
                    )
                    path.append((p, n))
            else:
                length = r.uniform(0.146, 0.191)
                twist = r.uniform(-0.78, 0.69)
                for j in range(19):
                    t = j / 18
                    phi = angle + twist * t
                    axis = Vector(
                        (0.011 * sin(t * 5), -length * t**1.56, -0.057 * sin(2.53 * t))
                    )
                    n = Vector(
                        (sin(phi), cos(phi) * cos(1.67 * t), -cos(phi) * sin(1.67 * t))
                    )
                    axis.x += 0.0071 * sin(2 * angle + 0.8) * t**3
                    axis.z -= 0.0067 * cos(3 * angle) * t**3
                    path.append(
                        (knot + axis + n * radius * (0.71 + 0.75 * sin(2.7 * t)), n)
                    )
            self.group(
                path,
                r.uniform(0.0064, 0.011),
                DENSE if i % 2 == 0 else LOCK,
                0.22,
                0.51,
            )
        # 上から集めた毛の先は透けるので、結び目の芯を後頭部まで差し込む。
        # 横を向いたときも、髪を結わえたところから背景が抜けないようにする。
        for i in range(32):
            path = []
            for j in range(11):
                t = j / 10
                phase = tau * i / 32 + t
                n = Vector((sin(phase), cos(phase), 0))
                radius = 0.012 + 0.003 * cos(tau * t)
                if bun:
                    radius *= 1 - 0.94 * ease((t - 0.49) / 0.34)
                span = 0.071 if bun else 0.053
                axis = Vector((0, 0.006 - 0.012 * t, 0.026 - span * t))
                path.append((knot + axis + radius * n, n))
            self.group(path, 0.01, DENSE, taper=0.37, inner=True)

        # 髪でゴムの上を巻く。
        for i in range(39):
            phase = tau * i / 39
            path = []
            for j in range(13):
                t = j / 12
                n = Vector((sin(phase + 4 * t), cos(phase + 4 * t), 0))
                path.append((knot + 0.018 * n + Vector((0, 0, -0.013 + 0.009 * t)), n))
            self.group(path, 0.005, LOCK, 0.13)

    def loose_ends(self):
        # 大きい房と同じ向きの細い毛を、途中の高さから数本ずつ分岐させる。
        # ほつれは等間隔に置かず、一部を寄せて別の房との間にすき間を残す。
        r = self.rng
        key = self.key
        part = PARTS[key][0] if key in PARTS else 0.32 if key == "low-bun" else -0.41
        short = key in ("two-block", "base", "center-part", "half-up", "bob")
        fallen = key in ("long", "lob", "half-up", "low-bun")
        for side in (-1, 1):
            wide = side * part <= 0
            count = 18 if wide else 12
            for i in range(count):
                f = (i + r.random()) / count
                angle = part + (side * 1.11 - part) * f
                bow = 0.12 * side
                end = 0.31 - 0.32 * f
                if short:
                    end = 0.051 - 0.206 * f - 0.087 * sin(pi * f)
                    if key == "center-part":
                        end += 0.32 * (1 - f) ** 3
                        angle += 0.149 * side * (1 - f)
                    if key == "base":
                        end += 0.172
                    if key == "bob":
                        end += 0.061 - 0.19 * f * f
                    if key == "two-block":
                        angle += 0.14 * (1 - f)
                    if key == "half-up":
                        angle += 0.14 * side * (1 - f)
                    bow = 0.037 * side
                elif key == "pixie":
                    end = (0.174 if wide else 0.36) - 0.23 * sin(pi * f) - 0.37 * f * f
                    angle += 0.22 * side * (1 - f)
                    bow = 0.125 * side
                elif key in ("long", "lob"):
                    angle += 0.31 * side * (1 - f)
                    end = (0.22 if wide else 0.39) - 0.51 * f - 0.09 * sin(pi * f)
                    if key == "lob":
                        end -= 0.079
                elif key == "comb-over":
                    end += 0.095
                else:
                    angle += 0.28 * side * (1 - f)
                    end = 0.35 - 0.32 * f - (0.14 if wide else 0.05) * sin(pi * f)
                end += 0.048 * sin(18 * f + side) + r.normal(0, 0.023)
                start = direction(part + r.normal(0, 0.09), r.uniform(0.65, 1.1))
                for j in range(4):
                    phi = angle + r.normal(0, 0.026)
                    b = end + r.normal(0, 0.039)
                    if abs(phi) < 0.74:
                        b = max(-0.18, b)
                    top = (0.013 + 0.005 * sin(pi * f)) * r.uniform(0.86, 1.19)
                    if key == "base":
                        top *= 0.69
                    tip = direction(phi, b)
                    path = []
                    for k in range(13):
                        t = k / 12
                        n = start.slerp(tip, t)
                        n.x -= bow * sin(pi * t)
                        n.y -= 0.045 * sin(2 * pi * t) * sin(pi * t)
                        p = self.scalp(n.normalized(), 0.00052 + top * sin(2.65 * t))
                        path.append(p)
                    # 耳の手前だけは頬骨を越えておろし、目の前には掛けない。
                    if fallen and f > 0.77 and abs(phi) > 0.81:
                        q, n = path[-1]
                        drop = (f - 0.73) * r.uniform(0.103, 0.227)
                        for k in range(1, 6):
                            t = k / 5
                            out = Vector(
                                (side * 0.006 * sin(t * 2.15), -drop * t, 0.007 * t * t)
                            )
                            path.append((q + out, n))
                    kind = (
                        WISP if j == 0 and key not in ("comb-over", "low-bun") else FINE
                    )
                    if (
                        key in ("lob", "pixie", "side-part", "half-up")
                        and j == 0
                        and i % 2 == 0
                    ):
                        kind = LOCK
                    self.group(path, r.uniform(0.00074, 0.00234), kind, 0.31, 0.89)

    def brush(self):
        r = self.rng
        # 額の根元を立ち上げ、上に来てから斜め後ろへ寝かせる。
        for i in range(615):
            a = r.uniform(-1.22, 1.22)
            f = r.random()
            start = direction(
                a,
                max(0.122, hairline(a, self.key)) + 0.51 * f + r.uniform(0.026, 0.091),
            )
            side = sin(a)
            end = Vector(
                (0.80 * side + 0.38, 1 - 0.25 * abs(side), -0.14 - 0.64 * f)
            ).normalized()
            top = ease((1.31 - abs(a)) / 0.63)
            height = (0.006 + 0.023 * top + 0.004 * sin(10 * a - 6 * f)) * r.uniform(
                0.72, 1.13
            )
            path = []
            for j in range(12):
                t = j / 11
                n = start.slerp(end, t)
                n.z += 0.192 * sin(tau * t) * top * (1 - f)
                n.x += (0.12 * side - 0.082 * sin(9 * a)) * sin(pi * t)
                # 頂点を越えた毛先をつむじ側へ寝かせ、後ろの毛とのすき間を閉じる。
                lift = height * sin(2.64 * t) * (1 - 0.81 * ease((t - 0.485) / 0.515))
                path.append(self.scalp(n.normalized(), lift + 0.00041))
            # 生え際の真上に太い帯の根元を置かず、細い毛から徐々に起こす。
            width = r.uniform(0.0048, 0.0093) * (0.38 + 0.62 * ease(f / 0.35))
            kind = WISP if f < 0.085 else DENSE if i % 5 == 0 else LOCK
            self.group(path, width, kind, 0.28, 0.86)
        for i in range(465):
            a = r.uniform(1.21, tau - 1.21)
            b = r.uniform(0.51, 1.35)
            overlap = ease((b - 0.76) / 0.52) * ease((-cos(a) + 0.23) / 0.93)
            start = direction(a, b + 0.24 * overlap)
            end = direction(
                a + 0.25 * sin(a), self.trim.ledge(a) + r.uniform(-0.12, 0.29)
            )
            path = []
            height = r.uniform(0.006, 0.014) + 0.006 * overlap
            for j in range(9):
                t = j / 8
                path.append(
                    self.scalp(start.slerp(end, t), height * sin(2.39 * t) + 0.00024)
                )
            self.group(path, r.uniform(0.0035, 0.008), LOCK, 0.26, 0.88)

    def half_up(self):
        # 耳より上の髪だけを後ろで束ね、下の髪に短い尾を重ねる。
        r = self.rng
        knot = Vector((0, 1.607, -0.087))
        for i in range(278):
            a = 2.82 * (i + r.random()) / 278 - 1.41
            f = cos(1.085 * a)
            start = direction(
                a - 0.09 * sin(a), 0.055 + 0.62 * f + r.uniform(-0.064, 0.093)
            )
            mid = Vector(
                (sin(a) * 1.12, 0.16 + 0.98 * f, -0.18 + 0.21 * f)
            ).normalized()
            rest = direction(pi, 0.067)
            n0 = Vector((sin(a), cos(a), 0))
            dest = knot + n0 * r.uniform(0.005, 0.013)
            height = 0.016 + 0.0029 * sin(16 * a) + r.normal(0, 0.0016)
            height -= 0.0028 * ease((abs(a) - 0.89) / 0.49)
            path = []
            for j in range(23):
                t = j / 22
                n = (
                    start * (1 - t) ** 2 + mid * (2.19 * t * (1 - t)) + rest * t * t
                ).normalized()
                p, n = self.scalp(n, height * sin(1.91 * t) + 0.0013)
                # 先端は透明になるため、結び目を通った後で毛先を下げる。
                pack = ease((t - 0.41) / 0.40)
                target = dest + DOWN * (0.028 * ease((t - 0.71) / 0.29))
                point = p.lerp(target, pack)
                if 0.31 < t < 0.84:
                    # 直線で結び目へ近づけると、後頭部の丸みを横切ってしまう。
                    radial = (point - ORIGIN).normalized()
                    base = self.scalp(radial, 0.013 * ease((t - 0.31) / 0.15))[0]
                    point += radial * max(0, (base - point).dot(radial))
                path.append((point, n.lerp(n0, pack).normalized()))
            self.group(
                path,
                r.uniform(0.0075, 0.011),
                DENSE if i % 2 == 0 else LOCK,
                0.26,
                0.54,
            )
        # 耳の前から後ろへ、結び切れない細い毛を重ねる。
        for side in (-1, 1):
            for i in range(88):
                f = r.uniform(0, 1)
                start = direction(side * r.uniform(0.64, 1.11), 0.16 + 0.33 * f)
                sideway = direction(
                    side * r.uniform(1.28, 1.68), r.uniform(-0.16, 0.08) + 0.21 * f
                )
                end = direction(side * r.uniform(1.91, 2.97), r.uniform(-0.35, 0.18))
                height = r.uniform(0.018, 0.026)
                path = []
                for j in range(16):
                    t = j / 15
                    n = (
                        start * (1 - t) ** 2
                        + sideway * (2.6 * t * (1 - t))
                        + end * t * t
                    )
                    n.y += 0.037 * sin(2 * pi * t + 8 * f)
                    path.append(
                        self.scalp(n.normalized(), height * sin(2.15 * t) + 0.0014)
                    )
                self.group(
                    path,
                    r.uniform(0.0016, 0.0053),
                    LOCK if i % 4 == 0 else WISP,
                    0.27,
                    0.91,
                )
        # 短い巻き毛で結び目を覆い、下ろした髪に尾をなじませる。
        for i in range(48):
            a = tau * i / 48
            path = []
            for k in range(9):
                t = k / 8
                n = Vector((sin(a + 2 * t), 0, cos(a + 2 * t)))
                path.append(
                    (knot + n * 0.013 + Vector((0, 0.004 - 0.015 * t, -0.004)), n)
                )
            self.group(path, 0.006, DENSE, 0.07, 0.48)
        for i in range(93):
            phase = r.uniform(-pi, pi)
            length = r.uniform(0.147, 0.193)
            path = []
            for j in range(15):
                t = j / 14
                n = Vector((sin(phase + 0.69 * t), 0, cos(phase + 0.69 * t)))
                tail = Vector((0.009 * sin(5 * t), -length * t, -0.018 * sin(2.47 * t)))
                path.append((knot + tail + n * (0.007 + 0.017 * sin(2.81 * t)), n))
            self.group(
                path,
                r.uniform(0.0047, 0.0094),
                DENSE if i % 3 == 0 else LOCK,
                0.3,
                0.76,
            )

    def crown(self):
        # 額から束ねた毛は後頭部で左右に広がる。その下には、つむじから結び目に
        # 向かって寝かせた短い毛を渡し、房のすき間から黒い下毛だけがのぞくのを防ぐ。
        r = self.rng
        for i in range(92):
            x = (i + r.random()) / 92 - 0.5
            height = r.uniform(0.007, 0.010)
            path = []
            for j in range(16):
                t = j / 15
                angle = 0.36 - 2.13 * t
                n = Vector(
                    (
                        x * (1.18 - 0.93 * t * t) + 0.06 * sin(4.7 * t),
                        cos(angle),
                        sin(angle),
                    )
                )
                path.append(self.scalp(n.normalized(), 0.0005 + height * sin(2.53 * t)))
            self.group(path, 0.0106, DENSE if i % 2 else LOCK, 0.27, 0.51, inner=True)

    def thinning(self):
        # 薄いところにも地肌に沿う細い毛と、片側から横切る長い毛を少しだけ残す。
        r = self.rng
        for i in range(442):
            x = r.uniform(-0.94, 0.49)
            z = r.uniform(-1.04, 0.42)
            start = Vector((x, 1, z)).normalized()
            extent = r.uniform(0.18, 0.91)
            bend = 0.17 * sin(z * 7) + r.uniform(-0.26, 0.16)
            path = []
            for j in range(9):
                t = j / 8
                n = start + Vector((t * extent, 0, bend * t - 0.114 * t * t))
                path.append(
                    self.scalp(n.normalized(), 0.00037 + 0.0048 * sin(2.41 * t))
                )
            self.group(
                path,
                r.uniform(0.0012, 0.0036),
                LOCK if i % 8 == 0 else FINE if i % 3 else WISP,
                0.55,
                0.86,
            )

    def back(self):
        # つむじの下は短い房だけだと下毛が島状に残る。後ろへ寝る毛の下に
        # 流れの通った束を敷き、耳の上から襟足まで明るさをつなぐ。
        r = self.rng
        count = 425 if self.key == "thinning" else 334
        for i in range(count):
            a = 1.14 + (tau - 2.28) * (i + r.random()) / count
            edge = hairline(a, self.key)
            top = (0.71 if self.key == "thinning" else 1.12) + r.uniform(-0.088, 0.12)
            if i % 5 == 0:
                b = top
                end = edge + r.uniform(0.133, 0.32)
            elif i % 2:
                b = top
                end = max(edge + 0.103, b - r.uniform(0.66, 1.12))
            else:
                b = min(top, edge + r.uniform(0.66, 1.32))
                end = edge + r.uniform(0.143, 0.275)
            turn = sin(a) * 0.172 + 0.094 * cos(8 * a) + r.normal(0, 0.044)
            height = r.uniform(0.0021, 0.0051)
            path = []
            for j in range(10):
                t = j / 9
                n = direction(
                    a - turn * (1 - t) + 0.047 * sin(15 * a) * sin(pi * t),
                    b + (end - b) * t,
                )
                path.append(self.scalp(n, 0.0005 + height * sin(2.7 * t)))
            self.group(
                path,
                r.uniform(0.0039, 0.0068),
                DENSE if i % 3 == 0 else LOCK,
                0.5,
                0.91,
            )

    def crop(self):
        r = self.rng
        thin = self.key == "thinning"
        fade = self.key == "fade"
        # つむじから斜めに寝かせる。薄い型は上だけ本数を減らし、短い白髪を残す。
        crown = Vector((-0.13, 0.93, -0.31)).normalized()
        for i in range(1540):
            a = r.uniform(-pi, pi)
            edge = hairline(a, self.key)
            if fade:
                low = self.trim.ledge(a)
            else:
                # 耳の上や後ろで白い房だけが地肌に残らないよう、表面の毛は
                # 生え際から離して植え、下の短い毛へつなぐ。
                low = max(edge + 0.25, 0.124 - 0.52 * ease((abs(a) - 1.8) / 0.69))
                low *= ease((abs(a) - 0.79) / 0.29)
            b = r.uniform(max(edge + 0.049, low), 1.56)
            root = direction(a, b)
            spot = ease((root.dot(crown) - 0.70) / 0.228) if thin else 0
            if r.random() < 0.82 * spot:
                continue
            front = ease((root.z + 0.27) / 0.61)
            top = ease((b + 0.07) / 0.77)
            if fade:
                guide = Vector(
                    (0.51 * front + 0.024, -0.89 + 0.38 * front, -0.79 + 1.68 * front)
                )
            else:
                guide = Vector(
                    (0.71 * front + 0.12 * sin(a), -0.98 + 1.26 * front, -0.61)
                )
            guide.x += 0.073 * sin(a * 17 + b * 5) + r.normal(0, 0.043)
            tangent = (guide - root * root.dot(guide)).normalized()
            length = (0.15 + 0.325 * top) * r.uniform(0.65, 1.13)
            if fade:
                border = max(edge, low - 0.16)
                length = min(
                    length, b - border + r.uniform(0.037, 0.104) + 0.025 * sin(a * 9)
                )
            elif abs(a) > 1.08:
                length = min(length, 0.77 * (b - edge - 0.093))
            height = (0.002 + 0.011 * top) * r.uniform(0.66, 1.13)
            height *= 0.59 if fade else 0.63 if thin else 0.91
            path = []
            for j in range(8):
                t = j / 7
                n = root * cos(length * t) + tangent * sin(length * t)
                path.append(self.scalp(n, 0.00016 + height * sin(2.13 * t)))
            light = 0.15 if fade else 0.62 - 0.18 * top
            kind = WISP if spot > 0.26 or i % 3 == 1 else LOCK
            self.group(path, r.uniform(0.0019, 0.0044), kind, light, 0.94)


def grow(hull, arm, key):
    groom = PassengerHair(hull, key)
    groom.foundation()
    if key in TIED:
        groom.gather()
    else:
        if groom.trim:
            groom.taper()
            groom.sideburns()
            groom.nape()
        else:
            groom.sides()
        if key in PARTS:
            groom.parting()
            groom.canopy()
            if groom.trim:
                groom.temples()
            if key == "half-up":
                groom.half_up()
        elif key == "brush-up":
            groom.brush()
        else:
            groom.crop()
    if key in PARTS or key in TIED:
        groom.loose_ends()
    groom.edge()
    if groom.gray:
        groom.back()
    if key in TIED:
        groom.crown()
    if key == "thinning":
        groom.thinning()
    if key in LOOSE:
        groom.inner_layer()
    if key in ("lob", "pixie", "comb-over"):
        groom.sweep_lining()
    swing = groom.finish()
    mat = material("HairCards", (1, 1, 1), 0.515, hair=fibers())
    obj = groom.cards.build("HairCards", mat, arm)
    if swing is not None:
        obj.data.attributes.new("_swing", "FLOAT2", "POINT").data.foreach_set(
            "vector", np.asarray(swing, np.float32).ravel()
        )


def build(ctx, key):
    if key not in VARIANTS:
        raise KeyError(key)
    grow(ctx.hull, ctx.arm, key)
