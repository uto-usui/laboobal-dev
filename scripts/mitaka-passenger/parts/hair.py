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
        if key == "fade":
            level *= 1.52 if tinted else 0.8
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
    if key == "center-part":
        # 襟足は中央を少し長くし、左右の束の終わりを揃えない。
        b += ease((abs(a) - 2.04) / 0.56) * (
            0.092 * sin(3 * a) ** 2 + 0.043 * cos(11 * a) + 0.022 * sin(26 * a)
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
            self.ribbon(path, r.uniform(0.0014, 0.0028), FINE, taper=0.78)

    def fade(self):
        r = self.rng
        # 短い毛は位置の偏りがそのまま斑点になる。間隔をそろえ、各区画の中でずらす。
        rows, cols = 56, 420
        for row in range(rows):
            for col in range(cols):
                a = tau * (col + r.random()) / cols - pi
                edge = hairline(a, self.key)
                b = edge + (1.56 - edge) * (row + r.random()) / rows
                front = ease((cos(a) - 0.38) / 0.39)
                # 耳と襟足から上がるにつれて、毛丈・幅と一本の束に含む毛の数を増やす。
                span = 0.69 + 0.4 * ease((-edge - 0.03) / 0.64)
                thick = ease((b - edge) / (span * (1 - front) + 0.15 * front))
                length = (0.026 + 0.078 * thick**1.6) * r.uniform(0.8, 1.2)
                lift = 0.00039 + 0.0019 * thick
                # 隣り合う密度を混ぜ、刈り上げに横縞を作らない。
                density = int(3 * (1 - thick**1.36) + r.random())
                end = max(edge + r.uniform(-0.03, 0.025), b - length)
                if end > b - 0.012:
                    continue
                path = []
                for j in range(4):
                    t = j / 3
                    n = direction(a + 0.25 * length * sin(a) * t, b + (end - b) * t)
                    path.append(self.scalp(n, lift * (0.16 + sin(1.9 * t))))
                self.ribbon(
                    path, 0.00127 + 0.0033 * thick**1.6, density, 1 - thick, taper=0.27
                )

        # つむじの前は前方やや横へ、後ろは襟足へ寝かせる。放射状の短い弧を避ける。
        crown = Vector((-0.19, 0.92, -0.34)).normalized()
        for _ in range(1430):
            a = r.uniform(-pi, pi)
            b = r.uniform(
                max(0.27 + 0.12 * sin(a) ** 2, hairline(a, self.key) + 0.06), 1.56
            )
            n = direction(a, b)
            front = ease((n.z + 0.28) / 0.64)
            top = ease((b - 0.15) / 0.62)
            along = Vector((0.64, -0.38, 1))
            guide = (-crown).lerp(along, front * 0.9 + 0.1 * top)
            guide.x += r.uniform(-0.085, 0.085)
            tangent = (guide - n * n.dot(guide)).normalized()
            length = (0.128 + 0.37 * top) * r.uniform(0.79, 1.14)
            lift = (0.0011 + 0.0095 * top) * r.uniform(0.82, 1.11)
            path = []
            for j in range(10):
                t = j / 9
                ray = n * cos(length * t) + tangent * sin(length * t)
                path.append(self.scalp(ray, lift * sin(1.94 * t) - 0.00028))
            tile = r.choice([LOCK, WISP, FINE], p=[0.34, 0.48, 0.18])
            self.ribbon(path, r.uniform(0.0035, 0.0072), tile, 0.14, 0.76)

    def roots(self):
        # 地肌の色を変えず、短い毛の長さと密度で生え際をぼかす。
        r = self.rng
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
                if self.key == "center-part" and abs(a) > 1.39 and b - edge < 0.33:
                    # 下毛の密度も先端に向けて落とし、長い束の間から首が見えるようにする。
                    end = max(edge + r.uniform(-0.045, 0.14), end)
                    tile = FINE if b - edge < 0.23 else WISP
                    width *= 0.51
                if abs(end - b) + abs(sweep) < 0.04:
                    continue
                path = []
                for j in range(5):
                    t = j / 4
                    n = direction(a + sweep * t, b + (end - b) * t)
                    path.append(self.scalp(n, -0.00024 + lift * sin(2.65 * t)))
                light = 0.58 - 0.48 * top
                self.ribbon(path, width, tile, light)

    def short(self):
        r = self.rng
        grey = self.key == "salt-pepper"
        for _ in range(2450):
            a = r.uniform(-pi, pi)
            edge = hairline(a, self.key)
            b = r.uniform(max(-0.77, edge + 0.035), 1.55)
            top = ease((b - 0.11) / 0.63)
            front = ease((cos(a) - 0.26) / 0.58)
            flow = 0.2 * sin(a)
            length = r.uniform(0.26, 0.49)
            height = 0.004 + 0.009 * top
            if grey:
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
                limit -= 0.26 * front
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

    def center_part(self):
        r = self.rng
        # 分け目から流れる長い束と、少し下から生える束を重ねる。
        # 短い束の根元は長い束の途中に隠し、毛先だけが別の高さでのぞく。
        for layer, count in enumerate((460, 380, 270)):
            for _ in range(count):
                side = r.choice((-1, 1))
                a = r.uniform(0.53, pi + 0.38)
                front = ease((1.5 - a) / 0.95)
                back = ease((a - 1.74) / 0.93)
                root = Vector(
                    (
                        -0.044 + 0.029 * sin(6 * a) + side * r.uniform(0.012, 0.055),
                        1,
                        1.11 * cos(a - 0.29) + r.normal(0, 0.078),
                    )
                ).normalized()
                angle = side * (a + 0.08 * sin(11 * a) + r.normal(0, 0.047))
                limit = hairline(angle, self.key)
                end = limit + (0.48, 0.245, 0.102)[layer] - 0.59 * front
                end += 0.085 * sin(14 * angle) + r.uniform(-0.13, 0.13)
                end = max(end, limit - 0.032 - 0.41 * front)
                dest = direction(angle, end)
                start = (0, 0.23, 0.48)[layer] * r.uniform(0.71, 1.24)
                height = (0.011, 0.008, 0.005)[layer] + 0.004 * front
                height *= r.uniform(0.74, 1.16)
                # 耳の後ろでは分け目から斜めに流し、つむじの下で左右の毛先を交差させる。
                bow = side * (0.1 - 0.04 * back) + 0.092 * sin(9 * a)
                path = []
                for j in range(15):
                    t = j / 14
                    f = start + (1 - start) * t
                    n = root.slerp(dest, f)
                    n.x += bow * sin(pi * f)
                    n.z += (0.29 * (1 - back) - 0.085 * sin(5 * angle)) * sin(pi * f)
                    lift = height * sin(2.53 * t) - 0.0003
                    path.append(self.scalp(n.normalized(), lift))
                tile = r.choice([LOCK, WISP, FINE], p=[0.28, 0.49, 0.23])
                self.ribbon(path, r.uniform(0.004, 0.009), tile, 0.45, 0.77)

        # 耳の後ろから襟足へ斜めに下ろす。束ごとに長さを変え、毛先が地肌に沿うようにする。
        for _ in range(77):
            a = r.uniform(1.94, tau - 1.94)
            b = hairline(a, self.key)
            end = max(-0.89, b + r.uniform(-0.11, 0.12))
            sweep = 0.39 * sin(a) + r.uniform(-0.18, 0.18)
            for _ in range(5):
                root = direction(a - sweep, r.uniform(0.16, 0.71))
                tip = direction(a + r.normal(0, 0.03), end + r.uniform(-0.024, 0.06))
                height = r.uniform(0.005, 0.009)
                path = []
                for j in range(12):
                    t = j / 11
                    n = root.slerp(tip, t)
                    path.append(self.scalp(n, height * sin(2.78 * t) - 0.00026))
                self.ribbon(
                    path, r.uniform(0.003, 0.005), r.choice([FINE, WISP]), 0.58, 0.83
                )

    def bob(self):
        r = self.rng
        for _ in range(960):
            side = r.choice([-1, 1])
            a = r.uniform(0.68, pi)
            front = ease((1.39 - a) / 0.81)
            back = ease((a - 1.8) / 0.91)
            # 分け目から左右に弧を描き、耳の手前と後ろで毛先の長さを変える。
            root = Vector((0.128, 1, 1.34 * cos(a) + r.normal(0, 0.094)))
            root.x += r.normal(0, 0.048)
            root.normalize()
            a += 0.06 * sin(9 * a) + r.normal(0, 0.028)
            angle = side * a
            height = r.uniform(0.011, 0.017) + 0.003 * front
            loose = r.random() < 0.21
            if loose:
                height *= 1.24
            path = []
            dest = direction(angle, 0.08)
            for j in range(15):
                t = j / 14
                n = root.slerp(dest, t)
                n.z += 0.13 * front * sin(pi * t)
                n.normalize()
                lift = height * sin(1.8 * t) + 0.0035 * t**3
                path.append(self.scalp(n, lift - 0.00038))
            start, n = path[-1]
            length = r.uniform(0.122, 0.154) + 0.024 * front - 0.019 * back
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
            self.ribbon(path, r.uniform(0.005, 0.011), tile, taper=0.54)

    def fringe(self):
        r = self.rng
        bob = self.key == "bob"
        for _ in range(284 if bob else 250):
            a = r.uniform(-0.86, 0.86)
            start = direction(a * 0.72, r.uniform(0.81, 1.26))
            if bob:
                angle = a - 0.13 + r.normal(0, 0.038)
                end = r.uniform(-0.076, 0.08) - 0.12 * abs(a) + 0.042 * sin(a * 13)
            else:
                angle = (0.168 if a > 0 else -0.185) + a * 1.12
                end = 0.298 - 0.4 * abs(a) + r.uniform(-0.13, 0.08)
            dest = direction(angle, end)
            lift = r.uniform(0.013, 0.022) if bob else r.uniform(0.009, 0.016)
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
    if key == "fade":
        groom.fade()
    else:
        groom.roots()
        if key == "ponytail":
            groom.tied()
        elif key == "bob":
            groom.bob()
            groom.fringe()
        elif key == "center-part":
            groom.center_part()
            groom.fringe()
        else:
            groom.short()
        groom.wisps()
    mat = material("HairCards", (1, 1, 1), 0.515, hair=strands(key))
    groom.cards.build("HairCards", mat, ctx.arm)
