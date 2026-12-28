import * as THREE from 'three';
import { play, hush } from './audio.js?v=a45a8ec4';
import { CHARGE } from './spells.js?v=a45a8ec4';
import { bladeTrail } from './smuga.js?v=a45a8ec4';
import { perFrame } from './iskry.js?v=a45a8ec4';
import { Popis, FIRE } from './popis.js?v=a45a8ec4';
import { ZLOTO } from './popis_ruchy.js?v=a45a8ec4';
import { ZAR, probki, iskry } from './rysy.js?v=a45a8ec4';
import { widmo } from './rift.js?v=a45a8ec4';
import { Ruch, loadRuch } from './mag_ruch.js?v=a45a8ec4';

/**
 * Walka wręcz maga w złotej sali Zatopionego Króla (faza II, gdy obaj są w tym samym, złotym świecie). Bronią jest Ostrze odbicia.
 * Każdy ruch ma zamach, cios, dokończenie i powrót: po ostatnim ciosie bez kontynuacji mag płynnie wraca do zwykłej postawy.
 * Ruchy:
 *   LPM klikany        combo czterech ciosów (cięcie, cięcie z odwrotu, pchnięcie, młyn z góry)
 *   LPM trzymany       po ciosie ładuje wybicie; puszczone w złotym błysku jest idealne
 *   Shift, potem LPM   cięcie z rozdarcia: mag wychodzi ze zrywu szerokim cięciem i doskakuje
 *   w powietrzu LPM    spadające ostrze: wbija się w posadzkę, fala uderza dookoła
 *   S + LPM            Wzlot: cięcie od dołu, mag wylatuje w górę razem z ostrzem (potem combo w powietrzu)
 *   w powietrzu LPM    trzy ciosy w locie (dwa cięcia i wir), mag wisi, póki tnie; czwarte albo S+LPM: spadające ostrze
 *   LPM, LPM, pauza, LPM  Grad: seria pchnięć, póki LPM jest wciśnięty albo klikany, na koniec długie pchnięcie
 *   W + LPM z daleka   Doskok: przelot do Króla z pchnięciem
 *   Spacja w ciosie    skok przerywa cios (z ziemi prosto w combo w powietrzu)
 * Rytm walki: trafienia różnymi ruchami podnoszą rangę (Rysa … Siedem Kaźni), powtarzanie jednego ruchu mniej, trafienie maga zrzuca o dwie;
 * im wyższa ranga, tym szybciej ładuje się Siedem Kaźni.
 *   odbicie, potem LPM kontra: błyskawiczne pchnięcie za odbitym ciosem Króla
 * Zaklęcia w złotej sali milczą, a Q/E/R to techniki ostrza (TECH, z własnym odnowieniem):
 *   Q ogniste widma    cięcie, a trzy widma maga wstają z ognia wokół Króla i tną po kolei, ostatnie z tyłu
 *   E wir ognia        trzy obroty z wyciągniętym ostrzem, pięć trafień dookoła i uderzenie z góry, mocno wytrąca z równowagi
 *   R przebicie        przyczajenie, przelot na wylot przez Króla (nietykalny), lont na posadzce wybucha słupami ognia
 */
const REACH = 2.3;      // tyle ostrze sięga przed maga
const CHAIN = .45;      // tyle po ciosie można kliknąć, żeby combo szło dalej
const REC = .34;        // powrót do zwykłej postawy po ciosie
const WAIT = 1.2;       // tyle czeka zapamiętane kliknięcie combo
const AFTER_DASH = .3;  // okno na cięcie po zrywie
const RIPOSTE = .9;     // okno na kontrę po odbiciu
const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const BLADE = [[.45, .16, 1.1], [1.6, .9, 3.3]], BLADE_GOLD = [[1.4, .85, .25], [2.8, 2.3, 1.3]]; // smuga przy starych animacjach: fiolet, przy idealnym i złotym ciosie złoto
const TAU = Math.PI * 2, { clamp, smoothstep: sm, lerp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GOLD = [4.5, 3, .8];

// nogi: [udo, kolano] lewej i prawej
const LEG = {
  wykrok: [[.55, .62], [-.38, .32]], szeroko: [[.4, .62], [-.34, .55]], wypad: [[.92, .85], [-.62, .16]], tyl: [[-.22, .42], [.52, .78]],
  przysiad: [[.8, 1.4], [.12, 1.3]], prosto: [[.24, .3], [-.12, .22]],
};
// pozy: r = prawa ręka [bark w przód, bark w bok, łokieć, ostrze w przód, ostrze w poprzek], l = lewa [przód, bok, łokieć], tw = skręt tułowia (+ w lewo), bend = pochylenie, g = nogi
const Q = (r, l, tw, bend, g = 'wykrok') => ({ r: [r[0], r[1], Math.max(r[2], .32), r[3], r[4]], l, tw, bend, g: LEG[g] }); // łokieć nigdy całkiem prosty: w chwycie oburącz ręce zostają sprężyste
const P = {
  c1w: Q([1.05, .35, .45, -1.4, -.75], [.65, -.45, 1.05], -1.2, .08), c1h: Q([1.25, -.05, .2, -1.5, .5], [-.45, -.75, .45], .95, .2), c1f: Q([1.0, -.25, .4, -1.6, .85], [-.5, -.8, .55], 1.3, .16),
  c2w: Q([1.2, -.1, .5, -1.45, .75], [.25, -.5, 1.1], 1.15, .06), c2h: Q([1.15, .45, .2, -1.5, -.55], [-.25, -.85, .55], -.95, .18), c2f: Q([.95, .62, .4, -1.6, -.85], [-.3, -.9, .62], -1.3, .14),
  c3w: Q([.1, .35, 1.75, -1.5, 0], [.95, -.3, 1.25], -.55, -.1, 'szeroko'), c3h: Q([1.5, .02, .04, -1.55, 0], [-.55, -.6, .45], .28, .32, 'wypad'), c3f: Q([1.42, .02, .1, -1.5, 0], [-.6, -.62, .55], .32, .3, 'wypad'),
  c4w: Q([2.8, .12, .45, .45, 0], [2.35, -.12, .6], -.2, -.34, 'prosto'), c4h: Q([1.0, .05, .14, -2.35, 0], [.85, -.12, .45], 0, .52), c4f: Q([.75, .05, .22, -2.6, 0], [.62, -.1, .55], .05, .58, 'przysiad'),
  hw: Q([-.25, .55, .5, -2.5, -.5], [.55, -.5, .95], -.9, .16, 'szeroko'), hh: Q([2.55, -.12, .25, -.45, .3], [-.35, -.95, .5], .6, -.22, 'prosto'), hf: Q([2.4, -.15, .4, -.3, .35], [-.4, -.95, .6], .7, -.18, 'prosto'),
  // cięcie z rozdarcia: nisko, ostrze daleko z tyłu, potem szeroki łuk na wypadzie
  dw: Q([.25, .65, .55, -1.65, -1.0], [.9, -.35, 1.0], -1.35, .38, 'przysiad'), dh: Q([1.2, -.12, .18, -1.5, .75], [-.6, -.8, .4], 1.15, .28, 'wypad'), df: Q([.95, -.3, .4, -1.6, 1.0], [-.65, -.85, .5], 1.55, .22, 'wypad'),
  // spadające ostrze: w locie nad głową sztychem w dół, po upadku wbite w posadzkę
  aw: Q([2.9, .1, .5, .6, 0], [2.5, -.1, .55], -.1, -.4, 'prosto'), ah: Q([.95, .05, .1, -3.0, 0], [.9, -.1, .35], 0, .78, 'przysiad'), af: Q([.8, .05, .18, -3.05, 0], [.75, -.1, .45], 0, .72, 'przysiad'),
  // odskok: ostrze nisko z boku, cięcie w górę i ciało odchyla się do tyłu
  bw: Q([.15, .5, .95, -1.35, -.65], [.6, -.45, 1.0], -.75, .25, 'szeroko'), bh: Q([2.25, -.08, .3, -.35, .45], [-.3, -.9, .55], .55, -.3, 'tyl'), bf: Q([2.1, -.1, .4, -.25, .5], [-.35, -.9, .65], .6, -.26, 'tyl'),
  // kontra: ostrze cofnięte przy biodrze, potem najdłuższe pchnięcie
  rw: Q([-.05, .4, 1.85, -1.5, 0], [1.05, -.3, 1.3], -.7, .05, 'szeroko'), rh: Q([1.58, 0, 0, -1.57, 0], [-.7, -.55, .4], .38, .42, 'wypad'), rf: Q([1.5, 0, .05, -1.52, 0], [-.72, -.58, .5], .42, .4, 'wypad'),
};
// ruchy: dur, wind = do kiedy trwa zamach, at = moment trafienia (części czasu), obrażenia, równowaga, smuga (h poziomo, v pionowo, t pchnięcie)
const STRIKES = [
  { w: P.c1w, h: P.c1h, f: P.c1f, grip: 0, dur: .38, wind: .3, at: .47, dmg: 25, poise: 2, fx: 'h', arc: [-1.25, 1.1] },
  { w: P.c2w, h: P.c2h, f: P.c2f, grip: 0, dur: .38, wind: .3, at: .47, dmg: 25, poise: 2, fx: 'h', arc: [1.25, -1.1] },
  { w: P.c3w, h: P.c3h, f: P.c3f, dur: .42, wind: .36, at: .5, dmg: 31, poise: 3, fx: 't', step: 1.4 },
  { w: P.c4w, h: P.c4h, f: P.c4f, dur: .62, wind: .45, at: .6, dmg: 52, poise: 9, fx: 'v', big: true, ring: true },
];
/**
 * Combo w nowym systemie animacji (mag_ruch.js): te same cztery kliknięcia, ale mag walczy całym ciałem. link: od kiedy może wejść następny cios, till: do kiedy trwa krok za ciosem,
 * quake: finał bije dookoła na tyle metrów,
 * pre: uderzenie przed samym ostrzem (ogień z lewej dłoni), sides: odbicia ostrza, które wychodzą z boków po pchnięciu, rifts: z finału wychodzą trzy kręgi płomieni, każdy z własnym trafieniem (popis.js).
 */
const COMBO = [
  { ...STRIKES[0], dur: .46, wind: .3, at: .50, dmg: 22, poise: 2, wide: true, step: .95, till: .52, link: .64, pre: { at: .2, dmg: 8 }, look: 'obrot' },
  { ...STRIKES[1], dur: .46, wind: .3, at: .52, dmg: 28, poise: 2, fx: 'v', step: .75, till: .54, link: .66, look: 'zza plecow' },
  { ...STRIKES[2], dur: .52, wind: .34, at: .52, dmg: 24, poise: 3, step: 1.4, till: .56, link: .68, sides: { dmg: 7, at: [.07, .12] }, look: 'wyrwa' },
  { ...STRIKES[3], dur: .92, wind: .3, at: .54, dmg: 60, poise: 9, step: 1.5, till: .54, quake: 4.4, look: 'final' },
];
// w złotej sali nie ma zaklęć, więc ostrze bije mocniej niż kule z zaklęciami w toni (za cenę walki pod samym Królem)
const HEAVY = { w: P.hw, h: P.hh, f: P.hf, dur: .5, wind: .12, at: .3, dmg: 32, poise: 6, fx: 'v', up: true, clip: 'wybicie' };
const DASHCUT = { grip: 0, w: P.dw, h: P.dh, f: P.df, dur: .44, wind: .25, at: .45, dmg: 34, poise: 4, fx: 'h', arc: [-1.7, 1.6], wide: true, lunge: 4.5, next: 1, clip: 'zrywc', name: 'Cięcie z rozdarcia' };
const AIR = { w: P.aw, h: P.ah, f: P.af, dur: .36, wind: 0, at: .02, dmg: 40, poise: 8, fx: 'v', big: true, shock: 3.8, air: true, next: 1, clip: 'spad', name: 'Spadające ostrze' };
const BACK = { w: P.bw, h: P.bh, f: P.bf, dur: .46, wind: .22, at: .4, dmg: 18, poise: 2, fx: 'v', up: true, hop: 4.5, next: 0, name: 'Odskok z cięciem' };
// techniki ostrza (Q/E/R w złotej sali)
P.ew = Q([.4, .6, .6, -1.55, -1.1], [.8, -.4, 1.0], -1.0, .2, 'szeroko'); P.eh = Q([1.35, -.25, .15, -1.45, .9], [-.4, -.8, .45], .7, .22, 'wypad'); P.ef = Q([1.15, -.35, .35, -1.55, 1.0], [-.45, -.85, .55], 1.0, .18, 'wypad');
P.ww = Q([.6, .7, .5, -1.5, -1.25], [.9, -.3, .9], -1.3, .3, 'przysiad'); P.wh = Q([1.5, .1, .08, -1.5, 1.35], [-.9, -.7, .25], 0, .12, 'szeroko'); P.wf = Q([1.2, .0, .3, -1.6, 1.0], [-.5, -.8, .5], .3, .16, 'szeroko');
P.pw = Q([-.2, .45, 1.95, -1.5, 0], [1.15, -.25, 1.35], -.8, .42, 'przysiad');
const ECHO = { grip: 0, w: P.ew, h: P.eh, f: P.ef, dur: .46, wind: .3, at: .48, dmg: 28, poise: 3, fx: 'h', arc: [-1.4, 1.2], echo: true, tech: 0, clip: 'widma', name: 'Ogniste widma' };
const WHIRL = { grip: 0, w: P.ww, h: P.wh, f: P.wf, dur: 1.2, wind: .18, at: 9, dmg: 11, poise: 3, vortex: true, reach: 3.6, tech: 1, clip: 'wir', name: 'Wir ognia' };
const PIERCE = { grip: 0, w: P.pw, h: P.rh, f: P.rf, dur: 1.0, wind: .3, at: 9, swing: .34, dmg: 15, poise: 4, big: true, pierce: true, tech: 2, clip: 'przeb', name: 'Przebicie' };
const EDGE = 27; // tak daleko od środka areny może skończyć się Przebicie
export const TECH = [
  { name: 'Ogniste widma', key: 'Q', cd: 7, color: '#c9a2ff', move: ECHO, icon: '<path d="M10 19 30 5M5 21h30"/><path d="M10 23l20 14" stroke-dasharray="3 3"/>' },
  { name: 'Wir ognia', key: 'E', cd: 9, color: '#a884ff', move: WHIRL, icon: '<path d="M20 32a12 12 0 1 1 12-12M20 26a6 6 0 1 1 6-6M32 20l4-4M32 20l-5-2"/>' },
  { name: 'Przebicie', key: 'R', cd: 14, color: '#e6b8ff', move: PIERCE, icon: '<circle cx="21" cy="20" r="7"/><path d="M3 20h33M30 14l6 6-6 6"/>' },
];
const COUNTER = { w: P.rw, h: P.rh, f: P.rf, dur: .4, wind: .3, at: .45, dmg: 70, poise: 14, fx: 't', big: true, gold: true, lunge: 8, step: 1.2, next: 3, clip: 'kontra', name: 'Kontra' };
// Wzlot: ostrze nisko z tyłu, cięcie od dołu nad głowę, a mag leci w górę razem z nim
const WZLOT = { w: P.bw, h: P.bh, f: P.bf, dur: .5, wind: .3, at: .42, dmg: 26, poise: 5, fx: 'v', up: true, rise: 15, step: .5, next: 0, clip: 'wzlot', name: 'Wzlot' };
// combo w powietrzu: dwa cięcia i obrót; mag wisi w powietrzu, póki tnie
const AIRS = [
  { w: P.c1w, h: P.c1h, f: P.c1f, grip: 0, dur: .34, wind: .25, at: .45, dmg: 20, poise: 2, fx: 'h', arc: [-1.25, 1.1], aerial: true, clip: 'lot1', name: 'Cięcie w locie' },
  { w: P.c2w, h: P.c2h, f: P.c2f, grip: 0, dur: .34, wind: .25, at: .45, dmg: 20, poise: 2, fx: 'h', arc: [1.25, -1.1], aerial: true, clip: 'lot2', name: 'Odwrót w locie' },
  { w: P.ww, h: P.wh, f: P.wf, grip: 0, dur: .5, wind: .18, at: 9, swing: .3, dmg: 15, poise: 3, spin: 1, ticks: [.42, .68], reach: 3.2, aerial: true, clip: 'lot3', name: 'Wir w locie' },
];
// Grad: po dwóch ciosach i pauzie seria pchnięć, póki LPM jest wciśnięty albo klikany, na koniec długie pchnięcie
const GRAD = { w: P.c3w, h: P.rh, f: P.rf, dur: .45, wind: .12, at: .5, dmg: 34, poise: 7, fx: 't', big: true, flurry: true, step: 1.2, next: 0, clip: 'grad', name: 'Grad' };
// Doskok: W + LPM z daleka: przelot do Króla z pchnięciem
const DOSKOK = { w: P.rw, h: P.rh, f: P.rf, dur: .5, wind: .16, at: .55, dmg: 30, poise: 4, fx: 't', lunge: 13, step: 1, next: 1, clip: 'doskok', name: 'Doskok' };
// Rytm walki: progi punktów i nazwy rang
const RANKS = [[30, 'Rysa'], [100, 'Cięcie'], [190, 'Pęknięcie'], [290, 'Burza'], [400, 'Szał'], [520, 'Rzeź'], [650, 'Siedem Kaźni']];

const RUCHY = { widma: 'widma', wir: 'wir', przeb: 'przeb', zrywc: 'zrywc', spad: '', kontra: 'kontra', wzlot: 'wzlot', lot1: 'lot1', lot2: 'lot2', lot3: 'lot3', grad: '', doskok: 'doskok' }; // dźwięk całego ruchu, liczony tak, że najgłośniej jest w chwili trafienia; pusty: ruch gra swoje dźwięki po kolei
const comboAt = (s) => Math.max(STRIKES.indexOf(s), COMBO.indexOf(s)); // który to cios combo; -1: inny ruch

export class Melee {
  constructor(G) { this.G = G; this.show = new Popis(this); this.more = []; this.nr = 0; this.reset(); }

  reset() {
    this.stop(); this.show.clear(); this.stock(); this.later = []; this.next = 0; this.hintShown = false; this.tcd = [0, 0, 0]; this.airNext = 0; this.mode3 = null; this.lastI = -1; this.lastEnd = -9;
    this.st = { pts: 0, hist: [], last: -9, tier: 0, hurt: false };
  }

  /** Kończy cios bez śladu: znikają widma, a zaplanowane trafienia przerwanej techniki przepadają. Technika już skończona dokańcza swoje. */
  stop() {
    this.cisza(); this.rig?.free(); this.byRig = false; this.show.end(); this.more = [];
   
    if (this.cur || this.shades?.length) this.later = [];
    for (const g of this.shades ?? []) g.m.parent?.remove(g.m); this.shades = []; this.tape = null;
    this.cur = this.rec = this.queued = this.queuedTech = null; this.charging = this.dashBuf = false; this.charge = this.chainT = this.afterDash = this.riposte = 0;
    const p = this.G.player; if (p) p.mPose = p.mFace = p.mSlow = null;
  }
  /** Dźwięk ruchu: gaśnie razem z nim, gdy coś go przerwie. */
  glos(name) { const v = play(name); if (v) (this.voices ??= []).push(v); }
  /** Ogień wchodzi w ostrze przy trzymanym LPM; milknie, gdy zaczyna się cios. */
  ladunek() { this.charge0 = true; this.glos('ostrzy'); }
  /** Przerwany ruch milknie. Cios, który już trafił, wybrzmiewa do końca. */
  cisza(all = !this.cur?.hit) { if (all) for (const v of this.voices ?? []) hush(v, .025); this.voices = []; }
  /** Czy pozostałe ruchy ostrza też grają na nowym systemie (pozy: modele/mag_ostrze.py). */
  get neu() { const R = this.rig; return !!(R?.moves && R.czar?.on && R.czar.E); }
  /** Który ruch ostrza spoza combo gra teraz i jaka jego chwila: [klip, sekundy]; null: żaden. Układa go mag_czar.js, a ogień dokłada popis.js. Klatka liczy się przed zasadami, stąd dt. */
  now(dt) {
    const C = this.cur; if (!this.byRig) return null; if (!C) return this.charging ? ['ostrzy', this.charge + dt] : null; const s = C.s; if (!s.clip) return null;
    if (s.air) return C.landed ? ['wbicie', C.t + dt] : ['spad', (C.fall || 0) + dt]; return s.flurry && C.fin != null ? ['gradk', C.t - C.fin + dt] : [s.clip, C.t + dt];
  }
  /** Nowy system animacji (mag_ruch.js), jeśli włączony; zasady ciosu są te same. */
  get rig() { const R = this.G.player?.ruch; return R?.on ? R : null; }
  /** Cztery ciosy combo w wersji, którą teraz gra mag. */
  get strikes() { return this.rig ? COMBO : STRIKES; }
  /** Pauza: ładowane wybicie przepada, ostrze wraca do postawy. */
  drop() { if (!this.charging) return; this.cisza(); this.charging = false; this.charge = 0; this.endPose(HEAVY.w); }

  /** Czy LPM jest teraz bronią do zwarcia: mag jest w złotej sali (tam kul nie ma w ogóle). */
  on() {
    const { player: p, boss: B, world } = this.G, T = world?.tafla;
    if (B?.twoWorlds && B.phase >= 3) { this.mode3 ??= this.near(9) ? 'blade' : 'staff'; this.close3 = this.mode3 === 'blade' && B.hp > 0 && !p.dive && !p.held; return this.close3; } // faza III: gracz sam wybiera ostrze albo kostur (C)
    return !!(T?.on && T.here === 'gold' && B?.twoWorlds && !p.dive && !p.held);
  }
  /** Faza II: w złotej sali i w czasie nurka w taflę kule i zaklęcia milczą także wtedy, gdy ostrze akurat nie działa. */
  mute() { const { player: p, boss: B, world } = this.G, T = world?.tafla; return !!(T?.on && B?.twoWorlds && B.phase < 3 && (T.here === 'gold' || p.dive)) && !this.on(); }
  /** Faza III: C (albo środkowy przycisk myszy) przełącza ostrze i kostur. Wołane co klatkę z zaklęć, także w czasie ładowania strzału. */
  toggle3(input) {
    const { boss: B, player: p, hud, spells } = this.G; if (!B?.twoWorlds || B.phase < 3 || B.hp <= 0 || !input.pressed('KeyC', 'Mouse1')) return;
    this.mode3 = this.on() ? 'staff' : 'blade'; this.cancel(); this.rec = null; p.mPose = null; if (spells) { spells.charging = false; spells.charge = 0; }
    hud.number(p.center.clone().setY(p.pos.y + 2.4), this.mode3 === 'blade' ? 'Ostrze' : 'Kostur', this.mode3 === 'blade' ? '#c9a2ff' : '#ffd27a'); play('gotowe');
    iskry(this.G, p.staffTip(), { n: 20, speed: 5, up: 2, size: .16, life: .4 }); this.on();
  }
  /** Król jest po tej samej stronie tafli i można do niego doskoczyć. */
  near(far = 7.5) { const { player: p, boss: B } = this.G; return !B.away && B.hp > 0 && Math.hypot(B.pos.x - p.pos.x, B.pos.z - p.pos.z) - B.body < far; }

  /** Zwraca true, gdy LPM obsłużyło ostrze (wtedy kule nie lecą). */
  update(dt, input) {
    const { player: p, hud } = this.G, on = this.on(), live = this.cur || this.charging || on;
    this.chainT -= dt; this.afterDash -= dt; this.riposte -= dt; for (let i = 0; i < 3; i++) this.tcd[i] = Math.max(0, this.tcd[i] - dt);
    this.updateLater(dt); this.updateShades(dt); this.updateTrail(dt); this.updateStyle(dt);
    if (p.grounded && !this.cur) this.airNext = 0;
    if (!live) { this.recover(dt, input); p.mSlow = null; return false; }
    if (!this.hintShown) { this.hintShown = true; hud.attack('Złota sala: ostrze. S+LPM wzlot, LPM w locie, pauza w combo = Grad, W+LPM doskok, Shift+LPM, Q/E/R. Mieszaj ruchy: rośnie Rytm walki', 7); }
    // udane odbicie otwiera okno na kontrę
    if (p.riposteT > 0) { play('zgrzyt'); this.riposte = RIPOSTE; p.riposteT = 0; this.styleAdd('Odbicie', 50); if (this.near(9)) hud.number(p.center.clone().setY(p.pos.y + 2.6), 'LPM: kontra!', '#ffd27a', true); }
    if (this.riposte > 0 && !this.rig && Math.random() < dt * 40) this.G.fx.burst(p.staffTip(), { n: 2, color: GOLD, speed: 1.5, size: .2, life: .3 }); /* w oknie kontry ostrze iskrzy złotem, a w nowym systemie pali się na złoto (popis.js) */
    if (p.dashT > 0) { this.afterDash = AFTER_DASH; if (input.pressed('Mouse0')) this.dashBuf = true; if (this.cur || this.charging) this.cancel(); return true; }
    if (p.parryT > 0 || p.hurtT > .25 || p.dive) { this.cancel(); return true; } // odbicie i trafienie przerywają cios
    const press = input.pressed('Mouse0') || (this.dashBuf && this.afterDash > 0);
    if (this.dashBuf && this.afterDash <= 0) this.dashBuf = false;
    if (this.cur) {
      if (press) for (let i = Math.max(1, input.clicks ?? 1); i--;) this.remember(this.pick(input, true));
      this.step(dt, input);
    } else if (this.charging) {
      this.charge += dt; p.cast(); this.pose(HEAVY.w, 26); this.aim(18, dt);
      if (this.charge - dt < CHARGE.from && this.charge >= CHARGE.from) { play('gotowe'); if (!this.byRig) this.G.fx.burst(p.staffTip(), { n: 16, color: GOLD, speed: 4, size: .32, life: .3 }); }
      if (!input.fire) { const c = this.charge; this.charging = false; this.charge = 0; if (c >= CHARGE.tap) this.start(HEAVY, c >= CHARGE.from && c <= CHARGE.to); else { this.cisza(); this.endPose(HEAVY.w); } }
    } else if (press) {
      this.start(this.pick(input, false)); if (this.cur?.i >= 0) for (let i = (input.clicks ?? 1) - 1; i-- > 0;) this.remember(this.pick(input, true)); // kilka kliknięć w jednej klatce to nadal kilka ciosów
    } else this.recover(dt, input);
    return true;
  }

  /** Q/E/R w złotej sali: technika ostrza. Przerywa dokończenie ciosu, ale nie sam cios przed trafieniem. false: teraz się nie da (spells.js jeszcze chwilę pamięta klawisz). */
  tech(i) {
    const T = TECH[i], C = this.cur, { hud } = this.G;
    if (!T || !this.on()) return false;
    if (this.tcd[i] > 0) return false;
    if (C && !C.hit && C.landed) { this.queuedTech = i; return true; }
    if (C && !C.landed) return false; // spadające ostrze już leci w dół
    this.cur = null; this.charging = false; this.charge = 0; this.tcd[i] = T.cd; { const sp = this.G.spells, sid = sp?.hand[i]?.id; if (this.G.boss.phase >= 3 && sid) sp.cds[sid] = Math.max(sp.cds[sid], T.cd); } /* faza III: technika i zaklęcie pod tym samym klawiszem mają wspólne odnowienie */ this.start(T.move); hud.number(this.G.player.center.clone().setY(this.G.player.pos.y + 2.5), T.name, T.color);
    return true;
  }

  /**
   * Kliknięcie w trakcie ciosu. Szybkie kliknięcia liczą się po kolei, a nie jako jedno: trzy naraz to trzy następne ciosy, więc czwarty wchodzi zawsze.
   * Kliknięcie czeka najwyżej WAIT sekund. Po finale liczy się dopiero to, które przyszło pod koniec.
   */
  remember(s) {
    const C = this.cur, i = comboAt(s), last = STRIKES.length - 1; if (i >= 0 && C.i === last && C.t < C.s.dur * .7) return;
    if (i < 0 || C.i < 0 || comboAt(this.queued) < 0) { this.queued = s; return; }
    if (this.more.length < last - comboAt(this.queued)) this.more.push(this.G.time + WAIT);
  }
  /** Który ruch wychodzi z tego kliknięcia. */
  pick(input, during) {
    const p = this.G.player;
    if (this.riposte > 0 && this.near(9)) { this.riposte = 0; return COUNTER; }
    if (this.dashBuf || this.afterDash > 0 && !during) { this.dashBuf = false; this.afterDash = 0; return DASHCUT; }
    if (!p.grounded && p.pos.y > .6) return input.down('KeyS') || this.airNext >= AIRS.length ? AIR : AIRS[this.airNext]; // posadzka złotej sali leży na zerze
    if (during) return this.strikes[this.next];
    if (input.down('KeyS')) return WZLOT;
    if (input.down('KeyW') && !this.near(5) && this.near(16)) return DOSKOK;
    const gap = this.G.time - this.lastEnd; if (this.lastI === 1 && gap > .2 && gap < .95) return GRAD; // pauza po drugim ciosie zmienia combo
    return this.strikes[this.chainT > 0 ? this.next : 0];
  }

  start(s, perfect = false) {
    const p = this.G.player; this.cur = { s, t: 0, hit: false, perfect, i: comboAt(s), landed: !s.air, tick: 0, airTech: s.tech != null && !p.grounded && (p.pos.y > .6 || p.vel.y > 5) }; this.queued = null; this.rec = null;
    { const R = this.rig, neu = this.neu && !!s.clip; this.nr++; this.byRig = !!R && this.cur.i >= 0 || neu; if (neu) { R.free(.1, .1); this.show.go(); } else if (this.byRig) { R.strike(this.cur.i, this.near()); this.show.start(this.cur.i); } else { R?.free(.1, .1); this.show.end(); } }
    if (s.echo) this.echoStart(s);
    if (s.next !== undefined) this.next = s.next; else if (this.cur.i >= 0) this.next = (this.cur.i + 1) % STRIKES.length;
    while (this.more.length && this.more[0] < this.G.time) this.more.shift(); if (this.cur.i < 0 || this.cur.i === STRIKES.length - 1) this.more = []; else if (this.more.length) { this.more.shift(); this.queued = this.strikes[this.next]; } // następne z zapamiętanych kliknięć
    this.aim(0, 0, true); p.cast(s.dur); if (this.charge0) this.cisza(true); this.charge0 = false; this.voices = []; { const c = this.cur.i, z = !this.byRig ? 'miecz' : c >= 0 ? 'c' + (c + 1) : s === HEAVY ? perfect ? 'wybicieZ' : 'wybicie' : RUCHY[s.clip]; if (z) this.glos(z); }
    if (s.gold) { if (!this.byRig) iskry(this.G, p.staffTip(), { n: 20, speed: 6, size: .2, life: .3, pal: ZLOTO }); this.G.hitstop(.05); }
    if (s.hop) { p.vel.y = Math.max(p.vel.y, 5.5); p.grounded = false; }
    if (s.aerial) { this.airNext++; p.vel.y = Math.max(p.vel.y, 4); } else if (s === AIR) this.airNext = 9;
    if (s.lunge && s !== COUNTER && !this.byRig) iskry(this.G, p.center, { n: 16, speed: 6, size: .18, life: .3 });
  }

  cancel() { this.cisza(); this.rig?.free(); this.show.end(); this.more = []; this.cur = null; this.charging = false; this.charge = 0; this.queued = null; this.chainT = 0; const p = this.G.player; p.mSlow = null; this.rec = p.mPose ? { f: p.mPose, t: REC * .4 } : null; }

  /** Twarz w stronę Króla (od razu przy starcie ciosu, potem dobiera się płynnie). */
  aim(rate, dt, now = false) {
    const { player: p, boss: B } = this.G; if (!this.near(this.cur?.s.pierce ? 99 : 7.5)) { if (now || p.mFace == null) p.mFace = this.G.yaw; return; } // Król daleko albo po drugiej stronie: cios tam, gdzie patrzy kamera
    const f = Math.atan2(-(B.pos.x - p.pos.x), -(B.pos.z - p.pos.z));
    if (now || p.mFace == null) p.mFace = f; else p.mFace += Math.atan2(Math.sin(f - p.mFace), Math.cos(f - p.mFace)) * (1 - Math.exp(-rate * dt));
  }

  pose(q, k, w = 1) { const C = this.cur; this.G.player.mPose = { r: q.r, l: q.l, tw: q.tw, bend: q.bend, g: q.g, k, w, rig: this.byRig, grip: C ? C.grip ?? C.s.grip ?? 1 : this.recGrip ?? 1 }; } // grip: 1 oburącz, 0 jedną ręką
  /** Poza pomiędzy dwiema innymi (k od 0 do 1). */
  mix(a, b, k) {
    const m = (x, y) => x.map((v, i) => v + (y[i] - v) * k);
    return { r: m(a.r, b.r), l: m(a.l, b.l), tw: lerp(a.tw, b.tw, k), bend: lerp(a.bend, b.bend, k), g: [m(a.g[0], b.g[0]), m(a.g[1], b.g[1])] };
  }
  endPose(f) { this.recGrip = this.cur?.s.grip ?? this.lastGrip ?? 1; this.rec = { f, t: 0 }; }
  /**
   * Poza w trakcie cięcia, łańcuchem jak bicz: nogi i biodra ruszają pierwsze, potem tułów i wolna ręka, bark, łokieć,
   * a ostrze dochodzi ostatnie i lekko przelatuje cel (dokończenie je cofa). k od 0 do 1.
   */
  chain(a, b, k) {
    const c = (x) => clamp(x, 0, 1), e = (x) => x * x * (3 - 2 * x), over = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
    const kl = e(c(k * 1.7)), kt = e(c(k * 1.4)), ks = e(c(k * 1.15 - .05)), ke = e(c(k * 1.1 - .1)), kb = over(c(k * 1.2 - .2));
    const L = (x, y, q) => x + (y - x) * q;
    return { r: [L(a.r[0], b.r[0], ks), L(a.r[1], b.r[1], ks), L(a.r[2], b.r[2], ke), L(a.r[3], b.r[3], kb), L(a.r[4], b.r[4], kb)], l: a.l.map((v, i) => L(v, b.l[i], kt)),
      tw: L(a.tw, b.tw, kt), bend: L(a.bend, b.bend, kt), g: [a.g[0].map((v, i) => L(v, b.g[0][i], kl)), a.g[1].map((v, i) => L(v, b.g[1][i], kl))] };
  }

  /** Po ciosie: poza gaśnie do zwykłej postawy (szybciej, gdy gracz rusza). */
  recover(dt, input) {
    const p = this.G.player, R = this.rec;
    if (!R) { p.mPose = null; if (!this.cur && !this.charging) p.mFace = null; return; }
    const moving = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((c) => input.down(c));
    R.t += dt * (moving ? 2.6 : 1); const w = 1 - sm(R.t / REC, 0, 1);
    if (w <= .001) { this.rec = null; p.mPose = p.mFace = null; p.mSlow = null; return; }
    this.pose(R.f, 22, w); if (this.near()) this.aim(8, dt);
  }

  step(dt, input) {
    const { player: p, boss: B } = this.G, C = this.cur, s = C.s;
    if (!C.landed) { // spadające ostrze: krótkie zawiśnięcie, potem w dół, aż do posadzki
      C.fall = (C.fall || 0) + dt; this.pose(C.fall < .13 ? s.w : s.h, C.fall < .13 ? 40 : 70); this.aim(10, dt); p.mSlow = .5; // zawiśnięcie z ostrzem w górze, potem w dół sztychem pod sobą
      if (C.fall < .13) p.vel.y = Math.max(p.vel.y * .5, 1.5); else p.vel.y = Math.min(p.vel.y, -32);
      if (C.fall > .13 && this.near(9)) this.close(dt * 3, 1.2, .12);
      if (p.grounded && C.fall > .13) { C.landed = true; C.t = 0; } else if (C.fall > 1.6) { this.cancel(); }
      return;
    }
    if (s.flurry) return this.flurry(C, dt, input);
    if (s.vortex) return this.vortex(C, dt);
    if (!s.aerial && !s.rise && !s.hop && !C.airTech && !C.noAim && !p.grounded && p.vel.y > 5) { this.cisza(); return this.finish(C, true); } // skok przerywa cios
    C.t += dt; const u = C.t / s.dur;
    // zamach dochodzi do pozy zamachu, potem przyspiesza w cios i przelatuje w dokończenie
    const sw = s.swing ?? s.at; // kiedy ostrze dochodzi do pozy ciosu
    if (u < s.wind) this.pose(this.mix(s.w, s.h, -.16 * sm(u / s.wind, 0, 1)), 28); // zamach nie stoi: ciało dalej się napina, aż do wypuszczenia
    else if (u < sw) this.pose(this.chain(this.mix(s.w, s.h, -.16), s.h, sm((u - s.wind) / Math.max(.01, sw - s.wind), 0, 1) ** 1.25), 62);
    else this.pose(this.mix(s.h, s.f, sm((u - sw) / (1 - sw), 0, 1)), 34);
    if (s.spin && u >= s.wind) { C.face0 ??= p.mFace ?? p.face; p.mFace = C.face0 + s.spin * TAU * sm((u - s.wind) / (1 - s.wind), 0, 1); } // wir: całe ciało kręci się z ostrzem
    else if (!C.noAim) this.aim(14, dt);
    // tempo: w zamachu mag jeszcze idzie, w samym cięciu staje (krok robi cios), w dokończeniu płynnie wraca do biegu
    const hitU = hitAt(s); p.mSlow = u < s.wind ? .45 : u < hitU + .08 ? .12 : lerp(.12, .9, sm((u - hitU - .08) / Math.max(.05, 1 - hitU - .08), 0, 1));
    if (C.airTech && !s.pierce) p.vel.y = Math.max(p.vel.y, lerp(2.5, -2, u)); // technika w locie: mag wisi, póki ją wykonuje
    if (s.pierce && u < s.wind) { const q = perFrame(.7, dt); if (q && C.airTech) p.vel.y = Math.max(p.vel.y * .5 ** q, 0); }
    if (s.aerial) { p.mSlow = .35; p.vel.y = Math.max(p.vel.y, lerp(3, -3, u)); if (p.grounded && C.t > .06) return this.finish(C); } // w locie mag wisi, póki tnie
    if (s.ticks) while (C.tick < s.ticks.length && u >= s.ticks[C.tick]) { this.spinHit(s, C.tick); C.tick++; }
    if (s.pierce && u >= s.wind) this.pierce(C, s, dt);
    if (s.hop && u < .7) { // odskok: od Króla (albo do tyłu) w łuku
      const f = p.mFace ?? p.face, k = s.hop / (s.dur * .7) * dt; p.pos.x += Math.sin(f) * k; p.pos.z += Math.cos(f) * k;
    } else if (u < (C.lim ??= Math.min(s.at, s.ticks ? s.ticks[0] : 1, s.pierce ? 0 : 1))) {
      if (this.near(s.lunge ? s.lunge + 3 : 7.5)) this.close(Math.max(.05, s.dur * C.lim - C.t + dt), (s.step ?? 0), dt);
    }
    { const a0 = s.wind * .6, a1 = s.till ?? Math.min(1, hitAt(s) + .12); // bez Króla w zasięgu: krok za ciosem, płynnie (prędkość rośnie i gaśnie jak w prawdziwym kroku)
      if (u >= a0 && u < a1 && !s.air && !s.hop && !s.pierce && !s.ticks && !this.near(s.lunge ? s.lunge + 3 : 7.5)) { const f = p.mFace ?? p.face, k = (s.step ?? (s.big ? 1.1 : .75)) * Math.PI / 2 * Math.sin(Math.PI * (u - a0) / (a1 - a0)) / ((a1 - a0) * s.dur) * dt; p.pos.x -= Math.sin(f) * k; p.pos.z -= Math.cos(f) * k; } }
    if (s.rise && !C.rose && u >= s.at) { C.rose = true; p.vel.y = s.rise; p.grounded = false; p.coyote = 0; if (!this.byRig) iskry(this.G, p.pos.clone().setY(.2), { n: 20, speed: 6, up: 5, size: .18, life: .4 }); }
    if (s.pre && !C.pre && u >= s.pre.at) { C.pre = true; this.sweep(s.pre.dmg, 0, [1.4, 2.8, 4.2], [1.2, 1.8]); } // ogień z lewej dłoni sięga dalej niż ostrze i trafia przed nim
    if (!C.hit && u >= s.at) { C.hit = true; this.strike(C); if (this.queuedTech != null) { const i = this.queuedTech; this.queuedTech = null; this.tech(i); return; } }
    // dokończenie nie trzyma: kolejny cios wchodzi w nie wcześniej, a ruch po trafieniu od razu przechodzi w bieg
    const last = C.i === STRIKES.length - 1, chain = this.queued && !(last && comboAt(this.queued) >= 0) && u >= (s.link ?? Math.max(hitU + .2, .72));
    const walkOff = C.hit && !this.queued && this.queuedTech == null && !s.spin && u >= hitU + .16 && MOVES.some((c) => input.down(c)) && !(s === BACK && u < .7);
    if (u >= 1 || chain || walkOff) this.finish(C, walkOff);
  }

  /** Koniec ruchu: poza gaśnie do zwykłej postawy albo od razu zaczyna się następny cios z kolejki. */
  finish(C, walkOff) {
    const p = this.G.player, s = C.s; this.lastGrip = C.grip ?? s.grip ?? 1; this.cur = null; this.voices = []; p.mSlow = null; this.chainT = C.i === STRIKES.length - 1 ? 0 : CHAIN; this.lastI = C.i; this.lastEnd = this.G.time;
    this.endPose(C.t / s.dur < 1 ? this.mix(s.h, s.f, sm((C.t / s.dur - hitAt(s)) / (1 - hitAt(s)), 0, 1)) : s.f); if (walkOff) this.rec.t = REC * .25;
    let q = this.queued; this.queued = null;
    if (q && comboAt(q) >= 0 && !p.grounded && p.pos.y > .6) q = this.airNext >= AIRS.length ? AIR : AIRS[this.airNext]; // kliknięte jeszcze na ziemi, a mag już leci
    if (this.queuedTech != null) { const i = this.queuedTech; this.queuedTech = null; if (this.tech(i)) return; }
    if (q && !(C.i === STRIKES.length - 1 && comboAt(q) >= 0 && C.t < s.dur)) this.start(q); // po młynie combo zaczyna się od nowa dopiero po chwili
    else if (this.G.input.fire && s !== HEAVY && !s.air) { this.charging = true; this.charge = 0; this.byRig = this.neu; this.nr++; if (this.byRig) this.show.go(); } // trzymany LPM po ciosie: ładowanie wybicia
    if (!this.cur) { if (this.byRig && !this.charging) this.rig?.recover(); else this.rig?.free(); }
  }

  /** Grad: pchnięcia co 0,075 s, póki LPM jest wciśnięty albo klikany (najdłużej 1,6 s), potem długie pchnięcie na wypadzie. */
  flurry(C, dt, input) {
    const p = this.G.player, s = C.s; C.t += dt; this.aim(14, dt); p.mSlow = .15; if (input.pressed('Mouse0')) C.press = C.t;
    if (C.t < s.wind) { this.pose(P.c3w, 40); return; }
    const mash = input.fire || C.t - (C.press ?? 0) < .3;
    if (C.fin == null && (C.t > s.wind + 1.6 || !mash && C.t > s.wind + .35)) C.fin = C.t;
    if (this.near(7.5)) this.close(.2, s.step, dt);
    C.grip = C.fin == null ? 0 : 1;
    if (C.fin == null) {
      const ph = (C.t - s.wind) / .075; this.pose(this.mix(P.c3w, P.c3h, .55 + .45 * Math.sin(ph * Math.PI)), 90);
      if (C.t >= (C.next ??= s.wind)) {
        C.next += .075; const f = (p.mFace ?? p.face) + (Math.random() - .5) * .5, fwd = V(-Math.sin(f), 0, -Math.cos(f)), pts = [];
        for (const r of [1, 2, 3.2]) for (const y of [1.0, 1.7]) pts.push(p.pos.clone().addScaledVector(fwd, r).setY(p.pos.y + y + (Math.random() - .5) * .5));
        if (C.flip = !C.flip) { if (!this.byRig) slash(this.G, p.pos, f, { fx: 't' }, false); play('pchn'); } this.deal(pts, 6, 1, false, FIRE);
      }
      return;
    }
    const u = (C.t - C.fin) / s.dur; C.t2 = u;
    this.pose(u < .3 ? P.rw : u < .5 ? this.mix(P.rw, P.rh, sm((u - .3) / .2, 0, 1)) : this.mix(P.rh, P.rf, sm((u - .5) / .5, 0, 1)), u < .5 ? 60 : 40);
    if (!C.hit && u >= s.at) { C.hit = true; this.strike({ s, perfect: false, i: -1 }); if (!this.byRig) this.G.fx.light(p.center, 0x8a4cff, 30, .15); }
    if (u >= 1) { C.t = s.dur; this.finish(C); }
  }

  /** Rytm walki: punkty za trafienia, mniej za powtarzanie tego samego ruchu; ranga rośnie z punktami i opada bez trafień. */
  styleAdd(name, dmg) {
    const S = this.st, now = this.G.time, again = S.hist.at(-1) === name && now - S.last < .6, same = S.hist.filter((x) => x === name).length;
    if (!again) { S.hist.push(name); if (S.hist.length > 7) S.hist.shift(); }
    S.pts = Math.min(760, S.pts + (8 + dmg * .8) / (1 + same * .5) * (again ? .45 : 1)); S.last = now;
    if (S.tier) this.G.ult?.gain(S.tier * .05);
  }
  updateStyle(dt) {
    const S = this.st, p = this.G.player, hurt = p.hurtT > 0;
    if (hurt && !S.hurt) S.pts = S.tier > 2 ? RANKS[S.tier - 3][0] + 5 : 0; S.hurt = hurt; // trafiony mag spada o dwie rangi
    if (this.G.time - S.last > 1.4) S.pts = Math.max(0, S.pts - dt * (12 + S.tier * 7));
    const tier = RANKS.filter(([at]) => S.pts >= at).length;
    if (tier > S.tier && tier >= 3) { play(tier >= 6 ? 'perfect' : 'ready'); iskry(this.G, p.center, { n: 10 + tier * 4, speed: 7, up: 3, size: .18, life: .4, pal: tier >= 6 ? ZLOTO : ZAR }); }
    S.tier = tier;
  }
  /** Co pokazać w HUD: ranga, nazwa i postęp do następnej. */
  styleView() {
    const S = this.st; if (!S.tier) return null; const lo = RANKS[S.tier - 1][0], hi = RANKS[S.tier]?.[0] ?? 760;
    return { tier: S.tier, name: RANKS[S.tier - 1][1], k: clamp((S.pts - lo) / (hi - lo), 0, 1) };
  }

  /** Smuga za ostrzem: od końca zamachu do chwili po trafieniu (w wirze i przebiciu przez cały ruch). */
  updateTrail(dt) {
    const { player: p, scene } = this.G, C = this.cur; if (!p?.miecz || !scene) return;
    if (!this.trail) this.trail = bladeTrail(...BLADE, 16);
    if (this.trail.mesh.parent !== scene) scene.add(this.trail.mesh);
    let on = false;
    if (C && p.blade > .5 && !this.byRig) { const s = C.s, u = C.t / s.dur; on = C.landed ? u >= s.wind - .03 && u <= (s.ticks || s.pierce ? 1 : hitAt(s) + .3) : (C.fall ?? 0) > .1; }
    if (on && !C.trailSet) { C.trailSet = true; this.trail.color(...(C.perfect || C.s.gold || C.s.big ? BLADE_GOLD : BLADE)); }
    this.trail.update(on, p.miecz.localToWorld(V(.08, .45, 0)), p.bladeTip.getWorldPosition(V()), dt);
  }

  /** Doskok: w zamachu mag sam podchodzi na zasięg ostrza. */
  close(left, extra, dt) {
    const { player: p, boss: B } = this.G, dx = B.pos.x - p.pos.x, dz = B.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, gap = d - B.body - REACH * .75 - extra;
    if (gap > 0) { const m = Math.min(gap, Math.min(this.cur?.s.lunge > 9 ? 120 : 40, gap / left) * dt); p.pos.x += dx / d * m; p.pos.z += dz / d * m; }
  }

  /** Moment trafienia: smuga zawsze, obrażenia, gdy ostrze sięga Króla. */
  strike(C) {
    const { player: p, boss: B, fx, spells, hud, ult, score } = this.G, s = C.s, f = p.mFace ?? p.face, fwd = V(-Math.sin(f), 0, -Math.cos(f));
    const gold = C.perfect || s.gold;
    if (!s.shock && !s.look && !this.byRig) slash(this.G, p.pos, f, s, gold);
    const pts = [];
    if (s.shock) { // fala z miejsca upadku, dookoła
      for (let a = 0; a < 12; a++) for (const r of [1, 2.2, s.shock]) for (const y of [.4, 1.4]) pts.push(p.pos.clone().add(V(Math.sin(a / 12 * TAU) * r, y, Math.cos(a / 12 * TAU) * r)));
      this.cisza(true); this.show.upadek(p.pos, s.shock); fx.shake(.25);
    } else if (s.quake) { // finał combo: wszystko dookoła wbitego ostrza
      for (let a = 0; a < 14; a++) for (const r of [1, 2.4, s.quake]) for (const y of [.5, 1.5, 2.6]) pts.push(p.pos.clone().add(V(Math.sin(a / 14 * TAU) * r, y, Math.cos(a / 14 * TAU) * r)));
    } else {
      const reach = s.fx === 't' ? [1, 2, REACH + 1.1] : [1, 1.9, REACH + (s.wide ? .9 : .5)];
      for (const a of s.wide ? [-.9, -.45, 0, .45, .9] : [-.55, 0, .55]) for (const r of reach) for (const y of s.fx === 'v' ? [.5, 1.4, 2.3] : [1.1, 1.8]) pts.push(p.pos.clone().add(fwd.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(r)).setY(p.pos.y + y));
    }
    const at = !B.away && B.hp > 0 && pts.find((q) => B.hits(q, 1.1));
    if (s.quake) this.show.finale(!!at); else if (s.ring) { fx.ring(p.pos.clone().add(fwd.clone().multiplyScalar(2.2)), [1.4, 1.1, .6], 3.4, .35); fx.shake(.18); }
    if (s.sides) for (const t of s.sides.at) this.later.push({ t, fn: () => { if (this.near(4)) this.deal([B.center.clone()], s.sides.dmg, 0, false, FIRE, 0, 'Wyrwa'); } });
    if (!at) return;
    let dmg = s.dmg, poise = s.poise, big = !!s.big;
    if (s === HEAVY && C.perfect) { // idealne wybicie liczy się jak idealny strzał: seria, krótsze odnowienia, pasek super ataku
      spells.streak = Math.min(3, spells.streak + 1); spells.streakT = 4; dmg = 52 + spells.streak * 10; poise = 10 + spells.streak * 2; big = true;
      spells.refund(.4); ult.gain(.8 + spells.streak * .3); hud.perfect(spells.streak); score.add('perfect'); play('idealne'); fx.light(at, 0xffa030, 14, .2);
    }
    if (s === COUNTER) { ult.gain(1.2); hud.number(at, 'Kontra!', '#ffd27a', true); play('kontrah'); fx.light(at, 0xffa030, 14, .22); }
    B.hurt(dmg, at, { poise, big, blade: true }); this.styleAdd(s.name ?? (s === HEAVY ? 'Wybicie' : 'Combo ' + C.i), dmg);
    if (!gold) play('cios'); iskry(this.G, at, { n: big ? 30 : 16, dir: fwd.clone().negate().setY(.5), speed: big ? 13 : 10, up: 3, size: .17, life: .45, gravity: 2, pal: gold ? ZLOTO : ZAR });
    this.G.hitstop(big ? (s.quake ? .11 : .09) : s.look ? .055 : .045); fx.shake(big ? .2 : .06); p.squash = Math.max(p.squash, big ? .5 : .25);
  }
}

Object.assign(Melee.prototype, {
  /** Obrażenia w pierwszym punkcie, który trafia Króla; zwraca, czy trafiło. stop: na ile staje obraz; 0 przy powtórkach, które wypadają tuż po sobie, bo kilka zatrzymań pod rząd wygląda jak zacięcie gry. */
  deal(pts, dmg, poise, big, color, stop = big ? .08 : .035, name = null) {
    const { boss: B, fx, player: p } = this.G, at = !B.away && B.hp > 0 && pts.find((q) => B.hits(q, 1.1));
    if (!at) return false;
    B.hurt(dmg, at, { poise, big, blade: true }); this.styleAdd(name ?? this.cur?.s.name ?? 'Technika', dmg); play(big ? 'cios' : 'zar'); if (color === FIRE) iskry(this.G, at, { n: 12, speed: 8, up: 3, size: .17, life: .45, gravity: 1 }); else fx.burst(at, { n: big ? 30 : 12, color, speed: big ? 11 : 7, size: .3, life: .35 });
    if (stop) this.G.hitstop(stop); fx.shake(big ? .18 : .05); p.squash = Math.max(p.squash, big ? .4 : .2);
    return true;
  },

  /** Uderzenie w pasie przed magiem, bez zatrzymania obrazu. */
  sweep(dmg, poise, reach, heights) {
    const p = this.G.player, f = p.mFace ?? p.face, fwd = V(-Math.sin(f), 0, -Math.cos(f)), pts = []; for (const a of [-.8, -.4, 0, .4, .8]) for (const r of reach) for (const y of heights) pts.push(p.pos.clone().add(fwd.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(r)).setY(p.pos.y + y));
    return this.deal(pts, dmg, poise, false, [1.6, .9, 3.2], 0, 'Combo 0');
  },
  /** Zdarzenia na później (cięcia odbić, wybuch smugi). */
  updateLater(dt) {
    for (const e of [...this.later]) if ((e.t -= dt) <= 0) { this.later.splice(this.later.indexOf(e), 1); e.fn(); }
  },

  /**
   * Widmo maga: sylwetka z ognia, ta sama, w którą rozpada się przy zrywie (rift.js); uK: 0 cała, 1 rozwiana; te same stawy co mag, więc może powtarzać jego ruch węzeł po węźle, ale uproszczone ciało (sciety.js). Kopie powstają przed walką i są używane na zmianę;
   * wolna to ta, której nie ma na scenie. forceSinglePass: Three.js rysuje przezroczyste, dwustronne materiały w dwóch przejściach
   * i przy każdym przygotowuje shader od nowa (kilka ms na klatkę za każdą kopię).
   */
  mageGhost(k = 1) {
    this.pool ??= []; let g = this.pool.find((q) => !q.m.parent); if (!g) this.pool.push(g = this.newGhost()); this.G.player.look.match(g);
    const u = g.mat.uniforms; u.uK.value = k; u.uFat.value = .03; u.uDir.value.set(0, 0, 0); return g;
  },
  newGhost() {
    const mat = widmo(); mat.forceSinglePass = true;
    return this.G.player.look.double(mat, (u) => { u.uTint.value.set(1, .62, 1.9); u.uFade.value = mat.uniforms.uK.value < .55 ? 1 : 0; });
  },
  /** Zapas kopii i shadery technik, gotowe zanim zacznie się walka z Królem; u innych bossów zapas znika. */
  stock() {
    const { boss: B, player: p, world, scene } = this.G; this.pool ??= [];
    if (!B?.twoWorlds || !p?.mesh) { for (const g of this.pool) { g.m.parent?.remove(g.m); g.mat.dispose(); } this.pool = []; return; }
    if (!p.ruch) loadRuch().then((f) => { p.ruch ??= new Ruch(p, f); p.ruch.on = !this.oldCombo; }).catch((e) => console.warn('Nowe animacje maga się nie wczytały, zostają stare:', e)); // plik jest już pobrany razem z modelem Króla (models.js)
    while (this.pool.length < SPARE) this.pool.push(this.newGhost());
    if (this.warmed || !world?.compile || !scene) return; this.warmed = true;
    const S = new THREE.Group(), G = { fx: { mesh: (m) => { S.add(m); return {}; } } }; S.add(this.pool[0].m, new THREE.Mesh());
    slash(G, V(), 0, { fx: 't' }, false); S.add(probki()); this.show.make(); for (const o of [this.show.blade, this.show.heat, this.show.whip, this.show.hand, ...this.show.stream]) S.add(o.mesh.clone()); const jobs = [], a = p.glow, b = B.glow;
    for (const off of [[], [a], [b], [a, b]]) { const L = off.filter(Boolean), was = L.map((l) => l.visible); for (const l of L) l.visible = false; jobs.push(world.compile(S)); L.forEach((l, i) => { l.visible = was[i]; }); } // liczba świateł jest częścią shadera, a światło maga i Króla czasem gaśnie (jak w rozgrzewka.js)
    Promise.all(jobs).catch(() => {}).then(() => { S.remove(this.pool[0]?.m); S.traverse((o) => { if (o.material && !o.userData.shared) o.material.dispose(); if (o.geometry && !o.userData.shared && !o.geometry.userData.keep) o.geometry.dispose(); }); });
  },
  /** Powidok: nieruchoma sylwetka z ognia w tej chwili ruchu, rozwiewa się do tyłu w 0,25 s. */
  afterImage(dir) {
    const g = this.mageGhost(.1), u = g.mat.uniforms; if (dir) u.uDir.value.copy(dir).negate(); this.G.fx.mesh(g.m, .25, (k, dt) => { u.uK.value = .1 + .9 * k; u.uT.value += dt; });
  },

  /**
   * Ogniste widma: wokół Króla z ognia na posadzce wstają trzy widma maga (z boków i zza pleców). Każde powtarza ruch maga
   * z opóźnieniem 0,1 / 0,2 / 0,3 s, więc tną po kolei, jak echo; potem rozsypują się w płomienie.
   */
  echoStart(s) {
    const { player: p, boss: B } = this.G; if (B.away || B.hp <= 0 || !this.near(12)) return;
    this.tape = { src: p.look.bones, frames: [] };
    const base = Math.atan2(p.pos.x - B.pos.x, p.pos.z - B.pos.z), R = B.body + 1.9, hitT = s.at * s.dur;
    [[Math.PI / 2, .1], [-Math.PI / 2, .2], [Math.PI, .3]].forEach(([off, lag], i) => {
      const a = base + off, at = V(B.pos.x + Math.sin(a) * R, p.pos.y, B.pos.z + Math.cos(a) * R), g = this.mageGhost();
      g.m.position.copy(at); g.m.rotation.set(0, Math.atan2(-(B.pos.x - at.x), -(B.pos.z - at.z)), 0); if (i === 1) g.m.scale.x = -1; this.G.scene.add(g.m); // jedno w lustrzanym odbiciu
      this.later.push({ t: lag * .6, fn: () => { this.show.wstaje(at); play('zar'); } });
      this.shades.push({ ...g, at, y: at.y, lag, t: -lag * .6, end: hitT + lag + .16 });
      this.later.push({ t: hitT + lag, fn: () => this.shadeCut(at, s, i) });
    });
  },
  /** Cięcie widma: łuk ognia i trafienie z jego miejsca; ostatnie (zza pleców) przełamuje gardę. */
  shadeCut(at, s, i) {
    const { boss: B, fx } = this.G; if (B.away) return;
    const f = Math.atan2(-(B.pos.x - at.x), -(B.pos.z - at.z)), fwd = V(-Math.sin(f), 0, -Math.cos(f)), pts = [];
    this.show.tnie(at, fwd, i); play('widmo');
    for (const a of [-.5, 0, .5]) for (const r of [1, 2, 3.2]) for (const y of [1.1, 1.8]) pts.push(at.clone().add(fwd.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(r)).setY(at.y + y));
    if (this.deal(pts, i === 2 ? 18 : 14, s.poise + 1, i === 2, FIRE, i === 2 ? .08 : 0) && i === 2) { if (B.guarding) B.breakGuard?.(); fx.light(at.clone().setY(at.y + 2), 0x8a4cff, 30, .2); }
  },
  /** Widma: wstają, powtarzają zapisany ruch maga z opóźnieniem, a na koniec rozsypują się w ogień. */
  updateShades(dt) {
    if (!this.shades.length) return; const T = this.tape, now = this.G.time;
    if (T) { const f = new Float32Array(T.src.length * 10); T.src.forEach((o, i) => { o.position.toArray(f, i * 10); o.quaternion.toArray(f, i * 10 + 3); o.scale.toArray(f, i * 10 + 7); }); T.frames.push([now, f]); if (T.frames.length > 90) T.frames.shift(); }
    for (const g of [...this.shades]) {
      g.t += dt; const up = sm(g.t / .16, 0, 1), down = sm((g.t - g.end) / .22, 0, 1);
      g.m.position.y = g.y - 2.4 * (1 - up); g.mat.uniforms.uK.value = Math.max(1 - up, down); g.mat.uniforms.uT.value += dt;
      if (T && g.nodes.length === T.src.length) { let j = T.frames.length - 1; while (j > 0 && T.frames[j][0] > now - g.lag) j--; const f = T.frames[j][1]; for (let i = 1; i < g.nodes.length; i++) { const o = g.nodes[i]; o.position.fromArray(f, i * 10); o.quaternion.fromArray(f, i * 10 + 3); o.scale.fromArray(f, i * 10 + 7); } }
      if (down > 0 && !g.gone) { g.gone = true; this.show.znika(g.m.position.clone().setY(g.y + 1.2)); } if (down >= 1) { g.m.parent?.remove(g.m); this.shades.splice(this.shades.indexOf(g), 1); }
    }
    if (!this.shades.length) this.tape = null;
  },

  /**
   * Wir ognia: przyczajenie, potem trzy obroty z wyciągniętym ostrzem w leju ognia, który unosi maga (w locie: trzyma go w górze),
   * pięć trafień dookoła; na koniec mag spada ostrzem w dół i rozrzuca ogień po posadzce.
   */
  vortex(C, dt) {
    const { player: p, fx } = this.G, s = C.s; C.t += dt; p.mSlow = .5; if (C.t < .9 && this.near(7.5)) this.close(.3, .6, dt); // wir sam wciąga maga pod Króla
    if (C.ground == null) { C.ground = !C.airTech; C.face0 = p.mFace ?? p.face; }
    if (C.t < .2) { this.pose(s.w, 40); this.aim(14, dt); C.face0 = p.mFace ?? p.face; if (!C.ground) p.vel.y = Math.max(p.vel.y * .6, 0); return; }
    const SP = .9, k = (C.t - .2) / SP;
    if (k < 1) {
      p.mFace = C.face0 + 3 * TAU * (1 - (1 - k) ** 1.3); this.pose(this.mix(s.h, s.f, .5 + .5 * Math.sin(k * 20)), 60);
      p.vel.y = C.ground ? lerp(8.5, .3, k) : Math.max(p.vel.y, .5); p.grounded = false; p.coyote = 0; /* Spacja od razu daje nurka */
      while (C.tick < 5 && k >= [.1, .3, .5, .7, .9][C.tick]) { this.spinHit(s, C.tick); C.tick++; }
      return;
    }
    if (!C.slam) { C.slam = true; this.cisza(true); this.glos('spad'); }
    this.pose(AIR.h, 70); p.vel.y = Math.min(p.vel.y, -34);
    if (p.grounded || C.t > 2.4) {
      const pts = []; for (let a = 0; a < 14; a++) for (const r of [1.2, 3, 5.2]) for (const y of [.4, 1.5, 2.6]) pts.push(p.pos.clone().add(V(Math.sin(a / 14 * TAU) * r, y, Math.cos(a / 14 * TAU) * r)));
      this.cisza(true); this.show.upadek(p.pos, 5.4); fx.shake(.3); this.G.hitstop(.06); this.deal(pts, 22, 8, true, FIRE); C.t = s.dur; this.finish(C);
    }
  },
  /** Wir: jedno trafienie dookoła maga. */
  spinHit(s, i) {
    const { player: p } = this.G, pts = [];
    for (let a = 0; a < 10; a++) for (const r of [1.2, 2.3, s.reach]) for (const y of [.9, 1.7]) pts.push(p.pos.clone().add(V(Math.sin(a / 10 * TAU) * r, y, Math.cos(a / 10 * TAU) * r)));
    play('obrot');
    this.deal(pts, s.dmg, s.poise, i === (s.ticks?.length ?? 5) - 1, FIRE);
  },

  /**
   * Przebicie: ogień z karku wchodzi w ostrze, mag przelatuje przez Króla (nietykalny) zostawiając powidoki, sunie dalej na wykroku
   * i odwraca się z cięciem w powietrzu; wtedy na Królu otwierają się trzy cięcia, a lont po drodze wybucha słupami ognia od początku do końca.
   * Ląduje zawsze za plecami Króla, z każdej odległości: lot trwa tyle samo, daleki jest po prostu szybszy. Przy krawędzi skręca przez Króla
   * i staje obok niego. Po lądowaniu kamera obraca się razem z magiem, więc Król zostaje na ekranie. W powietrzu leci ukosem w dół, aż do posadzki.
   */
  pierce(C, s, dt) {
    const { player: p, boss: B, fx } = this.G;
    if (!C.dash) {
      const f = p.mFace ?? p.face, dir = V(-Math.sin(f), 0, -Math.cos(f)), a = p.pos.clone(), lock = !B.away && B.hp > 0;
      let len = 8; while (len > 2 && Math.hypot(a.x + dir.x * len, a.z + dir.z * len) > EDGE) len -= .5; // bez Króla: krótki przelot przed siebie, nie za krawędź sali
      C.dash = { a, b: a.clone().addScaledVector(dir, len), c: a.clone().addScaledVector(dir, len / 2), y: C.airTech ? 0 : a.y, t: 0, f, dir, img: 0, lock }; C.noAim = true;
      fx.light(p.center, 0x8a4cff, 14, .15); this.G.hitstop(.04);
    }
    const D = C.dash; p.iframes = Math.max(p.iframes, .2);
    if (!D.done) {
      D.t += dt; const k = Math.min(1, D.t / .15), e = k * (2 - k); if (D.lock && !B.away) this.behind(D);
      p.pos.copy(this.pathAt(D, e)); p.vel.set(0, 0, 0); { const v = this.pathAt(D, Math.min(1, e + .02)).sub(this.pathAt(D, Math.min(.98, e))); if (v.x || v.z) p.mFace = Math.atan2(-v.x, -v.z); } this.pose(P.rh, 90);
      if (k >= D.img * .25) { this.afterImage(D.dir); D.img++; }
      if (k < 1) return;
      D.done = true; D.t = 0; D.f = p.mFace; D.dir = V(-Math.sin(D.f), 0, -Math.cos(D.f)); if (p.want.jump) { D.cut = true; this.delayedCuts(D, s); } /* skok zaraz po lądowaniu nie zabiera cięć */ p.grounded = p.pos.y <= .01;
      const N = Math.abs(D.bend || 0) > .1 ? 7 : 1; for (let i = 0; i < N; i++) this.show.lont(this.pathAt(D, i / N), this.pathAt(D, (i + 1) / N)); // lont na posadzce: prosty albo łuk z krótkich odcinków
      return;
    }
    const was = D.t; D.t += dt; if (D.lock && !B.away) this.lookBack(D, was);
    if (D.t < .16) { p.pos.addScaledVector(D.dir, dt * 12 * (1 - D.t / .16)); this.pose(P.rf, 40); return; } // ślizg na wykroku
    C.noAim = false; const q = sm((D.t - .16) / .22, 0, 1); this.pose(this.mix(P.rf, P.hh, q), 50); // odwraca się do Króla z cięciem od dołu
    if (!D.cut && D.t > .3) { D.cut = true; this.delayedCuts(D, s); }
  },
  /** Miejsce lądowania: za Królem, a gdy tam jest już krawędź, najmniejszy skręt, przy którym mag zostaje w arenie. */
  behind(D) {
    const B = this.G.boss, dx = B.pos.x - D.a.x, dz = B.pos.z - D.a.z, R = B.body + 2.6, a0 = Math.hypot(dx, dz) > .3 ? Math.atan2(dx, dz) : Math.atan2(D.dir.x, D.dir.z);
    const at = (o) => D.b.set(B.pos.x + Math.sin(a0 + o) * R, 0, B.pos.z + Math.cos(a0 + o) * R), out = () => Math.hypot(D.b.x, D.b.z);
    at(0); D.bend = 0; D.c.copy(B.pos).setY(0); if (out() <= EDGE) return;
    if (!D.side) { at(.6); const l = out(); at(-.6); D.side = l < out() ? 1 : -1; } // skręca w stronę środka sali
    for (let o = .05; o < Math.PI; o += .05) { D.bend = o * D.side; at(D.bend); if (out() <= EDGE) return; }
  },
  /** Punkt na torze przelotu (0 start, 1 lądowanie): prosto przez Króla albo łukiem przez niego. */
  pathAt(D, k) { const u = 1 - k, w = 1 + 3 * Math.min(1, Math.abs(D.bend || 0)) /* łuk nie ścina zakrętu, tylko idzie przez Króla */, n = u * u + 2 * u * k * w + k * k, q = V(0, 0, 0).addScaledVector(D.a, u * u / n).addScaledVector(D.c, 2 * u * k * w / n).addScaledVector(D.b, k * k / n); q.y = lerp(D.a.y, D.y, k); return q; },
  /** Po lądowaniu kamera w .42 s obraca się na Króla. Kąt z boku to zawsze ta sama strona, więc przy pół obrotu się nie waha. */
  lookBack(D, was) {
    const { player: p, boss: B } = this.G, T = .42; if (was >= T) return;
    const left = Math.atan2(p.pos.x - B.pos.x, p.pos.z - B.pos.z) - this.G.yaw, w = (x) => Math.atan2(Math.sin(x), Math.cos(x)); D.turn ??= Math.sign(w(left)) || 1;
    const rem = w(left - D.turn) + D.turn, e = (t) => sm(t / T, 0, 1), a = e(was), b = e(Math.min(T, D.t)); this.G.yaw += b >= 1 ? rem : rem * (b - a) / (1 - a);
  },

  /** Trzy cięcia otwierają się na Królu po kolei, a lont po drodze wybucha słupami ognia od początku do końca. */
  delayedCuts(D, s) {
    const { boss: B, fx } = this.G; fx.shake(.15);
    if (!B.away && B.hp > 0) for (let i = 0; i < 3; i++) this.later.push({ t: i * .07, fn: () => {
      const c = B.pos.clone().setY(2.5 + Math.random() * 3), a = (i - 1) * .95 + (Math.random() - .5) * .4;
      this.show.rozcina(c, i === 1 ? 1.45 : a + .3, V(D.dir.z, 0, -D.dir.x)); play('rozcie');
      this.deal([B.pos.clone().setY(2), B.pos.clone().setY(4), B.pos.clone().setY(6), c], s.dmg, s.poise, i === 2, FIRE, 0); // obraz staje raz, przy wybuchu lontu zaraz po cięciach
      if (i === 2) this.G.hud.number(B.pos.clone().setY(5), 'Przebicie!', '#e6b8ff');
    } });
    const n = Math.min(18, Math.ceil(D.a.distanceTo(D.b) / .9)); let hit = false; // daleki przelot: słupy rzadziej, a nie dłużej
    for (let i = 0; i <= n; i++) this.later.push({ t: .2 + i * .025, fn: () => {
      const q = this.pathAt(D, i / n).setY(0); this.show.wybuch(q, i === n, i);
      if (i % 3 === 0 || i === n) play('slup'); if (i === n) fx.shake(.25);
      if (!hit && !this.G.boss.away) hit = this.deal([.5, 1.5, 2.5, 4].map((y) => q.clone().setY(y)), 45, 10, true, FIRE);
      if (hit === true && i === n) this.G.hud.number(this.G.boss.pos.clone().setY(4), 'Wybuch ognia!', '#c9a2ff');
    } });
  },
});

const SPARE = 8; // trzy odbicia i pięć powidoków naraz

/** Kiedy ostrze dochodzi do pozy ciosu (część czasu ruchu). */
function hitAt(s) { return s.at < 1 ? s.at : s.swing ?? .5; }

/** Smuga ostrza przy starych animacjach: łuk złota i fioletu, który rośnie od początku do końca zamachu i gaśnie od ogona. */
function slash(G, at, face, s, perfect) {
  const N = 28, pos = [], uv = [], idx = [], kind = s.fx;
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    if (kind === 't') { const z = -.6 - k * 3.2, w = .28 * (1 - k * .6); pos.push(-w, 1.45, z, w, 1.45, z); }
    else {
      const [a0, a1] = kind === 'h' ? s.arc : s.up ? [-.9, 2.3] : [2.6, -.6], a = a0 + (a1 - a0) * k, r0 = 1.0, r1 = REACH + .7;
      if (kind === 'h') pos.push(-Math.sin(a) * r0, 1.35 + k * .1, -Math.cos(a) * r0, -Math.sin(a) * r1, 1.3 + k * .15, -Math.cos(a) * r1);
      else pos.push(0, 1.2 + Math.sin(a) * r0, -Math.cos(a) * r0, 0, 1.2 + Math.sin(a) * r1, -Math.cos(a) * r1);
    }
    uv.push(k, 0, k, 1); if (i < N) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const c = perfect ? GOLD : s.big ? [3.2, 2.3, 1] : FIRE;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(...c) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uK; uniform vec3 uC; varying vec2 vU;
      void main(){ float head = min(1., uK * 3.2), tail = max(0., uK * 1.6 - .45); if (vU.x > head || vU.x < tail) discard;
        float e = smoothstep(0., .35, vU.y) * smoothstep(1., .75, vU.y), f = smoothstep(tail, head, vU.x);
        gl_FragColor = vec4(mix(uC * .5, uC, vU.y) * e * f * (1. - uK * .6), 1.); }`,
  }));
  m.position.copy(at); m.rotation.y = face; m.frustumCulled = false;
  G.fx.mesh(m, .3, (k) => { m.material.uniforms.uK.value = k; });
}
