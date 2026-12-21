"""同じ座標から乗客の血色、肌の起伏、粗さを焼く。寸法は mm。"""

import numpy as np
from complexion import HEIGHT, ORIGIN, WIDTH
from mesh import material, relief, texture


def ramp(t):
    u = np.clip(t, 0, 1)
    return u * u * (3 - 2 * u)


def bell(t, spread):
    return np.exp(-((t / spread) ** 2))


def fold_path(y):
    return 17 + 14 * ramp((1546 - y) / 42)


def lip_edges(a):
    center = 1510 - 2.3 * (a / 23) ** 2 + 0.55 * np.sin(0.205 * a)
    taper = ramp((25 - a) / 15)
    return (
        center,
        center + (4.9 + 1.2 * bell(a - 5, 3.4)) * taper,
        center - 6.15 * taper,
    )


def creases(x, y, a, age, seed):
    # 目尻は放射状、目の下は下まぶたに沿う弧。額のしわは顔の端まで引かない。
    jitter = 0.12 * np.sin(x * 0.82 + y * 0.24) + 0.085 * np.cos(x * 0.36 - y * 0.8)
    folds = np.zeros_like(x + y)
    for i, level in enumerate((1611, 1619, 1626, 1632)):
        wave = 0.9 * np.sin(seed + 1.8 * i) + 0.65 * np.sin(x * 0.115 + seed)
        h = level + wave + 1.7 * np.sin(0.11 * a + i * 0.43) + jitter
        folds += (
            (0.45 + 0.21 * np.sin(0.66 * seed + i))
            * bell(y - h, 0.46)
            * bell(a - 13, 24)
        )
    for slope in (-0.69, -0.29, 0.1, 0.47):
        h = 1584 + (a - 45) * slope + jitter
        folds += bell(y - h, 0.36) * bell(a - 51, 6.1)
    h = 1570.7 + 0.017 * (a - 32) ** 2 + jitter
    folds += bell(y - h, 0.70) * bell(a - 32, 12)
    folds += 0.51 * bell(y - h + 2.2, 0.34) * bell(a - 31, 11)
    folds += 0.78 * bell(a - fold_path(y) - jitter, 0.72) * bell(y - 1524, 16)
    folds += 0.53 * bell(a - 26 + 0.25 * (y - 1501) - jitter, 0.55) * bell(y - 1501, 9)
    folds += 0.84 * bell(a - 4 - 0.15 * (y - 1600) - jitter, 0.48) * bell(y - 1602, 7)
    for level, strength in ((1469, 0.54), (1479, 0.82), (1491, 0.46)):
        h = level + 0.00065 * a * a + 0.9 * np.cos(a * 0.13 + level)
        folds += strength * bell(y - h, 0.91) * ramp((a - 60) / 16)
    return folds * age


def brows(p, x, y):
    # 一本の毛が一画素に満たない距離でも、眉の濃淡を縮小画像に残す。
    # 毛の根元から眉山までは立て、眉尻へ近付くと横へ寝かせる。
    rng = np.random.default_rng(p.seed + 237)
    row, col = y[:, 0], x[0]
    coverage = np.zeros((len(row), len(col)), np.float32)
    peak = 0.60 + 0.05 * np.sin(p.seed)
    for side in (-1, 1):
        height = 1584 + p.brow - 0.25 * p.drop
        for _ in range(425):
            t = rng.uniform(0.014, 0.903)
            root = 11 + 42 * t
            run = rng.uniform(3.1, 6.9) * (0.47 + 0.53 * ramp(t / 0.29))
            start = rng.normal(-0.63, 1.44) * np.sin(np.pi * t) ** 0.51 * p.thickness
            lift = (2.6 - 3.75 * t - 0.47 * start + rng.normal(0, 0.61)) * p.thickness
            left, right = np.searchsorted(
                col, sorted([side * root, side * (root + run)])
            )
            bottom, top = np.searchsorted(row, [height - 11, height + 13])
            a = side * col[left:right]
            u = (a - root) / run
            pos = (a - 11) / 42
            arch = p.arch * bell(pos - peak, 0.34) - 1.85 * pos**3
            path = height + arch + start + lift * u + 0.53 * np.sin(np.pi * u)
            path += side * 0.84 * np.sin(p.seed) * (1 - pos)
            width = rng.uniform(0.096, 0.172) * (1 - 0.61 * u)
            strand = bell(row[bottom:top, None] - path, width)
            coverage[bottom:top, left:right] += strand * rng.uniform(0.51, 1.21)
    return 1 - np.exp(-0.77 * coverage)


def complexion(p, size=3072):
    # 色と凹凸は変形前の UV に描く。鼻を短くしても小鼻や唇の色がずれない。
    axis = (np.arange(size, dtype=np.float32) + 0.5) / size
    x = (axis[None, :] - 0.5) * WIDTH * 1000
    y = (ORIGIN + axis[:, None] * HEIGHT) * 1000
    a = np.hypot(x, 0.84)
    age = float(p.maturity)
    female = p.sex == "f"
    rng = np.random.default_rng(p.seed)

    def spot(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    def field(spacing, stretch=1):
        # 可変解像度でも血色のむらの大きさは実寸で保つ。
        def knots(span):
            q = axis * (span * 1000 / spacing)
            start = q.astype(np.int32)
            return start, ramp(q - start).astype(np.float32)

        i, u = knots(WIDTH * stretch)
        j, v = knots(HEIGHT)
        n = rng.standard_normal((j[-1] + 2, i[-1] + 2), dtype=np.float32)
        cols = n[:, i] * (1 - u) + n[:, i + 1] * u
        return cols[j] * (1 - v[:, None]) + cols[j + 1] * v[:, None]

    def adjust(mask, rgb):
        for channel, delta in zip(channels, rgb, strict=True):
            channel += delta * mask

    color = np.empty((size, size, 3), np.float32)
    color[:] = p.tone
    channels = np.moveaxis(color, -1, 0)
    face = ramp((y - 1455) / 32) * ramp((1684 - y) / 38)
    field_fine = field(0.51)
    field_mid = field(1.85)
    perfusion = 0.64 * field(4.7) + 0.36 * field(10.6)
    grain = rng.standard_normal((size, size), dtype=np.float32)
    # 皮下の色むらは毛穴より大きい。頬骨、耳たぶ、鼻翼と小鼻の先に血色を寄せる。
    cheek = spot(40, 1554 - age * 7, 20, 16)
    nose = spot(6, 1548, 13, 10)
    flush = cheek * (1.04 if female else 0.77) + 0.88 * nose
    flush += 0.83 * spot(94, 1560, 6, 31) + 0.32 * spot(5, 1484, 17, 11)
    adjust(flush * (1 + 0.21 * perfusion), (0.040, -0.026, -0.015))
    neck = ramp((y - 1410) / 26) * ramp((1511 - y) / 55) * ramp((a - 34) / 44)
    adjust(neck * (perfusion + 0.73 * field_mid), (0.013, 0.008, 0.007))
    adjust(face * perfusion, (0.010, -0.009, -0.010))
    adjust(face * field_mid, (0.009, 0.012, 0.010))
    adjust(face * (0.011 * field_fine + 0.008 * grain), (1, 1, 1))
    adjust(spot(16, 1623, 39, 24), (0.005, 0.009, -0.005))
    # 眼窩と涙袋の下に薄い青みを置く。眉下では地肌も毛の密度に合わせて暗くする。
    orbit = spot(30, 1586, 23, 11)
    trough = 1571.8 + 0.019 * (a - 31) ** 2
    adjust(orbit, (-0.043, -0.078, -0.065))
    adjust(spot(26, trough, 16, 4.7) * (0.6 + 0.9 * age), (-0.033, -0.043, -0.024))
    adjust(spot(19, 1582, 6, 4), (-0.012, -0.039, -0.021))
    crease = spot(32, 1592 - 0.021 * (a - 32) ** 2, 14, 0.67)
    adjust(p.crease * crease, (-0.088, -0.10, -0.083))
    t = np.clip((a - 11) / 43, 0, 1)
    arch = 1584 + p.brow + p.arch * bell(t - 0.6, 0.35) - 1.85 * t**3
    brow = (
        bell(y - arch, 2.9 * p.thickness + 0.75)
        * ramp((a - 9) / 8)
        * ramp((54 - a) / 12)
    )
    color *= 1 - (0.30 - 0.065 * age) * brow[..., None]
    strands = brows(p, x, y)
    pigment = np.array([0.21, 0.17, 0.145], np.float32) * (1 + 0.52 * age)
    color += (pigment - color) * strands[..., None] * (0.81 if female else 0.92)
    # 鼻翼まわりの陰と鼻孔は別の線にする。鼻柱の中央は陰を浅く残す。
    nostril = spot(9.1, 1538.4 + 0.27 * (a - 9), 4.29, 1.56)
    ala = spot(17.7, 1543.4, 2.1, 6.3)
    groove = spot(fold_path(y), 1525, 2.7, 17)
    color *= (1 - 0.77 * nostril - 0.158 * ala - (0.032 + 0.064 * age) * groove)[
        ..., None
    ]
    adjust(spot(9, 1539, 12, 3.1), (-0.049, -0.077, -0.064))
    adjust(spot(12, 1567, 5.4, 18), (-0.039, -0.045, -0.038))
    adjust(spot(7, 1523, 19, 11), (-0.042, -0.054, -0.042))
    adjust(spot(0, 1525, 2.8, 5), (-0.036, -0.037, -0.031))
    center, upper, bottom = lip_edges(a)
    lips = (
        ramp((upper - y + 1.6) / 2.9)
        * ramp((y - bottom + 1.75) / 3.15)
        * ramp((24 - a) / 5)
    )
    wet = lips * spot(6, center - 3.1, 14, 2.3)
    striae = (
        np.maximum(0, np.sin(4.1 * x + 1.2 * np.sin(0.58 * y) + 2 * np.sin(0.53 * x)))
        ** 7
    )
    striae = striae * lips * (0.67 + 0.15 * field_fine)
    adjust(lips, (-0.052, -0.194, -0.127) if female else (-0.065, -0.128, -0.091))
    adjust(lips * ramp((y - center) / 3.3), (-0.052, -0.048, -0.034))
    adjust(wet, (0.036, 0.032, 0.042))
    shadow = 0.43 * spot(10, center, 17, 0.96) * ramp((24 - a) / 4) + 0.20 * spot(
        22.6, 1507.5, 3.2, 1.54
    )
    color *= (1 - shadow - 0.095 * spot(6, 1498.2, 13, 3.8) - 0.073 * striae)[..., None]
    # 鼻と頬の内側ほど毛穴を密にして、唇と目の縁では凹凸を弱める。
    oil = np.maximum(spot(1, 1558, 14, 28), 0.66 * spot(9, 1621, 45, 24))
    oil = np.maximum(oil, 0.73 * spot(23, 1562, 14, 11))
    density = (
        (0.44 + 0.56 * oil + 0.29 * cheek) * face * (1 - 0.81 * lips - 0.47 * orbit)
    )
    pits = ramp((-grain - 1.94 + 0.98 * density) / 0.84) * density
    adjust(pits, (-0.113, -0.117, -0.093))
    rough = 0.592 + 0.052 * age + 0.037 * cheek - 0.29 * oil - 0.23 * wet - 0.095 * lips
    rough += 0.12 * pits + 0.059 * striae + 0.049 * field_mid - 0.051 * perfusion
    surface = (0.0048 * grain + 0.019 * field_fine + 0.039 * field_mid) * density
    surface += 0.022 * strands
    surface -= 0.061 * pits + 0.112 * striae + 0.041 * groove
    if not female:
        beard = spot(27, 1484, 34, 18) + spot(11, 1523, 14, 4.8)
        beard *= (1 - lips) * ramp((y - 1463) / 14)
        roots = beard * (rng.random(rough.shape, dtype=np.float32) < 0.058)
        adjust(beard, (-0.079, -0.056, -0.037))
        adjust(roots, (-0.21, -0.16, -0.14))
        rough += 0.092 * roots
        surface += 0.048 * roots

    # 細かいしみとほくろは左右対称にしない。手の狭い UV には肌の地色だけを置く。
    marks = np.zeros_like(rough)
    for i in range(int(44 + 128 * age)):
        px = rng.choice([-1, 1]) * rng.uniform(21, 61)
        py = rng.normal(1619 if i % 9 == 0 else 1559, 15)
        radius = rng.uniform(0.16, 0.74 + age * 0.95)
        strength = rng.uniform(0.2, 0.88)
        if i == 0:
            py = rng.uniform(1513, 1563)
            radius, strength = rng.uniform(0.63, 1.16), 2.34
        rows = abs(y[:, 0] - py) < radius * 3
        cols = abs(x[0, :] - px) < radius * 3
        marks[np.ix_(rows, cols)] += (
            strength * bell(x[:, cols] - px, radius) * bell(y[rows] - py, radius * 0.84)
        )
    lines = creases(x, y, a, age, p.seed)
    adjust(marks, (-0.076, -0.083, -0.058))
    adjust(lines, (-0.115, -0.126, -0.108))
    surface += 0.025 * neck * field_mid
    surface -= 0.141 * lines + 0.022 * marks
    rough += 0.058 * lines
    # 耳から後ろは UV の横幅が狭い。正面と同じ粒を回すと首に横縞が
    # 出るので、うなじだけ横方向に密にして、後頭部の継ぎ目で地色へ戻す。
    nape = np.maximum(ramp((a - 90) / 12), ramp((a - 78) / 16) * ramp((1570 - y) / 35))
    edge = ramp((104.8 - a) / 0.91)
    mottling = field(2.1, 8) + 0.54 * field(4.7, 9)
    for channel, tone in zip(channels, p.tone, strict=True):
        channel += nape * (tone + 0.008 * mottling * edge - channel)
    surface += nape * (0.0013 * mottling * edge - surface)
    rough += nape * (0.61 + 0.027 * mottling * edge - rough)
    hand = (x < -78) & (y > 1660)
    color[hand] = p.tone
    rough[hand] = 0.61
    surface[hand] = 0
    return layers(color, surface * 0.001, np.clip(rough, 0.255, 0.81))


def layers(rgb, surface, rough):
    mat = material("Skin", (1, 1, 1), 0.6, relief("Pores", surface, WIDTH, HEIGHT))
    tree = mat.node_tree
    # 反射の広がりは毛穴の法線よりもゆっくり変わる。4画素四方を平均して
    # 初回に届く粗さの画像を縮め、細部は近付いた人の法線で補う。
    rough = rough.reshape(len(rough) // 4, 4, -1, 4).mean(axis=(1, 3))
    for name, slot, data in [
        ("Complexion", "Base Color", rgb),
        ("SkinRoughness", "Roughness", np.repeat(rough[..., None], 3, axis=2)),
    ]:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = texture(name, np.clip(data, 0, 1))
        tree.links.new(
            node.outputs["Color"], tree.nodes["Principled BSDF"].inputs[slot]
        )
    return mat
