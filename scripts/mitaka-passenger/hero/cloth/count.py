# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""random.mjs が書き出した操作の全コマに布を着せ、上着の外へ出た T シャツを数える。

    uv run count.py <布のフォルダ> <random.mjs の出力のフォルダ> <始めの種> <終わりの種>
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import envelope
import pose
from check import library
from replay import Cloth
from shirt import Shirt

keep, thin = {}, {}


def blend(R, T, w):
    """pose.blend と同じ値を、0 の重みを飛ばして速く求める"""
    m = thin.setdefault(id(w), (w, csr_matrix(w)))[1]
    return (m @ R.reshape(len(R), 9)).reshape(-1, 3, 3), m @ T


class Picked:
    """envelope.wear() が毎コマ同じ点の重みを取り出すので、1 度だけ取り出して使い回す"""

    def __init__(self, w, pick):
        self.w = np.array(w[pick])

    def __getitem__(self, _):
        return self.w


def load(folder, seed):
    """replay.py の Cloth.play() に渡す値と、骨の姿勢"""
    frames = json.loads((Path(folder) / f"{seed}.json").read_text())["frames"]
    m = np.fromfile(Path(folder) / f"{seed}.bin", "<f4").reshape(len(frames), len(pose.NAMES), 3, 4).astype(float)
    R = m[..., :3]
    T = m[..., 3] - np.einsum("fjab,jb->fja", R, pose.REST)
    return [{"current": {"id": i, "mirrored": k, "time": t, "rate": r} if i else None, "blend": b, "fallback": f} for i, k, t, r, b, f in frames], R, T


def prepare(folder):
    pose.blend = blend
    M, lib, cloth = dict(np.load(pose.WORK / "mid.npz")), library(), Cloth(folder)
    hull = cloth.info["hull"]
    envelope.SLOPE, envelope.REACH, envelope.ASIDE = hull["slope"], hull["reach"], hull["aside"]
    pick = envelope.points(M)
    keep.update(M=M, cloth=cloth, shirt=Shirt(M, lib), rings=envelope.rings(M), at=envelope.rows(M), pick=pick, tee=envelope.tee(M))
    M["check_w"] = Picked(M["check_w"], pick)


def count(job):
    folder, records, seed = job
    if not keep:
        prepare(folder)
    M, cloth = keep["M"], keep["cloth"]
    frames, R, T = load(records, seed)
    coef, amount = cloth.play(frames)
    rows = []
    for i in np.nonzero(amount)[0]:
        plain, x, _ = envelope.wear(M, keep["at"], keep["pick"], cloth.shape(coef[i], amount[i]), R[i], T[i], cloth.clear[i], keep["rings"], amount[i], keep["tee"])
        page = envelope.dress(M, plain, x, R[i], T[i], amount[i])
        rows.append((seed, i + 1, *keep["shirt"].outside(page, R[i], T[i])))
    return rows, cloth.missing


if __name__ == "__main__":
    folder, records, first, last = sys.argv[1:]
    # C の部分は、並べて走らせる前に 1 度だけコンパイルしておく
    library()
    with ProcessPoolExecutor(6) as pool:
        got = list(pool.map(count, [(folder, records, seed) for seed in range(int(first), int(last) + 1)]))
    r = np.array([row for rows, _ in got for row in rows])
    print(f"種 {first}〜{last}: 布を着た {len(r)} コマ、布の無い収録 {sum(n for _, n in got)} コマ。上着の外に出た T シャツ 1 cm² を超えたコマ {(r[:, 2] > 1).sum()}、最大 {r[:, 2].max():.1f} cm²")
    for seed, frame, area, deep in r[np.argsort(-r[:, 2])[:8]]:
        if area > 1:
            print(f"    種 {seed:.0f} の {frame:.0f} コマ目 {area:.1f} cm²、深さ {deep:.0f} mm")
