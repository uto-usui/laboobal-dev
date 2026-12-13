"""100STYLE の左足着地から次の左足着地までを、歩行と共通の骨格に移す。"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motion import CUTS, Quaternion, rotation, tracks

# 0始まり。左足448、右足474、左足500の順に接地する。
CUTS["FR"] = (448, 500)
folder = Path(sys.argv[sys.argv.index("--") + 1])
target = Path(__file__).resolve().parents[2] / "src/demos/mitaka-station/people/run.json"
frames, _ = tracks(folder, "FR")

# 肩と肘の振幅は収録値をもとにする。速い走りに合わせて前傾と肘の曲げを増やす。
angles = {
    "spine_01": (rotation(x=9), 1),
    "spine_02": (rotation(x=4), 1),
    "spine_03": (rotation(x=3), 1.3),
    "neck_01": (rotation(x=-9), 0.8),
    "head": (rotation(x=-4), 0.7),
}
for side, sign in [("l", 1), ("r", -1)]:
    angles[f"clavicle_{side}"] = (rotation(), 1.3)
    angles[f"upperarm_{side}"] = (rotation(x=7, z=sign * 3), 2.85)
    angles[f"lowerarm_{side}"] = (rotation(x=-85, y=-sign * 9), 1.6)
    angles[f"hand_{side}"] = (rotation(x=5), 0.8)

# 中間フレームは実行時に球面補間する。下半身は既存の歩行と接地処理を共有する。
channels = {}
for name, (bias, gain) in angles.items():
    values = []
    for x, y, z, w in frames[(name, "rotation")][::2]:
        q = Quaternion((w, x, y, z))
        if q.w < 0:
            q.negate()
        pose = Quaternion(q.axis, q.angle * gain) @ bias
        values.extend(round(value * 10000) for value in (pose.x, pose.y, pose.z, pose.w))
    channels[name] = values
# 走るときは開いた指を内側へ軽く曲げておく。
for side, sign in [("l", 1), ("r", -1)]:
    for finger in ("index", "middle", "ring", "pinky"):
        for i, bend in enumerate([28, 41, 27], 1):
            q = rotation(z=-sign * bend)
            channels[f"{finger}_0{i}_{side}"] = [0, 0, round(q.z * 10000), round(q.w * 10000)]
target.write_text(json.dumps(channels, indent=2) + "\n")
