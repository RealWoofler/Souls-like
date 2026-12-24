import * as THREE from 'three';
import { play } from './audio.js?v=8f37c416';
import { Ink, INK, rand } from './tusz.js?v=8f37c416';

/**
 * Połączenia zaklęć bez Zaćmienia, dołączane do klasy Spells (concept art: modele/koncepty/polaczenia_plansza.png):
 *   Burza w kościach   Włócznie + Rozdarte niebo   wbite kości są piorunochronami, piorun skacze po nich w kółko; wyrwanie ściąga całą burzę w bossa
 *   Stos               Upadłe słońce + Włócznie    meteor zapala wbite kości, boss płonie, póki w nim tkwią; wyrwanie to słup ognia
 *   Krwawy bliźniak    Sobowtór + Krwawy pakt      cień strzela razem z magiem, a na koniec obaj przecinają bossa na krzyż
 * Czarne słońce ma pierwszeństwo: póki wisi, piorun i meteor wpadają w nie, a nie w kości, a obrażenia połączeń nie zapalają jego promieni.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, { clamp, smoothstep: sm } = THREE.MathUtils;
const VIOLET = [.42, .13, .95], GOLD = [1.1, .68, .16], RED = [.85, .04, .07], EMBER = [1.1, .3, .05], PALE = [1.05, .95, .8], ROSE = [1.1, .22, .2];
const STORM = [VIOLET, GOLD, INK], FIRE = [RED, EMBER, INK], HOT = [EMBER, GOLD, INK], BONE = [GOLD, PALE, INK], BLOOD = [RED, ROSE, INK];
const NEED = 2;                                   // tyle kości musi tkwić w bossie
const HOP = .4, ZAP = 5, STORM_END = 110;          // co ile skacze piorun, ile zadaje skok i ile cała burza przy dojrzałych włóczniach
const TICK = .5, BURN = 7, FIRE_END = 150;        // ogień: co ile parzy, ile zadaje i ile wybuch przy dojrzałych włóczniach
const BOTH = .5;                                  // burza i ogień naraz: słabszy z finałów liczy się w tej części
export const TWIN = { shot: 14, cross: 160, max: 7.5 }; // bliźniak: strzał cienia, wspólne cięcie na krzyż i najdłuższe życie cienia
const SKETCH = 12;                                // tyle rysunków na sekundę, jak w animacji na papierze

export const joins = {
  /** Kości tkwiące w bossie. */
  inBoss() { return this.lances.filter((l) => l.state === 'boss'); },
  /** Napis i błysk nowego połączenia. */
  joined(name, p, css, color) { const { fx, hud } = this.G; hud.number(p.clone().setY(p.y + 2), name, css, true); play('combine'); fx.shake(.3); fx.light(p, color, 300, .4); },

  /** Zapala albo elektryzuje wbite kości (kind: storm, fire). Zwraca true, gdy połączenie powstało. */
  bindBones(kind) {
    const { boss } = this.G; if (this.vortex || boss.hp <= 0 || boss.invuln || boss.away || this.inBoss().length < NEED) return false;
    const B = this.bones ||= { t: 0, hop: 0, last: [], storm: 0, fire: 0 }; if (B[kind]) return true;
    B[kind] = this.G.time + 1e-6; B[kind + 'T'] = kind === 'storm' ? HOP : TICK; B.e ??= this.drawBones(B);
    if (kind === 'storm') { this.joined('Burza w kościach!', boss.center, '#c3a2ff', 0x9a66ff); play('lightning'); } else { this.joined('Stos!', boss.center, '#ffad6b', 0xff7722); play('ignite'); }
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
    if (B.storm && (B.stormT -= dt) <= 0) { B.stormT += HOP; B.hop++; if (B.hop % 2) play('zap'); this.joinHurt(ZAP, { poise: 1 }); if (this.bones !== B) return; }
    if (B.fire && (B.fireT -= dt) <= 0) { B.fireT += TICK; this.joinHurt(BURN, { poise: 1 }); }
  },

  /** Czubki wbitych kości w świecie. */
  tips() { return this.inBoss().map((l) => l.m.localToWorld(V(0, 0, -1.9))); },
  scaleOf() { const { boss } = this.G; return clamp(boss.radius / 4, .7, 1); },

  /** Rysunek trwającej burzy i ognia. Chodzi w fx, więc żyje też, gdy zaklęcia stoją; w super ataku i na innej stronie tafli znika. */
  drawBones(B) {
    const { fx, boss } = this.G, ink = new Ink(this.G); let age = 0, on = 0, off = 0;
    return fx.mesh(ink.mesh, 1e9, (_, dt) => {
      const G = this.G; age += dt; ink.clear();
      const T = G.ult.active || G.finale.on || boss.away || !boss.mesh.visible ? [] : this.tips(), s = this.scaleOf(), f = Math.floor(age * SKETCH), base = V(boss.pos.x, 0, boss.pos.z);
      if (T.length && B.fire) {
        off += dt; const k = sm(off, 0, .35), R = rand(33); ink.pool(base, 7 * s * k, FIRE, 26, rand(4 + f % 3));
        T.forEach((t, i) => { for (let j = 0; j < 3; j++) ink.flame(V(t.x + (j - 1) * .45, t.y - .3, t.z), (1.7 + R() * 1.7) * s * k, .42 * s, age * 9 + i * 2 + j * 1.7, j % 2 ? HOT : FIRE); });
        for (let i = 0; i < 13; i++) { const a = i / 13 * TAU; ink.flame(V(base.x + Math.cos(a) * 6 * s, 0, base.z + Math.sin(a) * 6 * s), (1.2 + R() * 1.6) * s * k, .38 * s, age * 8 + i * 1.9, FIRE); }
      }
      if (T.length && B.storm) {
        const first = !on; on += dt; const R = rand(21 + f * 7), N = T.length;
        if (!B.fire) ink.pool(base, 6 * s * sm(on, 0, .3), STORM, 24, rand(9 + f % 3)); if (first) B.sky = V(base.x + (Math.random() < .5 ? -9 : 9), 27, base.z);
        if (on < .4) ink.bolt(B.sky, T[0], .95 * s * (1 - sm(on, .22, .4)), R, STORM, 3);
        for (let i = 0; i < Math.min(N, 5); i++) { const ago = i - (B.hop % N), live = ((-ago % N) + N) % N; if (on < .4 || live < 3) ink.bolt(T[i], T[(i + 2) % N], (.36 - live * .1) * s, R, STORM, live ? 0 : 1); ink.star(T[i], (live ? .9 : 1.7) * s, STORM, 7, R); }
      }
      ink.done();
    });
  },

  /** Wyrwanie włóczni: zebrana burza i ogień wybuchają. k: jak dojrzałe były kości. */
  burstBones(k) {
    const B = this.bones; if (!B) return; const { boss, fx } = this.G; if (boss.away) return this.endBones();
    const storm = B.storm ? STORM_END * (.35 + .65 * k) : 0, fire = B.fire ? FIRE_END * (.35 + .65 * k) : 0; this.endBones();
    const p = boss.center.clone(); p.y = Math.abs(p.y); if (fire) this.pyre(p); if (storm) this.stormFall(p);
    play(fire ? 'boom' : 'lightning'); if (storm) play('impact'); this.G.hitstop(.1); fx.shake(.5);
    this.joinHurt(Math.round(Math.max(storm, fire) + Math.min(storm, fire) * BOTH), { big: true, poise: 8 });
  },
  /** Finał burzy: pięć piorunów z nieba zbiega się w bossie. */
  stormFall(p) {
    const { fx, camera, boss } = this.G, ink = new Ink(this.G), s = this.scaleOf(), base = V(boss.pos.x, 0, boss.pos.z), D = .62; fx.light(p, 0xaa77ff, 700, .5); fx.burst(p, { n: 60, color: [2.2, 1, 4], speed: 18, size: .45, life: .7 });
    fx.mesh(ink.mesh, D, (k) => {
      const f = Math.floor(k * D * 16), R = rand(50 + f * 13), thin = 1 - sm(k, .45, 1), grow = sm(k, 0, .12), c = p.clone().add(V().copy(camera.position).sub(p).setLength(boss.radius + 1)), X = V(1, 0, 0).applyQuaternion(camera.quaternion);
      ink.clear(); ink.pool(base, 11 * s * grow * (1 - sm(k, .7, 1)), STORM, 40, rand(12 + f % 3));
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * .92 + .27, A = c.clone().addScaledVector(X, Math.cos(a) * 17 * s).add(V(0, 4 + Math.sin(a) * 17 * s, 0)); ink.bolt(A, c, 1.05 * s * thin, R, STORM, 3); }
      ink.star(c, 5.4 * s * (.5 + .5 * grow) * thin, STORM, 13, R, 1); ink.done();
    });
  },
  /** Finał stosu: słup płomieni i kości rozrzucone wachlarzem. */
  pyre(p) {
    const { fx, camera, boss } = this.G, ink = new Ink(this.G), s = this.scaleOf(), base = V(boss.pos.x, 0, boss.pos.z), D = .85; fx.light(p, 0xff7722, 900, .7); fx.burst(p, { n: 90, color: [4.5, 1.7, .4], speed: 14, up: 12, size: .55, life: 1, gravity: 8 });
    fx.mesh(ink.mesh, D, (k) => {
      const X = V(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize(), Z = V().copy(camera.position).sub(base).setY(0).normalize(), R = rand(33), rise = 1 - (1 - Math.min(1, k / .22)) ** 3, die = 1 - sm(k, .5, 1);
      ink.clear(); ink.pool(base, 11 * s * rise * (1 - sm(k, .75, 1)), FIRE, 40, rand(6 + Math.floor(k * 9) % 3));
      for (let i = 0; i < 20; i++) { const x = (i / 19 - .5) * 15, a = base.clone().addScaledVector(X, x * s).addScaledVector(Z, (2 + R()) * s); ink.flame(a, (15 - Math.abs(x) * 1.35) * (.8 + R() * .5) * s * rise * (.35 + .65 * die), (1.15 + R() * .5) * s * die, k * 9 + i * 1.7, i % 3 ? FIRE : HOT, .2 + R() * .9); }
      for (let i = 0; i < 5; i++) { const a = Math.PI * (.08 + .21 * i), v = V(0, Math.sin(a), 0).addScaledVector(X, Math.cos(a)), r = (5 + 11 * (1 - (1 - k) ** 2)) * s, A = V(base.x, 6 * s, base.z).addScaledVector(v, r); ink.line([A, A.clone().addScaledVector(v, 3 * s), A.clone().addScaledVector(v, 5 * s)], (t) => .5 * s * die * Math.sin(Math.PI * Math.min(1, .15 + t * .85)), BONE, 2.5); }
      ink.done();
    });
  },

  // ---------- Krwawy bliźniak
  /** Łączy cień z paktem, w dowolnej kolejności. */
  bindTwin() {
    const d = this.double; if (!d || d.leap || d.twin || this.pactT <= 0) return; const { hud, fx } = this.G;
    d.twin = true; d.stars = []; d.mat.uniforms.uRed.value = 1; hud.number(d.center.clone().setY(3.2), 'Krwawy bliźniak!', '#ff5a5a', true); play('combine'); fx.light(d.center, 0xff2222, 200, .4); fx.burst(d.center, { n: 40, color: [3.6, .3, .2], speed: 7, size: .4, life: .7 });
    d.e = this.drawTwin(d);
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
    this.shoot({ dmg: TWIN.shot, poise: 2, mat: 'blood', size: 1.7, color: [4.5, .4, .25], from }); this.bolts.at(-1).twin = true; d.stars.push({ p: from, t: 0, r: .8 }); d.hot = Math.max(d.hot, .4);
  },
  /** Miejsce trafienia krwawego strzału: ostra gwiazda. */
  twinHit(p) { const d = this.double; if (d?.twin) d.stars.push({ p: p.clone(), t: 0, r: 1.7 }); },
  drawTwin(d) {
    const { fx, player } = this.G, ink = new Ink(this.G); let age = 0;
    return fx.mesh(ink.mesh, 1e9, (_, dt) => {
      age += dt; ink.clear(); const G = this.G, hide = G.ult.active || G.finale.on, f = Math.floor(age * SKETCH), k = sm(age, 0, .3); d.m.visible = !hide;
      if (!hide && this.double === d) {
        for (const s of d.stars) s.t += dt; d.stars = d.stars.filter((s) => s.t < .16); for (const s of d.stars) ink.star(s.p, s.r * (1.1 - s.t * 3), BLOOD, 8, rand(4 + f));
        for (const b of this.bolts) if (b.twin || b.blood) { const p = b.m.position, v = V().copy(b.v).normalize(); ink.line([p.clone().addScaledVector(v, -4.5), p.clone().addScaledVector(v, -1.5), p.clone().addScaledVector(v, .5)], (t) => .05 + .24 * Math.min(1, t * 1.4) * (t > .8 ? (1 - t) * 5 : 1), BLOOD, .3); }
        if (!d.leap) {
          const A = player.pos, B = d.pos; ink.pool(B, 1.9 * k, BLOOD, 16, rand(7 + f % 3)); ink.pool(A, 1.9 * k, BLOOD, 16, rand(8 + f % 3), Math.max(0, G.arena?.heightAt?.(A.x, A.z) ?? 0));
          const pts = [], h = Math.min(1.6, A.distanceTo(B) * .16); for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(V(A.x + (B.x - A.x) * t, 1.3 + A.y * (1 - t) + Math.sin(t * Math.PI) * h + Math.sin(t * 9 - age * 5) * .12, A.z + (B.z - A.z) * t)); } ink.line(pts, (t) => .13 * k * (.5 + .5 * Math.sin(t * 20 - age * 9) ** 2), BLOOD);
        }
      }
      ink.done();
    });
  },
  /** Finał: cień i mag przecinają bossa na krzyż. */
  cross() {
    if (this.G.boss.away) return; // Król uciekł na drugą stronę tafli: nie ma czego ciąć
    const { fx, camera, boss, player } = this.G, ink = new Ink(this.G), s = this.scaleOf(), p = boss.center.clone(), D = .6; p.y = Math.abs(p.y); player.cast(.4); play('sever'); play('carve'); this.G.hitstop(.1); fx.shake(.5); fx.light(p, 0xff2222, 700, .5);
    fx.mesh(ink.mesh, D, (k) => {
      const X = V(1, 0, 0).applyQuaternion(camera.quaternion), Y = V(0, 1, 0).applyQuaternion(camera.quaternion), c = p.clone().add(V().copy(camera.position).sub(p).setLength(boss.radius + 1)), f = Math.floor(k * D * 16), thin = 1 - sm(k, .4, 1); ink.clear();
      for (const e of [-1, 1]) { const u = sm(k, e < 0 ? 0 : .12, e < 0 ? .16 : .3), from = sm(k, .55, 1) * .5; if (u < .05) continue; const pts = []; for (let i = 0; i <= 22; i++) { const t = from + (u - from) * i / 22; pts.push(c.clone().addScaledVector(X, e * (t - .5) * 23 * s).addScaledVector(Y, ((t - .5) * 16 + Math.sin(t * Math.PI) * 2.2 - 1.4) * s)); } ink.line(pts, (t) => 1.1 * s * thin * Math.sin(Math.PI * t) ** .7, BLOOD, e > 0 ? .2 : .7); }
      if (k > .1) { ink.star(c, 4 * s * thin, BLOOD, 11, rand(3 + f), 1.2); const R = rand(55); for (let i = 0; i < 22; i++) { const a = R() * TAU, r = (3 + R() * 5 + k * 6) * s, A = c.clone().addScaledVector(X, Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r * .75), v = A.clone().sub(c).setLength(.5 + R()); ink.line([A, A.clone().addScaledVector(v, .5), A.clone().add(v)], (t) => .2 * thin * (1 - t), BLOOD); } }
      ink.done();
    });
    this.joinHurt(TWIN.cross, { big: true, poise: 10 });
  },
};
