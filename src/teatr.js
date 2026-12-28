/**
 * Teatr Mistrza, arena Dyrygenta. Scena stoi w środku pustego teatru: dookoła podest orkiestry, za nim kulisy, maszyneria i głębia z kolejnymi ramami sceny,
 * a w powietrzu wiszą poprzedni dyrygenci. Prowadzą go dwie dłonie Mistrza (rece.js).
 * Sala niczego nie liczy: czyta takt, akt i miejsce Dyrygenta. Modele: modele/teatr.py i modele/rece.py. Wszystko powstaje przed walką.
 */
import * as THREE from 'three';
import { toon } from './toon.js?v=9235cfbd';
import { Rece, Threads } from './rece.js?v=9235cfbd';

const TAU = Math.PI * 2, { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, frac = (x) => ((x % 1) + 1) % 1;
const P = V(), Q = new THREE.Quaternion(), S = V(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), A = V(), B = V();
const COLORS = { drewno: 0x3a2622, deska: 0x2a1c20, zloto: 0x9c7230, kurtyna: 0x322a52, rabek: 0x7c5a28, zelazo: 0x34323e, lina: 0x7a6442, worek: 0x6a5842, malA: 0x20213a, malB: 0x34344f, malC: 0x4b4964, plotno: 0x5c5250, frak: 0x211c30, kosc: 0xb8ac90, szmata: 0x4a1220, tusz: 0x08070c, nic: 0x8c0c18, papier: 0x9c927c, lakier: 0x5a2618, swieca: 0xffffff };
const MOVED = ['kolo', 'tryb', 'worek', 'ciezar', 'las', 'miasto', 'fale', 'sztankiet', 'dawnyA', 'dawnyB', 'dawnyC', 'nogi', 'lampka'];

/** Skleja materiały jednej części w jedną bryłę. aK: x = tkanina, y = światło. */
function fuse(list) {
  const pos = [], nor = [], col = [], idx = [], k = [], c = new THREE.Color();
  for (const { geometry: g, mat } of list) { const p = g.attributes.position, n = g.attributes.normal, o = pos.length / 3; c.set(COLORS[mat] ?? 0xffffff); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); k.push(mat === 'kurtyna' || mat === 'rabek' ? 1 : 0, mat === 'swieca' ? 1 : 0); } for (const i of g.index.array) idx.push(i + o); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); for (const [n, a, m] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aK', k, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, m)); return g;
}

/** Jeden materiał całej sali: kreska z gry, ciepły odblask rampy u dołu, mrok pod stropem i kurtyna, która nasiąka krwią od góry. */
function fabric(U) {
  const m = toon({ color: 0xffffff, vertexColors: true, hatch: true, side: THREE.DoubleSide }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, U);
    s.vertexShader = `attribute vec2 aK; varying vec3 vW; varying vec2 vK; uniform float uT, uGust;\n${s.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      if (aK.x > .5) { float a = atan(wp.x, wp.z), low = 1. - smoothstep(-4., 60., wp.y), w = sin(uT * .55 + a * 9. + wp.y * .07) * .9 + sin(uT * .9 - a * 23.) * .4 + uGust * sin(uT * 3.1 + a * 31. + wp.y * .1) * 1.3; wp.xz *= 1. + w * low * .009; }
      vW = (modelMatrix * wp).xyz; vK = aK; vec4 mvPosition = modelViewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`)}`;
    s.fragmentShader = `varying vec3 vW; varying vec2 vK; uniform float uBlood, uLit, uRed; uniform vec3 uFoot, uEdge, uGlow, uPool; uniform vec4 uGhost[6];
      float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ${s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float wet = 0.;
      if (vK.x > .5) { float a = atan(vW.x, vW.z), run = nn(vec3(a * 26., vW.y * .035, 3.)) * 26. + nn(vec3(a * 70., vW.y * .05, 9.)) * 9., edge = 82. - uBlood * 124. + run; wet = smoothstep(edge, edge + 1.2, vW.y); // zacieki: krew schodzi nierówno, nitka po nitce
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .010, .020) * (.65 + .7 * nn(vec3(a * 40., vW.y * .08, 1.))), wet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .03, .04), wet * (1. - smoothstep(edge + 1.2, edge + 3., vW.y)) * step(.02, uBlood) * (1. - step(.99, uBlood))); }
      else diffuseColor.rgb *= mix(.72, 1.1, smoothstep(.36, .42, nn(vW * vec3(.5, .22, .5))));`).replace('#include <opaque_fragment>', `
      if (vK.y > .5) outgoingLight = uGlow; else {
        float r = length(vW.xz), low = 1. - smoothstep(-3., 24., vW.y);
        outgoingLight *= uLit * mix(1., .30, smoothstep(26., 70., vW.y)) * mix(1., .74, smoothstep(56., 100., r));
        outgoingLight += diffuseColor.rgb * uFoot * low * exp(-max(0., r - 33.) * .035);
        for (int i = 0; i < 6; i++) { float d = length(vW - uGhost[i].xyz); outgoingLight += diffuseColor.rgb * uPool * uGhost[i].w * (step(d, 6.5) * .5 + step(d, 11.) * .32 + step(d, 17.) * .2); }
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); outgoingLight += uEdge * smoothstep(.4, .65, rim) * (1. - vK.x * .55) * (1. - smoothstep(30., 70., vW.y)); }
      #include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => 'teatr'; return m;
}
/** Stożek światła: jasny tam, gdzie patrzy się przez niego na wylot. */
const beam = (r0, r1, h, soft) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uH: { value: h }, uS: { value: soft } },
  vertexShader: 'varying vec3 vN, vP; varying float vY; uniform float uH; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); vP = -m.xyz; vN = normalMatrix * normal; vY = position.y / uH; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform vec3 uC; uniform float uS; varying vec3 vN, vP; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(uC * f * f * (.25 + .75 * vY) * mix(1., smoothstep(0., .35, vY), uS) * smoothstep(5., 14., length(vP)), 1.); }' })); m.renderOrder = -1; m.frustumCulled = false; return m; };

const at = (a, r, y, s = 1, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(Math.sin(a) * r, y, Math.cos(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a + Math.PI + ry, rz, 'YXZ')), V(s, s, s));
const D = Math.PI / 180;

export class Teatr {
  constructor(scene, models) {
    const g = this.group = new THREE.Group(), sets = this.sets = {}; scene.add(g);
    this.U = { uT: { value: 0 }, uGust: { value: 0 }, uBlood: { value: 0 }, uLit: { value: 1 }, uRed: { value: 0 }, uFoot: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uPool: { value: new THREE.Color() }, uGhost: { value: [] } };
    const parts = {}; for (const o of models.teatr.children) { const [key, mat] = o.name.split('_'); (parts[key] ??= []).push({ geometry: o.geometry, mat }); } const mat = this.mat = fabric(this.U);
    const add = (key, list) => { const q = new THREE.InstancedMesh(fuse(parts[key]), mat, list.length); q.frustumCulled = false; list.forEach((m, i) => q.setMatrixAt(i, m)); if (MOVED.includes(key)) q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(q); sets[key] = q; return list; };
    const ring = Array.from({ length: 12 }, (_, i) => i * 30 * D), mirror = (l) => l.flatMap(([a, ...o]) => [[a, ...o], [a + 180, ...o]]); // sala jest taka sama z przodu i z tyłu, bo walka krąży dookoła

    add('podest', ring.map((a) => at(a, 0, 0))); add('zaplecze', ring.map((a) => at(a, 0, 0)));
    // głębia na wprost chóru: ramy sceny, coraz mniejsze i coraz dalej, a na końcu zorza
    this.ends = [0, Math.PI]; add('portal', this.ends.flatMap((a) => [[63, 1], [76, .84], [88, .7], [99, .58]].map(([r, s]) => at(a, r, -3 + 3 * s, s)))); add('feston', [...mirror([[30, 90], [60, 90], [90, 92], [120, 90], [150, 90]]).map(([a, r]) => at(a * D, r, 62)), ...this.ends.map((a) => at(a, 60, 60))]);
    this.dawn = new THREE.InstancedMesh(parts.zorza[0].geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uC; varying vec3 p; void main(){ float d = length(vec2(p.x / 20., (p.y - 4.) / 34.)), k = 1. - smoothstep(0., 1., d); gl_FragColor = vec4(uC * k * k * (.8 + .2 * smoothstep(.45, .5, sin(p.x * .9 + p.y * .12) * .5 + .5)), 1.); }' }), 2); this.dawn.frustumCulled = false; this.ends.forEach((a, i) => this.dawn.setMatrixAt(i, at(a, 103, 0, .95))); g.add(this.dawn);
    // kurtyny: proste zamykają widok, spięte otwierają go na głębię
    add('noga', [...mirror([[33, 84], [42, 88], [51, 84], [60, 88], [69, 84], [111, 84], [120, 88], [129, 84], [138, 88], [147, 84], [81, 94], [90, 96], [99, 94]]).map(([a, r], i) => at(a * D, r, 0, 1, (i % 3 - 1) * .06)), ...this.ends.flatMap((a) => [-1, 1].map((s) => at(a + s * 11 * D, 106, 0, 1)))]);
    add('spieta', mirror([[17, 66, 1], [-17, 66, -1], [76, 74, 1], [104, 74, -1]]).map(([a, r, s]) => at(a * D, r, 0, .96).multiply(new THREE.Matrix4().makeScale(-s, 1, 1))));
    // kulisy na szynach, trzy rzędy; w takt jeżdżą w przeciwne strony
    this.flats = { las: mirror([[30, 62], [47, 72], [154, 60]]), miasto: mirror([[39, 76], [138, 66], [126, 76]]), fale: mirror([[44, 56], [133, 54]]) }; for (const k in this.flats) add(k, this.flats[k].map(([a, r]) => at(a * D, r, 0)));
    // maszyneria po bokach: koło deptakowe, zębatki, wieże i przeciwwagi
    add('wieza', mirror([[71, 66], [109, 66]]).map(([a, r], i) => at(a * D, r, 0, 1, (i % 2 ? 1 : -1) * .2))); add('kozly', mirror([[90, 62]]).map(([a, r]) => at(a * D, r, 0)));
    this.wheels = mirror([[90, 62]]); add('kolo', this.wheels.map(() => M)); this.gears = mirror([[80.5, 63, 24.5, 1.15, 1], [82, 61, 13.8, .8, -1.44], [99, 63, 22, 1, -1], [97, 60, 33, .7, 1.6]]); add('tryb', this.gears.map(() => M));
    this.bags = [...mirror([[62, 58, 20], [78, 57, 30], [85, 54.5, 38], [102, 57, 26], [117, 58, 17], [24, 57, 31], [156, 56, 36]])].map(([a, r, y], i) => ({ a: a * D, r, y, ph: i * 1.9, d: i % 2 ? 1 : -1 })); add('worek', this.bags.map(() => M)); this.irons = mirror([[66, 57, 25], [96, 55, 40], [113, 57, 34]]).map(([a, r, y], i) => ({ a: a * D, r, y, ph: i * 2.3, d: i % 2 ? -1 : 1 })); add('ciezar', this.irons.map(() => M));
    add('ruszt', ring.map((a) => at(a + 15 * D, 38, 66))); add('krag', ring.flatMap((a) => [38, 60, 82].map((r) => at(a, 0, 66).multiply(new THREE.Matrix4().makeScale(r, 20, r)))));
    this.bars = mirror([[15, 54, 47], [45, 50, 43], [75, 52, 49], [105, 52, 44], [135, 50, 48], [165, 54, 43]]).map(([a, r, y], i) => ({ a: a * D, r, y, ph: i * 1.3 })); add('sztankiet', this.bars.map(() => M));
    add('rupA', mirror([[24, 55], [68, 53], [141, 56]]).map(([a, r], i) => at(a * D, r, 0, 1, i - 1))); add('rupB', mirror([[56, 54], [112, 53], [157, 55]]).map(([a, r], i) => at(a * D, r, 0, 1, 1 - i * .7)));
    this.ghosts = mirror([[21, 52.5], [90, 52], [150, 52]]); add('dyzurna', this.ghosts.map(([a, r]) => at(a * D, r, 0))); this.U.uGhost.value = this.ghosts.map(([a, r]) => new THREE.Vector4(Math.sin(a * D) * r, 9.2, Math.cos(a * D) * r, 1));
    // poprzedni dyrygenci
    this.dead = mirror([[-6, 57, 20, 'A', 1.5], [8, 70, 16, 'B', 1.45], [-4, 84, 19, 'C', 1.4], [29, 54, 22, 'C', 1.35], [52, 57, 17, 'A', 1.4], [70, 53, 28, 'B', 1.25], [97, 54, 19, 'A', 1.35], [122, 55, 25, 'C', 1.4], [147, 55, 18, 'B', 1.5]]).map(([a, r, y, k, s], i) => ({ a: a * D, r, y, k: 'dawny' + k, s, ph: i * 2.17, yaw: 0, jerk: 0, i, pts: [V(), V(), V()] }));
    for (const k of ['dawnyA', 'dawnyB', 'dawnyC']) add(k, this.dead.filter((d) => d.k === k).map(() => M)); add('nogi', this.dead.map(() => M)); { const n = {}; for (const d of this.dead) d.n = n[d.k] = (n[d.k] ?? -1) + 1; }
    this.foot = Array.from({ length: 44 }, (_, i) => { const a = (i + .5) / 44 * TAU; return { x: Math.sin(a) * 31.1, z: Math.cos(a) * 31.1, a, k: 1 }; }); add('lampka', this.foot.map(() => M));

    // reflektor idzie za nim, a dwa słabsze snopy za dłońmi
    this.spot = beam(1.6, 4.6, 56, 0); this.shafts = [0, 1].map(() => beam(5, 13, 74, 1)); g.add(this.spot, ...this.shafts);
    const n = 420, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 60; pos.set([Math.sin(a) * r, Math.random() * 34, Math.cos(a) * r], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: .1, transparent: true, opacity: .5, depthWrite: false })); g.add(this.dust);
    this.dust.material.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, 3.5);\n#include <logdepthbuf_vertex>'); }; // pyłek tuż przy kamerze nie może być wielkim kwadratem
    this.threads = new Threads(g, 20 + 40 + this.dead.length * 3); this.rece = new Rece(g, models.rece, this.threads, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const q = cv.getContext('2d'), rg = q.createRadialGradient(64, 64, 8, 64, 64, 64); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(.55, 'rgba(0,0,0,.75)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = rg; q.fillRect(0, 0, 128, 128);
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); this.shade.visible = false; g.add(this.shade); // cień spadającej dłoni w zakończeniu
    this.work = 0; this.reset(); this.set(false);
  }
  set(on) { this.group.visible = on; }
  /** Nowa walka: dłonie wracają nad scenę, kurtyna znowu jest sucha. */
  reset() { this.focus = null; this.stare = this.lull = this.free = 0; this.red = this.blood = this.cold = 0; this.gust = 0; this.shade.visible = false; this.rece.reset(); this.fresh = true; }

  /** boss podaje takt i miejsce; mood i dark jak w world.js. */
  update(dt, t, mood, dark, boss, cam) {
    if (!this.group.visible) return; const { U, sets } = this, G = boss?.G, fin = !!boss?.fin?.on, beat = boss?.beat ?? t * 2.4, scene = this.rece.mode === 'scena', act = scene ? 1 : boss?.hall ?? boss?.phase ?? 1, house = boss?.house ?? 0, f = frac(beat), go = (k) => (this.fresh ? 1 : 1 - Math.exp(-k * dt)), ult = G?.ult, taken = !!ult?.active && (ult.mode === 'launch' ? ult.t > .32 : ['combo', 'last', 'slam'].includes(ult.mode)); // batutę ma mag, więc dłonie nie mają czego prowadzić
    this.red += ((act === 2 || fin && act !== 3 ? 1 : 0) - this.red) * go(1.5); this.cold += ((act === 3 && !fin ? 1 : 0) - this.cold) * go(1.8); // krew schodzi z góry wolno, ale do końca aktu
    { const to = act >= 2 || fin ? 1 : 0, v = to > this.blood ? .22 : .8; this.blood = this.fresh ? to : this.blood + clamp(to - this.blood, -v * dt, v * dt); } this.gust = Math.max(0, this.gust - dt * .5); const c = this.cold, r = this.red, lull = 1 - this.lull * .9, dim = (1 - dark * .7) * (1 - house * .55) * lull;
    U.uT.value = t; U.uGust.value = this.gust + (act === 2 ? .35 * Math.exp(-f * 5) : 0); U.uBlood.value = this.blood; U.uRed.value = r; U.uLit.value = lerp(1.35, .40, c) * (1 - dark * .55) * (.35 + .65 * lull);
    U.uFoot.value.setRGB(lerp(.62, .85, r), lerp(.40, .16, r), lerp(.26, .10, r)).lerp(COLD, c).multiplyScalar(dim); U.uEdge.value.setRGB(lerp(.07, .13, r), lerp(.06, .02, r), lerp(.12, .025, r)).lerp(BLUE, c).multiplyScalar(1 - dark * .6);
    const flick = .9 + .07 * Math.sin(t * 11) + .04 * Math.sin(t * 27); U.uGlow.value.setRGB(3.2, lerp(1.7, .5, r), lerp(.62, .16, r)).lerp(ICE, c * .8).multiplyScalar(flick * (1 - dark * .55) * (.12 + .88 * lull)); U.uPool.value.setRGB(1.15, .66, .34).lerp(ICE2, c * .7).multiplyScalar(flick * (1 - dark * .5) * lerp(1, .8, r)); // lampy dyżurne palą się nawet w solo
    this.dawn.material.uniforms.uC.value.setRGB(lerp(.17, .30, r), lerp(.12, .035, r), lerp(.17, .03, r)).lerp(NIGHT, c).multiplyScalar((1 + .10 * Math.sin(t * .7)) * (1 - dark * .6) * lull);

    this.spot.material.uniforms.uC.value.setRGB(lerp(.15, .15, r), lerp(.125, .085, r), lerp(.10, .06, r)).lerp(SOLO, Math.max(c, house)).multiplyScalar(1 - dark * .8); const who = this.focus ?? boss?.pos; if (who) for (const k of 'xz') this.spot.position[k] += (who[k] - this.spot.position[k]) * go(7);
    const R = this.rece; R.freeze = taken ? 1 : 0; this.strings(dt, t, boss, beat, act, taken);
    R.update(dt, t, { boss: boss?.mesh?.visible || R.mode === 'scena' ? boss : null, cam: ult?.active ? G.player.pos : cam, act, final: fin && R.mode !== 'scena', close: fin ? clamp((boss.fin?.bars ?? 0) * .3 + smooth((beat - 24) / 16), 0, 1) : 0, beat });
    R.U.uLit.value = lerp(lerp(.92, .98, r), .8, c) * (1 - dark * .45) * (.85 + .15 * lull); R.U.uSoak.value = this.blood * lerp(.5, .72, c); R.U.uRim.value.setRGB(lerp(.10, .22, r), lerp(.09, .05, r), lerp(.17, .05, r)).lerp(BLUE2, c);
    R.hands.forEach((h, i) => { const m = this.shafts[i], p = h.mesh.position; m.visible = h.mesh.visible && !fin && !scene; m.position.set(p.x, p.y - 32, p.z); m.material.uniforms.uC.value.setRGB(lerp(.075, .07, r), lerp(.066, .030, r), lerp(.066, .026, r)).lerp(SHAFT, c).multiplyScalar((1 - dark * .8) * lull); });
    this.threads.u.uLit.value = lerp(1, .8, c) * (1 - dark * .3); this.threads.flush(t, G?.camera ?? this.cam ?? FALLBACK);

    // maszyneria: w walcu kręci się równo, w marszu skacze zapadką, w solo staje
    const speed = act === 1 ? .28 : act === 2 ? 1.5 * Math.exp(-f * 7) : .02; this.work += speed * dt * (1 - dark * .8) * (taken ? .1 : 1) * lull; const w = this.work;
    this.wheels.forEach(([a, d], i) => { this.put(sets.kolo, i, a * D, d, 13.4, 1, 0, (i ? -1 : 1) * w * .8); }); this.gears.forEach(([a, d, y, s, k], i) => this.put(sets.tryb, i, a * D, d, y, s, 0, k * w * 2.2 + i)); sets.kolo.instanceMatrix.needsUpdate = sets.tryb.instanceMatrix.needsUpdate = true;
    for (const [k, l] of [['worek', this.bags], ['ciezar', this.irons]]) { l.forEach((b, i) => this.put(sets[k], i, b.a, b.r, b.y + Math.sin(w * 1.3 + b.ph) * 7 * b.d, 1, w + b.ph, Math.sin(t * .8 + b.ph) * .02)); sets[k].instanceMatrix.needsUpdate = true; }
    { const n = Math.floor(beat / 3), k = n + smooth(frac(beat / 3) * 2.2), slide = act === 3 ? 1 : 1 - Math.abs((k % 2 + 2) % 2 - 1) * 2; this.slid = (this.slid ?? slide) + (slide - (this.slid ?? slide)) * go(3); let j = 0; for (const q in this.flats) { this.flats[q].forEach(([a, d], i) => { const s = (++j % 2 ? 1 : -1) * this.slid * 2.6 * lull; M.copy(at(a * D + s / d, d, 0)); sets[q].setMatrixAt(i, M); }); sets[q].instanceMatrix.needsUpdate = true; } }
    this.bars.forEach((b, i) => this.put(sets.sztankiet, i, b.a, b.r, b.y + Math.sin(t * .31 + b.ph) * .7 + c * 12 + (act === 2 ? Math.exp(-f * 6) * .5 : 0), 1, Math.sin(t * .37 + b.ph) * .03, Math.sin(t * .5 + b.ph) * .025)); sets.sztankiet.instanceMatrix.needsUpdate = true;
    this.hang(dt, t, beat, act, boss, taken);
    this.foot.forEach((l, i) => { const to = THREE.MathUtils.smoothstep(Math.hypot(cam.x - l.x, cam.y - .6, cam.z - l.z), 5, 8.5); l.k += (to - l.k) * go(10); E.set(0, l.a + Math.PI, 0); sets.lampka.setMatrixAt(i, M.compose(P.set(l.x, -1.4 * (1 - l.k), l.z), Q.setFromEuler(E), S.setScalar(1.15 * Math.max(.001, l.k)))); }); sets.lampka.instanceMatrix.needsUpdate = true; // lampka, w którą weszłaby kamera, chowa się pod krawędź
    this.dust.rotation.y = t * .012; this.dust.position.y = Math.sin(t * .2) * 1.2; this.dust.material.color.setRGB(lerp(.9, 1, r), lerp(.7, .3, r), lerp(.55, .25, r)).lerp(ICE2, c); this.fresh = false;
  }
  put(q, i, a, r, y, s, ry, rz) { E.set(0, a + Math.PI + ry, rz); q.setMatrixAt(i, M.compose(P.set(Math.sin(a) * r, y, Math.cos(a) * r), Q.setFromEuler(E), S.setScalar(s))); }

  /** Poprzedni dyrygenci kołyszą się bezwładnie, w marszu szarpie nimi każde uderzenie, a w solo wszyscy odwracają się do niego. */
  hang(dt, t, beat, act, boss, taken) {
    const f = frac(beat), who = this.focus ?? boss?.pos ?? P.set(0, 0, 0).clone();
    for (const d of this.dead) {
      const x = Math.sin(d.a) * d.r, z = Math.cos(d.a) * d.r, want = act === 3 || this.stare ? Math.atan2(who.x - x, who.z - z) : d.a + Math.PI + Math.sin(t * .17 + d.ph) * .8; d.yaw = this.fresh ? want : d.yaw + Math.atan2(Math.sin(want - d.yaw), Math.cos(want - d.yaw)) * (1 - Math.exp(-.8 * dt));
      const on = act === 2 && !taken && (Math.floor(beat) + d.i) % 2 === 0 ? Math.exp(-f * 4) : 0; d.jerk += (on - d.jerk) * (1 - Math.exp(-18 * dt)); const sx = Math.sin(t * .62 + d.ph) * .07 + d.jerk * .10, sz = Math.sin(t * .47 + d.ph * 1.7) * .09 + (act === 1 ? Math.sin(beat * Math.PI / 3 + d.ph) * .06 : 0), y = d.y + Math.sin(t * .4 + d.ph) * .5 + d.jerk * 1.3;
      E.set(sx, d.yaw, sz); M.compose(P.set(x, y, z), Q.setFromEuler(E), S.setScalar(d.s)); this.sets[d.k].setMatrixAt(d.n, M); E.set(-sx * 2.4 + Math.sin(t * .9 + d.ph) * .1 - d.jerk * .3, 0, -sz * 1.3); this.sets.nogi.setMatrixAt(d.i, M2.compose(P.set(0, .3, 0), Q.setFromEuler(E), S.setScalar(1)).premultiply(M));
      const id = 60 + d.i * 3; HOOKS[d.k].forEach((h, i) => { A.copy(h).applyMatrix4(M); B.set(x + (i - 1) * 1.6, 66, z + (i % 2) * 1.2); this.threads.set(id + i, A, B, { sag: 0, buzz: d.jerk * .25, w: .05, lit: .55 }); });
    }
    for (const k of ['dawnyA', 'dawnyB', 'dawnyC', 'nogi']) this.sets[k].instanceMatrix.needsUpdate = true;
  }
  /** Orkiestra też wisi na niciach: od rąk grajków pod strop. Gdy przestaje słuchać (free = 1), nici puszczają i opadają. */
  strings(dt, t, boss, beat, act, taken) {
    const L = boss?.players ?? []; for (let i = 0; i < 20; i++) for (const j of [0, 1]) {
      const id = 20 + i * 2 + j, p = L[i]; if (!p?.m.visible || this.free >= 1 || p.m.position.y < -3) { this.threads.hide(id); continue; }
      const s = j ? 1 : -1; A.copy(p.at[j]); p.m.localToWorld(A); const sn = Math.sin(p.a), cs = Math.cos(p.a); B.set(sn * (p.r + 9) + cs * s * 1.4, 62, cs * (p.r + 9) - sn * s * 1.4); if (this.free) B.lerpVectors(B, A, smooth(this.free)); this.threads.set(id, A, B, { sag: (1 - p.live) * 2 + (taken ? 3 : 0) + this.free * 9, buzz: p.hit * .25, w: .04 * (1 - this.free * .6), lit: .45 + .5 * p.live * (boss.section === p.kind ? 1.05 : .5) });
    }
  }
}
/** Gdzie nici trzymają poprzedników: [ręka, kark, ręka] w układzie modelu. */
const HOOKS = { dawnyA: [V(-3, 9.6, .6), V(0, 5.8, -.4), V(1.6, 5.4, 0)], dawnyB: [V(-4.9, 8, .5), V(0, 5.7, -.5), V(4.7, 9, .3)], dawnyC: [V(-1.6, 5.4, .2), V(0, 5.6, -.3), V(1.6, 5.4, .2)] };
const COLD = new THREE.Color(.10, .13, .22), BLUE = new THREE.Color(.05, .07, .13), BLUE2 = new THREE.Color(.20, .27, .42), ICE = new THREE.Color(.75, 1.0, 1.7), ICE2 = new THREE.Color(.42, .55, .85), NIGHT = new THREE.Color(.02, .028, .055), SOLO = new THREE.Color(.21, .23, .28), SHAFT = new THREE.Color(.05, .062, .09), FALLBACK = { fov: 65 };

/** Podłoga: stare deski teatru ułożone w sześciokąt, wytarte środkiem, z zapadniami i wpuszczonymi nićmi. Ciemna i spokojna, żeby fale i pola ataku było widać. */
export function deski() {
  const size = 2048, c = size / 2, make = () => { const cv = document.createElement('canvas'); cv.width = cv.height = size; return [cv, cv.getContext('2d')]; }, [colorCv, g] = make(), [glowCv, e] = make(), xy = (a, r) => [c + Math.sin(a) * r * c, c + Math.cos(a) * r * c];
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, line = (k, pts, w, s) => { k.lineWidth = w; k.strokeStyle = s; k.beginPath(); pts.forEach((p, i) => (i ? k.lineTo(...p) : k.moveTo(...p))); k.stroke(); };
  g.fillStyle = '#0a070b'; g.fillRect(0, 0, size, size); e.fillStyle = '#000'; e.fillRect(0, 0, size, size); g.lineCap = e.lineCap = 'round';
  for (let q = 0; q < 6; q++) { // sześć pól desek, każde w poprzek do środka
    g.save(); g.translate(c, c); g.rotate(q / 6 * TAU); g.beginPath(); g.moveTo(0, 0); g.lineTo(-size * .5774, size); g.lineTo(size * .5774, size); g.closePath(); g.clip();
    for (let y = 0, i = 0; y < c * 1.02; y += 33, i++) { let x = -c * .62 - rnd() * 200; while (x < c * .62) { const L = 170 + rnd() * 270, worn = Math.max(0, 1 - Math.abs(y / c - .42) * 2.6); g.fillStyle = `hsl(${288 + rnd() * 50}, ${9 + rnd() * 9}%, ${13.5 + rnd() * 7 + worn * 4}%)`; g.fillRect(x, y, L - 4, 29.5);
      g.globalAlpha = .35; for (let j = 0; j < 3; j++) line(g, [[x + 6, y + 6 + j * 8 + rnd() * 3], [x + L * .5, y + 5 + j * 8 + rnd() * 6], [x + L - 10, y + 6 + j * 8 + rnd() * 3]], 1.4, rnd() < .6 ? '#07050a' : '#5a4652'); g.globalAlpha = 1; for (const n of [12, L - 16]) for (const m of [8, 21]) { g.fillStyle = '#4a3b42'; g.beginPath(); g.arc(x + n, y + m, 2.3, 0, TAU); g.fill(); } x += L; } }
    g.restore(); line(g, [[c, c], xy(q / 6 * TAU + Math.PI / 6, .95)], 9, '#070509');
  }
  for (const [a, r, w, h] of [[.5, .5, .13, .09], [2.6, .56, .12, .12], [4.4, .48, .15, .08]]) { // zapadnie z okuciami
    g.save(); g.translate(...xy(a, r)); g.rotate(-a); const W = w * c, H = h * c; g.lineWidth = 9; g.strokeStyle = '#060408'; g.strokeRect(-W, -H, W * 2, H * 2); g.lineWidth = 3; g.strokeStyle = '#5b4a3c'; g.strokeRect(-W - 8, -H - 8, W * 2 + 16, H * 2 + 16); g.fillStyle = '#3c343c'; for (const s of [-1, 1]) { g.fillRect(s * W * .6 - 15, -H - 12, 30, 40); g.fillRect(s * W * .6 - 15, H - 28, 30, 40); } g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.lineWidth = 6; g.strokeStyle = '#4e444a'; g.stroke(); g.restore(); }
  g.globalAlpha = .85; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(g, Array.from({ length: 30 }, (_, j) => xy(a + .55 * (j / 29) ** 1.4 + .012 * Math.sin(j * 1.9 + i), .09 + .84 * j / 29)), 4.5, '#53202a'); } g.globalAlpha = 1; // wpuszczone nici: przygaszone, żeby nie udawały znaczników
  for (const r of [.09, .62]) { g.lineWidth = 7; g.strokeStyle = '#533a20'; g.beginPath(); g.arc(c, c, r * c, 0, TAU); g.stroke(); }
  g.globalAlpha = .3; for (let i = 0; i < 1300; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * .93, [x, y] = xy(a, r), b = a + Math.PI / 2 + (rnd() - .5) * 1.6, l = 12 + rnd() * 80; line(g, [[x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]], 1 + rnd() * 1.8, rnd() < .62 ? '#030204' : '#7c6874'); } // ślady butów i obcasów
  g.globalAlpha = .16; for (let i = 0; i < 90; i++) { const [x, y] = xy(rnd() * TAU, Math.sqrt(rnd()) * .9); g.fillStyle = rnd() < .8 ? '#050307' : '#3c0f16'; g.beginPath(); g.ellipse(x, y, 20 + rnd() * 70, 12 + rnd() * 40, rnd() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.lineWidth = 38; g.strokeStyle = '#6f5024'; g.beginPath(); g.arc(c, c, c * .972, 0, TAU); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#080507'; for (const r of [.952, .992]) { g.beginPath(); g.arc(c, c, c * r, 0, TAU); g.stroke(); } for (let i = 0; i < 72; i++) { const [x, y] = xy(i / 72 * TAU, .972); g.fillStyle = '#a9813f'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
  e.lineWidth = 8; e.strokeStyle = '#fff'; e.beginPath(); e.arc(c, c, c * .985, 0, TAU); e.stroke(); e.lineWidth = 2.5; e.strokeStyle = '#6a6a6a'; for (const r of [.09, .62]) { e.beginPath(); e.arc(c, c, c * r, 0, TAU); e.stroke(); }
  const tex = (cv) => { const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; }; return { map: tex(colorCv), glow: tex(glowCv) };
}
