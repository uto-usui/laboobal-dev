import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from garment import *
from scipy.sparse.csgraph import connected_components
import time

W = WORK
T0 = time.time()
SIZE = 2048
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
bpy.ops.wm.open_mainfile(filepath=W + '/hood-sim.blend')
D = np.load(W + '/jacket-sim1.npz')
H = np.load(W + '/hood-sim.npz')
jk, hd, bo = (bpy.data.objects[k] for k in ('Jacket', 'Hood', 'Body'))
ANG = math.radians(24)
SHL = np.array([0.169, 1.36, 0.011])


def armspace(r):
    q = r.copy()
    q[..., 0] = abs(q[..., 0])
    d = q - SHL
    return d[..., 0] * math.cos(ANG) + d[..., 1] * math.sin(ANG), d[..., 0] * math.sin(ANG) - d[
        ..., 1
    ] * math.cos(ANG)


AX = np.array(
    [
        [-0.05, 0.003],
        [0, 0.004],
        [0.06, 0.003],
        [0.162, -0.010],
        [0.285, -0.027],
        [0.41, 0.004],
        [0.52, 0.032],
        [0.6, 0.047],
    ]
)


def sleeve(r):
    return np.where(
        r[..., 1] > 1.17, abs(r[..., 0]) - (0.181 + (1.40 - r[..., 1]) * 0.035), abs(r[..., 0]) - 0.215
    )


def rotz(p, c, a):
    q = p - c
    return (
        np.array([q[0] * math.cos(a) - q[1] * math.sin(a), q[0] * math.sin(a) + q[1] * math.cos(a), q[2]]) + c
    )


def cuffs(p, r):
    c0 = rotz(np.array([0.2125, 0.822, 0.036]), SHL, ANG)
    d0 = rotz(np.array([0.2025, 1.792, -0.204]), SHL, ANG) - c0
    d0 /= np.linalg.norm(d0)
    q = r.copy()
    q[:, 0] = abs(q[:, 0])
    h = (q - c0) @ d0
    un, al = armspace(r)
    zax = np.interp(al, AX[:, 0], AX[:, 1])
    on = (sleeve(r) > 0) & (h < 0.16)
    out = p.copy()
    for sg in (1, -1):
        k = on & (r[:, 0] * sg > 0)
        el, wr = np.array([0.201 * sg, 1.077, -0.029]), np.array([0.211 * sg, 0.832, 0.034])
        d = wr - el
        d /= np.linalg.norm(d)
        e1 = np.array([sg * 1.0, 0, 0])
        e1 -= (e1 @ d) * d
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(d, e1)
        e2 *= np.sign(e2[2])
        end = wr + d * 0.018 + np.array([0.005 * sg, 0, -0.002])
        hh = h[k]
        phi = np.arctan2(r[k, 2] - zax[k], un[k])
        wob = 1 + 0.03 * np.sin(5 * phi + hh * 60)
        tgt = (
            end
            - d * hh[:, None] * 0.95
            + (e1 * np.cos(phi)[:, None] * 0.0435 + e2 * np.sin(phi)[:, None] * 0.0475) * wob[:, None]
        )
        band = ease((0.056 - hh) / 0.014)[:, None]
        fall = ease((0.15 - hh) / 0.10)[:, None]
        old = p[k]
        low = hh < 0.05
        shift = (tgt[low] - old[low]).mean(0)
        out[k] = (old + shift * fall * 0.8) * (1 - band) + tgt * band
    return out


rest = D['rest']
f = tris(jk.data)
p = D['v'].copy()
sl = ease(sleeve(rest) / 0.03 + 0.5)
p = smooth_edges(p, f, 80, 10)
p = laplace(p, f, 0.55 + 0.05 * sl, 5)
p = cuffs(p, rest)
setpts(jk.data, p)
hp = H['v']
NU, NV = int(H['nu']), int(H['nv'])
# 前へ回る端と開き口の角は、左右の向きにならして尖りを消す
from scipy.ndimage import gaussian_filter1d as G1

gr = hp.reshape(NV, NU, 3)
su, tv_ = abs(np.linspace(-1, 1, NU))[None, :, None], np.linspace(0, 1, NV)[:, None, None]
soft = G1(G1(gr, 5, axis=1, mode='nearest'), 1.5, axis=0, mode='nearest')
amt = np.maximum(ease((su - 0.40) / 0.25), 0.75 * ease((tv_ - 0.80) / 0.15))
amt = amt * ease(tv_ / 0.10)
hp = (gr * (1 - amt) + soft * amt).reshape(-1, 3)
setpts(hd.data, hp)
k = NU * int(NV * 0.62) + NU // 2
hn = vnormals(hd.data)[k]
print('>> hood normal', hn.round(2))
if hn[2] > 0:
    hd.data.flip_normals()
hf = tris(hd.data)
hp = smooth_edges(hp, hf, 30, 6)
hp = laplace(hp, hf, np.full(len(hp), 0.5), 3)
# 上着の襟ぐりをならした分だけ付け根がずれる。列ごとに襟ぐりへ戻し、前は返しごと運ぶ
b = np.unique(boundary(len(p), f))
b = b[(rest[b, 1] > 1.395) & (abs(rest[b, 0]) < 0.13) & (rest[b, 1] + 0.42 * rest[b, 2] > 1.44)]
az = np.arctan2(p[b, 0], -(p[b, 2] - 0.01))
o = np.argsort(az)
az, q = az[o], p[b][o]
azs = np.linspace(az.min(), az.max(), NU)
nq = np.stack([G1(np.interp(azs, az, q[:, k]), 2.5, mode='nearest') for k in range(3)], 1)
gr = hp.reshape(NV, NU, 3)
s1 = abs(np.linspace(-1, 1, NU))
front = ease((s1 - 0.55) / 0.25)[None, :, None]
fall = 1 - ease(tv_ / 0.30)
out_ = np.stack([np.sin(azs), 0 * azs, -np.cos(azs)], 1)
gr = gr + (nq - gr[0])[None] * fall
c = np.array(
    [
        [0, -0.004],
        [0.0015, 0.010],
        [0.004, 0.020],
        [0.0065, 0.0255],
        [0.0095, 0.0265],
        [0.0120, 0.0240],
        [0.0130, 0.0170],
        [0.0135, 0.0095],
    ]
)
L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
L /= L[-1]
tt = np.linspace(0, 1, NV)
stand = (
    nq[None]
    + out_[None] * np.interp(tt, L, c[:, 0])[:, None, None]
    + np.array([0, 1.0, 0])
    * np.interp(tt, L, c[:, 1])[:, None, None]
    * (1 - 0.6 * ease((s1 - 0.84) / 0.16))[None, :, None]
)
gr = gr * (1 - front) + stand * front
hp = gr.reshape(-1, 3)
setpts(hd.data, hp)
hg = np.stack(
    [np.tile(np.linspace(-1, 1, NU), NV), np.repeat(np.linspace(0, 1, NV), NU), np.full(NU * NV, 5.0)], 1
)
# 縁の折り返し厚みのため、襟ぐりはフードと重なるので消さずに残す
highs = []
for ob in (jk, hd):
    h = ob.copy()
    h.data = ob.data.copy()
    h.name = ob.name + 'High'
    bpy.context.scene.collection.objects.link(h)
    m = h.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = 2 if ob is jk else 1
    m = h.modifiers.new('k', 'SMOOTH')
    m.factor = 0.5
    m.iterations = 26 if ob is jk else 6
    apply_all(h)
    highs.append(h)
m = jk.modifiers.new('s', 'SUBSURF')
m.levels = m.render_levels = 1
m = jk.modifiers.new('k', 'SMOOTH')
m.factor = 0.5
m.iterations = 7
m = jk.modifiers.new('t', 'TRIANGULATE')
m = jk.modifiers.new('d', 'DECIMATE')
m.ratio = 0.15
apply_all(jk)
log('jacket tris', len(jk.data.polygons))
act(hd)
m = hd.modifiers.new('t', 'TRIANGULATE')
apply_all(hd)
lj, lh = pts(jk.data), pts(hd.data)
rj = carry(p, f, rest, lj)
# いちばん近い面から写すと、裾に触れている袖口が裾の座標を受け取る。布のつながりで袖と胴を分け、取り違えを周りから埋める
lf = tris(jk.data)
below = lj[:, 1] < 1.0
e = np.concatenate([lf[:, [0, 1]], lf[:, [1, 2]], lf[:, [2, 0]]])
e = e[below[e].all(1)]
_, part = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(lj),) * 2), directed=False)
onsleeve = abs(rj[:, 0]) > 0.225
share = np.bincount(part, onsleeve) / np.bincount(part)
mixed = below & (onsleeve != (share[part] > 0.5))
near_ = adjacency(len(lj), lf)
known = (~mixed).astype(float)
while (known < 1).any():
    total = near_ @ known
    fill = (known < 1) & (total > 0)
    if not fill.any():
        break
    rj[fill] = (near_ @ (rj * known[:, None]))[fill] / total[fill][:, None]
    known[fill] = 1
log('mixed', mixed.sum(), 'left', (known < 1).sum())
rh = hg
src = np.r_[np.zeros(len(lj)), np.ones(len(lh))]
R = np.concatenate([rj, rh])
fa = np.concatenate([tris(jk.data), tris(hd.data) + len(lj)])
low = make('Low', np.concatenate([lj, lh]), fa)
bpy.data.objects.remove(jk)
bpy.data.objects.remove(hd)
c = R[fa].mean(1)
fs = src[fa[:, 0]] > 0.5
un, al = armspace(c)
isl = (sleeve(c) > 0) & ~fs
zax = np.interp(al, AX[:, 0], AX[:, 1])
reg = np.where(fs, 9, np.where(isl, np.where(c[:, 0] > 0, 3, 4), np.where(c[:, 2] > 0.010, 1, 2)))
half = c[:, 2] > zax
lowarm = un < 0.0
unwrap(
    low,
    lambda a, b: reg[a] != reg[b] or (reg[a] in (3, 4) and half[a] != half[b] and lowarm[a] and lowarm[b]),
)
uv = uvs(low.data).reshape(-1, 3, 2)
log('low', len(fa), 'uv', uv.min(), uv.max())
A3 = (
    np.linalg.norm(
        np.cross(
            pts(low.data)[fa][:, 1] - pts(low.data)[fa][:, 0],
            pts(low.data)[fa][:, 2] - pts(low.data)[fa][:, 0],
        ),
        axis=1,
    ).sum()
    / 2
)
A2 = abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum() / 2
texel = math.sqrt(A3 / A2) / SIZE
log('texel mm', texel * 1000, 'fill', A2)
vn = set_normals(low, highs)
nrm = bake(low, highs, 'NORMAL', SIZE, 4, W)
log('normal')
sc = bpy.context.scene
w = bpy.data.worlds.new('w')
sc.world = w
w.light_settings.distance = 0.10
bo.hide_render = False
ao = bake(low, highs, 'AO', SIZE, 96, W)[..., 0]
log('ao')
vals = np.concatenate([R, src[:, None]], 1)[fa]
img, hit = raster(uv, vals, SIZE)
img = spread(img, hit, 12)
ao = spread(ao[..., None], hit, 12)[..., 0]
log('raster')
r = img[..., :3].astype(np.float64)
hood = img[..., 3] > 0.5
jac = ~hood
np.savez_compressed(
    W + '/jacket-bake.npz',
    nrm=nrm.astype(np.float32),
    ao=ao.astype(np.float32),
    r=r.astype(np.float32),
    hood=hood,
    hit=hit,
    texel=texel,
)
np.savez(W + '/jacket-low.npz', n=vn, v=pts(low.data), f=fa, uv=uv, R=R, src=src, reg=reg)
low.data.materials.clear()
low.color = (0.40, 0.42, 0.30, 1)
for h in highs:
    bpy.data.objects.remove(h)
snap(W + '/j-low', ((0, 'f'), (90, 's'), (140, 'q'), (180, 'b')), h=0.78, y=1.13)
log('done')
