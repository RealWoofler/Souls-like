import * as THREE from 'three';
import { V, PAL, rnd, clamp, piorun, zKostura, wypchniete, krater } from './czar_baza.js?v=5c2f010f';
import { play } from './audio.js?v=5c2f010f';
import { rozbryzg, iskry, pekniecie } from './rysy.js?v=5c2f010f';

/**
 * Rozdarte niebo: ciężki piorun spada spoza kadru, trafia, pęka posadzka i zaraz nic po nim nie zostaje.
 * Ile kolejnych piorunów jeszcze czeka, widać na magu: po kosturze pełzną wyładowania, coraz słabsze z każdym zużytym.
 */
const P = PAL.niebo, D = V(), Q = V(), X = V();

/** Skąd spada piorun do punktu to: nad celem, zawsze powyżej górnej krawędzi obrazu. spread: jak szeroko na boki. */
function zGory(G, to, spread = 0) {
  const c = G.camera; Q.copy(to).project(c); const x = Q.z < 1 ? clamp(Q.x, -1.1, 1.1) * .8 : 0; D.set(x, 1.3, .5).unproject(c).sub(c.position).normalize();
  const h = Math.hypot(D.x, D.z), L = Math.max(4, Math.hypot(to.x - c.position.x, to.z - c.position.z)), up = h > .05 ? c.position.y + D.y / h * L : 99;
  X.set(1, 0, 0).applyQuaternion(c.quaternion).setY(0).normalize(); return V(to.x, clamp(up, to.y + 13, to.y + 42), to.z).addScaledVector(X, rnd(-1, 1) * (1.6 + spread));
}
/** Uderzenie: strzępy błękitnego ognia, drzazgi żaru; w bossa także pęknięta posadzka. */
function trafienie(G, to, big) {
  const d = V().subVectors(G.camera.position, to).setY(0).normalize(), c = to.clone().addScaledVector(d, big ? G.boss.radius * .55 : 0); rozbryzg(G, c, d, { R: big ? 4.6 : 1.35, n: big ? 19 : 8, w: big ? .42 : .15, life: big ? .4 : .3, push: .3, pal: P }); iskry(G, c, { n: big ? 64 : 14, speed: big ? 21 : 9, up: 3, size: big ? .34 : .2, life: big ? .75 : .45, gravity: 12, pal: P });
  if (!big) return; const f = V(G.boss.pos.x, 0, G.boss.pos.z); if (Math.abs(G.boss.center.y - to.y) < 9) { pekniecie(G, f, 11, { pal: P, grow: .07, hold: .22, heal: .5, rays: 14 }); wypchniete(G, f, 5.4, { n: 30, H: 2.8, pal: P, life: .4 }); }
}
/** Przesuwa punkt w stronę kamery, aż znajdzie się przed bossem: na ekranie zostaje w tym samym miejscu, ale boss go nie zasłania. */
export const przed = (G, p) => { const c = G.camera.position, b = G.boss, d = V().subVectors(p, c), f = V().subVectors(b.center, c), L = f.length(); f.divideScalar(L); const z = d.dot(f), want = Math.max(3, L - b.radius * 1.05); return z > want && b.hp > 0 ? V().copy(c).addScaledVector(d, want / z) : p; };
const doBossa = (G, to) => G.boss.hp > 0 && to.distanceTo(G.boss.center) < 1.2;

export const NIEBO = {
  zap(G, from, to, live) {
    const big = doBossa(G, to);
    if (live) { zKostura(G, P); piorun(G, from, zGory(G, from, 2), { w: .035, forks: 3, life: .2, dark: 0, live, fork: .7 }); } // kostur ściąga piorun
    if (big) to = przed(G, to.clone()); piorun(G, przed(G, zGory(G, to)), to, big ? { w: .80, forks: 12, life: .46 } : { w: .42, forks: 5, life: .38 }); if (big) piorun(G, przed(G, zGory(G, to, 5)), to.clone().add(V(rnd(-1, 1), 1, 0)), { w: .18, forks: 4, life: .3, dark: 0 }); trafienie(G, to, big);
  },
  follow(G, at) { piorun(G, przed(G, zGory(G, at, 3)), przed(G, at), { w: .60, forks: 8, life: .42 }); trafienie(G, at, false); const d = V().subVectors(G.camera.position, at).setY(0).normalize(); rozbryzg(G, at.clone().addScaledVector(d, G.boss.radius * .6), d, { R: 2.5, n: 11, w: .26, life: .32, push: .3, pal: P }); },
  /** Kolejny piorun z góry (połączenia zaklęć). wide: z jak szerokiego miejsca bije. */
  strike(G, at, { wide = 2.5, ...o } = {}) { piorun(G, przed(G, zGory(G, at, wide)), przed(G, at), o); },
  /** Czy na kosturze widać wyładowania; od tego zależy też ich cichy trzask. */
  widac: (G) => G.spells.volts > 0 && G.boss.hp > 0 && G.player.hp > 0 && !(G.ult.active || G.finale.on),
  /** Zapas piorunów: n wyładowań naraz pełznie po kosturze i trzyma się go w ruchu. Im mniej zostało, tym krótsze, cieńsze i rzadsze. */
  volts(G, dt, n) {
    if (!this.widac(G) || Math.random() > dt * [0, 5, 9, 14][n]) return; const { player } = G, body = player.blade > .5 ? player.miecz : player.staffBody, k = n / 3, y1 = player.blade > .5 ? 1.45 : 1.2, len = (.30 + .75 * k) * rnd(.7, 1.1), top = y1 - rnd(0, .12), r = .07 + .13 * k, a = rnd(0, 6.28), end = V(Math.cos(a) * r, top - len, Math.sin(a) * r), beg = V(Math.cos(a + 2) * r * .8, top + .16 * k, Math.sin(a + 2) * r * .8);
    if (n > 1 && Math.random() < .35) end.set(Math.cos(a) * (.35 + .5 * k), top + rnd(-.3, .45), Math.sin(a) * (.35 + .5 * k)); // część strzela na boki
    play('iskra', 0, { vol: .4 + .6 * k }); // każdy łuk trzaska raz, więc dźwięk rzednie i cichnie razem z nimi
    const loc = beg.clone(), at = body.localToWorld(beg), e = piorun(G, at, body.localToWorld(end), { w: .010 + .018 * k, forks: n, life: .10 + .035 * n, dark: 0, bend: 1.6, fork: 1.4, live: (v) => body.localToWorld(v.copy(loc)) }), z = e.obj.geometry.attributes.aZ; for (let i = 0; i < z.count; i++) z.setY(i, 1); /* cały łuk jedzie z kosturem */
    if (Math.random() < .35 * k) iskry(G, at, { n: 3, speed: 3, up: 1, size: .11, life: .3, gravity: 6, pal: P, spread: .05 });
  },
  probki(G) { piorun(G, V(0, 9, 0), V()); trafienie(G, V(0, 2, 0), true); krater(G, V(), 3); },
};
