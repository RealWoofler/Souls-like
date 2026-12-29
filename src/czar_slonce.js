import * as THREE from 'three';
import { V, UP, TAU, PAL, WZORY, PLASKO, OUT, ink, free, tarcza, rnd, num, clamp, sm, zKostura, wypchniete, krater, skorupa, zuzel, bryla, gruz } from './czar_baza.js?v=cb0275b6';
import { ognie, iskry, dym, pekniecie, jezyki } from './rysy.js?v=cb0275b6';

/**
 * Upadłe słońce: ogromne, konające słońce schodzi prosto z góry na miejsce, które wskazał mag.
 * Płyty pancerza odrywają się od żywego żaru, a pod jego ciężarem posadzka pęka, zanim ono jej dotknie. Uderzenie rozrywa je i zostawia żarzący się krater.
 */
const P = PAL.slonce, CORE = [[1.5, .30, .05], [3.0, 1.35, .32]];

/** Płyty rozsuwają się (uOpen), a po rozerwaniu (uBoom, sekundy) każda leci swoją drogą i spada na posadzkę. */
const plyty = (n, R, o = {}) => { const m = zuzel(P, { head: 'uniform float uOpen, uBoom, uR; uniform vec3 uFly; mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), q = 1. - c; return mat3(q*a.x*a.x+c, q*a.x*a.y-s*a.z, q*a.x*a.z+s*a.y, q*a.x*a.y+s*a.z, q*a.y*a.y+c, q*a.y*a.z-s*a.x, q*a.x*a.z-s*a.y, q*a.y*a.z+s*a.x, q*a.z*a.z+c); }', vert: `
    vec3 c0 = aC * .87, ax = normalize(aR.xyz * 2. - 1. + 1e-3); float w = (aR.w - .5) * 6. * uBoom + (aR.x - .5) * uOpen * 1.3; mat3 M = rot(ax, w + uT * uOpen * (aR.y - .5) * .9); float sh = 1. - .75 * smoothstep(.75, 1.5, uBoom); p = c0 + M * (p - c0) * sh; n = M * n; p += aC * uOpen * (.10 + .55 * aR.z);
    if (uBoom > 0.) { vec3 d = normalize(aC + vec3(0., .25, 0.)); vec3 g = (d * (9. + 13. * aR.z) + uFly + vec3(0., 5. + 8. * aR.w, 0.)) * (1. - exp(-1.5 * uBoom)) / 1.5; g.y -= 15. * uBoom * uBoom; p += g / uR; }`, u: { uOpen: num(), uBoom: num(), uR: num(R), uFly: { value: V() }, ...o.u }, cell: o.cell ?? 2.6 }); const M = free(skorupa(n, { detail: o.detail ?? 18, deep: o.deep ?? .22, seed: o.seed ?? 5 }), m, 0); M.scale.setScalar(R); M.castShadow = true; return M; };
/** Rozpalone wnętrze: żar, który się przelewa i miejscami już stygnie. */
const zar = (R) => { const m = ink(CORE, 'varying vec3 vO, vN, vW; void main(){ vO = position; vec4 q = modelMatrix * vec4(position, 1.); vW = q.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }', WZORY + `varying vec3 vO, vN, vW; uniform float uDie; void main(){ vec3 q = vO * 2.6 + vec3(0., uT * .35, 0.); float n1 = N(q + uT * .2).r, n2 = N(q * 2.4 + n1 * 1.6 - uT * .5).g, n3 = N(q * 5.5 + n2 * 1.2).r, f = n1 * .5 + n2 * .55 + n3 * .4, e = 1. - max(dot(vN, normalize(cameraPosition - vW)), 0.); vec3 c = mix(vec3(.05, .006, .012), uCol * .50, smoothstep(-.30, .25, f - uDie)); c = mix(c, uHot * .55, smoothstep(.22, .85, f - uDie + .18 * e)); c = mix(c, vec3(.02, .004, .012), smoothstep(.12, .0, abs(n2 + n3 * .3)) * .75); gl_FragColor = vec4(c, 1.); }`, { uDie: num() }); m.transparent = false; m.depthWrite = true; m.blending = THREE.NormalBlending; m.side = THREE.FrontSide; const o = free(new THREE.SphereGeometry(1, 40, 28), m, 0); o.scale.setScalar(R); return o; };

/** Rwąca się korona i warkocz: jedna płaszczyzna wzdłuż lotu. R: promień, uTail: długość warkocza w promieniach, uDir: kierunek warkocza na ekranie. */
const KORONA = WZORY + `varying vec2 vP; varying vec3 vW; uniform float uR, uTail, uK, uLoop; void main(){ vec2 p = vP / uR; float r = length(p), a = atan(p.y, p.x); float back = max(p.y, 0.), w = mix(1., .42, smoothstep(0., uTail, back)), T = uT; /* ogień płynie do tyłu, w górę obrazu */
    vec2 fl = vec2(p.x / w, p.y); float side = abs(fl.x), n1 = N(vec3(p.x * 1.3, p.y * .62 - T * 2.6, 3.)).g, n2 = N(vec3(p.x * 3.6 + n1 * 1.1, p.y * 1.5 - T * 5.0 + n1, 7.)).r, n3 = N(vec3(p.x * 8.4 + n1 * 2.2, p.y * 3.4 - T * 9. + n2, 1.)).g;
    float body = p.y > 0. ? 1.18 - side - .92 * pow(back / uTail, 1.25) : 1.20 - r, t = clamp(back / uTail + max(r - 1., 0.) * .25, 0., 1.); float f = body + (n1 * .42 + n2 * .50 + n3 * .34) * (.40 + 1.15 * t) * 1.2 - .06;
    float pol = N(vec3(cos(a) * 1.7, sin(a) * 1.7, T * .9 - r * 1.6)).r + N(vec3(cos(a) * 4.6, sin(a) * 4.6, T * 1.4 - r * 3.)).g * .6, ring1 = 1.10 + (.42 + .62 * uLoop) * smoothstep(-.05 * uLoop, .9, pol) - r; /* krótkie języki na całym obwodzie */ f = max(f, ring1 * 1.2 + n3 * .2);
    float arc = 9.; if (uLoop > 0.) for (int k = 0; k < 5; k++) { float i = float(k), h = h2(vec2(i, 3.)), aa = i * 1.257 + h * .8 + T * .10, op = .5 + .5 * sin(T * (1.1 + h) + i * 2.4); vec2 c = vec2(cos(aa), sin(aa)) * (1.02 + .10 * h), q = p - c; q = mat2(c.x, -c.y, c.y, c.x) * q / length(c); /* pętle żaru wyrzucane z brzegu */ float rr = .20 + .34 * h * op, d = abs(length(q * vec2(.72, 1.)) - rr + N(vec3(p * 3.2, T * .7 + i)).r * .10) - .045 * (1. + n3); arc = min(arc, d + step(r, 1.) * 9.); }
    vec4 o = vec4(0.); float hole = smoothstep(.93, 1.0, r); /* na samej skorupie ognia prawie nie ma */ if (f > 0.) { vec4 c = look(f * .85, clamp(t * 1.1, 0., 1.), n2, n3, (.95 - .9 * t) * smoothstep(1.55, 1., r) * mix(.8, .30, uLoop) + .22 * (1. - t)); float al = (1. - exp(-c.a * .85)) * mix(.12, 1., hole); vec3 col = mix(c.rgb, vec3(.05, .012, .09) + uCol * .35 * smoothstep(.1, .7, n2 + n3), smoothstep(.30, .9, t) * .7); o = vec4(col * al, al); }
    if (arc < .09) { float s = smoothstep(.09, .0, arc); o = mix(o, vec4(mix(uCol * .7, uHot * .55, s * s), 1.) , s * uLoop); } float g = exp(-max(r - 1., 0.) * 2.6) * mix(.20, .11, uLoop) * hole; o.rgb += uCol * g * (1. - o.a); o *= uK; ${OUT}`;
const korona = (R, tail, loop) => { const top = R * (tail + 1.6), m = tarcza(ink(P, PLASKO, KORONA, { uR: num(R), uTail: num(tail), uK: num(1), uLoop: num(loop) }), R * 4.6, top + R * 2.3, 3); m.geometry.translate(0, (top - R * 2.3) / 2, 0); return m; };
/** Cień spadającego słońca: ciemność gęstnieje, posadzka pęka i żarzy się coraz mocniej, a poszarpany fioletowy brzeg wyznacza dokładnie pole uderzenia. */
const CIEN = WZORY + `varying vec2 vP; varying vec3 vW; uniform float uR, uK, uSd, uDeep; void main(){ if (dot(vW.xz, vW.xz) > 905.) discard; float r = length(vP) / uR, a = atan(vP.y, vP.x), n1 = N(vec3(vP * .6, uT * .5)).r, n2 = N(vec3(vP * 2.1, uT * 1.3)).g, n3 = N(vec3(vP * 5.2, uT * 2.2)).r; vec2 c1 = vec2(cos(a), sin(a)); float tn = N(vec3(c1 * 2.6 + uSd, uT * .9)).r * .6 + N(vec3(c1 * 7.5 + uSd, uT * 1.7)).g * .5;
    float in1 = smoothstep(1.0, .93, r), dark = in1 * (.30 + .52 * uK) * (.75 + .25 * smoothstep(1.2 - uK, 1.5 - uK * 1.3, 1.2 - r)); vec3 c = vec3(.012, .004, .020); float al = dark; vec2 v = plyty(vec3(vW.xz * .62, uSd)); /* pęknięcia trzymają się posadzki, gdy cień idzie za bossem */ float w = (.012 + .085 * uK * uK * uDeep) * smoothstep(-.30, .45, n1 + .5 * v.y) * smoothstep(uK * 1.25 + .05, uK * .9, r), cr = (1. - smoothstep(w * .4, w + .03, v.x + n3 * .04)) * step(.01, w) * in1; c = mix(c, mix(uCol * .45, uHot * .5, uK * uK * smoothstep(-.1, .6, n2)) * (.35 + .65 * uK), cr); al = max(al, cr * .95); c += uCol * .10 * exp(-v.x * 9.) * uK * in1;
    float tooth = .055 + .085 * smoothstep(-.1, .55, tn), d = 1. - r, rim = smoothstep(0., .012, d) * (1. - smoothstep(tooth * .45, tooth, d)); /* zęby ognia skierowane do środka; zewnętrzna krawędź to dokładny zasięg */ vec3 vi = vec3(.62, .24, 1.5); c = mix(c, mix(vi, vec3(1.3, .85, 2.3), smoothstep(.03, .0, d)) * (.65 + .5 * uK), rim * (.75 + .25 * n2)); al = max(al, rim * .95); if (al < .01) discard; gl_FragColor = vec4(c * al, al); }`;
const cien = (G, to, R, dur, deep) => { const m = tarcza(ink(P, PLASKO, CIEN, { uR: num(R), uK: num(), uSd: num(rnd(0, 30)), uDeep: num(deep) }), R * 2.02, R * 2.02, -1); m.rotation.x = -Math.PI / 2; m.position.set(to.x, .07, to.z); return G.fx.mesh(m, dur + .03, (k, dt) => { m.position.set(to.x, .07, to.z); const u = m.material.uniforms; u.uK.value = Math.min(1, k * 1.02); u.uT.value += dt; }); };
/** Spadające słońce jako jedna grupa. Drżące powietrze zakłada soczewka świata (setHaze), po magu, więc na te chwile pierwszeństwo ma słońce. */
function slonce(G, to, dur, { R, n, tail, loop, from, ease, open, spin, detail }) {
  const g = new THREE.Group(), S = plyty(n, R, { detail }), J = zar(R * .82), K = korona(R, tail, loop), a = V(), b = V(), d = V(), M = new THREE.Matrix4(), start = to.clone().add(from), end = to.clone().setY(R * .55); g.add(J, S); let T = 0;
  G.fx.mesh(g, dur + .02, (k, dt) => {
    T += dt; const c = G.camera, q = Math.min(1, k * (dur + .02) / dur), f = ease(q); end.set(to.x, R * .55, to.z); g.position.lerpVectors(start, end, f); S.rotation.y += dt * spin; S.rotation.x += dt * spin * .7; J.rotation.y -= dt * .6; const u = S.material.uniforms; u.uT.value += dt; u.uOpen.value = open(q); u.uCrack.value = .42 + .5 * q; u.uHeat.value = .55 + .25 * q; J.material.uniforms.uT.value += dt; K.material.uniforms.uT.value += dt;
    // płaszczyzna korony patrzy w kamerę, a jej góra wskazuje, skąd słońce leci
    a.copy(c.position).sub(g.position).normalize(); b.copy(start).sub(end).normalize(); b.addScaledVector(a, -b.dot(a)); if (b.lengthSq() < .01) b.copy(UP); b.normalize(); d.crossVectors(b, a); M.makeBasis(d, b, a); K.quaternion.setFromRotationMatrix(M); K.position.copy(g.position).addScaledVector(a, R * .15); K.scale.setScalar(sm(q, 0, .12) * .4 + .6);
    if (dt) G.world.setHaze?.(g.position, V().copy(g.position).addScaledVector(b, R * 2.4), R * 2.3, 1.1, T); g.visible = K.visible = !(G.ult.active || G.finale.on);
  }); G.fx.mesh(K, dur + .02);
}
/** Wspólne uderzenie: krater, ściana ognia, odłamki, dym i światło. */
function uderzenie(G, to, { R, size = 1, life = 2.6 }) {
  const { fx } = G, p = to.clone().setY(1); krater(G, to, 6.6 * size, { life, heat: 1.35 }); pekniecie(G, to, 11.5 * size, { pal: P, hold: .5, heal: 1, rays: 13 }); wypchniete(G, to, 6 * size, { n: 40, H: 4.6 * size, pal: P, life: .62 });
  const L = [[to.x, to.z, 3.4 * size, 9.5 * size, 0]]; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rnd(-.3, .3), r = rnd(2, 4.2) * size; L.push([to.x + Math.cos(a) * r, to.z + Math.sin(a) * r, 1.7 * size, rnd(3.6, 6.4) * size, rnd(.02, .09)]); } ognie(G, L, { life: .75, n: 6, pal: P, from: to, out: .3 });
  iskry(G, p, { n: 110, speed: 26, up: 14, size: .42, life: 1.2, gravity: 20, pal: P, spread: 1.4 }); dym(G, [0, 1, 2, 3, 4, 5].map((i) => [V(to.x + Math.cos(i) * 3 * size, .2, to.z + Math.sin(i) * 3 * size), rnd(4, 7) * size, .8 * size, .22 + i * .03]), { life: 1.5 });
  fx.light(p.clone().setY(3), 0xff7722, 1500, .8);
}
/** Płyty skorupy rozlatują się od środka uderzenia. */
function rozerwij(G, to, R, n, fly, detail, life = 1.45) { const S = plyty(n, R, { detail }), u = S.material.uniforms; S.position.copy(to).setY(R * .55); u.uFly.value.copy(fly); u.uBoom.value = .001; S.rotation.set(rnd(0, 3), rnd(0, 3), 0); const Q = S.quaternion.clone().invert(); u.uFly.value.applyQuaternion(Q); G.fx.mesh(S, life, (k, dt) => { u.uT.value += dt; u.uBoom.value += dt; u.uCrack.value = .9 + 1.4 * k; u.uHeat.value = .95 * (1 - k) ** 1.5; S.quaternion.identity(); }); }

const RS = 5.7; // promień słońca
/** Fala ognia: niski, poszarpany wał płomieni biegnie po posadzce od miejsca uderzenia do R i zaraz gaśnie. Przed magiem i kamerą prawie go nie ma, więc zapowiedzi bossa zostają widoczne. */
function fala(G, to, R) {
  const L = [], c = G.camera.position, m = G.player.pos, d = V(), p = V();
  for (let r = 6.5, j = 0; r <= R; r += 2.1, j++) { const n = Math.round(r * 2.1), k = 1 - .55 * (r - 6.5) / (R - 6.5); for (let i = 0; i < n; i++) { const a = (i + rnd(-.45, .45) + j * .5) / n * TAU; d.set(Math.cos(a), 0, Math.sin(a)); p.copy(to).addScaledVector(d, r + rnd(-.8, .8)).setY(.03); if (Math.hypot(p.x, p.z) > 29.5 || Math.hypot(p.x - c.x, p.z - c.z) < 9 || Math.hypot(p.x - m.x, p.z - m.z) < 4.5) continue; L.push({ p: p.clone(), h: rnd(1.6, 3.4) * k, w: rnd(.24, .42) * k, lag: (r - 6.5) / 48 + rnd(0, .025), life: rnd(.24, .38), lean: d.clone().multiplyScalar(.55) }); } }
  jezyki(G, L, { pal: P, rate: 18 });
}

export const SLONCE = {
  /** to: miejsce uderzenia, żywy punkt: spells.js przesuwa go za bossem, a słońce i jego cień idą za nim. dur: ile trwa lot. */
  fall(G, to, dur) {
    zKostura(G, P, { k: 1.4 }); cien(G, to, 6.5, dur, 2.1); const { fx } = G, from = V(0, 31, -3), ease = (q) => .30 * q + .70 * q ** 4;
    slonce(G, to, dur, { R: RS, n: 60, tail: 1.6, loop: 1, from, ease, open: (q) => .25 + .9 * sm(q, .05, .8) - .75 * sm(q, .82, 1), spin: .35, detail: 22 });
    const D = dur + .0137, L = V().copy(to).add(from), at = V(); fx.light(L, 0xff7a2a, 1, D); const s = fx.lights.find((l) => l.d === D && !l.t); let next = .2; // światło leci razem ze słońcem i rozpala arenę
    fx.mesh(new THREE.Object3D(), dur, (k, dt) => {
      const f = ease(k); at.set(to.x, 3, to.z); if (s && s.d === D) { s.l.position.lerpVectors(L, at, f); s.l.position.y += RS * .5; s.i = (700 + 2600 * f) / Math.max(.1, (1 - k) ** 2); }
      if (dt && k > next) { next += .16; pekniecie(G, to.clone(), 4 + 7 * k, { pal: P, grow: .1, hold: .2, heal: .35, rays: 9 }); fx.shake(.08 + .14 * k); iskry(G, V(to.x, .2, to.z), { n: 20, speed: 6, up: 11, size: .24, life: .7, gravity: -4, pal: P, spread: 5 }); }
    });
  },
  /** hit: słońce trafiło samego bossa, a nie tylko fala. */
  impact(G, to, hit) { uderzenie(G, to, { R: RS, size: 1.35, life: 2.6 }); fala(G, to, 17); rozerwij(G, to, RS, 60, V(), 22); G.fx.shake(hit ? 1 : .8); if (hit) G.hitstop?.(.10); },
  /** Kawał skorupy leci razem z odłamkiem, który sam szuka bossa. */
  chunk(G, b, j) { const m = new THREE.Mesh(bryla(j * 5 + 2), zuzel(P, { cell: 2.0, u: { uIn: num(.2) } })), ax = V().randomDirection(), s = rnd(.42, .62), Q = new THREE.Quaternion(); m.castShadow = true; m.scale.set(s, s * 1.25, s); let t = 0; G.fx.mesh(m, 3, (_, dt, o, e) => { if (e && !G.spells.bolts.includes(b)) { e.dead = true; if (b.life > 0) gruz(G, [0, 1, 2].map((i) => ({ p: b.m.position.clone(), v: V().randomDirection().multiplyScalar(7).add(V(0, 5, 0)), s: s * rnd(.25, .45), i: j + i * 7, life: .7 }))); return; } t += dt; m.position.copy(b.m.position); m.quaternion.premultiply(Q.setFromAxisAngle(ax, dt * 12)); const u = m.material.uniforms; u.uT.value += dt; u.uHeat.value = .8; u.uCrack.value = .8; }); },
  probki(G) { this.fall(G, V(), 1); this.impact(G, V(0, 0, 0), false); gruz(G, [{ p: V(), v: V(), s: .3, i: 1 }]); },
};
