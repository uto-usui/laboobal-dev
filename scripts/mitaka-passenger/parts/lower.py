"""駅の座標系で服と靴を裁ち、白シャツの乗客と同じ関節に合わせる。"""

from math import cos, exp, pi, sin, sqrt, tau

import numpy as np

from mesh import Surface, blend, ease, material, relief
from tailor import knee_creases, roll

VARIANTS = {
    "denim": {"slot": "bottom"},
    "tapered": {"slot": "bottom"},
    "skirt": {"slot": "bottom"},
    "skirt-sheer": {"slot": "bottom"},
    "sneakers": {"slot": "shoes"},
    "loafers": {"slot": "shoes"},
    "pumps": {"slot": "shoes"},
}

SIDES = (("l", 1), ("r", -1))
HOSE = (0.054, 0.047, 0.048)
SHEER = (0.58, 0.36, 0.258)


def bell(x):
    return exp(-x * x)


def sections(rows):
    # 断面の極大・極小を通り過ぎないよう、そこでだけ接線を水平にする。
    table = np.asarray(rows, dtype=float)
    axis, values = table[:, 0], table[:, 1:]
    slope = np.diff(values, axis=0) / np.diff(axis)[:, None]
    a, b = slope[:-1], slope[1:]
    middle = np.where(a * b > 0, 2 * a * b / np.where(a + b == 0, 1, a + b), 0)
    tangent = np.vstack((slope[0], middle, slope[-1]))

    def sample(x):
        i = max(0, min(len(axis) - 2, np.searchsorted(axis, x) - 1))
        span = axis[i + 1] - axis[i]
        t = max(0, min(1, (x - axis[i]) / span))
        return (
            values[i]
            + (values[i + 1] - values[i]) * ease(t)
            + span * t * (1 - t) * ((1 - t) * tangent[i] - t * tangent[i + 1])
        )

    return sample


def weave(name, twill=False):
    v, u = np.mgrid[:512, :512] * (tau / 512)
    grain = np.random.default_rng(618).normal(0, 0.000012, v.shape)
    grain += 0.000019 * (np.sin(108 * u) + np.cos(96 * v))
    if twill:
        grain += 0.000038 * np.sin(36 * u - 48 * v + 0.41 * np.sin(108 * u))
    return relief(name, grain, 0.15, 0.15)


def leg_weight(side, y, x):
    if y < 0.20:
        return blend("foot_" + side, "calf_" + side, ease((y - 0.053) / 0.064))
    if y < 0.70:
        return blend("calf_" + side, "thigh_" + side, ease((y - 0.415) / 0.152))
    # 中央の縫い合わせでは左右の脚に同じ重みを渡す。
    seat = ease((y - 0.763) / 0.153)
    left = ease(0.5 + x / 0.098)
    return {
        "pelvis": seat,
        "thigh_l": (1 - seat) * left,
        "thigh_r": (1 - seat) * (1 - left),
    }


def stockings(arm, skirt, inset=False, sheer=False):
    tone = np.array(SHEER if sheer else HOSE)
    hose = Surface()
    # くるぶし、アキレス腱、ふくらはぎをそれぞれ別の高さで絞る。
    shin = sections(
        [
            (0.052, 0.031, 0.042, 0.087, -0.004),
            (0.077, 0.032, 0.041, 0.087, -0.006),
            (0.11, 0.029, 0.036, 0.087, -0.005),
            (0.155, 0.031, 0.036, 0.088, -0.003),
            (0.213, 0.036, 0.043, 0.089, -0.002),
            (0.302, 0.049, 0.055, 0.091, -0.006),
            (0.353, 0.051, 0.058, 0.092, -0.004),
            (0.412, 0.045, 0.05, 0.09, 0.006),
            (0.467, 0.044, 0.049, 0.087, 0.019),
            (0.495, 0.047, 0.053, 0.087, 0.021),
            (0.546, 0.052, 0.057, 0.088, 0.019),
            (0.618, 0.062, 0.071, 0.089, 0.019),
        ]
    )
    for side, sign in SIDES:

        def at(u, v, side=side, sign=sign):
            a = tau * u
            y = 0.052 + (0.566 if skirt else 0.074 if inset else 0.152) * v
            rx, rz, cx, cz = shin(y)
            if inset:
                rx -= 0.002
                rz -= 0.002
            x = sign * (
                cx + (rx + 0.003 * bell((y - 0.079 + 0.007 * sin(a)) / 0.012)) * sin(a)
            )
            if sheer:
                # 靴の縁に沿う範囲だけ、くるぶしの下を内側に絞る。
                x -= sign * 0.00165 * sin(a) * ease((0.099 - y) / 0.024)
            z = cz + rz * cos(a) + 0.004 * bell((y - 0.49) / 0.03) * max(0, cos(a)) ** 5
            shade = (1 - 0.4 * v**8) * (0.90 + 0.12 * cos(a) ** 2)
            if sheer:
                # 膝頭とくるぶしの赤みは薄手のストッキング越しにも少し残る。
                warmth = bell((y - 0.492) / 0.037) * max(0, cos(a)) + 0.45 * bell(
                    (y - 0.078) / 0.025
                )
                shade *= 1 - 0.095 * bell((y - 0.094) / 0.032)
                tint = tone * (1 + np.array((0.049, -0.067, -0.065)) * warmth)
            else:
                tint = tone
            hose.add((x, y, z), leg_weight(side, y, x), (u, v), tint * shade)

        hose.grid(40, 72 if skirt else 20, at, sign < 0)
    hose.build(
        "Ankles" if inset else "Stockings",
        material("Hosiery", (1, 1, 1), 0.62 if sheer else 0.74, vertex=True),
        arm,
    )


def waist(arm, color, denim):
    band, brass = Surface(), Surface()

    def belt(u, v, extra=0):
        a = tau * u
        h = 0.956 + 0.039 * v - 0.005 * cos(a)
        r = 0.0012 * (bell((v - 0.08) * 24) + bell((v - 0.92) * 24)) + extra
        shade = 0.88 + 0.12 * sin(pi * v)
        band.add(
            ((0.159 + r) * sin(a), h, 0.020 + (0.122 + r) * cos(a)),
            {"pelvis": 1},
            (u, v),
            color * shade,
        )

    band.grid(112, 16, belt)
    if denim is not None:
        for pos in (0.07, 0.22, 0.39, 0.5, 0.61, 0.78, 0.93):
            band.grid(
                5,
                10,
                lambda u, v, pos=pos: belt(
                    pos + (u - 0.5) * 0.014,
                    v * 1.14 - 0.07,
                    0.003 + 0.0015 * sin(pi * v),
                ),
            )
        brass.oval((0, 0.972, 0.144), (0.0075, 0.0075, 0.003), {"pelvis": 1})
        brass.build(
            "WaistButton",
            material(
                "ButtonMetal",
                (0.39, 0.23, 0.099) if denim else (0.11, 0.083, 0.063),
                0.37,
            ),
            arm,
        )
    band.build("Waistband", material("WaistCloth", (1, 1, 1), 0.8, vertex=True), arm)


def trousers(arm, denim, cargo=False, *, wide=False):
    fabric, trim = Surface(), Surface()
    color = np.array((0.040, 0.098, 0.175) if denim else (0.34, 0.275, 0.192))
    if cargo:
        color = np.array((0.029, 0.026, 0.031))
    hem = 0.096 if denim else 0.157
    if wide:
        color = np.array((0.081, 0.073, 0.082))
        hem = 0.085
    # 高さ、左右と前後の半径、中心の X と Z。デニムには靴の甲で止まる余りを持たせる。
    leg = sections(
        [
            (0.096, 0.065, 0.073, 0.087, 0.012),
            (0.135, 0.064, 0.072, 0.087, 0.008),
            (0.179, 0.061, 0.067, 0.087, 0.003),
            (0.239, 0.061, 0.066, 0.088, 0.002),
            (0.334, 0.061, 0.067, 0.089, 0.001),
            (0.425, 0.059, 0.064, 0.088, 0.012),
            (0.49, 0.061, 0.070, 0.087, 0.021),
            (0.55, 0.063, 0.069, 0.088, 0.022),
            (0.64, 0.073, 0.081, 0.089, 0.017),
            (0.724, 0.082, 0.092, 0.089, 0.016),
            (0.785, 0.09, 0.104, 0.09, 0.015),
            (0.84, 0.09, 0.115, 0.089, 0.013),
            (0.88, 0.086, 0.124, 0.088, 0.012),
            (0.958, 0.081, 0.118, 0.076, 0.019),
            (0.988, 0.076, 0.113, 0.075, 0.020),
        ]
    )

    for side, sign in SIDES:

        def cut(u, y, extra=0, sign=sign):
            a = tau * u
            rx, rz, cx, cz = leg(y)
            if cargo:
                # 膝の曲げの中心は変えず、脛と裾にだけゆとりを足す。
                room = 0.011 * ease((0.73 - y) / 0.21)
                rx += room
                rz += room
            front, out = sin(a), -cos(a)
            if wide:
                # 腿から裾へ筒の太さを保ち、裾が甲の上で折れる余りを出す。
                loose = ease((0.785 - y) / 0.17)
                rx += loose * (0.023 + 0.004 * bell((y - 0.362) / 0.18))
                rz += loose * 0.029
                cx += loose * 0.006
            elif not denim:
                narrow = ease((0.428 - y) / 0.27)
                rx -= 0.013 * narrow
                rz -= 0.013 * narrow
                rx += 0.003 * bell((y - 0.694) / 0.128)
            # 膝裏の折り目と膝頭から脇に流れる斜めのしわを分ける。
            rear = max(0, -front)
            knee = y - 0.479 + 0.029 * out + 0.009 * sign
            ridges = (
                (0.0046 * rear + 0.0023)
                * bell(knee / 0.072)
                * sin(119 * knee + 1.7 * cos(3 * a))
            )
            ridges += (
                0.0033
                * bell((knee - 0.048 * out) / 0.065)
                * sin(176 * (knee - 0.032 * out))
                * (1 - front)
                * 0.5
            )
            if cargo:
                # 膝を曲げる位置を挟んで切替えを入れ、裾まで縦に細い皺を残す。
                joint = y - 0.509 + 0.012 * front
                ridges += (
                    0.0015
                    * sin(17 * a + sin(39 * y) + sign * 0.46)
                    * ease((0.83 - y) / 0.2)
                )
                ridges -= 0.0017 * bell(joint / 0.005)
            knee_folds = ridges
            ridges += 0.0015 * cos(6 * a + 11 * y + sign) * ease((0.79 - y) / 0.11)
            if denim:
                stack = y - 0.16 - 0.031 * sin(2 * a + sign * 0.31)
                ridges += (
                    (0.006 * sin(99 * stack) + 0.003 * sin(157 * stack + 3 * out))
                    * bell(stack / 0.074)
                    * ease((y - hem) / 0.032)
                )
                whiskers = (
                    0.00325
                    * cos(128 * (y - 0.032 * out) + sign + sin(3 * a))
                    * bell((y - 0.762) / 0.067)
                    * max(0, front)
                )
                ridges += whiskers
            else:
                ridges *= 0.58
                ridges += 0.0038 * bell(out / 0.12) * ease((0.87 - y) / 0.1)
                ridges += 0.0031 * sin(10 * a + 0.5) * bell((y - 0.799) / 0.11)
            if wide:
                stack = y - 0.144 - 0.023 * sin(2 * a + sign)
                ridges += 0.008 * sin(95 * stack) * bell(stack / 0.068)
                ridges += (
                    0.0042 * cos(7 * a + 2 * y + sign * 0.62) * ease((0.88 - y) / 0.13)
                )
                ridges -= 0.003 * bell((out + 0.09) / 0.052) * bell((y - 0.723) / 0.18)
            # 腰骨から股下へ流れる山を、ポケットの縁も含めて同じ面に載せる。
            pull = y - 0.803 - 0.039 * out + sign * 0.006
            ridges += (
                (0.0046 if denim else 0.0035)
                * max(0, front)
                * (
                    roll(pull / 0.013)
                    + 0.7 * roll((pull + 0.032 - 0.013 * out) / 0.011)
                )
            )
            # 脇は身頃の面で縫い代の厚みを出し、膝の補正もしわと一緒に効かせる。
            seam = bell((u - 0.5) / 0.011)
            r = (
                ridges
                + (0.001 if denim else 0.00048) * seam
                + 0.0019 * bell((y - hem - 0.012) / 0.004)
            )
            # 内股から一周し、開いた股上の端を前後の中心で合わせる。
            seat = ease((y - 0.785) / 0.084)
            hip_angle = pi * u - 0.19 * sin(a)
            x = (cx + (rx + r) * out) * (1 - seat) + (rx + cx) * sin(hip_angle) * seat
            z = cz + (rz + r) * front * (1 - seat) + rz * cos(hip_angle) * seat
            x += extra * ((1 - seat) * out + seat * sin(hip_angle))
            z += extra * ((1 - seat) * front + seat * cos(hip_angle))
            if u in (0, 1) and y >= 0.785:
                x = 0
            if y < 0.785:
                # 股下で左右の筒が重なりすぎないようにする。
                x = max(0, x)
            y += (
                (0.012 * front + 0.004 * sin(3 * a + sign)) * ease((0.161 - y) / 0.065)
                if denim or wide
                else 0
            )
            shade = (
                1
                + 0.23 * min(0, ridges / 0.008)
                - 0.025 * seam
                - 0.32 * bell((y - 0.949) / 0.013)
            )
            shade -= 0.28 * ease((0.036 - x) / 0.036) * bell((y - 0.765) / 0.08)
            if denim:
                shade += 0.44 * bell((y - 0.62) / 0.21) * max(0, front) ** 3
                shade += 0.18 * bell((y - 0.37) / 0.19) * rear
                shade += 0.017 * sin(24 * a + 12 * y) + 0.029 * cos(
                    9 * a + 21 * y + sign
                )
                shade += 0.052 * sin(23 * a + sin(y * 140) + sign) * cos(y * 77 + 5 * a)
                # 摩擦で白くなるのは折り目の山。脇は縫い縮みで擦れる位置が少しずつ変わる。
                wear = (
                    0.21
                    * seam
                    * (0.65 + 0.23 * sin(165 * y + sign) + 0.12 * cos(259 * y))
                )
                wear += 0.34 * max(0, whiskers / 0.00325) ** 1.6
                wear += 0.31 * rear * max(0, knee_folds / 0.009) ** 1.5
                shade += wear * np.array((1.9, 1.25, 0.90))
            if cargo:
                shade *= (
                    1
                    - 0.30 * bell(joint / 0.005)
                    + 0.16 * bell((joint + 0.009) / 0.004)
                )
            return (sign * x, y, z), shade

        def panel(u, v, side=side):
            # 股下の最終列で内股の頂点を合わせ、股上の中央に穴が開かないようにする。
            y = (
                hem + (0.785 - hem) * v / 0.75
                if v <= 0.75
                else 0.785 + 0.201 * (v - 0.75) * 4
            )
            p, shade = cut(u, y)
            fabric.add(p, leg_weight(side, p[1], p[0]), (u * 3, y * 6), color * shade)

        fabric.grid(72, 144, panel, sign < 0)

        def strip(path, width, tone, lift=0.002, side=side, sign=sign):
            def thread(u, v):
                a, y = path(u, v)
                p, shade = cut(a + width * (u - 0.5), y, lift)
                trim.add(p, leg_weight(side, p[1], p[0]), (u, v), tone * shade)

            trim.grid(3, 48, thread, sign < 0)

        # 斜めの前ポケット、後ろの貼りポケットと片玉縁。
        strip(
            lambda u, v: (
                0.48 - 0.24 * v,
                0.838 + 0.119 * v**0.53 if denim else 0.801 + 0.151 * v,
            ),
            0.012,
            color * 0.51,
        )
        if cargo:
            from hero.jacket import bellows

            bellows(trim, cut, side, sign, color)

        if denim:

            def pocket(u, v, side=side):
                center = 0.745
                a = center + (u - 0.5) * (0.19 + 0.045 * v)
                y = 0.814 + 0.096 * v + 0.023 * abs(2 * u - 1) * (1 - v) - 0.011 * u
                p, shade = cut(a, y, 0.003)
                edge = min(u, 1 - u, v, 1 - v)
                trim.add(
                    p,
                    leg_weight(side, y, p[0]),
                    (u, v),
                    color * shade * (0.85 + 0.55 * bell((edge - 0.05) / 0.02)),
                )

            trim.grid(26, 22, pocket, sign < 0)
            if sign > 0:
                strip(
                    lambda u, v: (0.033 * ease(v / 0.29), 0.818 + 0.136 * v),
                    0.005,
                    color * 1.15,
                )
        else:
            strip(
                lambda u, v: (0.74 + 0.22 * (u - 0.5), 0.884 + 0.009 * v - 0.008 * u),
                0,
                color * 0.57,
            )
    obj = fabric.build(
        "Jeans" if denim else "Tapered",
        material(
            "Indigo" if denim else "Chino",
            (1, 1, 1),
            0.84,
            weave("TrouserWeave", denim),
            vertex=True,
        ),
        arm,
    )
    trim.build("PocketSeams", material("Topstitch", (1, 1, 1), 0.81, vertex=True), arm)
    knee_creases(obj, 1.0 if denim else 0.76)
    waist(arm, color, denim)
    stockings(arm, False)


def skirt(arm, sheer):
    cloth = Surface()
    color = np.array((0.063, 0.084, 0.109))

    def pleats(u, v):
        a = tau * u
        opening = (1 - v) ** 1.37
        y = (
            0.523
            + 0.463 * v
            + (0.009 * sin(5 * a + 0.2) + 0.005 * cos(8 * a)) * opening
        )
        f = 19 * a + 0.9 * sin(4 * a) + 0.28 * sin(7 * a + 3 * v)
        fold = (
            0.016 * sin(f) + 0.004 * sin(2 * f - 0.4) + 0.007 * sin(8 * a + v)
        ) * opening
        r = fold + 0.0018 * bell((v - 0.025) / 0.006)
        x = (
            0.155 + 0.066 * opening**2.1 + 0.009 * bell((v - 0.75) / 0.15) + r * opening
        ) * sin(a)
        z = 0.02 + (
            0.113 + 0.047 * opening + 0.009 * bell((v - 0.74) / 0.15) + r
        ) * cos(a)
        left = ease(0.5 + x / 0.144)
        hip = ease((y - 0.69) / 0.235)
        # 階段で曲げた膝の裏に後ろ裾を挟まないよう、裾だけをすねにも追従させる。
        rear = ease((-cos(a) - 0.12) / 0.56) * ease((0.675 - y) / 0.126)
        hip += 0.11 * rear
        knee = 0.26 * rear
        w = {
            "pelvis": hip,
            "thigh_l": (1 - hip - knee) * left,
            "thigh_r": (1 - hip - knee) * (1 - left),
            "calf_l": knee * left,
            "calf_r": knee * (1 - left),
        }
        shade = 1 + 0.23 * min(0, fold / 0.015) - 0.22 * bell((y - 0.951) / 0.015)
        cloth.add((x, y, z), w, (u * 7, v * 3), color * shade)

    cloth.grid(192, 64, pleats)
    cloth.build(
        "PleatedSkirt",
        material("Crepe", (1, 1, 1), 0.89, weave("CrepeNormal"), vertex=True),
        arm,
    )
    waist(arm, color, None)
    stockings(arm, True, sheer=sheer)
    if sheer:
        # 靴は独立に選ぶので、履き口に見える明るい甲だけをスカート側に含める。
        footwear(arm, "pumps", instep_only=True)


def footwear(arm, key, instep_only=False, trail=False, *, sand=False):
    boot = key == "boots"
    runner = key == "sneakers"
    pump = key == "pumps"
    end = 0.204 if runner else 0.197
    upper, outsole, details, instep = Surface(), Surface(), Surface(), Surface()
    # 既存の革靴と曲げ方が違うので、甲の先はつま先の骨で曲がり始める手前に収める。
    opening_length = 0.137
    instep_color = np.array(SHEER) * 0.79 if instep_only else np.array(HOSE)
    leather = np.array(
        (0.58, 0.56, 0.51)
        if runner
        else (0.035, 0.027, 0.028)
        if pump
        else (0.071, 0.032, 0.019)
    )
    sole = np.array((0.64, 0.603, 0.536) if runner else (0.019, 0.016, 0.015))
    if boot:
        leather = np.array([0.012, 0.010, 0.014])
    if sand:
        leather = np.array((0.405, 0.239, 0.132))
        sole = np.array((0.62, 0.525, 0.392))
    if trail:
        leather = np.array((0.091, 0.082, 0.083))
    # 左右非対称な靴型。土踏まずは内側を深く、母趾球の先では小指側を先に絞る。
    last = sections(
        [
            (-0.064, 0, 0, 0.047),
            (-0.061, 0.017, 0, 0.077),
            (-0.051, 0.032, 0, 0.091),
            (-0.033, 0.039, 0, 0.091),
            (0.000, 0.040, 0.001, 0.098),
            (0.033, 0.039, 0.005, 0.102),
            (0.068, 0.042, 0.006, 0.082),
            (0.106, 0.050, 0.003, 0.058),
            (0.132, 0.051, 0, 0.051),
            (0.157, 0.047, -0.004, 0.047),
            (0.179, 0.037, -0.008, 0.043),
            (end - 0.005, 0.019, -0.012, 0.036),
            (end, 0, -0.013, 0.024),
        ]
    )

    def profile(z):
        width, offset, high = last(z)
        if pump:
            width *= 0.91 - 0.18 * ease((z - 0.129) / 0.065)
            # パンプスの履き口は他の靴の甲より低くし、閉じた靴の内側にストッキングを収める。
            high -= 0.003 * ease((z + 0.064) / 0.023) * ease((0.122 - z) / 0.03)
        rocker = (0.011 if runner else 0.006) * ease((z - 0.139) / (end - 0.139))
        arch = ease((0.101 - z) / 0.108)
        base = rocker + (
            0.019
            if runner
            else (0.007 + 0.023 * arch if pump else 0.011 + 0.012 * arch)
        )
        crown = high + rocker + (0.01 if runner else 0)
        return width, offset, base, crown

    for side, sign in SIDES:

        def add(mesh, x, y, z, color, side=side, sign=sign):
            # 支点より先の靴底はすべてつま先に追従させて床へのめり込みを防ぎ、甲だけ緩やかに曲げる。
            soft = ease(y / 0.043)
            toe = ease((z - 0.112 + 0.024 * soft) / (0.008 + 0.055 * soft))
            w = blend("foot_" + side, "ball_" + side, toe)
            mesh.add((sign * (0.087 + x), y, z), w, (x * 8, z * 8), color)

        def vamp(mesh, t, z, lift, color):
            width, offset, base, crown = profile(z)
            a = t * pi * 0.5
            d = max(0, cos(a)) ** 0.64
            x = offset + (width + lift) * sin(a)
            y = base - 0.001 + (crown - base + 0.001) * d + lift * d
            shade = 0.86 + 0.14 * d - 0.17 * bell((z - 0.005) / 0.054) * d
            add(mesh, x, y, z, color * shade)

        if pump:
            # 履き口の縁より低く、濃いタイツの面より 0.5 mm 外側に置く。
            def opening(u, v):
                t = (2 * u - 1) * 0.71
                z = -0.053 + opening_length * sqrt(max(0, 1 - (t / 0.72) ** 2)) * v
                vamp(
                    instep,
                    t,
                    z,
                    0.0012 if instep_only else 0.0007,
                    instep_color,
                )

            instep.grid(44, 44, opening, sign > 0)
            if instep_only:
                continue

        def along(v):
            return -0.064 + (end + 0.064) * (0.5 - 0.5 * cos(pi * v))

        def top(u, v):
            z = along(v)
            t = 2 * u - 1
            vamp(upper, t, z, 0, leather)

        upper.grid(44, 82, top, sign > 0)

        def welt(u, v):
            z = along(v)
            width, offset, base, _ = profile(z)
            bottom = base - (0.019 if runner else 0.007 if pump else 0.011)
            # 正面から見て、左の縁から靴底を回り、右の縁まで。底の端を少し丸める。
            edge = 2 * u - 1
            t = min(1, abs(edge) / 0.7)
            progress = max(0, (abs(edge) - 0.7) / 0.3)
            radius = 0.0018 * min(1, width / 0.01)
            rim = ease((progress - 0.83) / 0.17)
            x = (
                (1 if edge > 0 else -1)
                * (width + radius * (1.0 + sin(pi * progress) - 1.45 * rim))
                * t
            )
            y = (
                bottom
                + (base + 0.001 - bottom) * progress
                + 0.002 * sin(pi * rim)
                + 0.0015 * t**16 * (1 - progress)
            )
            dark = (0.29 if runner else 0.55) + 0.71 * ease(progress * 6)
            if runner:
                dark *= 1 - 0.34 * bell((progress - 0.76) / 0.06)
            add(outsole, offset + x, max(0, y), z, sole * dark)

        outsole.grid(60, 82, welt, sign < 0)
        if trail:
            # 中底は土踏まずだけ絞り、外周は踵からつま先まで2層に分ける。
            for border in [-1, 1]:

                def midsole(u, v, border=border):
                    z = along(u)
                    width, offset, base, _ = profile(z)
                    rise = 0.008 * bell((z - 0.045) / 0.035)
                    y = base - 0.018 + rise + 0.023 * v
                    side_width = (
                        width
                        + 0.003
                        + 0.002 * sin(v * pi)
                        - 0.002 * bell((z - 0.05) / 0.04)
                    )
                    tone = sole * (
                        0.95
                        - 0.27 * bell((v - 0.78) / 0.064)
                        - 0.75 * ease((0.21 - v) / 0.064)
                    )
                    add(outsole, offset + border * side_width, y, z, tone)

                outsole.grid(88, 18, midsole, sign * border > 0)

                def overlay(u, v, border=border):
                    t = border * (0.63 + 0.36 * u)
                    z = 0.076 + 0.081 * v + 0.016 * cos(u * pi)
                    color = np.array((0.145, 0.136, 0.132)) * (
                        1.0 - 0.49 * bell((v - 0.11) / 0.06)
                    )
                    vamp(details, t, z, 0.0024, color)

                details.grid(22, 25, overlay, sign * border > 0)
                for k in range(3):

                    def vent(u, v, k=k, border=border):
                        t = border * (0.59 + u * 0.336)
                        z = -0.042 + 0.013 * k + 0.009 * v + 0.017 * u
                        vamp(details, t, z, 0.0028, np.array((0.166, 0.157, 0.157)))

                    details.grid(13, 4, vent, sign * border > 0)
        if not runner:

            def heel(u, v):
                a = tau * u
                z = -0.064 + 0.035 * (1 + cos(a))
                width = 0.030 if pump else 0.036
                _, _, base, _ = profile(z)
                x = width * sin(a) * (1 + 0.07 * v)
                h = (base - 0.005) * v
                add(outsole, x, h, z, sole * (0.74 if v < 0.22 else 1))

            outsole.grid(48, 10, heel, sign < 0)

            def sole_cap(u, v):
                a = tau * u
                add(
                    outsole,
                    (0.030 if pump else 0.036) * sin(a) * v,
                    0,
                    -0.029 + 0.035 * cos(a) * v,
                    sole * 0.5,
                )

            center = len(outsole.v)
            sole_cap(0, 0)
            for k in range(49):
                sole_cap(k / 48, 1)
                if k:
                    face = (center, center + k + 1, center + k)
                    outsole.f.append(face if sign > 0 else face[::-1])

        # 靴ひもや帯は甲と同じ靴型から採り、曲げても離れないようにする。
        if runner:

            def tongue(u, v):
                z = 0.012 + 0.093 * v
                vamp(details, (2 * u - 1) * 0.45, z, 0.0021, leather * 0.67)

            details.grid(20, 24, tongue, sign > 0)
            for j in range(5):
                for slope in (-1, 1):

                    def lace(u, v, j=j, slope=slope):
                        t = (2 * u - 1) * 0.43
                        z = 0.023 + 0.014 * j + 0.014 * t * slope + 0.0048 * (v - 0.5)
                        vamp(
                            details,
                            t,
                            z,
                            0.004 + 0.0013 * sin(pi * v) + 0.0007 * slope,
                            np.array(
                                (0.34, 0.316, 0.284) if trail else (0.81, 0.785, 0.72)
                            ),
                        )

                    details.grid(22, 5, lace, sign > 0)
            for position in (-1, 1):

                def quarter(u, v, position=position):
                    t = position * (0.45 + 0.47 * u)
                    z = -0.046 + 0.119 * v + 0.038 * u
                    vamp(
                        details,
                        t,
                        z,
                        0.0014,
                        np.array(
                            (0.391, 0.228, 0.123)
                            if sand
                            else (0.061, 0.057, 0.057)
                            if trail
                            else (0.25, 0.29, 0.285)
                        ),
                    )

                details.grid(16, 34, quarter, sign * position > 0)

                def stripe(u, v, position=position):
                    t = position * (0.53 + 0.37 * u)
                    z = 0.022 + 0.022 * v - 0.023 * u
                    vamp(
                        details,
                        t,
                        z,
                        0.0023,
                        np.array(
                            (0.41, 0.397, 0.375) if trail else (0.047, 0.081, 0.116)
                        ),
                    )

                if not sand:
                    details.grid(14, 10, stripe, sign * position > 0)
                if trail:
                    # 明るいパイピングで補強布の縁を拾う。
                    for seam in (-0.036, 0.086):

                        def tape(u, v, seam=seam, position=position):
                            t = position * (0.46 + 0.47 * u)
                            z = seam + 0.024 * u + 0.003 * v + 0.004 * sin(pi * u)
                            vamp(details, t, z, 0.0026, np.array((0.58, 0.54, 0.46)))

                        details.grid(14, 3, tape, sign * position > 0)
        elif not pump and not boot:

            def strap(u, v):
                t = (2 * u - 1) * 0.85
                z = 0.036 + 0.029 * v + 0.014 * t * t
                vamp(details, t, z, 0.003 + 0.001 * sin(pi * v), leather * 0.76)

            details.grid(38, 10, strap, sign > 0)

            def slot(u, v):
                vamp(
                    details,
                    (2 * u - 1) * 0.16,
                    0.047 + 0.006 * v,
                    0.0048,
                    leather * 0.17,
                )

            details.grid(16, 3, slot, sign > 0)
        for position in (-1, 1):

            def piping(u, v, position=position):
                if pump:
                    a = pi * 0.5 * u
                    t = 0.71 * sin(a)
                    z = -0.052 + opening_length * cos(a)
                else:
                    a = pi * 0.5 * ease((u - 0.49) / 0.51)
                    t = 0.55 * cos(a)
                    z = (
                        (0.115 if runner else 0.049)
                        + (0.034 if runner else 0.107) * u
                        + 0.024 * sin(a)
                    )
                vamp(
                    details,
                    position * (t + 0.036 * (v - 0.5)),
                    z + 0.003 * (v - 0.5) * sin(a),
                    0.0016 + 0.0015 * sin(pi * v),
                    leather * (0.64 if runner else 1.48),
                )

            details.grid(46, 6, piping, sign < 0)
    if instep_only:
        instep.build(
            "StockingInstep", material("SheerInstep", (1, 1, 1), 0.62, vertex=True), arm
        )
        return
    upper.build(
        "Uppers",
        material(
            "Canvas" if runner else "Calfskin",
            (1, 1, 1),
            0.79 if runner else 0.34,
            weave("CanvasNormal") if runner else None,
            vertex=True,
        ),
        arm,
    )
    outsole.build(
        "Outsoles", material("OutsoleRubber", (1, 1, 1), 0.65, vertex=True), arm
    )
    details.build(
        "VampTrim",
        material("Trim", (1, 1, 1), 0.7 if runner else 0.38, vertex=True),
        arm,
    )
    if pump:
        instep.build("Instep", material("Sheer", (1, 1, 1), 0.71, vertex=True), arm)
    if boot:
        return
    # 既存スラックスの靴だけを替えたときにも、裾の内側が空洞にならないようにする。
    stockings(arm, False, True)


def build(ctx, key):
    slot = VARIANTS[key]["slot"]
    if slot == "shoes":
        footwear(ctx.arm, key)
    elif key in ("skirt", "skirt-sheer"):
        skirt(ctx.arm, key == "skirt-sheer")
    else:
        trousers(ctx.arm, key == "denim")
