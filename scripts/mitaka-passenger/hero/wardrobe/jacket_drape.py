"""布の計算。腕を開いた姿勢から下ろしながら、余らせた布を重力で落とす。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
import bpy, time
from util import *

W = WORK
bpy.ops.wm.open_mainfile(filepath=W + '/jacket-start.blend')
from basis import body

P, F, WT, rig = body()

ARM = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
armw = {
    s: np.array([sum(v for k, v in a.items() if k.startswith(ARM) and k.endswith('_' + s)) for a in WT])
    for s in 'lr'
}
SH = {'l': np.array([0.169, 1.36, 0.011]), 'r': np.array([-0.169, 1.36, 0.011])}
ANG = math.radians(24)


def rotz(p, c, a):
    q = p - c
    r = q.copy()
    r[..., 0] = q[..., 0] * math.cos(a) - q[..., 1] * math.sin(a)
    r[..., 1] = q[..., 0] * math.sin(a) + q[..., 1] * math.cos(a)
    return r + c


def lift(p, amount):
    q = p.copy()
    for s, sg in (('l', 1), ('r', -1)):
        w = armw[s][:, None]
        q = q * (1 - w) + rotz(p, SH[s], sg * ANG * amount) * w
    return q


bo, jk = bpy.data.objects['Body'], bpy.data.objects['Jacket']
A1, A2, END = 6, 34, 52
bo.shape_key_add(name='Basis')
keys = []
for i, a in enumerate((0.75, 0.5, 0.25, 0)):
    k = bo.shape_key_add(name=f'k{i}')
    k.data.foreach_set('co', y2b(lift(P, a)).ravel())
    keys.append(k)
fr = np.linspace(A1, A2, 5)
for i, k in enumerate(keys):
    for j, f in enumerate(fr):
        k.value = 1.0 if j == i + 1 else 0.0
        k.keyframe_insert('value', frame=f)
for m in [bo.modifiers.new('c', 'COLLISION')]:
    pass
bo.collision.thickness_outer = 0.004
bo.collision.cloth_friction = 12
bo.collision.damping = 0.4
p = pts(jk.data)
n = len(p)
x, y, z = p.T
ax = abs(x)
# 裾と袖口のゴム、首まわりの芯
hem = ease((0.822 - y) / 0.006) * (ax < 0.22)
waist = np.exp(-(((y - 1.065) / 0.010) ** 2)) * (ax < 0.21) * (z < 0.09)
c0 = rotz(np.array([0.2125, 0.822, 0.036]), SH['l'], ANG)
d0 = rotz(np.array([0.2125, 0.822, 0.036]) + np.array([-0.01, 0.97, -0.24]), SH['l'], ANG) - c0
d0 /= np.linalg.norm(d0)
pa = np.stack([ax, y, z], 1)
along = (pa - c0) @ d0
cuff = ease((0.040 - along) / 0.010) * (ax > 0.235)
neck = ease((y + 0.42 * z - 1.415) / 0.03) * (ax < 0.13)
fr_edge = np.zeros(n)
edge = (z > 0.02) & (ax < 0.075)
fr_edge[edge] = 1


def group(name, w):
    g = jk.vertex_groups.new(name=name)
    for i, v in enumerate(w):
        g.add([i], float(v), 'REPLACE')
    return g.name


GROW = 0.028
# 0 で余らせ、1 で縮める
mid = GROW / (GROW + 0.22)
sh = np.maximum(np.maximum(hem * mid, cuff * 0.62), waist * 0.62)
slv = ease((ax - 0.20) / 0.02) * (1 - cuff)
base = GROW * np.ones(n)
sh = np.maximum(sh, neck * mid * 0.9)
sh = np.maximum(sh, fr_edge * mid * 0.8)
cl = jk.modifiers.new('Cloth', 'CLOTH')
s = cl.settings
s.quality = 8
s.mass = 0.3
s.air_damping = 1.2
s.tension_stiffness = s.compression_stiffness = 22
s.shear_stiffness = 9
s.bending_stiffness = 20
s.tension_damping = s.compression_damping = 8
s.shear_damping = 5
s.bending_damping = 0.6
s.vertex_group_shrink = group('shrink', sh)
s.shrink_min = -GROW
s.shrink_max = 0.22
s.vertex_group_mass = group('pin', np.maximum(neck * 0.9, fr_edge * 0.55))
s.pin_stiffness = 1.2
s.vertex_group_bending = group(
    'stiff', np.maximum(np.maximum(hem * 0.5, cuff), np.maximum(neck, fr_edge) * 0.5)
)
s.bending_stiffness_max = 12
c = cl.collision_settings
c.collision_quality = 3
c.distance_min = 0.003
c.use_self_collision = True
c.self_distance_min = 0.003
c.self_friction = 3
cl.point_cache.frame_start = 1
cl.point_cache.frame_end = END
t = time.time()
for f in range(1, END + 1):
    bpy.context.scene.frame_set(f)
    if f % 10 == 0:
        print('frame', f, round(time.time() - t, 1), flush=True)
dg = bpy.context.evaluated_depsgraph_get()
out = {}
for o in (jk, bo):
    ev = o.evaluated_get(dg)
    q = pts(ev.data)
    out[o.name] = q
print('max move', np.linalg.norm(out['Jacket'] - p, axis=1).max())
np.savez(
    W + '/jacket-sim1.npz',
    v=out['Jacket'],
    f=np.array([list(q.vertices) for q in jk.data.polygons]),
    rest=p,
    hem=hem,
    cuff=cuff,
    neck=neck,
    edge=fr_edge,
    body=out['Body'],
)
bo.modifiers.clear()
jk.modifiers.clear()
bo.shape_key_clear()
setpts(bo.data, out['Body'])
setpts(jk.data, out['Jacket'])
bo.color = (0.75, 0.55, 0.45, 1)
jk.color = (0.40, 0.42, 0.30, 1)
snap(W + '/' + 'j-sim1', ((0, 'f'), (90, 's'), (140, 'q'), (180, 'b')), h=0.78, y=1.13)
bpy.ops.wm.save_as_mainfile(filepath=W + '/jacket-sim1.blend')
