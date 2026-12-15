import * as THREE from 'three';
import { ARENA_R } from './world.js?v=55cc4fed';
import { play } from './audio.js?v=55cc4fed';
import { gash } from './demon.js?v=55cc4fed';
import { toon } from './toon.js?v=55cc4fed';
import { boneSpear } from './nowe.js?v=55cc4fed';

const BLOOD = [3.6, .3, .2], HOT = [4.5, .7, .5], TOXIC = [3.6, .5, 3.4], TAU = Math.PI * 2;
const RAGE = 10;
const EXPOSE = 320; // tyle obrażeń w prawdziwe ciało kończy sztuczkę z cieniami
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** Wersje czterech nowych zaklęć w wykonaniu Malgora, dołączane do klasy Boss. Każda ma coś, czego nie ma oryginał. */
export const stolen = {
  /** Kończy wszystko, co poniższe ataki zostawiają na arenie. */
  endStolen() {
    const { fx, world } = this.G;
    for (const c of this.copies) this.dropCopy(c); this.copies.length = 0;
    this.circus = null;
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

  slice({ from, s, c, len, w, big, ray }) {
    const { fx, player, camera, spells } = this.G, P = player.pos, to = from.clone().add(new THREE.Vector3(s * len, 0, c * len));
    const m = gash(from.clone().setY(ray ? .6 : 1.3), to.clone().setY(ray ? .6 : 1.3), ray ? 1.5 : big ? 4.2 : 3.2, BLOOD), u = m.material.uniforms;
    fx.mesh(m, .42, (k, dt, o, e) => { u.uTo.value = Math.min(1, .05 + (e?.t || 0) / .08); u.uFrom.value = Math.max(0, k * 1.6 - .6); u.uW.value = 1 - k * k; m.userData.face(camera); });
    const scar = new THREE.Mesh(new THREE.PlaneGeometry(.34, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .16, .06), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scar.position.copy(from).lerp(to, .5).setY(.05); scar.rotation.y = Math.atan2(s, c); fx.mesh(scar, 1.1, (k) => { scar.material.opacity = 1 - k; scar.scale.x = 1 - k * .7; });
    for (let i = 0; i < len; i += 2.2) fx.burst({ x: from.x + s * i, y: .2, z: from.z + c * i }, { n: 2, color: HOT, speed: 4, up: 7, size: .3, life: .5, gravity: 14 });
    play('carve'); fx.shake(big ? .45 : .28);
    const off = (p) => Math.abs((p.x - from.x) * c - (p.z - from.z) * s);
    const ahead = (p) => !ray || (p.x - from.x) * s + (p.z - from.z) * c > 0;
    if (spells.double && ahead(spells.double.pos) && off(spells.double.pos) < w / 2) spells.absorb();
    if (ahead(P) && off(P) < w / 2 - .15 && P.y < 3) player.hurt(16, null, 18);
  },

  // ---------- Klatka piorunów: trzy pioruny pędzą gracza, słupy zamykają się wokół niego, a prąd strzela z nich tam, dokąd ucieka
  *cast_chain() {
    const { fx } = this.G, net = this.net = { nodes: [], marks: [], fence: [] }, R = 9.5, N = 6, WARN = .95;
    this.mouthTo = .8;
    for (let i = 0; i < 3; i++) { const { aim } = this.foresee(.75); this.addDrop(aim.x, aim.z, 2.7, { kind: 'bolt', dur: .8, dmg: 15 }); yield* this.wait(.36 * this.tempo, (k, dt) => this.turn(3, dt)); }
    const c = this.foresee(.6).aim.clampLength(0, ARENA_R - R - 2), spin = Math.random() * TAU, CLOSE = 1.15; let prev = null; play('charge');
    for (let i = 0; i < N; i++) { const a = spin + i / N * TAU; prev = this.addDrop(c.x + Math.sin(a) * R, c.z + Math.cos(a) * R, 1.8, { kind: 'bolt', dur: CLOSE - .3 + i * .06, dmg: 15, prev }); net.nodes.push(prev); this.pillar(prev, net, CLOSE - .3 + i * .06); }
    net.nodes.forEach((p, i) => { const q = net.nodes[(i + 1) % N]; net.marks.push(fx.telegraph(p, { w: 1.1, len: p.distanceTo(q), angle: Math.atan2(q.x - p.x, q.z - p.z), dur: CLOSE, color: [1.5, .25, 1.9] })); });
    yield* this.wait(CLOSE, (k, dt) => { this.turn(3, dt); this.approach(13, 6, dt); });
    net.nodes.forEach((p, i) => { const q = net.nodes[(i + 1) % N]; net.fence.push([p, q]); this.fence(p, q, net); }); play('lightning'); fx.shake(.3); fx.ring(c, TOXIC, R * 1.2, .4);
    for (let step = 0, T = 2 + this.phase; step < T; step++) {
      const P = this.prey.pos, aims = [this.foresee(WARN * .85).aim, P.clone(), this.foresee(WARN * .4).aim].slice(0, Math.max(2, this.phase)), free = [...net.nodes].sort(() => Math.random() - .5);
      const lines = aims.map((t) => { const i = Math.max(0, free.findIndex((n) => Math.hypot(n.x - t.x, n.z - t.z) > 4)), m = free.splice(i, 1)[0], d = t.clone().sub(m).setY(0); return [m, m.clone().addScaledVector(d.clone().normalize(), d.length() + 12)]; });
      net.marks = lines.map(([m, q]) => fx.telegraph(m, { w: 2.4, len: m.distanceTo(q), angle: Math.atan2(q.x - m.x, q.z - m.z), dur: WARN, color: [1.5, .25, 1.9] })); play('ready');
      yield* this.wait(WARN, (k, dt) => { this.turn(2, dt); this.approach(13, 4, dt); for (const [m] of lines) if (Math.random() < dt * 30) fx.burst({ x: m.x, y: 3.2, z: m.z }, { n: 2, color: TOXIC, speed: 5, size: .45, life: .3 }); });
      this.discharge(lines); yield* this.wait(.22);
    }
    this.mouthTo = 0; this.endNet();
    yield* this.wait(.4);
  },
  /** Ściana prądu między słupami p i q: rani przy dotknięciu, zryw przez nią przechodzi. */
  fence(p, q, net) {
    const len = p.distanceTo(q), m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.5).translate(0, 1.25, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uL: { value: len } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT, uL; varying vec2 vUv;
        float h(float n){ return fract(sin(n*91.7)*4375.5); }
        void main(){ float x=vUv.x*uL*1.4, s=0.; for(int i=0;i<4;i++){ float f=float(i), t=floor(uT*16.)+f*7., j=floor(x), y=.16+f*.23+.26*(mix(h(j+t),h(j+1.+t),fract(x))-.5); s=max(s, step(abs(vUv.y-y),.022)); s=max(s, .22*step(abs(vUv.y-y),.06)); }
          gl_FragColor=vec4(vec3(1.15,.2,1.35)*s+vec3(.10,.01,.14)*(1.-vUv.y), 1.); }`,
    }));
    m.position.copy(p).lerp(q, .5); m.rotation.y = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2;
    this.G.fx.mesh(m, 14, (k, dt, o, e) => { m.material.uniforms.uT.value = k * 14; if (this.net !== net && e) this.G.fx.remove(e); });
  },
  touchFence() {
    const { player } = this.G, P = player.pos; if (!this.net || P.y > 2.3) return;
    for (const [p, q] of this.net.fence) {
      const dx = q.x - p.x, dz = q.z - p.z, k = THREE.MathUtils.clamp(((P.x - p.x) * dx + (P.z - p.z) * dz) / (dx * dx + dz * dz), 0, 1), x = p.x + dx * k, z = p.z + dz * k;
      if (Math.hypot(P.x - x, P.z - z) > .5) continue;
      if (player.hurt(9, { x, z }, 10)) this.G.fx.lightning(new THREE.Vector3(x, 2.4, z), player.center, TOXIC, .25, .06);
      return;
    }
  },

  // ---------- Las włóczni: wbijają się, a potem wyrywają się z ziemi i polują na gracza; na koniec wracają do Malgora, zahaczając o niego po drodze
  *cast_spears() {
    const { fx, player, scene, spells } = this.G, n = 4 + this.phase, list = [], PINK = [1.7, .2, .9];
    this.mouthTo = 1; this.hoverTo = 6; play('roar');
    const mat = toon({ color: 0xbfa985, hatch: true, emissive: 0xff1030, emissiveIntensity: .25 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...TOXIC) });
    const strike = (l, a, b) => { // czy włócznia przeszła przez kogoś między a i b
      const hit = (P) => { const dx = b.x - a.x, dz = b.z - a.z, k = THREE.MathUtils.clamp(((P.x - a.x) * dx + (P.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(P.x - a.x - dx * k, P.z - a.z - dz * k) < .95 && P.y < 1.9; };
      if (!l.hit && hit(player.pos)) { l.hit = true; player.hurt(15, null, 16); } if (!l.soak && spells.double && hit(spells.double.pos)) { l.soak = true; spells.absorb(); }
    };
    yield* this.wait(.35, (k, dt) => this.turn(5, dt));
    for (let i = 0; i < n; i++) {
      const { aim } = this.foresee(.75), r = i % 2 ? 6 + Math.random() * 3 : 0, a = Math.random() * TAU;
      const p = this.addDrop(aim.x + Math.sin(a) * r, aim.z + Math.cos(a) * r, 2.2, { kind: 'lance', dur: .85, dmg: 12 });
      const m = boneSpear(mat, glow), from = this.mouthPos(), aimAt = p.clone().setY(1.1); m.scale.setScalar(1.5); scene.add(m); this.bones.push(m);
      const l = { m, p, t: -.85 }; list.push(l); play('spear');
      l.fly = (dt) => { l.t += dt; const k = Math.min(1, (l.t + .85) / .85); m.position.lerpVectors(from, aimAt, k); m.position.y += Math.sin(k * Math.PI) * 7; m.lookAt(aimAt.x + (aimAt.x - from.x) * .02, aimAt.y - 1 - (1 - k) * 2, aimAt.z + (aimAt.z - from.z) * .02); }; l.fly(0);
      yield* this.wait(.26 * this.tempo, (k, dt) => { this.turn(4, dt); for (const q of list) if (q.t < 0) q.fly(dt); });
    }
    yield* this.wait(.75, (k, dt) => { this.turn(3, dt); for (const q of list) if (q.t < 0) q.fly(dt); });

    const WARN = .72, GAP = .24, v = new THREE.Vector3(); this.spreadTo = .6;
    for (let round = 0; round < (this.phase > 2 ? 2 : 1); round++) {
      for (const h of this.hands) h.lift = 4.5; // wyrywa je gestem obu łap
      play('charge'); for (const l of list) fx.burst(l.p, { n: 12, color: TOXIC, speed: 5, up: 4, size: .35, life: .5, gravity: 12 });
      list.sort(() => Math.random() - .5).forEach((l, i) => Object.assign(l, { t: -.45 - i * GAP, hit: false, soak: false, state: 0, y0: l.m.position.y }));
      while (list.some((l) => l.state < 2)) {
        const dt = yield; this.turn(2, dt);
        list.forEach((l, i) => {
          if (l.state > 1) return; l.t += dt; const P = this.prey.pos, pos = l.m.position;
          if (!l.state) { // wisi i odwraca się ostrzem za graczem
            pos.y += (2.1 + Math.sin(this.G.time * 5 + i) * .2 - pos.y) * Math.min(1, dt * 7); l.m.lookAt(P.x, 1.1, P.z);
            if (l.t < 0) return;
            const aim = i % 3 === 1 ? P.clone() : this.foresee(WARN + .12).aim, R = ARENA_R - 2, a = Math.hypot(aim.x - l.p.x, aim.z - l.p.z) > 1 ? Math.atan2(aim.x - l.p.x, aim.z - l.p.z) : Math.random() * TAU; v.set(Math.sin(a), 0, Math.cos(a));
            const q = l.p.dot(v), far = -q + Math.sqrt(Math.max(0, q * q - l.p.lengthSq() + R * R)); l.len = THREE.MathUtils.clamp(Math.hypot(aim.x - l.p.x, aim.z - l.p.z) + 12, 2, Math.max(2, far)); l.to = l.p.clone().addScaledVector(v, l.len); l.state = 1;
            l.mark = fx.telegraph(l.p, { w: 2.2, len: l.len, angle: a, dur: WARN, hold: l.len / 75, color: PINK }); this.marks.push(l.mark); play('ready'); return;
          }
          const FLY = l.len / 75;
          if (l.t < WARN) { v.copy(l.to).sub(l.p).normalize(); pos.set(l.p.x - v.x * l.t * 1.4, 1.2 + Math.sin(l.t * 70) * .05, l.p.z - v.z * l.t * 1.4); l.m.lookAt(l.to.x, 1.2, l.to.z); return; } // cofa się jak napięta cięciwa
          const was = { x: pos.x, z: pos.z }, k = Math.min(1, (l.t - WARN) / FLY); if (!l.gone) { l.gone = true; play('spear'); }
          pos.lerpVectors(l.p, l.to, k).setY(1.2); fx.burst(pos, { n: 4, color: TOXIC, speed: 2, size: .5, life: .3 }); strike(l, was, pos);
          if (k >= 1) { l.state = 2; l.gone = false; l.p = l.to.clone(); play('spearin'); fx.burst(pos, { n: 12, color: HOT, speed: 6, size: .3, life: .4, gravity: 14 }); }
        });
      }
      this.marks.length = 0;
    }
    // powrót: każda leci łukiem przez miejsce, w którym gracz zaraz będzie
    for (const h of this.hands) h.lift = 0; this.hoverTo = 4.6; this.cue();
    const BACK = 1.15, home = this.pos.clone().setY(0), aim = this.foresee(BACK).aim;
    list.forEach((l, i) => {
      const mid = aim.clone(), a = Math.random() * TAU, r = i % 2 ? 3.5 : 0; mid.x += Math.sin(a) * r; mid.z += Math.cos(a) * r;
      const c = mid.multiplyScalar(2).addScaledVector(l.p, -.5).addScaledVector(home, -.5); l.hit = l.soak = false;
      l.path = Array.from({ length: 25 }, (_, j) => { const k = j / 24; return new THREE.Vector3().addScaledVector(l.p, (1 - k) ** 2).addScaledVector(c, 2 * k * (1 - k)).addScaledVector(home, k * k).clampLength(0, ARENA_R - 1.5); });
      this.marks.push(fx.telegraph(new THREE.Vector3(), { w: 2, path: l.path, dur: BACK, hold: .42, color: PINK }));
    });
    play('charge'); yield* this.wait(BACK, (k, dt) => { this.turn(3, dt); for (const l of list) { l.m.position.y = 1.2 + Math.sin(k * 60) * .06 * k; l.m.lookAt(l.path[2].x, 1.2, l.path[2].z); } });
    play('tear');
    yield* this.wait(.42, (k) => {
      const q = k * 24, i = Math.min(23, Math.floor(q));
      for (const l of list) { const was = { x: l.m.position.x, z: l.m.position.z }; l.m.position.lerpVectors(l.path[i], l.path[i + 1], q - i).setY(1.2); if (i < 23) l.m.lookAt(l.path[i + 1].x, 1.2, l.path[i + 1].z); fx.burst(l.m.position, { n: 3, color: TOXIC, speed: 2, size: .5, life: .3 }); strike(l, was, l.m.position); }
    });
    for (const l of list) { const i = this.bones.indexOf(l.m); if (i >= 0) { this.bones.splice(i, 1); fx.dispose(l.m); } }
    this.recoil = 1; fx.burst(this.center, { n: 70, color: TOXIC, speed: 12, size: .5, life: .5 }); fx.shake(.4); play('spearin');
    this.marks.length = 0; this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0;
    yield* this.wait(.5);
  },

  // ---------- Sobowtór: cienie krążą wokół gracza i atakują razem z Malgorem. Strzał w cień wraca do strzelca, a kryształy w paszczy ma tylko prawdziwy
  *cast_shade() {
    const { fx, hud, world, player } = this.G, count = this.phase > 2 ? 3 : 2;
    this.mouthTo = 0; this.dusk = true; world.setDark(.45); play('double');
    yield* this.wait(.45, (k, dt) => { this.turn(3, dt); fx.burst(this.center, { n: 8, color: TOXIC, speed: 8, size: .7, life: .5, spread: 4 }); });
    this.trick = true; for (const h of this.hands) h.h.visible = false;
    for (let i = 0; i < count; i++) this.copies.push(this.makeCopy());
    fx.ring(this.pos, TOXIC, 14, .6); fx.shake(.4); play('roar');
    const S = this.circus = { c: this.pos.clone().setY(0), R: 2, spin: pick([-1, 1]) * .75, runs: [], spit: null, hp: this.hp, n: 0, all: [this, ...this.copies].sort(() => Math.random() - .5) };
    const back = Math.atan2(this.pos.x - player.pos.x, this.pos.z - player.pos.z);
    S.all.forEach((b, i) => { b.a = back + i / S.all.length * TAU; b.busy = false; b.turnNo = 0; });
    for (let t = 0; t < .8; t += yield* this.circle()) S.R = Math.min(14, S.R + .4);
    S.R = 14; this.mouthTo = 1;
    yield* this.carousel(); yield* this.hail(); yield* this.cross(); if (this.phase > 2) yield* this.cross();
    this.circus = null; for (const l of S.runs) fx.remove(l.mark);
    if (S.hp - this.hp >= EXPOSE || !this.copies.length) { // przejrzał sztuczkę
      for (const c of this.copies) this.dropCopy(c, true); this.copies.length = 0;
      hud.number(this.center, 'Przejrzany!', '#ffd24a', true); play('parry'); fx.shake(.5);
      this.unveil(); this.addPoise(45); if (this.stunned || this.last === 'stagger') return;
      this.mouthTo = 1; this.hoverTo = 3.8; yield* this.wait(1.4);
    } else { for (const c of this.copies) this.dropCopy(c, true); this.copies.length = 0; this.unveil(); fx.shake(.5); play('thud'); }
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.4);
  },
  /** Gracz rozpoznał prawdziwego albo rozbił wszystkie cienie. */
  exposed() { const S = this.circus; return S.hp - this.hp >= EXPOSE || !this.copies.length; },
  /** Jedna klatka korowodu: wolne ciała krążą wokół gracza w równych odstępach, reszta kończy swoje szarże. */
  *circle() {
    const S = this.circus, { fx } = this.G, dt = yield, P = this.prey.pos; this.turn(4, dt);
    S.all = S.all.filter((b) => b === this || this.copies.includes(b));
    S.runs = S.runs.filter((l) => { if (!S.all.includes(l.b)) { fx.remove(l.mark); return false; } const end = this.dive(l, dt); if (end) l.b.busy = false; return !end; });
    const to = P.clone().setY(0).clampLength(0, ARENA_R - 5 - 14); S.c.addScaledVector(to.sub(S.c), 1 - Math.exp(-2.2 * dt));
    const gap = TAU / S.all.length;
    for (const b of S.all) {
      if (b.busy) { b.a = Math.atan2(b.pos.x - S.c.x, b.pos.z - S.c.z); continue; }
      b.a += S.spin * dt; for (const o of S.all) if (o !== b) { const d = Math.atan2(Math.sin(b.a - o.a), Math.cos(b.a - o.a)); if (Math.abs(d) < gap) b.a += (d < 0 ? -1 : 1) * (gap - Math.abs(d)) * 2.4 * dt; }
      const k = 1 - Math.exp(-6 * dt); b.pos.x += (S.c.x + Math.sin(b.a) * S.R - b.pos.x) * k; b.pos.z += (S.c.z + Math.cos(b.a) * S.R - b.pos.z) * k;
    }
    if (S.spit) { const q = S.spit; // widać, kto zaraz plunie
      if (!S.all.includes(q.b)) S.spit = null; else { fx.burst(this.mouthPos(q.b), { n: 3, color: HOT, speed: 5, size: .7, life: .25 }); if ((q.t -= dt) <= 0) { this.volley(this.phase > 2 ? 5 : 4, .34, 12, q.b); S.spit = null; } } }
    return dt;
  },
  idler() { const S = this.circus; return S.all.filter((b) => !b.busy && b !== S.spit?.b).sort((p, q) => p.turnNo - q.turnNo)[0]; },
  /** Karuzela: jedno po drugim przelatują przez środek koła, a co trzecie pluje. */
  *carousel() {
    const S = this.circus, N = this.phase > 2 ? 9 : 7, EVERY = this.phase > 2 ? .52 : .6; let wait = 0;
    for (let i = 0; (i < N || S.runs.length) && !this.exposed();) {
      wait -= yield* this.circle(); if (wait > 0 || i >= N) continue;
      const b = this.idler(); if (!b) continue; b.turnNo = ++S.n; wait = EVERY; i++;
      if (i % 3 === 0 && Math.hypot(b.pos.x - this.prey.pos.x, b.pos.z - this.prey.pos.z) > 8) { S.spit = { b, t: .4 }; play('ready'); }
      else { b.busy = true; S.runs.push(this.lunge(b, 1)); }
    }
  },
  /** Grad: wszystkie ciała wzbijają się w ciemność i spadają na gracza jedno po drugim. Złote koło = ruszy fala. */
  *hail() {
    const S = this.circus, { fx, player, spells } = this.G, R = 5, WARN = 1.1, TOP = 17; if (this.exposed()) return;
    const L = [...S.all].sort(() => Math.random() - .5).map((b, i) => ({ b, at: .5 + i * .58, wave: i % 2 === 1 || i === S.all.length - 1, t: 0 })), high = (b, y) => { if (b === this) this.hover = this.hoverTo = y; else b.y = y; };
    for (const l of L) l.b.busy = true; play('charge'); let t = 0;
    while (L.some((l) => !l.done) && !this.exposed()) {
      const dt = yield* this.circle(); t += dt;
      for (const l of L) {
        if (l.done || !S.all.includes(l.b)) { l.done = true; continue; }
        if (t < l.at) { high(l.b, 5.2 + (TOP - 5.2) * Math.min(1, t / .5) ** 2); continue; }
        if (!l.to) { l.to = this.foresee(WARN * .85).aim.clampLength(0, ARENA_R - 5); l.from = l.b.pos.clone(); this.marks.push(fx.telegraph(l.to, { r: R, dur: WARN, ...(l.wave ? { color: [2.4, 1.5, .15] } : {}) })); }
        const k = Math.min(1, (t - l.at) / WARN), e = Math.min(1, k / .75), f = Math.max(0, (k - .84) / .16);
        l.b.pos.lerpVectors(l.from, l.to, e * e * (3 - 2 * e)); high(l.b, TOP + (3.9 - TOP) * f * f);
        if (k < 1) continue;
        l.done = true; fx.shake(.5); play('boom'); fx.ring(l.to, HOT, R * 1.4, .35); fx.burst(l.to, { n: 70, color: HOT, speed: 16, size: .5, life: .7, gravity: 18, up: 5, spread: 5 });
        if (Math.hypot(player.pos.x - l.to.x, player.pos.z - l.to.z) < R - .2 && player.pos.y < 3) player.hurt(17, l.to, 20); spells.touch(l.to, R);
        if (l.wave) this.addWave(l.to, { r: .8, hold: .45 }); l.b.busy = false; l.b.rise = true;
      }
      for (const b of S.all) if (b.rise) { const y = b === this ? this.hover : b.y, q = y + (5.2 - y) * (1 - Math.exp(-5 * dt)); high(b, q); if (q > 5) b.rise = false; }
    }
    for (const c of this.copies) { c.y = undefined; c.rise = false; } this.rise = false; this.hoverTo = 5.2;
  },
  /** Krzyż: wszystkie naraz celują w jeden punkt i zderzają się w nim. Trzeba stanąć między pasami, a potem przejść między kulami. */
  *cross() {
    const S = this.circus, { fx, orbs } = this.G; if (this.exposed()) return;
    for (let t = 0; t < .35 && !this.exposed();) t += yield* this.circle(); if (this.exposed()) return;
    const at = this.foresee(.9).aim.clampLength(0, ARENA_R - 6), a0 = Math.random() * TAU; play('charge');
    for (const b of S.all) { b.busy = true; S.runs.push(this.lunge(b, 1.15, at)); } let hit = false;
    while (S.runs.length && !this.exposed()) {
      yield* this.circle(); if (hit || !S.runs.some((l) => l.t > 0 && l.b.pos.distanceTo(at) < 3)) continue;
      hit = true; fx.shake(.7); play('boom'); fx.ring(at, TOXIC, 13, .5); fx.sphere(at.clone().setY(4), [1.3, .2, 1.2], 6, .35); fx.burst(at.clone().setY(3), { n: 130, color: TOXIC, speed: 19, size: .55, life: .8 });
      const N = 11; for (let i = 0; i < N; i++) { const a = a0 + i / N * TAU; orbs.spawn(at.x + Math.sin(a), 2, at.z + Math.cos(a), Math.sin(a) * 10.5, Math.cos(a) * 10.5, 10); }
    }
  },
  /** Strzał utknął w cieniu: cień rozżarza się i po chwili oddaje go wachlarzem kul. */
  repayShot(c) {
    const { fx, hud } = this.G; fx.burst(c.center, { n: 26, color: HOT, speed: 9, size: .5, life: .5, spread: 3 }); play('ready');
    if (c.owe > 0 || c.rest > 0) return; c.owe = .4; hud.number(c.center, 'Cień oddaje!', '#ff8adf', true);
  },
  /** Ciało b (prawdziwe albo podróbka) szykuje szarżę przez miejsce, w którym gracz zaraz będzie. */
  lunge(b, warn, at = this.foresee(warn + .15).aim) {
    const d = at.clone().sub(b.pos).setY(0), a = d.lengthSq() > 1 ? Math.atan2(d.x, d.z) : b.angle, v = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), R = ARENA_R - 5, q = b.pos.dot(v), far = Math.max(2, Math.min(d.length() + 8, 34, -q + Math.sqrt(Math.max(0, q * q - b.pos.lengthSq() + R * R))));
    const mark = this.G.fx.telegraph(b.pos, { w: 5.6, len: far + 3, angle: a, dur: warn, hold: far / 48 }); this.marks.push(mark);
    return { b, v, far, mark, from: b.pos.clone(), t: -warn, hit: false };
  },
  /** Prowadzi szarżę klatka po klatce; true = skończona. */
  dive(l, dt) {
    const { fx, player, spells } = this.G, was = l.t, k = Math.min(1, (l.t += dt) / (l.far / 48)); if (l.t < 0) return false;
    if (was < 0) play('lunge');
    l.b.pos.copy(l.from).addScaledVector(l.v, l.far * k); fx.burst({ x: l.b.pos.x, y: 4, z: l.b.pos.z }, { n: 6, color: HOT, speed: 6, size: .8, life: .4, spread: 4 });
    if (!l.hit && Math.hypot(player.pos.x - l.b.pos.x, player.pos.z - l.b.pos.z) < 2.8) { l.hit = true; player.hurt(16, l.b.pos, 24); }
    spells.touch(l.b.pos, 2.8); return k >= 1;
  },
  unveil() { this.trick = false; for (const h of this.hands) { h.h.visible = true; h.pos.set(this.pos.x, 2, this.pos.z); } if (this.dusk) { this.dusk = false; this.G.world.setDark(0); } },

  /** Kopia dzieli siatki i materiały z oryginałem, więc nic nie trzeba po niej sprzątać poza samym obiektem. */
  makeCopy() {
    const mesh = this.mesh.clone(), gems = new Set(this.hoard.map((s) => this.mesh.children.indexOf(s.m))), drop = mesh.children.filter((o, i) => gems.has(i) || o.isLight);
    const [core, upper, lower] = mesh.children; core.visible = false; for (const o of drop) o.removeFromParent();
    this.G.scene.add(mesh);
    return { mesh, core, upper, lower, pos: this.pos.clone(), center: this.center.clone(), angle: this.angle, ph: 1 + Math.random() * 4 };
  },
  dropCopy(c, pop = false) {
    this.G.scene.remove(c.mesh);
    if (pop) { this.G.fx.burst(c.center, { n: 110, color: TOXIC, speed: 15, size: .6, life: .8, spread: 3 }); this.G.fx.sphere(c.center, TOXIC, 6, .35); }
  },
  /** Zaklęcie trafiło w podróbkę: pęka i sypie kulami. */
  fool(c) {
    const i = this.copies.indexOf(c); if (i < 0) return;
    this.copies.splice(i, 1); this.dropCopy(c, true);
    const { orbs, hud } = this.G, a0 = Math.random() * TAU;
    for (let j = 0; j < 12; j++) { const a = a0 + j / 12 * TAU; orbs.spawn(c.center.x + Math.sin(a) * 2, c.center.y, c.center.z + Math.cos(a) * 2, Math.sin(a) * 11.5, Math.cos(a) * 11.5, 10); }
    hud.number(c.center, 'Podróbka!', '#ff8adf', true); play('zap'); play('orb');
  },

  // ---------- Krwawy pakt: rozlana krew tnie arenę promieniami, a potem wpada w szał; bije szybciej, leczy się ciosami i zalewa krwią drogę przed graczem, ale sam dostaje mocniej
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
    const N = 8 + this.phase, WARN = 1; // dwa razy promienie krwi, za każdym razem inaczej ułożone
    for (let round = 0; round < 2; round++) {
      const { aim } = this.foresee(WARN), from = this.pos.clone().setY(0), a0 = Math.atan2(aim.x - from.x, aim.z - from.z); // jeden promień zawsze tam, dokąd biegnie gracz
      const rays = Array.from({ length: N }, (_, i) => { const a = a0 + i / N * TAU, s = Math.sin(a), c = Math.cos(a), b = from.x * s + from.z * c; return { a, s, c, w: 2.5, from, len: -b + Math.sqrt(Math.max(1, b * b - from.lengthSq() + ARENA_R ** 2)) }; });
      for (const r of rays) this.marks.push(fx.telegraph(from, { w: r.w, len: r.len, angle: r.a, dur: WARN })); play('charge');
      yield* this.wait(WARN, (k, dt) => { this.turn(2, dt); fx.burst(this.center, { n: 2, color: BLOOD, speed: 7, size: .5, life: .5, gravity: 10 }); });
      for (const r of rays) this.slice({ ...r, ray: true }); this.recoil = .8; fx.shake(.3); this.marks.length = 0;
      yield* this.wait(.12);
    }
    this.rage = RAGE; this.bleedT = .5; this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.2);
  },
  /** Krew tryska rzędem wzdłuż drogi, którą biegnie gracz: wystarczy skręcić albo zawrócić. */
  bleed() {
    for (let i = 0; i < this.phase; i++) { const dur = .8 + i * .22, { aim } = this.foresee(dur); this.addDrop(aim.x, aim.z, 2.5, { kind: 'blood', dur, dmg: 12, color: [2, .08, .14] }); }
  },

  /** Wołane co klatkę, także poza samym atakiem. */
  updateStolen(dt) {
    const { fx } = this.G; this.touchFence();
    if (this.rage > 0) {
      fx.burst(this.center, { n: 2, color: BLOOD, speed: 3, up: 5, size: .7, life: .6, spread: 5 });
      if (!['cast', 'rest', 'transition'].includes(this.last) && (this.bleedT -= dt) <= 0) { this.bleedT = 1.5; this.bleed(); }
      if ((this.rage -= dt) <= 0) { this.rage = 0; this.combo = 1; this.G.hud.number(this.center, 'Szał minął', '#9aa4b8'); }
    }
    for (const b of [...this.G.spells.bolts]) { // strzały w podróbkę
      const c = this.copies.find((q) => b.m.position.distanceTo(q.center) < 3.7); if (!c) continue;
      const i = this.G.spells.bolts.indexOf(b); this.G.scene.remove(b.m); this.G.spells.bolts.splice(i, 1); this.repayShot(c);
    }
    const t = this.G.time;
    for (const c of this.copies) {
      c.rest -= dt; if (c.owe > 0) { fx.burst(this.mouthPos(c), { n: 3, color: HOT, speed: 5, size: .7, life: .25 }); if ((c.owe -= dt) <= 0) { c.rest = .7; this.volley(3, .3, 13, c); } }
      c.center.set(c.pos.x, (c.y ?? Math.min(6, this.hover)) + Math.sin(t * 1.6 + c.ph) * .22, c.pos.z); c.mesh.position.copy(c.center);
      const P = this.prey.pos, d = Math.atan2(P.x - c.pos.x, P.z - c.pos.z) - c.angle; c.angle += THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -3 * dt, 3 * dt);
      c.mesh.rotation.set(Math.sin(t * 1.1 + c.ph) * .04, c.angle, Math.sin(t * .9 + c.ph) * .05);
      c.lower.rotation.x = .04 + this.mouth * .5; c.upper.rotation.x = -this.mouth * .24; c.core.scale.copy(this.core.scale);
    }
  },
};
