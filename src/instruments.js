// Instrumenty liczone raz, przy starcie gry. Każdy dźwięk to gotowe nagranie, więc podczas walki procesor tylko je odtwarza.
const SR = 44100;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

async function bake(dur, build) {
  const c = new OfflineAudioContext(1, Math.ceil(dur * SR), SR);
  build(c, c.destination);
  const b = await c.startRendering(), d = b.getChannelData(0);
  let peak = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  const k = .9 / (peak || 1), tail = Math.min(d.length, SR * .02); // wyrównanie głośności i koniec bez trzasku
  for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, (d.length - i) / tail);
  return b;
}

// ---------- klocki
/** points: [czas, wartość, ...]; pierwszy punkt ustawia początek. */
function shape(param, points) {
  param.setValueAtTime(points[0][1], points[0][0]);
  for (const [t, v] of points.slice(1)) param.linearRampToValueAtTime(v, t);
}
function gain(c, to, points) {
  const g = c.createGain();
  if (typeof points === 'number') g.gain.value = points; else shape(g.gain, points);
  g.connect(to);
  return g;
}
function filter(c, to, type, f, q = .7, db = 0) {
  const b = c.createBiquadFilter();
  b.type = type; b.Q.value = q; b.gain.value = db;
  if (typeof f === 'number') b.frequency.value = f; else shape(b.frequency, f);
  b.connect(to);
  return b;
}
function osc(c, to, type, f, detune = 0, vibrato = 0, rate = 5.4, delay = 0) {
  const o = c.createOscillator();
  o.type = type; o.detune.value = detune;
  if (typeof f === 'number') o.frequency.value = f; else { o.frequency.setValueAtTime(f[0][1], 0); for (const [t, v] of f.slice(1)) o.frequency.exponentialRampToValueAtTime(v, t); }
  if (vibrato) {
    const l = c.createOscillator(); l.frequency.value = rate;
    l.connect(gain(c, o.detune, [[0, 0], [delay + .01, 0], [delay + .35, vibrato]])); l.start(Math.random() * .05);
  }
  o.connect(to); o.start();
  return o;
}
function noise(c, to) {
  const b = c.createBuffer(1, c.length, SR), d = b.getChannelData(0), s = c.createBufferSource();
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  s.buffer = b; s.connect(to); s.start();
}
function drive(c, to, k) {
  const w = c.createWaveShaper(), a = new Float32Array(2049);
  for (let i = 0; i < a.length; i++) { const x = i / 1024 - 1; a[i] = Math.tanh(x * k + .12) - Math.tanh(.12); }
  w.curve = a; w.oversample = '4x'; w.connect(to);
  return w;
}
/** Kolumna gitarowa: ucina dół i ostry syk przesteru. */
const cabinet = (c, to, top = 4300) => filter(c, filter(c, filter(c, filter(c, filter(c, to, 'lowpass', top, .8), 'lowpass', top * 1.15, .6), 'peaking', 2300, 1, 5), 'peaking', 480, 1, -4), 'highpass', 85);

// ---------- dźwięki
const guitar = (m, dur, mute) => bake(dur, (c, out) => {
  const end = mute ? [[0, 0], [.003, 1], [.05, .55], [dur, 0]] : [[0, 0], [.004, 1], [dur * .5, .8], [dur, 0]];
  const amp = drive(c, gain(c, mute ? cabinet(c, out, 3000) : cabinet(c, out), end), mute ? 12 : 16);
  const pre = filter(c, amp, 'highpass', 130), pick = mute ? filter(c, pre, 'lowpass', [[0, 3200], [.06, 700], [dur, 400]]) : pre;
  for (const [n, v] of [[0, 1], [7, .8], [12, .55]]) for (const d of [-5, 6]) osc(c, gain(c, pick, v * .16), 'sawtooth', hz(m + n), d + Math.random() * 3);
});
const lead = (m) => bake(2.6, (c, out) => {
  const amp = drive(c, gain(c, cabinet(c, out, 5200), [[0, 0], [.012, 1], [1.9, .75], [2.6, 0]]), 9);
  osc(c, gain(c, filter(c, amp, 'bandpass', 1300, .5), .55), 'sawtooth', hz(m), 0, 22, 5.8, .22);
  osc(c, gain(c, amp, .12), 'square', hz(m), 7, 22, 5.8, .22);
});
const choir = (m, dur, attack, vowel) => bake(dur, (c, out) => {
  const env = gain(c, out, [[0, 0], [attack, 1], [dur * .7, .85], [dur, 0]]);
  const mouth = gain(c, env, 1), body = gain(c, filter(c, env, 'lowpass', 900), .10);
  const throat = c.createGain(); throat.connect(body);
  for (const [f, q, v] of vowel) throat.connect(filter(c, gain(c, mouth, v), 'bandpass', f, q));
  for (let i = 0; i < 7; i++) osc(c, gain(c, throat, .16), 'sawtooth', hz(m), (i - 3) * 6 + Math.random() * 5, 13 + Math.random() * 10, 4.7 + Math.random() * 1.3, .1);
  noise(c, gain(c, filter(c, env, 'bandpass', 2600, 1.2), .012));
});
const AH = [[760, 7, 1], [1180, 9, .6], [2750, 11, .28], [3600, 12, .16]], OH = [[480, 7, 1], [820, 9, .5], [2500, 11, .12]];
const organ = (m) => bake(4.2, (c, out) => {
  const env = gain(c, out, [[0, 0], [.03, 1], [3.6, 1], [4.2, 0]]);
  [[.5, .55], [1, .9], [2, .75], [3, .45], [4, .5], [6, .22], [8, .26], [12, .08]].forEach(([h, v]) => {
    if (hz(m) * h > 9000) return;
    osc(c, gain(c, env, v * .2), 'sine', hz(m) * h, -3); osc(c, gain(c, env, v * .16), 'sine', hz(m) * h, 5);
  });
  noise(c, gain(c, filter(c, out, 'bandpass', hz(m) * 4, 3), [[0, .12], [.07, 0]])); // dmuchnięcie w piszczałkę
});
const strings = (m, dur) => bake(dur, (c, out) => {
  const short = dur < 1, env = gain(c, out, short ? [[0, 0], [.012, 1], [.09, .55], [dur, 0]] : [[0, 0], [.16, 1], [dur * .75, .9], [dur, 0]]);
  const box = filter(c, filter(c, env, 'peaking', 1400, 1, 4), 'lowpass', short ? [[0, 5200], [dur, 1500]] : 3600);
  for (const d of [-11, -4, 5, 12]) osc(c, gain(c, box, .2), 'sawtooth', hz(m), d, short ? 0 : 12, 5.5, .2);
  noise(c, gain(c, filter(c, env, 'bandpass', 3800, 1), short ? [[0, .09], [.05, .01]] : .008));
});
const brass = (m) => bake(2.4, (c, out) => {
  const env = gain(c, out, [[0, 0], [.055, 1], [.25, .8], [1.8, .8], [2.4, 0]]);
  const bell = filter(c, env, 'lowpass', [[0, 350], [.09, 3000], [.4, 1900], [2.4, 900]], 1.1);
  for (const d of [-7, 1, 8]) osc(c, gain(c, bell, .3), 'sawtooth', hz(m), d, 8, 5, .4);
});
const bass = (m) => bake(1.6, (c, out) => {
  const env = gain(c, filter(c, out, 'lowpass', 1500), [[0, 0], [.005, 1], [.25, .7], [1.6, 0]]);
  osc(c, gain(c, drive(c, gain(c, env, .5), 4), .5), 'sawtooth', hz(m)); osc(c, gain(c, env, .7), 'sine', hz(m));
});
const bell = (m) => bake(2.6, (c, out) => {
  for (const [h, v, d] of [[1, 1, 2.6], [2.76, .5, 1.5], [5.4, .3, .8], [8.9, .15, .4]]) osc(c, gain(c, out, [[0, 0], [.003, v], [d * .3, v * .3], [d, 0]]), 'sine', hz(m) * h);
});

// ---------- cicha muzyka zakończenia Króla: same czyste sinusy, bez przesteru i szumu
/** Harfa: szarpnięta struna, wyższe składowe gasną szybciej. */
const harp = (m) => bake(4.5, (c, out) => {
  for (let h = 1; h <= 7 && hz(m) * h < 9000; h++) { const d = 4.4 / h ** .7 * Math.min(1, 1.25 - (m - 38) / 130), v = 1 / h ** 1.5; osc(c, gain(c, out, [[0, 0], [.005, v], [d * .15, v * .5], [d * .45, v * .15], [d, 0]]), 'sine', hz(m) * h * (1 + .0003 * h * h)); }
});
/** Mgła: miękki akord w tle, narasta i gaśnie. */
const mist = (m) => bake(7, (c, out) => {
  const env = gain(c, out, [[0, 0], [1.6, 1], [4, .8], [7, 0]]);
  for (const [h, v] of [[1, 1], [2, .32], [3, .1]]) for (const d of [-4, 3]) osc(c, gain(c, env, v * .3), 'sine', hz(m) * h, d);
});
/** Szkło: palec na brzegu kieliszka. */
const glass = (m) => bake(4.5, (c, out) => {
  const env = gain(c, out, [[0, 0], [.09, 1], [1, .6], [2.4, .2], [4.5, 0]]);
  osc(c, gain(c, env, 1), 'sine', hz(m), 0, 5, 4.2, .4); osc(c, gain(c, env, .14), 'sine', hz(m) * 2, 3); osc(c, gain(c, env, .05), 'sine', hz(m) * 3);
});

const DRUMS = {
  kick: () => bake(.42, (c, out) => {
    osc(c, gain(c, drive(c, out, 2), [[0, 0], [.002, 1], [.12, .6], [.4, 0]]), 'sine', [[0, 190], [.045, 72], [.2, 44]]);
    noise(c, gain(c, filter(c, out, 'bandpass', 3400, .8), [[0, .5], [.012, 0]]));
  }),
  snare: () => bake(.38, (c, out) => {
    osc(c, gain(c, out, [[0, .8], [.11, 0]]), 'triangle', [[0, 260], [.06, 175]]);
    noise(c, gain(c, filter(c, filter(c, out, 'peaking', 2100, .8, 6), 'highpass', 700), [[0, .75], [.05, .4], [.36, 0]]));
  }),
  tom: () => bake(.85, (c, out) => {
    osc(c, gain(c, drive(c, out, 1.6), [[0, 0], [.003, 1], [.2, .5], [.85, 0]]), 'sine', [[0, 135], [.09, 78], [.6, 62]]);
    noise(c, gain(c, filter(c, out, 'lowpass', 900), [[0, .6], [.05, 0]]));
  }),
  hat: () => bake(.09, (c, out) => noise(c, gain(c, filter(c, out, 'highpass', 8200), [[0, 1], [.02, .3], [.09, 0]]))),
  crash: () => bake(2.4, (c, out) => {
    const env = gain(c, out, [[0, 1], [.15, .5], [.9, .16], [2.4, 0]]);
    noise(c, filter(c, env, 'highpass', 4200));
    for (const f of [412, 587, 743, 891, 1130]) osc(c, gain(c, filter(c, env, 'highpass', 5000), .25), 'square', f * 3.1);
  }),
  riser: () => bake(2.2, (c, out) => noise(c, gain(c, filter(c, out, 'bandpass', [[0, 250], [2.2, 7000]], 1.4), [[0, 0], [1.9, 1], [2.2, .8]]))),
  boom: () => bake(2.6, (c, out) => {
    osc(c, gain(c, drive(c, out, 2.5), [[0, 0], [.004, 1], [.5, .6], [2.6, 0]]), 'sine', [[0, 120], [.25, 46], [2.4, 27]]);
    noise(c, gain(c, filter(c, out, 'lowpass', [[0, 5000], [.5, 400]]), [[0, .8], [.6, .12], [1.8, 0]]));
  }),
};

/** Zestaw nut co kilka półtonów; brakujące wysokości uzyskuje się lekkim przyspieszeniem nagrania. */
const PITCHED = {
  gtr: [[33, 36, 39, 43], (m) => guitar(m, 2.4, false)], chug: [[33, 36, 39, 43], (m) => guitar(m, .22, true)], lead: [[69, 74, 79, 84], lead],
  choir: [[50, 55, 60, 65, 70, 75, 80, 85], (m) => choir(m, 4.2, .16, AH)], monks: [[38, 43, 48, 53, 58], (m) => choir(m, 4.2, .22, OH)], ha: [[57, 62, 67, 72], (m) => choir(m, .5, .02, AH)],
  organ: [[38, 45, 52, 59, 66, 73, 80], organ], stac: [[50, 56, 62, 68, 74, 80, 86], (m) => strings(m, .3)], strs: [[62, 68, 74, 80, 86], (m) => strings(m, 3)],
  brass: [[38, 45, 52, 58, 64, 70, 76], brass], bass: [[21, 26, 31], bass], bell: [[74, 86], bell],
  harp: [[38, 44, 50, 56, 62, 68, 74, 80, 86], harp], mist: [[38, 45, 52, 59, 66], mist], glass: [[62, 69, 76, 83], glass],
};

export async function loadInstruments() {
  const kit = {};
  for (const [k, f] of Object.entries(DRUMS)) kit[k] = await f();
  for (const [k, [notes, f]] of Object.entries(PITCHED)) kit[k] = await Promise.all(notes.map(async (m) => ({ m, b: await f(m) })));
  return kit;
}

/** Pogłos katedry. */
export function hall(ctx) {
  const n = Math.floor(ctx.sampleRate * 2.4), b = ctx.createBuffer(2, n, ctx.sampleRate), c = ctx.createConvolver();
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) { const t = i / n, a = .75 - .6 * t; low += ((Math.random() * 2 - 1) - low) * a; d[i] = low * (1 - t) ** 3.2 * Math.min(1, i / 500); }
  }
  c.buffer = b;
  return c;
}
