import * as THREE from 'three';
import { shared } from './fx.js?v=8f37c416';
import { play } from './audio.js?v=8f37c416';

/**
 * Odbicie maga: tarcza z run wyrasta przed nim w chwili wciśnięcia, a udane odbicie rozbija ją w odłamki,
 * sypie iskrami w stronę ciosu, błyska gwiazdą starcia i łukiem odtrącenia. Kostur: turkus ze złotymi runami, ostrze: chłodny turkus z bielą.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const LOOK = {
  staff: { rim: [.45, 2.4, 3.0], rune: [3.4, 2.4, .8], spark: [4.2, 3.0, 1.2], arc: [3.2, 2.3, .8], scale: [1.15, 1.15] },
  blade: { rim: [.6, 2.9, 3.4], rune: [2.6, 3.4, 3.6], spark: [3.6, 3.8, 3.4], arc: [.8, 3.0, 3.6], scale: [.8, 1.3] },
};

const WARD_FS = `uniform float uA, uT, uCrack; uniform vec3 uC, uR; varying vec2 vU;
float line(float d, float w) { return smoothstep(w, 0., abs(d)); }
void main() {
  vec2 p = vU * 2. - 1.; float r = length(p); if (r > 1.) discard;
  float a = atan(p.y, p.x), f = abs(fract(a * 48. / 6.2832) - .5);
  float rim = line(r - .95, .035) + line(r - .72, .018) * .9;
  float ticks = step(.43, f) * step(.76, r) * step(r, .9) * .7;
  float seg = floor(a * 14. / 6.2832 + uT * 1.6), glyph = step(.45, fract(sin(seg * 91.7) * 437.5)) * step(.79, r) * step(r, .87) * (.6 + .4 * sin(uT * 18. + seg));
  float h = 0.;
  for (int i = 0; i < 2; i++) { float rot = uT * (i == 0 ? .9 : -.7) + float(i) * 1.0472, m = mod(a - rot, 2.0944) - 1.0472; h += line(r - .36 / cos(m), .022); }
  float fill = smoothstep(1., .35, r) * .14 + exp(-r * r * 9.) * .35;
  float crack = uCrack * line(abs(fract(a * 7. / 6.2832 + sin(r * 11.) * .04) - .5) - .48, .03) * step(.15, r);
  vec3 col = uC * (rim + ticks + fill) + uR * (glyph + h * step(r, .72) + crack * 2.);
  gl_FragColor = vec4(col * uA, 1.);
}`;
const VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

/** Kierunek, w którym mag się zasłania: ku Królowi (bossowi), jeśli jest blisko, inaczej tam, gdzie patrzy kamera. */
function guardDir(G, p) {
  const B = G.boss, d = B && B.hp > 0 ? V(B.pos.x - p.pos.x, 0, B.pos.z - p.pos.z) : null;
  if (d && d.lengthSq() > .01 && d.length() < 30) return d.normalize();
  return V(-Math.sin(G.yaw), 0, -Math.cos(G.yaw));
}
const kind = (p) => (p.blade > .5 ? 'blade' : 'staff');

/** Tarcza z run przed magiem na czas okna odbicia. Zwraca efekt; parryBurst go rozbija. */
export function raiseWard(G, p, window = .26) {
  const L = LOOK[kind(p)], mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: VS, fragmentShader: WARD_FS,
    uniforms: { uA: { value: 0 }, uT: { value: Math.random() * 9 }, uCrack: { value: 0 }, uC: { value: new THREE.Vector3(...L.rim) }, uR: { value: new THREE.Vector3(...L.rune) } },
  });
  const m = new THREE.Mesh(shared('tarcza-odbicia', () => new THREE.CircleGeometry(1, 64)), mat); m.frustumCulled = false;
  const dur = window + .16, dir = guardDir(G, p);
  const e = G.fx.mesh(m, dur, (k, dt) => {
    const t = k * dur, grow = Math.min(1, t / .07), pop = 1 + Math.sin(Math.min(1, t / .12) * Math.PI) * .18;
    dir.lerp(guardDir(G, p), Math.min(1, dt * 12)).normalize();
    m.position.copy(p.center).addScaledVector(dir, .95).setY(p.center.y + .15); m.lookAt(m.position.clone().add(dir));
    m.scale.set(L.scale[0] * grow * pop, L.scale[1] * grow * pop, 1); m.rotateZ(t * 1.5);
    mat.uniforms.uT.value += dt; mat.uniforms.uA.value = (t < window ? .75 + .25 * Math.sin(t * 50) : Math.max(0, 1 - (t - window) / .16) * .6) * grow; // po oknie gaśnie z migotaniem
  });
  e.dir = dir; e.kind = kind(p);
  play('tarcza'); G.fx.burst(p.staffTip(), { n: 10, color: L.rim, speed: 3, size: .22, life: .25 });
  return e;
}

/** Gwiazda starcia: czteroramienny błysk narysowany raz na płótnie. */
let starTex = null;
function star() {
  if (starTex) return starTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.18, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter';
  for (const [w, l] of [[5, 64], [2.5, 46]]) for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2 + (l < 60 ? Math.PI / 4 : 0)); const lg = g.createLinearGradient(0, 0, l, 0); lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.restore(); }
  starTex = new THREE.CanvasTexture(c); return starTex;
}

/** Błysk na cały ekran: krótki, chłodny, od brzegów. */
function flash(color) {
  let el = document.getElementById('odbicie-blysk');
  if (!el) { el = document.createElement('div'); el.id = 'odbicie-blysk'; el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;mix-blend-mode:screen;opacity:0'; document.body.appendChild(el); }
  el.style.background = `radial-gradient(circle at 50% 55%, rgba(255,255,255,0) 0%, rgba(${color},0) 45%, rgba(${color},.3) 100%)`;
  el.animate([{ opacity: 1 }, { opacity: .55, offset: .25 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
}

/** Udane odbicie: rozbita tarcza, iskry w stronę ciosu, gwiazda, łuk odtrącenia, fale i krok w tył. */
export function parryBurst(G, p, from, ward) {
  const { fx } = G, K = ward?.kind ?? kind(p), L = LOOK[K];
  const dir = ward?.dir?.clone() ?? (from ? V(from.x - p.pos.x, 0, from.z - p.pos.z).normalize() : guardDir(G, p));
  const at = ward?.obj ? ward.obj.position.clone() : p.center.clone().addScaledVector(dir, .95);
  const up = V(0, 1, 0), side = V().crossVectors(up, dir).normalize();
  if (ward) { ward.obj.material.uniforms.uCrack.value = 1; fx.remove(ward); }

  // odłamki tarczy: trójkąty rozlatują się w jej płaszczyźnie i trochę w stronę ciosu, wirując
  const tri = shared('odlamek-tarczy', () => new THREE.BufferGeometry().setFromPoints([V(-.12, -.08, 0), V(.14, -.05, 0), V(0, .16, 0)]));
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * L.scale[1], o = at.clone().addScaledVector(side, Math.cos(a) * r * L.scale[0] / L.scale[1]).addScaledVector(up, Math.sin(a) * r);
    const v = V().addScaledVector(side, Math.cos(a) * (5 + Math.random() * 7)).addScaledVector(up, Math.sin(a) * (5 + Math.random() * 7) + 2).addScaledVector(dir, 2 + Math.random() * 6);
    const m = new THREE.Mesh(tri, new THREE.MeshBasicMaterial({ color: new THREE.Color(...(i % 3 ? L.rim : L.rune)), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(o); m.lookAt(o.clone().add(dir)); m.scale.setScalar(.7 + Math.random() * 1.1); const spin = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(30);
    fx.mesh(m, .55 + Math.random() * .3, (k, dt) => { v.y -= 16 * dt; v.multiplyScalar(1 - dt * 2.2); m.position.addScaledVector(v, dt); m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt; m.material.opacity = (1 - k) * (Math.sin(k * 60 + i) > -.4 ? 1 : .3); });
  }

  // iskry starcia: rozciągnięte wzdłuż lotu, w stożku ku napastnikowi i w górę
  const box = shared('iskra-odbicia', () => new THREE.BoxGeometry(.035, .035, 1).translate(0, 0, -.5));
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...L.spark), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 34; i++) {
    const s = 13 + Math.random() * 16, v = dir.clone().multiplyScalar(.55 + Math.random() * .5).addScaledVector(side, (Math.random() - .5) * 1.8).addScaledVector(up, Math.random() * 1.1 - .15).normalize().multiplyScalar(s);
    const m = new THREE.Mesh(box, sparkMat); m.userData.shared = true; m.position.copy(at); const life = .22 + Math.random() * .3;
    fx.mesh(m, life, (k, dt) => { v.y -= 22 * dt; v.multiplyScalar(1 - dt * 3); m.position.addScaledVector(v, dt); m.lookAt(m.position.clone().add(v)); m.scale.set(1, 1, Math.max(.05, v.length() * .028 * (1 - k))); });
  }
  fx.mesh(new THREE.Object3D(), .6, (k) => { sparkMat.opacity = 1 - k; if (k >= 1) sparkMat.dispose(); }); // wspólny materiał iskier gaśnie i znika razem z nimi

  // gwiazda starcia i miękka poświata
  for (const [s0, s1, dur, rot] of [[.3, 2.4, .2, .6], [.6, 3.0, .28, 0]]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: star(), color: new THREE.Color(...(rot ? [1.5, 1.5, 1.5] : L.rim)).multiplyScalar(rot ? 1 : .16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.copy(at); sp.geometry.userData.keep = true; /* siatka sprite'ów jest wspólna dla całej sceny */
    fx.mesh(sp, dur, (k) => { const g = k < .15 ? k / .15 : 1; sp.scale.setScalar(s0 + (s1 - s0) * g * (1 - k * .3)); sp.material.opacity = k < .15 ? 1 : (1 - k) / .85; sp.material.rotation = rot * k * 3; });
  }

  // łuk odtrącenia: półksiężyc światła zamiata przed magiem w stronę, w którą broń zbija cios
  const arcSide = Math.random() < .5 ? 1 : -1, arc = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.75, 40, 1, 0, Math.PI * .9), new THREE.MeshBasicMaterial({ color: new THREE.Color(...L.arc), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  arc.position.copy(at).addScaledVector(dir, -.4); const aim = arc.position.clone().add(dir);
  fx.mesh(arc, .3, (k) => { arc.lookAt(aim); arc.rotateZ(arcSide * (-1.2 + k * 2.4)); arc.scale.setScalar(1 + k * .6); arc.material.opacity = (1 - k) ** 1.5; });

  // fala w płaszczyźnie tarczy i na posadzce
  const wave = new THREE.Mesh(shared('pierscien-pion', () => new THREE.RingGeometry(.9, 1, 64)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...L.rim), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  wave.position.copy(at); wave.lookAt(at.clone().add(dir)); fx.mesh(wave, .35, (k) => { wave.scale.setScalar(1 + 2.4 * (1 - (1 - k) ** 3)); wave.material.opacity = (1 - k) ** 2 * .3; });
  fx.ring(p.pos, L.rim.map((c) => c * .35), 4.5, .4);
  fx.burst(at, { n: 24, color: L.rim.map((c) => c * .6), speed: 9, size: .25, life: .4 });
  fx.light(at, K === 'blade' ? 0x88ffff : 0xffd98a, 60, .25); fx.shake(.32);
  flash(K === 'blade' ? '120,240,255' : '255,210,120');

  // ciało: krok w tył od ciosu i ruch odtrącenia
  p.vel.x -= dir.x * 7; p.vel.z -= dir.z * 7; p.mPose = null; p.gesture?.(K === 'blade' ? 'odbiteO' : 'odbite');
  play('odbicie'); if (K === 'blade') play('zgrzyt');
}
