# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""計算したズボンを、表示用の形に写して描く。GPU も Blender も使わない。布の裏は赤く塗る。

    uv run draw.py <出力の画像か .mp4> <コマ,...> <向き,...> <計算の名前>...

計算の名前に :bone を付けると、骨だけに付けた今のズボンを描く。:legs を付けると、当たり判定の脚も描く。
動画では、コマの番号を「始め,終わり」とみなす。ZOOM は画面の高さ（m）、AT は中心の高さ（m）、
ON は画面の左右の中心に置く骨の名前（何も無ければ pelvis）。
"""

import ctypes
import math
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envelope
import pose

ZOOM, AT = float(os.environ.get("ZOOM", 0.95)), float(os.environ.get("AT", 0.46))
ON = pose.NAMES.index(os.environ.get("ON", "pelvis"))
W, H, SS = 400, 460, 2
ptr = lambda a, t: np.ascontiguousarray(a, t).ctypes.data_as(ctypes.c_void_p)


def library():
    src, lib = Path(__file__).with_name("raster.c"), pose.WORK / "raster.dylib"
    if not lib.exists() or lib.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["clang", "-O3", "-ffast-math", "-shared", "-o", lib, src], check=True)
    return ctypes.CDLL(str(lib))


def shown(M, x, R, T):
    """粗い布 x を、画面と同じ手順で表示用の頂点に写す"""
    bone = pose.skin(M["v"], M["w"], R, T).astype(float)
    return np.array([envelope.dress(M, b, p.astype(float), r, t) for b, p, r, t in zip(bone, x, R, T)])


def cells(job):
    name, mode, angle, frames = job
    lib = library()
    S = np.load(pose.WORK / f"sim-{name}.npz")
    M = dict(np.load(pose.WORK / f"{S['mesh']}.npz"))
    look = np.minimum(frames, len(S["x"]) - 1)
    R, T = S["R"][look], S["T"][look]
    cloth = pose.skin(M["show"], M["show_w"], R, T) if mode == "bone" else shown(M, S["x"][look], R, T)
    parts = [(cloth, M["show_f"], (0.50, 0.50, 0.53), (0.95, 0.1, 0.1))]
    skins = {"boot": (0.86, 0.86, 0.84), "sock": (0.95, 0.75, 0.3)} | ({"legs": (0.4, 0.7, 0.9)} if mode == "legs" else {})
    parts += [(pose.skin(M[f"{k}_v"], M[f"{k}_w"], R, T), M[f"{k}_f"], c, c) for k, c in skins.items()]
    pel, out = pose.NAMES.index("pelvis"), []
    for i in range(len(look)):
        c = R[i, ON] @ pose.REST[ON] + T[i, ON]
        fwd = R[i, pel] @ [0, 0, 1]
        r = math.radians(angle) + math.atan2(fwd[0], fwd[2])
        d, right = np.array([math.sin(r), 0, math.cos(r)]), np.array([math.cos(r), 0, -math.sin(r)])
        w, h = W * SS, H * SS
        depth, img = np.full(w * h, -1e9, np.float32), np.full((w * h, 3), 0.97, np.float32)
        light = d * 0.5 + np.array([0, 0.75, 0]) - right * 0.6
        light /= np.linalg.norm(light)
        for x, t, front, back in parts:
            x = x[i].astype(float)
            p = np.stack([w / 2 + (x - c) @ right * h / ZOOM, h / 2 - (x[:, 1] - AT) * h / ZOOM, (x - c) @ d], 1)
            n = np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]])
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
            lit = 0.25 + 0.75 * np.clip((n * np.sign(n @ d)[:, None]) @ light, 0, 1)
            color = np.concatenate([lit[:, None] * front, lit[:, None] * back], 1)
            lib.raster(ptr(p, np.float32), ptr(t, np.int32), len(t), ptr(color, np.float32), w, h, ptr(depth, np.float32), ptr(img, np.float32))
        out.append((np.clip(img.reshape(H, SS, W, SS, 3).mean((1, 3)), 0, 1) * 255).astype(np.uint8))
    return np.array(out)


if __name__ == "__main__":
    out, frames, angles, *names = sys.argv[1:]
    frames, angles = [int(f) for f in frames.split(",")], [float(a) for a in angles.split(",")]
    movie = out.endswith(".mp4")
    if movie:
        frames = list(range(frames[0], frames[1] + 1))
    library()
    chunk = np.array_split(frames, 4) if movie else [frames]
    jobs = [(*(n.split(":") + [""])[:2], a, c) for n in names for a in angles for c in chunk]
    with ProcessPoolExecutor(4) as pool:
        got = list(pool.map(cells, jobs))
    rows = [np.concatenate(got[i : i + len(chunk)]) for i in range(0, len(got), len(chunk))]
    if not movie:
        Image.fromarray(np.concatenate([np.concatenate(list(r), 1) for r in rows])).save(out, quality=90)
        sys.exit()
    film = np.concatenate(rows, 2)
    size = f"{film.shape[2]}x{film.shape[1]}"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", size, "-r", "60", "-i", "-"]
    subprocess.run([*cmd, "-pix_fmt", "yuv420p", "-crf", "18", out], input=film.tobytes(), check=True)
