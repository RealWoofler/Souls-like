import * as THREE from 'three';
import { shared } from './fx.js?v=9235cfbd';
import { play } from './audio.js?v=9235cfbd';
import { Demon, gash } from './demon.js?v=9235cfbd';
import { Chains } from './chains.js?v=9235cfbd';
import { perFrame } from './iskry.js?v=9235cfbd';

const $ = (id) => document.getElementById(id);
const DIM = [1.5, .14, .16], EMBER = [3, .75, .2], RED = [3.6, .4, .35], GREY = [.12, .08, .12];
const CUTS = 6;             // sześć cięć łączy siedem gwiazd, siódma spada
const HEIGHT = 17, R = 7.8; // wysokość walki w powietrzu i promień gwiazdozbioru
const OK_FROM = .42, GOLD_FROM = .7; // od tej części rytmu klik w ogóle się liczy i jest idealny
const MAX_MISS = 3;         // tyle pomyłek i Malgor się wyrywa
const CUT_DMG = 70, WEAK_DMG = 35, FALL_DMG = 230, WEAK_FALL = 120;
const STUN_MULT = .4;       // ogłuszony i tak dostaje podwójnie, więc bazowe obrażenia są mniejsze
const SLAM = .85;           // tyle trwa ujęcie po upadku
const CLAW_DMG = 6, BREAK_DMG = 12;
const ease = (k) => 1 - (1 - k) ** 3;

/** Tempo ładowania: super atak ma być przełomem walki, a nie czymś co pół minuty. */
const RATE = .6;
const ORBIT = 1.75, ACROSS = 2.7;               // jaki łuk oblatuje przed cięciem i jak daleko na drugą stronę wylatuje (w radianach)
const HIGH = [0, 3.4, -2.6, 4, -3, 2.4, 4.6];    // wysokości kolejnych gwiazd
const BLOOD = [3.6, .3, .22];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Czteroramienna gwiazda na niebie, zawsze zwrócona do kamery. */
export function starMesh(color, size) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 2, r = size * (i % 2 ? .2 : i % 4 ? .75 : 1.25);
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide }));
}

/** Super atak „Siedem Kaźni”: wybicie w powietrze, sześć cięć w rytm i upadek siódmej gwiazdy. Mag krąży dookoła Malgora, tnie go na wylot i jak pająk oplata łańcuchami. Reszta walki wtedy stoi. */
export class Ultimate {
  /** parts: wspólny demon i łańcuchy, gdy super atak ma kilka wersji (przejecie.js). */
  constructor(G, parts) {
    this.G = G;
    this.lines = $('speedlines').getContext('2d');
    this.look = new THREE.Vector3();
    this.sky = []; this.stars = []; this.gashes = [];
    this.demon = parts?.demon ?? new Demon(G); this.chains = parts?.chains ?? new Chains(G);
    this.reset();
  }

  reset() { this.end(); this.chains.clear(); this.G.world.setDark(0, true); this.charge = 0; }
  get active() { return !!this.mode; }

  gain(n) {
    if (this.active || this.charge >= 100) return;
    this.charge = Math.min(100, this.charge + n * RATE);
    if (this.charge >= 100) { play('ultready'); this.G.hud.attack('Siedem Kaźni gotowe: X', 2); }
  }

  /** Super atak zaczyna się od czystego stanu: mag kończy zryw, nurek, chwyt i cios, a klawisze z tej klatki już niczego nie zaczną. */
  settle() {
    const { player, spells, input } = this.G; player.stop(true); player.hurtT = 0; spells.charging = false; spells.charge = 0; spells.wish = {}; input.endFrame();
  }

  tryStart() {
    const { boss, player, orbs } = this.G;
    if (this.active || this.charge < 100 || boss.hp <= 0 || player.hp <= 0) return;
    if (boss.invuln) { this.G.hud.attack(`${boss.name} jest teraz odporny`, 1); return; }
    this.charge = 0; this.settle();
    this.direct = boss.stunned; // ogłuszony boss nie oddaje
    if (!this.direct) { boss.clearAttacks(); boss.script = null; }
    orbs.clear();

    // pod osłoną cięcia kamery ustawia obie postacie naprzeciw siebie
    const d = player.pos.clone().sub(boss.pos).setY(0);
    if (d.lengthSq() < .01) d.set(0, 0, 1);
    d.normalize();
    boss.pos.set(0, 0, 0);
    player.pos.copy(d).multiplyScalar(12); player.vel.set(0, 0, 0);
    player.grounded = true;
    boss.angle = Math.atan2(d.x, d.z);
    this.G.yaw = Math.atan2(d.x, d.z); this.G.pitch = 0;
    this.fwd = d.clone().negate();
    this.right = new THREE.Vector3(-this.fwd.z, 0, this.fwd.x);
    this.home = player.pos.clone();
    // gwiazdy leżą dookoła Malgora: każde cięcie zaczyna się po jednej jego stronie, a kończy po drugiej
    this.spin = Math.random() < .5 ? 1 : -1; this.az = Math.atan2(d.x, d.z); this.camA = this.az;
    this.prev = player.pos.clone();

    this.dmg = this.miss = this.golds = this.n = 0; this.swing = 0;
    // Malgor oddaje dwa razy, zawsze w innym momencie; pierwsze cięcie jest na wyczucie rytmu
    const order = [1, 2, 3, 4, 5].sort(() => Math.random() - .5);
    this.claws = this.direct ? [] : order.slice(0, 2);
    $('combo-stars').innerHTML = '<i></i>'.repeat(CUTS + 1);
    this.chains.clear(); this.G.world.setDark(1);
    $('hud').classList.add('cine'); $('cine').hidden = false;
    this.go('cut');
  }

  go(mode) {
    this.mode = mode; this.t = 0; this.red = false;
    const { fx, player, boss } = this.G, title = $('cine-title');
    $('combo').hidden = mode !== 'combo' && mode !== 'last';
    title.textContent = { cut: 'Siedem Kaźni', broken: `${boss.name} się wyrwał!` }[mode] || '';
    title.className = mode;
    this.from = player.pos.clone(); this.bossFrom = boss.hover;
    if (mode === 'cut') { play('ultcharge'); fx.ring(player.pos, DIM, 6, 1.2); }
    if (mode === 'launch') { play('dash'); player.grounded = false; this.hit = false; }
    if (mode === 'combo') { this.period = .95; this.addStar(0, DIM); this.beatStart(); }
    if (mode === 'last') { this.period = 1.15; this.beatStart(); play('charge'); }
    if (mode === 'fall') { play('plunge'); this.chains.yank(); this.chains.drag(); }
    if (mode === 'slam') this.slam();
    if (mode === 'broken') this.breakOut();
  }

  /** Klatka uderzenia: na ułamek sekundy obraz staje się czarno-czerwony. */
  flash(s) { this.flashT = s; $('impact').className = 'demon'; $('impact').hidden = false; }

  onSphere(a, high) { return new THREE.Vector3(Math.sin(a) * R, HEIGHT + high, Math.cos(a) * R); }
  /** Gwiazda j (0..6): tu mag wylatuje po cięciu. */
  point(j) { return this.onSphere(this.az + this.spin * (ORBIT + ACROSS) * j, HIGH[j]); }
  /** Gdzie mag jest w trakcie rytmu: oblatuje Malgora łukiem i zawisa przed następnym cięciem. */
  orbit(j, beat) {
    const s = 1 - (1 - Math.min(1, beat / .85)) ** 2, to = j < CUTS ? -HIGH[j + 1] * .75 : 0;
    return this.onSphere(this.az + this.spin * ((ORBIT + ACROSS) * j + ORBIT * s), HIGH[j] + (to - HIGH[j]) * s);
  }

  /** Cięcie na wylot; idealne zostawia trzy rany obok siebie, jak szpony. */
  slash(a, b, q) {
    const { fx, boss, camera } = this.G, d = b.clone().sub(a), mid = a.clone().lerp(b, .5);
    const off = new THREE.Vector3().crossVectors(d, camera.position.clone().sub(mid)).normalize();
    for (let i = q === 2 ? -1 : 0; i <= (q === 2 ? 1 : 0); i++) {
      const w = i ? 1.5 : q === 2 ? 2.6 : 1.9, s = off.clone().multiplyScalar(i * 1.7), m = gash(a.clone().add(s), b.clone().add(s), w, BLOOD), v = m.material.uniforms;
      fx.mesh(m, .55, (k, _, o, e) => { // błyskawicznie przecina, potem zwęża się od ogona
        v.uTo.value = Math.min(1, .05 + e.t / .09); v.uFrom.value = Math.max(0, k * 1.5 - .6) * .9; v.uW.value = (1 - k) ** .7; m.userData.face(camera);
      });
    }
    // rana zostaje na Malgorze aż do upadku
    const u = d.normalize(), c = new THREE.Vector3().copy(mid).sub(boss.center).clampLength(0, 2.2), scar = gash(u.clone().multiplyScalar(-4.6), u.clone().multiplyScalar(4.6), q === 2 ? .4 : .28, BLOOD);
    scar.userData.at = c; this.gashes.push(scar); this.sky.push(scar); this.G.scene.add(scar);
  }

  addStar(j, color) {
    const m = starMesh(color, .95), dark = starMesh([.01, .003, .012], .72), p = this.point(j);
    dark.position.z = .02; m.add(dark); // czarny kolec z żarzącym się brzegiem, o który zaczepione są łańcuchy
    m.position.copy(p); this.G.scene.add(m);
    this.stars.push({ m, p }); this.sky.push(m);
  }

  beatStart() {
    this.beat = 0; this.used = false; this.dashT = 0;
    this.chains.trail(this.point(this.n)); // od gwiazdy, w której właśnie jest, ciągnie nowy łańcuch
    this.red = this.mode === 'combo' && this.claws.includes(this.n);
    this.claw = this.spin; // ta łapa, w której stronę mag leci
    $('combo-key').textContent = this.red ? 'PPM' : 'LPM';
    $('combo-hint').textContent = this.red ? 'Odbij łapę: prawy przycisk' : this.mode === 'last' ? 'Siódma kaźń: spadnij!' : 'Tnij, gdy pierścień jest złoty';
  }

  /** Ocena kliknięcia: 2 idealnie, 1 za wcześnie, 0 pudło. */
  judge(input) {
    const cut = input.pressed('Mouse0', 'Space'), block = input.pressed('Mouse2', 'KeyF');
    if (cut || block) return block !== this.red || this.beat < OK_FROM ? 0 : this.beat >= GOLD_FROM ? 2 : 1;
    return this.beat >= 1 ? 0 : null;
  }

  update(dt) {
    const { G } = this, { fx, player, boss, input } = G;
    this.t += dt;
    const t = this.t, pos = player.pos;
    player.castT = .3; player.iframes = 1;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) $('impact').hidden = true;
    const grown = { cut: 0, launch: Math.min(1, t / .6), combo: 1, last: 1, fall: 1, slam: Math.max(0, 1 - t / SLAM), broken: Math.max(0, 1 - t / .4) }[this.mode];
    this.demon.fly(dt, grown, this.wings(t));
    this.swing += (0 - this.swing) * (1 - Math.exp(-5 * dt));

    if (this.mode === 'cut') {
      // energia spływa do kostura
      const tip = player.staffTip();
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * 7, r = 2 + Math.random() * 2, y = Math.random() * 3;
        fx.mesh(new THREE.Mesh(shared('iskra', () => new THREE.OctahedronGeometry(.05)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...DIM) })), .4,
          (k, _, m) => m.position.set(tip.x + Math.cos(a + k) * r * (1 - k), tip.y + (y - 1.5) * (1 - k), tip.z + Math.sin(a + k) * r * (1 - k)));
      }
      if (t > 1.2) this.go('launch');
    } else if (this.mode === 'launch') this.launch(t, dt);
    else if (this.mode === 'combo' || this.mode === 'last') this.combo(dt, input);
    else if (this.mode === 'fall') this.fall(t, dt);
    else if (this.mode === 'slam') {
      // odbija się od Malgora, ląduje tam, skąd wystartował, i od razu wraca do walki
      const k = Math.min(1, t / (SLAM * .85));
      pos.lerpVectors(this.from, this.home, k).setY(this.from.y * (1 - k) + Math.sin(k * Math.PI) * 4);
      player.pose = k < 1 ? { x: k * Math.PI * 2, z: 0, arm: .3 } : null; player.grounded = k >= 1;
      if (t > SLAM) { this.end(); return; }
    } else if (this.mode === 'broken') {
      const k = Math.min(1, t / .7);
      pos.lerpVectors(this.from, this.home, k).setY(this.from.y * (1 - k * k));
      player.pose = k < 1 ? { x: 1.1, z: k * 5, arm: 1.6 } : null; player.grounded = k >= 1;
      this.lift(THREE.MathUtils.lerp(this.bossFrom, 5.2, ease(Math.min(1, t / 1))));
      if (t > 1.25) { this.end(); return; }
    }
    player.center.copy(pos); player.center.y += 1;
    // prędkość liczy się tylko po to, żeby powiewał materiał
    if (!player.grounded && dt) player.vel.copy(pos).sub(this.prev).multiplyScalar(.6 / dt).clampLength(3, 14);
    this.prev.copy(pos);
    this.follow(dt);
    this.moveHands();
    this.drawLines();
  }

  /** Co mają robić skrzydła w danej chwili. */
  wings(t) {
    const tuck = { open: .12, back: .75, amp: 0, lift: .1 }, flare = { open: 1.1, back: -.35, amp: 0, lift: .25 };
    if (this.mode === 'launch') return t < .55 ? tuck : { amp: 1.1, rate: 2.2, lift: .2 };
    if (this.mode === 'fall') return tuck;
    if (this.mode === 'slam') return flare;
    if (this.mode === 'broken') return { open: .6, amp: .9, rate: 3.2, lift: .5 };
    if (this.mode === 'last') return { amp: 1.35, rate: 2.1, lift: .2 };
    if (this.used) return this.dashT < .13 ? tuck : flare;                                    // na wylot złożone, po drugiej stronie hamują
    return this.beat < .55 ? { amp: .55, rate: 1.7, lift: .15 } : { open: 1.05, back: .35, amp: .15, rate: 1.2, lift: .5 }; // krąży, a potem unosi je do zamachu
  }

  /** Kamera krąży razem z magiem tak, żeby zawsze było widać go z boku Malgora, nigdy za nim. */
  follow(dt) {
    const { player, boss } = this.G, a = Math.atan2(player.pos.x, player.pos.z), rel = wrap(a - this.camA), d = Math.abs(rel), s = Math.sign(rel) || this.spin;
    if (this.mode !== 'combo' && this.mode !== 'last') return;
    const move = this.mode === 'last' ? this.spin * .35 * dt : (d > 1.25 ? d - 1.25 : d < .7 ? d - .7 : 0) * s * (1 - Math.exp(-5 * dt));
    this.camA = wrap(this.camA + move);
    if (this.mode === 'combo') boss.angle += wrap(a - boss.angle) * (1 - Math.exp(-(2.6 - this.chains.bound * .17) * dt)); // Malgor próbuje za nim nadążyć, ale łańcuchy trzymają coraz mocniej
    for (const g of this.gashes) { g.position.copy(boss.center).add(g.userData.at); g.material.uniforms.uW.value = .75 + Math.sin(this.G.time * 14 + g.userData.at.x * 9) * .2; }
  }

  /** Obraca maga w stronę d. */
  faceTo(d) { if (d.x || d.z) this.G.yaw = Math.atan2(-d.x, -d.z); }

  lift(y) { const b = this.G.boss; b.hover = b.hoverTo = y; }

  launch(t, dt) {
    const { player, boss, fx } = this.G, C = new THREE.Vector3(0, 0, 0).addScaledVector(this.fwd, -4.4);
    if (t < .2) {
      player.pos.lerpVectors(this.from, C, (t / .2) ** 2);
      player.pose = { x: -.6, z: 0, arm: -.2 };
      fx.burst(player.center, { n: perFrame(4, dt), color: DIM, speed: 2, size: .6, life: .4, spread: 1 });
      return;
    }
    if (!this.hit) {
      this.hit = true;
      this.flash(.07); this.G.hitstop(.1); fx.shake(.9); play('stagger');
      fx.ring(boss.pos, DIM, 14, .6); fx.burst(boss.center, { n: 90, color: DIM, speed: 16, up: 14, life: .9 });
      fx.light(boss.center, 0xff2a1c, 600, .5);
    }
    const k = Math.min(1, (t - .2) / .75);
    this.lift(THREE.MathUtils.lerp(this.bossFrom, HEIGHT, ease(k)));
    boss.tilt.x = -k * .5; boss.mouthTo = .4;
    const to = this.orbit(0, 0); to.y -= 1;
    player.pos.lerpVectors(C, to, ease(k));
    player.pose = { x: 0, z: 0, y: k * Math.PI * 4, arm: 2.6 };
    fx.burst(new THREE.Vector3(0, boss.hover - 4, 0), { n: perFrame(3, dt), color: DIM, speed: 3, size: .6, life: .5, spread: 4 });
    if (k >= 1) { this.demon.molt(8); this.go('combo'); }
  }

  combo(dt, input) {
    const { fx, player, boss } = this.G, last = this.mode === 'last';
    boss.tilt.x *= Math.exp(-3 * dt); boss.tilt.z *= Math.exp(-3 * dt);
    this.lift(HEIGHT + Math.sin(this.t * 2) * .3);

    if (this.used) { // przelot przez Malgora na drugą stronę
      this.dashT += dt;
      const k = Math.min(1, this.dashT / .15), a = this.cutFrom, b = this.cutTo;
      player.pos.lerpVectors(a, b, ease(k)); player.pos.y -= 1;
      this.faceTo(b.clone().sub(a));
      player.pose = { x: -1.25 * (1 - k * .5), z: -this.spin * .5, y: this.spin * k * Math.PI * 2, arm: 1.5 - k * 1.3, twist: .8 };
      fx.burst(player.center, { n: perFrame(7, dt), color: BLOOD, speed: 2.5, size: .7, life: .4, spread: .8 });
      if (this.dashT >= .3) {
        this.n++;
        if (this.miss >= MAX_MISS) return this.go('broken');
        this.period = Math.max(.66, this.period * .93);
        if (this.n === CUTS) this.go('last'); else this.beatStart();
      }
    } else {
      this.beat += dt / this.period;
      if (last) { // wznosi się prosto nad Malgora i składa do spadania
        const k = Math.min(1, this.beat / .6), s = k * k * (3 - 2 * k);
        player.pos.lerpVectors(this.from, new THREE.Vector3(0, HEIGHT + 9.5, 0).addScaledVector(this.fwd, -1), s);
        player.pose = { x: .25, z: 0, y: this.spin * s * Math.PI * 2, arm: 2.9 };
        fx.burst(player.staffTip(), { n: perFrame(3, dt), color: EMBER, speed: 4, size: .5, life: .4 });
      } else {
        const p = this.orbit(this.n, this.beat), hang = Math.min(1, this.beat / .85);
        player.pos.copy(p); player.pos.y += this.demon.bob * .28 - 1;
        this.faceTo(boss.center.clone().sub(p));
        player.pose = { x: -.35 * (1 - hang), z: this.spin * .75 * (1 - hang), y: 0, arm: .6 + hang * 1.7, twist: -.75 * hang * hang }; // w locie kładzie się na bok, potem bierze zamach
        fx.burst(player.center, { n: perFrame(2, dt), color: BLOOD, speed: 1, size: .5, life: .6, spread: .6 });
      }
      const q = this.judge(input);
      if (q !== null) { if (last) { this.power = q; this.mark(6, q); this.go('fall'); return; } this.cut(q); }
    }

    const ring = $('combo-ring'), gold = !this.used && this.beat >= GOLD_FROM;
    ring.style.transform = `scale(${this.used ? 1 : 3 - 2 * Math.min(1, this.beat / .85)})`;
    ring.className = this.used ? 'used' : gold ? 'gold' : this.red ? 'red' : '';
    $('combo').classList.toggle('red', this.red);
  }

  mark(j, q) { $('combo-stars').children[j].className = ['miss', 'on', 'gold'][q]; }

  cut(q) {
    const { fx, player, boss, hud } = this.G, a = this.cutFrom = this.orbit(this.n, this.beat), b = this.cutTo = this.point(this.n + 1);
    const color = [GREY, DIM, EMBER][q], mid = a.clone().lerp(b, .5), side = this.spin;
    this.used = true;
    this.addStar(this.n + 1, color); this.mark(this.n, q);
    $('combo-ring').animate([{ filter: 'brightness(3)' }, { filter: 'none' }], 180);
    if (!q) {
      this.miss++; play('deny'); this.chains.snap();
      if (this.red) { // łapa dosięgła maga
        player.hp = Math.max(1, player.hp - CLAW_DMG); hud.hurt(); play('hurt'); fx.shake(.6);
        fx.burst(a, { n: 40, color: RED, speed: 12 });
      }
      return;
    }
    if (q === 2) this.golds++;
    this.dmg += q === 2 ? CUT_DMG : WEAK_DMG;
    if (this.red) { play('thud'); fx.sphere(a, [.7, .07, .06], 2.6, .25); }
    this.chains.trail(a); this.chains.bind(b.clone().sub(a), q === 2); play('chain');
    this.slash(a, b, q); play('carve'); play('star', this.n);
    boss.flash = q === 2 ? .6 : .4; boss.recoil = Math.min(1, boss.recoil + .5);
    boss.tilt.z = -side * (q === 2 ? .6 : .3); boss.tilt.x = (b.y > a.y ? -1 : 1) * .3;
    this.swing = side * (q === 2 ? 1 : .5);
    fx.burst(mid, { n: q === 2 ? 90 : 40, color: BLOOD, speed: 20, size: .5, life: .7, gravity: 14 });
    fx.light(mid, q === 2 ? 0xff8050 : 0xff4433, 200, .3); fx.shake(q === 2 ? .4 : .2);
    if (q === 2) this.G.hitstop(.05);
  }

  /** Siódma gwiazda: mag i cały gwiazdozbiór spadają na Malgora i wbijają go w arenę. */
  fall(t, dt) {
    const { player, boss, fx } = this.G, D = .55, k = Math.min(1, t / D);
    const hit = .3, drop = Math.max(0, (k - hit) / (1 - hit));
    this.chains.pull = k * 1.6; // łańcuchy wbijają się w arenę trochę przed nim
    this.lift(THREE.MathUtils.lerp(this.bossFrom, 2.6, drop * drop));
    const top = boss.hover + 3.2, q = Math.min(1, k / hit);
    player.pos.lerpVectors(this.from, new THREE.Vector3(0, top, 0).addScaledVector(this.fwd, -2), q * q);
    if (k > hit) { player.pos.y = top; boss.tilt.x = .5 * drop; }
    if (q >= 1 && this.power >= 0 && !this.fallHit) { this.fallHit = true; play('sever'); fx.shake(.7); boss.flash = 1; this.G.hitstop(.08); fx.sphere(player.pos, EMBER, 5, .25); }
    player.pose = { x: -.5, z: 0, y: 0, arm: -.4 };
    for (const s of this.stars) s.m.position.lerpVectors(s.p, boss.center, Math.max(0, k * 1.3 - .3) ** 2);
    for (const g of this.gashes) g.position.copy(boss.center).add(g.userData.at);
    fx.burst(player.center, { n: perFrame(10, dt), color: this.power === 2 ? EMBER : DIM, speed: 4, up: 10, size: .9, life: .5, spread: 2.5 });
    if (k >= 1) this.go('slam');
  }

  slam() {
    const { fx, boss } = this.G, great = this.power === 2, c = great ? EMBER : DIM;
    this.clearSky(); this.fallHit = false; this.faceTo(this.fwd); boss.angle = this.az;
    this.G.arena.starfall(c, great ? 1 : this.power ? .8 : .6, this.home.clone().multiplyScalar(1.3));
    this.flash(.14); fx.shake(1); play('impact'); play('boom'); this.G.hitstop(.14);
    const at = new THREE.Vector3(0, 1.5, 0);
    fx.sphere(at, c.map((v) => v * .3), 11, .4); fx.ring(at, c, 30, .9); fx.ring(at, DIM, 18, .6);
    fx.burst(at, { n: 320, color: c.map((v) => v * .7), speed: 34, size: .6, life: 1.3, drag: 1, up: 6 });
    fx.light(new THREE.Vector3(0, 4, 0), great ? 0xff5a20 : 0xff2a1c, 500, .7);
    for (let i = 0; i < 7; i++) { // siedem słupów żaru w miejscach, gdzie spadły gwiazdy
      const a = i / 7 * Math.PI * 2, m = new THREE.Mesh(shared('slup', () => new THREE.CylinderGeometry(.35, .35, 26, 10, 1, true).translate(0, 13, 0)),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.set(Math.sin(a) * 9, 0, Math.cos(a) * 9);
      fx.mesh(m, .8, (k) => { m.scale.set(1 - k, 1, 1 - k); m.material.opacity = .45 * (1 - k); });
    }
    this.chains.pull = 1; this.chains.pinned = true; this.chains.yank();
    boss.center.set(0, 2.6, 0);
    this.deal(this.dmg + (great ? FALL_DMG : this.power ? WEAK_FALL : 0), this.miss < 2 && this.power > 0);
    this.lift(2.6); boss.hoverTo = boss.hp > 0 ? 3.3 : 5.2;
  }

  deal(dmg, stun) {
    const { boss } = this.G, phase = boss.phase;
    if (!dmg) return;
    boss.mouth = 0; // bez premii za otwartą paszczę
    boss.hurt(dmg * (this.direct ? STUN_MULT : 1), boss.center, { big: true, source: 'ult' });
    if (stun && boss.hp > 0 && boss.phase === phase && !boss.stunned) boss.addPoise(1e6);
  }

  /** Za dużo pomyłek: zostają obrażenia z udanych cięć, ale mag spada. Nigdy nie zabija. */
  breakOut() {
    const { fx, player, boss, hud } = this.G;
    this.clearSky(); this.chains.burst();
    play('roar'); play('hurt'); fx.shake(1); fx.burst(player.center, { n: 120, color: RED, speed: 16 });
    player.hp = Math.max(1, player.hp - BREAK_DMG); hud.hurt();
    this.deal(this.dmg, false);
    boss.mouthTo = 1;
  }

  /** W powietrzu łapy lecą razem z Malgorem; przy czerwonym pierścieniu jedna bierze zamach na maga. */
  moveHands() {
    const { boss, player } = this.G, air = boss.hover > 6;
    for (const h of boss.hands) {
      if (!air) { h.over = null; continue; }
      const s = Math.sin(boss.angle), c = Math.cos(boss.angle), side = new THREE.Vector3(c * h.sx, 0, -s * h.sx);
      const p = new THREE.Vector3(s * 1.2, boss.hover - 1.6, c * 1.2).addScaledVector(side, 6.6);
      const mine = this.red && this.claw === h.sx;
      let size = 1;
      if (mine && !this.used) {
        const k = THREE.MathUtils.clamp((this.beat - .45) / .5, 0, 1);
        if (k <= 0) { p.y += this.beat * 5; p.addScaledVector(side, this.beat * 4); } // zamach
        else p.lerp(player.center, k * .85);
        size = 1.35;
      }
      h.over = { x: p.x, y: p.y, z: p.z, size };
    }
  }

  clearSky() {
    for (const m of this.sky) this.G.fx.dispose(m);
    this.sky.length = this.stars.length = this.gashes.length = 0;
  }

  end() {
    const was = this.mode;
    this.mode = null; this.flashT = 0; this.red = false; this.fallHit = false;
    this.clearSky(); this.demon.show(0); this.G.world.setDark(0); $('impact').className = '';
    $('hud').classList.remove('cine');
    for (const id of ['cine', 'impact', 'combo']) $(id).hidden = true;
    if (!was) return;
    const { player, boss, camera } = this.G;
    player.pose = null; player.castT = 0; player.iframes = 1.2;
    player.pos.copy(this.home); player.vel.set(0, 0, 0); player.grounded = true;
    this.G.yaw = Math.atan2(this.home.x, this.home.z); this.G.pitch = 0;
    for (const h of boss.hands) h.over = null;
    boss.tilt.set(0, 0, 0); boss.mouthTo = boss.stunned ? 1 : 0; boss.hoverTo = boss.stunned || boss.last === 'stagger' ? 3.3 : 5.2;
    camera.fov = 65; camera.updateProjectionMatrix();
    if (!boss.script) { boss.last = null; boss.idle = 1; }
  }

  camera(cam) {
    const { player, boss, time, fx } = this.G, { fwd, right, look } = this, t = this.t, p = player.pos, pos = cam.position;
    let fov = 55, roll = 0;
    if (this.mode === 'cut') {
      player.glow.intensity = 1.5; // z tak bliska światło kostura prześwietla twarz
      pos.copy(p).addScaledVector(fwd, 3.3 - t * .5).addScaledVector(right, 1.5 - t * .7).setY(1.35 + t * .2);
      look.copy(p).setY(2.36); fov = 46 - ease(Math.min(1, t / .9)) * 9; // najazd na ogień z karku, obok świeci kamień w kosturze
    } else if (this.mode === 'launch') { // z ziemi w górę, za lecącym Malgorem
      const k = ease(THREE.MathUtils.clamp((t - .2) / .75, 0, 1));
      pos.set(0, 1.2 + k * 11, 0).addScaledVector(fwd, -17 - k * 2).addScaledVector(right, 7 * (1 - k));
      look.copy(boss.center).lerp(player.center, .25); fov = 62;
    } else if (this.mode === 'combo' || this.mode === 'last') {
      const last = this.mode === 'last', k = last ? ease(Math.min(1, t / .8)) : 0;
      const D = 18 + k * 5, s = Math.sin(this.camA), c = Math.cos(this.camA);
      pos.set(s * D, HEIGHT + 2.6 - k * 7 + Math.sin(time * .8) * .6, c * D);
      look.set(0, HEIGHT - .4 + k * 5.5, 0).lerp(player.center, last ? .12 : .26);
      roll = this.swing * .16 + this.spin * .04; fov = 60 + k * 8 - Math.abs(this.swing) * 7;
    } else if (this.mode === 'fall') {
      pos.set(0, 3 + (1 - Math.min(1, t / .5)) * 12, 0).addScaledVector(fwd, -20).addScaledVector(right, 8);
      look.copy(boss.center); fov = 66;
    } else if (this.mode === 'slam') { // tuż nad ziemią, a potem płynnie za plecy maga, dokładnie tam, gdzie kamera jest w walce
      const k = THREE.MathUtils.smoothstep(t, .15, SLAM), H = this.home;
      pos.set(0, 1.4, 0).addScaledVector(fwd, -19).addScaledVector(right, 11).lerp(look.copy(H).addScaledVector(fwd, -6.8).addScaledVector(right, 1.25).setY(2.9), k);
      const far = H.clone().addScaledVector(fwd, 12).addScaledVector(right, 1.25).setY(2.9);
      look.set(0, 3.2, 0).lerp(far, k); fov = 65;
    } else {
      pos.set(0, 5, 0).addScaledVector(fwd, -21 - t * 2).addScaledVector(right, 9);
      look.copy(boss.center).lerp(player.center, .3); fov = 62;
    }
    const s = fx.trauma ** 2 * .35;
    look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.4 && this.mode !== 'cut') fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI; // w wąskim oknie też widać cały gwiazdozbiór
    cam.fov = fov; cam.updateProjectionMatrix();
    cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
    for (const g of this.gashes) g.userData.face(cam);
    for (const s of this.stars) { s.m.quaternion.copy(cam.quaternion); s.m.scale.setScalar(1 + Math.sin(time * 6 + s.p.y) * .12); }
  }
  /** Linie prędkości rysowane od krawędzi do środka, zmieniane co kilka klatek jak w animacji rysowanej. */
  drawLines() {
    if (this.G.time - (this.lineT ?? -1) < .06) return;
    this.lineT = this.G.time;
    const g = this.lines, c = g.canvas, w = c.width = innerWidth, h = c.height = innerHeight, R = Math.hypot(w, h) / 2;
    const inner = { cut: .5, launch: .55, fall: .42, slam: .5 }[this.mode] ?? .78;
    g.fillStyle = this.mode === 'broken' || this.red ? 'rgba(255,90,70,.6)' : 'rgba(96,6,16,.6)';
    g.beginPath();
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.283, q = .004 + Math.random() * .012, r = R * (inner + Math.random() * .35);
      g.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
      g.lineTo(w / 2 + Math.cos(a - q) * R * 1.1, h / 2 + Math.sin(a - q) * R * 1.1);
      g.lineTo(w / 2 + Math.cos(a + q) * R * 1.1, h / 2 + Math.sin(a + q) * R * 1.1);
    }
    g.fill();
  }
}
