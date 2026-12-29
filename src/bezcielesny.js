import * as THREE from 'three';
import { Boss } from './boss.js?v=cb0275b6';
import { ARENA_R } from './world.js?v=cb0275b6';
import { VEIL } from './toon.js?v=cb0275b6';
import { play, trwa, ucisz } from './audio.js?v=cb0275b6';
import { Mgla, czern } from './mgla_obraz.js?v=cb0275b6';
import { Plac } from './plac.js?v=cb0275b6';

/**
 * Bezcielesny, czwarty boss: czarna sylwetka z żywym konturem. Rozpływa się po całej podłodze,
 * mgła ze wszystkich stron ściąga się w jedno miejsce i tam wyrasta. Walczy rękami, szponami i ostrzem, raz szybko, raz bardzo wolno.
 * Wymiary ciała są w ułamkach wzrostu, +x to jego lewa strona (ręka z ostrzem), +z to przód.
 *
 * RUCH: atak podaje ciąg póz (go), krzywa prowadzi przez nie cel, a ciało goni ten cel na sprężynach: najpierw miednica, potem klatka, dłonie, na końcu ostrze.
 * Środek ręki zostaje w tyle za dłonią, a szybka dłoń ciągnie za sobą smugę czerni. Ręce są z mgły, więc przy ciosie mogą się wydłużyć.
 */
const H = 8, M = 1.12, SH = .155, TAU = Math.PI * 2, { clamp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, lerp = THREE.MathUtils.lerp;
/** Długie dźwięki: przerwany atak ucisza je razem z obrazem. Nagrania składa dzwieki/bezcielesny.py, a zamachy (mgwd, mgzam, mgcel, mggil, mgkal, mgplet) dostają w play długość zamachu i urywają się równo z ciosem. */
const DLUGIE = 'mgwd mgzam mgcel mggil mgkal mgplet mgcien mgkont mgprom mgroz mgzbi mgtep mgobr mgdysz mgtwarz mgsplit'.split(' ');
const ATTACKS = {
  calosc: { text: 'Mgła i ostrze: rozpływa się, wyrasta i tnie', from: 1 },
  szpony: { text: 'Szpony: pilnuj pleców!', from: 1 },
  pchniecia: { text: 'Pchnięcia dłonią: przez całą arenę, zejdź z linii!', from: 1 },
  dlon: { text: 'Ciężka dłoń: dwa uderzenia, stań między palcami!', from: 1 },
  wir: { text: 'Wir: skacz, za każdym razem szybciej!', from: 1 },
  ziemia: { text: 'Ręce z podłogi: nie stój w miejscu!', from: 1 },
  seria: { text: 'Seria: jest wszędzie!', from: 1 },
  cios: { text: 'Cięcie ostrzem: odbij albo Shift, i jeszcze raz!', from: 1 },
  promien: { text: 'Promień z księżyca: linia potem wybucha!', from: 1 },
  gilotyny: { text: 'Gilotyny: cięcia zawracają!', from: 1 },
  cienie: { text: 'Cienie gilotyn: wyskoczy z jasnego!', from: 1 },
  klatka: { text: 'Klatka: uciekaj, zanim spadnie!', from: 1 },
  trzech: { text: 'Trzech naraz: prawdziwy ma oczy!', from: 1 },
  spojrzenie: { text: 'Spojrzenie księżyca: schowaj się w cieniu!', from: 2 },
  tlum: { text: 'Tłum sięga: stań między rękami i zaraz się przesuń!', from: 3 },
  rozplyw: { text: 'Rozpłynięcie: patrz, gdzie zbiera się mgła!', from: 1 },
};

/**
 * p: miednica, c: klatka [w przód, skręt, przechył], h: głowa [góra-dół, bok], l/r: dłonie, d: kierunek ostrza, n: wygięcie ostrza, L: jego długość, f: rozstaw stóp [bok, przód-tył],
 * b: ile ręki jest ostrzem, k: wielkość dłoni [l, r], q: palce złożone w grot [l, r].
 */
const POSE = {
  stoi: { p: [0, .50, 0], c: [.16, -.10, 0], h: [.10, 0], l: [-.31, .33, .12], r: [.36, .56, .02], d: [.18, -.98, .10], n: [.95, .18, .1], L: [.58], f: [.155, .07], b: [1] },
  bierze: { p: [-.05, .40, -.17], c: [-.06, 1.10, -.22], h: [.10, -.75], l: [-.17, .60, .40], r: [.33, .92, -.24], d: [.42, .62, -.66], n: [-.2, .55, .8], L: [.80], f: [.20, .15], b: [1] },
  wyrasta: { p: [0, .47, 0], c: [-.10, .10, 0], h: [-.10, 0], l: [-.33, .62, .22], r: [.24, 1.10, .05], d: [.10, .99, .05], n: [.9, -.1, .3], L: [.62], f: [.16, .05], b: [1] },
  po: { p: [.05, .36, .20], c: [.52, -1.10, .18], h: [.05, .80], l: [-.33, .44, -.16], r: [-.20, .50, .30], d: [-.80, -.42, -.40], n: [.4, -.2, .85], L: [.78], f: [.20, .15], b: [1] },
  pada: { p: [0, .30, -.02], c: [.85, .15, .1], h: [.55, 0], l: [-.24, .12, .30], r: [.27, .18, .26], d: [.35, -.30, .88], n: [.8, .3, 0], L: [.5], f: [.18, .05], b: [1] },
  tonie1: { p: [0, .48, 0], c: [.22, .10, -.05], h: [-.10, 0], l: [-.50, .56, .16], r: [.52, .52, .12], f: [.15, .05] },
  tonie2: { p: [0, .50, 0], c: [-.16, -.06, .06], h: [-.28, 0], l: [-.56, .80, .10], r: [.54, .86, .06], f: [.13, .03], k: [1.2, 1.2] },
  kleka: { p: [0, .29, -.04], c: [.62, -.15, .08], h: [.6, .1], l: [-.22, .04, .28], r: [.30, .28, .22], d: [.45, -.42, .75], n: [.8, .4, 0], L: [.55], f: [.17, .16], b: [1] },
  // gołe ręce; pozy dla prawej strony obrazu (+x), lewa powstaje z odbicia
  rece: { p: [0, .46, .0], c: [.30, 0, 0], h: [0, 0], l: [-.36, .40, .24], r: [.36, .40, .24], f: [.18, .08] },
  drapWeź: { p: [-.09, .41, -.15], c: [.02, 1.05, -.28], h: [.05, -.6], l: [-.22, .50, .36], r: [.50, .82, -.22], f: [.20, .15], k: [1, 1.25] },
  drapPo: { p: [.08, .35, .20], c: [.60, -1.00, .26], h: [0, .6], l: [-.46, .60, -.22], r: [-.26, .34, .36], f: [.21, -.12], k: [1, 1.25] },
  oba: { p: [0, .53, -.18], c: [-.52, 0, 0], h: [.15, 0], l: [-.50, .98, -.22], r: [.50, .98, -.22], f: [.21, .12], k: [1.6, 1.6] },
  obaPo: { p: [0, .27, .22], c: [1.05, 0, 0], h: [-.35, 0], l: [.20, .16, .40], r: [-.20, .16, .40], f: [.22, .16], k: [1.6, 1.6] },
  pchWeź: { p: [-.07, .40, -.20], c: [.10, 1.05, -.16], h: [.05, -.65], l: [-.14, .58, .44], r: [.34, .56, -.36], f: [.17, .20], q: [0, 1], k: [1, 1.15] },
  pchPo: { p: [.04, .35, .28], c: [.55, -.90, .10], h: [0, .6], l: [-.36, .50, -.26], r: [.06, .60, .56], f: [.17, -.20], q: [0, 1], k: [1, 1.15] },
  wznosi1: { p: [.03, .40, .02], c: [.42, -.35, .10], h: [.0, .2], l: [-.32, .28, .26], r: [.16, .14, .34], f: [.20, .08], k: [1, 1.5] },
  wznosi2: { p: [-.08, .55, -.15], c: [-.52, .45, -.26], h: [-.10, -.2], l: [-.40, .46, .28], r: [.30, 1.32, -.10], f: [.22, .16], k: [1, 2.9] },
  wisi: { p: [-.10, .57, -.20], c: [-.66, .55, -.32], h: [-.05, -.25], l: [-.43, .50, .26], r: [.28, 1.40, -.20], f: [.22, .16], k: [1, 3.1] },
  uderza: { p: [.08, .25, .27], c: [1.05, -.60, .16], h: [-.45, .3], l: [-.44, .52, -.24], r: [.06, .06, .80], f: [.23, .18], k: [1, 3.1] },
  dociska: { p: [.02, .31, .06], c: [.74, -.30, .10], h: [-.45, .2], l: [-.44, .50, -.20], r: [.10, .05, .52], f: [.23, .18], k: [1, 1.5] },
  dociskaMocno: { p: [.03, .27, .09], c: [.90, -.38, .13], h: [-.55, .25], l: [-.50, .58, -.26], r: [.09, .04, .54], f: [.23, .18], k: [1, 1.6] },
  kuca: { p: [0, .34, .02], c: [.70, .10, .05], h: [.2, 0], l: [-.24, .20, .22], r: [.24, .20, .22], f: [.13, .04] },
  niskoWeź: { p: [-.10, .28, -.06], c: [.60, 1.25, -.30], h: [-.2, -.8], l: [-.24, .10, .30], r: [.52, .20, -.40], f: [.24, .10], k: [1, 1.7] },
  nisko: { p: [0, .27, 0], c: [.62, .35, -.20], h: [-.35, -.2], l: [-.40, .56, -.24], r: [.9, .10, .30], f: [.24, .10], k: [1, 1.7] },
  wbija: { p: [.04, .28, .04], c: [.86, -.20, .12], h: [-.45, .1], l: [-.32, .34, -.18], r: [.18, -.16, .40], f: [.21, .20], k: [1, 1.3] },
  wbijaMocno: { p: [.05, .25, .07], c: [1.0, -.32, .16], h: [-.55, .2], l: [-.40, .52, -.26], r: [.17, -.26, .42], f: [.21, .20], k: [1, 1.3] },
};
/** Pozy w super ataku maga: w powietrzu, w łańcuchach. */
const KAZN = {
  leci: { p: [0, .48, 0], c: [-.70, .1, 0], h: [-.5, 0], l: [-.50, .20, .22], r: [.50, .24, .20], f: [.15, .05] },
  zwiazany: { p: [0, .48, 0], c: [.28, .05, 0], h: [.30, 0], l: [-.30, .40, -.16], r: [.30, .42, -.14], f: [.13, .04] },
  rana: { p: [.03, .47, 0], c: [-.42, .55, .35], h: [-.55, .3], l: [-.52, .62, .04], r: [.44, .30, .10], f: [.15, .05], k: [1.15, 1.15] },
  zamach: { p: [-.04, .47, -.05], c: [-.10, .85, -.22], h: [0, -.5], l: [-.34, .40, .22], r: [.52, .98, -.20], f: [.15, .05], k: [1, 1.7] },
  spada: { p: [0, .46, 0], c: [-.80, 0, .1], h: [-.6, 0], l: [-.36, .95, .20], r: [.34, 1.0, .18], f: [.14, .04] },
};
for (const q of [...Object.values(POSE), ...Object.values(KAZN)]) { q.b ??= [0]; q.k ??= [1, 1]; q.q ??= [0, 0]; q.d ??= POSE.stoi.d; q.n ??= POSE.stoi.n; q.L ??= POSE.stoi.L; }
const KEYS = Object.keys(POSE.stoi), SPRING = { p: [26, 1], c: [24, .92], h: [17, .9], l: [25, .82], r: [25, .82], d: [21, .8], n: [18, 1], L: [18, .9], f: [12, 1], b: [13, 1], k: [15, .75], q: [20, 1] }; // [siła, tłumienie]: im słabsza, tym później rusza
/** Odbicie lustrzane pozy: to samo drugą ręką. */
const mirror = (q) => ({ ...q, p: [-q.p[0], q.p[1], q.p[2]], c: [q.c[0], -q.c[1], -q.c[2]], h: [q.h[0], -q.h[1]], l: [-q.r[0], q.r[1], q.r[2]], r: [-q.l[0], q.l[1], q.l[2]], f: [q.f[0], -q.f[1]], k: [q.k[1], q.k[0]], q: [q.q[1], q.q[0]] });
const LEFT = Object.fromEntries(Object.entries(POSE).map(([k, q]) => [k, mirror(q)]));
/** Ta sama poza, ale głębiej: zamach nigdy nie zastyga, tylko cały czas się napina. */
const deeper = (q, e = .16) => { const o = { ...q }; for (const k of ['p', 'c', 'l', 'r']) o[k] = q[k].map((v, i) => v + (v - POSE.rece[k][i]) * e); return o; };
const poseOf = (q) => typeof q === 'string' ? POSE[q] : q, side = (s, name) => (s > 0 ? POSE : LEFT)[name];

/** Szklane działo: bije długo i mocno, ale sam pęka szybko. Życie (Malgor ma 8000), postawa (odbicie zabiera 50, przy ciężkich ciosach 60-80) i ile sekund po ogłuszeniu trudniej go znów wytrącić. */
const COMBO = () => 3 + Math.floor(Math.random() * 3), HP = 6000, POSTAWA = 230, TWARDY = 7;
export class Bezcielesny extends Boss {
  get name() { return 'Bezcielesny'; }
  get title() { return 'Bezcielesny, Cień Księżyca'; }
  get attacks() { return ATTACKS; }
  get limits() { return [1, .66, .33]; }
  /** Ile miejsca zajmuje na podłodze. Po przelocie albo wyjściu z mgły rośnie stopniowo (animate), więc mag stojący tuż obok odsuwa się, zamiast przeskoczyć w jednej klatce. */
  get body() { return this.gone > .35 || this.fast ? 0 : this.cialo; }
  get girth() { return 3; }
  /** Nie zjada odłamków (eat), więc podpowiedź nie straszy leczeniem (shards.js). */
  get najada() { return false; }
  /** Rozlany po podłodze nie ma ciała: strzały przelatują. */
  get away() { return this.gone > .55 || this.under; }
  hits(p, k) { return !this.away && super.hits(p, k); }
  rayHit(o, d) { return this.away ? -1 : super.rayHit(o, d); }
  hitCore() { const a = (this._coreA ??= V()), b = (this._coreB ??= V()); return [a.set(this.pos.x, .5 + this.radius * .45, this.pos.z), b.copy(this.head)]; }
  drill(T) { return { 'Ataki': Object.fromEntries(Object.entries(ATTACKS).map(([k, a]) => [a.text.split(':')[0], () => T.attack(k)])), 'Sceny': { 'Zakończenie: Księżyc go zabiera': () => T.kill(), 'Super atak': () => { this.G.ult.charge = 100; this.G.ult.tryStart(); }, 'Super atak: ostatni cios': () => { const u = this.G.ult; u.charge = 100; u.tryStart(); T.forward(() => u.mode === 'last' || !u.active, true); }, 'Faza II: czerń wylewa się na plac': () => T.morph(2), 'Faza III: zapada noc': () => T.morph(3), 'Ogłuszenie': () => { this.script = this.stagger(); this.last = 'stagger'; } } }; }

  build() {
    this.plac = new Plac(this.G);
    this.mesh = new THREE.Group(); this.G.scene.add(this.mesh); this.head = V(0, H * .9, 0); this.tip = V(); this.gone = 0;
    this.hands = [-1, 1].map((sx) => ({ h: new THREE.Group(), sx, pos: V(), lift: 0, over: null })); this.shards = []; this.ghosts = []; this.rocks = [];
    this.now = {}; this.vel = {}; this.goal = {}; this.over = null; this.snapTo('stoi');
    this.feet = [-1, 1].map((s) => ({ s, at: V(), from: V(), to: V(), k: 1, y: 0 })); this.arms = [-1, 1].map((s) => ({ s, mid: null, tail: [], hand: V() })); this.wake = [];
    this.obraz = new Mgla(this.G, H); this.obraz.at = V(); this.obraz.eyes = { at: [V(), V()] }; this.obraz.hot = { p: V(), r: .16, k: 0 };
    this.lapy = [0, 1].map(() => { const o = new Mgla(this.G, H, false); o.at = V(); o.hot = { p: V(), r: .3, k: 0 }; o.show(false); return o; }); // ręce, które wychodzą z podłogi z dala od niego
    this.tasks = []; this.bend = [V(), V()].map((p) => ({ p, v: V(), on: false }));
  }
  hide(on = true) { this.mesh.visible = !on; this.obraz.show(!on); if (on) for (const o of this.lapy) o.show(false); }
  regrow() {} shed() {} tryEvade() {} volley() {} readDash() {} updateStolen() {} press() {} afterScript() { this.idle = .05; if (this.last === 'dyszy' || this.last === 'stagger') { this.left = COMBO(); this.idle = .35; } else this.left--; } sever() { return 0; } eat() {}
  hurt(dmg, at, o) { if (this.away) return; super.hurt(dmg, at, o); this.jolt = Math.min(1, (this.jolt ?? 0) + (o?.big ? .7 : .15)); }
  /** Pada; resztę opowiada mgla_koniec.js. */
  die() { const { orbs, hud } = this.G; this.script = null; this.fell = { air: 0, spin: 0 }; this.clearAttacks(); this.stunned = false; this.poise = 0; this.go([[.4, 'pada']]); orbs.clear(); hud.attack(''); }
  /** Przemiana: II: rozpływa się po całej podłodze, a czerń idzie dalej, na plac. III: jednym zamachem podcina dwie gilotyny, one się walą i zapada noc. Nic tu nie rani. */
  *transition(n) {
    const { hud, fx, orbs, arena } = this.G; this.clearAttacks(); orbs.scatter(); Object.assign(this, { stunned: false, invuln: true, poise: 0 }); play('mgogl'); fx.shake(.5); hud.attack(n === 2 ? 'Faza II: Czerń wychodzi z areny' : 'Faza III: Zapada noc', 2.8, true);
    if (n === 2) { this.also(this.pozniej(1.4, () => { arena.setPhase(2); fx.shake(.7); })); yield* this.rozplyw(); yield* this.wraca(.6); }
    else {
      yield* this.tep(0, 0, { at: V(3, 0, -15) }); yield* this.wait(.25); const moon = Math.atan2(8 - this.pos.x, -230 - this.pos.z), up = { ...POSE.bierze, h: [-.35, -.3] }; this.go([[.65, up], [1.15, deeper(up, .2)]]); play('mgzam', 1.15);
      yield* this.wait(1.15, (k, dt) => { this.face(moon, dt, 9); this.heat = smooth(k * 1.1); this.smoke = 1 + k; });
      play('mgost', null, { vol: 1.2 }); fx.shake(1); this.G.hitstop(.12); this.press_ = .8; this.go([[.24, 'po']]); const c = this.slash(this.pos.clone().setY(3), moon, { r: 26, arc: 1.5 }); this.also(this.pozniej(.12, () => this.plac.sierpy(this.pos.clone().setY(8), () => { arena.setPhase(3); fx.shake(.6); play('mgpek'); }))); yield* this.wait(.24, (k) => { c.k.value = smooth(k); }); c.k.value = 1; c.fade = true;
      yield* this.wait(1.5, (k) => { this.heat = 1 - k; this.smoke = 2 - k; }); yield* this.wraca(.7);
    }
    this.left = COMBO(); this.invuln = false; this.debiut = true;
  }
  *pozniej(t, fn) { while ((t -= yield) > 0); fn(); }
  /** Oddech po ciosie: w środku combo prawie żaden, na końcu pełny. */
  oddech(D) { return this.left > 1 ? D * .3 : D; }
  /** Koniec combo: przygarbiony i rozchwiany, można bić do woli. */
  *dyszy() { this.last = 'dyszy'; this.G.hud.attack('Traci oddech: bij!', 1.6); play('mgdysz'); this.heat = 0; this.go([[.35, 'kuca'], [1.5, deeper(POSE.kuca, .12)], [2.1, 'stoi']]); yield* this.wait(2.0, (k, dt) => { this.smoke = 1 + 1.1 * Math.sin(k * Math.PI); if (k > .7) this.face(this.toPlayer(), dt, 3); }); this.smoke = 1; }

  reset() {
    super.clearAttacks(); Object.assign(this, { maxHp: HP, hp: HP, phase: 1, poise: 0, maxPoise: POSTAWA, poiseT: 0, toughT: 0, stunned: false, invuln: false, stolen: null, castCd: 99, stealCd: 99, harassT: 1e9, duet: null, cueT: 0, feints: 0, lesson: null, evade: null, evadeCd: 99, guardCd: 99, marchCd: 99, readCd: 0, rage: 0, angle: 0, mouth: 0, mouthTo: 0, flash: 0, spread: 0, spreadTo: 0, recoil: 0, script: null, last: null, prev: null, bag: [], combo: 9, idle: 1.2, hover: 4.4, hoverTo: 4.4, lift: 0, landT: 0, passUntil: 0, radius: 2.3, jolt: 0, left: 3, orbit: 1, debiut: false, recent: [], stains: [], cuts: [], cialo: 2.2, rytm: 0, zrywy: [], bylZryw: 0, trzymal: false, kon: null });
    this.roam = { x: 0, z: 0 }; this.pos.set(0, 0, 0); this.was = this.pos.clone(); this.tilt.set(0, 0, 0); this.forgetHabits(); this.G.hud.lesson(''); this.G.hud.attack(''); this.G.world.setMood(0);
    this.whole(); this.snapTo('stoi'); this.plant(); this.hide(false); this.animate(0); this.plac.snap();
  }
  clearAttacks() { super.clearAttacks(); ucisz(DLUGIE, .04); this.whole(); this.go([[.4, 'stoi']]); this.dropCut(); for (const c of this.stains ?? []) c.e.dead = true; this.stains = []; }
  /** Wszystko wraca do ciała: przerwany atak nie zostawia mgły na podłodze. */
  whole() { this.plac?.zgas(); this.gone = 0; this.unosi = this.nogi = 0; this.scena = this.dlonie = null; this.obraz?.wielki(1); this.obraz?.teatr(0); this.obraz?.ostro(false); this.under = false; this.rise = 0; this.over = null; this.heat = 0; this.heatOn = 1; this.smoke = 1; this.sunk = false; this.pulls = false; this.gonia = 0; this.pit = null; this.fast = 0; this.crouch = 0; this.obraz?.ground && (this.obraz.ground.visible = false); this.tasks = []; for (const o of this.lapy ?? []) { o.kopia = null; o.ramie = null; o.diss.value = 0; o.show(false); } }

  // ---------- pozy
  snapTo(name) { const q = poseOf(name); for (const k of KEYS) { this.now[k] = [...q[k]]; this.vel[k] = q[k].map(() => 0); this.goal[k] = [...q[k]]; } this.track = null; }
  /** Ciąg póz: [[sekunda, poza], ...] od tej chwili. Cel płynie przez nie jedną krzywą, bez zatrzymywania się w każdej. */
  go(keys) { const start = {}; for (const k of KEYS) start[k] = [...this.goal[k]]; this.track = { t: 0, keys: [[0, start], ...keys.map(([t, q]) => [t, poseOf(q)])] }; }
  follow(dt) {
    const T = this.track; if (!T) return; T.t += dt; const K = T.keys, n = K.length; let i = 0; while (i < n - 2 && T.t > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], u = clamp((T.t - K[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u, slope = (j, k, a) => { if (j <= 0 || j >= n - 1) return 0; const A = (K[j][1][k][a] - K[j - 1][1][k][a]) / (K[j][0] - K[j - 1][0]), B = (K[j + 1][1][k][a] - K[j][1][k][a]) / (K[j + 1][0] - K[j][0]); return A * B <= 0 ? 0 : 2 * A * B / (A + B); };
    for (const k of KEYS) for (let a = 0; a < this.goal[k].length; a++) this.goal[k][a] = K[i][1][k][a] * (2 * u3 - 3 * u2 + 1) + slope(i, k, a) * h * (u3 - 2 * u2 + u) + K[i + 1][1][k][a] * (3 * u2 - 2 * u3) + slope(i + 1, k, a) * h * (u3 - u2);
    if (T.t >= K[n - 1][0]) this.track = null;
  }
  spring(dt) {
    const N = Math.max(1, Math.ceil(dt * 300)), s = dt / N; for (const k of KEYS) { const O = this.over?.[k], [w, z] = SPRING[k], om = w * (O && k !== 'b' ? 1.9 : 1), x = this.now[k], v = this.vel[k], g = O ?? this.goal[k]; for (let j = 0; j < N; j++) for (let i = 0; i < x.length; i++) { v[i] += (om * om * (g[i] - x[i]) - 2 * z * om * v[i]) * s; x[i] += v[i] * s; } }
  }
  face(a, dt, rate = 5) { this.angle += clamp(wrap(a - this.angle), -rate * dt, rate * dt); }
  /** Stopy od razu na swoich miejscach, bez smug po przeniesieniu. */
  plant() { for (const f of this.feet) { this.step(f, f.at); f.k = 1; f.y = 0; } for (const a of this.arms) { a.mid = null; a.tail = []; } this.wake = []; for (const b of this.bend) b.on = false; this.was.copy(this.pos); }
  step(f, out) { const [w, b] = this.now.f, s = Math.sin(this.angle), c = Math.cos(this.angle), x = f.s * w * H, z = -f.s * b * H; return out.set(this.pos.x + x * c + z * s, 0, this.pos.z - x * s + z * c); }
  /** Punkt areny w układzie jego ciała. */
  local(x, y, z) { const dx = x - this.pos.x, dz = z - this.pos.z, s = Math.sin(this.angle), c = Math.cos(this.angle); return [(dx * c - dz * s) / H, y / H, (dx * s + dz * c) / H]; }
  dist() { const p = this.prey.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  aimAt(dt, aim, rate = 5) { return aim + wrap(this.toPlayer() - aim) * (1 - Math.exp(-rate * dt)); }
  stain(at, o) { const c = czern(this.G, at, o); (this.stains = (this.stains ?? []).filter((q) => !q.e.dead)).push(c); return c; }
  /** Gdzie mag będzie za t sekund, jeśli nie zmieni kierunku. */
  ahead(t) { const { pos, vel } = this.prey; return V(pos.x + vel.x * t, 0, pos.z + vel.z * t).clampLength(0, ARENA_R - 1); }
  lead(t) { const p = this.ahead(t); return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  /** Ile metrów jest stąd do krawędzi areny w kierunku dir. */
  edge(O, dir) { const b = O.x * dir.x + O.z * dir.z; return -b + Math.sqrt(Math.max(0, b * b - O.x * O.x - O.z * O.z + ARENA_R * ARENA_R)); }
  /** Coś, co toczy się obok głównego ataku: palce po podłodze, następna ręka. Przerwany atak gasi też to. */
  also(gen) { gen.next(); this.tasks.push(gen); }
  /** Ciężar: cios całym ciałem w podłogę. Ciało przysiada, posadzka się trzęsie, czerń rozbryzguje. */
  slam(at, k, o) { const { fx } = this.G; play(k < 1 ? 'mglap' : 'mgdlon', null, { vol: k > 1 ? 1.1 : 1 }); fx.shake(.45 + .35 * k); this.G.hitstop(.03 + .03 * k); fx.light(V(at.x, 2, at.z), 0xdfeaff, 170 * k, .3); this.debris(at, 1.6 * k); this.press_ = Math.min(1, k); return this.stain(at, o); }
  strike(dmg, from, poise = 50) { const r = this.G.player.hurt(dmg, from, poise); if (r === true) { this.rytm = 0; this.G.hitstop(.075); this.G.fx.shake(.55); } if (r === 'parry') { this.rytm++; this.recoil = 1; this.jolt = 1; } return r; }

  /** Zasięg ma wszędzie, więc odległość nie wybiera ataku. Nie powtarza pięciu ostatnich, łączy od trzech do pięciu w jedno długie combo, potem traci oddech. */
  next() {
    if (this.debiut) { const n = this.phase > 2 ? 'tlum' : 'spojrzenie'; this.debiut = false; this.recent = [n, ...this.recent].slice(0, 5); this.start(n); return; } // po przemianie od razu pokazuje, co potrafi nowa arena
    if (this.left <= 0) { this.last = 'dyszy'; this.script = this.dyszy(); return; }
    const W = { szpony: 4, pchniecia: 4, seria: 4, cios: 3, dlon: 3, ziemia: 3, wir: 2, calosc: 2, promien: 3, gilotyny: 3, cienie: 3, klatka: 4, trzech: 4, spojrzenie: 4, tlum: 4 }, L = Object.entries(W).filter(([k]) => !this.recent.includes(k) && ATTACKS[k].from <= this.phase); let r = Math.random() * L.reduce((s, [, w]) => s + w, 0), name = L[0][0]; for (const [k, w] of L) if ((r -= w) <= 0) { name = k; break; }
    this.recent = [name, ...this.recent].slice(0, 5); this.orbit = Math.random() < .5 ? -1 : 1; this.start(name);
  }
  start(name) { this.last = this.prev = name; this.duet = null; this.script = this[name](); this.G.hud.attack(ATTACKS[name].text.split(': ').pop(), 1.8); }
  update(dt) {
    this.patrzNaZrywy(); if (!this.script) { if (!this.track && this.goal.b[0] < .5) this.go([[.6, 'stoi']]); const p = this.prey.pos, live = !(this.G.trening?.on && !this.G.trening.set.attacks), d = this.dist(); // między atakami krąży wokół maga, zamiast iść prosto na niego
      if (live || d > 13) { const a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + (live ? this.orbit * .5 : 0); this.roam = V(p.x + Math.sin(a) * 9, 0, p.z + Math.cos(a) * 9).clampLength(0, ARENA_R - 5); } else this.roam = this.pos; }
    this.tasks = this.tasks.filter((g) => !g.next(dt).done); 
    super.update(dt);
  }
  moveTo(x, z, speed, dt) { this.pace = (this.pace ?? 0) + (Math.min(speed, 7, Math.hypot(x - this.pos.x, z - this.pos.z) * 1.6) - (this.pace ?? 0)) * (1 - Math.exp(-4 * dt)); super.moveTo(x, z, this.pace, dt); }

  // ---------- ruch
  /** Krótki doskok: ciało wyciąga się w smugę i zbiera kawałek dalej. */
  *doskok(x, z, D = .2) {
    const A = this.pos.clone(), B = V(x, 0, z).clampLength(0, ARENA_R - 4); if (A.distanceTo(B) < 1) return; play('mgdos'); this.fast = 1;
    yield* this.wait(D, (k, dt) => { this.pos.lerpVectors(A, B, 1 - (1 - k) ** 2.2); this.smoke = 1 + Math.sin(k * Math.PI) * 1.4; this.crouch = Math.sin(k * Math.PI) * .10; this.face(this.toPlayer(), dt, 9); });
    this.fast = 0; this.crouch = 0; this.smoke = 1;
  }
  /** Teleport przez podłogę: zapada się w plamę, a z drugiej plamy wyrasta gotowy do ciosu. d: odległość od maga, bok: o ile obchodzi go kątem; at: konkretne miejsce. */
  *tep(d, bok = 0, { at, pose = 'rece' } = {}) {
    const A = this.pos.clone(), p = this.ahead(.25), a = Math.atan2(A.x - p.x, A.z - p.z) + bok; let to = at ?? V(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d); if (!at && to.length() > ARENA_R - 3) { to = V(p.x - Math.sin(a) * d, 0, p.z - Math.cos(a) * d); if (to.length() > ARENA_R - 3) to.clampLength(0, ARENA_R - 3); }
    play('mgtep'); this.go([[.12, 'kuca']]); const o = this.stain(A, { r: 3, angle: Math.atan2(to.x - A.x, to.z - A.z) });
    yield* this.wait(.15, (k) => { o.k = Math.min(1, k * 1.2); this.rise = -1.16 * k * k; this.under = k > .5; this.smoke = 1 + k * 1.4; }); this.gone = 1; this.fade(o, .28);
    const n = this.stain(to, { r: 3.4, drops: 0 }); yield* this.wait(.17, (k) => { n.k = smooth(k); });
    this.pos.copy(to); this.angle = this.toPlayer(); this.snapTo(pose); this.plant(); this.rise = -1.16; this.gone = 0; this.debris(to, .7);
    yield* this.wait(.19, (k, dt) => { this.rise = -1.16 * (1 - k) ** 2.4; this.under = k < .3; this.smoke = 2.2 - 1.2 * k; this.face(this.toPlayer(), dt, 12); }); this.rise = 0; this.under = false; this.smoke = 1; this.fade(n, .3);
  }
  /** Staje w odległości d od maga; bok: o ile obchodzi go kątem. */
  *podejdz(d, bok = 0, D = .2) { const p = this.prey.pos, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + bok; yield* this.doskok(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, D); }

  // ---------- tempo, którego nie da się nauczyć na pamięć (fazy II i III; faza I uczy ataków)
  /**
   * Zamach o zwykłej długości w: zwraca { wind, trzyma }. trzyma > 0: przytrzymany, w szczycie odchyla się i napina jeszcze raz (przytrzymane), a pole na podłodze od początku pokazuje prawdziwy czas.
   * Czasem szybszy. Nigdy dwa przytrzymane pod rząd. Im więcej ciosów z rzędu gracz odbił, tym częściej przytrzymuje. W fazie I tylko ostatni cios serii i tylko przy takim graczu.
   */
  zamach(w, koniec = false) {
    const f = this.phase, seria = Math.min(this.rytm, 4); let h = f < 2 ? (koniec && seria >= 3 ? .35 : 0) : [.17, .24][f - 2] + seria * .10; if (this.trzymal) h = 0;
    this.trzymal = Math.random() < h; if (this.trzymal) { this.rytm = Math.min(this.rytm, 1); const e = .32 + Math.random() * .16; return { wind: w + e, trzyma: e }; }
    return { wind: f > 1 && w > .3 && Math.random() < .22 ? Math.max(.27, w * .78) : w, trzyma: 0 };
  }
  /** Pozy zamachu q: dochodzi do niego jak zwykle, a przytrzymany odchyla się i unosi jeszcze wyżej, z głową do tyłu, zamiast uderzyć. */
  przytrzymane(q, wind, trzyma, e = .16) {
    const w = wind - trzyma; if (!trzyma) return [[w * .6, q], [w * 1.05, deeper(q, e)]];
    const g = deeper(q, e + .22), wyzej = { ...g, p: [g.p[0], g.p[1] + .05, g.p[2] - .07], c: [g.c[0] - .20, g.c[1], g.c[2]], h: [g.h[0] - .30, g.h[1]] }; const nizej = { ...g, p: [g.p[0], g.p[1] - .07, g.p[2] - .02], c: [g.c[0] + .22, g.c[1], g.c[2]] };
    return [[w * .6, q], [w * .95, deeper(q, e)], [w + trzyma * .25, wyzej], [wind - .22, wyzej], [wind * 1.03, nizej]];
  }
  /** Żar dłoni w czasie zamachu. Przytrzymany cios przygasa, a na .22 s przed uderzeniem dłoń (albo ostrze) rozbłyska i boss przysiada: to znak, że teraz. */
  zar(k, wind, trzyma, tempo = 1.2) {
    if (!trzyma) return smooth(k * tempo); const left = (1 - k) * wind; if (left > .22) return .4 * smooth(k * 3);
    if (this.heat < .5) { const { fx } = this.G, L = this.heatOn ? [this.arms[this.heatOn > 0 ? 1 : 0]] : this.arms; play('mgkont', null, { vol: .8 }); for (const a of L) { fx.burst(a.hand, { n: 18, color: [1.9, 2.1, 2.4], speed: 9, size: .34, life: .3 }); fx.light(a.hand.clone(), 0xdfeaff, 240, .22); } }
    return 1;
  }
  /** Strona, z której wychodzi z podłogi: trzy zrywy z rzędu w tę samą stronę i zwykle czeka właśnie tam. */
  strona(s) { if (this.phase < 2) return s; const z = this.zrywy; if (z.length > 2 && z.every((q) => q === z[0]) && Math.random() < .75) return z[0]; return Math.random() < .5 ? -1 : 1; }
  /** Zapamiętuje, w którą stronę wokół bossa mag się zrywa: tylko zrywy, które już były. */
  patrzNaZrywy() {
    const P = this.G.player, d = P.dashT; if (d > (this.bylZryw ?? 0) + .01 && !this.gone) { const a = wrap(Math.atan2(P.dashDir.x, P.dashDir.z) - Math.atan2(this.pos.x - P.pos.x, this.pos.z - P.pos.z)); if (Math.abs(a) > .5 && Math.abs(a) < 2.65) this.zrywy = [...this.zrywy, Math.sign(a)].slice(-3); } this.bylZryw = d;
  }
  /** Zakończenie serii szponów. Faza I: oburącz z góry. Dalej także zmyłka przez podłogę albo ostrze z daleka, nigdy dwa razy to samo. */
  *koncowka(s) {
    const L = (this.phase < 2 ? ['oburacz'] : ['oburacz', 'zmylka', 'ostrze']).filter((q) => this.phase < 2 || q !== this.kon), q = this.kon = L[Math.floor(Math.random() * L.length)];
    if (q === 'zmylka') yield* this.zmylka(s); else if (q === 'ostrze') { yield* this.tep(9, 1.3 * this.strona(s), { pose: 'bierze' }); yield* this.tnie(.72, 1); yield* this.wait(.2, (k) => { this.heat = 1 - k; }); } else yield* this.obureka(Math.random() < .5 ? .62 : 1.0);
  }
  /** Unosi obie ręce, ale zamiast uderzyć zapada się w podłogę (pole gaśnie) i wychodzi z boku ze szponami. */
  *zmylka(s) {
    const aim = this.toPlayer(), e = this.tell(this.pos, { w: 7, len: 13, angle: aim, dur: .95, hold: .06 }); this.heatOn = 0; play('mgkont'); this.go([[.34, 'oba'], [.46, 'kuca']]); yield* this.wait(.42, (k, dt) => { this.face(aim, dt, 9); this.heat = .5 * Math.sin(k * Math.PI); }); e.dead = true; this.heat = 0;
    yield* this.tep(6, 1.9 * this.strona(s)); yield* this.drapie(s, { wind: .42, D: .13 }); yield* this.drapie(-s, { wind: .28, D: .12 });
  }

  // ---------- ataki
  *calosc() { yield* this.rozplyw(); yield* this.cios(.7); }

  *szpony() {
    const s = Math.random() < .5 ? 1 : -1, zle = this.phase > 1; if (this.dist() > 7) yield* this.tep(5.5, (Math.random() - .5) * 1.6);
    yield* this.drapie(s, { wind: .42, D: .13 }); yield* this.drapie(-s, { wind: .25, D: .12 }); if (zle && Math.random() < .3) yield* this.drapie(s, { wind: .34, D: .13 });
    yield* this.tep(5.5, zle && Math.random() < .35 ? 1.35 * this.strona(s) : Math.PI * .85); // znika i jest za plecami, później czasem z boku
    yield* this.drapie(s, { wind: .34, D: .13 }); yield* this.drapie(-s, { wind: .28, D: .12 }); yield* this.tep(6, 1.8 * this.strona(s)); yield* this.drapie(-s, { wind: .32, D: .13 }); if (this.dist() > 9) yield* this.tep(6, .6 * s); yield* this.koncowka(s); yield* this.wraca(.6);
  }
  /** Jedno machnięcie szponami: s to ręka. Skręt po poprzednim ciosie jest już zamachem do następnego. */
  *drapie(s, { wind: w0 = .4, D = .16, r = 10.5, arc = 1.35, dmg = 12, step = 3.6 } = {}) {
    const { fx, player } = this.G, { wind, trzyma } = this.zamach(w0); let aim = this.toPlayer(); this.go(this.przytrzymane(side(s, 'drapWeź'), wind, trzyma)); this.heatOn = s; play('mgwd', wind, { vol: wind > .35 ? 1 : .7 });
    const e = this.tell(this.pos, { r, arc, angle: aim, dur: wind, hold: .06 });
    yield* this.wait(wind, (k, dt) => { if (k < .8) aim = this.aimAt(dt, aim, 12); this.face(aim, dt, 12); e.obj.rotation.y = aim; e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); this.heat = this.zar(k, wind, trzyma); });
    play('mgszp'); fx.shake(.2); this.go([[D, side(s, 'drapPo')]]); yield* this.luk(s, { aim, D, r, arc, dmg, step, from: 1.5, to: -1.3, reach: .80, y: [.72, .26], claw: true }); this.heat *= .4;
  }
  /** Dłoń albo ostrze po łuku; trafia dokładnie wtedy, gdy przechodzi przez maga. */
  *luk(s, { aim, D, r, arc, dmg, step, from, to, reach, y, claw, blade, rev = 1 }) {
    const { player } = this.G, O = this.pos.clone(), dir = V(Math.sin(aim), 0, Math.cos(aim)), cut = this.slash(O, aim, { s: s * rev, r: Math.min(r, 34), arc, claw }), key = s > 0 ? 'r' : 'l', long = clamp(this.edge(O, dir) / H, 1.1, 4.6); let hit = false, moved = 0, prev = arc;
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; const k = clamp(t / D, 0, 1), e = k * k * (3 - 2 * k), th = lerp(from, to, e), bow = Math.sin(k * Math.PI); cut.k.value = e; const g = step * e - moved; moved += g; this.pos.addScaledVector(dir, g).clampLength(0, ARENA_R - 3); this.face(aim, dt, 9);
      this.over = blade ? { r: [Math.sin(th * rev) * .48, lerp(y[0], y[1], e) + .08 * smooth((k - .6) / .4), Math.cos(th) * .42 + .02], d: [Math.sin(th * rev), lerp(.06, (.16 - lerp(y[0], y[1], e)) / long, bow), Math.cos(th)], n: [-Math.cos(th) * rev, 0, Math.sin(th * rev)], L: [lerp(.86, long, bow)] } : { [key]: [Math.sin(th) * s * reach, lerp(y[0], y[1], e), Math.cos(th) * reach * .95 + .04] };
      const a = wrap(Math.atan2(player.pos.x - O.x, player.pos.z - O.z) - aim) * s * rev, now = lerp(arc, -arc, e);
      if (!hit && Math.hypot(player.pos.x - O.x, player.pos.z - O.z) < r && a <= prev + .06 && a >= now - .06 && player.pos.y < 3.4) hit = !!this.strike(dmg, O);
      prev = now;
    }
    this.over = null; cut.fade = true;
  }
  /** Oburącz z góry: wolniejsze, cięższe i dalej sięga. */
  *obureka(w0 = .75) {
    const { fx, player } = this.G, { wind, trzyma } = this.zamach(w0, true); let aim = this.toPlayer(); this.go(this.przytrzymane(POSE.oba, wind, trzyma, .2)); this.heatOn = 0; this.wdech(wind);
    const e = this.tell(this.pos, { w: 7, len: 13, angle: aim, dur: wind, hold: .06 });
    yield* this.wait(wind, (k, dt) => { if (k < .78) aim = this.aimAt(dt, aim, 9); this.face(aim, dt, 9); e.obj.rotation.y = aim; e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); this.heat = this.zar(k, wind, trzyma, 1.1); });
    const O = this.pos.clone(), dir = V(Math.sin(aim), 0, Math.cos(aim)), D = .17, far = clamp(this.dist() + 1, 5.5, 10); this.go([[D * .9, 'obaPo']]); play('mgrzut');
    for (let t = 0; t < D;) { const dt = yield; t += dt; const k = clamp(t / D, 0, 1), e2 = k * k, y = lerp(1.08, .05, e2), z = lerp(-.1, (far - 1.4) / H, Math.sin(k * Math.PI / 2)); this.over = { l: [lerp(-.45, .14, e2), y, z], r: [lerp(.45, -.14, e2), y, z] }; this.pos.addScaledVector(dir, 7 * dt).clampLength(0, ARENA_R - 3); }
    const at = O.clone().addScaledVector(dir, far), c = this.slam(at, 1, { r: 5, angle: aim }); this.also(this.palceBiegna(at, aim, [-.5, 0, .5], .5));
    const x = player.pos.x - O.x, z = player.pos.z - O.z, f = x * dir.x + z * dir.z, b = Math.abs(x * dir.z - z * dir.x); if (f > -1 && f < 13 && b < 3.5 && player.pos.y < 2.2) this.strike(18, O, 60);
    yield* this.wait(.30, (k) => { c.k = 1 - (1 - k) ** 3; this.heat = 1 - k; }); this.fade(c, .3); this.over = null;
  }
  /** Zimny wdech przed ciosem: tyle sekund, ile trwa zamach. */
  wdech(w) { play(w < .6 ? 'mgwd' : 'mgzam', w); }
  *wraca(D = .6) { this.go([[D, 'stoi']]); this.heat = 0; this.heatOn = 1; yield* this.wait(this.oddech(D) * .9, (k, dt) => { if (k > .3) this.face(this.toPlayer(), dt, 3); }); }
  fade(c, d) { const old = c.e.step, from = c.out; let t = 0; c.e.step = (k, dt, o, e) => { t += dt; c.out = Math.min(1, from + (1 - from) * t / d); old(k, dt, o, e); }; }
  debris(at, k = 1) { const { fx } = this.G; for (let i = 0; i < 2; i++) fx.burst({ x: at.x, y: .3, z: at.z }, { n: Math.round(16 * k), color: i ? [.9, .95, 1.1] : [.25, .27, .32], speed: 6 + i * 4, up: 5 + i * 4, size: .32, life: .55, gravity: 16, spread: 1.4 * k }); }

  /** Laser z księżyca: cienka nić światła celuje, promień przecina arenę po linii, a rozcięta posadzka chwilę potem wybucha kolcami światła, szerzej niż sam promień. Linie kładą się wzdłuż biegu maga. Na koniec promień schodzi obok i goni. Faza I: dwie linie, II: trzy, III: dwa razy na krzyż i dwa goniące. */
  *promien() {
    const { plac } = this, f = this.phase, two = f > 2, n = [2, 3, 2][f - 1], wind = [.85, .72, .85][f - 1], D = .5, r = 2.6, P = this.prey.pos;
    const at = [V(5, 0, -21), V(-20, 0, -11), V(20, 0, -11)].sort((a, b) => b.distanceTo(P) - a.distanceTo(P))[0]; yield* this.tep(0, 0, { at });
    const up = { ...POSE.wznosi2, h: [-.4, -.2], k: [1, 1.5] }, down = { ...POSE.uderza, k: [1, 1.5] }; let a = Math.random() * TAU; this.heatOn = 1; plac.moc = 1.1; this.wdech(.45); this.go([[.4, up], [.6, deeper(up, .15)]]); yield* this.wait(.45, (k, dt) => { this.face(this.toPlayer(), dt, 6); this.heat = smooth(k); this.smoke = 1 + .8 * k; });
    for (let i = 0; i < n; i++) {
      const w = wind + (i ? 0 : .2), v = this.prey.vel; if (Math.hypot(v.x, v.z) > 3) a = Math.atan2(v.x, v.z) + (Math.random() - .5) * .7; const C = this.ahead(w * .5).clampLength(0, 25);
      const L = (two ? [a, a + 1.2 + Math.random() * .7] : [a]).map((q) => { const d = V(Math.sin(q), 0, Math.cos(q)), z = this.edge(C, d), b = this.edge(C, d.clone().negate()), A = C.clone().addScaledVector(d, -b); this.tell(A, { w: r * 2, len: z + b, angle: q, dur: w, hold: D }); return { A, B: C.clone().addScaledVector(d, z) }; });
      if (i) this.go([[w * .5, up], [w, deeper(up, .2)]]); play('mgcel', w);
      yield* this.wait(w, (k, dt) => { this.face(this.toPlayer(), dt, 5); this.heat = .5 + .5 * k; if (!i || k > .4) plac.moc = 1.0 + .16 * k; L.forEach((l, j) => plac.snopy[j].nic(plac.zrodlo(j), l.A, k)); });
      this.go([[.16, down], [.4, down], [.8, up]]); L.forEach((l, j) => this.also(this.snop(j, l, D, r))); a += 1.1 + Math.random() * .9; yield* this.wait(D + .12, (k, dt) => this.face(this.toPlayer(), dt, 5));
    }
    yield* this.wait(.35, (k, dt) => { this.face(this.toPlayer(), dt, 5); plac.moc = .7; });
    const T = [2.6, 3.2, 3.3][f - 1]; let q = Math.random() * TAU; for (let j = 0; j < (two ? 2 : 1); j++, q += Math.PI) this.also(this.goni(j, q, T, j ? .82 : 1)); this.G.hud.attack('Goni cię: ostry zwrot albo zryw!', 1.8);
    this.go([[.3, up], [.75, deeper(up, .25)], [.95, down], [T * .5 + .7, deeper(down, .15)], [T + .75, down]]); yield* this.wait(T + .95, (k, dt) => { this.face(this.toPlayer(), dt, 4); this.heat = .6 + .4 * Math.sin(k * 20) ** 2 * (1 - k); });
    this.heat = 0; this.smoke = 1; plac.moc = .92; yield* this.wraca(.8);
  }
  /** Jeden przebieg promienia od A do B, a za nim wybuch wzdłuż szczeliny. */
  *snop(j, { A, B }, D, r) {
    const { fx } = this.G, { plac } = this, s = plac.snopy[j], src = plac.zrodlo(j), dir = B.clone().sub(A), len = dir.length(), Q = A.clone(), R = 4.6, E = D + .42, W = .2, mur = plac.mur(); dir.divideScalar(len); let hit = false, was = 0, puff = 0, grom = .06, znak = false; plac.moc = .4; plac.slad(A, B, D, r); if (!j) { play('mgprom'); this.G.hitstop(.04); } fx.shake(.6); fx.light(V(A.x, 5, A.z), 0xcfe6ff, 300, .5);
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; const f = Math.min(1, t / D) * len; Q.copy(A).addScaledVector(dir, f); s.swiec(src, Q, r * (1 + .7 * Math.exp(-t * 14)), clamp(t / .04, 0, 1) * clamp((D - t) / .08 + .25, 0, 1)); fx.shake(dt * 1.8); this.pryska(Q, r, (puff += dt) > .03 && !(puff = 0));
      if (!znak && t > D * .5) { znak = true; this.tell(A, { w: R * 2, len, angle: Math.atan2(dir.x, dir.z), dur: E - t, hold: W }); } // szersze pole pokazuje się dopiero za promieniem
      if ((grom -= dt) < 0) { grom = .11; const z = Math.random() * TAU, q = V(Q.x + Math.sin(z) * 7, .2, Q.z + Math.cos(z) * 7); fx.lightning(V(Q.x, 5, Q.z), q, [1.3, 1.65, 2.1], .2, .05); }
      if (!hit) hit = this.wLinii(A, dir, was - 1.5, f + 1.5, r + .2, 16); was = f;
    }
    fx.light(V(B.x, 4, B.z), 0xcfe6ff, 220, .35); for (let t = 0; t < .12;) { t += yield; s.swiec(src, Q, r, Math.max(0, .25 * (1 - t / .12))); } s.on(false);
    yield* this.wait(Math.max(.01, E - D - .12)); mur.start(A, B, W, R); if (!j) play('mgwyb'); fx.shake(.7); hit = false; was = 0;
    for (let t = 0; t < W + .06;) { const dt = yield; t += dt; const f = Math.min(1, t / W) * len; Q.copy(A).addScaledVector(dir, f); this.pryska(Q, R, true); if (!hit) hit = this.wLinii(A, dir, was - 3, f + 1, R + .1, 14); was = f; }
  }
  /** Czy mag stoi na odcinku pasa; jeśli tak, dostaje. */
  wLinii(A, dir, from, to, w, dmg) { const p = this.G.player.pos, x = p.x - A.x, z = p.z - A.z, g = x * dir.x + z * dir.z, b = Math.abs(x * dir.z - z * dir.x); return b < w && g > from && g < to && !!this.strike(dmg, V(p.x - dir.x * 3, 0, p.z - dir.z * 3)); }
  pryska(Q, r, go) { if (go) for (let i = 0; i < 2; i++) this.G.fx.burst({ x: Q.x, y: .3, z: Q.z }, { n: 7, color: i ? [1.3, 1.6, 2] : [.22, .24, .28], speed: 6 + i * 4, up: 9 + i * 3, size: i ? .3 : .6, life: .6, gravity: 16, spread: r }); }
  /** Promień schodzi obok maga i goni go po podłodze: jest coraz szybszy od biegu, ale słabo skręca. */
  *goni(j, q, T, tempo) {
    const { fx, player } = this.G, { plac } = this, s = plac.snopy[j], src = plac.zrodlo(j), r = 2.3, p0 = this.prey.pos, Q = V(p0.x + Math.sin(q) * 13, 0, p0.z + Math.cos(q) * 13); if (Q.length() > 27) Q.set(p0.x - Math.sin(q) * 13, 0, p0.z - Math.cos(q) * 13).clampLength(0, 27);
    this.tell(Q, { r: r + .2, dur: .75 }); if (!j) play('mgcel', .75); yield* this.wait(.75, (k) => s.nic(src, Q, k)); if (!j) play('mgprom', null, { vol: .8 }); this.gonia++; fx.shake(.6); fx.light(V(Q.x, 5, Q.z), 0xcfe6ff, 300, .5);
    const ku = () => Math.atan2(this.prey.pos.x - Q.x, this.prey.pos.z - Q.z); let a = ku(), od = Q.clone(), slad = 0, puff = 0, grom = 0, cd = 0;
    for (let t = 0; t < T;) {
      const dt = yield; t += dt; cd -= dt; const v = lerp(8.5, 14.5, t / T) * tempo, d = wrap(ku() - a), m = 2.7 * dt; a += clamp(d, -m, m); Q.x += Math.sin(a) * v * dt; Q.z += Math.cos(a) * v * dt; Q.clampLength(0, 29.5); s.swiec(src, Q, r * (1 + .8 * Math.exp(-t * 12)), clamp(t / .04, 0, 1)); fx.shake(dt * 1.5); this.pryska(Q, r, (puff += dt) > .05 && !(puff = 0));
      if ((slad += dt) > .15) { slad = 0; plac.slad(od, Q, .05, r * .8); od = Q.clone(); } if ((grom -= dt) < 0) { grom = .16; const z = Math.random() * TAU; fx.lightning(V(Q.x, 5, Q.z), V(Q.x + Math.sin(z) * 6, .2, Q.z + Math.cos(z) * 6), [1.3, 1.65, 2.1], .2, .05); }
      if (cd <= 0 && Math.hypot(player.pos.x - Q.x, player.pos.z - Q.z) < r + .1 && this.strike(16, Q.clone())) cd = 1;
    }
    this.gonia--; play('mgkon'); fx.shake(.5); fx.light(V(Q.x, 4, Q.z), 0xcfe6ff, 260, .4); fx.ring(Q, [1.2, 1.5, 1.8], 8, .4); this.pryska(Q, 3, true); for (let t = 0; t < .16;) { t += yield; s.swiec(src, Q, r * (1 + t * 3), Math.max(0, 1 - t / .16)); } s.on(false);
  }

  /** Każe spadać gilotynom: ostrze uderza, cięcie biegnie rowkiem przez całą arenę, a potem zawraca, już nie rowkiem. Pojedyncze wraca łukiem przez miejsce, w którym jest mag, trzy naraz wracają środkami między rowkami, a siedem obraca się jak wachlarz tak, żeby jedno szło prosto w maga. */
  *gilotyny() {
    const { plac } = this, f = this.phase, plan = [[1, 2, 2], [2, 2, 3], [2, 2, 7]][f - 1], F = .26, P = this.prey.pos;
    const luki = Array.from({ length: 14 }, (_, m) => { const a = Math.PI + (m + .5) / 14 * TAU; return V(Math.sin(a) * 22, 0, Math.cos(a) * 22); }).filter((q) => q.distanceTo(P) > 14); yield* this.tep(0, 0, { at: luki[Math.floor(Math.random() * luki.length)] ?? V(0, 0, -22) });
    const up = { ...POSE.wznosi2, k: [1, 1.5] }, down = { ...POSE.uderza, k: [1, 1.5] }, patrz = (k, dt) => this.face(this.toPlayer(), dt, 5); this.heatOn = 1; this.wdech(.35); this.go([[.35, up]]); yield* this.wait(.35, (k, dt) => { patrz(k, dt); this.heat = smooth(k); }); let nr = 0;
    for (const n of plan) {
      const big = n > 2, wind = n > 3 ? 1.1 : big ? .9 : [.78, .66, .62][f - 1]; if (big) { this.go([[.4, up], [.9, deeper(up, .2)]]); while (!plac.wszystkie()) patrz(0, yield); }
      const p = this.obiegnie(nr++ % 2 ? .15 : wind + F + .35), rowek = (i) => { const a = Math.PI + i / 7 * TAU; return Math.abs(p.x * Math.cos(a) - p.z * Math.sin(a)); }, L = [0, 1, 2, 3, 4, 5, 6].filter((i) => plac.wolne(i)).sort((a, b) => rowek(a) - rowek(b)).slice(0, n); L.forEach((i, j) => this.also(this.gilotyna(i, wind, F, big ? n : 0, j))); if (n > 3) this.G.hud.attack('Wszystkie naraz: między rowki!', 1.6);
      const gap = big ? wind + F : [.85, .68, .66][f - 1]; this.go(big ? [[wind * .9, deeper(up, .3)], [wind + F, down], [wind + F + .5, up], [wind + F + 1.3, down], [wind + F + 2, up], [wind + F + 2.9, down]] : [[gap * .35, down], [gap, up]]); yield* this.wait(gap, (k, dt) => { patrz(k, dt); this.heat = .5 + .5 * Math.sin(k * Math.PI); });
    }
    if (f === 1) this.go([[.3, up], [.6, down]]); while (!plac.wszystkie()) patrz(0, yield); this.heat = 0; yield* this.wraca(.8);
  }
  /** Gdzie będzie mag za t sekund, jeśli dalej biegnie dookoła środka. */
  obiegnie(t) { const { pos, vel } = this.prey, r = Math.hypot(pos.x, pos.z), om = r > 3 ? (pos.z * vel.x - pos.x * vel.z) / (r * r) : 0, k = Math.atan2(pos.x, pos.z) + t * clamp(om, -1.6, 1.6); return V(Math.sin(k) * r, 0, Math.cos(k) * r); }
  /** O ile obrócić wachlarz siedmiu cięć, żeby jedno z nich przeszło przez maga (za t sekund). */
  wachlarz(t) { const p = this.obiegnie(t), s = TAU / 14, d = Math.atan2(p.x, p.z) - Math.PI; return d - Math.round(d / s) * s; }
  /** Jedno ostrze: cięcie rowkiem i powrót. */
  *gilotyna(i, wind, F, big, nr = 0) {
    const { fx } = this.G, { plac } = this, a = Math.PI + i / 7 * TAU, dir = V(-Math.sin(a), 0, -Math.cos(a)), v = 78; plac.tnij(i, wind, F); this.tell(dir.clone().multiplyScalar(-30), { w: big > 3 ? 6.2 : big ? 4.8 : 4, len: 60, angle: a + Math.PI, dur: wind + F + 10 / v, hold: 60 / v }); yield* this.wait(wind + F); play('mgspad', null, { vol: big > 3 ? 1.25 : 1 }); play('mgplet', 71 / v, { vol: big ? 1.15 : 1 }); fx.shake(.3);
    let P = null; const Tb = big > 3 ? .6 : big ? .52 : .55, W = big > 3 ? 6.2 : big ? 4.8 : 4, // siedem naraz: pasy stykają się przy brzegu, więc nie ma miejsca bezpiecznego przez cały atak
      zwrot = () => {
      if (big) { const q = a + Math.PI + (big > 3 ? this.wachlarz(.25) : TAU / 28), e = V(Math.sin(q), 0, Math.cos(q)); P = [e.clone().multiplyScalar(30), e.multiplyScalar(-31)]; this.tell(P[0], { w: W, len: 61, angle: q + Math.PI, dur: Tb, hold: 61 / 62 }); if (big > 3 && !i) this.G.hud.attack('Wracają prosto na ciebie!', 1.6); return; }
      const A = dir.clone().multiplyScalar(30), m = this.obiegnie(nr % 2 ? .1 : Tb + .2).clampLength(0, 27), k = Math.atan2(m.x - A.x, m.z - A.z) + (Math.random() < .5 ? -1 : 1) * (.35 + Math.random() * .3), e = V(Math.sin(k), 0, Math.cos(k)), X = m.clone().addScaledVector(e, this.edge(m, e) + 1), c = m.clone().multiplyScalar(2).addScaledVector(A, -.5).addScaledVector(X, -.5);
      P = Array.from({ length: 33 }, (_, j) => { const t = j / 32; return A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(X, t * t); }); let l = 0; P.forEach((q, j) => { if (j) l += q.distanceTo(P[j - 1]); }); this.tell(V(), { path: P, w: W, dur: Tb, hold: l / 56 });
    }; let czeka = 0;
    yield* this.pletwaBiegnie(i, [dir.clone().multiplyScalar(-40), dir.clone().multiplyScalar(31)], v, 9, (r, dt) => { if (P) czeka += dt; else if (r > 40) zwrot(); }, W / 2);
    if (!P) zwrot(); yield* this.wait(Math.max(.02, Tb - czeka)); if (!big || !i || big === 3) play('mgplet', big ? 61 / 62 : 1.1, { vol: big ? 1.25 : 1.1 }); yield* this.pletwaBiegnie(i, P, big ? 62 : 56, 0, null, W / 2);
    if (big > 3) { // faza III: jeszcze raz, znowu prosto na maga
      const q = a + Math.PI + this.wachlarz(.45), e = V(Math.sin(q), 0, Math.cos(q)), A = e.clone().multiplyScalar(30); this.tell(A, { w: W, len: 61, angle: q + Math.PI, dur: .56, hold: 61 / 66 }); if (!i) this.G.hud.attack('I jeszcze raz!', 1.4); yield* this.wait(.56); if (!i) play('mgplet', 61 / 66, { vol: 1.25 }); yield* this.pletwaBiegnie(i, [A, e.multiplyScalar(-31)], 66, 0, null, W / 2);
    }
    plac.ostrza[i].tnie = false;
  }
  /** Czarna płetwa biegnie po punktach P z prędkością v i zostawia szczelinę; od: po ilu metrach zaczyna się szczelina. */
  *pletwaBiegnie(i, P, v, od, co, w = 2) {
    const { fx, player } = this.G, { plac } = this, fin = plac.pletwy[i], S = [0]; fin.o.scale.set(w / 1.6, .75 + w / 8, 1); for (let j = 1; j < P.length; j++) S.push(S[j - 1] + P[j].distanceTo(P[j - 1])); const len = S[S.length - 1], Q = V(), d = V(); let hit = false, was = 0, puff = 0, rysa = false, j = 1;
    for (let r = 0; r < len;) {
      const dt = yield; r += v * dt; co?.(r, dt); const f = Math.min(r, len); while (j < P.length - 1 && S[j] < f) j++; d.copy(P[j]).sub(P[j - 1]).normalize(); Q.copy(P[j - 1]).addScaledVector(d, f - S[j - 1]); if (!rysa && r > od) { rysa = true; if (P.length > 2) plac.sladPo(P, len / v, 1.3); else plac.slad(P[0].clone().addScaledVector(d, od), P[1], (len - od) / v, 1.3); }
      fin.daj(Q, Math.atan2(d.x, d.z), clamp(r / 8, 0, 1) * clamp((len - r) / 7, 0, 1)); fx.shake(dt * .7); if ((puff += dt) > .05) { puff = 0; fx.burst({ x: Q.x, y: .3, z: Q.z }, { n: 6, color: Math.random() < .5 ? [1.3, 1.5, 1.8] : [.22, .24, .28], speed: 6, up: 7, size: .38, life: .5, gravity: 16, spread: 1 }); }
      const x = player.pos.x - Q.x, z = player.pos.z - Q.z, g = x * d.x + z * d.z; if (!hit && Math.abs(x * d.z - z * d.x) < w && g < 2.2 && g > was - r - 1.5) hit = !!this.strike(15, V(player.pos.x - d.x * 3, 0, player.pos.z - d.z * 3)); was = r;
    }
    fin.on(false);
  }

  /** Wyjście z cienia: zapada się w posadzkę, a na plac kładą się cienie gilotyn i przecinają się tam, gdzie jest mag. Z jednego, z jasnym konturem, wypada i tnie na wylot, w pozostałych po kolei spadają ostrza. Po przelocie zawraca i skacze za magiem. Trzy razy, coraz szybciej, a za trzecim zostaje i tnie jeszcze raz. Od fazy II zwodzi: kontur zapala się na jednym cieniu i przeskakuje na inny. Faza I: po dwa cienie, II: po trzy, III: po cztery. */
  *cienie() {
    const { plac } = this, f = this.phase, n = [2, 3, 4][f - 1]; yield* this.znika();
    for (let r = 0; r < 3; r++) {
      const wind = [.96, .88, .86][f - 1] - r * .08, p = this.obiegnie(r % 2 ? .1 : wind * .7).clampLength(0, 26), L = [];
      const W = [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = Math.PI + i / 7 * TAU, A = V(Math.sin(a) * 30, 0, Math.cos(a) * 30), l = A.distanceTo(p), kat = Math.atan2(p.x - A.x, p.z - A.z); return { A, kat, dir: V(Math.sin(kat), 0, Math.cos(kat)), l, los: Math.random() }; }).filter((q) => q.l > 13).sort((a, b) => a.los - b.los);
      for (const q of W) if (L.length < n && L.every((o) => Math.abs(Math.sin(o.kat - q.kat)) > .42)) { q.len = q.l + Math.min(9, this.edge(p, q.dir)); L.push(q); } // cienie nigdy nie leżą prawie na sobie
      play('mgcien'); L.forEach((q, j) => { q.c = plac.cien(); q.c.start(q.A, q.kat, q.len, .42); if (j) this.also(this.ostrzeCienia(q, wind + .06 + j * [.3, .24, .2][f - 1])); });
      yield* this.zCienia(L[0], wind, r === 2, f > 1 && (r === 1 || Math.random() < .4) ? L[1] : null, f > 1 || r === 1); if (r < 2) yield* this.wait([.34, .26, .26][f - 1] + (L.length - 1) * .08);
    }
    yield* this.tnie(.62, 1); yield* this.wraca(.7);
  }
  /** Zapada się w plamę i zostaje pod posadzką. */
  *znika() { play('mgzni'); this.go([[.12, 'kuca']]); const o = this.stain(this.pos.clone(), { r: 3.4 }); yield* this.wait(.18, (k) => { o.k = Math.min(1, k * 1.2); this.rise = -1.16 * k * k; this.under = k > .5; this.smoke = 1 + k * 1.4; }); this.gone = 1; this.heat = 0; this.fade(o, .28); }
  /** Boss wypada z cienia przy brzegu i przelatuje nim na wylot z wyciągniętym ostrzem; zostaje: nie chowa się po cięciu. */
  *zCienia(q, wind, zostaje, zmylka, nawrot) {
    const { fx, player } = this.G, { plac } = this, w = 5, D = zostaje ? .36 : nawrot ? .32 : .24, A = q.A.clone().addScaledVector(q.dir, 4), far = Math.max(6, this.edge(A, q.dir) - (zostaje ? Math.max(4, this.edge(A, q.dir) - q.l - 5) : 4)), B = A.clone().addScaledVector(q.dir, far); let Z = .22; if (zmylka) { Z = .42; play('mgkont'); yield* this.wait(.24, (k) => { zmylka.c.u.uE.value = Math.min(1, k * 1.6); }); play('mgkont'); yield* this.wait(.18, (k) => { zmylka.c.u.uE.value = 1 - k; q.c.u.uE.value = k; }); } else { play('mgkont'); yield* this.wait(Z, (k) => { q.c.u.uE.value = k; }); }
    const reszta = Math.max(.42, wind - Z); this.tell(q.A, { w, len: far + 6, angle: q.kat, dur: reszta, hold: D }); yield* this.wait(reszta - .26);
    this.pos.copy(A); this.angle = q.kat; this.snapTo('bierze'); this.plant(); this.rise = -1.16; this.gone = 0; this.heatOn = 1; play('mgwyr'); this.debris(A, 1); this.go([[.26, deeper(POSE.bierze, .25)]]); yield* this.wait(.26, (k) => { this.rise = -1.16 * (1 - Math.min(1, k * 1.5)) ** 2.4; this.under = k < .2; this.smoke = 2; this.heat = k; }); this.rise = 0; this.under = false;
    play('mgskok'); fx.shake(.7); this.fast = 1; this.go([[D * .8, 'po']]); plac.slad(A, B, D, 1.5); q.c.gas(); let hit = false, was = -5; const c = this.slash(A.clone().setY(1.5), q.kat, { r: 11, arc: 1.3 }); c.fade = true;
    for (let t = 0; t < D;) { const dt = yield; t += dt; const e = Math.min(1, t / D), k = zostaje || nawrot ? 1 - (1 - e) ** 2.2 : e, g = far * k; c.k.value = e; this.pos.lerpVectors(A, B, k); this.pryska(this.pos, 1.2, true); if (!hit) hit = this.wLinii(q.A, q.dir, was - 1, g + 6, w / 2 + .1, 16); was = g; }
    this.fast = 0; this.smoke = 1; if (zostaje) { fx.shake(.3); this.debris(B, 1.2); yield* this.wait(.45, (k, dt) => this.face(this.toPlayer(), dt, 7 * smooth(k * 1.4))); } else { if (nawrot) yield* this.nawrot(); yield* this.znika(); }
  }
  /** Od razu po przelocie zawraca i skacze tam, dokąd mag właśnie uciekł. */
  *nawrot() {
    const { fx } = this.G, D = .22, wind = this.phase > 1 ? .46 : .54, A = this.pos.clone(), a0 = this.lead(.3), w = 4.4, e = this.tell(A, { w, len: 62, angle: a0, dur: wind, hold: D }); let kat = a0; this.go([[wind * .85, POSE.bierze], [wind, deeper(POSE.bierze, .1)]]); this.wdech(wind);
    yield* this.wait(wind, (k, dt) => { if (k < .55) kat += wrap(this.lead(.22) - kat) * (1 - Math.exp(-14 * dt)); this.face(kat, dt, 14 * smooth(k * 3)); e.obj.rotation.y = kat; this.heat = smooth(k); }); this.angle = kat;
    const dir = V(Math.sin(kat), 0, Math.cos(kat)), far = Math.max(4, this.edge(A, dir) - 4), B = A.clone().addScaledVector(dir, far); play('mgskok'); fx.shake(.6); this.fast = 1; this.go([[D * .8, 'po']]); this.plac.slad(A, B, D, 1.5); const c = this.slash(A.clone().setY(1.5), kat, { r: 11, arc: 1.3 }); c.fade = true; let hit = false, was = -5;
    for (let t = 0; t < D;) { const dt = yield; t += dt; const k = Math.min(1, t / D), g = far * k; c.k.value = k; this.pos.lerpVectors(A, B, k); this.pryska(this.pos, 1.2, true); if (!hit) hit = this.wLinii(A, dir, was - 1, g + 3, w / 2 + .1, 16); was = g; }
    this.fast = 0;
  }
  /** Ostrze spada w cieniu: od jego końca w stronę brzegu; dur: po ilu sekundach. */
  *ostrzeCienia(q, dur) {
    const { fx } = this.G, W = .2, dir = q.dir.clone().negate(), E = q.A.clone().addScaledVector(q.dir, q.len), w = 6.4; yield* this.wait(.22); this.tell(E, { w, len: q.len, angle: q.kat + Math.PI, dur: dur - .22, hold: W }); yield* this.wait(dur - .22);
    q.c.tnij(W); play('mgspad', null, { vol: .9 }); fx.shake(.45); this.plac.slad(E, q.A, W, 1.6); let hit = false, was = 0; const Q = V();
    for (let t = 0; t < W + .04;) { const dt = yield; t += dt; const g = Math.min(1, t / W) * q.len; Q.copy(E).addScaledVector(dir, g); this.pryska(Q, 2.4, true); if (!hit) hit = this.wLinii(E, dir, was - 1, g + 2, w / 2, 14); was = g; }
  }

  /** Spojrzenie księżyca: rozpływa się, a jego twarz wychodzi na tarczę księżyca. Światło jej oczu pali całą arenę poza cieniami gilotyn. W cieniu nie da się zostać: zaraz po błysku spada w nim ostrze. W fazie III najbliższy cień potrafi zniknąć. Na koniec boss spada z nieba. */
  *spojrzenie() {
    const { plac } = this, { twarz, spojrz, kula } = plac, { fx, player } = this.G, f = this.phase, n = [2, 3, 3][f - 1], U = twarz.u; yield* this.znika(); play('mgtwarz'); twarz.daj(1, 1.0); this.G.hud.attack('Patrzy z księżyca: schowaj się w cieniu!', 2.2); kula.leci(-.55, 5); yield* this.wait(1.15, (k) => { if (k > .5 && kula.c.b < 0) kula.leci(.45, 6); U.uO.value = .35 * smooth((k - .6) / .4); plac.moc = .92 - .25 * k; });
    for (let r = 0; r < n; r++) {
      const znik = f > 2 && r > 0, wind = [2.0, 1.8, 1.7][f - 1] - r * .08 + (znik ? .4 : 0), L = this.schrony(znik ? 3 : 2 + (f > 1)); L.forEach((q) => { q.c = plac.cien(); q.c.start(q.A, q.kat, q.len, .4); }); play('mgcien'); spojrz.start(L); this.also(this.pozniej(wind - .95, () => play('mgcel', .95))); const strona = r % 2 ? -1 : 1; let zgasl = !znik;
      yield* this.wait(wind, (k, dt) => { const zostalo = (1 - k) * wind; if (zostalo > .5) kula.leci(.35 + .3 * k, 3, strona * 10 + clamp(player.pos.x, -20, 20) * .9, -strona * .13); else if (zostalo > .10) kula.leci(-.35, 7); else kula.leci(1.05, 17, clamp(player.pos.x, -20, 20) * .5, strona * .05); spojrz.u.uK.value = Math.max(.001, k); U.uG.value += (clamp(player.pos.x / 18, -1, 1) - U.uG.value) * (1 - Math.exp(-5 * dt)); U.uO.value = .35 + .15 * k + .5 * smooth((k - .8) / .2); U.uZ.value = .3 + k * k; if (!zgasl && k > .30) { zgasl = true; L[0].zgasl = true; L[0].c.gas(); spojrz.pola(); play('mgkont'); this.G.hud.attack('Ten cień znika: do następnego!', 1.4); } });
      play('mgpatrz'); fx.shake(.9); this.G.hitstop(.05); fx.light(V(0, 14, -26), 0xdfeaff, 420, .6); let hit = false; const W = .26, S = [V(), V()], Q = V();
      for (let t = 0; t < W + .14;) {
        const dt = yield; t += dt; const z = -32 + 66 * t / W, a = clamp(t / .04, 0, 1) * clamp((W + .14 - t) / .12, 0, 1); spojrz.u.uF.value = z; U.uZ.value = 2; for (const j of [0, 1]) { const s = j ? 1 : -1, zz = clamp(z, -29, 27); twarz.oko(s, S[j]); Q.set(s * Math.min(14, Math.sqrt(Math.max(0, 840 - zz * zz)) * .55), 0, zz); plac.snopy[j].swiec(S[j], Q, 3.4, a); this.pryska(Q, 4, t < W); }
        if (!hit && z > player.pos.z && t < W + .06 && !spojrz.schowany(player.pos)) hit = !!this.strike(16, V(player.pos.x, 0, player.pos.z - 4));
      }
      for (const s of plac.snopy) s.on(false); spojrz.gas(); kula.leci(.45, 5); const zywe = L.filter((q) => !q.zgasl).sort((a, b) => this.odCienia(a) - this.odCienia(b)), dur = [.80, .68, .62][f - 1]; zywe.forEach((q, j) => { if (j) q.c.gas(); else this.also(this.ostrzeCienia(q, dur)); }); yield* this.wait(dur + .1, (k) => { U.uO.value = lerp(1, .35, smooth(k)); U.uZ.value = 1 - .7 * k; });
    }
    play('mgzbi'); twarz.daj(0, .45); kula.leci(-.6, 6, 0, 0); plac.moc = .92; yield* this.wait(.45); kula.dom(2.6); yield* this.spada({ wind: f > 1 ? .95 : 1.1, palce: f > 1 ? 6 : 0 }); yield* this.wraca(.8);
  }
  odCienia(q) { const p = this.G.player.pos, x = p.x - q.A.x, z = p.z - q.A.z; return Math.abs(x * q.dir.z - z * q.dir.x); }
  /** Cienie kładą się od strony księżyca: pierwszy najbliżej maga, ale nigdy na nim, następne dalej, po obu stronach. */
  schrony(n) {
    const P = this.prey.pos, s = P.x > 9 ? -1 : P.x < -9 ? 1 : Math.random() < .5 ? -1 : 1, L = [], od = [s * (8 + Math.random() * 2.5), -s * (12 + Math.random() * 3), s * (21 + Math.random() * 3), -s * (24 + Math.random() * 3)];
    for (const o of od) { if (L.length >= n) break; const x = P.x + o, z = clamp(P.z, -16, 16); if (Math.hypot(x, z) > 25.5) continue; const kat = (Math.random() - .5) * .4, dir = V(Math.sin(kat), 0, Math.cos(kat)), p = V(x, 0, z), b = this.edge(p, dir.clone().negate()), len = b + Math.min(this.edge(p, dir), 9 + Math.random() * 12); L.push({ A: p.addScaledVector(dir, -b), kat, dir, len }); }
    return L;
  }
  /** Spada z nieba w miejsce at (albo tam, dokąd biegnie mag) i uderza oburącz; palce: ile szponów rozbiega się potem po podłodze. */
  *spada({ wind = 1, at = null, r = 8, palce = 0 } = {}) {
    const { player } = this.G, goni = !at, D = .30, C = (at ?? this.ahead(.4)).clone().clampLength(0, ARENA_R - 4), e = this.tell(C, { r, dur: wind, hold: .08 }); this.wdech(wind);
    yield* this.wait(wind - D, (k, dt) => { if (goni && k < .85) { C.lerp(this.ahead(.35), 1 - Math.exp(-7 * dt)).clampLength(0, ARENA_R - 4); e.obj.position.set(C.x, e.obj.position.y, C.z); } });
    this.pos.copy(C); this.angle = this.toPlayer(); this.snapTo('oba'); this.plant(); this.was.copy(this.pos); this.gone = 0; this.under = false; this.fast = 1; this.rise = 4.6; this.smoke = 2.4; this.heatOn = 0; this.heat = 1; play('mgrzut'); this.go([[D * .55, deeper(POSE.oba, .1)], [D, 'obaPo']]);
    yield* this.wait(D, (k) => { this.rise = 4.6 * (1 - k ** 1.5); }); this.rise = 0; this.fast = 0; this.smoke = 1.4; this.landT = .45; const c = this.slam(C, 1.35, { r: r + .4, angle: this.angle }); this.debris(C, 2);
    if (Math.hypot(player.pos.x - C.x, player.pos.z - C.z) < r && player.pos.y < 2.6) this.strike(18, C, 70); if (palce) { const a = this.angle + (Math.random() - .5) * .5; this.also(this.palceBiegna(C, a, Array.from({ length: palce }, (_, i) => i / palce * TAU), .55)); }
    yield* this.wait(.35, (k) => { c.k = 1 - (1 - k) ** 3; this.heat = 1 - k; }); this.fade(c, .35);
  }

  /** Klatka: cztery ściany kolców zamykają maga w kwadracie, a boss spada z nieba w sam środek. Faza II: z miejsca uderzenia rozbiegają się szpony, III: druga klatka, obrócona. */
  *klatka() {
    const f = this.phase; yield* this.znika();
    for (let q = 0; q < (f > 2 ? 2 : 1); q++) {
      const C = this.ahead(.35).clampLength(0, 19), a0 = Math.random() * TAU, h = 8.2, w = [.78, .70, .62][f - 1], odst = .13; for (let i = 0; i < 4; i++) this.also(this.sciana(C, a0 + i * Math.PI / 2, h, w + i * odst)); play('mgcien'); yield* this.wait(w - .1);
      yield* this.spada({ at: C, r: 10.6, wind: [1.15, 1.05, .98][f - 1], palce: f > 1 && (f < 3 || q) ? 8 : 0 }); if (f > 2 && !q) { yield* this.wait(.12); yield* this.znika(); }
    }
    yield* this.wait(.2); yield* this.wraca(.8);
  }
  /** Jedna ściana klatki: linia przez całą arenę, w odległości h od środka C, w stronę kąta a. */
  *sciana(C, a, h, wind) {
    const n = V(Math.sin(a), 0, Math.cos(a)), d = V(n.z, 0, -n.x), M_ = C.clone().addScaledVector(n, h); if (M_.length() > ARENA_R - 2) return; const A = M_.clone().addScaledVector(d, -this.edge(M_, d.clone().negate())), B = M_.clone().addScaledVector(d, this.edge(M_, d)), len = A.distanceTo(B), W = .16; this.tell(A, { w: 3.4, len, angle: Math.atan2(d.x, d.z), dur: wind, hold: W }); yield* this.wait(wind);
    this.plac.mur().start(A, B, W, 1.7); this.plac.slad(A, B, W, 1.3); play('mgwyb', null, { vol: .75 }); this.G.fx.shake(.3); let hit = false, was = 0; for (let t = 0; t < W + .05;) { const dt = yield; t += dt; const g = Math.min(1, t / W) * len; if (!hit) hit = this.wLinii(A, d, was - 2, g + 1, 1.8, 14); was = g; }
  }

  /** Trzech naraz: z jego ciała wychodzą dwie czarne kopie bez oczu. Stają dookoła maga i pchają jednocześnie, za każdym razem z innych stron, a potem po kolei przelatują przez środek. */
  *trzech() {
    const f = this.phase, K = this.lapy; yield* this.tep(12, 1.2); let baza = Math.atan2(this.pos.x - this.prey.pos.x, this.pos.z - this.prey.pos.z); for (const o of K) { o.ramie = null; o.kopia = { pos: this.pos.clone(), kat: this.angle }; o.diss.value = 0; o.hot.k = 0; o.show(true); } play('mgsplit');
    for (let r = 0; r < [2, 3, 3][f - 1]; r++) { baza += r ? Math.PI / 3 + (Math.random() - .5) * .3 : 0; yield* this.obstaw(baza, 12.5, r ? .24 : .34); yield* this.pchajaRazem([.80, .72, .66][f - 1], r % 2 ? -1 : 1); yield* this.wait(.10); }
    for (let r = 0; r < (f > 2 ? 2 : 1); r++) {
      baza += Math.PI / 3; yield* this.obstaw(baza, 14, .26); const w = [.66, .56, .50][f - 1], co = [.34, .28, .25][f - 1]; const ja = f > 1 ? Math.floor(Math.random() * 3) : 2, [k0, k1] = [0, 1, 2].filter((i) => i !== ja), moj = w + co * ja; this.heatOn = 1; this.go([[w * .7, 'bierze'], [moj, deeper(POSE.bierze, .15)]]); // w fazie I prawdziwy leci ostatni, dalej losowo
      this.also(this.przelot(K[0].kopia, w + co * k0)); this.also(this.przelot(K[1].kopia, w + co * k1)); yield* this.przelot(null, moj); yield* this.wait(.12 + co * (2 - ja), (k, dt) => this.face(this.toPlayer(), dt, 5));
    }
    yield* this.wait(.28, (k) => { for (const o of K) o.diss.value = k; }); for (const o of K) { o.kopia = null; o.show(false); o.diss.value = 0; } yield* this.wraca(.8);
  }
  /** Trzy ciała suną na swoje miejsca dookoła maga: pierwsze (boss) pod kątem a, odległość R. */
  *obstaw(a, R, D) {
    const C = this.ahead(.25).clampLength(0, ARENA_R - 3.5 - R), T_ = [0, 1, 2].map((i) => V(C.x + Math.sin(a + i * TAU / 3) * R, 0, C.z + Math.cos(a + i * TAU / 3) * R)), od = [this.pos.clone(), ...this.lapy.map((o) => o.kopia.pos.clone())]; play('mgdos'); this.fast = 1; const P = this.prey.pos;
    yield* this.wait(D, (k, dt) => { const e = 1 - (1 - k) ** 2.2; this.pos.lerpVectors(od[0], T_[0], e); this.face(this.toPlayer(), dt, 14); this.smoke = 1 + Math.sin(k * Math.PI) * 1.4; this.lapy.forEach((o, i) => { const q = o.kopia; q.pos.lerpVectors(od[i + 1], T_[i + 1], e); q.kat += wrap(Math.atan2(P.x - q.pos.x, P.z - q.pos.z) - q.kat) * (1 - Math.exp(-16 * dt)); }); }); this.fast = 0; this.smoke = 1;
  }
  /** Wszystkie trzy pchają w tej samej chwili; każde celuje osobno. */
  *pchajaRazem(wind, s) {
    const { fx, player } = this.G, D = .12, key = s > 0 ? 'r' : 'l', lock = 1 - .32 / wind, B = [{ pos: this.pos, kat: this.angle }, ...this.lapy.map((o) => o.kopia)], ZAS = 17, E = B.map((q) => this.tell(q.pos, { w: 3, len: ZAS, angle: q.kat, dur: wind, hold: .1 })); this.go([[wind * .6, side(s, 'pchWeź')], [wind * 1.05, deeper(side(s, 'pchWeź'), .3)]]); this.heatOn = s; this.wdech(wind);
    yield* this.wait(wind, (k, dt) => { this.heat = smooth(k * 1.2); B.forEach((q, i) => { if (k < lock) { const p = this.ahead(i === 1 ? .05 : .24); q.kat += wrap(Math.atan2(p.x - q.pos.x, p.z - q.pos.z) - q.kat) * (1 - Math.exp(-13 * dt)); } E[i].obj.rotation.y = q.kat; }); this.face(B[0].kat, dt, 14); });
    const L = B.map((q) => { const O = q.pos.clone(), dir = V(Math.sin(q.kat), 0, Math.cos(q.kat)); return { O, dir }; }), len = ZAS, O = L[0].O, dir = L[0].dir; let hit = false; play('mgpch', null, { vol: 1.2 }); fx.shake(.5); this.press_ = .4; this.go([[D, side(s, 'pchPo')]]);
    for (let t = 0; t < D + .09;) { const dt = yield; t += dt; const k = clamp(t / D, 0, 1), R = lerp(2, len - 1.2, 1 - (1 - k) ** 2); this.over = { [key]: this.local(O.x + dir.x * R, lerp(4.2, 1.5, k), O.z + dir.z * R) }; if (!hit) for (const l of L) if (!hit) hit = this.wLinii(l.O, l.dir, 0, R + .8, 1.8, 13); }
    this.over = null; this.heat = .3;
  }
  /** Jedno ciało (kopia q albo on sam) przelatuje przez maga na drugą stronę. */
  *przelot(q, wind) {
    const { fx } = this.G, D = .24, b = q ?? { pos: this.pos, kat: this.angle }, e = this.tell(b.pos, { w: 4.4, len: 62, angle: b.kat, dur: wind, hold: D }), lock = 1 - .32 / wind; if (!q) this.wdech(wind);
    yield* this.wait(wind, (k, dt) => { if (k < lock) { const p = this.ahead(.2); b.kat += wrap(Math.atan2(p.x - b.pos.x, p.z - b.pos.z) - b.kat) * (1 - Math.exp(-14 * dt)); } if (!q) { this.face(b.kat, dt, 14); this.heat = smooth(k); } e.obj.rotation.y = b.kat; });
    const A = b.pos.clone(), dir = V(Math.sin(b.kat), 0, Math.cos(b.kat)), far = Math.max(4, this.edge(A, dir) - 4), B = A.clone().addScaledVector(dir, far); if (!q) { this.fast = 1; this.go([[D * .8, 'po']]); } play('mgskok'); fx.shake(.5); this.plac.slad(A, B, D, 1.4); const c = this.slash(A.clone().setY(1.5), b.kat, { r: 11, arc: 1.3 }); c.fade = true; let hit = false, was = -4;
    for (let t = 0; t < D;) { const dt = yield; t += dt; const k = Math.min(1, t / D), g = far * (1 - (1 - k) ** 1.8); c.k.value = k; b.pos.copy(A).addScaledVector(dir, g); this.pryska(b.pos, 1.2, true); if (!hit) hit = this.wLinii(A, dir, was - 1, g + 3, 2.3, 14); was = g; } if (!q) this.fast = 0;
  }
  /** Kopia: to samo ciało przeniesione w inne miejsce i obrócone. */
  odbij(o, list, t) {
    const K = this.G.camera.position, cienko = (x, y, z) => smooth((Math.hypot(x - K.x, y - K.y, z - K.z) - 3) / 4); // tuż przy kamerze kopia cienieje, żeby nie zasłaniać widoku
    const q = o.kopia, d = q.kat - this.angle, c = Math.cos(d), s = Math.sin(d), { x: px, z: pz } = this.pos, X = (x, z) => q.pos.x + (x - px) * c + (z - pz) * s, Z_ = (x, z) => q.pos.z - (x - px) * s + (z - pz) * c; o.bones(list.map((b) => { const ax = X(b[0], b[2]), az = Z_(b[0], b[2]), bx = X(b[4], b[6]), bz = Z_(b[4], b[6]); return [ax, b[1], az, b[3] * cienko(ax, b[1], az), bx, b[5], bz, b[7] * cienko(bx, b[5], bz)]; }));
    o.at.copy(q.pos); o.T.value = o.Tn.value = t; o.u.uVeil.value = VEIL.value; o.amt.value = this.smoke ?? 1; o.hot.k = 0;
  }

  /** Tłum sięga: zza krawędzi areny, od strony posągów, wbiegają równoległe czarne ręce. Druga fala idzie z naprzeciwka dokładnie tam, gdzie przed chwilą było wolne. */
  *tlum() {
    const { plac } = this; yield* this.tep(0, 0, { at: V(0, 0, 0).addScaledVector(this.prey.pos, -1).setLength(20) }); const up = { ...POSE.wznosi2, k: [1.5, 1.5], l: [-.40, 1.25, -.05] }, down = { ...POSE.uderza, k: [1.5, 1.5], l: [-.22, .10, .74], r: [.22, .10, .74], c: [1.05, 0, 0] }; this.heatOn = 0; let a = Math.random() * TAU; const N_ = 4;
    for (let r = 0; r < N_; r++) {
      const wind = .82 - r * .05, co = .54 - r * .02, krok = 11, p = this.ahead(wind * .6), d = V(Math.sin(a), 0, Math.cos(a)), n = V(d.z, 0, -d.x), s0 = p.x * n.x + p.z * n.z; this.go([[wind * .8, up], [wind, deeper(up, .15)], [wind + .16, down], [wind + co, down]]); this.wdech(wind); play('mgcien', null, { vol: .7 });
      this.also(this.rzadRak(d, n, s0, krok, wind)); this.also(this.rzadRak(d.clone().negate(), n, s0 + krok / 2, krok, wind + co, co - .04)); yield* this.wait(wind + co + .18, (k, dt) => { this.face(this.toPlayer(), dt, 5); this.heat = Math.sin(k * Math.PI); }); a += Math.PI / 2 + (Math.random() - .5) * .5;
    }
    yield* this.wraca(.9);
  }
  *rzadRak(d, n, s0, krok, wind, znak = .82) { // znak: ile przed uderzeniem widać pola; druga fala pokazuje się dopiero, gdy bije pierwsza
    const L = [], w = 6.4, D = .22; for (let i = -6; i <= 6; i++) { const s = s0 + i * krok; if (Math.abs(s) > ARENA_R - 4) continue; const b = Math.sqrt(ARENA_R * ARENA_R - s * s), A = V(n.x * s - d.x * b, 0, n.z * s - d.z * b); L.push({ A, len: b * 2 }); }
    const kat = Math.atan2(d.x, d.z), T0 = Math.min(wind, znak); yield* this.wait(wind - T0 + .001); for (const l of L) this.tell(l.A, { w, len: l.len, angle: kat, dur: T0, hold: D }); yield* this.wait(T0); play('mgpal'); play('mgpch', null, { vol: .8 }); this.G.fx.shake(.5); for (const l of L) { l.c = this.stain(l.A, { r: 2.9, len: l.len, angle: kat, drops: 0 }); this.debris(l.A.clone().multiplyScalar(.95), .5); } let hit = false, was = 0;
    yield* this.wait(D, (k) => { for (const l of L) { l.c.k = k; if (!hit) hit = this.wLinii(l.A, d, was * l.len - 1, k * l.len + 1, w / 2, 14); } was = k; }); for (const l of L) this.fade(l.c, .26);
  }

  /** Trzy pchnięcia złożoną dłonią, na przemian: szybkie, szybkie i opóźnione. Ręka wydłuża się przez pół areny. */
  *pchniecia() {
    let s = Math.random() < .5 ? 1 : -1; if (this.dist() < 7) yield* this.tep(13, 1.2 * s); const L = [.52, .30, .30, 0, .42, .26, 0, .36, .30, .85];
    for (const wind of L) { if (!wind) { yield* this.tep(12 + Math.random() * 5, (1.5 + Math.random()) * s); continue; } yield* this.pcha(s, wind); s = -s; } yield* this.wraca(.7);
  }
  *pcha(s, wind) {
    const { fx, player } = this.G, key = s > 0 ? 'r' : 'l', D = .12; let aim = this.lead(.2), len = 40; this.go([[wind * .6, side(s, 'pchWeź')], [wind * 1.05, deeper(side(s, 'pchWeź'), .3)]]); this.heatOn = s; this.wdech(wind);
    const e = this.tell(this.pos, { w: 3, len: 60, angle: aim, dur: wind, hold: .1 }), lock = 1 - .19 / wind;
    yield* this.wait(wind, (k, dt) => { if (k < lock) aim += wrap(this.lead(.22) - aim) * (1 - Math.exp(-14 * dt)); this.face(aim, dt, 12); e.obj.rotation.y = aim; e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); this.heat = smooth(k * 1.2); });
    const O = this.pos.clone(), dir = V(Math.sin(aim), 0, Math.cos(aim)); let hit = false, went = 0; len = this.edge(O, dir) + 1; play('mgpch'); fx.shake(.35); this.press_ = .4; this.go([[D, side(s, 'pchPo')]]);
    for (let t = 0; t < D + .09;) {
      const dt = yield; t += dt; const k = clamp(t / D, 0, 1), R = lerp(2, len - 1.2, 1 - (1 - k) ** 2); this.over = { [key]: this.local(O.x + dir.x * R, lerp(4.2, 1.5, k), O.z + dir.z * R) }; { const g = 2.6 * smooth(k) - went; went += g; this.pos.addScaledVector(dir, g).clampLength(0, ARENA_R - 3); }
      const x = player.pos.x - O.x, z = player.pos.z - O.z, f = x * dir.x + z * dir.z, b = Math.abs(x * dir.z - z * dir.x); if (!hit && f > 0 && f < R + 1 && b < 1.5 + .3 && player.pos.y < 3) hit = !!this.strike(13, O);
    }
    this.over = null; this.heat = .3;
  }

  /** Bardzo wolno podnosi ogromną dłoń, spuszcza ją tam, gdzie stał mag, a palce biegną dalej po podłodze. Między palcami jest bezpiecznie. */
  *dlon() {
    yield* this.lapa(1, 1.25, [-1.24, -.62, 0, .62, 1.24]); yield* this.lapa(-1, .82 + this.dluzej(), [-1.55, -.93, -.31, .31, .93, 1.55]); // drugie palce biegną tam, gdzie przed chwilą było bezpiecznie
    yield* this.wait(this.oddech(.45), (k) => { this.heat = .5 * (1 - k); }); this.go([[.5, { ...POSE.rece, k: [1.3, 1] }], [1.1, 'stoi']]); yield* this.wait(this.oddech(.95), (k, dt) => { if (k > .4) this.face(this.toPlayer(), dt, 2.5); }); this.heat = 0;
  }
  /** Druga dłoń: czasem wisi dłużej, a czasem spada od razu; długość podnoszenia widać po ręce i po polu. */
  dluzej() { const { wind } = this.zamach(.82, true); return wind - .82; }
  *lapa(s, wind, fan) {
    const { fx, player } = this.G, R = 6.2, key = s > 0 ? 'r' : 'l', at = this.ahead(.3); let aim = this.toPlayer(); this.go([[wind * .24, side(s, 'wznosi1')], [wind * .68, side(s, 'wznosi2')], [wind * 1.04, deeper(side(s, 'wisi'), .12)]]); this.heatOn = s; this.wdech(wind);
    const e = this.tell(at, { r: R, dur: wind, hold: .1 });
    yield* this.wait(wind, (k, dt) => { if (k < .78) at.lerp(this.ahead(.3), 1 - Math.exp(-9 * dt)); const v = at.clone().sub(this.pos); if (v.length() < 4.5) at.copy(this.pos).add(v.setLength(4.5)); aim = Math.atan2(at.x - this.pos.x, at.z - this.pos.z); this.face(aim, dt, 7); e.obj.position.set(at.x, e.obj.position.y, at.z); this.heat = smooth(k * 1.1); });
    const D = .13, from = [...this.now[key]], to = this.local(at.x, .75, at.z); this.go([[D, side(s, 'uderza')]]); play('mgrzut');
    for (let t = 0; t < D;) { const dt = yield; t += dt; const k = clamp(t / D, 0, 1), q = k * k; this.over = { [key]: [lerp(from[0], to[0], k), lerp(from[1], to[1], q * k), lerp(from[2], to[2], k)] }; }
    this.over = { [key]: to }; const c = this.slam(at, 1.3, { r: R + .6, angle: aim }); if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < R && player.pos.y < 2.4) this.strike(22, at, 80);
    this.also(this.palceBiegna(at, aim, fan, .62)); yield* this.wait(.17, (k) => { c.k = 1 - (1 - k) ** 3; }); this.over = null; this.go([[.26, side(s, 'dociska')]]); this.fade(c, .75);
  }
  /** Z miejsca uderzenia biegną po posadzce czarne szpony aż do krawędzi areny; między nimi jest bezpiecznie. */
  *palceBiegna(at, aim, fan, wind) {
    const { fx, player } = this.G, L = fan.map((o) => { const a = aim + o, d = V(Math.sin(a), 0, Math.cos(a)), p = V(at.x + d.x * 3, 0, at.z + d.z * 3); this.tell(p, { w: 2.4, len: 60, angle: a, dur: wind, hold: .06 }); return { a, p, d }; });
    yield* this.wait(wind); play('mgpal'); fx.shake(.4); for (const l of L) l.c = this.stain(l.p, { r: 1.25, len: 58, angle: l.a }); let hit = false;
    yield* this.wait(.3, (k) => { for (const l of L) { l.c.k = k; const x = player.pos.x - l.p.x, z = player.pos.z - l.p.z, f = x * l.d.x + z * l.d.z; if (!hit && f > 0 && f < 58 * k && Math.abs(x * l.d.z - z * l.d.x) < 1.2 && player.pos.y < 1.1) hit = !!this.strike(14, at); } }); for (const l of L) this.fade(l.c, .28);
  }

  /** Nisko przy ziemi obraca się wokół siebie z wyciągniętą ręką: trzeba ją przeskoczyć. */
  *wir() {
    const { fx, player } = this.G, r = 34, wind = .85; if (Math.hypot(this.pos.x, this.pos.z) > 7) yield* this.tep(0, 0, { at: V() }); this.go([[wind * .6, 'niskoWeź'], [wind * 1.05, deeper(POSE.niskoWeź, .2)]]); this.heatOn = 1; this.wdech(wind); const e = this.tell(this.pos, { r, dur: wind, hold: .12 });
    yield* this.wait(wind, (k, dt) => { this.face(this.toPlayer() + .5 * smooth(k), dt, 5); this.heat = smooth(k * 1.1); });
    // ręka przez całą arenę, trzy obroty, każdy szybszy: trzeba skakać w jej tempie
    const A0 = this.angle, D = 3.0, th = 1.25, fala = this.phase > 1 ? (Math.random() < .5 ? .4 : -.4) : 0, turn = (t) => -(4.3 * t + (fala ? .22 : .33) * t * t + fala * Math.sin(2.6 * t)); // dalej ręka raz zwalnia, raz przyspiesza: skakać trzeba patrząc na nią
    this.go([[.18, 'nisko']]); play('mgobr', null, { vol: 1.2 }); fx.shake(.5); let prev = 0, snd = 0; const cut = this.slash(this.pos.clone(), A0, { ring: true, r: 30 });
    for (let t = 0; t < D;) {
      const dt = yield; t += dt; const k = clamp(t / D, 0, 1), w = turn(t), reach = lerp(.7, 3.7, smooth(t * 3.2)) * (1 - .6 * smooth((k - .92) / .08)); this.angle = A0 + w; this.over = { r: [Math.sin(th) * reach, .07, Math.cos(th) * reach], c: [.72 + .08 * Math.sin(w), .55, -.30 + .10 * Math.cos(w)], p: [.05 * Math.sin(w * .5), .26, .04] }; cut.ang.value = w + th; cut.k.value = Math.min(1, t * 4);
      if (w < snd - 3.1) { snd = w; play('mgobr'); fx.shake(.18); }
      const x = player.pos.x - this.pos.x, z = player.pos.z - this.pos.z, a = Math.atan2(x, z) - A0 - th; if (Math.floor((a - w) / TAU) !== Math.floor((a - prev) / TAU) && Math.hypot(x, z) < reach * H + 2 && player.pos.y < .85) this.strike(14, this.pos); prev = w;
    }
    this.angle = wrap(this.angle); this.over = null; cut.fade = true; this.go([[.28, 'rece'], [.95, 'stoi']]); yield* this.wait(this.oddech(.8), (k, dt) => { this.heat = Math.max(0, 1 - k * 2); if (k > .25) this.face(this.toPlayer(), dt, 3.5); }); this.heat = 0;
  }

  /** Wbija rękę w podłogę, a ona wyrasta obok maga i spada na niego. Trzy razy, z każdej strony. */
  *ziemia() {
    const { fx, player } = this.G; this.go([[.32, 'rece'], [.62, 'wbija']]); this.heatOn = 1; this.wdech(.5); yield* this.wait(.5, (k, dt) => this.face(this.toPlayer(), dt, 5)); this.sunk = true; play('mgwbi'); const s = Math.sin(this.angle), c = Math.cos(this.angle), hx = .18 * H, hz = .40 * H, pit = this.stain(V(this.pos.x + hx * c + hz * s, 0, this.pos.z - hx * s + hz * c), { r: 2.8, dur: 9, drops: 0 }); this.pit = pit; yield* this.wait(.18, (k) => { pit.k = k; this.heat = k; });
    const flip = Math.random() < .5 ? 1 : -1, zle = this.phase > 1, cisza = zle ? 1 + Math.floor(Math.random() * 3) : 4; // po której ręce przerwa: w fazie I zawsze przed ostatnią
    for (let i = 0; i < 6; i++) { this.go([[.2, 'wbija'], [.44, 'wbijaMocno'], [.66, 'wbija']]); this.also(this.wyrasta(this.lapy[i % 2], (i % 2 ? flip : this.strona(flip)) * [.75, -.8, 1.35, -1.5, .5, -.4][i], i === 5 ? 1.15 : .86)); yield* this.wait(i === cisza ? .98 : zle && i === cisza + 1 ? .61 : .68); }
    yield* this.wait(1.0); this.go([[.35, 'rece'], [1.0, 'stoi']]); this.pulls = true; yield* this.wait(.3); this.fade(pit, .35); this.pit = null; yield* this.wait(.6, (k, dt) => { this.heat = 1 - k; this.face(this.toPlayer(), dt, 3); }); this.heat = 0;
  }
  /** Jedna łapa: kałuża, szpony, reszta ręki i cios tam, dokąd biegnie mag. */
  *wyrasta(M_, side, wind) {
    const { player } = this.G, R = 4.6, at = this.ahead(.45), a = Math.atan2(this.pos.x - at.x, this.pos.z - at.z) + side, B = V(at.x + Math.sin(a) * 7, 0, at.z + Math.cos(a) * 7); if (B.length() > ARENA_R - 1.5) B.set(at.x - Math.sin(a) * 7, 0, at.z - Math.cos(a) * 7).clampLength(0, ARENA_R - 1.5);
    this.tell(at, { r: R, dur: wind, hold: .1 }); const pool = this.stain(B, { r: 3.0, dur: 4, drops: 0 }), E = (M_.ramie = { B, at, up: 0, down: 0 }); play('mgkal', wind); M_.diss.value = 0; M_.show(true);
    yield* this.wait(wind, (k) => { pool.k = smooth(k * 3.2); E.up = smooth((k - .12) / .6); M_.hot.k = smooth(k) * .9; }); yield* this.wait(.11, (k) => { E.down = k * k; }); E.down = 1;
    const st = this.slam(at, .75, { r: R + .3, angle: Math.atan2(at.x - B.x, at.z - B.z) }); if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < R && player.pos.y < 2.2) this.strike(15, B, 60);
    yield* this.wait(.26, (k) => { st.k = 1 - (1 - k) ** 3; M_.hot.k = 1 - k; M_.diss.value = smooth((k - .35) / .65); }); M_.show(false); this.fade(st, .28); this.fade(pool, .3);
  }

  /** Mieszane tempo: szpony, szpony, znika w bok, pchnięcie, a na koniec długo zawieszone ostrze. */
  *seria() {
    const s = Math.random() < .5 ? 1 : -1, zle = this.phase > 1; yield* this.tep(5.5, Math.PI * .8 * s); yield* this.drapie(s, { wind: .36, D: .13 }); yield* this.drapie(-s, { wind: .24, D: .12 });
    const dlonie = function* () { yield* this.tep(15, 1.4 * this.strona(s)); yield* this.pcha(s, .40); yield* this.pcha(-s, .26); }, gora = function* () { yield* this.tep(7, 2.2 * this.strona(s), { pose: 'oba' }); yield* this.obureka(.55); };
    for (const q of zle && Math.random() < .5 ? [gora, dlonie] : [dlonie, gora]) yield* q.call(this); // dalej kolejność jest losowa
    if (zle && Math.random() < .35) { yield* this.zmylka(s); yield* this.wraca(.7); } else { yield* this.tep(12, -1.5 * this.strona(s), { pose: 'bierze' }); yield* this.cios(zle && Math.random() < .4 ? .72 : 1.05); }
  }

  /** Rozlewa się po całej podłodze, przez chwilę jest wszędzie, a potem widać, gdzie się scala. */
  /** Ile podłogi jest już czarne przy zanurzeniu s (0 stoi, 1 cały pod podłogą). */
  spill(s) { const f = this.obraz.f; f.uOut.value = (6 + (s < .01 ? -6 : 1.2 + 57 * s ** 2.4)) / 62; f.uWell.value = 1 + 5 * s; }
  *rozplyw() {
    const { fx, player } = this.G, f = this.obraz.f, g = this.obraz.ground; f.uFrom.value.set(this.pos.x, this.pos.z); f.uOut.value = f.uIn.value = 0; f.uPool.value = 1; f.uWell.value = 0; g.visible = true;
    this.go([[.35, 'tonie1'], [1.25, 'tonie2']]); play('mgroz'); this.heat = 0;
    // tonie od stóp: czerń rozlewa się dokładnie tak daleko, jak głęboko już wpadł
    yield* this.wait(1.45, (k) => { const s = this.depth = smooth(k * .92 + .04) ** 1.15; this.rise = -1.16 * s; this.under = s > .6; this.smoke = 1 + s * .9; this.spill(s); });
    this.gone = 1; this.spill(1);
    yield* this.wait(.55, (k) => { f.uWell.value = 6 * (1 - k); }); // wszędzie na podłodze
    // miejsce wybiera dopiero teraz: obok gracza, raz z przodu, raz z tyłu, tak żeby sięgał ostrzem
    const P = player.pos, a = this.side = (this.side ?? 0) + 2.1 + Math.random() * 1.4, to = V(P.x + Math.sin(a) * 8, 0, P.z + Math.cos(a) * 8); if (to.length() > ARENA_R - 5) to.set(P.x - Math.sin(a) * 8, 0, P.z - Math.cos(a) * 8); to.clampLength(0, ARENA_R - 5);
    f.uTo.value.set(to.x, to.z); this.pos.copy(to); this.was.copy(to); play('mgzbi');
    let formed = false; const stand = () => { formed = true; this.angle = this.toPlayer(); this.snapTo('wyrasta'); this.plant(); this.under = true; this.gone = 0; this.smoke = 2.2; };
    yield* this.wait(1.05, (k, dt) => { f.uIn.value = Math.min(.998, k); if (k > .62) { if (!formed) stand(); this.rise = lerp(-1.86, -1.55, smooth((k - .62) / .38)); } // z czerni wystaje już sam czubek ostrza
      if (Math.random() < dt * 26) { const b = Math.random() * TAU, r = 3 + Math.random() * 8 * (1 - k); fx.burst({ x: to.x + Math.sin(b) * r, y: .3, z: to.z + Math.cos(b) * r }, { n: 1, color: [1.6, 1.7, 1.8], speed: 1, up: 2.5, size: .3, life: .5 }); } });
    f.uIn.value = 1; if (!formed) stand();
    // wyrasta: najpierw z podłogi wychodzi ostrze, potem oczy, na końcu reszta
    play('mgwst'); fx.shake(.45); fx.light(to.clone().setY(3), 0xdfeaff, 260, .5);
    for (let i = 0; i < 3; i++) fx.burst({ x: to.x, y: .4, z: to.z }, { n: 22, color: [1.8, 1.9, 2.1], speed: 5 + i * 3, up: 7 + i * 3, size: .35, life: .7, gravity: 12, spread: 1.6 });
    yield* this.wait(.78, (k, dt) => { const e = 1 - (1 - k) ** 2.6; if (k > .35) this.under = false; this.rise = lerp(-1.55, 0, e); this.smoke = lerp(2.0, 1, k); f.uPool.value = .16 + .84 * clamp(-this.rise / 1.1, 0, 1) ** .7; // im więcej go wyszło, tym mniej czerni zostaje
      this.face(this.toPlayer(), dt, 6); });
    this.rise = 0; this.landT = .45; yield* this.wait(.22, (k, dt) => { f.uPool.value = .16 * (1 - k); this.face(this.toPlayer(), dt, 6); }); g.visible = false;
  }

  /** Bierze zamach, ręka wydłuża się w ostrze i przecina wszystko przed nim. */
  *cios(wind = .85) {
    yield* this.tnie(wind, 1); if (this.phase > 1 && Math.random() < .35) { yield* this.tep(8, 1.5 * this.strona(Math.random() < .5 ? 1 : -1), { pose: 'bierze' }); yield* this.tnie(.6, 1); } // zamiast cięcia z powrotem znika i tnie z innej strony
    else yield* this.tnie(Math.random() < .5 ? .48 : .80, -1); yield* this.wait(.25, (k) => { this.heat = 1 - k; }); yield* this.wraca(.8);
  }
  /** rev 1: z prawej w lewo, -1: tym samym ostrzem z powrotem. Sięga do krawędzi areny. */
  *tnie(w0, rev) {
    const { fx } = this.G, arc = 1.0, { wind, trzyma } = this.zamach(w0, rev < 0); let aim = this.toPlayer(); const q = rev > 0 ? POSE.bierze : { ...POSE.po, p: [.06, .38, -.10], c: [.20, -1.25, .22], r: [-.34, .62, .12], d: [-.86, .10, -.50] }; this.go(this.przytrzymane(q, wind, trzyma, .2)); this.heatOn = 1; this.wdech(wind);
    const e = this.tell(this.pos, { r: 60, arc, angle: aim, dur: wind, hold: .1 });
    yield* this.wait(wind, (k, dt) => { if (k < .74) aim = this.aimAt(dt, aim, 9); this.face(aim, dt, 9); e.obj.rotation.y = aim; e.obj.position.set(this.pos.x, e.obj.position.y, this.pos.z); this.heat = this.zar(k, wind, trzyma, 1.1); });
    play('mgost'); fx.shake(.6); this.press_ = .8; this.go([[.26, rev > 0 ? 'po' : 'bierze']]); yield* this.luk(1, { aim, D: .24, r: 60, arc, dmg: 17, step: 3, from: 1.35, to: -1.35, y: [.66, .36], blade: true, rev });
  }
  dropCut() { for (const e of this.cuts ?? []) e.dead = true; this.cuts = []; }
  /** Ślad cięcia: czarny półksiężyc z poszarpanym jasnym brzegiem, gaśnie od tyłu. claw: pięć szponów zamiast jednego ostrza, ring: krąg tuż nad podłogą za wirującą ręką. */
  slash(O, aim, { s = 1, r = 12.5, arc = 1.75, claw = false, ring = false } = {}) {
    const k = { value: 0 }, ang = { value: 0 }, u = { uK: k, uF: { value: 0 }, uT: { value: Math.random() * 50 }, uN: { value: claw ? 1 : 0 } }, out = { k, ang, fade: false }, A = ring ? 1.5 : arc + .12, seg = 56, pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) { const q = i / seg, th = ring ? lerp(2.9, 0, q) : lerp(A, -A, q) * s; for (const v of [ring ? .55 : claw ? .42 : .30, 1]) { const R = r * v; pos.push(Math.sin(th) * R, ring ? .55 : claw ? 2.9 - q * 1.5 + v * .4 : lerp(1.1, .2, v) + Math.sin(q * Math.PI) * -.5 + (1 - q) * 2.6 * v + q * .9 * v, Math.cos(th) * R); uv.push(q, v); } if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uK,uF,uT,uN; varying vec2 vUv; float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
        void main(){ float s=vUv.x*1.07, r=vUv.y, back=(uK*1.07-s); if(back<0.) discard; float age=back/.62+uF*1.5; float str=n(vec2(s*5.+uT,r*26.)), str2=n(vec2(s*9.+uT,r*60.)); float px=fwidth(r)*1.3, d, edge;
          if(uN>.5){ float q=(r-.44)/.56*4.6+(n(vec2(s*3.+uT,1.))-.5)*.35, i=floor(q), c=fract(q)-.5; float late=.05*abs(i-2.); float w=(.40-.10*abs(i-2.))*smoothstep(0.,.35,back-late)*(1.-clamp(age-.12*h(vec2(i,uT)),0.,1.))*step(-.5,i)*step(i,4.5); d=(w-abs(c)+(str2-.5)*.10)*.12; edge=abs(d); }
          else { float inner=mix(.62,.93,clamp(age,0.,1.))+(str-.5)*.30*(.3+age); inner=mix(.985,inner,smoothstep(0.,.30,back)); float outer=1.-.05*n(vec2(s*34.+uT,3.))-uF*.03*str2; d=min(min((r-inner),(outer-r)*2.2),(1.05-age+(str2-.5)*.7)*.35); edge=abs(outer-r); }
          float ink=smoothstep(-px,px,d); float rim=smoothstep(.022+px,.003,edge)*step(age,1.2)*(uN>.5?.75:1.)+smoothstep(.016+px,0.,abs(d))*.55; vec3 c=vec3(.95,.98,1.)*(rim*(1.15-.5*clamp(age,0.,1.))+exp(-back*70.)*ink*.25+step(.86,str2)*ink*.22*(1.-clamp(age,0.,1.)));
          float a=ink*(1.-smoothstep(.75,1.,uF)); c*=1.-smoothstep(.5,1.,uF); if(a<.01&&c.b<.01) discard; gl_FragColor=vec4(c,a); }` }));
    m.position.copy(O); m.rotation.y = aim; m.renderOrder = 5; m.frustumCulled = false; let f = 0; const fx = this.G.fx, e = fx.mesh(m, 3, (q, dt) => { u.uT.value += dt * .6; if (ring) m.rotation.y = aim + ang.value; if (out.fade) { f += dt / (claw ? .16 : .26); u.uF.value = Math.min(1, f); if (f >= 1) e.dead = true; } }); (this.cuts = (this.cuts ?? []).filter((q) => !q.dead)).push(e); return out;
  }

  *stagger() {
    const { fx, hud, shards } = this.G; this.clearAttacks(); this.stunned = true; this.poise = this.maxPoise; this.go([[.32, 'kleka']]); this.smoke = 1.5; fx.shake(.7); hud.attack('Ogłuszony! Uderzaj!', 3); play('mgogl'); this.G.hitstop(.16); shards.spawn(3);
    yield* this.wait(3.2, (k) => { this.poise = this.maxPoise * (1 - k); this.smoke = 1.5 - .5 * k; }); this.stunned = false; this.poise = 0; this.toughT = TWARDY; this.go([[.7, 'stoi']]); yield* this.wait(.7);
  }

  /** Super atak maga: ciało wisi na łańcuchach tam, dokąd niesie je hover, szarpie się po każdym cięciu, a przy czerwonym pierścieniu sięga szponami po maga. */
  kazn(dt) {
    const { ult } = this.G, on = !!ult?.active; if (!on) { if (this.wKazni) { this.wKazni = null; this.over = null; this.air = 0; this.smoke = 1; if (this.script && this.stunned) this.go([[.3, 'kleka']]); else if (this.hp > 0) this.go([[.6, 'stoi']]); } this.hover = this.hoverTo = 4.4; this.air = this.unosi ?? 0; return; }
    this.air = Math.max(0, (this.hover - 5.2) * 1.07); const { mode, red, used, beat } = ult, sx = ult.claw > 0 ? 1 : -1, h = this.hands[sx > 0 ? 1 : 0].over, mine = red && !used && h;
    const chce = mode === 'cut' ? 'czeka' : mode === 'launch' ? 'leci' : mode === 'fall' ? 'spada' : mode === 'slam' ? 'lezy' : mode === 'broken' ? 'zrywa' : mine ? `sieg${sx}` : used ? `rana${ult.n % 2}` : 'zwiazany';
    if (chce !== this.wKazni) { this.wKazni = chce; const Z = { czeka: [[.5, 'rece']], leci: [[.16, KAZN.leci]], spada: [[.2, KAZN.spada]], lezy: [[.10, 'pada'], [.6, 'kleka']], zrywa: [[.22, 'oba'], [.9, 'rece']], zwiazany: [[.35, KAZN.zwiazany]], rana0: [[.10, KAZN.rana]], rana1: [[.10, mirror(KAZN.rana)]] }[chce]; this.go(Z ?? [[.4, sx > 0 ? KAZN.zamach : mirror(KAZN.zamach)]]); if (mine) play('mgzam', .6); if (mode === 'slam') play('mgogl'); }
    if (mine && beat > .45) { const p = this.local(h.x, h.y - this.air, h.z), k = sx > 0 ? [1, 1.7] : [1.7, 1]; this.over = { [sx > 0 ? 'r' : 'l']: p, k }; } else this.over = null;
    this.smoke += ((mode === 'slam' ? 2.2 : used ? 2 : 1.3) - this.smoke) * (1 - Math.exp(-8 * dt));
  }

  // ---------- ciało
  animate(dt) {
    const { state, time, ult, player, camera } = this.G, O = this.obraz; VEIL.value = state === 'playing' && this.hp > 0 && !ult?.active ? 1 : 0; O.u.uVeil.value = VEIL.value;
    this.flash = Math.max(0, this.flash - dt * 4); this.recoil = Math.max(0, this.recoil - dt * 3); this.jolt = Math.max(0, (this.jolt ?? 0) - dt * 3.2); this.cueT = Math.max(0, this.cueT - dt); this.lift = 0; this.kazn(dt); const air = this.air;
    this.cialo = this.gone > .35 || this.fast ? 0 : Math.min(2.2, this.cialo + 14 * dt); this.follow(dt); this.spring(dt); this.press_ = Math.max(0, (this.press_ ?? 0) - dt * 3.4);
    const n = this.now, t = time, moved = this.pos.clone().sub(this.was); this.was.copy(this.pos); const sp = dt ? moved.length() / dt : 0, soft = (key, to, rate) => (this[key] = (this[key] ?? to) + (to - (this[key] ?? to)) * (1 - Math.exp(-rate * dt)));
    const calm = soft('calm', this.over ? 0 : 1, 6), br = Math.sin(t * 1.35) * calm, sw = Math.sin(t * .83) * calm, sw2 = Math.sin(t * .83 - .9) * calm, sw3 = Math.sin(t * .83 - 1.7) * calm, go = soft('goSp', Math.min(sp, 16), 7), slychac = state === 'playing' && this.hp > 0 && player.hp > 0;
    trwa('mgpromt', slychac && this.gonia > 0 ? (this.gonia > 1 ? 1 : .85) : 0); trwa('mgsunt', slychac && !this.gone && !this.under && this.mesh.visible ? clamp((go - 1.5) / 7, 0, 1) : 0);
    // układ ciała -> świat; ciało pochyla się tam, dokąd płynie
    const ca = Math.cos(this.angle), sa = Math.sin(this.angle), rise = this.rise * H + air, back = this.recoil * .06 + this.jolt * .03, vx = dt ? moved.x / dt : 0, vz = dt ? moved.z / dt : 0, lx = soft('leanX', clamp(vx * ca - vz * sa, -20, 20) * .006, 6), lz = soft('leanZ', clamp(vx * sa + vz * ca, -20, 20) * .006, 6);
    const W = (x, y, z) => { const e = Math.max(0, y) * 1.2; x += lx * e; z += (lz - back) * e; return V(this.pos.x + (x * ca + z * sa) * H, y * H + rise, this.pos.z + (-x * sa + z * ca) * H); }, Wv = (v) => W(v.x, v.y, v.z);
    const pel = V(n.p[0] + sw * .022, n.p[1] + br * .008 - soft('crouchK', this.crouch ?? 0, 14) - go * .002 - .055 * Math.sin(this.press_ * Math.PI) * this.press_, n.p[2] + sw2 * .008), chest = [n.c[0] + br * .03 - this.jolt * .22 + (air ? this.tilt.x : 0), n.c[1] + sw2 * .09, n.c[2] - sw * .05 + this.tilt.z];
    const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(chest[0], chest[1], chest[2], 'YXZ')), half = new THREE.Quaternion().slerp(Q, .5), hipY = chest[1] * .42, hx = Math.cos(hipY), hz = -Math.sin(hipY);
    // bezwładność: klatka i głowa mają własny ciężar, więc przy każdym szarpnięciu zostają w tyle i dobijają
    const pull = V(), lag = this.bend.map((b, i) => { const g = Wv(V(0, i ? .40 : .24, 0).applyQuaternion(Q).add(pel)).add(pull), om = i ? 13 : 16, z = i ? .72 : .80; if (b.on) b.p.addScaledVector(moved, .7); if (!b.on) { b.p.copy(g); b.v.set(0, 0, 0); b.on = true; } const N = Math.max(1, Math.ceil(dt * 200)), h = dt / N; for (let j = 0; j < N; j++) { b.v.addScaledVector(g.clone().sub(b.p), om * om * h).multiplyScalar(Math.exp(-2 * z * om * h)); b.p.addScaledVector(b.v, h); } const D = b.p.clone().sub(g), m = i ? 1.5 : 1.0, l = D.length(); if (l > 1e-4) D.multiplyScalar(m * Math.tanh(l / m) / l); pull.copy(D); return V((D.x * ca - D.z * sa) / H, D.y * .6 / H, (D.x * sa + D.z * ca) / H); });
    const up = (x, y, z) => { const e = clamp(y / .30, 0, 1); return V(x, y, z).applyQuaternion(half.clone().slerp(Q, e)).add(pel).addScaledVector(lag[0], e ** 1.4); }, neck = up(0, .345, .015).addScaledVector(lag[1], .35), belly = up(sw2 * .008, .10, 0), S = [up(-SH, .285 + br * .006, 0), up(SH, .290 + br * .006, 0)];
    S.forEach((q, i) => { const v = V(...n[i ? 'r' : 'l']).sub(q), l = v.length(); q.addScaledVector(v, Math.min(.06, l * .07) / Math.max(l, .01)); }); // bark idzie za ręką
    const look = wrap(this.toPlayer() - this.angle);
    const hy = chest[1] * .35 + clamp(look, -.9, .9) * (this.stunned ? 0 : .5) + n.h[1] * .3, HQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(n.h[0] + chest[0] * .5 + br * .02, hy, sw3 * .09, 'YXZ')), hd = (x, y, z) => V(x, y, z).applyQuaternion(HQ).add(neck).addScaledVector(lag[1], y * 4);
    const list = [], push = (p, ra, q, rb, free) => { if (!rise && !free) { p = p.clone(); q = q.clone(); p.y = Math.max(p.y, ra + .02); q.y = Math.max(q.y, rb + .02); } list.push([p.x, p.y, p.z, ra, q.x, q.y, q.z, rb]); }, bone = (a, ra, b, rb) => push(Wv(a), ra * H, Wv(b), rb * H), chain = (...q) => { for (let i = 0; i < q.length - 1; i++) bone(...q[i], ...q[i + 1]); };
    // dwie kości między stawem a celem; dalej niż sięgają, kończyna się wydłuża
    const ik = (a, b, l1, l2, pole) => { const v = b.clone().sub(a), D = Math.max(.02, v.length()), str = Math.max(1, D / ((l1 + l2) * .985)); l1 *= str; l2 *= str; const u = v.normalize(), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), sd = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return [a.clone().addScaledVector(u, k).addScaledVector(sd, h), b.clone(), str]; };
    // tułów i głowa
    chain([V(pel.x - .055 * hx, pel.y, pel.z - .055 * hz), .058 * M], [belly, .056 * M], [up(-.05, .235, .005), .082 * M]); chain([V(pel.x + .055 * hx, pel.y, pel.z + .055 * hz), .058 * M], [belly, .056 * M], [up(.05, .235, .005), .080 * M]); chain([S[0], .052 * M], [up(0, .295, -.015), .056 * M], [S[1], .052 * M]); chain([S[0], .05 * M], [belly, .045 * M]); chain([S[1], .05 * M], [belly, .045 * M]);
    chain([up(0, .28, 0), .055 * M], [neck, .034 * M], [hd(0, .035, .015), .038], [hd(0, .078, .016), .052], [hd(.004, .130, .0), .031], [hd(.012, .18, -.035), .004]);
    this.head.copy(Wv(hd(0, .07, 0))); O.eyes.at[0].copy(Wv(hd(-.0265, .072, .058))); O.eyes.at[1].copy(Wv(hd(.0295, .075, .058)));
    // ręce
    let hot = null;
    for (const A of this.arms) {
      const s = A.s, i = s < 0 ? 0 : 1, tgt = V(...n[i ? 'r' : 'l']).add(V(sw3 * .016 * s, br * .014 + sw2 * .010 * s, sw3 * .014)), sh = S[i], [el, hand, str] = ik(sh, tgt, i ? .245 : .255, i ? .235 : .27, V(s * .58, -.3, -.7)), free = !!rise || this.sunk && i, bl = i ? n.b[0] : 0, thin = Math.max(.6, str ** -.32), size = n.k[i];
      const w0 = Wv(sh), w1 = Wv(el), w2 = Wv(hand); if (!free && !rise) w2.y = Math.max(w2.y, .036 * M * H * size + .05); if (!A.mid) A.mid = w1.clone(); A.mid.lerp(w1, 1 - Math.exp(-26 * dt)); if (A.mid.distanceTo(w1) > 1.6 * str) A.mid.sub(w1).setLength(1.6 * str).add(w1); // środek ręki zostaje w tyle za dłonią
      // jedna gładka krzywa: bark, łokieć, dłoń
      const c1 = A.mid.clone().multiplyScalar(2).addScaledVector(w0, -.5).addScaledVector(w2, -.5).lerp(A.mid, .45), at = (k) => w0.clone().multiplyScalar((1 - k) ** 2).addScaledVector(c1, 2 * k * (1 - k)).addScaledVector(w2, k * k), RAD = [.054, .040, .037, .037, .030, .024 + .004 * bl], G5 = 5; for (let j = 0; j < G5; j++) { const f = (q) => RAD[q] * M * H * lerp(1, thin, Math.min(1, q / 2)) * lerp(1, Math.sqrt(size), q / G5); push(at(j / G5), f(j), at((j + 1) / G5), f(j + 1), free); }
      if (free && this.sunk) { let q = 1; for (let j = 0; j <= 20; j++) if (at(j / 20).y < 0) { q = j / 20; break; } const e = at(q); if (this.pit) this.pit.e.obj.position.set(e.x, this.pit.e.obj.position.y, e.z); if (this.pulls && w2.y > .3 * H * size * .5) this.sunk = this.pulls = false; }
      const u = w2.clone().sub(at(.8)).normalize(); { const hv = A.hv ??= V(), was = A.hw ??= w2.clone(); if (dt) hv.lerp(w2.clone().sub(was).divideScalar(dt).clampLength(0, 60), 1 - Math.exp(-20 * dt)); was.copy(w2); if (bl < .97) u.addScaledVector(hv, -.010).normalize(); }
      if (this.dlonie) u.lerp(this.dlonie[i], .85).normalize(); // olbrzym: palce tam, gdzie mają być widoczne
      if (bl < .97) { const out = V(s * ca, 0, -s * sa).applyAxisAngle(UP, chest[1] * .5), sp2 = n.q[i], q = (1 - bl) * size * (1 + .1 * sp2); this.palce(push, w2, u, out, q * H, { spear: sp2, curl: .30 + .10 * Math.sin(t * 1.7 + s) * calm + this.heat * .2, t: t + s, free }); }
      if (bl > .03) { // ręka zmienia się w ostrze
        const d = V(...n.d).normalize(), bow = V(...n.n); bow.addScaledVector(d, -bow.dot(d)).normalize(); const L = n.L[0] * bl, bt = (k) => hand.clone().addScaledVector(d, L * k).addScaledVector(bow, Math.min(.30 * L, .42) * Math.sin(Math.PI * k * .85)), R = [[0, .032], [.10, .046], [.24, .060], [.40, .056], [.58, .043], [.75, .028], [.89, .014], [1, .001]]; chain(...R.map(([k, q]) => [bt(k), q * M * (1 + .35 * Math.max(0, L - .9)) * (k > .1 ? .92 : 1) * lerp(.4, 1, bl)])); chain([bt(.16), .026 * M * bl], [bt(.16).addScaledVector(bow, .075 * bl).addScaledVector(d, .02), .012 * bl], [bt(.16).addScaledVector(bow, .13 * bl).addScaledVector(d, -.05), .001]); A.hand.copy(Wv(bt(.8))); this.tip.copy(Wv(bt(1))); if (!rise) this.tip.y = Math.max(this.tip.y, .03); if (this.heatOn >= 0) hot = { p: Wv(bt(.55)), r: .10 + L * .22 };
      } else { A.hand.copy(w2).addScaledVector(u, .1 * H * size); if (!free && !rise) A.hand.y = Math.max(A.hand.y, .1); if (i) this.tip.copy(A.hand); }
      if (!hot && (this.heatOn === s || !this.heatOn && i)) hot = { p: A.hand.clone(), r: this.heatOn ? .12 * size + .05 : .55 };
      this.smuga(A, 'tail', A.hand, dt, (1 - bl) * .075 * Math.sqrt(size) * H, push, free);
    }
    if (hot) { O.hot.p.copy(hot.p); O.hot.r = hot.r; } O.hot.k = this.heat * .8;
    this.smuga(this, 'wake', Wv(up(0, .16, 0)), dt, .125 * H, push);
    // nogi: stopy stoją na posadzce i robią krok dopiero, gdy ciało im ucieknie
    let started = this.feet.some((q) => q.k < 1) && sp < 9;
    for (const f of this.feet) {
      const goal = this.step(f, V()).addScaledVector(moved, dt ? .16 / dt : 0), far = goal.distanceTo(f.at); if (f.k >= 1 && !started && far > .075 * H + go * .05) { f.from.copy(f.at); f.k = 0; started = sp < 9; }
      if (f.k < 1) { f.k = Math.min(1, f.k + dt / clamp(.40 - go * .022, .13, .40)); f.at.lerpVectors(f.from, goal, smooth(f.k)); f.y = Math.sin(f.k * Math.PI) * .055; } else f.y = 0;
      const q = f.at, x = q.x - this.pos.x, z = q.z - this.pos.z, loc = V((x * ca - z * sa) / H, .035 + f.y, (x * sa + z * ca) / H).lerp(V(f.s * (.07 + .03 * sw), -.03 + .05 * f.s * sw2, -.13 + .05 * f.s * sw3), smooth(air / 3)).add(V(0, .16 * this.nogi, -.34 * this.nogi)), hip = V(pel.x + f.s * .058 * hx, pel.y - .012, pel.z + f.s * .058 * hz), [kn, an, str] = ik(hip, loc, .262, .262, V(f.s * .32, 0, 1)), th = Math.max(.6, str ** -.5);
      chain([hip, .064 * M], [hip.clone().lerp(kn, .45), .058 * M * th], [kn, .038 * M * th], [kn.clone().lerp(an, .35), .038 * M * th], [an, .022 * M]); chain([an, .023 * M], [an.clone().add(V(f.s * .025, -.012 - f.y * .2, .075)), .012]);
    }
    const deep = clamp(-this.rise / 1.1, 0, 1), melt = smooth(deep * 7) * smooth((1 - deep) * 5); // przy zanurzaniu ciało rozlewa się u dołu w jęzory
    if (melt > .02 && this.gone < 1) for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + .35 * Math.sin(j * 7.1), R = (1.7 + .8 * Math.sin(j * 5.3 + t * 1.6)) * (.65 + .7 * deep) * melt, ux = Math.sin(a), uz = Math.cos(a), P = (r, y) => V(this.pos.x + ux * r, y, this.pos.z + uz * r); push(P(.35, 1.25 * melt), .42 * melt, P(R * .5, .38 * melt), .30 * melt, true); push(P(R * .5, .38 * melt), .30 * melt, P(R, .03), .07, true); }
    O.at.copy(this.pos); if (this.wKazni) O.at.y += this.air; this.scena?.(list); O.bones(list); // scena końcowa dokłada korzenie albo robi z niego olbrzyma
    O.T.value = O.Tn.value = t; O.diss.value = this.gone; O.amt.value = this.smoke ?? 1; O.u.uHit.value = this.flash; O.f.uMage.value.set(player.pos.x, player.pos.z); O.f.uCam.value.set(camera.position.x, camera.position.z);
    for (const o of this.lapy) if (o.on && o.kopia) this.odbij(o, list, t); else if (o.on && o.ramie) this.zPodlogi(o, t);
    O.u.uEyeA.value.x = this.gone > .9 || this.head.y < .15 ? 0 : clamp(V(0, 0, 1).applyQuaternion(HQ).applyAxisAngle(UP, this.angle).dot(camera.position.clone().sub(this.head).normalize()) * 3 + .35, 0, 1) * (this.stunned ? .45 : 1) * (1 - smooth((this.gone - .55) / .35));
    this.center.set(this.pos.x, clamp((this.head.y - air) * .55, 1, 5) + air, this.pos.z); if (this.away) this.center.y = .6; this.mesh.position.copy(this.center); this.mesh.rotation.set(0, this.angle, 0);
  }

  /** Dłoń ze szponami. size: metry na jednostkę, spear: palce złożone w grot. */
  palce(push, hand, u, out, size, { spear = 0, curl = .3, t = 0, free = false, spread = 1 } = {}) {
    if (!free) { // dłoń, która dotyka podłogi, kładzie się na niej płasko: palce nigdy przez nią nie przechodzą
      const low = clamp((hand.y - .05 * size) / (.33 * size), -.02, 1); if (-u.y > low) { const flat = Math.hypot(u.x, u.z); if (flat < .05) u.set(-out.z, 0, out.x); else u.set(u.x / flat, 0, u.z / flat); u.multiplyScalar(Math.sqrt(1 - low * low)).setY(-low); curl *= .25 + .75 * Math.max(0, low); }
    }
    out.addScaledVector(u, -out.dot(u)); if (out.lengthSq() < 1e-4) out.set(u.z, 0, -u.x); out.normalize(); const fwd = out.clone().cross(u), palm = hand.clone().addScaledVector(u, .055 * size); push(hand, .024 * M * size, palm, .040 * M * size * lerp(1, .8, spear), free);
    for (let i = 0; i < 5; i++) {
      const s = i / 4 * 2 - 1, w = lerp(spread, .14, spear), c = curl * (1 - spear) + .05 * Math.sin(t * 2.1 + i * 1.1), b = u.clone().addScaledVector(out, s * .62 * w).addScaledVector(fwd, (i ? .06 : .5) * w).normalize(), len = (.125 + .07 * spear) * (1 - .24 * s * s + (spread > 1 ? .16 * Math.sin(i * 2.6) : 0)) * size, k = palm.clone().addScaledVector(b, len * .75), tip = k.clone().addScaledVector(b.clone().addScaledVector(out, -s * .55 * w).addScaledVector(fwd, c * 1.5).normalize(), len * .95);
      const m = palm.clone().addScaledVector(out, s * .026 * size); push(m, .018 * M * size, k, .0135 * M * size, free); push(k, .0135 * M * size, tip, .0015 * size, free);
    }
  }
  /** Smuga czerni za szybką częścią ciała: im szybciej leci, tym dłuższa i grubsza; w spoczynku jej nie ma. */
  smuga(own, key, p, dt, r, push, free) {
    const T = own[key]; for (const q of T) q.t += dt; if (dt) T.unshift({ p: p.clone(), t: 0 }); while (T.length && T[T.length - 1].t > .15) T.pop(); if (T.length < 3) return;
    const v = T[0].p.distanceTo(T[Math.min(T.length - 1, 3)].p) / Math.max(.001, T[Math.min(T.length - 1, 3)].t), k = (own[key + 'K'] = (own[key + 'K'] ?? 0) + (clamp((v - 13) / 30, 0, 1) - (own[key + 'K'] ?? 0)) * (1 - Math.exp(-22 * dt))); if (k < .03 || r * k < .05) return;
    const at = (a) => { let i = 1; while (i < T.length - 1 && T[i].t < a) i++; const A = T[i - 1], B = T[i]; return A.p.clone().lerp(B.p, clamp((a - A.t) / Math.max(1e-4, B.t - A.t), 0, 1)); }, end = Math.min(.14, T[T.length - 1].t), N = 6; for (let i = 0; i < N; i++) push(at(end * i / N), r * k * (1 - i / N) ** .8, at(end * (i + 1) / N), Math.max(.004, r * k * (1 - (i + 1) / N) ** .8), free);
  }
  /** Ręka wyrastająca z kałuży: up 0..1 ile wyszła, down 0..1 ile już spadła. */
  zPodlogi(R, t) {
    const { B, at, up, down } = R.ramie, list = [], rises = !down, push = (p, a, q, b, base) => { if (!base) { p = p.clone(); q = q.clone(); p.y = Math.max(p.y, a + .02 - (rises ? 3 * Math.max(0, 2.2 - Math.hypot(p.x - B.x, p.z - B.z)) : 0)); q.y = Math.max(q.y, b + .02 - (rises ? 3 * Math.max(0, 2.2 - Math.hypot(q.x - B.x, q.z - B.z)) : 0)); } list.push([p.x, p.y, p.z, a, q.x, q.y, q.z, b]); }, dir = at.clone().sub(B).setY(0).normalize(), out = V(dir.z, 0, -dir.x), h = 8.4 * up, tipUp = B.clone().addScaledVector(dir, .9 * up + .45 * Math.sin(t * 3)).addScaledVector(out, Math.sin(t * 2.3) * .6).setY(h * 1.12 - 2.2), hand = B.clone().addScaledVector(dir, lerp(.9, 5.2, Math.sin(Math.min(1, down) * Math.PI / 2))).setY(lerp(h * 1.12 - 2.2, 1.0, down)); if (!down) hand.copy(tipUp);
    const mid = B.clone().addScaledVector(dir, lerp(-3.4 * up, 1.4, down)).addScaledVector(out, 2.6 * up * (1 - down) * (out.dot(B.clone().sub(this.pos)) < 0 ? -1 : 1)).setY(lerp(h * .80, 7.6, down * (1 - down * .45))), P = (k) => B.clone().setY(-1.2).multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(hand, k * k), N = 9, rad = (k) => (.62 - .30 * k + .13 * Math.exp(-(((k - .5) / .13) ** 2))) * (.45 + .55 * up); for (let i = 0; i < N; i++) push(P(i / N), rad(i / N), P((i + 1) / N), rad((i + 1) / N), Math.hypot(P(i / N).x - B.x, P(i / N).z - B.z) < 1.5 && i < 4); // przez podłogę przechodzi tylko nasada, w swojej kałuży
    const u = hand.clone().sub(P(.88)).normalize().lerp(dir.clone().setY(lerp(-.30, -.6, down)), .9 * smooth((up - .3) / .6)).normalize(); this.palce((p, a, q, b) => push(p, a, q, b), hand, u, out, H * 2.7 * (.3 + .7 * smooth(up * 1.3)), { free: rises, curl: lerp(.55, -.1, down) + .10 * Math.sin(t * 5), t, spread: 1.55 }); R.bones(list); R.at.copy(B); R.hot.p.copy(hand); R.hot.r = .35; R.T.value = R.Tn.value = t; R.u.uVeil.value = VEIL.value; R.amt.value = 1.1;
  }
}
