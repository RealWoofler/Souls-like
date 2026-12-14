import { ATTACKS, PHASES } from './boss.js';
import { SPELLS } from './spells.js';
import { mute } from './audio.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'trening';
/** Przełączniki: klucz, opis, wartość na start. */
const SWITCHES = [
  ['immortal', 'Nie mogę zginąć', true],
  ['endless', 'Malgor nie traci życia', true],
  ['attacks', 'Malgor atakuje sam', false],
  ['extras', 'Zmyłki i dodatkowe strzały', false],
  ['fast', 'Zaklęcia bez odnawiania', true],
  ['auto', 'Super atak sam trafia w rytm', false],
  ['loop', 'Powtarzaj w kółko', false],
];
const CHOICES = [
  ['phase', 'Faza', [[1, 'I'], [2, 'II'], [3, 'III']], 1],
  ['life', 'Twoje życie', [[100, '100'], [50, '50'], [15, '15']], 100],
  ['speed', 'Tempo gry', [[1, '100%'], [.5, '50%'], [.25, '25%']], 1],
];

/**
 * Trening: zwykła arena, ale z panelu (Tab) można od razu odpalić dowolny atak, super atak albo ending.
 * Nowe ataki z boss.js pojawiają się tu same. Nową scenę dopisuje się w actions().
 */
export class Training {
  constructor(G, { reset, setState }) {
    this.G = G; this.resetGame = reset; this.setState = setState;
    this.on = false; this.last = null; this.queue = null; this.poise = G.boss.maxPoise;
    this.set = Object.fromEntries([...SWITCHES.map(([k, , v]) => [k, v]), ...CHOICES.map(([k, , , v]) => [k, v])]);
    try { const old = JSON.parse(localStorage.getItem(SAVE)) || {}; for (const k in this.set) if (typeof old[k] === typeof this.set[k]) this.set[k] = old[k]; } catch { /* bez zapisu też działa */ }
    for (const [k, , list, v] of CHOICES) if (!list.some(([q]) => q === this.set[k])) this.set[k] = v;
    this.build();
    addEventListener('keydown', (e) => {
      if ($('trening').hidden || !['Tab', 'Escape'].includes(e.code)) return;
      e.preventDefault(); this.close();
    });
  }

  actions() {
    const { boss, ult, finale } = this.G;
    return {
      'Sceny': {
        'Cały ending': () => this.kill(),
        'Ending: samo cięcie': () => { this.kill(); this.forward(() => finale.on && finale.t >= 5); },
        'Super atak': () => { ult.charge = 100; ult.tryStart(); },
        'Super atak: ostatni cios': () => { ult.charge = 100; ult.tryStart(); this.forward(() => ult.mode === 'last' || !ult.active, true); },
        'Ogłuszenie': () => { boss.script = boss.stagger(); boss.last = 'stagger'; },
        'Przemiana w fazę II': () => this.morph(2),
        'Przemiana w fazę III': () => this.morph(3),
      },
      'Ataki Malgora': Object.fromEntries(Object.entries(ATTACKS).map(([k, a]) => [a.text.split(':')[0], () => this.attack(k)])),
      'Inne zagrania Malgora': {
        'Garda': () => this.attack('guard'),
        'Kradzież zaklęcia': () => this.attack('hookshot'),
        ...Object.fromEntries(SPELLS.map((s) => [`Skradzione: ${s.name}`, () => { boss.stolen = s.id; boss.loot.material.color.set(s.color).multiplyScalar(2.5); this.attack('cast'); }])),
      },
    };
  }

  build() {
    const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
    const box = $('trening-panel');
    for (const [title, list] of Object.entries(this.actions())) {
      const grid = el('div', 'grid');
      for (const name of Object.keys(list)) { const b = el('button', '', name); b.type = 'button'; b.onclick = () => { this.close(); this.queue = [title, name]; }; grid.append(b); }
      box.append(el('h3', '', title), grid);
    }
    const opts = el('div', 'opts');
    for (const [key, name, list] of CHOICES) {
      const row = el('div', 'choice'); row.append(el('span', '', name));
      for (const [v, label] of list) {
        const b = el('button', '', label); b.type = 'button';
        const mark = () => { for (const q of row.querySelectorAll('button')) q.setAttribute('aria-pressed', q === b); };
        row.append(b); if (this.set[key] === v) mark();
        b.onclick = () => { this.set[key] = v; mark(); this.save(); this.apply(key); };
      }
      opts.append(row);
    }
    for (const [key, name] of SWITCHES) {
      const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = this.set[key];
      i.onchange = () => { this.set[key] = i.checked; this.save(); this.apply(key); };
      l.append(i, name); opts.append(l);
    }
    box.append(el('h3', '', 'Ustawienia'), opts);
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.set)); } catch { /* jw. */ } }

  // ---------- wejście, panel, wyjście
  start() {
    this.on = true; this.queue = null; this.restart();
    $('trening-hint').hidden = false; this.open();
  }
  stop() { this.on = false; this.queue = null; this.G.player.immortal = false; $('trening').hidden = $('trening-hint').hidden = true; }
  open() { this.setState('paused'); $('trening').hidden = false; }
  close() { $('trening').hidden = true; this.G.hud.menu(null); document.activeElement?.blur(); this.setState('playing'); this.G.input.lock(); }

  /** Czysta arena w wybranej fazie. */
  restart() { this.resetGame(); this.back = 0; this.calm = 0; this.apply('phase'); this.apply('life'); this.apply('immortal'); }

  apply(key) {
    const { boss, player, arena, world, finale } = this.G;
    if (key === 'life') player.hp = this.set.life;
    if (key === 'immortal') player.immortal = this.set.immortal;
    if (key === 'phase') { if (finale.on) return; this.clean(); boss.phase = arena.phase = this.set.phase; boss.bag = []; world.setMood((boss.phase - 1) / 2); this.refill(); }
    if (key === 'attacks') this.calm = 0;
  }

  refill() {
    const { boss } = this.G;
    boss.hp = boss.maxHp * PHASES[boss.phase - 1];
    const left = Math.ceil(boss.shards.length * (.35 + .65 * boss.hp / boss.maxHp));
    boss.shards.forEach((s, i) => { s.m.visible = i < left; });
  }

  /** Przerywa wszystko, co się dzieje, ale zostawia gracza tam, gdzie stoi. */
  clean() {
    const { boss, orbs, shards, fx, arena, player } = this.G;
    boss.clearAttacks(); orbs.clear(); shards.reset(); fx.clear();
    for (const p of arena.plates) arena.clear(p);
    Object.assign(boss, { script: null, stunned: false, invuln: false, stolen: null, lesson: null, poise: 0, toughT: 0, maxPoise: this.poise, feints: 0, duet: null, idle: .6 });
    boss.forgetHabits(); this.G.hud.lesson(''); this.G.hud.attack(''); player.held = null;
  }

  // ---------- akcje
  run([group, name]) {
    const { finale, ult, player, boss } = this.G;
    if (finale.on || ult.active || player.hp <= 0 || boss.hp <= 0) this.restart(); else { this.clean(); boss.phase = this.G.arena.phase = this.set.phase; this.G.world.setMood((boss.phase - 1) / 2); this.refill(); }
    this.back = 0; this.calm = 0; this.last = [group, name];
    this.actions()[group][name]();
  }
  attack(name) {
    const { boss } = this.G;
    boss.feints = this.set.extras && this.set.phase > 1 ? 1 : 0;
    boss.start(name);
    if (!this.set.extras) boss.duet = null;
  }
  morph(n) { const { boss } = this.G; boss.phase = n - 1; this.refill(); boss.hp = boss.maxHp * PHASES[n - 1]; boss.phase = n; boss.script = boss.transition(n); boss.last = 'transition'; }
  kill() { const { boss, arena, world } = this.G; boss.phase = arena.phase = 3; world.setMood(1); boss.hp = 0; boss.die(); }

  /** Przewija po cichu do ciekawego miejsca. */
  forward(done, hit = false) {
    mute(true);
    try { for (let i = 0; i < 900 && !done(); i++) { if (hit) this.hit(); this.G.step(1 / 30); } } finally { mute(false); }
  }
  hit() { const { ult, input } = this.G; if ((ult.mode === 'combo' || ult.mode === 'last') && ult.beat > .78 && !ult.used) input.fresh.add(ult.red ? 'Mouse2' : 'Mouse0'); }

  /** Ending się skończył: po chwili wracamy na arenę zamiast do menu. */
  finished() { this.back = 1.6; }

  /** Wołane co klatkę przed krokiem gry. */
  tick(dt) {
    if (!this.on || this.G.state !== 'playing') return;
    const { input, boss, player, ult, finale, spells } = this.G, { set } = this;
    if (input.pressed('Tab')) { this.open(); return; }
    if (input.pressed('KeyT')) { if (this.last) this.queue = this.last; else { this.open(); return; } }
    if (this.back > 0 && (this.back -= dt) <= 0) this.restart();
    if (this.queue) { const q = this.queue; this.queue = null; this.run(q); }
    if (set.auto) this.hit();
    if (finale.on) return;

    if (set.immortal && player.hp < set.life) player.hp = Math.min(set.life, player.hp + 30 * dt); // trafienie widać, ale życie wraca
    if (set.fast) for (const s of SPELLS) spells.cds[s.id] = 0;
    if (set.endless && boss.hp > 0) boss.hp = boss.maxHp * PHASES[boss.phase - 1];
    if (!set.attacks) { boss.idle = 1; boss.combo = 9; boss.harassT = boss.evadeCd = 9; boss.roam = { x: 0, z: 0 }; }
    // chwila spokoju: oddaje skradzione zaklęcie i ewentualnie powtarza ostatnią akcję
    this.calm = boss.script || ult.active || boss.hp <= 0 ? 0 : this.calm + dt;
    if (!set.attacks && this.calm > 3) boss.stolen = null;
    if (set.loop && this.last && this.calm > .9) this.queue = this.last;
  }
}
