"""計算に使うズボンの布と、脚と靴の当たり判定を作る。Blender の中で動かす。

    blender -b --factory-startup --python-exit-code 1 --python cut.py -- <布の名前> <面の数>
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE.parents[1] / "wardrobe")]
import bpy
import numpy as np
from garment import *
from load import JN, raw
from scipy.sparse.csgraph import connected_components
import pose

# 上着の裾は 0.65〜0.71 m の高さまで届く。それより上は骨に付けたままなので、計算する布に入れない
TOP = 0.75

name, faces = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)


def weights(d, names):
    w = np.zeros((len(d["POSITION"]), len(pose.NAMES)))
    to = np.array([pose.NAMES.index(n) for n in names])
    for k in range(4):
        np.add.at(w, (np.arange(len(w)), to[d["JOINTS_0"][:, k].astype(int)]), d["WEIGHTS_0"][:, k])
    return w / w.sum(1, keepdims=True)


def shipped(part):
    """今の hero.glb の部品"""
    get = lambda k, t, n: np.fromfile(pose.HERO / f"{part}.{k}.bin", t).reshape(-1, n)
    d = dict(POSITION=get("POSITION", np.float32, 3), JOINTS_0=get("JOINTS_0", np.uint32, 4), WEIGHTS_0=get("WEIGHTS_0", np.float32, 4))
    return d["POSITION"].astype(float), weights(d, pose.NAMES), get("index", np.uint32, 3).astype(int)


def weld(p, w, f):
    _, first, inv = np.unique(p.round(5), axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return p[first], w[first], f, inv.ravel()


def nearest(p, f, q, side=None):
    """q にいちばん近い三角形と重心座標。side があるときは、同じ側の脚の面だけから探す"""
    at, bary = np.empty(len(q), int), np.empty((len(q), 3))
    group = [(np.ones(len(q), bool), np.arange(len(f)))] if side is None else [
        (side[1] == s, np.nonzero(side[0][f].mean(1) * s > -0.4)[0]) for s in (-1, 1)
    ]  # fmt: skip
    for on, pick in group:
        bv = BVHTree.FromPolygons(p.tolist(), f[pick].tolist())
        for i in np.nonzero(on)[0]:
            co, _, k, _ = bv.find_nearest(Vector(q[i]))
            A, B, C = p[f[pick[k]]]
            G = np.array([[(B - A) @ (B - A), (B - A) @ (C - A)], [(B - A) @ (C - A), (C - A) @ (C - A)]])
            v, w = np.linalg.solve(G + np.eye(2) * 1e-14, [(np.array(co) - A) @ (B - A), (np.array(co) - A) @ (C - A)])
            at[i], bary[i] = pick[k], np.clip([1 - v - w, v, w], 0, 1)
    return at, bary / bary.sum(1, keepdims=True)


pull = lambda vals, f, at, bary: (vals[f[at]] * bary[..., None]).sum(1)
sign = lambda x: np.where(x < 0, -1, 1)

# trouser_finish.py と同じならし方で、仕上げる前の面に戻す
D = np.load(f"{WORK}/tr-sim.npz")
rest, fine = D["rest"], D["f"].astype(int)
p = laplace(smooth_edges(D["v"].copy(), fine, 60, 6), fine, np.full(len(rest), 0.6), 6)

# 動かす範囲だけを切り出し、裁断した形の上で面の大きさをそろえる
bm = bmesh.new()
ob = make("T", rest, fine)
bm.from_mesh(ob.data)
bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=(0, 0, TOP), plane_no=(0, 0, 1), clear_outer=True)
# 切り口に長さがほぼ 0 の辺が残ると、面を作り直せない
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(ob.data)
act(ob)
bpy.ops.object.quadriflow_remesh(
    mode="FACES", target_faces=int(faces), use_preserve_boundary=True, use_preserve_sharp=False, use_mesh_symmetry=False
)
r = pts(ob.data)
quads = np.array([[*q.vertices, -1][:4] for q in ob.data.polygons])
tri = np.array([[q[0], q[k], q[k + 1]] for q in quads for k in range(1, 3) if q[k + 1] >= 0])
at, bary = nearest(rest, fine, r)
# 落とした形の細かいしわを、粗い網目に合わせてならしてから写す
soft = laplace(p, fine, np.ones(len(p)), 8)
v = pull(soft, fine, at, bary)

# 骨の重みと、表示用の頂点の結び先。左右の内腿は近いので、脚を分けて探す
show, show_w, show_f = shipped("Jeans")
wp, ww, wf, inv = weld(show, show_w, show_f)
link = coo_matrix((np.ones(len(wf) * 2), (wf[:, [0, 1]].ravel(), wf[:, [1, 2]].ravel())), shape=(len(wp),) * 2)
_, label = connected_components(link, directed=False)
cloth = label == np.bincount(label).argmax()
main = wf[cloth[wf].all(1)]
left = np.array([n.endswith("_l") for n in pose.NAMES])
right = np.array([n.endswith("_r") for n in pose.NAMES])
leg = lambda w: sign(w[:, left].sum(1) - w[:, right].sum(1))
w = pull(ww, main, *nearest(wp, main, v, (leg(ww), sign(r[:, 0]))))
at, bary = nearest(p, fine, show, (sign(rest[:, 0]), leg(show_w)))
flat = pull(rest, fine, at, bary)
at, bary = nearest(r, tri, flat, (sign(r[:, 0]), leg(show_w)))
bind_i, bind_b = tri[at], bary
above = flat[:, 1] > TOP
pocket = np.zeros(len(r))
pocket[np.unique(bind_i[~cloth[inv] & ~above])] = 1
gap = np.linalg.norm(show - pull(v, tri, at, bary), axis=1)[~above] * 1000
print(">> 布", len(r), "頂点", len(quads), "面、ポケットの下", int(pocket.sum()), "、表示用の形との隔たり mm", np.percentile(gap, [50, 95, 100]).round(1))

# 裾は折り返しの分だけ硬く重い
hy = r[:, 1] - 0.25 * r[:, 2]
hem = ease((0.082 - hy) / 0.010)
grow = 0.55 + 0.45 * ease((0.42 - r[:, 1]) / 0.25)


def reduce(p, f, w, ratio):
    ob = make("C", p, f)
    ob.modifiers.new("d", "DECIMATE").ratio = ratio
    apply_all(ob)
    q, t = pts(ob.data), tris(ob.data)
    return q, t, pull(w, f, *nearest(p, f, q))


def outer(p, f, clear=0.06):
    """靴の内側の面を除く。残すと、近くの布が靴の中へ押し込まれる"""
    bv = BVHTree.FromPolygons(p.tolist(), f.tolist())
    c = p[f].mean(1)
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    keep = [bv.ray_cast(Vector(a + b * 1e-4), Vector(b), clear)[0] is None for a, b in zip(c, n)]
    f = f[keep]
    used, new = np.unique(f, return_inverse=True)
    return p[used], new.reshape(-1, 3)


# 脚。作り直す前のパンツを細くした形で、trouser_drape.py が布を落とすときに使ったものより、膝から下を少し細くする
d, idx, _ = raw("Jeans")
lp, lw, lf, _ = weld(d["POSITION"][:, :3].astype(float), weights(d, JN), idx.astype(int))
A = norm_rows(adjacency(len(lp), lf))
q = lp.copy()
for _ in range(20):
    q = q + 0.5 * (A @ q - q)
nor = np.zeros_like(q)
for k in range(3):
    np.add.at(nor, lf[:, k], np.cross(q[lf[:, 1]] - q[lf[:, 0]], q[lf[:, 2]] - q[lf[:, 0]]))
nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
q -= nor * np.interp(lp[:, 1], [0.1, 0.4, 0.5, 0.8, 1.0], [0.028, 0.024, 0.018, 0.012, 0.010])[:, None]
# 足首は、元のパンツの筒が靴の甲へ突き出すので、靴下の形に任せる
used, new = np.unique(lf[(q[lf][:, :, 1] > 0.18).all(1)], return_inverse=True)
legs = reduce(q[used], new.reshape(-1, 3), lw[used], 0.3)

# 靴。隙間をふさいだ 1 つの面にしてから、外の面だけを残す
ps, ws, fs, o = [], [], [], 0
for part in ("Uppers", "Outsoles"):
    a, b, c = shipped(part)
    ps.append(a)
    ws.append(b)
    fs.append(c + o)
    o += len(a)
sp, sw, sf = np.concatenate(ps), np.concatenate(ws), np.concatenate(fs)
ob = make("S", sp, sf)
m = ob.modifiers.new("r", "REMESH")
m.mode, m.voxel_size = "VOXEL", 0.007
apply_all(ob)
a, c = outer(pts(ob.data), tris(ob.data))
shoes = a, c, pull(sw, sf, *nearest(sp, sf, a))
sock = shipped("Stockings")
print(">> 脚", len(legs[0]), "靴", len(shoes[0]), "面", len(shoes[1]))

pose.WORK.mkdir(parents=True, exist_ok=True)
np.savez(
    pose.WORK / f"{name}.npz",
    rest=r,
    v=v,
    w=w,
    quads=quads,
    tris=tri,
    hem=hem,
    grow=grow,
    pocket=pocket,
    show=show,
    show_w=show_w,
    show_f=show_f,
    above=above,
    bind_i=bind_i,
    bind_b=bind_b,
    legs_v=legs[0],
    legs_f=legs[1],
    legs_w=legs[2],
    shoes_v=shoes[0],
    shoes_f=shoes[1],
    shoes_w=shoes[2],
    # 突き抜けは、画面に出る靴下と靴の面で数える
    sock_v=sock[0],
    sock_w=sock[1],
    sock_f=sock[2],
    boot_v=sp,
    boot_w=sw,
    boot_f=sf,
)
print(">> done")
