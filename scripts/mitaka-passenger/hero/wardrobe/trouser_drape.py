"""カーゴパンツ。古いパンツを体の代わりにして、余らせた布を靴の上まで落とす。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from garment import *
from load import raw
import time

W = WORK
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
d, idx, _ = raw('Jeans')
jp, jf = d['POSITION'][:, :3].astype(float), idx.astype(int)
key, inv = np.unique(np.round(jp * 1e5).astype(int), axis=0, return_inverse=True)
inv = inv.ravel()
wp = np.zeros((len(key), 3))
wp[inv] = jp
jf = inv[jf]
jf = jf[(jf[:, 0] != jf[:, 1]) & (jf[:, 1] != jf[:, 2]) & (jf[:, 2] != jf[:, 0])]
# 脚の軸と太さを高さごとに測る
leg = wp[:, 0] > 0.004
ys = np.linspace(0.10, 0.80, 29)
cen = []
for y in ys:
    q = wp[leg & (abs(wp[:, 1] - y) < 0.018)]
    lo, hi = np.percentile(q[:, [0, 2]], 3, axis=0), np.percentile(q[:, [0, 2]], 97, axis=0)
    cen.append(np.r_[(lo + hi) / 2, (hi - lo) / 2])
cen = np.array(cen)
log('old leg', [np.round(c, 3).tolist() for c in cen[::7]], 'top', wp[:, 1].max())
top = wp[wp[:, 1] > 0.93]
log('waist', np.round(top.min(0), 3), np.round(top.max(0), 3))
hp = wp[(wp[:, 1] > 0.86) & (wp[:, 1] < 0.90)]
log('hip', np.round(hp.min(0), 3), np.round(hp.max(0), 3))
A = norm_rows(adjacency(len(wp), jf))
q = wp.copy()
for _ in range(20):
    q = q + 0.5 * (A @ q - q)


def nrmv(p, f):
    n = np.zeros_like(p)
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


q -= nrmv(q, jf) * np.interp(wp[:, 1], [0.1, 0.5, 0.8, 1.0], [0.022, 0.018, 0.012, 0.010])[:, None]
body = make('Legs', q, jf)
m = body.modifiers.new('d', 'DECIMATE')
m.ratio = 0.3
apply_all(body)


def shoe():
    ps, fs, o = [], [], 0
    for n in ('Uppers', 'Outsoles'):
        d, i, _ = raw(n)
        ps.append(d['POSITION'][:, :3])
        fs.append(i.astype(int) + o)
        o += len(d['POSITION'])
    ob = make('Shoes', np.concatenate(ps).astype(float), np.concatenate(fs))
    m = ob.modifiers.new('r', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.007
    apply_all(ob)
    return ob


shoes = shoe()
log('shoe top', pts(shoes.data).max(0))


def loft(rs):
    n = len(rs[0])
    v = np.concatenate(rs)
    f = []
    for i in range(len(rs) - 1):
        for j in range(n):
            k = (j + 1) % n
            f.append([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j])
    f.append(list(range(n))[::-1])
    f.append([(len(rs) - 1) * n + j for j in range(n)])
    return v, f


def ring(cx, cz, y, hx, hz, e=2.25, n=56):
    t = np.arange(n) / n * 2 * np.pi
    c, s = np.cos(t), np.sin(t)
    return np.stack(
        [cx + hx * np.sign(s) * abs(s) ** (2 / e), np.full(n, y), cz + hz * np.sign(c) * abs(c) ** (2 / e)], 1
    )


objs = []
yl = np.linspace(0.030, 0.86, 74)
for sg in (1, -1):
    rs = []
    for y in yl:
        cx = np.interp(y, ys, cen[:, 0])
        cz = np.interp(y, ys, cen[:, 1])
        ox, oz = np.interp(y, ys, cen[:, 2]), np.interp(y, ys, cen[:, 3])
        hx = np.interp(y, [0.08, 0.30, 0.50, 0.66, 0.78, 0.86], [0.063, 0.066, 0.072, 0.083, 0.090, 0.088])
        hz = np.interp(y, [0.08, 0.30, 0.50, 0.66, 0.78, 0.86], [0.072, 0.074, 0.079, 0.092, 0.108, 0.112])
        hx, hz = max(hx, (ox + 0.004) * ease((y - 0.2) / 0.2)), max(hz, (oz + 0.004) * ease((y - 0.2) / 0.2))
        cx = max(cx, hx + 0.004 * ease((0.80 - y) / 0.1) - 0.008 * ease((y - 0.74) / 0.1))
        rs.append(ring(cx * sg, cz, y, hx, hz))
    v, f = loft(rs)
    f = f if sg > 0 else f
    objs.append(make('leg', v, f))
wt = wp[wp[:, 1] > wp[:, 1].max() - 0.02]
wz = (wt[:, 2].min() + wt[:, 2].max()) / 2
wx, wd = wt[:, 0].max(), (wt[:, 2].max() - wt[:, 2].min()) / 2
hx = hp[:, 0].max()
hzc = (hp[:, 2].min() + hp[:, 2].max()) / 2
hzd = (hp[:, 2].max() - hp[:, 2].min()) / 2
TOP = min(wp[:, 1].max(), 1.0)
rs = [
    ring(0, hzc, 0.745, hx * 0.62, hzd * 0.22, 2.0),
    ring(0, hzc, 0.785, hx * 0.90, hzd * 0.70, 2.2),
    ring(0, hzc, 0.83, hx + 0.007, hzd + 0.004, 2.5),
    ring(0, hzc, 0.88, hx + 0.008, hzd + 0.006, 2.6),
    ring(0, (hzc + wz) / 2, 0.94, (hx + wx) / 2 + 0.006, (hzd + wd) / 2 + 0.006, 2.4),
    ring(0, wz, TOP, wx + 0.004, wd + 0.004, 2.3),
]
from scipy.interpolate import PchipInterpolator as PC

yy = np.linspace(0.745, TOP, 28)
R = np.stack(rs)
R = PC([0.745, 0.785, 0.83, 0.88, 0.94, TOP], R)(yy)
v, f = loft(list(R))
objs.append(make('hip', v, f))
bpy.context.view_layer.update()
act(objs[-1])
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[-1]
bpy.ops.object.join()
tr = objs[-1]
tr.name = 'Trouser'
act(tr)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
m = tr.modifiers.new('r', 'REMESH')
m.mode = 'VOXEL'
m.voxel_size = 0.0092
m.use_smooth_shade = True
m = tr.modifiers.new('s', 'SMOOTH')
m.factor = 0.5
m.iterations = 16
apply_all(tr)
bm = bmesh.new()
bm.from_mesh(tr.data)
for y, s, k in ((TOP - 0.012, 1, 0), (0.064, -1, 0.25)):
    bmesh.ops.bisect_plane(
        bm,
        geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
        plane_co=(0, 0, y),
        plane_no=(0, -k, s) if k else (0, 0, s),
        clear_outer=True,
        dist=1e-5,
    )
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0011)
bm.to_mesh(tr.data)
bm.free()
p = pts(tr.data)
n = len(p)
x, y, z = p.T
log('verts', n)


def group(name, w):
    g = tr.vertex_groups.new(name=name)
    for i, a in enumerate(w):
        g.add([i], float(a), 'REPLACE')
    return name


for ob, th in ((body, 0.003), (shoes, 0.004)):
    ob.modifiers.new('c', 'COLLISION')
    ob.collision.thickness_outer = th
    ob.collision.cloth_friction = 10
    ob.collision.damping = 0.4
GROW = 0.024
grow = ease((0.93 - y) / 0.12) * (0.55 + 0.45 * ease((0.42 - y) / 0.25))
hy = y - 0.25 * z
hemw = ease((0.080 - hy) / 0.006)
cl = tr.modifiers.new('Cloth', 'CLOTH')
s = cl.settings
s.quality = 8
s.mass = 0.34
s.air_damping = 1.2
s.tension_stiffness = s.compression_stiffness = 24
s.shear_stiffness = 10
s.bending_stiffness = 22
s.tension_damping = s.compression_damping = 8
s.shear_damping = 5
s.bending_damping = 0.6
s.shrink_min = -GROW
s.shrink_max = 0
s.vertex_group_shrink = group('sh', 1 - grow * (1 - 0.6 * hemw))
s.vertex_group_mass = group('pin', ease((y - (TOP - 0.055)) / 0.03))
s.pin_stiffness = 3
s.vertex_group_bending = group('st', np.maximum(hemw, ease((y - 0.93) / 0.03)))
s.bending_stiffness_max = 40
c = cl.collision_settings
c.collision_quality = 3
c.distance_min = 0.003
c.use_self_collision = True
c.self_distance_min = 0.003
c.self_friction = 4
END = 48
cl.point_cache.frame_end = END
for f in range(1, END + 1):
    bpy.context.scene.frame_set(f)
    if f % 16 == 0:
        log('frame', f)
    if time.time() - T0 > 90:
        log('stop', f)
        break
out = pts(tr.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)
np.savez(W + '/tr-sim.npz', v=out, rest=p, f=tris(tr.data), cen=cen, ys=ys, top=TOP)
tr.modifiers.clear()
setpts(tr.data, out)
tr.color = (0.20, 0.20, 0.21, 1)
body.modifiers.clear()
shoes.modifiers.clear()
shoes.color = (0.5, 0.5, 0.5, 1)
body.hide_render = True
snap(
    W + '/t-sim',
    ((0, 'f'), (90, 's'), (140, 'q'), (180, 'b')),
    h=1.05,
    y=0.5,
    res=(700, 1100),
    hide=('Legs',),
)
bpy.ops.wm.save_as_mainfile(filepath=W + '/tr-sim.blend')
log('done')
