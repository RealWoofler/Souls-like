import * as THREE from 'three';
import { play } from './audio.js?v=cb0275b6';
import { lot } from './czar_dzwiek.js?v=cb0275b6';
import { more, PACT } from './nowe.js?v=cb0275b6';
import { eclipse } from './zacmienie.js?v=cb0275b6';
import { joins } from './polaczenia.js?v=cb0275b6';
import { verdicts } from './wyroki.js?v=cb0275b6';
import { Pociski } from './pociski.js?v=cb0275b6';
import { NIEBO } from './czar_niebo.js?v=cb0275b6';
import { SLONCE } from './czar_slonce.js?v=cb0275b6';
import { LACZONE } from './czar_laczone.js?v=cb0275b6';
export { suction } from './zacmienie.js?v=cb0275b6';


const ICONS = {
  chain: '<path d="M23 3 9 22h10l-4 15 16-21H20z"/>',
  hole: '<circle cx="20" cy="21" r="8" fill="currentColor"/><path d="M20 2l3 8h-6zM35 9l-4 8-4-5zM39 26l-9 1 2-6zM28 38l-4-8 6-2zM12 38l-2-10 6 2zM1 26l7-5 2 6zM5 9l8 3-4 5z"/>',
  meteor: '<circle cx="14" cy="26" r="9"/><path d="M18 14 32 3M24 20 37 9M27 27l9-7"/>',
  cut: '<path d="M3 35C12 29 28 14 37 4 30 17 15 31 3 35z" fill="currentColor"/><path d="M7 17A14 14 0 0 1 18 7M33 23a14 14 0 0 1-11 10"/>',
  spears: '<path d="M8 37 14 13M20 37V11M32 37 26 13"/><path d="M12 14 16 3l1 11zM17 12l3-10 3 10zM23 14l1-11 4 11z" fill="currentColor"/>',
  shade: '<path d="M27 5c-7 4-9 10-8 16l-4 16h22l-4-16c1-6 0-12-6-16z"/><path d="M14 5C7 9 5 15 6 21L3 37h9l4-16c-1-5 0-10 3-13-1-1-3-2-5-3z" fill="currentColor"/>',
  pact: '<path d="M20 3c7 10 11 16 11 22a11 11 0 0 1-22 0C9 19 13 13 20 3z"/><path d="M20 14c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill="currentColor"/>',
  wyrok: '<path d="M8 4v32M16 3v34M24 4v32M32 3v34"/><path d="M2 31 38 10"/>',
  slowo: '<path d="M20 22V3M15 22 9 6M25 22l6-16M11 24 3 15M29 24l8-9"/><path d="M4 37c3-7 9-10 16-10s13 3 16 10l-9-3-7 4-7-4z" fill="currentColor"/>',
};
/** Klawisze trzech miejsc na zaklęcia. */
export const SLOTS = [{ key: 'Q', codes: ['KeyQ', 'Digit1'] }, { key: 'E', codes: ['KeyE', 'Digit2'] }, { key: 'R', codes: ['KeyR', 'Digit3'] }];
export const DASH_ICON = '<path d="M8 8l12 12L8 32M21 8l12 12-12 12"/>';
export const PARRY_ICON = '<path d="M20 4 33 9v10c0 9-6 14-13 17C13 33 7 28 7 19V9z"/>';

/** Na walkę gracz zabiera trzy z nich. Nowy spell = nowy wpis tutaj + metoda o tej samej nazwie w klasie Spells, a u bossa cast_<id> i napis w STOLEN. */
export const SPELLS = [
  { id: 'chain', name: 'Rozdarte niebo', hint: 'Piorun skacze po kulach. Trzy następne idealne strzały ściągają kolejne pioruny', cd: 5, color: '#8fb4ff', icon: ICONS.chain },
  { id: 'hole', name: 'Zaćmienie', hint: 'Czarne słońce idzie za bossem. Trafieniami zapal siedem promieni, a spadnie na niego', cd: 12, color: '#c39bff', icon: ICONS.hole },
  { id: 'meteor', name: 'Upadłe słońce', hint: 'Najcięższy cios, ale wolny. Idzie za bossem, a unik nie chroni przed falą ognia', cd: 18, color: '#ffad6b', icon: ICONS.meteor },
  { id: 'cut', name: 'Cięcie Ciszy', hint: 'Czas staje. Narysuj linię: utniesz rogi albo uciszysz orkiestrę', cd: 28, color: '#ff6a5a', icon: ICONS.cut },
  { id: 'spears', name: 'Włócznie z kości', hint: 'Wbij, odczekaj i wyrwij drugim wciśnięciem', cd: 12, color: '#efe0b4', icon: ICONS.spears },
  { id: 'shade', name: 'Sobowtór', hint: 'Cień przyjmuje trzy ciosy za ciebie i od razu oddaje je bossowi', cd: 17, color: '#a78bff', icon: ICONS.shade },
  { id: 'pact', name: 'Krwawy pakt', hint: 'Oddaj życie, trzymaj LPM i odzyskaj je trafieniami', cd: 20, color: '#ff3f56', icon: ICONS.pact },
  { id: 'wyrok', name: 'Odroczony wyrok', hint: 'Trafienia zostają w karbach na ciele bossa. Drugie wciśnięcie otwiera je wszystkie naraz', cd: 16, color: '#b79bff', icon: ICONS.wyrok },
  { id: 'slowo', name: 'Ostatnie słowo', hint: 'Zastygnij tuż przed ciosem, a wróci do bossa krzykiem. Na ogień pod stopami nie działa', cd: 14, color: '#e3d6ff', icon: ICONS.slowo },
];

/** Ładowany strzał: puść w oknie PERFECT_FROM..PERFECT_TO (sekundy). */
export const CHARGE = { tap: .2, from: .5, to: .72 };

/** Jaka część odnowienia zaklęcia przechodzi na technikę ostrza w fazie III (Cięcie Ciszy 28 s daje 19,6 s). */
const SHARE3 = .7;
/** Upadłe słońce: dmg w samego bossa (do R od jego środka), fala ognia od near2 do far aż do wave, bit: każdy z pięciu odłamków. near: tak blisko bossa trzeba celować, żeby szło za nim; lock: na tyle przed uderzeniem trzyma już miejsce. */
const SUN = { dmg: 340, R: 9, near2: 150, far: 80, wave: 17, bit: 12, near: 11, lock: .2, speed: 20 }, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const BUFFER = .14, QUIET = .5; // klawisz zaklęcia wciśnięty odrobinę za wcześnie i tak zadziała; tyle ciszy przed następnym dźwiękiem odmowy

export class Spells {
  constructor(G) {
    this.G = G;
    this.bolts = [];
    this.cds = {}; this.used = {}; this.equip(['chain', 'hole', 'meteor']);
    this.ogien = new Pociski(G); // wygląd strzałów: fioletowy ogień maga
    this.reset(); G.input.onStop = () => this.drop();
  }

  /** Pauza anuluje ładowany strzał i zaczętą linię Cięcia Ciszy, zamiast wykonać je po powrocie. */
  drop() { this.charging = false; this.charge = 0; this.wish = {}; this.dropLine(); this.G.melee?.drop(); }

  /** Trzy zaklęcia na walkę, w kolejności klawiszy Q, E, R. */
  equip(ids) { this.hand = ids.map((id, i) => ({ ...SPELLS.find((s) => s.id === id), ...SLOTS[i] })); }

  reset() {
    this.bolts.length = 0; this.ogien.clear();
    this.endHole();
    this.meteors = [];
    this.boltCd = 0;
    this.charging = false; this.charge = 0; this.streak = 0; this.streakT = 0; this.G.melee?.reset();
    for (const s of SPELLS) this.cds[s.id] = this.used[s.id] = 0;
    this.volts = 0; this.voltT = 0; this.wish = {}; this.quiet = {};
    this.resetMore();
    this.G.world.setLens(null);
  }

  /** Dobra gra (idealny strzał, odbicie) przyspiesza odnowienie spelli. */
  refund(sec) { for (const s of this.hand) this.cds[s.id] = Math.max(0, this.cds[s.id] - sec); if (this.shared3()) { const M = this.G.melee; for (let i = 0; i < 3; i++) M.tcd[i] = Math.max(0, M.tcd[i] - sec); } }
  /** Faza III Króla: zaklęcie i technika ostrza pod tym samym klawiszem mają wspólne odnowienie, skracane tym samym dobrym graniem. */
  shared3() { const B = this.G.boss; return !!(this.G.melee && B?.twoWorlds && B.phase >= 3); }

  /** Odmowa: jeden dźwięk, a przy szybkim klikaniu dalej cisza. */
  refuse(id) { if (!(this.quiet[id] > 0)) play('deny'); this.quiet[id] = QUIET; this.wish[id] = 0; }

  update(dt, input) {
    const { boss, hud, melee } = this.G;
    this.G.melee?.toggle3?.(input); // faza III Króla: ostrze albo kostur
    this.boltCd -= dt;
    for (const s of this.hand) {
      this.cds[s.id] = Math.max(0, this.cds[s.id] - dt);
      this.quiet[s.id] = Math.max(0, (this.quiet[s.id] || 0) - dt);
      const press = input.pressed(...s.codes), wish = press ? BUFFER : this.wish[s.id] || 0, i = this.hand.indexOf(s);
      if (wish <= 0) continue;
      if (this.stoi) { this.wish[s.id] = press ? wish : wish - dt; continue; } // Ostatnie słowo: bezruch
      this.wish[s.id] = press ? wish : wish - dt;
      if (boss.stolen === s.id) { hud.attack('To zaklęcie ma Malgor. Ogłusz go, żeby je odzyskać!', 1.5); this.refuse(s.id); continue; }
      const blade = melee?.on(), left = blade ? melee.tcd[i] : this.cds[s.id];
      if (!blade && melee?.mute?.()) { this.refuse(s.id); continue; } // nurek w taflę i złota sala: bez zaklęć
      if (!blade && press && this.second(s.id)) { this.wish[s.id] = 0; continue; }
      if (left > 0) { if (press && left > BUFFER) this.refuse(s.id); continue; } // za wcześnie o włos: klawisz czeka na koniec odnowienia
      if (blade) { if (melee.tech(i)) { this.wish[s.id] = 0; this.quiet[s.id] = QUIET; } continue; } // w złotej sali zaklęcia milczą, Q/E/R to techniki ostrza
      this.wish[s.id] = 0; this.quiet[s.id] = QUIET;
      this.cds[s.id] = s.cd; this.used[s.id]++; if (this.shared3()) melee.tcd[i] = Math.max(melee.tcd[i], s.cd * SHARE3); // faza III Króla: technika ostrza pod tym klawiszem też czeka, ale krócej
      this.G.player.cast(.4); this.G.player.gesture?.(s.id); // każde zaklęcie ma własny ruch (gesty.js)
      this[s.id]();
      if (this.silence) { this.wish = {}; return; } // czas właśnie stanął
    }
    this.updateCharge(dt, input);
    this.updateBolts(dt);
    this.updateHole(dt);
    this.updateMeteors(dt); this.updateVolts(dt);
    this.updateMore(dt);
  }

  // --- zwykły atak: szybki klik albo ładowanie i puszczenie w idealnym momencie
  updateCharge(dt, input) {
    const { player, fx, hud } = this.G;
    if ((this.streakT -= dt) <= 0) this.streak = 0;
    if (this.stoi) { this.charging = false; this.charge = 0; return; }
    if (this.pactT > 0 && !this.G.melee?.on() && !this.G.melee?.mute?.()) { // w pakcie wystarczy trzymać przycisk, każdy strzał jest idealny
      this.charging = false; this.charge = 0;
      if (this.boltCd <= 0 && (input.fire || input.pressed('Mouse0'))) { player.cast(); player.gesture?.('lekki'); this.perfectShot(true); this.twinShot(); this.boltCd = PACT.gap; }
      return;
    }
    if (!this.charging && this.G.melee?.update(dt, input)) return; // złota sala Zatopionego Króla: blisko niego LPM to kostur
    if (this.G.melee?.mute?.()) { this.charging = false; this.charge = 0; return; } // nurek w taflę i złota sala: bez kul (ładowanie przepada)
    if (!this.charging) {
      if (this.boltCd > 0 || !(input.fire || input.pressed('Mouse0'))) return;
      this.charging = true; this.charge = 0;
    }
    const before = this.charge;
    this.charge += dt;
    player.cast();
    if (before < CHARGE.from && this.charge >= CHARGE.from) { play('gotowe'); this.ogien.gotowe(player.staffTip()); }
    if (input.fire) return;

    const c = this.charge;
    this.charging = false; this.charge = 0;
    player.gesture?.(c < CHARGE.tap ? 'lekki' : c >= CHARGE.from && c <= CHARGE.to ? 'mocny' : 'strzal'); // wypuszczenie: pchnięcie kosturem całym ciałem
    if (c < CHARGE.tap) { this.boltCd = .16; this.shoot({ dmg: 6, poise: 1 }); play('bolt'); return; }
    this.G.score.add('charged'); // od tego miejsca to strzał ładowany: idealny albo nie
    if (c >= CHARGE.from && c <= CHARGE.to) {
      this.boltCd = .1; this.perfectShot(); this.G.score.add('perfect'); return;
    }
    this.streak = 0; this.boltCd = .2;
    this.shoot({ dmg: c < CHARGE.from ? 5 + 7 * c / CHARGE.from : 12, poise: 4, size: 1.3 });
    play('naboj');
  }

  /** blood: strzał w Krwawym pakcie, oddaje życie i słabiej przyspiesza resztę. */
  perfectShot(blood = false) {
    const { player, fx, hud, ult } = this.G;
    this.streak = Math.min(3, this.streak + 1); this.streakT = 4;
    this.shoot({ dmg: 20 + this.streak * 5, poise: blood ? 6 : 6 + this.streak * 2, mat: blood ? 'blood' : 'mag', size: 1.9, perfect: true, blood });
    if (!blood) for (let i = 0; i < this.streak; i++) this.shoot({ dmg: 4, poise: 1, size: .8, side: (i - (this.streak - 1) / 2) * 12 || 7, home: true });
    this.refund(blood ? .2 : .4);
    ult.gain((.8 + this.streak * .3) * (blood ? .6 : 1));
    if (!blood) hud.perfect(this.streak);
    play('ciezki'); fx.shake(.1); fx.light(this.bolts.at(-1).m.position, blood ? 0xff3322 : 0x8a5cff, blood ? 40 : 14, .14); // światło tylko muska maga, żeby było widać jego ruch
  }

  shoot({ dmg, poise, mat = 'mag', size = 1, side = 0, home = false, from = null, perfect = false, blood = false, orb = null }) {
    const { player, aim } = this.G;
    if (!from && !side) player.thrust = perfect ? 1.25 : 1; // pchnięcie kosturem
    const m = new THREE.Object3D(); // samo miejsce; pocisk rysuje pociski.js
    if (from) m.position.copy(from); else if (player.gest?.t < .08) { const y = this.G.yaw; m.position.copy(player.center).add(new THREE.Vector3(-Math.sin(y) * 1.3, .55, -Math.cos(y) * 1.3)); } else player.staffTip(m.position); // kula wychodzi tam, dokąd pchnięcie zaraz doniesie kostur
    const v = aim.point.clone().sub(m.position).normalize().multiplyScalar(home ? 34 : 70);
    if (side) { v.x += Math.cos(this.G.yaw) * side; v.z -= Math.sin(this.G.yaw) * side; v.y += 6; }
    const b = { m, v, life: 2, dmg, poise, home, perfect, blood, orb, look: this.ogien.look(mat, size, perfect) }; this.bolts.push(b); // orb: odbita kula, rysuje ją orbs.js
    if (!orb && !side && (!from || mat === 'blood')) this.ogien.blysk(b);
  }

  /** Kula bossa odbita tarczą wraca do niego. */
  reflect(o) {
    this.shoot({ dmg: 14, poise: 4, size: 1.5, home: true, from: o.p, orb: this.G.orbs.turn(o) });
  }

  updateBolts(dt) {
    const { boss } = this.G, tmp = new THREE.Vector3();
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i], p = b.m.position;
      if (b.home && boss.hp > 0) {
        tmp.copy(boss.center).sub(p).normalize().multiplyScalar(46);
        b.v.lerp(tmp, 1 - Math.exp(-7 * dt));
      }
      p.addScaledVector(b.v, dt);
      b.life -= dt;
      const hit = boss.hp > 0 && boss.hits(p);
      if (hit && b.blood && !boss.guarding && !boss.invuln) this.repay();
      const open = hit && b.perfect && !boss.guarding && !boss.invuln;
      if (hit && (b.blood || b.twin)) this.twinHit(p);
      if (hit) { boss.hurt(b.dmg, p, { poise: b.poise, big: b.perfect, bolt: true }); play(b.perfect ? 'trafc' : 'hit'); }
      if (open && boss.hp > 0) this.follow(p);
      if (hit || (p.y < 0 && p.y > -2)) this.ogien.trafienie(b, !hit);
      if (hit || p.y < 0 || b.life <= 0) this.bolts.splice(i, 1);
    }
  }

  /** Dogrywka po idealnym trafieniu: naelektryzowany boss ściąga piorun, każdy na inny strzał. */
  follow(p) {
    const { boss, fx } = this.G;
    if (this.volts > 0) {
      this.volts--; const at = boss.center.clone(); NIEBO.follow(this.G, at); fx.light(at, 0x88aaff, 160, .25); play('niebop');
      boss.hurt(9, at, { poise: 3, source: 'combo' });
    }
  }
  /** Wyładowania na kosturze pokazują, ile piorunów jeszcze czeka. */
  updateVolts(dt) {
    if (this.volts <= 0) return; const { boss } = this.G; if ((this.voltT -= dt) <= 0 || boss.hp <= 0) { this.volts = 0; return; }
    NIEBO.volts(this.G, dt, this.volts);
  }

  // --- łańcuch błyskawic: boss oraz kule w pobliżu kolejnych trafień
  chain() {
    const { player, boss, orbs, fx, aim } = this.G;
    play('niebo');
    let from = player.staffTip(), bossDone = boss.hp <= 0, orbHits = 0;
    const toBoss = boss.center.clone().sub(from);
    const aimed = !bossDone && toBoss.length() < 45 && toBoss.normalize().dot(aim.point.clone().sub(from).normalize()) > .93;
    let live = (v) => player.staffTip(v); // pierwszy piorun trzyma się kamienia, dopóki bije
    const zap = (to) => {
      NIEBO.zap(this.G, from, to, live); live = null; from = to.clone();
    };
    const zapBoss = () => {
      bossDone = true;
      zap(boss.center);
      boss.hurt(50 + orbHits * 5, boss.center, { big: true, poise: 14 + orbHits });
      fx.light(boss.center, 0x88aaff, 90, .35); this.volts = 3; this.voltT = 6; this.bindBones('storm');
      fx.shake(.25);
    };
    if (aimed) zapBoss();
    else zap(player.center.clone().add(aim.point.clone().sub(player.center).clampLength(0, 18)));
    for (let i = 0; i < 12; i++) {
      const o = orbs.nearest(from, 13);
      if (!o) break;
      const p = o.p.clone();
      orbs.kill(o); orbHits++;
      zap(p);
    }
    if (!bossDone && from.distanceTo(boss.center) < 14) zapBoss();
    if (this.vortex && !this.vortex.storm) { // piorun wpada w czarne słońce i bije z jego promieni
      zap(this.rayTip(this.vortex, 0)); this.vortex.storm = true; this.vortex.zapT = .25; this.combine('Czarna burza!', 0x6f9dff, '#8fb4ff', 'cburzas'); LACZONE.burza(this.G, this.vortex, Array.from({ length: 7 }, (_, i) => this.rayTip(this.vortex, i)));
    }
  }

  // --- łączenie spelli: czarne słońce łapie to, co w nie wpadnie
  /** Przytrzymany przez słońce Malgor nie uskoczy przed meteorem. */
  holds(p) { const h = this.vortex; return !!h && Math.hypot(h.g.position.x - p.x, h.g.position.z - p.z) < 10; }

  combine(name, color, css, sound) {
    const { fx, hud } = this.G, p = this.vortex.g.position;
    hud.number(p, name, css, true); play(sound); fx.shake(.35);
    fx.light(p, color, 400, .5); this.G.player.show?.('zlacz', true);
  }

  /** Meteor trafił w czarne słońce: słup ognia wiruje jeszcze chwilę i przypala wszystko w środku. */
  ignite(h) {
    h.fire = 0; h.end = h.t + 2.8; h.tickT = .2;
    this.combine('Ognisty wir!', 0xff8a3a, '#ffad6b', 'wirogs'); h.tornado = LACZONE.tornado(this.G, h);
  }

  /** Co się dzieje w słońcu połączonym z innym zaklęciem. */
  updateCombo(h, p, dt) {
    const { fx, boss, orbs } = this.G, near = boss.hp > 0 && this.holds(boss.pos);
    if (h.storm && (h.zapT -= dt) <= 0) {
      h.zapT = .3;
      const o = orbs.nearest(p, 16), far = p.clone().add(new THREE.Vector3(Math.random() - .5, Math.random() * .6, Math.random() - .5).setLength(6));
      const to = near ? boss.center : o ? o.p.clone() : far;
      const ray = this.rayTip(h, Math.floor(Math.random() * 7)); LACZONE.promien(this.G, ray, to.clone(), far, near, this.rayTip(h, Math.floor(Math.random() * 7)));
      if (o) { orbs.kill(o); h.eaten++; }
      play('cburzaz', 0, { vol: near ? 1 : .55 }); if (near) boss.hurt(11, boss.center, { poise: 4, source: 'combo' });
    }
    if (h.blades) this.whirl(h, p, dt, near);
    if (!h.tornado || this.vortex !== h) return;
    h.fire += dt;
    if (!fx.effects.includes(h.tornado.e)) h.tornado = LACZONE.tornado(this.G, h, false); // trening czyści efekty w locie
    if ((h.tickT -= dt) <= 0) { h.tickT = .25; fx.shake(.06); if (near) boss.hurt(14, boss.center, { poise: 3, source: 'combo' }); }
  }

  // --- meteor
  meteor() {
    const { aim, boss } = this.G, to = aim.ground.clone(), h = this.vortex, hole = !!h && !h.tornado && !h.fall;
    if (hole) { to.copy(h.g.position).setY(0); h.end = Math.max(h.end, h.t + 1.5); } // słońce ściąga meteor i czeka na niego
    SLONCE.fall(this.G, to, 1.25); const m = { to, t: 1.25, hole, za: !hole && boss.hp > 0 && (aim.onBoss || !aim.onFake && flat(to, boss.pos) < SUN.near) }; this.meteors.push(m); lot(m, play('slonce')); // za: idzie za bossem
  }

  updateMeteors(dt) {
    const { fx, boss } = this.G;
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.t -= dt;
      if (m.za && !m.hole && m.t > SUN.lock && !boss.away && boss.hp > 0) { const d = flat(m.to, boss.pos), q = Math.min(1, (6 + SUN.speed / Math.max(d, .01)) * dt); m.to.x += (boss.pos.x - m.to.x) * q; m.to.z += (boss.pos.z - m.to.z) * q; }
      if (m.t < .5 && !m.seen) { m.seen = true; const was = boss.evade; boss.tryEvade(m.to); if (boss.evade && boss.evade !== was) m.za = false; } // uskoczył: słońce spada tam, gdzie stał
      if (m.t > 0) continue;
      this.meteors.splice(i, 1);
      const far = flat(m.to, boss.pos), hit = boss.hp > 0 && far < SUN.R; SLONCE.impact(this.G, m.to, hit); play('sloncu');
      if (hit) { boss.hurt(SUN.dmg, boss.center, { big: true, poise: 34 }); if (!m.hole) this.bindBones('fire'); }
      else if (boss.hp > 0 && far < SUN.wave) boss.hurt(Math.round(SUN.near2 + (SUN.far - SUN.near2) * (far - SUN.R) / (SUN.wave - SUN.R)), boss.center, { big: true, poise: 8 }); // fala ognia
      if (m.hole && this.vortex && !this.vortex.tornado) this.ignite(this.vortex);
      fx.shake(.2);
      // słońce pęka, a odłamki same szukają bossa, więc nawet uniknięty meteor coś daje
      for (let j = 0; j < 5 && boss.hp > 0; j++) { const a = j / 5 * 6.283 + Math.random(); this.shoot({ dmg: SUN.bit, poise: 3, mat: 'fire', size: 1.7, home: true, from: m.to.clone().setY(1.5) }); this.bolts.at(-1).v.set(Math.cos(a) * 20, 24, Math.sin(a) * 20); SLONCE.chunk(this.G, this.bolts.at(-1), j); }
    }
  }
}

Object.assign(Spells.prototype, more, eclipse, joins);
Object.defineProperties(Spells.prototype, Object.getOwnPropertyDescriptors(verdicts)); // z getterem, więc nie Object.assign
