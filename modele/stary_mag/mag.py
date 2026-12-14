"""Buduje model maga i zapisuje mag.glb (gra) oraz mag.blend (do oglądania).

Uruchomienie:  blender.exe --background --factory-startup --python modele/mag.py [-- folder_na_podglad]

Mag patrzy w stronę -z, prawa ręka jest po stronie +x. Część nazwy przed "_" to ruchoma grupa
w src/player.js (body, hat, armL, armR, staff, crystal, bootL, bootR); każda ma środek w swoim stawie.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from klocki import *

materials({
    'robe': (.03, .13, .33), 'dark': (.012, .025, .085), 'gold': (.8, .45, .1), 'red': (.45, .03, .06), 'face': (.012, .008, .02),
    'hair': (.72, .8, .95), 'wood': (.12, .05, .025), 'leather': (.1, .04, .02), 'crystal': (.1, .8, 1),
}, glow=('crystal',))

CYL = lambda a, r, y: Vector((math.sin(a) * r, y, math.cos(a) * r))


def lathe(loop, n=54, warp=lambda a, r, y: (r, y)):
    """Bryła obrotowa z zamkniętego konturu (r, y); warp dodaje fałdy i ząbki."""
    k = len(loop)
    vs = [CYL(math.tau * i / n, *warp(math.tau * i / n, r, y)) for i in range(n) for r, y in loop]
    return vs, [(i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j) for i in range(n) for j in range(k)]


def gem(c, r, h):
    c = Vector(c)
    v = [c + Vector(p) for p in ((r, 0, 0), (0, 0, r), (-r, 0, 0), (0, 0, -r), (0, h, 0), (0, -h, 0))]
    return v, [(1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 3, 4), (0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 0, 5)]


def part(name, shapes, mat, smooth=True):
    return make(name, *merge(shapes), mats=(mat,), smooth=smooth, fix=True)


def taper(r, tip=.0):
    return lambda t: r * (1 - t) ** .7 + tip


zig = lambda a, k: abs((a * k / math.tau) % 1 - .5) * 2     # 0..1, ząbki

# ---------- szata
FRONT = math.pi
fold = lambda a, r, y: (r * (1 + .085 * math.cos(9 * a) * max(0, 1.0 - y)), y)
part('body_robe', [lathe([(.22, 1.2), (.235, 1.02), (.31, .75), (.42, .4), (.55, .1), (.5, .1), (.28, .6), (.15, 1.1)], warp=fold)], 'robe')
part('body_robeTrim', [lathe([(.545, .19), (.585, .06), (.52, .06), (.49, .19)], warp=fold)], 'gold')
part('body_torso', [ball((0, 1.22, 0), (.29, .27, .22))], 'dark')


def panel(y0, y1, w, off):
    """Pas materiału leżący z przodu na szacie, na dole zakończony szpicem."""
    vs, fs, N = [], [], 10
    for layer in (off, off - .035):
        for i in range(N + 1):
            t = i / N
            for u in (-1, -.5, 0, .5, 1):
                y = y0 + (y1 - y0) * t - (.1 * (1 - abs(u)) * t)
                r = .235 + max(0, 1.02 - y) ** 1.15 * .36 + layer
                vs.append(CYL(FRONT + u * w * (.75 + .25 * t), r, y))
    q = (N + 1) * 5
    for i in range(N):
        for j in range(4):
            a, b, c, d = i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j
            fs += [(a, b, c, d), (q + d, q + c, q + b, q + a)]
        for j in (0, 4):
            a, d = i * 5 + j, (i + 1) * 5 + j
            fs.append((a, d, q + d, q + a))
    for i in (0, N):
        for j in range(4):
            a = i * 5 + j
            fs.append((a, a + 1, q + a + 1, q + a))
    return vs, fs


part('body_tabardTrim', [panel(1.0, .2, .5, .05)], 'gold')
part('body_tabard', [panel(1.0, .27, .4, .07)], 'dark')
part('body_belt', [lathe([(.265, 1.05), (.275, .95), (.2, .95), (.2, 1.05)]), gem((0, 1.0, -.29), .09, .1)], 'gold')
part('body_pouch', [ball((.27, .88, -.08), (.09, .11, .1)), ball((-.28, .87, .02), (.08, .1, .1)), ball((.22, .86, .2), (.09, .1, .08))], 'leather')
part('body_vial', [ball((-.25, .86, -.19), (.05, .085, .05), n=12)], 'crystal')

# ---------- pelerynka z ząbkami i szal
hem = lambda a, r, y: (r, y - (.13 * zig(a + .3927, 8) if y < 1.2 else 0))
part('body_mantle', [lathe([(.15, 1.5), (.3, 1.44), (.43, 1.3), (.485, 1.15), (.45, 1.15), (.28, 1.38), (.12, 1.42)], 64, hem)], 'dark')
part('body_mantleTrim', [lathe([(.478, 1.195), (.503, 1.13), (.45, 1.13), (.44, 1.195)], 64, hem)], 'gold')
ring = [(.235 + .115 * math.cos(q), 1.5 + .09 * math.sin(q)) for q in (math.tau * i / 10 for i in range(10))]
lump = lambda a, r, y: (r * (1 + .05 * math.sin(3 * a + 1)), y + .03 * math.sin(2 * a) + (.02 if abs(a - FRONT) < .8 else 0))
part('body_scarf', [lathe(ring, 40, lump), lathe([(r * .9, y + .085) for r, y in ring], 40, lambda a, r, y: lump(a + 2, r, y))], 'red')

# ---------- głowa: twarz w cieniu, oczy świecą
part('body_head', [ball((0, 1.72, -.01), (.235, .25, .235))], 'face')
part('body_eyes', [ball((s * .1, 1.735, -.218), (.068, .034, .035), (0, 0, s * .42), 14) for s in (-1, 1)], 'crystal')
hair = []
for x, l in ((-.18, .12), (-.1, .09), (0, .19), (.08, .08), (.17, .12)):
    hair.append(tube([(x * .9, 1.93, -.17), (x * 1.1, 1.86, -.27), (x * 1.25 + .02, 1.89 - l, -.265)], taper(.055), 7, 7))
for s in (-1, 1):
    hair.append(tube([(s * .2, 1.9, -.08), (s * .3, 1.7, -.15), (s * .27, 1.5, -.22), (s * .33, 1.36, -.25)], taper(.075), 10, 7))
    hair.append(tube([(s * .2, 1.9, 0), (s * .34, 1.7, -.02), (s * .38, 1.5, -.02), (s * .48, 1.4, .0)], taper(.085), 10, 7))
for i in range(7):
    a = (i / 6 - .5) * 2.5
    out = .43 + .07 * (i % 2)
    hair.append(tube([CYL(a, .12, 1.93), CYL(a, .31, 1.76), CYL(a, .34, 1.55), CYL(a * 1.1, out, 1.36 - .07 * (i % 2))], taper(.12), 10, 8))
hair.append(ball((0, 1.75, .04), (.262, .25, .24)))
part('body_hair', hair, 'hair')

# ---------- kapelusz (środek: podstawa kapelusza)
wave = lambda a, r, y: (r, y + (r / .66) ** 2 * (.075 * math.cos(2 * a) + .03 * math.sin(3 * a + 1) - .03))
part('hat_brim', [lathe([(.2, .06), (.42, .045), (.66, .012), (.66, -.012), (.42, 0), (.2, 0)], 60, wave)], 'robe')
part('hat_edge', [lathe([(.655, .03), (.69, 0), (.655, -.03), (.63, 0)], 60, wave)], 'gold')
crumple = lambda t: (.33 * (1 - t) ** .85 + .012) * (1 + .09 * math.sin(t * 26) * (1 - t))
CONE = [(0, .0, 0), (0, .3, .02), (.03, .6, .12), (.12, .78, .36), (.2, .74, .62)]
part('hat_cone', [tube(CONE, crumple, 30, 18)], 'robe')
part('hat_band', [lathe([(.335, .05), (.325, .16), (.26, .16), (.26, .05)])], 'red')
part('hat_buckle', [ball((0, .11, -.33), (.085, .085, .04), n=14), gem((.2, .64, .64), .05, .1)], 'gold')
part('hat_gem', [ball((0, .11, -.36), (.05, .05, .035), n=12)], 'crystal')

# ---------- ręce (środek: bark)
for s, k in ((-1, 'L'), (1, 'R')):
    flare = lambda a, r, y: (r * (1 + .07 * math.cos(6 * a) * max(0, -y)), y)
    sl = lathe([(.1, .06), (.135, -.1), (.14, -.28), (.215, -.56), (.185, -.56), (.1, -.3), (.05, 0)], 30, flare)
    tr = lathe([(.2, -.49), (.232, -.585), (.18, -.585), (.17, -.49)], 30, flare)
    back = lambda g: ([v + Vector((0, 0, max(0, -v.y - .3) * .28)) for v in g[0]], g[1])  # rękaw opada do tyłu
    part(f'arm{k}_sleeve', [back(sl)], 'robe')
    part(f'arm{k}_trim', [back(tr)], 'gold')
    glove = [tube([(0, -.3, 0), (0, -.58, 0)], lambda t: .07, 3, 8), ball((0, -.63, 0), (.085, .095, .085), n=14)]
    for x in (-.05, 0, .05):
        glove.append(tube([(x, -.65, -.05), (x * 1.1, -.72, -.085), (x, -.745, -.01)], lambda t: .034 - .01 * t, 5, 6))
    glove.append(tube([(-s * .06, -.6, -.03), (-s * .12, -.66, -.08)], lambda t: .034 - .008 * t, 4, 6))
    part(f'arm{k}_glove', glove, 'leather')
    part(f'arm{k}_pauldron', [ball((s * .03, .05, 0), (.17, .1, .17), (0, 0, -s * .35), 16), tube([(s * .1, .07, 0), (s * .2, .14, 0), (s * .27, .27, 0)], taper(.07), 6, 7)], 'gold')

# ---------- kostur (środek: dłoń)
wob = [(.018 * math.sin(i * 1.9), -.85 + i * .25, .018 * math.cos(i * 2.3)) for i in range(9)]
part('staff_shaft', [tube(wob, lambda t: .036 + .012 * t + .006 * math.sin(t * 40), 34, 9)], 'wood')
moon = [(math.cos(q) * .29, 1.44 + math.sin(q) * .29, 0) for q in (math.radians(62 - 304 * i / 12) for i in range(13))]
gold = [tube(moon, lambda t: .012 + .062 * math.sin(math.pi * t) ** .8, 30, 9), lathe([(.07, 1.17), (.085, 1.07), (.03, 1.07), (.03, 1.17)], 12),
        lathe([(.055, .2), (.055, -.16), (.02, -.16), (.02, .2)], 12), tube([(0, -.8, 0), (0, -1.0, 0)], taper(.06), 5, 7)]
for s in (-1, 1):
    gold.append(tube([(s * .05, 1.1, 0), (s * .2, 1.06, 0), (s * .33, 1.18, 0)], taper(.045), 8, 7))
    gold.append(tube([(s * .27, 1.36, 0), (s * .4, 1.42, 0), (s * .47, 1.56, 0)], taper(.04), 6, 6))
part('staff_gold', gold, 'gold')
part('crystal_main', [gem((0, 0, 0), .115, .2)], 'crystal', False)

# ---------- buty (środek: biodro)
for k in 'LR':
    part(f'boot{k}_boot', [tube([(0, -.3, 0), (0, -.56, 0)], lambda t: .085 + .02 * t, 4, 10), ball((0, -.6, -.06), (.095, .075, .17), n=16)], 'leather')

save('mag')
PIVOT = {'hat': (0, 1.88, 0), 'armL': (-.4, 1.32, 0), 'armR': (.4, 1.32, 0), 'staff': (.4, .7, 0), 'crystal': (.4, 2.14, 0), 'bootL': (-.16, .66, 0), 'bootR': (.16, .66, 0)}
place(PIVOT)
preview('mag', (0, 1.35, 0), {'przod': (.9, 1.5, -5.6), 'tyl': (-1.6, 2.4, 5.2), 'twarz': (.5, 1.5, -2.4)})
