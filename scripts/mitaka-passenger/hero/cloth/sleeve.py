"""画面に出る袖の太さと、袖の表より外に出た手の面積を測る。check.py と replay.py が使う。

太さは断面の外側の周りの長さなので、一部だけのへこみは表れない。面積は、前腕を軸にした円筒に投影した値。
"""

import numpy as np
import pose
from scipy.spatial import ConvexHull

# 前腕に沿って太さを測る所（ひじ 0、手首 1）と、測る帯の幅の半分（m）
AT, BAND = (0.2, 0.35, 0.5, 0.65), 0.015
# 前腕のまわりを広げた図の大きさと、手首から測った範囲（m）
WIDE, LONG, NEAR, END = 360, 90, -0.12, 0.03


def skin():
    """ページに出る肌のうち、ひじから先"""
    get = lambda k, t: np.fromfile(pose.HERO / f"Skin.{k}.bin", t)
    p = get("POSITION", np.float32).reshape(-1, 3).astype(float)
    j, v = get("JOINTS_0", np.uint32).reshape(-1, 4), get("WEIGHTS_0", np.float32).reshape(-1, 4)
    w = np.zeros((len(p), len(pose.NAMES)))
    for k in range(4):
        np.add.at(w, (np.arange(len(p)), j[:, k]), v[:, k])
    f = get("index", np.uint32).reshape(-1, 3).astype(int)
    fore = w[:, [i for i, n in enumerate(pose.NAMES) if n.startswith(("lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))]]
    f = f[(fore.sum(1) > 0.5)[f].all(1)]
    used, f = np.unique(f, return_inverse=True)
    return p[used], w[used] / w[used].sum(1, keepdims=True), f.reshape(-1, 3)


def flat(a, t):
    return np.ascontiguousarray(a, t)


class Sleeves:
    def __init__(self, M, lib):
        self.lib, self.hand, self.sides = lib, skin(), []
        p, _, f = self.hand
        for s, sign in (("l", 1), ("r", -1)):
            arm = [i for i, n in enumerate(pose.NAMES) if n.endswith("_" + s) and n.startswith(("upperarm", "lowerarm", "hand"))]
            on = M["show_w"][:, arm].sum(1) > 0.5
            ends = [pose.NAMES.index(f"{n}_{s}") for n in ("lowerarm", "hand")]
            self.sides.append((ends, np.nonzero(on)[0], M["show_f"][on[M["show_f"]].all(1)], f[(p[f][:, :, 0] * sign > 0).all(1)]))

    def axis(self, ends, R, T):
        a, b = (R[i] @ pose.REST[i] + T[i] for i in ends)
        d = b - a
        size = np.linalg.norm(d)
        d = d / size
        u = np.cross(d, np.eye(3)[abs(d).argmin()])
        u /= np.linalg.norm(u)
        return a, d, u, np.cross(d, u), size

    def girth(self, x, old, R, T):
        """前腕の袖のまわりの長さの、骨だけで動かした袖 old に対する割合（%）。左右のいちばん細い所"""
        out = []
        for ends, at, _, _ in self.sides:
            a, d, u, v, size = self.axis(ends, R, T)
            for t in AT:
                both = []
                for p in (x, old):
                    q = p[at] - a
                    q = q[abs(q @ d - t * size) < BAND]
                    both.append(ConvexHull(np.stack([q @ u, q @ v], 1)).area)
                out.append(100 * both[0] / both[1])
        return min(out)

    def wrap(self, p, f, frame):
        """前腕の軸から見て、いちばん外の面までの距離（長さ方向、角度）。面が無い所は負"""
        a, d, u, v, size = frame
        q = p - a
        x, y = q @ u, q @ v
        turn, row = np.arctan2(y, x), (q @ d - size - NEAR) / (END - NEAR) * LONG
        # 角度の継ぎ目をまたぐ面は、両端に 1 回ずつ描く
        cross = np.ptp(turn[f], axis=1) > np.pi
        up = np.where(turn < 0, turn + 2 * np.pi, turn)
        n = len(p)
        turn = np.concatenate([turn, up, up - 2 * np.pi])
        f = np.concatenate([f[~cross], f[cross] + n, f[cross] + 2 * n])
        grid = np.stack([(turn / (2 * np.pi) + 0.5) * WIDE, np.tile(row, 3), np.tile(np.hypot(x, y), 3)], 1)
        out = np.full(WIDE * LONG, -1, np.float32)
        ptr = lambda a: a.ctypes.data_as(pose.VOID)
        self.lib.outer(ptr(flat(grid, np.float32)), ptr(flat(f, np.int32)), len(f), WIDE, LONG, ptr(out))
        return out

    def bare(self, x, R, T):
        """袖の表より 1 mm 以上外に出た、手首と手の面積（cm²）。袖口より先は数えない"""
        p, w, _ = self.hand
        hand, total = pose.skin(p, w, R[None], T[None])[0].astype(float), 0
        for ends, _, sleeve, f in self.sides:
            frame = self.axis(ends, R, T)
            cloth, under = self.wrap(x, sleeve, frame), self.wrap(hand, f, frame)
            cell = 2 * np.pi * np.maximum(under, 0) / WIDE * (END - NEAR) / LONG * 1e4
            total += (cell * ((cloth > 0) & (under > cloth + 0.001))).sum()
        return total
