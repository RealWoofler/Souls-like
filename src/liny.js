import * as THREE from 'three';
import { toon } from './toon.js?v=9235cfbd';

const V = (...a) => new THREE.Vector3(...a), { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = Math.PI * 2, UP = V(0, 1, 0);
const A = V(), B = V(), C = V(), D = V();
export const hemp = (emissive = 0x3a2a14) => toon({ color: 0xffffff, vertexColors: true, emissive });
const HEMP = [[.80, .60, .34], [.36, .21, .10]]; // jasne i ciemne włókno: konopie chóru
export const RED = [[.50, .02, .045], [.13, .004, .015]]; // nici Mistrza

/** Sznur przez dowolne punkty; jasne i ciemne pasy udają skręcone włókna. */
export class Cord {
  constructor(parent, n, r, mat, sides = 6, [light, dark] = HEMP) {
    Object.assign(this, { n, r, sides, pts: Array.from({ length: n }, () => V()) }); const geo = this.geo = new THREE.BufferGeometry(), idx = [], col = new Float32Array(n * sides * 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { col.set((i + j) % 3 ? light : dark, (i * sides + j) * 3); if (i) { const a = (i - 1) * sides + j, b = (i - 1) * sides + (j + 1) % sides; idx.push(a, a + sides, b, b, a + sides, b + sides); } }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * sides * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * sides * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    this.m = new THREE.Mesh(geo, mat); this.m.frustumCulled = false; this.m.visible = false; parent.add(this.m);
  }
  /** Przelicza bryłę po zmianie this.pts. */
  draw() {
    const { pts, n, r, sides } = this, p = this.geo.attributes.position, q = this.geo.attributes.normal; B.set(.31, .12, .94);
    for (let i = 0; i < n; i++) {
      A.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); C.crossVectors(A, B); if (C.lengthSq() < 1e-4) C.crossVectors(A, UP); C.normalize(); D.crossVectors(C, A); B.copy(D); // układ niesiony wzdłuż sznura, więc się nie przekręca
      for (let j = 0; j < sides; j++) { const a = j / sides * TAU, c = Math.cos(a), s = Math.sin(a), k = i * sides + j, x = C.x * c + D.x * s, y = C.y * c + D.y * s, z = C.z * c + D.z * s; q.setXYZ(k, x, y, z); p.setXYZ(k, pts[i].x + x * r, pts[i].y + y * r, pts[i].z + z * r); }
    }
    p.needsUpdate = q.needsUpdate = true; this.m.visible = true;
  }
  dispose() { this.m.removeFromParent(); this.geo.dispose(); }
}

/** Zwoje wokół ręki, nogi albo tułowia: spirala o promieniach rx i rz w układzie tej części ciała. */
function coil(part, y, rx, rz, turns, thick, mat) {
  const c = new Cord(part, turns * 18 + 1, thick, mat); c.pts.forEach((p, i) => { const k = i / (c.n - 1), a = k * turns * TAU; p.set(Math.sin(a) * rx, y + (k - .5) * turns * thick * 1.9, Math.cos(a) * rz); }); c.draw(); c.m.visible = false; return c;
}

const FLY = .36;
/**
 * Liny rzucane przez chórzystów. Każda ma właściciela (grajek), cel (część ciała Dyrygenta) i chwilę rzutu. Część przechodzi przez palce dłoni Mistrza.
 * Grajek bierze zamach, wypuszcza linę, a gdy zwoje się zacisną, zapiera się i ciągnie.
 */
export class Ropes {
  constructor(scene, list) {
    this.mat = hemp(); this.knot = new THREE.SphereGeometry(.26, 8, 6); this.hoop = new THREE.TorusGeometry(.62, .10, 5, 18);
    this.list = list.map((o, i) => { const c = new Cord(scene, o.over ? 46 : 30, .085, this.mat), knot = new THREE.Mesh(this.knot, toon({ color: 0xd8ac68, emissive: 0x3a2a14 })); knot.visible = false; scene.add(knot);
      const loops = new THREE.Group(); for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(this.hoop, knot.material); m.position.set(j * .13 - .2, -.5, Math.sin(j * 2) * .08); m.rotation.set(j * .2, Math.PI / 2 + j * .12 - .18, 0); loops.add(m); } loops.position.set(0, -2.15, 0); loops.visible = false; o.p.J.farmR.add(loops); const spare = loops.clone(); spare.scale.set(1.5, 1.25, 1.25); spare.position.y = -2.0; spare.visible = false; o.p.J.farmL.add(spare); // w prawej dłoni pętla do rzutu, w lewej zapas liny
      return { ...o, i, c, knot, loops, spare, wrap: coil(o.part, o.y, o.rx, o.rz, o.turns ?? 3, .12, this.mat), hand: V(), aim: V(), caught: false, held: V() }; });
  }
  /** t: czas sceny, loose: kiedy puszczają, hook(side, out): palec, przez który idzie lina. Wywołuje onCatch(lina), gdy ta złapie. */
  update(t, loose, hook, onCatch) {
    for (const o of this.list) {
      const { p, c, hand, aim, knot, wrap } = o, s = t - o.at, free = t - loose, far = o.over ? FLY + .12 : FLY; if (s < -.55) continue;
      // ciało grajka: zamach, rzut, zaparcie się
      const wind = smoothstep(s, -.5, -.14), cast = smoothstep(s, -.10, .06), pull = smoothstep(s, far, far + .22) * (1 - smoothstep(free, 0, .3)), heave = Math.sin(t * 9 + o.i) * .28 * pull;
      p.haul ??= { r: V(), l: V(), lean: 0, open: 0 };
      p.haul.r.set(lerp(-1.4, -1.9, wind), lerp(2.6, 6.6, wind), lerp(1.4, -1.5, wind)).lerp(A.set(-.5, 5.2, 3.5), cast).lerp(A.set(-.42, 3.5, 2.5 + heave), pull);
      p.haul.l.set(1.2, 3.2, 1.8).lerp(A.set(.9, 4.2, 2.4), wind).lerp(A.set(.45, 3.1, 1.5 - heave), pull); p.haul.lean = .20 * cast * (1 - pull) - .30 * pull - .12 * wind * (1 - cast); p.haul.open = pull;
      p.J.farmR.updateWorldMatrix(true, false); if (free < 0) o.held.copy(p.J.farmR.localToWorld(hand.set(0, -2.15, 0))); hand.copy(o.held);
      o.part.updateWorldMatrix(true, false); o.part.localToWorld(aim.set(0, o.y, 0)); o.loops.visible = s < .05; o.spare.visible = s < far; o.spare.scale.x = 1.5 * clamp(1 - s / far, .05, 1); if (s < 0) { c.m.visible = knot.visible = false; continue; }

      const k = clamp(s / far, 0, 1), tight = smoothstep(s, far, far + .16), buzz = Math.exp(-Math.max(0, s - far) * 6) * .35 * tight, slack = free > 0 ? free : 0, top = o.over ? hook(o.over, V()) : null;
      if (k >= 1 && !o.caught) { o.caught = true; onCatch?.(o); }
      const at = (u, out) => { // droga liny: łuk w powietrzu, a po zaciśnięciu prosta
        if (top) { const w = .58; if (u < w) { out.lerpVectors(hand, top, u / w); out.y += Math.sin(u / w * Math.PI) * 5 * (1 - tight); } else { const v = (u - w) / (1 - w); out.lerpVectors(top, aim, v); out.x += o.over * Math.sin(v * Math.PI) * 2.4 * (1 - tight); } }
        else { out.lerpVectors(hand, aim, u); out.y += Math.sin(u * Math.PI) * (5.5 * (1 - tight) - .25 * tight); } return out; };
      c.pts.forEach((q, i) => {
        const u = i / (c.n - 1); at(u * k, q); const wob = (1 - k) * Math.sin(u * Math.PI) * .5 + buzz * Math.sin(u * Math.PI); q.x += Math.sin(u * 14 - t * 30) * wob; q.y += Math.cos(u * 11 - t * 34) * wob;
        if (slack) { const own = top ? 1 - smoothstep(u, .5, 1) : 1 - u, fall = 13 * slack * slack * own + Math.sin(u * Math.PI) * Math.min(3, slack * 7); q.y = Math.max(.09, q.y - fall); q.x += Math.sin(u * 9 + o.i * 2) * Math.min(1.2, slack * 2) * own; } });
      c.draw(); knot.visible = k < 1; knot.position.copy(c.pts.at(-1));
      wrap.m.visible = k >= 1; if (k >= 1) { const g = Math.min(1, (s - far) / .16); wrap.m.scale.set(lerp(1.9, 1, g), 1, lerp(1.9, 1, g)); wrap.m.rotation.y = (1 - g) * -5; }
    }
  }
  hide() { for (const o of this.list) { o.c.m.visible = o.knot.visible = o.wrap.m.visible = o.loops.visible = o.spare.visible = false; o.p.haul = null; } }
  dispose() { this.hide(); for (const o of this.list) { o.c.dispose(); o.wrap.dispose(); o.knot.removeFromParent(); o.loops.removeFromParent(); o.spare.removeFromParent(); o.knot.material.dispose(); } this.knot.dispose(); this.hoop.dispose(); this.mat.dispose(); }
}

/** Wiązka nici, na której wisi dłoń Mistrza; pęka nitka po nitce. snaps: kiedy pęka każde z nich; lo i hi to końce odcinka. */
export class Fray {
  constructor(scene, lo, hi, snaps) {
    this.mat = hemp(0x1c0206); Object.assign(this, { lo, hi, snaps }); this.mid = (lo + hi) / 2;
    this.strands = snaps.map((at, i) => ({ at, i, lower: new Cord(scene, 18, .085, this.mat, 5, RED), upper: new Cord(scene, 18, .085, this.mat, 5, RED) }));
    this.rest = snaps.map((_, i) => { const c = new Cord(scene, 40, .085, this.mat, 5, RED); c.pts.forEach((p, j) => { const y = hi + j / 39 * 10, a = i / snaps.length * TAU + (y - lo) * 2.5; p.set(Math.sin(a) * .155, y, Math.cos(a) * .155); }); c.draw(); c.m.visible = false; return c; }); // zdrowa lina wyżej
  }
  /** drop: o ile opadła już dłoń razem z dolnym końcem. load: 0..1, jak mocno lina jest szarpana. */
  update(t, drop, load) {
    for (const c of this.rest) c.m.visible = true; const left = this.snaps.filter((s) => t < s).length, n = this.strands.length;
    for (const q of this.strands) {
      const base = q.i / n * TAU, age = t - q.at, gone = age > 0, peel = gone ? 1 - Math.exp(-age * 9) : 0, wag = gone ? Math.sin(age * 26 + q.i) * Math.exp(-age * 3) * .5 : 0, cut = this.mid + Math.sin(q.i * 2.4) * .22;
      const line = (y, out) => { const a = base + (y - this.lo) * 2.5, r = .155 * (left < n && !gone ? .55 + .45 * Math.abs(y - this.mid) / (this.hi - this.mid) : 1); return out.set(Math.sin(a) * r + Math.sin(t * 70 + y * 3) * .03 * load, y, Math.cos(a) * r); };
      for (const [c, from, sg] of [[q.lower, this.lo, 1], [q.upper, this.hi, -1]]) {
        c.pts.forEach((p, i) => { const s = i / 17; line(lerp(from, cut, s), p); if (gone) { const b = base + q.i * .9, f = s * s * peel; p.x += Math.sin(b) * f * (1.05 + wag); p.z += Math.cos(b) * f * (1.05 + wag); p.y -= sg * f * .55 + (sg < 0 ? 0 : f * .25); } if (sg > 0) p.y -= drop; });
        c.draw();
      }
    }
  }
  hide() { for (const c of this.rest) c.m.visible = false; for (const q of this.strands) q.lower.m.visible = q.upper.m.visible = false; }
  dispose() { for (const q of this.strands) { q.lower.dispose(); q.upper.dispose(); } for (const c of this.rest) c.dispose(); this.mat.dispose(); }
}
