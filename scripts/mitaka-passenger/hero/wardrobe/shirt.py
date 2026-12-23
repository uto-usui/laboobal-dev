"""T シャツ。上着の前から見える胴だけを作り、襟ぐりにリブを付ける。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from export import *
from sewing import *
import time

T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
SIZE = 1024
D = np.load(W + '/jacket-sim1.npz')
bpy.ops.wm.open_mainfile(filepath=W + '/jacket-sim1.blend')
bo = bpy.data.objects['Body']
bpy.data.objects.remove(bpy.data.objects['Jacket'])
from scipy.interpolate import PchipInterpolator as PC

rows = np.array(
    [
        (0.82, 0.168, 0.142, -0.122),
        (0.90, 0.172, 0.142, -0.122),
        (0.98, 0.168, 0.138, -0.112),
        (1.06, 0.160, 0.138, -0.104),
        (1.14, 0.162, 0.142, -0.102),
        (1.22, 0.168, 0.143, -0.106),
        (1.30, 0.170, 0.130, -0.108),
        (1.35, 0.165, 0.108, -0.100),
        (1.39, 0.140, 0.088, -0.090),
        (1.42, 0.100, 0.076, -0.076),
        (1.46, 0.076, 0.068, -0.064),
        (1.50, 0.072, 0.064, -0.060),
    ]
)
yy = np.linspace(0.82, 1.50, 76)
rr = PC(rows[:, 0], rows[:, 1:])(yy)
n = 96
t = np.arange(n) / n * 2 * np.pi
v, f = [], []
for y, (hx, zf, zb) in zip(yy, rr):
    c, s = np.cos(t), np.sin(t)
    e = 2 / 2.2
    v.append(
        np.stack(
            [
                hx * np.sign(s) * abs(s) ** e,
                np.full(n, y),
                (zf + zb) / 2 + (zf - zb) / 2 * np.sign(c) * abs(c) ** e,
            ],
            1,
        )
    )
v = np.concatenate(v)
for i in range(len(yy) - 1):
    for j in range(n):
        k = (j + 1) % n
        q = [i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j]
        f += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
f = np.array(f)
# 襟ぐりは前が低い傾いた面で切る。切り口を面にそろえて、ぎざぎざを残さない
NECK = lambda p: p[..., 1] + 0.50 * p[..., 2] - 1.452
ob = make('Shirt', v, f)
bm = bmesh.new()
bm.from_mesh(ob.data)
no = np.array([0, 1, 0.50])
bmesh.ops.bisect_plane(
    bm,
    geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
    plane_co=Vector(y2b(np.array([0, 1.452, 0]))),
    plane_no=Vector(y2b(no / np.linalg.norm(no))),
    clear_outer=True,
    dist=1e-5,
)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(ob.data)
bm.free()
p = pts(ob.data)
x, y, z = p.T
m = len(p)


def group(name, w):
    g = ob.vertex_groups.new(name=name)
    for i, a in enumerate(w):
        g.add([i], float(a), 'REPLACE')
    return name


bo.modifiers.new('c', 'COLLISION')
bo.collision.thickness_outer = 0.003
bo.collision.cloth_friction = 9
near = ease((NECK(p) + 0.030) / 0.020)
cl = ob.modifiers.new('Cloth', 'CLOTH')
s = cl.settings
s.quality, s.mass, s.air_damping = 7, 0.22, 1.2
s.tension_stiffness = s.compression_stiffness = 14
s.shear_stiffness, s.bending_stiffness = 6, 2.2
s.tension_damping = s.compression_damping = 6
s.shrink_min, s.shrink_max = -0.030, 0.02
s.vertex_group_shrink = group('sh', 0.55 * near + 0.10 * (1 - near))
s.vertex_group_mass = group('pin', near * 0.9)
s.pin_stiffness = 2
c = cl.collision_settings
c.collision_quality, c.distance_min, c.use_self_collision = 3, 0.003, False
cl.point_cache.frame_end = 36
for q in range(1, 37):
    bpy.context.scene.frame_set(q)
out = pts(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)
log('sim', m)
fa = tris(ob.data)
out = laplace(smooth_edges(out, fa, 50, 6), fa, np.full(m, 0.4), 2)
ob.modifiers.clear()
nv = np.zeros_like(out)
fc = np.cross(out[fa[:, 1]] - out[fa[:, 0]], out[fa[:, 2]] - out[fa[:, 0]])
for q in range(3):
    np.add.at(nv, fa[:, q], fc)
nv /= np.maximum(np.linalg.norm(nv, axis=1, keepdims=True), 1e-12)
mid = ease((0.070 - abs(p[:, 0])) / 0.030)
out += (
    nv
    * (0.0055 * mid * ease((p[:, 1] - 1.28) / 0.06) - 0.012 * (1 - mid) * ease((1.40 - p[:, 1]) / 0.06))[
        :, None
    ]
)
# 上着の内側に収まる面だけ残す
cen = p[fa].mean(1)
keep = ((cen[:, 2] > 0.01) | (cen[:, 1] > 1.40)) & (abs(cen[:, 0]) < 0.132)
fa = fa[keep]
usev = np.unique(fa)
re = -np.ones(m, int)
re[usev] = np.arange(len(usev))
v, fa, R = out[usev], re[fa], p[usev]
low = make('Low', v, fa)
bpy.data.objects.remove(ob)
h = low.copy()
h.data = low.data.copy()
h.name = 'High'
bpy.context.scene.collection.objects.link(h)
q = h.modifiers.new('s', 'SUBSURF')
q.levels = q.render_levels = 2
apply_all(h)
q = low.modifiers.new('d', 'DECIMATE')
q.ratio = 0.5
apply_all(low)
lv = pts(low.data)
R = carry(v, fa, R, lv)
v, fa = lv, tris(low.data)
unwrap(low, lambda a, b: False)
uv = uvs(low.data).reshape(-1, 3, 2)
A3 = np.linalg.norm(np.cross(v[fa][:, 1] - v[fa][:, 0], v[fa][:, 2] - v[fa][:, 0]), axis=1).sum() / 2
A2 = abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum() / 2
texel = math.sqrt(A3 / A2) / SIZE
vn = set_normals(low, [h])
nrm = bake(low, [h], 'NORMAL', SIZE, 4, W, extrude=0.004, distance=0.012)
img, hit = raster(uv, R[fa], SIZE)
r = spread(img, hit, 12).astype(float)
log('bake', len(fa), 'texel mm', texel * 1000)
S = Sewing(r.shape[:2])
band = -NECK(r) / math.hypot(1, 0.5)
arc = np.arctan2(r[..., 0], r[..., 2]) * 0.075
one = np.ones(r.shape[:2])
rib = one * ease((0.019 - band) / 0.0010)
S.seam(band - 0.019, arc, (abs(band - 0.019) < 0.03), rows=(0.0022,), puck=0.0005)
S.h += rib * 0.0012 + rib * 0.00045 * np.cos(arc / 0.0026 * 2 * np.pi)
S.stitch(r[..., 1] - 0.822, r[..., 0], (r[..., 1] < 0.87).astype(float), 0.020)
S.h += 0.0004 * noise3(r, 0.030, 2) + 0.00012 * noise3(r, 0.009, 4)
nn = flatten(nrm.astype(float))
conv = convexity(nn)
N = height_normal(nn * 0.5 + 0.5, S.h, texel)
# 霜降りの糸むら。縦に長い粒にする
slub = (
    noise3(r * np.array([1, 0.22, 1]), 0.0016, 7) * 0.5 + noise3(r * np.array([1, 0.3, 1]), 0.0035, 8) * 0.5
)
col = (
    np.array([0.205, 0.198, 0.202])
    * (1 + 0.22 * slub + 0.05 * conv + 0.05 * noise3(r, 0.05, 3))[..., None]
    * (1 - 0.4 * S.dark[..., None])
)
# 上着の陰に入る脇と首の下を落とす
shadow = ease((abs(r[..., 0]) - 0.035) / 0.05)
ao = np.clip((1 - 0.62 * shadow) * (1 - 0.30 * ease((0.02 - band) / 0.02)), 0, 1)
save(OUT + '/HeroTeeColor.png', col, True)
save(OUT + '/HeroTeeNormal.png', N)
save(OUT + '/HeroTeeSurface.png', np.stack([ao, 0.9 + 0 * ao, 0 * ao], -1))
op, of, ow = old(['Inset'])
w = carry(op, of, ow, v)
w /= w.sum(1, keepdims=True)
A = norm_rows(adjacency(len(v), fa))
for _ in range(8):
    w = 0.5 * w + 0.5 * (A @ w)
w /= w.sum(1, keepdims=True)
write('Inset', 'HeroTee', split(v, vn, fa, uv, w))
low.data.materials.clear()
low.color = (0.45, 0.45, 0.47, 1)
bpy.data.objects.remove(h)
bo.modifiers.clear()
snap(W + '/s-low', ((0, 'f'), (35, 'q'), (90, 's')), h=0.78, y=1.13)
log('done')
