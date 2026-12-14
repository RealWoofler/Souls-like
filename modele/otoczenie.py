"""Otoczenie areny: posągi pożartych magów, wieże i dryfujące ruiny.

Obiekty nazywają się grupa_materiał; gra składa z nich kopie. Przód (+z) patrzy na środek areny.
Uruchomienie: blender -b -P modele/otoczenie.py [-- folder_na_podgląd]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *  # noqa

materials({'rock': (.2, .22, .3), 'kamien': (.2, .23, .32), 'ozdoba': (.42, .4, .42), 'kosc': (.55, .42, .34), 'mrok': (.02, .02, .04), 'zar': (1, .2, .1), 'okno': (.3, .9, 1)}, glow=('zar', 'okno'))
R = random.Random(7)
TAU = math.tau
bins = {}
GRP = ''


def part(shape, mat, smooth=False, at=None):
    """Dokłada bryłę do grupy GRP; at = macierz przesuwająca."""
    vs, fs = shape
    V, F, S = bins.setdefault((GRP, mat), ([], [], []))
    k = len(V)
    V += [at @ Vector(v) if at else Vector(v) for v in vs]
    F += [tuple(i + k for i in f) for f in fs]
    S += [smooth] * len(fs)


def move(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Scale(s, 4)


def prism(prof, n, fn=lambda a, y: 1, sz=1, off=0):
    """Bryła z pierścieni (y, promień); fn zmienia promień w zależności od kąta i wysokości."""
    vs = []
    for y, r in prof:
        for j in range(n):
            a = TAU * (j + off) / n
            k = r * fn(a, y)
            vs.append(Vector((math.sin(a) * k, y, math.cos(a) * k * sz)))
    fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    fs += [tuple(range(n)), tuple((len(prof) - 1) * n + j for j in range(n))]
    return vs, fs


def slab(w, h, d):
    return box((-w / 2, 0, -d / 2), (w / 2, h, d / 2))


def chisel(r, planes, seed, n=18):
    """Głaz ociosany płaszczyznami. Zwraca bryłę i funkcję kierunek -> punkt na powierzchni."""
    q = random.Random(seed)
    cuts = []
    for _ in range(planes):
        d = Vector((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1))).normalized()
        cuts.append((d, q.uniform(.62, .92)))

    def surf(d):
        d = d.normalized()
        k = 1.05
        for c, h in cuts:
            e = d.dot(c)
            if e > .05:
                k = min(k, h / e)
        return Vector((d.x * r[0], d.y * r[1], d.z * r[2])) * k
    vs, fs = ball((0, 0, 0), (1, 1, 1), n=n)
    return ([surf(v) for v in vs], fs), surf


def vein(surf, d, seed, steps=9, w=.07, out=1.005):
    """Świecące pęknięcie, które błądzi po powierzchni."""
    q = random.Random(seed)
    d = Vector(d).normalized()
    side = d.cross(Vector((.3, 1, .2))).normalized()
    pts = []
    for _ in range(steps):
        pts.append(surf(d) * out)
        side = (side + Vector((q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))) * .8).normalized()
        d = (d + side * .17).normalized()
    part(tube(pts, lambda t: w * math.sin(math.pi * min(1, t * .9 + .1)) + .01, steps * 2, 5), 'zar')


def root(r, depth, seed, y=0):
    """Skalny korzeń pod budowlą: warstwy skały zwężające się w kolce."""
    q = random.Random(seed)
    n = 15
    jag = [q.uniform(.78, 1.15) for _ in range(n)]

    def wob(a, yy):
        j = int(round(a / TAU * n)) % n
        return jag[j] * (1 + .12 * math.sin(a * 3 + yy * 1.3))
    prof = []
    for i in range(9):
        t = i / 8
        k = r * (1 - t) ** .8
        prof += [(y - depth * t, max(.12, k * (1.06 if i % 2 else .95))), (y - depth * t - depth * .05, max(.1, k * .84))]
    part(prism(prof, n, wob), 'kamien')
    for i in range(9):
        a = TAU * i / 9 + q.uniform(-.2, .2)
        rr, top, ln = r * q.uniform(.45, .85), y - depth * q.uniform(.05, .3), depth * q.uniform(.35, .75)
        o = Vector((math.sin(a) * rr, top, math.cos(a) * rr))
        part(prism([(0, r * .26), (-ln * .4, r * .18), (-ln, .05)], 5, sz=.8, off=q.random()), 'kamien', at=Matrix.Translation(o))
    for i in range(5):
        a = TAU * i / 5 + q.uniform(-.3, .3)
        pts = []
        for s in range(8):
            t = .03 + s * .085
            a += q.uniform(-.16, .16)
            k = r * (1 - t) ** .8 * .99
            pts.append(Vector((math.sin(a) * k, y - depth * t, math.cos(a) * k)))
        part(tube(pts, lambda t: .24 * (1 - t) + .03, 16, 5), 'zar')


def lancet(w, h, n=7):
    """Obrys ostrołuku w płaszczyźnie xy, od dołu po prawej do dołu po lewej."""
    pts = [(w / 2, 0)]
    for i in range(n + 1):
        t = i / n
        pts.append((w / 2 * (1 - t ** 1.7), h * (.58 + .42 * math.sin(t * math.pi / 2))))
    return pts + [(-x, y) for x, y in reversed(pts[:-1])]


def window(m, w, h, bar=True):
    """Świecące ostrołukowe okno w kamiennej ramie; m ustawia je na ścianie (z na zewnątrz)."""
    o = lancet(w, h)
    n = len(o)
    part(([Vector((x, y, z)) for z in (-.25, .05) for x, y in o], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]), 'okno', at=m)
    part(tube([(x, y, .1) for x, y in o], lambda t: w * .13, n * 2, 6), 'ozdoba', at=m)
    part(slab(w * 1.6, w * .22, .55), 'ozdoba', at=m @ move(y=-w * .2))
    if bar:
        part(slab(w * .12, h * .95, .14), 'mrok', at=m @ move(z=.08))
        part(slab(w * .9, w * .1, .14), 'mrok', at=m @ move(y=h * .5, z=.08))


def claws(y, r, h, n, w=.34):
    """Korona z rogów, które zaciskają się na krysztale."""
    for i in range(n):
        a = TAU * (i + .5) / n
        e = Vector((math.sin(a), 0, math.cos(a)))
        k = h * (1 if i % 2 else .8)
        part(tube([e * r + Vector((0, y - .5, 0)), e * r * 1.7 + Vector((0, y + k * .3, 0)), e * r * 1.55 + Vector((0, y + k * .7, 0)), e * r * .45 + Vector((0, y + k, 0))],
                  lambda t: w * (1 - t) ** .75 * (1 + .12 * abs(math.sin(t * 22))) + .01, 16, 7), 'kosc', True)


def face(i, n, r, y, off=0):
    a = TAU * (i + off) / n
    return Matrix.Translation((math.sin(a) * r, y, math.cos(a) * r)) @ Euler((0, a, 0)).to_matrix().to_4x4()


# ==================== posąg pożartego maga; kryształ w dłoniach: (0, 11.4, 3.5)
GRP = 'posag'
root(5.2, 13, 1, .2)
part(prism([(0, 5.1), (.8, 5), (.8, 4.5), (1.7, 4.4), (1.7, 3.95), (2.6, 3.8), (2.9, 4.05), (3.2, 4.05), (3.2, 3.6)], 8, off=.5), 'kamien')
for i in range(8):
    part(slab(.9, 1.0, .3), 'ozdoba', at=face(i, 8, 3.85, 1.65))


def folds(a, y):
    k = max(0, (12 - y) / 9)
    return 1 + .10 * k * math.sin(a * 11 + y * .12) + .05 * k * math.sin(a * 5 + 1.3)


part(prism([(3.1, 3.7), (4.2, 3.35), (6, 2.85), (8, 2.4), (9.6, 2.15), (11, 2.3), (12.3, 2.55), (13.2, 2.3), (14, 1.5), (14.8, 1)], 66, folds, .78), 'kamien', True)
# płaszcz i lamówki
part(prism([(8.3, 2.95), (9.4, 2.75), (11, 2.9), (12.5, 3.0), (13.5, 2.5), (14.3, 1.5)], 48, lambda a, y: 1 + .06 * math.sin(a * 9) * max(0, (14 - y) / 5) + (.10 if math.cos(a) < .2 else -.06), .82), 'kamien', True)
for y0, r0 in ((8.35, 3.02), (3.5, 3.75)):
    n = 60
    part(tube([(math.sin(TAU * i / n) * r0 * 1.03, y0 + .25 * abs(math.sin(i * .95)), math.cos(TAU * i / n) * r0 * .83) for i in range(n + 1)], lambda t: .16, 90, 6), 'ozdoba', True)
part(prism([(3.4, .75), (6, .62), (9.6, .5), (13, .42)], 4, off=.5, sz=.35), 'ozdoba', at=move(z=2.35, rx=-.09))       # stuła
for y in (5, 6.4, 7.8):
    part(prism([(0, .34), (.5, .06)], 4), 'zar', at=move(y=y, z=2.85 - (y - 5) * .13))
for s in (-1, 1):
    # naramienniki, rękawy, dłonie
    part(prism([(0, 1.25), (.5, 1.15), (1.0, .7), (1.5, .08)], 7), 'ozdoba', at=move(s * 2.6, 12.5, 0, rz=-s * .75))
    part(tube([(s * 2.3, 12.6, 0), (s * 3.4, 10.6, .4), (s * 3.0, 9.2, 1.7), (s * 1.75, 9.8, 2.9)], lambda t: .75 + .45 * t ** 2, 16, 12), 'kamien', True)
    part(tube([(s * 3.2, 9.5, 1.4), (s * 3.3, 7.6, 1.9), (s * 2.7, 5.6, 2.1)], lambda t: 1.0 * (1 - t) ** .7 + .03, 12, 8), 'kamien', True)
    part(ball((s * 1.25, 10.0, 3.25), (.62, .36, .7), (0, 0, s * .5), 12), 'ozdoba', True)
    for i in range(4):
        z = 2.75 + i * .36
        part(tube([(s * 1.35, 10.0, z), (s * 1.75, 10.75, z + .05), (s * 1.5, 11.6, z + .05), (s * 1.0, 12.1 - abs(i - 1.5) * .12, z)], lambda t: .19 * (1 - t * .7), 9, 6), 'ozdoba', True)
# kaptur z pustką w środku i maska z rogami
hood = sculpt('kaptur', [ball((0, 15.6, -.1), (1.75, 2.1, 1.8), (.12, 0, 0)), ball((0, 17.0, -.7), (.95, 1.35, 1.0), (-.5, 0, 0)), ball((0, 14.2, 0), (2.0, 1.0, 1.6))],
              cut=[ball((0, 15.35, 1.55), (1.18, 1.65, 1.5), n=20)], voxel=.13, keep=.35, smooth=3)
part(([v.co.copy() for v in hood.data.vertices], [tuple(p.vertices) for p in hood.data.polygons]), 'kamien', True)
bpy.data.objects.remove(hood)
part(ball((0, 15.3, .35), (1.25, 1.7, .5), n=14), 'mrok', True)
part(prism([(13.5, .12), (14.1, .52), (15.0, .82), (15.9, .9), (16.5, .72), (16.8, .3)], 12, sz=.55), 'kosc', True, at=move(z=.95))
for s in (-1, 1):
    part(tube([(s * .16, 15.15, 1.5), (s * .4, 15.3, 1.47), (s * .68, 15.55, 1.3)], lambda t: .15 * math.sin(math.pi * min(.95, t * .8 + .15)), 8, 6), 'zar')
    part(tube([(s * .6, 16.2, .9), (s * 1.5, 17.2, 1.1), (s * 2.0, 18.8, .6), (s * 1.5, 20.4, .1)], lambda t: .36 * (1 - t) ** .8 * (1 + .12 * abs(math.sin(t * 24))) + .01, 18, 8), 'kosc', True)
part(tube([(.1, 16.7, 1.35), (-.12, 16.2, 1.5), (.14, 15.7, 1.52), (0, 15.2, 1.52)], lambda t: .05, 8, 4), 'mrok')
# wyszczerbiona aureola za głową
C = Vector((0, 15.6, -1.5))
part(tube([C + Vector((math.sin(a), math.cos(a), 0)) * 3.5 for a in [-.35 + i * .2 for i in range(27)]], lambda t: .26, 60, 6), 'ozdoba', True)
part(tube([C + Vector((math.sin(a), math.cos(a), 0)) * 2.85 for a in [-.2 + i * .2 for i in range(26)]], lambda t: .11, 60, 5), 'zar', True)
for i in range(13):
    a = -.3 + i * TAU / 15
    e = Vector((math.sin(a), math.cos(a), 0))
    part(tube([C + e * 3.4, C + e * (5.6 if i % 2 else 4.6)], lambda t: .3 * (1 - t) + .01, 4, 4), 'ozdoba')
part(tube([C + Vector((math.sin(a), math.cos(a), 0)) * 4.3 + Vector((-.6, .8, 0)) for a in (-.95, -.8, -.65)], lambda t: .26, 6, 6), 'ozdoba')     # odłamana część wisi obok

# ==================== gotycka iglica; kryształ: (0, 24.6, 0)
GRP = 'iglica'
root(4.6, 15, 2, .2)
part(prism([(0, 4.4), (1, 4.2), (1, 3.7), (2, 3.5), (2.3, 3.75), (2.7, 3.75), (2.7, 3.0), (10.6, 2.5), (11, 2.95), (11.5, 2.95), (11.8, 2.3), (17.8, 1.85), (18.2, 2.35), (18.7, 2.35), (19, 1.7), (21, 1.5), (21.6, 2.1), (22.1, 1.9), (22.1, 1.2)], 8, off=.5), 'kamien')
for i in range(4):
    window(face(i, 4, 2.72, 4.2), 1.05, 4.6)
    window(face(i, 4, 2.08, 12.8), .75, 3.5)
    # przypora z iglicą i łękiem
    m = face(i, 4, 4.5, 0, .5)
    part(prism([(-.5, 1.0), (5.5, .8), (5.8, 1.0), (6.2, 1.0), (6.3, .7), (8, .62), (8.2, .85), (8.5, .8), (11.4, .05)], 4, off=.5), 'kamien', at=m)
    part(tube([(0, 7.4, -.2), (0, 9.4, -.8), (0, 10.6, -2.0)], lambda t: .34, 10, 4), 'ozdoba', at=m)
    part(tube([(0, 3.6, -.2), (0, 5.2, -.7), (0, 6.0, -1.6)], lambda t: .28, 10, 4), 'ozdoba', at=m)
    part(prism([(0, .22), (.7, .02)], 4), 'zar', at=m @ move(y=5.0, z=.72))
for i in range(8):
    for y, r in ((11.5, 2.75), (18.7, 2.15)):
        part(tube([Vector((0, 0, 0)), Vector((0, .5, .35)), Vector((0, 1.3, .3))], lambda t: .2 * (1 - t) + .01, 6, 5), 'kosc', at=face(i, 8, r, y))
    part(slab(.5, .7, .4), 'ozdoba', at=face(i, 8, 3.6, 2.0))
# łańcuch owinięty wokół wieży jak cierń
part(tube([(math.sin(t * .55) * (3.5 - t * .062), 2.6 + t * .62, math.cos(t * .55) * (3.5 - t * .062)) for t in range(31)], lambda t: .26 * (1 - t) ** .5 + .03, 110, 7), 'kosc', True)
for t in range(2, 29, 2):
    a = t * .55
    e = Vector((math.sin(a), 0, math.cos(a)))
    p = e * (3.6 - t * .062) + Vector((0, 2.6 + t * .62, 0))
    part(tube([p, p + e * .6 + Vector((0, .35, 0))], lambda q: .16 * (1 - q) + .005, 3, 5), 'kosc')
claws(22.1, 1.15, 5.0, 5)

# ==================== wieża przegryziona w pół; kryształ: (1.4, 21.6, .3)
GRP = 'wieza'
root(5, 14, 3, .2)
jag = [R.uniform(-1.6, 1.8) for _ in range(12)]


def ring(y0, y1, r0, r1, n, jtop=None, jbot=None, th=.75):
    """Kawałek pustej w środku wieży z poszarpanymi brzegami."""
    vs, fs = [], []
    for j in range(n):
        a = TAU * j / n
        b, t = y0 + (jbot[j] if jbot else 0), y1 + (jtop[j] if jtop else 0)
        for y, r in ((b, r0), (t, r1), (t - .2, r1 - th), (b + .2, r0 - th)):
            vs.append(Vector((math.sin(a) * r, y, math.cos(a) * r)))
    for j in range(n):
        for q in range(4):
            e = (q + 1) % 4
            k = (j + 1) % n
            fs.append((j * 4 + q, j * 4 + e, k * 4 + e, k * 4 + q))
    return vs, fs


part(prism([(0, 4.9), (.9, 4.7), (.9, 4.2), (1.8, 4), (2.2, 4.2), (2.6, 4.2), (2.6, 3.5)], 12), 'kamien')
part(ring(2.5, 9.4, 3.5, 3.1, 12, jtop=jag), 'kamien')
part(prism([(2.6, 1.0), (9, .55), (14, .4), (19, .3)], 6), 'okno')              # moc, która trzyma ją w kupie
for i in (0, 3, 6, 9):
    window(face(i, 12, 3.3, 4.0, 0), 1.0, 3.4)
for i in range(22):                                                             # schody wokół murów
    a = i * .33 + .5
    part(slab(1.5, .34, 1.0), 'ozdoba', at=Matrix.Translation((math.sin(a) * 3.9, 2.5 + i * .29, math.cos(a) * 3.9)) @ Euler((0, a + math.pi / 2, 0)).to_matrix().to_4x4())
for i in range(13):                                                             # wyrwane bloki
    a, y = i * 2.4, 10.3 + i * .23
    rr = R.uniform(1.6, 4.4)
    b, _ = chisel([R.uniform(.35, .8), R.uniform(.3, .65), R.uniform(.35, .7)], 9, 40 + i, 8)
    part(b, 'kamien', at=move(math.sin(a) * rr, y, math.cos(a) * rr, R.random(), R.random() * 6, R.random()))
T = move(1.1, 12.9, .2, rx=.06, rz=-.15)
part(ring(0, 4.6, 3.1, 2.75, 12, jbot=[R.uniform(-1.3, 1.1) for _ in range(12)]), 'kamien', at=T)
part(prism([(4.4, 2.8), (4.7, 3.35), (5.3, 3.35), (5.3, 2.5), (6.4, 2.2), (6.6, 1.2)], 12), 'kamien', at=T)
for i in range(12):
    if i not in (4, 5):
        part(slab(.75, .95, .55), 'ozdoba', at=T @ face(i, 12, 3.05, 5.3))
for i in (0, 3, 6, 9):
    window(T @ face(i, 12, 2.82, 1.5, 0), .8, 2.3)
for i in (1, 5, 8, 11):
    part(tube([(0, 4.9, 0), (0, 4.7, 1.3), (0, 5.6, 2.1)], lambda t: .34 * (1 - t) + .01, 10, 6), 'kosc', True, at=T @ face(i, 12, 3.1, 0))
old = len(bins[(GRP, 'kosc')][0])
claws(6.5, 1.15, 4.6, 5, .32)
V = bins[(GRP, 'kosc')][0]
for i in range(old, len(V)):
    V[i] = T @ V[i]

# ==================== dryfująca wyspa z ruiną kaplicy
GRP = 'wyspa'
root(5.6, 9, 4)
part(prism([(-.2, 5.5), (.35, 5.3), (.35, 4.5), (.7, 4.4)], 11, lambda a, y: 1 + .09 * math.sin(a * 4 + 1)), 'ozdoba')
for z, cut in ((-1.6, 1), (1.6, .62)):
    o = lancet(5.2, 8.2, 12)
    o = o[:max(3, int(len(o) * cut))]
    part(tube([(x, y + .6, z) for x, y in o], lambda t: .5, len(o) * 2, 4), 'kamien')
    part(tube([(x * .86, y * .95 + .6, z) for x, y in o], lambda t: .2, len(o) * 2, 5), 'ozdoba')
for x in (-2.6, 2.6):
    for z in (-1.6, 1.6):
        part(prism([(.5, .95), (1.1, .9), (1.2, .62), (4.6, .55), (4.8, .85), (5.2, .85)], 8), 'kamien', at=move(x, 0, z))
part(tube([(0, 8.8, -1.6), (0, 8.5, -.6), (.1, 8.6, .2)], lambda t: .3, 6, 4), 'kamien')
for i, (x, z, h) in enumerate(((-4, 3, 2.2), (4.1, 2.6, 1.3), (3.8, -3.2, 3.2))):
    part(prism([(.3, .6), (h, .52), (h + R.uniform(.2, .6), .2)], 8), 'kamien', at=move(x, 0, z, rz=R.uniform(-.15, .15)))
part(prism([(0, .0), (.9, .5), (2.1, 0)], 6), 'okno', at=move(0, 3.3, -1.6))

# ==================== urwana dłoń olbrzymiego posągu
GRP = 'dlon'
root(3.6, 6, 5)
part(tube([(0, -1, 0), (.1, 1.6, 0), (-.1, 3.6, .2)], lambda t: 1.7 - .45 * t, 10, 12), 'kamien', True)
part(prism([(1.5, 1.95), (1.8, 2.1), (2.3, 2.05), (2.5, 1.75)], 14), 'ozdoba')
part(ball((0, 5.0, .3), (2.0, 1.8, .95), (.15, 0, 0), 16), 'kamien', True)
for i, (x, h) in enumerate(((-1.5, 3.0), (-.5, 3.7), (.55, 3.5), (1.5, 2.2))):
    part(tube([(x, 5.9, .2), (x * 1.2, 5.9 + h * .45, 0), (x * 1.25, 5.9 + h * .85, .7), (x * 1.1, 5.9 + h * .9, 1.7)], lambda t: .56 * (1 - t * .42) * (1 + .13 * math.cos(t * 12.6)), 14, 8), 'kamien', True)
part(tube([(1.6, 4.4, .5), (2.8, 5.0, 1.0), (2.9, 6.2, 1.7), (2.2, 7.0, 2.3)], lambda t: .66 * (1 - t * .45), 12, 8), 'kamien', True)
for p in (((-1.1, 5.9, 1.02), (-.3, 5.2, 1.3), (.2, 4.8, 1.28), (.9, 3.9, 1.2)), ((.2, 4.8, 1.28), (.1, 4.1, 1.22), (-.4, 3.2, 1.4))):
    part(tube(p, lambda t: .11 * math.sin(math.pi * (t * .8 + .15)), 10, 5), 'zar')

# ==================== głazy
for g, r, seed in (('glaz1', (1.25, .95, 1.1), 11), ('glaz2', (.8, 1.5, .75), 12), ('glaz3', (1.5, .6, 1.0), 13)):
    GRP = g
    shape, surf = chisel(r, 17, seed, 22)
    part(shape, 'kamien')
    q = random.Random(seed)
    for i in range(3):
        vein(surf, (q.gauss(0, 1), q.gauss(0, .5), q.gauss(0, 1)), seed * 9 + i, 10, .035)
    for i in range(5):                                                           # odpryski krążące obok
        a = q.uniform(0, TAU)
        b, _ = chisel([q.uniform(.07, .2) for _ in range(3)], 7, seed * 5 + i, 8)
        part(b, 'kamien', at=move(math.sin(a) * r[0] * 1.35, q.uniform(-.8, .9), math.cos(a) * r[2] * 1.35, a, a))

# ==================== kryształ ciosany jak ostrze (środek w zerze)
GRP = 'krysztal'
part(prism([(-1.75, .02), (-.5, .72), (.35, .85), (2.1, .02)], 6, lambda a, y: 1 + .13 * math.cos(a * 2)), 'okno')

# ---------- zapis
for (grp, mat), (V, F, S) in bins.items():
    o = make(f'{grp}_{mat}', V, F, (mat,), fix=True)
    for p, s in zip(o.data.polygons, S):
        p.use_smooth = s
save('otoczenie')
for i, g in enumerate(('posag', 'iglica', 'wieza', 'wyspa', 'dlon', 'glaz1', 'glaz2', 'glaz3', 'krysztal')):
    for o in bpy.data.objects:
        if o.name.split('_')[0] == g:
            o.location = TO_BLENDER @ Vector((-30 + i * 14 if i < 5 else 34 + (i - 5) * 4, 0, 0))
preview('otoczenie', (-9, 6, 0), {'calosc': (-9, 12, 62), 'posag': (-24, 13, 34)})
