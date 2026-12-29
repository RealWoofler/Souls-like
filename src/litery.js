/**
 * Własne litery interfejsu: kanciaste klocki odbite farbą, bez pobierania czcionki. Rysują się raz, trafiają do pamięci
 * jako maska (kolor nadaje styl) i służą tylko dużym napisom; drobny tekst zostaje zwykłą czcionką.
 */
const lerp = (a, b, t) => a + (b - a) * t;
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Kreski liter: szerokość i łamane, y od 0 (góra) do 1 (dół). Kanciaste, jak wycięte nożem. */
const L = {
  A: [.7, [[0, 1], [.33, 0], [.7, 1]], [[.13, .64], [.57, .64]]], B: [.6, [[0, 0], [0, 1]], [[0, 0], [.42, .04], [.5, .22], [.38, .45], [0, .47]], [[.38, .45], [.6, .62], [.55, .9], [.38, 1], [0, 1]]],
  C: [.6, [[.6, .2], [.42, 0], [.15, .04], [0, .3], [0, .72], [.17, .97], [.44, 1], [.6, .8]]], D: [.62, [[0, 0], [0, 1]], [[0, 0], [.36, .03], [.62, .3], [.62, .7], [.36, .98], [0, 1]]],
  E: [.5, [[0, 0], [0, 1]], [[0, 0], [.5, 0]], [[0, .48], [.38, .48]], [[0, 1], [.5, 1]]], F: [.5, [[0, 0], [0, 1]], [[0, 0], [.5, 0]], [[0, .48], [.38, .48]]],
  G: [.64, [[.6, .2], [.42, 0], [.15, .04], [0, .3], [0, .72], [.17, .97], [.44, 1], [.63, .82], [.63, .55], [.36, .55]]], H: [.6, [[0, 0], [0, 1]], [[.6, 0], [.6, 1]], [[0, .5], [.6, .47]]], I: [.16, [[.08, 0], [.08, 1]]],
  J: [.42, [[.42, 0], [.42, .78], [.27, 1], [.08, .97], [0, .8]]], K: [.6, [[0, 0], [0, 1]], [[.56, 0], [.04, .55]], [[.2, .4], [.6, 1]]], L: [.48, [[0, 0], [0, 1], [.48, 1]]], M: [.8, [[0, 1], [.06, 0], [.4, .7], [.74, 0], [.8, 1]]],
  N: [.62, [[0, 1], [0, 0], [.62, 1], [.62, 0]]], O: [.66, [[.18, .03], [0, .3], [0, .72], [.18, .98], [.47, .98], [.66, .7], [.66, .28], [.47, .02], [.18, .03]]], P: [.56, [[0, 0], [0, 1]], [[0, 0], [.42, .03], [.56, .25], [.42, .5], [0, .54]]],
  Q: [.66, [[.18, .03], [0, .3], [0, .72], [.18, .98], [.47, .98], [.66, .7], [.66, .28], [.47, .02], [.18, .03]], [[.38, .7], [.7, 1.08]]], R: [.6, [[0, 0], [0, 1]], [[0, 0], [.42, .03], [.54, .24], [.4, .48], [0, .52]], [[.24, .5], [.6, 1]]],
  S: [.54, [[.52, .16], [.36, 0], [.12, .03], [0, .22], [.12, .42], [.42, .56], [.54, .76], [.4, .98], [.14, 1], [0, .84]]], T: [.6, [[0, 0], [.6, 0]], [[.3, 0], [.3, 1]]], U: [.6, [[0, 0], [0, .75], [.16, .98], [.44, .98], [.6, .75], [.6, 0]]],
  V: [.66, [[0, 0], [.33, 1], [.66, 0]]], W: [.94, [[0, 0], [.22, 1], [.47, .3], [.72, 1], [.94, 0]]], X: [.62, [[0, 0], [.62, 1]], [[.62, 0], [0, 1]]], Y: [.6, [[0, 0], [.3, .48], [.6, 0]], [[.3, .48], [.3, 1]]], Z: [.56, [[0, 0], [.56, 0], [0, 1], [.56, 1]]],
  0: [.54, [[.16, .02], [0, .3], [0, .72], [.16, .98], [.38, .98], [.54, .7], [.54, .28], [.38, .02], [.16, .02]]], 1: [.26, [[0, .2], [.22, 0], [.22, 1]]], 2: [.52, [[0, .22], [.14, .02], [.38, .02], [.5, .22], [.44, .45], [0, 1], [.52, 1]]], 3: [.5, [[0, .06], [.46, .02], [.2, .4], [.44, .5], [.5, .76], [.32, .98], [0, .92]]],
  4: [.56, [[.4, 1], [.4, 0], [0, .68], [.56, .68]]], 5: [.5, [[.46, 0], [.05, 0], [.02, .44], [.34, .42], [.5, .64], [.42, .92], [.18, 1], [0, .9]]], 6: [.52, [[.44, .02], [.12, .3], [0, .66], [.14, .97], [.38, .98], [.52, .76], [.38, .52], [.06, .58]]], 7: [.5, [[0, 0], [.5, 0], [.16, 1]]],
  8: [.52, [[.26, .46], [.06, .24], [.18, .02], [.36, .02], [.46, .24], [.26, .46], [0, .74], [.14, .98], [.4, .98], [.52, .74], [.26, .46]]], 9: [.52, [[.08, .98], [.4, .7], [.52, .34], [.38, .03], [.14, .02], [0, .24], [.14, .48], [.46, .42]]],
  '?': [.48, [[0, .2], [.14, .02], [.36, .02], [.48, .22], [.4, .42], [.24, .52], [.24, .66]], [[.24, .86], [.24, .94]]], '!': [.1, [[.05, 0], [.05, .56]], [[.05, .84], [.05, .92]]], ':': [.2, [[.1, .2], [.1, .34]], [[.1, .7], [.1, .84]]], '/': [.4, [[.4, 0], [0, 1.05]]], '.': [.06, [[.03, .92], [.03, 1]]], ',': [.08, [[.06, .9], [0, 1.14]]], '%': [.6, [[.6, 0], [0, 1]], [[.05, .1], [.18, .12], [.14, .28], [.05, .24], [.05, .1]], [[.45, .75], [.58, .76], [.55, .92], [.45, .9], [.45, .75]]], '-': [.3, [[0, .55], [.3, .55]]],
};
const Z = { Ą: ['A', [[.66, 1], [.56, 1.16], [.72, 1.24]]], Ę: ['E', [[.42, 1], [.32, 1.16], [.5, 1.24]]], Ć: ['C', [[.26, -.12], [.44, -.3]]], Ń: ['N', [[.26, -.12], [.44, -.3]]], Ó: ['O', [[.26, -.12], [.46, -.3]]], Ś: ['S', [[.2, -.12], [.38, -.3]]], Ź: ['Z', [[.22, -.12], [.4, -.3]]], Ż: ['Z', [[.26, -.24], [.29, -.12]]], Ł: ['L', [[-.14, .62], [.28, .36]]] };
for (const k in Z) L[k] = [L[Z[k][0]][0], ...L[Z[k][0]].slice(1), Z[k][1]];
const ODSTEP = .26, SPACJA = .34, gotowe = new Map();
const szer = (t, sx, ODST) => [...t].reduce((s, c) => s + (c === ' ' ? SPACJA : (L[c]?.[0] ?? .5) * sx + ODST), -ODST);
/** Kreska jako czworokąt: stojąca gruba, leżąca cienka, każdy koniec trochę inaczej ścięty. */
function kreska(g, a, b, sx, r, f, PION, POZIOM) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, v = Math.abs(dy) / l, th = lerp(POZIOM, Math.min(PION, Math.max(.12, sx * .36)), v) / 2, nx = -dy / l * th, ny = dx / l * th, ex = dx / l * th * .7, ey = dy / l * th * .7, q = (r() - .5) * .03, w = (r() - .5) * .03, ux = dx / l, uy = dy / l;
  const P = [[a[0] + nx - ex + ux * q, a[1] + ny - ey + uy * q], [b[0] + nx + ex + ux * w, b[1] + ny + ey + uy * w], [b[0] - nx + ex - ux * w, b[1] - ny + ey - uy * w], [a[0] - nx - ex - ux * q, a[1] - ny - ey - uy * q]];
  g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...f(p))); g.closePath(); g.fill();
}
/**
 * Napis jako maska: { url, w, h }, wymiary w wysokościach litery razem z miejscem na kreski nad i pod literami.
 * px: wysokość litery w pikselach obrazka, sx: szerokość liter, sucho: ile farby nie chwyciło.
 */
export function litery(tekst, { px = 88, sx = .78, sucho = .12, male = false } = {}) {
  if (male) { px = 48; sx = .84; sucho = 0; } // drobny napis: cieńsze kreski, więcej światła między literami i czysta farba, bo ziarno zjadłoby małe litery
  const ODST = male ? .3 : ODSTEP, KRZYWO = male ? .03 : .05, PION = male ? .2 : .27, POZIOM = male ? .14 : .13;
  const t = tekst.toUpperCase(), klucz = `${t}|${px}|${sx}|${male}`; if (gotowe.has(klucz)) return gotowe.get(klucz);
  const r = rng([...t].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7)), mx = .22, gora = .42, dol = .34, w = szer(t, sx, ODST) + mx * 2, h = 1 + gora + dol, c = document.createElement('canvas'); c.width = Math.ceil(w * px); c.height = Math.ceil(h * px);
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; let x = mx;
  for (const z of t) {
    if (z === ' ') { x += SPACJA; continue; } const G = L[z]; if (!G) { x += .5; continue; }
    const kat = (r() - .5) * KRZYWO, dy = (r() - .5) * KRZYWO * 1.4, sk = 1 + (r() - .5) * KRZYWO * 2.4, cx = x + G[0] * sx / 2, f = ([a, b]) => [(a + (b - .5) * kat) * px, ((b - .5) * sk + .5 + (a - cx) * kat + dy + gora) * px];
    for (const s of G.slice(1)) for (let k = 0; k < s.length - 1; k++) kreska(g, [x + s[k][0] * sx, s[k][1]], [x + s[k + 1][0] * sx, s[k + 1][1]], sx, r, f, PION, POZIOM);
    x += G[0] * sx + ODST;
  }
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data, W = c.width, pl = Array.from({ length: 9 }, () => [r() * W, r() * c.height, 20 + r() * px * 1.6, r()]);
  for (let y = 0; y < c.height; y++) { const sloj = .5 + Math.sin(y * .9 + (y >> 3)) * .4; for (let i = 0; i < W; i++) { const q = (y * W + i) * 4 + 3; if (!a[q]) continue; let s = .15; for (const p of pl) { const e = ((i - p[0]) ** 2 + (y - p[1]) ** 2) / (p[2] * p[2]); if (e < 1) s += (1 - e) * p[3]; } if (r() < sucho * s * 2 * sloj) a[q] = 60; } }
  g.putImageData(d, 0, 0); const o = { url: `url(${c.toDataURL()})`, w, h }; gotowe.set(klucz, o); return o;
}
/**
 * Zamienia tekst elementu w odbitkę: sam tekst zostaje w dokumencie (dla czytnika i starego wyglądu), a kartka.css rysuje go literami.
 * Rozmiar litery podaje w stylu zmienna --s.
 */
export function odbij(el, tekst = el.textContent, opcje) {
  if (!tekst.trim()) { el.removeAttribute('data-lit'); return; }
  const l = litery(tekst, opcje); if (el.dataset.lit === tekst) return; el.dataset.lit = tekst; el.style.setProperty('--m', l.url); el.style.setProperty('--lw', l.w.toFixed(3)); el.style.setProperty('--lh', l.h.toFixed(3));
}
/** Mały, spokojny napis: jeden kolor (ten, który ma element), a fiolet wyskakuje obok dopiero po najechaniu albo wyborze klawiaturą. */
export function drobny(el, tekst = el.textContent) { el.dataset.drobny = ''; odbij(el, tekst, { male: true }); }
/** Pilnuje napisu, który zmienia inny plik: po każdej zmianie odbija go od nowa. */
export function pilnuj(el, jak = odbij) { jak(el); new MutationObserver(() => jak(el)).observe(el, { childList: true, characterData: true, subtree: true }); }
/** Odbija napisy po jednym w wolnych chwilach menu, żeby pierwszy z nich nie zatrzymał klatki w środku walki. */
export function przygotuj(teksty) { const t = [...teksty], dalej = () => { if (!t.length) return; litery(t.shift()); setTimeout(dalej, 90); }; setTimeout(dalej, 1500); }
