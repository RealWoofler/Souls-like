import * as THREE from 'three';
import { toon } from './toon.js?v=8f37c416';

const V = (...a) => new THREE.Vector3(...a), { clamp, lerp } = THREE.MathUtils, DOWN = V(0, -1, 0), UP = V(0, 1, 0);
const COLORS = { szata: 0x35284f, ciemny: 0x4b3a6c, podszewka: 0x8d1426, krew: 0x9c1a2a, kosc: 0xd8cdb4, stara: 0xa8977a, zloto: 0xc08a2c, miedz: 0x7d4a24, zelazo: 0x565268, drewno: 0x5a262a, lakier: 0x7a2a1c, gardlo: 0x3a0510, tusz: 0x07040c, boazeria: 0x3a1a24, marmur: 0x6d5a62, kurtyna: 0x7a0f1e, mrok: 0x0a0409 };
const L1 = 1.9, SHOULDER = [1.1, 4.7, .15], TWICE = ['uarm', 'farm'];
// ile sięga przedramię: do dłoni albo do końca pałki
const REACH = { chor: 2.2, beben: 3.9, cello: 2.35 };

/** Skleja kawałki jednej części ciała w jedną bryłę z kolorami w wierzchołkach, żeby cały grajek kosztował tylko kilka rysowań. */
export function fuse(list) {
  const pos = [], nor = [], col = [], idx = [];
  for (const { geometry: g, mat } of list) {
    const p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(COLORS[mat] ?? 0xffffff), o = pos.length / 3;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < p.count; i++) idx.push(i + o);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  return g;
}

/** Chórzyści, bębniarze i wiolonczeliści za krawędzią areny. Każdy naprawdę gra: uderza w kocioł, ciągnie smyczek, otwiera szczękę. */
export class Orchestra {
  constructor(scene, model, glow) {
    this.scene = scene; this.glow = glow; this.players = []; this.mat = toon({ color: 0xffffff, vertexColors: true, hatch: true }); const sets = {};
    for (const o of model.children) { const [key, mat] = o.name.split('_'), [kind, part] = key.split('-'); (((sets[kind] ??= {})[part] ??= { body: [], zar: [] })[mat === 'zar' ? 'zar' : 'body']).push({ geometry: o.geometry, mat }); }
    this.geo = {}; for (const k in sets) { this.geo[k] = {}; for (const q in sets[k]) { const s = sets[k][q]; this.geo[k][q] = { body: fuse(s.body), zar: s.zar.length ? fuse(s.zar) : null }; } }
  }

  seat(kind, a, r, scale = .82) {
    const m = new THREE.Group(), J = {}, glow = [], add = (name, part) => { const g = new THREE.Group(), q = this.geo[kind][part]; g.add(new THREE.Mesh(q.body, this.mat)); if (q.zar) { const z = new THREE.Mesh(q.zar, this.glow); g.add(z); glow.push(z); } J[name] = g; return g; };
    for (const part in this.geo[kind]) if (TWICE.includes(part)) for (const s of 'RL') m.add(add(part + s, part)); else m.add(add(part, part));
    J.head.position.set(0, 5.3, .12); J.head.rotation.order = 'YXZ'; if (J.jaw) { J.head.add(J.jaw); J.jaw.position.set(0, .62, 0); }
    if (J.inst) { J.inst.position.set(.15, .1, 1.95); J.inst.rotation.set(-.12, .10, -.21); }
    m.position.set(Math.sin(a) * r, -.3, Math.cos(a) * r); m.rotation.y = a + Math.PI; m.scale.setScalar(scale); this.scene.add(m);
    const p = { m, J, glow, kind, a, r, hit: 0, ph: Math.random() * 6, live: 1, open: 0, look: 0, n: this.players.length, at: [V(-1.2, 2.4, 1), V(1.2, 2.4, 1)] }; this.players.push(p); return p;
  }

  /** Zgina rękę tak, żeby jej koniec trafił w punkt; łokieć ucieka na zewnątrz i w dół. */
  arm(p, i, to, l2) {
    const sx = i ? 1 : -1, s = i ? 'L' : 'R', a = V(SHOULDER[0] * sx, SHOULDER[1], SHOULDER[2]), d = to.clone().sub(a), len = clamp(d.length(), Math.abs(l2 - L1) + .05, (L1 + l2) * .995), u = d.normalize();
    const q = (len * len + L1 * L1 - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, L1 * L1 - q * q)), pole = V(sx, -.35, -.35), mid = a.clone().addScaledVector(u, q).addScaledVector(pole.addScaledVector(u, -pole.dot(u)).normalize(), h), end = a.clone().addScaledVector(u, len);
    const up = p.J['uarm' + s], low = p.J['farm' + s]; up.position.copy(a); up.quaternion.setFromUnitVectors(DOWN, mid.clone().sub(a).normalize()); low.position.copy(mid); low.quaternion.setFromUnitVectors(DOWN, end.clone().sub(mid).normalize()); return end;
  }

  /** beat: czas w ćwierćnutach, section: kto teraz atakuje, muted(i): czy grajek milczy, prey: na kogo patrzą. */
  update(dt, t, beat, section, muted, prey, cam) {
    const f = beat % 1, bar = beat % 3 / 3;
    for (const p of this.players) {
      const { m, J, kind } = p, quiet = muted(p.n), on = section === kind, e = 1 - Math.exp(-14 * dt); p.hit = Math.max(0, p.hit - dt * 3); p.live += ((quiet ? 0 : 1) - p.live) * (1 - Math.exp(-5 * dt));
      const live = p.live, jump = ((1 - f) ** 2 * (on ? .45 : .15) + p.hit * .6) * live, sway = Math.sin(beat * Math.PI / 1.5 + p.ph);
      const near = clamp((13 - Math.hypot(cam.x - m.position.x, cam.z - m.position.z)) / 4, 0, 1); // grajek tuż przy kamerze chowa się w dół, żeby nic nie zasłaniał
      m.position.y += (Math.sin(t * .9 + p.ph) * .25 + jump + .9 - (1 - live) * 1.3 - near * (p.haul ? 0 : 11) - m.position.y) * e;
      m.rotation.z = sway * (on ? .10 : .05) * live; m.rotation.x = lerp(.22, on ? .10 : 0, live) + (p.haul?.lean ?? 0);
      let turn = Math.atan2(prey.x - m.position.x, prey.z - m.position.z) - m.rotation.y; turn = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -.65, .65); p.look += (turn * live - p.look) * (1 - Math.exp(-4 * dt)); // głowy powoli odwracają się za magiem
      for (const z of p.glow) z.visible = live > .5;
      const to = [V(), V()], rest = (i) => V((i ? 1 : -1) * 1.5, 2.0, .9); let nod = 0, tilt = sway * .06;

      if (kind === 'chor') {
        const want = on ? .55 + .45 * Math.cos((beat + p.n * .2) * Math.PI) ** 2 : .12 + .16 * Math.max(0, Math.sin(bar * Math.PI * 2 + p.ph * .3)); p.open += (Math.max(want, p.hit, p.haul?.open ?? 0) * live - p.open) * (1 - Math.exp(-12 * dt));
        const o = p.open; J.jaw.rotation.x = o * .55; J.jaw.position.y = .62 - o * .34; nod = -.34 * o + .12 * (1 - o);
        const k = clamp((o - .3) * 1.7, 0, 1); for (const i of [0, 1]) { const s = i ? 1 : -1; to[i].set(s * lerp(.55, 2.7, k), lerp(3.5, 6.3 + Math.sin(t * 2 + p.ph + i) * .25, k), lerp(1.9, 1.6, k)); }
      } else if (kind === 'beben') { // ręce uderzają na przemian, a w ataku obie naraz
        for (const i of [0, 1]) {
          const x = ((beat + i + (p.n % 2)) % 2) / 2, up = (x < .72 ? 1 - (1 - x / .72) ** 3 : 1 - ((x - .72) / .28) ** 2) * (on ? 1 : .45) * (1 - p.hit * .95), s = i ? 1 : -1;
          to[i].set(s * lerp(.65, 1.5, up), lerp(2.95, 6.5, up), lerp(2.95, 2.1, up)); nod += (1 - up) * .10;
        }
      } else { // smyczek: jedno pociągnięcie na uderzenie, w ataku dwa razy szybsze
        const w = Math.sin(beat * Math.PI * (on ? 1 : 1 / 1.5) + p.ph * .2), hand = V(-2.35 - w * .95, 2.45 + w * .12, 2.75 - Math.abs(w) * .2); to[0].copy(hand); to[1].set(1.35, 5.2 + Math.sin(Math.floor(beat) * 2.4 + p.n) * .55, 2.35); nod = .14 + w * .05; tilt = .20 + w * .07;
      }
      if (p.haul) { to[0].copy(p.haul.r); to[1].copy(p.haul.l); } // rzuca linę albo ją ciągnie
      for (const i of [0, 1]) { p.at[i].lerp(to[i].lerp(rest(i), 1 - live), kind === 'beben' || p.haul ? 1 - Math.exp(-34 * dt) : e); const end = this.arm(p, i, p.at[i], REACH[kind]); if (J.bow && !i) { J.bow.position.copy(end); J.bow.quaternion.setFromUnitVectors(UP, V(.65, 2.5, 2.8).lerp(V(end.x + .4, end.y - 3, end.z), 1 - live).sub(end).normalize()); } }
      J.head.rotation.set(lerp(.55, nod, live), p.look, tilt * live);
    }
  }
}
