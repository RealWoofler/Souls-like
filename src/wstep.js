import * as THREE from 'three';
import { play } from './audio.js?v=cb0275b6';
import { iskry, pekniecie, rozbryzg } from './rysy.js?v=cb0275b6';

/**
 * Początek super ataku: mag nie ma głowy, więc bohaterem ujęcia jest ogień z jego karku.
 * Kamera leży przy posadzce, gdy mag wbija w nią drzewce, i wjeżdża po ręce i piersi do korony kołnierza. Ogień chowa się w karku, a potem wybucha i zalewa kadr: pod nim jest cięcie do akcji.
 * Poza to klip „wstep” (modele/mag_czar.py), długość podaje super atak (pole wstep), a wszystko niżej liczy się w ułamku tej długości 0-1.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FIOLET = 0x8a4cff;
/** Uderzenie drzewca, ogień schowany w karku i wybuch. Te same chwile ma klip. */
export const STUK = .16, CISZA = .54, WYBUCH = .60;
/** Z czego jest posadzka: kamień, deski sceny, mokre szkło tafli. Dźwięki składa dzwieki/czary.py. */
const WBICIE = { dyrygent: 'swbd', krol: 'swbw' };

/** Gładka droga przez klucze [chwila, ...wartości]; nie wychodzi poza sąsiednie klucze. */
function tor(K, t) {
  const n = K.length - 1; if (t <= K[0][0]) return K[0].slice(1); if (t >= K[n][0]) return K[n].slice(1); let i = 0; while (t > K[i + 1][0]) i++;
  const h = (j) => K[j + 1][0] - K[j][0], u = (t - K[i][0]) / h(i), out = [];
  for (let c = 1; c < K[0].length; c++) {
    const d = (j) => (K[j + 1][c] - K[j][c]) / h(j), m = (j) => { if (j < 1 || j >= n) return 0; const a = d(j - 1), b = d(j); return a * b > 0 ? 2 * a * b / (a + b) : 0; };
    out.push((1 + 2 * u) * (1 - u) ** 2 * K[i][c] + u * (1 - u) ** 2 * h(i) * m(i) + u * u * (3 - 2 * u) * K[i + 1][c] + u * u * (u - 1) * h(i) * m(i + 1));
  }
  return out;
}

/** Ogień z karku: [chwila, wysokość, szerokość, dzikość, żar] ponad zwykły płomień. */
const OGIEN = [[0, 0, 0, 0, 0], [STUK, -.05, 0, .1, .2], [.36, -.35, -.10, .4, .5], [CISZA, -.78, -.36, .8, 1.0], [WYBUCH, -.5, 0, .8, 1.6], [.66, 2.3, 1.1, .9, 1.1], [.80, 2.7, 1.35, .8, .6], [.88, 2.9, 1.6, .6, .5], [1, 3.4, 3.6, .5, .3]];
/**
 * Kamera: [chwila, przed magiem, w prawo od niego, wysokość, patrzy: przed, w prawo, wysokość, kąt widzenia].
 * Każdy boss ma swój kadr: u Malgora wieże i czerwone niebo, u Dyrygenta deski sceny i ciemna sala, u Króla tafla i wyrastające lustra.
 */
const KADR = {
  malgor: [[0, 1.55, .95, .20, 0, .30, .80, 50], [STUK, 1.40, .90, .20, 0, .30, .62, 48], [.38, 1.25, .55, .70, 0, .05, 1.45, 46], [CISZA, 1.15, .28, 1.20, 0, 0, 1.86, 44], [WYBUCH, 1.20, .25, 1.18, 0, 0, 1.92, 45], [.70, 1.90, .10, .74, 0, 0, 2.20, 62], [.84, 1.75, 0, .80, 0, 0, 2.34, 62], [1, .58, 0, 1.92, 0, 0, 2.56, 72]],
  dyrygent: [[0, 1.90, -.75, .15, 0, .10, .82, 50], [STUK, 1.70, -.62, .15, 0, .12, .66, 48], [.38, 1.40, .10, .70, 0, .02, 1.45, 46], [CISZA, 1.15, .34, 1.20, 0, 0, 1.86, 44], [WYBUCH, 1.20, .30, 1.18, 0, 0, 1.92, 45], [.70, 1.95, -.05, .62, 0, 0, 2.12, 64], [.84, 1.80, 0, .70, 0, 0, 2.28, 64], [1, .58, .05, 1.92, 0, 0, 2.56, 72]],
  krol: [[0, 1.90, 1.00, .16, 0, .25, .86, 54], [STUK, 1.65, .95, .16, 0, .28, .66, 52], [.38, 1.30, .60, .70, 0, .05, 1.45, 47], [CISZA, 1.15, .30, 1.20, 0, 0, 1.86, 44], [WYBUCH, 1.25, .25, 1.10, 0, 0, 1.92, 47], [.72, 2.40, .15, .50, 0, 0, 2.05, 66], [.84, 2.20, 0, .60, 0, 0, 2.20, 66], [1, .58, 0, 1.94, 0, 0, 2.66, 72]],
};

/** Klatka wstępu: ogień z karku, pęknięta posadzka pod drzewcem i drzazgi wybuchu. u: super atak w trybie „cut”. */
export function wstep(u, dt = 0) {
  const { G } = u, { fx, player: P } = G, s = Math.min(1, u.t / u.wstep), [h, w, wild, heat] = tor(OGIEN, s), at = (x) => u.t >= x * u.wstep && u.t - dt < x * u.wstep; P.zar = { h, w, wild, heat };
  for (const o of G.boss.hands ?? []) if (o.h?.visible && Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z) < 6) { o.h.visible = false; (u.schowane ??= []).push(o.h); } // łapa bossa tuż przy kamerze zasłoniłaby maga
  if (at(STUK)) { play(WBICIE[G.bossId] ?? 'swbk'); play('swciag', (CISZA - STUK) * u.wstep); const p = P.pos.clone().addScaledVector(u.fwd, .44).addScaledVector(u.right, .45).setY(P.pos.y + .04); pekniecie(G, p, 5, { hold: .25, heal: .7 }); rozbryzg(G, p, V(0, 1, 0), { R: .9, n: 9, w: .10, life: .3 }); iskry(G, p, { n: 22, dir: V(0, 1, 0), speed: 4, up: 2, size: .10, life: .5, gravity: 9, spread: .9 }); fx.light(p.setY(p.y + .4), FIOLET, 9, .25); fx.shake(.5); }
  if (at(WYBUCH)) { play('swybuch'); const p = P.pos.clone().setY(P.pos.y + 1.95); iskry(G, p, { n: 46, dir: V(0, 1, 0), speed: 9, up: 3, size: .13, life: .8, gravity: 5, spread: 1 }); fx.light(p, FIOLET, 16, .4); fx.shake(.8); }
}

/** Koniec wstępu albo przerwany super atak: ogień wraca do swojej wielkości, a schowane łapy na miejsce. */
export function poWstepie(u) { u.wstep = 0; u.G.player.zar = null; for (const h of u.schowane ?? []) h.visible = true; u.schowane = null; }

/** boss: nazwa z KADR albo własna tablica kluczy. */
export function kadr(u, cam, boss) {
  const { player, fx, time } = u.G, s = Math.min(1, u.t / u.wstep), p = player.pos, [f, r, y, lf, lr, ly, fov] = tor(KADR[boss] ?? boss, s), drz = fx.trauma ** 2 * .10;
  player.glow.intensity = 1.5; // z tak bliska światło kostura prześwietla strój
  cam.position.copy(p).addScaledVector(u.fwd, f).addScaledVector(u.right, r); cam.position.y = p.y + y;
  u.look.copy(p).addScaledVector(u.fwd, lf).addScaledVector(u.right, lr); u.look.y = p.y + ly;
  u.look.x += Math.sin(time * 61) * drz; u.look.y += Math.sin(time * 53) * drz;
  cam.fov = cam.aspect < 1.2 ? 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.2 / cam.aspect) * 180 / Math.PI : fov; // wąskie okno: ramiona i kostur dalej mieszczą się w kadrze
  cam.updateProjectionMatrix(); cam.lookAt(u.look); cam.updateMatrixWorld();
}
