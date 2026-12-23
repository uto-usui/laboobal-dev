"""上着の縫い目、ファスナー、ポケット、袖口のタブを描き、重みと縁の折り返しを付けて書き出す。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from export import *
from sewing import *
import time

T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
B = np.load(W + '/jacket-bake.npz')
L = np.load(W + '/jacket-low.npz')
r, hood, texel = B['r'].astype(float), B['hood'], float(B['texel'])
jac = ~hood
ANG = math.radians(24)
SHL = np.array([0.169, 1.36, 0.011])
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
HEM = 0.795


def rotz(p, c, a):
    q = p - c
    return (
        np.array([q[0] * math.cos(a) - q[1] * math.sin(a), q[0] * math.sin(a) + q[1] * math.cos(a), q[2]]) + c
    )


x, y, z = r[..., 0], r[..., 1], r[..., 2]
ax = abs(x)
un = (ax - SHL[0]) * math.cos(ANG) + (y - SHL[1]) * math.sin(ANG)
al = (ax - SHL[0]) * math.sin(ANG) - (y - SHL[1]) * math.cos(ANG)
zax = np.interp(al, AX[:, 0], AX[:, 1])
sd = np.where(y > 1.17, ax - (0.181 + (1.40 - y) * 0.035), ax - 0.215)
arm, tor = (sd > 0) & jac, (sd <= 0) & jac
c0 = rotz(np.array([0.2125, 0.822, 0.036]), SHL, ANG)
d0 = rotz(np.array([0.2025, 1.792, -0.204]), SHL, ANG) - c0
d0 /= np.linalg.norm(d0)
cuffd = (ax - c0[0]) * d0[0] + (y - c0[1]) * d0[1] + (z - c0[2]) * d0[2]
girth = np.arctan2(x, z) * 0.17

S = Sewing(r.shape[:2])
fd = ax - (0.040 + (1.40 - y) / 0.54 * 0.012)
fr = tor & (z > 0.02) & (fd < 0.06)
fm = fr.astype(float)
# 袖ぐり、前後のヨーク、脇と肩、袖の下と後ろ
S.seam(-sd, np.arctan2(z, y - 1.28) * 0.09, jac & (y > 1.17) & (abs(sd) < 0.03))
S.seam(
    1.302 - y,
    np.where(z > 0.02, x + 3, x),
    tor & ((z < 0.01) | (z > 0.02)) & (abs(y - 1.302) < 0.03),
    puck=0.0004,
)
S.seam(-(z - 0.010), np.where(y > 1.33, x, y), tor & (ax > 0.05) & (abs(z - 0.010) < 0.03))
S.seam(z - zax, al, arm & (un < 0) & (abs(z - zax) < 0.02) & (cuffd > 0.040), rows=(0.0016,))
S.seam(z - zax + 0.034, al, arm & (un < 0.03) & (z < zax) & (cuffd > 0.040) & (al > -0.02), puck=0.0004)
# 腰の絞り
S.seam(
    1.072 - y,
    girth,
    tor & (abs(y - 1.065) < 0.035),
    rows=(0.0014, 0.0150),
    lap=0.0165,
    puck=0.0016,
    wide=0.020,
)
# 裾の三つ折り
hem = tor & (y < 0.87)
S.stitch(y - HEM, girth, hem, 0.0215)
S.stitch(y - HEM, girth, hem, 0.0032)
S.h += hem * ease((0.0225 - (y - HEM)) / 0.0012) * 0.0005
S.h += hem * 0.0006 * S.n1(girth, 0.012) * np.exp(-(((y - 0.820) / 0.009) ** 2))
# 袖口の帯と面ファスナーのタブ
ca = arm & (cuffd < 0.075)
cs = np.arctan2(un, z - zax) * 0.052
S.seam(cuffd - 0.040, cs, arm & (abs(cuffd - 0.040) < 0.03), rows=(0.002,), puck=0.0010)
S.stitch(cuffd, cs, ca, 0.0035)
S.stitch(cuffd, cs, ca, 0.0355)
tu, tv = cs - 0.070, cuffd - 0.021
ins = np.minimum(0.034 - abs(tu), 0.0125 - abs(tv))
tab = ca * ease(ins / 0.0012)
S.h += tab * 0.0018
S.stitch(ins, np.where(abs(tv) > 0.0105, tu, tv), ca * (ins > -0.001), 0.0020)
S.shade(ca * np.exp(-(((ins + 0.0010) / 0.0011) ** 2)) * 0.6)
velcro = ca * ease((0.014 - abs(tu - 0.047)) / 0.0015) * ease((0.0115 - abs(tv)) / 0.0015) * (1 - tab)
# 前の開き: ファスナー、前立て、スナップ
zipm = fm * ease((0.0052 - fd) / 0.0006)
teeth = ease((abs(((y / 0.0036) % 1) - 0.5) * 2 - 0.35) / 0.25) * zipm
S.h += teeth * 0.0010 - fm * 0.0008 * np.exp(-(((fd - 0.0056) / 0.0008) ** 2))
tape = fm * ease((0.0075 - fd) / 0.0006)
for off in (0.0095, 0.040, 0.0425):
    S.stitch(fd, y, fm, off)
S.h += fm * ease((0.0445 - fd) / 0.0015) * (1 - zipm) * 0.0007
S.shade(fm * np.exp(-(((fd - 0.0452) / 0.0012) ** 2)) * 0.5)
stud = np.zeros_like(fd)
for yy in (1.372, 1.352, 1.20, 1.03, 0.812):
    q = np.hypot(fd - 0.025, y - yy)
    stud = np.maximum(stud, fm * ease((0.0050 - q) / 0.0006))
    S.h += fm * ease((0.0050 - q) / 0.0012) * 0.0012


def zipper(a, b, m, half):
    a, b = np.array(a), np.array(b)
    t = (b - a) / np.linalg.norm(b - a)
    c = (a + b) / 2
    u = (ax - c[0]) * t[0] + (y - c[1]) * t[1]
    v = (ax - c[0]) * t[1] - (y - c[1]) * t[0]
    size = np.linalg.norm(b - a) / 2
    m = m.astype(float)
    body = m * ease((size - abs(u)) / 0.001) * ease((half - abs(v)) / 0.0008)
    S.h -= body * 0.0012
    S.h += (
        body
        * 0.0010
        * ease((0.0014 - abs(v)) / 0.0004)
        * ease((abs(((u / 0.0030) % 1) - 0.5) * 2 - 0.3) / 0.3)
    )
    inn = np.minimum(size + 0.006 - abs(u), half + 0.006 - abs(v))
    S.stitch(inn, np.where(abs(v) > half + 0.003, u, v), m * (inn > -0.002), 0.0022)
    S.shade(m * np.exp(-(((inn - 0.0055) / 0.0009) ** 2)) * 0.5 * (inn > 0))
    S.h += m * ease(inn / 0.0012) * 0.0006
    return body


front = tor & (z > 0.02)
black = np.maximum(
    zipper((0.108, 1.135), (0.108, 1.262), front & (x > 0), 0.0040),
    zipper((0.120, 0.895), (0.146, 1.035), front, 0.0032),
)
# フード: r = (左右 -1..1, 襟ぐり 0 → 開き口 1, _)
hm = hood.astype(float)
td = (1 - y) * 0.42
S.stitch(td, x * 0.28, hm, 0.003)
S.stitch(td, x * 0.28, hm, 0.026)
S.h += hm * 0.0009 * np.exp(-(((td - 0.014) / 0.007) ** 2))
S.h += hm * 0.0009 * S.n1(x * 0.28, 0.009) * np.exp(-(((td - 0.026) / 0.010) ** 2))
S.seam((ax - 0.34) * 0.30, y * 0.42, hood & (abs(ax - 0.34) < 0.1), puck=0.0009)
S.seam(y * 0.42 - 0.004, x * 0.2, hood & (y < 0.08), rows=(0.002,))
S.seam(y * 0.42 - 0.27, x * 0.28, hood & (ax < 0.34), puck=0.0008)

P = np.where(hood[..., None], np.stack([x * 0.28, y * 0.42, z * 0 + 9], -1), r)
Q = np.stack([un * 0.55, al * 1.5, (z - zax) * 0.55], -1)
elbow = np.exp(-(((al - 0.285) / 0.085) ** 2))
wrist = np.exp(-(((cuffd - 0.085) / 0.040) ** 2))
bend = elbow + 0.9 * wrist
# 肘は内側へ集まる斜め、脇は付け根からの放射、腰はしぼりから上下へ短く伸びる向き
slant = al + 0.45 * (z - zax) * np.sign(un + 1e-6) + 0.25 * un
E = np.stack([slant / 0.034, un / 0.10, (z - zax) / 0.10], -1)
C = np.stack([(al + 0.3 * un) / 0.021, un / 0.07, (z - zax) / 0.07], -1)
px, py = ax - 0.185, y - 1.235
pit = np.maximum(np.hypot(px, py), 1e-4)
fan = np.stack([px / pit / 0.36, py / pit / 0.36, np.log(pit + 0.03) / 1.1 + np.sign(z) * 4], -1)
gather = np.stack([x / 0.024, (y - 1.065) / 0.075 + np.sign(y - 1.065) * 3, z / 0.024], -1)
long = np.stack([(x + 0.022 + 0.40 * (y - 1.1) * np.tanh((x + 0.022) / 0.06)) / 0.060, y / 0.40, z / 0.080], -1)
hoodq = np.stack([x * 0.28 / 0.09, y * 0.42 / 0.045, z * 0 + 9], -1)
sharp = (
    arm * (0.0046 * elbow + 0.0020) * ridge(E, texel, 31, 0.0095)
    + arm * (0.0031 * wrist + 0.0004) * ridge(C, texel, 32, 0.0065)
    + jac * 0.0030 * np.exp(-((pit / 0.115) ** 2)) * ease((pit - 0.012) / 0.03) * ridge(fan, texel, 33, 0.0075)
    + tor * 0.0030 * np.exp(-abs(y - 1.065) / 0.045) * ridge(gather, texel, 34, 0.0052, 0.8)
    + tor * 0.0022 * ridge(long, texel, 41, 0.0095, 0.10)
    + hood * 0.0015 * ridge(hoodq, texel, 36, 0.0080, 0.35)
)
crease = (
    tor * 0.0006 * crumple(r * [1, 0.55, 1], 0.062, 21)
    + arm * (0.0005 + 0.0007 * bend) * crumple(Q, 0.052, 23)
    + hood * 0.0005 * crumple(P * [1, 0.8, 1], 0.05, 25)
)
crease += sharp
crease *= 1 - np.clip(ca + fm * (fd < 0.047) + hem * (y < 0.82), 0, 1)
S.h += crease
S.h += 0.00010 * noise3(P, 0.013, 1) + 0.0003 * noise3(P, 0.030, 2)
n = calm(flatten(B['nrm'].astype(float)), B['hit'])
conv = convexity(n)
crest = np.clip((S.h - gaussian_filter(S.h, 3)) / 0.0004, -1, 1)
N = height_normal(n * [1.35, 1.35, 1] * 0.5 + 0.5, S.h, texel)
base = np.array([0.350, 0.322, 0.212])
tone = (
    1
    + 0.04 * noise3(P, 0.055, 3)
    + 0.02 * noise3(P, 0.018, 5)
    + 0.04 * conv
    + 0.07 * crest
    + 0.06 * np.clip(crease / 0.0015, -0.5, 1.2)
)
col = base * tone[..., None] * (1 - 0.52 * S.dark[..., None])
col = mix(col, base * 1.45, S.thread * 0.45)
col = mix(col, [0.020, 0.020, 0.018], np.maximum(tape, np.maximum(black, velcro * 0.85)))
metal = np.maximum(teeth, stud)
col = mix(col, [0.09, 0.085, 0.07], metal)
ao = (0.48 + 0.52 * gaussian_filter(B['ao'].astype(float), 4.0)) * (1 - 0.4 * S.dark)
# 折れ線のすぐ脇の谷だけを浅く落とす。広い濃淡にすると暗い筋の模様に戻る
ao = ao * (1 - 0.22 * np.clip((gaussian_filter(sharp, 5) - sharp) / 0.0006, 0, 1))
ao = np.where(hood & (ax > 0.5), np.maximum(ao, 0.80), ao)
rough = 0.56 + 0.05 * noise3(P, 0.02, 6) - 0.03 * conv
rough = rough * (1 - metal) + 0.36 * metal
save(OUT + '/HeroShellColor.png', col, True)
save(OUT + '/HeroShellNormal.png', N)
save(OUT + '/HeroShellSurface.png', np.stack([ao, rough, metal * 0.9], -1))
log('tex')

# 重みは旧い上着から写し、胴に腕の骨が混ざらないよう縫い目で分ける
v, f, uv, R, src = L['v'], L['f'], L['uv'], L['R'], L['src']
op, of, ow = old(['Outer'])
limb = [
    i
    for i, q in enumerate(JN)
    if q.startswith(('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))
]
onarm = ow[of].mean(1)[:, limb].sum(1) > 0.5
w = carry(op, of, ow, v)
warm, wtor = carry(op, of[onarm], ow, v), carry(op, of[~onarm], ow, v)
isj = src < 0.5
# 裾と袖口の縁だけをならす。前端まで含めるとファスナーの歯が崩れる
cd = (abs(R[:, 0]) - c0[0]) * d0[0] + (R[:, 1] - c0[1]) * d0[1] + (R[:, 2] - c0[2]) * d0[2]
sleeve = abs(R[:, 0]) > 0.225
rim = isj & np.where(sleeve, cd < 0.012, R[:, 1] < HEM + 0.012)
rim &= sleeve | (R[:, 2] < 0.02) | (abs(R[:, 0]) > 0.075)
# 走りで蹴った脚の付け根が裾を突き抜けないよう、後ろの裾だけ少し浮かせる
v = v + L['n'] * (0.007 * isj * ~sleeve * (R[:, 2] < 0.03) * ease((0.90 - R[:, 1]) / 0.07))[:, None]
raw = v
v = smooth_edges(v, f, iters=30, reach=2, mask=rim.astype(float))
s = np.where(R[:, 1] > 1.17, abs(R[:, 0]) - (0.181 + (1.40 - R[:, 1]) * 0.035), abs(R[:, 0]) - 0.215)
k = np.where(R[:, 1] > 1.17, ease((s + 0.035) / 0.05), ease((s + 0.008) / 0.010))
k[~isj] = 0
below = ease((1.27 - R[:, 1]) / 0.08)[:, None] * isj[:, None]
w = w * (1 - below) + (warm * k[:, None] + wtor * (1 - k[:, None])) * below
low = R[:, 1] < 1.20
bones = lambda *p: [i for i, q in enumerate(JN) if q.startswith(p)]
# 裾は腿と一緒に動かす。胴だけに付けると、足を前に出したときにパンツが突き抜ける
jp, jf, jw = old(['Jeans'])
hemw = (ease((0.93 - v[:, 1]) / 0.11) * 0.92 * (1 - k) * isj)[:, None]
w = w / np.maximum(w.sum(1, keepdims=True), 1e-6) * (1 - hemw) + carry(jp, jf, jw, v) * hemw
w[:, bones('lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')] *= np.where(isj, 1, 0)[:, None]
w[:, bones('upperarm')] *= np.where(isj & low, k, 1)[:, None]
for sg, sfx in ((1, '_l'), (-1, '_r')):
    wrong = [i for i in bones('upperarm', 'lowerarm', 'hand') if JN[i].endswith(sfx)]
    w[np.ix_(np.nonzero(v[:, 0] * sg < -0.01)[0], wrong)] = 0
hv = ~isj
only = np.zeros(len(JN))
only[bones('spine', 'clavicle', 'neck')] = 1
w[hv] *= only
w[hv, JN.index('spine_03')] += 0.35
w[hv, JN.index('neck_01')] *= 0.5
core = set(bones('spine', 'pelvis', 'clavicle', 'upperarm'))
rest = [i for i in range(len(JN)) if i not in core and not JN[i].startswith(('thigh', 'calf'))]
w[np.ix_(np.nonzero(isj & (s < -0.02) & low)[0], rest)] *= 0.25
# 旧い上着は裾と袖口が触れ合い、重みが混ざっている。残すと、腕を振ったとき袖口の内側が腿に、裾が手に引かれる
lowjac = isj & (R[:, 1] < 1.12)
w[np.ix_(lowjac & sleeve, bones('pelvis', 'spine', 'thigh', 'calf'))] = 0
w[np.ix_(lowjac & ~sleeve, bones('lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))] = 0
w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
A = norm_rows(adjacency(len(v), f))
for _ in range(20):
    w = 0.5 * w + 0.5 * (A @ w)
w /= w.sum(1, keepdims=True)
# 袖口は前腕に付ける。手に付けると、手首を曲げたときに留め具の側が板のように開く
grip = ease((0.16 - cd) / 0.05) * (sleeve & isj)
for sfx in ('_l', '_r'):
    hand = [i for i in bones('hand', 'thumb', 'index', 'middle', 'ring', 'pinky') if JN[i].endswith(sfx)]
    give = w[:, hand] * (0.88 * grip)[:, None]
    w[:, hand] -= give
    w[:, JN.index('lowerarm_twist' + sfx)] += give.sum(1)

# 裾、前端、袖口、フードの開き口を内側へ折り返して厚みを見せる
n = L['n']


def fold(e):
    a = e[0]
    if src[a] > 0.5:
        return R[a][1] > 0.02
    return not (R[a][1] + 0.42 * R[a][2] > 1.44 and abs(R[a][0]) < 0.125)


es = np.array([e for e in boundary(len(v), f) if fold(e)])
ring = np.unique(es)
at = -np.ones(len(v), int)
at[ring] = np.arange(len(ring))
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
# 向きを頂点ごとに決めると、細長い三角形のところで裏返り、縁からとげが出る。縁に沿ってならす
pair = np.concatenate([at[es], at[es][:, ::-1]])
along = norm_rows(coo_matrix((np.ones(len(pair)), (pair[:, 0], pair[:, 1])), shape=(len(ring),) * 2).tocsr())
inn = unit((A @ raw)[ring] - raw[ring])
nr = n[ring]
for _ in range(12):
    inn, nr = unit(inn + along @ inn), unit(nr + along @ nr)
inn = unit(inn - (inn * nr).sum(1, keepdims=True) * nr)
vuv = np.zeros((len(v), 2))
vuv[f.ravel()] = uv.reshape(-1, 2)
auv, cnt = np.zeros((len(v), 2)), np.zeros(len(v))
for a, b in ((0, 1), (1, 2), (2, 0)):
    np.add.at(auv, f[:, a], uv[:, b])
    np.add.at(cnt, f[:, a], 1)
duv = auv / np.maximum(cnt, 1)[:, None] - vuv
duv /= np.maximum(np.linalg.norm(duv, axis=1, keepdims=True), 1e-9)
scale = 1 / (texel * 2048)
N0, M = len(v), len(ring)
v1 = v[ring] - nr * 0.0034 - inn * 0.0008
deep = np.where((src[ring] > 0.5) & (abs(R[ring][:, 0]) > 0.80), 0.004, 0.018)[:, None]
v2 = v[ring] - nr * np.where(src[ring] > 0.5, 0.0085, 0.0040)[:, None] + inn * deep
U1, U2 = vuv[ring] + duv[ring] * 0.0016 * scale, vuv[ring] + duv[ring] * 0.016 * scale
rf, ru = [], []
for a, b in es:
    i, j = at[a], at[b]
    q1 = [(b, vuv[b]), (a, vuv[a]), (N0 + i, U1[i]), (N0 + j, U1[j])]
    q2 = [(N0 + j, U1[j]), (N0 + i, U1[i]), (N0 + M + i, U2[i]), (N0 + M + j, U2[j])]
    for Q in (q1, q2):
        for t in ((0, 1, 2), (0, 2, 3)):
            rf.append([Q[c][0] for c in t])
            ru.append([Q[c][1] for c in t])
V = np.concatenate([v, v1, v2])
WW = np.concatenate([w, w[ring], w[ring]])
F = np.concatenate([f, np.array(rf)])
UV = np.concatenate([uv, np.array(ru)])
nn = normals(V, F)
edge = np.isin(np.arange(N0), ring)[:, None]
nn[:N0] = np.where(edge, nn[:N0], n)
write('Outer', 'HeroShell', split(V, nn, F, UV, WW))
log('done')
