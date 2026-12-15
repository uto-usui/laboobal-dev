"""MPFB コアの頂点番号を維持して、体型、関節、肌の重みを同時に調整する。"""

import gzip
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

TARGETS = {
    "macrodetails/asian-male-young": 0.86,
    "macrodetails/caucasian-male-young": 0.14,
    "macrodetails/universal-male-young-minmuscle-averageweight": 0.15,
    "head/head-oval": 0.16,
    "chin/chin-width-incr": 0.18,
    "chin/chin-height-decr": 0.08,
    "head/head-age-incr": 0.13,
}

# 首から上の造形が身長の正規化を通じて指や背骨の長さに波及しないよう、
# 基準体の関節を確定した後で、表面だけに差分を反映する。
PORTRAIT = {
    "head/head-oval": -0.16,
    "chin/chin-height-decr": -0.08,
    "head/head-rectangular": 0.29,
    "chin/chin-width-incr": 0.29,
    "chin/chin-height-incr": 0.16,
    "head/head-age-incr": 0.35,
    "chin/chin-prominent-incr": 0.26,
    "nose/nose-flaring-incr": 0.22,
    "nose/nose-volume-incr": 0.15,
    "neck/neck-scale-horiz-incr": 0.30,
    "neck/neck-scale-depth-incr": 0.18,
    **{f"cheek/{side}-cheek-bones-incr": 0.37 for side in "lr"},
    **{f"cheek/{side}-cheek-volume-decr": 0.32 for side in "lr"},
    **{f"eyes/{side}-eye-bag-incr": 0.19 for side in "lr"},
}


def load(folder, female=0):
    root = Path(folder) / "core/src/mpfb/data"
    vertices, faces, groups = [], [], defaultdict(set)
    for line in (root / "3dobjs/base.obj").read_text().splitlines():
        if line.startswith("v "):
            vertices.append(list(map(float, line.split()[1:])))
        if line.startswith("g "):
            name = line.split()[1]
        if line.startswith("f "):
            face = [int(v.split("/")[0]) - 1 for v in line.split()[1:]]
            groups[name].update(face)
            if name == "body":
                faces.append(face)
    points = np.array(vertices)

    def apply_targets(targets, scale):
        for target, strength in targets.items():
            with gzip.open(root / f"targets/{target}.target.gz") as f:
                data = np.loadtxt(f)
                points[data[:, 0].astype(int)] += scale * strength * data[:, 1:]

    apply_targets(TARGETS, 1)
    body = points[list(groups["body"])]
    points[:, 1] -= body[:, 1].min()
    scale = 1.676 / np.ptp(body[:, 1])
    points *= scale
    points[:, 1] += 0.022
    joint = {
        k[6:]: points[list(ids)].mean(axis=0)
        for k, ids in groups.items()
        if k.startswith("joint-")
    }
    # 関節の基準は共通に保ち、同じ頂点番号の男女の体型を足元と身長で合わせて混ぜる。
    # 目の位置を使う顔は後の FLAME 転写で決めるので、首で変位を徐々に戻す。
    if female:
        original = points.copy()
        points[:] = vertices
        apply_targets(
            {
                "macrodetails/asian-female-young": 0.86,
                "macrodetails/caucasian-female-young": 0.14,
                "macrodetails/universal-female-young-minmuscle-averageweight": 0.15,
            },
            1,
        )
        body = points[list(groups["body"])]
        points[:, 1] -= body[:, 1].min()
        points *= 1.676 / np.ptp(body[:, 1])
        points[:, 1] += 0.022
        weight = female * np.clip((1.465 - original[:, 1]) / 0.09, 0, 1)
        points[:] = original + (points - original) * weight[:, None]
    apply_targets(PORTRAIT, scale)
    weights = defaultdict(dict)
    for name, pairs in json.loads(
        (root / "rigs/standard/weights.game_engine.json").read_text()
    )["weights"].items():
        for i, w in pairs:
            weights[i][name] = w
    return points, faces, joint, weights


def fit(folder, female=0):
    from mathutils import Vector

    p, faces, joints, weights = load(folder, female)
    rig = {}

    def bone(name, parent, point):
        rig[name] = (parent, np.array(point))

    bone("pelvis", None, (0, 0.904, 0))
    for i, name in enumerate(["spine_01", "spine_02", "spine_03", "neck_01", "head"]):
        bone(
            name,
            list(rig)[-1],
            joints[["spine-4", "spine-3", "spine-2", "neck", "head"][i]],
        )
    for side, s in [("l", 1), ("r", -1)]:

        def limb(name, parent, point, side=side):
            bone(
                name + "_" + side,
                parent if parent in rig else parent + "_" + side,
                point,
            )

        limb("thigh", "pelvis", (0.094 * s, 0.904, 0))
        limb("calf", "thigh", (0.087 * s, 0.491, 0.022))
        limb("foot", "calf", (0.087 * s, 0.078, 0))
        limb("ball", "foot", (0.087 * s, 0, 0.12))
        shoulder = np.array([0.169 * s, 1.36, 0.011])
        elbow = np.array([0.201 * s, 1.077, -0.029])
        wrist = np.array([0.211 * s, 0.832, 0.034])
        limb("clavicle", "spine_03", (0.033 * s, 1.409, 0.016))
        limb("upperarm", "clavicle", shoulder)
        limb("upperarm_twist", "upperarm", (shoulder + elbow) * 0.5)
        limb("lowerarm", "upperarm", elbow)
        limb("lowerarm_twist", "lowerarm", (elbow + wrist) * 0.5)
        limb("hand", "lowerarm", wrist)
        a, b, c = [joints[side + "-" + k] for k in ["shoulder", "elbow", "hand"]]

        def align(u, v):
            return np.array(Vector(u).rotation_difference(Vector(v)).to_matrix())

        hand = align(joints[side + "-finger-3-1"] - c, [0.005 * s, -0.097, 0.011])
        for n, finger in enumerate(["thumb", "index", "middle", "ring", "pinky"], 1):
            parent = "hand"
            for k in range(1, 4):
                pos = joints[f"{side}-finger-{n}-{k}"]
                name = f"{finger}_0{k}"
                limb(name, parent, wrist + hand @ (pos - c))
                parent = name
        # 手首までの曲がりを頂点ごとに混ぜる。指の曲げは手首の変換を引き継ぐ。
        upper = align(b - a, elbow - shoulder)
        lower = align(c - b, wrist - elbow)
        for i, v in enumerate(p):
            if s * v[0] < 0.105 or v[1] < 0.69:
                continue
            w = weights.get(i, {})
            fractions = [
                sum(
                    value
                    for k, value in w.items()
                    if k.startswith(prefix) and k.endswith("_" + side)
                )
                for prefix in [
                    "upperarm",
                    "lowerarm",
                    ("hand", "thumb", "index", "middle", "ring", "pinky"),
                ]
            ]
            if sum(fractions) > 0:
                u, l, h = fractions
                p[i] = (
                    (1 - u - l - h) * v
                    + u * (shoulder + upper @ (v - a))
                    + l * (elbow + lower @ (v - b))
                    + h * (wrist + hand @ (v - c))
                )
    return p, faces, weights, rig
