"""展開した主人公を Blender に読む（Blender 座標: x, -z, y）。"""

import json
import bpy, numpy as np
from pathlib import Path
from util import WORK

SRC = Path(WORK) / 'src'
MAN = json.loads((SRC / 'manifest.json').read_text())
T = {'Float32Array': np.float32, 'Uint32Array': np.uint32}


def arr(e):
    return np.fromfile(SRC / e['file'], dtype=T[e['type']])


def yup(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


JN = [j['name'] for j in MAN['joints']]


def raw(name):
    e = MAN['meshes'][name]
    d = {k: arr(v) for k, v in e['attrs'].items()}
    n = len(d['POSITION']) // 3
    return {k: v.reshape(n, -1) for k, v in d.items()}, arr(e['index']).reshape(-1, 3), e


def joint_pos():
    out = {}
    for j in MAN['joints']:
        m = np.array(j['ibm']).reshape(4, 4).T
        out[j['name']] = np.linalg.inv(m)[:3, 3]
    return out


def mesh(name, weld=True):
    d, idx, e = raw(name)
    me = bpy.data.meshes.new(name)
    me.from_pydata(yup(d['POSITION']).tolist(), [], idx.tolist())
    uv = me.uv_layers.new(name='UV')
    uv.data.foreach_set('uv', d['TEXCOORD_0'][idx.ravel()].astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for f in me.polygons:
        f.use_smooth = True
    for i, jn in enumerate(JN):
        sel = d['JOINTS_0'] == i
        w = (d['WEIGHTS_0'] * sel).sum(1)
        ids = np.nonzero(w > 0)[0]
        if len(ids):
            g = ob.vertex_groups.new(name=jn)
            for k in ids:
                g.add([int(k)], float(w[k]), 'REPLACE')
    return ob
