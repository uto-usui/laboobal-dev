# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""record.mjs が書き出した骨の姿勢に、書き出した布 (cloth.bin) を着せて、パンツの突き抜けと形の飛びを数える。

    uv run replay.py <布のフォルダ> <record.mjs の出力> [布の名前]
"""

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import field
import pose
from measure import signed
from pack import shown


class Cloth:
    """src/demos/mitaka-station/next/cloth/library.ts と同じ読み方"""

    def __init__(self, folder):
        self.info = i = json.loads((Path(folder) / "cloth.json").read_text())
        raw = (Path(folder) / "cloth.bin").read_bytes()
        get = lambda k, t: np.frombuffer(raw, t, i["parts"][k][1], i["parts"][k][0])
        self.mean = get("mean", "<i2") * i["mean"]
        self.basis = get("basis", np.int8).reshape(i["components"], -1) * np.array(i["basis"])[:, None]
        self.coef = get("coef", "<i2").reshape(-1, i["components"]) * np.array(i["coef"])
        self.clips = {}
        for c in i["clips"]:
            self.clips.setdefault((c["id"], c["mirrored"]), []).append(c)

    def at(self, clip):
        ranges = clip and self.clips.get((clip["id"], clip["mirrored"]))
        if not ranges:
            return None
        rate = self.info["rate"]
        far = lambda c: max(c["start"] - clip["time"], clip["time"] - c["start"] - (c["frames"] - 1) / rate, 0)
        c = min(ranges, key=far)
        self.far = far(c)
        f = np.clip((clip["time"] - c["start"]) * rate, 0, c["frames"] - 1)
        i = min(int(f), c["frames"] - 2)
        a = self.coef[c["first"] + i : c["first"] + i + 2]
        return a[0] * (1 - f + i) + a[1] * (f - i)

    def play(self, frames):
        """index.ts と同じつなぎ方で、コマごとの係数と、布の効かせ方 (0〜1) を返す"""
        n = self.info["components"]
        out, amount = np.zeros((len(frames), n)), np.zeros(len(frames))
        rest, last, a, prev, start, leave = np.zeros(n), np.zeros(n), 0.0, None, 0, 0
        self.missing = self.outside = self.legacy = 0
        for i, f in enumerate(frames):
            c = None if f["fallback"] else f["current"]
            goal = self.at(c)
            self.legacy += f["fallback"]
            self.missing += c is not None and goal is None
            self.outside += goal is not None and self.far > 0.05
            before = a
            if goal is None:
                if prev:
                    leave = a
                a = min(a, leave * (1 - f["blend"])) if f["fallback"] else max(0, a - 1 / 24)
                prev = None
            else:
                a = min(1, a + 1 / 24)
                same = prev and prev["id"] == c["id"] and prev["mirrored"] == c["mirrored"] and f["blend"] >= frames[i - 1]["blend"] and abs(c["time"] - prev["time"] - c["rate"] / 60) < 0.05
                if not same:
                    rest = last - goal if before > 0 else 0 * goal
                    start = min(f["blend"], 0.99)
                prev = c
                last = goal + rest * min(1, max(0, (1 - f["blend"]) / (1 - start)))
            out[i], amount[i] = last, a
        return out, amount

    def shape(self, coef, amount):
        return (self.mean + coef @ self.basis).reshape(-1, 3) * amount


def bones(rec):
    m = np.array(rec["rows"]).reshape(len(rec["rows"]), -1, 4, 4).transpose(0, 1, 3, 2)
    m = m[:, [rec["names"].index(n) for n in pose.NAMES]]
    R = m[..., :3, :3]
    return R, m[..., :3, 3] - np.einsum("fjab,jb->fja", R, pose.REST)


if __name__ == "__main__":
    folder, path, *mesh = sys.argv[1:]
    cloth = Cloth(folder)
    rec = json.loads(Path(path).read_text())
    M = dict(np.load(pose.WORK / f"{(mesh or ['mid'])[0]}.npz"))
    R, T = bones(rec)
    coef, amount = cloth.play(rec["frames"])
    low = np.nonzero((M["show"][:, 1] < 1.0) & (abs(M["show"][:, 0]) < 0.24))[0]
    p = M["show"][M["show_f"]]
    N = np.zeros_like(M["show"])
    for k in range(3):
        np.add.at(N, M["show_f"][:, k], np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]))
    low = low[(N[low] * (M["show"][low] * [1, 0, 1])).sum(1) > 0]
    print(f"{len(R)} コマ。今の足運び {cloth.legacy}、布が無い {cloth.missing}、計算した範囲の外 {cloth.outside}")
    look = np.arange(30, len(R), 5)
    pants = pose.skin(M["check_v"], M["check_w"], R[look], T[look]).astype(float)
    grid, at = field.bake(M), field.rows(M)
    ways = {
        "骨だけ": lambda i: np.zeros_like(M["v"]),
        "布": lambda i: cloth.shape(coef[i], amount[i]),
        "布を押し出す": lambda i: field.push(grid, M, at, cloth.shape(coef[i], amount[i]), R[i], T[i], amount=amount[i])[0],
    }
    for name, way in ways.items():
        D = np.array([way(i) for i in look])
        x = shown(M, D, R[look], T[look])[:, low].astype(float)
        g = np.array([signed(x[k], pants[k], M["check_f"]) for k in range(len(look))]) * 1000
        bad = (g < -0.5).mean(1) * 100
        k = int(bad.argmax())
        print(f"{name}: 表の突き抜け 平均 {bad.mean():.2f}%、最も多いコマ {bad.max():.1f}%（{look[k]} コマ目）、最も深い所 {max(0, -g.min()):.1f} mm")
    # 1 コマで形がどれだけ動くか。画面に出す形（押し出したあと）で、切り替わりの跳ねを見る
    D = np.array([ways["布を押し出す"](i) for i in range(len(R))])
    v = np.linalg.norm(np.diff(D, axis=0), axis=2) * 1000
    F = rec["frames"]
    key = lambda f: "今の足運び" if f["fallback"] else (f["current"]["id"], f["current"]["mirrored"]) if f["current"] else None
    turn = [i for i in range(1, len(F)) if key(F[i]) != key(F[i - 1]) or F[i]["blend"] < F[i - 1]["blend"]]
    near = np.zeros(len(v), bool)
    for i in turn:
        near[max(0, i - 1) : i + 12] = True
    q = lambda a: f"平均 {a.mean():.1f}、上位 1% {np.percentile(a, 99):.1f}、最大 {a.max():.0f} mm" if a.size else "なし"
    print(f"1 コマの動き（骨に対して）: 切り替えのあと 0.2 秒 {q(v[near])}。それ以外 {q(v[~near])}。切り替え {len(turn)} 回")
    # 収録の姿勢と、足を留めたあとの姿勢の、腿の向きの差
    leg = [pose.NAMES.index(n) for n in ("thigh_l", "thigh_r")]
    pel = pose.NAMES.index("pelvis")
    ang = []
    for i in look:
        c = rec["frames"][i]["current"]
        if not c or rec["frames"][i]["fallback"]:
            continue
        Rc, _ = pose.world(pose.sample(pose.clip(c["id"], c["mirrored"]), [c["time"]]))
        for j in leg:
            a, b = R[i, pel].T @ R[i, j], Rc[0, pel].T @ Rc[0, j]
            ang.append(np.degrees(np.arccos(np.clip((np.trace(a.T @ b) - 1) / 2, -1, 1))))
    print("収録との腿の向きの差（度）中央値 / 上位 10% / 最大", np.percentile(ang, [50, 90, 100]).round(1))
