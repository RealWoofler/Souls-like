"""Concept art maga: smukłe proporcje, strój dworski, kreskowanie tuszem na pergaminie.

blender.exe --background --factory-startup --python modele/koncepty/mag_tusz.py
Szkic do wyboru, nie model do gry. Postać patrzy w stronę -z.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from klocki import *
from mathutils.bvhtree import BVHTree

_tube = tube


def tube(pts, radius, n=14, sides=10):
    """Jak w klockach, ale bez minimalnej grubości, która przy tej skali robiła z kresek kluski."""
    v, f = _tube([Vector(p) * 40 for p in pts], lambda t: radius(t) * 40, n, sides)
    return [p / 40 for p in v], f


HERE_K = os.path.dirname(os.path.abspath(__file__))
scene = bpy.context.scene
FRONT = math.pi
INK = (.012, .008, .016)


# ---------- materiał: płaski kolor, cień z kreskami tuszu, faktura papieru
def ink(name, c, hatch=True, flat=False, dark=.42, rough=.22):
    m = MATS[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    l.new(em.outputs[0], out.inputs[0])
    em.inputs[0].default_value = (*c, 1)
    if flat:
        return

    def math_(op, a, b=0.0, clamp=False):
        q = n.new('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                q.inputs[i].default_value = v
            else:
                l.new(v, q.inputs[i])
        return q.outputs[0]

    def mix(f, a, b):
        q = n.new('ShaderNodeMix'); q.data_type = 'RGBA'
        l.new(f, q.inputs[0])
        for s, v in ((q.inputs[6], a), (q.inputs[7], b)):
            if isinstance(v, tuple):
                s.default_value = (*v, 1)
            else:
                l.new(v, s)
        return q.outputs[2]
    d, s = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeShaderToRGB')
    d.inputs[0].default_value = (1, 1, 1, 1)
    l.new(d.outputs[0], s.inputs[0])
    bw = n.new('ShaderNodeRGBToBW'); l.new(s.outputs[0], bw.inputs[0])
    tc, sep = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ')
    l.new(tc.outputs['Window'], sep.inputs[0])
    no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 34; no.inputs['Detail'].default_value = 5
    l.new(tc.outputs['Window'], no.inputs['Vector'])
    grain = math_('SUBTRACT', no.outputs[0], .5)
    shade = math_('ADD', bw.outputs[0], math_('MULTIPLY', grain, rough))   # poszarpana granica cienia jak od pędzla
    soft = math_('MULTIPLY', math_('SUBTRACT', shade, .30), 9.0, True)
    light = math_('MULTIPLY', math_('SUBTRACT', shade, .86), 7.0, True)
    k = lambda f, b=0.0: tuple(min(1, v * f + w * b) for v, w in zip(c, (.5, .6, 1)))
    col = mix(soft, k(dark, .012), c)
    col = mix(light, col, tuple(min(1, v * 1.22 + .035) for v in c))
    if hatch:
        # ukośne kreski, grubsze w głębokim cieniu
        line = math_('SINE', math_('ADD', math_('MULTIPLY', math_('ADD', math_('MULTIPLY', sep.outputs[0], 1.75), sep.outputs[1]), 820), math_('MULTIPLY', grain, 5)))
        thick = math_('MULTIPLY', math_('SUBTRACT', .40, shade), 3.4)
        h = math_('MULTIPLY', math_('SUBTRACT', math_('ADD', line, thick), 1.02), 5.0, True)
        col = mix(math_('MULTIPLY', h, .72), col, INK)
    tone = math_('ADD', 1.0, math_('MULTIPLY', grain, .34))
    v = n.new('ShaderNodeVectorMath'); v.operation = 'SCALE'
    l.new(col, v.inputs[0]); l.new(tone, v.inputs['Scale'])
    l.new(v.outputs[0], em.inputs[0])


for k, c in {
    'skin': (.86, .63, .50), 'coat': (.025, .11, .15), 'lining': (.36, .035, .055), 'gold': (.72, .44, .12), 'linen': (.8, .76, .66), 'bone': (.80, .74, .60), 'demon': (.085, .03, .10), 'black': (.028, .026, .04),
    'leather': (.16, .065, .03), 'hair': (.86, .68, .36), 'hairD': (.36, .20, .065), 'sash': (.5, .07, .05), 'steel': (.4, .46, .5), 'wood': (.07, .035, .025),
}.items():
    ink(k, c, hatch=k != 'skin', dark={'skin': .74, 'hair': .6}.get(k, .42), rough=.05 if k == 'skin' else .22)
for k, c in {'line': INK, 'tusz': INK, 'white': (.93, .9, .84), 'whiteD': (.52, .55, .62), 'iris': (.10, .36, .72), 'irisD': (.025, .10, .30), 'brow': (.30, .16, .05), 'skinD': (.50, .27, .19), 'zar': (1, .10, .06), 'zarJ': (1, .62, .30), 'star': (.45, .95, .95), 'paper': (.69, .6, .44), 'deco': (.5, .37, .2), 'deco2': (.3, .05, .05)}.items():
    ink(k, c, flat=True)
MATS['line'].use_backface_culling = True
MATS['rock'] = MATS['skin']
LINE = .0042


def outline(o, t=LINE):
    o.data.materials.append(MATS['line'])
    m = o.modifiers.new('kontur', 'SOLIDIFY')
    m.thickness = t; m.offset = 1; m.use_flip_normals = True; m.material_offset = 1; m.use_rim = False
    return o


def part(shapes, mat, t=LINE, smooth=True):
    o = make(f'p_{mat}', *merge(shapes), mats=(mat,), smooth=smooth, fix=True)
    o.data.transform(TO_BLENDER)
    return outline(o, t) if t else o


def sheet(fn, nu=24, nv=12, th=.008):
    vs, fs, W = [], [], nu + 1
    for layer in (0, 1):
        for j in range(nv + 1):
            for i in range(W):
                p = fn(i / nu, j / nv)
                if layer:
                    d = Vector((p.x, 0, p.z)); p = p - (d.normalized() if d.length > .01 else Vector()) * th
                vs.append(p)
    q = W * (nv + 1)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i
            fs += [(a, b, c, d), (q + d, q + c, q + b, q + a)]
    edge = [(i, i + 1) for i in range(nu)] + [(nv * W + i + 1, nv * W + i) for i in range(nu)] + [((j + 1) * W, j * W) for j in range(nv)] + [(j * W + nu, (j + 1) * W + nu) for j in range(nv)]
    return vs, fs + [(b, a, q + a, q + b) for a, b in edge]


def ribbon(pts, w, n=20, thin=.3):
    """Spłaszczony pukiel: szeroki w jednej osi, cienki w drugiej, ze szpicem."""
    return tube(pts, lambda t: w * min(1, .45 + t * 2.4) * (1 - t) ** .62, n, 8)


# ---------- przekroje ciała
BODY = [(1.500, .052, .050), (1.470, .085, .062), (1.445, .155, .074), (1.40, .182, .092), (1.30, .172, .108), (1.20, .142, .100), (1.12, .120, .088), (1.04, .132, .098), (.96, .150, .110), (.88, .155, .112)]


def size(y):
    if y >= BODY[0][0]:
        return BODY[0][1:]
    for (y0, a0, b0), (y1, a1, b1) in zip(BODY, BODY[1:]):
        if y >= y1:
            k = (y0 - y) / (y0 - y1)
            k = k * k * (3 - 2 * k)
            return a0 + (a1 - a0) * k, b0 + (b1 - b0) * k
    return BODY[-1][1:]


def on(a, y, off=0.0):
    rx, rz = size(y)
    return Vector((math.sin(a) * (rx + off), y, math.cos(a) * (rz + off)))


# ---------- głowa: przekroje (wysokość, pół szerokości, przód, tył) i rysy rzutowane na powierzchnię
HEAD = [(1.823, .004, .020, .030), (1.818, .028, -.012, .052), (1.806, .048, -.038, .074), (1.788, .063, -.059, .092), (1.765, .0725, -.073, .104), (1.735, .0765, -.081, .109), (1.712, .0762, -.083, .106),
        (1.692, .0742, -.0805, .098), (1.670, .0705, -.0815, .084), (1.650, .0650, -.0825, .066), (1.632, .0570, -.0830, .046), (1.617, .0492, -.0828, .022), (1.604, .0378, -.0810, -.006), (1.595, .0255, -.0775, -.030), (1.589, .0100, -.0710, -.046), (1.587, .0010, -.0620, -.056)]


def row(y):
    if y >= HEAD[0][0]:
        return HEAD[0][1:]
    for k in range(len(HEAD) - 1):
        if y >= HEAD[k + 1][0]:
            q = [HEAD[max(0, min(len(HEAD) - 1, k + d))] for d in (-1, 0, 1, 2)]
            t = (q[1][0] - y) / (q[1][0] - q[2][0])
            return tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*(r[1:] for r in q)))
    return HEAD[-1][1:]


bell = lambda x, c, w: math.exp(-((x - c) / w) ** 2)


def skull(a, y, off=0.0):
    """Punkt na głowie: kąt 0 to przód, dodatni w stronę +x."""
    w, f, b = row(y)
    mid = min(b - .004, max(f + .004, .012 - max(0, 1.66 - y) * .75))
    s, c = math.sin(a), math.cos(a)
    e = .86 if c > 0 else 1.0                       # twarz trochę bardziej płaska niż elipsa
    x = math.copysign(abs(s) ** e, s) * (w + off)
    z = mid - c * ((mid - f) if c > 0 else (b - mid)) - c * off
    if c > 0 and not off:
        k = max(0, min(1, (1.700 - y) / .042)) * (1 if y > 1.658 else max(0, 1 - (1.658 - y) / .010))
        z -= .0165 * k ** 1.3 * bell(x, 0, .0062 + .0035 * k)                                         # nos
        z -= .0030 * bell(y, 1.6345, .0045) * bell(x, 0, .012) + .0034 * bell(y, 1.6255, .005) * bell(x, 0, .010)  # usta
        z += .0035 * bell(y, 1.690, .012) * (bell(x, .031, .016) + bell(x, -.031, .016))                          # oczodoły
    return Vector((x, y, z))


NU, NV = 128, 150
ys = [1.8229 - (1.8229 - 1.5871) * (.5 - .5 * math.cos(math.pi * v / NV)) for v in range(NV + 1)]
hv = [skull(math.tau * i / NU, y) for y in ys for i in range(NU)]
hf = [(j * NU + i, j * NU + (i + 1) % NU, (j + 1) * NU + (i + 1) % NU, (j + 1) * NU + i) for j in range(NV) for i in range(NU)] + [tuple(range(NU)), tuple(NV * NU + i for i in range(NU))]
TREE = BVHTree.FromPolygons(hv, hf)
part([(hv, hf)], 'skin', .0030)
part([tube([(0, 1.655, .030), (0, 1.58, .026), (0, 1.47, .022)], lambda t: .0355 + .006 * t * t, 12, 28)], 'skin', .0030)


def skin(x, y, off=.0012):
    p, *_ = TREE.ray_cast(Vector((x, y, -1)), Vector((0, 0, 1)))
    return (p or Vector((x, y, -.07))) + Vector((0, 0, -off))


def band(x0, x1, lo, up, mat, off, n=28, rows=5):
    """Pasek skóry między krzywymi lo(x) i up(x) pomalowany na jeden kolor."""
    vs, R_ = [], rows
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        a, b = lo(x), max(lo(x), up(x))
        vs += [skin(x, a + (b - a) * r / (R_ - 1), off) for r in range(R_)]
    fs = [(i * R_ + r, (i + 1) * R_ + r, (i + 1) * R_ + r + 1, i * R_ + r + 1) for i in range(n) for r in range(R_ - 1)]
    make('rys', vs, fs, mats=(mat,)).data.transform(TO_BLENDER)


def through(*q):
    """Gładka funkcja y(x) przez punkty podane rosnąco po x."""
    C = [(p.x, p.y) for p in curve([(x, y, 0) for x, y in q], 80)]

    def fn(x):
        for (x0, y0), (x1, y1) in zip(C, C[1:]):
            if x <= x1:
                return y0 + (y1 - y0) * max(0, min(1, (x - x0) / max(1e-9, x1 - x0)))
        return C[-1][1]
    return fn


def stroke(pts, w, mat='tusz', off=.0008):
    fn = through(*pts); a, b = pts[0][0], pts[-1][0]
    thick = lambda x: w * math.sin(math.pi * (.06 + .88 * (x - a) / (b - a))) ** .7
    band(a, b, lambda x: fn(x) - thick(x), lambda x: fn(x) + thick(x), mat, off, 24)


# oko: kształt liczony od środka, dodatnie x na zewnątrz
EX, EY = .0315, 1.6895
UPPER = through((-.0168, -.0038), (-.0110, .0040), (-.0020, .0078), (.0080, .0072), (.0168, .0012))
LOWER = through((-.0168, -.0038), (-.0090, -.0066), (.0010, -.0078), (.0100, -.0056), (.0168, .0012))
for s in (-1, 1):
    X = lambda x: s * (x - s * EX)                              # współrzędna strony -> współrzędna oka
    B = lambda a, b, lo, up, mat, off, n=28: band(s * (EX + a), s * (EX + b), lambda x: EY + lo(X(x)), lambda x: EY + up(X(x)), mat, off, n)
    evil = s > 0                                                # lewa połowa ekranu: oko demona (w wersji A zakryte maską)
    B(-.0168, .0168, LOWER, UPPER, 'tusz' if evil else 'white', .0008)
    B(-.0168, .0168, lambda x: UPPER(x) - .0022, UPPER, 'tusz' if evil else 'whiteD', .0010)                       # cień powieki
    circ = lambda cx, cy, rx, ry, sg: (lambda x: cy + sg * ry * math.sqrt(max(0, 1 - ((x - cx) / rx) ** 2)))

    def disc(cx, cy, rx, ry, mat, off, top=9.0):
        B(cx - rx, cx + rx, lambda x: max(LOWER(x), circ(cx, cy, rx, ry, -1)(x)), lambda x: min(UPPER(x), top, circ(cx, cy, rx, ry, 1)(x)), mat, off, 36)
    g = -s * .0006                                              # oba oczy patrzą w tę samą stronę
    disc(g, .0004, .0084, .0090, 'tusz', .0012)
    disc(g, .0003, .0074, .0080, 'zar' if evil else 'iris', .0016)
    B(g - .0074, g + .0074, lambda x: max(.0016, circ(g, .0003, .0074, .0080, -1)(x)), lambda x: min(UPPER(x), circ(g, .0003, .0074, .0080, 1)(x)), 'zar' if evil else 'irisD', .0019)
    disc(g, .0003, .0046, .0052, 'zarJ', .0020) if evil else None
    disc(g, .0006, .0012 if evil else .0030, .0074 if evil else .0034, 'tusz', .0022)
    disc(g - s * .0032, .0036, .0019, .0019, 'white', .0026)
    LASH = through((-.0172, -.0042), (-.0110, .0048), (-.0020, .0092), (.0085, .0094), (.0165, .0048), (.0205, .0036))
    LASHLO = through((-.0172, -.0048), (-.0110, .0038), (-.0020, .0074), (.0085, .0066), (.0165, .0008), (.0205, .0030))
    B(-.0172, .0205, LASHLO, LASH, 'tusz', .0030, 36)
    S = lambda pts, w, mat='tusz': stroke(sorted((s * (EX + x), EY + y) for x, y in pts), w, mat)
    S(((.0020, -.0084), (.0090, -.0070), (.0150, -.0020)), .0005)
    S(((-.0110, .0092), (-.0010, .0130), (.0100, .0128), (.0180, .0090)), .0005, 'skinD')          # załamanie powieki
    BROW = through((-.0165, .0168), (-.0050, .0192), (.0090, .0212), (.0235, .0160))
    B(-.0165, .0235, lambda x: BROW(x) - .0023 * (1 - ((x + .0165) / .040) ** 1.6) - .0002, lambda x: BROW(x) + .0016 * (1 - ((x + .0165) / .040) ** 2) + .0002, 'brow', .0012, 30)
stroke([(-.0060, 1.6512), (-.0015, 1.6494), (.0042, 1.6504)], .0007, 'skinD')
stroke([(-.0150, 1.6307), (-.0060, 1.6296), (0, 1.6301), (.0060, 1.6296), (.0155, 1.6314)], .0008)
stroke([(-.0062, 1.6205), (0, 1.6196), (.0062, 1.6205)], .0006, 'skinD')
for s in (-1, 1):
    part([ball((s * .0775, 1.680, .016), (.009, .024, .015), (0, s * .35, 0), 16)], 'skin', .0026)

# ---------- włosy: gładkie, jasne, przedziałek na środku, pasma opadają na boki jak zasłona
rnd = random.Random(4)
HC = Vector((0, 1.728, .016))


def lock(pts, w, flat=.30, n=26, sides=12, tip=2.6):
    """Pukiel: szeroki wzdłuż czaszki, cienki w głąb, zakończony miękkim szpicem."""
    C = curve(pts, n)
    vs, fs = [], []
    for i, p in enumerate(C):
        t = i / n
        d = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized()
        o = Vector((p.x, (p.y - HC.y) * .6, p.z - HC.z)); o = (o - d * o.dot(d)).normalized(); s = d.cross(o)
        r = w * min(1, .5 + t * 2.2) * (1 - t ** tip) ** .85 + .0002
        vs += [p + (s * math.cos(math.tau * k / sides) + o * math.sin(math.tau * k / sides) * flat) * r for k in range(sides)]
    for i in range(n):
        for k in range(sides):
            q = (k + 1) % sides
            fs.append((i * sides + k, i * sides + q, (i + 1) * sides + q, (i + 1) * sides + k))
    return vs, fs + [tuple(range(sides)), tuple(n * sides + k for k in range(sides))]


def hairline(a):
    k = abs(math.atan2(math.sin(a), math.cos(a))) / math.pi
    return 1.797 - .006 * math.cos(6 * a) - .10 * min(1, max(0, (k - .14) / .3)) - .085 * min(1, max(0, (k - .44) / .3))


part([sheet(lambda u, v: skull(u * math.tau, hairline(u * math.tau) * (1 - v) + 1.8228 * v, .006) + Vector((0, .008 * v, 0)), 72, 16, .004)], 'hairD', 0)
deg = math.radians
hair, under = [], []
for s in (-1, 1):
    S = lambda a, y, off: skull(s * deg(a), y, off)
    # tył i boki: długie gładkie pasma od przedziałka, końce podwinięte do karku
    for a, end, w in ((54, 1.640, .022), (69, 1.628, .025), (84, 1.618, .026), (103, 1.606, .027), (122, 1.596, .028), (141, 1.588, .029), (160, 1.582, .030), (176, 1.580, .028)):
        e = end + rnd.uniform(-.006, .006)
        z0 = -.016 + (a - 54) / 122 * .078
        low = lambda y: max(y, 1.650)
        base = S(a, 1.665, .016)
        hair.append(lock([(s * .003, 1.834 - max(0, z0 - .03) * .25, z0), S(a * .92, 1.816, .015), S(a, 1.775, .018), S(a, 1.715, .019), base, Vector((base.x * .93, e, base.z * (.92 if a > 100 else 1) - .002))], w))
    # ciemniejsze pasma pod spodem wypełniają szczeliny przy szyi
    for a in (72, 95, 115, 135, 155, 175):
        q = S(a, 1.67, .006)
        under.append(lock([S(a, 1.76, .008), S(a, 1.71, .010), q, Vector((q.x * .86, 1.598, q.z * .86))], .026))
    # zasłona z przodu: łuk od przedziałka nad czołem, potem w dół wzdłuż policzka
    V = lambda *p: [(s * x, y, z) for x, y, z in p]
    k = 1 if s > 0 else .94
    hair.append(lock(V((.003, 1.834, -.018), (.030, 1.836, -.050), (.062, 1.806, -.066), (.083, 1.750, -.056), (.087, 1.690, -.044), (.080, 1.632 * k + (1 - k) * 1.632, -.046)), .024))
    hair.append(lock(V((.002, 1.833, -.034), (.022, 1.837, -.068), (.050, 1.809, -.086), (.073, 1.758, -.084), (.0830, 1.698, -.070), (.077, 1.636 + (s < 0) * .010, -.074)), .019))
    hair.append(lock(V((.001, 1.830, -.046), (.013, 1.832, -.078), (.034, 1.807, -.098), (.058, 1.766, -.102), (.0745, 1.715, -.090), (.074, 1.668 + (s < 0) * .008, -.090)), .0125))
hair.append(lock([(.002, 1.829, -.050), (.008, 1.826, -.084), (.022, 1.800, -.104), (.040, 1.760, -.109), (.052, 1.712, -.104)], .0062))       # kilka luźnych kosmyków
hair.append(lock([(-.002, 1.829, -.050), (-.008, 1.824, -.085), (-.021, 1.798, -.104), (-.037, 1.756, -.108), (-.046, 1.704, -.104)], .0070))
part(under, 'hairD', .0026)
for h in hair:
    part([h], 'hair', .0026)
# ---------- dwie wersje twarzy; OBJ zapamiętuje, co należy do której
OBJ = {}


def grab(name, before):
    OBJ[name] = [o for o in scene.collection.objects if o not in before]


def vein(pts, w, mat, off=.0016):
    """Linia rysowana po skórze w dowolnym kierunku, coraz cieńsza."""
    part([tube([skin(p.x, p.y, off) for p in curve([(x, y, 0) for x, y in pts], 18)], lambda t: w * (1 - t) ** .7 + .0002, 18, 6)], mat, 0)


def horn(pts, w, mat, rings=0):
    part([tube([Vector(p) for p in pts], lambda t: w * (1 - t) ** .75 * (1 + .07 * math.sin(t * 60)) + .0004, 44, 14)], mat, .0032)
    C = curve(pts, 40)
    for r in range(rings):
        part([tube([C[4 + r * 4], C[5 + r * 4]], lambda t: w * 1.12 * (1 - (4 + r * 4) / 40) ** .75, 2, 16)], 'gold', .0022)


# --- B: demon przejmuje połowę twarzy
seen = set(scene.collection.objects)
jag = through((.004, 1.742), (.012, 1.716), (.018, 1.722), (.026, 1.733), (.036, 1.726), (.046, 1.744), (.058, 1.752), (.068, 1.752))
jagLo = through((.004, 1.740), (.012, 1.702), (.017, 1.678), (.025, 1.640), (.030, 1.652), (.037, 1.616), (.044, 1.636), (.052, 1.622), (.060, 1.646), (.068, 1.650))
band(.004, .0715, jagLo, jag, 'demon', .0005, 140, 60)
for q in (((.030, 1.680), (.033, 1.662), (.028, 1.648), (.031, 1.630)), ((.044, 1.684), (.052, 1.670), (.050, 1.655), (.056, 1.645)), ((.020, 1.706), (.014, 1.722), (.018, 1.738), (.012, 1.756)),
          ((.036, 1.712), (.042, 1.728), (.038, 1.742)), ((.033, 1.662), (.040, 1.652), (.042, 1.640))):
    vein(q, .0013, 'zar')
for q in (((.025, 1.642), (.021, 1.630), (.024, 1.618)), ((.005, 1.738), (-.004, 1.748), (-.003, 1.762)), ((.037, 1.618), (.034, 1.606), (.036, 1.599)), ((.052, 1.624), (.047, 1.612))):
    vein(q, .0012, 'demon')
horn([(.044, 1.780, -.060), (.074, 1.806, -.092), (.108, 1.840, -.084), (.120, 1.888, -.040), (.100, 1.930, -.004)], .0165, 'black', 2)
horn([(-.052, 1.794, -.062), (-.066, 1.804, -.076), (-.084, 1.824, -.078)], .0110, 'black', 0)
grab('B', seen)

# --- A: maska z kości
seen = set(scene.collection.objects)
TOPM = through((0, 1.748), (.14, 1.756), (.34, 1.776), (.62, 1.764), (1, 1.725))
BOTM = through((0, 1.643), (.10, 1.645), (.22, 1.650), (.40, 1.603), (.50, 1.622), (.62, 1.612), (.80, 1.655), (1, 1.690))


def mask(u, v, off=.0052):
    a = (u - .5) * 2 * deg(78); k = abs(u - .5) * 2
    y = TOPM(k) + (BOTM(k) - TOPM(k)) * v
    p = skull(a, y, off)
    n = max(0, min(1, (1.735 - y) / .085))
    p.z -= (.004 + .017 * n ** 1.5) * bell(p.x, 0, .0075 + .004 * n)                                   # ostry grzbiet nosa
    p.z -= .0045 * bell(y, 1.712 + abs(p.x) * .25, .007) * (1 - bell(p.x, 0, .004))                      # łuki brwiowe
    return p


mv, mf = sheet(mask, 110, 70, .004)
part([(mv, mf)], 'bone', .0032)
half = 111 * 71
TREE_SKIN, TREE = TREE, BVHTree.FromPolygons(mv[:half], [q for q in mf if max(q) < half])
for e in (lambda v: v * .030, lambda v: 1 - v * .030):     # złota krawędź u góry i na dole
    part([sheet(lambda u, v: mask(u, e(v), .0060), 110, 2, .006)], 'gold', .0018)
MLO = through((-.0200, -.0050), (-.0060, -.0085), (.0100, -.0040), (.0240, .0090))
MUP = through((-.0200, -.0044), (-.0060, .0050), (.0100, .0110), (.0240, .0096))
for s in (-1, 1):
    X = lambda x: s * (x - s * .0325)
    B = lambda a, b, lo, up, mat, off, n=36: band(s * (.0325 + a), s * (.0325 + b), lambda x: 1.688 + lo(X(x)), lambda x: 1.688 + up(X(x)), mat, off, n)
    B(-.0200, .0240, lambda x: MLO(x) - .0016, lambda x: MUP(x) + .0016, 'gold', .0006)
    B(-.0195, .0235, MLO, MUP, 'tusz', .0012)
    B(-.0130, .0150, lambda x: MLO(x) + .0034, lambda x: max(MLO(x) + .0034, MUP(x) - .0034), 'zar', .0018)
    B(-.0070, .0090, lambda x: MLO(x) + .0052, lambda x: max(MLO(x) + .0052, MUP(x) - .0050), 'zarJ', .0022)
    vein([(s * .031, 1.677), (s * .032, 1.655), (s * .036, 1.630), (s * .038, 1.612)], .0026, 'lining', .0006)   # czerwona smuga pod okiem
    vein([(s * .046, 1.684), (s * .050, 1.665), (s * .052, 1.645)], .0016, 'lining', .0006)
    horn([(s * .045, 1.790, -.090), (s * .052, 1.806, -.106), (s * .074, 1.846, -.108), (s * .080, 1.900, -.072), (s * .064, 1.945, -.040)], .0125, 'bone', 2)
vein([(0, 1.744), (0, 1.728), (0, 1.712)], .0034, 'lining', .0006)
vein([(.020, 1.699), (.015, 1.715), (.021, 1.727), (.016, 1.745), (.020, 1.758)], .0010, 'tusz', .0006)                  # pęknięcie
vein([(.021, 1.727), (.028, 1.735), (.030, 1.744)], .0008, 'tusz', .0006)
TREE = TREE_SKIN
grab('A', seen)

# głowa siedzi niżej w kołnierzu
for o in scene.collection.objects:
    o.data.transform(Matrix.Translation((0, 0, -.050)))
# ---------- nogi i wysokie buty
for s, knee, ank in ((-1, (-.088, .50, -.02), (-.098, .10, .022)), (1, (.098, .50, -.05), (.128, .10, -.07))):
    hip = Vector((s * .068, .95, .0)); knee, ank = Vector(knee), Vector(ank)
    part([tube([hip, hip.lerp(knee, .5) + Vector((s * .012, 0, -.012)), knee], lambda t: .082 - .034 * t, 12, 18)], 'black')
    shaft = [knee + Vector((0, .045, -.002)), knee + Vector((0, -.06, .0)), knee.lerp(ank, .4) + Vector((s * .004, 0, .02)), ank + Vector((0, -.045, .004))]
    part([tube(shaft, lambda t: .060 - .026 * t + .010 * math.sin(math.pi * min(1, t * 1.6)), 16, 18)], 'leather')
    fw = Vector((s * .28, 0, -1)).normalized()
    part([tube([ank + Vector((0, -.03, .012)), ank + Vector((0, -.068, 0)) + fw * .055, ank + Vector((0, -.084, 0)) + fw * .14, ank + Vector((0, -.088, 0)) + fw * .20], lambda t: .035 - .006 * t - .022 * max(0, t - .7) / .3, 12, 12)], 'leather')
    part([tube([ank + Vector((0, -.05, .02)), ank + Vector((0, -.1, .026))], lambda t: .022 - .004 * t, 3, 10)], 'black')
    # wywinięta cholewa ze szpicem z przodu i paski
    cuff = lambda u, v: knee + Vector((math.sin(u * math.tau) * (.064 + .012 * v), .052 - v * .04 + (.05 * max(0, math.cos(u * math.tau - math.pi)) ** 4 * (1 - v)), math.cos(u * math.tau) * (.062 + .012 * v)))
    part([sheet(cuff, 28, 4, .008)], 'gold')
    for q in (.42, .62):
        c = knee.lerp(ank, q) + Vector((0, 0, .012))
        part([tube([c + Vector((0, .011, 0)), c - Vector((0, .011, 0))], lambda t: .053 - .022 * q + .006, 2, 18)], 'black')
        part([ball(c + Vector((s * .03, 0, -.04)), (.012, .014, .008), n=10)], 'gold', .0022)

# ---------- kamizelka, koszula, żabot
part([sheet(lambda u, v: on(u * math.tau, 1.475 - v * .56, -.004), 40, 24, .02)], 'black')
for x in (-.026, .026):
    part([ball(on(FRONT + x / .11, 1.30 - i * .05, .002), (.0075, .0075, .005), n=10) for i in range(5)], 'gold', .0018)
part([sheet(lambda u, v: Vector(((u - .5) * (.05 + .065 * v) + .006 * math.sin(v * 20), 1.492 - v * .15, -.071 - .036 * math.sin(v * 2.1) - .010 * math.cos(u * 15) * (.3 + v) - .012 * math.sin(v * 17))), 22, 22, .006)], 'linen', .003)
part([ball((0, 1.478, -.083), (.017, .020, .010), n=16)], 'gold', .0025); part([ball((0, 1.478, -.092), (.009, .011, .006), n=12)], 'star', .0018)


# ---------- płaszcz: dopasowana góra, wysoki kołnierz, długie poły z fałdami
def opening(y):
    return .36 + .16 * max(0, (1.46 - y) / .34) * (y > 1.12) + (.16 + .75 * ((1.12 - max(y, .2)) / .7) ** .85 if y <= 1.12 else 0)


LEN = {'R': .36, 'L': .25}


def coat(u, v):
    side = u - .5
    end = LEN['R'] + (LEN['L'] - LEN['R']) * (math.sin(side * math.pi) * .5 + .5) + .10 * (abs(side) * 2) ** 3
    y = 1.462 + (end - 1.462) * v
    g = opening(y)
    a = FRONT + g + u * (math.tau - 2 * g)
    low = max(0, 1.12 - y)
    rx, rz = size(max(y, 1.12))
    f = .020 * math.cos(11 * a + .6) * min(1, low * 2.2) + .012 * math.sin(5 * a) * min(1, low * 2)
    vent = max(0, 1 - abs(side) / .035) * max(0, low - .18) * .22
    sway = low ** 1.5 * .10
    return Vector((math.sin(a) * (rx + .011 + low * .23 + f) + sway * .5, y + vent, math.cos(a) * (rz + .012 + low * .24 + f) + low ** 1.4 * .06))


part([sheet(coat, 96, 48, .009)], 'coat')
inner = sheet(lambda u, v: coat(.004 + u * .992, .36 + v * .635) * 1.0, 96, 34, .004)
part([([p - Vector((p.x, 0, p.z)).normalized() * .0115 for p in inner[0]], inner[1])], 'lining', 0)
part([sheet(lambda u, v: coat(u, .958 + v * .042) + Vector((coat(u, 1).x, 0, coat(u, 1).z)).normalized() * .004, 96, 3, .012)], 'gold', .003)
part([sheet(lambda u, v: coat(u, .915 + v * .012) + Vector((coat(u, 1).x, 0, coat(u, 1).z)).normalized() * .003, 96, 2, .006)], 'gold', 0)
for e in (0, 1):   # złote brzegi i guziki
    part([sheet(lambda u, v: coat(abs(e - u * .016), v * .99) + Vector((0, 0, -.004)), 3, 60, .014)], 'gold', .0028)
    part([ball(coat(abs(e - .036), v) + Vector((0, 0, -.006)), (.009, .009, .006), n=10) for v in (.08, .13, .18, .23, .28)], 'gold', .002)


def collar(u, v):
    a = FRONT + .62 + u * (math.tau - 1.24)
    back = .5 + .5 * math.cos(a)
    r = .064 + .036 * v + .010 * v * v
    return Vector((math.sin(a) * r * 1.12, 1.452 + v * (.075 + .045 * back), .016 + math.cos(a) * r))


part([sheet(collar, 40, 10, .007)], 'coat')
part([sheet(lambda u, v: collar(u, .86 + .14 * v) * 1.0 + Vector((0, .001, 0)), 40, 2, .013)], 'gold', .003)

# ---------- pas, szarfa, astrolabium przy boku
part([sheet(lambda u, v: on(u * math.tau, 1.135 - v * .038, .019), 40, 3, .02)], 'leather')
part([sheet(lambda u, v: on(u * math.tau, 1.095 - v * .02 - .035 * (.5 + .5 * math.sin(u * math.tau)), .024), 40, 2, .014)], 'gold', .003)
part([ball(on(FRONT, 1.117, .026), (.024, .022, .010), n=18)], 'gold', .003); part([ball(on(FRONT, 1.117, .036), (.011, .010, .006), n=12)], 'line', 0)
for q, L in ((.0, .46), (.10, .34)):
    part([sheet(lambda u, v: Vector((.112 + q * .35 + (u - .5) * (.045 + .05 * v) + .03 * v + .010 * math.sin(v * 9 + q * 30), 1.11 - L * v - .02 * abs(u - .5) * 2, -.095 - .055 * v - .012 * math.sin(v * 8 + u * 4 + q * 20))), 8, 22, .005)], 'sash', .003)


def ring(c, r, t, M=Matrix.Identity(4), k=32):
    pts = [Vector(c) + (M @ Vector((math.cos(i / k * 6.2832) * r, math.sin(i / k * 6.2832) * r, 0))) for i in range(k + 1)]
    return tube(pts, lambda _: t, k * 2, 7)


AST = Vector((-.165, .93, -.12))
part([tube([on(FRONT + .75, 1.10, .02), AST + Vector((.0, .06, 0))], lambda t: .0025, 4, 5)], 'gold', .0015)
part([ring(AST, .05, .005), ring(AST, .032, .0032, Euler((.5, .9, 0)).to_matrix().to_4x4()), ring(AST, .040, .0028, Euler((1.1, 0, .3)).to_matrix().to_4x4())], 'gold', .0022)
part([ball(AST, (.011, .011, .011), n=12)], 'star', .002)


# ---------- ręce: bufka, wąski rękaw, mankiet z falbaną, smukła dłoń
def arm(s, sh, el, wr, hand_dir, grip=False):
    sh, el, wr = Vector(sh), Vector(el), Vector(wr)
    part([tube([sh + Vector((-s * .022, .012, 0)), sh.lerp(el, .28) + Vector((s * .014, 0, 0)), sh.lerp(el, .52)], lambda t: .050 + .022 * math.sin(math.pi * min(1, t * 1.05)) + .0035 * math.sin(t * 40), 18, 20)], 'coat')
    part([tube([sh.lerp(el, .46), sh.lerp(el, .52)], lambda t: .050, 2, 18)], 'gold', .003)
    part([tube([sh.lerp(el, .45), el, wr], lambda t: .043 - .012 * t, 18, 16)], 'black' if s < 0 else 'coat')
    d = (wr - el).normalized()
    part([tube([wr - d * .085, wr - d * .012], lambda t: .038 + .014 * (1 - t), 5, 18)], 'lining'); part([tube([wr - d * .090, wr - d * .078], lambda t: .0555, 2, 18)], 'gold', .003)
    side = d.cross(Vector((0, 0, 1))).normalized(); up = d.cross(side)
    part([sheet(lambda u, v: wr - d * .016 + d * v * .036 + (side * math.cos(u * 6.2832) + up * math.sin(u * 6.2832)) * (.030 + .016 * v + .006 * math.cos(u * 56) * v), 64, 4, .003)], 'linen', .0022)
    h = Vector(hand_dir).normalized(); pal = wr + d * .02
    w = h.cross(Vector((0, 1, 0)) if abs(h.y) < .8 else Vector((0, 0, -1))).normalized(); n = h.cross(w)
    g = [tube([pal, pal + h * .03, pal + h * .058], lambda t: .019 + .006 * math.sin(t * 3), 6, 12)]
    for i, L in enumerate((.052, .060, .056, .044)):
        o = pal + h * .058 + w * (i - 1.5) * .0118
        c = 1.0 if grip else .25
        g.append(tube([o, o + h * L * (.5 - .12 * c) + n * L * .28 * c, o + h * L * (1 - .78 * c) + n * L * (.75 * c)], lambda t: .0072 - .0022 * t, 8, 8))
    o = pal + h * .018 - w * .018
    g.append(tube([o, o + h * .026 - w * .014 + n * .008, o + h * .05 - w * .008 + n * (.024 if grip else .006)], lambda t: .0082 - .0025 * t, 7, 8))
    part(g, 'black' if s > 0 else 'skin', .0028)
    return pal + h * .05


hold = arm(1, (.172, 1.405, .004), (.292, 1.205, .03), (.315, 1.13, -.185), (.05, .12, -1), True)
free = arm(-1, (-.172, 1.405, .004), (-.262, 1.165, .035), (-.325, 1.02, -.12), (-.35, -.25, -1))

# ---------- półpeleryna na lewym ramieniu: ciężki materiał, złoty haft, podszewka
def mantle(u, v):
    a = 2.05 + u * -3.75 + .55 * math.pi      # od mostka przez lewe ramię na plecy
    a = FRONT + .42 + u * 3.15
    y = 1.468 - v * (.62 - .10 * math.cos(u * 3.1) + .10 * u)
    rx, rz = size(max(y, 1.40))
    f = .016 * math.cos(15 * a) * v + .010 * math.sin(7 * a + 1) * v
    out = max(0, -math.sin(a)) ** 1.5                           # miejsce na ramię
    return Vector((math.sin(a) * (rx + .022 + .055 * v ** .7 + f + out * .118 * min(1, .25 + v * 5)), y, math.cos(a) * (rz + .026 + .105 * v ** .9 + f) + .03 * v * v))


part([sheet(mantle, 72, 30, .008)], 'lining')
part([sheet(lambda u, v: mantle(u, .93 + .07 * v) + Vector((mantle(u, 1).x, 0, mantle(u, 1).z)).normalized() * .004, 72, 3, .012)], 'gold', .003)
part([sheet(lambda u, v: mantle(u, .865 + .016 * v) + Vector((mantle(u, 1).x, 0, mantle(u, 1).z)).normalized() * .003, 72, 1, .006)], 'gold', 0)
part([sheet(lambda u, v: mantle(abs(1 - u * .03), v) + Vector((0, 0, .004)), 3, 24, .012)], 'gold', .003)
for k in range(9):   # haft: gwiazdy
    u = .08 + k * .105
    c = mantle(u, .74) ; o = Vector((c.x, 0, c.z)).normalized()
    t = Vector((o.z, 0, -o.x))
    st = [c + o * .008 + (t * math.cos(q) + Vector((0, 1, 0)) * math.sin(q)) * (.022 if i % 2 == 0 else .007) for i, q in enumerate(math.tau * i / 8 + math.pi / 2 for i in range(8))]
    make('haft', [c + o * .010] + st, [(0, 1 + i, 1 + (i + 1) % 8) for i in range(8)], mats=('gold',)).data.transform(TO_BLENDER)
part([ball((-.118, 1.452, -.07), (.026, .026, .012), n=18)], 'gold', .003); part([ball((-.118, 1.452, -.08), (.012, .012, .008), n=12)], 'star', .002)
for q in (0, 1):
    part([tube([(-.11, 1.447, -.08), (-.02, 1.40 - q * .03, -.118), (.075, 1.415 - q * .02, -.107), (.145, 1.447, -.06)], lambda t: .0033, 20, 5)], 'gold', .0018)
part([ball((.148, 1.45, -.055), (.016, .016, .010), n=14)], 'gold', .0025)

# ---------- kostur: włócznia z pierścieniami astrolabium
seen = set(scene.collection.objects)
AX = Vector((hold.x + .012, 0, hold.z + .016))
at = lambda y, x=0, z=0: AX + Vector((x, y, z))
part([tube([at(.02), at(.8), at(1.62)], lambda t: .0115, 10, 10)], 'wood')
part([tube([at(y0), at(y1)], lambda t: r, 3, 12) for y0, y1, r in ((.03, .10, .015), (1.0, 1.012, .016), (1.22, 1.232, .016), (1.50, 1.60, .017), (1.60, 1.615, .024))] + [tube([at(.04), at(-.05)], lambda t: .015 * (1 - t), 3, 8)], 'gold', .0026)
C = at(1.80)
part([ring(C, .15, .0075), ring(C, .112, .0045, Euler((.35, .8, 0)).to_matrix().to_4x4()), ring(C, .130, .004, Euler((1.15, .2, .4)).to_matrix().to_4x4())], 'gold', .003)
part([tube([C + Vector((math.cos(q) * .15, math.sin(q) * .15, 0)), C + Vector((math.cos(q) * L, math.sin(q) * L, 0))], lambda t: .009 * (1 - t) + .001, 4, 6) for q, L in ((math.pi / 2, .27), (math.pi * .25, .19), (math.pi * .75, .19), (0, .2), (math.pi, .2))], 'gold', .0026)
star = lambda c, r, t: ([Vector(c) + Vector((math.cos(q) * (r if i % 2 == 0 else r * .26), math.sin(q) * (r * 1.35 if i % 4 == 2 else r if i % 2 == 0 else r * .26), 0)) for i, q in enumerate(math.tau * i / 8 for i in range(8))] + [Vector(c) + Vector((0, 0, t)), Vector(c) - Vector((0, 0, t))], [(i, (i + 1) % 8, 8) for i in range(8)] + [((i + 1) % 8, i, 9) for i in range(8)])
part([star(C, .062, .018)], 'star', .003, False)
for s, L in ((-1, .34), (1, .27)):
    part([sheet(lambda u, v: at(1.53 - L * v, s * .016 + (u - .5) * .030 + s * .05 * math.sin(v * 3.4) , -.014 - .03 * v + .02 * math.sin(v * 7 + s)), 4, 18, .004)], 'sash', .0026)
for i in range(7):   # iskry nad wolną dłonią
    q = i * 2.4
    part([star(free + Vector((math.cos(q) * (.02 + .010 * i), .07 + .028 * i, math.sin(q) * .03 - .02)), .020 - .0016 * i, .005)], 'star', 0, False)

grab('kostur', seen)

# ---------- plansza
special = {o for q in OBJ.values() for o in q}
common = [o for o in scene.collection.objects if o not in special]
HEROES = {}
for key, sets in {'A': ('A', 'kostur'), 'B': ('B', 'kostur'), 'a': ('A',), 'b': ('B',)}.items():   # małe litery: portret bez kostura
    HEROES[key] = bpy.data.collections.new('mag' + key)
    for o in common + [o for q in sets for o in OBJ[q]]:
        HEROES[key].objects.link(o)
for o in list(scene.collection.objects):
    scene.collection.objects.unlink(o)


def place_hero(key, x, z, rot, k=1.0, y=0.0):
    e = bpy.data.objects.new('mag', None); e.instance_type = 'COLLECTION'; e.instance_collection = HEROES[key]
    e.location = (x, y, z); e.rotation_euler = (0, 0, rot); e.scale = (k, k, k)
    scene.collection.objects.link(e)


# w Blenderze postać patrzy w +y, kamera stoi po stronie -y; dalszy portret stoi za bliższym
place_hero('a', -1.50, -2.80, math.pi + .34, 2.45, -1.2)
place_hero('b', -.42, -2.80, math.pi + .34, 2.45, .6)
place_hero('A', .88, 0, math.pi + .30)
place_hero('B', 1.66, 0, math.pi + .30)


def label(txt, x, z):
    c = bpy.data.curves.new('t', 'FONT'); c.body = txt; c.size = .26; c.align_x = 'CENTER'; c.materials.append(MATS['tusz'])
    o = bpy.data.objects.new('tlo_t', c); o.location = (x, -4, z); o.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(o)


label('A', -1.95, 2.0); label('B', -.87, 2.0)

def flat(vs, fs, mat, y):
    me = bpy.data.meshes.new('tlo'); me.from_pydata([(x, y, z) for x, z in vs], [], fs); me.materials.append(MATS[mat])
    scene.collection.objects.link(bpy.data.objects.new('tlo', me))


def circle(cx, cz, r, w, mat, y=3.0, k=96):
    flat([(cx + math.cos(i / k * 6.2832) * q, cz + math.sin(i / k * 6.2832) * q) for q in (r, r - w) for i in range(k)], [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], mat, y)


flat([(.05, -.6), (-.85, -.6), (.15, 3), (1.05, 3)], [(0, 1, 2, 3)], 'deco2', 3.4)
for r, w in ((.98, .014), (.93, .004), (.66, .006), (.30, .004)):
    circle(1.12, 1.12, r, w, 'deco')
for i in range(48):
    q, r0, r1 = i / 48 * 6.2832, .93, .90 if i % 4 else .84
    c, s = math.cos(q), math.sin(q); t = .003
    flat([(1.12 + c * r0 - s * t, 1.12 + s * r0 + c * t), (1.12 + c * r0 + s * t, 1.12 + s * r0 - c * t), (1.12 + c * r1 + s * t, 1.12 + s * r1 - c * t), (1.12 + c * r1 - s * t, 1.12 + s * r1 + c * t)], [(0, 1, 2, 3)], 'deco', 3.0)
for i in range(8):
    q = i / 8 * 6.2832 + .2
    circle(1.12 + math.cos(q) * .66, 1.12 + math.sin(q) * .66, .05 + .02 * (i % 3), .005, 'deco')

ink('tlo', (.66, .55, .38), hatch=False, flat=False)
scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True
bg = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (.60, .50, .35, 1); bg.inputs[1].default_value = 1
# tło nie może rozjaśniać cieni na postaci: świat widoczny tylko dla kamery
wn, wl = scene.world.node_tree.nodes, scene.world.node_tree.links
lp, dim, mx = wn.new('ShaderNodeLightPath'), wn.new('ShaderNodeBackground'), wn.new('ShaderNodeMixShader')
dim.inputs[0].default_value = (.10, .11, .14, 1)
wl.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); wl.new(dim.outputs[0], mx.inputs[1]); wl.new(bg.outputs[0], mx.inputs[2])
wl.new(mx.outputs[0], next(n for n in wn if n.type == 'OUTPUT_WORLD').inputs[0])

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.0; sun.data.angle = .01; sun.rotation_euler = (.82, -.62, 0)
scene.collection.objects.link(sun)
cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.35
cam.location = (.02, -12, 1.5); cam.rotation_euler = (math.pi / 2 - .035, 0, 0)
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 2200, 1200
scene.render.filepath = os.path.join(HERE_K, 'mag_tusz.png')
if '--' in sys.argv:   # szybki podgląd samej głowy: -- folder
    for e in [o for o in scene.collection.objects if o.name.startswith(('mag', 'tlo'))]:
        bpy.data.objects.remove(e)
    for key, x, r in (('a', -.52, 0), ('a', -.17, .6), ('b', .17, 0), ('b', .52, .6)):
        place_hero(key, x, 0, math.pi + r)
    cam.data.ortho_scale = 1.4; cam.location = (0, -6, 1.82); scene.render.resolution_y = 700
    scene.render.filepath = os.path.join(sys.argv[-1], 'glowa.png')
bpy.ops.render.render(write_still=True)
print('GOTOWE')
