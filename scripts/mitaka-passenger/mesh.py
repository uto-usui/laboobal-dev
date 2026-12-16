"""造形の計算は駅の座標系。Blender に渡す時だけ Z 上に変える。"""

from math import cos, sin, tau

import bpy
import numpy as np
from mathutils import Vector


def xyz(p):
    x, y, z = p
    return (x, -z, y)


def ease(x):
    x = min(max(x, 0), 1)
    return x * x * (3 - 2 * x)


def blend(a, b, f):
    f = min(1, max(0, f))
    return {a: 1 - f, b: f}


def rig_object(rig):
    data = bpy.data.armatures.new("Passenger")
    obj = bpy.data.objects.new("Passenger", data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, pos) in rig.items():
        bone = data.edit_bones.new(name)
        bone.head = xyz(pos)
        # 共通のローカル軸にそろえる。関節間の長さは子の原点から取る。
        bone.tail = bone.head + Vector((0, 0, 0.025))
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def texture(name, rgb):
    h, w, channels = rgb.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=channels == 4)
    im.colorspace_settings.name = "Non-Color"
    pixels = np.ones((h, w, 4), dtype=np.float32)
    pixels[:, :, :channels] = rgb
    im.pixels.foreach_set(pixels.ravel())
    im.pack()
    return im


def material(name, color, rough=0.62, normal=None, hair=None, vertex=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = rough

    def image(im):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = im
        return node

    if normal:
        n = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(image(normal).outputs["Color"], n.inputs["Color"])
        tree.links.new(n.outputs["Normal"], bs.inputs["Normal"])
    if hair:
        node = image(hair)
        tree.links.new(node.outputs["Alpha"], bs.inputs["Alpha"])
        tree.links.new(node.outputs["Color"], bs.inputs["Base Color"])
        mat.use_backface_culling = False
    if vertex:
        c = tree.nodes.new("ShaderNodeVertexColor")
        c.layer_name = "Color"
        tree.links.new(c.outputs["Color"], bs.inputs["Base Color"])
    return mat


class Surface:
    def __init__(self):
        self.stitches = []
        self.v, self.f, self.w, self.uv, self.colors = [], [], [], [], []

    def add(self, p, w, uv=(0, 0), color=None):
        self.v.append(p)
        self.w.append(w)
        self.uv.append(uv)
        if color is not None:
            self.colors.append(color)
        return len(self.v) - 1

    def grid(self, cols, rows, fn, flip=False):
        start = len(self.v)
        for j in range(rows + 1):
            for i in range(cols + 1):
                fn(i / cols, j / rows)
                if i and j:
                    k = start + j * (cols + 1) + i
                    face = (k - cols - 2, k - cols - 1, k, k - 1)
                    self.f.append(face[::-1] if flip else face)

    def oval(self, c, r, w):
        def at(u, v):
            a, b = tau * u, (v - 0.5) * tau / 2
            self.add(
                np.array(c) + r * np.array([sin(a) * cos(b), sin(b), cos(a) * cos(b)]),
                w,
                (u, v),
            )

        self.grid(24, 14, at)

    def build(self, name, mat, arm=None):
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz(v) for v in self.v], self.stitches, self.f)
        data.update()
        mesh = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(mesh)
        data.materials.append(mat)
        for face in data.polygons:
            face.use_smooth = True
        uv = data.uv_layers.new()
        for loop in data.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]
        if self.colors:
            colors = data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
            for i, c in enumerate(self.colors):
                colors.data[i].color = (*c, 1)
        if arm:
            groups = {}
            for i, w in enumerate(self.w):
                ordered = sorted(
                    ((k, v) for k, v in w.items() if v > 0), key=lambda x: -x[1]
                )[:4]
                assert ordered and all(k in arm.data.bones for k, _ in ordered), w
                total = sum(v for _, v in ordered)
                for k, v in ordered:
                    if k not in groups:
                        groups[k] = mesh.vertex_groups.new(name=k)
                    groups[k].add([i], v / total, "REPLACE")
            mesh.parent = arm
            mesh.modifiers.new("Skin", "ARMATURE").object = arm
        return mesh


def relief(name, height, sx, sy):
    # 差分は UV のピクセル幅から実寸の勾配に戻す。
    dy, dx = np.gradient(height, sy / height.shape[0], sx / height.shape[1])
    n = np.stack([-dx, -dy, np.ones_like(dx)], axis=-1)
    return texture(name, 0.5 + 0.5 * n / np.linalg.norm(n, axis=-1, keepdims=True))
