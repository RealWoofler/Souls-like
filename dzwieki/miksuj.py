"""Składa dźwięki gry z nagrań CC0 z Freesound (lista autorów: zrodla.txt).
blender.exe -b --factory-startup --python dzwieki/miksuj.py [-- nazwa nazwa ...]
Warstwa: L(numer nagrania, od, do, głośność, at=opóźnienie, rate=tempo i wysokość, lo/hi=filtry w Hz, fi/fo=wejście i wygaszenie, rev=od tyłu)."""
import aud, numpy as np, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); SR = 44100
cache = {}


def raw(i):
    if i not in cache:
        s = aud.Sound(f'{HERE}/surowe/{i}.ogg'); d = np.array(s.data(), dtype=np.float32)
        if d.ndim == 1: d = d[:, None]
        if d.shape[1] == 1: d = np.repeat(d, 2, axis=1)
        cache[i] = d[:, :2], int(s.specs[0])
    return cache[i]


def band(d, lo, hi):
    """Łagodny filtr w dziedzinie częstotliwości: zostaje lo..hi."""
    if not lo and not hi: return d
    n = len(d); pad = n + SR // 5; f = np.fft.rfftfreq(pad, 1 / SR); g = np.ones_like(f)
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(d, pad, axis=0) * g[:, None], pad, axis=0)[:n]


def L(i, a=0, b=None, vol=1, at=0, rate=1, lo=0, hi=0, fi=.002, fo=.06, rev=False):
    d, sr = raw(i); d = d[int(a * sr):int(b * sr) if b else None]
    if rev: d = d[::-1]
    step = sr * rate / SR; x = np.arange(0, len(d) - 1, step)
    if step > 1: # bez tego wysokie tony zawijają się w piski
        n = len(d); f = np.fft.rfftfreq(n, 1 / sr); S = np.fft.rfft(d, axis=0); S[f > SR / 2 / rate * .95] = 0; d = np.fft.irfft(S, n, axis=0)
    d = np.stack([np.interp(x, np.arange(len(d)), d[:, c]) for c in (0, 1)], 1)
    d = band(d, lo, hi); d = d / (np.abs(d).max() + 1e-9) * vol
    n = len(d); fi = max(1, min(n, int(fi * SR))); fo = max(1, min(n, int(fo * SR)))
    d[:fi] *= np.linspace(0, 1, fi)[:, None]; d[n - fo:] *= (np.linspace(1, 0, fo) ** 1.6)[:, None]
    return int(at * SR), d


def hall(d, wet, dur):
    """Ciemny pogłos wielkiej hali: szum, który gaśnie i matowieje."""
    r = np.random.default_rng(7); n = int(dur * SR); t = np.arange(n) / SR
    ir = band(r.standard_normal((n, 2)) * np.exp(-5.5 * t / dur)[:, None], 120, 2200); ir[:int(.012 * SR)] = 0
    m = len(d) + n; w = np.fft.irfft(np.fft.rfft(d, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)
    out = np.zeros((m, 2)); out[:len(d)] = d; return out + w / (np.abs(w).max() + 1e-9) * np.abs(d).max() * wet


def mix(layers, drive=1.3, room=.18, tail=.8, end=None):
    n = max(a + len(d) for a, d in layers); out = np.zeros((n, 2))
    for a, d in layers: out[a:a + len(d)] += d
    out = band(out, 38, 0) # sam dudniący spód zjada głośność, a mało kto go słyszy
    if room: out = hall(out, room, tail)
    out = np.tanh(out * drive); out -= out.mean(axis=0)
    if end: out = out[:int(end * SR)]
    e = np.abs(out).max(axis=1); last = len(e) - np.argmax(e[::-1] > e.max() * .006); out = out[:last]
    k = min(len(out), int(.04 * SR)); out[-k:] *= np.linspace(1, 0, k)[:, None]
    return out / np.abs(out).max() * .89


R = {
    # --- mag
    'bolt': [lambda k=k, r=r: mix([L(683179, 0, .42, .7, rate=r, lo=140, fo=.2), L(60024, .08, .5, .5, rate=r * 1.25, fo=.15), L(528816, 0, .25, .45, rate=r, fo=.12)], room=.08, tail=.4) for k, r in enumerate((1.25, 1.4, 1.12))],
    'hit': [lambda: mix([L(645898, 0, .3, .8, rate=1.2, fo=.15), L(512471, .02, .12, .25, rate=.7, hi=5000)], room=.06, tail=.3),
            lambda: mix([L(237982, .12, .5, .9, rate=1.1, fo=.2), L(403252, .0, .1, .22, rate=.8, hi=5000)], room=.06, tail=.3),
            lambda: mix([L(385938, .16, .45, .8, fo=.15), L(512471, .08, .2, .22, rate=.65, hi=5000)], room=.06, tail=.3)],
    'jump': [lambda: mix([L(389634, .15, .55, 1, rate=.85, fo=.2), L(475135, .16, .5, .5, fo=.2)], room=.05, tail=.3)],
    'dash': [lambda: mix([L(523787, 1.62, 1.985, .55, rate=2, hi=4500, fi=.08, fo=.02), L(234547, .42, 1.2, 1, .15, rate=1.1, fo=.4), L(389634, .16, .5, .5, .15, rate=.7), L(528816, 0, .5, .5, .16, rate=.8, fo=.3)], room=.12)],
    'ready': [lambda: mix([L(320521, .04, .5, .8, rate=.75, hi=5200, fo=.35), L(470084, .02, .25, .5, rate=1.5, fo=.15)], room=.15, tail=.5)],
    'perfect': [lambda: mix([L(547042, .01, .7, .9, rate=.8, fo=.4), L(755056, .2, .9, .8, rate=1.25, fo=.4), L(683179, 0, .6, .5, rate=.85, fo=.3), L(475094, .28, .8, .35, rate=1.3, fo=.4)], room=.2)],
    'shield': [lambda: mix([L(475135, .14, .6, .6, rate=.9, fo=.3), L(329515, 0, .7, .7, rate=.8, hi=2600, fo=.5)], room=.15, tail=.6)],
    'parry': [lambda: mix([L(471095, .985, 1.6, .9, rate=.86, hi=8000, fo=.4), L(329515, 0, 1.1, .7, rate=.7, fo=.6), L(755056, .2, .8, .7, fo=.4), L(841804, 0, .8, .45, rate=.8, fo=.4)], room=.28, tail=1.1)],
    'hurt': [lambda: mix([L(237982, .12, .7, 1, rate=.85, fo=.3), L(192146, .16, .5, .5, rate=.85, fo=.1), L(385966, .24, .45, .6, rate=.8)], room=.1, tail=.5),
             lambda: mix([L(460509, .39, .8, 1, rate=.85, fo=.3), L(630594, .02, .38, .5, rate=.8, fo=.1), L(530919, 0, .5, .4, rate=.9, fo=.3)], room=.1, tail=.5)],
    'deny': [lambda: mix([L(470084, .02, .3, .6, rate=1.3, fo=.18), L(385939, 3.88, 4.15, .9, rate=1, lo=200, hi=2500, fo=.15)], room=.06, tail=.3)],
    'shard': [lambda: mix([L(422625, .28, .75, .7, rate=.72, hi=5200, fo=.3), L(541601, .2, .9, .3, rate=.7, hi=5500, fo=.5), L(856169, .9, 1.7, .5, rate=1.2, fi=.06, fo=.3)], room=.22, tail=.8)],
    # --- zaklęcia
    'lightning': [lambda: mix([L(475094, .19, 2.2, 1, fo=1.4), L(403252, 1.75, 2.45, .5, rate=.9, hi=8000, fo=.3), L(512471, 0, .21, .4, rate=.6, hi=7000), L(671375, 0, 1.2, .6, fo=.7)], room=.2, tail=1.2),
                  lambda: mix([L(195439, .5, 2.4, 1, rate=1.2, fo=1.2), L(398274, .25, .75, .45, rate=.8, hi=8000, fo=.3), L(475094, .25, 1.6, .7, rate=1.2, fo=.9), L(671375, 0, 1.2, .6, rate=1.1, fo=.7)], room=.2, tail=1.2)],
    'zap': [lambda: mix([L(398274, .28, .5, .8, rate=.72, hi=6500, fo=.1), L(645898, .05, .3, .5, rate=1.5, fo=.12)], room=.08, tail=.3),
            lambda: mix([L(403252, 2.2, 2.46, .8, rate=.75, hi=6500, fo=.1), L(645898, .05, .3, .5, rate=1.3, fo=.12)], room=.08, tail=.3),
            lambda: mix([L(341612, 1.4, 1.65, .8, rate=.7, hi=6500, fo=.12), L(645898, .05, .3, .5, rate=1.4, fo=.12)], room=.08, tail=.3)],
    'hole': [lambda: mix([L(567241, 0, 3.4, .9, rate=.85, lo=130, hi=4000, fi=.3, fo=1.2), L(188960, 1.1, 4.2, .7, rate=.85, hi=2500, fi=.3, fo=1), L(212768, 0, 3, .3, rate=.75, fi=.2, fo=1.4), L(856169, .7, 1.9, .35, .3, rate=.5, fi=.4, fo=.8)], room=.2, end=3.9)],
    'fall': [lambda: mix([L(260554, .1, 1.5, .9, rate=.95, rev=True, fi=.3, fo=.12), L(171255, .07, 1.3, .5, .1, rate=.85, hi=3500, fi=.3, fo=.5), L(244926, .1, 1.6, .7, fi=.4, fo=.3)], room=.1)],
    'boom': [lambda: mix([L(841831, .04, 2.2, 1, fo=1.2), L(703247, .04, 1.8, .55, fo=1), L(755056, .2, 1.6, .7, fo=.8)], 1.6),
             lambda: mix([L(186932, 1.8, 3.6, .55, fi=.004, fo=1.2), L(751843, .26, 1.6, 1.1, fo=.8), L(703248, .04, 1.8, .5, rate=.8, fo=1)], 1.6),
             lambda: mix([L(753338, .36, 2.2, 1, fo=1), L(524312, 0, 1, .6, rate=.85, fo=.6), L(258195, 1.2, 2.6, .35, fo=.9)], 1.6)],
    'ignite': [lambda: mix([L(412558, .42, 1.9, .9, fo=.8), L(534702, .04, .6, .6, fo=.4), L(683179, 0, .9, .5, rate=.75, fo=.5)], room=.1)],
    'combine': [lambda: mix([L(814049, 0, 2.2, .9, rate=.95, fo=1.3), L(755056, .2, 2, .9, rate=.85, fo=.9), L(475094, .25, 1.8, .5, rate=.8, fo=1), L(541601, .02, 1.2, .2, rate=.5, hi=3500, fo=.8)], 1.5, .25, 1.2)],
    # --- Malgor
    'roar': [lambda: mix([L(85568, .1, 1.6, .9, rate=.78, fo=.5), L(344903, .2, 2.2, .7, rate=.9, fo=.7), L(203105, .25, 1.6, .28, rate=.6, hi=2800, fo=.8)], 1.8, .3, 1.5),
             lambda: mix([L(203105, .22, 2, .55, rate=.62, hi=3200, fo=.9), L(222523, 1.1, 3, .9, rate=.8, fo=.8), L(671375, 0, 1.2, .5, fo=.6)], 1.8, .3, 1.5),
             lambda: mix([L(267452, 1.95, 3.6, .9, rate=.75, fo=.8), L(435149, 1.2, 2.6, .8, rate=.75, fo=.6), L(113110, .4, 2.6, .5, fo=.8)], 1.8, .3, 1.5)],
    'charge': [lambda: mix([L(683667, 3.02, 3.98, .7, fi=.3, fo=.08), L(344903, 1, 1.9, .7, rate=1, fi=.15, fo=.2), L(203105, .4, 1.3, .4, rate=.65, hi=2400, rev=True, fi=.3, fo=.1)], 1.5, .15),
               lambda: mix([L(683667, 3.02, 3.98, .6, rate=.95, fi=.3, fo=.08), L(222523, 1.2, 2.1, .8, rate=1.05, fi=.2, fo=.2), L(276577, 3.2, 4.2, .4, rate=.9, lo=180, fi=.3, fo=.1)], 1.5, .15),
               lambda: mix([L(683667, 3.02, 3.98, .6, rate=1.05, fi=.3, fo=.08), L(435149, 1.35, 2.2, .8, fi=.2, fo=.2), L(188960, 1.5, 2.4, .3, fi=.3, fo=.1)], 1.5, .15)],
    'laser': [lambda: mix([L(152322, .9, 3.9, .5, rate=.95, fi=.05, fo=.5), L(152322, .5, 5, .7, rate=1.5, lo=220, fi=.05, fo=.5), L(203105, .25, 2.2, .4, rate=.6, hi=2200, fi=.15, fo=.6), L(398274, 0, 3, .25, rate=.6, hi=3500, fi=.1, fo=.5)], 1.6, .12, end=3.3)],
    'orb': [lambda r=r: mix([L(683179, 0, .5, .8, rate=r, hi=2200, fo=.25), L(367182, .18, .4, .6, rate=r, fo=.1), L(188960, 2.1, 2.35, .25, rate=r, hi=2000, fo=.12)], room=.1, tail=.5) for r in (.72, .8, .65)],
    'thud': [lambda: mix([L(513694, .13, .7, .8, rate=.75, fo=.3), L(470084, .02, 1.1, .9, fo=.7), L(711657, 0, .9, .4, fo=.5)], 1.5),
             lambda: mix([L(385938, .16, .6, .8, rate=.7, fo=.3), L(645898, .05, .6, .9, rate=.8, fo=.3), L(703248, .05, 1.2, .4, fo=.7)], 1.5),
             lambda: mix([L(105287, .03, 1, .7, rate=.75, fo=.6), L(751843, .26, 1, .9, fo=.5), L(567249, .6, 1.4, .25, .05, fo=.6)], 1.5)],
    'steal': [lambda: mix([L(188960, 1.5, 2.8, .7, rate=.95, fi=.1, fo=.4), L(856169, .65, 1.9, .7, rate=.75, fi=.1, fo=.5), L(523787, 1.2, 1.985, .3, rate=.8, hi=2800, fi=.3, fo=.04), L(645898, .05, .6, .6, .95, rate=.75, fo=.3)], 1.4, .25, 1.2)],
    'stagger': [lambda: mix([L(524312, 0, 1.2, 1, rate=.9, fo=.6), L(221528, .33, .9, .3, rate=.6, hi=5000, fo=.3), L(267452, 2, 3.8, .75, .12, rate=.85, fo=.9), L(671375, 0, 1.8, .8, fo=.9)], 1.6, .25, 1.2)],
    'cue': [lambda: mix([L(442769, 0, .4, .55, rate=.62, hi=6000, fo=.25), L(645898, .05, .45, .8, rate=1.1, fo=.2), L(841804, 0, .6, .5, rate=1.1, fo=.35)], room=.2, tail=.6)],
    'crack': [lambda: mix([L(524312, 0, .6, .9, rate=1.1, fo=.35), L(630594, .02, .38, .5, rate=.8)], room=.12, tail=.5),
              lambda: mix([L(422621, 1.5, 2.2, .7, rate=.65, hi=5000, fo=.4), L(711657, 0, .6, .8, rate=.9, fo=.35)], room=.12, tail=.5),
              lambda: mix([L(192146, .26, .6, .6, rate=.65, fo=.1), L(385938, .16, .5, .8, rate=.9, fo=.2)], room=.12, tail=.5)],
    'crumble': [lambda: mix([L(567249, .1, 2.6, .8, rate=.85, fo=1.3), L(222521, .6, 2.6, .8, fi=.05, fo=1.2), L(336023, 1.2, 2.8, .5, .1, rate=.8, fo=1)], 1.4)],
    # --- cięcie i łańcuchy
    'slash': [lambda: mix([L(507466, .24, .6, .7, rate=.75, fo=.2), L(395370, .12, .5, .5, rate=.8, hi=8000, fo=.2), L(234547, .45, 1.1, .8, rate=1.2, fo=.35)], 1.4, .12, .6)],
    'carve': [lambda: mix([L(395370, .12, .45, .6, rate=.82, hi=8500, fo=.18), L(530919, .02, .7, .9, rate=1.1, fo=.35), L(385966, .24, .45, .8, rate=.9)], 1.7, .08, .5),
              lambda: mix([L(547042, .05, .4, .5, rate=.9, fo=.2), L(192146, .26, .55, .6, rate=.9, fo=.1), L(530919, .05, .6, .9, rate=.95, fo=.3), L(645898, .08, .4, .7)], 1.7, .08, .5),
              lambda: mix([L(395370, .12, .4, .55, rate=.7, hi=8000, fo=.18), L(385965, 1.62, 1.78, .7, rate=.8), L(530919, .05, .6, .8, rate=1.2, fo=.3), L(385966, .24, .45, .8, rate=.75)], 1.7, .08, .5)],
    'star': [lambda: mix([L(751843, .27, 1.2, 1, fo=.6), L(697057, .4, 1.4, .45, rate=.8, fo=.7)], 1.5, .2)],
    'draw': [lambda: mix([L(697758, .25, .9, .7, rate=.95, hi=5000, fi=.25, fo=.1), L(320521, .04, .6, .5, .42, rate=.8, hi=6500, fo=.35), L(683667, 3.3, 3.98, .6, fi=.2, fo=.05)], 1.4, .2, .7)],
    'lunge': [lambda: mix([L(877977, .5, 1.5, .9, rate=1.2, fi=.02, fo=.5), L(753338, .36, 1.3, .9, fo=.6), L(389634, .16, .5, .6, rate=.6, fo=.2), L(524312, 0, .6, .5, fo=.4)], 1.6, .15)],
    'whoosh': [lambda: mix([L(507466, .2, .44, .8, rate=1.1, fi=.05, fo=.05), L(234547, .3, .62, .9, rate=1.6, fi=.05, fo=.04)], 1.5, 0, end=.19)],
    'sever': [lambda: mix([L(385966, .245, .45, .8, rate=.8), L(395370, .12, .5, 1, rate=.8, hi=9500, fo=.3), L(530919, 0, 1.6, 1.2, .02, rate=.9, lo=90, fo=.9), L(192146, .26, .6, .9, .05, rate=.8, lo=150, fo=.1), L(671375, .02, 1.2, .5, rate=1.1, fo=.8), L(30931, 0, .6, .45, .08, rate=.75, hi=6000, fo=.4)], 1.5, .12, .9)],
    'rip': [lambda: mix([L(530919, .0, 1.6, .9, rate=.75, fo=.9), L(385965, 1.1, 1.78, .7, .12, rate=.75, fo=.1), L(704771, 2.4, 3.16, .6, .3, rate=.75, fo=.2), L(422723, 2.2, 2.54, .6, .08, rate=.7, fo=.1), L(578874, .04, .5, .5, .55, rate=.7, fo=.1)], 1.6, .12, .8)],
    'skid': [lambda: mix([L(567249, .3, 1.4, .8, rate=1.2, fi=.03, fo=.6), L(385939, 1, 1.9, .7, rate=1.2, hi=3500, fi=.03, fo=.5), L(697758, .7, 1.4, .3, hi=4500, fo=.4)], 1.4, .1, .6)],
    'plunge': [lambda: mix([L(171255, .2, 1.2, .7, rate=.8, hi=3500, fi=.15, fo=.4), L(877977, .33, 1.3, .9, rate=.95, fi=.1, fo=.4), L(244926, .1, 1, .6, fi=.1, fo=.4)], 1.4, .15)],
    'chain': [lambda: mix([L(593458, 1.8, 2.5, .5, rate=.6, hi=2800, fo=.3), L(871034, .25, .55, .7, rate=.5, hi=3000, fo=.15), L(841804, 0, .5, .7, rate=.9, fo=.3)], 1.5, .14, .7),
              lambda: mix([L(733601, 5.85, 6.5, .55, rate=.6, hi=2800, fo=.3), L(209380, .05, .6, .3, rate=.55, hi=3000, fo=.3), L(329515, 0, .5, .8, rate=1.1, fo=.3)], 1.5, .14, .7),
              lambda: mix([L(871034, .25, .55, .7, rate=.45, hi=2800, fo=.2), L(593458, .4, .9, .4, rate=.6, hi=3000, fo=.3), L(841804, 0, .5, .7, rate=.75, fo=.3)], 1.5, .14, .7)],
    'bind': [lambda: mix([L(841804, 0, .9, .9, rate=.8, fo=.5), L(871034, .25, .55, .6, rate=.55, hi=6000, fo=.1), L(645898, .08, .4, .6)], 1.5, .15, .7)],
    'snap': [lambda: mix([L(547042, .02, .6, .8, rate=.75, fo=.3), L(871034, .28, .55, .6, rate=.6, hi=6500, fo=.15), L(645898, .08, .4, .8, rate=1.1), L(733601, 5.9, 6.4, .35, .08, rate=.6, hi=6000, fo=.2)], 1.5, .14, .7)],
    # --- super atak i wielkie chwile
    'ultready': [lambda: mix([L(697057, .1, 2, .8, rate=.8, fo=1), L(207809, 1, 2.8, .5, rate=.6, hi=1500, fi=.2, fo=1), L(493132, .23, .7, .8, rate=.8, fo=.2)], 1.4, .3, 1.6)],
    'ultcharge': [lambda: mix([L(683667, 2.65, 3.98, .9, rate=.95, fi=.2, fo=.05), L(207809, .8, 2, .45, rate=.75, hi=1800, fi=.7, fo=.15), L(222521, .7, 2.2, .6, fi=.6, fo=.2)], 1.6, .12, .6)],
    'impact': [lambda: mix([L(753338, .38, 2.4, 1, rate=.85, fo=1.2), L(671375, .02, 2, .9, rate=.85, fo=1), L(703247, .05, 2.6, .6, rate=.8, fo=1.4), L(222521, .7, 2.8, .3, fo=1.4), L(195439, .55, 2.6, .4, fo=1.3), L(841831, .04, 2, .7, fo=1.2)], 1.7, .3, 1.8)],
    'win': [lambda: mix([L(222517, 0, 4, .9, rate=.85, fo=2.5), L(207809, 0, 3.8, .5, .3, rate=.75, hi=2000, fi=.8, fo=1.8)], 1.3, .35, 2.2)],
    'lose': [lambda: mix([L(222517, 0, 4, .8, rate=.8, fo=2.5), L(276577, 3.3, 5.2, .6, .5, rate=.75, lo=120, hi=2000, fi=.3, fo=1.4), L(493132, .23, 1.8, .8, 1, rate=.7, fo=.5)], 1.4, .35, 2.2)],
}

if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(f'{HERE}/gra', exist_ok=True); total = 0
    for name, makes in R.items():
        if only and name not in only: continue
        for k, make in enumerate(makes):
            d = make().astype(np.float32); f = f'{HERE}/gra/{name}{k + 1}.ogg'
            if os.path.exists(f): os.remove(f)
            aud.Sound.buffer(d, SR).write(f, SR, aud.CHANNELS_STEREO, aud.FORMAT_S16, aud.CONTAINER_OGG, aud.CODEC_VORBIS, 128000)
            total += os.path.getsize(f); e = np.sqrt(np.convolve((d ** 2).mean(1), np.ones(441) / 441, 'same'))
            S = np.abs(np.fft.rfft(d.mean(1))) ** 2; fr = np.fft.rfftfreq(len(d), 1 / SR)
            print(f'OK {name}{k + 1:<2} {len(d) / SR:4.2f}s szczyt {e.argmax() / SR:4.2f} rms {np.sqrt((d ** 2).mean()):.2f} srodek {(S * fr).sum() / S.sum():5.0f}Hz >4k {S[fr > 4000].sum() / S.sum():.2f}')
    print('OK razem', total // 1024, 'kB')
