import * as THREE from 'three';
import { malowana } from './podloga.js?v=5c2f010f';
import { toon } from './toon.js?v=5c2f010f';
import { play } from './audio.js?v=5c2f010f';
import { lane } from './fx.js?v=5c2f010f';

/**
 * PLAC KAŹNI: arena Bezcielesnego. Siedem gilotyn przed wielkim księżycem, dookoła tłum bezgłowych posągów.
 * Faza I: ostrza wiszą. Faza II: czerń wychodzi z areny na plac i wspina się po gilotynach i posągach, a ostrza spadają jedno po drugim, im mniej życia ma boss.
 * Faza III: robi się noc, tłum jest już cały jego, dwie gilotyny się walą.
 * Cały wygląd goni za G.arena.phase, więc przejścia są płynne w obie strony; snap() ustawia wszystko od razu (nowa walka).
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, { clamp, lerp } = THREE.MathUtils, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647; let R = rand(11); const ri = (a, b) => a + R() * (b - a);
/** Wspólne dla wszystkich materiałów: czas, noc (0..1), mrok super ataku (0..1), jak daleko rozlała się czerń (0..2). */
const T = { value: 0 }, N = { value: 0 }, D = { value: 0 }, C = { value: 0 };

// ---------------------------------------------------------------- bryły
/** Rozpina powierzchnię na przekrojach. col(i, j): kolor pola; hole(i, j): brak pola. */
function loft(S, { closed = true, col = null, hole = null } = {}) {
  const n = S[0].length, pos = S.flatMap((s) => s.flatMap((p) => [p.x, p.y, p.z])), uv = S.flatMap((s, i) => s.flatMap((_, j) => [i / (S.length - 1), j / n])), idx = [], cc = [];
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { if (hole?.(i, j)) continue; const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); if (col) { const c = new THREE.Color(col(i, j)); for (let k = 0; k < 6; k++) cc.push(c.r, c.g, c.b); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (col) { g = g.toNonIndexed(); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); } return g;
}
/** Rura wzdłuż krzywej; r(t) promień, spł: spłaszczenie w poprzek. */
function rura(pts, r, seg = 24, k = 8, { col = null, sq = 1, up = null } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p)))), f = c.computeFrenetFrames(seg), S = [], rr = typeof r === 'number' ? () => r : r;
  for (let i = 0; i <= seg; i++) { const t = i / seg, o = c.getPointAt(t); let N = f.normals[i], B = f.binormals[i]; if (up) { B = up.clone().cross(f.tangents[i]).normalize(); N = f.tangents[i].clone().cross(B); } S.push(Array.from({ length: k }, (_, j) => o.clone().addScaledVector(N, Math.cos(j / k * TAU) * rr(t)).addScaledVector(B, Math.sin(j / k * TAU) * rr(t) * sq))); }
  const kap = (i, o) => { const s = S[i], m = s.reduce((a, q) => a.add(q), V(0, 0, 0)).multiplyScalar(1 / k).addScaledVector(f.tangents[i], o * rr(i / seg) * .35); return s.map(() => m.clone()); }; const S2 = [kap(0, -1), ...S, kap(seg, 1)];
  return loft(S2, { col });
}
const tocz = (pr, k = 16) => new THREE.LatheGeometry(pr.map(([y, r]) => new THREE.Vector2(Math.max(r, .001), y)), k);
const kloc = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const mx = (p, r = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(p.isVector3 ? p : V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));

/** Skleja bryły w jedną siatkę z kolorem w wierzchołkach: cała grupa to jedno rysowanie. */
class Bryla {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  add(g, color = 0xffffff, m = null) {
    if (g.index) g = g.toNonIndexed(); else g = g.clone(); if (m) g.applyMatrix4(m); const c = new THREE.Color(color), own = g.attributes.color, q = g.attributes.position.count;
    this.p.push(g.attributes.position.array); this.n.push(g.attributes.normal.array); this.u.push(g.attributes.uv?.array ?? new Float32Array(q * 2));
    this.c.push(own ? own.array : new Float32Array(q * 3).map((_, i) => [c.r, c.g, c.b][i % 3])); return this;
  }
  geo() { const g = new THREE.BufferGeometry(), J = (l) => { const o = new Float32Array(l.reduce((a, b) => a + b.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; }; g.setAttribute('position', new THREE.BufferAttribute(J(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(J(this.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(J(this.c), 3)); g.setAttribute('uv', new THREE.BufferAttribute(J(this.u), 2)); return g; }
  mesh(mat, list = null) { const g = this.geo(); if (!list) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; } const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; return m; }
}

// ---------------------------------------------------------------- materiały
/** Kamień i żelazo z kreskowaniem z gry. czern: [wysokość jego czerni, jak bardzo jest nierówna, siła białego obrysu]. */
function mat({ tusz = 1, metal = 0, dol = [.02, .022, .026], brzeg = [.34, .36, .38], noca = brzeg, ciemno = .75, czern = { value: V(-40, 0, 1) } } = {}) {
  const m = toon({ color: 0xffffff, vertexColors: true, hatch: true, side: THREE.DoubleSide }), base = m.onBeforeCompile, f = (a) => `vec3(${a.map((x) => x.toFixed(3)).join()})`;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { uT: T, uN: N, uK: czern });
    s.vertexShader = `varying vec3 vW; varying vec2 vQ;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz; vQ = uv;`)}`;
    s.fragmentShader = `uniform float uT, uN; uniform vec3 uK; varying vec3 vW; varying vec2 vQ;
      float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ${s.fragmentShader.replace('#include <opaque_fragment>', `
      ${tusz ? `{ vec3 q = vW * vec3(.34, .16, .34) * ${tusz.toFixed(2)}; float a = nn(q), c = abs(nn(q * 2.3 + 5.) - .5); float l = 1. - smoothstep(.012, .03, c); outgoingLight *= 1. - .42 * l * smoothstep(.5, .56, a); outgoingLight *= mix(.78, 1.08, smoothstep(.38, .4, nn(q * 1.7 + 11.))); }` : ''}
      ${metal ? `{ float q = normalize(normal).x; float k = smoothstep(-.62, -.55, q) * (1. - smoothstep(-.34, -.28, q)) * .85 + smoothstep(.5, .54, q) * (1. - smoothstep(.62, .66, q)) * .4 - smoothstep(-.15, -.05, q) * (1. - smoothstep(.3, .4, q)) * .22 - smoothstep(.72, .8, abs(q)) * .42; outgoingLight *= 1. + k; }` : ''}
      outgoingLight += diffuseColor.rgb * ${f(dol)} * 3. * (1. - smoothstep(0., 34., vW.y));
      float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.);
      outgoingLight += mix(${f(brzeg)}, ${f(noca)}, uN) * smoothstep(.35, .6, rim);
      outgoingLight *= mix(1., ${ciemno.toFixed(2)}, smoothstep(45., 130., vW.y));
      { float R = length(vW.xz), z = nn(vec3(vW.xz * .55, 0.) + vec3(0., 0., vW.y * .16 - uT * .35)); float lvl = uK.x + uK.y * (nn(vec3(vW.xz * .045, 3.)) - .5) * 2. + 3.2 * (z - .5) + 1.6 * (nn(vW * 1.7) - .5) - 60. * step(R, 39.);
        float d = lvl - vW.y, far = exp(-max(0., length(vViewPosition) - 40.) * .012); float obrys = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);
        vec3 cz = vec3(.004) + vec3(.80, .86, .92) * uK.z * far * (smoothstep(.40 + .28 * z, .60 + .28 * z, obrys) + .10 * smoothstep(.016, 0., abs(nn(vec3(vW.xz * .8, vW.y * .07 - uT * .12)) - .5)));
        outgoingLight = mix(outgoingLight, cz, smoothstep(-.05, .05, d)); outgoingLight = mix(outgoingLight, vec3(1.05, 1.12, 1.2), (1. - smoothstep(0., .25 + .55 * z, abs(d))) * step(-30., uK.x) * (.35 + .65 * far)); }
      #include <opaque_fragment>`)}`;
  };
  const k = JSON.stringify([dol, brzeg, noca, ciemno, tusz, metal]); m.customProgramCacheKey = () => 'plac' + k; return m;
}
const swieci = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
const cieniuj = (body, { u = {}, add = false, side = THREE.DoubleSide, write = false, transparent = true } = {}) => new THREE.ShaderMaterial({ transparent, depthWrite: write, side, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uT: T, ...u },
  vertexShader: `varying vec2 vU; varying vec3 vW, vN, vV; void main(){ vU = uv; vec4 p = vec4(position, 1.); vec3 n = normal;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
    #endif
    vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vV = normalize(cameraPosition - vW); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uT; ${Object.entries(u).map(([k, v]) => `uniform ${v.value?.isTexture ? 'sampler2D' : typeof v.value === 'number' ? 'float' : 'vec3'} ${k};`).join('')} varying vec2 vU; varying vec3 vW, vN, vV;
    float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ return n2(p)*.55+n2(p*2.1+3.)*.28+n2(p*4.3+7.)*.17; } vec3 krew(vec3 c, float k){ return mix(c, vec3(.95,.07,.10) * dot(c, vec3(.6,.5,.4)) * .9, k); } void main(){ ${body} }` });

function lancuch(L, a, b, sag = 0, s = 1) { const n = Math.max(2, Math.round((a.distanceTo(b) + sag) / (1.7 * s))), P = (t) => a.clone().lerp(b, t).add(V(0, -sag * 4 * t * (1 - t), 0)); for (let i = 0; i < n; i++) { const p = P(i / n), q = P((i + 1) / n), d = q.clone().sub(p).normalize(); L.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i % 2 * Math.PI / 2)), V(s, s, s))); } }
const pol = (a, r, y = 0) => V(Math.sin(a) * r, y, Math.cos(a) * r);
/** Macierz na okręgu, przodem do środka sceny. */
const kol = (a, r, y = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(pol(a, r, y), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a + Math.PI, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz))), typeof s === 'number' ? V(s, s, s) : V(...s));
const pas = (r0, r1, y0, y1, k = 96) => tocz([[y0, r0], [y1, r0], [y1, r1], [y0, r1], [y0, r0]], k);
/** Bezgłowy posąg w płaszczu: tłum, który przyszedł patrzeć. */
function posag(k) {
  R = rand(60 + k * 11); const b = new Bryla(), n = 20, fa = Array.from({ length: n }, () => ri(.82, 1.12)), pr = [[0, 2.5, 2.2], [.6, 2.4, 2.1], [4, 1.9, 1.6], [7, 1.55, 1.2], [8.6, 1.75, 1.15], [9.7, 1.95, 1.05], [10.4, 1.5, .85], [10.8, .62, .6], [11.7, .52, .52]]; b.add(kloc(5.6, 1, 5.2), 0x6e727a, mx([0, -.4, 0])); b.add(loft(pr.map(([y, x, z], i) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU, q = lerp(1, fa[j], clamp((9 - y) / 6, 0, 1)); return V(Math.cos(a) * x * q, y, Math.sin(a) * z * q); }))), 0xa3a7ae); b.add(new THREE.CylinderGeometry(.5, .52, .12, 10), 0x2a2c33, mx([0, 11.72, 0], [.16, 0, .1]));
  for (const s of [-1, 1]) { const p = [[s * 1.75, 9.4, 0], [s * (2.0 + .2 * k), 6.6, .4], [s * (k === 1 ? 1.1 : .35), k === 2 ? 7.4 : 5.6, 1.7]]; b.add(rura(p, (t) => .62 - .22 * t, 9, 7), 0x959aa3); } if (k === 1) b.add(tocz([[0, .5], [.5, .8], [1.3, .85], [2, .6], [2.3, .1]], 9), 0xb4b8be, mx([0, 5.2, 2.0])); // ten trzyma własną głowę
  if (k === 2) b.add(rura([V(0, -.2, 2.2), V(0, 7, 2.0), V(0, 13.6, 1.8)], .2, 4, 5), 0x4a4d56); return b;
}

// ---------------------------------------------------------------- gilotyny
const KS = { x: 8, y: 74, z: -230, r: 100 }, KAM = { k: 0x72767e, j: 0x8e9299, d: 0x33333b, z: 0x17181d };
const GORA = 40, DOL = 13.5, PEK = 24, WALA = [1, 5]; // ostrze w górze i na dole; na jakiej wysokości i które gilotyny się łamią
/** Kolejność spadania: środkowa, na tle księżyca, na samym końcu. */
const KOLEJ = [3, 5, 1, 4, 6, 2, 0];
const miejsce = (i) => kol(Math.PI + i / 7 * TAU, 47, 0);
/** Podest i słupy w siatce b; część nad pęknięciem trafia do osobnej siatki g, która potem się wali. */
function gilotyna(b, g, i) {
  const M = miejsce(i), H = 47, w = 9.2, I = new THREE.Matrix4(), W_ = new THREE.Matrix4().makeTranslation(0, -PEK, 0), A = (q, c, m = I) => b.add(q, c, M.clone().multiply(m)), U = g ? (q, c, m = I) => g.add(q, c, W_.clone().multiply(m)) : A;
  for (let k = 0; k < 4; k++) A(kloc(30 - k * 3.2, 1.3, 15 - k * 2.4), k % 2 ? KAM.k : KAM.j, mx([0, .3 + k * 1.3, 0]));
  for (const s of [-1, 1]) {
    const cut = g ? PEK : 5 + H, box = (F, x, d, y0, y1, c, X) => { if (y1 > y0) F(kloc(x, y1 - y0, d), c, mx([X, (y0 + y1) / 2, 0])); };
    box(A, 2.8, 2.8, 5, cut, KAM.d, s * w); box(A, .8, 3.4, 5, cut, KAM.z, s * (w - 1.5));
    if (g) { box(U, 2.8, 2.8, PEK, 5 + H, KAM.d, s * w); box(U, .8, 3.4, PEK, 5 + H, KAM.z, s * (w - 1.5)); for (let k = 0; k < 5; k++) { const a = k * 1.3 + s, h = 1.5 + (k * 7 % 4) * .8; A(new THREE.ConeGeometry(.55, h, 4), KAM.d, mx([s * w + Math.cos(a) * .8, PEK + h / 2 - .2, Math.sin(a) * .8])); } } // drzazgi zostają na kikucie
    for (let k = 0; k < 6; k++) { const y = 9 + k * 7.6; (y > cut ? U : A)(kloc(3.5, .9, 3.5), KAM.z, mx([s * w, y, 0])); }
    A(rura([V(s * w, 23, 0), V(s * (w + 3.4), 14, 0), V(s * (w + 6.5), 4, 0)], 1.0, 8, 4), KAM.d); U(new THREE.ConeGeometry(1.7, 8, 4), KAM.z, mx([s * w, 5 + H + 8, 0], [0, .785, 0]));
  }
  U(kloc(26, 4.2, 4.2), KAM.d, mx([0, 5 + H + 1.8, 0])); U(kloc(27.5, 1.1, 5), KAM.z, mx([0, 5 + H + 4.2, 0])); for (let k = -3; k <= 3; k++) U(new THREE.ConeGeometry(.7, 3.6 - Math.abs(k) * .4, 4), KAM.z, mx([k * 2.6, 5 + H + 6.3, 0], [0, .785, 0]));
  for (const y of [7.4, 10.4]) A(kloc(16, 2.6, 1.6), KAM.d, mx([0, y, 0])); // jarzmo
  for (const q of [-1, 1]) for (let k = 0; k < 5; k++) A(kloc(6, .5, .22), KAM.z, mx([q * 14.6, 6 + k * 1.1, -4]));
}
/** Skośne ostrze: stal z obciążnikiem i osobno świecąca krawędź. */
function ostrze() {
  const s = new THREE.Shape(), e = new THREE.Shape(); s.moveTo(-7.6, 5.5); s.lineTo(7.6, 5.5); s.lineTo(7.6, 1.2); s.lineTo(-7.6, -5.6); s.closePath(); e.moveTo(7.6, 1.2); e.lineTo(-7.6, -5.6); e.lineTo(-7.6, -5.05); e.lineTo(7.6, 1.68); e.closePath();
  return [new Bryla().add(new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: false }), 0x9aa2ac, mx([0, 0, -.45])).add(kloc(16.4, 2.2, 2.4), KAM.z, mx([0, 6.3, 0])), new Bryla().add(new THREE.ExtrudeGeometry(e, { depth: 1.2, bevelEnabled: false }), 0xffffff, mx([0, 0, -.6]))];
}

// ---------------------------------------------------------------- posadzka, plac, niebo
/** Posadzka areny: kamienne płyty i siedem rowków, po jednym do każdej gilotyny. */
const posadzka = () => { R = rand(1149536378); return malowana('plac'); }; // rysunek w malowanie_plac.js; liczby losowe idą dalej od tego samego miejsca, więc arena wygląda tak jak wtedy, gdy malowała ją ta funkcja
const v3 = (l) => `vec3(${l.map((x) => x.toFixed(3)).join()})`, noc = (a, b) => `mix(${v3(a)}, ${v3(b)}, uN)`;
/** Bruk za areną: odbija księżyc, a w fazie II wylewa się na niego czerń w długich językach. */
const bruk = () => cieniuj(`float r = length(vW.xz), a = atan(vW.x, vW.z); float ro = floor(r / 4.2), n = floor(ro * 4.2 * 6.28 / 6.); float s = a / 6.2832 * n + mod(ro, 2.) * .5; float g = min(min(fract(r / 4.2), 1. - fract(r / 4.2)) * 4.2, min(fract(s), 1. - fract(s)) * 6.); float id = h2(vec2(ro, floor(s)));
  vec3 mgla = ${noc([.070, .076, .088], [.020, .022, .030])}; vec3 c = ${noc([.15, .16, .175], [.055, .06, .075])} * (.72 + .4 * id) * (.85 + .3 * step(.5, fb(vW.xz * .3))); c *= .42 + .58 * smoothstep(.06, .16, g + smoothstep(60., 160., r)); vec3 h = normalize(normalize(vec3(6., 62., -230.) - vW) + vV); float bl = pow(max(h.y, 0.), 90.); c += ${noc([.55, .58, .56], [.2, .22, .26])} * bl * (.5 + .5 * id);
  vec2 q = vec2(cos(a), sin(a)); float z = n2(vW.xz * .5 + uT * .25); float front = 36. + 95. * uC * (.25 + 1.1 * fb(q * 5. + 3.)) + 6. * (fb(vW.xz * .22) - .5) + 1.6 * (z - .5); float d = front - r; float na = step(.004, uC); c = mix(c, vec3(.004) + ${noc([.55, .58, .56], [.2, .22, .26])} * bl * .35, smoothstep(-.1, .1, d) * na); c = mix(c, vec3(.95, 1.02, 1.1) * (1. - .75 * smoothstep(60., 150., r)), (1. - smoothstep(0., .25 + .6 * z, abs(d))) * na);
  float far = 1. - exp(-pow(length(cameraPosition - vW) * .0052, 1.6)); c = mix(c, mgla, far); gl_FragColor = vec4(krew(c, uD), 1.);`, { transparent: false, write: true, u: { uN: N, uD: D, uC: C } });
/** Księżyc: zawsze cały, w każdej fazie taki sam. uM: jak mocno świeci. */
const ksiezyc = (u) => { const m = new THREE.Mesh(new THREE.CircleGeometry(KS.r * 1.9, 96), cieniuj(`vec2 p = (vU - .5) * 3.8; float l = length(p); float q = fb(p * 2.6 + 3.), k = fb(p * 7. + 11.); vec3 c = mix(vec3(1.04, 1.05, 1.0), vec3(.70, .73, .73), smoothstep(.50, .53, q)); c = mix(c, vec3(.55, .58, .60), smoothstep(.60, .62, q) * .8); c *= .92 + .12 * step(.5, k);
  for (int i = 0; i < 9; i++) { vec2 o = vec2(h2(vec2(float(i), 1.)), h2(vec2(float(i), 2.))) * 1.5 - .75; float r = .03 + .11 * h2(vec2(float(i), 3.)), d = length(p - o); c *= 1. - .17 * smoothstep(r, r * .93, d); c += .14 * smoothstep(.018, 0., abs(d - r)) * step(o.x, p.x); }
  c *= uM; float in_ = 1. - smoothstep(.995, 1.003, l); float g = (exp(-(l - 1.) * 5.5) * .30 + exp(-(l - 1.) * 1.8) * .12) * smoothstep(1.9, 1.3, l) * uM; gl_FragColor = vec4(krew(mix(vec3(.75, .80, .84), c, in_), uD), max(in_, g * step(1., l)));`, { u: { ...u, uD: D } })); m.renderOrder = -3; m.frustumCulled = false; return m; };
const niebo = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 24), cieniuj(`vec3 d = normalize(vW - cameraPosition); float a = atan(d.x, -d.z), k = d.y + .05 * (fb(vec2(a * 5., d.y * 9.)) - .5); vec3 col = mix(${noc([.075, .082, .094], [.020, .022, .030])}, ${noc([.040, .044, .054], [.012, .013, .020])}, smoothstep(-.04, .22, k)); col = mix(col, vec3(.010, .011, .017), smoothstep(.2, .75, k)); float L = max(col.b, .001); col *= mix(1., (floor(L * 90. + .5) / 90.) / L, .3); gl_FragColor = vec4(krew(col, uD), 1.);`, { side: THREE.BackSide, transparent: false, u: { uN: N, uD: D } })); m.renderOrder = -5; m.frustumCulled = false; return m; };
/** Umarłe miasto za placem: domy z dachami i wieże w trzech pierścieniach. Dalsze toną w mgle, każdy stoi w niej do połowy, a księżyc kładzie światło na ścianach i dachach, więc także z góry widać bryły. */
function miasto() {
  const h = new Bryla(); R = rand(8);
  [[148, 50, 6, 13], [180, 58, 9, 19], [212, 64, 12, 26]].forEach(([r, n, a0, a1]) => {
    for (let i = 0; i < n; i++) {
      const a = (i + ri(-.3, .3)) / n * TAU, p = pol(a, r + ri(-9, 9)), k = Math.abs(p.x - 8) < 75 && p.z < 0 ? .62 : 1, w = ri(9, 17), d = ri(9, 16), H = ri(a0, a1) * k, o = a + ri(-.35, .35), M = mx([p.x, -1.6, p.z], [0, o, 0]), daj = (g, x, y, z) => h.add(g.translate(x, y, z), 0, M), dach = (W, D, y, x = 0, z = 0) => { const e = ri(.45, .8) * W, s = new THREE.Shape([new THREE.Vector2(-W * .56, 0), new THREE.Vector2(0, e), new THREE.Vector2(W * .56, 0)]); daj(new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false }), x, y, z - D / 2); };
      daj(kloc(w, H, d), 0, H / 2, 0); dach(w, d * 1.06, H); if (R() < .6) daj(kloc(1.3, 5, 1.3), w * .26, H + w * .25 + 1, d * ri(-.3, .3)); // komin
      if (R() < .55) { const W = w * ri(.5, .75), G = H * ri(.5, .8); daj(kloc(W, G, d * .8), (w + W) * .5 - .5, G / 2, d * .1); dach(W, d * .84, G, (w + W) * .5 - .5, d * .1); }
      if (R() < .16) { const W = ri(5, 7), G = H + ri(5, 11) * k; daj(kloc(W, G, W), -w * .5, G / 2, 0); daj(kloc(W * 1.2, 1, W * 1.2), -w * .5, G, 0); daj(new THREE.ConeGeometry(W * .74, G * .5, 4).rotateY(Math.PI / 4), -w * .5, G * 1.25 + .4, 0); } // wieża kościoła
    }
  });
  return h.mesh(cieniuj(`vec3 mgla = ${noc([.070, .076, .088], [.020, .022, .030])}; vec3 L = normalize(vec3(8., 74., -230.) - vW), n = normalize(vN); float s = dot(n, L); vec3 c = ${noc([.016, .018, .023], [.006, .007, .010])}; c += ${noc([.085, .092, .102], [.050, .056, .068])} * smoothstep(.12, .16, s) + ${noc([.07, .076, .08], [.05, .055, .062])} * smoothstep(.55, .6, s); c *= .8 + .4 * step(.5, n2(vec2(dot(vW.xz, vec2(-n.z, n.x)) * .22, vW.y * .35)));
    float d = length(cameraPosition - vW), dal = 1. - exp(-pow(d * .0047, 2.2)), dol = exp(-max(vW.y + 1.6, 0.) * .13) * .85; c = mix(c, mgla, max(dal * .88, dol)); gl_FragColor = vec4(krew(c, uD), 1.);`, { transparent: false, write: true, side: THREE.FrontSide, u: { uN: N, uD: D } }));
}
/** Teatr cieni nad placem: trzy warstwy mgieł w różnej odległości, z których wystaje księżyc. uE: zaćmienie (gasi światło na mgle), uB: fioletowa korona, która ją zapala. */
function mgly() {
  const u = { uE: { value: 0 }, uB: { value: 0 } }, m = [[-206, 14, 0], [-150, 22, 1], [-92, 30, 2]].map(([z, top, i]) => { const w = { uTop: { value: top }, uS: { value: i * 17.3 } }, q = new THREE.Mesh(new THREE.PlaneGeometry(760, 210), cieniuj(`vec2 p = vec2(vW.x * .013 + uS + uT * (.010 + .004 * uS / 17.), vW.y * .030); float f = fb(p + .5 * vec2(fb(p * 1.7 + uT * .02), 0.)), g = fb(p * 2.7 + 5. - uT * .015); float k = 1. - abs(2. * fb(p * 1.9 + 9. + uT * .006) - 1.), y = vW.y - uTop - 44. * (f - .5) - 26. * (k - .72) - 7. * (g - .5), a = smoothstep(5., -26., y); float bok = exp(-pow((vW.x - 4.) / 120., 2.)), brzeg = .55 * smoothstep(-30., 2., y) + .25 * smoothstep(-13., -10., y) + .20 * smoothstep(-5., -3.5, y);
    vec3 c = vec3(.012, .013, .019) + vec3(.30, .32, .35) * bok * (.18 + .82 * brzeg) * (.55 + .6 * g) * (1. - uE) * (1. - .22 * uS / 17.) + vec3(.34, .12, .95) * bok * (.2 + .8 * brzeg) * uB * (.6 + .6 * g); gl_FragColor = vec4(c, a * .94);`, { u: { ...u, ...w } })); q.position.set(0, -40, z); q.renderOrder = -.9 + i * .1; q.frustumCulled = false; q.visible = false; return q; });
  return { m, daj(e, b) { u.uE.value = e; u.uB.value = b; } };
}
/** Snopy księżycowego światła między gilotynami; nocą gasną. */
function smugi() {
  const b = new Bryla(); for (const [p, q, r0, r1] of [[V(-22, 60, -70), V(-14, -1, 24), 6, 9], [V(20, 66, -70), V(17, -1, 26), 5, 8], [V(2, 70, -80), V(2, -1, 20), 7, 10]]) { const d = q.clone().sub(p).normalize(), n = d.clone().cross(V(0, 1, 0)).normalize(), m = d.clone().cross(n); b.add(loft([0, .5, 1].map((t) => Array.from({ length: 12 }, (_, j) => p.clone().lerp(q, t).addScaledVector(n, Math.cos(j / 12 * TAU) * lerp(r0, r1, t)).addScaledVector(m, Math.sin(j / 12 * TAU) * lerp(r0, r1, t)))))); }
  const o = b.mesh(cieniuj('float e = pow(abs(dot(normalize(vN), vV)), 1.8); gl_FragColor = vec4(vec3(.70, .78, .84) * e * .09 * (1. - uN) * smoothstep(0., .12, vU.x) * (1. - smoothstep(.55, 1., vU.x)), 1.);', { add: true, u: { uN: N } })); o.renderOrder = 6; return o;
}
/** Pył w powietrzu: wolno opada i krąży. */
function pyl() {
  R = rand(4); const g = new THREE.BufferGeometry(), L = Array.from({ length: 420 }, () => [ri(-60, 60), ri(0, 44), ri(-60, 60)]); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flat(), 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: T, uH: { value: 900 } }, vertexShader: 'uniform float uT, uH; void main(){ vec3 p = position; float i = p.x * 3.1 + p.z; p.y = .4 + mod(p.y - uT * (.25 + .2 * fract(i)), 44.); p.x += sin(uT * .3 + i) * 1.4; p.z += cos(uT * .23 + i * 1.7) * 1.4; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(6., uH * .11 / -v.z); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.85, .9, .95, .45); }' })); m.frustumCulled = false; return m;
}

const SCHRON = 4.3; // połowa szerokości cienia, w którym można się schować przed spojrzeniem księżyca
const BLASK = .92, ZIMNY = v3([.72, .98, 1.25]);
/** Promień z księżyca: słup światła między dwoma dowolnymi punktami, blask u źródła i żar na posadzce. Zbudowany raz, potem tylko się przesuwa. */
class Snop {
  constructor(g) {
    const u = this.u = { uP: { value: V() }, uQ: { value: V() }, uS: { value: 1 }, uA: { value: 0 } }, k = 32, S = [0, .15, .4, .7, .9, 1].map((t) => Array.from({ length: k }, (_, j) => V(Math.cos(j / k * TAU), Math.sin(j / k * TAU), t))), geo = loft(S);
    const slup = (r0, r1, body, add) => { const m = new THREE.Mesh(geo, cieniuj(body, { add, side: THREE.FrontSide, u })); m.material.vertexShader = `uniform vec3 uP, uQ; uniform float uS; varying vec2 vU; varying vec3 vW, vN, vV; void main(){ vec3 d = normalize(uQ - uP), o = vec3(position.x, 0., position.y); vU = vec2(position.z, uv.y); vW = mix(uP, uQ, position.z) + o * uS * mix(${r0.toFixed(2)}, ${r1.toFixed(2)}, position.z); vN = normalize(o - d * dot(o, d)); vV = normalize(cameraPosition - vW); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`; m.frustumCulled = false; return m; };
    this.o = new THREE.Group(); const rdzen = slup(1.1, .86, `float e = abs(dot(normalize(vN), vV)); float s = n2(vec2(vU.y * 16., vU.x * 14. - uT * 9.)); float a = smoothstep(.10 + .22 * s, .40 + .16 * s, e); gl_FragColor = vec4(mix(${ZIMNY} * 1.3, vec3(2.1), smoothstep(.3, .9, e)), a * uA * (.12 + .88 * smoothstep(5., 15., length(cameraPosition - vW))));`, false), plaszcz = slup(1.7, 1.7, `float e = pow(abs(dot(normalize(vN), vV)), 2.); float s = smoothstep(.45, .8, n2(vec2(vU.y * 26., vU.x * 20. - uT * 11.))); gl_FragColor = vec4(${ZIMNY} * e * (.22 + .7 * s) * uA * (.1 + .9 * smoothstep(5., 15., length(cameraPosition - vW))), 1.);`, true); rdzen.renderOrder = 7; plaszcz.renderOrder = 8;
    this.zar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), cieniuj(`if (dot(vW.xz, vW.xz) > 1000.) discard; vec2 p = (vU - .5) * 10.; float l = length(p), a = atan(p.y, p.x); float ra = smoothstep(.55, .9, n2(vec2(a * 7. + 30., uT * 9.))) * smoothstep(5., 1., l); float ring = smoothstep(.22, 0., abs(l - 2.3 + (n2(vec2(a * 4. + 9., uT * 6.)) - .5) * .9)); gl_FragColor = vec4(${ZIMNY} * (exp(-l * l * .8) * 1.1 + exp(-l * 1.3) * .22 + ra * .35 + ring * .55) * smoothstep(5., 4., l) * uA * (.25 + .75 * smoothstep(5., 14., length(cameraPosition - vW))), 1.);`, { add: true, u })); this.zar.renderOrder = 5;
    this.blysk = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), cieniuj(`vec2 p = (vU - .5) * 2.; float l = length(p), a = atan(p.y, p.x); float ra = smoothstep(.5, .85, n2(vec2(a * 5.1 + 20., uT * 2.))) * .6 + .5; gl_FragColor = vec4(${ZIMNY} * (exp(-l * l * 40.) * 2. + exp(-l * 5.5) * ra) * smoothstep(1., .6, l) * uA, 1.);`, { add: true, u })); this.blysk.renderOrder = 6;
    const wir = slup(2.5, 2.7, `float a = vU.y * 6.2832, h = vU.x * 46. - uT * 26.; float k = abs(sin(a * 1.5 + h)), px = fwidth(a * 1.5 + h); float l = smoothstep(.10 + px, .0, k) + .5 * smoothstep(.06 + px, .0, abs(sin(a * 2. - h * .6))); gl_FragColor = vec4(${ZIMNY} * 1.5 * l * (.35 + .65 * n2(vec2(a * 3., h * .6))) * uA * uA * (.05 + .95 * smoothstep(7., 17., length(cameraPosition - vW))), 1.);`, true); wir.renderOrder = 9;
    this.smuga = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cieniuj(`vec2 p = (vU - .5) * 2.; float l = exp(-abs(p.y) * 26.) * exp(-abs(p.x) * 3.2) * .8 + exp(-dot(p * vec2(1., 2.4), p * vec2(1., 2.4)) * 22.) * .3; gl_FragColor = vec4(${ZIMNY} * l * smoothstep(1., .7, abs(p.x)) * uA * (.2 + .8 * smoothstep(8., 18., length(cameraPosition - uQ))), 1.);`, { add: true, u })); this.smuga.material.vertexShader = 'uniform vec3 uQ; uniform float uS; varying vec2 vU; varying vec3 vW, vN, vV; void main(){ vU = uv; vec4 v = viewMatrix * vec4(uQ + vec3(0., 1.6, 0.), 1.); v.xy += position.xy * vec2(8.5, 5.) * uS; vW = uQ; vN = vV = vec3(0., 1., 0.); gl_Position = projectionMatrix * v; }'; this.smuga.renderOrder = 10; this.wir = wir;
    for (const m of [this.zar, this.blysk, this.smuga]) m.frustumCulled = false; this.o.add(rdzen, plaszcz, wir, this.smuga, this.zar, this.blysk); g.add(this.o); this.on(false);
  }
  on(k) { this.o.visible = k; if (!k) this.u.uA.value = 0; }
  /** Świeci z P w punkt Q posadzki; a: siła 0..1. */
  swiec(P, Q, r, a) { this.on(true); this.wir.visible = this.smuga.visible = true; const u = this.u; u.uP.value.copy(P); u.uQ.value.copy(Q); u.uS.value = r * (.35 + .65 * a); u.uA.value = a; this.zar.position.set(Q.x, .14, Q.z); this.zar.scale.setScalar(r * 10); this.blysk.position.copy(P); }
  /** Nić celownicza przed strzałem: cienka, drży i zaciska się w punkt; k: ile zamachu minęło. */
  nic(P, Q, k) { this.swiec(P, Q, .55 - .3 * k, (.25 + .5 * k) * (.75 + .25 * Math.sin(k * 60))); this.wir.visible = this.smuga.visible = false; }
}
/** Rozcięta posadzka za promieniem: biała szczelina, która szybko stygnie do czerni i znika. */
class Slad {
  constructor(g) {
    const u = this.u = { uL: { value: 1 }, uV: { value: 1 }, uC: { value: 0 }, uX: { value: 0 } }; this.t = 99; this.dl = 0;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0).rotateX(Math.PI / 2), cieniuj(`if (dot(vW.xz, vW.xz) > 960.) discard; float s = vU.y * uL, age = uC - s / uV; if (age < 0.) discard; float x = (vU.x - .5) * 2. + (n2(vec2(s * .55 + uX, 2.)) - .5) * .34 + (n2(vec2(s * 2.6 + uX, 7.)) - .5) * .22; float w = .22 * (.5 + n2(vec2(s * 1.3 + uX, 4.))) * (1. - .4 * smoothstep(0., .8, age)); float d = abs(x) - w; float gal = abs(fract(s * .21 + uX) - .5) * 4.7 - abs(x) * 1.1; float bok = smoothstep(.10, .03, abs(gal)) * step(abs(x), .35 + .6 * h2(vec2(floor(s * .21 + uX), 3.)));
      float px = fwidth(x) * 1.5; float dziura = max(smoothstep(px, 0., d), bok), brzeg = smoothstep(.10 + px, .0, abs(d)); float zar = exp(-age * 6.); float zgas = 1. - smoothstep(.55, 1.15, age); vec3 c = vec3(.004) * dziura + ${ZIMNY} * (zar * 1.7 * max(dziura, smoothstep(.9, 0., abs(x)) * .5) + brzeg * (.25 + .8 * exp(-age * 2.6))); gl_FragColor = vec4(c, max(max(dziura, brzeg * .8), zar * smoothstep(1., .2, abs(x))) * zgas);`, { u }));
    this.m.renderOrder = 4; this.m.frustumCulled = false; this.m.visible = false; g.add(this.m); this.prosta = this.m.geometry;
  }
  /** Szczelina po krzywej, wzdłuż punktów P. */
  startPo(P, D, r) { const L = P.reduce((s, q, i) => (i ? s + q.distanceTo(P[i - 1]) : 0), 0), g = lane(P, r * 2.2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); this.start(V(), V(0, 0, L), D, r); this.m.scale.set(1, 1, 1); this.m.geometry = g; }
  start(A, B, D, r) { const L = A.distanceTo(B); this.t = 0; this.dl = D + 1.2; this.u.uL.value = L; this.u.uV.value = L / D; this.u.uC.value = 0; this.u.uX.value = Math.random() * 40; this.m.position.set(A.x, .11, A.z); this.m.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); this.m.scale.set(r * 2.2, 1, L); this.m.visible = true; }
  koniec() { this.t = 99; this.m.visible = false; if (this.m.geometry !== this.prosta) { this.m.geometry.dispose(); this.m.geometry = this.prosta; } }
  update(dt) { if (!this.m.visible) return; this.t += dt; this.u.uC.value = this.t; if (this.t > this.dl) this.koniec(); }
}

/** Kolce światła, które wybuchają z rozciętej posadzki wzdłuż linii: część biała, część czarna z jasną krawędzią. */
class Mur {
  constructor(g) {
    const n = 84, p = [], q = [], w = [], u = [], h = (k) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < n; i++) { const s = (i + h(i)) / n, x = (h(i + 200) * 2 - 1) * .8, H = (.35 + .65 * h(i + 400)) * (1 - .55 * Math.abs(x)), r = .35 + .5 * h(i + 600), a0 = h(i + 800) * TAU, k = h(i + 900); for (let j = 0; j < 4; j++) for (const [a, y] of [[j, 0], [j + 1, 0], [j, 1]]) { const b = a0 + a * TAU / 4, b2 = a0 + (j + .5) * TAU / 4; p.push(y ? 0 : Math.cos(b) * r, y, y ? 0 : Math.sin(b) * r); q.push(Math.cos(b2), .15, Math.sin(b2)); w.push(s, x, H, k); u.push(a / 4, y); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); geo.setAttribute('aW', new THREE.Float32BufferAttribute(w, 4)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    const U = this.u = { uL: { value: 1 }, uR: { value: 1 }, uV: { value: 1 }, uC: { value: 0 } }; this.t = 99;
    this.m = new THREE.Mesh(geo, cieniuj(`if (length(cameraPosition - vW) < 6. || vK.y <= .001) discard; float e = abs(dot(normalize(vN), vV)), kr = smoothstep(.16, .05, min(fract(vU.x * 4.), 1. - fract(vU.x * 4.))); vec3 jasny = mix(${ZIMNY} * .55, vec3(1.12, 1.18, 1.25), step(.52, e + (vU.y - .5) * .25)); jasny = mix(jasny, vec3(1.7), smoothstep(.16, .02, vU.y)); vec3 ciemny = vec3(.004) + ${ZIMNY} * 1.3 * max(kr, smoothstep(.12, .0, vU.y)); gl_FragColor = vec4(mix(jasny, ciemny, step(.45, vK.x)), 1.);`, { transparent: false, write: true, u: U }));
    this.m.material.vertexShader = 'attribute vec4 aW; uniform float uL, uR, uV, uC; varying vec2 vU, vK; varying vec3 vW, vN, vV; void main(){ vU = uv; float age = uC - aW.x * uL / uV - aW.w * .05, on = age > 0. ? 1. - exp(-age * 30.) : 0., out_ = 1. - smoothstep(.12, .42 + .12 * aW.w, age), h = aW.z * 9.5 * on; vec3 p = vec3(position.x * out_ * on, position.y * h * (.4 + .6 * out_), position.z * out_ * on); p.x += aW.y * uR + aW.y * position.y * h * .45; p.z += aW.x * uL + position.y * h * .22; vK = vec2(aW.w, on * out_); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - vW); gl_Position = projectionMatrix * viewMatrix * w; }';
    this.m.material.fragmentShader = `varying vec2 vK; ${this.m.material.fragmentShader}`; this.m.frustumCulled = false; this.m.visible = false; g.add(this.m);
  }
  start(A, B, W, R) { const L = A.distanceTo(B), u = this.u; this.t = 0; u.uL.value = L; u.uR.value = R; u.uV.value = L / W; u.uC.value = 0; this.m.position.set(A.x, 0, A.z); this.m.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); this.m.visible = true; }
  koniec() { this.t = 99; this.m.visible = false; }
  update(dt) { if (!this.m.visible) return; this.t += dt; this.u.uC.value = this.t; if (this.t > .9) this.koniec(); }
}

/** Cień gilotyny na posadzce: pełznie od brzegu areny, ma dwa słupy, belkę i skośne ostrze, które może spaść. Kontur rozjaśnia się, gdy siedzi w nim boss. */
class Cien {
  constructor(g) {
    const u = this.u = { uL: { value: 40 }, uK: { value: 0 }, uB: { value: 0 }, uE: { value: 0 }, uA: { value: 0 }, uO: { value: 0 }, uX: { value: 0 } }; this.t = 99;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0).rotateX(Math.PI / 2), cieniuj(`if (dot(vW.xz, vW.xz) > 915.) discard; float X = (vU.x - .5) * 12., s = vU.y * uL; float z = n2(vec2(s * .9 + uX, X * .9 + uT * 1.6)) - .5, z2 = n2(vec2(s * 2.7 - uT * 2.2, X * 2.7 + uX)) - .5; float front = uK * (uL + 3.) + z * 5. * (1. - uK) - s; if (front < 0.) discard;
      float slup = abs(abs(X) - 3.9) - .8, belka = max(abs(s - uL + 1.6) - .85, abs(X) - 5.0), prog = max(abs(s - 2.) - 1.1, abs(X) - 5.0), e = uB + X * .5, ostrze = max(max(e - s, s - uB - 5.), abs(X) - 3.35), lina = max(abs(abs(X) - 1.6) - .10, max(uB + 5. - s, s - uL + 1.6));
      float d = min(min(min(slup, belka), min(prog, ostrze)), lina) + z * .45 + z2 * .22; d = max(d, -front * .6); float px = fwidth(d) * 1.2; float ciemno = smoothstep(px, -px, d), kont = smoothstep(.10 + .16 * uE + px, .0, abs(d)), ost = smoothstep(.45, .0, abs(s - e)) * step(abs(X), 3.35); float w = max(kont * (.30 + 1.25 * uE), ost * uO);
      gl_FragColor = vec4(vec3(.003) + vec3(.95, 1.03, 1.15) * w, max(max(ciemno * .97, min(1., w)), .42 * step(abs(X), 3.9)) * uA);`, { u }));
    this.m.renderOrder = -1; /* pod czerwonymi polami */ this.m.frustumCulled = false; this.m.visible = false; g.add(this.m);
  }
  /** Od A (brzeg areny) w stronę kąta kat, na długość L; rośnie przez rosnie sekund. */
  start(A, kat, L, rosnie) { this.t = 0; this.D = rosnie; this.gasnie = 0; this.spada = 0; this.bA = L - 7.2; const u = this.u; u.uL.value = L; u.uK.value = 0; u.uB.value = this.bA; u.uE.value = 0; u.uA.value = 1; u.uX.value = Math.random() * 40; this.m.position.set(A.x, .09, A.z); this.m.rotation.y = kat; this.m.scale.set(12, 1, L); this.m.visible = true; }
  /** Ostrze spada w dół cienia, w stronę brzegu, przez D sekund. */
  tnij(D) { this.spada = D; this.sT = 0; }
  gas() { if (!this.gasnie) this.gasnie = 1e-4; }
  koniec() { this.t = 99; this.m.visible = false; }
  update(dt) {
    if (!this.m.visible) return; const u = this.u; this.t += dt; u.uK.value = 1 - (1 - clamp(this.t / this.D, 0, 1)) ** 2.4;
    u.uO.value = this.spada ? 1.2 : .12; if (this.spada) { this.sT += dt; const k = clamp(this.sT / this.spada, 0, 1); u.uB.value = lerp(this.bA, 1.5, k); if (k >= 1) { this.spada = 0; this.gas(); } }
    if (this.gasnie) { this.gasnie += dt; u.uA.value = clamp(1 - this.gasnie / .3, 0, 1); if (u.uA.value <= 0) this.koniec(); } else if (this.t > 5) this.gas();
  }
}

/**
 * Twarz bossa na księżycu: cała jego głowa, która na chwilę zakrywa tarczę jak zaćmienie. Osobna warstwa tuż przed księżycem, więc sam księżyc zostaje bez zmian. uJ: ile jej już jest, uO: jak szeroko otwarte oczy, uZ: jak mocno świecą, uG: dokąd patrzy (bok).
 */
class Twarz {
  constructor(g) {
    const u = this.u = { uJ: { value: 0 }, uO: { value: 0 }, uZ: { value: 0 }, uG: { value: 0 } };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(KS.r * 3, KS.r * 3), cieniuj(`vec2 p = (vU - .5) * 3., q = p; float l = length(p); if (l > 1.45) discard; q += (vec2(n2(p * 3.4 + vec2(0., -uT * .45)), n2(p * 3.4 + vec2(9., -uT * .4))) - .5) * .085 + (vec2(n2(p * 11. + vec2(3., -uT * 1.1)), n2(p * 11. + vec2(21., -uT))) - .5) * .032;
      float wys = .14, roz = .46, dl = .30, d, up = 1. - uJ;
      { vec2 h = (q - vec2(0., wys - .06)) / 1.85; float w = h.y > 0. ? .43 * pow(max(0., 1. - h.y / .80), .62) : .43 * (1. - .62 * smoothstep(0., -.60, h.y)); w = max(w, .17 * step(h.y, -.3)); float bark = smoothstep(-.52, -.98, h.y) * 1.05; w = max(w, bark); d = (abs(h.x) - w) * .75; d = max(d, h.y - .80); float cz = h.y - .52 - .52 * pow(n2(vec2(h.x * 9., 5.)), 2.) * (1. - abs(h.x) * 1.7); d = min(d, max(cz * .5, abs(h.x) - .30 + max(0., h.y - .3) * .42)); d += up * (1.1 + .7 * (n2(p * 5.) - .5)); }
      d = max(d, l - .997); if (uJ < .004) discard;
      float px = fwidth(p.x) * 1.4, czern = smoothstep(px, -px, d), th = n2(p * 9. + uT * .4), kont = smoothstep(.008 + .020 * th + px, .0, abs(d)) * step(l, .992) + exp(-max(d, 0.) * 30.) * .16 * step(0., d) * step(l, .99);
      vec2 o = vec2(abs(p.x - uG * .035) - roz, p.y - wys - .012 * uG); float c = cos(.40), s = sin(.40); o = vec2(c * o.x + s * -o.y * -1., c * o.y - s * o.x); float kk = clamp(o.x / dl, -1., 1.), sz = dl * (.05 + .30 * uO) * (1. - kk * kk) * (1. - .30 * kk); float oko = max(abs(o.y + dl * .10 * (1. - kk * kk)) - sz, abs(o.x) - dl);
      float jest = smoothstep(.55, .95, uJ) * step(.001, uO); vec3 blask = (vec3(2.0, 2.05, 2.1) * smoothstep(px, -px, oko) + ${ZIMNY} * (exp(-max(oko, 0.) * 26.) * .42 + exp(-max(oko, 0.) * 7.) * .16) * (.35 + uZ)) * jest;
      vec3 col = vec3(.004, .004, .007) * czern + vec3(.95, 1.0, 1.08) * kont * .9 * uJ + blask; gl_FragColor = vec4(krew(col, uD), max(max(czern * .985, kont * uJ * .8), min(1., blask.b) * step(l, 1.2)));`, { u: { ...u, uD: D } }));
    this.m.position.set(0, 0, 2); this.m.renderOrder = -2; this.m.frustumCulled = false; this.koniec();
  }
  /** Skąd patrzy: oko s (-1 lewe, 1 prawe) w świecie. */
  oko(s, q = V()) { return this.m.parent.localToWorld(q.set(s * KS.r * .46, KS.r * .14, 6)); }
  koniec() { this.cel = 0; this.u.uJ.value = this.u.uO.value = this.u.uZ.value = 0; this.m.visible = false; }
  /** Pojawia się (1) albo znika (0) przez sek sekund. */
  daj(cel, sek) { this.cel = cel; this.tempo = 1 / sek; if (cel) this.m.visible = true; }
  update(dt) { if (!this.m.visible) return; const u = this.u, d = this.cel - u.uJ.value; u.uJ.value += clamp(d, -dt * this.tempo, dt * this.tempo); if (!this.cel) { u.uO.value *= Math.exp(-9 * dt); u.uZ.value *= Math.exp(-6 * dt); if (u.uJ.value <= 0) this.koniec(); } }
}
/** Ruch księżyca: cały, razem z twarzą, przybliża się i oddala. b: 0 zwykłe miejsce, 1 tuż za gilotynami, poniżej 0 dalej niż zwykle; x: w bok (metry), t: przechył głowy, w: jak szybko tam leci. Sprężyna bez odbić, więc nigdy nie szarpie. */
class Ksiezyc extends THREE.Group {
  constructor(...m) { super(); this.add(...m); this.s = { b: 0, x: 0, t: 0 }; this.v = { b: 0, x: 0, t: 0 }; this.snap(); }
  leci(b, w = 4, x = this.c.x, t = this.c.t) { this.c = { b, x, t }; this.w = w; }
  dom(w = 3.2) { this.leci(0, w, 0, 0); }
  snap() { this.dom(); for (const k in this.s) this.s[k] = this.v[k] = 0; this.ustaw(); }
  ustaw() { const { b, x, t } = this.s; this.position.set(KS.x + x, KS.y - 44 * b, KS.z + 122 * b); this.rotation.z = t; }
  update(dt) { const { s, v, c, w } = this; let cicho = true; for (const k in s) { const d = s[k] - c[k], q = (v[k] + w * d) * dt, e = Math.exp(-w * dt); v[k] = (v[k] - w * q) * e; s[k] = c[k] + (d + q) * e; if (Math.abs(s[k]) > 1e-3 || Math.abs(v[k]) > 1e-3 || c[k]) cicho = false; } if (cicho) for (const k in s) s[k] = v[k] = 0; this.ustaw(); }
}
/** Światło spojrzenia na posadzce: najpierw czerwone pole wszędzie poza cieniami, potem biały żar, który przelatuje przez arenę od strony księżyca. */
class Spojrzenie {
  constructor(g) {
    const u = this.u = { uT: T, uK: { value: 0 }, uF: { value: -99 }, uZg: { value: 0 }, uP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uL: { value: [0, 0, 0, 0] } }; this.L = [];
    this.m = new THREE.Mesh(new THREE.CircleGeometry(30.2, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: u, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uK, uF, uZg, uL[4]; uniform vec4 uP[4]; varying vec2 vP; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        void main(){ float d = 99.; for (int i = 0; i < 4; i++) { if (uL[i] <= 0.) continue; vec2 r = vP - uP[i].xy; float a = dot(r, uP[i].zw), b = abs(r.x * uP[i].w - r.y * uP[i].z); d = min(d, max(b - ${SCHRON.toFixed(2)}, a - uL[i])); }
          if (d < 0.) discard; float brzeg = smoothstep(.42, .30, d) + smoothstep(29.4, 29.9, length(vP)), pelne = step((vP.y + 30.) / 60., uK); vec4 pole = vec4(1.5, .16, .1, .14 + pelne * .24 + min(1., brzeg) * .7); float za = uF - vP.y; if (za < 0.) { if (uK <= 0.) discard; gl_FragColor = pole; return; }
          float n = n2(vP * vec2(.9, .28) + vec2(0., -uT * 7.)), m = n2(vP * vec2(2.6, .7) + vec2(4., -uT * 11.)); float zar = exp(-za * .045) * (1. - uZg), czolo = exp(-za * .55); float s = smoothstep(.30, .75, n * .65 + m * .35); vec3 c = ${ZIMNY} * (.55 + .8 * s) + vec3(1.5) * czolo + vec3(1.2) * smoothstep(.5, .0, d) * .8; gl_FragColor = vec4(c, clamp(zar * (.35 + .65 * s + czolo) * 1.15, 0., 1.) * (1. - uZg)); }` }));
    this.m.position.y = .075; this.m.frustumCulled = false; g.add(this.m); this.koniec();
  }
  /** L: cienie { A, dir, len }, w których jest bezpiecznie. */
  start(L) { this.L = L; this.u.uK.value = .001; this.u.uF.value = -99; this.u.uZg.value = 0; this.t = -1; this.pola(); this.m.visible = true; }
  pola() { for (let i = 0; i < 4; i++) { const q = this.L[i]; if (q && !q.zgasl) { this.u.uP.value[i].set(q.A.x, q.A.z, q.dir.x, q.dir.z); this.u.uL.value[i] = q.len; } else this.u.uL.value[i] = 0; } }
  /** Czy punkt leży w cieniu; zapas: o ile głębiej musi być. */
  schowany(p, zapas = 0) { return this.L.some((q) => { if (q.zgasl) return false; const x = p.x - q.A.x, z = p.z - q.A.z, a = x * q.dir.x + z * q.dir.z; return Math.abs(x * q.dir.z - z * q.dir.x) < SCHRON - zapas && a < q.len - zapas; }); }
  gas() { this.t = 0; }
  koniec() { this.m.visible = false; this.t = -1; this.L = []; }
  update(dt) { if (!this.m.visible || this.t < 0) return; this.t += dt; this.u.uZg.value = Math.min(1, this.t / .45); if (this.t > .45) this.koniec(); }
}
/** Cięcie biegnące rowkiem: czarna płetwa z białymi krawędziami, wysoka jak ostrze gilotyny. */
class Pletwa {
  constructor(g, geo) {
    this.u = { uW: { value: 0 }, uX: { value: Math.random() * 30 } }; this.o = new THREE.Mesh(geo, cieniuj(`float u = 1. - abs(vU.y - .4) / .4, h = vU.x; if (h > uW || length(cameraPosition - vW) < 6.) discard; float n = n2(vec2(h * 7. + uX, u * 4. - uT * 7.)) * .65 + n2(vec2(h * 19. + uX, u * 9. - uT * 12.)) * .35; float rwie = .34 + .95 * n - .30 * h, z = rwie - u; if (z < 0.) discard;
      float px = fwidth(u) * 1.5; float przod = smoothstep(.030 + .05 * n + px, .004, u), tyl = smoothstep(.030 + px, .0, z) * smoothstep(.0, .12, u), gora = smoothstep(.05, 0., uW - h); float smuga = smoothstep(.03, 0., abs(n2(vec2(h * 11. + uX, u * 1.6 - uT * 3.)) - .5)) * .10;
      gl_FragColor = vec4(vec3(.004) + vec3(.95, 1.02, 1.12) * (przod * 1.5 + max(tyl, gora) * .95 + smuga), 1.);`, { transparent: false, write: true, u: this.u })); this.o.frustumCulled = false; g.add(this.o); this.on(false);
  }
  on(k) { this.o.visible = k; }
  /** k: ile płetwy już wyrosło (0..1). */
  daj(p, a, k) { this.on(true); this.u.uW.value = k; this.o.position.copy(p); this.o.rotation.y = a; }
}
const pletwaGeo = () => loft(Array.from({ length: 25 }, (_, i) => { const t = i / 24, y = 8.2 * t, f = 3.2 - 5.4 * t ** 1.6, b = -7.5 + 3.6 * t, w = .8 * (1 - t) ** .7 + .02, m = lerp(f, b, .4); return [V(0, y, f), V(-w, y, m), V(0, y, b), V(w, y, m), V(0, y, f)]; }), { closed: false });

/** Światło placu dla world.js; noc osobno, żeby przejście było płynne. */
const PORY = {
  plac: { light: [0xe4eef2, 0xe4eef2], fog: [0x12141a, 0x12141a], hemi: [0x7c838e, 0x24262c], dens: .0040, power: [3.0, 1.05] },
  placNoc: { light: [0xc8d4e8, 0xc8d4e8], fog: [0x07080c, 0x07080c], hemi: [0x4a5060, 0x101218], dens: .0046, power: [1.9, .85] },
};

export class Plac {
  constructor(G) {
    this.G = G; this.g = new THREE.Group(); this.g.visible = false; this.sun = G.scene.children.find((q) => q.isDirectionalLight); this.was = this.sun.position.clone(); this.floor = posadzka();
    this.kG = { value: V(-40, 0, 1) }; this.kL = { value: V(-40, 0, 1) }; const gil = mat({ tusz: .8, noca: [.16, .18, .22], czern: this.kG }), lud = mat({ tusz: .8, noca: [.16, .18, .22], czern: this.kL }), stal = mat({ tusz: 0, metal: 1, brzeg: [.4, .43, .46], dol: [.02, .02, .02], ciemno: 1 });
    const b = new Bryla(); this.gory = [];
    for (let i = 0; i < 7; i++) { const w = WALA.includes(i) || !i ? new Bryla() : null; gilotyna(b, w, i); if (w) { const o = w.mesh(gil), p = new THREE.Group(); p.applyMatrix4(miejsce(i)); o.position.y = PEK; p.add(o); this.g.add(p); this.gory.push({ i, o, t: 0, down: false }); } }
    b.add(pas(30.2, 35, -.9, -.08), KAM.k); b.add(pas(35, 37.5, -1.6, -.7), KAM.j); for (let i = 0; i < 70; i++) if (i % 10 > 1 && i % 10 < 9) b.add(kloc(.35, 2.6, .35), KAM.z, kol(i / 70 * TAU + Math.PI, 36.2, .5));
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i + .16) / 7 * TAU, L = []; lancuch(L, pol(a, 36.2, 1.7), pol(a + .28, 36.2, 1.7), .7, .28); lancuch(L, pol(a + .28, 36.2, 1.7), pol(a + .60, 36.2, 1.7), .7, .28); for (const m of L) b.add(new THREE.TorusGeometry(.62, .2, 4, 8).scale(1, 1.75, 1), KAM.z, m); }
    this.g.add(b.mesh(gil));
    const all = Array(7).fill(new THREE.Matrix4()), [s, e] = ostrze(); this.stal = s.mesh(stal, all); this.blask = e.mesh(swieci(.95, 1.0, 1.05), all); this.liny = new Bryla().add(kloc(.4, 1, .4), KAM.z, mx([-3, .5, 0])).add(kloc(.4, 1, .4), KAM.z, mx([3, .5, 0])).mesh(gil, all); this.g.add(this.stal, this.blask, this.liny);
    this.ostrza = Array.from({ length: 7 }, (_, i) => ({ i, M: miejsce(i), y: GORA, v: 0, down: false }));
    R = rand(52); const tl = [[], [], []]; for (let q = 0; q < 6; q++) { const r = 66 + q * 9.5, n = 42 + q * 6; for (let i = 0; i < n; i++) tl[(i * 7 + q * 3) % 5 === 0 ? 1 : (i + q) % 4 === 0 ? 2 : 0].push(kol((i + (q % 2) * .5) / n * TAU + ri(-.03, .03), r, -1 + q * .9, ri(.92, 1.15))); }
    this.g.add(...tl.map((L, k) => posag(k).mesh(lud, L)));
    const ziemia = new THREE.Mesh(new THREE.RingGeometry(34, 330, 96, 12).rotateX(-Math.PI / 2), bruk()); ziemia.position.y = -1.6;
    this.blaskK = { uM: { value: BLASK } }; this.moc = BLASK;
    this.miasto = miasto(); this.mgly = mgly(); this.g.add(...this.mgly.m);
    this.twarz = new Twarz(this.g); this.kula = new Ksiezyc(ksiezyc(this.blaskK), this.twarz.m); this.g.add(ziemia, this.kula, this.miasto, smugi(), pyl(), niebo()); this.snopy = [new Snop(this.g), new Snop(this.g)]; this.slady = Array.from({ length: 26 }, () => new Slad(this.g)); this.cieniePlacu = Array.from({ length: 8 }, () => new Cien(this.g)); this.spojrz = new Spojrzenie(this.g); this.mury = Array.from({ length: 4 }, () => new Mur(this.g)); { const geo = pletwaGeo(); this.pletwy = this.ostrza.map(() => new Pletwa(this.g, geo)); } G.scene.add(this.g); this.m = 0; this.gap = 0; this.pora = 'plac'; this.snap();
    for (const k in PORY) G.world.addTheme(k, { ...PORY[k], own: this });
  }
  /** Nowa walka: bez przejść, od razu tak, jak ma wyglądać ta faza. */
  snap() { this.now = true; this.odplyw = this.runie = false; } // runie: środkowa gilotyna łamie się tylko w zakończeniu
  /** Przerwany atak: promienie gasną, a księżyc wraca do zwykłego blasku. */
  zgas() { this.moc = BLASK; for (const s of this.snopy) s.on(false); for (const s of this.slady) s.koniec(); for (const m of this.mury) m.koniec(); for (const c of this.cieniePlacu) c.koniec(); this.spojrz.koniec(); this.twarz.daj(0, .3); this.kula.dom(); for (const p of this.pletwy) p.on(false); for (const o of this.ostrza) o.tnie = false; for (const o of this.ostrza) if (o.atak) { o.atak = null; o.down = false; o.v = 0; } }
  /** Atak: ostrze jedzie w górę, przez chwilę drży i spada; wind: ile trwa zamach, F: ile spada. */
  tnij(i, wind, F) { const o = this.ostrza[i], g = this.gory.find((q) => q.i === i); o.tnie = true; o.atak = { t: 0, wind, F, y0: o.y, top: g?.t > 0 ? 22 : GORA + 1.5 }; play('mggil', wind + F); }
  wolne(i) { return !this.ostrza[i].atak && !this.ostrza[i].tnie; }
  wszystkie() { return this.ostrza.every((o, i) => this.wolne(i)); }
  cien() { return this.cieniePlacu.reduce((a, b) => (a.t > b.t ? a : b)); }
  mur() { return this.mury[this.nrMuru = ((this.nrMuru ?? 0) + 1) % 4]; }
  /** Skąd lecą promienie: z tarczy księżyca, dwa naraz z dwóch jej brzegów. */
  zrodlo(i) { return V(this.m < .5 ? 0 : i ? 52 : -52, 30, 6).add(this.kula.position); }
  /** Wypalony ślad od A do B; promień przebiega go w D sekund. */
  slad(A, B, D, r) { const s = this.slady.reduce((a, b) => (a.t > b.t ? a : b)); s.koniec(); s.start(A, B, D, r); return s; }
  sladPo(P, D, r) { const s = this.slady.reduce((a, b) => (a.t > b.t ? a : b)); s.koniec(); s.startPo(P, D, r); }
  set(on) { this.g.visible = on; this.sun.position.copy(on ? V(6, 36, -40) : this.was); if (!on) this.G.arena.top.color.set(0xffffff); this.pora = 'plac'; this.snap(); }

  /** Teatr cieni (super atak maga): znika wszystko poza niebem i księżycem, a w dole zostaje morze mgły. */
  teatr(on) { if (on === !!this.schowane) return; for (const q of this.mgly.m) q.visible = on; if (!on) { for (const o of this.schowane) o.visible = true; this.schowane = null; return; } this.schowane = this.g.children.filter((o) => o.visible && o !== this.kula && !this.mgly.m.includes(o) && !o.isPoints && o.renderOrder > -5); for (const o of this.schowane) o.visible = false; }

  /** Ile ostrzy ma już leżeć: w fazie II spadają razem z życiem bossa, w fazie III wszystkie. */
  ile(f, boss) { if (f < 2) return 0; if (f > 2) return 7; const [, a, b] = boss.limits; return clamp(2 + Math.floor((a - boss.hp / boss.maxHp) / (a - b) * 5), 2, 6); }

  update(dt, t, dark, boss) {
    const { arena, world, camera } = this.G, f = arena.phase, now = this.now; this.now = false; T.value = t; D.value = dark;
    const go = (x, to, sec) => (now ? to : x + clamp(to - x, -dt / sec, dt / sec));
    // w fazie III zapada noc
    const pora = f > 2 ? 'placNoc' : 'plac'; if (now || pora !== this.pora) { this.pora = pora; world.look(pora, now ? 0 : 1.6); }
    N.value = go(N.value, f > 2 ? 1 : 0, 2.2); C.value = go(C.value, this.odplyw ? 0 : clamp(f - 1, 0, 2), this.odplyw ? 2.4 : 3.2);
    const c1 = ease(C.value), c2 = ease(C.value - 1); this.kG.value.set(lerp(lerp(-14, 13, c1), 42, c2), lerp(4, 14, c1) + 10 * c2, 1); this.kL.value.set(lerp(lerp(-14, 3, c1), 40, c2), lerp(3, 11, c1), .6);
    arena.top.color.setScalar(1 - .42 * N.value);
    // zegar przemiany: noc, potem walą się gilotyny
    this.m = now ? (f > 2 ? 1 : 0) : clamp(this.m + (f > 2 ? dt / 4.2 : -dt / 1.4), 0, 1);
    { const u = this.blaskK.uM; u.value = now ? this.moc : u.value + (this.moc - u.value) * (1 - Math.exp(-7 * dt)); } for (const s of this.slady) s.update(dt); for (const m of this.mury) m.update(dt); for (const c of this.cieniePlacu) c.update(dt); this.twarz.update(dt); if (now) { this.kula.snap(); this.twarz.koniec(); } else this.kula.update(dt); this.spojrz.update(dt);
    this.spada(dt, this.ile(f, boss), now); this.wali(dt, f > 2, now);
  }
  /** Ostrza: puszczone spadają jak ciężar, w odstępach; w drugą stronę wracają na linach. */
  spada(dt, n, now) {
    this.gap -= dt; let ruch = now;
    KOLEJ.forEach((i, nr) => {
      const o = this.ostrza[i], to = nr < n; if (now) { o.atak = null; o.czeka = 0; o.down = to; o.y = to ? DOL : GORA; o.v = 0; return; }
      if (o.atak) {
        const A = o.atak; A.t += dt; ruch = true; const u = clamp(A.t / (A.wind * .7), 0, 1), q = (A.t - A.wind) / A.F; o.y = q > 0 ? lerp(A.top, DOL, Math.min(1, q) ** 2) : lerp(A.y0, A.top, ease(u)) + (u >= 1 ? Math.sin(A.t * 70) * .16 : 0);
        if (q >= 1) { o.atak = null; o.down = true; o.v = 0; o.czeka = .9; this.huk(i, 1.3); } return;
      }
      if ((o.czeka = (o.czeka ?? 0) - dt) > 0) return; // po ataku ostrze chwilę leży
      if (to && !o.down && this.gap <= 0) { o.down = true; o.v = 0; this.gap = .42; play('mgpus'); } if (!to && o.down) { o.down = false; o.v = 0; }
      if (o.down && (o.y > DOL || o.v)) { ruch = true; o.v -= 75 * dt; o.y += o.v * dt; if (o.y <= DOL) { o.y = DOL; if (o.v < -14) this.huk(i, 1); o.v = o.v < -14 ? -o.v * .13 : 0; } } // raz lekko odskakuje
      if (!o.down && o.y < GORA) { ruch = true; o.y = Math.min(GORA, o.y + 24 * dt); }
    });
    if (!ruch) return; const q = new THREE.Matrix4(), s = new THREE.Matrix4();
    this.ostrza.forEach((o, i) => { q.copy(o.M).multiply(s.makeTranslation(0, o.y, 0)); this.stal.setMatrixAt(i, q); this.blask.setMatrixAt(i, q); const gone = this.gory.some((g) => g.i === i && g.t > 0); q.copy(o.M).multiply(s.makeTranslation(0, o.y + 7, 0)).multiply(s.makeScale(1, gone ? .001 : 45 - o.y, 1)); this.liny.setMatrixAt(i, q); });
    for (const o of [this.stal, this.blask, this.liny]) o.instanceMatrix.needsUpdate = true;
  }
  /** Dwie gilotyny łamią się w połowie i walą do tyłu, na tłum. */
  wali(dt, on, now) {
    this.gory.forEach((g, k) => {
      const go = g.i ? on && (now || (this.m > .30 + (g.i > 1 ? .16 : 0) && this.ostrza[g.i].y <= DOL)) : !!this.runie, was = g.t; if (!g.i) k = 1; g.t = now ? (go ? 1 : 0) : clamp(g.t + (go ? dt / 1.5 : on && g.i ? 0 : -dt / 1.2), 0, 1); if (now || g.t !== was) { const a = g.t ** 2.6; g.o.rotation.set(-1.50 * a, 0, (k ? .10 : -.10) * a); g.o.position.set(0, PEK - 15 * a ** 1.5, -5 * a); }
      if (was === 0 && g.t > 0) { play('mgpek', null, { vol: .8 }); this.now = false; const s = new THREE.Matrix4().makeScale(0, 0, 0); this.liny.setMatrixAt(g.i, s); this.liny.instanceMatrix.needsUpdate = true; } if (was > 0 && g.t === 0 && !now) this.linaWraca = true; if (was < 1 && g.t === 1 && !now) this.huk(g.i, 1.6, 74);
    });
    if (this.linaWraca) { this.linaWraca = false; this.spada(0, this.ostrza.filter((o) => o.down).length, false); }
  }
  /** Cięcia lecą od bossa do dwóch gilotyn, które potem się zawalą: czarne sierpy z białymi brzegami. Gdy dolecą, woła fn. */
  sierpy(from, fn) { WALA.forEach((i, k) => this.sierp(from, pol(Math.PI + i / 7 * TAU, 52, 20), k ? -.35 : .35, k ? null : fn)); }
  sierp(from, to, tilt, fn) {
    const k = { value: 0 }, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), cieniuj(`vec2 p = (vU - .5) * 2.; float w = .30 * pow(max(0., 1. - p.x * p.x), 1.3), y = p.y + .55 * p.x * p.x - .2 + .05 * (n2(vec2(p.x * 9., uT * 12.)) - .5); float d = w - abs(y), px = fwidth(y) * 1.5; float a = smoothstep(0., px + .01, d); vec3 c = vec3(1.7, 1.8, 2.) * (1. - smoothstep(.02, .10, d)); gl_FragColor = vec4(c, a * (1. - smoothstep(.85, 1., uZ)));`, { u: { uZ: k } })); let done = false; m.renderOrder = 6; m.frustumCulled = false; m.rotation.set(0, Math.atan2(from.x - to.x, from.z - to.z), 0); m.rotateZ(tilt);
    this.G.fx.mesh(m, .34, (q) => { k.value = q; const e = q ** 1.5; m.position.lerpVectors(from, to, e); m.scale.setScalar(lerp(6, 24, e)); if (q > .82 && !done) { done = true; fn?.(); this.G.fx.burst(to, { n: 30, color: [1.2, 1.3, 1.5], speed: 16, up: 6, size: .8, life: .8, gravity: 12, spread: 5 }); } }); m.position.copy(from); m.scale.setScalar(7);
  }
  /** Uderzenie za areną: huk, lekki wstrząs i kurz. Tylko wygląd, nic nie rani. */
  huk(i, k, r = 47) { const { fx } = this.G, p = pol(Math.PI + i / 7 * TAU, r - 7, 5); play('mghuk', null, { vol: k }); fx.shake(.14 * k); for (let j = 0; j < 2; j++) fx.burst(p, { n: Math.round(18 * k), color: j ? [.75, .8, .88] : [.28, .3, .34], speed: 8 + j * 5, up: 5 * k, size: .7 * k, life: 1, gravity: 9, spread: 7 }); }
}
