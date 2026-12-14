import * as THREE from 'three';
import { ARENA_R } from './world.js';
import { play } from './audio.js';
import { gash } from './demon.js';
import { toon } from './toon.js';
import { boneSpear } from './nowe.js';

const BLOOD = [3.6, .3, .2], HOT = [4.5, .7, .5], TOXIC = [3.6, .5, 3.4], TAU = Math.PI * 2;
const RAGE = 10;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** Wersje czterech nowych zaklęć w wykonaniu Malgora, dołączane do klasy Boss. Każda ma coś, czego nie ma oryginał. */
export const stolen = {
  /** Kończy wszystko, co poniższe ataki zostawiają na arenie. */
  endStolen() {
    const { fx, world } = this.G;
    for (const c of this.copies) this.dropCopy(c); this.copies.length = 0;
    if (this.trick) { this.trick = false; for (const h of this.hands) h.h.visible = true; }
    for (const e of this.marks) fx.remove(e); this.marks.length = 0;
    for (const m of this.bones) fx.dispose(m); this.bones.length = 0;
    if (this.dusk) { this.dusk = false; world.setDark(0); }
    this.rage = 0;
  },

  // ---------- Cięcie Ciszy: zapada mrok i całą arenę przecinają kolejne linie, zawsze przez miejsce, w którym stoisz
  *cast_cut() {
    const { world } = this.G, n = 2 + this.phase, WARN = 1.05; let a = Math.random() * Math.PI;
    this.mouthTo = .5; this.dusk = true; world.setDark(.6); play('silence');
    yield* this.wait(.35, (k, dt) => this.turn(3, dt));
    const queue = []; let t = 0;
    const tick = (dt) => { t += dt; this.turn(2, dt); for (const q of [...queue]) if (t >= q.at) { queue.splice(queue.indexOf(q), 1); this.slice(q); } };
    const mark = (warn, big) => {
      const p = this.prey.pos, s = Math.sin(a), c = Math.cos(a), b = p.x * s + p.z * c, h = Math.sqrt(Math.max(1, b * b - p.x * p.x - p.z * p.z + ARENA_R ** 2));
      const from = new THREE.Vector3(p.x + s * (-b - h), 0, p.z + c * (-b - h)), w = big ? 3 : 2.5;
      this.marks.push(this.G.fx.telegraph(from, { w, len: 2 * h, angle: a, dur: warn })); play('draw');
      queue.push({ at: t + warn, from, s, c, len: 2 * h, w, big });
    };
    for (let i = 0; i < n; i++) {
      mark(WARN); a += pick([1, -1]) * (.8 + Math.random() * .7);
      yield* this.wait(.46, (k, dt) => tick(dt));
    }
    if (this.phase > 1) { // na koniec krzyż
      yield* this.wait(.45, (k, dt) => tick(dt));
      a = Math.random() * Math.PI; mark(1.25, true); a += Math.PI / 2; mark(1.25, true);
    }
    while (queue.length) tick(yield);
    this.mouthTo = 0; this.dusk = false; world.setDark(0); this.marks.length = 0;
    yield* this.wait(.5);
  },

  slice({ from, s, c, len, w, big }) {
    const { fx, player, camera, spells } = this.G, P = player.pos, to = from.clone().add(new THREE.Vector3(s * len, 0, c * len));
    const m = gash(from.clone().setY(1.3), to.clone().setY(1.3), big ? 4.2 : 3.2, BLOOD), u = m.material.uniforms;
    fx.mesh(m, .42, (k, dt, o, e) => { u.uTo.value = Math.min(1, .05 + (e?.t || 0) / .08); u.uFrom.value = Math.max(0, k * 1.6 - .6); u.uW.value = 1 - k * k; m.userData.face(camera); });
    const scar = new THREE.Mesh(new THREE.PlaneGeometry(.34, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .16, .06), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scar.position.copy(from).lerp(to, .5).setY(.05); scar.rotation.y = Math.atan2(s, c); fx.mesh(scar, 1.1, (k) => { scar.material.opacity = 1 - k; scar.scale.x = 1 - k * .7; });
    for (let i = 0; i < len; i += 2.2) fx.burst({ x: from.x + s * i, y: .2, z: from.z + c * i }, { n: 2, color: HOT, speed: 4, up: 7, size: .3, life: .5, gravity: 14 });
    play('carve'); fx.shake(big ? .45 : .28);
    const off = (p) => Math.abs((p.x - from.x) * c - (p.z - from.z) * s);
    if (spells.double && off(spells.double.pos) < w / 2) spells.absorb();
    if (off(P) < w / 2 - .15 && P.y < 3) player.hurt(16, null, 18);
  },

  // ---------- Włócznie: wbijają się w arenę, a potem wracają do niego po zaznaczonych liniach
  *cast_spears() {
    const { fx, player, scene, spells } = this.G, n = 4 + this.phase, list = [];
    this.mouthTo = 1; this.hoverTo = 6; play('roar');
    const mat = toon({ color: 0xbfa985, hatch: true, emissive: 0xff1030, emissiveIntensity: .25 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...TOXIC) });
    yield* this.wait(.4, (k, dt) => this.turn(5, dt));
    for (let i = 0; i < n; i++) {
      const P = this.prey, r = i % 2 ? 7 + Math.random() * 3 : 0, a = Math.random() * TAU;
      const p = this.addDrop(P.pos.x + P.vel.x * .35 + Math.sin(a) * r, P.pos.z + P.vel.z * .35 + Math.cos(a) * r, 2.2, { kind: 'lance', dur: .85, dmg: 12 });
      const m = boneSpear(mat, glow), from = this.mouthPos(), aim = p.clone().setY(1.1); m.scale.setScalar(1.5); scene.add(m); this.bones.push(m);
      const l = { m, p, t: -.85 }; list.push(l); play('spear');
      const fly = (dt) => { l.t += dt; const k = Math.min(1, (l.t + .85) / .85); m.position.lerpVectors(from, aim, k); m.position.y += Math.sin(k * Math.PI) * 7; m.lookAt(aim.x + (aim.x - from.x) * .02, aim.y - 1 - (1 - k) * 2, aim.z + (aim.z - from.z) * .02); };
      l.fly = fly; fly(0);
      yield* this.wait(.34 * this.tempo, (k, dt) => { this.turn(4, dt); for (const q of list) if (q.t < 0) q.fly(dt); });
    }
    yield* this.wait(.9, (k, dt) => { this.turn(3, dt); for (const q of list) if (q.t < 0) q.fly(dt); });
    this.hoverTo = 4.6;
    const groups = this.phase > 1 ? [0, 1].map((q) => list.filter((_, i) => i % 2 === q)) : [list];
    for (const group of groups) { // w dalszych fazach wracają na dwie raty
      const to = this.pos.clone().setY(0), WARN = 1.1, BACK = .24;
      for (const l of group) {
        l.len = Math.max(1, l.p.distanceTo(to) - 2); l.a = Math.atan2(to.x - l.p.x, to.z - l.p.z);
        this.marks.push(fx.telegraph(l.p, { w: 2.2, len: l.len, angle: l.a, dur: WARN + BACK, color: [1.7, .2, .9] }));
      }
      play('charge');
      yield* this.wait(WARN, (k) => { for (const l of group) { l.m.position.y = 1.1 + Math.sin(k * 60) * .05 * k; l.m.lookAt(to.x, 1.2, to.z); } });
      play('tear'); const hit = new Set();
      yield* this.wait(BACK, (k, dt) => {
        for (const l of group) {
          const s = Math.sin(l.a), c = Math.cos(l.a), d = l.len * k;
          l.m.position.set(l.p.x + s * d, 1.2, l.p.z + c * d); fx.burst(l.m.position, { n: 4, color: TOXIC, speed: 2, size: .5, life: .3 });
          const strike = (P, fn) => { const x = P.x - l.p.x, z = P.z - l.p.z, along = x * s + z * c; if (along > -.5 && along < d + .6 && Math.abs(x * c - z * s) < .95 && P.y < 1.9 && !hit.has(fn)) { hit.add(fn); fn(); } };
          strike(player.pos, hurtPlayer); if (spells.double) strike(spells.double.pos, soak);
        }
      });
      for (const l of group) { const i = this.bones.indexOf(l.m); if (i >= 0) { this.bones.splice(i, 1); fx.dispose(l.m); } }
      this.recoil = Math.min(1, this.recoil + .4); fx.burst(this.center, { n: 40, color: TOXIC, speed: 10, size: .5, life: .5 }); fx.shake(.3); play('spearin');
      yield* this.wait(.2);
    }
    this.marks.length = 0; this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.5);
    function hurtPlayer() { player.hurt(15, null, 16); }
    function soak() { spells.absorb(); }
  },

  // ---------- Sobowtór: rozdziela się na kilka ciał, a kryształy w paszczy ma tylko prawdziwe
  *cast_shade() {
    const { fx, hud, world, scene, player } = this.G, count = this.phase > 2 ? 2 : 1, D = 5.6;
    this.mouthTo = 0; this.dusk = true; world.setDark(.45); play('double');
    yield* this.wait(.45, (k, dt) => { this.turn(3, dt); fx.burst(this.center, { n: 8, color: TOXIC, speed: 8, size: .7, life: .5, spread: 4 }); });
    this.trick = true; for (const h of this.hands) h.h.visible = false;
    const start = this.pos.clone(), away = Math.atan2(start.x - player.pos.x, start.z - player.pos.z), turns = Array.from({ length: count + 1 }, (_, i) => i).sort(() => Math.random() - .5);
    const spot = (i) => { const a = away + (i - count / 2) * (count > 1 ? .95 : 1.1), q = new THREE.Vector3(player.pos.x + Math.sin(a) * 16, 0, player.pos.z + Math.cos(a) * 16), r = Math.hypot(q.x, q.z), lim = ARENA_R - 8; return r > lim ? q.multiplyScalar(lim / r) : q; };
    const spots = Array.from({ length: count + 1 }, (_, i) => spot(i));
    for (let i = 1; i < spots.length; i++) for (let j = 0; j < i; j++) { const d = spots[i].clone().sub(spots[j]); if (d.length() < 9) { d.setLength(9 - d.length() || 1); spots[i].add(d).clampLength(0, ARENA_R - 6); } } // przy krawędzi ciała nie nachodzą na siebie
    const home = spots[turns[0]];
    for (let i = 1; i <= count; i++) this.copies.push(this.makeCopy(spots[turns[i]]));
    fx.ring(start, TOXIC, 14, .6); fx.shake(.4);
    const from = this.copies.map(() => start.clone());
    yield* this.wait(.7, (k, dt) => {
      const e = k * k * (3 - 2 * k); this.turn(4, dt); this.pos.lerpVectors(start, home, e);
      this.copies.forEach((c, i) => c.pos.lerpVectors(from[i], c.home, e));
    });
    this.mouthTo = 1; play('roar');
    const hp = this.hp; let shot = 1, who = 0, ready = null;
    for (let t = 0; t < D && this.copies.length && hp - this.hp < 130;) {
      const dt = yield; t += dt; this.turn(3, dt);
      shot -= dt;
      if (shot < .4 && !ready) { const all = [this, ...this.copies]; ready = all[who++ % all.length]; play('ready'); } // strzelają na zmianę, więc sam strzał niczego nie zdradza
      if (ready && ready !== this && !this.copies.includes(ready)) { ready = null; shot = .6; }
      if (ready) fx.burst(this.mouthPos(ready), { n: 3, color: HOT, speed: 5, size: .7, life: .25 }); // widać, kto zaraz plunie
      if (shot > 0) continue;
      this.volley(3, .36, 10.5, ready); ready = null; shot = 1.35 * this.tempo + .25;
    }
    if (hp - this.hp >= 130 || !this.copies.length) { // przejrzał sztuczkę
      for (const c of [...this.copies]) this.dropCopy(c, true); this.copies.length = 0;
      hud.number(this.center, 'Przejrzany!', '#ffd24a', true); play('parry'); fx.shake(.5);
      this.unveil(); this.addPoise(45); if (this.stunned || this.last === 'stagger') return;
      this.mouthTo = 1; this.hoverTo = 3.8; yield* this.wait(1.6);
    } else { // obaj szarżują przez gracza, prawdziwy też
      const bodies = [this, ...this.copies].map((b) => {
        const P = this.prey.pos, d = P.clone().sub(b.pos).setY(0), len = Math.min(d.length() + 8, 34), a = Math.atan2(d.x, d.z), v = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), R = ARENA_R - 5, q = b.pos.dot(v), far = Math.max(2, Math.min(len, -q + Math.sqrt(Math.max(0, q * q - b.pos.lengthSq() + R * R))));
        this.marks.push(fx.telegraph(b.pos, { w: 6, len: far + 3, angle: a, dur: 1.67 })); return { b, from: b.pos.clone(), v, far, a, hit: false };
      });
      play('charge'); yield* this.wait(1.25, (k, dt) => this.turn(2, dt)); play('roar');
      yield* this.wait(.42, (k) => {
        for (const q of bodies) {
          q.b.pos.copy(q.from).addScaledVector(q.v, q.far * k); fx.burst({ x: q.b.pos.x, y: 4, z: q.b.pos.z }, { n: 6, color: HOT, speed: 6, size: .8, life: .4, spread: 4 });
          if (!q.hit && Math.hypot(player.pos.x - q.b.pos.x, player.pos.z - q.b.pos.z) < 2.9) { q.hit = true; player.hurt(18, q.b.pos, 24); }
          this.G.spells.touch(q.b.pos, 2.9);
        }
      });
      for (const c of this.copies) this.dropCopy(c, true); this.copies.length = 0; this.unveil(); fx.shake(.5); play('thud');
    }
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.6);
  },
  unveil() { this.trick = false; for (const h of this.hands) { h.h.visible = true; h.pos.set(this.pos.x, 2, this.pos.z); } if (this.dusk) { this.dusk = false; this.G.world.setDark(0); } },

  /** Kopia dzieli siatki i materiały z oryginałem, więc nic nie trzeba po niej sprzątać poza samym obiektem. */
  makeCopy(home) {
    const mesh = this.mesh.clone(), gems = new Set(this.hoard.map((s) => this.mesh.children.indexOf(s.m))), drop = mesh.children.filter((o, i) => gems.has(i) || o.isLight);
    const [core, upper, lower] = mesh.children; core.visible = false; for (const o of drop) o.removeFromParent();
    this.G.scene.add(mesh);
    return { mesh, core, upper, lower, home, pos: this.pos.clone(), center: this.center.clone(), angle: this.angle, ph: 1 + Math.random() * 4 };
  },
  dropCopy(c, pop = false) {
    this.G.scene.remove(c.mesh);
    if (pop) { this.G.fx.burst(c.center, { n: 110, color: TOXIC, speed: 15, size: .6, life: .8, spread: 3 }); this.G.fx.sphere(c.center, TOXIC, 6, .35); }
  },
  /** Gracz trafił w podróbkę: pęka i sypie kulami. */
  fool(c) {
    const i = this.copies.indexOf(c); if (i < 0) return;
    this.copies.splice(i, 1); this.dropCopy(c, true);
    const { orbs, hud } = this.G, a0 = Math.random() * TAU;
    for (let j = 0; j < 12; j++) { const a = a0 + j / 12 * TAU; orbs.spawn(c.center.x + Math.sin(a) * 2, c.center.y, c.center.z + Math.cos(a) * 2, Math.sin(a) * 11.5, Math.cos(a) * 11.5, 10); }
    hud.number(c.center, 'Podróbka!', '#ff8adf', true); play('zap'); play('orb');
  },

  // ---------- Krwawy pakt: oddaje życie i wpada w szał; bije szybciej i leczy się ciosami, ale sam dostaje mocniej
  *cast_pact() {
    const { fx, hud, scene } = this.G;
    this.castCd = 20; this.mouthTo = 1; this.hoverTo = 6.5; play('pact');
    yield* this.wait(.8, (k, dt) => { // rozrywa sobie pierś
      this.turn(3, dt); const s = Math.sin(this.angle), c = Math.cos(this.angle);
      for (const h of this.hands) { const x = h.sx * (1 + k * 3.4); h.over = { x: this.pos.x + s * 3.6 + c * x, y: this.center.y - .6, z: this.pos.z + c * 3.6 - s * x, size: 1.1 }; }
      fx.burst(this.mouthPos(), { n: 3, color: BLOOD, speed: 5, size: .5, life: .6, gravity: 14 });
    });
    for (const h of this.hands) h.over = null;
    const give = Math.max(0, Math.min(160, this.hp - this.floor() - 1));
    this.hp -= give; if (give) hud.number(this.center, `-${Math.round(give)}`, '#ff5a4a', true);
    this.flash = 1; fx.shake(.7); play('roar'); fx.ring(this.pos, BLOOD, 18, .6); fx.burst(this.center, { n: 160, color: BLOOD, speed: 20, size: .55, life: 1, gravity: 12, up: 5 }); fx.light(this.center, 0xff1a10, 500, .6);
    this.rage = RAGE; this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.35);
  },

  /** Wołane co klatkę, także poza samym atakiem. */
  updateStolen(dt) {
    const { fx, player } = this.G;
    if (this.rage > 0) {
      fx.burst(this.center, { n: 2, color: BLOOD, speed: 3, up: 5, size: .7, life: .6, spread: 5 });
      if ((this.rage -= dt) <= 0) { this.rage = 0; this.combo = 1; this.G.hud.number(this.center, 'Szał minął', '#9aa4b8'); }
    }
    for (const b of [...this.G.spells.bolts]) { // strzały w podróbkę
      const c = this.copies.find((q) => b.m.position.distanceTo(q.center) < 3.7); if (!c) continue;
      const i = this.G.spells.bolts.indexOf(b); this.G.scene.remove(b.m); this.G.spells.bolts.splice(i, 1); this.fool(c);
    }
    const t = this.G.time;
    for (const c of this.copies) {
      c.center.set(c.pos.x, this.hover + Math.sin(t * 1.6 + c.ph) * .22, c.pos.z); c.mesh.position.copy(c.center);
      const P = this.prey.pos, d = Math.atan2(P.x - c.pos.x, P.z - c.pos.z) - c.angle; c.angle += THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -3 * dt, 3 * dt);
      c.mesh.rotation.set(Math.sin(t * 1.1 + c.ph) * .04, c.angle, Math.sin(t * .9 + c.ph) * .05);
      c.lower.rotation.x = .04 + this.mouth * .5; c.upper.rotation.x = -this.mouth * .24; c.core.scale.copy(this.core.scale);
    }
  },
};
