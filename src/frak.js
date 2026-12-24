import * as THREE from 'three';
import { cloth, stroke, seam, vine, damask, painted, ROUND } from './stroj.js?v=8f37c416';

/** Strój Dyrygenta: rysunki na materiałach fraka, rękawów, spodni i butów. */
const TAU = Math.PI * 2, INK = '#07040c';

// ---------- rysunki
const DRAW = {
  // przód fraka to x = 0.5
  frak: () => cloth(2048, 1400, -.8, 5.8, (c) => {
    const { g, w, h, X, Y } = c; damask(g, w, h, 150, '#7a5fc0', .38);
    for (const u of [0, 1, .13, .87, .30, .70]) seam(g, [[X(u), Y(5)], [X(.5 + (u - .5) * .94), Y(1.8)], [X(u), Y(-.8)]], 5);
    for (let i = 0; i < 26; i++) { const u = i / 26; stroke(g, [[X(u), Y(2.0)], [X(u + .008), Y(2.5)], [X(u), Y(3.0 + (i % 4) * .2)]], 13, INK, .5); stroke(g, [[X(u) + 14, Y(2.0)], [X(u) + 18, Y(2.4)], [X(u) + 10, Y(2.8)]], 7, '#7d66bb', .45); }
  }),
  kamizelka: () => cloth(2048, 1024, -.8, 5.8, ({ g, w, h }) => { damask(g, w, h, 92, '#f0707f', .5); for (let i = 0; i < 64; i++) { g.globalAlpha = .28; g.fillStyle = INK; g.fillRect(i / 64 * w, 0, 5, h); } g.globalAlpha = 1; }),
  klapa: () => cloth(1024, 1024, -.8, 7.5, ({ g, w, h }) => damask(g, w, h, 64, '#e8606f', .55)),
  bufka: () => cloth(1024, 512, -3, .6, ({ g, w, h }) => { damask(g, w, h, 100, '#f0707f', .5); }),
  rekaw: () => cloth(1024, 1024, -3.2, .7, (c) => {
    const { g, w, h, X, Y } = c; damask(g, w, h, 128, '#7a5fc0', .42);
    for (let i = 0; i < 12; i++) { const u = (i + .5) / 12; for (const y of [.15, -2.5]) { stroke(g, [[X(u), Y(y + .3)], [X(u + .012), Y(y)], [X(u), Y(y - .45)]], 15, INK, .6); stroke(g, [[X(u) + 16, Y(y + .2)], [X(u + .012) + 16, Y(y)], [X(u) + 12, Y(y - .35)]], 8, '#8a72c8', .5); } }
  }),
  mankiet: () => cloth(1024, 512, -2.75, -1.5, ({ g, w, h, Y }) => { damask(g, w, h, 80, '#f0707f', .45); vine(g, 0, w + 80, () => Y(-2.34), 38, 8); }),
  spodnie: () => cloth(1024, 1024, -4.8, 1, (c) => {
    const { g, w, h, X, Y } = c;
    for (let i = 0; i < 40; i++) { g.globalAlpha = .55; g.fillStyle = i % 2 ? '#6a569c' : INK; g.fillRect(i / 40 * w, 0, i % 2 ? 4 : 9, h); } g.globalAlpha = 1;
    for (let i = 0; i < 10; i++) for (const y of [-.1, -3.1]) { const u = i / 10, v = y - (i % 3) * .14; stroke(g, [[X(u), Y(v)], [X(u + .05), Y(v - .12)], [X(u + .11), Y(v + .05)]], 16, INK, .8); stroke(g, [[X(u), Y(v) + 15], [X(u + .05), Y(v - .12) + 15], [X(u + .1), Y(v + .05) + 15]], 7, '#8d7cba', .6); }
  }),
  but: () => cloth(1024, 1024, -4.5, .6, (c) => {
    const { g, w, h, X, Y } = c;
    for (let i = 0; i < 200; i++) { const x = (i * 397) % w, y = (i * 733) % h; stroke(g, [[x, y], [x + 5 + i % 12, y - 14 - i % 34]], 3 + i % 4, i % 3 ? '#05030a' : '#6f5f96', .4); }
    for (const u of [.25, .75, 0, 1]) seam(g, [[X(u), Y(.5)], [X(u + .015), Y(-2)], [X(u), Y(-4.4)]], 6);
    for (const u of [.36, .64]) { g.fillStyle = '#8f7fc0'; g.globalAlpha = .55; g.beginPath(); g.ellipse(X(u), Y(-2.1), 13, 210, 0, 0, TAU); g.fill(); g.globalAlpha = 1; } // połysk lakieru
  }),
  drewno: () => cloth(2048, 1024, -.2, 5, (c) => {
    const { g, w, h } = c; for (let i = 0; i < 130; i++) { const x = (i * 613) % w, y = (i * 271) % h, l = 120 + (i * 37) % 260; stroke(g, [[x, y], [x + (i % 5 - 2) * 4, y + l * .5], [x + (i % 7 - 3) * 3, y + l]], 5 + i % 6, i % 3 ? '#1d070b' : '#8f3b3a', .5); }
  }),
};
const USE = {
  torso_szata: 'frak', torso_krew: 'kamizelka', torso_podszewka: 'klapa', uarm_krew: 'bufka', uarm_szata: 'rekaw', farm_szata: 'rekaw', farm_krew: 'mankiet', thigh_ciemny: 'spodnie', shin_but: 'but', head_drewno: 'drewno',
};
const drawn = {};
/** Materiał z rysunkiem dla danej części stroju albo zwykły, jeśli część go nie ma. */
export function dress(key, mat, geo, plain, make) {
  const kind = USE[`${key}_${mat}`]; if (!kind) return plain; const p = geo.attributes.position, rest = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) rest.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
  return drawn[`${kind}_${mat}`] ??= painted(make(), DRAW[kind](), ROUND, 'frak');
}
