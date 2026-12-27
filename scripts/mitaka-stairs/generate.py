"""六つの階段と開口上端の囲い。原点はホームの高さ、s は階段を下る距離。"""

import sys
from math import ceil, cos, pi, sin
from pathlib import Path

import numpy as np

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rapid
import workshop as w
from workshop import X, Y, Z, bolt, button, m, member, pane, panel, pipe, place, sheet


def guards(top, z, direction, length, local):
    m.part = "GuardWest" if direction < 0 else "GuardEast"
    # 横長の一枚にせず、継ぎ目ごとに下地・折り返し・ビス・ヘアラインの向きを分ける。
    measured = direction < 0 and not local
    e = direction * X
    origin = X * top + Y * 6 + Z * z
    for i in (-1, 1, 0):
        if i:
            a = origin + Z * i * 2
            run = e
            normal = Z * i
            distance = length
        else:
            a = origin + e * length - Z * 2
            run = Z
            normal = e
            distance = 4.0
        front = a + 0.066 * normal
        inside = a - 0.052 * normal

        def span(mat, at, s, t, h, d, tint=1, r=0.003, run=run):
            member(mat, at + s * run, at + t * run, h, d, Y, r, tint=tint)

        # 側面の奥は段に沿う壁と連続。裏側に幅木と防水目地を納める。
        span("Seal", a + Y * 0.515, 0, distance, 1.031, 0.097)
        span("Kick", front + 0.066 * Y, 0, distance, 0.131, 0.044)
        span("Seal", front + 0.143 * Y, 0, distance, 0.019, 0.022)
        span("Aluminium", front + 0.158 * Y, 0, distance, 0.016, 0.032)
        n = round(distance / 1.00)
        for k in range(n):
            start = k * distance / n
            end = (k + 1) * distance / n
            mid = (start + end) * 0.5
            at = front + run * mid
            # 縦目に磨いた板。見切りより少し奥へ入れて接地の影を残す。
            member(
                "Brush",
                at + 0.152 * Y,
                at + 1.014 * Y,
                end - start - 0.007,
                0.028,
                run,
                0.0028,
                tint=0.91 + 0.075 * cos(1.87 * k + i),
            )
            for t in (start + 0.006, end - 0.006):
                span(
                    "Satin",
                    front + 0.016 * normal + 0.585 * Y,
                    t - 0.003,
                    t + 0.003,
                    0.849,
                    0.007,
                    r=0.0014,
                )
            for du in (-1, 1):
                for y in (0.112, 0.975):
                    p = at + run * du * ((end - start) * 0.5 - 0.044) + Y * y
                    bolt(p + normal * (0.023 if y < 0.12 else 0.014), normal, "Screw")
        for k in range(ceil(distance / 1.15)):
            step = distance / ceil(distance / 1.15)
            panel_center = inside + run * (k + 0.5) * step + 0.527 * Y
            member(
                "Plaster",
                panel_center - 0.535 * Y,
                panel_center + 0.535 * Y,
                step - 0.002,
                0.021,
                run,
            )
        for h, width, thick, mat in [
            (1.02, 0.03, 0.162, "Satin"),
            (1.043, 0.013, 0.164, "Seal"),
            (1.082, 0.079, 0.153, "Aluminium"),
        ]:
            span(mat, a + h * Y, 0, distance, width, thick)
        # 半円の笠木はパイプを芯材に深くかぶせ、外側だけが光を拾う。
        for k in range(ceil(distance / 2.1)):
            size = distance / ceil(distance / 2.1)
            p = a + (1.044 if measured else 1.101) * Y + k * size * run
            pipe(
                "Polish",
                p,
                p + run * size,
                0.134 if measured else 0.0766,
                116 if measured else 72,
                0.0022,
            )
            if k:
                pipe(
                    "Satin",
                    p - 0.019 * run,
                    p + 0.019 * run,
                    0.136 if measured else 0.079,
                    116 if measured else 72,
                    0.002,
                )
                span("Steel", p - 0.062 * Y, -0.019, 0.019, 0.091, 0.165)
        for h in (0.956, 1.006):
            p = inside + Y * h - normal * 0.027
            pipe("Satin", p, p + run * distance, 0.012, 28)
            for j in np.arange(0.25, distance, 0.945):
                pipe("Polish", p + run * (j - 0.012), p + run * (j + 0.012), 0.016, 28)
                span("Satin", p + run * j + normal * 0.009, -0.016, 0.016, 0.058, 0.021)
        for end in (0, distance):
            if measured and i and end == 0:
                rapid.newel(a, i, z)
                continue
            p = a + run * end
            member("Polish", p, p + 1.094 * Y, 0.176, 0.045, normal, 0.004)
            member("Satin", p + Y * 0.014, p + 0.152 * Y, 0.18, 0.065, normal, 0.004)
            pipe(
                "Steel",
                p + Y * 1.10 - run * 0.022,
                p + Y * 1.10 + run * 0.022,
                0.082,
                72,
                0.003,
            )
            for v in (0.185, 0.913, 1.045):
                bolt(p + normal * 0.089 + Y * v, normal, "Screw")
        if i == 0:
            # 点検扉と、本体を留める押さえ。広告の裏まで曲がった笠木を通す。
            for side in (-1, 1):
                p = front + normal * 0.019 + run * (2 + 1.784 * side) + Y * 0.57
                member("Satin", p - 0.379 * Y, p + 0.379 * Y, 0.307, 0.015, run)
                w.trim("Steel", p + 0.012 * normal, 0.313, 0.764, 0.018, 0.012, run)
                for level in (-0.256, 0.256):
                    for sign in (-1, 1):
                        bolt(
                            p + 0.009 * normal + level * Y + sign * 0.109 * run,
                            normal,
                            "Screw",
                        )
                for j in range(7):
                    mid = p + normal * 0.011 + Y * (0.055 + 0.021 * j)
                    span("Seal", mid, -0.102, 0.102, 0.009, 0.007, r=0.0016)
                    span(
                        "Aluminium",
                        mid + Y * 0.006 + normal * 0.003,
                        -0.104,
                        0.104,
                        0.006,
                        0.009,
                        r=0.0016,
                    )
                button("Polish", p + normal * 0.009 - 0.092 * Y, normal, 0.025, 0.008)
                button("Seal", p + normal * 0.017 - 0.092 * Y, normal, 0.012, 0.0035)
            for j in (1, 2, 3):
                p = front + run * j + normal * 0.021
                member("Aluminium", p + Y * 0.15, p + Y * 0.99, 0.028, 0.017, run)
                for y in (0.198, 0.633, 0.949):
                    bolt(p + Y * y + 0.01 * normal, normal, "Screw")
            pane(
                "Inspection",
                front + run * 3.381 + normal * 0.023 + Y * 0.884,
                0.245,
                0.081,
                normal,
                "Steel",
                0.012,
                0.008,
            )
        elif not (local and i == 1):
            count = 2 if measured else int(distance / 2)
            step = distance / count
            for j in range(count):
                p = front + run * (j + 0.5) * step + Y * 0.578
                if measured:
                    rapid.billboard(p, normal, step, i, j)
                    continue
                # 鍵付きの額。裏板、戸当たり、ガラスと紙面を離す。
                span("Seal", p + 0.022 * normal, -0.941, 0.941, 0.815, 0.042)
                artwork = ["Garden", "Evening", "Tea", "Museum", "Tea", "Garden"][
                    (j if i < 0 else count - 1 - j) % 6
                ]
                pane(
                    artwork,
                    p + 0.057 * normal,
                    1.836,
                    0.758,
                    normal,
                    "Polish",
                    0.039,
                    0.022,
                    glazing=True,
                )
                for side in (-1, 1):
                    for y in (0.395, -0.395):
                        bolt(
                            p + normal * 0.067 + run * side * 0.898 + Y * y,
                            normal,
                            "Screw",
                        )
                for s in (-0.733, 0.733):
                    span(
                        "Satin",
                        p + run * s + normal * 0.059 + Y * 0.409,
                        -0.072,
                        0.072,
                        0.019,
                        0.018,
                    )
                    pipe(
                        "Steel",
                        p + run * (s - 0.07) + normal * 0.07 + Y * 0.413,
                        p + run * (s + 0.07) + normal * 0.07 + Y * 0.413,
                        0.006,
                        22,
                    )
                button("Angle", p + normal * 0.067 - Y * 0.389, normal, 0.016, 0.006)
        # 配管と保護ガードが切り替わる端。
        if i:
            for h in (0.956, 1.006):
                start = inside + Y * h - normal * 0.027 + distance * run
                curve = [
                    start - 0.036 * run,
                    *[
                        start + run * 0.048 * sin(t) - normal * 0.048 * (1 - cos(t))
                        for t in np.linspace(0, pi / 2, 14)
                    ],
                    start + 0.048 * run - normal * 0.086,
                ]
                m.cable("Steel", curve, 0.011, 28)


def flight(top, z, direction, local):
    m.part = "Local" if local else "Descent"
    e = direction * X
    center = top * X + z * Z
    measured = direction < 0 and not local
    per_flight = 18 if local else 16
    west = direction < 0
    landing = 12 * 7 / 41 if local else 1.3
    flat_steps = 7 if local else 4
    count = 2 * (per_flight - 1) + flat_steps
    landing_begin = (12 - landing) / 2
    landing_end = 12 - landing_begin
    pitch = landing_begin / (per_flight - 1) if west else 12 / 36

    def level(s):
        if not west:
            return 6 - s / 2
        flat = min(landing, max(0, s - landing_begin))
        t = (s - flat) / pitch + flat * flat_steps / landing
        upper = min(per_flight, t + min(t, 0.5))
        lower = max(0, t - (per_flight - 1 + flat_steps) + 0.5) + max(
            0, t - count + 0.5
        )
        return 6 - (upper + lower) * 3 / per_flight

    # 上下の最終段で踊り場とホームに着く。靴の位置は各踏面の中心。
    if west:
        steps = [(i * pitch, pitch) for i in range(per_flight - 1)]
        steps.append((landing_begin, landing))
        steps.extend((landing_end + i * pitch, pitch) for i in range(per_flight - 1))
    else:
        steps = [(i * pitch, pitch) for i in range(36)]
    for i, (s, d) in enumerate(steps):
        y = level(s + 0.5 * d)
        start = center + e * s + Y * y
        lip = start + e * d
        if y > 0.205:
            member(
                "Concrete",
                start + 0.5 * d * e - 0.165 * Y,
                start + 0.5 * d * e - (y + 0.025) * Y,
                d - 0.001,
                3.85,
                e,
                0.003,
            )
        for j in range(4):
            width = 1
            c = start + Z * ((j + 0.5) * width - 2)
            member(
                "Granite",
                c + 0.0015 * e - 0.086 * Y,
                c + (d - 0.0015) * e - 0.086 * Y,
                0.172,
                width - 0.003,
                Y,
                0.0025,
                tint=0.88 + 0.1 * cos(i * 13 + j * 7),
            )
            member(
                "Satin",
                c - e * 0.0008 - 0.092 * Y,
                c - e * 0.0008 - 0.143 * Y,
                0.007,
                width - 0.017,
                e,
                0.0019,
            )
        for a in (-1, 0, 1):
            member(
                "Mortar",
                start + a * Z - 0.028 * Y,
                lip + a * Z - 0.028 * Y,
                0.05,
                0.004,
                Y,
                0.0015,
            )
        if d > 1:
            for u in (1 / 3, 2 / 3):
                panel("Mortar", start + e * d * u, (0.005, 0.003, 3.95), 0.0014)
        # 5・6番線の接写では、黒い帯の内側に黄色い一本線がある。
        p = lip - 0.043 * e
        if measured:
            rapid.nosing(p, i, z)
        else:
            panel("Carborundum", p + Y * 0.001, (0.085, 0.003, 3.823), 0.0013)
            for off in (-0.018, 0.018):
                panel(
                    "Warning", p + e * off + 0.0035 * Y, (0.025, 0.0038, 3.807), 0.0014
                )
        for side in (-1, 1):
            panel(
                "Kick",
                start + e * 0.5 * d + Z * 1.921 * side + 0.018 * Y,
                (d + 0.002, 0.195, 0.037),
            )
        if not measured:
            for dz in (-1.795, -0.58, 0.58, 1.795):
                bolt(p + Y * 0.002 + dz * Z, Y, "Screw")
    spans = (
        [
            (0, landing_begin),
            (landing_begin, landing_end),
            (landing_end, 12),
        ]
        if west
        else [(0, 12)]
    )
    opening = 8.52 if west else (6 if z == 0 and direction > 0 else 12)
    # R40 の東階段には手すりが途中まである。
    front = 6 if z == 0 and direction > 0 else 0
    for side in (-1, 1):
        n = side * Z
        wall = center + n * 2
        if (local and side > 0) or (measured and side < 0 and z < 0):
            panel("Plaster", wall + e * 4.26 + 8.798 * Y, (8.52, 3.402, 0.103))
            for d in np.arange(0.03, 8.51, 0.634):
                member(
                    "Mortar",
                    wall + e * d + 7.09 * Y - n * 0.055,
                    wall + e * d + 10.48 * Y - n * 0.055,
                    0.007,
                    0.007,
                )
            panel("Aluminium", wall - e * 0.027 + Y * 8.239, (0.082, 4.481, 0.151))
        length = 9.05 if measured else 11 if local else 11.35
        # 広場の床（高さ 6 m）と上端をそろえると、床と重なって点滅する。
        panel(
            "Concrete", wall + e * length * 0.5 + Y * 2.985, (length, 6.01, 0.086)
        )
        for i in range(10):
            d = length / 10
            at = wall + e * (i + 0.5) * d
            member(
                "Plaster",
                at - 0.042 * n,
                at - 0.042 * n + 5.994 * Y,
                d - 0.003,
                0.023,
                X,
                0.0024,
                tint=0.955 + 0.044 * cos(i * 6.81),
            )
            panel("Kick", at + Y * 0.036, (d - 0.003, 0.094, 0.109))
        panel("Steel", wall + e * length + Y * 2.9835, (0.067, 6.007, 0.124))
        if opening > 6:
            panel(
                "Ivory",
                wall + e * opening * 0.5 + Y * 5.993 - 0.061 * n,
                (opening, 0.009, 0.013),
            )
        if measured:
            rapid.wall(e, wall, n, level, side, z, landing_begin)
            continue
        if local:
            for j, d in enumerate((3.51, 4.84, 6.17, 8.49)):
                key = ["Hike", "Patisserie", "Gallery", "Tsubaki"][(j + (side + 1)) % 4]
                pane(
                    key,
                    wall + e * d + Y * (level(d) + 1.72) - n * 0.098,
                    0.754,
                    1.113,
                    -n,
                    "Aluminium",
                    0.051,
                    0.023,
                    glazing=True,
                )
        elif opening > 6:
            for j, d in enumerate((3.8, 5.4, 7.0, 9.5)):
                pane(
                    ["Patisserie", "Gallery", "Tsubaki", "Hike"][j],
                    wall + e * d + Y * (level(d) + 1.652) - n * 0.092,
                    0.761,
                    1.091,
                    -n,
                    "Aluminium",
                    0.041,
                    0.024,
                    glazing=True,
                )
        for i in range(7):
            d = length + 0.101 * i
            post = wall + e * d - 0.063 * n
            member("Steel", post, post + 1.007 * Y, 0.03, 0.026, Z, 0.004)
        pipe(
            "Polish",
            wall + e * length + 1.013 * Y - 0.063 * n,
            wall + e * 12.02 + 1.013 * Y - 0.063 * n,
            0.021,
            34,
            0.003,
        )
        for h in [0.886] if local else [0.667, 0.889]:
            rail = wall - 0.19 * n + Y * h
            cap = rail + Y * level(0)
            if front:
                # 吹き抜けから来る上下の手すりを、既存の端部に合わせてつなぐ。
                joint = wall + e * 6.11 + (h - 0.024 + 6 - 2.812) * Y - n * 0.132
                pts = [joint - e * 0.014 + Y * 0.007, joint + e * 0.09 - Y * 0.045]
            else:
                pts = [cap - 0.29 * e + n * 0.15, cap - 0.29 * e, cap]
            for a, b in spans:
                if b <= front:
                    continue
                a = max(front, a)
                for k in np.arange(a + (0.62 if front else 0.15), b, 0.989):
                    lift = level(k)
                    t = rail + e * k + Y * lift
                    button("Satin", t + n * 0.104 - 0.098 * Y, n, 0.044, 0.035)
                    button("Steel", t + n * 0.097 - 0.098 * Y, n, 0.034, 0.011)
                    m.cable(
                        "Polish",
                        [
                            t - 0.014 * Y,
                            *[
                                t
                                - Y * (0.044 + 0.054 * sin(a))
                                + n * 0.054 * (1 - cos(a))
                                for a in np.linspace(0, pi / 2, 14)
                            ],
                            t + n * 0.108 - 0.098 * Y,
                        ],
                        0.012,
                        24,
                    )
                    for j in (-1, 1):
                        bolt(t + e * j * 0.022 + n * 0.094 - 0.098 * Y, -n, "Screw")
                for u in (a + (0.57 if front else 0.204), b - 0.204, b):
                    pts.append(rail + e * u + Y * level(u))
            end = rail + e * 12
            pts.extend([end + 0.29 * e, end + 0.29 * e + 0.15 * n])
            m.cable("Polish", pts, 0.024, 36)
        for d in (4.15, 7.63):
            a, b = d - 0.68, d + 0.68
            if local and d > 5:
                a, b = 7.38, 8.04
            start = wall + e * a + Y * (level(a) + 2.604) - n * 0.111
            end = wall + e * b + Y * (level(b) + 2.604) - n * 0.111
            member("Aluminium", start, end, 0.128, 0.11, n, 0.004)
            member(
                "Lamp",
                start + e * 0.031 + n * -0.057 - Y * 0.036,
                end - e * 0.031 + n * -0.057 - Y * 0.036,
                0.042,
                0.062,
                n,
                0.004,
            )
            for p in (start, end):
                member("Steel", p - n * 0.069, p + 0.059 * n, 0.142, 0.022, Y, 0.004)
    if measured:
        rapid.middle(center, z, level, spans)
        rapid.platform(center, z)
    if front > 0:
        for n in (-1, 1):
            for i in range(3):
                pane(
                    ["Garden", "Evening", "Museum"][i],
                    center + (1 + 2 * i) * e + n * 2.082 * Z + 6.54 * Y,
                    1.84,
                    0.85,
                    n * Z,
                    "Aluminium",
                    0.019,
                    0.009,
                )
    if front == 0:
        enclosed = west or (z == 19 and direction > 0)
        d = 8.23 if west else 11.707
        o = center + e * d
        # 内照案内と額の奥に梁を通す。頭上の実寸を変えず、額縁が踏面にせり出さないようにする。
        # 奥の幕板を開口の途中にせず、床の小口と背面で結ぶ。
        panel(
            "Plaster",
            o + Y * (5.4405 if enclosed else 5.439) + e * 0.274,
            (0.55, 1.08 if enclosed else 1.086, 3.939),
        )
        if enclosed:
            # 床から上は内側の化粧板だけにする。床下と同じ厚みで立ち上げると、
            # 囲いの端のステンレス板と幅木を外側から覆ってしまう。
            panel("Plaster", o + Y * 6.521 + e * 0.112, (0.226, 1.081, 3.939))
        if not enclosed:
            member(
                "Satin",
                o + Y * 6.007 - 1.969 * Z,
                o + Y * 6.007 + 1.969 * Z,
                0.044,
                0.048,
            )
        for v in np.arange(-1.82, 1.89, 0.232):
            panel(
                "Mortar",
                o - 0.003 * e + Y * (5.966 if enclosed else 5.46) + Z * v,
                (0.007, 2.074 if enclosed else 1.08, 0.006),
            )
        panel("Satin", o + Y * 4.926, (0.085, 0.057, 3.938))
        if measured:
            rapid.lintel(o, z)
        elif local:
            pane(
                "Transit",
                o - e * 0.067 + Y * 6.39,
                3.51,
                1.012,
                -e,
                "Edge",
                0.087,
                0.046,
                glazing=True,
            )
            pane(
                "UpDown",
                o - e * 0.022 + Y * 5.424,
                3.72,
                0.484,
                -e,
                "Satin",
                0.029,
                0.015,
            )
        elif z == 19:
            pane(
                "UpDown",
                o - e * 0.027 + Y * 6.673,
                3.702,
                0.453,
                -e,
                "Steel",
                0.039,
                0.018,
            )
            pane(
                "Coast",
                o - e * 0.061 + Y * 5.707,
                3.492,
                1.106,
                -e,
                "Aluminium",
                0.084,
                0.045,
                glazing=True,
            )
        else:
            pane(
                "UpDown",
                o - e * 0.029 + Y * 5.341,
                3.73,
                0.45,
                -e,
                "Satin",
                0.039,
                0.016,
            )
        for h in (4.809, 4.723):
            pipe(
                "Steel",
                o + Y * h - Z * 1.952 + e * 0.04,
                o + Y * h + Z * 1.952 + e * 0.04,
                0.022,
                32,
            )
        # 閉じた床下の照明箱、ケーブルと吊り金具。
        member(
            "Angle",
            o + e * 0.41 - 1.602 * Z + 4.812 * Y,
            o + e * 0.41 + 1.602 * Z + 4.812 * Y,
            0.154,
            0.215,
        )
        panel("Lamp", o + e * 0.407 + 4.727 * Y, (0.181, 0.022, 2.899))
        for k in (-1, 1):
            wall = o + 1.89 * k * Z
            panel(
                "Satin",
                wall + 4.617 * Y + 0.881 * e + 0.024 * k * Z,
                (0.159, 0.177, 0.103),
            )
            panel(
                "Charcoal",
                wall + 4.617 * Y + 0.881 * e - 0.029 * k * Z,
                (0.147, 0.158, 0.014),
            )
            panel("Steel", wall + 5.617 * Y - 0.041 * e, (0.092, 0.101, 0.096))
            bolt(wall + 5.64 * Y - 0.087 * e, -e, "Screw")
            m.cable(
                "Seal",
                [
                    wall + 4.617 * Y + 0.881 * e,
                    wall + 0.1 * e + 4.394 * Y,
                    wall + 4.813 * Y - 0.069 * e,
                    wall + 5.617 * Y - 0.069 * e,
                ],
                0.015,
                28,
            )
            for v in (0.25, 0.52, 0.79):
                panel("Steel", wall + 4.845 * Y + v * e, (0.038, 0.245, 0.126))
    if z != 0 or direction < 0:
        tiles = center - e * 0.36 + Y * 6.019
        for i in range(-6, 7):
            for j in (-1, 1):
                pos = tiles + i * Z * 0.298 + j * e * 0.149
                panel(
                    "Clinker",
                    pos - 0.013 * Y,
                    (0.294, 0.038, 0.294),
                    0.0035,
                    tint=0.93 + 0.06 * cos(i + 3 * j),
                )
                for u in range(-2, 3):
                    for v in range(-2, 3):
                        place(
                            "StudTile", pos + 0.006 * Y + X * 0.054 * u + Z * 0.054 * v
                        )
        if measured:
            rapid.floor_directions(center, z)
        elif z == 19:
            for s in (-1, 1):
                at = center - 0.933 * e + Y * 6.0035 + Z * 1.328 * s
                # 上下の矢印は左右の通行帯に合わせる。
                sheet(
                    "Back" if s * direction < 0 else "Go",
                    at,
                    Z * 0.367 * direction,
                    -e * 0.367,
                    thick=0.008,
                )


def ceiling_fittings():
    # 鉄骨に吊った連続灯は点検できる長さで分割。発光面をリブの間へ後退させる。
    m.part = "Lighting"
    for center, lane, width, depth in [
        (-24.5, -5, 7, 10),
        (13.5, -8, 5, 4),
        (13.5, -0.93, 5, 1.86),
        (21, -5, 10, 10),
        (-1, -17.5, 54, 15),
        (-24.5, 5.5, 7, 11),
        (-12.4, 8.94, 17.2, 4.12),
        (18.5, 5.5, 15, 11),
        (-1, 18, 54, 14),
    ]:
        for j in np.arange(2.5, depth, 5.0):
            z = lane - depth * 0.5 + j
            zones = (
                [(-28, -11), (0, 26)]
                if z == -22.5
                else [(center - width / 2, center + width / 2)]
            )
            for a, b in zones:
                if z > 11:
                    p = np.array([0.0, 10.382, z])
                    panel("Ivory", p + X * (a + b) * 0.5, (b - a, 0.223, 0.295), 0.004)
                    for k in (-1, 1):
                        panel(
                            "Satin",
                            p + X * (a + b) * 0.5 + Z * 0.124 * k - 0.122 * Y,
                            (b - a, 0.047, 0.031),
                        )
                        panel(
                            "Seal",
                            p + X * (a + b) * 0.5 + Z * 0.096 * k - 0.115 * Y,
                            (b - a, 0.018, 0.018),
                        )
                    for u in np.arange(a + 0.84, b, 0.97):
                        panel("Satin", p + X * u - 0.119 * Y, (0.056, 0.018, 0.232))
                        for v in (-0.066, 0.066):
                            bolt(p + X * u - 0.127 * Y + Z * v, -Y, "Screw")
                    for u in np.arange(a + 1, b, 2.2):
                        place("Cup", X * u + 10.484 * Y + Z * (z + 1.4))
                    continue
                span = (b - a) / ceil((b - a) / 3.004)
                p = np.array([(a + b) / 2, 10.422, z])
                panel("Charcoal", p, (b - a, 0.162, 0.365), 0.005)
                for k in (-1, 1):
                    panel("Satin", p + 0.014 * Y + k * 0.196 * Z, (b - a, 0.126, 0.036))
                    panel("Seal", p - 0.06 * Y + k * 0.191 * Z, (b - a, 0.018, 0.047))
                for n in range(ceil((b - a) / 3.004)):
                    at = X * (a + (n + 0.5) * span) + 10.309 * Y + Z * z
                    panel("Ivory", at, (span - 0.011, 0.091, 0.311), 0.0045)
                    panel("Lamp", at - Y * 0.049, (span - 0.038, 0.044, 0.205), 0.004)
                    for side in (-1, 1):
                        panel(
                            "Aluminium",
                            at + 0.122 * Z * side - Y * 0.052,
                            (span - 0.037, 0.046, 0.026),
                        )
                        for u in [-0.393, 0.393]:
                            bolt(
                                at + 0.132 * Z * side + span * u * X, side * Z, "Screw"
                            )
                    panel("Steel", at + X * (span / 2 - 0.015), (0.038, 0.17, 0.37))
                if z != -22.5 and j + 2.12 <= depth:
                    for u in np.arange(a + 2, b, 5):
                        place("Baffle", [u, 10.484, z + 1.92])
    # 写真の西階段の頭上にある浅い横梁と、梁に載る蛍光灯。
    for u in np.arange(-18.71, -0.1, 2.75):
        p = X * u + Y * 10.358 + Z * 19.12
        panel("Ivory", p, (0.244, 0.26, 4.51))
        panel("Aluminium", p - 0.145 * Y, (0.285, 0.044, 4.51))
        panel("Lamp", p - 0.167 * Y, (0.154, 0.023, 4.154))
        for v in (-1.46, 1.46):
            panel("Joint", p + v * Z, (0.276, 0.217, 0.32))
            for du in (-1, 1):
                for dv in (-1, 1):
                    bolt(
                        p + Z * (v + 0.097 * dv) + X * 0.14 + 0.062 * du * Y, X, "Stud"
                    )
    m.part = "Baffle"
    panel("Satin", (0, -0.014, 0), (3.52, 0.054, 0.26))
    panel("Angle", (0, -0.094, 0), (3.61, 0.109, 0.342))
    for i in (-1, 1):
        panel("Aluminium", (0, -0.173, i * 0.159), (3.61, 0.12, 0.032))
        panel("Lamp", (0, -0.181, i * 0.069), (3.441, 0.041, 0.079))
        panel("Ivory", (i * 1.759, -0.179, 0), (0.078, 0.108, 0.345))
    for x in np.linspace(-1.68, 1.68, 25):
        panel("Aluminium", (x, -0.205, 0), (0.007, 0.049, 0.287))
    m.part = "Cup"
    for y, r, d, mat in [
        (0, 0.112, 0.036, "Ivory"),
        (-0.019, 0.098, 0.029, "Satin"),
        (-0.029, 0.089, 0.025, "Seal"),
        (-0.04, 0.079, 0.016, "Lamp"),
    ]:
        button(mat, Y * y, -Y, r, d, 80)
    m.part = "StudTile"
    w.cone("Warning", Y * -0.001, Y * 0.0054, 0.013, 0.0095, 22, 0.0011)


def pillars():
    m.part = "Columns"
    for s in (-1, 1):
        p = -11 * X + s * 9.5 * Z + 6 * Y
        button("Terrazzo", p, Y, 0.399, 4.5, 168)
        for y, h, r, mat in [
            (0, 0.044, 0.44, "Seal"),
            (0.034, 0.26, 0.432, "Satin"),
            (0.292, 0.038, 0.429, "Steel"),
            (0.321, 0.024, 0.407, "Seal"),
            (2.187, 0.018, 0.414, "Polish"),
            (2.2, 0.384, 0.412, "Navy"),
            (2.202, 0.056, 0.421, "Warning"),
            (2.583, 0.015, 0.416, "Steel"),
            (4.08, 0.022, 0.423, "Polish"),
            (4.096, 0.27, 0.44, "Navy"),
            (4.335, 0.158, 0.501, "Satin"),
        ]:
            button(mat, p + Y * y, Y, r, h, 168)
        for i in range(8):
            theta = i * pi / 4
            u = X * cos(theta) + Z * sin(theta)
            v = np.cross(u, Y)
            member(
                "Satin",
                p + u * 0.399 + 0.326 * Y,
                p + u * 0.399 + 4.092 * Y,
                0.006,
                0.005,
                u,
                0.0016,
            )
            for y in (0.192, 2.233, 4.167):
                bolt(p + u * (0.43 if y < 1 else 0.414) + y * Y, u, "Screw")
            top = p + 4.255 * Y + u * 0.421
            member("Aluminium", top, top + 0.233 * Y + 0.093 * u, 0.074, 0.058, v)
        for face in (-1, 1):
            pane(
                "PillarA" if s < 0 else "PillarB",
                p + face * X * 0.427 + Y * 2.418,
                0.611,
                0.222,
                face * X,
                "Navy",
                0.164,
                0.025,
            )
    for z in (6.17, 11.21, 16.71):
        p = np.array([6.37, 6, z])
        panel("Terrazzo", p + 2.161 * Y, (0.329, 4.322, 0.263), 0.005)
        panel("Satin", p + 0.146 * Y, (0.37, 0.282, 0.307))
        for sign in (-1, 1):
            panel("Aluminium", p + 0.127 * Z * sign + Y * 2.131, (0.347, 4.24, 0.018))
        panel("Joint", p - 0.174 * X + 3.901 * Y, (0.037, 0.538, 0.286))
        for i in range(4):
            for j in (-1, 0, 1):
                bolt(p - X * 0.193 + Y * (3.754 + 0.096 * i) + j * 0.087 * Z, -X)


def signage(top, z, side):
    if z == 0 and side == 1:
        return
    m.part = "Stationery"
    p = X * (top - 0.09 * side) + Y * 8.92 + Z * z
    width = (2.763 if z < 0 else 2.821 if z == 0 else 2.91) if side < 0 else 3.18
    mat = ("Local" if z == 19 else "Rapid" if z == 0 else "Express") + (
        "East" if side > 0 else "West"
    )
    pane(mat, p, 0.999 * width, 0.482, -side * X, "Charcoal", 0.153, 0.046)
    # 案内板の裏側にも開閉用の合わせ目と吊り金具を回す。
    back = p + 0.159 * side * X
    for u in (-1, 1):
        q = back + Z * u * width * 0.248
        panel("Charcoal", q, (0.021, 0.482, width * 0.478))
        w.trim("Angle", q + X * side * 0.016, width * 0.481, 0.487, 0.016, 0.013)
        for v in (-1, 1):
            for h in (-0.214, 0.214):
                bolt(
                    q + 0.013 * side * X + Z * v * width * 0.221 + Y * h,
                    X * side,
                    "Screw",
                )
    for j in range(6):
        panel(
            "Seal",
            back + X * side * 0.013 + Y * (0.062 + 0.027 * j) + Z * width * 0.309,
            (0.009, 0.012, width * 0.213),
        )
    pane(
        "Inspection",
        back - 0.331 * width * Z + X * side * 0.031 - Y * 0.106,
        0.276,
        0.095,
        X * side,
        "Satin",
        0.024,
        0.007,
    )
    for s in (-1, 1):
        at = p + (width * 0.5 + 0.018) * s * Z
        for y in (-0.254, 0.255):
            bolt(at - 0.009 * side * X + Y * y, -X * side, "Screw")
        holder = p + 0.052 * side * X + Z * width * 0.474 * s
        panel("Steel", holder + 0.308 * Y, (0.13, 0.068, 0.09))
        member(
            "Aluminium",
            holder + 0.294 * Y,
            holder + (2.524 if z == 0 else 1.623) * Y,
            0.031,
            0.038,
        )
        panel("Satin", holder + 1.558 * Y, (0.152, 0.057, 0.139))


def build():
    rapid.templates()
    for z in (-19, 0, 19):
        for top, direction in ((-8, -1), (7, 1)):
            local = z == 19 and direction < 0
            if not (z == 0 and direction > 0):
                guards(top, z, direction, 8.52 if direction < 0 else 12, local)
            flight(top, z, direction, local)
            signage(top, z, direction)
    # 改札から見て案内板の奥に、配線の固定部と化粧蓋を収める。
    m.part = "Hangers"
    case = np.array([-4.886, 9.13, 4.68])
    panel("Charcoal", case, (0.043, 0.667, 3.821), 0.005)
    for k in (-1, 1):
        p = case + k * 0.937 * Z
        panel("Angle", p + 0.023 * X, (0.012, 0.569, 1.836), 0.004)
        w.trim("Satin", p + 0.026 * X, 1.857, 0.603, 0.011, 0.009)
        for u in (-0.88, 0.88):
            for v in (-0.26, 0.26):
                bolt(p + 0.032 * X + Z * u + Y * v, X, "Screw")
        for j in range(9):
            panel(
                "Seal",
                p + 0.031 * X + Z * 0.55 * k + Y * (0.084 + j * 0.016),
                (0.005, 0.006, 0.35),
                0.0015,
            )
    pane(
        "Inspection",
        case + 0.038 * X - 1.484 * Z - 0.164 * Y,
        0.196,
        0.071,
        X,
        "Steel",
        0.009,
        0.009,
    )
    ceiling_fittings()
    pillars()
    rapid.gallery()
    rapid.north_end()


if __name__ == "__main__":
    w.finish("stairs", build)
