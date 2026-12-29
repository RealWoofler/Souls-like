import * as THREE from 'three';
import { ZAR, zestaw, iskry, probki, Pochodnia } from './rysy.js?v=5c2f010f';
import { widma, eye } from './rift.js?v=5c2f010f';

/**
 * Pociski maga: strzępy tego samego ognia, który bucha mu z karku. Tu jest tylko wygląd, zasady strzałów są w spells.js.
 * Wszystkie lecące pociski rysuje jedna siatka na barwę, a krótkie języki (błysk przy kosturze, trafienie, strzępy w locie) druga,
 * więc nawet bardzo długa seria nie tworzy nowych obiektów na karcie graficznej.
 * Pociski bossów są czerwone, złote albo pełne w środku; te mają rozżarzone czoło, ciemną otoczkę i rwący się ogon, więc widać je i na jasnej sali, i na fioletowym Malgorze.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), { clamp } = THREE.MathUtils;
const { ink, free, attrs, num, PRO, OUT, FIRE_VS, FIRE_FS, TONGUE, SIZE } = zestaw;
/** Barwy: ogień maga oraz dwa zaklęcia, które strzelają same (Krwawy pakt i odłamki Upadłego słońca). */
const PAL = { mag: ZAR, blood: [[1.9, .12, .16], [3.2, .95, .80]], fire: [[1.9, .62, .10], [3.2, 1.9, .70]] };
/** Rodzaje: w = połowa grubości, len = długość, heavy = ciężki, z dwoma językami oplatającymi rdzeń. */
const LOOK = { maly: { w: .13, len: 2.4 }, zwykly: { w: .19, len: 3.6 }, sredni: { w: .27, len: 4.4 }, ciezki: { w: .40, len: 6, heavy: true } };

/** Zapas krótkich języków: nowe zastępują najstarsze. */
class Ogniki {
  constructor(pal, n = 170) {
    this.n = n; this.i = 0; this.till = 0; const g = new THREE.InstancedBufferGeometry(), [p, ix] = TONGUE(); attrs({ position: [p, 3] }, g); g.setIndex(ix);
    for (const k in SIZE) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * SIZE[k]), SIZE[k]).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = n;
    this.mesh = free(g, ink(pal, FIRE_VS, FIRE_FS, { uK: num(1), uEnd: num(0), uRate: num(26), uOpen: num(0), uSlow: num(1.3), uRag: num(0), uHeat: num(1.1) }, 3), 4); this.mesh.visible = false; this.mesh.userData.shared = true;
  }
  /** list: jak w jezyki(): p, d, h, w, lag, life, lean. */
  add(list) {
    const A = this.mesh.geometry.attributes, u = this.mesh.material.uniforms.uT; if (!this.mesh.visible) { u.value = 0; this.till = 0; A.aD.array.fill(0); this.mesh.visible = true; }
    for (const q of list) {
      const s = this.i++ % this.n, d = q.d ?? UP, l = q.lean, seed = Math.random(), life = q.life ?? .2, lag = q.lag ?? 0; this.till = Math.max(this.till, u.value + lag + life);
      A.aP.setXYZW(s, q.p.x, q.p.y, q.p.z, u.value + lag); A.aD.setXYZW(s, d.x, d.y, d.z, q.h); A.aL.setXYZW(s, l?.x ?? 0, l?.y ?? 0, l?.z ?? 0, q.w); A.aS.setXY(s, seed, life);
    }
    for (const k of ['aP', 'aD', 'aL', 'aS']) A[k].needsUpdate = true;
  }
  update(dt) { if (!this.mesh.visible) return; const u = this.mesh.material.uniforms.uT; u.value += dt; if (u.value > this.till) this.mesh.visible = false; }
  clear() { this.mesh.visible = false; }
}

// Pocisk to pas zwrócony do kamery wzdłuż toru (część 0), dwa języki oplatające ciężki strzał (1 i 2) i płomień na czole (3), widoczny, gdy strzał leci prosto od kamery.
const BOLT_VS = `attribute vec4 aH, aB, aC; varying vec2 vP; varying vec4 vI; varying float vW; varying vec3 vO;
  vec3 at(float t){ return mix(mix(aH.xyz, aC.xyz, t), mix(aC.xyz, aB.xyz, t), t); }
  void main(){ float t = position.x, y = position.y, w = aB.w, k = aC.w, sd = aH.w; vec3 ax = normalize(aH.xyz - aB.xyz + 1e-5), q = at(t), e = normalize(cameraPosition - q), p; float H = distance(aH.xyz, aB.xyz); w *= 1. + .012 * distance(cameraPosition, aH.xyz);
    if (k > 2.5) { /* czoło: płomyk z językiem w górę */ vec3 f = normalize(cameraPosition - aH.xyz), r = normalize(cross(UPV, f)), up = cross(f, r); float on = smoothstep(.72, .97, abs(dot(ax, f))); vP = vec2(t * 2. - 1., y); p = aH.xyz - ax * w + (r * vP.x * 1.5 + up * (vP.y * 1.25 + .35)) * w * 2.4 * on; }
    else {
      vec3 s = normalize(cross(ax, e) + 1e-5), n = normalize(cross(ax, UPV) + 1e-5), m = cross(ax, n); float a = uT * 15. + sd * 6.28 + t * 5.5 + k * 3.14159, side = step(.5, k);
      q += (n * cos(a) + m * sin(a)) * w * 1.15 * side * sin(min(t * 1.25, 1.) * 3.14159); q += s * sin(t * 8. - uT * 34. + sd * 20.) * w * .55 * t * t * (1. - side * .5);
      vP = vec2(t, y * 2.6); p = q + s * vP.y * w * mix(1., .52, side); }
    vI = vec4(sd, k, max(H, .05), uT); vW = w; vO = p; ${PRO} }`.replaceAll('UPV', 'vec3(0., 1., 0.)');
// Czoło strzału jest żarem, a wokół niego leży miękka ciemność (cień): bez niej fiolet ginąłby na fiolecie, a na złotej sali na złocie.
const BOLT_FS = `varying vec2 vP; varying vec4 vI; varying float vW; varying vec3 vO; void main(){ float sd = vI.x, k = vI.y, H = vI.z, side = step(.5, k), t = vP.x, x = vP.y, cien; vec4 o;
    if (k > 2.5) { t = (vP.y + .75) / 1.75; x = vP.x * 1.9; float up = clamp(t, 0., 1.); o = t < 0. ? vec4(0.) : plomien(x + sin(t * 5.5 - uT * 15. + sd * 20.) * .3 * t * t, up, 6., 1.05 * sqrt(clamp(t * 4., 0., 1.)) * (1. - .80 * up), .85 * up * up, .9, 1.4 * exp(-up * 4.5), sd); cien = .55 * (1. - smoothstep(.2, 1., length(vec2(vP.x, vP.y * .9)))); }
    else { float l = t * H / vW, b = min(sqrt(l * mix(.75, .4, side)), 1.) * (1. - .62 * smoothstep(.10, 1., t)); o = plomien(x, t, H / vW * .55, b * 1.05, .55 * smoothstep(.40, 1., t), .35 + smoothstep(0., .4, t), 1.55 * exp(-l * .34) + .28, sd);
      float wd = .34 * min(l * 1.2, 1.) * (1. - smoothstep(.06, .55, t)) * (1. - side), ln = 1. - smoothstep(wd * .3, wd + .05, abs(x)); o = mix(o, vec4(uHot * 1.25, 1.), ln * step(.02, wd)); cien = .60 * (1. - side) * (1. - smoothstep(.5, 2.3, abs(x))) * smoothstep(0., .06, t) * (1. - smoothstep(.3, .95, t)); }
    o.a += (1. - o.a) * cien; o *= oslona(vO); ${OUT}`;

class Lot {
  constructor(pal, n = 120) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= 22; i++) { p.push(i / 22, -1, 0, i / 22, 1, 0); if (i < 22) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } attrs({ position: [p, 3] }, g); g.setIndex(ix);
    for (const k of ['aH', 'aB', 'aC']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.mesh = free(g, ink(pal, BOLT_VS, BOLT_FS), 5); this.mesh.visible = false; this.mesh.userData.shared = true; this.k = 0;
  }
  put(H, C, B, w, kind, seed) { if (this.k >= this.n) return; const A = this.mesh.geometry.attributes, i = this.k++; A.aH.setXYZW(i, H.x, H.y, H.z, seed); A.aC.setXYZW(i, C.x, C.y, C.z, kind); A.aB.setXYZW(i, B.x, B.y, B.z, w); }
  done(dt) { const g = this.mesh.geometry; this.mesh.visible = this.k > 0; g.instanceCount = this.k; this.mesh.material.uniforms.uT.value = (this.mesh.material.uniforms.uT.value + dt) % 60; if (this.k) for (const k of ['aH', 'aB', 'aC']) g.attributes[k].needsUpdate = true; this.k = 0; }
}

export class Pociski {
  constructor(G) {
    this.G = G; this.lot = {}; this.ogniki = {}; this.zar = new Pochodnia(8, 2);
    for (const k in PAL) { this.lot[k] = new Lot(PAL[k]); this.ogniki[k] = new Ogniki(PAL[k], k === 'mag' ? 200 : 110); G.scene.add(this.lot[k].mesh, this.ogniki[k].mesh); } G.scene.add(this.zar.mesh);
    const S = probki(); S.add(eye()); S.visible = false; G.scene.add(S); widma(G); // ukryte wzory: shadery strzałów i zrywu są gotowe przed walką i zostają w pamięci
  }
  /** Wygląd nowego strzału. mat: barwa, size: siła strzału, perfect: idealnie naładowany. */
  look(mat, size, perfect) { return { ...LOOK[perfect ? 'ciezki' : size < 1 ? 'maly' : size > 1.2 ? 'sredni' : 'zwykly'], pal: PAL[mat] ? mat : 'mag', seed: Math.random(), way: 0, shed: 0, back: null }; }

  /** Co klatkę: gdzie są pociski. Woła to główna pętla, więc widać je także wtedy, gdy zasady stoją (Cięcie Ciszy, porażka). */
  draw(bolts, dt, charge = 0) {
    const G = this.G, hide = G.ult?.active || G.finale?.on, d = V(), C = V(), B = V();
    if (!hide) for (const b of bolts) {
      const L = b.look, p = b.m.position, sp = b.v.length() || 1; d.copy(b.v).divideScalar(sp); L.back ??= d.clone(); L.back.lerp(d, 1 - Math.exp(-13 * dt)).normalize(); L.way += sp * dt; if (b.orb) continue;
      const len = Math.min(L.len, .7 + L.way * .8), O = this.lot[L.pal]; C.copy(p).addScaledVector(d, -len * .5); B.copy(C).addScaledVector(L.back, -len * .5);
      O.put(p, C, B, L.w, 3, L.seed); if (L.heavy) { O.put(p, C, B, L.w, 1, L.seed); O.put(p, C, B, L.w, 2, L.seed); } O.put(p, C, B, L.w, 0, L.seed);
      for (const gap = L.heavy ? 2.1 : 5; L.way - L.shed > gap; L.shed += gap) { const at = V().copy(p).addScaledVector(d, -len * rnd(.45, .8)), h = L.heavy ? rnd(.55, 1) : rnd(.24, .4); this.ogniki[L.pal].add([{ p: at, d: V().randomDirection().multiplyScalar(.7).addScaledVector(d, -.6).add(V(0, .45, 0)).normalize(), h, w: h * .17, life: L.heavy ? .30 : .17, lean: V(0, .3, 0) }]); } // strzępy, które odrywają się po drodze
    }
    for (const k in this.lot) { this.lot[k].done(dt); this.ogniki[k].update(dt); }
    // ładowanie: ogień zbiera się na kamieniu kostura
    const P = G.player, c = hide ? 0 : clamp(charge / .5, 0, 1); if (c > .12) { const a = P.staffTip(), up = V(0, .14 + .12 * c, 0), full = charge >= .5 ? 1 + .12 * Math.sin(charge * 50) : 1; this.zar.set(G.scene, a.clone().addScaledVector(up, -1), a.clone().add(up), .06 + .07 * c, (.22 + .50 * c) * full, 1, dt); } else this.zar.hide();
  }

  /** Kępka języków w płaszczyźnie prostopadłej do dir. */
  fan(pal, at, dir, n, R, w, life, push, lift = 0, lag = 0) {
    const x = V().crossVectors(dir, UP); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize(); const y = V().crossVectors(x, dir).normalize(), L = [], a0 = rnd(0, TAU);
    for (let i = 0; i < n; i++) { const a = a0 + (i + rnd(-.3, .3)) / n * TAU, d = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)); L.push({ p: at.clone().addScaledVector(d, .04), d: d.clone().addScaledVector(dir, push).addScaledVector(UP, lift).normalize(), h: R * rnd(.55, 1.1) * (1 + lift * d.y * .5), w: w * rnd(.75, 1.2), lag, life: life * rnd(.7, 1.1), lean: V(0, .22, 0).addScaledVector(dir, push * .4) }); }
    this.ogniki[pal].add(L);
  }
  /** Błysk przy kosturze w chwili strzału. */
  blysk(b) {
    const { look: L, v } = b, p = b.m.position, d = v.clone().normalize(); if (L.heavy) { this.fan(L.pal, p, d, 9, 1.15, .13, .24, .35); this.fan(L.pal, p, d, 4, 1.5, .17, .20, 1.6); } else this.fan(L.pal, p, d, L.w > .2 ? 6 : 5, L.w > .2 ? .72 : .52, .065, .13, .8);
  }
  /** Moc zebrana: krótki rozbłysk na kamieniu, znak, że to jest ten moment. */
  gotowe(p) { const d = V().subVectors(this.G.camera.position, p).normalize(); this.fan('mag', p, d, 9, .78, .075, .22, .1); }
  /** Trafienie: strzępy ognia na boki, iskry i żar, który jeszcze chwilę płonie na bossie. ground: strzał wbił się w posadzkę. */
  trafienie(b, ground = false) {
    const { look: L, v } = b, d = v.clone().normalize(), p = b.m.position.clone(), H = L.heavy, k = L.w / .19, up = V(0, 1, 0); if (ground) { p.y = .05; d.set(0, -1, 0); } else p.addScaledVector(d, -.7);
    const O = this.ogniki[L.pal], out = d.clone().negate(); this.fan(L.pal, p, out, H ? 11 : 6, H ? 2.0 : .78 * k ** .6, H ? .23 : .10 * k ** .5, H ? .40 : .24, .3, ground ? 0 : .7);
    if (!ground) O.add(Array.from({ length: H ? 5 : 2 }, (_, i) => { const h = (H ? rnd(.8, 1.4) : rnd(.38, .60)) * (i ? .8 : 1); return { p: p.clone().add(V(rnd(-1, 1), rnd(-.6, .3), rnd(-1, 1)).multiplyScalar(H ? .55 : .16)), d: up, h, w: h * .19, lag: .05 + i * .03, life: H ? rnd(.6, .85) : rnd(.32, .46), lean: V(rnd(-.2, .2), 0, rnd(-.2, .2)) }; }));
    iskry(this.G, p, { n: H ? 18 : 5, dir: out, speed: H ? 13 : 8, up: 2, size: H ? .22 : .15, life: H ? .55 : .32, gravity: 8, spread: .1, pal: PAL[L.pal] }); if (H) this.G.fx.light(p, L.pal === 'blood' ? 0xff3322 : 0x8a5cff, 46, .25);
  }
  clear() { for (const k in this.lot) { this.lot[k].mesh.visible = false; this.ogniki[k].clear(); } this.zar.hide(); }
}
