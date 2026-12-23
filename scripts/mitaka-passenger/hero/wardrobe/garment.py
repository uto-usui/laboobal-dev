"""服に共通の後処理: 縁のならし、低ポリ化、UV、焼き込み、縫い目の高さから法線への合成。"""

import sys, os

sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from util import *
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix, diags


def tris(me):
    me.calc_loop_triangles()
    a = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', a)
    return a.reshape(-1, 3)


def adjacency(n, f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1
    return A


def norm_rows(A):
    d = np.asarray(A.sum(1)).ravel()
    d[d == 0] = 1
    return diags(1 / d) @ A


def boundary(n, f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    k = np.sort(e, 1)
    u, inv, c = np.unique(k, axis=0, return_inverse=True, return_counts=True)
    b = e[c[inv.ravel()] == 1]
    return b


def smooth_edges(p, f, iters=60, reach=10, mask=None):
    n = len(p)
    b = boundary(n, f)
    bb = np.concatenate([b, b[:, ::-1]])
    B = norm_rows(coo_matrix((np.ones(len(bb)), (bb[:, 0], bb[:, 1])), shape=(n, n)).tocsr())
    on = np.zeros(n, bool)
    on[b.ravel()] = True
    q = p.copy()
    for _ in range(iters):
        for k in (0.5, -0.52):
            t = B @ q
            q[on] += k * (t[on] - q[on])
    d = q - p
    if mask is not None:
        d *= mask[:, None]
    A = norm_rows(adjacency(n, f))
    out = d.copy()
    for _ in range(reach):
        t = A @ out
        out = np.where(on[:, None], d, t * 0.93)
    return p + out


def laplace(p, f, w, iters):
    A = norm_rows(adjacency(len(p), f))
    b = np.zeros(len(p), bool)
    b[boundary(len(p), f).ravel()] = True
    w = np.where(b, 0, w)[:, None]
    for _ in range(iters):
        p = p + w * 0.5 * (A @ p - p)
    return p


def carry(src_p, src_f, vals, q):
    """高ポリ側の頂点の値を、いちばん近い面の重心座標で写す"""
    bv = BVHTree.FromPolygons(src_p.tolist(), src_f.tolist())
    out = np.empty((len(q), vals.shape[1]))
    for i, a in enumerate(q):
        co, no, k, d = bv.find_nearest(Vector(a))
        t = src_f[k]
        A, B, C = src_p[t]
        v0, v1, v2 = B - A, C - A, np.array(co) - A
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01 or 1e-12
        v = (d11 * d20 - d01 * d21) / den
        w = (d00 * d21 - d01 * d20) / den
        out[i] = vals[t[0]] * (1 - v - w) + vals[t[1]] * v + vals[t[2]] * w
    return out


def raster(uv, vals, size):
    """UV の上に頂点の値を塗る。uv: (T,3,2), vals: (T,3,K)"""
    K = vals.shape[2]
    img = np.zeros((size, size, K), np.float32)
    hit = np.zeros((size, size), bool)
    P = uv * size - 0.5
    P = P.copy()
    for t in range(len(P)):
        a, b, c = P[t]
        lo = np.maximum(np.floor(P[t].min(0)).astype(int), 0)
        hi = np.minimum(np.ceil(P[t].max(0)).astype(int), size - 1)
        if (hi < lo).any():
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        w2 = 1 - w0 - w1
        m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        y, x = Y[m], X[m]
        img[y, x] = w0[m][:, None] * vals[t, 0] + w1[m][:, None] * vals[t, 1] + w2[m][:, None] * vals[t, 2]
        hit[y, x] = True
    return img, hit


def spread(img, hit, steps=10):
    img, hit = img.copy(), hit.copy()
    for _ in range(steps):
        s = np.zeros_like(img)
        c = np.zeros(hit.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            r = np.roll(hit, (dy, dx), (0, 1))
            s += np.roll(img, (dy, dx), (0, 1)) * r[..., None]
            c += r
        new = (~hit) & (c > 0)
        img[new] = s[new] / c[new][:, None]
        hit |= new
    return img


def unwrap(ob, seam, margin=0.004):
    """seam(面の番号 a, b) が真の辺で切って開く"""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        e.seam = bool(len(e.link_faces) == 2 and seam(e.link_faces[0].index, e.link_faces[1].index))
    bm.to_mesh(me)
    bm.free()
    if not me.uv_layers:
        me.uv_layers.new(name='UV')
    act(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=12, margin=0.001)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def vnormals(me):
    """焼き込みと同じ頂点法線。書き出しでも同じ値を使わないと、面ごとの段が出る"""
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('normal', a)
    return b2y(a.reshape(-1, 3))


def set_normals(low, highs, rounds=14):
    """減らした面の法線は 1 枚ごとに揺れる。元の面の法線をならして写し、焼き込みと書き出しの両方で使う"""
    P, F, N, o = [], [], [], 0
    for h in highs:
        p, f, n = pts(h.data), tris(h.data), vnormals(h.data)
        A = norm_rows(adjacency(len(p), f))
        for _ in range(rounds):
            n = A @ n
        P.append(p)
        F.append(f + o)
        N.append(n)
        o += len(p)
    n = carry(np.concatenate(P), np.concatenate(F), np.concatenate(N), pts(low.data))
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    old = vnormals(low.data)
    bad = (n * old).sum(1) < 0.5
    n[bad] = old[bad]
    low.data.normals_split_custom_set_from_vertices(y2b(n).tolist())
    low.data.update()
    return n


def uvs(me):
    a = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get('uv', a)
    return a.reshape(-1, 2)


def cycles():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
    return sc


def bake(low, highs, kind, size, samples, path, extrude=0.006, distance=0.02):
    sc = cycles()
    sc.cycles.samples = samples
    im = bpy.data.images.new('b_' + kind, size, size, float_buffer=True, is_data=True)
    mt = bpy.data.materials.new('b')
    mt.use_nodes = True
    nt = mt.node_tree
    nd = nt.nodes.new('ShaderNodeTexImage')
    nd.image = im
    nt.nodes.active = nd
    low.data.materials.clear()
    low.data.materials.append(mt)
    for o in [o for o in bpy.context.view_layer.objects if o]:
        o.select_set(False)
    for h in highs:
        h.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(
        type=kind,
        use_selected_to_active=True,
        cage_extrusion=extrude,
        max_ray_distance=distance,
        margin=0 if kind != 'NORMAL' else 12,
        use_clear=True,
        normal_space='TANGENT',
    )
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(size, size, 4)[..., :3].copy()


def height_normal(base, h, texel):
    """高さ h（m）を UV の向きの法線に直して、焼いた法線に重ねる。texel は 1 画素の長さ（m）"""
    gy, gx = np.gradient(h)
    n = base * 2 - 1
    n = np.stack(
        [
            n[..., 0] / np.maximum(n[..., 2], 0.15) - gx / texel,
            n[..., 1] / np.maximum(n[..., 2], 0.15) - gy / texel,
            np.ones_like(h),
        ],
        -1,
    )
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def noise3(p, scale, seed=0):
    r = np.random.default_rng(seed)
    g = r.random((32, 32, 32))
    q = p / scale + 100
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                o = o + g[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * (
                    f[..., 0] if a else 1 - f[..., 0]
                ) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return o * 2 - 1


def save(path, a, srgb=False):
    from PIL import Image

    a = np.clip(a, 0, 1)
    if srgb:
        a = np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
    Image.fromarray((a[::-1] * 255 + 0.5).astype(np.uint8)).save(path)
