"""GLB をデコードした結果で寸法とテクスチャ密度を検査する。"""

import json
import sys
from collections import defaultdict
from math import cos, radians, sin, tan
from pathlib import Path

import numpy as np

site = sys.argv[1] if len(sys.argv) > 1 else "atrium"
out = Path(".work") / site
info = json.loads((out / "geometry.json").read_text())
doc = info["doc"]
data = (out / "geometry.bin").read_bytes()
standing = np.array(info["standing"])


def read(i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    dtype = {5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}[a["componentType"]]
    count = v["byteLength"] // np.dtype(dtype).itemsize
    values = np.frombuffer(
        data, dtype=dtype, count=count, offset=v["byteOffset"]
    ).reshape(a["count"], -1)
    if a.get("normalized"):
        return values.astype(float) / np.iinfo(dtype).max
    return values.astype(float if dtype == "f4" else int)


def dimensions(texture):
    ref = doc["textures"][texture["index"]]
    src = ref["extensions"]["KHR_texture_basisu"]["source"]
    scale = (
        texture.get("extensions", {})
        .get("KHR_texture_transform", {})
        .get("scale", [1, 1])
    )
    return np.array(doc["images"][src]["size"]) * scale


def density(p, tex):
    a, b = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    u, v = tex[:, 1] - tex[:, 0], tex[:, 2] - tex[:, 0]
    # 1 画素進んだときに実寸の変化が一番大きい方向を取る（ヤコビ行列の最大特異値）。
    determinant = abs(u[:, 0] * v[:, 1] - v[:, 0] * u[:, 1])
    dx = a * v[:, 1:2] - b * u[:, 1:2]
    dy = b * u[:, :1] - a * v[:, :1]
    q = (dx * dx).sum(axis=1)
    r = (dy * dy).sum(axis=1)
    t = (dx * dy).sum(axis=1)
    sigma = np.sqrt(0.5 * (q + r + np.hypot(q - r, 2 * t)))
    return determinant / np.maximum(sigma, 1e-24)


def closed(parts):
    # UV の縫い目、材質の境は glTF 上で別頂点になる。10 µm 単位で同じ点を突き合わせる。
    pts = np.vstack(parts)
    keys = np.rint(pts.reshape(-1, 3) * 1e5).astype("i4").view("V12")
    _, ids = np.unique(keys, return_inverse=True)
    f = ids.reshape(-1, 3)
    edges = np.vstack([f[:, [i, (i + 1) % 3]] for i in range(3)])
    a, b = edges.T
    _, count = np.unique(
        np.minimum(a, b) * 2**32 + np.maximum(a, b), return_counts=True
    )
    return int(np.count_nonzero(count % 2))


def clearance(parts):
    # 頭上の空きを実形状と照合する。踏段と可動部は別に検査する。
    surface = np.vstack(parts)
    near = np.min(surface, axis=1)
    far = np.max(surface, axis=1)
    region = (
        (far[:, 0] > 6.56)
        & (near[:, 0] < 17.13)
        & (far[:, 2] > -5.29)
        & (near[:, 2] < -2.57)
    )
    near, far = near[region], far[region]
    gap = 100.0
    for x, y, z in standing:
        overlap = (
            (near[:, 0] < x + 0.075)
            & (far[:, 0] > x - 0.075)
            & (near[:, 2] < z + 0.5)
            & (far[:, 2] > z - 0.5)
        )
        over = overlap & (far[:, 1] > y + 0.03)
        if over.any():
            gap = min(gap, np.min(near[over, 1]) - y - 0.0165)
    return gap


def geometry():
    samples = {}
    groups = defaultdict(list)
    instances = {}
    backwards = flat = total = 0
    # ホームの部材は離れた位置の複製を別のノードに持つ。辺は形ごとに
    # 一度だけ照合し、曲面と模様の検査には全ての取り付け位置と倍率を使う。
    placements = defaultdict(list)
    for node in doc["nodes"]:
        placements[node["mesh"]].append(node)
    for nodes in placements.values():
        node = nodes[0]
        group = node["extras"]["assembly"]
        use = doc["meshes"][node["mesh"]]["primitives"][0]
        mat = doc["materials"][use["material"]]
        pbr = mat["pbrMetallicRoughness"]
        tri = read(use["indices"]).ravel().reshape(-1, 3)
        attrs = use["attributes"]
        points = read(attrs["POSITION"])[tri]
        color = dimensions(pbr["baseColorTexture"])
        normal = dimensions(mat["normalTexture"])
        surface = dimensions(pbr["metallicRoughnessTexture"])
        groups[group].append(points)
        scale = 1.0
        if "extensions" in node:
            parts = [
                n["extensions"]["EXT_mesh_gpu_instancing"]["attributes"] for n in nodes
            ]
            instances[group] = tuple(
                np.vstack([read(part[channel]) for part in parts])
                for channel in ("TRANSLATION", "ROTATION", "SCALE")
            )
            scale = instances[group][2].max()
        uv = read(attrs["TEXCOORD_0"])[tri]
        densities = {}
        for channel, dim in [
            ("color", color),
            ("normal", normal),
            ("roughness", surface),
        ]:
            densities[channel] = float(density(points * scale, uv * dim).min())
        samples[node["name"]] = densities
        a, b = points[:, 1] - points[:, 0], points[:, 2] - points[:, 0]
        n = np.cross(a, b)
        flat += int(np.sum(np.linalg.norm(n, axis=1) < 1e-12))
        test = read(attrs["NORMAL"])[tri, :3].mean(axis=1)
        backwards += int(np.sum((test * n).sum(axis=1) < -1e-11))
        total += len(points)
    seams = sum(closed(parts) for parts in groups.values())
    low = {
        name: min(s[name] for s in samples.values())
        for name in ("color", "normal", "roughness")
    }
    frame = [
        pts
        for key, parts in groups.items()
        if key not in instances and key not in ("Up", "Down")
        for pts in parts
    ]
    summary = {
        "triangles": total,
        "openEdges": seams,
        "degenerate": flat,
        "flipped": backwards,
        "texelsPerMetre": low,
        **(
            {"headroom": clearance(frame), "samples": len(standing)}
            if site == "atrium"
            else {}
        ),
        "assemblies": len(groups),
    }
    (out / "texel-density.json").write_text(json.dumps(samples, indent=2))
    return summary, instances


def curves(instances):
    # 各部材の範囲から見える最小深度を求め、視野の端での射影の拡大率を用いる。
    rows = []
    for name, error, *bounds in json.loads((out / "curves.json").read_text()):
        if name == "Treads":
            rows.append([error, 6.4, 5.74, -5.73, 17.33, 10.71, -2.1])
        elif name in instances:
            # 複製の原点が部材の中心とは限らない。個々の回転と寸法で
            # 8頂点を囲う範囲を求め、目の前の小口と遠い面を混同しない。
            pos, quaternion, scale = instances[name]
            x, y, z, w = quaternion.T
            rotation = np.array(
                [
                    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
                ]
            ).transpose(2, 0, 1)
            transform = rotation * scale[:, None, :]
            a, b = np.array(bounds).reshape(2, 3)
            center = pos + transform @ ((a + b) * 0.5)
            extent = np.abs(transform) @ ((b - a) * 0.5)
            rows.extend(
                np.column_stack(
                    [
                        error * np.abs(scale).max(axis=1),
                        center - extent,
                        center + extent,
                    ]
                )
            )
        else:
            rows.append([error, *bounds])
    samples = np.array(rows)
    error = samples[:, 0] + 0.000002
    lo, hi = samples[:, 1:4], samples[:, 4:7]
    views = json.loads((Path("scripts") / f"mitaka-{site}" / "views.json").read_text())
    # follow() で実測した出発点。カメラの画角は 55 度。
    if site == "atrium":
        views["start"] = [
            -26.0013656053,
            7.599136622,
            -4.744411678,
            0.065,
            -0.12,
            540 / tan(radians(27.5)),
            260,
        ]
    maxima = {}
    for name, (x, y, z, yaw, pitch, f, top) in views.items():
        origin = np.array([x, y, z])
        forward = np.array([cos(pitch) * cos(yaw), sin(pitch), sin(yaw) * cos(pitch)])
        right = np.array([-sin(yaw), 0, cos(yaw)])
        up = np.cross(right, forward)
        rays = np.array(
            [
                forward + u / f * right + v / f * up
                for u in [-960, 960]
                for v in [800 - top, -280 - top]
            ]
        )
        min_depth = np.minimum((lo - origin) * forward, (hi - origin) * forward).sum(
            axis=1
        )
        max_depth = np.maximum((lo - origin) * forward, (hi - origin) * forward).sum(
            axis=1
        )
        for dim in range(3):
            mn, mx = rays[:, dim].min(), rays[:, dim].max()
            min_depth = np.maximum(
                min_depth, (lo[:, dim] - origin[dim]) / max(1e-10, mx)
            )
            min_depth = np.maximum(
                min_depth, (hi[:, dim] - origin[dim]) / min(-1e-10, mn)
            )
        visible = max_depth >= min_depth
        bound = (
            error
            * f
            * np.linalg.norm(rays, axis=1).max()
            / np.maximum(0.045, min_depth - error)
        )
        maxima[name] = float(bound[visible].max()) if np.any(visible) else 0
        if maxima[name] > 0.5:
            hit = np.argsort(bound * visible)[-3:]
            print(name, "projection", bound[hit], np.round(samples[hit, 1:], 3))
    return maxima


summary, transforms = geometry()
summary["sagittaPx"] = curves(transforms)
summary["fabrication"] = json.loads((out / "fabrication.json").read_text())
(out / "quality.json").write_text(json.dumps(summary, indent=2))
print(json.dumps(summary, indent=2))
assert not (summary["openEdges"] or summary["degenerate"] or summary["flipped"])
assert min(summary["texelsPerMetre"].values()) >= 1024
assert max(summary["sagittaPx"].values()) <= 0.5
if site == "atrium":
    assert summary["headroom"] >= 2
for key in ("end_radius", "shoulder_radius"):
    _, small, large = summary["fabrication"][key]
    assert small >= 0.001 and large <= 0.005
