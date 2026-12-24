import * as THREE from 'three';
import { play } from './audio.js?v=8f37c416';
import { cue } from './music.js?v=8f37c416';
import { along } from './finale.js?v=8f37c416';
import { Halves } from './polowki.js?v=8f37c416';
import { Star, Lances, Strips, Shade, hash } from './rozpetane.js?v=8f37c416';

/**
 * „Rozpętane”: druga połowa zakończenia Malgora, od chwili po cięciu (finale.js odgrywa pierwszą).
 * Rozcięty Malgor zrywa łańcuchy i rzuca się na maga, a ten ruch go rozrywa: góra zsuwa się, zacina i spada (polowki.js). Z przekroju wyrywają się prawdziwe zaklęcia
 * (rozpetane.js), szaleją po arenie i mag ściąga je kosturem: najpierw piorun, potem włócznie, na końcu słońce. Cztery pozostałe wracają krócej, w tle.
 * Wszystko poza iskrami i dźwiękiem wynika wprost z czasu sceny (set), więc przy każdej liczbie klatek i po pominięciu wygląda tak samo.
 */
const MUZYKA = 'malgor'; // cicha muzyka sceny: nazwa z EPILOG w music.js ('malgor' to harfa; działają też 'harfa', 'szklo' i 'organy' od Króla)
export const BEGIN = 7.7, END = 23;
/** Chwile sceny w sekundach. slip: rozdarcie, stick: góra się zacina, go: puszcza, low i land: dolna i górna połówka na podłodze. */
export const T = { turn: 8.35, crouch: 9.35, lunge: 9.72, slip: 10.2, stick: 10.42, go: 10.95, low: 11.72, land: 12.05, bolt: 14.65, letgo: 15.5, dive: 15.62, halt: 16.08, flip: 16.42, sun: 18.95, press: 19.72, tap: 20.65 };
/** Zaklęcia w kolejności, w jakiej wychodzą z przekroju, i chwila, w której wchodzą w kostur. */
export const ORDER = ['meteor', 'chain', 'spears', 'hole', 'shade', 'pact', 'cut'];
export const LEAVE = [12.35, 12.8, 13.15, 13.75, 16.75, 16.95, 17.35], ENTER = [T.press, T.letgo, 17.12, 18.4, 18.0, 18.2, 17.82];
const OUT = 17, RUN = 4.2; // jak daleko od środka stoi mag i ile metrów Malgor zdąży dolecieć
const { clamp, lerp, smoothstep: sm } = THREE.MathUtils, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const HUSH = 14.36; // burza milknie na chwilę, zanim uderzy w kostur
const GILT = [3, 1.7, .4], VOLT = [.8, 1.8, 3], DUST = [.20, .16, .25], FORMS = ['chain', 'meteor', 'hole', 'spears', 'shade', 'cut', 'pact'], N = 9;

/** Ruch maga, w sekundach sceny; opis pól jak w ostatni_takt.js, k: jak szybko ciało dochodzi do pozy. */
const REST = { L: [.24, .3], R: [-.14, .2], bend: 0, tilt: 0, turn: 0, twist: -.1, l: [.1, -.15, .35], r: [.28, .16, .6, -.32, 0], look: [0, 0], k: 9 };
const RISE = 8.42, TURNS = 8.98, ON_FEET = 9.6, HIP = .84, REACH = .835; // wstaje od RISE, od TURNS do ON_FEET obraca się na własnych krokach, poza tym nogi liczą się ze śladów; biodro nad kostką i najdłuższa noga
const MOVE = [
  [7.85, { L: [-.2, 1.5], R: [1.15, 1.45], bend: -.25, tilt: 0, turn: 0, twist: -.1, l: [-.2, -.9, .5], r: [.95, -.3, .25, -1.75, .9], look: [-.1, 0], k: 6 }], // klęczy tyłem do tego, co zrobił
  [8.6, { L: [-.2, 1.45], R: [1.1, 1.4], bend: -.2, l: [.3, -.5, .7], r: [.85, -.2, .35, -1.6, .75], look: [.05, .5], k: 8 }], // słyszy ryk: głowa pierwsza
  [9.75, { bend: -.06, l: [.5, -.4, .6], r: [.7, .3, .7, -.4, -.1], look: [.12, 0], k: 14 }],
  [10.05, { bend: -.2, twist: .12, l: [1.35, -.35, .7], r: [1.25, .15, .75, -.35, -.55], look: [.18, 0], k: 18 }], // zasłania się kosturem
  [10.9, { bend: -.16, twist: .08, l: [1.2, -.4, .65], r: [1.15, .2, .75, -.35, -.45], look: [.2, 0], k: 10 }],
  [11.75, { bend: -.03, twist: 0, l: [.6, -.5, .55], r: [.75, .28, .7, -.36, -.1], look: [.12, 0], k: 7 }], // opuszcza gardę: tamten już nie wstanie
  [12.02, { bend: -.03, l: [.6, -.5, .55], r: [.75, .28, .7, -.36, -.1], k: 16 }],
  [12.25, { bend: -.3, twist: .1, l: [1.75, -.15, 1.05], r: [.95, .35, .6, -.4, 0], look: [-.12, 0], k: 16 }], // podmuch: przedramię przed twarz
  [12.85, { bend: -.2, l: [1.45, -.35, .7], r: [1.15, .3, .55, -.3, 0], look: [.16, 0], k: 10 }],
  [13.6, { bend: -.02, twist: -.12, l: [.9, -.6, .5], r: [1.0, .34, .6, -.32, 0], look: [.3, .22], k: 7 }], // wodzi wzrokiem za słońcem
  [14.2, { bend: 0, twist: .12, l: [.7, -.65, .5], r: [.85, .4, .7, -.36, 0], look: [.32, -.2], k: 7 }],
  [14.42, { bend: -.22, twist: -.22, l: [.9, -.7, .5], r: [.35, .5, 1.0, -.5, .1], look: [.3, 0], k: 14 }], // zamach: schodzi w kolana i cofa kostur
  [T.bolt - .02, { bend: .12, twist: .1, l: [.5, -1.0, .4], r: [2.0, .22, .2, -.06, 0], look: [.38, 0], k: 24 }], // wybija kostur w górę, prosto w piorun
  [14.85, { bend: .02, twist: .06, l: [.55, -1.15, .5], r: [1.85, .24, .5, -.06, 0], look: [.34, 0], k: 20 }], // ciężar wgniata go w kolana
  [15.3, { bend: .06, l: [.7, -1.1, .4], r: [1.92, .24, .38, -.06, 0], look: [.36, 0], k: 12 }],
  [T.letgo + .1, { bend: -.1, twist: .02, l: [.7, -.8, .4], r: [1.2, .4, .6, -.4, 0], look: [.05, 0], k: 14 }], // strząsa go z kostura
  [T.halt - .1, { bend: .04, twist: 0, l: [.9, -.9, .4], r: [.95, .75, .5, -.45, 0], look: [.06, 0], k: 16 }],
  [T.halt + .06, { bend: .13, l: [1.1, -1.1, .25], r: [1.05, .95, .35, -.5, 0], look: [.02, 0], k: 20 }], // groty stają: odchyla się, ale nie cofa
  [T.flip - .04, { bend: .09, twist: .2, l: [1.3, -.5, .45], r: [1.0, .95, .35, -.5, 0], look: [.02, .1], k: 11 }],
  [T.flip + .3, { bend: .03, twist: -.22, l: [1.2, -1.5, .12], r: [.95, 1.0, .35, -.5, 0], look: [.02, -.1], k: 11 }], // jednym ruchem dłoni odwraca wszystkie
  [16.85, { bend: -.02, twist: 0, l: [.5, -.8, .4], r: [1.25, .35, .5, -.3, 0], look: [.08, 0], k: 9 }],
  [17.45, { bend: -.05, twist: .14, l: [.6, -.7, .5], r: [1.4, .2, .45, -.25, -.25], look: [.12, .1], k: 8 }],
  [17.95, { bend: .02, twist: -.12, l: [.65, -.75, .5], r: [1.45, .5, .4, -.25, .25], look: [.16, -.1], k: 8 }], // ściąga resztę szerokim łukiem
  [18.45, { bend: .08, twist: 0, l: [.9, -.8, .45], r: [1.6, .3, .45, -.2, 0], look: [.4, 0], k: 9 }], // spogląda w górę: zostało słońce
  [T.sun - .1, { bend: .1, l: [1.7, -.5, .35], r: [2.0, .24, .25, -.05, 0], look: [.42, 0], k: 13 }],
  [T.sun + .22, { bend: -.03, l: [1.8, -.42, .6], r: [1.82, .24, .6, -.05, 0], look: [.32, 0], k: 16 }], // słońce siada na kosturze: łokcie i kolana się uginają
  [T.press - .1, { bend: -.08, l: [1.75, -.4, .7], r: [1.78, .24, .66, -.05, 0], look: [.3, 0], k: 10 }],
  [T.press + .15, { bend: .12, l: [.9, -.95, .3], r: [1.95, .26, .25, -.06, 0], look: [.36, 0], k: 15 }], // zgniecione: prostuje się razem z błyskiem
  [T.tap - .28, { bend: .06, l: [.4, -.5, .4], r: [1.25, .22, .75, -.12, 0], look: [.12, 0], k: 11 }],
  [T.tap, { bend: -.1, twist: .04, l: [.12, -.3, .4], r: [.5, .16, .75, -.16, 0], look: [-.12, 0], k: 18 }], // stuka kosturem w podłogę
  [T.tap + .5, { bend: -.05, l: [.1, -.22, .38], r: [.45, .16, .72, -.18, 0], look: [-.1, 0], k: 8 }],
  [22, REST],
];
/** Kroki: [sekunda, lewa stopa, prawa stopa, o ile biodra niżej, dokąd ciężar]. Metry przed miejscem, w którym stoi. Stopa rusza się tylko wtedy, gdy zmienia się jej liczba, i wtedy jest w powietrzu. */
const STEPS = [
  [RISE, -.466, .23, .29, 0], [8.58, -.466, .23, .18, .05], [8.78, .06, .23, .05, .04], [8.97, .06, -.21, .03, 0], // odpycha się, dostawia tylną nogę i cofa przednią do obrotu
  [9.6, .06, -.21, .02, 0], [9.72, .06, -.21, .05, 0], [9.96, .06, -.44, .09, -.08], [10.24, .06, -.44, .17, -.15], [10.9, .06, -.44, .1, -.12], [11.5, .06, -.44, .06, -.1], [11.84, .06, -.27, .03, -.06], [12.08, .06, -.27, .03, -.05],
  [12.32, .06, -.5, .17, -.23], [12.9, .06, -.5, .09, -.15], [13.28, .06, -.5, .08, -.14], [13.62, .16, -.5, .05, -.06], [14.2, .16, -.5, .08, -.12], [14.42, .16, -.5, .27, -.2], [14.63, .34, -.5, .1, -.02], [14.86, .34, -.5, .31, -.05], [15.3, .34, -.5, .2, -.04], [15.58, .34, -.5, .1, -.1],
  [15.84, .34, -.3, .06, .02], [16.0, .34, -.3, .06, .03], [16.18, .34, -.3, .11, -.14], [16.38, .34, -.3, .08, -.12], [16.74, .34, -.3, .11, .08], [17.15, .34, -.3, .06, .03], [17.45, .2, -.3, .04, 0], [17.9, .2, -.3, .07, -.05], [18.15, .2, -.3, .04, -.02], [18.42, .2, -.42, .07, -.06],
  [18.85, .2, -.42, .05, -.04], [19.18, .2, -.42, .27, -.07], [19.62, .2, -.42, .35, -.09], [19.86, .2, -.42, .04, -.04], [20.1, .2, -.42, .05, -.06], [20.38, .2, -.2, .03, 0], [20.44, .2, -.2, .03, 0], [20.66, .06, -.2, .05, -.01], [21.1, .06, -.21, .02, -.02], [22.3, .06, -.21, .02, 0],
];
/** Nogi maga w chwili t: gdzie każda stopa stoi względem bioder i jak wysoko jest w kroku. */
function footing(t) {
  let i = 0; while (i < STEPS.length - 2 && t >= STEPS[i + 1][0]) i++; const a = STEPS[i], b = STEPS[i + 1], d = b[0] - a[0], u = part(t, a[0], b[0]), k = u * u * (3 - 2 * u), at = (n) => lerp(a[n], b[n], k), shift = at(4);
  const up = (n) => Math.min(.13, Math.abs(b[n] - a[n]) > .02 ? Math.sin(u * Math.PI) * Math.abs(b[n] - a[n]) / d * .1 : 0), f = [at(1) - shift, at(2) - shift], lift = [up(1), up(2)];
  const far = Math.max(...f.map((x, n) => lift[n] > .01 ? 0 : HIP - Math.sqrt(Math.max(.1, REACH * REACH - x * x)))); return { f, lift, shift, low: Math.max(at(3), far) };
}
const TRACKS = Object.keys(REST).map((f) => [f, MOVE.filter((m) => f in m[1]).map(([t, m]) => [t, [m[f]].flat()])]);
/** Ujęcia: [początek, względem maga?, klatki [sekunda, [w bok, w górę, od Malgora ku magowi], [na co patrzy], kąt]]. Cięcia padają w chwili uderzenia albo ruchu. */
const SHOTS = [
  [9.3, 0, [[9.3, [5.4, 1.7, 17.8, .3, 3.8, 0, 48]], [10.2, [5.0, 2.0, 18.4, -.1, 4.3, 3, 52]], [11, [5.1, 2.4, 18.8, -.4, 3.7, 3, 52]], [12.3, [5.6, 2.7, 20, -1, 2.7, 3, 52]]]],
  [12.3, 1, [[12.3, [2.5, 1.55, 4.3, -1.1, 2.7, -6, 50]], [13.35, [2.9, 1.7, 4.9, -1.3, 3.2, -6, 54]]]],
  [13.35, 0, [[13.35, [8.4, 3.6, 25.5, -1.2, 4.2, 4, 56]], [14.4, [6.6, 4.2, 26.5, -.4, 4.0, 5, 56]]]],
  [14.4, 1, [[14.4, [-2.5, .75, -3.3, .05, 1.8, 0, 52]], [14.7, [-2.55, .75, -3.5, .1, 2.0, 0, 54]], [15.6, [-1.9, .85, -3.9, 0, 1.75, 0, 48]]]],
  [15.6, 1, [[15.6, [4.6, 1.75, 2.6, -.3, 1.6, -2.2, 52]], [16.2, [3.9, 1.65, 2.0, -.2, 1.5, -1.2, 48]], [17.2, [3.4, 1.7, 1.5, -.1, 1.5, -1.0, 46]]]],
  [17.2, 1, [[17.2, [-3.0, 1.35, 4.5, .9, 2.4, -5, 56]], [18.4, [-2.3, 1.45, 4.9, .6, 2.6, -5, 56]]]],
  [18.4, 1, [[18.4, [1.9, .5, 4.4, -.2, 3.1, 0, 58]], [19, [1.8, .45, 4.2, -.2, 2.6, 0, 56]], [19.7, [1.6, .55, 3.7, -.1, 2.2, 0, 50]], [20.15, [1.7, .6, 4.0, -.1, 2.0, 0, 50]]]],
  [20.15, 0, [[20.15, [3.7, 1.8, 21.9, .5, 2.4, 6, 50]], [23, [4.6, 2.6, 23.3, .1, 2.3, 5, 50]], [28, [5.6, 3.4, 24.5, -.1, 2.2, 5, 50]]]],
];

export class Return {
  constructor(finale) {
    this.finale = finale; const G = this.G = finale.G; this.halves = new Halves(G.boss); this.sun = new Star(); this.dark = new Star(true); this.lances = new Lances(N); this.strips = new Strips(); this.shade = new Shade(G.player);
    for (const o of [this.sun, this.dark, this.lances, this.strips, this.shade]) G.scene.add(o.group);
    this.state = { id: null, F: -2, I: 1, mix: -2, gone: 0, pale: 0, gap: 0, slide: 0, draw: (form) => this.draw(form) }; this.skin = { id: null, F: -2, I: 1, mix: -2, gone: 0, pale: 0 };
  }

  /** dir: skąd mag zaczął cięcie; po nim stoi po przeciwnej stronie Malgora. */
  begin(dir) {
    const { boss } = this.G; this.on = true; this.t = BEGIN; this.w = dir.clone().negate(); this.side = V(this.w.z, 0, -this.w.x); this.home = this.w.clone().multiplyScalar(OUT);
    this.face0 = Math.atan2(dir.x, dir.z); this.hover0 = boss.hover; boss.form.end = this.state; boss.mouthTo = .15; this.halves.prepare(.8); Object.assign(this.G.player, { castT: 0, thrust: 0, engaged: 0 }); this.set(BEGIN);
  }
  hideAll() { for (const o of [this.sun, this.dark, this.lances, this.strips, this.shade]) o.group.visible = false; }
  /** Bez śladu: Malgor i jego przemiany znowu słuchają walki. */
  stop() {
    this.hideAll(); if (!this.on) return; this.on = false;
    const { boss } = this.G; this.halves.drop(); boss.form.end = null; boss.form.reset(); boss.limp = 0; boss.tilt.set(0, 0, 0); boss.spreadTo = 0; for (const h of boss.hands) h.over = null;
  }
  spot(x, y, z) { return this.w.clone().multiplyScalar(z).addScaledVector(this.side, x).setY(y); }
  get part() { return cue(MUZYKA, this.t); }
  /** Szarpnięcie po ostatnim wyjściu zaklęcia: 0 spokój. */
  jolt(t) { const i = LEAVE.findLastIndex((x) => t >= x); return i < 0 ? 0 : Math.exp(-5 * (t - LEAVE[i])) * Math.sin((t - LEAVE[i]) * 13) * (i < 4 ? 1 : .35); }

  /** Cały stan sceny w chwili t. */
  set(t) {
    const { boss, player } = this.G, S = this.state, E = Math.PI, q = Math.min(t, T.slip), turn = sm(q, T.turn + .1, T.crouch); this.t = t;
    // ciało: zrywa łańcuchy, obraca się, przysiada i rzuca się na maga; w chwili rozdarcia ruch przejmują połówki
    const wind = sm(q, T.crouch - .15, T.lunge) * (1 - part(q, T.lunge, T.lunge + .12)), leap = part(q, T.lunge, T.slip) ** 2, up = sm(q, T.turn, T.crouch);
    boss.pos.copy(this.w).multiplyScalar(-1.1 * sm(q, T.crouch - .15, T.lunge) + (RUN + 1.1) * leap); boss.angle = this.face0 + E * turn;
    boss.hover = boss.hoverTo = lerp(this.hover0, 4.7, up) - .75 * wind - .25 * leap; boss.limp = Math.max(sm(q, T.crouch, T.slip), t >= T.slip ? 1 : 0);
    boss.tilt.set(-.12 * Math.sin(turn * E) + .16 * wind - .10 * leap, 0, .13 * Math.sin(turn * E)); boss.mouthTo = t < T.turn ? .15 : t < T.lunge - .1 ? .5 : .8;
    if (t >= T.slip) { boss.mouth = boss.mouthTo = .8; boss.gape = boss.recoil = boss.flash = 0; boss.spread = boss.spreadTo = .6; boss.maw.gapeT = 0; } else if (t > T.turn) boss.spreadTo = .6;
    const hair = sm(t, BEGIN + .15, BEGIN + .55); S.gap = t >= T.slip ? 0 : .06 * hair; // cienka złota linia przez całe ciało
    // skóra: przy upadku budzi się wszystko naraz, a każde zaklęcie, wychodząc, obejmuje obie połówki i schodzi z nich
    const K = this.skin; S.mix = K.mix = t < T.go ? -2 : t < T.land ? 1 + 13 * part(t, T.go, T.land) ** 1.4 : 99; K.gone = K.pale = 0; K.id = null; K.F = -2; K.I = 1.1;
    LEAVE.forEach((x, i) => { if (t >= x) K.gone += 2 ** FORMS.indexOf(ORDER[i]); K.pale += sm(t, x + .05, x + .7) / 7; const rise = .34, back = .4, from = x - rise; if (t < from || t > x + back || LEAVE[i + 1] < x + .3 && t > LEAVE[i + 1] - .1) return; K.id = ORDER[i]; const k = t < x ? (t - from) / rise : 1 - (t - x) / back; K.F = -.5 + 14.5 * (t < x ? 1 - (1 - k) ** 1.6 : k ** 1.2); });
    S.gone = K.gone; S.pale = K.pale; S.id = null; S.F = -2; S.I = 1.05;

    for (const h of boss.hands) { // dłonie: w skoku sięgają po maga, potem bezwładnie spadają
      if (t < T.crouch - .3) { if (t > T.turn) h.over = null; continue; } const s = h.sx, reach = part(t, T.lunge, T.slip) ** 1.5 * (1 - sm(t, T.stick, T.go + .3)), w = sm(t, T.crouch - .3, T.lunge) * (1 - part(t, T.lunge, T.slip)), fall = part(t, T.go + (s > 0 ? .05 : .18), T.low + (s > 0 ? .02 : .12)) ** 2, land = T.low + (s > 0 ? .02 : .12), hop = t > land ? .22 * Math.exp(-7 * (t - land)) * Math.abs(Math.sin((t - land) * 10)) : 0;
      const p = this.spot(s * lerp(6.4, 7.8, fall) - s * 1.8 * reach, lerp(3.6 + 1.6 * w + .6 * reach, .8, fall) + hop, 1.8 - 1.8 * w + 6.2 * reach + 2.6 * fall); h.over = { x: p.x, y: p.y, z: p.z, size: 1, yaw: boss.angle, pitch: -.5 * w + .25 * reach, roll: -s * .14 * fall, snap: t > T.crouch };
    }
    if (t > BEGIN + .1) { const act = { k: 9, edge: Math.PI }; for (const [f, keys] of TRACKS) { const v = along(keys, t); act[f] = v.length > 1 ? v : v[0]; } // żywe ciało: oddech, a pod ciężarem drżenie
      const s = Math.sin(t * 1.9), strain = Math.max(sm(t, T.bolt, T.bolt + .1) * (1 - sm(t, 15.2, T.letgo)), sm(t, T.sun, T.sun + .3) * (1 - sm(t, T.press - .05, T.press + .05))), z = Math.sin(t * 47) * .035 * strain; act.bend += s * .012 + z * .5; act.l[0] += s * .03 + z; act.r[0] += s * .02 - z; act.r[2] += z; player.act = t > TURNS && t < ON_FEET || t > 22.4 ? null : act;
      if (t >= RISE) { const F = footing(t), w = sm(t, RISE, 8.6), leg = (n, was) => player.reachFor(F.f[n], HIP - F.low - F.lift[n]).map((v, k) => lerp(was[k], v, w)); act.L = leg(0, act.L); act.R = leg(1, act.R); player.body.position.z = -F.shift; } } // obraca się na własnych krokach
    this.G.yaw = this.face0 + E * sm(t, 8.7, 9.5); this.G.pitch = 0; player.gold = sm(t, T.press, T.tap + .4);
  }

  /** Ułożenie połówek w chwili t: [zsunięcie, w bok, w górę, ku magowi, obroty x y z, ile opadła]. */
  shape(t) {
    const H = this.halves, j = this.jolt(t), low = part(t, T.go - .12, T.low) ** 2.1, top = part(t, T.go, T.land), k = top ** 2, ring = (at, f, d) => (t > at ? Math.exp(-d * (t - at)) * Math.sin((t - at) * f) : 0), slide1 = 1.25 * part(t, T.slip, T.stick) ** 1.7, creep = part(t, T.stick, T.go), grind = creep * (1 - top) * Math.sin(t * 71) * .025;
    const carry = 1.0 * (1 - (1 - part(t, T.slip, T.low)) ** 2.2), lb = ring(T.low, 9, 5), tb = ring(T.land, 8, 4.2);
    H.pose(0, [0, .5 * low, 0, carry + .2 * low, .05 * part(t, T.slip, T.stick) + .61 * low + .10 * lb + .05 * j, .12 * low, .04 * Math.sin(part(t, T.stick, T.stick + .3) * Math.PI) + .02 * low + .03 * lb, low]);
    H.pose(1, [slide1 + .28 * creep ** 1.5 + grind + 3.7 * k, -3.1 * k, .25 * k * (1 - top), carry * .55 + 1.1 * k, .06 * creep + .14 * k, .18 * k, .05 * slide1 / 1.25 + .06 * creep + 1.18 * top ** 1.7 - .13 * tb - .035 * j, k * top]);
    this.live = 1 - sm(t, 15.5, 18.6) * .999; this.glow = sm(t, T.go, T.land) * (1 + .25 * j) * (1 - sm(t, 17.3, 18.5));
  }

  update(dt, from, t) {
    const { boss, player, fx, world, arena, ult } = this.G, at = (x) => from < x && t >= x, push = (v) => player.vel.copy(this.w).multiplyScalar(v), crowd = (n, r, c, o) => { for (let i = 0; i < n; i++) { const a = i / n * TAU; fx.burst({ x: c.x + Math.sin(a) * r, y: .25, z: c.z + Math.cos(a) * r }, { n: 3, color: DUST, speed: 3.6, up: 1.3, size: .8, life: 1.3, drag: 2, ...o }); } }; this.set(t); if (t < T.slip) this.halves.work();
    if (at(T.turn)) { ult.chains.burst(); ult.chains.loose = ult.chains.loose.filter((_, i) => i % 3 === 0); for (const h of boss.hands) h.over = null; play('roar'); fx.shake(.35); }
    if (at(T.lunge)) { play('lunge'); play('roar'); fx.shake(.4); const p = boss.pos.clone().setY(.2); crowd(12, 3.5, p); }
    if (at(T.slip)) { play('rip'); fx.shake(.6); world.setDark(.6); fx.light(boss.center, 0xffb040, 22, .4); fx.burst(boss.center, { n: 70, color: GILT, speed: 10, size: .26, life: .9, gravity: 8 }); push(5); }
    if (at(T.stick)) { play('crack'); fx.shake(.4); fx.burst(this.halves.heart(1), { n: 40, color: GILT, speed: 7, size: .2, life: .7, gravity: 10 }); }
    if (at(T.go)) { play('rip'); fx.shake(.25); }
    for (const [x, i, s] of [[T.low, 0, .5], [T.land, 1, .8]]) if (at(x)) { const c = this.halves.heart(i).setY(0); play('thud'); play(i ? 'boom' : 'crumble'); fx.shake(s); crowd(18, 3.4, c); for (let k = 0; k < 16; k++) this.finale.bit(c.clone().add(V(Math.sin(k) * 3, .3, Math.cos(k) * 3)), .10 + hash(k) * .25, 7, 0x241b3a); if (i) push(17); }
    LEAVE.forEach((x, i) => {
      const id = ORDER[i]; if (at(x)) { const p = this.halves.heart(i % 2, .6); play({ meteor: 'ignite', chain: 'lightning', spears: 'spear', hole: 'hole', shade: 'double', pact: 'pact', cut: 'draw' }[id]); fx.shake(i < 4 ? .32 : .1); fx.light(p, id === 'chain' ? 0x88aaff : 0xffb040, 60, .6); fx.burst(p, { n: 34, color: id === 'chain' ? VOLT : GILT, speed: 9, size: .24, life: .8, gravity: 5 }); if (i < 3) push(7 - i); }
      if (at(ENTER[i])) { const p = player.staffTip(), big = i === 0; play('shard', i + 1); fx.light(p, id === 'chain' ? 0x88aaff : 0xffc860, big ? 90 : 26, big ? .8 : .5); fx.burst(p, { n: big ? 70 : 18, color: id === 'chain' ? VOLT : GILT, speed: big ? 9 : 4, size: .18, life: big ? .9 : .5 }); }
    });
    // piorun: kroki po podłodze, uderzenie w kostur, ciężar
    if (t > 13.1 && t < HUSH) { const n = Math.floor(t / .13); if (n !== Math.floor(from / .13)) { const p = this.leg(n % 3, t); fx.burst(p, { n: 12, color: VOLT, speed: 7, up: 4, size: .2, life: .4, gravity: 12 }); fx.light(p.setY(1), 0x88aaff, 40, .2); if (n % 3 === 0) { play('zap'); fx.shake(.12); } } }
    if (at(T.bolt)) { play('lightning'); play('impact'); fx.shake(.8); push(12); player.squash = 1; fx.light(player.staffTip(), 0xaaccff, 200, .5); fx.burst(player.pos, { n: 50, color: VOLT, speed: 10, up: 3, size: .18, life: .6, gravity: 12 }); crowd(12, 1.4, player.pos, { size: .4, speed: 6 }); }
    if (t > T.bolt && t < T.letgo && Math.floor(t / .1) !== Math.floor(from / .1)) { const a = hash(Math.floor(t / .1)) * TAU; fx.light(player.staffTip(), 0x99bbff, 55, .16); fx.burst(this.home.clone().add(V(Math.sin(a) * 2, .1, Math.cos(a) * 2)), { n: 6, color: VOLT, speed: 4, up: 3, size: .14, life: .35, gravity: 10 }); }
    if (at(T.dive)) play('whoosh'); if (at(T.halt)) { play('spearin'); fx.shake(.3); push(9); } if (at(T.flip)) play('swist');
    // słońce: sypie żarem, a na końcu siada na kosturze
    if (t > LEAVE[0] + .2 && t < T.press && Math.floor(t / .07) !== Math.floor(from / .07)) { const s = this.star(t); if (s) { fx.burst(s.p, { n: 4, color: [3, 1.1, .25], speed: 3 * s.r, size: .16, life: .7, gravity: 6 }); if (Math.floor(t / .21) !== Math.floor(from / .21)) fx.light(s.p, 0xffa040, t > 18.3 ? 60 : 40, .4); } }
    if (at(T.sun)) { play('fall'); play('thud'); fx.shake(.6); player.squash = 1; push(8); crowd(12, 1.3, player.pos, { size: .4, speed: 6 }); }
    if (at(T.press)) { play('combine'); fx.shake(.5); push(10); }
    if (at(17.35)) play('sever');
    if (at(T.tap)) { play('thud'); const p = player.staffTip().setY(.05); fx.burst(p, { n: 34, color: GILT, speed: 6, up: 1.5, size: .14, life: .8, gravity: 8 }); world.setMood(.001); arena.phase = 1; world.setDark(.5); } // stuknięcie uspokaja arenę: szpony puszczają
  }
  /** Ile z obu stóp ma stać na posadzce: w klęku także tylna, na palcach; potem jedna bywa w kroku. */
  get knelt() { return 1 - sm(this.t, 8.5, 8.58); }
  /** Po pominięciu: od razu ostatni obraz. */
  settle() {
    const { boss, world, arena, player } = this.G; this.set(END); world.setMood(.001); world.setDark(.5); arena.phase = 1; for (const h of boss.hands) { h.h.visible = true; h.pos.set(h.over.x, h.over.y, h.over.z); }
    player.pos.copy(this.home); player.act = null; player.body.position.z = 0; player.face = this.G.yaw; player.springs.face = { x: this.G.yaw, v: 0 };
  }

  // ---------- gdzie są zaklęcia. Wszystko z czasu
  /** Noga burzy i: miejsce, w które piorun bije w podłogę; idzie za magiem skokami. */
  leg(i, t) { const n = Math.floor(t / .13), g = sm(t, 13.1, T.bolt - .1), a = hash(n * 3 + i) * 1.6 + i * 2.1, r = 2 + 3 * hash(n + i * 7); return this.spot(lerp(8, 2.5, g) + Math.sin(a) * r, .06, lerp(5, 13.5, g) + Math.cos(a) * r); }
  star(t) {
    const x = LEAVE[0]; if (t < x || t > T.press + .02) return null; const tip = this.G.player.staffTip(), h = this.halves.heart(1).lerp(this.halves.heart(0), .4), P = this._sun ||= [[x + .5, [-1.2, 6.0, 3.6]], [13.2, [-6.6, 7.4, 6.5]], [13.75, [-9.6, 3.4, 11.5]], [14.25, [-9.8, 3.0, 20]], [14.8, [-7, 8, 31]], [15.4, [-4, 9.5, 33]], [16.2, [9, 10, 26]], [17.0, [13, 9, 7]], [17.6, [10, 11, 1]], [18.35, [-.3, 10.5, 14.4]]];
    if (t < x + .5) { const k = part(t, x, x + .5), a = k * k * (3 - 2 * k); return { p: h.lerp(this.spot(...P[0][1]), a).add(V(0, Math.sin(a * Math.PI) * .6, 0)), r: lerp(.35, 1.9, k ** .7) }; }
    const v = along(P, Math.min(t, 18.35)), p = this.spot(...v), hang = tip.clone().add(V(0, 1.55, 0)); if (t < 18.35) return { p, r: 1.95 };
    if (t < T.sun) { const k = part(t, 18.35, T.sun); return { p: p.lerp(hang, k ** 1.8), r: lerp(1.95, 1.15, k * k) }; } // spada na maga
    const k = part(t, T.sun, T.press), r = 1.15 * (1 - k ** 1.7) * (1 + .06 * Math.sin(t * 31) * (1 - k)); return { p: tip.add(V(0, .12 + 1.24 * r, 0)), r: Math.max(.05, r) }; // kurczy się w kosturze
  }
  /** Włócznia i: miejsce, kierunek grotu, wielkość i ile w niej Malgora. */
  lance(i, t) {
    const x = LEAVE[2] + i * .055, end = 16.9 + i * .025, tip = this.G.player.staffTip(), c = this.home.clone().setY(1.55), out = this.w.clone().negate().applyAxisAngle(V(0, 1, 0), (i - 4) * .25).add(V(0, .06 + .24 * (i % 3), 0)).normalize(); if (t < x || t > end + .3) return null;
    const orbit = (s) => { const a = i / N * TAU + .3 + (s - 13) * 3.1, r = 9.4; return this.spot(Math.sin(a) * r, 5.8 + 1.0 * Math.sin(a * 2 + i), 4.5 + Math.cos(a) * r); }, aim = c.clone().addScaledVector(out, 7.5).add(V(0, 1.6, 0)), stop = c.clone().addScaledVector(out, 2.65);
    const way = (s) => { const born = part(s, x, x + .6), line = sm(s, 15.05, T.dive), p = this.halves.heart(i % 2, .3).lerp(orbit(s), born * born * (3 - 2 * born)); p.lerp(aim, line); const d = part(s, T.dive + i * .012, T.halt + i * .012); return p.lerp(stop, d ** 2.2); };
    const p = way(t), halt = T.halt + i * .012; let dir;
    if (t < halt) { dir = way(t + .02).sub(way(t - .02)); if (dir.lengthSq() < 1e-6) dir.copy(this.w); dir.normalize(); const face = sm(t, 15.05, 15.5); if (face > 0) dir.lerp(stop.clone().sub(p).lengthSq() > .01 ? stop.clone().sub(p).normalize() : out.clone().negate(), face).normalize(); }
    else { const on = out.clone().negate(), s = t - halt, quiver = Math.exp(-6 * s) * Math.sin(s * 58) * .05; p.addScaledVector(out, .8 * sm(t, T.flip + i * .03, T.flip + i * .03 + .3) + quiver * 1.4 + .16 * Math.exp(-9 * s) * Math.sin(s * 20)); const f = part(t, T.flip + i * .03, T.flip + i * .03 + .26), e = f * f * (3 - 2 * f); dir = on.applyAxisAngle(V(0, 1, 0), Math.PI * e).add(V(0, Math.sin(e * Math.PI) * .5 + e * 2 * out.y, 0)).normalize(); dir.x += quiver; dir.normalize(); }
    const g = part(t, end, end + .22); if (g > 0) p.lerp(tip, g * g * (3 - 2 * g)); return { p, dir, k: lerp(1, .5, sm(t, 15.05, T.halt)) * sm(t, x, x + .25) * (1 - g ** 3), dirt: 1 - sm(t, T.flip + i * .03, T.flip + i * .03 + .2) };
  }
  moon(t) {
    const x = LEAVE[3], e = ENTER[3]; if (t < x || t > e) return null; const tip = this.G.player.staffTip(), b = part(t, x, x + 1.1), p = this.halves.heart(0, .4).lerp(this.spot(3.2 + .5 * Math.sin(t * 1.3), 9.6 + .3 * Math.sin(t * 2), -5), b * b * (3 - 2 * b)), k = part(t, 17.55, e);
    return { p: p.lerp(tip.clone().add(V(0, 5 * Math.sin(k * Math.PI) * (1 - k), 0)), k * k * (3 - 2 * k)), r: lerp(.3, 2.5, sm(t, x, x + 1)) * (1 - k ** 1.4) + .04 };
  }

  /** Woła Przemiana.update, gdy ciało stoi już na miejscu. */
  draw(form) {
    const t = this.t, H = this.halves, { camera: cam, player } = this.G, { strips } = this, tip = player.staffTip();
    if (t < T.slip) { this.hideAll(); return; } form.group.visible = true; if (!H.on) H.catch(); this.shape(t); H.paint(this.skin, t, this.live, this.glow, cam.position);

    const s = this.star(t), s0 = s && this.star(t - .05); if (s) { const d = s0 ? s0.p.clone().sub(s.p) : V(0, -1, 0), v = d.length() / .05; if (t > T.sun) d.set(0, 1, 0); else if (d.lengthSq() < 1e-5) d.set(0, 1, 0); this.sun.put(s.p, s.r, t * 2.4, { pull: d.normalize().add(V(0, .35, 0)).normalize(), tail: clamp(v / 14, .35, 1.1), dirt: 1 - sm(t, 13.4, 16) }); } else this.sun.put(null, 0);
    const m = this.moon(t); if (m) this.dark.put(m.p, m.r, t * 1.1, { pull: V(0, 1, 0), tail: .35, dirt: 1 - sm(t, 15.6, 17.6) }); else this.dark.put(null, 0);
    this.lances.begin(); for (let i = 0; i < N; i++) { const q = this.lance(i, t); if (q) this.lances.add(q.p, q.dir, q.k, q.dirt); } this.lances.end();

    strips.begin(cam.position); const step = Math.floor(t / .065), flick = .75 + .5 * hash(step), leave = LEAVE[1];
    if (t >= leave && t < 13.35) { const k = part(t, leave, leave + .15); for (let i = 0; i < 3; i++) { const a = H.heart(i % 2), b = this.spot(...[[8, .1, 7], [-8.5, 6.5, 5], [4, .1, 11]][i]); strips.volt(a, a.clone().lerp(b, k), .13 * flick, step * 3 + i, { dirt: 1 }); } } // wyrywa się z przekroju
    if (t >= 13.1 && t < HUSH) { const g = sm(t, 13.1, T.bolt - .1), sky = this.spot(lerp(7, 2.5, g), 14, lerp(-1, 12, g)), n = Math.floor(t / .13), age = (t / .13) % 1; for (let i = 0; i < 3; i++) strips.volt(sky, this.leg(i, t), .19 * (1 - age * .65), n * 5 + i + (age > .5 ? .3 : 0)); }
    if (t >= T.bolt && t < T.letgo) { const u = part(t, T.bolt, T.letgo), w = (1 - u ** 2) * flick; strips.volt(tip.clone().add(V(2, 11, -1)), tip, .24 * w * (1 + 1.4 * Math.exp(-12 * (t - T.bolt))), step + 2, { amp: .10 }); if (u < .55) strips.volt(tip.clone().addScaledVector(this.side, -6).add(V(0, 9, 2)), tip, .10 * w, step + 50, { amp: .13 });
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + hash(step + i) * .8, r = 2.7 * (1 - .3 * u), foot = this.home.clone().add(V(Math.cos(a) * r, .06, Math.sin(a) * r)), on = player.pos.clone().add(V(Math.cos(a) * .32, .35 + 1.15 * hash(step * 2 + i), Math.sin(a) * .32)); strips.volt(tip, on, .035 * w, step * 7 + i, { forks: 0, amp: .22 }); strips.volt(on, foot, .035 * w, step * 9 + i, { forks: 1, amp: .2 }); } }
    this.blood(t, tip); this.slash(t, tip); strips.end();

    const x = LEAVE[4], e = ENTER[4], k = part(t, x + .25, e), go = k * k * (3 - 2 * k); // cień: wstaje z tuszu przy połówkach, sunie do maga i wchodzi w niego
    if (t > x && t < e + .02) { const p = this.spot(lerp(-4.4, -.1, go) - 1.1 * Math.sin(go * Math.PI), 0, lerp(7, OUT - .1, go)); this.shade.mat.uniforms.uA.value = Math.min(1, sm(t, x, x + .35) * 1.1) * (1 - sm(t, e - .12, e)); this.shade.mat.uniforms.uT.value = t; this.shade.put(p, this.G.yaw + Math.PI * (1 - sm(k, .6, .95)), sm(t, x, x + .35)); } else this.shade.put(null, 0, 0);
  }
  /** Krwawy pakt: strugi płyną po podłodze od dolnej połówki, wspinają się po szacie i wchodzą w kostur. */
  blood(t, tip) {
    const x = LEAVE[5], e = ENTER[5]; if (t < x || t > e + .25) return; const head = part(t, x, e - .08), tail = part(t, x + .55, e + .25), P = this.home, a0 = this.halves.heart(0).setY(.05);
    for (let j = 0; j < 4; j++) { const f = j * 1.7, at = (u) => { if (u < .62) { const q = u / .62, b = this.spot((j - 1.5) * .5, .05, OUT - .55); return a0.clone().lerp(b, q).addScaledVector(this.side, Math.sin(q * 7 + f) * 1.1 * Math.sin(q * Math.PI) + (j - 1.5) * 1.3 * Math.sin(q * Math.PI)).setY(.06); } const q = (u - .62) / .38, g = q * 6 + f, r = .55 * (1 - q * .4); return V(P.x + Math.cos(g) * r, .06 + q * 1.5, P.z + Math.sin(g) * r).lerp(tip, sm(q, .55, 1)); }, pts = Array.from({ length: 30 }, (_, i) => at(lerp(tail, head, i / 29)));
      if (head - tail < .02) continue; const w = (u) => (.07 + .05 * Math.sin(u * 23 + f)) * Math.min(1, u * 6, (1 - u) * 5 + .3) * (j % 2 ? .75 : 1); this.strips.add(pts, (u) => w(u) * 1.5, [.008, 0, .018]); this.strips.add(pts, w, [.86, .015, .06], .03); this.strips.add(pts, (u) => w(u) * .3, [1.5, .25, .3], .05); }
  }
  /** Cięcie Ciszy: jeden łuk ostrza przelatuje przez arenę, mija maga i zwija się w kostur. */
  slash(t, tip) {
    const x = LEAVE[6], e = ENTER[6]; if (t < x || t > e + .1) return; const k = part(t, x, e), P = [this.halves.heart(1), this.spot(-9, 6.2, 6), this.spot(-7.5, 3.2, 13.5), this.spot(-1.6, 1.1, 14.6), this.spot(2.3, 1.7, 17.4), tip.clone()], C = this.curve ||= new THREE.CatmullRomCurve3(); C.points = P; const h = k ** .85, q = Math.max(0, part(t, x + .12, e + .1) ** 1.25), pts = []; for (let i = 0; i <= 40; i++) pts.push(C.getPoint(lerp(q, h, i / 40)));
    const w = (u) => .24 * Math.sin(Math.PI * clamp(u, 0, 1) ** 1.6) * (1 - k * .55); this.strips.add(pts, (u) => w(u) * 1.7, [.008, 0, .018]); this.strips.add(pts, (u) => w(u) * 1.35, [.62, .012, .075], .03); this.strips.add(pts, w, [1.7, 1.5, 1.9], .06);
  }

  camera(cam, look) {
    const t = Math.max(SHOTS[0][0], this.t), s = SHOTS.findLast((q) => t >= q[0]), v = along(s[2], t), z = s[1] ? OUT : 0; cam.position.copy(this.spot(v[0], v[1], v[2] + z)); look.copy(this.spot(v[3], v[4], v[5] + z)); return v[6];
  }
}
export const CUTS = SHOTS.map((s) => s[0]);
