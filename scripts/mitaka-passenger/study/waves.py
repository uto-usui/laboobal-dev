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
        az += 0.09 * np.sin(7 * t + 9 * s) * catch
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
        cap[:, 0] = root[:, 0]
        # 耳前のウェーブは頬をかすめ、背中側は首のくびれで一度すぼまる。
        q = np.maximum((t - 0.32) / 0.68, 0)
        phase = 7.2 * s + 0.44 * jitter()
        end = style["length"] + np.clip(0.015 * jitter(), -0.035, 0.035)
        if front:
            end += 0.032 + 0.014 * np.cos(phase)
        wave = style["wave"] * np.sin(phase + 9 * q + 1.5 * np.sin(3 * q))
        f = ramp((q - 0.14) / 0.41)
        if front:
            x = sign * (
                0.075 + 0.020 * s + f * (0.035 + 0.012 * s) + wave + 0.005 * jitter()
            )
            z = (
                0.051
                + 0.044 * (1 - s)
                + f * (0.039 * s + 0.020)
                + 0.004 * jitter()
                + 0.011 * np.sin(phase + 8 * q)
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
                + 0.009 * np.sin(phase + 8 * q)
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
            # 数束だけ頬の手前を通す。輪郭を同じ直線で切らない。
            x += sign * 0.013 * np.sin(15 * q + phase) * np.sin(pi * q)
            x += sign * (
                0.012 * np.sin(12 * q + 1.1) * np.sin(pi * q)
                - 0.009 * np.sin(6 * q + 1.55)
            )
        if side:
            # 鎖骨の上に着く短い層を耳の前後へ。肩を横切る毛先はニットの表面で止める。
            stop = 1.413 + np.abs(0.013 * jitter()) + 0.038 * np.sin(phase) ** 2
            y = 1.591 + (stop - 1.591) * q
            x = sign * (
                0.095 + 0.023 * q + 0.014 * np.sin(phase + 7 * q) + 0.005 * jitter()
            )
            z = 0.115 - 0.191 * s - 0.013 * np.sin(phase + 5 * q) - 0.022 * q
            # 一部の束は耳の後ろに流して、肩口で長さをそろえない。
            trail = ramp((s - 0.53) / 0.33)
            z -= trail * 0.054 * ramp((q - 0.24) / 0.60)
            y -= trail * 0.095 * ramp((q - 0.52) / 0.48)
            z = np.where((s > 0.53) & (y < 1.431), np.minimum(z, -0.095), z)
        if not front and not side:
            # つむじの下で左右の分かれ目が縦に割れないようにする。
            x -= sign * 0.013 * s**5
        if not front:
            x += (
                sign
                * 0.008
                * np.sin(11 * q + 1.1)
                * np.sin(pi * q)
                * np.cos(s * pi / 2)
            )
        drape = np.stack([x, y, z], axis=-1)
        mix = ramp((t - 0.29) / 0.216)[:, :, None]
        path = cap * (1 - mix) + drape * mix
        for _ in range(2):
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
