/**
 * Ciało Malgora dla nowych ruchów (malgor_ruch.js): czaszka, żuchwa, oczy, aureola, grzywa z kolców i dwie łapy.
 * To nie jest szkielet człowieka. Rządzi masa łba, a reszta wisi na niej na sprężynach i dochodzi po swojemu, każda w innym tempie.
 * Wygląd się nie zmienia: te same siatki, tylko oczy mają środek w sobie (da się je zmrużyć), a palce umieją się zacisnąć.
 */
import * as THREE from 'three';
const { clamp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const TAU = Math.PI * 2, OKO = V(1.26, 1.22, 2.62), SKOS = .42;

/** Sprężyna z masą: f to drgania na sekundę, z tłumienie (1 bez dobicia, mniej = dobija i osiada). Krok jest dzielony, więc przy 30 i 144 klatkach wychodzi to samo. */
export class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  step(to, f, z, dt) { const w = TAU * f, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (w * w * (to - this.x) - 2 * z * w * this.v) * h; this.x += this.v * h; } return this.x; }
  set(x) { this.x = x; this.v = 0; }
  /** Granica: na niej gaśnie tylko prędkość na zewnątrz, więc wynik nie zależy od liczby klatek. */
  granica(a, b) { if (this.x < a) { this.x = a; this.v = Math.max(0, this.v); } else if (this.x > b) { this.x = b; this.v = Math.min(0, this.v); } return this.x; }
}
export class Spring3 {
  constructor() { this.a = [new Spring(), new Spring(), new Spring()]; this.x = V(); }
  step(x, y, z, f, d, dt) { const a = this.a; return this.x.set(a[0].step(x, f, d, dt), a[1].step(y, f, d, dt), a[2].step(z, f, d, dt)); }
  kick(x, y, z) { this.a[0].v += x; this.a[1].v += y; this.a[2].v += z; }
  limit(r) { this.a.forEach((s, i) => this.x.setComponent(i, s.granica(-r, r))); }
  set(x = 0, y = 0, z = 0) { this.a[0].set(x); this.a[1].set(y); this.a[2].set(z); this.x.set(x, y, z); }
}

/** Zaciśnięta dłoń jako druga postać siatki: palce zwijają się po łuku od kostek, a pazury chowają się w dłoń. */
function piesc(geo) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, P = p.clone(), N = n?.clone(), Y = .12, Z0 = .42, L = 1.75, MAX = 2.35;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const thumb = x < -.98 && z < 1.5 && y < .45, s = thumb ? Math.max(0, z - .1) * .55 : z - Z0; if (s <= 0) continue;
    const k = MAX / L, a = Math.min(MAX, s * k), o = y - Y, S = Math.sin(a), C = Math.cos(a), base = thumb ? .1 : Z0, rest = Math.max(0, s - L);
    z = base + S / k + o * S + rest * C; y = Y - (1 - C) / k + o * C - rest * S; if (thumb) x += s * .9; else x *= 1 - .16 * Math.min(1, s); P.setXYZ(i, x, y, z);
    if (N) { const ny = n.getY(i), nz = n.getZ(i); N.setY(i, ny * C - nz * S); N.setZ(i, ny * S + nz * C); }
  }
  g.morphAttributes.position = [P]; if (N) g.morphAttributes.normal = [N]; g.morphTargetsRelative = false; return g;
}

/** Punkty podparcia: z tysięcy wierzchołków zostają te, które przy jakimś przechyle mogą dotknąć posadzki pierwsze. P i M (zaciśnięta dłoń) to płaskie listy x, y, z. */
const KIERUNKI = Array.from({ length: 400 }, (_, i) => { const y = 1 - 2 * (i + .5) / 400, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function podparcie(P, M = null, dol = 1) {
  const ile = new Set(), n = P.length / 3; for (const f of M ? [0, .45, 1] : [0]) for (const [x, y, z] of KIERUNKI) {
    if (y > dol) continue; let best = -Infinity, at = 0; for (let i = 0; i < n; i++) { const j = i * 3, m = (q) => (f ? P[j + q] + (M[j + q] - P[j + q]) * f : P[j + q]), d = m(0) * x + m(1) * y + m(2) * z; if (d > best) { best = d; at = i; } } ile.add(at);
  }
  const I = [...ile], z = (A) => Float32Array.from(I.flatMap((i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]])); return { P: z(P), M: M && z(M) };
}
/** Wierzchołki siatek pod korzeniem, w jego układzie. */
function wierzcholki(root, meshes, morph = false) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), out = [], v = V(); for (const m of meshes) { const A = morph ? m.geometry.morphAttributes.position[0] : m.geometry.attributes.position, T = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(T); out.push(v.x, v.y, v.z); } } return out;
}
/** Drugi wiersz obrotu: jak wysokość w świecie zależy od x, y, z części. */
const wiersz = (q, o) => o.set(2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z - q.w * q.x));
/** Miękkie „nie niżej niż 0”: im bliżej, tym mocniej hamuje. */
export const hamuj = (d, k) => (d + Math.sqrt(d * d + k * k)) / 2;
const PROG = .70, AUREOLA = 7.2;

export class Cialo {
  constructor(b) {
    this.b = b; this.eyes = [];
    for (const o of b.upper.children) if (/^upper_eye[LR]$/.test(o.name)) { // środek oka w oku, a jego oś wzdłuż powieki
      const s = o.name.endsWith('L') ? -1 : 1, c = V(s * OKO.x, OKO.y, OKO.z); o.geometry = o.geometry.clone().translate(-c.x, -c.y, -c.z).rotateZ(-s * SKOS); o.position.copy(c); o.rotation.z = s * SKOS; this.eyes.push({ o, c, s });
    }
    this.palce = b.hands.map((h) => { const L = []; h.h.traverse((m) => { if (m.isMesh && m.name !== 'hand_eye') { m.geometry = piesc(m.geometry); m.updateMorphTargets(); L.push(m); } }); return L; });
    this.halo = b.halo.position.clone(); this.r = V(); this.r2 = V(); this.q2 = Q();
    const kolce = new Set(b.shards.map((s) => s.m)), siatki = (g) => { const L = []; g.traverse((m) => { if (m.isMesh && ![...kolce].some((k) => k === m || m.parent === k)) L.push(m); }); return L; }; this.spod = [b.upper, b.lower].map((g) => podparcie(wierzcholki(g, siatki(g)), null, .5).P);
    this.dlonie = b.hands.map((h, i) => podparcie(wierzcholki(h.h, this.palce[i]), wierzcholki(h.h, this.palce[i], true)));
    for (const s of b.shards) { let L = 0; const P = wierzcholki(s.m, [s.m].flatMap((m) => { const q = []; m.traverse((o) => o.isMesh && q.push(o)); return q; })); for (let i = 0; i < P.length; i += 3) L = Math.max(L, P[i] * s.dir.x + P[i + 1] * s.dir.y + P[i + 2] * s.dir.z); s.L = L; }
    // grzywa: cztery warstwy o różnej wiotkości; który kolec należy do której, wynika z jego miejsca, więc zawsze tak samo
    this.warstwy = [[2.2, .62], [1.8, .58], [1.5, .55], [1.2, .52]].map(([f, z]) => ({ f, z, r: new Spring3(), l: new Spring3() }));
    this.kolce = b.shards.map((s) => ({ s, w: Math.floor((s.dir.x * 3.1 + s.dir.y * 5.7 + 20) * 7) % 4, g: .75 + .5 * Math.abs(Math.sin(s.ph * 3)), back: clamp(.5 - s.dir.z * .8, .25, 1) }));
    this.q = Q(); this.ax = V(); this.czyste = true;
  }
  reset() { for (const w of this.warstwy) { w.r.set(); w.l.set(); } this.czysc(); }
  /** Wszystko, czego stary układ sam nie ustawia, wraca na swoje miejsce. */
  czysc() {
    if (this.czyste) return; this.czyste = true; const { b } = this; b.upper.rotation.set(b.upper.rotation.x, 0, 0); b.upper.position.set(0, 0, 0); b.lower.rotation.set(b.lower.rotation.x, 0, 0); b.lower.position.set(0, 0, 0); b.halo.position.copy(this.halo); b.halo.rotation.x = b.halo.rotation.y = 0;
    for (const e of this.eyes) { e.o.position.copy(e.c); e.o.scale.set(1, 1, 1); } for (const k of this.kolce) k.s.m.quaternion.identity(); for (const L of this.palce) for (const m of L) m.morphTargetInfluences[0] = 0;
  }
  /** Szarpnięcie masy (obroty i ruch w układzie łba): kolce zostają z tyłu i doganiają. */
  szarp(rx, ry, rz, x, y, z) { for (const w of this.warstwy) { w.r.kick(-rx, -ry, -rz); w.l.kick(-x, -y, -z); } }
  /** w: ile nowego ruchu, jez: jak bardzo zjeżone kolce, squint: [lewe, prawe] ile zmrużone, gaze: dokąd patrzą. */
  reszta(w, dt, { jez, squint, gaze }) {
    const { b, q, ax } = this, t = b.G.time; this.czyste = false;
    for (const o of this.warstwy) { o.r.step(0, 0, 0, o.f, o.z, dt); o.l.step(0, 0, 0, o.f, o.z, dt); o.r.limit(.55); o.l.limit(1.6); }
    for (const { s, w: i, g, back } of this.kolce) {
      if (!s.m.visible) continue; const o = this.warstwy[i], d = s.dir, L = o.l.x; ax.set(d.y * L.z - d.z * L.y, d.z * L.x - d.x * L.z, d.x * L.y - d.y * L.x).multiplyScalar(.34).add(o.r.x).multiplyScalar(g * back * w); // kolec obraca się wokół swojej nasady
      const a = ax.length(); if (a > 1e-4) q.setFromAxisAngle(ax.divideScalar(a), Math.min(a, .8)); else q.identity(); s.m.quaternion.copy(q);
      s.m.position.copy(d).multiplyScalar(s.r + b.spread + Math.sin(t * 2 + s.ph) * .06 * (1 - w) + jez * .22 * back * w);
    }
    const s = this.warstwy[3], u = this.warstwy[2]; b.halo.position.copy(this.halo).addScaledVector(s.l.x, .30 * w); b.halo.rotation.x = u.r.x.x * .5 * w; b.halo.rotation.y = u.r.x.y * .5 * w;
    for (const e of this.eyes) { const k = squint[e.s < 0 ? 0 : 1] * w; e.o.scale.set(1 - k * .06, 1 - k * .62, 1); e.o.position.set(e.c.x + gaze.x * w, e.c.y + gaze.y * w - k * .05, e.c.z); }
  }
  /** Najniższy punkt czaszki i żuchwy względem środka łba, przy obrocie q. */
  nisko(q) {
    const { b, r, r2, q2 } = this; let min = Infinity; wiersz(q, r);
    [b.upper, b.lower].forEach((g, k) => { const P = this.spod[k], o = r.dot(g.position); wiersz(q2.copy(q).multiply(g.quaternion), r2); for (let i = 0; i < P.length; i += 3) { const y = o + r2.x * P[i] + r2.y * P[i + 1] + r2.z * P[i + 2]; if (y < min) min = y; } }); return min;
  }
  /** Najniższy punkt dłoni względem jej środka: obrót q, skala s, zaciśnięcie f. */
  dno(i, q, s, f) {
    const { P, M } = this.dlonie[i], r = wiersz(q, this.r2), x = r.x * s.x, y = r.y * s.y, z = r.z * s.z; let min = Infinity; for (let j = 0; j < P.length; j += 3) { const v = x * (P[j] + (M[j] - P[j]) * f) + y * (P[j + 1] + (M[j + 1] - P[j + 1]) * f) + z * (P[j + 2] + (M[j + 2] - P[j + 2]) * f); if (v < min) min = v; } return min;
  }
  /** Kolce pod spodem uginają się na boki i do tyłu, zamiast wbijać się w posadzkę; aureola podjeżdża w górę. */
  ugnij(w, prog = PROG) {
    const { b, r, q2, q } = this, m = b.mesh, t = this.t ??= V(), h = this.h ??= V(), o = this.o ??= V(), e = this.e ??= V(), qs = this.qs ??= Q();
    for (const g of [b.upper, b.lower]) {
      q2.copy(m.quaternion).multiply(g.quaternion); qs.copy(q2).invert(); const y0 = m.position.y + o.copy(g.position).applyQuaternion(m.quaternion).y;
      for (const { s } of this.kolce) { if (s.m.parent !== g || !s.m.visible) continue; let by = y0 + o.copy(s.m.position).applyQuaternion(q2).y; if (by < 2) { const u = (.45 + hamuj(by - .45, .25) - by) * w; s.m.position.add(o.set(0, u, 0).applyQuaternion(qs)); by += u; } const len = s.L * s.m.scale.y; if (by - len > prog + 1) continue;
        t.copy(s.dir).applyQuaternion(s.m.quaternion).applyQuaternion(q2); const y = by + t.y * len, d = prog + hamuj(y - prog, .3) - y; if (d < .01) continue;
        h.set(0, -.25, -.5).add(s.dir).applyQuaternion(q2).setY(0).normalize(); const a0 = Math.asin(clamp(t.y, -1, 1)), a1 = Math.asin(clamp((y + d * w - by) / len, -1, .8)); if (!(a1 > a0)) continue;
        const n = o.copy(t).setY(0).length(); { const u = clamp((n - .1) / .35, 0, 1), g = u * u * (3 - 2 * u) * (1 - .35 * (1 - n)); o.normalize().lerp(h, 1 - g).setY(0).normalize(); e.set(o.x * Math.cos(a1), Math.sin(a1), o.z * Math.cos(a1)); } // kolec pionowy przechodzi w pochylony bez skoku
       
        q.setFromUnitVectors(t, e); s.m.quaternion.premultiply(q2).premultiply(q).premultiply(qs); }
    }
    wiersz(m.quaternion, r); const y = m.position.y + r.dot(b.halo.position) - AUREOLA * Math.hypot(r.x, r.y), d = .35 + hamuj(y - .35, .3) - y; b.halo.position.addScaledVector(r, d * w);
  }
  zacisnij(i, k) { for (const m of this.palce[i]) m.morphTargetInfluences[0] = k; }
}
