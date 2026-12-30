# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""計算した布を、初期姿勢の座標での差に直し、主成分で圧縮して書き出す。圧縮の前後の誤差も測る。

    uv run pack.py <主成分の数> <書き出し先。- なら書き出さない> <計算の名前>... [--check 16,32,64]

書き出すのは cloth.bin.gzip と cloth.json。展開したあとの並びは json の parts にある順で、読む側は src/demos/mitaka-station/next/cloth/library.ts。
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np
from scipy.linalg import eigh

sys.path.insert(0, str(Path(__file__).resolve().parent))
import envelope
import pose
from compare import parts

RATE = 30
# 係数の刻み（m）。1 つの頂点では、この値よりずっと小さい
STEP = 0.001


# 手に乗った前の裾が 10 cm より高く持ち上がる収録。布の厚みを変えても直らないので、書き出すときに弱める
HOOKED = {"08_01"}


def load(name):
    S = np.load(pose.WORK / f"sim-{name}.npz")
    k = pose.LEAD
    return dict(name=name, mesh=str(S["mesh"]), opt=json.loads(str(S["options"])), at=S["at"][k:], x=S["x"][k:], R=S["R"][k:], T=S["T"][k:])  # fmt: skip


def components(D, top):
    """D (F,N) の平均と主成分。コマの数のほうが少ないので、コマどうしの積から求める"""
    mean = D.mean(0, dtype=np.float64).astype(np.float32)
    X = D - mean
    n = len(D)
    # 単精度で掛けると、値の小さい主成分の長さが 1 からずれる。倍精度の写しは大きいので、列を分けて掛ける
    part = range(0, X.shape[1], 1024)
    take = lambda k: X[:, k : k + 1024].astype(np.float64)
    G = np.zeros((n, n))
    for k in part:
        a = take(k)
        G += a @ a.T
    val, vec = eigh(G, subset_by_index=[n - min(top, n - 1), n - 1])
    val, vec = val[::-1], vec[:, ::-1]
    live = val > 1e-12
    B = np.concatenate([vec.T @ take(k) for k in part], 1) / np.sqrt(np.where(live, val, 1))[:, None] * live[:, None]
    coef = sum(take(k) @ B[:, k : k + 1024].T for k in part)
    return mean, B.astype(np.float32), coef.astype(np.float32)


def unit(basis):
    """主成分の長さが 1 から離れていたら止める。動かない主成分は 0 のまま"""
    size = np.linalg.norm(basis.astype(np.float64), axis=1)
    bad = np.nonzero((size > 0) & (abs(size - 1) > 0.001))[0]
    if len(bad):
        sys.exit(f"主成分の長さが 1 から離れています: {[(int(k), round(float(size[k]), 5)) for k in bad]}")


def quantize(a, bits, axis=None):
    top = np.maximum(abs(a).max(axis=axis, keepdims=axis is not None), 1e-9)
    size = 2 ** (bits - 1) - 1
    return np.round(a / top * size).astype(np.int8 if bits == 8 else np.int16), top / size


def coarse(coef, basis):
    """係数 (F,K) を 16 bit にする。刻みは、全頂点の動きの二乗和の平方根で STEP まで粗くする。値が小さくまとまり、gzip で縮む"""
    size = np.maximum(abs(coef).max(0, keepdims=True), 1e-9) / 32767
    long = np.linalg.norm(basis, axis=1)
    size = np.maximum(size, np.where(long > 0, STEP / np.where(long > 0, long, 1), 0))
    return np.round(coef / size).astype(np.int16), size


def shown(M, D, R, T):
    """差 D (F,V,3) を表示用の頂点に足し、骨で動かした位置"""
    b = M["bind_b"][None, :, :, None]
    out = np.empty((len(D), len(M["show"]), 3), np.float32)
    for f in range(len(D)):
        p = M["show"] + (D[f][M["bind_i"]] * b[0]).sum(1)
        out[f] = pose.skin(p, M["show_w"], R[f : f + 1], T[f : f + 1])[0]
    return out


def direct(M, x, R, T):
    """計算した布の面に、表示用の形との隔たりをそのまま載せた位置。骨へ戻す手順を通さない"""
    b = M["bind_b"][:, :, None]
    off = M["show"] - (M["v"][M["bind_i"]] * b).sum(1)
    out = np.empty((len(x), len(off), 3), np.float32)
    for f in range(len(x)):
        A, _ = pose.blend(R[f], T[f], M["show_w"])
        out[f] = (x[f][M["bind_i"]] * b).sum(1) + np.einsum("vab,vb->va", A, off)
    return out


def report(title, e, region):
    print(title)
    for k, q in region.items():
        v = e[:, q] * 1000
        print(f"    {k}: 平均 {v.mean():.2f}、上位 1% {np.percentile(v, 99):.1f}、最大 {v.max():.1f} mm")


if __name__ == "__main__":
    args = sys.argv[1:]
    check = []
    if "--check" in args:
        k = args.index("--check")
        check = [int(v) for v in args[k + 1].split(",")]
        args = args[:k] + args[k + 2 :]
    top, out, *names = args
    top = int(top)
    takes = [load(n) for n in names]
    M = dict(np.load(pose.WORK / f"{takes[0]['mesh']}.npz"))
    V = len(M["v"])
    region = {k: q[M["bind_i"][:, 0]] for k, q in parts(M).items()}
    # 誤差を見るコマは、全部で 600 コマほどに間引く。奇数おきなので、保存したコマと、その間のコマの両方が入る
    # 短い収録でも 5 コマは見る
    step = max(7, sum(len(t["at"]) for t in takes) // 600 | 1)
    tidy = envelope.tidy(M)
    # 全部のコマを持つと、本計算では 20 GB を超える。1 本ずつ、残すコマだけを取り出す
    for t in takes:
        raw = (pose.unskin(t["x"], M["w"], t["R"], t["T"]) - M["v"]).astype(np.float32)
        D = np.stack([tidy @ d for d in raw]).astype(np.float32)
        if t["opt"]["clip"] in HOOKED:
            D *= envelope.unhook(M)[:, None].astype(np.float32)
        some = min(step, max(1, ((len(t["at"]) - 1) // 4 - 1) | 1))
        t["q"] = np.arange(0, len(t["at"]), some)
        t["raw"], t["x"] = raw[t["q"]], t["x"][t["q"]].astype(float)
        n = int(np.floor(round((t["at"][-1] - t["at"][0]) * RATE, 4))) + 1
        t["grid"] = t["at"][0] + np.arange(n) / RATE
        f = np.interp(t["grid"], t["at"], np.arange(len(t["at"])))
        i = np.minimum(f.astype(int), len(t["at"]) - 2)
        g = (f - i)[:, None, None].astype(np.float32)
        t["K"] = D[i] * (1 - g) + D[i + 1] * g
        t["D"] = D[t["q"]]
    A = np.concatenate([t.pop("K") for t in takes]).reshape(-1, V * 3)
    print(f"{len(takes)} 本、{len(A)} コマ（{len(A) / RATE:.1f} 秒）、{V} 頂点")
    mean, basis, coef = components(A, max([top, *check]))
    unit(basis)

    def pack(K, bits=8):
        K = min(K, len(basis))
        qb, sb = quantize(basis[:K], bits, 1)
        qc, sc = coarse(coef[:, :K], qb * sb)
        qm, sm = quantize(mean, 16)
        return qm, sm, qb, sb, qc, sc

    def unpack(p):
        qm, sm, qb, sb, qc, sc = p
        return qm * sm + (qc * sc) @ (qb * sb)

    # 圧縮の後は 30 コマ/秒の間を直線でつないで読む
    true = [shown(M, t["D"], t["R"][t["q"]], t["T"][t["q"]]) for t in takes]
    e = np.concatenate([np.linalg.norm(shown(M, t["raw"], t["R"][t["q"]], t["T"][t["q"]]) - direct(M, t["x"], t["R"][t["q"]], t["T"][t["q"]]), axis=2) for t in takes])
    report("骨へ戻して足し直したときの誤差（圧縮なし）", e, region)

    def error(rows):
        es, k = [], 0
        for a, t in zip(true, takes):
            q = t["q"]
            n = len(t["grid"])
            D = rows[k : k + n].reshape(n, V, 3)
            k += n
            f = np.clip((t["at"][q] - t["grid"][0]) * RATE, 0, n - 1)
            i = np.minimum(f.astype(int), n - 2)
            g = (f - i)[:, None, None]
            es.append(np.linalg.norm(shown(M, D[i] * (1 - g) + D[i + 1] * g, t["R"][q], t["T"][q]) - a, axis=2))
        return np.concatenate(es)

    for K in check:
        p = pack(K)
        size = p[0].nbytes + p[2].nbytes + p[4].nbytes
        report(f"主成分 {len(p[2])} 個、8 bit、{size / 1e6:.2f} MB", error(unpack(p)), region)
    if out != "-":
        p = pack(top)
        qm, sm, qb, sb, qc, sc = p
        report(f"書き出す形、主成分 {len(qb)} 個", error(unpack(p)), region)
        # 頂点の重み。多いほうから 6 本の骨だけを使う
        def slim(w, each=6):
            j = np.argsort(-w, axis=1)[:, :each]
            w = np.take_along_axis(w, j, 1)
            return j.astype(np.uint8), np.round(w / w.sum(1, keepdims=True) * 65535).astype("<u2")

        joints, weights = slim(M["w"])
        edge, pants = envelope.rows(M), envelope.points(M)
        pants_joints, pants_weights = slim(M["check_w"][pants])
        sleeve, ring, along, share, girth = envelope.rings(M)
        blocks = dict(
            mean=qm,
            coef=qc,
            rest=M["v"].astype("<f4"),
            tris=M["tris"].astype("<u2"),
            bind=M["bind_i"].astype("<u2"),
            share=np.round(M["bind_b"][:, 1:] * 65535).astype("<u2"),
            basis=qb,
            joints=joints,
            weights=weights,
            edge=edge.astype("<u2"),
            lean=envelope.lean(M, edge).astype("<f4"),
            pants=M["check_v"][pants].astype("<f4"),
            pantsJoints=pants_joints,
            pantsWeights=pants_weights,
            sleeve=sleeve.astype("<u2"),
            ring=ring.astype(np.uint8),
            along=np.stack([along, share], 1).astype("<f4"),
            girth=girth.astype("<f4"),
        )
        # 4 の倍数の長さに切り上げて、読む側で型付き配列をそのまま重ねられるようにする
        raw, at = b"", {}
        for k, a in blocks.items():
            b = np.ascontiguousarray(a).tobytes()
            at[k] = [len(raw), int(a.size)]
            raw += b + b"\0" * (-len(b) % 4)
        clips, k = [], 0
        for t in takes:
            clips.append(dict(id=t["opt"]["clip"], mirrored=bool(t["opt"].get("mirrored")), start=round(float(t["grid"][0]), 4), first=k, frames=len(t["grid"])))  # fmt: skip
            k += len(t["grid"])
        info = dict(rate=RATE, verts=V, shown=len(M["show"]), components=len(qb), mean=float(sm), basis=[float(v) for v in sb.ravel()], coef=[float(v) for v in sc.ravel()], restThickness=True, parts=at, clips=clips)  # fmt: skip
        e = envelope
        info["hull"] = dict(turns=e.TURNS, steps=e.STEPS, low=e.LOW, high=e.HIGH, axis=e.AXIS, slope=e.SLOPE, reach=e.REACH, flat=e.FLAT, again=e.AGAIN, aside=e.ASIDE, each=joints.shape[1], names=pose.NAMES)  # fmt: skip
        out = Path(out)
        out.mkdir(parents=True, exist_ok=True)
        (out / "cloth.bin.gzip").write_bytes(gzip.compress(raw, 9, mtime=0))
        (out / "cloth.json").write_text(json.dumps(info, ensure_ascii=False, separators=(",", ":")) + "\n")
        size = (out / "cloth.bin.gzip").stat().st_size
        print(f"書き出し {len(raw) / 1e6:.2f} MB、gzip {size / 1e6:.2f} MB")
