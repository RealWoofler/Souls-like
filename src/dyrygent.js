import * as THREE from 'three';
import { Orchestra } from './orkiestra.js?v=55cc4fed';
import { toon } from './toon.js?v=55cc4fed';
import { ARENA_R } from './world.js?v=55cc4fed';
import { Boss } from './boss.js?v=55cc4fed';
import { thrust, arc, whirl, plunge, string, drum, ripple, beam, Footpath, Trail } from './batuta.js?v=55cc4fed';
import { play } from './audio.js?v=55cc4fed';
import { beatNow, sing, stab, MARSZ, SOLO, WALC } from './music.js?v=55cc4fed';
import { Pendulum } from './wahadlo.js?v=55cc4fed';
import { Battalion, bake } from './batalion.js?v=55cc4fed';
import { dress } from './frak.js?v=55cc4fed';
import { Metronome } from './metronom.js?v=55cc4fed';

const S = .42;                                   // model jest w jednostkach szkicu, w grze ma około 6 wysokości
const UARM = 3, FARM = 3, THIGH = 4.2, SHIN = 4.3; // długości kości modelu
const HOT = [4.5, 1.1, .35], BONE = [2.4, 2.1, 1.6];
const TAU = Math.PI * 2, { clamp, lerp } = THREE.MathUtils;
const V = (...a) => new THREE.Vector3(...a), DOWN = V(0, -1, 0), FRONT = V(0, 0, 1), UP = V(0, 1, 0);
const LEVEL = new THREE.Quaternion();
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Nowy atak = metoda o tej nazwie + wpis tutaj. group: sam walczy albo dyryguje sekcją. */
const ATTACKS = {
  wypad: { text: 'Wypady: odbijaj w rytm!', from: 1 },
  piruet: { text: 'Piruet: goni cię po łuku, skręć do środka albo skacz!', from: 1 },
  skok: { text: 'Skok z batutą: uciekaj ze świateł!', from: 1 },
  bebny: { text: 'Bębny: uciekaj z koła, a potem wskocz do środka!', from: 1, section: 'beben' },
  smyczki: { text: 'Smyczki: szarżuje po strunach przez całą arenę!', from: 1, section: 'cello' },
  chor: { text: 'Chór: widma idą twoim śladem, nie zawracaj!', from: 1, section: 'chor' },
  natarcie: { text: 'Natarcie: odcina ci drogę, odbijaj albo zawróć!', from: 2 },
  szereg: { text: 'Szeregi: biegnij w lukę i zaraz z niej uciekaj!', from: 2, section: 'beben' },
  szal: { text: 'Presto: tnie coraz szybciej, odbijaj!', from: 3 },
  fermata: { text: 'Fermata: znajdź wolne pole!', from: 3 },
  wahadlo: { text: 'Wahadło: zejdź mu z drogi!', from: 3 },
  wiazanka: { text: 'Wiązanka: patrz, co zagra!', from: 3 },
};

/**
 * Pozy w układzie modelu: +z przód, -x jego prawa ręka (z batutą).
 * p miednica, r [obrót, pochylenie, przechył] tułowia, hr/hl dłonie, b kierunek batuty, fr/fl stopy [x, y, z, obrót, zadarcie], h głowa.
 */
const POSE = {
  garda: { p: [0, 7.5, 0], r: [.75, .04, 0], hr: [-.6, 11.6, 5.0], hl: [2.8, 14.2, -3.2], b: [.05, .25, 1], fr: [-.6, .6, 2.4, 0, 0], fl: [.9, .6, -2.4, 1.2, 0], h: [-.1, -.65, 0] },
  zamach: { p: [0, 6.2, -1.2], r: [1.0, -.12, .12], hr: [-3.4, 13.8, -2.6], hl: [1.6, 11.4, 4.6], b: [-.25, .55, .8], fr: [-.6, .6, 2.2, 0, -.25], fl: [1.0, .6, -3.6, 1.3, 0], h: [0, -.9, .12] },
  pchniecie: { p: [0, 5.0, 1.6], r: [1.15, .42, 0], hr: [-.2, 9.6, 9.2], hl: [2.6, 12.0, -4.8], b: [0, -.08, 1], fr: [-.5, .6, 6.2, 0, 0], fl: [.9, .9, -5.0, .9, .7], h: [-.25, -1.0, 0] },
  ciecieA: { p: [-.3, 7.0, -1.0], r: [-.75, -.12, -.12], hr: [-5.0, 15.6, -2.2], hl: [2.2, 11.6, 4.8], b: [-.5, .75, -.45], fr: [-1.0, .6, -2.6, -.7, 0], fl: [.9, .6, 2.6, .1, -.2], h: [0, .65, .1] },
  ciecieB: { p: [.2, 5.0, 1.4], r: [1.0, .42, .18], hr: [3.4, 6.6, 4.2], hl: [4.6, 11.8, -3.6], b: [.85, -.35, .3], fr: [-.5, .6, 5.6, 0, 0], fl: [1.0, .9, -4.6, .9, .7], h: [-.25, -.85, 0] },
  bekhendA: { p: [.3, 6.6, -.6], r: [1.35, 0, .12], hr: [4.6, 13.6, -.6], hl: [3.4, 9.0, -3.6], b: [.7, .6, -.5], fr: [-.4, .6, 2.2, 0, -.2], fl: [.9, .6, -3.2, 1.2, 0], h: [0, -1.1, 0] },
  bekhendB: { p: [-.2, 5.1, 1.3], r: [-.35, .34, -.16], hr: [-6.4, 8.6, 2.4], hl: [4.2, 12.6, 2.2], b: [-.9, -.3, .2], fr: [-.9, .6, 5.0, -.2, 0], fl: [1.0, .9, -4.4, .6, .7], h: [-.2, .35, 0] },
  goraA: { p: [0, 8.3, -.8], r: [.25, -.34, 0], hr: [-.8, 18.0, -1.2], hl: [2.4, 16.0, .8], b: [0, .35, -1], fr: [-.6, 2.6, 2.6, 0, -.3], fl: [.8, .6, -2.2, .4, .3], h: [.15, -.2, 0] },
  goraB: { p: [0, 4.6, 1.6], r: [.35, .72, 0], hr: [-.5, 5.4, 6.8], hl: [4.8, 9.6, -3.2], b: [0, -.35, 1], fr: [-.8, .6, 5.6, 0, 0], fl: [1.0, .9, -4.6, .5, .8], h: [-.5, -.3, 0] },
  werbel: { p: [0, 3.6, 0], r: [0, .5, 0], hr: [-5.6, 5.4, 3.6], hl: [5.6, 5.4, 3.6], b: [-.4, -.5, .8], fr: [-2.6, .6, 1.0, -.5, 0], fl: [2.6, .6, -.6, .5, 0], h: [-.35, 0, 0] },
  slizg: { p: [0, 3.2, .4], r: [.5, -.25, -.2], hr: [-5.2, 7.0, 3.2], hl: [4.6, 8.6, -2.4], b: [-.75, -.1, .65], fr: [-1.2, .6, 7.2, 0, -.5], fl: [1.6, .6, -1.6, .9, .4], h: [.1, -.4, .1] },
  piruet: { p: [0, 8.0, 0], r: [0, .05, 0], hr: [-7.0, 12.2, .6], hl: [6.6, 13.2, -.6], b: [-1, -.12, .1], fr: [-.2, .7, .2, 0, .9], fl: [1.0, 4.8, -1.0, .4, .9], h: [0, 0, .12] },
  wybicie: { p: [0, 5.2, -.4], r: [.2, .5, 0], hr: [-3.6, 6.4, -2.2], hl: [3.6, 6.4, -2.2], b: [-.2, .3, -1], fr: [-1.2, .6, 1.2, -.1, 0], fl: [1.2, .6, -1.0, .2, .3], h: [-.5, 0, 0] },
  lot: { p: [0, 8.0, 0], r: [.15, -.35, 0], hr: [-1.4, 17.4, 1.2], hl: [4.4, 14.8, -.6], b: [0, 1, .25], fr: [-.8, 3.6, 2.6, 0, .6], fl: [.9, 2.2, -2.6, 0, 1.1], h: [.25, 0, 0] },
  wbicie: { p: [0, 4.2, -.6], r: [.2, .62, 0], hr: [-.7, 7.6, 4.0], hl: [4.8, 9.6, -3.0], b: [0, -1, .16], fr: [-1.3, .6, 2.8, 0, 0], fl: [1.6, .6, -3.6, .5, .6], h: [-.4, 0, 0] },
  dyrygent: { p: [0, 8.2, 0], r: [0, -.10, 0], hr: [-4.2, 14.4, 3.2], hl: [4.2, 14.4, 3.2], b: [.35, .9, .35], fr: [-.8, .6, .6, -.3, 0], fl: [.8, .6, -.4, .3, 0], h: [-.1, 0, 0] },
  uklon: { p: [0, 7.4, -.8], r: [0, 1.15, 0], hr: [-4.4, 9.4, -2.6], hl: [.4, 8.0, 3.2], b: [-.5, .5, -.7], fr: [-.8, .6, 1.6, -.2, 0], fl: [.9, .6, -1.8, .3, 0], h: [-.35, 0, 0] },
  kleka: { p: [0, 3.9, 0], r: [.1, .62, .1], hr: [-2.6, 2.2, 4.2], hl: [3.2, 4.4, 3.2], b: [-.35, -.35, 1], fr: [-1.0, .6, 2.8, 0, 0], fl: [1.1, .9, -3.8, 0, 1.2], h: [.5, .2, .3] },
  wisi: { p: [0, 8, 0], r: [0, -.16, 0], hr: [-7.2, 14.6, -.6], hl: [7.2, 14.0, -.6], b: [-.4, .6, .3], fr: [-2.2, .6, -.6, -.3, 1.1], fl: [2.0, 1.3, -1.0, .3, 1.1], h: [.45, 0, .22] },
  oslona: { p: [0, 4.0, 0], r: [0, -.30, 0], hr: [-2.2, 12.2, 3.6], hl: [2.4, 12.8, 3.0], b: [-.35, -.35, 1], fr: [-1.0, .6, 2.8, 0, 0], fl: [1.1, .9, -3.8, 0, 1.2], h: [-.62, 0, .1] },
  zwis: { p: [0, 8.0, 0], r: [0, -.45, .1], hr: [-5.4, 13.0, -1.4], hl: [5.4, 12.4, -1.6], b: [-.6, -.8, .2], fr: [-1.0, .4, -1.2, 0, 1.1], fl: [1.1, .9, -.6, 0, 1.1], h: [.45, 0, -.2] },
};
const KEYS = Object.keys(POSE.garda);
const POISE = 400; // ile trzeba, żeby wypadł z rytmu: mniej więcej pięć odbić z rzędu
/** Ciosy batutą: poza zamachu, poza po ciosie i nachylenie łuku. Wypady przeplatają je, a kończą się zawsze pchnięciem na wylot. */
const CUTS = {
  pch: { a: 'zamach', b: 'pchniecie' },
  sko: { a: 'ciecieA', b: 'ciecieB', roll: 1.0, flip: -1 },
  bek: { a: 'bekhendA', b: 'bekhendB', roll: .95, flip: 1 },
  gora: { a: 'goraA', b: 'goraB', roll: Math.PI / 2, flip: 1 },
};

/** Drugi boss. Wszystko, co robi, dzieje się na uderzenia muzyki: czas ataków liczy się w ćwierćnutach (this.beat), a nie w sekundach. */
export class Dyrygent extends Boss {
  get name() { return 'Dyrygent'; }
  /** Maestro słyszy, że cień milczy: daje się nabrać tylko na chwilę albo do pierwszego trafienia w cień. */
  get prey() { const { spells, player } = this.G, d = spells?.double; return d && !d.leap && !d.seen && d.t < 1.9 ? d : player; }
  cutShadow(e, { r = 0, w = 0, len = 0, angle = 0, path = null }) {
    const { spells, hud } = this.G, d = spells.double; if (!d || d.leap) return; const x = d.pos.x - e.obj.position.x, z = d.pos.z - e.obj.position.z, s = Math.sin(angle), c = Math.cos(angle), along = x * s + z * c;
    if (!(path ? path.some((p) => Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < w / 2) : r ? Math.hypot(x, z) < r : along > 0 && along < len && Math.abs(x * c - z * s) < w / 2)) return;
    spells.absorb(); if (!d.seen) { d.seen = true; hud.number(d.center.clone().setY(3), 'Przejrzał cień!', '#ffd27a', true); }
  }
  get title() { return 'Dyrygent, Maestro Ciszy'; }
  get attacks() { return ATTACKS; }
  get limits() { return [1, .66, .33]; }           // akt I: walc, akt II: marsz, akt III: solo
  get q() { return 60 / [WALC, MARSZ, SOLO][this.phase - 1]; } // ile sekund trwa ćwierćnuta
  get meter() { return this.phase > 1 ? 4 : 3; }
  get score() { return 'walc'; }
  get acts() { return 3; }
  get mood() { return [.5, 1, .12][this.phase - 1]; }  // kolor świateł: złoto, krew, a w solo zimny reflektor
  get body() { return this.rushing ? 0 : 2.2; }    // przez ile nie da się przejść; w trakcie wypadu przelatuje obok
  get girth() { return 3; }

  build() {
    const { scene, models } = this.G, g = this.mesh = new THREE.Group(), rig = this.rig = new THREE.Group(); rig.scale.setScalar(S); g.add(rig); scene.add(g);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.3, .3) });
    this.inked = []; const szata = toon({ color: 0x2c2140, hatch: true }), krew = toon({ color: 0x8d1426, hatch: true });
    const mats = { szata, ciemny: toon({ color: 0x33294d, hatch: true }), kosc: toon({ color: 0xd8cdb4, hatch: true }), zloto: toon({ color: 0xc08a2c }), drewno: toon({ color: 0x4a1c20, hatch: true }), but: toon({ color: 0x1b1428, hatch: true }), podszewka: krew, krew, gardlo: toon({ color: 0x4d0712 }), tusz: new THREE.MeshBasicMaterial({ color: 0x07040c }), zar: this.eyeMat };
    this.rocks = [szata, mats.ciemny, mats.kosc];
    this.J = {}; this.low = {}; const HATCHED = { szata: 0x2c2140, ciemny: 0x33294d, krew: 0x8d1426, podszewka: 0x8d1426, drewno: 0x4a1c20, but: 0x1b1428 };
    for (const o of [...models.dyrygent.children]) {
      const light = o.name.startsWith('low-'), [key, mat] = o.name.replace('low-', '').split('_'); if (key.startsWith('tail')) continue; // poły fraka zostały w modelu, ale gra ich nie używa: aurę daje metronom
      if (light) { (this.low[key] ??= []).push(o.geometry); continue; }
      const m = new THREE.Mesh(o.geometry, dress(key, mat, o.geometry, mats[mat], () => { const q = toon({ color: HATCHED[mat], hatch: true }); this.inked.push(q); return q; })); m.castShadow = !['zar', 'tusz', 'krew', 'podszewka', 'gardlo'].includes(mat);
      if (['uarm', 'farm', 'thigh', 'shin', 'foot'].includes(key)) for (const s of 'RL') (this.J[key + s] ??= new THREE.Group()).add(s === 'R' ? m : m.clone());
      else (this.J[key] ??= new THREE.Group()).add(m);
    }
    this.rocks.push(...this.inked);
    const { torso, head, pend } = this.J; pend.position.set(0, 1.3, 1.55); head.add(pend); head.position.set(0, 5.75, .1); head.rotation.order = torso.rotation.order = 'YXZ'; torso.add(head);
    const { epo, klucz } = this.J; klucz.position.set(0, 2.15, -1.02); head.add(klucz); // klucz nakręca go z tyłu głowy
    this.J.epoL = epo; const er = this.J.epoR = epo.clone(); er.scale.x = -1; delete this.J.epo; for (const [k, s] of [['epoL', 1], ['epoR', -1]]) { this.J[k].position.set(s * 1.9, 4.75, .05); torso.add(this.J[k]); }
    this.J.batonL = this.J.baton.clone(); // druga batuta, tylko na solo
    for (const k in this.J) if (!this.J[k].parent) rig.add(this.J[k]);
    this.hands = [-1, 1].map((sx) => ({ h: new THREE.Group(), sx, pos: V(), lift: 0, over: null })); // super atak steruje nimi jak łapami Malgora
    this.shards = []; this.ghosts = []; this.loot = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); this.loot.visible = false;

    // powidoki: gotowe kopie sylwetki, które zostają w miejscu i gasną
    const none = new THREE.BufferGeometry(), deep = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), unit = new THREE.Group(), thin = {}, slim = []; none.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    const body = (k) => { const geos = this.low[k] ?? this.low[k.slice(0, -1)]; return geos ? thin[k] ??= bake(unit, [[unit, geos]], V()) : none; }; // lekka bryła całej części
    for (const k in this.J) { const meshes = this.J[k].children.filter((o) => o.isMesh); meshes.forEach((o, i) => slim.push([o, i ? none : body(k === 'batonL' ? 'baton' : k)])); }
    const copy = (color) => {
      const r = rig.clone(true), m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }); r.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = false; } });
      const e = new THREE.Group(); e.add(r); e.visible = false; scene.add(e); return { e, m, t: 0, from: [], to: [] };
    };
    this.echoes = Array.from({ length: 5 }, () => copy(0x9c1226)); this.ghostsB = Array.from({ length: 3 }, () => copy(0x8f6ad0)); // widma chóru są fioletowe, żeby odróżnić je od niego
    const copies = [...this.echoes, ...this.ghostsB];
    this.rig.traverse((o) => { for (const q of copies) q.from.push(o); }); for (const q of copies) q.e.children[0].traverse((o) => q.to.push(o));
    for (const q of copies) for (const [o, geo] of slim) { // najpierw sama głębia, potem kolor: prześwitująca sylwetka ma jedną warstwę, a nie dziesiątki
      const m = q.to[q.from.indexOf(o)]; m.geometry = geo; m.renderOrder = 2; m.frustumCulled = false; if (geo === none) { m.layers.disableAll(); continue; } const d = new THREE.Mesh(geo, deep); d.renderOrder = 1; d.frustumCulled = false; d.castShadow = false; m.add(d);
    }

    // orkiestra unosi się za krawędzią areny
    this.orchestra = new Orchestra(scene, models.orkiestra, this.eyeMat); this.players = this.orchestra.players; const seat = (kind, a, r) => this.orchestra.seat(kind, a, r);
    for (let side = 0; side < 2; side++) { // dwa takie same składy naprzeciw siebie, więc któryś zawsze widać
      const o = Math.PI * (1 + side);
      for (const d of [-1.15, -.92]) seat('beben', o + d, ARENA_R + 6.5);
      for (const [d, r] of [[-.42, 6], [-.21, 7.5], [0, 6], [.21, 7.5], [.42, 6]]) seat('chor', o + d, ARENA_R + r);
      for (const d of [.80, 1.0, 1.2]) seat('cello', o + d, ARENA_R + 6);
    }
    this.halo = new Metronome(torso); // dopiero po kopiach: tarczę ma tylko on, nie jego powidoki, widma ani szeregi
    this.trail = new Trail(scene); this.giant = new Pendulum(scene); this.path = new Footpath(scene);
    this.now = Object.fromEntries(KEYS.map((k) => [k, [...POSE.garda[k]]])); this.want = POSE.garda; this.snap = 12;
    this.rate = Object.fromEntries(KEYS.map((k) => [k, POSE.garda[k].map(() => 0)])); this.move = V(); this.was = V(); this.lean = V(); this.bound = 0; this.leadR = true;
    this.feet = [-1, 1].map((sx) => ({ sx, at: V(), from: V(), t: 1, dur: .2, y: 0, yaw: 0, free: true }));
  }

  hide(on = true) { for (const o of [this.mesh, this.trail.m, ...this.players.map((p) => p.m)]) o.visible = !on; if (on) { this.giant.hide(); this.silenceVoices(); for (const q of [...this.echoes, ...this.ghostsB]) q.e.visible = false; } }
  fill() {} regrow() {} shed() {} tryEvade() {} volley() {} readDash() {} updateStolen() {}
  /** Cięcie Ciszy dosłownie ucisza orkiestrę. */
  sever() {
    if (this.phase === 3) { this.G.hud.number(this.center.clone().setY(this.center.y + 3), 'Gubi rytm!', '#ffd24a', true); this.addPoise(90); return 0; } // w solo nie ma już kogo uciszać, więc cisza bije w niego
    this.hush = 12; this.G.hud.number(this.center.clone().setY(this.center.y + 3), 'Orkiestra milknie!', '#ffd24a', true); if (this.last in ATTACKS && ATTACKS[this.last].section) { this.clearAttacks(); this.last = 'rest'; this.script = this.rest(); } return 0; }

  reset() {
    this.silenceVoices(); this.maxHp = 8800; this.house = this.dim = this.muted = 0; this.held = false; this.giant.hide(); this.repeats = []; this.army?.clear(); this.radius = 2.5; this.hush = 0; this.beat = 0; this.spin = 0; this.spinTo = 0; this.air = 0; this.streak = 0; this.awake = null; this.disarmed = this.due = this.bis = false; this.rushing = false; this.marksB = []; this.section = null;
    super.clearAttacks(); for (const g of this.ghostsB) g.e.visible = false; Object.assign(this, { hp: this.maxHp, phase: 1, poise: 0, maxPoise: POISE, poiseT: 0, toughT: 0, stunned: false, invuln: false, stolen: null, castCd: 99, stealCd: 99, harassT: 1e9, duet: null, cueT: 0, feints: 0, lesson: null, evadeCd: 0, guardCd: 99, readCd: 0, rage: 0, angle: 0, mouth: 0, mouthTo: 0, flash: 0, spread: 0, spreadTo: 0, recoil: 0, script: null, last: null, prev: null, bag: [], combo: 4, idle: .9, hover: 5.2, hoverTo: 5.2 });
    this.evade = null; this.roam = { x: 0, z: 0 }; this.pos.set(0, 0, 0); this.tilt.set(0, 0, 0); this.forgetHabits(); this.G.hud.lesson(''); this.G.hud.attack(''); this.G.world.setMood(.5);
    if (!this.army) this.recruit();
    this.hide(false); this.go('garda', 99); for (const k of KEYS) { this.now[k] = [...POSE.garda[k]]; this.rate[k].fill(0); } this.bound = 0; this.move.set(0, 0, 0); this.lean.set(0, 0, 0); this.was.copy(this.pos); for (const f of this.feet) f.free = true;
    this.animate(.001); this.animate(0);
  }
  /** Odlewa z siebie żołnierzy: każda poza to jedna gotowa bryła. */
  recruit() {
    const poses = {}, parts = Object.keys(this.J).filter((k) => k !== 'batonL').map((k) => [this.J[k], this.low[k] ?? this.low[k.slice(0, -1)] ?? []]); this.air = .06; this.rig.remove(this.J.batonL);
    for (const p of ['dyrygent', 'zamach', 'pchniecie']) { this.go(p, 99); for (const k of KEYS) { this.now[k] = [...POSE[p][k]]; this.rate[k].fill(0); } for (const f of this.feet) f.free = true; this.angle = this.spin = 0; this.beat = .5; this.animate(0); poses[p] = bake(this.rig, parts, this.pos, .06); }
    this.rig.add(this.J.batonL); this.air = this.beat = 0; this.army = new Battalion(this.G.scene, poses);
  }
  clearAttacks() { super.clearAttacks(); this.due = false; this.silenceVoices(); this.repeats = []; this.army?.clear(); this.held = false; if (this.giant.on) { this.giant.hide(); this.pos.clampLength(0, ARENA_R - 4); } this.rushing = false; this.air = 0; this.spinTo = this.spin = 0; for (const e of this.marksB) this.G.fx.remove(e); this.marksB = []; this.section = null; for (const g of this.ghostsB) g.e.visible = false; this.go('garda'); }

  // ---------- rytm
  /** Liczy ćwierćnuty. Muzyka gra równym tempem, a gra potrafi na chwilę zwolnić, więc licznik delikatnie ją dogania. */
  tick(dt) {
    const m = beatNow(), T = this.G.trening; let rate = 1;
    if (m !== null && !(T?.on && T.set.speed !== 1)) {
      const size = this.script ? 1 : this.meter; let off = ((m - this.beat) % size + size) % size; if (off > size / 2) off -= size;
      if (this.script) rate = 1 + clamp(off * 1.5, -.2, .3); else this.beat += off; // między atakami wyrównuje się od razu, do początku taktu
    }
    this.beat += dt / this.q * rate;
  }
  *until(b, fn) { while (this.beat < b) { const dt = yield; fn?.(dt); } }
  /** Znacznik na ziemi, który wypełnia się dokładnie na uderzenie `end`. */
  mark(pos, o, end, from = this.beat) { // from: od którego uderzenia się wypełnia (wcześniej jest pusty: to dopiero następny cios)
    const born = this.beat, secs = (end - born) * this.q, e = this.G.fx.telegraph(pos, { color: [1.7, .2, .1], ...o, dur: secs }), u = e.obj.material.uniforms, full = u.uC.value.clone(); e.dur = secs + 2;
    e.step = () => { u.uC.value.copy(full).multiplyScalar(this.beat < from ? .22 : 1); // przygaszony, dopóki nie przyjdzie jego kolej
      u.uK.value = clamp((this.beat - from) / (end - from), 0, 1); if (this.beat >= end) { this.cutShadow(e, o); this.G.fx.remove(e); } }; this.marksB.push(e); if (this.marksB.length > 40) this.marksB.splice(0, 20); return e;
  }
  go(name, snap = 13) { this.want = POSE[name]; this.snap = snap; }

  echo(life = .45) {
    if (this.near(this.mesh.position) < .5) return; // tuż przy kamerze zasłoniłby widok
    const q = this.echoes.reduce((a, b) => (a.t <= b.t ? a : b)); q.t = q.life = life; q.e.visible = true; q.e.position.copy(this.mesh.position); q.e.quaternion.copy(this.mesh.quaternion); this.mirror(q);
  }
  /** 0 tuż przy kamerze, 1 w normalnej odległości. */
  near(p) { return clamp((p.distanceTo(this.G.camera.position) - 4) / 4, 0, 1); }
  /** Kopia przyjmuje tę samą pozę co on. */
  mirror(q) { q.from.forEach((o, i) => { q.to[i].position.copy(o.position); q.to[i].quaternion.copy(o.quaternion); q.to[i].visible = o.visible; }); }
  face(a, dt, rate = 14) { this.angle += wrap(a - this.angle) * (1 - Math.exp(-rate * dt)); }
  inside(x, z, m = 3) { return V(x, 0, z).clampLength(0, ARENA_R - m); }

  // ---------- wybór ataków
  next() {
    if (!this.bag.length && this.phase > 2) this.bag = ['szal', ...['fermata', 'wahadlo', 'wiazanka'].sort(() => Math.random() - .5).flatMap((k) => [k, 'szal'])];
    if (!this.bag.length && this.phase > 1) { // marsz: głównie szarże, a orkiestra dokłada swoje
      const solo = ['piruet', 'skok'].sort(() => Math.random() - .5), band = ['bebny', 'smyczki', 'chor'].sort(() => Math.random() - .5);
      this.bag = ['natarcie', 'szereg', 'wypad', band[0], 'natarcie', solo[0], 'szereg', 'wypad', band[1], 'natarcie', band[2]];
    }
    if (!this.bag.length) { // na zmianę: dwa razy walczy sam, raz dyryguje
      const solo = ['wypad', 'piruet', 'skok'].sort(() => Math.random() - .5), band = ['bebny', 'smyczki', 'chor'].sort(() => Math.random() - .5);
      this.bag = ['wypad', solo[0], band[0], 'wypad', solo[1], band[1], 'wypad', solo[2], band[2]];
    }
    let k = this.bag.shift(); if (ATTACKS[k].section && this.hush > 0) k = 'wypad'; // uciszona orkiestra nie gra
    this.start(k);
  }
  start(name) { this.last = this.prev = name; this.duet = null; this.script = this.perform(name); this.G.hud.attack(ATTACKS[name].text, 2.2); }
  *perform(name) { if (!['smyczki', 'bebny', 'chor', 'szereg', 'fermata', 'wahadlo'].includes(name)) yield* this.hop(); yield* this[name](); }
  afterScript() {
    if (this.spent()) return;
    if (['rest', 'stagger', 'transition'].includes(this.last)) { this.combo = this.phase > 2 ? 4 : 3 + this.phase; this.idle = 0; return; }
    if (--this.combo > 0) { this.idle = 0; return; }
    this.last = 'rest'; this.script = this.rest();
  }

  /** Doskok na dogodną odległość: jedna ćwierćnuta, po drodze zostają powidoki. */
  *hop(to) {
    const p = this.prey.pos, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + pick([-1, 1]) * (.5 + Math.random() * .7), r = 9 + Math.random() * 3, from = this.pos.clone();
    to ??= this.inside(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); const b = this.beat; let n = 0;
    this.go('slizg', 22); play('dash'); this.rushing = true;
    yield* this.until(b + .85, (dt) => {
      const k = clamp((this.beat - b) / .8, 0, 1), e = k * k * (3 - 2 * k); this.pos.lerpVectors(from, to, e); this.face(this.toPlayer(), dt, 9);
      if (k * 4 > n) { n++; this.echo(.4); }
    });
    this.rushing = false; this.go('garda');
  }

  /** Druga połowa aktu: dokłada ciosów i skraca przerwy. */
  get hot() { const a = this.limits[this.phase - 1], b = this.limits[this.phase] || 0; return this.hp < this.maxHp * (a + b) / 2; }
  /** Ile sekund naprzód przewiduje bieg gracza: raz celuje w niego, a raz tam, dokąd biegnie, więc warto zmieniać kierunek. */
  lead() { return pick([.1, .35, .5]); }
  /** Gdzie gracz będzie na uderzenie T, jeśli nie zmieni kierunku. k: 0 = gdzie stoi teraz, 1 = pełne wyprzedzenie. */
  foresee(T, k = 1) { const { pos, vel } = this.prey, v = V(vel.x, 0, vel.z).clampLength(0, 9.5).multiplyScalar(Math.max(0, T - this.beat) * this.q * k); return this.inside(pos.x + v.x, pos.z + v.z, 2); }

  /** Pełny pasek nie przerywa serii w połowie: on ją kończy, a z rytmu wypada dopiero po ostatnim ciosie. */
  addPoise(n) {
    if (this.stunned || this.invuln || this.hp <= 0) return; if (n > 1e5 || !this.script || !(this.last in ATTACKS)) { super.addPoise(n); return; }
    this.poise = Math.min(this.maxPoise, this.poise + (this.toughT > 0 ? n * .25 : n)); this.poiseT = 12; if (this.poise < this.maxPoise || this.due) return;
    this.due = true; this.G.hud.number(this.center.clone().setY(this.center.y + 3), 'Traci rytm!', '#ffd24a', true); play('crack');
  }
  /** Koniec serii: jeśli pasek jest pełny, teraz się przewraca. */
  spent() { if (!this.due) return false; this.due = this.rushing = false; this.script = this.stagger(); this.last = 'stagger'; return true; }

  // ---------- sam: batuta
  /**
   * Seria wypadów. Każdy ma swój pas, widoczny co najmniej dwie ćwierćnuty wcześniej, a cios spada dokładnie na uderzenie.
   * Po ciosie odskakuje w bok i atakuje pod innym kątem, ale cały czas jest przed graczem; dopiero ostatni cios przelatuje na wylot.
   */
  *wypad(short) {
    const order = pick([['sko', 'bek', 'gora', 'pch'], ['bek', 'sko', 'pch', 'gora'], ['gora', 'sko', 'bek', 'sko'], ['pch', 'bek', 'sko', 'gora']]), gaps = short || this.vary('wypad', this.hot ? [[2, 1, 1, 2, 1], [1, 1, 2, 1, 1], [2, 2, 1, 1, 1]] : [[2, 2, 2], [2, 1, 2, 1], [2, 2, 1, 1], [3, 1, 1]]), W = 3.4, turn = .55 + Math.random() * .45; let side = pick([-1, 1]); // odstępy od drugiego ciosu
    const T = [Math.ceil(this.beat) + 2]; for (const g of gaps) T.push(T.at(-1) + g);
    const L = []; let done = 0, end = this.pos.clone(), woke = 0;
    const kind = (i) => (i === T.length - 1 ? 'pch' : order[i % 4]);
    while (done < T.length) {
      const dt = yield;
      if (L.length < T.length && (!L.length || this.beat >= T[L.length] - 2)) {
        const i = L.length, p = this.prey, at = p.pos.clone().setY(0).addScaledVector(p.vel, this.lead()).setY(0), was = end, last = i === T.length - 1; let from = end;
        if (i) { // gdzie odskoczy przed tym ciosem: raz w lewo, raz w prawo, byle w granicach areny
          const a = Math.atan2(end.x - at.x, end.z - at.z), [l, r] = [-1, 1].map((s) => this.inside(at.x + Math.sin(a + s * turn) * 8.5, at.z + Math.cos(a + s * turn) * 8.5)); side *= -1;
          from = side > 0 ? r : l; const other = side > 0 ? l : r; if (from.distanceTo(at) < 6.5 && other.distanceTo(at) > from.distanceTo(at)) from = other;
        }
        const aim = at.clone().sub(from); if (aim.length() < .5) aim.set(Math.sin(this.angle), 0, Math.cos(this.angle));
        const dir = aim.clone().normalize(), R = ARENA_R - 2.5, b = from.dot(dir), edge = -b + Math.sqrt(Math.max(0, b * b - from.lengthSq() + R * R)), len = Math.max(1, Math.min(edge, aim.length() + (last ? 6.5 : -2.8)));
        const l = { was, from, dir, len, reach: len + (last ? 1 : 5), a: Math.atan2(dir.x, dir.z) }; L.push(l); this.mark(from, { w: W, len: l.reach, angle: l.a }, T[i], i ? Math.max(this.beat, T[i - 1]) : this.beat); end = from.clone().addScaledVector(dir, len);
      }
      const l = L[done], left = T[done] - this.beat; if (!l) continue;
      const c = CUTS[kind(done)], final = done === T.length - 1; this.face(l.a, dt, 20);
      if (left > .28) { // odskok na nowe miejsce, a potem zamach
        const gap = T[done] - (T[done - 1] ?? 0), rest = gap > 1 ? .45 : .2, k = done ? clamp((this.beat - T[done - 1] - rest) / (gap > 1 ? .6 : .5), 0, 1) : 1; this.rushing = k < 1; // po ciosie na chwilę zastyga, żeby było widać, jak ciął
        if (k > 0) this.go(k < .5 ? 'slizg' : c.a, k < .5 ? 24 : 30); if (final) this.spin = k < 1 ? TAU * k * k * (3 - 2 * k) : 0; // przed ostatnim pchnięciem obraca się wokół siebie
        this.pos.lerpVectors(l.was, l.from, k * k * (3 - 2 * k)).addScaledVector(l.dir, -.8 * clamp(1 - (left - .28), 0, 1)); if (done && k > .4 && !woke) { woke = 1; this.echo(.3); }
      }
      else { // start tuż przed uderzeniem, tak żeby minąć gracza dokładnie na nie
        if (woke < 2) { woke = 2; this.echo(.5); play('whoosh'); }
        this.rushing = true; this.spin = 0; const k = clamp(1 - left / .28, 0, 1); if (k > .35) this.go(c.b, 38); this.pos.copy(l.from).addScaledVector(l.dir, l.len * k * k); if (k > .5 && woke === 2) { woke = 3; this.echo(.45); }
      }
      if (left > 0) continue;
      this.pos.copy(l.from).addScaledVector(l.dir, l.len); woke = 0; this.echo(.5); this.strike(l, l.reach, W, done, kind(done), final); if (this.phase > 1 && !short && !final) this.repeat(l, W, T[done], done); done++;
    }
    this.rushing = false; if (this.spent() || short) return; const b = this.beat; this.go('garda', 8);
    yield* this.until(b + 1.6, (dt) => this.face(this.toPlayer(), dt, 5)); // wyhamowanie: okazja na kontrę
  }
  /** Sam cios na torze l: rysunek cięcia, nuta smyczków i sprawdzenie, czy trafił. */
  strike(l, reach, W, i, kind, final, quiet = false) {
    const { fx, player } = this.G, c = CUTS[kind]; if (!quiet) { play('baton'); stab(i, final ? 1.2 : 1); fx.shake(final ? .35 : .16); }
    if (c.roll === undefined) thrust(this.G, l.from, l.dir, reach + .4, l.line ? 1.5 : 2.2); else arc(this.G, this.pos.clone().addScaledVector(l.dir, 1), l.dir, { roll: c.roll, flip: c.flip, r: 3.9 });
    if (final) play('lunge');
    const dx = player.pos.x - l.from.x, dz = player.pos.z - l.from.z, along = dx * l.dir.x + dz * l.dir.z, off = Math.abs(dx * l.dir.z - dz * l.dir.x);
    if (along > -.5 && along < reach - .1 && off < W / 2 - .15 && player.pos.y < 3) this.duel(player.hurt(12, l.from, 46));
  }
  /** Drugi akt: widmo powtarza jego cios uderzenie później, dokładnie w tym samym pasie. Nie wolno więc od razu wracać tam, gdzie przed chwilą ciął. */
  repeat(l, W, T, i) {
    const g = this.ghostsB[i % 3]; this.mark(l.from, { w: W * .8, len: l.reach, angle: l.a, color: [1.1, .35, 1.5] }, T + 1);
    this.mirror(g); g.e.position.copy(l.from); g.e.rotation.set(0, l.a, 0); this.repeats.push({ l, W: W * .8, T: T + 1, g, i });
  }
  updateRepeats() {
    for (const r of this.repeats) {
      const left = r.T - this.beat, k = clamp(1 - left / .3, 0, 1); r.g.e.visible = true; r.g.e.position.copy(r.l.from).addScaledVector(r.l.dir, r.l.len * k * k).setY(this.mesh.position.y); r.g.m.opacity = .62 * (left > 0 ? 1 : Math.max(0, 1 + left * 2.5)) * this.near(r.g.e.position);
      if (left <= 0 && !r.hit) { r.hit = true; this.strike(r.l, r.l.reach, r.W, r.i, 'pch', false, true); play('whoosh'); } if (left < -.4) { r.g.e.visible = false; r.done = true; }
    }
    this.repeats = this.repeats.filter((r) => !r.done);
  }
  /** Odbicia w serii: każde kolejne mocniej wytrąca go z równowagi. */
  duel(r) {
    if (r !== 'parry') { if (r) this.streak = 0; return; }
    const { player, hud } = this.G; player.iframes = Math.min(player.iframes, .22); // następny cios z serii też trzeba odbić
    if (++this.streak > 1) { hud.number(player.center, `W rytm x${this.streak}`, '#ffd27a', true); this.addPoise(14 * this.streak); }
    this.recoil = 1;
  }

  /** Łuk od `from` przez `aim`: w chwili mijania gracza biegnie już w tę samą stronę co on. f = w którym miejscu łuku jest gracz. */
  bow(from, aim, v, extra) {
    const d = aim.clone().sub(from).setY(0), D = Math.max(5, d.length()), h = d.lengthSq() > .1 ? Math.atan2(d.x, d.z) : this.angle; let bend = Math.hypot(v.x, v.z) > 3 ? clamp(wrap(Math.atan2(v.x, v.z) - h), -1.15, 1.15) : pick([-.8, .8]); if (Math.abs(bend) < .45) bend = bend < 0 ? -.45 : .45;
    const la = D * bend / Math.sin(bend), total = la + extra, N = Math.ceil(total / .7), ds = total / N, P = [from.clone().setY(0)], at = P[0].clone();
    for (let i = 0; i < N; i++) { const a = h - bend + 2 * bend * Math.min(1.5, (i + .5) * ds / la); at.x += Math.sin(a) * ds; at.z += Math.cos(a) * ds; P.push(this.inside(at.x, at.z, 2.6)); }
    return { P, f: la / total, at: (k) => { const q = clamp(k, 0, 1) * N, i = Math.min(N - 1, Math.floor(q)); return P[i].clone().lerp(P[i + 1], q - i); } };
  }
  /** Jedna klatka wirowania po łuku l: ruch, trafienie i dźwięk na uderzenie. Zwraca, jaka część łuku jest już za nim. */
  swirl(l, D, W, i, dt) {
    const { player, fx } = this.G, k = clamp((this.beat - l.T) / D + l.f, 0, 1); l.was ??= 0; l.woke ??= 0; this.go('piruet', 14); this.spin += dt * (k > 0 ? 24 : 11); this.rushing = k > 0 && k < 1; this.pos.copy(l.at(k)); if (k * 5 > l.woke) { l.woke++; this.echo(.3); if (l.woke === 1) play('whoosh'); }
    for (let q = l.was; q <= k && !l.hit && k > 0; q += .02) { const c = l.at(q); if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < W / 2 - .15 && player.pos.y < 1.25) { l.hit = true; this.duel(player.hurt(13, c, 46)); } } l.was = k;
    if (this.beat >= l.T && !l.rang) { l.rang = true; play('baton'); stab(i, 1.2); fx.shake(.2); whirl(this.G, l.at(l.f), 2.9, this.angle + this.spin); } return k;
  }
  /**
   * Piruet: wiruje jak bąk i goni gracza po łukach, które zawijają w tę stronę, w którą on biegnie.
   * Batuta tnie nisko, więc trzeba skręcić do środka łuku, przeskoczyć albo odbić.
   */
  *piruet() {
    const W = 4.4, D = 1.45, n = this.hot ? 7 : 5, T = [Math.ceil(this.beat) + 3], L = []; for (let i = 1; i < n; i++) T.push(T.at(-1) + 2);
    let end = this.pos.clone().setY(0), done = 0; play('draw');
    while (done < n) {
      const dt = yield;
      while (L.length < n && this.beat >= T[L.length] - 2.4) {
        const i = L.length, l = this.bow(end, this.foresee(T[i], pick([.5, .8, 1])), this.prey.vel, 7); l.T = T[i]; L.push(l); end = l.P.at(-1).clone(); this.mark(V(), { w: W, path: l.P, low: true }, l.T + (1 - l.f) * D, i ? Math.max(this.beat, T[i - 1] + .5) : this.beat);
      }
      const l = L[done]; if (!l) { this.go('piruet', 14); this.spin += dt * 6; continue; }
      if (this.swirl(l, D, W, done, dt) >= 1) done++;
    }
    this.rushing = false; if (this.spent()) return;
    const b = this.beat; yield* this.until(b + 1, (dt) => { this.spin += dt * 9 * Math.max(0, 1 - (this.beat - b)); });
    this.spin = 0; yield* this.encore();
  }

  /**
   * Skok: znika pod stropem, a po scenie suną reflektory i szukają gracza. Każdy w końcu zastyga na czerwono,
   * a on spada w nie po kolei, co uderzenie. Jeden celuje tam, dokąd gracz biegnie, drugi tam, gdzie jest.
   */
  *skok() {
    const { fx, player } = this.G, R = 4, LOCK = 2.4, rounds = this.hot ? [2, 3, 4] : [2, 3];
    for (const [w, N] of rounds.entries()) {
      const b = Math.ceil(this.beat), T0 = b + 5; this.go('wybicie', 16); play('charge'); yield* this.until(b + 1, (dt) => this.face(this.toPlayer(), dt));
      play('jump'); this.echo(.5); this.rushing = true; let from = this.pos.clone(), done = 0, dived = false; const a0 = Math.random() * TAU, side = pick([-1, 1]);
      const L = Array.from({ length: N }, (_, j) => { const at = this.inside(this.prey.pos.x + Math.sin(a0 + j / N * TAU) * 12, this.prey.pos.z + Math.cos(a0 + j / N * TAU) * 12, 4), T = T0 + j, e = this.mark(at, { r: R }, T, T - LOCK), ray = beam(this.G, at, R, 30); this.marksB.push(ray); return { at, T, e, ray }; });
      while (done < N) {
        const dt = yield;
        for (const [j, l] of L.entries()) {
          if (l.gone || l.set) continue;
          if (this.beat >= l.T - LOCK) { l.set = true; l.ray.lock(); play('snap'); continue; }
          const g = this.foresee(this.beat + LOCK, j % 2 ? 0 : 1), v = this.prey.vel, s = Math.hypot(v.x, v.z); if (j > 1 && s > 2) g.add(V(v.z / s, 0, -v.x / s).multiplyScalar((j === 2 ? 5 : -5) * side)); // trzeci i czwarty pilnują boków
          this.hunt(l, g, dt);
        }
        const l = L[done]; this.face(this.toPlayer(), dt, 7);
        if (!done) { // najpierw w górę, w ciemność, a tuż przed uderzeniem w dół
          const up = clamp(this.beat - b - 1, 0, 1), k = clamp((this.beat - l.T + .55) / .55, 0, 1); this.air = 30 * up * up * (1 - k * k); if (k > 0) { this.pos.copy(l.at); this.go('wbicie', 40); if (!dived) { dived = true; play('whoosh'); } } else this.go('lot', 12);
        } else { const k = clamp(this.beat - l.T + 1, 0, 1), q = clamp((k - .12) / .88, 0, 1); this.air = 24 * q * (1 - q) * (1 + .4 * q); this.pos.lerpVectors(from, l.at, q); this.go(q > .78 ? 'wbicie' : q > 0 ? 'lot' : 'wybicie', q > .78 ? 40 : 18); if (q > .5 && l.seen !== 1) { l.seen = 1; this.echo(.3); } }
        if (this.beat < l.T) continue;
        this.air = 0; this.pos.copy(l.at); from = l.at.clone(); done++; l.gone = true; fx.remove(l.ray); this.go('wbicie', 50); play('thud'); play('baton'); stab(w + done, 1.2); plunge(this.G, l.at, R); fx.shake(.45); fx.burst(l.at, { n: 50, color: BONE, speed: 15, size: .35, life: .6, gravity: 18, up: 5, spread: 3 });
        if (Math.hypot(player.pos.x - l.at.x, player.pos.z - l.at.z) < R - .2 && player.pos.y < 3) this.duel(player.hurt(14, l.at, 46));
      }
      this.rushing = false; if (w === rounds.length - 1 && this.spent()) return; yield* this.until(this.beat + 1.1);
    }
    yield* this.encore();
  }
  /** Bis: czasem, ale nigdy dwa razy z rzędu, dorzuca krótką szarżę. Zawsze potem odpoczywa. */
  *encore() {
    this.bis = !this.bis && Math.random() < .55; if (this.bis) yield* this.wypad(this.hot ? pick([[1, 1], [2, 1]]) : [pick([1, 2])]);
    const b = this.beat; this.go('garda', 7); yield* this.until(b + 1.8, (dt) => this.face(this.toPlayer(), dt, 4));
  }

  // ---------- orkiestra: gra jedna sekcja, a on tańczy razem z nią
  /**
   * Bębny: cała arena jest bębnem, a on po niej skacze. Co dwa uderzenia ląduje tam, gdzie biegnie gracz (środek koła),
   * a uderzenie później odbija się membrana (pierścień dookoła). Trzeba więc wyjść z koła i zaraz wejść do środka albo przeskoczyć drganie.
   */
  *bebny() {
    const { fx, player } = this.G, n = this.hot ? 9 : 6, R = 3.7, OUT = 9; this.section = 'beben'; yield* this.hop();
    const T0 = Math.ceil(this.beat) + 2; let rim = null;
    for (let i = 0; i < n; i++) {
      const T = T0 + i * 2, p = this.prey, lead = this.lead() * .7, from = this.pos.clone(), to = this.inside(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, 4), b = this.beat, way = from.distanceTo(to); let up = false, down = false;
      this.mark(to, { r: R }, T); this.mark(to, { r: OUT, inner: R / OUT, low: true, color: [1.1, .35, 1.5] }, T + 1, T); this.go('wybicie', 24);
      yield* this.until(T, (dt) => {
        if (rim && this.beat >= rim.T) { this.rebound(rim, R, OUT); rim = null; }
        const k = clamp((this.beat - b - .3) / (T - b - .3), 0, 1); this.face(this.toPlayer(), dt, 8); if (!k) return;
        if (!up) { up = true; play('jump'); this.echo(.45); }
        this.rushing = true; this.air = (5 + way * .25) * 4 * k * (1 - k) * (1 + .35 * k); this.pos.lerpVectors(from, to, k); this.spin = way > 9 ? TAU * k : 0; this.go(k > .8 ? 'werbel' : 'lot', k > .8 ? 36 : 16); if (k > .8 && !down) { down = true; this.echo(.3); }
      });
      this.air = this.spin = 0; this.rushing = false; this.go('werbel', 50); rim = { at: to, T: T + 1 };
      for (const q of this.players) if (q.kind === 'beben') q.hit = 1;
      drum(this.G, to, R); play('boom'); play('thud'); stab(i % 2 ? 2 : 0, 1.2); fx.shake(.45); fx.burst(to, { n: 40, color: BONE, speed: 12, size: .3, life: .5, gravity: 18, up: 5, spread: 4 });
      if (Math.hypot(player.pos.x - to.x, player.pos.z - to.z) < R - .2 && player.pos.y < 3) this.duel(player.hurt(14, to, 46));
    }
    yield* this.until(rim.T, (dt) => this.face(this.toPlayer(), dt, 6)); this.rebound(rim, R, OUT); this.section = null; if (this.spent()) return; yield* this.encore();
  }
  /** Membrana oddaje uderzenie dookoła koła; nisko, więc wystarczy podskoczyć. */
  rebound({ at }, R, OUT) {
    const { player, fx } = this.G, d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z); ripple(this.G, at, R, OUT); play('snap'); stab(4, .8); fx.shake(.15);
    if (d > R + .2 && d < OUT - .2 && player.pos.y < .6) player.hurt(12, at, 14);
  }

  /**
   * Smyczki: struny idą przez całą arenę, od krawędzi do krawędzi, a każda nowa celuje w gracza, więc nie da się od nich odejść.
   * Dyrygent lata po nich w tę i z powrotem i mija gracza dokładnie na uderzenie. Naprzód widać dwie albo trzy; świeci tylko najbliższa.
   */
  *smyczki() {
    const n = this.hot ? 11 : 8, W = 2.6, R = ARENA_R - 1.5, D = .5, L = []; this.section = 'cello';
    const out = this.pos.lengthSq() > 1 ? this.pos.clone().setY(0) : V(Math.sin(this.angle), 0, Math.cos(this.angle)); let at = out.setLength(R); yield* this.hop(at);
    const T0 = Math.ceil(this.beat) + 3; let done = 0, woke = 0;
    while (done < n) {
      const dt = yield;
      while (L.length < n && this.beat >= T0 + L.length - 2.6) {
        const i = L.length, p = this.prey, aim = p.pos.clone().setY(0).addScaledVector(p.vel, this.lead()), d = aim.clone().sub(at); if (d.length() < 3) d.copy(at).negate(); d.normalize();
        const len = Math.max(6, -2 * at.dot(d)), f = clamp(aim.distanceTo(at) / len, .15, .85), l = { from: at, dir: d, len, a: Math.atan2(d.x, d.z), T: T0 + i, f }; L.push(l); at = at.clone().addScaledVector(d, len); // cięciwa koła: zawsze kończy się na krawędzi
        this.mark(l.from, { w: W, len, angle: l.a }, l.T, l.T - 1); l.line = string(this.G, l.from, at, 12); l.end = at; at = at.clone().applyAxisAngle(UP, pick([-1, 1]) * (.45 + Math.random() * .4)); // następna struna zaczyna się kawałek dalej, więc za każdym razem leci pod innym kątem
        this.marksB.push(l.line); play('snap'); stab(i, .7); for (const q of this.players) if (q.kind === 'cello') q.hit = .8;
      }
      const l = L[done]; if (!l) { this.face(this.toPlayer(), dt, 8); continue; }
      const k = clamp((this.beat - l.T) / D + l.f, 0, 1); // w chwili uderzenia jest dokładnie przy graczu
      this.face(l.a, dt, 30);
      if (k <= 0) { // przeskok brzegiem areny na początek następnej struny
        const p = L[done - 1]; if (p) { const t0 = p.T + (1 - p.f) * D, q = clamp((this.beat - t0) / Math.max(.05, l.T - l.f * D - t0) * 1.25, 0, 1); this.pos.lerpVectors(p.end, l.from, q * q * (3 - 2 * q)).setLength(R); }
        this.rushing = true; this.go(done % 2 ? 'bekhendA' : 'zamach', 28); continue;
      }
      this.rushing = true; this.angle = l.a; this.go('pchniecie', 45); this.pos.copy(l.from).addScaledVector(l.dir, l.len * k);
      if (k * 5 >= woke) { woke++; this.echo(.45); if (woke === 1) play('whoosh'); }
      if (!l.hit && this.beat >= l.T) { l.hit = true; l.line.snap(); this.strike(l, l.len, W, done, 'pch', done === n - 1); }
      if (k >= 1) { woke = 0; done++; }
    }
    this.rushing = false; this.section = null; if (this.spent()) return; yield* this.hop(); const b = this.beat; yield* this.until(b + 1.2, (dt) => this.face(this.toPlayer(), dt, 6));
  }

  /**
   * Chór: kanon. Głosy wchodzą jeden po drugim i powtarzają drogę gracza krok w krok, więc nie wolno ani stać, ani zawracać po swoich śladach.
   * On w tym czasie co takt zabiega graczowi drogę i pchnięciem zmusza go do skrętu, a zaraz po nim głos, który jest najdalej,
   * wyskakuje ze śladu i szarżuje na wprost (później dwa). Odbity głos milknie na chwilę.
   */
  *chor() {
    this.section = 'chor'; yield* this.hop(); const W = 3.2, EVERY = 3, n = this.hot ? 8 : 6, T0 = Math.ceil(this.beat) + 3, L = []; let done = 0, was = this.pos.clone();
    const { x, z } = this.G.player.pos; this.voices = { b0: this.beat, path: [{ b: this.beat, x, z }], list: [3, 5, 7].map((d, j) => ({ d, g: this.ghostsB[j], off: 0, a: 0 })) };
    while (done < n) {
      const dt = yield; this.followers();
      if (L.length < n && this.beat >= T0 + L.length * EVERY - 2.2) {
        const i = L.length, T = T0 + i * EVERY, v = this.prey.vel, at = this.foresee(T, pick([.6, .85, 1])), h = Math.hypot(v.x, v.z) > 3 ? Math.atan2(v.x, v.z) : Math.random() * TAU, a = h + pick([-1, 1]) * (.2 + Math.random() * .7);
        let from = this.inside(at.x + Math.sin(a) * 9.5, at.z + Math.cos(a) * 9.5); if (from.distanceTo(at) < 5) from = this.inside(at.x - Math.sin(a) * 9.5, at.z - Math.cos(a) * 9.5); const d = at.clone().sub(from), far = d.length(); d.normalize();
        const end = this.inside(from.x + d.x * (far + 5), from.z + d.z * (far + 5), 2.5), l = { from, dir: d, len: Math.max(3, end.distanceTo(from)), a: Math.atan2(d.x, d.z), T, b: this.beat }; L.push(l); was = this.pos.clone(); this.mark(from, { w: W, len: l.len + .8, angle: l.a }, T); sing(i, 1 + Math.min(3, i)); play('draw'); for (const q of this.players) if (q.kind === 'chor') q.hit = 1;
      }
      const q = L.at(-1); if (q && L.length > 1 && L.length < n && this.beat >= q.T - 1) { const most = L.length > 3 ? 2 : 1; q.calls ??= 0; if (q.calls < most && this.beat >= q.T - 1 + q.calls * .5) this.leap(q.T + 1 + q.calls++ * .5); }
      const l = L[done]; if (!l) { this.face(this.toPlayer(), dt, 8); continue; }
      const s = clamp((this.beat - l.b) / 1, 0, 1), k = clamp(1 - (l.T - this.beat) / .3, 0, 1), c = CUTS[['pch', 'sko', 'bek'][done % 3]]; this.face(l.a, dt, 24); this.rushing = s < 1 || k > 0; this.go(k > 0 ? c.b : s < .5 ? 'slizg' : c.a, k > 0 ? 45 : 22);
      if (k > 0) this.pos.copy(l.from).addScaledVector(l.dir, l.len * k * k); else this.pos.lerpVectors(was, l.from, s * s * (3 - 2 * s));
      if (this.beat >= l.T) { this.echo(.4); this.strike(l, l.len + .8, W, done, ['pch', 'sko', 'bek'][done % 3], done === n - 1); done++; this.rushing = false; }
    }
    this.silenceVoices(); this.section = null; if (this.spent()) return; const b = this.beat; this.go('garda', 8); yield* this.until(b + 1.8, (dt) => this.face(this.toPlayer(), dt, 6));
  }
  /** Gdzie gracz był w chwili b. */
  wasAt(b) { const P = this.voices.path; if (b <= P[0].b) return P[0]; let lo = 0, hi = P.length - 1; if (b >= P[hi].b) return P[hi]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].b <= b) lo = m; else hi = m; } const p = P[lo], q = P[hi], k = (b - p.b) / (q.b - p.b || 1); return { x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k) }; }
  /** Głos rusza susem na każde uderzenie: połowę uderzenia stoi, połowę leci. */
  voiceBeat(v, at = this.beat) { const x = at - v.d, k = clamp((x - Math.floor(x) - .4) / .6, 0, 1); return Math.max(this.voices.b0, Math.floor(x) + k * k * (3 - 2 * k)); }
  /** Najdalszy wolny głos zatrzymuje się, mierzy i na uderzenie T przecina graczowi drogę. */
  leap(T) {
    const p = this.G.player.pos, at = this.foresee(T, pick([.5, 1])); let best = null, far = 6;
    for (const v of this.voices.list) { if (v.leap || this.beat < v.off || this.beat < this.voices.b0 + v.d) continue; const q = this.wasAt(this.voiceBeat(v)), d = Math.min(Math.hypot(q.x - p.x, q.z - p.z), Math.hypot(q.x - at.x, q.z - at.z)); if (d > far) { far = d; best = { v, q }; } }
    if (!best) return; const from = V(best.q.x, 0, best.q.z), d = at.clone().sub(from), dist = d.length(), end = this.inside(at.x + d.x / dist * 6, at.z + d.z / dist * 6, 2); d.normalize();
    best.v.leap = { from, dir: d, len: end.distanceTo(from), a: Math.atan2(d.x, d.z), T }; this.mark(from, { w: 2.6, len: best.v.leap.len + .6, angle: best.v.leap.a, color: [1.1, .35, 1.5] }, T); play('draw');
  }
  followers() {
    const { player } = this.G, A = this.voices, p = player.pos; A.path.push({ b: this.beat, x: p.x, z: p.z }); let old = this.beat;
    for (const v of A.list) {
      const wait = this.beat - A.b0 - v.d, g = v.g.e, b = this.voiceBeat(v), at = this.wasAt(b), to = this.wasAt(b + .4); if (wait < -2) { g.visible = false; continue; } old = Math.min(old, b);
      if (Math.hypot(to.x - at.x, to.z - at.z) > .2) v.a += wrap(Math.atan2(to.x - at.x, to.z - at.z) - v.a) * .35;
      if (v.leap) { // szarża poza śladem
        const l = v.leap, left = l.T - this.beat, k = clamp(1 - left / .35, 0, 1); g.visible = true; this.mirror(v.g); g.position.copy(l.from).addScaledVector(l.dir, l.len * k * k).setY(this.mesh.position.y); v.a = l.a; g.rotation.set(0, l.a, 0); v.g.m.opacity = .85 * this.near(g.position);
        if (left <= 0) { this.strike(l, l.len + .6, 2.6, 1, 'pch', false, true); play('whoosh'); v.leap = null; v.off = this.beat + 1.5; } continue;
      }
      const on = this.beat > v.off; g.visible = true; this.mirror(v.g); g.position.set(at.x, this.mesh.position.y, at.z); g.rotation.set(0, v.a, 0); v.g.m.opacity = (on ? .66 : .16) * clamp((wait + 2) / 1.2, 0, 1) * this.near(g.position);
      if (wait < 0 || !on || Math.hypot(p.x - at.x, p.z - at.z) > 1.35 || p.y > 3) continue;
      const r = player.hurt(10, V(at.x, 0, at.z), 30); if (!r) continue; v.off = this.beat + (r === 'parry' ? 4 : 2); this.duel(r);
    }
    if (old < this.beat) this.path.draw((k) => this.wasAt(lerp(old, this.beat, k)));
  }
  silenceVoices() { if (!this.voices) return; for (const v of this.voices.list) v.g.e.visible = false; this.voices = null; this.path.m.visible = false; }

  // ---------- akt drugi: marsz
  /**
   * Natarcie: idzie prosto na gracza, a każdy krok to cios. Krok marszowy: raz, raz, raz-dwa, raz.
   * Kto biegnie równo, temu zabiega drogę, więc trzeba odbijać albo zmieniać kierunek; ostatnim pchnięciem przelatuje na wylot.
   */
  *natarcie() {
    const n = this.hot ? 12 : 9, W = 3.8, STEP = [1, 1, .5, .5, 1], order = ['sko', 'bek', 'sko', 'gora', 'bek'], T = [Math.ceil(this.beat) + 2], L = []; for (let i = 1; i < n; i++) T.push(T.at(-1) + (i === n - 1 ? 2 : STEP[(i - 1) % 5]));
    let done = 0, end = this.pos.clone(), woke = 0; play('draw');
    while (done < n) {
      const dt = yield;
      while (L.length < n && (!L.length || this.beat >= T[L.length] - 2)) {
        const i = L.length, last = i === n - 1, p = this.prey, aim = (Math.hypot(p.vel.x, p.vel.z) > 5 ? this.foresee(T[i], pick([.8, 1, 1])) : p.pos.clone().setY(0).addScaledVector(p.vel, this.lead())).sub(end), prev = L[i - 1]; let a = aim.lengthSq() > .3 ? Math.atan2(aim.x, aim.z) : this.angle; if (prev) a = prev.a + clamp(wrap(a - prev.a), -1.7, 1.7);
        const dir = V(Math.sin(a), 0, Math.cos(a)), R = ARENA_R - 2.5, q = end.dot(dir), edge = -q + Math.sqrt(Math.max(0, q * q - end.lengthSq() + R * R)), len = clamp(aim.length() + (last ? 8 : -2.6), 1, Math.max(1, Math.min(edge, last ? 22 : 10))), l = { from: end.clone(), dir, len, a, reach: len + (last ? 1 : 4.2) };
        L.push(l); this.mark(l.from, { w: W, len: l.reach, angle: a }, T[i], i ? Math.max(this.beat, T[i - 1]) : this.beat); end = this.inside(end.x + dir.x * len, end.z + dir.z * len, 2.4);
      }
      const l = L[done], left = T[done] - this.beat, last = done === n - 1, c = last ? CUTS.pch : CUTS[order[done % 5]], go = last ? .3 : .34; this.face(l.a, dt, 22);
      if (left > go) { if (left < .75 || !done) this.go(c.a, 30); if (last) this.spin = TAU * clamp((2 - left) / 1.4, 0, 1) ** 2; this.rushing = false; }
      else { this.spin = 0; this.rushing = true; const k = clamp(1 - left / go, 0, 1); if (k > .4) this.go(c.b, 42); this.pos.copy(l.from).addScaledVector(l.dir, l.len * k * k); if (!woke) { woke = 1; this.echo(.35); if (last) play('whoosh'); } }
      if (left > 0) continue;
      this.pos.copy(l.from).addScaledVector(l.dir, l.len); woke = 0; this.strike(l, l.reach, W, done, last ? 'pch' : order[done % 5], last); play('thud'); for (const q of this.players) if (q.kind === 'beben') q.hit = 1; done++;
    }
    this.rushing = false; if (this.spent()) return; const b = this.beat; this.go('garda', 8); yield* this.until(b + 2.2, (dt) => this.face(this.toPlayer(), dt, 5));
  }

  /**
   * Szeregi: widmowy batalion maszeruje od krawędzi do krawędzi i zajmuje całą arenę, a w szyku jest tylko jedna luka.
   * Przez tę samą lukę zaraz za szeregiem wpada Dyrygent, więc nie wolno w niej zostać: szereg przechodzi i od razu krok w bok (albo odbicie).
   */
  *szereg() {
    const n = this.hot ? 5 : 4, STEPS = 5, EVERY = 6, HALF = 3.7, GAP = 4.4, LANE = 4, RUN = 2.2, R = ARENA_R, rows = []; this.section = 'beben';
    const out = this.pos.lengthSq() > 1 ? this.pos.clone().setY(0) : V(Math.sin(this.angle), 0, Math.cos(this.angle)); let dir = out.clone().normalize().negate(); yield* this.hop(out.setLength(R - 3));
    const T0 = Math.ceil(this.beat) + 4; let led = 0, from = this.pos.clone(), since = this.beat;
    const front = (r) => { const u = clamp(this.beat - r.T + 1, 0, STEPS), k = clamp((u % 1 - .5) / .5, 0, 1); return Math.min(1, (Math.floor(u) + k * k * (3 - 2 * k)) / STEPS); };
    while (led < n) {
      const dt = yield;
      if (rows.length < n && this.beat >= T0 + rows.length * EVERY - 4) {
        const i = rows.length; if (i) dir = dir.clone().negate().applyAxisAngle(UP, (Math.random() - .5) * .9);
        const side = V(dir.z, 0, -dir.x), at = this.prey.pos.dot(side), off = 5 + Math.random() * 4.5; let s = pick([-1, 1]); if (Math.abs(at + s * off) > R - 9) s = -Math.sign(at); // luka jest zawsze trochę obok gracza
        const c = at + s * off, h = Math.sqrt((R - 2) ** 2 - c * c), r = { dir, side, c, a: Math.atan2(dir.x, dir.z), T: T0 + i * EVERY, born: this.beat, was: 0, run: 0, from: side.clone().multiplyScalar(c).addScaledVector(dir, -h), len: 2 * h }; rows.push(r);
        for (const [p, q] of [[-R, c - HALF], [c + HALF, R]]) { const e = this.mark(dir.clone().multiplyScalar(-R).addScaledVector(side, (p + q) / 2), { w: q - p, len: R * 2, angle: r.a, color: [.62, .035, .07], clears: true }, r.T + STEPS - 1); e.passed = () => front(r); const old = e.step; e.step = (...x) => { old(...x); e.obj.material.uniforms.uK.value = front(r); }; }
        play('draw'); stab(i, 1.1);
      }
      this.army.clear(); const p = this.G.player;
      for (const r of rows) {
        const f = front(r), u = this.beat - r.T + 1, hop = u > 0 && u < STEPS ? u % 1 : 0, leap = hop > .45, s = f * R * 2 - R - .8, rise = clamp((this.beat - r.born) / 1.2, 0, 1) * clamp(1 - (u - STEPS) / .7, 0, 1), up = leap ? Math.sin((hop - .45) / .55 * Math.PI) * .9 : 0;
        for (const q of [-1, 1]) for (let j = 0; ; j++) { const x = r.c + q * (HALF + GAP * (.5 + j)); if (Math.abs(x) > R) break; this.army.put(leap ? 'pchniecie' : 'zamach', r.dir.x * s + r.side.x * x, up - (1 - rise) * 2, r.dir.z * s + r.side.z * x, r.a, rise * rise * (3 - 2 * rise)); }
        if (f > r.was) { // przez co właśnie przeszedł szereg
          const d = p.pos.dot(r.dir) + R, off = Math.abs(p.pos.dot(r.side) - r.c);
          if (!r.hit && d > r.was * R * 2 - .6 && d < f * R * 2 + .6 && off > HALF - .1 && p.pos.y < 3.4) { r.hit = true; this.duel(p.hurt(14, p.pos.clone().addScaledVector(r.dir, -2), 46)); } r.was = f;
        }
        const b = Math.floor(u); if (b > (r.beats ?? 0) && b <= STEPS) { r.beats = b; play('thud'); play('whoosh'); stab(b, 1); this.G.fx.shake(.22); for (const q of this.players) if (q.kind === 'beben') q.hit = 1; }
        if (!r.lane && this.beat >= r.T + .5) { r.lane = true; const e = this.mark(r.from, { w: LANE, len: r.len, angle: r.a, clears: true }, r.T + RUN + 3.2), old = e.step; e.step = (...x) => { old(...x); e.obj.material.uniforms.uK.value = r.run; }; e.passed = () => r.run; }
      }
      this.army.show();
      const r = rows[led]; if (!r) continue; // on: staje za luką, a potem wpada w nią za szeregiem
      this.face(r.a, dt, 16); const k = clamp((this.beat - r.T - RUN) / 3.2, 0, 1), s = clamp((this.beat - Math.max(since, r.born)) / 1.6, 0, 1); this.rushing = s < 1 || k > 0;
      if (k <= 0) { this.pos.lerpVectors(from, r.from, s * s * (3 - 2 * s)); this.go(s < 1 ? 'slizg' : 'zamach', 20); continue; }
      if (!r.gone) { r.gone = true; play('lunge'); thrust(this.G, r.from, r.dir, r.len, 1.7); } this.go('pchniecie', 45); this.pos.copy(r.from).addScaledVector(r.dir, r.len * k); if (k * 6 > (r.eb ?? 0)) { r.eb = (r.eb ?? 0) + 1; this.echo(.35); }
      const along = p.pos.clone().sub(r.from).dot(r.dir), off = Math.abs(p.pos.dot(r.side) - r.c); if (!r.stung && along > r.run * r.len - 1 && along < k * r.len + 1 && off < LANE / 2 - .15 && p.pos.y < 3) { r.stung = true; play('baton'); this.duel(p.hurt(14, p.pos.clone().addScaledVector(r.dir, -2), 46)); }
      r.run = k; if (k >= 1) { led++; from = this.pos.clone(); since = this.beat; }
    }
    this.army.clear(); this.air = 0; this.rushing = false; this.section = null; if (this.spent()) return; this.go('garda', 9); const b = this.beat; yield* this.until(b + 1.8, (dt) => this.face(this.toPlayer(), dt, 6));
  }

  // ---------- akt trzeci: solo
  /** Cięciwa areny przez punkt p w kierunku a. */
  chord(p, a, R = ARENA_R - .5) { const d = V(Math.sin(a), 0, Math.cos(a)), b = p.dot(d), h = Math.sqrt(Math.max(1, b * b - p.x * p.x - p.z * p.z + R * R)); return { from: V(p.x, 0, p.z).addScaledVector(d, -b - h), dir: d, len: 2 * h, a }; }
  /** Czy punkt (x, z) leży w pasie l. */
  within(l, x, z, half) { const dx = x - l.from.x, dz = z - l.from.z, along = dx * l.dir.x + dz * l.dir.z; return along > -.5 && along < l.len + .5 && Math.abs(dx * l.dir.z - dz * l.dir.x) < half; }

  /**
   * Presto: przelatuje przez gracza na drugą stronę, zawraca i znowu, a każdy zwrot przychodzi szybciej od poprzedniego.
   * Pasy widać z wyprzedzeniem i zapalają się po kolei, więc serię da się i odbić, i przebiec.
   */
  *szal() {
    const W = 3.2, D = .42, AHEAD = 2.4, gaps = this.hot ? [1.5, 1.5, 1, 1, 1, .75, .75, .75, .75, .75, .75, 2] : [2, 1.5, 1.5, 1, 1, 1, .75, .75, .75, 2], T = [Math.ceil(this.beat) + 3], L = []; for (const g of gaps) T.push(T.at(-1) + g);
    let end = this.pos.clone().setY(0), done = 0, woke = 0; play('draw');
    while (done < T.length) {
      const dt = yield;
      while (L.length < T.length && this.beat >= T[L.length] - AHEAD) {
        const i = L.length, p = this.prey, aim = p.pos.clone().setY(0).addScaledVector(p.vel, this.lead()), d = aim.clone().sub(end); if (d.length() < 2.5) d.copy(end).negate(); if (d.lengthSq() < .1) d.set(0, 0, 1); d.normalize();
        const dist = Math.max(2.5, aim.distanceTo(end)), R = ARENA_R - 2, b = end.dot(d), edge = -b + Math.sqrt(Math.max(0, b * b - end.lengthSq() + R * R)), len = Math.max(3, Math.min(edge, dist + (i === T.length - 1 ? 11 : 6.5))), l = { from: end, dir: d, len, a: Math.atan2(d.x, d.z), f: clamp(dist / len, .3, .9) };
        L.push(l); this.mark(l.from, { w: W, len: len + .6, angle: l.a }, T[i], i ? Math.max(this.beat, T[i - 1]) : this.beat); end = end.clone().addScaledVector(d, len);
      }
      const l = L[done]; if (!l) { this.go('garda'); this.face(this.toPlayer(), dt, 10); continue; }
      const k = clamp((this.beat - T[done]) / D + l.f, 0, 1), last = done === T.length - 1, c = CUTS[last ? 'pch' : ['sko', 'bek', 'gora'][done % 3]]; this.face(l.a, dt, 34);
      if (k <= 0) { this.rushing = false; this.pos.copy(l.from); this.go(c.a, 34); if (last) this.spin = TAU * clamp((this.beat - T[done] + 1.5) / 1.2, 0, 1) ** 2; continue; }
      this.spin = 0; this.rushing = true; this.go(c.b, 48); this.pos.copy(l.from).addScaledVector(l.dir, l.len * k); if (k * 3 >= woke) { woke++; this.echo(.4); if (woke === 1) play('whoosh'); }
      if (!l.hit && this.beat >= T[done]) { l.hit = true; this.strike(l, l.len + .6, W, done, last ? 'pch' : ['sko', 'bek', 'gora'][done % 3], last); }
      if (k >= 1 && l.hit) { woke = 0; done++; }
    }
    this.rushing = false; if (this.spent()) return; this.go('garda', 7); const b = this.beat; yield* this.until(b + 2.6, (dt) => this.face(this.toPlayer(), dt, 4)); // zadyszka
  }

  /** Figura z cięć przez całą arenę. Losuje tak długo, aż niedaleko gracza zostanie wolne pole. */
  figure(n, W) {
    const p = this.prey.pos, me = this.G.player.pos; let L = [];
    for (let tries = 0; tries < 60; tries++) {
      const a0 = Math.random() * Math.PI; L = Array.from({ length: n }, (_, i) => { const a = a0 + (i + Math.random() * .6) / n * Math.PI, off = i ? pick([-1, 1]) * (1 + Math.random() * 13) : 0; return this.chord(V(p.x + Math.cos(a) * off, 0, p.z - Math.sin(a) * off).clampLength(0, ARENA_R - 5), a); });
      const free = (x, z) => Math.hypot(x, z) < ARENA_R - 2.5 && L.every((l) => !this.within(l, x, z, W / 2 + 1)); let cells = 0;
      for (let r = 2.5; r < 6.6; r += 1) for (let i = 0; i < 16; i++) if (free(me.x + Math.sin(i / 16 * TAU) * r, me.z + Math.cos(i / 16 * TAU) * r)) cells++;
      if (cells > 4) break; if (tries % 12 === 11) n--;
    }
    return L;
  }
  /** Fermata: muzyka staje, on zastyga z batutą w górze, a na podłodze leży cała figura. Na uderzenie przecina ją jednym ruchem. */
  *fermata() {
    const { fx, player } = this.G, W = 3.6, n = this.hot ? 3 : 2; yield* this.hop(this.prey.pos.length() > 7 ? V(0, 0, 0) : undefined);
    for (let r = 0; r < n; r++) {
      const T = Math.ceil(this.beat) + 4, L = this.figure(this.hot ? 7 : 6, W); for (const l of L) this.mark(l.from, { w: W, len: l.len, angle: l.a }, T); play('draw'); play('charge'); this.held = true; this.go('goraA', 9);
      yield* this.until(T - .5, (dt) => this.face(this.toPlayer(), dt, 3)); this.held = false; yield* this.until(T);
      play('baton'); play('sever'); play('lunge'); fx.shake(.8); this.G.hitstop(.06); for (const [i, l] of L.entries()) { thrust(this.G, l.from, l.dir, l.len, 1.2 + i * .35); if (i < 3) stab(i * 2, 1.2); }
      const hit = L.find((l) => this.within(l, player.pos.x, player.pos.z, W / 2 - .15)); if (hit && player.pos.y < 3.4) this.duel(player.hurt(16, player.pos.clone().addScaledVector(hit.dir, -2), 46));
      let seen = -1; this.rushing = true; yield* this.until(T + 1.2, () => { const q = Math.min(2.999, (this.beat - T) / .4), i = Math.floor(q), l = L[i % L.length]; this.angle = l.a; this.go('pchniecie', 60); this.pos.copy(l.from).addScaledVector(l.dir, l.len * (i < 2 ? q - i : (q - i) * .6)); if (i !== seen) { seen = i; this.echo(.5); } });
      this.rushing = false; this.pos.clampLength(0, ARENA_R - 3); this.go('garda', 12); if (r < n - 1) yield* this.until(Math.ceil(this.beat) + 1, (dt) => this.face(this.toPlayer(), dt, 8));
    }
    if (this.spent()) return; const b = this.beat; this.go('garda', 7); yield* this.until(b + 2.4, (dt) => this.face(this.toPlayer(), dt, 4));
  }

  /** Wahadło: spod stropu spada waga wielkiego metronomu, a on na niej jeździ. Buja się od krawędzi do krawędzi i za każdym razem celuje w gracza. */
  *wahadlo() {
    const { fx, player } = this.G, W = Pendulum.W, EVERY = this.hot ? 2 : 3, n = this.hot ? 8 : 5, R = ARENA_R + 3, G = this.giant, L = []; let at = (this.pos.lengthSq() > 4 ? this.pos.clone().setY(0) : V(Math.sin(this.angle), 0, Math.cos(this.angle))).setLength(R);
    yield* this.hop(at.clone().setLength(ARENA_R - 3)); this.go('wybicie', 18); const T0 = Math.ceil(this.beat) + 3, b0 = this.beat, start = this.pos.clone(); play('charge'); let done = 0;
    const perch = (p, y) => { this.pos.set(p.x, 0, p.z); this.air = y + Pendulum.TOP; };
    while (done < n) {
      const dt = yield;
      while (L.length < n && this.beat >= T0 + L.length * EVERY + EVERY / 2 - 3) {
        const i = L.length, p = this.prey, aim = p.pos.clone().setY(0).addScaledVector(p.vel, this.lead()), d = aim.sub(at); const l = this.chord(at, Math.atan2(d.x, d.z), R); l.from = at.clone(); l.t0 = T0 + i * EVERY; l.was = 0; L.push(l); at = at.clone().addScaledVector(l.dir, l.len);
        const e = this.mark(l.from, { w: W, len: l.len, angle: l.a }, l.t0 + EVERY * .8), old = e.step; l.k = 0; e.step = (...x) => { old(...x); e.obj.material.uniforms.uK.value = l.k; };
      }
      if (this.beat < T0) { // waga zjeżdża z góry, a on na nią wskakuje
        const k = clamp((this.beat - b0) / (T0 - b0), 0, 1), a = L[0]?.from ?? at, y = 40 * (1 - Math.min(1, k * 1.5)) ** 2 + 4; G.put(a, y, L[0]?.a ?? this.angle, this.G.camera); this.face(this.toPlayer(), dt, 8);
        const j = clamp((k - .45) / .5, 0, 1); if (j > 0) { this.rushing = true; this.go('lot', 16); perch(start.clone().lerp(a, j), 0); this.air = (y + Pendulum.TOP) * j + Math.sin(j * Math.PI) * 4; } continue;
      }
      const l = L[done], u = (this.beat - l.t0) / EVERY, k = l.k = (1 - Math.cos(Math.PI * clamp(u, 0, 1))) / 2, p = l.from.clone().addScaledVector(l.dir, l.len * k), y = Math.max(0, p.length() - ARENA_R + 1.5) * .9;
      G.put(p, y, l.a, this.G.camera); perch(p, y); this.rushing = true; this.face(this.toPlayer(), dt, 10); this.go('garda', 12);
      if (u > .5 && !l.mid) { l.mid = true; play('whoosh'); play('thud'); stab(done % 2 ? 1 : 4, 1.2); fx.shake(.3); }
      const q = player.pos, along = (q.x - l.from.x) * l.dir.x + (q.z - l.from.z) * l.dir.z; if (!l.hit && along > l.was * l.len - 1 && along < k * l.len + 1 && this.within(l, q.x, q.z, W / 2 - .15) && q.y < 4.5 && u < 1) { l.hit = true; this.duel(player.hurt(16, q.clone().addScaledVector(l.dir, -2), 46)); } l.was = k;
      if (Math.floor(u * 6) !== l.e) { l.e = Math.floor(u * 6); this.echo(.3); } if (u >= 1) done++;
    }
    const from = this.pos.clone(), to = from.clone().setLength(ARENA_R - 9), h = this.air, b = this.beat; this.go('wybicie', 20); // zeskakuje, a waga wraca pod strop
    yield* this.until(b + 1.5, (dt) => { const k = clamp((this.beat - b) / 1.2, 0, 1); G.put(from, 3 + 45 * k * k, this.angle, this.G.camera); this.pos.lerpVectors(from, to, k); this.air = h * (1 - k * k) + Math.sin(k * Math.PI) * 2; this.face(this.toPlayer(), dt, 8); this.go(k > .85 ? 'wbicie' : 'lot', 20); });
    G.hide(); this.air = 0; this.rushing = false; play('thud'); fx.shake(.3); if (this.spent()) return; const c = this.beat; yield* this.until(c + 2.6, (dt) => { if (this.beat > c + .8) this.go('garda', 8); this.face(this.toPlayer(), dt, 4); });
  }

  /** Reflektor l sunie do punktu g; razem ze znacznikiem i snopem światła. */
  hunt(l, g, dt) { const to = this.inside(g.x, g.z, 4).sub(l.at), far = to.length(); if (far > .01) l.at.addScaledVector(to, Math.min(1, 15 * dt / far)); for (const o of [l.e.obj, l.ray.obj]) { o.position.x = l.at.x; o.position.z = l.at.z; } }

  /**
   * Wiązanka: gra sam za wszystkich, jedno po drugim, bez przerwy: pchnięcie, piruet po łuku, nurkowanie w reflektor i bęben.
   * Każdy ruch przychodzi raz na cztery, ale za każdym razem w innej kolejności.
   */
  *wiazanka() {
    const { fx, player } = this.G, n = this.hot ? 10 : 8, DR = 4, OUT = 9, LR = 4, LOCK = 2.3; let T = Math.ceil(this.beat) + 1, was = null, deck = [];
    const land = (to, R, dmg) => { this.air = 0; this.rushing = false; this.pos.copy(to); play('thud'); play('baton'); fx.shake(.4); if (Math.hypot(player.pos.x - to.x, player.pos.z - to.z) < R - .2 && player.pos.y < 3) this.duel(player.hurt(dmg, to, 46)); };
    for (let i = 0; i < n; i++) {
      if (!deck.length) do deck = ['pch', 'luk', 'reflektor', 'beben'].sort(() => Math.random() - .5); while (deck[0] === was);
      const kind = was = deck.shift(), b = this.beat, from = this.pos.clone().setY(0); let woke = 0; T += { pch: 2, luk: 3, reflektor: 4, beben: 3 }[kind]; const aim = this.foresee(T, pick([0, .6, 1, 1])), to = this.inside(aim.x, aim.z, 4); play('draw');
      if (kind === 'pch') {
        const d = to.clone().sub(from); if (d.length() < 2) d.copy(from).negate(); if (d.lengthSq() < .1) d.set(0, 0, 1); const dist = d.length(); d.normalize(); const q = from.dot(d), edge = -q + Math.sqrt(Math.max(0, q * q - from.lengthSq() + (ARENA_R - 2) ** 2)), l = { from, dir: d, len: Math.max(3, Math.min(edge, dist + 6)), a: Math.atan2(d.x, d.z) };
        this.mark(from, { w: 3.6, len: l.len + .6, angle: l.a }, T);
        yield* this.until(T, (dt) => { const k = clamp(1 - (T - this.beat) / .35, 0, 1); this.face(l.a, dt, 24); this.go(k ? 'pchniecie' : 'zamach', k ? 45 : 22); this.rushing = k > 0; this.pos.copy(from).addScaledVector(d, l.len * k * k); if (k && !woke) { woke = 1; this.echo(.4); } });
        this.rushing = false; this.pos.copy(from).addScaledVector(d, l.len); this.strike(l, l.len + .6, 3.6, i, 'pch', false);
      } else if (kind === 'luk') {
        const W = 4.2, D = 1.5, l = this.bow(from, aim, this.prey.vel, 7), end = T + (1 - l.f) * D; l.T = T; this.mark(V(), { w: W, path: l.P, low: true }, end);
        yield* this.until(end, (dt) => this.swirl(l, D, W, i, dt)); this.pos.copy(l.at(1)); this.spin = 0; this.rushing = false; T = Math.ceil(end);
      } else if (kind === 'reflektor') {
        const at = this.inside(this.prey.pos.x + (Math.random() - .5) * 18, this.prey.pos.z + (Math.random() - .5) * 18, 4), l = { at, e: this.mark(at, { r: LR }, T, T - LOCK), ray: beam(this.G, at, LR, 30) }, k1 = pick([0, 1, 1]); this.marksB.push(l.ray); play('jump'); this.echo(.4);
        yield* this.until(T, (dt) => {
          if (this.beat < T - LOCK) this.hunt(l, this.foresee(this.beat + LOCK, k1), dt); else if (!l.set) { l.set = true; l.ray.lock(); play('snap'); }
          const up = clamp(this.beat - b, 0, 1), k = clamp((this.beat - T + .6) / .6, 0, 1); this.rushing = true; this.air = 30 * up * up * (1 - k * k); this.face(this.toPlayer(), dt, 8); if (k > 0) { this.pos.copy(l.at); this.go('wbicie', 40); if (!woke) { woke = 1; play('whoosh'); } } else this.go('lot', 14);
        });
        fx.remove(l.ray); this.go('wbicie', 50); stab(i, 1.2); plunge(this.G, l.at, LR); land(l.at, LR, 14);
      } else {
        this.mark(to, { r: DR }, T); this.mark(to, { r: OUT, inner: DR / OUT, low: true, color: [1.1, .35, 1.5] }, T + 1, T); play('jump');
        yield* this.until(T, (dt) => { const k = clamp((this.beat - b - .3) / (T - b - .3), 0, 1); this.face(this.toPlayer(), dt, 8); this.rushing = k > 0; this.air = 34 * k * (1 - k) * (1 + .35 * k); this.pos.lerpVectors(from, to, k); this.go(k > .8 ? 'werbel' : k > .02 ? 'lot' : 'wybicie', k > .8 ? 40 : 18); if (k > .8 && !woke) { woke = 1; this.echo(.35); } });
        this.go('werbel', 50); drum(this.G, to, DR); play('boom'); stab(i, 1.2); land(to, DR, 14);
        T++; yield* this.until(T, (dt) => this.face(this.toPlayer(), dt, 6)); this.rebound({ at: to }, DR, OUT);
      }
    }
    this.spin = 0; if (this.spent()) return; this.go('garda', 7); const b = this.beat; yield* this.until(b + 2.4, (dt) => this.face(this.toPlayer(), dt, 4));
  }

  /** Orkiestra go zawiodła, więc ucisza ją sam: trzy cięcia, po każdym milknie część składu i gasną światła. Zostaje reflektor, tykanie i on z dwiema batutami. */
  *cadenza() {
    const { fx, hud, orbs, player, world, arena } = this.G; this.clearAttacks(); orbs.clear(); this.stunned = false; this.invuln = true; this.poise = this.hush = this.streak = this.muted = this.dim = 0; this.maxPoise = POISE; this.bag = []; this.beat = 0; this.go('kleka', 14);
    play('stagger'); fx.shake(.8); player.heal(5); yield* this.until(2.2); yield* this.hop(V(0, 0, 0));
    for (let i = 0; i < 3; i++) {
      this.go(['ciecieA', 'bekhendA', 'goraA'][i], 30); yield* this.until(4 + i, (dt) => { this.angle += dt * 4; }); this.go(['ciecieB', 'bekhendB', 'goraB'][i], 45); this.muted = [2, 4, 7][i]; this.dim = (i + 1) / 3;
      const a = this.angle, d = V(Math.sin(a), 0, Math.cos(a)); arc(this.G, this.pos.clone().addScaledVector(d, 1), d, { roll: [1, .95, Math.PI / 2][i], flip: i % 2 ? 1 : -1, r: 5 }); play('baton'); play('sever'); fx.shake(.35); fx.ring(this.pos, [.55, .45, .38], 34, .5); for (const q of this.players) if ((q.n * 7) % 20 < this.muted * 3.4) q.hit = 0;
    }
    arena.phase = 3; world.setMood(.12); yield* this.until(8, (dt) => { if (this.beat > 6.8) this.go('uklon', 6); this.face(this.toPlayer(), dt, 4); }); hud.attack('Akt trzeci: Solo', 2.6, true); play('charge'); let n = 0;
    yield* this.until(15.4, (dt) => { const k = clamp((this.beat - 8) / 7, 0, 1); this.go('piruet', 8); this.spin += dt * (2 + 26 * k * k); this.air = 3.2 * k * k; if (this.beat > 8 + n) { n++; this.echo(.4); fx.ring(this.pos, [.5, .4, .32], 6 + n * 2, .5); } });
    yield* this.until(16, () => { const k = clamp((this.beat - 15.4) / .6, 0, 1); this.spin = 0; this.air = 3.2 * (1 - k * k); this.go('goraB', 40); });
    this.air = 0; play('boom'); play('baton'); fx.shake(1); fx.ring(this.pos, [1.1, .8, .6], 34, .8); drum(this.G, this.pos, 7); for (let i = 0; i < 6; i++) { const l = this.chord(V(0, 0, 0), i / 6 * Math.PI); thrust(this.G, l.from, l.dir, l.len, 1 + i * .3); }
    this.echo(.6); yield* this.until(17); this.invuln = false; this.go('garda');
  }

  /** Walc się urywa. Klęka, wstaje i pod werbel wzywa batalion: od tej chwili muzyka idzie na cztery. */
  *transition(act) {
    if (act === 3) return yield* this.cadenza();
    const { fx, hud, orbs, player, world } = this.G; this.clearAttacks(); orbs.clear(); this.stunned = false; this.invuln = true; this.poise = this.hush = this.streak = 0; this.maxPoise = POISE; this.bag = []; this.beat = 0; this.go('kleka', 14);
    play('stagger'); fx.shake(.8); world.setMood(this.mood); this.G.arena.phase = 2; player.heal(5); let n = 0;
    yield* this.until(2.6); yield* this.hop(V(0, 0, 0)); hud.attack('Akt drugi: Marsz', 2.6, true); this.go('dyrygent', 9); play('charge');
    yield* this.until(8, (dt) => {
      this.face(this.toPlayer(), dt, 6); const k = clamp((this.beat - 3.6) / 3, 0, 1); this.army.clear();
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = clamp(k * 1.8 - (i % 3) * .25, 0, 1); this.army.put('dyrygent', Math.sin(a) * 25, 0, Math.cos(a) * 25, a + Math.PI, r * r * (3 - 2 * r)); } this.army.show();
      if (this.beat > 4 + n) { n++; play('thud'); fx.shake(.25); fx.ring(this.pos, [1.1, .08, .1], 9 + n * 5, .6); for (const q of this.players) q.hit = 1; }
    });
    this.go('goraB', 40); this.army.clear(); play('boom'); play('baton'); fx.shake(1); fx.ring(this.pos, [1.7, .12, .12], 32, .8); drum(this.G, this.pos, 7); this.echo(.6); yield* this.until(9); this.invuln = false; this.go('garda');
  }

  // ---------- przerwy
  *rest() {
    this.mouthTo = 1; this.G.hud.attack('Dyrygent się kłania: atakuj!', 1.6); const b = this.beat; this.go('uklon', 8);
    yield* this.until(b + 4); this.mouthTo = 0; this.go('garda', 9); yield* this.until(b + 4.6);
  }

  *stagger() {
    const { fx, hud, shards } = this.G; this.clearAttacks(); this.stunned = true; this.poise = this.maxPoise; this.streak = 0; this.go('kleka', 16);
    fx.shake(.8); fx.ring(this.pos, [4, 3, 1], 13, .7); fx.light(this.center, 0xffcc55, 500, .6); hud.attack('Wypadł z rytmu! Uderzaj!', 3.2, true); play('stagger'); this.G.hitstop(.16); shards.spawn(3);
    yield* this.wait(3.6, (k) => { this.poise = this.maxPoise * (1 - k); });
    this.stunned = false; this.poise = 0; this.maxPoise *= 1.25; this.toughT = 12; this.hoverTo = 5.2; this.go('garda'); yield* this.until(Math.ceil(this.beat) + 1);
  }

  die() { this.script = null; this.fell = { air: this.air, spin: this.spin, pos: this.pos.clone() }; this.clearAttacks(); this.pos.copy(this.fell.pos); this.air = this.fell.air; this.spin = this.fell.spin; this.stunned = false; this.G.orbs.clear(); this.G.hud.attack(''); this.G.fx.shake(1); play('stagger'); this.go('wisi', 11); }

  // ---------- pętla
  update(dt) { this.tick(dt); this.hush = Math.max(0, this.hush - dt); this.harassT = 1e9; super.update(dt); if (this.hp > 0) this.updateRepeats(); }

  /** Dwie kości zgięte w stawie: ręka albo noga sięga do punktu `to`, staw wychyla się w stronę `pole`. */
  reach(up, low, a, to, l1, l2, pole) {
    const d = to.clone().sub(a), len = clamp(d.length(), .5, (l1 + l2) * .995), u = d.normalize(), q = (len * len + l1 * l1 - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - q * q));
    const side = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), aim = (o, dir) => { // przy ręce uniesionej pionowo obrót byłby przypadkowy, więc kość niesie swój poprzedni skręt
      const w = o.userData, flat = new THREE.Quaternion().setFromUnitVectors(DOWN, dir); if (!w.dir || !this.dt) o.quaternion.copy(flat);
      else { o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(w.dir, dir)).normalize(); o.quaternion.slerp(flat, (1 - Math.exp(-22 * this.dt)) * (1 - THREE.MathUtils.smoothstep(dir.y, .35, .9))); } (w.dir ||= V()).copy(dir); };
    const mid = a.clone().addScaledVector(u, q).addScaledVector(side, h), end = a.clone().addScaledVector(u, len);
    up.position.copy(a); aim(up, mid.clone().sub(a).normalize()); low.position.copy(mid); aim(low, end.clone().sub(mid).normalize()); return end;
  }

  /**
   * Nogi. Na ziemi stopy stoją w miejscu i przestawiają się po kolei, gdy ciało za bardzo się od nich oddali.
   * Przy szybkim doskoku robi długi sus w tę stronę, w którą naprawdę leci, a tułów się za nim pochyla.
   */
  legs(dt, n, root) {
    const a = this.angle + this.spin, sn = Math.sin(a), cs = Math.cos(a), dx = this.pos.x - this.was.x, dz = this.pos.z - this.was.z, far = Math.hypot(dx, dz);
    if (dt) {
      const jump = far > 7; if (jump) { this.move.set(0, 0, 0); for (const f of this.feet) f.free = true; } else this.move.lerp(V(dx / dt, 0, dz / dt), 1 - Math.exp(-26 * dt));
      this.was.copy(this.pos);
    }
    const speed = this.move.length(), side = (this.move.x * cs - this.move.z * sn) / (speed || 1), ahead = (this.move.x * sn + this.move.z * cs) / (speed || 1); // kierunek ruchu widziany z jego strony
    const strike = [POSE.pchniecie, POSE.ciecieB, POSE.bekhendB, POSE.goraB, POSE.piruet, POSE.lot, POSE.zwis, POSE.kleka].includes(this.want), air = root > .05 || this.spin !== 0 || strike && speed > 12 || [POSE.piruet, POSE.lot, POSE.zwis].includes(this.want);
    const q = air || strike ? 0 : clamp((speed - 11) / 9, 0, 1); if (q > 0 && this.bound < .05) this.leadR = Math.abs(side) > .35 ? side < 0 : !this.leadR;
    if (dt) { this.bound += (q - this.bound) * (1 - Math.exp(-18 * dt)); const l = Math.min(1, speed / 24) * (strike ? .25 : 1), e = 1 - Math.exp(-11 * dt); this.lean.x += (ahead * l - this.lean.x) * e; this.lean.z += (side * l - this.lean.z) * e; }
    const out = [];
    this.feet.forEach((f, i) => {
      const g = i ? n.fl : n.fr, lead = (i === 0) === this.leadR ? 1 : -1, goal = V(this.pos.x + (cs * g[0] + sn * g[2]) * S, 0, this.pos.z + (-sn * g[0] + cs * g[2]) * S);
      let y = g[1], toe = g[4];
      if (air || g[1] > 1.6 || this.bound > .25) { // w powietrzu i w susie nogi idą za ciałem
        const k = this.bound, reach = (lead > 0 ? 4.4 : -4.2) * k, w = f.sx * .7 * k; y = lerp(y, lead > 0 ? 1.5 : 2.3, k); toe = lerp(toe, lead > 0 ? -.35 : .9, k);
        const x = lerp(g[0], side * reach + ahead * w, k), z = lerp(g[2], ahead * reach - side * w, k); goal.set(this.pos.x + (cs * x + sn * z) * S, 0, this.pos.z + (-sn * x + cs * z) * S);
        if (f.free || !dt) f.at.copy(goal); else { f.at.x += this.move.x * dt; f.at.z += this.move.z * dt; f.at.lerp(goal, 1 - Math.exp(-24 * dt)); if (f.at.distanceTo(goal) < .1) f.free = true; } f.yaw = a + g[3]; f.t = 1; f.y = y;
      } else {
        if (f.free) { f.free = false; f.t = 1; }
        const other = this.feet[1 - i], off = f.at.distanceTo(goal), turn = Math.abs(wrap(f.yaw - a - g[3]));
        if (f.t >= 1 && (off > .5 + speed * .02 || turn > .55) && (other.t >= .55 || off > 2)) { f.t = 0; f.from.copy(f.at); f.yaw0 = f.yaw; f.dur = clamp(.27 - speed * .012, .13, .27); }
        if (f.t < 1 && dt) { f.t = Math.min(1, f.t + dt / f.dur); const k = f.t * f.t * (3 - 2 * f.t); f.at.lerpVectors(f.from, goal.addScaledVector(this.move, f.dur * .55 * (1 - f.t) + .05), k); f.yaw = f.yaw0 + wrap(a + g[3] - f.yaw0) * k; }
        const up = Math.sin(Math.PI * f.t); if (dt) f.y += (g[1] - f.y) * (1 - Math.exp(-20 * dt)); y = f.y + up * (.9 + speed * .07); toe = g[4] + up * .45 * (f.t < .5 ? 1 : -.6);
      }
      const lx = f.at.x - this.pos.x, lz = f.at.z - this.pos.z; out.push([(lx * cs - lz * sn) / S, y, (lx * sn + lz * cs) / S, wrap(f.yaw - a), toe]);
    });
    return out;
  }

  animate(dt) {
    this.dt = dt; const beat3 = this.beat, t = this.G.time, n = this.now, w = this.want, ease = (k) => 1 - Math.exp(-k * dt), { J } = this, duel = this.G.ult?.active && this.G.ult.duel, ult = this.G.ult?.active && !duel;
    this.hover += (this.hoverTo - this.hover) * ease(this.hoverTo < 4 ? 14 : 4); this.mouth += (this.mouthTo - this.mouth) * ease(9);
    this.house += ((this.phase === 3 ? this.last === 'transition' ? this.dim : 1 : 0) - this.house) * ease(5); J.batonL.visible = this.phase === 3 && !this.disarmed && (this.last !== 'transition' || beat3 > 8);
    this.flash = Math.max(0, this.flash - dt * 4); this.recoil = Math.max(0, this.recoil - dt * 3.5); this.cueT = Math.max(0, this.cueT - dt);
    if (duel) this.go(this.G.ult.bossPose, this.G.ult.bossSnap); else if (ult) this.want = this.hover > 7 ? POSE.zwis : POSE.kleka; else if (w === POSE.zwis) this.go(this.stunned ? 'kleka' : 'garda');
    const om = this.snap * 1.75, ex = Math.exp(-om * dt); // pozy rozpędzają się i hamują jak na sprężynie, zamiast ruszać z miejsca pełną prędkością
    for (const q of KEYS) for (let i = 0; i < n[q].length; i++) { const to = this.want[q][i], x = n[q][i] - to, v = this.rate[q], m = (v[i] + om * x) * dt; v[i] = (v[i] - om * m) * ex; n[q][i] = to + (x + m) * ex; }

    // gdy dyryguje, ręce kreślą takt (na trzy, a w marszu na dwa); w gardzie lekko sprężynuje
    const beat = this.beat, f = beat % 1, hop = Math.sin(f * Math.PI), leads = this.want === POSE.dyrygent, hr = V(...n.hr), hl = V(...n.hl), b = V(...n.b);
    this.wave ||= V(); this.flick ||= V(); const wave = V(), flick = V(); if (leads) { const at = this.meter === 4 ? [[0, -4.6, 1], [0, 2.4, -.4]] : [[0, -4.6, 1], [-3.2, -.6, 0], [0, 2.2, -.4]], N = at.length, i = Math.floor(((beat % N) + N) % N), p = at[(i + N - 1) % N], q = at[i], e = 1 - (1 - f) ** 3; wave.set(lerp(p[0], q[0], e), lerp(p[1], q[1], e), lerp(p[2], q[2], e)); flick.set(Math.sin(beat * Math.PI * 2 / 3) * .5, hop * .6, 0); }
    const glide = dt ? ease(this.calm || 30) : 1; this.wave.lerp(wave, glide); this.flick.lerp(flick, glide); for (const [h, s] of [[hr, 1], [hl, -1]]) { h.x += this.wave.x * s; h.y += this.wave.y; h.z += this.wave.z; } b.add(this.flick); // wchodzi w dyrygowanie i z niego wychodzi płynnie
    const lift = Math.max(0, this.hover - 5.2), [fr, fl] = this.legs(dt, n, this.air + lift), B = this.bound, L = this.lean, step = this.feet.reduce((s, f) => s + Math.sin(Math.PI * Math.min(1, f.t)), 0);
    const guard = this.want === POSE.garda && !this.stunned, py = n.p[1] - (guard ? .45 * (1 - hop) : 0) - this.recoil * .8 - step * .28 - B * .9;

    const root = this.air + lift + B * .55, high = py * S + 1.1;
    this.center.set(this.pos.x, root + high, this.pos.z); this.mesh.position.copy(this.center); this.rig.position.y = -high;
    this.mesh.rotation.set(this.tilt.x, this.angle + this.spin, this.tilt.z + (this.stunned ? Math.sin(t * 5) * .03 : 0));
    const P = V(n.p[0], py, n.p[2]), T = J.torso; T.position.copy(P); T.rotation.set(n.r[1] - this.recoil * .35 + L.x * .38, n.r[0] + L.z * .3, n.r[2] - L.z * .38 + (guard ? Math.sin(beat * Math.PI) * .04 : 0)); T.scale.setScalar(1);
    J.head.rotation.set(n.h[0], n.h[1], n.h[2] + (this.stunned ? Math.sin(t * 7) * .12 : this.phase === 3 ? Math.sin(Math.floor(beat * 2) * 2.4) * .16 * (1 - (beat * 2) % 1 * .5) : 0)); T.updateMatrix(); // w solo głowa szarpie się co pół uderzenia
    // wahadło: oko dochodzi do końca dokładnie na uderzenie
    J.pend.rotation.z = this.stunned || this.due ? Math.sin(t * 17) * .3 : Math.cos(beat * Math.PI) * .52;

    if (ult) for (const [h, hand] of [[hr, this.hands[0]], [hl, this.hands[1]]]) if (hand.over && (hand.over.size ?? 1) > 1) { this.mesh.updateMatrixWorld(); const q = this.rig.worldToLocal(V(hand.over.x, hand.over.y, hand.over.z)); h.copy(q); if (h === hr) b.copy(q).sub(P); } // w super ataku oddaje cios
    const sh = (x) => V(x, 4.75, .05).applyMatrix4(T.matrix), hy = n.r[0] * .6, hip = (x) => V(P.x + Math.cos(hy) * x, P.y - .1, P.z - Math.sin(hy) * x), back = V(0, -.6, -1);
    const wr = this.reach(J.uarmR, J.farmR, sh(-1.9), hr, UARM, FARM, V(-.7, -.5, -.6)), wl = this.reach(J.uarmL, J.farmL, sh(1.9), hl, UARM, FARM, V(.7, -.5, -.6));
    J.handR.position.copy(wr); J.handR.quaternion.copy(J.farmR.quaternion); J.handL.position.copy(wl); J.handL.quaternion.copy(J.farmL.quaternion);
    for (const s of ['R', 'L']) { const d = V(0, -1, 0).applyQuaternion(J[`uarm${s}`].quaternion).applyQuaternion(T.quaternion.clone().invert()); J[`epo${s}`].quaternion.setFromUnitVectors(DOWN, d).slerp(LEVEL, .62); } // naramiennik unosi się trochę razem z ręką
    J.klucz.rotation.z = -beat * .8;
    J.baton.position.copy(V(0, -.75, 0).applyQuaternion(J.farmR.quaternion).add(wr)); J.baton.quaternion.setFromUnitVectors(FRONT, b.normalize());
    if (J.batonL.visible) { J.batonL.position.copy(V(0, -.75, 0).applyQuaternion(J.farmL.quaternion).add(wl)); J.batonL.quaternion.setFromUnitVectors(FRONT, V(-b.x * .7 + .25, b.y * .6 + .3, Math.abs(b.z) + .2).normalize()); }
    for (const [s, x, g] of [['R', -.5, fr], ['L', .5, fl]]) { const e = this.reach(J[`thigh${s}`], J[`shin${s}`], hip(x), V(g[0], g[1], g[2]), THIGH, SHIN, V(x * .5 + Math.sin(g[3]) * .6, .1, 1)); J[`foot${s}`].position.copy(e); J[`foot${s}`].rotation.set(g[4], g[3], 0, 'YXZ'); }

    this.eyeMat.color.setRGB(...(this.stunned ? [.6, .2, .1] : [3.4 + (1 - f) * 2.6 + this.flash * 3, 1 + (1 - f) * .7, .25]));
    for (const m of this.rocks) m.emissive.setRGB(this.flash * .3 + this.house * .035, this.flash * .1, this.flash * .08 + this.house * .012);
    for (const q of this.echoes) if (q.t > 0) { q.t -= dt; q.m.opacity = .55 * Math.max(0, q.t / q.life); if (q.t <= 0) q.e.visible = false; }
    this.mesh.updateMatrixWorld(); this.trail.update(J.baton.localToWorld(V(0, 0, 2)), J.baton.localToWorld(V(0, 0, 7.4)), dt, t);
    this.halo.update(dt, beat, t, { want: this.hp > 0 ? this.stunned ? .5 : 1 : 0, red: this.phase === 3 ? 1 : 0, shake: this.stunned || this.due ? 1 : 0, camera: this.G.camera }); this.band(dt, t, beat);
  }

  band(dt, t, beat) {
    const all = this.hush > 0 || this.phase === 3 && this.last !== 'transition', muted = (i) => this.awake != null ? (i * 7) % 20 >= this.awake : all || (i * 7) % 20 < (this.muted || 0) * 3.4; // w pojedynku milkną po kolei
    this.orchestra.update(dt, t, beat, this.section, muted, this.G.player.pos, this.G.camera.position);
  }
}
