import * as THREE from 'three';
import { ZAR, zestaw, jezyki, grot, pas, rozbryzg, iskry } from './rysy.js?v=cb0275b6';
import { GL, LOOK, noise } from './plomien.js?v=cb0275b6';

/**
 * Zryw: mag rozpada się w ogień, przelatuje jako smuga ognia i składa się z niego po drugiej stronie.
 * Wszystko jest ogniem z jego karku (rysy.js): rozdarcie, w którym znika, smuga, płonący ślad na posadzce i rozdarcie, z którego wychodzi.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a), { clamp, smoothstep: sm } = THREE.MathUtils;
const { ink, num, OUT } = zestaw;

/** Rozdarcie w kształcie oka: w środku czerń, w której coś się pali, brzeg rwie się w płomienie. */
export function eye() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), ink(ZAR, 'varying vec2 vP; void main(){ vP = (uv * 2. - 1.) * vec2(1.3, 2.1); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', `uniform float uOpen; varying vec2 vP; void main(){
    float y = clamp(vP.y / 1.75, -1., 1.), x = abs(vP.x + .10 * sin(vP.y * 2.6 + uT * 9.)), w = uOpen * .56 * pow(max(0., 1. - y * y), .85); if (w < .012) discard;
    float n1 = N(vec3(vP.x * 2.4, vP.y * 1.1 - uT * 2.6, 3.)).g, n2 = N(vec3(vP.x * 6.5 + n1 * 1.4, vP.y * 2.1 - uT * 4.6, 7.)).r, n3 = N(vec3(vP.x * 15. + n1 * 2.4, vP.y * 4.4 - uT * 7.5, 1.)).g, f = (w - x) * 1.7 + (n1 * .35 + n2 * .42 + n3 * .28) * min(1., uOpen * 1.6) - 2. * smoothstep(.80, 1., abs(vP.y) / 2.1) - 2. * smoothstep(.80, 1., abs(vP.x) / 1.3); if (f < 0.) discard;
    vec4 c = look(f, .25 + .3 * abs(y), n2, n3, .6 * exp(-f * 4.)); float a = 1. - exp(-c.a * .7); vec4 o = vec4(c.rgb * a, a); ${OUT}`, { uOpen: num() }));
  m.renderOrder = 2; return m;
}

/** Sylwetka maga z ognia: uK 0 = cały, 1 = rozwiany. Rozpad idzie od dołu i zwiewa strzępy w stronę uDir. */
export const widmo = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { uN: num(noise()), uHeat: num(), uWild: num(1), uK: num(), uFat: num(), uDir: { value: V() }, uCol: { value: V(...ZAR[0]) }, uHot: { value: V(...ZAR[1]) }, uT: num() },
  vertexShader: `uniform float uK, uFat, uT; uniform vec3 uDir; varying vec3 vW, vN, vE;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); float s = .5 + .5 * sin(w.y * 7. + w.x * 5. + uT * 9.) * sin(w.z * 6. - uT * 7.), go = smoothstep(s * .45, 1., uK);
      w.xyz += vN * uFat + (uDir * 1.5 + vec3(0., .9, 0.)) * go * go * (.5 + s); vE = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: GL + LOOK('uHot') + `uniform float uK; varying vec3 vW, vN, vE;
    void main(){ vec3 q = vec3(vW.x * 5., vW.y * 1.9 - uT * 4., vW.z * 5.); float n2 = N(q).r, n3 = N(q * vec3(2.6, 1.9, 2.6) + 7.).g, d = .5 + (n2 * .75 + n3 * .55) - uK * 1.15; if (d < 0.) discard; float f = 1. - abs(dot(normalize(vN), vE)), live = step(.001, uK);
      vec4 c = look(.12 + .5 * (1. - f), .2, n2 + .35 * f, n3 + .25 * f, max(live * exp(-d * 11.) * .9, .35 * f * f)); gl_FragColor = vec4(c.rgb, 1.); }`, // gdzie sylwetka się wypala, tam żar
});
/** Dwie kopie maga: jedna zostaje i płonie, druga składa się na końcu drogi. Powstają raz, na początku gry, i czekają ukryte na scenie. */
export function widma(G) {
  return G.player.look.widma ??= [0, 1].map(() => { const mat = widmo(), d = G.player.look.double(mat, (u) => { u.uTint.value.set(1, .62, 1.9); u.uFade.value = mat.uniforms.uK.value < .55 ? 1 : 0; }); d.m.traverse((o) => { if (o.isMesh) o.userData.shared = true; }); d.m.visible = false; G.scene.add(d.m); return d; });
}
/** Kopia w ułożeniu maga z tej chwili, widoczna także wtedy, gdy on sam jest ukryty. */
function pose(G, d) { G.player.look.match(d); d.m.visible = d.m.children[0].visible = true; }

/** from, to: skąd i dokąd, time: ile trwa droga. Rozdarcie na końcu widać od razu, więc wiadomo, gdzie mag się pojawi. */
export function openRift(G, from, to, time) {
  const { fx, world, camera, player } = G, a = from.clone().setY(from.y + 1.15), b = to.clone().setY(to.y + 1.2), dir = V().subVectors(to, from).setY(0), len = dir.length(); if (len > .01) dir.divideScalar(len); else dir.set(0, 0, -1);
  const face = (m) => { m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); }, behind = (p, k) => p.clone().addScaledVector(p.clone().sub(camera.position).setY(0).normalize(), k), low = Math.max(from.y, to.y) < .4, live = player?.look; // behind: trochę za magiem, patrząc od kamery

  // start: sylwetka zajmuje się ogniem i rozwiewa w stronę zrywu
  const gone = eye(); gone.position.copy(behind(a, .5));
  fx.mesh(gone, .26, (k, dt, m) => { const u = m.material.uniforms; u.uT.value += dt; u.uOpen.value = Math.min(1, .35 + k * 5) * (1 - sm(k, .35, 1)); face(m); });
  if (live) { const [d] = widma(G), u = d.mat.uniforms; pose(G, d); u.uDir.value.copy(dir); u.uFat.value = .015; fx.mesh(d.m, .24, (k, dt, m, e) => { u.uT.value += dt; u.uK.value = .10 + .90 * k; if (player.warpT > 1) e.dead = true; }); }
  jezyki(G, Array.from({ length: 9 }, (_, i) => ({ p: from.clone().add(V(rnd(-.28, .28), .1 + i * .19, rnd(-.28, .28))), d: dir.clone().multiplyScalar(.75).add(V(rnd(-.35, .35), .75, rnd(-.35, .35))).normalize(), h: rnd(.7, 1.35), w: rnd(.10, .16), lag: i * .008, life: rnd(.20, .32), lean: dir.clone().multiplyScalar(.5) })), { rate: 26 });

  // droga: smuga ognia i płonący ślad pod nią
  if (len > .5) {
    grot(G, a, b, { w: .46, len: len * .9, dur: time * .85, stay: .16 });
    if (low) pas(G, from.clone().addScaledVector(dir, .3), dir, { len: len - .3, H: .72, run: time * .7, life: .24, cool: 5, wide: .5 });
  }

  // koniec: rozdarcie otwiera się, sylwetka zbiera się z ognia, a potem ogień z niej spływa
  const exit = eye(); exit.position.copy(behind(b, .55)); let out = false;
  fx.mesh(exit, time + .24, (k, dt, m, e) => {
    const u = m.material.uniforms, q = e.t - time; u.uT.value += dt; face(m); u.uOpen.value = q < 0 ? .16 + .84 * clamp(1 + q / .10, 0, 1) : (1 - clamp(q / .22, 0, 1)) ** 1.4;
    if (q > -.07 && q < .14) world.setLens(b, .45, -.10 * (1 - Math.max(0, q) / .14), 1); if (k >= 1) world.setLens(null, 0, 0, 1); // tu przestrzeń się wybrzusza
    if (q > -.05 && !out) { out = true; rozbryzg(G, b, dir, { R: 1.25, n: 9, w: .13, life: .28, push: .7 }); iskry(G, b, { n: 14, dir, speed: 9, up: 3, size: .18, life: .5, gravity: 7, spread: .4 }); fx.light(b, 0x8a5cff, 34, .22); }
  });
  if (live) {
    const d = widma(G)[1], u = d.mat.uniforms; u.uDir.value.copy(dir).multiplyScalar(-1); d.m.visible = false;
    fx.mesh(d.m, time + .20, (_, dt, m, e) => { const q = e.t - time; u.uT.value += dt; if (player.warpT > 1) { e.dead = true; return; } if (q < -.10) { m.visible = false; return; } pose(G, d); u.uK.value = q < 0 ? .92 * (-q / .10) : .12 + .88 * q / .20; u.uFat.value = q < 0 ? .012 : .02 + q * .12; });
  }
}
