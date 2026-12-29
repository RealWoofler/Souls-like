import * as THREE from 'three';
import { Fx } from './fx.js?v=cb0275b6';
import { Boss, clawMarks } from './boss.js?v=cb0275b6';
import { stolen } from './kradzione.js?v=cb0275b6';
import * as WYROK from './czar_wyrok.js?v=cb0275b6';
import * as SLOWO from './czar_slowo.js?v=cb0275b6';
import { suction } from './spells.js?v=cb0275b6';
import { NIEBO } from './czar_niebo.js?v=cb0275b6';
import { SLONCE } from './czar_slonce.js?v=cb0275b6';
import { CISZA } from './czar_cisza.js?v=cb0275b6';
import { KOSCI } from './czar_kosci.js?v=cb0275b6';
import { SOBOWTOR } from './czar_sobowtor.js?v=cb0275b6';
import { LACZONE } from './czar_laczone.js?v=cb0275b6';
import { sunMesh, darkPillar } from './zacmienie.js?v=cb0275b6';
import { geyser } from './zywa_arena.js?v=cb0275b6';
import { gash } from './demon.js?v=cb0275b6';
import { thrust, arc, whirl, plunge, string, beam } from './batuta.js?v=cb0275b6';
import { drum, ripple, poglos } from './fale.js?v=cb0275b6';
import { openRift } from './rift.js?v=cb0275b6';
import * as bite from './nadgryzione.js?v=cb0275b6';

/**
 * Rozgrzewka shaderów: karta graficzna kompiluje je, zanim będą potrzebne w walce, a nie w chwili pierwszego ciosu.
 * Kompiluje całą scenę razem z ukrytymi rzeczami (boss, łańcuchy, dekoracje) i próbki efektów, które powstają dopiero w walce.
 * Próbki to prawdziwe efekty gry, tylko wpuszczone do osobnej grupy zamiast na scenę; potem są sprzątane.
 */
const done = new Set();

/** To samo po kawałku (przygotowanie.js): boss jeszcze się nie pokazał, a naChwile(f) woła f tak, jakby już stał na swojej arenie. */
export function* rozgrzej(G, id, boss, porcje, naChwile, partiami) {
  if (done.has(id)) return;
  const { world } = G, a = G.player.glow, b = boss.glow, P = [], L = porcje(G.scene);
  for (const off of b ? [[], [a], [b], [a, b]] : [[], [a]]) for (const l of L) {
    naChwile(() => { const was = off.map((q) => q.visible); for (const q of off) q.visible = false; P.push(world.kompiluj(l)); off.forEach((q, i) => { q.visible = was[i]; }); }); yield;
  }
  yield Promise.all(P).catch(() => {});
  if (id === 'krol') yield* world.tafla.kroki(G, porcje, partiami);
  done.add(id);
}

export async function warm(G, id) {
  if (done.has(id)) return;
  done.add(id);
  const { compile } = G.world, jobs = [];
  let group = null;
  if (!done.has('efekty')) { done.add('efekty'); group = samples(G); }
  // Liczba świateł jest częścią shadera: gdy mag miga po trafieniu albo boss znika w finale, gaśnie ich światło
  // i wszystko potrzebuje innej wersji. Dlatego każda wersja powstaje od razu.
  const a = G.player.glow, b = G.boss.glow; // Dyrygent nie ma własnego światła
  for (const off of b ? [[], [a], [b], [a, b]] : [[], [a]]) {
    const was = off.map((l) => l.visible); for (const l of off) l.visible = false;
    jobs.push(compile(G.scene));
    if (group) jobs.push(compile(group));
    off.forEach((l, i) => { l.visible = was[i]; });
  }
  if (id === 'krol') jobs.push(G.world.tafla.warm(G));
  await Promise.all(jobs).catch(() => {});
  if (id === 'malgor') G.finale.back?.halves.warm();
  if (group) group.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
}

function samples(G) {
  const group = new THREE.Group(), v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), dir = v(0, 0, 1), C = [1, 1, 1];
  const fx = Object.assign(Object.create(Fx.prototype), { scene: group, effects: [], parts: [], lights: [], trauma: 0, burst() {}, light() {}, shake() {} });
  const S = { fx, camera: G.camera, scene: group, world: { setLens() {}, setHaze() {} } };
  const M = Object.assign(Object.create(G), { fx, scene: group, world: S.world }); // zaklęcia maga potrzebują jeszcze jego samego i bossa
  const list = [
    ...[NIEBO, SLONCE, CISZA, KOSCI, SOBOWTOR, LACZONE, WYROK, SLOWO].map((c) => () => c.probki(M, group)),
    () => fx.ring(v(), C, 3), () => fx.sphere(v(), C, 2), () => fx.lightning(v(), v(0, 0, 5), C),
    () => fx.telegraph(v(), { r: 3 }), () => fx.telegraph(v(), { r: 3, inner: .5 }), () => fx.telegraph(v(), { w: 2, len: 5 }),
    () => fx.telegraph(v(), { path: [v(), v(0, 0, 3), v(1, 0, 6)], w: 3 }),
    () => suction(fx, v(), C), () => geyser(fx, 0, 0, 0, { color: C }),
    () => fx.mesh(gash(v(), v(1, 1, 1), .5, C), 1), () => fx.mesh(sunMesh(), 1), () => darkPillar(S, v(), 5, 8), () => fx.mesh(clawMarks(2, 6), 1),
    () => Boss.prototype.addWave.call({ waves: [], G: S }, v()),
    () => stolen.fence.call({ G: S, net: 1 }, v(), v(3, 0, 0), 1),
    () => thrust(S, v(), dir, 6), () => arc(S, v(), dir), () => whirl(S, v(), 5, 0), () => plunge(S, v(), 5),
    () => string(S, v(), v(4, 0, 0), 1), () => drum(S, v(), 3), () => ripple(S, v(), 3.7, 9), () => poglos(S, v(), C, 5), () => beam(S, v(), 5, 1),
    () => openRift(S, v(), v(5, 0, 0), .3),
    () => { for (const add of [true, false]) { const m = G.player.look.fire.copy((u) => u, add); m.geometry.userData.keep = true; group.add(m); } }, // ogień kopii maga
    () => bite.sunFall(fx, v(0, 5, 0), v(0, 0, 9), 1), () => bite.sunBreak(fx, v(), 9, 1), () => bite.throwSpear(fx, v(0, 5, 0), v(0, 1, 9), 1), () => bite.hungrySun(fx, v()), () => bite.hungryEnd(fx, v(), 8),
    () => bite.bolt(fx, v(0, 9, 0), v()), () => bite.post(fx, v(), 0, () => true), () => bite.rip(fx, v(), v(0, 0, 20), 2.5), () => bite.blade(fx, v(), dir, 1), () => bite.seal(fx, () => v()), () => bite.gush(fx, v(), 2.5),
  ];
  for (const make of list) try { make(); } catch { /* próbka się nie udała: ten efekt skompiluje się przy pierwszym użyciu, jak dawniej */ }
  return group;
}
