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
    if key == "fade":
        # 耳の前にだけ短いもみあげを残し、刈り上げの角を丸くする。
        b -= 0.052 * exp(-(((abs(a) - 1.14) / 0.073) ** 2))
    if key == "ponytail":
        # 分け目から額をななめに回り込み、耳の前を少しだけ下げる。
        b -= 0.018 * exp(-(((a - 0.08) / 0.55) ** 2))
        b += 0.047 * exp(-(((a + 0.60) / 0.21) ** 2))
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

    def hairline(self):
        # 頭皮から始まる短い毛。耳のそばでは毛先を下へ、額では
        # 分け目から外へ流す。毛先の位置は束の間でも少しずつ変える。
        r = self.rng
        tied = self.key == "ponytail"
        close = self.key == "fade"
        for side in (-1, 1):
            for i in range(221 if not close else 179):
                temple = i < 116
                if temple:
                    a = side * r.uniform(0.84, 1.37)
                    length = (
                        r.uniform(0.08, 0.26) if not close else r.uniform(0.03, 0.11)
                    )
                    b = hairline(a, self.key) + r.uniform(-0.023, 0.15)
                    slope = -1
                    twist = side * r.uniform(-0.033, 0.089)
                    fall = r.uniform(-0.03, 0.05)
                else:
                    a = side * r.uniform(0, 0.94)
                    slope = 1 if tied or r.random() < 0.54 else -1
                    length = r.uniform(0.08, 0.23)
                    b = (
                        hairline(a, self.key)
                        + r.uniform(-0.056, 0.094)
                        + 0.023 * sin(27 * a)
                    )
                    if slope < 0:
                        b += length * 0.65
                    twist = side * r.uniform(0.036, 0.15) + (0.07 if tied else 0.04)
                    fall = r.uniform(-0.04, 0.05)
                lift = r.uniform(0.0016, 0.0039) * (0.76 if close else 1)
                start = direction(a, b)
                end = direction(a + twist, b + slope * length)
                path = []
                for j in range(6):
                    t = j / 5
                    ray = start.slerp(end, t)
                    ray.x += fall * sin(pi * t)
                    ray.normalize()
                    point, normal = self.scalp(ray, lift * sin(2.88 * t) - 0.00033)
                    path.append((point, normal))
                self.ribbon(path, r.uniform(0.00049, 0.00123), FINE, taper=0.88)

    def fade(self):
        r = self.rng
        # 刈り上げの色の上に、寝た短い束を重ねる。毛先は耳の輪郭に沿って逃がす。
        for row in range(15):
            for col in range(190):
                a = tau * (col + r.random()) / 190 - pi
                edge = hairline(a, self.key)
                b = edge + 0.23 + 1.08 * (row + r.random()) / 15
                if b > 1.5 or r.random() < ease((b - edge - 0.88) / 0.45):
                    continue
                thick = ease((b - edge - 0.18) / 0.78)
                arc = (0.055 + 0.126 * thick) * r.uniform(0.8, 1.2)
                sweep = 0.055 * sin(a) + r.normal(0, 0.012)
                end = max(b - arc, hairline(a + sweep, self.key))
                if end >= b:
                    continue
                # 刈り上げの短い毛は後頭部へ寝かせ、列ごとの光沢の筋を抑える。
                back = ease((-cos(a) - 0.08) / 0.77)
                lay = 1 - back * (0.21 + 0.16 * sin(227 * a + 33 * b))
                path = []
                for j in range(4):
                    t = j / 3
                    n = direction(a + sweep * t, b + (end - b) * t)
                    lift = (0.0018 + 0.0037 * thick) * sin(2.1 * t) * lay
                    path.append(self.scalp(n, lift))
                self.ribbon(
                    path,
                    0.0016 + 0.0034 * thick,
                    WISP if thick > 0.48 else FINE,
                    1 - thick,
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
            length = (0.14 + 0.29 * top) * r.uniform(0.79, 1.14)
            length = min(
                length,
                b - hairline(a, self.key) + r.uniform(0.04, 0.142) + 0.065 * sin(a * 7),
            )
            lift = (0.0011 + 0.0095 * top) * r.uniform(0.82, 1.11)
            lift *= 0.79 + 0.21 * front
            path = []
            for j in range(10):
                t = j / 9
                ray = n * cos(length * t) + tangent * sin(length * t)
                path.append(self.scalp(ray, lift * sin(1.94 * t) - 0.00028))
            tile = r.choice([LOCK, WISP, FINE], p=[0.34, 0.48, 0.18])
            self.ribbon(path, r.uniform(0.002, 0.0051), tile, 0.29, 0.91)

    def roots(self):
        # 地肌の色を変えず、短い毛の長さと密度で生え際をぼかす。
        r = self.rng
        for layer, count in enumerate((1200, 1150)):
            for _ in range(count):
                a = r.uniform(-pi, pi)
                edge = hairline(a, self.key)
                b = (
                    r.uniform(edge + 0.08, 1.55)
                    if layer == 0
                    else edge + r.uniform(0.015, 0.3)
                )
                front = ease((cos(a) - 0.36) / 0.38)
                top = ease((b - 0.04) / 0.64)
                length = r.uniform(0.15, 0.36) * (1 if layer == 0 else 0.48)
                lift = r.uniform(0.0032, 0.0058)
                sweep = 0.09 * sin(a) + r.normal(0, 0.032)
                end = max(
                    hairline(a + sweep, self.key) + r.uniform(-0.02, 0.12), b - length
                )
                if layer:
                    end = max(edge - 0.018, b + length * (2 * front - 1))
                    sweep += 0.06 * sin(a)
                if b - edge < 0.075:
                    tile, width = FINE, 0.0021
                elif layer or b - edge < 0.19:
                    tile, width = WISP, 0.0035
                else:
                    tile, width = DENSE, 0.008
                if (
                    self.key in ("side-part", "salt-pepper")
                    and front
                    and b - edge < 0.14
                ):
                    width *= 0.44
                    tile = FINE
                    b -= r.uniform(0, 0.043)
                if self.key == "ponytail" and abs(a) < 1.26 and b - edge < 0.27:
                    # ここは額から結び目へ引き上げる産毛。下毛の端を横一列に出さない。
                    tile, width = FINE, r.uniform(0.00048, 0.0011)
                    b += 0.043 * front
                    end = b + r.uniform(0.08, 0.27)
                    sweep += 0.105 * sin(a + 0.45)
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
        for _ in range(2000):
            a = r.uniform(-pi, pi)
            edge = hairline(a, self.key)
            b = r.uniform(max(-0.77, edge + 0.035), 1.55)
            top = ease((b - 0.11) / 0.63)
            front = ease((cos(a) - 0.26) / 0.58)
            flow = 0.2 * sin(a)
            length = r.uniform(0.26, 0.49)
            height = 0.004 + 0.009 * top
            if self.key == "base":
                # 基準体は本人の右から額を横切らせ、耳の上で後ろへ流す。
                length += 0.22 * top
                flow += front * (0.61 if a > -0.53 else -0.35)
                height += 0.006 * front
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
            if self.key == "base":
                limit += 0.115 * (1 - front)
            if not grey:
                limit -= (0.14 if self.key == "base" else 0.26) * front
            end = max(limit, b - length)
            if grey and front > 0.5 and b - edge < 0.33:
                end = b + 0.32 * front
            elif end > b - 0.04:
                continue
            path = []
            for j in range(9):
                t = j / 8
                angle = a + flow * t
                # 耳へ流す途中で額の角を横切ると、こめかみから太い線が浮いてしまう。
                temple = ease((abs(angle) - 0.63) / 0.33)
                limit = hairline(angle, self.key) - 0.02 - 0.14 * (1 - temple)
                n = direction(angle, max(b + (end - b) * t, limit))
                path.append(self.scalp(n, -0.00032 + height * sin(2.48 * t)))
            tile = r.choice([LOCK, WISP, FINE], p=[0.46, 0.38, 0.16])
            self.ribbon(path, r.uniform(0.0025, 0.0068), tile, 0.59 - 0.33 * top, 0.91)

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
        for i in range(574):
            side = 1 if i % 2 else -1
            a = 0.675 + (pi - 0.675) * (i + r.random()) / 574
            front = ease((1.39 - a) / 0.81)
            back = ease((a - 1.8) / 0.91)
            # 分け目から左右に弧を描き、耳の手前と後ろで毛先の長さを変える。
            root = Vector((0.128, 1, 1.34 * cos(a) + r.normal(0, 0.094)))
            root.x += r.normal(0, 0.048)
            root.normalize()
            a += 0.026 * sin(9 * a) + r.normal(0, 0.017)
            angle = side * a
            height = (
                0.013 + 0.002 * sin(13 * a) + r.uniform(-0.002, 0.002) + 0.002 * front
            )
            loose = r.random() < 0.24
            if loose:
                height *= r.uniform(1.16, 1.57)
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
            # 襟足を短くし、顎に沿って前下がりにする。
            layer = 0.5 + 0.5 * sin(16 * angle + 0.4 * sin(11 * angle))
            length = 0.15 + 0.014 * front - 0.017 * back
            length += 0.006 * cos(7 * angle) - 0.013 * layer + r.uniform(-0.006, 0.008)
            curl = 0.021 + 0.009 * cos(8 * a) + r.uniform(-0.003, 0.004)
            if loose:
                length *= r.uniform(0.75, 1.12)
                curl *= r.uniform(0.05, 0.87)
            # 頬の前はあご側へ、耳の後ろでは首に沿って内側へ返す。
            drift = Vector(
                (
                    side * (0.002 - 0.004 * layer),
                    0,
                    0.014 * front - 0.007 * sin(a) + r.uniform(-0.005, 0.005),
                )
            )
            for j in range(1, 13):
                t = j / 12
                radius = 0.0053 * sin(pi * t) - curl * t**2.5
                radius += 0.0022 * sin(5.1 * t + 4 * angle) * t
                p = start + DOWN * (length * t) + radius * n + drift * t**2
                path.append((p, n))
            tile = FINE if loose else r.choice([DENSE, LOCK, WISP])
            width = r.uniform(0.003, 0.0068) if loose else r.uniform(0.0065, 0.0125)
            self.ribbon(path, width, tile, taper=0.86 if loose else 0.61)

    def bangs(self):
        # 分け目を眉間からずらし、左右の束をこめかみに向けて流す。
        # 遠景にも残る幅広い内側の束に、少し長い細い毛を重ねる。
        r = self.rng
        for side in (-1, 1):
            for layer, count in enumerate((66, 107)):
                for i in range(count):
                    f = (i + r.random()) / count
                    part = 0.135
                    a = part + (side * 0.95 - part) * f
                    start = direction(part + (a - part) * 0.33, r.uniform(0.94, 1.22))
                    sweep = 0.14 * sin(pi * f) + 0.09 * (1 - f)
                    angle = a + side * sweep + r.normal(0, 0.014)
                    end = 0.022 - 0.34 * f**1.8 + 0.067 * exp(-((f / 0.18) ** 2))
                    end += 0.038 * sin(16 * a + 0.26) + r.uniform(-0.03, 0.03)
                    # 表面の細い髪は束ごとに長さを変え、内側の縁を崩す。
                    end -= (0.13 + 0.049 * cos(23 * a) + 0.038 * sin(34 * a)) * layer
                    height = 0.012 + 0.006 * layer + r.uniform(-0.0015, 0.0015)
                    dest = direction(angle, end)
                    path = []
                    steps = 13 if layer else 26
                    for j in range(steps + 1):
                        t = j / steps
                        n = start.slerp(dest, t)
                        n.x -= side * (0.115 + 0.025 * sin(11 * a)) * sin(pi * t)
                        path.append(self.scalp(n.normalized(), height * sin(2.6 * t)))
                    tile = r.choice([WISP, FINE]) if layer else r.choice([LOCK, DENSE])
                    width = (
                        r.uniform(0.002, 0.0047) if layer else r.uniform(0.008, 0.013)
                    )
                    self.ribbon(path, width, tile, taper=0.69 if layer else 0.32)

    def fringe(self):
        r = self.rng
        for _ in range(250):
            a = r.uniform(-0.86, 0.86)
            start = direction(a * 0.72, r.uniform(0.81, 1.26))
            angle = (0.168 if a > 0 else -0.185) + a * 1.12
            end = 0.298 - 0.4 * abs(a) + r.uniform(-0.13, 0.08)
            dest = direction(angle, end)
            lift = r.uniform(0.009, 0.016)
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
        for _ in range(847):
            a = r.uniform(-pi, pi)
            front = ease((cos(a) - 0.32) / 0.57)
            start = direction(
                a, hairline(a, self.key) + 0.071 * front + r.uniform(0.017, 0.15)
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
                r.uniform(0.005, 0.012),
                FINE if loose else r.choice([DENSE, LOCK]),
                taper=0.55,
            )

        # 結び目に入り切らない前髪を、分け目から額の斜め下へ一度おろして
        # こめかみで耳へ流す。長い房のまわりに、少しだけ短い毛を重ねる。
        for side in (-1, 1):
            wide = side > 0
            for i in range(52 if wide else 25):
                f = i / (51 if wide else 24)
                root = direction(-0.48 + side * 0.16 * f, 1.21 - 0.55 * f)
                low = (0.189 if wide else 0.31) + 0.36 * (1 - f) ** 1.28
                low += 0.018 * sin(19 * f) + r.normal(0, 0.015)
                end = side * (1.38 - 0.11 * f) + r.normal(0, 0.033)
                curl = 0.037 + 0.055 * f + 0.012 * sin(22 * f)
                lift = 0.021 - 0.014 * f + r.uniform(-0.0029, 0.0029)
                for j in range(6):
                    loose = j > 2 or f > 0.81
                    offset = r.normal(0, 0.038 if loose else 0.013)
                    start = root + Vector((r.normal(0, 0.032), 0, 0))
                    center = direction(0.24 if wide else -0.69, low + offset)
                    tip = direction(
                        end + r.normal(0, 0.081), low - 0.076 + r.normal(0, 0.068)
                    )
                    width = (
                        r.uniform(0.00062, 0.00173)
                        if loose
                        else r.uniform(0.0035, 0.0062)
                    )
                    path = []
                    for k in range(17):
                        t = k / 16
                        # 中間点を額の側へ寄せ、直線的に額に載らないようにする。
                        arc = sin(pi * t)
                        n = (
                            start * (1 - t) ** 2
                            + center * (2.75 * t * (1 - t))
                            + tip * t * t
                        )
                        n.y -= (curl - 0.59 * offset) * arc
                        n.y += 0.056 * sin(2 * pi * t) * arc
                        n.x -= side * (0.044 - 0.71 * offset) * sin(2 * pi * t)
                        rise = lift * sin(2.77 * t) + (0.003 if loose else 0) * arc
                        path.append(self.scalp(n.normalized(), rise - 0.00052))
                    tile = (
                        FINE
                        if j >= 5 or f > 0.91
                        else WISP
                        if loose
                        else (DENSE if j == 0 else LOCK)
                    )
                    self.ribbon(path, width, tile, 0.39, 0.92 if loose else 0.82)
            # 短い毛はこめかみまで引っ張らず、太い房に沿って途中で額から離す。
            for _ in range(90 if wide else 40):
                root = direction(-0.38 + r.normal(0, 0.068), r.uniform(0.48, 0.79))
                end = r.uniform(0.46, 1.2)
                low = 0.44 - 0.29 * end + r.uniform(-0.095, 0.087)
                if not wide:
                    low += 0.081
                tip = direction(side * end, low)
                sag = r.uniform(0.032, 0.179)
                lift = r.uniform(0.006, 0.013)
                path = []
                for k in range(13):
                    t = k / 12
                    n = root.slerp(tip, t)
                    n.y -= sag * sin(pi * t)
                    path.append(self.scalp(n.normalized(), lift * sin(2.36 * t)))
                self.ribbon(path, r.uniform(0.001, 0.0032), FINE, 0.63, 0.92)
        # 分け目の産毛は太い房の下から引き上げる。顔の真ん中を横切らせない。
        for _ in range(207):
            a = r.uniform(-1.15, 1.15)
            b = hairline(a, self.key) + r.uniform(-0.046, 0.065)
            sweep = 0.26 * sin(a + 0.34) + r.normal(0, 0.018)
            length = r.uniform(0.17, 0.36)
            lift = r.uniform(0.002, 0.005)
            path = []
            for j in range(7):
                t = j / 6
                n = direction(a + sweep * t, b + length * t)
                path.append(self.scalp(n, -0.00019 + lift * sin(2.4 * t)))
            self.ribbon(path, r.uniform(0.00046, 0.00118), FINE, taper=-0.8)

        # こめかみから耳の手前に細い後れ毛を残す。
        for side in (-1, 1):
            for _ in range(40):
                a = side * r.uniform(1.06, 1.23)
                b = r.uniform(0.17, 0.31)
                length = r.uniform(0.35, 0.74)
                path = []
                for j in range(10):
                    t = j / 9
                    n = direction(
                        a + side * (0.059 * sin(5 * t) - 0.04 * t), b - length * t
                    )
                    path.append(self.scalp(n, -0.0003 + 0.006 * sin(2.2 * t)))
                self.ribbon(path, r.uniform(0.00058, 0.00142), FINE, taper=0.81)

        # 髪を巻いた結び目。後ろへ出た毛先が弧を描いて首の後ろに落ちる。
        for _ in range(420):
            angle = r.uniform(0, tau)
            length = r.uniform(0.123, 0.188)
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


def grow(hull, arm, key):
    groom = Groom(hull, key)
    groom.undercoat()
    if key == "fade":
        groom.fade()
    else:
        groom.roots()
        if key == "ponytail":
            groom.tied()
        elif key == "bob":
            groom.bob()
            groom.bangs()
        elif key == "center-part":
            groom.center_part()
            groom.fringe()
        else:
            groom.short()
    groom.hairline()
    groom.wisps()
    mat = material("HairCards", (1, 1, 1), 0.515, hair=strands(key))
    groom.cards.build("HairCards", mat, arm)


def build(ctx, key):
    if key not in VARIANTS:
        raise KeyError(key)
    grow(ctx.hull, ctx.arm, key)
