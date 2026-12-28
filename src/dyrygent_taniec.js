/**
 * Taniec Dyrygenta: nowy ruch Wypadów, Piruetu, Skoku, Natarcia, Presta, Wiązanki, Smyczków, Wahadła, Bębnów, Chóru, Szeregów, Fermaty, ukłonu, ogłuszenia, doskoku i gardy. Ciało prowadzą nici (dyrygent_nici.js).
 * Atak dalej liczy tor, rytm i trafienia w dyrygent.js, a tutaj powstaje tylko to, co widać: każda część ciała ma własne klucze
 * w ćwierćnutach, więc ten sam ruch pasuje do każdego tempa i każdej przerwy między ciosami. W zamachu nić podrywa nadgarstek i bark, reszta idzie za nimi, w ciosie prowadzą biodra,
 * a na samo uderzenie wszystko schodzi się w jednej chwili. Stopy stoją w świecie i lądują w policzonych miejscach.
 * Zmiana źródła ruchu (stary atak, garda, doskok, seria) gaśnie z zachowaniem prędkości, więc nie widać szwu.
 */
import * as THREE from 'three';
import { Cialo, turnOf, fromTurn } from './dyrygent_cialo.js?v=a45a8ec4';
import { grip } from './dyrygent_ruch.js?v=a45a8ec4';
import { Nici, KORONA, DLON, LOKIEC, BARK, KOLANO } from './dyrygent_nici.js?v=a45a8ec4';
export const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), S = .42, TAU = Math.PI * 2;
export const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), arr = (v) => [v.x, v.y, v.z];
const euler = ([yaw, pitch, roll]) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
/** Łokcie: domyślnie w dół, na zewnątrz i lekko w tył. */
const ER = [-.75, -.55, -.45], EL = [.75, -.55, -.45];

/**
 * Pozy w układzie modelu (+z do gracza, -x jego prawa ręka). p miednica, h miednica [obrót, pochylenie, przechył], c klatka, g głowa (względem gracza),
 * hr/hl dłonie, b batuta, er/el dokąd wychylają się łokcie.
 */
export const P = {
  garda: { p: [-.1, 7.15, 0], h: [.35, .02, 0], c: [.62, -.02, .03], g: [0, -.04, -.05], hr: [-4.6, 11.4, 4.4], b: [.28, .42, .86], hl: [5.0, 14.4, 1.6] },
  salut: { p: [0, 7.9, -.2], h: [.25, -.04, 0], c: [.45, -.16, 0], g: [0, -.10, .04], hr: [-2.6, 13.4, 3.6], b: [-.10, 1, .04], hl: [6.2, 11.4, -1.0] },
  // cięcie z góry od prawej: nić podrywa prawy nadgarstek za bark, ciało wisi za nim przechylone, wolna dłoń szeroko
  skoA: { p: [-1.1, 7.4, -.4], h: [-.60, .02, .10], c: [-1.05, -.10, .26], g: [0, -.02, .12], hr: [-6.4, 16.4, -1.6], b: [-.30, .95, -.10], hl: [7.2, 13.4, 2.0], er: [-.9, -.1, -.5] },
  skoC: { p: [-2.3, 4.7, -1.0], h: [-.85, .08, .16], c: [-1.5, .02, .42], g: [0, .06, .22], hr: [-7.4, 14.0, -2.6], b: [-.82, .52, -.35], hl: [4.4, 13.0, 4.4], er: [-.9, -.2, -.5] },
  skoL: { p: [-.2, 5.5, 1.2], h: [.35, .22, 0], c: [-.35, .24, .06], g: [0, 0, .04] },
  skoM: { c: [.35, .34, -.12], hr: [-3.4, 15.4, 4.6], b: [-.10, .72, .70], er: [-.8, -.1, -.5] },
  skoB: { p: [1.1, 4.3, 1.9], h: [.85, .24, -.12], c: [1.25, .46, -.42], g: [0, .06, -.20], hr: [4.0, 6.6, 4.8], b: [.86, -.40, .32], hl: [5.0, 14.6, -4.2], er: [-.6, -.3, .3] },
  skoF: { p: [1.35, 4.15, 2.0], h: [.92, .24, -.14], c: [1.42, .45, -.48], g: [0, .04, -.24], hr: [5.2, 6.8, 3.0], b: [.96, -.14, -.10], hl: [4.6, 15.4, -4.2], er: [-.6, -.3, .3] },
  skoS: { p: [.8, 5.6, 1.0], h: [.70, .10, -.06], c: [1.05, .14, -.22], g: [0, -.02, -.18], hr: [5.0, 9.2, 2.4], b: [.90, .34, -.05], hl: [6.0, 14.6, -1.6], er: [-.6, -.2, .4] },
  // bekhend: ręka przez pierś, plecy prawie do gracza, a potem ramiona otwierają się na całą szerokość
  bekA: { p: [1.1, 7.3, -.3], h: [.75, .02, -.10], c: [1.50, -.06, -.28], g: [0, 0, -.14], hr: [4.6, 14.2, 1.8], b: [.50, .86, -.05], hl: [6.9, 10.6, -.8], er: [-.3, .6, .8] },
  bekC: { p: [2.3, 4.7, -.9], h: [1.0, .08, -.16], c: [1.92, .06, -.42], g: [0, .08, -.22], hr: [5.8, 12.6, -.6], b: [.94, .30, -.15], hl: [6.2, 7.4, -2.2], er: [-.3, .6, .8] },
  bekL: { p: [.2, 5.4, 1.2], h: [.35, .20, 0], c: [.95, .22, -.06], g: [0, 0, -.04] },
  bekM: { c: [.20, .28, .10], hr: [-1.6, 12.6, 6.6], b: [.25, .30, .92], er: [-.7, .1, .3] },
  bekB: { p: [-1.2, 4.4, 1.7], h: [.0, .16, .14], c: [-.60, .18, .42], g: [0, .02, .20], hr: [-7.6, 9.4, 3.0], b: [-.97, -.14, .20], hl: [6.6, 14.8, -.6] },
  bekF: { p: [-1.5, 4.25, 1.8], h: [-.08, .15, .16], c: [-.86, .14, .50], g: [0, -.02, .25], hr: [-7.9, 10.4, 1.2], b: [-.97, .06, -.20], hl: [6.2, 15.6, .8] },
  bekS: { p: [-.8, 5.7, .9], h: [-.02, .04, .07], c: [-.50, -.02, .22], g: [0, -.04, .18], hr: [-7.0, 11.4, 1.4], b: [-.86, .44, .10], hl: [6.2, 13.6, 2.4] },
  // z góry: nici wyciągają obie dłonie i koronę, wisi na palcach, a potem całe ciało spada za batutą
  gorA: { p: [-.2, 8.4, -.4], h: [.15, -.08, 0], c: [.10, -.28, .10], g: [0, -.12, .06], hr: [-2.6, 18.2, -.4], b: [-.18, .96, -.26], hl: [7.0, 16.2, .6], er: [-1, .1, .1] },
  gorC: { p: [-.4, 6.2, -1.4], h: [.20, -.16, 0], c: [.05, -.56, .14], g: [0, .02, .10], hr: [-2.8, 17.0, -2.4], b: [-.30, .62, -.72], hl: [6.4, 14.4, 3.0], er: [-1, .1, .1] },
  gorL: { p: [0, 6.6, 1.2], h: [.25, .12, 0], c: [.15, -.10, .04], g: [0, 0, 0] },
  gorM: { c: [.25, .34, 0], hr: [-1.6, 16.0, 4.6], b: [-.06, .66, .75], er: [-1, .1, .1] },
  gorB: { p: [0, 3.8, 2.0], h: [.30, .36, 0], c: [.32, .90, 0], g: [0, .16, .06], hr: [-1.0, 4.8, 7.0], b: [-.10, -.36, .93], hl: [6.9, 12.8, -2.8], er: [-1, .2, -.2] },
  gorF: { p: [.1, 3.6, 2.1], h: [.33, .37, 0], c: [.38, .98, -.03], g: [0, .12, .09], hr: [-1.0, 4.2, 6.4], b: [-.18, -.38, .90], hl: [6.7, 13.8, -3.2], er: [-1, .2, -.2] },
  gorS: { p: [0, 5.5, 1.0], h: [.30, .16, 0], c: [.40, .38, 0], g: [0, .0, .12], hr: [-3.6, 7.8, 5.2], b: [-.60, .14, .80], hl: [6.4, 13.6, -.8] },
  // pchnięcie: bokiem jak szermierz, dłoń przy uchu, ostrze patrzy na gracza
  pchA: { p: [-.6, 7.1, -.6], h: [.80, .02, .06], c: [1.18, -.10, .22], g: [0, 0, .12], hr: [-5.8, 14.4, .4], b: [-.62, .56, .54], hl: [7.2, 14.0, 2.6], er: [-.8, .3, -.6] },
  pchC: { p: [-1.2, 4.4, -1.8], h: [1.0, .08, .12], c: [1.45, .0, .34], g: [0, .08, .20], hr: [-5.6, 13.0, -3.0], b: [-.36, .20, .90], hl: [4.2, 12.4, 5.4], er: [-.8, .4, -.6] },
  pchL: { p: [0, 5.0, 1.4], h: [.90, .26, 0], c: [1.25, .26, .06], g: [0, 0, .06] },
  pchM: { c: [1.15, .34, .02], hr: [-2.6, 11.6, 3.6], b: [-.12, .04, 1], er: [-.8, -.2, -.3] },
  pchB: { p: [.2, 4.0, 2.9], h: [.95, .28, 0], c: [1.18, .44, -.08], g: [0, .04, -.08], hr: [-1.0, 9.9, 10.6], b: [-.06, -.05, 1], hl: [6.0, 14.8, -4.4] },
  pchF: { p: [.2, 3.85, 3.1], h: [.98, .28, 0], c: [1.24, .46, -.10], g: [0, .03, -.10], hr: [-.9, 9.7, 11.0], b: [-.05, -.05, 1], hl: [6.0, 15.4, -4.4] },
  pchS: { p: [.1, 5.4, 1.0], h: [.80, .10, 0], c: [1.0, .12, -.10], g: [0, -.02, -.12], hr: [-4.6, 11.2, 5.0], b: [-.74, .30, .60], hl: [6.4, 13.8, -1.6] },
  // piruet: rozchwiany przysiad, wrzeciono na jednym palcu wyciągnięte za obie dłonie, a na cios ramiona i noga na całą szerokość
  pirW: { p: [-.5, 5.4, 0], h: [-.35, .06, .06], c: [-.95, .10, .16], g: [0, .04, .10], hr: [-6.2, 9.0, -2.6], b: [-.90, -.10, -.42], hl: [3.2, 11.4, 5.2] },
  pirZ: { p: [0, 9.1, 0], h: [0, -.02, 0], c: [.10, -.12, 0], g: [0, -.10, 0], hr: [-1.9, 18.2, 1.0], b: [-.12, .98, .12], hl: [2.5, 18.4, 1.0], er: [-1, .1, .1], el: [1, .1, .1] },
  pirO: { p: [.5, 6.7, 0], h: [.10, .06, .10], c: [-.15, .10, .40], g: [0, 0, .22], hr: [-6.9, 7.8, 2.0], b: [-.95, -.30, .10], hl: [6.0, 16.6, -.8] },
  // skok: nici zwisają i ciało się zapada, potem najpierw lecą w górę dłonie, a on za nimi, wyciągnięty jak struna
  skkW: { p: [0, 4.0, -.2], h: [.15, .20, 0], c: [.20, .62, 0], g: [0, .26, .05], hr: [-3.6, 5.2, 1.8], b: [-.55, -.40, .72], hl: [4.0, 5.0, 1.6] },
  skkT: { p: [0, 5.0, -.1], h: [.10, .04, 0], c: [.12, .02, .03], g: [0, -.20, 0], hr: [-2.3, 15.4, .6], b: [-.93, -.05, -.36], hl: [2.9, 15.0, .6], er: [-1, .1, .1], el: [1, .1, .1] },
  skkU: { p: [0, 8.6, 0], h: [.05, -.12, 0], c: [.10, -.24, .06], g: [0, -.24, .04], hr: [-1.9, 18.6, .2], b: [-.70, .20, -.68], hl: [2.6, 18.2, .2], er: [-1, .1, .1], el: [1, .1, .1] },
  skkD: { p: [0, 8.2, -.2], h: [.15, .20, 0], c: [.20, .36, 0], g: [0, .20, 0], hr: [-1.2, 15.6, 3.4], b: [0, -.93, .36], hl: [6.4, 17.0, -1.6], er: [-1, .2, .1] },
  skkB: { p: [0, 3.6, -.5], h: [.20, .30, 0], c: [.22, .74, 0], g: [0, .10, .05], hr: [-.8, 7.0, 4.2], b: [0, -1, .16], hl: [7.0, 12.4, -2.6], er: [-1, .2, -.1] },
  skkF: { p: [0, 3.3, -.5], h: [.22, .32, 0], c: [.25, .82, -.02], g: [0, .14, .08], hr: [-.8, 6.6, 4.2], b: [0, -1, .16], hl: [7.0, 13.4, -2.8], er: [-1, .2, -.1] },
  // hamowanie po ostatnim pchnięciu: ciężar w tył, batuta kreśli łuk do góry i wraca do gardy
  ham: { p: [.2, 5.2, -.6], h: [.90, -.10, .04], c: [1.05, -.22, .10], g: [0, 0, .08], hr: [-4.8, 10.6, 6.0], b: [-.55, .12, .83], hl: [6.0, 15.4, -2.4] },
  luk: { p: [0, 7.2, -.4], h: [.45, -.05, 0], c: [.60, -.18, .02], g: [0, -.12, -.08], hr: [-6.4, 13.6, 2.4], b: [-.58, .80, .15], hl: [5.6, 11.8, 2.8] },
  // zeskok na nowe miejsce, s = strona, w którą leci
  kucL: { p: [0, 4.6, .2], h: [.3, .20, 0], c: [.35, .34, 0], g: [0, 0, 0], hr: [-5.4, 9.0, -1.0], b: [-.80, -.10, -.55], hl: [5.0, 9.0, 1.6] },
  // Presto: nić ciska nim jak wstęgą: nogi lecą za nim w powietrzu, każde cięcie kładzie go w inną stronę, a potem nić szarpie go z powrotem
  psN: { p: [-1.4, 5.6, -1.2], h: [-.40, 0, .14], c: [-.70, -.22, .42], g: [0, .05, .25], hr: [-7.6, 12.6, -2.4], b: [-.80, .55, -.25], hl: [6.6, 16.4, 1.8] },
  psskoA: { p: [-.6, 5.4, .8], h: [-.35, .50, .30], c: [-.70, .62, .45], g: [0, -.30, .20], hr: [-7.4, 11.5, -1.0], b: [-.85, .45, -.30], hl: [5.0, 10.5, 6.0] },
  psskoB: { p: [.6, 5.6, 1.6], h: [.50, .40, -.45], c: [1.10, .55, -.75], g: [0, -.15, -.30], hr: [5.6, 6.6, 4.4], b: [.90, -.35, .25], hl: [3.0, 16.4, -3.0], er: [-.6, -.3, .3] },
  psbekA: { p: [.8, 5.4, .6], h: [.70, .45, -.30], c: [1.60, .50, -.45], g: [0, -.25, -.20], hr: [5.4, 13.0, 2.0], b: [.60, .75, -.20], hl: [6.5, 8.0, -2.0], er: [-.3, .6, .8] },
  psbekB: { p: [-.6, 5.6, 1.4], h: [-.10, .38, .45], c: [-.60, .42, .75], g: [0, -.08, .35], hr: [-7.6, 6.8, 3.2], b: [-.90, -.40, .20], hl: [3.5, 17.0, .5] },
  psgorA: { p: [0, 7.6, 0], h: [.10, -.20, 0], c: [.10, -.42, .05], g: [0, -.05, 0], hr: [-2.6, 18.0, -1.0], b: [-.20, .70, -.70], hl: [3.4, 18.0, -.6], er: [-1, .1, .1], el: [1, .1, .1] },
  psgorB: { p: [0, 6.2, 1.2], h: [.15, .85, 0], c: [.20, 1.22, 0], g: [0, -.45, 0], hr: [-1.8, 4.6, 7.6], b: [-.10, -.45, .88], hl: [6.8, 9.6, -1.0], er: [-1, .2, -.2] },
  pspchB: { p: [0, 5.0, 3.0], h: [.50, .95, 0], c: [.70, 1.12, -.10], g: [0, -.85, 0], hr: [-1.0, 7.8, 11.0], b: [-.05, -.05, 1], hl: [4.2, 7.5, -4.6] },
  psH: { p: [0, 5.6, -1.4], h: [.30, -.22, 0], c: [.40, -.50, .10], g: [0, .30, 0], hr: [-6.4, 13.6, 3.0], b: [-.55, .65, .50], hl: [6.4, 14.6, 2.6] },
  // Smyczki: on sam jest smyczkiem: lewa dłoń wysoko jak na gryfie, a batuta kreśli długie poziome pociągnięcia, raz w jedną, raz w drugą stronę
  smW: { p: [.7, 5.6, -.6], h: [.55, .06, -.10], c: [.95, .10, -.30], g: [0, .06, -.25], hr: [2.2, 8.6, 5.4], b: [-.95, .16, .26], hl: [4.8, 17.2, 1.4], er: [-.6, -.3, .4], el: [1, .1, -.2] },
  smE: { p: [-1.0, 5.0, -.4], h: [-.45, .10, .12], c: [-.95, .16, .30], g: [0, .04, .20], hr: [-8.0, 10.2, -1.0], b: [-.98, .10, .14], hl: [4.2, 16.8, 3.2], el: [1, .1, -.2] },
  smB: { p: [.6, 4.8, 2.6], h: [.75, .42, -.20], c: [1.15, .55, -.42], g: [0, -.10, -.20], hr: [-1.6, 9.0, 10.4], b: [-.10, -.06, 1], hl: [4.8, 16.2, -3.2], el: [1, .1, -.4] },
  smD: { p: [-.6, 5.2, 2.6], h: [-.30, .36, .22], c: [-.45, .48, .50], g: [0, -.10, .25], hr: [1.2, 12.0, 9.6], b: [.12, -.10, 1], hl: [7.4, 9.0, -2.0], er: [-.5, .7, .2] },
  // Wahadło: jedna dłoń na pręcie, a nić rozpina resztę ciała jak chorągiew; w dole wahnięcia kuli się nad ostrzem
  whA: { p: [-1.5, 6.9, 0], h: [-.10, -.02, .18], c: [-.20, -.12, .46], g: [0, .06, .10], hr: [-8.2, 11.6, 1.2], b: [-.92, .32, .20], hl: [2.4, 11, 0], el: [1, .2, .2] },
  whC: { p: [-1.2, 7.6, 0], h: [.10, -.08, .10], c: [.10, -.24, .24], g: [0, -.10, .04], hr: [-5.6, 17.4, .8], b: [-.42, .90, .10], hl: [2.4, 11, 0], er: [-1, .1, .1], el: [1, .2, .2] },
  whB: { p: [-.7, 4.6, .4], h: [-.05, .24, .06], c: [-.15, .48, .14], g: [0, -.10, .05], hr: [-6.6, 6.0, 4.4], b: [-.72, -.46, .52], hl: [2.4, 10, 0], el: [1, .2, .2] },
  // bęben: rozpięty w powietrzu za wszystkie kończyny, a na uderzenie obie dłonie walą w deski
  bbU: { p: [0, 8.0, 0], h: [0, -.10, 0], c: [.05, -.26, 0], g: [0, .10, 0], hr: [-6.4, 16.6, .2], b: [-.72, .68, -.12], hl: [6.4, 16.6, .2], er: [-1, .1, .1], el: [1, .1, .1] },
  bbB: { p: [0, 3.5, .2], h: [0, .40, 0], c: [.05, .82, 0], g: [0, -.05, 0], hr: [-5.4, 4.0, 4.4], b: [-.45, -.42, .79], hl: [5.4, 4.0, 4.4], er: [-1, .2, -.1], el: [1, .2, -.1] },
  // Bębny: podwieszony za barki, pięści nad głową, a potem całe barki lecą w dół: raz prawą, raz lewą, raz oburącz
  bnU: { p: [0, 7.4, 0], h: [0, -.08, 0], c: [0, -.36, 0], g: [0, .36, 0], hr: [-4.6, 17.0, -2.2], b: [-.45, .35, -.82], hl: [4.6, 17.0, -2.2], er: [-1, .3, .1], el: [1, .3, .1] },
  bnR: { p: [-.7, 3.5, .5], h: [-.15, .36, .10], c: [-.55, .76, .30], g: [0, -.10, -.10], hr: [-4.4, 2.8, 5.0], b: [-.42, -.30, .86], hl: [6.6, 13.4, -3.6], er: [-1, .3, -.2] },
  bnL: { p: [.7, 3.5, .5], h: [.15, .36, -.10], c: [.60, .76, -.30], g: [0, -.10, .10], hr: [-6.8, 14.0, -3.4], b: [-.62, .66, -.42], hl: [4.4, 2.6, 5.0], el: [1, .3, -.2] },
  bnB: { p: [0, 3.3, .3], h: [0, .46, 0], c: [.05, 1.02, 0], g: [0, -.25, 0], hr: [-3.0, 2.8, 5.4], b: [-.30, -.30, .90], hl: [3.0, 2.8, 5.4], er: [-1, .3, -.1], el: [1, .3, -.1] },
  // Chór: nabiera głosy z podłogi i unosi je szeroko nad głowę, aż sam wspina się na palce
  chL: { p: [0, 5.5, .1], h: [.10, .20, 0], c: [.10, .52, 0], g: [0, -.10, 0], hr: [-6.6, 6.2, 3.8], b: [-.78, -.10, .62], hl: [6.6, 6.2, 3.8] },
  chH: { p: [0, 8.2, 0], h: [.05, -.12, 0], c: [.05, -.40, 0], g: [0, -.24, 0], hr: [-7.4, 16.6, .4], b: [-.66, .75, .05], hl: [7.4, 16.6, .4], er: [-.6, -.8, 0], el: [.6, -.8, 0] },
  // Szeregi: wyprostowany jak na apelu, lewa dłoń za plecami; batuta pionowo w górę i cięciem do przodu na każdy krok
  szA: { p: [0, 8.4, 0], h: [0, -.04, 0], c: [-.12, -.12, 0], g: [0, -.08, 0], hr: [-2.8, 13.6, 4.2], b: [-.04, 1, .06], hl: [2.6, 7.8, -3.0], el: [1, -.1, -.6] },
  szU: { p: [0, 8.5, -.2], h: [0, -.06, 0], c: [-.35, -.24, .10], g: [0, -.08, 0], hr: [-4.0, 18.0, .2], b: [-.14, .97, -.20], hl: [2.6, 7.8, -3.0], er: [-1, .1, .1], el: [1, -.1, -.6] },
  szD: { p: [0, 7.5, .6], h: [.10, .08, 0], c: [.30, .24, -.06], g: [0, 0, 0], hr: [-2.4, 11.2, 8.6], b: [-.06, .02, 1], hl: [2.8, 7.6, -3.0], er: [-.8, -.2, -.3], el: [1, -.1, -.6] },
  szR: { p: [0, 5.6, 1.8], h: [.45, .46, -.08], c: [.65, .66, -.18], g: [0, -.45, 0], hr: [-1.6, 10.8, 10.4], b: [-.05, .06, 1], hl: [4.8, 8.4, -4.8] },
  // Fermata: rozpięty na napiętych niciach, na palcach, bez ruchu
  feA: { p: [-.2, 8.3, 0], h: [-.20, -.08, .04], c: [-.45, -.26, .12], g: [0, -.06, .10], hr: [-5.6, 17.4, 1.0], b: [-.34, .92, -.18], hl: [7.4, 14.0, 3.0], er: [-1, .1, .1] },
  feB: { p: [-.3, 8.5, -.3], h: [-.28, -.12, .05], c: [-.62, -.38, .18], g: [0, -.02, .14], hr: [-5.8, 17.8, -.4], b: [-.40, .82, -.42], hl: [7.4, 14.6, 1.8], er: [-1, .1, .1] },
  // ukłon: nici najpierw prostują go i odwodzą rękę, potem puszczają koronę i ciało musi się zgiąć
  ukA: { p: [0, 8.2, -.2], h: [-.05, -.08, 0], c: [-.20, -.24, .04], g: [0, -.10, 0], hr: [-6.8, 15.4, 1.4], b: [-.62, .76, .16], hl: [6.4, 13.0, 1.6] },
  ukB: { p: [0, 7.1, -.8], h: [0, .26, 0], c: [-.22, .52, .08], g: [0, .10, 0], hr: [-7.8, 11.4, -.8], b: [-.97, .14, -.16], hl: [1.8, 9.8, 4.4] },
  ukC: { p: [0, 6.1, -1.4], h: [0, .48, 0], c: [.05, 1.16, 0], g: [0, .30, 0], hr: [-7.2, 9.4, -2.6], b: [-.86, .02, -.50], hl: [1.0, 7.0, 4.2] },
  ukT: { p: [.1, 6.4, -1.3], h: [0, .42, .03], c: [.16, .94, -.12], g: [0, -.62, -.06], hr: [-7.3, 10.2, -2.4], b: [-.88, .12, -.44], hl: [1.6, 8.2, 4.2] },
  // ogłuszenie: bezwładne ciało na kolanach; ożywa tylko tam, gdzie ciągnie je nić
  ogZ: { p: [0, 6.7, -.9], h: [-.10, -.12, .08], c: [-.30, -.34, .22], g: [0, .30, .22], hr: [-6.2, 12.0, -.6], b: [-.80, .10, .30], hl: [6.4, 12.6, .4] },
  ogS: { p: [.1, 5.4, -.5], h: [-.05, .10, .04], c: [-.05, .20, .02], g: [0, .35, .10], hr: [-5.6, 9.6, .8], b: [-.75, -.15, .55], hl: [5.8, 10.0, 1.0] },
  ogK: { p: [0, 4.3, -.2], h: [0, .30, 0], c: [.08, 1.06, .05], g: [0, .52, .10], hr: [-3.4, 1.8, 4.2], b: [-.48, -.08, .87], hl: [3.4, 1.6, 3.6], er: [-1, .1, -.3], el: [1, .1, -.3] },
  ogW: { p: [.2, 4.3, -.3], h: [.03, .28, -.03], c: [-.04, .98, -.14], g: [0, .60, -.14], hr: [-3.6, 1.9, 4.0], b: [-.50, -.08, .86], hl: [3.0, 1.6, 3.8], er: [-1, .1, -.3], el: [1, .1, -.3] },
  og1: { p: [-.7, 6.3, .1], h: [-.10, .14, .10], c: [-.30, .34, .40], g: [0, .55, -.25], hr: [-5.4, 14.6, 1.0], b: [-.35, -.55, .75], hl: [4.2, 6.4, 2.6], er: [-1, .2, .1] },
  og2: { p: [.4, 7.3, 0], h: [.10, .02, -.08], c: [.30, .06, -.30], g: [0, .45, .25], hr: [-4.6, 14.2, 1.0], b: [-.40, -.40, .82], hl: [4.8, 17.0, .4], er: [-1, .1, .1], el: [1, .1, .1] },
  ogP: { p: [0, 4.1, .2], h: [.05, .20, 0], c: [.25, .74, .05], g: [0, .20, .05], hr: [-3.0, 3.4, 5.0], b: [-.30, -.20, .93], hl: [3.4, 3.6, 3.8], er: [-1, .1, -.3], el: [1, .1, -.3] },
  sus: { p: [0, 8.9, 0], h: [.2, .02, 0], c: [.25, -.06, 0], g: [0, -.02, 0], hr: [-6.6, 13.4, .4], b: [-.90, .38, -.10], hl: [6.6, 14.2, .4] },
};
/** Stopy w powietrzu względem ciała: [x, y, z, obrót, zadarcie]. */
export const N = {
  psN: [[-3.8, .6, -1.4, -.7, 0], [2.6, .6, 2.2, .2, 0]], psskoA: [[-1.6, 4.4, -5.4, 0, 1.1], [3.0, 2.6, -6.2, 0, 1.1]], psskoB: [[-5.4, 3.4, -2.6, 0, .9], [-2.4, 5.4, -4.8, 0, 1.1]], psbekA: [[-2.5, 2.8, -5.8, 0, 1.1], [2.0, 4.6, -5.4, 0, 1.1]], psbekB: [[2.4, 5.6, -4.8, 0, 1.1], [5.6, 3.2, -2.6, 0, .9]],
  psgorA: [[-1.5, 2.2, -4.4, 0, 1.1], [1.7, 3.4, -5.2, 0, 1.1]], psgorB: [[-2.2, 9.8, -4.8, 0, 1.6], [2.6, 8.4, -6.0, 0, 1.5]], pspchB: [[-.9, 4.0, -4.8, 0, 1.5], [1.1, 5.0, -4.6, 0, 1.5]], psH: [[-2.3, .7, 3.4, -.2, -.35], [2.9, .7, 1.6, .3, -.30]],
  smW: [[-2.0, .6, 2.0, -.2, 0], [3.4, .6, -1.8, 1.0, 0]], smE: [[-2.6, 1.0, .8, -.3, 0], [2.0, 1.4, -1.6, .4, .4]], smB: [[-1.6, 2.0, 7.2, 0, -.3], [2.4, 3.2, -5.2, .4, 1.1]], smD: [[-2.4, 3.2, -5.2, -.4, 1.1], [1.6, 2.0, 7.2, 0, -.3]],
  szBR: [[-1.4, 1.8, 6.4, 0, -.3], [2.0, 3.2, -5.4, .3, 1.1]], szBL: [[-1.8, 3.2, -5.4, -.3, 1.1], [1.6, 1.8, 6.4, 0, -.3]], szS: [[-2.6, 1.4, 1.6, -.3, .2], [2.6, 2.4, -3.0, .5, .8]],
  ogZ: [[-1.8, .6, 1.8, -.2, 0], [2.0, .6, -2.0, .7, 0]], ogK: [[-1.7, .9, -3.6, -.15, 1.2], [1.7, .9, -3.8, .15, 1.2]], og1: [[-1.5, .8, -1.4, -.2, .9], [1.7, .9, -3.2, .2, 1.2]], og2: [[-1.0, .7, -1.2, -.1, .9], [1.4, .7, -.6, .1, .8]], ogP: [[-1.4, .6, 2.6, -.1, 0], [1.5, .9, -3.6, .1, 1.2]], og3: [[-1.0, 1.4, -.4, 0, .8], [1.2, 1.0, -1.0, .1, .8]],
  whA: [[-6.4, 3.4, .6, -.6, .3], [.5, .6, .1, .5, 0]], whC: [[-1.6, 4.4, 2.4, -.2, .7], [.6, .6, -.2, .5, 0]], whB: [[-2.2, .6, 1.2, -.5, 0], [.9, .6, -1.0, .6, 0]], skkU: [[-.7, .1, -.8, 0, 1.2], [1.1, -.6, -2.2, 0, 1.25]], kucL: [[-2.4, .6, 1.9, -.5, 0], [3.0, .6, -1.8, 1.0, 0]],
};
export const CH = ['p', 'h', 'c', 'g', 'hr', 'hl', 'b', 'er', 'el'];
/** O ile ćwierćnuty część ciała spóźnia się za biodrami w spokojnym ruchu. */
const LATE = { p: 0, h: .02, c: .06, g: .02, hl: .13, hr: .12, b: .17, er: .1, el: .12 };
/** W zamachu prowadzą nici: najpierw nadgarstek i łokieć, potem bark z klatką, na końcu biodra; batuta zwisa i dolatuje ostatnia. */
export const NIC = { hr: -.07, er: -.08, c: .02, g: .04, h: .06, p: .08, hl: .0, el: -.02, b: .07 };
/** Na uderzenie biodra i klatka są odrobinę wcześniej, a dłoń i batuta dokładnie w chwili ciosu. */
export const CIOS = { p: -.05, h: -.07, c: -.03, g: -.02, hl: .05, hr: 0, b: 0, er: 0, el: .05 };
const NAZWA = { sko: 'sko', bek: 'bek', gora: 'gor', pch: 'pch' };
/** Rozstaw stóp [x, z, obrót]: garda i zamachy. */
export const KROK = { garda: { R: [-1.7, 2.0, -.1], L: [2.1, -1.9, 1.0] }, sko: { R: [-3.5, -1.5, -.8], L: [2.4, 2.1, .2] }, bek: { R: [-2.2, 2.1, -.2], L: [3.6, -1.9, 1.2] }, gor: { R: [-2.1, 1.5, -.3], L: [2.4, -1.6, .8] }, pch: { R: [-1.6, 2.8, -.1], L: [2.6, -2.9, 1.2] }, lad: { R: [-2.4, 1.9, -.5], L: [3.0, -1.8, 1.0] }, beben: { R: [-4.2, .4, -.9], L: [4.2, .4, .9] } };

export const mixPose = (a, b, k) => { const o = {}; for (const q of CH) { const x = a[q] ?? b[q], y = b[q] ?? a[q]; if (x) o[q] = x.map((v, i) => lerp(v, y[i], k)); } return o; };
/** Lot w bok: ciało wyciąga się w stronę, w którą leci (tx: +1 jego lewa), a wolna ręka zostaje z tyłu. */
export const lot = (tx, tz) => { const s = P.sus, l = smooth(tx * .5 + .5); return { ...s, p: [.9 * tx, 8.8, .5 * tz], h: [.2 + .35 * tx, .1 * tz, .16 * tx], c: [.25 + .45 * tx, -.06 + .22 * tz, -.32 * tx], g: [0, -.02, -.10 * tx], hr: [lerp(-7.0, -6.4, l), lerp(14.6, 9.6, l), lerp(1.0, -1.6, l)], b: [-.92, lerp(.42, .06, l), lerp(.10, -.42, l)], hl: [lerp(6.2, 7.0, l), lerp(9.6, 15.0, l), lerp(-1.6, 1.2, l)] }; };

/** Klucze jednej części ciała: gładka krzywa bez przestrzeleń, prędkość w kluczu wynika z sąsiadów. */
class Tor {
  constructor() { this.k = []; }
  add(t, v) { const { k } = this; while (k.length && k.at(-1).t > t - .015) k.pop(); k.push({ t, v }); }
  at(t) {
    const { k } = this, n = k.length; if (t <= k[0].t) return [...k[0].v]; if (t >= k[n - 1].t) return [...k[n - 1].v]; let i = 1; while (k[i].t < t) i++;
    const a = k[i - 1], b = k[i], h = b.t - a.t, u = (t - a.t) / h, z = k[i - 2], y = k[i + 1], u2 = u * u, u3 = u2 * u;
    const slope = (p, q, r, j) => { if (!p || !r) return 0; const h0 = q.t - p.t, h1 = r.t - q.t, d0 = (q.v[j] - p.v[j]) / h0, d1 = (r.v[j] - q.v[j]) / h1; return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1); };
    return a.v.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * slope(z, a, b, j) + (3 * u2 - 2 * u3) * b.v[j] + (u3 - u2) * h * slope(a, b, y, j));
  }
}
/** Gasnące przesunięcie: zaczyna z zadaną prędkością i kończy łagodnie na zerze (wielomian piątego stopnia). */
const fade = (x, v, T, t) => { if (t >= T || !x) return 0; const m = x < 0 ? -1 : 1; x *= m; v = Math.min(0, v * m); if (v < 0) T = Math.min(T, -5 * x / v); if (t >= T) return 0; const a = Math.max(0, (-8 * v * T - 20 * x) / (T * T)), T2 = T * T, A = -(a * T2 + 6 * v * T + 12 * x) / (2 * T2 * T2 * T), B = (3 * a * T2 + 16 * v * T + 30 * x) / (2 * T2 * T2), C = -(3 * a * T2 + 12 * v * T + 20 * x) / (2 * T2 * T); return m * (((((A * t + B) * t + C) * t + a / 2) * t + v) * t + x); };
export const SIDES = ['R', 'L']; const VEC = ['P', 'hR', 'hL', 'bR', 'bL', 'eR', 'eL', 'kR', 'kL'], ROT = ['Qh', 'Qc', 'H'];
const flat = (c) => { const x = []; for (const k of VEC) x.push(c[k].x, c[k].y, c[k].z); for (const s of SIDES) { const f = c.foot[s]; x.push(f.p.x, f.p.y, f.p.z, f.yaw, f.up, f.pal); } return x; };
const unflat = (x, c) => { let i = 0; for (const k of VEC) c[k].set(x[i++], x[i++], x[i++]); for (const s of SIDES) { const f = c.foot[s]; f.p.set(x[i++], x[i++], x[i++]); f.yaw = x[i++]; f.up = x[i++]; f.pal = x[i++]; } return c; };

/** Rozpęd z poprzedniego ruchu, którego nowy plan nie zna: ciało jeszcze kawałek jedzie i staje, zamiast zatrzymać się w jednej klatce. */
const rozped = (x, v, T, t) => { const m = x < 0 ? -1 : 1, w = v * m, Tm = Math.min(T, .1), base = w < 0 ? Math.max(w, -5 * Math.abs(x) / Tm) * m : 0, r = v - base, Tv = Math.min(T, .16); return fade(x, base, T, t) + (t < Tv ? r * t * (1 - t / Tv) ** 3 : 0); };
/** Ruchy, w których nogi mają własne klucze. */
const NOGI = ['presto', 'smyczki', 'wahadlo', 'szereg', 'fermata', 'oglusz', 'klek', 'wir', 'siodmy', 'super', 'koniec'];
export class Taniec {
  constructor(o, skora = true) { this.o = o; this.cialo = new Cialo(o, skora); this.on = false; this.src = null; this.tory = null; this.feet = { R: this.foot(), L: this.foot() }; this.flop = V(); this.rel = this.jolt = 0; this.nici = new Nici(); this.G0 = this.local(P.garda); this.clear(); }
  /** Licznik ruchu: uderzenia muzyki, a w scenach bez rytmu własny zegar (dyrygent_scena.js). */
  get b() { return this.zegar ?? this.o.beat + this.odchyl; }
  /** Licznik uderzeń między atakami dogania muzykę skokami, a zegar dźwięku tyka nierówno. Ciało bierze z niego równe tempo, a różnicę odrabia po trochu. */
  tempo(dt) {
    const { o } = this, was = this.bylo; this.bylo = o.beat; if (was == null || this.zegar != null) { this.odchyl = 0; return; } if (!dt) return; const krok = dt / o.q, skok = o.beat - was - krok;
    if (Math.abs(skok) > .4) { this.odchyl = 0; this.zmiana = true; return; } if (Math.abs(skok) > (o.script || o.fin?.on ? krok * .31 : 0)) this.odchyl -= skok; this.odchyl = clamp(this.odchyl * Math.exp(-6 * dt), -.3, .3);
  }
  get q() { return this.zegar == null ? this.o.q : 1 / 2.8; }
  foot() { return { at: V(), y: .6, yaw: 0, up: 0, plan: [], fly: false, from: null, hold: null }; }
  clear() { this.odchyl = 0; this.bylo = null; this.zmiana = false; this.joltV = 0; this.src = null; this.out = this.fd = null; this.n = this.n0 = this.n1 = 0; this.nT = 1; this.nt = 1; this.trwa = this.skacze = false; this.koniec = -99; this.cel = null; this.lad = []; this.napiecie = null; this.drzy = 0; this.szer = 0; this.krok = null; this.samo = this.zegar = null; this.opor = []; this.sila = 1; this.zajety = this.dokad = 0; this.moc = this.av = 0; this.nici.clear(); this.stan = null; for (const s of SIDES) this.feet[s].plan = []; }
  /** Wyłączony (stare ruchy w treningu) rysuje dotychczasowe ciało. */
  set(on) { on = !!on; if (this.on === on) return; if (!on) { this.cialo.before(); for (const s of SIDES) this.o.J[`epo${s}`].position.copy(this.cialo[`o${s}`]); } this.on = on; this.clear(); this.cialo.show(on); if (on) { this.cialo.keep(); this.cialo.plain(); } } // na pauzie skóra od razu ma pozę

  // ---------- klucze
  /** Dłonie, batuta i łokcie są zapisane względem klatki: gdy klatka się skręca, ręka jedzie z nią po łuku. */
  local(q, p = q.p, h = q.h) {
    const o = { ...q, er: q.er ?? ER, el: q.el ?? EL }, Qc = euler(q.c), { T } = this.cialo.spine(V(...p), euler(h), Qc), inv = Qc.clone().invert();
    for (const k of ['hr', 'hl']) if (q[k]) o[k] = arr(V(...q[k]).sub(T).applyQuaternion(inv)); if (q.b) o.b = arr(V(...q.b).applyQuaternion(inv).normalize()); return o;
  }
  key(t, q, late = 0, off = null, only = CH) {
    this.zmiana = true;
    for (const k of only) if (q[k]) {
      const T = this.tory[k], u = t + (off ? off[k] : LATE[k] * late); if (k === 'hl' && this.trwa !== 'skok') { while (T.k.length && T.k.at(-1).t > u - .015) T.k.pop(); const a = T.k.at(-1), v = q[k]; if (a && a.v[2] * v[2] < 0 && Math.min(a.v[0], v[0]) < 3.4 && u - a.t > .06) T.add((a.t + u) / 2, [5.3, (a.v[1] + v[1]) / 2, 0]); } // wolna dłoń przechodzi z tyłu na przód bokiem, a nie przez pierś
      T.add(u, q[k]);
    }
  }
  pose(t, name, late = 0, off = null) { this.key(t, this.local(typeof name === 'string' ? P[name] : name), late, off); }
  begin(b, dalej = false) { const was = dalej && this.src && this.src !== 'garda' && this.tory ? Object.fromEntries(CH.map((k) => [k, this.tory[k].at(b)])) : null; this.nici.od(b); this.tory = Object.fromEntries(CH.map((k) => [k, new Tor()])); this.key(b, was ?? this.G0); if (was) this.key(b + .14, was); /* Wiązanka: cios poprzedniego ruchu zdąży wybrzmieć */ for (const s of SIDES) this.feet[s].plan = this.feet[s].plan.filter((e) => e.t0 < b); }

  /** Zaczyna się seria: T to chwile ciosów, kind(i) rodzaj cięcia. */
  seria(T, kind, short, dalej) { if (!this.on) return; this.T = T; this.kind = kind; this.short = short; this.atak = null; this.begin(this.b, dalej); this.koniec = this.b; this.trwa = 'seria'; this.skacze = false; }
  /** Nici przed ciosem w chwili t (zamach od w) i luz po nim, jeśli jest na niego czas. */
  nic(k, w, t, next, S = 1) {
    const n = this.nici, m = { sko: [['R', DLON, 1], ['R', BARK, .8], ['L', KOLANO, .5]], bek: [['R', LOKIEC, .9], ['R', DLON, .8], ['L', BARK, .7]], gor: [['R', DLON, 1], ['L', DLON, .8], ['L', KORONA, .8], ['R', KORONA, .8]], pch: [['R', LOKIEC, 1], ['R', BARK, .7], ['L', DLON, .8]] }[k];
    m.forEach(([s, i, q], j) => n.ciag(w + j * .05, s, i, q * S)); n.ciag(t - .10, 'R', DLON, .9 * S); n.ciag(t + .02, 'L', DLON, .8 * S); if (next > .6) n.luz(t + .2, Math.min(.75, next * .6), Math.min(1, .45 + next * .3));
  }
  /** Znany jest tor ciosu i: od tej chwili do ciosu i tuż po nim wszystkie klucze są policzone. */
  tor(i, l, atak = null) {
    if (!this.on || !this.tory) return; this.atak = atak; const { o, T } = this, t = T[i], k = NAZWA[this.kind(i)], last = i === T.length - 1, b = this.b, gap = i ? t - T[i - 1] : 9, next = last ? 9 : T[i + 1] - t, A = this.local(P[k + 'A']), C = this.local(P[k + 'C']), B = this.local(P[k + 'B']), rusza = atak === 'wiazanka' ? .5 : atak === 'chor' ? .3 : atak ? .34 : .28, chor = atak === 'chor'; l.slip ??= 0;
    if (atak === 'final') this.finalZamach(i, l, A, C, k, t, next);
    else if (chor) { // zabiega drogę z rękami przy ziemi i unosi głosy szeroko w górę, a z samej góry bierze cios
      const h0 = b, D = .92, d = l.from.clone().sub(l.was), far = Math.min(1, d.length() * .16), q = i % 2 ? -1 : 1; d.normalize(); const tx = d.x * Math.cos(l.a) - d.z * Math.sin(l.a), tz = d.x * Math.sin(l.a) + d.z * Math.cos(l.a), J = mixPose(P.chL, lot(tx, tz), .3 + .5 * far), s = tx > 0 ? 'L' : 'R', H = { ...P.chH, c: [.05 - .14 * q, -.40, .16 * q], p: [-.4 * q, 8.2, 0], hr: [-7.4, 16.6 + .9 * q, .4], hl: [7.4, 16.6 - .9 * q, .4] };
      this.nici.ciag(h0 + .06, s, DLON, 1); this.nici.ciag(h0 + .1, s, BARK, .8); if (i) this.pose(h0 + .12, mixPose(P.kucL, J, .3), 0); this.pose(h0 + .5, J, i ? .4 : .1); this.pose(h0 + D, 'chL', .4); this.pose(t - .64, H, .4, NIC); this.key(t - .3, this.local(mixPose(P[k + 'C'], P[k + 'A'], .3)), .6); for (const e of SIDES) { this.nici.ciag(t - .72, e, DLON, 1); this.nici.ciag(t - .66, e, BARK, .7); this.nici.ciag(t - .62, e, KORONA, .8); } this.nici.ciag(t - .1, 'R', DLON, .9); if (next > .6) this.nici.luz(t + .2, .6, .8); this.leap(h0, D, d, l, k, tx);
    }
    else if (!i) { if (t - b > 1.6) this.pose(b + .5, 'salut', .6); this.key(Math.max(b + .4, t - 1.0), A, 1, NIC); this.key(t - rusza - .02, C, 1); this.nic(k, Math.max(b + .3, t - 1.05), t, next); if (t - b > 1.6) this.nici.ciag(b + .35, 'R', DLON, .7); }
    else if (atak) { // natarcie: idzie na gracza bez odskoków
      if (gap > 1) { this.pose(t - 1.35, mixPose(P.pirW, P.pchA, .4), .5); this.pose(t - .95, mixPose(P.pirZ, P.pchA, .35), .4); this.nici.ciag(t - 1.1, 'R', KORONA, 1); this.nici.ciag(t - 1.1, 'L', DLON, 1); } else if (gap > .6) this.key(t - .60, A, 1, NIC); else this.key(t - .235, this.local(mixPose(P[k + 'A'], P[k + 'C'], .55)), .4);
      if (gap > .6) this.key(t - .36, C, 1); this.nic(k, t - (gap > .6 ? .66 : .28), t, next, gap > .6 ? 1 : .7);
    } else {
      const rest = gap > 1 ? .45 : .2, h0 = Math.max(T[i - 1] + rest, l.born), D = gap > 1 ? .6 : .5, d = l.from.clone().sub(l.was), far = Math.min(1, d.length() * .16); d.normalize(); const tx = d.x * Math.cos(l.a) - d.z * Math.sin(l.a), tz = d.x * Math.sin(l.a) + d.z * Math.cos(l.a), J = mixPose(P[k + 'A'], lot(tx, tz), .35 + .65 * far), s = tx > 0 ? 'L' : 'R';
      this.nici.ciag(h0 + .02, s, DLON, 1); this.nici.ciag(h0 + .06, s, BARK, 1); this.nici.ciag(h0 + .06, s, KORONA, .7);
      if (gap > 1) { this.pose(h0 + .08, mixPose(P.kucL, J, .15), 0); this.pose(h0 + .34, J, .4); this.key(h0 + D + .06, A, 1, NIC); this.key(t - .3, C, 1); }
      else { this.pose(h0 + .22, mixPose(J, P[k + 'A'], .45), .3); this.key(t - .29, C, .9); }
      this.nic(k, gap > 1 ? h0 + D : h0 + .32, t, next); this.leap(h0, D, d, l, k, tx);
    }
    // zryw: biodra już lecą, ręka jeszcze zostaje, a potem w dwóch klatkach dogania i na uderzenie jest na miejscu
    this.key(t - .14, this.local({ ...P[k + 'L'], c: P[k + 'L'].c }), 0, null, ['p', 'h', 'c', 'g']); { const m = P[k + 'M'], q = this.local(m, P[k + 'B'].p.map((v, j) => lerp(P[k + 'L'].p[j], v, .6)), mixPose(P[k + 'L'], P[k + 'B'], .6).h); this.key(t - .055, q, 0, null, ['hr', 'b', 'er']); }
    // na uderzenie staje jak wbity: krótki dolot i pełne zatrzymanie, dopiero potem nić się luzuje
    this.key(t, B, 0, CIOS); const F = this.local(P[k + 'F']), stop = Math.min(.24, next * .36); this.key(t + .07, F); if (stop > .13) this.key(t + stop, F, .2); this.dash(t, l, k, last, chor || atak === 'final' ? null : atak, gap, next);
    if (last) { if (this.short) { this.pose(t + .6, 'pchS', 1); this.koniec = t + .8; } else { this.pose(t + .50, 'ham', .6); this.pose(t + 1.05, 'luk', .8); this.pose(t + 1.55, 'garda', .8); this.nici.ciag(t + .95, 'R', DLON, .8); this.nici.ciag(t + .9, 'R', KORONA, .8); this.koniec = t + 1.7; } }
    else { if (next > 1) this.pose(t + .52, k + 'S', .7); if (next > 2) { this.pose(t + 1.0, mixPose(P[k + 'S'], P.salut, .7), .4); this.nici.ciag(t + .95, 'R', DLON, .8); this.nici.ciag(t + .95, 'L', KORONA, .6); } this.koniec = t + next; }
  }

  /** Piruet: wrzeciono między ciosami, a na uderzenie otwiera się na całą szerokość. Kręci nim nić korony. */
  piruet(T, dalej) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = T; this.begin(b, dalej); this.trwa = 'piruet'; this.pose(b + .32, 'pirW', .5); n.luz(b, .5, .8); let w = Math.min(b + .8, T[0] - 1);
    this.pose(w, 'pirZ', .8, NIC); for (const s of SIDES) { n.ciag(w - .15, s, DLON, 1); n.ciag(w - .1, s, KORONA, 1); } this.pose(T[0] - .55, 'pirZ', .3);
    T.forEach((t, i) => {
      const last = i === T.length - 1; this.pose(t - .06, 'pirO', 0, { ...CIOS, hr: .06, b: .08 }); this.pose(t + .16, { ...P.pirO, c: [-.15, .12, .46], p: [.6, 6.4, 0], g: [0, 0, .26] }, .1); n.ciag(t - .1, 'R', DLON, 1); n.ciag(t, 'L', DLON, .9);
      if (!last) { this.pose(t + .74, 'pirZ', .7, NIC); this.pose(T[i + 1] - .56, 'pirZ', .2); n.luz(t + .2, .4, .5); for (const s of SIDES) { n.ciag(t + .72, s, KORONA, 1); n.ciag(t + .66, s, DLON, .9); } }
      else { this.pose(t + .75, { ...P.luk, p: [-.3, 6.2, 0], c: [.2, .06, .20] }, .8); n.luz(t + .3, .9, 1); n.ciag(t + 1.35, 'R', BARK, .8); n.ciag(t + 1.35, 'L', KORONA, .7); this.pose(t + 1.6, 'garda', .8); }
    });
  }
  /** Jedna runda Skoku: wybicie w chwili b + 1, pierwsze wbicie w T0, a potem co uderzenie następne, razem N. */
  skok(b, T0, N) {
    if (!this.on) return; const n = this.nici, at = this.b, wsz = (t, k) => { for (const s of SIDES) { n.ciag(t, s, DLON, k); n.ciag(t + .04, s, KORONA, k); } }; this.T = Array.from({ length: N }, (_, j) => T0 + j); this.begin(at); this.trwa = 'skok'; this.zlot = false; this.szer = 0;
    { const D = b + .56 - at, W = P.skkW, bok = (x, y) => ({ ...W, p: [.9 * x, W.p[1] + y, -.2], c: [.2 - .3 * x, .62 - .1 * y, -.24 * x], g: [0, .26, .2 * x], hr: [-3.6 + x, 5.2 + (x < 0 ? 2.4 : 0), 1.8], hl: [4.0 + x, 5.0 + (x > 0 ? 2.8 : 0), 1.6] }); const dlugo = D > 1; this.pose(at + (dlugo ? .5 : D * .6), W, .3); if (dlugo) { this.pose(at + D * .60, bok(1, .5), .5); this.pose(at + D * .82, bok(-1, .3), .5); this.pose(at + D, W, .2); n.ciag(at + D * .58, 'L', BARK, .8); n.ciag(at + D * .58, 'L', DLON, .6); n.ciag(at + D * .80, 'R', BARK, .8); n.ciag(at + D * .80, 'R', LOKIEC, .5); } else n.ciag(at + D * .7, 'L', BARK, .6); } n.luz(at, (b + .7 - at) * .6, 1); /* nici sprawdzają go: raz jeden bark, raz drugi */ this.pose(b + .86, 'skkT', 0, NIC); wsz(b + .84, 1); this.pose(b + 1.12, 'skkU', .3); n.ciag(b + 1.3, 'R', BARK, 1); this.pose(T0 - .7, 'skkU', .3); this.pose(T0 - .34, 'skkD', .3); n.luz(T0 - .6, .5, .8);
    this.T.forEach((t, j) => {
      const last = j === N - 1; this.key(t, this.local(P.skkB), 0, CIOS); this.pose(t + .07, 'skkF'); n.ciag(t, 'L', DLON, 1);
      if (!last) { this.pose(t + .13, 'skkF'); this.pose(t + .30, mixPose(P.skkT, P.skkU, .5), .1, { ...NIC, p: .03, h: .03 }); wsz(t + .26, 1); this.pose(t + .55, mixPose(P.skkU, P.skkD, .25), .2); this.pose(t + .82, 'skkD', .1); }
      else { this.pose(t + .30, 'skkF', .2); n.luz(t + .25, .5, .7); n.ciag(t + .62, 'L', KORONA, 1); n.ciag(t + .62, 'R', KORONA, 1); n.ciag(t + .66, 'R', BARK, .8); this.pose(t + .72, mixPose(P.skkF, P.salut, .55), .6); this.pose(t + 1.06, 'garda', .2); this.koniec = t + 1.1; }
    });
  }
  /** Stopy: klucz w powietrzu dla obu nóg. */
  noga(t, n) { const [R, L] = typeof n === 'string' ? N[n] : n; this.nogi.R.add(t, R); this.nogi.L.add(t, L); }
  /** Stopy stoją w świecie od t0 do t1 (na początku tam, gdzie są), poza tym lecą według kluczy. */
  wolno(t1) { this.lad = []; this.zlad = null; this.nogi = { R: new Tor(), L: new Tor() }; for (const s of SIDES) { const f = this.feet[s]; f.plan = []; f.fly = false; f.skid = null; f.stoi = [{ a: -99, b: t1, w: { x: f.at.x, z: f.at.z, yaw: f.yaw } }]; } }
  /** Presto: T to wszystkie ciosy, więc całość jest policzona z góry. */
  presto(T) {
    if (!this.on) return; const n = this.nici, b = this.b, kind = (i) => (i === T.length - 1 ? 'pch' : ['sko', 'bek', 'gor'][i % 3]), t0 = T[0]; this.T = T; this.begin(b); this.trwa = 'presto'; this.wolno(t0 - .46);
    if (t0 - b > 1.5) { this.pose(b + .55, mixPose(P.garda, P.psH, .6), .5, NIC); n.ciag(b + .55, 'L', DLON, .8); n.ciag(b + .8, 'L', BARK, .5); } this.pose(t0 - 1.0, 'psN', 1, NIC); this.pose(t0 - .5, { ...P.psN, p: [-1.9, 4.9, -1.6], c: [-.85, -.26, .52] }, .6); n.ciag(t0 - 1.05, 'R', DLON, 1); n.ciag(t0 - 1.0, 'R', BARK, 1); this.noga(b, 'psN'); this.noga(t0 - .46, 'psN');
    T.forEach((t, i) => {
      const k = kind(i), gap = i ? t - T[i - 1] : 9, last = i === T.length - 1, next = last ? 9 : T[i + 1] - t, B = this.local(P[`ps${k}B`]), A = last ? mixPose(P.psN, P.pspchB, .35) : P[`ps${k}A`], q = i % 2 ? -1 : 1;
      if (last && gap > 1) { this.pose(t - 1.15, mixPose(P.pirZ, P.psN, .35), .4); this.noga(t - 1.15, [[-1.2, .7, .6, 0, .7], [1.6, 3.6, .4, .4, .8]]); this.noga(t - .72, 'psN'); this.pose(t - .52, 'psN', .5); n.ciag(t - 1.2, 'R', KORONA, 1); n.ciag(t - 1.2, 'L', KORONA, 1); }
      if (gap > 1.1) { this.pose(t - .30, A, .2); this.noga(t - .26, N[`ps${k}A`] ?? N.pspchB); } n.ciag(t - .30, 'R', DLON, 1); n.ciag(t - .26, k === 'bek' ? 'L' : 'R', KORONA, .6); // w szybkich ciosach zamach jest już w pozie pośredniej
      this.key(t, B, 0, CIOS); this.key(t + Math.min(.13, next * .15), B); this.noga(t + .03, N[`ps${k}B`]); // nić szarpie za bark i zawraca go w miejscu
      if (!last && next <= 1.1) { const h = next * .52, a = `ps${kind(i + 1)}`; this.pose(t + h, mixPose(P.psH, P[`${a}A`] ?? P.psN, .55)); this.noga(t + h, 'psH'); n.ciag(t + h - .05, q > 0 ? 'R' : 'L', BARK, .6); }
      else if (!last) { const h = Math.min(.42, next * .46); this.pose(t + h, { ...P.psH, c: [.40 - .3 * q, -.50, .32 * q], p: [-.9 * q, 5.6, -1.4] }, next > 1.6 ? 1 : .6); this.noga(t + h, 'psH'); n.ciag(t + h - .05, q > 0 ? 'R' : 'L', BARK, 1); n.ciag(t + h, q > 0 ? 'L' : 'R', DLON, .8); if (next > 1.2) { this.pose(t + next - .52, i % 2 ? 'psN' : mixPose(P.psN, P.psbekA, .7), .6, NIC); this.noga(t + next - .52, 'psN'); n.luz(t + .5, .5, .7); } }
      else { this.pose(t + .45, 'psH', .4); this.noga(t + .45, 'psH'); this.pose(t + .85, mixPose(P.skkW, P.psH, .35), .5); this.noga(t + .85, 'kucL'); this.pose(t + 1.5, 'garda', .5); this.noga(t + 1.5, [KROK.garda.R, KROK.garda.L].map(([x, z, y]) => [x, .6, z, y, 0])); n.ciag(t + .35, 'R', BARK, 1); n.luz(t + .6, .7, 1); n.ciag(t + 1.35, 'L', KORONA, .9); n.ciag(t + 1.35, 'R', KORONA, .9); }
    });
  }
  /** Smyczki: n strun od T0, co uderzenie jedna; run to rozbieg przed pierwszą. */
  smyczki(T0, count, run) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = Array.from({ length: count }, (_, i) => T0 + i); this.begin(b); this.trwa = 'smyczki'; this.wolno(T0 - run + .06);
    this.pose(b + .7, 'smW', .8, NIC); n.ciag(b + .6, 'L', DLON, 1); n.ciag(b + .7, 'R', LOKIEC, .8); if (T0 - run - b > 1.4) { this.pose(T0 - run - .55, { ...P.smW, hr: [-1.6, 8.8, 5.6], c: [.70, .10, -.24] }, .4); n.ciag(T0 - run - .5, 'R', DLON, .8); } // próbne pociągnięcie smyczkiem
    this.pose(T0 - run + .04, { ...P.smE, p: [-1.2, 4.6, -1.0] }, .5); n.ciag(T0 - run, 'R', DLON, 1); this.pose(T0 - .3, mixPose(P.smE, P.smB, .35), .3); this.noga(b, 'smW'); this.noga(T0 - run + .06, 'smE'); this.noga(T0 - run * .5, 'smD');
    this.T.forEach((t, i) => {
      const odd = i % 2, k = odd ? 'smD' : 'smB', last = i === count - 1, m = odd ? 'smE' : 'smW'; this.key(t, this.local(P[k]), 0, CIOS); this.key(t + .12, this.local(P[k])); this.noga(t, k); this.noga(t + .12, k); n.ciag(t - .12, 'R', DLON, .9); n.ciag(t + .08, odd ? 'R' : 'L', BARK, .8);
      if (!last) { this.pose(t + .50, { ...P[m], c: [P[m].c[0], .22, P[m].c[2] * 1.5] }, .3, NIC); this.noga(t + .50, odd ? 'smE' : [[-2.0, 1.4, 1.6, -.2, .4], [3.0, 1.0, -.8, .5, 0]]); this.pose(t + .74, mixPose(P[m], P[odd ? 'smB' : 'smD'], .3), .2); n.ciag(t + .46, 'L', DLON, 1); n.ciag(t + .46, odd ? 'R' : 'L', LOKIEC, .8); } // na krawędzi nić zawraca smyczek
      else { this.pose(t + .45, 'psH', .4); this.noga(t + .45, 'psH'); this.pose(t + run, mixPose(P.psH, P.garda, .6), .4); this.noga(t + run, 'kucL'); n.luz(t + .3, .5, .7); n.ciag(t + .25, 'R', BARK, 1); }
    });
  }
  /** Wahadło: start to chwila wybicia z ziemi, T0 pierwsze wahnięcie, potem n wahnięć po every. */
  wahadlo(start, T0, count, every) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = []; this.begin(b); this.trwa = 'wahadlo'; this.wolno(start + .06); this.skad = null;
    this.pose(b + .4, 'skkW', .4); n.luz(b, start - b, .8); this.pose(start + .05, 'skkT', 0, NIC); for (const s of SIDES) { n.ciag(start, s, DLON, 1); n.ciag(start + .05, s, KORONA, 1); } this.pose(start + .45, 'skkU', .3); this.noga(b, 'kucL'); this.noga(start + .06, 'kucL'); this.noga(start + .4, 'skkU');
    for (let i = 0; i <= count; i++) {
      const t = T0 + i * every, k = i % 2 ? 'whC' : 'whA', big = every > 1.7 ? .22 : .14; this.pose(t - big * .6, k, .3, i ? NIC : null); this.noga(t - big * .6, k); if (i) { n.ciag(t - big, 'R', DLON, 1); n.ciag(t - big, i % 2 ? 'R' : 'L', KORONA, 1); if (!(i % 2)) n.ciag(t - big, 'R', KOLANO, 1); }
      if (i < count) { this.pose(t + big, k, .2); this.noga(t + big, k); this.pose(t + every * .5, 'whB', .3); this.noga(t + every * .46, 'whB'); this.noga(t + every * .56, 'whB'); n.luz(t + big, every * .5, .7); n.ciag(t + every * .5, 'R', BARK, .9); }
    }
  }
  /** Zeskok z wagi: ląduje w chwili t. */
  zeskok(t) {
    if (!this.on || !this.tory || this.src !== 'wahadlo') return; const n = this.nici, b = this.b; for (const k of CH) { const v = this.tory[k].at(b); this.tory[k].k = [{ t: b, v }]; } for (const s of SIDES) { const v = this.nogi[s].at(b); this.nogi[s].k = [{ t: b, v }]; } n.od(b); this.zlad = t;
    this.pose(b + .4, 'skkU', .3); this.noga(b + .4, 'skkU'); for (const s of SIDES) { n.ciag(b + .3, s, DLON, 1); n.ciag(b + .3, s, KORONA, .8); } this.pose(t - .25, lot(-.6, .4), .3); this.noga(t - .2, 'kucL'); this.pose(t, 'kucL', 0); this.pose(t + .12, 'skkW', .3); this.noga(t, 'kucL'); n.luz(t, .8, 1); n.ciag(t + .7, 'L', KORONA, 1); n.ciag(t + .7, 'R', BARK, .9); this.pose(t + 1.25, 'garda', .5);
  }
  /** Wiązanka, reflektor: nić podrywa go od razu, bez przysiadu, a w T spada z batutą w dół. */
  wzlot(T) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = [T]; this.begin(b, true); this.trwa = 'skok'; this.zlot = false; this.szer = 0; for (const s of SIDES) { n.ciag(b + .1, s, DLON, 1); n.ciag(b + .14, s, KORONA, 1); } this.pose(b + .30, 'skkT', 0, NIC); this.pose(b + .62, 'skkU', .3); n.ciag(b + 1.2, 'L', BARK, 1); this.pose(T - .7, 'skkU', .3); this.pose(T - .34, 'skkD', .3); n.luz(T - .6, .5, .8); this.key(T, this.local(P.skkB), 0, CIOS); this.pose(T + .07, 'skkF'); this.pose(T + .3, 'skkF'); n.ciag(T + .55, 'R', KORONA, 1); this.pose(T + .7, mixPose(P.skkF, P.salut, .5), .5); this.pose(T + 1.05, 'garda', .3); this.koniec = T + 1.1;
  }
  /** Wiązanka, bęben: wybija się w b + .3, w T uderza oburącz, a w T + 1 fala idzie na zewnątrz. */
  beben(T) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = [T, T + 1]; this.begin(b, true); this.trwa = 'beben'; this.zlot = false; this.szer = 1; this.pose(b + .3, { ...P.skkW, p: [0, 4.6, 0] }, .1); this.pose(b + .55, mixPose(P.skkT, P.bbU, .5), 0, NIC); for (const s of SIDES) { n.ciag(b + .45, s, LOKIEC, 1); n.ciag(b + .5, s, BARK, 1); n.ciag(b + .55, s, KOLANO, 1); } this.pose(b + .9, 'bbU', .3); this.pose(T - .30, { ...P.bbU, c: [.05, -.42, 0], hr: [-5.4, 17.2, -1.4], hl: [5.4, 17.2, -1.4] }, .2);
    this.key(T, this.local(P.bbB), 0, CIOS); this.pose(T + .08, { ...P.bbB, p: [0, 3.2, .2], c: [.05, .92, 0] }); this.pose(T + .35, { ...P.bbB, p: [0, 3.2, .2], c: [.05, .92, 0] }); for (const s of SIDES) { n.ciag(T + .62, s, DLON, 1); n.ciag(T + .66, s, KORONA, .7); } this.pose(T + .78, { ...P.bbB, p: [0, 5.2, -.2], c: [.05, .12, 0], hr: [-6.2, 10.4, 2.6], hl: [6.2, 10.4, 2.6], b: [-.75, .40, .52] }, .3, NIC); this.pose(T + 1.0, { ...P.bbB, p: [0, 3.9, .2], c: [.05, .64, 0], hr: [-6.6, 5.4, 3.0], hl: [6.6, 5.4, 3.0] }, 0); this.pose(T + 1.7, 'garda', .5); this.koniec = T + 1.7;
  }
  /** Bębny: jeden skok do chwili T, na zmianę prawą, lewą i oburącz; całe barki spadają za pięściami. */
  bebny(T, i, last) {
    if (!this.on) return; const n = this.nici, b = this.b, k = ['bnB', 'bnR', 'bnL'][i % 3], B = P[k], q = k === 'bnB' ? 0 : k === 'bnR' ? 1 : -1, U = { ...P.bnU, c: [.25 * q, -.36, -.14 * q], p: [.3 * q, 7.4, 0], hl: q > 0 ? [6.4, 13.6, 1.0] : P.bnU.hl, hr: q < 0 ? [-6.4, 13.6, 1.0] : P.bnU.hr, b: q < 0 ? [-.80, .58, .10] : P.bnU.b };
    this.T = [T]; this.begin(b, i > 0); this.trwa = 'bebny'; this.zlot = false; this.szer = 1; if (i) this.pose(b + .36, mixPose(P[['bnB', 'bnR', 'bnL'][(i - 1) % 3]], U, .3), .1); else this.pose(b + .42, { ...P.skkW, p: [0, 4.6, 0], c: [.2, .62, 0] }, .1); for (const s of SIDES) { n.ciag(b + .42, s, BARK, 1); n.ciag(b + .48, s, LOKIEC, 1); } this.pose(b + .74, mixPose(P.skkT, U, .6), 0, NIC); this.pose(T - .78, U, .3); n.luz(T - .5, .45, .8);
    this.pose(T - .30, { ...U, c: [.25 * q, -.50, -.14 * q], p: [.3 * q, 7.0, -.4] }, .1); this.key(T, this.local(B), 0, CIOS); this.pose(T + .09, { ...B, p: [B.p[0], B.p[1] - .3, B.p[2]], c: [B.c[0], B.c[1] + .10, B.c[2]] }); this.koniec = T + .4;
    if (last) { this.pose(T + .36, { ...B, p: [B.p[0], B.p[1] - .3, B.p[2]], c: [B.c[0], B.c[1] + .10, B.c[2]] }); for (const s of SIDES) { n.ciag(T + .66, s, BARK, 1); n.ciag(T + .7, s, KORONA, .7); } this.pose(T + .95, mixPose(B, P.garda, .6), .5, NIC); this.pose(T + 1.5, 'garda', .5); this.koniec = T + 1.6; }
  }
  /** Chór: wezwanie głosów, a potem każdy cios ma własny tor (tor z atakiem 'chor'). */
  chor(T0, count, every) {
    if (!this.on) return; const n = this.nici, b = this.b; this.seria(Array.from({ length: count }, (_, i) => T0 + i * every), (i) => ['pch', 'sko', 'bek'][i % 3]); this.tor0 = this.T; const g = T0 - 2.25;
    this.pose(b + .4, 'chL', .4); this.pose(Math.max(b + .75, g - .5), mixPose(P.chL, P.chH, .75), .5, NIC); this.pose(g - .05, 'chH', .3); for (const s of SIDES) { n.ciag(g - .55, s, DLON, 1); n.ciag(g - .45, s, BARK, .8); n.ciag(g - .3, s, KORONA, .8); }
  }
  /** Szeregi: wszystko jest znane z góry. t = pierwszy krok szeregu, potem co uderzenie następny, a po run on sam wpada w lukę. */
  szereg(T0, count, every, run) {
    if (!this.on) return; const n = this.nici, b = this.b; this.T = []; this.begin(b); this.trwa = 'szereg'; const s0 = Math.max(b, T0 - 4); this.wolno(s0 + .1); this.noga(b, 'ogZ');
    const krok = (t, up = .42) => { this.pose(t - up, 'szU', .15, NIC); this.pose(t - .14, { ...P.szU, c: [-.45, -.30, .12] }, .1); this.key(t, this.local(P.szD), 0, CIOS); this.pose(t + .16, 'szD', .1); n.ciag(t - up, 'R', DLON, 1); n.ciag(t - up + .06, 'R', BARK, .6); n.ciag(t + .02, 'L', KORONA, .6); };
    for (let i = 0; i < count; i++) {
      const t = T0 + i * every, s = i ? t - every + run + 3.2 : s0, go = t + run, end = go + 3.2;
      this.pose(s + .22, { ...P.kucL, c: [.1, .30, 0] }, .3); this.pose(s + .75, { ...P.szA, p: [0, 7.2, .4], c: [-.12, .16, 0] }, .5, NIC); this.pose(s + 1.45, 'szA', .3); n.ciag(s + .3, 'L', KORONA, 1); n.ciag(s + .3, 'R', KORONA, 1); n.ciag(s + .4, 'L', BARK, .8); this.noga(s + .1, 'szS'); this.noga(s + .55, i % 2 ? 'szBR' : 'szBL'); this.noga(s + 1.2, 'szS'); this.noga(s + 1.5, 'ogZ'); this.lad.push({ t: s + 1.5, to: go + .02 });
      if (!i) { this.pose(t - 1.6, 'szU', .3, NIC); n.ciag(t - 1.7, 'R', DLON, 1); this.pose(t - .5, 'szU', .1); krok(t); krok(t + 1); } this.pose(go - .62, { ...P.szU, p: [0, 7.6, -1.0], c: [-.55, -.34, .16] }, .2, NIC); n.ciag(go - .66, 'R', DLON, 1); n.ciag(go - .6, 'R', BARK, 1); this.pose(go - .12, { ...P.szU, p: [0, 7.0, -1.2], c: [-.65, -.30, .18] }, .1); // rozkaz i sam rusza za cięciem
      this.key(go + .16, this.local(P.szD), 0, CIOS); this.pose(go + .5, 'szR', .3); this.noga(go, 'ogZ'); this.noga(go + .3, 'szBR'); for (let j = 1; j <= 3; j++) { const v = go + j * 1.0; this.noga(v - .42, j % 2 ? 'szBR' : 'szBL'); this.noga(v, 'szS'); if (j < 3) { this.pose(v - .1, { ...P.szR, p: [0, 4.9, 1.8], c: [.65, .74, j % 2 ? -.04 : -.28] }, .2); this.pose(v + .4, 'szR', .2); n.ciag(v + .1, j % 2 ? 'L' : 'R', BARK, 1); n.ciag(v + .14, 'R', DLON, .8); } }
      if (i === count - 1) { this.pose(end + .1, 'szR', .2); this.pose(end + .42, 'psH', .4); this.noga(end + .1, 'szS'); this.noga(end + .4, 'psH'); this.pose(end + .85, mixPose(P.szA, P.garda, .4), .5); this.pose(end + 1.35, 'garda', .5); n.ciag(end + .3, 'R', BARK, 1); n.ciag(end + .8, 'L', KORONA, .8); this.lad.push({ t: end + .6, to: 1e9, krok: 'garda' }); }
    }
  }
  /** Fermata: bezruch na napiętych niciach aż do T - .5. pierwsza: pierwsza figura, po odskoku. */
  fermata(T, pierwsza) {
    if (!this.on) return; const n = this.nici, b = this.b, end = T - .5; this.T = []; this.begin(b, !pierwsza); this.trwa = 'fermata'; if (pierwsza) { this.wolno(end + .03); this.noga(b, 'ogZ'); this.pose(b + .4, mixPose(P.garda, P.kucL, .5), .4); this.pose(b + 1.05, 'feA', .6, NIC); this.pose(Math.max(b + 1.5, end - .7), 'feA', .1); }
    this.napiecie = [Math.max(b + .1, end - 2.6), end]; const a = pierwsza ? b + .8 : b; for (const s of SIDES) { n.trzymaj(a, end, s, DLON, .8); n.trzymaj(a + .1, end, s, KORONA, .7); n.trzymaj(a + .2, end, s, BARK, .5); } this.pose(end - .06, 'feB', .1);
  }
  /** Nici puszczają: rzuca się w pierwszy tor, na T tnie, a potem przelatuje przez całą figurę w czasie ile. nast: chwila następnego cięcia. */
  pusc(T, ile, nast) {
    if (!this.on || this.src !== 'fermata') return; const n = this.nici, b = this.b, e = T + ile; for (const k of CH) { const v = this.tory[k].at(b); this.tory[k].k = [{ t: b, v }]; } for (const s of SIDES) { const v = this.nogi[s].at(b); this.nogi[s].k = [{ t: b, v }]; } n.od(b); this.napiecie = null;
    n.luz(b, .3, 1); n.ciag(b + .26, 'R', DLON, 1); this.pose(b + .26, 'psN', .2); this.noga(b + .24, 'psN'); this.key(T, this.local(P.pspchB), 0, CIOS); this.pose(T + .14, 'pspchB'); this.noga(T, 'pspchB'); this.pose(T + ile * .46, 'smE', .6); this.noga(T + ile * .44, 'smD'); n.ciag(T + ile * .4, 'L', BARK, 1); this.pose(T + ile * .84, 'psbekB', .5); this.noga(T + ile * .8, 'psbekB'); n.ciag(T + ile * .8, 'R', BARK, 1); this.pose(e + .1, mixPose(P.psH, P.kucL, .5), .3); this.noga(e, 'kucL'); this.lad.push({ t: e, to: nast == null ? 1e9 : nast - .47, krok: nast == null ? 'garda' : 'lad' }); if (nast == null) { n.luz(e, .7, .9); n.ciag(e + .55, 'L', KORONA, .9); n.ciag(e + .55, 'R', KORONA, .9); this.pose(e + .5, mixPose(P.kucL, P.garda, .3), .4); this.pose(e + .95, 'garda', .4); }
  }
  /** Ukłon: nici prostują go, potem puszczają koronę i musi się zgiąć; próbuje podnieść głowę, a na koniec stawiają go z powrotem. */
  uklon(ile) {
    if (!this.on) return; const n = this.nici, b = this.b, k = ile / 4, t = (x) => b + x * k, III = this.o.phase === 3; this.T = []; this.begin(b); this.trwa = 'uklon'; this.napiecie = null;
    this.pose(t(.55), 'ukA', .7, NIC); n.ciag(t(.5), 'R', DLON, 1); n.ciag(t(.5), 'L', KORONA, .8); n.ciag(t(.5), 'R', KORONA, .8); this.pose(t(1.3), 'ukB', .8); n.luz(t(1.0), .8, .9); this.pose(t(1.9), 'ukC', .7); this.pose(t(2.25), { ...P.ukC, c: [.05, 1.20, 0] }, .3);
    this.pose(t(2.62), 'ukT', .4, NIC); n.ciag(t(2.55), 'L', BARK, III ? 1 : .7); this.pose(t(3.02), { ...P.ukC, p: [0, 5.8, -1.4], c: [-.04, 1.26, .04], g: [0, .36, .06] }, .4); n.luz(t(2.72), .45, 1); this.pose(t(3.3), { ...P.ukC, p: [0, 5.8, -1.4], c: [-.04, 1.24, .04], g: [0, .30, .06] }, .2);
    this.pose(t(3.85), { ...P.ukA, c: [.15, .10, .05], g: [0, -.24, 0], hl: [4.6, 11.4, 3.0] }, .5, NIC); for (const s of SIDES) { n.ciag(t(3.72), s, KORONA, 1); n.ciag(t(3.8), s, BARK, .7); } this.pose(b + ile + .5, 'garda', .6); const w = (s, o) => this.spot(this.o.pos, this.o.toPlayer(), o); this.step('R', t(.5), t(.9), w('R', [-1.5, 2.9, -.1]), null, 1.2); this.step('L', t(.95), t(1.4), w('L', [2.4, -2.4, .9]), null, 1.0); this.step('R', b + ile - .1, b + ile + .28, w('R', KROK.garda.R), null, 1.1);
  }
  /** Ogłuszenie na D ćwierćnut: nici wiotczeją, ciało osuwa się na kolana, dwa razy dłonie próbują je podnieść i upuszczają, za trzecim stawiają na nogi. */
  oglusz(D) {
    if (!this.on) return; const n = this.nici, b = this.b, t = (u) => b + u * D; this.T = []; this.nici.l = []; this.begin(b); for (const k of CH) this.tory[k].k = []; this.trwa = 'oglusz'; this.napiecie = null; this.wolno(-99); for (const s of SIDES) this.feet[s].stoi = [];
    this.pose(b, 'ogZ'); this.pose(t(.05), 'ogZ', .3); this.pose(t(.085), 'ogS', 1); this.pose(t(.118), 'ogK', .9); this.pose(t(.15), { ...P.ogK, p: [0, 4.1, -.2], c: [.08, 1.16, .05] }, 1); this.pose(t(.26), 'ogW', .5); this.pose(t(.345), 'ogK', .4); n.wiotkie(b, t(.36), 1); this.noga(b, 'ogZ'); this.noga(t(.05), 'ogZ'); this.noga(t(.115), 'ogK'); this.noga(t(.35), 'ogK');
    this.pose(t(.392), 'og1', .5, NIC); this.pose(t(.42), { ...P.og1, p: [-.8, 6.5, .1], c: [-.38, .28, .46] }, .4); this.noga(t(.40), 'og1'); this.noga(t(.42), 'og1'); n.ciag(t(.385), 'R', DLON, 1); n.ciag(t(.39), 'R', BARK, 1); n.trzymaj(t(.375), t(.42), 'R', DLON, .8); // pierwsza próba: tylko za prawą rękę
    this.pose(t(.452), 'ogK', .5); this.pose(t(.475), { ...P.ogW, p: [.2, 4.1, -.2], c: [-.04, 1.18, -.14] }, 1); this.pose(t(.58), 'ogK', .5); this.pose(t(.65), 'ogW', .4); this.noga(t(.45), 'ogK'); this.noga(t(.65), 'ogK'); n.wiotkie(t(.425), t(.665), 1);
    this.pose(t(.70), 'og2', .5, NIC); this.pose(t(.732), { ...P.og2, p: [.5, 7.5, 0], c: [.38, 0, -.36] }, .4); this.noga(t(.71), 'og2'); this.noga(t(.732), 'og2'); n.ciag(t(.69), 'L', DLON, 1); n.ciag(t(.69), 'L', BARK, 1); n.ciag(t(.695), 'R', DLON, .8); n.trzymaj(t(.68), t(.732), 'L', DLON, .8); n.trzymaj(t(.68), t(.732), 'L', KORONA, .6);
    this.pose(t(.768), 'ogP', .5); this.pose(t(.79), { ...P.ogP, p: [0, 3.9, .2], c: [.25, .86, .05] }, 1); this.pose(t(.865), 'ogP', .3); this.noga(t(.765), 'ogP'); this.noga(t(.875), 'ogP'); n.wiotkie(t(.737), t(.86), .9);
    this.pose(t(.915), mixPose(P.skkT, P.skkU, .35), .3, NIC); this.noga(t(.915), 'og3'); for (const s of SIDES) { n.ciag(t(.895), s, DLON, 1); n.ciag(t(.90), s, KORONA, 1); n.ciag(t(.905), s, BARK, 1); } this.pose(t(.955), mixPose(P.ukA, P.garda, .4), .3); this.noga(t(.95), 'ogZ'); this.pose(t(.997), 'garda', .1); this.noga(t(1), [KROK.garda.R, KROK.garda.L].map(([x, z, y]) => [x, .6, z, y, 0]));
  }
  /** Zamiana miejsc z cieniem: stopy i plany kroków przechodzą na drugą stronę razem z nim. */
  odbij() { const m = (w) => { if (w) { w.x = -w.x; w.z = -w.z; if (w.yaw != null) w.yaw += Math.PI; } }; for (const s of SIDES) { const f = this.feet[s]; f.at.negate(); f.yaw += Math.PI; m(f.from); for (const e of f.plan) m(e.w); for (const e of f.stoi ?? []) m(e.w); } if (this.krok?.at) { this.krok.at.negate(); this.krok.was.negate(); this.krok.yaw += Math.PI; } if (this.cel) this.cel = this.cel.clone().negate(); }

  // ---------- stopy
  /** Nogi z kluczy (lot, jazda), a w podanych odcinkach stopa stoi w świecie. */
  leci(b, dt, a, root) {
    const o = this.o, R = o.mesh.position, c = Math.cos(a), n = Math.sin(a), res = {}, up0 = (root - o.air) / S;
    while (this.lad.length && b >= this.lad[0].t) { const e = this.lad.shift(); if (e.to > b) for (const s of SIDES) this.feet[s].stoi.push({ a: b, b: e.to, w: this.spot(o.pos, o.angle, KROK[e.krok ?? 'lad'][s]) }); }
    if (this.zlad != null && b >= this.zlad && o.air < .1) { for (const s of SIDES) { const w = this.spot(o.pos, o.angle, KROK.lad[s]); this.feet[s].stoi.push({ a: this.zlad - .1, b: 1e9, w }); } this.zlad = null; }
    for (const s of SIDES) {
      const f = this.feet[s], [x, y, z, yaw, up] = this.nogi[s].at(b); let k = 0, w = null; for (const e of f.stoi) { const q = smooth((b - e.a) / .1) * (1 - smooth((b - e.b) / .16)); if (q > k) { k = q; w = e.w; } } let X = 0, Z = 0; if (w) { X = (w.x - R.x) / S; Z = (w.z - R.z) / S; const d = Math.hypot(X, Z); k *= 1 - smooth((d - 7) / 2.5); if (o.air > .02) k *= 1 - smooth(o.air / 1.2); }
      const px = w ? X * c - Z * n : 0, pz = w ? X * n + Z * c : 0, p = V(lerp(x, px, k), lerp(y - up0, .6 - root / S, k), lerp(z, pz, k)), wy = w ? wrap(w.yaw - a) : 0, down = k > .99; let h = lerp(up, 0, k), pal = 0; if (down) { h = pal = .85 * smooth((Math.hypot(px, pz) - 2.6) / 3.6) * smooth((-pz + 1.5) / 3); p.y += 1.2 * Math.sin(h) - .3 * (1 - Math.cos(h)); }
      f.plan = []; f.fly = false; f.skid = null; f.wolna = !down; f.at.set(R.x + (c * p.x + n * p.z) * S, 0, R.z + (-n * p.x + c * p.z) * S); f.yaw = a + lerp(yaw, wy, k); f.y = p.y + root / S; f.upNow = h; res[s] = { p, yaw: lerp(yaw, wy, k), up: h, pal, down };
    } return res;
  }
  spot(root, a, [x, z, yaw]) { const c = Math.cos(a), n = Math.sin(a); return { x: root.x + (c * x + n * z) * S, z: root.z + (-n * x + c * z) * S, yaw: a + yaw }; }
  /** Krok albo lot stopy: od t0 do t1, ląduje w w. air: gdzie jest w locie względem ciała [x, y, z, zadarcie] w jego układzie. */
  step(s, t0, t1, w, air, h = 1) { const { plan } = this.feet[s], e = plan.at(-1); if (e && e.t1 > t0) { e.t1 = t0; e.open = true; if (e.t0 >= t0) plan.pop(); } plan.push({ t0, t1, w, air, h }); }
  stance(l, k) { return Object.fromEntries(SIDES.map((s) => [s, this.spot(l.from, l.a, KROK[k][s])])); }
  leap(h0, D, d, l, k, tx) {
    const w = this.stance(l, k), lead = tx > 0 ? 'L' : 'R', push = lead === 'L' ? 'R' : 'L', a = l.a, c = Math.cos(a), n = Math.sin(a), dx = d.x * c - d.z * n, dz = d.x * n + d.z * c;
    this.step(lead, h0, h0 + D * .94, w[lead], [dx * 4.4, 2.8, dz * 4.4, .25], 1); this.step(push, h0 + D * .26, h0 + D + .08, w[push], [-dx * 4.0, 3.6, -dz * 4.0, 1.1], 1);
  }
  dash(t, l, k, last, atak = null, gap = 9, next = 9) {
    if (atak && gap > .6 && gap < 9) { const w = this.stance(l, k), h = gap > 1 ? .58 : .74; this.step('R', t - h, t - .44, w.R, null, 1.2); this.step('L', t - .52, t - .34, w.L, null, 1.2); }
    const hit = l.from.clone().addScaledVector(l.dir, l.len - l.slip), end = l.from.clone().addScaledVector(l.dir, l.len), long = l.slip > 2.2; if (this.tor0 !== this.T) { this.tor0 = this.T; const w = this.stance(l, k), b = this.b; this.step('R', b + .12, b + .48, w.R, null, 1.3); this.step('L', b + .52, Math.max(b + .85, t - 1.05), w.L, null, 1.3); }
    this.step('R', t - .27, t, this.spot(hit, l.a, [-1.5, long ? 5.0 : 5.8, -.15]), [-.7, 1.5, 4.6, -.3], 1); this.step('L', t - .14, t + (long ? .10 : Math.min(.42, next * .5)), this.spot(long ? hit : end, l.a, [2.6, long ? -4.2 : -3.0, 1.0]), [1.7, 1.7, -5.0, 1.1], 1);
    if (long) for (const [s, x, z, y] of [['R', -1.5, 5.0, -.15], ['L', 2.6, -4.2, 1.25]]) this.feet[s].skid = { t: t + .02, to: t + .95, x, z, yaw: y }; // po ostatnim pchnięciu hamuje poślizgiem na obu nogach
  }
  /** Obrót na palcach: jedna stopa stoi w miejscu, a druga wisi przy kolanie albo wyciąga się na cios; gdy ciało odjedzie, zamieniają się. */
  drobi(b, dt, a, root) {
    const o = this.o, R = o.mesh.position, c = Math.cos(a), n = Math.sin(a), res = {}, k = this.krok ??= { s: 'L', at: null, w: { R: 0, L: 0 }, wv: {}, was: R.clone() }, v = dt ? R.clone().sub(k.was).divideScalar(dt) : V(); k.was.copy(R); v.y = 0;
    let open = 0; for (const t of this.T) open = Math.max(open, 1 - smooth((Math.abs(b - t - .04) - .14) / .36)); const low = smooth((b - this.start) / .5);
    const d = k.at ? Math.hypot(k.at.x - R.x, k.at.z - R.z) / S : 9; if (d > 3.1) { k.s = k.s === 'R' ? 'L' : 'R'; k.at = R.clone().addScaledVector(v.clone().clampLength(0, 40), .05).setY(0); k.yaw = a; }
    for (const [s, x] of [['R', -1], ['L', 1]]) {
      const f = this.feet[s], on = s === k.s; if (!dt) k.w[s] = on ? 1 : 0; else { const ex = Math.exp(-52 * dt), x0 = k.w[s] - (on ? 1 : 0), m = ((k.wv[s] ?? 0) + 52 * x0) * dt; k.wv[s] = ((k.wv[s] ?? 0) - 52 * m) * ex; k.w[s] = (on ? 1 : 0) + (x0 + m) * ex; } const w = k.w[s], px = (k.at.x - R.x) / S, pz = (k.at.z - R.z) / S, X = px * c - pz * n, Z = px * n + pz * c, fx = x * lerp(1.7, 5.4, open), fy = lerp(4.6, 3.0, open), fz = lerp(1.5, -.6, open), up = lerp(.9 + .3 * open, .75 * low, w);
      const p = V(lerp(fx, X, w), lerp(fy, .6 + 1.2 * Math.sin(.75 * low), w) - root / S, lerp(fz, Z, w)); f.plan = f.plan.filter((e) => e.t0 > b); f.fly = false; f.wolna = w < .98; f.skid = null; f.at.set(R.x + (c * p.x + n * p.z) * S, 0, R.z + (-n * p.x + c * p.z) * S); f.yaw = a + x * .5 * (1 - w); f.y = p.y + root / S; f.upNow = up; res[s] = { p, yaw: x * .5 * (1 - w), up, pal: .75 * low * w, down: false };
    } return res;
  }
  /** Skok: stopy zostają na ziemi, dopóki ciało ich nie oderwie, w locie zwisają za nim, a lądują w policzonych miejscach. */
  wisi(b, dt, a, root, src) {
    const o = this.o, R = o.mesh.position, c = Math.cos(a), n = Math.sin(a), res = {}, air = root / S, fall = o.air < (this.airWas ?? 0); this.airWas = o.air; const w = smooth((air - .3) / 2.6), tuck = this.T.some((t) => b > t + .35 && b < t + 1) ? 1 : 0; if (w > .98) this.zlot = true;
    for (const [s, x] of [['R', -1], ['L', 1]]) {
      const f = this.feet[s]; f.plan.length = 0; f.skid = null; f.fly = false; f.wolna = air > .02; if (this.zlot && (w > .3 || !this.stoi)) { const q = this.spot(this.cel ?? R, a, KROK[this.szer ? 'beben' : 'lad'][s]); f.at.set(q.x, 0, q.z); f.yaw = q.yaw; } const sz = this.szer ? 1 : 0, t = sz ? [x * 5.2, 1.6, -.6] : [x * (.7 + .5 * tuck) + (s === 'L' ? .4 : 0), s === 'R' ? lerp(.1, 2.6, tuck) : lerp(-.6, 1.6, tuck), s === 'R' ? lerp(-.8, 1.2, tuck) : lerp(-2.2, -2.6, tuck)];
      const X = (f.at.x - R.x) / S, Z = (f.at.z - R.z) / S, p = V(lerp(X * c - Z * n, t[0], w), lerp(.6 - air, t[1], w), lerp(X * n + Z * c, t[2], w)), up = 1.25 * w * (fall && !tuck ? .7 : 1), yaw = wrap(f.yaw - a) * (1 - w); f.y = p.y + air; f.upNow = up; if (w < .01 && f.y < .7) { const h = .85 * smooth((Math.hypot(p.x, p.z) - 2.6) / 3.6) * smooth((-p.z + 1.5) / 3); p.y += 1.2 * Math.sin(h) - .3 * (1 - Math.cos(h)); res[s] = { p, yaw, up: h, pal: h, down: true }; } else res[s] = { p, yaw, up, pal: 0, down: false };
    } this.stoi = w < .3; if (w < .01) this.zlot = false; return res;
  }
  /** Gdzie stoi stopa w tej chwili (układ modelu). */
  feetNow(b, dt, a, root) {
    const o = this.o, R = o.mesh.position, c = Math.cos(a), n = Math.sin(a), res = {};
    for (const s of SIDES) {
      const f = this.feet[s], e = f.plan[0]; f.wolna = false; let up = 0, y = .6, down = true, pal = 0;
      if (e && b < e.t0 && !f.fly && e.t0 - b < .35 && Math.hypot(f.at.x - R.x, f.at.z - R.z) > 6.6 * S) e.t0 = b; // noga nie sięga już tak daleko: odrywa się wcześniej
      if (e && b >= e.t0) {
        if (!f.fly) { f.fly = true; f.from = { x: f.at.x, z: f.at.z, yaw: f.yaw, up: f.upNow ?? 0, y: f.y }; }
        const u = clamp((b - e.t0) / Math.max(.02, e.t1 - e.t0), 0, 1), g = f.from; down = false;
        if (e.air) { const [x, h, z, tilt] = e.air, s0 = smooth(u / .6), s1 = e.open ? 0 : smooth((u - .45) / .55), ax = R.x + (c * x + n * z) * S, az = R.z + (-n * x + c * z) * S; f.at.set(lerp(lerp(g.x, ax, s0), e.w.x, s1), 0, lerp(lerp(g.z, az, s0), e.w.z, s1)); y = lerp(lerp(g.y, h, s0), .6, s1); up = lerp(lerp(Math.max(g.up, .7 * (1 - s0)), tilt, s0), -.12, s1) * (1 - smooth((u - .9) / .1)); }
        else { const k = smooth(u); f.at.set(lerp(g.x, e.w.x, k), 0, lerp(g.z, e.w.z, k)); y = lerp(g.y, .6, k) + e.h * Math.sin(Math.PI * u); up = .5 * Math.sin(Math.PI * u) * (u < .5 ? 1 : -.5); }
        f.yaw = g.yaw + wrap((e.open ? a : e.w.yaw) - g.yaw) * smooth(u); if (u >= 1) { f.fly = false; f.plan.shift(); if (!e.open) { f.at.set(e.w.x, 0, e.w.z); f.yaw = e.w.yaw; y = .6; up = 0; down = true; } }
      }
      const k = f.skid; if (k && b >= k.t && !f.fly) { if (b > k.to || this.src !== 'seria') f.skid = null; else { const w = this.spot(R, a, [k.x, k.z, k.yaw]), q = dt ? 1 - Math.exp(-40 * dt) : 1; f.at.x += (w.x - f.at.x) * q; f.at.z += (w.z - f.at.z) * q; f.yaw += wrap(w.yaw - f.yaw) * q; } }
      const dx = f.at.x - R.x, dz = f.at.z - R.z, x = (dx * c - dz * n) / S, z = (dx * n + dz * c) / S, yaw = wrap(f.yaw - a);
      if (down) { const far = Math.hypot(x, z), h = .85 * smooth((far - 2.6) / 3.6) * smooth((-z + 1.5) / 3); up = h; pal = h; y = .6 + 1.2 * Math.sin(h) - .3 * (1 - Math.cos(h)); } // odległa tylna noga staje na palcach
      f.y = y; f.upNow = up; res[s] = { p: V(x, y - root / S, z), yaw, up, pal, down };
    } return res;
  }
  /** Garda: stopy stoją, aż ciało za bardzo się od nich oddali albo obróci; wtedy przestawia je po kolei. */
  shuffle(b, q) {
    const o = this.o, v = o.move, sp = Math.hypot(v.x, v.z), k = smooth((sp - 1.5) / 2.5), kr = smooth((Math.abs(this.av) - 1.2) / 1.5), dur = lerp(.24, .15, smooth((sp - 3) / 7)), lead = dur + .09;
    for (const [i, s] of SIDES.entries()) {
      const f = this.feet[s], other = this.feet[SIDES[1 - i]]; if (f.plan.length || other.plan.length && !(k > .5 && other.plan[0].t1 - b < .04 / q)) continue; const w = this.spot(o.mesh.position, o.angle + kr * this.av * dur, KROK.garda[s]); w.x += v.x * lead * k; w.z += v.z * lead * k;
      const d = Math.hypot(w.x - f.at.x, w.z - f.at.z), t = Math.abs(wrap(w.yaw - f.yaw)); if (d > .5 + .6 * k || t > .45 || f.y > .9) f.plan.push({ t0: b, t1: b + dur / q, w, air: null, h: 1.1 + .9 * k }); // w ruchu stopa ląduje przed ciałem, więc nie ślizga się i nie zostaje z tyłu
    }
  }
  /** Doskok przed atakiem. */
  hop(from, to, ile = .82) {
    if (!this.on) return; const o = this.o, b = this.b, p = o.prey.pos, d = to.clone().sub(from).setY(0), D = d.length(); const m = ile / .82; this.doskok = D > 2.5; if (!this.doskok) return; d.divideScalar(D); const a = Math.atan2(p.x - to.x, p.z - to.z), tx = d.x * Math.cos(a) - d.z * Math.sin(a), tz = d.x * Math.sin(a) + d.z * Math.cos(a);
    this.begin(b); this.skacze = true; this.trwa = null; /* poprzedni atak kończy się w tej samej klatce */ { const n = this.nici, s = tx > 0 ? 'L' : 'R'; n.ciag(b + .16, s, DLON, 1); n.ciag(b + .2, s, BARK, 1); n.ciag(b + .2, s, KORONA, .8); n.luz(b + .74 * m, .5, .9); } const J = mixPose(P.garda, lot(tx, tz), Math.min(1, .3 + D * .1)); this.pose(b + .19 * m, mixPose(P.kucL, J, .2), .3); this.pose(b + .47 * m, J, .3); this.pose(b + .82 * m, mixPose(P.kucL, P.garda, .45), .4); this.pose(b + .48 + .82 * m, 'garda', .5); this.leap(b + .14 * m, .64 * m, d, { from: to, a }, 'garda', tx);
  }
  /** Cel doskoku jeszcze się przesuwa: stopy lądują tam, gdzie naprawdę stanie. */
  popraw(to, a) { for (const s of SIDES) { const e = this.feet[s].plan.at(-1); if (e?.air) e.w = this.spot(to, a, KROK.garda[s]); }
  }

  // ---------- co klatkę
  pick() {
    const { o } = this, G = o.G; if (this.samo) return this.samo; if (this.trwa === 'takt' && !(o.hp <= 0)) return 'takt'; if (o.hp <= 0 || o.stunned && this.trwa !== 'oglusz' || o.held || G.ult?.active || o.rideA > .01 && this.trwa !== 'wahadlo') return null;
    if (this.trwa) return this.trwa; if (['seria', 'skok', 'beben', 'bebny'].includes(this.src) && o.pose === this.poza && this.b < this.koniec) return this.src; if (this.skacze && this.doskok) return 'hop'; return (o.pose === 'garda' || this.src) && o.air < .02 ? 'garda' : null; // krótki doskok i przerwa między atakami: garda z krokami, a nie stary układ
  }
  /** Ciało z kluczy w chwili b, a na to życie: puls w takt i lewa ręka, która cały czas dyryguje. */
  body(src, b) {
    const { o } = this, q = {}; if (src === 'takt') this.takt(b, q); else for (const k of CH) q[k] = src === 'garda' ? [...this.G0[k]] : this.tory[k].at(b);
    const f = b * TAU, pulse = (.5 + .5 * Math.cos(f)) ** 2, m = o.meter, hits = src === 'garda' || src === 'hop' || src === 'takt' ? [] : this.T; let calm = 1; for (const t of hits) calm = Math.min(calm, clamp((Math.abs(b - t - .05) - .15) / .35, 0, 1)); calm = smooth(calm); const w = src === 'garda' ? 1 : src === 'hop' ? .35 : src === 'seria' ? .9 * calm : 0, n = this.stan = this.nici.at(b, src === 'garda' ? 1 : src === 'takt' ? .7 : 0);
    q.hl[1] += w * (-1.25 * Math.cos(f) + .3 * Math.sin(f * 2)); q.hl[0] += w * 1.3 * Math.sin(b * TAU / m); q.hl[2] += w * .7 * Math.sin(f); // na każde uderzenie dłoń spada i odbija się w górę
    q.p[1] -= .34 * pulse * w; q.p[0] += (src === 'garda' ? .28 : .12 * w) * Math.sin(b * TAU / (m * 2)); q.c[1] += .035 * pulse * w; q.c[0] += .05 * w * Math.sin(b * TAU / m + .6); q.g[2] += .07 * w * Math.sin(b * TAU / m); q.g[1] += .05 * pulse * w;
    q.hr[1] += .32 * w * Math.sin(f - 1); q.b[0] += .10 * w * Math.sin(b * TAU / m - .8); q.b[1] += .09 * w * Math.sin(f - 1.4);
    { // nici: najpierw rusza to, co przywiązane, a luz pozwala ciału na chwilę opaść
      const { R, L, z } = n, crown = Math.max(R[0], L[0]), ost = o.phase === 3 ? 1.5 : 1, k = n.w * ost; q.hr[1] += .95 * R[1]; q.hr[0] -= .35 * R[1]; q.b[1] -= .30 * R[1]; q.er[1] += .7 * R[2]; q.hr[1] += .3 * R[2]; q.hl[1] += 1.2 * L[1]; q.hl[0] += .3 * L[1]; q.el[1] += .7 * L[2];
      q.c[2] += .17 * ost * (L[3] - R[3]) + .05 * ost * (L[1] - R[1]); q.c[0] += .10 * (R[3] - L[3]); q.p[0] += .30 * ost * (L[3] - R[3]); q.g[2] += .10 * (L[0] - R[0]); q.g[1] -= .20 * crown; q.c[1] -= .09 * crown; q.p[1] += .40 * crown;
      q.c[2] += .13 * k; q.c[0] += .12 * k; q.g[2] -= .12 * k; q.hl[0] += .5 * k; q.p[0] += .22 * k; // szarpie się z nicią
      q.p[1] -= .85 * z; q.c[1] += .15 * z; q.g[1] += .20 * z; q.hr[1] -= .9 * z; q.hl[1] -= 1.5 * z; q.b[1] -= .28 * z;
    }
    if (src === 'wahadlo' && o.rideA && o.ride) { const { vx, vz, c, s } = o.ride, k = o.rideA * (.35 * c + .30 * s * (1 - c)); q.c[1] += .9 * vz * k; q.c[2] -= .9 * vx * k; q.h[1] += .4 * vz * k; q.p[0] -= 1.2 * vx * k; q.p[2] -= 1.2 * vz * k; } // pęd wagi kładzie go w stronę lotu, a na końcu wahnięcia wyrzuca dalej
    this.drzy = 0; if (src === 'fermata' && this.napiecie) { const [a, e] = this.napiecie, d = this.drzy = b < e ? .25 + .75 * smooth((b - a) / Math.max(.3, e - a)) : 0, s = (w, f) => d * Math.sin(b * w + f); q.hr[0] += .14 * s(5.2, 0); q.hr[1] += .12 * s(6.3, 1); q.hl[0] += .14 * s(5.7, 2); q.hl[1] += .12 * s(4.7, .5); q.c[2] += .015 * s(4.9, 1.5); q.b[0] += .03 * s(6.1, .8); q.g[2] += .02 * s(5.4, 2.2); } // drżą nici, a ciało na nich wolno się napina
    if (this.opor.length && src !== 'garda' && src !== 'hop') { let d = 0; for (const [a, e, k] of this.opor) d = Math.max(d, k * smooth((b - a) / .3) * (1 - smooth((b - e) / .15))); d *= this.sila; if (d > .01) { this.drzy = Math.max(this.drzy, Math.min(1, d)); const s = (w, f) => d * Math.sin(o.G.time * w + f); q.hr[0] += .24 * s(13, 0); q.hr[1] += .19 * s(15.5, 1); q.hl[0] += .24 * s(14, 2); q.hl[1] += .19 * s(11.5, .5); q.c[2] += .033 * s(12, 1.5); q.c[1] += .020 * s(14.5, .3); q.g[2] += .045 * s(13.5, 2.2); q.b[0] += .06 * s(15, .8); q.p[0] += .08 * s(11, 1.1); } } // walczy z nićmi: napiera i ustępuje, a drżą tylko nici
    if (src === 'oglusz' || src === 'klek') { const h = Math.sin(o.G.time * 3.2), d = n.z; q.c[1] += .045 * d * h; q.p[1] += .10 * d * h; q.hl[0] += .16 * d * Math.sin(o.G.time * 1.7); }
    const j = this.jolt; q.c[1] -= .4 * j; q.p[1] -= .8 * j + o.sag; q.p[2] -= 1.0 * j; q.hr[1] += 1.4 * j; q.g[1] -= .15 * j; return q; // odbity cios odrzuca go w tył
  }
  controls(src, b, a, root) {
    const q = this.body(src, b), v = (k) => V(...q[k]), c = { P: v('p'), Qh: euler(q.h), Qc: euler(q.c), H: euler([q.g[0] + this.rel * (src === 'oglusz' || src === 'klek' || src === 'koniec' ? .2 : src === 'uklon' ? .5 : 1), q.g[1], q.g[2]]), hR: v('hr'), hL: v('hl'), bR: v('b').normalize(), eR: v('er').normalize(), eL: v('el').normalize() }; c.P.y -= (root - this.o.air) / S;
    if (src === 'wahadlo' && this.o.rideA) { const { T } = this.cialo.spine(c.P, c.Qh, c.Qc), h = grip(this.o).clone().sub(T).applyQuaternion(c.Qc.clone().invert()); c.hL.lerp(h, smooth(this.o.rideA)); this.trzyma = true; } else this.trzyma = false;
    c.bL = V(-c.bR.x * .7 + .25, c.bR.y * .6 + .3, Math.abs(c.bR.z) + .2).normalize(); for (const [k, s] of [['hR', -1], ['hL', 1]]) { if (k === 'hL' && this.trzyma) { c.bL.lerp(V(1, .35, .5), smooth(this.o.rideA)).normalize(); continue; } const h = c[k], fade0 = smooth((h.y + .6) / 1.4) * (1 - smooth((h.y - 4.6) / 1.4)), ax = 2.2 * fade0, az = 1.85 * fade0; if (fade0 > .05) { const d = Math.hypot(h.x / ax, h.z / az); if (d < 1) { const x = h.x / ax + s * .35 * (1 - d), z = h.z / az + .9 * (1 - d), l = Math.hypot(x, z) || 1; h.x = x / l * ax; h.z = z / l * az; } } } // dłoń omija tors
    return c;
  }
  /** Wygładzenie nowego planu kończy się przed najbliższym ciosem, żeby cios został ostry. */
  zdazy(T, b) { for (const t of this.T ?? []) if (t > b + .02) return clamp((t - b) * this.q * .75, .05, T); return T; }
  before() { if (this.on) this.cialo.before(); }
  after(dt) {
    if (!this.on) return; this.tempo(dt); if (this.zegar != null && this.samo === 'super') this.zegar += dt * 2.8; const { o, cialo } = this, b = this.b, a = o.yaw, root = o.mesh.position.y + o.rig.position.y, src = this.pick(), old = (cialo.keep(), cialo.read()); if (src === 'seria' || src === 'skok' || src === 'beben' || src === 'bebny') this.poza = o.pose; if (src === 'piruet' && this.src !== 'piruet') { this.start = b; this.krok = null; } const lata = src === 'skok' || src === 'beben' || src === 'bebny'; if (!lata) this.zlot = false; this.trwa = this.skacze = false; this.nici.act = o.phase;
    { const r = wrap(o.toPlayer() - a), w = clamp(r, -1.1, 1.1) * smooth((Math.PI - Math.abs(r)) / 1.2); this.rel += (w - this.rel) * (dt ? 1 - Math.exp(-22 * dt) : 1); } // głowa pilnuje gracza
    if (!dt) { this.jolt = o.jolt; this.joltV = 0; } else { const om = o.jolt > this.jolt ? 40 : 18, ex = Math.exp(-om * dt), x = this.jolt - o.jolt, m = (this.joltV + om * x) * dt; this.joltV = (this.joltV - om * m) * ex; this.jolt = o.jolt + (x + m) * ex; } // odbicie: ciało ugina się na sprężynie, bez skoku prędkości
    const prev = { x: flat(old), ...Object.fromEntries(ROT.map((k) => [k, old[k].clone()])) }; // z tego wynika prędkość starego układu przy powrocie do niego
    const was = this.src, entering = src && !was; if (entering) for (const s of SIDES) { const f = this.feet[s], p = old.foot[s].p, c = Math.cos(a), n = Math.sin(a), R = o.mesh.position; f.at.set(R.x + (c * p.x + n * p.z) * S, 0, R.z + (-n * p.x + c * p.z) * S); f.yaw = a + old.foot[s].yaw; f.y = p.y + root / S; f.upNow = old.foot[s].up; f.fly = false; f.skid = null; if (src === 'garda' || src === 'takt') f.plan = []; }
    if ((src === 'garda' || src === 'takt') && was !== src) for (const s of SIDES) { const f = this.feet[s]; f.skid = null; if (f.fly && f.plan[0]) { f.plan.length = 1; } else f.plan = []; }
    this.src = src; let c;
    if (!src) { c = old; this.stan = null; } else { this.av += (clamp(dt ? wrap(a - (this.aw ?? a)) / dt : 0, -9, 9) - this.av) * (dt ? 1 - Math.exp(-20 * dt) : 1); this.aw = a; if (src === 'garda' || src === 'takt' || src === 'scena') this.shuffle(b, this.q); c = this.controls(src, b, a, root); { const kreci = src === 'piruet' || src === 'seria' && this.atak && o.spin > .4 && b < this.T.at(-1) - .57; if (!kreci) this.krok = null; else this.start ??= b; c.foot = lata ? this.wisi(b, dt, a, root, src) : NOGI.includes(src) ? this.leci(b, dt, a, root) : kreci ? this.drobi(b, dt, a, root) : this.feetNow(b, dt, a, root); } for (const [s, x] of [['R', -1], ['L', 1]]) { const y = c.foot[s].yaw; c[`k${s}`] = V(x * .5 + Math.sin(y) * .75, .1, .4 + .75 * Math.cos(y * .8)).normalize(); } }
    if ((src !== was || src && this.zmiana) && this.out && dt) { // nowe źródło ruchu: różnica gaśnie, zachowując prędkość
      const x = flat(c), before = src ? { ...this.controls(src, b - dt / this.q, a, root), foot: c.foot, kR: c.kR, kL: c.kL } : this.oldWas ?? c, xb = before.x ?? flat(before), O = this.out, T = this.zdazy(src === 'seria' ? .22 : src && was ? .26 : .30, b), vt = (i) => (i < 27 || !src ? (x[i] - xb[i]) / dt : 0);
      const yaws = [27 + 3, 27 + 9]; this.fd = { t: 0, T, x: x.map((v, i) => { const d = O.x[i] + O.v[i] * dt - v; return yaws.includes(i) ? wrap(d) : d; }), v: x.map((_, i) => O.v[i] - vt(i)), q: ROT.map((k, i) => arr(turnOf(O.q[i].clone().multiply(c[k].clone().invert())))), w: ROT.map((k, i) => { const w = turnOf(c[k].clone().multiply(before[k].clone().invert())).divideScalar(dt); return arr(O.w[i].clone().sub(w)); }) };
    } this.oldWas = prev; this.zmiana = false;
    if ((src ? 1 : 0) !== this.n1) { this.n1 = src ? 1 : 0; this.n0 = this.n; this.nt = 0; } this.nt += dt / .28; this.n = this.out || !dt ? lerp(this.n0, this.n1, smooth(this.nt)) : this.n1; if (!dt) { this.fd = null; this.n = this.n0 = this.n1; }
    const F = this.fd; if (F) { F.t += dt; if (F.t >= F.T) this.fd = null; else { const x = flat(c); unflat(x.map((v, i) => v + (i < 27 ? rozped : fade)(F.x[i], F.v[i], F.T, F.t)), c); ROT.forEach((k, i) => { c[k] = fromTurn(V(...F.q[i].map((v, j) => rozped(v, F.w[i][j], F.T, F.t)))).multiply(c[k]); }); } }
    { const x = flat(c), O = this.out, v = O && dt ? x.map((u, i) => (u - O.x[i]) / dt) : x.map(() => 0), w = ROT.map((k, i) => (O && dt ? turnOf(c[k].clone().multiply(O.q[i].clone().invert())).divideScalar(dt) : V())); this.out = { x, v, q: ROT.map((k) => c[k].clone()), w }; { const d = V(v[6], v[7], v[8]).applyQuaternion(c.Qc).multiplyScalar(-.028).clampLength(0, .8); this.flop.lerp(d, dt ? 1 - Math.exp(-16 * dt) : 1); c.flop = this.flop; } }
    if (!src && !this.fd && this.n < .001) { cialo.plain(); cialo.staw = {}; return; } cialo.dt = dt; cialo.write(c, this.n);
  }
}
