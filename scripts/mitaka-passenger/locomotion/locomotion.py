"""収録した歩行・走行・静止を基準体の骨に移し、周期ごとの表と足の運びの曲線を書き出す。

    python locomotion.py <入力のディレクトリ>

入力のディレクトリには 100style/ と cmu/ の BVH を置く。README.md を参照。
"""

import json, struct, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter1d as g

INPUT = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[3] / "src/demos/mitaka-station/people"


def skeleton():
    """基準体の関節の位置。初期姿勢の回転はすべて単位なので、平行移動を足すだけでよい。"""
    data = (OUT / "passenger.glb").read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + size])
    nodes = gltf["nodes"]
    parent = {c: i for i, x in enumerate(nodes) for c in x.get("children", [])}

    def world(i):
        p = np.zeros(3)
        while i is not None:
            p += nodes[i].get("translation", [0, 0, 0])
            i = parent.get(i)
        return p

    return {nodes[i]["name"]: (None, world(i)) for i in gltf["skins"][0]["joints"]}


SK = skeleton()


def read(name):
    lines = (INPUT / "100style" / f"{name}.bvh").open()
    J = []
    P = []
    O = []
    stack = []
    end = False
    for l in lines:
        f = l.split()
        if not f:
            continue
        if f[0] in ("ROOT", "JOINT"):
            J.append(f[1])
            P.append(stack[-1] if stack else -1)
            cur = len(J) - 1
        elif f[0] == "End":
            end = True
        elif f[0] == "{":
            stack.append(cur if not end else -2)
        elif f[0] == "}":
            stack.pop()
            end = False
        elif f[0] == "OFFSET" and not end:
            O.append([float(x) for x in f[1:]])
        elif f[0] == "Frame":
            break
    m = np.array([l.split() for l in lines], float)
    pos = m[:, :3] / 100
    ang = np.deg2rad(m[:, 3:].reshape(len(m), -1, 3))
    return J, np.array(P), np.array(O) / 100, pos, ang


def qmul(a, b):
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


def ax(a, i):
    q = np.zeros(a.shape + (4,))
    q[..., i] = np.sin(a / 2)
    q[..., 3] = np.cos(a / 2)
    return q


def yxz(ang):
    return qmul(qmul(ax(ang[..., 0], 1), ax(ang[..., 1], 0)), ax(ang[..., 2], 2))


def inv(q):
    return q * np.array([-1, -1, -1, 1])


def rot(q, v):
    v = np.broadcast_to(v, q.shape[:-1] + (3,))
    t = 2 * np.cross(q[..., :3], v)
    return v + q[..., 3:] * t + np.cross(q[..., :3], t)


def fk(P, O, pos, q):
    G = np.zeros_like(q)
    X = np.zeros(q.shape[:-1] + (3,))
    for i, p in enumerate(P):
        if p < 0:
            G[:, i] = q[:, i]
            X[:, i] = pos
        else:
            G[:, i] = qmul(G[:, p], q[:, i])
            X[:, i] = X[:, p] + rot(G[:, p], O[i])
    return G, X


CS = 0.0254 / 0.45


def readc(name):
    """CMU（cgspeed 版）。チャンネルの順は骨ごとに読む。先頭の 1 コマは T ポーズ。"""
    lines = (INPUT / "cmu" / f"{name}.bvh").open()
    J = []
    P = []
    O = []
    C = []
    stack = []
    end = False
    for l in lines:
        f = l.split()
        if not f:
            continue
        if f[0] in ("ROOT", "JOINT"):
            J.append(f[1])
            P.append(stack[-1] if stack else -1)
            cur = len(J) - 1
        elif f[0] == "End":
            end = True
        elif f[0] == "{":
            stack.append(cur if not end else -2)
        elif f[0] == "}":
            stack.pop()
            end = False
        elif f[0] == "OFFSET" and not end:
            O.append([float(x) for x in f[1:]])
        elif f[0] == "CHANNELS":
            C.append(f[2:])
        elif f[:2] == ["Frame", "Time:"]:
            dt = float(f[2])
            break
    m = np.array([l.split() for l in lines if l.strip()], float)
    pos = m[:, :3] * CS
    q = np.zeros((len(m), len(J), 4))
    k = 0
    for i, c in enumerate(C):
        r = [x for x in c if "rotation" in x]
        k += len(c) - 3
        a = np.deg2rad(m[:, k : k + 3])
        k += 3
        Q = [ax(a[:, j], "XYZ".index(x[0])) for j, x in enumerate(r)]
        q[:, i] = qmul(qmul(Q[0], Q[1]), Q[2])
    return J, np.array(P), np.array(O) * CS, pos, q, round(1 / dt)


S100 = {
    "pelvis": "Hips",
    "spine_01": "Chest",
    "spine_02": "Chest2",
    "spine_03": "Chest4",
    "neck_01": "Neck",
    "head": "Head",
}
SCMU = {
    "pelvis": "Hips",
    "spine_01": "LowerBack",
    "spine_02": "Spine",
    "spine_03": "Spine1",
    "neck_01": "Neck1",
    "head": "Head",
}
for k, s in (("l", "Left"), ("r", "Right")):
    S100.update(
        {
            f"clavicle_{k}": s + "Collar",
            f"upperarm_{k}": s + "Shoulder",
            f"lowerarm_{k}": s + "Elbow",
            f"hand_{k}": s + "Wrist",
            f"thigh_{k}": s + "Hip",
            f"calf_{k}": s + "Knee",
            f"foot_{k}": s + "Ankle",
        }
    )
    SCMU.update(
        {
            f"clavicle_{k}": s + "Shoulder",
            f"upperarm_{k}": s + "Arm",
            f"lowerarm_{k}": s + "ForeArm",
            f"hand_{k}": s + "Hand",
            f"thigh_{k}": s + "UpLeg",
            f"calf_{k}": s + "Leg",
            f"foot_{k}": s + "Foot",
        }
    )
NEXT = {
    "clavicle": "upperarm",
    "upperarm": "lowerarm",
    "lowerarm": "hand",
    "thigh": "calf",
    "calf": "foot",
}


def between(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    q = np.r_[np.cross(a, b), 1 + a @ b]
    return q / np.linalg.norm(q)


def heading(G):
    f = rot(G, np.array([0, 0, 1.0]))
    y = np.unwrap(np.arctan2(f[:, 0], f[:, 2]))
    return y


def cont(q):
    q = q.copy()
    for i in range(1, len(q)):
        if (q[i] * q[i - 1]).sum() < 0:
            q[i] *= -1
    return q


def smoothq(q, s):
    if not s:
        return q
    q = g(cont(q), s, axis=0)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def load(name, smooth=1.2):
    """戻り値: 60 fps の世界回転 dict、関節位置 dict（m）。"""
    if name[0].isdigit():
        J, P, O, pos, q, fps = readc(name)
        M = SCMU
        G, X = fk(P, O, pos, q)
        ref = G[0]
        xr = X[0]
        G, X = G[1:], X[1:]
        G, X = G[4:-4], X[4:-4]  # 端の平滑化の影響
        k = 2 if fps == 120 else 1
        sm = smooth * k
    else:
        J, P, O, pos, ang = read(name)
        q = yxz(ang)
        M = S100
        G, X = fk(P, O, pos, q)
        ref = np.tile([0, 0, 0, 1.0], (len(J), 1))
        _, xr = fk(P, O, np.zeros((1, 3)), ref[None])
        xr = xr[0]
        k = 1
        sm = smooth
    ix = {b: J.index(s) for b, s in M.items()}
    R = {}
    for b, i in ix.items():
        head, side = (
            (b.rsplit("_", 1) + [""])[:2] if b[-2:] in ("_l", "_r") else (b, "")
        )
        A = np.array([0, 0, 0, 1.0])
        if head in NEXT:
            n = f"{NEXT[head]}_{side}"
            A = between(SK[n][1] - SK[b][1], xr[ix[n]] - xr[i])
            if head == "clavicle":
                A = np.array([0, 0, 0, 1.0])
        if head == "hand":
            A = between(
                np.array([0, -1.0, 0]), np.array([1.0 if side == "l" else -1.0, 0, 0])
            )
        R[b] = smoothq(qmul(qmul(G[:, i], inv(ref[i])), A), sm)[::k]
    XX = {b: g(X[:, i], sm, axis=0)[::k] for b, i in ix.items()}
    for s, n in (("l", "Left"), ("r", "Right")):
        XX["toe_" + s] = g(
            X[:, J.index(n + ("ToeBase" if name[0].isdigit() else "Toe"))], sm, axis=0
        )[::k]
    XX["pelvis"] = (XX["thigh_l"] + XX["thigh_r"]) / 2
    return R, XX


def euler(q):
    """YXZ の角度（度）: yaw, pitch, roll"""
    x, y, z, w = np.moveaxis(q, -1, 0)
    m12 = 2 * (y * z - w * x)
    m02 = 2 * (x * z + w * y)
    m22 = 1 - 2 * (x * x + y * y)
    m10 = 2 * (x * y + w * z)
    m11 = 1 - 2 * (x * x + z * z)
    return np.degrees(
        np.stack(
            [
                np.arctan2(m02, m22),
                np.arcsin(np.clip(-m12, -1, 1)),
                np.arctan2(m10, m11),
            ],
            -1,
        )
    )


def qy(a):
    return ax(np.asarray(a, float), 1)


def strikes(X, side, lo, hi):
    """着地の時刻（小数のコマ）。踵か つま先が止まり始める時。"""
    a = X["foot_" + side]
    t = X["toe_" + side]
    v = (
        np.minimum(
            np.linalg.norm(np.gradient(a, axis=0), axis=1),
            np.linalg.norm(np.gradient(t, axis=0), axis=1),
        )
        * 60
    )
    p = X["pelvis"]
    d = np.gradient(g(p[:, [0, 2]], 10, axis=0), axis=0)
    sp = np.linalg.norm(d, axis=1) * 60
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    f = ((a - p)[:, [0, 2]] * d).sum(1)
    th = np.maximum(0.35, 0.3 * sp)
    on = v < th
    ev = []
    for i in range(1, len(on)):
        if on[i] and not on[i - 1] and f[i] > -0.05:
            off = i
            while off < len(on) and on[off]:
                off += 1
            if off - i >= 5:
                ev.append((i, off))
    return [e for e in ev if lo <= e[0] <= hi], f, v


def cycles(name, lo=0, hi=10**9, n=64):
    R, X = load(name)
    L, fl, _ = strikes(X, "l", lo, hi)
    Rr, _, _ = strikes(X, "r", lo, hi)
    out = []
    for (a, ao), (b, bo) in zip(L, L[1:]):
        m = [r for r in Rr if a < r[0] < b]
        if len(m) != 1 or not 20 < b - a < 110:
            continue
        m, mo = m[0]
        t = np.r_[
            np.linspace(a, m, n // 2, endpoint=False),
            np.linspace(m, b, n // 2, endpoint=False),
        ]
        out.append(
            dict(
                a=a,
                b=b,
                m=m,
                t=t,
                stanceL=(ao - a) / (b - a),
                stanceR=(mo - m) / (b - a),
            )
        )
    return R, X, out


def lerp_at(A, t):
    i = np.clip(np.floor(t).astype(int), 0, len(A) - 2)
    f = (t - i)[:, None]
    return A[i] * (1 - f) + A[i + 1] * f


B = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [
    f"{k}_{s}"
    for s in "lr"
    for k in (
        "clavicle",
        "upperarm",
        "upperarm_twist",
        "lowerarm",
        "lowerarm_twist",
        "hand",
        "thigh",
        "calf",
        "foot",
    )
]
LEG = 0.413 + 0.4136


def slerp0(q, t):
    """単位からの割合"""
    q = np.where(q[..., 3:] < 0, -q, q)
    a = 2 * np.arctan2(np.linalg.norm(q[..., :3], axis=-1), q[..., 3]) * t
    n = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    v = q[..., :3] / np.maximum(n, 1e-9)
    return np.concatenate([v * np.sin(a / 2)[..., None], np.cos(a / 2)[..., None]], -1)


def twist(q, axis):
    axis = axis / np.linalg.norm(axis)
    d = q[..., :3] @ axis
    t = np.concatenate([d[..., None] * axis, q[..., 3:]], -1)
    t /= np.linalg.norm(t, axis=-1, keepdims=True)
    return t


def qx(d):
    return ax(np.asarray(np.radians(d), float), 0)


def qz(d):
    return ax(np.asarray(np.radians(d), float), 2)


def local(Q, cal=None, obliq=0.8):
    """世界回転（進行方向を +Z に直したもの）を親基準に。cal = 骨盤、胸、頭の平均の前傾（度）。"""
    Q = dict(Q)
    n = len(Q["pelvis"])
    if cal:
        for keys, want in (
            (["pelvis"], cal[0]),
            (["spine_01", "spine_02"], None),
            (["spine_03"], cal[1]),
            (["neck_01"], None),
            (["head"], cal[2]),
        ):
            for k in keys:
                w = (
                    want
                    if want is not None
                    else (
                        (cal[0] + cal[1]) / 2
                        if "spine" in k
                        else (cal[1] * 0.6 + cal[2] * 0.4)
                    )
                )
                e = euler(Q[k])
                m = e.mean(0)
                # 立ち姿の癖（体の軸での傾き）を引く。左右の傾きと向きの平均は 0 にする
                Q[k] = qmul(
                    qmul(ax(np.radians(np.full(n, -m[0])), 1), Q[k]),
                    qx(np.full(n, w - m[1])),
                )
                e = euler(Q[k])
                Q[k] = qmul(Q[k], qz(np.full(n, -e[:, 2].mean())))
    if obliq != 1:
        e = np.radians(euler(Q["pelvis"]))
        Q["pelvis"] = qmul(qmul(ax(e[:, 0], 1), ax(e[:, 1], 0)), ax(e[:, 2] * obliq, 2))
    L = {"pelvis": Q["pelvis"]}
    par = {
        "spine_01": "pelvis",
        "spine_02": "spine_01",
        "spine_03": "spine_02",
        "neck_01": "spine_03",
        "head": "neck_01",
    }
    for k, p in par.items():
        L[k] = qmul(inv(Q[p]), Q[k])
    for s in "lr":
        L["clavicle_" + s] = slerp0(qmul(inv(Q["spine_03"]), Q["clavicle_" + s]), 0.8)
        cl = qmul(Q["spine_03"], L["clavicle_" + s])
        U = qmul(inv(cl), Q["upperarm_" + s])
        T = twist(U, SK["lowerarm_" + s][1] - SK["upperarm_" + s][1])
        rest = slerp0(T, 0.6)
        L["upperarm_" + s] = qmul(U, inv(rest))
        L["upperarm_twist_" + s] = rest
        L["lowerarm_" + s] = qmul(
            rest, qmul(inv(Q["upperarm_" + s]), Q["lowerarm_" + s])
        )
        H = qmul(inv(Q["lowerarm_" + s]), Q["hand_" + s])
        H = slerp0(H, 0.6)
        L["lowerarm_twist_" + s] = slerp0(
            twist(H, SK["hand_" + s][1] - SK["lowerarm_" + s][1]), 0.5
        )
        L["hand_" + s] = H
        L["thigh_" + s] = qmul(inv(Q["pelvis"]), Q["thigh_" + s])
        L["calf_" + s] = qmul(inv(Q["thigh_" + s]), Q["calf_" + s])
        L["foot_" + s] = qmul(inv(Q["calf_" + s]), Q["foot_" + s])
    return L


def leglen(X):
    return np.median(
        np.linalg.norm(X["pelvis"] * 0 + X["thigh_l"] - X["calf_l"], axis=1)
        + np.linalg.norm(X["calf_l"] - X["foot_l"], axis=1)
    )


def close(q):
    """一周の終わりと始まりの差を全体に割り振る（q は n+1 点）"""
    q = cont(q)
    n = len(q) - 1
    e = q[0] * np.sign((q[0] * q[-1]).sum()) - q[-1]
    q = q + e * (np.linspace(-0.5, 0.5, n + 1)[:, None])
    return (q / np.linalg.norm(q, axis=1)[:, None])[:n]


def cycle(names, cal, n=64, **kw):
    acc = {k: 0 for k in B}
    pp = 0
    foot = {s: 0 for s in "lr"}
    pit = {s: 0 for s in "lr"}
    info = []
    for name in names:
        R, X, C = cycles(name, n=n)
        sc = LEG / leglen(X)
        for c in C:
            dy = np.degrees(heading(R["pelvis"])[c["b"]] - heading(R["pelvis"])[c["a"]])
            if abs(dy) > 12:
                continue
            c = dict(c, t=np.r_[c["t"], c["b"]])
            Q, P, i = sample2(R, X, c)
            Q = {k: close(v) for k, v in Q.items()}
            Lq = local(Q, cal, **kw)
            for k in B:
                v = cont(Lq[k])
                v = v * np.sign(v[:, 3].mean())
                acc[k] = acc[k] + v

            def cl(x):
                e = x[0] - x[-1]
                return (x + e * np.linspace(-0.5, 0.5, len(x))[:, None])[:-1]

            P = {k: cl(v) for k, v in P.items()}
            gnd = min(P["foot_l"][:, 1].min(), P["foot_r"][:, 1].min())
            pel = P["pelvis"].copy()
            pel[:, 1] -= gnd
            pel[:, [0, 2]] -= pel[:, [0, 2]].mean(0)
            pp = pp + pel * sc + [0, 0.078, 0]
            for s in "lr":
                f = P["foot_" + s].copy()
                f[:, 1] -= gnd
                f[:, [0, 2]] -= P["pelvis"][:, [0, 2]].mean(0)
                foot[s] = foot[s] + f * sc + [0, 0.078, 0]
                pit[s] = pit[s] + euler(Q["foot_" + s])
            info.append(
                [
                    i["speed"] * sc,
                    i["length"] * sc,
                    i["period"],
                    c["stanceL"],
                    c["stanceR"],
                ]
            )
    m = len(info)
    assert m, names
    out = {k: v / np.linalg.norm(v, axis=1)[:, None] for k, v in acc.items()}
    return (
        out,
        pp / m,
        {s: foot[s] / m for s in "lr"},
        {s: pit[s] / m for s in "lr"},
        np.mean(info, 0),
        m,
    )


def sample2(R, X, c):
    p = X["pelvis"]
    a, b = c["a"], c["b"]
    d = (p[b] - p[a])[[0, 2]]
    yaw = np.arctan2(d[0], d[1])
    h = qy(-yaw)
    n = len(c["t"])
    Q = {}
    for k, v in R.items():
        w = lerp_at(cont(v), c["t"])
        w /= np.linalg.norm(w, axis=1)[:, None]
        Q[k] = qmul(np.broadcast_to(h, w.shape), w)
    base = p[a] * np.array([1, 0, 1])
    v = np.array([d[0], 0, d[1]])
    tt = (c["t"] - a) / (b - a)
    P = {
        k: rot(np.broadcast_to(h, (n, 4)), lerp_at(x, c["t"]) - base - tt[:, None] * v)
        for k, x in X.items()
    }
    return (
        Q,
        P,
        dict(
            length=np.linalg.norm(d),
            period=(b - a) / 60,
            speed=np.linalg.norm(d) / (b - a) * 60,
        ),
    )


CY = {
    "slow": (["104_19"], (2, 3, 1), 0.45),
    "walk": (["07_01"], (3, 4, 1), 0.75),
    "brisk": (["07_12", "08_01"], (3, 6, 1), 0.75),
    "jog": (["35_21", "35_20"], (5, 10, 2), 0.9),
    "run": (["09_07", "09_09", "09_11", "127_06"], (7, 13, 2), 0.8),
}
clips = []
blob = []
off = 0


def put(name, L, pel, **meta):
    global off
    n = len(pel)
    A = np.zeros((n, len(B) * 4 + 3))
    for i, k in enumerate(B):
        q = cont(L[k])
        q = q * np.sign(q[:, 3].mean())
        A[:, i * 4 : i * 4 + 4] = q * 32767
    A[:, -3:] = pel * 20000
    a = np.clip(np.round(A), -32767, 32767).astype("<i2")
    blob.append(a)
    clips.append(
        dict(
            name=name,
            frames=n,
            offset=off,
            **{
                k: (round(float(v), 4) if not isinstance(v, (str, list, dict)) else v)
                for k, v in meta.items()
            },
        )
    )
    off += a.size


def curves(f, e, i, rel):
    """足首の運び。支持期は a/release、遊脚期は swing で引く 33 点の表（左右平均）"""
    n = len(e["l"])
    L = i[1]
    acc = []
    for s, sh in (("l", 0), ("r", n // 2)):
        P = np.roll(f[s], -sh, axis=0)
        E = np.unwrap(np.radians(np.roll(e[s][:, 1], -sh)), period=np.pi * 2)
        # 表は一つ前の周期とつなげて引く
        t = np.arange(-n, 2 * n) / n
        z = np.r_[P[:, 2], P[:, 2], P[:, 2]] + t * L
        y = np.tile(P[:, 1], 3)
        p = np.tile(E, 3)
        acc.append((t, z, y, p))
    st = np.linspace(0, 1, 33)
    out = {}

    def at(k, a):
        return np.mean([np.interp(a, x[0], x[k]) for x in acc], 0)

    d = rel["strike"]
    a0 = rel["off"]
    out["stance"] = at(3, d + st * (a0 - d))
    sw = a0 + st * (1 + d - a0)
    out["pitch"] = at(3, sw)
    z = at(1, sw)
    out["travel"] = (z - z[0]) / (z[-1] - z[0])
    y = at(2, sw)
    out["lift"] = y - 0.078
    out["reach"] = float(at(1, np.array([d]))[0] - d * L)
    out["trail"] = float(at(1, np.array([a0]))[0] - a0 * L)
    return {
        k: (np.round(v, 4).tolist() if isinstance(v, np.ndarray) else round(v, 4))
        for k, v in out.items()
    }


gaits = {}
REL = {
    "slow": (-0.03, 0.62),
    "walk": (-0.03, 0.61),
    "brisk": (-0.03, 0.59),
    "jog": (-0.02, 0.33),
    "run": (-0.02, 0.27),
}
if __name__ == "__main__":
    for k, (n, cal, o) in CY.items():
        L, p, f, e, i, m = cycle(n, cal, obliq=o)
        put(k, L, p, kind="cycle", speed=i[0], length=i[1], period=i[2])
        gaits[k] = dict(
            speed=round(i[0], 3),
            length=round(i[1], 3),
            period=round(i[2], 3),
            **curves(f, e, i, dict(zip(("strike", "off"), REL[k]))),
        )
        g_ = gaits[k]
        print(
            k,
            "v %.2f L %.2f T %.2f" % tuple(i[:3]),
            "pelvis y %.3f..%.3f" % (p[:, 1].min(), p[:, 1].max()),
            "reach",
            g_["reach"],
            "trail",
            g_["trail"],
        )
        for kk in ("stance", "pitch", "travel", "lift"):
            print("   ", kk, np.round(g_[kk][::4], 2))
    # 乗客の個性。脚は足の計画から解くので、混ぜるのは腰から上
    ST = {
        "old": ("Old", (4, 9, 3)),
        "heavy": ("Heavyset", (1, 2, 1)),
        "rushed": ("Rushed", (4, 8, 2)),
        "loose": ("SwingShoulders", (1, 3, 1)),
        "proud": ("Proud", (0, -2, -1)),
        "slouch": ("Depressed", (3, 9, 7)),
        "hips": ("WiggleHips", (1, 1, 1)),
    }
    for k, (n, cal) in ST.items():
        L, p, f, e, i, m = cycle([n + "_FW"], cal, obliq=1)
        put(k, L, p, kind="style", speed=i[0], length=i[1], period=i[2])
    # 静止。立ち姿の平均を基準体の直立に合わせる
    R, X = load("Neutral_ID", 2)
    a, b = 700, 1540
    sc = LEG / leglen(X)
    yaw = np.arctan2(*rot(R["pelvis"][a:b], np.array([0, 0, 1.0])).mean(0)[[0, 2]])
    h = qy(-yaw)
    t = np.arange(a, b, 4)
    Q = {k: qmul(np.broadcast_to(h, (len(t), 4)), v[t]) for k, v in R.items()}
    L = local(Q, (1, 1, 1), obliq=1)
    mid = (X["foot_l"][a:b] + X["foot_r"][a:b]).mean(0) / 2
    P = {k: rot(np.broadcast_to(h, (len(t), 4)), v[t] - mid) * sc for k, v in X.items()}
    pel = P["pelvis"] + [0, 0.078, 0]
    m = 15

    def loop(x):
        x = x.copy()
        w = (np.arange(m) / m)[:, None]
        w = w * w * (3 - 2 * w)
        x[-m:] = x[-m:] * (1 - w) + x[:m] * w
        return x[m:]

    L = {k: loop(cont(v)) for k, v in L.items()}
    L = {k: v / np.linalg.norm(v, axis=1)[:, None] for k, v in L.items()}
    put("idle", L, loop(pel), kind="idle", fps=15)
    for s in "lr":
        print(
            "idle foot",
            s,
            P["foot_" + s].mean(0).round(3),
            "yaw",
            euler(Q["foot_" + s])[:, 0].mean().round(1),
        )
    print("idle pelvis", pel.mean(0).round(3), np.ptp(pel, axis=0).round(3))
    np.concatenate([x.ravel() for x in blob]).tofile(OUT / "motion.bin")
    (OUT / "motion.json").write_text(
        json.dumps(dict(bones=B, clips=clips), indent=2) + "\n"
    )
    (OUT / "footwork.json").write_text(json.dumps(gaits) + "\n")
    print((OUT / "motion.bin").stat().st_size, (OUT / "footwork.json").stat().st_size)
