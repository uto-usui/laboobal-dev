"""待合室と小さな仕事用の個室、囲いのあるらせん階段。"""

from math import cos, pi, sin

import numpy as np
import seats
from detail import plate, vent
from display import Front, rotate
from form import elbow
from workshop import Y, Z, m, unit


def room():
    m.part = "WaitingRoom"
    f = Front()
    f.box("GlazedPaver", 0, 0.03, 0, 5.914, 0.058, 2.282)
    for k in range(-9, 10):
        f.box("ThresholdLine", k * 0.297, 0.059, 0, 0.005, 0.0038, 2.219, 0.0016)
    for k in range(-3, 4):
        f.box("ThresholdLine", 0, 0.059, k * 0.297, 5.89, 0.0038, 0.005, 0.0016)
    f.box("FrameWhite", 0, 2.69, 0, 5.926, 0.111, 2.334)
    for j in range(7):
        f.box("Aluminium", 0.824 * (j - 3), 2.631, 0, 0.019, 0.036, 2.29)
        f.box("Porcelain", 0.824 * (j - 3), 2.632, 0, 0.802, 0.017, 2.263)
        if j % 2 == 0:
            vent(f.local(0.824 * (j - 3), 2.61, 0.285))
    for side in (-1, 1):
        wall = f.local(0, 0, side * 1.131, yaw=0 if side > 0 else pi)
        wall.box("FrameWhite", 0, 2.496, 0.002, 5.899, 0.345, 0.073)
        wall.box("OrangeBand", 0, 2.492, 0.041, 5.871, 0.236, 0.011)
        for h in (2.356, 2.629):
            wall.box("Satin", 0, h, 0.04, 5.87, 0.018, 0.024)
        wall.box("FrameWhite", 0, 0.128, 0.006, 5.922, 0.246, 0.069)
        wall.box("ApronSteel", 0, 0.023, 0.029, 5.89, 0.042, 0.05)
        for j in range(5):
            u = (j - 2) * 1.153
            wall.box(
                "FrostFilm" if j in (0, 4) else "ClearRoom",
                u,
                1.285,
                0.013,
                1.134,
                2.064,
                0.018,
            )
            for k in (-1, 1):
                y = 1.285 + k * 1.024
                wall.box("Seal", u, y, 0.022, 1.157, 0.036, 0.022)
                wall.box("Aluminium", u, y + k * 0.016, 0.028, 1.147, 0.034, 0.036)
            wall.box("FrostDots", u, 1.19, 0.028, 1.089, 0.036, 0.005)
            for t in (-0.394, -0.202, 0.202, 0.394):
                wall.round("FrostDots", u + t, 1.114, 0.029, 0.011, 0.004, Z, n=28)
        for i in range(6):
            u = (i - 2.5) * 1.153
            wall.box("FrameWhite", u, 1.448, 0, 0.048, 2.478, 0.081)
            for k in [-1, 1]:
                wall.box(
                    "Satin", u + k * 0.021, 1.276, 0.042, 0.004, 2.074, 0.013, 0.0016
                )
                wall.box("Seal", u + k * 0.024, 1.271, 0.026, 0.008, 2.017, 0.017)
            wall.box("Ivory", u, 2.496, 0.049, 0.017, 0.311, 0.021)
            for y in (0.219, 2.331):
                wall.round("BoltIron", u, y, 0.043, 0.005, 0.005, Z, n=24)
        door = f.local(side * 2.937, 0, 0, yaw=side * pi / 2)
        door.box("FrameWhite", 0, 2.502, -0.002, 2.328, 0.368, 0.098)
        door.box("OrangeBand", 0, 2.495, 0.049, 2.174, 0.217, 0.014)
        door.box("Seal", 0, 2.356, 0.042, 2.181, 0.011, 0.014)
        door.box("ApronSteel", 0, 2.342, 0.048, 2.179, 0.017, 0.021)
        for k in (-1, 1):
            door.box("FrameWhite", k * 1.102, 1.368, 0.014, 0.122, 2.731, 0.106)
            door.box("Aluminium", k * 1.055, 1.361, 0.069, 0.012, 2.702, 0.014)
            door.box("Satin", k * 1.159, 1.346, 0.018, 0.013, 2.671, 0.103)
            door.box("Steel", k * 1.095, 0.035, 0.064, 0.108, 0.057, 0.017)
            door.box("Ivory", k * 1.093, 2.458, 0.082, 0.071, 0.114, 0.046)
            door.box("MilkLens", k * 1.092, 2.455, 0.11, 0.046, 0.065, 0.018)
        door.box("FrameWhite", 0, 0.038, 0, 2.082, 0.056, 0.139)
        for t in (-0.042, 0.042):
            door.box("Satin", 0, 0.061, t, 2.04, 0.018, 0.029)
        # 動きのない建具でも、戸袋、ゴム、溝のある蹴板を引き戸側と描き分ける。
        for k in (-1, 1):
            half = door.local(0.51 * k, 0.061, 0.012 if k < 0 else -0.055)
            half.box("ClearRoom", 0, 1.206, 0, 1.003, 2.016, 0.017)
            half.box("FrameWhite", 0, 0.117, 0, 1.015, 0.232, 0.061)
            half.box("FrameWhite", 0, 2.204, 0, 1.017, 0.087, 0.072)
            for sign in (-1, 1):
                half.box("FrameWhite", sign * 0.496, 1.102, 0, 0.036, 2.192, 0.07)
                half.box("Seal", sign * 0.469, 1.159, 0.008, 0.011, 2.046, 0.019)
                half.box("Satin", sign * 0.491, 1.117, 0.032, 0.014, 2.218, 0.012)
            for h in (0.234, 2.153):
                half.box("Seal", 0, h, 0.011, 0.951, 0.017, 0.014)
                half.box("Aluminium", 0, h - 0.008, 0.025, 0.958, 0.013, 0.031)
            half.round("Ink", -0.338, 1.071, 0.013, 0.011, 0.004, Z, n=24)
            half.round("Ink", 0.341, 1.071, 0.013, 0.011, 0.004, Z, n=24)
            if k < 0:
                half.mark("Waiting", 0, 1.664, 0.014, 0.652, 0.877)
                half.mark("Waiting", 0, 1.664, -0.014, 0.652, 0.877)
                elbow(
                    "Polish",
                    [
                        half(-0.438, 0.471, -0.211),
                        half(-0.438, 1.021, -0.211),
                        half(0.382, 1.021, -0.211),
                        half(0.382, 0.467, -0.211),
                    ],
                    half.n,
                    0.079,
                    0.016,
                    48,
                )
                for j in (-1, 1):
                    half.box("Steel", j * 0.41, 0.239, -0.213, 0.028, 0.462, 0.031)
            else:
                for i in range(7):
                    half.box("Brush", 0, 0.073 + i * 0.028, 0.032, 0.963, 0.013, 0.013)
                half.box("Ink", 0.437, 1.057, 0.037, 0.037, 0.219, 0.033)
                half.box("Satin", 0.437, 1.057, 0.059, 0.018, 0.183, 0.014)
                half.mark("Slide", 0.231, 1.146, 0.018, 0.214, 0.079)
                half.round("Polish", 0.359, 0.038, 0.046, 0.015, 0.008, Z, n=28)
        plate(door, "Seal", 0.512, 2.273, 0.04, 0.294, 0.054, 0.071, 0.017)
        door.box("Lens", 0.514, 2.266, 0.079, 0.206, 0.027, 0.017)
        door.round("DrinksLED", 0.625, 2.272, 0.079, 0.008, 0.011, Z, n=23)
        door.box("Ink", -0.384, 2.638, -0.493, 0.021, 0.284, 0.036)
        wall.local(2.303, 1.48, -0.013, yaw=pi).mark("RoomRules", 0, 0, 0, 0.344, 0.504)
    f.box("FrameWhite", 0, 2.776, 0.264, 1.007, 0.121, 0.882)
    for j in range(12):
        f.box("Kick", -0.401 + 0.073 * j, 2.836, 0.253, 0.039, 0.016, 0.765)
    for x in (-2.58, -1.263, 0, 1.263, 2.58):
        f.box("Satin", x, 2.757, 0, 0.028, 0.034, 2.352)
    for side in (-1, 1):
        g = f.local(side * 2.33, 0, 0.943, yaw=pi if side < 0 else 0)
        g.round("Brush", 0, 0.551, 0, 0.024, 1.04, n=42)
        g.round("Brush", 0, 0.082, 0, 0.062, 0.048, n=54)
        g.round("Brush", 0, 1.026, -0.338, 0.024, 0.72, Z, n=36)


def room_at(x, z):
    m.place("WaitingRoom", (x, 0, z))
    for i in (-1, 1):
        m.place("LampTube", (x + i * 1.327, 2.557, z - 0.272))
    seats.bench(Front(x, 0.058, z + 0.708, -Z), inside=True)


def office():
    m.part = "Pod"
    f = Front()
    f.box("Steel", 0, 0.086, 0, 1.762, 0.171, 1.654)
    f.box("WoodPod", 0, 0.572, 0, 1.824, 0.842, 1.692)
    f.box("WoodPod", 0, 2.178, 0, 1.842, 0.414, 1.711)
    f.box("Ivory", 0, 1.977, 0, 1.664, 0.052, 1.527)
    for side in (-1, 1):
        for k in (-1, 1):
            ct = f.local(0, 0, 0, yaw=pi / 2 if k > 0 else 0)
            g = ct.local(
                0, 0, (0.887 if k > 0 else 0.817) * side, yaw=0 if side > 0 else pi
            )
            w = 1.674 if k > 0 else 1.827
            g.box("RoomFilm", 0, 1.478, 0, w, 1.039, 0.018)
            g.mark("PodName", 0, 2.179, 0.046, w - 0.111, 0.35)
            for j in (-1, 0, 1):
                g.box(
                    "Aluminium", j * (w / 2 - 0.026), 1.479, 0.022, 0.049, 1.074, 0.077
                )
                g.box("FrameWhite", 0, 1.483 + j * 0.504, 0.022, w, 0.057, 0.066)
            g.box("Satin", 0, 0.168, 0.033, w, 0.039, 0.068)
            for i in range(19):
                g.box("Bronze", (i - 9) * w / 19, 0.552, 0.039, 0.009, 0.747, 0.016)
    front = f.local(0.918, 0, 0, yaw=pi / 2)
    front.box("Stanchion", 0.431, 1.04, 0.018, 0.76, 1.862, 0.064)
    front.box("ClearRoom", 0.436, 1.534, 0.057, 0.642, 0.794, 0.019)
    front.box("Steel", 0.433, 0.729, 0.056, 0.641, 0.65, 0.016)
    front.box("Polish", 0.151, 1.17, 0.088, 0.037, 0.437, 0.044)
    plate(front, "Ink", -0.097, 1.347, 0.074, 0.158, 0.38, 0.079, 0.015)
    front.mark("PodPanel", -0.097, 1.408, 0.116, 0.124, 0.192)
    for k in (-1, 1):
        front.box("Lamp", k * 0.612, 1.966, -0.228, 0.262, 0.024, 0.273)


def spiral():
    m.part = "WindingStep"
    radius = 0.553
    angle = 2 * pi / 17
    a = np.linspace(-angle * 0.497, angle * 0.497, 30)
    radial = np.stack([np.cos(a), a * 0, np.sin(a)], axis=1)
    m.sweep(
        "StairPaint",
        radial * radius,
        np.cross(radial, Y),
        radial,
        m.rect(0.784, 0.058, 0.004, 6),
        0.0012,
        uv_scale=1.992,
        path_error=0.000028,
    )
    q = np.array([cos(a[0]), 0, sin(a[0])])
    m.member(
        "Steel", q * 0.187 + 0.028 * Y, q * 0.915 + 0.028 * Y, 0.023, 0.017, Y, 0.0023
    )
    m.member(
        "StairPaint",
        q * 0.154 - 0.087 * Y,
        q * 0.937 - 0.087 * Y,
        0.144,
        0.022,
        Y,
        0.0031,
    )
    m.part = "Winding"
    f = Front()
    f.round("ApronSteel", 0, 1.94, 0, 0.168, 3.864, n=124, bevel=0.003)
    f.round("Joint", 0, 0.119, 0, 0.333, 0.22, n=184, bevel=0.0034)
    f.round("PodStone", 0, 0.088, 0, 1.056, 0.164, n=268, bevel=0.0045)
    f.round("Tarmac", 0, 0.173, 0, 1.018, 0.012, n=268, bevel=0.0031)
    f.round("StairPaint", 0, 3.893, 0, 1.047, 0.233, n=273, bevel=0.0041)
    for j in range(3):
        f.round("Alloy", 0, 3.772 + j * 0.138, 0, 1.064, 0.028, n=262, bevel=0.0021)

    def helix(first, last, off, r, section, rad, mat):
        a = np.linspace(first, last, 1 + int((last - first) * 19))
        t = 4.94 - a * angle
        axis = np.column_stack((np.cos(t), t * 0, np.sin(t)))
        pos = axis * r
        pos[:, 1] = 0.235 + a * 0.184 + off
        direction = unit(
            np.stack(
                [r * angle * np.sin(t), np.full_like(a, 0.184), -r * angle * np.cos(t)],
                axis=1,
            )
        )
        err = (r + rad) * (1 - cos(angle / 37))
        m.sweep(
            mat, pos, direction, axis, section, 0.00133, uv_scale=1.63, path_error=err
        )

    # 外板と内側の緑の面は踏段に沿ってらせんを描く。上端にすき間を空けて手を掛ける。
    helix(
        1.2, 16.368, 0.358, 0.968, m.rect(0.028, 0.932, 0.004, 6), 0.287, "StairPaint"
    )
    helix(
        1.26, 16.336, 0.358, 0.951, m.rect(0.014, 0.908, 0.0032, 6), 0.281, "StairInner"
    )
    helix(0, 15.04, 1.031, 0.971, m.round_section(0.019, 44), 0.02, "Polish")
    helix(1.24, 16.332, 0.76, 0.97, m.round_section(0.016, 40), 0.02, "StairPaint")
    for i in range(16):
        t = 4.94 - i * angle
        q = np.array([cos(t), 0, sin(t)]) * 0.97
        m.pipe(
            "StairPaint",
            q + Y * (0.283 + i * 0.184),
            q + Y * (1.271 + i * 0.184),
            0.014,
            34,
        )
        if i % 2 == 0:
            m.pipe(
                "Aluminium",
                q + Y * (1.167 + i * 0.184),
                q + Y * (1.218 + i * 0.184),
                0.021,
                40,
            )
    for k in range(7):
        g = f.local(-0.446, 0, -0.945 + k * 0.153, yaw=-pi / 2)
        g.tube("Steel", (0, 0.069, 0), (0, 2.109, 0), 0.013, 32)
        for y in (0.175, 1.162, 2.092):
            g.box("Satin", 0, y, 0, 0.156, 0.019, 0.017)
        g.round("Joint", 0, 0.169, 0, 0.035, 0.031, n=34)
    g = f.local(-0.478, 1.583, -0.718, yaw=-pi / 2)
    g.sign("StaffOnly", 0, 0, 0.041, 0.347, 0.198, "Steel", 0.019, 0.012)
    for k in (-1, 1):
        f.box("Ivory", k * 0.716, 3.764, 0, 0.197, 0.19, 1.858)
        f.box("Brush", k * 0.716, 3.618, 0, 0.156, 0.041, 1.475)
    f.box("PodStone", -0.867, 0.091, -0.391, 0.617, 0.185, 0.92)
    f.box("Steel", -1.166, 0.173, -0.39, 0.042, 0.037, 0.91)


def spiral_at(x, z):
    m.place("Winding", (x, 0, z), rotate(0.427))
    for i in range(20):
        m.place(
            "WindingStep",
            (x, 0.205 + 0.184 * i, z),
            rotate(0.427 - (4.94 - i * 2 * pi / 17)),
        )
