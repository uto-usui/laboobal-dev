"""設定画11の薄手のパーカ、綿のインナー、蛇腹ポケットとグレーの運動靴。"""

from math import cos, pi, sin, tau

import bpy
import numpy as np
from mesh import Surface, ease, material, relief
from parts import lower
from parts.top import Cut, Garment, add, bell
from tailor import elbow_creases, trunk

OLIVE = np.array((0.214, 0.213, 0.149))
CHARCOAL = np.array((0.029, 0.026, 0.021))
CUT = Cut(
    "light",
    818,
    825,
    1198,
    174,
    9,
    1.16,
    (
        (818, 0.318),
        (928, 0.24),
        (1140, 0.18),
        (1260, 0.191),
        (1315, 0.31),
        (1383, 0.50),
        (1433, 0.98),
    ),
)


def fabric(name, nylon):
    # 16 cm 四方。ナイロンの細い糸と、縫い目の間で布が折れる低い稜線を分ける。
    size = 1024 if nylon else 512
    v, u = np.mgrid[:size, :size] / size
    rng = np.random.default_rng(391)
    if nylon:
        warp = np.sin(328 * tau * u)
        weft = np.sin(322 * tau * v)
        h = 0.000007 * (warp + weft + 0.4 * warp * weft)
        h += rng.normal(0, 0.000004, h.shape)
        # 周期の整数倍でつなぎ、繰り返しの境で反射が切れないようにする。
        for _ in range(13):
            a, b = rng.integers(2, 9, 2)
            if rng.random() < 0.5:
                a = -a
            phase = tau * (a * u + b * v) + 1.7 * np.sin(
                tau * (2 * u - v) + rng.uniform(0, tau)
            )
            wave = np.sin(phase)
            h += (
                0.000042
                * np.arctan(5 * wave)
                * (0.55 + 0.45 * np.sin(tau * (u + v) + rng.uniform(0, tau)))
            )
    else:
        h = 0.000014 * (np.sin(151 * tau * u) + np.cos(148 * tau * v))
        h += rng.normal(0, 0.000021, h.shape)
    normal = relief(name + "Weave", h, 0.16, 0.16)
    return material(name, (1, 1, 1), 0.63 if nylon else 0.91, normal, vertex=True)


def folds(shell, sheet):
    # 服の面に投影するのはオリーブ色の布の明暗差だけ。背景、肌、金具は使わない。
    source = bpy.data.images.load(str(sheet))
    source.colorspace_settings.name = "Non-Color"
    w, h = source.size
    assert (w, h) == (2048, 2048)
    data = np.empty(w * h * 4, dtype=np.float32)
    source.pixels.foreach_get(data)
    rgb = data.reshape(h, w, 4)[::-1, :, :3]
    x, y, z = np.array(shell.v).T * 1000
    front = z > 12
    center = np.where(front, 298, 1747)
    sx = np.rint(center + np.where(front, x, -x) * 0.975).astype(int)
    sy = np.rint(1057 - (y - 818) * 0.966).astype(int)
    col = rgb[sy, sx]
    valid = (
        (col[:, 0] > 0.13)
        & (col[:, 0] < 0.55)
        & (col[:, 1] - col[:, 2] > 0.012)
        & (abs(col[:, 0] - col[:, 1]) < 0.066)
    )
    detail = (
        col[:, 1]
        - sum(rgb[sy + i, sx + j, 1] for i, j in [(0, 5), (0, -5), (6, 0), (-6, 0)]) / 4
    )
    shade = np.clip(1 + detail * 1.28, 0.86, 1.15)
    shell.colors = np.multiply(
        shell.colors, np.where(valid, shade, 1)[:, None]
    ).tolist()


class Parka(Garment):
    def __init__(self):
        super().__init__("parka", CUT)
        # 裾に厚みを持たせ、上体を曲げたときにベルトを包めるようにする。
        self.rows[:, 1] += 7 * np.exp(-(((self.rows[:, 0] - 1070) / 155) ** 2))
        self.rows[:, 2] += 18 * np.clip((1060 - self.rows[:, 0]) / 110, 0, 1)
        self.rows[:, 1] += 7 * np.exp(-(((self.rows[:, 0] - 1280) / 95) ** 2))

    def point(self, u, v):
        super().point(u, v)
        x, y, _ = self.shell.v[-1] * 1000
        a = tau * u
        t = ease((1405 - y) / 107) * ease((y - 817) / 27)
        # 脇から腰へ引っ張る折り目と、縫い合わせの両側で寄る短いしわ。
        seam = min(abs(y - h + 7 * cos(2 * a)) for h in (1073, 1268))
        fold = t * (
            2.4 * sin(14 * a + 0.007 * y + 1.3 * sin(4 * a + 0.021 * y))
            + 1.4 * cos(23 * a - 0.039 * y + 1.4 * sin(7 * a))
            + 3.6 * sin(35 * a + 0.047 * y + sin(12 * a)) * bell(seam / 24)
            - 2.75 * bell(seam / 6)
        )
        for level, slope in [(1040, 0.82), (1210, -0.64), (924, -0.54)]:
            crease = y - level - slope * (abs(x) - 135) - 9 * sin(6 * a)
            fold += (
                t
                * bell((abs(x) - 116) / 50)
                * (5.7 * bell(crease / 15) - 3 * bell((crease - 14) / 10))
            )
        # 背中は肩甲骨から反対側の腰へ斜めに引かれる。背中心で山を止めず、
        # 胸と腰の切り替えでだけ細くなるよう、山と谷の幅を分ける。
        back = ease((-cos(a) - 0.14) / 0.67)
        for level, slope, radius, height in [
            (1241, -0.39, 13, 5.8),
            (1173, -0.62, 18, 5.1),
            (1104, 0.24, 11, 3.6),
            (1041, -0.26, 16, 6.5),
            (976, 0.48, 20, 4.2),
            (855, -0.13, 9, 4.6),
        ]:
            path = y - level - slope * x - 10 * sin(5 * a + level * 0.13)
            fade = bell((x - 112 * sin(level)) / 124)
            fold += (
                back
                * fade
                * t
                * height
                * (bell(path / radius) - 0.71 * bell((path + radius) / (0.52 * radius)))
            )
        self.shell.v[-1] += np.array([sin(a), 0, cos(a)]) * fold / 1000
        factor = (
            1
            + 0.026 * fold
            - 0.11 * bell((y - 1073) / 5)
            - 0.14 * bell((y - 1268 + 7 * cos(2 * a)) / 4)
        )
        self.shell.colors[-1] = np.array(self.shell.colors[-1]) * factor

    def sleeve(self, s, side):
        super().sleeve(s, side)
        # 縦にはぎ合わせた部分だけを押さえ、肘の下に斜めの折れを集める。
        strip = self.sleeves[s]
        for i in strip:
            u, v = self.shell.uv[i]
            a = (u - 1) * pi
            h = v * 160
            # 身頃と共有する最終列の頂点は動かさない。脇では袖の上端も低くなる。
            row = (i - strip.start) // 73
            join = ease((76 - row) / 12) * ease(h / 38)
            seam = bell((a - s * 2.5 - 0.09 * sin(0.009 * h)) / 0.075)
            crease = h - 179 - 37 * sin(a + 0.4 * s)
            stretch = sin(10 * a + 0.045 * h + sin(3 * a + 0.07 * h))
            fold = join * (
                2 * stretch
                - 3 * seam
                + 5.4 * bell(crease / 12)
                - 4.3 * bell((crease - 12) / 9)
                + 4.6 * bell((h - 265 - 18 * cos(a + s)) / 11)
                - 3.9 * bell((h - 277 - 20 * cos(a + s)) / 8)
                + 3.1 * bell((h - 96 + 24 * sin(2 * a + s)) / 12)
            )
            self.shell.v[i] += np.array([sin(a), 0, cos(a)]) * fold / 1000
            self.shell.colors[i] = np.array(self.shell.colors[i]) * (
                1 - 0.34 * seam * join + 0.031 * fold
            )

    def tee(self):
        # 共通の襟ぐりまでの面を、開いた裾の奥まで延長する。
        self.neckline()

        def hem(u, v):
            y = 852 + 116 * v
            t = 2 * u - 1
            edge = self.edge(1, y)
            x = t * (edge[0] + 7 * (1 - v))
            z = self.inside(y, x) + 16 * (1 - v) + 7
            z += (edge[2] - z) * ease((abs(t) - 0.73) / 0.27)
            add(
                self.inner,
                (x, y, z),
                0.85 - 0.31 * t**4 - 0.2 * bell((v - 0.07) / 0.018),
                (u, v),
            )

        self.inner.grid(40, 24, hem)
        # 裏の裾と胸の生地をつなぐ。
        for i, p in enumerate(self.inner.v):
            x, y, z = p * 1000
            # 首の前中央で深く、左右で浅くなる丸首。
            throat = ease((y - 1310) / 113) * max(0, 1 - (x / 69) ** 2)
            self.inner.v[i][1] -= 0.032 * throat
            self.inner.v[i][2] += 0.007 * throat
            grain = 0.88 + 0.065 * sin(158 * x + 17 * y) + 0.04 * cos(37 * y - x * 43)
            self.inner.colors[i] = (
                np.array(self.inner.colors[i]) * np.array([0.42, 0.398, 0.405]) * grain
            )
            # 腰の帯は曲げても布の内側に収める。
            if y < 1050:
                depth = 0.156 + 0.003 * cos(y / 16 + x / 12)
                self.inner.v[i][2] += max(0, depth - z * 0.001) * ease((1050 - y) / 40)

        def collar(u, v):
            x = (2 * u - 1) * 70
            y = 1386 + 32 * (x / 70) ** 2 + 15 * v
            z = self.inside(y, x) + 9.6 + sin(pi * v) * 2.1
            add(
                self.inner,
                (x, y, z),
                np.array([0.28, 0.27, 0.28]) * (0.82 + 0.12 * cos(u * tau * 84)),
                (u, v * 0.1),
            )

        self.inner.grid(144, 6, collar)
        # 上着と袖の境に沿って色の付いた縫い代を見せる。
        for side in [-1, 1]:

            def cuff(u, v, side=side):
                p = self.grid[-1, 0 if side > 0 else -1].copy()
                p[0] = side * (167 + 61 * u)
                p[1] = 832 + 25 * v + 4 * u
                p[2] = (
                    34 + 49 * max(0.1, 1 - ((abs(p[0]) - 211) / 43) ** 2) ** 0.5 - 5 * v
                )
                add(
                    self.trim,
                    p,
                    0.63 + 0.15 * bell((v - 0.09) / 0.064),
                    (u * 0.4, v * 0.2),
                    {"lowerarm_l" if side > 0 else "lowerarm_r": 1},
                )

            self.trim.grid(26, 6, cuff, side < 0)

            def adjuster(u, v, side=side):
                a = (u - 0.3) * 1.54
                h = 832 + v * 22 + 3 * sin(a)
                p = (side * (211 + 42 * sin(a)), h, 36 + 51 * cos(a) - (h - 832) * 0.21)
                value = (
                    0.46
                    + 0.13 * bell((v - 0.10) / 0.05)
                    + 0.15 * bell((v - 0.89) / 0.05)
                    + 0.18 * bell((u - 0.05) / 0.031)
                )
                add(
                    self.trim,
                    p,
                    value,
                    (u * 0.334, v * 0.15),
                    {"lowerarm_l" if side > 0 else "lowerarm_r": 1},
                )

            self.trim.grid(26, 8, adjuster, side < 0)

    def hood(self):
        # 背中に落ちる袋から、折れた縁、首側の裏布まで一枚につなぐ。
        hood = Surface()

        def fold(u, v):
            a = 0.75 + (tau - 1.5) * u
            t = sin(pi * u) ** 0.77
            brim = bell((v - 0.72) / 0.055)
            r = np.interp(
                v,
                [0, 0.19, 0.47, 0.68, 0.76, 0.87, 1],
                [93, 132, 146, 133, 119, 100, 72],
            )
            r += (
                4.6 * sin(8 * a + 5 * v)
                + 3.1 * cos(14 * a - 8 * v)
                + 2.1 * sin(28 * a + 3 * cos(6 * v))
            )
            r += 6.3 * brim - 4.5 * bell((v - 0.56) / 0.044)
            # たたんだ袋の中央に布が余る。肩の両脇へ斜めに走る折り返し。
            tuck = v - 0.38 - 0.062 * cos(a * 2.2) + 0.047 * sin(a * 4.1)
            r += t * (6 * bell(tuck / 0.073) - 4.3 * bell((tuck - 0.081) / 0.042))
            x = r * sin(a) * (1 + 0.10 * t)
            y = np.interp(
                v,
                [0, 0.12, 0.32, 0.56, 0.68, 0.76, 0.87, 1],
                [
                    1392 - 86 * t,
                    1400 - 76 * t,
                    1419 - 53 * t,
                    1439 - 28 * t,
                    1451 + 4 * t,
                    1453 + 19 * t,
                    1446 + 14 * t,
                    1421,
                ],
            )
            y += 4.6 * sin(4 * a + v * 7) + 2 * sin(11 * a + v * 15) - 21 * (1 - t)
            y -= (7.8 + 4.3 * sin(a * 3)) * t * sin(pi * v)
            z = 12 + r * cos(a) * (1 + 0.23 * t)
            z -= 20 * t * bell((v - 0.22) / 0.28)
            # 折り返した袋の端は立ち襟の内側へ縫い込む。丸い断面のまま
            # 切ると下端がインナーを突き抜け、正面から尖って見える。
            end = 1 - ease(min(u, 1 - u) / 0.072)
            if end:
                side = 1 if u < 0.5 else -1
                seam = self.edge(side, 1345 + 70 * v)
                seam[0] += side * (17 + 21 * sin(pi * v))
                seam[2] += 1.8 + 2.3 * sin(pi * v)
                x, y, z = np.array((x, y, z)) * (1 - end) + seam * end
            center = bell((a - pi) / 0.014) + 0.64 * bell((abs(a - pi) - 0.67) / 0.027)
            z += center * 4
            shade = (
                0.87
                + 0.041 * sin(9 * a + 7 * v)
                + 0.021 * sin(28 * a - 8 * v)
                - 0.40 * center
                - 0.16 * brim
                - 0.25 * bell((v - 0.06) / 0.066)
            )
            base = OLIVE if v < 0.79 else np.array([0.184, 0.175, 0.161])
            shade -= 0.22 * bell((v - 0.625) / 0.02) + 0.12 * bell((v - 0.685) / 0.019)
            shade += t * (
                0.10 * bell(tuck / 0.069) - 0.23 * bell((tuck - 0.086) / 0.058)
            )
            shade += 0.14 * bell((v - 0.652) / 0.017) + 0.015 * sin(a * 53 + v * 38)
            add(hood, (x, y, z), base * shade, (u * 4, v * 1.5), trunk(1.39))

        hood.grid(158, 64, fold)
        # 左右の引きひもと留め具。
        for s in [1, -1]:

            def cord(u, v, s=s):
                a = tau * u
                p = (
                    s * (127 + 21 * v) + 2.2 * sin(a),
                    1443 - 19 * v + 2.2 * cos(a),
                    52 + 20 * v,
                )
                add(self.metal, p, CHARCOAL, (u, v), trunk(1.39))

            self.metal.grid(8, 12, cord)
            self.button((s * 134, 1438, 64), 6, CHARCOAL)

            # 立ち襟の二枚の布はフードの端を挟み、胸側へ開く。
            def storm(u, v, s=s):
                y = 1257 + v * 173
                p = self.edge(s, y)
                spread = 59 * v**0.85
                x = p[0] + s * (spread * u + 3 * v)
                z = p[2] + 8 + 21 * v + u * 16 * v - 34 * u**2 * v
                h = y - 13 * u * v + 8 * sin(pi * v) * u
                shade = (
                    0.86
                    - 0.27 * bell((u - 0.12) / 0.031)
                    - 0.17 * bell((v - 0.95) / 0.015)
                    + 0.12 * sin(15 * u + 3 * v)
                )
                add(self.trim, (x, h, z), shade, (u * 0.56, v * 1.45))

            self.trim.grid(32, 42, storm, s < 0)
            for j in range(3):
                y = 1337 + j * 30
                p = self.edge(s, y)
                p += [s * (24 + 8 * j), -6, 16 + 2 * j]
                p[2] += 3
                self.button(p, 5.2, CHARCOAL * 1.44)

        self.shell.v = list(self.shell.v)
        start = len(self.shell.v)
        self.shell.v.extend(hood.v)
        self.shell.w.extend(hood.w)
        self.shell.uv.extend(hood.uv)
        self.shell.f.extend([tuple(start + i for i in f) for f in hood.f])
        self.shell.colors.extend(hood.colors)

    def closures(self):
        self.hem()
        for s in (1, -1):
            # 左右で幅が違う止水布。ファスナーの歯は中央を向く。
            def seam(u, v, s=s):
                y = 819 + 599 * v
                p = self.front(s, y, u * (32 if s < 0 else 17))
                p[2] += 2.4 + 1.9 * sin(u * pi) + 2.3 * bell((y - 1290) / 80)
                tone = (
                    0.81
                    - 0.26 * bell((u - 0.86) / 0.045)
                    - 0.18 * bell((u - 0.15) / 0.05)
                )
                add(self.trim, p, tone, (u * 0.2, v * 4))

            self.trim.grid(15, 96, seam, s < 0)

            def zipper(u, v, s=s):
                y = 820 + 534 * v
                p = self.front(s, y, u * 6)
                p[2] += 6 + cos(tau * 124 * v) * 0.71
                add(self.metal, p, CHARCOAL * (1 + 0.7 * sin(tau * 124 * v)), (u, v))

            self.metal.grid(4, 520, zipper, s < 0)
            if s > 0:

                def puller(u, v):
                    p = self.edge(1, 822)
                    p += [
                        (u - 0.5) * 10 - 7 * (1 - v),
                        v * 32 - 25,
                        7 + sin(v * pi) * 2,
                    ]
                    add(self.metal, p, CHARCOAL * 1.75, (u, v))

                self.metal.grid(5, 12, puller)
            for y in [833, 979, 1127, 1301, 1373] if s < 0 else [835, 1346]:
                p = self.front(s, y, 14)
                p[2] += 5
                self.button(p, 5.8, CHARCOAL * 1.65)
            # 両脇の腰ポケットと左胸の縦ファスナー。
            for bottom, length, offset, rake in [(900, 170, 147, -14)] + (
                [(1154, 123, 82, -3)] if s > 0 else []
            ):

                def slit(
                    u, v, s=s, bottom=bottom, length=length, offset=offset, rake=rake
                ):
                    y = bottom + v * length
                    dx = offset - abs(self.edge(s, y)[0]) + rake * v
                    p = self.front(s, y, dx + (u - 0.5) * 15)
                    p[2] += 3 + 2 * sin(pi * u)
                    band = CHARCOAL if abs(u - 0.5) < 0.20 else OLIVE * 0.75
                    add(self.metal, p, band, (u, v))

                self.metal.grid(10, 40, slit, s < 0)

                def tab(
                    u, v, s=s, bottom=bottom, length=length, offset=offset, rake=rake
                ):
                    y = bottom + length - 37 + v * 34
                    p = self.front(
                        s,
                        y,
                        offset
                        - abs(self.edge(s, y)[0])
                        + rake
                        + (u - 0.5) * 6
                        + 4 * (1 - v),
                    )
                    p[2] += 9 + 4 * (1 - v)
                    add(self.metal, p, CHARCOAL * 1.3, (u, v))

                self.metal.grid(3, 8, tab, s < 0)
        # 背中の切り替えと腰のドローコードを通す二重のステッチ。
        for y in (1073, 1268):
            for shift in (0, 5):

                def line(u, v, y=y, shift=shift):
                    k = min(95, int(u * 96))
                    a = u * tau
                    j = np.interp(
                        y + shift + v * 1.45 - 7 * cos(2 * a),
                        self.heights,
                        np.arange(self.last + 1),
                    )
                    row = (1 - j % 1) * self.grid[int(j), k : k + 2] + (
                        j % 1
                    ) * self.grid[int(j) + 1, k : k + 2]
                    p = row[0] + (row[1] - row[0]) * (u * 96 - k)
                    # 糸の山を作り、針の入るところは表地へ沈める。
                    thread = 0.5 - 0.5 * cos(192 * a)
                    lift = 1.82 + 0.21 * thread * sin(pi * v) + 0.13 * sin(52 * a)
                    add(
                        self.trim,
                        p + np.array([sin(a), 0, cos(a)]) * lift,
                        0.58 + 0.47 * thread * sin(pi * v),
                        (u * 6, v * 0.009),
                    )

                self.trim.grid(768, 2, line)

    def build(self, arm, sheet):
        self.body()
        self.tee()
        self.closures()
        folds(self.shell, sheet)
        self.shell.colors = (np.array(self.shell.colors) * OLIVE).tolist()
        self.hood()
        self.trim.colors = (np.array(self.trim.colors) * OLIVE).tolist()
        for surface in (self.shell, self.trim, self.metal):
            for p in surface.v:
                p[0] += np.sign(p[0]) * 0.017 * ease((abs(p[0]) - 0.144) / 0.055)

        nylon = fabric("Nylon", True)
        outer = self.shell.build("Outer", nylon, arm)
        elbow_creases(outer, self.sleeves, 72, 0.98)
        self.trim.build("Bindings", nylon, arm)
        self.inner.build("Inset", fabric("Jersey", False), arm)
        self.metal.build(
            "Fasteners", material("Zip", (1, 1, 1), 0.42, vertex=True), arm
        )


def bellows(trim, cut, side, sign, color):
    # 大腿部の側面に沿わせた蛇腹。フラップの下端を少し浮かせる。
    for flap in (False, True):

        def at(u, v, flap=flap):
            theta = 0.5 + (0.315 if flap else 0.30) * (u - 0.5)
            y = (0.666 + 0.050 * v if flap else 0.548 + 0.148 * v) + 0.006 * (u - 0.5)
            edge = min(u, 1 - u, v, 1 - v)
            fold = sin(pi * u) * sin(pi * v)
            lift = (
                0.014 + 0.006 * (1 - v)
                if flap
                else 0.002 + 0.009 * ease(edge / 0.12) + 0.004 * fold
            )
            lift += 0.002 * sin(7 * u + v * 2.2) * sin(pi * v) + 0.0018 * sin(
                17 * u + v * 9
            ) * sin(pi * v)
            point, shade = cut(theta, y, lift)
            seam = bell((edge - 0.047) / 0.024)
            tone = (1.42 if flap else 1.08) * (
                0.88 + 0.16 * fold + 0.57 * seam - 0.24 * bell(edge / 0.021)
            )
            tone += 0.22 * bell((u - 0.35) / 0.02) - 0.32 * bell((u - 0.40) / 0.024)
            tone += 0.11 * sin(u * 36 + v * 8) * sin(pi * v)
            trim.add(
                point, lower.leg_weight(side, y, point[0]), (u, v), color * shade * tone
            )

        trim.grid(40, 14 if flap else 28, at, sign < 0)


def dress(arm, sheet):
    Parka().build(arm, sheet)
    lower.trousers(arm, True, cargo=True)
    lower.footwear(arm, "sneakers", trail=True)
