import * as THREE from 'three';
import { toon } from './toon.js?v=8f37c416';
import { fuse } from './orkiestra.js?v=8f37c416';

const TAU = Math.PI * 2, N = 24, FRONT = 52, { clamp, lerp } = THREE.MathUtils;
const GLOW = { swieca: [3.4, 1.7, .5], oczy: [2.6, .5, .2], oko: [3.6, .75, .18] };
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4();

/** Kolory widowni bez światła sceny: od dołu toną w ciemności, a przy świecach są cieplejsze. */
function plush() {
  const m = toon({ color: 0xffffff, vertexColors: true, hatch: true }), base = m.onBeforeCompile, show = { value: 1 };
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.uShow = show;
    s.vertexShader = `varying vec3 vW;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;`)}`;
    s.fragmentShader = `varying vec3 vW; uniform float uShow;\n${s.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * vec3(1., .55, .25) * .22 * smoothstep(-14., 8., vW.y);
      outgoingLight *= mix(.18, 1., smoothstep(-30., 4., vW.y)) * mix(1., .55, smoothstep(22., 52., vW.y)) * uShow;
      #include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => 'opera'; return { m, show };
}

/** Opera Ciszy: widownia dookoła sceny, po obu stronach organy z wielkim metronomem, który wybija takt. */
export class Opera {
  constructor(scene, model) {
    const g = this.group = new THREE.Group(), { m: mat, show } = plush(), sets = {}; scene.add(g); this.show = show; this.beat = 0; this.red = 0;
    for (const o of model.children) { const [part, name] = o.name.split('_'), key = part === 'zyrandol' && name === 'zelazo' ? 'lina' : part, s = (sets[key] ??= { body: [] }); if (GLOW[name]) (s[name] ??= []).push({ geometry: o.geometry, mat: name }); else s.body.push({ geometry: o.geometry, mat: name }); }
    this.glow = Object.fromEntries(Object.keys(GLOW).map((k) => [k, new THREE.MeshBasicMaterial()]));
    const add = (key, list) => { // list: macierze kolejnych kopii
      const out = []; for (const k in sets[key]) { const q = new THREE.InstancedMesh(fuse(sets[key][k]), this.glow[k] ?? mat, list.length); q.frustumCulled = false; list.forEach((m4, i) => q.setMatrixAt(i, m4)); g.add(q); out.push(q); } return out;
    };
    const at = (a, r, y, s = 1, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a + Math.PI + ry, rz, 'YXZ')), new THREE.Vector3().setScalar(s));

    // organy zajmują po pięć segmentów z dwóch stron, resztę okręgu loże
    const bays = Array.from({ length: N }, (_, i) => i).filter((i) => { const d = Math.min(i, N - i), e = Math.abs(i - N / 2); return d > 2 && e > 2; }).map((i) => i / N * TAU);
    add('loza', bays.map((a) => at(a, FRONT, 0)));
    this.ends = [0, Math.PI]; add('organy', this.ends.map((a) => at(a, 51, 0, 1)));
    this.pend = add('wahadlo', this.ends.map(() => new THREE.Matrix4()));
    add('kurtyna', bays.filter((a) => [3, N / 2 - 3, N / 2 + 3, N - 3].some((i) => Math.abs(a - i / N * TAU) < .01)).map((a) => { const side = Math.sin(a) > 0 === Math.cos(a) > 0 ? -1 : 1; return at(a + side * .155, 48, 0); }));
    add('zebro', Array.from({ length: 12 }, (_, i) => new THREE.Matrix4().makeRotationY((i + .5) / 12 * TAU)));
    this.foot = Array.from({ length: 44 }, (_, i) => { const a = (i + .5) / 44 * TAU; return { x: Math.sin(a) * 31.1, z: Math.cos(a) * 31.1, a, k: 1 }; }); this.footSets = add('lampka', this.foot.map(() => new THREE.Matrix4()));
    add('falbana', [new THREE.Matrix4()]);
    this.lamps = Array.from({ length: 9 }, (_, i) => { const a = (i + .5) / 9 * TAU + .1, mid = i === 8; return { a, r: mid ? 0 : i % 2 ? 43 : 39, y: mid ? 33 : 17 + (i * 7 % 5) * 2.2, s: mid ? 2.1 : .85 + (i % 3) * .2, ph: i * 1.7 }; });
    this.lampSets = add('zyrandol', this.lamps.map(() => new THREE.Matrix4())); this.ropeSets = add('lina', this.lamps.map(() => new THREE.Matrix4()));
    this.drop = this.stare = this.lull = this.tug = 0; this.broken = this.fray = false; this.focus = null; // finał: o ile spadł środkowy żyrandol, jak mocno patrzy widownia i w kogo świeci reflektor
    this.crowd = []; // po czterech widzów w każdej loży na każdym piętrze, gdzieniegdzie puste miejsce
    for (const a of bays) for (const y of [-9, 2.5, 14]) for (let j = 0; j < 4; j++) if (Math.random() > .14) this.crowd.push({ a, y: y + 1.35 + Math.random() * .4, x: (j - 1.5) * 2.5 + (Math.random() - .5) * .9, z: -1.1 - Math.random() * 1.8, s: 1 + Math.random() * .25, ph: Math.random() * TAU, off: Math.random() < .5 ? 1 : 0 });
    this.crowdSets = add('widz', this.crowd.map(() => new THREE.Matrix4()));

    // snop światła z dziury w stropie, idzie za Dyrygentem
    this.spot = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 4.6, 56, 40, 1, true).translate(0, 28, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vN, vP; varying float vY; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); vP = -m.xyz; vN = normalMatrix * normal; vY = position.y / 56.; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform vec3 uC; varying vec3 vN, vP; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(uC * f * f * (.25 + .75 * vY) * smoothstep(5., 14., length(vP)), 1.); }' }));
    this.spot.renderOrder = -1; // rysuje się przed innymi przezroczystymi rzeczami, żeby nie rozjaśniał czarnego słońca (Zaćmienie)
    this.spot.frustumCulled = false; g.add(this.spot);
    // drobinki kurzu w świetle świec
    const n = 260, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 46; pos.set([Math.sin(a) * r, Math.random() * 26, Math.cos(a) * r], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(1, .62, .3), size: .09, transparent: true, opacity: .55, depthWrite: false })); g.add(this.dust);
    this.set(false);
  }
  set(on) { this.group.visible = on; }

  /** boss podaje takt i miejsce, w które świeci reflektor; mood i dark jak w world.js. */
  update(dt, t, mood, dark, boss, cam) {
    if (!this.group.visible) return; const beat = boss?.beat ?? t * 2.4, act = (boss?.hall ?? boss?.phase) === 2 ? 1 : 0, house = boss?.house ?? 0, f = ((beat % 1) + 1) % 1; this.red += (act - this.red) * (1 - Math.exp(-1.5 * dt));
    const flick = .88 + .08 * Math.sin(t * 11) + .04 * Math.sin(t * 27), dim = (1 - dark * .72) * (1 - house * .86);
    for (const k in GLOW) { const c = GLOW[k], r = k === 'swieca' ? this.red : 0, w = (k === 'swieca' ? flick * dim : k === 'oko' ? (.75 + .5 * (1 - f)) * (1 - this.lull) : 1 + this.stare * 1.2); this.glow[k].color.setRGB(c[0] * w, lerp(c[1], .45, r) * w * (1 - dark * .6), lerp(c[2], .16, r) * w); }
    this.show.value = (1 - dark * .62) * (1 - house * .62);
    this.spot.material.uniforms.uC.value.setRGB(lerp(.20, .30, this.red), lerp(.145, .035, this.red), lerp(.08, .03, this.red)).lerp(SOLO, house).multiplyScalar(1 - dark * .8);
    const who = this.focus ?? boss?.pos; if (who) { this.spot.position.x += (who.x - this.spot.position.x) * (1 - Math.exp(-7 * dt)); this.spot.position.z += (who.z - this.spot.position.z) * (1 - Math.exp(-7 * dt)); }
    const sw = Math.cos(beat * Math.PI) * .30; // oba metronomy wybijają ten sam takt co jego głowa
    this.ends.forEach((a, i) => { E.set(0, a + Math.PI, 0); M.compose(P.set(0, -1.6, 10), Q.setFromEuler(E), S.setScalar(1)); const r = 51 - 10.2; M.setPosition(Math.sin(a) * r, -1.6, Math.cos(a) * r); R.makeRotationZ(sw); M.multiply(R); for (const q of this.pend) q.setMatrixAt(i, M); }); for (const q of this.pend) q.instanceMatrix.needsUpdate = true;
    this.foot.forEach((l, i) => { // lampka, w którą weszłaby kamera, chowa się pod krawędź
      const to = THREE.MathUtils.smoothstep(Math.hypot(cam.x - l.x, cam.y - .6, cam.z - l.z), 5, 8.5); l.k += (to - l.k) * (1 - Math.exp(-10 * dt));
      E.set(0, l.a, 0); M.compose(P.set(l.x, -1.4 * (1 - l.k), l.z), Q.setFromEuler(E), S.setScalar(1.15 * Math.max(.001, l.k))); for (const q of this.footSets) q.setMatrixAt(i, M);
    }); for (const q of this.footSets) q.instanceMatrix.needsUpdate = true;
    this.lamps.forEach((l, i) => { const pull = i === 8 ? this.tug : 0; E.set(Math.sin(t * .5 + l.ph) * .05 + Math.sin(t * 8) * .05 * pull, l.ph + t * .03, Math.cos(t * .43 + l.ph) * .05 + Math.sin(t * 6.3) * .06 * pull); M.compose(P.set(Math.sin(l.a) * l.r, l.y, Math.cos(l.a) * l.r), Q.setFromEuler(E), S.setScalar(l.s)); R.copy(M); if (i === 8 && this.fray) R.compose(P.set(0, l.y + 14, 0), Q.identity(), S); for (const q of this.ropeSets) q.setMatrixAt(i, R); if (i === 8 && this.drop) { E.set(this.broken ? .16 : Math.sin(t * 7) * .05, l.ph + t * .03, this.broken ? .24 : Math.sin(t * 5) * .07); M.compose(P.set(0, l.y - this.drop, 0), Q.setFromEuler(E), S.setScalar(l.s)); } for (const q of this.lampSets) q.setMatrixAt(i, M); }); for (const q of [...this.lampSets, ...this.ropeSets]) q.instanceMatrix.needsUpdate = true;
    this.crowd.forEach((c, i) => { // kołyszą się w walcu, a w marszu co drugi podskakuje na przemian
      const sway = Math.sin(beat * Math.PI / 1.5 + c.a) * .07, bob = act ? Math.abs(Math.sin((beat + c.off) * Math.PI / 2)) ** 6 * .45 : Math.max(0, 1 - f * 2.5) * .10, sn = Math.sin(c.a), cs = Math.cos(c.a), r = FRONT - c.z; E.set(.10, c.a + Math.PI, sway * (1 - this.red * .6));
      for (const q of this.crowdSets) q.setMatrixAt(i, M.compose(P.set(sn * r - cs * c.x, c.y + bob + this.stare * .45, cs * r + sn * c.x), Q.setFromEuler(E), S.setScalar(c.s)));
    }); for (const q of this.crowdSets) q.instanceMatrix.needsUpdate = true;
    this.dust.rotation.y = t * .012; this.dust.position.y = Math.sin(t * .2) * 1.2;
  }
}
const R = new THREE.Matrix4(), SOLO = new THREE.Color(.25, .225, .21);

/** Podłoga sceny: hebanowy parkiet, dookoła klawiatura, a w środku pięciolinia zwinięta w krąg i tarcza metronomu. */
export function stageTextures() {
  const size = 2048, c = size / 2, make = () => { const cv = document.createElement('canvas'); cv.width = cv.height = size; return [cv, cv.getContext('2d')]; }, [colorCv, g] = make(), [glowCv, e] = make();
  g.fillStyle = '#150d12'; g.fillRect(0, 0, size, size); e.fillStyle = '#000'; e.fillRect(0, 0, size, size);
  const pie = (k, r0, r1, a0, a1) => { k.beginPath(); k.arc(c, c, r1 * c, a0, a1); k.arc(c, c, r0 * c, a1, a0, true); k.closePath(); };
  const rings = [0, .13, .25, .37, .49, .61, .73, .86];
  for (let i = 0; i < rings.length - 1; i++) { // klepki ułożone w jodełkę, w każdym kręgu w drugą stronę
    const n = 10 + i * 12, r0 = rings[i], r1 = rings[i + 1];
    for (let j = 0; j < n; j++) {
      const a = j / n * TAU, w = TAU / n, tilt = (i % 2 ? 1 : -1) * w * .9; g.beginPath(); for (let q = 0; q <= 6; q++) { const k = q / 6, r = lerp(r0, r1, k) * c, b = a + tilt * k; g.lineTo(c + Math.cos(b) * r, c + Math.sin(b) * r); } for (let q = 6; q >= 0; q--) { const k = q / 6, r = lerp(r0, r1, k) * c, b = a + w + tilt * k; g.lineTo(c + Math.cos(b) * r, c + Math.sin(b) * r); } g.closePath();
      g.fillStyle = `hsl(${344 + Math.random() * 22}, ${20 + Math.random() * 10}%, ${12.5 + Math.random() * 8}%)`; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b060a'; g.stroke();
    }
  }
  g.globalAlpha = .22; for (let i = 0; i < 2600; i++) { const a = Math.random() * TAU, r = Math.random() * .86 * c, l = 12 + Math.random() * 60, b = a + (Math.random() - .5) * .3; g.strokeStyle = Math.random() < .7 ? '#050205' : '#6b4450'; g.lineWidth = 1 + Math.random() * 1.5; g.beginPath(); g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); g.lineTo(c + Math.cos(a) * r + Math.cos(b) * l, c + Math.sin(a) * r + Math.sin(b) * l); g.stroke(); } g.globalAlpha = 1;
  const circle = (k, r, w, s) => { k.strokeStyle = s; k.lineWidth = w; k.beginPath(); k.arc(c, c, r * c, 0, TAU); k.stroke(); };
  // klawiatura dookoła sceny
  const K = 112; for (let i = 0; i < K; i++) { const a = i / K * TAU; pie(g, .875, .962, a, a + TAU / K); g.fillStyle = `hsl(36, 18%, ${43 + Math.random() * 6}%)`; g.fill(); g.lineWidth = 4; g.strokeStyle = '#120a0e'; g.stroke(); }
  for (let i = 0; i < K; i++) if (![2, 6].includes(i % 7)) { const a = (i + 1) / K * TAU; pie(g, .909, .962, a - .0155, a + .0155); g.fillStyle = '#0d070b'; g.fill(); }
  for (const r of [.870, .968]) circle(g, r, 13, '#8d6224'); for (const r of rings.slice(1, 7)) circle(g, r, 5, '#5d3f1c');
  // świecące złoto: krawędź, pięciolinia z nutami i podziałka metronomu
  circle(e, .985, 9, '#fff'); for (let i = 0; i < 5; i++) circle(e, .625 + i * .021, 2.6, '#c9c9c9');
  const tune = [0, 2, 4, 3, 1, 2, 5, 4, 3, 5, 7, 6, 4, 2, 3, 1]; e.fillStyle = e.strokeStyle = '#fff';
  for (let i = 0; i < 32; i++) { if (i % 8 === 7) { const a = (i + .5) / 32 * TAU; e.lineWidth = 4; e.beginPath(); e.moveTo(c + Math.cos(a) * .625 * c, c + Math.sin(a) * .625 * c); e.lineTo(c + Math.cos(a) * .709 * c, c + Math.sin(a) * .709 * c); e.stroke(); continue; }
    const a = (i + .5) / 32 * TAU, r = .622 + tune[i % 16] * .0105; e.save(); e.translate(c, c); e.rotate(a + Math.PI / 2); e.translate(0, -r * c); e.save(); e.rotate(-.4); e.beginPath(); e.ellipse(0, 0, 15, 10, 0, 0, TAU); if (i % 4 === 3) { e.lineWidth = 4; e.stroke(); } else e.fill(); e.restore(); e.lineWidth = 4; e.beginPath(); e.moveTo(13, -3); e.lineTo(13, -68); if (i % 4 === 1) e.quadraticCurveTo(34, -48, 26, -24); e.stroke(); e.restore(); }
  for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, big = i % 5 === 0; e.lineWidth = big ? 7 : 3; e.beginPath(); e.moveTo(c + Math.cos(a) * .315 * c, c + Math.sin(a) * .315 * c); e.lineTo(c + Math.cos(a) * (big ? .365 : .338) * c, c + Math.sin(a) * (big ? .365 : .338) * c); e.stroke(); }
  circle(e, .305, 4, '#fff'); circle(e, .375, 3, '#bbb');
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, long = i % 3 === 0 ? .285 : .20; e.beginPath(); e.moveTo(c + Math.cos(a - .10) * .085 * c, c + Math.sin(a - .10) * .085 * c); e.lineTo(c + Math.cos(a) * long * c, c + Math.sin(a) * long * c); e.lineTo(c + Math.cos(a + .10) * .085 * c, c + Math.sin(a + .10) * .085 * c); e.lineWidth = 4; e.stroke(); }
  e.lineWidth = 5; e.beginPath(); e.ellipse(c, c, 62, 44, 0, 0, TAU); e.stroke(); e.beginPath(); e.ellipse(c, c, 10, 36, 0, 0, TAU); e.fill(); // oko wahadła
  const tex = (cv) => { const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; }; return { map: tex(colorCv), glow: tex(glowCv) };
}
