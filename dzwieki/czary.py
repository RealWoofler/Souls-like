"""Dźwięki zaklęć maga i ich połączeń. Te same narzędzia i ta sama głośność co w ogien.py; Malgor gra swoje kradzione zaklęcia starymi plikami z miksuj.py.
blender.exe -b --factory-startup --python dzwieki/czary.py [-- nazwa nazwa ...]
Nazwy na T (kosct, stost ...) to pętle: grają, dopóki na ekranie coś trwa. PETLA to zapas z obu stron pętli, ten sam co w audio.js."""
import aud, numpy as np, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from miksuj import L, band, SR
from ogien import P, F, Z, W, ile, ucho, sila, sluch, buch, zaplon, huk, grzmot, kamien, gruz, lawa, ped, machn, swist, dzwiek, wbij
PETLA = .1


def pio(T, v, r=.8, dl=1.4): return P(T, L(475094, .15, .15 + dl, v, rate=r, hi=5200, fo=dl * .75)) # bliski piorun
def pio2(T, v, r=.9, dl=1.6): return P(T, L(195439, .42, .42 + dl, v, rate=r, hi=4500, fo=dl * .75)) # cięższy, ciemniejszy
def dal(T, v, r=.7, dl=2.0): return P(T, L(671375, 0, dl, v, rate=r, hi=1800, fo=dl * .8)) # toczący się, niski pogłos
def prad(T, v, r=.5, a=.75, dl=.3): return P(T, L(403252, a, a + dl, v, rate=r, lo=180, hi=3600, fo=dl * .6)) # prąd obniżony, bez pisku
def rwij(T, v, r=.7, dl=.9): return P(T, L(530919, 0, dl, v, rate=r, hi=5000, fo=dl * .7)) # mokre rozdarcie
def pruj(T, v, r=.6): return P(T, L(385965, 1.1, 1.78, v, rate=r, lo=100, hi=4000, fi=.03, fo=.1))
def kosc(T, v, r=.7): return P(T, L(385966, .22, .5, v, rate=r, hi=5200, fo=.15)) # suchy trzask z ciężarem
def lup(T, v, r=.7, a=.02): return P(T, L(578874, a, a + .16, v, rate=r, lo=150, hi=5000, fo=.08)) # pojedyncze pęknięcie
def chrup(T, v, r=.65): return P(T, L(422723, 2.2, 2.54, v, rate=r, lo=120, hi=4800, fo=.1))
def lamie(T, v, r=.65): return P(T, L(192146, .1, .62, v, rate=r, hi=5000, fo=.2))
def sypie(at, v, r=.7, a=1.2, dl=1.8): return L(336023, a, a + dl, v, at, rate=r, lo=90, hi=4200, fi=.05, fo=dl * .6) # spadające kawały kamienia
def tyl(T, v, r=.8, i=260554, a=.1, dl=1.2, hi=3500): return P(T, L(i, a, a + dl, v, rate=r, hi=hi, rev=True, fi=.25, fo=.012)) # wciągnięcie, które się urywa w T
def gasnij(d, od, dol):
    """Uderzenie ma być najgłośniejsze: to, co po nim, opada od chwili `od`."""
    t = np.arange(len(d)) / SR; return d * np.exp(-np.maximum(t - od, 0) / dol)[:, None]


def huknij(T, v, seed, ile=4, w=.045, hi=4200):
    """Suchy trzask bliskiego pioruna: od pierwszej próbki pełna siła, potem kilka nierównych pęknięć w czasie w. Sam szum, bez tonu, więc nie brzęczy."""
    g = np.random.default_rng(seed); n = int((w + .12) * SR); o = np.zeros((n, 2))
    for q in range(ile):
        a = 0 if q == 0 else int(g.uniform(.15, 1) * w * SR); m = n - a; t = np.arange(m) / SR; dol = g.uniform(.004, .014); k = (1 if q == 0 else g.uniform(.35, .8))
        o[a:] += (g.standard_normal((m, 1)) * .8 + g.standard_normal((m, 2)) * .4) * (np.exp(-t / dol) + .10 * np.exp(-t / .035))[:, None] * k
    o = band(o, 160, hi); return int(T * SR), o / np.abs(o).max() * v


def klekot(n, t0, t1, v, seed, r=.8, gasnie=True):
    """Garść drobnych, suchych trzasków kości rozrzuconych od t0 do t1."""
    g = np.random.default_rng(seed); o = []
    for q in np.sort(g.uniform(0, 1, n)): o.append(L(578874, *((.02, .14), (.2, .32), (.4, .5))[g.integers(3)], v * g.uniform(.5, 1) * (1 - .6 * q * gasnie), t0 + (t1 - t0) * q, rate=r * g.uniform(.75, 1.2), lo=200, hi=4600, fo=.05))
    return o


def trzaski(n, dur, seed, v=1, lo=.35, hi=.75):
    """Krótkie wyładowania rozrzucone w czasie: strzępy nagrań prądu, każde innej długości i wysokości."""
    g = np.random.default_rng(seed); o = []
    for q in g.uniform(0, dur, n):
        a = g.choice([.78, .86, 1.66, 1.74, 2.24, 2.3]); o.append(L(403252, a, a + g.uniform(.02, .11), v * g.uniform(.15, 1) ** 1.6, q, rate=g.uniform(lo, hi), lo=220, hi=3400, fo=.03))
    return o


def petla(layers, dur, glos=-21, drive=1.1, hi=5000, lo=60, rowno=.6):
    """Pętla bez szwu: koniec przechodzi w początek, a z obu stron zostaje zapas, bo kodek psuje same brzegi pliku. glos: głośność dla ucha w dB, rowno: jak mocno wyrównać falowanie."""
    n, x, z = int(dur * SR), int(.6 * SR), int(PETLA * SR); out = np.zeros((n + x, 2))
    for a, d in layers:
        d = d[:max(0, n + x - a)]; out[a:a + len(d)] += d
    out = band(np.tanh(out * drive), lo, hi); w = np.linspace(0, np.pi / 2, x)[:, None]; k = out[:n].copy(); k[:x] = out[:x] * np.sin(w) + out[n:] * np.cos(w)
    e = sila(np.concatenate([k, k, k]), .25)[n:2 * n]; k *= ((e.mean() / (e + 1e-6)) ** rowno)[:, None]
    k = k * 10 ** ((glos - ucho(np.concatenate([k, k]))) / 20); m = np.abs(k).max(); k = k if m < .8 else np.where(np.abs(k) > .5, np.sign(k) * (.5 + .4 * np.tanh((np.abs(k) - .5) / .4)), k)
    return np.concatenate([k[-z:], k, k[:z]])


def kladz(i, a, b, v, dur, r=1, lo=0, hi=0, zak=.35):
    """Kładzie ten sam kawałek nagrania raz za razem, na zakładkę, aż wypełni dur sekund."""
    dl = (b - a) / r; o, t = [], 0
    while t < dur + .6: o.append(L(i, a, b, v, t, rate=r, lo=lo, hi=hi, fi=dl * zak, fo=dl * zak)); t += dl * (1 - zak)
    return o


def fala(v, r):
    """Fala ognia biegnie po posadzce i zaraz gaśnie: szeroki, niski podmuch, który się oddala (coraz ciemniejszy) i rozchodzi na boki."""
    a = [F(.8, .6, .24, .11, 520 + v, lo=90, hi=2800, lopot=22, trzask=.9), P(.26, L(877977, .25, 1.6, .5, rate=1.35 * r, lo=110, hi=2800, fi=.05, fo=.5))]; o = []
    for (q, d), strona in ((a[0], .4), (a[1], -.4)): o.append((q, d * np.stack([1 + strona * np.linspace(0, 1, len(d)), 1 - strona * np.linspace(0, 1, len(d))], 1)))
    return o + [F(.6, .6, .4, .12, 530 + v, lo=70, hi=1300, lopot=16, trzask=.3)]


R = {
    # --- Rozdarte niebo: suchy, bardzo bliski trzask bez wstępu, po 0,025 s ciężki huk, po 0,08 s pęka kamień; po 0,8 s nic nie zostaje, tak jak na ekranie
    'niebo': ile(3, lambda v, r: gasnij(Z([huknij(.002, 1.5, 800 + v, 5, .05), huknij(.004, .8, 810 + v, 3, .02, 1500), grzmot(.028, 1, .55 * r, .5), huk(.03, 1, .6 * r, .8), P(.03, L(751843, .22, 1.1, .9, rate=.68 * r, fo=.5)), pio2(.035, .6, .62 * r, .8), kamien(.08, .5, .72 * r, .4), kamien(.15, .28, .95 * r, .28), gruz(.12, .3, .8 * r, .45)], 1.7, .07, .4, end=.95, hi=6000), .16, .2)),
    # kolejne pioruny: krótsze, każdy inaczej zbudowany (jeden trzask, dwa szybkie, trzask z kamieniem, głuchy)
    'niebop': [lambda: gasnij(Z([huknij(.002, 1.4, 820, 3, .02), grzmot(.022, 1, .75, .3), huk(.024, .8, .8, .5), kamien(.07, .22, 1, .25)], 1.6, .06, .3, end=.5, hi=5500), .1, .14),
               lambda: gasnij(Z([huknij(.002, 1.2, 821, 2, .015), huknij(.075, 1.3, 822, 3, .02), grzmot(.09, 1, .7, .3), huk(.09, .7, .85, .45), grzmot(.02, .5, 1.05, .15)], 1.6, .06, .3, end=.55, hi=5500), .16, .14),
               lambda: gasnij(Z([huknij(.002, 1.3, 823, 6, .06), grzmot(.025, .9, .82, .3), P(.03, L(751843, .22, .8, .8, rate=.8, fo=.3)), kamien(.06, .35, .85, .3), kamien(.12, .2, 1.1, .2)], 1.6, .06, .3, end=.52, hi=5500), .12, .14),
               lambda: gasnij(Z([huknij(.002, 1.2, 824, 4, .03, 2800), grzmot(.02, 1.1, .6, .35), huk(.022, .9, .7, .55), pio2(.03, .4, .85, .4)], 1.6, .06, .3, end=.52, hi=4500), .11, .15)],
    # jedno małe wyładowanie na kosturze: parę suchych trzasków tuż przy uchu; gra je każdy łuk na ekranie (czar_niebo.js)
    'iskra': [lambda v=v: Z([huknij(.002, 1, 840 + v, 2 + v % 3, .02 + .012 * (v % 4), 3400), huknij(.002, .35, 850 + v, 2, .02, 900)], 1.1, .03, .12, end=.11, gas=.5, hi=3600) for v in range(6)],
    # --- Upadłe słońce: ryk rośnie 1,25 s; posadzka pęka wtedy, kiedy na ekranie (0,25, 0,45, 0,65, 0,85 i 1,05 s)
    'slonce': ile(2, lambda v, r: Z([F(1.32, 1, 1.22, .03, 500 + v, lo=50, hi=1700, lopot=11, trzask=.5, wzrost=1.7), P(1.24, L(877977, .1, 1.5, .9, rate=.72 * r, hi=1400, rev=True, fi=.5, fo=.03)), P(1.2, L(244926, .1, 1.9, .55, rate=.75 * r, rev=True, hi=900, fi=.5, fo=.04)), P(1.23, L(203105, .25, 1.6, .5, rate=.48 * r, hi=1100, rev=True, fi=.6, fo=.03)), zaplon(.05, .3, .8 * r, .5)]
                                    + [q for i, t in enumerate((.26, .46, .66, .86, 1.06)) for q in (kamien(t, .16 + .09 * i, (.95 - .08 * i) * r, .42), grzmot(t, .2 + .13 * i, (.85 - .07 * i) * r, .3))], 1.5, .1, .3, end=1.36, gas=.05, hi=5000)),
    # najcięższe uderzenie w grze: masa w pierwszej chwili, potem fala ognia ucieka na boki (0,1-0,5 s), a skorupa rozpada się i dogasa
    'sloncu': ile(3, lambda v, r: gasnij(Z([huknij(.004, .8, 860 + v, 3, .02, 1800), huk(.02, 1, .56 * r, 2.2), P(.02, L(841831, .02, 2.6, 1, rate=.66 * r, fo=1.6)), P(.02, L(751843, .22, 1.8, 1.2, rate=.58 * r, fo=1)), grzmot(.02, 1.2, .48 * r, .8), grzmot(.05, .8, .62 * r, .5), kamien(.03, .55, .58 * r, 1.4), gruz(.12, .5, .6 * r, 1.4), sypie(.4, .4, .7 * r, dl=1.5)]
                                    + fala(v, r) + [F(2.4, .6, .06, .55, 510 + v, lo=55, hi=2200, trzask=.7), lawa(.25, .25, .6 * r, 1.6)], 1.9, .18, 1.3, bij=.3, hi=6000), .15, .7)),
    # --- Cięcie Ciszy: powietrze wciągnięte i ucięte w 0,16 s, dokładnie gdy szarzeje obraz; dalej nic
    'ciszas': [lambda: Z([P(.17, L(877977, .3, .8, 1, rate=1.7, lo=160, hi=3600, rev=True, fi=.2, fo=.012)), P(.17, L(523787, 1.62, 1.985, .5, rate=1.5, lo=200, hi=3200, fi=.15, fo=.01)), grzmot(.185, .28, .55, .12)], 1.3, 0, .1, end=.24, gas=.12, hi=5000)],
    # jedno czyste cięcie: ostrze i nic więcej, wygasa przed ciosem (0,42 s)
    'ciszac': ile(2, lambda v, r: Z([P(.07, L(395370, .12, .5, .8, rate=.62 * r, lo=140, hi=6200, fi=.02, fo=.25)), P(.07, L(507466, .24, .6, .5, rate=.7 * r, lo=140, hi=5200, fo=.2)), swist(.07, .5, .6 * r), P(.075, L(718750, 0, .5, .3, rate=.62 * r, lo=200, hi=4500, fo=.4))], 1.1, 0, .1, end=.4, gas=.6, hi=7000)),
    # czas wraca razem z ciosem: wszystko naraz w pierwszej setnej, rozdarcie idzie po uderzeniu
    'ciszau': ile(2, lambda v, r: Z([huk(.006, 1, .75 * r, 1.8), P(.006, L(841831, .04, 2.2, .9, rate=.82 * r, fo=1.3)), grzmot(.006, 1, .62 * r, .6), kosc(.006, .7, .62 * r), P(.01, L(395370, .12, .5, .5, rate=.7 * r, hi=6000, fo=.3)), rwij(.03, .9, .6 * r, 1.3), pruj(.1, .55, .55 * r), dal(.1, .7, .7 * r, 1.8), F(1.1, .5, .03, .22, 520 + v, hi=2600, trzask=1)], 1.8, .2, 1.2, bij=.4, hi=6800)),
    # czas wraca bez ciosu (pudło, rezygnacja): sam oddech powietrza
    'ciszaw': [lambda: Z([ped(.08, .8, 1.3), P(.07, L(260554, .1, .8, .6, rate=.9, hi=2400, fi=.05, fo=.5))], 1.1, .1, .5, end=.7, hi=3500)],
    # --- Włócznie z kości
    'koscr': ile(4, lambda v, r: Z([machn(.03, .9, 1.35 * r), P(.03, L(234547, .4, .8, .6, rate=1.2 * r, hi=4500, fo=.2)), lup(.02, .55, .7 * r, [.02, .2, .4, .02][v]), F(.22, .4, .03, .05, 530 + v, hi=2200)], 1.3, .05, .3, end=.3, hi=5500)),
    'koscw': [lambda r=r, f=f: Z([kosc(.012, 1, .66 * r), f(.013, .8, .66 * r), grzmot(.012, .95, .8 * r, .28), wbij(.014, .3, .55 * r)] + klekot(3, .05, .16, .3, int(r * 100), .8), 1.6, .07, .35, end=.45, hi=6000) for r, f in ((1, lamie), (1.09, lup), (.92, chrup), (1.16, lamie), (.85, lup))],
    # żar rośnie między kręgami; głośność prowadzi gra (0 po wbiciu, pełna, gdy gotowe)
    'kosct': [lambda: petla([F(4.7, 1, 2, 60, 540, lo=60, hi=1500, lopot=7, trzask=1.1)] + kladz(683667, 1.2, 2.6, .35, 4, .6, hi=700) + klekot(10, .2, 4, .10, 541, .6, False), 4, -22)],
    # gotowe: zapłon ze wszystkich przerw naraz i dwa ciężkie stuknięcia kości; niski, nośny znak bez dzwonka
    'koscg': [lambda: Z([zaplon(.03, .9, .85, .6), kosc(.03, .7, .8), F(.9, .9, .07, .2, 545, hi=2600, trzask=1.4), kosc(.17, .8, .62), lup(.17, .6, .7), grzmot(.17, .8, .8, .35), dzwiek(.17, .45, .5, .9)], 1.5, .12, .6, hi=5500)],
    # wyrwanie: rozdarcie, łamanie i drzazgi
    'koscz': ile(2, lambda v, r: Z([rwij(.02, .9, .62 * r, 1.3), pruj(.05, .7, .58 * r), lamie(.02, .8, .6 * r), kosc(.02, .9, .58 * r), chrup(.09, .7, .6 * r), kosc(.13, .6, .7 * r), huk(.02, .9, .8 * r, 1.3), grzmot(.02, .9, .66 * r, .5), F(.8, .55, .04, .17, 550 + v, hi=2700, trzask=1)] + klekot(14, .12, .85, 1.2, 551 + v), 1.7, .15, .8, bij=.25, hi=6200)),
    'kosck': ile(2, lambda v, r: Z([lup(.015, .8, .6 * r), chrup(.03, .5, .7 * r), grzmot(.015, .4, 1 * r, .2)] + klekot(8, .03, .45, .7, 560 + v), 1.3, .08, .4, end=.6, hi=5000)),
    # --- Sobowtór
    'sob': ile(2, lambda v, r: Z([tyl(.16, .5, 1.3, dl=.6), zaplon(.05, .7, .8 * r, .6), F(1.2, 1, .2, .28, 570 + v, lo=60, hi=2200, lopot=13), buch(.16, .6, .7 * r, .8), P(.2, L(188960, 1.5, 2.8, .5, rate=.62 * r, hi=1700, fi=.05, fo=.7)), grzmot(.17, .7, .7 * r, .45), gruz(.2, .3, .7 * r, .8), sypie(.25, .16, .9 * r, dl=1.0)], 1.4, .15, .8, hi=5000)),
    # przyjęty cios odłupuje kawał: głuche uderzenie, pękająca skorupa i ogień, który bucha z dziury
    'sobc': ile(3, lambda v, r: Z([kamien(.015, .6, .85 * r, .6), grzmot(.012, 1, .85 * r, .3), lamie(.02, .5, .55 * r), gruz(.06, .5, .85 * r, .6), F(.6, .8, .07, .13, 580 + v, hi=2500, trzask=1.2)], 1.6, .09, .4, end=.75, hi=5500)),
    'sobl': [lambda: Z([zaplon(.03, .6, 1), ped(.16, 1, 1.4), F(.42, 1, .29, .03, 590, hi=2400, lopot=28, wzrost=1.3), P(.28, L(171255, .1, .9, .5, rate=1.5, hi=2400, fi=.1, fo=.1))], 1.3, .05, .2, end=.36, gas=.15, hi=4500)],
    # oddane ciosy: rozerwanie na bossie
    'sobu': ile(2, lambda v, r: Z([huk(.012, 1, .8 * r, 1.6), P(.012, L(841831, .04, 1.8, .7, rate=.88 * r, fo=1.1)), grzmot(.012, .9, .66 * r, .5), kamien(.02, .5, .75 * r, 1.0), gruz(.07, .5, .72 * r, 1.2), rwij(.04, .75, .65 * r, .9), sypie(.15, .25, .85 * r, dl=1.2), F(1.2, .8, .04, .24, 600 + v, hi=2700, trzask=1)], 1.7, .17, 1, bij=.35, hi=6000)),
    # ================ połączenia: każde ma własny początek, własne trwanie i cięższy koniec
    # Burza w kościach: piorun wchodzi w kości, aż dzwonią i pękają
    'burzas': [lambda: Z([kosc(.02, .9, .55), lamie(.03, .7, .55), pio2(.05, 1, .7, 2), pio(.12, .8, .62, 1.8), pio(.27, .55, .8, 1.2), grzmot(.05, 1, .56, .7), prad(.05, .5, .4, dl=.4), prad(.2, .4, .45, 1.66), huk(.05, .8, .6, 2), dal(.3, .8, .55, 2.6)] + klekot(16, .1, .9, 1.2, 610, .7), 1.7, .2, 1.5, bij=.25, hi=6000)],
    # przeskok po kościach: prąd, suchy trzask i głuche wejście w bossa
    'burzah': [lambda r=r, a=a, f=f: Z([prad(.02, .8, .46 * r, a), f(.03, .7, .68 * r), kosc(.035, .6, .75 * r), pio(.03, .5, 1.05 * r, .5), grzmot(.03, .8, .85 * r, .3)] + klekot(4, .06, .25, .35, int(a * 100)), 1.5, .09, .4, end=.6, hi=5500) for r, a, f in ((1, .78, lup), (.88, 1.66, chrup), (1.12, 2.24, lup), (.95, .84, lamie))],
    # całe niebo spada: pięć uderzeń w 0,25 s i długi, niski grzmot
    'burzaf': [lambda: Z([huknij(.004, 1.2, 870, 5, .05), lamie(.02, .8, .5), huk(.03, 1, .55, 2.6), grzmot(.03, 1, .5, .8), P(.03, L(841831, .02, 3, .9, rate=.66, fo=2))] + [q for i, t in enumerate((.03, .08, .13, .18, .23)) for q in (pio(t, .9 - .1 * i, (.66, .85, .74, .95, .6)[i], 1.6), prad(t, .35, .4 + .04 * i))] + [pio2(.05, .9, .62, 2.6), dal(.4, 1, .48, 3)] + klekot(18, .1, 1.1, 1, 620, .7), 1.9, .24, 2, bij=.3, hi=6000)],
    # Stos: kości zajmują się ogniem
    'stoss': [lambda: gasnij(Z([zaplon(.03, .9, .6, .6), buch(.05, .55, .5, 1.2), F(2.2, 1, .25, .6, 630, lo=50, hi=2400, lopot=12, trzask=1.4), P(.12, L(412558, .3, 2.2, .8, rate=.68, hi=3000, fo=1.4)), lamie(.06, .6, .55), kosc(.18, .5, .6), kosc(.36, .4, .72), grzmot(.05, .9, .56, .6), huk(.06, .7, .6, 1.6)] + klekot(14, .1, 1.4, 1, 631, .6), 1.6, .16, 1.2, hi=5200), .4, .9)],
    'stost': [lambda: petla([F(5.7, 1, 2.5, 60, 640, lo=45, hi=1900, lopot=10, trzask=1.3)] + kladz(877983, .3, 3, .5, 5, .6, hi=900) + klekot(9, .2, 5, .16, 641, .5, False), 5, -21)],
    # słup ognia: wciągnięcie, wybuch, ryk ognia w górę i trzaskające kości
    'stosf': [lambda: gasnij(Z([huk(.03, 1, .52, 2.6), P(.03, L(841831, .02, 3, 1, rate=.6, fo=2)), P(.03, L(751843, .22, 1.8, .9, rate=.6, fo=1.1)), grzmot(.03, 1, .48, .8), buch(.05, .7, .42, 1.5), F(3, 1, .22, .7, 650, lo=45, hi=2600, lopot=10, trzask=1.6), P(.2, L(877977, .1, 2.4, .9, rate=.6, hi=1800, fi=.05, fo=1.6)), kamien(.05, .35, .55, 1.4), lamie(.05, 1, .5), kosc(.14, .5, .6), kosc(.3, .4, .7)] + klekot(18, .15, 1.5, 1, 651, .6), 1.9, .2, 1.8, bij=.25, hi=5600), .45, 1.2)],
    # Ognisty wir: huczący komin, w którym krążą kawały skorupy
    'wirogs': [lambda: Z([buch(.04, .65, .45, 1.4), huk(.04, 1, .55, 2), F(2, 1, .3, .5, 660, lo=45, hi=2200, lopot=9), P(.3, L(877977, .1, 2, 1, rate=.62, hi=1700, fi=.1, fo=1.2)), grzmot(.04, .9, .5, .7), kamien(.06, .4, .6, 1.2), P(.4, L(188960, 1.1, 3.4, .5, rate=.5, hi=1300, fi=.2, fo=1.2))], 1.7, .16, 1.2, hi=5000)],
    'wirogt': [lambda: petla(wirowanie([F(3.4, 1, 1.5, 60, 670, lo=50, hi=2100, lopot=9, trzask=.8), *kladz(877983, .3, 3, .8, 2.7, .75, hi=1500), *kladz(188960, 1.2, 3.4, .5, 2.7, .55, hi=1100)] + [kamien(t, .3, r, .5) for t, r in ((.3, .8), (.95, 1), (1.7, .7), (2.3, .9))], 2.7, 4, .5), 2.7, -18, rowno=.2)],
    # Czarna burza: pioruny zamknięte w pustej, głuchej przestrzeni
    'cburzas': [lambda: Z([tyl(.12, .7, 1, dl=.7), pio2(.14, 1, .58, 2.4), P(.14, L(814049, 0, 2.6, .8, rate=.72, hi=2200, fo=1.8)), grzmot(.14, 1, .5, .8), huk(.14, .8, .5, 2.2), dal(.3, .9, .45, 3)] + [prad(.14 + i * .035, .4, .36 + .03 * i, (.78, 1.66, 2.24)[i % 3]) for i in range(7)], 1.7, .32, 2, bij=.2, hi=4800)],
    'cburzaz': [lambda r=r, a=a, f=f: Z([prad(.02, .7, .4 * r, a, .35), f(.03, 1, .78 * r, .9), grzmot(.03, .9, .68 * r, .4), P(.035, L(814049, 0, .9, .4, rate=.9 * r, hi=1500, fo=.7))], 1.6, .26, .8, end=.95, hi=4600) for r, a, f in ((1, .78, pio), (.88, 2.24, pio2), (1.1, 1.66, pio), (.94, .86, pio2), (1.05, 2.3, pio))],
    'cburzat': [lambda: petla(kladz(212768, .3, 3, .8, 4, .5, hi=700) + kladz(671375, .5, 2.6, .5, 4, .5, hi=380) + trzaski(40, 4.4, 680, .9, .28, .5), 4, -22)],
    # Wir kości: klekoczące ostrza krążą i tną
    'wirks': [lambda: Z([kosc(.02, .8, .6), lamie(.03, .8, .58), P(.22, L(877977, .25, 1.8, .55, rate=.95, hi=2600, fi=.08, fo=.9)), machn(.12, .7, .8), machn(.3, .6, .95), machn(.46, .5, 1.1), huk(.03, .7, .75, 1.4), grzmot(.03, .9, .62, .5), swist(.2, .4, .55)] + klekot(20, .05, 1.0, 1.4, 690, .75), 1.5, .16, .9, hi=5600)],
    'wirkc': [lambda r=r, f=f: Z([swist(.03, .7, .66 * r), machn(.03, .8, 1.2 * r), f(.045, .8, .68 * r), kosc(.045, .7, .72 * r), rwij(.05, .45, .85 * r, .35), grzmot(.045, .65, .95 * r, .25)], 1.5, .07, .3, end=.4, hi=5600) for r, f in ((1, lamie), (1.1, lup), (.9, chrup), (1.05, lup), (.95, lamie))],
    'wirkt': [lambda: petla(wirowanie([*kladz(855833, .05, .62, .7, 2.4, .5, hi=2400, zak=.45), *kladz(877983, .3, 3, .6, 2.4, .9, hi=1600), F(3.1, .5, 1.5, 60, 700, hi=1500, lopot=12)] + klekot(34, 0, 3, .55, 701, .7, False), 2.4, 6, .6), 2.4, -19, rowno=.2)],
    # Krwawy bliźniak: dwa serca i krew, która płonie
    'blizs': [lambda: Z([P(.03, L(645898, .05, .4, 1, rate=.5, hi=700, fo=.25)), P(.2, L(645898, .05, .4, .8, rate=.56, hi=800, fo=.25)), rwij(.06, .8, .58, 1.4), zaplon(.05, .6, .7, .6), F(1.6, .9, .25, .4, 710, lo=55, hi=2000, lopot=8), P(.3, L(203105, .25, 1.8, .45, rate=.45, hi=1200, fi=.2, fo=1)), huk(.04, .6, .6, 1.4)], 1.6, .18, 1, hi=4800)],
    'blizt': [lambda: petla([F(4.8, .7, 2, 60, 720, lo=50, hi=1300, lopot=7, trzask=.5)] + kladz(442773, .2, 1.9, .3, 4.2, .4, hi=900) + [L(645898, .05, .3, v, t + k * .7, rate=r, hi=500, fo=.18) for k in range(7) for t, v, r in ((.03, 1, .52), (.2, .6, .6))], 4.2, -22, rowno=0)],
    # dwa wielkie cięcia (0,03 i 0,15 s), drugie cięższe
    'blizf': [lambda: Z([P(.03, L(395370, .12, .5, .8, rate=.62, hi=6000, fo=.3)), swist(.03, .7, .55), rwij(.04, .8, .62, 1), kosc(.035, .8, .6), grzmot(.035, .9, .66, .4), P(.15, L(395370, .12, .5, .9, rate=.5, hi=5600, fo=.35)), swist(.15, .8, .46), P(.17, L(530919, 0, 1.8, 1, rate=.5, hi=4500, fo=1.2)), pruj(.19, .6, .48), kosc(.155, 1, .48), grzmot(.155, 1, .5, .8), huk(.155, 1, .56, 2.4), P(.155, L(841831, .02, 2.6, .9, rate=.66, fo=1.8)), F(1.6, .7, .2, .35, 730, hi=2400, trzask=1), dal(.3, .8, .5, 2.4)], 1.8, .2, 1.5, bij=.0, hi=6200)],
}


def wirowanie(layers, dur, obr, moc):
    """Wir: dźwięk krąży wokół słuchacza, obr pełnych okrążeń na pętlę (całkowita liczba, żeby szew się zgadzał)."""
    n = max(a + len(d) for a, d in layers); o = np.zeros((n, 2))
    for a, d in layers: o[a:a + len(d)] += d
    f = 2 * np.pi * obr * np.arange(n) / SR / dur; o *= np.stack([1 + moc * np.sin(f), 1 + moc * np.sin(f + 2.2)], 1); return [(0, o)]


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
