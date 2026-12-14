"""Concept art Malgora: trzy kierunki do wyboru, tuszem na pergaminie. To szkic, nie model do gry.

blender.exe --background --factory-startup --python modele/koncepty/malgor_tusz.py
Układ gry: x w prawo, y w górę, z do przodu (w stronę widza).
"""
import math
import os
import random
import re
import sys

HERE_K = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE_K, '..'))
from klocki import *

scene = bpy.context.scene
INK = (.012, .008, .016)
R = random.Random(5)
TAU = math.tau
# materiał tuszu jest wspólny ze szkicem maga
exec(re.search(r"def ink\(.*?\n\n\n", open(os.path.join(HERE_K, 'mag_tusz.py'), encoding='utf-8').read(), re.S).group(0))

for k, c in {'skora': (.20, .085, .27), 'ciemny': (.060, .032, .085), 'kosc': (.82, .74, .58), 'stara': (.56, .46, .34), 'zloto': (.74, .45, .12), 'szata': (.075, .035, .075), 'krew': (.36, .03, .045), 'podszewka': (.42, .04, .06)}.items():
    ink(k, c)
for k, c in {'line': INK, 'tusz': INK, 'zar': (1, .16, .05), 'zarJ': (1, .70, .30), 'krysztal': (.30, .88, .95), 'krysztalJ': (.85, 1, 1), 'gardlo': (.16, .008, .02), 'slonce': (.40, .05, .05), 'deco': (.48, .35, .19)}.items():
    ink(k, c, flat=True)
MATS['line'].use_backface_culling = MATS['line'].use_backface_culling_shadow = True   # kontur nie rzuca cienia
MATS['rock'] = MATS['skora']


def outline(o, t):
    o.data.materials.append(MATS['line'])
    m = o.modifiers.new('kontur', 'SOLIDIFY')
    m.thickness = t; m.offset = 1; m.use_flip_normals = True; m.material_offset = 1; m.use_rim = False
    return o


def part(shapes, mat, t=.045, smooth=True):
    o = make(f'p_{mat}', *merge(shapes), mats=(mat,), smooth=smooth, fix=True)
    o.data.transform(TO_BLENDER)
    return outline(o, t) if t else o


def solid(o, mat, t=.045):
    """Rzeźba z sculpt() dostaje tusz i kontur."""
    o.data.transform(TO_BLENDER); o.data.materials.clear(); o.data.materials.append(MATS[mat])
    return outline(o, t)


def spike(r, p=.8):
    return lambda t: r * (1 - t) ** p + .004


def horn(pts, r, mat='kosc', rings=12, n=40):
    part([tube(pts, lambda t: r * (1 - t) ** .72 * (1 + .13 * abs(math.sin(t * math.pi * rings))) + .006, n, 12)], mat)


def band(pts, r, a, b, mat='zloto'):
    """Złota obręcz na rogu między a i b (0..1)."""
    C = curve(pts, 40)
    part([tube(C[int(a * 40):int(b * 40) + 1], lambda t: r * (1 - (a + b) / 2) ** .72 * 1.22, 4, 14)], mat)


def blade(pts, w, thin=.16, n=14, start=.55):
    """Płaskie pióro albo strzęp: szerokie w kadrze, cienkie w głąb."""
    C = curve(pts, n)
    vs, fs = [], []
    for i, p in enumerate(C):
        t = i / n
        d = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized()
        s = d.cross(Vector((0, .12, 1))).normalized(); o = d.cross(s)
        r = w * min(1, start + t * 1.6) * (1 - t ** 2.2) ** .9 + .004
        vs += [p + s * r, p + o * r * thin, p - s * r, p - o * r * thin]
    for i in range(n):
        for k in range(4):
            q = (k + 1) % 4
            fs.append((i * 4 + k, i * 4 + q, (i + 1) * 4 + q, (i + 1) * 4 + k))
    return vs, fs + [(0, 1, 2, 3), tuple(n * 4 + k for k in range(4))]


def shell(fn, nu, nv, th, keep=lambda u, v: True):
    """Płat o grubości th; keep mówi, które pola zostają (można wyciąć oczy)."""
    W, q = nu + 1, (nu + 1) * (nv + 1)
    P = [[fn(i / nu, j / nv) for i in range(W)] for j in range(nv + 1)]
    top, bot = [], []
    for j in range(nv + 1):
        for i in range(W):
            a = P[j][min(i + 1, nu)] - P[j][max(i - 1, 0)]; b = P[min(j + 1, nv)][i] - P[max(j - 1, 0)][i]
            m = a.cross(b); m = m.normalized() if m.length > 1e-9 else Vector((0, 0, 1))
            top.append(P[j][i]); bot.append(P[j][i] + m * th)
    cells = {(i, j) for j in range(nv) for i in range(nu) if keep((i + .5) / nu, (j + .5) / nv)}
    fs = []
    for i, j in cells:
        a, b, c, d = j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i
        fs += [(a, b, c, d), (q + d, q + c, q + b, q + a)]
        for (x, y), (e, f) in (((0, -1), (b, a)), ((0, 1), (d, c)), ((-1, 0), (a, d)), ((1, 0), (c, b))):
            if (i + x, j + y) not in cells:
                fs.append((e, f, q + f, q + e))
    return top + bot, fs


def moved(shape, M):
    return [M @ Vector(v) for v in shape[0]], shape[1]


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Scale(s, 4)


def mini_mask(M, horns=True, mat='kosc'):
    """Maska pożartego maga, taka jak na posągach wokół areny."""
    f = lambda u, v: Vector((math.sin((u - .5) * 2.5) * (.62 - .34 * v ** 2.2), .95 - 1.95 * v, math.cos((u - .5) * 2.5) * .42 + .13 * math.exp(-((u - .5) / .06) ** 2) * math.sin(math.pi * min(1, v * 1.2))))
    part([moved(shell(f, 22, 22, -.06), M)], mat, .03)
    for s in (-1, 1):
        part([moved(ball((s * .25, .12, .42), (.17, .07, .06), (0, 0, s * .35), 12), M)], 'tusz', 0)
        part([moved(tube([(s * .27, -.05, .46), (s * .29, -.35, .40), (s * .25, -.62, .34)], lambda t: .035 * (1 - t) + .004, 6, 5), M)], 'krew', 0)
        if horns:
            part([moved(tube([(s * .38, .8, .15), (s * .75, 1.15, .1), (s * .78, 1.7, .1)], spike(.13), 9, 7), M)], mat, .03)


def crystal(p, h, rz=0):
    vs = [Vector((0, h, 0))] + [Vector((math.cos(TAU * i / 6) * h * .36, h * .1, math.sin(TAU * i / 6) * h * .36)) for i in range(6)] + [Vector((0, -h * .8, 0))]
    fs = [(0, 1 + i, 1 + (i + 1) % 6) for i in range(6)] + [(7, 1 + (i + 1) % 6, 1 + i) for i in range(6)]
    part([moved((vs, fs), T(*p, rz=rz))], 'krysztal', .035, False)
    part([moved(([v * .45 for v in vs], fs), T(p[0], p[1], p[2] + h * .3, rz=rz))], 'krysztalJ', 0, False)


def halo(c, r, gap, rays, long=1.5, w=.16):
    """Wyszczerbiona złota aureola; gap = (od, do) brakujący kawałek."""
    C = Vector(c); e = lambda a: Vector((math.sin(a), math.cos(a), 0))
    a0, a1 = gap[1], gap[0] + TAU
    part([tube([C + e(a0 + (a1 - a0) * i / 60) * r for i in range(61)], lambda t: w, 120, 8)], 'zloto')
    part([tube([C + e(a0 + (a1 - a0) * i / 60) * r * .88 for i in range(61)], lambda t: w * .38, 120, 6)], 'zar', .03)
    for i in range(rays):
        a = a0 + (a1 - a0) * (i + .5) / rays
        L = long * (1 if i % 2 else .55)
        part([blade([C + e(a) * r, C + e(a) * (r + L * .5), C + e(a) * (r + L)], .24, .4, 6, 1)], 'zloto')


# ---------- dłoń wspólna dla wszystkich: obecna, z gry
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE_K, '..', 'malgor.glb'))
OLD = {o.name: o for o in list(bpy.data.objects) if o.type == 'MESH'}
SWAP = {'rock': 'skora', 'dark': 'ciemny', 'bone': 'kosc', 'eye': 'zar', 'core': 'zar'}


def old(name, mat=None, t=.045):
    """Część obecnego Malgora, przemalowana tuszem (jako nowy obiekt w układzie Blendera)."""
    src = OLD[name]
    me = src.data.copy(); me.transform(src.matrix_world)
    names = [m.name.split('.')[0] for m in me.materials]
    me.materials.clear()
    for q in names:
        me.materials.append(MATS[mat or SWAP[q]])
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.002); b.to_mesh(me); b.free()
    o = bpy.data.objects.new('p_old', me); scene.collection.objects.link(o)
    if t:
        n = len(me.materials)
        me.materials.append(MATS['line'])
        m = o.modifiers.new('kontur', 'SOLIDIFY'); m.thickness = t; m.offset = 1; m.use_flip_normals = True; m.material_offset = n; m.use_rim = False
    return o


def hand(M, side, skin=None, claws='kosc', eye=True, rings=True):
    """side: 1 prawa, -1 lewa; M ustawia dłoń w układzie gry."""
    flip = Matrix.Diagonal((side, 1, 1, 1))
    for n in OLD:
        if not n.startswith('hand_') or (not eye and 'eye' in n):
            continue
        o = old(n, {'hand_palm': skin, 'hand_claws': claws}.get(n), 0 if 'eye' in n else .035)
        o.data.transform(TO_BLENDER @ M @ flip @ TO_BLENDER.inverted())
        if side < 0:
            o.data.flip_normals()
    if rings:
        for x, L in ((-.23, 1.08), (.64, .85)):
            part([moved(tube([(x * 1.17, .42, .72 + .36 * L), (x * 1.21, .47, .80 + .42 * L)], lambda t: .37, 2, 12), M @ flip)], 'zloto', .03)


GROUPS = {}
seen = set(scene.collection.objects)


def grab(name):
    global seen
    GROUPS[name] = [o for o in scene.collection.objects if o not in seen]
    seen = set(scene.collection.objects)


# ============================================================ A: Król w Masce
for n in OLD:
    if n.startswith(('upper_skull', 'upper_teeth', 'lower_')):
        o = old(n, 'ciemny' if 'skull' in n or 'jaw' in n else None)
        if 'skull' in n:                                                                       # schowana za maską
            o.data.transform(TO_BLENDER @ Matrix.Translation((0, .1, -.75)) @ Matrix.Diagonal((.90, .95, .85, 1)) @ TO_BLENDER.inverted())
part([ball((0, -.35, .4), (2.25, 1.0, 2.1))], 'gardlo', 0)
part([ball((0, -.45, 1.5), (.85, .55, .9))], 'zar', .03)
EYE = lambda s: [(s * (1.30 + x * math.cos(.30) - y * math.sin(.30)), 1.55 + x * math.sin(.30) + y * math.cos(.30)) for x, y in ((-.95, -.10), (-.5, .16), (.1, .30), (.65, .22), (1.0, .02), (.6, -.20), (.0, -.30), (-.55, -.26))]


def inside(p, poly):
    r = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0:
            r = not r
    return r


def king(u, v):
    a = (u - .5) * 2.75; k = abs(u - .5) * 2
    top = 4.7 - 1.9 * k ** 1.3 + 1.25 * max(0, 1 - k / .13) + .75 * max(0, 1 - abs(k - .42) / .10)
    bot = .05 + .9 * k ** 2 - .42 * abs(math.sin(u * math.pi * 9)) - .75 * max(0, 1 - k / .10)
    y = top + (bot - top) * v
    q = math.sqrt(max(.10, 1 - ((y - 1.2) / 4.4) ** 2))
    p = Vector((math.sin(a) * 3.25 * q, y, -.3 + math.cos(a) * 3.75 * q))
    n = max(0, min(1, (2.1 - y) / 1.6))
    p.z += .75 * n * math.exp(-(p.x / .34) ** 2)                                             # nos
    p.z += .42 * math.exp(-((y - 2.15 - abs(p.x) * .30) / .26) ** 2) * (1 - math.exp(-(p.x / .3) ** 2))   # łuk brwiowy
    p.z += .25 * math.exp(-((abs(p.x) - 1.9) / .5) ** 2 - ((y - .75) / .4) ** 2)              # kości policzkowe
    return p


eyes = {s: EYE(s) for s in (-1, 1)}


def keep(u, v):
    p = king(u, v)
    return not any(inside((p.x, p.y), q) for q in eyes.values())


part([shell(king, 190, 130, .16, keep)], 'kosc')


def on_mask(x, y, off=.1):
    """Punkt na masce o danym x i y (szukanie po siatce)."""
    best = min(((king(i / 120, j / 80)) for i in range(121) for j in range(81)), key=lambda p: (p.x - x) ** 2 + (p.y - y) ** 2)
    return best + Vector((best.x * .01, 0, off))


for s in (-1, 1):
    ring = [on_mask(*p, .05) for p in eyes[s]]
    part([tube(ring + ring[:2], lambda t: .085, 60, 7)], 'zloto', .03)
    part([ball((s * 1.42, 1.60, 2.45), (1.25, .55, .25), (0, s * .50, s * .30), 18)], 'zar', 0)
    part([ball((s * 1.30, 1.56, 2.82), (.36, .17, .1), (0, s * .5, s * .30), 12)], 'zarJ', 0)
    for x, y0, y1, w in ((1.15, 1.12, -.35, .12), (1.65, 1.28, .25, .075)):                     # krwawe smugi
        part([tube([on_mask(s * (x + .12 * i / 5), y0 + (y1 - y0) * i / 5, .04) for i in range(6)], lambda t: w * (1 - t) ** .6 + .01, 14, 6)], 'krew', 0)
part([tube([king(i / 90, 0) for i in range(91)], lambda t: .13, 180, 8)], 'zloto')
part([tube([on_mask(x, y, .03) for x, y in ((.35, 5.1), (.15, 4.4), (.5, 3.8), (.28, 3.2), (.62, 2.7))], lambda t: .06 * (1 - t) + .01, 20, 5)], 'tusz', 0)
part([tube([on_mask(x, y, .03) for x, y in ((.5, 3.8), (.95, 3.65), (1.2, 3.9))], lambda t: .045 * (1 - t) + .01, 10, 5)], 'tusz', 0)
part([ball(on_mask(0, 3.55, .05), (.24, .50, .14), n=16)], 'zar', .05)
# korona rogów
for s in (-1, 1):
    big = [(s * 1.9, 3.2, -.6), (s * 4.1, 3.9, -1.0), (s * 5.4, 6.0, -.8), (s * 4.9, 8.6, -.2), (s * 3.3, 10.2, .4)]
    horn(big, .86, rings=15); band(big, .86, .16, .22); band(big, .86, .42, .47)
    mid = [(s * 1.2, 3.8, -1.0), (s * 2.1, 5.4, -1.4), (s * 2.3, 7.2, -1.0), (s * 1.7, 8.5, -.6)]
    horn(mid, .46, 'stara', 9)
    ram = [(s * 2.8, 1.4, -.6), (s * 4.5, 1.2, -.6), (s * 4.9, -.4, .5), (s * 4.0, -1.5, 1.5), (s * 3.2, -1.3, 2.2)]
    horn(ram, .58, 'stara', 10); band(ram, .58, .28, .34)
    for i in range(3):
        mini_mask(T(s * (5.2 - i * .5), 5.0 - i * 2.4, -2.1, rz=-s * (.35 + i * .1), s=.78), mat='stara')
# grzywa z czarnych piór o żarzących się końcach
for lay, (L, z, n) in enumerate(((6.6, -2.4, 25), (5.2, -1.6, 21))):
    for i in range(n):
        a = -2.75 + 5.5 * (i + .5) / n + R.uniform(-.05, .05)
        e = Vector((math.sin(a), math.cos(a) * .95, 0)); k = L * R.uniform(.82, 1.12)
        sw = Vector((math.cos(a), -math.sin(a), 0)) * R.uniform(.3, .9) * (1 if a > 0 else -1)
        p = [Vector((0, .9, z)) + e * 1.6, Vector((0, .9, z)) + e * k * .65, Vector((0, .9, z - .3)) + e * k + sw - Vector((0, .7, 0))]
        part([blade(p, .62)], 'szata' if lay == 0 else 'ciemny')
        if lay == 0:
            part([blade([p[1] + e * .5 + Vector((0, 0, .18)), (p[1] + p[2]) / 2 + Vector((0, 0, .18)), p[2] + Vector((0, 0, .12))], .10, .3)], 'zar', 0)
halo((0, 2.6, -3.2), 7.3, (.35, 1.0), 17, 1.7, .2)
hand(T(6.6, -3.4, 2.2, rx=-.5, ry=.15, rz=-.2, s=1.15), 1, 'ciemny')
hand(T(-6.6, -2.6, 2.6, rx=-.9, ry=-.2, rz=.2, s=1.15), -1, 'ciemny')
grab('A')

# ============================================================ B: Relikwiarz
H = Vector((0, 4.3, 1.4))
up = [ball((0, 5.6, .2), (1.75, 1.35, 1.75), n=30), ball((0, 4.2, 1.5), (.82, 1.6, 1.1), (.35, 0, 0)), ball((0, 2.7, 2.4), (.58, 1.35, .7), (.3, 0, 0))]
cut = []
for s in (-1, 1):
    up += [ball((s * 1.15, 5.45, 1.2), (.85, .42, .7), (0, 0, s * .4)), ball((s * 1.2, 4.15, .9), (.50, .34, .8), (0, 0, -s * .5)), ball((s * .34, 2.0, 2.6), (.26, .7, .45))]
    cut += [ball((s * 1.0, 4.82, 1.75), (.62, .46, 1.0), (0, 0, s * .5)), ball((s * .25, 2.75, 3.05), (.16, .55, .4), (0, 0, -s * .15))]
solid(sculpt('czaszka', up, cut, voxel=.085, keep=.5, smooth=4), 'kosc')
for s in (-1, 1):
    part([ball((s * .98, 4.82, .95), (.66, .52, .30), (0, 0, s * .45), 16)], 'tusz', 0); part([ball((s * .95, 4.80, 1.5), (.22, .16, .12), (0, 0, s * .45), 12)], 'zar', 0); part([ball((s * .95, 4.80, 1.62), (.10, .07, .05), n=10)], 'zarJ', 0)
    for i in range(7):                                                                         # zęby góra
        y, x, z = 3.5 - i * .28, .86 - i * .075, 2.25 + i * .12
        part([tube([(s * x, y, z), (s * (x + .12), y - .3, z + .12), (s * x, y - .62 - .25 * (i in (2, 6)), z + .14)], spike(.12), 6, 6)], 'kosc', .03)
    # żuchwa rozwarta na dwie połowy
    jaw = [(s * 1.25, 4.2, .4), (s * 1.75, 2.8, .9), (s * 1.6, 1.3, 1.9), (s * .75, .35, 2.7)]
    part([tube(jaw, lambda t: .42 - .16 * t + .06 * math.sin(t * 9), 22, 10)], 'kosc')
    for i in range(9):
        c = curve(jaw, 10)[2 + i * 8 // 9]
        part([tube([c, c + Vector((-s * .28, .30, .25)), c + Vector((-s * .42, .72 + .3 * (i == 7), .3))], spike(.14), 6, 6)], 'kosc', .03)
    # poroże
    m = [(s * 1.0, 6.4, 0), (s * 2.6, 7.6, -.6), (s * 3.9, 9.4, -.5), (s * 3.5, 11.6, .2)]
    horn(m, .42, 'stara', 14)
    C = curve(m, 20)
    for i, dx, dy in ((4, 1.8, .6), (7, 2.4, 1.6), (10, -1.3, 1.7), (13, 1.7, 1.9), (16, -.9, 1.6)):
        b = C[i]; horn([b, b + Vector((s * dx * .55, dy * .35, .2)), b + Vector((s * dx, dy, .5))], .26 * (1 - i / 34), 'stara', 5, 16)
    part([tube([C[10], C[10] - Vector((0, .9, 0)), C[10] - Vector((0, 1.7, 0))], lambda t: .03, 4, 5)], 'zloto', .02)
    crystal(C[10] - Vector((0, 2.15, 0)), .42)
part([tube([(0, 3.9, 1.0), (0, 2.4, 1.2), (0, 1.2, 1.0)], lambda t: .95 - .25 * t, 10, 14)], 'gardlo', 0)
part([tube([(0, 3.4, 2.0), (.15, 1.9, 2.5), (-.1, .7, 3.1), (.25, -.3, 3.0)], lambda t: .34 * (1 - t) ** .5 + .02, 16, 9)], 'krew')  # język
# kręgosłup i żebra, w środku pożarte zaklęcia
for i in range(11):
    y = 3.4 - i * .85; part([ball((0, y, -.5 - .25 * math.sin(i * .3)), (.5, .34, .5), n=12), tube([(0, y, -.8), (0, y + .1, -1.6)], spike(.2), 4, 5)], 'stara')
for i in range(8):
    w = 2.35 + 1.0 * math.sin((i + .6) / 8 * math.pi) - i * .07; y = 1.4 - i * .78
    for s in (-1, 1):
        part([tube([(s * .3, y + .25, -.6), (s * w * .85, y + .45, -.2), (s * w, y - .15, 1.1), (s * w * .62, y - .65, 2.15), (s * .32, y - .55, 2.35)], lambda t: .20 - .07 * t, 22, 8)], 'kosc')
part([tube([(0, 1.3, 2.35), (0, -2, 2.5), (0, -4.2, 2.1)], lambda t: .27 - .08 * t, 10, 8)], 'kosc')
part([ball((0, -1.6, .5), (1.35, 1.9, 1.1), n=20)], 'zar', .04); part([ball((0, -1.4, 1.3), (.62, .95, .5), n=16)], 'zarJ', 0)
for x, y, z, h, rz in ((-1.5, .2, .9, .75, .4), (1.6, -.4, .9, .9, -.3), (-1.75, -2.2, .9, .85, .2), (1.45, -2.9, .9, .7, -.5), (.35, .6, 1.2, .55, .1), (-.6, -3.7, .9, .6, .6)):
    crystal((x, y, z), h, rz)


def robe(u, v):
    a = math.pi + (u - .5) * 4.6                                                                 # otwarta z przodu
    f = 1 + .07 * math.sin(a * 13) * min(1, v * 2) + .04 * math.sin(a * 5 + 1)
    r = (2.6 + 2.5 * math.sin(min(1, v * 1.5) * math.pi / 2) - 1.2 * max(0, v - .55)) * f
    return Vector((math.sin(a) * r, 2.5 - 11.4 * v + .9 * (1 - v) * math.cos(a * 2), math.cos(a) * r * .72 - .4 - v * .6))


tear = [R.uniform(.62, 1) for _ in range(40)]
part([shell(robe, 160, 60, .10, lambda u, v: v < tear[int(u * 39.99)] - abs((u * 40) % 1 - .5) * .55 * (v > .5))], 'szata')
part([tube([robe(e, v / 20) for v in range(13)], lambda t: .12, 26, 7) for e in (0, 1)], 'zloto')
for s in (-1, 1):                                                                              # naramienniki z piór
    for i in range(9):
        a = .25 + i * .22
        p = Vector((s * 2.4, 2.1, -.2)); e = Vector((s * math.sin(a), math.cos(a), 0))
        part([blade([p, p + e * 1.5 + Vector((0, .15, .3)), p + e * (2.9 - i * .08) + Vector((s * .2, -.5, .1))], .42)], 'ciemny')
    part([tube([(s * 1.6, 2.3, 1.4), (s * 2.9, 2.75, .7), (s * 3.9, 1.9, -.1)], lambda t: .42 * math.sin(math.pi * (.15 + .75 * t)), 12, 10)], 'zloto')
for i in (0, 1, 3, 4):                                                                         # kołnierz z masek
    a = (i - 2) * .74; mini_mask(T(math.sin(a) * 3.5, .95 - 1.0 * math.cos(a), 1.2 + math.cos(a) * 1.75, rx=.15, ry=a * .7, s=.80), horns=i % 2 == 0, mat='kosc' if i != 2 else 'stara')
part([tube([(math.sin(a) * 3.45, 2.25 - 1.0 * math.cos(a), 1.0 + math.cos(a) * 1.75) for a in [-1.7 + .17 * i for i in range(21)]], lambda t: .07, 50, 6)], 'zloto', .03)
hand(T(6.2, -1.6, 2.6, rx=-.7, ry=.2, rz=-.3, s=1.2), 1, 'ciemny', eye=False)
hand(T(-6.2, .6, 2.6, rx=-1.5, ry=-.25, rz=.25, s=1.2), -1, 'ciemny', eye=False)
grab('B')

# ============================================================ C: Sześcioręki
body = [ball((0, .6, -.6), (3.5, 3.5, 3.0), n=36), ball((0, 3.2, -.6), (2.3, 1.7, 1.9))]
for i in range(22):                                                                            # wargi dookoła paszczy
    a = TAU * i / 22; body.append(ball((math.sin(a) * 2.55, .1 + math.cos(a) * 2.35, 1.75), (.62, .62, .62), n=12))
for s in (-1, 1):
    body.append(ball((s * 1.5, 3.6, .9), (1.3, .5, .7), (0, 0, s * .35)))
solid(sculpt('cielsko', body, [ball((0, .1, 2.4), (2.2, 2.0, 2.6), n=32)], voxel=.11, keep=.45, smooth=4), 'skora')
part([ball((0, .1, .2), (2.35, 2.15, .5), n=28)], 'gardlo', 0)
for r, z, n, L, w in ((2.45, 2.15, 22, 1.25, .25), (1.95, 1.45, 18, .95, .2), (1.5, .95, 14, .7, .15)):   # trzy wieńce zębów
    for i in range(n):
        a = TAU * (i + .5 * (n == 18)) / n; e = Vector((math.sin(a), math.cos(a) * .93, 0)); k = L * (1.25 if i % 4 == 0 else 1)
        p = Vector((0, .1, z)) + e * r
        part([tube([p, p - e * k * .45 + Vector((0, 0, .30)), p - e * k], spike(w), 7, 7)], 'kosc' if n != 18 else 'stara', .03)
part([ball((0, .1, .85), (.98, .98, .5), n=24)], 'kosc', .05); part([ball((0, .1, 1.18), (.62, .62, .26), n=20)], 'zar', .03)     # oko w gardle
part([ball((0, .1, 1.38), (.13, .50, .12), n=14)], 'tusz', 0); part([ball((.22, .34, 1.42), (.09, .09, .05), n=8)], 'zarJ', 0)
# opaska na oczach i korona
wrap = lambda u, v: Vector((math.sin((u - .5) * 3.6) * 2.52, 3.75 - .72 * v + .22 * math.cos((u - .5) * 3.6) + .05 * math.sin(v * 12 + u * 5), -.5 + math.cos((u - .5) * 3.6) * 2.35))
part([shell(wrap, 50, 10, -.1)], 'podszewka'); part([tube([wrap(i / 40, e) for i in range(41)], lambda t: .075, 80, 6) for e in (0, 1)], 'zloto', .03)
for x in (-1.0, 0, 1.0):                                                                       # oczy wypalone na materiale
    z = wrap(.5 + math.asin(x / 2.52) / 3.6, .5).z + .12
    part([ball((x, 3.6, z), (.36, .13, .07), n=14)], 'zar', .03); part([ball((x, 3.6, z + .07), (.05, .13, .04), n=8)], 'tusz', 0)
for s in (-1, 1):
    for i in range(3):                                                                         # końce opaski
        part([blade([(s * 2.45, 3.4, -.5), (s * (3.4 + i * .3), 3.0 - i * .4, -.9), (s * (3.9 + i * .5), 1.5 - i * .8, -.8), (s * (4.9 + i * .3), .7 - i, -1)], .22)], 'podszewka')
for i in range(9):
    a = (i - 4) * .30; e = Vector((math.sin(a), math.cos(a), 0)); L = 3.6 - abs(i - 4) * .42
    b = Vector((math.sin(a) * 2.0, 3.7 + math.cos(a) * .9, -.4))
    horn([b, b + e * L * .5 + Vector((0, .1, .35)), b + e * L + Vector((-e.x * .7, .3, .1))], .36, 'kosc' if i % 2 == 0 else 'stara', 8, 22)
part([tube([(math.sin((i - 10) * .16) * 2.28, 4.15 + math.cos((i - 10) * .16) * .55, -.35 + math.cos((i - 10) * .16) * 1.3) for i in range(21)], lambda t: .2, 40, 8)], 'zloto')
# sześć rąk ułożonych jak aureola
for s in (-1, 1):
    for i, (el, wr, rz) in enumerate((((4.6, 5.2, -2.2), (5.6, 8.6, -.8), .35), ((6.2, 2.0, -2.2), (8.4, 4.0, -.4), .95), ((5.2, -1.8, -1.8), (7.4, -2.6, 1.4), 1.9))):
        sh = Vector((s * (2.4 + .3 * (i == 1)), 2.4 - i * 1.7, -2.0)); el = Vector((s * el[0], el[1], el[2])); wr = Vector((s * wr[0], wr[1], wr[2]))
        part([tube([sh, sh.lerp(el, .55) + Vector((0, .3, 0)), el], lambda t: .78 - .30 * t + .12 * math.sin(t * math.pi), 14, 12), tube([el, el.lerp(wr, .4) + Vector((s * .15, 0, 0)), wr], lambda t: .56 - .24 * t + .12 * math.sin(min(1, t * 1.6) * math.pi), 14, 12)], 'skora')
        part([ball(el, (.56, .56, .56), n=14)], 'skora'); part([tube([el, el + (el - sh).normalized() * 1.1 + Vector((0, .2, -.2))], spike(.3), 6, 7)], 'stara')
        d = (wr - el).normalized()
        part([tube([wr - d * q, wr - d * (q - .26)], lambda t: .50 + q * .05, 2, 14) for q in (.25, .75)], 'zloto', .035)
        # dłoń patrzy palcami wzdłuż ręki, wierzchem do widza
        x = Vector((d.y, -d.x, 0)).normalized() * s; y = x.cross(d) * -1
        if y.z < 0:
            y = -y
        x = y.cross(d)
        M = Matrix((x, y, d)).transposed().to_4x4()
        hand(Matrix.Translation(wr + d * 1.1) @ M @ Matrix.Scale(.95, 4), s, 'skora', rings=False)
for i in range(26):                                                                            # strzępy cielska zamiast nóg
    a = (i - 12.5) / 12.5 * 1.25; L = 4.2 * (1 - abs(a) * .45) * R.uniform(.7, 1.15); p = Vector((math.sin(a) * 2.9, -1.8 - math.cos(a) * .9, -.6 + .5 * (i % 3)))
    part([blade([p, p + Vector((math.sin(a) * .5 + R.uniform(-.3, .3), -L * .5, 0)), p + Vector((math.sin(a) * .4 + R.uniform(-.7, .7), -L, 0))], .42)], 'ciemny' if i % 3 else 'szata')
for i in range(7):                                                                             # drobne oczy na skórze
    a = (-2.35, -1.95, -1.35, 1.3, 1.75, 2.2, 2.6)[i]; p = Vector((math.sin(a) * 3.15, .4 + math.cos(a) * 3.05, 1.0))
    part([ball(p, (.28, .19, .16), (0, 0, -a), 12)], 'zar', .05); part([ball(p + Vector((0, 0, .15)), (.05, .15, .05), (0, 0, -a), 8)], 'tusz', 0)
grab('C')

# ---------- mag dla porównania wielkości
part([tube([(0, 0, 0), (0, .9, 0), (0, 1.45, 0)], lambda t: .46 - .30 * t, 10, 14)], 'krew', .03)
part([ball((0, 1.66, 0), (.17, .2, .17), n=14)], 'kosc', .03)
part([tube([(s * .1, 1.8, 0), (s * .24, 1.95, 0), (s * .2, 2.2, 0)], spike(.05), 6, 6) for s in (-1, 1)], 'kosc', .02)
part([tube([(.45, 0, .1), (.45, 2.2, .1)], lambda t: .03, 3, 6)], 'tusz', 0); part([ball((.45, 2.3, .1), (.13, .13, .13), n=10)], 'krysztal', .02)
grab('mag')

# ---------- plansza
for o in OLD.values():
    bpy.data.objects.remove(o)
COLS = {}
for key, objs in GROUPS.items():
    COLS[key] = bpy.data.collections.new(key)
    for o in objs:
        COLS[key].objects.link(o); scene.collection.objects.unlink(o)


def put(key, x, y, rot=0, k=1, depth=0):
    e = bpy.data.objects.new(key, None); e.instance_type = 'COLLECTION'; e.instance_collection = COLS[key]
    e.location = (x, depth, y); e.rotation_euler = (.0, 0, rot); e.scale = (k, k, k); scene.collection.objects.link(e)


def flat(vs, fs, mat, y):
    me = bpy.data.meshes.new('tlo'); me.from_pydata([(x, y, z) for x, z in vs], [], fs); me.materials.append(MATS[mat])
    scene.collection.objects.link(bpy.data.objects.new('tlo', me))


def circle(cx, cz, r, w, mat, y=16, k=128):
    flat([(cx + math.cos(i / k * TAU) * q, cz + math.sin(i / k * TAU) * q) for q in (r, r - w) for i in range(k)], [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], mat, y)


def label(txt, x, z, size):
    c = bpy.data.curves.new('t', 'FONT'); c.body = txt; c.size = size; c.align_x = 'CENTER'; c.materials.append(MATS['tusz'])
    f = 'C:/Windows/Fonts/georgiab.ttf'
    if os.path.exists(f):
        c.font = bpy.data.fonts.load(f, check_existing=True)
    o = bpy.data.objects.new('t', c); o.location = (x, -20, z); o.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(o)


STEP = 23
for i, (key, name, y) in enumerate((('A', 'A.  Król w Masce', -.3), ('B', 'B.  Relikwiarz', .6), ('C', 'C.  Sześcioręki', .3))):
    x = (i - 1) * STEP
    put(key, x, y, (.22, -.20, .16)[i]); put('mag', x + (8.6 if i != 2 else 6.6), -9.6, depth=-6)
    circle(x, 2.2, 9.6, 9.6, 'slonce', 18); circle(x, 2.2, 10.2, .10, 'deco'); circle(x, 2.2, 10.6, .04, 'deco')
    label(name, x, -12.6, 1.25)

scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True
wn, wl = scene.world.node_tree.nodes, scene.world.node_tree.links
bg = next(n for n in wn if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .52, .36, 1)
lp, dim, mx = wn.new('ShaderNodeLightPath'), wn.new('ShaderNodeBackground'), wn.new('ShaderNodeMixShader')
dim.inputs[0].default_value = (.10, .11, .14, 1)
wl.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); wl.new(dim.outputs[0], mx.inputs[1]); wl.new(bg.outputs[0], mx.inputs[2])
wl.new(mx.outputs[0], next(n for n in wn if n.type == 'OUTPUT_WORLD').inputs[0])
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.0; sun.data.angle = .01; sun.rotation_euler = (.80, -.55, 0); scene.collection.objects.link(sun)
cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.clip_end = 200; cam.rotation_euler = (math.pi / 2, 0, 0)
scene.view_settings.view_transform = 'Standard'


def shot(name, x, z, w, rx, ry):
    cam.location = (x, -60, z); cam.data.ortho_scale = w
    scene.render.resolution_x, scene.render.resolution_y = rx, ry
    scene.render.filepath = os.path.join(HERE_K, name + '.png'); bpy.ops.render.render(write_still=True)


shot('malgor_plansza', 0, .4, 70, 2400, 1000)
for i, k in enumerate('ABC'):
    shot('malgor_' + k, (i - 1) * STEP, .4, 28, 1200, 1200)
print('GOTOWE')
