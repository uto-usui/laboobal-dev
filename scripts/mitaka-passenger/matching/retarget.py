"""収録（BVH）を主人公の 24 本の骨に移し、進んだ道のりと接地を付けて返す。

NumPy だけで動く。Blender に付いている Python で実行できる。
"""

import json, struct
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
PEOPLE = ROOT / "src/demos/mitaka-station/people"
FPS = 60
ANKLE, HEEL, BALL = 0.078, -0.064, 0.12
BONES = json.loads((PEOPLE / "motion.json").read_text())["bones"]


def skeleton():
    data = (PEOPLE / "hero.glb").read_bytes()
    gltf = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    nodes = gltf["nodes"]
    return {
        nodes[i]["name"]: np.array(nodes[i].get("translation", [0, 0, 0]))
        for i in gltf["skins"][0]["joints"]
    }


REST = skeleton()
LEG = np.linalg.norm(REST["calf_l"]) + np.linalg.norm(REST["foot_l"])


def gauss(x, sigma):
    if not sigma:
        return x
    r = int(4 * sigma + 0.5)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.concatenate([np.repeat(x[:1], r, 0), x, np.repeat(x[-1:], r, 0)])
    c = np.concatenate([np.zeros((1,) + p.shape[1:]), p])
    out = np.zeros_like(x, float)
    for i, w in enumerate(k):
        out += w * c[1 + i : 1 + i + len(x)]
    return out


def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack(
        [
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz,
        ],
        -1,
    )


def about(a, i):
    a = np.asarray(a, float)
    q = np.zeros(a.shape + (4,))
    q[..., i] = np.sin(a / 2)
    q[..., 3] = np.cos(a / 2)
    return q


def inv(q):
    return q * np.array([-1, -1, -1, 1])


def rot(q, v):
    v = np.broadcast_to(v, q.shape[:-1] + (3,))
    t = 2 * np.cross(q[..., :3], v)
    return v + q[..., 3:] * t + np.cross(q[..., :3], t)


def cont(q):
    s = np.sign((q[1:] * q[:-1]).sum(-1))
    s[s == 0] = 1
    return q * np.r_[1, np.cumprod(s)][:, None]


def smooth(q, s):
    q = gauss(cont(q), s)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    q = np.r_[np.cross(a, b), 1 + a @ b]
    return q / np.linalg.norm(q)


def part(q, t):
    """単位の回転からの割合"""
    q = np.where(q[..., 3:] < 0, -q, q)
    n = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    a = np.arctan2(n, q[..., 3:]) * t
    return np.concatenate([q[..., :3] / np.maximum(n, 1e-9) * np.sin(a), np.cos(a)], -1)


def twist(q, axis):
    axis = axis / np.linalg.norm(axis)
    t = np.concatenate([(q[..., :3] @ axis)[..., None] * axis, q[..., 3:]], -1)
    return t / np.linalg.norm(t, axis=-1, keepdims=True)


def euler(q):
    """YXZ の角度（ラジアン）: 向き、前傾、左右の傾き"""
    x, y, z, w = np.moveaxis(q, -1, 0)
    return np.stack(
        [
            np.arctan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)),
            np.arcsin(np.clip(-2 * (y * z - w * x), -1, 1)),
            np.arctan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)),
        ],
        -1,
    )


def bvh(path, scale):
    head, body = path.read_text().split("MOTION", 1)
    names, parent, offset, channels, stack, end = [], [], [], [], [], False
    for line in head.splitlines():
        f = line.split()
        if not f:
            continue
        if f[0] in ("ROOT", "JOINT"):
            names.append(f[1])
            parent.append(stack[-1] if stack else -1)
        elif f[0] == "End":
            end = True
        elif f[0] == "{":
            stack.append(-2 if end else len(names) - 1)
        elif f[0] == "}":
            stack.pop()
            end = False
        elif f[0] == "OFFSET" and not end:
            offset.append([float(v) * scale for v in f[1:]])
        elif f[0] == "CHANNELS":
            channels.append(f[2:])
    dt, table = body.split("Frame Time:")[1].split(None, 1)
    m = np.array(table.split(), float).reshape(-1, sum(map(len, channels)))
    G = np.zeros((len(m), len(names), 4))
    X = np.zeros((len(m), len(names), 3))
    k = 0
    for i, (c, p) in enumerate(zip(channels, parent)):
        q = np.tile([0, 0, 0, 1.0], (len(m), 1))
        at = np.tile(offset[i], (len(m), 1))
        for name in c:
            j = "XYZ".index(name[0])
            if name.endswith("position"):
                at[:, j] = m[:, k] * scale
            else:
                q = mul(q, about(np.radians(m[:, k]), j))
            k += 1
        G[:, i] = q if p < 0 else mul(G[:, p], q)
        X[:, i] = at if p < 0 else X[:, p] + rot(G[:, p], at)
    return names, np.array(parent), np.array(offset), G, X, round(1 / float(dt))


def source(cmu):
    side = (
        dict(clavicle="Shoulder", upperarm="Arm", lowerarm="ForeArm", hand="Hand")
        | dict(thigh="UpLeg", calf="Leg", foot="Foot", toe="ToeBase")
        if cmu
        else dict(clavicle="Collar", upperarm="Shoulder", lowerarm="Elbow")
        | dict(hand="Wrist", thigh="Hip", calf="Knee", foot="Ankle", toe="Toe")
    )
    trunk = (
        ("Hips", "LowerBack", "Spine", "Spine1", "Neck1", "Head")
        if cmu
        else ("Hips", "Chest", "Chest2", "Chest4", "Neck", "Head")
    )
    out = dict(
        zip(("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"), trunk)
    )
    for s, n in (("l", "Left"), ("r", "Right")):
        out |= {f"{k}_{s}": n + v for k, v in side.items()}
    return out


NEXT = dict(upperarm="lowerarm", lowerarm="hand", thigh="calf", calf="foot")


def load(path, sigma=1.2):
    """60 コマ/秒の、骨ごとの世界の回転と関節の位置（m、主人公の脚の長さに合わせる）。"""
    cmu = "Neutral" not in path.name
    names, parent, offset, G, X, fps = bvh(path, 0.0254 / 0.45 if cmu else 0.01)
    if cmu:
        # 先頭の 1 コマは T ポーズ。
        ref, at = G[0], X[0]
        G, X = G[1:], X[1:]
    else:
        ref = np.tile([0, 0, 0, 1.0], (len(names), 1))
        at = np.zeros((len(names), 3))
        for i, p in enumerate(parent):
            at[i] = offset[i] + (at[p] if p >= 0 else 0)
    step = max(1, round(fps / FPS))
    ix = {b: names.index(s) for b, s in source(cmu).items()}
    Q, P = {}, {}
    for b, i in ix.items():
        P[b] = gauss(X[:, i], sigma * step)[::step]
        kind, _, s = b.rpartition("_")
        if kind == "toe":
            continue
        fix = np.array([0, 0, 0, 1.0])
        if kind in NEXT and s in "lr":
            n = f"{NEXT[kind]}_{s}"
            fix = between(REST[n], at[ix[n]] - at[i])
        elif kind == "hand":
            fix = between(np.array([0, -1.0, 0]), np.array([1.0 if s == "l" else -1.0, 0, 0]))
        Q[b] = smooth(mul(mul(G[:, i], inv(ref[i])), fix), sigma * step)[::step]
    leg = np.median(
        np.linalg.norm(P["thigh_l"] - P["calf_l"], axis=1)
        + np.linalg.norm(P["calf_l"] - P["foot_l"], axis=1)
    )
    P = {k: v * LEG / leg for k, v in P.items()}
    return Q, P


def facing(P):
    """両股関節と両肩の向きの平均。歩くときに骨盤と肩は逆へひねるので、互いに打ち消す。"""
    total = 0
    for k in ("thigh", "upperarm"):
        d = (P[k + "_l"] - P[k + "_r"])[:, [0, 2]]
        total = total + d / np.linalg.norm(d, axis=1, keepdims=True)
    return np.unwrap(np.arctan2(-total[:, 1], total[:, 0]))


def speed(p, w=3):
    d = np.zeros(len(p))
    d[w:-w] = np.linalg.norm(p[2 * w :] - p[: -2 * w], axis=1) * FPS / (2 * w)
    d[:w], d[-w:] = d[w], d[-w - 1]
    return d


def runs(flag):
    e = np.flatnonzero(np.diff(np.r_[0, flag.astype(int), 0]))
    return list(zip(e[::2], e[1::2]))


def contacts(P):
    """足ごとの接地。踵か母指球のどちらかが止まっていて、床の近くにある間。"""
    out, flat = {}, {}
    for s in "lr":
        heel, toe = P["foot_" + s], P["toe_" + s]
        vh, vt = speed(heel, 2), speed(toe, 2)
        near = np.minimum(
            heel[:, 1] - np.percentile(heel[:, 1], 4), toe[:, 1] - np.percentile(toe[:, 1], 4)
        )
        on = (np.minimum(vh, vt) < 0.42) & (near < 0.045)
        for a, b in runs(~on):
            if b - a < 5 and a > 0 and b < len(on):
                on[a:b] = True
        for a, b in runs(on):
            if b - a < 7:
                on[a:b] = False
        out[s] = on
        flat[s] = on & (vh < 0.16) & (vt < 0.16)
    return out, flat


def strikes(foot, turn, near):
    """靴底の踵と母指球のどちらかが床に止まっている間。足首で見ると、踵で着いて
    転がる間とつま先で蹴る間を落とす。"""
    points = [foot + rot(turn, np.array([0, -ANKLE, z])) for z in (HEEL, BALL)]
    v = np.minimum(*[speed(p, 2) for p in points])
    low = np.minimum(*[p[:, 1] for p in points])
    on = (v < near) & (low - np.percentile(low, 8) < 0.035)
    for a, b in runs(~on):
        if b - a < 5 and a > 0 and b < len(on):
            on[a:b] = True
    for a, b in runs(on):
        if b - a < 7:
            on[a:b] = False
    return on, v


def support(on, v, pace):
    """歩く速さでは必ずどちらかの足が床にある。両方とも離れたと出た間は、遅いほうの
    足を着いているとみなす。"""
    slow = v["l"] < v["r"]
    gap = ~on["l"] & ~on["r"] & (pace < 2)
    on["l"] |= gap & slow
    on["r"] |= gap & ~slow
    for s in "lr":
        for a, b in runs(~on[s]):
            if b - a < 6 and a > 0 and b < len(pace):
                on[s][a:b] = True


def posture(Q, P, yaw):
    """真っすぐ歩くか立っている間の、体幹と靴の傾きの平均。被写体ごとの癖として引く。"""
    p = (P["thigh_l"] + P["thigh_r"]) / 2
    v = speed(gauss(p[:, [0, 2]], 8))
    steady = (np.abs(gauss(np.gradient(yaw) * FPS, 10)) < 0.35) & (v > 0.6)
    if steady.sum() < 60:
        steady = np.abs(gauss(np.gradient(yaw) * FPS, 10)) < 0.5
    turn = about(-yaw, 1)
    out = {}
    for b in ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"):
        out[b] = euler(mul(turn, Q[b]))[steady]
    _, flat = contacts(P)
    for s in "lr":
        out["foot_" + s] = euler(mul(turn, Q["foot_" + s]))[flat[s]]
    return out


WANT = np.radians([2, 2.3, 2.6, 3, 2, 1])


def retarget(path, habit):
    """habit は同じ被写体の posture() をつなげた平均。"""
    Q, P = load(path)
    yaw = facing(P)
    n = len(yaw)
    trunk = ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head")
    turn = about(-yaw, 1)
    local = {k: mul(turn, v) for k, v in Q.items()}
    for b, want in zip(trunk, WANT):
        y, x, z = habit[b]
        q = mul(np.broadcast_to(about(-y, 1), (n, 4)), local[b])
        q = mul(q, about(np.full(n, want - x), 0))
        local[b] = mul(q, about(np.full(n, -z), 2))
    _, flat = contacts(P)
    pace = speed(gauss((P["thigh_l"] + P["thigh_r"])[:, [0, 2]] / 2, 8))
    on, still = {}, {}
    for s in "lr":
        b = "foot_" + s
        e = euler(local[b])
        # 靴は平らに着いた区間の傾きを 0 とみなす。左右の傾きは足首の誤差が大きいので抑える。
        local[b] = mul(
            mul(about(e[:, 0], 1), about(e[:, 1] - habit[b][1], 0)),
            about(0.4 * (e[:, 2] - habit[b][2]), 2),
        )
        on[s], still[s] = strikes(P[b], mul(about(yaw, 1), local[b]), np.maximum(0.35, 0.3 * pace))
    support(on, still, pace)
    L = dict(pelvis=local["pelvis"])
    for a, b in zip(trunk, trunk[1:]):
        L[b] = mul(inv(local[a]), local[b])
    for s in "lr":
        L["clavicle_" + s] = part(mul(inv(local["spine_03"]), local["clavicle_" + s]), 0.8)
        up = mul(inv(mul(local["spine_03"], L["clavicle_" + s])), local["upperarm_" + s])
        roll = part(twist(up, REST["lowerarm_" + s]), 0.6)
        L["upperarm_" + s] = mul(up, inv(roll))
        L["upperarm_twist_" + s] = roll
        L["lowerarm_" + s] = mul(roll, mul(inv(local["upperarm_" + s]), local["lowerarm_" + s]))
        hand = part(mul(inv(local["lowerarm_" + s]), local["hand_" + s]), 0.6)
        L["lowerarm_twist_" + s] = part(twist(hand, REST["hand_" + s]), 0.5)
        L["hand_" + s] = hand
        L["thigh_" + s] = mul(inv(local["pelvis"]), local["thigh_" + s])
        L["calf_" + s] = mul(inv(local["thigh_" + s]), local["calf_" + s])
        L["foot_" + s] = mul(inv(local["calf_" + s]), local["foot_" + s])
    pelvis = (P["thigh_l"] + P["thigh_r"]) / 2
    path2 = gauss(pelvis[:, [0, 2]], 7)
    heading = gauss(yaw, 4)
    # 床の高さは、平らに着いた足首の高さから決める。
    ground = np.median(
        np.concatenate([P["foot_" + s][flat[s], 1] for s in "lr"])
        if any(flat[s].any() for s in "lr")
        else np.minimum(P["foot_l"][:, 1], P["foot_r"][:, 1])
    )
    # 根の向きをならした分は骨盤に戻す。
    L["pelvis"] = mul(about(yaw - heading, 1), L["pelvis"])
    side = pelvis[:, [0, 2]] - path2
    c, s_ = np.cos(heading), np.sin(heading)
    hips = np.stack(
        [
            side[:, 0] * c - side[:, 1] * s_,
            pelvis[:, 1] - ground + ANKLE,
            side[:, 1] * c + side[:, 0] * s_,
        ],
        -1,
    )
    feet = {}
    for s in "lr":
        d = P["foot_" + s] - np.stack([path2[:, 0], np.full(n, ground - ANKLE), path2[:, 1]], -1)
        feet[s] = np.stack(
            [d[:, 0] * c - d[:, 2] * s_, d[:, 1], d[:, 2] * c + d[:, 0] * s_], -1
        )
    return dict(
        rotations=np.stack([cont(L[b]) for b in BONES], 1),
        hips=hips,
        path=path2,
        heading=heading,
        contact=np.stack([on["r"], on["l"]], 1),
        flat=np.stack([flat["r"], flat["l"]], 1),
        feet=np.stack([feet["r"], feet["l"]], 1),
    )


PARENT = dict(
    pelvis=None,
    spine_01="pelvis",
    spine_02="spine_01",
    spine_03="spine_02",
    neck_01="spine_03",
    head="neck_01",
)
for _s in "lr":
    PARENT |= {
        f"clavicle_{_s}": "spine_03",
        f"upperarm_{_s}": f"clavicle_{_s}",
        f"upperarm_twist_{_s}": f"upperarm_{_s}",
        f"lowerarm_{_s}": f"upperarm_{_s}",
        f"lowerarm_twist_{_s}": f"lowerarm_{_s}",
        f"hand_{_s}": f"lowerarm_{_s}",
        f"thigh_{_s}": "pelvis",
        f"calf_{_s}": f"thigh_{_s}",
        f"foot_{_s}": f"calf_{_s}",
    }


def forward(clip):
    """根から見た関節の位置。主人公の骨の長さで求める。"""
    G, X = {}, {}
    for b in BONES:
        q, p = clip["rotations"][:, BONES.index(b)], PARENT[b]
        G[b] = q if p is None else mul(G[p], q)
        X[b] = clip["hips"] if p is None else X[p] + rot(G[p], REST[b])
    return G, X
