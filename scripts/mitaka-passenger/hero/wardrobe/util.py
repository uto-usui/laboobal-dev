import sys, os

# 途中の計算と部品の置き場。SciPy と Pillow は同じ場所の pylib に入れる
WORK = os.path.abspath(os.environ.get('HERO_WORK', '.work/wardrobe'))
sys.path.append(WORK + '/pylib')
import bpy, numpy as np, math, os
from mathutils import Vector


def y2b(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def b2y(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def make(name, v_yup, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(y2b(v_yup).tolist(), [], [list(map(int, f)) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    return ob


def pts(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', a)
    return b2y(a.reshape(-1, 3))


def setpts(me, p):
    me.vertices.foreach_set('co', y2b(p).ravel())
    me.update()


def act(ob):
    bpy.context.view_layer.update()
    for o in [o for o in bpy.context.view_layer.objects if o]:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply_all(ob):
    act(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def ease(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def snap(path, views=((180, 'b'),), h=1.0, y=1.15, res=(900, 1000), hide=(), color=(0.42, 0.42, 0.33)):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    s = sc.display.shading
    s.light = 'STUDIO'
    s.color_type = 'OBJECT'
    s.show_cavity = True
    s.cavity_type = 'BOTH'
    s.show_shadows = True
    sc.display.shadow_focus = 0.3
    s.shadow_intensity = 0.5
    sc.display.light_direction = (-0.35, -0.45, 0.82)
    sc.render.resolution_x, sc.render.resolution_y = res
    cam = bpy.data.objects.get('Cam')
    if not cam:
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = h * max(1, res[0] / res[1]) if res[0] > res[1] else h
    files = []
    for o in sc.objects:
        o.hide_render = o.name in hide
    for a, tag in views:
        r = math.radians(a)
        d = np.array([math.sin(r), 0.0, math.cos(r)])
        cam.location = Vector(y2b(np.array([0, y, 0]) + d * 4))
        cam.rotation_euler = (math.pi / 2, 0, r)
        sc.render.filepath = f'{path}-{tag}.png'
        bpy.ops.render.render(write_still=True)
        files.append(sc.render.filepath)
    out = path + '.jpg'
    os.system('magick ' + ' '.join(files) + f' +append -quality 88 {out}')
    [os.remove(f) for f in files]
