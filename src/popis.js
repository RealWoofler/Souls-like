import * as THREE from 'three';
import { play } from './audio.js?v=5c2f010f';
import { perFrame } from './iskry.js?v=5c2f010f';
import { CHARGE } from './spells.js?v=5c2f010f';
import { ZAR, Wstega, Pasmo, Pochodnia, luk, jezyki, wyrwa, rozbryzg, iskry, pas, ognie, dym, pekniecie, grot } from './rysy.js?v=5c2f010f';
import { fala, wstrzas } from './sala.js?v=5c2f010f';
import { ruchy, RUCHY, ZLOTO, trap } from './popis_ruchy.js?v=5c2f010f';

/**
 * Choreografia efektów combo ostrzem (ruchy: modele/mag_ruchy.py, zasady: wrecz.js, same efekty: rysy.js).
 *   1  lewa dłoń szarpie ogień z karku, za nim idzie szerokie cięcie, z którego płomienie lecą dalej w bok
 *   2  ostrze w lewej ręce tnie od posadzki w górę i wyrywa z niej ogień
 *   3  lewa dłoń rozrywa powietrze w płonącą wyrwę, prawa ją przebija: wyrwa bucha, a z boków wylatują ostrza z ognia prosto w Króla
 *   4  ogień z karku spływa na ostrze, wbite w posadzkę wyrzuca płomienie na zewnątrz, krąg za kręgiem
 * Pozostałe ruchy ostrza mają swoje efekty w popis_ruchy.js.
 * Każdy cios to jeden krótki rozbłysk: ostry początek w chwili trafienia, strzępy, i po 0,25-0,4 s jest czysto. Nic nie wisi do następnego ciosu, więc maga i zapowiedzi Króla widać przez całe combo.
 * Ostrze płonie przez całe combo (aura, plomien.js), a ogień w karku przygasa, gdy mag go używa.
 * Wszystko jest liczone po ułożeniu maga w tej klatce (frame), więc smuga nie zostaje za ostrzem.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), { clamp, smoothstep: sm } = THREE.MathUtils, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
/** Kiedy (w sekundach ciosu) ostrze zostawia smugę. */
const TRAIL = [[.115, .29], [.185, .31], [.215, .33], [.07, .52]];

export class Popis {
  constructor(M) { this.M = M; this.i = -1; this.k = null; }
  get G() { return this.M.G; }
  make() { if (this.blade) return; this.blade = new Wstega(); this.heat = new Wstega(undefined, { win: .19, out: .42 }); this.whip = new Wstega(undefined, { win: .15, out: .5 }); this.hand = new Pochodnia(5, 3); this.stream = [new Pasmo(5), new Pasmo(9)]; this.hot = this.burnK = this.handK = 0; }

  /** Zaczyna się cios i (0-3). */
  start(i) { this.make(); this.k = null; this.i = i; this.t = -1; this.drop(); }
  /** Zaczyna się inny ruch ostrza; który to klip i jaka chwila, mówi wrecz.js (now), a jego efekty są w popis_ruchy.js. */
  go() { this.make(); this.i = -1; this.k = ''; this.t = -1; this.drop(); }
  /** Cios przerwany albo skończony: smugi gasną, a wyrwa się dopala. */
  end() { this.i = -1; this.k = null; this.spot = this.rope = null; this.drop(); }
  /** Wyrwa, której mag nie zdążył przebić, dopala się sama. */
  drop() { this.pane?.close(); this.pane = null; }
  clear() { this.i = -1; this.k = this.spot = this.rope = null; this.pane = null; this.hot = this.burnK = this.handK = 0; if (!this.blade) return; for (const w of [this.blade, this.heat, this.whip]) w.clear(); this.hand.hide(); this.stream.forEach((s) => s.hide()); if (this.G.player) this.G.player.fireDim = this.G.player.bladeFire = 0; }

  /** Miejsca na magu w tej klatce, w świecie. */
  read() {
    const p = this.G.player, R = p.ruch, f = p.mFace ?? p.face; p.mesh.updateMatrixWorld(true);
    const hand = R?.shown && R.Pt.palce1 ? p.mesh.localToWorld(R.Pt.palce1.clone()) : p.foreL.localToWorld(V(0, -.27, 0));
    return { pos: p.pos.clone(), base: p.miecz.localToWorld(V(.02, .5, 0)), hilt: p.miecz.localToWorld(V(.02, .1, 0)), tip: p.miecz.localToWorld(V(.02, 1.56, 0)), hand, neck: p.head.localToWorld(V(0, .1, 0)), fwd: V(-Math.sin(f), 0, -Math.cos(f)), right: V(Math.cos(f), 0, -Math.sin(f)) };
  }

  /** Klatka po ułożeniu ciała (player.js). */
  frame(dt) {
    if (!this.blade) return; const { player: p, scene, boss } = this.G, C = this.M.cur, i = this.i, on = i >= 0 && C && C.i === i && this.M.byRig, N = this.k != null ? this.M.now(dt) : null, D = N && RUCHY[N[0]], hot = p.blade > .5 && this.M.riposte > 0; this.rope = null;
    if (N && N[0] !== this.k) { this.k = N[0]; this.t = -1; this.n = 0; if (N[0] !== 'wbicie' && N[0] !== 'gradk') this.spot = null; } else if (!N && this.k != null) { this.k = null; this.spot = null; }
    if (!on && !D && !hot && !this.blade.mesh.visible && !this.heat.mesh.visible && !this.whip.mesh.visible && this.burnK <= 0 && !this.hand.mesh.visible) return;
    const q = this.read(), t = D ? N[1] : on ? C.t + dt : 0, was = this.t, at = (x) => (on || D) && was < x && t >= x; if (on || D) this.t = t; else if (i >= 0) this.end();
    if (boss.hp <= 0) this.drop();
    const [a, b] = D?.trail ?? TRAIL[i] ?? [9, 9], cut = (on || D) && t >= a && t <= b; this.dye(hot || this.k === 'kontra' || (this.k === 'wybicie' ? !!C?.perfect : this.k === 'ostrzy' && t >= CHARGE.from && t <= CHARGE.to)); this.blade.update(cut && i < 3, q.base, q.tip, dt, scene); this.heat.update(cut && i === 3, q.base, q.tip.clone().lerp(q.hilt, -.55 * this.hot), dt, scene);
    { const d = V().subVectors(q.hand, q.neck); d.y *= .25; d.normalize(); this.whip.update(on && i === 0 && t > .03 && t < .165 || D?.whip && t > D.whip[0] && t < D.whip[1], q.hand, q.hand.clone().addScaledVector(d, D ? 1.5 : .4 + 1.5 * sm(t, .03, .10)), dt, scene); }
    if (D) this['r_' + N[0]](at, t, q, dt); this.burn(dt, on ? i : -1, t, q, D, hot); if (on) this['cios' + (i + 1)](at, t, q, dt);
  }

  /** Złoty ogień na ostrzu: okno idealnego wybicia, samo idealne wybicie, okno kontry i kontra. */
  dye(gold) { if (gold === this.gold) return; this.gold = gold; ['uCol', 'uHot'].forEach((k, i) => this.blade.mesh.material.uniforms[k].value.set(...(gold ? ZLOTO : ZAR)[i])); }

  // ---------- cztery ciosy
  cios1(at, t, q, dt) {
    if (at(.034)) { this.G.fx.light(q.neck, 0x7a3cff, 4, .2); this.G.camKick?.(1.2, -.006); rozbryzg(this.G, q.neck, UP, { R: .9, n: 7, w: .13, life: .3, push: .8 }); }
    if (at(.10)) { iskry(this.G, q.hand.clone().addScaledVector(q.fwd, .8), { n: 16, dir: q.fwd, speed: 11, up: 1, size: .15, life: .45, gravity: 1 }); fala(q.pos.x, q.pos.z, .35); }
    if (at(.285)) { const c = q.pos.clone().addScaledVector(q.fwd, 1.5).setY(q.pos.y + 1.2); luk(this.G, this.blade.sweep(t - .135, 0), { push: 1.7, rise: .85, fly: q.fwd.clone().multiplyScalar(.8).addScaledVector(q.right, -.6), H: 2.6, n: 16, life: .34, lift: .7 }); this.flash(c, q); iskry(this.G, c, { n: 22, dir: q.right.clone().multiplyScalar(-1).addScaledVector(q.fwd, .5), speed: 15, up: 2, size: .19, life: .42, gravity: 2, spread: .7 }); }
  }
  cios2(at, t, q) {
    if (at(.185)) { // czubek dotyka posadzki: ogień wyskakuje z niej za ostrzem
      const o = q.pos.clone().addScaledVector(q.right, -1.35).addScaledVector(q.fwd, -.7), d = this.toward(o, q.fwd); pas(this.G, o, d, { len: this.reach(o, 5.5), H: 1.7, run: .09, life: .28, cool: 4.2, wide: .8 }); fala(o.x, o.z, .5); iskry(this.G, o.clone().setY(.2), { n: 18, dir: d.clone().setY(.9).normalize(), speed: 10, up: 4, size: .17, life: .42 }); this.G.camKick?.(-1, .008);
    }
    if (at(.30)) { const c = q.pos.clone().addScaledVector(q.fwd, 1.5).setY(q.pos.y + 1.7); luk(this.G, this.blade.sweep(t - .19, 0), { push: 3, rise: 1.05, fly: V(0, .5, 0).addScaledVector(q.right, -.7), H: 4, n: 16, life: .36, lift: 1.3, inner: .2 }); this.flash(c, q); iskry(this.G, c, { n: 22, dir: V(0, 1, 0).addScaledVector(q.right, .4), speed: 13, up: 4, size: .19, life: .45, gravity: 2, spread: .6 }); }
  }
  cios3(at, t, q) {
    if (at(.128)) { const o = q.pos.clone().addScaledVector(q.fwd, 1.55).setY(q.pos.y + .02); this.pane = wyrwa(this.G, o, q.fwd, { w: 1, h: 3.3 }); fala(o.x, o.z, .4); iskry(this.G, o.clone().setY(.4), { n: 18, speed: 5, up: 7, size: .15, life: .5, gravity: 0, spread: .8 }); }
    if (at(.262)) {
      const c = q.pos.clone().addScaledVector(q.fwd, 1.6).addScaledVector(q.right, .32).setY(q.pos.y + 1.42), { G } = this; if (this.pane) { this.pane.boom(); this.pane = null; }
      // strzępy wyrwy lecą na boki i do przodu, najdłuższe tam, dokąd szła lewa dłoń
      const L = []; for (let i = 0; i < 13; i++) { const s = i % 5 < 3 ? -1 : 1, a = rnd(-.15, .95), d = q.right.clone().multiplyScalar(s * Math.cos(a)).addScaledVector(UP, Math.sin(a)).addScaledVector(q.fwd, .55).normalize(); L.push({ p: c.clone().addScaledVector(d, .15), d, h: (s < 0 ? 2.7 : 2) * rnd(.5, 1.1), w: rnd(.15, .25), lag: rnd(0, .025), life: rnd(.2, .32), lean: q.fwd.clone().multiplyScalar(.5).add(V(0, .2, 0)) }); } jezyki(G, L, { rate: 30 });
      iskry(G, c, { n: 34, dir: q.fwd.clone().multiplyScalar(1.1).setY(.15), speed: 17, up: 1.5, size: .2, life: .45, gravity: 1, spread: .5 }); this.flash(c, q, 1.3); G.camKick?.(-3.2, 0); this.sides(q, c);
    }
  }
  /** Krótkie światło w chwili trafienia: na magu, Królu i posadzce. */
  flash(c, q, k = 1) { this.G.fx.light(c.clone().addScaledVector(q.fwd, .6).setY(q.pos.y + 1.5), 0x8a4cff, 26 * k, .15); }
  /** Ostrza z ognia z obu stron: po dwa, prosto w Króla (albo przed siebie). */
  sides(q, c) {
    const { G, M } = this, B = G.boss, to = M.near(6) ? B.center.clone().setY(clamp(B.center.y, 1.4, 3.2)) : c.clone().addScaledVector(q.fwd, 6);
    [[-1, 0], [1, .05]].forEach(([s, lag]) => { for (const k of [0, 1]) M.later.push({ t: .012 + lag + k * .02, fn: () => { const a = q.pos.clone().addScaledVector(q.right, s * (5.2 - k * 1.2)).addScaledVector(q.fwd, .6 - k * .8).setY(q.pos.y + .9 + k * 2.3), b = to.clone().addScaledVector(q.right, -s * .9).add(V(0, .5 - k * .7, 0)), d = V().subVectors(b, a).normalize(); grot(G, a, b, { w: k ? .34 : .48, len: k ? 4.6 : 6 }); rozbryzg(G, a, d, { R: 1.2, n: 7, w: .15, life: .3, push: .9 }); M.later.push({ t: .09, fn: () => iskry(G, b, { n: 9, dir: d, speed: 9, up: 2, size: .16, life: .4 }) }); } }); });
  }
  cios4(at, t, q, dt) {
    const { G } = this;
    if (at(.07)) { G.fx.light(q.neck, 0x7a3cff, 7, .45); }
    if (at(.155)) { fala(q.pos.x, q.pos.z, .5); rozbryzg(G, q.pos.clone().setY(.1), UP, { R: 1.3, n: 10, w: .16, life: .34, push: .5 }); G.camKick?.(3.5, .01); }
    if (t > .16 && t < .48) { const n = perFrame(.55, dt); if (n) iskry(G, q.tip, { n: 3 * n, speed: 3, up: 1, size: .13, life: .45, gravity: -2, spread: .2 }); }
  }
  /**
   * Żar ostrza, płonąca dłoń i pasmo z karku. burnK: ogień na ostrzu przez całe combo, hot: dodatkowy żar finału.
   * Ogień w karku oddaje tyle, ile mag bierze: krótko w pierwszym i trzecim ciosie, prawie wszystko w finale, a potem wraca.
   */
  burn(dt, i, t, q, D = null, ready = false) {
    const on = i === 3, go = (v, want, up, down) => { v += (want - v) * (1 - Math.exp(-(want > v ? up : down) * dt)); return v < .02 && !want ? 0 : v; }; this.hot = go(this.hot, D ? trap(t, D.hot) : on ? (t < .497 ? sm(t, .10, .36) : 1 - sm(t, .54, .80)) : 0, 30, on ? 26 : 14);
    this.burnK = go(this.burnK, D ? 1 : i < 0 ? ready ? .85 : 0 : i === 0 ? sm(t, .06, .14) : 1, 22, 8); this.handK = go(this.handK, D ? trap(t, D.hand) : i === 0 ? sm(t, .02, .05) * (1 - sm(t, .22, .34)) : i === 2 ? sm(t, .04, .09) * (1 - sm(t, .26, .36)) : 0, 34, 12);
    const { scene, player: p } = this.G, up = V().subVectors(q.tip, q.hilt); // sama klinga płonie aurą (plomien.js), która bierze żar z hot i burnK
    p.bladeFire = this.burnK; this.hand.set(scene, q.hand, q.hand.clone().add(V(0, .12, 0)), .11, .62, this.handK, dt); const s = on ? sm(t, .07, .13) * (1 - sm(t, .36, .47)) : 0, pull = i === 0 ? sm(t, .02, .05) * (1 - sm(t, .11, .17)) * .8 : 0;
    const flow = D ? trap(t, D.pull) : 0; p.fireDim = D ? .25 + ((D.dim ?? .25) - .25) * (D.pull ? Math.max(flow, trap(t, D.hot)) : 1) : i < 0 ? 0 : i === 0 ? .8 * sm(t, .02, .08) * (1 - sm(t, .24, .4)) : i === 2 ? .6 * sm(t, .05, .12) * (1 - sm(t, .3, .45)) : on ? .97 * sm(t, .08, .2) * (1 - sm(t, .62, .9)) : .25;
    this.stream.forEach((f, k) => { if (this.rope && !k) return f.set(scene, ...this.rope, dt); const to = i === 0 || D?.to === 'dlon' ? q.hand : q.hilt.clone().addScaledVector(up, .35), m = q.neck.clone().lerp(q.hilt, .5).lerp(q.hand, i === 0 ? .5 : t < .2 ? .7 : .2); m.y += .28 - k * .4; f.set(scene, q.neck, m, to, .21 - k * .05, Math.max(s, pull, flow), dt); });
  }

  /** Kierunek rozcięcia: w Króla, gdy jest blisko, inaczej przed siebie. */
  toward(o, fwd) { const B = this.G.boss; if (!this.M.near(8)) return fwd.clone(); const d = V(B.pos.x - o.x, 0, B.pos.z - o.z); return d.lengthSq() < .5 ? fwd.clone() : d.normalize(); }
  /** Rozcięcie nie wychodzi poza arenę. */
  reach(o, len) { return Math.min(len, Math.max(3, 30 - Math.hypot(o.x, o.z) * .6)); }

  /** Moment trafienia (wrecz.js): finał. hit: czy sięgnął Króla. Kręgi idą od miejsca wbicia na zewnątrz i każdy dokłada swoje obrażenia. */
  finale(hit) {
    const { G, M } = this, { fx, player: p } = G, q = this.read(), o = q.hilt.clone().lerp(q.tip, .7).setY(0); play('final');
    pekniecie(G, o, 8.5, { grow: .10, hold: .12, heal: .55 }); fala(o.x, o.z, 1.2); wstrzas(o.x, o.z, 1); G.world.sala?.scare(o, .9); G.world.tafla?.gold?.scare(o, .9);
    rozbryzg(G, o.clone().setY(.12), UP, { R: 2.8, n: 13, w: .26, life: .36, push: .7 }); iskry(G, o.clone().setY(.4), { n: 30, speed: 15, up: 9, size: .24, life: .6, gravity: 6, spread: .4 }); ognie(G, [[o.x, o.z, 1.1, 8.5]], { life: .4, n: 9, from: p.pos, out: .1 }); fx.light(o.clone().setY(2.2), 0x8a4cff, 26, .24); fx.shake(.34); G.camKick?.(-5, 0);
    KREGI.forEach(([t, r, n, h], k) => M.later.push({ t, fn: () => this.krag(o, p, q, r, n, h, k, hit) }));
  }
  /** Jeden krąg finału: poszarpany, więc nie wygląda jak znacznik ataku na posadzce. */
  krag(o, p, q, r, n, h, k, hit) {
    const { G, M } = this, B = G.boss, L = [], S = [], a0 = rnd(0, TAU); for (let i = 0; i < n; i++) { const a = a0 + (i + rnd(-.32, .32)) / n * TAU, R = r * rnd(.78, 1.22), x = o.x + Math.sin(a) * R, z = o.z + Math.cos(a) * R, back = (x - p.pos.x) * -q.fwd.x + (z - p.pos.z) * -q.fwd.z; if (back > .1) continue; /* nic nie wstaje między kamerą a magiem */ L.push([x, z, rnd(.6, .95), h * rnd(.62, 1.15), rnd(0, .03)]); S.push(V(x, .5, z)); }
    if (L.length) { ognie(G, L, { from: o, life: .42, n: 4, out: .5 }); iskry(G, S, { n: 20, speed: 6, up: 12, size: .19, life: .6, gravity: 2, spread: .6 }); if (k === 2) dym(G, S.filter((_, i) => i % 3 === 0).map((c) => [c, 2, .16]), { life: .55 }); }
    fx3(G, o, r); if (hit && !B.away && B.hp > 0) M.deal([B.center.clone()], RIFT, 0, false, FIRE, 0, 'Płomienie');
  }
}
const fx3 = (G, o, r) => { G.fx.light(o.clone().setY(1.2 + r * .4), 0x8a4cff, 16, .16); G.fx.shake(.05); };
/** Kręgi finału: [kiedy, promień, ile płomieni, wysokość]. */
const KREGI = [[.05, 1.9, 6, 6.6], [.105, 3.8, 9, 7.6], [.16, 6, 12, 5.4]];
Object.assign(Popis.prototype, ruchy);
export const RIFT = 7; // obrażenia jednego kręgu w finale
export const FIRE = [1.7, .8, 3.6]; // kolor trafień płomieniem: zamiast kulek sypią się iskry (wrecz.js, deal)
