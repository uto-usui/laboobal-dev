"""カーゴパンツの仕上げ: ポケットの立体、低ポリ化、UV、焼き込み、縫い目、重み、書き出し。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from export import *
from sewing import *
import time

T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
SIZE = 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
D = np.load(W + '/tr-sim.npz')
cen, ys, TOP = D['cen'], D['ys'], float(D['top'])
rest, f = D['rest'], D['f'].astype(int)
p = laplace(smooth_edges(D['v'].copy(), f, 60, 6), f, np.full(len(rest), 0.6), 6)
nv = np.zeros_like(p)
fc = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
for q in range(3):
    np.add.at(nv, f[:, q], fc)
nv /= np.maximum(np.linalg.norm(nv, axis=1, keepdims=True), 1e-12)
# 上着とシャツの下に入る腰回りは細くして、歩いたときに突き抜けないようにする
p -= nv * (0.020 * ease((p[:, 1] - 0.79) / 0.07))[:, None]
cx = lambda y: np.interp(y, ys, cen[:, 0])
cz = lambda y: np.interp(y, ys, cen[:, 1])
bv = BVHTree.FromPolygons(p.tolist(), f.tolist())


def patch(sg, u, v, thick, lift, seed):
    """太ももの外側に沿う板。u は前後の弧、v は高さ（m）"""
    U, V = np.meshgrid(u, v)
    r = np.zeros(U.shape)
    dirs = np.zeros(U.shape + (3,))
    axis = np.zeros(U.shape + (3,))
    for i in np.ndindex(U.shape):
        a = U[i] / 0.100 + 0.10
        d = np.array([sg * math.cos(a), 0, math.sin(a)])
        o = np.array([sg * cx(V[i]), V[i], cz(V[i])])
        hit = bv.ray_cast(Vector(o + d * 0.3), Vector(-d), 0.4)
        r[i] = 0.3 - hit[3] if hit[0] else 0.09
        dirs[i], axis[i] = d, o
    from scipy.ndimage import maximum_filter

    r = 0.6 * gaussian_filter(r, 2.2, mode='nearest') + 0.4 * gaussian_filter(
        maximum_filter(r, 5), 2.2, mode='nearest'
    )
    e = np.minimum(np.minimum(U - u[0], u[-1] - U), np.minimum(V - v[0], v[-1] - V))
    sag = 1 + 0.5 * ease((v[-1] - V) / (v[-1] - v[0]))
    P3 = np.stack([U, V, 0 * U + seed], -1)
    t = -0.004 + ease(e / 0.006) * (
        lift + thick * sag * (1 + 0.35 * noise3(P3, 0.045, seed) + 0.15 * noise3(P3, 0.018, seed + 1))
    )
    pos = axis + dirs * (r + t)[..., None]
    n, m = U.shape
    idx = np.arange(n * m).reshape(n, m)
    quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    if sg > 0:
        quads = quads[:, ::-1]
    return (
        pos.reshape(-1, 3),
        np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]),
        np.stack([U.ravel(), V.ravel(), e.ravel()], 1),
    )


def edges(a, b, step=0.0065):
    rim = np.array([0, 0.0015, 0.0035, 0.006])
    return np.concatenate(
        [a + rim, np.linspace(a + 0.011, b - 0.011, max(4, int((b - a) / step))), b - rim[::-1]]
    )


patches = []
for sg in (1, -1):
    patches.append((2, patch(sg, edges(-0.075, 0.075), edges(0.540, 0.706), 0.0055, 0.003, 11 + sg)))
    patches.append((3, patch(sg, edges(-0.079, 0.079), edges(0.660, 0.716), 0.0015, 0.0115, 21 + sg)))
log('patches')


def tag_(ob, level):
    h = ob.copy()
    h.data = ob.data.copy()
    h.name = ob.name + 'High'
    bpy.context.scene.collection.objects.link(h)
    m = h.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = level
    apply_all(h)
    return h


tr = make('Trouser', p, f)
highs = [tag_(tr, 2)]
m = highs[0].modifiers.new('k', 'SMOOTH')
m.factor, m.iterations = 0.5, 26
apply_all(highs[0])
m = tr.modifiers.new('s', 'SUBSURF')
m.levels = m.render_levels = 1
m = tr.modifiers.new('k', 'SMOOTH')
m.factor, m.iterations = 0.5, 7
tr.modifiers.new('t', 'TRIANGULATE')
m = tr.modifiers.new('d', 'DECIMATE')
m.ratio = 0.14
apply_all(tr)
lv = pts(tr.data)
vs, fs, Rs, src = [lv], [tris(tr.data)], [carry(p, f, rest, lv)], [np.ones(len(lv))]
o = len(lv)
bpy.data.objects.remove(tr)
for tag, (pv, pf, pr) in patches:
    ob = make('patch', pv, pf)
    highs.append(tag_(ob, 1))
    bpy.data.objects.remove(ob)
    vs.append(pv)
    fs.append(pf + o)
    Rs.append(pr)
    src.append(np.full(len(pv), float(tag)))
    o += len(pv)
v, fa, R, src = np.concatenate(vs), np.concatenate(fs), np.concatenate(Rs), np.concatenate(src)
low = make('Low', v, fa)
c, kind = R[fa].mean(1), src[fa[:, 0]]
comp = np.cumsum([0] + [len(q) for q in fs])
part = np.searchsorted(comp, np.arange(len(fa)), side='right')
reg = np.where(kind > 1.5, part + 10, (c[:, 0] > 0) * 1 + (c[:, 2] > cz(c[:, 1])) * 2)
unwrap(low, lambda a, b: reg[a] != reg[b])
uv = uvs(low.data).reshape(-1, 3, 2)
vn = set_normals(low, highs)
A3 = np.linalg.norm(np.cross(v[fa][:, 1] - v[fa][:, 0], v[fa][:, 2] - v[fa][:, 0]), axis=1).sum() / 2
A2 = abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum() / 2
texel = math.sqrt(A3 / A2) / SIZE
log('low', len(fa), 'texel mm', texel * 1000, 'fill', A2)
nrm = bake(low, highs, 'NORMAL', SIZE, 4, W, extrude=0.004, distance=0.012)
w = bpy.data.worlds.new('w')
bpy.context.scene.world = w
w.light_settings.distance = 0.09
ao = bake(low, highs, 'AO', SIZE, 96, W, extrude=0.004, distance=0.012)[..., 0]
img, hit = raster(uv, np.concatenate([R, src[:, None]], 1)[fa], SIZE)
img = spread(img, hit, 12)
ao = spread(ao[..., None], hit, 12)[..., 0]
log('bake')

r = img[..., :3].astype(float)
x, y, z = r[..., 0], r[..., 1], r[..., 2]
leg, bag, flap = img[..., 3] < 1.5, abs(img[..., 3] - 2) < 0.5, img[..., 3] > 2.5
ax = abs(x)
S = Sewing(x.shape)
dz = z - cz(y)
S.seam(-dz, y, leg & (ax > cx(y)) & (abs(dz) < 0.03))
S.seam(dz, y, leg & (ax < cx(y)) & (abs(dz) < 0.03) & (y < 0.78), rows=(0.0016,))
S.seam(x, y, leg & (abs(x) < 0.03) & (y > 0.74), puck=0.0003)
fly = leg & (z > 0.04) & (y > 0.84)
S.stitch(np.hypot(np.maximum(x, 0) * 1.0, np.maximum(0.885 - y, 0)), y, fly & (x > 0), 0.034)
arc = np.arctan2(ax - cx(y), dz) * 0.078
for yy in (0.510, 0.295):
    S.seam(yy - y, arc, leg & (dz > 0) & (abs(y - yy) < 0.03), puck=0.0008)
S.seam(y - 0.560, arc, leg & (dz < 0) & (abs(y - 0.560) < 0.03) & (y > 9))
hy = y - 0.25 * z - 0.064
S.stitch(hy, arc, leg & (hy < 0.05), 0.020)
S.h += leg * ease((0.021 - hy) / 0.0012) * 0.0006
S.h += leg * 0.0008 * S.n1(arc, 0.012) * np.exp(-(((hy - 0.019) / 0.009) ** 2))
S.seam(TOP - 0.050 - y, x + (z > 0.02) * 3, leg & (abs(y - TOP + 0.05) < 0.02), puck=0.0003)
# ポケット: r = (前後の弧, 高さ, 縁からの距離)
S.stitch(z, np.where(abs(x) > 0.068, y, x), (bag | flap).astype(float), 0.0075)
S.stitch(z, np.where(abs(x) > 0.068, y, x), flap.astype(float), 0.0130)
S.h += (
    (bag | flap)
    * 0.0006
    * S.n1(np.where(abs(x) > 0.068, y, x), 0.011)
    * np.exp(-(((z - 0.009) / 0.008) ** 2))
)
S.seam(abs(x) - 0.022, y, bag & (abs(abs(x) - 0.022) < 0.01), rows=(0.0016,), puck=0.0003)
velvet = leg * ease((0.052 - (TOP - y)) / 0.002)

P = np.where(leg[..., None], r, np.stack([x + 3 * img[..., 3], y, 0 * z], -1))
Q = r * [0.6, 1.35, 0.6]
bend = (
    np.exp(-(((y - 0.47) / 0.09) ** 2))
    + 1.2 * ease((0.24 - y) / 0.14)
    + 0.8 * np.exp(-(((y - 0.80) / 0.06) ** 2))
)
crease = leg * ((0.0007 + 0.0012 * bend) * crumple(Q, 0.060, 31) + 0.0004 * crumple(Q, 0.025, 32)) + (
    bag | flap
) * 0.0004 * crumple(P, 0.03, 33)
S.h += crease
S.h += 0.00016 * noise3(P, 0.012, 1) + 0.0004 * noise3(P, 0.030, 2)
n = calm(flatten(nrm.astype(float)), hit)
conv = convexity(n)
crest = np.clip((S.h - gaussian_filter(S.h, 3)) / 0.0004, -1, 1)
N = height_normal(n * [1.7, 1.7, 1] * 0.5 + 0.5, S.h, texel)
base = np.array([0.074, 0.071, 0.071])
knee = leg * ease(dz / 0.03) * np.exp(-(((y - 0.47) / 0.09) ** 2))
tone = (
    1
    + 0.09 * noise3(P, 0.06, 3)
    + 0.06 * noise3(P, 0.017, 5)
    + 0.12 * conv
    + 0.10 * crest
    + 0.16 * knee
    + 0.09 * np.clip(crease / 0.0008, -1, 1.2)
)
col = base * tone[..., None] * (1 - 0.52 * S.dark[..., None])
col = mix(col, base * 1.7, S.thread * 0.5)
ao = (0.30 + 0.70 * gaussian_filter(ao.astype(float), 4.0)) * (1 - 0.4 * S.dark)
rough = 0.84 + 0.05 * noise3(P, 0.02, 6) - 0.03 * conv
save(OUT + '/HeroTrouserColor.png', col, True)
save(OUT + '/HeroTrouserNormal.png', N)
save(OUT + '/HeroTrouserSurface.png', np.stack([ao, rough, 0 * ao], -1))
log('tex')

op, of, ow = old(['Jeans'])
w = carry(op, of, ow, v)
for sg, sfx in ((1, '_l'), (-1, '_r')):
    wrong = [
        i for i, q in enumerate(JN) if q.endswith(sfx) and q.startswith(('thigh', 'calf', 'foot', 'ball'))
    ]
    side = ease((np.where((src < 1.5) & (R[:, 1] < 0.74), R[:, 0], v[:, 0]) * sg + 0.012) / 0.024)
    w[:, wrong] *= side[:, None]
w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
A = norm_rows(adjacency(len(v), fa))
for _ in range(10):
    w = 0.5 * w + 0.5 * (A @ w)
w /= w.sum(1, keepdims=True)
write('Jeans', 'HeroTrouser', split(v, vn, fa, uv, w))
low.data.materials.clear()
low.color = (0.22, 0.22, 0.23, 1)
for h in highs:
    bpy.data.objects.remove(h)
snap(W + '/t-low', ((0, 'f'), (60, 's'), (140, 'q'), (180, 'b')), h=1.05, y=0.5, res=(700, 1100))
log('done')
