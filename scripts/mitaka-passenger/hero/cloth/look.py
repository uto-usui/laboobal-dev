"""計算した布を、体とパンツに着せて描く。Blender の中で動かす。

    blender -b --factory-startup --python look.py -- <出力の画像> <コマの番号,...> <向き,...> <計算の名前>...

計算の名前に :骨 を付けると、同じ動きで骨だけに付けた布を描く。
出力を .mp4 にすると、コマの番号は「始め,終わり」とみなし、計算ごと、向きごとに横へ並べた動画にする。
"""

import math
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
import pose

out, frames, angles, *names = sys.argv[sys.argv.index("--") + 1 :]
frames, angles = [int(f) for f in frames.split(",")], [float(a) for a in angles.split(",")]
movie = out.endswith(".mp4")
if movie:
    frames = list(range(frames[0], frames[1] + 1))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
y2b = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
sc.render.engine = "BLENDER_WORKBENCH"
s = sc.display.shading
s.light, s.color_type, s.show_cavity, s.cavity_type, s.show_shadows = "STUDIO", "OBJECT", True, "BOTH", True
s.shadow_intensity = 0.4
sc.display.light_direction = (-0.35, -0.45, 0.82)
sc.render.resolution_x, sc.render.resolution_y = 560, 640
sc.render.image_settings.file_format = "PNG"
cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.type, cam.data.ortho_scale = "ORTHO", 0.98


def add(name, v, f, color):
    me = bpy.data.meshes.new(name)
    me.from_pydata(y2b(v).tolist(), [], [[i for i in q if i >= 0] for q in f.tolist()])
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    ob = bpy.data.objects.new(name, me)
    ob.color = (*color, 1)
    sc.collection.objects.link(ob)
    return ob


def move(ob, v):
    ob.data.vertices.foreach_set("co", y2b(v).astype(np.float32).ravel())
    ob.data.update()


rows = []
work = Path(out).with_suffix("")
for name in names:
    name, _, mode = name.partition(":")
    S = np.load(pose.WORK / f"sim-{name}.npz")
    M = np.load(pose.WORK / f"{S['mesh']}.npz")
    hand = [i for i, n in enumerate(pose.NAMES) if n.startswith(("lowerarm", "hand"))]
    shown = (M["body_w"][:, hand].sum(1) > 0.5) | ((M["body_v"][:, 1] > 1.36) & (abs(M["body_v"][:, 0]) < 0.12))
    obs = {
        # 配布中のモデルと同じく、上着の下の胴と上腕は描かない
        "body": add("body", M["body_v"], M["body_f"][shown[M["body_f"]].all(1)], (0.75, 0.55, 0.45)),
        "tee": add("tee", M["tee_v"], M["tee_f"], (0.8, 0.8, 0.78)),
        "pants": add("pants", M["pants_v"], M["pants_f"], (0.12, 0.12, 0.13)),
        "cloth": add("cloth", M["v"], M["quads"], (0.42, 0.42, 0.33)),
    }
    for a in angles:
        cells = []
        for f in frames:
            f = min(f, len(S["x"]) - 1)
            RT = S["R"][f : f + 1], S["T"][f : f + 1]
            for k in ("body", "tee", "pants"):
                move(obs[k], pose.skin(M[f"{k}_v"], M[f"{k}_w"], *RT)[0])
            move(obs["cloth"], pose.skin(M["v"], M["w"], *RT)[0] if mode else S["x"][f])
            pel = pose.NAMES.index("spine_02")
            c = (RT[0][0, pel] @ pose.REST[pel]) + RT[1][0, pel]
            fwd = RT[0][0, 0] @ [0, 0, 1]
            r = math.radians(a) + math.atan2(fwd[0], fwd[2])
            d = np.array([math.sin(r), 0, math.cos(r)])
            cam.location = y2b(np.array([c[0], 1.12, c[2]]) + d * 4)
            cam.rotation_euler = (math.pi / 2, 0, r)
            path = f"{work}-{name}{mode}-{int(a)}-{f:04d}.png"
            sc.render.filepath = path
            bpy.ops.render.render(write_still=True)
            cells.append(path)
        if movie:
            rows.append((f"{work}-{name}{mode}-{int(a)}-%04d.png", cells))
            continue
        row = f"{work}-{name}{mode}-{int(a)}.png"
        subprocess.run(["magick", *cells, "+append", row], check=True)
        for p in cells:
            Path(p).unlink()
        rows.append(row)
    for o in obs.values():
        bpy.data.objects.remove(o)
if movie:
    inputs = [v for pattern, _ in rows for v in ("-framerate", "60", "-start_number", str(frames[0]), "-i", pattern)]
    side = ["-filter_complex", f"hstack=inputs={len(rows)}"] if len(rows) > 1 else []
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, *side, "-pix_fmt", "yuv420p", "-crf", "18", out], check=True)
    for _, cells in rows:
        for q in cells:
            Path(q).unlink()
    sys.exit()
subprocess.run(["magick", *rows, "-append", "-quality", "88", out], check=True)
for p in rows:
    Path(p).unlink()
