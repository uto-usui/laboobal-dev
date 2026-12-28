"""格子の無効な点を補い、GPU に並べる順で間接光と照明を書き出す。"""

import json
import sys
from pathlib import Path

import numpy as np
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from layout import floor_y, grid, height, origins, root, size, spacing, step, width

output = Path("src/demos/mitaka-station/next/light")
output.mkdir(parents=True, exist_ok=True)


def above_roof(scene):
    # 折れ屋根の下面までの高さを、GLB の屋根の断面から求める。
    roof = next(obj for obj in scene["objects"] if obj["name"] == "Canopy-Corrugated")
    i = roof["mesh"]
    xyz = np.fromfile(root / f"{i}.xyz", "f").reshape(-1, 3)
    faces = np.fromfile(root / f"{i}.tri", "i").reshape(-1, 3)
    tree = BVHTree.FromPolygons(xyz.tolist(), faces.tolist(), all_triangles=True)
    above = np.zeros(len(grid), bool)
    for x, y, z in np.reshape(roof["translation"], (-1, 3)):
        inside = np.abs(grid[:, 0] - x) < xyz[:, 0].max()
        for offset in (np.arange(size[2]) + .5 - size[2] / 2) * spacing[2]:
            hit, _, _, _ = tree.ray_cast((.17, 0, offset), (0, 1, 0))
            if hit is not None:
                above |= inside & (grid[:, 2] == z + offset) & (grid[:, 1] >= y + hit.y)
    return above


def blocked(scene):
    invalid = np.zeros(len(grid), bool)
    # 閉じた部材の内側からは最初に面の裏に当たる。辺と平行にならない向きに調べる。
    ray = Vector((.329, .491, .806)).normalized()
    for obj in scene["objects"]:
        i = obj["mesh"]
        xyz = np.fromfile(root / f"{i}.xyz", "f").reshape(-1, 3)
        lo, hi = xyz.min(0), xyz.max(0)
        center, radius = (hi + lo) / 2, (hi - lo) / 2
        tree = None
        for pos, rot, scale in zip(
            np.reshape(obj.get("translation", [0, 0, 0]), (-1, 3)),
            np.reshape(obj.get("rotation", [0, 0, 0, 1]), (-1, 4)),
            np.reshape(obj.get("scale", [1, 1, 1]), (-1, 3)), strict=True,
        ):
            rotation = np.array(Quaternion((rot[3], *rot[:3])).normalized().to_matrix())
            basis = rotation * scale
            mid = pos + basis @ center
            extent = np.abs(basis) @ radius
            for island, origin in enumerate(origins):
                first = np.maximum(0, np.ceil((mid - extent - origin) / spacing - .5).astype(int))
                last = np.minimum(size, np.floor((mid + extent - origin) / spacing - .5).astype(int) + 1)
                if np.any(first >= last):
                    continue
                if tree is None:
                    faces = np.fromfile(root / f"{i}.tri", "i").reshape(-1, 3)
                    tree = BVHTree.FromPolygons(xyz.tolist(), faces.tolist(), all_triangles=True)
                x, y, z = np.indices(last - first).reshape(3, -1) + first[:, None]
                indices = (z * size[1] + y) * size[0] + x + island * size.prod()
                for idx, point in zip(indices, (grid[indices] - pos) @ rotation / scale):
                    if invalid[idx]:
                        continue
                    _, normal, _, distance = tree.ray_cast(point, ray)
                    if normal is not None and (normal.dot(ray) > 0 or distance < .0001):
                        invalid[idx] = True
    return invalid


def repair(values, invalid, above):
    valid = np.flatnonzero(~(invalid | above))
    nearest = KDTree(len(valid))
    for index in valid:
        nearest.insert(grid[index], int(index))
    nearest.balance()
    for index in np.flatnonzero(invalid & ~above):
        _, source, _ = nearest.find(grid[index])
        assert not invalid[source] and not above[source]
        values[index] = values[source]
    # y の小さい順に埋めると、屋根の上に 2 点あっても下面の値を引き継げる。
    for index in np.flatnonzero(above):
        assert grid[index, 1] > spacing[1]
        values[index] = values[index - size[0]]


def smooth(floor):
    # 10 cm の格子に残るサンプルのばらつきを抑え、柱の根元の暗さは残す。
    padded = np.pad(floor, ((2, 2), (2, 2), (0, 0)), mode="edge")
    lit = padded.max(2) > .001
    total = np.zeros_like(floor)
    weights = np.zeros_like(floor[:, :, :1])
    for y, x in np.ndindex(5, 5):
        neighbor = padded[y:y+height, x:x+width]
        distance = (x - 2) ** 2 + (y - 2) ** 2
        weight = np.exp(-.5 * distance) * (lit[y:y+height, x:x+width] == lit[2:-2, 2:-2])
        total += neighbor * weight[:, :, None]
        weights += weight[:, :, None]
    light = total / weights
    # 橋の下の暗い部分には、10 cm ごとのサンプル差が雲のように残る。
    # 境目では西側の床に連続するよう、東へ 2 m かけて平均する範囲を広げる。
    x = origins[0, 0] + (np.arange(width) + .5) * step
    blend = np.clip((x + 36) / 2, 0, 1)
    filtered = light
    for axis in (0, 1):
        total = np.zeros_like(light)
        weights = np.zeros_like(light[:, :, :1])
        indices = np.arange(light.shape[axis])
        mask = lit[2:-2, 2:-2]
        for offset in range(-7, 8):
            at = np.clip(indices + offset, 0, len(indices) - 1)
            same = mask.take(at, axis=axis) == mask
            weight = np.exp(-.5 * (offset / 2.8) ** 2) * same[:, :, None]
            total += filtered.take(at, axis=axis) * weight
            weights += weight
        filtered = total / weights
    return light + blend[None, :, None] * (filtered - light)


strengths = {"bounce": 1., "lamps": 1., "sky": 1.}
light = sum(gain * np.load(root / f"{source}.npy") for source, gain in strengths.items())
scene = json.loads((root / "scene.json").read_text())
above = above_roof(scene)
np.save(root / "above.npy", above)
split = len(grid) * 6
probes = light[:split].reshape(-1, 6, 3)
# 自販機など、複数の板で囲まれた空洞にはどの向きからも光が届かない。
invalid = blocked(scene) | (probes.max(axis=(1, 2)) == 0)
np.save(root / "invalid.npy", invalid)
print("blocked", invalid.sum(), "of", len(grid), flush=True)
repair(probes, invalid, above)
# 奥行き方向に積むと 288 層になり、上限が 256 の GPU に収まらない。
volumes = probes.reshape(len(origins), *size[::-1], 6, 3)
packed = volumes.transpose(1, 4, 0, 2, 3, 5).reshape(-1, 3)
floor = np.vstack([smooth(f) for f in light[split:].reshape(len(origins), height, width, 3)])
data = np.vstack((packed, floor.reshape(-1, 3))).astype("<f2")
assert np.isfinite(data).all() and data.min() >= 0
data.tofile(output / "light.bin")
metadata = {
    "strengths": strengths,
    "encoding": "RGB16F-LE",
    "units": "m, linear RGB radiance from a white Lambertian surface",
    "origins": origins.tolist(),
    "extent": (spacing * size).tolist(),
    "grid": {
        "size": size.tolist(), "spacing": spacing.tolist(),
        "directions": ["+x", "-x", "+y", "-y", "+z", "-z"],
        "order": "z, direction, island, y, x, rgb",
        "invalid": "inside a solid or unlit on all sides, nearest valid center by metric distance",
        "replaced": int((invalid & ~above).sum()),
        "aboveRoof": "copy the cell directly below",
        "lowered": int(above.sum()),
    },
    "floor": {
        "size": [width, height], "spacing": step, "y": floor_y,
        "offsetBytes": split * 6, "order": "island, z, x, rgb",
    },
    "samples": "cell centers",
}
(output / "light.json").write_text(json.dumps(metadata, indent=2) + "\n")
