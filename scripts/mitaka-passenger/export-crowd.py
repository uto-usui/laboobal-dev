"""blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-crowd.py -- INPUT --part slot/key --out OUTPUT"""

import argparse
import importlib
import json
import re
import struct
import sys
from pathlib import Path
from types import SimpleNamespace

import bpy
import numpy as np

# 他の作業ツリーから共通スクリプトを呼んでも、造形は呼び出し側を使う。
root = Path.cwd()
here = root / "scripts/mitaka-passenger"
if not (here / "body.py").exists():
    here = Path(__file__).resolve().parent
    root = here.parents[1]
sys.path.insert(0, str(here))
from body import fit
from mesh import rig_object
from parts.face import fit_head
from portrait import locks
from tailor import shirt, trousers

MODULE = dict(
    shape="shape",
    face="face",
    hair="hair",
    top="top",
    bottom="lower",
    shoes="lower",
    bag="bag",
)
CATEGORIES = {"light", "shirt", "suit", "knit", "coat", "blazer"}
STOCK = {
    "face/base": {"sex": "m", "age": "adult"},
    "hair/base": {"sex": "m"},
    "top/base": {"category": "shirt", "tint": ["Poplin", "Cotton"]},
    "bottom/base": {"tint": ["Wool"]},
    "shoes/base": {},
}


def variants():
    result = {k: (None, meta) for k, meta in STOCK.items()}
    for name in sorted(set(MODULE.values())):
        if not (here / f"parts/{name}.py").is_file():
            continue
        module = importlib.import_module("parts." + name)
        for key, meta in module.VARIANTS.items():
            slot = meta["slot"]
            part = f"{slot}/{key}"
            if (
                MODULE.get(slot) != name
                or not re.fullmatch("[a-z0-9]+(?:-[a-z0-9]+)*", key)
                or part in result
            ):
                raise ValueError(f"部品名が重複しているか担当外です: {part}")
            if slot == "top" and meta.get("category") not in CATEGORIES:
                raise ValueError(part + " の category を確認してください")
            if slot in ("face", "shape") and (
                meta.get("sex") not in ("m", "f")
                or meta.get("age") not in ("adult", "older")
            ):
                raise ValueError(part + " の sex と age を確認してください")
            if slot == "shape" and not (1 < float(meta["height"]) < 2.5):
                raise ValueError(part + " の身長は m で指定してください")
            result[part] = (module, meta)
    return result


def unpack(path):
    raw = path.read_bytes()
    assert raw[:4] == b"glTF" and struct.unpack_from("<I", raw, 8)[0] == len(raw)
    length = struct.unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20 : 20 + length]), raw[28 + length :]


def accessor(doc, binary, index):
    a = doc["accessors"][index]
    v = doc["bufferViews"][a["bufferView"]]
    width = {"VEC4": 4, "MAT4": 16, "VEC3": 3}[a["type"]]
    dtype = {5121: "u1", 5123: "<u2", 5126: "<f4"}[a["componentType"]]
    step = np.dtype(dtype).itemsize
    values = np.ndarray(
        (a["count"], width),
        dtype=dtype,
        buffer=binary,
        offset=v.get("byteOffset", 0) + a.get("byteOffset", 0),
        strides=(v.get("byteStride", width * step), step),
    )
    return values / np.iinfo(dtype).max if a.get("normalized") else values


def skeleton(doc, binary):
    (skin,) = doc["skins"]
    nodes = doc["nodes"]
    names = {i: nodes[i]["name"] for i in skin["joints"]}
    parents = {child: names[i] for i in names for child in nodes[i].get("children", [])}
    inverse = accessor(doc, binary, skin["inverseBindMatrices"])
    assert len(set(names.values())) == len(inverse) == 56
    result = {}
    for i, matrix in zip(skin["joints"], inverse, strict=True):
        node = nodes[i]
        assert "matrix" not in node and np.allclose(node.get("scale", [1] * 3), 1)
        result[names[i]] = (
            parents.get(i),
            node.get("translation", [0] * 3),
            node.get("rotation", [0, 0, 0, 1]),
            matrix,
        )
    return result


def check_part(path, reference, part):
    doc, binary = unpack(path)
    actual = skeleton(doc, binary)
    assert actual.keys() == reference.keys(), part + " の骨の名前が一致しません"
    for key, (parent, *pose) in actual.items():
        p, *expected = reference[key]
        assert p == parent and all(
            np.allclose(a, b, atol=1e-5, rtol=0) for a, b in zip(pose, expected)
        ), part + " のバインド姿勢が異なります: " + key
    assert not doc.get("animations")
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            attrs = primitive["attributes"]
            assert "WEIGHTS_1" not in attrs
            indices = accessor(doc, binary, attrs["JOINTS_0"])
            weights = accessor(doc, binary, attrs["WEIGHTS_0"])
            assert (
                indices.max() < len(reference)
                and weights.min() >= 0
                and np.allclose(weights.sum(1), 1, atol=1e-5)
            ), mesh["name"]
            assert np.isfinite(accessor(doc, binary, attrs["POSITION"])).all()
    # Blender が付ける変換なしの親から外す。スキンの変形だけがメッシュに作用する。
    scene = doc["scenes"][doc.get("scene", 0)]
    nodes = doc["nodes"]
    for i, n in enumerate(nodes):
        if "mesh" not in n:
            continue
        assert "skin" in n and not any(
            k in n for k in ("translation", "rotation", "scale", "matrix")
        ), n
        for parent in nodes:
            if i in parent.get("children", []):
                assert not any(
                    k in parent for k in ("translation", "rotation", "scale", "matrix")
                ), parent
                parent["children"].remove(i)
        if i not in scene["nodes"]:
            scene["nodes"].append(i)
        n["name"] = part.replace("/", "__") + "__" + n["name"]
    for mat in doc["materials"]:
        if re.fullmatch(r"HairCards(?:\.\d+)?", mat["name"]):
            mat.update(name="HairCards", alphaMode="MASK", alphaCutoff=0.185)
        if re.fullmatch(r"Skin\.\d+", mat["name"]):
            mat["name"] = "Skin"
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    path.write_bytes(
        struct.pack(
            "<4s4I", b"glTF", 2, 28 + len(header) + len(binary), len(header), 0x4E4F534A
        )
        + header
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
    return [m["name"] for m in doc["materials"]]


def build_part(folder, catalog, part, face, path, reference, hulls):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    points, faces, weights, rig = fit(folder)
    arm = rig_object(rig)
    ctx = SimpleNamespace(
        folder=folder,
        points=points,
        faces=faces,
        weights=weights,
        rig=rig,
        arm=arm,
        hull=None,
    )
    slot, key = part.split("/")
    module, meta = catalog[part]

    def make_face(name):
        factory = catalog[name][0]
        hull = (
            fit_head(points.copy(), faces, weights, arm)
            if factory is None
            else factory.build(ctx, name.split("/")[1])
        )
        if not hasattr(hull, "ray_cast"):
            raise ValueError(name + " から BVHTree が返っていません")
        return hull

    if slot != "face":
        # 服や髪を連続で出すとき、頭皮との交点に必要な BVH だけを再利用する。
        if face not in hulls:
            hulls[face] = make_face(face)
        ctx.hull = hulls[face]
    existing = set(bpy.context.scene.objects)
    if slot == "face":
        hulls[part] = make_face(part)
    elif module:
        module.build(ctx, key)
    elif slot == "top":
        shirt(points, faces, arm, ctx.hull)
    elif slot == "hair":
        locks(ctx.hull, arm)
    else:
        trousers(arm)
    meshes = [
        m for m in bpy.context.scene.objects if m.type == "MESH" and m not in existing
    ]
    if not module and slot in ("bottom", "shoes"):
        meshes = [
            m
            for m in meshes
            if (m.name in ("Soles", "Oxfords", "Laces")) == (slot == "shoes")
        ]
    assert meshes, part + " にメッシュがありません"
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for obj in meshes:
        assert any(
            mod.type == "ARMATURE" and mod.object == arm for mod in obj.modifiers
        ), obj.name + " に共通骨格がありません"
        obj.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
        export_skins=True,
        export_morph=True,
        export_attributes=slot == "hair",
        export_vertex_color="ACTIVE",
        export_tangents=True,
        export_image_format="AUTO",
    )
    materials = check_part(path, reference, part)
    for name in meta.get("tint", []):
        assert name in materials, part + " に着色対象がありません: " + name


def shape(module, key, path):
    # 同じ変形を全ての型紙と鞄に使うため、部品の頂点順に依存しない変位を保存する。
    lower = [-0.6, -0.02, -0.44]
    upper = [0.6, 1.8, 0.44]
    count = [61, 92, 45]
    axes = [np.linspace(a, b, n) for a, b, n in zip(lower, upper, count)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1).reshape(-1, 3)
    moved = np.asarray(module.deform(grid.copy(), key))
    assert moved.shape == grid.shape and np.isfinite(moved).all()
    (moved - grid).astype("<f4").tofile(path)
    return dict(lower=lower, upper=upper, count=count)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--part", action="append")
    parser.add_argument("--face", default="face/base")
    parser.add_argument("--list", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    catalog = variants()
    if args.list:
        print("\n".join(catalog))
        return
    if not args.out:
        parser.error("--out に出力ディレクトリを指定してください")
    if args.face not in catalog or not args.face.startswith("face/"):
        parser.error("--face には face/key を指定してください")
    out = args.out.resolve()
    reference = skeleton(*unpack(args.input / "passenger.glb"))
    hulls = {}
    selected = args.part or [part for part in catalog if part not in STOCK]
    for part in selected:
        if part not in catalog:
            parser.error(f"{part} は未登録です。--list で確認してください")
        slot, key = part.split("/")
        module, meta = catalog[part]
        suffix = (
            "@" + args.face.split("/")[1]
            if slot == "hair" and args.face != "face/base"
            else ""
        )
        path = out / (part + suffix + (".bin" if slot == "shape" else ".glb"))
        path.parent.mkdir(parents=True, exist_ok=True)
        data = {
            **meta,
            "id": part,
            "slot": slot,
            "file": path.relative_to(out).as_posix(),
        }
        if suffix:
            data["fitFace"] = args.face
        if part == "bag/none":
            del data["file"]
        elif slot == "shape":
            data["grid"] = shape(module, key, path)
        else:
            build_part(
                args.input.resolve(), catalog, part, args.face, path, reference, hulls
            )
        path.with_suffix(".json").write_text(
            json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        )
        print("OK", part, path.stat().st_size if "file" in data else 0, flush=True)
    out.mkdir(parents=True, exist_ok=True)
    entries = [
        json.loads(p.read_text())
        for p in sorted(out.glob("*/*.json"))
        if p.parent.name in MODULE
    ]
    (out / "index.json").write_text(
        json.dumps(entries, ensure_ascii=False, indent=2) + "\n"
    )


if __name__ == "__main__":
    main()
