"""Concept art młodego maga: trzy propozycje z przodu i z tyłu na jednej planszy.

blender.exe --background --factory-startup --python modele/koncepty/mlody_mag.py
Szkic do wyboru, nie model do gry. Postacie patrzą w stronę -z.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from klocki import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mlody_mag.png')
scene = bpy.context.scene
CYL = lambda a, r, y: Vector((math.sin(a) * r, y, math.cos(a) * r))
FRONT = math.pi


# ---------- kreskówkowe materiały i kontur
def toon(name, c, glow=False):
    m = MATS[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    l.new(em.outputs[0], out.inputs[0])
    if glow:
        em.inputs[0].default_value = (*c, 1)
        return
    d, s, r = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeShaderToRGB'), n.new('ShaderNodeValToRGB')
    d.inputs[0].default_value = (1, 1, 1, 1)
    r.color_ramp.interpolation = 'CONSTANT'
    e = r.color_ramp.elements
    sh = lambda k, b: (c[0] * k, c[1] * k, min(1, c[2] * k + b), 1)
    e[0].position, e[0].color = 0, sh(.5, .02)
    e[1].position, e[1].color = .42, sh(1, 0)
    l.new(d.outputs[0], s.inputs[0]); l.new(s.outputs[0], r.inputs[0]); l.new(r.outputs[0], em.inputs[0])


for k, c in {
    'skin': (.86, .52, .36), 'blue': (.04, .2, .55), 'navy': (.02, .035, .12), 'gold': (.85, .5, .1), 'red': (.6, .04, .07), 'white': (.85, .87, .92),
    'brown': (.14, .055, .025), 'black': (.015, .015, .03), 'ginger': (.62, .17, .03), 'darkhair': (.035, .045, .13), 'violet': (.16, .06, .36), 'plum': (.3, .05, .2), 'teal': (.02, .3, .34),
}.items():
    toon(k, c)
toon('glow', (.35, .95, 1), True); toon('ink', (.004, .003, .012), True); toon('shine', (1, 1, 1), True); toon('blush', (.85, .33, .25), True)
MATS['ink'].use_backface_culling = True


def part(shapes, mat, line=.011, smooth=True):
    o = make(f'p_{mat}', *merge(shapes), mats=(mat, 'ink'), smooth=smooth, fix=True)
    o.data.transform(TO_BLENDER)
    if line:
        m = o.modifiers.new('kontur', 'SOLIDIFY')
        m.thickness = line; m.offset = 1; m.use_flip_normals = True; m.material_offset = 1; m.use_rim = False
    return o


def taper(r, p=.7):
    return lambda t: r * (1 - t) ** p


def lathe(loop, n=48, warp=lambda a, r, y: (r, y)):
    k = len(loop)
    return ([CYL(math.tau * i / n, *warp(math.tau * i / n, r, y)) for i in range(n) for r, y in loop],
            [(i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j) for i in range(n) for j in range(k)])


def sheet(fn, nu=24, nv=12, th=.025):
    """Płat materiału: fn(u, v) daje punkt, u i v w 0..1, th to grubość w stronę osi ciała."""
    vs, fs, W = [], [], nu + 1
    for layer in (0, 1):
        for j in range(nv + 1):
            for i in range(W):
                p = fn(i / nu, j / nv)
                if layer:
                    d = Vector((p.x, 0, p.z)); p = p - (d.normalized() if d.length > .01 else Vector((0, 0, 0))) * th
                vs.append(p)
    q = W * (nv + 1)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i
            fs += [(a, b, c, d), (q + d, q + c, q + b, q + a)]
    edge = [(i, i + 1) for i in range(nu)] + [(nv * W + i + 1, nv * W + i) for i in range(nu)] + [((j + 1) * W, j * W) for j in range(nv)] + [(j * W + nu, (j + 1) * W + nu) for j in range(nv)]
    fs += [(b, a, q + a, q + b) for a, b in edge]
    return vs, fs


def gem(c, r, h):
    c = Vector(c)
    return [c + Vector(p) for p in ((r, 0, 0), (0, 0, r), (-r, 0, 0), (0, 0, -r), (0, h, 0), (0, -h, 0))], \
        [(1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 3, 4), (0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 0, 5)]


# ---------- wspólne ciało nastolatka (ok. 5 głów wzrostu)
HY = 1.62   # środek głowy


def face(iris, brow, mood=0, smile=.5):
    part([ball((0, HY + .02, 0), (.2, .2, .2), n=32), ball((0, HY - .075, -.035), (.155, .145, .15), n=28), tube([(0, HY - .1, .02), (0, 1.32, .02)], lambda t: .065, 4, 12)]
         + [ball((s * .195, HY - .02, .02), (.03, .05, .035), n=12) for s in (-1, 1)], 'skin')
    for s in (-1, 1):
        f = lambda x, y, z=0: (s * x, HY + y, -math.sqrt(max(.002, .2 ** 2 - x * x - (y * .8) ** 2)) - .004 + z)
        part([ball(f(.078, -.022), (.043, .054, .012), (0, s * .38, 0), 20)], 'shine', 0)
        part([ball(f(.074, -.024, -.008), (.031, .048, .012), (0, s * .36, 0), 20)], iris, 0)
        part([ball(f(.074, -.03, -.016), (.015, .026, .009), (0, s * .36, 0), 14)], 'ink', 0)
        part([ball(f(.062, .0, -.024), (.011, .013, .006), n=10)], 'shine', 0)
        part([tube([f(.03, .022, -.01), f(.075, .04, -.012), f(.125, .018, -.008), f(.138, .0, -.004)], lambda t: .009 + .004 * math.sin(math.pi * t), 10, 6)], 'ink', 0)
        part([tube([f(.035, .062 - .022 * mood, -.012), f(.08, .085, -.012), f(.125, .07 + .012 * mood, -.008)], lambda t: .0085 * (1.15 - t), 8, 6)], brow, 0)
        part([ball(f(.115, -.085, .004), (.022, .009, .006), (0, s * .6, 0), 10)], 'blush', 0)
    m = [(-.034, -.118 + .008 * smile, -.187), (0, -.126, -.192), (.036, -.114 + .02 * smile, -.186)]
    part([tube([(x, HY + y, z) for x, y, z in m], lambda t: .005, 8, 5)], 'ink', 0)


def legs(trousers, boots, cuff, stance=.11):
    for s in (-1, 1):
        part([tube([(s * .08, .86, 0), (s * stance, .5, -.01), (s * (stance + .02), .2, .01)], lambda t: .1 - .03 * t, 10, 14)], trousers)
        part([tube([(s * (stance + .015), .36, .01), (s * (stance + .02), .06, .01)], lambda t: .088 - .012 * t, 6, 14), ball((s * (stance + .025), .055, -.06), (.075, .06, .14), n=20)], boots)
        part([lathe([(.1, .38), (.105, .32), (.07, .32), (.07, .38)], 20)], cuff)
        bpy.context.scene.collection.objects[-1].data.transform(Matrix.Translation(TO_BLENDER @ Vector((s * (stance + .014), 0, .01))))


def torso(mat, belt='brown'):
    part([lathe([(.0, 1.38), (.1, 1.37), (.175, 1.3), (.17, 1.1), (.135, .95), (.15, .82), (0, .8)], 32, lambda a, r, y: (r * (1 + .12 * abs(math.sin(a))), y))], mat)
    part([lathe([(.168, .93), (.172, .87), (.12, .87), (.12, .93)], 32, lambda a, r, y: (r * (1 + .08 * abs(math.sin(a))), y))], belt)
    part([ball((0, .9, -.165), (.035, .032, .015), n=14)], 'gold')


def arm(s, pts, sleeve, r=.07, flare=0, glove='brown', trim='gold', fist=True):
    part([tube(pts, lambda t: r * (1 - .2 * t) + flare * max(0, t - .5) ** 1.4, 14, 14)], sleeve)
    e, d = Vector(pts[-1]), (Vector(pts[-1]) - Vector(pts[-2])).normalized()
    q = r * .8 + flare * .38
    part([tube([e - d * .03, e + d * .012], lambda t: q + .012, 2, 16)], trim)
    h = e + d * .07
    part([tube([e - d * .02, h], lambda t: .042, 3, 10), ball(h, (.05, .05, .05), n=14)] + [ball(h + d * .045 + Vector((x, 0, 0)), (.018, .03, .03), n=8) for x in (-.03, 0, .03)], glove)
    return h


def strand(root, out, tip, r=.05):
    return tube([root, out, tip], taper(r, .6), 9, 7)


def messy(mat, seed, fringe, spike=.16, back=.2, hat=False):
    """Krótkie, rozwichrzone włosy: czapka z kosmykami, każdy wyrasta z czaszki i opada."""
    rnd = random.Random(seed)
    h = [ball((0, HY + .055, .028), (.214, .195, .205), n=28)]
    for i in range(46):
        y = 1 - (i + .5) / 46 * 1.15
        a, r = i * 2.39996, math.sqrt(max(0, 1 - y * y))
        d = Vector((math.sin(a) * r, y, math.cos(a) * r))
        if d.z < -.35 and d.y < .72 or hat and d.y > .3:
            continue
        p = Vector((0, HY + .045, .02)) + d * .17
        L = spike * rnd.uniform(.8, 1.3) + (back * .5 if d.y < .2 else 0)
        if d.y < .45 and d.z < .3:
            L *= .6
        sw = Vector((d.x * (.5 if d.y > .5 else .12) + (.18 if d.y > .5 else 0), .05 if d.y > .5 else -.9, d.z * .4 + .2)).normalized()
        h.append(strand(p, p + d * L * .55 + sw * L * .25, p + d * L * .5 + sw * L * 1.05, .062))
    for i in range(9):  # kosmyki na karku
        a = (i / 8 - .5) * 2.7
        h.append(strand(CYL(a, .15, HY + .02), CYL(a, .235, HY - .08), CYL(a * 1.05, .2 + .05 * (i % 2), HY - .25 - .04 * (i % 2)), .06))
    for x, dx, l in fringe:
        h.append(strand((x * .8, HY + .2, -.1), (x * 1.1, HY + .14, -.225), (x * 1.15 + dx, HY + .15 - l, -.222), .047))
    part(h, mat)


def moon_staff(x, z, top=1.75, tilt=0):
    M = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(tilt, 4, 'Z')
    mv = lambda g: ([M @ v for v in g[0]], g[1])
    part([mv(tube([(0, .05, 0), (.012, .7, 0), (-.01, 1.2, 0), (0, top, 0)], lambda t: .02 + .006 * t, 14, 9))], 'brown')
    c = top + .17
    moon = [(math.cos(q) * .17, c + math.sin(q) * .17, 0) for q in (math.radians(60 - 300 * i / 12) for i in range(13))]
    part([mv(tube(moon, lambda t: .008 + .036 * math.sin(math.pi * t) ** .8, 24, 9)), mv(ball((0, top - .02, 0), (.04, .03, .04), n=12))], 'gold')
    part([mv(gem((0, c, 0), .06, .105))], 'glow', .008, False)


variants = []


def finish():
    c = bpy.data.collections.new(f'wariant{len(variants)}')
    for o in list(scene.collection.objects):
        scene.collection.objects.unlink(o); c.objects.link(o)
    variants.append(c)


# ================= A: wędrowny uczeń. Rozpięty płaszcz, długi szal zamiast peleryny, bez kapelusza
face('teal', 'darkhair', .6, .9)
messy('darkhair', 3, [(-.15, -.03, .13), (-.08, -.03, .15), (-.01, .035, .17), (.07, .04, .12), (.14, .04, .14)])
legs('navy', 'brown', 'gold')
torso('white')
gap = .42


def coat(u, v):
    a = FRONT + gap + v * .12 + u * (math.tau - 2 * gap - v * .24)
    y = 1.33 - v * .88 - .05 * math.cos(2 * a) * v
    r = .2 + .13 * v ** 1.6 + .018 * math.cos(8 * a) * v
    split = max(0, 1 - abs(u - .5) / .05) * max(0, v - .45)  # rozcięcie z tyłu
    return CYL(a, r, y + split * .25)


part([sheet(coat, 48, 16)], 'blue')
part([sheet(lambda u, v: coat(u, .94 + v * .065) * 1.0 + CYL(FRONT + gap + u * (math.tau - 2 * gap), .01, 0), 48, 2, .04)], 'gold')
for s in (-1, 1):
    part([sheet(lambda u, v: CYL(FRONT - s * (gap - .03 + u * .1 + v * .05), .213 + .13 * v ** 1.6, 1.3 - v * .83), 3, 14, .02)], 'gold')
moon_staff(.5, -.14, 1.72, -.05)
arm(1, [(.2, 1.27, 0), (.36, 1.08, .02), (.5, 1.02, -.13)], 'blue')
arm(-1, [(-.2, 1.27, 0), (-.34, 1.03, .03), (-.37, .86, -.1)], 'blue')
part([lathe([(.155 + .06 * math.cos(q), 1.385 + .052 * math.sin(q)) for q in (math.tau * i / 10 for i in range(10))], 32, lambda a, r, y: (r * (1 + .06 * math.sin(3 * a)), y + .02 * math.sin(2 * a + 1)))], 'red')
for s, L in ((-1, 1.0), (1, .82)):
    part([sheet(lambda u, v: Vector((s * (.07 + .13 * v) + (u - .5) * (.09 + .07 * v), 1.4 - L * .62 * v + .05 * math.sin(v * 7), .19 + L * .5 * v + .04 * math.sin(v * 8 + s))), 4, 18, .015)], 'red')
finish()

# ================= B: młody czarodziej. Kapelusz zostaje, ale twarz odsłonięta, rude włosy, krótka peleryna i lewitująca księga
face('blue', 'ginger', -.2, 1.3)
messy('ginger', 9, [(-.16, -.02, .15), (-.09, -.03, .13), (.0, -.04, .16), (.08, .03, .13), (.15, .03, .16)], .12, .22, True)
legs('brown', 'navy', 'gold')
torso('white')
part([lathe([(.16, 1.33), (.205, 1.2), (.19, .98), (.3, .66), (.27, .66), (.15, 1.0), (.12, 1.3)], 48, lambda a, r, y: (r * (1 + .06 * math.cos(9 * a) * max(0, 1.0 - y) * 2), y))], 'blue')
part([lathe([(.292, .7), (.312, .645), (.27, .645), (.26, .7)], 48, lambda a, r, y: (r * (1 + .06 * math.cos(9 * a) * .7), y))], 'gold')
part([lathe([(.2, .97), (.205, .9), (.15, .9), (.15, .97)])], 'brown'); part([ball((0, .935, -.2), (.04, .035, .02), n=14)], 'gold')
zig = lambda a: abs((a * 8 / math.tau) % 1 - .5) * 2
cape = lambda a, r, y: (r, y - (.09 * zig(a) if y < 1.2 else 0))
part([lathe([(.1, 1.41), (.21, 1.35), (.31, 1.2), (.345, 1.08), (.32, 1.08), (.2, 1.28), (.08, 1.36)], 64, cape)], 'navy')
part([lathe([(.34, 1.115), (.358, 1.065), (.32, 1.065), (.31, 1.115)], 64, cape)], 'gold')
part([ball((0, 1.35, -.2), (.04, .04, .02), n=14)], 'glow')
arm(1, [(.23, 1.23, 0), (.38, 1.12, -.05), (.48, 1.2, -.2)], 'blue', .062, .16, 'skin')
arm(-1, [(-.23, 1.23, 0), (-.36, 1.02, 0), (-.4, .84, -.08)], 'blue', .062, .16, 'skin')
TILT = Matrix.Translation((.02, HY + .145, .02)) @ Euler((.2, 0, -.13)).to_matrix().to_4x4()
hat = lambda g: ([TILT @ v for v in g[0]], g[1])
wave = lambda a, r, y: (r, y + (r / .42) ** 2 * (.05 * math.cos(2 * a) - .02))
part([hat(lathe([(.14, .045), (.28, .03), (.42, .01), (.42, -.01), (.28, 0), (.14, 0)], 56, wave))], 'blue')
part([hat(lathe([(.415, .022), (.44, 0), (.415, -.022), (.4, 0)], 56, wave))], 'gold')
part([hat(tube([(0, 0, 0), (0, .2, .02), (.03, .38, .1), (.1, .46, .26), (.14, .41, .4)], lambda t: (.225 * (1 - t) ** .85 + .008) * (1 + .09 * math.sin(t * 24) * (1 - t)), 28, 18))], 'blue')
part([hat(lathe([(.23, .03), (.222, .1), (.18, .1), (.18, .03)]))], 'red')
part([hat(gem((.14, .34, .41), .035, .07))], 'gold', .008, False)
BOOK = Matrix.Translation((.6, 1.42, -.3)) @ Euler((.5, -.35, .12)).to_matrix().to_4x4()
bk = lambda g: ([BOOK @ v for v in g[0]], g[1])
for s in (-1, 1):
    W = Matrix.Rotation(s * .28, 4, 'Z')
    pg = lambda a, b: bk(([W @ v for v in box(a, b)[0]], box(a, b)[1]))
    part([pg((min(0, s * .17), -.02, -.12), (max(0, s * .17), -.005, .12))], 'plum', .009, False)
    part([pg((min(0, s * .155), -.005, -.108), (max(0, s * .155), .025, .108))], 'white', 0, False)
part([bk(gem((.0, .17, 0), .035, .06)), bk(gem((-.13, .2, .03), .018, .03)), bk(gem((.14, .23, -.03), .02, .035))], 'glow', 0, False)
finish()

# ================= C: mag cienia. Kaptur, asymetryczna peleryna, ręka z runami, kryształy zamiast kostura
face('glow', 'violet', 1, .2)
part([strand((x * .8, HY + .19, -.1), (x * 1.15, HY + .12, -.23), (x * 1.2 + dx, HY + .15 - l, -.215), .05) for x, dx, l in ((-.15, .0, .2), (-.09, .02, .14), (-.02, .05, .19), (.07, .04, .12), (.14, .02, .18))], 'violet')
legs('black', 'navy', 'violet')
torso('navy', 'plum')


def hood(u, v):
    """Kaptur: łuk od szyi przez czubek głowy, otwarty na twarz, z odchylonym szpicem."""
    a = (u - .5) * 2 * 2.7
    d = v
    r = .245 + .02 * math.cos(a * 2)
    z = -.13 + d * .36
    k = math.sqrt(max(0, 1 - max(0, (d - .3) / .71) ** 2.4))
    peak = max(0, math.cos(a)) ** 6 * (.05 + .1 * d)
    return Vector((math.sin(a) * r * k, HY + .01 + math.cos(a) * (r + peak) * k - (.04 * d), z + peak * .5))


part([sheet(hood, 40, 16, .02)], 'violet')
part([ball((0, HY - .04, .05), (.2, .22, .18), n=24)], 'violet')
part([tube([hood(i / 14, 0) + Vector((0, 0, -.005)) for i in range(15)], lambda t: .017, 28, 8)], 'glow', .007)
part([lathe([(.1, 1.43), (.2, 1.39), (.27, 1.27), (.24, 1.25), (.12, 1.34)], 40, lambda a, r, y: (r, y + .02 * math.sin(3 * a)))], 'violet')


def cloak(u, v):
    a = FRONT + .75 + u * 3.1                       # osłania lewe ramię i plecy, prawe zostaje wolne
    y = 1.33 - v * (.98 - .28 * u) - .07 * abs(math.sin(u * 13)) * v
    return CYL(a, .235 + .17 * v ** 1.3 + .02 * math.cos(9 * a) * v, y)


part([sheet(cloak, 44, 16)], 'violet')
part([sheet(lambda u, v: cloak(u, .95 + .055 * v) + CYL(FRONT + .75 + u * 3.1, .01, 0), 44, 2, .035)], 'glow', .007)
part([ball((.17, 1.35, -.17), (.04, .04, .025), n=14)], 'gold')
h = arm(1, [(.2, 1.27, 0), (.37, 1.12, -.02), (.47, 1.13, -.2)], 'black', .058, 0, 'glow', 'gold')
part([tube([(.26 + .05 * i, 1.215 - .035 * i, -.0 - .012 * i * i), (.3 + .05 * i, 1.24 - .035 * i, -.05 - .012 * i * i)], lambda t: .009, 2, 5) for i in range(4)], 'glow', 0)
arm(-1, [(-.2, 1.27, 0), (-.31, 1.04, .02), (-.31, .86, -.08)], 'black', .058, 0, 'black', 'violet')
for i, (x, y, z, q) in enumerate(((-.52, 1.5, .2, .3), (-.36, 1.83, .26, .15), (.4, 1.86, .24, -.2), (.56, 1.52, .16, -.35))):
    g = gem((0, 0, 0), .055, .16)
    part([([Matrix.Translation((x, y, z)) @ Matrix.Rotation(q, 4, 'Z') @ v for v in g[0]], g[1])], 'glow', .009, False)
part([gem(h + Vector((0, .13, -.05)), .04, .075)], 'glow', .008, False)
finish()

# ---------- plansza
font = None
for i, c in enumerate(variants):
    for j, (dx, rot) in enumerate(((-.62, -.32), (.72, math.pi - .38))):
        e = bpy.data.objects.new(f'{c.name}_{j}', None)
        e.instance_type = 'COLLECTION'; e.instance_collection = c
        e.location = (i * 3.0 + dx, 0, 0); e.rotation_euler = (0, 0, rot + math.pi)
        scene.collection.objects.link(e)
    t = bpy.data.curves.new(f'litera{i}', 'FONT'); t.body = 'ABC'[i]; t.size = .42; t.align_x = 'CENTER'; t.materials.append(MATS['shine'])
    o = bpy.data.objects.new(f'litera{i}', t); o.location = (i * 3.0 + .05, 0, -.52); o.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(o)

w = scene.world = bpy.data.worlds.new('w'); w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.075, .085, .16, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.4; sun.rotation_euler = (.75, -.45, 0)
scene.collection.objects.link(sun)
cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 9.2
cam.location = (3.05, -12, 1.9); cam.rotation_euler = (math.pi / 2 - .09, 0, 0)
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 2100, 760
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('GOTOWE', OUT)
