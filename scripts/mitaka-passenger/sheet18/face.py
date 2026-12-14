"""設定画18の画素から、正面の色と左右の頬の質感を拾う。"""

from hero.fit import POINTS, solve
from hero.head import build
from sheet import crops, sample_views
from sheet18.hair import grow, outline

# 正面の切り出し（左上を原点）。瞳間 190 px を 62 mm として扱う。
FRONT = {
    "forehead": (358, 278),
    "temple_r": (185, 362),
    "temple_l": (534, 361),
    "brow_inner_r": (316, 391),
    "brow_inner_l": (401, 387),
    "brow_arch_r": (249, 379),
    "brow_arch_l": (464, 378),
    "brow_outer_r": (189, 393),
    "brow_outer_l": (529, 395),
    "canthus_outer_r": (213, 448),
    "canthus_inner_r": (309, 453),
    "canthus_inner_l": (413, 451),
    "canthus_outer_l": (504, 447),
    "iris_r": (265, 440),
    "iris_l": (455, 440),
    "cheek_r": (205, 530),
    "cheek_l": (511, 532),
    "nose": (360, 551),
    "ala_r": (306, 569),
    "ala_l": (411, 569),
    "septum": (359, 584),
    "cupid_r": (343, 625),
    "cupid_l": (381, 624),
    "lip_center": (362, 653),
    "corner_r": (292, 660),
    "corner_l": (434, 658),
    "lower_lip": (361, 681),
    "jaw_r": (235, 733),
    "jaw_l": (486, 732),
    "chin": (362, 789),
}


def controls():
    # 真横の瞳の X は 608。まぶたより内側の点や口角は輪郭の厚みを引く。
    for key, feature, depth in [
        ("iris", "iris_l", 608),
        ("brow", "brow_arch_l", 634),
        ("nose", "nose", 704),
        ("ala", "ala_l", 646),
        ("lip", "lip_center", 677),
        ("corner", "corner_l", 615),
        ("chin", "chin", 658),
        ("ear", None, 316),
    ]:
        x, y = FRONT[feature] if feature else (626, 531)
        if key == "chin":
            y = 750
        if key in ("lip", "chin", "nose"):
            x = 360
        yield (
            POINTS[key][0],
            ((x - 360) / 3.065, 1585 - (y - 440) / 3.065, 136 + (depth - 608) / 3.065),
        )

    # 斜めの両瞳の中点から頬の張りを読む。画像間の顎の傾きは平均する。
    for source, width, u in [
        ((50, 1560, 136), 47, 630),
        ((50, 1544, 136), 46, 626),
        ((50, 1524, 129), 44, 617),
        ((40, 1495, 128), 33, 603),
    ]:
        depth = 136 + ((u - 541) / 3.065 - width * 0.70) / 0.714
        yield source, (width, source[1], depth)
    for x, y, z, radius in [
        (80, 1628, 57, 75),
        (79, 1603, 65, 73),
        (73, 1585, 82, 70),
        (70, 1560, 88, 68),
        (68, 1540, 90, 66),
        (65, 1520, 92, 58),
        (57, 1495, 90, 50),
        (44, 1485, 114, 35),
    ]:
        yield (x, y, z), (radius, y, z)
    yield (17, 1583, 136), (17, 1582, 136)
    yield (47, 1585, 131), (47, 1584, 131)
    yield (0, 1537, 148), (0, 1537, 151)
    yield (0, 1463, 112), (0, 1468, 117)
    yield (12, 1598, 146), (14, 1598, 143)
    yield (0, 1564, 152), (0, 1564, 149)
    yield (0, 1522, 150), (0, 1523, 157)
    yield (0, 1509, 149), (0, 1507, 156)
    yield (0, 1480, 78), (0, 1480, 78)
    # 真横で耳から後頭部まで、正面で瞳から頭頂までの距離を合わせる。
    yield (0, 1610, -60), (0, 1610, -48)
    yield (0, 1660, -46), (0, 1652, -35)
    yield (0, 1696, 42), (0, 1689, 42)
    yield (62, 1675, 42), (60, 1669, 42)
    yield (52, 1584, -26), (50, 1584, -18)
    yield (42, 1520, -8), (44, 1520, -1)


def head(points, faces, weights, arm, sheet):
    build(
        points,
        faces,
        weights,
        arm,
        sample=sample_views(
            crops(sheet, (565, 2125, 3490), 531),
            FRONT,
            [
                (255, 382, 81, 27),
                (464, 383, 82, 27),
                (260, 441, 56, 23),
                (459, 441, 56, 23),
            ],
            (471, 447),
            (573, 466),
        ),
        fit=solve(controls, eye_compression=0.138, corner_lift=0.46),
        edge=outline,
        hair=grow,
    )
