"""収録の姿勢を 60 コマ/秒で求め、頂点を骨に付けて動かす（Y 上、正面 +Z、m）。NumPy だけで動く。"""

import ctypes
import json
import os
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[4]
WORK = Path(os.environ.get("CLOTH_WORK", ROOT / ".work/cloth")).resolve()
WARDROBE = Path(os.environ.get("HERO_WORK", ROOT / ".work/wardrobe")).resolve()
MOTION = ROOT / "src/demos/mitaka-station/next/motion"
HERO = WORK / "hero"
FPS = 60
VOID = ctypes.c_void_p

INFO = json.loads((MOTION / "matching.json").read_text())
MAN = json.loads((HERO / "manifest.json").read_text())
NODES = [j["node"] for j in MAN["joints"]]
NAMES = [j["name"] for j in MAN["joints"]]
REST = np.array([np.linalg.inv(np.array(j["ibm"]).reshape(4, 4).T)[:3, 3] for j in MAN["joints"]])
PARENT = [NODES.index(j["parent"]) if j["parent"] in NODES else -1 for j in MAN["joints"]]


def order():
    done, out = {-1}, []
    while len(out) < len(NAMES):
        for i, p in enumerate(PARENT):
            if p in done and i not in done:
                out.append(i)
                done.add(i)
    return out


ORDER = order()


def matrix(q):
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack(
        [
            np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1),
            np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
            np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1),
        ],
        -2,
    )


def slerp(a, b, t):
    """t は a, b の先頭の次元と同じ長さ"""
    t = np.reshape(t, np.shape(t) + (1,) * (a.ndim - np.ndim(t)))
    d = (a * b).sum(-1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.clip(abs(d), 0, 1)
    th = np.arccos(d)
    s = np.sin(th)
    near = s < 1e-5
    s = np.where(near, 1, s)
    out = np.where(near, a * (1 - t) + b * t, (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / s)
    return out / np.linalg.norm(out, axis=-1, keepdims=True)


def clip(name, mirrored=False):
    """収録 1 つを、書き出した表のコマ（30 コマ/秒）のまま返す。左右反転は next/motion/library.ts と同じ。"""
    bones, scale = INFO["bones"], INFO["scale"]
    raw = np.fromfile(MOTION / "matching.bin", "<i2").reshape(-1, len(bones) * 3 + 7).astype(float)
    e = next(c for c in INFO["clips"] if c["id"] == name)
    raw = raw[e["start"] : e["start"] + e["frames"]]
    n, k = len(raw), len(bones)
    q = raw[:, : k * 3].reshape(n, k, 3) / scale["rotation"]
    sign = -1 if mirrored else 1
    if mirrored:
        swap = {"_l": "_r", "_r": "_l"}
        q = q[:, [bones.index(b[:-2] + swap[b[-2:]] if b[-2:] in swap else b) for b in bones]]
        q = q * [1, -1, -1]
    q = np.concatenate([q, np.sqrt(np.maximum(0, 1 - (q**2).sum(-1, keepdims=True)))], -1)
    hips = raw[:, k * 3 : k * 3 + 3] / scale["hips"] * [sign, 1, 1]
    dx, dz = raw[:, k * 3 + 3] / scale["travel"] * sign, raw[:, k * 3 + 4] / scale["travel"]
    yaw = np.concatenate([[0], np.cumsum(raw[:, k * 3 + 5] / scale["turn"] * sign)])[:n]
    c, s = np.cos(yaw), np.sin(yaw)
    x = np.concatenate([[0], np.cumsum(dx * c + dz * s)])[:n]
    z = np.concatenate([[0], np.cumsum(dz * c - dx * s)])[:n]
    return dict(q=q, hips=hips, root=np.stack([x, 0 * x, z], -1), yaw=yaw)


def sample(c, at):
    """at（秒）の姿勢。at は配列"""
    f = np.clip(np.asarray(at) * INFO["fps"], 0, len(c["q"]) - 1)
    i = np.minimum(np.floor(f).astype(int), len(c["q"]) - 2)
    t = f - i
    mix = lambda v: v[i] + (v[i + 1] - v[i]) * t.reshape(-1, *[1] * (v.ndim - 1))
    return dict(q=slerp(c["q"][i], c["q"][i + 1], t), hips=mix(c["hips"]), root=mix(c["root"]), yaw=mix(c["yaw"]))


def world(p):
    """姿勢 p から、骨ごとの回転 (F,J,3,3) と、初期位置の頂点に足す移動 (F,J,3) を求める"""
    n = len(p["q"])
    local = np.tile(np.eye(3), (n, len(NAMES), 1, 1))
    for i, b in enumerate(INFO["bones"]):
        local[:, NAMES.index(b)] = matrix(p["q"][:, i])
    half = p["yaw"] / 2
    turn = matrix(np.stack([0 * half, np.sin(half), 0 * half, np.cos(half)], -1))
    R, T = np.empty_like(local), np.empty((n, len(NAMES), 3))
    for j in ORDER:
        a = PARENT[j]
        if a < 0:
            R[:, j] = turn @ local[:, j]
            T[:, j] = np.einsum("fab,fb->fa", turn, p["hips"]) + p["root"]
        else:
            R[:, j] = R[:, a] @ local[:, j]
            T[:, j] = T[:, a] + np.einsum("fab,b->fa", R[:, a], REST[j] - REST[a])
    return R, T - np.einsum("fjab,jb->fja", R, REST)


def blend(R, T, w):
    """頂点ごとの行列。w は (V,J)。1 コマぶんの R, T を渡す"""
    return np.einsum("vj,jab->vab", w, R), w @ T


def skin(v, w, R, T):
    out = np.empty((len(R), len(v), 3), np.float32)
    for f in range(len(R)):
        A, b = blend(R[f], T[f], w)
        out[f] = np.einsum("vab,vb->va", A, v) + b
    return out


def unskin(x, w, R, T):
    """動かしたあとの頂点 x (F,V,3) を、初期姿勢の座標に戻す"""
    out = np.empty(x.shape, np.float32)
    for f in range(len(R)):
        A, b = blend(R[f], T[f], w)
        out[f] = np.linalg.solve(A, (x[f] - b)[..., None])[..., 0]
    return out


SETTLE, MOVE, CRUISE = 20, 40, 15
LEAD = SETTLE + MOVE + CRUISE


def bind(n):
    pel = REST[NAMES.index("pelvis")]
    q = np.tile([0.0, 0, 0, 1], (n, len(INFO["bones"]), 1))
    return dict(q=q, hips=np.tile(pel, (n, 1)), root=np.zeros((n, 3)), yaw=np.zeros(n))


def take(name, mirrored=False, start=0.0, end=None, rate=1.0):
    """初期姿勢から収録の先頭へ移り、そのまま収録を流す 1 本。先頭の LEAD コマが助走で、足は滑ってよい。"""
    if name == "bind":
        n = int(round((end or 1) * FPS))
        return bind(n), np.zeros(n)
    c = clip(name, mirrored)
    last = (len(c["q"]) - 1) / INFO["fps"]
    end = last if end is None else min(end, last)
    at = start + np.arange(int(round((end - start) / rate * FPS)) + 1) * rate / FPS
    p = sample(c, np.minimum(at, end))
    b = bind(LEAD)
    e = np.clip((np.arange(LEAD) - SETTLE) / MOVE, 0, 1)
    e = e * e * (3 - 2 * e)
    lead = {k: np.empty_like(b[k]) for k in b}
    lead["q"] = slerp(b["q"], np.tile(p["q"][:1], (LEAD, 1, 1)), e)
    lead["hips"] = b["hips"] + (p["hips"][:1] - b["hips"]) * e[:, None]
    lead["yaw"] = np.full(LEAD, p["yaw"][0])
    # 助走の終わりで、収録の先頭と同じ速さになっているようにする。
    v = (p["root"][3] - p["root"][0]) / 3
    back = np.cumsum(e[::-1])[::-1]
    lead["root"] = p["root"][0] - v * back[:, None]
    return {k: np.concatenate([lead[k], p[k]]) for k in b}, np.concatenate([np.full(LEAD, at[0]), at])
