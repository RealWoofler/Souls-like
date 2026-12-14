"""Król w Masce: buduje model Malgora i zapisuje malgor.glb (gra) oraz malgor.blend (do oglądania).

Uruchomienie:  blender.exe --background --factory-startup --python modele/malgor.py [-- folder_na_podglad]

Wszystko liczone jest w układzie gry (x w prawo, y w górę, z do przodu), a dopiero na końcu
obracane do układu Blendera. Nazwy obiektów to umowa z src/boss.js:
  upper_* / lower_*  góra czaszki i żuchwa      hand_*  prawa dłoń (lewa to odbicie)
  shardU_* / shardL_*  odpadające pióra grzywy i płyty pancerza
  maska0_* zostaje do końca, maska1_* odpada w fazie II, maska2_* w fazie III
  halo_*  aureola za głową (środek obrotu w jej środku)
Nazwa materiału decyduje o kolorze w grze: rock, dark, bone, eye, core, maska, zloto, krew, tusz.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *
from mathutils.bvhtree import BVHTree

random.seed(7)
materials({'rock': (.22, .12, .27), 'dark': (.045, .028, .075), 'bone': (.85, .72, .5), 'eye': (1, .6, .1), 'core': (1, .06, .07), 'maska': (.9, .84, .7), 'zloto': (.75, .48, .12), 'krew': (.4, .03, .05), 'tusz': (.01, .01, .02)}, glow=('eye', 'core'))
# ---------- czaszka
up, cut = [ball((0, 1.35, -.35), (2.7, 2.1, 2.85), n=40), ball((0, 1.05, 2.65), (.42, .75, .55))], []
for s in (-1, 1):
    up += [
        ball((s * 1.9, .9, .6), (1.25, 1.25, 1.6)),
        ball((s * 1.3, 1.7, 2.35), (1.5, .4, .85), (0, 0, s * .42)),
        ball((s * 2.3, .42, 1.45), (.75, .55, 1.0), (0, 0, s * -.25)),
    ]
    cut += [ball((s * 1.22, 1.2, 2.95), (.88, .4, .85), (0, 0, s * .42)), ball((s * .2, .72, 3.3), (.12, .3, .35), (0, 0, s * -.25))]
for i in range(15):
    up.append(ball(arc((i / 14 - .5) * 2.7, 2.7, .28), (.5, .42, .5), n=14))
HOLLOW = ball((0, -.15, 0), (2.42, 2.42, 2.42), n=40)
upper = sculpt('upper_skull', up, [HOLLOW, box((-6, -5, -6), (6, -.08, 6))] + cut)

low = [ball((0, -1.6, .25), (2.35, 1.05, 2.4), n=32), ball((0, -1.7, 2.65), (.8, .62, .6))]
for i in range(19):
    a = (i / 18 - .5) * 3.9
    low.append(ball(arc(a, 2.62, -1.05), (.55, .5, .55), n=14))
for s in (-1, 1):
    low.append(ball((s * 2.2, -1.5, 1.2), (.75, .6, 1.0)))
lower = sculpt('lower_jaw', low, [HOLLOW, box((-6, -.62, -6), (6, 5, 6))])

# ---------- oczy, kły, rogi
for s in (-1, 1):
    k = 'L' if s < 0 else 'R'
    make(f'upper_eye{k}', *ball((s * 1.26, 1.22, 2.62), (1.0, .44, .42), (0, 0, s * .42), 16), mats=('eye',), smooth=True)


fang = lambda r: (lambda t: r * (1 - t) ** .8)
teeth = []
for i in range(13):
    a = (i / 12 - .5) * 2.6
    big = i in (4, 8)
    L = 1.55 if big else .62 + .3 * (i % 2)
    p = arc(a, 2.86, .1)
    teeth.append(tube([p, p + arc(a, .12, -L * .5), p + arc(a, -.14, -L)], fang(.27 if big else .18), 7, 7))
make('upper_teeth', *merge(teeth), mats=('bone',), smooth=True)
teeth = []
for i in range(12):
    a = (i / 11 - .5) * 2.4
    L = .5 + .25 * (i % 2)
    p = arc(a, 2.68, -.8)
    teeth.append(tube([p, p + arc(a, .06, L * .5), p + arc(a, -.1, L)], fang(.17), 6, 7))
for s in (-1, 1):  # szable wystające z żuchwy
    p = arc(s * .86, 2.95, -1.15)
    teeth.append(tube([p, p + arc(s * .86, .5, .55), p + arc(s * .86, .42, 1.35), p + arc(s * .86, .1, 1.95)], fang(.3), 10, 8))
make('lower_teeth', *merge(teeth), mats=('bone',), smooth=True)


def horn(name, pts, r, rings, bands=(), mat='bone'):
    n, sides = 34, 12
    v, f = tube(pts, lambda t: r * (1 - t) ** .75 * (1 + .13 * (1 - t) * abs(math.sin(t * math.pi * rings))), n, sides)
    make(name, v, f, (mat,), smooth=True)
    C = curve(pts, 40)
    for i, (a, b) in enumerate(bands):
        make(f'upper_obrecz_{name[6:]}{i}', *tube(C[a:b + 1], lambda t: r * (1 - (a + b) / 80) ** .75 * 1.2, 3, 14), mats=('zloto',), smooth=True)


for s in (-1, 1):
    k = 'L' if s < 0 else 'R'
    horn(f'upper_horn{k}', [(s * 1.9, 2.7, -.6), (s * 3.9, 3.4, -1.0), (s * 5.0, 5.3, -.8), (s * 4.6, 7.5, -.2), (s * 3.3, 8.9, .5)], .84, 13, ((6, 9), (17, 19)))
    horn(f'upper_mid{k}', [(s * 1.2, 3.2, -1.0), (s * 2.0, 4.7, -1.4), (s * 2.2, 6.3, -1.0), (s * 1.7, 7.4, -.6)], .44, 9)
    horn(f'upper_ram{k}', [(s * 2.7, 1.2, -.7), (s * 4.2, 1.1, -.7), (s * 4.5, -.3, .4), (s * 3.9, -1.2, 1.4), (s * 3.3, -1.1, 2.1)], .55, 10, ((11, 14),))
spikes = [tube([(0, -2.0, 2.8), (0, -2.7, 3.1), (0, -3.5, 2.9)], fang(.36), 8, 8)]
for s in (-1, 1):
    spikes.append(tube([(s * 1.1, -2.1, 2.2), (s * 1.3, -2.7, 2.5), (s * 1.3, -3.2, 2.3)], fang(.26), 8, 8))
make('lower_chin', *merge(spikes), mats=('dark',), smooth=True)


# ---------- żarzące się pęknięcia i płyty pancerza
def surface(o):
    t = BVHTree.FromPolygons([v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])

    def hit(d):
        d = d.normalized()
        p, n, _, _ = t.ray_cast(d * 9, -d)
        return (p, n) if p and p.length > 2.35 else (None, None)
    return hit


hitU, hitL = surface(upper), surface(lower)


def veins(name, hit, starts):
    parts = []
    for d in starts:
        d = Vector(d).normalized()
        w = Vector([random.uniform(-1, 1) for _ in range(3)])
        pts = []
        for _ in range(9):
            p, _n = hit(d)
            if not p:
                break
            pts.append(p)
            w = (w + Vector([random.uniform(-1, 1) for _ in range(3)]) * 1.1).normalized()
            d = (d + (w - d * w.dot(d)) * .13).normalized()
        if len(pts) > 3:
            parts.append(tube(pts, lambda t: .075 * math.sin(math.pi * (.12 + .86 * t)), len(pts) * 2, 5))
    make(name, *merge(parts), mats=('core',))


veins('upper_veins', hitU, [(x * s, y, z) for s in (-1, 1) for x, y, z in ((.5, 1.2, 1), (.9, .9, .6), (1, .4, .7), (.3, 1.5, .2), (1, .6, -.3), (.6, 1, -.8), (.15, .9, 1))])
veins('lower_veins', hitL, [(x * s, y, z) for s in (-1, 1) for x, y, z in ((.5, -.8, 1), (1, -.6, .5), (.9, -.9, -.3))])


def plate(L, W, n, back):
    """Łuska: ostry latawiec z wypukłym grzbietem, odchylony od skóry."""
    s = back.cross(n)
    v = [-back * L * .4, s * W * .5 + n * .02, back * L * .75 + n * .34, -s * W * .5 + n * .02, n * .34 - back * L * .05, -n * .25]
    return v, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]


def feather(pts, w, side, thin=.2, n=7):
    """Pióro grzywy: płaskie ostrze z żarzącym się rdzeniem (drugi materiał)."""
    C = curve(pts, n)
    vs, fs, idx = [], [], []
    for glow in (0, 1):
        base = len(vs)
        a = 2 if glow else 0
        for i in range(a, n + 1):
            t = i / n
            d = (C[min(i + 1, n)] - C[max(i - 1, 0)]).normalized()
            s = (side - d * side.dot(d)).normalized(); o = d.cross(s)
            r = w * min(1, .5 + t * 1.6) * (1 - t ** 2.2) ** .9 + .004
            r, h = (r * .20 * min(1, (i - a) * .6 + .1), r * thin * 1.7) if glow else (r, r * thin)
            vs += [C[i] + s * r, C[i] + o * h, C[i] - s * r, C[i] - o * h]
        m = n - a
        for i in range(m):
            for k in range(4):
                q = (k + 1) % 4
                fs.append((base + i * 4 + k, base + i * 4 + q, base + i * 4 + 4 + q, base + i * 4 + 4 + k)); idx.append(glow)
        fs += [(base + 3, base + 2, base + 1, base), tuple(base + m * 4 + k for k in range(4))]; idx += [glow, glow]
    return vs, fs, idx


count, N = 0, 170
for i in range(N):
    y = 1 - (i + .5) / N * 2
    r, a = math.sqrt(1 - y * y), i * 2.39996
    d = Vector((math.cos(a) * r, y, math.sin(a) * r))
    if d.z > .12 and d.y > -.3:                      # tu jest maska i paszcza
        continue
    if d.z > .3 and d.y > -.8 and abs(d.x) < .86:
        continue
    if abs(d.y + .12) < .10:
        continue
    p, n = (hitU if d.y > -.1 else hitL)(d)
    if not p:
        continue
    name = f"shard{'U' if d.y > -.1 else 'L'}_{count:03}"
    if d.z < .12:                                    # grzywa rozchodzi się promieniście, żeby było ją widać z przodu
        ring = max(0, 1 - abs(d.z + .25) / .5)
        L = random.uniform(2.0, 2.7) + 1.7 * ring * random.uniform(.7, 1.1)
        out = Vector((d.x, d.y, 0)); out = out.normalized() if out.length > .15 else Vector((0, 0, -1))
        e = (out * (1.1 if ring else .6) + n * .55 + Vector((0, 0, -.45))).normalized()
        tip = e * L - Vector((0, .16 * L, 0))
        v, f, ix = feather([-n * .3, e * L * .5 + n * .15, tip], random.uniform(.42, .60), e.cross(Vector((0, .1, 1))).normalized() if abs(e.z) < .9 else Vector((1, 0, 0)))
        make(name, v, f, ('dark', 'core'), ix, loc=p)
    else:
        back = Vector((d.x * .25, -.3, -1)); back = (back - n * back.dot(n)).normalized()
        make(name, *plate(random.uniform(1.15, 1.55), random.uniform(.85, 1.15), n, back), mats=('dark' if random.random() < .72 else 'rock',), loc=p)
    count += 1

# ---------- maska z kości: trzy kawałki, które pękają z kolejnymi fazami
TREE = BVHTree.FromPolygons([v.co for v in upper.data.vertices], [tuple(p.vertices) for p in upper.data.polygons])


def wide(y):
    return math.sqrt(max(.10, 1 - ((y - 1.2) / 4.4) ** 2))


def at(x, y, off=0.0):
    """Punkt na masce nad miejscem (x, y); maska nigdzie nie wchodzi w czaszkę."""
    q = wide(y); s = max(-1, min(1, x / (3.3 * q)))
    z = -.3 + math.sqrt(1 - s * s) * 3.75 * q
    n = max(0, min(1, (2.0 - y) / 1.6))
    z += .70 * n * math.exp(-(x / .34) ** 2) + .36 * math.exp(-((y - 1.80 - abs(x) * .36) / .26) ** 2) * (1 - math.exp(-(x / .3) ** 2)) + .20 * math.exp(-((abs(x) - 1.9) / .5) ** 2 - ((y - .5) / .4) ** 2)
    if abs(s) < .93:
        h = max((c[0].z for c in (TREE.ray_cast(Vector((x + dx, y + dy, 9)), Vector((0, 0, -1))) for dx in (-.12, 0, .12) for dy in (-.12, 0, .12)) if c[0]), default=-9)
        z = max(z, h + .24)
    return Vector((x, y, z + off))


def king(u, v):
    k = abs(u - .5) * 2
    top = 4.5 - 1.9 * k ** 1.3 + 1.2 * max(0, 1 - k / .13) + .75 * max(0, 1 - abs(k - .42) / .10)
    bot = -.02 + .8 * k ** 2 - .34 * abs(math.sin(u * math.pi * 9)) - .55 * max(0, 1 - k / .10)
    y = top + (bot - top) * v
    return at(math.sin((u - .5) * 2.7) * 3.3 * wide(y), y)


HOLE = [(x * .98, y * 1.05) for x, y in ((-.95, -.06), (-.5, .18), (.1, .31), (.65, .24), (1.0, .02), (.6, -.22), (.0, -.31), (-.55, -.24))]
HOLES = {s: [(s * (1.2 + x * math.cos(.40) - y * math.sin(.40)), 1.2 + x * math.sin(.40) + y * math.cos(.40)) for x, y in HOLE] for s in (-1, 1)}


def inside(p, poly):
    r = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > p.y) != (y1 > p.y) and p.x < (x1 - x0) * (p.y - y0) / (y1 - y0) + x0:
            r = not r
    return r


split = lambda y: .30 + .17 * math.sin(y * 5.1) + .08 * math.sin(y * 11.7)      # pęknięcie przez środek
chin = lambda x: .46 + .12 * math.sin(x * 7)
edge = lambda y: -2.3 + .14 * math.sin(y * 6)


def piece(p):
    if p.x > split(p.y):
        return 2
    return 1 if (p.x < -.45 and p.y < chin(p.x)) or (p.x < edge(p.y) and p.y < 2.5) else 0


NU, NV = 120, 84
W, Q, TH = NU + 1, (NU + 1) * (NV + 1), .17
grid = [[king(i / NU, j / NV) for i in range(W)] for j in range(NV + 1)]
front, rear = [], []
for j in range(NV + 1):
    for i in range(W):
        a = grid[j][min(i + 1, NU)] - grid[j][max(i - 1, 0)]; b = grid[max(j - 1, 0)][i] - grid[min(j + 1, NV)][i]
        m = a.cross(b); m = m.normalized() if m.length > 1e-9 else Vector((0, 0, 1))
        front.append(grid[j][i]); rear.append(grid[j][i] - m * TH)
owner = {}
for j in range(NV):
    for i in range(NU):
        c = (grid[j][i] + grid[j][i + 1] + grid[j + 1][i + 1] + grid[j + 1][i]) / 4
        if not any(inside(c, h) for h in HOLES.values()):
            owner[i, j] = piece(c)
for k in (0, 1, 2):
    cells, fs = {c for c, o in owner.items() if o == k}, []
    for i, j in cells:
        a, b, c, d = j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i
        fs += [(d, c, b, a), (Q + a, Q + b, Q + c, Q + d)]
        for (dx, dy), (e, f) in (((0, -1), (a, b)), ((0, 1), (c, d)), ((-1, 0), (d, a)), ((1, 0), (b, c))):
            if (i + dx, j + dy) not in cells:
                fs.append((e, f, Q + f, Q + e))
    used = sorted({v for f in fs for v in f}); new = {v: n for n, v in enumerate(used)}; pool = front + rear
    o = make(f'maska{k}_kosc', [pool[v] for v in used], [tuple(new[v] for v in f) for f in fs], ('maska',), smooth=True, fix=True)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .42; apply(o)
    for f in o.data.polygons:
        f.use_smooth = True
    extra = {'zloto': [], 'krew': [], 'tusz': []}
    rim = [(i / 90, king(i / 90, 0)) for i in range(91)]
    run = [p for _, p in rim if piece(p - Vector((0, .05, 0))) == k]
    if len(run) > 2:
        extra['zloto'].append(tube(run, lambda t: .12, len(run) * 2, 7))
    s = {0: -1, 2: 1}.get(k)
    if s:
        ring = [at(*p, .02) for p in HOLES[s]]
        extra['zloto'].append(tube(ring + ring[:2], lambda t: .085, 44, 7))
    for s in (-1, 1):
        for x0, y0, y1, w in ((1.05, .80, -.15, .11), (1.55, 1.0, .18, .07)):
            run = [at(s * (x0 + .12 * i / 8), y0 + (y1 - y0) * i / 8, .02) for i in range(9)]
            run = [p for p in run if piece(p) == k]
            if len(run) > 2:
                extra['krew'].append(tube(run, lambda t: w * (1 - t * .7), 12, 6))
    if k == 2:
        extra['tusz'] += [tube([at(x, y, .01) for x, y in q], lambda t: .045 * (1 - t) + .008, 10, 5) for q in (((.45, 3.4), (1.0, 3.2), (1.3, 3.45), (1.7, 3.3)), ((1.0, 3.2), (1.15, 2.8)), ((2.0, 1.4), (2.4, 1.1), (2.35, .7)))]
    if k == 0:
        extra['tusz'] += [tube([at(x, y, .01) for x, y in q], lambda t: .045 * (1 - t) + .008, 10, 5) for q in (((.2, 4.3), (-.5, 3.9), (-.7, 3.4), (-1.1, 3.2)), ((-1.9, 2.3), (-1.6, 2.6), (-1.7, 3.0)))]
        # szczeliny między kawałkami już się żarzą: widać, co zaraz pęknie
        glow = [[at(split(y), y, -.03) for y in [-.2 + i * .13 for i in range(42)]], [at(x, chin(x), -.03) for x in [-.45 - i * .12 for i in range(16)]] + [at(edge(y), y, -.03) for y in [.55 + i * .13 for i in range(15)]]]
        make('maska0_zar', *merge([tube(q, lambda t: .055, len(q) * 2, 5) for q in glow]), mats=('core',))
        make('maska0_eyeC', *ball(at(-.02, 2.95, -.02), (.21, .46, .14), n=14), mats=('eye',), smooth=True)
        ring = [at(.27 * math.cos(q) - .02, 2.95 + .54 * math.sin(q), .02) for q in [math.tau * i / 12 for i in range(13)]]
        extra['zloto'].append(tube(ring, lambda t: .06, 30, 6))
    for mat, parts in extra.items():
        if parts:
            make(f'maska{k}_{mat}', *merge(parts), mats=(mat,), smooth=True, fix=True)

# ---------- wyszczerbiona aureola i maski pożartych magów
HALO = Vector((0, 2.5, -2.9))
E = lambda a: Vector((math.sin(a), math.cos(a), 0))
A0, A1, RH = 1.05, .30 + math.tau, 5.7
gold = [tube([E(A0 + (A1 - A0) * i / 60) * RH for i in range(61)], lambda t: .19, 80, 8)]
for i in range(17):
    a = A0 + (A1 - A0) * (i + .5) / 17; L = 1.5 if i % 2 else .8
    gold.append(tube([E(a) * (RH - .1), E(a) * (RH + L * .5), E(a) * (RH + L)], lambda t: .24 * (1 - t) ** .8 + .004, 5, 5))
make('halo_zloto', *merge(gold), mats=('zloto',), smooth=True, loc=HALO)
make('halo_zar', *tube([E(A0 + (A1 - A0) * i / 60) * RH * .88 for i in range(61)], lambda t: .07, 80, 5), mats=('core',), loc=HALO)
faces, marks, cord = [], [], []
for s in (-1, 1):
    for i in range(3):
        a = s * (1.15 + i * .42); M = Matrix.Translation(HALO + E(a) * 4.55 + Vector((0, 0, .7))) @ Euler((0, s * .25, -a * .25)).to_matrix().to_4x4() @ Matrix.Scale(.80, 4)
        NN, vs, fs = 12, [], []
        for lay in (0, .12):
            for j in range(NN + 1):
                for q in range(NN + 1):
                    u, v = q / NN, j / NN; b = (u - .5) * 2.5
                    vs.append(M @ Vector((math.sin(b) * (.62 - .34 * v ** 2.2), .95 - 1.95 * v, math.cos(b) * .42 + .13 * math.exp(-((u - .5) / .09) ** 2) * math.sin(math.pi * min(1, v * 1.2)) - lay)))
        K = (NN + 1) ** 2
        for j in range(NN):
            for q in range(NN):
                a0, b0, c0, d0 = j * (NN + 1) + q, j * (NN + 1) + q + 1, (j + 1) * (NN + 1) + q + 1, (j + 1) * (NN + 1) + q
                fs += [(d0, c0, b0, a0), (K + a0, K + b0, K + c0, K + d0)]
        faces.append((vs, fs))
        for t in (-1, 1):
            h = tube([(t * .38, .8, .15), (t * .75, 1.15, .1), (t * .78, 1.7, .1)], fang(.13), 7, 6); faces.append(([M @ p for p in h[0]], h[1]))
            h = ball((t * .25, .12, .43), (.17, .075, .06), (0, 0, t * .35), 10); marks.append(([M @ p for p in h[0]], h[1]))
make('upper_maski', *merge(faces), mats=('bone',), smooth=True, fix=True)
make('upper_maskioczy', *merge(marks), mats=('tusz',))

# ---------- prawa dłoń: kciuk po wewnętrznej stronie (-x)
fingers, claws, plates = [], [], []
for x, L in ((-.66, .92), (-.23, 1.08), (.22, 1.05), (.64, .85)):
    pts = [(x, .05, .5), (x * 1.25, .5, .85 + .5 * L), (x * 1.4, .25, .95 + 1.05 * L)]
    fingers.append(tube(pts, lambda t: .31 - .07 * t, 10, 10))
    e = Vector(pts[-1])
    claws.append(tube([e + Vector((0, .05, -.15)), e + Vector((0, -.3, .33)), e + Vector((0, -1.0, .38))], fang(.23), 9, 8))
    plates.append(tube([(x * 1.2, .55, .75 + .4 * L), (x * 1.25, .95, .75 + .4 * L), (x * 1.3, 1.25, .5 + .4 * L)], fang(.17), 5, 5))
fingers.append(tube([(-.6, -.05, -.1), (-1.25, .1, .35), (-1.3, -.1, .95)], lambda t: .33 - .08 * t, 10, 10))
claws.append(tube([(-1.3, -.05, .85), (-1.22, -.4, 1.25), (-.95, -.95, 1.35)], fang(.22), 9, 8))
palm = [ball((0, 0, -.05), (1.0, .5, .98)), ball((0, -.05, -.95), (.68, .5, .6))]
sculpt('hand_palm', palm + fingers, voxel=.065, keep=.3, smooth=4)
make('hand_claws', *merge(claws), mats=('bone',), smooth=True)
for j in range(8):  # kolczasty mankiet
    a = math.tau * j / 8
    o = Vector((math.cos(a) * .8, math.sin(a) * .62, -1.25))
    out = Vector((math.cos(a), math.sin(a), 0))
    plates.append(tube([o - out * .25 + Vector((0, 0, .3)), o + out * .2, o + out * .45 + Vector((0, 0, -.85))], lambda t: .36 * (1 - t) ** .7, 5, 5))
make('hand_armor', *merge(plates), mats=('dark',))
make('hand_pierscienie', *merge([tube([(x * 1.17, .42, .72 + .36 * L), (x * 1.21, .47, .80 + .42 * L)], lambda t: .37, 2, 12) for x, L in ((-.23, 1.08), (.64, .85))]), mats=('zloto',), smooth=True)
make('hand_eye', *ball((0, .47, .0), (.3, .16, .42), n=14), mats=('eye',), smooth=True)

save('malgor')

# w pliku .blend i na podglądzie dłonie stoją po bokach głowy
for o in [o for o in bpy.data.objects if o.name.startswith('hand_')]:
    m = o.copy(); bpy.context.collection.objects.link(m)
    m.scale.x = -1; m.location = (-6, -1.6, -1.4); o.location = (6, -1.6, -1.4)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.35)
bpy.context.object.data.materials.append(MATS['core']); bpy.context.object.name = 'core_podglad'
preview('malgor', (0, 2, 0), {'przod': (0, 1, 30), 'bok': (-19, 5, 20), 'twarz': (2, 1, 15)})
