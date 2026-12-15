import * as THREE from 'three';
import { OUTLINE, EYE } from './mask.js?v=376cd87d';

/**
 * Rysunek na stroju maga: hafty, szwy, fałdy i przetarcia malowane raz przy starcie.
 * Tkaniny nie mają rozłożonej siatki, więc rysunek owija się dookoła osi części (kąt i wysokość w spoczynku).
 * Przez to wzór trzyma się materiału także wtedy, gdy płaszcz faluje.
 */
const TAU = Math.PI * 2, GOLD = '#e0a63c', PALE = '#f3cf7c', INK = '#070a14';

/** Płótno, na którym y to wysokość w metrach (lo na dole, hi u góry), a x to ułamek obwodu; 0.5 to środek pleców. */
export function cloth(w, h, lo, hi, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.lineCap = g.lineJoin = 'round';
  draw({ g, w, h, X: (u) => u * w, Y: (y) => (hi - y) / (hi - lo) * h, m: h / (hi - lo) });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return { t, lo, hi };
}

/** Pociągnięcie pędzla: grube w środku, cienkie na końcach. */
export function stroke(g, pts, w, color, alpha = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), P = c.getPoints(24), L = [], R = [];
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(24, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = w * Math.sin(Math.PI * Math.min(.97, i / 24 + .03)) ** .7 / 2;
    L.push([p.x - (b.y - a.y) / d * r, p.y + (b.x - a.x) / d * r]); R.unshift([p.x + (b.y - a.y) / d * r, p.y - (b.x - a.x) / d * r]);
  });
  g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); [...L, ...R].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill(); g.globalAlpha = 1;
}

/** Fałdy: ciemna smuga tuszu i jaśniejszy brzeg obok, od rąbka w górę. */
export function folds({ g, X, Y }, n, u0, u1, lo, hi, light, seed = 1) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const u = u0 + (u1 - u0) * (i + .2 + rnd() * .6) / n, top = lo + (hi - lo) * (.45 + rnd() * .55), lean = (rnd() - .5) * .02, w = X(.004 + rnd() * .006);
    stroke(g, [[X(u), Y(lo)], [X(u + lean * .4), Y(lo + (top - lo) * .5)], [X(u + lean), Y(top)]], w, INK, .5);
    stroke(g, [[X(u) + w * 1.3, Y(lo)], [X(u + lean * .4) + w, Y(lo + (top - lo) * .45)], [X(u + lean), Y(lo + (top - lo) * .8)]], w * .8, light, .32);
  }
}

/** Szew: ciemna linia i jasny ścieg obok. */
export function seam(g, pts, s) {
  g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p));
  g.strokeStyle = INK; g.globalAlpha = .8; g.lineWidth = s; g.stroke();
  g.save(); g.translate(s * 1.9, 0); g.setLineDash([s * 2.6, s * 2.2]); g.lineWidth = s * .7; g.strokeStyle = PALE; g.globalAlpha = .65; g.stroke(); g.restore(); g.globalAlpha = 1;
}

/** Wić z zawijasami i kolcami wzdłuż linii y(x). */
export function vine(g, x0, x1, y, size, s) {
  g.strokeStyle = g.fillStyle = GOLD;
  for (let x = x0, i = 0; x < x1 - size; x += size * 2, i++) {
    const f = i % 2 ? 1 : -1, c = y(x + size);
    g.lineWidth = s; g.beginPath(); g.moveTo(x, y(x)); g.bezierCurveTo(x + size * .6, c - f * size * .9, x + size * 1.4, c - f * size * .9, x + size * 2, y(x + size * 2)); g.stroke();
    g.lineWidth = s * .8; g.beginPath(); // ślimak
    for (let k = 0; k <= 20; k++) { const a = k / 20 * 4.6 * f - f * .4, r = size * .5 * (1 - k / 26); g[k ? 'lineTo' : 'moveTo'](x + size + Math.cos(a) * r, c + f * size * .1 + Math.sin(a) * r); } g.stroke();
    for (const q of [.45, 1.55]) { g.beginPath(); g.moveTo(x + size * (q - .13), c - f * size * .55); g.lineTo(x + size * q, c - f * size * 1.15); g.lineTo(x + size * (q + .13), c - f * size * .55); g.fill(); }
  }
}

export function star(g, x, y, r, color, n = 4) {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r * .24 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill();
}

/** Znak maga: jego rogata maska na tle siedmiokąta. s = wysokość znaku w pikselach. */
function emblem(g, x, y, s, squash = 1) {
  g.save(); g.translate(x, y); g.scale(squash, 1);
  const r = s * .5, pt = (k, q) => [Math.cos(k * TAU / 7 - Math.PI / 2) * q, Math.sin(k * TAU / 7 - Math.PI / 2) * q];
  g.strokeStyle = GOLD;
  for (const [q, w] of [[1, .030], [.93, .010], [.64, .012]]) { g.lineWidth = s * w; g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.stroke(); }
  g.lineWidth = s * .011; g.beginPath(); for (let k = 0; k <= 7; k++) g[k ? 'lineTo' : 'moveTo'](...pt(k * 3, r * .93)); g.stroke();
  for (let k = 0; k < 7; k++) { star(g, ...pt(k, r * 1.0), s * .062, PALE); const [a, b] = pt(k + .5, r * .785); star(g, a, b, s * .024, GOLD); }
  for (let k = 0; k < 28; k++) if (k % 4) { const a = k / 28 * TAU - Math.PI / 2; g.lineWidth = s * .010; g.beginPath(); g.moveTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05); g.lineTo(Math.cos(a) * r * 1.13, Math.sin(a) * r * 1.13); g.stroke(); }
  g.fillStyle = '#4a0f1d'; g.beginPath(); g.arc(0, 0, r * .63, 0, TAU); g.fill();
  // maska i rogi (rysunek z mask.js, w tysięcznych metra)
  g.translate(0, s * .075); g.scale(s / 620, s / 620); g.translate(0, 235);
  const bone = (p) => { g.lineWidth = 16; g.strokeStyle = INK; g.stroke(p); g.fillStyle = '#ece3cf'; g.fill(p); };
  for (const d of [1, -1]) bone(new Path2D(`M${d * 16} -258 C${d * 70} -296 ${d * 104} -372 ${d * 62} -470 C${d * 134} -370 ${d * 98} -286 ${d * 52} -258Z`));
  bone(new Path2D(OUTLINE));
  g.fillStyle = '#a62c42'; for (const d of [1, -1]) g.fill(new Path2D(`M${d * 27} -176 L${d * 37} -176 L${d * 40} -112Z`)); g.fill(new Path2D('M-5 -248 L5 -248 L0 -208Z'));
  for (const d of [1, -1]) { const e = new Path2D(`M${EYE.map(([a, b]) => `${-d * a} ${-b}`).join(' L')}Z`); g.lineWidth = 9; g.strokeStyle = INK; g.stroke(e); g.fillStyle = '#ff7a33'; g.fill(e); }
  g.restore();
}

/** Tkany wzór: romby z gwiazdą i małym okiem, ledwo jaśniejsze od tła. */
export function damask(g, w, h, size, color, alpha) {
  g.globalAlpha = alpha; g.strokeStyle = g.fillStyle = color; const nx = Math.max(2, Math.round(w / size)), dx = w / nx;
  for (let j = -1; j <= h / dx * 1.0 + 1; j++) for (let i = 0; i < nx; i++) {
    const x = (i + (j % 2 ? .5 : 0)) * dx, y = j * dx * .75; g.lineWidth = dx * .035;
    for (const o of x < dx ? [0, w] : [0]) {
      g.beginPath(); g.moveTo(x + o, y - dx * .62); g.quadraticCurveTo(x + o + dx * .18, y - dx * .18, x + o + dx * .42, y); g.quadraticCurveTo(x + o + dx * .18, y + dx * .18, x + o, y + dx * .62); g.quadraticCurveTo(x + o - dx * .18, y + dx * .18, x + o - dx * .42, y); g.quadraticCurveTo(x + o - dx * .18, y - dx * .18, x + o, y - dx * .62); g.stroke();
      star(g, x + o, y, dx * .24, color);
    }
  }
  g.globalAlpha = 1;
}

const hem = (u) => .36 - .11 * (Math.sin((u - .5) * Math.PI) * -.5 + .5) + .10 * (Math.abs(u - .5) * 2) ** 3; // rąbek płaszcza, jak w modele/mag.py

const PATTERNS = {
  coat: () => cloth(2048, 1536, .2, 1.5, (c) => {
    const { g, w, h, X, Y, m } = c;
    damask(g, w, h, 150, '#3f93a8', .34);
    folds(c, 26, .04, .96, .30, 1.02, '#4fa9c0', 7);
    // szwy krojonego płaszcza
    for (const u of [.5, .40, .60, .27, .73]) seam(g, [[X(u), Y(1.46)], [X(.5 + (u - .5) * .82), Y(1.13)], [X(u), Y(.8)], [X(.5 + (u - .5) * 1.08), Y(.45)]], 4);
    // złote sznury po obu stronach piersi, jak w mundurze huzara
    for (let i = 0; i < 5; i++) for (const d of [1, -1]) {
      const y = 1.415 - i * .056, a = d > 0 ? .075 : .925, b = a + d * (.115 - i * .008);
      for (const [k, col, t] of [[0, INK, 15], [0, GOLD, 8]]) { g.strokeStyle = col; g.lineWidth = t; g.beginPath(); g.moveTo(X(a), Y(y) + k); g.lineTo(X(b), Y(y + .012)); g.stroke(); g.beginPath(); g.ellipse(X(b + d * .008), Y(y + .012), X(.009), m * .011, 0, 0, TAU); g.stroke(); }
    }
    // haft nad złotym rąbkiem
    const line = (off) => (x) => Y(hem(x / w) + off);
    for (const [o, s] of [[.225, 5], [.118, 5]]) { g.strokeStyle = GOLD; g.lineWidth = s; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, line(o)(x)); g.stroke(); }
    vine(g, 0, w + 60, line(.171), 34, 5.5);
    for (let i = 0; i < 18; i++) star(g, X((i + .5) / 18), line(.262)(X((i + .5) / 18)), 17, PALE);
    // ramiona i łopatki
    for (const d of [1, -1]) { seam(g, [[X(.5), Y(1.43)], [X(.5 + d * .1), Y(1.415)], [X(.5 + d * .2), Y(1.36)]], 4); }
  }),
  cape: () => cloth(2048, 1024, .78, 1.5, (c) => {
    const { g, w, h, X, Y, m } = c;
    damask(g, w, h, 128, '#d2485f', .30);
    folds(c, 15, .06, .58, .86, 1.36, '#e2566c', 5);
    emblem(g, X(.425), Y(1.13), m * .285, .86);
    // promienie i haft przy brzegu
    const low = (x) => { const u = (x / w - .067) / .501; return Y(1.468 - (.62 - .10 * Math.cos(u * 3.1) + .10 * u) * .86); };
    g.save(); g.beginPath(); g.rect(X(.05), 0, X(.54), h); g.clip();
    vine(g, X(.05), X(.6), low, 30, 5.5);
    for (let i = 0; i < 11; i++) star(g, X(.085 + i * .047), low(X(.085 + i * .047)) - 52, 15, PALE);
    g.restore();
    for (const [u, y, r] of [[.30, 1.22, 13], [.285, 1.06, 9], [.555, 1.2, 11], [.545, 1.02, 9], [.2, 1.14, 12], [.13, 1.05, 10], [.24, 1.3, 9]]) star(g, X(u), Y(y), r * 1.5, GOLD);
  }),
  satin: () => cloth(1024, 1024, .2, 1.5, ({ g, w, h }) => { damask(g, w, h, 85, '#e0667a', .42); for (let i = 0; i < 24; i++) stroke(g, [[i / 24 * w, h], [(i + .2) / 24 * w, h * .4]], 12, INK, .35); }),
  vest: () => cloth(2048, 1024, .85, 1.5, ({ g, w, h, X, Y }) => {
    damask(g, w, h, 74, '#8a7fb8', .6);
    for (const u of [.055, .945, .12, .88]) seam(g, [[X(u), Y(1.48)], [X(u), Y(.9)]], 4);
    for (const o of [0, w]) { g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(o, 0); g.lineTo(o, h); g.stroke(); }
  }),
  legs: () => cloth(1024, 1024, -.5, .1, (c) => {
    const { g, X, Y } = c;
    for (const u of [.25, .75]) { seam(g, [[X(u), Y(.1)], [X(u), Y(-.5)]], 5); stroke(g, [[X(u) - 26, Y(.1)], [X(u) - 26, Y(-.5)]], 12, '#8c3040', .9); }
    for (let i = 0; i < 9; i++) for (const y of [-.02, -.37]) { const u = i / 9, v = y - (i % 3) * .02; stroke(g, [[X(u), Y(v)], [X(u + .05), Y(v - .012)], [X(u + .1), Y(v + .006)]], 15, '#080711', .85); stroke(g, [[X(u), Y(v) + 14], [X(u + .05), Y(v - .012) + 14], [X(u + .09), Y(v + .006) + 14]], 7, '#6d698a', .6); }
  }),
  boots: () => cloth(1024, 1024, -.55, .1, (c) => {
    const { g, w, h, X, Y } = c;
    for (let i = 0; i < 260; i++) { const x = (i * 397) % w, y = (i * 733) % h; stroke(g, [[x, y], [x + 6 + i % 14, y - 12 - i % 30]], 3 + i % 4, i % 3 ? '#3a2112' : '#b98552', .32); }
    for (const u of [.25, .75, .5]) seam(g, [[X(u), Y(.05)], [X(u + .02), Y(-.2)], [X(u), Y(-.5)]], 6);
    for (let i = 0; i < 8; i++) for (const d of [1, -1]) { // sznurowanie z tyłu cholewki
      const y = -.02 - i * .036; g.lineWidth = 11; g.strokeStyle = INK; g.beginPath(); g.moveTo(X(.5 - d * .05), Y(y)); g.lineTo(X(.5 + d * .05), Y(y - .03)); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#d8c9a4'; g.stroke();
    }
    for (let i = 0; i < 5; i++) stroke(g, [[X(0), Y(-.36 - i * .02)], [X(.2), Y(-.375 - i * .02)], [X(.42), Y(-.362 - i * .02)]], 10, '#26140b', .7);
  }),
  sleeve: () => cloth(1024, 1024, -.56, .1, (c) => {
    const { g, w, h, X, Y } = c;
    damask(g, w, h * .42, 128, '#3f93a8', .4);
    for (let i = 0; i < 12; i++) { const u = (i + .5) / 12; stroke(g, [[X(u), Y(.04)], [X(u + .012), Y(-.08)], [X(u), Y(-.2)]], 15, INK, .6); stroke(g, [[X(u) + 17, Y(.02)], [X(u + .012) + 17, Y(-.08)], [X(u) + 13, Y(-.18)]], 9, '#5bb6cc', .5); }
    for (const u of [.25, .75]) seam(g, [[X(u), Y(-.22)], [X(u), Y(-.56)]], 5);
    // złoty sznur na łokciu, jak u huzara
    for (const [col, t] of [[INK, 22], [GOLD, 12]]) { g.strokeStyle = col; g.lineWidth = t; for (const o of [-1, 0, 1]) { g.beginPath(); for (let k = 0; k <= 40; k++) { const q = k / 40; g.lineTo(X(o + .5 + (q - .5) * .95), Y(-.39 + .13 * Math.sin(q * Math.PI) ** 3)); } g.stroke(); } }
    for (let i = 0; i < 7; i++) stroke(g, [[X(i / 7), Y(-.245)], [X(i / 7 + .06), Y(-.262)], [X(i / 7 + .13), Y(-.25)]], 17, INK, .6);
  }),
  cuff: () => cloth(1024, 512, -.56, -.3, ({ g, w, X, Y }) => { vine(g, 0, w + 80, () => Y(-.452), 37, 9); for (let i = 0; i < 8; i++) star(g, X((i + .5) / 8), Y(-.418), 22, PALE); }),
  sash: () => cloth(512, 1024, .6, 1.12, ({ g, w, h, Y }) => { // rzutowana od przodu, x = 0..0.35 m
    for (let i = 0; i < 9; i++) stroke(g, [[i / 8 * w, Y(1.12)], [i / 8 * w + 18, Y(.85)], [i / 8 * w - 8, Y(.62)]], 15, INK, .38);
    for (const y of [.71, .735, .84, .865]) { g.strokeStyle = GOLD; g.lineWidth = 7; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(w, Y(y)); g.stroke(); }
    for (let i = 0; i < 12; i++) for (const y of [.772, .902]) star(g, (i + .5) / 12 * w, Y(y), 22, PALE);
  }),
};

/** Która część stroju dostaje który rysunek: [grupa, materiał] → wzór. */
const USE = {
  body_coat: 'coat', tails_coat: 'coat', cape_lining: 'cape', tails_lining: 'satin', body_black: 'vest', bootL_black: 'legs', bootR_black: 'legs',
  shinL_leather: 'boots', shinR_leather: 'boots', armL_coat: 'sleeve', armR_coat: 'sleeve', foreL_coat: 'sleeve', foreR_coat: 'sleeve', foreL_lining: 'cuff', foreR_lining: 'cuff', tails_sash: 'sash',
};
/** Wysokość i środek osi części względem jej punktu obrotu (te same liczby co PIVOT w modele/mag.py). */
const AXIS = { tails: [0, 1.10, 0], cape: [0, 1.46, 0], foreL: [-.035, -.27, .035], foreR: [.035, -.27, .035] };
const made = {};

/** Zwraca materiał z rysunkiem dla danej części albo zwykły, jeśli ta część go nie ma. */
export function dressed(key, name, geometry, plain, make) {
  const kind = USE[`${key}_${name}`];
  if (!kind) return plain;
  const p = geometry.attributes.position, rest = new Float32Array(p.count * 3), [ox, oy, oz] = AXIS[key] || [0, 0, 0], arm = key.startsWith('arm') || key.startsWith('fore');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + oy;
    // rękaw jest zgięty, więc oś wzoru idzie za łokciem
    const bend = arm ? Math.max(0, 1 - Math.abs(y + .27) / .27) : 0, s = key.endsWith('L') ? -1 : 1;
    rest[i * 3] = p.getX(i) + ox - bend * .035 * s; rest[i * 3 + 1] = y; rest[i * 3 + 2] = p.getZ(i) + oz - bend * .035 + (arm ? Math.max(0, -y - .27) / .23 * .045 : 0);
  }
  geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
  if (made[kind]) return made[kind];
  return made[kind] = painted(make(), PATTERNS[kind](), kind === 'sash' ? 'vRest.x / .35' : ROUND, kind === 'sash' ? 'stroj-przod' : 'stroj');
}

/** Wzór owinięty dookoła osi y: kąt i wysokość w spoczynku (atrybut aRest). */
export const ROUND = 'atan(vRest.x, vRest.z) / 6.28318 + .5';
/** Nakłada rysunek z cloth() na materiał; across mówi, skąd wziąć współrzędną w poprzek. */
export function painted(m, { t, lo, hi }, across, key) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.tDraw = { value: t }; s.uniforms.uSpan = { value: new THREE.Vector2(lo, hi) };
    s.vertexShader = `attribute vec3 aRest; varying vec3 vRest;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRest = aRest;')}`;
    s.fragmentShader = `uniform sampler2D tDraw; uniform vec2 uSpan; varying vec3 vRest;\n${s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 dUv = vec2(${across}, (vRest.y - uSpan.x) / (uSpan.y - uSpan.x));
      vec2 gx = dFdx(dUv), gy = dFdy(dUv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5); // bez szwu z przodu
      vec4 drawn = textureGrad(tDraw, dUv, gx, gy);
      diffuseColor.rgb = mix(diffuseColor.rgb, drawn.rgb, drawn.a);`)}`;
  };
  m.customProgramCacheKey = () => key; return m;
}
