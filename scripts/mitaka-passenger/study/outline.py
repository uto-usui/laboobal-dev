"""正面写真のカメラで、頭の幅を転写から配布まで同じ高さで測る。"""

import json
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from study.projection import camera, project
from study.settings import profile
from study.transfer import coordinates, ply, read


def skin(scene):
    bpy.ops.wm.open_mainfile(filepath=str(scene))
    mesh = bpy.data.objects["Skin"].data
    return coordinates(mesh), np.array([t.vertices[:] for t in mesh.loop_triangles])


def delivered(path):
    raw = subprocess.check_output(["node", HERE / "read-skin.mjs", path])
    stop = 8 + int.from_bytes(raw[4:8], "little")
    eyes = np.frombuffer(raw[8:stop], "<f4").reshape(-1, 3)
    start = stop + len(eyes) * 8
    uv = np.frombuffer(raw[stop:start], "<f4").reshape(-1, 2)
    # 虹彩の視差がない正面で、hero-eyes.ts の局所 UV の中心に一番近い頂点。
    radius = np.linalg.norm(uv - [0.5, 0.477], axis=1)
    iris = np.array(
        [
            eyes[np.argmin(np.where(eyes[:, 0] * sign > 0, radius, np.inf))]
            for sign in (-1, 1)
        ]
    )
    end = start + int.from_bytes(raw[:4], "little")
    mesh = (
        np.frombuffer(raw[start:end], "<f4").reshape(-1, 3),
        np.frombuffer(raw[end:], "<u4").reshape(-1, 3),
    )
    return mesh, eyes, iris


def camera_difference(mesh, iris, lens, gate_height):
    # 瞳間距離を1に正規化して、距離と見下ろす角度を独立に動かす。
    center = iris.mean(0)
    source = np.array(lens["position"])
    gate = np.array([0, gate_height, 2.594])

    def width(origin, rotation, distance):
        ray = origin - center
        position = center + ray * distance / np.linalg.norm(ray)

        def project(v):
            q = (v - position) @ rotation.T
            return q[:, :2] / -q[:, 2:] * [1, -1]

        e = project(iris)
        x, y = e[1] - e[0]
        axes = np.array([[x, -y], [y, x]]) / (x * x + y * y)

        def screen(v):
            return (project(v) - e.mean(0)) @ axes * 1000

        return [
            round((b - a) / 1000, 4)
            for _, a, b in silhouette(*mesh, screen, [500, 1250])
        ]

    near, far = [np.linalg.norm(p - center) for p in (source, gate)]
    for name, origin, rot in [
        ("FLAME", source, np.array(lens["rotation"])),
        ("主改札", gate, np.eye(3)),
    ]:
        direction = origin - center
        angle = np.degrees(np.arcsin(direction[1] / np.linalg.norm(direction)))
        print(
            name,
            "角度",
            round(angle, 2),
            "頬幅と顎幅",
            [(round(float(d), 3), width(origin, rot, d)) for d in (near, far)],
        )


def at_gate(mesh, eyes, span, target, eye_y, distance):
    # 主改札での接写は人物ごとの縦幅、カメラまで 2.55 m。視線を水平にして測る。
    def screen(v):
        return (v[:, :2] - [0, target]) / (2.594 - v[:, 2:]) * [
            1180 * 2.55 / span,
            -1180 * 2.55 / span,
        ] + 590

    rows = [round(eye_y + k * distance) for k in (0.5, 1.25)]
    widths = [r - l for _, l, r in silhouette(*mesh, screen, rows)]
    width = np.mean(
        [np.ptp(screen(eyes[eyes[:, 0] * sign > 0])[:, 0]) for sign in (-1, 1)]
    )
    print(
        "主改札（頬、顎、片目の幅 px、目と頬の比、顎と瞳間の比）",
        widths,
        round(width, 2),
        round(width / widths[0], 4),
        round(widths[1] / distance, 4),
    )


def silhouette(points, triangles, screen, rows):
    # 耳と首の側面を除き、奥行き 71 mm の面で辺を切る。頂点だけを測ると
    # 粗い FLAME と細かい転写先で、ちょうど測りたい高さの幅が揃わない。
    z = 0.071
    faces = triangles[np.any(points[triangles, 2] > z, axis=1)]
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    p = points[edges].astype(float)
    p = p[p[:, :, 2].max(1) > z]
    for i in (0, 1):
        outside = p[:, i, 2] < z
        start = p[outside, i]
        delta = p[outside, 1 - i] - start
        p[outside, i] += delta * ((z - start[:, 2]) / delta[:, 2])[:, None]
    a, b = screen(p.reshape(-1, 3)).reshape(-1, 2, 2).transpose(1, 0, 2)
    low, high = np.minimum(a[:, 1], b[:, 1]), np.maximum(a[:, 1], b[:, 1])
    line = []
    for y in rows:
        use = (low <= y) & (high > y)
        t = (y - a[use, 1]) / (b[use, 1] - a[use, 1])
        x = a[use, 0] + t * (b[use, 0] - a[use, 0])
        line.append([int(y), round(float(x.min()), 2), round(float(x.max()), 2)])
    return line


def preview(sheet, box, lines, folder):
    # 画像を複製せず、ローカルの設定画に各段階の輪郭を重ねる。
    image = bpy.data.images.load(str(sheet))
    size = image.size[0]
    bpy.data.images.remove(image)
    x, y, right, _ = box.tolist()
    names = ["FLAME 表情あり", "FLAME 中立", "転写直後", "表情と仕上げ", "配布用 GLB"]
    html = [
        '<!doctype html><meta charset="utf-8"><title>正面の輪郭</title><style>body{background:#172429;color:white;display:flex;margin:0}figure{margin:0;width:20%;text-align:center}</style>'
    ]
    for title, rows in zip(names, lines.values(), strict=True):
        html.append(
            f'<figure><svg viewBox="{x} {y} {right - x} {right - x}"><image width="{size}" height="{size}" href="{sheet.as_uri()}"/>'
        )
        for i in (1, 2):
            points = " ".join(f"{a[i]},{a[0]}" for a in rows)
            html.append(
                f'<polyline transform="translate({x} {y}) scale({(right - x) / 1024})" points="{points}" stroke="#13f2e3" fill="none" stroke-width="3"/>'
            )
        html.append(f"</svg>{title}</figure>")
    (folder / "outline.html").write_text("".join(html))


def portrait_camera(folder, key, faces, crop, scale, offset):
    # 転写時の原点と倍率を戻した上で GLB の座標軸をカメラ空間に写す。
    basis = np.vstack((np.zeros(3), np.eye(3)))
    q, cam = camera(folder, key, faces, (basis - offset) / scale)
    q *= scale
    rotation = (q[1:] - q[0]).T
    position = -rotation.T @ q[0]
    # 1024 角全体に戻す。正方形の切り出しでも光軸は中心を通るとは限らない。
    px, py = cam["pp"][0]
    w = crop["xmax"] - crop["xmin"]
    h = crop["ymax"] - crop["ymin"]
    return {
        "position": position.tolist(),
        "rotation": rotation.tolist(),
        "focal": [cam["fl"][0][0] * w, cam["fl"][0][0] * h],
        "center": [crop["xmin"] + w * (1 + px) / 2, crop["ymin"] + h * (1 - py) / 2],
    }


def measure(number, folder, gate):
    data = profile(number)
    root = HERE.parents[2]
    source = root / ".work/colab" / data["flame"]
    (flame,) = list(source.rglob("flame_canonical.ply"))
    (front,) = [k for k, v in read(flame.parent / "views.json").items() if v == "front"]
    box = np.array(data["crops"]["front"])
    crop = read(flame.parent / "crop.json")
    transfer = skin(folder / "fit/body.blend")
    scale, *offset = bpy.context.scene["flame_transform"]
    neutral, faces = ply(flame)
    posed, triangles = ply(flame.parent / f"posed_{front}.ply")
    assert np.array_equal(triangles, faces)

    def screen(v):
        q, cam = camera(flame.parent, front, faces, (v - offset) / scale)
        return project(q, cam, crop, np.array([0, 0, 1024, 1024]), 1024)

    lens = portrait_camera(flame.parent, front, faces, crop, scale, offset)
    # 別の実装を使うブラウザ側と、肌の焼き付けに使った射影が一致するか。
    view = (neutral * scale + offset - lens["position"]) @ np.asarray(
        lens["rotation"]
    ).T
    uv = view[:, :2] / (-view[:, 2:]) * [1, -1] * lens["focal"] + lens["center"]
    assert np.max(np.abs(uv - screen(neutral * scale + offset))) < 0.001
    (oblique,) = [
        k for k, v in read(flame.parent / "views.json").items() if v == "three_quarter"
    ]
    angle = portrait_camera(flame.parent, oblique, faces, crop, scale, offset)
    (folder / "camera.json").write_text(
        json.dumps({"number": number, **lens, "angle": angle})
    )
    mesh, eyes, pupils = delivered(
        root / "src/demos/mitaka-station/people" / (data["asset"] + ".glb")
    )
    camera_difference(
        mesh,
        pupils,
        lens,
        gate[0] if gate else data.get("inspection", {}).get("target", 1.58),
    )
    if gate:
        at_gate(mesh, eyes, data.get("inspection", {}).get("span", 0.335), *gate)
    stages = {
        "posed": (posed * scale + offset, faces),
        "neutral": (neutral * scale + offset, faces),
        "transfer": transfer,
        "finish": skin(folder / "cards.blend"),
        "glb": mesh,
    }
    ref = data["reference"]
    iris = np.array([ref["front"][key] for key in ("iris_r", "iris_l")]) + [
        ref["left"][0],
        ref["top"],
    ]
    iris = (iris - box[:2]) * 1024 / (box[2] - box[0])
    d = np.linalg.norm(iris[0] - iris[1])
    eye = iris[:, 1].mean()
    rows = range(round(eye - 0.10 * d), round(eye + 1.58 * d) + 1)
    lines = {name: silhouette(v, f, screen, rows) for name, (v, f) in stages.items()}
    for k in (0.5, 1, 1.25, 1.5):
        index = round(eye + k * d) - rows.start
        print(
            number,
            k,
            {
                name: round(line[index][2] - line[index][1], 2)
                for name, line in lines.items()
            },
        )
    if anchors := data["fit"].get("mouth_anchors"):
        from study.stage_marks import trace

        trace(
            folder,
            flame.parent,
            scale,
            offset,
            anchors,
            {"front": lens, "three_quarter": angle},
            mesh[0],
            eyes,
        )
    preview(root / f".work/people-sheets/hires/{number:02d}.jpg", box, lines, folder)
    (folder / "outline.json").write_text(
        json.dumps({"iris": iris.tolist(), "lines": lines})
    )


if __name__ == "__main__":
    num, path, *gate = sys.argv[sys.argv.index("--") + 1 :]
    measure(int(num), Path(path).resolve(), [float(value) for value in gate])
