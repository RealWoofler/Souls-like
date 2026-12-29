/**
 * Sceny Króla na szkielecie ze skórą: przemiany (Topielec -> Szermierz, rozbicie -> Klatka), Ostatnia audiencja, Siedem luster i Powrót na tron.
 * W przemianie obie postacie mają tę samą pozę (jedne kanały, dwa szkielety), więc woda przecina jedno ciało, a nie dwa. Audiencja: olbrzym rusza biodrami,
 * potem barkiem, a broń dogania go na końcu; siedem ciosów narasta. Powrót: prosty kark, wolne ręce, żadnego garbienia.
 * Przebieg, chwile i trafienia liczą krol.js, lustra.js i krol_koniec.js.
 */
import * as THREE from 'three';
import { P } from './krol_ruch.js?v=5c2f010f';
import { Z } from './krol_topielec.js?v=5c2f010f';
import { KL } from './krol_klatka.js?v=5c2f010f';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const CIALO = ['p', 'h', 'c', 'g'], obr = ([x, y, z], a) => { const s = Math.sin(a), c = Math.cos(a); return [c * x + s * z, y, -s * x + c * z]; };
/** Poza z dodanymi przesunięciami części. */
const plus = (q, d) => { const o = { ...q }; for (const k in d) o[k] = q[k] ? q[k].map((v, j) => v + (d[k][j] ?? 0)) : d[k]; return o; };

export const A = {
  // rozbicie (Szermierz): drzewcem w taflę
  wznosiR: { p: [0, 9.0, -.3], h: [0, -.10, 0], c: [0, -.32, 0], g: [0, .10, 0], w: [-.9, 12.6, 3.0], b: [0, 1, .03], m: [2.4, -2.0, 1], hl: [1, 14, 3], er: [-.9, -.4, -.1], el: [.9, -.3, -.1] },
  uderzaR: { p: [0, 6.7, .7], h: [0, .20, 0], c: [0, .52, 0], g: [0, .06, 0], w: [-.9, 7.3, 4.3], b: [0, 1, .03], m: [2.4, -1.9, 1], hl: [1, 10, 4], er: [-.9, -.4, -.2], el: [.8, -.5, -.1] },
  // dwaj królowie w jednym ciele: jeden wyrywa się w górę, drugi ściąga w dół i w bok
  rwieS: { p: [.5, 8.7, -.4], h: [.35, -.10, .05], c: [-.55, -.36, -.20], g: [0, -.30, -.10], w: [-4.2, 10.2, 2.4], b: [-.30, .94, .15], m: [2.4, -1.6, 0], hl: [5.6, 13.2, 1.0], er: [-1, -.1, -.3], el: [1, 0, -.4] },
  rwieT: { p: [-.8, 7.0, .3], h: [-.30, .16, .05], c: [.45, .78, .30], g: [0, .30, .12], w: [-4.2, 6.6, 3.0], b: [-.46, .86, .20], m: [2.4, -1.2, 0], hl: [3.0, 5.6, 4.2], er: [-1, -.1, -.4], el: [1, .1, -.3] },
  // audiencja: na tronie, broń jak berło, lewa dłoń na poręczy
  skulony: { p: [0, 4.85, -1.0], h: [0, .04, 0], c: [.05, .42, 0], g: [0, .20, 0], w: [-2.4, 7.8, 3.0], b: [-.60, .78, .16], m: [-2.8, .6, 0], hl: [2.6, 6.4, 2.8], er: [-1, 0, -.3], el: [1, 0, -.4] },
  tronU: { p: [0, 4.95, -1.2], h: [0, 0, 0], c: [-.08, .06, 0], g: [0, 0, 0], w: [-5.3, 10.4, 2.7], b: [-.06, 1, .06], m: [-2.8, -3, 0], hl: [4.1, 7.2, 1.0], er: [-1, -.1, -.3], el: [1, -.1, -.5] },
  tron: { p: [0, 4.85, -1.4], h: [0, -.04, 0], c: [.05, -.12, 0], g: [0, .10, 0], w: [-5.5, 8.6, 2.8], b: [-.06, 1, .06], m: [-2.8, -3, 0], hl: [4.1, 7.0, 1.0], er: [-1, -.2, -.4], el: [1, -.1, -.5] },
  stoi: { p: [-.25, 8.75, 0], h: [.08, 0, .03], c: [-.24, -.02, .05], g: [0, .04, 0], w: [-5.2, 8.8, 2.4], b: [-.10, 1, .05], m: [-2.8, -3.2, 0], hl: [3.8, 6.4, 1.8], er: [-1, -.2, -.4], el: [1, -.2, -.5] },
  // uderzenia z góry: pierwsze jedną ręką znad barku, drugie oburącz całym ciałem
  gora1: { p: [.6, 9.1, -1.2], h: [-.25, -.08, 0], c: [-.70, -.26, .14], g: [0, .06, 0], w: [-5.0, 15.6, -1.4], b: [-.50, .66, -.56], m: [-2.8, .6, 0], hl: [3.4, 11.6, 5.8], er: [-1, .1, -.3], el: [1, -.4, 0] },
  wali1: { p: [.1, 6.9, 1.7], h: [.20, .24, 0], c: [.45, .72, -.08], g: [0, -.24, 0], w: [-1.2, 5.6, 6.6], b: [-.04, -.44, .90], m: [-2.8, 1.0, 0], hl: [5.4, 9.6, -2.4], er: [-.9, -.2, -.4], el: [1, .2, -.4] },
  gora2: { p: [-.1, 9.3, -.9], h: [-.10, -.12, 0], c: [-.22, -.36, .06], g: [0, .10, 0], w: [-2.6, 16.2, -.6], b: [-.34, .72, -.60], m: [-3.0, .6, 1], hl: [1, 13, 1], er: [-1, .1, -.4], el: [1, -.5, -.1] },
  wali2: { p: [0, 5.9, 1.4], h: [.05, .30, 0], c: [.10, .98, 0], g: [0, -.34, 0], w: [-.9, 4.9, 5.8], b: [.02, -.40, .92], m: [-2.7, .8, 1], hl: [1, 6, 4], er: [-.9, -.1, -.4], el: [.9, -.1, -.4] },
  // to samo znad lewego barku
  gora3: { p: [-.5, 9.1, -1.0], h: [.25, -.08, 0], c: [.55, -.26, -.14], g: [0, .06, 0], w: [.9, 15.6, .6], b: [.60, .66, -.46], m: [-3.0, .6, 1], hl: [1, 13, 1], er: [-1, .2, .1], el: [1, -.4, -.3] },
  wali3: { p: [-.1, 6.5, 1.6], h: [-.10, .26, 0], c: [-.35, .84, .10], g: [0, -.28, 0], w: [-2.6, 5.3, 5.8], b: [-.16, -.42, .90], m: [-2.7, .8, 1], hl: [1, 6, 4], er: [-1, -.1, -.4], el: [.9, -.2, -.3] },
  mierzy: { p: [-.9, 7.7, -1.4], h: [-.55, .02, 0], c: [-1.00, -.04, .08], g: [0, .02, 0], w: [-5.0, 9.6, -1.6], b: [.12, -.10, .98], m: [2.8, 0, 1], hl: [1, 10, 3], er: [-1, .1, -.5], el: [.9, -.6, .1] },
  // grad: ręka sięga za siebie po płytę z tronu i ciska ją przed siebie
  siegaL: { p: [.5, 8.7, -.7], h: [.25, -.04, 0], c: [.75, -.14, -.12], g: [0, 0, 0], hl: [5.6, 15.4, -2.6], el: [1, .2, -.4] },
  ciskaL: { p: [-.3, 8.0, 1.0], h: [-.25, .14, 0], c: [-.70, .36, .08], g: [0, -.05, 0], hl: [1.8, 9.6, 8.0], el: [1, -.2, 0] },
  siegaP: { w: [-5.8, 15.0, -2.0], b: [-.50, .70, -.50], m: [-2.8, -.4, 0], er: [-1, .2, -.4] },
  ciskaP: { w: [-1.4, 9.2, 7.4], b: [.16, .24, .95], m: [-2.8, -.4, 0], er: [-.9, -.3, -.1] },
  // tron pęka: odrzuca go, lewa ręka szuka poręczy, której już nie ma
  pekaA: { p: [.4, 8.4, -1.4], h: [.20, -.12, -.04], c: [.40, -.42, -.18], g: [0, .16, -.12], w: [-5.8, 12.2, 1.6], b: [-.66, .72, .20], m: [-2.8, -1.0, 0], hl: [5.0, 10.2, -4.4], er: [-1, -.1, -.3], el: [1, .1, -.5] },
  // koniec walki: jedno kolano, plecy proste, broń jak przy przysiędze
  przysiega: { p: [.2, 5.0, -.7], h: [0, 0, 0], c: [-.10, .08, .03], g: [0, .10, 0], w: [-3.0, 8.8, 3.4], b: [-.05, 1, .03], m: [-2.8, -3.3, 0], hl: [1.7, 8.0, 3.6], er: [-1, -.3, -.2], el: [1, -.5, -.1] },
  oddaje: { p: [.1, 5.1, -.7], h: [0, 0, 0], c: [.05, .02, 0], g: [0, -.10, 0], w: [-3.4, 5.8, 3.0], b: [.35, -.10, .93], m: [-2.8, 0, 0], hl: [1.6, 8.3, 3.5], er: [-1, -.1, -.5], el: [1, -.5, -.1] },
  // królewski chód bez broni
  idzieK: { p: [0, 8.95, -.05], h: [0, -.02, 0], c: [0, -.20, 0], g: [0, -.04, 0], w: [-3.9, 5.9, 1.2], b: [.05, -.12, .99], m: [-2.8, 0, 0], hl: [3.8, 6.6, .9], er: [-.7, -.1, -.9], el: [.7, -.1, -.9] },
  siada0: { p: [0, 5.7, -.7], h: [0, .06, 0], c: [0, .22, 0], g: [0, -.10, 0], w: [-4.15, 6.98, 1.9], b: [1, 0, .05], m: [-2.8, 0, 0], hl: [4.1, 7.30, .95], er: [-1, .1, -.5], el: [1, .1, -.5] },
  siedzi: { p: [0, 4.85, -1.4], h: [0, -.03, 0], c: [0, -.10, 0], g: [0, .02, 0], w: [-4.15, 6.98, 1.9], b: [1, 0, .05], m: [-2.8, 0, 0], hl: [4.1, 7.30, .95], er: [-1, -.05, -.5], el: [1, -.05, -.5] },
};

/** Zamach olbrzyma przez całą salę, jedną ręką: broń schodzi z góry do samej posadzki i na końcu znowu się unosi. f: gdzie ostrze, dir: w którą stronę. */
export function lukA(f, dir, lead = 0) {
  const u = clamp((f * dir + 2.3) / 4.6, 0, 1), F = f * (2.05 / 2.3), nisko = Math.min(1, Math.sin(Math.PI * clamp(u * 1.05, 0, 1)) * 1.5), cy = clamp(F + dir * lead * 1.4, -2.1, 2.1), r = lerp(5.6, 6.6, nisko), t = F * .72 - .30;
  return { p: [-F * .5 * (1 - nisko) + cy * .2, lerp(8.9, 7.3, nisko), lerp(-1.3, 1.1, clamp(u * 1.5, 0, 1))], h: [cy * .30, lerp(-.02, .16, nisko), 0], c: [cy * .62, lerp(-.10, .46, nisko), -dir * .10 * nisko], g: [0, 0, 0],
    w: [Math.sin(t) * r, lerp(11.2, 5.6, nisko), Math.cos(t) * r + .4], b: [Math.sin(F), lerp(.42, -.40, nisko), Math.cos(F)], m: [-2.8, .8, 0], hl: obr([5.6, lerp(9.0, 9.8, nisko), -1.8], cy * .5), er: [-1, .1, -.3], el: [1, 0, -.4] };
}
/** Postęp zamachu -> gdzie ostrze na łuku: szybko dogania płachtę światła (1,3 rad), a na końcu przelatuje dalej. */
const naLuku = (p) => { const k = [[0, -2.3], [.12, -1.11], [.88, 1.11], [1, 1.9]]; let i = 1; while (i < 3 && k[i][0] < p) i++; const [a, b] = [k[i - 1], k[i]]; return lerp(a[1], b[1], clamp((p - a[0]) / (b[0] - a[0]), 0, 1)); };

/** Wysokość stopni i siedziska tronu z audiencji (układ tronu, metry). */
const stopnie = (x, z) => (Math.abs(x) < 5.6 && z < 4.6 ? 7.4 : Math.abs(x) < 6.6 && z < 5.6 ? 1.25 : Math.abs(x) < 7.6 && z < 7.2 ? .8 : 0);

export const Sceny = {
  baza() { return { Z: Z.garda, P: P.garda, T: KL.garda }[this.K.form]; },
  jest(air = false) { return this.gotowy(air, this.K.form); },
  /** Punkt stania w skali, którą Król będzie miał dopiero na końcu ruchu. */
  spotS(at, a, xz, S) { const k = S / this.S; return this.spot(at, a, [xz[0] * k, xz[1] * k, xz[2]]); },

  // ---------- przemiana Topielca w Szermierza
  doSkokuZ(T, a) { if (!this.topi()) return; const c = this.start('doSkokuZ', ['garda'], T + .3, { frame: a }); this.chwyt(c, 2.5); this.key(T, { ...P.doSkoku, p: [0, 5.2, -.6], c: [-.05, .60, 0] }, .2); },
  /** W locie: z zimnej wody wyrywa się jeszcze zgarbiony, a im wyżej linia wody, tym prostsze plecy; w taflę wchodzi już prosty jak ostrze. */
  skaczeM() {
    this.morf = 1; if (!this.gotowy()) { this.morf = 0; return; } this.start('skacze', ['nurek'], 4, { air: true }); this.key(.12, { ...P.wybija, p: [0, 8.6, .2], c: [0, .36, 0], h: [0, .12, 0], g: [0, .10, 0] }, .3); this.key(.28, { ...P.wybija, c: [0, -.05, 0] }, .3); this.key(.46, { ...P.lamie, c: [0, .55, 0] }, .4); this.key(.70, P.nurkuje, .4);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const d = s === 'L' ? .03 : 0; this.oderwij(s, .05 + d); this.zawis(s, .18 + d, [x * .9, -.3, -.8], 1.2); this.zawis(s, .30 + d, [x * .9, .2, -.6], 1.1); this.zawis(s, .46 + d, [x * .9, 3.2, 2.0], .5); this.zawis(s, .70 + d, [x * .5, .2, -.5], 1.3); }
  },

  // ---------- rozbicie: Szermierz klęka, uderza drzewcem w taflę i zostaje Klatką
  kleczyR(T) {
    if (!this.gotowy()) return; const K = this.K, a = K.angle, at = K.pos; this.hit = null; const c = this.start('kleczyR', ['kleczy'], T + .4, { frame: a }); this.chwyt(c, 2.5); this.wolna(c);
    this.key(.14, P.zachwiany, .5); this.key(.48, P.podpiera, .6); this.key(.80, P.kleka, .5); for (const [t, x] of [[.94, 1], [1.05, -1], [1.17, 1]]) this.key(t, plus(P.kleka, { c: [x * .26, -.22, x * .14], p: [x * .2, .35, 0], g: [0, -.2, 0] }), 0); this.key(T, plus(P.kleka, { c: [0, -.10, 0] }), 0); // rysy rwą go od środka
    const L = this.kolano(at, a, 1.6, -3.5); this.foot('L', .04, this.stay('L')); this.foot('L', .24, { ...this.spot(at, a, [2.2, -2.2, .4]), hop: 1 }); this.foot('R', .24, this.stay('R')); this.foot('R', .48, { ...this.spot(at, a, [-1.7, 2.6, -.2]), hop: .8 }); this.foot('L', .56, this.spot(at, a, [2.2, -2.2, .4])); this.foot('L', .82, L);
  },
  wznosiR(T) { if (!this.gotowy()) return; const c = this.start('wznosiR', ['unosi'], T + .3); this.chwyt(c, 2.4); this.key(T * .35, { p: [.1, 6.6, -.6], h: [0, .06, 0], c: [0, .20, 0], g: [0, -.1, 0] }, .3, CIALO); this.key(T * .85, A.wznosiR, .4); this.key(T, plus(A.wznosiR, { p: [0, .1, -.3], c: [0, -.08, 0] }), 0); this.staje(T * .8, this.K.toPlayer(), [-1.9, .2, -.4], [1.9, -.2, .4]); },
  uderzaR() { if (!this.gotowy()) return; this.start('uderzaR', ['wbija'], .5, { frame: this.K.angle }); this.key(.09, A.uderzaR, .1); this.key(.2, plus(A.uderzaR, { p: [0, -.5, 0], c: [0, .10, 0] }), 0); },
  /** Dwaj królowie wciskają się w jedno ciało: szarpnięcie w górę, ściągnięcie w dół, rozdarcie, a potem obejmuje się i zostaje jeden. */
  scala(T) {
    this.morf = 1; if (!this.jest()) { this.morf = 0; return; } const K = this.K, a = K.angle, at = K.pos, S = .68; const c = this.start('scala', ['wbija'], T + .2, { frame: a }); this.key(.16, plus(A.uderzaR, { p: [0, -.6, 0], c: [0, .14, 0] }), 0); this.key(.19, plus(A.uderzaR, { p: [0, -.6, 0], c: [0, .14, 0], m: [0, 0, -1] }), 0);
    this.key(.38, A.rwieS, .3); this.key(.50, plus(A.rwieS, { p: [.1, .1, -.2] }), 0); this.key(.72, A.rwieT, .3); this.key(.82, plus(A.rwieT, { p: [0, -.3, 0] }), 0); this.key(1.02, { ...KL.rozdarty, m: [2.4, .4, 0] }, .3); this.key(1.12, { ...KL.rozdarty, m: [2.4, .4, 0], c: [-.24, -.42, .20] }, 0); this.key(1.36, { ...KL.tuli, m: [2.4, -1.0, 0] }, .4); this.key(1.46, { ...KL.tuli, m: [2.4, -1.0, 0], c: [.05, .66, 0] }, 0); this.key(T, { ...KL.zrywa, m: [2.4, .3, 0] }, .3);
    this.foot('R', .40, this.stay('R')); this.foot('R', .62, { ...this.spotS(at, a, [-2.5, -.6, -.6], S), hop: 1.0 }); this.foot('L', .74, this.stay('L')); this.foot('L', .96, { ...this.spotS(at, a, [2.3, .9, .2], S), hop: 1.0 }); this.foot('R', 1.3, this.spotS(at, a, [-2.5, -.6, -.6], S)); this.foot('R', T - .08, { ...this.spotS(at, a, [-2.6, -1.4, -.7], S), hop: .6 });
  },

  // ---------- Ostatnia audiencja
  rozpadA(T) { if (!this.kl()) return; const c = this.start('rozpadA', ['przyczaj'], T + .3); this.wolna(c); this.key(T * .55, KL.tuli, .4); this.key(T * .78, plus(KL.tuli, { p: [0, -.5, 0], c: [0, .12, 0] }), 0); this.key(T, KL.rozrywa, .1); this.staje(T * .5, this.K.toPlayer(), [-1.8, -.2, -.3], [1.8, .3, .3], .4); },
  /** Od razu inna poza, bez przejścia (postać jest w tej chwili niewidoczna). */
  naraz(q) { this.unframe(); this.cur = Object.fromEntries(Object.entries(this.local(q)).filter(([k]) => ['p', 'h', 'c', 'g', 'w', 'b', 'm', 'hl', 'er', 'el'].includes(k)).map(([k, v]) => [k, [...v]])); this.vel = Object.fromEntries(Object.keys(this.cur).map((k) => [k, [0, 0, 0]])); this.nowe = true; this.w = this.n = 1; this.look = this.lookV = this.pw = 0; this.va = null; for (const f in this.ciala) Object.assign(this.ciala[f], { fold: {}, low: 0, rece: {}, wzor: null }); this.luzne && (this.luzne.byl = null); },
  /** Zasiada: składa się z płyt pochylony nad kolanami, a gdy rośnie, prostuje plecy, opiera dłoń na poręczy i stawia broń z hukiem. */
  zasiadaA(rosnie, T) {
    if (!this.kl(true)) return; this.naraz(A.skulony); this.start('zasiadaA', ['tron'], T + .1, { air: true, patrz: true, grunt: true, opora: (t) => smooth((t - rosnie * .55) / .4) });
    this.key(.25, plus(A.skulony, { p: [0, -.1, 0], c: [0, .06, 0] }), 0); this.key(rosnie * .72, A.tronU, .4); this.key(rosnie * .86, plus(A.tronU, { w: [0, .5, 0] }), 0); this.key(rosnie * .98, A.tron, 0); this.key(rosnie + .12, plus(A.tron, { p: [0, -.12, -.1], g: [0, .06, 0] }), 0); this.key(T, plus(A.tron, { g: [0, -.04, 0] }), 0);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const l = [x * 1.7, .6, s === 'R' ? 4.25 : 3.95]; Object.assign(this.feet[s], { k: [{ t: 0, l, up: 0, pal: 0, down: false, obrot: x * .15 }], gr: null }); this.foot(s, T, { l, obrot: x * .15 }); }
  },
  /** Wstaje: pochyla się, wypycha z poręczy, a potem dwa długie kroki i broń staje na posadzce. */
  wstajeA(end, T) {
    if (!this.kl(true)) return; this.start('wstajeA', ['czeka'], T + .06, { frame: 0, air: true, patrz: true, grunt: true, opora: (t) => 1 - smooth((t - .30) / .2) });
    this.key(.16, plus(A.tron, { p: [0, .2, .9], c: [.1, .56, 0], g: [0, -.3, 0] }), .3); this.key(.46, { ...A.stoi, p: [-.2, 7.5, .5], c: [-.10, .40, .04], w: [-5.0, 9.8, 2.6] }, .4); this.key(.74, { ...A.stoi, p: [0, 8.9, .1], w: [-5.0, 10.0, 2.6] }, .2); this.key(T, A.stoi, 0);
    const R = this.spot(end, 0, [-2.0, .8, -.3]), L = this.spot(end, 0, [2.0, -.7, .35]), was = (s) => { const f = this.feet[s]; return { w: f.at.clone().setY(f.y), yaw: f.yaw }; }; this.foot('R', .12, was('R')); this.foot('R', .50, { ...R, hop: 1.6 }); this.foot('L', .42, was('L')); this.foot('L', .84, { ...L, hop: 1.6 });
  },
  zbieraA(side, wind, hold, aim) {
    const c = this.start('zbiera', ['zamL', 'zamP'], wind + hold + .3, { frame: aim, side, opora: (t) => smooth(t / .2) * (1 - smooth((t - wind * .75) / .2)) }), f = -side * 2.3, q = lukA(f, side); this.wolna(c);
    this.key(wind * .30, { p: [q.p[0] * .4, 7.9, -.3], h: [q.h[0] * .7, .06, 0], c: [q.c[0] * .4, .26, 0], g: q.g }, .3, CIALO); this.key(wind * .80, q, 1.2); this.key(wind + hold, plus(q, { p: [-side * .3, -.2, -.5], c: [-side * .16, -.06, 0], w: [0, .4, 0] }), 0); // biodra, potem bark, a broń na końcu
    this.staje(wind * .8, aim, side > 0 ? [-2.7, -1.8, -.9] : [-2.3, 1.7, -.1], side > 0 ? [2.3, 1.7, .1] : [2.7, -1.8, .9]);
  },
  niesieA(side) { const f = this.cue?.frame ?? this.K.angle, q = lukA(side * 1.9, side); this.start('niesie', ['zamL', 'zamP'], .8, { frame: f }); this.key(.16, plus(q, { p: [side * .5, -.3, .2], c: [side * .24, .04, -side * .08] }), .5); this.key(.6, q, .4); },
  naLuku,
  celujA(a) { if (this.cue?.frame !== undefined) this.cue.frame = a; },
  /** Wyrok II: i = 0 jedną ręką znad barku, i = 1 oburącz, całym ciałem na kolano. */
  uderzaA(i, T, a) {
    if (!this.kl()) return; const g = i ? A.gora2 : A.gora1, w = i ? A.wali2 : A.wali1, at = this.K.pos, c = this.start('uderzaA', ['unosi', 'wbija'], T + .8, { frame: a }); if (i) this.chwyt(c, g.m[0]); else this.wolna(c);
    this.key(T * .28, { p: [g.p[0] * .5, 7.6, -.3], h: [g.h[0] * .6, .10, 0], c: [g.c[0] * .6, .30, 0], g: [0, 0, 0] }, .2, CIALO); this.key(T * .74, g, .6); this.key(T - .11, plus(g, { p: [0, .15, -.3], c: [0, -.08, 0] }), 0); this.key(T - .03, { ...w, p: [w.p[0], w.p[1] + 1.3, w.p[2] - .4], c: [w.c[0] * .4, w.c[1] * .5, 0], w: [w.w[0], 11.2, 6.2], b: [w.b[0], .42, .90] }, 0); this.key(T + .02, w, 0); this.key(T + .12, plus(w, { p: [0, -.4, .2], c: [0, .10, 0] }), 0); this.key(T + .6, plus(w, { p: [0, .6, -.3], c: [0, -.12, 0] }), 0);
    const F = this.spot(at, a, [2.1, 2.5, .1]), B = i ? this.kolano(at, a, -1.8, -3.2) : this.spot(at, a, [-2.6, -2.0, -.7]); this.foot('L', T * .30, this.stay('L')); this.foot('L', T + .01, { ...F, hop: 1.5 }); this.foot('R', T * .05, this.stay('R')); this.foot('R', T * .30, { ...this.spot(at, a, [-2.6, -2.0, -.7]), hop: .6 }); if (i) { this.foot('R', T, this.spot(at, a, [-2.6, -2.0, -.7])); this.foot('R', T + .16, { ...B, hop: .5 }); }
  },
  mierzyA(T, a) { if (!this.kl()) return; const c = this.start('mierzyA', ['garda'], T + .3, { frame: a }); this.chwyt(c, 2.8); this.key(T * .75, A.mierzy, .4); this.key(T, plus(A.mierzy, { p: [-.2, -.2, -.4], c: [-.12, 0, 0] }), 0); this.staje(T * .8, a, [-2.6, -2.2, -.9], [2.1, 1.6, .1], .7); },
  pchaA(a) {
    if (!this.kl()) return; const at = this.K.pos; this.start('pchaA', ['wypad'], .8, { frame: a }); const q = { ...KL.pcha, p: [.1, 6.7, 2.4], b: [0, -.30, .95] }; this.key(.05, { p: [-.2, 7.2, .6], h: [-.10, .16, 0], c: [-.40, .22, 0], g: [0, 0, 0] }, .1, CIALO); this.key(.11, q, .1); this.key(.24, plus(q, { p: [0, -.2, .3] }), 0); this.key(.55, plus(q, { p: [0, .7, -.9], c: [-.3, -.10, 0], w: [-.8, .4, -1.6] }), .4);
    const F = this.spot(at, a, [-1.7, 4.4, -.05]), B = this.stay('L'); this.foot('R', .01, { ...this.stay('R'), up: .4, down: false }); this.foot('R', .10, { ...F, hop: .8 }); this.foot('L', .06, B); this.foot('L', .14, { ...B, up: .7, pal: .56 }); // wykrok na całą długość nóg
  },
  /** Wyrok IV: raz lewą ręką, raz bronią ściąga płyty z oparcia tronu za sobą i ciska je na salę. */
  gradA(n, gap, wind) {
    if (!this.kl()) return; const T = (n - 1) * gap + wind, c = this.start('gradA', ['rzutA', 'rzutB'], T + .5, { frame: this.K.angle, goni: 9 }); this.wolna(c); this.staje(.36, this.K.toPlayer(), [-2.5, -1.2, -.6], [2.3, 1.5, .1], .6); const R = wind - .05;
    for (let i = 0; i < n; i++) { const L = i % 2 === 1, t = i * gap + R, z = L ? ['hl', 'el'] : ['w', 'b', 'm', 'er'], W = L ? A.siegaL : A.siegaP, F = L ? A.ciskaL : A.ciskaP, at = { p: [0, 8.5, 0], h: [0, 0, 0], c: [L ? .55 : -.45, 0, 0], g: [0, 0, 0] }, to = { p: [0, 8.1, .6], h: [0, .08, 0], c: [L ? -.6 : .55, .28, 0], g: [0, 0, 0] }, B = (x) => { const q = x ? A.siegaL : A.ciskaL; return plus({ p: q.p, h: q.h, c: q.c, g: q.g }, { p: [0, -.16 * i, 0], c: [0, .05 * i, 0] }); };
      this.key(t - .10, { ...at, ...W }, 0, z); this.key(t + .05, { ...to, ...F }, 0, z); this.key(t - .11, B(L), 0, CIALO); this.key(t + .06, B(!L), 0, CIALO); }
    this.key(T + .45, { ...A.stoi, p: [-.2, 8.4, 0] }, .3);
  },
  wznosiA(T) { if (!this.kl()) return; const c = this.start('wznosiA', ['unosi'], T + .3); this.wolna(c); this.key(T * .35, { p: [.1, 7.9, .2], h: [-.10, .10, 0], c: [-.30, .30, 0], g: [0, 0, 0] }, .3, CIALO); this.key(T * .9, A.gora1, .5); this.key(T, plus(A.gora1, { p: [0, .1, -.1] }), 0); this.staje(T * .8, this.K.toPlayer(), [-2.4, -1.4, -.6], [2.3, 1.4, .1]); },
  /** Siedem wyroków: i = który, g = za ile sekund uderza. Najpierw samą ręką, potem oburącz, na końcu całym sobą na kolano. */
  wyrok7(i, g, a) {
    if (!this.kl()) return; const k = i / 6, V1 = i < 2 ? [A.gora1, A.wali1] : i === 6 ? [A.gora2, A.wali2] : i % 2 ? [A.gora2, A.wali2] : [A.gora3, A.wali3], at = this.K.pos, c = this.start('wyrok7', ['unosi', 'wbija'], g + (i === 6 ? 1 : .5), { frame: a }); if (i < 2) this.wolna(c); else this.chwyt(c, V1[0].m[0]);
    const up = plus(V1[0], { p: [0, lerp(-.5, .25, k), lerp(.3, -.4, k)], c: [0, lerp(.10, -.10, k), 0] }), hit = plus(V1[1], { p: [0, lerp(1.1, -.2, k), lerp(-.5, .3, k)], c: [0, lerp(-.26, .08, k), 0] }), t1 = Math.max(.15, g * .52), t2 = Math.max(t1 + .04, g - .10);
    this.key(t1, up, .3); this.key(t2, plus(up, { p: [0, .1, -.15] }), 0); this.key(g - .03, { ...hit, p: [hit.p[0], hit.p[1] + 1.2, hit.p[2] - .4], c: [hit.c[0] * .4, hit.c[1] * .5, 0], w: [hit.w[0], 11.0, 6.2], b: [hit.b[0], .42, .90] }, 0); this.key(g + .02, hit, 0); this.key(g + .10, plus(hit, { p: [0, -.35, .1], c: [0, .08, 0] }), 0); if (i === 6) this.key(g + .7, plus(hit, { p: [0, -.2, 0], g: [0, -.2, 0] }), 0);
    const L = this.spot(at, a, [2.2, 2.0 + k, .1]), R = this.spot(at, a, [-2.5, -1.6 - k, -.7]), n = i % 2 ? 'L' : 'R', q = n === 'L' ? L : R, o = n === 'L' ? 'R' : 'L'; // co cios tupie inną nogą, coraz wyżej
    this.foot(n, Math.max(.03, g * .35), this.stay(n)); this.foot(n, g, { ...q, hop: lerp(.5, 2.2, k) }); this.foot(o, g, this.stay(o)); if (i === 6) this.foot('R', g + .16, { ...this.kolano(at, a, -1.9, -3.2), hop: .5 });
  },
  /** Tron pęka: pchnięty w przód zostaje bez oparcia; maleje, więc stopy liczą się od ciała, a nie od posadzki sali. */
  pekaTron(T) {
    if (!this.kl()) return; const c = this.start('pekaTron', ['kleczy'], T + .3); this.wolna(c); this.key(.12, A.pekaA, .2); this.key(.30, plus(A.pekaA, { p: [.2, -.3, -.4], c: [.12, -.06, -.06] }), 0); this.key(.56, plus(KL.cofa, { p: [-.5, 0, .9], c: [-.3, .30, .1] }), .3); this.key(T, KL.cofa, .2);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const f = this.feet[s], K = this.K, dx = f.at.x - K.pos.x, dz = f.at.z - K.pos.z, sn = Math.sin(K.angle), cs = Math.cos(K.angle), l = [(dx * cs - dz * sn) / this.S, .6, (dx * sn + dz * cs) / this.S], o = wrap(f.yaw - K.angle), t = s === 'R' ? .06 : .34; f.k = [{ t: 0, l: [l[0], f.y, l[2]], obrot: o, up: f.up, pal: f.pal, down: false }]; this.foot(s, t, { l, obrot: o }); this.foot(s, t + .28, { l: [x * 2.2, .6, s === 'R' ? -1.8 : -1.0], obrot: x * .4, hop: 1 }); this.foot(s, T, { l: [x * 2.1, .6, s === 'R' ? -.4 : -1.6], obrot: x * .35, hop: s === 'R' ? .5 : 0 }); }
  },
  /** Schodzi z tronu niepokonany: prosto, z bronią jak laską, i maleje w dwóch krokach. */
  schodziA(T) {
    if (!this.kl()) return; const c = this.start('schodziA', ['czeka'], T + .1); this.wolna(c); this.key(T * .4, plus(A.stoi, { p: [0, .1, .2], c: [.2, -.08, 0], w: [0, .9, .4] }), .4); this.key(T * .8, A.stoi, .2); this.key(T, A.stoi, 0);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const f = this.feet[s], K = this.K, dx = f.at.x - K.pos.x, dz = f.at.z - K.pos.z, sn = Math.sin(K.angle), cs = Math.cos(K.angle), l = [(dx * cs - dz * sn) / this.S, f.y, (dx * sn + dz * cs) / this.S], o = wrap(f.yaw - K.angle), t = s === 'R' ? .04 : .38; f.k = [{ t: 0, l, obrot: o, up: f.up, pal: f.pal, down: false }]; this.foot(s, t, { l: [l[0], .6, l[2]], obrot: o }); this.foot(s, t + .34, { l: [x * 1.9, .6, s === 'R' ? .6 : -.6], obrot: x * .3, hop: 1 }); }
  },
  /** Lewa dłoń leży na poręczy tronu; gdy ramię nie sięga, wraca do pozy. */
  oparcie(o, dt) {
    const K = this.K, th = K.throne, k0 = th && K.aud ? this.cue?.opora?.(this.cue.t) ?? 0 : 0; if (!k0 && !(this.op > .001)) { this.op = 0; return; } if (th) this.opP = V(6.9, 9.35, th.position.z + clamp(K.pos.z - th.position.z + .4, .6, 3.0)); const S = this.S, a = K.angle, s = Math.sin(a), c = Math.cos(a), W = this.opP, x = W.x - K.pos.x, z = W.z - K.pos.z;
    const Qc = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.c[1], o.c[0], o.c[2], 'YXZ')), Qh = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.h[1], o.h[0], o.h[2], 'YXZ')), { T } = this.cialo.spine(V(...o.p), Qh, Qc, 1), to = V((x * c - z * s) / S, (W.y - (K.lift || 0)) / S + .35, (x * s + z * c) / S).sub(T).applyQuaternion(Qc.invert()), d = to.distanceTo(this.cialo.bark.L);
    const k = k0 * (1 - THREE.MathUtils.smoothstep(d, 6.8, 8.2)); this.op = (this.op ?? 0) + (k - (this.op ?? 0)) * (dt ? 1 - Math.exp(-14 * dt) : 1); o.q = { ...o.q, hl: o.q.hl.map((v, j) => lerp(v, to.getComponent(j), this.op)) };
  },
  /** Stopa stoi na stopniach tronu, a dopóki Król jest mały, na siedzisku. */
  naStopniu(f, dt) { const K = this.K, th = K.throne; if (!th) return; const h = Math.max(0, (stopnie(f.at.x - th.position.x, f.at.z - th.position.z) - (K.lift || 0)) / this.S); f.gr = f.gr == null ? h : f.gr + (h - f.gr) * (1 - Math.exp(-16 * dt)); f.y += f.gr; },

  // ---------- Siedem luster (każda postać)
  /** Lustra wyrastają wokół niego: wodzi za nimi głową i barkami, cofa się o krok i kuli pod gardą. */
  lustraRosna(T) { if (!this.jest()) return; const c = this.start('lustraRosna', ['garda'], T + .3, { frame: this.K.angle }), q = this.baza(); this.chwyt(c, q.m[0]); this.key(T * .22, plus(q, { p: [0, .8, -.2], c: [.75, -.16, 0], h: [.2, 0, 0], g: [.6, -.10, 0] }), .4); this.key(T * .52, plus(q, { p: [0, .6, -.6], c: [-.35, -.10, 0], h: [-.2, 0, 0], g: [-1.0, -.05, 0] }), .4); this.key(T * .85, plus(q, { p: [0, -.6, -.6], c: [0, .06, 0] }), .3); this.staje(T * .7, this.K.angle, [-2.8, -2.4, -.8], [2.2, 1.2, .15]); },
  /** Mag przelatuje przez niego: n = które lustro, q = 1 słabo, 2 w punkt, dir = kąt lotu. Każde trafienie rzuca nim inaczej, a z każdym stoi niżej. */
  lustroTnie(n, q, dir) {
    if (!this.jest()) return false; const K = this.K, a = K.angle, r = wrap(dir - a), x = Math.sin(r), z = Math.cos(r), s = n % 2 ? 1 : -1, k = q === 2 ? 1 : .65, G = this.baza(), nis = -.22 * n, c = this.start('lustroTnie', [K.pose, 'garda'], .75, { frame: a }), pusc = n % 3 === 1; if (pusc) this.wolna(c); else this.chwyt(c, G.m[0]);
    const B = pusc ? { ...G, m: [G.m[0], G.m[1], 0], hl: [5.8, 11.5 + s, 1.0 - z * 2] } : G, rodz = n % 3; // 0: skręca go, 1: rozrywa gardę, 2: łamie w pasie
    const cios = plus(B, { p: [x * 1.5 * k, nis + (rodz === 2 ? -.9 : .3) * k, z * 1.5 * k], h: [-s * .35 * k, 0, x * .14 * k], c: [s * (rodz === 0 ? 1.0 : .45) * k, (rodz === 2 ? .62 : rodz === 1 ? -.44 : z * .3) * k, -x * .40 * k], g: [-s * .5 * k, (rodz === 1 ? -.35 : .25) * k, x * .3 * k] }), odb = plus(B, { p: [-x * .5 * k, nis - .5, -z * .5 * k], c: [-s * .28 * k, .10 + .03 * n, x * .14 * k], h: [s * .10, 0, 0] });
    this.key(.05, cios, .15); this.key(.12, plus(cios, { p: [x * .3, -.2, z * .3] }), 0); this.key(.34, odb, .5); this.key(.62, plus(G, { p: [0, nis * .8, 0], c: [0, .03 * n, 0] }), .5);
    const f = x < 0 ? 'R' : 'L', o = f === 'R' ? 'L' : 'R', w = K.pos, g = this.spot(w, a, [(f === 'R' ? -2.7 : 2.4) + x * 1.3, (f === 'R' ? -1.5 : 1.7) + z * 1.6, f === 'R' ? -.7 : .2]); this.foot(f, .05, this.stay(f)); this.foot(f, .22, { ...g, hop: 1.1 }); this.foot(o, .30, this.stay(o)); this.foot(o, .5, { ...this.spot(w, a, o === 'R' ? [-2.8, -1.7, -.75] : [2.2, 1.9, .15]), hop: .6 }); return true;
  },
  lustroZamach(T) { if (!this.jest()) return; const G = this.baza(), c = this.start('lustroZamach', ['zamierz'], T + .3); this.wolna(c); const q = { ...G, p: [.6, G.p[1] + .4, -1.0], h: [-.5, 0, 0], c: [-1.15, -.10, .10], g: [0, 0, 0], w: [-5.2, 11.2, -1.4], b: [-.55, .50, -.67], m: [G.m[0], .4, 0], hl: [2.0, 10.6, 5.6], er: [-1, .1, -.3], el: [1, -.4, 0] }; this.key(T * .8, q, .5); this.key(T, plus(q, { p: [-.2, -.3, -.4], c: [-.12, 0, 0] }), 0); this.staje(T * .8, this.K.angle, [-2.7, -2.0, -.8], [2.2, 1.6, .1]); },
  lustroBije() { if (!this.jest()) return; const G = this.baza(), a = this.K.angle; this.start('lustroBije', ['rzut'], .9, { frame: a }); const q = { ...G, p: [.2, G.p[1] - .7, 1.6], h: [.35, .12, 0], c: [.90, .30, -.08], g: [0, 0, 0], w: [-.8, 10.4, this.K.form === 'P' ? 6.2 : 7.4], b: [.25, .10, .96], m: [G.m[0], 1.2, 0], hl: [5.4, 9.8, -2.6], er: [-.9, -.2, -.3], el: [1, .1, -.4] }; this.key(.07, q, .2); this.key(.16, plus(q, { p: [.2, -.2, .3], c: [.24, .06, 0] }), 0); this.key(.6, plus(q, { p: [0, .3, -.6] }), 0); const F = this.spot(this.K.pos, a, [-1.8, 3.4, -.1]); this.foot('R', .02, this.stay('R')); this.foot('R', .12, { ...F, hop: .9 }); },
  /** Ostatnie lustro: światło zbiera się nad nim. Patrzy w górę i zasłania się bronią, a nogi się pod nim uginają. */
  lustroOslona(T) { if (!this.jest()) return; const P1 = this.K.form === 'P', G = this.baza(), c = this.start('lustroOslona', ['unosi'], T + 1); this.chwyt(c, -3.4); const q = { ...G, p: [0, 8.2, -.4], h: [0, -.08, 0], c: [-.15, -.34, 0], g: [0, -.55, 0], w: [-2.6, P1 ? 14.6 : 15.6, 2.4], b: [-1, .06, .04], m: [-4.2, 1.6, 1], er: [-1, -.1, -.1], el: [1, -.1, -.1] }; this.key(T * .22, plus(G, { p: [0, -.7, 0], c: [0, .25, 0] }), .3); this.key(T * .5, q, .5); this.key(T * .9, plus(q, { p: [0, -1.6, 0], c: [0, .06, 0] }), 0); this.key(T + .5, plus(q, { p: [0, -2.8, .2], c: [.05, .24, .06], w: [0, -1.6, 0] }), 0); this.staje(T * .4, this.K.angle, [-2.6, -.6, -.5], [2.6, .8, .4]); },
  /** Słup światła wgniata go w posadzkę: na kolano i na jedną rękę, a potem powoli podnosi głowę. */
  lustroPada(T) {
    if (!this.jest()) return; const K = this.K, a = K.angle, q = K.form === 'P' ? P.kleka : K.form === 'T' ? KL.sciagniety : Z.kleka, c = this.start('lustroPada', ['kleczy'], T + .4, { frame: a }); this.wolna(c); this.key(.07, plus(q, { p: [0, .4, .2], c: [.1, .12, 0] }), .1); this.key(.16, plus(q, { p: [0, -.6, .2], c: [.1, .20, 0], g: [0, .1, 0] }), 0); this.key(.55, q, 0); this.key(T, plus(q, { p: [0, .9, .2], c: [0, -.18, 0], g: [0, -.4, 0] }), 0);
    this.foot('R', .03, this.stay('R')); this.foot('R', .14, { ...this.spot(K.pos, a, [-1.9, 2.3, -.15]), hop: .7 }); this.foot('L', .02, this.stay('L')); this.foot('L', .16, { ...this.kolano(K.pos, a, 1.7, -3.2), hop: .6 });
  },
  /** Lustra pękły: na jednej nodze zatacza bronią pełne koło, a masa ciągnie go jeszcze kawałek dalej. */
  lustroKrag(D) {
    if (!this.jest()) return; const K = this.K, a = K.angle, G = this.baza(), T3 = K.form !== 'P', c = this.start('lustroKrag', ['krag'], D + .7, { frame: a }); this.wolna(c);
    const koło = (th) => { const q = { p: [.3, G.p[1] + .1, -.4], w: [-6.2, T3 ? 8.0 : 9.0, 1.6], b: [-.96, -.02, .28], hl: [5.6, 9.4, -1.6] }; return { ...q, p: obr(q.p, th), w: obr(q.w, th), b: obr(q.b, th), hl: obr(q.hl, th), h: [th + .25, .05, 0], c: [th, .14, -.12], g: [0, 0, 0], m: [G.m[0], 1.8, 0], er: [-1, 0, -.3], el: [1, 0, -.4] }; };
    this.key(.14, koło(-.6), .2); for (let i = 1; i <= 12; i++) this.key(.14 + (D - .14) * i / 12, koło(-.6 + (Math.PI * 2 + 1.0) * smooth(i / 12)), 0); this.key(D + .4, plus(koło(Math.PI * 2 + .2), { p: [0, -.8, 0], c: [0, .16, 0] }), 0);
    const L = this.stay('L'), piv = L.w.clone(), r0 = this.feet.R.at.clone().sub(piv).setY(0), y0 = this.feet.R.yaw; for (let i = 0; i <= 8; i++) { const u = Math.PI * 2 * smooth(i / 8), t = .16 + (D - .16) * i / 8; this.foot('L', t, { w: piv, yaw: L.yaw + u, up: i % 8 ? .12 : 0 }); this.foot('R', t, { w: r0.clone().applyAxisAngle(V(0, 1, 0), u).add(piv).setY(i % 8 ? 1.4 : .6), yaw: y0 + u, up: i % 8 ? .25 : 0, down: !(i % 8) }); }
  },

  // ---------- Powrót na tron
  /** Ostatni cios: odrzuca go, osuwa się na jedno kolano z prostymi plecami; w chwili zlozy odstawia broń i otwiera dłoń. */
  koniecK(zlozy, T) {
    if (!this.kl()) return; const K = this.K, a = K.angle, at = K.pos; const c = this.start('koniecK', ['kleczy'], T + .3, { frame: a }); this.wolna(c); this.key(.13, KL.cofa, .3); this.key(.30, plus(KL.cofa, { p: [-.1, -.8, -.2], c: [-.15, .18, .06] }), .2); this.key(.70, A.przysiega, .5); this.key(zlozy - .30, plus(A.przysiega, { w: [0, .6, 0], c: [0, -.05, 0] }), 0); this.key(zlozy - .04, A.przysiega, 0); this.key(zlozy + .08, A.przysiega, 0); this.key(zlozy + .55, A.oddaje, .3); this.key(T, plus(A.oddaje, { p: [0, .7, .2], c: [0, -.12, 0], g: [0, -.20, 0] }), 0);
    const L = this.kolano(at, a, 1.7, -3.0); this.foot('L', .04, this.stay('L')); this.foot('L', .26, { ...this.spot(at, a, [2.1, -2.4, .4]), hop: 1 }); this.foot('R', .28, this.stay('R')); this.foot('R', .54, { ...this.spot(at, a, [-1.9, 2.3, -.12]), hop: .8 }); this.foot('L', .50, this.spot(at, a, [2.1, -2.4, .4])); this.foot('L', .72, L); this.foot('L', T - .3, L); this.foot('L', T, { ...this.spot(at, a, [1.7, -1.6, .2]), hop: .5 });
  },
  /** Królewski krok: miednica i barki ledwie się skręcają, ręce wahają się wolno naprzeciw nóg, kark prosty, wzrok przed siebie. */
  standK(dt) {
    const K = this.K, go = smooth((K.move.length() / K.S - .3) / 1.6), q = this.local(K.pose === 'czeka' ? plus(A.idzieK, { g: [0, -.30, 0], c: [0, -.05, 0] }) : A.idzieK), RATE = { p: 5, h: 6, c: 5, g: 4, w: 5, b: 5, m: 5, hl: 5, er: 6, el: 6 }, t = K.G.time;
    for (const k of Object.keys(this.cur)) { const om = RATE[k], e = Math.exp(-om * dt); this.cur[k] = this.cur[k].map((v, j) => { const x = v - q[k][j], m = this.vel[k][j] + om * x; this.vel[k][j] = (this.vel[k][j] - om * m * dt) * e; return q[k][j] + (x + m * dt) * e; }); }
    const [R, L] = K.feet, s = Math.sin(K.angle), c = Math.cos(K.angle), d = clamp(((R.at.x - L.at.x) * s + (R.at.z - L.at.z) * c) / (K.S * 3.2), -1, 1) * go, w = this.waha = (this.waha ?? 0) + (d - (this.waha ?? 0)) * (1 - Math.exp(-7 * dt)), st = K.feet.reduce((n, f) => n + Math.sin(Math.PI * Math.min(1, f.t)), 0) * go; // w: która noga jest z przodu
    this.plus = { p: [K.sway * -.16 * go, st * .22 - .30 * go + Math.sin(t * 1.2) * .03, 0], h: [-w * .10, 0, K.sway * .025], c: [w * .10, Math.sin(t * 1.2) * .012, -K.sway * .02], w: [0, Math.abs(w) * .25, -w * 1.5], hl: [0, Math.abs(w) * .25, w * 1.5] };
  },
  /** Siada: pod błyskiem jest już na siedzisku, a gdy światło gaśnie, opiera plecy, zamyka dłonie na poręczach i unosi brodę. gasnie: kiedy oczy zaczynają gasnąć. */
  siadaK(gasnie) {
    if (!this.kl(true)) return; this.naraz(A.siada0); this.start('siadaK', ['tronB'], 1e3, { air: true }); this.key(.18, plus(A.siada0, { p: [0, -.25, -.2] }), 0); this.key(.72, A.siedzi, .3); this.key(1.05, plus(A.siedzi, { g: [0, -.12, 0], c: [0, -.02, 0] }), 0); this.key(gasnie, plus(A.siedzi, { g: [0, -.12, 0], c: [0, -.02, 0] }), 0); this.key(gasnie + 1.7, plus(A.siedzi, { g: [0, .20, 0], c: [0, .03, 0] }), 0);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const l = [x * 1.6, .6 + .06 / this.S, s === 'R' ? 3.0 : 2.6]; this.feet[s].k = [{ t: 0, l, up: 0, pal: 0, down: false, obrot: x * .15 }]; }
  },
};
