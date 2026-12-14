"""Wspólne narzędzia do budowania modeli gry: bryły, rzeźbienie, zapis i podgląd.

Modele liczy się w układzie gry (x w prawo, y w górę); save() obraca je do układu Blendera.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TO_BLENDER = Matrix.Rotation(math.pi / 2, 4, 'X')
MATS = {}
bpy.ops.wm.read_factory_settings(use_empty=True)


def materials(colors, glow=()):
    """Kolory są tylko do podglądu; w grze o wyglądzie decyduje nazwa materiału."""
    for name, c in colors.items():
        m = MATS[name] = bpy.data.materials.new(name)
        m.use_nodes = True
        p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        p.inputs['Base Color'].default_value = (*c, 1)
        p.inputs['Roughness'].default_value = .8
        if name in glow:
            p.inputs['Emission Color'].default_value = (*c, 1)
            p.inputs['Emission Strength'].default_value = 3

# ---------- klocki
def make(name, verts, faces, mats=('rock',), idx=None, smooth=False, loc=(0, 0, 0), fix=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(MATS[m])
    for i, f in enumerate(me.polygons):
        f.use_smooth = smooth
        f.material_index = idx[i] if idx else 0
    me.validate()
    if fix:  # ujednolica kierunek ścian w bryłach składanych ręcznie
        b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    me.update()
    o = bpy.data.objects.new(name, me)
    o.location = loc
    bpy.context.collection.objects.link(o)
    return o


def ball(c, r, rot=(0, 0, 0), n=24):
    """Elipsoida jako (wierzchołki, ściany)."""
    M = Euler(rot).to_matrix()
    vs, fs = [], []
    for i in range(1, n // 2):
        a = math.pi * i / (n // 2)
        for j in range(n):
            b = math.tau * j / n
            vs.append(Vector(c) + M @ Vector((math.sin(a) * math.cos(b) * r[0], math.cos(a) * r[1], math.sin(a) * math.sin(b) * r[2])))
    top, bot = len(vs), len(vs) + 1
    vs += [Vector(c) + M @ Vector((0, r[1], 0)), Vector(c) - M @ Vector((0, r[1], 0))]
    rows = n // 2 - 1
    for j in range(n):
        k = (j + 1) % n
        fs.append((top, k, j))
        fs.append((bot, (rows - 1) * n + j, (rows - 1) * n + k))
        for i in range(rows - 1):
            fs.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    return vs, fs


def curve(pts, n):
    """Gładka krzywa przez punkty (Catmull-Rom)."""
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(n + 1):
        t = i / n * (len(P) - 3)
        k = min(int(t), len(P) - 4)
        t -= k
        a, b, c, d = P[k:k + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def tube(pts, radius, n=14, sides=10):
    """Rura wzdłuż krzywej; radius(0..1) daje grubość."""
    C = curve(pts, n)
    vs, fs = [], []
    side = None
    for i, p in enumerate(C):
        d = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized()
        if side is None:
            side = d.cross(Vector((0, 0, 1) if abs(d.z) < .8 else (1, 0, 0))).normalized()
        side = (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        r = max(radius(i / n), .004)
        vs += [p + (side * math.cos(math.tau * j / sides) + up * math.sin(math.tau * j / sides)) * r for j in range(sides)]
    for i in range(n):
        for j in range(sides):
            k = (j + 1) % sides
            fs.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
    fs.append(tuple(reversed(range(sides))))
    fs.append(tuple(n * sides + j for j in range(sides)))
    return vs, fs


def merge(parts):
    vs, fs = [], []
    for v, f in parts:
        k = len(vs)
        vs += v
        fs += [tuple(i + k for i in q) for q in f]
    return vs, fs


def apply(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me


def sculpt(name, add, cut=(), voxel=.07, keep=.3, smooth=6):
    """Zlewa bryły w jedną, wycina w niej otwory i wygładza."""
    o = make(name, *merge(add))
    m = o.modifiers.new('a', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    apply(o)
    for c in cut:
        k = make('cut', *c)
        m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = k
        apply(o)
        bpy.data.objects.remove(k)
    m = o.modifiers.new('c', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    m = o.modifiers.new('d', 'SMOOTH'); m.factor = .5; m.iterations = smooth
    m = o.modifiers.new('e', 'DECIMATE'); m.ratio = keep
    apply(o)
    for f in o.data.polygons:
        f.use_smooth = True
    o.data.materials.clear(); o.data.materials.append(MATS['rock'])
    return o


def box(a, b):
    v = [Vector((x, y, z)) for x in (a[0], b[0]) for y in (a[1], b[1]) for z in (a[2], b[2])]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def arc(a, r, y):
    return Vector((math.sin(a) * r, y, math.cos(a) * r))


# ---------- zapis i podgląd
def save(name, uv=False):
    for o in bpy.data.objects:
        o.data.transform(TO_BLENDER)
        o.location = TO_BLENDER @ o.location
    bpy.context.view_layer.update()
    path = os.path.join(HERE, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_texcoords=uv, export_apply=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    print('GOTOWE', name, 'trojkaty', tris, 'obiekty', len(bpy.data.objects), 'kB', os.path.getsize(path) // 1024)


def place(pivots):
    """Ustawia ruchome grupy na swoich miejscach (tylko w .blend i na podglądzie)."""
    for o in bpy.data.objects:
        o.location = TO_BLENDER @ Vector(pivots.get(o.name.split('_')[0], (0, 0, 0)))


def preview(name, target, shots):
    """Światło, kamera i plik .blend; rendery tylko, gdy po "--" podano folder."""
    sc = bpy.context.scene
    world = sc.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.25, .3, .5, 1); bg.inputs[1].default_value = .9
    for rot, e in (((.7, .3, -.4), 4), ((-1.2, .2, .4), 1.5)):
        s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.data.energy = e; s.rotation_euler = rot
        bpy.context.collection.objects.link(s)
    cam = sc.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    sc.render.resolution_x, sc.render.resolution_y = 1000, 800
    aim = TO_BLENDER @ Vector(target)

    def look(p):
        cam.location = TO_BLENDER @ Vector(p)
        cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()
    look(next(iter(shots.values())))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, name + '.blend'))
    if '--' in sys.argv:
        out = sys.argv[sys.argv.index('--') + 1]
        for n, p in shots.items():
            look(p)
            sc.render.filepath = os.path.join(out, f'{name}_{n}.png')
            bpy.ops.render.render(write_still=True)
