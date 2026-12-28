import * as THREE from 'three';
import { V, UP, TAU, PAL, ZAR, WZORY, FIOLET, PRO, OUT, ink, free, attrs, rnd, num, clamp, lerp, zKostura, wypchniete, gruz } from './czar_baza.js?v=a45a8ec4';
import { jezyki, rozbryzg, iskry, pekniecie } from './rysy.js?v=a45a8ec4';

/**
 * Włócznie z kości: kolczasty kręgosłup nanizany na sznur żaru, na końcu żebro jak ostrze. W locie się wije, po wbiciu sztywnieje.
 * Między kręgami narasta żar: od rany w stronę końca rozpala się przerwa za przerwą. Gdy świecą wszystkie, włócznia płonie i można ją wyrwać.
 */
export const ZARK = [[1.75, .50, .10], [3.1, 1.55, .55]], KOSC = [.60, .555, .455], TIP = 2.25;
/** Bryła z pierścieni wzdłuż osi z. ring(u) -> { z, x, y, r }, r może zależeć od kąta; aQ: [u, kąt, rodzaj, los]. */
function rura(out, n, m, ring, kind, seed) {
  const o = out.p.length / 3, P = []; for (let i = 0; i <= n; i++) { const q = ring(i / n); for (let j = 0; j <= m; j++) { const a = j / m * TAU, r = typeof q.r === 'function' ? q.r(a) : q.r; P.push(V(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, q.z)); out.q.push(i / n, a, kind, seed); } }
  const at = (i, j) => P[clamp(i, 0, n) * (m + 1) + ((j % m) + m) % m]; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const t = V().subVectors(at(i + 1, j), at(i - 1, j)), s = V().subVectors(at(i, j + 1), at(i, j - 1)), k = s.cross(t).normalize(); const p = P[i * (m + 1) + j]; out.p.push(p.x, p.y, p.z); out.n.push(k.x, k.y, k.z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j; out.i.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
}
const gotowa = (o) => { const g = attrs({ position: [o.p, 3], normal: [o.n, 3], aQ: [o.q, 4] }); g.setIndex(o.i); g.userData.keep = true; return g; }, BRYLY = {}, los = (s) => { let x = s * 7919 + 13; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
/** Kolec: wygięty stożek z punktu p w stronę d, długi na l. */
function kolec(out, p, d, l, r, bend, kind = 1, flat = 1) {
  const o = { p: [], n: [], q: [], i: [] }; rura(o, 7, 6, (u) => ({ z: u * l, x: bend * l * u * u, y: 0, r: (a) => r * (1 - u) ** .8 * (1 - (1 - flat) * Math.abs(Math.sin(a))) + .002 }), kind, out.q.length); const Q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V().copy(d).normalize()), v = V(), b = out.p.length / 3;
  for (let i = 0; i < o.p.length; i += 3) { v.fromArray(o.p, i).applyQuaternion(Q).add(p); out.p.push(v.x, v.y, v.z); v.fromArray(o.n, i).applyQuaternion(Q); out.n.push(v.x, v.y, v.z); } out.q.push(...o.q); out.i.push(...o.i.map((x) => x + b));
}
const rnd2 = (R, a, b) => a + R() * (b - a);
/** Dziewięć grubych kręgów coraz mniejszych ku przodowi, każdy z trzema kolcami, między nimi sznur żaru (rodzaj 2), z przodu długie, płaskie żebro. */
function kregi(i) {
  if (BRYLY[i]) return BRYLY[i]; const R = los(i + 31), o = { p: [], n: [], q: [], i: [] }, N = 9, ph = R() * 6;
  for (let k = 0; k < N; k++) {
    const u = k / (N - 1), z = lerp(-2.45, .92, u), s = lerp(1.05, .66, u) * (1 - .30 * Math.exp(-k * 1.4)), a0 = ph + k * .22, h = .30 * s; rura(o, 8, 12, (v) => ({ x: 0, y: 0, z: z + (v - .5) * h, r: (a) => s * (.235 - .062 * Math.sin(Math.PI * v) + .022 * Math.cos(a * 4 + k)) * (v === 0 || v === 1 ? .5 : 1) }), 0, R());
    for (const [da, l, w] of [[0, .74, .085], [2.25, .46, .068], [-2.25, .46, .068]]) { const a = a0 + da; kolec(o, V(Math.cos(a) * .15 * s, Math.sin(a) * .15 * s, z), V(Math.cos(a), Math.sin(a), -.75 - .35 * R()), l * s * rnd2(R, .85, 1.15), w * s, -.22, 1, .6); }
  }
  rura(o, 40, 8, (u) => ({ x: 0, y: 0, z: lerp(-2.5, 1.05, u), r: (a) => .115 * lerp(1.05, .66, u) * (1 + .22 * Math.sin(a * 2 + u * 40)) }), 2, R());
  kolec(o, V(0, 0, .98), V(Math.cos(ph) * .06, Math.sin(ph) * .06, 1), TIP - .98, .20, .10, 0, .34); for (const q of [1, -1]) kolec(o, V(Math.cos(ph) * .10 * q, Math.sin(ph) * .10 * q, 1.12), V(Math.cos(ph) * q * .9, Math.sin(ph) * q * .9, -.55), .50, .065, -.3, 1, .55);
  return BRYLY[i] = gotowa(o);
}
/** Stara kość: jasna w świetle, brudna w zagłębieniach, z porami i podłużnymi rysami. uRipe: dokąd doszedł żar (0-1), uIn: blask zaraz po rzucie, wbiciu i wyrwaniu. */
const kosc = () => { const m = ink(ZARK, `attribute vec4 aQ; varying vec3 vO, vN, vW; varying vec4 vQ; uniform float uWig, uAge, uSd; vec3 fala(vec3 p){ float k = smoothstep(2.2, -2.4, p.z); p.x += sin(p.z * 2.6 - uAge * 34. + uSd) * .26 * k * uWig; p.y += cos(p.z * 2.1 - uAge * 29. + uSd) * .18 * k * uWig; return p; }
    void main(){ vO = position; vQ = aQ; vec4 q = modelMatrix * vec4(fala(position), 1.); vW = q.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }`, WZORY + `
    uniform vec3 uBone; uniform float uIn, uSd, uSoot, uRipe; varying vec3 vO, vN, vW; varying vec4 vQ; void main(){ vec3 q = vec3(vO.xy * 11., vO.z * 2.6) + uSd * 7.; float n1 = N(q).r, n2 = N(q * vec3(2.7, 2.7, 2.2) + 3.).g, n3 = N(vec3(vO * 46.) + uSd).r, fib = N(vec3(vO.xy * 60., vO.z * 5.)).g, spike = step(.5, vQ.z) * step(vQ.z, 1.5), rope = step(1.5, vQ.z);
      vec3 nr = normalize(vN + vec3(n1, n2, n1 - n2) * .42 + vec3(n3, fib, n3) * .30), L = normalize(vec3(.42, .80, .34)), e = normalize(cameraPosition - vW); float lit = max(dot(nr, L), 0.), t = lit > .58 ? 1. : lit > .20 ? .62 : .27, hatch = step(.34 + lit * 1.3, .5 + .5 * sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * .85));
      float front = (1.05 - vO.z) / 3.55, lit1 = smoothstep(-.03, .10, uRipe * 1.16 - front), full = smoothstep(.97, 1., uRipe), pulse = .82 + .18 * sin(uT * 7. + vO.z * 3.), heat = clamp(max(lit1 * (.50 + .20 * uRipe + .30 * full * pulse), uIn), 0., 1.3); /* żar idzie od grotu ku końcowi */
      vec3 bone = uBone * (.86 + .30 * n1 + .24 * fib); float pore = smoothstep(.30, .62, n3 + n2 * .5), soot = smoothstep(.10, .85, n1 * .8 + n2 * .7 + uSoot); bone = mix(bone, vec3(.115, .080, .070), soot * .80); bone *= 1. - .45 * pore; vec3 c = bone * t * 1.55 * (1. - .34 * hatch) + ${FIOLET} * .10 * pow(clamp(1. - dot(vN, e), 0., 1.), 2.5);
      float end = (1. - spike) * (1. - rope) * smoothstep(.22, .0, min(vQ.x, 1. - vQ.x)) * step(vO.z, 1.02), cr = abs(N(vec3(vO.xy * 9., vO.z * 1.9) + uSd * 3.).r + n2 * .22), w = .012 + .035 * heat, line = (1. - smoothstep(w * .5, w + .025, cr)) * (1. - spike) * smoothstep(.2, .9, heat);
      c = mix(c, vec3(.020, .010, .016), end * .75); vec3 hot = mix(uCol * .75, uHot * .55, smoothstep(.6, 1.3, heat + n1 * .35)); c = mix(c, hot * pulse, line * .7); c += uCol * end * heat * .30 * pulse; c = mix(c, uCol * .8 * pulse, end * smoothstep(.45, 1.1, heat + n1 * .5) * .6); /* ścianki kręgów świecą od żaru, sama kość zostaje kością */
      c = mix(c, uCol * .9 * pulse, smoothstep(.62, 1., vQ.x + n1 * .1) * spike * full * .8); if (rope > .5) c = mix(vec3(.016, .006, .026) + ${FIOLET} * .10 * smoothstep(.1, .6, n2), mix(uCol * .9, uHot * .75, smoothstep(.45, 1.25, heat + n2 * .4)) * pulse, smoothstep(.02, .5, heat + n2 * .15));
      gl_FragColor = vec4(c * uA, 1.); }`, { uBone: { value: V(...KOSC) }, uIn: num(.25), uSd: num(), uSoot: num(-.30), uRipe: num(), uWig: num(), uAge: num() }); m.transparent = false; m.depthWrite = true; m.blending = THREE.NormalBlending; m.side = THREE.DoubleSide; return m; };
/** Ogień wzdłuż włóczni: pas zwrócony do kamery, od grotu ku końcowi i dalej; w locie fioletowy, bo to ogień maga, a dojrzały przechodzi w żar. uK: siła, uLen: jak daleko ciągnie się za nią. */
const OGIEN = (() => { let g; return () => { if (g) return g; const p = [], ix = []; for (let i = 0; i <= 20; i++) { p.push(i / 20, -1, 0, i / 20, 1, 0); if (i < 20) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } g = attrs({ position: [p, 3] }); g.setIndex(ix); g.userData.keep = true; return g; }; })();
const plomyk = () => free(OGIEN(), ink(ZAR, `uniform float uK, uLen, uWid; varying vec2 vP; varying vec3 vW; void main(){ float t = position.x; vec3 a = (modelMatrix * vec4(0., 0., ${(TIP * .8).toFixed(2)}, 1.)).xyz, b = (modelMatrix * vec4(0., 0., -2.5 - uLen, 1.)).xyz, ax = normalize(b - a), p = mix(a, b, t); p.y += t * t * uLen * .10; vec3 s = normalize(cross(ax, cameraPosition - p) + 1e-5); vP = vec2(t, position.y * 2.); p += s * position.y * uWid * 2.; vW = p; ${PRO} }`,
  `uniform float uK, uLen, uSd, uWid; varying vec2 vP; varying vec3 vW; void main(){ float t = vP.x, body = smoothstep(0., .16, t) * (1. - .55 * smoothstep(.55, 1., t)); vec4 o = plomien(vP.y, t * .8 + .1, (4.6 + uLen) / uWid * .55, body * (.55 + .45 * uK), .95 - .62 * uK + .75 * smoothstep(.45, 1., t), 1.15, .30 * uK * exp(-t * 1.6), uSd) * uA * oslona(vW); ${OUT}`, { uK: num(1), uLen: num(3), uSd: num(Math.random() * 30), uWid: num(.36) }), 4);

/** Barwa żaru we wbitych kościach: w połączeniu z niebem błękitna, ze słońcem ognista. */
const barwa = (G) => { const B = G.spells?.bones; return !B ? ZARK : B.fire ? PAL.slonce : PAL.niebo; };
const DZ = V(), kosci = (G, at, n, dir, s, sp) => gruz(G, Array.from({ length: n }, (_, i) => ({ p: at.clone().add(V(rnd(-.5, .5), rnd(-.5, .5), rnd(-.5, .5))), v: V().randomDirection().multiplyScalar(sp * rnd(.5, 1)).addScaledVector(dir, sp * .7).add(V(0, sp * .4, 0)), s: s * rnd(.6, 1.2), long: rnd(2.2, 4), life: rnd(.7, 1.2), i: i * 5 + 1 })), { pal: ZARK, base: KOSC, heat: .5 });
export const KOSCI = {
  cast(G) { zKostura(G, PAL.kosc, { k: 1.1 }); },
  spear(i) {
    const g = new THREE.Group(), m = new THREE.Mesh(kregi(i), kosc()), f = plomyk(); m.castShadow = true; m.frustumCulled = false; m.material.uniforms.uSd.value = i * 1.7 + 1; m.material.uniforms.uWig.value = 1; g.add(m, f); g.userData.k = { m, f, u: m.material.uniforms, q: f.material.uniforms, hit: 0, glow: 0, fire: 0 }; return g;
  },
  thrown(G, l) { const p = l.m.position, d = DZ.copy(l.v).normalize().clone(), L = []; for (let i = 0; i < 6; i++) { const q = V().randomDirection(); q.addScaledVector(d, -q.dot(d)).normalize(); L.push({ p: p.clone(), d: q.addScaledVector(d, .5).normalize(), h: rnd(.8, 1.7), w: rnd(.09, .15), life: rnd(.16, .28), lean: d.clone().multiplyScalar(-.5) }); } jezyki(G, L, { pal: PAL.cien, rate: 34 }); iskry(G, p, { n: 9, dir: d, speed: 9, size: .22, life: .4, gravity: 9, pal: PAL.kosc }); l.m.userData.k.u.uAge.value = Math.random(); },
  tick(G, l, dt, ripe) {
    const k = l.m.userData.k; if (!k) return; const stuck = l.state === 'boss' || l.state === 'ground', { u, q } = k; u.uT.value += dt; q.uT.value += dt; u.uAge.value += dt; if (stuck) k.hit += dt;
    const full = stuck && ripe >= 1, want = stuck ? 0 : l.state === 'back' ? .9 : l.state === 'hole' ? .55 : 0; k.glow += (want - k.glow) * (1 - Math.exp(-(l.state === 'back' ? 30 : 6) * dt)); u.uIn.value = k.glow + (stuck ? Math.exp(-k.hit * 7) * .6 : 0); u.uRipe.value = stuck ? ripe : l.state === 'back' ? u.uRipe.value : 0;
    k.fire += ((full ? 1 : stuck ? .30 * ripe : 0) - k.fire) * (1 - Math.exp(-11 * dt)); for (const [v, a, b] of [[q.uCol, ZAR[0], ZARK[0]], [q.uHot, ZAR[1], ZARK[1]]]) v.value.set(...a).lerp(DZ.set(...b), Math.min(1, k.fire * 1.6)); // żar przejmuje fioletowy ogień
    const J = stuck && barwa(G); for (const [v, a, i] of [[u.uCol, ZARK[0], 0], [u.uHot, ZARK[1], 1]]) v.value.lerp(DZ.set(...(J ? J[i] : a)), 1 - Math.exp(-10 * dt)); if (J && J !== ZARK) for (const [v, i] of [[q.uCol, 0], [q.uHot, 1]]) v.value.lerp(DZ.set(...J[i]), Math.min(1, k.fire * 1.6)); // w połączeniu żar bierze barwę burzy albo stosu
    const beat = full ? .5 + .5 * Math.sin(G.time * 18) : 0, fk = stuck ? (full ? 1.25 + beat * .25 : .14 + ripe * .22) : .92, fl = stuck ? (full ? 1.5 : .3) : l.state === 'back' ? 1.4 : l.state === 'hole' ? 5.5 : 3; q.uK.value += (fk - q.uK.value) * (1 - Math.exp(-12 * dt)); q.uLen.value += (fl - q.uLen.value) * (1 - Math.exp(-14 * dt));
    if (full && (k.next = (k.next ?? 0) - dt) <= 0) { k.next = .13; const Q = l.m.getWorldQuaternion(new THREE.Quaternion()), d = V(0, 0, 1).applyQuaternion(Q); jezyki(G, [0, 1].map(() => { const q = V().randomDirection(); q.addScaledVector(d, -q.dot(d)); return { p: l.m.getWorldPosition(V()).addScaledVector(d, rnd(-3.6, 1)), d: q.multiplyScalar(.6).add(V(0, .9, 0)).normalize(), h: rnd(.9, 1.7), w: rnd(.12, .18), life: rnd(.3, .45), lean: V(0, .4, 0) }; }), { pal: barwa(G), rate: 18, order: 5 }); } // gotowa włócznia nie przestaje płonąć
    if (l.state === 'hole') l.m.scale.setScalar(lerp(1.5, 2.3 * (G.spells.vortex?.size ?? 1), Math.min(1, (k.big = (k.big ?? 0) + dt * 3)))); // w czarnym słońcu rosną: mają być widoczne w wirze
    if (stuck) { const w = Math.exp(-k.hit * 7.5) * Math.sin(k.hit * 62); k.m.rotation.set(w * .11, w * .06, 0); u.uWig.value = Math.exp(-k.hit * 9) * .8; } else { k.m.rotation.set(0, 0, l.state === 'fly' ? l.t * 5 : l.t * 14); if (l.state === 'back') { const s = lerp(1, .45, Math.min(1, l.t / .1)); k.m.scale.set(s, s, lerp(1, .6, Math.min(1, l.t / .1))); u.uSoot.value = .4; u.uWig.value = .6; } }
  },
  /** Wbicie: q to miejsce rany w układzie bossa. */
  stab(G, l, q) { const { boss, camera } = G, w = boss.mesh.localToWorld(l.m.position.clone()), out = V().subVectors(w, boss.center).normalize(), at = boss.center.clone().addScaledVector(out, boss.radius * .85), e = V().subVectors(camera.position, at).normalize(); at.addScaledVector(e, .4); rozbryzg(G, at, out, { R: 1.9, n: 9, w: .20, life: .34, push: .7, pal: ZARK }); iskry(G, at, { n: 16, dir: out, speed: 11, up: 3, size: .3, life: .6, gravity: 13, pal: PAL.kosc }); G.fx.shake(.10); },
  floor(G, l) { const p = l.m.position.clone().setY(0); pekniecie(G, p, 2.6, { pal: ZARK, hold: .4, heal: .6, rays: 8 }); wypchniete(G, p, .9, { n: 9, H: 1, pal: ZARK, life: .3 }); kosci(G, p.clone().setY(.4), 2, UP, .11, 4); G.fx.shake(.06); },
  /** Gotowe: ze wszystkich przerw naraz strzela ogień, a włócznie od tej chwili płoną. */
  ripe(G, list) { const L = [], P = [], pal = barwa(G); for (const l of list) { const p = l.m.getWorldPosition(V()), Q = l.m.getWorldQuaternion(new THREE.Quaternion()), d = V(0, 0, 1).applyQuaternion(Q); for (let i = 0; i < 9; i++) { const at = p.clone().addScaledVector(d, lerp(-3.7, 1.2, i / 8)), q = V().randomDirection(); q.addScaledVector(d, -q.dot(d)); L.push({ p: at, d: q.add(V(0, .8, 0)).addScaledVector(d, -.35).normalize(), h: rnd(1.3, 2.9), w: rnd(.14, .22), lag: i * .008, life: rnd(.32, .55), lean: V(0, .4, 0) }); P.push(at); } } jezyki(G, L, { pal, rate: 24, order: 5 }); iskry(G, P, { n: 70, speed: 10, up: 5, size: .32, life: .8, gravity: 6, pal }); G.fx.light(G.boss.center, 0xff8a3a, 160, .35); G.fx.shake(.14); },
  /** Wyrwanie: kość pęka na drzazgi, do ręki wraca sam żarzący się rdzeń. */
  rip(G, l, k, inside) { const p = l.from.clone(), { camera, boss } = G, out = V().subVectors(p, boss.center).normalize(), at = inside ? boss.center.clone().addScaledVector(out, boss.radius * .85).addScaledVector(V().subVectors(camera.position, p).normalize(), .4) : p; kosci(G, p, 3, inside ? out : UP, .17, 9 + 5 * k); iskry(G, [p, at], { n: 18 + (k * 26 | 0), dir: inside ? out : null, speed: 12 + k * 9, up: 4, size: .36, life: .8, gravity: 14, pal: k > .6 ? ZARK : PAL.kosc }); if (inside) rozbryzg(G, at, out, { R: 1.3 + 1.7 * k, n: 7, w: .15 + .10 * k, life: .26 + .14 * k, push: 1, pal: k > .6 ? ZARK : PAL.zar }); },
  crumble(G, l, p) { kosci(G, p, 2, UP, .13, 3); iskry(G, p, { n: 12, speed: 5, size: .22, life: .5, gravity: 10, pal: PAL.kosc }); },
  gone(G, l) { const k = l.m.userData.k; if (!k) return; k.m.material.dispose(); k.f.material.dispose(); if (l.state === 'back' && l.t >= .3) iskry(G, l.m.position.clone(), { n: 7, speed: 3, size: .18, life: .3, gravity: -2, pal: ZARK }); l.m.userData.k = null; },
  probki(G, group) { for (let i = 0; i < 5; i++) group.add(this.spear(i)); kosci(G, V(), 1, UP, .1, 1); rozbryzg(G, V(), UP, { pal: ZARK }); },
};
