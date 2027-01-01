"""短髪を植える。つむじから放射状に流し、頭頂は立ち上げ、耳の上と襟足は短く寝かせる。
板は 1 枚 48 三角形（横 3 × 縦 8）。間引きは番号の倍数で選ぶので、下毛を 8 の倍数に置く。"""

import sys, os, json

sys.path.insert(0, os.path.dirname(__file__))
from export import *

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(51)
O = np.array([0, 1.606, 0.036])
d, idx, _ = raw('Skin')
sp, sf = d['POSITION'][:, :3].astype(float), idx.astype(int)
use = sp[:, 1] > 1.42
sf = sf[use[sf].all(1)]
hull = BVHTree.FromPolygons(sp.tolist(), sf.tolist())

# 生え際: 額から襟足まで、中心から見た仰角。襟足は後ろの首の途中で止める
AZ = np.array(
    [
        0,
        0.19,
        0.32,
        0.46,
        0.56,
        0.70,
        0.84,
        0.95,
        1.07,
        1.17,
        1.28,
        1.46,
        1.68,
        1.80,
        1.93,
        2.06,
        2.21,
        2.49,
        2.84,
        3.1416,
    ]
)
EL = np.array(
    [
        0.420,
        0.415,
        0.405,
        0.385,
        0.335,
        0.220,
        0.060,
        -0.120,
        -0.330,
        -0.420,
        -0.130,
        0.020,
        0.020,
        -0.130,
        -0.430,
        -0.600,
        -0.675,
        -0.725,
        -0.750,
        -0.750,
    ]
)


def edge(a):
    a = abs((a + np.pi) % (2 * np.pi) - np.pi)
    return np.interp(a, AZ, EL) + 0.018 * np.sin(a * 23) * (a > 2)


def direction(a, b):
    return np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], -1)


def angles(p):
    q = p - O
    return np.arctan2(q[..., 0], q[..., 2]), np.arctan2(q[..., 1], np.hypot(q[..., 0], q[..., 2]))


def cast(n):
    hit = hull.ray_cast(Vector(O + n * 0.30), Vector(-n))
    return (np.array(hit[0]), np.array(hit[1])) if hit[0] else (O + n * 0.1, n)


def near(p):
    co, no, _, dist = hull.find_nearest(Vector(p))
    return np.array(co), np.array(no)


# 頭皮の向きは耳の凹凸を拾わないよう、なめらかな楕円体の法線と混ぜる
def smooth_normal(p, n):
    e = (p - O) / np.array([0.075, 0.105, 0.095]) ** 2
    e /= np.linalg.norm(e)
    m = 0.35 * n + 0.65 * e
    return m / np.linalg.norm(m)


WH = direction(np.array(np.pi - 0.16), np.array(0.93))
WHP, _ = cast(WH)


def flow(p, n):
    """頭皮に沿う毛流れ。つむじの近くは渦、離れると放射、襟足は真下、前髪は本人の左へ流す"""
    r = p - WHP
    r -= (r @ n) * n
    dist = np.linalg.norm(r)
    r /= max(dist, 1e-6)
    s = np.cross(n, r)
    swirl = 1.15 * math.exp(-((dist / 0.030) ** 2)) + 0.30 * math.exp(-((dist / 0.075) ** 2))
    f = r + swirl * s
    a, b = angles(p)
    down = np.array([0, -1.0, 0]) - (-n[1]) * n
    low = ease((0.35 - b) / 0.5) * ease((abs(a) - 0.8) / 0.4)
    f = f / np.linalg.norm(f) * (1 - 0.75 * low) + down * 0.75 * low
    front = ease((math.cos(a) - 0.35) / 0.45) * ease((b - 0.2) / 0.3)
    f = f + front * np.array([1.15 + 0.5 * ease((p[0] + 0.04) / 0.07), 0.05, 0.12])
    f -= (f @ n) * n
    return f / max(np.linalg.norm(f), 1e-6)


def region(a, b):
    """長さ、立ち上がり角、厚みの上限を場所で決める"""
    aa = abs((a + np.pi) % (2 * np.pi) - np.pi)
    top = ease((b - 0.42) / 0.45)
    front = ease((0.95 - aa) / 0.35) * ease((b - 0.10) / 0.25)
    side = ease((1 - abs(aa - 1.45) / 0.85) * 1.6) * (1 - ease((b - 0.22) / 0.50))
    nape = ease((aa - 1.8) / 0.3) * ease((-0.12 - b) / 0.65)
    length = 0.034 + 0.009 * top - 0.002 * front - 0.0235 * side - 0.025 * nape
    rise = 0.36 + 0.17 * top + 0.24 * front - 0.30 * side - 0.33 * nape
    volume = 0.0120 + 0.0045 * top + 0.0060 * front - 0.0092 * side - 0.0108 * nape
    # 刈り上げ: 縁に近いほど短く寝かせ、襟足ともみあげを地肌へ溶かす
    back = ease((aa - 1.55) / 0.35)
    # 額の角の毛は短く。長いと眉の横へ垂れる
    corner = ease((1 - abs(aa - 0.80) / 0.42) * 1.6) * (1 - ease((b - edge(a) - 0.1) / 0.5))
    length, volume = length * (1 - 0.22 * corner), volume * (1 - 0.62 * corner)
    near = 1 - ease((b - edge(a)) / (0.42 + 0.40 * back))
    fade = near * ease((aa - 0.95) / 0.3)
    length, rise, volume = length * (1 - 0.62 * fade), rise * (1 - 0.9 * fade), volume * (1 - 0.92 * fade)
    return length, max(rise, 0.05), max(volume, 0.0011)


SEG = 8
pts_, nrm_, tan_, uv_, idx_, ids, wroot = [], [], [], [], [], [], []


def card(path, up, width, tile, bundle, arch=0.18, u0=0, u1=1, v0=0.004, v1=0.985, taper=0.55):
    path = np.asarray(path)
    n = len(path)
    fwd = np.gradient(path, axis=0)
    fwd /= np.linalg.norm(fwd, axis=1, keepdims=True)
    side = np.cross(fwd, up)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6)
    face = np.cross(side, fwd)
    s = np.linspace(-1, 1, 4)
    t = np.linspace(0, 1, n)
    # 短い毛が幅の広い板になると、根元がうろこのように並んで見える
    reach = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
    width = min(width, 0.26 * reach)
    taper = taper * (0.12 + 0.88 * ease((reach - 0.012) / 0.02))
    w = width * (1 - (1 - taper) * t**1.5) * (0.3 + 0.7 * ease(t / 0.3)) / 2
    base = len(np.concatenate(pts_)) if pts_ else 0
    P = (
        path[:, None]
        + side[:, None] * (s[None, :, None] * w[:, None, None])
        - face[:, None] * ((s**2)[None, :, None] * w[:, None, None] * arch)
    )
    soft = up + face * 0.35
    N = soft[:, None] + side[:, None] * s[None, :, None] * 0.38
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    T = np.repeat(side[:, None], 4, 1)
    T = T - (T * N).sum(-1, keepdims=True) * N
    T /= np.linalg.norm(T, axis=-1, keepdims=True)
    # シェーダーは -B を根から先の向きとして読む
    sign = -np.sign((np.cross(N, T) * fwd[:, None]).sum(-1))
    U = (tile + 0.012 + 0.976 * (u0 + (u1 - u0) * (s + 1) / 2)) / 8
    pts_.append(P.reshape(-1, 3))
    nrm_.append(N.reshape(-1, 3))
    tan_.append(np.concatenate([T, sign[..., None]], -1).reshape(-1, 4))
    uv_.append(np.stack(np.broadcast_arrays(U[None, :], (v0 + (v1 - v0) * t)[:, None]), -1).reshape(-1, 2))
    g = np.arange(n * 4).reshape(n, 4) + base
    q = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 4)
    idx_.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
    ids.append(np.full(n * 4, float(bundle)))
    wroot.append(np.repeat(path[:1], n * 4, 0))


def grow(p, n, length, rise, volume, jitter, droop=1.15, steps=SEG + 1, lift=0.6):
    f = flow(p, n)
    s = np.cross(n, f)
    ang = rng.normal(0, jitter)
    f = f * math.cos(ang) + s * math.sin(ang)
    d_ = f * math.cos(rise) + n * math.sin(rise)
    step = length / (steps - 1)
    q = p - n * 0.0008
    path, ups = [q.copy()], [n]
    swing = rng.normal(0, 0.10)
    for i in range(1, steps):
        q = q + d_ * step
        co, no = near(q)
        m = smooth_normal(co, no)
        h = (q - co) @ m
        g_ = flow(co, m)
        want = g_ + m * np.clip((volume - h) / volume, -1.2, 0.8) * 0.55
        # 前髪は額へ垂らさず、生え際の手前で前と横へ逃がす
        qa, qb = angles(q)
        hold = ease((edge(qa) + 0.10 - qb) / 0.16) * ease((0.80 - abs(qa)) / 0.35)
        d_ = d_ + lift * hold * (0.42 * m + np.array([0.22, 0.34, 0.10]))
        d_ = d_ + want * 0.30 * droop + np.array([0, -0.10, 0]) * droop + s * swing * 0.25
        d_ /= np.linalg.norm(d_)
        if h < 0.0010:
            q = q + m * (0.0010 - h)
        path.append(q.copy())
        ups.append(m)
    return np.array(path), np.array(ups)


def roots(count, sel, gap):
    """重なりすぎない根の位置。候補から遠いものを残す"""
    out, cells = [], {}
    tries = 0
    while len(out) < count and tries < count * 60:
        tries += 1
        a, b = rng.uniform(-np.pi, np.pi), math.asin(rng.uniform(-0.82, 1))
        if not sel(a, b):
            continue
        p, n = cast(direction(np.array(a), np.array(b)))
        key = tuple(np.floor(p / gap).astype(int))
        close = any(
            np.linalg.norm(p - q) < gap
            for i in range(-1, 2)
            for j in range(-1, 2)
            for k in range(-1, 2)
            for q in cells.get((key[0] + i, key[1] + j, key[2] + k), [])
        )
        if close:
            continue
        cells.setdefault(key, []).append(p)
        out.append((a, b, p, smooth_normal(p, n)))
    return out


ear = lambda a, b: 1.24 < abs(a) < 1.90 and b < 0.02
jobs = []
# 下毛: 頭に沿う面を 2 枚。方位 48 × 高さ 24 の格子を 3 × 8 の板に分ける
for shell, lift in ((0, 0.0009), (1, 0.28)):
    for i in range(24):
        for k in range(3):
            aa = np.linspace(i, i + 1, 4) / 24 * 2 * np.pi - np.pi
            jobs.append(('cap', shell, lift, aa, k))
caps = len(jobs)
bundle = 0
for _, shell, lift, aa, k in jobs:
    P, N, T, UV = [], [], [], []
    for r in range(9):
        t = 1 - (k * 8 + r) / 24
        for a in aa:
            lo = edge(a) + (0.0 if shell == 0 else 0.10)
            b = lo + (np.pi / 2 - lo) * t**1.0
            p, n = cast(direction(np.array(a), np.array(b)))
            m = smooth_normal(p, n)
            _, _, vol = region(a, b)
            rim = ease((b - lo) / 0.22)
            p = p + m * (lift if shell == 0 else 0.0006 + vol * lift * rim)
            f = flow(p, m)
            side = np.cross(f, m)
            side /= np.linalg.norm(side)
            P.append(p)
            N.append(m)
            sign = -np.sign(np.cross(m, side) @ f)
            T.append(np.r_[side, sign])
            tip = ease(
                (b - lo) / (0.22 + 0.15 * ease((abs(a) - 1.8) / 0.4))
            )
            fold = lambda v: abs((v % 2) - 1)
            UV.append(
                [
                    (7 + 0.03 + 0.94 * fold(a * 4.0)) / 8,
                    0.97 - 0.55 * tip + 0.25 * fold(b * 3) * tip,
                ]
            )
    base = len(np.concatenate(pts_)) if pts_ else 0
    pts_.append(np.array(P))
    nrm_.append(np.array(N))
    tan_.append(np.array(T))
    uv_.append(np.array(UV))
    g = np.arange(36).reshape(9, 4) + base
    q = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 4)
    idx_.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
    ids.append(np.full(36, float(bundle)))
    wroot.append(np.array(P))
    bundle += 8

cards = []


def sparse(a, b, tile, width):
    """縁へ向かうほど、毛の少ない列と細い板に替えて地肌へ溶かす"""
    near = (1 - ease((b - edge(a)) / 0.50)) * ease((abs(a) - 0.95) / 0.3)
    return (int(rng.integers(5, 7)) if rng.random() < near * 1.1 else tile), width * (1 - 0.25 * near)


inside = lambda m: lambda a, b: b > edge(a) + m and not ear(a, b)
for a, b, p, n in roots(1500, inside(0.05), 0.0043):
    length, rise, volume = region(a, b)
    k = rng.uniform(0.80, 1.22)
    path, up = grow(p, n, length * k, rise * rng.uniform(0.75, 1.25), volume * rng.uniform(0.55, 1.25), 0.20)
    tile, width = sparse(
        a, b, int(rng.integers(0, 4)), rng.uniform(0.0062, 0.0102) * (0.72 + 0.28 * min(length / 0.04, 1.2))
    )
    cards.append((path, up, width, tile, 0.22))
for a, b, p, n in roots(820, inside(0.03), 0.0050):
    length, rise, volume = region(a, b)
    path, up = grow(
        p,
        n,
        length * rng.uniform(0.85, 1.35),
        rise * rng.uniform(0.9, 1.5),
        volume * rng.uniform(0.8, 1.15),
        0.26,
    )
    tile, width = sparse(a, b, int(rng.integers(4, 6)), rng.uniform(0.0052, 0.0085))
    cards.append((path, up, width, tile, 0.15))
# 頭頂から前にかけて立つ房。輪郭に短い毛先の段を作る
crown = lambda a, b: b > 0.62 and b > edge(a) + 0.2
for a, b, p, n in roots(150, crown, 0.0085):
    length, rise, volume = region(a, b)
    path, up = grow(
        p,
        n,
        length * rng.uniform(0.75, 1.10),
        rng.uniform(0.50, 0.78),
        volume * rng.uniform(1.0, 1.35),
        0.34,
        droop=1.0,
    )
    cards.append((path, up, rng.uniform(0.0040, 0.0064), int(rng.integers(4, 7)), 0.25))
# 前髪: 額の上から斜めに下りる
fringe = lambda a, b: abs(a) < 0.78 and edge(a) + 0.02 < b < edge(a) + 0.36
for a, b, p, n in roots(260, fringe, 0.0036):
    path, up = grow(
        p,
        n,
        rng.uniform(0.022, 0.040) * (1 - 0.35 * ease((abs(a) - 0.45) / 0.25)),
        rng.uniform(0.95, 1.30),
        rng.uniform(0.013, 0.021),
        0.34,
        droop=0.7,
        lift=rng.uniform(-0.05, 0.40),
    )
    cards.append((path, up, rng.uniform(0.0048, 0.0082), int(rng.integers(4, 7)) if b < edge(a) + 0.10 else int(rng.integers(2, 6)), 0.22))
# 額の縁がまっすぐ切りそろって見えないよう、長さの違う細い束を斜めに下ろす
wisp = lambda a, b: abs(a) < 0.66 and edge(a) - 0.01 < b < edge(a) + 0.14
for a, b, p, n in roots(300, wisp, 0.0026):
    # 本人の左へ行くほど長い
    reach = 0.011 + 0.013 * ease((a + 0.35) / 0.8)
    path, up = grow(
        p,
        n,
        reach * rng.uniform(0.7, 1.45),
        rng.uniform(0.55, 0.95),
        rng.uniform(0.007, 0.013),
        0.30,
        droop=1.0,
        lift=rng.uniform(-0.30, 0.0),
    )
    cards.append((path, up, rng.uniform(0.0030, 0.0050), int(rng.integers(5, 7)), 0.22))
# 生え際の短い毛と、輪郭の浮き毛
rim = lambda a, b: (
    abs(a) > 0.75 and edge(a) - (0.03 if abs(a) < 1.2 else -0.02) < b < edge(a) + (0.30 if abs(a) > 0.9 else 0.10)
    and not ear(a, b)
)
for a, b, p, n in roots(620, rim, 0.0040):
    length, rise, volume = region(a, b)
    path, up = grow(p, n, np.clip(length, 0.0085, 0.016) * rng.uniform(0.7, 1.35), 0.12, 0.0016, 0.22)
    tile = int(rng.integers(5, 7)) if abs(a) > 1.2 else int(rng.integers(4, 6))
    cards.append((path, up, rng.uniform(0.0036, 0.0060), tile, 0.10))
# こめかみ: 前髪と横の刈り込みの間を、後ろ下がりの短い毛でつなぐ
temple = lambda a, b: 0.50 < abs(a) < 1.25 and edge(a) + 0.01 < b < edge(a) + 0.42
for a, b, p, n in roots(420, temple, 0.0034):
    length, rise, volume = region(a, b)
    path, up = grow(
        p,
        n,
        max(length * 0.8, 0.017) * rng.uniform(0.75, 1.25),
        0.16,
        max(volume, 0.0030) * rng.uniform(0.8, 1.3),
        0.26,
    )
    cards.append((path, up, rng.uniform(0.0040, 0.0066), int(rng.integers(4, 7)), 0.15))
for a, b, p, n in roots(110, inside(0.12), 0.0090):
    length, rise, volume = region(a, b)
    path, up = grow(
        p, n, length * rng.uniform(1.0, 1.5), rise * 1.4, volume * rng.uniform(1.1, 1.6), 0.45, droop=0.85
    )
    cards.append((path, up, rng.uniform(0.0100, 0.0160), 6, 0.1))

order = rng.permutation(len(cards))
free = (i for i in range(10**6) if i % 8 or i >= bundle)
for i in order:
    path, up, width, tile, arch = cards[i]
    card(path, up, width, tile, next(free), arch)
P, N, T = np.concatenate(pts_), np.concatenate(nrm_), np.concatenate(tan_)
UV, F, ID, R = np.concatenate(uv_), np.concatenate(idx_), np.concatenate(ids), np.concatenate(wroot)
# 番号に欠番があるとテストの約束に合わないので、下毛の倍数を保ったまま詰まっているか確かめる
u = np.unique(ID)
assert (u == np.arange(len(u))).all(), 'bundle ids must be contiguous'
op, of, ow = old(['Skin'])
near_ = op[:, 1] > 1.40
remap = -np.ones(len(op), int)
remap[near_] = np.arange(near_.sum())
of = of[near_[of].all(1)]
cards_root, inv = np.unique(np.round(R, 5), axis=0, return_inverse=True)
w = carry(op[near_], remap[of], ow[near_], cards_root)[inv.ravel()]
j, w = limit(w / w.sum(1, keepdims=True))
UV[:, 1] = 1 - UV[:, 1]
a = dict(
    POSITION=(P, np.float32),
    NORMAL=(N, np.float32),
    TANGENT=(T, np.float32),
    TEXCOORD_0=(UV, np.float32),
    _BUNDLE=(ID, np.float32),
    JOINTS_0=(j, np.uint8),
    WEIGHTS_0=(w, np.float32),
    index=(F, np.uint32),
)
for k, (v, ty) in a.items():
    np.ascontiguousarray(v.astype(ty)).tofile(f'{OUT}/HairCards.{k}.bin')
json.dump(
    dict(
        name='HairCards',
        material='HairCards',
        attrs=[k for k in a if k != 'index'],
        count=len(P),
        tris=len(F),
    ),
    open(f'{OUT}/HairCards.json', 'w'),
)
print(
    '>> hair cards',
    len(cards),
    'caps',
    caps,
    'verts',
    len(P),
    'tris',
    len(F),
    'tangent sign',
    np.unique(T[:, 3], return_counts=True),
)
