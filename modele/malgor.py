"""Buduje model Malgora i zapisuje malgor.glb (gra) oraz malgor.blend (do oglądania).

Uruchomienie:  blender.exe --background --factory-startup --python modele/malgor.py [-- folder_na_podglad]

Wszystko liczone jest w układzie gry (x w prawo, y w górę, z do przodu), a dopiero na końcu
obracane do układu Blendera. Nazwy obiektów to umowa z src/boss.js:
  upper_* / lower_*  góra czaszki i żuchwa      hand_*  prawa dłoń (lewa to odbicie)
  shardU_* / shardL_*  odpadające płyty pancerza
Nazwa materiału decyduje o kolorze w grze: rock, dark, bone, eye, core.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *
from mathutils.bvhtree import BVHTree

random.seed(7)
materials({'rock': (.22, .12, .27), 'dark': (.045, .028, .075), 'bone': (.85, .72, .5), 'eye': (1, .6, .1), 'core': (1, .06, .07)}, glow=('eye', 'core'))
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
    make(f'upper_eye{k}', *ball((s * 1.2, 1.2, 2.42), (.74, .27, .34), (0, 0, s * .42), 16), mats=('eye',), smooth=True)
make('upper_eyeC', *ball((0, 2.62, 2.0), (.17, .42, .2), (-.5, 0, 0), 16), mats=('eye',), smooth=True)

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


def horn(name, pts, r, rings, tip=.62):
    n, sides = 34, 12
    v, f = tube(pts, lambda t: r * (1 - t) ** .75 * (1 + .13 * (1 - t) * abs(math.sin(t * math.pi * rings))), n, sides)
    make(name, v, f, ('dark', 'bone'), [int(i // sides / n > tip) for i in range(len(f))], True)


for s in (-1, 1):
    k = 'L' if s < 0 else 'R'
    horn(f'upper_horn{k}', [(s * 1.5, 2.3, -.1), (s * 3.2, 3.2, -.6), (s * 4.5, 4.6, -.4), (s * 4.4, 6.1, .4), (s * 3.5, 7.2, 1.2)], .82, 11)
    horn(f'upper_ram{k}', [(s * 2.2, 1.2, -.7), (s * 3.5, 1.5, -.9), (s * 4.2, .9, 0), (s * 4.0, .1, 1.0), (s * 3.75, -.1, 1.9)], .5, 8)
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


count, N = 0, 150
for i in range(N):
    y = 1 - (i + .5) / N * 2
    r, a = math.sqrt(1 - y * y), i * 2.39996
    d = Vector((math.cos(a) * r, y, math.sin(a) * r))
    if d.z > .3 and -.8 < d.y < .62 and abs(d.x) < .86:  # twarz zostaje odsłonięta
        continue
    if abs(d.x) < .3 and d.z > .35 and d.y > 0:  # trzecie oko
        continue
    if abs(d.y + .12) < .17:
        continue
    p, n = (hitU if d.y > -.1 else hitL)(d)
    if not p:
        continue
    back = Vector((d.x * .25, .25 if d.y > 0 else -.3, -1))
    back = (back - n * back.dot(n)).normalized()
    if d.z < -.05:  # grzywa z kolców z tyłu
        L = random.uniform(1.3, 2.5) * (1 if d.y > -.2 else .7)
        tip = (n * .75 + back * .8 + Vector((0, .3, 0))).normalized() * L
        g = tube([-n * .3, tip * .45 + n * .22, tip], fang(random.uniform(.36, .5)), 5, 5)
    else:
        g = plate(random.uniform(1.15, 1.55), random.uniform(.85, 1.15), n, back)
    make(f"shard{'U' if d.y > -.1 else 'L'}_{count:03}", *g, mats=('dark' if random.random() < .72 else 'rock',), loc=p)
    count += 1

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
make('hand_eye', *ball((0, .47, .0), (.3, .16, .42), n=14), mats=('eye',), smooth=True)

save('malgor')

# w pliku .blend i na podglądzie dłonie stoją po bokach głowy
for o in [o for o in bpy.data.objects if o.name.startswith('hand_')]:
    m = o.copy(); bpy.context.collection.objects.link(m)
    m.scale.x = -1; m.location = (-6, -1.6, -1.4); o.location = (6, -1.6, -1.4)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=2.2)
bpy.context.object.data.materials.append(MATS['core']); bpy.context.object.name = 'core_podglad'
preview('malgor', (0, 1, 0), {'przod': (0, 1, 24), 'bok': (-19, 4, 14)})
