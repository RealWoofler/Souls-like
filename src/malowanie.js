/**
 * Rysunek podłogi areny Malgora, malowany raz przy starcie w metrach świata (x i z tak samo jak w grze).
 * Bez Three.js, żeby dało się go malować w osobnym wątku (podloga_watek.js).
 * W środku wyryte oko w paszczy pełnej zębów, dookoła płyty z reliefami: każda ma własną ramę, bruk i znak.
 * Podziały muszą się zgadzać z płytami z arena.js: 10,5 m, 21 m, 10 i 14 wycinków.
 */
const TAU = Math.PI * 2, R = 31.5, CORE = 10.5, MID = 21;
const INK = '#090b14', BRONZE = '#8a6434', BRONZE_L = '#cf9d55', BONE = '#a89a86', BONE_L = '#d8ccb4';
const LX = .6, LZ = .5; // skąd pada światło: jaśniejsze są krawędzie od tej strony

/** canvas(S) daje pusty kwadrat S×S: zwykłe płótno albo OffscreenCanvas. Zwraca [kolor, blask]. */
export function paintFloor(canvas) {
  let seed = 7; const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (a - b) * (seed / 2147483647); };
  const make = (S) => { const cv = canvas(S); const g = cv.getContext('2d'); g.scale(S / (2 * R), S / (2 * R)); g.translate(R, R); g.lineJoin = g.lineCap = 'round'; return [cv, g]; };
  const [colorCv, g] = make(4096), [glowCv, e] = make(2048);
  g.fillStyle = INK; g.fillRect(-R, -R, 2 * R, 2 * R); e.fillStyle = '#000'; e.fillRect(-R, -R, 2 * R, 2 * R);
  const P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const poly = (k, pts, close = true) => { k.beginPath(); pts.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (close) k.closePath(); };
  const ring = (k, r, w, s, al = 1) => { k.globalAlpha = al; k.lineWidth = w; k.strokeStyle = s; k.beginPath(); k.arc(0, 0, r, 0, TAU); k.stroke(); k.globalAlpha = 1; };
  const wedge = (r0, r1, a0, a1) => { const n = Math.max(3, Math.ceil((a1 - a0) * r1 / .7)), o = []; for (let i = 0; i <= n; i++) o.push(P(r1, a0 + (a1 - a0) * i / n)); for (let i = n; i >= 0; i--) o.push(P(r0, a0 + (a1 - a0) * i / n)); return o; };
  /** Kamień ze ściętą krawędzią: od strony światła jasną, od drugiej ciemną. */
  const stone = (pts, fill, { w = .09, line = .05, light = .34, dark = .55 } = {}) => {
    poly(g, pts); g.fillStyle = fill; g.fill(); g.save(); g.clip(); g.lineWidth = w;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, lit = (dz * LX - dx * LZ) / l; g.strokeStyle = lit > 0 ? `rgba(190,205,255,${light * lit})` : `rgba(4,4,14,${-dark * lit})`; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    g.restore(); poly(g, pts); g.lineWidth = line; g.strokeStyle = INK; g.stroke();
  };
  /** Rowek wykuty w kamieniu. */
  const carve = (draw, w = .09, al = 1) => { for (const [o, s, q] of [[-.045, 'rgba(176,194,250,.42)', .8], [.02, INK, 1]]) { g.save(); g.translate(o * LX * 1.6, o * LZ * 1.6); g.globalAlpha = al; g.lineWidth = w * q; g.strokeStyle = s; draw(g); g.restore(); } };
  const glow = (draw, w = .07, al = 1) => { e.save(); e.globalAlpha = al; e.lineWidth = w; e.strokeStyle = e.fillStyle = '#fff'; draw(e); e.restore(); };
  const tone = (l, dh = 0) => `hsl(${rnd(236, 212) + dh}, ${rnd(26, 15)}%, ${l}%)`;

  // ---------- bruk: każdy wycinek dzieli się losowo na nierówne kamienie
  const pave = (r0, r1, a0, a1, l0) => {
    const list = [[r0, r1, a0, a1]], done = [];
    while (list.length) { const [p, q, b, c] = list.pop(), H = q - p, W = (c - b) * (p + q) / 2; if (Math.max(H, W) < 1.5 || (Math.max(H, W) < 2.5 && rnd() < .5)) { done.push([p, q, b, c]); continue; } const k = rnd(.64, .36); if (H > W) list.push([p, p + H * k, b, c], [p + H * k, q, b, c]); else list.push([p, q, b, b + (c - b) * k], [p, q, b + (c - b) * k, c]); }
    for (const [p, q, b, c] of done) {
      const m = (p + q) / 2, gap = .05, pts = wedge(p + gap, q - gap, b + gap / m, c - gap / m).map(([x, z]) => [x + rnd(.05, -.05), z + rnd(.05, -.05)]);
      if (rnd() < .3) { const i = Math.floor(rnd() * pts.length), n = P(m, (b + c) / 2); pts[i] = [pts[i][0] + (n[0] - pts[i][0]) * .28, pts[i][1] + (n[1] - pts[i][1]) * .28]; } // wyszczerbiony róg
      stone(pts, tone(l0 + rnd(5, -5)));
      g.save(); poly(g, pts); g.clip(); const [cx, cz] = P(m, (b + c) / 2), sz = Math.max(q - p, (c - b) * m);
      for (let i = 0; i < 5; i++) { g.globalAlpha = .1; g.fillStyle = rnd() < .5 ? '#05060f' : '#8fa4e0'; g.beginPath(); g.ellipse(cx + rnd(sz, -sz) * .5, cz + rnd(sz, -sz) * .5, rnd(.5, .12), rnd(.3, .06), rnd(3), 0, TAU); g.fill(); }
      g.globalAlpha = .5; g.strokeStyle = INK; g.lineWidth = .022; const hx = cx - LX * sz * .5, hz = cz - LZ * sz * .5, n = 3 + Math.floor(rnd(5)); // kreskowanie w zacienionym rogu
      for (let i = 0; i < n; i++) { const o = i * .11, l = rnd(.55, .25); g.beginPath(); g.moveTo(hx + o - l, hz + o + l * .9); g.lineTo(hx + o + l, hz + o - l * .9); g.stroke(); }
      if (rnd() < .22) { g.globalAlpha = .9; g.lineWidth = .045; let x = cx + rnd(sz, -sz) * .4, z = cz + rnd(sz, -sz) * .4, a = rnd(TAU); g.beginPath(); g.moveTo(x, z); for (let k = 0; k < 6; k++) { a += rnd(.9, -.9); x += Math.cos(a) * .28; z += Math.sin(a) * .28; g.lineTo(x, z); } g.stroke(); }
      g.restore();
    }
  };

  // ---------- znaki siedmiu kaźni, rysowane w kole o promieniu 1
  const line = (k, ...p) => { k.beginPath(); p.forEach(([x, y], i) => k[i ? 'lineTo' : 'moveTo'](x, y)); k.stroke(); }, arc = (k, x, y, r, a = 0, b = TAU) => { k.beginPath(); k.arc(x, y, r, a, b); k.stroke(); };
  const SIGN = [
    (k) => { line(k, [0, -.8], [.13, -.6], [.1, .25], [-.1, .25], [-.13, -.6], [0, -.8]); line(k, [-.38, .25], [.38, .25]); line(k, [0, .25], [0, .72]); arc(k, 0, .78, .07); }, // miecz
    (k) => { k.beginPath(); k.moveTo(-.8, 0); k.quadraticCurveTo(0, -.75, .8, 0); k.quadraticCurveTo(0, .75, -.8, 0); k.stroke(); arc(k, 0, 0, .3); line(k, [0, -.24], [.07, 0], [0, .24], [-.07, 0], [0, -.24]); }, // oko
    (k) => { for (const y of [-.52, 0, .52]) { k.beginPath(); k.ellipse(0, y, y ? .22 : .13, .36, 0, 0, TAU); k.stroke(); } }, // łańcuch
    (k) => { k.beginPath(); k.moveTo(0, -.8); k.bezierCurveTo(.15, -.3, .65, -.1, .45, .4); k.bezierCurveTo(.35, .75, -.35, .75, -.45, .4); k.bezierCurveTo(-.55, .05, -.2, 0, 0, -.8); k.stroke(); k.beginPath(); k.moveTo(.02, -.1); k.bezierCurveTo(.3, .25, .15, .55, 0, .55); k.bezierCurveTo(-.2, .5, -.2, .2, .02, -.1); k.stroke(); }, // płomień
    (k) => { line(k, [-.45, -.7], [.45, -.7], [-.45, .7], [.45, .7], [-.45, -.7]); line(k, [-.6, -.7], [.6, -.7]); line(k, [-.6, .7], [.6, .7]); line(k, [-.18, .58], [0, .3], [.18, .58]); }, // klepsydra
    (k) => { for (const s of [-1, 1]) { k.beginPath(); k.moveTo(s * .2, .1); k.bezierCurveTo(s * .75, .05, s * .8, -.45, s * .5, -.8); k.bezierCurveTo(s * .55, -.4, s * .4, -.25, s * .1, -.25); k.stroke(); } line(k, [-.28, .05], [-.2, .5], [0, .75], [.2, .5], [.28, .05]); line(k, [-.15, .15], [-.04, .25]); line(k, [.15, .15], [.04, .25]); }, // rogaty łeb
    (k) => { line(k, [0, -.8], [0, .8]); for (const y of [-.45, 0, .45]) { line(k, [-.5, y - .2], [0, y + .1], [.5, y - .2]); } arc(k, 0, 0, .8, .5, 2.64); arc(k, 0, 0, .8, 3.64, 5.78); }, // kręgosłup
  ];
  const sign = (i, r, a, s, w, al) => { const at = (k) => { const [x, z] = P(r, a); k.translate(x, z); k.rotate(a - Math.PI / 2); k.scale(s, s); }; carve((k) => { at(k); k.lineWidth = w * 2.2 / s; SIGN[i](k); }); glow((k) => { at(k); k.lineWidth = w / s; SIGN[i](k); }, w, al); };

  // ---------- płyta: ciemna rama, brązowa żyłka, bruk, a pośrodku medalion
  const plate = (r0, r1, a0, a1, i, big) => {
    const m = (r0 + r1) / 2, mid = (a0 + a1) / 2, F = .62, in0 = r0 + F, in1 = r1 - F, da = (r) => F / r;
    stone(wedge(r0 + .06, r1 - .06, a0 + .06 / m, a1 - .06 / m), tone(17), { w: .16, line: .09, light: .5 });
    const inner = (d) => { const o = [], n = 14, b0 = (r) => a0 + (F + d) / r, b1 = (r) => a1 - (F + d) / r; for (let q = 0; q <= n; q++) o.push(P(in1 - d, b0(in1) + (b1(in1) - b0(in1)) * q / n)); for (let q = n; q >= 0; q--) o.push(P(in0 + d, b0(in0) + (b1(in0) - b0(in0)) * q / n)); return o; };
    for (let q = 0, n = Math.floor((a1 - a0) * r1 / .95); q < n; q++) { const a = a0 + (q + .5) / n * (a1 - a0), [x, z] = P(r1 - .33, a); g.fillStyle = INK; g.beginPath(); g.arc(x, z, .12, 0, TAU); g.fill(); g.fillStyle = BRONZE; g.beginPath(); g.arc(x, z, .085, 0, TAU); g.fill(); g.fillStyle = BRONZE_L; g.beginPath(); g.arc(x + .025, z + .02, .035, 0, TAU); g.fill(); } // ćwieki
    g.save(); poly(g, inner(0)); g.fillStyle = INK; g.fill(); g.clip(); pave(in0, in1, a0 + F / in1, a1 - F / in1, big ? 25 : 28); // pęknięcia i ubytki nie wychodzą poza ramę
    const sh = inner(0); g.lineWidth = .7; g.strokeStyle = 'rgba(4,5,16,.5)'; poly(g, sh); g.stroke(); g.restore();
    poly(g, inner(-.06)); g.lineWidth = .16; g.strokeStyle = INK; g.stroke(); g.lineWidth = .085; g.strokeStyle = BRONZE; g.stroke(); g.lineWidth = .025; g.strokeStyle = BRONZE_L; g.stroke();
    const M = big ? 2.75 : 2.5, [x, z] = P(m, mid), disc = (r, f) => { g.beginPath(); g.arc(x, z, r, 0, TAU); g.fillStyle = f; g.fill(); }; // medalion
    disc(M + .16, INK); disc(M + .08, BRONZE); g.lineWidth = .05; g.strokeStyle = BRONZE_L; g.beginPath(); g.arc(x, z, M + .04, -.6, 1.9); g.stroke(); disc(M - .08, INK);
    const gr = g.createRadialGradient(x + LX, z + LZ, .2, x, z, M); gr.addColorStop(0, '#49557e'); gr.addColorStop(.65, '#343e63'); gr.addColorStop(1, '#1d2340'); disc(M - .13, gr);
    const N = 28; for (let q = 0; q < N; q++) { const a = q / N * TAU, l = q % 2 ? .22 : .4; carve((k) => { k.beginPath(); k.moveTo(x + Math.cos(a) * (M - .2), z + Math.sin(a) * (M - .2)); k.lineTo(x + Math.cos(a) * (M - .2 - l), z + Math.sin(a) * (M - .2 - l)); k.stroke(); }, .05); }
    carve((k) => { k.beginPath(); k.arc(x, z, M - .72, 0, TAU); k.stroke(); }, .06); glow((k) => { k.beginPath(); k.arc(x, z, M - .72, 0, TAU); k.stroke(); }, .045, .55);
    sign(i % 7, m, mid, M * .62, .085, .95);
    for (const s of [-1, 1]) for (const c of [0, 1]) { const rr = c ? in1 - .75 : in0 + .75, a = s < 0 ? a0 + (F + .8) / rr : a1 - (F + .8) / rr, [px, pz] = P(rr, a); carve((k) => { k.beginPath(); k.moveTo(px, pz - .34); k.lineTo(px + .34, pz); k.lineTo(px, pz + .34); k.lineTo(px - .34, pz); k.closePath(); k.stroke(); }, .06); glow((k) => { k.beginPath(); k.arc(px, pz, .07, 0, TAU); k.fill(); }, .05, .8); }
  };
  for (let i = 0; i < 10; i++) plate(CORE, MID, i / 10 * TAU, (i + 1) / 10 * TAU, i * 3 + 1, false);
  for (let i = 0; i < 14; i++) plate(MID, R - 1.5, i / 14 * TAU, (i + 1) / 14 * TAU, i, true);

  // ---------- krawędź: kuty łańcuch dookoła całej areny
  for (let i = 0; i < 14; i++) stone(wedge(R - 1.46, R, i / 14 * TAU + .002, (i + 1) / 14 * TAU - .002), tone(15), { w: .14, line: .07, light: .5 });
  ring(g, R - .75, .62, '#0c0e1c'); const LINKS = 126;
  for (let i = 0; i < LINKS; i++) { const a = (i + .5) / LINKS * TAU, [x, z] = P(R - .75, a), flat = i % 2; g.save(); g.translate(x, z); g.rotate(a + Math.PI / 2); for (const [w, s] of [[.23, INK], [.14, flat ? '#6d5230' : BRONZE], [.04, BRONZE_L]]) { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); g.ellipse(0, 0, .62, flat ? .09 : .27, 0, 0, TAU); g.stroke(); } g.restore(); }
  ring(e, R - .13, .16, '#fff');

  // ---------- paszcza i oko pośrodku
  stone(wedge(.001, CORE - .05, 0, TAU), tone(16), { w: .2 }); g.save(); g.beginPath(); g.arc(0, 0, CORE - .7, 0, TAU); g.clip(); pave(5.2, CORE - .7, 0, TAU * .5, 23); pave(5.2, CORE - .7, TAU * .5, TAU, 23); g.restore();
  ring(g, CORE - .38, .5, INK); ring(g, CORE - .38, .34, BRONZE); ring(g, CORE - .3, .05, BRONZE_L);
  const T = 28; for (let i = 0; i < T; i++) { // zęby: na przemian długie i krótkie, skierowane do oka
    const a = (i + .5) / T * TAU, big = i % 2 === 0, l = big ? 2.5 : 1.5, w = (big ? .86 : .7) / CORE, r1 = CORE - .66, tip = P(r1 - l, a + .02), A = P(r1, a - w), B = P(r1, a + w), mA = P(r1 - l * .5, a - w * .72), mB = P(r1 - l * .5, a + w * .78);
    poly(g, [A, mA, tip, mB, B].map(([x, z]) => [x - .13, z - .11])); g.fillStyle = 'rgba(3,4,12,.65)'; g.fill();
    g.beginPath(); g.moveTo(...A); g.quadraticCurveTo(...mA, ...tip); g.quadraticCurveTo(...mB, ...B); g.closePath(); g.fillStyle = BONE; g.fill(); g.lineWidth = .09; g.strokeStyle = INK; g.stroke();
    g.save(); g.clip(); g.lineWidth = .16; g.strokeStyle = BONE_L; const lit = Math.cos(a + Math.PI / 2) * LX + Math.sin(a + Math.PI / 2) * LZ > 0; g.beginPath(); g.moveTo(...(lit ? B : A)); g.quadraticCurveTo(...(lit ? mB : mA), ...tip); g.stroke(); g.globalAlpha = .55; g.lineWidth = .035; g.strokeStyle = '#3c3140'; for (let q = 0; q < 5; q++) { const u = a + rnd(w, -w) * .7; g.beginPath(); g.moveTo(...P(r1, u)); g.lineTo(...P(r1 - l * rnd(.7, .25), a + (u - a) * .5)); g.stroke(); } g.restore();
  }
  // powieki: wielki migdał
  const lid = (k, s) => { k.beginPath(); k.moveTo(-6.7 * s, 0); k.quadraticCurveTo(0, -6.9 * s, 6.7 * s, 0); k.quadraticCurveTo(0, 6.9 * s, -6.7 * s, 0); k.closePath(); };
  for (const [s, f] of [[1.04, INK], [1, BRONZE], [.965, INK]]) { lid(g, s); g.fillStyle = f; g.fill(); }
  lid(g, .95); const ball = g.createRadialGradient(.5, .4, .5, 0, 0, 6); ball.addColorStop(0, '#39436c'); ball.addColorStop(1, '#151a33'); g.fillStyle = ball; g.fill(); g.save(); lid(g, .95); g.clip();
  for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1; let x = s * rnd(6.3, 5.2), z = rnd(1.1, -1.1) * 1.6, a = Math.atan2(-z, -x); g.strokeStyle = 'rgba(120,40,66,.6)'; g.lineWidth = .04; g.beginPath(); g.moveTo(x, z); for (let q = 0; q < 6; q++) { a += rnd(.5, -.5); x += Math.cos(a) * .42; z += Math.sin(a) * .42; g.lineTo(x, z); } g.stroke(); } // żyłki
  g.restore();
  const IR = 3.05; for (const [r, f] of [[IR + .14, INK], [IR + .06, BRONZE], [IR - .06, '#10142a']]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = f; g.fill(); }
  for (let i = 0; i < 150; i++) { const a = i / 150 * TAU + rnd(.02), r0 = rnd(1.3, .8), r1 = rnd(IR - .1, 2.1); g.lineWidth = rnd(.075, .03); g.strokeStyle = `hsl(${rnd(238, 205)}, 45%, ${rnd(52, 24)}%)`; g.beginPath(); g.moveTo(...P(r0, a)); g.lineTo(...P(r1, a + rnd(.06, -.06))); g.stroke(); if (i % 3 === 0) { e.globalAlpha = .5; e.lineWidth = .04; e.strokeStyle = '#fff'; e.beginPath(); e.moveTo(...P(r0 + .3, a)); e.lineTo(...P(r1 - .2, a)); e.stroke(); } }
  e.globalAlpha = 1; const slit = (k, s) => { k.beginPath(); k.moveTo(0, -2.75 * s); k.quadraticCurveTo(1.15 * s, 0, 0, 2.75 * s); k.quadraticCurveTo(-1.15 * s, 0, 0, -2.75 * s); k.closePath(); };
  slit(g, 1); g.fillStyle = '#04040a'; g.fill(); slit(e, 1.02); e.fillStyle = '#000'; e.fill(); glow((k) => { slit(k, 1.04); k.stroke(); }, .08); glow((k) => { k.beginPath(); k.arc(0, 0, IR, 0, TAU); k.stroke(); }, .08, .9); glow((k) => { lid(k, .985); k.stroke(); }, .07, .8);

  // ---------- gwiazda o siedmiu ramionach: cienka żyłka łącząca oko z płytami i runy na brązowym pierścieniu
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + .16, b = a + 3 / 7 * TAU, go = (q) => { q.beginPath(); q.moveTo(...P(MID, a)); q.lineTo(...P(MID, b)); q.stroke(); }; glow(go, .06, .33); }
  for (const [r, w] of [[CORE, .14], [MID, .14]]) { ring(g, r, w, INK); ring(e, r, .06, '#fff', .7); }
  // kurz i przetarcia na wierzchu spajają całość
  for (let i = 0; i < 9000; i++) { const s = rnd(.09, .015); g.globalAlpha = rnd(.28, .06); g.fillStyle = rnd() < .62 ? '#04050c' : '#a9b9ea'; g.fillRect(rnd(R, -R), rnd(R, -R), s, s * rnd(1.6, .6)); }
  for (let i = 0; i < 60; i++) { const [x, z] = P(Math.sqrt(rnd()) * R, rnd(TAU)), q = rnd(3.4, 1), d = g.createRadialGradient(x, z, 0, x, z, q); d.addColorStop(0, rnd() < .6 ? 'rgba(5,5,14,.34)' : 'rgba(120,140,205,.10)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 1; g.fillStyle = d; g.fillRect(x - q, z - q, 2 * q, 2 * q); }
  return [colorCv, glowCv];
}
