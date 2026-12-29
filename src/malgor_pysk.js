/**
 * Układ ruchu ataków pyskiem, Gardy, kradzieży i kradzionych zaklęć Malgora (etap 2). Tylko to, co widać.
 * boss.js mówi przez gra(n, faza, T), co się teraz dzieje i ile potrwa; akt.s to czas od początku fazy.
 * Zasada: pysk nabiera, napina się i wypuszcza, a odrzut idzie przez łeb, łapy i kolce (sprężyny w malgor_ruch.js).
 * Wszystko jest ciągłą funkcją czasu, żeby nic nie skakało między klatkami.
 */
import * as THREE from 'three';
import { MASA, masaLapa, masaLeb } from './malgor_masa.js?v=87786119';
const { clamp, lerp } = THREE.MathUtils, PI = Math.PI;
const sm = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), bell = (t, a, b, c) => sm(t, a, b) * (1 - sm(t, b, c));
/** Powtarzany wyrzut: tuż po strzale 1 opada do 0, a przed następnym znów rośnie. Na końcu i na początku ma tę samą wartość. */
const nabor = (s, T, od = .35) => 1 - sm(s, 0, .1) + sm(s, Math.min(od, T * .5), T - .06);

/** Co robi łeb. o: pochylenie, przechył, wysokość, wypad do przodu, skręt, żuchwa, zmrużenie, zjeżenie kolców; f i z to sztywność sprężyny. */
export function pyskLeb(r, akt, o) {
  const { b } = r, { faza, s, T } = akt, tau = T - s, D = (d) => { for (const k in d) o[k] += d[k]; }, zuchwa = (x, k = 1) => { o.jaw = lerp(o.jaw, x, k); };
  const zamach = (k, F = 1, R = 0) => D({ pitch: -.26 * k * F, y: .6 * k, push: -k * F, yaw: -.22 * k * R, roll: .15 * k * R }), bije = (k, F = 1, R = 0) => D({ pitch: .30 * k * F, y: -.85 * k, push: k * F, yaw: .24 * k * R, roll: -.20 * k * R });
  o.f = 1.8; o.z = .7; o.jez = .6; o.sq = .4;
  if (faza === 'gasnie') { const k = bell(s, 0, .18, .7); D({ pitch: .09 * k, y: -.25 * k }); zuchwa(.03, .8); o.sq = .25; o.jez = .2; return; }
  if (MASA.has(akt.n)) return masaLeb(r, akt, o, { D, zuchwa, bije, tau });
  // w kradzionym zaklęciu i przy haku łeb schodzi pyskiem do miejsca, z którego wylatuje pocisk
  if (faza === 'ryk' && akt.n === 'rain') { const k = sm(s, 0, .2); D({ pitch: -.30 * k, y: -.9 * k, push: -.5 * k }); zuchwa(.64, k); o.jez = 1; o.f = 2.4; o.sq = .6; return; } // przysiada do skoku i patrzy w górę
  if (faza === 'ryk') { const k = sm(s, 0, .22) * (akt.n === 'cast' ? 1 - 1.5 * sm(s, .2, T) : 1); D({ pitch: -.34 * k, y: .35 * k, push: -.3 * k }); zuchwa(.64, k); o.jez = 1; o.f = 2.4; return; }
  if (akt.n === 'spiral') {
    if (faza === 'bierze') { const k = sm(s, 0, T - .14); D({ pitch: .36 * k, y: -1.1 * k, push: -.7 * k }); zuchwa(lerp(.46, .06, sm(s, T * .35, T - .1))); o.sq = .4 + .5 * k; o.jez = .3 + .7 * k; } // zwija się w kłębek i zaciska pysk
    else if (faza === 'wir') { const w = 1 - sm(s, T - .3, T), k = sm(s, 0, .2), q = r.kier.x, z = bell(s - (akt.zwrot ?? -9), 0, .14, .6); D({ pitch: (-.20 + .05 * Math.sin(s * 5)) * k * w + .24 * z, y: .5 * k * w - .5 * z, roll: .24 * q * w, yaw: .16 * q * w }); zuchwa(.60 - .3 * z, w); o.f = 2.1; o.jez = 1; o.sq = .3 + .4 * z; }
    else { const p = bell(s, 0, .1, .42), g = nabor(s, T); bije(.95 * p); zamach(.9 * g); zuchwa(lerp(.12, .64, p)); o.f = 2.6; o.z = .8; o.jez = .5 + .5 * g; o.sq = .3 + .4 * g; }
  } else if (akt.n === 'laser') {
    if (faza === 'bierze') { const a = bell(s, 0, .36, .8), k = sm(s, .5, 1.1); D({ pitch: -.32 * a + .07 * k, y: .5 * a - 1.0 * k, push: -.8 * a - .3 * k }); zuchwa(lerp(.10, .64, k)); o.jez = .4 + .6 * k; o.sq = .4 + .4 * k; }
    else { const w = 1 - sm(s, T - .3, T), q = r.kier.x, h = Math.sin(s * 3.1); D({ pitch: (.07 + .025 * h) * w, y: (-1.0 + .10 * h) * w, push: (-.55 - .15 * h) * w, roll: -.16 * q * w, yaw: -.10 * q * w }); zuchwa(.64, w); o.f = 2; o.jez = 1; o.sq = .8 * w; } // zapiera się przeciw własnemu promieniowi
  } else if (akt.n === 'breath') {
    if (faza === 'wdech') { const a = sm(s, 0, .35), c = -Math.cos(s * PI * 2 * 1.15) * a, e = sm(tau, 0, .16); D({ pitch: .05 * a - .13 * c * e, y: -.35 * a + .30 * c * e, push: .3 * a + .75 * c * e }); zuchwa(lerp(.06, .54 + .12 * c, e)); o.f = 2.2; o.jez = .5 + .5 * c; o.sq = .55; } // miech: łeb unosi się i opada, a przed wybuchem pysk się zatrzaskuje
    else if (faza === 'nadyma') { const k = sm(s, 0, Math.max(.3, T - .3)), u = 1 - sm(tau, .04, .17); D({ pitch: -.36 * k, y: 1.0 * k, push: -k }); bije(1.9 * u); zuchwa(lerp(.30, .03, k)); o.f = lerp(1.7, 2.7, u); o.sq = .4 + .5 * k; o.jez = .3 + .7 * k; }
    else if (faza === 'wybuch') { bije(.85); zuchwa(.05); o.f = 2.6; o.jez = 1; }
    else { const k = bell(s, 0, .1, .5); D({ pitch: .16 * k, push: 1.1 * k, y: -.3 * k }); zuchwa(.64 * (1 - sm(s, .15, .5))); o.f = 2.6; o.jez = 1; }
  } else if (akt.n === 'walls') {
    const d = wrap(akt.kier - b.angle), p = bell(s, 0, .16, .75), g = nabor(s, T, T - .55); bije(1.15 * p, Math.cos(d), Math.sin(d)); D({ pitch: -.20 * g, y: .4 * g }); zuchwa(lerp(.22, .64, Math.max(p, g * .5))); o.f = 2.4; o.jez = .5 + .5 * p; // rykiem i całym łbem popycha ścianę tam, dokąd leci
  } else if (akt.n === 'rain') {
    if (faza === 'skok') { const k = bell(s, 0, .12, .34), l = sm(s, .25, .6) * (1 - sm(s, .95, 1.08)), d = sm(s, 1.05, 1.15); D({ y: -1.2 * k, pitch: .18 * k - .22 * l + .30 * d }); zuchwa(lerp(.30, .10, l)); o.f = 2.6; o.jez = 1; o.sq = .7; }
    else if (faza === 'laduje') { const p = 1 - sm(s, .06, .4), g = akt.dalej ? sm(s, .35, T - .1) : 0; bije(.9 * p); D({ pitch: .26 * g, y: -.5 * g, push: -.8 * g }); zuchwa(lerp(.25, .05, g)); o.f = 2.5; o.jez = .5 + .5 * g; o.sq = .4 + .4 * g; } // nabiera skał, broda przy piersi
    else { const p = bell(s, 0, .07, .6); D({ pitch: -.50 * p, y: .5 * p, push: .4 * p }); zuchwa(lerp(.12, .66, 1 - sm(s, .12, .5))); o.f = 3; o.z = .75; o.jez = 1; } // wypluwa je w górę jak moździerz
  } else if (akt.n === 'hookshot') {
    if (faza === 'czai') { const k = sm(s, 0, T - .24), u = sm(s, T - .2, T); D({ pitch: lerp(-.20, .16, u) * k, y: lerp(-.55, -.95, u) * k, push: lerp(-1.2, .1, u) * k }); zuchwa(.64, k); o.jez = .3 + .7 * k; o.sq = .7 * k; }
    else { const k = bell(s, 0, .1, .55), c = sm(s, .3, .7) * (1 - sm(s, T - .2, T)); D({ pitch: .24 * k + .08 * c, push: 1.4 * k + .7 * c, y: -.45 * k - .25 * c }); zuchwa(lerp(.64, .24, sm(s, .1, .5))); o.f = 2.6; o.jez = 1; o.sq = .6; }
  } else if (akt.n === 'guard') {
    const k = faza === 'zwiera' ? sm(s, .1, .5) : 1 - sm(s, T - .15, T); D({ pitch: .15 * k, y: -.35 * k, push: -.8 * k }); zuchwa(.03); o.sq = .75 * k; o.jez = .4 + .6 * k; o.f = 2;
  } else zaklecie(r, akt, o, { D, zuchwa, zamach, bije, tau });
}

/** Kradzione zaklęcia: rzuca je siłą, jak ciężarem, a nie gestem maga. */
function zaklecie(r, akt, o, { D, zuchwa, zamach, bije, tau }) {
  const { faza, s, T } = akt, R = akt.nr % 2 ? 1 : -1;
  if (faza === 'zbiera') { const k = sm(s, 0, T - .1); zamach(1.2 * k); zuchwa(.62, k); o.jez = .3 + .7 * k; }
  else if (faza === 'dziura') { // wymiotuje czarne słońce, trzyma je na uwięzi i na koniec ściąga w dół
    const p = bell(s, 0, .12, .7), c = sm(s, .6, 1.1) * (1 - sm(s, 2.7, 3.0)), g = sm(s, 2.75, 3.15) * (1 - sm(s, 3.2, 3.34)), u = bell(s, 3.2, 3.36, 3.8); bije(1.2 * p + 1.3 * u); zamach(1.1 * g); D({ pitch: .05 * c, push: (-.7 + .35 * Math.sin(s * 2.7)) * c, y: -.4 * c, roll: .05 * Math.sin(s * 2.7) * c }); zuchwa(lerp(.10, .64, Math.max(p, .25 * c, u * .5))); o.f = 2.4; o.jez = .6 + .4 * g; o.sq = .6; }
  else if (faza === 'slonce') { const p = bell(s, 0, .1, .7), h = sm(s, .3, .7) * (1 - sm(s, 2.02, 2.16)), u = bell(s, 2.02, 2.18, 2.7); D({ pitch: -.50 * p - .24 * h, y: .5 * p + .5 * h, push: .3 * p - .5 * h }); bije(1.4 * u); zuchwa(lerp(.12, .66, Math.max(p, .4 * h))); o.f = 2.7; o.jez = 1; o.sq = .5; }
  else if (faza === 'odlamek' || faza === 'plucie') { const p = bell(s, 0, .09, T); bije(.75 * p, 1, .7 * R); zuchwa(lerp(.16, .62, p)); o.f = 2.7; o.jez = 1; }
  else if (faza === 'grom') { const p = bell(s, 0, .12, T); bije(.7 * p, 1, R); zuchwa(.35 + .2 * p); o.f = 2.5; o.jez = 1; }
  else if (faza === 'klatka') { const k = sm(s, 0, .6) * (1 - sm(s, .8, 1.08)), u = sm(s, .85, 1.1); zamach(1.1 * k); bije(.9 * u); zuchwa(lerp(.55, .08, u)); o.f = 2.2; o.jez = 1; o.sq = .4 + .4 * u; }
  else if (faza === 'razi') { const k = sm(s, .15, .7) * (1 - sm(s, .8, .92)), u = bell(s, .8, .96, T + .2); zamach(k, 1, R); bije(1.1 * u, 1, R); zuchwa(lerp(.2, .6, u)); o.f = 2.6; o.jez = .6 + .4 * k; o.sq = .4 + .4 * k; }
  else if (faza === 'tnie') { let q = null; for (const c of akt.tnie) if (c.at > akt.zegar - .32 && (!q || c.at < q.at)) q = c; o.f = 2.5; o.jez = .8; o.sq = .7; zuchwa(.2); if (q) { const t = q.at - akt.zegar, W = q.big ? 1.35 : .85, S = q.big ? 0 : q.nr % 2 ? 1 : -1, k = sm(t, .06, .3), u = sm(t, -.32, -.02) * (1 - sm(t, 0, .14)); zamach(W * k, 1, S); bije(W * 1.1 * u, 1, S); zuchwa(.2 + .4 * u); } }
  else if (faza === 'czeka') { const k = sm(s, 0, .3); D({ pitch: .08 * k, push: -.4 * k }); zuchwa(.2); o.sq = .6; }
  else if (faza === 'wyrywa') { const k = bell(s, .12, .42, 1.1), c = sm(s, .7, 1.2); D({ pitch: .16 * bell(s, 0, .12, .3) - .40 * k + .04 * c, y: .8 * k + .3 * c, push: -.9 * k - .3 * c, roll: .06 * Math.sin(s * 2.2) * c }); zuchwa(lerp(.25, .6, k)); o.f = 2.3; o.jez = 1; o.sq = .6; }
  else if (faza === 'wola') { const k = sm(s, 0, .5); D({ pitch: -.26 * k, y: .3 * k, push: -.9 * k }); zuchwa(.62, k); o.jez = k; } // rozwarty pysk i łapy czekają na włócznie
  else if (faza === 'zgarnia') { const k = sm(s, .05, T); D({ pitch: .16 * k, push: 1.2 * k, y: -.3 * k }); zuchwa(.66); o.f = 2.6; o.jez = 1; }
  else if (faza === 'lyka') { const k = bell(s, 0, .08, .5); D({ pitch: -.34 * k, push: -1.5 * k, y: .3 * k }); zuchwa(.02); o.f = 3; o.jez = 1; o.sq = .9 * (1 - sm(s, .2, .5)); }
  else if (faza === 'zwija') { const k = sm(s, 0, T - .05); D({ pitch: .36 * k, y: -.6 * k, push: -.6 * k }); zuchwa(.03); o.sq = k; o.jez = k; }
  else if (faza === 'zdemaskowany') { D({ pitch: .20, y: -.7 + .16 * Math.sin(s * 4.6), roll: .05 * Math.sin(s * 2.1) }); zuchwa(.46); o.sq = .3; o.jez = 0; }
  else if (faza === 'rozrywa') { const k = sm(s, .26, T), c = sm(s, 0, .24) * (1 - k); D({ pitch: .24 * c - .42 * k, y: -.4 * c + .6 * k, push: -.8 * k }); zuchwa(lerp(.08, .66, k)); o.f = 2.2; o.jez = k; o.sq = .8; }
  else if (faza === 'krew') { const p = 1 - sm(s, .05, .4), k = sm(s, .3, T - .18), u = 1 - sm(tau, .03, .16); bije(akt.nr ? .9 * p : 1.2 * p); zamach(1.2 * k); bije(2.1 * u); zuchwa(lerp(.2, .6, Math.max(p, u))); o.f = lerp(2.1, 2.7, u); o.jez = 1; o.sq = .5; }
  else if (faza === 'tryska') { bije(.9); zuchwa(.64); o.f = 2.6; o.jez = 1; }
}

const PODPARTE = { spiral: 0, laser: { x: 8.2, z: 1.8, pitch: .32, fist: .22, size: 1.15 }, wdech: { x: 5.2, z: 5.0, pitch: .40, fist: .30, size: 1.25 }, pluje: { x: 6.1, z: 2.6, pitch: .30, fist: .22, size: 1.1 }, czai: { x: 5.6, z: 4.6, pitch: .38, fist: .30, size: 1.15 } };
const DLON = PI / 2;
/**
 * Co robi łapa sx (-1 lewa, 1 prawa). Zwraca:
 *   { stan } stoi wbita w posadzkę i przestawia się krokami; { k, x, y, z, D, ... } idzie w D sekund do miejsca względem łba i tam zostaje;
 *   { k, x, z, wal: true } spada na posadzkę; null: zwykłe stanie.
 */
export function pyskLapa(r, akt, sx) {
  const { faza, s, T, n } = akt, tau = T - s, i = sx < 0 ? 0 : 1;
  if (faza === 'gasnie') return null; if (MASA.has(n)) return masaLapa(r, akt, sx);
  if (faza === 'ryk' && n === 'rain') return { stan: PODPARTE.czai };
  if (faza === 'ryk') return n === 'cast' ? { stan: PODPARTE.pluje } : { k: 'ryk', x: 7.8, y: -.5, z: 1.4, D: .34, luk: .3, pitch: -.15, roll: -sx * 1.35, wyaw: -sx * .1, fist: .03, size: 1.45 }; // Ściany: dłonie stają po bokach jak dwie ściany
  if (n === 'spiral') {
    if (faza === 'bierze') return { k: 'bierze', x: 3.3, y: -2.2, z: 3.8, D: .5, luk: .8, pitch: .35, roll: -sx * .5, wyaw: -sx * .75, fist: .8 * sm(s, .3, T), size: 1.25 };
    if (faza === 'wir') return { k: 'wir', x: 7.3, y: .3 + .5 * Math.sin(s * 5 + i), z: sx * r.kier.x * 2.4, D: .32, luk: .3, pitch: -.22, roll: sx * .5, wyaw: sx * .55, fist: .04, size: 1.3 };
    const p = bell(s, 0, .1, .45); return { k: 'pierscien', x: 5.2 + 2.0 * p, y: -.4 - .9 * p, z: 2.0 + 1.4 * p, D: .3, luk: .4, pitch: -.75 + .55 * p, roll: sx * .3, wyaw: sx * .3, fist: .05 + .45 * nabor(s, T), size: 1.3 };
  }
  if (n === 'laser') return { stan: PODPARTE.laser };
  if (n === 'breath') {
    if (faza === 'wdech') return { stan: PODPARTE.wdech };
    if (faza === 'nadyma') { if (tau < .15) return { k: 'wal', x: 6.0, z: 2.6, wal: true, D: .14, size: 1.45 }; const k = sm(s, 0, .5); return { k: 'nadyma', x: 6.0, y: 1.2 + 1.2 * k, z: .2, D: .45, luk: .6, pitch: -.85, roll: sx * .35, fist: .9 * k, size: 1.4 }; }
    return faza === 'wybuch' && akt.wal ? { k: 'lezy', trzymaj: true, size: 1.45 } : { stan: PODPARTE.pluje };
  }
  if (n === 'walls') { const d = wrap(akt.kier - r.b.angle), p = bell(s, 0, .18, .8); return { k: 'sciana', x: 7.8 - .9 * p, dx: Math.sin(d) * 2.4 * p, y: -.5 - .6 * p, z: 1.2 + Math.cos(d) * 3.4 * p, D: .3, luk: 0, pitch: -.15, roll: -sx * 1.35, wyaw: -sx * (.1 + .35 * p), fist: .03 + .2 * nabor(s, T, T - .55), size: 1.45 }; }
  if (n === 'rain') {
    if (faza !== 'skok') return faza === 'laduje' && s < .3 ? { k: 'lezy', trzymaj: true, size: 1.4 } : { stan: PODPARTE.pluje };
    if (s < .12) return { stan: PODPARTE.pluje }; if (s < 1.08) return { k: 'leci', x: 5.0, y: -2.2, z: 1.8, D: .4, luk: .2, pitch: .15, roll: -sx * .25, fist: .55, size: 1.25 }; return { k: 'wal', x: 5.9, z: 2.8, wal: true, D: .17, size: 1.4 };
  }
  if (n === 'hookshot') return { stan: PODPARTE.czai };
  if (n === 'guard') {
    const w = { roll: -sx * DLON, wyaw: -sx * 1.32, fist: .30, size: 1.5, pitch: 0 }, y = -.35 + sx * .62;
    if (faza === 'zwiera' && s < .30) return { k: 'otwiera', x: 6.6, y: -.2, z: 3.2, D: .3, luk: .5, ...w, wyaw: -sx * .5, fist: .1 };
    if (faza === 'zwiera') return { k: 'zamyka', x: 3.0, y, z: 4.9, D: .2, luk: 0, ped: 2.2, bum: 1, ...w };
    return tau > .12 ? { k: 'garda', x: 3.0, y, z: 4.9, D: .05, luk: 0, ...w } : { k: 'rozwiera', x: 5.6, y: -.6, z: 4.0, D: .3, luk: 0, ...w, wyaw: -sx * .4 };
  }
  return czarLapa(r, akt, sx, tau);
}

function czarLapa(r, akt, sx, tau) {
  const { faza, s, T, nr } = akt, moja = nr % 2 === (sx > 0 ? 1 : 0);
  if (faza === 'zbiera') return { k: 'zbiera', x: 4.0, y: -.9, z: 4.4, D: .5, luk: .8, pitch: -.1, roll: -sx * 1.2, wyaw: -sx * .2, fist: .35, size: 1.3 };
  if (faza === 'dziura') {
    if (s < 2.7) { const c = Math.sin(s * 2.7 + sx * .9); return { k: 'ciagnie', x: 5.0, y: -.5 + .25 * c, z: 4.5 - .9 * c * sm(s, .4, .9), D: .3, luk: 0, pitch: -.15, roll: -sx * .9, wyaw: -sx * .15, fist: .8 * sm(s, .2, .6), size: 1.35 }; }
    return s < 3.24 ? { k: 'unosi', x: 5.6, y: 2.3, z: 1.2, D: .42, luk: .3, pitch: -.9, roll: sx * .3, fist: .9, size: 1.4 } : s < 3.7 ? { k: 'wal', x: 5.8, z: 3.4, wal: true, D: .16, size: 1.45 } : null;
  }
  if (faza === 'slonce') return s < 1.7 ? { k: 'miota', x: 5.9, y: 2.5, z: 1.6, D: .3, luk: 0, pitch: -1.05, roll: sx * .35, fist: .05 + .1 * Math.sin(s * 3) ** 2, size: 1.35 } : s < 2.04 ? { k: 'chwyta', x: 5.6, y: 3.0, z: 1.0, D: .28, luk: 0, pitch: -1.05, roll: sx * .3, fist: .95, size: 1.4 } : { k: 'wal', x: 5.9, z: 3.2, wal: true, D: .16, size: 1.45 };
  if (faza === 'odlamek' || faza === 'plucie' || faza === 'czeka') return { stan: PODPARTE.pluje };
  if (faza === 'grom') { const p = bell(s, .0, .13, T + .1); return moja ? { k: 'grom' + nr, x: 5.4, y: 1.6 - 2.6 * p, z: 2.6 + 2.2 * p, D: .12, luk: 0, pitch: -.8 + 1.1 * p, fist: .05 + .5 * p, size: 1.35 } : { k: 'dol' + nr, x: 6.2, y: -2.3, z: 2.6, D: .34, luk: 0, pitch: .05, fist: .15, size: 1.3 }; }
  if (faza === 'klatka') { const u = sm(s, .8, 1.1); return { k: 'klatka', x: 7.4 - 3.4 * u, y: 1.2 - 1.4 * u, z: 2.2 + 2.4 * u, D: .45, luk: .3, pitch: -.5 * (1 - u), roll: -sx * .9, wyaw: sx * .3 * (1 - u) - sx * .3 * u, fist: .05 + .85 * u, size: 1.35 }; }
  if (faza === 'razi') { if (!moja) return { k: 'trzyma' + nr, x: 4.9, y: -.6, z: 3.9, D: .45, luk: .2, pitch: -.1, roll: -sx * .8, fist: .8, size: 1.3 }; const u = sm(s, .80, .95); return { k: 'szarpie' + nr, x: 5.9 - 1.5 * u, y: 2.1 - 3.6 * u, z: .4 + 4.6 * u, D: .45, luk: .2, pitch: -1.0 + 1.2 * u, roll: sx * .3 * (1 - u), fist: .05 + .85 * sm(s, .5, .8), size: 1.4 }; }
  if (faza === 'tnie') { // jedna łapa na jedno cięcie, przy krzyżu obie naraz
    let q = null; for (const c of akt.tnie) if ((c.big || (c.nr % 2 === (sx > 0 ? 1 : 0))) && c.at > akt.zegar - .28 && (!q || c.at < q.at)) q = c;
    const w = { fist: .02, size: 1.45 }; if (!q) return { k: 'czeka', x: 6.0, y: -.4, z: 2.4, D: .4, luk: .2, pitch: -.3, roll: sx * .2, ...w };
    const t = q.at - akt.zegar; return t > .13 ? { k: 'wznosi' + q.nr, x: 5.7, y: 2.6, z: .2, D: .45, luk: .2, pitch: -1.05, roll: sx * .45, ...w } : { k: 'tnie' + q.nr, x: 3.6, y: -2.6, z: 5.2, D: .16, luk: 0, ped: 1.5, pitch: .35, roll: -sx * .5, wyaw: -sx * .35, ...w };
  }
  if (faza === 'wyrywa') return s < .14 ? { stan: PODPARTE.czai } : sx < 0 ? { k: 'wbita', x: 5.4, z: 4.2, wal: true, D: .16, size: 1.4 } : { k: 'wyrywa', x: 5.4, y: 2.6 + .3 * Math.sin(s * 2.2), z: 2.6, D: .34, luk: .3, pitch: -.9, roll: .35, fist: .85, size: 1.5 };
  if (faza === 'wola') return { k: 'wola', x: 7.2, y: .5, z: 2.6, D: .6, luk: .3, pitch: -.35, roll: -sx * .7, wyaw: sx * .35, fist: .03, size: 1.35 };
  if (faza === 'zgarnia') return { k: 'zgarnia', x: 4.4, y: -1.0, z: 4.6, D: .40, luk: 0, pitch: 0, roll: -sx * 1.2, wyaw: -sx * .4, fist: .5, size: 1.35 };
  if (faza === 'zwija') return { k: 'zwija', x: 3.0, y: -.3 + sx * .5, z: 4.4, D: .4, luk: .3, roll: -sx * DLON, wyaw: -sx * 1.2, fist: .3, size: 1.4, pitch: 0 };
  if (faza === 'zdemaskowany') return { stan: PODPARTE.pluje };
  if (faza === 'rozrywa') { const k = sm(s, .28, T); return { k: 'rozrywa', x: 2.9 + 4.0 * k, y: -1.9 + 2.0 * k, z: 3.9 - .6 * k, D: .24, luk: .3, pitch: -.1 - .4 * k, roll: -sx * (1.3 - .9 * k), wyaw: -sx * (.9 - 1.3 * k), fist: .85 - .8 * sm(s, .6, T), size: 1.3 }; }
  if (faza === 'krew') { const p = 1 - sm(s, 0, .3), u = 1 - sm(tau, .02, .16); return { k: 'krew', x: 6.0 + 1.2 * u + .8 * p, y: 2.0 - 2.2 * u - 1.6 * p, z: .8 + 2.0 * u, D: .3, luk: 0, pitch: -.95 + .7 * u, roll: sx * .35, fist: .9 * (1 - u) * (1 - p), size: 1.4 }; }
  if (faza === 'tryska') return { k: 'tryska', x: 7.2, y: -.2, z: 2.8, D: .1, luk: 0, pitch: -.25, roll: sx * .35, fist: .03, size: 1.4 };
  return null;
}
