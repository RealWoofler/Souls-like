import { initMusic } from './music.js';

// Wszystkie dzwieki sa syntezowane, bez plikow
let ctx = null, master, out, noiseBuf, cutBuf, ripBuf;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  master = ctx.createDynamicsCompressor();
  const vol = out = ctx.createGain(); vol.gain.value = .45;
  master.connect(vol); vol.connect(ctx.destination);
  initMusic(ctx, vol);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  cutBuf = flesh(.6, 1); ripBuf = flesh(1.1, 0);
}

function env(dur, vol, attack = .005, wait = 0) {
  const g = ctx.createGain(), t = ctx.currentTime + wait;
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  g.connect(master);
  return g;
}
function tone(type, f0, f1, dur, vol, attack, wait = 0) {
  const o = ctx.createOscillator(), t = ctx.currentTime + wait;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(dur, vol, attack, wait)); o.start(t); o.stop(t + dur);
}
function noise(type, f0, f1, dur, vol, attack, wait = 0) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + wait;
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.Q.value = 1;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  s.connect(f); f.connect(env(dur, vol, attack, wait)); s.start(t, Math.random()); s.stop(t + dur);
}

/**
 * Rozcinane ciało, liczone próbka po próbce. Szum z płynną głośnością zawsze brzmi jak świst, dlatego tu wszystko jest poszarpane:
 * nagły początek, zgrzyt ostrza, trzask kości i mokre rozrywanie z osobnych ziaren. blade = 1 to cios, 0 to samo rozrywanie.
 */
function flesh(dur, blade) {
  const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.floor(sr * dur), sr), d = buf.getChannelData(0), rnd = () => Math.random() * 2 - 1;
  // filtr rezonansowy: zwraca pasmo wokół f
  const band = () => { let lo = 0, bp = 0; return (v, f, q) => { const k = 2 * Math.sin(Math.PI * Math.min(f, sr / 6.5) / sr); lo += k * bp; bp += k * (v - lo - q * bp); return bp; }; };
  const b1 = band(), b2 = band(), b3 = band(), wet = band(), wet2 = band(), bones = blade ? [.016, .034, .058, .093] : [.05, .19, .31, .52, .7], cracks = bones.map((t) => ({ t, f: 700 + Math.random() * 1300 }));
  let grain = 0, left = 0, size = 0, cut = 900, phase = 0, prev = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, n = rnd();
    if (--left <= 0) { left = size = sr * (.003 + Math.random() * (blade ? .007 : .016)); grain = Math.random() < .3 ? .08 : .35 + Math.random() * .65; cut = 350 + Math.random() ** 2 * 2300; } // każde ziarno to jedno puszczające włókno
    const g = grain * Math.exp(-3.5 * (1 - left / size)), hiss = n - prev; prev = n;
    let v = 0;
    if (blade) {
      v += hiss * 1.5 * Math.exp(-t / .0035);                                                                  // ostrze dotyka
      const edge = Math.exp(-t / .030) * (.35 + g); v += (b1(n, 3150, .16) + b2(n, 4720, .14) + b3(n, 6900, .14)) * .85 * edge; // krótki zgrzyt stali, bez dzwonienia
      v += hiss * .55 * g * Math.exp(-t / .055);
      phase += (48 + 190 * Math.exp(-t / .022)) / sr * 6.283; v += Math.sin(phase) * 1.25 * Math.exp(-t / .085); // ciężar uderzenia
    }
    const body = blade ? Math.min(1, t / .006) * Math.exp(-t / .13) : Math.min(1, t / .02) * Math.exp(-t / .34);
    v += (wet(n, cut, .22) * 1.5 + wet2(n, cut * .45, .3) * 1.3 + hiss * .12) * g * body * 1.5;                  // mokre rozrywanie
    for (const c of cracks) if (t > c.t) { const q = t - c.t; if (q < .03) v += (Math.sin(q * c.f * 6.283) + n * .8) * .95 * Math.exp(-q / .0045); }
    d[i] = Math.tanh(v * .8);
  }
  const fade = Math.floor(sr * .03); for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  return buf;
}
/** Gra gotową próbkę z pominięciem kompresora, który spłaszczyłby sam początek ciosu. */
function sample(buf, vol, rate = 1) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(out); s.start(); }

const sounds = {
  bolt: () => tone('triangle', 900 + Math.random() * 120, 260, .13, .13),
  hit: () => noise('bandpass', 1500, 500, .08, .16),
  jump: () => tone('sine', 220, 420, .15, .12),
  dash: () => { noise('bandpass', 3200, 180, .17, .5, .02); tone('sine', 420, 45, .18, .4); setTimeout(() => { tone('sine', 70, 520, .12, .35); noise('highpass', 1800, 5200, .14, .28); }, 150); }, // zassanie, a potem wyjście z drugiej strony
  lightning: () => { noise('highpass', 5000, 900, .4, .6); tone('sawtooth', 1300, 60, .3, .3); },
  hole: () => { tone('sine', 190, 28, 3.4, .55, .3); tone('sawtooth', 70, 36, 3.2, .1, .5); },
  fall: () => tone('sine', 1100, 130, 1.2, .18, .2),
  boom: () => { noise('lowpass', 1600, 60, 1.1, 1); tone('sine', 120, 26, .9, .9); },
  thud: () => { noise('lowpass', 700, 70, .4, .5); tone('sine', 100, 35, .35, .5); },
  charge: () => tone('sawtooth', 60, 260, .9, .16, .5),
  laser: () => { tone('sawtooth', 150, 120, 2.9, .2, .05); noise('bandpass', 900, 700, 2.9, .2, .05); },
  orb: () => tone('square', 380, 210, .09, .035),
  hurt: () => { tone('sawtooth', 240, 70, .28, .4); noise('lowpass', 1400, 200, .2, .4); },
  roar: () => { tone('sawtooth', 95, 38, 1.4, .5, .12); noise('bandpass', 420, 130, 1.4, .7, .12); },
  ready: () => tone("sine", 1250, 1300, .09, .16),
  perfect: () => { tone("triangle", 1500, 500, .22, .3); tone("sine", 2100, 2100, .25, .12); noise("highpass", 4000, 1500, .12, .2); },
  shield: () => tone("sine", 500, 900, .12, .12),
  parry: () => { tone("triangle", 1900, 1750, .5, .4); tone("sine", 2850, 2800, .4, .2); noise("highpass", 6000, 2500, .15, .4); },
  stagger: () => { tone("sawtooth", 400, 45, .8, .4); noise("lowpass", 2500, 80, .9, .8); [660, 880, 1320].forEach((f) => tone("triangle", f, f, .7, .12)); },
  steal: () => { tone("sawtooth", 900, 120, .6, .25); tone("sine", 300, 1400, .5, .2); },
  deny: () => tone("square", 140, 110, .15, .1),
  shard: (i) => { const f = 660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, i - 1)] / 12); tone('triangle', f, f, .35, .16); tone('sine', f * 2, f * 2, .5, .08); }, // seria wspina się po gamie
  cue: () => [1320, 1980].forEach((f) => tone('triangle', f, f, .35, .16)), // sygnał zmiany w trakcie ataku
  crack: () => { noise('highpass', 3500, 1800, .09, .45); tone('square', 900, 180, .06, .12); },
  zap: () => noise('highpass', 6000, 2000, .12, .22),
  combine: () => { tone('sawtooth', 110, 880, .4, .25, .05); [440, 660, 990].forEach((f) => tone('triangle', f, f * 1.5, .6, .16, .03)); noise('lowpass', 3000, 120, .7, .6); },
  ignite: () => noise('bandpass', 300, 1800, .6, .35, .08),
  ultready: () => { for (const f of [55, 58.3, 82.4]) tone('sawtooth', f, f * .99, 1.3, .22, .05); tone('sine', 41, 36, 1.2, .5, .02); noise('lowpass', 500, 90, .9, .4, .03); }, // pomruk z głębi
  ultcharge: () => { tone('sawtooth', 36, 98, 1.4, .34, .7); tone('sawtooth', 38, 104, 1.4, .3, .7); tone('sine', 44, 60, 1.4, .5, .4); noise('lowpass', 160, 1500, 1.35, .7, 1.1); },
  beam: () => { noise('lowpass', 4000, 300, 1.8, .7); tone('sawtooth', 190, 85, 1.8, .4); tone('square', 95, 60, 1.8, .2); },
  impact: () => { noise('lowpass', 6000, 50, 1.9, 1); tone('sine', 160, 22, 1.5, 1); tone('sawtooth', 600, 40, .5, .35); },
  slash: () => { noise('bandpass', 5000, 700, .35, .7); tone('sawtooth', 420, 60, .3, .25); },
  // --- ostatnie cięcie: odciągnięcie kosy, wybicie, świst, cios, hamowanie
  draw: () => { noise('bandpass', 1800, 7500, .6, .5, .45); tone('sine', 48, 70, .7, .5, .5); },
  lunge: () => { noise('lowpass', 2600, 90, .5, 1); tone('sine', 130, 34, .4, .8); noise('bandpass', 500, 3800, .22, .9, .1); },
  whoosh: () => noise('bandpass', 400, 3400, .15, .8, .10), // milknie tuż przed trafieniem, żeby było słychać cios
  sever: () => sample(cutBuf, 1.2),
  rip: () => sample(ripBuf, 1.4, .9), // połowy odrywają się od siebie
  skid: () => { noise('bandpass', 2600, 420, .75, .8, .03); noise('highpass', 5200, 2600, .5, .22, .03); tone('sawtooth', 130, 48, .6, .12, .04); },
  star: (i) => { const f = [55, 58.3, 55, 77.8, 65.4, 77.8][i]; tone('sawtooth', f * 1.5, f, .5, .26, .003); tone('square', f, f * .97, .4, .10, .003); tone('sine', 110, 34, .35, .6, .003); }, // każde cięcie to niski cios, coraz bliżej trytonu
  carve: () => sample(cutBuf, .6, .95 + Math.random() * .15),
  plunge: () => { tone('sawtooth', 190, 32, .6, .3, .02); noise('bandpass', 1600, 160, .6, .9, .2); },
  chain: () => { for (let i = 0; i < 7; i++) setTimeout(() => { tone('square', 1700 + Math.random() * 1500, 800, .04, .05); noise('bandpass', 4600, 2600, .05, .22); }, i * 30 + Math.random() * 12); },
  bind: () => { tone('square', 190, 84, .28, .13); tone('triangle', 1240, 1180, .35, .08); noise('bandpass', 2600, 900, .12, .4); },
  snap: () => { noise('highpass', 2400, 5200, .16, .4); tone('square', 1500, 240, .12, .1); },
  crumble: () => { noise("lowpass", 900, 90, .9, .6); tone("sine", 75, 30, .7, .4); },
  win: () => [73, 110, 147].forEach((f) => tone('triangle', f, f, 2.2, .3, .05)),
  lose: () => [220, 185, 147].forEach((f, i) => setTimeout(() => tone('triangle', f, f * .97, 1.2, .3), i * 260)),
};

let muted = false;
/** Wycisza nowe dźwięki, np. przy przewijaniu sceny w treningu. */
export function mute(on) { muted = on; }

export function play(name, arg) {
  if (!muted && ctx && ctx.state === 'running') sounds[name](arg);
}
