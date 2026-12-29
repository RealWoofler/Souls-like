import * as THREE from 'three';
import { V, TAU, PAL, ZAR, WZORY, ink, rnd, num, clamp, zKostura, wypchniete, gruz } from './czar_baza.js?v=cb0275b6';
import { jezyki, rozbryzg, iskry, pekniecie, dym, grot } from './rysy.js?v=cb0275b6';

/**
 * Sobowtór: zwęglony posąg maga, a w środku ten sam ogień, który bucha mu z karku.
 * Każdy przyjęty cios wyrywa z niego kawał (bark, biodro, pierś) i z tej dziury zaczyna bić ogień, więc po samym ciele widać, ile ciosów już zebrał.
 * Pełny rozpada się i leci w bossa. Z Krwawym paktem wszystko jest czerwone.
 * uHeat, uRed, uA i uT ustawia nowe.js.
 */
const RANY = [[1.62, .24, .27], [.92, -.22, .31], [1.30, -.04, .27]]; // [wysokość, w bok, promień] kolejnych dziur
function cialo() {
  const m = ink(ZAR, `uniform float uHeat; varying vec3 vO, vN, vW, vR; void main(){ vO = position; vec4 q = modelMatrix * vec4(position, 1.); vec3 wn = normalize(mat3(modelMatrix) * normal); q.xyz += wn * .012 * uHeat; vW = q.xyz; vN = wn; gl_Position = projectionMatrix * viewMatrix * q; }`, WZORY + `uniform float uTorn, uLeap, uRed; uniform vec3 uBase, uOs; uniform vec4 uRana[3];
    varying vec3 vO, vN, vW; void main(){ vec3 nn0 = gl_FrontFacing ? vN : -vN, e = normalize(cameraPosition - vW), rel = vW - uBase; float n1 = N(vO * 9.).r, n2 = N(vO * 22. + 4.).g, n3 = N(vO * 52.).r, fr = clamp(1. - dot(normalize(nn0 + 1e-5), e), 0., 1.); vec3 C = mix(uCol, vec3(1.7, .10, .16), uRed), H = mix(uHot, vec3(3.0, .7, .55), uRed), c;
      vec2 v = plyty(vO * vec3(9.4, 7.2, 9.4) + vec3(n1, n2, n1) * .38); float gone = uLeap * 1.05 + (1. - uA) * 1.2 + uTorn * .10, id = v.y; if (id < gone - .02) discard; /* popiół odpada płatami */
      float ra = 9.; for (int i = 0; i < 3; i++) if (uRana[i].w > .01) ra = min(ra, (distance(rel, uRana[i].xyz) + (id - .5) * .20 + n1 * .10) / uRana[i].w); if (ra < 1.) discard; /* wyrwane kawały mają brzeg łamany wzdłuż płyt */
      float near = max(smoothstep(.10, .0, id - gone) * step(.01, uLeap + 1. - uA) * smoothstep(.30, .02, v.x), smoothstep(1.35, 1.0, ra));
      vec3 nr = normalize(nn0 + vec3(n1, n2, n1 - n2) * .5 + vec3(n3, n2, n3) * .35), L = normalize(vec3(.42, .80, .34)); float lit = max(dot(nr, L), 0.), t = lit > .60 ? 1. : lit > .27 ? .5 : .2, hatch = step(.38 + lit, .5 + .5 * sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * .85));
      c = vec3(.046, .040, .060) * (.7 + .8 * n1 + .5 * n3) * t * 2.2 * (1. - .4 * hatch); c = mix(c, vec3(.19, .18, .23) * t, smoothstep(.55, .95, n2 + n3 * .7 + nn0.y * .35) * .7); /* siwy popiół na wierzchu */
      float lat = abs(dot(rel, vec3(uOs.z, 0., -uOs.x))), chest = smoothstep(.25, .45, abs(dot(nn0, uOs))) * step(lat, .235) * step(1.20, rel.y) * step(rel.y, 1.70), rib = max(smoothstep(.10, .42, sin((rel.y + lat * .30) * 92.)) * step(.03, lat), smoothstep(.034, .022, lat)) * chest, coll = smoothstep(1.70, 1.74, rel.y) * step(rel.y, 2.02) * step(length(rel.xz), .46);
      c = mix(c, vec3(.60, .56, .68) * (.30 + .75 * t) * (.8 + .5 * n1), max(rib, coll * .85) * smoothstep(-.62, -.25, n2 + n1 * .4) * (1. - uLeap)); /* żebra i kołnierz: po nich od razu widać, czyja to kopia */
      float w = .012 + .028 * uHeat, pulse = .78 + .22 * sin(uT * 5. + id * 12.), cr = (1. - smoothstep(w * .4, w + .035, v.x + n3 * .045)) * smoothstep(-.25, .40, n2 + n1 * .5 - .12 + uHeat * .7); c = mix(c, vec3(.006, .002, .014), smoothstep(.20, .0, v.x) * .7); c = mix(c, mix(C, H * .6, smoothstep(.45, 1.4, n1 + uHeat)) * pulse, cr); c += C * exp(-v.x * 13.) * (.08 + .20 * uHeat) * pulse; c += C * .42 * pow(fr, 3.);
      c = mix(c, mix(C * .8, H * .75, smoothstep(.6, 1.1, near + n3 * .3)), near * near * smoothstep(-.3, .5, n2 + near)); if (!gl_FrontFacing) c = mix(vec3(.010, .003, .022), C * .85, smoothstep(-.15, .75, n1 + n2 * .7 + uHeat * .25)); if (!gl_FrontFacing) c = mix(c, H * .55, smoothstep(.55, 1.2, n1 + n3 * .6 + uHeat * .3)); /* przez dziury widać rozpalone wnętrze */
      gl_FragColor = vec4(c, 1.); }`, { uRed: num(), uTorn: num(), uLeap: num(), uBase: { value: V() }, uOs: { value: V(0, 0, 1) }, uRana: { value: RANY.map(() => new THREE.Vector4(0, 0, 0, 0)) } });
  m.transparent = false; m.depthWrite = true; m.blending = THREE.NormalBlending; m.side = THREE.DoubleSide; m.uniforms.uHeat.value = 0; m.uniforms.uA.value = 0; return m;
}
const barwa = (d) => (d.twin ? PAL.krew : ZAR);
const bryly = (G, n, f, o) => gruz(G, Array.from({ length: n }, (_, i) => ({ ...f(i), i: i * 7 + 3 })), { base: [.050, .043, .062], heat: 1.05, ...o });
const wokol = (d, r = .35) => { const a = rnd(0, TAU); return V(d.pos.x + Math.cos(a) * r, rnd(.3, 2), d.pos.z + Math.sin(a) * r); };
const doBossa = (G, d) => { const b = V().subVectors(G.boss.center, d.pos).setY(0); return b.lengthSq() < .01 ? V(0, 0, -1) : b.normalize(); };

export const SOBOWTOR = {
  mat: cialo,
  /** Ogień na jego karku: ten sam co u maga, z każdym ciosem jaśniejszy. */
  paint: (m) => (u) => { const { uHeat: h, uRed: r, uA: a } = m.uniforms, k = .82 + .55 * h.value, q = (x, y) => (x + (y - x) * r.value) * k; u.uTint.value.set(q(.80, 2.2), q(.42, .13), q(2.05, .18)); u.uFade.value = Math.min(1, a.value); },
  /** Czarny ogień bije z ziemi i zostawia w sobie drugiego maga. */
  born(G, d) {
    const p = d.pos; d.torn = 0; d.next = 0; d.ognie = []; d.at = p.clone(); zKostura(G, ZAR); pekniecie(G, p, 3, { hold: .3, heal: .7, rays: 8 });
    const L = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rnd(-.2, .2), r = rnd(.3, .8), o = V(Math.cos(a), 0, Math.sin(a)); L.push({ p: V(p.x, .02, p.z).addScaledVector(o, r), h: rnd(1.4, 3.6), w: rnd(.14, .28), lag: rnd(0, .08), life: rnd(.35, .6), lean: o.multiplyScalar(-.18) }); } jezyki(G, L, { rate: 17 });
    dym(G, [[V(p.x, .1, p.z), 3.4, .5]], { life: 1.1 }); iskry(G, V(p.x, 1.2, p.z), { n: 26, speed: 5, up: 4, size: .2, life: .8, gravity: -1, spread: .6 });
  },
  /** Cios wyrywa kawał ciała, a z dziury do końca bije ogień. */
  wound(G, d) {
    const pal = barwa(d), b = doBossa(G, d), x = V(-b.z, 0, b.x), n = Math.min(d.hits, 3), [y, s, r] = RANY[n - 1], c = d.pos.clone().addScaledVector(x, s).setY(y); d.torn = d.hits; d.mat.uniforms.uRana.value[n - 1].set(c.x - d.pos.x, y, c.z - d.pos.z, r);
    rozbryzg(G, c, b.clone().negate(), { R: 1.5, n: 10, w: .16, life: .28, push: .9, pal }); iskry(G, c, { n: 22, dir: b.clone().negate(), speed: 11, up: 4, size: .28, life: .7, gravity: 10, pal });
    bryly(G, 5, () => ({ p: c.clone().add(V(rnd(-.25, .25), rnd(-.3, .3), rnd(-.25, .25))), v: b.clone().multiplyScalar(-rnd(4, 8)).add(V(rnd(-3, 3), rnd(3, 7), rnd(-3, 3))), s: rnd(.13, .26) }), { pal });
    const L = Array.from({ length: 4 + n }, (_, i) => ({ p: c.clone().add(V(rnd(-1, 1), rnd(-.6, .4), rnd(-1, 1)).multiplyScalar(r * .55)), d: x.clone().multiplyScalar(Math.sign(s) * rnd(.1, .6)).add(V(0, 1, 0)).addScaledVector(b, -rnd(0, .4)).normalize(), h: i % 3 ? rnd(.40, .65) : rnd(.80, 1.1), w: rnd(.08, .13), lean: V(0, .4, 0) })); d.ognie.push(jezyki(G, L, { pal, loop: true, rate: 16 }));
    if (d.hits > 2) { wypchniete(G, d.pos, 1.7, { n: 16, H: 1.3, pal, life: .36 }); pekniecie(G, d.pos, 4, { pal, hold: .3, heal: .6 }); } // pełny: zaraz ruszy
  },
  tick(G, d, dt) {
    const u = d.mat.uniforms, pal = barwa(d); u.uBase.value.copy(d.pos); u.uOs.value.set(Math.sin(d.m.rotation.y), 0, Math.cos(d.m.rotation.y)); u.uTorn.value += (d.torn / 3 - u.uTorn.value) * (1 - Math.exp(-20 * dt)); const go = V().subVectors(d.pos, d.at); d.at.copy(d.pos);
    for (const f of d.ognie) { const q = f.u, P = f.mesh.geometry.attributes.aP; q.uCol.value.set(...pal[0]); q.uHot.value.set(...pal[1]); q.uK.value = 1 + .12 * d.torn + d.hot * .6; if (go.lengthSq() > 1e-8) { for (let i = 0; i < P.count; i++) P.setXYZW(i, P.getX(i) + go.x, P.getY(i) + go.y, P.getZ(i) + go.z, P.getW(i)); P.needsUpdate = true; } } // bliźniak robi krok w bok: ogień idzie za nim
    if ((d.next -= dt) <= 0) { d.next = .22; iskry(G, wokol(d), { n: 3 + d.torn, speed: 1.2, up: 1.6, size: .16, life: 1, gravity: -1.2, flutter: .4, pal }); } // płatki popiołu
    if (d.leap) { const k = clamp((d.t - d.t0) / .3, 0, 1); u.uLeap.value = k; d.chunk = (d.chunk ?? 0) + dt * 60; while (d.chunk > 1) { d.chunk -= 1; const v = V().subVectors(G.boss.center, d.pos).normalize().multiplyScalar(rnd(16, 34)); bryly(G, 1, () => ({ p: wokol(d, .3).setY(d.pos.y + rnd(.4, 1.8)), v: v.clone().add(V(rnd(-2, 2), rnd(0, 4), rnd(-2, 2))), s: rnd(.14, .34), life: rnd(.5, .8) }), { pal, gravity: 6 }); } }
  },
  leap(G, d) { for (const f of d.ognie) f.end(.18); const k = d.hits * .12; grot(G, d.pos.clone().setY(1.3), G.boss.center.clone(), { w: .9 + k, len: 9, dur: .3, pal: barwa(d), stay: .22 }); wypchniete(G, d.pos, 1.4, { n: 10, H: 1 + k, pal: barwa(d), life: .3 }); },
  /** Uderzenie w bossa: im więcej zebranych ciosów, tym większe. */
  boom(G, p, n, d) {
    const pal = barwa(d), e = V().subVectors(G.camera.position, p).setY(0).normalize(), c = p.clone().addScaledVector(e, G.boss.radius * .7); rozbryzg(G, c, e, { R: 5 + n * .7, n: 18 + n * 3, w: .55, life: .55, push: .35, pal }); wypchniete(G, V(G.boss.pos.x, 0, G.boss.pos.z), 5, { n: 30, H: 2.4 + n * .4, pal, life: .5 }); pekniecie(G, G.boss.pos, 8 + n, { pal, hold: .4, heal: .8 }); iskry(G, c, { n: 80, speed: 22, up: 6, size: .4, life: .9, gravity: 14, pal });
    bryly(G, 9 + n * 2, () => ({ p: c.clone().add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), v: V().randomDirection().multiplyScalar(rnd(7, 15)).addScaledVector(e, 5).add(V(0, 5, 0)), s: rnd(.18, .46) }), { pal });
  },
  gone(G, d) { for (const f of d.ognie) f.end(.1); },
  probki(G, group) { group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cialo())); bryly(G, 1, () => ({ p: V(), v: V(), s: .1 }), {}); },
};
