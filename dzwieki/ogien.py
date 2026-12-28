"""Ogniste dźwięki maga: każdy ruch ostrzem, strzał i zryw. Składa je z nagrań z surowe/ tym samym mikserem co reszta (miksuj.py), a płomień dokłada własny, liczony na miejscu.
blender.exe -b --factory-startup --python dzwieki/ogien.py [-- nazwa nazwa ...]
P(T, warstwa) przesuwa warstwę tak, żeby jej najgłośniejsza chwila wypadła w T; T każdego ruchu to jego chwila trafienia w grze (wrecz.js, popis.js, popis_ruchy.js).
Wszystkie wersje wychodzą równie głośne dla ucha, więc w audio.js wystarcza jedna głośność na nazwę."""
import aud, numpy as np, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from miksuj import L, band, mix, SR


def sila(d, ms=.02):
    k = int(ms * SR); return np.sqrt(np.convolve((d ** 2).mean(1), np.ones(k) / k, 'same'))


def P(T, lay):
    """Najgłośniejsza chwila warstwy w T; co wypadłoby przed początkiem, jest ucięte z krótkim wejściem."""
    _, d = lay; a = int(T * SR) - int(sila(d).argmax())
    if a < 0: d = d[-a:].copy(); m = min(len(d), 180); d[:m] *= np.linspace(0, 1, m)[:, None]; a = 0
    return a, d


def F(dur, vol, top, dol, seed, lo=70, hi=2600, lopot=20, trzask=.5, at=0, wzrost=2.2):
    """Płomień: szum, który jaśnieje, gdy ogień rośnie, łopocze i trzaska. top: kiedy najgłośniej, dol: jak szybko gaśnie."""
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR
    env = np.where(t < top, (t / max(top, 1e-3)) ** wzrost, np.exp(-(t - top) / dol)); s = r.standard_normal((n, 1)) * .6 + r.standard_normal((n, 2)) * .6
    f = np.fft.rfftfreq(n, 1 / SR); s = np.fft.irfft(np.fft.rfft(s, axis=0) * (1 / np.sqrt(np.maximum(f, 40) / 40) ** 1.3)[:, None], n, axis=0)
    ciemny, jasny = band(s, lo, 420), band(s, 380, hi); ciemny /= ciemny.std(); jasny /= jasny.std()
    m = int(dur * lopot * 2) + 4; k = np.stack([np.interp(t * lopot * 2, np.arange(m), r.standard_normal(m)) for _ in (0, 1)], 1); k = np.exp(.5 * (k + k.mean(1, keepdims=True)))
    out = ciemny * env[:, None] * k ** .7 + .62 * jasny * (env ** 1.7)[:, None] * k
    c = np.zeros((n, 2))
    for q in np.nonzero(r.random(n) < trzask * 55 / SR * env)[0]: # trzaski żaru
        w = min(n - q, int(r.uniform(.004, .012) * SR)); c[q:q + w] += (r.standard_normal(w) * np.exp(-np.arange(w) / (w * .22)))[:, None] * r.uniform(.6, 2.4) * np.array([r.uniform(.4, 1), r.uniform(.4, 1)])
    out += band(c, 500, 3600); out[:60] *= np.linspace(0, 1, 60)[:, None]; e = int(min(n, .05 * SR)); out[-e:] *= np.linspace(1, 0, e)[:, None]
    return int(at * SR), out / np.abs(out).max() * vol


def sluch(d):
    """Dźwięk po filtrze słuchu (krzywa A)."""
    f = np.fft.rfftfreq(len(d), 1 / SR); f2 = f ** 2 + 1e-9; A = 12194 ** 2 * f2 ** 2 / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)) * 1.26
    return np.fft.irfft(np.fft.rfft(d, axis=0) * A[:, None], len(d), axis=0)


def ucho(d):
    """Najgłośniejsze 0,1 s dla ucha, w dB."""
    return 20 * np.log10(sila(sluch(d), .1).max() + 1e-9)


def Z(layers, drive=1.3, room=.1, tail=.5, end=None, hi=8500, gas=.35, bij=0):
    """Miks, ciemniejsza góra i wspólna głośność; szczyt zaokrągla łagodnie, nie ścina."""
    if end: # krótkie dźwięki gasną, zamiast się urywać
        n = int(end * SR); lay = mix(layers, drive, room, tail); lay = lay[:n].copy(); e = min(len(lay), int(gas * n)); lay[-e:] *= (np.linspace(1, 0, e) ** 1.5)[:, None]
    else: lay = mix(layers, drive, room, tail)
    d = band(lay, 45, hi)
    if bij: t = np.arange(len(d)) / SR; d = d * (1 - bij * np.clip((t - .05) / .03, 0, 1) * np.exp(-np.maximum(t - .08, 0) / .5))[:, None] # samo uderzenie nad wszystkim, co po nim
    d = d * 10 ** ((-15 - ucho(d)) / 20); m = np.abs(d).max()
    if m > .8: d = np.where(np.abs(d) > .6, np.sign(d) * (.6 + .36 * np.tanh((np.abs(d) - .6) / .36)), d)
    return d


# --- klinga: nagrania metalu obniżone, żeby brzmiały ciężko, i bez ostrej góry
def swist(T, v, r=.72): return P(T, L(876166, .02, .41, v, rate=r, hi=6000, fi=.06, fo=.05))
def dzwiek(T, v, r=.8, dl=.7): return P(T, L(718750, 0, dl, v, rate=r, hi=5000, fo=dl * .75))
def szczek(T, v, r=.62): return P(T, L(616492, .08, .45, v, rate=r, lo=250, hi=5500, fo=.3))
def wbij(T, v, r=.75): return P(T, L(733887, 0, .4, v, rate=r, hi=5500, fo=.25))
# --- ruch powietrza i ognia
def ped(T, v, r=1.8): return P(T, L(877977, .25, 1.2, v, rate=r, hi=3500, fi=.05, fo=.35))
def machn(T, v, r=1.2): return P(T, L(855833, .05, .6, v, rate=r, fo=.2))
def buch(T, v, r=.9, dl=.6): return P(T, L(683179, 0, dl, v, rate=r, hi=4200, fo=dl * .6))
def zaplon(T, v, r=1, dl=.45): return P(T, L(534702, .04, dl, v, rate=r, fo=dl * .7))
def huk(T, v, r=1, dl=1.0): return P(T, L(753338, .34, .34 + dl, v, rate=r, fo=dl * .7))
def grzmot(T, v, r=.9, dl=.5): return P(T, L(645898, .03, .03 + dl, v, rate=r, fo=dl * .7))
def kamien(T, v, r=.85, dl=.8): return P(T, L(524312, 0, dl, v, rate=r, hi=4500, fo=dl * .6))
def gruz(T, v, r=.8, dl=.9): return P(T, L(711657, 0, dl, v, rate=r, hi=4500, fo=dl * .7))
def lawa(T, v, r=.8, dl=1.2): return P(T, L(442773, 0, dl, v, rate=r, hi=4000, fo=dl * .7))
def zlote(T, v, r=.5, dl=1.1): return P(T, L(320521, .04, .04 + dl, v, rate=r, lo=300, hi=3400, fo=dl * .8)) # niski, długi ton klingi: znak złotego ognia


W = [1, .92, 1.09, .86, 1.15, .96] # wysokości kolejnych wersji
def ile(n, f): return [lambda v=v: f(v, W[v % 6]) for v in range(n)]


def kregi(v, T, siła, r): return [F(.5, siła * k, .05, .1, 90 + v * 9 + i, hi=2200, at=t) for i, (t, k) in enumerate(((T, 1), (T + .055, .85), (T + .11, .7)))]


R = {
    # --- combo: 1 szeroko w bok, 2 od posadzki w górę, 3 rozdarcie i ostrza z boków, 4 wciągnięcie powietrza, a w chwili trafienia osobno finał
    'c1': ile(3, lambda v, r: Z([zaplon(.05, .3, 1.3 * r, .25), F(.52, .95, .225, .085, 10 + v, lopot=26), ped(.225, .75, 2 * r), swist(.22, .4, .74 * r), dzwiek(.24, .28, .85 * r, .5), buch(.235, .4, 1 * r, .4)], 1.4)),
    'c2': ile(3, lambda v, r: Z([L(697758, .3, .52, .30, .03, rate=.9 * r, hi=3500, fi=.05, fo=.05), P(.19, L(567249, .3, .6, .45, rate=1 * r, hi=3500, fo=.2)), grzmot(.195, .5, 1.1 * r, .3), F(.62, .95, .25, .13, 20 + v, hi=3400, lopot=22, trzask=.8), P(.25, L(412558, .42, 1.1, .6, rate=1.2 * r, fo=.4)), swist(.235, .36, .9 * r), dzwiek(.25, .26, 1 * r, .5)], 1.4)),
    'c3': ile(3, lambda v, r: Z([buch(.135, .5, 1.2 * r, .3), P(.15, L(385965, 1.62, 1.78, .3, rate=.7 * r, hi=3500, fo=.05)), swist(.26, .35, .85 * r), F(.6, .8, .265, .07, 30 + v, hi=3200, lopot=30, trzask=1), grzmot(.27, .75, 1 * r, .35), szczek(.275, .5, .66 * r), huk(.275, .55, 1.2 * r, .5)]
                                 + [q for i, t in enumerate((.35, .375, .41, .435)) for q in (machn(t - .02, .28, 1.9 * r), wbij(t, .4 - .05 * i, (.8 - .06 * i) * r), F(.2, .35, .02, .04, 40 + v * 4 + i, at=t - .02))], 1.5)),
    'c4': ile(2, lambda v, r: Z([P(.44, L(260554, .1, 1.1, .8, rate=1.2 * r, rev=True, fi=.3, fo=.02)), P(.44, L(171255, .1, .9, .5, rate=1.3 * r, hi=2600, rev=True, fi=.3, fo=.02)), F(.48, .9, .44, .015, 50 + v, hi=3000, lopot=16, wzrost=1.8), swist(.43, .42, .6 * r), P(.44, L(683667, 3.2, 3.98, .4, rate=1.6 * r, hi=3000, fi=.2, fo=.02))], 1.3, 0, .1, end=.485, gas=.06)),
    'final': ile(3, lambda v, r: Z([huk(.012, 1, .85 * r, 1.7), grzmot(.012, .9, .75 * r, .6), P(.015, L(841831, .04, 1.8, .7, rate=.95 * r, fo=1.1)), wbij(.013, 1, .62 * r), szczek(.014, .5, .5 * r), dzwiek(.02, .8, .55 * r, 1.1), kamien(.03, .65, .8 * r, 1.0), gruz(.08, .5, .75 * r, 1.2), lawa(.12, .3, .75 * r, 1.4), F(1.5, .6, .03, .32, 60 + v, hi=2800, trzask=1)] + kregi(v, .13, .3, r), 1.7, .18, 1.0, bij=.35)),
    # --- pozostałe ruchy ostrza
    'wzlot': ile(2, lambda v, r: Z([P(.10, L(567249, .3, .55, .3, rate=1.1 * r, hi=3500, fo=.15)), zaplon(.11, .6, 1.2 * r), F(.75, 1, .215, .16, 110 + v, hi=3600, lopot=18, trzask=.8), ped(.23, .8, 1.5 * r), swist(.21, .4, .95 * r), dzwiek(.215, .3, 1.05 * r, .5), P(.3, L(260554, .1, 1, .4, rate=1.6 * r, fo=.5))], 1.4, .12)),
    'lot1': ile(2, lambda v, r: Z([F(.42, .8, .15, .07, 120 + v, hi=3000, lopot=28), machn(.15, .8, 1.7 * r), swist(.15, .26, 1 * r), dzwiek(.16, .22, 1.1 * r, .35)], 1.3, .07, .35)),
    'lot2': ile(2, lambda v, r: Z([F(.46, .85, .16, .085, 130 + v, hi=2400, lopot=24), P(.155, L(19312, 0, .3, .8, rate=1.2 * r, fo=.12)), swist(.15, .3, .82 * r), dzwiek(.16, .26, .9 * r, .4)], 1.3, .07, .35)),
    'lot3': ile(2, lambda v, r: Z([zaplon(.13, .7, 1.2 * r), F(.6, .7, .18, .14, 140 + v, lopot=14), ped(.2, .5, 1.6 * r)], 1.2, .07, .35)),
    'obrot': ile(5, lambda v, r: Z([F(.26, .7, .03, .055, 150 + v, hi=2600, lopot=26), machn(.03, .8, 1.9 * r), swist(.03, .3, 1.05 * r), dzwiek(.035, .2, 1.1 * r, .25)], 1.3, .05, .3, end=.3)),
    'spad': ile(2, lambda v, r: Z([zaplon(.03, .5, 1.3 * r, .3), P(.2, L(171255, .1, 1.1, .7, rate=1.2 * r, hi=2800, fi=.05, fo=.5)), F(.9, .9, .16, .3, 160 + v, hi=3000, lopot=30), swist(.12, .3, .7 * r)], 1.3, .05, .3)),
    'wbicie': ile(3, lambda v, r: Z([huk(.012, .9, 1.05 * r, 1.0), grzmot(.012, .85, .9 * r, .45), wbij(.013, .9, .7 * r), dzwiek(.02, .6, .68 * r, .7), kamien(.03, .6, .95 * r, .7), F(.9, .7, .03, .18, 170 + v, hi=2800, trzask=1)] + kregi(v + 4, .09, .2, r)[:2], 1.6, .14, .7, bij=.35)),
    'pchn': ile(6, lambda v, r: Z([machn(.03, .7, 2.2 * r), wbij(.035, .35, 1 * r), F(.16, .6, .03, .03, 180 + v, hi=3000, lopot=36)], 1.3, .04, .2, end=.17)),
    'gradk': ile(2, lambda v, r: Z([zaplon(.03, .5, 1.3 * r, .3), ped(.09, .7, 2.2 * r), F(.6, .9, .095, .11, 190 + v, hi=3200), swist(.09, .4, .8 * r), grzmot(.1, .7, .95 * r, .4), szczek(.1, .45, .6 * r), huk(.105, .5, 1.2 * r, .6)], 1.5)),
    'doskok': ile(2, lambda v, r: Z([zaplon(.045, .6, 1.2 * r, .4), ped(.2, .8, 1.5 * r), P(.22, L(171255, .1, .7, .4, rate=1.7 * r, hi=2800, fi=.1, fo=.2)), F(.7, .95, .27, .12, 200 + v, hi=3200, lopot=26, wzrost=1.4), swist(.265, .4, .8 * r), szczek(.28, .4, .66 * r), grzmot(.28, .7, 1 * r, .4)], 1.45)),
    'zrywc': ile(2, lambda v, r: Z([L(697758, .25, .55, .42, .0, rate=1.25 * r, hi=3500, fi=.03, fo=.06), F(.55, .95, .195, .1, 210 + v, hi=3000, lopot=30), ped(.2, .75, 2.2 * r), swist(.19, .42, .85 * r), dzwiek(.205, .32, .78 * r, .5), P(.2, L(19312, 0, .3, .5, rate=.9 * r, fo=.12))], 1.4)),
    'wybicie': ile(2, lambda v, r: Z([F(.6, .95, .15, .11, 220 + v, hi=3000), ped(.15, .8, 2 * r), swist(.145, .4, .85 * r), dzwiek(.155, .3, .9 * r, .5), grzmot(.155, .5, 1.1 * r, .35)], 1.4)),
    # złoty ogień: idealne wybicie i kontra mają długi, niski ton klingi, którego nie ma żaden inny ruch
    'wybicieZ': ile(2, lambda v, r: Z([F(.8, .85, .15, .17, 230 + v, hi=3600, trzask=1), ped(.15, .8, 1.8 * r), swist(.145, .4, .75 * r), grzmot(.155, .6, .95 * r, .45), zlote(.16, .5, .62), dzwiek(.16, .4, .75, .9)], 1.45, .16, .8)),
    'idealne': ile(2, lambda v, r: Z([wbij(.012, .6, .72 * r), grzmot(.012, .8, .8 * r, .5), huk(.015, .6, 1 * r, .9), zlote(.02, .75, .55), P(.09, L(320521, .04, 1.1, .34, rate=.8238, lo=300, hi=3600, fo=.9)), F(.8, .55, .03, .18, 240 + v, hi=3400, trzask=1.2)], 1.45, .2, 1.0)),
    'kontra': ile(2, lambda v, r: Z([L(697758, .55, .95, .5, 0, rate=1.6, lo=200, hi=3800, fi=.01, fo=.08), zaplon(.05, .5, 1.3, .35), F(.7, .9, .22, .1, 250 + v, hi=3600, lopot=30, trzask=1, wzrost=1.6), ped(.215, .85, 2.1 * r), swist(.21, .5, .8), zlote(.225, .4, .5)], 1.45, .12, .7)),
    'kontrah': ile(2, lambda v, r: Z([szczek(.012, .75, .55 * r), wbij(.012, .6, .6 * r), huk(.014, .95, .85 * r, 1.4), grzmot(.012, .8, .7 * r, .6), zlote(.02, .8, .42), dzwiek(.02, .5, .5, 1.2), F(.9, .9, .03, .2, 260 + v, hi=3200, trzask=1)], 1.6, .2, 1.1)),
    # techniki: Q widma, E wir, R przebicie
    'widma': ile(2, lambda v, r: Z([zaplon(.10, .5, 1 * r, .4), P(.12, L(188960, 1.5, 2.3, .4, rate=.9 * r, hi=2200, fi=.1, fo=.4)), F(.65, .9, .22, .12, 270 + v, lopot=16, hi=2400), swist(.215, .42, .7 * r), dzwiek(.225, .32, .7 * r, .5), ped(.22, .6, 1.8 * r)], 1.35, .2, .8)),
    'widmo': ile(4, lambda v, r: Z([F(.4, .7, .035, .09, 280 + v, hi=2200, lopot=18), machn(.035, .7, 1.5 * r), swist(.035, .35, .75 * r), P(.05, L(188960, 1.5, 2.0, .4, rate=.8 * r, hi=1900, fo=.3))], 1.3, .25, .7)),
    'wir': [lambda: Z([zaplon(.09, .6, 1.1), F(1.6, 1, .35, 1.4, 290, hi=2600, lopot=9, trzask=.7), P(.6, L(877983, .3, 2.2, .3, rate=.8, hi=1800, fi=.3, fo=.8)), L(697057, .1, 1.7, .7, .1, fi=.2, fo=.6)], 1.3, .1)],
    'przeb': ile(2, lambda v, r: Z([zaplon(.06, .55, 1.1 * r, .4), F(.34, .7, .29, .02, 300 + v, hi=2600, wzrost=1.6), swist(.28, .42, .6 * r), P(.36, L(877977, .25, 1.4, .95, rate=1.3 * r, hi=3500, fi=.2, fo=.5)), F(.7, .8, .06, .15, 310 + v, hi=3400, lopot=34, at=.29), grzmot(.31, .6, 1 * r, .4), dzwiek(.32, .3, .8 * r, .7), L(567249, .3, 1.0, .25, .47, rate=1.1, hi=3000, fi=.04, fo=.4)], 1.4)),
    'rozcie': ile(4, lambda v, r: Z([wbij(.012, .6, .8 * r), szczek(.015, .4, .6 * r), F(.35, 1, .02, .08, 320 + v, hi=3200, lopot=30), machn(.02, .6, 1.8 * r), grzmot(.014, .5, 1.1 * r, .25)], 1.4, .08, .4)),
    'slup': ile(4, lambda v, r: Z([zaplon(.02, .8, .9 * r, .5), F(.6, .8, .03, .14, 330 + v, hi=2600, trzask=1), grzmot(.015, .7, 1 * r, .35), kamien(.03, .35, 1.1 * r, .4)], 1.5, .1, .5)),
    # --- ostrze sięga celu: metal, ciężar i krótki żar; zar: dodatkowe trafienia ognia, lekkie
    'cios': ile(5, lambda v, r: Z([wbij(.012, .7, .78 * r), szczek(.014, .35, .6 * r), grzmot(.012, .85, 1 * r, .3), F(.35, .5, .02, .06, 340 + v, hi=3000, trzask=1)], 1.5, .08, .4, end=.42)),
    'zar': ile(5, lambda v, r: Z([grzmot(.012, .7, 1.35 * r, .2), F(.24, .7, .015, .045, 350 + v, hi=2800, trzask=1.5), wbij(.014, .25, 1 * r)], 1.3, .05, .3, end=.24)),
    'ostrzy': ile(2, lambda v, r: Z([zaplon(.07, .6, 1.1 * r, .4), F(.85, .8, .45, .3, 360 + v, hi=2200, lopot=13, wzrost=.8), P(.45, L(683667, 2.6, 3.9, .4, rate=1.7 * r, hi=2500, fi=.3, fo=.1))], 1.2, .06, .3)),
    # --- strzały: zwykły krótki i miękki, naładowany ciężki
    'bolt': ile(6, lambda v, r: Z([F(.2, .75, .022, .04, 370 + v, hi=2200, lopot=24, trzask=.4), machn(.025, .6, 2 * r), P(.02, L(683179, 0, .16, .45, rate=1.2 * r, lo=120, hi=2600, fo=.1)), grzmot(.014, .35, 1.7 * r, .12)], 1.2, .04, .25, end=.2, hi=4200)),
    'hit': ile(6, lambda v, r: Z([grzmot(.012, .8, 1.25 * r, .18), F(.2, .5, .015, .035, 380 + v, hi=2200, trzask=1), P(.013, L(385938, .16, .35, .35, rate=.9 * r, hi=2600, fo=.12))], 1.3, .04, .25, end=.2, hi=4200)),
    'naboj': ile(3, lambda v, r: Z([F(.38, .8, .03, .08, 390 + v, hi=2400), ped(.05, .5, 2.4 * r), buch(.02, .5, .95 * r, .35), grzmot(.014, .55, 1.2 * r, .25)], 1.35, .07, .4)),
    'ciezki': ile(3, lambda v, r: Z([huk(.014, .9, 1 * r, .9), grzmot(.012, .8, .8 * r, .45), buch(.02, .6, .7 * r, .7), F(.8, .8, .03, .17, 400 + v, hi=3000, trzask=1), P(.09, L(877977, .25, 1.4, .6, rate=1.5 * r, hi=3000, fi=.05, fo=.5)), dzwiek(.02, .3, .6 * r, .6)], 1.55, .14, .7, bij=.25)),
    'trafc': ile(3, lambda v, r: Z([grzmot(.012, 1, .75 * r, .5), huk(.014, .7, .95 * r, .8), P(.013, L(385938, .16, .5, .45, rate=.7 * r, hi=3000, fo=.2)), F(.7, .7, .025, .14, 410 + v, hi=2600, trzask=1.2)], 1.5, .12, .6)),
    'gotowe': ile(2, lambda v, r: Z([zaplon(.015, .6, 1.2, .3), F(.4, .6, .02, .09, 420 + v, hi=3400, trzask=1.5), dzwiek(.015, .6, 1.12, .5), zlote(.015, .35, .7, .5)], 1.3, .1, .5)),
    # --- zryw: zapalenie, przelot (0,2 s) i sylwetka składa się z ognia
    'zryw': ile(4, lambda v, r: Z([zaplon(.02, .75, 1.2 * r, .3), buch(.02, .4, 1.3 * r, .25), ped(.12, .8, 2.6 * r), F(.24, .7, .11, .05, 430 + v, hi=3200, lopot=34), P(.195, L(260554, .1, .6, .5, rate=1.7 * r, rev=True, fi=.1, fo=.01)), F(.4, .75, .03, .07, 440 + v, hi=2400, lopot=20, at=.175), grzmot(.2, .6, 1.05 * r, .28)], 1.35, .07, .4)),
}

if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; total = 0
    for name, makes in R.items():
        if only and name not in only: continue
        for k, make in enumerate(makes):
            d = make().astype(np.float32); f = f'{HERE}/gra/{name}{k + 1}.ogg'
            if os.path.exists(f): os.remove(f)
            aud.Sound.buffer(d, SR).write(f, SR, aud.CHANNELS_STEREO, aud.FORMAT_S16, aud.CONTAINER_OGG, aud.CODEC_VORBIS, 128000)
            total += os.path.getsize(f); S = np.abs(np.fft.rfft(d.mean(1))) ** 2; fr = np.fft.rfftfreq(len(d), 1 / SR); e = sila(sluch(d)); g = np.nonzero(e > e.max() * .1)[0]
            print(f'OK {name}{k + 1:<2} {len(d) / SR:4.2f}s szczyt {e.argmax() / SR:5.3f} slychac do {g[-1] / SR:4.2f} ucho {ucho(d):5.1f} max {np.abs(d).max():.2f} <200 {S[fr < 200].sum() / S.sum():.2f} 1-4k {S[(fr > 1000) & (fr < 4000)].sum() / S.sum():.2f} >4k {S[fr > 4000].sum() / S.sum():.3f}')
    print('OK razem', total // 1024, 'kB')
