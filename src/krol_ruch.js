/**
 * Nowy ruch Króla na szkielecie ze skórą (krol_cialo.js). Faza II: stanie, garda, krok, zryw, Błysk, Zwody, Wir glewii, cięcie z trzech stron, ogłuszenie, odbity cios, Wyrok, Korona odłamków, Sala luster z odbiciami, ataki przez taflę i skok w taflę.
 * Atak dalej liczy tor, chwile i trafienia w krol.js, a tutaj powstaje tylko to, co widać. Siła idzie od nóg: najpierw biodra, potem klatka, dłonie i na końcu ostrze,
 * które zatacza długie łuki. Przed ciosem wszystko zastyga. Stopy stoją w świecie i lądują tam, gdzie Król naprawdę się zatrzyma.
 * Ruch spoza tej listy rysuje stary układ na tej samej skórze, a przejście między nimi trwa ułamek sekundy.
 */
import * as THREE from 'three';
import { Cialo } from './krol_cialo.js?v=cb0275b6';
import { Z, ROZSTAW_Z, Topielec } from './krol_topielec.js?v=cb0275b6';
import { KL, ROZSTAW_T, Klatka } from './krol_klatka.js?v=cb0275b6';
import { Sceny } from './krol_sceny.js?v=cb0275b6';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), arr = (v) => [v.x, v.y, v.z];
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const euler = ([yaw, pitch, roll]) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));

/**
 * Pozy w układzie modelu (+z przód, -x jego prawa ręka). p miednica, h biodra i c klatka [obrót, pochylenie, przechył], g głowa (względem kierunku na gracza),
 * w środek prawej pięści, b kierunek ostrza, m [gdzie na drzewcu lewa pięść względem prawej, przesunięcie drzewca w dłoniach, 1 = oburącz], hl wolny lewy nadgarstek, er/el dokąd wychylają się łokcie.
 */
const ER = [-.8, -.5, -.4], EL = [.8, -.5, -.4];
export const P = {
  // stanie: glewia jak laska władzy, drzewcem o posadzkę, wolna pięść nisko przy boku, żeby było widać płetwę
  stoi: { p: [-.25, 9.0, 0], h: [.10, 0, .02], c: [-.10, -.14, -.01], g: [0, -.02, 0], w: [-5.4, 10.4, 1.9], b: [-.05, 1, .02], m: [-3, -4.9, 0], hl: [4.7, 8.6, 1.3], er: [-1, -.2, .15], el: [1, -.2, .05] }, /* łokcie przed płetwą */
  // krok: glewia nisko przy prawym boku, ostrze szeroko w bok i do przodu
  idzie: { p: [0, 8.6, .2], h: [0, .04, 0], c: [-.10, .04, 0], g: [0, -.08, 0], w: [-5.0, 8.4, 1.0], b: [-.84, .36, .40], m: [-2.6, 1.0, 0], hl: [4.6, 7.6, 1.0] },
  garda: { p: [-.1, 7.2, -.3], h: [-.35, 0, 0], c: [-.55, -.08, .03], g: [0, -.02, 0], w: [-3.7, 8.6, 2.4], b: [-.50, .42, .76], m: [-2.7, 0, 1], hl: [2, 9, 2], el: [.9, -.3, -.4] },
  // przyczajenie przy biodrze: ciężar na tylnej nodze, plecy proste, glewia wyciągnięta w bok i w przód
  biodro: { p: [-1.5, 6.1, -.9], h: [-.55, -.02, 0], c: [-.85, -.10, .04], g: [0, .02, -.04], w: [-4.9, 7.9, 1.2], b: [-.80, .10, .59], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-.7, .1, -.7], el: [.9, -.2, .3] },
  biodroN: { p: [-1.9, 5.7, -1.2], h: [-.68, -.02, 0], c: [-1.02, -.10, .07], g: [0, .03, -.06], w: [-5.2, 7.5, .5], b: [-.83, .07, .55], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-.7, .1, -.7], el: [.9, -.2, .3] },
  // ostatnie przyczajenie: glewia wzniesiona skosem nad barkiem, ciało dalej nisko
  gora: { p: [-1.3, 6.4, -.9], h: [-.55, -.03, 0], c: [-.80, -.18, .08], g: [0, .04, -.04], w: [-4.7, 13.0, .8], b: [-.66, .70, .28], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-1, -.2, -.3], el: [.9, -.3, .3] },
  goraN: { p: [-1.7, 5.9, -1.3], h: [-.68, -.03, 0], c: [-.98, -.24, .12], g: [0, .06, -.06], w: [-5.3, 13.0, -.3], b: [-.74, .64, .20], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-1, -.2, -.3], el: [.9, -.3, .3] },
  // wypad: biodra ruszają pierwsze, potem całe ciało układa się w jedną linię za ostrzem
  rusza: { p: [-.6, 5.3, 1.2], h: [-.15, .28, 0], c: [-.60, .30, .04], g: [0, .0, 0] },
  leciA: { p: [-.4, 4.9, 1.8], h: [-.15, .40, 0], c: [-.35, .56, .10], g: [0, .06, 0], w: [-4.4, 8.4, 4.0], b: [-.66, .10, .74], m: [-2.7, 1.8, 1], hl: [1, 8, 5], er: [-.9, .1, -.3], el: [.9, -.1, -.3] },
  leci: { p: [0, 5.2, 1.6], h: [.10, .42, 0], c: [.20, .74, 0], g: [0, .10, 0], w: [-.9, 7.6, 7.2], b: [.02, .02, 1], m: [-2.7, 2.6, 1], hl: [1, 8, 5], er: [-.9, -.2, -.3], el: [.9, -.1, -.3] },
  // wyhamowanie: ciężar siada na przedniej nodze, klatka się prostuje, a glewia wychodzi z pchnięcia szerokim łukiem w prawo
  hamuje: { p: [0, 4.9, 1.7], h: [-.10, .16, 0], c: [-.15, .22, 0], g: [0, .04, 0], w: [-3.4, 8.8, 6.2], b: [-.40, .06, .92], m: [-2.7, 2.0, 0], hl: [2.6, 8.6, 3.6] },
  staje: { p: [-.2, 5.6, .9], h: [-.35, 0, 0], c: [-.75, -.14, .04], g: [0, -.06, 0], w: [-7.0, 9.8, 1.6], b: [-.96, .10, .26], m: [-2.7, 1.6, 0], hl: [5.6, 9.4, -1.0] },
  prosto: { p: [-.2, 7.2, .2], h: [-.30, 0, 0], c: [-.60, -.12, .02], g: [0, -.06, 0], w: [-5.6, 9.2, 2.0], b: [-.82, .30, .48], m: [-2.7, .6, 0], hl: [4.6, 8.4, .6] },
  // zryw w swoje lewo: prawa noga wybija, ostrze zostaje daleko z tyłu
  zbiera: { p: [-.9, 5.7, 0], h: [-.10, .10, .06], c: [-.30, .10, -.22], g: [0, .02, 0], w: [-5.6, 8.0, .8], b: [-.92, .06, .38], m: [-2.7, .8, 0], hl: [4.8, 8.4, 2.0] },
  sunie: { p: [.8, 6.2, 0], h: [.10, .08, -.10], c: [-.20, .06, -.42], g: [0, -.02, -.10], w: [-6.6, 9.0, .2], b: [-.98, .02, .10], m: [-2.7, 1.6, 0], hl: [5.8, 9.6, 1.0] },
  siada: { p: [-.7, 5.5, -.2], h: [-.25, .02, .06], c: [-.55, -.10, .20], g: [0, .04, .04], w: [-5.6, 8.4, 1.6], b: [-.88, .16, .44], m: [-2.7, 1.0, 0], hl: [4.8, 9.6, 1.4] },
  // zryw w swoje prawo: ostrze zostaje po lewej, prawa ręka przechodzi przed piersią
  zbieraP: { p: [.9, 5.7, 0], h: [.10, .10, -.06], c: [.55, .10, .22], g: [0, .02, 0], w: [2.2, 8.2, 4.0], b: [.93, .06, .36], m: [2.7, .8, 0], hl: [5.6, 9.0, -.4] },
  sunieP: { p: [-.8, 6.2, 0], h: [.0, .08, .10], c: [.60, .06, .42], g: [0, -.02, .10], w: [2.6, 9.2, 3.8], b: [.98, .04, .14], m: [2.7, 1.2, 0], hl: [5.8, 10.4, -1.6] },
  siadaP: { p: [.7, 5.5, -.2], h: [.25, .02, -.06], c: [.80, -.10, -.20], g: [0, .04, -.04], w: [1.4, 8.6, 4.2], b: [.86, .18, .46], m: [2.7, .6, 0], hl: [5.0, 9.8, 1.0] },
  // zryw przodem
  zbieraF: { p: [0, 5.8, .2], h: [-.20, .20, 0], c: [-.45, .28, 0], g: [0, -.10, 0], w: [-4.6, 7.6, -1.2], b: [-.72, .10, -.68], m: [-2.7, .4, 0], hl: [3.8, 8.6, 3.6] },
  sunieF: { p: [0, 5.7, 1.4], h: [-.10, .38, 0], c: [-.35, .58, 0], g: [0, -.06, 0], w: [-4.4, 8.0, -1.6], b: [-.60, .14, -.78], m: [-2.7, .4, 0], hl: [3.6, 9.4, 5.0] },
  siadaF: { p: [0, 5.6, -.4], h: [-.30, -.04, 0], c: [-.70, -.16, .04], g: [0, .02, 0], w: [-5.4, 8.4, 1.0], b: [-.88, .22, .42], m: [-2.7, .4, 0], hl: [4.6, 9.4, 1.6] },
  // Zwody, kosa: odwrócony prawie plecami, glewia daleko za prawym barkiem, a w przelocie całe ciało rozkręca się w poziomie i ostrze zawija za lewy bark
  kosa: { p: [-1.0, 6.9, -1.1], h: [-.85, 0, .02], c: [-1.50, -.10, .08], g: [0, 0, 0], w: [-4.9, 11.2, -3.0], b: [-.86, .30, -.42], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-.9, .2, -.4], el: [.6, -.7, .4] },
  kosaN: { p: [-1.5, 6.3, -1.6], h: [-1.0, 0, .04], c: [-1.72, -.12, .12], g: [0, .02, 0], w: [-4.8, 11.3, -3.9], b: [-.80, .30, -.52], m: [-2.7, 1.0, 1], hl: [2, 9, 2], er: [-.9, .2, -.4], el: [.6, -.7, .4] },
  tnieA: { p: [-.4, 5.6, 1.0], h: [-.10, .16, 0], c: [-.80, .18, .06], g: [0, 0, 0] },
  tnieS: { p: [.1, 5.2, 1.6], h: [.45, .20, 0], c: [.35, .26, -.06], g: [0, 0, 0], w: [-.6, 9.4, 6.6], b: [.02, .02, 1], m: [-2.7, 2.4, 1], hl: [2, 9, 2] },
  tnieB: { p: [.5, 5.0, 1.4], h: [.80, .08, 0], c: [1.35, .10, -.10], g: [0, 0, 0], w: [4.2, 9.8, 3.4], b: [.95, .06, -.28], m: [-2.7, 1.8, 1], hl: [2, 9, 2], er: [-.5, -.8, .3], el: [.9, -.4, -.2] },
  tnieF: { p: [.3, 5.5, .5], h: [.85, 0, 0], c: [1.50, -.12, -.06], g: [0, -.04, 0], w: [4.0, 12.0, 1.8], b: [.62, .56, -.54], m: [-2.7, 1.0, 1], hl: [2, 9, 2], er: [-.5, -.8, .3], el: [.9, -.4, -.2] },
  // z trzech stron: najpierw prostuje się z glewią w pionie jak przed wyrokiem, potem osiada i tnie skosem od góry do ziemi
  wyrok: { p: [-.2, 8.7, -.2], h: [-.25, -.04, 0], c: [-.45, -.18, 0], g: [0, -.10, 0], w: [-3.8, 14.2, 2.2], b: [-.10, 1, -.04], m: [-2.7, .4, 1], hl: [2, 9, 2], er: [-1, -.2, -.2], el: [.9, -.4, .2] },
  osiada: { p: [-1.3, 6.2, -1.3], h: [-.80, 0, .04], c: [-1.35, -.22, .14], g: [0, .04, 0], w: [-4.6, 13.4, -2.0], b: [-.70, .50, -.50], m: [-2.7, .6, 1], hl: [2, 9, 2], er: [-1, .1, -.2], el: [.8, -.6, .3] },
  scinaS: { p: [0, 5.6, 1.0], h: [.10, .16, 0], c: [.10, .34, -.04], g: [0, 0, 0], w: [-1.2, 10.4, 6.2], b: [-.10, .10, 1], m: [-2.7, 1.8, 1], hl: [2, 9, 2] },
  scinaB: { p: [.9, 4.8, 1.0], h: [.60, .12, -.04], c: [1.10, .34, -.24], g: [0, -.04, 0], w: [3.8, 6.9, 4.4], b: [.88, -.30, .36], m: [-2.7, 1.6, 1], hl: [2, 9, 2], er: [-.5, -.8, .3], el: [.9, -.4, -.2] },
  scinaF: { p: [.8, 5.1, .7], h: [.62, .06, -.02], c: [1.20, .12, -.20], g: [0, -.06, 0], w: [4.3, 7.4, 3.6], b: [.93, -.24, .20], m: [-2.7, 1.2, 1], hl: [2, 9, 2], er: [-.5, -.8, .3], el: [.9, -.4, -.2] },
  // Wir glewii: skręcona sprężyna przy ziemi, w górze rozpięty bąk, a na dole całe ciało wbija ostrze w posadzkę; drugi skok kończy płaskim zamiecieniem
  spreza: { p: [-.7, 5.0, -.5], h: [-.70, .04, 0], c: [-1.25, .06, .06], g: [0, -.10, 0], w: [-5.0, 7.0, -1.4], b: [-.90, -.04, -.44], m: [-2.7, .8, 1], hl: [2, 9, 2], er: [-.8, .1, -.5], el: [.7, -.6, .4] },
  wzbija: { p: [0, 8.7, 0], h: [-.15, -.04, 0], c: [-.30, -.16, 0], g: [0, -.12, 0], w: [-5.4, 13.0, .8], b: [-.78, .60, -.18], m: [-2.7, 1.2, 0], hl: [4.8, 12.6, 1.6], er: [-1, .1, -.2], el: [1, .1, -.2] },
  bak: { p: [0, 7.9, 0], h: [0, .04, .06], c: [-.15, .04, .24], g: [0, 0, -.10], w: [-6.8, 10.2, .8], b: [-.99, .04, .10], m: [-2.7, 2.6, 0], hl: [6.0, 13.0, -.6], er: [-.9, -.3, -.3], el: [.9, .2, -.3] },
  wznosi: { p: [0, 8.1, -.4], h: [0, -.10, 0], c: [-.10, -.36, 0], g: [0, .16, 0], w: [-2.4, 16.2, .6], b: [-.10, .72, -.68], m: [-2.7, .6, 1], hl: [1, 14, 1], er: [-1, .3, .2], el: [1, .3, .2] },
  wbity: { p: [.1, 4.7, -.2], h: [-.20, .20, 0], c: [-.05, .56, 0], g: [0, -.14, 0], w: [-1.1, 6.9, 5.6], b: [.02, -.44, .90], m: [-2.7, 1.0, 1], hl: [1, 7, 3], er: [-1, .1, -.3], el: [1, .1, -.3] },
  zmiata: { p: [-.6, 4.3, 0], h: [-.40, .06, 0], c: [-.60, .10, .12], g: [0, -.02, 0], w: [-6.0, 4.6, 2.6], b: [-.88, -.16, .44], m: [-2.7, 1.8, 0], hl: [5.2, 9.8, -.6], er: [-.8, -.2, -.5] },
  wyrywa: { p: [-.4, 6.5, -.3], h: [-.35, -.02, 0], c: [-.70, -.14, .04], g: [0, -.06, 0], w: [-6.2, 9.4, 1.4], b: [-.92, .30, .26], m: [-2.7, 1.2, 0], hl: [4.8, 9.0, .8] },
  // ogłuszenie: zatacza się o krok, wbija drzewce przed sobą, osuwa się po nim na kolano, podnosi wzrok i wstaje, odpychając się od glewii
  zachwiany: { p: [.4, 7.5, -1.3], h: [.10, -.08, .05], c: [.15, -.34, .20], g: [0, -.22, .12], w: [-5.0, 11.4, .8], b: [-.52, .84, -.10], m: [2.6, -.6, 0], hl: [5.6, 10.8, -.4] },
  podpiera: { p: [.2, 6.3, -.9], h: [0, .10, .04], c: [.20, .40, -.16], g: [0, .55, -.10], w: [-1.7, 8.8, 4.0], b: [-.10, 1, .04], m: [2.4, -3.3, 1], hl: [1, 10, 4], er: [-1, -.4, -.1], el: [.8, -.8, .1] },
  kleka: { p: [.5, 3.9, -1.7], h: [.10, .16, .06], c: [.30, .74, -.22], g: [0, .78, -.16], w: [-1.5, 7.4, 4.0], b: [-.20, 1, .10], m: [2.5, -1.9, 1], hl: [1, 9, 4], er: [-1, -.1, -.3], el: [1, -.2, -.2] },
  patrzy: { p: [0, 4.5, -.8], h: [-.10, 0, 0], c: [-.35, -.10, .06], g: [0, -.34, 0], w: [-3.0, 6.6, 3.0], b: [-.16, 1, .02], m: [2.5, -1.1, 0], hl: [2.4, 5.6, 2.6], er: [-1, -.3, -.2], el: [.9, -.5, -.3] },
  dzwiga: { p: [0, 7.4, .2], h: [-.15, -.04, 0], c: [-.40, -.24, .04], g: [0, -.20, 0], w: [-3.4, 9.6, 2.4], b: [-.10, 1, 0], m: [2.5, -4.1, 0], hl: [3.2, 7.0, .6], er: [-1, -.4, -.2], el: [.9, -.4, -.4] },
  // Wyrok: klęka przed skokiem z glewią przed sobą jak sędzia, wybija się cały w górę, wisi wygięty w łuk z ostrzem w dół i spada złożony nad ostrzem
  przysiega: { p: [.1, 5.2, -.7], h: [0, .06, 0], c: [.05, .26, 0], g: [0, .22, 0], w: [-1.9, 6.5, 3.6], b: [-.04, 1, .04], m: [2.4, -1.0, 1], hl: [1, 9, 4], er: [-1, -.4, -.1], el: [.6, -1, .2] },
  wzlata: { p: [0, 9.0, 0], h: [0, -.14, 0], c: [.25, -.34, 0], g: [0, -.10, 0], w: [-1.0, 15.4, 1.8], b: [.88, .40, .25], m: [2.5, .6, 1], hl: [2, 15, 2], er: [-1, -.1, -.2], el: [1, .1, -.2] },
  wisi: { p: [0, 8.5, -.2], h: [0, -.24, 0], c: [0, -.46, 0], g: [0, .62, 0], w: [-.6, 15.8, 1.6], b: [.02, -1, .30], m: [2.3, .8, 1], hl: [1, 13, 2], er: [-1, .2, -.2], el: [1, -.2, -.1] },
  spadaW: { p: [0, 7.8, .2], h: [0, .34, 0], c: [0, .60, 0], g: [0, -.24, 0], w: [-.6, 10.8, 4.6], b: [.02, -1, .10], m: [2.3, .4, 1], hl: [1, 9, 4], er: [-1, .1, -.2], el: [1, -.2, -.1] },
  wrosly: { p: [0, 3.9, -.6], h: [0, .22, 0], c: [.05, .66, 0], g: [0, .30, 0], w: [-.5, 7.8, 3.6], b: [.02, -1, .05], m: [2.3, -1.4, 1], hl: [1, 6, 4], er: [-1, .1, -.3], el: [1, -.1, -.3] },
  wydziera: { p: [-.8, 6.2, -.9], h: [-.55, .02, .02], c: [-1.10, -.02, .14], g: [0, .02, 0], w: [-5.0, 8.4, -1.0], b: [-.88, -.06, -.46], m: [-2.7, .8, 1], hl: [2, 9, 2], er: [-.8, .1, -.5], el: [.7, -.6, .4] },
  odkos: { p: [0, 5.3, .2], h: [-.10, .06, 0], c: [-.35, .12, .14], g: [0, 0, 0], w: [-6.0, 8.0, 1.0], b: [-.98, -.06, .16], m: [-2.7, 2.6, 1], hl: [2, 9, 2], er: [-.8, -.2, -.5], el: [.7, -.6, .4] },
  // Korona: wznosi glewię jak berło, potem dźwiga ją oburącz nad głową, ściąga w dół na uda i zaciska pięść razem z koroną
  berlo: { p: [0, 8.8, -.3], h: [-.25, -.08, 0], c: [-.50, -.28, 0], g: [0, -.24, 0], w: [-2.7, 16.6, 1.4], b: [-.12, 1, 0], m: [4.8, -1.0, 0], hl: [4.4, 14.2, 2.6], er: [-1, .2, -.2], el: [1, -.2, -.2] },
  dzwigaK: { p: [0, 7.4, -.2], h: [0, -.04, 0], c: [0, -.18, 0], g: [0, .02, 0], w: [-2.5, 16.4, 1.2], b: [1, .06, .04], m: [5.0, 1.2, 1], hl: [2.5, 16, 1], er: [-1, .1, -.1], el: [1, .1, -.1] },
  napina: { p: [0, 8.9, -.5], h: [0, -.14, 0], c: [0, -.40, 0], g: [0, .10, 0], w: [-2.5, 17.4, -.4], b: [1, .04, .04], m: [5.0, 1.2, 1], hl: [2.5, 16, 1], er: [-1, .2, -.1], el: [1, .2, -.1] },
  straca: { p: [0, 4.9, -.2], h: [0, .18, 0], c: [0, .44, 0], g: [0, -.36, 0], w: [-2.5, 6.2, 4.0], b: [1, -.03, .02], m: [5.0, 1.2, 1], hl: [2.5, 6, 4], er: [-1, .3, -.2], el: [1, .3, -.2] },
  siega: { p: [0, 6.0, .8], h: [-.35, .06, 0], c: [-.70, .10, .02], g: [0, -.10, 0], w: [-4.6, 7.8, -.8], b: [-.90, .22, -.36], m: [4.8, 1.0, 0], hl: [2.4, 11.4, 7.4], er: [-.8, .1, -.5], el: [.9, -.3, 0] },
  zaciska: { p: [0, 6.7, -.8], h: [-.10, -.04, 0], c: [.15, -.16, 0], g: [0, -.06, 0], w: [-4.9, 8.6, .4], b: [-.92, .30, .10], m: [4.8, 1.0, 0], hl: [1.7, 10.2, 2.6], er: [-.9, -.1, -.4], el: [1, -.6, -.1] },
  // Sala luster: rozkłada ramiona, sala jest jego; nakaz raz pięścią, raz ostrzem
  wzywa: { p: [0, 8.8, -.3], h: [-.12, -.08, 0], c: [-.30, -.28, 0], g: [0, -.12, 0], w: [-4.6, 9.8, 1.4], b: [-.18, 1, .02], m: [4.8, -4.2, 0], hl: [5.0, 12.6, 2.6], er: [-1, -.2, -.3], el: [1, -.4, -.2] },
  nakazA: { p: [0, 8.2, .7], h: [-.35, .02, 0], c: [-.85, .06, 0], g: [0, 0, 0], w: [-4.6, 9.4, -.8], b: [-.20, 1, -.04], m: [4.8, -3.8, 0], hl: [1.3, 11.8, 7.4], er: [-1, -.2, -.4], el: [1, -.3, 0] },
  nakazB: { p: [0, 8.0, .8], h: [.20, .02, 0], c: [.45, .08, 0], g: [0, 0, 0], w: [-2.4, 11.2, 5.6], b: [-.10, .22, 1], m: [4.8, .6, 0], hl: [4.8, 9.4, -1.4], er: [-1, -.5, 0], el: [1, -.3, -.3] },
  // pod taflą: poluje nisko, twarzą przy posadzce, ostrze sunie płasko tuż pod nią
  goni: { p: [0, 3.7, -1.2], h: [-.10, .80, 0], c: [-.20, 1.36, .06], g: [0, -.75, 0], w: [-5.2, 2.2, 3.6], b: [-.78, -.04, .62], m: [-2.6, 2.0, 0], hl: [5.0, 1.6, 4.6], er: [-1, .5, -.3], el: [1, .5, -.3] },
  wznosiP: { p: [0, 8.7, -.4], h: [0, -.12, 0], c: [0, -.38, 0], g: [0, .60, 0], w: [-.6, 15.8, 1.4], b: [.02, -1, .28], m: [2.3, .8, 1], hl: [1, 13, 2], er: [-1, .2, -.2], el: [1, -.2, -.1] },
  przebija: { p: [0, 6.0, .4], h: [0, .24, 0], c: [0, .60, 0], g: [0, .10, 0], w: [-.6, 7.6, 4.2], b: [.02, -1, .12], m: [2.3, -.6, 1], hl: [1, 5, 4], er: [-1, .2, -.2], el: [1, 0, -.2] },
  dociska: { p: [0, 4.0, .2], h: [0, .36, 0], c: [.05, 1.0, 0], g: [0, -.20, 0], w: [-.6, 4.8, 4.0], b: [.02, -1, .08], m: [2.0, -.4, 1], hl: [1, 3, 4], er: [-1, .4, -.2], el: [1, .2, -.2] },
  wbijaC: { p: [.3, 4.2, .2], h: [.25, .24, 0], c: [.50, .74, -.10], g: [0, -.25, 0], w: [-.8, 5.8, 4.8], b: [.10, -.90, .42], m: [-2.4, .4, 1], hl: [1, 8, 3], er: [-1, .2, -.2], el: [1, .2, -.2] },
  rozbija: { p: [0, 4.3, .6], h: [0, .30, 0], c: [0, .88, 0], g: [0, -.25, 0], w: [-.9, 4.6, 5.8], b: [.02, -.42, .90], m: [-2.6, 1.2, 1], hl: [1, 5, 3], er: [-1, .1, -.3], el: [1, .1, -.3] },
  // skok w taflę: sprężyna, wybicie na całą długość ciała, złamanie w biodrach u szczytu i prosta jak ostrze linia w dół; ląduje na trzy punkty
  doSkoku: { p: [0, 4.7, -.6], h: [0, .22, 0], c: [-.10, .46, 0], g: [0, -.36, 0], w: [-2.2, 6.4, 2.6], b: [-.10, .96, .26], m: [2.5, .4, 1], hl: [1, 9, 3], er: [-1, -.2, -.3], el: [1, -.2, -.2] },
  wybija: { p: [0, 9.1, .1], h: [0, -.12, 0], c: [0, -.30, 0], g: [0, -.20, 0], w: [-.8, 15.2, 1.4], b: [0, 1, .10], m: [2.4, 1.0, 1], hl: [1, 16, 1], er: [-1, .1, 0], el: [1, .1, 0] },
  lamie: { p: [0, 8.2, -.6], h: [0, .30, 0], c: [0, .72, 0], g: [0, -.05, 0], w: [-.8, 13.4, 5.2], b: [0, .72, .70], m: [2.4, 1.0, 1], hl: [1, 14, 4], er: [-1, .1, 0], el: [1, .1, 0] },
  nurkuje: { p: [0, 8.8, 0], h: [0, -.02, 0], c: [0, -.06, 0], g: [0, -.20, 0], w: [-.7, 16.2, .7], b: [0, 1, .02], m: [2.4, 1.4, 1], hl: [1, 17, 1], er: [-1, .1, 0], el: [1, .1, 0] },
  wynurza: { p: [0, 8.4, 0], h: [-.10, -.10, 0], c: [-.35, -.30, 0], g: [0, .10, 0], w: [-3.4, 14.4, 1.4], b: [-.62, .78, .06], m: [2.4, 1.2, 0], hl: [4.8, 12.0, 1.0], er: [-1, 0, -.2], el: [1, 0, -.2] },
  laduje: { p: [0, 4.3, -.2], h: [-.10, .24, 0], c: [-.30, .62, .04], g: [0, -.30, 0], w: [-5.2, 6.8, .4], b: [-.94, .26, -.20], m: [2.4, 1.0, 0], hl: [2.6, 2.2, 4.0], er: [-1, .2, -.3], el: [1, .2, 0] },
};
const P2 = P;
/** Rozstaw stóp [x, z, obrót] w staniu, gardzie, przyczajeniu (tylna, przednia) i po wypadzie. */
const ROZSTAW = { czeka: [[-1.2, -.1, -.35], [1.7, .8, .40]], garda: [[-3.0, -1.7, -.8], [2.2, 1.9, .15]] };
const KAN = ['p', 'h', 'c', 'g', 'w', 'b', 'm', 'hl', 'er', 'el'];
/** O ile sekund część ciała spóźnia się za biodrami. */
const LATE = { p: 0, h: 0, c: .025, g: .01, w: .05, b: .07, m: .05, hl: .05, er: .03, el: .03 };
/** Lustro: broń po drugiej stronie, więc dłonie zamieniają się rolami. Środek prawej pięści trafia tam, gdzie była lewa. */
const mir = (q) => {
  const f = (v) => [-v[0], v[1], v[2]], r = (v) => [-v[0], v[1], -v[2]]; if (!q.b) return { p: f(q.p), h: r(q.h), c: r(q.c), g: r(q.g) }; /* poza samego ciała, bez broni */ const b = V(...q.b).normalize(), at = V(...q.w).addScaledVector(b, q.m[0]);
  return { p: f(q.p), h: r(q.h), c: r(q.c), g: r(q.g), w: f(arr(at)), b: f(arr(b)), m: [-q.m[0], q.m[1] - q.m[0], q.m[2]], hl: q.hl, er: f(q.el ?? EL), el: f(q.er ?? ER) };
};

/** Klucze jednej części ciała: gładka krzywa bez przestrzeleń; pierwszy klucz przejmuje dotychczasową prędkość. */
class Tor {
  constructor(v, m) { this.k = [{ t: 0, v: [...v] }]; this.m = m; }
  add(t, v) { const { k } = this; while (k.length > 1 && k.at(-1).t > t - .012) k.pop(); k.push({ t: Math.max(t, .012), v }); this.g = null; }
  /** Wychylenie tam i z powrotem krótsze niż ćwierć sekundy dostaje tylko tyle drogi, ile ciężkie ciało zdąży przebyć; ruch w jedną stronę zostaje tak ostry, jak był. */
  klucze() {
    const { k, lim } = this; if (!lim || k.length < 3) return k; let z = k[0]; return k.map((q, i) => { const b = k[i + 1]; if (i === 1 && b && this.ped) { const d = Math.max(...q.v.map((v, j) => Math.abs(v - z.v[j]))) / q.t; if (d > this.ped) q = { ...q, v: q.v.map((v, j) => lerp(z.v[j], v, this.ped / d)) }; } const a = z; z = q; if (!i || !b || b.t - a.t > .25) return q; const u = (q.t - a.t) / (b.t - a.t), A = lim * ((b.t - a.t) / .25) ** 2; return { ...q, v: q.v.map((v, j) => { if ((v - a.v[j]) * (b.v[j] - v) >= 0) return v; const m = lerp(a.v[j], b.v[j], u), e = v - m; return Math.abs(e) > A ? m + Math.sign(e) * A : v; }) }; }); // ped: najwyższa prędkość w drodze do pierwszego klucza, bo ruch zaczyna się z dowolnej pozy i bywało, że całe ciało przeskakiwało w jednej klatce
  }
  at(t) {
    const k = this.g && this.gn === this.k[0].v ? this.g : (this.gn = this.k[0].v, this.g = this.klucze()), n = k.length; if (n < 2 || t <= 0) return [...k[0].v]; if (t >= k[n - 1].t) return [...k[n - 1].v]; let i = 1; while (k[i].t < t) i++;
    const a = k[i - 1], b = k[i], h = b.t - a.t, u = (t - a.t) / h, z = k[i - 2], y = k[i + 1], u2 = u * u, u3 = u2 * u;
    const slope = (p, q, r, j) => { if (!p) { const d = (r.v[j] - q.v[j]) / (r.t - q.t), m = this.m?.[j] ?? 0; const h = r.t - q.t; return Math.sign(m) * Math.min(Math.abs(m), d * m <= 0 ? (Math.abs(d) * h + .5) / h : 3 * Math.abs(d)); } if (!r) return 0; const h0 = q.t - p.t, h1 = r.t - q.t, d0 = (q.v[j] - p.v[j]) / h0, d1 = (r.v[j] - q.v[j]) / h1; return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1); };
    return a.v.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * slope(z, a, b, j) + (3 * u2 - 2 * u3) * b.v[j] + (u3 - u2) * h * slope(a, b, y, j));
  }
}

/** Ile najwyżej może się wychylić i wrócić w ćwierć sekundy (metry modelu i radiany). */
const WYCHYL = { p: 1.1, h: .24, c: .32, g: .32, w: 2.0, b: .40, hl: 2.0, er: .5, el: .5 }, PED = { p: 24, h: 8, c: 9, g: 10, w: 60, b: 12, hl: 60 };
/** Chwile uderzenia: tu pierwszy klucz to samo trafienie, więc zostaje ostry. */
const OSTRE = ['krater', 'wali', 'uderzT', 'uderzaR', 'berloW', 'wyrokWbity', 'rozcina', 'wbity', 'lustroTnie', 'lustroPada', 'odkos'];
const SIDES = ['R', 'L'], NOWE = ['czeka', 'garda'];
export class Ruch {
  /** wym: wymiary postaci (RIG i GRIP z krol.js). Kolejne postacie dochodzą tu przez wpis w `postacie`. */
  constructor(K, wym, postacie = ['P']) {
    this.K = K; this.ciala = Object.fromEntries(postacie.map((f) => [f, new Cialo(K, f, wym[f])])); this.on = false; this.mute = false;
    this.feet = Object.fromEntries(SIDES.map((s) => [s, { at: V(), y: .6, yaw: 0, up: 0, pal: 0, down: true, k: null }])); this.clear();
  }
  /** Szkielet postaci, która się teraz rusza; na początku przemiany jeszcze ta poprzednia, aż wróci do wspólnej pozy. */
  get cialo() { return this.ciala[this.forma ?? this.K.form]; }
  clear() { for (const f in this.ciala) this.ciala[f].wzor = null; this.cue = this.hit = null; this.traf = this.forma = this.va = null; this.pw = 0; this.plus = this.plusG = null; this.morf = this.op = 0; this.cur = this.vel = null; this.w = this.n = 0; this.nowe = false; }
  set(on) { on = !!on; if (this.on === on) return; this.on = on; this.clear(); this.luzne?.show(on); this.luzne && (this.luzne.byl = null); for (const f in this.ciala) { const c = this.ciala[f]; if (!on) { c.before(); c.saved.clear(); } c.show(on); if (on) { c.keep(); c.plain(); } } }
  get S() { return this.K.S; }
  /** Punkt stania w świecie dla miejsca `at` i kierunku a. */
  spot(at, a, [x, z, yaw = 0]) { const s = Math.sin(a), c = Math.cos(a), S = this.S; return { w: V(at.x + (c * x + s * z) * S, .6, at.z + (-s * x + c * z) * S), yaw: a + yaw }; }

  // ---------- klucze
  /** Broń, dłoń i łokcie są zapisane względem klatki: gdy klatka się skręca, ręce jadą z nią po łuku. */
  local(q) {
    const Qc = euler(q.c), { T } = this.cialo.spine(V(...q.p), euler(q.h), Qc), inv = Qc.invert(), o = { ...q, er: q.er ?? ER, el: q.el ?? EL }; for (const k of ['w', 'hl']) if (q[k]) o[k] = arr(V(...q[k]).sub(T).applyQuaternion(inv)); if (q.b) o.b = arr(V(...q.b).normalize().applyQuaternion(inv)); if (!q.w) delete o.er, delete o.el; return o;
  }
  /** Zaczyna nowy ruch od tego, co widać teraz. poses: pozy z krol.js, przy których trwa. */
  start(name, poses, T, o = {}) { if (!this.nowe) { this.cialo.odbitka(); this.grab(); } this.unframe(); this.nowe = true; this.w = 1; if (o.frame !== undefined) this.turn((this.va ?? this.K.angle) - o.frame); this.cue = { name, poses, T, t: 0, ...o, tor: Object.fromEntries(KAN.map((k) => [k, Object.assign(new Tor(this.cur[k], this.vel[k]), o.zegar ? {} : { lim: WYCHYL[k], ped: OSTRE.includes(name) ? 0 : PED[k] })])) }; for (const s of SIDES) { const f = this.feet[s]; f.k = [{ t: 0, w: f.at.clone().setY(f.y), yaw: f.yaw, up: f.up, pal: f.pal, down: f.down }]; } return this.cue; }
  /** Pozy części ataków liczą się od kierunku ciosu, a nie od obrotu Króla, który w tym czasie sam się kręci. */
  turn(d) { d = wrap(d); const { cur, vel } = this, s = Math.sin(d), c = Math.cos(d); for (const o of [cur, vel]) { const [x, y, z] = o.p; o.p = [c * x + s * z, y, -s * x + c * z]; } cur.h = [cur.h[0] + d, cur.h[1], cur.h[2]]; cur.c = [cur.c[0] + d, cur.c[1], cur.c[2]]; }
  unframe() { const q = this.cue; this.cue = null; if (q?.frame !== undefined) { this.va = this.K.angle + wrap(q.frame - this.K.angle); this.vaV = 0; if (Math.abs(this.va - this.K.angle) > 1.6 && this.cur) { this.turn(this.va - this.K.angle); this.va = this.K.angle; } } if (this.cur) { const o = Math.round(this.cur.c[0] / (2 * Math.PI)) * 2 * Math.PI; if (o) { this.cur.c = [this.cur.c[0] - o, ...this.cur.c.slice(1)]; this.cur.h = [this.cur.h[0] - o, ...this.cur.h.slice(1)]; } } } // po pełnym obrocie liczy znów od zera
  /** Lewa dłoń puszcza drzewce tam, gdzie jest, żeby złapać je po drugiej stronie prawej (two). */
  pusc(two) { const { J } = this.cialo, { tor } = this.cue; tor.hl.k[0].v = arr(J.handL.position.clone().sub(J.torso.position).applyQuaternion(J.torso.quaternion.clone().invert())); tor.hl.m = [0, 0, 0]; tor.m.k[0].v = [two, tor.m.k[0].v[1], 0]; }
  key(t, q, late = 1, only = KAN) { q = this.local(q); for (const k of only) if (q[k]) this.cue.tor[k].add(t + LATE[k] * late, q[k]); }
  /** Stopa: w = punkt w świecie, l = punkt względem ciała [x, y, z] (w locie). hop: wysokość łuku w drodze do tego klucza. */
  foot(s, t, o) { this.feet[s].k.push({ t, up: 0, pal: 0, down: !!o.w, hop: 0, ...o }); }

  /** Przyczajenie do wypadu. wysoko: glewia wzniesiona nad bark zamiast przy biodrze. Broń zostaje po tej stronie, po której już jest. */
  przyczaj(wind, a, wysoko = false) {
    if (!this.gotowy()) return; const K = this.K, d0 = this.cur, L = !!d0 && d0.m[0] > 0 && d0.m[2] < .3 && V(...d0.b).applyQuaternion(euler(d0.c)).x > .2, q = (n) => (L ? mir(P[n]) : P[n]), H = wysoko ? 'gora' : 'biodro', at = Math.min(.36, wind * .56), c = this.start('przyczaj', ['sztychW'], wind + .4, { L, a }), m = c.tor.m.k[0].v; if (m[2] < .3) this.pusc(q(H).m[0]);
    const rear = L ? 'L' : 'R', front = L ? 'R' : 'L', x = L ? -1 : 1, B = this.spot(K.pos, a, [-4.4 * x, -2.6, -.95 * x]), F = this.spot(K.pos, a, [2.3 * x, 3.0, .12 * x]);
    this.key(at, q(H), .5); this.key(wind - .05, q(H + 'N'), 0); // zastyga: przez resztę zapowiedzi tylko dociska ciężar do tylnej nogi
    const f1 = this.feet[rear], f2 = this.feet[front], far = (f, g) => f.at.distanceTo(V(g.w.x, f.at.y, g.w.z)) + Math.abs(wrap(f.yaw - g.yaw)) * .4, first = far(f1, B) > far(f2, F) ? [rear, B, front, F] : [front, F, rear, B], d = at * .52; // stopy dostawiają się po kolei, najpierw ta, która stoi dalej od swojego miejsca
    this.foot(first[0], .02, { ...this.stay(first[0]) }); this.foot(first[0], .02 + d, { ...first[1], hop: .9 }); this.foot(first[2], at * .45, { ...this.stay(first[2]) }); this.foot(first[2], at * .45 + d, { ...first[3], hop: .8 });
  }
  stay(s) { const f = this.feet[s]; return { w: f.at.clone().setY(.6), yaw: f.yaw }; }

  /** Wypad: from, dir i len jak w ataku, D czas przelotu, slide: ile metrów jeszcze dojeżdża. */
  wypad(from, dir, len, D, slide = 1.08) {
    if (!this.gotowy()) return; const a = Math.atan2(dir.x, dir.z), L = !!this.cue?.L, end = from.clone().addScaledVector(dir, len + slide), x = L ? -1 : 1, rear = L ? 'L' : 'R', front = L ? 'R' : 'L';
    this.start('wypad', ['wypad', 'garda'], D + .24 + .5, { a, dir }); const two = this.cur.m[0];
    this.key(.03, { ...P.rusza, ...(L ? { p: [.6, 5.3, 1.2], c: [.6, .3, -.04], h: [.15, .28, 0] } : {}) }, .3, ['p', 'h', 'c', 'g']);
    const l = L ? mir(P.leci) : P.leci; this.key(.07, L ? mir(P.leciA) : P.leciA, .2); this.key(D - .03, l, 0); this.key(D, { ...l, p: [0, 5.0, 2.0] }, 0); // ostrze zostaje w tyle, dopóki nogi nie wybiją całego ciała do przodu
    this.key(D + .09, { ...P.hamuje, m: [two, 2.0, .2] }, .3); this.key(D + .25, { ...P.staje, hl: [6.0, 8.8, 1.6], m: [two, 1.6, 0] }, .4); /* puszczona dłoń zostaje z boku, przed barkiem: gdy szła za plecy, łokieć przelatywał pod nią w trzy klatki */ this.key(D + .62, { ...P.prosto, m: [two, .6, 0] }, .5);
    // przednia stopa ląduje w miejscu, w którym zostanie; ciało przetacza się nad nią i staje
    const F = this.spot(end, a, [1.5 * x, 3.9, .1 * x]), B = this.spot(end, a, [-2.9 * x, -4.0, -.8 * x]);
    this.foot(front, .055, { l: [.8 * x, 2.4, 6.0], up: -.35, yaw: a }); this.foot(front, D - .02, { ...F, w: F.w.clone().setY(.9), up: -.3 }); this.foot(front, D + .03, { ...F });
    this.foot(rear, .09, { l: [-1.4 * x, 3.0, -6.2], up: 1.1, yaw: a - .3 * x }); this.foot(rear, D, { l: [-1.8 * x, 2.4, -5.6], up: 1.0, yaw: a - .4 * x }); this.foot(rear, D + .08, { ...B, w: B.w.clone().setY(.85), up: .35, pal: .3 }); this.foot(rear, D + .22, { ...B });
    const B2 = this.spot(end, a, [-2.2 * x, -1.4, -.5 * x]); this.foot(rear, D + .34, { ...B, up: .2 }); this.foot(rear, D + .54, { ...B2, hop: .8 }); // dostawia tylną nogę, gdy ma na to czas
  }

  /** Zryw o wektor go (metry), D czas przelotu, lead: chwila przed ruszeniem, bok: czy twarzą do gracza. */
  zryw(from, go, D, bok, lead = .07) {
    const K = this.K, T3 = K.form === 'T', P = T3 ? KL : P2; if (!this.gotowy(false, T3 ? 'T' : 'P')) return; const dir = go.clone().normalize(), end = from.clone().addScaledVector(dir, go.length() + .42), a = bok ? Math.atan2(K.prey.pos.x - end.x, K.prey.pos.z - end.z) : Math.atan2(dir.x, dir.z), sx = dir.x * Math.cos(a) - dir.z * Math.sin(a), sz = dir.x * Math.sin(a) + dir.z * Math.cos(a), pr = sx < 0, X = bok ? (pr ? 'P' : '') : 'F';
    const s0 = this.cue?.frame ?? this.va ?? K.angle, c = this.start('zryw', ['zwodL', 'zwodP', 'ped', 'garda'], lead + D + .1 + .22, { a, dir, frame: s0, skret: { a: s0, d: wrap(a - s0), T: lead + D + .06 } }), m = c.tor.m.k[0].v; if (T3) this.wolna(c); else if (m[2] < .3) this.pusc(P['zbiera' + X].m[0]);
    const T = lead + D, tilt = (q, k) => ({ ...q, p: [q.p[0], q.p[1], q.p[2] + sz * k], c: [q.c[0], q.c[1] + (bok ? sz * k * .22 : 0), q.c[2]] });
    const cialo = ['p', 'h', 'c', 'g', 'hl', 'el'], /* skret: gdy mija maga, obraca się raz, równo przez cały zryw */ ile = pr && bok ? cialo : KAN; // w swoje prawo: ostrze zostaje w miejscu, ciało je wyprzedza i dopiero w locie glewia przechodzi na lewą stronę
    this.key(lead * .9, P['zbiera' + X], .3, ['p', 'h', 'c', 'g']); this.key(lead + .06, tilt(P['sunie' + X], 1), .25, ile); this.key(T - .01, tilt(P['sunie' + X], 1), 0); this.key(T + .10, tilt(P['siada' + X], -.8), .3); this.key(T + .32, { ...P['siada' + X], p: [P['siada' + X].p[0], T3 ? 7.4 : 6.3, -.2] }, .3);
    const lead1 = bok ? (pr ? 'R' : 'L') : 'L', back = lead1 === 'R' ? 'L' : 'R', s1 = lead1 === 'R' ? -1 : 1, nx = bok ? sx : 0, nz = bok ? sz : 1;
    const A = this.spot(end, a, bok ? [s1 * 1.0 + nx * 2.6, nz * 2.0 + .7, s1 * .35] : [1.7, 2.6, .1]), B = this.spot(end, a, bok ? [-s1 * 1.0 - nx * 2.3, -nz * 1.8 - .9, -s1 * .75] : [-2.6, -2.4, -.8]);
    this.foot(lead1, lead * .5, { ...this.stay(lead1) }); this.foot(lead1, lead + .05, { l: [nx * 5.0 + (bok ? 0 : .8), 1.7, nz * 5.0], wobec: a, up: -.15, yaw: a + s1 * .3 }); this.foot(lead1, T - .01, { ...A, w: A.w.clone().setY(.8), up: -.2 }); this.foot(lead1, T + .03, { ...A });
    this.foot(back, lead, { ...this.stay(back), up: .5, down: false }); this.foot(back, lead + .08, { l: [-nx * 5.0 - (bok ? 0 : .8), 2.0, -nz * 5.0], wobec: a, up: .9, yaw: a - s1 * .3 }); this.foot(back, T, { l: [-nx * 4.6 - (bok ? 0 : .8), 1.4, -nz * 4.8], wobec: a, up: .7, yaw: a - s1 * .5 }); this.foot(back, T + .09, { ...B });
  }

  /** Ustawia stopy kolejno: najpierw ta, która stoi dalej. */
  kroki(at, R, L, hop = .8) { const far = (s, g) => this.feet[s].at.distanceTo(V(g.w.x, 0, g.w.z)) + Math.abs(wrap(this.feet[s].yaw - g.yaw)) * .4, q = far('R', R) > far('L', L) ? [['R', R], ['L', L]] : [['L', L], ['R', R]]; q.forEach(([s, g], i) => { const t = .02 + i * at * .42; this.foot(s, t, this.stay(s)); this.foot(s, t + at * .5, { ...g, hop }); }); }
  /** Zwody, zamach: a = kierunek przelotu. */
  kosa(wind, a) {
    if (!this.gotowy()) return; const K = this.K, L = !!this.cur && this.cur.m[0] > 0 && this.cur.m[2] < .3, q = (n) => (L ? mir(P[n]) : P[n]), x = L ? -1 : 1, c = this.start('kosa', ['zamL'], wind + .3, { frame: a, L }), m = c.tor.m.k[0].v; if (m[2] < .3) this.pusc(q('kosa').m[0]); this.strona = x;
    this.key(wind * .55, q('kosa'), .5); this.key(wind - .03, q('kosaN'), 0); const R = this.spot(K.pos, a, [-2.8 * x, -3.2, -1.1 * x]), F = this.spot(K.pos, a, [1.8 * x, 2.8, .1 * x]); this.kroki(wind * .62, L ? F : R, L ? R : F);
  }
  /** Zwody, przelot z cięciem: tylna noga przechodzi do przodu, więc staje bokiem, a ostrze zawija się za bark. */
  tnie(from, dir, len, D, slide = 1.1) {
    if (!this.gotowy()) return; const a = Math.atan2(dir.x, dir.z), L = !!this.cue?.L, q = (n) => (L ? mir(P[n]) : P[n]), x = L ? -1 : 1, end = from.clone().addScaledVector(dir, len + slide), r = L ? 'L' : 'R', l = L ? 'R' : 'L'; this.start('tnie', ['zamP', 'garda'], D + .22 + .42, { frame: a, L });
    this.key(.035, q('tnieA'), .3, ['p', 'h', 'c', 'g']); this.key(D * .5, q('tnieS'), .3); this.key(D, q('tnieB'), .2); this.key(D + .24, q('tnieF'), .3); this.key(D + .60, { ...q('tnieF'), p: [.1 * x, 7.0, 0], c: [1.0 * x, -.12, 0], h: [.55 * x, 0, 0] }, .3);
    const F = this.spot(end, a, [-1.5 * x, 3.7, .5 * x]), B = this.spot(end, a, [2.6 * x, -3.4, 1.1 * x]);
    this.foot(r, D * .55, { l: [-1.2 * x, 2.6, 5.6], up: -.2, yaw: a }); this.foot(r, D - .01, { ...F, w: F.w.clone().setY(.9), up: -.25 }); this.foot(r, D + .04, F);
    this.foot(l, D * .7, { l: [1.6 * x, 2.8, -6.0], up: 1.1, yaw: a + .5 * x }); this.foot(l, D + .05, { ...B, w: B.w.clone().setY(.85), up: .35 }); this.foot(l, D + .18, B);
  }
  /** Cięcie z trzech stron: Król zaczyna od lewej, tak jak idzie jego cios. */
  trzy(wind, a) {
    if (!this.gotowy()) return; const K = this.K, c = this.start('trzy', ['zamL'], wind + .3, { frame: a, L: true }), m = c.tor.m.k[0].v, q = (n) => mir(P[n]); if (m[2] < .3 || m[0] < 0) this.pusc(q('wyrok').m[0]);
    this.key(wind * .30, q('wyrok'), 1); this.key(wind * .52, q('wyrok'), 0); this.key(wind * .80, q('osiada'), .6); this.key(wind - .04, { ...q('osiada'), p: [1.5, 5.9, -1.5] }, 0);
    const A = this.spot(K.pos, a, [-1.2, .8, -.1]), B = this.spot(K.pos, a, [1.4, -.8, .6]), R = this.spot(K.pos, a, [-1.8, 2.4, -.1]), L = this.spot(K.pos, a, [3.0, -2.9, 1.1]); this.kroki(wind * .32, A, B, .6);
    this.foot('L', wind * .52, B); this.foot('L', wind * .74, { ...L, hop: .8 }); this.foot('R', wind * .56, A); this.foot('R', wind * .78, { ...R, hop: .7 });
  }
  scina(D, a) {
    if (!this.gotowy()) return; const K = this.K, q = (n) => mir(P[n]); this.start('scina', ['zamP', 'garda'], D + .95, { frame: a, L: true });
    this.key(D * .22, { p: [.3, 5.8, .4], h: [.25, .10, 0], c: [.70, .10, .02], g: [0, 0, 0] }, .3, ['p', 'h', 'c', 'g']); this.key(D * .5, q('scinaS'), .2); this.key(D * .86, q('scinaB'), .2); this.key(D + .22, q('scinaF'), .3); this.key(D + .60, q('scinaF'), 0); this.key(D + .92, { ...q('scinaF'), p: [-.2, 7.0, 0], c: [-.7, -.08, 0], h: [-.4, 0, 0] }, .3);
    this.foot('L', .05, this.stay('L')); this.foot('L', D * .62, { ...this.spot(K.pos, a, [1.6, 3.4, .3]), hop: 1.2 }); this.foot('R', D * .5, this.stay('R')); this.foot('R', D * .95, { ...this.spot(K.pos, a, [-2.8, -2.2, -.9]), hop: .5 }); // tylna noga robi krok w cios
  }
  /** Wir: przyczajenie przed skokiem. */
  spreza(T, a) { if (!this.gotowy()) return; const K = this.K, c = this.start('spreza', ['skok'], T + .3, { frame: a }), m = c.tor.m.k[0].v; if (m[0] > 0 || m[2] < .3) this.pusc(-2.7); this.key(T * .62, P.spreza, .5); this.key(T - .02, { ...P.spreza, p: [-.8, 4.6, -.6] }, 0); this.kroki(T * .6, this.spot(K.pos, a, [-2.8, -1.5, -.8]), this.spot(K.pos, a, [2.6, 1.8, .1])); }
  /** Wir w powietrzu: pozy kręcą się razem z nim. zamiata: drugi skok kończy się płaskim cięciem przy ziemi. */
  wir(D, zamiata) {
    if (!this.gotowy()) return; this.start('wir', ['krag'], D + .3, { air: true, wprost: true }); this.key(D * .12, P.wzbija, .5); this.key(D * .32, P.bak, .5); this.key(D * .58, { ...P.bak, c: [-.15, .04, -.16], p: [0, 8.2, 0] }, 0);
    if (zamiata) { this.key(D * .80, { ...P.bak, p: [0, 7.4, 0], b: [-.92, .36, .10] }, 0); this.key(D - .01, P.zmiata, 0); } else { this.key(D * .80, P.wznosi, 0); this.key(D * .87, P.wznosi, 0); this.key(D, P.wbity, 0); }
    this.foot('R', .03, { ...this.stay('R'), up: .6, down: false }); this.foot('R', D * .16, { l: [-.9, .2, -1.8], up: 1.1, obrot: -.2 }); this.foot('R', D * .45, { l: [-1.4, 2.2, -2.6], up: .9, obrot: -.3 }); this.foot('R', D * .8, { l: [-1.6, 3.4, -.4], up: .5, obrot: -.3 }); this.foot('R', D, { l: [-3.0, .7, -1.9], obrot: -.8 });
    this.foot('L', .05, { ...this.stay('L'), up: .5, down: false }); this.foot('L', D * .18, { l: [1.2, 2.6, 1.2], up: .4, obrot: .1 }); this.foot('L', D * .45, { l: [1.4, 4.4, 1.8], up: .5, obrot: .2 }); this.foot('L', D * .8, { l: [1.6, 3.0, 1.8], up: .2, obrot: .2 }); this.foot('L', D, { l: [2.6, .7, 2.6], obrot: .1 });
  }
  /** Lądowanie: stopy wbijają się tam, gdzie spadł, ciało jeszcze osiada, a potem wyrywa ostrze szerokim łukiem. */
  krater(zamiata) {
    if (!this.gotowy()) return; const K = this.K, a = K.angle, q = zamiata ? P.zmiata : P.wbity; this.start('krater', ['dzga', 'garda'], 1.05, { frame: a }); this.key(.03, q, 0); this.key(.11, { ...q, p: [q.p[0], q.p[1] - .5, q.p[2]] }, .2); this.key(.30, { ...q, p: [q.p[0], q.p[1] - .1, q.p[2]] }, 0); this.key(.62, P.wyrywa, .8); this.key(1.0, { ...P.wyrywa, p: [-.2, 7.4, 0] }, .3);
    this.foot('R', .02, this.spot(K.pos, a, [-3.0, -1.9, -.8])); this.foot('L', .02, this.spot(K.pos, a, [2.6, 2.6, .1]));
  }
  /** Ogłuszenie trwa T sekund: zachwianie, podparcie, kolano, wzrok na gracza i dźwignięcie się tuż przed końcem. */
  oglusz(T) {
    if (this.K.form === 'Z') { this.osuwa(T); return; } if (this.K.form === 'T') { this.ogluszT(T); return; }
    if (!this.gotowy()) return; const K = this.K, a = K.angle; this.hit = null; const c = this.start('oglusz', ['kleczy'], T + .5, { frame: a }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.5);
    this.key(.13, P.zachwiany, .5); this.key(.44, P.podpiera, .7); this.key(.60, P.podpiera, 0); this.key(1.0, P.kleka, .6); this.key(1.16, { ...P.kleka, p: [.5, 3.75, -1.7], c: [.32, .84, -.24] }, .3); this.key(1.75, { ...P.kleka, p: [.4, 4.0, -1.6] }, 0); this.key(2.0, { ...P.kleka, p: [.3, 4.1, -1.4], g: [0, -.10, -.10] }, 0); this.key(2.35, P.patrzy, .6); this.key(T - .5, { ...P.patrzy, p: [0, 4.3, -.4], c: [-.25, .06, .04] }, 0); // najpierw wzrok, dopiero potem barki this.key(T - .02, P.dzwiga, .4);
    const R = this.spot(K.pos, a, [-1.7, 2.7, -.2]), L0 = this.spot(K.pos, a, [2.2, -2.2, .4]), L = this.spot(K.pos, a, [1.5, -3.7, .1]); this.foot('L', .04, this.stay('L')); this.foot('L', .24, { ...L0, hop: 1.2 }); this.foot('R', .24, this.stay('R')); this.foot('R', .46, { ...R, hop: .9 }); this.foot('L', .66, L0); this.foot('L', .98, { ...L, w: L.w.clone().setY(1.15), up: 1.25 }); this.foot('L', T - .45, { ...L, w: L.w.clone().setY(1.15), up: 1.25 }); this.foot('L', T - .02, { ...this.spot(K.pos, a, [1.7, -.6, .4]), hop: .8 });
  }

  /** Stopa na kolanie: czubek na posadzce, pięta w górze. */
  kolano(at, a, x, z) { const q = this.spot(at, a, [x, z, .1]); q.w.setY(1.15); return { ...q, up: 1.25 }; }
  zawis(s, t, l, up, obrot = 0) { this.foot(s, t, { l, up, obrot }); }
  oderwij(s, t) { this.foot(s, t, { ...this.stay(s), up: .6, down: false }); }

  /** Wyrok: przysięga przed skokiem. */
  przysiega(T, a) { if (!this.gotowy()) return; const at = this.K.pos, c = this.start('przysiega', ['skok'], T + .3, { frame: a }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.5); this.key(T * .6, P.przysiega, .5); this.key(T - .02, { ...P.przysiega, p: [0, 4.5, -.7], c: [0, .20, 0], g: [0, -.30, 0] }, 0); this.kroki(T * .55, this.spot(at, a, [-2.4, 1.0, -.5]), this.spot(at, a, [2.4, -.9, .5])); }
  /** Wyrok w powietrzu: wzlot, zawis i spadek w podanych czasach. */
  wyrokLot(UP, HANG, FALL) {
    if (!this.gotowy()) return; const A = UP + HANG, T = A + FALL; this.start('wyrokLot', ['nurek', 'dzgaUp', 'dzga'], T + .3, { air: true }); this.key(UP * .26, { ...P.wzlata, b: [.35, .90, .25] }, .4); this.key(UP * .62, P.wzlata, .3); this.key(UP, P.wisi, .3); this.key(A - .02, { ...P.wisi, p: [0, 8.9, -.4], c: [0, -.54, 0] }, 0); this.key(A + FALL * .34, P.spadaW, .4); this.key(T - .02, P.spadaW, 0);
    this.oderwij('R', .05); this.zawis('R', UP * .3, [-.8, -.2, -1.2], 1.2); this.zawis('R', UP, [-1.3, 2.4, -2.2], 1.1); this.zawis('R', A, [-1.3, 2.7, -2.5], 1.1); this.zawis('R', A + FALL * .4, [-1.2, 3.0, -4.6], 1.2); this.zawis('R', T, [-1.7, .9, 1.8], 0);
    this.oderwij('L', .04); this.zawis('L', UP * .3, [1.0, 1.6, .8], .5); this.zawis('L', UP, [1.4, 4.2, 1.8], .5); this.zawis('L', A, [1.4, 4.4, 2.0], .5); this.zawis('L', A + FALL * .4, [1.3, 2.2, -3.6], 1.2); this.zawis('L', T, [1.5, 1.2, -3.2], 1.2);
  }
  /** Wyrok, uderzenie: jedno kolano na posadzce, głowa opada, a potem podnosi się pierwsza. */
  wyrokWbity() { if (!this.gotowy()) return; const at = this.K.pos, a = this.K.angle; this.start('wyrokWbity', ['dzga'], .8, { frame: a }); this.key(.03, P.wrosly, 0); this.key(.10, { ...P.wrosly, p: [0, 3.6, -.6], c: [.05, .80, 0] }, .2); this.key(.28, { ...P.wrosly, g: [0, -.40, 0] }, 0); this.foot('R', .02, this.spot(at, a, [-1.7, 2.4, -.2])); this.foot('L', .02, this.kolano(at, a, 1.5, -3.6)); }
  /** Wyrywa ostrze z posadzki i zwija się do obrotu; potem obrót na lewej nodze, prawa w powietrzu. */
  wydziera(T, a) { if (!this.gotowy()) return; const at = this.K.pos, q = mir(P.wydziera); this.start('wydziera', ['zamL'], T + .3, { frame: a, L: true }); this.key(T * .30, { p: [0, 5.6, -1.2], h: [0, .04, 0], c: [.20, .10, 0], g: [0, -.10, 0] }, .3, ['p', 'h', 'c', 'g']); this.key(T * .66, q, .6); this.key(T - .02, { ...q, p: [1.0, 5.8, -1.0] }, 0); { const q = this.spot(at, a, [.1, 4.2, .4]); q.w.setY(1.1); this.foot('R', .11, { ...q, down: false }); } this.foot('R', .24, { ...this.spot(at, a, [-1.9, 2.0, -.1]) }); this.foot('L', .17, this.stay('L')); this.foot('L', T * .72, { ...this.spot(at, a, [2.7, -1.6, .9]), hop: .7 }); } // prawa rusza od razu, bo Król obraca się szybko i nogi by się skrzyżowały
  odkos(D) { if (!this.gotowy()) return; const q = mir(P.odkos); this.start('odkos', ['krag'], D + .2, {}); this.key(.05, q, .4); this.key(D - .01, q, 0); this.foot('L', .05, { l: [.2, .6, 0], hop: .5, obrot: .2 }); this.foot('L', D + .1, { l: [.2, .6, 0], obrot: .2 }); this.oderwij('R', .03); this.zawis('R', .09, [-2.0, 2.0, -3.4], .7, -.3); this.zawis('R', D - .03, [-2.2, 1.8, -3.0], .5, -.3); this.zawis('R', D + .08, [-2.2, .6, -1.6], 0, -.5); }

  /** Korona: berło w górę, a gdy korona stanie nad graczem, dźwiga ją oburącz przez cały deszcz. Nogi same dostawiają się, gdy obraca się za graczem. */
  berlo(T) {
    if (!this.gotowy()) return; const c = this.start('korona', ['unosi'], 9, { nogi: [[-1.9, .3, -.4], [2.1, -.5, .5]] }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(4.8); this.key(.16, { ...P.berlo, p: [0, 7.6, -.4], c: [-.2, .06, 0] }, .3, ['p', 'c', 'h', 'g']); this.key(.46, P.berlo, .5); this.key(T - .12, P.berlo, 0); this.key(T + .16, P.dzwigaK, .4);
    for (let i = 1; i < 6; i++) this.key(T + .16 + i * .62, { ...P.dzwigaK, p: [i % 2 ? .35 : -.35, 7.3 - i * .10, -.2], c: [i % 2 ? .10 : -.10, -.18 + i * .02, i % 2 ? .07 : -.07] }, 0); // ciężar korony powoli wgniata go w posadzkę
  }
  /** Zrywa koronę na dół (hit: kiedy uderza w posadzkę), a potem sięga ku graczowi i zaciska pięść tak długo, jak zaciska się korona. */
  napina(T) { if (!this.gotowy()) return; const n = this.cue?.nogi; this.start('napina', ['unosi'], T + .3, { nogi: n ?? [[-1.9, .3, -.4], [2.1, -.5, .5]] }); this.key(T * .7, P.napina, .3); this.key(T, P.napina, 0); }
  straca(hit, D) {
    if (!this.gotowy()) return; const a = this.K.angle, at = this.K.pos; this.start('straca', ['wbija'], hit + D + .5, { frame: a }); this.key(.11, P.straca, .3); this.key(hit - .10, { ...P.straca, p: [0, 5.2, -.2] }, 0); this.key(hit, { ...P.straca, p: [0, 4.4, -.2], c: [0, .56, 0] }, 0); this.key(hit + .24, P.siega, .5); this.key(hit + .36, P.siega, 0); this.key(hit + D, P.zaciska, 0); this.key(hit + D + .10, { ...P.zaciska, p: [0, 6.2, -.8], c: [.22, .04, 0] }, 0);
    this.kroki(.16, this.spot(at, a, [-2.6, .4, -.6]), this.spot(at, a, [2.6, -.2, .6]), .4);
  }

  /** Sala luster: wezwanie i nakazy, na zmianę pięścią i ostrzem. */
  wezwij() { if (!this.gotowy()) return; const c = this.start('wzywa', ['wzywa', 'wskaz'], 6, { nogi: [[-1.5, .5, -.35], [1.6, -.5, .45]] }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(4.8); this.key(.13, { p: [0, 7.4, 0], h: [0, .06, 0], c: [.15, .22, 0], g: [0, .16, 0] }, .3, ['p', 'h', 'c', 'g']); this.key(.42, P.wzywa, .6); this.key(.8, P.wzywa, 0); this.nr = 0; }
  nakaz() { if (!this.gotowy() || !this.cue?.nogi) return; const q = this.nr++ % 2 ? P.nakazB : P.nakazA, n = this.cue.nogi; this.start('wzywa', ['wzywa', 'wskaz'], 6, { nogi: n }); const pol = (k) => q[k].map((v, j) => lerp(P.wzywa[k][j], v, .45)); this.key(.13, { ...q, p: pol('p'), h: pol('h'), c: pol('c'), g: pol('g') }, .3); this.key(.19, { ...q, p: pol('p'), h: pol('h'), c: pol('c'), g: pol('g') }, 0); this.key(.50, P.wzywa, .5); } // rozkazuje bronią i barkiem: lustra ruszają co ćwierć sekundy, więc całym ciałem wyglądałoby to na drgawki

  /** Przez taflę: podnosi glewię ostrzem w dół (rodzaj: 'przebicie' prosto nad głowę, 'cien' z boku znad barku, 'siatka' zza głowy). */
  nadTafla(T, rodzaj) {
    if (!this.gotowy()) return; const at = this.K.pos, a = this.K.angle, X = rodzaj === 'przebicie', c = this.start('nadTafla', ['dzgaUp'], T + .5, { frame: a, rodzaj }), m = c.tor.m.k[0].v; if (m[2] < .3 || (m[0] < 0) === X) this.pusc(X ? 2.3 : -2.6);
    if (X) { this.key(T * .30, { ...P.wzlata, p: [0, 7.8, 0] }, .4); this.key(T * .62, P.wznosiP, .4); this.key(T - .02, { ...P.wznosiP, p: [0, 9.0, -.5], c: [0, -.46, 0] }, 0); this.kroki(T * .6, this.spot(at, a, [-2.6, .5, -.5]), this.spot(at, a, [2.6, -.6, .5])); }
    else if (rodzaj === 'cien') { this.key(T * .5, P.osiada, .5); this.key(T - .02, { ...P.osiada, p: [-1.6, 5.7, -1.6], c: [-1.5, -.26, .16] }, 0); this.kroki(T * .55, this.spot(at, a, [-3.0, -2.2, -.9]), this.spot(at, a, [2.4, 2.4, .1])); }
    else { this.key(T * .55, P.wznosi, .5); this.key(T - .02, { ...P.wznosi, p: [0, 8.6, -.7], c: [-.10, -.46, 0] }, 0); this.kroki(T * .6, this.spot(at, a, [-2.0, -1.6, -.4]), this.spot(at, a, [1.8, 1.7, .2])); }
  }
  /** Wbija ostrze w taflę i dociska je całym ciałem; chwile: kiedy jeszcze raz napiera (sekundy od uderzenia). */
  wTafle(rodzaj, chwile = []) {
    if (!this.gotowy()) return; const at = this.K.pos, a = this.K.angle, X = rodzaj === 'przebicie', q = X ? P.dociska : rodzaj === 'cien' ? P.wbijaC : P.rozbija; this.start('wTafle', ['dzga'], 9, { frame: a });
    if (X) { this.key(.09, P.przebija, .2); this.key(.20, P.przebija, 0); this.key(.35, q, 0); this.key(.42, { ...q, p: [0, 3.8, .2] }, 0); this.foot('R', .14, this.stay('R')); this.foot('R', .32, { ...this.spot(at, a, [-2.4, 2.4, -.3]), hop: .5 }); this.foot('L', .08, this.stay('L')); this.foot('L', .34, this.kolano(at, a, 1.7, -3.2)); }
    else { this.key(.07, q, .2); this.key(.15, { ...q, p: [q.p[0], q.p[1] - .5, q.p[2]] }, .2); this.kroki(.10, this.spot(at, a, [-2.8, rodzaj === 'cien' ? -1.8 : 2.4, -.6]), this.spot(at, a, [2.6, rodzaj === 'cien' ? 2.8 : -2.4, .4]), .4); }
    let i = 0; for (const t of chwile) { const x = i++ % 2 ? -1 : 1; this.key(t - .16, { ...q, p: [q.p[0], q.p[1] + .9, q.p[2] - .3], c: [q.c[0] - .15 * x, q.c[1] - .16, q.c[2]] }, 0); this.key(t, { ...q, p: [q.p[0], q.p[1] - .4, q.p[2]], c: [q.c[0] + .22 * x, q.c[1] + .06, q.c[2]] }, 0); }
  }

  /** Skok w taflę. */
  doSkoku(T, a) { if (!this.gotowy()) return; const at = this.K.pos, c = this.start('doSkoku', ['skok'], T + .3, { frame: a }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.5); this.key(T * .7, P.doSkoku, .4); this.key(T, { ...P.doSkoku, p: [0, 4.3, -.6] }, 0); this.kroki(T * .6, this.spot(at, a, [-1.7, .7, -.3]), this.spot(at, a, [1.7, -.6, .3]), .5); }
  skacze() {
    if (!this.gotowy()) return; this.start('skacze', ['nurek'], 4, { air: true }); this.key(.10, P.wybija, .3); this.key(.22, P.wybija, 0); this.key(.40, P.lamie, .4); this.key(.62, P.nurkuje, .4);
    for (const [s, x] of [['R', -1], ['L', 1]]) { const d = s === 'L' ? .02 : 0; this.oderwij(s, .04 + d); this.zawis(s, .14 + d, [x * .7, -.5, -.6], 1.2); this.zawis(s, .24 + d, [x * .7, -.3, -.8], 1.2); this.zawis(s, .40 + d, [x * .9, 3.6, 2.4 - d * 20], .5); this.zawis(s, .60 + d, [x * .5, .2, -.5], 1.3); }
  }
  wynurza() { if (!this.gotowy(true)) return; this.start('wynurza', ['nurek'], 3, { air: true }); this.key(.10, P.nurkuje, .3); this.key(.30, P.wynurza, .3); this.zawis('R', .1, [-.5, .2, -.6], 1.2); this.zawis('L', .1, [.5, .2, -.6], 1.2); this.zawis('R', .3, [-1.6, 1.4, 1.2], 0); this.zawis('L', .3, [1.6, 1.8, -1.6], .5); }
  laduje() { if (!this.gotowy()) return; const at = this.K.pos, a = this.K.angle; this.start('laduje', ['garda'], .95, { frame: a }); this.key(.10, P.laduje, .3); this.key(.17, { ...P.laduje, p: [0, 4.0, -.2] }, 0); this.key(.32, { ...P.laduje, g: [0, -.50, 0] }, 0); this.key(.72, { ...P.wyrywa, p: [-.2, 7.2, 0], m: [2.4, 1.0, 0] }, .5); this.foot('R', .04, this.spot(at, a, [-2.8, 1.6, -.6])); this.foot('L', .06, this.spot(at, a, [2.4, -2.2, .6])); }

  // ---------- odbicia z Sali luster: każde ma własny szkielet i własny ruch, trochę inny niż sąsiednie
  /** Odbicie g staje w przyczajeniu; i: które z kolei. */
  kopia(g, i) {
    if (!this.on || this.K.form !== 'P') return; const src = [], dst = [], body = this.cialo; this.K.mesh.traverse((o) => src.push(o)); g.traverse((o) => dst.push(o)); const L = i % 2 === 1, los = (n) => ((i * .618 + n * .37) % 1) - .5, wys = i % 3 === 2, q = P[wys ? 'gora' : 'biodro'], m = L ? mir(q) : q, x = L ? -1 : 1;
    const baza = { ...m, p: [m.p[0], m.p[1] + 1.1 + los(1) * .7, m.p[2] + los(2) * .5], c: [m.c[0] + los(3) * .28, m.c[1] + los(4) * .10, m.c[2]] }, k = { g, i, L, wys, t: 0, T: 0, pary: Object.values(body.J).map((o) => [o, dst[src.indexOf(o)]]).filter((o) => o[1]), stan: { low: 0, fold: {}, rece: {} } };
    k.cur = Object.fromEntries(KAN.map((c) => [c, this.local(baza)[c]])); k.stopy = { [L ? 'L' : 'R']: [-3.6 * x + los(5) * .8, .6, -2.2 + los(6) * .8, -.95 * x, 0], [L ? 'R' : 'L']: [2.1 * x, .6, 2.5 + los(7) * .8, .12 * x, 0] }; k.a = g.rotation.y; k.baza = baza; (this.odbicia ??= []).push(k); this.graj(k, [[.01, baza]], .02); return k;
  }
  /** Klucze ruchu odbicia: [czas, poza, stopy]. */
  graj(k, klucze, T) { const tor = Object.fromEntries(KAN.map((c) => [c, new Tor(k.cur[c])])), st = { R: new Tor(k.stopy.R), L: new Tor(k.stopy.L) }; for (const [t, q, s] of klucze) { const z = this.local(q); for (const c of KAN) if (z[c]) tor[c].add(t + LATE[c] * .3, z[c]); if (s) for (const n of SIDES) if (s[n]) st[n].add(t, s[n]); } Object.assign(k, { tor, st, t: 0, T }); }
  /** Nakaz: to odbicie obraca się na cel i dociska się do ziemi. */
  kopiaRusza(g, a) { const k = this.odbicia?.find((q) => q.g === g); if (!k) return false; const n = P[k.wys ? 'goraN' : 'biodroN'], q = k.L ? mir(n) : n; k.a = a; this.graj(k, [[.20 + (k.i % 3) * .05, { ...q, p: [q.p[0], q.p[1] - .5, q.p[2]] }], [.48, { ...q, p: [q.p[0], q.p[1] - .8, q.p[2] - .3] }]], .6); return true; }
  kopiaWypad(g, D) {
    const k = this.odbicia?.find((q) => q.g === g); if (!k) return; if (k.T3) { this.graj(k, [[.06, { ...KL.pcha, m: [3.0, 1.2, .2], p: [0, 6.5, 1.5] }, { R: [-1.0, 2.8, 5.8, 0, -.3], L: [1.6, 2.9, -6.0, .4, 1.1] }], [D, KL.pcha, { R: [-1.6, .9, 5.0, 0, -.3], L: [2.2, 2.4, -5.4, .6, .9] }], [D + .14, KL.zwala, { R: [-1.6, .6, 3.7, 0, 0], L: [2.4, .7, -4.0, .8, .3] }]], D + .3); return; } const f = (n) => (k.L ? mir(P[n]) : P[n]), x = k.L ? -1 : 1, rear = k.L ? 'L' : 'R', front = k.L ? 'R' : 'L'; k.cel = null;
    this.graj(k, [[.05, f('leciA'), { [front]: [.8 * x, 2.4, 6.0, 0, -.35], [rear]: [-1.4 * x, 3.0, -6.2, -.3 * x, 1.1] }], [D, f('leci'), { [front]: [1.4 * x, .9, 5.4, .1 * x, -.2], [rear]: [-1.8 * x, 2.4, -5.6, -.4 * x, 1.0] }], [D + .16, f('hamuje'), { [front]: [1.5 * x, .6, 3.9, .1 * x, 0], [rear]: [-2.9 * x, .7, -4.0, -.8 * x, .3] }]], D + .3);
  }
  /** Żywe odbicie powtarza Króla o lag sekund później; przed samym ciosem (koniec) dogania go, więc tną razem. */
  zywa(g, lag, koniec) { if (!this.on || this.K.form !== 'P') return; this.cialo.freeze(g); (this.odbicia ??= []).push({ g, lag, koniec, t: 0, pary: g.userData.pairs, zywe: true }); g.userData.pairs = null; }
  kopie(dt) {
    const L = this.odbicia; if (!L?.length) return; this.odbicia = L.filter((k) => k.g.parent); const body = this.cialo, now = this.K.G.time; if (!body) return; const bones = body.sk.boneMatrices, zywe = this.odbicia.some((k) => k.zywe), wlasne = this.odbicia.filter((k) => !k.zywe && (k.t < k.T || !k.raz)), sk = (k) => k.sk ??= (() => { let r = null; k.g.traverse((o) => { if (o.isSkinnedMesh) r ??= o.skeleton; }); return r; })();
    if (zywe) { const h = this.historia ??= []; if (dt) h.push({ t: now, b: bones.slice(), J: new Map(this.odbicia.find((k) => k.zywe).pary.map(([a]) => [a, [a.position.clone(), a.quaternion.clone(), a.visible]])), a: this.K.angle }); while (h.length > 24) h.shift(); } else this.historia = null;
    for (const k of this.odbicia) if (k.zywe) { k.t += dt; const lag = k.lag * clamp((k.koniec - k.t) / .3, 0, 1), h = this.historia; let e = h.at(-1); for (const q of h) if (q.t <= now - lag + 1e-4) e = q; if (!e) continue; for (const [a, b] of k.pary) { const s = e.J.get(a); if (!s) continue; b.position.copy(s[0]); b.quaternion.copy(s[1]); b.visible = s[2]; } sk(k).boneMatrices.set(e.b); sk(k).boneTexture.needsUpdate = true; k.g.userData.kat = lag > .01 ? e.a : undefined; }
    if (!wlasne.length) return; const POLA = ['low', 'fold', 'rece'], moje = POLA.map((n) => body[n]), kosci = bones.slice(), J = Object.values(body.J).map((o) => [o, o.position.clone(), o.quaternion.clone()]), pl = this.K.G.player.pos;
    for (const k of wlasne) {
      const raz = !k.raz; k.raz = true; k.t += dt; for (const n of POLA) body[n] = k.stan[n]; for (const c of KAN) k.cur[c] = k.tor[c].at(k.t); if (k.poza) { const z = this.local(k.poza(dt)); for (const c of KAN) if (z[c]) k.cur[c] = z[c]; } for (const s of SIDES) k.stopy[s] = k.st[s].at(k.t); k.g.rotation.y += wrap(k.a - k.g.rotation.y) * (dt ? 1 - Math.exp(-18 * dt) : 0);
      const { cur } = k, c = this.pose(cur.p, cur.h, cur.c, cur); c.foot = Object.fromEntries(SIDES.map((s) => { const f = k.stopy[s]; return [s, { p: V(f[0], f[1], f[2]), yaw: f[3], up: f[4], pal: 0, down: f[1] < .8 }]; })); const y = clamp(wrap(Math.atan2(pl.x - k.g.position.x, pl.z - k.g.position.z) - k.g.rotation.y), cur.c[0] - 1.35, cur.c[0] + 1.35); c.H = Q().setFromEuler(new THREE.Euler(cur.g[1], y + cur.g[0], cur.g[2], 'YXZ')); c.wiatr = 0; c.bok = 0;
      body.write(c, 1, raz ? undefined : dt); for (const [a, b] of k.pary) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); } const s = sk(k); s.boneMatrices.set(bones); s.boneTexture.needsUpdate = true; for (const n of POLA) k.stan[n] = body[n];
    }
    POLA.forEach((n, i) => { body[n] = moje[i]; }); bones.set(kosci); body.sk.boneTexture.needsUpdate = true; for (const [o, a, b] of J) { o.position.copy(a); o.quaternion.copy(b); }
  }

  // ---------- co klatkę
  gotowy(air = false, form = 'P') { const K = this.K, M = !!this.morf; return this.on && !this.mute && !!this.cialo && (K.form === form || M) && (!K.morph || M) && (!K.thrown || form === 'Z') && (!K.unarmed || form === 'T') && (air || K.stately || !K.lift && !K.flip); } // morf: przemiana, w której obie postacie robią ten sam ruch
  /** Rozstaw stóp w staniu i gardzie, z którego korzysta chód w krol.js. */
  stopy(i) { if (!this.nowe || this.cue && !this.cue.nogi) return null; const g = this.cue?.nogi ?? ({ Z: ROZSTAW_Z, T: ROZSTAW_T }[this.K.form] ?? ROZSTAW)[this.K.pose]; return g ? [g[i][0], .6, g[i][1], g[i][2], 0] : null; }
  /** Zapamiętuje dzisiejszą pozę jako początek nowego ruchu (także starą). */
  grab() {
    const o = this.read(); this.cialo.wzor = this.cialo.poprzednia; { const m = this.cialo.poprzednia, foot = o.foot; if (m) { o.c = this.read(m).c; o.foot = foot; } } if (this.cur) { const k = smooth(this.w); for (const q of KAN) this.cur[q] = this.cur[q].map((v, j) => lerp(o.c[q][j], v, k)); return; } // wraca w połowie przejścia
    this.cur = o.c; this.vel = Object.fromEntries(KAN.map((k) => [k, [0, 0, 0]])); for (const s of SIDES) { const f = this.feet[s], g = o.foot[s], S = this.S, a = this.K.angle; f.at.set(this.K.pos.x + (Math.cos(a) * g.p.x + Math.sin(a) * g.p.z) * S, 0, this.K.pos.z + (-Math.sin(a) * g.p.x + Math.cos(a) * g.p.z) * S); f.y = g.p.y; f.yaw = a + g.yaw; f.up = g.up; f.pal = 0; f.down = g.p.y < .9; }
  }
  /** Poza starego układu w tych samych kanałach. */
  read(z) {
    const { J } = this.cialo, sv = (k) => z?.get(k) ?? this.cialo.saved.get(J[k]) ?? [J[k].position, J[k].quaternion], [T, qc] = sv('torso'), inv = qc.clone().invert(), e = (q) => { const r = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return [r.y, r.x, r.z]; }, loc = (p) => p.clone().sub(T).applyQuaternion(inv), foot = {};
    const [w, qb] = sv('bron'), b = V(0, 0, 1).applyQuaternion(qb), hl = sv('handL')[0], hc = V(...this.cialo.wym.grip).applyQuaternion(sv('handL')[1]).add(hl).sub(w), two = hc.dot(b), off = hc.addScaledVector(b, -two).length();
    const elbow = (s) => { const u = sv('uarm' + s)[0], f = sv('farm' + s)[0], h = sv('hand' + s)[0], d = h.clone().sub(u).normalize(), k = f.clone().sub(u); k.addScaledVector(d, -k.dot(d)); return k.length() > .05 ? arr(k.normalize().applyQuaternion(inv)) : s === 'R' ? ER : EL; };
    for (const s of SIDES) { const [p, q] = sv('foot' + s), r = new THREE.Euler().setFromQuaternion(q, 'YXZ'); foot[s] = { p: p.clone(), yaw: r.y, up: r.x }; }
    return { foot, c: { p: arr(T), h: [this.K.now.r[0] * .6, 0, 0], c: e(qc), g: e(qc.clone().multiply(sv('head')[1])), w: arr(loc(w)), b: arr(b.applyQuaternion(inv)), m: [two, 0, off < .3 ? 1 : 0], hl: arr(loc(hl)), er: elbow('R'), el: elbow('L') } };
  }
  before() { if (this.on) for (const f in this.ciala) this.ciala[f].before(); }
  /** Po starym układzie: decyduje, czyj to ruch, i ustawia szkielet. */
  step(dt, fr, fl) {
    if (!this.on) return; const K = this.K, M = K.morph; if (this.morf) { if (M) this.morf = 2; else if (this.morf === 2) this.morf = 0; this.byla = K.form; } this.forma = !this.morf && M && M.from !== K.form && this.ciala[M.from] && this.w > 0 ? M.from : null; if (!M && this.byla !== K.form) { if (this.byla && this.cur) this.clear(); this.byla = K.form; } const body = this.cialo; if (body && !this.nowe) body.odbitka(); for (const f in this.ciala) { const c = this.ciala[f]; c.keep(); if (c.hard[0]?.layers.mask) for (const m of c.hard) m.layers.disableAll(); if ((c !== body || this.mute) && K.rigs[f].rig.visible && !(this.morf && this.nowe && M?.from === f)) c.plain(); /* schowana postać nic nie liczy */ } if (!body || this.mute) return;
    if (this.cue) { this.cue.t += dt; if (!this.cue.poses.includes(K.pose) || this.cue.t > this.cue.T && (NOWE.includes(K.pose) || K.stately)) this.unframe(); /* poza trwa dłużej niż ruch: trzyma ostatnią klatkę, nigdy nie wraca do starej */ }
    const nowe = !!this.ciala[K.form] && this.gotowy(!!this.cue?.air, K.form) && (!!this.cue || NOWE.includes(K.pose) || K.stately && K.pose === 'idzie'); if (nowe && !this.nowe) this.grab(); this.nowe = nowe; if (!nowe) body.wzor = null;
    const r = dt / (nowe ? .12 : .16); this.n = clamp(this.n + (nowe ? r : -r), 0, 1); this.w = nowe ? 1 : clamp(this.w - r, 0, 1); if (!nowe && this.w <= 0) { this.cur = null; this.n = 0; body.plain(); return; }
    if (nowe && dt) { const was = { ...this.cur }; if (this.cue?.goni) { const d = wrap(K.angle - this.cue.frame); this.cue.frame += d * (1 - Math.exp(-this.cue.goni * dt)); } if (this.cue?.skret) { const s = this.cue.skret; this.cue.frame = s.a + s.d * smooth(this.cue.t / s.T); } if (this.cue?.chod) this.chod(); if (this.cue) this.cur = Object.fromEntries(KAN.map((k) => [k, this.cue.tor[k].at(this.cue.zegar?.() ?? this.cue.t)])); else this.stand(dt); if (this.cue) for (const k of KAN) this.vel[k] = this.cur[k].map((v, j) => clamp((v - was[k][j]) / dt, -120, 120)); }
    { const to = wrap(K.angle - (this.va ?? K.angle)), om = 20; if (!nowe && this.w <= 0 || this.va == null || this.cue?.wprost) { this.va = K.angle; this.vaV = 0; } else if (dt) { const x = clamp(-to, -1.3, 1.3), m = (this.vaV + om * x) * dt, e = Math.exp(-om * dt); this.va = K.angle + (x + m) * e; this.vaV = (this.vaV - om * m) * e; } } // ciało skręca się za kierunkiem z bezwładem: gdy mija maga, obrót się rozpędza i hamuje, a nie przeskakuje; tory i trafienia dalej liczą się od K.angle
    this.steps(dt, nowe, fr, fl); this.draw(dt);
  }
  /** Stanie, garda i krok: każda część dochodzi do pozy jak na sprężynie bez odbicia; biodra najszybciej, ostrze najpóźniej. */
  stand(dt) {
    if (this.K.form === 'Z') { this.standZ(dt); return; } if (this.K.form === 'T') { if (this.K.stately) this.standK(dt); else this.standT(dt); return; } const K = this.K, sp = K.move.length(), go = smooth((sp - 1) / 4), base = K.pose === 'garda' ? P.garda : P.stoi, q = this.local(base), lowy = K.away && K.last === 'cien' && K.pose === 'garda', i = this.local(lowy ? P.goni : P.idzie), dz = lowy ? 1.5 : 1, sw = K.sway || 0, st = K.feet.reduce((s, f) => s + Math.sin(Math.PI * Math.min(1, f.t)), 0), t = K.G.time;
    const RATE = { p: 11, h: 11, c: 9.5, g: 12, w: 8, b: 7, m: 7, hl: 8, er: 8, el: 8 };
    for (const k of KAN) { const om = RATE[k] * (K.pose === 'garda' ? 1.25 : 1), e = Math.exp(-om * dt); this.cur[k] = this.cur[k].map((v, j) => { let to = lerp(q[k][j], i[k][j], go); if (k === 'm' && j === 0 && this.cur.m[2] >= .02 && Math.sign(to) !== Math.sign(v)) to = v; const x = v - to, m = this.vel[k][j] + om * x; this.vel[k][j] = (this.vel[k][j] - om * m * dt) * e; return to + (x + m * dt) * e; }); }
    if (this.cur.m[2] < .02) this.cur.m[0] = lerp(q.m[0], i.m[0], go); else if ( Math.sign(this.cur.m[0]) !== Math.sign(q.m[0])) this.cur.m[2] = Math.max(0, this.cur.m[2] - dt * 4);
    this.plus = { p: [0, go * (st * .28 - .34) + Math.sin(t * 1.5) * .035 * (1 - go), 0], h: [-sw * .24 * go * dz, 0, sw * .08 * go * dz], c: [sw * .30 * go * dz, Math.sin(t * 1.5) * .010 * (1 - go), -sw * .05 * go], hl: [0, go * Math.abs(sw) * .5, -sw * 2.2 * go] }; // chód: biodra idą za nogą, barki naprzeciw; w miejscu tylko oddech
  }
  /** Topielec: to samo, ale wolniej, a broń i ręce wloką się daleko za biodrami. */
  standZ(dt) {
    const K = this.K, go = smooth((K.move.length() - .4) / 2.6), q = this.local(K.pose === 'garda' ? Z.garda : Z.stoi), i = this.local(Z.idzie), f = K.pose === 'garda' ? 1.25 : 1, RATE = { p: 7, h: 7, c: 6, g: 7, w: 5, b: 4.2, m: 5, hl: 4.6, er: 6, el: 6 };
    for (const k of KAN) { const om = RATE[k] * f, e = Math.exp(-om * dt); this.cur[k] = this.cur[k].map((v, j) => { let to = lerp(q[k][j], i[k][j], go); if (k === 'm' && j === 0 && this.cur.m[2] >= .02 && Math.sign(to) !== Math.sign(v)) to = v; const x = v - to, m = this.vel[k][j] + om * x; this.vel[k][j] = (this.vel[k][j] - om * m * dt) * e; return to + (x + m * dt) * e; }); }
    if (this.cur.m[2] < .02) this.cur.m[0] = lerp(q.m[0], i.m[0], go); else if (Math.sign(this.cur.m[0]) !== Math.sign(q.m[0])) this.cur.m[2] = Math.max(0, this.cur.m[2] - dt * 4);
    this.chod(go);
  }
  /** Ciężki krok: przy każdym postawieniu nogi całe ciało opada na nią, a barki i wolna ręka idą spóźnione. */
  chod(go = smooth((this.K.move.length() - .4) / 2.6)) {
    const K = this.K, sw = K.sway || 0, st = K.feet.reduce((s, f) => s + Math.sin(Math.PI * Math.min(1, f.t)), 0), t = K.G.time, o = Math.sin(t * 1.1), b = 1 - go, z = this.wlecze = (this.wlecze ?? 0) + (sw - (this.wlecze ?? 0)) * (1 - Math.exp(-5 * (K.dt || 0)));
    this.plus = { p: [-sw * .35 * go, go * (st * .55 - .45) + o * .07 * b, 0], h: [-sw * .20 * go, 0, sw * .07 * go], c: [z * .30 * go + Math.sin(t * .6) * .03 * b, (1 - st) * .05 * go + o * .022 * b, -z * .10 * go + Math.sin(t * .7) * .015 * b], hl: [-z * .3 * go, go * Math.abs(z) * .5 + o * .05, -z * 2.6 * go + Math.sin(t * .8) * .12 * b] };
  }
  /** Stopy: w ruchu z kluczy, w staniu z chodu w krol.js. Chód zawsze wie, gdzie stoją. */
  /** Skąd stopa wyrusza. Stopa oderwana od ziemi leci razem z ciałem od miejsca, w którym była przy nim w chwili oderwania. Gdyby ruszała z punktu na posadzce, przy zrywie zostawałaby w tyle i w dwie klatki doganiała ciało. */
  wDrodze(f, A, B, sn, cs, wld) {
    if (!A.w || !B.l) return wld(A).clone(); const K = this.K, s = B.wobec === undefined ? sn : Math.sin(B.wobec), c = B.wobec === undefined ? cs : Math.cos(B.wobec);
    if (!A.przy) { let x = A.w.x - K.pos.x, z = A.w.z - K.pos.z; if (f.rel && Math.hypot(f.rel.x - x, f.rel.z - z) < 3) x = f.rel.x, z = f.rel.z; const k = Math.min(1, 5.6 * this.S / (Math.hypot(x, z) || 1)); /* dalej noga i tak nie sięga */ x *= k; z *= k; A.przy = [c * x - s * z, A.w.y, s * x + c * z]; }
    const [x, y, z] = A.przy; return V(K.pos.x + c * x + s * z, y, K.pos.z - s * x + c * z);
  }
  /** Miejsce lądowania, do którego noga jeszcze nie sięga: stopa wyciąga się w jego stronę, a nie ucieka przed ciałem i wraca. */
  zasieg(w) { const c = this.K.pos, x = w.x - c.x, z = w.z - c.z, d = Math.hypot(x, z), R = 7 * this.S; /* tuż za zasięgiem nogi, więc przejście do prawdziwego miejsca jest niewidoczne */ return d > R ? V(c.x + x / d * R, w.y, c.z + z / d * R) : w; }
  steps(dt, nowe, fr, fl) {
    const K = this.K, S = this.S, a0 = K.angle, a = this.cue ? this.cue.frame ?? this.va ?? a0 : a0, sn = Math.sin(a), cs = Math.cos(a), t = this.cue?.zegar?.() ?? this.cue?.t ?? 0, wld = (k) => { if (k.w) return k.w; const s = k.wobec === undefined ? sn : Math.sin(k.wobec), c = k.wobec === undefined ? cs : Math.cos(k.wobec); return V(K.pos.x + (c * k.l[0] + s * k.l[2]) * S, k.l[1], K.pos.z + (-s * k.l[0] + c * k.l[2]) * S); };
    SIDES.forEach((s, i) => {
      const f = this.feet[s], old = K.feet[i]; if (!nowe) return;
      if (this.cue && !this.cue.nogi) {
        const k = f.k; let j = 1; while (j < k.length && k[j].t < t) j++; const A = k[j - 1], B = k[j] ?? A, u = B === A ? 1 : clamp((t - A.t) / (B.t - A.t), 0, 1), e = smooth(u), p = this.wDrodze(f, A, B, sn, cs, wld).lerp(A.l && B.w ? this.zasieg(B.w) : wld(B), e); f.y = p.y + (B.hop ?? 0) * Math.sin(Math.PI * u); f.at.copy(p).setY(0); { const y = (k) => (k.obrot !== undefined ? a + k.obrot : k.yaw); f.yaw = y(A) + wrap(y(B) - y(A)) * e; } f.up = lerp(A.up, B.up, e) + (B.hop ?? 0) * .3 * Math.sin(Math.PI * u); f.pal = lerp(A.pal, B.pal, e); f.down = B === A ? A.down : A.down && B.down && !B.hop; if (this.cue.grunt) this.naStopniu(f, dt);
        if (dt) { old.at.copy(f.at); old.yaw = f.yaw; old.t = 1; old.y = .6; old.landed = false; old.free = false; }
      } else { const g = i ? fl : fr, y = f.y; const s0 = Math.sin(a0), c0 = Math.cos(a0); f.at.set(K.pos.x + (c0 * g[0] + s0 * g[2]) * S, 0, K.pos.z + (-s0 * g[0] + c0 * g[2]) * S); f.y = K.stately ? g[1] + (old.t < 1 ? .22 * Math.sin(Math.PI * old.t) : 0) : dt ? lerp(y, g[1], 1 - Math.exp(-30 * dt)) : g[1]; /* na schodach bez spóźnienia: stopa nie zahacza o krawędź */ f.yaw = a0 + g[3]; f.up = dt ? lerp(f.up, g[4], 1 - Math.exp(-28 * dt)) : g[4]; f.pal = dt ? f.pal * Math.exp(-14 * dt) : 0; f.down = old.t >= 1; }
      (f.rel ??= V()).set(f.at.x - K.pos.x, f.y, f.at.z - K.pos.z);
    });
  }
  draw(dt) {
    const K = this.K, body = this.cialo, S = this.S, a = K.angle, sn = Math.sin(a), cs = Math.cos(a), { cur, w } = this; if (this.plus) { const s = this.plusG ??= {}, e = Math.exp(-18 * dt); for (const k in this.plus) { const q = s[k] ??= { x: [...this.plus[k]], v: [0, 0, 0] }; this.plus[k].forEach((to, j) => { const x = q.x[j] - to, m = (q.v[j] + 18 * x) * dt; q.x[j] = to + (x + m) * e; q.v[j] = (q.v[j] - 18 * m) * e; }); } } /* prędkość chodu skacze co klatkę, gdy coś go popycha: ciało jej nie powtarza */ const pw = this.pw = clamp((this.pw ?? 0) + (this.cue && !this.cue.chod || !this.nowe ? -dt : dt) / .2, 0, 1), pl = pw ? this.plusG : null, pk = smooth(pw), add = (k) => (pl?.[k] ? cur[k].map((v, j) => v + pl[k].x[j] * pk) : cur[k]); // kołysanie kroku i oddech gasną i wracają płynnie, gdy atak się zaczyna i kończy
    const o = this.dodaj(cur, add, dt), c = this.pose(o.p, o.h, o.c, o.q); c.foot = {};
    for (const s of SIDES) { const f = this.feet[s], x = f.at.x - K.pos.x, z = f.at.z - K.pos.z; c.foot[s] = { p: V((x * cs - z * sn) / S, f.y, (x * sn + z * cs) / S), yaw: wrap(f.yaw - a), up: f.up, pal: f.pal, down: f.down }; }
    let gdzie = wrap(K.toPlayer() - a); if (Math.abs(gdzie) > 2.2 && gdzie * (this.strona ?? 0) < 0) gdzie = -gdzie; else this.strona = Math.sign(gdzie); /* mag za plecami: głowa zostaje przy jednym barku */ const look = clamp(gdzie, -1.25, 1.25), y = ((c) => clamp(K.stately || this.cue?.air && !this.cue.patrz || this.cue?.name === 'wypad' && this.cue.t < .2 ? 0 : look, c - 1.35, c + 1.35))(wrap(o.c[0])); { const x = -wrap(y - (this.look ?? 0)), m = ((this.lookV ?? 0) + 17 * x) * dt, e = Math.exp(-17 * dt); this.look = (this.look ?? 0) - x + (x + m) * e; this.lookV = ((this.lookV ?? 0) - 17 * m) * e; } c.H = Q().setFromEuler(new THREE.Euler(cur.g[1], this.look + cur.g[0], cur.g[2], 'YXZ')); // głowa zawsze szuka gracza
    if (w < 1) { const o = this.read(), q = this.pose(o.c.p, o.c.h, o.c.c, o.c, 0), k = smooth(w); q.H = euler(o.c.g); for (const v of ['P', 'w', 'b', 'hl', 'eR', 'eL']) c[v].lerpVectors(q[v], c[v], k); for (const v of ['Qh', 'Qc', 'H']) c[v].copy(q[v].slerp(c[v], k)); for (const v of ['two', 's', 'grip']) c[v] = lerp(q[v], c[v], k); for (const s of SIDES) { const f = c.foot[s], g = o.foot[s]; f.p.lerpVectors(g.p, f.p, k); f.yaw = g.yaw + wrap(f.yaw - g.yaw) * k; f.up = lerp(g.up, f.up, k); } }
    const v = V(K.move.x * cs - K.move.z * sn, 0, K.move.x * sn + K.move.z * cs), sp = v.length() || 1; c.wiatr = v.z / sp; c.bok = v.x / sp; const Pm = this.morf && K.morph ? c.P.clone() : null; body.write(c, smooth(this.n), dt); if (Pm) { c.P = Pm; this.ciala[K.morph.from]?.write(c, 1, dt); } /* przemiana: stara postać robi to samo */ if (body.form === 'T') this.luzy(dt);
  }
  /** Odbity cios: ostrze odskakuje w górę, klatka i biodra cofają się, a nogi zostają. */
  odbity() { if (this.nowe) this.hit = { t: 0 }; }
  /** Do pozy dochodzi obrót ramy odniesienia i szarpnięcie po odbiciu. */
  dodaj(cur, add, dt) {
    let p = [...add('p')], h = [...add('h')], c = [...add('c')], q = cur; const f = this.cue?.frame ?? this.va; if (f != null) { const d = wrap(f - this.K.angle), s = Math.sin(d), k = Math.cos(d); p = [k * p[0] + s * p[2], p[1], -s * p[0] + k * p[2]]; h[0] += d; c[0] += d; }
    const H = this.hit; if (H) { H.t += dt; const e = Math.min(1, H.t / .04) * Math.exp(-Math.max(0, H.t - .07) * ({ Z: 4, T: 3.4 }[this.K.form] ?? 5.5)); if (H.t > .9) this.hit = null; p[2] -= 1.9 * e; p[1] -= .5 * e; h[1] -= .16 * e; c[1] -= .66 * e; c[0] -= .30 * e; if (this.K.form === 'T') { c[2] -= .20 * e; h[0] += .18 * e; p[1] += .5 * e; c[1] -= .10 * e; } const b = V(...cur.b).normalize(); b.y += .75 * e; b.normalize(); q = { ...cur, b: arr(b), w: [cur.w[0] - .4 * e, cur.w[1] + 1.3 * e, cur.w[2] - .8 * e] }; }
    for (const k of ['hl', 'w']) { const x = add(k); if (x !== cur[k]) q = { ...q, [k]: x }; } const o = { p, h, c, q }; if (this.nowe) { if (this.K.form === 'Z') this.dodajZ(o, dt); else if (this.K.form === 'T') this.dodajT(o, dt); } return o;
  }
  /** Kanały -> stery szkieletu. */
  pose(p, h, cc, q, n = 1) { const Pp = V(...p), Qh = euler(h), Qc = euler(cc), { T } = this.cialo.spine(Pp, Qh, Qc, n), at = (v) => V(...v).applyQuaternion(Qc).add(T); return { P: Pp, Qh, Qc, w: at(q.w), b: V(...q.b).normalize().applyQuaternion(Qc), hl: at(q.hl), two: q.m[0], s: q.m[1], grip: clamp(q.m[2], 0, 1), eR: V(...q.er), eL: V(...q.el) }; }
}
for (const k in Klatka) if (k in Topielec || k in Ruch.prototype) throw new Error('krol_klatka: nazwa zajęta: ' + k);
for (const k in Sceny) if (k in Klatka || k in Topielec || k in Ruch.prototype) throw new Error('krol_sceny: nazwa zajęta: ' + k);
Object.assign(Ruch.prototype, Topielec, Klatka, Sceny);
