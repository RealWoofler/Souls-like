/**
 * Taniec Dyrygenta, część druga: cień z lustra, wielki finał, super atak, zakończenie i zmiany aktów (rozszerza klasę z dyrygent_taniec.js).
 * W finale dłonie ciągną go od ciosu do ciosu, a on walczy z nićmi. W super ataku za nici pociąga mag. W zakończeniu nici już nie ma: zostaje sam ciężar.
 * Super atak i zakończenie mają własny zegar (`zegar`), bo licznik uderzeń w tych scenach staje albo się cofa.
 */
import { Taniec, P, N, KROK, NIC, CIOS, SIDES, CH, mixPose, lot, V, smooth, clamp, lerp } from './dyrygent_taniec.js?v=9235cfbd';
import { KORONA, DLON, LOKIEC, BARK, KOLANO } from './dyrygent_nici.js?v=9235cfbd';

Object.assign(P, {
  // finał: nić porywa jedną dłoń, a on wisi za nią i wolną ręką szuka oparcia
  fnR: { p: [-1.6, 7.6, -.8], h: [-.50, -.10, .22], c: [-1.0, -.34, .52], g: [0, .30, .38], hr: [-6.4, 18.0, -.8], b: [-.42, -.50, .75], hl: [3.2, 9.4, 5.4], er: [-1, .1, .1] },
  fnL: { p: [1.6, 7.6, -.8], h: [.60, -.10, -.22], c: [1.15, -.34, -.50], g: [0, .30, -.38], hr: [-3.8, 8.0, 5.4], b: [-.55, -.35, .75], hl: [6.6, 18.0, -.8], el: [1, .1, .1] },
  // zapiera się: nić dalej trzyma dłoń w górze, a on wbija się nogami w deski i ciągnie w przeciwną stronę
  opR: { p: [1.2, 4.9, .9], h: [.30, .30, -.16], c: [.60, .56, -.46], g: [0, -.30, -.25], hr: [-5.6, 15.6, -1.2], b: [-.60, .72, -.32], hl: [4.6, 6.4, 5.2], er: [-1, .1, .1] },
  opL: { p: [-1.2, 4.9, .9], h: [.05, .30, .16], c: [.10, .56, .46], g: [0, -.30, .25], hr: [-5.0, 6.4, 5.0], b: [-.62, -.10, .78], hl: [5.8, 15.8, -1.0], el: [1, .1, .1] },
  // siódmy cios: wisi na obu nadgarstkach i koronie
  fnK: { p: [0, 8.9, -.5], h: [.10, -.20, 0], c: [.05, -.52, .04], g: [0, -.30, .10], hr: [-5.4, 18.2, -1.0], b: [-.55, .45, -.70], hl: [5.6, 18.4, -1.0], er: [-1, .1, .1], el: [1, .1, .1] },
  // super atak: wyrywana batuta, puste dłonie i nici w ręku maga
  suB: { p: [.4, 5.4, -1.7], h: [-.30, -.12, 0], c: [-.50, -.34, .10], g: [0, .10, .05], hr: [-2.4, 12.4, 9.6], b: [0, .05, 1], hl: [.2, 11.6, 8.4], el: [.9, .1, -.1] },
  suC: { p: [0, 5.3, 2.8], h: [.20, .55, 0], c: [.35, .92, -.10], g: [0, -.55, 0], hr: [-3.0, 10.6, 11.2], b: [-.3, .1, 1], hl: [5.8, 6.6, 3.0] },
  suD: { p: [.2, 6.6, -.4], h: [.15, .06, 0], c: [.30, .10, .05], g: [0, .42, -.10], hr: [-2.8, 11.6, 5.6], b: [-.4, .6, .7], hl: [4.8, 7.8, 2.8] },
  suH: { p: [0, 7.2, .5], h: [0, .02, 0], c: [0, -.06, 0], g: [0, -.05, 0], hr: [-6.0, 14.4, 3.4], b: [-.5, .7, .5], hl: [6.0, 14.4, 3.4], er: [-1, -.1, -.2], el: [1, -.1, -.2] },
  suO: { p: [0, 5.4, -1.4], h: [0, .16, 0], c: [0, .34, 0], g: [0, -.30, 0], hr: [-3.2, 9.4, 4.0], b: [-.3, .6, .7], hl: [3.2, 9.4, 4.0], er: [-1, .1, -.3], el: [1, .1, -.3] },
  suX: { p: [-.9, 5.9, -.6], h: [-.40, -.08, .16], c: [-1.10, -.26, .56], g: [0, .10, .40], hr: [-8.0, 13.4, -2.6], b: [-.9, .3, -.3], hl: [2.0, 15.8, 5.4], el: [.8, .5, .3] },
  suY: { p: [.9, 5.9, -.6], h: [.40, -.08, -.16], c: [1.10, -.26, -.56], g: [0, .10, -.40], hr: [-2.0, 15.8, 5.4], b: [-.3, .8, .5], hl: [8.0, 13.4, -2.6], er: [-.8, .5, .3] },
  suW: { p: [0, 5.6, -2.8], h: [0, .10, 0], c: [.05, .82, 0], g: [0, .30, 0], hr: [-4.4, 10.2, 9.2], b: [-.3, .1, 1], hl: [4.6, 10.8, 9.0] },
  suK: { p: [0, 3.5, .2], h: [0, .36, 0], c: [.05, 1.02, 0], g: [0, .30, .06], hr: [-6.0, 3.2, 3.8], b: [-.6, -.1, .8], hl: [6.0, 3.0, 3.8], er: [-1, .3, -.1], el: [1, .3, -.1] },
  suE: { p: [0, 6.3, -1.0], h: [0, -.26, 0], c: [.10, -.72, .10], g: [0, -.34, .14], hr: [-3.3, 17.2, 1.2], b: [-.3, .9, .2], hl: [3.3, 17.2, 1.2], er: [-1, .3, .3], el: [1, .3, .3] },
  suF: { p: [0, 4.7, .2], h: [0, .06, 0], c: [0, -.26, 0], g: [0, -.40, 0], hr: [-6.4, 16.8, .8], b: [-.5, .8, .2], hl: [6.4, 16.8, .8], er: [-1, .1, .1], el: [1, .1, .1] },
  suZ: { p: [0, 7.0, -2.0], h: [0, -.34, 0], c: [-.15, -.92, .08], g: [0, .10, .12], hr: [-7.8, 14.6, -.6], b: [-.9, .3, .2], hl: [7.8, 14.6, -.6] },
  // zakończenie: bez nici
  knZ: { p: [0, 6.4, -1.4], h: [0, -.34, 0], c: [.12, -.80, .14], g: [0, .30, .15], hr: [-5.4, 14.6, 4.4], b: [-.6, .4, .7], hl: [5.8, 15.4, 3.6] },
  knG: { p: [0, 6.9, -.2], h: [0, .10, 0], c: [.06, .24, .06], g: [0, .16, .05], hr: [-3.6, 8.0, 3.4], b: [-.4, .1, .9], hl: [3.9, 7.6, 3.2] },
  knU: { p: [0, 7.7, 0], h: [0, -.06, 0], c: [.03, -.18, 0], g: [0, -.12, 0], hr: [-5.4, 16.2, 2.4], b: [-.4, .9, .2], hl: [5.4, 16.2, 2.4] },
  knD: { p: [0, 6.4, .6], h: [0, .16, 0], c: [0, .34, 0], g: [0, -.20, 0], hr: [-3.6, 9.4, 6.4], b: [-.2, .1, 1], hl: [3.6, 9.4, 6.4] },
  lnA: { p: [0, 5.9, 1.9], h: [0, .34, 0], c: [.08, .46, -.06], g: [0, -.45, 0], hr: [-7.6, 12.2, -4.0], b: [-.9, .1, -.3], hl: [7.6, 12.6, -4.0], er: [-.8, -.2, -.6], el: [.8, -.2, -.6] },
  lnB: { p: [0, 4.6, 1.2], h: [0, .24, .06], c: [-.20, .30, .16], g: [0, -.55, .10], hr: [-7.8, 13.0, -3.0], b: [-.9, .1, -.3], hl: [7.6, 11.8, -3.6], er: [-.8, -.2, -.6], el: [.8, -.2, -.6] },
  lnC: { p: [0, 7.6, 0], h: [0, -.10, 0], c: [.05, -.34, .04], g: [0, .22, .10], hr: [-7.4, 14.6, -1.8], b: [-.9, .3, -.2], hl: [7.4, 14.6, -1.8] },
  lnR: { p: [-.8, 7.4, .4], h: [.30, .24, .20], c: [-.70, .20, .46], g: [0, -.20, .30], hr: [-6.2, 16.6, 1.6], b: [-.6, .7, .3], hl: [5.0, 9.6, 5.0] },
  lnL: { p: [.8, 7.4, .4], h: [-.30, .24, -.20], c: [.80, .20, -.46], g: [0, -.20, -.30], hr: [-5.0, 9.6, 5.0], b: [-.6, .1, .8], hl: [6.2, 16.6, 1.6] },
  lnZ: { p: [0, 7.4, 0], h: [0, .10, 0], c: [.05, .20, .05], g: [0, .62, .12], hr: [-6.6, 13.2, -.8], b: [-.9, -.2, .1], hl: [6.6, 13.0, -.8] },
  // bezwładny ciężar: kolana, pierś, a na końcu tylko głowa przetacza się twarzą do góry
  cz1: { p: [0, 4.2, -.4], h: [0, .06, 0], c: [.06, .10, .08], g: [0, .30, .16], hr: [-6.2, 13.0, 1.8], b: [-.8, .2, .5], hl: [6.0, 12.2, 1.8] },
  cz2: { p: [.1, 3.9, -.8], h: [.04, .42, -.02], c: [.16, 1.30, -.08], g: [0, .42, .10], hr: [-4.4, 1.2, 5.4], b: [-.5, -.1, .9], hl: [4.8, 1.0, 5.0], er: [-1, .1, -.3], el: [1, .1, -.3] },
  cz3: { p: [.5, 3.7, -1.0], h: [.10, .34, -.10], c: [.42, 1.06, -.34], g: [.10, -.66, -.34], hr: [-4.0, 1.4, 5.2], b: [-.5, -.1, .9], hl: [6.4, .9, 3.6], er: [-1, .1, -.3], el: [1, .1, -.3] },
});
Object.assign(N, {
  suB: [[-2.4, .6, 4.0, -.1, 0], [2.6, .6, -2.6, .7, 0]], suC: [[-1.6, .8, 6.0, 0, -.1], [2.2, 1.4, -4.4, .3, .9]], suH: [[-2.0, .7, .8, -.2, .2], [2.0, .7, -.8, .4, .2]], suT: [[-1.6, .9, .2, -.1, .6], [1.6, .9, -.9, .2, .6]],
  suX: [[-3.4, .6, -.8, -.6, 0], [1.2, 2.6, 2.6, .2, -.3]], suY: [[-1.2, 2.6, 2.6, -.2, -.3], [3.4, .6, -.8, .6, 0]], suW: [[-2.0, .8, 4.2, -.1, -.35], [2.2, .8, 3.2, .2, -.35]], suK: [[-3.0, .6, .8, -.6, 0], [3.0, .6, .2, .6, 0]], suE: [[-1.8, .6, 1.8, -.2, 0], [1.8, .6, -.6, .3, .1]], suZ: [[-2.0, 2.8, 3.8, -.1, -.6], [2.2, 1.6, 4.6, .1, -.6]],
  knZ: [[-1.5, 1.6, 4.0, 0, -.5], [1.9, 2.4, 2.4, .1, -.3]], knG: [[-1.8, .6, .8, -.3, 0], [1.8, .6, -.8, .4, 0]],
  lnA: [[-2.2, .6, -2.6, -.2, .1], [2.2, .6, 3.0, .1, 0]], lnB: [[-4.6, .6, -1.6, -.6, .2], [4.6, .6, .6, .6, 0]], lnC: [[-1.6, -.4, -.8, -.1, 1.0], [1.4, -.8, -1.6, .1, 1.1]], lnR: [[-1.2, 1.2, -4.4, 0, 1.2], [1.8, 2.6, 2.4, .1, .4]], lnL: [[-1.8, 2.6, 2.4, -.1, .4], [1.2, 1.2, -4.4, 0, 1.2]],
  wir: [[-.5, 1.7, .3, -.1, .75], [.5, 1.7, -.3, .1, .75]], wirU: [[-.4, .6, -.3, 0, 1.2], [.5, .1, -.8, 0, 1.25]],
});
/** Zegar scen bez rytmu: tyle „uderzeń” ma sekunda. */
const TIK = 2.8;
/** Dokąd biegną dłonie przy dyrygowaniu: na trzy (w dół, na zewnątrz, w górę) i w marszu na dwa. */
const TAKT = { 3: [[-3.6, 9.0, 6.4], [-8.0, 12.2, 3.0], [-4.4, 17.4, 2.2]], 4: [[-3.8, 9.2, 6.4], [-5.4, 17.4, 1.6]] };
const mirror = (v) => [-v[0], v[1], v[2]];

Object.assign(Taniec.prototype, {
  // ---------- wspólne
  /** Od tej chwili plan jest pusty, a ciało rusza z tego, co ma i jak szybko się poruszało. */
  odTeraz(b = this.b) { for (const k of CH) { const T = this.tory[k]; T.k = [{ t: b - .06, v: T.at(b - .06) }, { t: b, v: T.at(b) }]; } if (this.nogi) for (const s of SIDES) { const T = this.nogi[s]; if (T.k.length) T.k = [{ t: b - .06, v: T.at(b - .06) }, { t: b, v: T.at(b) }]; } this.nici.od(b); this.opor = []; },
  obie(t, ...l) { for (const [i, k] of l) for (const s of SIDES) this.nici.ciag(t, s, i, k); },
  /** Drżenie z wysiłku od a do e, z siłą k. */
  drzenie(a, e, k = 1) { this.opor.push([a, e, k]); },
  /** Przejmuje ciało z tańca T: ta sama poza i prędkość, a dopiero potem własny ruch (cień odrywa się od niego). lustro: stoi po drugiej stronie areny. */
  przejmij(T, lustro = true) {
    this.clear(); if (!T.on || !this.on) return; this.src = 'przejete'; const O = T.out; this.out = O ? { x: [...O.x], v: [...O.v], q: O.q.map((q) => q.clone()), w: O.w.map((w) => w.clone()) } : null; this.n = this.n0 = this.n1 = this.out ? 1 : 0; this.nt = 1; this.rel = T.rel; const m = lustro ? -1 : 1, B = T.o.mesh.position, w = T.o.yaw, c = Math.cos(w), n = Math.sin(w);
    for (const s of SIDES) { const f = this.feet[s], g = T.feet[s]; const j = 27 + SIDES.indexOf(s) * 6; if (O) { const [x, y, z, yaw, up] = O.x.slice(j); f.at.set(B.x + (c * x + n * z) * .42, 0, B.z + (-n * x + c * z) * .42); f.yaw = w + yaw; f.y = y + (B.y + T.o.rig.position.y) / .42; f.up = f.upNow = up; } else { f.at.copy(g.at); f.yaw = g.yaw; f.y = g.y; f.up = g.up; f.upNow = g.upNow; } f.at.multiplyScalar(m); if (lustro) f.yaw += Math.PI; f.plan = []; f.fly = false; f.skid = null; }
  },
  /** Przestawiony z miejsca p0 (obrót a0) do p1 (a1): stopy przenoszą się razem z nim. */
  przestaw(p0, a0, p1, a1) { const d = a1 - a0, c = Math.cos(d), n = Math.sin(d); for (const s of SIDES) { const f = this.feet[s], x = f.at.x - p0.x, z = f.at.z - p0.z; f.at.set(p1.x + c * x + n * z, 0, p1.z - n * x + c * z); f.yaw += d; f.plan = []; f.fly = false; } },

  /** Dyrygowanie: dłonie kreślą takt, spadają na uderzenie i odbijają się, a za nimi idą barki. */
  takt(b, q) {
    const l = TAKT[this.o.meter === 4 ? 4 : 3], n = l.length, i = Math.floor(b), u = b - i, at = (x) => l[((x % n) + n) % n], hand = (v) => { const j = Math.floor(v), w = v - j, k = w * w * (1.6 - .6 * w), A = at(j), B = at(j + 1); return A.map((a, m) => lerp(a, B[m], k) + (m === 1 ? 2.0 * Math.sin(Math.PI * w) * (1 - w) : 0)); };
    const R = hand(b), L = mirror(hand(b - .10)), G = P.garda, x = (R[0] + 5.6) * .10, y = (R[1] - 12.6) * .035, C = { p: [-.05 - x * .6, 7.3 + y * 5, 0], h: [0, -y * .5, x * .15], c: [x * .7, .04 - y * 1.6, x * .35], g: [0, -.06, -.12 * x] }; Object.assign(q, { ...C, hr: R, hl: L, b: [-.35 + x * .5, .45 + y * 2.2, .75 - y], er: [-1, -.35, -.2], el: [1, -.35, -.2] });
    const o = this.local(q); for (const k of CH) q[k] = [...o[k]]; q.p[1] -= .5 * Math.max(0, 1 - u * 3) ** 2; return G;
  },
  /** Klęka pod ciężarem i wstaje dopiero na końcu: zmiana aktu. */
  uklek(e) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = []; this.begin(b); this.trwa = 'klek'; this.opor = []; this.wolno(b + .12); n.luz(b, .6, 1); this.pose(b + .12, 'ogZ', .3); this.pose(b + .5, 'ogK', .8); this.noga(b, 'ogZ'); this.noga(b + .12, 'ogZ'); this.noga(b + .46, 'ogK'); this.pose(b + .75, { ...P.ogK, p: [0, 4.0, -.2], c: [.08, 1.18, .05] }, .8); n.wiotkie(b + .3, e - .85, .8);
    this.pose(e - .85, 'ogW', .4); this.noga(e - .8, 'ogK'); this.pose(e - .5, 'og2', .4, NIC); this.noga(e - .5, 'og2'); n.ciag(e - .55, 'L', DLON, 1); n.ciag(e - .5, 'R', DLON, 1); this.obie(e - .45, [KORONA, 1], [BARK, .6]); this.pose(e - .1, 'ukA', .3); this.noga(e - .1, 'ogZ'); this.pose(e + .5, 'garda', .3);
  },
  /** Cięcie w miejscu na uderzenie T (k: sko, bek, gor). */
  tnij(T, k, dalej = false) {
    if (!this.on) return; const b = this.b, n = this.nici; this.T = [T]; this.begin(b, dalej); this.trwa = 'scena'; this.opor = []; const A = this.local(P[k + 'A']); this.key(Math.max(b + .22, T - .62), A, .8, NIC); this.pose(T - .26, k + 'C', .7); this.nic(k, Math.max(b + .1, T - .7), T, 1);
    this.key(T - .13, this.local({ ...P[k + 'L'], hr: undefined }), 0, null, ['p', 'h', 'c', 'g']); this.key(T - .05, this.local({ ...P[k + 'L'], ...P[k + 'M'] }), 0, null, ['hr', 'b', 'er']); this.pose(T, k + 'B', 0, CIOS); this.pose(T + .07, k + 'F'); this.pose(T + .3, k + 'F', .2); this.pose(T + .62, k + 'S', .7); this.pose(T + 1.1, 'garda', .5); this.koniec = T + 1;
  },
  /** Krótki ukłon między cięciami a wirowaniem (akt trzeci). */
  dyg(e) { if (!this.on) return; const b = this.b, D = e - b, n = this.nici; this.T = []; this.begin(b, true); this.trwa = 'uklon'; this.pose(b + D * .28, 'ukB', .5); n.luz(b + D * .2, D * .5, .9); this.pose(b + D * .6, 'ukC', .4); this.pose(b + D * .72, 'ukC', .2); this.pose(e, 'ukA', .2, NIC); this.obie(e - .2, [KORONA, 1], [DLON, 1]); },
  /** Akt trzeci: nici kręcą nim coraz szybciej i unoszą, w T upuszczają go z batutą w dół. */
  wir(T) {
    if (!this.on) return; const b = this.b, n = this.nici, e = T - .6; this.T = [T]; this.begin(b, true); this.trwa = 'wir'; this.opor = []; this.wolno(b + .2); this.pose(b + .4, 'pirW', .4); this.noga(b, 'ogZ'); this.noga(b + .2, 'ogZ'); this.noga(b + .7, 'wir'); this.pose(b + 1.2, 'pirO', .4); this.noga(b + 3, 'wir');
    for (let t = Math.ceil(b) + 1, i = 0; t < e - .5; t++, i++) { const k = (t - b) / (e - b); this.pose(t, mixPose({ ...P.pirO, c: [i % 2 ? .25 : -.35, .02, i % 2 ? -.24 : .34] }, P.pirZ, smooth(k * 1.15)), .3); this.obie(t - .1, [DLON, .6 + .5 * k], [KORONA, .5 + .5 * k]); } this.pose(e - .2, 'pirZ', .2); this.noga(e - .1, 'wirU');
    this.pose(T - .28, 'gorC', .3); this.noga(T - .2, 'psgorA'); n.luz(T - .4, .4, 1); this.pose(T, 'gorB', 0, CIOS); this.noga(T, 'ogZ'); this.lad = [{ t: T, to: 1e9, krok: 'lad' }]; this.pose(T + .09, 'gorF'); this.pose(T + .45, 'gorF', .2); this.pose(T + 1.0, 'garda', .5);
  },

  // ---------- cień
  /** Skok z batutą w dół: odbija się w T - lot, a w T wbija się w środek koła. */
  spadaj(T, lotu) {
    if (!this.on) return; const b = this.b, w = Math.max(b, T - lotu), n = this.nici; this.T = [T]; this.begin(b); this.trwa = 'skok'; this.zlot = false; this.szer = 0; this.opor = []; this.pose(Math.max(b + .22, w - .06), 'skkW', .2); this.pose(w + .16, 'skkT', 0, NIC); this.obie(w + .05, [DLON, 1], [KORONA, .8]); this.pose(w + .55, 'skkU', .3); this.pose(T - .7, 'skkU', .3); this.pose(T - .34, 'skkD', .3);
    this.pose(T, 'skkB', 0, CIOS); this.pose(T + .07, 'skkF'); this.pose(T + .3, 'skkF', .2); this.obie(T + .5, [KORONA, 1]); this.pose(T + .66, mixPose(P.skkF, P.salut, .5), .5); this.pose(T + 1.05, 'garda', .3); this.koniec = T + 1.1; this.dokad = T + 1.05;
  },
  /** Sus od b0 do b1, ląduje w `to`. */
  przeskok(b0, b1, to) { if (!this.on) return; const b = this.b, m = (b0 + b1) / 2, n = this.nici; this.T = []; this.begin(b, true); this.trwa = 'skok'; this.zlot = false; this.szer = 0; this.cel = to.clone(); this.pose(b0 - .04, 'kucL', .3); this.obie(b0 + .05, [DLON, 1], [KORONA, .8]); this.pose(b0 + (b1 - b0) * .3, lot(-.4, .8), .3); this.pose(m + (b1 - b0) * .15, lot(-.3, .6), .2); this.pose(b1, 'kucL', 0); n.luz(b1, .6, .8); this.pose(b1 + .14, 'kucL', .2); this.pose(b1 + .7, 'garda', .4); this.dokad = b1 + .7; },
  /** Bez skoku w powietrzu: spada i ląduje na ugiętych nogach. */
  opada() { if (!this.on) return; const b = this.b; this.T = []; this.begin(b, true); this.zlot = true; this.szer = 0; this.cel = null; this.pose(b + .4, 'kucL', .2); this.pose(b + 1.6, 'garda', .5); this.trwa = 'skok'; },
  /** Odbity: nogi mu się uginają, wisi na kolanach i na koniec D jednym szarpnięciem wstaje. */
  pada(D) {
    if (!this.on) return; const n = this.nici, b = this.b, e = b + D; this.T = []; n.l = []; this.begin(b); for (const k of CH) this.tory[k].k = []; this.trwa = 'oglusz'; this.opor = []; this.wolno(-99); for (const s of SIDES) this.feet[s].stoi = [];
    this.pose(b, 'ogZ'); this.pose(b + .16, 'ogZ', .2); this.pose(b + .55, 'ogS', .8); this.pose(b + .95, 'ogK', .8); this.pose(b + 1.25, { ...P.ogK, p: [0, 4.0, -.2], c: [.08, 1.18, .05] }, 1); this.noga(b, 'ogZ'); this.noga(b + .3, 'ogZ'); this.noga(b + .92, 'ogK'); n.wiotkie(b + .2, e - 1.35, 1); this.pose(b + D * .45, 'ogW', .5); this.pose(e - 1.4, 'ogK', .3); this.noga(e - 1.35, 'ogK');
    this.pose(e - .9, 'og2', .5, NIC); this.noga(e - .9, 'og2'); n.ciag(e - .95, 'L', DLON, 1); n.ciag(e - .9, 'L', BARK, .6); this.obie(e - .7, [KORONA, 1]); this.pose(e - .4, mixPose(P.ukA, P.garda, .3), .3); this.noga(e - .4, 'ogZ'); this.pose(e, 'garda', .2); this.noga(e, [KROK.garda.R, KROK.garda.L].map(([x, z, y]) => [x, .6, z, y, 0]));
  },

  // ---------- wielki finał
  /** Zamach ciosu i w finale: nić porywa go z miejsca, on się zapiera, a ona i tak wyrywa mu rękę do ciosu. l.h0, l.D: od kiedy i jak długo leci na miejsce. */
  finalZamach(i, l, A, C, k, t, next) {
    const g = this.moc ?? .5, h0 = l.h0, D = l.D, d = l.from.clone().sub(l.was).setY(0), len = d.length(), far = Math.min(1, len * .16), n = this.nici, prawa = (i + (this.strona ?? 0)) % 2 === 0, s = prawa ? 'R' : 'L', fn = P[prawa ? 'fnR' : 'fnL'], op = P[prawa ? 'opR' : 'opL'], room = t - .36 - (h0 + D); if (len > .1) d.divideScalar(len); const tx = d.x * Math.cos(l.a) - d.z * Math.sin(l.a), tz = d.x * Math.sin(l.a) + d.z * Math.cos(l.a);
    if (i) for (const c of CH) { const K = this.tory[c].k; while (K.length > 2 && K.at(-1).t > h0 + .06) K.pop(); } /* nić zrywa go, zanim zdąży wrócić do garda */ const J = mixPose(mixPose(P[k + 'A'], lot(tx, tz), .35 + .65 * far), fn, .40 + .40 * g); n.ciag(h0 + .02, s, DLON, 1 + .3 * g); n.ciag(h0 + .06, s, BARK, .7); n.ciag(h0 + .06, prawa ? 'L' : 'R', KOLANO, .8); n.ciag(h0 + .1, s, KORONA, .7 + .4 * g);
    if (room > .5) {
      const w = h0 + D; this.pose(h0 + Math.min(.42, D * .55), J, .3, NIC); if (room > .9) this.pose(w + Math.min(.1, room * .15), mixPose(P[k + 'A'], op, .45 + .45 * g), .3); const z = t - .72; if (z > w + .3) { this.pose(z - .06, mixPose(P[k + 'A'], op, .55 + .45 * g), .2); n.trzymaj(w - .1, z, s, DLON, .35 + .3 * g); this.drzenie(w, z, .5 + .5 * g); }
      this.key(Math.max(w + .22, t - .54), A, .6, NIC); this.key(t - .32, C, .7); this.nic(k, Math.max(w + .15, t - .62), t, next, 1 + .2 * g);
    } else { this.pose(h0 + Math.max(.2, D * .5), J, .2, NIC); this.key(t - .30, C, .4); this.nic(k, t - .42, t, next, 1 + .2 * g); }
    this.tor0 = this.T; if (len > 2.5) this.leap(h0, D, d, l, k === 'gor' ? 'gor' : k, tx); else { const w = this.stance(l, k), e = Math.min(h0 + D, t - .4); this.step('R', h0, h0 + (e - h0) * .55, w.R, null, 1.4); this.step('L', h0 + (e - h0) * .5, e, w.L, null, 1.4); } 
  },
  /** Siódmy cios: dłonie wyrywają go sobie nawzajem, wieszają za obie ręce i ciskają nim w gracza na uderzenie T; rzuca się od T - go. */
  siodmy(T, go) {
    if (!this.on) return; const n = this.nici, b = this.b, g = T - go; this.T = [T]; this.begin(b, true); this.trwa = 'siodmy'; this.opor = []; this.wolno(b + .1); this.noga(b, 'ogZ'); this.noga(b + .12, 'whC'); this.pose(b + .28, 'fnR', .2, NIC); n.ciag(b + .1, 'R', DLON, 1.3); n.ciag(b + .14, 'R', BARK, .7); this.noga(b + .34, 'lnR');
    this.pose(b + .66, 'fnL', .2, NIC); n.ciag(b + .52, 'L', DLON, 1.3); n.ciag(b + .56, 'L', BARK, .7); this.noga(b + .68, 'lnL'); const w = g - .42; this.pose(w, 'fnK', .2, NIC); this.obie(w - .06, [DLON, 1.3], [KORONA, 1.2]); this.noga(w, 'suT'); this.pose(g - .06, { ...P.fnK, p: [0, 9.1, -.8], c: [.05, -.62, .04] }, .1); for (const s of SIDES) { n.trzymaj(w - .2, g, s, DLON, .7); n.trzymaj(w - .2, g, s, KORONA, .6); } this.drzenie(w - .1, g + .05, 1.4); this.noga(g - .02, 'suT');
    this.pose(g + .17, 'gorC', .2); n.luz(g, .3, 1); this.noga(g + .16, 'psgorA'); this.key(T - .13, this.local({ ...P.gorL, hr: P.gorM.hr, b: P.gorM.b, hl: P.gorC.hl }), 0); this.pose(T, 'gorB', 0, CIOS); this.noga(T - .05, 'szBR'); this.noga(T + .02, 'ogZ'); this.obie(T - .06, [DLON, 1.4]); this.lad = [{ t: T + .01, to: 1e9, krok: 'gor' }];
    this.pose(T + .08, 'gorF'); this.pose(T + .4, 'gorF', .2); this.pose(T + 1.0, 'garda', .5); this.koniec = T + .8;
  },

  // ---------- super atak: za nici pociąga mag
  sam(name, t = 0) { this.samo = name; this.zegar = t; this.T = []; this.nici.clear(); this.opor = []; this.napiecie = null; this.begin(t); this.wolno(-99); for (const s of SIDES) this.feet[s].stoi = []; },
  /** Koniec własnego zegara: dalej prowadzi licznik uderzeń. */
  wolny() { if (!this.samo) return; this.samo = null; this.zegar = null; this.nici.clear(); this.opor = []; this.napiecie = null; },
  /** Złota nić łapie batutę (.12 s), on trzyma ją oburącz, w .32 s traci ją i leci za nią, patrzy na pustą dłoń, a potem mag podnosi go za nici. */
  wyrwij() {
    if (!this.on) return; const n = this.nici, k = (s) => s * TIK; this.sam('super'); this.noga(0, 'suH'); this.pose(k(.06), 'salut', .2); this.noga(k(.08), 'suH'); this.pose(k(.20), 'suB', .2); this.noga(k(.18), 'suB'); this.pose(k(.31), { ...P.suB, p: [.4, 5.0, -1.2], c: [-.45, -.18, .06], hr: [-2.2, 12.6, 10.8], hl: [.4, 11.8, 9.8] }, 0); this.drzenie(k(.16), k(.32), 1.2); n.ciag(k(.16), 'R', DLON, 1); this.noga(k(.32), 'suB');
    this.pose(k(.44), 'suC', .2); this.noga(k(.44), 'suC'); this.pose(k(.54), 'suC', .2); this.noga(k(.52), 'suC'); this.pose(k(.72), 'suD', .4); this.noga(k(.70), 'suH'); this.pose(k(.82), { ...P.suD, g: [0, .30, .10] }, .2); this.pose(k(1.02), 'suH', .2, NIC); this.obie(k(.90), [DLON, 1.2], [BARK, .7], [KORONA, 1]); this.noga(k(1), 'suH');
  },
  /** Kolejne uderzenie figury trwa D sekund: mag prowadzi rękę i nici się napinają. kontra: tym razem to on szarpie. */
  prowadz(i, D, kontra) {
    if (!this.on || this.samo !== 'super') return; const b = this.b, e = b + D * .85 * TIK, n = this.nici, q = i % 2 ? -1 : 1, s = q > 0 ? 'R' : 'L', from = Math.max(b, this.zajety ?? 0); this.nici.od(b); this.opor = this.opor.filter((x) => x[1] < b);
    if (kontra) { this.odTeraz(); const z = b + D * .5 * TIK; this.pose(b + .55, 'suO', .3); this.noga(b + .4, 'suH'); this.noga(b + .6, 'suB'); this.drzenie(b + .2, b + .8, 1); this.pose(z - .1, 'pchA', .3); this.pose(z + .08, 'pchC', .2); this.noga(z, 'suB'); this.pose(e - .28, { ...P.pchL, ...P.pchM, p: P.pchL.p }, 0); this.pose(e, 'pchB', 0, CIOS); this.noga(e - .1, 'smB'); this.pose(e + .12, 'pchF'); this.pose(e + .4, 'pchF'); this.noga(e + .3, 'smB'); return; }
    if (e - from < .5) return; const w = Math.max(from + .1, e - 1.05); this.odTeraz(); this.pose(w, { ...P.suH, p: [-.7 * q, 6.7, -.3], c: [-.22 * q, .08, .22 * q], g: [0, -.10, .18 * q] }, .4); this.noga(w, 'suH'); this.drzenie(w - .2, e, .6); n.trzymaj(w - .1, e, s, DLON, .6);
    this.pose(e - .1, { ...P.suH, p: [.4 * q, 7.9, .9], h: [0, -.06, 0], c: [.20 * q, -.24, -.16 * q], g: [0, -.16, -.10 * q], hr: [-5.6, q > 0 ? 17.4 : 15.6, 4.2], hl: [5.6, q > 0 ? 15.6 : 17.4, 4.2] }, .2, NIC); this.obie(e - .35, [DLON, 1.1], [KORONA, .8]); n.ciag(e - .3, s, BARK, .7); this.noga(e - .1, 'suT'); this.pose(e + .3, { ...P.suH, p: [.3 * q, 7.6, .6], c: [.10 * q, -.16, -.08 * q] }, .3); this.noga(e + .2, 'suT');
  },
  /** Sekcja zagrała w niego: cello, organy, beben, chor albo odbita kontra. q: 1 słabo, 2 mocno, 0: pudło, więc na chwilę odzyskuje ręce. */
  oberwij(sekcja, i, q) {
    if (!this.on || this.samo !== 'super') return; const b = this.b, n = this.nici, m = q === 1 ? .72 : 1; this.odTeraz(); const K = (x) => mixPose(P.suH, P[x], m), wstan = (t) => { this.pose(t, 'suH', .4, NIC); this.obie(t - .3, [DLON, 1.1], [KORONA, .9]); this.noga(t, 'suH'); this.zajety = t; };
    if (!q) { this.pose(b + .3, 'suO', .2); this.noga(b + .3, 'suB'); this.pose(b + .8, { ...P.suO, p: [0, 5.8, -1.0], g: [0, -.40, 0] }, .3); wstan(b + 1.5); return; }
    if (sekcja === 'cello') { const x = i ? 'suY' : 'suX'; this.pose(b + .13, K(x)); this.noga(b + .14, x); this.pose(b + .45, { ...K(x), p: [i ? 1.2 : -1.2, 5.2, -.9] }, .3); this.noga(b + .45, x); n.luz(b + .4, .5, .6); wstan(b + 1.35); }
    else if (sekcja === 'organy') { this.pose(b + .16, K('suW')); this.noga(b + .16, 'suW'); this.pose(b + .75, { ...K('suW'), p: [0, 5.2, -2.4], c: [.05, .66, .08] }, .3); this.noga(b + .8, 'suW'); wstan(b + 1.6); }
    else if (sekcja === 'beben') { this.pose(b + .12, K('suK')); this.noga(b + .10, 'suK'); this.pose(b + .28, { ...K('suK'), p: [0, 3.1, .2], c: [.05, 1.12, 0] }); this.pose(b + .55, { ...K('suK'), p: [0, 3.6, .2] }, .2); this.noga(b + .7, 'suK'); wstan(b + 1.4); }
    else if (sekcja === 'chor') { this.pose(b + .15, K('suE')); this.noga(b + .15, 'suE'); this.pose(b + .7, { ...K('suE'), c: [-.08, -.80, -.12], g: [0, -.30, -.16] }, .2); this.drzenie(b + .1, b + .8, 1.4); this.noga(b + .8, 'suE'); wstan(b + 1.4); }
    else { this.pose(b + .14, 'suZ'); this.noga(b + .14, 'suZ'); this.pose(b + .55, 'suK', .4); this.noga(b + .5, 'suK'); this.zajety = b + .9; }
  },
  /** Fermata: klęczy, a mag trzyma go za obie ręce. `sila` 0..1 rośnie z przytrzymaniem. */
  trzymany(D) { if (!this.on || this.samo !== 'super') return; const b = this.b, e = b + D * TIK, n = this.nici; this.odTeraz(); this.pose(b + .4, 'suK', .3); this.noga(b + .4, 'suK'); this.pose(b + 1.1, 'suF', .5, NIC); this.obie(b + .8, [DLON, 1.2], [BARK, .7]); this.noga(b + .7, 'suK'); this.noga(b + 1.1, 'ogP'); this.pose(e, { ...P.suF, p: [0, 5.6, .3], c: [0, -.40, 0], g: [0, -.50, 0], hr: [-6.0, 18.0, .4], hl: [6.0, 18.0, .4] }, .1); for (const s of SIDES) n.trzymaj(b + .8, e + 9, s, DLON, .6); this.sila = .2; this.drzenie(b + .9, e + 9, 1); },
  /** Akord całej orkiestry (moc > 0) albo cisza. lezy: zostaje na kolanach. */
  akord(moc, lezy) {
    if (!this.on || this.samo !== 'super') return; const b = this.b, n = this.nici; this.sila = 1; this.odTeraz(); n.l = [];
    if (moc) { this.pose(b + .14, 'suZ'); this.noga(b + .14, 'suZ'); this.pose(b + .5, { ...P.suZ, p: [0, 6.2, -2.4], c: [.10, -.70, -.10] }, .4); this.noga(b + .5, 'suZ'); n.wiotkie(b + .3, b + 30, lezy ? .9 : .5); this.pose(b + 1.0, 'ogS', .5); this.noga(b + 1.15, 'ogK'); this.pose(b + 1.3, 'ogK', .5); this.pose(b + 1.6, { ...P.ogK, p: [0, 4.0, -.2], c: [.08, 1.18, .05] }, .6); }
    else { this.pose(b + .3, 'suO', .2); this.noga(b + .3, 'suH'); }
    if (!lezy) { this.pose(b + 2.6, mixPose(P.ogP, P.garda, .3), .4); this.noga(b + 2.4, 'ogP'); this.pose(b + 3.6, 'garda', .4); this.noga(b + 3.4, 'suH'); }
  },
  /** Mag zgubił takt: Dyrygent zrywa nici i odbiera batutę. */
  zerwij() { if (!this.on || this.samo !== 'super') return; const b = this.b; this.odTeraz(); this.nici.l = []; this.pose(b + .22, 'suO', .2); this.noga(b + .2, 'suB'); this.pose(b + .55, 'pchB', 0); this.noga(b + .5, 'smB'); this.pose(b + 1.2, 'pchF', .2); this.noga(b + 1.2, 'smB'); this.pose(b + 2.2, 'luk', .6); this.noga(b + 2.2, 'suH'); this.pose(b + 3.2, 'garda', .5); },

  // ---------- zakończenie
  /** Cała droga od ostatniego ciosu do spadającej dłoni, w sekundach sceny (c: chwile z ostatni_takt.js). */
  zakonczenie(c) {
    if (!this.on) return; const k = (s) => s * TIK, n = this.nici, F = -c.FALL; this.sam('koniec', k(F)); const p = (s, x, l = 0, o = null) => this.pose(k(s), x, l, o), f = (s, x) => this.noga(k(s), x), Z = F + .84;
    f(F, 'suB'); p(F + .16, 'knZ', .2); f(F + .16, 'knZ'); p(F + .5, { ...P.knZ, c: [-.10, -.64, -.12], hr: [-6.4, 15.6, 2.0], hl: [6.4, 14.2, 4.0] }, .3); f(F + .55, 'knZ'); // lot: nic go już nie trzyma
    p(Z, 'cz1', .2); f(Z - .06, 'ogK'); p(Z + .22, 'ogK', .5); p(Z + .36, { ...P.ogK, p: [0, 3.9, -.2], c: [.08, 1.20, .06] }, .5); n.wiotkie(k(Z), k(.55), 1); p(.35, 'ogK', .3); p(.75, { ...P.ogP, g: [0, .02, 0] }, .5); f(.5, 'ogK'); f(.8, 'ogP'); this.drzenie(k(.6), k(1.15), .7); // podnosi się o własnych siłach
    p(c.MUTE + .1, { ...P.knG, p: [0, 5.6, .2], c: [.05, .56, .04] }, .3); f(c.MUTE + .05, 'knG'); p(c.MUTE + .45, 'knG', .3); p(c.MUTE + .85, 'knU', .5); this.drzenie(k(c.MUTE + .4), k(c.MUTE + 1.0), .5); p(c.MUTE + 1.12, 'knD', .1); p(c.MUTE + 1.42, { ...P.knU, p: [0, 7.5, 0], hr: [-6.0, 14.8, 3.0], hl: [6.0, 14.8, 3.0] }, .3); p(c.MUTE + 1.66, 'knD', .1); p(c.MUTE + 2.0, { ...P.knD, p: [0, 6.6, .2], hr: [-4.6, 11.4, 5.0], hl: [4.6, 11.4, 5.0], g: [0, -.10, .10] }, .4); p(c.WAKE - .02, { ...P.knG, c: [.06, .34, .10], g: [0, .10, .12] }, .5); f(c.WAKE, 'knG'); // dwa znaki, a nikt nie gra: ręce opadają
    p(c.PLAY - .2, 'knG', .3); f(c.PLAY, 'knG'); const [A, B, C] = c.znaki.map((x) => c.PLAY + x + .36), G = c.PLAY + c.znaki[2]; // liny
    p(A - .1, { ...P.knG, p: [0, 6.6, -.3], hr: [-4.0, 9.6, 3.6], hl: [4.2, 9.4, 3.4], g: [0, -.20, 0] }, .2); p(A + .14, 'lnA'); f(A - .05, 'knG'); f(A + .18, 'lnA'); this.drzenie(k(A + .1), k(B), 1); p(A + .42, { ...P.lnA, p: [.5, 5.7, 2.4], c: [.30, .52, -.22] }, .3); f(A + .45, 'lnA'); p(B - .04, { ...P.lnA, p: [-.4, 5.8, 2.2], c: [-.18, .50, .14] }, .3);
    p(B + .12, 'lnB'); f(B + .10, 'lnB'); this.drzenie(k(B + .05), k(C), 1.1); p(B + .4, { ...P.lnB, p: [.5, 4.4, 1.4], c: [.26, .36, -.20], g: [0, -.50, -.10] }, .3); f(B + .5, 'lnB'); // liny szarpią nogi na boki
    p(C + .02, { ...P.lnB, p: [0, 5.2, .6] }, .2); p(G + .74, { ...P.lnC, p: [0, 8.6, 0], c: [.05, -.52, .04], g: [0, -.10, .10] }, .2); f(G + .66, 'lnC'); p(c.HUSH - .3, 'lnC', .4); f(c.HUSH - .3, 'lnC'); // w górę, na dwóch linach przez martwe palce
    c.szarpie.forEach((x, i) => { const s = i % 2 ? 'L' : 'R', y = i % 2 ? 'R' : 'L'; p(x - .10, mixPose(P.lnC, P[`ln${y}`], .7), .2); f(x - .10, `ln${y}`); p(x + .04, { ...P[`ln${s}`], p: [i % 2 ? .9 : -.9, 6.7, .5] }); f(x + .05, `ln${s}`); }); this.drzenie(k(c.HUSH - .2), k(c.HIT), .8); // szarpie się, każde szarpnięcie kosztuje jedną nić
    p(c.HIT - .06, 'lnC', .2); p(c.HIT + .16, 'lnZ', .4); f(c.HIT + .16, 'lnC'); p(c.LAST, 'lnZ', .1); f(c.LAST, 'lnC'); n.wiotkie(k(c.HIT), k(c.CRASH + 9), .5); // nici puściły: w tej chwili wiotczeje
    p(c.LAST + .3, { ...P.lnZ, hr: [-6.0, 16.6, -.4], hl: [6.2, 17.2, -.4], g: [0, .10, .1] }, .2); f(c.LAST + .32, 'ogZ'); const L = c.LAST + .38; p(L + .03, 'cz1'); f(L + .02, 'ogK'); p(L + .19, 'cz2', .5); p(L + .27, { ...P.cz2, p: [.1, 4.1, -.8], c: [.16, 1.20, -.08], hr: [-4.6, 1.9, 5.2], hl: [5.0, 1.7, 4.8] }, .2); p(L + .36, 'cz2', .2); p(L + .60, 'cz3', .4); p(c.CRASH + .1, { ...P.cz3, p: [.6, 3.6, -1.0] }, .2); f(c.CRASH, 'ogK');
  },
  /** Zegar zakończenia idzie za sceną. */
  scena(t) { if (this.samo === 'koniec') this.zegar = t * TIK; },
});
export { TIK };
