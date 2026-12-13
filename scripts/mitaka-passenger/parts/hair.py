"""選んだ顔の頭皮から毛束を生やす。角度は額が 0、本人の左耳が π/2。"""

from math import cos, exp, pi, sin, tau

import numpy as np
from mathutils import Vector
from mesh import Surface, blend, ease, material, texture

VARIANTS = {
    key: {"slot": "hair"}
    for key in ("bob", "ponytail", "fade", "side-part", "center-part", "salt-pepper")
}

ORIGIN = Vector((0, 1.606, 0.036))
HEAD = {"head": 1}
DOWN = Vector((0, -1, 0))
DENSE, LOCK, WISP, FINE = range(4)


def strands(key):
    # 同じ密度でも明るさと白髪の割合を変え、隣の束との境に濃淡を残す。
    rng = np.random.default_rng(784)
    h, w = 768, 128
    atlas = np.zeros((h, 8 * w, 4), dtype=np.float32)
    v = (np.arange(h)[:, None] + 0.5) / h
    u = (np.arange(w)[None, :] + 0.5) / w
    for i in range(8):
        tile = atlas[:, i * w : (i + 1) * w]
        tinted = i >= 4
        level = 0.145 if tinted else 0.109
        if key == "fade" and tinted:
            level *= 1.84
        if key == "bob":
            level *= 0.78
        if key in ("ponytail", "center-part"):
            level *= 1.23
        for _ in range((155, 78, 32, 9)[i % 4]):
            start = rng.uniform(0.046, 0.954)
            line = 0.5 + (start - 0.5) * (1 - 0.23 * v)
            line += rng.uniform(-0.03, 0.03) * np.sin(v * 4)
            line += rng.uniform(-0.038, 0.038) * v**2
            tip = rng.uniform(0.7, 1)
            opacity = np.clip(1.6 - abs(u - line) * w - v * 0.6, 0, 1)
            opacity *= np.clip((tip - v) * 16, 0, 1) * np.clip(v * 18, 0, 1)
            color = level * rng.uniform(0.61, 1.47) * np.array([1, 0.826, 0.746])
            if key == "salt-pepper" and rng.random() < (0.68 if tinted else 0.22):
                color = rng.uniform(0.44, 0.81) * np.array([1, 0.986, 0.954])
            tile[:, :, :3] += color * opacity[:, :, None]
            tile[:, :, 3] += opacity
        tile[:, :, :3] /= np.maximum(0.01, tile[:, :, 3:])
        tile[:, :, :3] *= (0.56 + 0.56 * np.sin(v * 2.2))[:, :, None]
    return texture("Strands-" + key, np.minimum(1, atlas))


def direction(a, b):
    return Vector((sin(a) * cos(b), sin(b), cos(a) * cos(b)))


def hairline(a, key):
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
            0.24,
            0.035,
            -0.29,
            -0.125,
            -0.052,
            -0.04,
            -0.21,
            -0.52,
            -0.76,
            -0.825,
            -0.794,
        ],
    )
    if key == "salt-pepper":
        b += 0.16 * exp(-(((abs(a) - 0.64) / 0.38) ** 2))
    return b + 0.019 * sin(6 * a) + 0.011 * sin(15 * a) + 0.007 * cos(24 * a)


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

    def ribbon(self, path, width, density, light=0.33, taper=0.4):
        # V 軸が根元から毛先を向くようにし、折り返しでも帯の左右を保つ。
        tile = density + (4 if self.rng.random() < light else 0)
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
            for u in (0, 1):
                p = center + across * ((u - 0.5) * width * (1 - taper * t**2))
                k = self.cards.add(
                    p, weight, ((tile + 0.01 + 0.98 * u) / 8, 0.004 + 0.992 * t)
                )
            if j:
                self.cards.f.append((k - 3, k - 1, k, k - 2))

    def wisps(self):
        # 輪郭に沿う少数の細い毛は、下の束から浮かせて先をばらす。
        r = self.rng
        for _ in range(270):
            a = r.uniform(-pi, pi)
            b = r.uniform(0.68, 1.53)
            spread = r.normal(0, 0.135)
            height = r.uniform(0.013, 0.024)
            if self.key in ("fade", "salt-pepper"):
                height *= 0.82
            if self.key == "ponytail":
                spread += 0.6 * sin(a)
            end = max(hairline(a + spread, self.key), b - r.uniform(0.26, 0.88))
            path = []
            for j in range(10):
                t = j / 9
                n = direction(a + spread * t, b + (end - b) * t)
                path.append(self.scalp(n, -0.00031 + height * sin(t * 2.17)))
            self.ribbon(path, r.uniform(0.0014, 0.0028), FINE, taper=0.78)

    def roots(self):
        # 地肌の色を変えず、短い毛の長さと密度で生え際をぼかす。
        r = self.rng
        fade = self.key == "fade"
        if fade:
            # 刈り上げは長い束が被さらないので、後頭部の短い毛を均等に敷く。
            for i in range(164):
                a = tau * i / 164 - pi
                b = hairline(a, self.key) + r.uniform(0.16, 0.22)
                while b < 0.48:
                    path = [
                        self.scalp(direction(a + 0.02 * t, b - 0.14 * t), 0.00083)
                        for t in (0, 0.33, 0.67, 1)
                    ]
                    self.ribbon(
                        path,
                        0.008,
                        DENSE,
                        1 - ease((b - hairline(a, self.key)) / 0.59),
                        taper=0.18,
                    )
                    b += 0.067
        for layer, count in enumerate((4400, 2900)):
            for _ in range(count):
                a = r.uniform(-pi, pi)
                edge = hairline(a, self.key)
                b = (
                    r.uniform(edge + 0.08, 1.55)
                    if layer == 0
                    else edge + r.uniform(-0.04, 0.38)
                )
                front = ease((cos(a) - 0.36) / 0.38)
                top = ease((b - 0.04) / 0.64)
                length = r.uniform(0.15, 0.36) * (1 if layer == 0 else 0.48)
                lift = r.uniform(0.0018, 0.0042)
                if fade:
                    scale = 0.47 + 0.53 * top
                    length *= scale
                    lift *= scale
                sweep = 0.09 * sin(a) + r.normal(0, 0.032)
                end = max(
                    hairline(a + sweep, self.key) + r.uniform(-0.02, 0.12), b - length
                )
                if layer:
                    end = max(edge - 0.035, b + length * (2 * front - 1))
                    sweep += 0.06 * sin(a)
                if b - edge < 0.075:
                    tile, width = FINE, 0.0032
                elif layer or b - edge < 0.19:
                    tile, width = WISP, 0.005
                else:
                    tile, width = DENSE, 0.008
                if abs(end - b) + abs(sweep) < 0.04:
                    continue
                path = []
                for j in range(5):
                    t = j / 4
                    n = direction(a + sweep * t, b + (end - b) * t)
                    path.append(self.scalp(n, -0.00024 + lift * sin(2.65 * t)))
                light = 1 - ease((b - edge) / 0.62) if fade else 0.58 - 0.48 * top
                self.ribbon(path, width, tile, light)

    def short(self):
        r = self.rng
        fade = self.key == "fade"
        grey = self.key == "salt-pepper"
        for _ in range(2450):
            a = r.uniform(-pi, pi)
            edge = hairline(a, self.key)
            b = r.uniform(max(0.17 if fade else -0.77, edge + 0.035), 1.55)
            top = ease((b - 0.11) / 0.63)
            front = ease((cos(a) - 0.26) / 0.58)
            flow = 0.2 * sin(a)
            length = r.uniform(0.26, 0.49)
            height = 0.004 + 0.009 * top
            if fade:
                flow = -0.19 * sin(a) + 0.08
                height = (0.002 + 0.014 * top) * r.uniform(0.6, 1.25)
                length *= 0.63
            elif grey:
                flow += front * (0.68 if a > -0.31 else -0.44)
                height += 0.008 * front
            else:
                length += 0.28 * top
                flow += front * (-0.79 if a < 0.56 else 0.46)
                height += 0.01 * front
            flow = flow * (0.48 + 0.61 * top) + r.normal(0, 0.051)
            height *= r.uniform(0.78, 1.15)
            limit = hairline(a + flow, self.key) + r.uniform(0.035, 0.22)
            if not grey:
                limit -= (0.14 if fade else 0.26) * front
            end = max(limit, b - length)
            if grey and front > 0.5 and b - edge < 0.33:
                end = b + 0.32 * front
            elif end > b - 0.04:
                continue
            path = []
            for j in range(9):
                t = j / 8
                n = direction(a + flow * t, b + (end - b) * t)
                path.append(self.scalp(n, -0.00032 + height * sin(2.48 * t)))
            tile = r.choice([LOCK, WISP, FINE], p=[0.46, 0.38, 0.16])
            self.ribbon(path, r.uniform(0.004, 0.009), tile, 0.65 - 0.47 * top, 0.62)

    def parted(self):
        r = self.rng
        bob = self.key == "bob"
        for _ in range(1240):
            side = r.choice([-1, 1])
            a = r.uniform(0.68 if bob else 0.5, pi)
            front = ease((1.39 - a) / 0.81)
            back = ease((a - 1.8) / 0.91)
            # 分け目から左右に弧を描き、耳の手前と後ろで毛先の長さを変える。
            root = Vector(
                (0.128 if bob else -0.045, 1, 1.34 * cos(a) + r.normal(0, 0.094))
            )
            root.x += r.normal(0, 0.048)
            root.normalize()
            a += 0.06 * sin(9 * a) + r.normal(0, 0.028)
            angle = side * a
            height = r.uniform(0.012, 0.019) + 0.003 * front
            loose = r.random() < 0.14
            if loose:
                height *= 1.24
            path = []
            if bob:
                end = 0.08
            else:
                end = max(0.066 - 0.63 * back, hairline(angle, self.key) - 0.4 * front)
                end += r.uniform(-0.12, 0.16)
            dest = direction(angle, end)
            for j in range(15):
                t = j / 14
                n = root.slerp(dest, t)
                n.z += 0.13 * front * sin(pi * t)
                n.normalize()
                lift = height * sin((1.8 if bob else 2.55) * t)
                if bob:
                    lift += 0.0035 * t**3
                path.append(self.scalp(n, lift - 0.00038))
            if bob:
                start, n = path[-1]
                length = r.uniform(0.123, 0.154) + 0.024 * front - 0.019 * back
                curl = r.uniform(0.012, 0.027)
                if loose:
                    length *= r.uniform(0.61, 1.04)
                drift = Vector((0, 0, r.uniform(-0.012, 0.006) + 0.014 * front))
                for j in range(1, 13):
                    t = j / 12
                    radius = 0.004 * sin(pi * t) - curl * t**3
                    p = start + DOWN * (length * t) + radius * n + drift * t**2
                    path.append((p, n))
            tile = FINE if loose else r.choice([DENSE, LOCK, WISP])
            self.ribbon(
                path, r.uniform(0.006, 0.013), tile, taper=0.33 if bob else 0.65
            )

        # 前髪はボブでは眉の上、中央分けでは額を開けてこめかみへ流す。
        for _ in range(340):
            a = r.uniform(-0.86, 0.86)
            start = direction(a * 0.72, r.uniform(0.81, 1.26))
            if bob:
                angle = a - 0.13 + r.normal(0, 0.038)
                end = r.uniform(-0.076, 0.08) - 0.12 * abs(a) + 0.042 * sin(a * 13)
            else:
                angle = (0.43 if a > 0 else -0.43) + a * 0.96
                end = 0.35 - 0.42 * abs(a) + r.uniform(-0.13, 0.08)
            dest = direction(angle, end)
            lift = r.uniform(0.014, 0.026)
            path = []
            for j in range(14):
                t = j / 13
                n = start.slerp(dest, t)
                path.append(self.scalp(n, lift * sin(2.73 * t) - 0.0004))
            self.ribbon(
                path, r.uniform(0.0035, 0.009), r.choice([LOCK, WISP, FINE]), taper=0.54
            )

    def tied(self):
        r = self.rng
        anchor = direction(pi, -0.42)
        knot = self.scalp(anchor, 0.027)[0]
        for _ in range(960):
            a = r.uniform(-pi, pi)
            front = ease((cos(a) - 0.32) / 0.57)
            start = direction(
                a, hairline(a, self.key) + 0.12 * front + r.uniform(0.015, 0.17)
            )
            # 頭頂か耳の上を回り、左右の襟足からも結び目へ引き上げる。
            mid = Vector(
                (1.05 * sin(a), 0.3 + 0.87 * cos(a), -0.45 + 0.7 * cos(a))
            ).normalized()
            loose = r.random() < 0.13
            height = r.uniform(0.009, 0.016) * (1.39 if loose else 1)
            path = []
            fan = Vector((sin(a), cos(a), 0))
            target = knot + fan * r.uniform(0.006, 0.014)
            for j in range(23):
                t = j / 22
                n = (
                    start * (1 - t) ** 2 + mid * (2 * t * (1 - t)) + anchor * t**2
                ).normalized()
                lift = height * sin(2.3 * t) - 0.0004
                p, n = self.scalp(n, lift)
                # 結び目の内側へ通す。方向ベクトルだけを補間すると頭皮で束が途切れる。
                gather = ease((t - 0.69) / 0.31)
                path.append((p.lerp(target, gather), n.lerp(fan, gather).normalized()))
            self.ribbon(
                path,
                r.uniform(0.007, 0.014),
                FINE if loose else r.choice([DENSE, LOCK]),
                taper=0.55,
            )

        # 額から引き上げる毛の根元は幅を絞る。太い束を額まで伸ばすと板の端が見える。
        for _ in range(460):
            a = r.uniform(-1.12, 1.12)
            b = hairline(a, self.key) + r.uniform(-0.097, 0.13)
            sweep = 0.22 * sin(a) + r.uniform(-0.055, 0.13)
            length = r.uniform(0.18, 0.64)
            lift = r.uniform(0.003, 0.012)
            path = []
            for j in range(9):
                t = j / 8
                n = direction(a + sweep * t, b + length * t)
                path.append(self.scalp(n, -0.00032 + lift * sin(2.4 * t)))
            self.ribbon(path, r.uniform(0.001, 0.003), FINE, taper=-0.75)

        # こめかみから耳の手前に細い後れ毛を残す。
        for side in (-1, 1):
            for _ in range(34):
                a = side * r.uniform(1.04, 1.23)
                b = r.uniform(0.17, 0.31)
                length = r.uniform(0.39, 0.91)
                path = []
                for j in range(10):
                    t = j / 9
                    n = direction(
                        a + side * (0.059 * sin(5 * t) - 0.04 * t), b - length * t
                    )
                    path.append(self.scalp(n, -0.0003 + 0.006 * sin(2.2 * t)))
                self.ribbon(path, 0.0025, FINE, taper=0.77)

        # 髪を巻いた結び目。後ろへ出た毛先が弧を描いて首の後ろに落ちる。
        for _ in range(420):
            angle = r.uniform(0, tau)
            length = r.uniform(0.118, 0.17)
            radius = r.uniform(0.004, 0.016)
            twist = r.uniform(-0.7, 0.7)
            path = []
            for j in range(21):
                t = j / 20
                axis = Vector(
                    (0.009 * sin(t * 5), -length * t**1.65, -0.045 * sin(2.4 * t))
                )
                phi = angle + twist * t
                n = Vector(
                    (sin(phi), cos(phi) * cos(1.67 * t), -cos(phi) * sin(1.67 * t))
                )
                p = knot + axis + n * radius * (0.75 + 1.26 * sin(2.7 * t))
                path.append((p, n))
            self.ribbon(
                path, r.uniform(0.005, 0.01), r.choice([DENSE, LOCK, WISP]), taper=0.69
            )
        for _ in range(96):
            phase = r.uniform(0, tau)
            offset = r.uniform(-0.013, 0.001)
            path = []
            for j in range(15):
                t = j / 14
                n = Vector((sin(phase + 4 * t), cos(phase + 4 * t), 0))
                path.append((knot + 0.017 * n + Vector((0, 0, offset + 0.004 * t)), n))
            self.ribbon(path, 0.006, DENSE, 0.08)


def build(ctx, key):
    if key not in VARIANTS:
        raise KeyError(key)
    groom = Groom(ctx.hull, key)
    groom.roots()
    if key == "ponytail":
        groom.tied()
    elif key in ("bob", "center-part"):
        groom.parted()
    else:
        groom.short()
    groom.wisps()
    mat = material("HairCards", (1, 1, 1), 0.515, hair=strands(key))
    groom.cards.build("HairCards", mat, ctx.arm)
