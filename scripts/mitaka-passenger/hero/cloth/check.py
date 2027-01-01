# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算した布を 1 本ごとに検査し、外れたものを挙げる。挙がったものだけを look.py で見る。

    uv run check.py <計算の名前>...
"""

import ctypes
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import envelope
import pose
import simulate
from envelope import normals
from measure import loop, signed
from shirt import Shirt
from sleeve import Sleeves

# 検査するコマの間隔
EVERY = 6
# 値の名前、上限。下回るべきものは負の向きに直してある
LIMIT = {
    "裾の長さ 最大 %": 106,
    "裾の長さ 最小 %": -98,
    "伸びた辺 本": 60,
    "体に入った頂点 %": 2.5,
    "パンツに入った頂点 %": 0.5,
    "入れ違い 脇": 120,
    "入れ違い 袖と身頃": 60,
    "脇に見える布の裏 面": 10,
    "後ろの裾で逆を向いた頂点": 15,
    # ページに出る形で測る。袖口を骨に留め、太さを戻したあと
    "前腕の袖の太さ 最小 %": -85,
    "袖の表より外に出た手 cm²": 1,
    "上着の外に出た T シャツ cm²": 1,
}


def library():
    src, lib = Path(__file__).with_name("check.c"), pose.WORK / "check.dylib"
    newest = max(src.stat().st_mtime, src.with_name("solve.c").stat().st_mtime)
    if not lib.exists() or lib.stat().st_mtime < newest:
        subprocess.run(["clang", "-O3", "-ffast-math", "-shared", "-o", lib, src], check=True)
    return ctypes.CDLL(str(lib))


ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
flat = lambda a, t: np.ascontiguousarray(a, t)


def pierce(lib, x, e, t, room=20000):
    """辺が面を貫く組（辺の番号、面の番号）"""
    out = np.empty((room, 2), np.int32)
    n = lib.pierce(ptr(flat(x, np.float32)), ptr(e), len(e), ptr(t), len(t), ptr(out), room)
    return out[: min(n, room)]


def watch(M, layer):
    """脇のまわりの布の面。上着は両面で描かれるので、入れ違うと裏が外から見える"""
    r, t = M["rest"], M["tris"]
    near = (abs(r[:, 0]) > 0.13) & (r[:, 1] > 1.12) & (r[:, 1] < 1.32) & (layer < 4)
    return t[near[t].all(1)]


def lid(M):
    """開いた前をふさぐ面。前から奥の裏地が見えるのは正しい見え方なので、数えない"""
    r, t = M["rest"], M["tris"]
    e, n = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0, return_counts=True)
    rim = np.unique(e[n == 1])
    rim = rim[(rim < int(M["jacket"])) & (r[rim, 2] > 0.02) & (abs(r[rim, 0]) < 0.1)]
    line = []
    for s in (-1, 1):
        k = rim[r[rim, 0] * s > 0]
        k = k[np.argsort(r[k, 1])]
        line.append(k[np.linspace(0, len(k) - 1, 24).round().astype(int)])
    a, b = line
    return np.concatenate([np.stack([a[:-1], b[:-1], b[1:]], 1), np.stack([a[:-1], b[1:], a[1:]], 1)])


def ways():
    a = np.arange(16) * np.pi / 8
    return flat(np.concatenate([np.stack([np.cos(a), 0 * a + y, np.sin(a)], 1) for y in (-0.2, 0.2)]), np.float32)


def measure(name):
    lib = library()
    S = np.load(pose.WORK / f"sim-{name}.npz")
    M = dict(np.load(pose.WORK / f"{S['mesh']}.npz"))
    x, rest, J, t = S["x"], M["rest"], int(M["jacket"]), flat(M["tris"], np.int32)
    layer, _ = simulate.layers(M)
    look = np.unique(np.r_[np.arange(pose.LEAD, len(x), EVERY), len(x) - 1])
    skin = {k: pose.skin(M[f"{k}_v"], M[f"{k}_w"], S["R"][look], S["T"][look]) for k in ("body", "check", "tee")}
    e = flat(np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0), np.int32)
    size = lambda p, e: np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    hem = loop(M["quads"], (M["g_hem"] > 0.5) & (np.arange(len(rest)) < J))
    own = e[(e < J).all(1)]
    own_rest, hem_rest = size(rest, own), size(rest, hem).sum()
    spot, way = watch(M, layer), ways()
    # 後ろの裾から 20 cm までの頂点。骨だけで動かした法線と比べるので、腿と一緒に曲がった向きは数えない
    base = normals(M["v"].astype(float), M["tris"])
    back = np.nonzero((M["v"][:, 1] < M["v"][:, 1].min() + 0.2) & (base[:, 2] < -0.3))[0]
    # 配布中のモデルは、上着の下の胴と上腕の面を持たないので、体は遮る物に入れない
    first = len(rest), len(rest) + len(M["check_v"])
    solid = flat(np.concatenate([t, lid(M), *(M[f"{k}_f"] + o for k, o in zip(("check", "tee"), first))]), np.int32)
    sleeves, shirt, rings, tidy, tee = Sleeves(M, lib), Shirt(M, lib), envelope.rings(M), envelope.tidy(M), envelope.tee(M)
    rows = []
    for i, f in enumerate(look):
        R, T = S["R"][f], S["T"][f]
        D = tidy @ (pose.unskin(x[f : f + 1], M["w"], R[None], T[None])[0] - M["v"])
        plain, worn, _ = envelope.wear(M, None, None, D, R, T, 0, rings, 1, tee)
        page, old = envelope.dress(M, plain, worn, R, T, 1), envelope.dress(M, plain, plain, R, T)
        P = pierce(lib, x[f], e, t)
        a, b = np.sort(np.stack([layer[e[P[:, 0], 0]], layer[t[P[:, 1], 0]]], 1), 1).T
        body, pants = skin["body"][i].astype(float), skin["check"][i].astype(float)
        inside = lambda v, k: 100 * (signed(x[f][:J].astype(float), v, M[f"{k}_f"]) < -0.001).mean()
        p = x[f][spot].astype(float)
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        out = np.empty(len(spot), np.uint8)
        world = flat(np.concatenate([x[f], pants, skin["tee"][i]]), np.float32)
        eye = flat(p.mean(1) - n * 0.001, np.float32)
        lib.bare(ptr(eye), len(spot), ptr(way), len(way), ptr(world), len(world), ptr(solid), len(solid), ptr(out))
        ratio = 100 * size(x[f], hem).sum() / hem_rest
        rows.append(
            [
                ratio,
                -ratio,
                (size(x[f], own) / own_rest > 1.5).sum(),
                inside(body, "body"),
                inside(pants, "check"),
                ((a <= 2) & (b <= 2)).sum(),
                ((a <= 2) & (b == 3) | (a == 3) & (b == 3)).sum(),
                out.sum(),
                (np.einsum("va,va->v", normals(x[f].astype(float), M["tris"])[back], np.einsum("vab,vb->va", pose.blend(S["R"][f], S["T"][f], M["w"][back])[0], base[back])) < 0).sum(),
                -sleeves.girth(page, old, R, T),
                sleeves.bare(page, R, T),
                shirt.outside(page, R, T)[0],
            ]
        )
    return name, look, np.array(rows, float)


if __name__ == "__main__":
    library()
    bad = []
    with ProcessPoolExecutor(6) as pool:
        for name, look, rows in pool.map(measure, sys.argv[1:]):
            print(f"\n{name}: {len(look)} コマを検査")
            for k, (label, top) in enumerate(LIMIT.items()):
                v, s = rows[:, k], -1 if top < 0 else 1
                worst = v.max()
                over = worst > top
                bad += [f"{name}: {label} {s * worst:.1f}（{look[v.argmax()]} コマ目）"] if over else []
                print(f"  {'!!' if over else '  '} {label}: 平均 {s * v.mean():.2f}、最も悪いコマ {s * worst:.2f}（{look[v.argmax()]} コマ目）")
    print("\n絵で見るもの" if bad else "\n外れたものはありません")
    print("\n".join(bad))
