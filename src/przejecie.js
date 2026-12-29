import * as THREE from 'three';
import { play } from './audio.js?v=87786119';
import { Ultimate } from './ultimate.js?v=87786119';
import { gash } from './demon.js?v=87786119';
import { wstep, kadr, poWstepie } from './wstep.js?v=87786119';
import { string } from './batuta.js?v=87786119';
import { poglos } from './fale.js?v=87786119';
import { toon } from './toon.js?v=87786119';
import { Threads } from './rece.js?v=87786119';

const $ = (id) => document.getElementById(id);
const BLOOD = [3.6, .3, .22], GOLD = [3.2, 2.1, .7], PAPER = [.94, .85, .68], BONE = [.95, .9, .8];
const MAX_MISS = 3, CUT_DMG = 70, WEAK_DMG = 35, LAST_DMG = 230, WEAK_LAST = 120, HIT_DMG = 6, BREAK_DMG = 12;
const OK_FROM = .42, GOLD_FROM = .7, ON = .85;   // od kiedy klik się liczy, od kiedy jest idealny i kiedy pierścień się zamyka
const STAND = 13, LIFT = .55;                     // jak daleko od środka stoi pulpit i jak wysoko na nim stoi mag
const KONTRA = 5;                                 // szóste uderzenie: Dyrygent próbuje odebrać batutę
const PERIOD = [.82, .82, .82, .7, .7, .7], HOLD = 1.6, AFTER = 1.3;
const SECTION = ['cello', 'organy', 'beben', 'chor', 'cello', 'kontra', 'tutti'];
const NAME = { cello: 'Smyczki', organy: 'Organy', beben: 'Kotły', chor: 'Chór', kontra: 'Kontra!', tutti: 'Tutti' };
// figura dyrygencka na ekranie: punkty w ułamkach płótna. Z lewej takt na trzy, z prawej na cztery, siódmy na samej górze.
const FIG = [[.2, .82], [.06, .56], [.36, .56], [.7, .82], [.56, .58], [.9, .58], [.7, .16]], START = [.2, .2];
const V = (...a) => new THREE.Vector3(...a), { clamp, smoothstep } = THREE.MathUtils, ease = (k) => 1 - (1 - k) ** 3;
const bez = (a, c, b, s) => [(1 - s) ** 2 * a[0] + 2 * (1 - s) * s * c[0] + s * s * b[0], (1 - s) ** 2 * a[1] + 2 * (1 - s) * s * c[1] + s * s * b[1]];
/** Łuk ręki od punktu do punktu: odbija się w górę jak prawdziwa batuta. */
const bend = (a, b) => a === START ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [(a[0] + b[0]) / 2, Math.max(.02, Math.min(a[1], b[1]) - .28)]; // pierwsze opadnięcie ręki jest proste

/**
 * Siedem Kaźni przeciw Dyrygentowi: przejęcie orkiestry. Mag wyrywa mu batutę, staje za pulpitem i sam dyryguje.
 * Na ekranie biegnie figura dyrygencka; każde trafione uderzenie każe innej sekcji zagrać w Dyrygenta, a muzyka dokłada ten instrument.
 * Szóste to jego kontra (odbić), siódme to fermata: przytrzymać i puścić na akord całej orkiestry.
 * Ocena kliknięć i obrażenia są takie same jak w wersji na Malgora.
 */
export class Takeover extends Ultimate {
  get duel() { return true; }   // pozy Dyrygenta prowadzi super atak
  get podium() { return true; } // muzyka gra wersję z pulpitu

  constructor(G, parts) {
    super(G, parts);
    const wood = toon({ color: 0x5a262a }), gold = toon({ color: 0xc08a2c }), dark = toon({ color: 0x2c2140 }), g = this.stage = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, LIFT, 24), wood); base.position.y = LIFT / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.52, .07, 6, 32).rotateX(Math.PI / 2), gold); rim.position.y = LIFT;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1.25, 8), dark); pole.position.set(0, LIFT + .62, -1.05);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.05, .62, .05), wood); desk.position.set(0, LIFT + 1.3, -1.12); desk.rotation.x = -.55;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.1, .06, .1), gold); edge.position.set(0, LIFT + 1.04, -.98); edge.rotation.x = -.55;
    g.add(base, rim, pole, desk, edge); g.visible = false; G.scene.add(g);
    this.loose = new THREE.Mesh(new THREE.CylinderGeometry(.03, .05, 2.4, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(...GOLD) })); this.loose.visible = false; G.scene.add(this.loose); // wyrwana batuta w locie
    const m = (this.sznury = new Threads(G.scene, 6)).mesh.material; m.fragmentShader = m.fragmentShader.replace('vec3(.5, .42, .4)', 'vec3(1.4, .74, .10)').replace('vec3(1.5, .12, .08)', 'vec3(3.4, 2.5, 1.1)'); this.sznury.u.uMax.value = .0056; this.sznury.mesh.visible = false; this.grab = 0; // nici Dyrygenta, które teraz trzyma mag
    this.fig = $('figura').getContext('2d');
  }

  go(mode) {
    this.mode = mode; this.t = 0; this.red = false; if (mode === 'cut') this.wstep = 1.1; else poWstepie(this);
    const { player, boss, fx } = this.G, title = $('cine-title');
    $('combo').hidden = mode !== 'combo' && mode !== 'last';
    title.textContent = { cut: 'Siedem Kaźni', broken: 'Wypadłeś z rytmu!' }[mode] || ''; title.className = mode;
    this.from = player.pos.clone();
    if (mode === 'cut') this.setup();
    const D = boss.taniec; if (D?.on) { if (mode === 'launch') D.wyrwij(); else if (mode === 'last') D.trzymany(HOLD); else if (mode === 'broken') D.zerwij(); }
    if (mode === 'launch') { this.bossPose = 'dyrygent'; this.bossSnap = 14; this.hand = boss.J.baton.getWorldPosition(V()); }
    if (mode === 'combo') { this.n = 0; this.beatStart(); }
    if (mode === 'last') { this.beatStart(); this.holding = false; play('charge'); }
    if (mode === 'slam') this.open();
    if (mode === 'broken') this.breakOut();
  }

  /** Pulpit po stronie maga, a przed nim Dyrygent, za nim chór i organy. */
  setup() {
    const { player, boss, fx } = this.G, s = this.s = player.pos.z >= 0 ? 1 : -1;
    this.fwd = V(0, 0, -s); this.right = V(s, 0, 0); this.stand = V(0, 0, STAND * s); this.home = this.stand.clone();
    player.pos.set(0, 0, (STAND + 3.2) * s); player.grounded = true; this.prev.copy(player.pos); this.faceTo(this.fwd);
    Object.assign(boss, { air: 0, spin: 0, rushing: false, hover: 5.2, hoverTo: 5.2, section: null, awake: 0, muted: 0, hush: 0 }); boss.pos.set(0, 0, 0); boss.angle = s > 0 ? 0 : Math.PI;
    this.claws = this.direct ? [] : [KONTRA]; this.judged = 0; this.layers = []; this.gold = []; this.marks = []; this.shove = this.lunge = this.kick = this.flinchT = 0; this.power = 0; this.hold = 0;
    this.stage.position.copy(this.stand).setY(-LIFT - .1); this.stage.rotation.y = s > 0 ? 0 : Math.PI; this.stage.visible = true;
    this.bossPose = 'dyrygent'; this.bossSnap = 12; wstep(this);
    $('combo').classList.add('figura'); $('combo-stars').innerHTML = '<i></i>'.repeat(7);
    // kotły i smyczki siedzą po bokach; ta strona jest przed magiem
    this.front = boss.players.filter((p) => p.m.position.z * s < 0);
    this.cellos = this.front.filter((p) => p.kind === 'cello'); this.drums = this.front.filter((p) => p.kind === 'beben'); this.choir = this.front.filter((p) => p.kind === 'chor');
    this.organ = V(0, 9, -51 * s);
  }

  beatStart() {
    this.beat = 0; this.used = false; this.beats = (this.beats || 0) + 1; this.period = this.mode === 'last' ? HOLD : PERIOD[this.n];
    this.red = this.mode === 'combo' && this.claws.includes(this.n); this.G.boss.section = null; if (this.mode === 'combo') this.G.boss.taniec?.prowadz(this.n, this.period, this.red);
    $('combo-hint').textContent = this.red ? 'Kontra! Odbij: prawy przycisk' : this.mode === 'last' ? 'Fermata: przytrzymaj i puść na akord' : 'Uderz, gdy pierścień się zamknie';
    $('combo').classList.toggle('red', this.red);
  }

  update(dt) {
    const { player, boss, input, fx } = this.G, pos = player.pos; this.step = dt; this.t += dt; const t = this.t;
    player.castT = .3; player.iframes = 1; if (this.flashT > 0 && (this.flashT -= dt) <= 0) $('impact').hidden = true;
    const grown = { cut: 0, launch: Math.min(1, t / .5), combo: 1, last: 1, slam: Math.max(0, 1 - t / AFTER), broken: Math.max(0, 1 - t / .4) }[this.mode];
    const tuck = this.mode === 'combo' || this.mode === 'last' || this.mode === 'launch' && this.t > .3; // przy pulpicie skrzydła złożone, żeby nie zasłaniały Dyrygenta
    this.demon.fly(dt, grown, tuck ? { open: .12, back: .75, amp: .04, rate: .8, lift: .1 } : this.mode === 'slam' ? { open: 1.1, back: -.35, amp: 0, lift: .25 } : { open: .9, back: .25, amp: .2, rate: 1.1, lift: .3 });
    this.shove *= Math.exp(-3 * dt); this.kick *= Math.exp(-6 * dt); this.flinchT -= dt; player.pose = null;
    let hand = null;

    if (this.mode === 'cut') { if (boss.taniec?.on) boss.taniec.trwa = 'takt'; player.grounded = true; boss.beat = t * 2; this.rise(t / 1.1 * .4); wstep(this, dt); if (t > 1.1) this.go('launch'); }
    else if (this.mode === 'launch') hand = this.snatch(t, dt);
    else if (this.mode === 'combo' || this.mode === 'last') hand = this.conduct(dt, input);
    else if (this.mode === 'slam') { this.onStage(); hand = [.7, .05 + t * .5]; if (t > .2) this.bossPose = boss.stunned || boss.hp <= 0 ? 'kleka' : 'garda'; if (t > AFTER) { this.end(); return; } }
    else if (this.mode === 'broken') {
      const k = Math.min(1, t / .6), out = this.stand.clone().addScaledVector(this.fwd, -6); pos.lerpVectors(this.from, out, ease(k)).setY(LIFT + Math.sin(k * Math.PI) * 2.5 - LIFT * k);
      player.pose = k < 1 ? { x: 1.1, z: k * 5, arm: 1.6 } : null; player.grounded = k >= 1; this.home = out; this.bossPose = 'pchniecie'; this.bossSnap = 30; if (t > 1.2) { this.end(); return; }
    }
    if (hand) player.pose = { x: -.12 - this.kick * .25, z: 0, arm: .45 + (1 - hand[1]) * 1.9 + this.kick * .6, twist: (hand[0] - .5) * 1.5 };
    if (this.mode !== 'broken' && this.mode !== 'cut' && this.mode !== 'launch') boss.pos.set(0, 0, 0).addScaledVector(this.fwd, this.shove * 2.4 - this.lunge * (STAND - 3));
    if (this.mode !== 'broken') { const d = pos.clone().sub(boss.pos).setY(0); if (d.lengthSq() > 1) boss.angle = Math.atan2(d.x, d.z); }
    player.center.copy(pos); player.center.y += 1;
    player.vel.set(0, 0, 0); this.prev.copy(pos);
    this.drawLines(); this.drawFigure(hand); this.pulls(dt, t);
  }
  /** Złote nici od batuty w dłoni maga do nadgarstków, barków i korony Dyrygenta: napinają się, gdy ręka biegnie do punktu, a na uderzenie przebiega po nich błysk. */
  pulls(dt, t) {
    const { boss, player, time, camera } = this.G, S = this.sznury, on = !!boss.taniec?.on && (this.mode === 'launch' && t > .8 || this.mode === 'combo' || this.mode === 'last' || this.mode === 'slam' && t < .5); S.mesh.visible = on; if (!on) { this.grab = 0; return; }
    this.grab = Math.min(1, this.grab + dt / .22); const a = player.staffTip(), b = V(), last = this.mode === 'last', free = this.mode === 'slam' ? Math.min(1, t / .5) : 0, ten = last ? .75 + .25 * this.hold : this.flinchT > 0 ? .25 : this.mode === 'combo' ? .35 + .65 * smoothstep(this.beat, .2, ON) : .8; this.tense = (this.tense ?? .5) + (ten - (this.tense ?? .5)) * (1 - Math.exp(-16 * dt)); this.zip = this.kick > .97 ? 0 : (this.zip ?? 9) + dt;
    [['head', 0, 2.1, 0], ['farmR', 0, -2.8, 0], ['farmL', 0, -2.8, 0], ['epoR', 0, .7, 0], ['epoL', 0, .7, 0]].forEach(([part, x, y, z], i) => { boss.J[part].localToWorld(b.set(x, y, z)); const d = a.distanceTo(b), to = a.clone().lerp(b, ease(this.grab)); if (free) to.y -= free * free * 6; S.set(i, a, to, { sag: d * (.22 * (1 - this.tense) ** 1.3 + free * .35), buzz: .05 * this.tense + (last ? .10 * this.hold : 0) + .5 * this.kick, w: ([.052, .062, .062, .040, .040][i] + .025 * this.kick) * (1 - free), pale: 1, lit: 1 + this.tense * .35 + .15 * this.kick, flashAt: this.zip / .14, flash: this.zip < .22 ? 1 : 0 }); }); S.hide(5); S.flush(time, camera);
  }

  /** Pulpit wyrasta z desek. */
  rise(k) { this.stage.position.y = (-LIFT - .1) * (1 - ease(clamp(k, 0, 1))); }
  onStage() { const p = this.G.player; p.pos.copy(this.stand).setY(LIFT); p.grounded = true; this.faceTo(this.fwd); }

  /** Złota nić z kostura łapie jego batutę, wyrywa mu ją z ręki, a mag wskakuje na pulpit. */
  snatch(t, dt) {
    const { player, boss, fx } = this.G; this.rise(.4 + t / .6);
    if (t < .3) { boss.beat = 2.2 + t * 2; player.pose = { x: -.2, z: 0, arm: 1.2 + t * 2, twist: -.3 }; }
    if (this.t - dt < .12 && t >= .12) { string(this.G, player.staffTip(), this.hand, .45); play('chain'); play('whoosh'); }
    if (this.t - dt < .32 && t >= .32) { boss.J.baton.visible = false; this.loose.visible = true; this.bossPose = 'slizg'; this.bossSnap = 40; boss.recoil = 1; boss.flash = .6; play('snap'); play('draw'); fx.burst(this.hand, { n: 30, color: GOLD, speed: 6, size: .2, life: .5 }); fx.shake(.35); }
    if (t > .32 && t < .8) { // batuta leci łukiem do maga
      const k = (t - .32) / .48, to = player.staffTip(), p = this.hand.clone().lerp(to, ease(k)); p.y += Math.sin(k * Math.PI) * 3; this.loose.position.copy(p); this.loose.rotation.set(k * 14, k * 9, 0);
    }
    if (this.t - dt < .8 && t >= .8) { this.loose.visible = false; play('baton'); play('ready'); fx.sphere(player.staffTip(), GOLD, 1.4, .25); fx.burst(player.staffTip(), { n: 40, color: GOLD, speed: 5, size: .18, life: .6 }); this.bossPose = 'garda'; boss.awake = 20; } // orkiestra podnosi głowy: teraz słucha maga
    // skok na pulpit
    const k = smoothstep(t, .3, .78), p = player.pos; p.lerpVectors(this.from, this.stand, k).setY(LIFT * k + Math.sin(k * Math.PI) * 1.4); player.grounded = k >= 1; this.faceTo(this.fwd);
    if (t > 1.05) this.go('combo');
    return t > .78 ? [.5, .25] : null;
  }

  /** Jedno uderzenie figury: ręka biegnie do punktu, pierścień się zamyka, klik każe sekcji zagrać. */
  conduct(dt, input) {
    const { boss } = this.G, last = this.mode === 'last'; this.onStage();
    this.beat += dt / this.period; const b = this.beat;
    const a = this.n ? FIG[this.n - 1] : START, to = FIG[this.n], s = ease(clamp(b / ON, 0, 1)), hand = b < ON ? bez(a, bend(a, to), to, s) : [to[0], to[1] + Math.min(.06, (b - ON) * .3)];
    boss.beat = this.n + Math.min(1, b);

    // jego odpowiedź: przy kontrze bierze zamach i rzuca się na pulpit
    if (this.red && !this.used) { this.bossPose = b < .55 ? 'zamach' : 'pchniecie'; this.bossSnap = b < .55 ? 14 : 30; this.lunge = smoothstep(b, .55, ON) * .8; if (b > .55 && (this.frame = !this.frame)) boss.echo(.25); }
    else if (this.flinchT > 0) { /* zostaje poza z ciosu */ }
    else if (last) { this.bossPose = 'kleka'; this.bossSnap = 6; boss.tilt.set(Math.sin(this.G.time * 31) * .03 * b, 0, 0); }
    else { this.bossPose = 'dyrygent'; this.bossSnap = 10; } // próbuje dalej prowadzić, ale orkiestra już go nie słucha
    if (!this.red || this.used) this.lunge *= Math.exp(-6 * dt);

    if (last) {
      // fermata: liczy się chwila puszczenia
      const down = input.fire || input.down('Space'); if (!this.used && (input.pressed('Mouse0', 'Space') || down && b < OK_FROM)) this.holding = true;
      this.hold = this.holding ? Math.min(1, this.hold + dt * 1.2) : this.hold * Math.exp(-4 * dt);
      if (boss.taniec?.on) boss.taniec.sila = .25 + .75 * this.hold; for (const p of this.front) p.hit = Math.max(p.hit, this.hold * .35); // wszyscy czekają z uniesionymi rękami
      if (!this.used && (this.holding && !down || b >= 1)) { const q = !this.holding || b < OK_FROM || b >= 1 ? 0 : b >= GOLD_FROM ? 2 : 1; this.used = true; this.power = q; this.mark(6, q); this.judged++; this.lastQ = q; this.lastSec = 'tutti'; return this.go('slam'); }
      return [to[0], to[1] - this.hold * .1];
    }
    const q = this.used ? null : this.judge(input);
    if (q !== null) this.strike(q);
    if (b >= 1) {
      this.n++; if (this.miss >= MAX_MISS) { this.go('broken'); return hand; }
      if (this.n === 6) this.go('last'); else this.beatStart();
    }
    return hand;
  }

  /** Klik: sekcja gra w niego. Pudło to fałszywa nuta, a pudło przy kontrze to jego batuta na twarzy maga. */
  strike(q) {
    const { fx, player, boss, hud } = this.G, sec = SECTION[this.n], c = boss.center.clone(); boss.taniec?.oberwij(sec, this.n, q);
    this.used = true; this.mark(this.n, q); this.judged++; this.lastQ = q; this.lastSec = sec; this.kick = 1; this.marks[this.n] = q;
    if (!q) {
      this.miss++; play('deny'); boss.section = null;
      if (this.red) { player.hp = Math.max(1, player.hp - HIT_DMG); hud.hurt(); play('hurt'); play('baton'); fx.shake(.6); fx.burst(player.center, { n: 40, color: BLOOD, speed: 12 }); this.lunge = .9; this.bossPose = 'pchniecie'; this.flinchT = .3; }
      return;
    }
    const great = q === 2; if (great) this.golds++; this.dmg += great ? CUT_DMG : WEAK_DMG; if (sec !== 'kontra' && !this.layers.includes(sec)) this.layers.push(sec);
    boss.flash = great ? .7 : .4; boss.recoil = 1; this.flinchT = .32;
    if (great) this.G.hitstop(.06);
    const hit = (list) => { for (const p of list) p.hit = 1; };
    if (sec === 'cello') { // smyczki tną jak ostrza: struny od grajków do niego i rany na krzyż
      boss.section = 'cello'; hit(this.cellos); this.bossPose = 'ciecieB'; this.bossSnap = 40;
      for (const p of this.cellos) string(this.G, p.m.position.clone().setY(1.25), c.clone(), .35);
      for (let i = -1; i <= 1; i++) this.wound(c, this.n === 0 ? .55 : -.55, i * 1.1, great);
      play('carve'); play('snap'); fx.burst(c, { n: great ? 70 : 35, color: BLOOD, speed: 16, size: .4, life: .6, gravity: 12 });
    } else if (sec === 'organy') { // organy: fala powietrza z piszczałek odrzuca go do tyłu
      this.shove = great ? 1 : .6; this.bossPose = 'slizg'; this.bossSnap = 40;
      for (let i = 0; i < 3; i++) poglos(this.G, boss.pos, GOLD, 9 + i * 4, .35 + i * .12, .2 + i * 1.2);
      fx.sphere(c, PAPER.map((v) => v * 1.4), 5.5, .3); fx.burst(c, { n: 60, color: PAPER, speed: 14, size: .4, life: .9, drag: 2, up: 3 }); fx.light(this.organ, 0xffc070, 300, .4);
      play('boom'); play('whoosh');
    } else if (sec === 'beben') { // kotły wbijają go w deski
      boss.section = 'beben'; hit(this.drums); this.bossPose = 'kleka'; this.bossSnap = 45;
      poglos(this.G, boss.pos, GOLD, 6, .45); poglos(this.G, boss.pos, GOLD, 11, .6); fx.burst(boss.pos.clone().setY(.3), { n: 50, color: BONE, speed: 10, up: 6, size: .3, life: .6, gravity: 18 }); fx.shake(great ? .6 : .35);
      play('thud'); play('crack');
    } else if (sec === 'chor') { // chór krzyczy mu w twarz
      boss.section = 'chor'; hit(this.choir); this.bossPose = 'slizg'; this.bossSnap = 30; this.shove = .45;
      fx.sphere(c, [1.6, .3, .25], 4.5, .3); for (let i = 0; i < 3; i++) poglos(this.G, boss.pos, GOLD, 6 + i * 3, .3 + i * .1, 1 + i * 1.5);
      fx.burst(c, { n: 50, color: BLOOD, speed: 12, size: .4, life: .6 }); play('steal'); play('boom');
    } else { // kontra odbita: jego batuta odskakuje, a kotły dobijają
      hit(this.drums); this.lunge = 0; this.shove = 1.2; this.bossPose = 'kleka'; this.bossSnap = 45;
      const mid = player.center.clone().lerp(c, .35); fx.sphere(mid, [1.2, 1, .7], 2.4, .2); fx.burst(mid, { n: 40, color: GOLD, speed: 10, size: .25, life: .5 });
      poglos(this.G, boss.pos, GOLD, 7, .5); play('parry'); play('thud'); fx.shake(.5);
    }
    fx.light(c, 0xff6040, great ? 180 : 100, .3); play('star', this.n);
  }

  /** Rana na krzyż przez niego; zostaje cienka i czeka na akord. */
  wound(c, tilt, off, great) {
    const u = this.right.clone().setY(tilt).normalize(), side = V(0, 1, 0).cross(u).normalize().multiplyScalar(.01), o = c.clone().addScaledVector(V(0, 1, 0), off).add(side).addScaledVector(this.fwd, -.6);
    const m = gash(o.clone().addScaledVector(u, -3.4), o.clone().addScaledVector(u, 3.4), great ? .95 : .7, BLOOD); m.userData.born = this.G.time; this.gashes.push(m); this.sky.push(m); this.G.scene.add(m);
  }

  /** Akord całej orkiestry: wszystkie rany otwierają się naraz. */
  open() {
    const { fx, boss, player } = this.G; this.zwolnij = () => boss.taniec?.akord(this.power, boss.stunned || boss.due || boss.last === 'stagger' || boss.hp <= 0); const great = this.power === 2, c = boss.center.clone(); this.onStage(); boss.section = null;
    for (const g of this.gashes) fx.mesh(g, .5, (k, dt, o) => { o.material.uniforms.uW.value = k < .2 ? 1 + k * 8 : 2.6 * (1 - k); o.userData.face(this.G.camera); });
    this.gashes.length = this.sky.length = 0;
    if (this.power) {
      boss.awake = 20; for (const p of boss.players) p.hit = 1; this.bossPose = 'kleka'; this.bossSnap = 50; this.shove = 1.3;
      this.flash(.14); fx.shake(1); play('impact'); play('boom'); play('carve'); this.G.hitstop(.14);
      poglos(this.G, boss.pos, GOLD, 9, .5); poglos(this.G, boss.pos, GOLD, 20, .8); fx.sphere(c, BLOOD.map((v) => v * .3), 7, .35);
      for (const p of this.cellos) string(this.G, p.m.position.clone().setY(1.25), c.clone(), .5);
      fx.burst(c, { n: great ? 260 : 150, color: BLOOD, speed: 26, size: .55, life: 1.1, drag: 1, up: 5 }); fx.burst(c, { n: 90, color: PAPER, speed: 14, size: .5, life: 1.6, drag: 1.5, gravity: 5, up: 6 }); fx.light(c, 0xffb050, 420, .6);
    } else { play('deny'); boss.awake = 0; }
    const phase = boss.phase; this.deal(this.dmg + (great ? LAST_DMG : this.power ? WEAK_LAST : 0), this.miss < 2 && this.power > 0);
    if (this.dmg && boss.phase === phase) boss.hush = Math.max(boss.hush, 8); // po takim koncercie orkiestra potrzebuje chwili
    this.zwolnij(); this.demon.molt(10); player.vel.set(0, 0, 0);
  }

  breakOut() {
    const { fx, player, boss, hud } = this.G; this.clearSky(); play('baton'); play('hurt'); fx.shake(1); fx.burst(player.center, { n: 90, color: BLOOD, speed: 16 });
    boss.awake = 0; boss.section = null; this.lunge = 0; player.hp = Math.max(1, player.hp - BREAK_DMG); hud.hurt(); this.deal(this.dmg, false); boss.recoil = 0;
  }

  end() {
    const was = this.mode; super.end(); this.G.boss?.taniec?.wolny?.(); if (this.sznury) this.sznury.mesh.visible = false; this.demon.wipe(); const { boss, player } = this.G;
    if (this.stage) this.stage.visible = this.loose.visible = false; // konstruktor Ultimate woła end(), zanim powstanie pulpit
    $('combo').classList.remove('figura', 'red'); this.lunge = this.shove = 0;
    if (boss.J) boss.J.baton.visible = true; if (boss.players) Object.assign(boss, { awake: null, section: null, muted: 0 }); boss.tilt?.set(0, 0, 0);
    if (!was) return;
    player.pos.y = 0; boss.go?.(boss.stunned || boss.hp <= 0 ? 'kleka' : 'garda'); player.pose = null;
  }

  camera(cam) {
    if (this.mode === 'cut') { kadr(this, cam, 'dyrygent'); return; }
    const { player, boss, time, fx } = this.G, { look, fwd, right } = this, t = this.t, S = this.stand, pos = cam.position; let fov = 58, roll = 0;
    if (this.mode === 'launch') { const k = ease(Math.min(1, t / 1)); pos.copy(S).addScaledVector(fwd, -10 + k * 3).addScaledVector(right, 6 - k * 4.4).setY(2.6 + k * 1.6); look.copy(boss.center).lerp(player.center, .45 - k * .3); fov = 56; }
    else if (this.mode === 'combo' || this.mode === 'last') {
      const k = this.mode === 'last' ? smoothstep(this.beat, 0, 1) : 0, side = this.lastSec === 'cello' ? 1 : this.lastSec === 'beben' ? -1 : 0; // na trafienie kadr zerka w stronę sekcji
      pos.copy(S).addScaledVector(fwd, -7.6 + k * 2.4).addScaledVector(right, 2.6 - k * .8).setY(5.6 - k * 2.2 + Math.sin(time * .7) * .15);
      look.set(0, 3.6 + k * 1.6, 0).addScaledVector(fwd, 5 - k * 5).addScaledVector(right, 1.2 + side * this.kick * 2.2); // mag w lewej dolnej części kadru, Dyrygent w środku, figura po prawej
      fov = 60 - k * 12 + this.kick * 4; roll = side * this.kick * .03 + (this.mode === 'last' ? Math.sin(time * 40) * .004 * this.hold : 0);
    } else { // po akordzie albo po upadku kamera wraca za plecy maga
      const H = this.home, k = smoothstep(t, .35, this.mode === 'slam' ? AFTER : 1.1), f = fwd, r = right;
      pos.copy(S).addScaledVector(f, -9).addScaledVector(r, 4).setY(3).lerp(H.clone().addScaledVector(f, -6.8).addScaledVector(r, 1.25).setY(2.9), k);
      look.copy(boss.center).lerp(H.clone().addScaledVector(f, 12).addScaledVector(r, 1.25).setY(2.9), k); fov = 56 + k * 9;
    }
    const s = fx.trauma ** 2 * .35; look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.5) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.5 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
    for (const g of this.gashes) { g.userData.face(cam); const a = time - g.userData.born; g.material.uniforms.uTo.value = Math.min(1, .1 + a / .06); g.material.uniforms.uW.value = Math.max(.16 + Math.sin(time * 14 + g.position.x * 9) * .04, 1 - a * 3.2); }
    this.demon.trail(this.step, false);
  }

  /** Figura na ekranie: przebyta droga świeci, przed ręką jest blada, przy celu zamyka się pierścień. */
  drawFigure(hand) {
    const g = this.fig, c = g.canvas; if (this.mode !== 'combo' && this.mode !== 'last') return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth || 340, H = c.clientHeight || 220; if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const X = (p) => [12 + p[0] * (W - 24), 12 + p[1] * (H - 24)], last = this.mode === 'last';
    g.fillStyle = '#0b050ca8'; g.beginPath(); g.roundRect(0, 0, W, H, 14); g.fill(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 7; i++) { // całe ścieżki
      const a = i ? FIG[i - 1] : START, b = FIG[i], m = bend(a, b), done = i < this.n || i === this.n && this.used;
      g.strokeStyle = done ? (this.marks[i] ? '#ffd24a' : '#b0374a') : i === this.n ? '#ffd24a88' : '#ffffff30'; g.lineWidth = done || i === this.n ? 3 : 2;
      g.beginPath(); const p0 = X(a); g.moveTo(...p0); for (let k = 1; k <= 20; k++) g.lineTo(...X(bez(a, m, b, k / 20))); g.stroke();
    }
    g.font = '600 11px "Segoe UI", sans-serif'; g.textAlign = 'center';
    for (let i = 0; i < 7; i++) { // punkty
      const [x, y] = X(FIG[i]), red = this.claws.includes(i), big = i === 6, r = big ? 11 : 8, done = i < this.n || i === this.n && this.used;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = done ? ['#b0374a', '#7fe3ff', '#ffd24a'][this.marks[i] ?? this.power] : '#0a0a18cc'; g.fill();
      g.lineWidth = 2; g.strokeStyle = red ? '#ff5544' : '#ffd24acc'; g.stroke();
      g.fillStyle = done ? '#1a0a10' : red ? '#ff8a78' : '#ffe9c0'; g.fillText(String(i + 1), x, y + 4);
      if (i === this.n && !done) { g.fillStyle = red ? '#ff8a78' : '#ffe9c0'; g.fillText(NAME[SECTION[i]], x, y + (y > H / 2 ? -r - 8 : r + 16)); }
    }
    if (!this.used) { // pierścień zamyka się na celu
      const [x, y] = X(FIG[this.n]), b = this.beat, r = (this.n === 6 ? 11 : 8) * (1 + 2.4 * (1 - Math.min(1, b / ON))), gold = b >= GOLD_FROM;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = gold ? 4 : 3; g.strokeStyle = this.red ? '#ff5544' : gold ? '#ffd24a' : '#bfefff'; g.shadowColor = gold ? '#ffd24a' : 'transparent'; g.shadowBlur = gold ? 14 : 0; g.stroke(); g.shadowBlur = 0;
      if (last && this.holding) { g.beginPath(); g.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + this.hold * Math.PI * 2); g.lineWidth = 3; g.strokeStyle = '#ffffffaa'; g.stroke(); }
    }
    if (hand) { const [x, y] = X(hand); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#fff6d8'; g.shadowColor = '#ffd24a'; g.shadowBlur = 16; g.fill(); g.shadowBlur = 0; }
  }
}
