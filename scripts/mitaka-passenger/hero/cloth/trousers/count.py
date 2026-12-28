# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算したズボンを 1 本ごとに検査し、外れたものを挙げる。挙がったものだけを draw.py で見る。

    uv run count.py <計算の名前>...

靴との交差は、画面に出るズボンと靴の形で数える。深さは、靴の外の面だけを残した当たり判定の形で測り、
1 mm より深く入った頂点を数える。布の入れ違いは、計算に使う粗い布で数える。
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envelope
import pose
from check import flat, library, pierce
from measure import loop, signed
from run import SET, garment

EVERY = 3
# 値の名前、上限。None は比べるための値で、上限を置かない。
# 裾まわり、糸の伸び、入れ違い、逆を向く頂点は、問題の無かった収録の最悪の値より少し上に置く
LIMIT = {
    "膝の左右の幅 15 度まで曲げた脚 mm": 160,
    "膝の左右の幅 45 度から曲げた脚 mm": 175,
    "裾まわり 広いほうの脚 %": 125,
    "裾まわり 狭いほうの脚 %（100 からの縮み）": 4,
    "縦横の糸 1.15 倍より伸びた本数": 500,
    "靴と靴下に 1 mm より深く入った裾の頂点 個": 5,
    "靴と靴下に入った深さ mm": 6,
    "靴、靴下と布の交差 組": 20,
    "入れ違い 左右の脚": 70,
    "入れ違い 股をまたぐ面や辺": None,
    "入れ違い 同じ脚": 90,
    "骨だけの形と逆を向く頂点": 130,
    "膝の裏の折れ角 上位 1% 度": None,
    "膝の裏の折れ角 最大 度": None,
}
size = lambda p, e: np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
unit = lambda n: n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)


def sides(t):
    return flat(np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0), np.int32)


def faces(p, t):
    return np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])


def normals(p, t):
    n, c = np.zeros_like(p), faces(p, t)
    for k in range(3):
        np.add.at(n, t[:, k], c)
    return unit(n)


def swaps(rest, e, t, P):
    """入れ違いの組の数を、(左右の脚, 股をまたぐ面や辺, 同じ脚) に分ける"""
    a, b = (rest[e[P[:, 0]], 0] > 0).mean(1), (rest[t[P[:, 1]], 0] > 0).mean(1)
    whole = ((a == 0) | (a == 1)) & ((b == 0) | (b == 1))
    return [int(k.sum()) for k in (whole & (a != b), ~whole, whole & (a == b))]


def inside(x, skins, near=0.08):
    """面の内側へ入った深さ（mm）。skins は (頂点, 面) の並び"""
    deep = np.zeros(len(x))
    for v, f in skins:
        on = np.nonzero(((x > v.min(0) - near) & (x < v.max(0) + near)).all(1))[0]
        if len(on):
            deep[on] = np.maximum(deep[on], -signed(x[on], v, f) * 1000)
    return deep


def knees(rest, x, R, T):
    """膝の上下 6 cm の、布の左右の幅のいちばん大きい値（mm）を、(15 度まで, 45 度から) 曲げた脚に分ける。無ければ nan"""
    out = [np.nan, np.nan]
    for s, on in (("l", rest[:, 0] > 0), ("r", rest[:, 0] <= 0)):
        k = [pose.NAMES.index(f"{b}_{s}") for b in ("thigh", "calf", "foot")]
        hip, knee, foot = (R[i] @ pose.REST[i] + T[i] for i in k)
        up, down = unit(hip - knee), unit(knee - foot)
        bend = np.degrees(np.arccos(np.clip(up @ down, -1, 1)))
        if 15 < bend < 45:
            continue
        n = unit(up + down)
        side = R[k[1]] @ [1, 0, 0]
        side = unit(side - n * (side @ n))
        p = x[on & (rest[:, 1] > 0.3) & (rest[:, 1] < 0.72)] - knee
        wide = max(np.ptp(p[np.abs(p @ n - h) < 0.01] @ side) for h in np.arange(-0.06, 0.061, 0.02))
        i = int(bend >= 45)
        out[i] = np.fmax(out[i], wide * 1000)
    return out


class Feet:
    """画面に出る形での、ズボンの裾と、靴と靴下の重なり"""

    def __init__(self, M):
        self.lib, self.M = library(), M
        self.low = np.nonzero(M["show"][:, 1] < 0.35)[0]
        new = np.full(len(M["show"]), -1)
        new[self.low] = np.arange(len(self.low))
        f = new[M["show_f"]]
        a = f[(f >= 0).all(1)]
        o, n = len(self.low), len(M["boot_v"])
        b = np.concatenate([M["boot_f"] + o, M["sock_f"] + o + n])
        self.tri = flat(np.concatenate([a, b]), np.int32)
        self.edge = np.concatenate([sides(a), sides(b)]).astype(np.int32)
        self.first = o

    def look(self, x, R, T):
        """表示用の頂点 x のうち、入った頂点の深さ（mm）と、交差の組の数"""
        M = self.M
        skin = {k: pose.skin(M[f"{k}_v"], M[f"{k}_w"], R[None], T[None])[0] for k in ("shoes", "boot", "sock")}
        deep = inside(x[self.low].astype(float), [(skin[k].astype(float), M[f"{k}_f"]) for k in ("shoes", "sock")])
        P = pierce(self.lib, np.concatenate([x[self.low], skin["boot"], skin["sock"]]), self.edge, self.tri, 60000)
        a, b = self.edge[P[:, 0], 0] < self.first, self.tri[P[:, 1], 0] < self.first
        return deep, int((a != b).sum())


def show(M, x, bone, R, T):
    """粗い布の位置 x から、画面に出る頂点の位置。bone は骨だけで動かした粗い布"""
    return envelope.dress(M, bone.astype(float), x.astype(float), R, T)


def measure(job):
    name, part, parts = job
    lib = library()
    S = np.load(pose.WORK / f"sim-{name}.npz")
    M = dict(np.load(pose.WORK / f"{S['mesh']}.npz"))
    x, rest, t = S["x"], M["rest"], flat(M["tris"], np.int32)
    look = np.unique(np.r_[np.arange(pose.LEAD, len(x), EVERY), len(x) - 1])[part::parts]
    g = garment(M, SET | json.loads(str(S["options"])))
    spring = ~g["bias"] & (g["w"][g["edge"]] > 0).any(1)
    spring, long = g["edge"][spring], g["length"][spring]
    e, hinge = sides(t), g["hinge"]
    hem = loop(M["quads"], rest[:, 1] < 0.2)
    hems = [hem[(rest[hem[:, 0], 0] > 0) == k] for k in (False, True)]
    mid = rest[hinge[:, :2]].mean(1)
    knee = hinge[(mid[:, 1] > 0.36) & (mid[:, 1] < 0.6) & (mid[:, 2] < np.median(rest[:, 2]))]
    feet, rows = Feet(M), []
    for f in look:
        R, T, p = S["R"][f], S["T"][f], x[f].astype(float)
        bone = pose.skin(M["v"], M["w"], R[None], T[None])[0].astype(float)
        P = pierce(lib, x[f], e, t)
        around = [100 * size(p, h).sum() / size(rest, h).sum() for h in hems]
        deep, cross = feet.look(show(M, p, bone, R, T), R, T)
        # hinge は (辺の 2 頂点, 向かいの 2 頂点)
        A, B, C, D = (p[knee[:, k]] for k in range(4))
        turn = (unit(np.cross(B - A, C - A)) * unit(np.cross(D - A, B - A))).sum(1)
        fold = np.degrees(np.arccos(np.clip(turn, -1, 1)))
        rows.append(
            [
                *knees(rest, p, R, T),
                max(around),
                100 - min(around),
                (size(p, spring) / long > 1.15).sum(),
                (deep > 1).sum(),
                deep.max(),
                cross,
                *swaps(rest, e, t, P),
                ((normals(p, t) * normals(bone, t)).sum(1) < 0).sum(),
                np.percentile(fold, 99),
                fold.max(),
            ]
        )
    return look, np.array(rows, float).reshape(-1, len(LIMIT))


if __name__ == "__main__":
    library()
    bad, names, parts = [], sys.argv[1:], 6
    with ProcessPoolExecutor(6) as pool:
        found = list(pool.map(measure, [(n, k, parts) for n in names for k in range(parts)]))
    for i, name in enumerate(names):
        look, rows = (np.concatenate(a) for a in zip(*found[i * parts : (i + 1) * parts]))
        print(f"\n{name}: {len(look)} コマを検査")
        for k, (label, top) in enumerate(LIMIT.items()):
            on = np.isfinite(rows[:, k])
            if not on.any():
                continue
            v, at = rows[on, k], look[on][rows[on, k].argmax()]
            over = top is not None and v.max() > top
            bad += [f"{name}: {label} {v.max():.1f}（{at} コマ目）"] if over else []
            print(f"  {'!!' if over else '  '} {label}: 平均 {v.mean():.2f}、最も悪いコマ {v.max():.2f}（{at} コマ目）")
    print("\n絵で見るもの" if bad else "\n外れたものはありません")
    print("\n".join(bad))
