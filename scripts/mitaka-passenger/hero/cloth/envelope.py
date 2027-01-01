"""再生のときに、粗い布を骨で動かしたあとの位置で、裾をパンツの外へ押し出し、表示用の頂点へ移す。

足を床に留める処理で、腿の向きは収録から 6 度ほど変わる。計算した布はその変化を知らない。
next/cloth/wear.ts と index.ts のシェーダーも同じ手順で動く。

押し出しは、パンツの点から、腰の縦の軸を中心にした包みを作り、その外へ出す。包みの半径は、
どの点からも傾き SLOPE で下がるので、腿と腿のあいだに布が落ち込まない。
"""

import numpy as np
import pose

PELVIS = pose.NAMES.index("pelvis")
# 包みの格子。角度と高さの数、高さの範囲（腰の骨を初期姿勢に戻した座標、m）
TURNS, STEPS, LOW, HIGH = 72, 20, 0.62, 1.0
# 包みを広げる傾きと、布を離しておく距離（m）。急にすると、後ろへ引いた腿の上で布が棚のように張り出し、
# 上を向いた所だけが空の色になって、汚れのように見える
SLOPE, MARGIN = 0.6, 0.012
# 押す頂点の上の端と、余裕を弱め始める高さ（裁断の座標、m）。パンツの上の端 0.971 より上に置く
TOP, FADE = 1.05, 1.0
# 1 つの点が包みを広げる範囲（m）
REACH = 0.12
# 点のまわりを平らにする範囲（m）。格子の目の半分より狭いと、目のあいだで包みがやせる
FLAT = 0.012
# 軸の近くでは押す向きが 1 コマで大きく回るので、裁断の向きをこの長さだけ混ぜる（m）
LEAN = 0.05
# 2 回目に押すときに混ぜる割合
AGAIN = 0.2
# 前で押すときに、横へ動かす割合。放射状に押すと、前端の角が横へずれて斜めに欠ける
ASIDE = 0.2
# T シャツの外へ出す処理。初期姿勢の座標での、縦の軸の前後の位置と、表の高さの範囲（m）、角度と高さの数
TEE = dict(axis=0.0, low=0.78, high=1.5, turns=72, steps=37)
# T シャツから離しておく距離と、表を広げる範囲、傾き（m）
TEE_MARGIN, TEE_REACH, TEE_SLOPE = 0.01, 0.06, 0.6
# 腕と腿の骨。脇の前と裾では、上着のほうが T シャツより腕や腿に付いて動くので、初期姿勢で離しても、動かすと重なる
TEE_ARM, TEE_LEG = ("upperarm", "lowerarm", "hand"), ("thigh",)
# その重みに応じて足す距離（m）と、押す量を弱め始める重み、押さなくなる重み
TEE_LOOSE = 0.05
TEE_ARM_FADE, TEE_LEG_FADE = (0.7, 1.0), (0.3, 0.7)
# 上腕が胴の内側へ寄ると、袖の付け根の前の布が T シャツの中へ入る。寄るほど、その腕の重みに応じて足す距離（m）と、
# 足し始める向きと足し終わる向き。向きは、胴から見た肩から肘への単位ベクトルの、外向きの成分。いつも足すと、脇の布が重なる
TEE_TUCK = 0.012
TEE_INWARD = (-0.02, -0.06)
# 押す量を隣の頂点へ広げる回数。押した所の端で布が折れて、脇にギザギザの継ぎ目が見えるのを防ぐ
TEE_SPREAD = 4
# 初めから近い所では、初期姿勢の隙間までしか離さない。布がずれた先では骨の重みが T シャツと違うので、ずれの長さのこの割合を足す
TEE_SLIDE = 0.3
# 当てる頂点の、いちばん後ろの位置（m）。T シャツの面は前と脇にしか無いが、脇腹の布は 8 cm ほど前へずれて来る
TEE_BACK = -0.08
# 当てる頂点の上の端（m）。これより上の襟ぐりは骨に留めてあり、肩では軸から外への向きが面の向きと合わない
TEE_TOP = 1.38
# 布の厚みを面の向きに合わせて回す隔たりと、回すのをやめる隔たり（m）
NEAR, FAR = 0.012, 0.03
# 軸の前後の位置（m）
AXIS = -0.01
# 袖口へ近づくほど布の差を 0 にし、骨に留める範囲。手首から腕に沿った距離（m）
CUFF = -0.12, -0.05
# 袖の中心のずれだけを 0 に戻す範囲（m）。しわと同じ範囲で戻すと、袖が手首の手前で急に曲がり、袖口の上がふくらんで見える
BEND = -0.24, -0.05
# 襟ぐりへ近づくほど布の差を 0 にする範囲。フードと向かい合う縁からの距離（m）。
# フードの付け根は骨に留まっているので、襟ぐりだけがずれると、間から中の服が見える。身頃とフードの両側に掛ける
NECK = 0.02, 0.10
# 腕を大きく振る収録で、前の裾が手に乗って持ち上がるのを弱める範囲。裁断した形の高さ（m）で、下では布の差を part 倍にする。
# 前身頃だけを弱めると、脇で裾が裂けて見えるので、裾の全周に掛ける
HOOK = dict(part=0.2, low=0.85, high=1.35)
# 袖の輪切りの間隔（m）と、太さの下限（初期姿勢の太さに対する割合）
SLICE, FULL = 0.04, 0.97
# 太さを戻し始める所と、戻しきる所。上腕の付け根からひじまでの割合。脇では布が腕と胴に挟まれて薄くなる
ARM = 0.2, 0.45


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def cuff(M, span):
    """頂点ごとの、布の差を残す割合。袖口で 0 にする"""
    v, bone, out = M["v"].astype(float), pose.NAMES.index, np.ones(len(M["v"]))
    for s, sleeve in arms(M):
        b, c = (pose.REST[bone(f"{n}_{s}")] for n in ("lowerarm", "hand"))
        wrist = (v - c) @ unit(c - b)
        out[sleeve] = 1 - ease((wrist[sleeve] - span[0]) / (span[1] - span[0]))
    return out


def torso(M):
    """袖とフードを除く身頃の頂点か"""
    arm = [i for i, n in enumerate(pose.NAMES) if n.startswith(("upperarm", "lowerarm", "hand"))]
    return (np.arange(len(M["v"])) < int(M["jacket"])) & (M["w"][:, arm].sum(1) < 0.5)


def unhook(M):
    """頂点ごとの、布の差を残す割合。裾の全周で弱める"""
    share = HOOK["part"] + (1 - HOOK["part"]) * ease((M["rest"][:, 1] - HOOK["low"]) / (HOOK["high"] - HOOK["low"]))
    return np.where(torso(M), share, 1)


def edges(M):
    """辺の両端の頂点と、辺を使う面の数。1 なら布の端"""
    t = M["tris"]
    e, n = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0, return_counts=True)
    return *e.T, n


def neck(M):
    """頂点ごとの、布の差を残す割合。襟ぐりで 0 にする"""
    v, jacket = M["v"].astype(float), int(M["jacket"])
    a, b, count = edges(M)
    rim = np.unique(np.r_[a[count == 1], b[count == 1]])
    far = lambda a, b: np.sqrt(((a[:, None] - b) ** 2).sum(2)).min(1)
    own = rim[rim < jacket]
    seam = own[far(v[own], v[rim[rim >= jacket]]) < 0.03]
    return ease((far(v, v[seam]) - NECK[0]) / (NECK[1] - NECK[0]))


def tidy(M):
    """布の差に掛け、袖口と襟ぐりで骨に留める行列（頂点×頂点）"""
    from scipy import sparse

    k, i, u, *_ = rings(M)
    ring = sparse.csr_matrix((np.r_[1 - u, u], (np.r_[k, k], np.r_[i, i + 1])), (len(M["v"]), i.max() + 2))
    middle = ring @ sparse.diags(1 / np.asarray(ring.sum(0))[0]) @ ring.T
    fold, bend = cuff(M, CUFF), cuff(M, BEND)
    return (sparse.diags(neck(M)) @ (sparse.diags(fold) + sparse.diags(bend - fold) @ middle)).tocsr()


def arms(M):
    """左右の袖の頂点"""
    for s in "lr":
        arm = [i for i, n in enumerate(pose.NAMES) if n.endswith("_" + s) and n.startswith(("upperarm", "lowerarm", "hand"))]
        yield s, np.nonzero((np.arange(len(M["v"])) < int(M["jacket"])) & (M["w"][:, arm].sum(1) > 0.5))[0]


def rings(M):
    """袖の輪切り。頂点の番号、前の輪切りの番号、次の輪切りの割合、太さを戻す割合、輪切りごとの太さの下限"""
    v, bone, out, first = M["v"].astype(float), pose.NAMES.index, [], 0
    for s, sleeve in arms(M):
        a, b, c = (pose.REST[bone(f"{n}_{s}")] for n in ("upperarm", "lowerarm", "hand"))
        size = np.linalg.norm(b - a)
        up, low = (v[sleeve] - a) @ unit(b - a), (v[sleeve] - b) @ unit(c - b)
        along = np.where(low > 0, size + low, np.minimum(up, size))
        on = along > ARM[0] * size
        k, along = sleeve[on], along[on]
        # 端に頂点の少ない輪切りを作らないよう、間隔を袖の長さに合わせる
        long = np.ptp(along)
        u = (along - along.min()) / long * round(long / SLICE)
        i = np.minimum(u.astype(int), round(long / SLICE) - 1)
        out.append((k, i + first, u - i, ease((along / size - ARM[0]) / (ARM[1] - ARM[0]))))
        first += i.max() + 2
    k, i, t, share = map(np.concatenate, zip(*out))
    if (np.bincount(i, 1 - t, first) + np.bincount(i + 1, t, first)).min() < 1:
        raise ValueError("頂点の足りない輪切りがあります。SLICE を広げてください")
    return k, i, t, share, FULL * slices(k, i, t, v)[1]


def slices(k, i, t, x):
    """袖の輪切りの中心を結んだ線から、頂点までの向きと、輪切りごとの太さ（線からの距離の二乗平均の平方根）"""
    count = i.max() + 2
    add = lambda f: np.stack([np.bincount(i, (1 - t) * c, count) + np.bincount(i + 1, t * c, count) for c in f.T], 1)
    total = add(np.ones((len(k), 1)))
    middle = add(x[k]) / total
    away = x[k] - middle[i] * (1 - t)[:, None] - middle[i + 1] * t[:, None]
    return away, np.sqrt(add((away**2).sum(1, keepdims=True)) / total)[:, 0]


def fill(rings, x, amount):
    """細くなった袖を、輪切りの中心から広げる。前腕のひねりが違う収録を混ぜると、布どうしが打ち消し合って縮む"""
    k, i, t, share, least = rings
    away, size = slices(k, i, t, x)
    more = np.maximum(0, least / np.maximum(size, 1e-6) - 1)
    x[k] += away * ((more[i] * (1 - t) + more[i + 1] * t) * share * amount)[:, None]


def points(M, size=0.022):
    """包みを作る、画面に出るパンツの点。size ごとに 1 点へ間引き、いちばん外側の点を残す"""
    v = M["check_v"].astype(float)
    ok = np.nonzero((v[:, 1] > 0.5) & (v[:, 1] < HIGH + 0.02))[0]
    cell = np.floor(v[ok] / size).astype(int)
    out = np.hypot(v[ok, 0], v[ok, 2] - AXIS)
    order = np.argsort(-out, kind="stable")
    _, first = np.unique(cell[order], axis=0, return_index=True)
    return np.sort(ok[order[first]])


def rows(M):
    """押し出す頂点（袖とフードを除く、腰から下）"""
    r = M["rest"]
    return np.nonzero((np.arange(len(r)) < int(M["jacket"])) & (abs(r[:, 0]) < 0.235) & (r[:, 1] < TOP))[0]


def lean(M, at):
    """頂点ごとの、混ぜる向き (x, z) と、パンツから離す距離"""
    side = M["rest"][at][:, [0, 2]] - [0, AXIS]
    side *= LEAN / np.linalg.norm(side, axis=1, keepdims=True)
    # 上の端で段が付かないように、余裕だけを弱める
    margin = MARGIN * np.clip((TOP - M["rest"][at, 1]) / (TOP - FADE), 0, 1)
    return np.concatenate([side, margin[:, None]], 1)


def envelope(p):
    """包みの半径（高さ、角度）。p は腰の座標でのパンツの点"""
    a = np.arctan2(p[:, 0], p[:, 2] - AXIS)
    r = np.hypot(p[:, 0], p[:, 2] - AXIS)
    turn = np.arange(TURNS) * 2 * np.pi / TURNS
    y = np.linspace(LOW, HIGH, STEPS)
    # 点から角度で離れた所では、点までの距離ではなく、弧の長さで下げる
    d = abs((turn[:, None] - a + np.pi) % (2 * np.pi) - np.pi) * r
    out = np.empty((STEPS, TURNS))
    for i in range(STEPS):
        gap = np.hypot(d, y[i] - p[:, 1])
        out[i] = np.where(gap < REACH, r - SLOPE * np.maximum(0, gap - FLAT), 0).max(1)
    return out


def push(M, at, hull, q):
    """腰の座標での布の位置 q を、包みの外へ出す量（V,3）"""
    # 裁断の向きを混ぜると、押したあとの角度が包みを読んだ角度とずれ、腿の縁で中に残る。
    # 1 回押すと軸から離れるので、2 回目は混ぜる量を減らし、そのときの角度で読み直す
    first = shove(M, at, hull, q, 1)
    return first + shove(M, at, hull, q + first, AGAIN)


def shove(M, at, hull, q, part):
    x, z = q[:, 0], q[:, 2] - AXIS
    side = lean(M, at) * [part, part, 1]
    dx, dz = x + side[:, 0], z + side[:, 1]
    k = np.maximum(np.hypot(dx, dz), 1e-6)
    dx, dz = dx / k, dz / k
    r = x * dx + z * dz
    u = (np.arctan2(dx, dz) / (2 * np.pi) * TURNS) % TURNS
    v = np.clip((q[:, 1] - LOW) / (HIGH - LOW) * (STEPS - 1), 0, STEPS - 1.001)
    i, j = np.floor(u).astype(int) % TURNS, v.astype(int)
    s, t, n = u - np.floor(u), v - v.astype(int), (i + 1) % TURNS
    far = (hull[j, i] * (1 - s) + hull[j, n] * s) * (1 - t) + (hull[j + 1, i] * (1 - s) + hull[j + 1, n] * s) * t
    deep = np.maximum(0, far + side[:, 2] - r)
    # 重なった布の順番を保つため、深いものほど少しだけ内側に残す
    move = (deep - 0.1 * np.minimum(deep, 0.04)) 
    mx = dx * (1 - (1 - ASIDE) * np.maximum(0, dz))
    # 向きを変えた分だけ長く動かし、放射状に測った深さを保つ
    move /= np.maximum(mx * dx + dz * dz, 0.5)
    return np.stack([mx * move, 0 * move, dz * move], 1)


def tee(M):
    """T シャツの外側の、軸からの距離の表（高さ、角度）と、当てる頂点、離す距離、初期姿勢の隙間、押す割合、隣の頂点の平均、左右の腕の重み。1 度だけ作る"""
    g, p = TEE, M["tee_v"].astype(float)
    r, a = np.hypot(p[:, 0], p[:, 2] - g["axis"]), np.arctan2(p[:, 0], p[:, 2] - g["axis"])
    turn = np.arange(g["turns"]) * 2 * np.pi / g["turns"]
    d = abs((turn[:, None] - a + np.pi) % (2 * np.pi) - np.pi) * r
    table = np.empty((g["steps"], g["turns"]))
    for i, y in enumerate(np.linspace(g["low"], g["high"], g["steps"])):
        gap = np.hypot(d, y - p[:, 1])
        table[i] = np.where(gap < TEE_REACH, r - TEE_SLOPE * np.maximum(0, gap - FLAT), 0).max(1)
    v = M["v"].astype(float)
    far, own, _, _ = beyond(table, v)
    arm, leg = (M["w"][:, [i for i, n in enumerate(pose.NAMES) if n.startswith(b)]].sum(1) for b in (TEE_ARM, TEE_LEG))
    both = np.stack([M["w"][:, [i for i, n in enumerate(pose.NAMES) if n.startswith(TEE_ARM) and n.endswith(d)]].sum(1) for d in ("_l", "_r")], 1)
    fade = lambda x, low, high: 1 - ease((x - low) / (high - low))
    share = fade(arm, *TEE_ARM_FADE) * fade(leg, *TEE_LEG_FADE)
    at = np.nonzero((share > 0) & (v[:, 1] > g["low"]) & (v[:, 1] < TEE_TOP) & (v[:, 2] > TEE_BACK))[0]
    return table, at, TEE_MARGIN + TEE_LOOSE * (arm + leg)[at], (own - far)[at], share[at], around(M), both[at]


def inward(R, T):
    """左右の上腕が、胴の内側へ寄った割合（0〜1）"""
    chest, out = pose.NAMES.index("spine_03"), []
    joint = lambda n: R[n] @ pose.REST[n] + T[n]
    for d in ("_l", "_r"):
        shoulder, elbow = pose.NAMES.index("upperarm" + d), pose.NAMES.index("lowerarm" + d)
        way = R[chest].T @ (joint(elbow) - joint(shoulder))
        out.append(way[0] / np.linalg.norm(way) * np.sign(pose.REST[shoulder][0]))
    start, end = TEE_INWARD
    return ease((np.array(out) - start) / (end - start))


def around(M):
    """隣の頂点の平均を取る行列"""
    from scipy import sparse

    t = M["tris"]
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
    a, b = np.concatenate([e, e[:, ::-1]]).T
    near = sparse.coo_matrix((np.ones(len(a)), (a, b)), (len(M["v"]),) * 2).tocsr()
    return sparse.diags(1 / np.maximum(np.asarray(near.sum(1)).ravel(), 1)) @ near


def beyond(table, q):
    """点 q の向きでの T シャツの外側までの距離、点までの距離、軸から外への向き (x, z)"""
    g = TEE
    x, z = q[:, 0], q[:, 2] - g["axis"]
    r = np.maximum(np.hypot(x, z), 1e-6)
    u = (np.arctan2(x, z) / (2 * np.pi) * g["turns"]) % g["turns"]
    v = np.clip((q[:, 1] - g["low"]) / (g["high"] - g["low"]) * (g["steps"] - 1), 0, g["steps"] - 1.001)
    i, j = np.floor(u).astype(int) % g["turns"], v.astype(int)
    s, t, n = u - np.floor(u), v - v.astype(int), (i + 1) % g["turns"]
    far = (table[j, i] * (1 - s) + table[j, n] * s) * (1 - t) + (table[j + 1, i] * (1 - s) + table[j + 1, n] * s) * t
    return far, r, x / r, z / r


def ward(M, shirt, D, tuck):
    """差 D を、T シャツの中へ入らないように直した差。骨で動かす前に掛ける。tuck は inward() の値"""
    table, at, margin, gap, share, mean, both = shirt
    margin = np.minimum(margin + TEE_TUCK * (both @ tuck), gap + TEE_SLIDE * np.linalg.norm(D[at], axis=1))
    far, r, x, z = beyond(table, M["v"] + D)
    deep = np.where(far[at] > 0, np.maximum(0, far[at] + margin - r[at]), 0)
    move = np.zeros(len(D))
    # 重なった布の順番を保つため、深いものほど少しだけ内側に残す
    move[at] = (deep - 0.1 * np.minimum(deep, 0.04)) * share
    for _ in range(TEE_SPREAD):
        move = np.maximum(move, mean @ move)
    return D + np.stack([x * move, 0 * move, z * move], 1)


def wear(M, at, pick, D, R, T, clear=1.0, rings=None, amount=1.0, shirt=None):
    """差 D (V,3) を着せた粗い布の、骨だけで動かした位置と、押し出したあとの位置。clear は押し出す割合、amount は布を効かせる割合"""
    if shirt:
        D = ward(M, shirt, D, inward(R, T))
    A, b = pose.blend(R, T, M["w"])
    plain = np.einsum("vab,vb->va", A, M["v"].astype(float)) + b
    x = plain + np.einsum("vab,vb->va", A, D.astype(float))
    if rings:
        fill(rings, x, amount)
    if clear:
        home = lambda q: (q - T[PELVIS]) @ R[PELVIS]
        B, c = pose.blend(R, T, M["check_w"][pick])
        hull = envelope(home(np.einsum("vab,vb->va", B, M["check_v"][pick]) + c))
        x[at] += push(M, at, hull, home(x[at])) @ R[PELVIS].T * clear
    return plain, x, A


unit = lambda n: n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)


def normals(x, t):
    n = np.zeros_like(x)
    c = np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], c)
    return unit(n)


def turn(v, a, b):
    """a を b に重ねる回転で v を回す。dress.ts の clothTurn"""
    c, d = np.cross(a, b), (a * b).sum(1, keepdims=True)
    return v * d + np.cross(c, v) + c * (c * v).sum(1, keepdims=True) / np.maximum(1 + d, 0.05)


def dress(M, plain, x, R, T, rest=0.0, normal=None):
    """粗い布の位置 plain → x の動きを、表示用の頂点へ移した位置。rest は厚みを初期姿勢から取る割合で、上着では布を効かせる割合を渡す。normal を渡すと、画面で使う法線も返す"""
    at = lambda q: (q[M["bind_i"]] * M["bind_b"][:, :, None]).sum(1)
    a, b = (unit(at(normals(q, M["tris"]))) for q in (plain, x))
    S, off = pose.blend(R, T, M["show_w"])
    v = M["show"].astype(float)
    # 骨だけで動かした形から厚みを取ると、上着では裾の折り返しの重なりまで写る。布が服の一部だけのズボンでは、
    # 初期姿勢から取ると、布の無い腰が大きくずれる
    o = np.einsum("vab,vb->va", S, v) + off - at(plain)
    o += (np.einsum("vab,vb->va", S, v - at(M["v"].astype(float))) - o) * rest
    # 袖口のリブのように粗い布の端より先にある頂点では、法線の小さな揺れが大きなずれになるので、回さない
    k = np.clip((np.linalg.norm(o, axis=1, keepdims=True) - NEAR) / (FAR - NEAR), 0, 1)
    out = at(x) + o + (turn(o, a, b) - o) * (1 - k * k * (3 - 2 * k))
    return out if normal is None else (out, unit(turn(unit(np.einsum("vab,vb->va", S, normal)), a, b)))
