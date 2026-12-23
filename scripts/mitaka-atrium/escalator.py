"""4 階行き 2 基。踏段とゴムベルトだけが動く。"""

from math import cos, pi, sin

import numpy as np
import profiles as m
from assembly import bolt, entrance, floor, machine, sheet
from mathutils import Vector, geometry
from profiles import X, Y, Z, add, grid, member, panel, pipe, place, rect, sweep, unit

# belt.ts と同じ円弧を下端からたどる。
rise, flat = entrance["rise"], entrance["flat"]
grade = pi / 6
curve = 1.25
reach = curve * sin(grade)
drop = curve * (1 - cos(grade))
straight = (rise - 2 * drop) / sin(grade)
span = 2 * (flat + reach) + straight * cos(grade)
length = 2 * (flat + curve * grade) + straight
radius = 0.341
extension = 0.089


def track(s):
    d = min(s, length - s)
    a = np.clip((d - flat) / curve, 0, grade)
    linear = max(0, d - flat - curve * grade)
    x = min(flat, d) + curve * sin(a) + linear * cos(grade)
    y = curve * (1 - cos(a)) + linear * sin(grade)
    if d < s:
        x, y = span - x, rise - y
    return np.array([x, y, 0]), np.array([cos(a), sin(a), 0])


def section(start, end):
    sample = [start, end]
    for t in np.linspace(flat, flat + curve * grade, 26):
        for u in (t, length - t):
            if start + 0.001 < u < end - 0.001:
                sample.append(u)
    return (np.stack(v) for v in zip(*(track(s) for s in sorted(sample))))


def loop():
    p, t = section(-extension, length + extension)
    # 両端の半円と上下の直線の接線が揃うよう、折り返す点は水平区間の外側に置く。
    normals = np.cross(Z, t)
    angle = np.linspace(0, pi, 65)[1:-1, None]
    arc = np.sin(angle) * X + np.cos(angle) * Y
    shape = np.vstack(
        [
            p + radius * normals,
            p[-1] + radius * arc,
            (p - radius * normals)[::-1],
            p[0] - radius * arc,
        ]
    )
    tangent = np.cos(angle) * X - np.sin(angle) * Y
    tangents = np.vstack([t, tangent, -t[::-1], -tangent])
    return np.vstack([shape, shape[0]]), np.vstack([tangents, tangents[0]])


def glass(p, t, base):
    # 大きい一枚板の表と裏に、研磨した緑がかった小口を回す。
    n = np.cross(Z, t)
    edge = p + base - n * 0.052
    m.curve_extent(edge, radius * (1 - cos(pi / 128)) + 0.003 * (1 - cos(pi / 16)))
    faces = np.array(geometry.tessellate_polygon([[Vector(v) for v in edge[:-1]]]))
    for side in (-1, 1):
        pts = edge[:-1] + side * 0.010 * Z
        add("Glass", pts, Z * side, faces[:, ::-side], pts[:, :2])
    a = np.linspace(0, pi / 2, 5)[:, None, None]
    for side in (-1, 1):
        pts = (
            edge[None, :, :]
            + 0.003 * np.sin(a) * n
            + side * Z * (0.007 + 0.003 * np.cos(a))
        )
        fnorm = n * np.sin(a) + side * Z * np.cos(a)
        uv = np.stack(np.meshgrid(m.lengths(edge), a.ravel() * 0.003), axis=-1)
        add("Trim", pts, fnorm, grid(*pts.shape[:2])[:, ::side], uv * 1.12)
    wall = edge + 0.003 * n
    pts = np.stack([wall - 0.007 * Z, wall + 0.007 * Z])
    add(
        "Trim",
        pts,
        np.stack([n, n]),
        grid(2, len(n))[:, ::-1],
        np.stack(np.meshgrid(m.lengths(edge), [0, 0.014]), axis=-1) * 1.12,
    )


def ribbon(mat, path, t, offset, height, width, shoulder=0.0027):
    sweep(
        mat,
        path + offset,
        t,
        np.cross(Z, t),
        rect(height, width, shoulder),
        0.00135,
        path_error=1.6 * (1 - cos(grade / 50)),
    )


def grip():
    # ゴムの頂部は横に平らにせず中央を 4 mm 高くする。左右の肩は R5。
    p, n, error = rect(0.051, 0.099, 0.005, 5)
    s = np.linspace(-1, 1, 19)[1:-1]
    crown = np.column_stack((0.0255 + 0.004 * (1 - s * s) ** 2, s * 0.0445))
    normals = unit(np.column_stack((np.ones_like(s), 0.016 / 0.0445 * s * (1 - s * s))))
    return np.vstack([p, crown]), np.vstack([n, normals]), max(error, 0.0001)


def carriage(base, side, up):
    p, t = loop()
    rim = base + 0.618 * Y + side * 0.714 * Z
    n = np.cross(Z, t)
    glass(p, t, rim)
    m.curve_extent(p + rim, 0.38 * (1 - cos(pi / 128)) + 0.0001)
    sweep("BeltUp" if up else "BeltDown", p + rim, t, n, grip(), 0)
    for s in (-1, 1):
        sweep(
            "Casing",
            p + rim - 0.027 * n + s * 0.032 * Z,
            t,
            n,
            rect(0.022, 0.016, 0.004),
            0,
        )
        sweep(
            "Steel",
            p + rim - 0.042 * n + s * 0.019 * Z,
            t,
            n,
            rect(0.022, 0.017, 0.003),
            0,
        )
    sweep("Aluminium", p + rim - 0.041 * n, t, n, rect(0.025, 0.052, 0.003), 0)
    for start, end in zip(
        np.linspace(-0.148, length + 0.148, 10)[:-1],
        np.linspace(-0.148, length + 0.148, 10)[1:],
    ):
        points, v = section(start + 0.003, end - 0.003)
        ribbon("Satin", points, v, base + 0.088 * Y + side * 0.557 * Z, 0.403, 0.094)
        ribbon(
            "Steel", points, v, base + 0.211 * Y + side * 0.687 * Z, 0.113, 0.312, 0.004
        )
        ribbon(
            "Angle", points, v, base + 0.009 * Y + side * 0.803 * Z, 0.356, 0.081, 0.004
        )
        ribbon(
            "Aluminium", points, v, base + 0.301 * Y + side * 0.714 * Z, 0.142, 0.087
        )
        ribbon("Casing", points, v, base + 0.369 * Y + side * 0.714 * Z, 0.025, 0.055)
        ribbon("Angle", points, v, base + 0.091 * Y + side * 0.512 * Z, 0.039, 0.021)
        # 押さえ金具をガラスと同じ法線の方向へ伸ばす。
        pos, along = track(start + 0.22)
        rail = base + pos + 0.375 * Y + side * 0.714 * Z
        for face in (-1, 1):
            p0 = rail + face * 0.025 * Z
            member(
                "Steel",
                p0 - 0.064 * along,
                p0 + 0.064 * along,
                0.106,
                0.028,
                radius=0.004,
            )
            for offset in (-0.034, 0.034):
                bolt(p0 + along * offset + face * 0.014 * Z, face * Z, "Screw")
        # パネル間に目地と狭い固定枠を共用する。
        if start > 0:
            normal = np.cross(Z, along)
            joint = base + track(start)[0] + 0.618 * Y + side * 0.714 * Z
            for f in (-1, 1):
                j = joint + f * 0.011 * Z
                member(
                    "Trim",
                    j - normal * 0.271,
                    j + normal * 0.288,
                    0.006,
                    0.005,
                    along,
                    0.0017,
                )
    path, t = section(-0.16, length + 0.16)
    ribbon("Casing", path, t, base + 0.013 * Y + side * 0.682 * Z, 0.36, 0.276)
    ribbon("Casing", path, t, base + 0.157 * Y + side * 0.685 * Z, 0.153, 0.279)
    ribbon("Satin", path, t, base + 0.053 * Y + side * 0.529 * Z, 0.281, 0.037)
    for s in (0, 1):
        pos = base + s * (span * X + rise * Y) + side * 0.714 * Z
        direction = X * (1 if s else -1)
        panel("Angle", pos + 0.151 * Y, (0.405, 0.298, 0.173), 0.005)
        panel("Steel", pos + 0.296 * Y, (0.391, 0.028, 0.185), 0.004)
        panel(
            "Casing", pos + 0.192 * Y + direction * 0.194, (0.051, 0.146, 0.171), 0.004
        )
        at = pos + direction * 0.222 + 0.173 * Y
        panel("Angle", at, (0.011, 0.112, 0.126), 0.004)
        rect_uv = (0, 0, 0.5, 1) if up != bool(s) else (0.5, 0, 1, 1)
        sheet(
            "Direction",
            at + direction * 0.008,
            Z * 0.099 * (1 - 2 * s),
            -Y * 0.099,
            area=rect_uv,
        )
        for sign in (-1, 1):
            bolt(
                at + 0.041 * sign * Z + 0.007 * direction + 0.044 * Y,
                direction,
                "Screw",
            )
        # 樹脂製のブラシが手すりを呑み込む所。
        for k in range(14):
            pipe(
                "Casing",
                pos + direction * 0.208 + Z * (k - 6.5) * 0.007 + Y * 0.241,
                pos + direction * 0.222 + Z * (k - 6.5) * 0.007 + Y * 0.269,
                0.0021,
            )
    sheet("Safety", rim + X * 0.208, 0.335 * X, -Y * 0.1675, thick=0.024)


def landing(base, upper):
    point = base + (span * X + rise * Y if upper else 0)
    sign = 1 if upper else -1
    for i in range(3):
        pos = point + sign * X * (0.193 + 0.33 * i)
        panel("Plate", pos + Y * 0.006, (0.327, 0.023, 1.114), 0.0028)
        for side in (-1, 1):
            panel("Angle", pos + Y * 0.006 + 0.636 * side * Z, (0.327, 0.023, 0.151))
            panel("Steel", pos + Y * 0.015 + 0.557 * side * Z, (0.329, 0.019, 0.014))
            for end in (-1, 1):
                bolt(pos + Y * 0.017 + 0.622 * side * Z + 0.138 * end * X, Y, "Screw")
    for side in (-1, 1):
        pos = point + sign * X * 0.512 + side * 0.517 * Z
        panel("Aluminium", pos + 0.019 * Y, (1.03, 0.016, 0.021))
    for i in range(5):
        center = point + sign * 0.027 * X + (i - 2) * 0.198 * Z
        panel("Amber", center + 0.022 * Y, (0.085, 0.022, 0.196))
        for offset in (-0.057, 0.057):
            bolt(center + 0.033 * Y + sign * 0.025 * X + offset * Z, Y, "Screw")
    for j in range(99):
        tooth = point + Z * (j - 49) * 0.01 - sign * X * 0.021
        place("Comb", tooth + 0.019 * Y)


def machine_room(base):
    for end in (False, True):
        landing(base, end)
    for i in range(10):
        edge = 1.635 + i * 0.965
        # 下端側を床の下へ入れた台形の外装。パネルの内側には黒い下地が通る。
        for side in (-1, 1):
            z = side * 0.829
            pts = []
            for d in (edge, edge + 0.961):
                pos, _ = track(d)
                pts.append(base + pos - Y * 0.145 + Z * z)
            casing(pts, side)
    path, t = section(-0.15, length + 0.13)
    ribbon("Casing", path, t, base - Y * 0.418, 0.332, 1.619, 0.004)
    ribbon("Angle", path, t, base - Y * 0.613, 0.044, 1.59, 0.004)


def casing(points, side):
    a, b = points
    width = 0.022
    for p in (a, b):
        p[1] = max(p[1], floor + 0.036)
    corners = np.array(
        [
            a,
            a - X * 0.001 + Y * (floor - a[1] - 0.003),
            b + X * 0.001 + Y * (floor - b[1] - 0.003),
            b,
        ]
    )
    # ほぼ同じ高さの隣り合うパネルの間にも、曲げた耳を残す。
    for k in (-1, 1):
        pts = corners + k * Z * width * 0.5
        add(
            "Satin" if side * k == 1 else "Angle",
            pts,
            k * Z,
            np.array([[0, 1, 2], [0, 2, 3]])[:, ::k],
            pts[:, :2],
        )
    for p, q in zip(corners, np.roll(corners, -1, axis=0)):
        cap = (
            np.array([p, q, p, q]) + np.array([-1, -1, 1, 1])[:, None] * Z * width * 0.5
        )
        normal = unit(np.cross(q - p, Z))
        uv = np.array(
            [
                [0, 0],
                [np.linalg.norm(q - p), 0],
                [0, width],
                [np.linalg.norm(q - p), width],
            ]
        )
        add("Satin", cap, normal, grid(2, 2), uv)
        member("Aluminium", p, q, 0.026, 0.013, up=Z, radius=0.0032)


def tread():
    # 踏段の座標原点は踏面中心。黄色い縁と排水溝も段と一緒に走る。
    m.part = "Treads"
    panel("Tread", (0, -0.118, 0), (0.395, 0.218, 0.997), 0.004)
    for s in (-1, 1):
        panel("Amber", (0, -0.004, s * 0.484), (0.397, 0.009, 0.026), 0.0022)
    panel("Amber", (-0.188, -0.003, 0), (0.022, 0.01, 0.937), 0.002)
    panel("Angle", (0.191, -0.005, 0), (0.011, 0.009, 0.94), 0.002)
    for j in range(94):
        z = (j - 46.5) * 0.01
        member(
            "Tread", (-0.177, -0.004, z), (0.185, -0.004, z), 0.011, 0.006, Y, 0.0019
        )
        member(
            "Tread", (-0.199, -0.216, z), (-0.199, -0.009, z), 0.005, 0.006, Z, 0.0018
        )
    member(
        "Amber",
        (-0.041, 0, 0),
        (0.026, 0, 0),
        0.018,
        0.0055,
        radius=0.0017,
        group="Comb",
    )


def landing_rails():
    # 左右の柵は踏み板を囲う。格子には上端と下端の溶接カラーがある。
    for side in (-1, 1):
        pos = machine + Z * side * 1.685
        for j in range(9):
            foot = pos - X * (0.117 + 0.132 * j)
            r = 0.018 if j in (0, 8) else 0.010
            pipe("Steel", foot, foot + 0.871 * Y, r)
            if j in (0, 8):
                pipe("Satin", foot, foot + 0.016 * Y, 0.052)
                pipe("Aluminium", foot, foot + 0.063 * Y, 0.028)
                for i in (-1, 1):
                    bolt(foot + 0.016 * Y + 0.037 * i * X, Y, "Screw")
            for h in (0.124, 0.846):
                pipe("Steel", foot + h * Y, foot + (h + 0.018) * Y, r + 0.005)
        for h, r in ((0.136, 0.018), (0.866, 0.024)):
            pipe("Steel", pos - 1.19 * X + h * Y, pos - 0.097 * X + h * Y, r, 32, 0.003)
        label = pos - 0.999 * X + 0.695 * Y
        panel("Angle", label, (0.263, 0.186, 0.055), 0.004)
        sheet("Notice", label, 0.24 * X, -0.147 * Y, thick=0.062)
        for k in (-1, 1):
            for face in (-1, 1):
                bolt(
                    label + face * 0.029 * Z + k * 0.114 * X + 0.081 * Y,
                    face * Z,
                    "Screw",
                )


def build():
    tread()
    for side in (-1, 1):
        m.part = "Up" if side < 0 else "Down"
        base = machine + Z * side * entrance["distance"] / 2
        machine_room(base)
        for sign in [-1, 1]:
            carriage(base, sign, side < 0)
    m.part = "Approach"
    landing_rails()
