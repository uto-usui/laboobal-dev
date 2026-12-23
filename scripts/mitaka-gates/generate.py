"""主改札と自由通路。入口側は西、1番通路は係員室の横。"""

import sys
from math import cos, pi, sin
from pathlib import Path

import numpy as np

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "mitaka-atrium" / "places")
)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import workshop as w
from detail import plate, row
from display import Front, rotate
from hall import concourse
from workshop import X, Y, Z, m

floor = 6
# 2つの乗客経路は変更せず、3番と12番の通路の中央を通す。
pitch = 49 / 54


def latch(f, x, y, z, r=0.006):
    f.round("Satin", x, y, z, r, 0.0048, Z, n=32, bevel=0.001)
    f.local(x, y, z + 0.0023, roll=x * 31 + y * 17).box(
        "Seal", 0, 0, 0, r * 1.2, 0.003, 0.0028, 0.0013
    )


def skin():
    m.part = "GateSkin"
    f = Front()
    # 側板の継ぎ目を水平に走らせ、下は幅木まで一段引っ込める。
    plate(f, "Kick", 0, 0.072, 0, 1.848, 0.133, 0.263, 0.033, 0.0032)
    f.box("Seal", 0, 0.028, 0, 1.76, 0.056, 0.224)
    for side in (-1, 1):
        for i in (-1, 1):
            f.box("Satin", side * 0.853, 0.031, i * 0.098, 0.111, 0.024, 0.071)
            f.round("Angle", side * 0.853, 0.048, i * 0.101, 0.019, 0.014, n=40)
    plate(
        f, "Ink", 0, 0.59, 0, 1.985, 1.026, 0.27, [0.181, 0.181, 0.081, 0.081], 0.0041
    )
    for side in (-1, 1):
        wall = f.local(0, 0, side * 0.138, yaw=0 if side > 0 else pi)
        plate(
            wall,
            "GateSteel",
            0,
            0.49,
            0,
            1.978,
            0.795,
            0.011,
            [0.023, 0.023, 0.076, 0.076],
            0.0026,
        )
        for y in (0.129, 0.279, 0.739, 0.88):
            wall.box("Satin", 0, y, 0.006, 1.773, 0.003, 0.0035, 0.00134)
        for sign in (-1, 1):
            x = sign * 0.621
            plate(wall, "GateSteel", x, 0.509, 0.008, 0.709, 0.442, 0.008, 0.011)
            wall.box("Seal", x, 0.729, 0.012, 0.673, 0.003, 0.0031, 0.0014)
            for k in (-1, 1):
                latch(wall, x + k * 0.305, 0.349, 0.013)
                latch(wall, x + k * 0.305, 0.688, 0.013)
            wall.box("Steel", sign * 0.553, 0.785, 0.012, 0.806, 0.116, 0.008)
            for i in range(6):
                wall.round(
                    "Ink",
                    sign * (0.377 + i * 0.026),
                    0.795,
                    0.017,
                    0.008,
                    0.005,
                    Z,
                    n=34,
                )
            wall.box("Seal", sign * 0.893, 0.488, 0.014, 0.004, 0.317, 0.003, 0.0014)
            for i in range(11):
                plate(
                    wall,
                    "Kick",
                    sign * (0.313 + 0.022 * i),
                    0.185,
                    0.009,
                    0.012,
                    0.047,
                    0.006,
                    0.004,
                )
            plate(
                wall,
                "GateGlass",
                sign * 0.601,
                0.947,
                0.001,
                0.668,
                0.083,
                0.012,
                0.024,
            )
        wall.box("Seal", 0, 0.478, 0.007, 0.097, 0.476, 0.023)
        for k in (-1, 1):
            wall.box("Satin", k * 0.051, 0.478, 0.024, 0.018, 0.502, 0.012)
            wall.box("Ink", k * 0.031, 0.478, 0.025, 0.014, 0.463, 0.008)
    for side in [-1, 1]:
        end = Front(normal=X * side)
        plate(end, "GateSteel", 0, 0.515, 0.977, 0.271, 0.713, 0.027, 0.057)
        for j in (-1, 1):
            end.box("Seal", 0.124 * j, 0.471, 0.994, 0.011, 0.697, 0.012)
        for u in (0.102, -0.102):
            latch(end, u, 0.331, 0.996, 0.007)
    # 天板は中央のふくらみを境に機器側と案内側に分かれる。
    f.box("GateBlue", 0, 1.101, 0, 1.617, 0.023, 0.272, 0.0045)
    for s in (-1, 1):
        f.box("Steel", 0, 1.114, s * 0.13, 1.621, 0.006, 0.007, 0.0023)
    f.box("Seal", 0, 1.116, 0, 1.596, 0.007, 0.006, 0.0022)


def cover(active, black):
    m.part = ("Reader" if active else "Return") + ("End" if black else "Green")
    f = Front()
    cover = "Graphite" if black else "Apple"
    f.box(cover, 0, 0.517, 1.003, 0.276, 0.723, 0.038, 0.004)
    for k in (-1, 1):
        f.box("GateSteel", k * 0.139, 0.596, 0.956, 0.015, 0.579, 0.084)
    # 折り返す帯は黒いセンサー窓を挟み、上の曲げ部分から読取面につながる。
    angles = np.linspace(0, pi / 2, 54)
    for u, width in ((-0.123, 0.032), (0.022, 0.251)):
        rr = 0.181
        path = np.column_stack(
            (angles * 0 + u, 0.921 + rr * np.sin(angles), 0.818 + rr * np.cos(angles))
        )
        m.sweep(
            cover if (u < 0 or not active) else "GateBlue",
            path,
            np.column_stack((angles * 0, np.cos(angles), -np.sin(angles))),
            X,
            m.rect(width, 0.039, 0.0036, 6),
            0.0016,
            path_error=(rr + 0.02) * (1 - cos(pi / 212)),
        )
    f.box(cover, -0.124, 1.111, 0.047, 0.033, 0.023, 1.542, 0.0031)
    if active and not black:
        f.box(cover, 0, 1.121, 0.321, 0.263, 0.009, 0.962, 0.0032)
        f.box("GateBlue", 0, 1.13, 0.526, 0.192, 0.018, 0.369, 0.005)
        f.box("GateSteel", 0.115, 1.121, 0.166, 0.028, 0.024, 1.322, 0.0034)
    f.box(cover, 0, 0.132, 0.972, 0.269, 0.042, 0.064, 0.004)
    for k in (-1, 1):
        f.box("Seal", 0, 0.445 + k * 0.179, 1.024, 0.257, 0.003, 0.004, 0.0014)
        latch(f, 0.112 * k, 0.402, 1.023, 0.006)
    if not active:
        f.box(cover, 0, 0.85, 1.005, 0.272, 0.153, 0.034)
        return
    plate(f, "Ink", 0.008, 0.564, 1.024, 0.211, 0.205, 0.023, 0.018)
    f.mark("ArrowScreen" if black else "CardScreen", 0.008, 0.564, 1.038, 0.19, 0.165)
    plate(f, "GateGlass", 0.008, 0.564, 1.043, 0.196, 0.174, 0.005, 0.011)
    f.mark("Caution", 0.009, 0.331, 1.026, 0.145, 0.103)
    # 二次元コードの読み取り部。奥に黒い受け、傾けた窓に白い光が2列入る。
    plate(f, "Scarlet", 0.014, 0.817, 1.036, 0.22, 0.139, 0.161, 0.023, 0.004)
    f.mark("Code", 0.014, 0.811, 1.12, 0.18, 0.092)
    slope = f.local(0.014, 0.891, 1.037, tilt=-1.029)
    plate(slope, "Scarlet", 0, 0, -0.024, 0.217, 0.207, 0.062, 0.025, 0.004)
    plate(slope, "Ink", 0, 0, 0.005, 0.176, 0.19, 0.015, 0.017)
    slope.mark("Scanner", 0, 0.058, 0.016, 0.149, 0.055)
    plate(slope, "ReaderGlass", 0, -0.032, 0.018, 0.132, 0.103, 0.014, 0.015)
    for k in (-1, 1):
        slope.box("ScanLED", k * 0.047, -0.032, 0.027, 0.004, 0.083, 0.004)
    plate(slope, "GateGlass", 0, -0.032, 0.03, 0.134, 0.105, 0.005, 0.014)
    for k in (-1, 1):
        slope.box("Graphite", k * 0.074, -0.032, 0.024, 0.012, 0.117, 0.021, 0.003)
    slope.box("Ink", 0, -0.083, 0.025, 0.139, 0.011, 0.019)
    slope.box("Ink", 0, 0.021, 0.025, 0.139, 0.011, 0.019)
    slope.box("Lens", 0, -0.037, 0.029, 0.043, 0.034, 0.006)
    slope.round("GateGlass", 0, -0.037, 0.032, 0.014, 0.007, Z, n=50)
    for k in (-1, 1):
        latch(slope, 0.093 * k, 0.079, 0.009)
    f.mark("YellowRule", 0.122, 0.761, 1.026, 0.034, 0.303)
    if not black:
        # 注意を印刷した細い帯と側板の端を同じ円弧に沿わせる。
        r = 0.238
        thick = 0.047
        u = 0.139
        y = 0.94
        z = 0.796
        arc = np.column_stack(
            (angles * 0 + u, y + r * np.sin(angles), z + r * np.cos(angles))
        )
        tangent = np.column_stack((angles * 0, np.cos(angles), -np.sin(angles)))
        m.sweep(
            "Apple",
            arc,
            tangent,
            X,
            m.rect(0.041, thick, 0.0041, 6),
            0.0016,
            path_error=(r + thick / 2) * (1 - cos(pi / 212)),
        )
        f.box("Apple", u, 1.112, 0.426, 0.041, 0.179, 0.742, 0.0041)
        f.box("Apple", u, 0.806, z + r, 0.041, 0.268, thick, 0.0041)
        plate(
            f.local(u, 0, 0, yaw=pi / 2),
            "Apple",
            -0.8295,
            0.99,
            0,
            0.439,
            0.408,
            0.036,
            [0.008, 0.253, 0.011, 0.011],
            0.0038,
        )
        outer = r + thick / 2 + 0.0024
        chord = 0.342
        center = (outer**2 - (chord * 0.5) ** 2) ** 0.5
        guard = f.local(u, y + center / 2**0.5, z + center / 2**0.5, tilt=-pi / 4)
        guard.mark(
            "TopRule",
            0,
            0,
            0,
            0.033,
            chord,
            bend=lambda _, v: np.sqrt(outer**2 - ((v - 0.5) * chord) ** 2) - center,
        )
    top = f.local(0.017, 1.138 if not black else 1.121, 0.511, tilt=-pi / 2)
    plate(top, "GateBlue", 0, 0.003, 0.003, 0.206, 0.608, 0.02, 0.041, 0.004)
    top.round("Seal", 0, 0.072, 0.014, 0.084, 0.011, Z, n=100)
    top.round("ReaderGlass", 0, 0.072, 0.02, 0.078, 0.012, Z, n=100)
    top.mark("Tap", 0, 0.071, 0.028, 0.146, 0.146)
    for j in range(28):
        a = (j + 0.5) * pi / 14
        top.round(
            "TapLED",
            0.076 * cos(a),
            0.071 + 0.076 * sin(a),
            0.029,
            0.0027,
            0.004,
            Z,
            n=16,
            bevel=0.0011,
        )
    top.mark("TapLabel", 0, 0.199, 0.016, 0.168, 0.052)
    if black:
        # 端と中央の磁気券対応機だけに黄色い差し込み口を設ける。
        holder = f.local(0.019, 1.078, 0.897, tilt=-1.132)
        plate(holder, "GateBlue", 0, 0, 0.013, 0.235, 0.193, 0.067, 0.024, 0.004)
        plate(holder, "Alert", 0, 0.014, 0.052, 0.189, 0.092, 0.017, 0.013)
        plate(holder, "Seal", 0, 0.014, 0.059, 0.161, 0.055, 0.012, 0.008)
        holder.box("Satin", 0, 0.018, 0.065, 0.145, 0.012, 0.004, 0.0016)
        holder.mark("Inlet", 0, -0.059, 0.049, 0.181, 0.037)
    payout = f.local(-0.034, 1.123, -0.432, tilt=-pi / 2)
    plate(payout, "GateBlue", 0, 0.02, 0, 0.202, 0.55, 0.022, 0.018)
    plate(payout, "Seal", 0, 0.148, 0.014, 0.169, 0.214, 0.014, 0.011)
    payout.mark("Balance", 0, 0.148, 0.023, 0.155, 0.196)
    plate(payout, "GateGlass", 0, 0.148, 0.027, 0.158, 0.199, 0.005, 0.008)
    payout.box("BlueBlack", 0, 0.017, 0.014, 0.194, 0.029, 0.006)
    for i in range(14):
        payout.box("TapLED", 0.0123 * (i - 6.5), 0.016, 0.021, 0.009, 0.013, 0.009)
    plate(payout, "Alert", 0, -0.077, 0.017, 0.156, 0.067, 0.017, 0.012)
    plate(payout, "Seal", 0, -0.077, 0.027, 0.138, 0.043, 0.011, 0.007)
    payout.box("Steel", 0, -0.077, 0.032, 0.121, 0.01, 0.004, 0.0016)
    payout.mark("Pickup", 0, -0.209, 0.015, 0.187, 0.105)


def wings():
    # 軸を原点に持つため、通行中の2組は実行時に羽根を回して開ける。
    for direction in (-1, 1):
        m.part = "WingIn" if direction < 0 else "WingOut"
        f = Front()
        plate(f, "Petal", 0.147, 0, 0, 0.294, 0.315, 0.033, 0.028, 0.0034)
        for d in (-1, 1):
            p = f.local(0.153, 0, 0.018 * d, yaw=0 if d > 0 else pi)
            if d == direction:
                p.round("RedDisk", 0, 0, 0.002, 0.084, 0.005, Z, n=112)
                p.box("Enamel", 0, 0, 0.006, 0.127, 0.029, 0.005)
        f.round("Steel", 0, 0, 0, 0.016, 0.356, Y, n=46)
        f.round("Ink", 0, 0.163, 0, 0.021, 0.035, Y, n=46)


def array():
    m.corner_steps = 6
    skin()
    for black in (False, True):
        for active in (False, True):
            cover(active, black)
    wings()
    m.corner_steps = 4
    m.part = "Apron"
    for i in range(15):
        z = pitch * (i - 7)
        center = np.array([-28.0, floor, z])
        m.place("GateSkin", center)
        for s in (-1, 1):
            g = Front(*center, normal=X * s)
            active = (s < 0 and (i >= 7 or i == 3)) or (s > 0 and (i <= 7 or i == 11))
            black = i in (0, 7, 14)
            m.place(
                ("Reader" if active else "Return") + ("End" if black else "Green"),
                center,
                g.basis,
            )
            for k in (-1, 1):
                number = i + int(k > 0)
                if 1 <= number <= 14:
                    row(
                        g,
                        "Numbers",
                        -s * k * 0.042,
                        0.205,
                        1.026,
                        0.083,
                        0.061,
                        (7, 2),
                        1,
                        number - 1,
                    )
        if i == 14:
            break
        for side in (-1, 1):
            name = (
                "WingIn"
                if side * (1 if (i >= 7) != (i in (2, 11)) else -1) < 0
                else "WingOut"
            )
            # マークのある面を出口専用の側にそろえる。
            m.place(
                name, (-28.0, 6.57, z + pitch / 2 + side * 0.3), rotate(side * pi / 2)
            )
    for k in (-1, 1):
        for v in [-0.99, 0, 1.01]:
            w.pipe(
                "GateSteel",
                (-28 + v, floor, 6.77 * k),
                (-28 + v, 6.886, 6.77 * k),
                0.02,
                50,
            )
            w.pipe(
                "Steel",
                (-28 + v, floor, 6.77 * k),
                (-28 + v, 6.046, 6.77 * k),
                0.057,
                78,
            )
        for y in [6.114, 6.879]:
            w.pipe(
                "GateSteel", (-29.025, y, 6.77 * k), (-26.971, y, 6.77 * k), 0.023, 58
            )
        for j in range(16):
            x = -28.93 + 0.124 * j
            w.pipe("Satin", (x, 6.121, 6.77 * k), (x, 6.878, 6.77 * k), 0.011, 28)
    w.panel("Threshold", (-28, 6.002, 0), (2.79, 0.01, 13.71))
    for i in range(14):
        z = (i - 6.5) * pitch
        w.panel("GateStone", (-28, 6.008, z), (2.31, 0.015, pitch - 0.006), 0.0024)
        for s in (-1, 1):
            w.panel(
                "Mortar",
                (-28 + s * 0.661, 6.016, z),
                (0.003, 0.003, pitch - 0.009),
                0.0014,
            )


def build():
    array()
    concourse()


if __name__ == "__main__":
    w.finish("gates", build, ("Reader", "GateSkin", "Return", "Ticket", "Portico"))
