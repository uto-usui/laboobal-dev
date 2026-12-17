"""4 種類のシューの輪郭。断面を細かくした形からのずれを辺ごとに測る。"""

from math import cos, pi

import numpy as np
from display import rotate
from shell import flavours, form
from workshop import Y, m, unit


def puff(k):
    mat = flavours[k]
    m.part = "Bun" + mat
    n = 292
    while True:
        fine = form(
            k, *np.meshgrid(np.linspace(0, 1, 2 * n + 1), np.linspace(0, 1, n + 1))
        )
        p = fine[::2, ::2]
        err = max(
            np.linalg.norm(v - (a + b) * 0.5, axis=-1).max()
            for v, a, b in [
                (fine[1::2, ::2], p[:-1], p[1:]),
                (fine[::2, 1::2], p[:, :-1], p[:, 1:]),
                (fine[1::2, 1::2], p[1:, :-1], p[:-1, 1:]),
            ]
        )
        if err < 0.00020:
            break
        n += 24
    p[:, -1] = p[:, 0]
    rows, cols, _ = p.shape
    tang = np.roll(p[:, :-1], -1, 1) - np.roll(p[:, :-1], 1, 1)
    nrm = unit(
        np.cross(np.concatenate((tang, tang[:, :1]), axis=1), np.gradient(p, axis=0))
    )
    uv = np.stack(
        np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows)), axis=-1
    )
    m.add(mat, p, nrm, m.grid(rows, cols), uv)
    m.curve_extent(p, err + 0.000013)
    print(f"{mat}: {n} sections, {err * 1e3:.4f}mm", flush=True)
    for sign, idx in ((1, -1), (-1, 0)):
        ring = p[idx, :-1, :]
        center = ring.mean(axis=0)
        a = np.arange(n)
        triangles = np.column_stack((np.full_like(a, n), a, (a + 1) % n))[:, ::sign]
        positions = np.vstack((ring, center))
        mapping = (positions - center)[:, [0, 2]] * 1.85 + [0.5, 0.5 + sign * 0.495]
        m.add(mat, positions, sign * Y, triangles, mapping)


def prototypes():
    for k in range(len(flavours)):
        puff(k)


def stack(front, batches):
    # 角度とサイズを適用した後の表面を0.75 mm角で調べ、一段下に1 mm食い込む高さまで下ろす。
    height = np.full((1392, 960), 1.050)
    count = 0
    for batch in batches:
        next_level = height.copy()
        for flavour, x, z, basis, scale, tint in batch:
            part = "Bun" + flavour
            vertices = m.arrays[(part, flavour)][0][0]
            points = (vertices * scale) @ basis.T
            a, b = (
                np.rint((points[:, [0, 2]] + [x, z]) / 0.00075 + [696, 480])
                .astype(int)
                .T
            )
            y = (height[a, b] - points[:, 1]).max() - 0.001
            np.maximum.at(next_level, (a, b), points[:, 1] + y)
            assert -0.0011 <= (points[:, 1] + y - height[a, b]).min() <= -0.0009
            m.place(part, front(x, y, z), front.basis @ basis, scale, tint)
            count += 1
        height = next_level
    print("Trayed", count, "highest", height.max(), flush=True)


def basket(f):
    m.part = "Trays"
    rng = np.random.default_rng(824)
    for side in [-1, 1]:
        offset = -0.614 if side < 0 else 0.741
        p = f.local(offset, 0, -0.377)
        p.box("Steel", 0, 0.928, 0, 0.916, 0.215, 0.512, 0.0047)
        p.box("Satin", 0, 1.034, 0, 0.943, 0.023, 0.538, 0.004)
        p.box("Grease", 0, 1.047, 0, 0.936, 0.006, 0.522)
        for k in [-1, 1]:
            p.box("Aluminium", 0.461 * k, 1.06, 0, 0.013, 0.046, 0.538)
            p.box("Steel", 0, 1.052, 0.265 * k, 0.944, 0.029, 0.012)
            p.box("Strip", 0, 1.082, -0.225, 0.899, 0.017, 0.014)
        for r in (-1, 0, 1):
            box = p.local(0.302 * r, 1.049, -0.173)
            box.box("Carton", 0, 0.073, 0, 0.293, 0.145, 0.171)
            box.box("Grease", 0, 0.145, 0, 0.283, 0.006, 0.159)
            cover = box.local(0, 0.149, -0.08, tilt=-0.139)
            cover.box("Carton", 0, 0.076, 0, 0.294, 0.16, 0.004, 0.0017)
            cover.box("Ochre", 0, 0.158, 0, 0.295, 0.009, 0.005)
            for i in [-1, 1]:
                box.box("Cream", i * 0.135, 0.147, 0, 0.006, 0.066, 0.152)
                lid = box.local(0.147 * i, 0.144, 0, roll=-0.258 * i)
                lid.box("Carton", 0, 0.052, 0, 0.004, 0.105, 0.173, 0.0018)
                box.box("Occlusion", i * 0.137, 0.077, 0.089, 0.007, 0.144, 0.004)
        batches = [[] for _ in range(4)]
        for row in range(3):
            count = 8 if side < 0 else 7
            layers = (3 if row == 0 else 4) if side < 0 else (1 if row == 0 else 2)
            for layer in range(layers):
                for j in range(count - layer):
                    if layer == layers - 1 and layer >= 2 and (j + row) % 4 == 2:
                        continue
                    x = (j - (count - layer - 1) / 2) * 0.109 + rng.uniform(
                        -0.003, 0.003
                    )
                    z = 0.201 - 0.101 * row + 0.005 * cos(j * 4.1 + row * 1.5)
                    k = (
                        (0 if (j + row) % 3 else 3)
                        if side < 0
                        else (1 if j < 3 else (0 if j % 2 else 2))
                    )
                    ratio = rng.uniform(0.955, 1.057)
                    basis = rotate(
                        rng.uniform(-pi, pi),
                        rng.uniform(-0.163, 0.158),
                        rng.uniform(-0.175, 0.148),
                    )
                    scale = np.array([ratio, ratio * rng.uniform(0.963, 1.041), ratio])
                    tint = rng.uniform([0.884, 0.806, 0.736], [1.037, 1.012, 0.972])
                    batches[layer].append((flavours[k], x, z, basis, scale, tint))
        stack(p, batches)
    # 受け渡し口のガラスの前に印刷物を差し込む。
    m.part = "Menu"
    for i in range(6):
        p = f.local((i - 2.5) * 0.405 - 0.091, 0.975, 0.031, yaw=0.018 * cos(i))
        p.box("Steel", 0, -0.147, 0.004, 0.399, 0.021, 0.047, 0.0035)
        p.box("Pet", 0, 0, 0, 0.404, 0.307, 0.011)
        p.mark(
            "Cards",
            0,
            0,
            0.007,
            0.399,
            0.298,
            area=((i % 3) / 3, (i // 3) / 2, (i % 3 + 1) / 3, (i // 3 + 1) / 2),
        )
        p.box("Pet", 0, 0, 0.011, 0.404, 0.302, 0.004, 0.0016)
    f.sign("MenuTall", -1.55, 1.263, -0.057, 0.455, 0.866, "White", 0.057, 0.009, True)
    for k in range(7):
        p = f.local((k - 3) * 0.31 - 0.071, 1.397, 0.000)
        p.mark("Flavors", 0, 0, 0, 0.307, 0.107, 0.003, area=(k / 7, 0, (k + 1) / 7, 1))
        p.box("Pet", 0, 0, 0.002, 0.309, 0.116, 0.004, 0.0016)
    f.box("Satin", -0.075, 1.336, -0.002, 2.175, 0.011, 0.017)
    for k in (-1, 1):
        f.box("Gasket", -0.075 + 1.078 * k, 1.399, -0.002, 0.013, 0.131, 0.019)
        for h in [1.351, 1.449]:
            f.screw(-0.075 + 1.078 * k, h, 0.009)
