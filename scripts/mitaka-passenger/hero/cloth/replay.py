# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy"]
# ///
"""record.mjs が書き出した骨の姿勢に、書き出した布 (cloth.bin.gzip) を着せて、パンツと T シャツの突き抜け、形の飛びを数える。

    uv run replay.py <布のフォルダ> <record.mjs の出力> [布の名前]
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import envelope
import pose
from check import flat, library, ptr
from shirt import Shirt
from sleeve import Sleeves


class Cloth:
    """src/demos/mitaka-station/next/cloth/library.ts と同じ読み方"""

    def __init__(self, folder):
        self.info = i = json.loads((Path(folder) / "cloth.json").read_text())
        raw = gzip.decompress((Path(folder) / "cloth.bin.gzip").read_bytes())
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
        rate, time = self.info["rate"], clip["time"]
        ranges = sorted(ranges, key=lambda c: c["start"])
        end = lambda c: c["start"] + (c["frames"] - 1) / rate
        k = next((k for k, c in enumerate(ranges) if time <= end(c)), len(ranges) - 1)
        b = ranges[k]
        self.far = max(b["start"] - time, time - end(b), 0)
        if k and time < b["start"]:
            a = ranges[k - 1]
            t = (time - end(a)) / (b["start"] - end(a))
            return self.coef[a["first"] + a["frames"] - 1] * (1 - t) + self.coef[b["first"]] * t
        f = np.clip((time - b["start"]) * rate, 0, b["frames"] - 1)
        i = min(int(f), b["frames"] - 2)
        a = self.coef[b["first"] + i : b["first"] + i + 2]
        return a[0] * (1 - f + i) + a[1] * (f - i)

    def play(self, frames):
        """dress.ts と同じつなぎ方で、コマごとの係数と、布の効かせ方 (0〜1) を返す。押し出す割合は self.clear に残す"""
        n = self.info["components"]
        out, amount = np.zeros((len(frames), n)), np.zeros(len(frames))
        rest, last, a, prev, start, leave = np.zeros(n), np.zeros(n), 0.0, None, 0, None
        self.missing = self.outside = self.legacy = 0
        self.clear, clear = np.zeros(len(frames)), 0.0
        for i, f in enumerate(frames):
            c = None if f["fallback"] else f["current"]
            goal = self.at(c)
            self.legacy += f["fallback"]
            self.missing += c is not None and goal is None
            self.outside += goal is not None and self.far > 0.05
            before = a
            if f["fallback"]:
                leave = leave or (a, clear)
                left = 1 - f["blend"]
                a, clear = min(a, leave[0] * left), min(clear, leave[1] * left**2)
            else:
                leave = None
                a, clear = min(1, max(0, a + (1 if goal is not None else -1) / 24)), min(1, clear + 1 / 8)
            if goal is None:
                prev = None
            else:
                same = prev and prev["id"] == c["id"] and prev["mirrored"] == c["mirrored"] and f["blend"] >= frames[i - 1]["blend"] and abs(c["time"] - prev["time"] - c["rate"] / 60) < 0.05
                if not same:
                    rest = last - goal if before > 0 else 0 * goal
                    start = min(f["blend"], 0.99)
                prev = c
                last = goal + rest * min(1, max(0, (1 - f["blend"]) / (1 - start)))
            out[i], amount[i], self.clear[i] = last, a, clear
        return out, amount

    def shape(self, coef, amount):
        return (self.mean + coef @ self.basis).reshape(-1, 3) * amount


def bones(rec):
    m = np.array(rec["rows"]).reshape(len(rec["rows"]), -1, 4, 4).transpose(0, 1, 3, 2)
    m = m[:, [rec["names"].index(n) for n in pose.NAMES]]
    R = m[..., :3, :3]
    return R, m[..., :3, 3] - np.einsum("fjab,jb->fja", R, pose.REST)


# 腰のまわりを広げた図の大きさと、高さの範囲（腰の骨を初期姿勢に戻した座標、m）
WIDE, TALL, LOW, HIGH = 720, 260, 0.62, 1.0


def around(lib, x, t, R, T):
    """腰の縦の軸から外向きに見て、いちばん外の面までの距離（高さ、角度）。面が無い所は負"""
    q = (x - T[envelope.PELVIS]) @ R[envelope.PELVIS]
    z = q[:, 2] - envelope.AXIS
    a = np.arctan2(-q[:, 0], -z)
    p = np.stack([(a / (2 * np.pi) + 0.5) * WIDE, (HIGH - q[:, 1]) / (HIGH - LOW) * TALL, np.hypot(q[:, 0], z)], 1)
    t = t[np.ptp(a[t], axis=1) < 2]
    out = np.full(WIDE * TALL, -1, np.float32)
    lib.outer(ptr(flat(p, np.float32)), ptr(flat(t, np.int32)), len(t), WIDE, TALL, ptr(out))
    return out.reshape(TALL, WIDE)


def outside(coat, pants):
    """上着より外へ出たパンツの面積（cm²）と深さ（mm）。前の開きには上着が無いので数えない"""
    d = np.where((coat > 0) & (pants > 0), pants - coat, 0)
    cell = 2 * np.pi * np.maximum(pants, 0) / WIDE * (HIGH - LOW) / TALL * 1e4
    return (cell * (d > 0.001)).sum(), d.max() * 1000


if __name__ == "__main__":
    folder, path, *mesh = sys.argv[1:]
    cloth = Cloth(folder)
    rec = json.loads(Path(path).read_text())
    M = dict(np.load(pose.WORK / f"{(mesh or ['mid'])[0]}.npz"))
    R, T = bones(rec)
    coef, amount = cloth.play(rec["frames"])
    print(f"{len(R)} コマ。今の足運び {cloth.legacy}、布が無い {cloth.missing}、計算した範囲の外 {cloth.outside}")
    look = range(30, len(R), 2)
    lib = library()
    v = M["show"]
    coat = M["show_f"][((abs(v[:, 0]) < 0.24) & (v[:, 1] < 1.06))[M["show_f"]].all(1)]
    at, pick, rings, sleeves = envelope.rows(M), envelope.points(M), envelope.rings(M) if "sleeve" in cloth.info["parts"] else None, Sleeves(M, lib)
    # 押し出しの値は、ページと同じく布のファイルから取る。今の envelope.py の値で前の布を着せると、比べられない
    hull = cloth.info["hull"]
    envelope.SLOPE, envelope.REACH, envelope.ASIDE = hull["slope"], hull["reach"], hull.get("aside", 1)
    thick = cloth.info.get("restThickness", False)
    pants = {i: around(lib, pose.skin(M["check_v"], M["check_w"], R[i : i + 1], T[i : i + 1])[0], M["check_f"], R[i], T[i]) for i in look}
    # 中に T シャツを着ているのは上着だけ
    shirt, tee = (Shirt(M, lib), envelope.tee(M)) if rings else (None, None)
    # 骨だけ、布、布を押し出したもの（ページと同じ）
    ways = {"骨だけ": (0, False), "布": (1, False), "布を押し出す": (1, True)}
    for name, (use, clear) in ways.items():
        hit, X, arm, out = [], [], [], []
        for i in range(len(R)):
            plain, x, _ = envelope.wear(M, at, pick, use * cloth.shape(coef[i], amount[i]), R[i], T[i], clear * cloth.clear[i], rings, use * amount[i], tee if clear else None)
            # 1 コマの動きから体の移動を除くため、腰の座標で残す
            X.append((x[: int(M["jacket"])] - T[i, envelope.PELVIS]) @ R[i, envelope.PELVIS])
            if shirt and i >= 30 or i in pants:
                page, old = envelope.dress(M, plain, x, R[i], T[i], thick * use * amount[i]), envelope.dress(M, plain, plain, R[i], T[i])
            # T シャツが出るのは 0.1 秒ほどのことがあるので、全コマで数える
            if shirt and i >= 30:
                out.append(shirt.outside(page, R[i], T[i]))
            if i in pants:
                hit.append(outside(around(lib, page, coat, R[i], T[i]), pants[i]))
                arm.append((sleeves.girth(page, old, R[i], T[i]), sleeves.bare(page, R[i], T[i])))
        hit, arm = np.array(hit), np.array(arm)
        a, d = hit.argmax(0)
        print(f"{name}: 上着より外へ出たパンツ 平均 {hit[:, 0].mean():.1f} cm²、最大 {hit[a, 0]:.1f} cm²（{look[a]} コマ目）、最も深い所 {hit[d, 1]:.1f} mm（{look[d]} コマ目）")
        if shirt:
            out = np.array(out)
            a = out[:, 0].argmax()
            print(f"    上着の外に出た T シャツ 1 cm² を超えたコマ {(out[:, 0] > 1).sum()} / {len(out)}、最大 {out[a, 0]:.1f} cm²、深さ {out[a, 1]:.0f} mm（{a + 30} コマ目）")
        a, d = arm[:, 0].argmin(), arm[:, 1].argmax()
        print(f"    前腕の袖の太さ（骨だけの袖に対して） 平均 {arm[:, 0].mean():.0f}%、最小 {arm[a, 0]:.0f}%（{look[a]} コマ目）。袖の表より外に出た手 平均 {arm[:, 1].mean():.2f} cm²、最大 {arm[d, 1]:.1f} cm²（{look[d]} コマ目）")
    # 1 コマで形がどれだけ動くか。画面に出す形（押し出したあと）で、切り替わりの跳ねを見る
    v = np.linalg.norm(np.diff(X, axis=0), axis=2) * 1000
    F = rec["frames"]
    key = lambda f: "今の足運び" if f["fallback"] else (f["current"]["id"], f["current"]["mirrored"]) if f["current"] else None
    turn = [i for i in range(1, len(F)) if key(F[i]) != key(F[i - 1]) or F[i]["blend"] < F[i - 1]["blend"]]
    near = np.zeros(len(v), bool)
    for i in turn:
        near[max(0, i - 1) : i + 12] = True
    q = lambda a: f"平均 {a.mean():.1f}、上位 1% {np.percentile(a, 99):.1f}、最大 {a.max():.0f} mm" if a.size else "なし"
    print(f"1 コマの動き（腰に対して）: 切り替えのあと 0.2 秒 {q(v[near])}。それ以外 {q(v[~near])}。切り替え {len(turn)} 回")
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
