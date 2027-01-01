"""部品を pack.mjs に渡す形（bin と json）で書き出す。"""

import json, os
from garment import *
from load import raw, JN

W = WORK
OUT = W + '/parts'
os.makedirs(OUT, exist_ok=True)


def old(names):
    ps, fs, ws, o = [], [], [], 0
    for n in names:
        d, idx, _ = raw(n)
        p = d['POSITION'][:, :3].astype(float)
        w = np.zeros((len(p), len(JN)))
        for k in range(4):
            w[np.arange(len(p)), d['JOINTS_0'][:, k].astype(int)] += d['WEIGHTS_0'][:, k]
        ps.append(p)
        fs.append(idx.astype(int) + o)
        ws.append(w)
        o += len(p)
    return np.concatenate(ps), np.concatenate(fs), np.concatenate(ws)


def limit(w):
    k = np.argsort(-w, 1)[:, :4]
    v = np.take_along_axis(w, k, 1)
    v[v < 0.004] = 0
    v /= v.sum(1, keepdims=True)
    return k, v


def normals(p, f):
    n = np.zeros_like(p)
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def split(p, n, f, uv, w, extra=None):
    """UV の切れ目で頂点を分ける。uv は (T,3,2)"""
    key = np.concatenate(
        [f.reshape(-1, 1).astype(np.int64), np.round(uv.reshape(-1, 2) * 1e6).astype(np.int64)], 1
    )
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = u[:, 0]
    out = dict(p=p[v], n=n[v], uv=uv.reshape(-1, 2)[first], w=w[v], f=inv.reshape(-1, 3))
    if extra is not None:
        out['c'] = extra[v]
    return out


def tangents(s):
    """焼き込みと同じ接線（mikktspace）。画面側で微分から作らせると、細長い三角形ごとに段が出る"""
    from util import y2b, b2y, make

    ob = make('Tan', s['p'], s['f'])
    me = ob.data
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    lay = me.uv_layers.new(name='UV')
    lay.data.foreach_set('uv', s['uv'][lv].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(y2b(s['n']).tolist())
    me.calc_tangents(uvmap='UV')
    t = np.empty(len(lv) * 3, np.float32)
    me.loops.foreach_get('tangent', t)
    g = np.empty(len(lv), np.float32)
    me.loops.foreach_get('bitangent_sign', g)
    out = np.zeros((len(s['p']), 3))
    np.add.at(out, lv, b2y(t.reshape(-1, 3).astype(float)))
    sg = np.zeros(len(out))
    np.add.at(sg, lv, g)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    bpy.data.objects.remove(ob)
    return np.concatenate([out, np.where(sg < 0, -1, 1)[:, None]], 1)


def write(name, material, s):
    assert np.isfinite(s['w']).all() and (s['w'].sum(1) > 0.5).all(), name
    j, w = limit(s['w'])
    uv = s['uv'].copy()
    uv[:, 1] = 1 - uv[:, 1]
    a = dict(
        POSITION=(s['p'], np.float32),
        NORMAL=(s['n'], np.float32),
        TEXCOORD_0=(uv, np.float32),
        JOINTS_0=(j, np.uint8),
        WEIGHTS_0=(w, np.float32),
        index=(s['f'], np.uint32),
    )
    a['TANGENT'] = (tangents(s), np.float32)
    if 'c' in s:
        a['COLOR_0'] = (s['c'], np.float32)
    for k, (v, t) in a.items():
        np.ascontiguousarray(v.astype(t)).tofile(f'{OUT}/{name}.{k}.bin')
    json.dump(
        dict(
            name=name,
            material=material,
            attrs=[k for k in a if k != 'index'],
            count=len(s['p']),
            tris=len(s['f']),
        ),
        open(f'{OUT}/{name}.json', 'w'),
    )
    print('>> part', name, len(s['p']), len(s['f']))
