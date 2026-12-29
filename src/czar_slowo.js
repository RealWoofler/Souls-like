import * as THREE from 'three';
import { zestaw, ZAR, jezyki, iskry, pekniecie, dym } from './rysy.js?v=cb0275b6';
import { V, TAU, rnd, clamp, gruz, wypchniete } from './czar_baza.js?v=cb0275b6';

/** Wygląd Ostatniego słowa: ogień wciągnięty w kark, a po ciosie bossa niemy krzyk, stożek ognistych fal od karku prosto w bossa. Zasady są w wyroki.js. */
const { ink, free, num, PRO, OUT } = zestaw, FI = 0x8a4cff;
const kark = (P) => { const o = V(); P.mesh.updateMatrixWorld(true); const g = P.look?.fire?.group; if (g) g.getWorldPosition(o); return o.lengthSq() ? o : P.pos.clone().setY(P.pos.y + 1.75); };
const kier = (G) => V(G.boss.center.x - G.player.pos.x, 0, G.boss.center.z - G.player.pos.z).normalize();

/** Bezruch: płomień wciąga się w kark, a do maga ściągają cienkie języki. Wołane co klatkę; q: od 0 do 1 w pierwszej 0,1 s. */
export function wdech(G, S, dt, q) {
  const P = G.player; P.zar = { h: -.62 * q, w: -.05 * q, wild: .3, heat: 2.6 * q }; if ((S.nx = (S.nx ?? 0) - dt) > 0) return; S.nx = .045;
  const c = P.center.clone().setY(P.pos.y + 1.9), L = []; for (let i = 0; i < 7; i++) { const a = rnd(0, TAU), r = rnd(1.6, 3.6), p = P.pos.clone().add(V(Math.cos(a) * r, rnd(.1, 2.4), Math.sin(a) * r)), d = c.clone().sub(p); L.push({ p, d: d.clone().normalize(), h: d.length() * .7, w: rnd(.05, .09), life: .17 }); } jezyki(G, L, { rate: 30 });
}
/** Nikt nie uderzył: ogień się krztusi. */
export function cisza(G) { const P = G.player, o = kark(P); P.zar = { h: -.5, w: -.2, wild: .2, heat: 0 }; dym(G, [[o, 1.1, .16], [o.clone().add(V(.1, 0, .1)), .8, .12, .06]], { life: .45 }); }

/** Stożek: s od karku (0) do bossa (1). Fale pędzą nim jedna za drugą, każda z ostrym czołem i rwanym ogonem, a między nimi widać bossa. */
const VS = `attribute vec2 aS; uniform float uLen, uR0, uR1; varying vec2 vS; varying vec3 vP;
  void main(){ float s = aS.x, r = mix(uR0, uR1, pow(s, 1.25)); r *= 1. + s * .16 * (sin(aS.y * 5. + 1.) * .5 + sin(aS.y * 9. + uT * 14.) * .5); vS = aS; vec3 p = (modelMatrix * vec4(cos(aS.y) * r, sin(aS.y) * r, s * uLen, 1.)).xyz; vP = p; ${PRO} }`;
const FS = `uniform float uLen, uGo, uTyl, uWar; varying vec2 vS; varying vec3 vP;
  void main(){ vec2 c = vec2(cos(vS.y), sin(vS.y)); float s = vS.x, kol = N(vec3(c * 3.4, uWar + floor(uT * 9.) * .37)).g, smg = N(vec3(c * 7.5, s * .7 - uT * 5. + uWar)).r, n1 = N(vec3(c * 1.6, s * 2.2 - uT * 5.)).r, n2 = N(vec3(c * 4.2, s * 3. - uT * 9. + uWar)).g, n3 = N(vec3(c * 9., s * 7. - uT * 14.)).r, z = s + (n1 * .5 + n2 * .5) * .10 + (kol - .5) * .34 * s;
    if (z > uGo || z < uTyl || vP.y < .04) discard; float b = fract(z * 2.6 - uT * 8. + uWar * .5), czolo = smoothstep(.80, .97, b), ogon = smoothstep(.05, .92, b), pas = smoothstep(.33, .52, smg * .85 + n3 * .16 + ogon * .26);
    float kraj = smoothstep(uGo - .10, uGo, z), rzad = smoothstep(uTyl, uTyl + .10, z), g = max(czolo * pas, pas * (.35 + .5 * ogon)) * rzad + kraj * pas * .9; g *= mix(1.15, .8, s) * smoothstep(1., .80, s + (n2 - .5) * .2); if (g < .02) discard;
    vec4 k = look(.12 + .32 * g, .25, n2 + .2, n3, .55 * czolo + .7 * kraj + .4 * (1. - s)); vec3 col = k.rgb + uHot * (czolo * .75 + kraj * .9 + .5 * (1. - s)) * pas + uCol * .22 * ogon; float a = clamp(g, 0., 1.); vec4 o = vec4(col * a, a * .95); o *= oslona(vP); ${OUT}`;
let STO = null;
function stozek() { if (STO) return STO; const NS = 40, NA = 48, S = [], P = [], I = []; for (let i = 0; i <= NS; i++) for (let j = 0; j <= NA; j++) { S.push(i / NS, j / NA * TAU); P.push(0, 0, 0); if (i < NS && j < NA) { const a = i * (NA + 1) + j; I.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I); g.userData.keep = true; return STO = g; }
/** Ryk biegnie do bossa w tyle sekund, a po czasie TRWA nie ma po nim śladu. */
export const BIEG = .09, TRWA = .36;
export function ryk(G, { moc = 1 } = {}) {
  const P = G.player, B = G.boss, d = kier(G), o = kark(P), cel = B.center.clone(); cel.y = Math.max(cel.y, 1.2); const len = Math.max(3, o.distanceTo(cel) + B.radius * .2), D = cel.clone().sub(o).normalize(), R1 = clamp(len * .22, 2, B.radius * 1.3) * moc, stop = { v: 0 };
  P.zar = { h: 1.1, w: .7, wild: 1, heat: 1.4 }; P.ryk = [-7, 0];
  for (const w of [0, 1]) { // dwie powłoki, jedna w drugiej: fale zachodzą na siebie
    const m = free(stozek(), ink(ZAR, VS, FS, { uLen: num(len), uR0: num(.16 + .1 * w), uR1: num(R1 * (w ? .58 : 1)), uGo: num(0), uTyl: num(-.2), uWar: num(w * 3.7) }), 7); m.position.copy(o).addScaledVector(D, .25); m.quaternion.setFromUnitVectors(V(0, 0, 1), D);
    G.fx.mesh(m, TRWA, (_, dt, x, e) => { const u = m.material.uniforms, t = e?.t ?? 0; u.uT.value += dt; u.uGo.value = Math.min(1.12, t / BIEG); const q = clamp((t - .17) / (TRWA - .17), 0, 1); u.uTyl.value = -.2 + 1.45 * q * q; });
  }
  // gardło: krótkie, gęste języki tuż przy karku, pochylone w stronę bossa
  const x = V(-d.z, 0, d.x), y = V().crossVectors(x, D).normalize(), L = []; for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), r = rnd(.03, .22), q = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)); L.push({ p: o.clone().addScaledVector(q, r).addScaledVector(D, rnd(.1, .5)), d: D.clone().addScaledVector(q, .22).normalize(), h: rnd(1.4, 3.4), w: rnd(.12, .22), life: rnd(.18, .30), lag: rnd(0, .08) }); } jezyki(G, L, { rate: 34 });
  iskry(G, o.clone().addScaledVector(D, 3), { n: 26, dir: D, speed: 48, up: 1, size: .2, life: .26, gravity: 2, spread: .4 }); if (P.pos.y < .4) { pekniecie(G, P.pos, 4.4, { hold: .15, heal: .4 }); wypchniete(G, P.pos.clone(), 2.6, { n: 16, H: 1.0, pal: ZAR, life: .3 }); }
  G.fx.shake(.9); G.fx.light(P.center.clone().addScaledVector(d, 1.5), FI, 12, .25); return stop;
}
/** Ryk dochodzi do bossa i rozrywa się na nim: języki idą na boki, za niego, więc przód zostaje widoczny. */
export function trafiony(G, moc = 1) {
  const B = G.boss, R = B.radius, d = kier(G), at = B.center.clone().addScaledVector(d, -R * .7), x = V(-d.z, 0, d.x), L = [];
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, q = x.clone().multiplyScalar(Math.cos(a)).add(V(0, Math.sin(a), 0)); L.push({ p: at.clone().addScaledVector(q, R * rnd(.35, .8)), d: q.clone().addScaledVector(d, .8).normalize(), h: R * rnd(1.0, 1.9) * moc, w: R * rnd(.08, .15), life: rnd(.24, .36), lag: rnd(0, .03), lean: d.clone().multiplyScalar(.5) }); } jezyki(G, L, { rate: 28 });
  iskry(G, at, { n: 60, dir: d, speed: 22, up: 6, size: .28, life: .6, gravity: 12, spread: R * .5 }); gruz(G, Array.from({ length: 8 }, (_, i) => ({ p: at.clone().add(V(rnd(-1, 1) * R * .5, rnd(-.5, .8) * R, 0)), v: d.clone().multiplyScalar(rnd(3, 9)).add(V(rnd(-7, 7), rnd(4, 10), 0)), s: rnd(.12, .22) * (R * .4 + .5), i, life: .8 })), { pal: ZAR, base: [.05, .04, .075] });
  G.fx.light(at.addScaledVector(d, -1.5), FI, 14 * moc, .22); G.fx.shake(.6);
}
/** Próbka do rozgrzewki shaderów (rozgrzewka.js). */
export function probki(G, group) { group.add(free(stozek(), ink(ZAR, VS, FS, { uLen: num(5), uR0: num(.2), uR1: num(1), uGo: num(1), uTyl: num(0), uWar: num(0) }), 5)); }
