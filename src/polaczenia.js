import * as THREE from 'three';
import { play } from './audio.js?v=87786119';
import { LACZONE } from './czar_laczone.js?v=87786119';

/**
 * Połączenia zaklęć bez Zaćmienia, dołączane do klasy Spells. Wygląd jest w czar_laczone.js:
 *   Burza w kościach   Włócznie + Rozdarte niebo   wbite kości są piorunochronami, piorun skacze po nich w kółko; wyrwanie ściąga całą burzę w bossa
 *   Stos               Upadłe słońce + Włócznie    meteor zapala wbite kości, boss płonie, póki w nim tkwią; wyrwanie to słup ognia
 *   Krwawy bliźniak    Sobowtór + Krwawy pakt      cień strzela razem z magiem, a na koniec tną bossa jeden po drugim
 * Czarne słońce ma pierwszeństwo: póki wisi, piorun i meteor wpadają w nie, a nie w kości, a obrażenia połączeń nie zapalają jego promieni.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp } = THREE.MathUtils;
const NEED = 2;                                   // tyle kości musi tkwić w bossie
const HOP = .4, ZAP = 5, STORM_END = 110;          // co ile skacze piorun, ile zadaje skok i ile cała burza przy dojrzałych włóczniach
const TICK = .5, BURN = 7, FIRE_END = 150;        // ogień: co ile parzy, ile zadaje i ile wybuch przy dojrzałych włóczniach
const BOTH = .5;                                  // burza i ogień naraz: słabszy z finałów liczy się w tej części
export const TWIN = { shot: 14, cross: 160, max: 7.5 }; // bliźniak: strzał cienia, wspólne cięcie i najdłuższe życie cienia

export const joins = {
  /** Kości tkwiące w bossie. */
  inBoss() { return this.lances.filter((l) => l.state === 'boss'); },
  /** Napis i błysk nowego połączenia. */
  joined(name, p, css, color, sound) { const { fx, hud } = this.G; hud.number(p.clone().setY(p.y + 2), name, css, true); play(sound); fx.shake(.3); fx.light(p, color, 300, .4); this.G.player.show?.('zlacz', true); },

  /** Zapala albo elektryzuje wbite kości (kind: storm, fire). Zwraca true, gdy połączenie powstało. */
  bindBones(kind) {
    const { boss } = this.G; if (this.vortex || boss.hp <= 0 || boss.invuln || boss.away || this.inBoss().length < NEED) return false;
    const B = this.bones ||= { t: 0, hop: 0, last: [], storm: 0, fire: 0 }; if (B[kind]) return true;
    B[kind] = this.G.time + 1e-6; B[kind + 'T'] = kind === 'storm' ? HOP : TICK; B.e ??= this.drawBones(B);
    if (kind === 'storm') { this.joined('Burza w kościach!', boss.center, '#c3a2ff', 0x9a66ff, 'burzas'); } else { this.joined('Stos!', boss.center, '#ffad6b', 0xff7722, 'stoss'); }
    return true;
  },
  endBones() { if (this.bones) { this.G.fx.remove(this.bones.e); this.bones = null; } },
  /** Obrażenia połączeń: źródło „combo”, a czarne słońce ich nie liczy. */
  joinHurt(dmg, o = {}) { const { boss } = this.G; if (boss.hp <= 0) return; boss.hurt(dmg, boss.center, { source: 'combo', ...o }); if (this.vortex) this.vortex.hp = boss.hp; },

  updateJoins(dt) {
    this.stepAside(dt); const B = this.bones, { boss } = this.G; if (!B) return;
    const n = this.inBoss().length; if (!n || boss.hp <= 0) return this.endBones();
    if (!this.G.fx.effects.includes(B.e)) B.e = this.drawBones(B); // trening czyści efekty w locie
    if (boss.invuln || boss.away) return; // przemiana albo druga strona tafli: burza i ogień czekają
    B.t += dt;
    if (B.storm && (B.stormT -= dt) <= 0) { B.stormT += HOP; B.hop++; play('burzah', 0, { vol: B.hop % 2 ? 1 : .6 }); this.joinHurt(ZAP, { poise: 1 }); if (this.bones !== B) return; }
    if (B.fire && (B.fireT -= dt) <= 0) { B.fireT += TICK; this.joinHurt(BURN, { poise: 1 }); }
  },

  scaleOf() { const { boss } = this.G; return clamp(boss.radius / 4, .7, 1); },
  /** Rysunek trwającej burzy i ognia. Chodzi w fx, więc żyje też, gdy zaklęcia stoją; w super ataku i na innej stronie tafli znika. */
  drawBones(B) { return LACZONE.bones(this.G, this, B); },

  /** Wyrwanie włóczni: zebrana burza i ogień wybuchają. k: jak dojrzałe były kości. */
  burstBones(k) {
    const B = this.bones; if (!B) return; const { boss, fx } = this.G; if (boss.away) return this.endBones();
    const storm = B.storm ? STORM_END * (.35 + .65 * k) : 0, fire = B.fire ? FIRE_END * (.35 + .65 * k) : 0; this.endBones();
    const p = boss.center.clone(); p.y = Math.abs(p.y); const s = this.scaleOf(); if (fire) LACZONE.pyre(this.G, p, s); if (storm) LACZONE.storm(this.G, p, s);
    if (fire) play('stosf', 0, { vol: storm > fire ? .7 : 1 }); if (storm) play('burzaf', 0, { vol: fire > storm ? .7 : 1 }); this.G.hitstop(.1); fx.shake(.5);
    this.joinHurt(Math.round(Math.max(storm, fire) + Math.min(storm, fire) * BOTH), { big: true, poise: 8 });
  },

  // ---------- Krwawy bliźniak
  /** Łączy cień z paktem, w dowolnej kolejności. */
  bindTwin() {
    const d = this.double; if (!d || d.leap || d.twin || this.pactT <= 0) return; const { hud, fx } = this.G;
    d.twin = true; d.mat.uniforms.uRed.value = 1; hud.number(d.center.clone().setY(3.2), 'Krwawy bliźniak!', '#ff5a5a', true); play('blizs'); fx.light(d.center, 0xff2222, 200, .4);
    LACZONE.twinBorn(this.G, d); d.e = LACZONE.twin(this.G, d, () => this.double === d && !d.leap);
    const p = this.G.player.pos, x = d.pos.x - p.x, z = d.pos.z - p.z; if (Math.hypot(x, z) > 3.5) return; // stoi w magu: robi krok w bok, żeby było widać dwóch
    const { yaw } = this.G, side = (k) => V(p.x - Math.cos(yaw) * 3.8 * k - Math.sin(yaw) * 3.4, 0, p.z + Math.sin(yaw) * 3.8 * k - Math.cos(yaw) * 3.4), a = side(1); /* w bok i trochę do przodu: mieści się w kadrze */ d.aside = a.length() < 27 ? a : side(-1).clampLength(0, 28);
  },
  stepAside(dt) { const d = this.double; if (!d?.aside || d.leap) return; d.pos.lerp(d.aside, 1 - Math.exp(-14 * dt)); d.m.position.copy(d.pos); d.center.copy(d.pos).setY(1); if (d.pos.distanceTo(d.aside) < .05) d.aside = null; },
  /** Malgor ukradł pakt: cień znów jest zwykłym cieniem. */
  splitTwin() { const d = this.double; if (!d?.twin) return; d.twin = false; d.mat.uniforms.uRed.value = 0; this.G.fx.remove(d.e); d.e = null; d.m.visible = true; },
  /** Cień czeka z atakiem do końca paktu. */
  twinWaits(d) { return !!d.twin && this.pactT > 0 && d.t < TWIN.max; },
  /** Cień powtarza strzał maga. */
  twinShot() {
    const d = this.double; if (!d?.twin || d.leap) return; const { aim } = this.G, a = aim.point.clone().sub(d.center).setY(0).normalize(), from = d.center.clone().addScaledVector(a, .9).setY(2.1);
    this.shoot({ dmg: TWIN.shot, poise: 2, mat: 'blood', size: 1.7, from }); this.bolts.at(-1).twin = true; LACZONE.twinShot(this.G, from, a); d.hot = Math.max(d.hot, .4);
  },
  /** Miejsce trafienia krwawego strzału. */
  twinHit(p) { const d = this.double; if (d?.twin) LACZONE.twinHit(this.G, p.clone()); },
  /** Finał: tnie cień, a zaraz po nim mag. */
  cross() {
    if (this.G.boss.away) return; // Król uciekł na drugą stronę tafli: nie ma czego ciąć
    const { fx, boss, player } = this.G, p = boss.center.clone(); p.y = Math.abs(p.y); player.cast(.4); player.show?.('cutb'); this.G.hitstop(.1); fx.shake(.5);
    LACZONE.cross(this.G, p, this.scaleOf());
    this.joinHurt(TWIN.cross, { big: true, poise: 10 });
  },
};
