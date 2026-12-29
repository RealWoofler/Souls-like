import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { V, PAL, WZORY, rnd, clamp, lerp, sm } from './czar_baza.js?v=5c2f010f';
import { GL, noise } from './plomien.js?v=5c2f010f';
import { jezyki, rozbryzg, iskry } from './rysy.js?v=5c2f010f';

/**
 * Cięcie Ciszy: rozcięty zostaje sam obraz (jedno dodatkowe przejście po soczewce świata, włączone tylko na czas zaklęcia).
 * Świat szarzeje, zostają w nim tylko czerwień i ogień maga; połówki obrazu ześlizgują się po linii i wracają z trzaskiem, a barwa rozchodzi się od rany.
 */
const P = PAL.cisza;
const FS = `#include <common>
${GL}
  float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
${WZORY}
  uniform sampler2D tDiffuse; uniform float uG, uS, uSee, uWave, uAsp, uDim; uniform vec2 uA, uB; uniform vec3 uHot; varying vec2 vUv;
  vec3 obraz(vec2 p){ vec2 u = 1. - abs(1. - abs(p / vec2(uAsp, 1.) + .5)); /* za brzegiem ekranu odbicie, a nie smugi */ return texture2D(tDiffuse, u).rgb; }
  void main(){ vec2 p = (vUv - .5) * vec2(uAsp, 1.), d0 = normalize(uB - uA + 1e-5), n0 = vec2(-d0.y, d0.x), m = (uA + uB) * .5, q = p - m; float L = length(uB - uA) * .5, t = dot(q, d0), s = dot(q, n0), T = floor(uT * 12.) / 12.;
    float n1 = N(vec3(q * 9., 1. + T * .15)).r, n2 = N(vec3(q * 27., 4. + T * .5)).g, n3 = N(vec3(q * 80., 2. + T)).r, far = max(abs(t) - L, 0.), sg, w; vec2 src;
    { float js = s + (jl(t * 13. + 90., 3.) * .010 + jl(t * 41. + 90., 8.) * .005) * uS; sg = js > 0. ? 1. : -1.; w = (.003 + .024 * uS) * (.55 + .45 * smoothstep(.5, .0, far)) * (1. + n1 * .5) + (n2 * .005 + n3 * .004) * uS; src = p - d0 * sg * uS * .085 - n0 * sg * uS * .009; s = js; }
    float gap = abs(s) - w, cut1 = step(t, uSee * 3.2 - 1.6); /* cięcie przebiega przez obraz od lewej do prawej */
    if (cut1 < .5) { gap = 1.; src = p; }
    vec3 raw = obraz(p), c = obraz(src); float lum = dot(c, vec3(.30, .55, .15)), g = uG;
    vec3 look1; { float red = max(c.r - max(c.g, c.b) * 1.18, 0.), vio = max(min(c.b, c.r * 2.4) - c.g * 1.75, 0.); float k = pow(clamp(lum * 1.05, 0., 4.), 1.35) * .62; vec3 grey = vec3(.86, .88, 1.) * k + vec3(.004, .003, .009); grey *= 1. + (sg > 0. ? .12 : -.22) * uS; look1 = mix(grey, c * vec3(1.05, .55, .6), smoothstep(.04, .30, red) * .9); look1 = mix(look1, c * .9, smoothstep(.06, .35, vio) * .75); }
    look1 *= uDim; vec3 o = mix(c, look1, g);
    float tw = min(uSee * 4., 1.) * step(gap, .5);
    if (gap < 0.) { float d = -gap, v = N(vec3(q * 3.2 + vec2(uT * .12, 0.), uT * .25)).r, z = N(vec3(q * 9. - vec2(0., uT * .4), uT * .5 + v)).g; vec3 in1 = vec3(.004, .0, .003) + uCol * .10 * smoothstep(.05, .8, v + z * .8); o = in1; }
    float hw = .0022 + .0014 * n3, hot = smoothstep(hw, hw * .25, abs(gap)) * tw, glow = exp(-abs(gap) * 150.) * tw; float un = smoothstep(-.55, .35, n1 + n2 * .7); /* żar na brzegu nierówny */
    o += uCol * glow * .20 * un * max(g, .25); o = mix(o, mix(uCol, uHot, un) * (.42 + .48 * un), hot * (.35 + .65 * un));
    if (uWave > 0.) { float r = max(abs(dot(q, n0)) - .01, 0.) + (n1 * .10 + n2 * .05 + n3 * .02) * min(uWave * 3., 1.), f = uWave * 1.35 - r; float in1 = smoothstep(.0, .006, f); o = mix(o, raw, in1); float fr = exp(-abs(f) * 190.) * (1. - smoothstep(.55, 1., uWave)); o += mix(uCol, uHot, smoothstep(.4, 1., fr)) * fr * .40 * un; }
    gl_FragColor = vec4(o, 1.); }`;
let pass = null;
/** Jedno przejście na całą grę, zakładane przy pierwszym użyciu. Wyłącza się samo, gdy nic już nim nie steruje. */
function przejscie(G) {
  if (pass?.world === G.world) return pass;
  const mat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uN: { value: noise() }, uT: { value: 0 }, uHeat: { value: 1 }, uWild: { value: 0 }, uCol: { value: V(...P[0]) }, uHot: { value: V(...P[1]) }, uG: { value: 0 }, uS: { value: 0 }, uSee: { value: 0 }, uWave: { value: 0 }, uAsp: { value: 1 }, uDim: { value: 1 }, uA: { value: new THREE.Vector2(-.3, 0) }, uB: { value: new THREE.Vector2(.3, 0) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FS, depthTest: false, depthWrite: false });
  pass = G.world.post(new ShaderPass(mat)); pass.world = G.world; pass.enabled = false; const draw = pass.render.bind(pass);
  pass.render = (...a) => { const alive = pass.owner === G.spells.silence && !!pass.owner || G.fx.effects.includes(pass.fade); if (!alive) { pass.uniforms.uG.value = pass.uniforms.uS.value = pass.uniforms.uSee.value = pass.uniforms.uWave.value = 0; } draw(...a); if (!alive) pass.enabled = false; };
  return pass;
}
const ekran = (p, v) => v.set((p.x / innerWidth - .5) * innerWidth / innerHeight, .5 - p.y / innerHeight);
/** Rana w miejscu cięcia: języki czerwonego ognia wyrywają się po obu stronach linii, drzazgi żaru lecą wzdłuż niej. */
function rana(G, s, { H, n, w }) {
  const { boss, camera } = G, { A, B } = s.line, d = V().subVectors(B, A).normalize(), eye = V().subVectors(camera.position, boss.center).normalize(), nn = V().crossVectors(d, eye).normalize(), c = boss.center.clone().addScaledVector(eye, boss.radius * .7), len = boss.radius * 2.6, L = []; // linia przechodzi przez bossa tam, gdzie gracz ją narysował
  const off = V().subVectors(A, c); c.addScaledVector(nn, clamp(off.dot(nn), -boss.radius, boss.radius));
  for (let i = 0; i < n; i++) { const u = (i + rnd(.1, .9)) / n * 2 - 1, k = Math.sqrt(Math.max(.05, 1 - u * u)), sg = i % 2 ? 1 : -1; L.push({ p: c.clone().addScaledVector(d, u * len).addScaledVector(nn, sg * .1), d: nn.clone().multiplyScalar(sg * rnd(.6, 1.1)).addScaledVector(d, rnd(.2, .9)).normalize(), h: H * k * rnd(.4, 1.2), w: w * k * rnd(.7, 1.2), lag: (u + 1) * .03, life: rnd(.32, .6), lean: d.clone().multiplyScalar(.5) }); }
  jezyki(G, L, { pal: P, rate: 20, order: 5 }); const line = [-.8, -.4, 0, .4, .8].map((u) => c.clone().addScaledVector(d, u * len)); iskry(G, line, { n: 90, dir: d.clone().addScaledVector(eye, .5), speed: 24, up: 4, size: .4, life: .95, gravity: 15, pal: P, spread: .4 });
}
/** Linia na ekranie: czarne, ostre ostrze z rwącym się, rozżarzonym brzegiem; za krótka jest szara. Pod sztychem spala się lont: tyle zostało czasu. */
function linia(s, g, { ok, left }) {
  const a = s.from, k = innerHeight / 960; let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  if (a) {
    const dx = s.x - a.x, dy = s.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux, at = (l, o) => [a.x + ux * l + nx * o, a.y + uy * l + ny * o], n = Math.max(3, Math.round(len / (9 * k)));
    const shape = (w, jag, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(...at(-14 * k, 0)); for (const q of [1, -1]) for (let i = 1; i < n; i++) { const j = q > 0 ? i : n - i, u = j / n, h = w * k * Math.sin(Math.PI * Math.min(1, u * .96 + .02)) ** .55 * (1 + (R() - .5) * jag); g.lineTo(...at(u * len, q * h)); if (q > 0 && i === n - 1) g.lineTo(...at(len + 16 * k, 0)); } g.closePath(); g.fill(); };
    const t = Math.floor(s.t * 12) % 5; seed = 11 + t * 97;
    if (ok) { shape(10, 1.1, '#5c0a10cc'); shape(6.5, 1.0, '#e2331f'); shape(4.6, .7, '#ffb08a'); } else shape(6, .7, '#a7a3ad');
    shape(3.9, .55, '#050106');
    if (ok) { g.fillStyle = '#ff7a4e'; for (let i = 0; i < len / (26 * k); i++) { const l = R() * len, o = (R() < .5 ? 1 : -1) * (8 + R() * 16) * k, h = (4 + R() * 9) * k, v = R() * 1.2 - .6; g.beginPath(); g.moveTo(...at(l - h, o)); g.lineTo(...at(l, o + 1.4 * k)); g.lineTo(...at(l + h, o + v * h)); g.lineTo(...at(l, o - 1.4 * k)); g.fill(); } }
  }
  const x = s.x, y = s.y, W = 74 * k, yy = y + 34 * k, hot = left < .32, beat = 1 + .35 * s.pulse ** 2; // sztych i lont
  const tip = (r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.9); g.lineTo(x + r * .42, y); g.lineTo(x, y + r * 1.9); g.lineTo(x - r * .42, y); g.fill(); }; tip(13 * k * beat, '#0a0208'); tip(10 * k * beat, hot ? '#ff5a3c' : '#f3e9e6'); tip(4.5 * k, '#0a0208');
  g.fillStyle = '#080206cc'; g.beginPath(); g.moveTo(x - W - 5 * k, yy); g.lineTo(x, yy - 5.5 * k); g.lineTo(x + W + 5 * k, yy); g.lineTo(x, yy + 5.5 * k); g.fill(); const e = x - W + 2 * W * left; g.fillStyle = hot ? '#ff4a30' : '#e9dcd6'; g.beginPath(); g.moveTo(x - W, yy); g.lineTo(Math.min(x, e), yy - 3 * k * Math.min(1, left * 2)); g.lineTo(e, yy); g.lineTo(Math.min(x, e), yy + 3 * k * Math.min(1, left * 2)); g.fill();
  g.fillStyle = '#ff8a50'; for (let i = 0; i < 4; i++) { const h = (5 + R() * 9) * k; g.beginPath(); g.moveTo(e - 2 * k, yy); g.lineTo(e + (R() - .3) * 5 * k, yy - h); g.lineTo(e + 3 * k, yy); g.fill(); }
}
export const CISZA = {
  start(G, s) { const p = przejscie(G), u = p.uniforms; if (p.fade) { p.fade.dead = true; p.fade = null; } p.owner = s; p.enabled = true; u.uAsp.value = innerWidth / innerHeight; u.uG.value = u.uS.value = u.uSee.value = u.uWave.value = 0; u.uDim.value = 1; },
  draw(G, s, g, o) { const u = pass.uniforms; pass.enabled = true; u.uT.value = s.t; u.uG.value = sm(s.t, 0, .16); u.uDim.value = 1 + .10 * s.pulse; linia(s, g, o); },
  cut(G, s, A, B) { const u = pass.uniforms, r = s.cut.a.x <= s.cut.b.x; ekran(r ? s.cut.a : s.cut.b, u.uA.value); ekran(r ? s.cut.b : s.cut.a, u.uB.value); s.line = { A: A.clone(), B: B.clone() }; u.uG.value = 1; },
  hold(G, s, k) { const u = pass.uniforms; pass.enabled = true; u.uT.value += .016; u.uSee.value = Math.min(1, k / .16); u.uDim.value = lerp(.42, 1, sm(k, .06, .34)); const q = clamp((k - .16) / .5, 0, 1); u.uS.value = 1 - (1 - q) ** 3.2; },
  blow(G, s) { rana(G, s, { H: 4.2, n: 40, w: .40 }); const { boss, camera } = G, e = V().subVectors(camera.position, boss.center).normalize(); rozbryzg(G, boss.center.clone().addScaledVector(e, boss.radius * .7), e, { R: 3.2, n: 13, w: .36, life: .5, push: .4, pal: P }); },
  end(G, s) {
    if (!pass || pass.owner !== s) return; pass.owner = null; const u = pass.uniforms, cut = !!s.cut, S = u.uS.value, g0 = u.uG.value, dur = cut ? .42 : .16; if (cut && s.t < .4) { u.uG.value = u.uS.value = u.uSee.value = u.uWave.value = 0; pass.enabled = false; return; } // przerwane w połowie (reset, zmiana bossa): obraz wraca od razu
    pass.fade = G.fx.mesh(new THREE.Object3D(), dur, (k, dt) => { u.uT.value += dt; if (!cut) { u.uG.value = g0 * (1 - k); return; } const q = Math.min(1, k / .22); u.uS.value = S * ((1 - q) ** 2 - .16 * Math.sin(Math.PI * Math.min(1, Math.max(0, k - .16) / .2))); u.uWave.value = k < .12 ? 0 : 1.15 * ((k - .12) / .88) ** 1.2; if (k > .5) u.uSee.value = 1; });
  },
  /** Przejście rysuje się bez świateł, więc kompiluje się w pustej scenie. */
  probki(G) { const real = Object.getPrototypeOf(G); przejscie(real); real.world.compile(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pass.material), new THREE.Scene()); },
};
