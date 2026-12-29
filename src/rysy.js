import * as THREE from 'three';
import { shared } from './fx.js?v=87786119';
import { GL as SZUM, JEZYK, NAKLADA, MAG, noise } from './plomien.js?v=87786119';

/**
 * Ogień maga jako broń: ten sam, który bucha mu z karku (plomien.js), do użycia przez każdy jego ruch (choreografia combo jest w popis.js).
 * Ciemne wnętrze, w którym coś się pali, żar u źródła, brzeg rwący się na strzępy. Nie ma konturu ani płaskich plam; ostra jest tylko linia, którą zostawia klinga.
 *   jezyki       dowolna liczba języków naraz
 *   Pochodnia    języki przypięte do ruszającej się dłoni albo kostura; zostają za ruchem
 *   Pasmo        wstęga ognia przez trzy punkty (z karku na ostrze)
 *   Wstega       smuga za ostrzem albo dłonią: rozżarzona linia sztychu, a za nią płomień
 *   luk          rozbłysk cięcia: ogień wyrzucony z ostrza leci dalej, rwie się na strzępy i znika
 *   wyrwa        rozdarcie przed magiem, po przebiciu (boom) bucha i znika
 *   rozbryzg     języki strzelające na boki z jednego punktu
 *   pas          rozcięcie biegnie po posadzce, a z niego bucha ściana ognia
 *   ognie        wysokie płomienie w podanych miejscach
 *   grot         ostrze z ognia, które leci w cel
 *   pekniecie    posadzka pęka i żarzy się w szczelinach, sama się goi
 *   iskry        ostre drzazgi żaru
 *   dym          ciemne, wolne smugi
 * Każdy efekt ma mocny początek: przez pierwszą chwilę cały jest żarem. Kształty rusza karta graficzna.
 * Znaczniki ataków bossów rysują się nad tym, co leży na posadzce (renderOrder -1).
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, { clamp, lerp } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a);
/** Barwy: [ogień, żar]. */
export const ZAR = [[.80, .42, 2.05], [1.45, .80, 2.75]], DYM = [[.10, .07, .17], [.12, .08, .2]];
const GL = `uniform float uA;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
const AA = 'float st(float e, float x){ float w = fwidth(x) * .8 + 1e-5; return smoothstep(e - w, e + w, x); }';
const num = (v = 0) => ({ value: v });
/** Materiał efektu: vertex dostaje prosty szum, fragment cały wzór ognia. steps: ile kroków w głąb płomienia. */
function ink(pal, vs, fs, u = {}, steps = 4) {
  const [c, h] = pal.map((q) => ({ value: V(...q) }));
  return new THREE.ShaderMaterial({ ...NAKLADA, defines: { KROKI: steps }, uniforms: { uN: num(noise()), uCol: c, uHot: h, uMag: MAG, uHeat: num(), uWild: num(1), uT: num(), uA: num(1), ...u }, vertexShader: 'uniform float uT;' + GL + vs, fragmentShader: SZUM + JEZYK + GL + AA + fs });
}
const free = (geo, mat, order = 2) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; return m; };
const attrs = (o, inst = null) => { const g = inst ?? new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(o)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); return g; };
/** Koniec shadera: barwa razy krycie; o: wynik z plomien() albo własna barwa z kryciem. */
const OUT = 'if (o.a < .004) discard; gl_FragColor = o; }';
const PRO = 'gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);';

// ============================================================ smuga
/** Smuga między dwoma punktami (nasada i czubek ostrza; płomienie sięgają o uOut dalej). Punkty z klatek łączy gładką krzywą, więc nawet szybki obrót daje okrągły łuk. */
export class Wstega {
  constructor(pal = ZAR, { n = 84, win = .15, out = .34 } = {}) {
    this.n = n; this.win = win; this.out = out; this.raw = []; this.now = 0; this.len = 0; const side = [], idx = []; for (let i = 0; i < n; i++) { side.push(0, 1); if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = attrs({ position: [n * 6, 3], aAge: [n * 2, 1], aAt: [n * 2, 1], aSide: [side, 1] }); g.setIndex(idx); this.g = g;
    this.mesh = free(g, ink(pal, 'attribute float aAge, aAt, aSide; varying float vA, vS, vT; varying vec3 vW; void main(){ vA = aAge; vS = aSide; vT = aAt; vec3 p = position; vW = p; ' + PRO + ' }', `
      uniform float uE, uLen; varying float vA, vS, vT; varying vec3 vW; void main(){ float s = vS / uE, l = vT * 26., old = smoothstep(0., .9, vA), out1 = max(0., s - 1.), n1 = N(vec3(l * 1.6, s * 3.4, uT * 2.)).g, n2 = N(vec3(l * 3.4 + out1 * 6. - s * 4.5 + n1, s * 5. + vA * 3. + n1 * 1.4, uT * 4.)).r, n3 = N(vec3(l * 8.5 + out1 * 14. - s * 11. + n1 * 2., s * 11. + vA * 7. + n1 * 2.4, uT * 6. + 4.)).g; /* płomień leży za linią sztychu, od środka się wypala, a na zewnątrz wyrywają się strzępy */
        float f = min((s - .30 - .55 * old) * 1.3, (1. + .30 * old - s) * 2.6) + (n1 * .35 + n2 * .85 + n3 * .60) * (.50 + .60 * old) - .14 - .55 * old * old; vec4 o = vec4(0.);
        if (f > 0.) { vec4 c = look(f, min(1., old * .8 + out1), n2, n3, (1. - old) * .42); float a = (1. - exp(-c.a * .8)) * smoothstep(.02, .22, vA) * (1. - smoothstep(.80, 1., vA)); o = vec4(c.rgb * a, a); }
        float e = abs(vS - uE + .012) * uLen, wd = .055 * (1. - vA) * (1. - vA), ln = (1. - smoothstep(wd * .35, wd + .004, e)) * (1. - smoothstep(.55, .95, vA)); o = mix(o, vec4(uHot * 1.15 + .40, 1.), ln); /* rozżarzona linia, którą narysował sztych */
        o *= uA * mix(1., oslona(vW), 1. - ln * .5); ${OUT}`, { uE: num(1 / (1 + out)), uLen: num(1.4 * (1 + out)) }), 5);
    this.mesh.visible = false; this.mesh.userData.shared = true;
  }
  /** on: smuga rośnie; inaczej gaśnie. b, t: nasada i czubek w świecie. */
  update(on, b, t, dt, scene) {
    t = V().subVectors(t, b).multiplyScalar(this.out).add(t);
    if (this.mesh.parent !== scene) scene.add(this.mesh); const R = this.raw; this.mesh.material.uniforms.uT.value = (this.mesh.material.uniforms.uT.value + dt) % 60;
    if (on && dt) { this.now += dt; this.len = R.length ? Math.min(this.win, this.len + dt) : 0; R.unshift({ at: this.now, b: b.clone(), t: t.clone() }); while (R.length > 3 && R[R.length - 3].at < this.now - this.win) R.pop(); } else if (!on) { this.len -= dt * 1.15; if (this.len <= .004) { R.length = 0; this.len = 0; } }
    this.mesh.visible = R.length > 1 && this.len > .004; if (!this.mesh.visible) return;
    const pos = this.g.attributes.position.array, age = this.g.attributes.aAge.array, at = this.g.attributes.aAt.array, n = this.n;
    for (let i = 0; i < n; i++) { const k = i / (n - 1), T = this.now - k * this.len, q = this.at(T); q.b.toArray(pos, i * 6); q.t.toArray(pos, i * 6 + 3); age[i * 2] = age[i * 2 + 1] = k; at[i * 2] = at[i * 2 + 1] = T % 50; }
    for (const k of ['position', 'aAge', 'aAt']) this.g.attributes[k].needsUpdate = true;
  }
  /** Ostrze w chwili T (krzywa Catmulla-Roma przez zapisane klatki). */
  at(T) {
    const R = this.raw; let j = 0; while (j < R.length - 2 && R[j + 1].at > T) j++; const p = R[Math.max(0, j - 1)], a = R[j], b = R[j + 1], c = R[Math.min(R.length - 1, j + 2)], k = clamp((a.at - T) / Math.max(1e-6, a.at - b.at), 0, 1);
    const cr = (w) => V().copy(a[w]).addScaledVector(V().subVectors(b[w], p[w]), .5 * k).addScaledVector(V().copy(p[w]).multiplyScalar(2).addScaledVector(a[w], -5).addScaledVector(b[w], 4).sub(c[w]), .5 * k * k).addScaledVector(V().copy(a[w]).multiplyScalar(3).addScaledVector(b[w], -3).add(c[w]).sub(p[w]), .5 * k ** 3); return { b: cr('b'), t: cr('t') };
  }
  /** Ostrze z ostatnich `far` do `near` sekund: [nasada, czubek], do łuku (luk). */
  sweep(far, near = 0, m = 40) { if (this.raw.length < 2) return null; const o = [], q = 1 / (1 + this.out); for (let i = 0; i < m; i++) { const e = this.at(this.now - lerp(far, near, i / (m - 1))); o.push([e.b, V().lerpVectors(e.b, e.t, q)]); } return o; }
  clear() { this.raw.length = 0; this.len = 0; this.mesh.visible = false; }
}

// ============================================================ języki ognia
const SEG = 16, TONGUE = () => { const p = [], ix = []; for (let i = 0; i <= SEG; i++) { p.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } return [p, ix]; };
/** aP: korzeń i opóźnienie, aD: kierunek i wysokość, aL: odchylenie czubka i połowa szerokości, aO: odsunięcie korzenia razy uOpen, aS: [los, czas życia]. */
const FIRE_VS = `attribute vec4 aP, aD, aL, aS; attribute vec3 aO; uniform float uK, uEnd, uRate, uOpen, uSlow, uRag; varying vec3 vI, vP, vW;
  vec3 ax(float t, float H, vec3 s0, float sd){ return normalize(aD.xyz) * t * H + aL.xyz * pow(t, 1.6) * H + s0 * (sin(uT * 5.5 * uSlow + sd * 6.28 - t * 5.) * .17 + sin(uT * 9. * uSlow + sd * 17. - t * 8.) * .05) * t * H; }
  void main(){ float age = uT - aP.w, t = position.x, sd = aS.x, die = max(smoothstep(aS.y * (uRag > 0. ? .02 : .45), aS.y, age), uEnd), up = 1. - exp(-max(age, 0.) * uRate);
    up *= 1. + .55 * exp(-max(age, 0.) * uRate * .45) * up; float H = aD.w * 1.08 * uK * up * (.86 + .14 * sin(uT * 13. * uSlow + sd * 40.)), w = aL.w * mix(1., min(uK, 1.8), .8) * (.55 + .45 * min(up, 1.));
    vec3 o = aP.xyz + aO * uOpen, s0 = normalize(cross(normalize(aD.xyz), cameraPosition - o) + 1e-5), q = o + ax(t, H, s0, sd) + normalize(aD.xyz) * die * H * (uRag > 0. ? 1. : .35), tg = ax(min(1., t + .04), H, s0, sd) - ax(max(0., t - .04), H, s0, sd);
    float W = w * 2.1 + .03; vI = vec3(sd, die, age); vP = vec3(t, position.y * W / w, max(H, .01) / w); vec3 p = q + normalize(cross(tg, cameraPosition - q) + 1e-5) * position.y * W * step(0., age) * step(age, aS.y) * step(.02, H); vW = p; ${PRO} }`;
const FIRE_FS = `varying vec3 vI, vP, vW; void main(){ float t = vP.x, sd = vI.x, die = vI.y, age = vI.z;
    float prof = (.34 + .68 * smoothstep(-.02, .16, t)) * (1. - .74 * smoothstep(.12, 1., t)), er = .34 * smoothstep(.30, 1.05, t) + die * .85 + 1.6 * smoothstep(t - .02, t + .22, die * 1.2 - .22), burst = exp(-age * 13.); // gaśnie od korzenia i cały rzednie
    vec4 o = plomien(vP.y, t, vP.z, prof, er, 1. + .5 * die, (.30 + .62 * burst) * exp(-t * (3.6 - 2.2 * burst)), sd) * uA * oslona(vW); ${OUT}`;
const fill = (g, list) => {
  const A = { aP: [], aD: [], aL: [], aO: [], aS: [] }; for (const q of list) { const d = q.d ?? UP, l = q.lean ?? V(), o = q.o ?? V(); A.aP.push(q.p.x, q.p.y, q.p.z, q.lag ?? 0); A.aD.push(d.x, d.y, d.z, q.h); A.aL.push(l.x, l.y, l.z, q.w); A.aO.push(o.x, o.y, o.z); A.aS.push(q.s ?? Math.random(), q.life ?? .7); }
  g.instanceCount = list.length; return A;
};
const SIZE = { aP: 4, aD: 4, aL: 4, aO: 3, aS: 2 };
function flames(list, pal, { rate = 14, slow = 1, rag = 0, order = 3 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), [p, ix] = TONGUE(); attrs({ position: [p, 3] }, g); g.setIndex(ix); const A = fill(g, list); for (const k in A) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(A[k]), SIZE[k]));
  return free(g, ink(pal, FIRE_VS, FIRE_FS, { uK: num(1), uEnd: num(0), uRate: num(rate), uOpen: num(1), uSlow: num(slow), uRag: num(rag) }), order);
}
/**
 * Języki ognia. list: { p: korzeń, d: kierunek (domyślnie w górę), h: wysokość, w: połowa szerokości, lag, life, lean: odchylenie czubka, o: odsunięcie korzenia }.
 * loop: palą się, aż ktoś je zgasi. Zwraca { u, end(czas) }; u.uK to wspólna wysokość.
 */
export function jezyki(G, list, { pal = ZAR, loop = false, ...o } = {}) {
  if (!list.length) return { u: { uK: num(), uOpen: num() }, end() {} }; if (loop) for (const q of list) q.life = 1e4; const m = flames(list, pal, o), u = m.material.uniforms, H = { u, mesh: m, fade: 0, end(t = .3) { H.fade ||= 1 / t; } };
  G.fx.mesh(m, loop ? 1e4 : Math.max(...list.map((q) => (q.lag ?? 0) + (q.life ?? .7))), (_, dt, x, e) => { u.uT.value += dt; if (H.fade && (u.uEnd.value += H.fade * dt) >= 1) e.dead = true; }); return H;
}
/** Języki przypięte do broni albo dłoni: stały obiekt, któremu ruch maga co klatkę podaje dwa punkty. */
export class Pochodnia {
  constructor(n = 9, seed = 1, pal = ZAR) {
    this.n = n; this.list = Array.from({ length: n }, (_, i) => ({ p: V(), d: V(0, 1, 0), lean: V(), h: .8, w: .1, life: 1e6, u: (i * .618 + seed * .37) % 1, k: .7 + ((i * 7 + seed * 3) % 5) * .14 })); this.mesh = flames(this.list, pal, { order: 5 }); this.mesh.visible = false; this.mesh.userData.shared = true;
    for (const k of ['aP', 'aD', 'aL']) this.mesh.geometry.attributes[k].setUsage(THREE.DynamicDrawUsage); this.was = [V(), V()]; this.v = [V(), V()];
  }
  /** a, b: nasada i czubek, w: grubość, h: wysokość języków, k: 0-1 siła. */
  set(scene, a, b, w, h, k, dt) {
    const m = this.mesh, u = m.material.uniforms, now = m.visible; m.visible = k > .02; if (!m.visible) return; if (m.parent !== scene) scene.add(m); u.uT.value = (u.uT.value || 5) + dt;
    [a, b].forEach((p, i) => { const v = this.v[i]; if (!now) v.set(0, 0, 0); else if (dt) v.lerp(V().subVectors(p, this.was[i]).divideScalar(dt).clampLength(0, 26), 1 - Math.exp(-30 * dt)); this.was[i].copy(p); });
    const ax = V().subVectors(b, a).normalize(), A = this.mesh.geometry.attributes;
    this.list.forEach((q, j) => { const e = q.u; q.p.lerpVectors(a, b, e); const v = V().lerpVectors(this.v[0], this.v[1], e), s = Math.min(1, v.length() / 14); q.d.copy(v).multiplyScalar(-.085).addScaledVector(UP, .55 * (1 - s * .7)).addScaledVector(ax, .55); q.d.normalize(); q.lean.copy(UP).multiplyScalar(.22); A.aP.setXYZW(j, q.p.x, q.p.y, q.p.z, 0); A.aD.setXYZW(j, q.d.x, q.d.y, q.d.z, h * k * q.k * (.75 + .5 * e) * (1 + .7 * s)); A.aL.setXYZW(j, q.lean.x, q.lean.y, q.lean.z, w * k * (.75 + .4 * Math.sin(e * 3))); });
    for (const n of ['aP', 'aD', 'aL']) A[n].needsUpdate = true;
  }
  hide() { this.mesh.visible = false; }
}
/** Języki strzelają na boki z punktu at, w płaszczyźnie prostopadłej do dir, i kładą się wzdłuż dir. */
export function rozbryzg(G, at, dir, { R = 1.6, n = 11, w = .2, life = .38, push = .5, pal = ZAR } = {}) {
  const x = V().crossVectors(dir, UP).normalize(), y = V().crossVectors(x, dir).normalize(), L = [];
  for (let i = 0; i < n; i++) { const a = (i + rnd(-.3, .3)) / n * TAU, d = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)); L.push({ p: at.clone().addScaledVector(d, .08), d, h: R * rnd(.55, 1.1), w: w * rnd(.7, 1.2), lag: rnd(0, .02), life: life * rnd(.75, 1.1), lean: dir.clone().multiplyScalar(push).add(V(0, .25, 0)) }); }
  return jezyki(G, L, { pal, rate: 30 });
}
/** Wysokie płomienie. list: [x, z, szerokość, wysokość, opóźnienie]; każdy to kępa języków. */
export function ognie(G, list, { life = .8, n = 5, pal = ZAR, from = null, out: far = .16 } = {}) {
  const L = []; for (const [x, z, w, h, lag = 0] of list) for (let i = 0; i < n; i++) { const k = i ? rnd(.38, .8) : 1, a = rnd(0, TAU), r = i ? w * rnd(.25, .75) : 0, out = from ? V(x - from.x, 0, z - from.z).normalize().multiplyScalar(far) : V(); L.push({ p: V(x + Math.sin(a) * r, .02, z + Math.cos(a) * r), h: h * k, w: w * (i ? rnd(.20, .32) : .40), lag: lag + (i ? rnd(0, .05) : 0), life: life * (i ? rnd(.6, 1) : 1), lean: out.add(V(Math.sin(a) * .14, 0, Math.cos(a) * .14)) }); }
  return jezyki(G, L, { pal, rate: 13 });
}
/** Dym: ciemne, rysowane smugi, które wolno skręcają się w górę i rwą. */
export function dym(G, list, { life = 1, pal = DYM } = {}) { return jezyki(G, list.flatMap(([p, h, w, lag = 0]) => [1, .7, .5].map((k) => ({ p: p.clone().add(V(rnd(-.35, .35), 0, rnd(-.35, .35))), h: h * k, w: w * rnd(.7, 1.2), lag: lag + rnd(0, .18), life: life * rnd(.6, 1.1), lean: V(rnd(-.4, .4), 0, rnd(-.4, .4)) }))), { pal, rate: 3.6, slow: .55, rag: 1.15, order: 2 }); }

// ============================================================ łuk po cięciu
/**
 * Rozbłysk cięcia: ogień wyrzucony z ostrza zostaje na chwilę w powietrzu, leci dalej w kierunku cięcia i rwie się na strzępy, od ogona do czoła.
 * path: [nasada, czubek] ostrza od początku do końca cięcia (Wstega.sweep), push: jak daleko w metrach wylatuje za czubek, fly: przesunięcie całości, rise: ile ogień bucha w górę, a nie na boki, lift: o ile w górę celują języki, H: ich długość, n: ile ich jest, life: po tylu sekundach jest czysto.
 */
export function luk(G, path, { push = 1.1, fly = null, H = 1.7, n = 11, life = .32, inner = .30, pal = ZAR, lift = .25, rise = 0 } = {}) {
  if (!path || path.length < 3) return; const N = path.length, pos = [], nor = [], q = [], idx = []; let len = 0, R = 0;
  path.forEach(([b, t], i) => { const u = i / (N - 1), o = V().subVectors(t, b); R = Math.max(R, o.length()); o.normalize(); if (i) len += t.distanceTo(path[i - 1][1]); for (const s of [0, 1]) { const p = s ? t : b; pos.push(p.x, p.y, p.z); nor.push(o.x, o.y, o.z); q.push(u, s); } if (i < N - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = attrs({ position: [pos, 3], aN: [nor, 3], aQ: [q, 2] }, new THREE.InstancedBufferGeometry()); g.setIndex(idx); const f = fly ?? V(), mid = N >> 1, side = V().subVectors(path[mid + 1][1], path[mid - 1][1]).cross(V().subVectors(path[mid][1], path[mid][0])).normalize(); // side: w poprzek cięcia, tam ogień ma grubość
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array([-1, -.5, 0, .5, 1]), 1)); g.instanceCount = 5;
  const m = free(g, ink(pal, `attribute vec3 aN; attribute vec2 aQ; attribute float aI; uniform float uL, uPush, uRise; uniform vec3 uFly, uSide; varying vec3 vQ, vW; varying float vK; void main(){ vQ = vec3(aQ, aI); vK = uT / uL; float go = 1. - exp(-uT * 20.); vec3 p = position + (aN * (1. - .6 * uRise) + vec3(0., uRise, 0.)) * uPush * go * (aQ.y * 1.1 + .1) + uFly * go + uSide * aI * (.10 + .22 * go * aQ.y); vW = p; ${PRO} }`,
    `uniform float uLen, uR, uIn, uS, uPush; varying vec3 vQ, vW; varying float vK; void main(){ float u = vQ.x, s = vQ.y, k = clamp(vK * 1.15 - .15 * u, 0., 1.), l = u * uLen, env = pow(max(sin(3.14159 * min(1., u * .97 + .02)), 0.), .55), old = smoothstep(.08, 1., k), far = max(0., s - .45) / .55, z = vQ.z;
      float S = s * (uR + uPush * .9); float n1 = N(vec3(l * .9 - far * 1.4, S * .8 - vK * 2., uS + z * .5)).g, n2 = N(vec3(l * 3.0 - far * 3.2 - vK * 1.8 + n1 * .8, S * 1.7 - vK * 4.6 + n1 * 1.1, uS * 3. + z * 1.1)).r, n3 = N(vec3(l * 7.5 - far * 7. - vK * 3. + n1 * 1.6, S * 4.2 - vK * 8. + n1 * 2.2, uS + z * 2.2)).g; /* języki pochylają się do przodu, tam, dokąd szło ostrze */
      float bot = mix(uIn, .74, pow(k, .7)), f = min((.80 - s) * 1.5, (s - bot) * 2.2) * mix(.25, 1., env) + (n1 * .50 + n2 * .72 + n3 * .46) * (.40 + .70 * far) - .16 * far - .22 * abs(z) - .30 * (1. - env) - .95 * pow(old, 1.7) - .6 * smoothstep(.78, 1., k), peak = 1. - smoothstep(.06, .40, vK); vec4 o = vec4(0.);
      if (f > 0.) { vec4 c = look(f, clamp(far * .9, 0., 1.), n2, n3, peak * .40 * (1. - .8 * far) + .16 * (1. - far)); float a = 1. - exp(-c.a * .30); o = vec4(c.rgb * a, a); }
      if (abs(z) < .1) { float wd = (.022 + .058 * peak) * env * (1. - smoothstep(.10, .62, vK)), e = abs(s - .47 - .04 * n1 * vK) * uR, ln = 1. - smoothstep(wd * .30, wd + .003, e); o = mix(o, vec4(uHot * 1.25 + .45, 1.), ln * step(.004, wd)); } /* ostra linia cięcia: najgrubsza w połowie, na końcach zbiega się do zera */
      o *= oslona(vW); ${OUT}`, { uL: num(life), uPush: num(push), uRise: num(rise), uFly: { value: f }, uSide: { value: side }, uLen: num(len), uR: num(R), uIn: num(inner), uS: num(Math.random() * 20) }), 4);
  G.fx.mesh(m, life, (_, dt) => { m.material.uniforms.uT.value += dt; });
  const L = []; for (let i = 0; i < n; i++) { const u = .16 + .80 * (i + rnd(.15, .85)) / n, j = Math.min(N - 2, u * (N - 1) | 0), [b, t] = path[j], d = V().subVectors(path[j + 1][1], t).normalize(), o = V().subVectors(t, b).normalize(), k = Math.sin(Math.PI * u) ** .5; L.push({ p: V().lerpVectors(b, t, rnd(.62, .95)), d: d.multiplyScalar(1).addScaledVector(o, .6).addScaledVector(UP, lift).normalize(), h: H * k * (i % 3 ? rnd(.45, .75) : rnd(.9, 1.3)), w: H * rnd(.075, .115), lag: rnd(0, .03), life: life * rnd(.62, 1), lean: o.multiplyScalar(.35) }); }
  return jezyki(G, L, { pal, rate: 28 });
}

// ============================================================ wyrwa w powietrzu
const RYSA = ['attribute vec3 aN; attribute vec3 aQ; uniform float uOpen; varying vec3 vQ, vP; varying float vW; void main(){ vQ = aQ; vW = aQ.z * uOpen; vec3 p = position + aN * aQ.y * aQ.z * uOpen; vP = p; ' + PRO + ' }',
  `uniform float uBoom, uOpen, uLen; varying vec3 vQ, vP; varying float vW; void main(){ float d = abs(vQ.y), w = max(vW, .004), l = vQ.x * uLen, sg = vQ.y > 0. ? 3. : 9., n2 = N(vec3(l * 1.6 - uT * 1.4, vQ.y * w * 2.2 + sg, uT * 1.7)).r, n3 = N(vec3(l * 4.2 - uT * 3., vQ.y * w * 5. + sg, uT * 2.6)).g, e = (1. - d) * w + (n2 * .30 + n3 * .22) * min(w, .5); if (e < 0.) discard; // e: odległość od brzegu w metrach
    vec4 c = look(e * 1.5, .15, n2 + .12, n3, uBoom * .9 + .9 * exp(-e * 9.)); float a = 1. - exp(-c.a * .8); vec4 o = vec4(c.rgb * a, a) * uA * oslona(vP); ${OUT}`]; // w środku ciemność, w której pełza żar
/** Życie wyrwy: otwiera się jednym szarpnięciem, a potem bucha (boom) albo się dopala (close). Ogień na brzegach (fire) idzie za jej otwarciem. */
function wound(G, mesh, fire, ttl, big) {
  const u = mesh.material.uniforms, H = { state: 'wait', t: 0, boom() { if (H.state === 'wait') { H.state = 'boom'; H.t = 0; H.k0 = fire.u.uK.value; fire.end(.24); } }, close() { if (H.state === 'wait') { H.state = 'close'; H.t = 0; fire.end(.2); } } };
  G.fx.mesh(mesh, 99, (_, dt, o, e) => {
    H.t += dt; u.uT.value += dt; const t = H.t, f = fire.u;
    if (H.state === 'wait') { u.uOpen.value = t < .05 ? 1.5 * t / .05 : 1 + .5 * Math.exp(-(t - .05) * 16) + .06 * Math.sin(u.uT.value * 23); f.uK.value = .55 + .75 * Math.exp(-t * 1.7); if (t > ttl) H.close(); }
    else if (H.state === 'close') { u.uOpen.value *= Math.exp(-14 * dt); if (t > .22) e.dead = true; }
    else { u.uBoom.value = 1 - clamp((t - .05) / .06, 0, 1); u.uOpen.value = t < .05 ? 1 + big * t / .05 : (1 + big) * Math.exp(-(t - .05) * 17); f.uK.value = H.k0 + .9 * Math.min(1, t / .06); if (t > .26) e.dead = true; }
    f.uOpen.value = u.uOpen.value;
  }); return H;
}
/** Siatka rysy wzdłuż toru: [punkt, kierunek na boki]. width(u): połowa szerokości. */
function gash(path, pal, width) {
  const pos = [], nor = [], q = [], idx = [], n = path.length; let len = 0;
  path.forEach(([p, d], i) => { const u = i / (n - 1); if (i) len += p.distanceTo(path[i - 1][0]); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); nor.push(d.x, d.y, d.z); q.push(u, s, Math.max(.001, width(u) * rnd(.9, 1.15))); } if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = attrs({ position: [pos, 3], aN: [nor, 3], aQ: [q, 3] }); g.setIndex(idx); return free(g, ink(pal, ...RYSA, { uOpen: num(), uBoom: num(), uLen: num(len) }), 3);
}
/** Wyrwa w powietrzu przed magiem, od posadzki w górę i na skos. at: miejsce na posadzce, face: kierunek od maga. boom(): przebicie. */
export function wyrwa(G, at, face, { w = 1.15, h = 3.7, skew = 1.5, pal = ZAR, ttl = .5 } = {}) {
  const x = V(-face.z, 0, face.x).normalize(), path = [], N = 40, L = [], ph = rnd(0, 6); // x: w prawo od maga
  for (let i = 0; i < N; i++) { const u = i / (N - 1), zig = (Math.sin(u * 11 + ph) * .10 + Math.sin(u * 23 + ph * 2) * .05) * Math.sin(Math.PI * u); path.push([at.clone().addScaledVector(x, (u - .5) * skew + zig).add(V(0, .05 + u * h, 0)), x.clone().addScaledVector(UP, -.25 * skew / h)]); }
  const wide = (u) => w * Math.sin(Math.PI * clamp(u * .94 + .04, 0, 1)) ** 1.25;
  for (let i = 0; i < 16; i++) { const u = .06 + .9 * (i + rnd(.2, .8)) / 16, s = i % 2 ? 1 : -1, [p, d] = path[Math.min(N - 1, u * N | 0)]; L.push({ p: p.clone(), o: d.clone().multiplyScalar(s * wide(u) * .84), d: d.clone().multiplyScalar(s * (.75 - .45 * u)).add(V(0, .8, 0)).normalize(), h: i % 3 ? rnd(.6, .95) : rnd(1.2, 1.8), w: i % 3 ? rnd(.13, .18) : rnd(.19, .25), lag: u * .06, lean: d.clone().multiplyScalar(s * -.18) }); }
  return wound(G, gash(path, pal, wide), jezyki(G, L, { pal, loop: true, rate: 24 }), ttl, .55);
}

// ============================================================ iskry i popiół
/** Ostre drzazgi żaru, wydłużone w stronę lotu. at: punkt albo lista punktów, dir: dokąd lecą (null: na wszystkie strony). gravity < 0 unosi. */
export function iskry(G, at, { n = 24, dir = null, speed = 7, up = 2, size = .2, life = .7, gravity = 3, pal = ZAR, spread = .3, flutter = 0 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), P = [], S = [], Z = [], list = Array.isArray(at) ? at : [at]; attrs({ position: [[-1.7, 0, 0, 0, 1, 0, .55, 0, 0, 0, -1, 0], 3] }, g); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  for (let i = 0; i < n; i++) { const p = list[i % list.length], d = V().randomDirection(); if (dir) d.multiplyScalar(.55).add(dir).normalize(); d.multiplyScalar(speed * rnd(.3, 1)); d.y += up * rnd(.2, 1); P.push(p.x + rnd(-1, 1) * spread, Math.max(.06, p.y + rnd(-1, 1) * spread), p.z + rnd(-1, 1) * spread, Math.random()); S.push(d.x, d.y, d.z); Z.push(size * rnd(.35, 1.2), rnd(.55, 1)); }
  for (const [k, a, c] of [['aP', P, 4], ['aV', S, 3], ['aZ', Z, 2]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), c));
  const m = free(g, ink(pal, `attribute vec4 aP; attribute vec3 aV; attribute vec2 aZ; uniform float uL, uG, uF; varying vec2 vP; varying float vZ, vK; varying vec3 vW; vec3 at(float t){ float s = aP.w * 40.; vec3 p = aP.xyz + aV * (1. - exp(-3.2 * t)) / 3.2 + vec3(sin(t * 7. + s), 0., cos(t * 6. + s)) * (.10 + uF) * t; p.y -= uG * t * t * .5; p.y = max(p.y, .06); return p; }
      void main(){ float t = min(uT, uL), k = t / (uL * aZ.y), sz = aZ.x * (1. - smoothstep(.35, 1., k)); vec3 c = at(t), v = at(t + .015) - c + vec3(0., 1e-4, 0.), d = normalize(v), e = normalize(cameraPosition - c); float sp = length(v) / .015; d = normalize(mix(d, vec3(sin(t * 9. + aP.w * 30.), cos(t * 7. + aP.w * 50.), sin(t * 5.)), min(1., uF * 2.))); vec3 s = normalize(cross(d, e) + 1e-5);
      vP = vec2(position.x / (position.x < 0. ? 1.7 : .55), position.y); vZ = sz; vK = k; vec3 p = c + d * position.x * sz * (.7 + sp * .17) + s * position.y * sz * .13; vW = p; ${PRO} }`,
    `varying vec2 vP; varying float vZ, vK; varying vec3 vW; void main(){ if (vZ < .004) discard; float e = 1. - abs(vP.x) - abs(vP.y); if (e < 0.) discard; vec4 o = vec4(mix(uHot * 1.1, uCol * .75, smoothstep(.05, .75, vK + .45 * (1. - e))), smoothstep(0., .25, e)); o.rgb *= o.a; o *= oslona(vW); ${OUT}`, { uL: num(life), uG: num(gravity), uF: num(flutter) }), 3);
  return G.fx.mesh(m, life, (_, dt) => { m.material.uniforms.uT.value += dt; });
}

// ============================================================ posadzka
/** Rozcięcie biegnie po posadzce od at w stronę dir (len metrów), a zaraz za nim bucha ogień. */
export function pas(G, at, dir, { len = 8, H = 2.2, pal = ZAR, run = .17, life = .62, cool = 1, wide = 1 } = {}) {
  const seed = Math.random() * 90, side = V(-dir.z, 0, dir.x), L = [], n = Math.round(len * 3.6);
  const slit = free(shared('szczelina', () => new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -.5)), ink(pal, `uniform float uL; varying vec2 vP; void main(){ vP = vec2(position.x * 2., -position.z); vec3 p = (modelMatrix * vec4(position.x * 1.1, 0., position.z * uL, 1.)).xyz; ${PRO} }`,
    `uniform float uL, uV, uS, uQ; varying vec2 vP; void main(){ float l = vP.y, age = (uT - l * uV) * uQ; if (age < 0.) discard; float x = vP.x + (nn(vec2(l * uL * 2.4, uS)) - .5) * .9, w = (.22 + .38 * nn(vec2(l * uL * 5., uS + 4.))) * smoothstep(0., .05, l) * smoothstep(1., .85, l), cool = smoothstep(.35, 1.3, age); w *= 1. - cool * .92; // stygnie i zasklepia się od początku
      float d = w - abs(x), n2 = N(vec3(x * 1.6, l * uL * 1.9 + uS, uT * 1.6)).r, n3 = N(vec3(x * 3.6, l * uL * 4.6 + uS, uT * 2.6)).g; d += (n2 * .5 + n3 * .4) * .22; if (d < 0. || w < .012) discard; vec4 c = look(d * 1.6, .1, n2 + .1, n3, (1.1 - cool) * (.35 + exp(-age * 5.))); float a = 1. - exp(-c.a * .8); vec4 o = vec4(c.rgb * a, a); ${OUT}`, { uL: num(len), uS: num(seed), uV: num(run), uQ: num(cool) }), -1);
  slit.position.set(at.x, .075, at.z); slit.rotation.y = Math.atan2(-dir.x, -dir.z); slit.scale.x = wide; G.fx.mesh(slit, run + 1.4 / cool, (_, dt) => { slit.material.uniforms.uT.value += dt; });
  for (let i = 0; i < n; i++) { const u = (i + rnd(.1, .9)) / n, s = rnd(-1, 1), k = (1 - .35 * u) * (i % 3 ? rnd(.35, .8) : rnd(.8, 1.15)); L.push({ p: at.clone().addScaledVector(dir, u * len).addScaledVector(side, s * .16).setY(.03), h: H * k, w: H * k * rnd(.10, .14) + .05, lag: u * run + .015, life: life * rnd(.65, 1.1), lean: dir.clone().multiplyScalar(.28).addScaledVector(side, s * .22) }); }
  return jezyki(G, L, { pal, rate: 17 });
}
/** Posadzka pęka promieniście od at, w szczelinach świeci żar; po chwili stygnie i sama się goi (od brzegów do środka). */
export function pekniecie(G, at, R = 7, { pal = ZAR, grow = .14, hold = .5, heal = 1.1, rays = 11 } = {}) {
  const m = free(shared('krag posadzki', () => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)), ink(pal, `uniform float uR; varying vec2 vP; varying vec2 vW; void main(){ vP = position.xz * uR; vec3 p = (modelMatrix * vec4(position * uR, 1.)).xyz; vW = p.xz; ${PRO} }`, `uniform float uR, uK, uH, uS, uRays; varying vec2 vP, vW; float ln(float x, float s){ float i = floor(x); return mix(h2(vec2(i, s)), h2(vec2(i + 1., s)), x - i) - .5; } void main(){ if (dot(vW, vW) > 912.) discard; float r = length(vP), a = atan(vP.y, vP.x) / 6.28318 * uRays + uS, best = 9., R = uR * uK;
      for (int k = -1; k <= 1; k++) { float i = floor(a) + float(k), id = mod(i, uRays), L = R * (.5 + .5 * h2(vec2(id, uS))), jag = ln(r * .95, id * 7. + uS) * 1.15 + ln(r * 2.9, id * 3.) * .30, off = (a - i - .5 - (h2(vec2(id, 5.)) - .5) * .5) / uRays * 6.28318 * r - jag * smoothstep(0., 1.2, r); float w = .115 * (1. - r / max(L, .01)) * (1. - uH); best = min(best, abs(off) - max(w, -1.) + step(L * (1. - uH), r) * 9.);
        float aa = a - i - .5, rr = uR * (.16 + .30 * h2(vec2(id, 2.))), web = abs(r * cos(aa / uRays * 6.28318) - rr - aa * (h2(vec2(id, 4.)) - .5) * 3.4 - ln(aa * 5. + 9., id * 5. + uS) * .42) - .038 * (1. - uH) * (1. - 2. * abs(aa)); /* poprzeczne rysy: krótkie, proste i skośne, żeby nie ułożyły się w okrąg jak zapowiedź ataku */ if (abs(aa) < .5 && rr < R * (1. - uH) && h2(vec2(id, 9.)) > .55) best = min(best, web); }
      float n2 = N(vec3(vW * 1.7, uT * 1.8)).r, n3 = N(vec3(vW * 4.6, uT * 2.6)).g, f = .035 - best + (n2 * .5 + n3 * .5) * .07; if (f < 0.) discard; float heat = 1.25 * exp(-uT * 4.) + .45 * (1. - uH) - .2 * r / uR; vec4 c = look(f * 3.2, .1, n2 + .15, n3, heat); float al = 1. - exp(-c.a * .8); vec4 o = vec4(c.rgb * al, al); ${OUT}`, { uR: num(R), uK: num(.05), uH: num(), uS: num(Math.floor(Math.random() * 90)), uRays: num(rays) }), -1);
  m.position.set(at.x, .08, at.z); const u = m.material.uniforms; G.fx.mesh(m, grow + hold + heal, (_, dt) => { const t = (u.uT.value += dt); u.uK.value = 1 - (1 - clamp(t / grow, .05, 1)) ** 2; u.uH.value = clamp((t - grow - hold) / heal, 0, 1) ** 1.4; });
}

// ============================================================ paski zwrócone do kamery wzdłuż osi
const strip = () => shared('pas osi', () => { const p = [], ix = []; for (let i = 0; i <= 40; i++) { p.push(i / 40, -1, 0, i / 40, 1, 0); if (i < 40) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = attrs({ position: [p, 3] }); g.setIndex(ix); return g; });
/** Ostrze z ognia: leci z a do b w czasie dur, sztych ostry, a za nim ciągną się płomienie; na końcu dopala się od tyłu. */
export function grot(G, a, b, { w = .42, len = 5, dur = .1, pal = ZAR, stay = .2 } = {}) {
  const d = V().subVectors(b, a), D = d.length(); d.normalize(); const m = free(strip(), ink(pal, `uniform vec3 uP, uQ; uniform float uW; varying vec2 vP; varying float vH; varying vec3 vW; void main(){ float x = position.x; vec3 q = mix(uP, uQ, x), ax = normalize(uQ - uP), s = normalize(cross(ax, cameraPosition - q)); vP = vec2(x, position.y * uW * 1.8); vH = distance(uP, uQ); q.y += (1. - x) * (1. - x) * .25 * (1. - uA); vec3 p = q + s * vP.y; vW = p; ${PRO} }`,
    `uniform float uW, uS; varying vec2 vP; varying float vH; varying vec3 vW; void main(){ float t = 1. - vP.x, f = 1. - uA, H = max(vH, .1), b = uW * .62, r = vP.y / b; if (vH < uW * 2.5) discard; // t: od sztychu do ogona; krótsze niż grube byłoby bryłką
      float prof = 1.15 * min(pow(t * 3.6, .85), 1.) * (1. - .45 * smoothstep(.25, 1., t)); vec4 o = plomien(r, t, H / b * 1.4, prof, .45 * smoothstep(.45, 1., t) + f * .9 + 1.6 * smoothstep(1. - f * 1.25, 1.25 - f * 1.25, t), .25 + smoothstep(.02, .3, t), (.75 - .6 * f) * exp(-t * 3.) + .12, uS);
      float wd = .13 * min(t * 9., 1.) * (1. - smoothstep(.12, .85, t)) * (1. - f), ln = 1. - smoothstep(wd * .35, wd + .02, abs(r)); o = mix(o, vec4(uHot * 1.2 + .40, 1.), ln * step(.01, wd)); o *= oslona(vW); ${OUT}`, { uP: { value: a.clone() }, uQ: { value: a.clone() }, uW: num(w), uS: num(Math.random() * 40) }), 4);
  return G.fx.mesh(m, dur + stay, (_, dt) => { const u = m.material.uniforms, t = (u.uT.value += dt), k = Math.min(1, t / dur), e = k * k * (2 - k), f = clamp((t - dur) / stay, 0, 1); u.uQ.value.copy(a).addScaledVector(d, D * e); u.uP.value.copy(a).addScaledVector(d, Math.max(0, D * e - len * (.25 + .75 * k))); u.uA.value = 1 - f; });
}
/** Wstęga ognia przez trzy punkty (z karku na ostrze); stały obiekt, którym steruje ruch maga. */
export class Pasmo {
  constructor(seed = 1, pal = ZAR) {
    this.mesh = free(strip(), ink(pal, `uniform vec3 uP0, uP1, uP2; uniform float uW, uWave; varying vec2 vP; varying float vL; varying vec3 vW; void main(){ float x = position.x, y = 1. - x; vec3 q = uP0 * y * y + uP1 * 2. * x * y + uP2 * x * x, ax = normalize((uP1 - uP0) * y + (uP2 - uP1) * x + 1e-5), s = normalize(cross(ax, cameraPosition - q) + 1e-5); vP = vec2(x, position.y * 1.9); vL = distance(uP0, uP1) + distance(uP1, uP2);
      q += s * sin(x * 9. - uT * 16. + uWave) * .08 * x * y * 4.; vec3 p = q + s * vP.y * uW; vW = p; ${PRO} }`, `uniform float uW, uS; varying vec2 vP; varying float vL; varying vec3 vW; void main(){ float t = vP.x, e = smoothstep(0., .10, t) * (1. - .55 * t);
      vec4 o = plomien(vP.y, .20 + .45 * t, max(vL, .1) / uW, e * (.80 + .20 * sin(t * 8. - uT * 11. + uS)), .10, .9, .55 * (1. - t) + .30, fract(uS * .37)) * mix(1., oslona(vW), .6); ${OUT}`, { uP0: { value: V() }, uP1: { value: V() }, uP2: { value: V() }, uW: num(.2), uS: num(seed), uWave: num(seed) }), 5);
    this.mesh.visible = false; this.mesh.userData.shared = true;
  }
  set(scene, a, b, c, w, k, dt) { const m = this.mesh, u = m.material.uniforms; m.visible = k > .02; if (!m.visible) return; if (m.parent !== scene) scene.add(m); u.uP0.value.copy(a); u.uP1.value.copy(b); u.uP2.value.copy(c); u.uW.value = w * k; u.uT.value += dt; }
  hide() { this.mesh.visible = false; }
}

/** Części, z których inne pliki składają własny ogień (pociski.js, rift.js). */
export const zestaw = { ink, free, attrs, num, PRO, OUT, FIRE_VS, FIRE_FS, TONGUE, SIZE };

/** Próbki wszystkich efektów do rozgrzewki shaderów. */
export function probki() {
  const S = new THREE.Group(), G = { fx: { mesh: (m) => { S.add(m); return {}; } } }, p = V(), d = V(0, 0, -1), path = [0, 1, 2].map((x) => [V(x, 1, 0), V(x, 2, 0)]);
  luk(G, path); wyrwa(G, p, d); iskry(G, p); pas(G, p, d); pekniecie(G, p); grot(G, p, V(0, 0, 3)); return S;
}
