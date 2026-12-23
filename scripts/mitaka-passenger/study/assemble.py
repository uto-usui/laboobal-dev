"""体のシーンに線の髪を追加し、根元とモディファイアによる変位を調べる。"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from study.groom import boundary, grow


def positions(obj):
    bpy.context.view_layer.update()
    data = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p = np.empty((len(data.points), 3), dtype=np.float32)
    data.position_data.foreach_get("vector", p.ravel())
    assert np.all(np.isfinite(p))
    return p.reshape(len(data.curves), -1, 3)


def check(obj, azimuth, border):
    points = positions(obj)
    x, y, z = (points[:, 0] - [0, -0.036, 1.606]).T
    margin = np.arctan2(z, np.hypot(x, y)) - np.interp(
        np.arctan2(x, -y), azimuth, border
    )
    # 角度表の補間と丸めの許容差は頭皮上で約0.1 mm。
    assert margin.min() > -0.001, (obj.name, margin.min())
    print(obj.name, len(points), "curves", float(margin.min()))
    for modifier in reversed(list(obj.modifiers)):
        modifier.show_viewport = False
        plain = positions(obj)
        delta = np.linalg.norm(points - plain, axis=2) * 1000
        assert np.max(delta[:, 0]) < 0.001 and np.mean(delta[:, -1]) > 0.001
        print(modifier.name, "tip displacement (mm)", float(np.mean(delta[:, -1])))
        points = plain
    for modifier in obj.modifiers:
        modifier.show_viewport = True


raised = "--raised" in sys.argv
grow(raised)
a = np.linspace(-np.pi, np.pi, 8193)
b = np.array([boundary(x, raised) for x in a])
for obj in bpy.context.scene.objects:
    if obj.type == "CURVES":
        check(obj, a, b)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[-1]) / "strands.blend"))
