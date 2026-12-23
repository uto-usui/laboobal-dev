"""下ろしたフード。襟ぐりから背中へ落ちて折り返す袋の断面を首のまわりに回し、短い布の計算で落ち着かせる。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh, time
from util import *

W = WORK
bpy.ops.wm.open_mainfile(filepath=W + '/jacket-sim1.blend')
from scipy.interpolate import PchipInterpolator as PC
from scipy.ndimage import gaussian_filter1d as G

D = np.load(W + '/jacket-sim1.npz')
jk, bo = bpy.data.objects['Jacket'], bpy.data.objects['Body']
v, rest = D['v'], D['rest']
bm = bmesh.new()
bm.from_mesh(jk.data)
nb = [
    w.index
    for w in bm.verts
    if w.is_boundary
    and rest[w.index][1] > 1.395
    and abs(rest[w.index][0]) < 0.13
    and not (rest[w.index][1] + 0.42 * rest[w.index][2] < 1.44)
]
bm.free()
q = v[nb]
az = np.arctan2(q[:, 0], -(q[:, 2] - 0.01))
o = np.argsort(az)
az, q = az[o], q[o]
NU, NV = 101, 44
azs = np.linspace(az.min(), az.max(), NU)
qs = np.stack([G(np.interp(azs, az, q[:, k]), 4, mode='nearest') for k in range(3)], 1)
s01 = np.linspace(-1, 1, NU)
back = np.cos(s01 * math.pi / 2) ** 1.25  # 後ろ中心で 1、前で 0
DEPTH = 0.165
g = np.zeros((NV, NU, 3))
tt = np.linspace(0, 1, NV)
for j in range(NU):
    b = back[j]
    d = 0.022 + DEPTH * b**1.15
    r = 0.55 + 0.45 * b
    # (外向き, 上向き)。襟ぐり → 背中側を下へ → 底で折り返し → 外側を上へ → 開き口
    prof = np.array(
        [
            [0, 0],
            [0.010, 0.020 * r],
            [0.026, 0.016 * r],
            [0.034, -0.02 - 0.1 * d],
            [0.036, -d * 0.62],
            [0.044, -d * 0.95],
            [0.066, -d * 1.03],
            [0.090, -d * 0.86],
            [0.100, -d * 0.52],
            [0.094, -d * 0.12],
            [0.076, 0.022],
            [0.060, 0.043],
            [0.047, 0.034 + 0.008 * b],
        ]
    )
    prof[:, 0] *= 0.42 + 0.58 * b
    # 前の端は袋にせず、襟として外へ小さく返す
    fr = np.array(
        [
            [0, 0],
            [0.002, 0.007],
            [0.004, 0.014],
            [0.007, 0.020],
            [0.011, 0.025],
            [0.016, 0.028],
            [0.021, 0.028],
            [0.026, 0.026],
            [0.030, 0.022],
            [0.033, 0.017],
            [0.035, 0.011],
            [0.036, 0.005],
            [0.037, -0.001],
        ]
    )
    k = ease((b - 0.22) / 0.42)
    prof = prof * k + fr * (1 - k)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    L /= L[-1]
    c = PC(L, prof)(tt)
    a = azs[j]
    # 肩の上では外へ広げず、後ろへ寄せる
    n = np.array([math.sin(a), 0, -math.cos(a)])
    n[2] -= 0.25 * abs(math.sin(a))
    n /= np.linalg.norm(n)
    dn = np.array([0, 1, 0])
    g[:, j] = qs[j] + c[:, :1] * n + c[:, 1:] * dn
# 背中の傾きに沿わせるため、下へ行くほど後ろへ逃がす
from mathutils.bvhtree import BVHTree

sj = jk.copy()
sj.data = jk.data.copy()
bpy.context.scene.collection.objects.link(sj)
m = sj.modifiers.new('sm', 'SMOOTH')
m.iterations = 25
m.factor = 0.5
apply_all(sj)
bv = BVHTree.FromObject(sj, bpy.context.evaluated_depsgraph_get())
bpy.data.objects.remove(sj)
fv = g.reshape(-1, 3)
idx = np.arange(NV * NU).reshape(NV, NU)
for k in range(len(fv)):
    i = k // NU
    if i < 2:
        continue
    for _ in range(6):
        co, no, _i, dist = bv.find_nearest(Vector(y2b(fv[k])))
        if co is None:
            break
        dv = np.array(b2y(np.array(co)))
        nn = b2y(np.array(no))
        if nn[2] * -1 < -0.6:
            nn = -nn
        sd = (fv[k] - dv) @ nn
        if sd < 0.006:
            fv[k] = fv[k] + nn * (0.007 - sd)
        else:
            break
ff = [
    [idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]] for i in range(NV - 1) for j in range(NU - 1)
]
hd = make('Hood', fv, ff)
hd.color = (0.44, 0.45, 0.32, 1)
m = hd.modifiers.new('s', 'SMOOTH')
m.factor = 0.5
m.iterations = 10
vg = hd.vertex_groups.new(name='free')
vg.add([int(k) for k in idx[1:].ravel()], 1, 'REPLACE')
m.vertex_group = 'free'
apply_all(hd)
hd.vertex_groups.clear()
rest0 = pts(hd.data)
snap(W + '/h-start', ((90, 's'), (140, 'q'), (180, 'b')), h=0.7, y=1.4)
# 当たる相手は上半身だけを粗くしたもの
col = jk.copy()
col.data = jk.data.copy()
bpy.context.scene.collection.objects.link(col)
col.name = 'Col'
bm = bmesh.new()
bm.from_mesh(col.data)
bmesh.ops.delete(bm, geom=[w for w in bm.verts if w.co.z < 1.16 or abs(w.co.x) > 0.23], context='VERTS')
bm.to_mesh(col.data)
bm.free()
m = col.modifiers.new('sm', 'SMOOTH')
m.iterations = 6
m = col.modifiers.new('d', 'DECIMATE')
m.ratio = 0.25
apply_all(col)
nk = bo.copy()
nk.data = bo.data.copy()
bpy.context.scene.collection.objects.link(nk)
nk.name = 'Neck'
bm = bmesh.new()
bm.from_mesh(nk.data)
bmesh.ops.delete(
    bm, geom=[w for w in bm.verts if w.co.z < 1.36 or w.co.z > 1.62 or abs(w.co.x) > 0.16], context='VERTS'
)
bm.to_mesh(nk.data)
bm.free()
for ob in (col, nk):
    ob.modifiers.new('c', 'COLLISION')
    ob.collision.thickness_outer = 0.003
    ob.collision.cloth_friction = 14
    ob.collision.damping = 0.5
pin = np.zeros(len(fv))
pin[idx[0]] = 1
pin[idx[1]] = 1
pin[idx[2]] = 0.7
for j in range(NU):
    pin[idx[:, j]] = np.maximum(pin[idx[:, j]], 1 - ease((back[j] - 0.30) / 0.34))
stiff = np.zeros(len(fv))
stiff[idx[-3:].ravel()] = 1
stiff[idx[:3].ravel()] = 0.6


def group(name, w):
    gg = hd.vertex_groups.new(name=name)
    for i, a in enumerate(w):
        gg.add([i], float(a), 'REPLACE')
    return name


cl = hd.modifiers.new('Cloth', 'CLOTH')
s = cl.settings
s.quality = 7
s.mass = 0.3
s.air_damping = 2
s.tension_stiffness = s.compression_stiffness = 24
s.shear_stiffness = 9
s.bending_stiffness = 6
s.tension_damping = s.compression_damping = 10
s.shear_damping = 6
s.bending_damping = 0.8
s.vertex_group_mass = group('pin', pin)
s.pin_stiffness = 5
s.vertex_group_bending = group('stiff', stiff)
s.bending_stiffness_max = 14
GR = 0.035
s.shrink_min = -GR
s.vertex_group_shrink = group('shr', np.maximum(stiff * 0.8, np.clip(pin * 1.5, 0, 1)))
s.shrink_max = 0
c = cl.collision_settings
c.collision_quality = 2
c.distance_min = 0.004
c.use_self_collision = True
c.self_distance_min = 0.0028
c.self_friction = 5
free = ease((back[np.arange(len(fv)) % NU] - 0.30) / 0.2)
c.vertex_group_self_collisions = group('noself', (free < 0.5) * 1.0)
c.vertex_group_object_collisions = group('noobj', (free < 0.3) * 1.0)
END = 42
cl.settings.effector_weights.gravity = 0.7
cl.point_cache.frame_end = END
t = time.time()
for f in range(1, END + 1):
    bpy.context.scene.frame_set(f)
    if f % 15 == 0:
        print('frame', f, round(time.time() - t, 1), flush=True)
    if time.time() - t > 100:
        print('frame stop', f)
        break
out = pts(hd.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)
np.savez(W + '/hood-sim.npz', v=out, rest=rest0, nu=NU, nv=NV)
hd.modifiers.clear()
setpts(hd.data, out)
bpy.data.objects.remove(col)
bpy.data.objects.remove(nk)
snap(W + '/' + 'h-sim', ((0, 'f'), (90, 's'), (140, 'q'), (180, 'b')), h=0.7, y=1.3)
bpy.ops.wm.save_as_mainfile(filepath=W + '/hood-sim.blend')
