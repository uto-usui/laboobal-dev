"""乗客の頭。共通のバインド姿勢で造形し、寸法は mm、正面は +Z とする。"""

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from complexion import WIDTH
from features import OPENING, lid_height
from mathutils.bvhtree import BVHTree
from parts.hair import hairline
from parts.skin import bell, complexion, fold_path, lip_edges, ramp
from portrait import skin
from study.ambient import ambient
from study.check_ears import safe_transfer
from study.finish import colors, ear
from study.transfer import assign, coordinates


@dataclass(frozen=True)
class Portrait:
    sex: str
    years: int
    # 片側の頬骨幅と下顎幅の増減、顎の短縮、頬の厚み、首の半幅。
    width: float
    jaw: float
    chin: float
    cheek: float
    neck: float
    # 鼻根と鼻尖の奥行きの増減。小鼻、唇は全幅で指定する。
    bridge: float
    tip: float
    noseWidth: float
    noseLift: float
    mouth: float
    lip: float
    press: float
    corner: float
    # 瞳間、目頭から目尻、縦の開き、目尻の高さ、眼窩全体を下げる量。
    pupil: float
    eyeWidth: float
    opening: float
    tilt: float
    drop: float
    brow: float
    arch: float
    thickness: float
    crease: float
    tone: list[float]
    seed: int
    variantOf: str | None = None

    @property
    def maturity(self):
        return ramp((self.years - 27) / 41)


marks = Path(__file__).with_name("face") / "marks.json"
PROFILES = {k: Portrait(**v) for k, v in json.loads(marks.read_text()).items()}
BASE = PROFILES.pop("base")
VARIANTS = {
    key: {
        "slot": "face",
        "sex": p.sex,
        "age": "older" if p.years >= 50 else "adult",
        **({"variantOf": p.variantOf} if p.variantOf else {}),
    }
    for key, p in PROFILES.items()
}


def shape(x, y, z, p):
    # 目頭、涙の縁、眉、口の奥も肌と同じ座標変換を通す。
    a = np.hypot(x, 0.65)
    side = np.tanh(x / 8)
    front = ramp((z - 61) / 48)
    lower = ramp((z - 16) / 58)
    age = p.maturity
    female = p.sex == "f"

    def patch(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    # 下顎の角と顎先を別々に動かす。耳の下からの輪郭を連続させ、
    # 顎先は中央を残して左右の下端を持ち上げる。
    angle = patch(54, 1494, 21, 25)
    taper = patch(29, 1471, 17, 20)
    dx = lower * (
        p.width * patch(65, 1551, 19, 40)
        + p.jaw * (0.83 * angle + 0.29 * taper)
        - (2.4 if female else 1.95) * taper
        - 1.7 * patch(43, 1483, 15, 26)
        + (1.95 + 0.29 * p.cheek) * patch(47, 1510, 23, 27)
        - 2.55 * patch(65, 1552, 14, 23)
    )
    chin = 0.45 * ramp((1547 - y) / 30) + 0.55 * ramp((1500 - y) / 45)
    dy = p.chin * ramp((z - 36) / 71) * chin
    dy += lower * (3.1 if female else 2.3) * patch(35, 1469, 22, 24)
    dz = -(8.9 if female else 5.1) * patch(10, 1480, 34, 28)
    dz -= (2.9 if female else 1.8) * patch(36, 1489, 22, 21)
    dz += 0.55 * patch(0, 1476, 17, 11) - 0.96 * patch(8, 1493, 16, 5)

    # 目の下から斜めに走る頬のふくらみ。年齢とともに頂点を下げ、
    # 頬骨の直下は薄く、口角から下顎へかけて厚くする。
    cheek = 1551 - age * 12 + 0.25 * (a - 32)
    dz -= 3.7 * patch(43, 1556, 26, 16) + 1.3 * patch(5, 1550, 39, 26)
    dz += (1.3 + 0.44 * p.cheek) * patch(33, cheek, 17, 14)
    dz += (3.1 + 0.67 * p.cheek) * patch(43, 1523 - 5 * age, 19, 28)
    dz -= 3.2 * patch(53, 1558, 18, 22) + 2.8 * patch(62, 1539, 13, 45)
    dz -= age * (2.1 * patch(33, 1550, 18, 13) + 1.3 * patch(52, 1592, 14, 24))
    dy -= age * lower * 4.6 * patch(45, 1518, 23, 34)
    # 顎の角へ向かう頬の厚みと顎先の幅を別々に決める。
    dx += lower * (
        0.46 * (p.cheek - 2) * patch(54, 1520, 20, 32) - 1.6 * patch(32, 1481, 23, 16)
    )
    dz += ((p.cheek - 2) * 0.45) * patch(36, 1538, 15, 24)
    dx += age * lower * 2.9 * patch(47, 1494, 18, 18)
    fold = fold_path(y)
    dz += (0.74 - 1.35 * age) * patch(fold, 1527, 3.5, 17)
    dz += age * (
        1.55 * patch(fold + 6, 1522, 8, 21)
        - 1.15 * patch(27, 1499, 3.7, 11)
        + 0.84 * patch(34, 1574, 14, 4.1)
    )

    # 眉間から鼻筋へ下りる線を先に決め、鼻翼を縮めても鼻孔の縁を保つ。
    dx += front * (p.noseWidth / 2 - 17.1) * patch(17, 1545, 13, 16)
    dy += front * (
        p.noseLift * patch(4, 1546, 21, 17)
        + 0.15 * patch(0, 1538, 6, 6)
        + 0.72 * patch(9, 1539, 4.3, 2.8)
    )
    dz += p.bridge * patch(0, 1572, 11, 21) + p.tip * patch(0, 1547, 13, 14)
    dz -= 0.75 * patch(13, 1545, 6, 7)
    dz += 1.47 * patch(9, 1538, 15, 11) + 0.62 * patch(0, 1570, 7, 18)
    dz += (1.82 + p.noseLift * 0.22) * patch(0, 1549, 7.1, 6.4) - 1.45 * patch(
        9, 1540, 4, 2.9
    )
    dz -= (2.9 if female else 2.3) * patch(6, 1530, 21, 12)
    # 上唇の山と下唇の中央を残し、口角では奥へ巻き込む。
    line, upper, bottom = lip_edges(a)
    dx += front * (p.mouth / 2 - 22.0) * patch(23, 1510, 16, 14)
    dy += front * (
        (p.corner + 1.03) * patch(22, 1508, 11, 11)
        + 0.88 * patch(2, 1510, 34, 15)
        - 0.44 * patch(6, 1510, 12, 4)
        + (p.lip - 1) * (y - line) * patch(4, line, 17, 9)
    )
    dz -= (2.8 if female else 2.55) * patch(7, 1511, 27, 18)
    dz += (p.lip - 0.64) * (
        1.7 * patch(6, upper - 2.6, 12, 3.3) + 2.0 * patch(3, bottom + 2, 14, 3.7)
    )
    # 唇を結ぶ力は口角の高さから独立させる。内側の縁だけを寄せ、
    # 頬に連続する口角では元の上下関係を崩さない。
    seam = line - 0.72
    dy -= front * p.press * np.tanh((y - seam) / 1.35) * patch(4, seam, 16, 4.6)
    dz -= age * patch(9, 1509, 20, 8)
    # 人中、上唇の山、下唇では中央と左右のふくらみが異なる。
    dz += (0.5 + p.lip) * patch(6, 1515, 4.3, 3.5)
    dz += 0.91 * patch(4, 1505, 13, 3.6) - 0.61 * patch(0, 1511, 3.5, 1.8)
    dy += front * (0.36 * patch(6, 1514, 3.8, 3.4) + 0.49 * patch(1, 1510, 4, 4))
    dy += front * np.sin(p.seed) * patch(6, 1511, 18, 7) * (a - 6) * 0.053
    dz += 1.55 * patch(23, 1508, 7, 6)
    dz += 0.73 * patch(5, 1522, 3.4, 7) - 0.47 * patch(0, 1525, 2.2, 5)

    # 目の開口では横幅を一定の比率で変え、内眼角と外眼角の外で肌に戻す。
    # 同じ開きでも上まぶたの頂点、目尻の傾きと二重の幅が別々に変わる。
    u = np.clip((a - 18.1) / 26.8, 0, 1)
    eye = ramp((a - 3) / 15) * ramp((63 - a) / 18) * front
    offset = y - 1583.5
    orbit = eye * ramp((23 - abs(offset)) / 15)
    dx += orbit * ((p.pupil - 62) / 2 + (p.eyeWidth / 26.8 - 1) * (a - 31.5))
    dy -= front * p.drop * patch(31, 1586, 44, 29)
    dy += orbit * (
        (p.tilt - 1.35) * (u - 0.5)
        + (p.opening / OPENING - 1) * np.clip(offset, -3.6, 4.5)
        + (p.crease - 0.65) * np.sin(2 * np.pi * u) * ramp((offset + 2) / 6)
    )
    # 上まぶたの山は内側、涙の縁の底は外側。目頭を下げ、外側は丸める。
    inner = np.exp(-(((u - 0.084) / 0.153) ** 2))
    arc = np.sin(np.pi * u)
    high = ramp((offset + 2.9) / 6)
    dy += orbit * (
        -1.33 * inner
        + 0.47 * arc
        + (high * (2.6 - 0.7 * p.crease) + (1 - high) * 1.53) * arc * (0.49 - u)
        + 0.41 * np.cos(p.seed) * arc * (1 - 2 * high) * (u - 0.5)
    )
    dz -= (7.2 if female else 5.45) * patch(26, 1598, 33, 10)
    dz -= 2.8 * patch(14, 1617, 43, 18)
    dz += 0.67 * patch(31, 1585, 18, 9) - 1.28 * patch(45, 1581, 9, 15)
    dz += 0.44 * patch(32, 1577 - 0.011 * (a - 32) ** 2, 14, 3.2)
    dz -= 0.35 * p.crease * patch(32, 1592 - 0.019 * (a - 32) ** 2, 13, 1.4)
    # 小さな左右差は鼻、口角、眉の高さを別々にずらす。
    dy += (
        side
        * np.sin(p.seed)
        * front
        * (0.73 * patch(23, 1509, 10, 9) + 0.47 * patch(26, 1588, 22, 18))
    )
    shift = 0.84 * np.cos(p.seed) * patch(0, 1549, 17, 23) * front
    # 台襟の下から首を絞る。顎の裏と喉は高さが重なるので奥行きでも分ける。
    throat = ramp((y - 1416) / 54) * ramp((1524 - y) / 32) * ramp((104 - z) / 27)
    dx += (p.neck / 60 - 1) * a * throat
    depth = (p.neck / 60 - 1) * (z - 22) * throat * 0.62
    # 胸鎖乳突筋は耳の下から鎖骨に向かう。首の厚みに応じて筋の張りを変える。
    tendon = patch(31 + (y - 1447) * 0.37, 1469, 6.3, 36) * throat
    groove = patch(21 + (y - 1447) * 0.37, 1466, 7, 29) * throat
    depth += (1.48 if female else 2.1) * tendon - groove
    dx += 1.17 * tendon
    return x + side * dx + shift, y + dy, z + front * dz + depth


def side_uv(mesh, x, y, z):
    # 正面の平面投影だけでは、頬骨を過ぎて耳へ回ると U が逆行する。
    # 鼻・口と目の位置は変えず、こめかみから先は頭を回る角度から取る。
    a = abs(x)
    angle = np.arctan2(a, z - 22)
    arc = np.interp(
        angle,
        [0, 0.39, 0.61, 0.91, 1.17, 1.51, 2.08, np.pi],
        [0, 43, 62, 77, 86, 94, 99, 105],
    )
    weight = np.maximum(ramp((a - 42) / 21), ramp((111 - z) / 45))
    u = 0.5 + np.copysign(a + weight * (arc - a), x) / (WIDTH * 1000)
    uv = mesh.uv_layers.active.data
    old = np.empty((len(uv), 2), np.float32)
    indices = np.empty(len(uv), np.int32)
    uv.foreach_get("uv", old.ravel())
    mesh.loops.foreach_get("vertex_index", indices)
    # 後頭部の縫い目をまたぐ三角形には、左端を一周ずらした UV がある。
    active = y[indices] > 1390
    mapped = u[indices[active]]
    old[active, 0] = mapped + np.rint(old[active, 0] - mapped)
    uv.foreach_set("uv", old.ravel())


def smooth_jaw(mesh, co, x, y, z):
    # 首の断面から耳までの切り替わりを丸める。唇や鼻翼の起伏は残す。
    jaw = ramp((z - 9) / 33) * ramp((1507 - y) / 16) * ramp((y - 1431) / 29)
    cheek = ramp((abs(co[:, 0]) - 0.029) / 0.023) * ramp((z - 40) / 25)
    cheek *= ramp((1579 - y) / 20) * ramp((y - 1487) / 31)
    # 共通の網目では口角の裏で上下の面がわずかに交差する。
    # 唇の外形を丸めず、変形前の折り返しの内側だけをならす。
    corner = bell(abs(x) - 20.56, 0.42) * bell(y - 1508.36, 0.42)
    corner *= bell(z - 136.95, 0.42)
    factor = np.maximum(np.maximum(jaw, cheek * 0.58), 0.36 * corner)
    edges = np.empty((len(mesh.edges), 2), np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    src, dst = np.concatenate((edges, edges[:, ::-1])).T
    active = factor[dst] > 0
    src, dst = src[active], dst[active]
    ids, rows, counts = np.unique(dst, return_inverse=True, return_counts=True)
    for _ in range(18):
        sums = np.column_stack([np.bincount(rows, weights=axis[src]) for axis in co.T])
        co[ids] += 0.59 * factor[ids, None] * (sums / counts[:, None] - co[ids])


def coloring(mesh, co, x, y, z, p):
    a = np.hypot(x, 1)
    front = ramp((z - 66) / 39)

    def spot(h, v, w, t):
        return bell(a - h, w) * bell(y - v, t)

    shadow = 0.18 * spot(31, 1587, 23, 10) + 0.11 * spot(18, 1542, 3, 6)
    shadow += 0.49 * spot(10, 1537, 5, 2.6) + 0.16 * spot(0, 1497, 17, 4)
    shadow += 0.29 * spot(6, lip_edges(a)[0], 21, 1.15) * ramp(
        (25 - a) / 5
    ) + 0.23 * spot(23, 1507, 4, 3)
    shadow += (0.023 + 0.10 * p.maturity) * spot(fold_path(y), 1526, 3, 18)
    shadow *= front
    shadow += (
        0.45 * ramp((1512 - y) / 51) * ramp((128 - z) / 69) * ramp((y - 1390) / 32)
    )
    shadow += 0.23 * ramp((1455 - y) / 31) * ramp((y - 1390) / 20)
    # 根元から離れた耳たぶは赤く、頬と耳のつなぎ目にわずかな陰を残す。
    outer = ramp((a - 64) / 14) * bell(z - 29, 28) * bell(y - 1564, 41)
    tint = np.ones((len(x), 4), np.float32)
    # 下顎から喉へ陰を落とし、襟に近い側では鎖骨と筋の間にだけ窪みを残す。
    throat = ramp((110 - z) / 37) * ramp((z + 9) / 45) * ramp((1512 - y) / 35)
    shadow += 0.13 * throat * spot(23 + 0.37 * (y - 1447), 1466, 8.4, 32)
    tint[:, :3] *= 1 - np.minimum(shadow, 0.79)[:, None]
    tint[:, :3] *= 1 + outer[:, None] * [0.051, -0.13, -0.121]
    # 耳上の地肌に陰を入れる。下毛は髪型の違う生え際より内側に収める。
    head = (y > 1516) & (a < 81)
    angle = np.arctan2(x[head], z[head] - 36)
    # 着せ替えた後も同じ影を使えるよう、もみあげの長さは肌に焼かない。
    edge = np.fromiter((hairline(v) for v in angle), np.float32)
    latitude = np.arctan2(y[head] - 1606, np.hypot(x[head], z[head] - 36))
    depth = latitude - edge
    temple = ramp((abs(angle) - 0.76) / 0.36)
    scalp = ramp((depth + 0.13) / 0.33) * (1 - ramp((a[head] - 73) / 8))
    shade = scalp * (0.54 + 0.36 * temple)
    if p.sex == "m":
        # 耳と襟足まで黒く焼くと、刈り上げて下毛を薄くしても地肌が戻らない。
        cropped = 0.14 * ramp((depth + 0.06) / 0.36) + 0.68 * ramp((depth - 0.23) / 0.82)
        shade += temple * (cropped * scalp - shade)
    tint[head, :3] *= 1 - shade[:, None]
    tint[y < 1000, :3] *= [0.96, 0.925, 0.909]
    source = co[:, [0, 2, 1]] * [1, 1, -1]
    points = source * 1000
    ear(mesh, points, tint, 0.76)
    points[:, 1] -= 3.6 * p.maturity * outer * ramp((1565 - y) / 18)
    mesh.calc_loop_triangles()
    result = safe_transfer(mesh, source, points * 0.001)
    co[:] = result[:, [0, 2, 1]] * [1, -1, 1]
    return tint


def eyelids(name, mesh, x, y, z, v, w, p):
    t = np.clip((abs(x) - 18.1) / 26.8, 0, 1)
    line = 1583.5 + lid_height(t, 1)
    if name == "Lash":
        # 根元はまぶたの上。長い上まつ毛だけ、先へ行くにつれて反りを強める。
        curl = ramp((y - 1584) / 1.9) * ramp((z - 136) / 4)
        length = 0.53 if p.sex == "f" else 0.16
        w += length * curl
        v += 1.13 * length * curl**2
        return
    if name != "Lid":
        return
    # features.gaze の片目は上まぶた15列と水際4列、下も同じ順で各53点。
    # 上まぶたの厚みで折り返しを覆い、目頭側から折れ目を浅くする。
    rgba = colors(mesh).reshape(2, -1, 53, 4)
    for index, side in enumerate(w.reshape(2, -1, 53)):
        lid = side[:15]
        s = np.linspace(0, 1, 15)[:, None]
        along = np.linspace(0, 1, 53)
        cover = ramp(np.sin(np.pi * along) / 0.52) * (1 - p.crease * ramp(along / 0.32))
        mix = cover * ramp(s / 0.19) * ramp((1 - s) / 0.39)
        lid += mix * ((1 - s) * lid[0] + s * lid[-1] - 0.74 * np.sin(np.pi * s) - lid)
        color = rgba[index, :15, :, :3]
        color += mix[..., None] * ([0.90, 0.82, 0.79] - color)
    # 下まぶたの外周を頬の色になじませ、目頭に向かって涙袋を細くする。
    low = rgba[:, 19:34, :, :3]
    low += 0.44 * ([1.0, 0.94, 0.92] - low)
    edge = bell(y - line, 0.59) * ramp(t / 0.21) * ramp((1 - t) / 0.12)
    rgba.reshape(-1, 4)[:, :3] *= 1 - (0.71 if p.sex == "f" else 0.49) * edge[:, None]
    mesh.color_attributes["Color"].data.foreach_set("color", rgba.ravel())


def blend_lids(mesh, body, hull, tint):
    # まぶたの外周は頬と眉弓へ埋めて色と法線を共有する。皮膚の裏や
    # 眼窩の底に当たったとき、眼球の縁まで奥へ引き込まない。
    xyz = coordinates(mesh)
    rgba = colors(mesh)
    weights = np.zeros(len(xyz), np.float32)
    surface_normals = np.zeros_like(xyz)
    for i, (x, y, z) in enumerate(xyz):
        row = (i // 53) % 19
        if row < 3 or row >= 15:
            continue
        hit, normal, face, _ = hull.ray_cast((x, y, 0.24), (0, 0, -1))
        if hit is None or abs(hit.z - z) > 0.007:
            continue
        t = ramp((row - 2) / 10)
        xyz[i, 2] += t * (hit.z - 0.00023 - z)
        triangle = body.loop_triangles[face].vertices
        rgba[i] += t * (tint[list(triangle)].mean(0) - rgba[i])
        surface_normals[i] = normal
        weights[i] = t
    assign(mesh, xyz)
    normals = np.empty(xyz.shape, np.float32)
    mesh.vertices.foreach_get("normal", normals.ravel())
    normals += weights[:, None] * (surface_normals[:, [0, 2, 1]] * [1, -1, 1] - normals)
    normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1, keepdims=True))
    mesh.normals_split_custom_set_from_vertices(normals)
    mesh.color_attributes["Color"].data.foreach_set("color", rgba.ravel())


def brow(mesh, hull, p):
    # 眉毛の根元を変形後の眉弓から取り直す。毛先は外へ流し、眉頭と眉山の太さを分ける。
    for vert in mesh.vertices:
        x, _, y = vert.co
        t = (abs(x) * 1000 - 11) / 41
        center = 1595.4 + 3.15 * np.sin(np.pi * t) - 3.1 * t * t
        peak = 0.60 + 0.05 * np.sin(p.seed)
        arch = p.arch * bell(t - peak, 0.34)
        offset = (y * 1000 - center) * (0.85 * p.thickness + 0.17)
        offset += np.sign(x) * 0.84 * np.sin(p.seed) * (1 - t)
        y = (1584 - p.drop + p.brow + arch - 1.85 * t**3 + offset) / 1000
        x += np.sign(x) * (0.002 * t + 0.00034 * (p.pupil - 62))
        hit = hull.ray_cast((x, y, 0.24), (0, 0, -1))[0]
        vert.co = (x, -hit.z - 0.00035, y)
    mesh.update()


def build(ctx, key):
    return fit_head(ctx.points.copy(), ctx.faces, ctx.weights, ctx.arm, PROFILES[key])


def fit_head(points, faces, weights, arm, p=BASE):
    before = set(arm.children)
    skin(points, faces, weights, arm, complexion=lambda: complexion(p), grooming=p)
    objects = {o.name.split(".")[0]: o for o in arm.children if o not in before}
    body = objects["Skin"]
    brow_obj = objects["Brow"]
    pigment = np.array([0.114, 0.072, 0.053]) * (1 + 1.14 * p.maturity)
    if p.sex == "f":
        pigment *= 1.24
    brow_obj.data.materials[0].node_tree.nodes["Principled BSDF"].inputs[
        "Base Color"
    ].default_value = (*pigment, 1)
    for name, obj in objects.items():
        if name == "Brow":
            continue
        mesh = obj.data
        co = np.empty((len(mesh.vertices), 3), np.float32)
        mesh.vertices.foreach_get("co", co.ravel())
        x, y, z = co[:, 0] * 1000, co[:, 2] * 1000, -co[:, 1] * 1000
        u, v, w = shape(x, y, z, p)
        if name in ("Lid", "Lash"):
            eyelids(name, mesh, x, y, z, v, w, p)
        # Skin は頭と両手を含む。顎の下端より低い頂点を一律に持ち上げると、
        # 奥行きの重なる手首まで動き、端末を握ったときに指が食い込む。
        head = y > 1390
        co[head] = np.column_stack((u[head], -w[head], v[head])) * 0.001
        if name == "Skin":
            side_uv(mesh, x, y, z)
            smooth_jaw(mesh, co, x, y, z)
            tint = coloring(mesh, co, x, y, z, p)
        elif name == "OralShadow":
            # 口角に向かって奥へ曲げ、横から見ても口の外へはみ出さないようにする。
            co[:, 1] += 0.002 + 0.009 * ramp((abs(x) - 11) / 14)
        mesh.vertices.foreach_set("co", co.ravel())
        mesh.update()
    mesh = body.data
    # 髪は着せ替えるので、肌の中で遮られる光だけを焼く。
    coords = coordinates(mesh)
    ambient(mesh, coords, tint, 0.94, include_hair=False)
    mesh.color_attributes["Color"].data.foreach_set("color", tint.ravel())
    # Catmull-Clark の補間で手指の境に5本以上の重みが生じる。
    for vert in mesh.vertices:
        if len(vert.groups) <= 4 and abs(sum(g.weight for g in vert.groups) - 1) < 1e-6:
            continue
        groups = sorted(((g.weight, g.group) for g in vert.groups), reverse=True)
        for _, index in groups[4:]:
            body.vertex_groups[index].remove([vert.index])
        total = sum(w for w, _ in groups[:4])
        for weight, index in groups[:4]:
            body.vertex_groups[index].add([vert.index], weight / total, "REPLACE")
    mesh.calc_loop_triangles()
    hull = BVHTree.FromPolygons(
        coords, [tuple(f.vertices) for f in mesh.loop_triangles], all_triangles=True
    )
    blend_lids(objects["Lid"].data, mesh, hull, tint)
    brow(brow_obj.data, hull, p)
    return hull
