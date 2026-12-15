import * as THREE from 'three';
import { shared } from './fx.js?v=55cc4fed';

const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0);

/**
 * Cięcia Dyrygenta: pociągnięcie szerokiego pędzla w kolorze starego papieru, a w nim pięć czarnych linii, jak pięciolinia.
 * Początek rozpada się na pojedyncze włosie, a czerwony jest tylko sam czubek, który właśnie tnie.
 */
const VERT = 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vD=-m.z; gl_Position=projectionMatrix*m; }';
const FRAG = `uniform float uFrom, uTo, uS, uTip; varying vec2 vUv; varying float vD;
  float h(float n){ return fract(sin(n * 91.7 + uS) * 4375.5); }
  void main(){
    float u = (vUv.x - uFrom) / max(.001, uTo - uFrom);
    if (u < 0. || u > 1. || vD < 6.) discard;               // przy samej kamerze nic nie zasłania
    float w = min(1., pow(u, .55) * 1.15) * min(1., (1. - u) * uTip);
    float y = (vUv.y - .5) * 2. / max(.001, w);
    if (abs(y) > 1.) discard;
    float row = floor(y * 13. + 13.), dry = h(row) * .5 + h(row + floor(vUv.x * 26.) * 7.) * .22;
    if (u < dry) discard;                                   // suchy pędzel: im dalej od czubka, tym rzadsze włosie
    float line = abs(fract((y * .5 + .5) * 5.) - .5);
    vec3 paper = mix(vec3(.46, .36, .32), vec3(.94, .85, .68), smoothstep(.1, .8, u));
    vec3 c = line < .13 ? vec3(.015, .006, .02) : paper;
    if (abs(y) > .9) c = vec3(.015, .006, .02);
    c = mix(c, vec3(3., .16, .14), smoothstep(.86, .95, u));
    gl_FragColor = vec4(c, 1.);
  }`;

/** Wstęga przez punkty P, w każdym szeroka o wektor W (w obie strony). */
function ribbon(P, W, tip) {
  const n = P.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  P.forEach((p, i) => {
    const w = W[i], u = i / (n - 1);
    pos.set([p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z], i * 6); uv.set([u, 0, u, 1], i * 4);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uFrom: { value: 0 }, uTo: { value: 0 }, uS: { value: Math.random() * 9 }, uTip: { value: tip } }, vertexShader: VERT, fragmentShader: FRAG }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}
/** Pędzel przelatuje po wstędze w ułamku sekundy, a potem ślad znika od początku. */
function paint(fx, m, dur, draw = .07) {
  const u = m.material.uniforms; fx.mesh(m, dur, (k, dt, o, e) => { const a = Math.min(1, (e.t + .016) / draw), b = Math.max(0, (e.t - draw * .8) / (dur - draw * .8)); u.uTo.value = a; u.uFrom.value = b ** 1.6 * .97; });
}

/** Pchnięcie: prosta wstęga wzdłuż lotu i dwa pierścienie przebitego powietrza przy czubku. */
export function thrust({ fx, camera }, from, dir, len, y = 2.2) {
  const a = from.clone().setY(y), w = dir.clone().cross(camera.position.clone().sub(a)).normalize(), P = [], W = [];
  for (let i = 0; i < 12; i++) { P.push(a.clone().addScaledVector(dir, len * i / 11)); W.push(w.clone().multiplyScalar(.75)); }
  paint(fx, ribbon(P, W, 3.2), .38, .05);
  for (const [at, r] of [[.72, 1.9], [.92, 1.1]]) {
    if (a.clone().addScaledVector(dir, len * at).distanceTo(camera.position) < 8) continue; // tuż przy kamerze zasłoniłby cały ekran
    const m = new THREE.Mesh(shared('powietrze', () => new THREE.RingGeometry(.86, 1, 40)), new THREE.MeshBasicMaterial({ color: new THREE.Color(.94, .85, .68), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.copy(a).addScaledVector(dir, len * at); m.lookAt(m.position.clone().add(dir)); fx.mesh(m, .26, (k) => { m.scale.setScalar(.25 + r * (1 - (1 - k) ** 3)); m.material.opacity = 1 - k * k; });
  }
}

/** Łuk batuty przed ciałem. roll: nachylenie (0 poziomo, PI/2 z góry na dół), flip: z której strony zaczyna. */
export function arc({ fx }, at, dir, { roll = 1, flip = 1, r = 4, y = 2.4, width = .95 } = {}) {
  const side = UP.clone().cross(dir).normalize(), ax = side.multiplyScalar(Math.cos(roll) * flip).addScaledVector(UP, Math.sin(roll)), c = at.clone().setY(y), P = [], W = [];
  for (let i = 0; i < 26; i++) { const a = 1.75 - 3.3 * i / 25, d = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(ax, Math.sin(a)); const p = c.clone().addScaledVector(d, r); p.y = Math.max(.15, p.y); P.push(p); W.push(d.multiplyScalar(-width)); }
  paint(fx, ribbon(P, W, 5), .34, .08);
}

/** Pełny obrót nisko nad ziemią; zewnętrzny brzeg kończy się dokładnie tam, gdzie kończy się obszar trafienia. */
export function whirl({ fx }, at, R, a0) {
  const P = [], W = [], width = 1.15;
  for (let i = 0; i < 60; i++) { const a = a0 + i / 59 * 6.6, d = V(Math.sin(a), 0, Math.cos(a)); P.push(at.clone().setY(.75 + i / 59 * .5).addScaledVector(d, R - width)); d.multiplyScalar(-width).y = .6; W.push(d); } // lekko postawiona, żeby było ją widać też z daleka
  paint(fx, ribbon(P, W, 7), .5, .16);
}

/** Wbicie z góry: pionowa wstęga i pociągnięcia rozchodzące się po ziemi do brzegu koła. */
export function plunge({ fx, camera }, at, R) {
  const w = UP.clone().cross(camera.position.clone().sub(at).setY(0)).normalize(), P = [], W = [];
  for (let i = 0; i < 12; i++) { P.push(at.clone().setY(13 - 12.8 * i / 11)); W.push(w.clone().multiplyScalar(.9)); } paint(fx, ribbon(P, W, 3), .4, .05);
  const a0 = Math.random() * 6;
  for (let j = 0; j < 9; j++) { const a = a0 + j / 9 * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)), s = V(d.z, 0, -d.x), L = R * (.75 + Math.random() * .25), Q = [], X = []; for (let i = 0; i < 7; i++) { Q.push(at.clone().setY(.14).addScaledVector(d, .6 + (L - .6) * i / 6)); X.push(s.clone().multiplyScalar(.42)); } paint(fx, ribbon(Q, X, 2), .55, .1); }
}

/** Napięta struna między dwoma punktami: drży, dopóki trwa, i pęka, gdy wywoła się snap(). */
export function string(G, a, b, dur) {
  const n = 40, geo = new THREE.BufferGeometry(), arr = new Float32Array(n * 6), idx = [], w = UP.clone().multiplyScalar(.035), side = b.clone().sub(a).setY(0).normalize(); side.set(side.z, 0, -side.x);
  for (let i = 1; i < n; i++) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .68, .5), transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.frustumCulled = false; let cut = 0, p = V();
  const e = G.fx.mesh(m, dur, (k, dt, o, e) => {
    const grow = Math.min(1, e.t / .1), amp = .35 * Math.exp(-5 * e.t) + .02 + (cut ? .9 * cut : 0); if (cut) { cut = Math.max(.001, cut - dt * 4); m.material.opacity = cut; if (cut <= .002) G.fx.remove(e); }
    for (let i = 0; i < n; i++) { const q = i / (n - 1) * grow, s = Math.sin(q * Math.PI) * Math.sin(q * 19 + e.t * 70) * amp; p.lerpVectors(a, b, q).addScaledVector(side, s); p.y = 1.25 + s * .6; arr.set([p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z], i * 6); }
    geo.attributes.position.needsUpdate = true;
  });
  e.snap = () => { cut = 1; }; return e;
}

/** Płaski krąg na ziemi rysowany własnym wzorem; p to odległość od środka 0..1, k to czas 0..1. */
function disc(fx, at, r, dur, body) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { uK: { value: 0 }, uR: { value: r } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uK, uR; varying vec2 vUv; void main(){ vec2 q = vUv * 2. - 1.; float p = length(q), a = atan(q.y, q.x), al = 0.; vec3 c = vec3(0.); if (p > 1.) discard; ${body} if (al < .02) discard; gl_FragColor = vec4(c, al); }` }));
  m.position.copy(at).setY(.13); m.renderOrder = 3; fx.mesh(m, dur, (k) => { m.material.uniforms.uK.value = k; });
}
/** Naciąg bębna błyska pod lądującym: papierowa skóra, czarna obręcz ze sznurowaniem i fale od uderzenia. */
export function drum({ fx }, at, r) {
  disc(fx, at, r, .55, `float wave = sin(p * 26. - uK * 34.) * (1. - uK); c = mix(vec3(.78,.68,.52), vec3(.96,.88,.72), step(.15, wave)); if (wave < -.62) c = vec3(.02,.01,.02);
    if (p > .86) c = fract(a * 4.5) < .22 ? vec3(.75,.1,.12) : vec3(.03,.012,.03); al = (1. - uK * uK) * .95;`);
}
/** Drganie membrany: pięć cienkich kręgów biegnących od brzegu koła na zewnątrz. */
export function ripple({ fx }, at, from, to) {
  disc(fx, at, to, .42, `float i = ${(from / to).toFixed(3)}; if (p < i) discard; float w = (p - i) / (1. - i), head = min(1., uK * 2.6), l = abs(fract(w * 5.) - .5);
    if (w > head) discard; c = w > head - .12 ? vec3(1.5,.16,.14) : l < .2 ? vec3(.96,.88,.72) : vec3(.03,.012,.03); al = (l < .2 || w > head - .12 ? 1. : .45) * (1. - uK * uK);`);
}

/** Smuga ciągnąca się za batutą przy każdym ruchu. */
export class Trail {
  constructor(scene) {
    const N = this.N = 16, geo = this.geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT,
      fragmentShader: 'varying vec2 vUv; varying float vD; void main(){ float a = 1. - vUv.x; if (vUv.y < vUv.x * .8 || vD < 6.) discard; float l = abs(fract(vUv.y * 4.) - .5); vec3 c = vUv.y > .88 ? vec3(2.6,.2,.15) : l < .12 ? vec3(.02,.01,.02) : vec3(.9,.8,.64); gl_FragColor = vec4(c, a * a * .85); }' }));
    this.m.frustumCulled = false; scene.add(this.m); this.S = [];
  }
  update(base, tip, dt, t) {
    if (dt && this.S[0] && this.S[0].t.distanceTo(tip) > 3.2) this.S = []; // szarża albo skok: smuga należy do ruchu ręki, nie do lotu
    if (dt) { this.S.unshift({ b: base.clone(), t: tip.clone(), at: t }); this.S = this.S.filter((s) => t - s.at < .13 && t >= s.at); }
    const a = this.geo.attributes.position, n = this.S.length;
    for (let i = 0; i < this.N; i++) { const f = n > 1 ? i / (this.N - 1) * (n - 1) : 0, j = Math.min(Math.floor(f), Math.max(0, n - 2)), p = this.S[j], q = this.S[j + 1] || p, k = f - j; if (!p) { a.setXYZ(i * 2, tip.x, tip.y, tip.z); a.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z); continue; } for (const [o, key] of [[0, 'b'], [1, 't']]) a.setXYZ(i * 2 + o, p[key].x + (q[key].x - p[key].x) * k, p[key].y + (q[key].y - p[key].y) * k, p[key].z + (q[key].z - p[key].z) * k); }
    a.needsUpdate = true;
  }
}

/** Snop światła spod stropu, który szuka gracza; lock() zapala go na czerwono. */
export function beam(G, at, R, dur) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.5, R, 44, 36, 1, true).translate(0, 22, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, .38, .2), transparent: true, opacity: .16, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false }));
  m.position.copy(at); m.frustumCulled = false; const e = G.fx.mesh(m, dur, () => {}); e.lock = () => { m.material.color.setRGB(1.1, .16, .08); }; return e;
}

/** Ślad gracza na podłodze: nuta po nucie widać, którędy zaraz przejdą głosy chóru. */
export class Footpath {
  constructor(scene) {
    const N = this.N = 110, geo = this.geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, uniforms: { uL: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uL; varying vec2 vUv; void main(){ float y = abs(vUv.y - .5) * 2., d = fract(vUv.x * uL / 1.1); float on = step(y, .34) + step(.72, y); if (on < .5) discard; vec3 c = y > .7 ? vec3(.30,.16,.62) : mix(vec3(.55,.32,1.15), vec3(1.2,.8,2.), step(.6, d)); gl_FragColor = vec4(c, (y > .7 ? .5 : .85) * smoothstep(1., .93, vUv.x)); }' }));
    this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 2; scene.add(this.m);
  }
  /** at(0..1) podaje punkt śladu od najstarszego do najnowszego. */
  draw(at) {
    const a = this.geo.attributes.position, P = []; let len = 0; for (let i = 0; i < this.N; i++) { P.push(at(i / (this.N - 1))); if (i) len += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); }
    let x = 0, z = 1; for (let i = 0; i < this.N; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(this.N - 1, i + 1)], l = Math.hypot(q.x - p.x, q.z - p.z); if (l > .01) { x = (q.x - p.x) / l; z = (q.z - p.z) / l; } const o = P[i]; a.setXYZ(i * 2, o.x - z * .42, .11, o.z + x * .42); a.setXYZ(i * 2 + 1, o.x + z * .42, .11, o.z - x * .42); }
    a.needsUpdate = true; this.m.material.uniforms.uL.value = Math.max(1, len); this.m.visible = len > .3;
  }
}
