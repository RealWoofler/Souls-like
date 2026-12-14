/**
 * Pomiar muzyki bez słuchania. W konsoli gry:
 *   const m = await import('/testy/muzyka.js');
 *   await m.load();  await m.measure(2, 16)   faza 2, 16 taktów: głośność, szczyty i pasma
 *   await m.layers(3)                         głośność każdego instrumentu osobno
 */
import { Band } from '/src/music.js';
import { loadInstruments } from '/src/instruments.js';

let kit;
export async function load() { const t = performance.now(); kit = await loadInstruments(); return Math.round(performance.now() - t); }
const BPM = [0, 126, 140, 156], db = (x) => Math.round(200 * Math.log10(x || 1e-9)) / 10;

export async function render(level, bars, solo, from = 0) {
  const len = 60 / BPM[level] / 4, c = new OfflineAudioContext(2, Math.ceil((bars * 16 * len + 1) * 44100), 44100), b = new Band(c, c.destination, kit);
  if (solo) for (const k in b.bus) if (!solo.includes(k)) b.bus[k].gain.value = 0;
  for (let i = 0; i < bars * 16; i++) b.step(level, i + from * 16, .02 + i * len, len);
  return c.startRendering();
}
export async function renderUlt() {
  const c = new OfflineAudioContext(2, 12 * 44100, 44100), b = new Band(c, c.destination, kit), len = .1;
  b.gather(.02);
  let i = 0;
  for (let n = 0; n < 7; n++) { const t = 1.2 + n * 1.05; b.rise(n, t); for (let k = 0; k < 10; k++) b.climb(n, n === 6, i++, t + k * len); }
  b.finale(9.2, true);
  return c.startRendering();
}

function rms(d, a = 0, z = d.length) { let s = 0; for (let i = a; i < z; i++) s += d[i] * d[i]; return Math.sqrt(s / (z - a)); }
async function band(buf, lo, hi) {
  const c = new OfflineAudioContext(1, buf.length, 44100), s = c.createBufferSource(), h = c.createBiquadFilter(), l = c.createBiquadFilter();
  h.type = 'highpass'; h.frequency.value = lo; l.type = 'lowpass'; l.frequency.value = hi;
  s.buffer = buf; s.connect(h); h.connect(l); l.connect(c.destination); s.start();
  return rms((await c.startRendering()).getChannelData(0));
}
export async function stats(buf) {
  const d = buf.getChannelData(0);
  let peak = 0, over = 0;
  for (const v of d) { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) > 1) over++; }
  const out = { rms: db(rms(d)), peak: db(peak), over };
  for (const [n, a, z] of [['dół', 30, 120], ['niski środek', 120, 500], ['środek', 500, 2000], ['góra', 2000, 6000], ['blask', 6000, 16000]]) out[n] = db(await band(buf, a, z));
  return out;
}
export const measure = async (level, bars = 16, from = 0) => stats(await render(level, bars, null, from));
export async function layers(level, bars = 16) {
  const out = {};
  for (const k of ['kick', 'snare', 'tom', 'hat', 'crash', 'boom', 'gtrL', 'bass', 'lead', 'choir', 'monks', 'ha', 'organ', 'stac', 'strs', 'brass']) {
    const b = await render(level, bars, [k]), r = Math.max(rms(b.getChannelData(0)), rms(b.getChannelData(1)));
    if (r > 1e-5) out[k] = db(r);
  }
  return out;
}
