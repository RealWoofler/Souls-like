/**
 * Rysunki podłóg w arenach Dyrygenta i Króla. Bez Three.js, tak jak malowanie.js, żeby dało się je malować w osobnym wątku (podloga_watek.js).
 * canvas(S) daje pusty kwadrat S×S. Każdy zwraca [kolor, blask].
 */
const TAU = Math.PI * 2;
const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Stare deski teatru ułożone w sześciokąt, wytarte środkiem, z zapadniami i wpuszczonymi nićmi. */
export function deski(canvas) {
  const size = 2048, c = size / 2, make = () => { const cv = canvas(size); return [cv, cv.getContext('2d')]; }, [colorCv, g] = make(), [glowCv, e] = make(), xy = (a, r) => [c + Math.sin(a) * r * c, c + Math.cos(a) * r * c];
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, line = (k, pts, w, s) => { k.lineWidth = w; k.strokeStyle = s; k.beginPath(); pts.forEach((p, i) => (i ? k.lineTo(...p) : k.moveTo(...p))); k.stroke(); };
  g.fillStyle = '#0a070b'; g.fillRect(0, 0, size, size); e.fillStyle = '#000'; e.fillRect(0, 0, size, size); g.lineCap = e.lineCap = 'round';
  for (let q = 0; q < 6; q++) { // sześć pól desek, każde w poprzek do środka
    g.save(); g.translate(c, c); g.rotate(q / 6 * TAU); g.beginPath(); g.moveTo(0, 0); g.lineTo(-size * .5774, size); g.lineTo(size * .5774, size); g.closePath(); g.clip();
    for (let y = 0, i = 0; y < c * 1.02; y += 33, i++) { let x = -c * .62 - rnd() * 200; while (x < c * .62) { const L = 170 + rnd() * 270, worn = Math.max(0, 1 - Math.abs(y / c - .42) * 2.6); g.fillStyle = `hsl(${288 + rnd() * 50}, ${9 + rnd() * 9}%, ${13.5 + rnd() * 7 + worn * 4}%)`; g.fillRect(x, y, L - 4, 29.5);
      g.globalAlpha = .35; for (let j = 0; j < 3; j++) line(g, [[x + 6, y + 6 + j * 8 + rnd() * 3], [x + L * .5, y + 5 + j * 8 + rnd() * 6], [x + L - 10, y + 6 + j * 8 + rnd() * 3]], 1.4, rnd() < .6 ? '#07050a' : '#5a4652'); g.globalAlpha = 1; for (const n of [12, L - 16]) for (const m of [8, 21]) { g.fillStyle = '#4a3b42'; g.beginPath(); g.arc(x + n, y + m, 2.3, 0, TAU); g.fill(); } x += L; } }
    g.restore(); line(g, [[c, c], xy(q / 6 * TAU + Math.PI / 6, .95)], 9, '#070509');
  }
  for (const [a, r, w, h] of [[.5, .5, .13, .09], [2.6, .56, .12, .12], [4.4, .48, .15, .08]]) { // zapadnie z okuciami
    g.save(); g.translate(...xy(a, r)); g.rotate(-a); const W = w * c, H = h * c; g.lineWidth = 9; g.strokeStyle = '#060408'; g.strokeRect(-W, -H, W * 2, H * 2); g.lineWidth = 3; g.strokeStyle = '#5b4a3c'; g.strokeRect(-W - 8, -H - 8, W * 2 + 16, H * 2 + 16); g.fillStyle = '#3c343c'; for (const s of [-1, 1]) { g.fillRect(s * W * .6 - 15, -H - 12, 30, 40); g.fillRect(s * W * .6 - 15, H - 28, 30, 40); } g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.lineWidth = 6; g.strokeStyle = '#4e444a'; g.stroke(); g.restore(); }
  g.globalAlpha = .85; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(g, Array.from({ length: 30 }, (_, j) => xy(a + .55 * (j / 29) ** 1.4 + .012 * Math.sin(j * 1.9 + i), .09 + .84 * j / 29)), 4.5, '#53202a'); } g.globalAlpha = 1; // wpuszczone nici: przygaszone, żeby nie udawały znaczników
  for (const r of [.09, .62]) { g.lineWidth = 7; g.strokeStyle = '#533a20'; g.beginPath(); g.arc(c, c, r * c, 0, TAU); g.stroke(); }
  g.globalAlpha = .3; for (let i = 0; i < 1300; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * .93, [x, y] = xy(a, r), b = a + Math.PI / 2 + (rnd() - .5) * 1.6, l = 12 + rnd() * 80; line(g, [[x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]], 1 + rnd() * 1.8, rnd() < .62 ? '#030204' : '#7c6874'); } // ślady butów i obcasów
  g.globalAlpha = .16; for (let i = 0; i < 90; i++) { const [x, y] = xy(rnd() * TAU, Math.sqrt(rnd()) * .9); g.fillStyle = rnd() < .8 ? '#050307' : '#3c0f16'; g.beginPath(); g.ellipse(x, y, 20 + rnd() * 70, 12 + rnd() * 40, rnd() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.lineWidth = 38; g.strokeStyle = '#6f5024'; g.beginPath(); g.arc(c, c, c * .972, 0, TAU); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#080507'; for (const r of [.952, .992]) { g.beginPath(); g.arc(c, c, c * r, 0, TAU); g.stroke(); } for (let i = 0; i < 72; i++) { const [x, y] = xy(i / 72 * TAU, .972); g.fillStyle = '#a9813f'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
  e.lineWidth = 8; e.strokeStyle = '#fff'; e.beginPath(); e.arc(c, c, c * .985, 0, TAU); e.stroke(); e.lineWidth = 2.5; e.strokeStyle = '#6a6a6a'; for (const r of [.09, .62]) { e.beginPath(); e.arc(c, c, c * r, 0, TAU); e.stroke(); }
  return [colorCv, glowCv];
}

/** Posadzka sali Króla: wielki wąż ze spirali łusek. gold: ta sama sala przed zatonięciem. */
export function sala(canvas, gold = false) {
  const S = 2048, c = S / 2, R = rand(77), make = () => { const cv = canvas(S); return [cv, cv.getContext('2d')]; }, [cv, g] = make(), [ev, e] = make(), C = gold ? ['#d8c8a4', '#c4ae84', '#8fae9e', '#5e8a80', '#a8824a'] : ['#0e1a1c', '#142426', '#22403f', '#2c5250', '#4e4a34'];
  const pol = (a, r) => [c + Math.sin(a) * r, c + Math.cos(a) * r], shape = (pts, color) => { g.fillStyle = color; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); };
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S); g.fillStyle = C[0]; g.fillRect(0, 0, S, S); const q = S / 32;
  g.globalAlpha = .5; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = R() < .5 ? C[1] : C[0]; g.save(); g.translate(x * q + q / 2, y * q + q / 2); g.rotate((R() - .5) * .02); g.fillRect(-q / 2 + 2, -q / 2 + 2, q - 4, q - 4); g.restore(); } g.globalAlpha = 1;
  // spirala łusek: ogon w środku, głowa przy krawędzi od strony tronu; grzebień po zewnętrznej
  const r = (t) => 26 + t * (c * .9 - 26), an = (t) => t * 3.1 * TAU + 2.6, w = (t) => (.2 + .8 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * 96 * (t > .93 ? 1 - (t - .93) * 4 : 1);
  for (let i = 0; i < 90; i++) { const t = .08 + i / 90 * .84, a = an(t), q0 = r(t) + w(t) * .9; shape([pol(a - .02, q0), pol(a + .035, q0 + 40), pol(a + .03, q0)], C[4]); }
  for (let i = 0; i < 560; i++) { const t = i / 560, a = an(t), W = w(t); for (let k = -3; k <= 3; k++) { const [x, y] = pol(a, r(t) + k / 3.5 * W + (i % 2) * W / 7); g.beginPath(); g.ellipse(x, y, W / 5.4, W / 4.2, -a, 0, TAU); g.fillStyle = Math.abs(k) === 3 ? C[4] : (i + k) % 5 === 0 ? C[3] : C[2]; g.fill(); g.lineWidth = 3; g.strokeStyle = C[0]; g.stroke(); } }
  { const a = an(1); g.save(); g.translate(...pol(a, r(.985))); g.rotate(-a); g.fillStyle = C[3]; g.beginPath(); g.moveTo(-90, -78); g.quadraticCurveTo(60, -110, 190, -20); g.lineTo(196, 14); g.quadraticCurveTo(60, 100, -90, 78); g.fill(); g.fillStyle = C[4]; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(10, s * 58); g.quadraticCurveTo(-60, s * 110, -150, s * 92); g.quadraticCurveTo(-70, s * 80, -30, s * 44); g.fill(); } g.beginPath(); g.ellipse(46, -36, 20, 11, .3, 0, TAU); g.fill(); g.strokeStyle = C[0]; g.lineWidth = 5; g.beginPath(); g.moveTo(190, 0); g.quadraticCurveTo(110, 26, 30, 30); g.stroke(); g.restore(); }
  g.globalAlpha = .3; for (let i = 0; i < 200; i++) { let x = R() * S, y = R() * S; g.strokeStyle = gold ? '#8a7450' : '#05080a'; g.lineWidth = 1 + R() * 2.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (R() - .5) * 70; y += (R() - .5) * 70; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1;
  g.lineWidth = 26; g.strokeStyle = C[4]; g.beginPath(); g.arc(c, c, c * .972, 0, TAU); g.stroke(); e.lineWidth = 5; e.strokeStyle = '#6a6040'; e.beginPath(); e.arc(c, c, c * .972, 0, TAU); e.stroke();
  return [cv, ev];
}
