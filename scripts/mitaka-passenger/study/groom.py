"""R7c の頭皮に根を置く。ガイドを中心にした束と短い浮き毛を別々に編集できる。"""

from math import pi, tau
from pathlib import Path

import bpy
import numpy as np
from hero.hair import outline as hairline
from mathutils.bvhtree import BVHTree
from parts.hair import ORIGIN
from sheet18.hair import outline as low_hairline
from study.settings import person

style = person["hair"]

CLUMP = "Clump Hair Curves"
NOISE = "Hair Curves Noise"


def assets():
    folder = Path(bpy.utils.system_resource("DATAFILES")) / "assets/nodes"
    with bpy.data.libraries.load(
        str(folder / "procedural_hair_node_assets.blend"), link=False
    ) as (_, dest):
        dest.node_groups = [CLUMP, NOISE]
    return {group.name: group for group in dest.node_groups}


def modifier(obj, group, values):
    mod = obj.modifiers.new(group.name, "NODES")
    tree = bpy.data.node_groups.new(group.name + " • " + obj.name, "GeometryNodeTree")
    tree.interface.new_socket(
        name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry"
    )
    tree.interface.new_socket(
        name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry"
    )
    source = tree.nodes.new("NodeGroupInput")
    node = tree.nodes.new("GeometryNodeGroup")
    node.node_tree = group
    target = tree.nodes.new("NodeGroupOutput")
    source.location = (-380, 0)
    target.location = (310, 0)
    tree.links.new(source.outputs[0], node.inputs["Geometry"])
    tree.links.new(node.outputs["Geometry"], target.inputs[0])
    if group.name == CLUMP:
        guide = tree.nodes.new("GeometryNodeInputNamedAttribute")
        guide.data_type = "INT"
        guide.inputs["Name"].default_value = "guide"
        guide.location = (-370, -270)
        tree.links.new(guide.outputs["Attribute"], node.inputs["Guide Index"])
    for name, value in values.items():
        node.inputs[name].default_value = value
    mod.node_group = tree
    mod.show_expanded = False


def strands(name, points, material, groups, density, loose=False, *, textured=False):
    locks, count, samples, _ = points.shape
    data = bpy.data.hair_curves.new(name)
    data.add_curves([samples] * (count * locks))
    data.position_data.foreach_set(
        "vector",
        np.ascontiguousarray(points[..., [0, 2, 1]] * [1, -1, 1], dtype="f").ravel(),
    )
    guide = data.attributes.new("guide", "INT", "CURVE")
    guide.data.foreach_set(
        "value", np.repeat(np.arange(locks, dtype=np.int32) * count, count)
    )
    # 半径は m。一本ずつ太さを変え、毛先の最後の数 mm を細くする。
    radius = data.attributes.new("radius", "FLOAT", "POINT")
    t = np.linspace(0, 1, samples)
    roots = np.random.default_rng(182).uniform(0.00003, 0.00005, (locks * count, 1))
    widths = (
        roots
        * np.repeat(density.reshape(-1), count)[:, None]
        * (1 - 0.88 * t**4)
        * (0.72 if loose else 1)
    )
    radius.data.foreach_set("value", widths.astype("f").ravel())
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    group = 0.16 if loose else 0.57
    distance = 0.0028 if loose else 0.00172
    if textured:
        group = 0.35 if loose else 0.79
        if name == "Tips":
            group = 0.78
        distance = 0.0036 if loose else 0.00252
    if style["style"] in ("waves", "straight"):
        group = 0.58 if loose else 0.87
        distance *= 0.46
    modifier(
        obj,
        groups[CLUMP],
        {
            "Factor": group,
            "Shape": 0.52,
            "Tip Spread": 0.00029 if textured else 0.0009,
            "Existing Guide Map": False,
        },
    )
    modifier(
        obj,
        groups[NOISE],
        {
            "Distance": distance,
            "Scale": 32.0,
            "Scale along Curve": 1.55,
            "Offset per Curve": 0.8,
            "Cumulative Offset": False,
            "Seed": style["noise"],
        },
    )
    obj.update_tag()
    return obj


def hair_material():
    mat = bpy.data.materials.new("Black hair")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bs = nodes.new("ShaderNodeBsdfHairPrincipled")
    bs.parametrization = "COLOR"
    bs.inputs["Color"].default_value = (0.013, 0.011, 0.010, 1)
    for name, value in [
        ("Roughness", 0.298),
        ("Radial Roughness", 0.40),
        ("Random Roughness", 0.18),
    ]:
        bs.inputs[name].default_value = value
    mat.node_tree.links.new(bs.outputs[0], nodes["Material Output"].inputs[0])
    return mat


def boundary(a, raised):
    if style["style"] in ("waves", "straight"):
        return np.interp(abs((a + pi) % tau - pi), *style["line"])
    if style["style"] == "fringe":
        return low_hairline(a, style["line"])
    base = hairline(a, style["line"])
    if not raised:
        return base
    # 額は出したまま、耳の前を細く残す。後ろは耳輪の後端から首へ向けて刈り上げる。
    a = (a + pi) % tau - pi
    t = np.clip((0.97 - abs(a)) / 0.37, 0, 1)
    base += np.interp(abs(a), *style["trim"])
    return base + t * t * (3 - 2 * t) * (
        0.223 + 0.044 * np.cos(6 * a) - 0.046 * np.sin(4 * a)
    )


def grow(raised=False):
    skin = bpy.data.objects["Skin"].data
    hull = BVHTree.FromPolygons(
        [(v.co.x, v.co.z, -v.co.y) for v in skin.vertices],
        [tuple(f.vertices) for f in skin.polygons],
    )
    rng = np.random.default_rng(style["seed"])
    mat = hair_material()
    groups = assets()
    t = np.linspace(0, 1, 13)[None, :, None]

    def smooth(x):
        s = np.clip(x, 0, 1)
        return s * s * (3 - 2 * s)

    angles = np.linspace(-pi, pi, 8193)
    border = np.array([boundary(a, raised) for a in angles])

    def outline(a):
        return np.interp((a + pi) % tau - pi, angles, border)

    def normalized(v):
        return v / np.linalg.norm(v, axis=-1, keepdims=True)

    def project(directions):
        p = np.array([hull.ray_cast(ORIGIN, n)[0] for n in directions.reshape(-1, 3)])
        return p.reshape(directions.shape)

    def neckline():
        # 首のくびれは頭の中心から死角になる。水平に交点を取り直し、元の仰角の内側だけに植える。
        locks, count = (2900 if raised else 4200), 5
        az = rng.uniform(1.88, tau - 1.88, locks * 3)
        y = rng.uniform(1.493 if raised else 1.465, 1.565, len(az))

        def horizontal(angle, h):
            direction = np.stack(
                [np.sin(angle), np.zeros_like(angle), np.cos(angle)], axis=-1
            )
            points = np.array(
                [
                    hull.ray_cast(np.array([0, v, 0.036]) + 0.22 * n, -n)[0]
                    if raised
                    else hull.ray_cast((0, v, 0.036), n)[0]
                    for n, v in zip(direction.reshape(-1, 3), h.ravel(), strict=True)
                ]
            )
            return points.reshape(direction.shape), direction

        p, _ = horizontal(az, y)
        distance = np.hypot(p[:, 0], p[:, 2] - 0.036)
        margin = np.arctan2(y - 1.606, distance) - outline(az)
        keep = np.flatnonzero((margin >= 0.004) & (p[:, 2] < 0.022))[:locks]
        locks = len(keep)
        a = az[keep, None, None]
        first = y[keep, None, None]
        fall = np.minimum(
            (first - 1.469) * 0.52, rng.uniform(0.013, 0.034, first.shape)
        )
        if raised:
            # 下へ長く流すと黒い帯になるため、耳の後ろは根元から数 mm だけ伸ばす。
            fall = np.minimum(0.007 + 0.005 * smooth((first - 1.525) / 0.036), fall)
        if style["style"] == "fringe":
            fall = np.minimum(style["fall"], fall)
        height = first - fall * t
        turn = rng.normal(0, 0.046, first.shape)
        p, n = horizontal((a + turn * t)[:, :, 0], height[:, :, 0])
        p += n * (-0.00018 + 0.0028 * np.sin(2.56 * t))
        radii = rng.normal(0, 0.0011, (locks, count, 1, 1))
        paths = (
            p[:, None]
            + radii
            * np.concatenate([np.cos(a), np.zeros_like(a), -np.sin(a)], axis=-1)[
                :, None
            ]
        )
        paths[:, :, :, 1] += rng.normal(0, 0.0018, (locks, count, 1)) * t[:, :, 0]
        # 同じガイドの子毛も、従来の生え際の外には植えない。
        x, y, z = (paths[:, :, 0] - np.array(ORIGIN)).transpose(2, 0, 1)
        border = outline(np.arctan2(x, z))
        outside = np.arctan2(y, np.hypot(x, z)) < border
        paths[:, :, 0] = np.where(outside[:, :, None], p[:, 0:1], paths[:, :, 0])
        density = 0.36 + 0.48 * smooth(margin[keep] / 0.094)
        if raised:
            density *= 0.28 + 0.72 * smooth((first[:, 0, 0] - 1.504) / 0.068)
        if style["style"] == "fringe":
            density *= 0.27 + 0.5 * smooth((first[:, 0, 0] - 1.496) / 0.059)
        return strands("Nape", paths, mat, groups, density)

    def layer(name, locks, count, loose=False):
        # 球面上で一様に候補を採り、生え際より上の根だけを使う。
        angles = rng.uniform(-pi, pi, locks * 4)
        lat = np.arcsin(rng.uniform(-1, 1, locks * 4))
        keep = np.flatnonzero(lat >= outline(angles))[:locks]
        a, b = angles[keep, None, None], lat[keep, None, None]

        def noise():
            return rng.normal(0, 1, a.shape)

        n = np.concatenate(
            [np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], axis=2
        )
        root = project(n)
        # 本人の右寄りで分ける。額は一度上へ起こし、頭頂から流れる束は前へ。
        part = np.tanh((root[:, :, :1] - style["part"]) / 0.006)
        forehead = smooth((np.cos(a) - 0.48) / 0.33) * smooth((1.22 - b) / 0.4)
        top = smooth((b - 0.38) / 0.79)
        temple = 1 - forehead
        side = smooth((np.abs(np.sin(a)) - 0.58) / 0.37)
        nape = smooth((-b - 0.38) / 0.43)
        fade = 1 - 0.55 * side * (1 - top)
        fade *= 1 - 0.57 * smooth((np.abs(root[:, :, :1]) - 0.012) / 0.044) * forehead
        short = smooth((b - outline(a) + 0.018) / 0.55)
        swirl = np.sin(a - 0.35) * 0.21
        dx = part * (0.37 * forehead + 0.44 * top) + swirl * temple + 0.08 * noise()
        dy = forehead * (1.32 - 1.81 * top) - temple * 0.81 + 0.10 * noise()
        dz = top * 0.91 - 0.14 * temple - 0.25 * forehead * (1 - top) + 0.07 * noise()
        flow = np.concatenate([dx, dy, dz], axis=-1)
        tangent = normalized(flow - n * (flow * n).sum(axis=2, keepdims=True))
        length = (0.058 + 0.34 * short + 0.11 * forehead + 0.12 * top) * np.clip(
            0.98 + 0.17 * noise(), 0.56, 1.34
        )
        lift = (0.001 + 0.007 * short + 0.007 * forehead + 0.008 * top) * np.clip(
            0.95 + 0.18 * noise(), 0.51, 1.32
        )
        lift *= fade
        length *= fade
        length *= 1 - 0.37 * forehead * (1 - top)
        length *= 1 - 0.78 * nape
        lift *= 1 - 0.59 * nape
        if raised:
            length *= 1 - 0.26 * forehead
            length *= 1 - 0.58 * nape
            length *= 1 - 0.6 * side * smooth((1.647 - root[:, :, 1:2]) / 0.058)
            lift *= 1 - 0.4 * side
            lift *= 1 - 0.60 * nape
            lift *= 1 - 0.18 * top
        if loose:
            lift *= 1.34
            length *= 0.83
        # 分け目寄りの粗い束は斜めに立て、輪郭にそろいすぎない毛先を残す。
        crest = (
            forehead
            * smooth((b - 0.22) / 0.44)
            * smooth((0.052 - np.abs(root[:, :, :1] + 0.012)) / 0.03)
        )
        bend = np.concatenate([part * 0.11, forehead * -0.18, top * 0.15], axis=2)
        normals = normalized(n + tangent * length * t + bend * length * t * t)
        # 耳輪や首ではレイの当たる面が急に変わる。ガイドの長さをそこで制限する。
        surface = project(normals)
        # 首の下へ伸びる束は根元の高さで長さを制限し、立ち上げる束はこめかみに寝かせる。
        fall = np.maximum(0, root[:, :, 1:2] - surface[:, :, 1:2])
        span = np.maximum(0.001, root[:, :, 1:2] - 1.485) * 0.37
        follow = 1 - nape + nape * np.minimum(1, span / np.maximum(fall, 1e-5))
        surface = root + (surface - root) * follow
        step = np.diff(surface, axis=1)
        step *= np.minimum(
            1, 0.008 / np.maximum(np.linalg.norm(step, axis=2, keepdims=True), 1e-7)
        )
        surface = np.concatenate([root, root + np.cumsum(step, axis=1)], axis=1)
        height = lift * np.sin(t * (2.68 - 0.65 * forehead - 0.27 * top))
        guide = surface + normals * height
        if style["style"] in ("waves", "straight"):
            # 従来の立ち上げる短い前髪は使わない。分け目から外側へ倒す。
            guide[:, :, 0:1] += part * forehead * 0.012 * t
            guide[:, :, 1:2] -= 0.018 * forehead * t * t
            guide[:, :, 1:2] -= temple * 0.018 * t
            crest *= 0
        elif style["style"] == "fringe":
            # 頭頂は寝かせつつ束に沿って高さを変え、額の上では表層の前髪に道を空ける。
            wave = np.sin(159 * root[:, :, 0:1] + 85 * root[:, :, 2:3])
            guide[:, :, 1:2] += (
                style["lift"] * top * (1 + 0.32 * wave + 0.22 * noise()) * t
            )
            guide[:, :, 0:1] += part * (top * 0.002 + side * 0.003) * t
            guide[:, :, 2:3] += 0.003 * wave * top * t * t
            guide[:, :, 1:2] -= forehead * (1 - top) * 0.030 * t
            guide[:, :, 2:3] += forehead * 0.009 * t
            guide[:, :, 0:1] += forehead * part * 0.012 * t
            # 分け目から一度ふくらみ、外周では頭の丸みに沿って毛先を下げる。
            guide[:, :, 1:2] -= (0.004 * side + 0.005 * forehead) * t * t
            crest *= 0
        else:
            guide[:, :, 1:2] += forehead * (1 - top) * 0.016 * t
        guide[:, :, 0:1] += part * top * 0.0017 * t * t
        guide[:, :, 2:3] += forehead * top * 0.008 * t * t
        tip = np.clip(noise(), -0.8, 1.8)
        if raised:
            # 前髪を立ち上げたあと、先端は横へ流して頭頂へ戻す。
            guide[:, :, 0:1] += forehead * 0.008 * t * t
            guide[:, :, 1:2] -= forehead * (0.009 + 0.003 * tip) * t**3
            guide[:, :, 2:3] -= forehead * 0.005 * t**3
            # 隣り合うガイドの頂点を同じ方向へ傾け、束ごとに稜線を崩す。
            ridge = np.sin(
                214 * root[:, :, :1] + 137 * root[:, :, 2:3] + 0.58 * noise()
            )
            tuft = smooth((b - 0.47) / 0.74) * (1 - side * 0.33)
            guide[:, :, 1:2] += tuft * (0.003 + 0.005 * ridge + 0.002 * tip) * t**1.6
            guide[:, :, 0:1] += tuft * (0.006 * ridge + 0.003 * tip) * t * t
            guide[:, :, 2:3] += tuft * (0.004 + 0.006 * ridge) * t * t
            crest *= 0.43
        guide[:, :, 1:2] += crest * (0.008 + 0.004 * tip) * t * t
        guide[:, :, 2:3] += crest * (0.008 + 0.005 * noise()) * t * t
        guide[:, :, 0:1] += crest * (0.013 + 0.004 * noise()) * t * t
        # 同じガイドに近い根を集める。境界を越えた点は内側へ折り返す。
        sizes = (locks, count, 1)
        angle = a + rng.normal(0, 0.018, sizes)
        base = b + rng.normal(0, 0.015, sizes)
        base = np.clip(np.maximum(base, outline(angle)), -pi / 2, pi / 2)
        angle[:, 0] = a[:, 0]
        base[:, 0] = b[:, 0]
        roots = np.concatenate(
            [np.sin(angle) * np.cos(base), np.sin(base), np.cos(angle) * np.cos(base)],
            axis=2,
        )
        offset = project(roots) - root
        # 同じ角度でも耳と頭皮が隣り合う。遠くへまたいだ毛だけをガイドへ寄せる。
        offset = np.where(
            np.linalg.norm(offset, axis=2, keepdims=True) > 0.006, 0, offset
        )
        tips = rng.normal(0, 0.0023, (locks, count, 3))
        tips *= fade * (1 - 0.45 * nape)
        tips[:, 0] = 0
        paths = (
            guide[:, None]
            + offset[:, :, None] * (1 - t * 0.51)
            + tips[:, :, None] * t * t
        )
        paths -= normals[:, None] * 0.00021 * (1 - t) ** 4
        # 保つのは生え際の範囲。輪郭ぎりぎりの産毛は細くし、太い束の根をそろえない。
        edge_dist = b - outline(a)
        density = (0.18 + 0.82 * smooth(edge_dist / 0.192)) * (
            0.98 - 0.24 * side * (1 - top)
        )
        if raised:
            density *= 1 - 0.76 * nape
            # 耳の上では短い毛に切り替えていく。幅を残して長い部分との境目を散らす。
            density *= 1 - 0.46 * side * smooth((1.637 - root[:, :, 1:2]) / 0.052)
        return strands(name, paths, mat, groups, density, loose, textured=raised)

    def sweep():
        # 分け目から右へ流す表層。額に沿う前半と頭皮から離れる後半を分ける。
        locks, count = 520, 6
        a = rng.uniform(-0.82, 0.25, (locks, 1, 1))
        b = rng.uniform(0.64 if raised else 0.52, 1.13, (locks, 1, 1))
        normals = np.concatenate(
            [np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], axis=2
        )
        base = project(normals)
        dx = rng.uniform(0.022, 0.053, a.shape)
        endx = np.clip(base[:, :, :1] + dx, -0.034, 0.068)
        endy = (
            1.669
            + rng.normal(0, 0.009, a.shape)
            - 0.035 * (endx / 0.07) ** 2
            + 0.009 * np.sin(244 * endx)
        )
        if raised:
            endy -= 0.003 + 0.008 * np.sin(175 * endx)
        endz = 0.150 - 0.039 * (endx / 0.07) ** 2 + rng.normal(0, 0.008, a.shape)
        if raised:
            endz -= 0.003 + 0.006 * np.cos(196 * endx)
        point = np.concatenate([endx, endy, endz], axis=2)
        arc = base + normals * 0.017
        arc[:, :, 1:2] = np.maximum(arc[:, :, 1:2], 1.675) + 0.007
        crest = 0.49 * (base + point)
        crest[:, :, 1:2] = (
            1.688 - 0.023 * (endx / 0.07) ** 2 + rng.normal(0, 0.01, a.shape)
        )
        crest[:, :, 2:3] = endz - 0.013
        path = (
            base * (1 - t) ** 3
            + 3 * arc * (1 - t) ** 2 * t
            + 3 * crest * (1 - t) * t * t
            + point * t**3
        )
        jitter = rng.normal(0, 0.0024, (locks, count, 1, 3))
        ends = rng.normal(0, 0.004, (locks, count, 1, 3))
        paths = path[:, None] + jitter * (1 - t) + ends * t * t
        # 根元は毛束ごとにずらした点を頭皮の上に投影し直す。
        paths[:, :, 0] = project(normalized(paths[:, :, 0] - np.array(ORIGIN)))
        return strands(
            "Fringe", paths, mat, groups, np.full(locks, 0.67), textured=raised
        )

    def bangs():
        # 額を通る束は頭皮に沿う部分と垂れる部分に分け、毛先が目の上に来る長さを指定する。
        locks, count = 1450, 7
        az = rng.uniform(-0.88, 0.88, (locks, 1, 1))
        lat = rng.uniform(0.48, 1.16, az.shape)
        lat = np.maximum(lat, outline(az) + 0.06)
        n = np.concatenate(
            [np.sin(az) * np.cos(lat), np.sin(lat), np.cos(az) * np.cos(lat)], axis=2
        )
        start = project(n)
        part = np.tanh((start[:, :, :1] - style["part"]) / 0.009)
        tip_x = np.clip(
            start[:, :, :1] + style["sweep"] * part + rng.normal(0, 0.011, az.shape),
            -0.071,
            0.071,
        )
        # 先の分かれた細い束が眉の上まで流れるように、左右にずれた谷を作る。
        tip_x += 0.0024 * np.sin(355 * tip_x)
        tip_y = np.interp(tip_x * 1000, *style["ends"]) * 0.001 + rng.normal(
            0, 0.006, az.shape
        )
        tip_y += 0.004 * np.sin(265 * tip_x)
        tip_z = 0.150 - 0.044 * (tip_x / 0.073) ** 2 + rng.normal(0, 0.004, az.shape)
        end = np.concatenate([tip_x, tip_y, tip_z], axis=-1)
        crest = start + n * 0.023
        crest[:, :, 1:2] += 0.016
        lip = end.copy()
        lip[:, :, 1:2] += 0.033
        lip[:, :, 2:] += 0.017
        lip[:, :, :1] -= 1.05 * style["sweep"] * part
        path = (
            (1 - t) ** 3 * start
            + 3 * t * (1 - t) ** 2 * crest
            + 3 * t * t * (1 - t) * lip
            + t**3 * end
        )
        paths = (
            path[:, None]
            + rng.normal(0, 0.0017, (locks, count, 1, 3)) * (1 - t)
            + rng.normal(0, 0.003, (locks, count, 1, 3)) * t * t
        )
        paths[:, :, 0] = project(normalized(paths[:, :, 0] - np.array(ORIGIN)))
        return strands(
            "Fringe",
            paths,
            mat,
            groups,
            np.full(locks, style["density"]),
            textured=True,
        )

    def hairline_strands():
        # 板の根元を一列にそろえず、生え際の内側から額へ細い毛を下ろす。
        locks, count = 428, 6
        a = rng.uniform(-0.92, 0.97, (locks, 1, 1))
        split = np.tanh((a + 0.29) / 0.21)
        spread = rng.normal(0, 0.011, (locks, count, 1))
        start = a + spread
        end = start + split * rng.uniform(0.075, 0.39, (locks, 1, 1))
        lat = outline(start) + rng.uniform(0.17, 0.39, (locks, 1, 1))
        drop = rng.uniform(-0.019, 0.098, (locks, 1, 1)) + 0.021 * np.sin(31 * a)
        tip = outline(end) - drop + rng.normal(0, 0.009, spread.shape)
        az = start[:, :, None] + (end - start)[:, :, None] * t
        slope = lat[:, :, None] + (tip - lat)[:, :, None] * t
        normal = np.concatenate(
            [np.sin(az) * np.cos(slope), np.sin(slope), np.cos(az) * np.cos(slope)],
            axis=3,
        )
        rise = rng.uniform(0.0028, 0.008, (locks, 1, 1, 1))
        paths = project(normal) + normal * rise * np.sin(2.55 * t)
        strands(
            "Hairline", paths, mat, groups, np.full(locks, 0.72), True, textured=True
        )

    def peaks():
        # 表面をなぞる下毛と別に、頭頂と前髪を大きく分けた束を作る。
        # 分け目寄りは上へ、額寄りでは前に倒れる。先端付近で束を絞る。
        locks, count = 276, 27
        a = rng.uniform(-1.15, 0.83, (locks, 1, 1))
        b = rng.uniform(0.73, 1.56, a.shape)
        n = np.concatenate(
            [np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], axis=2
        )
        base = project(n)
        x, y, z = np.split(base, 3, axis=2)
        part = np.tanh((x + 0.030) / 0.012)
        front = smooth((z - 0.077) / 0.059)
        dx = part * rng.uniform(0.012, 0.032, a.shape)
        dz = rng.uniform(0.011, 0.042, a.shape)
        dy = rng.uniform(0.007, 0.023, a.shape)
        endx = np.clip(x + dx, -0.080, 0.080)
        endz = np.minimum(0.166 - 0.031 * (endx / 0.08) ** 2, z + dz)
        endy = np.minimum(1.713 - 0.024 * (endx / 0.08) ** 2, y + dy) - 0.02 * front
        endy -= 0.021 * smooth((-x - 0.026) / 0.027)
        endy += rng.normal(0, 0.004, a.shape)
        tip = np.concatenate([endx, endy, endz], axis=2)
        high = base + 0.016 * n
        high[:, :, 1:2] += 0.010
        crest = tip.copy()
        crest[:, :, 0:1] -= dx * 0.48
        crest[:, :, 2:3] -= dz * 0.33
        crest[:, :, 1:2] += front * 0.018 - 0.008 * (1 - front)
        path = (
            base * (1 - t) ** 3
            + 3 * high * t * (1 - t) ** 2
            + 3 * crest * (1 - t) * t**2
            + tip * t**3
        )
        spread = rng.normal(0, 0.0036, (locks, count, 1, 3))
        ends = rng.normal(0, 0.0015, (locks, count, 1, 3))
        paths = path[:, None] + spread * (1 - t * t) + ends * t * t
        paths[:, :, 0] = project(normalized(paths[:, :, 0] - np.array(ORIGIN)))
        return strands("Tips", paths, mat, groups, np.full(locks, 0.93), textured=True)

    layer("Crop", 10400, 8)
    if style["style"] in ("waves", "straight"):
        if style["style"] == "straight":
            from study.straight import grow as drape
        else:
            from study.waves import grow as drape

        def collect(name, paths, density, loose):
            strands(name, paths, mat, groups, density, loose, textured=True)

        drape(style, rng, project, collect)
        return
    neckline()
    layer("Flyaway", 720, 3, True)
    if style["style"] == "fringe":
        bangs()
    else:
        sweep()
    if raised:
        peaks()
        if "Hairline" in style["cards"]:
            hairline_strands()
