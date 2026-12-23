"""4月の上着。型紙と縫い代の寸法は mm、Surface に渡す座標は m。"""

from dataclasses import dataclass
from math import asin, cos, exp, pi, sin, sqrt, tau

import bpy
import numpy as np
from anatomy import neck_section
from complexion import project_uv
from mesh import Surface, ease, material, relief
from tailor import (
    arm_weight,
    elbow_creases,
    profile,
    relax_shoulder,
    roll,
    sleeve_folds,
    trunk,
    waist_folds,
)


@dataclass(frozen=True)
class Cut:
    category: str
    hem: int
    wrist: int
    pit: int
    waist: int
    ease: int
    drape: float
    # 前端の開き角（高さ mm, rad）。開いた分だけ中の服が見える。
    opening: tuple = ()


CUTS = {
    "blouson": Cut(
        "light",
        934,
        830,
        1200,
        163,
        3,
        1.2,
        ((934, 0), (1190, 0), (1280, 0.10), (1385, 0.44), (1433, 0.86)),
    ),
    "cardigan": Cut(
        "light",
        824,
        839,
        1210,
        153,
        -1,
        0.72,
        ((824, 0.46), (1000, 0.27), (1180, 0.23), (1340, 0.35), (1433, 0.93)),
    ),
    "blouse": Cut("shirt", 954, 972, 1220, 156, 3, 1.05),
    "tee": Cut("shirt", 898, 1142, 1192, 159, 1, 0.84),
    "suit": Cut(
        "suit",
        781,
        837,
        1226,
        151,
        -2,
        0.45,
        (
            (781, 0.29),
            (819, 0.14),
            (915, 0.035),
            (1025, 0),
            (1090, 0),
            (1300, 0.32),
            (1380, 0.51),
            (1433, 0.89),
        ),
    ),
    "knit": Cut("knit", 925, 829, 1232, 148, -4, 0.64),
    "coat": Cut(
        "coat",
        562,
        827,
        1195,
        166,
        4,
        0.63,
        (
            (562, 0.66),
            (770, 0.5),
            (980, 0.30),
            (1170, 0.29),
            (1340, 0.42),
            (1433, 0.98),
        ),
    ),
    "blazer": Cut(
        "blazer",
        846,
        845,
        1215,
        156,
        0,
        0.52,
        ((846, 0.10), (938, 0), (1150, 0), (1340, 0.30), (1433, 0.84)),
    ),
}
VARIANTS = {
    key: {"slot": "top", "category": cut.category, "tint": ["Shell"]}
    for key, cut in CUTS.items()
}

# 手首、肘、肩を結ぶ断面。高さ、左右径と前後径の半分、中心 X と Z。
ARM = np.array(
    [
        [824, 33, 40, 211, 37],
        [872, 35, 42, 210, 23],
        [909, 40, 46, 209, 15],
        [975, 44, 49, 206, -3],
        [1045, 45, 49, 202, -16],
        [1080, 45, 50, 200, -20],
        [1155, 48, 55, 192, -12],
        [1240, 52, 62, 182, 2],
        [1320, 56, 70, 172, 9],
        [1365, 51, 60, 167, 10],
        [1398, 39, 43, 152, 12],
        [1414, 18, 20, 140, 12],
    ]
)
SIDES = [(1, "l"), (-1, "r")]


def bell(t):
    return exp(-t * t)


def cloth(knit, rough):
    v, u = np.mgrid[:512, :512] / 512
    # 一辺 16 cm の繰り返し。編み地では左右のループを互い違いに傾ける。
    if knit:
        x, y = tau * 62 * u, tau * 90 * v
        h = 0.000092 * np.cos(x) + 0.000063 * np.sin(y + 1.8 * np.cos(x))
    else:
        x, y = tau * 148 * u, tau * 150 * v
        h = 0.000024 * (np.cos(x) + np.cos(y)) + 0.000026 * np.sin(x / 2) * np.sin(
            y / 2
        )
    h += np.random.default_rng(214).normal(0, 0.000010, h.shape)
    return material(
        "Shell", (1, 1, 1), rough, relief("Stitches", h, 0.16, 0.16), vertex=True
    )


def bare_arms(ctx, cuff):
    # 顔部品の手は手首で切れている。共通の元メッシュを1列重ねてつなぐ。
    arms, ids = Surface(), {}
    for face in ctx.faces:
        y = ctx.points[face, 1].mean()
        if not 0.833 < y < cuff + 0.044:
            continue
        if not all(
            any(
                k.startswith(("upperarm", "lowerarm", "hand")) and v > 0.05
                for k, v in ctx.weights[i].items()
            )
            for i in face
        ):
            continue
        for i in face:
            if i in ids:
                continue
            x, h, z = ctx.points[i]
            # 手の UV 領域で折り返し、顔のテクスチャが腕に出ないようにする。
            uv = project_uv(x, min(0.86, h), z)
            shade = 1 - 0.44 * ease((h - cuff + 0.018) / 0.036)
            ids[i] = arms.add((x, h, z), ctx.weights[i], uv, (shade,) * 3)
        arms.f.append([ids[i] for i in face])
    # 連続書き出しでは肌の BVH だけが残る。手と同じ下地色を sRGB から戻す。
    tone = ((np.array([0.91, 0.741, 0.617]) + 0.055) / 1.055) ** 2.4
    skin = material("Skin", tone, 0.6)
    obj = arms.build("Forearms", skin, ctx.arm)
    bpy.context.view_layer.objects.active = obj
    smooth = obj.modifiers.new("Round", "SUBSURF")
    smooth.levels = 2
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    bpy.ops.object.modifier_apply(modifier=smooth.name)


def body_weight(x, y):
    if y >= 905:
        return trunk(y / 1000)
    # 歩く側の脚で前裾を押し出す。中央の背は左右の脚を連続的に混ぜる。
    t = ease((910 - y) / 150) * (0.83 + 0.17 * ease((y - 640) / 122))
    left = ease((x + 68) / 136)
    return {"pelvis": 1 - t, "thigh_l": left * t, "thigh_r": (1 - left) * t}


def add(surface, p, value, uv, weight=None):
    color = (value,) * 3 if np.isscalar(value) else value
    x, y, z = p
    surface.add(np.array([x, y, z]) / 1000, weight or body_weight(x, y), uv, color)


class Garment:
    def __init__(self, key, cut=None):
        self.key, self.cut = key, cut or CUTS[key]
        self.jacket = key in ("suit", "blazer", "coat")
        self.knit = key in ("knit", "cardigan")
        self.shell, self.trim, self.inner, self.metal = (Surface() for _ in range(4))
        c = self.cut
        self.opening = np.array(c.opening)
        self.sleeves = {}
        self.rows = np.array(
            [
                [562, 228, 178, 15],
                [755, 202, 156, 16],
                [840, 186, 144, 16],
                [906, 180, 137, 17],
                [955, 171, 133, 20],
                [999, 166, 132, 21],
                [1050, c.waist + 4, 117 + c.ease, 20],
                [1110, c.waist, 111 + c.ease, 17],
                [1170, c.waist * 0.5 + 81, 116 + c.ease, 16],
                [1240, 163 + c.ease, 120 + c.ease, 14],
                [1295, 170, 114, 9],
                [1352, 178, 94, 6],
                [1387, 174, 86, 8],
                [1405, 150, 81, 12],
                [1433, 78, 69, 17],
            ]
        )
        # 断面の切り替わりを 1 cm 前後でならし、胸に横筋を作らない。
        heights = np.arange(562, 1434)
        kernel = np.exp(-((np.arange(-24, 25) / 13) ** 2))
        curves = [
            np.convolve(
                np.pad(np.interp(heights, self.rows[:, 0], col), 24, mode="edge"),
                kernel / kernel.sum(),
                mode="valid",
            )
            for col in self.rows.T[1:]
        ]
        self.rows = np.column_stack([heights, *curves])
        # 袖山の周長は全型で同じ72辺。深さだけを脇に合わせて動かす。
        self.start = int((c.pit - c.hem) / 7)
        self.heights = np.r_[
            np.linspace(c.hem, c.pit, self.start, endpoint=False),
            np.linspace(c.pit, 1394, 20, endpoint=False),
            np.linspace(1394, 1433, 7),
        ]
        self.last = len(self.heights) - 1

    def point(self, u, v):
        c, key = self.cut, self.key
        j = round(v * self.last)
        y = self.heights[j]
        b = min(u, 1 - u) * tau
        opening = np.interp(y, *self.opening.T) if c.opening else 0
        a = b + opening * max(0, 1 - b / (pi / 3))
        s = 1 if u <= 0.5 else -1
        rx, rz, cz = profile(self.rows, y)
        if key == "blouse":
            t = ease((1022 - y) / 41)
            rx += (139 - rx) * t
            rz += (104 - rz) * t
        if key in ("knit", "blouson"):
            t = ease((y - c.hem - 30) / 25) * bell((y - c.hem - 63) / 50)
            rx += 6 * t
            rz += 7 * t
        ax = a * s
        # 前身頃は開きの縁で折り返し、脇から胸と肩甲骨に向けて布を引く。
        drape = c.drape * ease((1415 - y) / 80)
        r = (
            2.4 * cos(12 * ax + y * 0.009)
            + 1.7 * sin(21 * ax + sin(0.023 * y) + sin(ax))
        ) * bell((y - 1080) / 193)
        r += (
            4.2
            * sin(16 * a + 0.025 * y + 0.8 * sin(5 * ax))
            * bell((y - 1210) / 123)
            * ease((a - 0.37) / 0.64)
        )
        r += 2.5 * cos(8 * ax + sin(y * 0.014)) * bell((y - 866) / 180)
        # 肩甲骨から脇へ向けてシャツの布が引かれる。左右で裾を引く高さを少し変える。
        back = ease((-cos(a) - 0.21) / 0.63)
        tension = (y - 1248 + 26 * s) + 109 * (a - 2.4) + 14 * cos(5 * ax)
        diagonal = 5.8 * roll(tension / 15) + 3.3 * roll((tension + 31) / 9)
        r += diagonal * bell((a - 2.34) / 0.62) * back
        hip = y - c.hem - 89 + 18 * sin(5 * ax) + 43 * (a - 2)
        r += 3.6 * roll(hip / 14) * bell((a - 2) / 0.78)
        # ゴムやリブで止まる丈は裾の上、開いた丈は脇や留めたボタンにしわが集まる。
        if key in ("blouson", "knit", "blouse"):
            line = y - c.hem - (94 if key == "knit" else 78)
            r += waist_folds(ax, line) * ease((y - c.hem - 34) / 26)
        elif key == "tee":
            r += 0.73 * waist_folds(ax, y - 992 - 25 * sin(ax - 0.7))
        else:
            # 前開きの服ではボタンから脇に向けて斜めの引きじわを作る。
            pull = y - (c.pit - 152) - 44 * sin(2 * a) + 13 * sin(5 * ax)
            r += (
                8 * roll(pull / 17) + 6 * roll((pull - 41 + 24 * sin(a)) / 14)
            ) * bell((a - 1.26) / 0.87)
            r += 0.65 * waist_folds(ax, y - 1048) * ease((a - 1.56) / 0.68)
            r += (
                2.5
                * cos(13 * a + 0.008 * y)
                * bell((y - 1050) / 134)
                * ease((a - 1.75) / 0.62)
            )
        if key in ("blouse", "blouson"):
            r -= 2.4 * bell((y - 1304 + 21 * cos(2 * a)) / 6) * ease((a - 1.81) / 0.53)
        if key == "blouse":
            r += 6 * cos(19 * ax + sin(y * 0.015)) * bell((y - 1320) / 98)
        if key == "coat":
            r += (7 * cos(12 * ax + y * 0.005) + 4 * sin(18 * ax - y * 0.003)) * ease(
                (1020 - y) / 285
            )
        if self.jacket:
            r -= (
                2.2
                * bell((a - 0.68 + 0.11 * sin(y * 0.014)) / 0.04)
                * bell((y - 1110) / 162)
            )
            r -= 1.1 * bell((pi - a) / 0.025)
        # 背中心は左右で同じ高さにそろえる。
        r *= drape * ease(b / 0.22) * (0.58 + 0.42 * ease((pi - a) / 0.21))
        if key == "blouse":
            r *= ease((y - 998) / 24)
        # 腕を下ろしたときに袖と親指の下で布が内へ押される。
        if c.hem < 900:
            rx -= 8 * bell((y - 757) / 109) * bell((a - 1.34) / 0.46)
            if key == "coat":
                rx -= 26 * bell((y - 684) / 84) * bell((a - 1.34) / 0.62)
            # 臀部の横で斜めじわの谷に下衣が出ないよう、ゆとりを残す。
            rx += 10 * bell((y - 822) / 66) * bell((a - 1.37) / 0.56)
        rx -= 9 * bell((y - 1150) / 82) * bell((a - pi / 2) / 0.58)
        x = s * (rx + r) * sin(a)
        z = cz + (rz + r) * cos(a)
        if y > 1380:
            z += 6 * ease((y - 1380) / 28) * max(0, cos(a))
            y -= 10 * max(0, cos(a)) * ease((y - 1405) / 28)
        if c.opening:
            z += 6 * bell(b / 0.16) * ease((1424 - y) / 70)
        if key in ("tee", "blouse", "cardigan", "coat"):
            y += (8 * cos(3 * ax + 0.35) - 5 * cos(2 * ax) + 5 * sin(6 * ax)) * ease(
                (c.hem + 100 - y) / 100
            )
        if key == "suit":
            y += 29 * bell(b / 0.18) * ease((850 - y) / 69)
        shade = 0.87 - 0.18 * bell((abs(x) - 138) / 26) * bell((y - 1200) / 111)
        shade -= 0.32 * ease((y - 1330) / 103) * bell(x / 93)
        shade -= 0.11 * bell((y - c.hem - 13) / 4) + 0.10 * bell((a - pi / 2) / 0.031)
        shade += 0.024 * r
        if self.jacket:
            shade -= 0.16 * bell((pi - a) / 0.038)
        if key in ("blouse", "blouson"):
            shade -= (
                0.16 * bell((y - 1304 + 21 * cos(2 * a)) / 6) * ease((a - 1.81) / 0.53)
            )
        if c.opening:
            shade -= 0.14 * bell((b - 0.13) / 0.032)
        add(self.shell, (x, y, z), shade, (u * 6, y / 160))

    def sleeve(self, s, side):
        c = self.cut

        def seam(k):
            k = (k * s) % 72
            steps = [0, 10, 26, 46, 62, 72]
            j = int(np.interp(k, steps, [10, 0, 0, 20, 20, 10]))
            i = int(np.interp(k, steps, [8, 8, -8, -8, 8, 8]))
            return (1 if s > 0 else 3) * 24 + s * i + 97 * (self.start + j)

        def panel(u, v):
            join = self.shell.v[seam(round(u * 72))] * 1000
            a = (u - 0.5) * tau
            power = 1.14 if self.key == "tee" else 2.42
            y = c.wrist + (1414 - c.wrist) * v + (join[1] - 1414) * v**power
            rx, rz, cx, cz = profile(ARM, y)
            h = y - c.wrist
            size = c.ease
            if self.key == "tee":
                size += 9 * ease((1260 - y) / 110)
            if self.key == "blouse":
                size += 9 * bell((h - 79) / 48)
            if self.key in ("blouson", "knit"):
                size += 6 * bell((h - 76) / 41) - 3 * ease((48 - h) / 12)
            f = (
                ease(h / 29)
                * ease((1310 - y) / 75)
                * c.drape
                * (0.51 if self.key == "tee" else 1)
            )
            r = 1.8 * cos(7 * a + 0.013 * y)
            if self.key != "tee":
                r += sleeve_folds(a, y, s)
                # 上腕の外側と、曲げた肘の内側はしわの向きが違う。
                bias = cos(a) * s
                arc = y - 1127 + 31 * bias + 19 * sin(2 * a - 0.33 * s)
                r += 5.4 * roll(arc / 14) - 3.3 * roll((arc - 23 - 11 * bias) / 10)
                r += (
                    3.8 * roll((y - 1220 - 43 * sin(a + s)) / 21) * (0.46 - 0.51 * bias)
                )
                # リブの上では布が重なり、袖の外側に向かって山が高くなる。
                above = h - (85 if self.knit else 69) - 15 * sin(2 * a + s)
                r += (5.6 + 2 * s * sin(a)) * roll(above / 15)
                r += 3.7 * roll((above - 36 + 27 * sin(a)) / 12)
            r = r * f + size
            x, z = (
                s * cx
                + (rx + r) * sin(a)
                + s * 7 * bell((y - 1140) / 88) * max(0, -s * sin(a)),
                cz + (rz + r) * cos(a),
            )
            t = ease((v - 0.86) / 0.14)
            arc = sin(pi * max(0, (v - 0.827) / 0.173)) * max(0, s * sin(a))
            x += t * (join[0] - x) + s * 17 * arc
            z += t * (join[2] - z)
            y += (22 if self.jacket else 17) * arc
            w = arm_weight(y / 1000, side)
            t = ease((v - 0.87) / 0.13)
            w = {k: value * (1 - t) for k, value in w.items()}
            w["spine_03"] = t
            shade = 0.87 - 0.15 * max(0, -s * sin(a)) - 0.18 * bell((v - 0.967) / 0.016)
            shade -= 0.14 * bell((y - 1077 + 21 * sin(a) * s) / 51) * max(0, cos(a))
            shade += 0.017 * min(0, r - size)
            shade += 0.015 * (r - size)
            add(self.shell, (x, y, z), shade, (u * 2, h / 160), w)

        offset = len(self.shell.v)
        rows = 80 if self.key != "tee" else 42
        self.shell.grid(72, rows, panel)
        self.sleeves[s] = range(offset, len(self.shell.v))
        width = {
            "tee": 17,
            "blouse": 37,
            "blouson": 46,
            "parka": 30,
            "knit": 51,
            "cardigan": 56,
        }.get(self.key, 11)

        def cuff(u, v):
            i = offset + int(u * 72)
            t = (u * 72) % 1
            x, y, z = ((1 - t) * self.shell.v[i] + t * self.shell.v[i + 1]) * 1000
            a = (u - 0.5) * tau
            delta = width * v
            if self.key == "tee":
                delta *= 0.80
            rib = 0.67 * cos(36 * a) if self.knit or self.key == "blouson" else 0
            radius = 2 + rib + (4 if width > 20 else 0.3) * v
            y += delta - 1
            x += radius * sin(a)
            z += radius * cos(a) - delta * (0.25 if self.key != "tee" else -0.13)
            add(
                self.trim,
                (x, y, z),
                0.8 - 0.14 * bell((v - 0.91) / 0.07),
                (u * 2, delta / 160),
                arm_weight(y / 1000, side),
            )

        self.trim.grid(144, 10, cuff)

    def body(self):
        self.shell.grid(96, self.last, self.point)

        def opening(face):
            j, i = divmod(face[0], 97)
            return self.start <= j < self.start + 20 and (16 <= i < 32 or 64 <= i < 80)

        self.shell.f = [face for face in self.shell.f if not opening(face)]
        for s, side in SIDES:
            self.sleeve(s, side)
        relax_shoulder(self.shell)
        # 袖と身頃が同じ点で合う脇だけをまたいで、縫い目の段をならす。
        coords, inverse = np.unique(self.shell.v, axis=0, return_inverse=True)
        inverse = inverse.ravel()
        faces = inverse[self.shell.f]
        a, b = faces.ravel(), np.roll(faces, 1, axis=1).ravel()
        n = np.maximum(1, np.bincount(a, minlength=len(coords)))
        x, y, _ = coords.T
        amount = (
            0.58
            * np.exp(-(((y - self.cut.pit / 1000) / 0.062) ** 2))
            * np.clip((abs(x) - 0.089) / 0.042, 0, 1)
        )
        for _ in range(14):
            avg = np.array(
                [
                    np.bincount(a, weights=c[b], minlength=len(coords)) / n
                    for c in coords.T
                ]
            ).T
            coords += (avg - coords) * amount[:, None]
        self.shell.v = coords[inverse]
        self.grid = self.shell.v[: 97 * (self.last + 1)].reshape(-1, 97, 3) * 1000

    def edge(self, s, y):
        i = 0 if s > 0 else 96
        return np.array([np.interp(y, self.heights, col) for col in self.grid[:, i].T])

    def front(self, s, y, dx):
        # 前立てやポケットは、しわを付けた後の前身頃をたどる。
        j = min(self.last - 1, max(0, np.searchsorted(self.heights, y) - 1))
        t = min(
            1, max(0, (y - self.heights[j]) / (self.heights[j + 1] - self.heights[j]))
        )
        row = self.grid[j] * (1 - t) + self.grid[j + 1] * t
        row = row[::s][:17]
        x = row[0, 0] + s * dx
        return np.array(
            [
                x,
                np.interp(x * s, row[:, 0] * s, row[:, 1]),
                np.interp(x * s, row[:, 0] * s, row[:, 2]),
            ]
        )

    def inside(self, y, x):
        rx, rz, cz = profile(self.rows, y)
        tuck = ease((1020 - y) / 36)
        clearance = 12 - 9 * ease((y - 1350) / 63)
        z = cz + (rz - clearance - 20 * tuck) * sqrt(
            max(0, 1 - (x / (rx - clearance - 19 * tuck)) ** 2)
        )
        return z + 5 * ease((y - 1370) / 40)

    def neckline(self):
        c = self.cut
        if c.opening:

            def inset(u, v):
                y = 968 + 465 * v
                edge = self.edge(1, y)
                t = 2 * u - 1
                # 閉じた区間は左右を一点に潰さず、前立ての内側へ入れる。
                x = t * max(edge[0], 10)
                z = self.inside(y, x)
                z += (edge[2] - z) * ease((abs(t) - 0.77) / 0.23) * ease(edge[0] / 10)
                z += (
                    1.6
                    * sin(0.139 * x + 0.022 * y)
                    * bell((y - 1046) / 91)
                    * (1 - abs(t))
                )
                h = y - 10 * ease((y - 1405) / 28)
                h += (edge[1] - h) * ease((abs(t) - 0.77) / 0.23)
                shade = (
                    0.82
                    - 0.46 * ease((abs(t) - 0.71) / 0.29)
                    - 0.15 * ease((y - 1330) / 103)
                )
                add(self.inner, (x, h, z), shade, (u, v))

            self.inner.grid(40, 94, inset)

            # 裏側を首へ折り返し、前の開きに沿って胸元まで連続させる。
            def bridge(u, v):
                start = np.array(ends[round(u * 40)]) * 1000
                a = asin(start[0] / 78)
                end = np.array(neck_section(a, 1.437 - 0.014 * cos(a), -0.0015)) * 1000
                add(self.inner, start * (1 - v) + end * v, 0.71, (u, v))

            ends = self.inner.v[-41:]
            self.inner.grid(40, 5, bridge)

        def rim(u, v):
            a = tau * u
            start = self.grid[-1, round(u * 96)]
            if c.opening:
                a += (
                    (1 if u < 0.5 else -1)
                    * self.opening[-1, 1]
                    * max(0, 1 - min(u, 1 - u) * 6)
                )
            h = 1.437 - 0.014 * cos(a)
            end = np.array(neck_section(a, h, -0.0015)) * 1000
            p = start * (1 - v) + end * v
            p += np.array([sin(a), 0.4, cos(a)]) * sin(pi * v) * 2
            add(self.trim, p, 0.69, (u * 3, v * 0.1))

        self.trim.grid(96, 6, rim)

    def build(self, ctx):
        self.body()
        self.neckline()
        self.finish()
        rough = 0.54 if self.key == "blouson" else 0.91 if self.knit else 0.79
        fabric = cloth(self.knit, rough)
        outer = self.shell.build("Outer", fabric, ctx.arm)
        if self.cut.wrist < 1077:
            elbow_creases(outer, self.sleeves, 72, 0.53 + 0.46 * self.cut.drape)
        self.trim.build("Bindings", fabric, ctx.arm)
        if self.inner.v:
            self.inner.build(
                "Inset", material("Lining", (1, 1, 1), 0.84, vertex=True), ctx.arm
            )
        if self.metal.v:
            self.metal.build(
                "Fasteners", material("Findings", (1, 1, 1), 0.32, vertex=True), ctx.arm
            )
        if self.cut.wrist > 857:
            bare_arms(ctx, self.cut.wrist / 1000)

    def button(self, p, r, color):
        x, y, z = p

        def disk(u, v):
            a = tau * u
            k = 1 - 0.99 * v
            depth = 1 + 2 * ease(v / 0.13) + 0.85 * bell((v - 0.21) / 0.09)
            shade = 1 - 0.5 * bell(v / 0.12) - 0.23 * bell((v - 0.74) / 0.13)
            add(
                self.metal,
                (x + r * k * cos(a), y + r * k * sin(a), z + depth),
                np.array(color) * shade,
                (u, v),
                body_weight(x, y),
            )

        self.metal.grid(20, 8, disk)

    def facing(self, s):
        c, key = self.cut, self.key
        width = {"cardigan": 27, "blouson": 14, "blouse": 13}.get(key, 18)

        def band(u, v):
            y = c.hem + (1402 - c.hem) * v
            p = self.front(s, y, width * u)
            p[2] += 1.9 + 1.8 * sin(u * pi)
            shade = 0.84 - 0.19 * bell((u - 0.93) / 0.06)
            if key == "cardigan":
                shade -= 0.09 * cos(14 * pi * u)
            if key == "blouson":
                shade -= 0.49 * ease((0.37 - u) / 0.11)
            add(self.trim, p, shade, (u * width / 160, y / 160))

        self.trim.grid(16, self.last, band, s < 0)

        if key == "blouson":

            def chain(u, v):
                y = 940 + 448 * v
                p = self.front(s, y, 1 + u * 2.5)
                p[2] += 3.7 + 0.86 * cos(tau * 96 * v)
                add(self.metal, p, (0.21, 0.22, 0.22), (u, v))

            self.metal.grid(3, 384, chain, s < 0)
            if s > 0:

                def pull(u, v):
                    p = self.front(1, 1152 + 40 * v, 0)
                    p += [(u - 0.5) * 11 + 6 * (1 - v), 0, 8 - 3 * v]
                    add(self.metal, p, (0.31, 0.32, 0.3), (u, v))

                self.metal.grid(4, 12, pull)
        elif s > 0:
            positions = {
                "blazer": [967, 1056, 1145],
                "suit": [1010, 1088],
                "coat": [897, 1000, 1103],
                "cardigan": [906, 997, 1088, 1179],
                "blouse": [1030, 1100, 1170, 1240, 1310, 1380],
            }
            color = {"blazer": (0.48, 0.28, 0.082), "blouse": (0.71, 0.74, 0.73)}.get(
                key, (0.09, 0.069, 0.055)
            )
            for y in positions[key]:
                p = self.front(s, y, width * 0.51)
                p[2] += 3
                self.button(p, 5 if key == "blouse" else 8.5, color)

    def pocket(self, s, height, width, depth, slant):
        # 袋口と蓋を胸や腰の丸みに沿わせる。
        def flap(u, v):
            y = height + v * depth + slant * u
            offset = 95 if self.key == "coat" else 64
            p = self.front(s, y, offset + width * u - abs(self.edge(s, y)[0]))
            p[2] += 3.6 + 1.6 * sin(pi * v) + 1.7 * u
            shade = 0.86 - 0.15 * bell((v - 0.12) / 0.06) - 0.14 * bell((1 - u) / 0.05)
            add(self.trim, p, shade, (width * u / 160, y / 160))

        self.trim.grid(22, 10, flap, s < 0)

    def lapel(self, s):
        # 西洋襟は上襟と下襟の間を V 字に切る。折り山は胸の上で緩やかに返す。
        coat = self.key == "coat"
        start = {"suit": 1090, "coat": 1142, "blazer": 1155}[self.key]
        notch = 1316 if coat else 1342
        width = 83 if coat else 63

        def thickness(p, height):
            # 襟の返りは胸元で立ち、肩では身頃に沿って寝る。肩紐の下に襟先が収まる厚みにする。
            flat = ease((p[1] - 1240) / 74) * ease((abs(p[0]) - 53) / 29)
            return height + (2.8 - height) * flat

        def lapel_roll(u, v):
            y = start + (notch - start) * v + u * 16 * v**3
            w = (4 + width * v) * u
            p = self.front(s, y, w)
            p[0] -= s * 6 * (1 - u) * v
            p[2] += thickness(p, 4 + 10 * sin(pi * u) * v + 5 * v)
            shade = 0.89 - 0.16 * bell((u - 0.96) / 0.031) - 0.13 * bell(u / 0.12)
            add(self.trim, p, shade, (w / 160, y / 160))

        self.trim.grid(16, 40, lapel_roll, s < 0)

        def collar(u, v):
            w = (width * (1 - v) ** 0.74 + 3) * u
            y = notch + (1428 - notch) * v + ((u - 0.48) * 46 + 9) * (1 - v) ** 2
            p = self.front(s, y, w)
            p[2] += thickness(p, 8 + 5 * sin(pi * u))
            add(self.trim, p, 0.86 - 0.13 * bell(u / 0.06), (w / 160, y / 160))

        self.trim.grid(16, 22, collar, s < 0)

    def tie(self):
        # 架空の制服用。剣先は留めた前身頃に隠し、結び目の下だけ絞る。
        rows = np.array(
            [
                [1133, 31, 0],
                [1300, 24, 4],
                [1380, 12, 9],
                [1391, 15, 12],
                [1394, 13, 8],
                [1398, 15, 11],
                [1421, 24, 10],
                [1430, 17, 4],
            ]
        )

        def silk(u, v):
            y = 1133 + 297 * v
            radius, height = profile(rows, y)
            x = (2 * u - 1) * radius
            # 結び目を胸側へ巻き込み、横から見てもシャツとの間を開けない。
            bulge = (height + 6) * (sin(u * pi) ** 0.42)
            z = self.inside(y, x) + bulge - 2 - 13 * ease((y - 1420) / 10)
            stripe = (y - 0.52 * x) % 59
            color = (
                (0.48, 0.28, 0.10)
                if 4 < stripe < 8 and y < 1394
                else (0.24, 0.016, 0.027)
            )
            add(
                self.inner,
                (x, y, z),
                np.array(color) * (0.72 + 0.28 * sin(pi * u)),
                (u, v),
            )

        self.inner.grid(24, 152, silk)

    def collar(self):
        key = self.key
        if self.jacket or key == "blouson":

            def stand(u, v):
                a = 0.84 + u * (tau - 1.68)
                h = 1431 - 12 * cos(a)
                p = np.array(neck_section(a, h / 1000, 0.003)) * 1000
                p[1] += 35 * v - 20
                p += np.array([sin(a), 0, cos(a)]) * (13 - 5 * v + 2 * sin(v * pi))
                add(
                    self.trim,
                    p,
                    0.82 - 0.16 * bell((v - 0.91) / 0.05),
                    (u * 3, v * 0.18),
                )

            self.trim.grid(96, 10, stand)
        if key in ("blouse", "blazer", "suit"):
            surface = self.trim if key == "blouse" else self.inner

            def fold(u, v):
                a = 0.15 + u * (tau - 0.3)
                side = 1 if u < 0.5 else -1
                tip = bell(min(u, 1 - u) / 0.082)
                a += side * 0.41 * v * tip
                h = 1455 - 12 * cos(a)
                y = h - (35 + 34 * tip) * v
                p = np.array(neck_section(a, y / 1000, 0.002 + 0.013 * v)) * 1000
                p[2] += 11 * tip * v
                if cos(a) > 0.48:
                    z = (
                        self.front(side, y, abs(p[0]))[2]
                        if key == "blouse"
                        else self.inside(y, p[0])
                    )
                    p[2] += (
                        ease((cos(a) - 0.48) / 0.35)
                        * ease(v / 0.58)
                        * max(0, z + 5 - p[2])
                    )
                add(surface, p, 0.9 - 0.12 * bell((v - 0.94) / 0.04), (u * 3, v * 0.34))

            surface.grid(120, 18, fold, True)
            if key != "blazer":
                # 左右の襟先の奥に台襟の前端を入れる。前立てから喉までをつなぎ、
                # 見上げたときに首の下の切り口が見えないようにする。
                def band(u, v):
                    a = 1.34 * (u - 0.5)
                    y = 1406 + v * (38 + 4 * (1 - cos(a)))
                    x, _, z = np.array(neck_section(a, y / 1000, 0.003)) * 1000
                    front = (
                        self.front(1 if x >= 0 else -1, y, abs(x))[2]
                        if key == "blouse"
                        else self.inside(y, x)
                    )
                    z += max(0, front + 1.8 - z) * (1 - ease((v - 0.16) / 0.84))
                    z += 1.3 * bell((u - 0.54) / 0.055)
                    value = 0.79 + 0.11 * v - 0.19 * bell((u - 0.59) / 0.018)
                    value -= 0.19 * bell((v - 0.91) / 0.047)
                    add(surface, (x, y, z), value, (0.52 * u, 0.234 * v))

                surface.grid(44, 16, band)
                tip = np.array(neck_section(0, 1.434, 0.003)) * 1000
                tip[2] += 4.4
                self.button(tip, 4.8, (0.72, 0.747, 0.76))

    def hem(self):
        c = self.cut
        width = {"blouson": 36, "knit": 54, "cardigan": 29}.get(self.key, 14)

        def binding(u, v):
            # 向かい合う前端をつないでしまわないよう、各列で裾を折る。
            a = tau * u
            j = np.interp(c.hem + v * width, self.heights, np.arange(self.last + 1))
            i = round(u * 96)
            t = j - int(j)
            p = self.grid[int(j), i] * (1 - t) + self.grid[int(j) + 1, i] * t
            rib = self.knit or self.key == "blouson"
            d = 1.9 + 0.33 * cos(42 * a) if rib else 1.6
            p += np.array([sin(a), 0, cos(a)]) * d
            shade = 0.76 - 0.15 * bell((v - 0.87) / 0.06)
            if rib:
                shade += 0.064 * cos(42 * a)
            add(self.trim, p, shade, (u * 6, width * v / 160))

        self.trim.grid(96, 12, binding)

    def finish(self):
        self.hem()
        if self.key in ("tee", "knit"):
            # 丸首の縁は身頃に沿わせ、襟ぐりを二重に縫う。
            def rib(u, v):
                i = round(u * 96)
                j = v * 3
                row = min(2, int(j))
                f = j - row
                p = (1 - f) * self.grid[-4 + row, i] + f * self.grid[-3 + row, i]
                p += np.array([sin(tau * u), 0.45, cos(tau * u)]) * (2 + sin(pi * v))
                add(
                    self.trim,
                    p,
                    0.8
                    - 0.22 * bell((v - 0.14) / 0.07)
                    - 0.14 * bell((v - 0.29) / 0.05),
                    (u * 3, v * 0.1),
                )

            self.trim.grid(96, 14, rib)
        self.collar()
        if self.key == "blazer":
            self.tie()
        if self.key == "suit":

            def placket(u, v):
                y = 1090 + 333 * v
                x = (u - 0.5) * 23
                add(
                    self.inner,
                    (x, y, self.inside(y, x) + 2),
                    0.77 - 0.16 * bell((u - 0.94) / 0.09),
                    (u, v),
                )

            self.inner.grid(12, 58, placket)
            for y in [1160, 1235, 1310, 1385]:
                self.button((0, y, self.inside(y, 0) + 2), 5, (0.62, 0.67, 0.69))
        for s, _ in SIDES:
            if self.jacket:
                self.lapel(s)
                self.pocket(
                    s,
                    939 if self.key != "coat" else 834,
                    55 if self.key == "coat" else 76,
                    36,
                    -10,
                )
                if s > 0 and self.key != "coat":
                    self.pocket(s, 1221, 64, 14, 9)
            if self.key == "blouson":
                self.pocket(s, 986, 62, 13, 87)
            if self.cut.opening or self.key == "blouse":
                self.facing(s)


def build(ctx, key):
    Garment(key).build(ctx)
