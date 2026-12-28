/**
 * Ruch ciała Dyrygenta: ciężar, zamach, sus, ukłon, ogłuszenie, lot, piruet i jazda na wahadle.
 * Zmienia wyłącznie to, jak wygląda ciało. Tor, rytm i trafienia liczą ataki w dyrygent.js.
 * `o` to Dyrygent albo cień (cien.js): obaj mają własny komplet pól z fresh().
 */
import * as THREE from 'three';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const KEYS = ['p', 'r', 'hr', 'hl', 'b', 'fr', 'fl', 'h'], S = .42;
/** Kolejność części ciała w dłuższym ruchu: najpierw ciężar (miednica), potem tułów, głowa, ręce, a na końcu batuta. */
const LATE = { p: 0, fr: 0, fl: 0, r: .1, h: .16, hl: .24, hr: .3, b: .36 };

const mix = (a, b, k) => { const o = {}; for (const q of KEYS) o[q] = a[q].map((v, i) => lerp(v, (b[q] ?? a[q])[i], k)); return o; };
const over = (a, b) => { const o = {}; for (const q of KEYS) o[q] = [...(b[q] ?? a[q])]; return o; };
/** Ruch z kluczowych póz [[chwila 0..1, poza], ...]; każda część ciała spóźnia się o swoją część `late`. */
const film = (keys, u, late = 0) => {
  const o = {}; for (const q of KEYS) { const t = u - LATE[q] * late; let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++; const [a, A] = keys[i - 1], [b, B] = keys[i], k = smooth((t - a) / (b - a)); o[q] = A[q].map((v, j) => lerp(v, B[q][j], k)); } return o;
};

/** Doskok: ugięcie i wymach rąk w tył, wyciągnięty sus, lądowanie z rękami do przodu. */
const ODBICIE = { p: [0, 5.3, -.3], r: [.4, .42, 0], hr: [-3.8, 8.2, -3.2], hl: [3.6, 8.4, -2.8], b: [-.45, .1, -.9], h: [-.35, -.4, 0] };
const SUS = { p: [0, 7.5, .5], r: [.35, .14, 0], hr: [-5.8, 11.6, -1.4], hl: [5.0, 12.4, 3.0], b: [-.8, .12, -.55], h: [-.1, -.35, 0] };
const LAD = { p: [0, 5.5, .2], r: [.6, .32, 0], hr: [-2.8, 9.6, 4.0], hl: [4.2, 10.6, -1.2], b: [-.3, .2, 1], h: [-.28, -.5, 0] };
/** Lot: w górę wyciągnięty jak struna, na szczycie podkurczony, w dół nogi szukają ziemi. */
const W_GORE = { p: [0, 8.3, 0], r: [.25, -.22, 0], hr: [-1.6, 17.6, .6], hl: [3.6, 9.4, -2.4], b: [0, 1, .1], fr: [-.6, 1.3, -1.6, 0, 1.2], fl: [.7, .1, -2.9, 0, 1.3], h: [-.3, 0, 0] };
const SZCZYT = { p: [0, 7.7, 0], r: [.05, .22, 0], hr: [-2.6, 16.2, -1.6], hl: [6.4, 11.8, .8], b: [-.1, .75, -.65], fr: [-.8, 5.0, 2.4, 0, .5], fl: [.9, 3.6, -1.4, 0, 1.1], h: [.1, 0, 0] };
const W_DOL = { p: [0, 7.9, -.3], r: [.15, .1, 0], hr: [-1.0, 17.0, .6], hl: [6.6, 11.0, -.6], b: [0, .95, -.3], fr: [-1.0, .7, 1.9, 0, -.1], fl: [1.1, 1.5, -1.0, 0, .5], h: [.3, 0, 0] };
/** Bieg przez arenę: batuta cały czas celuje do przodu, pracują nogi i wolna ręka. */
const BIEG = { p: [0, 6.7, 1.0], r: [.75, .46, 0], hr: [-1.5, 10.3, 5.4], hl: [3.6, 10.4, -2.2], b: [-.03, 0, 1], h: [-.42, -.7, 0] };
/** Na wahadle: lewa ręka trzyma pręt, prawa z batutą zostaje z tyłu. */
const JAZDA = { p: [0, 7.3, 0], r: [.1, .1, 0], hr: [-6.0, 11.4, -.8], hl: [2.4, 12.4, .2], b: [-.85, .1, -.35], fr: [-1.1, .3, 1.2, -.3, 0], fl: [.6, .3, -1.3, .4, .2], h: [-.12, 0, 0] };
const PIRUET_W = { p: [0, 7.4, 0], r: [0, .14, 0], hr: [-4.8, 10.8, 2.8], hl: [3.4, 12.4, 2.8], b: [-.95, -.2, .3], fr: [-.2, .7, .2, 0, .7], fl: [.9, 3.6, .8, .2, .7], h: [-.05, 0, .06] };

/** Co ciało robi jeszcze w długim zamachu, ponad pozę z tabeli: ciężar na tylną nogę, skręt, a ręka z batutą coraz dalej. */
const NAPIECIE = {
  zamach: { p: [0, -1.1, -1.0], r: [.42, -.12, .08], hr: [-.9, 1.4, -1.5], hl: [-.7, .9, 1.2], b: [-.1, .2, -.3], fr: [0, 0, -.8, 0, -.15], h: [0, -.35, .05] },
  ciecieA: { p: [-.2, -.9, -.7], r: [-.45, -.1, -.1], hr: [-.6, .9, -1.5], hl: [-.4, .6, .9], b: [.05, .1, -.3], fl: [0, 0, -.5, 0, -.1], h: [0, .4, 0] },
  bekhendA: { p: [.2, -.9, -.6], r: [.4, -.05, .1], hr: [.9, .6, -1.5], hl: [.3, -.6, -.8], b: [.1, .1, -.25], fr: [0, 0, -.6, 0, -.1], h: [0, -.35, 0] },
  goraA: { p: [0, -.7, -1.2], r: [.12, -.2, 0], hr: [.1, .5, -1.9], hl: [.4, .5, 1.8], b: [0, -.5, -.1], fr: [0, .5, .5, 0, -.1], h: [-.1, 0, 0] },
  wybicie: { p: [0, -1.4, -.4], r: [0, .2, 0], hr: [-.6, .3, -1.6], hl: [.6, .3, -1.6], b: [-.1, -.1, 0], h: [-.35, 0, 0] },
};

/** Własne pola ruchu; cień dostaje osobny komplet, bo inaczej czytałby je od Dyrygenta. */
export const fresh = () => ({ sus: null, susFrom: null, susDown: false, run: null, ride: null, rideA: 0, rideD: V(0, 1, 0), rideP: V(), gripL: null, bank: V(), moveWas: V(), windL: null, windT: 0, dyg: null, daze: null, dazeFor: 3.6, slump: 0, airWas: 0, climb: 0, climbTop: 1, lotLead: false, twirl: 1, hopY: 0, twist: 0, stoop: 0 });

/** Pozy ukłonu, od gardy do gardy. */
const uklony = (P) => {
  const g = P.garda, u = P.uklon, w = over(u, { p: [0, 8.1, -.3], r: [-.25, -.16, 0], hr: [-7.0, 14.4, .6], hl: [6.6, 12.6, .8], b: [-.7, .7, .1], h: [-.16, .2, 0] }), pol = over(u, { p: [0, 7.7, -.9], r: [-.1, .7, 0], hr: [-6.0, 11.0, .8], hl: [2.4, 9.4, 3.6], b: [-.85, .2, .1], h: [-.35, .1, 0] }), nisko = over(u, { h: [.1, 0, 0] });
  const gleb = over(u, { p: [0, 6.9, -1.1], r: [0, 1.28, 0], hr: [-5.0, 9.6, -3.2], hl: [.6, 7.0, 3.4], h: [.2, 0, 0] }), glowa = over(gleb, { p: [0, 7.0, -1.0], r: [.05, 1.12, 0], h: [-.85, .1, .1] }), wstaje = over(u, { p: [0, 7.2, -.5], r: [.35, .55, 0], hr: [-4.6, 9.8, .6], hl: [2.6, 10.2, .6], b: [-.5, .3, .5], h: [-.45, -.2, .05] });
  return [[0, g], [.12, w], [.3, pol], [.43, nisko], [.68, gleb], [.77, glowa], [.9, wstaje], [1, g]];
};
/** Ogłuszenie: zachwianie, upadek na kolano, podparcie batutą, nieudane próby wstania i wreszcie wstanie. Krótsze ma jedną próbę. */
const upadki = (P, long) => {
  const k = P.kleka, z = over(k, { p: [0, 6.6, -1.5], r: [-.35, -.42, .22], hr: [-6.4, 12.8, -1.0], hl: [6.0, 13.0, 1.4], b: [-.75, .5, .2], fr: [-.9, 1.3, 2.8, 0, -.5], fl: [1.1, .6, -3.6, .6, .3], h: [-.4, .25, .3] });
  const kl = over(k, { p: [0, 3.8, .1], r: [.15, .74, .1], hr: [-2.8, 5.0, 4.2], hl: [2.7, 4.2, 3.4], h: [.42, .1, .25] }), wis = over(kl, { p: [0, 3.7, -.1], r: [.05, .82, .04], hl: [3.0, 3.4, 3.0], h: [.55, -.1, .1] }), up = (y, l, r) => over(kl, { p: [0, y, .4], r: [.2, l, r], hr: [-2.6, 5.0 + (y - 3.8) * .6, 4.4], hl: [2.6, y + 1.2, 3.4], h: [-.25, .1, .05] });
  const end = over(kl, { p: [0, 7.0, 0], r: [.45, .24, 0], hr: [-1.8, 9.2, 4.6], hl: [3.0, 11.6, -.8], fl: [1.0, .6, -2.8, .8, .3], h: [-.3, -.3, 0] });
  return long ? [[0, z], [.065, z], [.13, kl], [.3, wis], [.38, up(5.2, .5, .02)], [.415, up(5.3, .52, .12)], [.455, wis], [.6, kl], [.69, up(6.1, .4, 0)], [.725, up(6.0, .46, .16)], [.77, kl], [.85, kl], [.93, up(6.0, .42, .04)], [1, end]]
    : [[0, z], [.12, z], [.24, kl], [.45, wis], [.58, up(5.4, .5, .1)], [.66, wis], [.8, kl], [.92, up(6, .42, .04)], [1, end]];
};
/** Chwile, w których ogłuszony uderza kolanem o ziemię. */
const STUKI = { true: [.115, .445, .76], false: [.22, .65] };
let CACHE = null; const tables = (P) => (CACHE ??= { uklon: uklony(P), dlugie: upadki(P, true), krotkie: upadki(P, false), odbicie: over(P.slizg, ODBICIE), sus: over(P.slizg, SUS), lad: over(P.slizg, LAD), gora: over(P.lot, W_GORE), szczyt: over(P.lot, SZCZYT), dol: over(P.lot, W_DOL), bieg: over(P.pchniecie, BIEG), jazda: over(P.garda, JAZDA), wir: over(P.piruet, PIRUET_W) });
/** Druga noga prowadzi: zamienia stopy stronami. */
const zamien = (g) => { const [a, b] = [g.fr, g.fl]; g.fr = [-b[0], b[1], b[2], -b[3], b[4]]; g.fl = [-a[0], a[1], a[2], -a[3], a[4]]; return g; };

/** Dokąd dąży każda część ciała w tej klatce. old(q, i): dotychczasowa poza z napięciem i dolotem po ciosie. */
export function goal(o, POSE, old, dt) {
  const w = o.want, T = tables(POSE), beat = o.beat, t = o.G.time; let g = null;
  if (dt) { o.climb = (o.air - o.airWas) / dt; if (o.airWas <= .02 && o.air > .02) { o.climbTop = 6; o.lotLead = !o.lotLead; } o.climbTop = Math.max(o.climbTop, Math.min(40, Math.abs(o.climb))); o.airWas = o.air; }
  if (w === POSE.slizg && o.sus) { const k = o.sus.k + .14; g = k < .5 ? mix(T.odbicie, T.sus, smooth((k - .16) / .26)) : mix(T.sus, T.lad, smooth((k - .66) / .3)); }
  else if (w === POSE.lot) { const f = clamp(o.climb / o.climbTop, -1, 1), a = 1 - Math.abs(f); g = f > 0 ? mix(T.gora, T.szczyt, smooth(a * 1.25)) : mix(T.dol, T.szczyt, smooth(a * 1.15)); if (o.lotLead) zamien(g); }
  else if (w === POSE.uklon) { const b = o.dyg, u = b ? clamp((beat - b.from) / (b.to - b.from), 0, 1) : .55; g = film(T.uklon, u, .22); g.r[1] += .035 * Math.sin(t * 2.6); g.p[1] += .12 * Math.sin(t * 2.6 - .6); g.hr[1] += .25 * Math.sin(t * 2.6 - 1.2); }
  else if (w === POSE.kleka && o.daze) {
    const d = o.daze, long = d.D > 2.6, u = d.t / d.D; g = film(long ? T.dlugie : T.krotkie, u, .05); if (dt) { d.t += dt; for (const [i, x] of STUKI[long].entries()) if (u >= x && d.n <= i) { d.n = i + 1; o.thump(i ? 15 : 34); } }
    const on = smooth((u - .1) / .06), y = -clamp((g.hr[1] - .5) / 7.5, -.2, .92), f = Math.sqrt(1 - y * y); g.b = g.b.map((v, i) => lerp(v, [-.22 * f, y, .97 * f][i], on)); // batuta stoi czubkiem na ziemi
  }
  else if (w === POSE.piruet) {
    g = mix(T.wir, w, o.twirl); const turn = o.spin; g.p[1] += .28 * Math.sin(turn); g.r[2] += .05 * Math.sin(turn); g.fl[1] += .5 * Math.sin(turn + .8);
    const rel = wrap(o.toPlayer() - o.yaw); g.h[1] = Math.abs(rel) < 2 ? clamp(rel, -1.15, 1.15) : 0; // głowa zostaje przy graczu, aż szyja nie może dalej
  }
  else if (o.run && w === POSE.bieg) { const f = o.run.k * Math.PI, c = Math.cos(f); g = over(T.bieg, {}); g.hl[2] += 3.4 * c; g.hl[1] += .8 * Math.abs(c); g.r[0] += .14 * c; g.r[1] += .06 * Math.sin(f * 2); g.p[1] += .7 * Math.sin((o.run.k % 1) * Math.PI) - .35; g.hr[1] += .3 * Math.sin(f * 2 - .7); }
  else if (w === POSE.jazda) { const r = o.ride, c = r ? r.c : .5, e = 1 - c, s = r ? r.s : 1; g = over(T.jazda, {}); g.p[1] += .9 * e - 2.1 * c; g.r[1] += .26 * c - .08 * e; g.r[2] += -.2 * e; g.hr[1] += 2.6 * e - .6 * c; g.hr[0] -= .4 * e; g.fr[1] += 2.0 * e * e; g.fr[0] -= 1.0 * e; g.fr[4] += .5 * e; g.b[1] += .5 * e; if (r) { g.hr[2] -= r.vz * 2.6 * c; g.b[2] -= r.vz * .5 * c; g.r[1] += r.vz * .12 * c; } g.h[2] += .1 * e * s; }
  if (!g) {
    g = {}; for (const q of KEYS) g[q] = w[q].map((_, i) => old(q, i)); const x = NAPIECIE[o.pose];
    if (x && w === POSE[o.pose] && o.windL != null) { // zamach: od razu czytelny, ale rośnie aż do ciosu, a tuż przed nim ciało zbiera się do skoku
      const m = smooth((o.windT - .22) / .4), bl = o.windL / o.q, n = Math.floor(bl), z0 = (bl - n - .4) / .6, step = smooth((o.windT / o.q - 1.6) / .8), left = lerp(bl, n + smooth(z0), step) * o.q; // dłuższy zamach napina się zębatką: na każde uderzenie muzyki o jeden ząb dalej
      const u = clamp(1 - left / Math.max(.05, o.windT), 0, 1), tick = step * Math.sin(Math.PI * clamp(z0, 0, 1)), from = o.windFrom ?? POSE.garda;
      for (const q of KEYS) { const l = LATE[q], e = smooth((u - l * .6) / (1 - l * .6)), slow = .3 * (1 - smooth(u / .8)); for (let i = 0; i < g[q].length; i++) { const at = w[q][i], long = at + (from[q][i] - at) * slow * (l ? 1 : .6) + (x[q]?.[i] ?? 0) * (.35 * u + .95 * e * u); g[q][i] = lerp(g[q][i], long, m); } }
      if (o.pose !== 'wybicie') { const z = smooth((.15 - o.windL) / .15) * m; g.p[1] -= .7 * z; g.r[1] += .06 * z; } g.p[1] -= .75 * tick * m; g.r[1] += .07 * tick * m; g.hl[1] -= .5 * tick * m; g.hl[2] += .7 * tick * m; g.p[0] += m * .2 * Math.sin(beat * Math.PI);
    }
    if (w === POSE.kleka) { g.r[1] += .06 * Math.sin(t * 3); g.p[1] += .16 * Math.sin(t * 3 - .5); g.hl[1] += .3 * Math.sin(t * 3 - 1); g.h[0] += .06 * Math.sin(t * 3 - 1.4); }
  }
  if (dt) { if (w !== POSE.uklon) o.dyg = null; if (!o.stunned) o.daze = null; }
  if (o.twist) g.h[1] = clamp(g.h[1] - o.twist * .7, -1.35, 1.35); return g;
}

/** Cel zamachu: za ile sekund cios. Wołane co klatkę przez ready(). */
export function wind(o, secs, first) { if (first || o.windL == null) o.windT = secs; o.windT = Math.max(o.windT, secs); o.windL = secs; }

/** Sus z from do to, k = 0..1 drogi w czasie. Wołane co klatkę; gdy atak przestaje je wołać (także po przerwaniu), ciało samo wraca do zwykłych kroków. */
export function dart(o, from, to, k) {
  const d = to.clone().sub(from).setY(0), D = d.length(); if (D < 2.5) return; if (o.susFrom !== from) { o.susFrom = from; o.susDown = false; o.susLead = null; }
  o.sus = { to, k: clamp(k, 0, 1), dir: d.divideScalar(D), D, big: Math.min(1, D / 9), gone: Math.hypot(o.pos.x - from.x, o.pos.z - from.z), left: Math.hypot(o.pos.x - to.x, o.pos.z - to.z) };
  if (k >= .9 && !o.susDown) { o.susDown = true; o.thump(clamp(D * 1.9, 10, 24)); }
}

/** Stopy w susie: tylna odpycha się od ziemi, przednia sięga daleko i ląduje na miejscu, w którym on stanie. Zwraca [y, zadarcie]. */
export function leapFoot(o, f, i, g, at, a, dt) {
  const s = o.sus, d = s.dir, sn = Math.sin(a), cs = Math.cos(a), side = (d.x * cs - d.z * sn); if (o.susLead == null) o.susLead = o.leadR = Math.abs(side) > .3 ? side < 0 : !o.leadR;
  const lead = (i === 0) === o.susLead, ground = .6 - o.hopY / S, out = V((cs * f.sx) * .3, 0, -sn * f.sx * .3), stance = () => V(s.to.x + (cs * g[0] + sn * g[2]) * S, 0, s.to.z + (-sn * g[0] + cs * g[2]) * S); let goal, y, toe, fly = true;
  if (lead) { if (s.left < 2.2 && s.k > .5) { goal = stance().addScaledVector(d, .35); y = ground + .2 * s.left; toe = -.25 * s.left / 2.2; fly = false; } else { const e = smooth(s.k / .3); goal = at.clone().addScaledVector(d, lerp(.6, 2.1, e)).add(out); y = lerp(1.6, 2.4, e); toe = -.35; } }
  else if (s.gone < 2.5 && s.k < .5) { const e = smooth(s.gone / 2.5); goal = f.at.clone(); y = ground + 1.1 * e; toe = 1.15 * e; fly = false; }
  else if (s.left < 1.1 && s.k > .5) { goal = stance(); y = Math.max(ground, .6) + .9; toe = .4; }
  else { goal = at.clone().addScaledVector(d, -2.2).add(out); y = 3.1; toe = 1.05; }
  if (f.free) { f.at.copy(at).add(V((cs * g[0] + sn * g[2]) * S, 0, (-sn * g[0] + cs * g[2]) * S)); f.free = false; f.y = g[1]; f.toe = g[4]; }
  if (dt) { if (fly) f.at.addScaledVector(o.move, dt * .85); f.at.lerp(goal, 1 - Math.exp(-(fly ? 20 : 30) * dt)); const e = 1 - Math.exp(-30 * dt); f.y += (y - f.y) * e; f.toe = (f.toe ?? 0) + (toe - (f.toe ?? 0)) * e; f.yaw += wrap(a + g[3] * .5 - f.yaw) * (1 - Math.exp(-14 * dt)); }
  f.t = 1; return [f.y, f.toe ?? toe];
}
/** Stopy w biegu przez arenę: długie susy na zmianę, raz jedna noga z przodu, raz druga. */
export function runFoot(o, f, i, at, a, dt) {
  const q = o.run.k * Math.PI + (i ? Math.PI : 0), c = Math.cos(q), z = (1.5 * c - .5 * c ** 3) * 5.0, sn = Math.sin(a), cs = Math.cos(a), x = f.sx * .75, goal = V(at.x + (cs * x + sn * z) * S, 0, at.z + (-sn * x + cs * z) * S), up = Math.max(0, -Math.sin(q)), y = 1.0 + 3.0 * up + (z < 0 ? 1.3 * -z / 5 : .4), toe = z < 0 ? .95 * -z / 5 : -.3 * z / 5;
  if (f.free || !dt) { f.at.copy(goal); f.y = y; f.toe = toe; } else { f.at.addScaledVector(o.move, dt); f.at.lerp(goal, 1 - Math.exp(-28 * dt)); const e = 1 - Math.exp(-28 * dt); f.y += (y - f.y) * e; f.toe = (f.toe ?? 0) + (toe - (f.toe ?? 0)) * e; } f.free = false; f.yaw = a; f.t = 1; return [f.y, f.toe];
}

/** Jedzie na wadze G: zapamiętuje pręt i rozpęd. u = 0..1 jednego wahnięcia, dir = kierunek lotu. */
export function hang(o, G, dir, u) {
  const c = Math.sin(Math.PI * clamp(u, 0, 1)), sn = Math.sin(o.yaw), cs = Math.cos(o.yaw); o.ride = { c: c * c * (3 - 2 * c), s: u < .5 ? 1 : -1, vx: dir.x * cs - dir.z * sn, vz: dir.x * sn + dir.z * cs }; o.rideD.set(0, 1, 0).applyQuaternion(G.rod.quaternion); o.rideP.copy(G.rod.position);
}

/** Przechył i przesunięcie całego ciała: na wahadle stoi obok pręta i równolegle do niego, w piruecie kładzie się do środka łuku. Wołane po ustawieniu mesh, przed rękami. */
export function lean(o, POSE, dt, root, high) {
  const e = (k) => 1 - Math.exp(-k * dt), m = o.mesh; o.rideA += ((o.ride ? 1 : 0) - o.rideA) * e(o.ride ? 9 : 14); if (o.rideA < .002) o.rideA = 0;
  const a = V(); if (dt) { if (o.want === POSE.piruet && o.move.length() > 4) a.copy(o.move).sub(o.moveWas).divideScalar(dt).multiplyScalar(.0065).clampLength(0, .3); o.moveWas.copy(o.move); o.bank.lerp(a, e(7)); }
  if (o.rideA === 0 && o.bank.lengthSq() < 1e-6) return;
  const q = new THREE.Quaternion(), foot = V(m.position.x, root, m.position.z); if (o.bank.lengthSq() > 1e-6) q.setFromAxisAngle(V(o.bank.z, 0, -o.bank.x).normalize(), o.bank.length());
  if (o.rideA) { const sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), out = (1.02 + .16 * (1 - (o.ride?.c ?? 1))) * o.rideA; foot.x -= cs * out; foot.z += sn * out; foot.y -= .22 * o.rideA; q.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(UP, o.rideD), o.rideA)); }
  m.quaternion.premultiply(q); m.position.copy(foot).add(V(0, high, 0).applyQuaternion(q));
}
/** Punkt na pręcie, za który trzyma lewa dłoń, w układzie modelu. Gdy jazda się urywa, dłoń puszcza pręt i zostaje przy ciele. */
export function grip(o) { if (!o.ride && o.gripL) return o.gripL; o.mesh.updateMatrixWorld(true); return o.gripL = o.rig.worldToLocal(o.rideP.clone().addScaledVector(o.rideD, 4.9 - 1.0 * (o.ride?.c ?? .5))); }

/** Batuta wychodząca z dłoni `base` w stronę `dir` omija głowę i pierś: gdy przechodzi przez nie, odchyla się na zewnątrz. Punkty w układzie modelu. */
export function avoid(base, dir, spots) {
  for (const [c, r] of spots) { const d = c.clone().sub(base), along = clamp(d.dot(dir), 0, 7.6); if (along <= .2) continue; const near = base.clone().addScaledVector(dir, along), n = near.sub(c), l = n.length(); if (l >= r) continue; if (d.length() < r) { dir.addScaledVector(d.normalize(), -.6 * (1 - l / r)).normalize(); continue; } if (l < .05) n.set(Math.sign(base.x) || 1, .3, 0); n.setLength(r).add(c).sub(base); dir.copy(n.normalize()); }
  return dir;
}
