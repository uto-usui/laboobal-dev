"""共通のバインド姿勢で、肌・衣服・持ち物を同じ座標変換に通す。"""

from typing import NamedTuple

import numpy as np

VARIANTS = {
    "standard": {"slot": "shape", "sex": "m", "age": "adult", "height": 1.70},
    "f-petite": {"slot": "shape", "sex": "f", "age": "adult", "height": 1.51},
    "f-standard": {"slot": "shape", "sex": "f", "age": "adult", "height": 1.60},
    "m-slim": {"slot": "shape", "sex": "m", "age": "adult", "height": 1.75},
    "m-large": {"slot": "shape", "sex": "m", "age": "adult", "height": 1.81},
    # 再生時の局所 X 回転（rad）。背と首を前に倒す分だけ頭を起こし、視線を保つ。
    "f-older": {
        "slot": "shape",
        "sex": "f",
        "age": "older",
        "height": 1.54,
        "posture": {
            "spine_02": 0.060,
            "spine_03": 0.073,
            "neck_01": 0.028,
            "head": -0.161,
        },
    },
    "m-older": {
        "slot": "shape",
        "sex": "m",
        "age": "older",
        "height": 1.64,
        "posture": {
            "spine_02": 0.029,
            "spine_03": 0.043,
            "neck_01": 0.078,
            "head": -0.150,
        },
    },
}


class _Profile(NamedTuple):
    # 基準体の半径に対する増減率（%）。袖と脚はそれぞれの中心軸から測る。
    calf: int
    thigh: int
    hip: int
    waist: int
    rib: int
    shoulder: int
    arm: int
    # 体の前後と肩の傾きは左右幅とは別に決める（mm）。
    seat: int
    belly: int
    bust: int
    bust_y: int
    back: int
    drop: int
    upper_back: int = 0


_PROFILES = {
    "f-petite": _Profile(
        calf=-5, thigh=1, hip=5, waist=-16, rib=-10,
        shoulder=-7, arm=-18, seat=9, belly=-2,
        bust=25, bust_y=1215, back=0, drop=7,
    ),
    "f-standard": _Profile(
        calf=0, thigh=6, hip=8, waist=-12, rib=-7,
        shoulder=-5, arm=-13, seat=14, belly=0,
        bust=32, bust_y=1205, back=0, drop=5,
    ),
    "m-slim": _Profile(
        calf=-12, thigh=-11, hip=-7, waist=-13, rib=-9,
        shoulder=-4, arm=-17, seat=-7, belly=-5,
        bust=0, bust_y=0, back=0, drop=2,
    ),
    "m-large": _Profile(
        calf=5, thigh=7, hip=6, waist=11, rib=5,
        shoulder=1, arm=8, seat=7, belly=25,
        bust=0, bust_y=0, back=3, drop=0,
    ),
    "f-older": _Profile(
        calf=1, thigh=4, hip=8, waist=5, rib=-3,
        shoulder=-4, arm=-4, seat=6, belly=18,
        bust=26, bust_y=1168, back=10, drop=10, upper_back=9,
    ),
    "m-older": _Profile(
        calf=-7, thigh=-5, hip=0, waist=8, rib=0,
        shoulder=-2, arm=-7, seat=-4, belly=31,
        bust=0, bust_y=0, back=12, drop=8, upper_back=12,
    ),
}


def _ramp(value, start, end):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def deform(points, key):
    """駅の座標（m、Y 上、正面 +Z）を受け取り、身長を反映する前の座標を返す。"""
    points = np.asarray(points)
    out = points.astype(np.result_type(points.dtype, np.float32), copy=True)
    if key == "standard":
        return out
    p = _PROFILES[key]
    active = (points[:, 1] > 0.16) & (points[:, 1] < 1.42)
    x, y, z = (out[active] * 1000).T
    r = np.abs(x)

    # 内股の縫い目が開かないよう、左右の脚の中心軸を股の中央で滑らかにつなぐ。
    pelvis = _ramp(y, 690, 835)
    leg = _ramp(y, 160, 315) * (1 - pelvis)
    size = p.calf * (1 - _ramp(y, 335, 555)) + p.thigh * _ramp(y, 430, 690)
    axis = 88 * np.tanh(x / 32)
    dx = leg * size * (x - axis) / 100
    dz = leg * size * (z - 20 * _ramp(y, 310, 490)) / 100

    # 太腿の前に出る親指は、手首よりも体の中心近くまで変形を抑える。
    palm = _ramp(y, 545, 635) * (1 - _ramp(y, 768, 828))
    cuff = _ramp(y, 768, 828) * (1 - _ramp(y, 880, 964))
    hand = palm * _ramp(r, 94, 151) + cuff * _ramp(r, 138, 187)

    waist = _ramp(y, 858, 1020)
    chest = _ramp(y, 1060, 1220)
    shoulder = _ramp(y, 1210, 1340)
    trunk = pelvis * (1 - _ramp(y, 1320, 1420))
    width = p.hip + (p.waist - p.hip) * waist + (p.rib - p.waist) * chest
    front = _ramp(z, 12, 115)
    rear = _ramp(-z, 0, 92)
    depth = (p.waist * waist * (1 - chest) + p.rib * chest) * (z - 16) / 100
    depth -= rear * (p.seat * (1 - waist) + p.back * chest)
    if p.upper_back:
        # 肩甲骨の高さで背中を最も膨らませ、襟と腰に向けて薄くする。
        depth -= rear * p.upper_back * np.exp(-(((y - 1250) / 104) ** 2))
    abdomen = np.exp(-(((y - 1020) / 113) ** 2)) * front
    depth += p.belly * abdomen
    if p.bust:
        # 布は左右の胸の間にも渡る。前立てを深くくぼませない。
        volume = np.exp(-(((x - 68) / 78) ** 2)) + np.exp(-(((x + 68) / 78) ** 2))
        depth += p.bust * volume * front * np.exp(-(((y - p.bust_y) / 82) ** 2))

    # 肘から先の軸は体の前に戻る。腕ぐりでは肩の幅に合わせて身頃と一緒に動かす。
    arm = _ramp(r, 135 - 18 * chest, 201 - 8 * chest) * _ramp(y, 875, 968)
    elbow = _ramp(y, 840, 1077)
    upper = _ramp(y, 1077, 1360)
    arm_x = 211 - 10 * elbow - 32 * upper
    arm_z = 34 - 63 * elbow + 40 * upper
    sleeve = p.arm * (0.9 + 0.1 * upper)
    outer = sleeve * (r - arm_x) + p.shoulder * arm_x * _ramp(y, 925, 1310)
    dx += trunk * ((1 - arm) * x * width + arm * np.sign(x) * outer) / 100
    dz += trunk * ((1 - arm) * depth + arm * sleeve * (z - arm_z) / 100)
    dy = -p.drop * shoulder * _ramp(r, 85, 200) * (1 - _ramp(y, 1380, 1420))
    dy -= max(0, p.belly) * 0.24 * abdomen * trunk

    # 首の断面は保ち、離れた鞄まで袖や脚と同じ比率で伸ばさない。
    neck = _ramp(y, 1310, 1380) * (1 - _ramp(r, 82, 146))
    near = (1 - _ramp(r, 260, 430)) * (1 - _ramp(np.abs(z), 160, 355))
    weight = (1 - neck) * (1 - hand) * near
    out[active] += np.column_stack((dx, dy, dz)) * (weight / 1000)[:, None]
    return out
