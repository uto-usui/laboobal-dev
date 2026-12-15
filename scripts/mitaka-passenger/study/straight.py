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
                * 0.057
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
                + (0.036 * (s - 0.52) + 0.002 * fan) * np.linspace(0, 1, 13)
                - short * 0.049 * np.linspace(0, 1, 13) ** 3
            )
            z = (
                np.where(
                    short,
                    np.array(
                        [0, 85, 99, 112, 123, 129, 129, 125, 121, 112, 104, 88, 69]
                    ),
                    np.array(
                        [0, 90, 108, 123, 139, 150, 155, 157, 157, 153, 146, 132, 112]
                    ),
                )
                * 0.001
                + 0.004 * fan
            )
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
            b = np.array([1.45, 1.27, 1.04, 0.74, 0.38, 0.07, -0.23])
            r = 0.097 + 0.006 * fan + (0.009 if name == "Flyaway" else 0)
            x = side * r * np.sin(a)
            z = 0.025 + 0.122 * np.cos(a) + 0.004 * fan
            y = np.zeros_like(x)
            x[:, :7] *= np.cos(b)
            z[:, :7] = 0.026 + (z[:, :7] - 0.026) * np.cos(b)
            y[:, :7] = 1.605 + (0.107 + 0.003 * fan) * np.sin(b)
            if mantle:
                x[:, 4:7] = side * (0.085 + 0.024 * s + 0.004 * fan) * [0.89, 1, 1]
                z[:, 4:7] = 0.022 + 0.075 * face**2 + 0.004 * fan
            y[:, 7:] = np.linspace(1.515, style["length"], 6) + (
                0.046 * (1 - s) + 0.014 * fan
            ) * np.linspace(0, 1, 6)
            x[:, 7:] = (
                side
                * (
                    (0.091 + 0.016 * s if mantle else 0.10 * np.sin(theta))
                    + 0.004 * fan
                )
                * [1, 1.07, 1.12, 1.09, 1.04, 0.93]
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
        p[1] = max(y, 1.600 - 0.58 * max(abs(x) - 0.048, 0))
        return {"head": 1}
    # 耳の前側は横へ、後ろ側は背面へ。肩に掛かる前に襟足から離す。
    if name == "Mantle":
        # 耳の前から後ろへ連続する弧を作る。外側だけに寄せると正面に隙間が残る。
        cap = ease((1.66 - y) / 0.045) * ease((y - 1.443) / 0.056)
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
    p[2] -= max(0, p[2] + 0.106) * ease((1.508 - y) / 0.085)
    if y < 1.45:
        p[2] = min(p[2], -0.113 - 0.015 * ease((1.45 - y) / 0.13))
    return blend("spine_03", "head", ease((y - 1.422) / 0.109))
