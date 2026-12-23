"""100STYLE の関節回転を、静止時の腕を下ろした骨に移す。"""

import json
import struct
from math import radians

import numpy as np
from mathutils import Quaternion, Vector

# 0 始まり。FW は左踵から次の左踵まで。旋回は胸と首の先行だけを取り出す。
CUTS = {"FW": (571, 650), "ID": (640, 820), "TR1": (456, 516)}


def rotation(x=0, y=0, z=0):
    return (
        Quaternion((0, 1, 0), radians(y))
        @ Quaternion((1, 0, 0), radians(x))
        @ Quaternion((0, 0, 1), radians(z))
    )


def tracks(folder, name):
    with (folder / f"Neutral_{name}.bvh").open() as file:
        joints = []
        for line in file:
            fields = line.split()
            if fields and fields[0] in ("ROOT", "JOINT"):
                joints.append(fields[1])
            if "CHANNELS" in line:
                assert fields[-3:] == ["Yrotation", "Xrotation", "Zrotation"]
            if line.startswith("Frame Time"):
                assert abs(60 * float(fields[-1]) - 1) < 0.001
                break
        first, last = CUTS[name]
        samples = np.loadtxt(file, skiprows=first, max_rows=last - first + 1)
    data = samples[:, 3:].reshape(len(samples), len(joints), 3)
    data = np.rad2deg(np.unwrap(np.deg2rad(data), axis=0))
    # 取り込み姿勢に含まれる腕の開きと骨ごとの基準角を除く。
    delta = data - data.mean(axis=0)
    axes = {k: delta[:, i] for i, k in enumerate(joints)}
    distance = (
        np.r_[0, np.cumsum(np.linalg.norm(np.diff(samples[:, [0, 2]], axis=0), axis=1))]
        / 100
    )
    if name == "TR1":
        # 一回の旋回から上半身の相対角を取り、左右とも使えるよう進行成分を除く。
        chest = sum(
            data[:, joints.index(k)] for k in ["Chest", "Chest2", "Chest3", "Chest4"]
        )
        neck = data[:, joints.index("Neck")] + data[:, joints.index("Head")]
        return {
            "chest": chest.mean(axis=0).tolist(),
            "neck": neck.mean(axis=0).tolist(),
        }
    reference = {}
    for prefix, s in [("Left", 1), ("Right", -1)]:
        axis = np.array(
            [
                tuple(rotation(x, y, z) @ Vector((s, 0, 0)))
                for y, x, z in data[:, joints.index(prefix + "Shoulder")]
            ]
        )
        reference[prefix] = Vector(axis.mean(axis=0))
    frames = {}
    for i in range(len(data)):

        def q(key, amount=1):
            y, x, z = axes[key][i] * amount
            return rotation(x, y, z)

        out = {
            "pelvis": q("Hips"),
            "spine_01": q("Chest"),
            "spine_02": q("Chest2"),
            "spine_03": q("Chest3") @ q("Chest4"),
            "neck_01": q("Neck", 0.65),
            "head": q("Head", 0.6),
        }
        if name == "FW":
            out["spine_01"] @= rotation(x=3)
            out["neck_01"] @= rotation(x=-2)
        if name == "ID":
            out["pelvis"] @= rotation(y=-2, z=1.7)
            out["spine_03"] @= rotation(x=2, y=3, z=-2.9)
            out["head"] @= rotation(y=-4, z=1.2)
        for prefix, side, s in [("Left", "l", 1), ("Right", "r", -1)]:

            def add(k, r):
                out[k + "_" + side] = r

            add("clavicle", q(prefix + "Collar", 0.72))

            # BVH は腕が X 軸、こちらは下向き。肩から肘への方向を基準にする。
            def swing(key):
                y, x, z = data[i, joints.index(prefix + key)]
                return rotation(x, y, z)

            aim = swing("Shoulder") @ Vector((s, 0, 0))
            move = reference[prefix].rotation_difference(aim)
            # 原寸より短い腕と、下げた肩に合わせて振り幅を補う。
            if name == "FW":
                move = Quaternion(move.axis, move.angle * 1.46)
            twist = axes[prefix + "Shoulder"][i, 1] * s * 0.45
            # 力を抜いた状態で左右の手が同じ高さ、同じ開きにならないようにする。
            add("upperarm", move @ rotation(x=1.8 * s, z=-0.9 * s))
            add("upperarm_twist", rotation(y=twist))
            elbow = axes[prefix + "Elbow"][i]
            add("lowerarm", rotation(x=-s * elbow[0] * 0.42, y=twist))
            add("lowerarm_twist", rotation(y=s * elbow[1] * 0.52))
            add(
                "hand",
                rotation(y=s * (elbow[1] * 0.7 + 17)) @ q(prefix + "Wrist", 0.35),
            )
            for finger in ["index", "middle", "ring", "pinky"]:
                for k in range(1, 4):
                    add(f"{finger}_0{k}", rotation(z=-s * (5 + 4 * k)))
            add("thigh", q(prefix + "Hip"))
            add("calf", q(prefix + "Knee"))
            add("foot", q(prefix + "Ankle"))
        for k, r in out.items():
            frames.setdefault((k, "rotation"), []).append([r.x, r.y, r.z, r.w])
        frames.setdefault(("pelvis", "translation"), []).append(
            [
                0.017 if name == "ID" else 0,
                0.904 + (samples[i, 1] - samples[:, 1].mean()) * 0.009,
                0,
            ]
        )
    for (bone, path), track in frames.items():
        # ループ端で速度が途切れないよう、前後を重ねる。
        for j in range(8):
            a, b = track[j], track[-1 - j]
            f = 0.5 * (1 - j / 8) ** 2

            def mix(x, y):
                if path == "translation":
                    return [v * (1 - f) + w * f for v, w in zip(x, y)]
                return list(Quaternion(x).slerp(Quaternion(y), f))

            track[j], track[-1 - j] = mix(a, b), mix(b, a)
    return frames, distance


def pack(folder, target, rig, *, mesh=None):
    # Blender のアクションの範囲と無関係に、各 BVH 区間の 60 fps をそのまま格納する。
    raw = (mesh or folder / "mesh.glb").read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    g = json.loads(raw[20 : 20 + size])
    binary = bytearray(raw[28 + size :])
    nodes = {n["name"]: i for i, n in enumerate(g["nodes"])}

    def accessor(values, kind):
        a = np.asarray(values, dtype="<f4")
        view = {"buffer": 0, "byteLength": a.nbytes, "byteOffset": len(binary)}
        binary.extend(a.tobytes())
        g["bufferViews"].append(view)
        attr = {
            "bufferView": len(g["bufferViews"]) - 1,
            "componentType": 5126,
            "count": len(a),
            "type": kind,
        }
        if kind == "SCALAR":
            attr.update(min=[float(a.min())], max=[float(a.max())])
        g["accessors"].append(attr)
        return len(g["accessors"]) - 1

    g["animations"] = []
    for k in rig:
        assert k in nodes, k
    assert len(g["skins"]) == 1
    # glTF のスキン付きメッシュには親の変換が効かない。骨と同じ階層で扱う。
    parent = g["nodes"][nodes["Passenger"]]
    assert not any(k in parent for k in ("matrix", "rotation", "translation", "scale"))
    meshes = [i for i in parent["children"] if "skin" in g["nodes"][i]]
    parent["children"] = [i for i in parent["children"] if i not in meshes]
    g["scenes"][g.get("scene", 0)]["nodes"].extend(meshes)

    for mesh in g["meshes"]:
        for prim in mesh["primitives"]:
            attrs = prim["attributes"]
            assert "WEIGHTS_0" in attrs and "WEIGHTS_1" not in attrs
            a = g["accessors"][attrs["WEIGHTS_0"]]
            view = g["bufferViews"][a["bufferView"]]
            assert a["componentType"] == 5126
            weights = (
                np.frombuffer(
                    binary,
                    dtype="<f4",
                    count=a["count"] * 4,
                    offset=view["byteOffset"] + a.get("byteOffset", 0),
                )
                .reshape(-1, 4)
                .copy()
            )
            assert np.allclose(weights.sum(axis=1), 1, atol=1e-5)

    meta = {"cuts": CUTS, "turn": tracks(folder, "TR1"), "fps": 60}
    meta["restHands"] = {k: rig[k][1].tolist() for k in ["hand_l", "hand_r"]}
    for name in ["FW", "ID"]:
        frames, distance = tracks(folder, name)
        times = accessor(np.arange(len(distance)) / 60, "SCALAR")
        channels, samplers = [], []
        for (bone, path), values in frames.items():
            node = nodes[bone]
            assert np.allclose(
                g["nodes"][node].get("rotation", [0, 0, 0, 1]),
                [0, 0, 0, 1],
                atol=0.00001,
            )
            channels.append(
                {"sampler": len(samplers), "target": {"node": node, "path": path}}
            )
            samplers.append(
                {
                    "input": times,
                    "output": accessor(
                        values, "VEC4" if path == "rotation" else "VEC3"
                    ),
                }
            )
        g["animations"].append(
            {"name": name, "channels": channels, "samplers": samplers}
        )
        if name == "FW":
            meta["distance"] = distance.round(6).tolist()
            meta["contact"] = {"l": [0, 45], "r": [40, 6]}
    for mat in g["materials"]:
        if mat["name"] == "HairCards":
            mat.update(alphaMode="MASK", alphaCutoff=0.185)
    g["buffers"][0]["byteLength"] = len(binary)
    info = json.dumps(g, separators=(",", ":")).encode()
    info += b" " * (-len(info) % 4)
    target.write_bytes(
        struct.pack(
            "<4s4I", b"glTF", 2, 28 + len(info) + len(binary), len(info), 0x4E4F534A
        )
        + info
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
    target.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")
