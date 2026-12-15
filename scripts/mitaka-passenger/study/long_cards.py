"""長い毛を密度別の共通アトラスに描き、曲げた毛束を長さ方向に細分する。"""

import numpy as np
from mesh import Surface
from study.transfer import ramp

# 上下左右の余白を除くと 64 × 512。横一列が同じ密度の異なる毛流れ。
COLS, ROWS = 8, 5
W, H, PAD = 80, 528, 8


def fibers(rng, row):
    count = [195, 82, 42, 22, 9][row]
    t = (np.arange(H)[:, None] - PAD + 0.5) / (H - 2 * PAD)

    def uniform(lo, hi):
        return rng.uniform(lo, hi, (1, count))

    # 根元に集まる小さな束を分けて、途中で交差させる。抜ける場所は毛ごとに変える。
    group = rng.integers(0, 13, count)
    phase = rng.uniform(0, 6.28, 13)[group]
    root = uniform(-26, 26)
    x = W / 2 + root * (0.93 + 0.07 * t) + 2.5 * np.sin(phase + t * 6)
    x += uniform(-4, 4) * t + 1.6 * np.sin(uniform(0, 6.28) + uniform(3, 9) * t)
    depth = uniform(-1, 1)
    shade = uniform(0.45, 1.51) + 0.22 * depth
    end = uniform(0.70 if row < 3 else 0.64, 1.0) + 0.055 * np.cos(phase)
    end = np.minimum(0.997, end)
    thickness = uniform(0.46, 1.11) * ramp((end - t) / 0.19) * ramp((t + 0.002) / 0.13)
    slope = np.gradient(x, axis=0) * 0.33
    image = np.zeros((H, W, 4), "f")
    for step in (0, 1):
        j = np.floor(x).astype(int) + step
        hits = np.maximum(0, 1 - abs(x - j)) * thickness
        idx = (j.clip(0, W - 1) + np.arange(H)[:, None] * W).ravel()
        for k, val in enumerate((hits, hits * shade, hits * depth, hits * slope)):
            image[:, :, k] += np.bincount(idx, val.ravel(), minlength=W * H).reshape(
                H, W
            )
    cover = image[:, :, 0]
    tone, height, tilt = (
        image[:, :, 1:] / np.maximum(cover[:, :, None], 1e-7)
    ).transpose(2, 0, 1)
    fade = ramp((np.minimum(np.arange(W), W - 1 - np.arange(W)) - PAD + 0.5) / 6)
    color = np.zeros_like(image)
    # 毛のない画素にも近くの髪色を置き、縮小で輪郭が黒くなるのを防ぐ。
    tone = np.where(cover > 0, tone, 1.0) * (0.74 + 0.26 * np.sin(np.pi * t))
    color[:, :, :3] = tone[:, :, None] * [0.329, 0.249, 0.238]
    color[:, :, 3] = (1 - np.exp(-cover * 1.05)) * fade
    field = np.empty_like(image)
    field[:, :, 0] = 0.5 + 0.5 * tilt
    field[:, :, 1] = 1.0
    field[:, :, 2] = 0.5 + 0.24 * height
    field[:, :, :3] = np.round(field[:, :, :3] * 24) / 24
    field[:, :, 3] = np.clip(t, 0, 1)
    return color, field


def atlas():
    # 人物の乱数と切り離し、KTX2 圧縮後も同じデータを共有する。
    rng = np.random.default_rng(2401)
    color = np.empty((ROWS * H, COLS * W, 4), "f")
    field = np.empty_like(color)
    ids = np.zeros((ROWS, COLS, 3), "f")
    for r in range(ROWS):
        for c in range(COLS):
            rect = np.s_[r * H : (r + 1) * H, c * W : (c + 1) * W]
            color[rect], field[rect] = fibers(rng, r)
            ids[r, c] = [(r * COLS + c) / 255, 0, r / 255]
    return color, field, ids


def interpolate(points):
    # 13 点のガイドを 25 点にする。点の間は前後の接線を使ってつなぐ。
    tangents = np.gradient(points, axis=1)
    v = np.empty((len(points), 25, *points.shape[2:]))
    v[:, ::2] = points
    v[:, 1::2] = 0.5 * (points[:, :-1] + points[:, 1:]) + 0.125 * (
        tangents[:, :-1] - tangents[:, 1:]
    )
    return v


def strips(cards, normals, tiles, straight=False):
    v = interpolate(np.array(cards.v).reshape(-1, 13, 3, 3)[:, :, [0, 2]])
    n = interpolate(np.array(normals).reshape(-1, 13, 3, 3)[:, :, [0, 2]])
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-7)
    # 頭頂を折り返す短い束は根元を少し内側に入れる。
    crown = ramp((v[:, :, 0, 1] - 1.653) / 0.044)
    v[:, :, :, 1] -= (
        0.006 * crown[:, :, None] * ramp((6 - np.arange(25)) / 6)[None, :, None]
    )
    # 毛先は鎖骨へ沿う位置を保ち、上半分に残る鋭い折れをならす。
    mid = v[:, 2:] + v[:, :-2] - 2 * v[:, 1:-1]
    strength = ramp((v[:, 1:-1, :, 1] - 1.53) / 0.08)
    v[:, 1:-1] += np.clip(mid, -0.004, 0.004) * 0.30 * strength[:, :, :, None]
    # 持ち上がった束の先だけを頭頂の丸みに沿わせる。分け目や手前の束は残す。
    x, y, z = v.transpose(3, 0, 1, 2)
    dome = 1.722 - 3.35 * x**2 - 2.15 * (z - 0.018) ** 2
    y -= np.logaddexp(0, (y - dome) / 0.0022) * 0.0022 * ramp((y - 1.652) / 0.042)
    if straight:
        # 斜めの分け目の両側が立ち、中央だけ低く割れて見えるのを防ぐ。
        round_top = 1.720 - 4.6 * x**2 - 3.1 * (z - 0.017) ** 2
        y += (round_top - y) * ramp((y - 1.683) / 0.029) * 0.77
        # 耳前から肩へ曲がる外側の折れ線をならす。耳を隠す内層は動かさない。
        outer = np.array([tile[0] == 1 and tile[-1] == "Mantle" for tile in tiles])
        locks = v[outer]
        for _ in range(3):
            z = locks[:, 1:-1, :, 2]
            h = locks[:, 1:-1, :, 1]
            bend = ramp((1.655 - h) / 0.04) * ramp((h - 1.447) / 0.05)
            # 横から見える輪郭だけを丸めて、耳の前後の厚みを残す。
            z += (
                0.22
                * bend
                * ramp((z - 0.018) / 0.028)
                * np.diff(locks[:, :, :, 2], n=2, axis=1)
            )
        v[outer] = locks
    out = Surface()
    for j, tile in enumerate(tiles):
        layer, *_, lock, name = tile
        if layer == 2:
            row = 4
        elif lock:
            row = 3 if j % 3 else 2
        elif layer == 0 or name == "Mantle" and j % 3 == 0:
            row = 0
        else:
            row = 1 if j % 3 else 2
        # 外の細い毛は内側の厚い板と重ねず、数 mm だけ外へゆるく浮かせる。
        if lock or name in ("Fringe", "Drape", "Mantle") and j % 5 == 2:
            row = 4 if lock and j % 4 == 1 else 3
            t = np.linspace(0, 1, 25)
            phase = j * 2.68
            loft = np.sin(np.pi * t) ** 1.5
            # 目の高さと耳を覆う内層は元のガイドを保つ。
            front = ramp((v[j, :, 0, 2] - 0.060) / 0.035)
            loft *= 1 - front * ramp((0.052 - abs(v[j, :, 0, 1] - 1.584)) / 0.025)
            if name == "Mantle":
                loft *= ramp((v[j, :, 0, 1] - 1.58) / 0.041)

            center = v[j].mean(axis=1, keepdims=True)
            delta = v[j] - center
            spread = np.linalg.norm(delta[:, 0], axis=1)
            size = np.maximum(spread, 0.007 + 0.003 * np.sin(phase))
            v[j] += (
                delta * ((size / np.maximum(0.0001, spread) - 1) * loft)[:, None, None]
            )
            rise = (0.0035 + 0.003 * np.sin(phase + 4 * t)) * loft
            v[j] += rise[:, None, None] * n[j][:, :, [0, 2, 1]] * [1, 1, -1]
            # 一部の束だけ、中心から離れるに従って流れを外へ散らす。
            v[j, :, :, 0] += (loft * 0.0028 * np.sin(phase + 5 * t))[:, None]
        # 背中まで伸びた下毛は透けやすい。根元が密な柄を使い、
        # 毛先がまばらになる最後の部分を外層の束だけに残す。
        lining = straight and name in ("Drape", "Mantle") and layer == 0
        if straight and name == "Fringe":
            # 先端をばらして眉に重なる層から地肌を部分的にのぞかせる。
            row = 3 if j % 2 else 1
            center = v[j].mean(axis=1, keepdims=True)
            v[j] = center + (v[j] - center) * np.linspace(1.0, 0.66, 25)[:, None, None]
        if lining:
            row = 0
            if name == "Drape":
                # 背中まで届く下毛は幅を持たせ、端の透ける位置をずらす。
                center = v[j].mean(axis=1, keepdims=True)
                tip = ramp((1.41 - center[:, :, 1]) / 0.12)
                v[j] += (v[j] - center) * (0.28 * tip[:, :, None])
                # 遠距離で板を 2、4、8 枚おきに選んでも、背面全体に下毛を残す。
                slot = np.sign(center[-1, 0, 0]) * ((j * 17) % 31) / 60
                across = 0.192 * slot
                mask = ramp((1.49 - center[:, :, 1]) / 0.18)
                v[j, :, :, 0] += (across - center[:, :, 0]) * mask
                v[j, :, :, 1] += (-0.012 + 0.26 * abs(across)) * tip**3
        col = (j * 5 + j // COLS) % COLS
        for k in range(25):
            for i in (0, 1):
                a = j * 39 + (k // 2) * 3 + 2 * i
                weight = cards.w[a]
                if k % 2:
                    nxt = cards.w[a + 3]
                    weight = {
                        bone: 0.5 * (weight.get(bone, 0) + nxt.get(bone, 0))
                        for bone in sorted(weight.keys() | nxt.keys())
                    }
                uv = (
                    (col * W + PAD + (W - 2 * PAD) * (0.22 + 0.56 * i if lining else i))
                    / (W * COLS),
                    (row * H + PAD + (H - 2 * PAD) * k / 24 * (0.89 if lining else 1.0))
                    / (H * ROWS),
                )
                idx = out.add(v[j, k, i], weight, uv)
                if k and i:
                    out.f.append((idx - 3, idx - 1, idx, idx - 2))
    return out, n.reshape(-1, 3), np.repeat(np.arange(len(v)), 50)
