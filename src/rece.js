/**
 * Mistrz: dwie olbrzymie dłonie w przetartych rękawicach, które prowadzą Dyrygenta na czerwonych niciach.
 * Stoją zawsze po drugiej stronie Dyrygenta niż kamera, za orkiestrą, więc niczego nie zasłaniają. Niczego też nie liczą: czytają pozę i zamach Dyrygenta, a gest robią trochę przed nim.
 * Model: modele/rece.py (jedna dłoń, druga to jej odbicie). Kości i wagi powstają tutaj, z tych samych liczb co w skrypcie.
 */
import * as THREE from 'three';
import { toon } from './toon.js?v=cb0275b6';

const { clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2, V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FINGERS = [[3.3, 9.0, 4.7, 3.3, 2.6, 1.10, .16], [1.14, 9.7, 5.3, 3.8, 2.8, 1.15, .035], [-1.12, 9.4, 4.9, 3.5, 2.7, 1.10, -.10], [-3.2, 8.4, 3.9, 2.7, 2.3, .96, -.25]];
const THUMB = { p: V(2.7, 2.4, .7), d: V(.72, .62, .32).normalize(), L: [4.6, 3.6, 2.9], r: 1.34 };
/** Palce: [kciuk, wskazujący, środkowy, serdeczny, mały]; p nasada, d kierunek, a oś zginania. */
const CHAINS = [{ ...THUMB, a: V().crossVectors(THUMB.d, V(-.75, .25, .6)).normalize() }, ...FINGERS.map(([x, y, a, b, c, r, sp]) => { const d = V(Math.sin(sp), Math.cos(sp), 0); return { p: V(x, y, -.1), d, L: [a, b, c], r, a: V().crossVectors(d, V(0, 0, 1)).normalize() }; })];
const COLORS = { rekawica: 0xcdbfa6, lata: 0x9a8a78, szew: 0x1d1218, sciegno: 0x8e0a16, rdzen: 0x070205, zelazo: 0x4a4656, mankiet: 0xa89a86, rekaw: 0x1c1730, nic: 0x96101c, zloto: 0x9a6c26 };
/** Ile każdy materiał świeci sam z siebie i czy jest płótnem (plamy, przetarcia). */
const GLOW = { sciegno: .5, nic: .55 }, CLOTH = { rekawica: 1, lata: .8, mankiet: .7 };

const FORE = 1, FINGER = 2; // kości: 0 dłoń, 1 przedramię, dalej po trzy na palec
/** Wagi punktu p: palec, którego oś jest najbliżej, z miękkim przejściem w każdym stawie. */
function weigh(p, part, out) {
  const set = (a, b, k) => { out[0] = a; out[1] = b; out[2] = 1 - k; out[3] = k; };
  if (['zelazo', 'mankiet', 'rekaw', 'zloto'].includes(part) || p.y < -4) return set(FORE, FORE, 0);
  let best = null, far = 1e9; const q = V();
  CHAINS.forEach((c, i) => { q.copy(p).sub(c.p); const s = q.dot(c.d), S = c.L[0] + c.L[1] + c.L[2]; if (s < -1.2 || s > S + 2) return; const off = q.addScaledVector(c.d, -s).length() / c.r; if (off < 1.75 && off < far) { far = off; best = [i, s, c]; } });
  if (best) {
    const [i, s, c] = best, b = FINGER + i * 3, w = i ? .8 : 1.1, x1 = c.L[0], x2 = x1 + c.L[1], root = i ? smooth((s + .7) / 1.7) : smooth((s + .2) / 2.4);
    if (s < x1 - w) return set(0, b, root); if (s < x1 + w) return set(b, b + 1, smooth((s - x1 + w) / (2 * w))); return set(b + 1, b + 2, smooth((s - x2 + w) / (2 * w)));
  }
  set(FORE, 0, smooth((p.y + 2.2) / 2.8));
}

/** Skleja wszystkie części dłoni w jedną bryłę ze skórą na kościach. s = -1: odbicie lewo-prawo. */
function skin(model, s) {
  const pos = [], nor = [], col = [], idx = [], si = [], sw = [], mat = [], out = [0, 0, 0, 0], p = V(), c = new THREE.Color();
  for (const o of model.children) {
    const part = o.name.split('_')[1], g = o.geometry, P = g.attributes.position, N = g.attributes.normal, base = pos.length / 3; c.set(COLORS[part] ?? 0xffffff);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); weigh(p, part, out); pos.push(p.x * s, p.y, p.z); nor.push(N.getX(i) * s, N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); si.push(out[0], out[1], 0, 0); sw.push(out[2], out[3], 0, 0); mat.push(CLOTH[part] ?? 0, GLOW[part] ?? 0); }
    const I = g.index.array; for (let i = 0; i < I.length; i += 3) idx.push(I[i] + base, I[i + (s < 0 ? 2 : 1)] + base, I[i + (s < 0 ? 1 : 2)] + base);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['skinWeight', sw, 4], ['aRest', pos, 3], ['aMat', mat, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.boundingSphere = new THREE.Sphere(V(), 1e4); return g;
}

/** Płótno rękawicy: brud i plamy od nici, ciemne zagłębienia i chłodna krawędź, która odcina dłoń od tła. */
function cloth(U) {
  const m = toon({ color: 0xffffff, vertexColors: true, hatch: true, side: THREE.DoubleSide }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, U);
    s.vertexShader = `attribute vec3 aRest; attribute vec2 aMat; varying vec3 vR; varying vec2 vM; varying float vH;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvR = aRest; vM = aMat; vH = (modelMatrix * vec4(transformed, 1.)).y;')}`;
    s.fragmentShader = `varying vec3 vR; varying vec2 vM; varying float vH; uniform float uLit, uSoak, uTop; uniform vec3 uRim;
      float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ${s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float a = nn(vR * .42 + 3.), b = nn(vR * 1.3), tip = smoothstep(9.5, 19., vR.y), low = 1. - smoothstep(-3., 3.5, vR.y);
        float dirt = smoothstep(.46, .5, a * .55 + b * .25 + tip * .26 + low * .22), deep = smoothstep(.64, .67, a * .5 + b * .3 + tip * .24 + low * .28);
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.), vec3(.66, .58, .53), dirt) * mix(vec3(1.), vec3(.62, .52, .5), deep), vM.x);
        float weave = sin(vR.y * 21.) * sin(vR.x * 21. + vR.z * 9.); diffuseColor.rgb *= 1. - vM.x * .12 * smoothstep(.55, .6, nn(vR * .8 + 9.)) * step(0., weave); // przetarcia: widać splot
        float soak = smoothstep(.0, .05, uSoak * 1.25 - nn(vR * vec3(.9, .25, .9) + 5.) * .5 - (1. - smoothstep(2., 20., vR.y)) * .75); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .02, .03), soak * vM.x * .85); }`).replace('#include <opaque_fragment>', `
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6); outgoingLight += diffuseColor.rgb * vM.y * (.5 + uLit * .7);
        outgoingLight *= uLit; outgoingLight += uRim * smoothstep(.34, .6, rim) * (.35 + .65 * vM.x) * uLit; outgoingLight *= 1. - .8 * smoothstep(uTop - 26., uTop, vH);
        #include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => 'mistrz'; return m;
}

/** Sprężyna: x goni cel z częstotliwością f; z < 1 daje przelot i dobujanie. */
const spring = (x, v, to, f, z, dt) => { const w = f * TAU, n = Math.max(1, Math.ceil(dt * w / .5)), h = dt / n; for (let i = 0; i < n; i++) { v += (w * w * (to - x) - 2 * z * w * v) * h; x += v * h; } return [x, v]; };
class Springs { constructor(n) { this.x = new Float64Array(n); this.v = new Float64Array(n); } go(i, to, f, z, dt) { [this.x[i], this.v[i]] = spring(this.x[i], this.v[i], to, f, z, dt); return this.x[i]; } }

/** Jedna dłoń. Cel ustawia Rece (want), a dłoń dochodzi do niego z ciężarem: najpierw nadgarstek, potem kolejne stawy palców, każdy później i luźniej. */
export class Hand {
  constructor(scene, model, s, U) {
    this.s = s; const bone = (p) => { const b = new THREE.Bone(); b.position.copy(p); return b; }, mx = (p) => V(p.x * s, p.y, p.z), root = this.root = bone(V()), fore = this.fore = bone(V()); root.add(fore); this.fingers = []; const bones = [root, fore];
    CHAINS.forEach((c, i) => { const J = []; let up = root, at = mx(c.p); c.L.forEach((l) => { const b = bone(at); up.add(b); J.push(b); bones.push(b); up = b; at = mx(c.d).multiplyScalar(l); }); const tip = new THREE.Object3D(); tip.position.copy(mx(c.d)).multiplyScalar(c.L[2] - 1.5); up.add(tip); this.fingers.push({ J, tip, axis: V(c.a.x, c.a.y * s, c.a.z * s), i, S: new Springs(3), sp: new Springs(1) }); });
    root.rotation.order = 'YXZ'; const m = this.mesh = new THREE.SkinnedMesh(skin(model, s), cloth(U)); m.frustumCulled = false; m.add(root); root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); scene.add(m);
    this.P = new Springs(3); this.E = new Springs(3); this.F = new Springs(2); this.want = { p: V(0, 60, 0), r: [Math.PI, 0, 0], c: [.1, .2, .3, .4, .3], sp: 1, f: 2.6, z: .72 }; this.size = 1.12; this.arm = V(0, 95, -30); this.crumple = 1; this.slack = 0; this.snap();
  }
  /** Od razu staje w celu, bez dochodzenia (nowa walka, cięcie kamery). */
  snap() { const { want: w, P, E, F } = this; w.p.toArray(P.x); P.v.fill(0); E.x.set(w.r); E.v.fill(0); F.x.fill(0); F.v.fill(0); for (const f of this.fingers) { for (let j = 0; j < 3; j++) f.S.x[j] = this.curl(f.i, j); f.S.v.fill(0); f.sp.x[0] = w.sp; f.sp.v[0] = 0; } this.fresh = true; }
  /** Zgięcie stawu j palca i w radianach: 0 prosty, 1 pięść; ujemne odchyla do tyłu. */
  curl(i, j) { const c = this.want.c[i], x = c * (i ? [1.35, 1.75, 1.15] : [.75, .95, .9])[j]; return x + (this.want.j?.[i]?.[j] ?? 0); }
  /** Szarpnięcie: natychmiastowa prędkość, nie skok pozycji. */
  kick(v, spin = 0, grip = 0) { for (let i = 0; i < 3; i++) this.P.v[i] += v.getComponent(i); this.E.v[0] += spin; if (grip) for (const f of this.fingers) for (let j = 0; j < 3; j++) f.S.v[j] += grip * (1 - j * .15); }
  update(dt) {
    const { want: w, P, E, F, root, fore, mesh } = this, was = [...P.x], ew = E.x[0];
    if (dt) { for (let i = 0; i < 3; i++) { P.go(i, w.p.getComponent(i), w.f, w.z, dt); E.go(i, w.r[i], w.f * .82, w.z * .8, dt); } const vx = (P.x[0] - was[0]) / dt, vz = (P.x[2] - was[2]) / dt; F.go(0, clamp(vx * -.012, -.5, .5), 1.9, .4, dt); F.go(1, clamp(vz * .012, -.5, .5), 1.9, .4, dt); }
    const drag = dt ? clamp((E.x[0] - ew) / dt * -.05, -.3, .3) : 0; // palce zostają za obracającą się dłonią
    mesh.scale.setScalar(this.size); mesh.position.set(P.x[0], P.x[1], P.x[2]); root.position.set(0, 0, 0); root.rotation.set(E.x[0], E.x[1], E.x[2]); Q0.setFromAxisAngle(ZAX, F.x[0]); root.quaternion.premultiply(Q0); Q0.setFromAxisAngle(XAX, F.x[1]); root.quaternion.premultiply(Q0);
    for (const f of this.fingers) {
      const late = 1 - f.i * .045, sp = dt ? f.sp.go(0, w.sp, 3, .6, dt) : f.sp.x[0]; f.J.forEach((b, j) => { const a = dt ? f.S.go(j, this.curl(f.i, j) + drag * (1 + j * .4), (4.6 - j * .85) * late * (w.g ?? 1), .52 - j * .07, dt) : f.S.x[j]; b.quaternion.setFromAxisAngle(f.axis, a); if (!j) { Q0.setFromAxisAngle(ZAX, -this.s * [.28, .16, .03, -.09, -.22][f.i] * (sp - 1)); b.quaternion.premultiply(Q0); } });
    }
    // przedramię celuje w punkt pod stropem, na którym wisi, ale nadgarstek zgina się tylko do pewnego kąta
    A.copy(this.arm).sub(mesh.position).normalize(); Q1.copy(root.quaternion).invert(); A.applyQuaternion(Q1); const ang = A.angleTo(DOWN), max = this.bend ?? .95; Q2.setFromUnitVectors(DOWN, A); if (ang > max) Q2.slerp(Q0.identity(), 1 - max / ang);
    if (this.fresh || !dt) fore.quaternion.copy(Q2); else fore.quaternion.slerp(Q2, 1 - Math.exp(-(this.armRate ?? 7) * dt)); fore.scale.set(1, this.crumple, 1); this.fresh = false; mesh.updateMatrixWorld(true);
  }
  tip(i, out) { return this.fingers[i].tip.getWorldPosition(out); }
  /** Punkt na wierzchu palca i, w stawie j. */
  over(i, j, out, lift = 1) { return this.fingers[i].J[j].getWorldPosition(out).setY(out.y + CHAINS[i].r * this.size * lift); }
}
const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), A = V(), B = V(), C = V(), XAX = V(1, 0, 0), ZAX = V(0, 0, 1);

/** Wszystkie nici sali w jednym rysowaniu. Nić ma dwa końce, zwis, drganie i błysk, który biegnie po niej od palca do kukły. */
export class Threads {
  constructor(scene, n) {
    this.n = n; const N = 28, g = this.geo = new THREE.InstancedBufferGeometry(), uv = [], idx = []; for (let i = 0; i <= N; i++) { uv.push(i / N, -1, 0, i / N, 1, 0); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx); this.at = {}; for (const [k, m] of [['iA', 3], ['iB', 3], ['iP', 4], ['iC', 4]]) { const a = this.at[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * m), m); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n;
    this.u = { uT: { value: 0 }, uPx: { value: .0016 }, uLit: { value: 1 }, uMax: { value: .0024 }, uNear: { value: new THREE.Vector3(8, 14, 0) } }; // uMax: najgrubsza nić względem odległości; uNear: od ilu do ilu metrów nić blednie przy kamerze i jak mocno
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      // iP: zwis, drganie, faza, grubość; iC: kolor (0 krew, 1 blady), jasność, miejsce błysku, siła błysku
      vertexShader: `attribute vec3 iA, iB; attribute vec4 iP, iC; uniform float uT, uPx, uMax; uniform vec3 uNear; varying vec4 vC; varying float vK, vA, vS;
        vec3 at(float k){ vec3 p = mix(iA, iB, k); float b = 4. * k * (1. - k); p.y -= iP.x * b; vec3 d = normalize(iB - iA + vec3(1e-4)), s = normalize(cross(d, vec3(.31, .2, .93))); float w = iP.y * sin(k * 6.2832 * 1.5 + iP.z) * sin(uT * 38. + iP.z * 3.) * sin(k * 3.1416); return p + s * w + cross(d, s) * w * .6; }
        void main(){ float k = position.x; vec3 p = at(k), q = at(min(1., k + .02)), r = at(max(0., k - .02)); vec4 m = viewMatrix * vec4(p, 1.); vec3 d = (viewMatrix * vec4(q - r, 0.)).xyz, n = normalize(vec3(-d.y, d.x, 0.) + vec3(1e-5));
          float real = min(iP.w, -m.z * uMax), w = max(real, -m.z * uPx); vA = clamp(real / w, .28, 1.) * smoothstep(3., 9., -m.z) * step(1e-4, iP.w) * (iC.y < .999 ? smoothstep(12., 24., -m.z) : 1.) * mix(1., smoothstep(uNear.x, uNear.y, -m.z), uNear.z); vC = iC; vK = k; vS = position.y; m.xyz += n * position.y * w; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform float uLit; varying vec4 vC; varying float vK, vA, vS;
        void main(){ if (vA < .01) discard; vec3 c = mix(vec3(.62, .012, .03), vec3(.5, .42, .4), vC.x) * vC.y * (vS > .1 ? .55 : 1.); float f = exp(-pow((vK - vC.z) * 7., 2.)) * vC.w; gl_FragColor = vec4(c * uLit + vec3(1.5, .12, .08) * f, vA); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  set(i, a, b, { sag = 0, buzz = 0, ph = i * 1.7, w = .07, pale = 0, lit = 1, flashAt = 0, flash = 0 } = {}) {
    this.at.iA.setXYZ(i, a.x, a.y, a.z); this.at.iB.setXYZ(i, b.x, b.y, b.z); this.at.iP.setXYZW(i, sag, buzz, ph, w); this.at.iC.setXYZW(i, pale, lit, flashAt, flash);
  }
  hide(i) { this.at.iP.setXYZW(i, 0, 0, 0, 0); }
  flush(t, cam) { this.u.uT.value = t; this.u.uPx.value = Math.tan(cam.fov * Math.PI / 360) * 1.1 / Math.max(500, innerHeight); for (const k in this.at) this.at[k].needsUpdate = true; }
}

/** Do czego przywiązane są palce: dłoń -1 (lewa na ekranie) trzyma jego prawą stronę, dłoń 1 lewą. [część ciała, punkt w jej układzie] */
const TIED = { '-1': [['head', V(-.5, 2.0, 0)], ['farmR', V(0, -2.8, 0)], ['uarmR', V(0, -2.8, 0)], ['epoR', V(0, .7, 0)], ['shinR', V(0, .1, .3)]], 1: [['head', V(.5, 2.0, 0)], ['farmL', V(0, -2.8, 0)], ['uarmL', V(0, -2.8, 0)], ['epoL', V(0, .7, 0)], ['shinL', V(0, .1, .3)]] };
const WRACAJA = 6.2; // na którym uderzeniu wielkiego finału dłonie znów mają go na niciach
const R = 43, RELAX = [.16, .2, .3, .4, .36], FIST = [.95, .86, .92, .95, .98], CLAW = [.5, .46, .5, .52, .56], OPEN = [-.12, -.06, .02, .04, -.02];
const mixC = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
/** Pozy Dyrygenta z zamachem i to, dokąd idzie wtedy dłoń: [w bok, w górę, do widza], a po ciosie przeciwnie. */
const WINDS = { zamach: [-3, 4.5, -5], ciecieA: [-6, 5.5, -2], bekhendA: [6, 4.5, -2], goraA: [0, 7.5, -3], wybicie: [0, -3, 0] };
const BLOWS = { pchniecie: [2, -4, 6], ciecieB: [7, -4, 3], bekhendB: [-7, -4, 3], goraB: [0, -7, 4], wbicie: [0, -8, 3], werbel: [0, -7, 3] };

/** Prowadzi obie dłonie i nici Dyrygenta. mode: 'walka' (nad sceną), 'zza sceny' (wielki finał) albo 'scena' (zakończenie ustawia je samo). */
export class Rece {
  constructor(scene, model, threads, first) {
    this.U = { uLit: { value: 1 }, uSoak: { value: 0 }, uTop: { value: 74 }, uRim: { value: new THREE.Color(.16, .14, .22) } }; this.hands = [new Hand(scene, model, 1, this.U), new Hand(scene, model, -1, this.U)]; this.hands[0].side = -1; this.hands[1].side = 1; this.threads = threads; this.first = first; this.sznur = [null, null]; this.reset();
    this.ends = this.hands.map(() => Array.from({ length: 5 }, () => ({ b: V(), bv: V(), buzz: 0, at: 9, cut: false, tail: V(), age: 0 })));
  }
  reset() { this.mode = 'walka'; this.A = 0; this.Av = 0; this.lift = 0; this.act = 1; this.pose = null; this.hit = 9; this.late = 0; this.lead = false; this.tension = .6; this.freeze = 0; this.broken = 0; this.rise = 0; this.fold = 0; this.still = null; this.placed = false; this.wrocily = false; if (this.ends) for (const l of this.ends) for (const e of l) { e.cut = false; e.at = 9; e.buzz = 0; e.grow = 1; } for (const h of this.hands) { h.low = false; h.size = 1.12; h.bend = .95; h.crumple = 1; h.armRate = 7; h.mesh.visible = true; } }
  set(on) { for (const h of this.hands) h.mesh.visible = on; if (!on) for (let i = 0; i < 20; i++) this.threads.hide(this.first + i); }

  /** Punkt w układzie widza: x w prawo, y w górę, z do kamery, licząc od środka koła, na którym wiszą. */
  frame(c, x, y, z, out) { const s = Math.sin(this.A), k = Math.cos(this.A); return out.set(c.x + k * x + s * z, y, c.z - s * x + k * z); }

  /** Błysk biegnie po niciach dłoni h: znak dla kukły. */
  signal(h, k = 1) { for (const e of this.ends[h]) { e.at = 0; e.buzz = Math.max(e.buzz, .25 * k); e.power = k; } }

  /** Gest jednej dłoni w tej chwili: przesunięcie, obrót, palce i napięcie nici. */
  gesture(b, side, act, beat, t) {
    const main = side < 0, g = { p: [0, 0, 0], r: [0, 0, 0], c: RELAX, sp: 1, ten: .62, f: 2.4, z: .7 }, e = beat + .2, f = ((e % 1) + 1) % 1; // e: dłoń bije takt o ułamek wcześniej niż on
    if (act === 2) { // marsz: pięści szarpią na przemian
      const on = (Math.floor(e) % 2 === 0) === main, pull = on ? (1 - f) ** 3 : 0, up = on ? 0 : smooth((f - .35) / .6); g.p[1] = 3.2 * up - 4.2 * pull; g.p[0] = side * (.8 * up - 1.2 * pull); g.r[0] = .22 * up - .26 * pull; g.c = mixC(FIST, CLAW, .28 * up); g.sp = .5; g.ten = .8 + .2 * pull; g.f = 3.2; g.z = .6;
    } else if (act === 3) { g.p[1] = Math.sin(t * .9) * .5; g.r[0] = Math.sin(t * .7) * .05; g.r[2] = Math.sin(t * .53) * .05; g.c = RELAX.map((v, i) => v * .9 + .10 * Math.sin(t * 1.3 + i * 1.1)); g.sp = 1.25; g.ten = .75; g.f = 2; }
    else { // walc: raz w dół, dwa na zewnątrz, trzy w górę; prawa dłoń w kontrze
      const u = (((e + (main ? 0 : .5)) / 3 % 1) + 1) % 1 * TAU, dip = Math.max(0, 1 - f * 2.6) ** 2 * (Math.floor(e) % 3 === 0 ? 1 : .4); g.p = [side * Math.sin(u) * 2.8, Math.cos(u) * 2.2 - dip * 1.6, Math.sin(u * .5) * .8]; g.r = [.16 * Math.cos(u) - .14 * dip, 0, side * .13 * Math.sin(u)];
      g.c = RELAX.map((v, i) => v + .11 * Math.sin(u - i * .55) + dip * .12); g.sp = .75; g.ten = .55 + .25 * dip;
    }
    const w = b?.want, pose = b?.pose; if (!w || this.freeze > .5) return g; const add = (o, k = 1, both = .45) => { const m = main ? k : k * both; g.p[0] += o[0] * m; g.p[1] += o[1] * m; g.p[2] += o[2] * m; };
    if (WINDS[pose] && !this.lead) { const u = b.windL == null ? .6 : clamp(1 - b.windL / Math.max(.05, b.windT), 0, 1), k = .55 + .45 * u; add(WINDS[pose], k); g.r[0] += (main ? .30 : .12) * k; g.r[2] += WINDS[pose][0] * -.035 * k; g.c = mixC(g.c, main ? CLAW : RELAX, k); g.ten = .7 + .3 * u; g.f = 2.9; }
    else if (BLOWS[pose] || this.lead) { const o = BLOWS[pose] ?? BLOWS[this.next] ?? BLOWS.pchniecie, k = Math.exp(-Math.max(0, this.hit - .12) * 2.6); add(o, k, .4); g.r[0] -= (main ? .55 : .22) * k; g.r[2] += o[0] * .04 * k; g.c = mixC(g.c, OPEN, k * (act === 2 ? .55 : .9)); g.ten = lerp(g.ten, 1, k); g.f = 4.2; g.z = .58; }
    else if (pose === 'lot') { g.p[1] += 6; g.p[0] += side * 1.5; g.r[0] += .35; g.c = mixC(g.c, CLAW, .7); g.ten = 1; g.f = 3.4; }
    else if (pose === 'slizg' || pose === 'bieg') { const v = b.move, x = v ? v.x * Math.cos(this.A) - v.z * Math.sin(this.A) : 0; g.p[0] += clamp(x * .28, -8, 8); g.r[2] += clamp(x * .012, -.4, .4); g.r[0] += .15; g.c = mixC(g.c, OPEN, .5); g.ten = .95; g.f = 3.2; }
    else if (pose === 'piruet') { const a = b.spin ?? t * 6; g.p[0] += Math.sin(a) * (main ? 3.4 : 1.6); g.p[2] += Math.cos(a) * (main ? 3 : 1.4); g.r[2] += Math.cos(a) * .16; if (main) g.c = [.55, -.04, .62, .8, .85]; g.ten = .95; g.f = 3; }
    else if (pose === 'dyrygent') { g.p[0] += side * 5; g.p[1] += 2.5; g.r[2] += side * .2; g.c = OPEN.map((v, i) => v + .28 * Math.max(0, Math.sin(beat * Math.PI * 2 - i * .9))); g.sp = 1.7; g.ten = .8; g.f = 2.8; }
    else if (pose === 'uklon') { g.p[1] -= 4; g.r[0] -= .5; g.c = mixC(g.c, RELAX, .6); g.ten = .5; }
    else if (pose === 'jazda') { g.p[1] += 7; g.c = OPEN; g.ten = .2; }
    else if (pose === 'kleka' || pose === 'wisi' || pose === 'zwis') { const d = b.daze, u = d ? d.t / d.D : .5, tug = d ? Math.exp(-(((u - .39) / .035) ** 2)) + Math.exp(-(((u - .7) / .035) ** 2)) + smooth((u - .86) / .08) : 0; g.p[1] += 2.2 * (1 - tug) + 5.5 * tug; g.r[0] += .16 + .22 * tug; g.c = mixC(mixC(OPEN, RELAX, .35), CLAW, tug); g.sp = 1.5; g.ten = .12 + .88 * tug; g.f = 2.8; } // dwa razy próbuje postawić go na nogi
    return g;
  }

  /** Nowy ruch Dyrygenta: palec zgina się chwilę przed tym, jak jego nić pociągnie ciało, a cała dłoń jedzie za nadgarstkiem, który prowadzi. */
  pull(b, side, g, dt) {
    const T = b?.taniec; if (!T?.on || !T.src || T.samo || this.freeze > .5) { this.sznur[side < 0 ? 0 : 1] = null; return; }
    const N = T.nici.at(T.b + .1 / T.q, T.src === 'garda' ? 1 : T.src === 'takt' ? .7 : 0), l = side < 0 ? N.R : N.L, n = side < 0 ? 0 : 1, was = this.sznur[n]?.l, J = b.J[side < 0 ? 'handR' : 'handL'], m = b.mesh.position; J.getWorldPosition(A); const x = (A.x - m.x) * Math.cos(this.A) - (A.z - m.z) * Math.sin(this.A), y = A.y - m.y;
    g.c = g.c.map((v, i) => clamp(v + .62 * l[i] - .22 * N.z, -.2, 1.05)); const top = Math.max(...l); g.p[0] += clamp((x - side * 1.6) * .9, -4, 4) + side * -.8 * N.w; g.p[1] += clamp((y - .6) * .8, -2.5, 3) + 2.4 * top - 2.6 * N.z; g.r[0] += .20 * top - .16 * N.z; g.r[2] += side * .10 * N.w; g.f = Math.max(g.f, 3.2 + b.phase * .3); g.ten = clamp(g.ten * .75 + .1 - .5 * N.z, .1, 1);
    this.sznur[n] = { l, z: N.z }; if (T.drzy > .02) for (const e of this.ends[n]) e.buzz = Math.max(e.buzz, .34 * T.drzy); // fermata: napięte nici drżą
    if (was && dt) l.forEach((v, i) => { if (v > .45 && was[i] <= .45) { const e = this.ends[n][i]; e.at = 0; e.power = Math.min(1.2, v); e.buzz = Math.max(e.buzz, .3 * v); } });
  }

  update(dt, t, o) { // o: boss, cam, act, house, final, beat
    const { boss: b, cam } = o; if (this.mode === 'scena') { this.hands.forEach((h) => h.update(dt)); this.placed = false; this.strings(dt, t, b, o); return; }
    const at = b?.pos ?? A.set(0, 0, 0), dx = cam.x - at.x, dz = cam.z - at.z, act = o.act;
    // zamach -> cios: dłoń rusza o ułamek sekundy przed nim, ale tylko do ciosu, który naprawdę padnie
    if (b) { const lead = !!WINDS[b.pose] && b.windL != null && b.windL < .15 && b.windT > .2; if (lead && !this.lead) { this.hit = 0; this.next = { zamach: 'pchniecie', ciecieA: 'ciecieB', bekhendA: 'bekhendB', goraA: 'goraB', wybicie: 'lot' }[b.pose]; this.signal(0, 1); this.signal(1, .5); } this.lead = lead; if (b.pose !== this.pose) { if (BLOWS[b.pose] && this.hit > .3) { this.hit = .1; this.signal(0); this.signal(1, .6); } else if (!BLOWS[b.pose] && b.pose !== 'garda') { this.signal(0, .7); this.signal(1, .5); } this.pose = b.pose; } }
    this.hit += dt; if (this.freeze > .5) { this.still ??= this.hands.map((h) => ({ p: h.want.p.clone(), c: [...h.want.c] })); } else this.still = null;
    if (!this.still && Math.hypot(dx, dz) > 3) { const err = wrap(Math.atan2(dx, dz) - this.A); if (!this.placed) { this.A += err; this.Av = 0; } else { const [, v] = spring(0, this.Av, clamp(err, -1.6, 1.6), .85, .95, dt); this.Av = clamp(v, -3.4, 3.4); this.A = wrap(this.A + this.Av * dt); } const up = smooth((Math.abs(err) - .55) / .9); this.lift += (up - this.lift) * (1 - Math.exp(-(up > this.lift ? 6 : 2.2) * dt)); }
    // środek koła: na promieniu R za jego plecami, patrząc od kamery; w solo obie schodzą bliżej
    const fx = -Math.sin(this.A), fz = -Math.cos(this.A), q = at.x * fx + at.z * fz, far = -q + Math.sqrt(Math.max(0, q * q - at.x * at.x - at.z * at.z + R * R)), near = this.near = (this.near ?? 0) + ((act === 3 && !o.final && b?.pose !== 'jazda' && !b?.giant?.on ? 1 : 0) - (this.near ?? 0)) * (1 - Math.exp(-1.6 * dt)), r = lerp(far, Math.min(far, 19), smooth(near)); /* w akcie III obie dłonie schodzą nisko tuż za niego, tak żeby palce mieściły się w kadrze gracza, a nie nad nim */ C.set(at.x + fx * r, 0, at.z + fz * r);
    this.fold += ((o.final ? 1 : 0) - this.fold) * (1 - Math.exp(-1.3 * dt)); if (o.final) { if (!this.broken && !this.wrocily) this.snapAll(); if (this.broken && b?.taniec?.on && o.beat > WRACAJA) this.chwyc(); this.rise = Math.min(1, this.rise + dt / 3); } else if (this.broken || this.wrocily) this.reset(); // finał przerwany (trening): dłonie wracają nad scenę
    this.hands.forEach((h, n) => {
      const s = h.side, g = this.gesture(b, s, act, o.beat, t), w = h.want; if (!o.final || this.wrocily) this.pull(b, s, g, dt); else this.sznur[n] = null;
      if (this.still) { const q = this.still[n]; w.p.copy(q.p); w.p.y += Math.sin(t * 31 + n) * .05; w.c = q.c.map((v, i) => v * .5 + .1 + .02 * Math.sin(t * 27 + i * 2)); w.f = 3; w.z = 1; this.tension += (.15 - this.tension) * (1 - Math.exp(-4 * dt)); h.update(dt); return; } // zamarły
      if (o.final) this.behind(h, s, o, t, dt, g);
      else {
        const x = lerp(s * 15.5, s * 11.5, near), y = lerp(act === 2 ? 34.5 : 36, 28, near) + this.lift * lerp(17, 9, near), z = 0; this.frame(C, x + g.p[0], y + g.p[1], z + g.p[2], w.p);
        w.r = [2.72 + g.r[0], this.near2(h, this.A) + s * -.3 * (1 - near), s * .24 * (1 - near) + g.r[2]]; w.c = g.c; w.sp = g.sp; w.f = g.f; w.z = g.z; h.size += (lerp(1.12, 1, near) - h.size) * (1 - Math.exp(-2 * dt)); this.frame(C, x * 1.5, 100, -34, h.arm);
      }
      if (!this.placed) h.snap(); this.tens ??= [.6, .6]; this.tens[n] += (g.ten - this.tens[n]) * (1 - Math.exp(-14 * dt)); h.update(dt);
    });
    this.placed = true; this.strings(dt, t, b, o);
  }
  /** Kąt obrotu do kąta celu najkrótszą drogą, żeby dłoń nie zakręciła się w kółko na granicy pełnego obrotu. */
  near2(h, a) { const n = h.E.x[1]; return n + wrap(a - n); }

  /** Wielki finał: nici zerwane, a dłonie wstają zza sceny po obu stronach i zginają się nad orkiestrą, jakby miały ją zamknąć. */
  behind(h, s, o, t, dt, g) {
    const w = h.want, close = o.close ?? 0, e = o.beat + .2, hitp = Math.max(0, 1 - ((e % 1 + 1) % 1) * 2.4) ** 2;
    const up = smooth((this.rise - .42) / .5), away = smooth(this.rise / .32), below = this.rise > .36; C.set(0, 0, 0);
    if (!below) { this.frame(C, s * (13 + 16 * away), 31 + 44 * away, -R - 4 * away, w.p); w.r = [2.72 + .4 * away, this.near2(h, this.A) - s * .3, s * .24]; w.c = FIST; w.f = 1.8; w.z = .8; this.frame(C, s * 20, 120, -60, h.arm); return; }
    if (!h.low) { h.low = true; h.size = 1.75; this.frame(C, s * 47, -44, -31, w.p); w.r = [.1, this.A - s * .95, 0]; h.snap(); }
    this.frame(C, s * (48 - 4 * close), lerp(-44, -3.5, up) + hitp * -.5, -31 + 2 * close, w.p); w.r = [.30 + .16 * close + .05 * hitp, this.near2(h, this.A - s * .95), s * -.08]; h.bend = .3; h.arm.copy(w.p).setY(-120);
    w.c = [.25 + .2 * close, .3, .27, .3, .36].map((v, i) => v + .16 * close + .13 * Math.max(0, Math.sin((e - i * .22) * Math.PI)) ** 3); w.sp = 1.5; w.f = 1.7; w.z = .75;
    const p = this.sznur[s < 0 ? 0 : 1]; if (p) { const l = p.l, top = Math.min(1.5, Math.max(...l)); w.c = w.c.map((v, i) => clamp(v + .5 * l[i] - .2 * p.z, 0, 1.1)); this.frame(C, s * (48 - 4 * close + 5 * top - 3 * p.z), lerp(-44, -3.5, up) + 5 * top - 2 * p.z, -31 + 2 * close - 2 * top, w.p); w.r[0] -= .16 * top; w.r[2] += s * -.10 * top; w.f = 3; w.z = .62; } // znów go trzymają: każde pociągnięcie widać w całej dłoni
  }
  /** W finale dłonie wstają zza sceny i chwytają go z powrotem: nici strzelają od palców do jego ciała. */
  chwyc() { this.wrocily = true; this.broken = 0; this.ends.forEach((l, n) => l.forEach((e, i) => { e.cut = false; e.grow = -.12 * i - .05 * n; e.at = 0; e.power = 1.2; e.buzz = 1; })); }
  /** Wszystkie nici pękają: górna część zostaje przy palcu, dolna spada na niego. */
  snapAll() { this.broken = 1; for (const l of this.ends) for (const e of l) { if (e.cut) continue; e.cut = true; e.age = 0; e.bv.set((Math.random() - .5) * 14, 10 + Math.random() * 10, (Math.random() - .5) * 14); e.buzz = 1.2; } }

  /** Nici od palców do jego ciała. Napięte są proste i drżą, luźne zwisają. */
  strings(dt, t, b, o) {
    this.threads.u.uNear.value.z += ((o?.final && this.mode !== 'scena' ? 1 : 0) - this.threads.u.uNear.value.z) * (1 - Math.exp(-6 * dt)); // w finale nici biegną nisko przez całą scenę, więc tuż przed kamerą bledną: nie przecinają maga ani znaczników
    const J = b?.J, vis = b?.mesh?.visible; this.hands.forEach((h, n) => {
      const ten0 = (this.freeze > .5 ? this.tension : this.tens?.[n] ?? .6) * (1 - .5 * this.lift);
      this.ends[n].forEach((e, i) => {
        const id = this.first + n * 10 + i, id2 = id + 5, [part, off] = TIED[h.side][i]; h.tip(i, A); if (!h.mesh.visible) { this.threads.hide(id); this.threads.hide(id2); return; }
        const joint = J?.[part]; if (joint && vis) { B.copy(off); joint.localToWorld(B); } else B.copy(A).setY(A.y - 6); e.at += dt; e.buzz *= Math.exp(-5 * dt); e.age += dt;
        if (!e.cut) { if (e.grow < 1) { e.grow = Math.min(1, e.grow + dt / .3); C.copy(B); B.lerpVectors(A, C, smooth(e.grow)); } const len = A.distanceTo(B), c = this.sznur[n], ten = c ? clamp(ten0 * .8 + .6 * c.l[i] - .45 * c.z * (1 - c.l[i]), .04, 1) : ten0; e.b.copy(B); const lit = lerp(c ? .8 : 1, c ? 1.6 : 1.35, ten) * (vis ? 1 : 0); this.threads.set(id, A, B, { sag: len * .16 * (1 - ten) ** 1.4, buzz: e.buzz * Math.min(1, len / 20) + .03 * ten, lit, w: vis ? (c ? .045 + .03 * c.l[i] : .05) : 0, flashAt: e.at / .13, flash: e.at < .2 ? (e.power ?? 1) * .8 : 0 }); this.threads.hide(id2); return; }
        const L = 7 + (i * 3.3 % 5); e.bv.addScaledVector(DOWN, 26 * dt); e.b.addScaledVector(e.bv, dt); B.copy(e.b).sub(A); if (B.length() > L) { const k = B.length(); B.multiplyScalar(1 / k); const vr = e.bv.dot(B); if (vr > 0) e.bv.addScaledVector(B, -vr); e.b.copy(A).addScaledVector(B, lerp(k, L, 1 - Math.exp(-9 * dt))); } e.bv.multiplyScalar(Math.exp(-1.1 * dt)); e.b.y = Math.max(.08, e.b.y); this.threads.set(id, A, e.b, { sag: .4, buzz: e.buzz, w: .05, lit: 1.05 }); // kikut buja się pod palcem
        if (joint && vis) { B.copy(off); joint.localToWorld(B); C.set(Math.sin(t * 2.1 + i * 2.4 + n) * .5, -Math.min(B.y - .06, 1.6 + i * 1.7 % 2.4), Math.cos(t * 1.7 + i * 2.4 + n) * .5).add(B); const k = smooth(e.age / .7); if (k < 1) e.tail.lerpVectors(A, C, k); else e.tail.lerp(C, 1 - Math.exp(-7 * dt)); this.threads.set(id2, B, e.tail, { sag: 3 * (1 - k) + .15, w: .03, lit: .8 }); // krótkie zerwane końce zwisają z niego i zostają w tyle
         } else this.threads.hide(id2);
      });
    });
  }
}
