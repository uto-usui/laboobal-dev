"""使う区間を 30 コマ/秒の表に書き出す。

    python export.py <入力のディレクトリ> <区間の一覧.json> <出力のディレクトリ>
"""

import json, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import retarget as R

# 1 コマの並び: 骨ごとの回転の xyz（w は正）、腰の位置、根の速さと向きの変化、接地。
SCALE = dict(rotation=32767, hips=20000, travel=100000, turn=50000)
WIDTH = len(R.BONES) * 3 + 3 + 3 + 1


def subject(name):
    return "neutral" if name.startswith("Neutral") else name.split("_")[0]


def find(root, name):
    return root / ("100style" if name.startswith("Neutral") else "cmu") / f"{name}.bvh"


def habits(root, names):
    """被写体ごとの姿勢の癖。同じ被写体の収録をまとめて平均する。"""
    seen = {}
    for name in names:
        Q, P = R.load(find(root, name))
        for k, v in R.posture(Q, P, R.facing(P)).items():
            seen.setdefault(subject(name), {}).setdefault(k, []).append(v)
    return {
        s: {
            k: np.concatenate(v).mean(0) if sum(map(len, v)) else np.zeros(3)
            for k, v in o.items()
        }
        for s, o in seen.items()
    }


def table(clip, start, end):
    at = np.arange(start, end, 2)
    q = clip["rotations"][at]
    q = q * np.where(q[..., 3:] < 0, -1, 1)
    p, h = clip["path"][at], clip["heading"][at]
    d = np.diff(p, axis=0, append=p[-1:] * 2 - p[-2:-1])
    c, s = np.cos(h), np.sin(h)
    on = clip["contact"][at]
    rows = np.concatenate(
        [
            q[..., :3].reshape(len(at), -1) * SCALE["rotation"],
            clip["hips"][at] * SCALE["hips"],
            np.stack([d[:, 0] * c - d[:, 1] * s, d[:, 1] * c + d[:, 0] * s], -1)
            * SCALE["travel"],
            np.diff(h, append=h[-1:] * 2 - h[-2:-1])[:, None] * SCALE["turn"],
            (on[:, 0] + 2 * on[:, 1])[:, None],
        ],
        1,
    )
    assert rows.shape[1] == WIDTH
    return np.clip(np.round(rows), -32767, 32767).astype("<i2")


def main(root, listing, out):
    cuts = json.loads(Path(listing).read_text())
    names = list(dict.fromkeys(c["clip"] for c in cuts))
    habit = habits(root, names)
    clips = {n: R.retarget(find(root, n), habit[subject(n)]) for n in names}
    blob, info, at = [], [], 0
    for c in cuts:
        clip = clips[c["clip"]]
        n = len(clip["path"])
        a = round(c.get("from", 0.15) * R.FPS)
        b = min(n - 9, round(c["to"] * R.FPS)) if "to" in c else n - 9
        rows = table(clip, a, b)
        entry = dict(id=c.get("id", c["clip"]), start=at, frames=len(rows))
        info.append(entry | ({"stand": c["stand"]} if "stand" in c else {}))
        at += len(rows)
        blob.append(rows)
    out.mkdir(parents=True, exist_ok=True)
    np.concatenate(blob).tofile(out / "matching.bin")
    (out / "matching.json").write_text(
        json.dumps(dict(fps=30, bones=R.BONES, scale=SCALE, clips=info)) + "\n"
    )
    print(f"{len(info)} 区間 {at / 30:.0f} 秒 {(out / 'matching.bin').stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]))
