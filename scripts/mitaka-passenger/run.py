"""100STYLE の直進走から骨盤・胴・四肢の1周期を取り出す。"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from motion import CUTS, Quaternion, rotation, tracks

# 前の区間は進路が変わり、始点と終点で骨盤の向きが約34度違う。
# ここはほぼ直進で、左右の足首が最下点に来る数コマ前を着地の起点とする。
CUTS["FR"] = (496, 544)
folder = Path(sys.argv[sys.argv.index("--") + 1])
target = Path(__file__).resolve().parents[2] / "src/demos/mitaka-station/people/run.json"
frames, distance = tracks(folder, "FR")

# tracks は各骨の平均を引いた差分を返す。腕を下ろした基準体に
# ジョギング時の関節の曲げを戻し、速度による補正は再生側で加える。
bias = {
    "spine_01": rotation(x=7),
    "spine_02": rotation(x=4),
    "spine_03": rotation(x=3),
    "neck_01": rotation(x=-7),
    "head": rotation(x=-4),
}
for side, sign in [("l", 1), ("r", -1)]:
    bias[f"upperarm_{side}"] = rotation(x=-2, z=sign * 3)
    bias[f"lowerarm_{side}"] = rotation(x=-73, y=-sign * 9)
    bias[f"hand_{side}"] = rotation(x=5)

channels = {}
for (name, path), track in frames.items():
    if path != "rotation":
        continue
    values = []
    for x, y, z, w in track[::2]:
        q = Quaternion((w, x, y, z))
        if name in bias:
            q @= bias[name]
        values.extend(round(value * 10000) for value in (q.x, q.y, q.z, q.w))
    channels[name] = values

for side, sign in [("l", 1), ("r", -1)]:
    for finger in ("index", "middle", "ring", "pinky"):
        for i, bend in enumerate([28, 41, 27], 1):
            q = rotation(z=-sign * bend)
            channels[f"{finger}_0{i}_{side}"] = [0, 0, round(q.z * 10000), round(q.w * 10000)]

# 腰の前後は移動処理が担当する。着地から沈み込んで空中で上がる実測の波を残す。
heights = [round(y - 0.056, 5) for _, y, _ in frames["pelvis", "translation"][::2]]
clip = {
    "fps": 30,
    "distance": distance[::2].round(6).tolist(),
    "height": heights,
    "rotation": channels,
}
target.write_text(json.dumps(clip, indent=2) + "\n")
