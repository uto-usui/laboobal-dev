"""リブ編みのハイネック、ツイードの台形スカート、膝下丈のブーツ。"""

from math import cos, exp, pi, sin, tau

import numpy as np

from mesh import Surface, blend, ease, material, relief, texture
from parts.lower import SIDES, footwear, leg_weight, sections
from tailor import arm_weight, elbow_creases, roll, sleeve_folds, trunk


def bell(x):
    return exp(-x * x)


def knit():
    v, u = np.mgrid[0:512, 0:512] / 512
    yarn = np.cos(2 * pi * 18 * u + 0.23 * np.sin(2 * pi * 40 * v))
    nap = 0.00032 * yarn + 0.00010 * np.sin(tau * (74 * v + 8 * u))
    return material(
        "Ivory", (1, 1, 1), 0.89, relief("Ribbing", nap, 0.089, 0.09), vertex=True
    )


def sweater(arm, points):
    cloth = Surface()
    ivory = np.array([0.904, 0.890, 0.866])
    # 体型から胸の前後幅を測る。体の表面を直接出さず、脇と腰に少し余裕を残す。
    x, y, z = points.T
    chest = z[(np.abs(x) < 0.115) & (y > 1.204) & (y < 1.29)]
    front = np.clip(np.percentile(chest, 99), 0.115, 0.152)
    shape = sections(
        [
            (1.02, 0.132, 0.098, 0.027),
            (1.047, 0.148, 0.117, 0.026),
            (1.073, 0.148, 0.111, 0.029),
            (1.106, 0.141, 0.108, 0.031),
            (1.16, 0.143, 0.107, 0.032),
            (1.225, 0.154, (front + 0.077) / 2, 0.027),
            (1.265, 0.154, (front + 0.082) / 2, 0.024),
            (1.30, 0.152, 0.112, 0.022),
            (1.34, 0.154, 0.104, 0.019),
            (1.38, 0.169, 0.091, 0.022),
            (1.404, 0.147, 0.084, 0.021),
            (1.423, 0.10, 0.074, 0.022),
            (1.436, 0.061, 0.064, 0.022),
        ]
    )

    def body(u, v):
        a = (u - 0.5) * tau
        h = 1.041 + 0.395 * v
        rx, rz, cz = shape(h)
        side = sin(a)
        dr = bell((h - 1.075) / 0.053)
        fold = dr * (
            0.005 * roll((h - 1.062 + 0.013 * sin(4 * a)) / 0.008)
            + 0.003 * sin(a * 13 + 5 * v)
        )
        fold += 0.0011 * sin(37 * a + 3 * v) * (0.5 + 0.5 * dr)
        fold += 0.0014 * bell((h - 1.05) / 0.003)
        # 胸の中心は左右の張りを編み地が橋渡しする。
        z = cz + (rz + fold) * cos(a)
        z += (
            0.021
            * bell((h - 1.248) / 0.076)
            * bell((abs(side) - 0.39) / 0.40)
            * max(0, cos(a))
        )
        z += 0.003 * bell((h - 1.148) / 0.061) * sin(17 * a + 12 * v) * max(0, cos(a))
        tone = 1 - 0.11 * dr - 0.17 * bell((h - 1.032) / 0.016) - 0.18 * v**15
        tone -= 0.15 * abs(side) ** 7 * bell((h - 1.258) / 0.10)
        cloth.add(((rx + fold) * side, h, z), trunk(h), (u * 11, v * 5), ivory * tone)

    cloth.grid(108, 78, body)

    def collar(u, v):
        a = u * tau
        y = 1.401 + v * 0.083 + 0.004 * sin(3 * a + v) - 0.015 * max(0, cos(a)) ** 3
        r = 0.073 + 0.002 * cos(5 * pi * v + 0.7 * sin(a)) + 0.005 * (1 - v) ** 5
        r += 0.004 * sin(pi * v) - 0.007 * v**12
        w = blend("spine_03", "neck_01", ease(v * 1.24))
        cloth.add(
            (r * sin(a), y, 0.023 + (r + 0.002) * cos(a)),
            w,
            (u * 5, v),
            ivory
            * (0.90 - 0.13 * (1 - v) ** 3 - 0.08 * cos(5 * pi * v + 0.7 * sin(a))),
        )

    cloth.grid(84, 38, collar)
    sleeves = {}
    for side, sign in SIDES:
        tube = sections(
            [
                (0.821, 0.219, 0.024, 0.036, 0.044),
                (0.848, 0.219, 0.026, 0.043, 0.046),
                (0.87, 0.22, 0.023, 0.049, 0.05),
                (0.938, 0.212, 0.010, 0.046, 0.049),
                (1.005, 0.206, -0.009, 0.047, 0.051),
                (1.075, 0.201, -0.021, 0.045, 0.048),
                (1.15, 0.195, -0.007, 0.046, 0.051),
                (1.25, 0.18, 0.012, 0.051, 0.059),
                (1.33, 0.171, 0.017, 0.056, 0.066),
                (1.36, 0.168, 0.018, 0.056, 0.066),
                (1.39, 0.163, 0.019, 0.044, 0.05),
                (1.406, 0.146, 0.02, 0.024, 0.024),
                (1.412, 0.134, 0.021, 0.002, 0.003),
            ]
        )

        def sleeve(u, v, side=side, sign=sign, tube=tube):
            h = 0.824 + 0.588 * v
            a = tau * (u - 0.5)
            cx, cz, rx, rz = tube(h)
            crease = 0.00063 * sleeve_folds(a, h * 1000, sign) + 0.003 * bell(
                (h - 0.881) / 0.038
            ) * sin(176 * h + 1.5 * cos(a))
            crease += 0.0016 * bell((h - 0.814) / 0.002)
            shade = (
                0.98
                - 0.12 * bell((h - 0.854) / 0.007)
                - 0.15 * bell((h - 1.28) / 0.082) * max(-sign * sin(a), 0)
            )
            w = arm_weight(h, side)
            cap = ease((h - 1.327) / 0.08)
            w = {n: v * (1 - cap) for n, v in w.items()}
            w["spine_03"] = cap
            cloth.add(
                (sign * cx + (rx + crease) * sin(a), h, cz + (rz + crease) * cos(a)),
                w,
                (u * 4, v * 7),
                ivory * shade,
            )

        start = len(cloth.v)
        cloth.grid(52, 92, sleeve)
        sleeves[sign] = range(start, len(cloth.v))
    # 身頃から袖山まで同じ傾きで、肩の外側を下げる。
    for i, (x, y, z) in enumerate(cloth.v):
        dx = 0.041 * ease((y - 1.21) / 0.16) * ease((abs(x) - 0.095) / 0.08)
        dy = 0.020 * ease((y - 1.17) / 0.20) * ease((abs(x) - 0.092) / 0.082)
        cloth.v[i] = (x * (1 - dx), y - dy, z)
    obj = cloth.build("Outer", knit(), arm)
    elbow_creases(obj, sleeves, 52, 0.62)


def tweed():
    rng = np.random.default_rng(352)
    v, u = np.mgrid[:768, :768] / 768
    # 太い緯糸、縦の細い糸、節のある白い糸を交ぜる。縫い目で柄を連続させる。
    noise = rng.normal(size=u.shape)
    cross = np.cos(tau * (v * 62 + u * 7)) * 0.5 + 0.5

    def thread(a, b):
        t = a * 8 + 0.021 * np.sin(tau * 5 * b) + 0.009 * noise
        return np.exp(-(((t - np.round(t)) / 0.058) ** 2)) * (
            0.47 + 0.53 * np.sin(tau * (b * 66 + a)) ** 2
        )

    yarn = thread(u, v) * 0.63 + thread(v, u) * 0.53 + 0.30 * thread(u + 0.035, v)
    value = np.clip(
        0.161 + 0.101 * noise + 0.036 * cross + yarn * (0.58 + 0.30 * noise),
        0.035,
        0.89,
    )
    norm = relief(
        "TweedWeave", 0.0005 * yarn + 0.00014 * noise + 0.00019 * cross, 0.23, 0.23
    )
    mat = material("Tweed", (1, 1, 1), 0.85, norm, vertex=True)
    tree = mat.node_tree
    im = tree.nodes.new("ShaderNodeTexImage")
    im.image = texture("TweedCloth", value[:, :, None] * [0.91, 0.931, 1.05])
    tree.links.new(
        im.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"]
    )
    return mat


def skirt(arm):
    skirt = Surface()
    cut = sections(
        [
            (0.65, 0.207, 0.154, 0.020),
            (0.735, 0.200, 0.148, 0.018),
            (0.83, 0.193, 0.144, 0.013),
            (0.89, 0.19, 0.142, 0.009),
            (0.94, 0.18, 0.133, 0.017),
            (0.99, 0.154, 0.121, 0.023),
            (1.035, 0.143, 0.111, 0.024),
            (1.053, 0.144, 0.112, 0.024),
        ]
    )

    def panel(u, v):
        a = tau * (u - 0.5)
        h = 0.65 + 0.403 * v
        rx, rz, cz = cut(h)
        fold = (
            0.003 * sin(11 * a + v) * (0.3 + 0.7 * (1 - v))
            + 0.002 * bell((h - 1.013) / 0.003)
            + 0.0018 * bell((h - 0.655) / 0.003)
        )
        x = (rx + fold) * sin(a)
        z = cz + (rz + fold) * cos(a)
        shade = (
            1
            - 0.31 * bell((h - 1.012) / 0.003)
            - 0.22 * bell((h - 1.044) / 0.007)
            - 0.16 * bell((abs(a) - pi / 2) / 0.017)
        )
        # 裾の左右は別の太ももに追従する。正面と後ろの中央で左右の影響をつなぐ。
        left = ease(0.5 + x / 0.124)
        pelvis = ease((h - 0.751) / 0.177)
        w = {
            "pelvis": pelvis,
            "thigh_l": left * (1 - pelvis),
            "thigh_r": (1 - left) * (1 - pelvis),
        }
        skirt.add(
            (x, h + 0.002 * sin(5 * a) * (1 - v), z),
            w,
            (u * 5, v * 1.72),
            np.full(3, shade),
        )

    skirt.grid(128, 68, panel)
    skirt.build("PleatedSkirt", tweed(), arm)


def boots(arm):
    # 甲と踵は共通の靴型を使い、履き口をふくらはぎまで延ばす。
    footwear(arm, "boots")
    legs, leather = Surface(), Surface()
    shin = sections(
        [
            (0.36, 0.047, 0.055, 0.087, -0.002),
            (0.416, 0.044, 0.051, 0.087, 0.006),
            (0.465, 0.044, 0.049, 0.087, 0.018),
            (0.49, 0.047, 0.056, 0.088, 0.022),
            (0.525, 0.05, 0.055, 0.088, 0.018),
            (0.584, 0.059, 0.065, 0.089, 0.017),
            (0.662, 0.068, 0.075, 0.09, 0.018),
            (0.74, 0.075, 0.082, 0.091, 0.019),
        ]
    )
    tube = sections(
        [
            (0.031, 0.042, 0.058, 0.087, -0.003),
            (0.071, 0.043, 0.064, 0.087, 0.002),
            (0.118, 0.041, 0.054, 0.087, 0),
            (0.161, 0.041, 0.048, 0.087, 0),
            (0.245, 0.051, 0.056, 0.088, -0.006),
            (0.332, 0.059, 0.064, 0.089, -0.007),
            (0.42, 0.061, 0.064, 0.089, 0.008),
        ]
    )
    for side, sign in SIDES:

        def leg(u, v, side=side, sign=sign):
            a = tau * u
            h = 0.36 + 0.38 * v
            rx, rz, cx, cz = shin(h)
            x = sign * (cx + rx * sin(a))
            tone = np.array([0.733, 0.449, 0.358]) * (
                1 - 0.61 * ease((h - 0.591) / 0.095) - 0.27 * ease((0.443 - h) / 0.03)
            )
            tone *= 1 - bell((h - 0.493) / 0.035) * np.array([0.012, 0.07, 0.08])
            legs.add((x, h, cz + rz * cos(a)), leg_weight(side, h, x), (u, v), tone)

        legs.grid(52, 55, leg, sign < 0)

        def shaft(u, v, side=side, sign=sign):
            a = tau * u
            h = 0.036 + 0.381 * v + 0.005 * cos(a) * v**5
            rx, rz, cx, cz = tube(h)
            ripple = bell((h - 0.132) / 0.066) * (
                0.0036 * sin(148 * h + sin(a * 3)) + 0.0028 * sin(230 * h + 3 * a)
            )
            seam = bell((sin(a) + 1) / 0.015)
            r = ripple + 0.0019 * bell((h - 0.41) / 0.003) + 0.0012 * seam
            x = sign * (cx + (rx + r) * sin(a))
            tint = (1 - 0.26 * seam - 0.16 * (1 - v) ** 3) * np.array(
                [0.012, 0.010, 0.014]
            )
            leather.add(
                (x, h, cz + (rz + r) * cos(a)), leg_weight(side, h, x), (u, v), tint
            )

        leather.grid(54, 80, shaft, sign < 0)
    legs.build("Stockings", material("Legs", (1, 1, 1), 0.81, vertex=True), arm)
    leather.build(
        "BootShaft", material("BootLeather", (1, 1, 1), 0.53, vertex=True), arm
    )


def dress(arm, points, faces, weights):
    sweater(arm, points)
    skirt(arm)
    boots(arm)
