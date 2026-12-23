"""広場を渡る鉄骨、梁に固定したプランター、改札までの屋根。"""

from math import cos, pi, sin

import numpy as np
import profiles as m
from assembly import (
    beam,
    bolt,
    brace,
    ceiling,
    i_section,
    layout,
    sheet,
)
from profiles import TAU, X, Y, Z, member, panel, pipe

x, y = beam["x"], beam["y"]
ends = beam["joints"]
lip = 11.40
top = 14.37


def splice(p, direction, across, height=0.196, length=0.335):
    p = np.array(p)
    v = np.cross(direction, across)
    member(
        "Joint", p - across * (length / 2), p + across * (length / 2), height, 0.015, v
    )
    for a in [-1.5, -0.5, 0.5, 1.5]:
        for b in [-1, 0, 1]:
            bolt(
                p
                + across * (a * length * 0.235)
                + v * (b * height * 0.317)
                + direction * 0.007,
                direction,
            )


def cross_truss():
    m.part = "Cross"
    west = np.array([x, y, 0])
    i_section(west - 10.04 * Z, west + 11.04 * Z, 0.174, 0.178, 0.018, 0.015)
    for z in (-9.999, 11):
        # 下弦の高さから側壁の下端まで立ち上げ、受け金物を壁の内側に差し込む。
        wall = z + (0.066 if z < 0 else -0.066)
        panel("Enamel", (x, y, z), (0.332, 0.415, 0.057))
        i_section([x, y, wall], [x, 10.592, wall], 0.12, 0.164, 0.014, 0.013, up=Z)
        panel("Joint", [x, 10.39, wall], (0.342, 0.045, 0.225))
        for du in (-0.125, 0.125):
            for dv in (-0.079, 0.079):
                bolt([x + du, 10.364, wall + dv], -Y)
        for a in (-0.11, 0.11):
            for b in (-0.137, 0.137):
                bolt(
                    (x + a, y + b, z + (0.028 if z < 0 else -0.028)), Z if z < 0 else -Z
                )
    # 梁の上面に沿わせた電線管を長手の鉄骨へ曲げてつなぐ。
    for px, h, r in ((x - 0.039, 0.114, 0.012), (x + 0.021, 0.121, 0.018)):
        pipe("Joint", (px, y + h, -10), (px, y + h, 11), r)
        for z in np.arange(-9.75, 11, 0.86):
            pipe("Enamel", (px, y + h, z), (px, y + h, z + 0.019), r + 0.004)
            panel("Enamel", (px, y + 0.102, z + 0.009), (0.034, 0.029, 0.019))
    for j, z in enumerate(ends):
        base = west + z * Z
        panel("Enamel", base, (0.248, 0.217, 0.294))
        panel("Joint", base - 0.126 * X, (0.012, 0.173, 0.266))
        for s in (-1, 1):
            for t in (-1, 1):
                bolt(base - 0.133 * X + 0.102 * s * Z + 0.055 * t * Y, -X)
        for side, stop in (
            (-1, ends[j - 1] if j else -10),
            (1, ends[j + 1] if j < 3 else 11),
        ):
            dz = (stop - z) / 2
            end = base + dz * Z + (lip - y - 0.229) * Y
            brace(base + 0.078 * side * Z + 0.071 * Y, end, 0.063, 0.057)
            if side > 0 or not j:
                member("Enamel", end - 0.057 * Y, end + 0.25 * Y, 0.048, 0.055)
                panel("Enamel", end, (0.079, 0.144, 0.239))
                for u in (-0.071, 0, 0.071):
                    bolt(end - 0.04 * X + u * Z, -X)
                panel("Angle", end + 0.219 * Y, (0.179, 0.019, 0.231))
            for t in range(2):
                p = base + 0.074 * side * Z + 0.073 * Y
                direction = m.unit(end - p)
                bolt(p + direction * (0.073 + 0.077 * t) - X * 0.039, -X)
        if j in (0, 1, 2):
            elbow = [
                [x - 0.333 + 0.209 * cos(t), y + 0.101, z - 0.228 + 0.209 * sin(t)]
                for t in np.linspace(0, pi / 2, 24)
            ]
            m.cable(
                "Joint",
                [
                    [x - 0.124, y + 0.101, z - 0.74],
                    *elbow,
                    [x - 0.86, y + 0.101, z - 0.019],
                ],
                0.013,
            )
            pipe(
                "Enamel",
                (x - 0.17, y + 0.1, z - 0.53),
                (x - 0.024, y + 0.1, z - 0.53),
                0.014,
            )
    for at in (-2.27, -0.166, 1.663):
        p = np.array([at, y - 0.068, -1.03])
        splice(p, -Y, X, 0.126, 0.334)
        for s in (-1, 1):
            pipe(
                "Joint",
                p + 0.063 * s * Z - 0.013 * Y,
                p + 0.063 * s * Z + 0.198 * X - 0.013 * Y,
                0.009,
            )
    # 低い方のチャンネルが植木鉢を受け、枠の裏には配水管が通る。
    panel("Joint", (x, y - 0.279, 0.5), (0.144, 0.207, 21.0), tint=0.76)
    for h in (-0.142, -0.383):
        panel("Enamel", (x - 0.018, y + h, 0.5), (0.286, 0.031, 21.0))
    panel("Angle", (x, y - 0.401, 0.5), (0.221, 0.011, 20.988))
    for at in np.arange(-9.95, 11, 0.875):
        panel("Joint", (x, y - 0.407, at), (0.251, 0.016, 0.023))
        for s in (-1, 1):
            bolt((x + s * 0.094, y - 0.416, at), -Y, "Screw")
    pipe("Angle", (x + 0.11, y - 0.285, -10), (x + 0.11, y - 0.285, 11), 0.026)
    for i in range(24):
        z = -10 + (i + 0.5) * 0.875
        p = np.array([x, y - 0.246, z])
        panel(
            "Satin",
            p + 0.089 * X,
            (0.182, 0.217, 0.852),
            0.004,
            tint=0.8 + 0.11 * (i % 3),
        )
        panel("Soil", p + 0.09 * X + 0.109 * Y, (0.163, 0.029, 0.83))
        for s in (-1, 1):
            panel("Enamel", p + 0.087 * X + s * 0.399 * Z, (0.265, 0.235, 0.022))
            panel("Enamel", p - 0.061 * X + s * 0.393 * Z, (0.042, 0.251, 0.036))
            bolt(p - 0.084 * X + s * 0.393 * Z - 0.077 * Y, -X)
        member(
            "Aluminium",
            p - 0.098 * X + 0.075 * Y - 0.432 * Z,
            p - 0.098 * X + 0.075 * Y + 0.432 * Z,
            0.027,
            0.081,
        )
    for at in (-9.02, -6.97, -3.48, -0.15, 2.74, 6.15, 8.18, 10.21):
        splice((x - 0.081, y - 0.265, at), -X, Z, 0.178, 0.318)
        for s in (-1, 1):
            panel("Joint", (x - 0.092, y - 0.256, at + 0.167 * s), (0.048, 0.2, 0.014))
    # 上向きの視点からは、梁の下面に取り付けた箱と曲がった配線も見える。
    for at in (-6.08, 0.515, 8.73):
        p = np.array([x + 0.019, y - 0.414, at])
        panel("Joint", p, (0.19, 0.028, 0.176))
        for s in (-1, 1):
            panel("Satin", p - 0.057 * Y + 0.078 * X * s, (0.014, 0.114, 0.118))
            bolt(p - 0.084 * Y + 0.091 * X * s, s * X, "Bolt")
        panel("Enamel", p - 0.158 * Y, (0.174, 0.16, 0.182), 0.004)
        panel("Aluminium", p - 0.231 * Y, (0.173, 0.025, 0.178))
        for i in range(-5, 6):
            panel("Angle", p - 0.245 * Y + i * 0.012 * Z, (0.113, 0.004, 0.004))
        m.cable(
            "Casing",
            [
                p - 0.045 * X + 0.177 * Z,
                p - 0.04 * X - 0.043 * Y + 0.211 * Z,
                p - 0.04 * X - 0.086 * Y + 0.13 * Z,
                p - 0.04 * X - 0.098 * Y + 0.077 * Z,
            ],
            0.007,
        )
    for z in (-7.71, 1.96, 5.85):
        pipe("Joint", (x, y - 0.44, z), (x, y - 0.37, z), 0.022)
        pipe("Joint", (x, y - 0.521, z), (x, y - 0.43, z), 0.133, 64, 0.003)
        pipe("Angle", (x, y - 0.526, z), (x, y - 0.52, z), 0.114)
        for r in (0.02, 0.041, 0.062, 0.084, 0.105):
            m.hoop("Joint", (x, y - 0.527, z), r, 0.005, 0.004, 0.0017, sides=64)


def longitudinal():
    m.part = "Frame"
    for j, z in enumerate(ends):
        stop = np.array([x, y, z])
        start = np.array([-3.8, y, z])
        i_section(start, stop, 0.109, 0.126, 0.011, 0.009)
        i_section(
            start + (top - y) * Y,
            np.array([1.44, top, z]),
            0.148,
            0.128,
            0.015,
            0.012,
            "Angle",
        )
        for u in [-3.79, -1.19, 1.41]:
            p = np.array([u, y, z])
            i_section(p, p + (top - y) * Y, 0.105, 0.103, 0.012, 0.012, up=Z)
            for h in (y + 0.127, top - 0.113):
                side = 1 if z < -4.6 else -1
                splice((u, h, z + side * 0.059), side * Z, X, 0.204, 0.26)
            if u < 0:
                a, b = (y, top) if u < -2 else (top, y)
                brace([u, a, z], [u + 2.6, b, z], 0.094, 0.081)
        # 正面の白い折り天井から出る最後の支柱だけ、照明より手前で折り返す。
        brace([1.41, y, z], [x, lip - 0.112, z], 0.066, 0.077)
        i_section(stop + 0.072 * Y, [x, lip, z], 0.079, 0.081, 0.009, 0.009, up=Z)
        # 黒い見切りの手前で斜材と縦材をつなぐ。奥で止めると下からは切れて見える。
        knee = np.array([x, lip - 0.168, z])
        panel("Joint", knee - 0.094 * X, (0.038, 0.283, 0.162))
        panel("Enamel", knee - 0.115 * Y, (0.213, 0.023, 0.157))
        for s in (-1, 1):
            panel("Joint", knee + s * 0.074 * Z, (0.221, 0.255, 0.017))
            for h in (-0.079, 0.041):
                bolt(knee + Y * h + s * 0.047 * Z - 0.114 * X, -X)
                bolt(knee + Y * h + s * 0.082 * Z - 0.035 * X, s * Z)
        for u in (-2.34, 0.137, 2.59):
            splice([u, y - 0.063, z], -Y, X, 0.124, 0.296)
        # 薄肉管に被せた金具と半球状の監視カメラ。
        for u in (-2.72, 2.125):
            c = np.array([u, y - 0.078, z])
            pipe("Enamel", c - 0.043 * Y, c + 0.021 * Y, 0.073)
            pipe("Satin", c - 0.052 * Y, c - 0.042 * Y, 0.048)
            cap(c - 0.052 * Y)
    for z in ends[:2]:
        member("Angle", [-3.8, 14.298, z], [1.44, 14.298, z], 0.17, 0.22, Y)
        member("Angle", [1.45, 14.291, z], [x, 11.367, z], 0.128, 0.156, Y)
        for u in (-2.505, 0.13):
            member("Enamel", [u, y, z], [u, 14.286, z], 0.066, 0.075, Z)
            panel("Joint", [u, y + 0.143, z], (0.226, 0.281, 0.12))
            for s in (-1, 1):
                bolt([u, y + 0.153, z + s * 0.063], s * Z)
    # 斜めの振れ止めには継ぎ板を一枚ずつ置く。
    for i, z in enumerate(ends[:-1]):
        left = np.array([-3.8, y + 0.019, z])
        right = np.array([-3.8, y + 0.019, ends[i + 1]])
        apex = (left + right) * 0.5 + X * 3.14
        if i == 0:
            apex = np.array([-4.11, 11.43, -5.12])
            member("Enamel", apex, apex + Y * 2.88, 0.057, 0.058)
            member("Enamel", right + Y * 0.03, right + Y * 2.54, 0.063, 0.069)
        for start in (left, right):
            member("Enamel", start, apex, 0.063, 0.051)
            middle = (start + apex) * 0.5
            u = m.unit(apex - start)
            splice(middle - 0.038 * Y, -Y, u, 0.071, 0.337)
        panel("Joint", apex, (0.316, 0.081, 0.277))
        for s in (-1, 1):
            for t in (-1, 1):
                bolt(apex + X * 0.114 * s + Z * 0.081 * t - 0.043 * Y, -Y)


def cap(c):
    # 球の赤道を台座の中に入れ、レンズの極は円周より細く閉じる。
    a, t = np.meshgrid(np.linspace(0, TAU, 41), np.linspace(0, pi / 2 - 0.023, 18))
    n = np.stack([np.cos(t) * np.cos(a), -np.sin(t), np.cos(t) * np.sin(a)], axis=-1)
    uv = np.stack([a, t], axis=-1) * 0.046
    p = c + 0.046 * n
    m.add("Lens", p, n, m.grid(*a.shape), uv)
    m.disc("Lens", p[0], Y)
    m.disc("Lens", p[-1], -Y)
    m.curve_extent(p, 0.046 * (1 - cos(pi / 40) * cos(pi / 68)))


def gate():
    m.part = "GateTruss"
    for at in (-21, -14, -7):
        for h in (10.38, 13.91):
            i_section([at, h, -10], [at, h, 0], 0.222, 0.224, 0.021, 0.018)
        for i in range(5):
            z = -10 + i * 2.5
            pos = np.array([at, 10.38, z])
            i_section(pos, pos + 3.53 * Y, 0.115, 0.124, 0.014, 0.012, up=Z)
            for h in (10.54, 13.78):
                panel("Enamel", (at, h, z), (0.161, 0.368, 0.33))
                for side in (-1, 1):
                    splice((at + side * 0.086, h, z), X * side, Z, 0.28, 0.33)
            if i < 4:
                brace(
                    pos + (3.53 * Y if i % 2 else 0),
                    pos + 2.50 * Z + (0 if i % 2 else 3.53 * Y),
                    0.099,
                    0.094,
                )


def roof():
    m.part = "Roof"
    # 1.4 m までは幕の吊り座がある高い天井。折り下げた先は暗い見切りで納める。
    for a, b, z, d in [(-21, -3.8, -5, 10), (-3.8, 1.45, 0.5, 21), (x, 6.42, 0.5, 21)]:
        panel("Ivory", ((a + b) / 2, ceiling + 0.06, z), (b - a, 0.156, d), 0.004)
        for lane in np.arange(z - d / 2 + 0.063, z + d / 2, 0.126):
            member(
                "Ivory",
                [a, ceiling - 0.008, lane],
                [b, ceiling - 0.008, lane],
                0.027,
                0.122,
                Y,
                0.0031,
                tint=0.972 + 0.016 * cos(lane * 73),
            )
        for i in np.arange(z - d / 2 + 1.5, z + d / 2, 3.14):
            for u in np.arange(a + 1.37, b - 0.5, 3.85):
                downlight((u, ceiling - 0.022, i))
    # 下地と羽目板の面の差を 3.5 mm にする。深くすると遠くで目地の影が点々と途切れる。
    offset = m.unit([ceiling - lip, x - 1.448, 0]) * 0.019
    member(
        "Ivory",
        [1.448, ceiling, 0.5] + offset,
        [x, lip, 0.5] + offset,
        0.095,
        21.02,
        Y,
        0.004,
        tint=0.82,
    )
    for z in np.arange(-9.94, 11, 0.124):
        a, b = np.array([1.448, ceiling, z]), np.array([x, lip, z])
        member("Ivory", a, b, 0.064, 0.117, Y, 0.003, tint=0.975 + 0.014 * sin(80 * z))
    for z in (-9.38, -6.041, -3.144, 0.013, 3.18, 6.21, 9.28):
        p = np.array([2.931, 12.281, z])
        pipe("Aluminium", p - 0.054 * Y, p + 0.262 * Y, 0.211, 56)
        pipe("Joint", p - 0.062 * Y, p - 0.028 * Y, 0.23, 56)
        pipe("Downlight", p - 0.073 * Y, p - 0.052 * Y, 0.183, 56)
    panel("Angle", (x, lip - 0.108, 0.5), (0.182, 0.217, 21))
    panel("Bronze", (x - 0.036, lip - 0.013, 0.5), (0.144, 0.059, 21))
    panel("Ivory", (x + 0.066, (ceiling + lip) / 2, 0.5), (0.116, ceiling - lip, 21))
    for z in np.arange(-9.38, 11, 1.38):
        downlight((x, lip - 0.216, z), 0.044)
    for a, b, z, d in [
        (6.42, 11.12, 0.5, 21),
        (11.12, 16, -8, 4),
        (11.12, 16, 4.57, 12.86),
    ]:
        panel("Edge", ((a + b) * 0.5, ceiling + 0.055, z), (b - a, 0.152, d))
        count = round((b - a) / 0.103)
        width = (b - a) / count
        for i in range(count):
            panel(
                "Veneer",
                (a + (i + 0.5) * width, ceiling - 0.011, z),
                (width - 0.0018, 0.026, d),
                0.0018,
                tint=0.9 + 0.086 * cos(41 * i),
            )
    for u in (7.47, 7.946, 8.422, 9.34, 9.81, 10.28):
        panel("Bronze", (u, ceiling - 0.098, 0.5), (0.072, 0.157, 20.95))
        for z in np.arange(-9.9, 10.96, 2.98):
            panel("Angle", (u, ceiling - 0.066, z), (0.139, 0.081, 0.075))
    for z in np.arange(-9.2, 11, 3.1):
        for u in (8.53, 11.68, 13.91):
            if -6 < z < -1.86 and u > 11:
                continue
            panel("Aluminium", (u, ceiling - 0.041, z), (1.629, 0.045, 0.248))
            panel("Satin", (u, ceiling - 0.062, z), (1.571, 0.014, 0.212))
            for i in (-0.59, 0, 0.59):
                downlight((u + i, ceiling - 0.068, z), 0.083)
    # 4 重灯に電源を送る短いラダーと天井格子。穴から吊り材を下ろす。
    for z in (-4.41, 0.38):
        for h in (13.872, 14.083):
            panel("Bronze", (6.46, h, z), (5.15, 0.036, 0.038))
        for j in range(17):
            u = 3.906 + j * 0.30
            h = 13.872 if j % 2 else 14.083
            member("Angle", [u, h, z], [u + 0.301, 27.955 - h, z], 0.022, 0.02)
        for u in (4.04, 5.83, 8.815):
            pipe("Angle", [u, 14.057, z], [u, ceiling, z], 0.012)
            panel("Angle", [u, ceiling - 0.044, z], (0.138, 0.071, 0.14))
    for z in np.arange(-5.1, 1.75, 0.103):
        panel("Ivory", (6.87, 14.443, z), (1.102, 0.069, 0.099))
    for z in (-5.01, 1.695):
        panel("Angle", (6.876, 14.423, z), (1.142, 0.133, 0.031))
    for z in (-10, 11):
        start = -21 if z < 0 else -3.8
        width = 16 - start
        cx = (16 + start) / 2
        panel("Edge", (cx, 12.47, z), (width, 4.15, 0.206))
        panel("Ivory", (cx, 10.932, z), (width, 1.11, 0.344))
        panel("Angle", (cx, 11.53, z), (width, 0.054, 0.37))
        panel("Downlight", (cx, 14.26, z), (width, 0.088, 0.419))
        for i in np.arange(start, 11.1, 1.22):
            panel("Bronze", (i, 12.855, z), (0.048, 2.76, 0.32))
    # 南側は低い天井から上の部分が抜ける。トラスの端に採光用の高窓を納める。
    panel("Ivory", (-12.4, 10.889, 0.065), (17.24, 0.85, 0.135))
    for h in (11.301, 13.613, 14.408):
        panel("Bronze", (-12.4, h, 0.037), (17.204, 0.066, 0.129))
    panel("Aluminium", (-12.4, 11.361, 0.019), (17.21, 0.032, 0.214))
    for a, b in ((-21, -14), (-14, -7), (-7, -3.8)):
        n = round((b - a) / 1.43)
        dx = (b - a) / n
        for j in range(n):
            u = a + j * dx
            panel("Bronze", (u, 12.847, 0.043), (0.051, 3.293, 0.116))
            panel("Satin", (u, 12.891, -0.022), (0.021, 3.142, 0.022))
            for lo, hi in ((11.315, 13.6), (13.625, 14.416)):
                panel(
                    "Frost",
                    (u + 0.5 * dx, (lo + hi) / 2, 0.068),
                    (dx - 0.035, hi - lo, 0.031),
                    0.003,
                    tint=0.917 + 0.055 * cos(u * 8.15),
                )
            for h in (11.399, 13.607, 14.337):
                bolt((u, h, -0.028), -Z, "Screw")
    panel("Angle", (-12.4, 14.481, 0.055), (17.24, 0.094, 0.128))
    panel("Edge", (-21, 12.47, -5), (0.17, 4.24, 10))
    panel("Ivory", (-3.8, 12.47, 5.5), (0.17, 4.24, 11))
    for u in (-18.74, -10.43, -4.93):
        for z in (-8.89, -1.076):
            panel("Joint", (u, ceiling - 0.035, z), (0.76, 0.034, 0.612))
            for k in range(13):
                panel(
                    "Satin",
                    (u, ceiling - 0.054, z + (k - 6) * 0.038),
                    (0.66, 0.009, 0.015),
                )


def downlight(p, r=0.093):
    p = np.array(p)
    pipe("Aluminium", p - 0.015 * Y, p + 0.014 * Y, r * 1.153, 44)
    pipe("Angle", p - 0.021 * Y, p - 0.008 * Y, r * 1.058, 40)
    pipe("Downlight", p - 0.0245 * Y, p - 0.011 * Y, r * 0.91, 40)


def flag():
    m.part = "Hanging"
    b = layout["banner"]
    w, h = b["width"], b["height"]
    top = np.array((b["x"], b["top"], b["z"]))

    def ripple(s, t):
        return (
            0.011 * np.sin(TAU * 3 * s + 0.98 * np.sin(t * 5))
            + 0.004 * np.sin(13 * TAU * s + 0.4 * t)
            + 0.019 * np.cos(t * 8 + s * 4)
        ) * np.sin(pi * t)

    sheet("Banner", top - Y * h / 2, w * Z, -h * Y, bend=ripple, thick=0.004)
    for u, r in ((0.202, 0.017), (0.004, 0.027), (-h, 0.019)):
        half = (2.72 if u < 0 else 5.36) * 0.5
        p = top + Y * u
        pipe("Satin", p - Z * half, p + Z * half, r, 32)
        for sign in (-1, 1):
            pipe(
                "Aluminium",
                p + sign * Z * (half - 0.021),
                p + sign * Z * (half + 0.014),
                r + 0.006,
            )
    for s in (-1, 1):
        p = top + s * Z * 2.35
        q = [p[0], ceiling, p[2]]
        pipe("Satin", p, q, 0.011)
        pipe("Steel", np.array(q) - 0.062 * Y, q, 0.082)
        panel("Joint", p + 0.136 * Y, (0.063, 0.286, 0.072))
        bolt(p + 0.15 * Y - 0.033 * X, -X, "Bolt")
        for side in (-1, 1):
            bolt(p + 0.21 * Y + 0.032 * X + side * 0.02 * Z, X, "Screw")
        for j in range(7):
            p = top + Z * s * (0.075 + 0.18 * j)
            pipe("Angle", p - 0.008 * Z, p + 0.008 * Z, 0.029)
