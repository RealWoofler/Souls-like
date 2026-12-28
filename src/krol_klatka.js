/**
 * Ruchy Klatki (faza III) na szkielecie ze skórą. Jedno ciało, dwóch królów: Topielec to masa (garb, broń przy posadzce, prawy bark w dół),
 * Szermierz to zryw (prosty kark, bok do gracza, ostrze wycelowane). W każdym ataku jeden prowadzi, a drugi przejmuje w wybranej chwili:
 *   zamach: Topielec dźwiga, Szermierz rusza cięcie; wypad: Szermierz pcha, masa ściąga ostrze w posadzkę; skok: Szermierz wybija, broń ciągnie go w dół;
 *   kołowrót i łańcuch: masa kręci nim, Szermierz ją zatrzymuje i zawraca; grad i trójkąt: Szermierz, coraz bardziej ciągnięty w dół; wir i podłoga: szarpią się o wbitą broń.
 * Im mniej życia, tym częściej i mocniej ciało samo się szarpie, a luźne płyty odchodzą dalej. Tory, chwile i trafienia liczy krol.js.
 */
import * as THREE from 'three';
import { luk } from './krol_topielec.js?v=a45a8ec4';
import { islands } from './krol_cialo.js?v=a45a8ec4';
import { A } from './krol_sceny.js?v=a45a8ec4';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const CIALO = ['p', 'h', 'c', 'g'], mix = (a, b, k) => a.map((v, j) => lerp(v, b[j], k));

export const KL = {
  // stanie: prawa strona wisi pod bronią (Topielec), lewa dłoń ściska pękniętą pierś, żeby się nie rozeszła
  stoi: { p: [-.4, 8.5, .1], h: [.08, .03, .04], c: [-.28, .24, .17], g: [0, .02, .08], w: [-5.0, 6.1, 1.8], b: [-.68, -.46, .57], m: [-2.8, 0, 0], hl: [1.6, 9.3, 4.2], er: [-.9, -.2, -.7], el: [.55, -1, -.35] },
  // szarpnięcie Szermierza: kark i pierś prosto, ostrze odrywa się od posadzki
  zrywa: { p: [.1, 8.95, -.1], h: [-.10, -.04, 0], c: [-.50, -.12, -.06], g: [0, -.10, -.03], w: [-4.6, 8.8, 2.8], b: [-.56, .30, .77], m: [-2.8, .3, 0], hl: [4.4, 9.6, 1.6], er: [-.9, -.3, -.5], el: [1, -.2, -.4] },
  // krok: nogi i lewa ręka rwą się do gracza, broń wlecze się za nim
  idzie: { p: [.2, 8.5, .5], h: [.12, .06, .04], c: [.42, .28, .20], g: [0, -.12, -.08], w: [-6.2, 6.0, .4], b: [-.90, -.40, -.18], m: [-2.8, .6, 0], hl: [3.4, 9.6, 5.6], er: [-.9, .1, -.4], el: [1, -.4, -.1] },
  garda: { p: [-.2, 8.0, -.2], h: [-.34, .02, 0], c: [-.62, .16, .10], g: [0, -.04, .02], w: [-3.4, 8.2, 2.9], b: [-.46, .34, .82], m: [-2.9, 0, 1], hl: [2, 8, 3], er: [-.9, -.2, -.5], el: [.9, -.4, -.2] },
  // wypad: naciągnięty jak łuk, ostrze na wysokości oczu; ręka i bark idą na całą długość, a potem masa zwala ostrze w posadzkę
  mierzy: { p: [-1.1, 7.7, -1.2], h: [-.75, -.02, 0], c: [-1.20, -.16, .05], g: [0, .02, 0], w: [-4.3, 13.2, -2.0], b: [.20, -.10, .97], m: [3.0, .2, 1], hl: [1, 12, 3], er: [-1, .25, -.3], el: [.9, -.5, .2] },
  pcha: { p: [.1, 6.5, 1.9], h: [.45, .30, 0], c: [1.00, .42, -.06], g: [0, 0, 0], w: [-.6, 9.8, 8.4], b: [.0, -.05, 1], m: [3.0, 2.0, 0], hl: [5.4, 10.8, -3.2], er: [-.9, -.2, -.2], el: [1, .1, -.4] },
  zwala: { p: [.1, 6.7, 1.5], h: [.25, .26, .04], c: [.45, .78, .10], g: [0, -.22, 0], w: [-2.0, 5.2, 6.0], b: [-.16, -.36, .92], m: [-2.8, .8, 0], hl: [4.4, 6.6, 2.6], er: [-.9, -.3, -.4], el: [1, -.1, -.4] },
  // zryw: ciało już leci, a ostrze orze posadzkę za nim
  zbiera: { p: [-.9, 7.0, 0], h: [-.10, .10, .06], c: [-.35, .20, -.20], g: [0, 0, 0], w: [-5.2, 6.2, .4], b: [-.86, -.34, .10], m: [-2.8, .4, 0], hl: [4.8, 8.6, 2.6], er: [-.9, .1, -.5], el: [1, -.2, -.3] },
  sunie: { p: [.8, 7.0, 0], h: [.10, .08, -.10], c: [-.15, .12, -.46], g: [0, -.02, -.12], w: [-6.0, 7.6, -.4], b: [-.88, -.40, -.10], m: [-2.8, 1.0, 0], hl: [6.0, 11.4, 1.2], er: [-.9, .1, -.4], el: [1, .1, -.3] },
  siada: { p: [-.8, 6.6, -.1], h: [-.25, .06, .06], c: [-.55, .22, .24], g: [0, 0, .04], w: [-5.3, 6.8, 1.8], b: [-.80, -.20, .56], m: [-2.8, .6, 0], hl: [4.2, 8.0, 3.2], er: [-.9, -.1, -.5], el: [1, -.2, -.4] },
  zbieraP: { p: [.9, 7.0, 0], h: [.10, .10, -.06], c: [.45, .20, .20], g: [0, 0, 0], w: [1.6, 6.8, 4.6], b: [.90, -.30, .32], m: [-2.8, .4, 0], hl: [5.6, 9.4, -.4], er: [-.7, -.6, .2], el: [1, 0, -.4] },
  sunieP: { p: [-.8, 7.0, 0], h: [0, .08, .10], c: [.55, .12, .46], g: [0, -.02, .12], w: [2.2, 8.4, 4.2], b: [.92, -.36, -.10], m: [-2.8, .8, 0], hl: [5.8, 11.2, -1.8], er: [-.7, -.6, .2], el: [1, .1, -.4] },
  siadaP: { p: [.8, 6.6, -.1], h: [.20, .06, -.06], c: [.60, .22, -.22], g: [0, 0, -.04], w: [1.0, 7.2, 5.0], b: [.80, -.14, .58], m: [-2.8, .4, 0], hl: [5.0, 9.0, 1.0], er: [-.7, -.6, .1], el: [1, -.1, -.4] },
  zbieraF: { p: [0, 7.0, .2], h: [-.15, .20, 0], c: [-.35, .42, 0], g: [0, -.12, 0], w: [-4.8, 6.4, -1.4], b: [-.55, -.40, -.73], m: [-2.8, .2, 0], hl: [3.4, 7.8, 4.6], er: [-.9, .1, -.5], el: [1, -.2, -.2] },
  sunieF: { p: [0, 6.8, 1.4], h: [-.05, .36, 0], c: [-.15, .72, 0], g: [0, -.10, 0], w: [-4.4, 7.2, -1.6], b: [-.40, -.28, -.87], m: [-2.8, .4, 0], hl: [2.8, 9.0, 6.6], er: [-.9, .2, -.4], el: [1, -.2, 0] },
  siadaF: { p: [0, 6.8, -.3], h: [-.25, .06, 0], c: [-.55, .16, .10], g: [0, 0, 0], w: [-5.2, 7.0, 1.4], b: [-.82, -.16, .55], m: [-2.8, .2, 0], hl: [4.4, 8.4, 2.6], er: [-.9, -.1, -.5], el: [1, -.2, -.4] },
  // trójkąt: start sprintera na trzech punktach, broń z tyłu; w przelocie ostrze zostaje i dogania go cięciem
  start3: { p: [0, 7.5, -.6], h: [-.10, .40, 0], c: [-.35, .92, .10], g: [0, -.45, 0], w: [-4.6, 8.2, -1.4], b: [-.34, .16, -.92], m: [-2.8, .4, 0], hl: [1.8, 2.6, 5.2], er: [-.9, .4, -.3], el: [1, -.1, -.1] },
  biegnie: { p: [0, 6.6, 1.8], h: [.05, .42, 0], c: [-.10, .86, 0], g: [0, -.10, 0], w: [-4.8, 8.0, -.6], b: [-.50, .06, -.86], m: [-2.8, .8, 0], hl: [2.4, 8.2, 7.2], er: [-.9, .3, -.3], el: [1, -.2, 0] },
  mijaP: { p: [-.2, 6.8, 1.0], h: [.10, .14, 0], c: [-.45, .26, .16], g: [0, 0, 0], w: [-6.2, 7.6, 3.2], b: [-.86, .02, .50], m: [-2.8, 1.4, 0], hl: [5.2, 10.2, -1.2], er: [-.9, -.1, -.4], el: [1, 0, -.4] },
  mijaL: { p: [.4, 6.8, 1.0], h: [.40, .14, 0], c: [.95, .26, -.16], g: [0, 0, 0], w: [3.2, 7.8, 5.2], b: [.94, .02, .10], m: [-2.8, 1.4, 0], hl: [5.0, 11.4, -2.6], er: [-.6, -.7, .2], el: [1, .1, -.4] },
  // trójkąt, koniec: Szermierz prosto jak na koronacji, drzewcem w posadzkę
  berlo: { p: [0, 9.1, -.2], h: [-.10, -.06, 0], c: [-.25, -.24, 0], g: [0, -.14, 0], w: [-2.6, 13.6, 3.0], b: [-.06, 1, .02], m: [-2.8, -1.6, 0], hl: [4.8, 13.4, 1.6], er: [-1, -.3, -.1], el: [1, -.3, -.2] },
  berloW: { p: [0, 7.9, .3], h: [0, .10, 0], c: [.10, .34, .06], g: [0, .02, 0], w: [-2.4, 7.6, 4.2], b: [-.06, 1, .03], m: [-2.8, -1.6, 0], hl: [4.4, 6.2, 3.0], er: [-1, -.4, -.2], el: [1, -.2, -.4] },
  // kołowrót: przeciwwaga dla broni, najpierw ciasno i prosto, potem masa wyciąga go na całą długość rąk
  rozkreca: { p: [.6, 7.6, -.2], h: [.45, .08, 0], c: [1.05, .22, -.10], g: [0, 0, 0], w: [3.4, 8.0, 4.4], b: [.95, -.18, .10], m: [-2.9, .4, 1], hl: [2, 8, 3], er: [-.6, -.7, .2], el: [.9, -.4, -.3] },
  wiruje: { p: [.4, 8.2, 0], h: [.10, 0, -.04], c: [-.30, .02, -.14], g: [0, 0, 0], w: [-5.2, 9.4, 1.8], b: [-.98, .04, .16], m: [-2.9, .6, 1], hl: [2, 8, 3], er: [-.9, -.2, -.4], el: [.9, -.4, .2] },
  wiruje2: { p: [1.3, 7.4, -.3], h: [.20, 0, -.16], c: [-.20, .06, -.46], g: [0, 0, .20], w: [-6.6, 8.0, .8], b: [-1, -.06, .06], m: [-2.9, 2.6, 0], hl: [6.0, 9.6, -1.6], er: [-.9, -.1, -.3], el: [1, 0, -.4] },
  mlot: { p: [-.2, 8.9, -.5], h: [-.15, -.12, 0], c: [-.35, -.30, .10], g: [0, .06, 0], w: [-2.4, 16.2, -.6], b: [-.30, .60, -.74], m: [-4.6, .6, 1], hl: [1, 13, 1], er: [-1, .1, -.4], el: [1, -.5, -.1] },
  wali: { p: [0, 6.8, 1.3], h: [.10, .26, 0], c: [.20, .86, -.04], g: [0, -.26, 0], w: [-.9, 5.4, 6.0], b: [.06, -.42, .90], m: [-2.7, .4, 1], hl: [1, 6, 4], er: [-.9, -.2, -.4], el: [.9, -.2, -.4] },
  // skok: przysiad, wybicie na całą długość, wygięty w łuk z bronią w jednej ręce, a potem broń ściąga go głową w dół
  przysiad: { p: [0, 6.0, -.5], h: [-.10, .26, 0], c: [-.35, .66, .08], g: [0, -.40, 0], w: [-4.4, 6.0, -.6], b: [-.50, -.30, -.81], m: [-2.8, 0, 0], hl: [3.6, 4.4, 4.2], er: [-.9, .1, -.5], el: [1, 0, -.3] },
  wybija: { p: [0, 9.2, .2], h: [0, -.14, 0], c: [.20, -.30, -.10], g: [0, -.20, 0], w: [-4.0, 8.8, -1.6], b: [-.34, -.80, -.50], m: [-2.8, 1.0, 0], hl: [2.4, 17.2, 2.0], er: [-1, 0, -.3], el: [1, .1, -.2] },
  szczyt: { p: [0, 8.7, 0], h: [-.10, -.24, 0], c: [-.45, -.48, .10], g: [0, .30, 0], w: [-4.0, 16.4, -2.2], b: [-.30, .60, -.74], m: [-2.8, 1.0, 0], hl: [2.6, 13.4, 6.4], er: [-1, .2, -.3], el: [1, -.3, 0] },
  ciagnie: { p: [0, 8.8, -.6], h: [0, .80, 0], c: [.45, 1.16, -.06], g: [0, -.40, 0], w: [-1.0, 5.4, 5.8], b: [.02, -.78, .62], m: [-2.8, 1.2, 0], hl: [5.0, 10.6, 1.2], er: [-.9, .1, -.3], el: [1, .4, -.2] },
  wbitySkok: { p: [0, 5.9, .4], h: [.05, .34, 0], c: [.20, 1.00, 0], g: [0, -.30, 0], w: [-1.0, 4.6, 5.6], b: [.04, -.40, .91], m: [-2.8, .4, 0], hl: [4.0, 1.9, 4.2], er: [-.9, .1, -.4], el: [1, .3, -.2] },
  // grad: na zmianę dłoń i drzewce wybijają płyty; tułów kręci się za każdym rzutem
  lewaT: { p: [.4, 8.2, -.5], h: [.25, 0, 0], c: [.80, -.08, -.10], g: [0, 0, 0], hl: [5.4, 13.6, -1.8], el: [1, .2, -.4] },
  lewaR: { p: [-.2, 7.9, .7], h: [-.25, .10, 0], c: [-.75, .28, .06], g: [0, 0, 0], hl: [1.4, 11.0, 7.9], el: [1, -.2, 0] },
  prawaT: { w: [-5.4, 12.6, -1.8], b: [-.60, .50, -.62], m: [-2.8, -.4, 0], er: [-1, .2, -.4] },
  prawaR: { w: [-1.0, 9.8, 7.4], b: [.30, .46, .84], m: [-2.8, -.4, 0], er: [-.9, -.3, -.1] },
  // łańcuch: masa kręci nim jak młotem, broń w prawej jest przeciwwagą; w połowie Szermierz zapiera się i szarpie z powrotem
  zarzuca: { p: [-.4, 7.9, -.4], h: [-.20, .06, 0], c: [-.55, .20, .10], g: [0, 0, 0], w: [-4.8, 8.6, -1.6], b: [-.55, .10, -.83], m: [-2.8, .4, 0], hl: [3.8, 9.8, 5.6], er: [-.9, .1, -.5], el: [1, -.2, -.1] },
  kreci: { p: [0, 7.6, -1.5], h: [-.12, -.08, 0], c: [-.50, -.10, .08], g: [0, .10, 0], w: [-4.4, 10.8, -3.6], b: [-.30, .20, -.93], m: [-2.8, .8, 0], hl: [.6, 9.4, 6.0], er: [-1, .1, -.4], el: [1, -.4, 0] },
  zawraca: { p: [.3, 7.0, -2.3], h: [.40, -.10, 0], c: [.75, -.02, -.16], g: [0, .06, 0], w: [-4.6, 7.4, 2.6], b: [-.66, -.52, .54], m: [-2.8, .8, 0], hl: [1.8, 8.6, 4.4], er: [-1, -.1, -.4], el: [1, -.2, -.4] },
  biczT: { p: [.4, 8.4, -.9], h: [.35, -.06, 0], c: [1.00, -.22, -.08], g: [0, .02, 0], w: [-2.6, 8.6, 4.6], b: [-.30, .40, .86], m: [-2.8, .4, 0], hl: [4.6, 14.6, -3.2], er: [-.9, -.4, -.2], el: [1, .2, -.3] },
  bicz: { p: [-.1, 7.0, 1.7], h: [-.25, .24, 0], c: [-.70, .58, .06], g: [0, -.10, 0], w: [-5.4, 8.0, -1.4], b: [-.72, .06, -.69], m: [-2.8, .4, 0], hl: [1.6, 7.4, 8.4], er: [-.9, .1, -.5], el: [1, -.1, 0] },
  // odrzut: obejmuje się rękami, żeby się nie rozpaść, i rozrywa na całą szerokość
  tuli: { p: [0, 7.5, -.2], h: [0, .12, 0], c: [.05, .56, 0], g: [0, .30, 0], w: [.9, 9.8, 4.6], b: [.30, .94, -.10], m: [-2.8, -1.0, 0], hl: [-1.6, 9.2, 4.0], er: [-.9, -.6, .2], el: [.9, -.6, .3] },
  rozrywa: { p: [0, 9.0, -.3], h: [0, -.12, 0], c: [0, -.42, 0], g: [0, .16, 0], w: [-6.6, 12.8, .2], b: [-.72, .69, .05], m: [-2.8, .6, 0], hl: [6.8, 13.0, .2], er: [-1, -.1, -.3], el: [1, -.1, -.3] },
  opada: { p: [-.1, 7.7, .2], h: [.05, .20, .03], c: [.10, .76, .12], g: [0, .16, .06], w: [-3.9, 4.8, 3.4], b: [-.62, -.32, .72], m: [-2.8, 0, 0], hl: [3.6, 4.2, 4.0], er: [-.9, 0, -.5], el: [1, 0, -.4] },
  // wcielenia: ciało rozchodzi się na boki i dwaj królowie z niego wychodzą
  rozdarty: { p: [0, 8.6, -.4], h: [.20, -.10, 0], c: [-.20, -.34, .16], g: [0, .34, -.14], w: [-6.4, 9.6, 1.8], b: [-.60, -.50, .62], m: [-2.8, .4, 0], hl: [6.0, 14.0, -.8], er: [-1, -.1, -.3], el: [1, .1, -.3] },
  // wir toni: broń w posadzce, miesza nią wodę całym ciałem, a potem wyrywa ją jak miecz z kamienia
  nadW: { p: [0, 8.7, -.4], h: [-.10, -.10, 0], c: [-.30, -.20, .06], g: [0, .26, 0], w: [-2.6, 15.8, 1.6], b: [.16, -1, .24], m: [4.4, -.6, 1], hl: [1, 13, 3], er: [-1, -.1, -.9], el: [1, -.5, -.3] },
  miesza: { p: [0, 7.4, -.2], h: [0, .16, 0], c: [0, .52, 0], g: [0, -.10, 0], w: [-.7, 9.2, 4.4], b: [0, -1, .06], m: [2.4, -1.0, 1], hl: [1, 6, 4], er: [-.8, -.7, -.3], el: [.8, -.7, -.3] },
  wyrywa: { p: [0, 9.1, -1.0], h: [-.20, -.16, 0], c: [-.60, -.38, .10], g: [0, .04, 0], w: [-4.6, 15.6, .8], b: [-.10, -.86, .50], m: [4.4, -1.0, 1], hl: [1, 13, 3], er: [-1, 0, -.7], el: [.9, -.7, .1] },
  // podłoga: prawa trzyma wbitą broń, a lewa pięść bije w posadzkę; po każdym uderzeniu zapada się krąg
  wbitaP: { p: [-.2, 6.4, -.2], h: [-.10, .20, 0], c: [-.45, .52, .10], g: [0, -.20, 0], w: [-3.6, 7.6, 3.6], b: [-.10, -1, .06], m: [-2.8, -.8, 0], hl: [3.4, 14.4, 1.4], er: [-1, .1, -.3], el: [1, .1, -.3] },
  bijeP: { p: [.3, 5.7, .3], h: [.10, .32, 0], c: [.25, 1.00, -.08], g: [0, -.40, 0], w: [-3.4, 7.0, 3.8], b: [-.14, -1, .02], m: [-2.8, -.8, 0], hl: [1.9, 1.9, 5.4], er: [-1, .3, -.2], el: [1, .2, -.2] },
  // ogłuszenie: pierś otwarta, kolano, dwie próby wstania
  cofa: { p: [.5, 8.0, -1.4], h: [.15, -.10, -.04], c: [.30, -.40, -.20], g: [0, .10, -.20], w: [-5.6, 11.0, .6], b: [-.70, .70, .10], m: [-2.8, -1.0, 0], hl: [6.0, 11.6, -.6], er: [-1, -.1, -.3], el: [1, 0, -.4] },
  kleka: { p: [.4, 4.6, -1.2], h: [.05, .14, .04], c: [-.10, .58, .14], g: [0, .50, .10], w: [-3.2, 7.8, 3.2], b: [-.10, 1, .02], m: [-2.8, -2.4, 0], hl: [1.3, 7.0, 3.6], er: [-1, -.2, -.3], el: [1, -.5, -.1] },
  probuje: { p: [.1, 6.3, -.6], h: [-.10, .02, 0], c: [-.45, .02, .06], g: [0, -.20, 0], w: [-3.4, 9.4, 3.2], b: [-.10, 1, .02], m: [-2.8, -3.0, 0], hl: [4.2, 7.6, 1.8], er: [-1, -.4, -.2], el: [1, -.2, -.4] },
  sciagniety: { p: [.6, 4.2, -.9], h: [.10, .24, .06], c: [.15, .90, .22], g: [0, .56, .14], w: [-3.0, 6.6, 3.6], b: [-.16, 1, .10], m: [-2.8, -1.8, 0], hl: [2.8, 1.8, 4.0], er: [-1, .1, -.3], el: [1, .2, -.3] },
  wstaje: { p: [-.1, 7.8, .2], h: [-.10, .06, 0], c: [-.40, .20, .08], g: [0, -.14, 0], w: [-3.6, 9.8, 3.0], b: [-.14, 1, .04], m: [-2.8, -3.6, 0], hl: [3.8, 7.4, 2.8], er: [-1, -.4, -.2], el: [1, -.2, -.4] },
};
export const ROZSTAW_T = { czeka: [[-1.9, -.5, -.35], [1.6, .9, .25]], garda: [[-2.8, -1.7, -.75], [2.1, 2.0, .15]] };

/** Zamach Klatki: łuk Topielca, ale barki wyprzedzają broń znacznie bardziej, kark jest prosty, a ostrze spada z góry skosem do posadzki. */
export function lukT(f, dir, lead = 0) {
  const q = luk(f, dir, lead * 2), u = clamp((f * dir + 2.3) / 4.6, 0, 1), up = (1 - u) ** 2; return { ...q, p: [q.p[0], q.p[1] + .35 - .3 * u, q.p[2]], c: [q.c[0], q.c[1] * lerp(.35, 1.1, u), q.c[2]], w: [q.w[0], q.w[1] + 2.2 * up, q.w[2]], b: [q.b[0], q.b[1] + .5 * up - .14 * u, q.b[2]] };
}

export const Klatka = {
  /** Czy to Klatka i czy może zacząć nowy ruch. */
  kl(air = false) { return this.gotowy(air, 'T'); },
  /** Lewa dłoń: na drzewcu w miejscu two albo wolna od tej chwili. */
  chwyt(c, two) { const m = c.tor.m.k[0].v; if (m[2] < .3 || m[0] * two < 0) this.pusc(two); },
  wolna(c) { const m = c.tor.m.k[0].v; if (m[2] > .3) this.pusc(m[0]); },
  /** Ile z siebie już stracił w tej fazie: 0 na początku, 1 przy śmierci. */
  rozpad() { const K = this.K; return clamp(1 - K.hp / (K.maxHp * K.limits[2]), 0, 1); },

  // ---------- stanie, krok, szarpanie się
  /** Szarpnięcia: Szermierz wyrywa się do pionu, a masa powoli ściąga go z powrotem. Częściej i mocniej, gdy ubywa życia. */
  szarpie(dt) {
    const r = this.rozpad(), P = lerp(4.2, 2.6, r), s = this.szarp ??= { t: 2, n: 0 }; s.t += dt; if (s.t > P) { if (this.cue && !this.cue.nogi) s.t = P; else { s.t = 0; s.n++; } } // w trakcie ciosu się nie zaczyna
    const u = smooth(s.t / .55) * (1 - smooth((s.t - .85) / 1.1)); return { u, r, k: u * lerp(.55, 1, r), bok: s.n % 2 ? 1 : -1 }; // długie przeciąganie: jeden bierze ciało na siebie, trzyma i powoli je oddaje
  },
  standT(dt) {
    const K = this.K, sz = this.sz ?? { k: 0 }, go = smooth((K.move.length() - .5) / 3.5), G = K.pose === 'garda', u = sz.k * (G ? .45 : .9) * (1 - go * .6), a = this.local(G ? KL.garda : K.aud ? A.stoi : KL.stoi), b = this.local(KL.zrywa), i = this.local(KL.idzie), om0 = 6.5 * (G ? 1.25 : 1), RATE = { p: 1.1, h: 1.1, c: 1, g: 1.1, w: .72, b: .62, m: .8, hl: .85, er: 1, el: 1 };
    for (const k of Object.keys(this.cur)) { const om = om0 * RATE[k], e = Math.exp(-om * dt); this.cur[k] = this.cur[k].map((v, j) => { let to = lerp(k === 'm' && G ? a[k][j] : lerp(a[k][j], b[k][j], u), i[k][j], go); if (k === 'm' && j === 0 && this.cur.m[2] >= .02 && Math.sign(to) !== Math.sign(v)) to = v; const x = v - to, m = this.vel[k][j] + om * x; this.vel[k][j] = (this.vel[k][j] - om * m * dt) * e; return to + (x + m * dt) * e; }); }
    if (this.cur.m[2] < .02) this.cur.m[0] = lerp(a.m[0], i.m[0], go); else if (Math.sign(this.cur.m[0]) !== Math.sign(a.m[0])) this.cur.m[2] = Math.max(0, this.cur.m[2] - dt * 4);
    // krok: na prawej nodze ciało opada (ciągnie ją masa), z lewej wyrywa się do przodu
    const [R, L] = K.feet.map((f) => Math.sin(Math.PI * Math.min(1, f.t))), t = K.G.time, o = Math.sin(t * 1.3), q = 1 - go, z = this.wlecze = (this.wlecze ?? 0) + ((L - R) - (this.wlecze ?? 0)) * (1 - Math.exp(-6 * dt));
    this.plus = { p: [(R - L) * .28 * go, go * (L * .65 - R * .12 - .38) + o * .06 * q, go * L * .3], h: [(R - L) * .20 * go, 0, (R - L) * .06 * go], c: [z * .26 * go, go * (.10 * R - .05 * L) + o * .02 * q, go * .07 * R + Math.sin(t * .8) * .015 * q], hl: [z * .3 * go, go * L * .6 + o * .06 * q, z * 1.2 * go] };
  },

  // ---------- zamach: Topielec dźwiga broń od posadzki, na końcu zapowiedzi Szermierz naciąga ciało jednym szarpnięciem
  zbieraT(side, wind, hold, aim) {
    if (!this.kl()) return; if (this.K.aud) { this.zbieraA(side, wind, hold, aim); return; } const c = this.start('zbiera', ['zamL', 'zamP'], wind + hold + .3, { frame: aim, side }), f = -side * 2.3, q = lukT(f, side), x = side; this.chwyt(c, -2.9);
    const niski = { ...luk(f * .86, side), w: [f < 0 ? -4.9 : 4.4, 6.2, f < 0 ? -1.4 : 1.6], b: [Math.sin(f * .86), -.34, Math.cos(f * .86)] }, late = wind - Math.min(.24, wind * .32);
    this.key(late * .45, { p: [q.p[0] * .5, 7.4, -.4], h: [q.h[0] * .7, .12, 0], c: [q.c[0] * .5, .50, q.c[2]], g: q.g }, .4, CIALO); this.key(late, { ...niski, p: [niski.p[0], 7.3, -.9], c: [niski.c[0] * .9, .48, niski.c[2]] }, .8);
    const n = { ...q, p: [q.p[0] * 1.2, 8.3, -1.6], c: [q.c[0] - x * .22, -.10, q.c[2]] }; this.key(late + .13, n, .2); this.key(wind + hold, { ...n, p: [n.p[0], 8.1, -1.8], c: [n.c[0] - x * .06, -.12, n.c[2]] }, 0);
    this.staje(late * .8, aim, x > 0 ? [-2.7, -2.0, -.9] : [-2.3, 1.7, -.1], x > 0 ? [2.3, 1.7, .1] : [2.7, -2.0, .9]);
  },
  /** Po cięciu masa bierze go z powrotem: ostrze ryje posadzkę, a on zwisa z niego przez biodro. */
  niesieT(side) {
    if (!this.kl()) return; if (this.K.aud) { this.niesieA(side); return; } const f = this.cue?.frame ?? this.K.angle, q = lukT(side * 2.3, side), c = this.start('niesie', ['zamL', 'zamP'], .8, { frame: f });
    this.key(.14, { ...q, p: [q.p[0] + side * .6, 6.7, q.p[2] + .3], h: [q.h[0] + side * .12, .18, 0], c: [q.c[0] + side * .30, .66, q.c[2] - side * .16], w: [q.w[0] - side * .5, 5.6, q.w[2] - 1.2], b: [Math.sin(side * 2.7), -.36, Math.cos(side * 2.7)] }, .5); this.key(.55, { ...q, p: [q.p[0], 7.4, .2], c: [q.c[0], .40, q.c[2]] }, .5);
  },

  // ---------- wypad: Szermierz celuje i pcha na całą długość ręki, a zaraz potem masa broni zwala ostrze w posadzkę
  mierzyT(wind, a) {
    if (!this.kl()) return; const c = this.start('mierzyT', ['sztychW'], wind + .4, { frame: a }); this.chwyt(c, 3.0); this.key(wind * .22, { p: [-.4, 7.2, -.3], h: [-.35, .10, 0], c: [-.65, .34, .10], g: [0, 0, 0] }, .3, CIALO); this.key(wind * .68, KL.mierzy, .3); this.key(wind - .02, { ...KL.mierzy, p: [-1.5, 7.3, -1.8], c: [-1.32, -.20, .08], w: [-4.6, 13.2, -2.8] }, 0); this.staje(wind * .62, a, [-2.7, -2.6, -1.0], [2.0, 2.4, .1], .7);
  },
  pchnij(from, dir, len, D, slide = 1.08) {
    if (!this.kl()) return; const a = Math.atan2(dir.x, dir.z), end = from.clone().addScaledVector(dir, len + slide); this.start('pchnij', ['wypad', 'garda'], D + .24 + .5, { frame: a });
    this.key(.035, { p: [-.3, 6.7, 1.0], h: [-.10, .24, 0], c: [-.50, .26, 0], g: [0, 0, 0] }, .3, CIALO); this.key(.09, { ...KL.pcha, m: [3.0, 1.2, .2], p: [0, 6.5, 1.5] }, .2); this.key(D, KL.pcha, 0); this.key(D + .05, { ...KL.pcha, p: [.1, 6.3, 2.2] }, 0);
    this.key(D + .17, KL.zwala, .2); this.key(D + .26, { ...KL.zwala, p: [.1, 6.4, 1.6], c: [.40, .86, .12] }, 0); this.key(D + .66, { ...KL.garda, m: [-2.8, .4, 0], hl: [4.0, 7.6, 2.8] }, .6);
    const F = this.spot(end, a, [-1.6, 3.7, -.05]), B = this.spot(end, a, [2.4, -4.0, .8]), B2 = this.spot(end, a, [2.3, -1.5, .6]);
    this.foot('R', .08, { l: [-1.0, 2.8, 5.8], up: -.3, yaw: a }); this.foot('R', D - .01, { ...F, w: F.w.clone().setY(.95), up: -.3 }); this.foot('R', D + .04, F);
    this.foot('L', .10, { l: [1.6, 2.9, -6.0], up: 1.1, yaw: a + .4 }); this.foot('L', D + .05, { ...B, w: B.w.clone().setY(.85), up: .4, pal: .3 }); this.foot('L', D + .16, B); this.foot('L', D + .36, { ...B, up: .2 }); this.foot('L', D + .56, { ...B2, hop: .8 });
  },

  // ---------- trójkąt: start sprintera, przelot, cięcie wleczonym ostrzem; z każdym razem niżej
  start3(wind, a, i) { if (!this.kl()) return; const c = this.start('start3', ['ped'], wind + .3, { frame: a }); this.wolna(c); const q = { ...KL.start3, p: [0, 7.6 - i * .25, -.6] }; this.key(wind * .60, q, .5); this.key(wind - .02, { ...q, p: [0, 7.9 - i * .25, -.1], c: [-.35, 1.00, .10] }, 0); this.staje(wind * .55, a, [-1.7, -3.0, -.1], [1.8, 1.2, .1], .5); },
  mija(from, dir, len, D, i) {
    if (!this.kl()) return; const a = Math.atan2(dir.x, dir.z), end = from.clone().addScaledVector(dir, len + .63), L = i % 2 === 1, M = L ? KL.mijaL : KL.mijaP, x = L ? 1 : -1, f = L ? 'R' : 'L', b = L ? 'L' : 'R'; this.start('mija', ['wypad', 'garda'], D + .7, { frame: a });
    this.key(.04, { p: [0, 6.9, 1.4], h: [0, .40, 0], c: [-.20, .90, 0], g: [0, -.2, 0], hl: [2.4, 8.2, 7.2] }, .3, [...CIALO, 'hl']); this.key(D * .55, KL.biegnie, .2); this.key(D * .8, { ...M, hl: [7.4, 9.2, 3.4] }, .3, ['hl']); /* wolna dłoń wraca bokiem, obok barku */ this.key(D + .05, M, .3); this.key(D + .20, { ...M, p: [M.p[0], 6.5 - i * .2, .7], c: [M.c[0] + x * .25, M.c[1] + .10 + i * .08, M.c[2]] }, .3); this.key(D + .6, KL.garda, .6);
    const F = this.spot(end, a, [f === 'R' ? -1.5 : 1.5, 3.6, 0]), B = this.spot(end, a, [b === 'R' ? -2.6 : 2.6, -3.0, b === 'R' ? -.8 : .8]), s = (n) => (n === 'R' ? -1 : 1);
    /* stopy ruszają razem z ciałem, bo ono rusza od razu całym pędem */ this.foot(f, .08, { l: [s(f) * .9, 3.4, 5.6], up: -.2, yaw: a }); this.foot(f, D - .01, { ...F, w: F.w.clone().setY(.95), up: -.25 }); this.foot(f, D + .04, F);
    this.foot(b, .11, { l: [s(b) * 1.3, 3.4, -5.8], up: 1.2, yaw: a }); this.foot(b, D + .04, { ...B, w: B.w.clone().setY(.9), up: .4 }); this.foot(b, D + .14, B);
  },
  berlo_T(T) { if (!this.kl()) return; const c = this.start('berloT', ['unosi'], T + .3); this.wolna(c); this.key(T * .30, { p: [-.2, 7.4, .1], h: [0, .14, 0], c: [-.2, .46, .10], g: [0, 0, 0] }, .3, CIALO); this.key(T * .78, KL.berlo, .5); this.key(T, { ...KL.berlo, p: [0, 9.2, -.4], c: [-.25, -.32, 0] }, 0); this.staje(T * .7, this.K.toPlayer(), [-1.8, .1, -.35], [1.8, -.2, .35], .7); },
  berloW() { if (!this.kl()) return; this.start('berloW', ['wbija'], 1.2, { frame: this.K.angle }); this.key(.05, KL.berloW, .1); this.key(.13, { ...KL.berloW, p: [0, 7.6, .4], c: [.10, .44, .08] }, 0); this.key(.5, { ...KL.berloW, p: [-.1, 7.9, .2] }, 0); },

  // ---------- kołowrót
  rozkreca(T, a) { if (!this.kl()) return; const c = this.start('rozkreca', ['krag'], T + .1); this.chwyt(c, -2.9); this.key(T * .35, { p: [.2, 7.4, 0], h: [.25, .14, 0], c: [.40, .44, 0], g: [0, 0, 0] }, .3, CIALO); this.key(T * .80, KL.rozkreca, .6); this.key(T, { ...KL.rozkreca, c: [1.25, .16, -.12] }, 0); this.staje(T * .75, a, [-2.2, 1.8, -.3], [2.4, -1.6, .6]); },
  kolowrot_T(D) {
    if (!this.kl()) return; this.start('kolowrotT', ['krag'], D + .2, { wprost: true }); this.key(.10, KL.wiruje, .5); this.key(D * .40, { ...KL.wiruje, p: [.6, 8.1, 0] }, 0); this.key(D * .62, { ...KL.wiruje2, m: [-2.9, 1.8, 0] }, .4); this.key(D, KL.wiruje2, 0);
    this.foot('L', .06, { l: [.7, .6, .1], hop: .5, obrot: .2 }); this.foot('L', D + .1, { l: [1.4, .6, .1], obrot: .3 }); this.oderwij('R', .02); this.zawis('R', .12, [-1.7, 1.3, -1.2], .4, -.3); this.zawis('R', D * .4, [-1.8, 1.3, -1.4], .4, -.3); this.zawis('R', D * .7, [-3.0, 2.2, -2.4], .7, -.5); this.zawis('R', D, [-2.8, 1.8, -2.0], .5, -.5); // stoi na jednej nodze, drugą wyciąga masa
  },
  mlot(T) { if (!this.kl()) return; const c = this.start('mlot', ['unosi'], T + .3); this.chwyt(c, -2.7); this.key(T * .72, KL.mlot, .4); this.key(T, { ...KL.mlot, p: [-.1, 9.0, -.9], c: [-.30, -.40, .06] }, 0); this.staje(T * .6, this.K.toPlayer(), [-2.4, -1.4, -.5], [2.2, 1.6, .15], .6); },
  wali() { if (!this.kl()) return; this.start('wali', ['wbija'], 1.2, { frame: this.K.angle }); this.key(.03, { ...KL.mlot, p: [0, 7.8, .6], h: [0, .10, 0], c: [0, .30, 0], w: [-1.0, 12.6, 5.0], b: [0, .55, .83] }, .2); this.key(.07, KL.wali, .1); this.key(.16, { ...KL.wali, p: [0, 6.3, 1.5], c: [.22, .98, -.04] }, 0); this.key(.55, KL.wali, 0); this.piety('R', .12, .6); },

  // ---------- skok
  przysiadT(T, a) { if (!this.kl()) return; const c = this.start('przysiadT', ['przyczaj'], T + .3); this.wolna(c); this.key(T * .65, KL.przysiad, .4); this.key(T - .01, { ...KL.przysiad, p: [0, 5.6, -.7], c: [-.35, .76, .08] }, 0); this.staje(T * .6, a, [-2.0, -.9, -.3], [2.0, .9, .2], .4); },
  skokT(D) {
    if (!this.kl()) return; this.start('skokT', ['wzlot', 'szczyt', 'spad'], D + .3, { air: true }); this.key(.10, KL.wybija, .4); this.key(D * .24, KL.wybija, 0); this.key(D * .48, KL.szczyt, .4); this.key(D * .62, { ...KL.szczyt, c: [-.50, -.56, .12], p: [0, 8.9, -.2] }, 0); this.key(D * .80, KL.ciagnie, .2); this.key(D, { ...KL.ciagnie, p: [0, 7.6, 0], h: [0, .55, 0], c: [.30, 1.08, 0], w: [-1.0, 4.8, 6.2], b: [.03, -.58, .81], hl: [4.6, 5.0, 3.6] }, 0);
    this.oderwij('R', .04); this.zawis('R', .15, [-.8, -.3, -1.2], 1.2); this.zawis('R', D * .48, [-1.3, 3.4, -2.2], .9); this.zawis('R', D * .62, [-1.3, 3.8, -2.4], .9); this.zawis('R', D * .82, [-1.5, 7.0, -5.4], 1.5); this.zawis('R', D, [-2.2, .8, -2.2], .6);
    this.oderwij('L', .02); this.zawis('L', .13, [.8, .6, .4], .8); this.zawis('L', D * .48, [1.3, 4.6, 2.2], .4); this.zawis('L', D * .62, [1.3, 4.4, 2.0], .5); this.zawis('L', D * .82, [1.4, 5.6, -5.0], 1.4); this.zawis('L', D, [2.0, .8, 2.4], 0);
  },
  uderzT() { if (!this.kl()) return; const a = this.K.angle, at = this.K.pos; this.start('uderzT', ['uderz', 'garda'], 1.1, { frame: a }); this.key(.03, KL.wbitySkok, 0); this.key(.11, { ...KL.wbitySkok, p: [0, 5.6, .5], c: [.20, 1.10, 0] }, 0); this.key(.24, { ...KL.wbitySkok, g: [0, -.60, 0] }, 0); this.key(.70, KL.garda, .7); this.foot('R', .02, this.spot(at, a, [-2.6, -2.2, -.7])); this.foot('L', .02, this.spot(at, a, [2.3, 2.5, .1])); },

  // ---------- grad płyt: lewa dłoń i prawa z drzewcem rzucają na zmianę
  gradT(n, gap, wind) {
    if (!this.kl()) return; const T = (n - 1) * gap + wind, c = this.start('gradT', ['rzut', 'rzutAw', 'rzutBw', 'rzutA', 'rzutB'], T + .5, { nogi: [[-1.6, -.8, -.5], [1.4, 1.0, .1]] }); this.wolna(c); const R = wind - .06, body = (t, L, rzut, i) => { const q = rzut === L ? KL.lewaT : KL.lewaR, s = i / n; /* lewa w tył = prawa w przód */ this.key(t, { ...q, p: [q.p[0], q.p[1] - s * 1.1, q.p[2]], c: [q.c[0], q.c[1] + s * .30, q.c[2]] }, 0, CIALO); };
    for (let i = 0; i < n; i++) { const L = i % 2 === 1, t = i * gap + R, z = L ? ['hl', 'el'] : ['w', 'b', 'm', 'er'], W = L ? KL.lewaT : KL.prawaT, F = L ? KL.lewaR : KL.prawaR, at = { p: [0, 7.9, 0], h: [0, 0, 0], c: [L ? .55 : -.45, 0, 0] }, to = { p: [0, 7.8, .5], h: [0, .08, 0], c: [L ? -.6 : .55, .24, 0] }; this.key(t - .05, { ...at, ...W, g: [0, 0, 0] }, 0, z); this.key(t + .05, { ...to, ...F, g: [0, 0, 0] }, 0, z); body(t - .04, true, L, i); body(t + .06, true, !L, i); }
  },

  // ---------- łańcuch z płytami
  zarzuca(T) { if (!this.kl()) return; const c = this.start('zarzuca', ['zamierz'], T + .3); this.wolna(c); this.key(T * .4, { ...KL.zarzuca, hl: [5.2, 7.4, 3.0], c: [-.05, .34, .04] }, .4); this.key(T, KL.zarzuca, .3); this.staje(T * .7, this.K.angle, [-2.4, -1.2, -.6], [2.2, 1.6, .2]); },
  kreciT(D) {
    if (!this.kl()) return; const k = D * .55; this.start('kreciT', ['ciag'], D + .2, { wprost: true }); /* wprost: ciałem kręci sam atak, więc obrót nie ma bezwładu */ this.key(.12, KL.kreci, .3); this.key(k - .16, { ...KL.kreci, p: [0, 7.4, -1.9], c: [-.45, -.20, .10] }, 0); this.key(k, KL.zawraca, .2); this.key(k + .14, { ...KL.zawraca, p: [.4, 6.7, -2.5], c: [.90, .04, -.20] }, 0); this.key(D - .05, { ...KL.kreci, c: [-.25, .02, .06], p: [0, 7.8, -1.2] }, .4);
    this.foot('R', .05, { l: [-1.4, .6, -.3], hop: .4, obrot: -.3 }); this.foot('L', .08, { l: [1.7, .9, .9], hop: .5, obrot: .2 }); this.foot('L', k - .08, { l: [1.7, .9, .9], obrot: .2 }); this.foot('L', k + .02, { l: [2.4, .6, 1.8], obrot: .1 }); this.foot('R', k - .04, { l: [-1.4, .6, -.3], obrot: -.3 }); this.foot('R', k + .06, { l: [-2.4, .6, -1.6], obrot: -.6 }); this.foot('L', D, { l: [1.9, .7, 1.0], obrot: .2 }); this.foot('R', D, { l: [-1.8, .6, -.8], obrot: -.4 });
  },
  biczT(T, a) { if (!this.kl()) return; const c = this.start('biczT', ['rzut'], T + .9, { frame: a }); this.wolna(c); this.key(T * .70, KL.biczT, .3); this.key(T - .05, KL.biczT, 0); this.key(T + .06, KL.bicz, 0); this.key(T + .16, { ...KL.bicz, p: [-.1, 6.7, 1.9], c: [-.80, .68, .06] }, 0); this.key(T + .6, { ...KL.bicz, p: [0, 7.4, .8] }, 0); this.staje(T * .6, a, [-2.4, 1.6, -.1], [2.4, -1.8, .8], .5); { const L = this.spot(this.K.pos, a, [2.4, -1.8, .8]); this.foot('L', T, L); this.foot('L', T + .1, { ...L, up: .7, pal: .56 }); } },

  // ---------- odrzut, wcielenia
  tuli(T) { if (!this.kl()) return; this.luzne && (this.luzne.tuli = T + .02); const c = this.start('tuli', ['unosi'], T + .3); this.wolna(c); this.key(T * .55, KL.tuli, .5); this.key(T, { ...KL.tuli, p: [0, 7.1, -.2], c: [.05, .68, 0] }, 0); this.staje(T * .5, this.K.toPlayer(), [-1.8, -.2, -.3], [1.8, .3, .3], .4); },
  rozrywa() { if (!this.kl()) return; const a = this.K.angle; this.luzne?.kop(24); this.start('rozrywa', ['dwor', 'oddech'], 1.9, { frame: a }); this.key(.06, KL.rozrywa, .2); this.key(.20, { ...KL.rozrywa, p: [0, 9.1, -.5], c: [0, -.50, 0] }, 0); this.key(.52, KL.opada, .8); this.key(.80, { ...KL.opada, p: [-.1, 7.5, .3] }, 0); this.key(1.3, { ...KL.opada, c: [.06, .66, .12] }, 0); },
  rozdziera(T) { if (!this.kl()) return; const c = this.start('rozdziera', ['unosi'], T + .6); this.wolna(c); this.key(T * .35, KL.tuli, .3); this.key(T * .9, KL.rozdarty, .3); this.key(T + .3, { ...KL.rozdarty, c: [-.24, -.40, .20] }, 0); this.staje(T * .8, this.K.toPlayer(), [-2.2, -.6, -.4], [2.2, .6, .3], .5); },

  /** Odbicia z Dwóch wcieleń na szkielecie Klatki: 'woda' tnie jak Topielec (poza idzie za czołem płachty, g.userData.th), 'zloto' pcha jak Szermierz. */
  kopiaT(g, rodzaj, a) {
    if (!this.on || this.K.form !== 'T') return false; const src = [], dst = [], body = this.cialo, W = rodzaj === 'woda'; this.K.mesh.traverse((o) => src.push(o)); g.traverse((o) => dst.push(o)); const baza = W ? luk(2.3, -1) : KL.mierzy;
    const k = { g, i: W ? 0 : 1, L: false, T3: true, t: 0, T: 0, a, pary: Object.values(body.J).map((o) => [o, dst[src.indexOf(o)]]).filter((o) => o[1]), stan: { low: 0, fold: {}, rece: {} }, cur: null, stopy: W ? { R: [-2.3, .6, 1.7, -.1, 0], L: [2.7, .6, -2.0, .9, 0] } : { R: [-2.7, .6, -2.6, -1.0, 0], L: [2.0, .6, 2.4, .1, 0] } };
    const z = this.local(baza); k.cur = Object.fromEntries(Object.keys(this.cur ?? z).map((c) => [c, z[c]])); k.baza = baza; if (W) { k.f = 2.3; k.poza = (dt) => { const th = g.userData.th; if (th !== undefined) k.f += (wrap(th - a) - k.f) * (1 - Math.exp(-30 * dt)); return luk(k.f, -1, th === undefined ? 0 : .5); }; }
    (this.odbicia ??= []).push(k); this.graj(k, W ? [[.01, baza], [1.2, baza, { R: [-2.3, .6, 1.7, -.1, 0], L: [2.7, .6, -2.0, .9, 0] }]] : [[.01, baza], [.8, { ...baza, p: [-1.5, 7.3, -1.8], c: [-1.32, -.20, .08] }]], 1.4); return true;
  },
  // ---------- wbita broń: wir toni i pękająca podłoga
  nadW(T) { if (!this.kl()) return; const c = this.start('nadW', ['unosi'], T + .3); this.chwyt(c, 2.6); this.key(T * .75, KL.nadW, .6); this.key(T, { ...KL.nadW, p: [0, 8.9, -.7], c: [0, -.30, 0] }, 0); this.staje(T * .7, this.K.toPlayer(), [-2.3, .2, -.4], [2.3, .2, .4], .6); },
  /** Miesza wodę wbitą bronią: Topielec zatacza koła biodrami, a na końcu Szermierz zaczyna ją wyciągać. */
  miesza(D) { if (!this.kl()) return; this.start('miesza', ['wbija'], D + 1); this.key(.07, KL.miesza, .1); this.key(.16, { ...KL.miesza, p: [0, 7.0, 0], c: [0, .64, 0] }, 0); for (let t = .3, i = 0; t < D - .1; t += .14, i++) { const a = i * .74, s = Math.sin(a), c = Math.cos(a), k = Math.min(1, i / 3); this.key(t, { ...KL.miesza, p: [s * 1.0 * k, 7.3 - c * .15, c * .7 * k - .2], h: [s * .22 * k, .16, -s * .06 * k], c: [s * .40 * k, .52 + c * .16 * k, -s * .14 * k], w: [-.7 + s * 1.0 * k, 9.2, 4.4 + c * .6 * k], b: [-s * .16 * k, -1, .06 - c * .10 * k] }, .3); } },
  wyrywaT(T) { if (!this.kl()) return; const c = this.start('wyrywaT', ['unosi'], T + .7); this.chwyt(c, 2.4); this.key(T * .30, { ...KL.miesza, p: [0, 6.8, -.6], c: [0, .70, 0] }, 0); this.key(T * .62, { ...KL.miesza, p: [.1, 7.6, -1.3], c: [.05, .30, 0], w: [-.9, 9.6, 3.8] }, 0); /* broń jeszcze trzyma */ this.key(T, KL.wyrywa, 0); this.key(T + .15, { ...KL.wyrywa, p: [0, 8.7, -1.3], c: [.12, -.46, -.10] }, 0); this.foot('L', T * .7, this.stay('L')); this.foot('L', T + .05, { ...this.spot(this.K.pos, this.K.angle, [2.4, -2.0, .6]), hop: .5 }); },
  /** Podłoga: chwile to uderzenia lewej pięści, po każdym zapada się jeden krąg. */
  bijeP(chwile, D) {
    if (!this.kl()) return; const c = this.start('bijeP', ['wbija'], D + .3), a = this.K.angle; this.wolna(c); this.key(.07, { ...KL.wbitaP, hl: [3.4, 8.0, 3.4], c: [-.35, .66, .10] }, .1); for (const t of chwile) { this.key(t - .20, KL.wbitaP, .3); this.key(t - .09, { ...KL.wbitaP, p: [-.3, 6.9, -.5], c: [-.55, .34, .12], hl: [3.8, 15.0, .4] }, 0); this.key(t, KL.bijeP, 0); this.key(t + .12, { ...KL.bijeP, p: [.3, 5.5, .4] }, 0); }
    this.staje(.14, a, [-2.4, 1.8, -.2], [2.3, -2.2, .6], .4); 
  },

  // ---------- ogłuszenie, trafienie
  /** Ogłuszenie: pierś się otwiera, klęka; Szermierz raz próbuje wstać, masa ściąga go niżej, i dopiero za drugim razem wstają obaj. */
  ogluszT(T) {
    if (!this.kl()) return; const K = this.K, a = K.angle, at = K.pos; const c = this.start('ogluszT', ['kleczy'], T + .5, { frame: a }); this.wolna(c);
    this.key(.14, KL.cofa, .4); this.key(.34, { ...KL.cofa, p: [.4, 7.0, -1.6], c: [.10, -.16, -.06] }, .3); this.key(.66, KL.kleka, .6); this.key(.80, { ...KL.kleka, p: [.4, 4.3, -1.2], c: [-.10, .68, .16] }, 0); this.key(1.25, KL.kleka, 0); this.key(1.48, KL.probuje, .3); this.key(1.72, { ...KL.probuje, p: [.1, 6.5, -.5] }, 0); this.key(1.94, KL.sciagniety, .2); this.key(2.06, { ...KL.sciagniety, p: [.6, 4.0, -.9], c: [.15, .98, .24] }, 0); this.key(T - .75, KL.sciagniety, 0); this.key(T - .35, KL.probuje, .5); this.key(T + .05, KL.wstaje, .4);
    const L = this.kolano(at, a, 1.8, -3.0); this.foot('L', .04, this.stay('L')); this.foot('L', .26, { ...this.spot(at, a, [2.1, -2.4, .4]), hop: 1.0 }); this.foot('R', .26, this.stay('R')); this.foot('R', .50, { ...this.spot(at, a, [-1.9, 2.2, -.15]), hop: .8 }); this.foot('L', .50, this.spot(at, a, [2.1, -2.4, .4])); this.foot('L', .70, L); this.foot('L', T - .4, L); this.foot('L', T, { ...this.spot(at, a, [1.9, -.3, .3]), hop: .6 });
  },
  /** Do pozy dochodzi trafienie (ciało odskakuje i samo się szarpie z powrotem) oraz walka dwóch królów, której w samym ciosie prawie nie ma. */
  dodajT(o, dt) {
    if (this.K.stately) { this.sz = { u: 0, r: 0, k: 0, bok: 1 }; return; } if (this.K.aud || this.op) this.oparcie(o, dt);
    const s = this.sz = this.szarpie(dt), T = this.odrzut(dt, 4); o.p[0] += T.x * .6; o.p[2] += T.z * .8; o.c[1] += T.z * .30; o.c[2] -= T.x * .26; o.c[0] += T.x * .20 + T.s * .16 + T.bark * .05;
    const g = this.cue && !this.cue.nogi ? 1 : 0, l = this.wAtaku = (this.wAtaku ?? g) + (g - (this.wAtaku ?? g)) * (1 - Math.exp(-6 * dt)), w = lerp(1, .35, l) * s.k, t = this.K.G.time, d = s.r * lerp(1, .5, l); o.p[1] += .22 * w; o.h[0] -= s.bok * .10 * w; o.c[0] += s.bok * .17 * w; o.c[1] -= .13 * w; o.c[2] += s.bok * .07 * w; // biodra i klatka ciągną w przeciwne strony
    o.c[0] += d * .06 * Math.sin(t * 1.7); o.c[2] += d * .04 * Math.sin(t * 1.15 + 1); o.h[0] -= d * .05 * Math.sin(t * 1.45); // powolne kołysanie, a nie drżenie
  },  /** Po ułożeniu ciała: płyty, pusty hełm, naramienniki i koral na piersi jadą za nim z opóźnieniem. */
  luzy(dt) { const K = this.K, L = this.luzne ??= new Luzne(K, this.ciala.T), s = this.sz ?? { r: 0, k: 0 }; L.ruch(dt, s.r, s.k); },
};

/** Punkt na sprężynie: zostaje w tyle, gdy ciało rusza, i wraca z lekkim przelotem. */
class Luz {
  constructor() { this.o = V(); this.v = V(); this.was = null; this.q = Q(); }
  krok(X, R, dt, jazda, { w = 15, z = .42, max = .75, kat = .4 } = {}) {
    if (!this.was) { this.was = X.clone(); this.q.copy(R); } if (!dt) return; const d = X.clone().sub(this.was).add(jazda); this.was.copy(X); if (d.length() > .6) d.setLength(.6); const N = Math.max(1, Math.ceil(dt / .006)), h = dt / N; for (let i = 0; i < N; i++) { this.o.addScaledVector(d, -1 / N); this.v.addScaledVector(this.o, -w * w * h).multiplyScalar(Math.exp(-2 * z * w * h)); this.o.addScaledVector(this.v, h); } /* drobne, równe kroki: kołysze się tak samo przy 60 i 144 klatkach */ if (this.o.length() > max) { this.o.setLength(max); this.v.multiplyScalar(.6); }
    const an = this.q.angleTo(R); this.q.slerp(R, 1 - Math.exp(-13 * dt)); const zo = an * Math.exp(-13 * dt); if (zo > kat) this.q.copy(R.clone().slerp(this.q, kat / zo));
  }
}
/**
 * Luźne części Klatki. Każda płyta ma własną kość, więc rusza się osobno i cała: metal się nie rozciąga. Liczba rysowań zostaje ta sama.
 * Płyty uciekają przed rękami i nogami, a im mniej życia, tym dalej odchodzą od ciała.
 */
class Luzne {
  constructor(K, cialo) {
    this.K = K; this.cialo = cialo; const G = this.g = K.rigs.T.J.plyty, src = [...G.children].filter((m) => m.isMesh), nm = (m) => K.matNames.get(m.material), dane = src.map((m) => [m, islands(m.geometry)]), S = [];
    for (const o of dane.find(([m]) => nm(m) === 'zbrojaP')[1].all) { const q = S.find((c) => c.distanceTo(o.c) < .6); if (!q) S.push(o.c.clone()); }
    this.p = S.map((c) => ({ c, n: V(c.x, 0, c.z).normalize(), l: new Luz(), od: V(), m: new THREE.Matrix4() })); this.helm = new Luz(); this.koral = new Luz(); this.tuli = 0; this.blysk = 0;
    this.sk = new THREE.Skeleton(S.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), S.map(() => new THREE.Matrix4())); this.sk.update = () => {}; this.sk.computeBoneTexture(); this.stare = src; this.nowe = [];
    for (const [m, isl] of dane) {
      const g = m.geometry.clone(), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (const o of isl.all) { let b = 1e9; S.forEach((c, i) => { const d = c.distanceTo(o.c); if (d < b) { b = d; o.nr = i; } }); } for (let i = 0; i < n; i++) { si[i * 4] = isl.of[i].nr; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); const q = new THREE.SkinnedMesh(g, m.material); q.bindMode = THREE.DetachedBindMode; q.bind(this.sk, new THREE.Matrix4()); q.frustumCulled = false; q.castShadow = m.castShadow; G.add(q); this.nowe.push(q); K.rysy?.[nm(m)]?.push(q);
    }
    this.show(true);
  }
  show(on) { for (const m of this.stare) if (on) m.layers.disableAll(); else m.layers.set(0); for (const m of this.nowe) m.visible = on; this.on = on; }
  /** Wybuch na zewnątrz. */
  kop(v) { this.tuli = 0; for (const p of this.p) p.l.v.add(p.n.clone().applyQuaternion(p.l.q).multiplyScalar(v)); this.blysk = .5; }
  ruch(dt, r, k) {
    const { K, g } = this, { J } = this.cialo, S = K.S, t = K.G.time, Y = Q().setFromAxisAngle(V(0, 1, 0), K.angle), R = Y.clone().multiply(J.torso.quaternion), Ri = R.clone().invert(), Ti = J.torso.quaternion.clone().invert(), at = J.torso.position, jazda = this.byl ? K.pos.clone().sub(this.byl).multiplyScalar(.3 / S).setY(0) : V(); this.byl = K.pos.clone(); g.scale.setScalar(1); g.position.set(0, 0, 0); g.quaternion.identity();
    this.tuli = Math.max(0, this.tuli - dt); this.blysk = Math.max(0, this.blysk - dt); const sciska = this.sc = (this.sc ?? 0) + ((this.tuli > 0 ? -.30 : r * .75 + k * .35) - (this.sc ?? 0)) * (dt ? 1 - Math.exp(-14 * dt) : 1);
    const loc = (o) => o.position.clone().sub(at).applyQuaternion(Ti), od = []; for (const s of 'RL') { const a = loc(J['uarm' + s]), b = loc(J['farm' + s]), c = loc(J['hand' + s]), d = loc(J['thigh' + s]), e = loc(J['shin' + s]); od.push([a, b], [b, c], [d, e]); }
    this.p.forEach((p, i) => {
      const X = p.c.clone().applyQuaternion(J.torso.quaternion).add(at).applyQuaternion(Y); p.l.krok(X, R, dt, jazda, { max: this.blysk ? 2.6 : .75, w: 13 + i % 3 * 1.6 });
      const o = p.l.o.clone().applyQuaternion(Ri), w = o.dot(p.n); if (w < -.12) o.addScaledVector(p.n, -.12 - w); o.addScaledVector(p.n, sciska + .07 * Math.sin(t * 2.1 + i * 1.7)); o.y += .10 * Math.sin(t * 1.3 + i * 2.3) + r * .22 * Math.sin(i * 2.6);
      const C = p.c.clone().add(o), nap = V(); for (const [a, b] of od) { const ab = b.clone().sub(a), u = clamp(C.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1), d = C.clone().sub(a.clone().addScaledVector(ab, u)), l = d.length() || 1e-3; if (l < 1.45) nap.addScaledVector(d, (1.45 - l) / l); } if (nap.length() > 1.3) nap.setLength(1.3); p.od.lerp(nap, dt ? 1 - Math.exp(-22 * dt) : 1); C.add(p.od);
      const q = Ri.clone().multiply(p.l.q).multiply(Q().setFromEuler(new THREE.Euler(.05 * Math.sin(t * 1.1 + i), r * .25 * Math.sin(i * 1.9 + t * .7), .05 * Math.sin(t * .9 + i * 2) + r * .16 * Math.sin(i * 3.1)))); p.m.compose(C, q, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-p.c.x, -p.c.y, -p.c.z)).toArray(this.sk.boneMatrices, i * 16);
    }); this.sk.boneTexture.needsUpdate = true;
    // pusty hełm nad głową i koral na piersi
    const Hq = R.clone().multiply(J.head.quaternion), hp = J.head.position.clone().applyQuaternion(J.torso.quaternion).add(at).applyQuaternion(Y); this.helm.krok(hp, Hq, dt, jazda, { w: 12, max: .55, kat: .3 }); const hi = Hq.clone().invert(), ho = this.helm.o.clone().applyQuaternion(hi); if (ho.y < -.05) ho.y = -.05; J.helmP.position.add(ho); J.helmP.position.y += r * .25; J.helmP.quaternion.premultiply(hi.multiply(this.helm.q));
    this.koral.krok(hp, R, dt, jazda, { kat: .11 }); this.cialo.luz = Ri.clone().multiply(this.koral.q);
    for (const [s, x] of [['R', -1], ['L', 1]]) { J['epo' + s].position.x += x * (r * .16 + k * .14); J['epo' + s].position.y += k * .10; } // naramienniki odchodzą przy szarpnięciu
  }
}
