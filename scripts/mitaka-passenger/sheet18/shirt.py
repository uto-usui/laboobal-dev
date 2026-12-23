"""設定画18。白い丸首の上に開いたシャンブレーシャツを重ねる。"""

from math import cos, pi, sin, tau
from types import SimpleNamespace

import bpy
import numpy as np

from mesh import ease, material, relief
from parts import lower
from parts.top import Cut, Garment, add, bare_arms, bell
from tailor import arm_weight, elbow_creases

BLUE = np.array([0.317, 0.429, 0.573])
CUT = Cut(
    "shirt",
    796,
    940,
    1198,
    175,
    8,
    0.88,
    ((796, 0.32), (922, 0.253), (1150, 0.18), (1300, 0.20), (1386, 0.49), (1433, 0.92)),
)


def chambray():
    # 平織りの縦横で糸の太さを変える。
    v, u = np.mgrid[:1024, :1024] / 1024
    rng = np.random.default_rng(18)
    warp = np.sin(272 * tau * u + 0.22 * np.cos(12 * tau * v))
    weft = np.sin(248 * tau * v + 0.23 * np.sin(9 * tau * u))
    h = 0.000012 * (warp + 0.65 * weft + 0.5 * warp * weft) + rng.normal(
        0, 0.000012, u.shape
    )
    return material(
        "Chambray", (1, 1, 1), 0.82, relief("Weave18", h, 0.16, 0.16), vertex=True
    )


class Shirt(Garment):
    def __init__(self):
        super().__init__("overshirt", CUT)
        self.rows[:, 1] += 6 * np.exp(-(((self.rows[:, 0] - 1180) / 185) ** 2))
        self.rows[:, 2] += 17 * np.clip((1100 - self.rows[:, 0]) / 165, 0, 1)

    def point(self, u, v):
        super().point(u, v)
        p = self.shell.v[-1]
        _, y, _ = p * 1000
        a = u * tau
        # 脇を丸く切り上げて背中は少し長く残す。
        p[1] += (
            (42 * sin(a) ** 4 - 19 * max(0, -cos(a)) ** 2)
            * 0.001
            * ease((890 - y) / 90)
        )
        yoke = y - 1326 + 13 * cos(2 * a)
        back = ease((-cos(a) - 0.18) / 0.55)
        pleat = bell((abs(a - pi) - 0.12) / 0.039) * ease(-yoke / 24) * back
        fold = (
            3.4 * sin(13 * a + 0.006 * y + sin(0.018 * y + 6 * a))
            + 1.9 * cos(21 * a + 0.022 * y)
        ) * ease((1370 - y) / 80)
        fold += 3.6 * pleat - 2.1 * back * bell(yoke / 4)
        p += np.array([sin(a), 0, cos(a)]) * fold / 1000
        shade = 1 + 0.02 * fold - 0.17 * back * bell(yoke / 5) - 0.22 * pleat
        shade -= 0.14 * bell((y - 806) / 4)
        self.shell.colors[-1] = np.array(self.shell.colors[-1]) * shade

    def tee(self):
        self.neckline()

        def bottom(u, v):
            y = 835 + 133 * v
            t = 2 * u - 1
            edge = self.edge(1, y)
            x = t * (edge[0] + 7 * (1 - v))
            z = self.inside(y, x)
            z += (edge[2] - z) * ease((abs(t) - 0.77) / 0.23)
            add(
                self.inner,
                (x, y, z),
                0.85 - 0.24 * t**4 - 0.13 * bell((v - 0.08) / 0.025),
                (u, v),
            )

        self.inner.grid(40, 26, bottom)

        # T シャツのリブ。開いた前端からのぞく範囲だけを胸の丸みに沿わせる。
        def rib(u, v):
            t = 2 * u - 1
            x = 58 * t
            y = 1399 + 18 * t * t + 10 * v
            z = self.inside(y, x) + 5.8 + 1.3 * sin(pi * v)
            add(
                self.inner,
                (x, y, z),
                0.87 + 0.045 * sin(t * 132) - 0.14 * bell((v - 0.12) / 0.09),
                (u, v),
            )

        before_rib = len(self.inner.v)
        self.inner.grid(90, 8, rib)
        for i, p in enumerate(self.inner.v):
            x, y, _ = p * 1000
            if i < before_rib:
                p[1] -= 0.020 * ease((y - 1310) / 113) * max(0, 1 - (x / 68) ** 2)
            # 前屈で首の下端がインナーを貫かないよう、鎖骨の前だけにゆとりを残す。
            p[2] += 0.012 * bell((y - 1375) / 36) * bell(x / 53)
            if y < 1040:
                p[2] += max(0, 0.157 - p[2]) * ease((1040 - y) / 55)
            self.inner.colors[i] = np.array(self.inner.colors[i]) * [0.94, 0.90, 0.825]

    def details(self):
        # 台襟と折り返しの外周を別の曲線にし、襟先は胸の前で下げる。
        neck = np.array(
            [
                [56, 1401, 96],
                [64, 1434, 78],
                [76, 1451, 41],
                [80, 1458, 8],
                [60, 1460, -36],
                [0, 1460, -51],
            ]
        )
        brim = np.array(
            [
                [119, 1363, 130],
                [114, 1375, 110],
                [107, 1394, 67],
                [106, 1401, 2],
                [76, 1405, -55],
                [0, 1404, -77],
            ]
        )
        for s in (-1, 1):

            def collar(u, v, s=s):
                k = np.arange(len(neck))
                inside = np.array([np.interp(u * 5, k, col) for col in neck.T])
                outside = np.array([np.interp(u * 5, k, col) for col in brim.T])
                p = inside + (outside - inside) * v
                p[0] = s * (p[0] + 4 * sin(pi * v) * sin(pi * u))
                p[1] += 4 * sin(pi * v)
                p[2] += 8 * sin(pi * v) * cos(pi * u)
                shade = (
                    1.04
                    - 0.29 * bell((v - 0.94) / 0.027)
                    - 0.16 * bell((u - 0.016) / 0.012)
                    - 0.24 * bell(v / 0.1)
                )
                add(self.trim, p, shade, (u * 1.4, v * 0.37))

            start = len(self.trim.v)
            self.trim.grid(72, 24, collar, s < 0)

            def stand(u, v, s=s, start=start):
                p = self.trim.v[start + round(u * 72)] * 1000
                q = self.grid[-1, round(u * 48) if s > 0 else 96 - round(u * 48)]
                add(
                    self.trim, p * (1 - v) + q * v, 0.61 + 0.22 * v, (u * 1.5, v * 0.21)
                )

            self.trim.grid(72, 10, stand, s > 0)

            def placket(u, v, s=s):
                y = 799 + 620 * v
                p = self.front(s, y, 22 * u)
                p[2] += 2.3 + sin(pi * u)
                shade = (
                    1.04
                    - 0.26 * bell((u - 0.86) / 0.045)
                    - 0.18 * bell((u - 0.13) / 0.04)
                )
                if s == 1:
                    shade -= (
                        0.46
                        * bell((u - 0.47) / 0.07)
                        * bell(((y - 843 + 41) % 82 - 41) / 8)
                    )
                add(self.trim, p, shade, (u * 0.15, y / 160))

            self.trim.grid(18, 164, placket, s < 0)
            if s < 0:
                for y in range(843, 1400, 82):
                    p = self.front(s, y, 12)
                    p[2] += 4
                    self.button(p, 6.1, (0.95, 0.865, 0.748))
            self.roll(s)

        def pocket(u, v):
            y = 1138 + 111 * v + 18 * abs(2 * u - 1) * (1 - v) - 5 * u
            p = self.front(1, y, 41 + 93 * u)
            p[2] += 3 + 3 * sin(u * pi) + 1.8 * bell((v - 0.93) / 0.058)
            shade = (
                1
                - 0.19 * bell((v - 0.84) / 0.027)
                - 0.23 * bell((min(u, 1 - u, v) - 0.047) / 0.019)
            )
            add(self.trim, p, shade, (u * 0.57, v * 0.69))

        self.trim.grid(44, 42, pocket)

    def roll(self, s):
        side = "l" if s == 1 else "r"
        start = self.sleeves[s].start

        def cuff(u, v):
            a = (u - 0.5) * tau
            p = self.shell.v[start + round(72 * u)] * 1000
            r = 7 + 4 * sin(pi * v) + 3 * sin(4 * a + v * 4) + 2 * sin(9 * a)
            p += np.array(
                [r * sin(a), v * 50 - 6 + 6 * cos(3 * a + v), r * cos(a) - v * 12]
            )
            shade = (
                1.12 - 0.17 * bell((v - 0.88) / 0.03) - 0.21 * bell((v - 0.05) / 0.036)
            )
            add(self.trim, p, shade, (u * 2, v * 0.33), arm_weight(p[1] / 1000, side))

        self.trim.grid(72, 18, cuff)

    def build(self, arm):
        self.body()
        self.tee()
        self.details()
        for surface in (self.shell, self.trim):
            # 撚り糸の色むらと縫い代の陰を同じ布の色に載せる。
            x, y, z = np.array(surface.v).T
            grain = (
                1
                + 0.021 * np.sin(491 * x + 34 * y)
                + 0.016 * np.cos(318 * y + 207 * z + np.sin(150 * x))
            )
            surface.colors = (np.array(surface.colors) * BLUE * grain[:, None]).tolist()
            for p in surface.v:
                p[0] += 0.013 * np.sign(p[0]) * ease((abs(p[0]) - 0.144) / 0.055)
        cloth = chambray()
        outer = self.shell.build("Outer", cloth, arm)
        elbow_creases(outer, self.sleeves, 72, 0.82)
        self.trim.build("Bindings", cloth, arm)
        self.inner.build("Inset", material("Cotton", (1, 1, 1), 0.88, vertex=True), arm)
        self.metal.build(
            "Fasteners", material("Buttons", (1, 1, 1), 0.4, vertex=True), arm
        )


def dress(arm, points, faces, weights):
    Shirt().build(arm)
    # 袖を折り上げた分、共通の腕を露出させ、手首と同じ位置へ移す。
    arms = points.copy()
    x, y, _ = arms.T
    t = np.clip((0.848 - y) / 0.091, 0, 1)
    rise = np.clip((0.895 - y) / 0.056, 0, 1)
    shift = (
        (0.017 + np.where(x > 0, 0.021, 0.011) * t * t * (3 - 2 * t))
        * rise
        * rise
        * (3 - 2 * rise)
    )
    shift += 0.013 * np.clip((y - 0.852) / 0.079, 0, 1)
    x += np.sign(x) * shift
    bare_arms(
        SimpleNamespace(points=arms, faces=faces, weights=weights, arm=arm),
        CUT.wrist / 1000,
    )
    bpy.data.objects["Forearms"].data.materials[0] = bpy.data.objects[
        "Skin"
    ].data.materials[0]
    lower.trousers(arm, False, wide=True)
    lower.footwear(arm, "sneakers", sand=True)
