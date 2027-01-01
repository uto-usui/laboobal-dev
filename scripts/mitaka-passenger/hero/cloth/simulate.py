# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""収録に合わせて布を計算する。solve.c を clang でコンパイルして使う。

    uv run simulate.py <布の名前> <出力の名前>='<設定の JSON>' ...

設定: clip, mirrored, start, end, rate（pose.take の引数）と、下の SET を上書きする値。並べた計算は同時に走る。
"""

import ctypes
import json
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pose

SET = dict(
    substeps=15,
    # 1 平方メートルの重さ（kg）。薄いナイロンの表地と裏地
    weight=0.26,
    # 柔らかさ（m/N）。縦横の糸、斜め、縮む向き
    stretch=1e-4,
    shear=4e-3,
    squash=2e-3,
    # 曲げの強さ（N·m）
    bend=2e-5,
    drag=0.8,
    viscosity=6.0,
    friction=0.15,
    thickness=0.004,
    gap=0.003,
    untangle=0.0004,
    grow=0.028,
    # 襟ぐりを骨へ引く強さ（N/m）
    pin=60.0,
    front=0.05,
    # フードを骨へ引く強さ。首まわりを 1 とした割合の平方根
    hood=0.2,
    gravity=9.81,
)


class Info(ctypes.Structure):
    _fields_ = [(k, ctypes.c_int) for k in "verts edges hinges tris frames hit_verts hit_tris substeps".split()] + [
        (k, ctypes.c_float) for k in "dt gravity drag viscosity friction thickness gap untangle".split()
    ]


def library():
    src = Path(__file__).with_name("solve.c")
    lib = pose.WORK / "solve.dylib"
    if not lib.exists() or lib.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["clang", "-O3", "-ffast-math", "-fno-finite-math-only", "-shared", "-o", lib, src], check=True)
    return ctypes.CDLL(str(lib))


HIT = "body", "tee", "pants"
ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))


def layers(M):
    """solve.c の layer と hit_layer"""
    r, J = M["rest"], int(M["jacket"])
    out = np.zeros(len(r), np.int32)
    arm = np.array([n.startswith(("upperarm", "lowerarm", "hand")) for n in pose.NAMES])
    on = M["w"][:, arm].sum(1)
    # 裁断した形の座標で、袖は中心から離れた側にある
    side = np.where(r[:, 1] > 1.17, abs(r[:, 0]) - (0.181 + (1.40 - r[:, 1]) * 0.035), abs(r[:, 0]) - 0.215)
    out[(side <= 0) & (r[:, 1] < 1.24)] = 1
    out[(side > 0) & (on > 0.5)] = 2
    out[(side > 0) & (abs(r[:, 0]) > 0.235)] = 3
    out[J:] = 4
    hit = (M["body_w"][:, arm].sum(1) > 0.6)[M["body_f"]].mean(1) > 0.5
    return out, np.r_[hit.astype(np.int32), np.zeros(len(M["tee_f"]), np.int32), np.full(len(M["pants_f"]), 2, np.int32)]


def room(x, f, layer, thickness, gap, every=3):
    """体から布を離しておく距離（コマ、頂点）。腕と胴が向かい合う所では、間に 2 枚の布が入るように隙間を分け合う"""
    out = np.full(x.shape[:2], thickness, np.float32)
    side = [np.unique(f[(layer == 1) == k]) for k in (False, True)]
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    n = np.bincount(e.ravel(), minlength=x.shape[1])
    look = np.unique(np.r_[np.arange(0, len(x), every), len(x) - 1])
    part = np.empty((len(look), x.shape[1]), np.float32)
    for i, at in enumerate(look):
        p = x[at].astype(float)
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        N = np.zeros_like(p)
        for k in range(3):
            np.add.at(N, f[:, k], c)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        r = np.full(len(p), thickness)
        for a, b in (side, side[::-1]):
            _, near = cKDTree(p[b]).query(p[a], k=16)
            near = b[near]
            d = p[a][:, None] - p[near]
            along = (d * N[near]).sum(2)
            slip = np.linalg.norm(d - along[..., None] * N[near], axis=2)
            ok = ((N[a][:, None] * N[near]).sum(2) < -0.3) & (slip < 0.02) & (along > -0.05)
            r[a] = np.minimum(r[a], (np.where(ok, along, 1).min(1) - gap) / 2)
        for _ in range(3):
            total = np.bincount(e[:, 0], r[e[:, 1]], len(r)) + np.bincount(e[:, 1], r[e[:, 0]], len(r))
            r = np.where(n > 0, np.minimum(r, 0.5 * r + 0.5 * total / np.maximum(n, 1)), r)
        part[i] = r
    for v in np.nonzero((part < thickness - 1e-6).any(0))[0]:
        out[:, v] = np.interp(np.arange(len(x)), look, part[:, v])
    # 初めの形は体に近すぎる所がある。一度に押し出すと布がすれ違うので、助走の間に離していく
    out -= 0.01 * (1 - ease(np.arange(len(x)) / 30))[:, None]
    return np.ascontiguousarray(out)


def garment(M, opt):
    """ばねと重さ。余らせる量と絞りは wardrobe の jacket_drape.py、hood.py と同じ割合"""
    r, J, V = M["rest"].astype(float), int(M["jacket"]), len(M["rest"])
    jacket = np.arange(V) < J
    grow = opt["grow"]
    mid = grow / (grow + 0.22)
    s = np.maximum.reduce(
        [M["g_hem"] * mid, M["g_cuff"] * 0.62, M["g_waist"] * 0.62, M["g_neck"] * mid * 0.9, M["g_front"] * mid * 0.8]
    )
    s = np.where(jacket, s, mid * np.maximum(M["h_stiff"] * 0.8, np.clip(M["h_root"] * 1.5, 0, 1)))
    scale = 1 + grow - s * (grow + 0.22)
    side, cross = set(), set()
    for q in M["quads"].tolist():
        q = [i for i in q if i >= 0]
        side |= {(min(a, b), max(a, b)) for a, b in zip(q, q[1:] + q[:1])}
        if len(q) == 4:
            cross |= {(min(q[0], q[2]), max(q[0], q[2])), (min(q[1], q[3]), max(q[1], q[3]))}
    e = np.array(sorted(side) + sorted(cross), np.int32)
    bias = np.arange(len(e)) >= len(side)
    L = np.linalg.norm(r[e[:, 0]] - r[e[:, 1]], axis=1) * scale[e].mean(1)
    order = np.random.default_rng(1).permutation(len(e))
    t = M["tris"].astype(np.int32)
    A = np.linalg.norm(np.cross(r[t[:, 1]] - r[t[:, 0]], r[t[:, 2]] - r[t[:, 0]]), axis=1) / 2
    area = np.zeros(V)
    for k in range(3):
        np.add.at(area, t[:, k], A / 3)
    # 縁は折り返しと芯で 2 枚から 3 枚重なる
    layer = 1 + np.where(jacket, np.maximum.reduce([M["g_hem"], M["g_cuff"], M["g_front"], M["g_waist"] * 0.5]), M["h_stiff"])
    w = 1 / (area * opt["weight"] * layer)
    w[~jacket & (M["h_root"] >= 0.98)] = 0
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
    soft = (A[H[:, 4]] + A[H[:, 5]]) / (3 * B)
    # 襟ぐりは強く、前端は胸の高さまで軽く骨へ引く
    high = ease((r[:, 1] - 1.18) / 0.14)
    hold = np.where(jacket, np.maximum(M["g_neck"], M["g_front"] * opt["front"] * high), np.maximum(M["h_root"], opt["hood"]))
    k = opt["pin"] * hold**2 * area / area[jacket].mean()
    f32 = lambda a: np.ascontiguousarray(a, np.float32)
    return dict(
        w=f32(w),
        edge=np.ascontiguousarray(e[order]),
        length=f32(L[order]),
        stretch=f32(np.where(bias, opt["shear"], opt["stretch"])[order]),
        squash=f32(np.where(bias, opt["shear"], opt["squash"])[order]),
        hinge=np.ascontiguousarray(H[:, :4].astype(np.int32)),
        bend=f32(K),
        soft=f32(soft),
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
    layer, hit_layer = layers(M)
    goal = np.ascontiguousarray(pose.skin(M["v"], M["w"], R, T))
    hit = np.ascontiguousarray(
        np.concatenate([pose.skin(M[f"{k}_v"], M[f"{k}_w"], R, T) for k in HIT], 1)
    )
    first = np.cumsum([0] + [len(M[f"{k}_v"]) for k in HIT])
    hit_tri = np.ascontiguousarray(np.concatenate([M[f"{k}_f"] + n for k, n in zip(HIT, first)]).astype(np.int32))
    info = Info(
        len(M["v"]), len(g["edge"]), len(g["hinge"]), len(g["tri"]), len(at), hit.shape[1], len(hit_tri), opt["substeps"],
        1 / pose.FPS, *(opt[k] for k in "gravity drag viscosity friction thickness gap untangle".split()),
    )  # fmt: skip
    space = room(hit, hit_tri, hit_layer, opt["thickness"], opt["gap"])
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
