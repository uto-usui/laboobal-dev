"""5席を背中合わせに置く。水抜き穴から裏側まで一枚でつながる座面。"""

from math import pi

import numpy as np
from detail import plate
from display import Front
from form import boundary, deviation, elbow, lip, normals, skin
from workshop import X, Z, m, unit


def shell(u, t):
    # ひざ裏、腰のくぼみ、背もたれの返しを、接線の連続した曲線で結ぶ。
    a = np.clip((np.abs(u) - 0.711) / 0.289, 0, 1)
    b = np.clip((np.abs(t - 0.45) - 0.38) / 0.07, 0, 1)
    u = u - np.sign(u) * a * 0.289 * (1 - np.sqrt(1 - 0.5 * b * b))
    t = t - np.sign(t - 0.45) * b * 0.07 * (1 - np.sqrt(1 - 0.5 * a * a))
    d = np.array([0, 0.045, 0.146, 0.291, 0.387, 0.45, 0.56, 0.691, 0.837, 0.90])
    levels = np.array(
        [0.429, 0.455, 0.445, 0.419, 0.429, 0.481, 0.588, 0.713, 0.844, 0.897]
    )
    depth = np.array(
        [0.614, 0.58, 0.482, 0.341, 0.244, 0.195, 0.169, 0.133, 0.083, 0.068]
    )
    idx = np.minimum(len(d) - 2, np.maximum(0, np.searchsorted(d, t, side="right") - 1))
    span = d[idx + 1] - d[idx]
    v = (t - d[idx]) / span

    def blend(values):
        slope = np.gradient(values, d)
        return (1 - v) ** 2 * (
            (1 + 2 * v) * values[idx] + v * span * slope[idx]
        ) + v**2 * ((3 - 2 * v) * values[idx + 1] - (1 - v) * span * slope[idx + 1])

    lumbar = 0.5 + 0.5 * np.tanh((t - 0.479) * 13)
    roll = np.exp(-(((t - 0.078) / 0.056) ** 2))
    lateral = u * u * (0.62 + 0.38 * u**6)
    x = u * (0.225 - 0.015 * lumbar - 0.013 * np.exp(-(((t - 0.394) / 0.123) ** 2)))
    y = blend(levels) + (0.038 - 0.033 * lumbar) * lateral + 0.011 * (1 - u * u) * roll
    z = blend(depth) + (0.037 * lumbar - 0.012 * (1 - lumbar)) * lateral
    # 名札の長方形のくぼみ。四辺だけを短い距離で立ち上げる。
    tag = (0.5 + 0.5 * np.tanh((0.041 - np.abs(x)) / 0.009)) * (
        0.5 + 0.5 * np.tanh((0.015 - np.abs(t - 0.715)) / 0.006)
    )
    z -= 0.0041 * tag
    return np.stack([x, y, z], axis=-1)


def seat():
    m.part = "Seat"
    material = "Moulding"
    h = 0.0196

    # 水抜き穴の縁を丸く保つため中央に等間隔の点を残し、背もたれの名札や
    # 腰の曲がりで、縦・横・対角線の中点が曲面から離れる区間だけを二つに割る。
    def axis(start, end, lo, hi, count):
        q = np.linspace(start, end, count + 1)
        return np.r_[q[q < lo - 0.002], np.linspace(lo, hi, 21), q[q > hi + 0.002]]

    u = axis(-1, 1, -0.14, 0.14, 40)
    s = axis(0, 0.9, 0.259, 0.321, 80)

    def mid(q):
        return (q[1:] + q[:-1]) / 2

    limit = 0.000085
    for _ in range(10):
        detailed = shell(*np.meshgrid(np.sort(np.r_[u, mid(u)]), np.sort(np.r_[s, mid(s)])))
        error = deviation(detailed)
        if error < limit:
            break
        p = detailed[::2, ::2]
        dx = np.linalg.norm(detailed[::2, 1::2] - (p[:, :-1] + p[:, 1:]) / 2, axis=2)
        dy = np.linalg.norm(detailed[1::2, ::2] - (p[:-1] + p[1:]) / 2, axis=2)
        diag = np.linalg.norm(detailed[1::2, 1::2] - (p[1:, :-1] + p[:-1, 1:]) / 2, axis=2)
        split_u = dx.max(0) >= limit
        split_s = dy.max(1) >= limit
        corner = (diag >= limit) & ~split_u[None, :] & ~split_s[:, None]
        across = dx[1:] + dx[:-1] > dy[:, 1:] + dy[:, :-1]
        u = np.sort(np.r_[u, mid(u)[split_u | (corner & across).any(axis=0)]])
        s = np.sort(np.r_[s, mid(s)[split_s | (corner & ~across).any(axis=1)]])
    assert error < limit
    print("Seat, chord", len(u), len(s), error, flush=True)
    u, v = np.meshgrid(u, s)
    p = shell(u, v)
    # 背もたれの印の裏はそのままへこませず、外板の厚みを残す。
    # 間隔の違う隣の列どうしを結ぶと、名札の際の反射が曲がる。左右同じ幅で接線を取る。
    du = shell(u + 0.0001, v) - shell(u - 0.0001, v)
    dv = shell(u, v + 0.0001) - shell(u, v - 0.0001)
    n = unit(np.cross(du, dv))
    longitudinal = shell(np.zeros_like(v), v + 0.00011) - shell(
        np.zeros_like(v), v - 0.00011
    )
    z = unit(np.cross(X, longitudinal))
    inside = p - h * z
    rows, cols = u.shape
    ix = np.where(abs(u[0]) < 0.142)[0]
    iy = np.where(abs(v[:, 0] - 0.29) < 0.032)[0]
    x0, x1 = ix[0], ix[-1]
    y0, y1 = iy[0], iy[-1]
    mask = np.ones((rows - 1, cols - 1), dtype=bool)
    mask[y0:y1, x0:x1] = False
    uv = np.stack([u * 0.225, v], axis=-1) * 1.54
    skin(material, p, n, uv, mask=mask)
    skin("ShellBack", inside, -normals(inside), uv, reverse=True, mask=mask)
    m.curve_extent(p, error * 1.09)
    m.curve_extent(inside, error * 1.09)
    ids = boundary(rows, cols)
    lip(material, p.reshape(-1, 3)[ids], z.reshape(-1, 3)[ids], h, 0.0042)
    # 成形時の返し。周囲を一周して裏まで回す縁に細い光が出る。
    inset = shell(u * 0.962, 0.008 + v * 0.981)
    outer = inset.reshape(-1, 3)[ids]
    above = normals(inset).reshape(-1, 3)[ids]
    path = outer + 0.0003 * above
    tangent = unit(np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0))
    up = unit(above - (above * tangent).sum(axis=1)[:, None] * tangent)
    m.sweep(
        "SeatBead",
        np.vstack((path, path[0])),
        np.vstack((tangent, tangent[0])),
        np.vstack((up, up[0])),
        m.round_section(0.0024, 20),
        0,
        path_error=error * 1.1,
        uv_scale=1.54,
    )
    # 掘り抜いた端を面取りし、穴から下面と架台が見えるようにする。
    outline = (
        np.arange(cols * rows)
        .reshape(rows, cols)[y0 : y1 + 1, x0 : x1 + 1]
        .ravel()[boundary(y1 - y0 + 1, x1 - x0 + 1)]
    )
    xy = np.column_stack((u.ravel()[outline] * 0.225, v.ravel()[outline] - 0.29))
    rim = unit(xy) * 0.0153
    s = np.linspace(0, 1, 10)[:, None, None]
    q = s * xy + (1 - s) * rim
    q = np.concatenate([q, q[:, :1]], axis=1)
    a = shell(q[:, :, 0] / 0.225, q[:, :, 1] + 0.29)
    norm = z.reshape(-1, 3)[outline]
    inner = unit(np.r_[norm, norm[:1]])
    arc = unit(np.array([0.0, 1.0, 0.0])) * (1 - s) + s * inner
    back = a - h * arc
    skin(material, a, -normals(a), q * 1.57, reverse=True)
    skin("ShellBack", back, uv=q * 1.57)
    lip("ShellBack", a[0, -2::-1], arc[0, -2::-1], h, 0.00263)
    dots = (unit(rim) * unit(np.roll(rim, 1, axis=0))).sum(axis=1)
    m.curve_extent(a, 0.0153 * (1 - np.sqrt((1 + dots.min()) / 2)))
    f = Front()
    badge = f.local(0, 0.736, 0.123, tilt=0.307)
    plate(badge, "NameSlot", 0, 0, 0, 0.076, 0.024, 0.006, 0.0038)
    badge.box("Ivory", 0, 0, 0.0034, 0.069, 0.018, 0.003)
    # 裏の折り返しと、骨組みに当たる2本の縦リブ。
    for k in (-1, 1):
        f.local(k * 0.103, 0.384, 0.333, tilt=-0.024).box(
            "ShellBack", 0, 0, 0, 0.017, 0.062, 0.316, 0.004
        )
        f.round("Steel", k * 0.103, 0.35, 0.301, 0.012, 0.014, n=32)
    f.local(0, 0.853, 0.057, tilt=0.252).box(
        "ShellBack", 0, 0, 0, 0.329, 0.027, 0.035, 0.004
    )
    f.local(0, 0.849, 0.035, tilt=0.252).box(
        "NameSlot", 0, 0, 0, 0.083, 0.019, 0.008, 0.0026
    )


def fixtures():
    from display import rings

    m.part = "Pedestal"
    heights = [
        0.024,
        0.025,
        0.027,
        0.03,
        0.06,
        0.096,
        0.148,
        0.214,
        0.256,
        0.312,
        0.348,
        0.354,
        0.355,
        0.357,
    ]
    spans = [
        0.251,
        0.256,
        0.259,
        0.259,
        0.234,
        0.206,
        0.175,
        0.146,
        0.144,
        0.163,
        0.181,
        0.174,
        0.168,
        0.162,
    ]
    sections = []
    for y, w in zip(heights, spans):
        xz = m.rect(0.047, w, 0.0042, 6)[0]
        sections.append(np.column_stack((xz[:, 0], np.full(len(xz), y), -xz[:, 1])))
    p = np.array(sections)
    rings("Stanchion", np.concatenate([p, p[:, :1]], axis=1), 0.000159)
    f = Front()
    f.box("BaseIron", 0, 0.022, 0, 0.086, 0.026, 0.292, 0.0037)
    f.box("RubberPad", 0, 0.011, 0, 0.091, 0.009, 0.294)
    for k in (-1, 1):
        f.box("BaseIron", 0, 0.331, k * 0.068, 0.162, 0.031, 0.053)
        f.round("Alloy", k * 0.031, 0.043, k * 0.122, 0.009, 0.014, n=36)
        f.round("Satin", k * 0.031, 0.036, k * 0.122, 0.013, 0.004, n=36)
    m.part = "Arm"
    elbow(
        "ArmPorcelain",
        [
            [0, 0.367, 0.127],
            [0, 0.619, 0.137],
            [0, 0.646, 0.393],
            [0, 0.582, 0.546],
            [0, 0.375, 0.586],
            [0, 0.373, 0.465],
        ],
        X,
        0.156,
        0.018,
        section=m.rect(0.028, 0.02, 0.0042, 6),
    )
    f.box("ShellBack", 0, 0.358, 0.174, 0.032, 0.031, 0.149)
    f.box("ShellBack", 0, 0.359, 0.456, 0.033, 0.029, 0.216)
    for k in (-1, 1):
        f.round("Polish", k * 0.019, 0.374, 0.522, 0.014, 0.009, X, n=36)
    m.part = "SideTable"
    g = f.local(0, 0.461, 0.39, tilt=-pi / 2)
    plate(g, "CafeOrange", 0, 0, 0, 0.171, 0.448, 0.022, 0.034, 0.0043)
    plate(g, "ApronSteel", 0, 0, -0.012, 0.165, 0.439, 0.012, 0.03, 0.0027)
    f.box("BaseIron", 0, 0.391, 0.337, 0.052, 0.113, 0.301)
    # 傘や手荷物を掛ける輪と、裏から留める座金。
    for x in [-0.054, 0.054]:
        f.round("Alloy", x, 0.431, 0.532, 0.017, 0.023, n=36)
        f.tube("Polish", (x, 0.433, 0.512), (x, 0.384, 0.618), 0.0067, 32)
    a = np.linspace(0, pi, 46)
    path = np.column_stack(
        [0.054 * np.cos(a), 0.384 - 0.053 * np.sin(a), 0.618 + a * 0]
    )
    m.sweep(
        "Polish",
        path,
        unit(np.gradient(path, axis=0)),
        Z,
        m.round_section(0.0068, 32),
        0.00125,
        path_error=0.000043,
    )
    m.part = "SeatDivider"
    for k in [-1, 1]:
        post = f.local(k * 1.681, 0, 0)
        post.box("BaseIron", 0, 0.822, 0, 0.141, 1.635, 0.148, 0.0045)
        for j in range(-3, 4):
            for s in [-1, 1]:
                post.box(
                    "Stanchion", 0.022 * j, 0.822, 0.076 * s, 0.017, 1.631, 0.019, 0.003
                )
                post.box(
                    "Stanchion", 0.074 * s, 0.822, 0.021 * j, 0.019, 1.631, 0.017, 0.003
                )
        post.box("OrangeBand", 0.082 * k, 0.835, 0, 0.014, 1.592, 0.032)
        for side in (-1, 1):
            post.box("OrangeBand", 0, 0.835, 0.087 * side, 0.026, 1.586, 0.006, 0.0024)
            post.round("BoltIron", 0, 0.135, 0.092 * side, 0.008, 0.009, Z, n=24)
        post.box("Satin", 0, 0.015, 0, 0.177, 0.018, 0.166)
        post.box("Steel", 0, 1.64, 0, 0.175, 0.028, 0.178)
        for side in [-1, 1]:
            gap = side * 0.391
            x = 1.695 * k
            for y in [0.533, 1.522]:
                post.round("Satin", 0.013 * k, y, 0.082 * side, 0.053, 0.018, Z, n=51)
                post.round("Brush", 0.013 * k, y, 0.096 * side, 0.023, 0.022, Z, n=38)
                post.round(
                    "BoltIron",
                    0.034 * k,
                    y - 0.029,
                    0.094 * side,
                    0.007,
                    0.013,
                    Z,
                    n=24,
                )
            elbow(
                "Alloy",
                [
                    [x, 0.54, side * 0.089],
                    [x, 0.811, gap],
                    [x, 1.522, gap],
                    [x, 1.522, side * 0.086],
                ],
                X,
                0.093,
                0.0157,
            )
    f.box("Stanchion", 0, 1.536, 0, 3.396, 0.142, 0.125, 0.0048)
    for k in (-1, 1):
        f.box("OrangeBand", 0, 1.535, k * 0.064, 3.213, 0.082, 0.008)
        f.box("Satin", 0, 1.608, k * 0.055, 3.29, 0.013, 0.017)
        f.box("Satin", 0, 1.466, k * 0.056, 3.286, 0.013, 0.017)
        f.box("Satin", 0, 1.534, k * 0.07, 0.015, 0.133, 0.013)
        for x in (-1.594, 1.594):
            f.box("Polish", x, 1.531, k * 0.049, 0.024, 0.172, 0.061)
            f.round("BoltIron", x, 1.563, k * 0.086, 0.009, 0.013, Z, n=28)
    m.part = "ChairRails"
    for x in (-1.206, 0, 1.206):
        f.box("Stanchion", x, 0.334, 0.326, 0.056, 0.071, 0.499)
    for k in (-1, 1):
        f.round("BaseIron", 0, 0.358, 0.333 + k * 0.098, 0.024, 2.919, X, n=52)
        f.box("BaseIron", 0, 0.381, 0.334 + k * 0.098, 2.923, 0.025, 0.033)
        for side in (-1, 1):
            f.round(
                "Ivory", side * 1.467, 0.358, 0.333 + k * 0.098, 0.024, 0.019, X, n=46
            )
            f.round(
                "Steel", side * 1.456, 0.358, 0.333 + k * 0.098, 0.026, 0.009, X, n=52
            )
    for i in range(5):
        f.box("Stanchion", (i - 2) * 0.625, 0.351, 0.327, 0.069, 0.031, 0.291)


def bench(f, inside=False):
    if not inside:
        f.place("SeatDivider", 0, 0, 0)
    for side in [1] if inside else [-1, 1]:
        g = f.local(0, 0, 0, yaw=0 if side > 0 else pi)
        g.place("ChairRails", 0, 0, 0)
        for j in (-1, 0, 1):
            g.place("Pedestal", j * 1.206, 0, 0.331)
        for j in range(5):
            g.place(
                "Seat", (j - 2) * 0.625, 0, 0, tint=(1, 0.986 + 0.013 * (j % 2), 0.994)
            )
        for x in [-1.506, -0.845, -0.219, 0.219, 0.845, 1.506]:
            g.place("Arm", x, 0, 0)
        for x in (-0.936, -0.312, 0.312, 0.936):
            g.place("SideTable", x, 0, 0)
