"""三角形の面を画像に描く処理と、2 つの頭の読み込み。"""

import json

import numpy as np
from numba import njit


@njit(cache=True)
def raster(xy, depth, size):
    """各画素に写る三角形の番号と重心座標を返す。xy は画素の単位。"""
    height, width = size
    face = np.full((height, width), -1, np.int32)
    bary = np.zeros((height, width, 3), np.float32)
    near = np.full((height, width), -np.inf, np.float32)
    for i in range(len(xy)):
        a, b, c = xy[i]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-12:
            continue
        left = max(0, int(np.floor(min(a[0], b[0], c[0]) - 0.5)))
        right = min(width - 1, int(np.ceil(max(a[0], b[0], c[0]))))
        top = max(0, int(np.floor(min(a[1], b[1], c[1]) - 0.5)))
        bottom = min(height - 1, int(np.ceil(max(a[1], b[1], c[1]))))
        for y in range(top, bottom + 1):
            for x in range(left, right + 1):
                px, py = x + 0.5, y + 0.5
                u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area
                v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area
                w = 1 - u - v
                if min(u, v, w) < -1e-6:
                    continue
                z = u * depth[i, 0] + v * depth[i, 1] + w * depth[i, 2]
                if z > near[y, x]:
                    near[y, x] = z
                    face[y, x] = i
                    bary[y, x, 0], bary[y, x, 1], bary[y, x, 2] = u, v, w
    return face, bary


def gather(values, face, bary):
    """三角形ごとの頂点の値（面, 3, 成分）を画素に補間する。"""
    return np.einsum("...ij,...i->...j", values[face], bary)


def bilinear(image, x, y):
    """画素の中心を .5 とする座標で読む。"""
    h, w = image.shape[:2]
    x, y = np.clip(x - 0.5, 0, w - 1.001), np.clip(y - 0.5, 0, h - 1.001)
    i, j = x.astype(np.int32), y.astype(np.int32)
    u, v = (x - i)[..., None], (y - j)[..., None]
    top = image[j, i] * (1 - u) + image[j, i + 1] * u
    bottom = image[j + 1, i] * (1 - u) + image[j + 1, i + 1] * u
    return (top * (1 - v) + bottom * v).astype(np.float32)


def linear(srgb):
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


def encode(value):
    value = np.clip(value, 0, 1)
    return np.where(
        value <= 0.0031308, value * 12.92, 1.055 * value ** (1 / 2.4) - 0.055
    )


def hero(folder):
    """wardrobe/unpack.mjs で展開した主人公の肌。長さは mm、UV は画像の左上が原点。"""
    part = json.loads((folder / "manifest.json").read_text())["meshes"]["Skin"]
    kinds = {"Float32Array": np.float32, "Uint32Array": np.uint32}

    def read(entry, n):
        data = np.fromfile(folder / entry["file"], kinds[entry["type"]])
        return data.reshape(-1, n)

    points = read(part["attrs"]["POSITION"], 3).astype(np.float64) * 1000
    normals = read(part["attrs"]["NORMAL"], 3)
    uv = read(part["attrs"]["TEXCOORD_0"], 2)
    return points, normals, uv, read(part["index"], 3)


def scan(path):
    """頭部スキャンの OBJ。UV は画像の左上が原点。"""
    points, uv, faces, corners = [], [], [], []
    for line in path.read_text().splitlines():
        kind, *rest = line.split() or [""]
        if kind == "v":
            points.append([float(v) for v in rest[:3]])
        elif kind == "vt":
            uv.append([float(rest[0]), 1 - float(rest[1])])
        elif kind == "f":
            ids = [[int(n) - 1 for n in p.split("/")[:2]] for p in rest]
            for k in range(1, len(ids) - 1):
                triangle = ids[0], ids[k], ids[k + 1]
                faces.append([p[0] for p in triangle])
                corners.append([p[1] for p in triangle])
    return np.array(points), np.array(uv), np.array(faces), np.array(corners)
