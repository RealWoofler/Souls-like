"""Skrzydła i ostrze kosy, które mag dostaje na czas super ataku i egzekucji.

Uruchomienie: blender --background --factory-startup --python modele/skrzydla.py [-- folder_na_podglad]
Prawe skrzydło (lewe to jego odbicie w grze). Nasada jest w (0, 0, 0), x na zewnątrz, y w górę, przód to -z.

Każdy wierzchołek niesie w UV dwie liczby dla gry:
  u  do którego palca należy: 0 tułów, .25 .5 .75 1 kolejne palce; błona między nimi ma wartości pośrednie,
  v  jak daleko od nadgarstka leży (0..1).
Dzięki temu gra składa i rozkłada skrzydło jak wachlarz, a kości się nie wyginają.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *

materials({
    'bone': (.60, .56, .48), 'gold': (.80, .52, .16), 'pioro': (.05, .04, .09), 'pioroJ': (.12, .10, .20),
    'blona': (.25, .02, .05), 'zar': (1, .25, .1), 'stal': (.05, .04, .07),
}, glow=('zar',))
rnd = random.Random(7)
bins = {}


def part(shape, mat, q=(0, 0), grp='wing'):
    """q: stałe (u, v) albo lista po jednym na wierzchołek."""
    vs, fs = shape
    V, F, U = bins.setdefault((grp, mat), ([], [], []))
    k = len(V)
    V += [Vector(v) for v in vs]; F += [tuple(i + k for i in f) for f in fs]
    U += [q] * len(vs) if isinstance(q, tuple) else q


def bow(p):
    """Całe skrzydło jest lekko wklęsłe, jakby obejmowało maga."""
    return Vector((p[0], p[1], p[2] - .10 * p[0] ** 2))


def bone(pts, r0, r1, knots, u=0, n=34, sides=9):
    """Kość: zgrubienia w stawach, trzon lekko żłobiony. Zwraca krzywą."""
    C = [bow(p) for p in curve(pts, n)]

    def r(t):
        k = sum(math.exp(-((t - a) / .045) ** 2) * b for a, b in knots)
        return (r0 + (r1 - r0) * t ** .8) * (1 + k) * 1.22
    vs, fs = tube(C, r, n, sides)
    q = [(u, (i // sides) / n) if u else (0, 0) for i in range(len(vs))]
    for i in range(n + 1):       # bruzdy wzdłuż trzonu
        for j in range(0, sides, 3):
            vs[i * sides + j] = vs[i * sides + j].lerp(C[i], .22)
    part((vs, fs), 'bone', q)
    return C


def claw(base, way, up, size, u=0, v=0, mat='bone'):
    """Zakrzywiony szpon."""
    b, d, o = Vector(base), Vector(way).normalized(), Vector(up).normalized()
    part(tube([b - d * size * .12, b + d * size * .40 + o * size * .10, b + d * size * .78 - o * size * .02, b + d * size - o * size * .30], lambda t: size * .155 * (1 - t) ** .75 + .0005, 12, 8), mat, (u, v))


def cuff(C, t, r, u=0, beads=True):
    """Złota obręcz na kości, z trzema ćwiekami."""
    n = len(C) - 1; i = max(1, min(n - 1, round(t * n))); d = (C[i + 1] - C[i - 1]).normalized(); p = C[i]
    q = (u, i / n) if u else (0, 0)
    for s, k in ((-.016, 1.0), (0, .90), (.016, 1.0)):
        part(tube([p + d * (s - .007), p + d * s, p + d * (s + .007)], lambda t: r * k * 1.2, 3, 14), 'gold', q)
    if beads:
        a = d.cross(Vector((0, 0, 1))).normalized(); b = d.cross(a)
        for k in range(6):
            w = a * math.cos(k * math.tau / 6) + b * math.sin(k * math.tau / 6)
            part(ball(p + w * r * 1.2, (.008, .008, .008), n=6), 'gold', q)


def crackline(C, t0, t1, r, u, seed):
    """Rozżarzone pęknięcie na kości, zygzakiem po przedniej stronie."""
    g = random.Random(seed); n = len(C) - 1; pts = []
    for k in range(8):
        t = t0 + (t1 - t0) * k / 7; i = min(n - 1, int(t * n)); d = (C[i + 1] - C[i]).normalized()
        a = d.cross(Vector((0, 0, 1))).normalized(); rr = r(t)
        for side in (-1,):
            s = g.uniform(-.75, .75)
            pts.append(C[i].lerp(C[i + 1], t * n - i) + a * rr * 1.2 * math.sin(s) + Vector((0, 0, side * rr * math.cos(s) * 1.24)))
    for flip in (1, -1):         # widać je z przodu i z tyłu
        P = pts if flip > 0 else [Vector((p.x, p.y, 2 * C[min(n, round((t0 + (t1 - t0) * k / 7) * n))].z - p.z)) for k, p in enumerate(pts)]
        part(tube(P, lambda t: .0055 * math.sin(math.pi * min(.97, t + .03)) ** .6 + .0006, 16, 4), 'zar', (u, (t0 + t1) / 2) if u else (0, 0))


# ---------- ramię: bark, łokieć, nadgarstek
S, E, W = (0, 0, 0), (.40, .56, .13), (.98, 1.02, .04)
upper = bone([S, (.16, .20, .07), (.30, .42, .11), E], .050, .036, ((0, .5), (1, .75)))
lower = bone([E, (.56, .75, .13), (.78, .91, .09), W], .038, .030, ((0, .7), (.5, .12), (1, .9)))
bone([(.43, .52, .15), (.60, .67, .17), (.80, .84, .12), (.95, .97, .05)], .020, .016, ((0, .4), (1, .4)))   # druga kość przedramienia
claw(bow(E), (-.35, 1, .1), (-1, -.2, 0), .26)          # ostroga na łokciu
claw(bow(W), (-.05, 1, -.15), (-1, 0, 0), .36)          # kciuk
claw(bow((.93, 1.03, .05)), (-.55, 1, .1), (-1, -.3, 0), .20)
cuff(upper, .55, .052); cuff(lower, .42, .046); cuff(lower, .86, .050)
crackline(upper, .62, .95, lambda t: .046, 0, 1); crackline(lower, .08, .36, lambda t: .044, 0, 2)

# ---------- palce: każdy z nadgarstka, zakończony szponem
FINGERS = {
    1.00: ([W, (1.42, 1.40, .03), (2.02, 1.30, .02), (2.46, .72, .02)], .030),
    .75: ([W, (1.48, 1.02, .07), (1.98, .42, .08), (2.12, -.46, .05)], .026),
    .50: ([W, (1.24, .74, .10), (1.52, -.06, .12), (1.44, -1.02, .08)], .024),
    .25: ([W, (.96, .60, .13), (1.02, -.28, .15), (.78, -1.20, .10)], .022),
}
KN = ((0, .8), (.36, .75), (.70, .7))
ribs = {}
for u, (pts, r) in FINGERS.items():
    C = ribs[u] = bone(pts, r, r * .34, KN, u, 46, 8)
    d = (C[-1] - C[-3]).normalized(); side = d.cross(Vector((0, 0, 1)))
    claw(C[-1], d, -side if u > .6 else side, .22, u, 1)
    cuff(C, .16, r * 1.22, u, u == 1)
    crackline(C, .40, .66, lambda t: r * (1 - .55 * t) * 1.06, u, int(u * 40))
    for t in (.36, .70):          # kolce wyrastające ze stawów
        i = round(t * 46); d = (C[i + 1] - C[i - 1]).normalized(); out = Vector((0, 0, 1)).cross(d)
        claw(C[i], out * 1.0 + d * .5, d, .15 - .05 * t, u, t)
for k in range(9):                # grzebień cierni na krawędzi natarcia
    t = .06 + k * .075; C = ribs[1.0]; i = round(t * 46); d = (C[i + 1] - C[i - 1]).normalized(); out = Vector((0, 0, 1)).cross(d)
    claw(C[i] + out * .012, out + d * .9, d, .085 - .03 * t, 1, i / 46)

# ---------- błona: cztery płaty między palcami; dziury, żyły i postrzępiony brzeg rysuje gra
ribs[0] = [bow(p) for p in curve([W, (.58, .50, .14), (.26, -.16, .08), (.20, -.98, .02)], 46)]
US = [1.0, .75, .50, .25, 0]
NU, NV = 12, 46
for a, b in zip(US, US[1:]):
    vs, fs, q = [], [], []
    for j in range(NV + 1):
        for i in range(NU + 1):
            w = i / NU; t = j / NV; s = math.sin(math.pi * w)
            p = ribs[a][j].lerp(ribs[b][j], w) + Vector((0, 0, .11 * s * t * (1 - .3 * t)))            # wybrzuszona jak żagiel
            p = p.lerp((ribs[a][max(0, j - 12)] + ribs[b][max(0, j - 12)]) / 2, .30 * s * t ** 3)      # brzeg wcięty łukiem
            vs.append(p); q.append((a + (b - a) * w, t))
    for j in range(NV):
        for i in range(NU):
            k = j * (NU + 1) + i
            fs.append((k, k + 1, k + NU + 2, k + NU + 1))
    part((vs, fs), 'blona', q)


# ---------- pióra: trzy warstwy na ramieniu i kępa na nadgarstku, takie jak na kołnierzu maga
def plume(p, d, L, w, sag, mat, u=0, v=0):
    d = d.normalized(); n = 9; vs, fs = [], []
    for i in range(n + 1):
        t = i / n
        c = p + d * L * t + Vector((0, -sag * t * t, 0))
        dd = (d * L + Vector((0, -2 * sag * t, 0))).normalized(); s = dd.cross(Vector((0, 0, 1))).normalized(); o = s.cross(dd)
        r = w * (min(1, .45 + t * 2.2) * (1 - max(0, (t - .5) / .5) ** 1.8) + .02)
        nick = .72 if i in (5, 7) else 1                                                             # rozdarcia w chorągiewce
        vs += [c + s * r * nick, c + o * r * .22, c - s * r, c - o * r * .10]
    for i in range(n):
        for k in range(4):
            e = (k + 1) % 4; fs.append((i * 4 + k, i * 4 + e, (i + 1) * 4 + e, (i + 1) * 4 + k))
    part((vs, fs + [(0, 1, 2, 3), tuple(n * 4 + k for k in (3, 2, 1, 0))]), mat, (u, v))


arm = upper[:-1] + lower
for row, (m, L, w, z) in enumerate(((19, .50, .060, .030), (17, .36, .052, -.012), (14, .24, .044, -.050))):
    for i in range(m):
        t = (i + .5 * (row % 2)) / m; p = arm[min(len(arm) - 1, int(t * (len(arm) - 1)))]
        fan = -2.05 + 1.25 * t + rnd.uniform(-.08, .08)
        for side in (1, -1):                                                                         # z przodu i z tyłu kości
            plume(p + Vector((0, 0, z * side + .012 * side)), Vector((math.cos(fan), math.sin(fan), .10 * side)), L * rnd.uniform(.85, 1.15) * (1 - .25 * t), w, .05, 'pioroJ' if (i + row) % 3 == 0 else 'pioro')
for i in range(9):
    a = -.75 + i * .27
    plume(bow(W) + Vector((0, 0, .03 * (-1) ** i)), Vector((math.cos(a), math.sin(a) * .8 - .15, .05)), .34 - .02 * abs(i - 4), .046, .03, 'pioroJ' if i % 3 == 0 else 'pioro', .75, .05)
for i in range(13):                                                                                  # krótkie lotki wzdłuż pierwszego palca
    C = ribs[1.0]; j = 3 + i * 3; d = (C[j + 1] - C[j - 1]).normalized(); dn = d.cross(Vector((0, 0, 1)))
    plume(C[j] + Vector((0, 0, -.018)), dn * .8 + d * .9, .25 - i * .010, .034, .02, 'pioro' if i % 2 else 'pioroJ', 1, j / 46)


# ---------- ostrze kosy: czarna stal w kościanej oprawie, żar na krawędzi
def blade(t):
    """Grzbiet i krawędź tnąca w miejscu t (0 przy drzewcu, 1 na szpicu)."""
    spine = curve([(-.06, .07, 0), (.34, .33, 0), (.86, .25, 0), (1.28, -.42, 0)], 40)[round(t * 40)]
    edge = curve([(.02, -.13, 0), (.36, .05, 0), (.80, .01, 0), (1.28, -.42, 0)], 40)[round(t * 40)]
    return spine, edge


vs, fs = [], []
for i in range(41):
    a, b = blade(i / 40); m = a.lerp(b, .42); th = .020 * (1 - (i / 40) ** 2) + .001
    if 4 < i < 30 and i % 8 == 0:
        b = b.lerp(a, .20)                                                                            # szczerby
    vs += [a, m + Vector((0, 0, th)), b, m - Vector((0, 0, th))]
for i in range(40):
    for k in range(4):
        e = (k + 1) % 4; fs.append((i * 4 + k, i * 4 + e, (i + 1) * 4 + e, (i + 1) * 4 + k))
part((vs, fs + [(3, 2, 1, 0)]), 'stal', grp='blade')
part(tube([blade(i / 40)[1].lerp(blade(i / 40)[0], .03) for i in range(0, 41, 2)], lambda t: .009 * (1 - t * .6), 40, 5), 'zar', grp='blade')
part(tube([blade(i / 40)[0] for i in range(0, 33, 2)], lambda t: .026 * (1 - t * .75) * (1 + .25 * math.sin(t * 50) ** 2), 48, 8), 'bone', grp='blade')    # kręgosłup na grzbiecie
for i in range(7):
    a, b = blade(.10 + i * .095); d = (a - b).normalized()
    part(tube([a, a + d * (.055 - i * .004) + Vector((-.02, 0, 0)), a + d * (.10 - i * .008) + Vector((-.055, 0, 0))], lambda t: .013 * (1 - t) + .0005, 6, 6), 'bone', grp='blade')
for i in (9, 16, 23):                                                                                 # runy wypalone w stali
    a, b = blade(i / 40); m = a.lerp(b, .45)
    for z in (-1, 1):
        for p, q in (((-.03, -.03), (.02, .04)), ((-.015, .0), (.04, -.01)), ((.02, .04), (.045, .015))):
            part(tube([m + Vector((p[0], p[1], z * .021)), m + Vector((q[0], q[1], z * .021))], lambda t: .0045, 2, 4), 'zar', grp='blade')
part(ball((0, -.02, 0), (.052, .075, .052), n=14), 'bone', grp='blade')
for y in (-.085, .05):
    part(tube([(0, y - .012, 0), (0, y, 0), (0, y + .012, 0)], lambda t: .044, 3, 16), 'gold', grp='blade')

# ---------- zapis
for (grp, mat), (V, F, U) in bins.items():
    o = make(f'{grp}_{mat}', V, F, (mat,), smooth=mat not in ('pioro', 'pioroJ', 'stal'), fix=mat != 'blona')
    uv = o.data.uv_layers.new(name='UVMap')
    for lp in o.data.loops:
        uv.data[lp.index].uv = (U[lp.vertex_index][0], 1 - U[lp.vertex_index][1])
save('skrzydla', uv=True)
for o in bpy.data.objects:
    if o.name.startswith('blade'):
        o.location = TO_BLENDER @ Vector((-1.5, .3, 0))
preview('skrzydla', (.7, .1, 0), {'przod': (.9, .4, -4.6), 'tyl': (1.6, .8, 4.4), 'blisko': (.9, 1.2, -1.9)})