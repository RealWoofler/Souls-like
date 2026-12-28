import * as THREE from 'three';
import { ARENA_R } from './world.js?v=a45a8ec4';
import { Odlamki } from './kulki.js?v=a45a8ec4';

const MAX = 400, BOOM = .3, DIE = .35; // sekundy: rozprysk po trafieniu i rozpad za krawędzią areny
const still = new THREE.Vector3(0, 0, 1);

/** Kule bossa. Tu są zasady, wygląd jest w kulki.js. `gone` to resztki kul, których już nie ma: tylko rysunek, nie ranią. */
export class Orbs {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.gone = []; this.back = new Map(); this.made = 0;
    this.look = new Odlamki(MAX + 240); // zapas na resztki i kule odbite
    G.scene.add(this.look.group);
  }

  spawn(x, y, z, vx, vz, dmg = 12) {
    if (this.list.length < MAX) this.list.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, 0, vz), dmg, t: 0, pulled: false, seed: this.made++ * .618 % 1 });
  }

  nearest(from, max) {
    let best = null, bd = max;
    for (const o of this.list) { const d = o.p.distanceTo(from); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  /** Zostawia po kuli resztkę: pop = groty rozlatują się na boki, bez pop = rozpada się w locie (krawędź areny, pożarta przez słońce). */
  fade(o, pop) { this.gone.push({ p: o.p.clone(), v: o.v.clone(), seed: o.seed, t: o.t, k: 0, pop, back: o.back || 0 }); }

  kill(o, pop = true) {
    const i = this.list.indexOf(o);
    if (i < 0) return;
    this.list.splice(i, 1); this.fade(o, pop);
    if (pop) this.G.fx.burst(o.p, { n: 8, color: [2.6, .5, .5], speed: 6, size: .2, life: .35 });
  }

  /** Mag odbił kulę: znika z listy, a pocisk zaklęć przejmuje jej wygląd (ten sam pęk grotów, tylko fioletowy). */
  turn(o) {
    const i = this.list.indexOf(o); if (i >= 0) this.list.splice(i, 1);
    return { seed: o.seed, t: Math.max(o.t, .32) };
  }

  update(dt) {
    const { player } = this.G;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      o.t += dt;
      o.p.addScaledVector(o.v, dt);
      // kule schodzą na wysokość gracza, żeby lot był czytelny zza pleców
      if (!o.pulled) o.p.y += (1.15 - o.p.y) * (1 - Math.exp(-4 * dt));
      if (o.p.distanceTo(player.center) < .95) {
        const r = player.hurt(o.dmg, null, 5);
        if (r === true) this.kill(o);
        // odbicie i śmierć zmieniają listę, więc resztę dokończy następna klatka
        if (r) break;
      }
      if (o.t > 9 || Math.hypot(o.p.x, o.p.z) > ARENA_R + 4) { this.list.splice(i, 1); this.fade(o, false); }
    }
    this.draw(dt);
  }

  draw(dt) {
    const { look, gone, back } = this; look.begin(); if (this.G.ult?.active) { look.end(); return; } // w super ataku kul nie widać
    for (const o of this.list) look.add(o.p, o.v.lengthSq() > .01 ? o.v : still, o.seed, o.t);
    const now = new Set();
    for (const b of this.G.spells.bolts) if (b.orb) { b.orb.t += dt; now.add(b); let q = back.get(b); if (!q) back.set(b, q = { seed: b.orb.seed, back: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }); q.p.copy(b.m.position); q.v.copy(b.v); q.t = b.orb.t; look.add(q.p, q.v, q.seed, q.t, 1); }
    for (const [b, q] of back) if (!now.has(b)) { back.delete(b); this.fade(q, true); } // doleciała do Malgora
    for (let i = gone.length - 1; i >= 0; i--) {
      const o = gone[i]; o.k += dt / (o.pop ? BOOM : DIE); o.t += dt; if (o.k >= 1) { gone.splice(i, 1); continue; }
      if (!o.pop) o.p.addScaledVector(o.v, dt); look.add(o.p, o.v.lengthSq() > .01 ? o.v : still, o.seed, o.t, o.back, o.pop ? Math.sqrt(o.k) : 0, o.pop ? 0 : o.k);
    }
    look.end();
  }

  /** Zmiana fazy: kule przestają ranić od razu, ale rozpadają się na oczach gracza. */
  scatter() { for (const o of this.list) this.fade(o, false); this.list.length = 0; }
  clear() { this.list.length = this.gone.length = 0; this.back.clear(); this.look.begin(); this.look.end(); }
}
