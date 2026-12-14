"""設定画から起こした顔の3方向を、共通の眼球に合わせて頭部へ投影する。"""

import numpy as np
from mathutils.bvhtree import BVHTree

from complexion import face_material, project_uv
from hero.fit import solve
from hero.hair import grow, outline
from portrait import skin
from sheet import crops, sample_views


# 11 の頭部・UV・髪の形は保ち、設定画の笑顔の目印を無表情の口元へ戻す。
def sample_sheet(path):
    return sample_views(
        crops(path, (542, 2114, 3410), 482),
        {
            "forehead": (348, 275),
            "temple_r": (180, 348),
            "temple_l": (519, 350),
            "brow_inner_r": (310, 405),
            "brow_inner_l": (394, 403),
            "brow_arch_r": (242, 394),
            "brow_arch_l": (455, 387),
            "brow_outer_r": (180, 417),
            "brow_outer_l": (516, 405),
            "canthus_outer_r": (208, 460),
            "canthus_inner_r": (304, 462),
            "canthus_inner_l": (395, 454),
            "canthus_outer_l": (488, 449),
            "iris_r": (259, 451),
            "iris_l": (439, 443),
            "cheek_r": (202, 536),
            "cheek_l": (499, 526),
            "nose": (347, 554),
            "ala_r": (292, 568),
            "ala_l": (408, 566),
            "septum": (345, 585),
            "cupid_r": (339, 627),
            "cupid_l": (375, 624),
            "lip_center": (354, 644),
            "corner_r": (271, 643),
            "corner_l": (442, 632),
            "lower_lip": (352, 665),
            "jaw_r": (225, 725),
            "jaw_l": (480, 720),
            "chin": (350, 779),
        },
        [
            (247, 399, 82, 25),
            (452, 391, 77, 30),
            (257, 452, 61, 22),
            (443, 447, 62, 22),
        ],
        (297, 449),
        (599, 470),
    )


def reproject(mesh):
    # 共通の肌の毛穴・唇・目の周囲のマスクは元の UV 上にある。
    # フィット後の顔を同じ目印に戻し、写真と法線の位置をそろえる。
    xyz = np.array([v.co[:] for v in mesh.vertices])
    x, z, y = xyz.T
    mouth = np.exp(-((x / 0.037) ** 2 + ((y - 1.516) / 0.024) ** 2))
    height = np.interp(
        y,
        [0, 1.405, 1.468, 1.5165, 1.537, 1.547, 1.585, 1.602, 1.64, 1.72],
        [0, 1.405, 1.457, 1.51, 1.534, 1.546, 1.584, 1.598, 1.637, 1.72],
    )
    height -= 0.0054 * mouth * np.minimum((x / 0.025) ** 2, 1)
    coords = [project_uv(u, h, -v) for u, h, v in zip(x * (1 - 0.1 * mouth), height, z)]
    uv = mesh.uv_layers.active.data
    for loop in mesh.loops:
        u, v = coords[loop.vertex_index]
        uv[loop.index].uv = (u + 1 if u < 0.5 and uv[loop.index].uv.x > 0.95 else u, v)


def profile(arm, fit):
    hull = None
    # 目、角膜、眉も肌と同じ変位を使う。目の高さを基準に、顎と頬の硬い稜線を丸める。
    for obj in arm.children:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        xyz = np.empty((len(mesh.vertices), 3), dtype=np.float32)
        mesh.vertices.foreach_get("co", xyz.ravel())
        x, y, z = xyz[:, 0] * 1000, xyz[:, 2] * 1000, -xyz[:, 1] * 1000
        a = abs(x)

        def fade(t):
            t = t.clip(0, 1)
            return t * t * (3 - 2 * t)

        def patch(h, v, w, t, a=a, y=y):
            return np.exp(-(((a - h) / w) ** 2) - ((y - v) / t) ** 2)

        front = fade((z - 49) / 53)
        head = fade((y - 1480) / 45)
        neck = fade((1509 - y) / 31) * fade((y - 1416) / 46) * (1 - front)
        sign = np.tanh(x / 16)
        dx = sign * (
            head * (3.6 * patch(66, 1635, 26, 50) - 3.4 * patch(69, 1559, 22, 20))
            - neck * 5
        )
        dx += (
            front
            * sign
            * (
                1.9 * patch(43, 1585, 14, 10)
                - 1.7 * patch(19, 1584, 9, 7)
                + 2 * patch(19, 1510, 19, 15)
            )
        )
        dx += 0.065 * x * fade((y - 1555) / 68) * fade((a - 34) / 34)
        dy = front * (8.3 * fade((1580 - y) / 122) + 1.8 * patch(23, 1509, 13, 11))
        dy += front * (3.8 * patch(32, 1600, 34, 12) + 1.6 * patch(40, 1599, 18, 14))
        dy += head * fade((y - 1610) / 90) * 3
        dz = front * (
            -5.6 * patch(44, 1560, 25, 17)
            + 4.8 * patch(48, 1532, 22, 20)
            - 4.1 * patch(0, 1565, 11, 24)
            + 1.7 * patch(12, 1542, 7, 7)
            - 0.9 * patch(34, 1599, 26, 8)
        )
        # 丸首からのぞく喉を伸ばす。元の首の下端はシャツの台襟の高さ。
        base = fade((1465 - y) / 57) * fade((y - 1320) / 60)
        dy -= base * 40
        dz += neck * (-3) + base * 3 * fade((z - 26) / 48)
        # 袖のゆとりに合わせ、手を太もものポケットの外側に下ろす。
        dx += (
            sign
            * (17 + np.where(x > 0, 21, 11) * fade((848 - y) / 91))
            * fade((895 - y) / 56)
        )
        xyz += np.column_stack((dx, -dz, dy)) * 0.001
        head = xyz[:, 2] > 1.40
        p = xyz[head][:, [0, 2, 1]] * [1000, 1000, -1000]
        xyz[head] = fit(p)[:, [0, 2, 1]] * [0.001, -0.001, 0.001]
        mesh.vertices.foreach_set("co", xyz.ravel())
        if obj.name in ("Skin", "Lid"):
            reproject(mesh)
        if obj.name == "Skin":
            hull = BVHTree.FromPolygons(
                [(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices],
                [tuple(f.vertices) for f in mesh.polygons],
            )
        mesh.update()
    return hull


def build(
    points,
    faces,
    weights,
    arm,
    *,
    sample,
    fit=None,
    edge=outline,
    hair=grow,
    eyes=None,
    photo_relief=0.00019,
):
    # 頬と下顎の丸みを足す。目の周りと関節位置は動かさない。
    x, y, z = points.T

    def spot(h, v, w, t):
        return np.exp(-(((abs(x) - h) / w) ** 2 + ((y - v) / t) ** 2)) * np.clip(
            (z - 0.044) / 0.05, 0, 1
        )

    x += np.sign(x) * (
        0.0032 * spot(0.052, 1.541, 0.028, 0.032)
        + 0.0023 * spot(0.047, 1.492, 0.021, 0.022)
    )
    z += 0.0029 * spot(0.042, 1.543, 0.023, 0.03) + 0.0024 * spot(
        0.002, 1.55, 0.011, 0.012
    )
    z -= 0.0025 * spot(0.018, 1.478, 0.03, 0.018)
    skin(
        points,
        faces,
        weights,
        arm,
        complexion=lambda: face_material(
            sample, photo_relief=photo_relief, measured_brows=eyes is not None
        ),
        eyes=eyes,
        hair_edge=edge,
    )
    hull = profile(arm, fit or solve())
    hair(hull, arm)
