import * as THREE from 'three';
import { play } from './audio.js?v=a45a8ec4';
import { perFrame } from './iskry.js?v=a45a8ec4';
import { ZAR, luk, jezyki, rozbryzg, iskry, pas, ognie, pekniecie, grot } from './rysy.js?v=a45a8ec4';
import { fala, wstrzas } from './sala.js?v=a45a8ec4';

/**
 * Efekty wszystkich ruchów ostrza poza combo (pozy: modele/mag_ostrze.py, zasady: wrecz.js, wspólny kod: popis.js). Zasada ta sama: jeden krótki, mocny rozbłysk na cios i zaraz czysto.
 *   wzlot      lewa dłoń wyrywa z posadzki linę ognia, a za ostrzem strzela słup płomieni
 *   lot1-lot3  beczka z odrzutem ognia z lewej dłoni, salto z ostrzem jak piła, bąk z ogniem po drugiej stronie
 *   spad       gwóźdź: wbite ostrze wyrzuca płomienie dookoła
 *   grad       na przemian tnie ostrze i chlasta ogniem lewa dłoń; na koniec ostrze wylatuje na smudze ognia i wraca
 *   doskok     lewa dłoń chwyta ogień przy Królu i mag wciąga się po nim jak po linie
 *   zrywc      ślizg na kolanie: dłoń krzesze iskry z posadzki, ostrze zatacza płaski łuk ognia
 *   ostrzy     dłoń ostrzy klingę ogniem; w oknie idealnego wybicia płomień na niej jest złoty
 *   kontra     piruet i pchnięcie do tyłu spod ręki, w złotym ogniu
 *   widma (Q)  trzy ogniste widma maga wstają wokół Króla i tną po kolei
 *   wir (E)    bąk zbiera ogień w lej, a uderzenie z góry rozrzuca go po posadzce
 *   przeb (R)  ogień z karku wciśnięty w ostrze, przelot na wylot, lont na posadzce; zaciśnięta pięść wysadza go od początku do końca
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), { clamp, smoothstep: sm } = THREE.MathUtils, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
/** Złoty ogień: tylko idealne wybicie i kontra, żeby było je widać na pierwszy rzut oka. */
export const ZLOTO = [[1.90, .98, .04], [3.3, 2.05, .38]];
/**
 * trail: kiedy ostrze zostawia smugę, whip: kiedy zostawia ją lewa dłoń, hot: ostrze rozpala się mocniej, hand: płonie lewa dłoń, pull: ogień płynie z karku do dłoni (to: 'dlon') albo na ostrze,
 * dim: o ile przygasa kark. Cztery liczby to: rośnie od, pełne od, gaśnie od, zero od (sekundy ruchu).
 */
export const RUCHY = {
  wzlot: { trail: [.15, .30], hand: [.05, .10, .26, .36] }, lot1: { trail: [.07, .31], hand: [0, .04, .16, .28] }, lot2: { trail: [.08, .33] }, lot3: { trail: [.11, .5], whip: [.13, .47], hand: [.05, .12, .42, .5] },
  spad: { trail: [.13, 9], hot: [.0, .12, 9, 10], pull: [.0, .06, .13, .2], dim: .8 }, wbicie: { hot: [-1, -.5, .02, .16], hand: [0, .03, .1, .22] }, grad: { hand: [.02, .1, 9, 10] }, gradk: { hand: [-1, 0, .22, .34], hot: [.02, .12, .24, .36] },
  doskok: { trail: [.2, .33], hand: [0, .03, .22, .3], dim: .5 }, zrywc: { trail: [.13, .29], hand: [0, .05, .3, .4] }, ostrzy: { hand: [0, .06, 9, 10], hot: [.1, .55, 9, 10], dim: .55 }, wybicie: { trail: [.06, .21], hot: [-1, -.5, .16, .3] },
  kontra: { trail: [.11, .24], hot: [0, .06, .24, .38], pull: [0, .03, .08, .14], dim: .7 }, widma: { trail: [.15, .285], hand: [.03, .09, .28, .42] }, wir: { trail: [.24, 1.13], whip: [.26, 1.0], hand: [.03, .12, .95, 1.05], hot: [.2, .4, 1.1, 1.2], pull: [.04, .12, .2, .3], dim: .8 },
  przeb: { trail: [.29, .47], hand: [.02, .08, .24, .32], pull: [.02, .07, .16, .24], to: 'dlon', hot: [.14, .27, .47, .6], dim: .9 },
};
/** Łuk [nasada, czubek] wokół c: od kąta a0 do a1 (+ w lewo od fwd), wysokość rośnie o slope. */
const arc = (c, q, a0, a1, r0, r1, slope = 0, n = 26) => Array.from({ length: n }, (_, i) => { const k = i / (n - 1), a = a0 + (a1 - a0) * k, d = V().addScaledVector(q.fwd, Math.cos(a)).addScaledVector(q.right, -Math.sin(a)), h = (k - .5) * slope; return [c.clone().addScaledVector(d, r0).add(V(0, h * .4, 0)), c.clone().addScaledVector(d, r1).add(V(0, h, 0))]; });

/** Łuk w płaszczyźnie zwróconej do kamery, więc widać go też zza pleców maga; kąty liczone od prawej strony w górę. */
const fan = (c, q, a0, a1, r0, r1, n = 26) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1), d = V().addScaledVector(q.right, Math.cos(a)).addScaledVector(UP, Math.sin(a)); return [c.clone().addScaledVector(d, r0), c.clone().addScaledVector(d, r1)]; });

export const ruchy = {
  /** Punkt na Królu, a bez niego przed magiem. */
  target(q, far = 3.6, reach = 6) { const B = this.G.boss, p = q.pos; if (!this.M.near(reach)) return p.clone().addScaledVector(q.fwd, far).setY(p.y + 1.5); const d = V(p.x - B.pos.x, 0, p.z - B.pos.z).normalize(); return B.pos.clone().addScaledVector(d, B.body * .5).setY(clamp(p.y + 1.6, 1.5, B.pos.y + 6)); },
  /** Dokąd patrzy kamera, w poziomie: łuki wokół maga zostawiają wolną stronę od gracza. */
  lens() { const y = this.G.yaw; return V(-Math.sin(y), 0, -Math.cos(y)); },
  front(q, far, y = 0) { return q.pos.clone().addScaledVector(q.fwd, far).setY(q.pos.y + y); },

  r_wzlot(at, t, q) {
    const { G } = this; if (at(.10)) { this.spot = q.hand.clone().setY(.05); rozbryzg(G, this.spot, UP, { R: 1, n: 8, w: .13, life: .24, push: .8 }); pekniecie(G, this.spot, 2.8, { grow: .05, hold: .06, heal: .32, rays: 7 }); }
    if (this.spot && t > .12) this.rope = [this.spot, this.spot.clone().lerp(q.hand, .5).addScaledVector(q.right, -.35), q.hand, .24, sm(t, .12, .16) * (1 - sm(t, .27, .36))];
    if (at(.21)) { const o = this.front(q, 1.7); ognie(G, [[o.x, o.z, .8, 6.8], [o.x - q.right.x * .8, o.z - q.right.z * .8, .6, 4.6, .03]], { life: .36, n: 5, from: q.pos, out: .1 }); fala(o.x, o.z, .8); this.flash(o.clone().setY(1.8), q, 1.1); G.camKick?.(-2.4, 0); iskry(G, o.setY(.6), { n: 26, dir: UP, speed: 13, up: 7, size: .19, life: .45, gravity: 5 }); }
    if (at(.29)) luk(G, this.blade.sweep(.135), { push: 2, rise: .7, fly: V(0, .9, 0), H: 3.2, n: 13, life: .32, lift: 1.1 });
  },
  r_lot1(at, t, q) {
    const { G } = this; if (at(.045)) { rozbryzg(G, q.hand, q.right.clone().negate(), { R: 1.1, n: 9, w: .14, life: .24, push: 1.4 }); iskry(G, q.hand, { n: 14, dir: q.right.clone().negate(), speed: 11, up: 1, size: .16, life: .35 }); }
    if (at(.155)) this.flash(this.front(q, 1.4, 1.2), q, .8); if (at(.195) || at(.305)) luk(G, this.blade.sweep(.12), { push: 1.5, fly: q.fwd.clone().multiplyScalar(.9), H: 2.4, n: 11, life: .27, lift: .1 });
  },
  r_lot2(at, t, q) {
    const { G } = this; if (at(.16)) this.flash(this.front(q, 1.4, 1.2), q, .8);
    if (at(.25)) { luk(G, this.blade.sweep(.15), { push: 2, fly: q.fwd.clone().multiplyScalar(1.3), H: 3, n: 14, life: .3, lift: .2 }); iskry(G, this.front(q, 2, .6), { n: 18, dir: q.fwd.clone().setY(-.6), speed: 13, up: 0, size: .18, life: .35 }); }
  },
  r_lot3(at, t, q) { const { G } = this; for (const x of [.24, .36, .48]) if (at(x)) { luk(G, this.blade.sweep(.115), { push: 1.8, H: 2.5, n: 12, life: .27, lift: .5, rise: .5 }); this.flash(this.front(q, 1.2, 1), q, .55); } },
  r_spad(at, t, q, dt) { if (at(.13)) { this.M.glos('spad'); this.G.camKick?.(2.4, 0); } if (t > .13) { const n = perFrame(.7, dt); if (n) iskry(this.G, q.tip, { n: 3 * n, dir: UP, speed: 5, up: 2, size: .15, life: .3, gravity: 0 }); } },
  r_wbicie(at, t, q) { if (at(.045)) rozbryzg(this.G, q.hand.clone().setY(.08), UP, { R: 1.4, n: 9, w: .16, life: .28, push: .5 }); },
  r_grad(at, t, q) {
    const n = t < .13 ? 0 : 1 + Math.floor((t - .13) / .075); if (n <= (this.n ?? 0)) return; this.n = n; const { G } = this, k = n % 2, c = this.front(q, 1.7, 1.5), s = rnd(-.45, .45);
    luk(G, fan(c, q, k ? .9 + s : 2.2 + s, k ? 3.7 + s : -.6 + s, .8, 2.1), { push: 1.1, fly: q.fwd.clone().multiplyScalar(1.4), H: 2, n: 9, life: .21, inner: .30, lift: 0 }); if (k) iskry(G, this.front(q, 2.4, 1.4), { n: 7, dir: q.fwd, speed: 12, up: 2, size: .16, life: .3 }); if (n % 4 === 1) this.flash(this.front(q, 1.8, 1.4), q, .45);
  },
  r_gradk(at, t, q) {
    const { G } = this; if (at(.13)) { this.M.glos('gradk'); rozbryzg(G, q.hilt, q.fwd, { R: 1, n: 9, w: .14, life: .24, push: 1.5 }); }
    if (at(.17)) { this.spot = this.target(q, 4.6); grot(G, q.hilt, this.spot.clone().addScaledVector(q.fwd, 1.4), { w: .55, len: 4.6, dur: .06, stay: .15 }); G.camKick?.(-3, 0); }
    if (t > .16 && t < .4) this.rope = [q.hand, q.hand.clone().lerp(q.hilt, .5).add(V(0, .12, 0)), q.hilt, .2, sm(t, .16, .19) * (1 - sm(t, .32, .37))];
    if (at(.225) && this.spot) { rozbryzg(G, this.spot, q.fwd, { R: 2.4, n: 13, w: .26, life: .32, push: 1 }); iskry(G, this.spot, { n: 26, dir: q.fwd, speed: 15, up: 3, size: .2, life: .42 }); this.flash(this.spot, q, 1.1); }
  },
  r_doskok(at, t, q) {
    const { G } = this; if (at(.035)) { this.spot = this.target(q, 7, 16); rozbryzg(G, this.spot, q.fwd.clone().negate(), { R: 1.2, n: 9, w: .15, life: .3, push: .4 }); G.camKick?.(3, 0); }
    if (this.spot && t < .3) this.rope = [this.spot, this.spot.clone().lerp(q.hand, .5).add(V(0, -.25, 0)), q.hand, .22, sm(t, .035, .07) * (1 - sm(t, .20, .27))];
    if (at(.275)) { const o = this.front(q, 1.4); pas(G, o, q.fwd, { len: this.reach(o, 4.5), H: 2.6, run: .06, life: .28, cool: 4.4, wide: .9 }); fala(o.x, o.z, .7); this.flash(o.setY(1.6), q); G.camKick?.(-4, 0); }
    if (at(.325)) { luk(G, this.blade.sweep(.12), { push: 2.1, fly: q.fwd.clone().multiplyScalar(.9), rise: .15, H: 3, n: 13, life: .32, lift: .5 }); iskry(G, this.front(q, 2, .8), { n: 22, dir: q.fwd.clone().setY(.5), speed: 14, up: 4, size: .19, life: .42 }); }
  },
  r_zrywc(at, t, q, dt) {
    const { G } = this; if (t > .03 && t < .3) { const n = perFrame(.9, dt); if (n) iskry(G, q.hand.clone().setY(.1), { n: 5 * n, dir: q.fwd.clone().negate().setY(.7), speed: 7, up: 3, size: .16, life: .32, spread: .1 }); }
    if (at(.2)) this.flash(this.front(q, 1.5, .9), q); if (at(.285)) { luk(G, this.blade.sweep(.14), { push: 2.8, rise: .45, fly: q.fwd.clone().multiplyScalar(.9), H: 3, n: 17, life: .34, lift: .5 }); iskry(G, this.front(q, 2, .6), { n: 24, dir: q.right.clone().negate().addScaledVector(q.fwd, .8), speed: 15, up: 2, size: .19, life: .42 }); fala(q.pos.x + q.fwd.x * 2, q.pos.z + q.fwd.z * 2, .6); }
  },
  r_ostrzy(at, t, q, dt) {
    const { G } = this, n = t > .08 ? perFrame(.45, dt) : 0; if (at(.06)) this.M.ladunek(); if (n) iskry(G, q.hand, { n: 3 * n, dir: V().subVectors(q.tip, q.hilt).normalize(), speed: 4, up: 1.5, size: .13, life: .28, gravity: -1, spread: .08, pal: this.gold ? ZLOTO : ZAR });
    if (at(.5)) { rozbryzg(G, q.tip, V().subVectors(q.tip, q.hilt).normalize(), { R: .75, n: 8, w: .10, life: .22, push: .7, pal: ZLOTO }); iskry(G, q.tip, { n: 14, speed: 6, up: 2, size: .17, life: .35, pal: ZLOTO }); G.fx.light(q.tip, 0xffb040, 9, .16); }
  },
  r_wybicie(at, t, q) {
    const { G } = this, best = !!this.M.cur?.perfect, pal = best ? ZLOTO : ZAR; if (at(.15)) { const c = this.front(q, 1.7, 1.6); if (best) { this.glow(c, 1.6); G.camKick?.(-3.6, 0); } else this.flash(c, q); }
    if (at(.205)) { luk(G, this.blade.sweep(.135), { push: best ? 3 : 2.1, rise: .55, fly: q.fwd.clone().multiplyScalar(.9).setY(.8), H: best ? 4.8 : 3.1, n: best ? 18 : 12, life: best ? .38 : .31, lift: 1.1, pal }); iskry(G, this.front(q, 1.8, 1.4), { n: best ? 40 : 18, dir: q.fwd.clone().setY(1.2), speed: best ? 17 : 12, up: 5, size: .2, life: .45, pal }); if (best) { const o = this.front(q, 2.4); ognie(G, [[o.x, o.z, 1, 8]], { life: .38, n: 7, from: q.pos, out: .2, pal }); } }
  },
  r_kontra(at, t, q) {
    const { G } = this; if (at(.02)) { iskry(G, q.hilt, { n: 16, speed: 8, up: 2, size: .17, life: .32, pal: ZLOTO }); }
    if (at(.15)) { this.spot = this.target(q, 4, 9); grot(G, q.base, this.spot.clone().addScaledVector(q.fwd, 1.8), { w: .8, len: 7, dur: .05, stay: .22, pal: ZLOTO }); }
    if (at(.18) && this.spot) { rozbryzg(G, this.spot, q.fwd, { R: 4.4, n: 15, w: .42, life: .38, push: .7, pal: ZLOTO }); luk(G, fan(this.spot.clone().addScaledVector(q.fwd, -.5), q, 2.6, -.5, 1.2, 3), { push: 1.6, H: 3.4, n: 12, life: .34, lift: .2, pal: ZLOTO }); iskry(G, this.spot, { n: 40, dir: q.fwd, speed: 18, up: 3, size: .22, life: .5, pal: ZLOTO }); this.glow(this.spot, 1.8); G.camKick?.(-5, 0); }
  },
  r_widma(at, t, q) {
    const { G } = this; if (at(.10)) { this.spot = q.hand.clone().setY(.05); rozbryzg(G, this.spot, UP, { R: 1.1, n: 9, w: .14, life: .26, push: .8 }); }
    if (this.spot && t > .1) this.rope = [this.spot, this.spot.clone().lerp(q.hand, .55).addScaledVector(q.right, -.3), q.hand, .2, sm(t, .11, .15) * (1 - sm(t, .27, .36))];
    if (at(.22)) this.flash(this.front(q, 1.6, 1.3), q); if (at(.28)) { luk(G, this.blade.sweep(.135), { push: 2, rise: .5, fly: q.fwd.clone().multiplyScalar(.9).addScaledVector(q.right, -.5), H: 2.8, n: 15, life: .33, lift: .6 }); iskry(G, this.front(q, 1.8, 1.2), { n: 18, dir: q.right.clone().negate().addScaledVector(q.fwd, .6), speed: 14, up: 2, size: .18, life: .4 }); }
  },
  r_wir(at, t, q) {
    const { G } = this; if (at(.2)) { G.camKick?.(3, .008); rozbryzg(G, q.pos.clone().setY(q.pos.y + .1), UP, { R: 1.7, n: 11, w: .18, life: .3, push: .4 }); }
    [.29, .47, .65, .83, 1.01].forEach((x, i) => { if (at(x)) { luk(G, arc(q.pos.clone().setY(q.pos.y + .5 + i * .55), { fwd: this.lens(), right: V().crossVectors(this.lens(), UP) }, -2, 2, 1.5 - i * .08, 3.5 - i * .3, 1.3, 34), { push: 1.7, rise: .95, H: 2.8, n: 14, life: .32, lift: .9 }); this.flash(this.front(q, 1.4, 1.4), q, .6); if (i % 2) iskry(G, q.tip, { n: 12, speed: 11, up: 3, size: .17, life: .36 }); } });
    if (at(1.10)) { G.camKick?.(2.6, 0); }
  },
  r_wirk(at, t, q) {},
  r_przeb(at, t, q, dt) {
    const { G } = this; if (at(.05)) { rozbryzg(G, q.neck, UP, { R: .8, n: 7, w: .12, life: .26, push: .7 }); } if (at(.2)) { rozbryzg(G, q.hilt, V().subVectors(q.tip, q.hilt).normalize(), { R: .8, n: 8, w: .11, life: .24, push: 1.2 }); }
    if (t > .18 && t < .3) { const n = perFrame(.6, dt); if (n) iskry(G, q.tip, { n: 3 * n, speed: 4, up: 2, size: .14, life: .26, gravity: -2, spread: .15 }); }
    if (at(.305)) { G.camKick?.(5, 0); rozbryzg(G, q.tip, q.fwd, { R: 1.3, n: 9, w: .16, life: .22, push: 1.2 }); }
    if (at(.46)) { iskry(G, q.pos.clone().setY(q.pos.y + .15), { n: 18, dir: q.fwd.clone().setY(.4), speed: 11, up: 2, size: .17, life: .36, spread: .3 }); G.camKick?.(-3, 0); } if (at(.77)) { play('zar'); rozbryzg(G, q.hand, UP, { R: .7, n: 8, w: .1, life: .24, push: .6 }); G.fx.light(q.hand, 0x8a4cff, 12, .15); }
  },
  /** Złote światło idealnego ciosu i kontry. */
  glow(c, k = 1) { this.G.fx.light(c, 0xffa030, 5 * k, .15); },

  // ---------- efekty zasad z wrecz.js (grają też przy starych animacjach)
  /** Wbicie ostrza z góry: płomienie dwoma kręgami, poszarpanymi, więc nie wyglądają jak zapowiedź ataku. */
  upadek(at, R) {
    const { G, M } = this, o = at.clone().setY(0), q = this.read(); play('wbicie'); pekniecie(G, o, R * 1.6, { grow: .07, hold: .08, heal: .45 }); fala(o.x, o.z, 1); wstrzas(o.x, o.z, .7); rozbryzg(G, o.clone().setY(.12), UP, { R: R * .6, n: 12, w: .22, life: .32, push: .6 });
    iskry(G, o.clone().setY(.3), { n: 26, speed: 13, up: 8, size: .21, life: .5, gravity: 7, spread: .4 }); this.flash(o.clone().setY(1.6), q, 1.1); G.camKick?.(-4, 0);
    [[.02, .5, 6, 4.4], [.07, .95, 9, 5.2]].forEach(([t, k, n, h]) => M.later.push({ t, fn: () => this.krag(o, G.player, q, R * k, n, h, 0, false) }));
  },
  /** Ogniste widmo wstaje z posadzki, tnie i rozsypuje się. */
  wstaje(at) { ognie(this.G, [[at.x, at.z, .7, 4]], { life: .34, n: 5 }); iskry(this.G, at.clone().setY(.3), { n: 12, dir: UP, speed: 8, up: 4, size: .16, life: .4 }); },
  tnie(at, fwd, i) { const q = { fwd, right: V(-fwd.z, 0, fwd.x) }, s = i === 1 ? -1 : 1; luk(this.G, arc(at.clone().setY(at.y + 1.4), q, -1.3 * s, 1.25 * s, 1, 3, .5), { push: 1.8, rise: .75, fly: fwd.clone().multiplyScalar(.9), H: 2.9, n: 12, life: .32, lift: .8 }); this.G.fx.light(at.clone().addScaledVector(fwd, 1).setY(at.y + 1.6), 0x8a4cff, 12, .13); },
  znika(at) { iskry(this.G, at, { n: 22, dir: UP, speed: 6, up: 3, size: .18, life: .45, gravity: -1, spread: .7 }); jezyki(this.G, Array.from({ length: 6 }, (_, i) => ({ p: at.clone().add(V(rnd(-.35, .35), rnd(-.9, .3), rnd(-.35, .35))), h: rnd(.9, 1.7), w: rnd(.1, .17), lag: rnd(0, .05), life: rnd(.2, .32), lean: V(0, .2, 0) }))); },
  /** Przebicie: lont na posadzce między dwoma punktami toru; tli się, aż mag zaciśnie pięść. */
  lont(a, b) { const d = V().subVectors(b, a).setY(0), len = d.length(); if (len > .2) pas(this.G, a.clone().setY(0), d.normalize(), { len, H: .75, run: .04, life: .4, cool: 1.5, wide: .55 }); },
  /** Trzy rozcięcia na Królu po przelocie. */
  rozcina(c, a, right) { const u = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a)); grot(this.G, c.clone().addScaledVector(u, -4.2), c.clone().addScaledVector(u, 4.2), { w: .62, len: 7.5, dur: .06, stay: .2 }); iskry(this.G, c, { n: 16, dir: u, speed: 14, up: 1, size: .19, life: .38 }); },
  /** Jeden słup wybuchającego lontu. */
  wybuch(o, last, k) { const { G } = this; ognie(G, [[o.x, o.z, last ? 1.3 : .8, last ? 9 : rnd(4.6, 7)]], { life: last ? .46 : .4, n: last ? 9 : 5 }); if (k % 2 === 0 || last) iskry(G, o.clone().setY(.5), { n: last ? 30 : 9, dir: UP, speed: 13, up: 6, size: .2, life: .45, gravity: 5 }); if (k % 5 === 0 || last) G.fx.light(o.clone().setY(2), 0x8a4cff, last ? 24 : 12, .16); if (last) { fala(o.x, o.z, 1); G.camKick?.(-4, 0); } },
};
/** Trapez: rośnie od a do b, gaśnie od c do d. */
export const trap = (t, L) => L ? sm(t, L[0], L[1]) * (1 - sm(t, L[2], L[3])) : 0;
