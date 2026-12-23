"""ホームの上屋。8 m ごとに下弦材を組み、左右の柱から母屋と雨樋を受ける。"""

from math import cos, pi

import numpy as np
from detail import plate
from display import Front
from form import elbow
from workshop import X, Y, Z, m


def bolt(f, x, y, z, axis=Z, n=24):
    f.round("BoltIron", x, y, z, 0.012, 0.012, axis, n=n, bevel=0.0015)


def box_beam(g, span, w=0.156, h=0.206):
    g.box("BeamPaint", 0, 0, 0, w * 0.108, h, span)
    for k in (-1, 1):
        g.box("BeamPaint", 0, k * (h - 0.018) / 2, 0, w, 0.019, span)
        g.box("BeamEdge", 0, k * (h - 0.01) / 2, 0, w - 0.036, 0.011, span - 0.009)


def bracket():
    m.part = "Bridle"
    f = Front()
    f.box("BeamPaint", 0, 0.023, 0, 0.314, 0.038, 0.344)
    f.box("BeamEdge", 0, 0.068, 0, 0.239, 0.053, 0.261)
    for i in (-1, 1):
        f.box("BeamPaint", i * 0.098, 0.191, 0, 0.024, 0.344, 0.252)
        f.box("BeamPaint", 0, 0.209, i * 0.119, 0.19, 0.271, 0.028)
        for k in (-1, 1):
            for h in (0.134, 0.278):
                bolt(f, i * 0.074, h, k * 0.138)
            bolt(f, i * 0.117, -0.002, k * 0.128, Y)
    m.part = "Speaker"
    g = f.local(0, 0, 0, tilt=-0.221)
    g.box("Coal", 0, 0, -0.082, 0.274, 0.155, 0.186)
    plate(g, "BeamPaint", 0, 0, 0, 0.394, 0.237, 0.142, 0.022, 0.004)
    plate(g, "AlarmPanel", 0, 0.002, 0.066, 0.342, 0.186, 0.023, 0.013, 0.0029)
    for i in range(15):
        g.box("Seal", 0, 0.012 * (i - 7), 0.084, 0.329, 0.005, 0.008, 0.0018)
    g.box("BeamPaint", 0, 0.119, 0.098, 0.397, 0.021, 0.11)
    g.box("Alloy", 0, 0.223, -0.061, 0.041, 0.268, 0.057)
    g.box("BeamPaint", 0, 0.347, -0.062, 0.228, 0.022, 0.202)
    for x in [-0.17, 0.17]:
        bolt(g, x, -0.086, 0.075)
    m.part = "LightBridle"
    f.box("Angle", 0, -0.056, 0, 0.161, 0.112, 0.141)
    f.box("Brush", 0, -0.104, 0, 0.207, 0.033, 0.308)
    for side in (-1, 1):
        f.box("BaseIron", 0, -0.198, side * 0.124, 0.08, 0.192, 0.014)
        bolt(f, 0, -0.177, side * 0.136)
    m.part = "SteelPin"
    f.box("IronPaint", 0, 0.046, 0, 0.082, 0.057, 0.097)
    f.round("Steel", 0, 0.089, 0, 0.019, 0.027, n=32)
    f.box("Joint", 0, 0.112, 0, 0.056, 0.017, 0.062)


def crossbar():
    m.part = "Crossbar"
    f = Front()
    for k in (-1, 1):
        slope = -k * 0.057
        g = f.local(0, 0.153, 2.633 * k, tilt=slope)
        box_beam(g, 5.329, 0.107, 0.123)
        for s in (-1, 1):
            g.box("BeamPaint", s * 0.067, 0.004, 2.152 * k, 0.019, 0.231, 0.584)
            g.box("BeamPaint", s * 0.066, 0.038, -0.319 * k, 0.021, 0.198, 1.042)
            for y in (-0.046, 0.059):
                for z in (1.946, 2.096, 2.312):
                    bolt(g, s * 0.081, y, k * z, X)
        f.box("BeamPaint", 0, 0.049, 0.073 * k, 0.156, 0.124, 0.216)
        f.box("BeamEdge", 0, 0.151, 0.072 * k, 0.191, 0.017, 0.217)
        f.beam(
            "BeamPaint",
            (0, 0.105, k * 0.074),
            (0, 0.417, k * 2.643),
            0.051,
            0.042,
            axis=X,
        )
        f.beam(
            "BeamPaint",
            (0, 0.127, k * 1.75),
            (0, 0.549, k * 3.296),
            0.041,
            0.037,
            axis=X,
        )
        f.beam(
            "BaseIron",
            (0, 0.349, k * 3.937),
            (0, 0.456, k * 5.209),
            0.015,
            0.041,
            axis=X,
        )
        f.box("BeamPaint", 0, 0.363, k * 2.22, 0.172, 0.428, 0.149)
        for h in (0.219, 0.453):
            for sign in (-1, 1):
                bolt(f, 0.033 * sign, h, k * 2.302)
        f.box("BeamPaint", 0, 0.611, k * 4.971, 0.093, 0.453, 0.099)
    f.box("BeamPaint", 0, 0.149, 0, 0.248, 0.175, 0.743)
    f.box("Satin", 0, 0.259, 0, 0.215, 0.062, 0.627)
    for s in (-1, 1):
        f.box("Joint", 0, 0.307, s * 0.265, 0.131, 0.149, 0.067)
        bolt(f, 0.066, 0.319, s * 0.265, X)
    f.box("BeamPaint", 0, 0.035, 0, 0.158, 0.05, 0.839)


def roofing():
    m.part = "Canopy"
    f = Front()
    for k in (-1, 1):
        g = f.local(0, 0.548, 2.744 * k, tilt=-k * 0.083)
        g.box("Corrugated", 0, 0.003, 0, 7.997, 0.067, 5.58)
        for i in range(22):
            q = (i - 10.5) * 8 / 22
            g.box("Channel", q, -0.048, 0, 0.121, 0.046, 5.513)
            for s in (-1, 1):
                g.local(q + 0.063 * s, -0.051, 0, roll=s * 0.74).box(
                    "BeamEdge", 0, 0, 0, 0.036, 0.017, 5.52
                )
        for y in [0.074, 1.311, 2.209, -2.092, -1.013]:
            rail = g.local(0, -0.138, k * y, yaw=pi / 2)
            box_beam(rail, 8.0, 0.082, 0.123)
        for j in (-1, 1):
            g.beam(
                "Cable",
                (j * 3.72, -0.142, -2.164),
                (0, -0.142, 2.282),
                0.015,
                0.02,
                axis=Y,
            )
        f.box("Gutter", 0, 0.701, k * 5.429, 8.003, 0.274, 0.13)
        f.box("BeamEdge", 0, 0.577, k * 5.477, 7.998, 0.041, 0.137)
        f.box("LightMetal", 0, 0.504, k * 5.31, 7.992, 0.036, 0.257)
        for v in (-0.054, 0.054):
            f.round("Steel", 0, 0.512, k * 5.3 + v, 0.017, 8.001, X, n=28)
        f.box("BeamPaint", 0, 0.037, 1.378 * k, 7.988, 0.091, 0.214)
        # 母屋の内側は太い幹線、軒寄りはラダーに収めた細い信号線。
        for i in range(6):
            f.round(
                "Cable" if i % 3 else "BeamPaint",
                0,
                0.092 + (i // 3) * 0.058,
                k * (1.192 + i % 3 * 0.071),
                0.029,
                8.006,
                X,
                n=34,
            )
        for side in [-1, 1]:
            f.box("Alloy", 0, -0.072, side * 0.168 + k * 3.118, 7.997, 0.073, 0.019)
            f.box("Steel", 0, -0.102, side * 0.154 + k * 3.118, 8.003, 0.014, 0.046)
        for i in range(28):
            f.box("Alloy", (i - 13.5) * 8 / 28, -0.097, 3.118 * k, 0.032, 0.031, 0.331)
        for j in range(4):
            f.round(
                "Cable" if j != 1 else "BeamPaint",
                0,
                -0.058,
                k * 3.118 + (j - 1.5) * 0.056,
                0.022,
                8.003,
                X,
                n=31,
            )
        for i in range(6):
            x = (i - 2.5) * 1.335
            f.box("Joint", x, -0.017, k * 3.116, 0.041, 0.354, 0.413)
            f.box("Angle", x, -0.134, k * 3.116, 0.064, 0.022, 0.411)
            f.box("Steel", x, 0.173, 1.314 * k, 0.028, 0.044, 0.399)
            f.box("Steel", x, 0.056, 1.491 * k, 0.025, 0.281, 0.02)
            f.box("Steel", x, 0.011, 1.101 * k, 0.028, 0.168, 0.038)
            f.box("Joint", x, 0.369, 4.794 * k, 0.164, 0.061, 0.183)
        for offset in (-0.129, 0.129):
            f.round("Gutter", 0, 0.234, k * 4.279 + offset, 0.034, 8.003, X, n=36)
        f.box("BeamEdge", 0, 0.24, 4.292 * k, 7.991, 0.226, 0.018)
    f.box("Gutter", 0, 0.32, 0, 7.991, 0.184, 0.496)
    f.box("DarkGrout", 0, 0.23, 0, 7.998, 0.063, 0.387)
    for i in range(8):
        f.box(
            "Flashing",
            i - 3.5,
            0.179,
            0,
            0.968,
            0.044,
            0.404,
            tint=0.927 + 0.061 * cos(i * 3.11),
        )
        f.box("Satin", i - 3.987, 0.167, 0, 0.034, 0.038, 0.461)
    for k in [-1, 1]:
        f.box("BeamPaint", 0, 0.221, k * 0.239, 8.002, 0.226, 0.081)
        f.box("BeamEdge", 0, 0.124, k * 0.238, 7.994, 0.027, 0.079)
    f.round("PipeSkin", 0, -0.097, -0.666, 0.039, 8.004, X, n=44)
    f.round("PipeSkin", 0, -0.067, -0.782, 0.024, 8.004, X, n=38)
    for i in range(4):
        f.round("Joint", 2 * i - 3, -0.097, -0.666, 0.044, 0.034, X, n=48)
        f.box("Satin", 2 * i - 3, 0.0, -0.669, 0.029, 0.139, 0.02)


def pier():
    m.part = "ColumnPier"
    f = Front()
    f.box("Pillar", 0, 1.966, 0, 0.209, 3.907, 0.209, 0.0046)
    f.box("BaseIron", 0, 0.039, 0, 0.227, 0.031, 0.224)
    f.box("ColumnBase", 0, 0.348, 0, 0.214, 0.673, 0.213, 0.0049)
    f.box("PodStone", 0, 0.014, 0, 0.379, 0.026, 0.414, 0.004)
    for k in (-1, 1):
        f.box("Pillar", k * 0.093, 2.213, 0, 0.012, 3.038, 0.216)
        f.box("Alloy", 0, 0.679, k * 0.106, 0.211, 0.012, 0.008)
        for j in [-1, 1]:
            f.round("Steel", k * 0.143, 0.028, j * 0.118, 0.018, 0.019, n=34)
        for sign in (-1, 1):
            g = f.local(0, 0, 0, yaw=(sign + 1) * pi / 4 + k * pi / 2)
            for h in (2.463, 2.632):
                g.box("SignalRed", 0, h, 0.103, 0.21, 0.158, 0.013)
                for x in (-0.071, 0.024):
                    g.local(x, h, 0.111, roll=-0.503).box(
                        "Ivory", 0, 0, 0, 0.036, 0.172, 0.005
                    )
        for i in (0.94, 2.71):
            f.box("Alloy", 0, i, k * 0.11, 0.225, 0.023, 0.013)
            bolt(f, 0, i, k * 0.12)
    f.box("BaseIron", 0, 3.679, 0, 0.236, 0.051, 0.244)
    for side in (-1, 1):
        f.box("BeamPaint", side * 0.116, 3.709, 0, 0.023, 0.301, 0.232)
        for i in (0.07, -0.07):
            bolt(f, side * 0.13, 3.673, i, X)
    m.part = "DownPipe"
    f.round("PipeSkin", 0, 1.806, 0, 0.072, 3.531, n=93)
    f.round("ColumnBase", 0, 0.358, 0, 0.074, 0.686, n=93)
    f.round("Oxide", 0, 0.068, 0, 0.082, 0.107, n=93)
    for h in (0.144, 1.401, 2.884, 3.092):
        f.round("StrapMetal", 0, h, 0, 0.081, 0.036, n=92)
        f.box("Satin", -0.091, h, 0.006, 0.074, 0.038, 0.064)
        f.round("BoltIron", -0.082, h, 0.039, 0.008, 0.016, Z, n=32)
    elbow(
        "PipeSkin",
        [[0, 3.452, 0], [0, 3.787, 0], [0, 3.787, 0.415]],
        X,
        0.173,
        0.072,
        94,
    )
    f.round("PipeSkin", 0, 3.787, 0.352, 0.084, 0.057, Z, n=82)
    f.mark(
        "NoSmoke",
        0,
        1.196,
        0.073,
        0.094,
        0.184,
        bend=lambda x, _: np.sqrt(0.073**2 - ((x - 0.5) * 0.094) ** 2) - 0.073,
    )
    m.part = "RoutePlate"
    plate(f, "Coal", 0, 1.572, 0, 0.261, 1.438, 0.049, 0.013, 0.0037)
    f.sign("Chuo", 0, 1.572, 0.026, 0.228, 1.382, "Stanchion", 0.016, 0.009, True)
    m.part = "StationPlate"
    f.box("Ivory", 0, 1.531, 0, 0.246, 1.432, 0.017)
    f.mark("Mitaka", 0, 1.531, 0.012, 0.232, 1.413)
    f.box("NameFilm", 0, 1.531, 0.018, 0.247, 1.437, 0.008)
    for k in (-1, 1):
        f.box("ClearRoom", k * 0.121, 1.531, 0.023, 0.012, 1.441, 0.011)
        for h in (1.002, 1.528, 2.186):
            f.box("Satin", k * 0.123, h, 0.022, 0.016, 0.061, 0.015)
            f.round("Steel", k * 0.124, h, 0.031, 0.005, 0.004, Z, n=26)
    m.part = "Alarm"
    f.box("BaseIron", 0, 1.912, 0, 0.179, 0.289, 0.089)
    plate(f, "Alert", 0, 1.931, 0.061, 0.183, 0.297, 0.131, 0.023, 0.004)
    f.round("AlarmRing", 0, 1.957, 0.131, 0.063, 0.028, Z, n=58)
    f.round("SignalRed", 0, 1.957, 0.154, 0.046, 0.031, Z, n=56)
    f.round("Ivory", 0, 1.957, 0.168, 0.032, 0.007, Z, n=44)
    f.mark("CallUnit", 0, 1.826, 0.129, 0.134, 0.054)
    f.tube("PipeSkin", (0, 2.093, -0.004), (0, 3.669, -0.004), 0.014, 32)
    f.sign("HelpPoint", 0, 2.386, 0.034, 0.188, 0.461, "FrameWhite", 0.071, 0.013)
    m.part = "PowerBox"
    f.box("Ivory", 0, 0.566, 0, 0.425, 1.101, 0.221)
    f.box("Joint", 0, 0.566, 0.119, 0.397, 1.047, 0.028)
    f.box("BeamPaint", 0, 0.566, 0.137, 0.391, 1.03, 0.013)
    f.box("Satin", 0.114, 0.589, 0.159, 0.037, 0.126, 0.043)
    for offset in (-0.256, 0.319):
        for j in range(6):
            f.box("Angle", 0, 0.561 + offset + j * 0.014, 0.146, 0.224, 0.007, 0.011)
    for k in (-1, 1):
        f.round("Cable", k * 0.086, -0.138, 0, 0.022, 0.292, n=32)
        f.round("Joint", k * 0.086, 0.016, 0.037, 0.036, 0.051, n=38)
    m.part = "PostLight"
    g = f.local(0, 0, -0.016, tilt=-0.109)
    g.box("Ivory", 0, 0, 0, 0.362, 0.251, 0.172, 0.0043)
    g.box("Coal", 0, 0, 0.089, 0.334, 0.222, 0.031)
    g.box("AlarmPanel", 0, 0, 0.113, 0.308, 0.201, 0.024)
    g.box("SunVisor", 0, 0.116, 0.112, 0.367, 0.016, 0.151)
    for j in range(-9, 10):
        g.box("Cable", 0, 0.0097 * j, 0.127, 0.301, 0.0038, 0.005)
    f.box("BeamPaint", 0, 0.16, 0, 0.086, 0.173, 0.09)


def pier_at(x, z, island, side):
    m.part = "Pipework"
    f = Front(x, 0, z)
    f.place("ColumnPier", 0, 0, 0)
    if x % 16 == 0 or x == -120:
        direction = side
        f.place("DownPipe", direction * 0.192, 0, 0, yaw=0 if direction > 0 else pi)
        reach = side * 2.22
        path = [
            f(direction * 0.192, 3.81, 0),
            f(direction * 0.192, 3.81, -reach),
            f(direction * 0.192, 4.17, -reach),
        ]
        elbow("PipeSkin", path, X, 0.123, 0.042, 48)
        f.round("Joint", direction * 0.192, 4.054, -reach, 0.057, 0.069, n=49)
    for k in (-1, 1):
        g = f.local(0, 0, k * 0.133, yaw=0 if k > 0 else pi)
        if (x == -80 and side < 0) or (x == -56 and side > 0) or x == -104:
            g.place("RoutePlate", 0, 0, 0)
        elif x in (-64, -88, -112):
            g.place("StationPlate", 0, 0, 0)
    if x in [-48, -56, -88, -112, -120]:
        for k in (-1, 1):
            f.place("Alarm", k * 0.154, 0, 0, yaw=k * pi / 2)
    if x in [-80, -96, -120]:
        f.place("PostLight", 0, 2.822, side * 0.362, yaw=pi / 2)
        f.box("Alloy", 0, 3.096, 0.219 * side, 0.047, 0.058, 0.533)
        f.tube("Cable", (0, 2.94, side * 0.411), (0, 3.713, side * 0.411), 0.018, 32)
        if side < 0:
            f.place("PowerBox", 0.325, 2.403, 0.008, yaw=side * pi / 2)
            f.place("PowerBox", 0.85, 2.841, 0.024, yaw=pi, scale=(0.793, 0.635, 1))
            for q in (0.39, 0.632, 0.742, 0.884):
                elbow(
                    "Cable",
                    [f(q, 3.051, -0.073), f(q, 3.529, -0.073), f(0.034, 3.529, -0.073)],
                    Z,
                    0.072,
                    0.013,
                    26,
                )
            f.place("PostLight", -0.471, 2.427, -0.152, yaw=-pi / 2)
            f.box("Satin", -0.234, 2.657, -0.163, 0.504, 0.039, 0.076)
    if x in (-48, -96) and side > 0:
        k = f.local(0.195, 2.657, 0.18, yaw=pi / 2, roll=pi / 4)
        k.box("Stanchion", 0, 0, 0, 0.409, 0.409, 0.039)
        k.box("Alert", 0, 0, 0.026, 0.391, 0.391, 0.029)
        k.local(0, 0, 0.044, roll=-pi / 4).round(
            "Ink", 0, 0.044, 0, 0.084, 0.008, Z, n=71
        )
        k.local(0, 0, 0.049, roll=-pi / 4).round(
            "Alert", 0, 0.044, 0, 0.052, 0.007, Z, n=62
        )
        k.local(0, 0, 0.06, roll=-pi / 4).box("Coal", 0, -0.079, 0, 0.027, 0.127, 0.012)
        k.local(0, 0, 0.06, roll=-pi / 4).box("Coal", 0, -0.134, 0, 0.141, 0.023, 0.011)
    if x == -80 and side < 0:
        f.box("PipeSkin", 0, 1.092, -0.118, 0.207, 0.327, 0.024)
        f.tube("Cable", (0.086, 1.071, -0.151), (0.086, 3.521, -0.153), 0.019, 42)


def pillar():
    m.part = "RoundPier"
    f = Front()
    f.round("Pillar", 0, 1.921, 0, 0.227, 3.842, n=135)
    f.round("Plaster", 0, 0.943, 0, 0.229, 0.117, n=136)
    f.round("ColumnBase", 0, 0.465, 0, 0.232, 0.91, n=138)
    f.box("PodStone", 0, 0.014, 0, 0.694, 0.027, 0.676, 0.0043)
    f.round("Alloy", 0, 0.052, 0, 0.24, 0.023, n=114)
    f.box("Satin", 0.186, 0.039, -0.168, 0.061, 0.069, 0.109)
    f.box("Alert", 0.216, 0.019, -0.173, 0.126, 0.03, 0.032)
    for i in (-1, 1):
        for j in (-1, 1):
            bolt(f, i * 0.298, 0.031, j * 0.28, Y)
    for h in (0.907, 1.212, 1.667, 1.763, 2.052, 2.462):
        f.round("StrapMetal", 0, h, 0, 0.231, 0.016, n=127)
    for i in (-1, 1):
        f.round("SignalRed", 0, 2.254 + i * 0.155, 0, 0.229, 0.071, n=128)
        face = f.local(0, 0, 0, yaw=i * pi / 2)
        face.mark(
            "Halt",
            0,
            2.253,
            0.233,
            0.237,
            0.229,
            bend=lambda x, _: np.sqrt(0.232**2 - ((x - 0.5) * 0.237) ** 2) - 0.232,
        )
        face.box("Brush", -0.151, 1.642, 0.196, 0.162, 0.616, 0.141)
        face.box("Satin", -0.148, 1.653, 0.264, 0.132, 0.538, 0.031)
        face.mark("NoSmoke", -0.153, 1.937, 0.287, 0.124, 0.212)
    for a in range(20):
        g = f.local(0, 0, 0, yaw=a * pi / 10)
        for h in (2.093, 2.409):
            g.local(0, h, 0.231, roll=-0.547).box("Ivory", 0, 0, 0, 0.031, 0.082, 0.007)
    f.box("Ivory", 0.233, 0.241, 0.088, 0.006, 0.281, 0.047)
    f.box("Ivory", 0.237, 0.341, 0.079, 0.005, 0.041, 0.094)
    f.round("StrapMetal", 0, 3.729, 0, 0.245, 0.081, n=119)
    f.box("BeamPaint", 0, 3.856, 0, 0.572, 0.129, 0.468)


def build():
    bracket()
    crossbar()
    roofing()
    pier()
    pillar()
    for island in (-19, 0):
        f = Front(0, 0, island)
        f.place("RoundPier", -40, 0, 0)
        m.part = "ColumnNotices"
        for k in (-1, 1):
            f.place("Alarm", -40, 0, k * 0.276, yaw=0 if k > 0 else pi)
            sign = Front(-39.874, 0, island + 0.359 * k, X)
            sign.sign("HelpPoint", 0, 2.122, 0.058, 0.161, 0.374, "Ivory", 0.044, 0.008)
            sign.box("Steel", 0, 1.935, 0.027, 0.024, 0.531, 0.032)
        for x in range(-40, -121, -8):
            f.place("Canopy", x, 3.794, 0)
            for u in (-2.076, 0, 2.076, 3.982):
                f.place("Crossbar", x + u, 3.776, 0)
            for k in (-1, 1):
                z = island + 2.22 * k
                f.place("Bridle", x, 3.669, k * 2.22)
                if x < -40:
                    pier_at(x, z, island, k)
                if x % 16 == 0:
                    f.place("Speaker", x, 3.46, k * 3.12, yaw=pi / 2)
        for side in (-1, 1):
            for i in range(10, 34):
                x = -0.657 - 3.69 * i
                f.place("LampTube", x, 3.521, side * 3.521)
                for k in (-1, 1):
                    f.place("LightBridle", x + 0.857 * k, 3.724, side * 3.521)
            for x in (-48.859, -76.42, -110.74) if side > 0 else (-49.104, -90, -120):
                number = (5 if island < 0 else 3) + int(side < 0)
                board(f.local(x, 0, side * 1.618, yaw=pi / 2), number)


def board(f, n):
    m.part = "Route"
    f.box("Coal", 0, 3.033, 0, 1.542, 0.706, 0.124, 0.0046)
    for k in (-1, 1):
        g = f.local(0, 3.033, 0, yaw=0 if k > 0 else pi)
        g.mark(f"Track{n}" if k > 0 else f"Return{n}", 0, 0, 0.063, 1.47, 0.642)
        g.box("NameFilm", 0, 0, 0.073, 1.482, 0.646, 0.008)
        for a in (-1, 1):
            g.box("Stanchion", 0.745 * a, 0, 0.064, 0.022, 0.717, 0.036)
            for b in (-1, 1):
                g.screw(0.746 * a, b * 0.292, 0.079)
        g.box("Steel", 0.58, 0.614, 0, 0.031, 0.572, 0.042)
        g.box("Brush", 0.58, 0.898, 0, 0.086, 0.038, 0.207)
    f.box("Satin", 0, 2.691, 0, 1.5, 0.02, 0.137)
    f.box("BeamPaint", 0, 3.982, 0, 1.516, 0.062, 1.476)
