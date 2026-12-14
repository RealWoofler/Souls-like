"""Buduje zamaskowanego maga i zapisuje mag.glb (gra) oraz mag.blend (do oglądania).

Uruchomienie:  blender.exe --background --factory-startup --python modele/mag.py [-- folder_na_podglad]

Wygląd według modele/koncepty/mag_tusz.png (wersja A). Mag patrzy w stronę -z, prawa ręka jest po stronie +x.
Część nazwy przed "_" to ruchoma grupa w src/player.js; tkaniny (tails, cape) faluje gra. Poprzedni mag: stary_mag/.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *
from mathutils.bvhtree import BVHTree

materials({
    'skin': (.86, .63, .50), 'coat': (.03, .15, .21), 'lining': (.40, .04, .06), 'gold': (.8, .45, .1), 'linen': (.8, .76, .66), 'black': (.028, .026, .04), 'leather': (.16, .065, .03),
    'pioro': (.05, .04, .09), 'pioroJ': (.12, .10, .20),
    'hair': (.86, .68, .36), 'hairD': (.36, .20, .065), 'sash': (.5, .07, .05), 'wood': (.07, .035, .025), 'bone': (.80, .74, .60), 'tusz': (.01, .008, .015), 'zar': (1, .1, .06), 'zarJ': (1, .6, .3), 'crystal': (.1, .8, 1),
}, glow=('crystal', 'zar', 'zarJ'))

MATS['tusz'].use_backface_culling = True   # kontur to skorupa widoczna tylko od środka

# środki ruchomych grup; ręce, kostur i kryształ modeluje się od razu w ich własnym układzie
PIVOT = {'head': (0, 1.45, .02), 'tails': (0, 1.10, 0), 'cape': (0, 1.46, 0), 'bootL': (-.068, .93, 0), 'bootR': (.068, .93, 0),
         'shinL': (-.085, .50, -.025), 'shinR': (.085, .50, -.025), 'foreL': (-.035, -.27, .035), 'foreR': (.035, -.27, .035)}
FRONT = math.pi
GROUP, SHIFT = 'body', Vector((0, 0, 0))
_tube = tube


def group(name, shift=(0, 0, 0)):
    """Wszystko, co powstanie potem, trafia do tej grupy."""
    global GROUP, SHIFT
    GROUP, SHIFT = name, Vector(shift) - Vector(PIVOT.get(name, (0, 0, 0)))


def tube(pts, radius, n=14, sides=10):
    """Jak w klockach, ale bez minimalnej grubości (tu są cienkie rzeczy)."""
    v, f = _tube([Vector(p) * 40 for p in pts], lambda t: radius(t) * 40, n, sides)
    return [p / 40 for p in v], f


def part(shapes, mat, line=0, smooth=True):
    """Jedna część w bieżącej grupie; line > 0 dodaje kontur tuszu (odwrócona, pogrubiona skorupa)."""
    o = make(f'{GROUP}_{mat}', *merge(shapes), mats=(mat,), smooth=smooth, fix=True)
    o.data.transform(Matrix.Translation(SHIFT))
    if line:
        me = o.data; me.update()
        make(f'{GROUP}_kontur', [v.co + v.normal * line for v in me.vertices], [tuple(reversed(p.vertices)) for p in me.polygons], mats=('tusz',), smooth=True)
    return o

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


def plume(pts, w, th=.16, n=10):
    """Pióro: płaskie, z grzbietem pośrodku i ściętym szpicem; szeroka strona patrzy na zewnątrz."""
    C = curve(pts, n)
    vs, fs = [], []
    for i, p in enumerate(C):
        t = i / n
        d = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized()
        o = Vector((p.x, .12, p.z)); o = (o - d * o.dot(d)).normalized(); s = d.cross(o)
        r = w * (min(1, .45 + t * 2.4) * (1 - max(0, (t - .55) / .45) ** 1.7) + .02)
        vs += [p + s * r, p + o * r * th * 2, p - s * r, p - o * r * th]
    for i in range(n):
        for k in range(4):
            q = (k + 1) % 4
            fs.append((i * 4 + k, i * 4 + q, (i + 1) * 4 + q, (i + 1) * 4 + k))
    return vs, fs + [(0, 1, 2, 3), tuple(n * 4 + k for k in (3, 2, 1, 0))]


def talon(pts, w, n=10, sides=7):
    """Kościany kolec lub szpon."""
    return tube(pts, lambda t: w * (1 - t) ** .8 + .0006, n, sides)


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


group('head', (0, -.05, 0))
NU, NV = 48, 44
ys = [1.8229 - (1.8229 - 1.5871) * (.5 - .5 * math.cos(math.pi * v / NV)) for v in range(NV + 1)]
hv = [skull(math.tau * i / NU, y) for y in ys for i in range(NU)]
hf = [(j * NU + i, j * NU + (i + 1) % NU, (j + 1) * NU + (i + 1) % NU, (j + 1) * NU + i) for j in range(NV) for i in range(NU)] + [tuple(range(NU)), tuple(NV * NU + i for i in range(NU))]
TREE = BVHTree.FromPolygons(hv, hf)
part([(hv, hf)], 'skin', .004)
part([tube([(0, 1.655, .030), (0, 1.58, .026), (0, 1.47, .022)], lambda t: .0355 + .006 * t * t, 6, 16)], 'skin')


def skin(x, y, off=.0012):
    p, *_ = TREE.ray_cast(Vector((x, y, -1)), Vector((0, 0, 1)))
    return (p or Vector((x, y, -.07))) + Vector((0, 0, -off))


def band(x0, x1, lo, up, mat, off, n=20, rows=4):
    """Pasek powierzchni między krzywymi lo(x) i up(x) pomalowany na jeden kolor, zawsze przodem do widza."""
    vs = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        a, b = lo(x), max(lo(x), up(x))
        vs += [skin(x, a + (b - a) * r / (rows - 1), off) + SHIFT for r in range(rows)]
    fs = [(i * rows + r, (i + 1) * rows + r, (i + 1) * rows + r + 1, i * rows + r + 1) for i in range(n) for r in range(rows - 1)]
    make(f'{GROUP}_{mat}', vs, fs if x1 < x0 else [tuple(reversed(f)) for f in fs], mats=(mat,))

def through(*q):
    """Gładka funkcja y(x) przez punkty podane rosnąco po x."""
    C = [(p.x, p.y) for p in curve([(x, y, 0) for x, y in q], 80)]

    def fn(x):
        for (x0, y0), (x1, y1) in zip(C, C[1:]):
            if x <= x1:
                return y0 + (y1 - y0) * max(0, min(1, (x - x0) / max(1e-9, x1 - x0)))
        return C[-1][1]
    return fn


fn = through((-.0150, 1.6307), (-.0060, 1.6296), (0, 1.6301), (.0060, 1.6296), (.0155, 1.6314))
band(-.0150, .0155, lambda x: fn(x) - .0009, lambda x: fn(x) + .0009, 'tusz', .0012)

# ---------- włosy
rnd = random.Random(4)
HC = Vector((0, 1.728, .016))

def lock(pts, w, flat=.30, n=13, sides=8, tip=2.6):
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


part([sheet(lambda u, v: skull(u * math.tau, hairline(u * math.tau) * (1 - v) + 1.8228 * v, .006) + Vector((0, .008 * v, 0)), 36, 8, .004)], 'hairD')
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
part(under, 'hairD', .004)
part(hair, 'hair', .0045)

def vein(pts, w, mat, off=.0016):
    """Linia rysowana po skórze w dowolnym kierunku, coraz cieńsza."""
    part([tube([skin(p.x, p.y, off) for p in curve([(x, y, 0) for x, y in pts], 10)], lambda t: w * (1 - t) ** .7 + .0002, 10, 5)], mat)


def horn(pts, w, mat, rings=0):
    part([tube([Vector(p) for p in pts], lambda t: w * (1 - t) ** .75 * (1 + .07 * math.sin(t * 60)) + .0004, 26, 10)], mat, .0045)
    C = curve(pts, 40)
    for r in range(rings):
        part([tube([C[4 + r * 4], C[5 + r * 4]], lambda t: w * 1.12 * (1 - (4 + r * 4) / 40) ** .75, 2, 12)], 'gold', .003)


# ---------- maska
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


mv, mf = sheet(mask, 64, 40, .004)
part([(mv, mf)], 'bone', .0045)
half = 65 * 41
TREE = BVHTree.FromPolygons(mv[:half], [q for q in mf if max(q) < half])
for e in (lambda v: v * .030, lambda v: 1 - v * .030):     # złota krawędź u góry i na dole
    part([sheet(lambda u, v: mask(u, e(v), .0060), 64, 2, .006)], 'gold')
MLO = through((-.0200, -.0050), (-.0060, -.0085), (.0100, -.0040), (.0240, .0090))
MUP = through((-.0200, -.0044), (-.0060, .0050), (.0100, .0110), (.0240, .0096))
for s in (-1, 1):
    X = lambda x: s * (x - s * .0325)
    B = lambda a, b, lo, up, mat, off, n=24: band(s * (.0325 + a), s * (.0325 + b), lambda x: 1.688 + lo(X(x)), lambda x: 1.688 + up(X(x)), mat, off, n)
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

# ---------- nogi i wysokie buty
for s, k in ((-1, 'L'), (1, 'R')):
    group('boot' + k)
    hip, knee, ank = Vector((s * .068, .95, 0)), Vector((s * .085, .50, -.025)), Vector((s * .095, .10, .012))
    part([tube([hip, hip.lerp(knee, .5) + Vector((s * .010, 0, -.012)), knee], lambda t: .082 - .030 * t, 8, 14), ball(knee, (.054, .054, .054), n=14)], 'black')
    group('shin' + k)
    fw = Vector((s * .18, 0, -1)).normalized()
    shaft = [knee + Vector((0, .045, -.002)), knee + Vector((0, -.06, 0)), knee.lerp(ank, .4) + Vector((0, 0, .02)), ank + Vector((0, -.045, .004))]
    part([tube(shaft, lambda t: .060 - .026 * t + .010 * math.sin(math.pi * min(1, t * 1.6)), 12, 14),
          tube([ank + Vector((0, -.03, .012)), ank + Vector((0, -.062, 0)) + fw * .055, ank + Vector((0, -.072, 0)) + fw * .14, ank + Vector((0, -.076, 0)) + fw * .20], lambda t: .035 - .006 * t - .022 * max(0, t - .7) / .3, 9, 10)], 'leather', .003)
    side = Vector((-fw.z, 0, fw.x))
    foot = ank + Vector((0, -.097, 0))
    part([tube([foot - fw * .022, foot + fw * .07, foot + fw * .15, foot + fw * .205], lambda t: .030 - .004 * t - .014 * max(0, t - .75) / .25, 10, 8)], 'black')          # podeszwa
    part([sheet(lambda u, v: foot + fw * (.150 + .058 * math.cos((u - .5) * 2.9)) + side * .034 * math.sin((u - .5) * 2.9) + Vector((0, .010 + .030 * v, 0)) - fw * .030 * v * math.cos((u - .5) * 2.9), 14, 3, .006)], 'gold')   # okuty nosek
    # nagolennik: kość w złotej ramie, z grzbietem i kolcem na kolanie
    plate = lambda u, v, d=0: knee.lerp(ank, .10 + .62 * v) + Vector((math.sin((u - .5) * (2.2 - .9 * v)) * (.068 - .020 * v + d), 0, -math.cos((u - .5) * (2.2 - .9 * v)) * (.070 - .020 * v + d) - .012 * (1 - abs(u - .5) * 2) + .016 * v))
    part([sheet(plate, 16, 12, .007)], 'bone', .0028)
    part([sheet(lambda u, v: plate(e + (u - .5) * .07, v, .003), 2, 12, .008) for e in (.035, .965)] + [sheet(lambda u, v: plate(u, e + .035 * v, .003), 16, 1, .008) for e in (0, .965)], 'gold')
    part([talon([knee + Vector((0, .020, -.066)), knee + Vector((0, .055, -.098)), knee + Vector((0, .105, -.100))], .019)], 'bone', .0028)
    part([tube([plate(.5 + q, v, .005) for q, v in zz], lambda t: .0026 * (1 - t) ** .6 + .0004, 10, 4) for zz in (((.02, .12), (-.10, .25), (.03, .38), (-.07, .52), (.0, .68)), ((-.10, .25), (-.22, .33), (-.26, .44)))], 'zar')
    cuff = lambda u, v: knee + Vector((math.sin(u * math.tau) * (.064 + .012 * v), .052 - v * .04 + (.05 * max(0, math.cos(u * math.tau - math.pi)) ** 4 * (1 - v)), math.cos(u * math.tau) * (.062 + .012 * v)))
    part([sheet(cuff, 24, 2, .008)] + [ball(knee.lerp(ank, q) + Vector((s * .052, 0, .012)), (.008, .016, .012), n=8) for q in (.42, .62)], 'gold', .002)
    part([tube([knee.lerp(ank, q) + Vector((0, d, .012)) for d in (.011, -.011)], lambda t: .059 - .022 * q, 2, 14) for q in (.42, .62)] + [tube([ank + Vector((0, -.05, .02)), ank + Vector((0, -.095, .026))], lambda t: .022 - .004 * t, 2, 8)], 'black')

# ---------- tułów: kamizelka, żabot, góra płaszcza, kołnierz
group('body')
part([sheet(lambda u, v: on(u * math.tau, 1.475 - v * .56, -.004), 32, 14, .02)], 'black')
part([ball(on(FRONT + x / .11, 1.30 - i * .05, .002), (.0085, .0085, .005), n=8) for x in (-.026, .026) for i in range(4)], 'gold')
part([sheet(lambda u, v: Vector(((u - .5) * (.05 + .065 * v) + .006 * math.sin(v * 20), 1.492 - v * .15, -.071 - .036 * math.sin(v * 2.1) - .010 * math.cos(u * 15) * (.3 + v) - .012 * math.sin(v * 17))), 14, 14, .006)], 'linen', .004)
part([ball((0, 1.478, -.083), (.017, .020, .010), n=12), ball((-.118, 1.452, -.07), (.026, .026, .012), n=12), ball((.148, 1.45, -.055), (.016, .016, .010), n=10)], 'gold', .003)
part([ball((0, 1.478, -.092), (.009, .011, .006), n=10), ball((-.118, 1.452, -.08), (.012, .012, .008), n=10)], 'crystal')
part([tube([(-.11, 1.447, -.08), (-.02, 1.40 - q * .03, -.118), (.075, 1.415 - q * .02, -.107), (.145, 1.447, -.06)], lambda t: .004, 14, 5) for q in (0, 1)], 'gold')
# zapinka peleryny: mała rogata czaszka z tej samej kości co maska
c = Vector((-.118, 1.448, -.088))
part([ball(c, (.023, .027, .014), n=14), ball(c + Vector((0, -.024, -.002)), (.013, .012, .010), n=10)] + [talon([c + Vector((s * .015, .016, 0)), c + Vector((s * .036, .030, -.004)), c + Vector((s * .038, .058, .004))], .0075) for s in (-1, 1)], 'bone', .0025)
part([ball(c + Vector((s * .0095, .001, -.0125)), (.0055, .0042, .004), n=8) for s in (-1, 1)], 'zar')

# pióra na ramionach: trzy rzędy od lewego ramienia przez plecy do prawej łopatki
rnd2 = random.Random(11)
for mat, sel in (('pioro', 0), ('pioroJ', 1)):
    quills = []
    for row_, (n, r1, drop, w, lift) in enumerate(((17, .262, .185, .027, 0), (15, .232, .130, .025, .012), (13, .195, .080, .022, .024))):
        for i in range(n):
            if (i + row_) % 2 != sel:
                continue
            a = -2.25 + 3.35 * i / (n - 1) + rnd2.uniform(-.04, .04)
            k = 1 + rnd2.uniform(-.10, .14)
            arm = .035 * max(0, -math.sin(a)) ** 2
            P = lambda r, y: Vector((math.sin(a) * (r + arm), y, math.cos(a) * r * .80 + .012))
            quills.append(plume([P(.085, 1.478 + lift * .5), P(.15 + arm, 1.478 + lift), P(r1 * .93, 1.440 + lift - drop * .25), P(r1 * 1.05 * k, 1.440 + lift - drop * k)], w))
    part(quills, mat, .0028, False)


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


def collar(u, v):
    a = FRONT + .62 + u * (math.tau - 1.24)
    back = .5 + .5 * math.cos(a)
    r = .064 + .036 * v + .010 * v * v
    return Vector((math.sin(a) * r * 1.12, 1.452 + v * (.075 + .045 * back), .016 + math.cos(a) * r))


WAIST = .325     # powyżej: góra płaszcza, poniżej: poły, które faluje gra
OUT = lambda u, v, d: coat(u, v) + Vector((coat(u, 1).x, 0, coat(u, 1).z)).normalized() * d
EDGE = lambda v0, v1, n: [sheet(lambda u, v, e=e: coat(abs(e - u * .016), v0 + (v1 - v0) * v) + Vector((0, 0, -.004)), 2, n, .014) for e in (0, 1)]
part([sheet(lambda u, v: coat(u, v * WAIST), 56, 14, .009)], 'coat')
part(EDGE(0, WAIST, 14) + [ball(coat(abs(e - .036), v) + Vector((0, 0, -.006)), (.010, .010, .006), n=8) for e in (0, 1) for v in (.08, .14, .20, .26)], 'gold')
part([sheet(collar, 28, 6, .007)], 'coat', .004)
part([sheet(lambda u, v: collar(u, .84 + .16 * v) + Vector((0, .001, 0)), 28, 1, .013)], 'gold')
part([sheet(lambda u, v: on(u * math.tau, 1.135 - v * .038, .019), 32, 2, .02)], 'leather')
part([sheet(lambda u, v: on(u * math.tau, 1.095 - v * .02 - .035 * (.5 + .5 * math.sin(u * math.tau)), .024), 32, 1, .014), ball(on(FRONT, 1.117, .026), (.030, .028, .009), n=16)], 'gold', .002)
part([ball(on(FRONT, 1.117, .034), (.013, .013, .008), n=10)], 'crystal')
# księga zaklęć na prawym biodrze, fiolki i łańcuch
bk = Vector((.196, 1.015, .035)); BR = Euler((.06, .25, -.16)).to_matrix()
def slab(a, b): return ([bk + BR @ p for p in box(a, b)[0]], box(a, b)[1])
part([slab((-.020, -.062, -.046), (-.014, .062, .046)), slab((.014, -.062, -.046), (.020, .062, .046)), slab((-.020, -.062, .040), (.020, .062, .047))], 'leather', .0025, False)
part([slab((-.014, -.057, -.042), (.014, .057, .040))], 'linen', 0, False)
part([slab((.0195, sy * .062 - .012, sz * .046 - .012), (.0225, sy * .062 + .012, sz * .046 + .012)) for sy in (-.8, .8) for sz in (-.75, .75)] + [slab((-.022, -.010, -.050), (.023, .010, .048))], 'gold', .0015, False)
part([ball(bk + BR @ Vector((.024, 0, 0)), (.006, .019, .015), n=10)], 'bone', .002)
part([tube([on(FRONT - .35 - .95 * q / 11, 1.085 - .055 * math.sin(math.pi * q / 11), .030 + .004 * (q % 2)) + Vector((0, d, 0)) for d in (-.0075, 0, .0075)], lambda t: .0042 + .0022 * math.sin(math.pi * t), 4, 6) for q in range(12)], 'gold', .0012)
for q, hgt in ((.62, .052), (.82, .062), (1.02, .048)):
    b = on(FRONT + q, 1.070, .034)
    part([tube([b + Vector((0, -.012, 0)), b + Vector((0, -.012 - hgt, 0))], lambda t: .0105 - .003 * max(0, t - .8) * 5, 5, 9)], 'crystal' if hgt > .05 else 'zar')
    part([tube([b + Vector((0, .004, 0)), b + Vector((0, -.014, 0))], lambda t: .0125, 2, 9)], 'gold', .0015)

# ---------- poły płaszcza i szarfa
group('tails')
low = lambda v: WAIST - .02 + (1 - WAIST + .02) * v
part([sheet(lambda u, v: coat(u, low(v)), 72, 18, .009)], 'coat')
lin = sheet(lambda u, v: OUT(.004 + u * .992, low(v * .985 + .005), -.0125), 72, 16, .003)
part([lin], 'lining')
part([sheet(lambda u, v: OUT(u, .955 + v * .045, .004), 72, 1, .012), sheet(lambda u, v: OUT(u, .905 + v * .016, .003), 72, 1, .006)] + EDGE(low(0), .99, 18), 'gold')
part([sheet(lambda u, v: Vector((.088 + q * .35 + (u - .5) * (.045 + .05 * v) + .03 * v + .010 * math.sin(v * 9 + q * 30), 1.11 - L * v - .02 * abs(u - .5) * 2, -.095 - .055 * v - .012 * math.sin(v * 8 + u * 4 + q * 20))), 4, 12, .005) for q, L in ((.0, .46), (.10, .34))], 'sash')

# ---------- peleryna na lewym ramieniu
group('cape')

def mantle(u, v):
    a = FRONT + .42 + u * 3.15
    dag = abs((u * 9) % 1 - .5) * 2                              # rąbek wycięty w zęby
    y = 1.468 - v * (.62 - .10 * math.cos(u * 3.1) + .10 * u) + .075 * dag ** 1.3 * v ** 5
    rx, rz = size(max(y, 1.40))
    f = .016 * math.cos(15 * a) * v + .010 * math.sin(7 * a + 1) * v
    out = max(0, -math.sin(a)) ** 1.5                           # miejsce na ramię
    return Vector((math.sin(a) * (rx + .022 + .055 * v ** .7 + f + out * .118 * min(1, .25 + v * 5)), y, math.cos(a) * (rz + .026 + .105 * v ** .9 + f) + .03 * v * v))


MOUT = lambda u, v, d: mantle(u, v) + Vector((mantle(u, 1).x, 0, mantle(u, 1).z)).normalized() * d
part([sheet(mantle, 90, 22, .008)], 'lining')
part([sheet(lambda u, v: MOUT(u, .945 + .055 * v, .004), 90, 1, .012), sheet(lambda u, v: MOUT(u, .900 + .014 * v, .003), 90, 1, .006), sheet(lambda u, v: mantle(abs(1 - u * .03), v) + Vector((0, 0, .004)), 2, 18, .012)], 'gold')

# ---------- ręce (środek: bark), dłoń na końcu
HAND = Vector((0, -.60, -.085))
for s, k in ((-1, 'L'), (1, 'R')):
    group('arm' + k)
    sh, el, wr = Vector((0, 0, 0)), Vector((s * .035, -.27, .035)), Vector((s * .012, -.50, -.045))
    d = (wr - el).normalized(); side = d.cross(Vector((0, 0, 1))).normalized(); up = d.cross(side)
    part([tube([sh + Vector((-s * .022, .012, 0)), sh.lerp(el, .5) + Vector((s * .014, 0, 0)), el], lambda t: .050 + .022 * math.sin(math.pi * min(1, t * 1.05)) + .0035 * math.sin(t * 40), 14, 14), ball(el, (.050, .050, .050), n=14)], 'coat')
    part([tube([sh.lerp(el, .76), sh.lerp(el, .86)], lambda t: .056, 2, 14)], 'gold')
    if s > 0:    # kościany naramiennik: trzy zachodzące płyty w złotych ramach, kolce i żar w szczelinach
        def dome(u, v, j, d=0):
            th = (u - .5) * (2.75 - .25 * j); ph = (1.30 - .42 * j) - (1.02 - .06 * j) * v
            ro = .098 + .004 * j + d + .010 * (1 - abs(u - .5) * 2) ** 2 * v
            return Vector((.004 + math.cos(th) * math.cos(ph) * ro, -.008 - .036 * j + math.sin(ph) * ro, math.sin(th) * math.cos(ph) * ro * 1.02))
        for j in (2, 1, 0):
            part([sheet(lambda u, v: dome(u, v, j), 24, 8, .008)], 'bone', .003)
            part([sheet(lambda u, v: dome(u, .90 + .10 * v, j, .004), 24, 1, .010)] + [sheet(lambda u, v, e=e: dome(e + (u - .5) * .05, v, j, .003), 2, 8, .009) for e in (.025, .975)] + [ball(dome(e, .80, j, .006), (.007, .007, .007), n=8) for e in (.14, .86)], 'gold')
        for z, L in ((-.045, .85), (.0, 1.25), (.045, .85)):
            part([talon([(.052, .062, z), (.092, .100, z * 1.25), (.104, .100 + .085 * L, z * 1.5)], .017 * (.75 + .25 * L))], 'bone', .003)
        part([tube([dome(q, v, 0, .004) for q, v in zz], lambda t: .0028 * (1 - t) ** .6 + .0004, 10, 4) for zz in (((.30, .30), (.36, .45), (.31, .58), (.38, .74), (.34, .88)), ((.36, .45), (.44, .50), (.49, .62)), ((.68, .35), (.63, .52), (.70, .66), (.66, .86)))], 'zar')
    group('fore' + k)
    part([tube([el.lerp(wr, q) + Vector((0, e, 0)) for e in (.007, -.007)], lambda t: .0485 - .014 * q, 2, 14) for q in (.22, .38, .54)], 'leather', .0015)
    part([ball(el.lerp(wr, q) + side * s * (.047 - .014 * q), (.008, .010, .010), n=8) for q in (.22, .38, .54)], 'gold', .0015)
    part([tube([el, el.lerp(wr, .5), wr], lambda t: .047 - .014 * t, 10, 12), ball(el, (.047, .047, .047), n=14)], 'coat')
    part([tube([wr - d * .090, wr - d * .076], lambda t: .057, 2, 14)], 'gold')
    part([tube([wr - d * .085, wr - d * .008], lambda t: .052 - .012 * t, 4, 14)], 'lining')
    part([sheet(lambda u, v: wr - d * .014 + d * v * .036 + (side * math.cos(u * 6.2832) + up * math.sin(u * 6.2832)) * (.030 + .018 * v + .006 * math.cos(u * 50) * v), 40, 2, .003)], 'linen')
    if s > 0:    # pięść na kosturze
        hand = [ball(HAND + Vector((0, 0, .012)), (.036, .046, .036), n=12), tube([wr, HAND + Vector((0, .02, .012))], lambda t: .026, 3, 8)]
        hand += [tube([HAND + Vector((.034, .032 - i * .021, .0)), HAND + Vector((.026, .032 - i * .021, -.034)), HAND + Vector((-.018, .032 - i * .021, -.034)), HAND + Vector((-.030, .032 - i * .021, -.008))], lambda t: .0115, 6, 6) for i in range(4)]
        part(hand, 'black', .003)
        part([talon([HAND + Vector((.036, .034 - i * .021, .004)), HAND + Vector((.046, .035 - i * .021, -.020)), HAND + Vector((.030, .033 - i * .021, -.050))], .0105) for i in range(4)] + [ball(HAND + Vector((.030, .010, .026)), (.016, .036, .020), n=12)], 'bone', .002)
    else:        # swobodna dłoń
        hand = [tube([wr, wr + d * .05, wr + d * .085], lambda t: .020 + .008 * math.sin(t * 3), 5, 10)]
        hand += [tube([wr + d * .08 + up * x, wr + d * .125 + up * x * 1.2 + side * .008, wr + d * .155 + up * x * 1.2 + side * .030], lambda t: .0088 - .003 * t, 5, 6) for x in (-.021, -.007, .007, .021)]
        hand.append(tube([wr + d * .035 - up * .02, wr + d * .07 - up * .042, wr + d * .10 - up * .044], lambda t: .0095 - .003 * t, 5, 6))
        part(hand, 'black', .003)
        part([talon([wr + d * .135 + up * x * 1.2 + side * .012, wr + d * .165 + up * x * 1.25 + side * .034, wr + d * .186 + up * x * 1.2 + side * .062], .0092) for x in (-.021, -.007, .007, .021)]
             + [talon([wr + d * .086 - up * .044, wr + d * .115 - up * .050 + side * .010, wr + d * .134 - up * .044 + side * .028], .0090), ball(wr + d * .055 - side * .016, (.017, .026, .012), n=12)], 'bone', .002)

# ---------- kostur (środek: dłoń) i wirujące astrolabium (środek: gwiazda)
TOP = 1.16


def ring(r, t, rot=(0, 0, 0), k=28):
    M = Euler(rot).to_matrix()
    return tube([M @ Vector((math.cos(i / k * math.tau) * r, math.sin(i / k * math.tau) * r, 0)) for i in range(k + 1)], lambda _: t, k * 2, 7)


group('staff')
at = lambda y: Vector((0, y, 0))
part([tube([at(-.84), at(.95)], lambda t: .0135, 4, 9)], 'wood')
part([tube([at(a), at(b)], lambda t: r, 2, 10) for a, b, r in ((-.82, -.74, .018), (.10, .115, .019), (.42, .435, .019), (.80, .93, .021), (.93, .95, .030))] + [tube([at(-.81), at(-.92)], lambda t: .018 * (1 - t) + .001, 3, 8)]
     + [([p + at(TOP) for p in v], f) for v, f in [ring(.185, .011)] + [tube([Vector((math.cos(q) * .18, math.sin(q) * .18, 0)), Vector((math.cos(q) * L, math.sin(q) * L, 0))], lambda t: .013 * (1 - t) + .001, 3, 6) for q, L in ((math.pi / 2, .34), (math.pi * .25, .245), (math.pi * .75, .245), (0, .255), (math.pi, .255))]], 'gold', .004)
part([tube([Vector((math.cos(q) * .0155, -.10 + .19 * q / 44, math.sin(q) * .0155)) for q in range(45)], lambda t: .0042, 120, 5)], 'leather')
part([talon([(math.cos(q) * .022, .915, math.sin(q) * .022), (math.cos(q) * .085, .955, math.sin(q) * .060), (math.cos(q) * .120, 1.035, math.sin(q) * .050), (math.cos(q) * .105, 1.100, math.sin(q) * .020)], .0135) for q in (.5, math.pi - .5, math.pi + .5, -.5)] + [ball((0, .905, 0), (.030, .020, .030), n=12)], 'bone', .0025)
for s, L in ((-1, .36), (1, .28)):
    part([sheet(lambda u, v: Vector((s * .02 + (u - .5) * .036 + s * .05 * math.sin(v * 3.4), .86 - L * v, .016 + .03 * v + .02 * math.sin(v * 7 + s))), 2, 12, .004)], 'sash')
group('crystal')
part([ring(.138, .0065, (.35, .8, 0)), ring(.160, .0055, (1.15, .2, .4))], 'gold')
sv = [Vector((math.cos(q), math.sin(q), 0)) * (.085 * (1.35 if i in (2, 6) else 1) if i % 2 == 0 else .024) for i, q in enumerate(math.tau * i / 8 for i in range(8))]
star = (sv + [Vector((0, 0, .028)), Vector((0, 0, -.028))], [(i, (i + 1) % 8, 8) for i in range(8)] + [((i + 1) % 8, i, 9) for i in range(8)])
turned = ([Vector((p.z, p.y, p.x)) for p in star[0]], star[1])
part([star, turned], 'crystal', 0, False)

save('mag')
place({**PIVOT, 'foreL': (-.207, 1.135, .035), 'foreR': (.207, 1.135, .035), 'armL': (-.172, 1.405, 0), 'armR': (.172, 1.405, 0), 'staff': (.172, .805, -.085), 'crystal': (.172, .805 + TOP, -.085)})
preview('mag', (0, 1.1, 0), {'przod': (1.2, 1.5, -4.4), 'tyl': (-1.4, 1.9, 4.4), 'twarz': (.5, 2.3, -1.5)})