import * as THREE from 'three';
import { V, UP, TAU, PAL, ZAR, PRO, OUT, ink, free, attrs, rnd, num, clamp, sm, piorun, wypchniete, krater, zuzel, bryla, gruz } from './czar_baza.js?v=87786119';
import { NIEBO, przed } from './czar_niebo.js?v=87786119';
import { ZARK, KOSC } from './czar_kosci.js?v=87786119';
import { jezyki, rozbryzg, iskry, dym, pekniecie, grot, Pasmo } from './rysy.js?v=87786119';

/**
 * Wygląd połączeń zaklęć. Zasady, czasy i obrażenia liczą polaczenia.js, spells.js, nowe.js i zacmienie.js.
 *   Burza w kościach   z góry co chwilę bije piorun we wbite włócznie; prąd idzie po kości w bossa, a z drugiej strony ucieka w posadzkę
 *   Stos               kości i boss płoną, posadzka pod nim pęka; na koniec słup ognia i płonące kości
 *   Ognisty wir        kawały rozbitego słońca wirują wokół bossa w skręconych wstęgach ognia
 *   Czarna burza       z promieni czarnego słońca biją ciężkie pioruny
 *   Wir kości          włócznie krążą i tną, a za nimi kręci się ogień z odłamkami kości
 *   Krwawy bliźniak    między magiem a cieniem płynie krwawy ogień; na koniec dwa wielkie cięcia, jedno po drugim
 */
const KREW = [[1.45, .05, .08], [1.5, .22, .18]]; // krew płynąca między magiem a cieniem: ciemniejsza niż ogień cięć
const CIOS = [[1.9, .10, .13], [3.2, .62, .42]];
const ukryte = (G) => G.ult.active || G.finale.on, ziemia = (G) => V(G.boss.pos.x, 0, G.boss.pos.z), kuKamerze = (G, p) => V().subVectors(G.camera.position, p).setY(0).normalize();
/** 0-1: jak bardzo płomień stojący o r metrów od bossa w stronę d zasłania go graczowi. */
const zaslania = (G, d, r, s) => { const e = kuKamerze(G, G.boss.center); return sm(d.dot(e) * r, -1.2 * s, 1.2 * s) * (1 - sm(Math.abs(d.x * e.z - d.z * e.x) * r, 2.6 * s, 4.6 * s)); };
/** Miejsce na bossie zwrócone do gracza. */
const przod = (G, p, k = .75) => p.clone().addScaledVector(kuKamerze(G, p), G.boss.radius * k);
/** Coś, co dzieje się t sekund później. */
const potem = (G, t, f) => { let a = 0, done = false; G.fx.mesh(new THREE.Group(), t + .1, (_, dt) => { a += dt; if (!done && a >= t) { done = true; f(); } }); };
/** Coś, co trwa, aż ktoś to usunie: step(dt) co klatkę. */
const trwa = (G, step, obj = new THREE.Group()) => G.fx.mesh(obj, 1e9, (_, dt) => { if (dt) step(dt); });
/** Odliczanie: true co `co` sekund. */
const co = (o, k, dt, ile) => { o[k] = (o[k] ?? 0) - dt; if (o[k] > 0) return false; o[k] = ile * rnd(.8, 1.2); return true; };
const kosci = (G, p, n, { s = .3, sp = 14, pal = ZARK, heat = 1.2, e = null } = {}) => gruz(G, Array.from({ length: n }, (_, i) => ({ p: p.clone().add(V(rnd(-1.5, 1.5), rnd(-1, 2), rnd(-1.5, 1.5))), v: V().randomDirection().setY(0).normalize().multiplyScalar(sp * rnd(.5, 1)).add(V(0, sp * rnd(.4, 1), 0)).addScaledVector(e ?? UP, e ? 4 : 0), s: s * rnd(.6, 1.3), long: rnd(2.4, 4.4), life: rnd(.8, 1.4), i: i * 5 + 1 })), { pal, base: KOSC, heat });

// ============================================================ wir
/** Skręcone wstęgi ognia. Każda biegnie po ślimaku od uY w górę na uH, promień rośnie od uR.x do uR.y; aI: [kąt, los, szerokość, start]. */
const WIR_VS = `attribute vec4 aI; uniform vec3 uC; uniform vec2 uR; uniform float uY, uH, uTurn, uSpin, uGo, uPow; varying vec4 vI; varying vec2 vP; varying vec3 vW;
  vec3 tor(float t){ float a = aI.x + t * uTurn * 6.28318 * (.85 + .3 * aI.y) - uT * uSpin, r = mix(uR.x, uR.y, pow(t, uPow)) * (.86 + .28 * aI.y) + sin(t * 9. + uT * 4. + aI.y * 20.) * .35; return uC + vec3(cos(a) * r, uY + (aI.w + t * (1. - aI.w)) * uH * uGo + sin(a * 2. + aI.y * 9.) * .3, sin(a) * r); }
  void main(){ float t = position.x; vec3 q = tor(t), tg = tor(min(1., t + .02)) - tor(max(0., t - .02)), s = normalize(cross(normalize(tg + 1e-5), cameraPosition - q) + 1e-5); vP = vec2(t, position.y * 2.); vI = vec4(aI.y, aI.z, 0., 0.); vec3 p = q + s * vP.y * aI.z * (.35 + .65 * uGo) * (.7 + .6 * t); vW = p; ${PRO} }`;
const WIR_FS = `uniform float uGo, uEnd, uLen, uHeat2; varying vec4 vI; varying vec2 vP; varying vec3 vW; void main(){ float t = vP.x, body = smoothstep(0., .14, t) * (1. - .75 * smoothstep(.55, 1., t)); vec4 o = plomien(vP.y, t * .85 + .05, uLen / vI.y * .5, body * (.45 + .55 * uGo), .24 + .55 * smoothstep(.55, 1., t) + (1. - uGo) * .8 + uEnd * 1.4, 1.2, uHeat2 * (1. - .7 * t), vI.x) * uA * oslona(vW); ${OUT}`;
const PASY = () => { const p = [], ix = [], N = 64; for (let i = 0; i <= N; i++) { p.push(i / N, -1, 0, i / N, 1, 0); if (i < N) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } return [p, ix]; };
function wstegi(pal, { n = 5, R = [3, 7], y = 0, H = 14, turn = 1.1, spin = 6, w = 1, pow = 1.4, heat = .35 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), [p, ix] = PASY(), I = []; attrs({ position: [p, 3] }, g); g.setIndex(ix); for (let i = 0; i < n; i++) I.push(i / n * TAU + rnd(-.3, .3), Math.random(), w * rnd(.7, 1.3), rnd(0, .25)); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(I), 4)); g.instanceCount = n;
  return free(g, ink(pal, WIR_VS, WIR_FS, { uC: { value: V() }, uR: { value: new THREE.Vector2(...R) }, uY: num(y), uH: num(H), uTurn: num(turn), uSpin: num(spin), uGo: num(), uPow: num(pow), uEnd: num(), uHeat2: num(heat), uLen: num(Math.hypot(H, turn * Math.PI * (R[0] + R[1]))) }), 4);
}
/** Trwający wir wokół bossa. at(): środek. Bryły (chips) krążą i wznoszą się razem z ogniem. Zwraca { e, end() }. */
function wir(G, at, layers, chips) {
  const o = new THREE.Group(), L = layers.map(([pal, q]) => wstegi(pal, q)), C = []; let go = 0, bye = 0, T = 0; for (const m of L) o.add(m);
  for (let i = 0; i < chips.n; i++) { const m = new THREE.Mesh(bryla(i * 7 + 2), zuzel(chips.pal, { base: chips.base, cell: 2.1, u: { uIn: num(.12) } })), s = chips.s * rnd(.55, 1.3); m.castShadow = true; m.scale.set(s, s, s * (chips.long ?? 1)); m.userData.w = { a: i / chips.n * TAU * 2.4, u: i / chips.n, r: rnd(.8, 1.12), v: rnd(.8, 1.25), s: m.scale.clone(), ax: V().randomDirection() }; o.add(m); C.push(m); }
  const H = { end() { bye ||= 1e-4; } };
  H.e = G.fx.mesh(o, 1e9, (_, dt, x, e) => {
    if (!e) return; T += dt; go += (1 - go) * (1 - Math.exp(-7 * dt)); if (bye) bye += dt * 3.6; if (bye >= 1) e.dead = true; o.visible = !ukryte(G); const c = at(), k = go * (1 - bye);
    for (const m of L) { const u = m.material.uniforms; u.uC.value.copy(c); u.uT.value += dt; u.uGo.value = go; u.uEnd.value = bye; }
    for (const m of C) { const w = m.userData.w, u = (w.u + T * chips.up * w.v) % 1, a = w.a - T * chips.spin * w.v, r = (chips.R[0] + (chips.R[1] - chips.R[0]) * u) * w.r; m.position.set(c.x + Math.cos(a) * r, c.y + chips.y + u * chips.H, c.z + Math.sin(a) * r); m.quaternion.setFromAxisAngle(w.ax, T * 5 * w.v + w.a); m.scale.copy(w.s).multiplyScalar(Math.max(.001, k * sm(u, 0, .10) * (1 - sm(u, .82, 1)))); const q = m.material.uniforms; q.uT.value += dt; q.uHeat.value = chips.heat; }
  }); return H;
}

// ============================================================ wielkie cięcie
/** Cięcie przez cały ekran: czarna szczelina w kształcie sierpa o płonących, porwanych brzegach. Ostrze przelatuje w ułamku sekundy, a za nim ogień rozchodzi się i rwie od ogona. o: środek, x, y: osie, e: ku kamerze, side: w którą stronę leci. */
function brzytwa(G, o, x, y, e, { R = 13, w = 1.4, side = 1, pal, life = .56 } = {}) {
  const g = new THREE.BufferGeometry(), [p, ix] = PASY(); attrs({ position: [p, 3] }, g); g.setIndex(ix);
  const m = free(g, ink(pal, `uniform vec3 uO, uX, uY, uE; uniform float uR, uW, uSide; varying vec2 vP; varying vec3 vW; vec3 tor(float t){ float a = (t - .5) * 1.7 * uSide; return uO + uX * sin(a) * uR + uY * (1. - cos(a)) * uR * .42 + uE * (cos(a) - 1.) * uR * .30; }
    void main(){ float t = position.x; vec3 q = tor(t), tg = normalize(tor(t + .01) - tor(t - .01)), s = normalize(cross(tg, cameraPosition - q)); vP = vec2(t, position.y * 2.); vec3 p = q + s * vP.y * uW * (1. + .5 * uT); vW = p; ${PRO} }`,
    `uniform float uL, uR, uW, uSd; varying vec2 vP; varying vec3 vW; void main(){ float t = vP.x, k = uT / uL, head = min(1.05, uT / .10), env = pow(max(sin(3.14159 * t), 0.), .6), old = smoothstep(.25, 1., k), tail = smoothstep(t - .1, t + .45, k * 1.5 - .45); if (t > head) discard;
      float l = t * uR * 1.7, u = l + abs(vP.y) * 1.9, n1 = N(vec3(l * .35, vP.y * .6, uSd + uT)).g, n2 = N(vec3(u * 1.15 - uT * 3., vP.y * .55, uSd + uT * 2.2)).r, n3 = N(vec3(u * 3.1 - uT * 6., vP.y * 1.2, uT * 3.4)).g, x = abs(vP.y + n1 * .35), hot = exp(-max(uT - t * .10, 0.) * 30.); /* strzępy ognia kładą się za ostrzem */
      float gap = env * (.60 + .24 * n1 + .10 * n3) * (1. - .8 * old) - tail * .6, d = x - gap, f = env * (1.1 + .5 * old) - x + n2 * 1.05 + n3 * .55 - .12 - 1.5 * tail - .5 * old * old; vec4 o = vec4(0.);
      if (d < 0.) { float r = smoothstep(-.17, -.02, d + n3 * .09); vec3 c = mix(vec3(.010, .0, .004) + uCol * .10 * smoothstep(.1, .8, n2 + n3 * .6), mix(uCol, uHot, r), r * (.55 + .45 * smoothstep(-.3, .4, n3))); c = mix(c, uHot * 1.1, hot); o = vec4(c, 1.); }
      else if (f > 0.) { vec4 c = look(f, clamp(d * .6, 0., 1.), n2, n3, .30 * exp(-d * 3.) + .5 * hot); float a = 1. - exp(-c.a * .9); o = vec4(c.rgb * a, a); }
      o *= (1. - smoothstep(.80, 1., k)) * oslona(vW); ${OUT}`, { uO: { value: o }, uX: { value: x.clone() }, uY: { value: y }, uE: { value: e.clone() }, uR: num(R), uW: num(w), uSide: num(side), uL: num(life), uSd: num(rnd(0, 20)) }), 5);
  G.fx.mesh(m, life, (_, dt) => { m.material.uniforms.uT.value += dt; });
  const L = []; for (let i = 0; i < 20; i++) { const t = (i + rnd(.1, .9)) / 20, a = (t - .5) * 1.7 * side, v = i % 2 ? 1 : -1, d = x.clone().multiplyScalar(side * rnd(.5, 1)).addScaledVector(y, v * rnd(.4, 1)).normalize(); L.push({ p: o.clone().addScaledVector(x, Math.sin(a) * R).addScaledVector(y, (1 - Math.cos(a)) * R * .42 + v * w * .3).addScaledVector(e, (Math.cos(a) - 1) * R * .3), d, h: w * rnd(1.2, 2.6) * Math.sin(Math.PI * t), w: w * rnd(.18, .30), lag: t * .1, life: life * rnd(.5, .85), lean: x.clone().multiplyScalar(side * .4) }); }
  jezyki(G, L, { pal, rate: 24, order: 5 });
}

export const LACZONE = {
  /** Dwa zaklęcia łapią się naraz: ogień rwie się z bossa na wszystkie strony i ucieka po posadzce. */
  zlacz(G, p, pal, k = 1) {
    const e = kuKamerze(G, p), c = przod(G, p); rozbryzg(G, c, e, { R: 7.5 * k, n: 24, w: .62 * k, life: .5, push: .3, pal }); wypchniete(G, ziemia(G), 7.5 * k, { n: 34, H: 3 * k, pal, life: .5 }); iskry(G, c, { n: 80, speed: 24, up: 7, size: .4, life: .8, gravity: 13, pal });
  },

  // ---------- włócznie w bossie
  /** Trwająca burza i ogień na wbitych kościach. B: stan połączenia, S: zaklęcia. */
  bones(G, S, B) {
    const o = { hop: B.hop }, { fx } = G; let was = {}, moje = [], cicho = false;
    const zbierz = (f) => { const n = fx.effects.length; f(); moje.push(...fx.effects.slice(n)); }; // co wyszło z połączenia: w super ataku znika razem z nim, a potem wraca
    const e = trwa(G, (dt) => {
      const h = ukryte(G); if (h !== cicho) { cicho = h; e.obj.visible = !h; for (const x of moje) x.obj.visible = !h; } moje = moje.filter((x) => !x.dead && x.t < x.dur); if (!h) zbierz(() => rysuj(dt));
    });
    const rysuj = (dt) => {
      const { boss } = G; if (boss.away || !boss.mesh.visible) return; const L = S.inBoss(); if (!L.length) return; const s = S.scaleOf(), base = ziemia(G), os = (l, z) => l.m.localToWorld(V(rnd(-.12, .12), rnd(-.12, .12), z));
      if (B.fire && !was.fire) { was.fire = 1; LACZONE.zlacz(G, boss.center.clone(), PAL.slonce, s); }
      if (B.storm && !was.storm) { was.storm = 1; LACZONE.zlacz(G, boss.center.clone(), PAL.niebo, s); L.forEach((l, i) => potem(G, i * .05, () => l.m.parent && !ukryte(G) && zbierz(() => NIEBO.strike(G, os(l, -2.4), { w: .38, forks: 7, life: .55 })))); }
      if (B.fire) {
        if (co(o, 'a', dt, .12)) jezyki(G, L.flatMap((l) => [0, 1].map(() => ({ p: os(l, rnd(-2.5, .8)), h: rnd(1.8, 4.2) * s, w: rnd(.24, .40) * s, life: rnd(.42, .68), lean: V(rnd(-.2, .2), .3, rnd(-.2, .2)) }))), { pal: PAL.slonce, rate: 16, order: 5 });
        if (co(o, 'b', dt, .13)) jezyki(G, Array.from({ length: 9 }, () => { const a = rnd(0, TAU), r = rnd(1.4, 6.6) * s, d = V(Math.cos(a), 0, Math.sin(a)), q = zaslania(G, d, r, s); return { p: base.clone().addScaledVector(d, r).setY(.03), h: rnd(3.2, 8.5) * s * (1.2 - r / (10 * s)) * (1.1 - .72 * q), w: rnd(.36, .66) * s, life: rnd(.55, .85), lean: d.multiplyScalar(-.22) }; }), { pal: PAL.slonce, rate: 13 });
        if (co(o, 'f', dt, .16)) { const e = kuKamerze(G, boss.center), x = V().crossVectors(UP, e), r = boss.radius; jezyki(G, Array.from({ length: 4 }, () => ({ p: boss.center.clone().addScaledVector(e, r * .75).addScaledVector(x, rnd(-.8, .8) * r).add(V(0, rnd(-.9, .7) * r, 0)), h: rnd(1.6, 3.6) * s, w: rnd(.22, .38) * s, life: rnd(.35, .55), lean: x.clone().multiplyScalar(rnd(-.25, .25)) })), { pal: PAL.slonce, rate: 17 }); } // pali się też sam boss
        if (co(o, 'c', dt, 1.5)) pekniecie(G, base, 8.5 * s, { pal: PAL.slonce, hold: .8, heal: .9, rays: 13 });
        if (co(o, 'd', dt, .30)) { dym(G, [[boss.center.clone().add(V(rnd(-2, 2), 1, rnd(-2, 2))), 6.5 * s, .7]], { life: 1.1 }); iskry(G, L.map((l) => os(l, -1)), { n: 14, speed: 3, up: 6, size: .22, life: 1.1, gravity: -2, flutter: .4, pal: PAL.slonce }); }
      }
      if (B.storm) {
        if (o.hop !== B.hop) { // piorun z góry w kolejną włócznię, prąd po kości w bossa, a z innej włóczni w posadzkę
          o.hop = B.hop; const l = L[B.hop % L.length], q = L[(B.hop + 2) % L.length], k = l.m.userData.k; NIEBO.strike(G, os(l, -2.4), { w: .42, forks: 8, life: .5 }); if (k) k.glow = 1.2;
          jezyki(G, Array.from({ length: 12 }, (_, i) => { const d = V().randomDirection(); return { p: os(l, -2.4 + i * .3), d: d.add(V(0, .6, 0)).normalize(), h: rnd(.9, 2.2) * s, w: rnd(.12, .2) * s, lag: i * .012, life: rnd(.22, .36), lean: V(0, .3, 0) }; }), { pal: PAL.niebo, rate: 30, order: 5 }); iskry(G, os(l, -2.4), { n: 16, speed: 12, up: 4, size: .3, life: .5, gravity: 12, pal: PAL.niebo });
          if (B.hop % 2 && q !== l) { const t = os(q, -2.4), f = t.clone().addScaledVector(V().subVectors(t, boss.center).setY(0).normalize(), rnd(1, 3)).setY(.05); piorun(G, t, f, { w: .26, forks: 5, life: .34 }); pekniecie(G, f, 2.8, { pal: PAL.niebo, hold: .15, heal: .4, rays: 7 }); }
        }
        if (co(o, 'e', dt, .14)) jezyki(G, L.map((l) => { const d = V().randomDirection(); return { p: os(l, rnd(-2.5, .8)), d: d.add(V(0, .5, 0)).normalize(), h: rnd(.6, 1.5) * s, w: rnd(.09, .15) * s, life: rnd(.16, .28) }; }), { pal: PAL.niebo, rate: 32, order: 5 });
      }
    };
    return e;
  },
  /** Koniec burzy: wszystkie pioruny naraz spadają na bossa. */
  storm(G, p, s) {
    const e = kuKamerze(G, p), c = przod(G, p), b = ziemia(G), x = V().crossVectors(UP, e), P = PAL.niebo;
    NIEBO.strike(G, p, { w: 1.15 * s, forks: 16, life: .8, wide: 0 }); [-1, .55, -.5, 1].forEach((k, i) => potem(G, .05 + i * .05, () => NIEBO.strike(G, p.clone().addScaledVector(x, k * G.boss.radius * 1.5).setY(i % 2 ? .3 : p.y * .8), { w: .50 * s, forks: 8, life: .55, wide: 7 })));
    rozbryzg(G, c, e, { R: 9 * s, n: 28, w: .80 * s, life: .62, push: .3, pal: P }); wypchniete(G, b, 10 * s, { n: 46, H: 4.6 * s, pal: P, life: .62 }); krater(G, b, 6.5 * s, { pal: P, life: 1.7 }); pekniecie(G, b, 15 * s, { pal: P, hold: .5, heal: .9, rays: 17 }); iskry(G, c, { n: 130, speed: 30, up: 9, size: .46, life: 1, gravity: 16, pal: P }); kosci(G, p, 9, { s: .34 * s, pal: P, e }); G.fx.light(p, 0x88aaff, 700, .5);
  },
  /** Koniec stosu: ogień rośnie wokół bossa i za nim, a z niego lecą płonące kości. Przed bossem płomienie są niskie i zaraz gasną, więc widać, co robi. */
  pyre(G, p, s) {
    const e = kuKamerze(G, p), b = ziemia(G), P = PAL.slonce, L = [], x = V().crossVectors(UP, e);
    for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + rnd(-.2, .2), r = rnd(2.8, 4.8) * s, d = V(Math.cos(a), 0, Math.sin(a)), q = zaslania(G, d, r, s); if (q > .5 && i % 2) continue; L.push({ p: b.clone().addScaledVector(d, r).setY(.03), h: rnd(12, 20) * (.3 + .7 * s) * (1 - .88 * q), w: rnd(1, 1.6) * (.3 + .7 * s) * (1 - .35 * q), lag: rnd(0, .07), life: rnd(.7, 1) * (1 - .6 * q), lean: d.multiplyScalar(-.10) }); }
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = rnd(4, 7) * s, d = V(Math.cos(a), 0, Math.sin(a)), q = zaslania(G, d, r, s); if (q > .5 && i % 2) continue; L.push({ p: b.clone().addScaledVector(d, r).setY(.03), h: rnd(5, 9.5) * (.3 + .7 * s) * (1.15 - .92 * q), w: rnd(.55, .9) * (.3 + .7 * s), lag: .05 + rnd(0, .08), life: rnd(.55, .85) * (1 - .5 * q), lean: d.multiplyScalar(-.3) }); }
    jezyki(G, L, { pal: P, rate: 15 }); wypchniete(G, b, 11 * s, { n: 46, H: 3.2 * s, pal: P, life: .5 }); krater(G, b, 8.5 * s, { pal: P, life: 2 }); pekniecie(G, b, 14 * s, { pal: P, hold: .7, heal: 1, rays: 15 }); iskry(G, [p.clone().addScaledVector(e, -3 * s), b.clone().setY(1).addScaledVector(x, 3 * s), b.clone().setY(1).addScaledVector(x, -3 * s)], { n: 140, speed: 17, up: 20, size: .42, life: 1.3, gravity: 10, pal: P }); kosci(G, p, 14, { s: .42 * s, sp: 17, pal: P, heat: 1.6, e }); dym(G, [[b.clone().setY(3).addScaledVector(e, -5 * s), 15 * s, 1.5, .2], [b.clone().add(V(0, 2, 0)).addScaledVector(e, -4 * s).addScaledVector(x, 3 * s), 11 * s, 1.1, .3]], { life: 1.4 }); G.fx.light(p.clone().addScaledVector(e, -G.boss.radius - 4 * s).add(V(0, 2, 0)), 0xff7722, 900, .7); // ogień świeci zza bossa, więc jego sylwetka zostaje ciemna i czytelna
  },

  // ---------- Zaćmienie
  /** Upadłe słońce w czarnym słońcu. */
  tornado(G, h, start = true) {
    const at = () => V(h.g.position.x, 0, h.g.position.z), s = h.size ?? 1; if (start) { this.zlacz(G, h.g.position.clone(), PAL.slonce, 1.15); pekniecie(G, at(), 12, { pal: PAL.slonce, hold: 2, heal: .9, rays: 15 }); }
    return wir(G, at, [[PAL.slonce, { n: 7, R: [2.4 * s, 7.4 * s], H: 17 * s, turn: 1.25, spin: 7, w: .84, heat: .26 }], [ZAR, { n: 3, R: [3.4 * s, 8.4 * s], H: 14 * s, turn: .9, spin: 5, w: .62, heat: .2 }]], { n: 11, pal: PAL.slonce, s: 1 * s, R: [3 * s, 7.4 * s], y: .6, H: 14 * s, up: .42, spin: 5, heat: 1.3 });
  },
  /** Piorun w czarnym słońcu: najpierw bije ze wszystkich promieni naraz. */
  burza(G, h, tips) { const p = h.g.position.clone(); this.zlacz(G, p, PAL.niebo, 1.15); tips.forEach((t, i) => potem(G, i * .035, () => piorun(G, przed(G, t), przed(G, p.clone().add(V(rnd(-1, 1), rnd(-1.5, 1.5), 0))), { w: .38, forks: 7, life: .55 }))); },
  /** Kolejne uderzenie z promienia: ciężkie w cel, cienkie w bok. */
  promien(G, ray, to, far, hit, other) { if (hit) piorun(G, przed(G, other), przed(G, to), { w: .34, forks: 6, life: .42 }); piorun(G, przed(G, ray), przed(G, to), { w: .58, forks: 8, life: .5 }); piorun(G, przed(G, ray), przed(G, far), { w: .20, forks: 4, life: .34, dark: 0 }); const e = kuKamerze(G, to), c = hit ? przod(G, to, .7) : to; rozbryzg(G, c, e, { R: hit ? 3.2 : 1.6, n: 11, w: .28, life: .32, push: .3, pal: PAL.niebo }); iskry(G, c, { n: 20, speed: 15, up: 4, size: .32, life: .55, gravity: 12, pal: PAL.niebo }); },
  /** Włócznie w czarnym słońcu. */
  wirKosci(G, h, start = true) {
    const at = () => h.g.position, s = h.size ?? 1; if (start) this.zlacz(G, h.g.position.clone(), ZARK, 1.1);
    return wir(G, at, [[ZARK, { n: 4, R: [5 * s, 9 * s], y: -4.5 * s, H: 10 * s, turn: .85, spin: 8, w: .62 * s + .1, pow: 1, heat: .24 }], [ZAR, { n: 3, R: [6 * s, 10 * s], y: -4 * s, H: 9 * s, turn: .7, spin: 6.5, w: .55 * s + .1, pow: 1, heat: .22 }]], { n: 20, pal: ZARK, base: KOSC, s: .55 * s, long: 3, R: [5 * s, 9.4 * s], y: -4.4 * s, H: 10 * s, up: .5, spin: 8, heat: .8 });
  },
  /** Kościane ostrze przelatuje przez bossa. */
  ciecie(G, c, d) { const e = kuKamerze(G, c), m = przod(G, c, .85); grot(G, m.clone().addScaledVector(d, -2.4), m.clone().addScaledVector(d, 2.4), { w: .85, len: 10, dur: .09, pal: PAL.zar, stay: .22 }); rozbryzg(G, m, e, { R: 3.4, n: 11, w: .3, life: .28, push: .5, pal: PAL.zar }); iskry(G, m, { n: 16, dir: d.clone().normalize(), speed: 15, up: 3, size: .3, life: .5, gravity: 14, pal: ZARK }); },

  // ---------- Krwawy bliźniak
  twinBorn(G, d) { for (const p of [d.pos, G.player.pos]) { wypchniete(G, p, 2.4, { n: 18, H: 2, pal: PAL.krew, life: .42, y: p.y + .05 }); iskry(G, p.clone().setY(p.y + 1.2), { n: 26, speed: 7, up: 5, size: .26, life: .8, gravity: 6, pal: PAL.krew }); } pekniecie(G, d.pos, 4.5, { pal: PAL.krew, hold: .5, heal: .8, rays: 9 }); },
  /** Krwawy ogień płynie między magiem a cieniem i bije spod nóg cienia. live(): czy cień jeszcze czeka. */
  twin(G, d, live) {
    const A = [new Pasmo(1, KREW), new Pasmo(5, KREW)], g = new THREE.Group(), o = {}; let age = 0; for (const p of A) { p.mesh.userData.shared = false; g.add(p.mesh); }
    const a = V(), b = V(), m = V(), x = V(), e = trwa(G, (dt) => {
      age += dt; const hide = ukryte(G); d.m.visible = !hide; g.visible = !hide && live(); if (!g.visible) return;
      const P = G.player.pos; a.set(P.x, P.y + .95, P.z); b.set(d.pos.x, 1.05, d.pos.z); const D = a.distanceTo(b), k = sm(age, 0, .3) * clamp((D - 1.2) / 1.5, 0, 1); x.subVectors(b, a).cross(UP).normalize();
      A.forEach((p, i) => { const s = i ? -1 : 1, w = Math.sin(age * 5 + i * 2); m.addVectors(a, b).multiplyScalar(.5).addScaledVector(x, s * (.35 + .5 * w) * Math.min(1, D * .2)); m.y += (i ? -.75 : .7) + w * .3; p.mesh.parent !== g && g.add(p.mesh); p.set(g, i ? b : a, m, i ? a : b, .17 + .04 * w, k, dt); });
      if (co(o, 'a', dt, .16)) jezyki(G, Array.from({ length: 3 }, () => { const q = rnd(0, TAU), n = V(Math.cos(q), 0, Math.sin(q)); return { p: V(d.pos.x, .03, d.pos.z).addScaledVector(n, rnd(.3, .8)), h: rnd(.7, 1.6), w: rnd(.10, .17), life: rnd(.32, .5), lean: n.multiplyScalar(-.2) }; }), { pal: PAL.krew, rate: 16 });
    }, g); return e;
  },
  twinShot(G, p, a) { rozbryzg(G, p, a, { R: .95, n: 8, w: .12, life: .2, push: .9, pal: PAL.krew }); iskry(G, p, { n: 7, dir: a, speed: 9, size: .2, life: .3, pal: PAL.krew }); },
  twinHit(G, p) { const e = kuKamerze(G, p); rozbryzg(G, p, e, { R: 1.7, n: 9, w: .17, life: .24, push: .4, pal: PAL.krew }); iskry(G, p, { n: 10, speed: 10, up: 3, size: .26, life: .4, gravity: 10, pal: PAL.krew }); },
  /** Koniec: najpierw tnie cień, zaraz po nim mag, z przeciwnej strony. Dwa łuki leżą prawie poziomo i mijają się, nie tworzą znaku. */
  cross(G, p, s) {
    const e = kuKamerze(G, p), c = przod(G, p, 1.1), X = V(1, 0, 0).applyQuaternion(G.camera.quaternion).setY(0).normalize(), Y = UP, P = CIOS;
    brzytwa(G, c.clone().addScaledVector(Y, -1.6 * s), X, V(0, 1, 0).addScaledVector(X, -.16), e, { R: 14 * s, w: 1.5 * s, side: 1, pal: P });
    potem(G, .12, () => { brzytwa(G, c.clone().addScaledVector(Y, 2.2 * s), X, V(0, 1, 0).addScaledVector(X, .10), e, { R: 15 * s, w: 1.7 * s, side: -1, pal: P }); rozbryzg(G, c, e, { R: 7 * s, n: 22, w: .62 * s, life: .5, push: .4, pal: P }); wypchniete(G, ziemia(G), 9 * s, { n: 42, H: 3.8 * s, pal: P, life: .55 }); iskry(G, c, { n: 120, speed: 28, up: 7, size: .44, life: .9, gravity: 15, pal: P }); });
    pekniecie(G, ziemia(G), 13 * s, { pal: P, hold: .5, heal: .9, rays: 15 }); G.fx.light(p, 0xff2222, 700, .5);
  },

  probki(G, group) { for (const pal of [ZAR]) group.add(wstegi(pal)); group.add(new Pasmo(1).mesh); const p = V(0, 3, 0); grot(G, p, V(0, 0, 3)); brzytwa(G, p, V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), { pal: ZAR }); krater(G, V(), 3); dym(G, [[p, 3, .5]]); kosci(G, p, 1); },
};
