"""計算に使う布と当たり判定の形を作る。Blender の中で動かす。

    blender -b --factory-startup --python prepare.py -- <布の名前> <上着の面の数。0 なら減らさない>
"""

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "wardrobe")]
import bpy
import numpy as np
from garment import *
from basis import body
import pose

name, faces = sys.argv[sys.argv.index("--") + 1 :][:2]
faces = int(faces)
bpy.ops.wm.read_factory_settings(use_empty=True)
D = np.load(f"{WORK}/jacket-sim1.npz")
H = np.load(f"{WORK}/hood-sim.npz")
L = np.load(f"{WORK}/jacket-low.npz")
SH = np.array([0.169, 1.36, 0.011])
ANG = math.radians(24)


def shipped(part):
    n = pose.MAN["meshes"][part]["attrs"]
    get = lambda k, t: np.fromfile(pose.HERO / f"{part}.{k}.bin", t)
    p = get("POSITION", np.float32).reshape(-1, 3).astype(float)
    w = np.zeros((len(p), len(pose.NAMES)))
    j, v = get("JOINTS_0", np.uint32).reshape(-1, 4), get("WEIGHTS_0", np.float32).reshape(-1, 4)
    for k in range(4):
        np.add.at(w, (np.arange(len(p)), j[:, k]), v[:, k])
    uv = get("TEXCOORD_0", np.float32).reshape(-1, 2)
    f = get("index", np.uint32).reshape(-1, 3).astype(int)
    return p, w / w.sum(1, keepdims=True), uv, f


def nearest(src_p, src_f, q):
    """q にいちばん近い三角形と重心座標"""
    bv = BVHTree.FromPolygons(src_p.tolist(), src_f.tolist())
    at, bary = np.empty(len(q), int), np.empty((len(q), 3))
    for i, a in enumerate(q):
        co, _, k, _ = bv.find_nearest(Vector(a))
        A, B, C = src_p[src_f[k]]
        M = np.array([[(B - A) @ (B - A), (B - A) @ (C - A)], [(B - A) @ (C - A), (C - A) @ (C - A)]])
        v, w = np.linalg.solve(M + np.eye(2) * 1e-14, [(np.array(co) - A) @ (B - A), (np.array(co) - A) @ (C - A)])
        at[i], bary[i] = k, np.clip([1 - v - w, v, w], 0, 1)
    return at, bary / bary.sum(1, keepdims=True)


def pull(vals, f, at, bary):
    return (vals[f[at]] * bary[..., None]).sum(1)


# 上着。裁断した形の上で面の大きさをそろえ、落とした後の位置と重みを写す
rest, drop = D["rest"], D["v"]
fine = np.array(D["f"])
if faces:
    ob = make("J", rest, fine)
    act(ob)
    bpy.ops.object.quadriflow_remesh(
        mode="FACES", target_faces=faces, use_preserve_boundary=True, use_preserve_sharp=False, use_mesh_symmetry=False
    )
    jr = pts(ob.data)
    jf = [list(p.vertices) for p in ob.data.polygons]
    at, bary = nearest(rest, fine, jr)
    # 落とした形は細かいしわを持つので、粗い網目に合わせてならしてから写す
    A = norm_rows(adjacency(len(rest), fine))
    soft = drop.copy()
    for _ in range(6):
        soft = 0.5 * soft + 0.5 * (A @ soft)
    jv = pull(soft, fine, at, bary)
else:
    jr, jf, jv = rest, fine.tolist(), drop

# フード。縦横の格子なので、間を抜いて減らす
NU, NV = int(H["nu"]), int(H["nv"])
step = 2 if faces else 1
us, vs = np.arange(0, NU, step), np.unique(np.r_[np.arange(0, NV, step), NV - 1])
pick = (vs[:, None] * NU + us).ravel()
hr, hv = H["rest"][pick], H["v"][pick]
nu, nv = len(us), len(vs)
idx = np.arange(nu * nv).reshape(nv, nu)
hf = [[idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]] for i in range(nv - 1) for j in range(nu - 1)]
hparam = np.stack([np.tile(np.linspace(-1, 1, NU)[us], nv), np.repeat(np.linspace(0, 1, NV)[vs], nu)], 1)

# 骨の重みは配布中の上着から写す。裁断した形の座標で探すので、袖と胴、フードと背中を取り違えない
op, ow, ouv, of = shipped("Outer")
lv, lf, lR, lsrc = L["v"], L["f"], L["R"], L["src"]
luv = np.zeros((len(lv), 2))
luv[lf.ravel()] = L["uv"].reshape(-1, 2)
luv[:, 1] = 1 - luv[:, 1]
size = 1.437
from scipy.spatial import cKDTree

# 同じ頂点が UV の切れ目で複数の UV を持つので、面の角ごとに並べて探す
corner = np.concatenate([lv[lf.ravel()], np.c_[L["uv"].reshape(-1, 2)[:, 0], 1 - L["uv"].reshape(-1, 2)[:, 1]] * size], 1)
gap, hit = cKDTree(corner).query(np.concatenate([op, ouv * size], 1))
low = lf.ravel()[hit]
print(">> 表示用の頂点と低ポリの差 mm", np.percentile(np.linalg.norm(op - lv[low], axis=1) * 1000, [50, 95, 100]).round(2))
lw = np.zeros((len(lv), len(pose.NAMES)))
lw[low[::-1]] = ow[::-1]
exact = np.bincount(low, minlength=len(lv)) > 0
print(">> 低ポリのうち対応が取れた頂点", exact.mean().round(4))
for _ in range(3):
    miss = lw.sum(1) < 0.5
    if miss.any():
        near = adjacency(len(lv), lf)
        lw[miss] = (norm_rows(near) @ lw)[miss]
lw /= np.maximum(lw.sum(1, keepdims=True), 1e-9)
isj = lsrc < 0.5
jl, hl = lf[isj[lf].all(1)], lf[~isj[lf].any(1)]
flat = np.c_[lR[:, 0], lR[:, 1], 0 * lR[:, 0]]
jw = pull(lw, jl, *nearest(lR, jl, jr))
hw = pull(lw, hl, *nearest(flat, hl, np.c_[hparam, 0 * hparam[:, 0]]))

# 表示用の頂点を、計算する布の三角形に結ぶ
o = len(jr)
sr, sv = np.concatenate([jr, hr]), np.concatenate([jv, hv])
sf = jf + [[i + o for i in f] for f in hf]
tri = lambda fs: np.array([[f[0], f[k], f[k + 1]] for f in fs for k in range(1, len(f) - 1)])
jt, ht = tri(jf), tri(hf)
ti, tb = np.empty((len(op), 3), int), np.empty((len(op), 3))
own = lsrc[low] < 0.5
at, bary = nearest(jr, jt, lR[low[own]])
ti[own], tb[own] = jt[at], bary
at, bary = nearest(np.c_[hparam, 0 * hparam[:, 0]], ht, flat[low[~own]])
ti[~own], tb[~own] = ht[at] + o, bary
# 裁断の座標では、裾の折り返しの裏と表が離れた三角形に結ばれ、動くと裏が表へ抜ける。裾は初期姿勢でいちばん近い所に結び直す
arm = [i for i, n in enumerate(pose.NAMES) if n.startswith(("upperarm", "lowerarm", "hand"))]
edge = np.nonzero(own & (ow[:, arm].sum(1) < 0.5) & (op[:, 1] < 0.9))[0]
near = jt[(abs(jr[jt][:, :, 0]).max(1) < 0.235) & (jv[jt][:, :, 1].min(1) < 0.96)]
at, bary = nearest(jv, near, op[edge])
ti[edge], tb[edge] = near[at], bary

# 裾、袖口、腰、前端、首まわりの重み。jacket_drape.py と同じ式を、裁断した形の座標で計算する
x, y, z = jr.T
ax = abs(x)


def rotz(p, c, a):
    q = p - c
    return np.array([q[0] * math.cos(a) - q[1] * math.sin(a), q[0] * math.sin(a) + q[1] * math.cos(a), q[2]]) + c


c0 = rotz(np.array([0.2125, 0.822, 0.036]), SH, ANG)
d0 = rotz(np.array([0.2025, 1.792, -0.204]), SH, ANG) - c0
d0 /= np.linalg.norm(d0)
g = dict(
    hem=ease((0.822 - y) / 0.006) * (ax < 0.22),
    waist=np.exp(-(((y - 1.065) / 0.010) ** 2)) * (ax < 0.21) * (z < 0.09),
    cuff=ease((0.040 - (np.stack([ax, y, z], 1) - c0) @ d0) / 0.010) * (ax > 0.235),
    neck=ease((y + 0.42 * z - 1.415) / 0.03) * (ax < 0.13),
    front=((z > 0.02) & (ax < 0.075)).astype(float),
)
back = np.cos(hparam[:, 0] * math.pi / 2) ** 1.25
row = np.round(hparam[:, 1] * (NV - 1))
hg = dict(
    root=np.maximum(np.where(row < 2, 1, np.where(row < 3, 0.7, 0)), 1 - ease((back - 0.30) / 0.34)),
    stiff=np.where(row >= NV - 3, 1, np.where(row < 3, 0.6, 0)),
    free=ease((back - 0.30) / 0.2),
)


def reduce(p, f, w, ratio):
    ob = make("C", p, f)
    m = ob.modifiers.new("t", "TRIANGULATE")
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    apply_all(ob)
    q, t = pts(ob.data), tris(ob.data)
    ft = tri(f)
    return q, t, pull(w, ft, *nearest(p, ft, q))


def crop(p, f, w, keep):
    fs = [q for q in f if keep[list(q)].all()]
    used = np.unique(np.concatenate([np.array(q) for q in fs]))
    to = -np.ones(len(p), int)
    to[used] = np.arange(len(used))
    return p[used], [[int(to[i]) for i in q] for q in fs], w[used]


def shell(p, f, clear=0.05):
    """外から見える面だけを残す。ポケットや折り返しの裏の面が残ると、近くの布が内側へ押し込まれる"""
    bv = BVHTree.FromPolygons(p.tolist(), f.tolist())
    c = p[f].mean(1)
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    # 腰は体の中心から、腿は脚ごとの中心から外を向く
    leg = np.sign(c[:, 0]) * 0.095 * ease((0.86 - c[:, 1]) / 0.06)
    out = np.stack([c[:, 0] - leg, 0 * leg, c[:, 2] - np.median(c[:, 2])], 1)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    keep = (n * out).sum(1) > 0.1
    for i in np.nonzero(keep)[0]:
        hit = bv.ray_cast(Vector(c[i] + out[i] * 1e-4), Vector(out[i]), clear)
        keep[i] = hit[0] is None
    return f[keep]


P, F, WT, _ = body()
bw = np.zeros((len(P), len(pose.NAMES)))
for i, d in enumerate(WT):
    for k, v in d.items():
        if k in pose.NAMES:
            bw[i, pose.NAMES.index(k)] = v
print(">> 骨の無い重み", sorted({k for d in WT for k in d if k not in pose.NAMES}))
bw /= np.maximum(bw.sum(1, keepdims=True), 1e-9)
digit = [i for i, n in enumerate(pose.NAMES) if n.startswith(("thumb", "index", "middle", "ring", "pinky"))]
arm = [i for i, n in enumerate(pose.NAMES) if n.startswith(("upperarm", "lowerarm", "hand"))]
# 基準体の腿は配布中のパンツより太い。腰から下はパンツの形だけに当てる
on = (P[:, 1] > 0.93) | (bw[:, arm].sum(1) > 0.5)
bp, bf, bw_ = crop(P, F, bw, on & (P[:, 1] < 1.56) & (bw[:, digit].sum(1) < 0.5))
jp, jjw, _, jjf = shipped("Jeans")
u, first, inv = np.unique(jp.round(5), axis=0, return_index=True, return_inverse=True)
jp, jjw, jjf = jp[first], jjw[first], inv.ravel()[jjf]
jjf = jjf[(jjf[:, 0] != jjf[:, 1]) & (jjf[:, 1] != jjf[:, 2]) & (jjf[:, 0] != jjf[:, 2])]
tp, tf, tw = crop(jp, jjf.tolist(), jjw, (jp[:, 1] > 0.50) & (jp[:, 1] < 1.0))
kept = shell(tp, np.array(tf))
print(">> パンツの面", len(tf), "のうち外から見える面", len(kept))
tp, tf, tw = crop(tp, kept.tolist(), tw, np.ones(len(tp), bool))
full = tp, tri(tf), tw
body_ = reduce(bp, bf, bw_, 0.5)
pants = reduce(tp, tf, tw, 0.4)
# T シャツは体より外にあるので、別に当てる
ip, iw, _, itf = shipped("Inset")
u, first, inv = np.unique(ip.round(5), axis=0, return_index=True, return_inverse=True)
itf = inv.ravel()[itf]
itf = itf[(itf[:, 0] != itf[:, 1]) & (itf[:, 1] != itf[:, 2]) & (itf[:, 0] != itf[:, 2])]
tee = ip[first], itf, iw[first]
print(">> 上着", len(jr), "フード", len(hr), "体", len(body_[0]), "パンツ", len(pants[0]))

pose.WORK.mkdir(parents=True, exist_ok=True)
np.savez(
    pose.WORK / f"{name}.npz",
    rest=sr,
    v=sv,
    w=np.concatenate([jw, hw]),
    quads=np.array([f if len(f) == 4 else [*f, -1] for f in sf]),
    tris=np.concatenate([jt, ht + o]),
    jacket=o,
    show=op,
    show_w=ow,
    show_f=of,
    bind_i=ti,
    bind_b=tb,
    body_v=body_[0],
    body_f=body_[1],
    body_w=body_[2],
    tee_v=tee[0],
    tee_f=tee[1],
    tee_w=tee[2],
    # 測るときは、間引く前の面を使う
    check_v=full[0],
    check_f=full[1],
    check_w=full[2],
    pants_v=pants[0],
    pants_f=pants[1],
    pants_w=pants[2],
    **{f"g_{k}": np.r_[v, np.zeros(len(hr))] for k, v in g.items()},
    **{f"h_{k}": np.r_[np.zeros(o), v] for k, v in hg.items()},
)
print(">> done")
