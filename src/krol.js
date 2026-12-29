import * as THREE from 'three';
import { toon } from './toon.js?v=cb0275b6';
import { ARENA_R } from './world.js?v=cb0275b6';
import { Boss } from './boss.js?v=cb0275b6';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { play } from './audio.js?v=cb0275b6';
import { bladeTrail } from './smuga.js?v=cb0275b6';
import { shared } from './fx.js?v=cb0275b6';
import { Ruch } from './krol_ruch.js?v=cb0275b6';
import { islands } from './krol_cialo.js?v=cb0275b6';
import { przekroj, bryla, FALE_BRYLY } from './fala_bryla.js?v=cb0275b6';
import { Pletwa } from './krol_pletwa.js?v=cb0275b6';

/**
 * Trzeci boss: Zatopiony Król. Dwie postacie na jednym szkielecie (modele/krol.py):
 * Z = zatopiony (ciężki, zgarbiony, w rdzy i pąklach), P = w swoim prime (lekki, szybki, złota maska).
 * Faza I: zatopiony, powolny, ale każdy ruch sięga daleko (kotwica, zamach, rafa, odpływ, dwór topielców). Faza II (tafla) jest jeszcze w budowie.
 */
const THIGH = 4.2, SHIN = 4.3;                     // długości kości nóg, jak u Dyrygenta (ręce w RIG)
const SCALE = { Z: .62, P: .58, T: .68 }; // T: Klatka (faza III), większa od Topielca
const GRIP = { T: new THREE.Vector3(0, -1.013, .56), Z: new THREE.Vector3(0, -1.013, .56), P: new THREE.Vector3(0, -0.9679, 0.5418) };  // środek pięści w układzie dłoni (modele/krol.py: grip_at): tędy idzie drzewce, wzdłuż osi x dłoni                    // zatopiony jest wyraźnie większy
/** Stawy w układzie tułowia. Topielec (Z) jest zgarbiony: głowa i barki wysunięte do przodu i niżej, ręce dłuższe. */
const RIG = { Z: { head: [0, 5.1, 1.8], sh: [1.9, 4.45, 1.0], cape: [0, 4.5, -.25], arm: 3.5 }, T: { head: [0, 5.1, 1.8], sh: [1.9, 4.45, 1.0], cape: [0, 4.5, -.25], arm: 3.5 }, P: { head: [0, 5.75, .1], sh: [2.55, 4.8, .05], cape: [0, 5.0, -.85], tail: [0, 1.1, -.85], arm: 3 } };
const ROPE = { n: 18, len: 6.4, link: .3 };          // łańcuch od lewego nadgarstka do końca drzewca, w metrach
const TAU = Math.PI * 2, { clamp, lerp } = THREE.MathUtils;
const V = (...a) => new THREE.Vector3(...a), DOWN = V(0, -1, 0), FRONT = V(0, 0, 1);
const LEVEL = new THREE.Quaternion();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Pozy w układzie modelu: +z przód, -x jego prawa ręka (trzyma halabardę).
 * p miednica, r [obrót, pochylenie, przechył] tułowia, hr prawa dłoń, hl lewa (null = trzyma drzewce w odległości two od prawej),
 * b kierunek halabardy, fr/fl stopy [x, y, z, obrót, zadarcie], h głowa.
 */
const POSE = {
  Z: {
    czeka: { p: [0, 8.1, -.3], r: [.15, .06, 0], hr: [-4.3, 6.2, 2.4], hl: [3.4, 5.9, 3.0], b: [-.88, -.4, -.25], fr: [-1.0, .6, .8, -.15, 0], fl: [1.05, .6, -.6, .25, 0], h: [-.22, .1, 0] },
    garda: { p: [0, 7.1, -.2], r: [.55, .26, 0], hr: [-1.8, 8.8, 2.8], hl: null, two: 3.6, b: [.30, .42, 1], fr: [-.9, .6, 2.2, -.1, 0], fl: [1.2, .6, -2.4, .9, 0], h: [.2, -.5, 0] },
    wbija: { p: [0, 5.4, .4], r: [.2, .55, 0], hr: [-1.0, 7.4, 5.2], hl: null, two: 3.0, b: [0, -1, .25], fr: [-1.3, .6, 2.4, 0, 0], fl: [1.6, .6, -2.6, .5, .5], h: [.35, 0, 0] },
    unosi: { p: [0, 7.9, 0], r: [0, -.12, 0], hr: [-1.4, 14.6, 1.2], hl: [1.2, 13.6, 1.4], b: [0, 1, .1], fr: [-1.1, .6, .6, -.2, 0], fl: [1.1, .6, -.4, .2, 0], h: [-.35, 0, 0] },
    zamL: { p: [0, 7.3, -.4], r: [-.9, .15, -.08], hr: [-4.0, 8.6, -1.2], hl: null, two: 3.2, b: [-.75, .25, -.6], fr: [-1.2, .6, 1.8, -.3, 0], fl: [1.4, .6, -2.2, .6, 0], h: [.1, .6, 0] },
    zamP: { p: [0, 6.9, .6], r: [.9, .35, .08], hr: [2.4, 7.8, 4.2], hl: null, two: 3.2, b: [.85, -.05, .5], fr: [-1.0, .6, 2.6, 0, 0], fl: [1.4, .6, -2.0, .9, 0], h: [.2, -.7, 0] },
    zamierz: { p: [0, 7.3, -.6], r: [-.35, .05, 0], hr: [-2.8, 10.8, -3.0], hl: [3.4, 9.6, 3.6], b: [.05, .2, 1], fr: [-1.1, .6, -1.6, -.3, 0], fl: [1.2, .6, 2.2, .3, 0], h: [0, -.3, 0] },
    rzut: { p: [0, 7.0, .6], r: [.5, .45, 0], hr: [-1.4, 10.2, 5.6], hl: [2.6, 8.4, 3.4], b: [0, .1, 1], fr: [-1.0, .6, 2.8, 0, 0], fl: [1.4, .6, -2.4, .8, .3], h: [.1, -.4, 0] },
    ciag: { p: [0, 6.4, -.9], r: [.35, -.15, 0], hr: [-1.8, 8.6, 2.6], hl: [.8, 8.8, 3.2], b: [0, -1, .2], fr: [-1.2, .6, 2.6, 0, 0], fl: [1.3, .6, -2.6, .6, 0], h: [.1, -.3, 0] },
    dwor: { p: [0, 6.8, 0], r: [0, .3, 0], hr: [-1.6, 7.6, 3.4], hl: [3.8, 8.6, 4.8], b: [0, -1, .2], fr: [-1.2, .6, 1.6, 0, 0], fl: [1.3, .6, -1.6, .4, 0], h: [.25, -.2, 0] },
    oddech: { p: [0, 6.2, -.3], r: [0, .6, 0], hr: [-1.0, 7.4, 4.0], hl: [.6, 7.8, 4.4], b: [0, 1, .08], fr: [-1.2, .6, .8, -.2, 0], fl: [1.2, .6, -.8, .3, 0], h: [.55, 0, 0] },
    kleczy: { p: [0, 3.9, 0], r: [.1, .62, .1], hr: [-1.6, 6.0, 4.0], hl: [2.4, 4.6, 3.2], b: [0, 1, .15], fr: [-1.0, .6, 2.8, 0, 0], fl: [1.1, .9, -3.8, 0, 1.2], h: [.5, .2, .3] },
  },
  P: {
    czeka: { p: [0, 8.1, 0], r: [.25, -.04, 0], hr: [-3.4, 8.9, 1.4], hl: [2.7, 8.8, .9], b: [.05, 1, .12], fr: [-.75, .6, .5, -.15, 0], fl: [.75, .6, -.3, .25, 0], h: [-.05, -.15, 0] },
    garda: { p: [0, 7.6, 0], r: [.80, .06, 0], hr: [-1.2, 10.2, 3.4], hl: null, two: 3.2, b: [.18, .55, 1], fr: [-.6, .6, 2.4, 0, 0], fl: [.9, .6, -2.4, 1.1, 0], h: [-.05, -.75, 0] },
    kleczy: { p: [0, 4.2, 0], r: [.1, .55, .1], hr: [-1.6, 6.4, 3.6], hl: [2.2, 5.0, 3.0], b: [0, 1, .15], fr: [-1.0, .6, 2.8, 0, 0], fl: [1.1, .9, -3.8, 0, 1.2], h: [.45, .2, .25] },
    // laska władzy: unosi halabardę drzewcem w dół i uderza nim w posadzkę
    unosi: { p: [0, 8.4, -.2], r: [.05, -.05, 0], hr: [-1.5, 11.6, 2.6], hl: [1.2, 12.4, 2.4], b: [0, 1, .08], fr: [-.8, .6, .3, -.1, 0], fl: [.8, .6, -.3, .15, 0], h: [-.25, 0, 0] },
    wbija: { p: [0, 7.5, .3], r: [.18, -.05, 0], hr: [-1.5, 6.6, 3.0], hl: [1.2, 7.4, 2.8], b: [0, 1, .08], fr: [-.9, .6, .8, -.1, 0], fl: [.9, .6, -.6, .15, 0], h: [.2, 0, 0] },
    // skok w taflę: ręce z halabardą nad głową, ostrzem naprzód, ciało wyprostowane
    nurek: { p: [0, 8.6, 0], r: [0, 0, 0], hr: [-.7, 13.4, .9], hl: [.7, 12.6, 1.0], b: [0, 1, .05], fr: [-.35, .6, -.3, 0, .4], fl: [.35, .6, -.3, 0, .4], h: [-.35, 0, 0] },
    // pchnięcie w dół, w swoją posadzkę: po drugiej stronie tafli ostrze wychodzi z podłogi w górę
    dzgaUp: { p: [0, 8.2, -.3], r: [-.1, 0, 0], hr: [-1.2, 12.2, 1.8], hl: [1.0, 13.0, 1.6], b: [0, -1, .3], fr: [-.8, .6, .6, -.1, 0], fl: [.9, .6, -.8, .2, 0], h: [-.2, 0, 0] },
    dzga: { p: [0, 6.4, .8], r: [.55, 0, 0], hr: [-1.0, 6.0, 4.2], hl: [.9, 7.0, 4.0], b: [0, -1, .35], fr: [-.8, .6, 2.2, -.1, 0], fl: [.9, .6, -2.0, .3, 0], h: [.35, 0, 0] },
    // cięcia w pojedynku (faza II) i wir glewii: ostrze daleko w bok, ręce wyprostowane
    zamL: { p: [0, 7.4, -.3], r: [-.9, .15, -.08], hr: [-4.0, 9.0, -1.0], hl: null, two: 3.0, b: [-.75, .25, -.6], fr: [-1.0, .6, 1.8, -.3, 0], fl: [1.2, .6, -2.2, .6, 0], h: [.1, .6, 0] },
    zamP: { p: [0, 7.0, .6], r: [.9, .35, .08], hr: [2.4, 8.2, 4.2], hl: null, two: 3.0, b: [.85, -.05, .5], fr: [-.8, .6, 2.6, 0, 0], fl: [1.2, .6, -2.0, .9, 0], h: [.2, -.7, 0] },
    // zryw przodem: ciało nisko i pochylone, glewia ciągnie się za nim ostrzem do tyłu, prawa noga odpycha się z tyłu
    ped: { p: [0, 6.0, .9], r: [0, .75, 0], hr: [-1.9, 7.6, -2.4], hl: null, two: 3.0, b: [-.1, .12, -1], fr: [-.8, .6, -2.4, 0, .4], fl: [.9, .6, 2.6, .2, 0], h: [-.55, 0, 0] },
    // zwód bokiem w jego lewo / prawo: twarzą do gracza, miednica zostaje w tyle, ciało przechyla się w stronę ruchu, glewia gotowa przed nim
    zwodL: { p: [-.5, 6.5, 0], r: [-.25, .3, .32], hr: [-1.3, 9.0, 3.0], hl: null, two: 3.0, b: [.15, .3, 1], fr: [-2.5, .6, .3, -.4, 0], fl: [1.5, .6, -.5, .5, 0], h: [-.2, .25, 0] },
    zwodP: { p: [.5, 6.5, 0], r: [.25, .3, -.32], hr: [-1.6, 9.0, 3.0], hl: null, two: 3.0, b: [.15, .3, 1], fr: [-1.5, .6, .5, -.5, 0], fl: [2.5, .6, -.3, .4, 0], h: [-.2, -.25, 0] },
    // postawa do wypadu jak u szermierza: bokiem, szeroki wykrok, tułów prosty, glewia przy biodrze ostrzem do przodu, głowa na wprost
    sztychW: { p: [0, 7.25, .3], r: [.75, -.02, 0], hr: [-2.4, 8.4, -1.2], hl: null, two: 3.0, b: [.05, .04, 1], fr: [-.8, .6, 2.6, -.05, 0], fl: [1.2, .6, -2.4, 1.1, 0], h: [-.15, -.75, 0] },
    // władca luster: wyprostowany, glewia pionowo przy boku drzewcem do posadzki, wolna ręka uniesiona w stronę gracza
    wzywa: { p: [0, 8.5, -.1], r: [.15, -.14, 0], hr: [-2.7, 8.8, .9], hl: [2.8, 12.4, 4.4], b: [0, 1, .06], fr: [-1.1, .6, .4, -.25, 0], fl: [1.1, .6, -.5, .3, 0], h: [-.3, .1, 0] },
    // nakaz: dłoń wyrzucona naprzód, w stronę gracza: na ten znak rusza odbicie
    wskaz: { p: [0, 8.3, .2], r: [-.2, -.04, 0], hr: [-2.7, 8.6, .7], hl: [1.9, 10.8, 6.8], b: [0, 1, .1], fr: [-1.1, .6, .2, -.25, 0], fl: [1.1, .6, -.6, .3, 0], h: [-.2, .2, 0] },
    // przysiad przed skokiem: kolana nisko, glewia uniesiona
    skok: { p: [0, 5.0, -.2], r: [.2, .6, 0], hr: [-1.6, 7.0, 2.0], hl: null, two: 3.0, b: [0, .6, .8], fr: [-1.0, .6, .8, -.2, 0], fl: [1.0, .6, -1.2, .3, 0], h: [-.4, 0, 0] },
    krag: { p: [0, 6.8, 0], r: [0, .3, 0], hr: [-4.6, 7.6, 1.0], hl: null, two: 3.0, b: [-1, .05, .1], fr: [-1.6, .6, 1.0, -.3, 0], fl: [1.6, .6, -1.0, .3, 0], h: [0, 0, 0] },
    wypad: { p: [0, 5.2, 2.2], r: [.95, .40, 0], hr: [-.4, 8.6, 9.0], hl: [3.0, 10.4, -4.6], b: [0, -.05, 1], fr: [-.5, .6, 6.6, 0, 0], fl: [.9, .9, -5.4, .9, .7], h: [-.25, -1.0, 0] },
  },
};
POSE.T = { ...POSE.P, ...POSE.Z }; // Klatka (faza III): ciało Topielca, więc jego postawa; ruchy Pękniętego zostają pod ręką
// pozy kluczowe Klatki (proporcje Topielca: długie ręce, barki nisko)
Object.assign(POSE.T, {
  // skok: przysiad ze sprężeniem, wybicie z bronią odchyloną w tył, szczyt z bronią wysoko oburącz i podkurczonymi nogami, spadanie, uderzenie w wykroku
  przyczaj: { p: [0, 5.4, -.4], r: [.25, .6, 0], hr: [-1.8, 6.8, 2.4], hl: null, two: 3.4, b: [.1, .3, 1], fr: [-1.4, .6, 1.4, -.25, 0], fl: [1.5, .6, -1.6, .45, .2], h: [-.5, -.2, 0] },
  wzlot: { p: [0, 8.8, 0], r: [0, -.25, 0], hr: [-1.2, 13.8, -1.0], hl: null, two: 3.0, b: [0, .7, -.7], fr: [-.5, 1.4, -1.0, 0, .6], fl: [.6, .6, .6, 0, .3], h: [-.35, 0, 0] },
  szczyt: { p: [0, 7.8, .2], r: [0, -.35, 0], hr: [-.5, 15.2, -.4], hl: null, two: 3.0, b: [0, .45, -1], fr: [-.9, 3.0, 1.4, 0, .4], fl: [.9, 2.4, .2, 0, .4], h: [-.2, 0, 0] },
  spad: { p: [0, 7.4, .6], r: [0, .55, 0], hr: [-.8, 10.4, 4.6], hl: null, two: 3.0, b: [0, -.55, 1], fr: [-.8, 1.6, 1.4, 0, .2], fl: [.9, .8, -1.2, 0, .1], h: [.2, 0, 0] },
  uderz: { p: [0, 5.0, .9], r: [.15, .8, 0], hr: [-1.0, 5.4, 5.6], hl: null, two: 3.0, b: [0, -1, .3], fr: [-1.5, .6, 2.8, 0, 0], fl: [1.6, .6, -2.6, .7, .3], h: [.35, 0, 0] },
  // rzut płatem: wolna ręka wyrzucona naprzód (bronią zamach w tył) albo zamach bronią naprzód, na zmianę
  rzutA: { p: [0, 7.0, .3], r: [-.7, .35, 0], hr: [-3.4, 8.4, -1.6], hl: [2.0, 10.8, 6.8], b: [-.6, .35, -.7], fr: [-1.1, .6, 2.0, -.3, 0], fl: [1.4, .6, -2.0, .6, 0], h: [.05, .6, 0] },
  rzutB: { p: [0, 6.8, .6], r: [.8, .45, 0], hr: [1.2, 9.2, 5.6], hl: [-2.6, 8.2, -1.8], b: [.7, .25, .7], fr: [-1.0, .6, 2.6, 0, 0], fl: [1.5, .6, -2.2, .9, 0], h: [.1, -.6, 0] },
  rzutAw: { p: [0, 7.2, -.3], r: [.7, .1, 0], hr: [-2.6, 8.8, 2.0], hl: [3.4, 10.2, -2.6], b: [.1, .3, 1], fr: [-1.0, .6, 1.4, -.3, 0], fl: [1.3, .6, -1.8, .5, 0], h: [0, -.5, 0] },
  rzutBw: { p: [0, 7.2, -.4], r: [-.8, .1, 0], hr: [-4.4, 9.6, -2.4], hl: [2.2, 8.4, 3.0], b: [-.8, .3, -.4], fr: [-1.2, .6, 1.6, -.3, 0], fl: [1.3, .6, -1.8, .5, 0], h: [0, .6, 0] },
  // kołowrót: ramiona szeroko, broń wyciągnięta poziomo w bok, nisko na nogach
  // Ostatnia audiencja: siedzi na tronie, prawa dłoń trzyma broń wbitą obok, lewa na poręczy, głowa lekko w dół
  // koniec walki: idzie do tronu wyprostowany, broń jak laska; czasem słabnie (kroczyS), ale się nie garbi
  kroczy: { p: [0, 8.3, -.2], r: [0, -.2, 0], hr: [-3.4, 7.6, 2.6], hl: [2.9, 5.6, .8], b: [-.08, 1, .2], fr: [-1.0, .6, .6, -.1, 0], fl: [1.0, .6, -.4, .15, 0], h: [-.4, 0, 0] },
  kroczyS: { p: [0, 7.8, 0], r: [.05, .1, .06], hr: [-3.0, 6.8, 3.2], hl: [2.6, 5.4, 1.4], b: [-.1, 1, .35], fr: [-1.1, .6, .9, -.1, 0], fl: [1.1, .6, -.5, .15, 0], h: [-.2, .1, 0] },
  // bez broni (odstawił ją, zanim ruszył do tronu): ręce przy bokach, raz prosto, raz dłoń przy pękniętej piersi
  idzie: { p: [0, 8.4, -.2], r: [0, -.18, 0], hr: [-2.6, 6.7, 1.4], hl: [2.6, 6.7, 1.4], b: [0, -1, .1], fr: [-1.0, .6, .6, -.1, 0], fl: [1.0, .6, -.4, .15, 0], h: [-.38, 0, 0] },
  idzieS: { p: [0, 8.1, 0], r: [.04, .05, .05], hr: [-2.7, 6.6, 1.6], hl: [1.1, 9.6, 2.9], b: [0, -1, .1], fr: [-1.1, .6, .9, -.1, 0], fl: [1.1, .6, -.5, .15, 0], h: [-.2, .1, 0] },
  // siadanie: biodra cofnięte i nisko nad siedziskiem, tułów pochylony, dłonie już na poręczach
  sadza: { p: [0, 6.0, -1.2], r: [0, .42, 0], hr: [-4.1, 6.9, 1.6], hl: [4.1, 6.9, 1.6], b: [0, -1, .1], fr: [-1.5, .6, 1.0, -.15, 0], fl: [1.5, .6, .8, .2, 0], h: [-.2, 0, 0] }, // stopy zostają tam, gdzie staną na tronie: nie suną w przysiadzie
  tronB: { p: [0, 4.85, -1.4], r: [0, -.06, 0], hr: [-4.1, 7.05, .85], hl: [4.1, 7.05, .85], b: [0, -1, .1], fr: [-1.6, .6, 3.0, -.15, 0], fl: [1.6, .6, 2.6, .2, 0], h: [.22, 0, 0] },
  tron: { p: [0, 5.0, -1.4], r: [0, -.1, 0], hr: [-5.2, 7.2, 2.2], hl: [4.0, 7.35, 2.4], b: [-.06, 1, .12], fr: [-1.6, .6, 3.0, -.15, 0], fl: [1.6, .6, 2.6, .2, 0], h: [.22, 0, 0] },
  krag: { p: [0, 6.6, 0], r: [0, .25, 0], hr: [-6.0, 8.6, .8], hl: null, two: 3.0, b: [-1, .05, .15], fr: [-1.8, .6, 1.0, -.3, 0], fl: [1.8, .6, -1.0, .3, 0], h: [0, 0, 0] },
});
const KEYS = ['p', 'r', 'hr', 'hl', 'b', 'fr', 'fl', 'h'];
/** Nowy atak = metoda o tej nazwie + wpis tutaj. */
const ATTACKS = {
  zamach: { text: 'Królewski zamach: odbij albo wyjdź z zasięgu!', from: 1 },
  kotwica: { text: 'Kotwica: zejdź z linii rzutu, a potem przeskocz łańcuch!', from: 1 },
  rafa: { text: 'Rafa: koral wyrasta liniami, zejdź z nich!', from: 1 },
  odplyw: { text: 'Odpływ: schowaj się za koralem przed falą!', from: 1 },
  dwor: { text: 'Dwór topielców: nie stój w miejscu!', from: 1 },
};
/** Faza II (Pęknięty): w świecie gracza pojedynek, z drugiej strony tafli ataki przez taflę. */
const DUEL = {
  sztych: { text: 'Błysk: zejdź z linii wypadu!' },
  zwody: { text: 'Zwody: patrz, z której strony wyjdzie przelot!' },
  obrot: { text: 'Wir glewii: odbija się od krateru i spada znowu! Uciekaj spod każdego upadku i przeskakuj fale!' },
  odlamki: { text: 'Korona odłamków: biegaj przed deszczem szkła, a gdy korona spadnie, przeskocz ją albo wyjdź poza nią!' },
  echo: { text: 'Sala luster: odbicia przecinają cię po kolei, a potem tną z trzech stron!' },
  pekniecie: { text: 'Wyrok: wisi nad tobą i spada! Zejdź spod niego, a potem nie podbiegaj od razu!' },
};
const THROUGH = {
  przebicie: { text: 'Przebicie: ostrze wyjdzie spod posadzki!' },
  cien: { text: 'Cień pod taflą: uciekaj przed nim!' },
  siatka: { text: 'Pękająca tafla: stań między pęknięciami, a potem między kręgami!' },
};
/** Faza III (Klatka): tafla pękła, oba światy są jednym, a Król łączy wodę Topielca ze złotem i szkłem Pękniętego. */
const KLATKA = {
  dwie: { text: 'Dwie bronie: zamach halabardą, a zaraz po nim wypad glewią!' },
  grad: { text: 'Grad płatów: rzuca zbroją prosto w ciebie, płat za płatem! Uciekaj w bok!' },
  skok: { text: 'Skok topielca: spada na ciebie, a płaty rozpryskują się z miejsca upadku!' },
  kolowrot: { text: 'Kołowrót: wiruje z bronią i goni cię! Uciekaj zrywem albo odbij!' },
  wcielenia: { text: 'Dwa wcielenia: wodne odbicie tnie łukiem, złote robi wypad, a on sam spada na ciebie!' },
  wirToni: { text: 'Wir toni: wciąga cię do środka! Wybiegnij pod prąd, zanim wybuchnie!' },
  trojkat: { text: 'Trójkąt: trzy przeloty przez ciebie, a potem ich linie wybuchają naraz!' },
  lancuch: { text: 'Łańcuch z płatami: zamiata całe koło, przeskakuj go!' },
  podloga: { text: 'Pękająca podłoga: tafla zapada się od brzegów, uciekaj do środka!' },
  audiencja: { text: 'Ostatnia audiencja: Król wstępuje na tron i rośnie. Odbijaj jego wyroki!' },
}
const AUD = .15; // przy tylu życiach (część całego) Król raz na walkę zasiada na tronie
const AUD_LOW = .05, BIG = ['trojkat', 'wcielenia']; // audiencja czeka na trzy różne dokończone ataki, w tym jeden z BIG; życie spada wtedy dalej, a dopiero poniżej AUD_LOW wolniej
/** Ucieczka gracza przez taflę: sekundy po drugiej stronie, od których Król bije gęściej, dokłada pchnięcia spod posadzki i od których sala pęka od brzegów. */
/**
 * Pobyt po drugiej stronie tafli: licznik nacisku, przy którym skracają się przerwy (rush), zaczynają pchnięcia (stabs) i pękanie sali (evict).
 * slow: tyle razy wolniej rośnie, gdy to Król zanurkował. warn: tyle sekund znacznik wyprzedza pęknięcie, gap: odstęp między pierścieniami.
 * Ostatni pierścień sięga środka wiru, więc bez rany nie da się zostać. hop: kto w tyle sekund wraca przez taflę, na tego czeka pod nią ostrze.
 */
const EXILE = { rush: 1.5, stabs: 2.5, evict: 4.2, max: 9.5, slow: .63, warn: 1.4, gap: 1.15, hop: 6, rings: [14.5, 10, 6.5, 3.4, 0] };
const COLORS = { zbroja: 0x3c5650, rdza: 0x7a4a2a, pakle: 0xc9c2a8, koral: 0xe0795c, wodorost: 0x1f3b2e, szata: 0x1d2b2c, drzewce: 0x4a3020, jasna: 0xe8d9a8, zloto: 0xc08a2c, granat: 0x23407a, wlosy: 0xd8d2c4, mosiadz: 0x9a6a1e,
  koralJ: 0xffb08c, kolcz: 0x1f3331, kolczP: 0x6c6e6a, granatZ: 0x2e4468, podszewka: 0x6e2430, lancuch: 0x55625e, koralF: 0x8c4170, stal: 0x262d38, stalJ: 0x4d5866, szklo: 0x9fd4ec, kolczG: 0x1a2440, gabka: 0xc9a043, kamien: 0x4b6062, zbrojaP: 0x9ea8b2, blada: 0xa3b8b0, rekaw: 0x25303a, koronka: 0xc4cec8, szkloG: 0x20397a, zlotoC: 0x7d5a22 };
const FLAT = ['koral', 'koralJ', 'zloto', 'mosiadz', 'szklo', 'szkloG', 'zlotoC'];
const RYSY = ['rysa1', 'rysa2', 'rysa3']; // świecące rysy Pękniętego: pierwsza od początku fazy II, kolejne przy 2/3 i 1/3 jego życia

export class Krol extends Boss {
  get name() { return 'Zatopiony Król'; }
  get twoWorlds() { return true; }                // tafla, dwa światy i ostrze w fazie III: tylko u Króla (nie mylić z kradzionym atakiem cross)
  get title() { return 'Zatopiony Król'; }
  get attacks() { return ATTACKS; }
  get limits() { return [1, .65, .3]; }           // faza I: zatopiony, faza II: tafla, faza III: pęknięta tafla (Klatka)
  get body() { return this.away ? 0 : 2.6 * (this.giant ?? 1); }
  /** Po drugiej stronie tafli: widać go tylko w odbiciu, czary przez nią nie przechodzą, a on nie zagradza drogi. */
  get away() { const T = this.G.world.tafla; return !!T && (this.side ?? 'toni') !== T.here; }
  hits(p, k) { return !this.away && super.hits(p, k); }
  /** Faza III: płaty zbroi krążące wokół Klatki zatrzymują część kul i zaklęć (ostrze z bliska bije w pełni, a gdy płaty odlecą, wszystko). */
  hurt(dmg, at, o = {}) {
    if (this.away && o.source !== 'ult') return; // przez taflę nie sięga żaden czar, tylko super atak
    if (this.phase > 2 && !o.blade && !o.sad && o.source !== 'ult' && this.form === 'T' && this.J.plyty?.visible && !this.stunned && this.hp > 0 && !this.invuln) {
      dmg *= .55; if (at && Math.random() < .6) { this.G.fx.burst(at, { n: 8, color: [2.6, 1.9, .7], speed: 6, size: .28, life: .25 }); if (Math.random() < .3) play('deny'); }
    }
    if (this.phase > 2 && !this.audDone && this.form === 'T') { // Ostatnia audiencja zawsze przychodzi, nawet po wielkim ciosie, a żaden cios nie jest za 0
      const k = this.stunned ? 1.5 : 1, M = this.maxHp, d = dmg * k, half = (Math.min(this.hp, M * AUD_LOW) - M * .01) * .5, free = this.hp - M * AUD_LOW;
      dmg = (this.ready ? Math.min(d, Math.max(this.hp - M * (AUD - .01), (this.hp - M * .01) * .5)) : d <= free ? d : Math.max(0, free) + Math.min((d - Math.max(0, free)) * .25, half)) / k; // k: ogłuszony dostaje 1,5 raza więcej (boss.js)
    }
    if (!this.invuln && this.hp > 0) this.krolRuch?.trafiony(dmg);
    return super.hurt(dmg, at, o);
  }
  rayHit(o, dir) { return this.away ? -1 : super.rayHit(o, dir); }
  get girth() { return 3.2; }
  /** Koral, który wyrósł z dna: zasłania przed falą, ale też zagradza drogę. */
  get solids() { return this.posts.length ? [...this.coral, ...this.posts] : this.coral; }
  /** Druga połowa fazy: więcej ciosów naraz. */
  get hot() { const a = this.limits[this.phase - 1], b = this.limits[this.phase] || 0; return this.hp < this.maxHp * (a + b) / 2; }

  /** Czy Król pokazał już dość ataków fazy III, żeby zacząć audiencję. */
  get ready() { const d = this.done; return !!d && d.size >= 3 && BIG.some((k) => d.has(k)); }

  /** Co da się przećwiczyć w treningu. */
  drill(T) {
    const { ult } = this.G;
    return {
      'Sceny': { 'Super atak': () => { ult.charge = 100; ult.tryStart(); }, 'Ogłuszenie': () => { this.script = this.stagger(); this.last = 'stagger'; }, 'Przejście do fazy II': () => T.morph(2), 'Przejście do fazy III': () => T.morph(3), 'Cały ending': () => T.kill() },
      'Ataki Króla': Object.fromEntries(Object.entries({ ...ATTACKS, ...DUEL, ...THROUGH, ...KLATKA }).map(([k, a]) => [a.text.split(':')[0], () => T.attack(k)])),
      'Wersje ataków': Object.fromEntries([['Zamach: zwłoka', 'zamach', 'zwloka'], ['Zamach: obrót', 'zamach', 'obrot'], ['Zamach: cięcie z góry', 'zamach', 'zgory'], ['Kotwica: przyciągnięcie', 'kotwica', 'przyciaga'], ['Kotwica: napięty łańcuch', 'kotwica', 'napiety'], ['Rafa: wybuch koralu', 'rafa', 'wybuch'], ['Odpływ: fala wraca', 'odplyw', 'wraca'], ['Dwór: korytarz', 'dwor', 'korytarz']]
        .map(([name, k, v]) => [name, () => { this.force = { [k]: v }; if (v === 'wybuch' && !this.coral.some((c) => c.r)) for (const a of [-.5, .5]) this.grow(this.inside(this.pos.x + Math.sin(this.angle + a) * 12, this.pos.z + Math.cos(this.angle + a) * 12), true); T.attack(k); }])),
    };
  }

  // ---------- ataki fazy I: zatopiony Król jest powolny, ale każdy jego ruch obejmuje dużą część areny
  next() {
    if (this.phase > 2) { // faza III: jeden świat, ciężkie ataki obu postaci naraz; pod koniec zapada się podłoga
      const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), pick = (l) => l[Math.floor(Math.random() * l.length)];
      const done = this.done ??= new Set(), low = this.hp <= this.maxHp * AUD, wait = !this.audDone && !this.ready;
      if (wait && (low || done.size > 1) && !BIG.some((k) => done.has(k))) return this.start(pick(BIG)); // przed audiencją musi paść Trójkąt albo Wcielenia
      if (d > 18 && this.prev !== 'dopad' && Math.random() < .5) { this.last = this.prev = 'dopad'; this.script = this.dopad(); return; }
      this.since = (this.since ?? 2) + 1;
      if (this.hot && this.since >= 4 && this.prev !== 'podloga') { this.since = 0; return this.start('podloga'); }
      if (this.far > 2.5 && !['skok', 'grad'].includes(this.prev)) { this.far = 0; return this.start(Math.random() < .5 ? 'skok' : 'grad'); } // kto trzyma się z daleka, na tego spada albo rzuca płatami
      const pool = (d < 12 ? ['dwie', 'kolowrot', 'lancuch', 'trojkat', 'wirToni', 'wcielenia'] : ['grad', 'skok', 'kolowrot', 'trojkat', 'wcielenia', 'wirToni']).filter((q) => q !== this.prev && q !== this.prev2 && !(wait && done.has(q))); this.prev2 = this.prev; // bez powtórek dwóch ostatnich ataków
      return this.start(pick(pool));
    }
    if (this.phase > 1) { // faza II: po drugiej stronie tafli bije przez nią, w świecie gracza walczy wręcz; po kilku atakach znowu skacze w taflę
      const T = this.G.world.tafla, p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), pick = (l) => l[Math.floor(Math.random() * l.length)];
      const dive = () => { this.duels = 0; this.last = this.prev = 'nurkuje'; this.script = this.nurkuje(); };
      if (T && !this.dove) { this.dove = true; return dive(); }
      if (this.away) { const k = pick(Object.keys(THROUGH).filter((q) => q !== this.prev)); this.last = this.prev = k; this.script = this[k](); this.G.hud.attack(THROUGH[k].text, 2.2); return; }
      if ((this.duels ?? 0) >= (this.hot ? 4 : 5)) return dive();
      if (d > 16 && this.prev !== 'dopad' && Math.random() < .65) { this.last = this.prev = 'dopad'; this.script = this.dopad(); return; } // daleko: dopada zrywami zamiast iść
      this.duels = (this.duels ?? 0) + 1;
      const fresh = Object.keys(DUEL).filter((q) => q !== this.prev), near = d < 11 ? ['obrot', 'echo', 'sztych', 'zwody'] : ['sztych', 'zwody', 'odlamki', 'pekniecie', 'echo', 'obrot'];
      const chain = ['sztych', 'echo', 'odlamki'].includes(this.prev) && Math.random() < .35; // po niektórych atakach od razu łączy w zwody
      const k = chain ? 'zwody' : pick(near.filter((q) => fresh.includes(q))); this.last = this.prev = k; this.script = this[k](); this.G.hud.attack(DUEL[k].text, 2.2); return;
    }
    const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), fresh = (k) => k !== this.prev, pick = (l) => l[Math.floor(Math.random() * l.length)];
    // łączenia: po rafie, gdy koral stoi, prosi się o falę
    if (this.prev === 'rafa' && this.coral.some((c) => c.r) && Math.random() < .55) return this.start('odplyw');
    // gracz schował się za koralem: wyrywa go kotwicą albo rozsadza rafą
    if (this.cover() && Math.random() < .65) return this.start(pick(['kotwica', 'rafa'].filter(fresh)));
    if (d < 9 && fresh('zamach') && Math.random() < .6) return this.start('zamach'); // z bliska tnie
    if (d > 17 && Math.random() < .55) return this.start(pick(['kotwica', 'odplyw', 'dwor'].filter(fresh))); // z daleka sięga łańcuchem, falą i dworem
    if (!this.bag.length) this.bag = Object.keys(ATTACKS).sort(() => Math.random() - .5);
    if (this.bag[0] === this.prev && this.bag.length > 1) this.bag.push(this.bag.shift());
    this.start(this.bag.shift());
  }
  start(name) {
    this.oneWorld(); this.last = this.prev = name; this.duet = null; this.script = this.G.world.tafla && !!THROUGH[name] !== this.away ? this.sided(name) : this[name](); this.G.hud.attack((ATTACKS[name] ?? DUEL[name] ?? THROUGH[name] ?? KLATKA[name]).text, 2.4);
    if (this.hot && ['kotwica', 'rafa', 'zamach'].includes(name) && Math.random() < .6) this.court = 3.5; // w drugiej połowie dwór sięga też w tle innych ataków
  }
  /**
   * Trening: atak przez taflę potrzebuje Króla po drugiej stronie, a każdy inny obok gracza, więc najpierw przeskakuje. Ataki przez taflę są tylko
   * w fazie II: wybrane w innej fazie otwierają taflę na czas ataku, a potem Król wraca i zostaje faza, którą gracz wybrał.
   */
  *sided(name) {
    const { arena } = this.G, was = this.phase, far = !!THROUGH[name], text = (ATTACKS[name] ?? DUEL[name] ?? THROUGH[name] ?? KLATKA[name]).text; this.dove = true;
    if (far && was !== 2) { this.lent = { phase: was, hp: this.hp }; this.phase = arena.phase = 2; this.hp = this.maxHp * this.limits[1]; yield; }
    for (let n = 0; n < 3 && this.away !== far; n++) yield* this.nurkuje(false, true); // gracz mógł w tym czasie sam przejść na drugą stronę
    this.G.hud.attack(text, 2.4); yield* this[name](); if (!this.lent) return;
    if (this.away) yield* this.nurkuje(false, true); while (this.G.player.dive) yield; this.giveBack();
  }
  /** Oddaje fazę pożyczoną na atak przez taflę, także wtedy, gdy ktoś go przerwał. */
  giveBack() { const L = this.lent; this.lent = null; this.phase = this.G.arena.phase = L.phase; this.hp = L.hp; this.G.world.tafla.flash(); this.oneWorld(); }
  forgetHabits() { super.forgetHabits(); this.lent = null; } // reset i trening: wszystko od nowa
  /** Poza fazą II jest tylko jeden świat: tafla się zamyka, a Król i gracz stoją po tej samej stronie (np. w treningu po zmianie fazy). */
  oneWorld() { const T = this.G.world.tafla; if (this.phase === 2 || !T?.on || this.last === 'transition' || this.hp <= 0 || this.G.finale.on) return; if (this.G.player.dive) this.G.player.stop(true); T.close(this.G); this.side = 'toni'; this.place(); }
  /** Ręce dworu w tle: rzadziej niż w samym ataku, ale trzeba o nich pamiętać. */
  updateCourt(dt) {
    if (!(this.court > 0) || !this.script || this.stunned) { this.court = 0; return; }
    this.court -= dt; this.courtT = (this.courtT ?? 0) - dt; if (this.courtT > 0) return; this.courtT = .6;
    const { fx, player } = this.G, at = this.inside(this.prey.pos.x, this.prey.pos.z, 1.5); this.mark(at, { r: 3, dur: .9, color: [1.2, .5, 1.0] }); play('carve');
    this.later(.9, () => { this.arms(at); play('splash'); if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 3 && player.pos.y < 1.6) player.hurt(this.heavy(8), at, 14); });
  }
  /** Ile razy w tej klatce ma się zdarzyć coś, co przy 60 klatkach zdarza się `p` razy na klatkę. Na sekundę wychodzi tyle samo przy każdej liczbie klatek. */
  ile(p, dt) { return Math.floor(p * 60 * (dt || 0) + Math.random()); }
  spark(p, dt, at, o) { const c = this.ile(p, dt); if (c) this.G.fx.burst(at, { ...o, n: o.n * c }); }
  later(d, fn) { (this.jobs ??= []).push({ t: d, fn }); }
  afterScript() {
    if (this.phase > 2 && KLATKA[this.last]) (this.done ??= new Set()).add(this.last); // tylko dokończone: ogłuszenie i super atak przerywają
    if (['rest', 'stagger', 'transition'].includes(this.last)) { this.combo = this.hot ? 5 : 4; this.idle = .4; return; }
    if (this.phase > 2) { this.idle = this.last === 'dopad' ? .05 : Math.random() < .2 ? .05 : .4; return; } // czasem łączy atak w atak
    if (this.phase > 1) { this.idle = this.last === 'dopad' ? .02 : .12; return; }
    if (--this.combo > 0) { this.idle = this.hot ? .1 : .22; return; }
    this.last = 'rest'; this.script = this.rest();
  }
  *pause(d, fn) { for (let t = 0; t < d;) { const dt = yield; t += dt; fn?.(dt, t); } }

  /** Gdzie jest dłoń z halabardą i gdzie jej ostrze. */
  /** Dłoń ze starego układu: tory płytek liczą się od niej, więc nowe ruchy nie zmieniają trafień. */
  dlon(s) { const J = this.J[`hand${s}`], o = this.krolRuch?.on && this.krolRuch.ciala[this.form]?.saved.get(J); return o ? this.rigs[this.form].rig.localToWorld(o[0].clone()) : J.getWorldPosition(V()); }
  handPos() { return this.J.handR.getWorldPosition(V()); }
  /** Prosta od `from` w kierunku `dir`: jak daleko do krawędzi areny. */
  edge(from, dir, m = 1) { const R = ARENA_R - m, b = from.x * dir.x + from.z * dir.z; return -b + Math.sqrt(Math.max(0, b * b - from.x * from.x - from.z * from.z + R * R)); }
  /** Gdzie gracz będzie za `t` sekund, jeśli nie zmieni kierunku. */
  ahead(t) { const { pos, vel } = this.prey; return this.inside(pos.x + vel.x * t, pos.z + vel.z * t, 2); }

  /**
   * Kotwica: rzuca halabardą na łańcuchu wzdłuż wyraźnej linii aż do krawędzi areny, a potem robi z łańcuchem jedno z trzech:
   * szarpie go i zamiata nisko wycinek areny, przyciąga się po nim do halabardy i ląduje z uderzeniem,
   * albo trzyma go napiętego nisko nad wodą i obchodzi halabardę, tak że łańcuch idzie przez arenę jak lina.
   * Kto chowa się za koralem, temu rzuca w koral: łańcuch go oplata, a szarpnięcie wyrywa go z dna.
   */
  *kotwica() {
    const { fx, player, hud } = this.G, n = this.hot ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const cover = this.cover();
      this.go('zamierz', 7); this.krolRuch?.mierzy(i ? .55 : .8); play('chain'); yield* this.pause(i ? .55 : .8, (dt) => this.face(this.toPlayer(), dt, 4));
      const from = this.pos.clone().setY(0), to = cover ? V(cover.x, 0, cover.z) : this.ahead(.35), dir = to.clone().sub(from).setY(0); if (dir.lengthSq() < .5) dir.set(Math.sin(this.angle), 0, Math.cos(this.angle)); dir.normalize();
      const a = Math.atan2(dir.x, dir.z), len = cover ? Math.max(4, from.distanceTo(to) - 1) : this.edge(from, dir, 1.5);
      if (cover) hud.attack('Kotwica: wyrywa twój koral!', 1.6);
      const at = yield* this.hurl(from, dir, len);
      let kind = this.take('kotwica') ?? (cover ? 'zamiata' : this.vary('kotwica', this.hot ? ['zamiata', 'przyciaga', 'napiety'] : ['zamiata', 'przyciaga', 'zamiata', 'napiety']));
      if (from.distanceTo(at) < 9 && kind !== 'zamiata') kind = 'zamiata';
      if (kind === 'przyciaga') { hud.attack('Kotwica: przyciąga się po łańcuchu, zejdź z linii!', 1.8); yield* this.haul(from, at, dir); continue; }
      if (kind === 'napiety') { hud.attack('Kotwica: łańcuch idzie nisko, przeskocz go!', 1.8); yield* this.taut(at); continue; }
      const side = (player.pos.x - from.x) * dir.z - (player.pos.z - from.z) * dir.x > 0 ? -1 : 1;
      yield* this.yank(from, a, at, side, cover);
      this.stow(); this.krolRuch?.lapie(); play('chain'); this.go('garda', 9); yield* this.pause(.35);
    }
    yield* this.pause(.6);
  }
  /** Rzut: halabarda leci wzdłuż znacznika, łańcuch odwija się z dłoni. Zwraca miejsce, w którym się wbiła. */
  *hurl(from, dir, len, W = 4.4, wind = .7) {
    const { fx, player } = this.G, a = Math.atan2(dir.x, dir.z);
    this.mark(from, { w: W, len, angle: a, dur: wind }); play('chain'); this.krolRuch?.napinaZ(wind, a);
    yield* this.pause(wind, (dt) => this.face(a, dt, 10));
    this.go('rzut', 26); this.krolRuch?.rzuca(len / 62, a); play('glewia'); play('chain'); const S = this.spear(), at = V(); let hit = false;
    for (let d = 0; d < len;) {
      const dt = yield; d = Math.min(len, d + 62 * dt); at.copy(from).addScaledVector(dir, d).setY(lerp(4.2, 1.0, d / len));
      S.position.copy(at); S.quaternion.setFromUnitVectors(FRONT, V(dir.x, -.18, dir.z).normalize()); this.chain(at);
      const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
      if (!hit && Math.abs(along - d) < 2.4 && off < W / 2 + .2 && player.pos.y < 3.2) hit = !!player.hurt(this.heavy(16), at, 30);
    }
    S.quaternion.setFromUnitVectors(FRONT, V(dir.x, -.75, dir.z).normalize()); play('thud'); fx.shake(.3); fx.burst(at, { n: 40, color: [.6, 1.8, 1.9], speed: 9, up: 6, gravity: 18, life: .7 }); fx.ring(at.clone().setY(0), [.4, 1.4, 1.4], 4, .5);
    return at;
  }
  /** Szarpnięcie: łańcuch zamiata nisko wycinek areny w stronę, w którą gracz uciekał. Oplecionego koralu nie puszcza: wyrywa go i ciągnie. */
  *yank(from, a, at, side, cover) {
    const { fx, player } = this.G, S = this.thrown, len = from.distanceTo(V(at.x, 0, at.z)), sweep = this.hot ? 2.8 : 2.4, wait = this.hot ? .7 : .85;
    this.go('ciag', 8); this.krolRuch?.zapiera(wait); this.mark(from, { r: len + 1, arc: sweep / 2, angle: a + side * sweep / 2, dur: wait, color: [1.5, .5, .1], low: !cover }); // low: łańcuch idzie nisko, wystarczy podskoczyć
    yield* this.pause(wait, () => { this.chain(at); if (cover) this.spark(.4, this.dt, V(cover.x, 3, cover.z), { n: 3, color: [2, .8, .6], speed: 4, life: .4 }); });
    if (cover) { cover.r = 0; cover.life = 1e9; play('crumble'); fx.shake(.4); } // koral wyrwany: już nie zasłania
    play('chain'); play('slash'); this.krolRuch?.zamiata(side, sweep, .55, a); let hit = false, prev = a;
    for (let t = 0, D = .55; t < D;) {
      const dt = yield; t += dt; const k = Math.min(1, t / D), e = k * k * (3 - 2 * k), ang = a + side * sweep * e, r = len * (1 - .9 * Math.max(0, (k - .75) / .25));
      at.set(from.x + Math.sin(ang) * r, 1.0, from.z + Math.cos(ang) * r); S.position.copy(at); S.quaternion.setFromUnitVectors(FRONT, V(Math.sin(ang + side * 1.2), -.2, Math.cos(ang + side * 1.2)).normalize()); this.chain(at); this.face(ang, dt, 12);
      if (cover) { cover.m.position.set(at.x, -1.5, at.z); cover.m.rotation.z = side * e * 1.2; } // wyrwany koral wlecze się za łańcuchem i tnie wysoko
      const pa = Math.atan2(player.pos.x - from.x, player.pos.z - from.z), pr = Math.hypot(player.pos.x - from.x, player.pos.z - from.z), lo = Math.min(prev, ang) - .03, hi = Math.max(prev, ang) + .03, q = a + wrap(pa - a);
      if (!hit && q >= lo && q <= hi && pr < r + 1 && player.pos.y < (cover && pr > r - 4 ? 5 : 1.3)) hit = !!player.hurt(this.heavy(cover ? 16 : 13), V(from.x, 0, from.z), 25);
      if (k > .2 && k < .9) this.spark(.5, this.dt, at, { n: 3, color: [.6, 1.6, 1.7], speed: 4, life: .4 });
      prev = ang;
    }
    if (cover) { fx.burst(at, { n: 50, color: [2, .8, .6], speed: 11, up: 6, gravity: 16, life: .7 }); play('pekniecie'); cover.life = 0; cover.t = Math.max(cover.t, .01); }
  }
  /** Przyciągnięcie: napina łańcuch, sunie po nim przez wodę do halabardy i ląduje uderzeniem, które rozchodzi się po dnie. */
  *haul(from, at, dir) {
    const { fx, player } = this.G, to = this.inside(at.x - dir.x * 2.5, at.z - dir.z * 2.5, 3), dist = from.distanceTo(to), a = Math.atan2(dir.x, dir.z), speed = 36, R = 10;
    this.go('ciag', 10); this.krolRuch?.zapiera(.6); play('chain'); this.mark(from, { w: 7.2, len: dist, angle: a, dur: .6 }); this.mark(to, { r: R, dur: .6 + dist / speed, color: [1.5, .5, .1], low: true });
    yield* this.pause(.6, () => { this.chain(at); this.spark(.5, this.dt, this.chainFrom(), { n: 2, color: [1.6, 1.2, .6], speed: 3, life: .3 }); });
    this.go('rzut', 20); this.krolRuch?.sunieZ(); play('skid'); let hit = false;
    for (let d = 0; d < dist;) {
      const dt = yield; d = Math.min(dist, d + speed * dt); this.pos.copy(from).addScaledVector(dir, d); this.chain(at); this.face(a, dt, 14);
      this.spark(1, dt, this.pos.clone().setY(.3), { n: 4, color: [.6, 1.8, 1.9], speed: 6, up: 3, life: .4 });
      if (!hit && Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < 3.6 && player.pos.y < 3) hit = !!player.hurt(this.heavy(16), this.pos, 30);
    }
    this.stow(); this.go('wbija', 30); this.krolRuch?.laduje_Z(); play('boom'); fx.shake(.6); fx.ring(to, [.5, 1.8, 1.9], R, .5);
    if (Math.hypot(player.pos.x - to.x, player.pos.z - to.z) < R && player.pos.y < 1.1) player.hurt(this.heavy(15), to, 30);
    yield* this.pause(.75);
  }
  /** Napięty łańcuch: trzyma go nisko nad wodą i obchodzi wbitą halabardę po łuku. Łańcuch przesuwa się przez arenę jak lina. */
  *taut(anchor) {
    const { fx, player } = this.G, A = V(anchor.x, 0, anchor.z), R = Math.max(9, this.pos.distanceTo(A)), a0 = Math.atan2(this.pos.x - A.x, this.pos.z - A.z);
    const pa = Math.atan2(player.pos.x - A.x, player.pos.z - A.z), side = wrap(pa - a0) > 0 ? 1 : -1, span = this.hot ? 2.3 : 2.0, dur = this.hot ? 2.4 : 2.8;
    this.mark(A, { r: R + 1, arc: span / 2 + .05, angle: a0 + side * span / 2, dur, color: [1.5, .5, .1], low: true });
    this.go('ciag', 8); this.krolRuch?.obchodzi(side, dur); play('chain');
    for (let t = 0; t < dur;) {
      const dt = yield; t += dt; const k = Math.min(1, t / dur), ang = a0 + side * span * k;
      const want = this.inside(A.x + Math.sin(ang) * R, A.z + Math.cos(ang) * R, 3); this.moveTo(want.x, want.z, 30, dt); this.face(Math.atan2(A.x - this.pos.x, A.z - this.pos.z), dt, 8);
      const low = this.pos.clone().addScaledVector(A.clone().sub(this.pos).setY(0).normalize(), 2.6).setY(.6); this.chain(low); this.chain(V(A.x, .6, A.z), low, this.links2); this.rope = { a: low.clone().setY(0), b: A }; // od dłoni łańcuch schodzi do wody i biegnie nisko
      // trafia, gdy lina przejdzie przez gracza stojącego na ziemi
      const ab = A.clone().sub(this.rope.a), q = clamp(V(player.pos.x - this.rope.a.x, 0, player.pos.z - this.rope.a.z).dot(ab) / ab.lengthSq(), 0, 1), c = this.rope.a.clone().addScaledVector(ab, q);
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.2 && player.pos.y < .45 && q > .05) player.hurt(this.heavy(12), c, 20); // łańcuch wisi tuż nad wodą: każdy skok nad nim wystarcza
      this.spark(.5, this.dt, this.pos.clone().setY(.4), { n: 3, color: [.7, 1.8, 1.9], speed: 5, up: 3, gravity: 14, life: .45 }); // woda spod stóp: sunie bokiem
      this.spark(.3, this.dt, c.setY(.6), { n: 2, color: [.6, 1.6, 1.7], speed: 3, life: .3 });
    }
    this.rope = null; play('chain'); this.stow(); this.krolRuch?.lapie(); this.go('garda', 9); yield* this.pause(.5);
  }
  /** Koral, za którym chowa się gracz: stoi między nim a Królem, tuż przy graczu. */
  cover() {
    const p = this.prey.pos, D = V(p.x - this.pos.x, 0, p.z - this.pos.z), L = D.length(); if (L < 4) return null; D.divideScalar(L);
    return this.coral.find((c) => { if (!c.r) return false; const x = c.x - this.pos.x, z = c.z - this.pos.z, along = x * D.x + z * D.z, off = Math.abs(x * D.z - z * D.x); return along > L - 7 && along < L && off < 2.6; }) ?? null;
  }
  /** Wersja wymuszona w treningu (albo przez łączenie ataków), jednorazowo. */
  take(k) { const f = this.force?.[k]; if (f) delete this.force[k]; return f; }
  /** Halabarda w locie (kopia tej z dłoni, bo dłoń trzyma łańcuch). */
  spear() {
    if (!this.thrown) { const s = this.thrown = this.J.bron.clone(); s.scale.setScalar(this.S); this.G.scene.add(s); this.J.bron.visible = false; this.links.visible = true; }
    return this.thrown;
  }
  /** Łańcuch z ogniw od dłoni do `to`: prawie napięty, trochę zwisa w środku. Odwija się z lewego przedramienia. */
  chain(to, h = this.chainFrom(), L = this.links) {
    const d = h.distanceTo(to), sag = Math.min(.9, d * .03), pts = [];
    for (let i = 0; i <= 12; i++) { const k = i / 12, p = h.clone().lerp(to, k); p.y = Math.max(.12, p.y - Math.sin(Math.PI * k) * sag); pts.push(p); }
    layLinks(L, pts); L.visible = true; this.hang.visible = false; if (L === this.links) this.linaDo = to.clone(); // tam biegnie łańcuch, więc tam ciągnie pięści (krol_topielec.js)
  }
  chainFrom() { return this.J.handL.getWorldPosition(V()); }
  stow() { if (this.thrown) { this.G.scene.remove(this.thrown); this.thrown = null; } this.J.bron.visible = true; this.links.visible = this.links2.visible = false; this.knots = this.linaDo = null; }
  /** Wolny łańcuch między lewym nadgarstkiem a końcem drzewca: zwisa, kołysze się przy krokach i leży na wodzie. */
  dangle(dt) {
    if (this.thrown || this.unarmed || !this.mesh.visible || this.form === 'P' && !(this.morph?.from === 'Z' && this.morph.k < .45)) { this.hang.visible = false; this.knots = null; return; } // łańcuch ma tylko zatopiony
    const a = this.chainFrom(), b = this.J.bron.localToWorld(V(0, 0, -5.4)), n = ROPE.n, seg = ROPE.len / (n - 1);
    if (!this.knots || this.knots[0].p.distanceTo(a) > 6) this.knots = Array.from({ length: n }, (_, i) => { const p = a.clone().lerp(b, i / (n - 1)); p.y -= Math.sin(Math.PI * i / (n - 1)) * 1.5; return { p, o: p.clone() }; });
    const K = this.knots;
    if (dt) {
      const h = Math.min(dt, 1 / 30);
      for (const k of K) { const v = k.p.clone().sub(k.o).multiplyScalar(.985); k.o.copy(k.p); k.p.add(v); k.p.y -= 22 * h * h; }
      for (let it = 0; it < 14; it++) {
        K[0].p.copy(a); K[n - 1].p.copy(b);
        for (let i = 0; i < n - 1; i++) { const p = K[i].p, q = K[i + 1].p, d = q.clone().sub(p), L = d.length() || 1e-6, f = (L - seg) / L * .5; if (L < seg) continue; d.multiplyScalar(f); if (i) p.add(d); if (i + 1 < n - 1) q.sub(d); }
        for (const k of K) if (k.p.y < .1) k.p.y = .1;
      }
      K[0].p.copy(a); K[n - 1].p.copy(b);
    }
    layLinks(this.hang, K.map((k) => k.p)); this.hang.visible = true;
  }

  /**
   * Królewski zamach: wielkie, płynne cięcia halabardą przez ponad pół areny, tam i z powrotem. Ostrze ciągnie za sobą płachtę wody.
   * Czasem zastyga w górze i tnie później (znacznik wypełnia się wtedy wolniej, więc widać to po nim). Kto wbiegnie mu za plecy,
   * dostaje obrót o pełne koło. Serię kończy często cięciem z góry, które rozcina wodę prostą linią przez całą arenę.
   */
  *zamach() {
    const { hud } = this.G, n = this.hot ? 3 : 2, force = this.take('zamach');
    this.go('garda', 7); // podchodzi, ale tylko na odległość płachty wody, nie pod sam nos
    for (let t = 0; t < 2;) { const dt = yield; t += dt; const p = this.prey.pos; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 12) break; this.moveTo(p.x, p.z, 6.5, dt); this.face(this.toPlayer(), dt, 4); }
    let aim = this.toPlayer(), spun = false;
    for (let i = 0; i < n; i++) {
      const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (!spun && (force === 'obrot' || i && d < 13 && Math.abs(wrap(this.toPlayer() - this.angle)) > 2.1)) { // za plecami: obraca się o pełne koło
        spun = true; hud.attack('Obrót: pełne koło, wyjdź z zasięgu albo odbij!', 1.4); aim = (yield* this.swing(1, this.toPlayer(), { R: 16, HALF: Math.PI, wind: .62, D: .62, track: false, dmg: 16 })); yield* this.pause(.3); continue;
      }
      const hold = force === 'zwloka' && i === 1 || i && Math.random() < (this.hot ? .45 : .3) ? .35 + Math.random() * .3 : 0;
      aim = yield* this.swing(i % 2 ? -1 : 1, aim, { wind: i ? .7 : 1.05, hold, D: this.hot ? .5 : .58 });
      yield* this.pause(i < n - 1 ? .28 : .1);
    }
    if (force === 'zgory' || !force && Math.random() < (this.hot ? .7 : .45)) { yield* this.cleave(); return; }
    this.go('czeka', 5); yield* this.pause(1.0, (dt) => this.face(this.toPlayer(), dt, 2)); // po serii chwila na kontrę
  }
  /** Jedno cięcie po łuku (HALF = pół kąta; Math.PI = pełne koło). hold: zastyga w górze, a znacznik wypełnia się o tyle dłużej. Zwraca, gdzie celował. */
  *swing(side, aim, { R = 22, HALF = 2.3, wind = 1, hold = 0, D = .55, dmg = 18, track = true } = {}) {
    const { fx, player } = this.G, full = HALF > 3; this.go(side > 0 ? 'zamL' : 'zamP', 7); this.krolRuch?.zbiera(side, wind, hold, aim, full); play('draw');
    const e = this.mark(this.pos, { r: R, arc: full ? 0 : HALF, angle: aim, dur: wind + hold, hold: D });
    yield* this.pause(wind + hold, (dt, t) => {
      if (track && t < wind * .6) aim += wrap(this.toPlayer() - aim) * (1 - Math.exp(-2.5 * dt));
      if (t < wind) this.face(aim - side * (full ? 2.6 : .7), dt, full ? 9 : 5); else { this.tilt.z = Math.sin(t * 55) * .012; this.spark(.4, this.dt, this.handPos(), { n: 2, color: [.6, 1.8, 1.9], speed: 2, gravity: 10, life: .5 }); } // zastygł w górze: drży, z ostrza kapie woda
      e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); e.obj.rotation.y = aim; this.krolRuch?.celuj(aim);
      if (t > wind - .25 && t < wind) this.spark(.5, this.dt, this.handPos(), { n: 2, color: [.6, 1.8, 1.9], speed: 3, life: .4 });
    });
    this.tilt.z = 0; this.krolRuch?.tnieZ(side, aim, D, full); play('slash'); play('glewia'); fx.shake(.25);
    const sheet = this.sheet(R, HALF, aim, side), O = this.pos.clone(), from = aim - side * HALF, step = V(Math.sin(aim), 0, Math.cos(aim)), cut = new Set(); let prev = from, hit = false, moved = 0; // O: środek łuku, tam gdzie stał znacznik
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; const k = Math.min(1, t / D), ease = k * k * k * (k * (k * 6 - 15) + 10), th = from + side * 2 * HALF * ease;
      this.angle = full ? th - side * .6 : aim - side * .7 + side * 1.4 * ease; // całe ciało idzie za ostrzem
      if (!full) { const go = 2.4 * ease - moved; moved += go; this.pos.addScaledVector(step, go); this.pos.copy(this.inside(this.pos.x, this.pos.z, 3)); }
      const rel = th - this.angle; this.want = { ...POSE.Z.zamP, b: [Math.sin(rel), .04, Math.cos(rel)], hr: [Math.sin(rel) * 4.6 - .8, 8.2, Math.cos(rel) * 4.6 + .6] }; this.pose = 'ciecie'; this.snap = 30; if (this.krolRuch) this.krolRuch.postep = ease;
      sheet.material.uniforms.uK.value = ease; sheet.position.set(O.x, 1.6, O.z);
      const tip = V(O.x + Math.sin(th) * R * .92, 1.2, O.z + Math.cos(th) * R * .92); this.spark(1, dt, tip, { n: 3, color: [1.2, 2.2, 2.2], speed: 6, up: 4, gravity: 14, life: .45 });
      const inArc = (x, z) => { const dx = x - O.x, dz = z - O.z, pa = th + wrap(Math.atan2(dx, dz) - th); return Math.hypot(dx, dz) < R + .3 && pa >= Math.min(prev, th) - .04 && pa <= Math.max(prev, th) + .04; };
      // trafia, gdy płachta przejdzie przez gracza w tej klatce
      if (!hit && inArc(player.pos.x, player.pos.z) && player.pos.y < 3.6) { hit = true; this.strike(this.heavy(dmg), O, 50); }
      for (const c of this.coral) if (c.r && !cut.has(c) && inArc(c.x, c.z)) { cut.add(c); this.shatter([c], .45); } // przecięty koral pęka i za chwilę rozsypuje się odłamkami
      prev = th;
    }
    sheet.userData.fade = true; this.go(side > 0 ? 'zamP' : 'zamL', 8); this.krolRuch?.niesie(side, full); // dobiega do końca ruchu, z którego od razu bierze następny zamach
    return aim;
  }
  /**
   * Cięcie z góry: unosi halabardę i uderza nią przed siebie. Woda rozstępuje się prostą linią aż do krawędzi areny,
   * a chwilę później wraca z obu stron. Na linii trzeba nie stać w chwili cięcia, a tuż obok niej w chwili powrotu wody.
   */
  *cleave() {
    const { fx, player, hud } = this.G, a = this.toPlayer(), dir = V(Math.sin(a), 0, Math.cos(a)), side = V(dir.z, 0, -dir.x), from = this.pos.clone().setY(0), len = this.edge(from, dir, 1), W = 5.5, B = 4.5, wind = .85, back = .6;
    hud.attack('Cięcie z góry: zejdź z linii, a potem wróć na nią, zanim woda się zamknie!', 2.2);
    this.go('unosi', 7); this.krolRuch?.dzwiga(wind, a); play('charge');
    this.mark(from, { w: W, len, angle: a, dur: wind });
    for (const s of [-1, 1]) this.mark(from.clone().addScaledVector(side, s * (W + B) / 2), { w: B, len, angle: a, dur: wind + back, color: [1.5, .6, .2] });
    yield* this.pause(wind, (dt) => this.face(a, dt, 8));
    this.go('wbija', 32); this.krolRuch?.rozcina(); play('boom'); play('slash'); fx.shake(.65); let hit = false;
    const offOf = () => { const dx = player.pos.x - from.x, dz = player.pos.z - from.z; return [dx * dir.x + dz * dir.z, Math.abs(dx * side.x + dz * side.z)]; };
    // dwie ściany wody stają wzdłuż linii, za frontem cięcia, a po chwili walą się na zewnątrz, na pomarańczowe pasy
    const st = { d: 0, fall: -1 };
    for (const s of [-1, 1]) {
      const w = waterWall(len), U = w.material.uniforms;
      w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, V(0, 1, 0), side.clone().negate())); w.scale.set(.001, 1, -s); // lokalne +z patrzy na zewnątrz linii
      const base = from.clone().addScaledVector(side, s * (W / 2 + 1.1)); w.position.copy(base); w.frustumCulled = false;
      fx.mesh(w, back + .5, (k, dt) => { U.uT.value = this.G.time; w.scale.x = Math.max(.001, st.d);
        if (st.fall >= 0) { st.fall += dt / 2; const f = Math.min(1, st.fall / .4); U.uRise.value = 1 - f * f; U.uA.value = 1 - f * f * f; w.position.copy(base).addScaledVector(side, s * B * .45 * f); } });
    }
    for (let d = 0, t = 0; t < back;) {
      const dt = yield; t += dt; const was = d; d = Math.min(len, d + 70 * dt); st.d = d;
      for (let q = was; q < d; q += 1.5) for (const s of [-1, 1]) fx.burst(from.clone().addScaledVector(dir, q).addScaledVector(side, s * W / 2).setY(.5), { n: 2, color: [1, 2, 2], speed: 4, up: 9, gravity: 18, life: .6 }); // woda staje ścianą po obu stronach linii
      const [along, off] = offOf(); if (!hit && along > was - 1.5 && along < d + .5 && off < W / 2 + .2 && player.pos.y < 4) hit = !!player.hurt(this.heavy(20), from, 40);
    }
    play('splash'); fx.shake(.35); hit = false; st.fall = 0; // woda wraca: ściany walą się na pasy po obu stronach
    for (let q = 2; q < len; q += 1.4) for (const s of [-1, 1]) fx.burst(from.clone().addScaledVector(dir, q).addScaledVector(side, s * (W / 2 + B / 2)).setY(1.5), { n: 3, color: [.6, 1.8, 1.9], speed: 5, up: 2, gravity: 16, life: .5 });
    { const [along, off] = offOf(); if (along > -1 && along < len && off > W / 2 - .3 && off < W / 2 + B + .3 && player.pos.y < 2.5) player.hurt(this.heavy(14), player.pos.clone().addScaledVector(side, -1), 20); }
    this.go('czeka', 5); yield* this.pause(.9, (dt) => this.face(this.toPlayer(), dt, 2));
  }
  /** Płachta wody za ostrzem: jasny grzbiet tuż za halabardą, który gaśnie ku tyłowi łuku. */
  sheet(R, half, aim, side) {
    const g = new THREE.RingGeometry(1.5, R, 96, 4).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uA: { value: 1 }, uMid: { value: aim }, uHalf: { value: half }, uSide: { value: side }, uR: { value: R } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; vec3 p = position; float r = length(p.xz) / 22.; p.y += r * r * 1.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
      fragmentShader: `uniform float uK, uA, uMid, uHalf, uSide, uR; varying vec2 vP;
        void main(){
          float a = atan(vP.x, vP.y) - uMid; a = atan(sin(a), cos(a)); float f = (uSide * a + uHalf) / (2. * uHalf);
          if (f < 0. || f > uK) discard;
          float r = length(vP) / uR, trail = smoothstep(uK - .32, uK, f), crest = smoothstep(.72, .97, r) * (1. - smoothstep(.97, 1., r));
          float body = smoothstep(.1, .55, r) * .35 + crest;
          gl_FragColor = vec4(mix(vec3(.15, .55, .6), vec3(1.2, 2., 2.), crest) * body * trail * uA, 1.);
        }`,
    });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; let fadeT = 0;
    // kurtyna: pionowa ściana wody wyrzucona przez ostrze, najwyższa tuż za nim, opada ku tyłowi łuku
    const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...m.uniforms, uT: { value: 0 } },
      vertexShader: 'varying vec3 vP; varying vec2 vUv; void main(){ vP = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uK, uA, uMid, uHalf, uSide, uT; varying vec3 vP; varying vec2 vUv; ${NOISE}
        void main(){
          float a = atan(vP.x, vP.z) - uMid; a = atan(sin(a), cos(a)); float f = (uSide * a + uHalf) / (2. * uHalf);
          if (f < 0. || f > uK) discard;
          float n = fbm(vec2(f * 40., vUv.y * 3. - uT * 4.)), top = pow(smoothstep(uK - .5, uK - .03, f), 1.6) * (.78 + .3 * n) * (1. - smoothstep(uK - .015, uK, f) * .5);
          if (vUv.y > top) discard;
          float foam = smoothstep(top - .12, top - .02, vUv.y) + smoothstep(.7, .8, n) * .5 * vUv.y;
          vec3 c = mix(vec3(.02, .15, .2), vec3(.14, .55, .6), vUv.y / max(top, .01)) + vec3(.1, .3, .32) * smoothstep(.55, .75, fbm(vec2(f * 25., vUv.y * 6. + uT * 3.)));
          c = mix(c, vec3(.85, .97, .97), clamp(foam, 0., 1.));
          gl_FragColor = vec4(c, uA * (.9 + .1 * clamp(foam, 0., 1.))); }`,
    });
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(R * .97, R * .97, 4.4, 128, 6, true).translate(0, 2.2 - 1.6, 0), cm); curtain.frustumCulled = false; o.add(curtain);
    o.userData.sheet = true; this.own(this.G.fx.mesh(o, 3, (k, dt, obj, e) => { cm.uniforms.uT.value = this.G.time; if (o.userData.fade) { fadeT += dt; m.uniforms.uA.value = Math.max(0, 1 - fadeT / .35); if (fadeT > .35 && e) { e.dead = true; g.dispose(); } } }));
    return o;
  }

  /**
   * Rafa: wbija halabardę i spod wody wyrastają linie koralowych kolców, kolec po kolcu. Każda linia skręca w stronę gracza,
   * więc trzeba z niej zejść w poprzek, a nie uciekać wzdłuż. Z każdej linii jeden kolec zostaje na dłużej jako zasłona.
   * Gdy na arenie stoi już koral, czasem go rozsadza: wokół słupów jaśnieją koła, a po chwili sypią się odłamki.
   */
  *rafa(quick = false) {
    const { fx, player, hud } = this.G, force = quick ? null : this.take('rafa');
    this.go('unosi', 6); this.krolRuch?.kotwiczy(quick ? .5 : .75, this.toPlayer()); yield* this.pause(quick ? .5 : .75, (dt) => this.face(this.toPlayer(), dt, 4));
    this.go('wbija', 18); this.krolRuch?.wbity(quick ? .3 : 1.8); play('thud'); play('crumble'); fx.shake(.45); fx.ring(this.pos, [.5, 1.6, 1.5], 7, .5);
    const standing = this.coral.filter((c) => c.r);
    if (!quick && standing.length && (force === 'wybuch' || !force && standing.length >= 2 && Math.random() < .55)) { hud.attack('Rafa pęka: uciekaj od koralu!', 1.8); this.shatter(standing, .95); }
    const base = this.toPlayer(), offs = quick ? [-.7, -.25, .25, .7] : this.hot ? [-1.05, -.7, -.35, 0, .35, .7, 1.05] : [-.8, -.4, 0, .4, .8], turn = quick ? 0 : this.hot ? .26 : .22, gap = quick ? .07 : .1, lead = quick ? .45 : .62;
    const lines = offs.map((o) => { const a = base + o + (Math.random() - .5) * .12; return { p: this.pos.clone().setY(0).addScaledVector(V(Math.sin(a), 0, Math.cos(a)), .7), a, n: 0, keep: 3 + Math.floor(Math.random() * 3), next: 0, done: false }; });
    const spikes = [];
    for (let t = 0; spikes.length || lines.some((l) => !l.done);) {
      const dt = yield; t += dt;
      for (const l of lines) while (!l.done && t >= l.next) { // linia rośnie kolec po kolcu i skręca w stronę gracza
        l.next += gap; const p = this.prey.pos, want = Math.atan2(p.x - l.p.x, p.z - l.p.z); if (l.n > 1) l.a += clamp(wrap(want - l.a), -turn, turn);
        l.p.addScaledVector(V(Math.sin(l.a), 0, Math.cos(l.a)), l.n ? 3.6 : 3.4); l.n++;
        if (Math.hypot(l.p.x, l.p.z) > ARENA_R - 2.5 || l.n > 11) { l.done = true; break; }
        const stay = l.n === l.keep; this.mark(l.p.clone(), { r: 2.5, dur: lead, color: stay ? [1.5, .6, .3] : [1.5, .16, .1] }); spikes.push({ p: l.p.clone(), t: t + lead, stay });
      }
      for (const s of spikes.filter((q) => q.t <= t)) {
        spikes.splice(spikes.indexOf(s), 1); this.grow(s.p, s.stay); fx.burst(s.p, { n: 14, color: [2, .8, .6], speed: 7, up: 5, gravity: 16, life: .5 });
        if (Math.hypot(player.pos.x - s.p.x, player.pos.z - s.p.z) < 2.6 && player.pos.y < 2.6) player.hurt(this.heavy(14), s.p, 24);
        if (Math.random() < .3) play('pekniecie');
      }
    }
    this.go('czeka', 7); yield* this.pause(quick ? .2 : .5);
  }
  /** Słupy koralu pękają: koło wokół każdego jaśnieje, a po `delay` rozsypują się odłamkami. */
  shatter(list, delay) {
    const { fx, player } = this.G, R = 6.2;
    for (const c of list) {
      if (c.cracking) continue; c.cracking = true; this.mark(V(c.x, 0, c.z), { r: R, dur: delay, color: [1.5, .6, .3] });
      this.later(delay, () => {
        if (!this.reefs.includes(c)) return; play('pekniecie'); fx.burst(V(c.x, 3, c.z), { n: 60, color: [2.2, .9, .7], speed: 14, up: 4, gravity: 12, life: .7 }); fx.ring(V(c.x, 0, c.z), [2, .8, .6], R, .35);
        if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < R && player.pos.y < 3) player.hurt(this.heavy(12), V(c.x, 0, c.z), 18);
        c.r = 0; this.drop(c);
      });
    }
  }
  /** Koralowy kolec: wyskakuje z wody, a potem się chowa albo zostaje jako zasłona. */
  grow(p, stay) {
    const m = (stay ? this.reef.big : this.reef.small).clone(), h = stay ? 7.5 : 4.2, life = stay ? (this.hot ? 13 : 16) : .9, c = { x: p.x, z: p.z, r: stay ? 1.9 : 0, h, m, t: 0, life };
    m.position.copy(p); m.rotation.y = Math.random() * TAU; m.castShadow = true; this.G.scene.add(m); this.reefs.push(c);
    if (stay) { this.coral.push(c); const alive = this.coral.filter((q) => q.r && q.t < q.life); for (let i = 0; i < alive.length - 6; i++) { alive[i].r = 0; this.drop(alive[i]); } } // najwyżej 6 naraz: najstarsze się chowają
  }
  drop(c) { c.life = Math.min(c.life, c.t + .01); }
  /** Obrażenia ciosu: zatopiony (faza I) jest wolny i prosty, więc bije mocniej. */
  heavy(dmg) { return Math.round(dmg * (this.phase === 1 ? 1.5 : 1)); }
  updateReef(dt) {
    for (const c of [...this.reefs]) {
      c.t += dt; const up = clamp(c.t / .14, 0, 1), down = clamp((c.t - c.life) / .5, 0, 1); c.m.position.y = -c.h * (1 - up * up) - c.h * down * down; c.m.scale.setScalar(.6 + .4 * up);
      if (c.t > c.life && c.r) c.r = 0; // chowa się: już nie zasłania
      if (down >= 1) { this.G.scene.remove(c.m); this.reefs.splice(this.reefs.indexOf(c), 1); const i = this.coral.indexOf(c); if (i >= 0) this.coral.splice(i, 1); }
    }
  }

  /**
   * Odpływ: unosi halabardę, woda cofa się do niego, a po uderzeniu w dno rusza przez całą arenę ściana wody.
   * Przeskoczyć się jej nie da: bezpiecznie jest tylko w cieniu koralu, który widać na ziemi jako jasny pas.
   * Często fala odbija się od ściany sali i wraca: wtedy cień jest po drugiej stronie koralu.
   * Król nie czeka: brodzi za falą w stronę gracza. Gdy fala nie wraca, zaraz po niej tnie zamachem albo puszcza krótką rafę.
   * Gdy wraca, tylko zapiera się i przepuszcza ją przez siebie (zamach rozbiłby koral, a ten jest jeszcze potrzebny).
   */
  *odplyw() {
    const { hud } = this.G, force = this.take('odplyw');
    const D = this.prey.pos.clone().sub(this.pos).setY(0); if (D.lengthSq() < .5) D.set(Math.sin(this.angle), 0, Math.cos(this.angle)); D.normalize();
    const p0 = this.prey.pos; if (this.coral.filter((c) => c.r && Math.hypot(c.x - p0.x, c.z - p0.z) < 11).length < 2) yield* this.shelter(D); // zasłona musi być w zasięgu biegu
    const back = force === 'wraca' || !force && Math.random() < (this.hot ? .75 : .5);
    this.go('unosi', 4); this.krolRuch?.sciaga(1.6, Math.atan2(D.x, D.z)); play('charge');
    yield* this.wave(D, this.pos.x * D.x + this.pos.z * D.z - 3, 1.6, true);
    if (back) { // fala odbija się od ściany i wraca przez całą arenę
      hud.attack('Fala wraca: przejdź na drugą stronę koralu!', 2); this.go('garda', 6);
      yield* this.wave(D.clone().negate(), -(ARENA_R + 7), .3, false);
      this.go('czeka', 6); yield* this.pause(.5); return;
    }
    const p = this.prey.pos; // fala przeszła: od razu rusza na gracza
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 15) { hud.attack('Za falą: zamach!', 1.2); yield* this.swing(Math.random() < .5 ? 1 : -1, this.toPlayer(), { wind: 1.05, D: .58 }); } // jak pierwsze cięcie zwykłego zamachu
    else yield* this.rafa(true);
    this.go('czeka', 6); yield* this.pause(.45, (dt) => this.face(this.toPlayer(), dt, 3));
  }
  /** Jedna ściana wody biegnąca w kierunku D od s0 aż za arenę. slam: Król uderza w dno po `wind` sekundach (pierwsza fala). */
  *wave(D, s0, wind, slam, speed = 15) {
    const { fx, player } = this.G, a = Math.atan2(D.x, D.z), s1 = ARENA_R + 14, SH = 10; this.tide = D; // tide: dokąd biegnie fala (czyta też bot testowy)
    // cień każdego koralu: jasny pas za nim, aż fala przejdzie
    for (const c of this.coral) if (c.r) this.mark(V(c.x, 0, c.z), { w: c.r * 2.4, len: SH, angle: a, dur: wind + Math.max(0, (c.x * D.x + c.z * D.z - s0)) / speed, color: [.25, 1.2, 1.8] });
    if (wind) yield* this.pause(wind, (dt) => { this.face(a, dt, 6); this.spark(.6, this.dt, this.pos.clone().addScaledVector(D, -4).setY(.3), { n: 2, color: [.5, 1.6, 1.8], speed: 3, life: .6 }); });
    if (slam) { this.go('wbija', 22); this.krolRuch?.pcha(); play('boom'); play('splash'); fx.shake(.7); fx.ring(this.pos, [.5, 1.8, 1.9], 12, .6); } else play('splash');
    const wall = this.tideWall; wall.visible = true; wall.rotation.y = a; let s = s0, hit = false, wading = false, soaked = false; const passed = new Set();
    while (s < s1) {
      const dt = yield; const was = s; s += speed * dt;
      // Król brodzi za falą w stronę gracza, nigdy jej nie wyprzedza; fala, która idzie na niego, przechodzi przez niego w pianie
      const me = this.pos.x * D.x + this.pos.z * D.z, q = this.prey.pos, far = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
      if (s - me > 5) { if (!wading) { wading = true; this.go('garda', 5); } if (far > 12) this.moveTo(q.x, q.z, 4.6, dt); this.face(this.toPlayer(), dt, 4); this.spark(.35, this.dt, this.pos.clone().setY(.3), { n: 3, color: [.6, 1.7, 1.8], speed: 4, up: 2, life: .4 }); }
      else if (!slam) this.face(Math.atan2(-D.x, -D.z), dt, 3);
      if (!soaked && Math.abs(s - me) < 2) { soaked = true; fx.burst(this.center, { n: 50, color: [1.3, 2, 2], speed: 10, up: 6, gravity: 14, life: .8 }); } wall.position.set(D.x * s, 0, D.z * s); const U = wall.material.uniforms; U.uT.value = this.G.time; U.uA.value = clamp((s1 - s) / 8, 0, 1) * clamp((s - s0) / 6, 0, 1);
      U.uD.value.set(D.x, D.z); U.uSH.value = SH; const st = this.coral.filter((c) => c.r); U.uC.value.forEach((v, i) => { const c = st[i]; v.set(c?.x ?? 0, c?.z ?? 0, c?.r ?? 0, c ? 1 : 0); });
      wall.userData.caps.forEach((cap, j) => { const c = st[j >> 1]; cap.visible = !!c; if (c) cap.material.uniforms.uCap.value.set(c.x * D.z - c.z * D.x, c.x * D.x + c.z * D.z - s, c.r, cap.material.uniforms.uCap.value.w); });
      for (const c of this.coral) if (c.r && !passed.has(c)) { const cs = c.x * D.x + c.z * D.z; if (cs < s) { passed.add(c); fx.burst(V(c.x, 4, c.z), { n: 40, color: [1.6, 2.4, 2.4], speed: 10, up: 7, gravity: 14, life: .8 }); } }
      const side = V(D.z, 0, -D.x); // bryzgi z grzbietu i kipiel u stóp, wzdłuż całej szerokości, którą widać na arenie
      for (let i = this.ile(4, dt) - 1; i >= 0; i--) { const x = (Math.random() - .5) * 2 * ARENA_R, at = V(D.x * s + side.x * x, 0, D.z * s + side.z * x); if (at.length() > ARENA_R + 2 || this.sheltered(at, D, SH)) continue;
        if (i % 4 < 2) fx.burst(at.clone().addScaledVector(D, 1.8 + Math.random()).setY(7 + Math.random() * 1.5), { n: 3, color: [1.3, 1.9, 1.9], speed: 5, up: 4, gravity: 13, size: .5, life: .7 });
        else fx.burst(at.clone().addScaledVector(D, 2.8).setY(.4), { n: 3, color: [1.2, 1.7, 1.7], speed: 6, up: 3, gravity: 14, life: .45 }); }
      const ps = player.pos.x * D.x + player.pos.z * D.z;
      if (!hit && ps > was - 1 && ps <= s + 1 && player.pos.y < 6.5 && !this.sheltered(player.pos, D, SH)) hit = !!player.hurt(this.heavy(22), player.pos.clone().addScaledVector(D, -3), 30);
    }
    wall.visible = false; for (const cap of wall.userData.caps) cap.visible = false; this.tide = null;
  }
  /** Rząd koralu w poprzek drogi fali, kilka kroków przed graczem: wyrasta z dna po uderzeniu halabardą. */
  *shelter(D) {
    const { fx, player } = this.G, p = this.prey.pos, side = V(D.z, 0, -D.x), spots = [];
    this.go('wbija', 14); this.krolRuch?.stuka(.35); yield* this.pause(.35, (dt) => this.face(Math.atan2(D.x, D.z), dt, 6)); play('thud'); play('crumble'); fx.shake(.4);
    for (const k of [-1, 0, 1]) { const at = this.inside(p.x - D.x * 5 + side.x * k * 7 + (Math.random() - .5) * 2, p.z - D.z * 5 + side.z * k * 7 + (Math.random() - .5) * 2, 3); if (Math.hypot(at.x - this.pos.x, at.z - this.pos.z) > 4.5) { spots.push(at); this.mark(at, { r: 1.9, dur: .6, color: [1.5, .6, .3] }); } }
    yield* this.pause(.6); for (const at of spots) { this.grow(at, true); fx.burst(at, { n: 18, color: [2, .8, .6], speed: 7, up: 5, gravity: 16, life: .5 }); if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 1.9 && player.pos.y < 2.6) player.hurt(this.heavy(10), at, 14); }
  }
  /** Czy punkt stoi w cieniu któregoś koralu względem fali biegnącej w kierunku D. */
  sheltered(p, D, len, k = 1) { return this.coral.some((c) => { if (!c.r) return false; const x = p.x - c.x, z = p.z - c.z, along = x * D.x + z * D.z, off = Math.abs(x * D.z - z * D.x); return along > 1.5 - 2.5 * k && along < len && off < c.r * 1.25 * k; }); }

  /**
   * Dwór topielców: Król wyciąga dłoń i spod wody sięgają ręce jego dworzan. Dwie wersje:
   * ręce wyrastają tam, gdzie gracz stoi (trzeba się ruszać), albo stają dwoma rzędami w korytarz wokół gracza,
   * z kilkoma lukami, a Król rzuca kotwicą wzdłuż korytarza. Wtedy trzeba wyjść przez lukę, zanim poleci halabarda.
   */
  *dwor() {
    const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), force = this.take('dwor');
    if (force === 'korytarz' || !force && d > 10 && Math.random() < (this.hot ? .65 : .5)) return yield* this.corridor();
    const { fx, player } = this.G, dur = this.hot ? 6 : 5, every = this.hot ? .2 : .24;
    this.go('dwor', 6); this.krolRuch?.dwor(); play('rip'); yield* this.pause(.8, (dt) => this.face(this.toPlayer(), dt, 4));
    const grabs = []; let n = 0;
    for (let t = 0, next = 0; t < dur + 1.6;) {
      const dt = yield; t += dt; this.face(this.toPlayer(), dt, 3);
      const p = this.prey.pos; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 9) this.moveTo(p.x, p.z, 2.4, dt);
      if (t < dur && t >= next) { next += every; const at = ++n % 3 ? this.inside(p.x, p.z, 1.5) : this.ahead(.7); this.mark(at, { r: 3, dur: .85, color: [1.2, .5, 1.0] }); grabs.push({ at, t: .85 }); }
      for (const g of [...grabs]) if ((g.t -= dt) <= 0) {
        grabs.splice(grabs.indexOf(g), 1); this.arms(g.at); play('carve');
        if (Math.hypot(player.pos.x - g.at.x, player.pos.z - g.at.z) < 3 && player.pos.y < 1.6) player.hurt(this.heavy(8), g.at, 14);
      }
    }
    this.go('czeka', 6); yield* this.pause(.3);
  }
  /** Korytarz: dwa rzędy rąk wzdłuż linii od Króla przez gracza, każdy z dwiema lukami. Ręce stoją jak ściana, a potem leci kotwica. */
  *corridor() {
    const { fx, player, hud } = this.G; hud.attack('Dwór topielców: wyjdź z korytarza przez lukę!', 2.2);
    this.go('dwor', 6); this.krolRuch?.dwor(true); play('rip'); yield* this.pause(.6, (dt) => this.face(this.toPlayer(), dt, 5));
    const from = this.pos.clone().setY(0), dir = this.prey.pos.clone().sub(from).setY(0).normalize(), side = V(dir.z, 0, -dir.x), len = this.edge(from, dir, 1.5), half = 3.3, stand = 3.6;
    const pAlong = V(this.prey.pos.x - from.x, 0, this.prey.pos.z - from.z).dot(dir);
    for (const s of [-1, 1]) {
      const gaps = [pAlong + (Math.random() - .5) * 4, 6 + Math.random() * (len - 8)].map((g) => clamp(g, 6, len - 2)); // jedna luka blisko gracza, druga gdzieś dalej
      for (let q = 4; q < len; q += 1.8) {
        if (gaps.some((g) => Math.abs(q - g) < 2)) continue;
        const at = this.inside(from.x + dir.x * q + side.x * s * half, from.z + dir.z * q + side.z * s * half, 1); if (Math.hypot(at.x, at.z) > ARENA_R - 1.2) continue;
        const delay = .45 + q * .012; this.mark(at, { r: 1, dur: delay, color: [1.2, .5, 1.0] });
        this.later(delay, () => { const post = { x: at.x, z: at.z, r: .95, h: 3 }; this.posts.push(post); post.e = this.arms(at, stand, 1); this.later(stand, () => { const i = this.posts.indexOf(post); if (i >= 0) this.posts.splice(i, 1); });
          if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 1.2 && player.pos.y < 1.6) player.hurt(this.heavy(8), at, 14); });
      }
    }
    play('carve'); yield* this.pause(1.1, (dt) => this.face(Math.atan2(dir.x, dir.z), dt, 6));
    // kotwica wzdłuż korytarza: tam i z powrotem po tej samej linii
    this.go('zamierz', 9); const at = yield* this.hurl(from, dir, len, 2 * half - 1.2, .8);
    this.go('ciag', 10); this.krolRuch?.zwija(.4); yield* this.pause(.4, () => this.chain(at)); play('chain'); let hit = false;
    const S = this.thrown, back = at.clone();
    for (let d = from.distanceTo(V(at.x, 0, at.z)); d > 1;) {
      const dt = yield; d = Math.max(1, d - 55 * dt); back.copy(from).addScaledVector(dir, d).setY(1.2); S.position.copy(back); this.chain(back);
      const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
      if (!hit && Math.abs(along - d) < 2.4 && off < half - .6 && player.pos.y < 3.2) hit = !!player.hurt(this.heavy(14), back, 25);
    }
    this.stow(); this.krolRuch?.lapie(); this.go('czeka', 6); yield* this.pause(.5);
  }
  /** Ręce topielców: wyskakują z wody, łapią i się chowają. stand: ile stoją, zanim się schowają. */
  arms(at, stand = .5, k = 1.55) { // k: skala kępy rąk (1.55 = koło 3 m; słupy korytarza mają 1)
    const m = this.reef.arms.clone(), dur = stand + .4, f0 = (at.x * 1.7 + at.z * 2.3) % TAU; m.position.copy(at); m.rotation.y = Math.random() * TAU;
    this.G.fx.burst(at.clone().setY(.4), { n: 16, color: [.6, 1.6, 1.6], speed: 5, up: 5, gravity: 14, life: .5 });
    return this.G.fx.mesh(m, dur, (k, dt, o, e) => { const t = k * dur, up = Math.min(1, t / .13), down = Math.max(0, (t - stand) / .4); m.position.y = -3 * (1 - up) - 3 * down * down; const e1 = 1 - (1 - up) * (1 - up), g = up * (1 - down); m.scale.set(k, k * (.4 + .6 * e1 + .12 * Math.sin(Math.min(1, t / .34) * Math.PI)), k); m.rotation.y += Math.sin(t * 9) * .01; m.rotation.x = Math.sin(t * 5.3 + f0) * .13 * g; m.rotation.z = Math.cos(t * 4.1 + f0 * 2) * .13 * g; }); // sięgają w górę ponad miarę, a potem macają na boki, każda kępa inaczej
  }
  *rest() {
    this.G.hud.attack('Król wspiera się na halabardzie: atakuj!', 1.8); this.go('oddech', 6); this.krolRuch?.oddycha(this.hot ? 1.8 : 2.3);
    yield* this.pause(this.hot ? 1.8 : 2.3, (dt) => this.face(this.toPlayer(), dt, .8)); this.go('czeka', 6); yield* this.pause(.3);
  }
  *stagger() {
    const { fx, hud, shards } = this.G; this.clearAttacks(); this.stunned = true; this.poise = this.maxPoise; this.go('kleczy', 10); this.krolRuch?.oglusz(3.5); play('krol');
    fx.shake(.8); fx.ring(this.pos, [4, 3, 1], 13, .7); fx.light(this.center, 0xffcc55, 500, .6); hud.attack('Ogłuszony! Uderzaj!', 3.2, true); play('stagger'); this.G.hitstop(.16); shards.spawn(3);
    yield* this.wait(3.5, (k) => { this.poise = this.maxPoise * (1 - k); });
    this.stunned = false; this.poise = 0; this.maxPoise *= 1.25; this.toughT = 12; this.go('czeka', 5); yield* this.pause(.7);
  }
  /** Przejście do fazy II: klęka, woda wokół niego jaśnieje i wstaje młodszy, w złotej masce. */
  *transition(n) {
    if (n === 3) return yield* this.rozbicie();
    const { fx, hud, orbs, player } = this.G; this.clearAttacks(); orbs.clear(); this.stunned = false; this.invuln = true; this.poise = 0; this.bag = [];
    this.go('kleczy', 8); this.krolRuch?.osuwa(1.4); play('stagger'); fx.shake(.8); player.heal(5); hud.attack(n === 2 ? 'Faza II: Tafla' : 'Faza III: Pęknięta tafla', 2.6, true);
    yield* this.pause(1.4, (dt) => { this.spark(.5, this.dt, this.pos.clone().setY(.3), { n: 3, color: [.6, 2.2, 2.4], speed: 6, up: 6, life: .7 }); });
    this.go('czeka', 5); yield* this.pause(.5);
    // uderza drzewcem w posadzkę i woda staje się taflą: od tego miejsca widać w niej złotą salę sprzed zatonięcia
    this.go('unosi', 7); this.krolRuch?.wznosiD(.75); play('glewia'); yield* this.pause(.75, (dt) => this.face(this.toPlayer(), dt, 4)); this.go('wbija', 34); this.krolRuch?.uderzaD(); yield* this.pause(.12);
    const at = this.J.bron.localToWorld(V(0, 0, -5.4)).setY(0); this.G.world.tafla?.open(at.x, at.z, 55); fx.shake(.9); play('pekniecie'); play('stagger');
    fx.burst(at.clone().setY(.3), { n: 70, color: [1.8, 1.5, .9], speed: 10, up: 6, gravity: 14, life: .9 }); fx.ring(at, [1.4, 1.1, .6], 20, .9); fx.ring(at, [.6, 2, 2.2], 9, .6);
    yield* this.pause(.7);
    // od razu skacze w taflę, a przemienia się w locie: woda zmywa zatopioną postać od strony tafli, po drugiej stronie wychodzi młodszy
    this.dove = true; yield* this.nurkuje(true);
    hud.attack('Tafla otwarta: Spacja w powietrzu, żeby zanurkować za nim w drugi świat', 3.5, true); this.go('garda', 6); yield* this.pause(.4);
    this.invuln = false;
  }

  // ============================================================ faza III: Klatka (Pęknięta tafla)
  /**
   * Przejście do fazy III: klęka, rysy rozpalają się naraz, a potem uderza halabardą w posadzkę i tafla pęka. Oba światy stają się jednym
   * (zatopiona sala ze złotym światłem w pęknięciach), a złota zbroja Pękniętego pęka i odpada płatami: spod niej wychodzi Topielec.
   */
  *rozbicie() {
    const { fx, hud, orbs, player, world } = this.G, T = world.tafla; this.clearAttacks(); orbs.clear(); this.stunned = false; this.invuln = true; this.poise = 0; this.bag = []; this.since = 2; this.done = new Set();
    if (this.away && T) { this.side = T.here; this.place(); this.pos.copy(this.around(12, 0)); fx.burst(this.pos.clone().setY(.4), { n: 60, color: [1.8, 1.5, .9], speed: 10, up: 8, gravity: 14, life: .8 }); } // był po drugiej stronie: wychodzi do gracza
    hud.attack('Faza III: Pęknięta tafla', 2.6, true); player.heal(5); this.maxPoise *= 1.5; // Klatka trudniej się chwieje
    this.go('kleczy', 8); this.krolRuch?.kleczyR(1.3); play('stagger'); fx.shake(.8);
    yield* this.pause(1.3, (dt, t) => { this.face(this.toPlayer(), dt, 2); this.spark(.5, this.dt, this.center.clone().add(V((Math.random() - .5) * 3, (Math.random() - .5) * 5, (Math.random() - .5) * 3)), { n: 3, color: [2.6, 1.9, .7], speed: 5, size: .3, life: .45 }); if (t > 1 && this.ile(.2, dt)) play('pekniecie'); });
    this.go('unosi', 7); this.krolRuch?.wznosiR(.7); play('charge'); yield* this.pause(.7, (dt) => this.face(this.toPlayer(), dt, 4));
    this.go('wbija', 34); this.krolRuch?.uderzaR(); yield* this.pause(.12);
    const at = this.J.bron.localToWorld(V(0, 0, -5.4)).setY(0);
    fx.shake(1); play('boom'); play('pekniecie'); play('stagger'); T?.flash(); this.G.hitstop(.15);
    if (T) { T.close(this.G); this.side = 'toni'; this.place(); } this.breakHall(); if (this.wir) this.wir.visible = false; // w jednym świecie nie ma już przejść
    this.scarFloor(at); this.glassSpray(at, 60, 13); fx.light(at.clone().setY(2), 0xffe0a0, 500, .8);
    for (const R of [6, 12, 18, 24]) this.later(R * .025, () => { this.lightWall(at, null, 6, R); fx.ring(at.clone().setY(.1), [2.2, 1.7, .7], R, .5); });
    // złota zbroja pęka i odpada płatami, a spod niej wychodzi Topielec
    this.morphTo('T', 1.6); this.krolRuch?.scala(1.7); this.armorFall();
    yield* this.pause(1.7, (dt) => this.face(this.toPlayer(), dt, 3));
    this.go('garda', 6); hud.attack('C albo środkowy przycisk myszy: ostrze albo kostur z zaklęciami', 4, true); this.G.melee.mode3 = null;
    yield* this.pause(.5); this.invuln = false;
  }
  /** Sala fazy III: kości lewiatana pękają złotem, trzy żebra spadają poza pole walki (sala.js). */
  breakHall() { const { world } = this.G; if (!world.sala || world.sala.broken) return; world.sala.shatter(true, this.G); world.look('pekla', 1.6); }
  /** Płaty złotej zbroi odpadają i lecą na wszystkie strony (przy przemianie w Klatkę). */
  armorFall() {
    const { fx } = this.G, c = this.center.clone(); play('plyta'); play('pancerz');
    for (let i = 0; i < 14; i++) {
      const m = this.plateMesh(.7 + Math.random() * .6), a = Math.random() * TAU, v = V(Math.sin(a) * (4 + Math.random() * 6), 4 + Math.random() * 7, Math.cos(a) * (4 + Math.random() * 6)), spin = V(Math.random(), Math.random(), Math.random()).multiplyScalar(9);
      m.position.copy(c).add(V((Math.random() - .5) * 3, (Math.random() - .3) * 5, (Math.random() - .5) * 3));
      fx.mesh(m, 2.2, (k, dt) => { v.y -= 22 * dt; m.position.addScaledVector(v, dt); m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt; m.scale.setScalar(k > .75 ? 1 - (k - .75) * 4 : 1); if (this.nadZiemia(m)) { v.set(v.x * .5, Math.abs(v.y) * .25, v.z * .5); spin.multiplyScalar(.6); } });
    }
    fx.burst(c, { n: 80, color: [2.6, 1.9, .7], speed: 12, up: 4, gravity: 10, size: .35, life: .8 });
  }
  /** Podnosi płat tak, żeby żaden róg nie wchodził w posadzkę; true, gdy by wszedł. */
  nadZiemia(m) { const g = m.children[0].geometry; if (!g.boundingBox) g.computeBoundingBox(); m.updateMatrix(); const b = g.boundingBox, e = m.matrix.elements, c = b.getCenter(V()), h = b.getSize(V()).multiplyScalar(.5), low = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - Math.abs(e[1]) * h.x - Math.abs(e[5]) * h.y - Math.abs(e[9]) * h.z; if (low >= .04) return false; m.position.y += .04 - low; return true; }
  /** Płat zbroi Pękniętego: jasna stal ze złotym brzegiem i świecącą rysą. k: skala. */
  plateMesh(k = 1) {
    this.plateKit ??= plateKit(); const K = this.plateKit, v = K.vars[(this.plateN = (this.plateN ?? 0) + 1) % K.vars.length], m = new THREE.Group();
    m.add(new THREE.Mesh(v.plate, K.steel), new THREE.Mesh(v.rim, K.gold), new THREE.Mesh(v.ridge, K.gold), new THREE.Mesh(v.crack, K.glow), ...v.rivets.map((p) => { const r = new THREE.Mesh(K.rivet, K.gold); r.position.copy(p); return r; }));
    m.children[0].castShadow = true; m.scale.setScalar(k); m.traverse((o) => { o.userData.shared = true; }); return m; // wspólna geometria i materiały: fx ich nie sprząta
  }
  /** Płaty wróciły do ciała (albo atak przerwano): znów krążą wokół niego. */
  dropPlates() { for (const p of this.flying ?? []) p.e.dead = true; this.flying = []; const P = this.rigs?.T?.J.plyty; if (P) { P.visible = true; P.scale.setScalar(1); } }

  /** Odrzut: płaty zbroi zbierają się wokół niego i wybuchają falą (krótki znacznik, da się odskoczyć albo odbić); potem chwila na kontrę. */
  *odrzut() {
    const { fx, player } = this.G, R = 8, wind = .42; this.go('unosi', 18); this.krolRuch?.tuli(wind); play('charge');
    const e = this.mark(this.pos.clone().setY(0), { r: R, dur: wind }); if (this.J.plyty) this.J.plyty.scale.setScalar(.7);
    yield* this.pause(wind, (dt) => { this.face(this.toPlayer(), dt, 6); e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); });
    this.go('dwor', 34); this.krolRuch?.rozrywa(); play('boom'); fx.shake(.4); fx.ring(this.pos.clone().setY(.1), [2.4, 1.8, .7], R, .35); this.lightWall(this.pos, null, 5, R * .6); if (this.J.plyty) this.J.plyty.scale.setScalar(1.6);
    if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < R && player.pos.y < 3) { if (this.strike(14, this.pos, 40) === true) { const d = player.pos.clone().sub(this.pos).setY(0).normalize(); player.vel.x += d.x * 14; player.vel.z += d.z * 14; } }
    yield* this.pause(.25); if (this.J.plyty) this.J.plyty.scale.setScalar(1); this.go('oddech', 6); yield* this.pause(this.parried ? 1.1 : .6, (dt) => this.face(this.toPlayer(), dt, 2)); this.parried = false; // po wybuchu chwilę łapie oddech: tu jest okno na ciosy
  }
  /** Złote pęknięcia w posadzce po rozbiciu tafli: promienie i kręgi od miejsca uderzenia; jaśnieją i przygasają do końca walki. */
  scarFloor(O) {
    this.dropScars(); const g = this.scars = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, .55), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
    const seg = (A, B, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, A.distanceTo(B) + .2).rotateX(-Math.PI / 2), mat); m.position.copy(A).lerp(B, .5).setY(.07); m.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); g.add(m); };
    for (let i = 0; i < 11; i++) { let a = i / 11 * TAU + Math.random() * .3, p = O.clone().setY(0); for (let j = 0; j < 12; j++) { a += (Math.random() - .5) * .5; const q = p.clone().add(V(Math.sin(a) * 3.2, 0, Math.cos(a) * 3.2)); if (q.length() > ARENA_R - .5) break; seg(p, q, .3 - j * .015); p = q; } }
    for (const R of [6, 12, 18, 24]) { const n = Math.round(R * 1.4); for (let k = 0; k < n; k++) { if (Math.random() < .2) continue; const a = k / n * TAU, b = (k + 1) / n * TAU, j = () => (Math.random() - .5) * .6, A = V(O.x + Math.sin(a) * (R + j()), 0, O.z + Math.cos(a) * (R + j())), B = V(O.x + Math.sin(b) * (R + j()), 0, O.z + Math.cos(b) * (R + j())); if (A.length() < ARENA_R && B.length() < ARENA_R) seg(A, B, .22); } }
    g.userData.mat = mat; this.G.scene.add(g);
  }
  updateScars() { const g = this.scars; if (g) g.userData.mat.opacity = .38 + .2 * Math.sin(this.G.time * 1.6) + (this.hot ? .12 : 0); }
  dropScars() { const g = this.scars; if (!g) return; g.parent?.remove(g); g.traverse((o) => o.geometry?.dispose()); g.userData.mat.dispose(); this.scars = null; }

  /** Wypad glewią przez gracza: przyczajenie, błysk na ostrzu, przelot z powidokami i ślizg na wykroku (Błysk z fazy II, jeden raz). */
  *lunge(wind, W = 3.2, dmg = 16) {
    const { fx, player } = this.G, to = this.ahead(.3), dir = V(to.x - this.pos.x, 0, to.z - this.pos.z); if (dir.lengthSq() < 1) dir.set(Math.sin(this.angle), 0, Math.cos(this.angle)); dir.normalize();
    const a = Math.atan2(dir.x, dir.z), from = this.pos.clone().setY(0), len = clamp(this.edge(from, dir, 3), 5, 20); let glint = false;
    this.go('sztychW', 9); this.krolRuch?.mierzyT(wind, a); this.mark(from, { w: W, len: len + 2.5, angle: a, dur: wind }); play('draw');
    yield* this.pause(wind, (dt, t) => { this.face(a, dt, 12); if (!glint && t > wind - .2) { glint = true; const p = this.tipPos(); fx.light(p, 0xffd890, 70, .22); fx.burst(p, { n: 16, color: [3, 2.4, 1.1], speed: 3, size: .4, life: .3 }); } });
    this.go('wypad', 48); this.krolRuch?.pchnij(from, dir, len, .17); this.lockFeet = true; this.trailOn = .5; play('dash'); play('slash'); fx.shake(.15); let hit = false, imgs = 0;
    for (let t = 0, D = .17; t < D;) {
      const dt = yield; t += dt; this.pass(); const k = Math.min(1, t / D); if (k > imgs * .4 && imgs < 3) { this.afterImage(); imgs++; }
      this.pos.copy(from).addScaledVector(dir, len * (1 - (1 - k) ** 2)); this.face(a, dt, 25);
      const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
      if (!hit && along > -1 && along < len * k + 3 && off < W / 2 + .3 && player.pos.y < 3.6) { hit = !!this.strike(dmg, this.pos); if (hit) this.G.hitstop(.06); }
    }
    this.crackGlow(from.clone().addScaledVector(dir, 2), this.pos.clone().setY(0)); fx.ring(this.pos.clone().setY(0), [1.8, 1.4, .6], 4, .35);
    for (let t = 0; t < .24; t += yield) { this.pass(); this.pos.addScaledVector(dir, this.dt * 9 * (1 - t / .24)); this.spark(.6, this.dt, this.pos.clone().setY(.2), { n: 3, color: [2, 1.6, .7], speed: 4, up: 2, life: .35 }); } // ślizg na wykroku
    this.go('garda', 12); this.settle(); yield* this.pause(.12);
  }

  /** Dwie bronie: ciężki zamach halabardą z płachtą wody, zaraz potem zwód bokiem i wypad glewią; w drugiej połowie życia jeszcze zamach z powrotem. */
  *dwie() {
    this.parried = false; const s = Math.random() < .5 ? 1 : -1;
    yield* this.swing(s, this.toPlayer(), { R: 19, HALF: 2.1, wind: .8, D: .5, dmg: 18 });
    if (this.parried) { yield* this.opening(.9); return; }
    yield* this.zryw(this.around(9 + Math.random() * 2, (Math.random() < .5 ? 1 : -1) * (.8 + Math.random() * .4)), { lateral: true, D: .15 });
    yield* this.lunge(.42, 3.2, 16);
    if (this.hot && !this.parried) { yield* this.swing(-s, this.toPlayer(), { R: 19, HALF: 2.1, wind: .55, D: .45, dmg: 16 }); }
    if (this.hot && !this.parried && Math.random() < .5) { yield* this.zryw(this.around(9, (Math.random() < .5 ? 1 : -1) * .9), { lateral: true, D: .14 }); yield* this.lunge(.36, 3.2, 16); }
    yield* this.opening(.6);
  }

  /** Płat lecący po prostej od `from` w kierunku `dir` (z wirowaniem i złotą smugą); trafia, kogo minie. */
  /**
   * Płat lecący po prostej od `from` w kierunku `dir`, wirując i zostawiając złotą smugę; trafia, kogo minie, a na końcu rozbija się w iskry.
   * gather: najpierw tyle sekund płat odrywa się z orbity (src) i wpada do dłoni (hand()), wirując coraz szybciej, i dopiero potem leci.
   */
  shootPlate(from, dir, len, speed = 55, dmg = 11, { gather = 0, src = null, hand = null, widac = null, size = 1.5 } = {}) {
    const { fx, player } = this.G, m = this.plateMesh(size), reach = 1.6 * size / 1.5, flyY = .75 + size * .75, tilt = .28 * Math.min(1, 1.5 / size), wing = 1.2 * size / 1.5, /* wielka płyta leci wyżej i płaściej, żeby krawędzią nie orała posadzki */ fly = len / speed, side = V(dir.z, 0, -dir.x), trail = bladeTrail([1.3, .8, .25], [2.8, 2.1, 1.0], 12); let hit = false, launched = !gather, spin = 0, from0 = from.clone(); const P = (src ?? from).clone(), od = V(); // P: tor, od niego liczy się trafienie; od: o ile obok widać dłoń, z której płat wychodzi
    this.G.scene.add(trail.mesh); m.position.copy(src ?? from);
    const end = () => { if (hit) return; const at = m.position.clone(); fx.burst(at, { n: 26, color: [2.6, 1.9, .8], speed: 8, size: .28, life: .4 }); fx.burst(at, { n: 8, color: [.9, 1, 1.1], speed: 5, up: 3, gravity: 14, size: .35, life: .6 }); play('plyta'); };
    fx.mesh(m, gather + fly + .25, (k, dt) => {
      const t = k * (gather + fly + .25);
      if (t < gather) { // odrywa się z orbity i wpada do dłoni: coraz szybciej wiruje, rysa jaśnieje
        const q = t / gather, e = q * q * (3 - 2 * q), h = hand?.() ?? from; P.lerpVectors(src ?? from, h, e); if (widac) od.copy(widac()).sub(h); m.position.copy(P).addScaledVector(od, e); spin += dt * (4 + 26 * q); m.rotation.set(.6 * (1 - e), spin, .4 * Math.sin(t * 20) * (1 - e));
        this.spark(.4, this.dt, m.position, { n: 1, color: [2.6, 1.9, .7], speed: 1, size: .25, life: .2 }); return;
      }
      if (!launched) { launched = true; from0 = P.clone(); play('swist'); fx.burst(from0, { n: 14, color: [2.6, 1.9, .7], speed: 5, size: .3, life: .3 }); }
      const f = Math.min(1, (t - gather) / fly), on = f < 1;
      if (on) { P.copy(from0).addScaledVector(dir, len * f).setY(from0.y + (flyY - from0.y) * Math.min(1, f * 3)); m.position.copy(P).addScaledVector(od, Math.max(0, 1 - f * 3)); spin += dt * 24 * Math.min(1, 1.5 / size + .3); m.rotation.set(tilt, spin, Math.sin(spin * .5) * tilt * .7); } // wiruje płasko, lekko się kołysząc
      else if (m.visible) { m.visible = false; end(); }
      trail.update(on, m.position.clone().addScaledVector(side, -wing), m.position.clone().addScaledVector(side, wing), dt);
      if (k >= 1) trail.mesh.parent?.remove(trail.mesh);
      if (on && !hit && dt && Math.hypot(player.pos.x - P.x, player.pos.z - P.z) < reach && player.pos.y < flyY + 1.7) { hit = !!player.hurt(dmg, P.clone().setY(0), 12); if (hit) { fx.burst(m.position, { n: 30, color: [2.6, 1.9, .8], speed: 9, size: .3, life: .4 }); m.visible = false; } }
    });
  }
  /**
   * Grad płatów: zrywa płaty zbroi z siebie i rzuca nimi prosto w gracza, płat za płatem, przesuwając się przy tym bokiem.
   * Każdy rzut celuje tam, dokąd gracz biegnie, z krótkim znacznikiem: trzeba ciągle zmieniać kierunek.
   */
  *grad() {
    const { fx } = this.G, n = this.hot ? 8 : 6, gap = this.hot ? .17 : .2, wind = .38; this.parried = false;
    if (this.J.plyty) this.J.plyty.visible = false; this.go('rzut', 16); this.krolRuch?.gradT(n, gap, wind); play('pekniecie'); fx.burst(this.center, { n: 40, color: [2.6, 1.9, .7], speed: 9, life: .5 });
    const side = Math.random() < .5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const O = this.pos.clone().setY(0), to = this.ahead(.22 + Math.random() * .2), dir = V(to.x - O.x, 0, to.z - O.z); if (dir.lengthSq() < 1) continue; dir.normalize();
      const a = Math.atan2(dir.x, dir.z), len = this.edge(O, dir, 1), left = i % 2 === 1; this.mark(O, { w: 2.2, len, angle: a, dur: wind });
      const o = Math.random() * TAU, src = this.center.clone().add(V(Math.sin(o) * 3.2, 1 + Math.random() * 2, Math.cos(o) * 3.2)); // płat odrywa się z orbity wokół niego
      this.shootPlate(this.center.clone(), dir, len, 58, 11, { gather: wind, src, hand: () => this.dlon(left ? 'L' : 'R').add(V(0, .6, 0)), widac: () => (left ? this.J.handL : this.J.handR).getWorldPosition(V()).add(V(0, .6, 0)) });
      this.go(left ? 'rzutAw' : 'rzutBw', 22); this.later(wind - .06, () => { if (this.last === 'grad') this.go(left ? 'rzutA' : 'rzutB', 55); }); // zamach z płatem w dłoni, a w chwili wypuszczenia rzut
      yield* this.pause(gap, (dt) => { this.face(this.toPlayer(), dt, 10); const p = this.prey.pos, b = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + side * .8; this.moveTo(p.x + Math.sin(b) * 13, p.z + Math.cos(b) * 13, 8, dt); });
    }
    yield* this.pause(wind + .2); this.dropPlates(); this.go('garda', 8); yield* this.opening(.5);
  }
  /**
   * Skok topielca: krótkie przyczajenie i skok wysoko na gracza (cel idzie za nim prawie do końca), upadek z wybuchem wody i złota,
   * a z miejsca upadku płaty rozpryskują się na wszystkie strony. W drugiej połowie fazy odbija się i skacze drugi raz.
   */
  *skok() {
    const jumps = this.hot ? 2 : 1; this.parried = false;
    for (let j = 0; j < jumps && !this.parried; j++) { yield* this.leap(j > 0); yield* this.pause(j < jumps - 1 ? .2 : .45); }
    this.go('garda', 8); yield* this.opening(.5);
  }
  /** Jeden skok topielca na gracza: przyczajenie, lot z celowaniem prawie do końca, upadek z wybuchem i rozpryskiem płatów. quick: bez długiego przyczajenia. */
  *leap(quick = false) {
    const { fx, player } = this.G;
    this.go('przyczaj', 18); this.krolRuch?.przysiadT(quick ? .16 : .28, this.toPlayer()); play('draw'); yield* this.pause(quick ? .16 : .28, (dt, t) => { this.face(this.toPlayer(), dt, 10); this.tilt.z = Math.sin(t * 60) * .01; }); this.tilt.z = 0;
    const from = this.pos.clone(), R = 5.5, H = 10, D = .8; let at = this.inside(this.prey.pos.x, this.prey.pos.z, 3), imgs = 0; const e = this.mark(at.clone(), { r: R, dur: D });
    this.go('wzlot', 26); this.krolRuch?.skokT(D); this.lockFeet = true; this.trailOn = D; play('glewia'); fx.burst(from.clone().setY(.2), { n: 30, color: [.6, 1.8, 1.9], speed: 8, up: 5, life: .5 }); fx.ring(from.clone().setY(.1), [.6, 2, 2.2], 4, .35);
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; const k = Math.min(1, t / D);
      if (k < .62) { at.lerp(this.inside(this.prey.pos.x, this.prey.pos.z, 3), 1 - Math.exp(-6 * dt)); e.obj.position.set(at.x, e.obj.position.y, at.z); }
      this.lift = H * Math.sin(Math.PI * k) ** .8; this.pos.lerpVectors(from, at, k * k * (3 - 2 * k)); this.face(this.toPlayer(), dt, 8);
      if (k > .3 && k < .62 && this.pose !== 'szczyt') this.go('szczyt', 16); // w szczycie broń wysoko nad głową
      if (k >= .62 && this.pose !== 'spad') { this.go('spad', 30); play('glewia'); }
      if (k > .62 && imgs < 3 && k > .62 + imgs * .1) { this.afterImage(); imgs++; }
    }
    this.lift = 0; this.settle(); this.go('uderz', 50); this.krolRuch?.uderzT(); play('boom'); play('splash'); fx.shake(.8); this.G.hitstop(.09);
    fx.ring(at.clone().setY(.1), [.6, 2, 2.2], R, .4); fx.ring(at.clone().setY(.1), [2.4, 1.8, .7], R * .6, .35); fx.burst(at.clone().setY(.4), { n: 70, color: [.8, 2.2, 2.4], speed: 13, up: 10, gravity: 16, life: .8 }); this.lightWall(at, null, 6, R * .7);
    if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < R && player.pos.y < 3.5) this.strike(15, at);
    const n = 6, a0 = Math.random() * TAU; // płaty rozpryskują się z miejsca upadku
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, dir = V(Math.sin(a), 0, Math.cos(a)), len = Math.min(18, this.edge(at, dir, 1)); this.mark(at.clone().addScaledVector(dir, 2), { w: 2, len, angle: a, dur: .32 }); this.later(.32, () => this.shootPlate(at.clone().setY(1.5).addScaledVector(dir, 2), dir, len, 42, 8)); }
    if (this.J.plyty) this.J.plyty.visible = false; this.later(1.2, () => { if (this.J.plyty) this.J.plyty.visible = true; });
    yield* this.pause(.18); this.go('garda', 10);
  }
  /**
   * Kołowrót: wiruje z wyciągniętą bronią, płaty krążą szeroko jak piły, i goni gracza szybciej, niż ten biegnie.
   * Uciec da się zrywem albo odbić cios. Na koniec uderza bronią w posadzkę.
   */
  *kolowrot() {
    const { fx, player } = this.G, R = 6, D = this.hot ? 1.8 : 1.5, speed = this.hot ? 10.5 : 9.5; this.parried = false;
    this.go('krag', 12); this.krolRuch?.rozkreca(.5, this.toPlayer() + 1.2); play('draw'); const e = this.mark(this.pos.clone().setY(0), { r: R, dur: .5, hold: D });
    yield* this.pause(.5, (dt) => this.face(this.toPlayer() + 1.2, dt, 8));
    if (this.J.plyty) this.J.plyty.visible = false; const saws = [0, 1, 2, 3].map(() => { const m = this.plateMesh(1.2); this.G.scene.add(m); return m; }); this.flying = saws.map((m) => ({ e: { set dead(v) { m.parent?.remove(m); } } }));
    this.trailOn = D; this.krolRuch?.kolowrot_T(D); play('glewia'); let hits = 0, cool = 0, spin = this.angle;
    for (let t = 0; t < D && !this.parried;) {
      const dt = yield; t += dt; cool -= dt; spin += dt * 15; this.angle = spin; this.want = POSE.T.krag; this.pose = 'krag'; this.snap = 30;
      const p = this.prey.pos; this.moveTo(p.x, p.z, speed, dt); e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z);
      saws.forEach((m, i) => { const a = -spin * .7 + i / 4 * TAU; m.position.set(this.pos.x + Math.sin(a) * R * .85, 1.3, this.pos.z + Math.cos(a) * R * .85); m.rotation.set(0, a, .2); });
      this.spark(.7, this.dt, this.tipPos(), { n: 3, color: [2.4, 1.8, .7], speed: 5, life: .3 });
      if (cool <= 0 && hits < 1 && Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < R && player.pos.y < 3) { const r = this.strike(12, this.pos, 14); if (r === true) { hits++; cool = .5; } }
    }
    for (const m of saws) m.parent?.remove(m); this.flying = []; if (this.J.plyty) this.J.plyty.visible = true;
    if (!this.parried) { // uderzenie na koniec
      const at = this.pos.clone().setY(0); this.go('unosi', 18); this.krolRuch?.mlot(.35); this.mark(at, { r: 8, dur: .35 }); yield* this.pause(.35, (dt) => this.face(this.toPlayer(), dt, 8));
      this.go('wbija', 40); this.krolRuch?.wali(); play('boom'); fx.shake(.5); fx.ring(at.clone().setY(.1), [2.4, 1.8, .7], 8, .35); this.lightWall(at, null, 5, 5);
      if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 8 && player.pos.y < 3) this.strike(15, at);
    }
    this.go('garda', 8); yield* this.opening(.55);
  }

  /**
   * Dwa wcielenia: z jego ciała wychodzą dwa odbicia, wodne (Topielec z fazy I) i złote (Pęknięty z fazy II), każde z innej strony gracza.
   * Wodne tnie wielkim łukiem z płachtą wody, złote robi wypad przez gracza, a on sam w tej samej chwili skacze na gracza.
   */
  *wcielenia() {
    const { fx, player } = this.G; this.parried = false;
    this.go('unosi', 10); this.krolRuch?.rozdziera(.3); play('charge'); yield* this.pause(.3, (dt) => this.face(this.toPlayer(), dt, 6));
    const P = this.prey.pos.clone().setY(0), base = Math.atan2(this.pos.x - P.x, this.pos.z - P.z), spots = [base + 2.1, base - 2.1].map((a) => this.inside(P.x + Math.sin(a) * 10, P.z + Math.cos(a) * 10, 3));
    // wodne odbicie: wielki zamach
    const w = this.ghostPosed('zamL', .4, [.2, .8, 1.0]); w.position.set(spots[0].x, w.userData.y, spots[0].z); const aW = Math.atan2(P.x - spots[0].x, P.z - spots[0].z); w.rotation.set(0, aW + .9, 0, 'YXZ'); this.G.scene.add(w); this.mirrors.push(w); if (this.krolRuch?.kopiaT(w, 'woda', aW)) { w.rotation.y = aW; w.userData.nowa = true; }
    // złote odbicie: wypad
    const g = this.ghostPosed('sztychW', .42); g.position.set(spots[1].x, g.userData.y, spots[1].z); const aG = Math.atan2(P.x - spots[1].x, P.z - spots[1].z); g.rotation.set(0, aG, 0, 'YXZ'); this.G.scene.add(g); this.mirrors.push(g); this.krolRuch?.kopiaT(g, 'zloto', aG);
    for (const s of spots) { fx.burst(s.clone().setY(.4), { n: 40, color: s === spots[0] ? [.6, 2, 2.2] : [2.4, 1.9, .9], speed: 8, up: 8, gravity: 14, life: .6 }); fx.ring(s.clone().setY(.05), [1.6, 1.6, 1.4], 4, .4); }
    const RW = 13, HW = 1.15; this.mark(spots[0], { r: RW, arc: HW, angle: aW, dur: .75 });
    const dirG = V(Math.sin(aG), 0, Math.cos(aG)), lenG = Math.min(24, this.edge(spots[1], dirG, 2)); this.mark(spots[1], { w: 3, len: lenG, angle: aG, dur: .95 });
    this.later(.95, () => this.cloneLunge(g, spots[1].clone(), dirG, lenG));
    this.later(.75, () => { // wodne cięcie: odbicie obraca się z bronią, płachta wody za ostrzem
      play('slash'); fx.shake(.25); const sh = this.sheet(RW, HW, aW, -1); sh.position.set(spots[0].x, 1.6, spots[0].z); let prev = aW + HW, hit = false;
      this.own(fx.mesh(new THREE.Object3D(), .45, (k, dt) => { const e = Math.min(1, k / .7), ease = e * e * (3 - 2 * e), th = aW + HW - 2 * HW * ease; if (w.userData.nowa) w.userData.th = th; else w.rotation.y = th; sh.material.uniforms.uK.value = ease;
        const pa = aW + wrap(Math.atan2(player.pos.x - spots[0].x, player.pos.z - spots[0].z) - aW);
        if (!hit && dt && Math.hypot(player.pos.x - spots[0].x, player.pos.z - spots[0].z) < RW && pa <= prev + .05 && pa >= th - .05 && player.pos.y < 3.4) hit = !!player.hurt(14, spots[0], 20); prev = th;
        w.userData.mat.opacity = k < .7 ? .4 : .4 * (1 - (k - .7) / .3); if (k >= 1) { sh.userData.fade = true; w.parent?.remove(w); const i = this.mirrors.indexOf(w); if (i >= 0) { this.mirrors.splice(i, 1); w.userData.mat.dispose(); } } }));
    });
    yield* this.pause(.35, (dt) => this.face(this.toPlayer(), dt, 6));
    yield* this.leap(true); // on sam w tym czasie skacze na gracza
    yield* this.pause(.3); this.go('garda', 8); yield* this.opening(.5);
  }

  /**
   * Wir toni: wbija broń w posadzkę i pod graczem otwiera się wir. Wciąga do środka, gdzie co chwilę bije gejzer,
   * a wokół krążą płaty jak piły. Na koniec środek wybucha: trzeba wybiec pod prąd.
   */
  *wirToni() {
    const { fx, player } = this.G, C = this.inside(this.prey.pos.x, this.prey.pos.z, 6), R = 10, D = this.hot ? 2.6 : 2.2, pull = this.hot ? 6 : 5; this.parried = false;
    this.go('unosi', 9); this.krolRuch?.nadW(.3); play('charge'); yield* this.pause(.3, (dt) => this.face(this.toPlayer(), dt, 6));
    this.go('wbija', 36); this.krolRuch?.miesza(D); play('boom'); play('splash'); fx.shake(.5); fx.ring(this.pos.clone().setY(.1), [.6, 2, 2.2], 6, .4);
    const whirlM = new THREE.Mesh(new THREE.CircleGeometry(R, 80).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 0 } }, // lej: ciemna woda ze smugami wirującymi do środka
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uA; varying vec2 vP; void main(){ float r = length(vP) / ${R.toFixed(1)}, a = atan(vP.y, vP.x), s = sin(a * 4. + log(max(r, .02)) * 9. + uT * 5.), band = smoothstep(.55, 1., s), rim = smoothstep(.86, .97, r) * (1. - smoothstep(.97, 1., r));
        vec3 c = mix(vec3(.02, .09, .12), vec3(.25, .85, .95), band * (.35 + .65 * r)) + vec3(.5, 1.5, 1.7) * rim; gl_FragColor = vec4(c, uA * (.78 + .2 * band) * (1. - smoothstep(.99, 1., r))); }` }));
    whirlM.position.set(C.x, .1, C.z); whirlM.scale.setScalar(.01);
    this.own(fx.mesh(whirlM, D + 1.2, (k, dt) => { const t = k * (D + 1.2), o = Math.min(1, t / .4) * (t > D + .6 ? Math.max(0, 1 - (t - D - .6) / .6) : 1); whirlM.scale.setScalar(Math.max(.01, o)); whirlM.material.uniforms.uA.value = o; whirlM.material.uniforms.uT.value += dt; }));
    this.mark(C, { r: R, dur: .4, hold: D, color: [.3, 1.2, 1.6] });
    if (this.J.plyty) this.J.plyty.visible = false; const saws = [0, 1, 2].map(() => { const m = this.plateMesh(1.1); this.G.scene.add(m); return m; }); this.flying = saws.map((m) => ({ e: { set dead(v) { m.parent?.remove(m); } } }));
    let sawHit = 0, geyT = .5;
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; this.face(Math.atan2(C.x - this.pos.x, C.z - this.pos.z), dt, 4);
      const dx = C.x - player.pos.x, dz = C.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < R + 1 && d > .5 && player.pos.y < 1 && !player.dive) { const k = pull * dt * Math.min(1, t / .4); player.pos.x += dx / d * k; player.pos.z += dz / d * k; } // prąd wciąga do środka
      saws.forEach((m, i) => { const a = this.G.time * 2.4 + i / 3 * TAU, r = R * .7; m.position.set(C.x + Math.sin(a) * r, 1.2, C.z + Math.cos(a) * r); m.rotation.set(0, a, .25);
        if (sawHit <= 0 && Math.hypot(player.pos.x - m.position.x, player.pos.z - m.position.z) < 1.7 && player.pos.y < 3 && player.hurt(10, m.position.clone().setY(0), 12)) sawHit = .8; });
      sawHit -= dt; this.spark(.5, this.dt, V(C.x + (Math.random() - .5) * R, .3, C.z + (Math.random() - .5) * R), { n: 2, color: [.5, 1.6, 1.8], speed: 3, up: 2, life: .4 });
      if ((geyT -= dt) <= 0 && t < D - .7) { geyT = .7; this.mark(C, { r: 3, dur: .5 }); this.later(.5, () => { fx.burst(C.clone().setY(.4), { n: 40, color: [.8, 2.2, 2.4], speed: 6, up: 16, gravity: 18, life: .9, spread: .3 }); play('splash'); if (Math.hypot(player.pos.x - C.x, player.pos.z - C.z) < 3 && player.pos.y < 4) player.hurt(10, C, 14); }); }
    }
    this.mark(C, { r: 6.5, dur: .55 }); this.go('unosi', 16); this.krolRuch?.wyrywaT(.55); yield* this.pause(.55);
    play('boom'); fx.shake(.6); fx.burst(C.clone().setY(.5), { n: 90, color: [.8, 2.2, 2.4], speed: 12, up: 18, gravity: 16, life: 1 }); this.lightWall(C, null, 8, 4); fx.ring(C.clone().setY(.1), [.6, 2, 2.2], 6.5, .4);
    if (Math.hypot(player.pos.x - C.x, player.pos.z - C.z) < 6.5 && player.pos.y < 4) player.hurt(16, C, 24);
    for (const m of saws) m.parent?.remove(m); this.flying = []; if (this.J.plyty) this.J.plyty.visible = true;
    this.go('garda', 8); yield* this.opening(.5);
  }

  /**
   * Trójkąt: trzy błyskawiczne przeloty przez gracza, każdy z innej strony. Każdy zostawia na posadzce świecącą linię,
   * a po trzecim wszystkie trzy wybuchają naraz: trzeba wtedy stać poza nimi.
   */
  *trojkat() {
    const { fx, player } = this.G, lines = []; this.parried = false;
    for (let i = 0; i < 3 && !this.parried; i++) {
      const from = this.pos.clone().setY(0), P = this.ahead(.2), dir = V(P.x - from.x, 0, P.z - from.z); if (dir.lengthSq() < 1) dir.set(Math.sin(this.angle), 0, Math.cos(this.angle)); dir.normalize();
      const a = Math.atan2(dir.x, dir.z), len = clamp(from.distanceTo(P) + 8, 8, this.edge(from, dir, 3)), wind = i ? .38 : .55, W = 3.4; let hit = false;
      this.go('ped', 20); this.krolRuch?.start3(wind, a, i); this.mark(from, { w: W, len, angle: a, dur: wind }); play('draw');
      yield* this.pause(wind, (dt) => this.face(a, dt, 14));
      this.go('wypad', 50); this.krolRuch?.mija(from, dir, len, .16, i); this.lockFeet = true; this.trailOn = .4; play('dash'); play('slash'); fx.shake(.15); let imgs = 0;
      for (let t = 0, D = .16; t < D;) {
        const dt = yield; t += dt; this.pass(); const k = Math.min(1, t / D); this.pos.copy(from).addScaledVector(dir, len * (1 - (1 - k) ** 2)); this.face(a, dt, 25); if (k > imgs * .3 && imgs < 3) { this.afterImage(); imgs++; }
        const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
        if (!hit && along > -1 && along < Math.min(len * k + 2, len + .5) && off < W / 2 + .3 && player.pos.y < 3.8) { hit = !!this.strike(13, this.pos); if (hit) this.G.hitstop(.05); }
      }
      const B = this.pos.clone().setY(0); lines.push([from, B]); this.crackGlow(from, B); this.lightArc(this.pos, 6, .8, a - Math.PI, i % 2 ? 1 : -1, .2);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(.5, from.distanceTo(B)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, .7), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.copy(from).lerp(B, .5).setY(.08); glow.rotation.y = a; this.own(fx.mesh(glow, 2.2 - i * .4, (k) => { glow.material.opacity = .5 + .4 * Math.sin(k * 30); }));
      for (let t = 0; t < .14; t += yield) { this.pass(); this.pos.addScaledVector(dir, this.dt * 9 * (1 - t / .14)); }
      this.go('garda', 14); this.settle(); yield* this.pause(.06);
    }
    // wszystkie linie wybuchają naraz
    for (const [A, B] of lines) this.mark(A, { w: 3, len: A.distanceTo(B), angle: Math.atan2(B.x - A.x, B.z - A.z), dur: .5, color: [1.5, .5, .1] });
    this.go('unosi', 14); this.krolRuch?.berlo_T(.5); yield* this.pause(.5, (dt) => this.face(this.toPlayer(), dt, 5));
    this.go('wbija', 40); this.krolRuch?.berloW(); play('boom'); play('pekniecie'); fx.shake(.55); let hit = false;
    for (const [A, B] of lines) { this.lightWall(A, B, 6); this.glassSpray(A.clone().lerp(B, .5), 8, 7); }
    for (let t = 0; t < .4 && !hit; t += yield) /* ściany parzą, póki są jasne: wejście w nie chwilę po wybuchu też boli */
      for (const [A, B] of lines) {
        const ab = B.clone().sub(A), q = clamp(V(player.pos.x - A.x, 0, player.pos.z - A.z).dot(ab) / Math.max(.01, ab.lengthSq()), 0, 1), c = A.clone().addScaledVector(ab, q);
        if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.8 && player.pos.y < 5) { hit = !!player.hurt(14, c, 16); if (hit) break; } }
    this.go('garda', 8); yield* this.opening(.5);
  }

  /** Łańcuch z płatami: płaty zbroi nawleczone na łańcuch, a on kręci nim nisko przez całe koło wokół siebie, coraz szybciej. Przeskakuje się go. */
  *lancuch() {
    const { fx, player } = this.G, R = 17, turns = 2.2, wind = .5, D = this.hot ? 1.2 : 1.35; this.parried = false;
    this.go('zamierz', 7); this.krolRuch?.zarzuca(wind); play('chain'); const J = this.J; if (J.plyty) J.plyty.visible = false;
    const O = () => this.pos.clone().setY(0); this.mark(O(), { r: R + 1, inner: .17, dur: wind, color: [1.5, .5, .1], low: true });
    const plates = [.5, .68, .84, 1].map(() => this.plateMesh(1)); for (const m of plates) this.G.scene.add(m); this.flying = plates.map((m) => ({ e: { set dead(v) { m.parent?.remove(m); } } }));
    const place = (ang, r) => { const o = O(), end = V(o.x + Math.sin(ang) * r, .9, o.z + Math.cos(ang) * r); this.chain(end); plates.forEach((m, i) => { const k = [.5, .68, .84, 1][i]; m.position.set(o.x + Math.sin(ang) * r * k, .9, o.z + Math.cos(ang) * r * k); m.rotation.set(0, ang + Math.PI / 2, .3); }); return end; };
    const a0 = this.angle; yield* this.pause(wind, (dt, t) => { place(a0 - 1.2 + t * 1.5, R * Math.min(1, t / wind) * .7); this.face(this.toPlayer(), dt, 3); });
    this.go('ciag', 10); this.krolRuch?.kreciT(D); play('glewia'); let lastHit = -9, prevA = a0, travel = 0; const sm3 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    for (let t = 0; t < D;) { // kręci w jedną stronę, zwalnia i nagle zawraca: kto skakał w rytm, musi skoczyć jeszcze raz
      const dt = yield; t += dt; const k = Math.min(1, t / D), ang = a0 + TAU * turns * (k < .55 ? .6 * sm3(k / .55) : .6 - sm3((k - .55) / .45)); this.angle = ang; travel += Math.abs(ang - prevA);
      const end = place(ang, R); this.spark(.8, this.dt, end, { n: 3, color: [2.4, 1.8, .7], speed: 4, life: .35 });
      const o = O(), pa = Math.atan2(player.pos.x - o.x, player.pos.z - o.z), pr = Math.hypot(player.pos.x - o.x, player.pos.z - o.z), q = prevA + wrap(pa - prevA);
      if (travel - lastHit > 3 && q >= Math.min(prevA, ang) - .05 && q <= Math.max(prevA, ang) + .05 && pr > 2.8 && pr < R + 1 && player.pos.y < 1.25) { if (player.hurt(14, o, 20)) lastHit = travel; }
      prevA = ang;
    }
    // na koniec puszcza łańcuch: płaty lecą prosto w gracza jeden za drugim
    const aim = this.toPlayer(), o0 = O(), dirA = V(Math.sin(aim), 0, Math.cos(aim)), lenA = this.edge(o0, dirA, 1.5); this.mark(o0, { w: 2.8, len: lenA, angle: aim, dur: .45 }); this.go('rzut', 14); this.krolRuch?.biczT(.32, aim); this.face(aim, 1, 20);
    yield* this.pause(.32, () => place(aim, 3)); play('glewia'); let hitA = false;
    for (let t = 0; t < .5;) { const dt = yield; t += dt; plates.forEach((m, i) => { const r = Math.max(0, (t - i * .06) / .44) * lenA; m.position.set(o0.x + dirA.x * r, 1.3, o0.z + dirA.z * r); m.rotation.y += dt * 18;
      if (!hitA && r > 0 && Math.hypot(player.pos.x - m.position.x, player.pos.z - m.position.z) < 1.8 && player.pos.y < 3) hitA = !!player.hurt(13, o0, 16); }); }
    for (const m of plates) m.parent?.remove(m); this.flying = []; if (J.plyty) J.plyty.visible = true; this.stow(); play('chain'); this.go('garda', 8); yield* this.opening(.6);
  }

  /**
   * Pękająca podłoga (druga połowa fazy III): Król staje na środku, a tafla zapada się w wodę pierścieniami od brzegu do środka.
   * Kto stoi na zapadniętej, traci życie. Na koniec zostaje koło wokół niego, a on tnie w nim zamachami. Potem tafla się składa.
   */
  *podloga() {
    const { fx, player, hud } = this.G; this.parried = false;
    yield* this.zryw(this.inside(0, 0, 3)); this.go('unosi', 10); this.krolRuch?.nadW(.3); play('charge'); yield* this.pause(.3, (dt) => this.face(this.toPlayer(), dt, 4));
    this.go('wbija', 30); this.krolRuch?.bijeP([.7, 1.35, 2.0], 2.1); play('boom'); fx.shake(.5);
    const rings = [[21, ARENA_R + 1], [14, 21], [9, 14]], sunk = [], O = V(0, 0, 0);
    rings.forEach(([a, b], i) => {
      this.later(.05 + i * .65, () => this.mark(O, { r: b, inner: a / b, dur: .65 }));
      this.later(.7 + i * .65, () => {
        const m = new THREE.Mesh(new THREE.RingGeometry(a, Math.min(b, ARENA_R + .5), 96, 4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uIn: { value: a } },
          vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: 'uniform float uA, uT, uIn; varying vec2 vP; void main(){ float r = length(vP), w = .5 + .5 * sin(r * 2.2 - uT * 3. + sin(atan(vP.y, vP.x) * 6.) * .6), edge = 1. - smoothstep(0., .8, r - uIn); vec3 c = mix(vec3(.02, .1, .14), vec3(.1, .45, .55), w * .5) + vec3(.6, 1.8, 2.) * edge; gl_FragColor = vec4(c, uA * (.88 + .12 * edge)); }' })); m.position.y = .09; // woda pod zapadniętą taflą: falująca, z jasnym brzegiem
        const e = this.own(fx.mesh(m, 99, (k, dt) => { const U = m.material.uniforms; U.uA.value = Math.min(1, U.uA.value + dt * 3); U.uT.value += dt; })); sunk.push({ a, b, e, m });
        this.lightWall(O, null, 5, a); play('pekniecie'); play('splash'); fx.shake(.4);
        for (let k = 0; k < 24; k++) { const q = k / 24 * TAU, r = a + Math.random() * (b - a); this.glassSpray(V(Math.sin(q) * r, 0, Math.cos(q) * r), 2, 5); }
      });
    });
    hud.attack('Podłoga zapada się: do środka!', 2);
    const hurtT = { t: 0 }, inSunk = () => { const r = Math.hypot(player.pos.x, player.pos.z); return player.pos.y < .5 && sunk.some((s) => r > s.a && r < s.b); };
    const tick = (dt) => { if ((hurtT.t -= dt) <= 0 && inSunk()) { hurtT.t = .35; player.burn(5); fx.burst(player.pos.clone().setY(.3), { n: 6, color: [.5, 1.6, 1.8], speed: 3, up: 3, life: .4 }); } };
    yield* this.pause(2.1, (dt) => { tick(dt); this.face(this.toPlayer(), dt, 4); });
    for (let i = 0; i < (this.hot ? 3 : 2) && !this.parried; i++) { // w małym kole tnie zamachami
      let side = i % 2 ? -1 : 1; const g = this.swing(side, this.toPlayer(), { R: 10, HALF: 2.3, wind: i ? .55 : .75, D: .45, dmg: 16 });
      for (let r = g.next(); !r.done; r = g.next(this.dt)) { tick(this.dt); yield; }
      yield* this.pause(.25, tick);
    }
    yield* this.pause(.3, tick); // tafla się składa: woda odpływa, pęknięcia gasną
    play('crumble'); for (const s of sunk) { const e = s.e, U = s.m.material.uniforms; e.step = (k, dt) => { U.uA.value -= dt * 2; U.uT.value += dt; if (U.uA.value <= 0) e.dead = true; }; this.lightWall(O, null, 3, s.a); }
    this.go('garda', 8); yield* this.opening(.7);
  }

  // ---------- podgląd postaci w prime (faza II w budowie)
  // ---------- Ostatnia audiencja: przy 15% życia (raz na walkę) Król zasiada na tronie ze swojej zbroi, rośnie 2,5 raza razem z bronią i wydaje wyroki
  *audiencja() {
    const { fx, hud, scene, world } = this.G; this.audDone = this.aud = true; this.invuln = true; this.parried = false;
    const Tz = -(ARENA_R + 3), G2 = 2.5, HIP = 8.3, seat = V(0, 0, Tz);
    const sit = () => { const S = SCALE.T * this.giant; this.pos.set(0, 0, Tz - .5 + S * 1.4); this.lift = Math.max(0, HIP - S * 4.9); }; // biodra zawsze na siedzisku: mały Król siedzi z dyndającymi nogami, a urósłszy staje stopami na stopniu
    const gold = (p, n = 2, sp = 2) => fx.burst(p, { n, color: [2.6, 1.9, .7], speed: sp, size: .3, life: .4 });
    hud.attack('Ostatnia audiencja: Król wstępuje na tron. Odbijaj jego wyroki!', 3.6, true); world.setDark(.55); play('boom');
    // 1. drży, pęka i rozpada się w złote płaty, które łukiem lecą na miejsce tronu
    this.go('przyczaj', 8); this.krolRuch?.rozpadA(.6); yield* this.pause(.6, (dt, t) => { this.tilt.z = Math.sin(t * 60) * .025; { const c = this.ile(.7, dt); if (c) gold(this.center.clone().add(V((Math.random() - .5) * 4, (Math.random() - .5) * 5, (Math.random() - .5) * 4)), 2 * c); } });
    this.tilt.z = 0; const from = this.center.clone(); this.mesh.visible = false;
    fx.burst(from, { n: 90, color: [2.6, 1.9, .7], speed: 15, up: 4, size: .35, life: .8 }); fx.light(from, 0xffcc66, 300, .5); fx.shake(.6); play('pekniecie'); play('shard');
    for (let i = 0; i < 28; i++) this.flyPlate(from, seat.clone().add(V((Math.random() - .5) * 12, 3 + Math.random() * 18, -4 + Math.random() * 3)), .8 + Math.random() * .7, .75 + Math.random() * .8);
    // 2. tron wyrasta z posadzki
    const th = this.throne = throneKit((k) => this.plateMesh(k)); th.position.copy(seat); th.scale.set(1, .02, 1); scene.add(th);
    yield* this.pause(1.2, (dt, t) => { const k = Math.min(1, t / 1.05); th.scale.y = .02 + .98 * (1 - (1 - k) ** 3); this.spark(.5, this.dt, V(seat.x + (Math.random() - .5) * 16, .3, seat.z + 6 * Math.random()), { n: 3, color: [.6, .7, .7], speed: 4, up: 3, gravity: 10, life: .6 }); fx.shake(.04); });
    th.scale.y = 1; play('boom'); fx.shake(.4);
    // 3. składa się na tronie i rośnie razem z bronią
    this.angle = 0; this.giant = 1; this.go('tron', 60); for (const f of this.feet) f.free = true; sit(); this.animate(0); this.krolRuch?.zasiadaA(1.4, 2.2); this.mesh.visible = true;
    fx.burst(this.center, { n: 70, color: [2.6, 1.9, .7], speed: 10, size: .35, life: .6 }); play('stagger');
    yield* this.pause(1.4, (dt, t) => { const k = Math.min(1, t / 1.2), e = k * k * (3 - 2 * k); this.giant = 1 + (G2 - 1) * e; sit(); { const c = this.ile(.6, dt); if (c) gold(this.center.clone().add(V((Math.random() - .5) * 6 * this.giant, (Math.random() - .3) * 5 * this.giant, (Math.random() - .5) * 3)), 2 * c, 3); } fx.shake(.03 + .05 * e); });
    this.giant = G2; sit(); fx.shake(.8); fx.ring(V(0, 0, Tz + 7), [2.6, 1.9, .7], 26, .9); play('boom'); play('krol');
    yield* this.pause(.8);
    // 4. wstaje i schodzi przed tron
    this.go('czeka', 4); if (!this.krolRuch?.on) for (const f of this.feet) f.free = true; this.krolRuch?.wstajeA(V(0, 0, Tz + 10), .9); hud.attack('Wyroki: przeskakuj zamachy, odbijaj resztę!', 2.4);
    const z0 = this.pos.z, l0 = this.lift; yield* this.pause(.9, (dt, t) => { const e = THREE.MathUtils.smoothstep(t / .8, 0, 1); this.pos.z = z0 + (Tz + 10 - z0) * e; this.lift = l0 * (1 - e); this.face(this.toPlayer(), dt, 4); });
    this.lift = 0; this.lockFeet = true; // olbrzym nie drepcze: stopy suną po posadzce, nie wierzga nimi przy każdym kroku
    yield* this.wyrokZamach(); yield* this.wyrokUderzenia(); yield* this.wyrokPchniecie(); yield* this.wyrokGrad();
    const got = yield* this.siedemWyrokow(); this.settle();
    yield* this.koniecAudiencji(got >= 5);
  }
  /** Płat zbroi leci łukiem z `from` do `to`, wirując (rozpad Króla, rozbity tron). */
  flyPlate(from, to, k, dur) {
    const m = this.plateMesh(k), mid = from.clone().lerp(to, .5).add(V((Math.random() - .5) * 10, 8 + Math.random() * 8, (Math.random() - .5) * 6)), spin = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(14), a = V(), b = V();
    this.G.fx.mesh(m, dur, (q, dt) => { const e = q * q * (3 - 2 * q); a.lerpVectors(from, mid, e); b.lerpVectors(mid, to, e); m.position.lerpVectors(a, b, e); m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt; this.nadZiemia(m);
      this.spark(.3, this.dt, m.position, { n: 1, color: [2.6, 1.9, .7], speed: .5, size: .25, life: .25 }); if (q >= 1) this.G.fx.burst(to, { n: 6, color: [2.6, 1.9, .7], speed: 3, size: .3, life: .3 }); });
  }
  /** Wyrok I: dwa zamachy przez całą salę, tam i z powrotem. Przeskakuje się je albo odbija. */
  *wyrokZamach() {
    const s = Math.random() < .5 ? 1 : -1;
    yield* this.swing(s, this.toPlayer(), { R: 64, HALF: 1.3, wind: .8, D: .5, dmg: 15 }); yield* this.pause(.12);
    yield* this.swing(-s, this.toPlayer(), { R: 64, HALF: 1.3, wind: .5, D: .42, dmg: 15 });
    this.go('czeka', 8); yield* this.pause(.35, (dt) => this.face(this.toPlayer(), dt, 4));
  }
  /** Wyrok II: dwa uderzenia z góry w linię gracza; ściana światła biegnie z ostrza aż do brzegu sali. */
  *wyrokUderzenia() {
    const { fx, player } = this.G;
    for (let i = 0; i < 2; i++) {
      const wind = i ? .55 : .75, O = this.pos.clone().setY(0); let a = this.toPlayer();
      const e = this.mark(O, { w: 5.6, len: this.edge(O, V(Math.sin(a), 0, Math.cos(a)), 1), angle: a, dur: wind }); this.go('unosi', 9); this.krolRuch?.uderzaA(i, wind, a); play('draw');
      yield* this.pause(wind, (dt, t) => { if (t < wind - .2) { a += wrap(this.toPlayer() - a) * (1 - Math.exp(-4 * dt)); e.obj.rotation.y = a; this.krolRuch?.celujA(a); } this.face(a, dt, 10); });
      this.go('wbija', 45); play('boom'); play('pekniecie'); fx.shake(.7); this.G.hitstop(.05);
      const d = V(Math.sin(a), 0, Math.cos(a)), A = O.clone().addScaledVector(d, 4), B = O.clone().addScaledVector(d, this.edge(O, d, 1));
      this.lightWall(A, B, 8); this.crackGlow(A, B); for (let k = 1; k < 5; k++) this.glassSpray(A.clone().lerp(B, k / 5), 6, 8);
      const dx = player.pos.x - O.x, dz = player.pos.z - O.z, along = dx * d.x + dz * d.z, off = Math.abs(dx * d.z - dz * d.x);
      if (along > 0 && off < 3 && player.pos.y < 3.5) this.strike(15, O.clone().addScaledVector(d, along), 30);
      yield* this.pause(i ? .45 : .25);
    }
  }
  /** Wyrok III: błyskawiczne pchnięcie przez całą salę tam, dokąd gracz biegnie. Odbicie albo Szczelina w samą porę. */
  *wyrokPchniecie() {
    const { fx, player } = this.G, O = this.pos.clone().setY(0), P = this.ahead(.3), d = V(P.x - O.x, 0, P.z - O.z).normalize(), a = Math.atan2(d.x, d.z), len = this.edge(O, d, 1);
    this.mark(O, { w: 3.4, len, angle: a, dur: .45 }); this.go('garda', 14); this.krolRuch?.mierzyA(.45, a); play('draw');
    yield* this.pause(.45, (dt) => this.face(a, dt, 14));
    this.go('wypad', 50); this.krolRuch?.pchaA(a); this.trailOn = .4; play('dash'); play('slash'); fx.shake(.4);
    const A = O.clone().addScaledVector(d, 3), B = O.clone().addScaledVector(d, len); this.lightWall(A, B, 3.5); this.crackGlow(A, B);
    const dx = player.pos.x - O.x, dz = player.pos.z - O.z, along = dx * d.x + dz * d.z, off = Math.abs(dx * d.z - dz * d.x);
    if (along > 0 && off < 2.2 && player.pos.y < 3.5) this.strike(16, O.clone().addScaledVector(d, along), 30);
    yield* this.pause(.55); this.go('czeka', 8);
  }
  /** Wyrok IV: płyty z wachlarza tronu odrywają się jedna po drugiej i spadają na gracza. */
  *wyrokGrad() {
    const fan = this.throne?.userData.fan ?? [];
    for (let i = 0; i < 5; i++) {
      const p = fan.filter((f) => f.visible)[Math.floor(Math.random() * fan.filter((f) => f.visible).length)], src = p ? p.getWorldPosition(V()) : this.center.clone().setY(18); if (p) p.visible = false;
      const P = this.ahead(.55), dir = V(P.x - src.x, 0, P.z - src.z), len = dir.length() + 8; dir.normalize();
      this.go(i % 2 ? 'rzutB' : 'rzutA', 14); if (!i) this.krolRuch?.gradA(5, .34, .45); this.face(Math.atan2(dir.x, dir.z), 1, 6);
      this.mark(V(src.x, 0, src.z), { w: 3.6, len, angle: Math.atan2(dir.x, dir.z), dur: .45 });
      this.shootPlate(src, dir, len, 42, 14, { gather: .45, src, hand: () => src, size: 3.2 });
      yield* this.pause(i < 4 ? .34 : .9);
    }
    this.go('czeka', 6);
  }
  /** Finał: siedem ciosów w przyspieszającym rytmie dzwonu, w miejsce, gdzie stoi gracz. Krąg goni gracza do ostatniej chwili: zostaje odbicie. */
  *siedemWyrokow() {
    const { fx, hud, player } = this.G, gaps = [.9, .76, .66, .58, .52, .47, .43], R = 5; let got = 0;
    hud.attack('Siedem wyroków: odbijaj w rytm dzwonu!', 2.6, true); this.go('unosi', 6); this.krolRuch?.wznosiA(.7); yield* this.pause(.7, (dt) => this.face(this.toPlayer(), dt, 4));
    for (let i = 0; i < 7; i++) {
      const g = gaps[i], at = V(player.pos.x, 0, player.pos.z); play('dzwon'); fx.light(this.center, 0xffcc66, 140, .3);
      const e = this.mark(at, { r: R, dur: g, color: [1.6, .5, .12] }); this.go('unosi', 16); this.krolRuch?.wyrok7(i, g, this.toPlayer());
      yield* this.pause(g, (dt, t) => { if (t < g - .14) { at.lerp(V(player.pos.x, 0, player.pos.z), 1 - Math.exp(-14 * dt)); e.obj.position.set(at.x, e.obj.position.y, at.z); } this.face(Math.atan2(at.x - this.pos.x, at.z - this.pos.z), dt, 10); this.krolRuch?.celujA(Math.atan2(at.x - this.pos.x, at.z - this.pos.z)); });
      this.go('wbija', 60); play('boom'); play('pekniecie'); fx.shake(.35 + i * .05);
      this.lightWall(at, at, 7, R); this.lightWall(this.pos.clone().setY(0), at, 3); fx.ring(at, [2.6, 1.9, .7], R + 1.5, .4); this.glassSpray(at, 8, 7);
      if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < R + .3 && player.pos.y < 4.5 && this.strike(14, at, 10) === 'parry') { got++; hud.number(player.center.clone().setY(player.pos.y + 3.4), `${got} / 7`, '#ffd98a', true); play('perfect'); }
    }
    return got;
  }
  /** Koniec audiencji: po pięciu odbitych wyrokach tron pęka, Król spada, maleje i klęczy ogłuszony; inaczej schodzi z tronu i walka toczy się dalej. */
  *koniecAudiencji(won) {
    const { fx, hud, world } = this.G, th = this.throne;
    if (won) { hud.attack('Tron pęka! Król spada: uderzaj!', 3, true); play('pekniecie'); play('stagger'); fx.shake(1); this.G.hitstop(.2); } else hud.attack('Król schodzi z tronu', 1.8);
    if (th) {
      for (const p of th.userData.fan) if (p.visible) { const w = p.getWorldPosition(V()); p.visible = false; this.flyPlate(w, V(w.x + (Math.random() - .5) * 34, 1.4, w.z + 12 + Math.random() * 22), 1.8, .8 + Math.random() * .5); }
      fx.burst(th.position.clone().setY(8), { n: 80, color: [2.6, 1.9, .7], speed: 14, up: 4, size: .4, life: .8 }); play('crumble');
      fx.mesh(new THREE.Object3D(), 1.5, (k, dt) => { th.position.y = -k * k * 14; this.spark(.5, dt, V(th.position.x + (Math.random() - .5) * 16, .3, th.position.z + Math.random() * 6), { n: 3, color: [.6, .7, .7], speed: 4, up: 3, gravity: 10, life: .6 }); if (k >= 1) this.dropThrone(); });
    }
    this.go(won ? 'kleczy' : 'czeka', 8); if (won) this.krolRuch?.pekaTron(.8); else this.krolRuch?.schodziA(.8); const g0 = this.giant;
    yield* this.pause(.8, (dt, t) => { const e = THREE.MathUtils.smoothstep(t / .7, 0, 1); this.giant = g0 + (1 - g0) * e; this.spark(.6, this.dt, this.center, { n: 2, color: [2.6, 1.9, .7], speed: 4, size: .3, life: .4 }); });
    this.giant = 1; world.setDark(0); this.invuln = this.aud = false;
    if (won) yield* this.stagger(); else { this.go('czeka', 6); yield* this.opening(.8); }
  }
  /** Audiencja urwana w środku (przegrana, inny boss, trening, zakończenie): tron znika, a Król wraca do swojego wzrostu, światła i na arenę. */
  endAudience() {
    if (!this.aud) return; this.aud = false; this.dropThrone(); this.giant = 1; this.lift = 0; this.invuln = false; this.mesh.visible = true;
    this.G.world.setDark(0); this.pos.copy(this.inside(this.pos.x, this.pos.z, 3));
  }
  dropThrone() { const th = this.throne; if (!th) return; th.parent?.remove(th); th.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); for (const m of th.userData.mats) m.dispose(); this.throne = null; }

  *stroll() {
    const { player } = this.G;
    for (let n = 0; ; n++) {
      const a = Math.random() * TAU, to = this.inside(player.pos.x + Math.sin(a) * 10, player.pos.z + Math.cos(a) * 10);
      this.go('czeka', 8);
      for (let t = 0; t < 4 && this.pos.distanceTo(to) > .5; t += yield) this.moveTo(to.x, to.z, 7, this.dt), this.face(Math.atan2(to.x - this.pos.x, to.z - this.pos.z), this.dt, 7);
      this.go('garda', 12); for (let t = 0; t < 1.6; t += yield) this.face(this.toPlayer(), this.dt, 5);
      this.go('wypad', 18); play('dash'); for (let t = 0; t < .7; t += yield) { this.face(this.toPlayer(), this.dt, 9); if (t < .25) this.moveTo(player.pos.x, player.pos.z, 26, this.dt); }
    }
  }

  build() {
    const { scene, models } = this.G, g = this.mesh = new THREE.Group(); scene.add(g);
    this.swayT = { value: 0 }; this.eyes = {}; this.cut = {};
    const kit = (cut) => { const m = { tusz: new THREE.MeshBasicMaterial({ color: 0x07090c }), zarT: new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, 3.2, 2.8) }) }; for (const r of RYSY) m[r] = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, .6) }); for (const k in COLORS) m[k] = toon({ color: COLORS[k], hatch: !FLAT.includes(k) }); if (cut) for (const k in m) carve(m[k], cut, k !== 'tusz'); return m; };
    this.matNames = new Map(); const mats = kit(), sets = {}; // każda postać ma własne materiały, żeby w przemianie jedna mogła znikać, a druga się wyłaniać
    this.rigs = {};
    for (const o of [...models.krol.children]) {
      const [head, mat] = o.name.split('_'), [form, key] = head.split('-'), R = (this.rigs[form] ??= { rig: new THREE.Group(), J: {} });
      const U = this.cut[form] ??= { uCutY: { value: -1e3 }, uCutS: { value: 1 }, uCutOn: { value: 0 }, uCutT: this.swayT, uCutC: { value: new THREE.Color(.55, 2.0, 2.2) } }, M = sets[form] ??= kit(U); this.eyes[form] = M.zarT;
      if (M[mat]) this.matNames.set(M[mat], mat); const m = new THREE.Mesh(o.geometry, M[mat] ?? M.zbroja); m.castShadow = !['tusz', 'zarT', ...RYSY].includes(mat); if (RYSY.includes(mat)) ((this.rysy ??= {})[mat] ??= []).push(m);
      if (['uarm', 'farm', 'thigh', 'shin', 'foot'].includes(key)) for (const s of 'RL') (R.J[key + s] ??= new THREE.Group()).add(s === 'R' ? m : m.clone());
      else (R.J[key] ??= new THREE.Group()).add(m);
    }
    for (const form in this.rigs) {
      const { rig, J } = this.rigs[form]; rig.scale.setScalar(SCALE[form]); g.add(rig);
      const { torso, head, epo } = J, K = RIG[form]; head.position.set(...K.head); head.rotation.order = torso.rotation.order = 'YXZ'; torso.add(head);
      J.epoL = epo; const er = J.epoR = epo.clone(); er.scale.x = -1; delete J.epo; for (const [k, s] of [['epoL', 1], ['epoR', -1]]) { J[k].position.set(s * K.sh[0], K.sh[1], K.sh[2]); torso.add(J[k]); }
      if (J.cape) { J.cape.position.set(...K.cape); torso.add(J.cape); for (const m of J.cape.children) if (m.isMesh) m.material = sway(m.material, this.swayT); this.rigs[form].shape = { cape: capeShape(J.cape) }; }
      if (J.tail) { J.tail.position.set(...K.tail); torso.add(J.tail); (this.rigs[form].shape ??= {}).tail = capeShape(J.tail); } // pasy spódnicy z tyłu: odsuwają się od nóg jak peleryna
      if (J.fan0) this.pletwa = new Pletwa(this, J); // płetwa lewiatana na plecach fazy II
      if (J.coil) J.farmL.add(J.coil); // łańcuch okręcony na lewym przedramieniu
      if (J.plyty) torso.add(J.plyty); if (J.helmP) head.add(J.helmP); // Klatka: płaty złotej zbroi krążą wokół tułowia, pusty hełm Pękniętego nad głową
      for (const k in J) if (!J[k].parent) rig.add(J[k]);
    }
    this.hands = []; this.shards = []; this.ghosts = [];
    this.move = V(); this.was = V(); this.lean = V(); this.bound = 0; this.leadR = true; this.cape = 0; this.capeR = {};
    this.rocks = [mats, ...Object.values(sets)].flatMap((M) => Object.values(M)).filter((m) => m.emissive);
    this.coral = []; this.reefs = []; this.reef = reefKit(models.rafa, mats);
    const link = new THREE.TorusGeometry(.12, .042, 5, 10).scale(1, 1.55, 1), steel = toon({ color: COLORS.lancuch });
    [this.links, this.links2, this.hang] = [220, 220, 40].map((n) => { const m = new THREE.InstancedMesh(link, steel, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.visible = false; scene.add(m); return m; });
    this.rope = null; this.knots = null;
    this.tideWall = tide(); this.tideWall.visible = false; scene.add(this.tideWall); this.posts = [];
    const wall = waterWall(1); wall.visible = false; scene.add(wall); // wzór ścian z Cięcia z góry: bryła i shader są gotowe przed walką
    this.trail = bladeTrail(); scene.add(this.trail.mesh); this.trailOn = 0; this.after = []; this.mirrors = [];
    this.feet = [-1, 1].map((sx) => ({ sx, at: V(), from: V(), t: 1, dur: .3, y: 0, yaw: 0, free: true }));
    this.capeGap = CAPE_GAP; this.krolRuch = new Ruch(this, { P: { ...RIG.P, grip: GRIP.P }, Z: { ...RIG.Z, grip: GRIP.Z }, T: { ...RIG.T, grip: GRIP.T } }, ['P', 'Z', 'T']); this.krolRuch.set(true); // nowe ruchy (krol_ruch.js); stare można włączyć w treningu
    this.setForm('Z');
  }

  /** Zmienia postać; obie mają ten sam szkielet, więc poza płynnie przechodzi z jednej w drugą. */
  setForm(form, quiet) {
    this.morph = null; for (const f in this.cut) { this.cut[f].uCutOn.value = 0; for (const o of this.shadows(f)) o.castShadow = true; }
    this.form = form; for (const f in this.rigs) this.rigs[f].rig.visible = f === form; this.J = this.rigs[form].J; this.S = SCALE[form];
    this.now ??= Object.fromEntries(KEYS.map((k) => [k, [...POSE.Z.czeka[k]]])); this.rate ??= Object.fromEntries(KEYS.map((k) => [k, POSE.Z.czeka[k].map(() => 0)]));
    if (quiet) return; for (const f of this.feet) f.free = true; for (const k in this.J) delete this.J[k].userData.dir; this.go(this.pose ?? 'czeka', 8);
  }

  // ---------- tafla: dwa światy, Król i gracz zawsze w jednym z nich
  /** Stawia Króla w scenie jego świata: w świecie gracza albo w tym, który widać w tafli. */
  place() {
    const T = this.G.world.tafla, at = T && this.away ? T.scene : this.G.scene; for (const o of [this.mesh, this.links, this.links2, this.hang, this.aura, this.trail?.mesh]) if (o && o.parent !== at) at.add(o);
  }
  /** Chwila przejścia przez taflę w punkcie `at`: słup złotego światła, rozprysk szkła i krąg po posadzce (dla Króla i dla maga). */
  crossFx(at, big = 1) {
    const { fx } = this.G, col = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uA; varying vec2 vU; void main(){ float f = (1. - vU.y) * (1. - vU.y) * (.7 + .3 * sin(vU.x * 50.)); gl_FragColor = vec4(vec3(1.7, 1.35, .7) * f * uA, 1.); }' }));
    col.position.set(at.x, 0, at.z); fx.mesh(col, .55, (k) => { col.scale.set(2.2 * big * (1 - k * .7), 18 * big * (.4 + .6 * Math.min(1, k * 5)), 2.2 * big * (1 - k * .7)); col.material.uniforms.uA.value = (1 - k) ** 2; });
    fx.ring(V(at.x, .05, at.z), [2.2, 1.7, .7], 7 * big, .6); fx.burst(V(at.x, .4, at.z), { n: Math.round(70 * big), color: [2.4, 1.9, .9], speed: 12, up: 10, gravity: 16, size: .3, life: .9 });
    this.glassSpray(at, Math.round(22 * big), 7);
  }
  /** Rozprysk szkła: trójkątne odłamki wylatują z `at` w górę i na boki, wirują i gasną. */
  glassSpray(at, n, speed = 7) {
    if (n >= 8) play('szklo');
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.5, 1.6), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < n; i++) {
      const w = .12 + Math.random() * .25, L = .3 + Math.random() * .7, m = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V(-w, 0, 0), V(w, 0, 0), V(0, L, 0)]), glass), a = Math.random() * TAU, h = speed * (.4 + Math.random()), v = V(Math.sin(a) * h, speed * (.9 + Math.random() * 1.4), Math.cos(a) * h), spin = Math.random() * 14;
      m.position.set(at.x, .3, at.z); this.G.fx.mesh(m, 1.1, (k, dt) => { v.y -= 22 * dt; m.position.addScaledVector(v, dt); m.rotation.x += spin * dt; m.rotation.z += spin * .6 * dt; glass.opacity = 1 - k; });
    }
  }
  /** Skok w taflę: wybija się, obraca głową w dół i wpada w posadzkę; po drugiej stronie wychodzi głową do nieba i ląduje. */
  *nurkuje(change = false, quiet = false) {
    const { fx, hud } = this.G, T = this.G.world.tafla; if (!change && !quiet) hud.attack('Król skacze w taflę: skocz za nim w wir albo zanurkuj gdziekolwiek (Spacja w powietrzu)!', 3.4);
    this.go('garda', 6); yield* this.pause((change && this.krolRuch?.doSkokuZ(.15, this.toPlayer()), change ? .15 : .3), (dt) => this.face(this.toPlayer(), dt, 5));
    if (this.form === 'P' && !change) { this.go('skok', 16); this.krolRuch?.doSkoku(.22, this.toPlayer()); yield* this.pause(.22); } // przysiad przed wybiciem
    this.go('nurek', 14); play('glewia'); this.lockFeet = true; this.trailOn = 1.4;
    if (change || this.form !== 'P') { this.morphTo('P', 1.15); this.morph.track = true; this.krolRuch?.skaczeM(); fx.ring(this.pos, [.6, 2, 2.2], 6, .6); } else this.krolRuch?.skacze(); // przemiana trwa tyle, ile lot do tafli
    fx.ring(this.pos, [1.4, 1.1, .6], 5, .5); fx.burst(this.pos.clone().setY(.3), { n: 30, color: this.form === 'P' ? [2.2, 1.8, .8] : [.6, 2.0, 2.2], speed: 7, up: 5, gravity: 14, life: .7 });
    let vy = 17, crossed = false, imgs = 0; this.lift = 0; this.flip = 0; const hole = T.pierce(this.pos.x, this.pos.z, 4.6, 1.6); // tafla otwiera się pod nim jeszcze w locie
    for (;;) {
      const dt = yield, H = this.mesh.position.y - this.lift; vy -= (vy > 0 ? 40 : 75) * dt; this.lift += vy * dt; // H: wysokość środka, gdy stoi; po szczycie spada ostro w dół
      if (!crossed) {
        this.flip = Math.min(Math.PI, this.flip + dt * 8 * Math.min(1, this.flip / 1.5 + .4)); // głową w dół już w szczycie lotu
        if (vy < -8 && imgs < 2 && this.ile(.3, dt)) { this.afterImage(); imgs++; }
        if (H + this.lift < 0) { // środek przeszedł przez taflę
          crossed = true; const at = this.pos.clone().setY(.2); this.side = this.side === 'toni' ? 'gold' : 'toni'; this.place(); // zawsze na drugą stronę od siebie: gdy gracz był pierwszy, Król ląduje u niego
          this.lift = -2 * H - this.lift; vy = Math.min(-vy, 16); this.flip = Math.PI - this.flip; this.krolRuch?.wynurza();
          fx.burst(at, { n: 80, color: [1.8, 1.5, .9], speed: 11, up: 7, gravity: 16, life: 1 }); fx.burst(at, { n: 40, color: this.form === 'P' ? [1.6, 1.8, 1.9] : [.6, 2.0, 2.2], speed: 7, up: 9, gravity: 14, life: .9 }); fx.ring(at, [1.4, 1.1, .6], 7, .7); fx.shake(.5); play('pekniecie');
          this.fled = false; this.exile = Math.min(this.exile ?? 0, 1); if (this.away) this.openWir(at.x, at.z); this.crossFx(at, 1.2); // wyszedł u gracza: nie ma dokąd skakać, a stary wir sam się zamknie
        }
      } else {
        this.flip = Math.max(0, this.flip - dt * 3.2);
        if (vy < 0 && this.lift <= 0) { this.lift = 0; this.flip = 0; this.go('garda', 12); this.krolRuch?.laduje(); this.settle(); play('stagger'); fx.shake(.3); fx.ring(this.pos.clone().setY(0), [1.8, 1.4, .6], 5, .4); break; }
      }
    }
    yield* this.pause(.6);
  }
  /** Bije przez taflę: staje w swoim świecie nad miejscem, gdzie gracz stoi w swoim, i wbija halabardę w dół, a ostrze wychodzi u gracza z posadzki. */
  *przebicie() {
    const { fx, player } = this.G;
    for (let n = 0; this.away && n < 3; n++) {
      const at = this.inside(player.pos.x, player.pos.z, 1.5), from = V(at.x - this.pos.x, 0, at.z - this.pos.z), d = from.length(), stand = at.clone().addScaledVector(from.normalize(), -Math.min(d, 2.2));
      this.go('czeka', 8);
      for (let t = 0; t < 1.6 && this.pos.distanceTo(stand) > .6 && this.away; t += yield) { this.moveTo(stand.x, stand.z, 11, this.dt); this.face(Math.atan2(at.x - this.pos.x, at.z - this.pos.z), this.dt, 9); }
      if (!this.away) return;
      const hit = this.inside(player.pos.x, player.pos.z, 1.5); this.mark(hit, { r: 2.3, dur: .95, color: [1.6, 1.2, .45] }); play('krysztal');
      this.go('dzgaUp', 9); this.krolRuch?.nadTafla(.6, 'przebicie'); for (let t = 0; t < .6; t += yield) this.face(Math.atan2(hit.x - this.pos.x, hit.z - this.pos.z), this.dt, 8);
      this.go('dzga', 30); this.krolRuch?.wTafle('przebicie', [.85]); yield* this.pause(.35);
      this.thrust(hit); yield* this.pause(.9 * this.rush); this.go('garda', 8); yield* this.pause((n % 3 === 2 ? 1.1 : .45) * this.rush);
    }
  }
  /** Ostrze z drugiej strony tafli wychodzi z posadzki w górę i znów się chowa. */
  thrust(at) {
    const { fx, player } = this.G;
    let s = (this.spikes ??= []).find((q) => !q.visible); // każde wbicie ma swoje ostrze: Cień pod taflą wystawia trzy naraz
    if (!s) { s = this.rigs.P.J.bron.clone(); s.traverse((o) => { if (o.isMesh) o.castShadow = false; }); this.G.scene.add(s); this.spikes.push(s); }
    s.visible = true; s.scale.setScalar(.69); s.quaternion.setFromUnitVectors(FRONT, V(0, 1, 0)); s.position.set(at.x, -9, at.z); s.userData.t = 0;
    fx.burst(at.clone().setY(.3), { n: 50, color: [1.8, 1.5, .9], speed: 9, up: 8, gravity: 16, life: .8 }); fx.ring(at, [1.4, 1.1, .6], 3, .4); fx.shake(.35); play('pekniecie');
    if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 2.3 && player.pos.y < 3.2) player.hurt(this.heavy(16), at, 14);
  }
  // ============================================================ faza II: Pęknięty
  /** Cios w gracza; odbity przerywa serię (Król odrzuca głowę, a ty masz chwilę na kontrę). */
  strike(dmg, from, poise = 26) { const r = this.G.player.hurt(dmg, from, poise); if (r === 'parry') { this.recoil = 1; this.parried = true; this.krolRuch?.odbity(); } return r; }
  /** Po ataku w zwarciu: chwila, w której można go bić; po odbitym ciosie dłuższa. */
  *opening(t = .5) {
    if (this.phase > 2 && !this.parried) { const p = this.prey.pos; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 7.5 && Math.random() < .4) return yield* this.odrzut(); } // faza III: kto stoi blisko w okienku, dostaje odrzut zamiast darmowych ciosów
    t = this.phase > 2 ? t * .85 : t + .1; this.go('czeka', 6); // w fazie III prawie nie odpuszcza
    yield* this.pause(this.parried ? Math.max(t, 1.2) : t, (dt) => this.face(this.toPlayer(), dt, 3)); this.parried = false; }

  /**
   * Zryw: krótkie przyczajenie i błyskawiczny przeskok do `to` ze złotymi powidokami i ślizgiem na końcu.
   * Przodem (pęd: nisko, glewia za plecami) albo bokiem (zwód: twarzą do gracza, przechył w stronę ruchu).
   */
  *zryw(to, { lateral = null, D = .17 } = {}) {
    const { fx } = this.G, from = this.pos.clone(), dir = V(to.x - from.x, 0, to.z - from.z), len = dir.length(); if (len < .8) return; dir.normalize();
    const a = Math.atan2(dir.x, dir.z), A = this.angle, side = dir.x * Math.cos(A) - dir.z * Math.sin(A), bok = lateral ?? Math.abs(side) > .55; // bokiem, gdy ruch idzie w poprzek tego, gdzie patrzy
    this.go(bok ? (side > 0 ? 'zwodL' : 'zwodP') : 'ped', 34); this.krolRuch?.zryw(from, dir.clone().multiplyScalar(len), D, bok); this.lockFeet = true; yield* this.pause(.07, (dt) => { if (!bok) this.face(a, dt, 18); }); // mikro-przyczajenie: widać, że zaraz skoczy
    play('dash'); fx.burst(from.clone().setY(.2), { n: 18, color: [2.2, 1.7, .7], speed: 6, up: 3, life: .4 }); fx.ring(from.clone().setY(0), [1.6, 1.2, .5], 2.6, .3); this.trailOn = D + .12;
    let imgs = 0;
    for (let t = 0; t < D;) { const dt = yield; t += dt; this.pass(); const k = Math.min(1, t / D); this.pos.copy(from).addScaledVector(dir, len * (1 - (1 - k) ** 3)); if (bok) this.face(this.toPlayer(), dt, 16); else this.face(a, dt, 30); if (k > imgs * .38 && imgs < 2) { this.afterImage(); imgs++; } }
    for (let t = 0; t < .1; t += yield) { this.pass(); this.pos.addScaledVector(dir, this.dt * 8 * (1 - t / .1)); this.spark(.7, this.dt, this.pos.clone().setY(.15), { n: 2, color: [2, 1.6, .7], speed: 3, up: 1.5, life: .3 }); } // ślizg
    this.go('garda', 14); this.settle(); yield* this.pause(.12); // staje w gardzie i dostawia nogi
  }
  /** Wszystko, co atak stawia na arenie jako efekt (znaczniki, fale, wypady odbić, woda). `clearAttacks` gasi całą tę listę, więc przerwany atak nic po sobie nie zostawia. */
  own(e) { this.owned = (this.owned ?? []).filter((q) => !q.dead && q.t < q.dur); this.owned.push(e); return e; }
  dropOwned() { for (const e of this.owned ?? []) if (e.obj.userData.sheet) e.obj.userData.fade = true; else e.dead = true; this.owned = []; } // płachta wody sama łagodnie gaśnie
  mark(p, o) { return this.own(this.G.fx.telegraph(p, o)); }
  /** Gracz uciekł przez taflę w środku pojedynku: atak znika razem ze śladami, a Król, gdy tylko gracz wyląduje, bije przez taflę. */
  breakDuel() {
    this.clearAttacks(); this.trailOn = 0; this.parried = false; this.dove = true; this.last = null; this.script = this.answer(); // dove: w treningu nie zaczyna od skoku w taflę
  }
  *answer() { this.go('garda', 8); while (this.away && this.G.player.dive) this.face(this.toPlayer(), yield, 6); this.next(); }
  /** W przelocie (zryw, wypad, ślizg) Król przechodzi przez gracza jak cięcie: nie odpycha go ciałem, o trafieniu decyduje tylko linia ostrza. */
  pass() { this.passUntil = this.G.time + .12; }
  /** Szybki ruch się skończył: stopy przestają trzymać pozę, a Król dostawia nogi do nowej postawy (jedna, zaraz po niej druga). */
  settle() {
    this.lockFeet = false; this.move.set(0, 0, 0); this.was.copy(this.pos);
    this.feet.forEach((f, i) => { f.from.copy(f.at); f.yaw0 = f.yaw; f.t = 0; f.dur = .15 + i * .09; f.len = 0; f.lift = .6; f.landed = false; });
  }
  /** Punkt na okręgu wokół gracza: `r` metrów od niego, przesunięty o `turn` radianów względem tego, gdzie Król jest teraz. */
  around(r, turn) { const P = this.prey.pos, b = Math.atan2(this.pos.x - P.x, this.pos.z - P.z) + turn; return this.inside(P.x + Math.sin(b) * r, P.z + Math.cos(b) * r, 3); }
  /** Dopadnięcie: dwa zrywy zygzakiem w stronę gracza zamiast marszu. */
  *dopad() { for (let i = 0; i < 2; i++) { const d = Math.hypot(this.prey.pos.x - this.pos.x, this.prey.pos.z - this.pos.z); if (d < 11) break; yield* this.zryw(this.around(Math.max(9, d - 9), (i % 2 ? -1 : 1) * (.35 + Math.random() * .25))); yield* this.pause(.05); } }

  /** Zwody: trzy zrywy zygzakiem wokół gracza, a z trzeciego od razu przelot przez niego z poziomym cięciem. */
  *zwody() {
    const { fx, player } = this.G, n = this.hot ? 4 : 3; this.parried = false; let s = Math.random() < .5 ? 1 : -1;
    for (let i = 0; i < n; i++) { yield* this.zryw(this.around(8 + Math.random() * 3, s * (.65 + Math.random() * .45)), { lateral: true, D: .15 }); s = -s; yield* this.pause(.04 + Math.random() * .08); }
    const P = this.prey.pos, from = this.pos.clone().setY(0), dir = V(P.x - from.x, 0, P.z - from.z); const d = dir.length() || 1; dir.divideScalar(d);
    const a = Math.atan2(dir.x, dir.z), len = Math.min(d + 7, this.edge(from, dir, 3)), W = 4.6;
    this.go('zamL', 30); this.krolRuch?.kosa(.36, a); this.mark(from, { w: W, len: len + 1, angle: a, dur: .36 }); play('draw');
    yield* this.pause(.36, (dt) => this.face(a + .8, dt, 20));
    this.go('zamP', 46); this.krolRuch?.tnie(from, dir, len, .2); this.lockFeet = true; this.trailOn = .5; play('dash'); play('slash'); fx.shake(.2); let hit = false, imgs = 0;
    for (let t = 0, D = .2; t < D;) {
      const dt = yield; t += dt; this.pass(); const k = Math.min(1, t / D); this.pos.copy(from).addScaledVector(dir, len * (1 - (1 - k) ** 2)); this.angle = a + .8 - 1.6 * k; if (k > imgs * .35 && imgs < 3) { this.afterImage(); imgs++; }
      const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
      if (!hit && along > -1 && along < len * k + 2.5 && off < W / 2 + .3 && player.pos.y < 3.6) { hit = !!this.strike(17, this.pos); if (hit) this.G.hitstop(.07); }
    }
    this.lightArc(this.pos, 7, 1.2, a - Math.PI, this.krolRuch?.on ? this.krolRuch.strona ?? 1 : 1, .25); this.crackGlow(from.clone().addScaledVector(dir, 2), this.pos.clone().setY(0));
    for (let t = 0; t < .22; t += yield) { this.pass(); this.pos.addScaledVector(dir, this.dt * 10 * (1 - t / .22)); this.spark(.7, this.dt, this.pos.clone().setY(.2), { n: 3, color: [2, 1.6, .7], speed: 4, up: 2, life: .35 }); }
    this.go('garda', 12); this.settle(); yield* this.opening(.5);
  }

  /** Błysk: przyczajenie z glewią przy biodrze, błysk na ostrzu i wypad przez pół areny ze złotymi powidokami; po wypadzie ślizg na wykroku. */
  *sztych() {
    const { fx, player } = this.G, n = this.hot ? 4 : 3; this.parried = false;
    for (let i = 0; i < n && !this.parried; i++) {
      if (i) yield* this.zryw(this.around(9 + Math.random() * 3, (Math.random() < .5 ? 1 : -1) * (.8 + Math.random() * .5)), { lateral: true, D: .15 }); // między wypadami zwód bokiem: następny wypad z innej strony
      const to = this.ahead(.3), dir = V(to.x - this.pos.x, 0, to.z - this.pos.z); if (dir.lengthSq() < 1) dir.set(Math.sin(this.angle), 0, Math.cos(this.angle)); dir.normalize();
      const a = Math.atan2(dir.x, dir.z), from = this.pos.clone().setY(0), len = clamp(this.edge(from, dir, 3), 5, 20), W = 3.2, wind = i ? .42 : .62; let glint = false;
      this.go('sztychW', 9); this.krolRuch?.przyczaj(wind, a, i === n - 1); this.mark(from, { w: W, len: len + 2.5, angle: a, dur: wind }); play('draw');
      yield* this.pause(wind, (dt, t) => { this.face(a, dt, 12); if (!glint && t > wind - .2) { glint = true; const p = this.tipPos(); fx.light(p, 0xffd890, 70, .22); fx.burst(p, { n: 16, color: [3, 2.4, 1.1], speed: 3, size: .4, life: .3 }); } });
      this.go('wypad', 48); this.krolRuch?.wypad(from, dir, len, .17); this.lockFeet = true; this.trailOn = .5; play('dash'); play('slash'); fx.shake(.15); let hit = false, imgs = 0;
      for (let t = 0, D = .17; t < D;) {
        const dt = yield; t += dt; this.pass(); const k = Math.min(1, t / D); if (k > imgs * .4 && imgs < 3) { this.afterImage(); imgs++; }
        this.pos.copy(from).addScaledVector(dir, len * (1 - (1 - k) ** 2)); this.face(a, dt, 25);
        const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
        if (!hit && along > -1 && along < len * k + 3 && off < W / 2 + .3 && player.pos.y < 3.6) { hit = !!this.strike(16, this.pos); if (hit) this.G.hitstop(.06); }
      }
      this.crackGlow(from.clone().addScaledVector(dir, 2), this.pos.clone().setY(0)); fx.ring(this.pos.clone().setY(0), [1.8, 1.4, .6], 4, .35);
      for (let t = 0; t < .24; t += yield) { this.pass(); this.pos.addScaledVector(dir, this.dt * 9 * (1 - t / .24)); this.spark(.6, this.dt, this.pos.clone().setY(.2), { n: 3, color: [2, 1.6, .7], speed: 4, up: 2, life: .35 }); } // ślizg na wykroku
      this.go('garda', 12); this.settle(); yield* this.pause(i < n - 1 ? .12 : .2);
    }
    yield* this.opening(.55);
  }

  /** Spadający wir: rozbieg, przysiad i skok wysoko nad gracza; w powietrzu wiruje z glewią jak bąk, a potem spada i uderza: krater i złota fala po posadzce. */
  *obrot() {
    const { fx, player } = this.G; this.parried = false;
    { const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); if (d > 12) yield* this.zryw(this.around(9, (Math.random() - .5) * .8)); }
    this.go('skok', 14); this.krolRuch?.spreza(.34, this.toPlayer()); play('draw'); yield* this.pause(.34, (dt) => this.face(this.toPlayer(), dt, 8));
    // pierwszy skok wysoki, potem odbija się od krateru jeszcze raz (w drugiej połowie życia dwa razy), niżej i szybciej, zawsze w gracza
    const jumps = this.hot ? 3 : 2;
    for (let j = 0; j < jumps && !this.parried; j++) {
      const first = !j, from = this.pos.clone(), R = first ? 7.5 : 6, H = first ? 9 : 6, D = first ? 1.1 : .8, aimTo = first ? .62 : .5; let at = this.inside(this.prey.pos.x, this.prey.pos.z, 4); const e = this.mark(at.clone(), { r: R, dur: D });
      play('glewia'); fx.burst(from.clone().setY(.2), { n: 30, color: [2, 1.6, .7], speed: 8, up: 4, life: .5 }); fx.ring(from.clone().setY(0), [1.6, 1.2, .5], 5, .4);
      this.go('krag', 30); this.krolRuch?.wir(D, j === 1); const a0 = this.angle; this.trailOn = D + .1; this.lockFeet = true;
      for (let t = 0; t < D;) {
        const dt = yield; t += dt; const k = Math.min(1, t / D);
        if (k < aimTo) { const p = this.inside(this.prey.pos.x, this.prey.pos.z, 4); at.lerp(p, 1 - Math.exp(-(first ? 4 : 6) * dt)); e.obj.position.set(at.x, e.obj.position.y, at.z); } // celuje, dopóki nie zacznie spadać
        this.lift = H * Math.sin(Math.PI * Math.min(1, k * 1.08)) ** .7 * (k < .92 ? 1 : 1 - (k - .92) / .08); this.pos.lerpVectors(from, at, k * k * (3 - 2 * k));
        this.angle = a0 + TAU * (first ? 3 : 2) * (1 - (1 - k) ** 1.5); this.want = POSE.P.krag; this.pose = 'krag'; this.snap = 30;
        this.spark(.7, this.dt, this.tipPos(), { n: 3, color: [2.6, 2, .9], speed: 5, life: .35 });
      }
      this.lift = 0; this.go('dzga', 45); this.krolRuch?.krater(j === 1); this.settle(); play('boom'); play('pekniecie'); fx.shake(first ? .8 : .55); fx.light(at.clone().setY(3), 0xffd890, first ? 320 : 220, .4); this.G.hitstop(.08);
      fx.ring(at.clone().setY(0), [2, 1.5, .6], R, .45); fx.burst(at.clone().setY(.4), { n: first ? 80 : 50, color: [2.6, 2, .8], speed: 14, up: 7, gravity: 14, life: .8 });
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + Math.random() * .4; this.crackGlow(at, at.clone().add(V(Math.sin(a) * R * .8, 0, Math.cos(a) * R * .8))); }
      if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < R && player.pos.y < 3.5) this.strike(first ? 18 : 12, at);
      this.ripple(at, first ? 15 : 18, 14); // każda fala do przeskoczenia; kolejne szybsze
      if (j < jumps - 1 && !this.parried) { this.go('skok', 22); this.krolRuch?.spreza(.24, this.toPlayer()); yield* this.pause(.24, (dt) => this.face(this.toPlayer(), dt, 10)); } // ugina się w kraterze i od razu się odbija
    }
    yield* this.pause(.5); this.go('garda', 8); yield* this.opening(.6);
  }

  /**
   * Korona odłamków: nad graczem wyrasta korona z wielkich szklanych ostrzy i sunie za nim; z niej leje się szkło tam, dokąd gracz biegnie.
   * Na koniec Król uderza drzewcem: korona spada wokół gracza i zaciska się do środka (przeskocz ją albo wyjdź poza nią), a potem pęka.
   */
  *odlamki() {
    const { fx, player } = this.G, N = this.hot ? 12 : 10, O = this.aura?.userData.orbit; this.parried = false;
    this.go('unosi', 7); this.krolRuch?.berlo(.8); play('charge');
    const geo = new THREE.OctahedronGeometry(1, 0).scale(.42, 2.1, .42), eg = new THREE.EdgesGeometry(geo);
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.3, 1.45), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const edge = new THREE.LineBasicMaterial({ color: new THREE.Color(2.8, 2.1, .8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const blade = () => { const b = new THREE.Group(); b.add(new THREE.Mesh(geo, glass), new THREE.LineSegments(eg, edge)); return b; };
    const crown = new THREE.Group(), band = new THREE.Mesh(new THREE.TorusGeometry(1, .025, 6, 120).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2, .8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    crown.add(band); const B = Array.from({ length: N }, (_, i) => { const b = blade(); crown.add(b); return { b, a: i / N * TAU, back: 0 }; });
    const S = this.crownS = { C: player.pos.clone().setY(0), R: 12, Y: 17, spin: 0, rate: .6, op: 0, follow: true, t: 0 };
    this.halo = fx.mesh(crown, 99, (k, dt) => {
      S.t += dt; if (S.follow) S.C.lerp(this.inside(player.pos.x, player.pos.z, 3), 1 - Math.exp(-1.6 * dt)); S.spin += S.rate * dt;
      glass.opacity = .55 * S.op; edge.opacity = S.op; band.material.opacity = .45 * S.op; band.position.set(S.C.x, S.Y + 1.4, S.C.z); band.scale.setScalar(S.R);
      B.forEach((q, i) => { const a = q.a + S.spin; q.b.visible = S.t > q.back; q.b.position.set(S.C.x + Math.sin(a) * S.R, S.Y + Math.sin(S.t * 3 + i) * .25, S.C.z + Math.cos(a) * S.R); q.b.lookAt(S.C.x, S.Y - 6, S.C.z); q.b.rotateX(Math.PI / 2); });
    });
    // korona rośnie nad graczem: odłamki krążące wokół Króla wzbijają się w górę, a nad graczem rozbłyska krąg
    for (let t = 0; t < .8; t += yield) { const k = Math.min(1, t / .7), e = k * k * (3 - 2 * k); S.op = e; S.Y = 17 - 6 * e; S.R = 12 - 3 * e; if (O) { O.position.y = e * 9; O.rotation.y += this.dt * 10; } this.face(this.toPlayer(), this.dt, 5); }
    if (O) { O.position.y = 0; } fx.light(S.C.clone().setY(11), 0xffd890, 160, .5); play('ready'); fx.ring(S.C.clone().setY(.1), [2.2, 1.7, .7], 9, .5);
    // deszcz: ostrze za ostrzem odrywa się od korony i spada tam, dokąd gracz biegnie
    const T = this.hot ? 3.0 : 2.5, gap = this.hot ? .17 : .21; let n = 0;
    for (let t = 0, next = 0; t < T;) {
      const dt = yield; t += dt; this.face(this.toPlayer(), dt, 5);
      if (t >= next) { next += gap; const q = B[(n * 3) % N]; n++; if (S.t < q.back) continue; q.back = S.t + .7;
        const v = player.vel, to = this.inside(player.pos.x + v.x * .42 + (Math.random() - .5) * 2.2, player.pos.z + v.z * .42 + (Math.random() - .5) * 2.2, 1.5);
        this.mark(to, { r: 1.9, dur: .5 }); this.dropBlade(q.b.position.clone(), to, blade(), glass, edge); }
    }
    // korona spada: Król uderza drzewcem, korona leci w dół wokół gracza i zaciska się do środka
    this.go('unosi', 10); this.krolRuch?.napina(.25); yield* this.pause(.25); this.go('wbija', 34); this.krolRuch?.straca(.5, 1.05); play('pekniecie'); fx.shake(.3); S.follow = false; S.rate = 2.5;
    const C = S.C.clone(), R0 = S.R; this.mark(C, { r: R0 + 1.2, inner: (R0 - 1.2) / (R0 + 1.2), dur: .5 });
    for (let t = 0; t < .5; t += yield) { const k = Math.min(1, t / .5); S.Y = 11 - 10.1 * k * k; }
    fx.shake(.55); play('boom'); this.G.hitstop(.06); fx.ring(C.clone().setY(.1), [2.4, 1.8, .7], R0, .4); this.lightWall(C, null, 6, R0);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; fx.burst(V(C.x + Math.sin(a) * R0, .4, C.z + Math.cos(a) * R0), { n: 4, color: [1.6, 1.8, 1.9], speed: 5, up: 6, gravity: 16, life: .5 }); }
    const dC = () => Math.hypot(player.pos.x - C.x, player.pos.z - C.z); let hit = Math.abs(dC() - R0) < 1.3 && player.pos.y < 2.2 && !!player.hurt(15, C, 12);
    const ring = { O: C, r: () => S.R, inward: true }; (this.ripples ??= []).push(ring); // bot testowy przeskakuje koronę jak falę
    for (let t = 0, D = 1.05; t < D;) {
      const dt = yield; t += dt; const k = Math.min(1, t / D); S.R = .6 + (R0 - .6) * (1 - k * k); S.rate = 2.5 + k * 9;
      if (!hit && dt && Math.abs(dC() - S.R) < .95 && player.pos.y < 1.1) hit = !!player.hurt(16, C, 14);
      for (let i = this.ile(.8, dt); i > 0; i--) { const a = Math.random() * TAU; fx.burst(V(C.x + Math.sin(a) * S.R, .3, C.z + Math.cos(a) * S.R), { n: 2, color: [2.4, 1.8, .7], speed: 3, up: 3, life: .35 }); }
    }
    this.ripples.splice(this.ripples.indexOf(ring), 1);
    this.halo.dead = true; this.halo = null; this.crownS = null; play('pekniecie'); play('boom'); fx.shake(.5); fx.light(C.clone().setY(2), 0xffe0a0, 260, .4); this.glassSpray(C, 40, 12); this.lightWall(C, null, 14, 1.2);
    fx.burst(C.clone().setY(1), { n: 80, color: [2.6, 2, .9], speed: 14, up: 6, gravity: 12, life: .8 });
    yield* this.pause(.3); this.go('garda', 8); yield* this.opening(.6);
  }
  /** Szklane ostrze odrywa się od korony i spada po prostej na posadzkę (0,5 s, coraz szybciej); trafia, kto stoi w miejscu upadku. */
  dropBlade(from, to, b, glass, edge) {
    const { fx, player } = this.G, g = new THREE.Group(); b.children.forEach((c) => { c.material = c.isMesh ? glass.clone() : edge.clone(); }); g.add(b); const dir = to.clone().sub(from);
    fx.burst(from, { n: 10, color: [3, 2.4, 1.1], speed: 3, size: .35, life: .25 });
    fx.mesh(g, .5, (k, dt) => { b.position.copy(from).addScaledVector(dir, k * k); b.lookAt(to); b.rotateX(Math.PI / 2); b.children[0].material.opacity = .7; if (k > .3) this.spark(1, dt, b.position, { n: 1, color: [1.6, 1.8, 1.9], speed: .4, size: .3, life: .2 }); });
    this.later(.5, () => {
      fx.burst(to.clone().setY(.3), { n: 22, color: [1.8, 1.9, 2], speed: 7, up: 5, gravity: 14, life: .5 }); fx.ring(to.clone().setY(.08), [2, 1.6, .7], 2.4, .3); play('pekniecie'); this.glassSpray(to, 6, 5);
      for (let i = 0; i < 3; i++) { const a = Math.random() * TAU; this.crackGlow(to, to.clone().add(V(Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2))); }
      if (Math.hypot(player.pos.x - to.x, player.pos.z - to.z) < 1.9 && player.pos.y < 3) player.hurt(11, to, 10);
    });
  }

  /**
   * Sala luster: wokół gracza wynurzają się z posadzki odbicia Króla (4, w drugiej połowie życia 6), przyczajone do wypadu.
   * Jedno po drugim przecinają gracza wypadami z różnych stron, a na koniec Król i dwa żywe odbicia tną naraz z trzech stron.
   */
  *echo() {
    const { fx, player } = this.G, n = this.hot ? 6 : 4; this.parried = false;
    this.go('wzywa', 9); this.krolRuch?.wezwij(); play('draw'); play('pekniecie'); yield* this.pause(.35, (dt) => this.face(this.toPlayer(), dt, 8)); // prostuje się i unosi dłoń: sala luster jest jego
    { const h = this.J.handL.getWorldPosition(V()); fx.light(h, 0xffd890, 60, .3); fx.burst(h, { n: 24, color: [3, 2.4, 1.1], speed: 5, size: .35, life: .4 }); }
    const P0 = this.prey.pos.clone().setY(0), base = Math.atan2(this.pos.x - P0.x, this.pos.z - P0.z), clones = [];
    for (let i = 0; i < n; i++) {
      const a = base + (i + .5) / n * TAU, at = this.inside(P0.x + Math.sin(a) * 10.5, P0.z + Math.cos(a) * 10.5, 3), g = this.ghostPosed('sztychW', .6); // odbicia stają do wypadu, on sam nie
      g.position.set(at.x, this.mesh.position.y - 12, at.z); g.rotation.set(this.mesh.rotation.x, Math.atan2(P0.x - at.x, P0.z - at.z), 0, 'YXZ'); this.G.scene.add(g); this.mirrors.push(g); this.krolRuch?.kopia(g, i);
      clones.push({ g, at, y0: g.userData.y }); fx.burst(at.clone().setY(.3), { n: 30, color: [2.4, 1.9, .9], speed: 7, up: 7, gravity: 14, life: .6 }); fx.ring(at.clone().setY(0), [1.8, 1.4, .6], 4, .4);
    }
    fx.light(P0.clone().setY(4), 0xffd890, 140, .4);
    for (let t = 0; t < .45; t += yield) { const k = Math.min(1, t / .4); for (const c of clones) c.g.position.y = c.y0 - 12 * (1 - k) ** 2; this.face(this.toPlayer(), this.dt, 6); }
    for (let i = 0; i < n; i++) { // wypady po kolei, każdy przez miejsce, w którym gracz stoi, gdy pojawia się linia
      const c = clones[i], P = this.prey.pos, from = c.g.position.clone().setY(0), dir = V(P.x - from.x, 0, P.z - from.z); if (dir.lengthSq() < 1) continue; dir.normalize();
      const a = Math.atan2(dir.x, dir.z), len = Math.min(23, this.edge(from, dir, 2)); if (!this.krolRuch?.kopiaRusza(c.g, a)) c.g.rotation.y = a;
      this.mark(from, { w: 3, len, angle: a, dur: .5 }); play('krysztal'); fx.burst(c.g.position.clone().setY(5), { n: 10, color: [3, 2.4, 1.1], speed: 3, size: .4, life: .3 });
      this.later(.5, () => this.cloneLunge(c.g, from, dir, len));
      this.go('wskaz', 26); this.krolRuch?.nakaz(); { const h = this.J.handL.getWorldPosition(V()); fx.burst(h, { n: 8, color: [3, 2.4, 1.1], speed: 3, size: .3, life: .25 }); } // nakaz dłonią: to odbicie rusza
      yield* this.pause(this.hot ? .24 : .3, (dt, t) => { this.face(this.toPlayer(), dt, 6); if (t > .13 && this.pose === 'wskaz') this.go('wzywa', 14); });
    }
    yield* this.pause(.65);
    // finał: Król i dwa żywe odbicia (lustrzane) z trzech stron gracza tną jednocześnie
    const P = this.prey.pos.clone(), aP = Math.atan2(this.pos.x - P.x, this.pos.z - P.z), aimK = Math.atan2(P.x - this.pos.x, P.z - this.pos.z), R = 12, HALF = .5, wind = 1.0, ends = [];
    this.go('zamL', 7); this.krolRuch?.trzy(wind, aimK); play('draw');
    for (const s of [-1, 1]) {
      const b = aP + s * TAU / 3, E = this.inside(P.x + Math.sin(b) * 9, P.z + Math.cos(b) * 9, 3), g = this.ghostOf(true); g.scale.x = -1; this.G.scene.add(g); this.mirrors.push(g); this.krolRuch?.zywa(g, s < 0 ? .09 : .15, wind - .12);
      ends.push({ g, E, aim: Math.atan2(P.x - E.x, P.z - E.z) }); this.mark(E.clone(), { r: R, arc: HALF, angle: ends.at(-1).aim, dur: wind }); fx.burst(E.clone().setY(.3), { n: 50, color: [2.6, 2, .9], speed: 9, up: 8, gravity: 14, life: .8 }); fx.ring(E, [1.8, 1.4, .6], 5, .5);
    }
    this.mark(this.pos.clone().setY(0), { r: R, arc: HALF, angle: aimK, dur: wind });
    const place = (q, lift) => { q.g.position.set(q.E.x, this.mesh.position.y - lift, q.E.z); q.g.rotation.set(this.mesh.rotation.x, q.aim - ((q.g.userData.kat ?? this.angle) - aimK), -this.mesh.rotation.z, 'YXZ'); };
    yield* this.pause(wind, (dt, t) => { this.face(aimK + .9, dt, 6); for (const q of ends) place(q, 12 * (1 - Math.min(1, t / .45)) ** 2); });
    this.go('zamP', 34); this.krolRuch?.scina(.36, aimK); this.trailOn = .55; play('slash'); play('glewia'); fx.shake(.35); this.lightArc(this.pos, R, HALF, aimK, -1, .36); for (const q of ends) this.lightArc(q.E, R, HALF, q.aim, 1, .36);
    const O = [[this.pos.clone(), aimK, HALF, -1], ...ends.map((q) => [q.E, q.aim, -HALF, 1])]; let hit = false, prev = O.map((o) => o[2]);
    for (let t = 0, D = .36; t < D;) {
      const dt = yield; t += dt; const k = Math.min(1, t / D), e = k * k * (3 - 2 * k); this.angle = aimK + .9 - 1.8 * e; for (const q of ends) place(q, 0);
      O.forEach(([o, aim, , dirS], j) => { const cur = dirS < 0 ? HALF - 2 * HALF * e : -HALF + 2 * HALF * e, /* Król tnie od swojej lewej, odbicia lustrzanie */ pa = wrap(Math.atan2(player.pos.x - o.x, player.pos.z - o.z) - aim);
        if (!hit && Math.hypot(player.pos.x - o.x, player.pos.z - o.z) < R && pa >= Math.min(prev[j], cur) - .05 && pa <= Math.max(prev[j], cur) + .05 && player.pos.y < 3.6) { hit = !!this.strike(15, o); if (hit) this.G.hitstop(.06); } prev[j] = cur; });
    }
    for (let t = 0; t < .5; t += yield) for (const q of ends) { place(q, t * 26); q.g.userData.mat.opacity = .55 * (1 - t / .5); }
    this.dropGhost(); this.go('garda', 8); yield* this.opening(.6);
  }
  /** Wypad odbicia: przelatuje przez linię w 0,18 s, rani po drodze i gaśnie na końcu. */
  cloneLunge(g, from, dir, len) {
    const { fx, player } = this.G, y = g.position.y; let hit = false; play('dash'); this.krolRuch?.kopiaWypad(g, .18);
    this.own(fx.mesh(new THREE.Object3D(), .5, (k, dt) => {
      const t = k * .5, q = Math.min(1, t / .18); g.position.copy(from).addScaledVector(dir, len * (1 - (1 - q) ** 2)).setY(y);
      if (q < 1) this.spark(.8, dt, g.position.clone().setY(4), { n: 3, color: [2.4, 1.9, .9], speed: 3, life: .3 });
      const dx = player.pos.x - from.x, dz = player.pos.z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x);
      if (!hit && dt && along > -1 && along < len * q + 2.5 && off < 1.8 && player.pos.y < 3.6) { hit = !!player.hurt(13, g.position.clone().setY(0), 14); if (hit) this.G.hitstop(.05); }
      g.userData.mat.opacity = t < .18 ? .6 : .6 * Math.max(0, 1 - (t - .18) / .3);
      if (k >= 1) { g.parent?.remove(g); const i = this.mirrors.indexOf(g); if (i >= 0) { this.mirrors.splice(i, 1); g.userData.mat.dispose(); } }
    }));
    this.later(.18, () => this.crackGlow(from.clone().addScaledVector(dir, 1.5), from.clone().addScaledVector(dir, len)));
  }

  /** Wyrok: wzlatuje nad gracza, wisi z glewią nad głową ostrzem w dół i spada, wbijając ją w posadzkę; od uderzenia biegną świecące rysy, a potem wyrywa glewię obrotem dookoła. */
  *pekniecie() {
    const { fx, player } = this.G; this.parried = false;
    this.go('skok', 12); this.krolRuch?.przysiega(.4, this.toPlayer()); play('charge'); yield* this.pause(.4, (dt) => this.face(this.toPlayer(), dt, 6));
    // wzlot nad gracza, zawiśnięcie z glewią nad głową ostrzem w dół (cel idzie za graczem), potem spada w 0,4 s tam, gdzie cel stanął
    const from = this.pos.clone(), R = 5.5, H = 13, UP = .5, HANG = this.hot ? .3 : .38, FALL = .4; let to = this.inside(this.prey.pos.x, this.prey.pos.z, 4);
    const e = this.mark(to.clone(), { r: R, dur: UP + HANG + FALL }), follow = (dt, rate) => { to.lerp(this.inside(this.prey.pos.x, this.prey.pos.z, 4), 1 - Math.exp(-rate * dt)); e.obj.position.set(to.x, e.obj.position.y, to.z); };
    this.go('nurek', 18); this.krolRuch?.wyrokLot(UP, HANG, FALL); this.lockFeet = true; play('glewia'); this.trailOn = UP + HANG + FALL; fx.burst(from.clone().setY(.2), { n: 30, color: [2, 1.6, .7], speed: 8, up: 4, life: .5 }); fx.ring(from.clone().setY(0), [1.6, 1.2, .5], 5, .4);
    const look = () => Math.atan2(this.prey.pos.x - this.pos.x, this.prey.pos.z - this.pos.z);
    for (let t = 0; t < UP;) { const dt = yield; t += dt; const k = Math.min(1, t / UP); follow(dt, 3); this.lift = H * (1 - (1 - k) ** 2); this.pos.lerpVectors(from, to, k * k * (3 - 2 * k)); this.face(look(), dt, 8); if (k > .5 && this.pose !== 'dzgaUp') this.go('dzgaUp', 20); }
    play('charge'); { const p = this.tipPos(); fx.light(p, 0xffe0a0, 120, .3); fx.burst(p, { n: 24, color: [3, 2.4, 1.1], speed: 4, size: .4, life: .35 }); }
    for (let t = 0; t < HANG;) { const dt = yield; t += dt; follow(dt, 5); this.pos.lerp(to, 1 - Math.exp(-10 * dt)); this.lift = H + Math.sin(t / HANG * Math.PI) * .6; this.face(look(), dt, 10); } // wisi nad graczem i sunie za nim
    const top = this.pos.clone(); this.go('dzga', 30); play('glewia'); e.obj.position.set(to.x, e.obj.position.y, to.z);
    for (let t = 0; t < FALL;) { const dt = yield; t += dt; const k = Math.min(1, t / FALL); this.lift = H * (1 - k * k); this.pos.lerpVectors(top, to, k); if (k > .3 && this.ile(.6, dt)) this.afterImage(); }
    this.lift = 0; this.go('dzga', 45); this.krolRuch?.wyrokWbity(); this.settle(); play('boom'); play('pekniecie'); play('stagger'); fx.shake(.95); fx.light(to.clone().setY(3), 0xffe0a0, 420, .5); this.G.hitstop(.1);
    fx.ring(to.clone().setY(0), [2.2, 1.6, .6], R + 1, .5); fx.burst(to.clone().setY(.5), { n: 100, color: [2.8, 2.1, .9], speed: 15, up: 9, gravity: 14, life: .9 });
    if (Math.hypot(player.pos.x - to.x, player.pos.z - to.z) < R && player.pos.y < 3.5) this.strike(20, to);
    const n = this.hot ? 7 : 6, base = this.toPlayer(); for (let i = 0; i < n; i++) this.crackRun(to, base + i / n * TAU, i % 3 === 0, i % 2 === 0);
    // wyrwanie: kto podbiegł bić wbitego Króla, dostaje obrót glewią dookoła (da się odbić albo odskoczyć)
    yield* this.pause(.3); const RW = 8.5; this.mark(this.pos.clone().setY(0), { r: RW, dur: .5 }); this.go('zamL', 10); this.krolRuch?.wydziera(.5, this.toPlayer()); play('draw');
    yield* this.pause(.5, (dt) => this.face(this.toPlayer() + .9, dt, 8));
    this.go('krag', 40); this.krolRuch?.odkos(.3); this.trailOn = .4; play('slash'); play('glewia'); fx.shake(.3); this.lightArc(this.pos, RW, Math.PI, this.angle, 1, .3);
    { const a0 = this.angle; for (let t = 0; t < .3;) { const dt = yield; t += dt; this.angle = a0 - TAU * Math.min(1, t / .3) ** .8; } }
    if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < RW + .3 && player.pos.y < 3.4) this.strike(14, this.pos);
    this.go('garda', 10); yield* this.opening(.6);
  }

  /** Fala po tafli: złoty krąg rośnie od środka aż za krawędź areny; trafia tego, kto stoi na posadzce, gdy przechodzi (przeskakuje się ją). */
  ripple(O, speed = 15, dmg = 14) {
    const { fx, player } = this.G, m = new THREE.Mesh(new THREE.RingGeometry(.965, 1, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, .7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(O.x, .12, O.z); let r = 1, hit = false; const end = ARENA_R * 2.2, wave = { O: O.clone(), r: () => r }; (this.ripples ??= []).push(wave); // bot testowy czyta, gdzie są fale
    this.own(fx.mesh(m, end / speed, (k, dt) => {
      r += speed * dt; if (k >= 1 && this.ripples.includes(wave)) this.ripples.splice(this.ripples.indexOf(wave), 1); m.scale.setScalar(r); m.material.opacity = clamp(2 - r / ARENA_R, 0, 1);
      const d = Math.hypot(player.pos.x - O.x, player.pos.z - O.z); if (!hit && dt && Math.abs(d - r) < .9 && player.pos.y < .75) hit = !!player.hurt(dmg, O, 10);
      for (let i = this.ile(.6, dt); i > 0; i--) { const a = Math.random() * TAU, at = V(O.x + Math.sin(a) * r, .2, O.z + Math.cos(a) * r); if (at.length() < ARENA_R + 2) fx.burst(at, { n: 3, color: [1.8, 1.5, .7], speed: 3, up: 3, gravity: 14, life: .4 }); }
    }));
  }

  dropGhost() { for (const g of this.mirrors ?? []) { g.parent?.remove(g); g.userData.mat.dispose(); } if (this.mirrors) this.mirrors.length = 0; }
  /** Kopia całej postaci w złotym świetle (bez ozdób: aura i odłamki to osobne obiekty). live: kopia co klatkę powtarza ruchy Króla. */
  ghostOf(live = false, opacity = .55, color = [1.5, 1.15, .5]) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }), g = this.mesh.clone(true);
    g.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } if (o.userData.pletwa) o.visible = false; }); /* płetwę ma tylko prawdziwy Król */ const forms = Object.keys(this.rigs); g.children.forEach((c, i) => { c.visible = forms[i] === (this.form === 'Z' ? 'P' : this.form); }); // kopia bieżącej postaci (w fazie I złota, jak w fazie II)
    if (live) { const src = [], dst = []; this.mesh.traverse((o) => src.push(o)); g.traverse((o) => dst.push(o)); g.userData.pairs = src.slice(1).map((o, i) => [o, dst[i + 1]]).filter(([o]) => !o.userData.pletwa); }
    if (!live) this.krolRuch?.cialo?.freeze(g); g.userData.mat = mat; return g;
  }
  /** Kopia w zadanej pozie, choć sam Król stoi inaczej: na chwilę ustawia szkielet w tej pozie, kopiuje go i wraca (g.userData.y: wysokość środka kopii). */
  ghostPosed(name, opacity, color) {
    if (this.krolRuch) this.krolRuch.mute = true; const Z = POSE[this.form][name] ?? POSE.P[name], now = {}, want = this.want, pose = this.pose, feet = this.feet.map((f) => [f.at.clone(), f.yaw]), a = this.angle, sn = Math.sin(a), cs = Math.cos(a);
    for (const k of KEYS) { now[k] = this.now[k]; if (Z[k]) this.now[k] = [...Z[k]]; } this.want = Z;
    this.feet.forEach((f, i) => { const g = i ? Z.fl : Z.fr; f.at.set(this.pos.x + (cs * g[0] + sn * g[2]) * this.S, 0, this.pos.z + (-sn * g[0] + cs * g[2]) * this.S); f.yaw = a + g[3]; });
    this.animate(0); const g = this.ghostOf(false, opacity, color); g.userData.y = this.mesh.position.y;
    for (const k of KEYS) this.now[k] = now[k]; this.want = want; this.pose = pose; this.feet.forEach((f, i) => { f.at.copy(feet[i][0]); f.yaw = feet[i][1]; }); if (this.krolRuch) this.krolRuch.mute = false; this.animate(0);
    return g;
  }
  /** Złoty powidok w miejscu, gdzie Król właśnie był (przy wypadach). */
  /** Powidok, który nic nie robi, blednie przy kamerze, na samym Królu i wtedy, gdy stoi między nim a graczem. */
  blednie(p) {
    const o = this.G.camera.position, m = this.pos, d = Math.hypot(p.x - o.x, p.z - o.z), X = m.x - o.x, Z = m.z - o.z, D = Math.hypot(X, Z) || 1, przed = D - ((p.x - o.x) * X + (p.z - o.z) * Z) / D, bok = Math.abs((p.x - o.x) * Z - (p.z - o.z) * X) / D, k = THREE.MathUtils.smoothstep(d, 6, 14), zas = clamp((przed + 1) / 3, 0, 1) * clamp((5 - bok) / 2.5, 0, 1);
    return k * (1 - .85 * zas) * lerp(.25, 1, clamp((Math.hypot(p.x - m.x, p.z - m.z) - 1.5) / 4, 0, 1));
  }
  afterImage() { const g = this.ghostOf(false, .5); g.position.copy(this.mesh.position); g.rotation.copy(this.mesh.rotation); g.userData.t = 0; g.userData.a = this.form === 'T' ? .14 : .32; /* Klatka jest większa: słabszy powidok, żeby nie zlewał się w biel */ (this.mesh.parent ?? this.G.scene).add(g); this.after.push(g); }
  /** Łuk światła za ostrzem przy szerokim cięciu: rośnie od początku do końca zamachu i gaśnie (zamiast wodnej płachty z fazy I). */
  lightArc(O, R, half, aim, side, D) {
    const g = new THREE.RingGeometry(R * .35, R, 96, 1).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uA: { value: 1 }, uMid: { value: aim }, uHalf: { value: half }, uSide: { value: side } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uK, uA, uMid, uHalf, uSide; varying vec2 vP;
        void main(){ float a = atan(vP.x, vP.y) - uMid; a = atan(sin(a), cos(a)); float f = (uSide * a + uHalf) / (2. * uHalf); if (f < 0. || f > uK) discard;
          float r = length(vP) / ${R.toFixed(2)}, edge = smoothstep(.55, .97, r) * (1. - smoothstep(.97, 1., r)), trail = smoothstep(uK - .45, uK, f);
          gl_FragColor = vec4(mix(vec3(1.2, .8, .25), vec3(2.6, 2.1, 1.1), edge) * (edge * .9 + .12) * trail * uA, 1.); }` });
    const o = new THREE.Mesh(g, m); o.position.set(O.x, 2.0, O.z); o.frustumCulled = false;
    this.G.fx.mesh(o, D + .45, (k) => { const t = k * (D + .45); m.uniforms.uK.value = Math.min(1, t / D); m.uniforms.uA.value = t < D ? 1 : Math.max(0, 1 - (t - D) / .45); });
  }

  /** Jedna rysa po tafli: biegnie odcinkami od `from`, skręca za graczem albo losowo, czasem się rozwidla; każdy odcinek wybucha po 0,55 s. */
  crackRun(from, a, homing, branch) {
    const { fx, player } = this.G, seg = 2.4, speed = 20, p = from.clone(); let t = 0;
    for (let i = 0; i < 14; i++) {
      if (homing) { const want = Math.atan2(player.pos.x - p.x, player.pos.z - p.z); a += clamp(wrap(want - a), -.35, .35); } else a += (Math.random() - .5) * .7;
      const q = p.clone().addScaledVector(V(Math.sin(a), 0, Math.cos(a)), seg); if (q.length() > ARENA_R - 1) break;
      const A = p.clone(), B = q.clone(); t += seg / speed;
      this.later(t, () => { this.mark(A, { w: 2.8, len: A.distanceTo(B) + .4, angle: Math.atan2(B.x - A.x, B.z - A.z), dur: .55 }); this.crackGlow(A, B); fx.burst(B.clone().setY(.2), { n: 4, color: [2, 1.5, .6], speed: 3, up: 2, life: .35 }); });
      this.later(t + .55, () => { const mid = A.clone().lerp(B, .5); fx.burst(mid.setY(.4), { n: 14, color: [2.4, 1.8, .7], speed: 4, up: 12, gravity: 18, life: .6, spread: .6 });
        const ab = B.clone().sub(A), w = clamp(V(player.pos.x - A.x, 0, player.pos.z - A.z).dot(ab) / ab.lengthSq(), 0, 1), c = A.clone().addScaledVector(ab, w);
        if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.5 && player.pos.y < 3) player.hurt(13, c, 10); });
      if (branch && i === 3 + Math.floor(Math.random() * 3)) this.later(t, () => this.crackRun(q, a + (Math.random() < .5 ? -.9 : .9), false, false));
      p.copy(q);
    }
  }

  /** Świecąca rysa w tafli między A i B: jaśnieje aż do wybuchu, potem gaśnie. */
  crackGlow(A, B) {
    const len = A.distanceTo(B), m = new THREE.Mesh(new THREE.PlaneGeometry(.38, len + .3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, .7), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(A).lerp(B, .5).setY(.09); m.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
    this.G.fx.mesh(m, .9, (k) => { const t = k * .9; m.material.opacity = t < .55 ? .3 + t * 1.2 : Math.max(0, 1 - (t - .55) * 3); m.scale.x = t < .55 ? 1 : 1 + (t - .55) * 6; });
  }
  /** Cień pod taflą: z drugiej strony Król idzie za graczem, a na jego posadzce widać ciemny cień; potem wybucha trzema ostrzami. */
  *cien() {
    const { fx, player } = this.G, sh = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uP: { value: this.krolRuch?.on ? 1 : 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 3.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uP; varying vec2 vP; void main(){ float r = length(vP), a = smoothstep(1., .35, r) * .75 * mix(1., smoothstep(.35, .85, r) * .88 + .12, uP);   // uP: środek prześwituje, więc widać pod taflą samego Króla
        float rim = smoothstep(.72, .9, r) * smoothstep(1., .92, r) * (.65 + .35 * sin(uT * 9. + atan(vP.y, vP.x) * 5.));   // świecąca obwódka: widać ją na ciemnej posadzce
        gl_FragColor = vec4(mix(vec3(.02, .015, .0), vec3(2.2, 1.6, .6), rim), max(a, rim)); }` }));
    const e = this.shade = fx.mesh(sh, 99, (k, dt) => { sh.material.uniforms.uT.value += dt; });
    this.go('garda', 8); const dur = this.hot ? 2.6 : 3.2;
    for (let t = 0; t < dur && this.away;) { const dt = yield; t += dt; const p = player.pos; this.moveTo(p.x, p.z, 10.5, dt); this.face(this.toPlayer(), dt, 6); sh.position.set(this.pos.x, .07, this.pos.z); this.spark(.25, this.dt, this.pos.clone().setY(.2), { n: 2, color: [1.8, 1.3, .5], speed: 2, up: 2, life: .5 }); }
    if (!this.away) { e.dead = true; return; }
    const at = this.pos.clone().setY(0); this.mark(at, { r: 4.4, dur: .6 }); play('krysztal'); this.go('dzgaUp', 10); this.krolRuch?.nadTafla(.6, 'cien'); yield* this.pause(.6); e.dead = true;
    this.go('dzga', 30); this.krolRuch?.wTafle('cien'); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + this.angle; this.thrust(at.clone().add(V(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9)), true); }
    if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 4.4 && player.pos.y < 3.2) player.hurt(18, at, 14);
    yield* this.pause(.9 * this.rush); this.go('garda', 8); yield* this.pause(.4 * this.rush);
  }

  /**
   * Pękająca tafla: Król z drugiej strony uderza glewią w taflę pod graczem i posadzka pęka jak szkło. Najpierw promienie pęknięć
   * biegną od miejsca uderzenia aż do krawędzi i strzelają ścianami światła, potem pękają kręgi wokół; w drugiej połowie życia jeszcze raz promienie, przesunięte.
   */
  *siatka() {
    const { fx, player } = this.G; this.go('dzgaUp', 8); this.krolRuch?.nadTafla(.55, 'siatka'); play('charge');
    yield* this.pause(.55, (dt) => this.face(this.toPlayer(), dt, 4));
    const O = this.inside(player.pos.x + (Math.random() - .5) * 3, player.pos.z + (Math.random() - .5) * 3, 3);
    this.go('dzga', 30); this.krolRuch?.wTafle('siatka', this.hot ? [.85, 2.25, 2.6] : [.85, 2.25]); play('pekniecie'); play('boom'); fx.shake(.45); fx.ring(O.clone().setY(.1), [2.2, 1.7, .7], 3.5, .4); fx.light(O.clone().setY(1), 0xffd890, 160, .3); this.glassSpray(O, 18, 7);
    const a0 = Math.random() * TAU, rays = this.hot ? 9 : 7;
    this.rays(O, a0, rays, .85); this.webRings(O, 1.45);
    if (this.hot) this.rays(O, a0 + Math.PI / rays, rays, 2.6);
    yield* this.pause((this.hot ? 3.5 : 2.6) * Math.max(.6, this.rush)); this.go('garda', 8); yield* this.pause(.5 * this.rush); // pod naciskiem następny atak zaczyna się, zanim ten wybrzmi
  }
  /** Promienie pęknięć od O: odcinki zygzakiem aż do krawędzi; pęknięcie rośnie od środka, a po `wind` wybucha ścianami światła, też od środka na zewnątrz. */
  rays(O, a0, n, wind) {
    const { fx, player } = this.G, segs = []; let hit = false;
    for (let i = 0; i < n; i++) { let a = a0 + i / n * TAU, p = O.clone(); for (let j = 0; j < 9; j++) { a += (Math.random() - .5) * .45; let q = p.clone().add(V(Math.sin(a) * 4, 0, Math.cos(a) * 4)); const end = q.length() > ARENA_R - .5; if (end) q.setLength(ARENA_R - .5); segs.push([p, q, j]); p = q; if (end) break; } }
    for (const [A, B, j] of segs) {
      this.later(j * .045, () => { this.mark(A, { w: 2.6, len: A.distanceTo(B) + .3, angle: Math.atan2(B.x - A.x, B.z - A.z), dur: wind - j * .045 + j * .05 }); this.crackGlow(A, B); });
      this.later(wind + j * .05, () => {
        this.lightWall(A, B, 4 + Math.random() * 2.5); this.glassSpray(A.clone().lerp(B, .5), 2, 6);
        const ab = B.clone().sub(A), w = clamp(V(player.pos.x - A.x, 0, player.pos.z - A.z).dot(ab) / ab.lengthSq(), 0, 1), c = A.clone().addScaledVector(ab, w);
        if (!hit && Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.45 && player.pos.y < 3.5) hit = !!player.hurt(14, c, 12);
      });
    }
    this.later(wind, () => { play('pekniecie'); fx.shake(.4); }); this.later(wind + .2, () => play('pekniecie'));
  }
  /** Kręgi pęknięć wokół O (co 6 m): jaśnieją i strzelają pierścieniem światła, od najbliższego. */
  webRings(O, at) {
    const { fx, player } = this.G;
    [6, 12, 18].forEach((R, i) => {
      if (O.length() - R > ARENA_R) return;
      this.later(at + i * .12, () => this.mark(O, { r: R + 1.3, inner: (R - 1.3) / (R + 1.3), dur: .8 }));
      this.later(at + .8 + i * .12, () => {
        this.lightWall(O, null, 5, R); play('pekniecie'); fx.shake(.25);
        for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, p = V(O.x + Math.sin(a) * R, .3, O.z + Math.cos(a) * R); if (p.length() < ARENA_R) fx.burst(p, { n: 3, color: [2.2, 1.7, .7], speed: 3, up: 9, gravity: 16, life: .45 }); }
        if (Math.abs(Math.hypot(player.pos.x - O.x, player.pos.z - O.z) - R) < 1.45 && player.pos.y < 3.5) player.hurt(13, O, 10);
      });
    });
  }
  /** Ściana światła z pęknięcia: pionowa wstęga nad odcinkiem A–B (albo, gdy ring, walec o tym promieniu wokół A); strzela w górę i gaśnie. */
  lightWall(A, B, h = 9, ring = 0) {
    const m = new THREE.Mesh(ring ? new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, .5, 0) : new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 }, uT: { value: Math.random() * 9 }, uE: { value: ring ? 0 : 1 }, uK: { value: ring > 3 ? .4 : ring ? 1 : .42 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uA, uT, uE, uK; varying vec2 vU; void main(){ float y = clamp(1. - vU.y, 0., 1.), side = mix(1., smoothstep(0., .12, vU.x) * smoothstep(1., .88, vU.x), uE); float f = y * y * (.65 + .35 * sin(vU.x * 70. + uT * 25.)) * side; gl_FragColor = vec4(mix(vec3(1.3, .8, .25), vec3(2.8, 2.3, 1.3), y * y) * f * uA * uK, 1.); }' }));
    if (ring) { m.position.set(A.x, .05, A.z); } else { m.position.copy(A).lerp(B, .5).setY(.05); m.rotation.y = -Math.atan2(B.z - A.z, B.x - A.x); }
    const len = ring ? 1 : A.distanceTo(B) + .3; m.frustumCulled = false;
    this.G.fx.mesh(m, .75, (k, dt) => { const g = Math.min(1, k * 7); if (ring) m.scale.set(ring, h * (.25 + .75 * g), ring); else m.scale.set(len, h * (.25 + .75 * g), 1); m.material.uniforms.uA.value = (1 - k) ** 1.6; m.material.uniforms.uT.value += dt; });
  }

  /** Wir po skoku Króla: wskoczenie w niego przenosi gracza na drugą stronę tafli. */
  openWir(x, z) {
    if (!this.wir) { this.wir = whirl(); this.G.scene.add(this.wir); }
    this.wir.position.set(x, .09, z); this.wir.visible = true; this.wir.scale.setScalar(.01); this.wir.userData.open = 0;
  }
  updateWir(dt) {
    for (const s of this.spikes ?? []) if (s.visible) { const t = s.userData.t += dt; s.position.y = t < .12 ? lerp(-9, -1.4, t / .12) : t < .7 ? -1.4 : lerp(-1.4, -9, Math.min(1, (t - .7) / .4)); if (t > 1.1) s.visible = false; }
    const w = this.wir; if (!w?.visible) return; if (this.phase > 2) { w.visible = false; return; } const { player, fx } = this.G, shut = !this.away && !player.dive; // znów po tej samej stronie: wir się zamyka, ale nigdy pod magiem, który już w niego skoczył
    w.userData.open = clamp(w.userData.open + dt * (shut ? -1.4 : 2), 0, 1); w.scale.setScalar(w.userData.open * w.userData.open * (3 - 2 * w.userData.open)); w.material.uniforms.uT.value = this.G.time; w.rotation.y -= dt * (shut ? 1.5 + 7 * (1 - w.userData.open) : 1.5); // zamykając się, wiruje coraz szybciej i ściąga do środka
    if (shut) { if (w.userData.open <= 0) { w.visible = false; const c = w.position.clone(); fx.ring(c, [1.4, 1.1, .6], 2.2, .35); fx.burst(c.setY(.2), { n: 14, color: [1.8, 1.5, .9], speed: 3, up: 5, gravity: 14, size: .25, life: .5 }); } return; }
    if (!player.dive && player.hp > 0 && !player.grounded && player.leap && player.vel.y > 4 && Math.hypot(player.pos.x - w.position.x, player.pos.z - w.position.z) < 2.8) {
      player.vel.set((w.position.x - player.pos.x) * 1.6, Math.max(player.vel.y, 10), (w.position.z - player.pos.z) * 1.6); play('glewia');
      player.dive = { t: 0, flip: 0, crossed: false, onCross: () => this.cross() };
    }
  }
  /** Gracz przechodzi przez taflę: jego świat zamienia się z tym w odbiciu i Król znów jest obok niego. */
  cross() {
    const { fx, hud, player } = this.G, T = this.G.world.tafla, at = player.pos.clone().setY(.3); T.swap(this.G, T.here === 'toni' ? 'gold' : 'toni'); this.place(); if (this.wir) this.wir.visible = false;
    T.flash(); fx.burst(at, { n: 90, color: [1.8, 1.5, .9], speed: 11, up: 9, gravity: 16, life: 1 }); fx.ring(at, [1.4, 1.1, .6], 9, .8); play('pekniecie'); play('glewia');
    hud.attack(T.here === 'gold' ? 'Sala sprzed zatonięcia' : 'Z powrotem w toni', 2.4, true); this.idle = Math.max(this.idle, .8);
    const quick = this.hopT > 0; this.hopT = EXILE.hop; if (this.away) this.fled = true;
    if (this.ambush?.e) { this.ambush = null; player.iframes = 0; this.thrust(player.pos.clone().setY(0)); } // zanurkował ze znacznika: ostrze trafia go w samej tafli
    if (this.away && !this.stunned && (this.last in DUEL || this.last === 'dopad')) this.breakDuel();
    if (quick && !this.stunned) { this.ambush = { t: 0, e: null }; this.exile = (this.exile ?? 0) + 2; }
  }
  /** Im dłużej gracz siedzi po drugiej stronie tafli, tym krótsze przerwy Króla (1 = zwykłe). */
  get rush() { return this.away ? 1 - .65 * clamp(((this.exile ?? 0) - EXILE.rush) / 4.5, 0, 1) : 1; }
  /**
   * Nacisk na gracza po drugiej stronie tafli. Najpierw zwykłe ataki, potem gęstsze, potem pchnięcia spod posadzki w ich tle,
   * a na koniec sala pęka od brzegów aż do wiru, którym można wrócić. Po powrocie nacisk opada powoli. Gdy to Król zanurkował, narasta wolniej i od początku.
   */
  updateExile(dt) {
    const { player } = this.G, T = this.G.world.tafla;
    if (this.phase !== 2 || !T?.on || this.last === 'transition' || this.hp <= 0 || player.hp <= 0) { this.exile = this.hopT = 0; this.dropEvict(); this.dropAmbush(); return; }
    this.hopT = Math.max(0, (this.hopT ?? 0) - dt); this.exile ??= 0; this.updateAmbush(dt);
    if (!this.away) { this.exile = Math.max(0, this.exile - dt * .7); this.dropEvict(); return; }
    if (player.dive) return;
    this.exile = Math.min(EXILE.max, this.exile + dt * (this.fled ? 1 : EXILE.slow)); const p = player.pos;
    if (!this.wir?.visible) { const d = Math.hypot(p.x, p.z), k = d > .1 ? 7 / d : 0; this.openWir(p.x - p.x * k, k ? p.z - p.z * k : 7); } // droga powrotna jest zawsze otwarta
    if (this.exile > EXILE.stabs && (this.stabT = (this.stabT ?? 0) - dt) <= 0) {
      this.stabT = lerp(2.6, 1.3, clamp((this.exile - EXILE.stabs) / 4, 0, 1)); const at = this.ahead(.4);
      this.mark(at, { r: 2.3, dur: .95, color: [1.6, 1.2, .45] }); play('krysztal'); this.later(.95, () => this.thrust(at));
    }
    if (this.exile > EXILE.evict) this.stepEvict(dt);
  }
  stepEvict(dt) {
    const { fx, player, hud } = this.G, C = this.wir.position;
    if (!this.evict) { // kto wraca tu, zanim nacisk opadł, zastaje salę pękniętą tak daleko, jak ją zostawił
      this.evict = { C: V(C.x, 0, C.z), R: 99, i: clamp(Math.floor((this.exile - EXILE.evict) / EXILE.gap), 0, EXILE.rings.length - 2), b: ARENA_R + Math.hypot(C.x, C.z), t: 0, burn: 0, all: [] }; hud.attack('Sala pęka od brzegów: wracaj przez wir!', 3, true);
    }
    const E = this.evict, r = EXILE.rings;
    if ((E.t -= dt) <= 0 && E.i < r.length) {
      const a = r[E.i], b = E.b, e = this.mark(E.C, { r: b, inner: a / b, dur: EXILE.warn, color: [1.6, 1.2, .45] }); E.i++; E.b = a; E.t = EXILE.gap; play('carve'); E.all.push(e);
      this.later(EXILE.warn, () => { if (this.evict !== E) return; E.R = a || -1; if (a) this.lightWall(E.C, null, 4, a); play('pekniecie'); fx.shake(.3); E.all.push(this.crackRing(E.C, a, b)); });
    }
    if ((E.burn -= dt) <= 0 && player.iframes <= 0 && player.pos.y < .5 && Math.hypot(player.pos.x - E.C.x, player.pos.z - E.C.z) > E.R) { E.burn = .5; player.burn(5); }
  }
  /** Popękana posadzka między promieniami a i b wokół C (te same złote pęknięcia co po rozbiciu tafli): póki świeci, rani. */
  crackRing(C, a, b) {
    const segs = [], n = Math.round(10 + a * .7), seg = (A, B, w) => { if (A.length() < ARENA_R && B.length() < ARENA_R) segs.push([A, B, w]); }, at = (q, r) => V(C.x + Math.sin(q) * r, 0, C.z + Math.cos(q) * r);
    for (let i = 0; i < n; i++) { let q = i / n * TAU + Math.random() * .2, A = at(q, a); for (let R = a; R < b;) { R = Math.min(b, R + 2.4); q += (Math.random() - .5) * 3 / R; const B = at(q, R); seg(A, B, .3); A = B; } }
    for (let R = a; R < b; R += 3) { const k = Math.round(R * 1.6); let A = at(0, R); const first = A; for (let i = 1; i <= k; i++) { const B = i < k ? at(i / k * TAU, R + (R > a ? Math.random() - .5 : 0)) : first; if (R === a || Math.random() > .3) seg(A, B, .24); A = B; } }
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, .55), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, segs.length), o = new THREE.Object3D();
    segs.forEach(([A, B, w], i) => { o.position.copy(A).lerp(B, .5).setY(.08); o.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); o.scale.set(w, 1, A.distanceTo(B) + .2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false;
    let t = 0; return this.own(this.G.fx.mesh(m, 99, (k, dt) => { t += dt || 0; mat.opacity = Math.min(1, t * 5) * (.75 + .2 * Math.sin(t * 5)); }));
  }
  /** Gracz wrócił: posadzka się zrasta. */
  dropEvict() {
    const E = this.evict; if (!E) return; this.evict = null;
    for (const e of E.all) { const m = e.obj.material; if (!m.isMeshBasicMaterial) { e.dead = true; continue; } e.step = (k, dt) => { m.opacity -= dt * 2; if (m.opacity <= 0) e.dead = true; }; }
  }
  /**
   * Zasadzka: kto przeskakuje przez taflę raz za razem, pod tym czeka ostrze. Znacznik idzie za nim, staje i ostrze wychodzi z posadzki.
   * Trzeba z niego zejść; nurek ze znacznika kończy się trafieniem w samej tafli (cross), więc samym skakaniem nie da się uciec.
   */
  updateAmbush(dt) {
    const a = this.ambush, p = this.G.player; if (!a) return;
    if (p.dive) { if (a.e) { a.e.t = a.t; a.e.obj.position.set(p.pos.x, a.e.obj.position.y, p.pos.z); } return; }
    if (!a.e) { a.e = this.mark(p.pos.clone().setY(0), { r: 2.3, dur: 1.15, color: [1.6, 1.2, .45] }); play('krysztal'); this.G.hud.attack('Ostrze czeka pod taflą: zejdź ze znacznika, nie nurkuj!', 1.8); }
    a.t += dt; if (a.t < .7) { const at = this.inside(p.pos.x, p.pos.z, 1); a.e.obj.position.set(at.x, a.e.obj.position.y, at.z); }
    if (a.t >= 1.15) { this.ambush = null; a.e.dead = true; this.thrust(a.e.obj.position.clone().setY(0)); }
  }
  dropAmbush() { if (this.ambush?.e) this.ambush.e.dead = true; this.ambush = null; }
  /**
   * O ile (w radianach, do tyłu) peleryna musi się odchylić, żeby żaden punkt nóg nie wszedł za jej wewnętrzną powierzchnię.
   * Punkty nóg (biodro, kolano, kostka, pięta i środki kości) idą do układu peleryny; jej kształt to najbardziej wysunięty kąt w każdym pasie.
   */
  capeNeed(form, key = 'cape') {
    const { J } = this.rigs[form], shape = this.rigs[form].shape[key], T = J.torso, inv = T.matrix.clone().invert(), at = J[key].position, pts = []; let need = -9;
    for (const s of 'RL') { const h = J[`thigh${s}`].position, k = J[`shin${s}`].position, f = J[`foot${s}`]; f.updateMatrix(); pts.push(h, k, f.position, h.clone().lerp(k, .5), k.clone().lerp(f.position, .5), V(0, 0, -1.3).applyMatrix4(f.matrix)); }
    for (const p of pts) {
      const q = p.clone().applyMatrix4(inv).sub(at); if (q.y > (key === 'tail' ? .3 : -.5)) continue;
      const rho = Math.hypot(q.y, q.z), psi = shape.at(q.x, rho); if (psi === null) continue;
      need = Math.max(need, Math.atan2(-q.z, -q.y) - psi + CAPE_GAP / rho);
    }
    return need;
  }
  /** Części postaci, które rzucają cień (tusz i oczy nie). */
  shadows(f) { return (this.rigs[f].casters ??= (() => { const l = []; this.rigs[f].rig.traverse((o) => { if (o.isMesh && o.castShadow) l.push(o); }); return l; })()); }
  /**
   * Płynna przemiana w inną postać: woda wspina się po nim od stóp do korony. Nad jej linią zostaje stara postać, pod nią jest już nowa,
   * a przecięta zbroja jest od środka pełna świecącej wody. Obie postacie przez ten czas ruszają się razem, a wzrost i poza płyną.
   */
  morphTo(form, dur = 2.6) {
    if (form === this.form && !this.morph) return; const from = this.morph ? this.morph.from : this.form; if (from === form) { this.setForm(form); return; }
    this.morph = { from, to: form, k: 0, dur, s0: this.S }; this.form = form; this.J = this.rigs[form].J; this.rigs[form].rig.visible = this.rigs[from].rig.visible = true;
    for (const k in this.J) delete this.J[k].userData.dir; for (const f of this.feet) f.free = true; this.go(this.pose ?? 'czeka', 4);
    this.cut[from].uCutS.value = 1; this.cut[form].uCutS.value = -1; for (const f of [from, form]) this.cut[f].uCutOn.value = 1;
    this.stepMorph(0);
  }
  stepMorph(dt) {
    const M = this.morph; if (!M) return; M.k = Math.min(1, M.k + dt / M.dur); const e = M.k * M.k * (3 - 2 * M.k), top = Math.max(...[M.from, M.to].flatMap((f) => [this.rigs[f].J.head.getWorldPosition(V()).y + 2.4, this.rigs[f].J.bron.localToWorld(V(0, 0, 6.5)).y + .5])); // korona z koralu sięga wyżej niż głowa
    const c = this.mesh.position.y, lo = M.track ? c - 6.5 : this.pos.y - .5, hi = M.track ? c + 6.5 : top; // w locie granica idzie przez ciało, od strony tafli (dołu)
    this.S = THREE.MathUtils.lerp(M.s0, SCALE[M.to], e); const y = lo + (hi - lo) * e; for (const f of [M.from, M.to]) this.cut[f].uCutY.value = y;
    for (const o of this.shadows(M.from)) o.castShadow = M.k < .5; for (const o of this.shadows(M.to)) o.castShadow = M.k >= .5;
    if (dt && Math.random() < dt * 40 && M.k < .97) { const a = Math.random() * TAU, r = 1 + Math.random() * 1.4; this.G.fx.burst(V(this.pos.x + Math.sin(a) * r, y, this.pos.z + Math.cos(a) * r), { n: 2, color: [.55, 2.0, 2.2], speed: 2.5, up: 2, size: .3, gravity: 9, life: .6 }); }
    if (dt && M.from === 'Z' && Math.random() < dt * 24 && M.k < .97) { const a = Math.random() * TAU; this.G.fx.burst(V(this.pos.x + Math.sin(a) * 1.6, y + .3, this.pos.z + Math.cos(a) * 1.6), { n: 2, color: [.9, .45, .2], speed: 3, up: 1, size: .25, gravity: 14, life: .7 }); } // rdza spływa z wodą
    if (M.k >= 1) this.setForm(M.to, true);
  }
  /** Smuga za ostrzem znika od razu: po zmianie bossa nikt już jej nie wygasi. */
  dropTrail() { this.trailOn = 0; this.trail?.update(false, null, null, 9); }
  /** Przy zmianie bossa znika wszystko, co Król zostawił w scenie: łańcuchy, wir, ostrze spod tafli, aura, rafa, fala. */
  hide(on = true) {
    this.mesh.visible = !on; if (!on) return;
    this.dropTrail(); this.stow(); for (const o of [this.hang, this.links, this.links2, this.wir, ...(this.spikes ?? []), this.aura, this.tideWall]) if (o) o.visible = false;
    for (const c of this.reefs ?? []) this.G.scene.remove(c.m); if (this.reefs) this.reefs.length = 0; if (this.coral) this.coral.length = 0;
    this.side = 'toni'; this.place(); this.dropScars(); this.dropThrone(); this.G.world.setDark(0, true);
  }
  regrow() {} shed() {} tryEvade() {} volley() {} readDash() {} updateStolen() {} watch() {} press() {}
  /**
   * Cięcie Ciszy na Królu: rogów do ucięcia nie ma (tę metodę Malgora dziedziczył i gra padała). Linia cięcia przecina za to,
   * co widać na arenie: wyrzucony łańcuch pęka i atak się urywa, a koral, przez który przeszła, rozsypuje się. Obrażenia liczy czar.
   */
  sever(plane, inside) {
    const { fx, hud } = this.G; let cut = 0;
    if (this.thrown && this.links.visible && [.25, .5, .75].some((k) => inside(this.chainFrom().lerp(this.thrown.position, k)))) {
      const at = this.chainFrom().lerp(this.thrown.position, .5); fx.burst(at, { n: 50, color: [1.6, 1.3, .9], speed: 10, up: 4, gravity: 16, life: .7 }); play('snap');
      hud.number(at.clone().setY(at.y + 2), 'Łańcuch pęka!', '#ffd24a', true); this.clearAttacks(); this.last = 'rest'; this.script = this.rest(); this.addPoise(60);
    }
    for (const c of this.coral) if (c.r && [1, 3.5, 6].some((y) => inside(V(c.x, y, c.z)))) { fx.burst(V(c.x, 3, c.z), { n: 40, color: [2.2, .9, .7], speed: 11, up: 5, gravity: 14, life: .7 }); c.r = 0; this.drop(c); cut++; }
    if (cut) play('pekniecie');
    return 0;
  }

  reset() {
    this.clearAttacks(); this.dropTrail(); // także jego własne: fala, łańcuch, ręce, koral
    Object.assign(this, { maxHp: 10500, phase: 1, poise: 0, maxPoise: 400, poiseT: 0, toughT: 0, stunned: false, invuln: false, stolen: null, castCd: 99, stealCd: 99, harassT: 1e9, duet: null, cueT: 0, feints: 0, lesson: null, evadeCd: 0, guardCd: 99, readCd: 0, rage: 0, angle: 0, mouth: 0, mouthTo: 0, flash: 0, spread: 0, spreadTo: 0, recoil: 0, script: null, last: null, prev: null, bag: [], combo: 3, idle: .6, hover: 5.2, hoverTo: 5.2, air: 0, spin: 0 });
    this.hp = this.maxHp; this.radius = 2.6; this.evade = null; this.roam = { x: 0, z: 0 }; this.pos.set(0, 0, -12); this.tilt.set(0, 0, 0); this.forgetHabits();
    this.G.hud.lesson(''); this.G.hud.attack(''); this.G.world.setMood(0);
    this.dropThrone?.(); this.giant = 1; if (this.audDone) this.G.world.setDark(0, true); this.audDone = false; this.dropScars(); this.since = 2; this.done = new Set(); this.exile = this.hopT = 0; this.fled = false; if (this.form !== 'Z' || this.morph) this.setForm('Z'); if (this.aura) { this.aura.userData.U.uA.value = 0; this.aura.visible = false; } this.G.world.tafla?.close(this.G); if (this.G.world.sala?.broken) { this.G.world.sala.shatter(false); this.G.world.look('sala'); } this.side = 'toni'; this.dove = false; this.lift = this.flip = 0; this.place(); if (this.wir) this.wir.visible = false; for (const q of this.spikes ?? []) q.visible = false; this.go('czeka', 20); for (const c of this.reefs) this.G.scene.remove(c.m); this.coral.length = this.reefs.length = 0; this.animate(0);
  }
  clearAttacks() { super.clearAttacks(); this.dropOwned(); this.evict = this.ambush = null; this.endAudience(); if (this.lockFeet) this.settle?.(); this.dropGhost?.(); if (this.halo) { this.halo.dead = true; this.halo = null; } this.crownS = null; if (this.ripples) this.ripples.length = 0; if (this.aura) { this.aura.userData.orbit.position.y = 0; this.aura.userData.orbit.scale.setScalar(1); } this.lift = this.flip = 0; if (this.shade) { this.shade.dead = true; this.shade = null; } if (this.aura) this.aura.userData.orbit.visible = true; this.stow?.(); if (this.tideWall) this.tideWall.visible = false; this.tide = this.rope = null; for (const q of this.posts ?? []) if (q.e) q.e.dead = true; if (this.posts) this.posts.length = 0; this.court = 0; if (this.jobs) this.jobs.length = 0; for (const c of this.coral ?? []) this.drop(c); this.dropPlates?.(); this.go?.('czeka'); }

  go(name, snap = 10) { this.pose = name; this.want = POSE[this.form][name] ?? POSE[this.form].czeka; this.snap = snap; }
  /** Gdzie jest koniec ostrza (glewii albo halabardy). */
  tipPos() { return this.J.bron.localToWorld(V(0, this.form === 'P' ? 1.0 : 1.5, this.form === 'P' ? 13.0 : 11.0)); }
  face(a, dt, rate = 6) { this.angle += wrap(a - this.angle) * (1 - Math.exp(-rate * dt)); }
  inside(x, z, m = 4) { return V(x, 0, z).clampLength(0, ARENA_R - m); }


  update(dt) {
    this.dt = dt; this.updateReef(dt);
    if (this.form !== 'P' && this.mesh.visible && Math.random() < dt * .35) play('drip');
    if (this.form !== 'P' && this.mesh.visible && Math.random() < dt * 9) { // z zatopionej zbroi cały czas kapie woda
      const c = this.center, a = Math.random() * TAU; this.G.fx.burst(V(c.x + Math.sin(a) * 1.2, c.y + (Math.random() - .3) * 3, c.z + Math.cos(a) * 1.2), { n: 1, color: [.5, 1.3, 1.4], speed: .3, size: .22, gravity: 16, life: .7 }); } this.updateCourt(dt); for (const j of [...(this.jobs ?? [])]) if ((j.t -= dt) <= 0) { this.jobs.splice(this.jobs.indexOf(j), 1); if (this.hp > 0) j.fn(); }
    const form = this.phase > 2 ? 'T' : this.phase > 1 ? 'P' : 'Z'; if (form !== this.form && this.last !== 'transition' && this.hp > 0) this.morphTo(form, 1.4);
    if (this.phase > 2 && this.last !== 'transition' && this.hp > 0) this.breakHall();
    if (this.phase === 2 && this.last !== 'transition' && this.G.world.tafla && !this.G.world.tafla.on) this.G.world.tafla.open(this.pos.x, this.pos.z, 120); // np. trening od razu w fazie II
    if (this.lent && !this.script && !this.G.player.dive && this.hp > 0) this.giveBack(); this.oneWorld(); this.updateWir(dt); this.updateExile(dt); this.updateAura(dt); this.updateScars(dt);
    if (this.phase > 2 && !this.audDone && this.form === 'T' && this.hp > 0 && this.hp <= this.maxHp * AUD && this.ready && this.last !== 'transition' && !this.morph) {
      if (this.stunned) { this.stunned = false; this.poise = 0; this.maxPoise *= 1.25; this.toughT = 12; } // ogłuszony wstaje od razu: ciosy i tak by już nic nie zabrały
      this.clearAttacks(); this.dropPlates(); this.last = this.prev = 'audiencja'; this.script = this.audiencja();
    }
    if (this.phase > 2) { const p = this.prey.pos; this.far = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 15 ? (this.far ?? 0) + dt : Math.max(0, (this.far ?? 0) - dt * 2); }
    if (!this.script && this.hp > 0 && !this.stunned) { // między atakami idzie ciężko w stronę gracza zamiast krążyć
      const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); this.roam = { x: this.pos.x, z: this.pos.z };
      if (d > 8) this.moveTo(p.x, p.z, this.form === 'Z' ? 3.6 : 7, dt);
    }
    super.update(dt);
  }

  /**
   * Aura Szermierza (faza II): pod stopami tafla drga kręgami jak woda po kropli, a wokół niego krople spadają w górę, jak w odbiciu.
   * W biegu każdy krok rozpryskuje taflę. W zatopionej postaci aury nie ma, przy przemianie narasta razem z linią wody.
   */
  /** Rysy Pękniętego: im mniej życia w fazie II, tym więcej ich świeci; każda nowa zapala się z trzaskiem. Pulsują jak oddech. */
  updateCracks() {
    if (!this.rysy) return;
    const lo = this.limits[2] ?? 0, hi = this.limits[1] ?? 1, f = this.phase >= 2 ? clamp((this.hp / this.maxHp - lo) / Math.max(.01, hi - lo), 0, 1) : 1;
    const stage = this.phase < 2 ? 1 : this.phase > 2 ? 3 : f > .66 ? 1 : f > .33 ? 2 : 3; // w fazie III świecą wszystkie
    if (this.phase >= 2 && stage > (this.stage ?? 1) && this.form === 'P') { const { fx } = this.G; fx.burst(this.center, { n: 60, color: [2.4, 1.7, .6], speed: 12, up: 4, gravity: 10, life: .7 }); fx.shake(.4); play('pekniecie'); }
    this.stage = stage; const pulse = .75 + .25 * Math.sin(this.G.time * (2 + stage)) + (stage - 1) * .2;
    RYSY.forEach((r, i) => { for (const m of this.rysy[r] ?? []) { m.visible = i < stage; m.material.color.setRGB(2.4 * pulse, 1.7 * pulse, .6 * pulse); } });
  }
  updateAura(dt) {
    this.updateCracks();
    if (!this.aura) { this.aura = aura(); this.G.scene.add(this.aura); this.place(); }
    const M = this.morph, k = M ? (M.to === 'P' ? M.k : 1 - M.k) : this.form === 'P' ? 1 : 0, A = this.aura, U = A.userData.U;
    const a = this.hp > 0 && this.mesh.visible ? k * clamp(1 - Math.abs(this.lift ?? 0) / 5, 0, 1) : 0; U.uA.value += (a - U.uA.value) * (1 - Math.exp(-6 * dt));
    A.visible = U.uA.value > .01; if (!A.visible) return;
    U.uT.value += dt; A.position.set(this.pos.x, 0, this.pos.z);
    const O = A.userData.orbit; O.rotation.y += dt * (.25 + .12 * (this.stage ?? 1)); for (const q of O.children) { const d = q.userData; q.position.y = d.y + Math.sin(U.uT.value * d.f + d.p) * .6; q.rotation.x += dt * d.s; q.rotation.z += dt * d.s * .7; } // odłamki tafli krążą wokół niego
    A.userData.glass.opacity = .8 * U.uA.value;
    const run = this.move.length(); this.stepT = (this.stepT ?? 0) - dt * run;
    if (run > 5 && this.stepT < 0 && !this.lift) { this.stepT = 3.2; const p = this.pos; for (let i = 0; i < 2; i++) this.G.fx.burst(V(p.x + (Math.random() - .5) * 1.4, .1, p.z + (Math.random() - .5) * 1.4), { n: 4, color: [1.6, 1.25, .55], speed: 2.5, size: .2, gravity: 14, life: .45 }); }
  }

  /** Dwie kości zgięte w stawie: ręka albo noga sięga do punktu `to`, staw wychyla się w stronę `pole` (jak u Dyrygenta). */
  reach(up, low, a, to, l1, l2, pole) {
    const d = to.clone().sub(a), len = clamp(d.length(), .5, (l1 + l2) * .995), u = d.normalize(), q = (len * len + l1 * l1 - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - q * q));
    const side = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), aim = (o, dir) => {
      const w = o.userData, flat = new THREE.Quaternion().setFromUnitVectors(DOWN, dir); if (!w.dir || !this.dt) o.quaternion.copy(flat);
      else { o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(w.dir, dir)).normalize(); o.quaternion.slerp(flat, (1 - Math.exp(-22 * this.dt)) * (1 - THREE.MathUtils.smoothstep(dir.y, .35, .9))); } (w.dir ||= V()).copy(dir); };
    const mid = a.clone().addScaledVector(u, q).addScaledVector(side, h), end = a.clone().addScaledVector(u, len);
    up.position.copy(a); aim(up, mid.clone().sub(a).normalize()); low.position.copy(mid); aim(low, end.clone().sub(mid).normalize()); return end;
  }

  /** Stopy stoją w miejscu i przestawiają się po kolei, gdy ciało za bardzo się od nich oddali. Zatopiony stawia ciężkie, wolne kroki. */
  legs(dt, n) {
    const S = this.S, a = this.angle, sn = Math.sin(a), cs = Math.cos(a), dx = this.pos.x - this.was.x, dz = this.pos.z - this.was.z, heavy = this.form === 'Z' || this.stately; // stately: koniec walki, długie i powolne kroki
    if (dt) { if (Math.hypot(dx, dz) > 7) { this.move.set(0, 0, 0); for (const f of this.feet) f.free = true; } else this.move.lerp(V(dx / dt, 0, dz / dt), 1 - Math.exp(-20 * dt)); this.was.copy(this.pos); }
    const speed = this.move.length(), side = (this.move.x * cs - this.move.z * sn) / (speed || 1), ahead = (this.move.x * sn + this.move.z * cs) / (speed || 1);
    if (dt) { const l = Math.min(1, speed / 24), e = 1 - Math.exp(-9 * dt); this.lean.x += (ahead * l - this.lean.x) * e; this.lean.z += (side * l - this.lean.z) * e; }
    const lunge = this.pose === 'wypad' || this.lockFeet && !(this.aud && this.krolRuch?.nowe), /* w nowych ruchach olbrzym naprawdę przestawia nogi */ out = []; // w zrywie, wypadzie i skoku stopy trzymają pozę (chód przy 60 m/s stawiałby je kilkanaście metrów naprzód)
    // krok: noga ~4,5 m, więc krok jest długi i rośnie z prędkością; stopa ląduje przed ciałem i stoi, aż ciało ją minie o pół kroku
    const walk = speed > .8, dir = walk ? this.move.clone().divideScalar(speed) : V(), Ls = heavy ? clamp(1.6 + speed * .5, 2.4, 4.6) : clamp(1.3 + speed * .42, 2, 5.2);
    // nogi chodzą na zmianę: jedna rusza, gdy druga ląduje, więc krok trwa tyle, ile ciało potrzebuje na przejście ~0,9 długości kroku
    const swing = heavy ? clamp(Ls / Math.max(speed, .1) * .9, .55, 1.0) : clamp(Ls / Math.max(speed, .1) * .85, .28, .55);
    this.feet.forEach((f, i) => {
      const g = this.krolRuch?.stopy(i) ?? (i ? n.fl : n.fr), gz = walk ? lerp(g[2], (n.fr[2] + n.fl[2]) / 2, .85) : g[2]; // w marszu stopy nie stoją jedna przed drugą, tylko równo
      const goal = V(this.pos.x + (cs * g[0] + sn * gz) * S, 0, this.pos.z + (-sn * g[0] + cs * gz) * S); if (this.footSnap) goal.z = this.footSnap(goal.x, goal.z, a); // schody: stopa staje na środku stopnia
      if (f.free) { f.free = false; f.at.copy(goal); f.yaw = a + g[3]; f.t = 1; }
      const other = this.feet[1 - i], off = f.at.distanceTo(goal), turn = Math.abs(wrap(f.yaw - a - g[3]));
      if (lunge && dt && (f.t >= 1 || !this.lockRate)) { f.at.lerp(goal, 1 - Math.exp(-(this.lockRate ?? (this.lockFeet ? 75 : 28)) * dt)); f.yaw = a + g[3]; f.t = 1; }
      else if (f.t >= 1 && (walk ? other.landed || off > Ls * .65 : off > (heavy ? .9 : .6) || turn > .6) && (other.t >= 1 || off > Ls * 1.1 && other.t > .8)) {
        other.landed = false; f.t = 0; f.from.copy(f.at); f.dest = null; if (this.footSnap) { const d = goal.clone().addScaledVector(this.move, walk ? swing : .3).addScaledVector(dir, walk ? speed * swing * .5 : 0); d.z = this.footSnap(d.x, d.z, a); f.dest = d; } f.yaw0 = f.yaw; f.dur = walk ? swing : heavy ? .55 : .3; f.len = walk ? Ls : 0; f.lift = walk ? Ls : 1;
      }
      if (f.t < 1 && dt) {
        f.t = Math.min(1, f.t + dt / f.dur); const sm = f.t * f.t * (3 - 2 * f.t), k = f.len ? (f.t + sm) / 2 : sm; // w chodzie stopa przechodzi pod ciałem równo: nie wierzga za nim i nie wystrzeliwuje prostej nogi do przodu
        const land = f.dest ?? goal.clone().addScaledVector(this.move, f.dur * (1 - f.t)).addScaledVector(dir, f.len ? speed * f.dur * .5 : 0); // na schodach cel kroku ustalony na jego początku (inaczej przeskakiwałby między stopniami) // tam, gdzie ciało będzie przy lądowaniu, i pół kroku dalej
        f.at.lerpVectors(f.from, land, k); f.yaw = f.yaw0 + wrap(a + g[3] - f.yaw0) * k;
        if (f.t >= 1) { f.landed = !!f.len; if (heavy) { this.G.fx.ring(f.at, [.35, 1.2, 1.1], 2.6 + (f.len || 0) * .3, .5); if (f.len && this.G.state !== 'menu') { this.G.fx.shake(.035); play('kroki'); } /* w menu dokańcza krok po cichu */ } }
      }
      const up = f.len ? Math.sin(Math.PI * Math.min(1, f.t * 1.08)) ** 1.4 : Math.sin(Math.PI * f.t), raise = (heavy ? .7 + (f.lift || 1) * .24 : .55 + (f.lift || 1) * .18) + (this.groundAt && f.t < 1 && Math.abs(this.groundAt(f.from.x, f.from.z) - this.groundAt((f.dest ?? goal).x, (f.dest ?? goal).z)) > .1 ? 1.6 / S : 0); /* wyżej tylko wtedy, gdy stopa przechodzi na inny stopień */ if (dt) f.y += (g[1] - f.y) * (1 - Math.exp(-20 * dt));
      let gy = 0; if (this.groundAt) { const ga = this.groundAt, h0 = ga(f.at.x, f.at.z); const to = f.dest ?? goal, sw = f.t < 1 ? f.t * f.t * (3 - 2 * f.t) : 1; gy = ((f.t < 1 ? ga(f.from.x, f.from.z) + (ga(to.x, to.z) - ga(f.from.x, f.from.z)) * sw : h0) + (this.footPad ?? 0) - (this.lift ?? 0)) / S; } // w kroku wysokość przechodzi płynnie ze stopnia na stopień (łuk kroku przenosi stopę nad krawędzią) // footPad: o tyle podeszwa jest niżej niż staw skokowy // schody: każda stopa staje na swoim stopniu, a w kroku przechodzi nad krawędzią
      const lx = f.at.x - this.pos.x, lz = f.at.z - this.pos.z; out.push([(lx * cs - lz * sn) / S, f.y + up * raise + gy, (lx * sn + lz * cs) / S, wrap(f.yaw - a), g[4] + up * .45 * (f.t < .5 ? 1 : -.6)]);
    });
    this.sway = this.feet.reduce((q, f, i) => q + (f.len && f.t < 1 ? Math.sin(Math.PI * f.t) * (i ? 1 : -1) : 0), 0); // skręt i przechył tułowia za idącą nogą
    return out;
  }

  animate(dt) {
    this.dt = dt; this.stepMorph(dt); if (!this.morph) this.S = SCALE[this.form] * (this.giant ?? 1); /* w przemianie wzrost płynie w stepMorph */ const n = this.now, S = this.S, t = this.G.time, heavy = this.form === 'Z', ease = (k) => 1 - Math.exp(-k * dt);
    this.flash = Math.max(0, this.flash - dt * 4); this.recoil = Math.max(0, this.recoil - dt * 3.5);
    const om = this.snap * 1.75, ex = Math.exp(-om * dt), want = this.want;
    for (const q of KEYS) { const to = want[q] ?? (q === 'hl' ? n.hl : null); if (!to) continue; for (let i = 0; i < n[q].length; i++) { const x = n[q][i] - to[i], v = this.rate[q], m = (v[i] + om * x) * dt; v[i] = (v[i] - om * m) * ex; n[q][i] = to[i] + (x + m) * ex; } }

    const [fr, fl] = this.legs(dt, n), L = this.lean, step = this.feet.reduce((s, f) => s + Math.sin(Math.PI * Math.min(1, f.t)), 0);
    const breathe = Math.sin(t * (heavy ? 1.1 : 1.8)) * (heavy ? .12 : .07), py = n.p[1] - this.recoil * .8 + (step - (this.move.length() > .8 ? .55 : 0)) * (heavy ? .3 : .2) + breathe, high = py * S + 1.1;
    this.center.set(this.pos.x, high + (this.lift ?? 0), this.pos.z); this.mesh.position.copy(this.center); if (this.away) this.center.y *= -1; // z tej strony tafli jest pod nią
    this.mesh.rotation.set(this.tilt.x + (this.flip ?? 0), this.angle, this.tilt.z, 'YXZ');
    this.krolRuch?.before(); for (const f of this.morph ? [this.morph.from, this.form] : [this.form]) this.poseRig(f, n, py, high, fr, fl, L, t, heavy, ease); this.krolRuch?.step(dt, fr, fl);
    this.eyes.Z.color.setRGB(.8 + this.flash * 2, 3.2 + Math.sin(t * 2) * .4, 2.8); if (this.eyes.P) this.eyes.P.color.setRGB(3.2, 2.8, 1.8);
    for (const m of this.rocks) m.emissive.setRGB(this.flash * .3, this.flash * .1, this.flash * .08);
    this.swayT.value = t; this.mesh.updateMatrixWorld(); if ((this.thrown || this.form === 'T' && this.links.visible) && this.linaDo && this.krolRuch?.nowe) this.chain(this.linaDo); /* łańcuch wychodzi z dzisiejszej dłoni, nie z poprzedniej klatki */ this.dangle(dt);
    if (this.trail && dt) { this.trailOn = Math.max(0, this.trailOn - dt); this.trail.update(this.trailOn > 0 && this.mesh.visible, this.J.bron.localToWorld(V(0, 0, this.form === 'P' ? 7.2 : 8.4)), this.tipPos(), dt); }
    this.krolRuch?.kopie(dt); this.pletwa?.ruch(dt);
    for (const g of this.mirrors ?? []) if (g.userData.pairs) for (const [a, b] of g.userData.pairs) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible; } // żywe odbicia powtarzają każdy ruch
    for (const g of [...this.after]) { g.userData.t += dt; g.userData.mat.opacity = (g.userData.a ?? .32) * (1 - g.userData.t / .3) ** 1.5 * (this.krolRuch?.on ? this.blednie(g.position) : 1); if (g.userData.t >= .3) { g.parent?.remove(g); g.userData.mat.dispose(); this.after.splice(this.after.indexOf(g), 1); } }
  }
  /** Ustawia szkielet jednej postaci według wspólnej pozy (w przemianie obie postacie ruszają się razem). */
  poseRig(form, n, py, high, fr, fl, L, t, heavy, ease) {
    const { rig, J } = this.rigs[form], want = this.want; rig.position.y = -high; rig.scale.setScalar(this.S); const first = form === this.form;
    const P = V(n.p[0], py, n.p[2]), T = J.torso; T.position.copy(P); const sw = this.sway || 0, hunch = form === 'P' ? .16 : 0; T.rotation.set(n.r[1] + L.x * .32 + hunch, n.r[0] + L.z * .25 + sw * (heavy ? .13 : .1), n.r[2] - L.z * .3 + (heavy ? Math.sin(t * .7) * .03 : 0) + sw * (heavy ? .05 : .035)); T.updateMatrix();
    J.head.rotation.set(n.h[0] + (heavy ? Math.sin(t * .9) * .03 : 0) - (form === 'P' ? .1 : 0), n.h[1], n.h[2]); // Pęknięty: zgarbiony, głowa nisko, patrzy spod hełmu
    if (J.plyty) { J.plyty.position.set(0, Math.sin(t * 1.3) * .12, 0); J.plyty.rotation.set(Math.sin(t * .9) * .03, Math.sin(t * .6) * .06, Math.sin(t * 1.1) * .03); J.plyty.scale.setScalar(1 + .025 * Math.sin(t * 2.1)); } // płaty zbroi oddychają i krążą
    if (J.helmP) { J.helmP.position.set(Math.sin(t * .8) * .08, .25 + Math.sin(t * 1.4) * .18, 0); J.helmP.rotation.set(Math.sin(t * 1.1) * .06, Math.sin(t * .5) * .15, Math.sin(t * .9) * .08); }

    // halabarda w prawej dłoni; lewa, gdy poza tego chce, łapie drzewce wyżej
    const K = RIG[form], b = V(...n.b).normalize(), sh = (x) => V(Math.sign(x) * K.sh[0], K.sh[1], K.sh[2]).applyMatrix4(T.matrix), hy = n.r[0] * .6, hip = (x) => V(P.x + Math.cos(hy) * x, P.y - .1, P.z - Math.sin(hy) * x);
    // pięść zaciska się na drzewcu: dłoń obraca się tak, żeby drzewce szło przez środek chwytu (GRIP), a nie przez wierzch dłoni
    let swing = 0; if (this.unarmed && this.feet && (this.pose === 'idzie' || this.pose === 'idzieS')) { const [fR, fL] = this.feet, d = (fR.at.x - fL.at.x) * Math.sin(this.angle) + (fR.at.z - fL.at.z) * Math.cos(this.angle); swing = clamp(d / (this.S * 3), -1, 1); } // bez broni ręce kołyszą się na przemian z nogami
    const hrW = swing ? V(n.hr[0], n.hr[1], n.hr[2] - swing * 1.3) : V(...n.hr);
    const H = GRIP[form], wr = this.reach(J.uarmR, J.farmR, sh(-1.9), hrW, K.arm, K.arm, V(-.7, -.5, -.6));
    J.handR.position.copy(wr);
    if (this.thrown || this.unarmed) J.handR.quaternion.copy(J.farmR.quaternion); else J.handR.quaternion.copy(fist(J.farmR.quaternion, b)); // bez broni dłoń idzie w linii przedramienia
    const grip = H.clone().applyQuaternion(J.handR.quaternion).add(wr); J.bron.position.copy(grip); J.bron.quaternion.setFromUnitVectors(FRONT, b);
    // lewa: w chwycie oburącz łapie drzewce; wolna dłoń, która znalazła się przy drzewcu, też się na nim zaciska (żadnego udawania chwytu)
    const S0 = sh(1.9), far = K.arm * 2 * .97, free = V(n.hl[0], n.hl[1], n.hl[2] + (this.pose === 'idzie' ? swing * 1.3 : 0)); let two = want.hl || this.thrown ? 0 : want.two ?? 3.4, w = two ? 1 : 0;
    if (!two && !this.thrown) { const v = free.clone().sub(grip), t = v.dot(b), perp = v.addScaledVector(b, -t).length(); w = (1 - THREE.MathUtils.smoothstep(perp, 3.35, 3.55)) * THREE.MathUtils.smoothstep(t, -6, -5.2); two = t; } // przy boku (poniżej drzewca) zostaje wolna
    if (w > 0) { // nadgarstek tam, skąd pięść obejmie punkt drzewca; gdy ramię nie sięga, chwyt zsuwa się po drzewcu bliżej barku
      const on = V(), wrist = (q) => { const base = grip.clone().sub(H.clone().applyQuaternion(q)), v = S0.clone().sub(base), tn = v.dot(b), perp2 = v.lengthSq() - tn * tn;
        const half = Math.sqrt(Math.max(0, far * far - perp2)), c = clamp(clamp(two, tn - half, tn + half), -5, 8.5), at = Math.abs(c) < 1.15 ? (c < 0 ? -1.15 : 1.15) : c; /* nie w prawej pięści */ on.copy(grip).addScaledVector(b, at); return base.addScaledVector(b, at).lerp(free, 1 - w); };
      let q = fist(new THREE.Quaternion().setFromUnitVectors(DOWN, grip.clone().addScaledVector(b, two).sub(S0).normalize()), b);
      for (let i = 0; i < 3; i++) { this.reach(J.uarmL, J.farmL, S0, wrist(q), K.arm, K.arm, V(.7, -.5, -.6)); q = fist(J.farmL.quaternion, b); }
      const wl = this.reach(J.uarmL, J.farmL, S0, wrist(q), K.arm, K.arm, V(.7, -.5, -.6)); J.handL.position.copy(wl); J.handL.quaternion.copy(J.farmL.quaternion).slerp(q, w);
      if (first && !want.hl) n.hl = wl.toArray(); // pamiętane na wypadek puszczenia
    } else { const wl = this.reach(J.uarmL, J.farmL, S0, free, K.arm, K.arm, V(.7, -.5, -.6)); J.handL.position.copy(wl); J.handL.quaternion.copy(J.farmL.quaternion); }
    for (const s of ['R', 'L']) { const d = V(0, -1, 0).applyQuaternion(J[`uarm${s}`].quaternion).applyQuaternion(T.quaternion.clone().invert()); J[`epo${s}`].quaternion.setFromUnitVectors(DOWN, d).slerp(LEVEL, .62); }
    for (const [s, x, g] of [['R', -.55, fr], ['L', .55, fl]]) { const e = this.reach(J[`thigh${s}`], J[`shin${s}`], hip(x), V(g[0], g[1], g[2]), THIGH, SHIN, V(x * .5 + Math.sin(g[3]) * .6, .1, 1)); J[`foot${s}`].position.copy(e); J[`foot${s}`].rotation.set(g[4], g[3], 0, 'YXZ'); }
    if (J.cape) {
      // wisi pionowo mimo pochylenia, w biegu odlatuje do tyłu i lekko faluje; nigdy nie wchodzi w nogi (wtedy odsuwa się dokładnie tyle, ile trzeba)
      const run = Math.min(1, this.move.length() / 14); if (first) this.cape += (run - this.cape) * ease(4);
      const want = -T.rotation.x * .85 + .04 + this.cape * .5 + Math.max(0, L.x) * .3 + Math.sin(t * 2.3) * .03 * (1 - this.cape) + Math.sin(t * 9) * .04 * this.cape;
      const need = this.capeNeed(form), was = this.capeR[form] ?? want, r = Math.max(need, was + (want - was) * ease(6));
      const fold = this.capeFold ?? 0; this.capeR[form] = r; J.cape.rotation.set(lerp(r, -T.rotation.x - .05, fold), 0, -L.z * .25 * (1 - fold)); J.cape.scale.set(1, 1 - .62 * fold, 1 - .76 * fold); // na tronie peleryna kończy się na siedzisku, nie przechodzi przez kamień
    }
    if (J.tail) {
      const want = -T.rotation.x * .6 + .03 + this.cape * .3 + Math.sin(t * 3.1) * .02, key = form + 'tail';
      const need = this.capeNeed(form, 'tail'), was = this.capeR[key] ?? want, r = Math.max(need, was + (want - was) * ease(8));
      this.capeR[key] = r; J.tail.rotation.set(r, 0, -L.z * .15);
    }
  }
}

/** Odstęp peleryny od osi nogi (grubość nogi + falowanie), w jednostkach modelu. */
const CAPE_GAP = 1.6;
/** Kształt peleryny: w pasach szerokości (x) i odległości od zaczepu (rho) najbardziej wysunięty do przodu kąt (0 = pionowo w dół, + = do tyłu). */
/** Obrót pięści: oś x dłoni wzdłuż drzewca b (w tę stronę, która mniej skręca nadgarstek), dłoń przedłuża przedramię na tyle, na ile pozwala drzewce. */
function fist(farm, b) {
  const fx = V(1, 0, 0).applyQuaternion(farm), fy = V(0, 1, 0).applyQuaternion(farm), x = b.clone().multiplyScalar(fx.dot(b) < 0 ? -1 : 1);
  let y = fy.clone().addScaledVector(x, -fy.dot(x)); if (y.lengthSq() < 1e-4) y = V(0, 0, 1).applyQuaternion(farm).cross(x); y.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

function capeShape(cape) {
  const NX = 12, X0 = -6, DX = 1, NR = 16, DR = 1, psi = new Float32Array(NX * NR).fill(Infinity), v = V();
  cape.updateMatrix(); for (const m of cape.children) { if (!m.isMesh) continue; m.updateMatrix(); const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); const xi = Math.floor((v.x - X0) / DX), ri = Math.floor(Math.hypot(v.y, v.z) / DR); if (xi < 0 || xi >= NX || ri < 0 || ri >= NR || v.y > 0) continue; const a = Math.atan2(-v.z, -v.y), j = ri * NX + xi; if (a < psi[j]) psi[j] = a; } }
  return { at(x, rho) { const xi = Math.floor((x - X0) / DX), ri = Math.floor(rho / DR); if (ri < 0 || ri >= NR) return null; let best = Infinity; for (let k = xi - 1; k <= xi + 1; k++) if (k >= 0 && k < NX) best = Math.min(best, psi[ri * NX + k]); return best === Infinity ? null : best; } };
}

/** Aura Szermierza: kręgi na tafli pod nim i krople spadające w górę (współrzędne względem jego stóp). */
function aura() {
  const g = new THREE.Group(), U = { uT: { value: 0 }, uA: { value: 0 } }; g.userData.U = U;
  const ring = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64).rotateX(-Math.PI / 2).translate(0, .06, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 4.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uT, uA; varying vec2 vP;
      void main(){ float r = length(vP); float w = fract(r * 3.2 - uT * .7); float crest = smoothstep(.0, .08, w) * smoothstep(.22, .08, w);
        float fade = smoothstep(1., .45, r) * smoothstep(.12, .3, r); float glint = .5 + .5 * sin(atan(vP.y, vP.x) * 7. + uT * 1.3 + r * 9.);
        vec3 c = mix(vec3(1.1, .7, .22), vec3(2.2, 1.8, .9), glint * crest) * crest * fade * (.55 + .45 * glint); // złoty krąg światła (Pęknięty nie jest wodny)
        gl_FragColor = vec4(c * uA * .9, 1.); }`,
  }));
  const N = 70, seed = new Float32Array(N * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('aS', new THREE.BufferAttribute(seed, 4));
  const drops = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `uniform float uT; attribute vec4 aS; varying float vL, vG;
      void main(){ float f = fract(aS.w + uT * (.16 + .1 * aS.z)), a = aS.x * 6.2832 + uT * (.25 + .3 * aS.y) * (aS.z > .5 ? 1. : -1.), r = 1.1 + aS.y * 2.2 - f * .6;
        vec3 p = vec3(cos(a) * r, .2 + f * f * 9., sin(a) * r); vL = sin(3.1416 * f) * smoothstep(0., .08, f); vG = step(.8, aS.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_PointSize = (90. + 60. * aS.y) / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uA; varying float vL, vG;
      void main(){ vec2 q = gl_PointCoord - .5; q.y *= .55; float d = length(q); if (d > .5) discard; float k = smoothstep(.5, .1, d);
        gl_FragColor = vec4(mix(vec3(1.5, .95, .3), vec3(2.2, 1.9, 1.1), vG) * k * vL * uA, 1.); }`, // iskry wznoszące się z rys
  }));
  drops.frustumCulled = false; g.add(ring, drops);
  // odłamki tafli: płaskie, ostre trójkąty szkła krążą wokół, jakby tafla rozpadała się razem z nim
  const glass = g.userData.glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, .95, 1.15), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const orbit = g.userData.orbit = new THREE.Group(); g.add(orbit);
  for (let i = 0; i < 16; i++) {
    const L = .5 + Math.random() * .9, w = .16 + Math.random() * .26, tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-w, 0, 0), new THREE.Vector3(w, 0, 0), new THREE.Vector3((Math.random() - .5) * w, L, 0)]);
    const m = new THREE.Mesh(tri, glass), a = i / 16 * Math.PI * 2, r = 4.6 + Math.random() * 2.4; m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    m.userData = { y: 1.5 + Math.random() * 8, f: .6 + Math.random() * .8, p: Math.random() * 6, s: (Math.random() - .5) * 2 }; orbit.add(m);
  }
  return g;
}

/** Wir w tafli: złoto-wodna spirala wciągająca do środka. */
function whirl() {
  return new THREE.Mesh(new THREE.CircleGeometry(3.2, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 3.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uT; varying vec2 vP;
      void main(){ float r = length(vP), a = atan(vP.y, vP.x); float arms = sin(a * 3. + log(r + .02) * 9. + uT * 4.) * .5 + .5;
        float body = smoothstep(1., .55, r) * (.35 + .65 * smoothstep(.4, 1., arms)); float core = smoothstep(.35, 0., r), rim = smoothstep(.07, 0., abs(r - .92));
        vec3 c = mix(vec3(1.0, .6, .2), vec3(2.2, 1.8, .9), arms) * body * .8 + vec3(2., 1.7, 1.) * core * .9 + vec3(1.5, 1.2, .6) * rim;
        gl_FragColor = vec4(c, 1.); }`,
  }));
}

/**
 * Linia przemiany: nad nią materiał zostaje (side 1) albo pod nią (side -1). Linia lekko faluje jak woda i przy niej zbroja świeci.
 * Od środka (tylne ściany) przecięta zbroja jest pełna wody, żeby nie było widać pustej skorupy. Tusz zostaje jednostronny (obrys).
 */
function carve(m, U, fill) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); if (fill) m.side = THREE.DoubleSide;
  m.onBeforeCompile = function (s, r) {
    was.call(this, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = `varying vec3 vCut;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vCut = (modelMatrix * vec4(transformed, 1.)).xyz;`)}`;
    s.fragmentShader = `uniform float uCutY, uCutS, uCutOn, uCutT; uniform vec3 uCutC; varying vec3 vCut;\n${s.fragmentShader.replace('void main() {', `void main() {
      float cutD = 1e3;
      if (uCutOn > .5) { cutD = (vCut.y - uCutY - sin(vCut.x * 1.9 + uCutT * 2.6) * .16 - sin(vCut.z * 2.4 - uCutT * 2.1) * .12) * uCutS; if (cutD < 0.) discard; }`).replace('#include <opaque_fragment>', `
      if (uCutOn > .5) { float band = 1. - smoothstep(0., .5, cutD); outgoingLight = mix(outgoingLight, uCutC, band * .8) + uCutC * band * .5;
        ${fill ? 'if (!gl_FrontFacing && cutD < 3.) outgoingLight = uCutC * (.35 + .2 * sin(vCut.y * 5. - uCutT * 4.) + .45 * band);' : ''} }
      #include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => key + (fill ? 'cut' : 'cutT'); return m;
}

/** Peleryna lekko faluje: góra przy barkach stoi, dół kołysze się tym mocniej, im niżej (kopia materiału, reszta postaci się nie rusza). */
function sway(base, uT) {
  const m = base.clone(), was = base.onBeforeCompile, key = base.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); s.uniforms.uSway = uT;
    s.vertexShader = `uniform float uSway;\n${s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float dd = clamp(-position.y / 10., 0., 1.); dd *= dd;
      transformed.z += (sin(uSway * 1.7 + position.x * .45 + position.y * .32) * .38 + sin(uSway * 2.9 - position.x * .8) * .12) * dd;
      transformed.x += sin(uSway * 1.2 + position.y * .28) * .16 * dd;`)}`;
  };
  m.customProgramCacheKey = () => key + 'sway'; return m;
}

/** Ogniwa łańcucha wzdłuż łamanej, co ROPE.link metra, każde obrócone o 90° względem poprzedniego. */
function layLinks(m, pts) {
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), one = V(1, 1, 1), up = V(0, 1, 0);
  let c = 0, carry = 0;
  for (let i = 0; i < pts.length - 1 && c < m.instanceMatrix.count; i++) {
    const a = pts[i], d = pts[i + 1].clone().sub(a), L = d.length(); if (L < 1e-5) continue; d.divideScalar(L); q.setFromUnitVectors(up, d);
    for (let s = carry; s < L && c < m.instanceMatrix.count; s += ROPE.link, c++) { const k = q.clone(); if (c % 2) k.multiply(turn); M.compose(a.clone().addScaledVector(d, s), k, one); m.setMatrixAt(c, M); carry = s + ROPE.link - L; }
  }
  m.count = c; m.instanceMatrix.needsUpdate = true;
}

/** Kształty do ataków: kolce i słupy koralu oraz ręce topielców. */
function reefKit(rafa, mats) {
  const kit = {}; // modele z modele/rafa.py: big (słup koralu), small (kolec rafy), arms (ręce topielców)
  for (const o of rafa.children) {
    const [key, mat] = o.name.split('_'), g = (kit[key] ??= new THREE.Group()), m = new THREE.Mesh(o.geometry, mats[mat] ?? mats.koral);
    m.castShadow = !['tusz'].includes(mat) && key !== 'arms'; g.add(m);
  }
  return kit;
}

// ---------- woda: jeden wygląd dla fali, ścian przy cięciu z góry i kurtyny zamachu
const NOISE = `float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 3.1) * .3 + vn(p * 4.3 + 7.7) * .15; }`;

const GAPS = `for (int i = 0; i < 6; i++) { if (uC[i].w < .5) continue; vec2 r = vW.xz - uC[i].xy; float along = dot(r, uD), off = abs(r.x * uD.y - r.y * uD.x);
        float w = uC[i].z * (1.25 - .45 * smoothstep(uSH * .5, uSH, along)) + .25 * sin(vW.y * 2. + uT * 6.);   // szczelina zwęża się, gdy fala zamyka się za koralem
        if (along > -uC[i].z && along < uSH) { if (off < w) discard; edge = max(edge, 1. - smoothstep(0., .9, off - w)); } }`;
/** Wygląd wody wspólny dla bryły fali i ścian szczelin; pre: kod liczący `edge` (piana przy brzegu) i odrzucający piksele. */
const waterFrag = (pre, cap = false) => `uniform float uT, uA, uSH, uH; uniform vec4 uC[6]; uniform vec2 uD; varying vec3 vW, vN, vL; varying float vA; uniform vec4 uCap; ${NOISE}
    void main(){
      float edge = 0.;
      ${pre}
      vec3 v = normalize(cameraPosition - vW), n = normalize(gl_FrontFacing ? vN : -vN); ${cap ? 'n = normalize(vN); if (dot(n, v) < 0.) n = -n;' : ''}
      float h = clamp(vL.y / uH, 0., 1.), z = vL.z / uH * 7.9, s = uH / 7.9;
      float ndl = dot(n, normalize(vec3(.3, 1., .4))) * .5 + .5, band = ndl > .62 ? 1. : ndl > .4 ? .78 : .58;
      float flow = fbm(vec2(vL.x * .35 / s, vL.y * 1.5 / s - uT * 2.3));
      vec3 c = mix(vec3(.012, .07, .1), vec3(.035, .24, .29), smoothstep(0., .6, h)); c = mix(c, vec3(.11, .47, .52), smoothstep(.55, 1., h) * .85); c *= band;
      float lip = smoothstep(.5, .85, h) * smoothstep(.4, 2.4, z) * (1. + smoothstep(0., -.6, n.y)); c += vec3(.08, .42, .42) * lip * (.55 + .45 * flow);   // cienka woda pod grzbietem prześwituje
      c += vec3(.1, .32, .34) * smoothstep(.6, .78, flow) * (1. - h) * .7;                                                 // smugi spływającej wody
      c += vec3(.15, .35, .38) * pow(1. - abs(dot(n, v)), 3.);
      float fn = fbm(vec2(vL.x * .9 / s + uT * .4, (vL.z * 1.3 + vL.y * .8) / s - uT * 1.5));
      float crest = smoothstep(.87, .93, h + fn * .13) * smoothstep(-.15, .45, n.y);   // piana leży na wierzchu, spód języka zostaje wodą
      float lace = smoothstep(.6, .68, fbm(vec2(vL.x * 1.3 / s, vL.y * 2.3 / s - uT * 3.))) * smoothstep(.4, .8, h) * step(.6, z);
      float foot = (1. - smoothstep(0., .12, h)) * smoothstep(1.4, 2.7, z) * smoothstep(.3, .55, fn);
      float foam = max(max(crest, foot), max(lace * .8, edge * .9));
      float ink = smoothstep(.02, .12, foam) - smoothstep(.12, .3, foam);                                                    // ciemny obrys plam piany, jak kreska tuszu
      c = mix(c, vec3(.86, .97, .97), smoothstep(.1, .3, foam)); c *= 1. - ink * .45;
      gl_FragColor = vec4(c, uA * mix(.9, 1., foam)); }`;
/**
 * Bryła wody: przekrój P [(z, y)] wyciągnięty na szerokość W wzdłuż x (lokalnie +z to kierunek biegu, czoło z przodu).
 * Kreskówkowe pasy światła, prześwitujący język pod grzbietem, smugi spływu, poszarpana piana na grzbiecie, koronka na czole
 * i biała kipiel u stóp. gaps: za słupami koralu (uC) woda się rozstępuje, a brzegi szczeliny się pienią.
 */
function waterBody(P, W, steps, gaps = false, made = null) {
  const H = Math.max(...P.map((q) => q[1])), shape = przekroj(THREE, P);
  const build = () => bryla(THREE, shape, W, steps), g = made ? made(build) : build();
  const uniforms = { uT: { value: 0 }, uA: { value: 1 }, uH: { value: H }, uRise: { value: 1 }, uX: { value: new THREE.Vector2(-1e4, 1e4) }, uC: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uD: { value: new THREE.Vector2(0, 1) }, uSH: { value: 10 }, uL: { value: 1 } }; // uL: ile metrów ma jednostka długości bryły
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms,
    vertexShader: `uniform float uT, uH, uRise, uL; uniform vec2 uX; varying vec3 vW, vN, vL; varying float vA; void main(){
      vec3 q = vec3(position.x * uL, position.yz), p = q; float k = clamp(p.y / uH, 0., 1.), sx = sin(p.x * .13 + uT * .9) * .5 + .5;
      p.z += ((sin(p.x * .21 + uT * 2.2) * .7 + sin(p.x * .53 - uT * 3.1) * .3) * k + sx * 1.1 * k * k) * uH / 7.9;   // grzbiet faluje wzdłuż, miejscami wychyla się mocniej
      float end = smoothstep(uX.x, uX.x + 3.5, p.x) * smoothstep(uX.y, uX.y - 3.5, p.x);   // na końcach ściany woda opada do zera
      p.y *= (.86 + .28 * sx + sin(p.x * .41 + uT * 2.6) * .05) * uRise * end; p.z *= mix(.4, 1., end);
      vL = q; vN = normalize(mat3(modelMatrix) * normal); vA = 0.; p.x /= uL;
      vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: waterFrag(gaps ? GAPS : ''),
  }));
  m.userData.P = P; m.userData.H = H; m.userData.shape = shape; return m;
}
/** Ściana wody z Cięcia z góry, długa na len metrów. Bryła ma długość 1 i powstaje raz: jej budowa w chwili ciosu zatrzymywała grę na kilka klatek. */
function waterWall(len) {
  const [P, W, n] = FALE_BRYLY.sciana;
  const m = waterBody(P, W, n, false, (build) => shared('sciana-wody', () => build().translate(.5, 0, 0))), U = m.material.uniforms; U.uL.value = len; U.uX.value.set(0, len); return m;
}
/** Najcięższe bryły Króla po kawałku (przygotowanie.js): potem jego budowa bierze gotowe. */
export function* bryly(models) {
  yield new Promise((ok) => { // bez wątku fale zbuduje zwykła droga niżej
    let w; const koniec = (e) => { clearTimeout(late); w?.terminate(); for (const [k, nazwa] of [['odplyw', 'fala-odplywu'], ['sciana', 'sciana-wody']]) if (e?.data) shared(nazwa, () => { const g = new THREE.BufferGeometry(), d = e.data[k]; for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, new THREE.BufferAttribute(d[a], a === 'uv' ? 2 : 3)); for (const q of d.groups) g.addGroup(q.start, q.count, q.materialIndex); return k === 'sciana' ? g.translate(.5, 0, 0) : g; }); ok(); };
    const late = setTimeout(koniec, 8000); try { w = new Worker(new URL('./fala_watek.js?v=cb0275b6', import.meta.url), { type: 'module' }); w.onmessage = koniec; w.onerror = (e) => { e.preventDefault?.(); koniec(); }; w.postMessage(import.meta.resolve('three')); } catch { koniec(); }
  });
  waterWall(1); yield; tide(); yield;
  let n = 0; for (const o of models.krol.children) if (o.isMesh) { islands(o.geometry); if ((n += o.geometry.attributes.position.count) > 6000) { n = 0; yield; } }
}
/** Fala odpływu: łagodny tył, wysoki grzbiet, zawinięty język i wklęsłe czoło; za nią na dnie zostaje pas piany. */
function tide() {
  const [P, W, n] = FALE_BRYLY.odplyw;
  const m = waterBody(P, W, n, true, (build) => shared('fala-odplywu', build)), U = m.material.uniforms;
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(92, 18, 1, 1).rotateX(-Math.PI / 2).translate(0, .06, -19), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uA; varying vec3 vW; varying vec2 vUv; ${NOISE}
      void main(){ float f = fbm(vec2(vW.x * .5, vW.z * .5) + uT * .3), g = fbm(vec2(vW.x * 1.3, vW.z * 1.3) - uT * .5);
        float k = 1. - vUv.y, a = smoothstep(.55, .7, f * .7 + g * .5) * k * k * uA;      // pas piany przy samej fali, rzednie ku tyłowi
        if (a < .02) discard; gl_FragColor = vec4(vec3(.78, .92, .92), a * .8); }`,
  }));
  m.add(trail);
  // ściany szczelin: przekrój fali po obu stronach każdej szczeliny za koralem, żeby z wnętrza szczeliny widać było wodę, a nie pustą skorupę
  const cg = shared('fala-odplywu-boki', () => new TessellateModifier(.45, 8).modify(new THREE.ShapeGeometry(m.userData.shape, 40)));
  m.userData.caps = [];
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    const cu = { uT: U.uT, uA: U.uA, uH: U.uH, uRise: U.uRise, uSH: U.uSH, uCap: { value: new THREE.Vector4(0, 0, 1, side) } };
    const c = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: cu,
      vertexShader: `uniform float uT, uH, uRise, uSH; uniform vec4 uCap; varying vec3 vW, vN, vL; varying float vA;
        vec3 deform(vec3 p){ float k = clamp(p.y / uH, 0., 1.), sx = sin(p.x * .13 + uT * .9) * .5 + .5;
          p.z += ((sin(p.x * .21 + uT * 2.2) * .7 + sin(p.x * .53 - uT * 3.1) * .3) * k + sx * 1.1 * k * k) * uH / 7.9;
          p.y *= (.86 + .28 * sx + sin(p.x * .41 + uT * 2.6) * .05) * uRise; return p; }
        void main(){
          vec3 q = vec3(uCap.x + uCap.w * uCap.z * 1.25, position.y, position.x);   // uCap: x koralu w poprzek fali, z koralu wzdłuż, promień, strona
          for (int it = 0; it < 3; it++) { vec3 d = deform(q); float along = d.z - uCap.y;   // brzeg szczeliny dokładnie tam, gdzie bryła fali przestaje być rysowana
            q.x = uCap.x + uCap.w * (uCap.z * (1.25 - .45 * smoothstep(uSH * .5, uSH, along)) + .25 * sin(d.y * 2. + uT * 6.)); }
          vec3 p = deform(q); vA = p.z - uCap.y; vL = q; vN = normalize(mat3(modelMatrix) * vec3(-uCap.w, 0., 0.));
          vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: waterFrag('if (vA < -uCap.z || vA > uSH) discard; edge = smoothstep(.5, .74, fbm(vec2(vL.z * .7, vL.y * 1.1 - uT * 2.2))) * .7;', true),
    }));
    c.visible = false; c.frustumCulled = false; m.add(c); m.userData.caps.push(c);
  }
  return m;
}

/**
 * Płat zbroi Pękniętego (latający): wygięta płyta z wyłamaną krawędzią z jednej strony, złoty brzeg z drugiej, grzbiet przez środek,
 * nity i świecąca rysa od wyłamania. Trzy wersje obrysu, żeby płaty w locie się różniły. Płyta leży w płaszczyźnie xz, grubość w y.
 */
function plateKit() {
  const keep = (g) => { g.userData.keep = true; return g; }, bend = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - .16 * p.getX(i) ** 2 - .08 * p.getZ(i) ** 2); g.computeVertexNormals(); return g; };
  const at = (x, z, y = 0) => V(x, y - .16 * x * x - .08 * z * z, z);
  const vars = [11, 23, 37].map((seed) => {
    let r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    const W = 1.15, Hh = .72, sh = new THREE.Shape(), out = [];
    out.push([-W, -Hh * .9], [-W * .96, Hh * .8], [-W * .7, Hh], [W * .7, Hh], [W * .96, Hh * .8], [W, -Hh * .2]); // gładki górny brzeg (tu złoto)
    for (let i = 0; i <= 7; i++) { const x = W - 2 * W * i / 7, z = -Hh * (.55 + .45 * rnd()) - (i % 2 ? .18 * rnd() : 0); out.push([x * (.9 + .1 * rnd()), z]); } // wyłamany dolny brzeg
    sh.moveTo(...out[0]); for (const q of out.slice(1)) sh.lineTo(...q); sh.closePath();
    const plate = keep(bend(new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: true, bevelThickness: .03, bevelSize: .035, bevelSegments: 1, curveSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -.06, 0)));
    // ExtrudeGeometry po obrocie: kształt leży w xz z odwróconym z (y kształtu -> -z), więc brzegi liczymy tak samo
    const rimPts = [[-W * .96, Hh * .8], [-W * .7, Hh], [W * .7, Hh], [W * .96, Hh * .8]].map(([x, y]) => at(x, -y, .1));
    const rim = keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 20, .055, 5, false));
    const ridge = keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0, -Hh * .85, .1), at(0, 0, .12), at(0, Hh * .5, .1)]), 12, .04, 5, false));
    const cx = (rnd() - .5) * W, crack = keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(cx, Hh * .6, .1), at(cx + .25, Hh * .1, .11), at(cx - .1, -Hh * .25, .11), at(cx + .15, -Hh * .45, .1)]), 14, .035, 4, false));
    const rivets = [[-W * .75, Hh * .7], [W * .75, Hh * .7], [-W * .35, Hh * .82], [W * .35, Hh * .82]].map(([x, y]) => at(x, -y, .1));
    return { plate, rim, ridge, crack, rivets };
  });
  return { vars, rivet: keep(new THREE.SphereGeometry(.06, 6, 4)), steel: toon({ color: COLORS.zbrojaP }), gold: toon({ color: COLORS.zloto }), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, .7) }) };
}

/** Tron ze zbroi (concept art B, modele/koncepty/krol_tron_tusz.py): siedzisko z ciemnej stali obłożone płytami, poręcze z naramienników, wachlarz wielkich płyt za plecami, złoty grzebień i skrzyżowane halabardy. Przodem do +z, siedzisko na wysokości 7,4 m. */
function throneKit(plate) {
  const g = new THREE.Group(), dark = toon({ color: 0x2b3238 }), steel = toon({ color: COLORS.zbrojaP }), iron = toon({ color: 0x4c5560 }), tint = (p) => { p.children[0].material = iron; return p; }, gold = toon({ color: COLORS.zloto }), wood = toon({ color: COLORS.drzewce }), koral = toon({ color: COLORS.koral }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, .7) });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  add(B(15, .8, 12), dark, 0, .4, 1); add(B(13, .5, 10), steel, 0, 1.0, .5);                                   // stopnie
  add(B(11, 6.4, 8), dark, 0, 4.2, 0);                                                                          // siedzisko
  for (const z of [-4, 4]) add(B(11.3, .32, .32), gold, 0, 7.4, z); for (const x of [-5.55, 5.55]) add(B(.32, .32, 8.3), gold, x, 7.4, 0);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const p = tint(plate(1)); p.rotation.set(Math.PI / 2, 0, (i - 1.5) * .06); p.scale.set(1.45, 2, 1.6); p.position.set((i - 1.5) * 2.7 + (r ? 1.3 : 0) * (i < 3 ? 1 : 0), 6.3 - r * 2.1, 4.15 + r * .12); g.add(p); } // przód obłożony płytami
  for (const s of [-1, 1]) {
    add(B(2.8, 7.6, 7.4), dark, s * 6.9, 4.0, .2);                                                             // poręcze: blok, na nim naramienniki
    for (let j = 0; j < 3; j++) { const k = [1, .84, .7][j], d = add(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), j ? steel : dark, s * (6.9 + .5 * j), 7.8 - .7 * j, .4); d.scale.set(2.2 * k, 1.5 * k, 4.0 * k); d.rotation.z = -s * (.22 + .1 * j);
      const rim = add(new THREE.TorusGeometry(1, .06, 6, 32), gold, d.position.x, d.position.y + .02, .4, Math.PI / 2, 0, -s * (.22 + .1 * j)); rim.scale.set(2.2 * k, 4.0 * k, 1); }
  }
  // wachlarz płyt: postrzępionym brzegiem na zewnątrz, złotym do środka; między nimi ciemny rdzeń
  const fan = [], C = V(0, 8.6, -4.3);
  add(new THREE.CircleGeometry(9.5, 36, Math.PI / 2 - 1.35, 2.7), dark, C.x, C.y, C.z - .9).castShadow = false;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - .5) * 2.5, d = V(Math.sin(a), Math.cos(a), 0), L = 15 - Math.abs(i - 4) * 1.4, w = 3.6 - Math.abs(i - 4) * .2, ny = V(0, .18, 1).normalize(), nx = V().crossVectors(ny, d).normalize();
    const p = tint(plate(1)); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(nx, V().crossVectors(d, nx), d)); p.scale.set(w / 2.3, 2.4, L / 1.44); p.position.copy(C).addScaledVector(d, 2.2 + L / 2).add(V(0, 0, -.35 * (i % 2))); g.add(p); fan.push(p);
  }
  // złoty grzebień z ostrzy glewii nad wachlarzem
  for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 1.2, h = 6 - Math.abs(i - 2) * 1.1, d = V(Math.sin(a), Math.cos(a), 0), b = add(new THREE.ConeGeometry(1.0, h, 4), gold, 0, 0, 0, 0, 0, -a); b.scale.z = .22; b.position.copy(C).addScaledVector(d, 18.2 + h / 2).setZ(C.z - .6); }
  // skrzyżowane halabardy za tronem
  for (const s of [-1, 1]) {
    const tilt = s * .6, dir = V(-Math.sin(tilt), Math.cos(tilt), 0), mid = V(0, 13, -7.2); add(new THREE.CylinderGeometry(.24, .24, 36, 8), wood, mid.x, mid.y, mid.z, 0, 0, tilt);
    const top = mid.clone().addScaledVector(dir, 18); add(new THREE.ConeGeometry(.55, 3, 4), steel, top.x, top.y, top.z, 0, 0, tilt);
    const ax = add(B(3.6, 2.6, .25), steel, 0, 0, 0, 0, 0, tilt); ax.position.copy(mid).addScaledVector(dir, 15).addScaledVector(V(dir.y, -dir.x, 0), s * 1.6);
  }
  // świecące rysy w siedzisku i koral w szparach
  for (const [x, y, h, r] of [[-3.2, 4.2, 3.4, .3], [1.6, 3.6, 2.8, -.25], [4.1, 5.0, 2.0, .4]]) add(B(.14, h, .1), glow, x, y, 4.42, 0, 0, r).castShadow = false;
  for (const [x, y, z, s] of [[-4.5, 10, -3.6, 1], [4.8, 11, -3.6, -1], [-1.5, 2.2, 4.6, 1]]) for (let j = 0; j < 4; j++) { const L = 2.6 - j * .4, a = s * (.3 + j * .35) * (j % 2 ? -1 : 1); const c = add(new THREE.CylinderGeometry(.12, .22, L, 6), koral, x + Math.sin(a) * L * .4, y + j * .9 + L * .4, z, 0, 0, -a); c.castShadow = false; }
  g.userData = { fan, mats: [dark, steel, iron, gold, wood, koral, glow] };
  return g;
}
