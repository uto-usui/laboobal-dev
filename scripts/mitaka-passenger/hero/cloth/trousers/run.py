# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""収録に合わせてズボンの布を計算する。計算そのものは、上着と同じ ../solve.c を使う。

    uv run run.py <布の名前> <出力の名前>='<設定の JSON>' ...

設定: clip, mirrored, start, end, rate（pose.take の引数）と、下の SET を上書きする値。並べた計算は同時に走る。
"""

import ctypes
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pose
from simulate import Info, ease, library, room

SET = dict(
    substeps=15,
    # 1 平方メートルの重さ（kg）。綿のツイル
    weight=0.30,
    # 柔らかさ（m/N）。縦横の糸、斜め、縮む向き
    stretch=1e-4,
    shear=3e-3,
    squash=1e-3,
    # 曲げの強さ（N·m）
    bend=7e-5,
    drag=0.8,
    viscosity=6.0,
    friction=0.25,
    thickness=0.004,
    gap=0.003,
    # 靴と靴下から離しておく距離（m）。再生では足を床に留めるので、足首の向きが計算から最大 20 度ずれる
    shoe=0.012,
    untangle=0.0004,
    # 布を余らせる割合。trouser_drape.py と同じ
    grow=0.024,
    # この高さ（m）より上は骨に固定し、下へ向けて自由にする。上着の裾は 0.65〜0.71 m まで届く
    fixed=0.72,
    free=0.60,
    # 固定した所のすぐ下で骨へ引く強さ（N/m）
    pin=40.0,
    # 向かい合う脚が食い込むコマで、脚の当たり判定を引っ込める上限（m）
    apart=0.03,
    gravity=9.81,
)
HIT = "legs", "sock", "shoes"


def layers(M):
    """solve.c の layer と hit_layer。左脚を腕、左脚の布を袖として渡すと、左右の布の表どうしが向き合うように保たれる"""
    r = M["rest"]
    left = r[:, 0] > 0
    out = np.where(left & (r[:, 1] < 0.62), 3, np.where(left, 2, 0)).astype(np.int32)
    hit = [M[f"{k}_v"][M[f"{k}_f"]][:, :, 0].mean(1) > 0 for k in HIT]
    return out, np.concatenate(hit).astype(np.int32)


def apart(x, f, side, legs, need, most, every=3):
    """両脚が近すぎるコマで、脚の当たり判定（先頭の legs 個の頂点）を引っ込め、間に布が 2 枚入る距離を空ける

    need は、向かい合う相手が脚のときと、靴か靴下のときの距離。
    収録には、交差する脚が互いに食い込むコマがある。そのままでは布の入る所が無く、左右の布が入れ違う。
    靴と靴下は画面に出るので動かさない。
    """
    group = [np.unique(f[side == k]) for k in (0, 1)]
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    n = np.maximum(np.bincount(e.ravel(), minlength=x.shape[1]), 1)
    look = np.unique(np.r_[np.arange(0, len(x), every), len(x) - 1])
    push = np.zeros((len(look), x.shape[1]), np.float32)

    def outward(p):
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        N = np.zeros_like(p)
        for k in range(3):
            np.add.at(N, f[:, k], c)
        return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

    for i, at in enumerate(look):
        p = x[at].astype(float)
        N, r = outward(p), np.zeros(len(p))
        for a, b in (group, group[::-1]):
            a = a[a < legs]
            _, near = cKDTree(p[b]).query(p[a], k=16)
            near = b[near]
            d = p[a][:, None] - p[near]
            along = (d * N[near]).sum(2)
            slip = np.linalg.norm(d - along[..., None] * N[near], axis=2)
            ok = ((N[a][:, None] * N[near]).sum(2) < -0.3) & (slip < 0.02) & (along > -0.05)
            # 相手も脚なら半分ずつ引っ込める
            lack = np.where(ok, np.where(near < legs, (need[0] - along) / 2, need[1] - along), 0)
            r[a] = np.clip(lack.max(1), 0, most)
        for _ in range(6):
            total = np.bincount(e[:, 0], r[e[:, 1]], len(r)) + np.bincount(e[:, 1], r[e[:, 0]], len(r))
            r = np.maximum(r, total / n)
        push[i] = r
    if not push.any():
        return x
    # 前後のコマになじませる
    push = gaussian_filter1d(maximum_filter1d(push, 7, axis=0), 1.5, axis=0)
    out = x.copy()
    for at in range(len(x)):
        k = min(np.searchsorted(look, at, "right") - 1, len(look) - 2)
        t = (at - look[k]) / (look[k + 1] - look[k])
        r = push[k] * (1 - t) + push[k + 1] * t
        r[legs:] = 0
        if r.any():
            out[at] -= outward(x[at].astype(float)) * r[:, None]
    return np.ascontiguousarray(out, np.float32)


def spaces(hit, tri, layer, legs, opt):
    """体から布を離しておく距離（コマ、頂点）。向かい合う面の隙間は両側で等分し、脚と靴それぞれの上限で切る"""
    full = np.where(np.arange(hit.shape[1]) < legs, opt["thickness"], opt["shoe"])
    # room は助走の初めの 30 コマに 10 mm を引く。上限で切る前に戻し、離す距離に比例した量を引き直す
    late = 0.01 * (1 - ease(np.arange(len(hit)) / 30))[:, None]
    out = np.minimum(room(hit, tri, layer, max(opt["shoe"], opt["thickness"]), opt["gap"]) + late, full)
    return np.ascontiguousarray(out - late * full / opt["thickness"], np.float32)


def garment(M, opt):
    """ばねと重さ。並びは solve.c の引数と同じ"""
    r, V = M["rest"].astype(float), len(M["rest"])
    scale = 1 + opt["grow"] * M["grow"] * (1 - 0.6 * M["hem"])
    side, cross = set(), set()
    for q in M["quads"].tolist():
        q = [i for i in q if i >= 0]
        side |= {(min(a, b), max(a, b)) for a, b in zip(q, q[1:] + q[:1])}
        if len(q) == 4:
            cross |= {(min(q[0], q[2]), max(q[0], q[2])), (min(q[1], q[3]), max(q[1], q[3]))}
    e = np.array(sorted(side) + sorted(cross), np.int32)
    bias = np.arange(len(e)) >= len(side)
    L = np.linalg.norm(r[e[:, 0]] - r[e[:, 1]], axis=1) * scale[e].mean(1)
    # 股は、配布中の形が裁断より伸びている。裁断の長さで引くと、固定した所とのあいだが張り続ける
    v, high = M["v"].astype(float), r[e, 1].mean(1)
    L = np.maximum(L, np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) * ease((high - 0.56) / 0.06))
    order = np.random.default_rng(1).permutation(len(e))
    t = M["tris"].astype(np.int32)
    A = np.linalg.norm(np.cross(r[t[:, 1]] - r[t[:, 0]], r[t[:, 2]] - r[t[:, 0]]), axis=1) / 2
    area = np.zeros(V)
    for k in range(3):
        np.add.at(area, t[:, k], A / 3)
    # 裾は折り返しで 3 枚、ポケットの所は袋とふたで 3 枚重なる
    layer = 1 + 2 * np.maximum(M["hem"], 0.7 * M["pocket"])
    w = 1 / (area * opt["weight"] * layer)
    w[r[:, 1] >= opt["fixed"]] = 0
    # 曲げ: 隣り合う三角形の 4 頂点。平らなときに 0 になる
    edge = {}
    for k, f in enumerate(t.tolist()):
        for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            edge.setdefault((min(f[a], f[b]), max(f[a], f[b])), []).append((f[c], k))
    H = np.array([(a, b, o[0][0], o[1][0], o[0][1], o[1][1]) for (a, b), o in edge.items() if len(o) == 2])
    p = [r[H[:, k]] for k in range(4)]
    cot = lambda u, v: (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9)
    c03, c04 = cot(p[1] - p[0], p[2] - p[0]), cot(p[1] - p[0], p[3] - p[0])
    c01, c02 = cot(p[0] - p[1], p[2] - p[1]), cot(p[0] - p[1], p[3] - p[1])
    K = np.stack([c01 + c02, c03 + c04, -(c01 + c03), -(c02 + c04)], 1)
    B = opt["bend"] * layer[H[:, :4]].mean(1) ** 2
    hold = ease((r[:, 1] - opt["free"]) / (opt["fixed"] - opt["free"]))
    k = opt["pin"] * hold**2 * area / area.mean()
    f32 = lambda a: np.ascontiguousarray(a, np.float32)
    return dict(
        w=f32(w),
        edge=np.ascontiguousarray(e[order]),
        bias=bias[order],
        length=f32(L[order]),
        stretch=f32(np.where(bias, opt["shear"], opt["stretch"])[order]),
        squash=f32(np.where(bias, opt["shear"], opt["squash"])[order]),
        hinge=np.ascontiguousarray(H[:, :4].astype(np.int32)),
        bend=f32(K),
        soft=f32((A[H[:, 4]] + A[H[:, 5]]) / (3 * B)),
        tri=np.ascontiguousarray(t),
        area=f32(area),
        rest=f32(r),
        hold=f32(np.where(hold > 0.01, 1 / np.maximum(k, 1e-9), 0)),
    )


def run(lib, mesh, name, given):
    opt = SET | given
    M = dict(np.load(pose.WORK / f"{mesh}.npz"))
    poses, at = pose.take(
        opt.get("clip", "bind"), opt.get("mirrored", False), opt.get("start", 0.0), opt.get("end"), opt.get("rate", 1.0)
    )
    R, T = pose.world(poses)
    g = garment(M, opt)
    goal = np.ascontiguousarray(pose.skin(M["v"], M["w"], R, T))
    hit = np.ascontiguousarray(np.concatenate([pose.skin(M[f"{k}_v"], M[f"{k}_w"], R, T) for k in HIT], 1))
    first = np.cumsum([0] + [len(M[f"{k}_v"]) for k in HIT])
    hit_tri = np.ascontiguousarray(np.concatenate([M[f"{k}_f"] + n for k, n in zip(HIT, first)]).astype(np.int32))
    layer, hit_layer = layers(M)
    if opt["apart"]:
        need = [opt["thickness"] + opt["gap"] + opt[k] for k in ("thickness", "shoe")]
        hit = apart(hit, hit_tri, hit_layer, len(M["legs_v"]), need, opt["apart"])
    space = spaces(hit, hit_tri, hit_layer, first[1], opt)
    info = Info(
        len(M["v"]), len(g["edge"]), len(g["hinge"]), len(g["tri"]), len(at), hit.shape[1], len(hit_tri), opt["substeps"],
        1 / pose.FPS, *(opt[k] for k in "gravity drag viscosity friction thickness gap untangle".split()),
    )  # fmt: skip
    x = goal[0].copy()
    out = np.empty((len(at), len(x), 3), np.float32)
    ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    keys = "w edge length stretch squash hinge bend soft tri area rest".split()
    t0, wall = time.thread_time(), time.time()
    bad = lib.solve(
        ctypes.byref(info), ptr(x), *(ptr(g[k]) for k in keys), ptr(layer), ptr(g["hold"]), ptr(goal), ptr(hit_tri),
        ptr(hit_layer), ptr(hit), ptr(space), ptr(out),
    )  # fmt: skip
    sec, wall = time.thread_time() - t0, time.time() - wall
    if bad:
        raise SystemExit(f"{name}: {bad} コマ目で発散")
    np.savez(pose.WORK / f"sim-{name}.npz", x=out, at=at, R=R, T=T, mesh=mesh, seconds=sec, options=json.dumps(opt))
    return f"{name}: {len(at)} コマ、CPU {sec:.1f} 秒（{len(at) / sec:.1f} コマ/秒）、実時間 {wall:.1f} 秒"


if __name__ == "__main__":
    mesh, *jobs = sys.argv[1:]
    lib = library()
    lib.solve.restype = ctypes.c_int
    jobs = [j.partition("=") for j in jobs]
    with ThreadPoolExecutor(6) as pool:
        for line in pool.map(lambda j: run(lib, mesh, j[0], json.loads(j[2] or "{}")), jobs):
            print(line, flush=True)
