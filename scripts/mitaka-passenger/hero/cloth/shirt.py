"""上着の表の面より外へ出た T シャツの広さと深さを測る。check.py と replay.py が使う。

上着の面から外向きの法線に進み、T シャツに裏側から当たる面を、突き抜けたと数える。前立ての開きから見える
T シャツは、真下に上着の面が無いので数えない。裾の折り返しのように体を向いた面から進むと、T シャツには表から
当たるので、これも数えない。T シャツの外側にもう 1 枚身頃の表がある所は、脇の折り目が中へ入っただけなので除く。
外側にあるのが袖なら、腕を動かすと見えるので数える。初期姿勢でも T シャツが出ている面は除く。

本当に突き抜けた所は、縁で T シャツと上着が交わる。どの面も深く、T シャツとも交わらない所は、裾の下から
T シャツの内側を見上げた面や、胴に入った袖なので数えない。
"""

import numpy as np
import pose
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

# T シャツを探す距離（m）。胴の厚みより短くして、反対側の T シャツを拾わない
REACH = 0.06
# 数える深さ（m）。1 mm より浅くても、数 cm² 広がると穴に見える
DEEP = 0.0001
# これより浅い面があれば、T シャツと交わるかを調べずに数える（m）
EDGE = 0.02
# T シャツの外側に身頃があるかを調べる距離（m）
COVER = 0.1


class Shirt:
    def __init__(self, M, lib):
        self.lib, self.v, self.w = lib, M["tee_v"].astype(float), M["tee_w"]
        f = M["show_f"]
        self.coat, self.tee = np.ascontiguousarray(f, np.int32), np.ascontiguousarray(M["tee_f"], np.int32)
        # 位置が同じ頂点をまとめ、辺を共有する面の組を作る。UV の継ぎ目で面が分かれているため
        _, at = np.unique(M["show"].round(5), axis=0, return_inverse=True)
        t = at.ravel()[f]
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        face = np.tile(np.arange(len(f)), 3)
        k = np.lexsort((e[:, 1], e[:, 0]))
        same = (e[k][1:] == e[k][:-1]).all(1)
        self.next = np.stack([face[k][1:][same], face[k][:-1][same]], 1)
        # T シャツのメッシュは前と脇だけで、袖が無い。腕が胴に入る姿勢では、T シャツが袖の筒の中に来るだけで外からは
        # 見えないので、前腕の袖と、初期姿勢で T シャツから遠い袖は数えない。脇の近くの袖は、身頃との境で見えるので数える
        arm = [i for i, n in enumerate(pose.NAMES) if n.startswith(("lowerarm", "hand"))]
        self.skip = M["show_w"][:, arm].sum(1)[f].mean(1) > 0.5
        arm += [i for i, n in enumerate(pose.NAMES) if n.startswith("upperarm")]
        sleeve = M["show_w"][:, arm].sum(1)[f].mean(1) >= 0.5
        self.trunk = self.coat[~sleeve]
        self.skip |= sleeve & (cKDTree(self.v).query(M["show"][f].mean(1))[0] > REACH)
        still = np.tile(np.eye(3), (len(pose.NAMES), 1, 1)), np.zeros((len(pose.NAMES), 3))
        self.skip |= self.depth(M["show"], *still)[0] > DEEP

    def depth(self, page, R, T):
        """上着の面ごとの、T シャツが外へ出た深さ（m。出ていなければ 0）と、面の広さ（cm²）"""
        a, b, c = (page[self.coat[:, i]].astype(float) for i in range(3))
        n = np.cross(b - a, c - a)
        size = np.linalg.norm(n, axis=1)
        n /= np.maximum(size, 1e-15)[:, None]
        p = (a + b + c) / 3
        tee = pose.skin(self.v, self.w, R[None], T[None])[0]
        far, same = self.cast(tee, self.tee, p, n, REACH)
        out = np.where(same & ~self.skip & (far > 0), far, 0)
        k = np.nonzero(out)[0]
        if len(k):
            _, hidden = self.cast(page, self.trunk, p[k] + n[k] * (out[k] + 1e-4)[:, None], n[k], COVER)
            out[k[hidden]] = 0
        return out, size / 2 * 1e4

    def cast(self, x, faces, p, way, reach):
        """点 p から way の向きに reach まで進んで、初めて当たる面までの距離と、その面に裏側から当たったか"""
        from check import flat, pierce

        k = np.arange(len(p))
        x = flat(np.concatenate([x, p, p + way * reach]), np.float32)
        first = len(x) - 2 * len(p)
        hit = pierce(self.lib, x, flat(np.stack([first + k, first + len(p) + k], 1), np.int32), faces, 400000)
        a, b, c = (x[faces[hit[:, 1], i]].astype(float) for i in range(3))
        m = np.cross(b - a, c - a)
        along = (way[hit[:, 0]] * m).sum(1)
        d = ((a - p[hit[:, 0]]) * m).sum(1) / np.where(abs(along) > 1e-15, along, 1e-15)
        order = np.lexsort((d, hit[:, 0]))
        near = order[np.unique(hit[order, 0], return_index=True)[1]]
        far, same = np.full(len(p), np.inf), np.zeros(len(p), bool)
        far[hit[near, 0]], same[hit[near, 0]] = d[near], along[near] > 0
        return far, same

    def outside(self, page, R, T):
        """ひと続きに突き抜けた、いちばん広い所の面積（cm²）と、いちばん深い所（mm）"""
        d, size = self.depth(page, R, T)
        on = np.nonzero(d > DEEP)[0]
        a, b = self.next[(d[self.next] > DEEP).all(1)].T
        _, part = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (len(d), len(d))), directed=False)
        least = np.full(len(d), np.inf)
        np.minimum.at(least, part[on], d[on])
        far = np.unique(part[on][least[part[on]] >= EDGE])
        if len(far):
            tee = pose.skin(self.v, self.w, R[None], T[None])[0]
            wrong = [k for k in far if not self.meets(page, tee, on[part[on] == k])]
            on = on[~np.isin(part[on], wrong)]
        if not len(on):
            return 0.0, 0.0
        return np.bincount(part[on], size[on]).max(), d[on].max() * 1000

    def meets(self, page, tee, on):
        """上着の面 on が、T シャツと交わるか"""
        from check import flat, pierce

        x, n = flat(np.concatenate([page, tee]), np.float32), len(page)
        a, b = self.coat[on], self.tee + n
        edges = lambda t: flat(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), np.int32)
        return len(pierce(self.lib, x, edges(a), flat(b, np.int32))) + len(pierce(self.lib, x, edges(b), flat(a, np.int32))) > 0
