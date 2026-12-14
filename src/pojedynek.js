import * as THREE from 'three';
import { play } from './audio.js';
import { Ultimate } from './ultimate.js';
import { gash } from './demon.js';
import { arc } from './batuta.js';

const $ = (id) => document.getElementById(id);
const BLOOD = [3.6, .3, .22], EMBER = [3, .75, .2], PAPER = [.94, .85, .68];
const CUTS = 6, MAX_MISS = 3, CUT_DMG = 70, WEAK_DMG = 35, LAST_DMG = 230, WEAK_LAST = 120, HIT_DMG = 6, BREAK_DMG = 12;
const OK_FROM = .42, GOLD_FROM = .7;
const FAR = 8, DASH = .13, TURN = .33;  // jak daleko od środka stają, ile trwa minięcie i po ilu sekundach zaczyna się następne
const STILL = 1.05, AFTER = .9;           // cisza po ostatnim cięciu i ujęcie po wybuchu
const V = (...a) => new THREE.Vector3(...a), { clamp, smoothstep } = THREE.MathUtils;
const ease = (k) => 1 - (1 - k) ** 3, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), at = (a, r) => V(Math.sin(a) * r, 0, Math.cos(a) * r);
const WINDUP = ['zamach', 'ciecieA', 'bekhendA', 'goraA'], SWING = ['pchniecie', 'ciecieB', 'bekhendB', 'goraB'];

/**
 * Siedem Kaźni przeciw Dyrygentowi: pojedynek na szarże. Stają naprzeciw siebie i sześć razy mijają się w pędzie, coraz szybciej.
 * Przy złotym pierścieniu mag tnie pierwszy, przy czerwonym trzeba odbić batutę. Każde udane cięcie ucisza część orkiestry i zostaje w powietrzu.
 * Siódme kończy się ciszą, po której wszystkie cięcia otwierają się naraz.
 * Rytm, ocena kliknięć i obrażenia są takie same jak w wersji na Malgora, zmienia się tylko choreografia.
 */
export class Duel extends Ultimate {
  get duel() { return true; }

  tryStart() {
    const was = this.active; super.tryStart(); if (was || !this.active) return;
    const { boss, player } = this.G; Object.assign(boss, { air: 0, spin: 0, rushing: false, hover: 5.2, hoverTo: 5.2 });
    this.th = this.th1 = this.az; this.side = 1; this.camA = this.az + Math.PI / 2; this.step = 0; this.place(this.th, FAR); this.home = player.pos.clone(); this.prev.copy(player.pos);
    if (this.direct) this.claws = [];
  }

  go(mode) {
    this.mode = mode; this.t = 0; this.red = false; this.bossSnap = 14;
    const { player, boss, fx } = this.G, title = $('cine-title');
    $('combo').hidden = mode !== 'combo' && mode !== 'last';
    title.textContent = { cut: 'Siedem Kaźni', broken: 'Wypadłeś z rytmu!' }[mode] || ''; title.className = mode;
    this.from = player.pos.clone(); this.bossAt = boss.pos.clone();
    if (mode === 'cut') { this.bossPose = 'dyrygent'; play('ultcharge'); fx.ring(player.pos, BLOOD, 6, 1.2); }
    if (mode === 'launch') { this.bossPose = 'garda'; play('draw'); this.demon.beat(1.2); }
    if (mode === 'combo') { this.period = .9; this.beatStart(); }
    if (mode === 'last') { this.period = 1.2; this.beatStart(); play('charge'); }
    if (mode === 'fall') { play('dash'); play('sever'); this.shown = false; this.beats = 0; }
    if (mode === 'slam') this.open();
    if (mode === 'broken') this.breakOut();
  }

  beatStart() {
    this.beat = 0; this.used = false; this.dashT = 0; this.th0 = this.th; this.th1 = this.th + this.spin * (.55 + Math.random() * .5);
    this.red = this.mode === 'combo' && this.claws.includes(this.n); this.style = Math.floor(Math.random() * 4);
    $('combo-key').textContent = this.red ? 'PPM' : 'LPM';
    $('combo-hint').textContent = this.red ? 'Odbij batutę: prawy przycisk' : this.mode === 'last' ? 'Siódma kaźń: ostatnie cięcie!' : 'Tnij, gdy pierścień jest złoty';
  }

  /** Obaj na końcach wspólnej osi, twarzami do siebie. */
  place(th, r) { const { player, boss } = this.G; player.pos.copy(at(th, r * this.side)); boss.pos.copy(player.pos).negate(); this.facing(); }
  facing() { const { player, boss } = this.G, d = boss.pos.clone().sub(player.pos).setY(0); if (d.lengthSq() > 1) { this.faceTo(d); boss.angle = Math.atan2(-d.x, -d.z); } }

  update(dt) {
    const { player, boss, input } = this.G, pos = player.pos; this.step = dt; this.t += dt; const t = this.t;
    player.castT = .3; player.iframes = 1; if (this.flashT > 0 && (this.flashT -= dt) <= 0) $('impact').hidden = true;
    const grown = { cut: 0, launch: Math.min(1, t / .5), combo: 1, last: 1, fall: 1, slam: Math.max(0, 1 - t / AFTER), broken: Math.max(0, 1 - t / .4) }[this.mode];
    this.demon.fly(dt, grown, this.used || this.mode === 'fall' ? { open: .15, back: .8, amp: 0 } : this.mode === 'last' ? { open: 1.1, back: -.1, amp: .12, rate: .8, lift: .5 } : { open: .95, back: .3, amp: .25, rate: 1.4, lift: .3 });
    this.swing *= Math.exp(-5 * dt); player.grounded = false; player.pose = null;

    if (this.mode === 'cut') { player.grounded = true; if (t > 1.1) this.go('launch'); }
    else if (this.mode === 'launch') {
      const k = ease(Math.min(1, t / .6)); this.place(this.th, FAR + k * 1.5); pos.y = k * .5; player.pose = { x: -.25, z: 0, arm: .6 + k * 1.6, twist: -.6 * k }; boss.beat = t * 2;
      if (t > .5) this.bossPose = 'zamach'; if (t > .95) this.go('combo');
    } else if (this.mode === 'combo' || this.mode === 'last') this.clash(dt, input);
    else if (this.mode === 'fall') this.silence(t);
    else if (this.mode === 'slam') { player.grounded = true; pos.y = 0; this.bossPose = boss.stunned || boss.hp <= 0 ? 'kleka' : 'garda'; if (t > .25) this.facing(); if (t > AFTER) { this.end(); return; } }
    else if (this.mode === 'broken') {
      const k = Math.min(1, t / .6), out = this.from.clone().setY(0).setLength(17); pos.lerpVectors(this.from, out, ease(k)).setY(Math.sin(k * Math.PI) * 3); player.pose = k < 1 ? { x: 1.1, z: k * 5, arm: 1.6 } : null; player.grounded = k >= 1; this.home = out;
      this.bossPose = 'pchniecie'; if (t > 1.2) { this.end(); return; }
    }
    player.center.copy(pos); player.center.y += 1;
    if (!player.grounded && dt) player.vel.copy(pos).sub(this.prev).multiplyScalar(.6 / dt).clampLength(3, 14); else player.vel.set(0, 0, 0);
    this.prev.copy(pos);
    const want = [this.th1 + Math.PI / 2, this.th1 - Math.PI / 2].map((a) => wrap(a - this.camA)).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; // kamera zawsze z boku, żeby widać było obu
    if (this.mode !== 'slam') this.camA += want * (1 - Math.exp(-4 * dt));
    this.drawLines();
  }

  clash(dt, input) {
    const { player, boss, fx } = this.G, last = this.mode === 'last', pos = player.pos;
    if (this.used) { // mijają się w pędzie
      this.dashT += dt; const k = Math.min(1, this.dashT / DASH), e = ease(k), side = at(this.camA, 1.1 * Math.sin(k * Math.PI));
      pos.lerpVectors(this.cutFrom, this.cutTo, e).add(side).setY(.35); boss.pos.lerpVectors(this.bossAt, this.bossTo, e).sub(side);
      player.pose = { x: -1.1 * (1 - k * .6), z: 0, y: this.spin * k * Math.PI * 2, arm: 1.6 - k * 1.5, twist: .8 }; this.bossPose = SWING[this.red ? 0 : this.style]; this.bossSnap = 45;
      fx.burst(player.center, { n: 5, color: BLOOD, speed: 2.5, size: .6, life: .35, spread: .8 }); if (k < 1 && (this.frame = !this.frame)) boss.echo(.35);
      if (this.dashT < TURN) return this.ring(last);
      this.n++; this.side *= -1; this.th = this.th1;
      if (this.miss >= MAX_MISS) return this.go('broken');
      this.period = Math.max(.6, this.period * .92); if (this.n === CUTS) this.go('last'); else this.beatStart();
      return;
    }
    this.beat += dt / this.period;
    const b = this.beat, s = clamp(b / .5, 0, 1), th = this.th0 + (this.th1 - this.th0) * s * s * (3 - 2 * s), hold = smoothstep(b, .45, .95);
    this.place(th, FAR + (last ? 1.2 * s : hold * .8)); pos.y = .5 + Math.sin(this.t * 5) * .08; boss.beat = Math.min(1, b);
    player.pose = { x: -.3, z: this.spin * .4 * (1 - s), arm: .6 + hold * 1.9, twist: -.8 * hold };
    this.bossPose = b < .4 ? 'slizg' : this.red ? 'zamach' : WINDUP[this.style]; this.bossSnap = 18;
    if (this.red && b > .62) { const k = Math.min(1, (b - .62) / .38); boss.pos.lerp(pos.clone().setY(0).multiplyScalar(.62), k * k); if (k > .3) { this.bossPose = 'pchniecie'; this.bossSnap = 30; } if ((this.frame = !this.frame)) boss.echo(.25); } // rusza pierwszy
    const q = this.judge(input);
    if (q !== null) { if (last) { this.power = q; this.mark(6, q); return this.go('fall'); } this.cut(q); }
    this.ring(last);
  }

  ring() {
    const ring = $('combo-ring'), gold = !this.used && this.beat >= GOLD_FROM;
    ring.style.transform = `scale(${this.used ? 1 : 3 - 2 * Math.min(1, this.beat / .85)})`; ring.className = this.used ? 'used' : gold ? 'gold' : this.red ? 'red' : ''; $('combo').classList.toggle('red', this.red);
  }

  cut(q) {
    const { fx, player, boss, hud } = this.G; this.used = true; this.dashT = 0; this.mark(this.n, q);
    this.cutFrom = player.pos.clone().setY(0); this.cutTo = this.cutFrom.clone().setLength(FAR).negate(); this.bossAt = boss.pos.clone(); this.bossTo = this.cutTo.clone().negate();
    const dir = this.cutTo.clone().normalize(), mid = V(0, 2.5, 0);
    $('combo-ring').animate([{ filter: 'brightness(3)' }, { filter: 'none' }], 180); play('baton');
    arc(this.G, mid.clone().addScaledVector(dir, 1.5), dir.clone().negate(), { roll: [.2, 1, .95, 1.5][this.style], flip: this.n % 2 ? 1 : -1, r: 3.6 }); // jego cięcie: papier i tusz
    if (!q) {
      this.miss++; play('deny');
      if (this.red) { player.hp = Math.max(1, player.hp - HIT_DMG); hud.hurt(); play('hurt'); fx.shake(.6); fx.burst(player.center, { n: 40, color: BLOOD, speed: 12 }); }
      return;
    }
    if (q === 2) this.golds++; this.dmg += q === 2 ? CUT_DMG : WEAK_DMG;
    if (this.red) { play('parry'); fx.sphere(mid, [1.2, 1, .7], 2.4, .2); }
    this.wound(dir, q, (this.n % 2 ? 1 : -1) * (.25 + Math.random() * .55)); play('carve'); play('star', this.n);
    boss.flash = q === 2 ? .7 : .4; boss.recoil = 1; boss.muted = this.n + 1; this.swing = this.spin * (q === 2 ? 1 : .5);
    fx.burst(mid, { n: q === 2 ? 70 : 35, color: BLOOD, speed: 18, size: .45, life: .6, gravity: 14 }); fx.light(mid, 0xff6040, q === 2 ? 180 : 100, .3); fx.shake(q === 2 ? .4 : .2);
    if (q === 2) this.G.hitstop(.06);
  }

  /** Rana w powietrzu, w miejscu spotkania. Najpierw błyska, potem zostaje cienka i czeka na koniec. */
  wound(dir, q, tilt, len = 6.5) {
    const u = dir.clone().setY(tilt).normalize(), c = V((Math.random() - .5) * 1.6, 2.5 + (Math.random() - .5) * 1.2, (Math.random() - .5) * 1.6), m = gash(c.clone().addScaledVector(u, -len), c.clone().addScaledVector(u, len), q === 2 ? 1.7 : 1.1, BLOOD);
    m.userData.born = this.G.time; m.userData.q = q; this.gashes.push(m); this.sky.push(m); this.G.scene.add(m);
  }

  /** Ostatnie minięcie, a potem nic: obaj stoją plecami do siebie. */
  silence(t) {
    const { player, boss, fx } = this.G, k = Math.min(1, t / .11), end = this.from.clone().setY(0).setLength(FAR + 1).negate(), dir = end.clone().normalize(), side = at(this.camA, 1.1 * Math.sin(k * Math.PI));
    player.pos.lerpVectors(this.from, end, k).add(side).setY(.35 * (1 - smoothstep(t, .1, .3))); boss.pos.lerpVectors(this.bossAt, V(0, 0, 0), ease(k)).sub(side); // mag przelatuje dalej, a on zatrzymuje się w środku, wśród wszystkich ran
    this.bossPose = this.power ? 'bekhendB' : 'pchniecie'; this.bossSnap = k < 1 ? 60 : 2; player.pose = k < 1 ? { x: -1.2, z: 0, arm: 1.6, twist: .8 } : t < .3 ? { x: -.3, z: 0, arm: -.3, twist: .8 } : null; player.grounded = t >= .3; boss.beat = 0; // wahadło staje
    if (k < 1) boss.echo(.5);
    if (!this.shown && t > .05) { this.shown = true; this.flash(.1); fx.shake(.6); this.G.hitstop(.12); if (this.power) this.wound(dir, 2, .12, 11); boss.muted = this.power ? 7 : boss.muted; }
    if (this.beats < 2 && t > .35 + this.beats * .34) { this.beats++; play('heart'); }
    if (t > STILL) { this.home = end; this.go('slam'); }
  }

  /** Wszystkie cięcia otwierają się jednocześnie. */
  open() {
    const { fx, boss, arena, player } = this.G, great = this.power === 2, c = V(0, 2.5, 0); // rany otwierają się tam, gdzie wisiały, dokładnie wokół niego
    for (const g of this.gashes) { fx.mesh(g, .5, (k, dt, o) => { o.material.uniforms.uW.value = k < .2 ? 1 + k * 8 : 2.6 * (1 - k); o.userData.face(this.G.camera); }); }
    this.gashes.length = this.sky.length = this.stars.length = 0; // dalej zajmują się nimi efekty
    if (this.power) {
      this.flash(.14); fx.shake(1); play('impact'); play('carve'); play('boom'); this.G.hitstop(.14);
      fx.ring(c, great ? EMBER : BLOOD, 20, .8); fx.sphere(c, BLOOD.map((v) => v * .3), 7, .35); fx.burst(c, { n: great ? 260 : 150, color: BLOOD, speed: 26, size: .55, life: 1.1, drag: 1, up: 5 }); fx.burst(c, { n: 70, color: PAPER, speed: 12, size: .5, life: 1.6, drag: 1.5, gravity: 5, up: 6 }); fx.light(c, 0xff4a2a, 420, .6);
    } else play('deny');
    const phase = boss.phase; this.deal(this.dmg + (great ? LAST_DMG : this.power ? WEAK_LAST : 0), this.miss < 2 && this.power > 0);
    if (this.dmg && boss.phase === phase) boss.hush = Math.max(boss.hush, 8); // orkiestra dochodzi do siebie dopiero po chwili
    this.demon.molt(10); player.vel.set(0, 0, 0);
  }

  breakOut() {
    const { fx, player, boss, hud } = this.G; this.clearSky(); play('baton'); play('hurt'); fx.shake(1); fx.burst(player.center, { n: 90, color: BLOOD, speed: 16 });
    player.hp = Math.max(1, player.hp - BREAK_DMG); hud.hurt(); this.deal(this.dmg, false); boss.recoil = 0;
  }

  end() {
    const was = this.mode; super.end(); this.demon.wipe(); const { boss, player } = this.G; if (boss.muted !== undefined) boss.muted = 0; if (!was) return;
    this.facing(); boss.go?.(boss.stunned || boss.hp <= 0 ? 'kleka' : 'garda'); player.pose = null;
  }

  camera(cam) {
    if (this.mode === 'cut') { this.right.negate(); super.camera(cam); this.right.negate(); return; } // z drugiej strony kostur nie zasłania maski
    const { player, boss, time, fx } = this.G, { look } = this, t = this.t, side = (r, y) => at(this.camA, r).setY(y); let fov = 50, roll = 0; const pos = cam.position;
    if (this.mode === 'launch') { pos.copy(side(20 - ease(Math.min(1, t / .9)) * 4, 1.2 + t)); look.set(0, 2.6, 0); fov = 52; }
    else if (this.mode === 'combo') { const near = this.used ? 1 - Math.min(1, this.dashT / TURN) : 0; pos.copy(side(13.5 - near * 1.5, 2.3 + Math.sin(time * .7) * .3)); look.set(0, 2.6, 0); fov = 54 - near * 8; roll = this.swing * .12; }
    else if (this.mode === 'last') { pos.copy(side(15 - Math.min(1, this.beat) * 1.5, 1.4)); look.set(0, 2.7, 0); fov = 60 - Math.min(1, this.beat) * 8; }
    else if (this.mode === 'fall') { pos.copy(side(13.5 - t * 1.2, 1.4)); look.set(0, 2.5, 0); fov = 54 - t * 3; }
    else { // po wybuchu płynnie wraca za plecy maga
      const H = this.home, f = boss.pos.clone().sub(H).setY(0).normalize(), r = V(-f.z, 0, f.x), k = this.mode === 'slam' ? smoothstep(t, .3, AFTER) : 0;
      pos.copy(side(12.5, 2)).lerp(H.clone().addScaledVector(f, -6.8).addScaledVector(r, 1.25).setY(2.9), k); look.set(0, 2.5, 0); if (this.mode === 'broken') look.lerp(player.center, .4); look.lerp(H.clone().addScaledVector(f, 12).addScaledVector(r, 1.25).setY(2.9), k); fov = 54 + k * 11;
    }
    const s = fx.trauma ** 2 * .35; look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.5 && this.mode !== 'slam') fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.5 / cam.aspect) * 180 / Math.PI; // w wąskim oknie też widać obu
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
    for (const g of this.gashes) { g.userData.face(cam); const a = time - g.userData.born; g.material.uniforms.uTo.value = Math.min(1, .1 + a / .06); g.material.uniforms.uW.value = Math.max(.16 + Math.sin(time * 14 + g.position.x * 9) * .04, 1 - a * 3.2); }
    this.demon.trail(this.step, this.used && this.dashT < .2 || this.mode === 'fall' && t < .25);
  }
}
