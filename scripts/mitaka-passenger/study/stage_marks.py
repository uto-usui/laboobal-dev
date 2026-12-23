"""表情を移す前後で同じ頂点を追う。画像からの推定点とは別に記録する。"""

import json

import bpy
import numpy as np
from study.transfer import coordinates, ply, read


def eye_points(mesh):
    # features.py の Eye は左右それぞれ目頭から目尻へ87列、下から上へ27点。
    eyes = coordinates(mesh).reshape(2, 87, 27, 3)
    return eyes[:, [0, -1, 41, 41], [0, 0, -1, 0]].reshape(-1, 3)


def matched(points, vertices):
    # GLB は UV の境で頂点が分かれ、添字が並び替わる。座標で一致を調べる。
    result = []
    for point in points:
        dist = np.linalg.norm(vertices - point, axis=1)
        assert dist.min() < 0.00001, "仕上げと配布 GLB の目印が一致しません"
        result.append(vertices[np.argmin(dist)])
    return np.array(result)


def trace(folder, flame, scale, offset, anchors, cameras, glb, eyes):
    pairs = anchors["skin"]
    ids = [3620, 2414, 3702, 2293, 1369, 1085, 3862, 1006, *anchors["flame"]]

    def sample(scene):
        bpy.ops.wm.open_mainfile(filepath=str(scene))
        return np.vstack(
            [
                eye_points(bpy.data.objects["Eye"].data),
                coordinates(bpy.data.objects["Skin"].data)[pairs],
            ]
        )

    transfer = sample(folder / "fit/body.blend")
    finish = sample(folder / "cards.blend")
    delivered = np.vstack([matched(finish[:8], eyes), matched(finish[8:], glb)])
    canonical = ply(flame / "flame_canonical.ply")[0][ids] * scale + offset
    results = {}
    for index, name in read(flame / "views.json").items():
        if name not in cameras:
            continue
        posed = ply(flame / f"posed_{index}.ply")[0][ids] * scale + offset
        lens = cameras[name]
        stages = {
            "posed": posed,
            "neutral": canonical,
            "transfer": transfer,
            "finish": finish,
            "glb": delivered,
        }
        results[name] = {}
        for key, v in stages.items():
            view = (v - lens["position"]) @ np.asarray(lens["rotation"]).T
            uv = view[:, :2] / (-view[:, 2:]) * [1, -1] * lens["focal"] + lens["center"]
            results[name][key] = uv.round(2).tolist()
            print(
                name,
                key,
                "左右眼幅、開口、口幅",
                np.linalg.norm(
                    uv[[0, 4, 2, 6, 8]] - uv[[1, 5, 3, 7, 10]], axis=1
                ).round(1),
            )
    (folder / "stage-marks.json").write_text(json.dumps(results))
