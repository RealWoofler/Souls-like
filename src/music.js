import { loadInstruments, hall } from './instruments.js?v=8f37c416';

// Muzyka komponowana na żywo: wspólny motyw, który w każdej fazie gra mocniejszy skład, i osobna muzyka na Siedem Kaźni.
const BPM = [0, 126, 140, 156], ULT_BPM = 150;
/** O ile sekund naprzód planuje nuty: tak długa klatka nie zrobi jeszcze dziury w muzyce. */
const AHEAD = .25;
/** Walc Dyrygenta: ćwierćnuty na minutę. Na te uderzenia padają jego ciosy. */
export const WALC = 144;
/** Drugi akt: marsz, szybszy i na cztery. */
export const MARSZ = 156;
/** Trzeci akt: solo, presto. */
export const SOLO = 176;

// ---------- nuty (MIDI), tonacja d-moll
const Dm = { r: 38, t: [62, 65, 69] }, Bb = { r: 34, t: [58, 62, 65] }, C = { r: 36, t: [60, 64, 67] }, Gm = { r: 43, t: [62, 67, 70] }, A = { r: 33, t: [61, 64, 69] }, Eb = { r: 39, t: [63, 67, 70] }, F = { r: 41, t: [60, 65, 69] };
const FORM = [Dm, Dm, Bb, C, Dm, Gm, Bb, A, Gm, Dm, Eb, A, Bb, C, Dm, A];
/** Motyw Malgora, takt po takcie: [szesnastka, nuta, długość]. */
const THEME = [
  [[0, 74, 6], [6, 76, 2], [8, 77, 8]], [[0, 76, 6], [6, 74, 2], [8, 69, 8]], [[0, 70, 6], [6, 74, 2], [8, 77, 8]], [[0, 76, 4], [4, 79, 4], [8, 76, 8]],
  [[0, 77, 6], [6, 79, 2], [8, 81, 8]], [[0, 82, 6], [6, 81, 2], [8, 79, 8]], [[0, 77, 4], [4, 74, 4], [8, 70, 4], [12, 74, 4]], [[0, 73, 8], [8, 76, 8]],
  [[0, 79, 4], [4, 82, 4], [8, 86, 8]], [[0, 81, 12], [12, 77, 4]], [[0, 79, 4], [4, 82, 4], [8, 87, 8]], [[0, 85, 8], [8, 81, 8]],
  [[0, 86, 6], [6, 84, 2], [8, 82, 8]], [[0, 84, 6], [6, 82, 2], [8, 79, 8]], [[0, 81, 4], [4, 77, 4], [8, 74, 8]], [[0, 73, 4], [4, 76, 4], [8, 81, 8]],
];
// walc Dyrygenta, takt po takcie po sześć ósemek: [ósemka, nuta, długość]
const WALTZ = [Dm, Dm, A, A, Gm, A, Dm, Dm, Dm, Eb, Eb, Dm, Gm, Dm, A, Dm];
const TUNE = [
  [[0, 74, 4], [4, 77, 2]], [[0, 81, 4], [4, 80, 1], [5, 81, 1]], [[0, 79, 4], [4, 76, 2]], [[0, 73, 6]], [[0, 74, 2], [2, 79, 2], [4, 82, 2]], [[0, 81, 3], [3, 79, 1], [4, 76, 2]], [[0, 77, 2], [2, 76, 2], [4, 74, 2]], [[0, 69, 6]],
  [[0, 74, 4], [4, 77, 2]], [[0, 82, 4], [4, 79, 2]], [[0, 75, 2], [2, 79, 2], [4, 82, 2]], [[0, 81, 6]], [[0, 86, 4], [4, 82, 2]], [[0, 81, 2], [2, 77, 2], [4, 74, 2]], [[0, 73, 2], [2, 76, 2], [4, 79, 2]], [[0, 74, 6]],
];
// marsz, takt po takcie po szesnaście szesnastek; kropkowany rytm jak rozkaz
const MARCH = [Dm, Dm, A, Dm, Bb, Gm, A, A, F, C, Dm, A, Bb, Eb, A, Dm];
const ORDER = [
  [[0, 69, 3], [3, 69, 1], [4, 74, 4], [8, 74, 3], [11, 76, 1], [12, 77, 4]], [[0, 76, 3], [3, 74, 1], [4, 77, 4], [8, 74, 8]], [[0, 73, 3], [3, 74, 1], [4, 76, 4], [8, 79, 3], [11, 77, 1], [12, 76, 4]], [[0, 77, 3], [3, 76, 1], [4, 74, 12]],
  [[0, 74, 3], [3, 74, 1], [4, 77, 4], [8, 82, 3], [11, 81, 1], [12, 79, 4]], [[0, 79, 3], [3, 77, 1], [4, 74, 4], [8, 70, 8]], [[0, 69, 2], [2, 73, 2], [4, 76, 4], [8, 79, 2], [10, 76, 2], [12, 73, 4]], [[0, 76, 4], [4, 81, 12]],
  [[0, 81, 3], [3, 81, 1], [4, 84, 4], [8, 81, 3], [11, 79, 1], [12, 77, 4]], [[0, 79, 3], [3, 77, 1], [4, 76, 4], [8, 72, 8]], [[0, 77, 3], [3, 79, 1], [4, 81, 4], [8, 86, 4], [12, 81, 4]], [[0, 82, 3], [3, 81, 1], [4, 79, 4], [8, 76, 4], [12, 73, 4]],
  [[0, 74, 3], [3, 77, 1], [4, 82, 4], [8, 86, 8]], [[0, 87, 3], [3, 86, 1], [4, 82, 4], [8, 79, 8]], [[0, 81, 2], [2, 79, 2], [4, 76, 2], [6, 73, 2], [8, 76, 2], [10, 79, 2], [12, 85, 4]], [[0, 86, 4], [4, 81, 2], [6, 77, 2], [8, 74, 8]],
];
/** Finał Dyrygenta: uderzenia batuty maga (od początku części „graja”) i ostatnie tyknięcia metronomu (od początku części „kurtyna”). */
export const DOWNBEATS = [.2, 1, 1.8], TICKS = [.55, .9, 1.3, 1.8, 2.5];
// solo: skrzypce gonią szesnastkami po akordach (0-2 akord, 3-5 oktawę wyżej), a w drugiej części śpiewa nad nimi motyw walca
const CADENZA = [Dm, Dm, Gm, A, Dm, Bb, Eb, A, Dm, C, Bb, A, Gm, Dm, Eb, A];
const RUNS = [[0, 1, 2, 1, 3, 2, 1, 2, 4, 3, 2, 3, 5, 4, 3, 2], [5, 4, 5, 3, 5, 2, 5, 1, 5, 2, 5, 3, 5, 4, 5, 3], [5, 4, 3, 4, 3, 2, 3, 2, 1, 2, 1, 0, 1, 2, 3, 4], [0, 3, 1, 4, 2, 5, 1, 4, 0, 3, 2, 5, 4, 3, 2, 1]];
const CRY = [[[0, 86, 6], [6, 89, 2], [8, 88, 4], [12, 86, 4]], [[0, 84, 6], [6, 88, 2], [8, 91, 8]], [[0, 89, 4], [4, 86, 4], [8, 82, 8]], [[0, 85, 4], [4, 88, 4], [8, 81, 8]], [[0, 82, 3], [3, 86, 3], [6, 91, 2], [8, 90, 4], [12, 91, 4]], [[0, 89, 6], [6, 88, 2], [8, 86, 8]], [[0, 87, 3], [3, 91, 3], [6, 94, 10]], [[0, 93, 4], [4, 91, 4], [8, 88, 4], [12, 85, 4]]];
const ROLL = [.55, 0, .3, .3, 1, 0, .5, .3, .55, 0, .3, .3, 1, .4, .5, .5]; // werbel marszowy
// rytm gitar: 2 akcent, 1 tłumione uderzenie
const RIFF = [null, null, [2, 0, 1, 1, 0, 1, 1, 0, 2, 0, 1, 1, 0, 1, 1, 1], [2, 1, 1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1, 2, 1]];
const KICK = [null, null, [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0], [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1]];
// Siedem Kaźni: wszystko kręci się wokół niskiego d, a ciągnie do es (półton wyżej) i as (tryton), więc nigdy nie brzmi pogodnie
const ROOTS = [38, 38, 39, 38, 41, 39, 38], OTHER = [39, 44, 38, 44, 40, 45, 44]; // na czym stoi riff i dokąd uderza w drugiej połowie taktu
const DOOM = [2, 0, 0, 1, 0, 0, 2, 0, 1, 0, 2, 0, 0, 1, 0, 1], RAGE = [2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2, 1]; // najpierw ciężki krok, potem pościg
const CHANT = { 0: 0, 3: 0, 6: 1, 8: 0, 11: 0, 14: -1 }; // skandowanie mnichów: kiedy i o ile półtonów od podstawy

// głośność, pogłos i położenie w stereo
const MIX = {
  kick: [.26, .02], snare: [.8, .16], tom: [.36, .3], hat: [.24, 0, .25], crash: [.42, .25, -.2], riser: [.3, .3], boom: [.5, .3],
  gtrL: [.34, .05, -.75], gtrR: [.34, .05, .75], bass: [.24, 0], lead: [.4, .25, .12], choir: [.34, .5], monks: [.36, .5], ha: [.4, .45],
  organ: [.1, .45], stac: [.4, .28, -.35], strs: [.28, .4, .3], brass: [.36, .35, .18], bell: [.2, .6],
  harp: [.2, .5, -.1], mist: [.1, .4], glass: [.12, .7, .15],
};

/**
 * Cicha muzyka zakończeń: Malgora i Króla (trzy propozycje). Każda to krótkie frazy: [sekunda sceny, nuty], a nuta to [instrument, wysokość, opóźnienie, długość, głośność].
 * Frazę włącza czas sceny, więc muzyka trzyma się obrazu także po pauzie i po klawiszu M. Od d-moll (na dnie) do D-dur, gdy sala złocieje.
 */
const pad = (notes, at, vol = 1, len = 7) => notes.map((n) => ['mist', n, at, len, vol]);
export const EPILOG = {
  // zakończenie Malgora (oddaje.js): cisza po cięciu, nuta na każde zaklęcie, które z niego wychodzi (LEAVE) i które wchodzi w kostur (ENTER); motyw jak w 'harfa', d-moll rozjaśnia się w D-dur
  malgor: [
    [8.35, pad([38, 45], 0, .8, 4)], [10.2, [['harp', 50, 0, 4, .6], ...pad([46, 53], 0, .7, 4)]], [12.05, [...pad([38, 45], 0, .8, 4), ['harp', 38, 0, 4, .5]]],
    [12.35, [['harp', 69, 0, 4, .7], ['harp', 45, 0, 4, .4]]], [12.8, [['harp', 74, 0, 4, .75]]], [13.15, [['harp', 76, 0, 4, .7], ...pad([43, 50, 58], 0, .7, 4)]], [13.75, [['harp', 77, 0, 4, .8], ['harp', 46, 0, 4, .45]]],
    [14.65, [['harp', 74, 0, 4, .8], ['harp', 43, 0, 4, .5], ...pad([45, 52, 57], 0, .7, 4)]], [15.5, [['harp', 62, 0, 4, .55]]], [16.08, [['harp', 73, 0, 4, .7]]], [16.42, [['harp', 69, 0, 3, .5], ['harp', 74, .1, 3, .5], ['harp', 76, .2, 3, .55]]], [17.12, [['harp', 66, 0, 4, .55], ...pad([43, 50, 59], 0, .7, 4)]],
    [17.82, [['harp', 69, 0, 4, .55]]], [18, [['harp', 74, 0, 4, .57]]], [18.2, [['harp', 76, 0, 4, .6]]], [18.4, [['harp', 78, 0, 4, .62]]], [18.95, [...pad([45, 52, 57, 61], 0, .8, 4), ['harp', 45, 0, 4, .6]]], [19.72, [['harp', 81, 0, 4, .8], ['harp', 57, 0, 4, .5]]],
    [20.65, [...pad([38, 50, 57, 66], 0, .8, 5), ['harp', 38, 0, 4, .6], ['harp', 50, .02, 4, .5]]], [21.5, [['harp', 78, 0, 4, .65], ['harp', 74, .8, 4, .55]]], [22.7, [['harp', 86, 0, 4, .3]]],
  ],
  harfa: [ // motyw walki zwolniony do pojedynczych nut
    [2.4, [...pad([38, 45], 0), ['harp', 50, .1, 4, .7], ['harp', 69, .8, 4, .6]]], [4, [['harp', 74, 0, 4, .8], ['harp', 76, .9, 4, .7]]], [5.7, [['harp', 77, 0, 4, .85], ['harp', 69, .9, 4, .5], ...pad([46, 53], .2)]],
    [8.4, [...pad([43, 50, 58], 0, .9), ['harp', 43, 0, 4, .7], ['harp', 70, 0, 4, .6], ['harp', 74, .9, 4, .7]]], [10.2, [['harp', 79, 0, 4, .8], ['harp', 77, .9, 4, .65]]], [11.9, [...pad([45, 52, 57], 0, .9, 4), ['harp', 45, 0, 4, .7], ['harp', 76, 0, 4, .75], ['harp', 73, .9, 4, .6]]],
    [14.6, pad([38, 45], 0, .8, 4)], [16, [...pad([50, 57, 62, 66], 0, .8), ['harp', 62, .1, 4, .6], ['harp', 66, .5, 4, .6], ['harp', 69, .9, 4, .65]]],
    [18, [...pad([43, 50, 59], 0, .9, 5), ['harp', 43, 0, 4, .6], ['harp', 74, .1, 4, .75], ['harp', 76, 1, 4, .7]]], [20, [...pad([38, 45, 54], 0, 1, 4), ['harp', 50, 0, 4, .6], ['harp', 78, 0, 4, .85]]], [21.4, [['harp', 74, 0, 4, .7], ['harp', 86, .5, 4, .35]]],
  ],
  szklo: [ // bez melodii: długie akordy i jedna szklana nuta nad każdym
    [2.4, [...pad([38, 45, 53], 0), ['glass', 69, 1, 4, .8]]], [5.4, [...pad([46, 53], 0), ['glass', 74, .6, 4, .8], ['glass', 77, 2, 4, .5]]], [8.4, [...pad([43, 50, 58], 0), ['glass', 70, .4, 4, .8]]], [10.8, [['glass', 79, 0, 4, .7]]], [12, [...pad([45, 52, 57], 0, 1, 4), ['glass', 76, .3, 4, .7]]],
    [14.6, pad([38, 45], 0, .8, 4)], [16, [...pad([50, 57, 66], 0), ['glass', 78, .4, 4, .8]]], [18.4, [...pad([43, 50, 59], 0, 1, 5), ['glass', 74, .3, 4, .8]]], [20.6, [...pad([38, 45, 54], 0), ['glass', 69, .2, 4, .7], ['glass', 78, .9, 4, .6]]],
  ],
  organy: [ // jeden głos organów nad stojącą podstawą, jak w pustej katedrze
    [2.6, [['organ', 50, 0, 4, .6], ['organ', 62, .4, 2.6, .8]]], [5.6, [['organ', 64, 0, .9, .8], ['organ', 65, .9, 2, .8], ['organ', 46, .9, 3, .6]]], [8.6, [['organ', 43, 0, 3.2, .6], ['organ', 70, 0, 1.6, .8], ['organ', 67, 1.6, 1.6, .75]]], [11.8, [['organ', 45, 0, 2.4, .6], ['organ', 64, 0, 1.2, .75], ['organ', 61, 1.2, 1.2, .7]]],
    [14.6, pad([38, 45], 0, 1.15, 4)], [16, [['organ', 50, 0, 2.2, .5], ['organ', 57, 0, 2.2, .45], ['organ', 66, .3, 1.9, .7]]], [18.2, [['organ', 43, 0, 2.2, .5], ['organ', 59, 0, 2.2, .45], ['organ', 67, 0, 2.2, .7]]], [20.4, [['organ', 38, 0, 3.4, .6], ['organ', 57, 0, 3.4, .45], ['organ', 66, 0, 3.4, .7], ['organ', 62, 0, 3.4, .4]]],
  ],
};
/** Która fraza muzyki `name` należy do sekundy t sceny ('' przed pierwszą). */
export function cue(name, t) { let i = -1; for (const [at] of EPILOG[name]) if (t >= at) i++; return i < 0 ? '' : `${name}:${i}`; }

/** Orkiestra podłączona do dowolnego kontekstu audio (gra albo test). */
export class Band {
  constructor(ctx, out, kit) {
    this.ctx = ctx; this.kit = kit; this.ringing = [];
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = .004; limit.release.value = .16;
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000;
    const room = hall(ctx), wet = ctx.createGain(); wet.gain.value = .9;
    this.tone.connect(limit); room.connect(wet); wet.connect(this.tone); limit.connect(out);
    this.bus = {};
    for (const [k, [vol, send, pan = 0]] of Object.entries(MIX)) {
      const g = ctx.createGain(), p = ctx.createStereoPanner(), s = ctx.createGain();
      g.gain.value = vol; p.pan.value = pan; s.gain.value = send;
      g.connect(p); p.connect(this.tone); p.connect(s); s.connect(room);
      this.bus[k] = g;
    }
  }

  hit(name, t, vol = 1, rate = 1) { this.play(this.kit[name], name, t, vol, rate); }

  play(buffer, bus, t, vol, rate, dur = 0, release = .05) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.setValueAtTime(vol, t);
    if (dur && dur < buffer.duration / rate) { g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + release); }
    s.connect(g); g.connect(this.bus[bus]); s.start(t);
    if (dur) s.stop(t + dur + release + .01);
    const e = { s, g, at: t, end: t + (dur ? dur + release : buffer.duration / rate) };
    this.ringing.push(e);
    if (this.ringing.length > 160) this.ringing = this.ringing.filter((q) => q.end > this.ctx.currentTime);
  }

  note(name, m, t, dur, vol = 1, release = .08, bus = name) {
    const set = this.kit[name], s = set.reduce((a, b) => (Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a));
    this.play(s.b, bus, t, vol, 2 ** ((m - s.m) / 12), dur, release);
  }

  /** Ta sama partia zagrana dwa razy, lewo i prawo, z minimalną różnicą: stąd szeroka ściana gitar. */
  riff(name, m, t, dur, vol) {
    this.note(name, m + .03, t, dur, vol, .04, 'gtrL'); this.note(name, m - .04, t + .007 + Math.random() * .004, dur, vol, .04, 'gtrR');
  }

  /** Ucisza wszystko, co jeszcze wybrzmiewa; nuty zaplanowane na później w ogóle nie zagrają. */
  choke(t, fade = .05) {
    for (const { s, g, at } of this.ringing) { if (at > t) { s.stop(t); continue; } g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, fade); }
    this.ringing = [];
  }

  melody(bar, s, t, len, parts) {
    for (const [at, n, l] of THEME[bar]) if (at === s) for (const [name, shift, vol] of parts) this.note(name, n + shift, t, len * l * .96, vol, .12);
  }

  /** Jedna szesnastka walki; i liczy od początku fazy. */
  step(level, i, t, len) {
    const s = i % 16, bar = Math.floor(i / 16) % 16, again = i >= 256, B = bar >= 8, ch = FORM[bar], low = ch.r - (ch.r > 38 ? 24 : 12);
    const end = bar % 8 === 7, stop = level === 3 && bar === 15 && s >= 8; // oddech przed powrotem motywu
    const arp = ch.t[[0, 2, 1, 2, 0, 2, 1, 2][s % 8]];
    if (s === 0 && bar % 8 === 0) { this.hit('crash', t, level === 1 ? .6 : 1); this.hit('boom', t, level === 1 ? .55 : .4); }

    if (level === 1) { // Głód: organy, mnisi i wielkie bębny
      if ([0, 6, 10].includes(s)) this.hit('tom', t, s ? .6 : 1, s === 10 ? 1.12 : .9);
      if (end && s >= 8) this.hit('tom', t, .35 + (s - 8) * .08, 1.35 - (s - 8) * .05);
      if (s % 8 === 0) this.hit('kick', t, .7);
      if (s % 4 === 2) this.hit('hat', t, .5);
      if (s === 0) {
        this.note('bass', low, t, len * 15, .8, .2);
        for (const n of [ch.r, ch.r + 12, ...ch.t]) this.note('organ', n, t, len * 15.5, .8, .25);
        if (bar >= 2 || again) for (const n of [ch.t[0] - 12, ch.t[2] - 12, ch.r]) this.note('monks', Math.max(38, n), t, len * 15.5, .7, .3);
      }
      if ((bar >= 4 || again) && s % 2 === 0) this.note('stac', arp, t, .28, s % 8 ? .6 : 1);
      if (B) this.melody(bar, s, t, len, [['brass', -12, 1]]);
      else if (again) this.melody(bar, s, t, len, [['choir', -12, .9]]);
      return;
    }

    // Uczta (2) i Przejedzenie (3): pełny zespół
    const hard = level === 3;
    if (stop) {
      this.hit('tom', t, .6 + (s - 8) * .06, 1.5 - (s - 8) * .08); if (s % 2) this.hit('snare', t, .6);
      this.note('organ', [69, 73, 76, 79, 81, 85, 88, 91][s - 8], t, len * 1.1, 1.6);
      return;
    }
    if (KICK[level][s]) this.hit('kick', t, s % 4 ? .8 : 1);
    if (s === 4 || s === 12) this.hit('snare', t, 1);
    if (hard && !B && s % 8 === 7) this.hit('snare', t, .3);
    if (end && s >= 10) this.hit(s % 2 ? 'snare' : 'tom', t, .7, 1.4 - (s - 10) * .08);
    if (s % 2 === 0) this.hit('hat', t, s % 4 ? .7 : 1);
    if (hard && s === 0 && bar % 2 === 0 && bar % 8) this.hit('crash', t, .5);

    const r = RIFF[level][s], open = B && !hard;
    if (open) {
      if (s === 0 || s === 10) { this.riff('gtr', ch.r, t, len * (s ? 5.6 : 9.6), .9); this.note('bass', low, t, len * (s ? 5 : 9), 1); }
    } else if (r) {
      if (r === 2) this.riff('gtr', ch.r, t, len * 1.7, 1); else this.riff('chug', ch.r, t, 0, .95);
      this.note('bass', low, t, len * .9, r === 2 ? 1 : .75);
    }
    if (s === 0) {
      for (const n of [ch.r + 12, ...ch.t]) this.note('organ', n, t, len * 15.5, hard ? .8 : .6, .2);
      if (B || hard) for (const n of ch.t) this.note('choir', n, t, len * 15.5, B ? .42 : .6, .25);
    }
    if (!hard) {
      this.note('stac', arp + (s % 4 === 3 ? 12 : 0), t, .2, s % 4 ? .55 : .95);
      this.melody(bar, s, t, len, B ? [['choir', -12, 1], ['strs', 0, 1], ['brass', -12, .7]] : [['brass', -12, 1]]);
    } else {
      // organowa toccata pod gitarą prowadzącą, a w drugiej części motyw śpiewa chór
      if (!B) this.note('organ', ch.t[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 24 : 12), t, len * 1.1, 1.1);
      else this.note('stac', arp + 12, t, .2, s % 4 ? .6 : 1);
      if (!B && bar % 2 && [0, 3, 6].includes(s)) for (const n of ch.t) this.note('ha', n, t, .4, .6);
      this.melody(bar, s, t, len, B ? [['choir', 0, 1.1], ['brass', -12, 1], ['strs', 0, .9]] : [['lead', 0, 1], ['brass', -12, .6]]);
    }
  }

  /** Jedna ósemka walca. quiet = Cięcie Ciszy uciszyło orkiestrę: zostaje tykanie i samotna melodia. */
  waltz(i, t, len, quiet) {
    const s = i % 6, bar = Math.floor(i / 6) % 16, round = Math.floor(i / 96), ch = WALTZ[bar], low = ch.r - (ch.r > 38 ? 24 : 12), full = round % 2 === 1;
    if (s % 2 === 0) this.hit('hat', t, s ? .55 : 1.1, s ? 1.5 : 1.15); // metronom
    for (const [at, n, l] of TUNE[bar]) if (at === s) {
      this.note('strs', n - 12, t, len * l * .95, quiet ? .5 : 1.15, .15); if (quiet) continue;
      this.note(full ? 'brass' : 'organ', n - 12, t, len * l * .9, full ? .9 : 1.5, .12); if (round) this.note('choir', n, t, len * l * .95, .55, .2);
    }
    if (quiet) return;
    if (s === 0) { // RAZ
      this.hit('kick', t, 1); this.hit('tom', t, .75, .8); this.note('bass', low, t, len * 1.7, 1.1); this.note('monks', Math.max(38, ch.r), t, len * 5.4, .65, .2);
      if (bar % 8 === 0) { this.hit('crash', t, .6); this.hit('boom', t, .5); }
    } else if (s === 2 || s === 4) { // dwa, trzy
      for (const n of ch.t) this.note('stac', n, t, .16, .7); this.hit('snare', t, s === 4 ? .4 : .26, 1.2); if (full) this.riff('chug', ch.r, t, 0, .6);
    } else if (full) this.note('stac', ch.t[(i >> 1) % 3] + 12, t, .12, .5);
    if (bar % 8 === 7 && s > 1) this.hit('tom', t, .35 + s * .09, 1.5 - s * .1);
  }

  /** Jedna szesnastka marszu: dwa takty samego werbla, a potem cała armia. */
  march(i, t, len, quiet) {
    if (i < 32) {
      this.hit('snare', t, (.1 + i * .022) * (i % 4 ? .6 : 1)); if (i % 8 === 0) { this.hit('kick', t, .9); this.hit('tom', t, .5 + i * .015, .7); }
      if (i === 0) this.hit('boom', t, 1); if (i === 16) { this.hit('riser', t, .6, 1.2); for (const n of [38, 45, 50]) this.note('monks', n, t, len * 15.5, .9, .1); } if (i > 23) this.hit('tom', t, .3 + (i - 24) * .09, 1.5 - (i - 24) * .07); return;
    }
    i -= 32; const s = i % 16, bar = Math.floor(i / 16) % 16, round = Math.floor(i / 256), ch = MARCH[bar], low = ch.r - (ch.r > 38 ? 24 : 12), B = bar >= 8;
    for (const [at, n, l] of ORDER[bar]) if (at === s) {
      this.note('strs', n - 12, t, len * l * .85, quiet ? .55 : .95, .08); if (quiet) continue;
      this.note('brass', n - 12, t, len * l * .85, 1.2, .08); if (B || round % 2) this.note('choir', n, t, len * l * .95, .7, .12);
    }
    if (quiet) { if (s % 4 === 0) this.hit('hat', t, s ? .6 : 1.1, 1.3); if (ROLL[s]) this.hit('snare', t, ROLL[s] * .25); return; }
    if (ROLL[s]) this.hit('snare', t, ROLL[s] * .62); if (bar % 4 === 3 && s > 7) this.hit('snare', t, .2 + (s - 8) * .05);
    if (s % 8 === 0) { this.hit('kick', t, 1.1); this.hit('tom', t, .8, .75); this.note('bass', s ? low + 7 : low, t, len * 2.6, 1.15); } // lewa, prawa
    if (s % 8 === 4) { for (const n of ch.t) this.note('stac', n, t, .14, .8); this.riff('chug', ch.r, t, 0, .8); }
    if (B && s % 4 !== 1) this.riff('chug', ch.r, t, 0, s % 4 ? .45 : .75); // w drugiej połowie galop
    if (s === 0) { if (bar % 8 === 0) { this.hit('crash', t, .8); this.hit('boom', t, .5); } for (const n of ch.t) this.note('organ', n - 12, t, len * 15, .55, .15); }
    if (bar % 4 === 1 && (s === 8 || s === 12)) for (const n of [50, 57, 62]) this.note('ha', n, t, .3, .75); // okrzyk szeregów
  }

  /** Jedna szesnastka solo. Cztery takty wstępu: orkiestra milknie, zostaje tykanie, a potem skrzypce ruszają pod górę. quiet = fermata: samo tykanie. */
  solo(i, t, len, quiet) {
    if (i < 64) {
      if (i % 4 === 0) this.hit('hat', t, i % 16 ? 1 : 1.5, i % 16 ? 1.5 : 1.15); if (i === 0) this.hit('boom', t, .9);
      const cut = [16, 20, 24].indexOf(i); if (cut >= 0) { this.hit('tom', t, 1, .7 - cut * .06); for (const n of [[62, 65, 69], [58, 62, 67], [50, 55, 61]][cut]) { this.note('ha', n, t, .22, .8); this.note('brass', n - 12, t, .2, .8, .05); } }
      if (i >= 32) { const k = i - 32, scale = [0, 2, 3, 5, 7, 8, 11]; this.note('stac', 50 + 12 * Math.floor(k / 2 / 7 + (k % 2 ? .5 : 0)) + scale[(Math.floor(k / 2) + (k % 2 ? 4 : 0)) % 7], t, .13, .55 + k * .03); if (i === 32) this.hit('riser', t, .8, 1.1); if (k > 15) { this.hit('tom', t, .25 + (k - 16) * .05, .8 + k * .02); if (k % 2) this.hit('snare', t, .15 + (k - 16) * .03); } }
      return;
    }
    i -= 64; const s = i % 16, bar = Math.floor(i / 16) % 16, round = Math.floor(i / 256), ch = CADENZA[bar], low = ch.r - (ch.r > 38 ? 24 : 12), B = bar >= 8;
    if (s % 4 === 0) this.hit('hat', t, s ? .8 : 1.3, s ? 1.5 : 1.15); if (quiet) return; // metronom tyka zawsze
    const k = RUNS[(bar + round) % 4][s], n = ch.t[k % 3] + (k > 2 ? 12 : 0), bend = s % 4 === 1 && bar % 2 ? -1 : 0; // co drugi takt ociera się o półton
    this.note('stac', n + bend, t, .13, s % 4 ? .85 : 1.35); if (round % 2 || bar > 11) this.note('stac', n + 12 + bend, t, .1, s % 4 ? .35 : .6);
    if (s % 4 === 0) { this.hit('kick', t, s % 8 ? .85 : 1.1); this.note('bass', s % 8 ? low + 12 : low, t, len * 2, 1); }
    if (s === 4 || s === 12) this.hit('snare', t, .85, 1.1); if (bar % 4 === 3 && s > 9) this.hit(s % 2 ? 'snare' : 'tom', t, .5 + (s - 10) * .06, 1.5 - (s - 10) * .09);
    if (B || round) { if (RIFF[3][s]) { if (RIFF[3][s] === 2) this.riff('gtr', ch.r, t, len * 1.6, .75); else this.riff('chug', ch.r, t, 0, .7); } } else if (s % 8 === 6) this.riff('chug', ch.r, t, 0, .8);
    if (B) for (const [at, m, l] of CRY[bar - 8]) if (at === s) { this.note('strs', m - 12, t, len * l * .95, 1.5, .1); this.note('lead', m - 12, t, len * l * .95, .8, .1); }
    if (s === 0) { if (bar % 8 === 0) { this.hit('crash', t, 1); this.hit('boom', t, .7); } this.note('organ', ch.r, t, len * 15, .8, .15); if (B) for (const m of ch.t) this.note('organ', m, t, len * 15, .5, .15); }
  }

  // ---------- Siedem Kaźni
  /** Przywołanie: serce bije coraz mocniej, mnisi trzymają zgrzytający półton, gitara wyje na dole. */
  gather(t) {
    this.hit('boom', t, 1); this.hit('riser', t, .5, 1);
    for (const n of [38, 39, 44]) this.note('monks', n, t, 1.5, 1, .15);
    this.note('organ', 38, t, 1.5, 1.1, .15); this.note('bass', 26, t, 1.5, 1, .1);
    for (const [k, v] of [[0, .7], [.14, .5], [.5, .8], [.64, .6], [.95, 1], [1.07, .8], [1.28, 1.1]]) this.hit('kick', t + k, v);
  }
  /** Nowe cięcie: cios całego zespołu. Z każdym jest ciężej i gęściej, a nie wyżej i jaśniej. */
  rise(n, t) {
    const r = ROOTS[Math.min(6, n)];
    this.hit('kick', t, 1.1); this.hit('tom', t, 1, .75); this.hit('boom', t, .35 + n * .07); if (n % 2) this.hit('crash', t, .45 + n * .07, .8);
    for (const m of [r, r + 6]) this.note('brass', m, t, .75, .9 + n * .04, .25); // warknięcie blachy w trytonie
    if (n > 1) for (const m of [50, 51, 56]) this.note('ha', m, t, .45, .5 + n * .07);
    if (n > 2) for (const m of [r + 12, r + 13, r + 18]) this.note('choir', m, t, 2.4, .45 + n * .06, .3);
    this.note('organ', r, t, 2.6, 1, .3);
  }
  climb(n, last, i, t) {
    const s = i % 16, k = Math.min(6, n), root = (s < 8 ? ROOTS : OTHER)[k], len = 60 / ULT_BPM / 4;
    if (last) { // przed ostatnim ciosem riff urywa się: zostaje werbel, serce i chór pełznący w górę
      this.hit('tom', t, Math.min(1, .35 + i * .035), .7 + i * .012); if (i % 2) this.hit('snare', t, Math.min(.8, .12 + i * .035));
      if (s % 4 === 0) { this.hit('kick', t, 1.1); const up = Math.min(8, i / 4); for (const m of [38, 44]) this.note('monks', m + up, t, len * 4, 1, .08); for (const m of [50, 51, 56]) this.note('choir', m + up, t, len * 4, .8, .08); }
      return;
    }
    const r = (n > 2 ? RAGE : DOOM)[s];
    if (r) {
      if (r === 2) this.riff('gtr', root, t, len * (n > 2 ? 1.7 : 2.8), 1.1); else this.riff('chug', root, t, 0, 1.05);
      this.note('bass', root - 12, t, len * 1.5, r === 2 ? 1.1 : .85); this.hit('kick', t, r === 2 ? 1 : .75);
    }
    if (s === 8 || n > 3 && s === 14) this.hit('snare', t, s === 8 ? 1 : .6, .88);
    if ([3, 5, 11, 13, 15].includes(s)) this.hit('tom', t, .4 + n * .07, [1, .85, .7][s % 3]);
    if (s in CHANT) this.note('monks', Math.max(38, ROOTS[k] + CHANT[s]), t, len * 1.8, 1.25, .05);
    if (n > 0) this.note('stac', 50 + [0, 1, 0, 1, 0, 1, 6, 1][s % 8], t, .16, (s % 4 ? .5 : .85) * (.6 + n * .08)); // niskie smyczki piłują półton
  }
  /** Upadek: jedno uderzenie, a bit walki wchodzi od razu z nim. */
  crash(t) {
    this.choke(t, .015);
    this.hit('boom', t, 1.2); this.hit('kick', t, 1.1); this.hit('tom', t, 1, .6); this.hit('crash', t, 1.2, .85);
    this.riff('gtr', 38, t, 1.4, 1.2); this.note('bass', 26, t, 1.4, 1.1);
    for (const n of [38, 44]) this.note('brass', n, t, .9, 1, .3);
    for (const n of [50, 53, 56]) this.note('ha', n, t, .6, 1);
  }
  /** Przykuwanie: bębny gęstnieją, mnisi schodzą w dół. */
  bindings(t) {
    this.choke(t, .05);
    for (let i = 0, at = 0; at < 2.7; i++) { this.hit('tom', t + at, .6 + at * .15, 1 - (i % 4) * .08); if (i % 2 === 0) this.hit('kick', t + at, .9); at += .25 - Math.min(.12, i * .008); }
    for (const [i, n] of [50, 49, 48, 45].entries()) { this.note('monks', n, t + i * .68, .72, 1, .2); this.note('brass', n - 12, t + i * .68, .6, .7, .2); this.note('organ', n - 12, t + i * .68, .7, 1, .2); }
  }
  /** Przemiana: jeden narastający dźwięk, urwany cięciem. */
  wake(t) {
    this.choke(t, .06); this.hit('riser', t, 1, 1.4);
    for (const n of [38, 45, 51]) this.note('monks', n, t, 1.5, 1, .1);
    for (const n of [62, 63, 69]) this.note('strs', n, t, 1.5, .6, .05);
    for (const k of [0, .5, 1]) this.hit('kick', t + k, .8); // bicie serca
  }
  /** Jedna fraza cichej muzyki, np. 'harfa:3'. */
  epilog(part, t) { const [name, i] = part.split(':'); for (const [k, n, at, dur, vol] of EPILOG[name][i][1]) this.note(k, n, t + at, dur, k === 'organ' ? vol * 2.6 : vol, k === 'organ' ? .35 : .8); }
  /** Finał Dyrygenta, część po części. */
  encore(part, t) {
    const all = (names, notes, at, dur, vol, rel = .2) => { for (const k of names) for (const n of notes) this.note(k, n, t + at, dur, vol, rel); };
    if (part === 'niemy') { // sam próbuje melodii walca; nikt nie podejmuje
      this.choke(t, .15); for (const [i, x] of [.1, .6, 1.2, 1.95].entries()) this.hit('hat', t + x, 1.2 - i * .15, 1.4); for (const [x, n, l, v] of [[.45, 74, .42, 1], [.95, 77, .3, .85], [1.3, 81, .28, .7], [1.62, 80, .5, .45]]) this.note('strs', n - 12, t + x, l, v, .25);
    } else if (part === 'budza') { // głosy dołączają jeden po drugim
      this.choke(t, .2); this.note('monks', 38, t + .15, 3.7, 1, .15); this.note('bass', 26, t + .15, 3.7, .8, .15); for (const [i, n] of [50, 57, 62, 65, 69].entries()) { this.note('choir', Math.max(50, n), t + .3 + i * .26, 3.55 - i * .26, .5 + i * .08, .1); this.note('strs', n, t + .3 + i * .26, 3.55 - i * .26, .4 + i * .06, .1); }
      this.hit('riser', t + 2.3, 1, 1.1); for (let i = 0; i < 10; i++) this.hit('tom', t + 2.8 + i * .11, .3 + i * .08, .8 + i * .04); for (const x of [.2, 1, 1.8, 2.5, 3.1]) this.hit('kick', t + x, .9);
    } else if (part === 'graja') { // trzy znaki: smyczki, chór, bębny, a pod nimi cały skład
      this.choke(t, .08); for (const [i, ch] of [Dm, Eb, A].entries()) {
        const at = DOWNBEATS[i], len = i < 2 ? .78 : .62; this.hit('boom', t + at, .75); this.hit('kick', t + at, .8); this.hit('crash', t + at, .45 + i * .15); this.hit('tom', t + at, .7, .65); this.riff('gtr', ch.r, t + at, len, .6); this.note('bass', ch.r - (ch.r > 38 ? 24 : 12), t + at, len, .75);
        all(['strs', 'brass'], ch.t, at, len, .68, .06); all(['choir'], ch.t.map((n) => n + (i > 1 ? 12 : 0)), at, len, .55 + i * .12, .06); this.note('organ', ch.r, t + at, len, .75, .06); if (i) all(['ha'], ch.t, at, .4, .55);
        for (let k = 0; k < 8; k++) this.note('stac', ch.t[k % 3] + (k > 2 ? 12 : 0) + (k > 5 ? 12 : 0), t + at + k * .1, .12, .75 + (k % 4 ? 0 : .3)); for (let k = 4; k < 8; k++) this.hit('snare', t + at + k * .1, .3 + k * .05);
      }
    } else if (part === 'cios') { this.hit('boom', t, 1.2); this.hit('crash', t, 1.1, .8); all(['brass', 'ha'], [50, 56, 62], 0, .35, 1, .3); this.note('bass', 26, t, .7, 1.2, .2); this.note('strs', 86, t + .4, .42, .6, .05);
    } else if (part === 'lina') { // wszystko zjeżdża w dół
      this.choke(t, .05); for (let i = 0; i < 15; i++) { const n = 88 - i * 3; this.note('stac', n, t + i * .07, .12, 1 + i * .04); if (i % 2) this.note('strs', Math.max(50, n - 6), t + i * .07, .12, .6, .03); } this.hit('riser', t, .9, 1.6);
    } else if (part === 'krach') { this.choke(t, .02); this.hit('boom', t, 1.3); this.hit('crash', t, 1.3, .75); this.hit('crash', t + .12, .8, 1.15); this.hit('kick', t, 1.1); this.riff('gtr', 38, t, 1.1, 1); all(['organ', 'brass'], [38, 39, 45], 0, 1, 1, .4); all(['monks'], [38, 44], 0, 1.1, 1, .5);
    } else if (part === 'kurtyna') { // metronom dobija do końca, a nad nim ostatni raz walc
      for (const [i, x] of TICKS.entries()) { this.hit('hat', t + x, 1.5 - i * .12, 1.35); this.note('strs', [74, 77, 81, 80, 81][i] - 12, t + x, (TICKS[i + 1] ?? 3) - x, .75, .2); }
      for (const [i, ch] of [Gm, A, Dm].entries()) { const at = 2.95 + i * .85, len = i === 2 ? 3.6 : .85; all(['choir', 'strs'], ch.t, at, len, .75, .5); this.note('monks', Math.max(38, ch.r), t + at, len, .9, .5); this.note('organ', ch.r, t + at, len, 1, .5); this.hit('tom', t + at, .7, .75); }
      for (const [at, n, l] of [[2.95, 79, .55], [3.5, 82, .3], [3.8, 81, .5], [4.3, 76, .35], [4.65, 74, 3.4]]) this.note('brass', n - 12, t + at, l, .85, .2); this.hit('boom', t + 7.4, .8);
    }
  }
  // ---------- Przejęcie orkiestry (Siedem Kaźni na Dyrygenta)
  /** Wyrwanie batuty: werbel się zagęszcza, a gdy batuta trafia do maga, cała orkiestra bierze oddech. */
  seize(t) {
    for (let i = 0, at = 0; at < .75; i++) { this.hit('snare', t + at, .15 + at * .7); at += .09 - Math.min(.05, i * .006); }
    this.hit('riser', t, .45, 1.3); this.hit('crash', t + .78, .7); this.hit('boom', t + .78, .6); this.hit('kick', t + .78, 1);
    for (const n of [38, 50, 57, 62]) this.note('organ', n, t + .78, .9, .7, .3); for (const n of [62, 65, 69]) this.note('strs', n, t + .78, .9, .5, .3);
  }
  /** Jedno uderzenie pod ręką maga. layers: sekcje, które już weszły; k: które to uderzenie; P: długość uderzenia. */
  pulse(layers, k, ch, t, P) {
    const has = (s) => layers.includes(s), down = k === 0 || k === 3, low = ch.r - (ch.r > 38 ? 24 : 12);
    this.hit('hat', t, down ? 1.3 : .9, down ? 1.15 : 1.5); // tyka teraz jego metronom
    if (!has('beben')) this.hit('kick', t, .55); else { this.hit('kick', t, 1.1); this.hit('tom', t, .8, .8); this.hit('tom', t + P / 2, .45, .95); if (down) this.hit('boom', t, .4); }
    if (has('cello')) { for (const n of ch.t) { this.note('stac', n, t, .15, .8); this.note('stac', n, t + P / 2, .12, .5); } this.note('strs', ch.t[0] - 12, t, P * .95, .9, .15); }
    if (has('organy')) { this.note('organ', ch.r, t, P * 1.02, 1, .1); for (const n of ch.t) this.note('organ', n - 12, t, P * 1.02, .55, .1); this.note('bass', low, t, P * .9, 1); }
    if (has('chor')) { for (const n of ch.t) this.note('choir', n, t, P * 1.05, .7, .2); this.note('monks', Math.max(38, ch.r), t, P * 1.05, .7, .2); }
    if (layers.length > 2) this.note('brass', ch.t[k % 3] - 12, t + P / 2, P * .45, .55, .08); // pełny skład gra już kontrapunkt
  }
  /** Wejście sekcji: to, co zagrała w Dyrygenta. q = 0: fałszywa nuta. */
  section(sec, q, ch, t) {
    if (!q) { for (const n of [ch.r + 13, ch.r + 14, ch.r + 19]) this.note('brass', n, t, .32, .9, .05); this.note('organ', ch.r + 1, t, .4, .8, .1); this.hit('snare', t, .5, .7); return; }
    const v = q === 2 ? 1.15 : .85;
    if (sec === 'cello') { ch.t.forEach((n, i) => this.note('stac', n + 12, t + i * .035, .18, v)); for (const n of ch.t) this.note('strs', n, t, .6, v * .9, .2); this.hit('snare', t, .6 * v, 1.3); }
    if (sec === 'organy') { for (const n of [ch.r, ch.r + 12, ...ch.t]) this.note('organ', n, t, .9, v, .3); this.hit('boom', t, .7 * v); }
    if (sec === 'beben') { this.hit('boom', t, v); this.hit('kick', t, 1.2); this.hit('tom', t, v, .7); this.hit('tom', t + .09, v * .8, .8); this.hit('crash', t, .5 * v); }
    if (sec === 'chor') { for (const n of ch.t) { this.note('ha', n - 12, t, .45, v); this.note('choir', n + 12, t, .9, v * .8, .3); } this.hit('crash', t, .45); }
    if (sec === 'kontra') { this.hit('crash', t, .9 * v); this.hit('kick', t, 1.2); for (const n of [ch.r + 12, ch.t[1]]) this.note('brass', n, t, .3, v, .05); }
  }
  /** Fermata: wszystko staje na dominancie, zostaje pedał organów i serce. */
  fermata(t) {
    this.choke(t, .12); this.note('organ', 33, t, 2.4, .55, .4); this.note('monks', 45, t, 2.4, .45, .4); this.note('strs', 64, t, 2.4, .25, .4);
    for (const k of [.45, .62, 1.15, 1.32]) this.hit('kick', t + k, k % .5 < .2 ? .7 : .5);
  }
  /** Akord całej orkiestry. power = 0: orkiestra się rozjeżdża. */
  tutti(power, t) {
    this.choke(t, .015); if (!power) return this.fail(t);
    const v = power === 2 ? 1.2 : .95;
    this.hit('boom', t, 1.2 * v); this.hit('crash', t, 1.2); this.hit('kick', t, 1.2); this.hit('tom', t, 1, .6); this.note('bass', 26, t, 2.6, 1.1);
    for (const n of [38, 50, 57, 62, 65, 69, 74]) this.note('organ', n, t, 3.2, .8 * v, .8);
    for (const n of [62, 65, 69, 74]) { this.note('choir', n, t, 3, .8 * v, .8); this.note('strs', n, t, 3, .7 * v, .8); }
    for (const n of [50, 57, 62]) this.note('brass', n, t, 2.2, .9 * v, .6); this.note('monks', 38, t, 3, .9, .8);
    if (power === 2) { this.note('bell', 74, t, 2, .8); this.note('bell', 86, t + .02, 2, .5); }
  }

  fail(t) {
    this.choke(t, .02);
    this.hit('boom', t, 1); this.hit('crash', t, .7);
    for (const n of [38, 44, 45, 51]) { this.note('brass', n, t, .9, .9, .3); this.note('monks', n, t, 1, 1, .4); }
  }
}

/**
 * Muzyka wielkiego finału Dyrygenta. Wszystko, co trzeba podmienić na nowy utwór, jest tutaj.
 * at: od którego uderzenia gra część, bpm: tempo, per: ile kroków ma uderzenie, from: od którego kroku partii zaczyna (z pominięciem wstępu).
 * Od uderzenia BAR.at takt powtarza się co BAR.beats, dopóki siódmy cios nie jest odbity: BAR.chord to uderzenie z akordem całej orkiestry, a po nim jest cisza.
 */
const FINAL = [{ at: 0, bpm: WALC, per: 2, from: 0, part: 'waltz' }, { at: 12, bpm: MARSZ, per: 4, from: 32, part: 'march' }, { at: 24, bpm: SOLO, per: 4, from: 64, part: 'solo' }];
const BAR = { at: 40, beats: 8, chord: 6 };
let led = 0, head = 0; // led: uderzenie, na którym jest gra; head: następne uderzenie do zaplanowania
/** Gra mówi, na którym uderzeniu finału jest. */
export function finaleBeat(b) { led = b; }
const partAt = (b) => FINAL.findLast((p) => b >= p.at - 1e-6) ?? FINAL[0];
/** Na którym uderzeniu finału jest teraz dźwięk: cofa się od zaplanowanej nuty, także przez zmianę tempa. */
function finaleNow() { let b = head, r = nextT - ctx.currentTime; while (true) { const p = partAt(b - 1e-4), span = (b - p.at) * 60 / p.bpm; if (r <= span || p === FINAL[0]) return b - r * p.bpm / 60; r -= span; b = p.at; } }
function playFinale(now) {
  if (Math.abs(finaleNow() - led) > 1) { band.choke(now); head = Math.ceil(led * partAt(led).per) / partAt(led).per; nextT = now + .03 + (head - led) * 60 / partAt(led).bpm; } // po dłuższym zacięciu dogania grę
  while (nextT < now + AHEAD) {
    const t = Math.max(nextT, now), p = partAt(head), n = Math.round((head - p.at) * p.per), late = head - BAR.at, u = late < 0 ? -1 : late % BAR.beats;
    if (!n && p !== FINAL[0]) { band.choke(t, .06); band.hit('crash', t, .9); band.hit('boom', t, .6); }
    if (u < BAR.chord) band[p.part](p.from + (u < 0 ? n : Math.round((BAR.at - p.at + u) * p.per)), t, 60 / p.bpm / p.per, false); else if (u === BAR.chord) band.tutti(1, t);
    head += 1 / p.per; nextT += 60 / p.bpm / p.per;
  }
}

// ---------- prowadzenie muzyki w czasie gry
let ctx = null, gainBus, band = null, on = true;
let scene = '', cuts = 0, step = 0, nextT = 0, score = 'fight', thin = false;
/** Która muzyka gra w walce: 'fight' (Malgor) albo 'walc' (Dyrygent); quiet = uciszona orkiestra. */
export function setScore(name, quiet = false) { score = name; thin = quiet; }
/** Na której ćwierćnucie jest teraz muzyka Dyrygenta albo null, gdy nie gra. */
export function beatNow() {
  if (ctx?.state === 'running' && scene === 'final') return finaleNow();
  if (ctx?.state !== 'running' || !scene.startsWith('walc')) return null;
  if (scene === 'walc3') return (step - (nextT - ctx.currentTime) * SOLO / 15) / 4;
  return scene === 'walc2' ? (step - (nextT - ctx.currentTime) * MARSZ / 15) / 4 : (step - (nextT - ctx.currentTime) * WALC / 30) / 2;
}

/** Cios Dyrygenta jest nutą: smyczki grają ją razem z uderzeniem. n = który cios w serii, więc melodia idzie w górę. */
export function stab(n, loud = 1) {
  if (!band || !on || ctx.state !== 'running') return;
  const t = ctx.currentTime + .005, m = [62, 65, 69, 73, 74, 77, 81, 82][n % 8];
  band.note('stac', m, t, .2, 1.7 * loud); band.note('stac', m - 12, t, .22, 1.3 * loud); if (loud > 1) { band.note('brass', m - 12, t, .3, 1); band.hit('tom', t, .9, .8); }
}

/** Chór Dyrygenta: tylu śpiewaków, ile głosów szarżuje. */
export function sing(w, n) {
  if (!band || !on || ctx.state !== 'running') return;
  for (let i = 0; i < n; i++) band.note('choir', [62, 65, 69, 74][i] + [0, 1, 0, -1, 0, 1][w % 6], ctx.currentTime + .01, .7, 1.1, .05);
}

/** Dla strony z odsłuchem: czy instrumenty są gotowe, i pojedyncze nuty bez grającej muzyki. */
export const ready = () => !!band;
export function openBus() { scene = ''; gainBus?.gain.setTargetAtTime(.62, ctx.currentTime, .01); }

export function initMusic(context, out) {
  if (ctx) return;
  ctx = context;
  gainBus = ctx.createGain(); gainBus.gain.value = 0; gainBus.connect(out);
  loadInstruments().then((kit) => { band = new Band(ctx, gainBus, kit); }).catch((e) => console.warn('Muzyka nie wstała', e));
}

const PODIUM = { cut: 'gather', launch: 'seize', combo: 'podium', last: 'fermata', slam: 'tutti', broken: 'broken' };
const BEATS = [Dm, Dm, Dm, Bb, Gm, A, A]; // akord pod każdym uderzeniem figury: takt w d-moll, potem droga do dominanty
let judged = 0, pulsed = 0;
/** Muzyka super ataku z pulpitu: sekcje wchodzą warstwami, w miarę jak mag je trafia. */
function podium(ult, now) {
  const next = PODIUM[ult.mode];
  if (next !== scene) {
    const t = now + .02;
    if (next === 'gather') { band.choke(now); band.gather(t); }
    if (next === 'seize') band.seize(t);
    if (next === 'fermata') band.fermata(now + .01);
    if (next === 'tutti') band.tutti(ult.power, now + .005);
    if (next === 'broken') band.fail(now + .005);
    scene = next; judged = ult.judged || 0; pulsed = 0;
  }
  if (next !== 'podium') return;
  if (ult.judged !== judged) { judged = ult.judged; band.section(ult.lastSec, ult.lastQ, BEATS[Math.min(6, ult.n)], now + .005); }
  if (ult.beats !== pulsed) { pulsed = ult.beats; band.pulse(ult.layers, ult.n, BEATS[ult.n], now + Math.max(0, (.85 - ult.beat) * ult.period), ult.period); } // uderzenie wypada tam, gdzie zamyka się pierścień
}

const ULT_SCENE = { cut: 'gather', launch: 'climb', combo: 'climb', last: 'climb', fall: 'fall', broken: 'broken' };

/** Wołane co klatkę. phase = faza bossa albo 0 (cisza); muffled = przytłumienie podczas ogłuszenia; ult = super atak; hush = czas stoi, muzyka prawie znika. */
export function updateMusic(phase, muffled, ult, ending = '', hush = false) {
  if (!band || ctx.state !== 'running') return;
  const now = ctx.currentTime, want = phase || (ending ? 1 : 0), heard = on && want; // wyłączona muzyka gra dalej po cichu, więc po włączeniu wchodzi w tym samym miejscu i w rytm walki
  gainBus.gain.setTargetAtTime(heard ? hush ? .07 : .62 : 0, now, heard ? hush ? .12 : .04 : .25);
  band.tone.frequency.setTargetAtTime(muffled && !ult.mode ? 750 : 18000, now, .12);
  if (!want) { if (scene) band.choke(now + .6, .2); scene = ''; return; }

  if (ending) {
    if (ending === scene) return;
    const t = now + .01;
    if (ending.includes(':')) { band.epilog(ending, t); scene = ending; return; }
    if (ending === 'blow') { band.choke(now, .03); band.hit('boom', t, 1); band.note('monks', 38, t, 3.5, .8, .5); }
    if (ending === 'bind') band.bindings(t);
    if (ending === 'wake') band.wake(t);
    if (ending === 'still') band.choke(now, .02);
    band.encore(ending, t);
    scene = ending; return;
  }
  if (ult.mode && ult.podium) return podium(ult, now);
  const finale = score === 'final' && !ULT_SCENE[ult.mode], next = finale ? 'final' : ULT_SCENE[ult.mode] || `${score}${phase}`, fight = !ULT_SCENE[ult.mode], waltz = fight && score === 'walc', march = waltz && phase === 2, solo = waltz && phase === 3;
  if (next !== scene) {
    const t = now + .03;
    if (scene === 'fall' && fight) band.crash(now + .005);
    else if (next === 'broken') band.fail(now + .005);
    else if (next === 'gather') { band.choke(now); band.gather(t); }
    else if (next === 'fall') { band.choke(now, .04); [50, 49, 47, 44, 41, 38].forEach((m, i) => { band.note('brass', m, t + i * .085, .1, 1); band.note('monks', m, t + i * .085, .1, 1); band.hit('tom', t + i * .085, 1, 1.2 - i * .1); }); } // spada razem z magiem
    else if (next !== 'climb' && scene !== 'broken' && scene !== 'tutti') band.choke(now); // akord orkiestry wybrzmiewa pod walką
    scene = next; step = 0; nextT = t; cuts = -1; if (finale) { head = Math.ceil(led * partAt(led).per) / partAt(led).per; nextT = t + (head - led) * 60 / partAt(led).bpm; }
  }
  if (finale) return playFinale(now);
  const len = solo ? 15 / SOLO : march ? 15 / MARSZ : waltz ? 30 / WALC : 60 / (fight ? BPM[phase] : ULT_BPM) / 4;
  if (!fight && next !== 'climb') return;
  const n = ult.used ? ult.n + 1 : ult.n;
  if (!fight && n !== cuts) { cuts = n; band.choke(now, .12); band.rise(n, now + .005); step = 0; nextT = now + .005; } // takt rusza od chwili cięcia
  if (nextT < now - .3) nextT = now + .03; // po zacięciu nie nadrabia zaległych nut
  while (nextT < now + AHEAD) {
    const t = Math.max(nextT, now);
    if (solo) band.solo(step, t, len, thin); else if (march) band.march(step, t, len, thin); else if (waltz) band.waltz(step, t, len, thin); else if (fight) band.step(phase, step, t, len); else band.climb(n, ult.mode === 'last', step, t);
    nextT += len; step++;
  }
}

export function toggleMusic(v = !on) { on = v; return on; }
/** Ucina muzykę od razu, razem z tym, co dopiero wybrzmiewa; następna walka zaczyna ją od początku. */
export function stopMusic(fade = .03) { if (!band) return; band.choke(ctx.currentTime, fade); scene = ''; }
