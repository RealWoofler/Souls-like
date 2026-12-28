import * as THREE from 'three';

/**
 * Gesty maga walczącego zaklęciami: ładowanie, strzał i własny ruch dla każdego zaklęcia.
 * Poza: r = prawa ręka z kosturem [bark w przód, bark w bok, łokieć, kostur w przód (0 pionowo, -1,57 poziomo przed sobą), kostur w poprzek],
 * l = lewa [przód, bok, łokieć], tw = skręt tułowia względem celowania, bend = pochylenie, g = nogi [[udo, kolano] lewej, prawej].
 * Gest to pozy kluczowe w czasie; między nimi ciało rusza łańcuchem: nogi i tułów pierwsze, ręka potem, kostur na końcu.
 */
const { clamp, smoothstep: sm } = THREE.MathUtils;
const LEG = {
  wykrok: [[.55, .62], [-.38, .32]], szeroko: [[.4, .62], [-.34, .55]], wypad: [[.92, .85], [-.62, .16]], tyl: [[-.22, .42], [.52, .78]],
  przysiad: [[.8, 1.4], [.12, 1.3]], prosto: [[.24, .3], [-.12, .22]], kleka: [[1.25, 1.9], [-.3, 1.55]],
};
const Q = (r, l, tw, bend, g = 'wykrok') => ({ r, l, tw, bend, g: LEG[g] });

// ładowanie strzału: od początku do pełnego naciągnięcia (lewa dłoń celuje, kostur odciągnięty za głowę)
export const CHARGE0 = Q([.55, .45, 1.45, .05, 0], [1.0, -.15, .5], -.35, .05);
export const CHARGE1 = Q([.25, .62, 2.05, .4, .12], [1.4, -.05, .12], -.4, .1, 'szeroko');
const HIT = Q([1.5, .2, .14, -1.35, .2], [-.4, -.55, .6], .5, .18, 'wykrok'), FOLLOW = Q([1.25, .24, .38, -1.0, .14], [-.1, -.4, .85], .25, .1);

export const GESTY = {
  // strzały
  lekki: [[0, CHARGE0], [.06, Q([1.35, .22, .25, -1.2, .18], [-.2, -.45, .7], .3, .1)], [.2, FOLLOW]],
  strzal: [[0, CHARGE1], [.07, HIT], [.32, FOLLOW]],
  mocny: [[0, CHARGE1], [.06, Q([1.6, .2, .1, -1.45, .24], [-.6, -.7, .5], .75, .28, 'wykrok')], [.4, FOLLOW]],
  // Rozdarte niebo: oba ramiona w niebo, kostur pionowo, potem kostur spada w stronę bossa jak piorun
  chain: [[0, Q([2.9, .22, .25, .1, 0], [2.7, -.3, .3], 0, -.28, 'prosto')], [.22, Q([3.0, .5, .15, .15, .16], [2.85, -.35, .2], 0, -.32, 'prosto')], [.32, Q([1.55, .2, .12, -1.35, .2], [-.45, -.6, .55], .35, .25, 'wykrok')], [.6, FOLLOW]],
  // Zaćmienie: przysiad z dłońmi nisko, jakby podnosił coś spod ziemi, potem obie ręce w górę i szeroko, razem ze wschodzącym słońcem
  hole: [[0, Q([.5, .35, .8, -.3, .4], [.5, -.35, .8], 0, .34, 'przysiad')], [.14, Q([.45, .4, .8, -.3, .4], [.45, -.4, .8], 0, .4, 'przysiad')], [.4, Q([2.65, .45, .3, .35, 0], [2.6, -.65, .3], 0, -.28, 'szeroko')], [.8, Q([2.3, .72, .4, .16, -.12], [2.15, -1.05, .3], 0, -.12, 'szeroko')]],
  // Upadłe słońce: kostur nad głową oburącz, odchylenie w tył, a potem zamach całym ciałem w dół
  meteor: [[0, Q([3.0, .2, .65, .65, 0], [2.85, -.2, .65], 0, -.35, 'szeroko')], [.32, Q([3.05, .2, .6, .8, 0], [2.95, -.2, .6], 0, -.42, 'szeroko')], [.44, Q([1.5, .26, .2, -1.5, .24], [1.15, -.2, .45], .1, .4, 'wykrok')], [.8, FOLLOW]],
  // Cięcie Ciszy: szerokie cięcie kosturem w poprzek, od lewej do prawej, z obrotem tułowia
  cut: [[0, Q([1.15, .9, .6, -1.5, -1.05], [.85, -.3, 1.25], -1.05, .1, 'szeroko')], [.14, Q([1.3, -.35, .3, -1.5, 1.05], [-.35, -.85, .5], 1.05, .16, 'wykrok')], [.45, Q([1.1, -.3, .45, -1.3, .9], [-.2, -.7, .7], .8, .1)]],
  // Włócznie z kości: kostur w górę, przysiad i uderzenie piętą kostura w ziemię, lewa ręka odchylona
  spears: [[0, Q([1.9, .1, .5, .25, 0], [1.4, -.6, .35], -.2, -.1, 'prosto')], [.14, Q([2.1, .1, .4, .3, 0], [1.6, -.7, .3], -.2, -.15, 'prosto')], [.24, Q([.75, .05, .5, .05, 0], [-.25, -1.05, .35], .1, .5, 'przysiad')], [.55, Q([.6, .1, .6, -.05, 0], [-.1, -.8, .5], .05, .32, 'szeroko')]],
  // Sobowtór: lewa dłoń przy ogniu na karku, krok w tył, a potem zamaszyste odsłonięcie, z którego wychodzi cień
  shade: [[0, Q([.35, .35, .7, -.3, 0], [1.9, -.05, 2.35], .25, .12, 'tyl')], [.24, Q([.35, .35, .7, -.3, 0], [2.0, -.05, 2.4], .3, .16, 'tyl')], [.34, Q([.9, .5, .5, -.6, 0], [1.25, -1.0, .2], -.45, -.05, 'szeroko')], [.65, Q([.6, .3, .6, -.4, 0], [.7, -.8, .4], -.2, 0)]],
  // Odbicie kosturem: szarpnięcie do piersi, potem kostur w poprzek wysoko przed sobą, lewa dłoń zaparta o drzewce, ciężar na przedniej nodze
  garda: [[0, Q([.75, .1, 1.5, -.2, .9], [.85, .1, 1.6], -.12, .04, 'szeroko')], [.05, Q([1.3, -.22, .72, -.14, 1.38], [1.35, .32, .88], -.24, .15)], [.26, Q([1.36, -.24, .66, -.1, 1.42], [1.4, .34, .82], -.28, .18)], [.42, Q([.65, .12, .8, -.3, .35], [.45, -.12, .62], -.1, .05, 'szeroko')]],
  // udane odbicie kosturem: drzewce zbija cios w bok szerokim zamachem, lewa dłoń pcha otwarta w stronę bossa, krok w tył
  odbite: [[0, Q([1.36, -.24, .66, -.1, 1.42], [1.4, .34, .82], -.28, .18)], [.07, Q([1.5, .85, .22, -1.42, .22], [1.55, -.12, .1], .6, .24, 'tyl')], [.24, Q([1.38, .9, .32, -1.32, .34], [1.4, -.2, .2], .52, .18, 'tyl')], [.55, Q([.8, .62, .9, -.5, .16], [.6, -.22, .7], .12, .07, 'szeroko')]],
  // Odbicie ostrzem: ostrze oburącz skośnie przed twarzą (sztych w górę i w lewo), bokiem do ciosu
  gardaO: [[0, { ...Q([.6, .3, 1.5, -.9, .4], [.9, -.2, 1.4], -.3, .08, 'szeroko'), grip: 1 }], [.05, { ...Q([1.55, -.18, .95, -.5, 1.05], [1.45, .3, 1.05], -.55, .16), grip: 1 }], [.26, { ...Q([1.6, -.2, .9, -.45, 1.1], [1.5, .32, 1.0], -.6, .18), grip: 1 }], [.42, { ...Q([.55, .22, .9, -2.0, -.5], [.35, -.2, .9], -.2, .05, 'prosto'), grip: 0 }]],
  // udane odbicie ostrzem: zbicie w bok jedną ręką, potem ostrze cofnięte przy biodrze, gotowe do kontry (LPM)
  odbiteO: [[0, { ...Q([1.6, -.2, .9, -.45, 1.1], [1.5, .32, 1.0], -.6, .18), grip: 1 }], [.06, { ...Q([1.2, .55, .3, -1.45, -.8], [-.35, -.85, .5], .85, .24, 'tyl'), grip: 0 }], [.2, { ...Q([.05, .4, 1.75, -1.5, 0], [1.0, -.3, 1.25], -.65, .12, 'szeroko'), grip: 1 }], [.6, { ...Q([.05, .4, 1.75, -1.5, 0], [1.0, -.3, 1.25], -.6, .1, 'szeroko'), grip: 1 }]],
  // Krwawy pakt: pięść do piersi, pochylenie, potem wyprost i kostur w górę
  pact: [[0, Q([.4, .5, .8, -.3, .05], [.95, .25, 2.25], .15, .28, 'szeroko')], [.3, Q([.4, .5, .8, -.3, .05], [1.0, .3, 2.35], .2, .34, 'szeroko')], [.42, Q([2.5, .55, .3, -.1, -.02], [.55, -.35, 1.4], 0, -.18, 'prosto')], [.75, Q([2.2, .28, .35, -.15, -.08], [.4, -.3, 1.2], 0, -.08)]],
};

/** Poza między a i b łańcuchem jak bicz: nogi i tułów pierwsze, lewa ręka i bark, łokieć, a kostur ostatni z lekkim przelotem. */
export function chain(a, b, k) {
  const c = (x) => clamp(x, 0, 1), e = (x) => x * x * (3 - 2 * x), over = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2, L = (x, y, q) => x + (y - x) * q;
  const kl = e(c(k * 1.7)), kt = e(c(k * 1.4)), ks = e(c(k * 1.15 - .05)), ke = e(c(k * 1.1 - .1)), kb = over(c(k * 1.2 - .2));
  return { r: [L(a.r[0], b.r[0], ks), L(a.r[1], b.r[1], ks), L(a.r[2], b.r[2], ke), L(a.r[3], b.r[3], kb), L(a.r[4], b.r[4], kb)], l: a.l.map((v, i) => L(v, b.l[i], kt)),
    tw: L(a.tw, b.tw, kt), bend: L(a.bend, b.bend, kt), g: [a.g[0].map((v, i) => L(v, b.g[0][i], kl)), a.g[1].map((v, i) => L(v, b.g[1][i], kl))] };
}
/** Prosta mieszanka dwóch póz (bez łańcucha). */
export function mix(a, b, k) {
  const m = (x, y) => x.map((v, i) => v + (y[i] - v) * k);
  return { r: m(a.r, b.r), l: m(a.l, b.l), tw: a.tw + (b.tw - a.tw) * k, bend: a.bend + (b.bend - a.bend) * k, g: [m(a.g[0], b.g[0]), m(a.g[1], b.g[1])] };
}

/** Poza gestu w chwili g.t (w sekundach) i jego waga: wchodzi płynnie w 0,08 s, po ostatniej pozie trzyma się chwilę i gaśnie w 0,25 s. null: gest skończony. */
export function gestPose(g) {
  const keys = GESTY[g.name]; if (!keys) return null;
  const t = g.t, end = keys.at(-1)[0], w = sm(t, 0, .08) * (1 - sm(t, end + .05, end + .3));
  if (t > end + .3) return null;
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, a] = keys[i], next = keys[i + 1], pose = next ? chain(a, next[1], sm((t - t0) / (next[0] - t0), 0, 1)) : a;
  const gr = next ? (a.grip ?? 1) + ((next[1].grip ?? 1) - (a.grip ?? 1)) * sm((t - t0) / (next[0] - t0), 0, 1) : a.grip ?? 1; // chwyt oburącz (gesty ostrza), 1 gdy nie podany
  return { ...pose, w, grip: gr, k: next && next[0] - t0 < .15 ? 60 : 34 };
}
