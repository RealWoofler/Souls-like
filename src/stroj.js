import * as THREE from 'three';

/**
 * Rysunki na tkaninach postaci: hafty, szwy, fałdy i przetarcia malowane raz przy starcie (mag: sciety.js, Dyrygent: frak.js).
 * Tkaniny nie mają rozłożonej siatki, więc rysunek owija się dookoła osi części (kąt i wysokość w spoczynku).
 * Przez to wzór trzyma się materiału także wtedy, gdy materiał faluje.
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
