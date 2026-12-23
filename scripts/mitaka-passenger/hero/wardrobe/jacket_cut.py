"""上着の立体を組み、体に着せて布の計算をする。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from util import *
from basis import body

W = WORK
bpy.ops.wm.read_factory_settings(use_empty=True)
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


def lift(p, amount):  # 腕を外へ開いた姿勢。amount=1 で 24 度
    q = p.copy()
    for s, sg in (('l', 1), ('r', -1)):
        w = armw[s][:, None]
        q = q * (1 - w) + rotz(p, SH[s], sg * ANG * amount) * w
    return q


bodyo = make('Body', lift(P, 1), F)


# --- 上着の筒
def ring(y, hx, zf, zb, n=64, e=2.35):
    t = np.arange(n) / n * 2 * np.pi
    c, s = np.cos(t), np.sin(t)
    x = hx * np.sign(s) * abs(s) ** (2 / e)
    d = np.sign(c) * abs(c) ** (2 / e)
    zc = (zf + zb) / 2
    return np.stack([x, np.full(n, y), zc + d * (zf - zb) / 2], 1)


rows = [
    (0.72, 0.198, 0.156, -0.150),
    (0.80, 0.196, 0.154, -0.148),
    (0.86, 0.193, 0.152, -0.144),
    (0.92, 0.190, 0.152, -0.140),
    (1.00, 0.184, 0.154, -0.128),
    (1.08, 0.180, 0.154, -0.120),
    (1.16, 0.180, 0.154, -0.119),
    (1.24, 0.182, 0.155, -0.122),
    (1.30, 0.186, 0.148, -0.124),
    (1.345, 0.190, 0.130, -0.118),
    (1.385, 0.186, 0.112, -0.108),
    (1.415, 0.168, 0.100, -0.096),
    (1.44, 0.128, 0.094, -0.086),
    (1.462, 0.096, 0.088, -0.078),
    (1.52, 0.082, 0.084, -0.070),
]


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


from scipy.interpolate import PchipInterpolator as PC

r0 = np.array(rows)
yy = np.linspace(r0[0, 0], r0[-1, 0], 60)
rr = PC(r0[:, 0], r0[:, 1:])(yy)
v, f = loft([ring(y, *c) for y, c in zip(yy, rr)])
objs = [make('trunk', v, f)]
EL, WR = np.array([0.201, 1.077, -0.029]), np.array([0.211, 0.832, 0.034])
for sg in (1, -1):
    s = 'l' if sg > 0 else 'r'
    # 肩の内側から手首の先まで。肘は体の曲がりに合わせる
    c = np.array(
        [
            [0.118, 1.362, 0.002],
            [0.152, 1.352, 0.004],
            [0.178, 1.300, 0.003],
            [0.190, 1.20, -0.010],
            [0.201, 1.077, -0.027],
            [0.207, 0.95, 0.004],
            [0.212, 0.84, 0.032],
            [0.214, 0.78, 0.047],
        ]
    )
    R = np.array([0.058, 0.066, 0.0665, 0.062, 0.058, 0.055, 0.050, 0.050])
    tt = np.linspace(0, len(c) - 1, 60)
    ci = PC(np.arange(len(c)), c)(tt)
    ri = PC(np.arange(len(c)), R)(tt)
    rs = []
    for i in range(60):
        d = ci[min(i + 1, 59)] - ci[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        a = np.cross(d, [0, 0, 1.0])
        a /= np.linalg.norm(a)
        b = np.cross(a, d)
        t = np.arange(40) / 40 * 2 * np.pi
        rs.append(ci[i] + ri[i] * (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b * 1.08))
    vv, ff = loft(rs)
    vv = rotz(vv, SH['l'], ANG)
    if sg < 0:
        vv = vv * [-1, 1, 1]
        ff = [q[::-1] for q in ff]
    objs.append(make('sl' + s, vv, ff))
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
jk = objs[0]
jk.name = 'Jacket'
m = jk.modifiers.new('r', 'REMESH')
m.mode = 'VOXEL'
m.voxel_size = 0.0095
m.use_smooth_shade = True
m = jk.modifiers.new('s', 'SMOOTH')
m.factor = 0.5
m.iterations = 14
apply_all(jk)
bm = bmesh.new()
bm.from_mesh(jk.data)


def cut(co, no, side=1, sel=None):  # no 側を捨てる
    geom = [
        g
        for g in list(bm.verts) + list(bm.edges) + list(bm.faces)
        if sel is None
        or (
            all(sel(b2y(np.array(v.co))) for v in (g.verts if not isinstance(g, bmesh.types.BMVert) else [g]))
        )
    ]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(y2b(co)), plane_no=Vector(y2b(no)), dist=1e-5)


def drop(test):
    fs = [f for f in bm.faces if test(b2y(np.array(f.calc_center_median())))]
    bmesh.ops.delete(bm, geom=fs, context='FACES')


trunk = lambda p: abs(p[0]) < 0.2
HEM = 0.795
cut([0, HEM, 0], [0, -1, 0])
drop(lambda p: p[1] < HEM and abs(p[0]) < 0.2)
for sg in (1, -1):
    c = rotz(np.array([0.2125, 0.822, 0.036]), SH['l'], ANG)
    n = rotz(np.array([0.2125, 0.822, 0.036]) + np.array([0.01, -0.97, 0.24]), SH['l'], ANG) - c
    c = c * [sg, 1, 1]
    n = n * [sg, 1, 1]
    n /= np.linalg.norm(n)
    cut(c, n, sel=lambda p, sg=sg: p[0] * sg > 0.2)
    drop(lambda p: p[0] * sg > 0.2 and np.dot(p - c, n) > 0)
# 襟ぐり: 前が低い傾いた面
c = np.array([0, 1.450, 0.0])
n = np.array([0, 1, 0.42])
n /= np.linalg.norm(n)
cut(c, n, sel=lambda p: abs(p[0]) < 0.115 and p[1] > 1.36)
drop(lambda p: abs(p[0]) < 0.115 and p[1] > 1.36 and np.dot(p - c, n) > 0)
# 前の開き
for sg in (1, -1):
    a, b = np.array([0.040 * sg, 1.40, 0]), np.array([0.052 * sg, 0.86, 0])
    d = b - a
    n = np.array([d[1], -d[0], 0]) * (1 if d[1] * sg < 0 else -1)
    n /= np.linalg.norm(n)
    cut(a, n, sel=lambda p: p[2] > 0.02 and abs(p[0]) < 0.12)


def front(p):
    h = 0.040 + (1.40 - p[1]) / 0.54 * 0.012
    return p[2] > 0.02 and abs(p[0]) < h


drop(front)
# 縫い目の線に沿って辺を入れる。UV の切れ目と縫い目の凹凸に同じ線を使う
UND = lambda p: np.dot(
    np.array([abs(p[0]), p[1], p[2]]) - SH['l'], [math.cos(ANG), math.sin(ANG), 0]
)  # 腕の軸から外側への距離
ALO = lambda p: np.dot(
    np.array([abs(p[0]), p[1], p[2]]) - SH['l'], [math.sin(ANG), -math.cos(ANG), 0]
)  # 肩から手首へ
ARMX = lambda y: 0.181 + (1.40 - y) * 0.035


def seam_plane(co, no, sel):
    cut(co, no, sel=sel)


for sg in (1, -1):
    n = np.array([sg * 1.0, 0.035, 0])
    n /= np.linalg.norm(n)
    seam_plane(
        [sg * 0.181, 1.40, 0], n, lambda p, sg=sg: p[0] * sg > 0.14 and p[0] * sg < 0.24 and p[1] > 1.17
    )
    a, b, c = (
        rotz(np.array([0.169, 1.36, 0.004]), SH['l'], ANG),
        rotz(np.array([0.201, 1.077, -0.027]), SH['l'], ANG),
        rotz(np.array([0.212, 0.82, 0.034]), SH['l'], ANG),
    )
    for q, r, lo, hi in ((a, b, -0.1, 0.285), (b, c, 0.285, 1)):
        d = r - q
        n = np.cross(d, [math.cos(ANG), math.sin(ANG), 0])
        n /= np.linalg.norm(n)
        seam_plane(
            q * [sg, 1, 1],
            n * [sg, 1, 1],
            lambda p, sg=sg, lo=lo, hi=hi: (
                p[0] * sg > ARMX(p[1]) - 0.012 and lo - 0.02 < ALO(p) < hi + 0.02 and UND(p) < 0.012
            ),
        )
seam_plane([0, 1.2, 0.010], [0, 0, 1], lambda p: abs(p[0]) < 0.215 and abs(p[0]) > 0.05)
seam_plane([0, 1.302, 0], [0, 1, 0], lambda p: p[2] < 0.02 and abs(p[0]) < 0.2)
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0011)
lo = [v for v in bm.verts if not v.link_faces]
bmesh.ops.delete(bm, geom=lo, context='VERTS')
bm.to_mesh(jk.data)
bm.free()
print('jacket verts', len(jk.data.vertices), 'faces', len(jk.data.polygons))
bodyo.color = (0.75, 0.55, 0.45, 1)
jk.color = (0.40, 0.42, 0.30, 1)
snap(W + '/j-start', ((0, 'f'), (90, 's'), (180, 'b')), h=0.78, y=1.13)
bpy.ops.wm.save_as_mainfile(filepath=W + '/jacket-start.blend')
