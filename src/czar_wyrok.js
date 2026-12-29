import * as THREE from 'three';
import { zestaw, ZAR, jezyki, iskry, pekniecie, rozbryzg } from './rysy.js?v=cb0275b6';
import { V, UP, rnd, clamp, sm } from './czar_baza.js?v=cb0275b6';

/**
 * Wygląd Odroczonego wyroku: karby na ciele bossa, uderzenie piętą kostura i otwarcie ran jedna po drugiej. Zasady są w wyroki.js.
 * Karb to wstęga ułożona na powierzchni ciała. Żeby nie strzelać promieniami w sto tysięcy trójkątów przy każdym trafieniu, całe ciało raz na rzucenie
 * rysuje się do małej mapy głębokości (Mapa), a karby biorą z niej gotowe punkty. Nie są doczepione do bossa: leżą na scenie i co klatkę idą za jego kością,
 * więc kopie, odbicia i połówki ciała nie dostają ich w spadku.
 */
const { ink, free, attrs, num, PRO, OUT } = zestaw, FI = 0x8a4cff, NX = 112, NY = 136;
const D = V(), E = V(), F = V(), M4 = new THREE.Matrix4();
/** Jak rozłożyć karby na postaci: szerokość i wysokość w promieniach, przesunięcie środka w górę. */
const USTAW = { malgor: [1.55, 1.25, .34], krol: [.62, 1.5, .25], dyrygent: [.6, 1.9, -.55], mgla: [.30, 1.35, .25] };
/** [w bok, w górę, kąt] kolejnych karbów: rozrzucone tak, żeby każdy następny trafiał w wolne miejsce. */
const MIEJSCA = [[-.30, .30, .5], [.34, .05, -.7], [-.05, -.28, .15], [.12, .52, -.35], [-.46, -.05, 1.1], [.42, -.34, .6], [-.12, .08, -1.15], [.02, .34, 1.35], [.26, -.12, .95], [-.30, -.46, -.35]];

// ---------- powierzchnia ciała
class Mapa {
  constructor(boss, cam) {
    this.b = boss; this.c = boss.center.clone(); this.dir = this.c.clone().sub(cam).setY((this.c.y - cam.y) * .4).normalize(); this.yaw = this.kat(cam);
    this.x = V().crossVectors(this.dir, UP).normalize(); this.y = V().crossVectors(this.x, this.dir).normalize(); this.sx = boss.radius * 4.2 / NX; this.sy = boss.radius * 5 / NY;
    this.m = new Map(); if (boss.obraz) this.kosci(); else this.siatki();
  }
  /** Z której strony ciała patrzy kamera. */
  kat(cam) { return Math.atan2(cam.x - this.b.center.x, cam.z - this.b.center.z) - (this.b.angle ?? 0); }
  /** Czy mapa jeszcze pasuje: ten sam bok ciała i te same widoczne części. */
  wazna(cam) { const d = this.kat(cam) - this.yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < .7 && this.r === this.b.radius; }
  siatki() {
    this.r = this.b.radius; const z = this.z = new Float32Array(NX * NY).fill(1e9), id = this.id = new Int16Array(NX * NY).fill(-1), nor = this.n = new Float32Array(NX * NY * 3), L = this.o = []; let P = new Float32Array(30000);
    const { x: X, y: Y, dir: Z, c, sx, sy } = this; this.b.mesh.updateMatrixWorld(true);
    this.b.mesh.traverseVisible((o) => {
      const g = o.geometry, m = o.material; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g.attributes.normal || m.transparent || m.side === THREE.BackSide) return;
      const p = g.attributes.position, e = o.matrixWorld.elements, n = p.count, I = g.index?.array, pa = p.isInterleavedBufferAttribute ? null : p.array, q = L.length; L.push(o); this.m.set(o, o.matrixWorld.clone()); if (P.length < n * 3) P = new Float32Array(n * 3);
      // wiersz: a = prawo, b = góra, c = w głąb, od razu w kratkach mapy
      const row = (v, s) => [(v.x * e[0] + v.y * e[1] + v.z * e[2]) / s, (v.x * e[4] + v.y * e[5] + v.z * e[6]) / s, (v.x * e[8] + v.y * e[9] + v.z * e[10]) / s, (v.x * (e[12] - c.x) + v.y * (e[13] - c.y) + v.z * (e[14] - c.z)) / s], A = row(X, sx), B = row(Y, sy), C = row(Z, 1);
      for (let i = 0; i < n; i++) { const u = pa ? pa[i * 3] : p.getX(i), v = pa ? pa[i * 3 + 1] : p.getY(i), w = pa ? pa[i * 3 + 2] : p.getZ(i); P[i * 3] = A[0] * u + A[1] * v + A[2] * w + A[3] + NX / 2; P[i * 3 + 1] = B[0] * u + B[1] * v + B[2] * w + B[3] + NY / 2; P[i * 3 + 2] = C[0] * u + C[1] * v + C[2] * w + C[3]; }
      const T = I ? I.length : n; for (let t = 0; t < T; t += 3) {
        const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, d = (I ? I[t + 2] : t + 2) * 3, ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], dx = P[d], dy = P[d + 1];
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx))), x1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, dx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy))), y1 = Math.min(NY - 1, Math.floor(Math.max(ay, by, dy))); if (x0 > x1 || y0 > y1) continue;
        const S = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay); if (Math.abs(S) < 1e-9) continue;
        for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
          const k = ((i - ax) * (dy - ay) - (dx - ax) * (j - ay)) / S, l = ((bx - ax) * (j - ay) - (i - ax) * (by - ay)) / S; if (k < 0 || l < 0 || k + l > 1) continue;
          const h = P[a + 2] + (P[b + 2] - P[a + 2]) * k + (P[d + 2] - P[a + 2]) * l, s = j * NX + i; if (h < z[s]) { z[s] = h; id[s] = q; }
        }
      }
    });
    // kierunek powierzchni z różnic głębokości
    for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { const s = j * NX + i; if (id[s] < 0) continue; const gx = clamp((z[s + 1] - z[s - 1]) / (2 * sx), -2, 2), gy = clamp((z[s + NX] - z[s - NX]) / (2 * sy), -2, 2), l = Math.hypot(gx, gy, 1); nor[s * 3] = gx / l; nor[s * 3 + 1] = gy / l; nor[s * 3 + 2] = -1 / l; }
  }
  /** Bezcielesny nie ma siatki, tylko kapsuły (mgla_obraz.js): głębokość liczy się wprost z nich. */
  kosci() { this.r = this.b.radius; this.o = []; this.kap = (this.b.obraz.list ?? []).slice(0, 14).map((k, i) => ({ i, a: V(k[0], k[1], k[2]).sub(this.c), b: V(k[4], k[5], k[6]).sub(this.c), ra: k[3], rb: k[7] })).map((k) => ({ ...k, A: [k.a.dot(this.x), k.a.dot(this.y), k.a.dot(this.dir)], B: [k.b.dot(this.x), k.b.dot(this.y), k.b.dot(this.dir)] })); for (const k of this.kap) this.m.set(k.i, kosc(this.b, k.i, new THREE.Matrix4())); }
  /** Ułożenie części ciała z chwili zdjęcia mapy: boss zdążył się już ruszyć, a punkty są z tamtej pozy. */
  poza(o) { return this.m.get(o); }
  /** Punkt powierzchni w miejscu (u, v) metrów od środka ciała. */
  w(u, v) {
    if (this.kap) {
      let best = null; for (const k of this.kap) { const dx = k.B[0] - k.A[0], dy = k.B[1] - k.A[1], t = clamp(((u - k.A[0]) * dx + (v - k.A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), r = (k.ra + (k.rb - k.ra) * t) * 1.15, q = Math.hypot(u - k.A[0] - dx * t, v - k.A[1] - dy * t); if (q > r) continue; const z = k.A[2] + (k.B[2] - k.A[2]) * t - Math.sqrt(r * r - q * q); if (!best || z < best.z) best = { z, o: k.i }; }
      return best && { p: this.c.clone().addScaledVector(this.x, u).addScaledVector(this.y, v).addScaledVector(this.dir, best.z), n: this.dir.clone().negate(), z: best.z, o: best.o };
    }
    const i = Math.round(u / this.sx + NX / 2), j = Math.round(v / this.sy + NY / 2); if (i < 1 || j < 1 || i >= NX - 1 || j >= NY - 1) return null; const s = j * NX + i; if (this.id[s] < 0) return null;
    return { p: this.c.clone().addScaledVector(this.x, u).addScaledVector(this.y, v).addScaledVector(this.dir, this.z[s]), n: V().addScaledVector(this.x, this.n[s * 3]).addScaledVector(this.y, this.n[s * 3 + 1]).addScaledVector(this.dir, this.n[s * 3 + 2]), z: this.z[s], o: this.id[s] };
  }
}
/** Ułożenie tej części ciała, której trzyma się karb. */
const kosc = (boss, o, out) => {
  if (typeof o !== 'number') return out.copy(o.matrixWorld); const k = boss.obraz.list?.[o]; if (!k) return out;
  D.set(k[4] - k[0], k[5] - k[1], k[6] - k[2]).normalize(); E.set(Math.sin(boss.angle), 0, Math.cos(boss.angle)); F.crossVectors(D, E).normalize(); E.crossVectors(F, D); return out.makeBasis(F, D, E).setPosition(k[0], k[1], k[2]);
};
const widac = (o) => { if (typeof o === 'number') return true; for (; o; o = o.parent) if (!o.visible) return false; return true; };

// ---------- karb
const VS = `attribute vec3 aN, aQ; uniform float uOpen, uMin, uLuna; varying vec3 vQ, vP; varying float vW, vR, vA;
  void main(){ vec3 q = (modelMatrix * vec4(position, 1.)).xyz, d = normalize(mat3(modelMatrix) * aN), e = normalize(cameraPosition - q); float w = aQ.z * uOpen, end = smoothstep(0., .2, aQ.x) * smoothstep(1., .8, aQ.x); vW = w; vR = w * 1.35 + uMin * end; vA = vR + uLuna * (.35 + .65 * end); vQ = aQ;
    vec3 p = q + d * aQ.y * vA + e * (.10 + .10 * vA); vP = p; ${PRO} }`;
/** Środek: żar i ciemna głąb; brzeg: zwęglona, wyszczerbiona krawędź jak po dłucie; dookoła łuna, tym szersza i jaśniejsza, im więcej karbów (uMoc). */
const FS = `uniform float uHeatK, uGo, uDie, uSd, uLen, uMoc, uLuna; varying vec3 vQ, vP; varying float vW, vR, vA;
  void main(){ if (vQ.x > uGo) discard; float x = abs(vQ.y) * vA, l = vQ.x * uLen, sg = vQ.y > 0. ? 3. : 9., n2 = N(vec3(l * 1.7 - uT * 1.1, vQ.y * 1.3 + sg, uT * 1.5 + uSd)).r, n3 = N(vec3(l * 4.4 - uT * 2., vQ.y * 3. + sg, uT * 2.4 + uSd)).g, j = N(vec3(l * 2.6, sg, uSd)).r * .55 + N(vec3(l * 7., sg, uSd)).g * .35;
    float e = vW * (1. + .28 * j) - x, rim = vR * (.98 + .22 * j) - x; vec4 o = vec4(0.);
    float g = clamp(1. - (x - vR * .7) / (uLuna + vR * .3 + .001), 0., 1.) * smoothstep(0., .12, vQ.x) * smoothstep(1., .88, vQ.x); o.rgb = uCol * g * g * (.10 + .62 * uMoc + .35 * uHeatK) * (.75 + .5 * n2);
    if (rim > 0.) { float a = .94 * smoothstep(0., .05, rim); o = vec4(vec3(.012, .005, .022) * a + o.rgb * (1. - a), a); }
    if (e > 0.) { float c = e / max(vW, .01); vec4 k = look(min(e, .5) * 1.7 + .05, .12, n2 + .15, n3, uHeatK * (.50 - .3 * c)); float jar = .70 + .85 * uMoc, ln = smoothstep(.50 - .22 * uMoc, .92, c + n2 * .30 - .12), g2 = exp(-e * 9.); vec3 col = k.rgb * .8 + uHot * jar * ln * (.65 + .45 * uHeatK) + uCol * g2 * jar * (.45 + .4 * uHeatK) + uHot * (uHeatK + uMoc) * .34 * smoothstep(.25, .7, n2 + n3 * .5);
      col += vec3(.55, .45, .7) * ln * (.25 + .55 * uMoc); o = mix(o, vec4(col, 1.), smoothstep(0., .02, e)); }
    o *= 1. - uDie; ${OUT.replace('o.a < .004', 'o.a + o.r + o.b < .006')}`;

/** Układa karb: c to [w bok, w górę] w metrach od środka ciała, kat od pionu. Zwraca null, gdy w tym miejscu nie ma dość ciała. */
function uloz(boss, S, [cu, cv], kat, len, w, need) {
  const n = 26, sd = rnd(0, 40), bend = rnd(-1, 1) * .06 * len, s = Math.sin(kat), c = Math.cos(kat), T = [];
  for (let i = 0; i < n; i++) { const u = i / (n - 1), a = (u - .5) * len, b = Math.sin(u * 3.1) * bend; T.push(S.w(cu + s * a + c * b, cv + c * a - s * b)); }
  let best = [], cur = []; for (const r of T) { if (r && (!cur.length || Math.abs(r.z - cur.at(-1).z) < len * .11 + .16)) cur.push(r); else { if (cur.length > best.length) best = cur; cur = r ? [r] : []; } } if (cur.length > best.length) best = cur; const K = best.length; if (K < 5) return null;
  const L0 = best[0].p.distanceTo(best[K - 1].p); if (L0 < need) return null;
  const id = best[K >> 1].o, o = S.kap ? id : S.o[id]; if (!widac(o)) return null; const inv = S.poza(o).clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(inv), pos = [], nor = [], q3 = [], ix = [], n0 = V(); best.forEach((r) => n0.add(r.n)); n0.normalize(); let L = 0;
  const sm3 = best.map((r, i) => r.p.clone().multiplyScalar(2).add(best[Math.max(0, i - 1)].p).add(best[Math.min(K - 1, i + 1)].p).divideScalar(4));
  sm3.forEach((p, i) => {
    const u = i / (K - 1), tg = sm3[Math.min(K - 1, i + 1)].clone().sub(sm3[Math.max(0, i - 1)]).normalize(), sl = V().crossVectors(tg, best[i].n.clone().lerp(n0, .6)).normalize().applyMatrix3(rot); if (i) L += p.distanceTo(sm3[i - 1]);
    const pl = p.clone().addScaledVector(best[i].n, .03).applyMatrix4(inv), ww = w * Math.sin(Math.PI * clamp(u * .93 + .05, 0, 1)) ** .8 * rnd(.93, 1.07); for (const g of [-1, 1]) { pos.push(pl.x, pl.y, pl.z); nor.push(sl.x, sl.y, sl.z); q3.push(u, g, ww); } if (i < K - 1) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = attrs({ position: [pos, 3], aN: [nor, 3], aQ: [q3, 3] }); g.setIndex(ix); const R = boss.radius, m = free(g, ink(ZAR, VS, FS, { uOpen: num(1), uMin: num(.05 + .026 * R), uLuna: num(.1), uMoc: num(0), uHeatK: num(1), uGo: num(0), uDie: num(0), uSd: num(sd), uLen: num(L) }), 4); m.matrixAutoUpdate = false; if (S.kap) m.renderOrder = 7; // ciało Bezcielesnego rysuje się w kolejności 6
  const pl = sm3.map((p) => p.clone().applyMatrix4(inv)); m.matrix.copy(kosc(boss, o, M4)); m.matrixWorld.copy(m.matrix);
  return { m, u: m.material.uniforms, o, t: 0, w, nl: n0.clone().applyMatrix3(rot), tl: best[K - 1].p.clone().sub(best[0].p).applyMatrix3(rot), pl,
    at(k) { return pl[Math.round(clamp(k, 0, 1) * (K - 1))].clone().applyMatrix4(m.matrixWorld); }, get n() { return this.nl.clone().transformDirection(m.matrixWorld); }, get tg() { return this.tl.clone().transformDirection(m.matrixWorld); } };
}
/** Ogień bije z rany na zewnątrz ciała, w wąskim snopie. */
function bucha(G, r, os, { H, w, n = 6, life = .4 }) {
  const N0 = r.n, t = r.tg, L = []; for (let j = 0; j < n; j++) { const u = (j + .5) / n, s = Math.sin(Math.PI * u), d = N0.clone().addScaledVector(t, (u - .5) * .27).addScaledVector(os, 1.5).add(V(rnd(-.07, .07), rnd(-.03, .07), rnd(-.07, .07))).normalize(); L.push({ p: r.at(u), d, h: H * (.35 + .65 * s) * rnd(.65, 1.15), w: w * (.5 + .5 * s) * rnd(.8, 1.2), lag: rnd(0, .03), life: life * rnd(.75, 1.1), lean: V(0, .16, 0) }); }
  jezyki(G, L, { rate: 30 });
}

/** Wszystkie karby jednego wyroku. Żyją w efektach (fx), więc sprząta je także trening, zmiana bossa i zakończenie. */
export class Karby {
  constructor(G) { this.G = G; this.boss = G.boss; this.L = []; this.S = null; this.moc = 0; this.seen = 1; this.zyj(); }
  zyj() { this.e = this.G.fx.mesh(new THREE.Object3D(), 1e9, (_, dt) => this.krok(dt)); }
  /** Mapa ciała powstaje w chwili rzucenia, pod ruchem maga, a potem dopiero, gdy boss odwróci się bokiem. */
  mapa() { const { boss, G } = this, c = G.camera.position; if (!this.S?.wazna(c)) this.S = new Mapa(boss, c); return this.S; }
  dodaj() {
    const { G, boss } = this, S = this.mapa(), R = boss.radius, U = USTAW[G.bossId] ?? USTAW.krol, i = this.L.length, [x, y, a] = MIEJSCA[i % MIEJSCA.length], mg = !!S.kap, hum = U[1] > U[0]; let r = null;
    const wolne = (q) => Math.min(9, ...this.L.map((l) => Math.hypot(l.c[0] - q[0], l.c[1] - q[1]))), prob = Array.from({ length: 30 }, () => [rnd(-.62, .62) * R * U[0], (rnd(-.6, .6) * U[1] + U[2]) * R]).sort((p, q) => wolne(q) - wolne(p)); // najpierw stałe miejsce, potem te najdalej od poprzednich karbów
    for (let t = 0; t < 31 && !r; t++) { const c = t ? prob[t - 1] : [x * R * U[0], (y * U[1] + U[2]) * R]; if (r = uloz(boss, S, c, (mg ? a * .55 : a) + (t ? rnd(-.5, .5) : 0), R * (mg ? .72 : (hum ? .85 : 1.12) + .16 * (i % 3)), (mg ? .06 : .09) + (hum ? .034 : .044) * R, R * (t > 20 ? .3 : mg ? .34 : hum ? .55 : .75))) r.c = c; }
    this.moc = Math.min(1, (i + 1) / 9); for (const q of this.L) q.hit = Math.max(q.hit ?? 0, .35); // każde trafienie rozżarza też wszystkie poprzednie
    if (!r) return null; r.hit = 1; r.i = i; this.L.push(r); G.scene.add(r.m); const N0 = r.n, t = r.tg;
    iskry(G, [r.at(.2), r.at(.5), r.at(.8)], { n: 10, dir: N0, speed: 7, size: .10 + .02 * R, life: .32, gravity: 5, spread: .2 }); jezyki(G, [.2, .4, .6, .8].map((u) => ({ p: r.at(u), d: N0.clone().addScaledVector(t, rnd(-.4, .4)).normalize(), h: R * rnd(.25, .46), w: .055 * R, life: .2 })), { rate: 34 }); return r;
  }
  /** Drobne trafienie nie robi nowego karbu: rozżarza ostatni. */
  dolicz() { const r = this.L.at(-1); if (r) r.hit = Math.max(r.hit, .6); }
  krok(dt) {
    const { G, boss, L } = this; if (boss !== G.boss) return this.koniec(); const R = boss.radius, precz = G.finale.on || G.player.hp <= 0 || boss.hp <= 0 && !this.otwarte, znikl = G.ult.active || boss.away || !boss.mesh.visible && !boss.obraz;
    if (precz) this.gas = true; this.seen = clamp(this.seen + (znikl ? -dt / .06 : dt / .12), 0, 1); if (this.gas) this.bye = (this.bye ?? 0) + dt / .15;
    if (this.gas && this.bye >= 1) return this.koniec(); const moc = this.moc;
    for (const r of L) {
      r.t += dt; const u = r.u; kosc(boss, r.o, r.m.matrix); r.m.matrixWorld.copy(r.m.matrix); r.m.visible = this.seen > 0 && widac(r.o); u.uT.value = (u.uT.value + dt) % 60; u.uGo.value = Math.min(1.01, r.t / .05);
      if (r.open == null) { r.hit *= Math.exp(-7 * dt); const p = Math.sin(this.puls = (this.puls ?? 0) + dt * (2 + 5 * moc) / Math.max(1, L.length)); u.uOpen.value = .78 + .42 * moc + .8 * r.hit + .05 * p; u.uHeatK.value = .55 + .65 * moc + 1.0 * r.hit; u.uMoc.value = moc * (.85 + .15 * p); u.uLuna.value = (.06 + .10 * moc + .07 * r.hit) * R * (boss.obraz ? .5 : 1); u.uDie.value = 1 - this.seen * (1 - Math.min(1, this.bye ?? 0)); continue; }
      if ((r.open += dt) < 0) continue; if (!r.bum) { r.bum = true; this.peka(r); }
      const t = r.open, f = t < .05 ? t / .05 : Math.exp(-Math.max(0, t - .16) * 5); u.uOpen.value = .8 + 1.7 * f; u.uHeatK.value = 1.8 * Math.exp(-t * 4.5); u.uMoc.value = moc * Math.exp(-t * 6); u.uLuna.value = .10 * R; u.uDie.value = Math.max(1 - this.seen, sm(t, .30, .52));
    }
    if (this.otwarte && L.every((r) => r.open > .55)) this.koniec();
  }
  peka(r) {
    const { G, boss } = this, R = boss.radius, k = G.player.pos, c = boss.center, p = r.at(.5), d = V(c.x - k.x, 0, c.z - k.z).normalize(), os = p.clone().sub(c).setY(p.y - c.y - .3 * R); os.addScaledVector(d, -os.dot(d)).normalize();
    if (r.m.visible) { bucha(G, r, os, { H: (2.5 * R + 1.6) * this.wys, w: .13 * R + .12 }); iskry(G, [r.at(.25), p, r.at(.75)], { n: 20, dir: r.n, speed: 15, up: 2, size: .16 + .05 * R, life: .55, gravity: 9, spread: .3 }); G.fx.light(p.addScaledVector(r.n, 1.2), FI, 6 + 5 * R, .22); } G.fx.shake(.22);
  }
  /** Rany otwierają się jedna po drugiej. wys: ile razy wyżej niż zwykle strzela ogień. */
  otworz(gap = .035, wys = 1) { this.otwarte = true; this.wys = wys; this.L.forEach((r, i) => { r.open = -i * gap - 1e-4; }); this.moc = 1; if (!this.L.length) this.koniec(); }
  zgas() { this.gas = true; }
  /** Znika od razu, bez śladu. */
  koniec() { for (const r of this.L) { r.m.removeFromParent(); r.m.geometry.dispose(); r.m.material.dispose(); } this.L.length = 0; this.dead = true; this.G.fx.remove(this.e); }
}

/** Pięta kostura uderza w posadzkę jak młot sędziego. */
export function mlot(G) {
  const P = G.player, d = V(G.boss.center.x - P.pos.x, 0, G.boss.center.z - P.pos.z).normalize(), p = P.pos.clone().addScaledVector(d, .55); if (P.pos.y < .6) { p.y = .05; pekniecie(G, p, 3.6, { hold: .12, heal: .4 }); rozbryzg(G, p, UP, { R: 1.7, n: 12, w: .15, life: .32 }); iskry(G, p, { n: 26, dir: UP, speed: 7, size: .13, life: .5, gravity: 10, spread: .8 }); }
  G.fx.light(p.clone().setY(P.pos.y + .8), FI, 9, .22); G.fx.shake(.45);
}
/** Ogłoszenie wyroku: z wyciągniętego kostura strzela w bossa krótki snop ognia. */
export function oglos(G) { const p = G.player.staffTip(), d = G.boss.center.clone().sub(p).normalize(); jezyki(G, Array.from({ length: 9 }, () => ({ p: p.clone(), d: d.clone().add(V(rnd(-.2, .2), rnd(-.12, .25), rnd(-.2, .2))).normalize(), h: rnd(.8, 2.1), w: rnd(.08, .16), life: rnd(.16, .26), lag: rnd(0, .03) })), { rate: 34 }); iskry(G, p, { n: 14, dir: d, speed: 12, size: .10, life: .3, gravity: 4 }); }
/** Próbka do rozgrzewki shaderów (rozgrzewka.js). */
export function probki(G, group) { const g = attrs({ position: [[0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0], 3], aN: [[1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3], aQ: [[0, -1, .1, 0, 1, .1, 1, -1, .1, 1, 1, .1], 3] }); g.setIndex([0, 1, 2, 1, 3, 2]); group.add(free(g, ink(ZAR, VS, FS, { uOpen: num(1), uMin: num(.1), uLuna: num(.1), uMoc: num(0), uHeatK: num(1), uGo: num(1), uDie: num(0), uSd: num(0), uLen: num(1) }), 4)); }
