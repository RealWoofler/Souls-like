import { poglos } from './fale.js?v=cb0275b6';
import * as THREE from 'three';
import { ARENA_R } from './world.js?v=cb0275b6';
import { play } from './audio.js?v=cb0275b6';
import { aimSpear, blade, bolt, inkFence, rip, seal, spearTrail, throwSpear } from './nadgryzione.js?v=cb0275b6';
import { chips, scar, star } from './nadgryziony_tusz.js?v=cb0275b6';
import { perFrame } from './iskry.js?v=cb0275b6';
import { suction } from './zacmienie.js?v=cb0275b6';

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
    this.seal?.quit(); this.seal = null;
    if (this.dusk) { this.dusk = false; world.setDark(0); }
    this.rage = 0; this.milczy = null;
  },

  // ---------- Cięcie Ciszy: zapada mrok i całą arenę przecinają kolejne linie, zawsze przez miejsce, w którym stoisz
  *cast_cut() {
    const { world } = this.G, n = 2 + this.phase, WARN = 1.05; let a = Math.random() * Math.PI;
    this.mouthTo = .5; this.dusk = true; world.setDark(.6); play('silence');
    yield* this.wait(.35, (k, dt) => this.turn(3, dt));
    const queue = [], tnie = []; let t = 0; this.gra('tnie', 9, { tnie, zegar: 0 });
    const tick = (dt) => { t += dt; if (this.akt) this.akt.zegar = t; this.turn(2, dt); for (const q of [...queue]) if (t >= q.at) { queue.splice(queue.indexOf(q), 1); this.slice(q); } };
    const mark = (warn, big) => {
      const p = this.prey.pos, s = Math.sin(a), c = Math.cos(a), b = p.x * s + p.z * c, h = Math.sqrt(Math.max(1, b * b - p.x * p.x - p.z * p.z + ARENA_R ** 2));
      const from = new THREE.Vector3(p.x + s * (-b - h), 0, p.z + c * (-b - h)), w = big ? 3 : 2.5;
      this.marks.push(this.tell(from, { w, len: 2 * h, angle: a, dur: warn })); play('draw');
      const dir = new THREE.Vector3(s, 0, c), far = from.clone().addScaledVector(dir, 2 * h), eye = this.G.camera.position, flip = far.distanceTo(eye) > from.distanceTo(eye); if (flip) dir.negate();
      const end = flip ? far : from, away = Math.hypot(end.x - p.x, end.z - p.z); // ostrze czeka nad pasem po stronie dalszej od kamery, najwyżej 16 m od maga
      this.keep(blade(this.G.fx, end.clone().addScaledVector(dir, Math.max(0, away - 16)), dir, warn, big));
      queue.push({ at: t + warn, from, s, c, len: 2 * h, w, big, flip }); tnie.push({ at: t + warn, big, nr: tnie.length });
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
    this.mouthTo = 0; this.dusk = false; world.setDark(0); this.marks.length = 0; this.gra('gasnie', .5);
    yield* this.wait(.5);
  },

  /** flip: pęknięcie biegnie od drugiego końca, tam gdzie spadło ostrze. */
  slice({ from, s, c, len, w, big, ray, flip }) {
    const { fx, player, spells } = this.G, P = player.pos, to = from.clone().add(new THREE.Vector3(s * len, 0, c * len));
    if (flip) rip(fx, to, from, w, { spikes: big ? 1.25 : 1 }); else rip(fx, from, to, w, ray ? { dur: .8, spikes: 1.2 } : { spikes: big ? 1.25 : 1 });
    for (const k of ray ? [.35] : [.25, .5, .75]) chips(fx, from.clone().lerp(to, k).setY(.3), { out: 5, up: 8, dur: .6 });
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
    for (let i = 0; i < 3; i++) { this.gra('grom', .36 * this.tempo, { nr: i }); const { aim } = this.foresee(.75); this.addDrop(aim.x, aim.z, 2.7, { kind: 'bolt', dur: .8, dmg: 15 }); yield* this.wait(.36 * this.tempo, (k, dt) => this.turn(3, dt)); }
    const c = this.foresee(.6).aim.clampLength(0, ARENA_R - R - 2), spin = Math.random() * TAU, CLOSE = 1.15; let prev = null; play('charge'); this.gra('klatka', CLOSE);
    for (let i = 0; i < N; i++) { const a = spin + i / N * TAU; prev = this.addDrop(c.x + Math.sin(a) * R, c.z + Math.cos(a) * R, 1.8, { kind: 'bolt', dur: CLOSE - .3 + i * .06, dmg: 15, prev }); net.nodes.push(prev); this.pillar(prev, net, CLOSE - .3 + i * .06); }
    net.nodes.forEach((p, i) => { const q = net.nodes[(i + 1) % N]; net.marks.push(this.tell(p, { w: 1.1, len: p.distanceTo(q), angle: Math.atan2(q.x - p.x, q.z - p.z), dur: CLOSE, color: [1.5, .25, 1.9] })); });
    yield* this.wait(CLOSE, (k, dt) => { this.turn(3, dt); this.approach(13, 6, dt); });
    net.nodes.forEach((p, i) => { const q = net.nodes[(i + 1) % N]; net.fence.push([p, q]); this.fence(p, q, net); }); play('lightning'); fx.shake(.3);
    for (let step = 0, T = 2 + this.phase; step < T; step++) {
      const P = this.prey.pos, aims = [this.foresee(WARN * .85).aim, P.clone(), this.foresee(WARN * .4).aim].slice(0, Math.max(2, this.phase)), free = [...net.nodes].sort(() => Math.random() - .5);
      const lines = aims.map((t) => { const i = Math.max(0, free.findIndex((n) => Math.hypot(n.x - t.x, n.z - t.z) > 4)), m = free.splice(i, 1)[0], d = t.clone().sub(m).setY(0); return [m, m.clone().addScaledVector(d.clone().normalize(), d.length() + 12)]; });
      net.marks = lines.map(([m, q]) => this.tell(m, { w: 2.4, len: m.distanceTo(q), angle: Math.atan2(q.x - m.x, q.z - m.z), dur: WARN, color: [1.5, .25, 1.9] })); play('ready'); this.gra('razi', WARN + .22, { nr: step });
      yield* this.wait(WARN, (k, dt) => { this.turn(2, dt); this.approach(13, 4, dt); for (const [m] of lines) if (Math.random() < dt * 30) fx.burst({ x: m.x, y: 3.2, z: m.z }, { n: 2, color: [2.2, .9, .15], speed: 5, size: .4, life: .3 }); });
      this.discharge(lines); yield* this.wait(.22);
    }
    this.mouthTo = 0; this.endNet(); this.gra('gasnie', .4);
    yield* this.wait(.4);
  },
  /** Płot między słupami p i q: rani przy dotknięciu, zryw przez niego przechodzi. */
  fence(p, q, net) {
    inkFence(this.G.fx, p, q, () => this.net === net);
  },
  touchFence() {
    const { player } = this.G, P = player.pos; if (!this.net || P.y > 2.3) return;
    for (const [p, q] of this.net.fence) {
      const dx = q.x - p.x, dz = q.z - p.z, k = THREE.MathUtils.clamp(((P.x - p.x) * dx + (P.z - p.z) * dz) / (dx * dx + dz * dz), 0, 1), x = p.x + dx * k, z = p.z + dz * k;
      if (Math.hypot(P.x - x, P.z - z) > .5) continue;
      if (player.hurt(9, { x, z }, 10)) bolt(this.G.fx, new THREE.Vector3(x, 2.4, z), player.center.clone(), { w: .16, dur: .25, amp: .3 });
      return;
    }
  },

  // ---------- Las włóczni: wbijają się, a potem wyrywają się z ziemi i polują na gracza; na koniec wracają do Malgora, zahaczając o niego po drodze
  *cast_spears() {
    const { fx, player, spells } = this.G, n = 4 + this.phase, list = [], PINK = [1.7, .2, .9];
    this.mouthTo = 1; this.hoverTo = 6; play('roar'); this.gra('ryk', .35);
    const tmp = new THREE.Vector3(), ease = (l, y, d, dt, q = 10) => { l.m.position.y += (y - l.m.position.y) * Math.min(1, dt * q); aimSpear(l.m, d, dt, q); }; // wszystko poza lotem dochodzi do pozy płynnie
    const rest = (l, dt) => ease(l, 1.05, tmp.set(l.v.x * .55, -.85, l.v.z * .55), dt, 16); // wbita: ostrzem w posadzce
    const strike = (l, a, b) => { // czy włócznia przeszła przez kogoś między a i b
      const hit = (P) => { const dx = b.x - a.x, dz = b.z - a.z, k = THREE.MathUtils.clamp(((P.x - a.x) * dx + (P.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(P.x - a.x - dx * k, P.z - a.z - dz * k) < .95 && P.y < 1.9; };
      if (!l.hit && hit(player.pos)) { l.hit = true; player.hurt(15, null, 16); } if (!l.soak && spells.double && hit(spells.double.pos)) { l.soak = true; spells.absorb(); }
    };
    yield* this.wait(.35, (k, dt) => this.turn(5, dt));
    for (let i = 0; i < n; i++) {
      const { aim } = this.foresee(.75), r = i % 2 ? 6 + Math.random() * 3 : 0, a = Math.random() * TAU;
      const p = this.addDrop(aim.x + Math.sin(a) * r, aim.z + Math.cos(a) * r, 2.2, { kind: 'lance', dur: .85, dmg: 12, ink: 14 }), drop = this.drops.at(-1);
      const from = this.mouthPos(), l = { ...throwSpear(fx, from, p.clone().setY(1.05), .85), p, drop, t: -.85, v: p.clone().sub(from).setY(0).normalize() }; this.keep(l.e); this.keep(l.trail); list.push(l); play('spear'); this.gra('plucie', .26 * this.tempo, { nr: i });
      const air = l.fly; l.fly = (dt) => { l.t += dt; air(l.t + .85); };
      yield* this.wait(.26 * this.tempo, (k, dt) => { this.turn(4, dt); for (const q of list) if (q.t < 0) q.fly(dt); });
    }
    this.gra('czeka', .75); yield* this.wait(.75, (k, dt) => { this.turn(3, dt); for (const q of list) if (q.t < 0) q.fly(dt); });

    const WARN = .72, GAP = .24, v = new THREE.Vector3(); this.spreadTo = .6;
    for (let round = 0; round < (this.phase > 2 ? 2 : 1); round++) {
      this.gra('wyrywa', 9); for (const h of this.hands) h.lift = 4.5; // wyrywa je gestem obu łap
      play('charge'); for (const l of list) { l.drop?.scar?.quit(); l.scar?.quit(); chips(fx, l.p, { out: 5, up: 8, dur: .6 }); }
      list.sort(() => Math.random() - .5).forEach((l, i) => Object.assign(l, { t: -.45 - i * GAP, hit: false, soak: false, state: 0, y0: l.m.position.y }));
      while (list.some((l) => l.state < 2)) {
        const dt = yield; this.turn(2, dt);
        list.forEach((l, i) => {
          if (l.state > 1) return rest(l, dt); l.t += dt; const P = this.prey.pos, pos = l.m.position;
          if (!l.state) { // wisi i odwraca się ostrzem za graczem
            tmp.set(P.x - pos.x, 0, P.z - pos.z); tmp.y = -.95 * tmp.length(); ease(l, 3.6 + Math.sin(this.G.time * 5 + i) * .25, tmp, dt, 7); // pochylona, więc z daleka widać całą, a nie sam grot
            if (l.t < 0) return;
            const aim = i % 3 === 1 ? P.clone() : this.foresee(WARN + .12).aim, R = ARENA_R - 2, a = Math.hypot(aim.x - l.p.x, aim.z - l.p.z) > 1 ? Math.atan2(aim.x - l.p.x, aim.z - l.p.z) : Math.random() * TAU; v.set(Math.sin(a), 0, Math.cos(a));
            const q = l.p.dot(v), far = -q + Math.sqrt(Math.max(0, q * q - l.p.lengthSq() + R * R)); l.len = THREE.MathUtils.clamp(Math.hypot(aim.x - l.p.x, aim.z - l.p.z) + 12, 2, Math.max(2, far)); l.to = l.p.clone().addScaledVector(v, l.len); l.state = 1;
            l.mark = this.tell(l.p, { w: 2.2, len: l.len, angle: a, dur: WARN, hold: l.len / 75, color: PINK }); this.marks.push(l.mark); play('ready'); return;
          }
          const FLY = l.len / 75;
          if (l.t < WARN) { v.copy(l.to).sub(l.p).normalize(); pos.x = l.p.x - v.x * l.t * 1.4; pos.z = l.p.z - v.z * l.t * 1.4; ease(l, 1.2 + Math.sin(l.t * 70) * .05, v, dt, 14); return; } // cofa się jak napięta cięciwa
          const was = { x: pos.x, z: pos.z }, k = Math.min(1, (l.t - WARN) / FLY); if (!l.gone) { l.gone = true; l.v.copy(l.to).sub(l.p).normalize(); this.keep(spearTrail(fx, [l.p.clone().setY(1.2), l.p.clone().lerp(l.to, .5).setY(1.2), l.to.clone().setY(1.2)], FLY)); play('spear'); }
          pos.lerpVectors(l.p, l.to, k).setY(1.2); aimSpear(l.m, l.v); strike(l, was, pos);
          if (k >= 1) { l.state = 2; l.gone = false; l.p = l.to.clone(); play('spearin'); star(fx, tmp.copy(pos), 1.9, { arms: 7 }); chips(fx, pos, { out: 6, up: 6, dur: .6 }); l.scar = this.keep(scar(fx, l.p, 1.5, 14)); }
        });
      }
      this.marks.length = 0;
    }
    // powrót: na końcu włócznia wznosi się do paszczy; to tylko wygląd, trafienia liczą się przy ziemi
    const lift = (k) => 1.2 + (this.center.y - 1.2) * THREE.MathUtils.smoothstep(k, .8, 1);
    // każda leci łukiem przez miejsce, w którym gracz zaraz będzie
    for (const h of this.hands) h.lift = 0; this.hoverTo = 4.6; this.cue();
    const BACK = 1.15, home = this.pos.clone().setY(0), aim = this.foresee(BACK).aim;
    list.forEach((l, i) => {
      const mid = aim.clone(), a = Math.random() * TAU, r = i % 2 ? 3.5 : 0; mid.x += Math.sin(a) * r; mid.z += Math.cos(a) * r;
      const c = mid.multiplyScalar(2).addScaledVector(l.p, -.5).addScaledVector(home, -.5); l.hit = l.soak = false;
      l.path = Array.from({ length: 25 }, (_, j) => { const k = j / 24; return new THREE.Vector3().addScaledVector(l.p, (1 - k) ** 2).addScaledVector(c, 2 * k * (1 - k)).addScaledVector(home, k * k).clampLength(0, ARENA_R - 1.5); });
      this.marks.push(this.tell(new THREE.Vector3(), { w: 2, path: l.path, dur: BACK, hold: .42, color: PINK }));
    });
    this.gra('wola', BACK); play('charge'); yield* this.wait(BACK, (k, dt) => { this.turn(3, dt); for (const l of list) ease(l, 1.2 + Math.sin(k * 60) * .06 * k, tmp.copy(l.path[2]).sub(l.path[0]), dt, 3 + k * 9); });
    this.gra('zgarnia', .42); play('tear'); for (const l of list) { l.drop?.scar?.quit(); l.scar?.quit(); chips(fx, l.p, { out: 5, up: 7, dur: .6 }); this.keep(spearTrail(fx, l.path.map((q, j) => q.clone().setY(lift(j / 24))), .42, 18)); }
    yield* this.wait(.42, (k, dt) => {
      const q = k * 24, i = Math.min(23, Math.floor(q));
      for (const l of list) { const was = { x: l.m.position.x, z: l.m.position.z }; l.m.position.lerpVectors(l.path[i], l.path[i + 1], q - i).setY(lift(k)); aimSpear(l.m, tmp.copy(l.path[i + 1]).sub(l.path[i]).setY(lift((i + 1) / 24) - lift(i / 24))); strike(l, was, l.m.position); }
    });
    for (const l of list) l.e.quit();
    this.gra('lyka', .5); this.recoil = 1; star(fx, this.center, 5.5, { arms: 11 }); chips(fx, this.center, { out: 13, up: 8 }); fx.shake(.4); play('spearin');
    this.marks.length = 0; this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0;
    yield* this.wait(.5);
  },

  // ---------- Sobowtór: cienie krążą wokół gracza i atakują razem z Malgorem. Strzał w cień wraca do strzelca, a złoto kapie tylko z prawdziwego
  *cast_shade() {
    const { fx, hud, world, player } = this.G, count = this.phase > 2 ? 3 : 2;
    this.mouthTo = 0; this.dusk = true; world.setDark(.45); play('double'); this.gra('zwija', .45);
    yield* this.wait(.45, (k, dt) => { this.turn(3, dt); fx.burst(this.center, { n: perFrame(8, dt), color: TOXIC, speed: 8, size: .7, life: .5, spread: 4 }); });
    this.trick = true; for (const h of this.hands) h.h.visible = false;
    for (let i = 0; i < count; i++) this.copies.push(this.makeCopy());
    poglos(this.G, this.pos, TOXIC, 14, .6); fx.shake(.4); play('roar');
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
      this.mouthTo = 1; this.hoverTo = 3.8; this.gra('zdemaskowany', 1.4); yield* this.wait(1.4);
    } else { for (const c of this.copies) this.dropCopy(c, true); this.copies.length = 0; this.unveil(); fx.shake(.5); play('thud'); }
    this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .4);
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
      if (!S.all.includes(q.b)) S.spit = null; else { fx.burst(this.mouthPos(q.b), { n: perFrame(3, dt), color: HOT, speed: 5, size: .7, life: .25 }); if ((q.t -= dt) <= 0) { this.volley(this.phase > 2 ? 5 : 4, .34, 12, q.b); S.spit = null; } } }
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
        if (!l.to) { l.to = this.foresee(WARN * .85).aim.clampLength(0, ARENA_R - 5); l.from = l.b.pos.clone(); this.marks.push(this.tell(l.to, { r: R, dur: WARN, ...(l.wave ? { color: [2.4, 1.5, .15] } : {}) })); }
        const k = Math.min(1, (t - l.at) / WARN), e = Math.min(1, k / .75), f = Math.max(0, (k - .84) / .16);
        l.b.pos.lerpVectors(l.from, l.to, e * e * (3 - 2 * e)); high(l.b, TOP + (3.9 - TOP) * f * f);
        if (k < 1) continue;
        l.done = true; fx.shake(.5); play('boom'); poglos(this.G, l.to, HOT, R * 1.4, .35); fx.burst(l.to, { n: 70, color: HOT, speed: 16, size: .5, life: .7, gravity: 18, up: 5, spread: 5 });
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
      hit = true; fx.shake(.7); play('boom'); poglos(this.G, at, TOXIC, 13, .5); fx.sphere(at.clone().setY(4), [1.3, .2, 1.2], 6, .35); fx.burst(at.clone().setY(3), { n: 130, color: TOXIC, speed: 19, size: .55, life: .8 });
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
    const mark = this.tell(b.pos, { w: 5.6, len: far + 3, angle: a, dur: warn, hold: far / 48 }); this.marks.push(mark);
    return { b, v, far, mark, from: b.pos.clone(), t: -warn, hit: false };
  },
  /** Prowadzi szarżę klatka po klatce; true = skończona. */
  dive(l, dt) {
    const { fx, player, spells } = this.G, was = l.t, k = Math.min(1, (l.t += dt) / (l.far / 48));
    if (l.b === this && l.t > -.1) this.passUntil = this.G.time + .25; // ciało nie spycha gracza z toru, inaczej wypad prawdziwego nigdy by nie trafił
    if (l.t < 0) return false;
    if (was < 0) play('lunge');
    l.b.pos.copy(l.from).addScaledVector(l.v, l.far * k); fx.burst({ x: l.b.pos.x, y: 4, z: l.b.pos.z }, { n: perFrame(6, dt), color: HOT, speed: 6, size: .8, life: .4, spread: 4 });
    if (!l.hit && Math.hypot(player.pos.x - l.b.pos.x, player.pos.z - l.b.pos.z) < 2.8) { l.hit = true; player.hurt(16, l.b.pos, 24); }
    spells.touch(l.b.pos, 2.8); return k >= 1;
  },
  unveil() { this.trick = false; for (const h of this.hands) { h.h.visible = true; h.pos.set(this.pos.x, 2, this.pos.z); } if (this.dusk) { this.dusk = false; this.G.world.setDark(0); } },

  /** Kopia dzieli siatki z oryginałem, a materiały bierze z gotowego kompletu, więc nic nie trzeba po niej sprzątać poza samym obiektem. */
  makeCopy() {
    const mesh = this.mesh.clone(), [core, upper, lower] = mesh.children; core.material = this.maw.dark; for (const o of mesh.children.filter((q) => q.isLight)) o.removeFromParent();
    this.form.fake(mesh);
    this.G.scene.add(mesh);
    return { mesh, core, upper, lower, pos: this.pos.clone(), center: this.center.clone(), angle: this.angle, ph: 1 + Math.random() * 4 };
  },
  dropCopy(c, pop = false) {
    this.form.drop(c.mesh);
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
  // ---------- Odroczony wyrok: nacina posadzkę za graczem, a potem wali łapami i cały ślad otwiera się po kolei
  *cast_wyrok() {
    const { fx, player } = this.G, N = 5 + this.phase, EVERY = .34, R = 2.1, L = [], WARN = .95, GAP = .13; let last = null, t = EVERY;
    this.mouthTo = .3; play('wyrokmlot', 0, { zly: true, vol: .5 }); this.gra('gasnie', N * EVERY + .3);
    yield* this.wait(N * EVERY + .3, (k, dt) => {
      this.turn(3, dt); this.approach(13, 4, dt); if ((t += dt) < EVERY || L.length >= N) return; t = 0; const p = this.prey.pos.clone().setY(0);
      if (last && p.distanceTo(last) < 1.5) return; last = p; const a = Math.random() * TAU, d = new THREE.Vector3(Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5);
      L.push(p); rip(fx, p.clone().sub(d), p.clone().add(d), .8, { dur: .35, spikes: 0 }); p.znak = this.keep(scar(fx, p, 1.1, 9)); play('wyroknac', L.length, { zly: true, vol: .8 });
    });
    if (!L.length) L.push(this.prey.pos.clone().setY(0));
    const home = this.pos.clone().setY(0), at = (h, y) => { const s = Math.sin(this.angle), c = Math.cos(this.angle), x = h.sx * 3.4; h.over = { x: home.x + s * 3.4 + c * x, y, z: home.z + c * 3.4 - s * x }; };
    this.mouthTo = 1; play('charge'); this.gra('ryk', WARN); L.forEach((p, i) => { p.znak?.quit?.(); this.addDrop(p.x, p.z, R, { kind: 'wyrok', dur: WARN + i * GAP, dmg: 14, poise: 14, ink: 1.4, nr: i }); });
    yield* this.wait(WARN - .06, (k, dt) => { home.copy(this.pos).setY(0); this.turn(2, dt); for (const h of this.hands) at(h, k < .82 ? 4 + 6 * Math.min(1, k * 2) : 10 - 9.3 * ((k - .82) / .18) ** 2); });
    play('wyrokmlot', 0, { zly: true }); fx.shake(.5); for (const h of this.hands) star(fx, new THREE.Vector3(h.over.x, .9, h.over.z), 2, { arms: 7 });
    yield* this.wait(L.length * GAP + .1); for (const h of this.hands) h.over = null;
    this.mouthTo = 0; this.gra('gasnie', .4); yield* this.wait(.4);
  },

  // ---------- Ostatnie słowo: milknie z zaciśniętą paszczą. Kto wtedy w niego trafi, dostaje ryk w twarz; kto poczeka, ma chwilę na bezkarny cios
  *cast_slowo() {
    const { fx, hud } = this.G, ROUNDS = this.phase > 2 ? 2 : 1, HUSH = 1.5, ARC = .42, LEN = 34;
    for (let r = 0; r < ROUNDS; r++) {
      this.mouthTo = 0; this.hoverTo = 4.6; this.gra('gasnie', .6); play('slowocisza', 0, { zly: true }); // chwila na to, żeby kule w locie zdążyły dolecieć
      yield* this.wait(.6, (k, dt) => { this.turn(3, dt); for (let j = perFrame(1.2, dt); j--;) suction(fx, this.center, TOXIC, 8); });
      const M = this.milczy = { hit: false, mark: null }; hud.attack('Milczy: nie strzelaj!', HUSH); this.seal?.quit(); this.seal = seal(fx, () => this.mesh.position);
      yield* this.wait(HUSH, (k, dt) => { if (M.hit) return; this.turn(1.5, dt); });
      this.milczy = null; this.seal?.quit(); this.seal = null;
      if (!M.hit) { play('slowopudlo', 0, { zly: true }); hud.number(this.center, 'Nikt się nie odezwał!', '#8ff0e0', true); this.mouthTo = 1; this.hoverTo = 3.8; this.gra('zdemaskowany', 1.3); yield* this.wait(1.3); this.mouthTo = 0; continue; }
      const a = this.toPlayer(), WARN = .62; this.marks.push(this.tell(this.pos.clone().setY(0), { r: LEN, dur: WARN, arc: ARC, angle: a })); play('ready'); this.gra('ryk', WARN);
      yield* this.wait(WARN, (k, dt) => { this.angle += Math.atan2(Math.sin(a - this.angle), Math.cos(a - this.angle)) * Math.min(1, dt * 14); if (k > .7) this.mouthTo = 1; });
      play('slowokrzyk', 0, { zly: true }); fx.shake(.7); this.recoil = .8; this.marks.length = 0; const c0 = this.pos.clone().setY(0), P = this.G.player.pos, S = this.G.spells;
      for (let i = -2; i <= 2; i++) { const b = a + i * ARC * .42, s = Math.sin(b), c = Math.cos(b), q = c0.x * s + c0.z * c, len = Math.min(LEN, -q + Math.sqrt(Math.max(1, q * q - c0.lengthSq() + ARENA_R ** 2))); rip(fx, c0, c0.clone().add(new THREE.Vector3(s * len, 0, c * len)), 1.7, { dur: .5, run: .12, spikes: i ? .8 : 1.2 }); }
      const w = (q) => { const d = Math.atan2(q.x - c0.x, q.z - c0.z) - a; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < ARC && q.y < 5; };
      if (S.double && w(S.double.pos)) S.absorb(); if (w(P)) this.G.player.hurt(18, c0, 24);
      yield* this.wait(.45); this.mouthTo = 0;
    }
    this.hoverTo = 5.2; this.gra('gasnie', .4); yield* this.wait(.4);
  },
  /** Coś trafiło go w ciszy: cios przepada, a on zaraz odpowie. */
  uslyszal(at) { const M = this.milczy, { hud, fx } = this.G; if (!M.hit) { M.hit = true; hud.number(at, 'Usłyszał!', '#ff6f8a', true); play('steal'); fx.shake(.3); this.flash = .5; star(fx, this.center.clone(), 3.4, { arms: 11, dur: .3 }); } else if (Math.random() < .3) hud.number(at, 'cisza', '#9aa4b8'); },

  *cast_pact() {
    const { fx, hud, scene } = this.G;
    this.castCd = 20; this.mouthTo = 1; this.hoverTo = 6.5; play('pact'); this.gra('rozrywa', .8);
    yield* this.wait(.8, (k, dt) => { // rozrywa sobie pierś
      this.turn(3, dt); const s = Math.sin(this.angle), c = Math.cos(this.angle);
      for (const h of this.hands) { const x = h.sx * (1 + k * 3.4); h.over = { x: this.pos.x + s * 3.6 + c * x, y: this.center.y - .6, z: this.pos.z + c * 3.6 - s * x, size: 1.1 }; }
      fx.burst(this.mouthPos(), { n: perFrame(3, dt), color: BLOOD, speed: 5, size: .5, life: .6, gravity: 14 });
    });
    for (const h of this.hands) h.over = null;
    const give = Math.max(0, Math.min(160, this.hp - this.floor() - 1));
    this.hp -= give; if (give) hud.number(this.center, `-${Math.round(give)}`, '#ff5a4a', true);
    this.flash = 1; fx.shake(.7); play('roar'); this.seal?.quit(); this.seal = seal(fx, () => this.mesh.position); star(fx, this.mouthPos(), 5, { arms: 13, dur: .4 }); chips(fx, this.center, { out: 20, up: 12, dur: 1.1 }); chips(fx, this.center, { out: 11, up: 18, dur: 1.2 }); fx.light(this.center, 0xff1a10, 300, .5);
    const N = 8 + this.phase, WARN = 1; // dwa razy promienie krwi, za każdym razem inaczej ułożone
    for (let round = 0; round < 2; round++) {
      const { aim } = this.foresee(WARN), from = this.pos.clone().setY(0), a0 = Math.atan2(aim.x - from.x, aim.z - from.z); // jeden promień zawsze tam, dokąd biegnie gracz
      const rays = Array.from({ length: N }, (_, i) => { const a = a0 + i / N * TAU, s = Math.sin(a), c = Math.cos(a), b = from.x * s + from.z * c; return { a, s, c, w: 2.5, from, len: -b + Math.sqrt(Math.max(1, b * b - from.lengthSq() + ARENA_R ** 2)) }; });
      for (const r of rays) this.marks.push(this.tell(from, { w: r.w, len: r.len, angle: r.a, dur: WARN })); play('charge'); this.gra('krew', WARN, { nr: round });
      yield* this.wait(WARN, (k, dt) => { this.turn(2, dt); fx.burst(this.center, { n: perFrame(2, dt), color: BLOOD, speed: 7, size: .5, life: .5, gravity: 10 }); });
      for (const r of rays) this.slice({ ...r, ray: true }); this.gra('tryska', .12); this.recoil = .8; fx.shake(.3); this.marks.length = 0;
      yield* this.wait(.12);
    }
    this.rage = RAGE; this.bleedT = .5; this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .2);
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
      fx.burst(this.center, { n: perFrame(2, dt), color: BLOOD, speed: 3, up: 5, size: .7, life: .6, spread: 5 });
      if (!['cast', 'rest', 'transition'].includes(this.last) && (this.bleedT -= dt) <= 0) { this.bleedT = 1.5; this.bleed(); }
      if ((this.rage -= dt) <= 0) { this.rage = 0; this.seal?.quit(); this.seal = null; this.combo = 1; this.G.hud.number(this.center, 'Szał minął', '#9aa4b8'); }
    }
    for (const b of [...this.G.spells.bolts]) { // strzały w podróbkę
      const c = this.copies.find((q) => b.m.position.distanceTo(q.center) < 3.7); if (!c) continue;
      const i = this.G.spells.bolts.indexOf(b); this.G.spells.ogien.trafienie(b); this.G.spells.bolts.splice(i, 1); this.repayShot(c);
    }
    const t = this.G.time;
    for (const c of this.copies) {
      c.rest -= dt; if (c.owe > 0) { fx.burst(this.mouthPos(c), { n: perFrame(3, dt), color: HOT, speed: 5, size: .7, life: .25 }); if ((c.owe -= dt) <= 0) { c.rest = .7; this.volley(3, .3, 13, c); } }
      c.center.set(c.pos.x, (c.y ?? Math.min(6, this.hover)) + Math.sin(t * 1.6 + c.ph) * .22, c.pos.z); c.mesh.position.copy(c.center);
      const P = this.prey.pos, d = Math.atan2(P.x - c.pos.x, P.z - c.pos.z) - c.angle; c.angle += THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -3 * dt, 3 * dt);
      c.mesh.rotation.set(Math.sin(t * 1.1 + c.ph) * .04, c.angle, Math.sin(t * .9 + c.ph) * .05);
      this.jaw(c); c.core.scale.copy(this.core.scale);
    }
  },
};
