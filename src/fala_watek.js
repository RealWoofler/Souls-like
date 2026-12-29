import { przekroj, bryla, FALE_BRYLY } from './fala_bryla.js?v=cb0275b6';

// Adres Three.js przychodzi z gry, bo osobny wątek nie zna mapy importów z index.html.
onmessage = async (e) => {
  try {
    const THREE = await import(e.data), out = {}, oddaj = [];
    for (const k in FALE_BRYLY) { const [P, W, n] = FALE_BRYLY[k], g = bryla(THREE, przekroj(THREE, P), W, n); out[k] = {}; for (const a of ['position', 'normal', 'uv']) { const q = g.attributes[a].array; out[k][a] = q; oddaj.push(q.buffer); } out[k].groups = g.groups; }
    postMessage(out, oddaj);
  } catch { postMessage(null); }
};
