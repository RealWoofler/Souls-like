import * as THREE from 'three';
import { zestaw, jezyki, iskry, ZAR } from './rysy.js?v=9235cfbd';

/** Wspólne części wyglądów zaklęć (czar_*.js): barwy, piorun, pancerz z pękających płyt, bryły, które się rozlatują, krater i błysk przy kosturze. Ogień jest ten sam, co na karku maga (plomien.js). */
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), num = (v = 0) => ({ value: v }), { clamp, lerp, smoothstep: sm } = THREE.MathUtils;
const { ink, free, attrs, PRO, OUT } = zestaw;
export { ink, free, attrs, PRO, OUT, ZAR };
/** Barwa przewodnia każdego zaklęcia: [ogień, żar]. Ciemność i strzępy na brzegach są zawsze fioletowe, bo rzuca je ten sam mag. */
export const PAL = { niebo: [[.16, .40, 1.55], [.62, 1.05, 2.5]], slonce: [[1.9, .55, .09], [3.3, 1.75, .55]], cisza: [[1.8, .09, .13], [3.3, .85, .65]], kosc: [[1.35, .98, .55], [2.7, 2.1, 1.25]], zar: [[1.9, .26, .10], [3.2, 1.05, .45]], cien: ZAR, krew: [[1.9, .12, .16], [3.2, .95, .80]] };
/** Do każdego shadera: ostra łamana linia, losy i komórki (Worley) w 3D. */
export const WZORY = `
  float jl(float x, float s){ float i = floor(x); return mix(h2(vec2(i, s)), h2(vec2(i + 1., s)), x - i) - .5; }
  vec3 h3(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
  /* x: odległość od pęknięcia między płytami, y: los płyty */
  vec2 plyty(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9., id = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), o = h3(i + g), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; } return vec2(sqrt(b) - sqrt(a), id); }`;
export const FIOLET = 'vec3(.42, .16, 1.05)';

/** Płaszczyzna zwrócona do kamery (w, h w metrach). */
export const tarcza = (mat, w, h, order = 3) => free(new THREE.PlaneGeometry(w, h), mat, order);
export const PLASKO = `varying vec2 vP; varying vec3 vW; uniform vec2 uS; void main(){ vP = position.xy; vec4 q = modelMatrix * vec4(position, 1.); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`;

/** Zaklęcie wychodzi z kostura: kępka ognia w jego barwie i kilka ostrych drzazg żaru. */
export function zKostura(G, pal, { k = 1 } = {}) {
  const p = G.player.staffTip(), d = G.aim?.point ? V().subVectors(G.aim.point, p).normalize() : V(0, 0, -1), L = [];
  for (let i = 0; i < 9; i++) { const q = V().randomDirection().multiplyScalar(.8).add(V(0, .5, 0)).addScaledVector(d, .3).normalize(); L.push({ p: p.clone().addScaledVector(q, .05), d: q, h: rnd(.5, 1.15) * k, w: rnd(.07, .12) * k, lag: rnd(0, .04), life: rnd(.2, .36), lean: V(0, .3, 0) }); }
  jezyki(G, L, { pal, rate: 26, order: 5 }); iskry(G, p, { n: 10, speed: 7, up: 2, size: .16, life: .45, gravity: 5, pal, spread: .1 });
}

// ============================================================ piorun
/** Łamana droga z a do b: [punkty]. */
function droga(a, b, n, bend) {
  const D = b.distanceTo(a), t = V().subVectors(b, a).normalize(), x = V().crossVectors(t, Math.abs(t.y) > .9 ? V(1, 0, 0) : UP).normalize(), y = V().crossVectors(x, t), P = [], w1 = Array.from({ length: 7 }, () => [rnd(-1, 1), rnd(-1, 1)]);
  for (let i = 0; i <= n; i++) { const u = i / n, e = Math.sin(Math.PI * Math.min(1, u * 1.04)) ** .6, q = u * 5, j = q | 0, f = q - j, big = (k) => lerp(w1[j][k], w1[j + 1][k], f); P.push(a.clone().lerp(b, u).addScaledVector(x, (big(0) * .075 * D + rnd(-1, 1) * .55 * Math.min(1, D / n)) * e * bend).addScaledVector(y, (big(1) * .05 * D + rnd(-1, 1) * .4 * Math.min(1, D / n)) * e * bend)); }
  return P;
}
/** Ciężki piorun: rozgałęziony pień z ciemnym rdzeniem, rozżarzonymi, poszarpanymi brzegami i strzępami. Pierwsza chwila to sam żar, potem rdzeń czernieje, pęka na kawałki i gaśnie. live(v): ruszający się początek. */
export function piorun(G, a, b, { w = .5, forks = 6, life = .5, pal = PAL.niebo, bend = 1, dark = 1, live = null, order = 6, fork = 1 } = {}) {
  const pos = [], tan = [], q = [], z = [], idx = [], D = a.distanceTo(b), strips = [];
  const strip = (P, wide, from, gen) => {
    const o = pos.length / 3, n = P.length; let l = 0; P.forEach((p, i) => { const t = V().subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), u = i / (n - 1); if (i) l += p.distanceTo(P[i - 1]); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); tan.push(t.x, t.y, t.z); q.push(l, s, wide(u), from + u * (gen ? .035 : .03)); z.push(gen, gen ? 0 : 1 - u); } if (i < n - 1) { const k = o + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
  };
  w *= Math.min(1, .35 + D / 16); // krótki piorun jest cieńszy, inaczej zlewa się w plamę
  const main = droga(a, b, clamp(Math.round(D / Math.max(.6, w * 1.3)), 6, 40), bend); strip(main, (u) => w * (.82 + .30 * Math.sin(u * 9) ** 2 + .35 * u) * Math.min(1, .35 + u * 6) * Math.min(1, .12 + (1 - u) * 5), 0, 0); // ku celowi zwęża się w ostrze
  const T = V().subVectors(b, a).normalize();
  for (let f = 0; f < forks; f++) {
    const i = 1 + Math.floor((f + Math.random()) / forks * (main.length - 3)), s = main[i], L = D * rnd(.12, .27) * fork, d = V().randomDirection(); d.addScaledVector(T, -d.dot(T)).normalize().multiplyScalar(rnd(.6, 1.1)).add(T).normalize();
    const P = droga(s, s.clone().addScaledVector(d, L), Math.max(4, Math.round(L / Math.max(.7, w * .8))), 1.5), ww = w * rnd(.34, .56); strip(P, (u) => ww * (1 - u) ** .8 + .01, i / main.length * .03, 1);
    for (let g = 0; g < 2; g++) if (P.length > 4 && Math.random() < .8) { const s2 = P[1 + Math.floor(Math.random() * (P.length - 3))], d2 = V().randomDirection().multiplyScalar(.7).add(d).normalize(); strip(droga(s2, s2.clone().addScaledVector(d2, L * .45), 4, 1.5), (u) => ww * .5 * (1 - u) + .006, .03, 2); }
  }
  const g = attrs({ position: [pos, 3], aT: [tan, 3], aQ: [q, 4], aZ: [z, 2] }); g.setIndex(idx);
  const m = free(g, ink(pal, `attribute vec3 aT; attribute vec4 aQ; attribute vec2 aZ; uniform vec3 uA0; varying vec4 vQ; varying vec3 vW; varying float vG; void main(){ vec3 p = position + uA0 * aZ.y * aZ.y; vec3 s = normalize(cross(aT, cameraPosition - p) + 1e-5); vQ = vec4(aQ.x, aQ.y * 2.1, aQ.z, aQ.w); vG = aZ.x; p += s * vQ.y * (aQ.z + .02); vW = p; ${PRO} }`, `
    uniform float uL, uR, uDark; varying vec4 vQ; varying vec3 vW; varying float vG; void main(){ float age = uT - vQ.w; if (age < 0.) discard; float k = clamp(age / (uL * (1. - .22 * vG)), 0., 1.), l = vQ.x, w = max(vQ.z, .03), sc = .55 / (w + .25), beat = floor(uT * 22.) * 3.7;
      float n1 = N(vec3(l * .9 * sc + uR, beat, 3.)).g, n2 = N(vec3(l * 2.3 * sc + uR, vQ.y * .8 + beat, uT * 5.)).r, n3 = N(vec3(l * 6. * sc + uR, vQ.y * 2.2, uT * 9.)).g, hot = exp(-max(age - .012, 0.) * 48.), thin = 1. - .72 * smoothstep(.25, 1., k);
      float x = abs(vQ.y + n1 * .55), d = thin - x + n2 * .34 + n3 * .30 - .9 * smoothstep(.45, 1., k) * smoothstep(-.35, .5, n1 + n3 * .6);
      float core = smoothstep(.17, .34, d) * uDark, edge = smoothstep(.02, .13, d) * (1. - core), wisp = smoothstep(-.85, .05, d) * smoothstep(.10, .55, n2 * .8 + n3 * .8 + .45 * (d + .5)) * (1. - smoothstep(.0, .14, d));
      vec3 dark = vec3(.006, .003, .022) + uCol * .10 * smoothstep(.15, .7, n3 + n2 * .4); vec3 c = mix(uCol * .85 + ${FIOLET} * .30, uHot, edge * (.55 + .6 * smoothstep(-.2, .5, n3))); c = mix(c, dark, core * (1. - hot)); c = mix(c, uHot * 1.15, hot * smoothstep(.0, .2, d)); c = mix(c, ${FIOLET} * .8 + uCol * .25, wisp * (1. - edge));
      float a = max(max(smoothstep(.0, .06, d), 0.), wisp * .75) * (1. - smoothstep(.82, 1., k)); a = max(a, .34 * (1. - smoothstep(.2, 1.7, x)) * (1. - k) * uDark * step(.12, w) * (1. - a)); /* ciemna otoczka: piorun widać też na jasnym tle */ c = mix(vec3(.004, .0, .012), c, step(-.86, d) * max(smoothstep(-.86, -.4, d) , 0.)); vec4 o = vec4(c * a, a); o *= mix(1., oslona(vW), .5); ${OUT}`, { uL: num(life), uR: num(Math.random() * 40), uDark: num(dark), uA0: { value: V() } }), order);
  const a0 = a.clone(), at = V(); return G.fx.mesh(m, life + .05, (_, dt) => { const u = m.material.uniforms; u.uT.value += dt; if (live && dt) { live(at); u.uA0.value.subVectors(at, a0); } });
}

// ============================================================ pancerz z płyt
const PLATES = {};
/** Kula z n nieregularnych płyt o postrzępionych krawędziach i prawdziwej grubości. aC: środek płyty, aR: los (4). Promień 1. */
export function skorupa(n = 46, { detail = 18, deep = .24, seed = 5 } = {}) {
  const key = [n, detail, deep, seed].join(); if (PLATES[key]) return PLATES[key]; let s = seed * 7919; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, seeds = [], geo = new THREE.IcosahedronGeometry(1, detail), P = geo.attributes.position;
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, a = i * 2.39996 + (R() - .5) * 1.1, r = Math.sqrt(1 - y * y); seeds.push(V(Math.cos(a) * r, y, Math.sin(a) * r).add(V(R() - .5, R() - .5, R() - .5).multiplyScalar(.36)).normalize()); }
  const own = [], T = P.count / 3, tri = []; for (let t = 0; t < T; t++) { const v = [0, 1, 2].map((i) => V().fromBufferAttribute(P, t * 3 + i)), c = V().add(v[0]).add(v[1]).add(v[2]).normalize(); c.x += Math.sin(c.y * 23 + c.z * 17) * .045; c.y += Math.sin(c.z * 27 + c.x * 13) * .045; let b = 0, bd = -9; seeds.forEach((q, i) => { const d = q.dot(c); if (d > bd) { bd = d; b = i; } }); own.push(b); tri.push(v); }
  const edges = new Map(), key2 = (a, b) => { const f = (v) => `${Math.round(v.x * 5e3)},${Math.round(v.y * 5e3)},${Math.round(v.z * 5e3)}`, x = f(a), y = f(b); return x < y ? x + '|' + y : y + '|' + x; };
  tri.forEach((v, t) => { for (let i = 0; i < 3; i++) { const k = key2(v[i], v[(i + 1) % 3]); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(t); } });
  const L = seeds.map(() => [R(), R(), R(), R()]), pos = [], nor = [], cen = [], los = [], by = seeds.map(() => []);
  const bump = (v, o) => { const q = Math.sin(v.x * 9 + v.y * 7) * .012 + Math.sin(v.y * 19 - v.z * 15) * .010 + Math.sin(v.z * 31 + v.x * 27) * .006; return 1 + q + (L[o][0] - .5) * .075; };
  const put = (o, a, b, c, f) => { const nn = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize(); for (const v of [a, b, c]) { by[o].push(v.x, v.y, v.z, ...(f ? nn.toArray() : v.clone().normalize().lerp(nn, .55).normalize().toArray())); } };
  tri.forEach((v, t) => { const o = own[t], top = v.map((q) => q.clone().multiplyScalar(bump(q, o))), low = v.map((q) => q.clone().multiplyScalar(1 - deep * (.8 + .4 * Math.sin(q.x * 21 + q.y * 17 + q.z * 25) ** 2))); put(o, ...top, false); put(o, low[2], low[1], low[0], true); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (edges.get(key2(v[i], v[j])).some((x) => own[x] !== o)) { put(o, top[j], top[i], low[i], true); put(o, top[j], low[i], low[j], true); } } });
  const start = []; by.forEach((A, o) => { start.push(pos.length / 3); for (let i = 0; i < A.length; i += 6) { pos.push(A[i], A[i + 1], A[i + 2]); nor.push(A[i + 3], A[i + 4], A[i + 5]); cen.push(seeds[o].x, seeds[o].y, seeds[o].z); los.push(...L[o]); } }); start.push(pos.length / 3); geo.dispose();
  const g = attrs({ position: [pos, 3], normal: [nor, 3], aC: [cen, 3], aR: [los, 4] }); g.userData.keep = true; g.userData.start = start; g.userData.seeds = seeds; return PLATES[key] = g;
}
const BRYLY = {};
/** Pojedyncza bryła wyłamana ze skorupy (i: która), wyśrodkowana, wielkości około 1. */
export function bryla(i = 0) {
  if (BRYLY[i]) return BRYLY[i]; const S = skorupa(26, { detail: 11, deep: .42, seed: 9 }), { start, seeds } = S.userData, o = i % seeds.length, a = start[o], b = start[o + 1], c = seeds[o], P = [], N = [], C = [], R = [];
  for (let j = a; j < b; j++) { P.push(S.attributes.position.getX(j) - c.x * .8, S.attributes.position.getY(j) - c.y * .8, S.attributes.position.getZ(j) - c.z * .8); N.push(S.attributes.normal.getX(j), S.attributes.normal.getY(j), S.attributes.normal.getZ(j)); C.push(0, 0, 0); R.push(S.attributes.aR.getX(j), S.attributes.aR.getY(j), S.attributes.aR.getZ(j), S.attributes.aR.getW(j)); }
  const m = Math.max(...P.map(Math.abs)); const g = attrs({ position: [P.map((x) => x / m), 3], normal: [N, 3], aC: [C, 3], aR: [R, 4] }); g.userData.keep = true; return BRYLY[i] = g;
}
/** Kamień z żarem w szczelinach. Własne światło jak w grze (trzy stopnie), kreskowanie w cieniu, świecące pęknięcia. vert: dodatkowy ruch wierzchołka (zmienne p, n w świecie obiektu). */
export function zuzel(pal, { u = {}, head = '', vert = '', base = [.060, .046, .058], cell = 3.2, side = THREE.FrontSide } = {}) {
  const [c, h] = pal.map((q) => ({ value: V(...q) })); const m = ink(pal, `attribute vec4 aR; attribute vec3 aC; varying vec3 vO, vN, vW; varying vec4 vR; ${head} void main(){ vec3 p = position, n = normal; vO = position; vR = aR; ${vert} vec4 q = modelMatrix * vec4(p, 1.); vW = q.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * q; }`, WZORY + `
    uniform vec3 uBase; uniform float uCell, uCrack, uIn; varying vec3 vO, vN, vW; varying vec4 vR; void main(){ vec3 P = vO * uCell + vR.xyz * 7.; vec2 v = plyty(P + N(vO * 5.).rgr * .10); float n1 = N(vO * 6. + 3.).r, n2 = N(vO * 16.).g, n3 = N(vO * 37.).r, in1 = (1. - smoothstep(.70, .95, length(vO))) * uIn; /* in1: ścianki pęknięć, od spodu gorące */
      vec3 nr = normalize(vN + (N(vO * 11. + 9.).rgr * .55 + N(vO * 27.).grg * .35) * .9), L = normalize(vec3(.42, .80, .34)), e = normalize(cameraPosition - vW); float lit = max(dot(nr, L), 0.), t = lit > .62 ? 1. : lit > .28 ? .56 : .24, hatch = step(.35 + lit, .5 + .5 * sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * .85));
      vec3 c = uBase * (.7 + .9 * smoothstep(-.4, .6, n1) + .5 * n3) * t * 2.1 * (1. - .4 * hatch) + uCol * .035 * pow(clamp(1. - dot(vN, e), 0., 1.), 3.); c *= .55 + .45 * smoothstep(.0, .22, v.x);
      float w = uCrack * (.045 + .05 * vR.w) * (1. + n1 * .9), live = smoothstep(-.55, .10, N(vO * 2.6 + vR.x * 3. + 9.).r), cr = (1. - smoothstep(w * .5, w + .012, v.x + n2 * .035)) * live, gl = exp(-max(v.x - w, 0.) * 15.) * (.35 + .5 * n1) * live, pulse = .75 + .25 * sin(uT * 5. + vR.x * 9.);
      float ed = in1 * smoothstep(-.1, .55, n1 + n2 * .6 + in1 * .4); c += uCol * (gl * .55 + ed * .45) * uHeat * pulse; c = mix(c, mix(uCol * .75, uHot, smoothstep(.0, .55, n1 * .6 + n2 * .5 + .25)) * (.35 + .65 * uHeat) * pulse, max(cr, ed * smoothstep(.25, .9, n1 + n3)) * min(1., uHeat * 1.4)); gl_FragColor = vec4(c * uA, 1.); }`, { uBase: { value: V(...base) }, uCell: num(cell), uCrack: num(1), uIn: num(1), ...u });
  m.transparent = false; m.depthWrite = true; m.blending = THREE.NormalBlending; m.side = side; m.uniforms.uHeat.value = 1; return m;
}
/** Bryły lecą z podanych miejsc, odbijają się od posadzki, stygną i rozpadają. list: { p, v, s, i, life }. */
export function gruz(G, list, { pal = PAL.slonce, base, gravity = 24, heat = 1.3, spread = null } = {}) {
  for (const q of list) {
    const m = new THREE.Mesh(bryla(q.i ?? Math.random() * 26 | 0), zuzel(pal, { base, cell: 2.1, u: { uIn: num(.12) } })), ax = V().randomDirection(), v = q.v.clone(), life = q.life ?? rnd(.9, 1.6); m.position.copy(q.p); m.quaternion.setFromAxisAngle(ax, rnd(0, 6)); m.castShadow = q.s > .3; let spin = rnd(4, 11); const Q = new THREE.Quaternion(), sq = V(rnd(.75, 1.15), rnd(.75, 1.15), rnd(.75, 1.15) * (q.long ?? 1)).multiplyScalar(q.s); m.scale.copy(sq);
    G.fx.mesh(m, life, (k, dt) => { v.y -= gravity * dt; m.position.addScaledVector(v, dt); if (m.position.y < q.s * .4 && v.y < 0) { m.position.y = q.s * .4; v.y *= -.28; v.x *= .55; v.z *= .55; spin *= .45; } m.quaternion.premultiply(Q.setFromAxisAngle(ax, spin * dt)); const u = m.material.uniforms; u.uT.value += dt; u.uHeat.value = heat * .7 * (1 - k) ** 1.4; u.uCrack.value = .7 + k * 1.2; m.scale.copy(sq).multiplyScalar(1 - sm(k, .72, 1)); });
  }
}

/** Krater: posadzka zapada się i pęka na płyty, szczeliny żarzą się, stygną od brzegu i gasną. Brzeg jest poszarpany, więc nie wygląda jak znacznik ataku. */
export function krater(G, at, R, { pal = PAL.slonce, life = 2.4, cell = .75, heat = 1.3 } = {}) {
  const m = tarcza(ink(pal, `varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 q = modelMatrix * vec4(position, 1.); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`, WZORY + `uniform float uR, uL, uC, uH, uSd; varying vec2 vP; varying vec3 vW; void main(){ if (dot(vW.xz, vW.xz) > 905.) discard; float r = length(vP) / uR, a = atan(vP.y, vP.x), k = uT / uL, grow = 1. - exp(-uT * 26.); vec3 P = vec3(vP * uC, uSd); float n1 = N(vec3(vP * .55, uSd)).r, n2 = N(vec3(vP * 1.7, uSd + uT * .5)).g, n3 = N(vec3(vP * 4.4, uT * 1.1)).r; vec2 v = plyty(P + vec3(n2, n1, 0.) * .22);
      float edge = .80 + n1 * .24 + .12 * (v.y - .5) + .17 * jl(a * 4.5 + 9., uSd), in1 = smoothstep(edge * grow + .02, edge * grow - .10, r), cool = clamp(k * 1.25 - .38 + r * .42, 0., 1.), w = (.07 + .10 * (1. - r)) * (1. - .85 * cool) * smoothstep(-.45, .3, n1 + n2 * .5) , cr = 1. - smoothstep(w * .45, w + .03, v.x + n3 * .05), gl = exp(-max(v.x - w, 0.) * 9.), core = exp(-r * r * 9.) * (1. - cool);
      float ray = abs(jl(a * 5.1, uSd + 3.)) , out1 = smoothstep(1.35, .7, r) * (1. - smoothstep(.015, .05, abs(fract(a * 1.432 + jl(r * 5., uSd) * .22) - .5) * r)) * step(r, 1.25 * grow) * step(edge, r);
      vec3 rock = vec3(.020, .013, .022) * (.6 + 1.1 * v.y + n3 * .6), c = rock + uCol * gl * .30 * uH * (1. - cool); float hot = cr * (1. - cool) + core * smoothstep(-.1, .5, n2 + n3 * .6); c = mix(c, mix(uCol * .8, uHot, smoothstep(.45, 1.3, (1. - cool) * (1.1 - r) + n2 * .5)) * uH, clamp(hot, 0., 1.)); float al = in1 * .94; c = mix(c, uCol * (1. - cool), out1); al = max(al, out1 * (1. - cool)); al *= 1. - smoothstep(.72 + .2 * n1, 1., k); if (al < .01) discard; gl_FragColor = vec4(c * al, al); }`, { uR: num(R), uL: num(life), uC: num(cell), uH: num(heat), uSd: num(Math.random() * 30) }), R * 2.8, R * 2.8, -1);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(0, 6); m.position.set(at.x, .07, at.z); return G.fx.mesh(m, life, (_, dt) => { m.material.uniforms.uT.value += dt; });
}
/** Języki ognia wypchnięte od środka na wszystkie strony, tuż nad posadzką. */
export function wypchniete(G, at, R, { n = 30, H = 2.4, pal, life = .55, y = .05 } = {}) {
  const L = []; for (let i = 0; i < n; i++) { const a = (i + rnd(-.4, .4)) / n * TAU, d = V(Math.cos(a), 0, Math.sin(a)), r = R * rnd(.35, .85); L.push({ p: V(at.x, y, at.z).addScaledVector(d, r), o: d.clone().multiplyScalar(R * .15), d: d.clone().multiplyScalar(rnd(.5, 1.1)).add(V(0, rnd(.5, 1.1), 0)).normalize(), h: H * rnd(.45, 1.25), w: H * rnd(.09, .15), lag: r / R * .06, life: life * rnd(.6, 1.1), lean: d.clone().multiplyScalar(.35).add(V(0, .25, 0)) }); }
  return jezyki(G, L, { pal, rate: 20 });
}
