"""金具、ビス、溝付きの鋼材と、縁まで布やインクが回り込む印刷物。"""

import json
from math import cos, pi
from pathlib import Path

import numpy as np
import profiles as m
from profiles import X, Y, Z, add, frame, member, pipe, place, sweep, unit

layout = json.loads(Path("src/demos/mitaka-station/atrium-layout.json").read_text())
beam = layout["crossBeam"]
lantern = layout["lantern"]
floor, ceiling = layout["floor"], layout["ceiling"]
center = np.array([lantern[k] for k in "xyz"])
entrance = layout["entrance"]
gallery = layout["galleryEdge"]
machine = np.array((entrance["x"], floor, entrance["z"]))


def fasteners():
    for name, material in (("Stud", "Joint"), ("Bolt", "Steel")):
        # 実機の六角の輪郭は残し、角ごとに半径 1.5 mm の丸みを入れる。
        pipe(material, (0, 0, 0), (0.004, 0, 0), 0.021, 24, group=name)
        a = np.arange(6) * pi / 3
        p = np.stack((np.cos(a), np.sin(a)), axis=1)
        g = (a[:, None] + np.linspace(-pi / 6, pi / 6, 4)).ravel()
        normals = np.column_stack((np.cos(g), np.sin(g)))
        shape = 0.014 * np.repeat(p, 4, axis=0) + 0.00155 * normals
        sweep(
            material,
            [[0.003, 0, 0], [0.019, 0, 0]],
            X,
            Y,
            (shape, normals, 0.00155 * (1 - cos(pi / 18))),
            0.0012,
            group=name,
        )
        pipe(material, (0.017, 0, 0), (0.024, 0, 0), 0.0084, 18, group=name)
    pipe("Steel", (0, 0, 0), (0.0034, 0, 0), 0.0086, 18, 0.001, group="Screw")
    for a in (Y, Z):
        member(
            "Angle",
            0.0036 * X - 0.005 * a,
            0.0036 * X + 0.005 * a,
            0.0032,
            0.0032,
            radius=0.0014,
            group="Screw",
        )


def bolt(p, direction, kind="Stud", scale=1):
    place(kind, p, frame(direction), [scale] * 3)


def i_section(a, b, height, width, flange, web, material="Enamel", up=None):
    basis = frame(np.subtract(b, a), up)
    axis = basis[:, 1]
    member(
        material,
        a,
        b,
        height - 1.95 * flange,
        web,
        axis,
        min(0.0035, web * 0.38),
        tint=0.87,
    )
    for side in (-1, 1):
        shift = side * axis * (height - flange) / 2
        member(material, a + shift, b + shift, flange, width, axis, 0.0032)
        # 角の暗がりはフィレットと塗装の溜まりで幅を持たせる。
        for cross in (-1, 1):
            off = shift - side * axis * flange * 0.6 + cross * basis[:, 2] * web * 0.5
            pipe(material, a + off, b + off, 0.0051, 12, tint=0.77)


def brace(a, b, w=0.068, h=0.063):
    a, b = np.asarray(a), np.asarray(b)
    t = unit(b - a)
    side = frame(t)[:, 2] * h * 0.49
    for s in (-1, 1):
        member("Enamel", a + s * side, b + s * side, w, h * 0.14, radius=0.0022)
    member("Enamel", a, b, w * 0.86, h, radius=0.0022, tint=0.9)
    for start, end in ((a, b), (b, a)):
        for s in (-1, 1):
            n = unit(side) * s
            center = start + unit(end - start) * 0.18 + n * (0.611 * h)
            member(
                "Joint",
                center - t * 0.142,
                center + t * 0.142,
                w * 1.23,
                0.009,
                radius=0.0021,
            )
            for u in (-0.08, 0, 0.08):
                bolt(center + u * t + 0.004 * n, n)


def sheet(
    material, center, across, down, *, bend=None, area=(0, 0, 1, 1), thick=0.004, tint=1
):
    # 表面に印刷し、裏側と四辺に同じ厚さで生地を巻き込む。板の外周を丸める。
    w, h = (np.linalg.norm(v) for v in (across, down))
    normal = unit(np.cross(down, across))
    u, v = unit(across), unit(down)
    r = 0.0012
    cols, rows = (68, 48) if bend else (2, 2)
    a, b, c, d = area
    f = np.linspace(0, pi / 2, 4)[:-1]
    for front in (1, -1):
        us = np.r_[
            r * (1 - np.cos(f)),
            np.linspace(r, w - r, cols),
            w - r * (1 - np.cos(f[::-1])),
        ]
        vs = np.r_[
            r * (1 - np.cos(f)),
            np.linspace(r, h - r, rows),
            h - r * (1 - np.cos(f[::-1])),
        ]
        s, t = np.meshgrid(us, vs)
        x, y = s / w, t / h
        off = np.zeros_like(s) if bend is None else bend(x, y)
        dx, dy = (
            np.clip(s - r, None, 0) + np.clip(s - (w - r), 0, None),
            np.clip(t - r, None, 0) + np.clip(t - (h - r), 0, None),
        )
        rounding = np.sqrt(np.maximum(0, r * r - np.maximum(dx * dx, dy * dy)))
        p = np.array(center) + (s - w / 2)[..., None] * u + (t - h / 2)[..., None] * v
        p += (off + front * (thick / 2 - r + rounding))[..., None] * normal
        m.curve_extent(p, r * (1 - cos(pi / 12)))
        n = unit(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))) * front

        # 丸めた端を正面投影すると、最後の数 mm の密度が急に落ちる。
        def unwind(at, span):
            arc = r * 1.28
            along = at + arc * pi / 2 - r
            lead = at < r
            trail = at > span - r
            extent = span + arc * pi - 2 * r
            along[lead] = arc * np.arccos(1 - at[lead] / r)
            along[trail] = extent - arc * np.arccos(1 - (span - at[trail]) / r)
            return along / extent

        u1, v1 = unwind(s, w), unwind(t, h)
        uv = np.stack(
            (a + (u1 if front > 0 else 1 - u1) * (c - a), b + v1 * (d - b)), axis=2
        )
        add(material, p, n, m.grid(*s.shape)[:, ::-front], uv, tint)
        if front == 1:
            top = p
    for edge in (
        (0, slice(None)),
        (slice(None), -1),
        (-1, slice(None, None, -1)),
        (slice(None, None, -1), 0),
    ):
        pts = np.stack([top[edge], p[edge]])
        n = unit(np.cross(np.gradient(pts, axis=1), -normal))
        # 断面の寸法は絵の解像度とは独立。
        uv = np.stack(np.meshgrid(m.lengths(pts[0]), [0, thick - 2 * r]), axis=-1)
        add("Ivory", pts, n, m.grid(*pts.shape[:2]), uv, tint)
