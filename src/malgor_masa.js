/**
 * Układ ruchu ataków i stanów, w których pracuje cały ciężar Malgora (etap 3): Fale głodu, Szarża, ogłuszenie, zmiana fazy, zmyłki i unik.
 * Tylko to, co widać. Zapis ten sam co w malgor_pysk.js: akt = { n, faza, s, T, nr }, a łapy podają miejsce względem łba.
 * rel: łapa jedzie razem z łbem (Szarża pędzi 44 m/s, więc bez tego zostałaby w tyle); plask: ląduje otwartą dłonią, a nie pięścią.
 */
import * as THREE from 'three';
const { clamp, lerp } = THREE.MathUtils;
const sm = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, bell = (t, a, b, c) => sm(t, a, b) * (1 - sm(t, b, c));
export const MASA = new Set(['slam', 'charge', 'stagger', 'transition', 'unik']);
/** Ogłuszony dwa razy próbuje się podnieść: raz prawie, drugi raz słabiej. */
const wstaje = (s) => bell(s, 1.05, 1.7, 2.0) + .55 * bell(s, 2.3, 2.7, 2.95);

/** Co robi łeb; o i pomocnicy jak w pyskLeb. */
export function masaLeb(r, akt, o, { D, zuchwa, bije, tau }) {
  const { n, faza, s, T } = akt;
  if (faza === 'zbiera') { // przysiada, a potem cały idzie w górę; każda następna fala zbiera się mocniej
    const F = 1 + .14 * (akt.nr || 0), p = bell(s, 0, Math.min(.16, T * .3), Math.min(.42, T * .7)), k = sm(s, Math.min(.12, T * .2), T * .85); D({ y: -.7 * p + 1.0 * k * F, pitch: .16 * p - .20 * k * F, push: -.5 * k }); zuchwa(lerp(.10, n === 'stagger' ? .66 : .42, k)); o.f = 2; o.jez = .4 + .6 * k; o.sq = .6 * k; }
  else if (faza === 'spada') { bije(1.5); zuchwa(.08); o.f = 3; o.z = .8; o.jez = 1; o.sq = .8; }
  else if (faza === 'dobija') { const k = 1 - sm(s, .05, .5); bije(1.35 * k); zuchwa(lerp(.12, .5, k)); o.f = 2.4; o.z = .62; o.jez = .4 + .6 * k; o.sq = .7 * k; }
  else if (faza === 'druga') { const k = sm(s, .05, T - .16), u = 1 - sm(tau, .02, .15); D({ pitch: -.42 * k, y: 1.1 * k, push: -1.1 * k }); bije(2.3 * u); zuchwa(lerp(.2, .62, k * (1 - u))); o.f = lerp(2, 3, u); o.z = .78; o.jez = 1; o.sq = .7; } // łapy zostają w ziemi, zadziera sam łeb
  else if (faza === 'skok') { const k = bell(s, 0, .12, .34), l = sm(s, .25, .6) * (1 - sm(s, .95, 1.08)), d = sm(s, 1.05, 1.15) * (1 - sm(s, 1.3, 1.65)); D({ y: -1.2 * k, pitch: .18 * k - .22 * l + .32 * d }); bije(.8 * d); zuchwa(lerp(.30, .10, l)); o.f = 2.6; o.jez = 1; o.sq = .7; }
  else if (n === 'charge') {
    if (faza === 'celuje') { const k = sm(s, 0, .45), u = 1 - sm(tau, .02, .3); D({ pitch: .10 * k + .10 * u, y: -.95 * k - .25 * u, push: -.5 * k - .8 * u }); zuchwa(.60, k); o.f = 2; o.jez = .4 + .6 * k; o.sq = .4 + .5 * u; } // łeb nisko jak byk, ciężar cofa się nad łapy
    else if (faza === 'pedzi') { const k = 1 - .6 * sm(tau, .14, 0); D({ pitch: .04 * k, y: -.95, push: .6 }); o.f = 2.6; o.z = .8; o.jez = .1; o.sq = .7; }
    else if (faza === 'hamuje') { const k = bell(s, 0, .09, .4); D({ pitch: .16 * k - .12 * bell(s, .12, .35, .7), y: -.8 + .4 * sm(s, .2, .6), push: .8 * k }); zuchwa(lerp(.15, .5, k)); o.f = 2.4; o.z = .6; o.jez = 1; o.sq = .6; }
    else { const k = bell(s, 0, .1, .55); D({ pitch: -.34 * k, y: .5 * k - .5, push: -1.3 * k, roll: .16 * k }); zuchwa(lerp(.2, .62, k)); o.f = 2.6; o.z = .6; o.jez = 1; o.sq = .9 * k; } // odbity tarczą albo krawędzią: łeb leci do tyłu
  } else if (faza === 'pada') { // siły uchodzą, łeb kładzie się na łapach, szczęka wisi
    const k = sm(s, .02, .55), w = wstaje(s), ob = bell(s, 1.7, 2.02, 2.6); D({ pitch: -.20 * bell(s, 0, .1, .3) + .30 * k - .40 * w + .10 * ob, y: -2.1 * k + 2.0 * w - .2 * ob, push: .8 * k - .7 * w, roll: (.10 * Math.sin(s * 1.5 + .4) + .14 * ob) * k, yaw: .07 * Math.sin(s * 1.1) * k }); zuchwa(lerp(.54 + .05 * Math.sin(s * 2.4), .26, clamp(w, 0, 1)), k); o.f = lerp(1.9, 1.3, k) + .8 * ob; o.z = .62; o.jez = .5 * w; o.sq = .85 - .5 * w; }
  else if (faza === 'bol') { // miota się z bólu, a potem zwija wokół niego
    const k = sm(s, 0, .16), z = sm(s, T - .42, T - .08), a = k * (1 - z); D({ pitch: -.26 * a + .10 * Math.sin(s * 7.4) * a + .32 * z, y: .5 * a - 1.4 * z, yaw: .34 * Math.sin(s * 5.2) * a, roll: .22 * Math.sin(s * 5.2 + .9) * a, push: -.6 * z }); zuchwa(lerp(.62, .08, z)); o.f = 2.1; o.z = .66; o.jez = .5 + .5 * z; o.sq = 1; }
  else if (faza === 'wsciek') { const k = sm(s, 0, .13), g = 1 - sm(s, T - .3, T); D({ pitch: -.40 * k * g, y: 1.1 * k * g, push: 1.0 * k * g, roll: .05 * Math.sin(s * 6) * k * g }); zuchwa(.66, k * g); o.f = 2.9; o.z = .6; o.jez = 1; o.sq = .25; } // wściekłość rozrywa go na boki
  else if (n === 'unik') { const d = akt.bok; if (faza === 'szarpie') { const k = sm(s, 0, .1); D({ roll: -d * .12 * k, yaw: d * .22 * k, y: .1 * k }); zuchwa(.04); o.f = 2.8; o.sq = .8; o.jez = .3; } else { const k = bell(s, 0, .13, .5); D({ roll: d * .24 * k, y: -.55 * k, pitch: .08 * k }); zuchwa(.12 + .3 * k); o.f = 2.3; o.z = .6; o.sq = .5; o.jez = 1; } } // rzuca się bokiem, a potem ciężar go dogania
}

const STOI = { szarza: { x: 6.7, z: 3.4, pitch: .34, fist: .24, size: 1.3 } }, LEZY = { wal: true, plask: true, rel: true };
/** Co robi łapa sx; zwraca to samo co pyskLapa. */
export function masaLapa(r, akt, sx) {
  const { n, faza, s, T } = akt, tau = T - s, nr = akt.nr || 0;
  if (faza === 'zbiera') { // rozkłada łapy szeroko, płasko nad posadzką: zaraz spadnie na nie całym brzuchem
    if (nr && s < .1) return { k: 'lezy' + nr, trzymaj: true, plask: true, size: 1.45 }; const k = sm(s, T * .3, T); return { k: 'zbiera' + nr, x: 7.0 + 1.0 * k, y: -1.3 + 1.0 * k, z: 1.6, D: Math.min(.5, T * .75), luk: .3, pitch: -.12 * k, roll: sx * .22 * k, wyaw: -sx * .12, fist: .03, size: 1.5 }; }
  if (faza === 'spada' || faza === 'dobija') return { k: 'spada' + nr, x: 7.0, z: 2.4, ...LEZY, D: .14, size: 1.55 };
  if (faza === 'druga') return { k: 'spada' + nr, x: 7.0, z: 2.4, ...LEZY, D: .14, size: 1.55 };
  if (faza === 'skok') { if (s < .12) return { k: 'odbija' + nr, trzymaj: true, plask: true, size: 1.4 }; if (s < 1.08) return { k: 'leci' + nr, x: 5.0, y: -2.2, z: 1.8, D: .4, luk: .2, pitch: .15, roll: -sx * .25, fist: .55, size: 1.25, rel: true }; return { k: 'spadas' + nr, x: 6.4, z: 2.8, ...LEZY, D: .17, size: 1.5 }; }
  if (n === 'charge') {
    if (faza === 'celuje') return { stan: STOI.szarza };
    if (faza === 'pedzi' && tau > .11) return { k: 'pedzi' + nr, rel: true, x: 6.7, y: -1.0 + .25 * Math.sin(s * 17 + sx), z: -.6, D: .22, luk: 0, pitch: .10, roll: sx * .25, wyaw: sx * .15, fist: .10, size: 1.3 };
    if (faza === 'pedzi' || faza === 'hamuje') return { k: 'hamuje' + nr, x: 7.3, z: 2.6, ...LEZY, D: .13, size: 1.45 }; // wbija łapy przed siebie i jedzie na nich
    return { k: 'odrzut' + nr, rel: true, x: 7.2, y: .3, z: 2.6, D: .18, luk: .3, pitch: -.7, roll: sx * .4, fist: .05, size: 1.4 };
  }
  if (faza === 'pada') return { k: 'pada', x: 5.5, z: .6, ...LEZY, D: .42, size: 1.3 };
  if (faza === 'bol') return { k: 'sciska', rel: true, x: 3.3, y: 1.3 + sx * .35, z: 3.9, D: .24, luk: .3, pitch: 0, roll: -sx * 1.57, wyaw: -sx * 1.2, fist: .30 + .35 * sm(s, .2, T), size: 1.4 };
  if (faza === 'wsciek') return tau > .3 ? { k: 'rozrzuca', rel: true, x: 7.8, y: -1.4, z: 2.2, D: .15, luk: 0, pitch: -.45, roll: sx * .55, wyaw: sx * .4, fist: .03, size: 1.5 } : null;
  if (n === 'unik') return sx === akt.bok ? { k: 'lapie', x: 7.6, z: 2.4, ...LEZY, D: .13, size: 1.4 } : faza === 'szarpie' ? { k: 'wlecze', rel: true, x: 5.6, y: -1.9, z: 1.6, D: .2, luk: 0, pitch: .1, roll: sx * .5, fist: .15, size: 1.2 } : null;
  return null;
}
