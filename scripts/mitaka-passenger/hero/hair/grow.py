"""主人公の短髪を、束を 3 段に分けて植え、板 1 枚ごとの曲線を書き出す。

blender -b --factory-startup --python-exit-code 1 --python grow.py -- <unpack.mjs の出力> <hair.bin>
座標は GLB と同じで、+y が上、+z が顔の向き、+x が本人の左。頭皮に沿う下毛は今の髪のものを使うので、ここでは作らない。
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

source, target = map(Path, sys.argv[sys.argv.index('--') + 1 :][:2])
rng = np.random.default_rng(1207)
O = np.array([0, 1.606, 0.036])
STEPS = 9
# 位置を int16 に直すときの範囲（m）。geometry.ts と合わせる。
REACH = 0.18


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / max(np.linalg.norm(v), 1e-9)


manifest = json.loads((source / 'manifest.json').read_text())
skin = manifest['meshes']['Skin']


def array(entry, kind):
    return np.fromfile(source / entry['file'], dtype=kind)


points = array(skin['attrs']['POSITION'], np.float32).reshape(-1, 3).astype(float)
faces = array(skin['index'], np.uint32).reshape(-1, 3).astype(int)
joints = array(skin['attrs']['JOINTS_0'], np.uint32).reshape(-1, 4)
weights = array(skin['attrs']['WEIGHTS_0'], np.float32).reshape(-1, 4)
neck_id = [j['name'] for j in manifest['joints']].index('neck_01')
neck_weight = (weights * (joints == neck_id)).sum(1)
faces = faces[(points[:, 1] > 1.42)[faces].all(1)]
scalp = BVHTree.FromPolygons(points.tolist(), faces.tolist())

# 生え際。額から襟足までを、頭の中心から見た方位と仰角で決める。今の髪と同じ値。
AZ = [0, 0.19, 0.32, 0.46, 0.56, 0.70, 0.84, 0.95, 1.07, 1.17, 1.28, 1.46, 1.68, 1.80, 1.93, 2.06, 2.21, 2.49, 2.84, 3.1416]
EL = [0.420, 0.415, 0.405, 0.385, 0.335, 0.220, 0.060, -0.120, -0.330, -0.420, -0.130, 0.020, 0.020, -0.130, -0.430, -0.600, -0.675, -0.725, -0.750, -0.750]


def edge(a):
    s = (a + np.pi) % (2 * np.pi) - np.pi
    line = np.interp(abs(s), AZ, EL)
    # 襟足は左右でそろえず、低い所と高い所を混ぜる。
    nape = ease((abs(s) - 1.95) / 0.4)
    return line + nape * (0.030 * np.sin(s * 7 + 0.8) + 0.022 * np.sin(s * 17 + 2.1) + 0.014 * np.sin(s * 41))


def direction(a, b):
    return np.array([math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)])


def angles(p):
    q = p - O
    return math.atan2(q[0], q[2]), math.atan2(q[1], math.hypot(q[0], q[2]))


def cast(n):
    hit = scalp.ray_cast(Vector(O + n * 0.30), Vector(-n))
    return (np.array(hit[0]), np.array(hit[1])) if hit[0] else (O + n * 0.1, n)


def near(p):
    co, no, _, _ = scalp.find_nearest(Vector(p))
    return np.array(co), np.array(no)


def smooth_normal(p, n):
    """耳の凹凸を拾わないよう、なめらかな楕円体の法線と混ぜる。"""
    e = unit((p - O) / np.array([0.075, 0.105, 0.095]) ** 2)
    return unit(0.35 * n + 0.65 * e)


def waves(count, length, seed):
    r = np.random.default_rng(seed)
    k = r.normal(size=(count, 3))
    k *= 2 * np.pi / (length * r.uniform(0.7, 1.5, count) * np.linalg.norm(k, axis=1))[:, None]
    phase = r.uniform(0, 6.28, count)
    return lambda p: float(np.sin(k @ p + phase).sum() / math.sqrt(count / 2))


# 頭のまるみに沿ってゆっくり変わる向きのずれ。これがないと、つむじから同じ角度で並ぶ。
drift = waves(7, 0.062, 11)
ripple = waves(9, 0.021, 12)
crown_at, _ = cast(direction(np.pi - 0.16, 0.93))


def flow(p, n):
    """頭皮に沿う毛流れ。つむじの近くは渦、離れると放射、襟足は下と中央、前髪は本人の左へ流す。"""
    r = p - crown_at
    r = r - (r @ n) * n
    dist = np.linalg.norm(r)
    r = r / max(dist, 1e-6)
    s = np.cross(n, r)
    f = unit(r + (1.15 * math.exp(-((dist / 0.030) ** 2)) + 0.30 * math.exp(-((dist / 0.075) ** 2))) * s)
    a, b = angles(p)
    low = float(ease((0.35 - b) / 0.5) * ease((abs(a) - 0.8) / 0.4))
    centre = float(ease((-0.30 - b) / 0.35) * ease((abs(a) - 1.9) / 0.4))
    down = np.array([-0.55 * centre * np.sign(p[0]) * min(1, abs(p[0]) / 0.03), -1.0, 0])
    down = down - (down @ n) * n
    f = f * (1 - 0.75 * low) + down * 0.75 * low
    front = float(ease((math.cos(a) - 0.35) / 0.45) * ease((b - 0.2) / 0.3))
    f = f + front * np.array([1.15 + 0.5 * ease((p[0] + 0.04) / 0.07), 0.05, 0.12])
    f = unit(f - (f @ n) * n)
    turn = (0.24 * drift(p) + 0.13 * ripple(p)) * (1 - 0.45 * low)
    return f * math.cos(turn) + np.cross(n, f) * math.sin(turn)


def region(a, b):
    """長さ、立ち上がり角、厚みの上限。"""
    aa = abs((a + np.pi) % (2 * np.pi) - np.pi)
    top = ease((b - 0.42) / 0.45)
    front = ease((0.95 - aa) / 0.35) * ease((b - 0.10) / 0.25)
    side = ease((1 - abs(aa - 1.45) / 0.85) * 1.6) * (1 - ease((b - 0.22) / 0.50))
    nape = ease((aa - 1.8) / 0.3) * ease((-0.12 - b) / 0.65)
    length = 0.035 + 0.009 * top - 0.002 * front - 0.0235 * side - 0.024 * nape
    rise = 0.36 + 0.17 * top + 0.24 * front - 0.30 * side - 0.31 * nape
    volume = 0.0125 + 0.0045 * top + 0.0060 * front - 0.0092 * side - 0.0106 * nape
    corner = ease((1 - abs(aa - 0.80) / 0.42) * 1.6) * (1 - ease((b - edge(a) - 0.1) / 0.5))
    length, volume = length * (1 - 0.22 * corner), volume * (1 - 0.62 * corner)
    back = ease((aa - 1.55) / 0.35)
    fade = (1 - ease((b - edge(a)) / (0.42 + 0.40 * back))) * ease((aa - 0.95) / 0.3)
    length, rise, volume = length * (1 - 0.60 * fade), rise * (1 - 0.85 * fade), volume * (1 - 0.90 * fade)
    return float(length), float(max(rise, 0.05)), float(max(volume, 0.0011))


def whorl(p):
    return math.exp(-((np.linalg.norm(p - crown_at) / 0.028) ** 2))


def grow(p, n, length, rise, volume, turn=0.0, droop=1.15, lift=0.6, loose=0.0):
    # つむじでは毛が四方へ倒れるので、立てると板の側面が見えて角のようになる。
    rise, volume = rise * (1 - 0.42 * whorl(p)), volume * (1 - 0.30 * whorl(p))
    f = flow(p, n)
    f = f * math.cos(turn) + np.cross(n, f) * math.sin(turn)
    s = np.cross(n, f)
    d = f * math.cos(rise) + n * math.sin(rise)
    step = length / (STEPS - 1)
    q = p - n * 0.0008
    path, ups = [q.copy()], [n]
    swing = rng.normal(0, 0.10 + loose)
    for _ in range(1, STEPS):
        q = q + d * step
        co, no = near(q)
        m = smooth_normal(co, no)
        h = (q - co) @ m
        want = flow(co, m) + m * np.clip((volume - h) / volume, -1.2, 0.8) * 0.55
        qa, qb = angles(q)
        hold = float(ease((edge(qa) + 0.10 - qb) / 0.16) * ease((0.80 - abs(qa)) / 0.35))
        d = d + lift * hold * (0.42 * m + np.array([0.22, 0.34, 0.10]))
        d = unit(d + want * 0.30 * droop + np.array([0, -0.10, 0]) * droop + s * swing * 0.25)
        if h < 0.0010:
            q = q + m * (0.0010 - h)
        path.append(q.copy())
        ups.append(m)
    return np.array(path), np.array(ups)


class Grid:
    def __init__(self, cell):
        self.cell, self.items = cell, {}

    def add(self, p, value):
        self.items.setdefault(tuple(np.floor(p / self.cell).astype(int)), []).append((p, value))

    def around(self, p, ring=1):
        k = np.floor(p / self.cell).astype(int)
        span = range(-ring, ring + 1)
        for i in span:
            for j in span:
                for l in span:
                    yield from self.items.get((k[0] + i, k[1] + j, k[2] + l), ())


def nape(a):
    return float(ease((abs(a) - 1.95) / 0.3))


ear = lambda a, b: 1.24 < abs(a) < 1.90 and b < 0.02
inside = lambda margin: lambda a, b: b > edge(a) + margin and not ear(a, b)


def scatter(count, allowed, radius):
    """重なりすぎない根の位置。radius は場所ごとの間隔を返す。"""
    grid, out = Grid(0.012), []
    for _ in range(count * 60):
        if len(out) >= count:
            break
        a, b = rng.uniform(-np.pi, np.pi), math.asin(rng.uniform(-0.82, 1))
        if not allowed(a, b):
            continue
        p, n = cast(direction(a, b))
        gap = radius(a, b)
        if any(np.linalg.norm(p - q) < 0.5 * (gap + g) for q, g in grid.around(p, 1)):
            continue
        grid.add(p, gap)
        out.append((a, b, p, smooth_normal(p, n)))
    return out


# 1 段目: 束の芯。太さを 4〜15 mm でばらつかせ、長さ、向き、毛先のまとまり方も束ごとに変える。
def clump_gap(a, b):
    length, _, _ = region(a, b)
    size = 0.0085 * math.exp(rng.normal(0, 0.42)) * (0.45 + 0.55 * min(1, length / 0.034))
    return float(np.clip(size, 0.0032, 0.0150))


clumps, clump_grid = [], Grid(0.016)
for a, b, p, n in scatter(900, inside(-0.02), clump_gap):
    length, rise, volume = region(a, b)
    free = min(1, length / 0.030)
    size = clump_gap(a, b)
    grown = length * float(np.clip(rng.normal(1.0, 0.17), 0.62, 1.42))
    path, _ = grow(
        p, n, grown, rise * rng.uniform(0.6, 1.5), volume * rng.uniform(0.6, 1.35),
        turn=rng.normal(0, 0.10 + 0.17 * free), loose=0.14,
    )
    clump_grid.add(p, len(clumps))
    clumps.append(dict(path=path, root=p, size=size, scale=grown / length, pull=rng.uniform(0.10, 0.78) * free, phase=rng.random()))


def clump_of(p):
    best = min(
        clump_grid.around(p, 1), key=lambda item: np.linalg.norm(p - item[0]) / clumps[item[1]]['size'], default=None
    )
    return clumps[best[1]] if best else None


cards = []
along = np.linspace(0, 1, STEPS)


def add(path, up, width, tile, arch, flex, phase, fly=False):
    reach = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
    root = path[0]
    width *= 1 - 0.18 * whorl(root)
    i = np.argmin(((points - root) ** 2).sum(1)) if root[1] < 1.60 else None
    cards.append(
        dict(
            path=path, up=up, width=min(width, (0.30 if not fly else 0.09) * reach), tile=tile, arch=arch, flex=flex,
            phase=phase, neck=0.0 if i is None else float(neck_weight[i]), fly=fly,
        )
    )


def gather(path, clump, turn_in):
    """束の芯へ毛先を寄せる。寄せきらず、束の幅を残す。"""
    pull = clump['pull'] * turn_in * ease(along) ** 1.2
    shift = clump['path'] - path
    # 離れた芯へ引っ張ると板が折れるので、寄せる幅を束の太さまでにする。
    far = np.linalg.norm(shift, axis=1, keepdims=True)
    shift = shift * np.minimum(1, 1.4 * clump['size'] / np.maximum(far, 1e-6))
    return path + shift * pull[:, None]


def flexible(length, b):
    return float(np.clip((length - 0.008) / 0.034, 0, 1) * (0.45 + 0.55 * ease((b - 0.1) / 0.5)))


def rim_mix(a, b):
    """縁へ向かうほど毛の少ない画像に替え、地肌へ溶かす。"""
    return float((1 - ease((b - edge(a)) / 0.50)) * ease((abs(a) - 0.95) / 0.3))


# 2 段目: 束を作る板。太い板と細い板を束ごとに混ぜる。
for a, b, p, n in scatter(
    2100, lambda a, b: inside(0.04 + 0.10 * nape(a))(a, b), lambda a, b: 0.0038 * (1 - 0.35 * whorl(cast(direction(a, b))[0]))
):
    length, rise, volume = region(a, b)
    clump = clump_of(p)
    scale = clump['scale'] if clump else 1
    grown = min(length * scale * rng.uniform(0.84, 1.14), 0.052)
    path, up = grow(p, n, grown, rise * rng.uniform(0.7, 1.3), volume * rng.uniform(0.5, 1.25), rng.normal(0, 0.17))
    if clump:
        path = gather(path, clump, rng.uniform(0.6, 1.0))
    size = clump['size'] if clump else 0.007
    width = float(np.clip(size * rng.uniform(0.62, 1.05), 0.0036, 0.0115)) * (0.70 + 0.30 * min(length / 0.04, 1.2))
    thin = rng.random() < rim_mix(a, b) * 1.1
    tile = int(rng.integers(4, 6)) if thin else int(rng.choice([0, 1, 2, 3], p=[0.30, 0.27, 0.23, 0.20]))
    add(path, up, width * (0.75 if thin else 1), tile, 0.22, flexible(grown, b), clump['phase'] if clump else 0.5)

# 3 段目: 束から外れる数十本の毛。
for a, b, p, n in scatter(900, inside(0.03), lambda a, b: 0.0050):
    length, rise, volume = region(a, b)
    grown = min(length * rng.uniform(0.70, 1.42), 0.052)
    path, up = grow(p, n, grown, rise * rng.uniform(0.8, 1.7), volume * rng.uniform(0.7, 1.35), rng.normal(0, 0.34), loose=0.15)
    add(path, up, rng.uniform(0.0034, 0.0078), int(rng.integers(3, 6)), 0.15, flexible(grown, b), rng.random())

# 前髪: 額の上から斜めに下りる。長さと太さの違う房を不規則に置く。
fringe_clump = [(rng.uniform(-0.80, 0.80), rng.uniform(0.55, 1.35), rng.normal(0, 0.30)) for _ in range(17)]
fringe = lambda a, b: abs(a) < 0.80 and edge(a) + 0.006 < b < edge(a) + 0.36
for a, b, p, n in scatter(520, fringe, lambda a, b: 0.0027):
    centre, long, turn = min(fringe_clump, key=lambda c: abs(c[0] - a))
    front = float(ease((edge(a) + 0.16 - b) / 0.14))
    reach = rng.uniform(0.022, 0.038) * (1 - front) + front * (0.014 + 0.015 * float(ease((a + 0.35) / 0.8)))
    reach *= long * (1 - 0.35 * float(ease((abs(a) - 0.45) / 0.25))) * rng.uniform(0.8, 1.2)
    path, up = grow(
        p, n, reach, rng.uniform(0.65, 1.25), rng.uniform(0.008, 0.020), turn + 1.6 * (centre - a) + rng.normal(0, 0.15),
        droop=rng.uniform(0.7, 1.05), lift=rng.uniform(-0.28, 0.35) * (1 - 0.6 * front), loose=0.12,
    )
    broad = rng.random() < 0.45
    add(
        path, up, rng.uniform(0.0050, 0.0082) if broad else rng.uniform(0.0020, 0.0046),
        int(rng.integers(2, 5)) if broad else int(rng.integers(4, 6)), 0.22, 0.55 + 0.45 * front, (centre * 3.7) % 1,
    )

# こめかみ、耳の上、襟足の縁の短い毛。
rim = lambda a, b: (
    abs(a) > 0.55 and edge(a) - (0.03 if abs(a) < 1.2 else 0.03 + 0.045 * nape(a)) < b < edge(a) + (0.34 if abs(a) > 0.9 else 0.20) and not ear(a, b)
)
for a, b, p, n in scatter(1050, rim, lambda a, b: 0.0030 + 0.022 * max(0, edge(a) + 0.02 - b)):
    length, rise, volume = region(a, b)
    grown = float(np.clip(length, 0.0070, 0.017)) * rng.uniform(0.55, 1.45) * (0.62 if b < edge(a) else 1)
    path, up = grow(p, n, grown, rng.uniform(0.06, 0.24), max(volume, 0.0016) * rng.uniform(0.7, 1.5), rng.normal(0, 0.27))
    add(path, up, rng.uniform(0.0026, 0.0062), int(rng.integers(4, 6)), 0.10, 0.05, rng.random())

# 輪郭から出る 1〜3 本の毛。ほとんどは束に沿わせ、少しだけ大きく外す。
for a, b, p, n in scatter(700, inside(-0.02), lambda a, b: 0.0060):
    length, rise, volume = region(a, b)
    stray = rng.random() < 0.16
    grown = min(max(length, 0.008) * rng.uniform(0.60, 1.22), 0.036)
    lift = min(rise * rng.uniform(1.0, 1.7) + (0.22 if stray else 0.04), 0.95)
    path, up = grow(
        p, n, grown, lift, volume * (rng.uniform(1.3, 1.9) if stray else rng.uniform(0.9, 1.4)) + 0.0006,
        rng.normal(0, 0.55 if stray else 0.32), droop=rng.uniform(0.75, 1.15), loose=0.22,
    )
    add(path, up, rng.uniform(0.0007, 0.0017), 6, 0.0, flexible(grown, b) + 0.1, rng.random(), fly=True)


def oct_encode(n):
    n = n / np.abs(n).sum(-1, keepdims=True)
    xy = n[..., :2]
    folded = (1 - np.abs(xy[..., ::-1])) * np.where(xy >= 0, 1, -1)
    return np.where(n[..., 2:] < 0, folded, xy)


# 遠くでは番号が 2、4、8 の倍数の板だけが残る。太い束をその番号に置き、細い毛から先に消す。
# 番号の振り方は geometry.ts と同じで、下毛が使う 1152 未満の 8 の倍数を飛ばす。
slots = np.array([i for i in range(len(cards) + 144) if i % 8 or i >= 1152][: len(cards)])
keep = np.select([slots % 8 == 0, slots % 4 == 0, slots % 2 == 0], [0, 1, 2], 3)
thick = np.array([(-1 if c['fly'] else c['width'] * (1.6 if c['tile'] < 4 else 1)) for c in cards])
order = np.empty(len(cards), int)
order[np.lexsort((rng.random(len(cards)), keep))] = np.argsort(-thick * rng.uniform(0.7, 1.3, len(cards)))
cards = [cards[i] for i in order]
path = np.array([c['path'] for c in cards]) - O
assert np.abs(path).max() < REACH, np.abs(path).max()
# 1 点前との差にすると、値が小さくそろって圧縮が効く。
fixed = np.round(path / REACH * 32767).astype(np.int32)
delta = np.concatenate([fixed[:, :1], np.diff(fixed, axis=1)], 1)
assert np.abs(delta).max() < 32768
up = np.array([c['up'][[0, STEPS // 2, STEPS - 1]] for c in cards])
byte = lambda name, scale: np.clip(np.round([c[name] * scale for c in cards]), 0, 255).astype(np.uint8)
quarter = rng.integers(0, 4, len(cards)).astype(np.uint8)
blob = b''.join(
    [
        np.array([len(cards), STEPS], np.uint32).tobytes(),
        # 同じ種類の値を続けて並べる。
        delta.transpose(1, 2, 0).astype(np.int16).tobytes(),
        np.round(oct_encode(up) * 127).astype(np.int8).transpose(1, 2, 0).tobytes(),
        byte('width', 255 / 0.012).tobytes(),
        (np.array([c['tile'] for c in cards], np.uint8) * 4 + quarter).tobytes(),
        byte('arch', 255).tobytes(),
        byte('flex', 255 / 1.1).tobytes(),
        byte('phase', 255).tobytes(),
        byte('neck', 255).tobytes(),
    ]
)
target.parent.mkdir(parents=True, exist_ok=True)
target.write_bytes(blob)
sizes = np.array([c['size'] for c in clumps]) * 1000
spans = np.linalg.norm(np.diff(path, axis=1), axis=2).sum(1) * 1000
for name, pick in (('束', [not c['fly'] for c in cards]), ('細い毛', [c['fly'] for c in cards])):
    print('>>', name, sum(pick), '本、長さ mm の 5/50/95/100%', np.percentile(spans[pick], [5, 50, 95, 100]).round(1))
print('>> cards', len(cards), 'clumps', len(clumps), 'bytes', len(blob), 'clump mm', np.percentile(sizes, [5, 50, 95]).round(1))
