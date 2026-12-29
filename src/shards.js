import * as THREE from 'three';
import { starMesh } from './ultimate.js?v=87786119';
import { ARENA_R } from './world.js?v=87786119';
import { play } from './audio.js?v=87786119';

const COLOR = [.7, 3.2, 2.8], LIFE = 7, PULL = 4.5, MAX = 9;
const HEAL = 1, CHARGE = 2, EVERY = 600, EATEN = 50; // co tyle obrażeń Malgor wypluwa jeden odłamek

/** Pożarte zaklęcia: ranny Malgor wypluwa świecące odłamki. Leczą i ładują Siedem Kaźni, ale leżą blisko niego i szybko gasną. */
export class Shards {
  constructor(G) { this.G = G; this.list = []; this.reset(); }

  reset() {
    for (const s of this.list) this.G.fx.dispose(s.g);
    this.list.length = 0; this.bank = 0; this.row = 0; this.rowT = 0; this.told = false;
  }

  /** Obrażenia zbierają się na kolejny odłamek; super atak nie może ładować sam siebie. */
  feed(dmg, source) {
    if (source === 'ult') return;
    this.bank += dmg;
    const n = Math.floor(this.bank / EVERY);
    if (n) { this.bank -= n * EVERY; this.spawn(Math.min(n, 2)); }
  }

  spawn(n) {
    const { boss, player, scene, hud, fx } = this.G;
    if (boss.hp <= 0) return;
    if (!this.told) { this.told = true; hud.attack(boss.najada === false ? 'Zbieraj odłamki: leczą i ładują super atak!' : `Zbieraj odłamki, bo ${boss.name} je zje i się uleczy!`, 3); }
    const face = Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
    fx.burst(boss.center, { n: 8 * n, color: COLOR, speed: 12, size: .5, life: .4 });
    for (let i = 0; i < n && this.list.length < MAX; i++) {
      const a = face + (Math.random() - .5) * 2, r = 6.5 + Math.random() * 3.5;
      const to = new THREE.Vector3(boss.pos.x + Math.sin(a) * r, 0, boss.pos.z + Math.cos(a) * r).clampLength(0, ARENA_R - 3).setY(1);
      const g = new THREE.Group(), star = starMesh(COLOR, .42);
      // słupek światła, żeby odłamek było widać zza efektów
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .16, 5, 8, 1, true).translate(0, 2.5, 0),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(.25, 1.1, 1), transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(star, beam); scene.add(g);
      this.list.push({ g, star, beam, from: boss.center.clone(), to, t: -i * .07, fly: 0 });
    }
  }

  update(dt) {
    const { player, boss, fx, time, hud, ult } = this.G;
    if ((this.rowT -= dt) <= 0) this.row = 0;
    for (const s of [...this.list]) {
      const p = s.g.position;
      s.t += dt; s.star.rotation.y = time * 3;
      const k = Math.min(1, Math.max(0, s.t) / .6);
      if (k < 1) { p.lerpVectors(s.from, s.to, k); p.y += Math.sin(k * Math.PI) * 3.5; s.beam.visible = false; continue; }
      const near = player.hp > 0 && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < PULL;
      if (near || s.fly) { // raz złapany leci już do końca
        s.fly += dt; s.beam.visible = false;
        p.lerp(player.center, 1 - Math.exp(-(6 + s.fly * 40) * dt));
        fx.burst(p, { n: 2, color: COLOR, speed: 1, size: .4, life: .3 });
        if (p.distanceTo(player.center) > .8) continue;
        player.heal(HEAL); ult.gain(CHARGE);
        this.row++; this.rowT = 2;
        fx.burst(player.center, { n: 14, color: COLOR, speed: 6, size: .4, life: .4 });
        hud.number(player.center, `+${HEAL}`, '#8ff0e0'); play('shard', this.row);
        this.drop(s); continue;
      }
      s.beam.visible = true;
      p.copy(s.to); p.y += Math.sin(time * 3 + s.to.x) * .15;
      const left = LIFE - s.t;
      s.g.visible = left > 2 || Math.floor(time * 9) % 2 === 0;
      if (left <= 0) { // niezebrany wraca do paszczy
        const m = boss.mouthPos();
        for (let i = 0; i < 6; i++) fx.burst(p.clone().lerp(m, i / 6), { n: 2, color: [1.6, .3, 1.5], speed: 1, size: .4, life: .2 + i * .06 });
        boss.eat(EATEN); this.drop(s);
      }
    }
  }

  drop(s) { this.G.fx.dispose(s.g); this.list.splice(this.list.indexOf(s), 1); }
}
