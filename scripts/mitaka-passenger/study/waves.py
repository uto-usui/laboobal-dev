"""分け目から頬を通って前に流す毛と、肩の後ろを通す毛を別に作る。"""

from math import pi

import numpy as np
from parts.hair import ORIGIN
from study.transfer import ramp


def directions(a, b):
    return np.stack((np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)), axis=-1)


def grow(style, rng, project, strands):
    t = np.linspace(0, 1, 13)[None, :]

    def sweep(name, locks, count, front=False, loose=False, side=False):
        sign = rng.choice([-1, 1], size=(locks, 1))

        def jitter():
            return rng.normal(0, 1, size=sign.shape)

        s = rng.uniform(0, 1, size=sign.shape)
        if front:
            a = sign * (0.035 + 0.88 * s)
            b = 0.54 + rng.random(s.shape) * 0.95
        else:
            a = sign * (0.96 + 2.18 * s)
            b = 1.46 - rng.random(s.shape) * 1.24
        if side:
            a = sign * (0.48 + 1.42 * s)
            b = 0.55 + 0.91 * rng.random(s.shape)
        root = project(directions(a, b))
        # 先に頭皮に沿って下ろし、耳の高さから肩に向けて外へ逃がす。
        catch = ramp(t / 0.46)
        az = (
            a + (sign * (1.09 + 0.38 * s) - a) * catch
            if front
            else a + sign * (0.43 * (1 - s)) * catch
        )
        az += 0.025 * np.sin(4 * t + 5 * s) * catch
        if front:
            # 分け目から少し前へ落としてから耳の方向へ流す。
            az -= (
                sign
                * (0.14 + 0.16 * np.sin(8 * s) + 0.029 * jitter())
                * np.sin(pi * catch)
            )
        else:
            az -= sign * 0.19 * (1 - s) * catch
        if side:
            az = a + 0.24 * sign * (1 - s) * catch
        lat = b * (1 - t / 0.46) - 0.38 * t / 0.46
        lat = np.maximum(lat, -0.38)
        normal = directions(az, lat)
        cap = project(normal)
        puff = (0.011 + 0.015 * rng.random(s.shape) + 0.002 * jitter()) * (
            1.24 if loose else 1
        )
        cap += normal * (puff * np.sin(1.81 * ramp(t / 0.49)))[:, :, None]
        # 分け目を出た髪をいったん上に起こし、頬に向かって落とす。
        cap[:, :, 1] += (
            style["crown"] * ramp((b - 0.56) / 0.64) * np.sin(pi * ramp(t / 0.37))
        )
        cap[:, 0] = root[:, 0]
        # 耳前のウェーブは頬をかすめ、背中側は首のくびれで一度すぼまる。
        q = np.maximum((t - 0.32) / 0.68, 0)
        phase = 2.6 * s + 0.21 * jitter() - 1.15
        end = style["length"] + np.clip(0.015 * jitter(), -0.035, 0.035)
        if front:
            end += 0.018 + 0.014 * np.cos(phase)
        # 耳より下で大きく一度うねる。高さに合わせて隣の束で山をそろえる。
        angle = (0.3 * q - 0.055) * 2 * pi / style["wavelength"]
        wave = style["wave"] * np.sin(angle + phase) * ramp((q - 0.10) / 0.30)
        f = ramp((q - 0.14) / 0.41)
        if front:
            x = sign * (
                0.070 + 0.010 * s + f * (0.019 + 0.009 * s) + wave + 0.005 * jitter()
            )
            z = (
                0.089
                + 0.029 * (1 - s)
                + f * (0.039 * s + 0.020)
                + 0.004 * jitter()
                + 0.005 * np.sin(phase + angle)
            )
        else:
            x = sign * (
                (0.103 + 0.012 * f) * np.cos(s * pi / 2)
                + wave
                - 0.013 * s**6
                + 0.004 * jitter()
            )
            z = (
                0.021
                - 0.094 * np.sin(s * pi / 2)
                - f * (0.095 - 0.062 * np.sin(s * pi / 2))
                + 0.006 * np.sin(phase + angle)
                + 0.003 * jitter()
            )
        # 肩を越すところで毛を前後に振り分け、それより上では耳を包む。
        y = 1.601 + (end - 1.601) * q
        if front:
            z = np.maximum(z, 0.124 - 0.020 * s - ramp((y - 1.398) / 0.08) * 0.122)
        else:
            z = np.minimum(
                z,
                -0.091 - 0.014 * np.sin(s * pi / 2) + ramp((y - 1.385) / 0.094) * 0.142,
            )
        if front:
            x += sign * 0.004 * np.sin(5 * q + 0.5) * np.sin(pi * q)
        if side:
            # 鎖骨の上に着く短い層を耳の前後へ。肩を横切る毛先はニットの表面で止める。
            stop = 1.413 + np.abs(0.013 * jitter()) + 0.038 * np.sin(phase) ** 2
            y = 1.591 + (stop - 1.591) * q
            x = sign * (0.082 + 0.021 * q + 0.68 * wave + 0.005 * jitter())
            z = 0.109 - 0.190 * s - 0.006 * np.sin(phase + angle) - 0.022 * q
            # 一部の束は耳の後ろに流して、肩口で長さをそろえない。
            trail = ramp((s - 0.53) / 0.33)
            z -= trail * 0.054 * ramp((q - 0.24) / 0.60)
            y -= trail * 0.095 * ramp((q - 0.52) / 0.48)
            z = np.where((s > 0.53) & (y < 1.431), np.minimum(z, -0.095), z)
        if not front and not side:
            # つむじの下で左右の分かれ目が縦に割れないようにする。
            x -= sign * 0.013 * s**5
        # 肩を越える束の外側だけを返す。後ろ中央は左右に割らない。
        turn = style["curl"] * ramp((q - 0.595) / 0.26) * (0.88 + 0.23 * np.sin(6 * s))
        if not side:
            x += sign * turn * (1 if front else np.cos(s * pi / 2))
            if not front:
                z -= turn * np.sin(s * pi / 2)
        if not side:
            # うなじで内側に入り、肩を過ぎた毛先だけ外へ開く。
            x -= (
                sign
                * 0.015
                * np.exp(-(((q - 0.62) / 0.18) ** 2))
                * (1 if front else 1 - s)
            )
        drape = np.stack([x, y, z], axis=-1)
        mix = ramp((t - 0.29) / 0.216)[:, :, None]
        path = cap * (1 - mix) + drape * mix
        # 何度もならすと、肩で外へ返る山が消える。
        path[:, 1:-1] = 0.2 * path[:, :-2] + 0.6 * path[:, 1:-1] + 0.2 * path[:, 2:]
        # 背中までの長い束は転写した線のまま、髪の内外に子毛を散らす。
        offset = rng.normal(0, 0.0024, (locks, count, 1, 3))
        ends = rng.normal(0, 0.0055, (locks, count, 1, 3))
        paths = path[:, None] + offset * (1 - t[:, :, None]) + ends * t[:, :, None] ** 3
        n = paths[:, :, 0] - np.array(ORIGIN)
        width = np.linalg.norm(n, axis=2, keepdims=True)
        paths[:, :, 0] = project(n / width)
        strands(name, paths, np.full(locks, 0.63 if loose else 1.0), loose)

    sweep("Drape", 5100, 10)
    sweep("Mantle", 3680, 11, side=True)
    sweep("Fringe", 2050, 9, True)
    sweep("Flyaway", 580, 4, False, True)


def cheek_lock(paths, index):
    """前髪の表層だけを頬まで垂らし、耳に向かって外へ返す。"""
    sign = np.sign(paths[-1, -1, 0])
    # 額から目尻までを短い線で分け、長い前髪と同じ角度の板が重なるのを避ける。
    t = np.linspace(0, 1, 13)
    phase = np.sin(3.73 * index)
    fan = np.cos(1.96 * index + 2.3 * sign)
    x = np.array([0, 6, 19, 30, 38, 44, 52, 61, 68, 75, 86, 101, 115])
    y = np.array(
        [1675, 1695, 1703, 1699, 1682, 1659, 1633, 1608, 1586, 1571, 1559, 1552, 1549]
    )
    z = np.array([74, 96, 112, 124, 133, 142, 146, 144, 138, 127, 116, 109, 95])
    spread = np.sin(t * pi)
    target = np.stack(
        [
            -8 * (1 - t) ** 2
            + sign * (x + (4 * phase + 2 * sign) * spread + t * fan * 9),
            y + 14 * fan * t + 5 * phase * spread,
            z + (5 * phase + 6 * fan) * spread,
        ],
        axis=1,
    )
    return (target[None] / 1000) + (paths - paths.mean(0)) * 0.33


def envelope(p, center, k, name, index, settings, offset):
    """正面での外幅と、斜めで見える前後の張りを分けて合わせる。"""
    x, y, z = p
    cx, cy, cz = center[k]
    side = np.sign(cx)
    u = abs(cx)

    def fade(t):
        a = min(max(t, 0), 1)
        return a * a * (3 - 2 * a)

    # 表層を持ち上げる。全ての束の根元を浮かせない。
    layer = 0.78 + 0.21 * np.sin(index * 1.93)
    outer = fade((u - 0.065) / 0.031)
    back = fade((0.044 - cz) / 0.103)
    up = fade((y - 1.624) / 0.070)
    p[1] += settings["lift"] * up * layer
    # こめかみと頬の外側の束は空気を含む。耳前の下毛と襟に触れる毛は残す。
    loft = float(np.interp(cy, settings["levels"], settings["volume"]))
    fullness = outer * layer * (1 - 0.8 * back)
    if (name == "Mantle" and index % 3 == 0) or name == "Fringe":
        fullness *= fade((cy - 1.585) / 0.065)
    fullness *= 1 - 0.41 * fade((1.605 - y) / 0.060)
    p[0] += side * loft * fullness
    if z > 0.045 and y < 1.58:
        # 設定画の横から見た幅には奥行きも効く。顔の両脇で奥へ回り込ませる。
        fall = fade((1.58 - y) / 0.071) * fade((abs(x) - 0.076) / 0.044)
        if name == "Fringe":
            p[2] -= 0.024 * fall * fade((y - 1.42) / 0.065)
        elif name == "Mantle" and index % 3 != 0:
            p[2] -= 0.038 * fall
    # 後ろの毛を斜めから見たときに肩の向こうへ張り出させない。
    if z < -0.025:
        tuck = fade((1.59 - y) / 0.16) * fade((-z - 0.025) / 0.072)
        p[0] *= 1 - tuck * (0.32 + 0.24 * fade((1.48 - y) / 0.12))
        p[2] += max(0, -0.109 - z) * tuck * 0.75
    # 分け目から前髪を立ち上げ、額に沿って左右に扇状に散らす。
    fringe = fade((z - 0.058) / 0.056) * fade((cy - 1.527) / 0.095)
    p[0] += settings["part"] * fade((cy - 1.59) / 0.065) * (1 - fade(u / 0.076))
    p[2] += fringe * (0.009 + 0.005 * np.cos(2.4 * index))
    if name == "Fringe":
        p[0] += (
            side
            * 0.010
            * np.exp(-(((cy - 1.535) / 0.039) ** 2))
            * fade((abs(x) - 0.075) / 0.02)
        )
        p[0] -= side * 0.002 * np.exp(-(((cy - 1.631) / 0.030) ** 2))

    if z > 0.08 and y < 1.458:
        p[0] *= 1 - 0.13 * fade((1.458 - y) / 0.104) * fade((abs(x) - 0.083) / 0.042)

    # 短い層は耳の後ろから肩へ流す。胸に下ろす層と同じ奥行きまで前へ出さない。
    if name == "Mantle" and index % 3:
        fall = fade((1.54 - y) / 0.065)
        p[0] += side * (0.123 + 0.010 * np.sin(index * 0.82) - abs(p[0])) * fall * 0.88
        p[2] += (0.026 + 0.039 * np.cos(index * 0.86) - p[2]) * fall
        p[1] += (1.422 + 0.010 * np.sin(index * 1.4) - p[1]) * fade((k - 8) / 4)
    if name == "Fringe":
        p[2] -= (
            max(0, p[2] - 0.100) * fade((1.531 - y) / 0.058) * fade((y - 1.425) / 0.046)
        )
    if z > 0.08 and y < 1.45:
        p[0] *= 1 - 0.17 * fade((1.45 - y) / 0.06)
    # 耳を覆う層の一部を、首から肩の前へ回す。肩先に沿って外へ返す。
    if name == "Mantle" and index % 3 == 1:
        end = fade((k - 7) / 4)
        flow = np.sin(2.46 * index)
        p[0] += end * (side * (0.106 + 0.016 * flow + 0.036 * fade((k - 9) / 3)) - p[0])
        p[1] += end * (
            1.373 + 0.018 * np.sin(index * 2.2) + 0.038 * fade((12 - k) / 3) - p[1]
        )
        p[2] += end * (0.083 + 0.009 * np.cos(index) - p[2])
        p += offset * end * 0.72
        p[0] -= 0.006 * end
    if z < -0.025 and y < 1.54:
        p[0] *= 1 - 0.12 * fade((1.536 - y) / 0.08)
    if name == "Fringe" and y < 1.53:
        # 真横から見たときも滑らかに襟を回り込み、肩を過ぎてから外へ向く。
        fall = fade((1.53 - y) / 0.073)
        layer = np.cos(index * 1.729)
        bend = fade((1.412 - y) / 0.086)
        xx = 0.086 + 0.014 * layer + (0.040 + 0.014 * np.sin(index * 2.4)) * bend
        zz = 0.091 + 0.049 * fade((1.49 - y) / 0.112) - 0.012 * layer
        p[0] += fall * (side * xx - p[0]) * 0.76
        p[2] += fall * (zz - p[2]) * 0.81
        p[1] += bend * (0.009 + 0.016 * np.sin(index))
        p += offset * fall * 0.48
    if name == "Mantle" and index % 3 == 2:
        # 短い束は肩先にかかるところで広げ、横から見た奥行きを残す。
        p += offset * fade((1.54 - y) / 0.065) * 0.45
        p[0] += side * 0.011 * fade((1.49 - y) / 0.067)
    if name == "Mantle" and index % 3 == 1:
        p[2] = max(
            p[2],
            (0.155 - 0.057 * fade((abs(p[0]) - 0.065) / 0.059))
            * fade((1.468 - p[1]) / 0.065),
        )


def part_lock(paths, index, settings):
    """分け目から両側に立ち上がる短い下毛で、前髪の奥を覆う。"""
    sign = np.sign(paths[-1, -1, 0])
    t = np.linspace(0, 1, 13)
    phase = np.cos(1.93 * index)
    base = settings["part"] + 0.004 * np.sin(index)
    x = base + sign * (0.002 + 0.074 * t**1.36)
    y = 1.649 + 0.050 * np.sin(1.12 * np.pi * t) + 0.006 * phase
    z = (
        0.131
        + 0.021 * np.sin(1.3 * np.pi * t)
        - 0.013 * t
        + 0.009 * np.sin(2.62 * index)
    )
    center = np.stack([x, y, z], axis=1)
    return center[None] + (paths - paths.mean(0)) * 0.45
