import { loadInstruments, hall } from './instruments.js';

// Muzyka komponowana na żywo: wspólny motyw, który w każdej fazie gra mocniejszy skład, i osobna muzyka na Siedem Kaźni.
const BPM = [0, 126, 140, 156], ULT_BPM = 150;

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
};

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
    const e = { g, end: t + (dur ? dur + release : buffer.duration / rate) };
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

  /** Ucisza wszystko, co jeszcze wybrzmiewa. */
  choke(t, fade = .05) {
    for (const { g } of this.ringing) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, fade); }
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
  /** Ciało pęka: cały zespół w jednym ciężkim akordzie. */
  sever(t) {
    this.hit('boom', t, 1.1); this.hit('crash', t, 1);
    this.riff('gtr', 38, t, 1.5, 1.1); this.note('bass', 26, t, 1.5, 1);
    for (const n of [38, 45, 50, 53]) { this.note('brass', n, t, 1.4, 1, .2); this.note('monks', Math.max(38, n), t, 1.5, 1, .2); }
  }
  /** Koniec: motyw w moll, wolno i ciężko. */
  dirge(t) {
    this.choke(t, .03); this.hit('boom', t, 1.2); this.hit('crash', t, 1.3); this.riff('gtr', 38, t, 2.2, 1.1);
    for (const [i, ch] of [Dm, Bb, Gm, A, Dm].entries()) {
      const at = t + i * 1.05, len = i === 4 ? 4 : 1.05;
      for (const n of ch.t) { this.note('choir', n, at, len, .95 - i * .05, .5); this.note('strs', n + 12, at, len, .6, .5); }
      this.note('organ', ch.r, at, len, 1.1, .4); this.note('monks', Math.max(38, ch.r), at, len, .9, .4); this.hit('tom', at, .9, .85); this.hit('boom', at, .4);
    }
    for (const [at, n] of [[0, 74], [.8, 76], [1.05, 77], [2.1, 74], [2.9, 70], [3.15, 73], [4.2, 74]]) this.note('brass', n - 12, t + at, at > 4 ? 3 : .8, .9, .2);
  }
  fail(t) {
    this.choke(t, .02);
    this.hit('boom', t, 1); this.hit('crash', t, .7);
    for (const n of [38, 44, 45, 51]) { this.note('brass', n, t, .9, .9, .3); this.note('monks', n, t, 1, 1, .4); }
  }
}

// ---------- prowadzenie muzyki w czasie gry
let ctx = null, gainBus, band = null, on = true;
let scene = '', cuts = 0, step = 0, nextT = 0;

export function initMusic(context, out) {
  if (ctx) return;
  ctx = context;
  gainBus = ctx.createGain(); gainBus.gain.value = 0; gainBus.connect(out);
  loadInstruments().then((kit) => { band = new Band(ctx, gainBus, kit); }).catch((e) => console.warn('Muzyka nie wstała', e));
}

const ULT_SCENE = { cut: 'gather', launch: 'climb', combo: 'climb', last: 'climb', fall: 'fall', broken: 'broken' };

/** Wołane co klatkę. phase = faza bossa albo 0 (cisza); muffled = przytłumienie podczas ogłuszenia; ult = super atak. */
export function updateMusic(phase, muffled, ult, ending = '') {
  if (!band || ctx.state !== 'running') return;
  const now = ctx.currentTime, want = on ? phase || (ending ? 1 : 0) : 0;
  gainBus.gain.setTargetAtTime(want ? .62 : 0, now, want ? .04 : .25);
  band.tone.frequency.setTargetAtTime(muffled && !ult.mode ? 750 : 18000, now, .12);
  if (!want) { if (scene) band.choke(now + .6, .2); scene = ''; return; }

  if (ending) {
    if (ending === scene) return;
    const t = now + .01;
    if (ending === 'blow') { band.choke(now, .03); band.hit('boom', t, 1); band.note('monks', 38, t, 3.5, .8, .5); }
    if (ending === 'bind') band.bindings(t);
    if (ending === 'wake') band.wake(t);
    if (ending === 'still') band.choke(now, .02);
    if (ending === 'split') band.sever(t);
    if (ending === 'end') band.dirge(t);
    scene = ending; return;
  }
  const next = ULT_SCENE[ult.mode] || `fight${phase}`;
  if (next !== scene) {
    const t = now + .03;
    if (scene === 'fall' && next.startsWith('fight')) band.crash(now + .005);
    else if (next === 'broken') band.fail(now + .005);
    else if (next === 'gather') { band.choke(now); band.gather(t); }
    else if (next === 'fall') { band.choke(now, .04); [50, 49, 47, 44, 41, 38].forEach((m, i) => { band.note('brass', m, t + i * .085, .1, 1); band.note('monks', m, t + i * .085, .1, 1); band.hit('tom', t + i * .085, 1, 1.2 - i * .1); }); } // spada razem z magiem
    else if (next !== 'climb' && scene !== 'broken') band.choke(now);
    scene = next; step = 0; nextT = t; cuts = -1;
  }
  const fight = next.startsWith('fight'), len = 60 / (fight ? BPM[phase] : ULT_BPM) / 4;
  if (!fight && next !== 'climb') return;
  const n = ult.used ? ult.n + 1 : ult.n;
  if (!fight && n !== cuts) { cuts = n; band.choke(now, .12); band.rise(n, now + .005); step = 0; nextT = now + .005; } // takt rusza od chwili cięcia
  if (nextT < now - .3) nextT = now + .03; // po zacięciu nie nadrabia zaległych nut
  while (nextT < now + .16) {
    const t = Math.max(nextT, now);
    if (fight) band.step(phase, step, t, len); else band.climb(n, ult.mode === 'last', step, t);
    nextT += len; step++;
  }
}

export function toggleMusic() { on = !on; return on; }
