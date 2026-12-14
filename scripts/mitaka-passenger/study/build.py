"""11番の比較用のシーンだけを作る。配布モデルには書き出さない。"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from body import fit
from eye_shape import load_eyes
from hero.head import build, sample_sheet
from hero.jacket import dress
from mesh import rig_object

args = sys.argv[sys.argv.index("--") + 1 :]
folder, original, sheet, out = map(Path, args[:4])
out.mkdir(parents=True, exist_ok=True)
relief = "--photo-relief" in args
bpy.ops.wm.read_factory_settings(use_empty=True)
points, faces, weights, rig = fit(folder)
arm = rig_object(rig)
eyes = (
    None
    if "--common-eyes" in args
    else load_eyes(Path(__file__).with_name("eyes11.json"))
)
build(
    points,
    faces,
    weights,
    arm,
    sample=sample_sheet(sheet),
    eyes=eyes,
    photo_relief=0.00019 if relief else 0,
    hair=lambda *_: None,
)
if eyes:
    # 入力曲線の開きではなく、頭の変形を通った後の開口を比較する。
    mesh = bpy.data.objects["Eye"].data
    points = np.array([v.co[:] for v in mesh.vertices]).reshape(2, 87, 27, 3)
    for eye, side in zip(points, (-1, 1), strict=True):
        shape = eyes[side]
        x = np.linspace(shape.upper.x[0], shape.upper.x[-1], 501)
        target = np.max(shape.upper(x) - shape.lower(x))
        measured = 1000 * np.ptp(eye[:, :, 2], axis=1).max()
        print("最大開口 (mm)", side, "設定画", target, "変形後", measured)
        assert abs(measured - target) < 0.2
dress(arm, original)
bpy.ops.wm.save_as_mainfile(
    filepath=str(out / ("relief.blend" if relief else "body.blend"))
)
