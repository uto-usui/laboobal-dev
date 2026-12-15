"""斜めに分けた前髪と、肩を越えて背中に落ちるストレートの毛束。"""

import numpy as np
from mesh import blend, ease
from study.waves import directions


def grow(style, rng, project, strands):
    for name, count in (
        ("Drape", 4100),
        ("Mantle", 2740),
        ("Fringe", 2300),
        ("Flyaway", 430),
    ):
        side = rng.choice([-1, 1], size=(count, 1))
        s = rng.random((count, 1))
        fan = rng.normal(0, 1, (count, 1))
        part = style["part"]
        if name == "Fringe":
            # 眉に沿って片側に長く、もう一方はこめかみに沿う短い層。
            short = side > 0
            az = np.full_like(s, 0.18) + 0.12 * fan
            lat = 1.08 + 0.31 * s
            root = project(directions(az, lat))
            x = (
                np.where(
                    short,
                    np.array([0, 16, 23, 32, 41, 50, 58, 65, 70, 74, 79, 83, 86]),
                    np.array([0, 19, 15, 9, 2, -8, -19, -28, -40, -51, -61, -71, -80]),
                )
                * 0.001
            )
            x = (
                x
                + (part - 0.014)
                + 0.004 * fan
                + np.where(short, 1, -1)
                * 0.036
                * (s - 0.5)
                * np.sin(np.linspace(0, 1, 13) * np.pi)
            )
            y = (
                np.array(
                    [
                        0,
                        1695,
                        1698,
                        1692,
                        1681,
                        1663,
                        1644,
                        1628,
                        1617,
                        1612,
                        1608,
                        1603,
                        1598,
                    ]
                )
                * 0.001
            )
            y = (
                y
                + (0.041 * (s - 0.51) + 0.002 * fan) * np.linspace(0, 1, 13)
                - short * 0.040 * np.linspace(0, 1, 13) ** 3
            )
            z = (
                np.where(
                    short,
                    np.array(
                        [0, 72, 89, 100, 111, 118, 118, 115, 109, 105, 97, 86, 73]
                    ),
                    np.array(
                        [0, 65, 87, 106, 121, 136, 147, 152, 152, 145, 138, 124, 105]
                    ),
                )
                * 0.001
                + 0.004 * fan
            )
            y += 0.003 * np.sin(np.linspace(0, 1, 13) * np.pi)
            y = np.maximum(y, 1.598 - 0.60 * np.maximum(0, abs(x) - 0.046))
        else:
            mantle = name == "Mantle"
            az = side * ((0.44 + 1.09 * s) if mantle else (1.14 + s * 2.0))
            lat = 0.63 + 0.8 * rng.random((count, 1))
            root = project(directions(az, lat))
            # 先頭の 7 点で頭蓋の丸み、後半で肩と背中の距離を決める。
            face = (1.0 - s) if mantle else -0.35 - 0.65 * s
            theta = (0.88 + s * 0.93) if mantle else (1.73 + 1.42 * s)
            a = theta * np.ones((count, 13))
            a[:, :4] = np.linspace(abs(az[:, 0]), theta[:, 0], 4).T
            b = np.array([1.47, 1.27, 1.03, 0.75, 0.41, 0.11, -0.21])
            r = 0.097 + 0.006 * fan + (0.009 if name == "Flyaway" else 0)
            x = side * r * np.sin(a)
            z = 0.025 + 0.122 * np.cos(a) + 0.004 * fan
            y = np.zeros_like(x)
            x[:, :7] *= np.cos(b)
            z[:, :7] = 0.026 + (z[:, :7] - 0.026) * np.cos(b)
            y[:, :7] = 1.605 + (
                0.107 + (style["crown"] - 0.018) + 0.002 * fan
            ) * np.sin(b)
            if mantle:
                x[:, 4:7] = side * (0.085 + 0.024 * s + 0.004 * fan) * [0.89, 1, 1]
                z[:, 4:7] = 0.022 + 0.075 * face**2 + 0.004 * fan
            y[:, 7:] = np.linspace(1.515, style["length"], 6) + (
                0.055 * (1 - s) + 0.010 * fan
            ) * np.linspace(0, 1, 6)
            x[:, 7:] = (
                side
                * (
                    (0.097 + 0.004 * s if mantle else 0.10 * np.sin(theta))
                    + 0.004 * fan
                )
                * [0.96, 1.04, 1.1, 1.065, 1.0, 0.85]
            )
            z[:, 7:] = (
                -0.097
                - 0.013 * s
                + 0.004 * fan
                + np.array([0.048, 0.01, 0.004, -0.005, -0.011, -0.012])
            )
            if mantle:
                z[:, 7:8] = -0.05 + 0.114 * face
        path = np.stack([x, y, z], axis=-1)
        path[:, 0] = root[:, 0]
        path[:, 1:-1] = 0.18 * path[:, :-2] + 0.64 * path[:, 1:-1] + 0.18 * path[:, 2:]
        count_per = 5 if name == "Flyaway" else 9
        paths = (
            path[:, None]
            + rng.normal(0, 0.0021, (count, count_per, 1, 3))
            * np.linspace(0, 1, 13)[None, None, :, None] ** 0.4
        )
        strands(
            name,
            paths,
            np.full(count, 0.72 if name == "Flyaway" else 1.0),
            name == "Flyaway",
        )


def follow(p, name, index, center, edge):
    x, y, z = p
    if name == "Fringe":
        # 前髪の内側の数束は上の生え際に寄せ、斜めから額の地肌が抜けるのを防ぐ。
        if index % 5 == 1 and x < -0.014:
            y += 0.012 * ease((abs(x) - 0.014) / 0.024) * ease((1.681 - y) / 0.05)
        p[1] = max(
            y, 1.609 + 0.004 * np.sin(2.5 * index) - 0.55 * max(abs(x) - 0.048, 0)
        )
        # 斜めから見てもこめかみの薄い層が束から離れすぎないようにする。
        p[2] -= 0.010 * ease((abs(x) - 0.039) / 0.023)
        p[2] -= 0.007 * ease((y - 1.654) / 0.037)
        return {"head": 1}
    # 耳の前側は横へ、後ろ側は背面へ。肩に掛かる前に襟足から離す。
    # 分け目の両脇で短い下毛と長い束が接するよう、頭頂を丸める。
    p[1] += 0.006 * ease((y - 1.671) / 0.038) * (1.0 - ease(abs(x) / 0.043))
    if name == "Mantle":
        # 耳の前から後ろへ連続する弧を作る。外側だけに寄せると正面に隙間が残る。
        cap = ease((1.66 - y) / 0.045) * ease((y - 1.414) / 0.102)
        a = (index * 0.618033989 % 1) * 3.39 - 0.22
        sign = np.sign(center[0])
        p[0] += (
            sign
            * (
                0.068
                + 0.034 * np.sin(a)
                + 0.003 * np.sin(index)
                + 0.010 * edge * np.cos(a)
            )
            - x
        ) * cap
        p[2] += (
            0.023
            + 0.080 * np.cos(a)
            + 0.004 * np.cos(3 * index)
            - 0.012 * edge * np.sin(a)
            - z
        ) * cap
    # 耳の下まで下毛を保ち、肩へ向けて弧を描く。背中では板を同一平面に潰さない。
    flow = ease((1.545 - y) / 0.15)
    layer = 0.010 * (np.cos(3 * index) + 1)
    back = -0.090 - 0.037 * ease((1.46 - y) / 0.131) - layer
    p[2] += (back - p[2]) * flow
    # 散らした表層の下で、内側の束だけ幅方向を均等にする。
    if name == "Drape" and index % 2 == 0:
        a = np.sign(x) * (index * 0.618033989 % 1)
        center = np.array([center[0] * 0.59 + 0.041 * a, *center[1:]])
    # 顎の高さで両脇の髪をすこし内側に振り、耳の後ろに流す。
    neck = ease((1.55 - y) / 0.052) * ease((y - 1.391) / 0.099)
    p[0] *= 1 - 0.057 * neck
    p[2] += neck * (-0.022 - p[2]) * 0.33
    if y < 1.54:
        # 毛先の向きが後ろから見て線になるのを避ける。
        spread = ease((1.54 - y) / 0.077)
        p[0] += (center[0] + edge * 0.012 - p[0]) * spread
        p[2] -= 0.009 * edge * np.sin(index) * spread
    if y < 1.45:
        ceiling = -0.031 - 0.068 * ease((1.45 - y) / 0.064)
        p[2] = min(p[2], ceiling)
    if name == "Mantle" and index % 4 == 0:
        # 首筋に沿う内層を加え、背面へ回る束の角をほぐす。
        tip = ease((1.529 - y) / 0.08)
        p[0] *= 1 - 0.16 * tip
        p[2] -= 0.009 * tip
    return blend("spine_03", "head", ease((y - 1.422) / 0.109))


def fringe(vertices, tiles, tree):
    """眉から浮いて見えないよう転写後の額とこめかみに沿わせる。"""
    for i, tile in enumerate(tiles):
        if tile[-1] != "Fringe":
            continue
        depth = 0.006 + 0.005 * (0.5 + 0.5 * np.cos(i))
        for p in vertices[i * 39 : (i + 1) * 39]:
            x, y, _ = p
            if y >= 1.69:
                continue
            lateral = min(1.0, abs(x) / 0.067)
            a = np.sign(x) * lateral * 0.69
            axis = np.array([np.sin(a), 0.0, np.cos(a)])
            hit = tree.ray_cast(p + 0.115 * axis, -axis)[0]
            if hit:
                delta = (np.asarray(hit) - p) @ axis
                blend = ease((1.69 - y) / 0.045)
                p += blend * np.clip(delta + depth, -0.039, 0.017) * axis
