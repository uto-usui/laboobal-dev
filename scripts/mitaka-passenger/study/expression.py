"""表情付き FLAME の両口角と唇の中央を、口の裏の面まで同じ変換で移す。"""

import numpy as np
from study.transfer import ply, ramp, read


def mouth_transfer(points, folder, transform, anchors, width=1):
    (key,) = [k for k, v in read(folder / "views.json").items() if v == "front"]
    posed, _ = ply(folder / f"posed_{key}.ply")
    scale, *offset = transform
    source = points[anchors["skin"]]
    target = posed[anchors["flame"]] * scale + offset
    if (
        len(source) != 3
        or np.any(np.diff(source[:, 0]) <= 0)
        or np.max(np.linalg.norm(target - source, axis=1)) > 0.02
    ):
        raise ValueError("口角と唇の中央の対応を確認してください")
    # 口角の幅だけを合わせ、合わせ目と口角の高さは保つ。
    target[:, 0] = target[1, 0] + width * (target[:, 0] - target[1, 0])
    # 転写先の口腔の厚みは FLAME と異なる。前後は接触面のちょうど中間に取る。
    target[:, 2] = (target[:, 2] + source[:, 2]) * 0.5

    # 口の隙間を保ったまま、唇の上下・内外で同じ重みを使う。
    # 鼻や下顎まで動かさないよう、口元を離れるほど変位を小さくする。
    def basis(v):
        dx = (v[:, None, 0] - source[:, 0]) / 0.019
        return np.exp(-dx * dx)

    weights = np.linalg.solve(basis(source), target - source)

    def apply(v):
        x, y, z = v.T
        amount = ramp((z - 0.088) / 0.033) * ramp((0.061 - abs(x)) / 0.022)
        amount *= ramp((0.027 - abs(y - source[1, 1])) / 0.020)
        return v + amount[:, None] * (basis(v) @ weights)

    return apply


def lid_transfer(grid, folder, transform, profile):
    """転写で変わる眼窩の位置を、元のカメラに投影した上下の輪郭で拘束する。"""
    from study.projection import camera, project

    scale, *offset = transform
    (key,) = [k for k, v in read(folder / "views.json").items() if v == "front"]
    ref = profile["reference"]
    centers = np.array([ref["front"][k] for k in ("iris_r", "iris_l")]) + [
        ref["left"][0],
        ref["top"],
    ]
    dx, dy = (centers[1] - centers[0]) / 62
    box = np.asarray(profile["crops"]["front"])
    crop = read(folder / "crop.json")

    def screen(v):
        q, cam = camera(folder, key, None, (v - offset) / scale)
        return project(q, cam, crop, box, 1024)

    samples = []
    expected = []
    for i, side in enumerate(("right", "left")):
        sign = 2 * i - 1
        spec = profile["eyes"][side]
        for edge, row, ids in [("upper", 26, [0, 2, 4, 6, 8]), ("lower", 0, [2, 4, 6])]:
            xy = np.asarray(spec[edge])[ids]
            t = (xy[:, 0] - spec[edge][0][0]) / (spec[edge][-1][0] - spec[edge][0][0])
            samples.append(grid[i, np.rint(86 * t).astype(int), row])
            expected.append(
                centers[i]
                + (xy - [31, 0]) @ np.array([[sign * dx, sign * dy], [dy, -dx]])
            )
    source = np.vstack(samples)
    # 正面の曲線は厚みを拘束しない。斜めの両目の目頭と目尻から眼窩の奥行きを決める。
    (angle,) = [
        k for k, v in read(folder / "views.json").items() if v == "three_quarter"
    ]

    def oblique(v):
        q, cam = camera(folder, angle, None, (v - offset) / scale)
        return project(q, cam, crop, np.array([0, 0, 1024, 1024]), 1024)

    error = np.vstack(expected) - screen(source)
    jacobian = np.stack(
        [
            (screen(source + vec) - screen(source)) * 1000
            for vec in np.eye(3)[:2] * 0.001
        ],
        axis=2,
    )
    shift = np.linalg.solve(jacobian, error[:, :, None])[:, :, 0]

    estimate = source.copy()
    estimate[:, :2] += shift
    endpoints = np.array([0, 4, 8, 12])
    outer = estimate[endpoints]
    derivative = (oblique(outer + [0, 0, 0.001]) - oblique(outer))[:, 0]
    residual = np.asarray(profile["fit"]["oblique_corners"]) - oblique(outer)[:, 0]
    # 角度が浅い資料からの推定誤差と、左右で異なる表情を抑える。
    dz = residual * derivative / (derivative**2 + 2.0)
    # 奥の目尻は輪郭に隠れるため、見えている側の目ほど強く寄せない。
    widths = np.abs(
        np.diff(np.asarray(profile["fit"]["oblique_corners"]).reshape(2, 2), axis=1)
    )
    dz *= np.repeat(np.where(widths < widths.max() * 0.8, 0.16, 1), 2)
    span = (np.abs(source[:, 0]) - 0.018) / 0.028
    adjustment = np.concatenate(
        [
            np.interp(part, [0, 1], np.clip(row, -0.0028, 0.0028))
            for part, row in zip(
                np.split(span, 2), dz.reshape(2, 2) * 0.001, strict=True
            )
        ]
    )
    shift = np.column_stack((shift, adjustment))

    def basis(v):
        q = v / np.array([0.008, 0.009, 0.024])
        a = source / np.array([0.008, 0.009, 0.024])
        return np.exp(-0.5 * ((q * q).sum(1)[:, None] + (a * a).sum(1) - 2 * q @ a.T))

    # 眼球と肌、まつ毛に同じ変位を与える。端点の検出の揺れは広げない。
    weights = np.linalg.solve(basis(source) + np.eye(len(source)) * 0.87, shift)

    def apply(v):
        v = v.copy()
        use = (v[:, 1] > 1.55) & (v[:, 1] < 1.62) & (v[:, 2] > 0.075)
        v[use] += basis(v[use]) @ weights
        return v

    return apply
