"""上階の床端、手すり、乗降口と階段開口の納まり。"""

from math import cos, pi, sin

import bpy
import numpy as np
import profiles as m
from assembly import bolt, entrance, floor, gallery, machine, sheet
from escalator import span
from profiles import X, Y, Z, add, grid, member, panel, pipe


def balcony():
    m.part = "Gallery"
    height = floor + entrance["rise"]
    for a, b in ((-10, -6), (-1.86, 10.995)):
        width, mid = b - a, (a + b) / 2
        panel(
            "Veneer",
            ((gallery + 11.1) / 2, height - 0.154, mid),
            (11.1 - gallery, 0.308, width),
        )
        panel(
            "Aluminium", (gallery + 0.055, height - 0.264, mid), (0.112, 0.472, width)
        )
        panel("Angle", (gallery + 0.119, height - 0.021, mid), (0.299, 0.037, width))
        panel("Veneer", (9.03, height - 0.006, mid), (4.092, 0.024, width))
        panel("Downlight", (gallery + 0.36, height - 0.447, mid), (0.048, 0.049, width))
        spans = int(np.ceil(width / 1.34))
        for i in range(spans + 1):
            z = a + 0.044 + i * (width - 0.088) / spans
            foot = np.array([gallery + 0.091, height, z])
            panel("Satin", foot + 0.027 * Y, (0.144, 0.054, 0.118), 0.003)
            pipe("Steel", foot, foot + 0.061 * Y, 0.046)
            panel("Satin", foot + 0.498 * Y, (0.034, 0.991, 0.031))
            for h in (0.154, 0.81):
                for s in (-1, 1):
                    p = foot + h * Y + Z * s * 0.047
                    panel("Steel", p, (0.052, 0.047, 0.074))
                    bolt(p - 0.027 * X, -X, "Screw")
            if i:
                w = (width - 0.088) / spans
                pane = foot - Z * w * 0.5 + Y * 0.5
                panel("Glass", pane, (0.019, 0.858, w - 0.074), 0.003)
                for h in (-0.432, 0.432):
                    panel("Trim", pane + h * Y, (0.021, 0.008, w - 0.074), 0.002)
        for h, r in ((0.978, 0.021), (0.054, 0.019)):
            pipe(
                "Steel",
                (gallery + 0.091, height + h, a),
                (gallery + 0.091, height + h, b),
                r,
                36,
                0.0025,
            )
        # 床端の裏からも枠と光源が見える。
        panel("Edge", (15.62, 12.49, mid), (0.123, 4.12, width))
        for h in (11.55, 13.49):
            panel("Downlight", (15.459, h, mid), (0.102, 0.045, width))
        for z in np.arange(a + 0.32, b, 1.35):
            panel("Bronze", (15.53, 12.68, z), (0.077, 3.62, 0.054))
        for h in (11.4, 13.71):
            panel("Bronze", (15.52, h, mid), (0.119, 0.074, width))

    # 木口の奥で光源を隠す横桟。通路側へはみ出さないように床の下に納める。
    for z in (-6.081, 5.716):
        side = 1 if z < 0 else -1
        base = np.array([9.088, 9.06, z])
        for j in range(5):
            p = base + Y * (j * 0.16)
            panel("Veneer", p, (4.073, 0.047, 0.107))
            panel("Downlight", p + 0.062 * Y - side * Z * 0.052, (3.972, 0.029, 0.024))
        for u in [-1.96, -0.63, 0.63, 1.96]:
            panel("Edge", base + 0.71 * Y + X * u, (0.039, 1.449, 0.064))
        panel("Panel", base - 0.05 * Y, (4.071, 0.073, 0.144))
        panel("Opal", base - 0.092 * Y, (4.007, 0.022, 0.039))
    for z in (3.879, -7.99):
        base = np.array([11.017, 9.128, z])
        for j in range(6):
            p = base + Y * (j * 0.169)
            panel("Edge", p, (0.089, 0.049, 3.799))
            panel("Downlight", p + 0.054 * Y + X * 0.051, (0.044, 0.026, 3.68))
        for dz in (-1.855, -0.66, 0.66, 1.855):
            panel("Edge", base + 0.694 * Y + Z * dz, (0.064, 1.411, 0.049))
    # 延長方向の手すりと、横から見えるガラスの小口。
    for side in (-1, 1):
        z = entrance["z"] + 1.966 * side
        end = entrance["x"] + span
        step = (end - 6.976) / 8
        for i in range(9):
            u = 6.976 + step * i
            p = np.array([u, height, z])
            panel("Satin", p + 0.031 * Y, (0.106, 0.062, 0.118))
            panel("Steel", p + 0.452 * Y, (0.046, 0.901, 0.044))
            if i:
                panel(
                    "Glass",
                    p - step * 0.5 * X + 0.467 * Y,
                    (step - 0.051, 0.814, 0.018),
                )
                panel(
                    "Trim", p - step * 0.5 * X + 0.873 * Y, (step - 0.051, 0.015, 0.018)
                )
            for h in (0.154, 0.787):
                panel("Aluminium", p + h * Y, (0.126, 0.057, 0.047))
                bolt(p + h * Y - 0.024 * Z * side, -Z * side, "Screw")
        pipe("Steel", [6.95, height + 0.901, z], [end, height + 0.901, z], 0.036, 36)
        panel(
            "Edge", [(6.89 + end) * 0.5, height - 0.164, z], [end - 6.89, 0.331, 0.178]
        )
        panel(
            "Downlight",
            [(6.89 + end) * 0.5, height - 0.336, z],
            [end - 6.89, 0.025, 0.132],
        )

    for a, b in ((-10, -2.455), (-1.49, 5.89)):
        width = b - a
        # 独立柱との間のすき間から、踊り場の木口が見えないように返す。
        panel("Angle", [7.12, 9.807, (a + b) / 2], [0.259, 1.332, width], 0.003)
        n = round(width / 1.225)
        for i in range(n):
            z = a + width * (i + 0.5) / n
            panel(
                "Panel",
                (7.029, 9.793, z),
                (0.231, 1.243, width / n - 0.004),
                0.004,
                tint=0.965 + 0.03 * sin(13 * i),
            )
        for h in (9.14, 10.452):
            panel("Bronze", (6.998, h, (a + b) / 2), (0.246, 0.066, width), 0.004)
        panel("Opal", (7.11, 9.107, (a + b) / 2), (0.049, 0.033, width))
    letters()


def letters():
    # 書体に付属の通常の活字を一字ずつ押し出す。側面はヘアライン、正面だけを赤く塗る。
    curve = bpy.data.curves.new("Type", type="FONT")
    curve.body = "atré vie"
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.extrude = 0.046
    curve.bevel_depth = 0.004
    curve.bevel_resolution = 4
    curve.resolution_u = 24
    obj = bpy.data.objects.new("Type", curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    geo = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    geo.calc_loop_triangles()
    scale = 2.22 / obj.dimensions.x
    pts = np.array([(-v.co.z, v.co.y, v.co.x) for v in geo.vertices]) * scale
    pts += [6.883, 9.718, -4.62]
    # 字画の側面では XY や YZ への一律投影でつぶれるため、三角形ごとに基底を選ぶ。
    for face in geo.loop_triangles:
        tri = pts[list(face.vertices)]
        u, v = tri[1:] - tri[0]
        n = m.unit(np.cross(u, v))
        if np.linalg.norm(n) < 0.99:
            continue
        uv = tri @ np.stack([m.unit(u), np.cross(n, m.unit(u))], axis=1)
        m.add("Crimson" if n[0] < -0.76 else "Aluminium", tri, n, [(0, 1, 2)], uv)
    bpy.data.objects.remove(obj, do_unlink=True)


def directory():
    m.part = "Directory"
    p = machine + 0.558 * X + Z * 1.958
    panel("Bronze", p + Y * 1.603, (0.563, 3.205, 0.906), 0.0048)
    panel("Angle", p + Y * 0.084, (0.604, 0.168, 0.943))
    for s in (-1, 1):
        panel("Angle", p - 0.267 * X + 1.616 * Y + s * 0.462 * Z, (0.083, 3.232, 0.041))
        for y in [0.124, 1.664, 3.09]:
            bolt(p - 0.309 * X + y * Y + s * 0.462 * Z, -X, "Screw")
    for h, material, height in ((2.365, "Schedule", 1.211), (0.973, "Directory", 1.04)):
        at = p + Y * h - X * 0.311
        panel("Casing", at, (0.076, height + 0.16, 0.807), 0.004)
        panel("Bronze", at - 0.041 * X, (0.018, height + 0.047, 0.742), 0.003)
        sheet(material, at - 0.055 * X, Z * 0.692, -Y * height)
        panel("Glass", at - 0.062 * X, (0.008, height + 0.025, 0.72))
    # 手前のスタンドは柱の幅の内側に納める。
    foot = p - 0.601 * X
    for s in (-1, 1):
        leg = foot + s * 0.297 * Z
        top = leg + 0.092 * X + 1.154 * Y
        member("Angle", leg - 0.106 * X, top, 0.033, 0.031)
        member("Angle", leg + 0.253 * X, top, 0.029, 0.028)
        member(
            "Satin", leg - 0.04 * X + 0.36 * Y, leg + 0.204 * X + 0.36 * Y, 0.022, 0.013
        )
        pipe("Steel", top - 0.016 * Z, top + 0.016 * Z, 0.023)
        for x in (-0.106, 0.253):
            panel("Casing", leg + x * X + 0.018 * Y, (0.052, 0.036, 0.047))
    a = foot - 0.104 * X + 0.215 * Y
    b = foot + 0.047 * X + 1.129 * Y
    member("Angle", a, b, 0.673, 0.048, up=Z, radius=0.004)
    sheet(
        "Market",
        (a + b) * 0.5 - 0.029 * X + 0.005 * Y,
        Z * 0.604,
        m.unit(a - b) * 0.859,
    )
    for pos in (a, b):
        panel("Satin", pos, (0.064, 0.039, 0.687))
        for s in (-1, 1):
            bolt(pos - 0.032 * X + s * 0.309 * Z, -X, "Screw")
    # 乗り口のコーンに巻いた反射材は独立した帯。
    pos = p - 0.911 * X + 0.576 * Z
    panel("Casing", pos + 0.025 * Y, (0.347, 0.05, 0.347), 0.005)
    panel("Stop", pos + 0.052 * Y, (0.322, 0.026, 0.322), 0.005)
    for u, v, mat in (
        (0, 0.23, "Stop"),
        (0.23, 0.366, "Ivory"),
        (0.366, 0.487, "Stop"),
        (0.487, 0.622, "Ivory"),
        (0.622, 1, "Stop"),
    ):
        a = np.linspace(0, 2 * pi, 65)
        z = np.stack([np.sin(a), a * 0, np.cos(a)], axis=1)
        h = np.array([u, v])[:, None, None]
        pts = pos + (h * 0.56 + 0.052) * Y + z * (0.139 - 0.107 * h)
        normals = m.unit(z + Y * 0.191)
        uv = np.stack(np.meshgrid(a * 0.139, [u * 0.58, v * 0.58]), axis=-1)
        add(mat, pts, np.stack([normals, normals]), grid(2, 65), uv)
        m.curve_extent(pts, 0.139 * (1 - cos(pi / 64)))
        if u == 0:
            m.disc(mat, pts[0], -Y)
        if v == 1:
            m.disc(mat, pts[1], Y)
    pipe("Stop", pos + 0.603 * Y, pos + 0.616 * Y, 0.032, 36, 0.003)


def stair_edge():
    m.part = "Balustrade"
    # 番線表示の両端を柱から離し、背面から幕板へ腕を延ばす。
    center = np.array([6.851, 8.92, 0.284])
    panel("Angle", center, (0.138, 0.575, 3.276), 0.004)
    panel("Bronze", center - 0.071 * X, (0.009, 0.51, 3.215))
    sheet("Platform", center - 0.078 * X, Z * 3.18, -Y * 0.482, thick=0.009)
    for side in (-1, 1):
        p = center + Z * side * 1.531
        panel("Satin", p + Y * 0.295, (0.124, 0.03, 0.083))
        pipe("Joint", p + Y * 0.274, p + Y * 1.502, 0.014)
        pipe("Steel", p + Y * 0.305, p + Y * 0.379, 0.024)
        pipe("Steel", p + Y * 1.413, p + Y * 1.506, 0.026)
        panel("Satin", p + Y * 1.487 + X * 0.042, (0.213, 0.031, 0.083))
        for h in (-0.259, 0.259):
            bolt(p + side * Z * 0.066 - 0.071 * X + h * Y, -X, "Screw")
    # 隣の階段開口。下り口の支柱を床の見切りに貫通させる。
    for side in (-1, 1):
        p = np.array([7.0, floor, 2.0 * side])
        # 階段の外に向けた既存の掲示を支える枠。額の表面を紙の数 mm 手前で止める。
        for i in (1, 3, 5):
            back = p + i * X + side * 0.055 * Z + 0.54 * Y
            panel("Satin", back, (1.96, 0.96, 0.04))
            for y in (-0.445, 0.445):
                panel("Steel", back + Y * y + side * 0.018 * Z, (1.915, 0.028, 0.02))
            for x in (-0.941, 0.941):
                panel("Steel", back + X * x + side * 0.018 * Z, (0.023, 0.897, 0.02))
        for i in range(7):
            at = p + i * X
            panel("Steel", at + 0.537 * Y, (0.082, 1.078, 0.083), 0.0045)
            panel("Aluminium", at + 0.058 * Y, (0.138, 0.116, 0.136))
            for j in (-1, 1):
                bolt(at + 0.116 * Y + j * 0.052 * X, Y, "Screw")
            for h in (0.239, 0.916):
                panel("Aluminium", at + h * Y, (0.161, 0.067, 0.061), 0.003)
                for j in (-1, 1):
                    bolt(
                        at + h * Y + j * 0.059 * X - side * 0.031 * Z,
                        -side * Z,
                        "Screw",
                    )
            if i == 6:
                continue
            center = at + 0.5 * X + 0.572 * Y
            panel("Frost", center, (0.949, 0.939, 0.023), 0.004)
            panel("Trim", center + 0.469 * Y, (0.947, 0.008, 0.024))
        panel("Satin", p + 3 * X + 0.056 * Y, (6, 0.109, 0.119), 0.003)
        panel("Steel", p + 3 * X + 1.068 * Y, (6.11, 0.067, 0.085), 0.005)
        pipe("Steel", p + 1.105 * Y, p + 6.033 * X + 1.105 * Y, 0.033, 36, 0.0025)
        for h in (0.642, 0.865):
            start = p + 0.15 * X + h * Y - 0.132 * Z * side
            pipe("Satin", start, start + 0.363 * X, 0.024, 32)
            pipe("Steel", start + 0.334 * X, start + 5.96 * X - 2.812 * Y, 0.024, 32)
            for x in np.arange(0.346, 5.98, 0.975):
                u = start + X * x - 0.5 * (x - 0.346) * Y
                pipe("Steel", u, u + side * 0.136 * Z, 0.018)
                pipe("Satin", u + side * 0.10 * Z, u + side * 0.13 * Z, 0.042)
    for i in range(5):
        z = -2 + i
        panel("Steel", (13, 6.552, z), (0.087, 1.107, 0.077))
        if i < 4:
            panel("Frost", (13, 6.558, z + 0.5), (0.025, 1.025, 0.963))
    for y in (6.068, 7.089):
        panel("Satin", (13, y, 0), (0.109, 0.083, 4.06), 0.0045)
    pipe("Steel", (13, 7.135, -2.018), (13, 7.135, 2.018), 0.037, 36)

    panel("Satin", (13.0, 5.731, 0), (0.174, 0.573, 4.05))
    panel("Angle", (12.91, 5.731, 0), (0.022, 0.498, 3.84))
    sheet("Stairs", (12.897, 5.731, 0), Z * 3.79, -Y * 0.463, thick=0.010)
    for s in (-1, 1):
        panel("Steel", (12.918, 5.731, 1.983 * s), (0.059, 0.523, 0.136))
        for t in (-1, 1):
            bolt((12.886, 5.731 + t * 0.203, 1.98 * s), -X, "Screw")
    for h in (5.47, 5.989):
        panel("Aluminium", (12.918, h, 0), (0.054, 0.025, 3.977))
