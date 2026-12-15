import * as THREE from 'three';
import { toon, seeThrough, VEIL } from './toon.js?v=55cc4fed';
import { ARENA_R } from './world.js?v=55cc4fed';
import { SPELLS, vortexMesh, suction, fallingRock, meteorImpact } from './spells.js?v=55cc4fed';
import { play } from './audio.js?v=55cc4fed';
import { lane, shared } from './fx.js?v=55cc4fed';
import { geyser } from './zywa_arena.js?v=55cc4fed';
import { cutting } from './ciecie.js?v=55cc4fed';
import { stolen } from './kradzione.js?v=55cc4fed';

const HOT = [4.5, .7, .5], ORANGE = [4.5, 1.8, .4], TOXIC = [3.6, .5, 3.4];
const GOLDEN = [2.4, 1.5, .15]; // złoty znacznik = po uderzeniu ruszy jeszcze fala
const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

/** Nowy atak = nowy generator w klasie + wpis tutaj (from = od której fazy). */
export const ATTACKS = {
  slam: { text: 'Fale głodu: skacz!', from: 1 },
  spiral: { text: 'Spirala pożarcia', from: 1 },
  laser: { text: 'Spojrzenie otchłani: skacz nad promieniem!', from: 1 },
  rain: { text: 'Deszcz odłamków: skacze i wybija skały!', from: 1 },
  charge: { text: 'Szarża: celuje do ostatniej chwili, uskocz po błysku!', from: 1 },
  fists: { text: 'Pięści kolosa', from: 1 },
  breath: { text: 'Wdech: wciąga cię, uciekaj z czerwonego!', from: 1 },
  clap: { text: 'Klaśnięcie: zejdź z pasa i skacz!', from: 1 },
  rake: { text: 'Rozdarcie: stań między szponami!', from: 2 },
  grab: { text: 'Chwyt: jedna łapa goni, druga odcina drogę!', from: 2 },
  walls: { text: 'Ściany głodu: znajdź lukę!', from: 2 },
};
/** Progi życia, przy których zaczyna się kolejna faza. */
export const PHASES = [1, .66, .33];
// Późniejsze fazy są trudniejsze przez nowe ataki, a nie przez nakładanie wszystkiego naraz
const TEMPO = [.82, .74, .66], HARASS = [3.8, 3.4, 3];
/** Ile ataków łączy jednym ciągiem, zanim się zadyszy i da okno na atak. */
const COMBO = [4, 5, 6], REST = [1.5, 1.4, 1.3];
/**
 * Ogłuszenie to nagroda, a nie stan, w którym Malgor spędza walkę: po każdym przez TOUGH sekund
 * prawie nie traci równowagi (pasek szarzeje), a kolejne wymaga więcej trafień.
 */
const STUN = { poise: 260, grow: 1.3, time: 3.4, dmg: 1.5 }, TOUGH = 15;
/** Co wybiera chętniej, gdy gracz trzyma się daleko albo blisko. */
const FAR = ["charge", "walls", "breath", "grab", "clap"], NEAR = ["breath", "slam", "fists", "rake"];
/**
 * Nawyki gracza, które Malgor zapamiętuje na początku nowej fazy: najwyżej jeden naraz,
 * zawsze pokazany na ekranie, a ogłuszenie wybija mu go z głowy.
 */
const LESSONS = {
  side: "uciekasz wciąż w tę samą stronę",
  far: "trzymasz się daleko",
  bolt: "polegasz na zwykłych strzałach",
  parry: "odbijasz wszystko tarczą",
};
/** Skradzione zaklęcia są zawsze groźniejsze od oryginałów: każde dostaje własną sztuczkę (metody cast_<id>). */
const STOLEN = {
  chain: 'Klatka piorunów: prąd strzela tam, dokąd biegniesz!',
  hole: 'Głodna otchłań: zjada strzały i nimi pluje!',
  meteor: 'Rozbite słońce: uważaj na odłamki!',
  cut: 'Cięcie Ciszy: zejdź z linii!',
  spears: 'Las włóczni: wyrywają się i polują na ciebie!',
  shade: 'Sobowtór: cienie oddają ciosy, bij w tego z kryształami!',
  pact: 'Krwawy szał: krew tryska przed tobą, ale łatwiej go zranić!',
};
/** W trakcie tych ataków karze zryw uderzeniem w miejsce lądowania. */
const READS_DASH = ["fists", "rain", "cast", "slam", "spiral"];
/** W trakcie tych ataków (i między atakami) potrafi uskoczyć przed meteorem. */
const CAN_EVADE = ["rain", "fists", "cast"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
/** Tylko w trakcie tych ataków mogą lecieć dodatkowe strzały. */
const VOLLEY_OK = ["slam", "charge"];
/** Spokojne chwile, w których odłamek spada tam, gdzie gracz idzie: nie da się stać i ładować strzałów. */
const SNIPE_OK = ["guard", "hookshot"];
/** Duety, z każdą fazą częstsze: do ataku dochodzi jedno, zawsze to samo i oznaczone utrudnienie. [co, po ilu s, co ile s] */
const DUETS = { walls: ["wave", 1.8, 2.6], rake: ["volley", 1.2, 2.4], spiral: ["snipe", 1.3, 1.1], laser: ["snipe", 1.8, 1.2], clap: ["volley", 1.3, 2.2], fists: ["volley", 1.4, 2] };
/** Zmyłki: tylko od fazy II, najwyżej tyle na fazę, z szansą przy każdym ataku. Udaje ataki o wyraźnej pozie. */
const FEINTS = [0, 1, 2], FEINT_CHANCE = .22, FAKES = ['slam', 'charge', 'fists'];
const DUET_CHANCE = [.35, .8, 1];
/** Przy tych zaklęciach na ziemi i tak dużo się dzieje, więc zrywu już nie karze. */
const stolenLoud = { chain: 1, pact: 1, cut: 1, spears: 1, shade: 1 };

/** Ślad po czterech pazurach wzdłuż pasa; uF = dokąd doszła łapa (0..1), uK = gaśnięcie. */
export function clawMarks(w, len) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { uF: { value: 0 }, uK: { value: 0 }, uL: { value: len } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uF, uK, uL; varying vec2 vUv;
      void main(){
        float v = 1. - vUv.y, z = v * uL; if (v > uF) discard;
        float n = floor(vUv.x * 4.), d = abs(fract(vUv.x * 4.) - .5 + .05 * sin(z * 2.1 + n * 4.) + .03 * sin(z * 6.7 + n));
        float w = (.30 + .05 * sin(z * 4.3 + n * 2.)) * (1. - uK) * smoothstep(0., .04, uF - v);
        if (d > w) discard;
        vec3 c = d < w * .72 ? vec3(.02, .0, .01) : mix(vec3(1.5, .20, .07), vec3(.5, .03, .02), uK);
        gl_FragColor = vec4(c, 1.); }`,
  }));
}

export class Boss {
  constructor(G) {
    this.G = G;
    this.maxHp = 8000;
    this.radius = 4;
    this.pos = new THREE.Vector3();
    this.center = new THREE.Vector3();
    this.tilt = new THREE.Vector3(); // przechył od ciosów w super ataku
    this.past = {}; // ostatnia wersja każdego ataku
    this.lost = new Set(); this.grown = new Map(); // ucięte rogi i ich całe siatki
    this.copies = []; this.marks = []; this.bones = []; this.rage = 0;
    this.build();
    this.reset();
  }

  // ---------- to, czym bossowie się różnią (drugi: dyrygent.js)
  get name() { return 'Malgor'; }
  get title() { return 'Malgor, Pożeracz Zaklęć'; }
  get attacks() { return ATTACKS; }
  /** Progi życia kolejnych faz. */
  get limits() { return PHASES; }
  get score() { return 'fight'; }
  get body() { return 4; }
  get girth() { return 4.5; }
  hide(on = true) { for (const o of [this.mesh, this.loot, ...this.hands.map((h) => h.h), ...this.ghosts]) o.visible = !on; }

  /** Składa Malgora z części modelu; nazwy obiektów i materiałów nadaje modele/malgor.py. */
  build() {
    const g = this.mesh = new THREE.Group();
    const rock = toon({ color: 0x7d5a9c }), dark = toon({ color: 0x33284f }), bone = toon({ color: 0xbfa985, hatch: true });
    const maska = toon({ color: 0xb8a78a, hatch: true }), zloto = toon({ color: 0xb87a24 }), krew = toon({ color: 0x7a0c1a }), tusz = new THREE.MeshBasicMaterial({ color: 0x0a0610 });
    this.rocks = [rock, dark, maska];
    this.eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, .5) });
    this.coreMat = toon({ color: 0x2a0610, emissive: 0xff2436, emissiveIntensity: 1.8, flatShading: true });
    const mats = { rock, dark, bone, eye: this.eyeMat, core: this.coreMat, maska, zloto, krew, tusz };
    this.upper = new THREE.Group(); this.lower = new THREE.Group();
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), this.coreMat);
    this.core.position.set(0, -.35, -.2);
    g.add(this.core, this.upper, this.lower);
    // pożarte zaklęcia krążą wokół rdzenia; widać je, gdy otwiera paszczę
    const gem = new THREE.CylinderGeometry(0, .3, .75, 6).translate(0, .375, 0), tip = new THREE.CylinderGeometry(.3, 0, .5, 6).translate(0, -.25, 0);
    this.hoard = Array.from({ length: 9 }, (_, i) => {
      const m = new THREE.Mesh(gem, new THREE.MeshBasicMaterial());
      m.add(new THREE.Mesh(tip, m.material)); m.scale.setScalar(.8 + (i * 7 % 5) * .12); g.add(m);
      return { m, id: '', color: new THREE.Color(), a: i / 9 * Math.PI * 2, y: (i * 5 % 9) / 9 - .75, heat: 0 };
    });
    this.fill(SPELLS.slice(0, 3)); this.halo = new THREE.Group(); g.add(this.halo);
    this.mask = [0, 1, 2].map(() => new THREE.Group()); this.upper.add(...this.mask); // 1 odpada w fazie II, 2 w fazie III

    this.shards = [];
    const hand = new THREE.Group();
    for (const o of [...this.G.models.malgor.children]) {
      o.traverse((m) => { if (m.isMesh) { m.material = mats[m.material.name]; m.castShadow = m.material !== this.eyeMat; } });
      if (o.name.startsWith('hand_')) { hand.add(o); continue; }
      if (o.name.startsWith('halo_')) { this.halo.position.copy(o.position); o.position.set(0, 0, 0); this.halo.add(o); continue; }
      if (o.name.startsWith('maska')) { this.mask[+o.name[5]].add(o); continue; }
      const low = o.name.startsWith('lower_') || o.name.startsWith('shardL_');
      (low ? this.lower : this.upper).add(o);
      if (o.name.startsWith('shard')) this.shards.push({ m: o, dir: o.position.clone().normalize(), r: o.position.length(), ph: Math.random() * 6 });
    }
    this.shards.sort(() => Math.random() - .5);

    this.hands = [-1, 1].map((sx) => {
      const h = new THREE.Group(), model = hand.clone();
      model.scale.set(sx * 1.15, 1.15, 1.15); // model to prawa dłoń, lewa jest jej odbiciem
      h.add(model); h.rotation.order = 'YXZ';
      this.G.scene.add(h);
      return { h, sx, pos: new THREE.Vector3(), lift: 0, over: null };
    });
    for (const o of [g, ...this.hands.map((h) => h.h)]) o.traverse((m) => { if (m.isMesh) seeThrough(m.material); });
    // widmowe łapy do Rozdarcia: po jednej na każdy pas, którego nie tną prawdziwe dłonie
    const shade = toon({ color: 0x241538, emissive: 0x3a0614 }), ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .5, .25) });
    this.ghosts = Array.from({ length: 10 }, (_, i) => {
      const h = new THREE.Group(), model = hand.clone(); model.scale.set(i % 2 ? 1.15 : -1.15, 1.15, 1.15);
      model.traverse((m) => { if (m.isMesh) { m.material = m.material === bone || m.material === this.eyeMat ? ember : shade; m.castShadow = false; } });
      h.rotation.order = 'YXZ'; h.visible = false; h.add(model); this.G.scene.add(h);
      return h;
    });
    this.glow = new THREE.PointLight(0xff3040, 60, 30, 1.6);
    g.add(this.glow);
    this.G.scene.add(g);

    // skradziony spell krąży wokół bossa jako świecący kryształ
    this.loot = new THREE.Mesh(new THREE.OctahedronGeometry(.6), new THREE.MeshBasicMaterial());
    this.G.scene.add(this.loot);
  }

  /** Kryształy w paszczy mają kolory zaklęć, które gracz zabrał na walkę. */
  fill(spells) { this.hoard.forEach((s, i) => { const q = spells[i % spells.length]; s.id = q.id; s.color.set(q.color).offsetHSL(0, .2, -.22); }); }

  reset() {
    this.clearAttacks(); this.regrow();
    this.hp = this.maxHp;
    this.phase = 1;
    this.poise = 0; this.maxPoise = STUN.poise; this.poiseT = 0; this.toughT = 0;
    this.stunned = false; this.invuln = false;
    this.stolen = null; this.castCd = 0; this.stealCd = 12;
    this.harassT = 4; this.duet = null; this.cueT = 0; this.feints = 0; this.tilt.set(0, 0, 0);
    this.lesson = null; this.forgetHabits(); this.G.hud.lesson("");
    this.combo = COMBO[0]; this.evade = null; this.evadeCd = 0; this.guardCd = 8; this.readCd = 0;
    this.pos.set(0, 0, 0); this.roam = { x: 0, z: 0 };
    this.angle = 0;
    this.hover = 5.2; this.hoverTo = 5.2;
    this.mouth = 0; this.mouthTo = 0;
    this.flash = 0; this.spread = 0; this.spreadTo = 0; this.recoil = 0;
    this.script = null; this.last = null; this.bag = [];
    this.idle = 1.4;
    this.mesh.visible = true;
    for (const s of this.shards) s.m.visible = true;
    for (const h of this.hands) { h.h.visible = true; h.pos.set(h.sx * 6, 3.5, 1); }
    this.center.set(0, this.hover, 0);
    this.G.hud.attack('');
    this.G.world.setMood(0);
    this.animate(0);
  }

  clearAttacks() {
    this.endBeam(); this.endVortex(); this.endHook(); this.endNet(); this.endStolen(); this.evade = null;
    this.waves = []; this.drops = []; this.guarding = false; this.G.player.held = null;
    for (const h of this.hands) { h.lift = 0; h.over = null; }
    for (const g of this.ghosts) g.visible = false;
    this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0; this.tilt.set(0, 0, 0);
  }

  // ---------- obrażenia, równowaga, fazy
  hurt(dmg, at, { big = false, poise = 0, bolt = false, source = 'spell' } = {}) {
    const { hud, fx } = this.G;
    if (this.hp <= 0) return;
    if (this.invuln) { hud.number(at, 'odporny', '#9aa4b8'); return; }
    if (this.guarding) {
      if (bolt) return this.deflect(at);
      this.breakGuard(); poise += 45;
    }
    this.habits.dmg += dmg; if (bolt) this.habits.bolt += dmg;
    if (this.stunned) dmg *= STUN.dmg;
    // otwarta paszcza to słaby punkt
    else if (this.mouth > .55) { dmg *= 1.25; poise *= 1.5; }
    if (this.rage > 0) dmg *= 1.35; // w szale nie pilnuje się wcale
    this.hp -= dmg; this.G.shards.feed(dmg, source);
    if (big && !bolt && source === 'spell') this.G.ult.gain(4);
    this.flash = big ? 1 : .35;
    if (big) this.recoil = Math.min(1, this.recoil + .6);
    hud.number(at, Math.round(dmg), this.stunned ? '#ff9d5c' : big ? '#ffd27a' : '#ffffff', big);
    this.shed();

    const next = this.limits[this.phase];
    if (next && this.hp <= this.maxHp * next) {
      this.hp = this.maxHp * next; // żaden burst nie przeskoczy fazy
      this.phase++;
      this.script = this.transition(this.phase); this.last = 'transition';
      return;
    }
    if (this.hp <= 0) { this.hp = 0; this.die(); return; }
    if (poise) this.addPoise(poise);
    if (big) fx.burst(at, { n: 18, color: ORANGE, speed: 9, gravity: 12, life: .6 });
  }

  /** Do tylu życia może spaść w tej fazie. */
  floor() { return this.maxHp * (this.limits[this.phase] || 0); }

  /** Zjada odłamek, którego gracz nie zebrał. Nie cofa się przez to do poprzedniej fazy. */
  eat(n) {
    if (this.hp <= 0) return;
    this.hp = Math.min(this.maxHp * this.limits[this.phase - 1], this.hp + n);
    this.G.hud.number(this.center, `+${n}`, "#ff6f8a", true); play("steal");
  }

  addPoise(n) {
    if (this.stunned || this.invuln || this.hp <= 0) return;
    this.poise += this.toughT > 0 ? n * .25 : n; this.poiseT = 2.5;
    if (this.poise >= this.maxPoise) { this.script = this.stagger(); this.last = 'stagger'; }
  }

  /** Kawałki pancerza odpadają razem z życiem i odsłaniają rdzeń. */
  shed() {
    const alive = Math.ceil(this.shards.length * (.35 + .65 * Math.max(0, this.hp) / this.maxHp));
    let n = 0;
    for (let i = alive; i < this.shards.length; i++) {
      const m = this.shards[i].m;
      if (!m.visible) continue;
      m.visible = false;
      if (n++ > 5) continue;
      this.fling(m);
    }
  }

  /** Kawałek maski odłamuje się, spada na arenę i po chwili się zapada. */
  dropMask(piece) {
    const { fx } = this.G, g = new THREE.Group(), c = new THREE.Box3().setFromObject(piece.children[0]).getCenter(new THREE.Vector3());
    const inv = piece.matrixWorld.clone().invert(), local = c.clone().applyMatrix4(inv);
    for (const o of piece.children) o.traverse((m) => { if (m.isMesh) { const q = new THREE.Mesh(m.geometry.clone().translate(-local.x, -local.y, -local.z), m.material.clone()); q.castShadow = true; g.add(q); } });
    g.position.copy(c); piece.getWorldQuaternion(g.quaternion);
    const v = c.clone().sub(this.center).setY(0).setLength(7); v.y = 9;
    fx.burst(c, { n: 60, color: [1.6, 1.3, .9], speed: 10, size: .4, life: .8, gravity: 16 }); fx.burst(c, { n: 40, color: HOT, speed: 8, size: .4, life: .6 }); play('crack');
    this.tumble(g, v);
  }

  *stagger() {
    const { fx, hud } = this.G;
    this.clearAttacks();
    this.stunned = true; this.poise = this.maxPoise;
    this.hoverTo = 3.3; this.mouthTo = 1;
    fx.shake(.8); fx.ring(this.pos, [4, 3, 1], 16, .7); fx.light(this.center, 0xffcc55, 500, .6);
    hud.attack(this.lesson ? 'Ogłuszony! Zapomniał, czego się nauczył!' : 'Ogłuszony! Uderzaj!', 3.5);
    this.lesson = null; hud.lesson('');
    play('stagger'); this.G.hitstop(.16);
    if (this.stolen) this.giveBack();
    this.G.shards.spawn(3);
    const D = STUN.time;
    yield* this.wait(D, (k) => { this.poise = this.maxPoise * (1 - k); });
    this.stunned = false; this.poise = 0; this.maxPoise *= STUN.grow; this.toughT = TOUGH;
    // najpierw wyraźnie się podnosi, dopiero potem uderza falą: jest czas odskoczyć
    this.mouthTo = 0; this.hoverTo = 8;
    play('roar'); hud.attack('Malgor się budzi: skacz!', 1.4);
    yield* this.wait(.7, (k, dt) => this.turn(2, dt));
    this.hoverTo = 3.9;
    yield* this.wait(.14);
    this.impact(); this.addWave(this.pos);
    this.hoverTo = 5.2;
    yield* this.wait(.6);
  }

  *transition(n) {
    const { fx, hud, orbs, arena, player, world } = this.G;
    this.clearAttacks(); orbs.clear();
    this.stunned = false; this.invuln = true; this.poise = 0;
    this.bag = []; this.feints = FEINTS[n - 1]; this.mouthTo = 1; this.hoverTo = 8; this.spreadTo = 1.3;
    hud.attack(n === 2 ? 'Faza II: Uczta' : 'Faza III: Przejedzenie', 2.6, true);
    play('roar'); fx.shake(1); world.setMood((n - 1) / 2);
    player.heal(5);
    const from = this.pos.clone();
    yield* this.wait(1.4, (k, dt) => {
      this.pos.lerpVectors(from, new THREE.Vector3(), k);
      this.turn(2, dt); fx.shake(dt * 1.6);
      fx.burst(this.center, { n: 6, color: HOT, speed: 14, size: .6, life: .6 });
    });
    arena.setPhase(n);
    fx.ring(this.pos, HOT, 30, 1); play('boom');
    yield* this.wait(.9, (k, dt) => this.turn(2, dt));
    if (!this.stolen) this.steal();
    this.learn();
    this.spreadTo = 0; this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.6);
    this.invuln = false;
  }

  die() {
    const { fx, orbs, hud } = this.G;
    this.script = null; this.fell = { air: 0, spin: 0 }; this.clearAttacks(); this.stunned = false;
    if (this.stolen) this.giveBack();
    orbs.clear(); hud.attack('');
    fx.shake(1); play('roar'); // resztę opowiada finale.js
  }

  // ---------- uczenie się
  forgetHabits() { this.habits = { t: 0, far: 0, left: 0, right: 0, dmg: 0, bolt: 0, parry: 0 }; }

  watch(dt) {
    const { pos, vel } = this.G.player, h = this.habits, a = this.toPlayer();
    const side = vel.x * Math.cos(a) - vel.z * Math.sin(a);
    h.t += dt;
    if (Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) > 17) h.far += dt;
    if (side > 3) h.right += dt; else if (side < -3) h.left += dt;
  }

  /** Wybiera najwyraźniejszy nawyk z minionej fazy; gdy gracz gra różnorodnie, niczego się nie uczy. */
  learn() {
    const h = this.habits, moved = h.left + h.right;
    const score = {
      side: moved > 5 ? Math.abs(h.left - h.right) / moved / .45 : 0,
      far: h.far / Math.max(1, h.t) / .6,
      bolt: h.bolt / Math.max(1, h.dmg) / .8,
      parry: h.parry / 5,
    };
    const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
    this.lesson = score[best] >= 1 ? best : null;
    this.forgetHabits();
    this.G.hud.lesson(this.lesson ? `Malgor zapamiętał: ${LESSONS[this.lesson]}. Ogłusz go, żeby zapomniał` : '');
  }

  // ---------- kradzież spelli
  steal() {
    const { spells, fx, hud, player } = this.G;
    // zabiera to, czego gracz nadużywał od ostatniej kradzieży
    const s = [...spells.hand].sort((a, b) => spells.used[b.id] - spells.used[a.id] || Math.random() - .5)[0];
    this.stolen = s.id; this.castCd = 1.5;
    for (const q of spells.hand) spells.used[q.id] = 0;
    spells.lose(s.id);
    this.loot.material.color.set(s.color).multiplyScalar(2.5);
    fx.lightning(player.center, this.center, TOXIC, .7, .1);
    fx.burst(player.center, { n: 50, color: TOXIC, speed: 9 });
    hud.attack(`Malgor kradnie: ${s.name}! Ogłusz go, żeby odzyskać`, 3.5);
    play('steal');
  }

  giveBack() {
    const { spells, fx, hud, player } = this.G, id = this.stolen;
    this.stolen = null; this.stealCd = 11;
    spells.cds[id] = 0;
    fx.lightning(this.center, player.center, [.8, 3, 3.4], .6, .09);
    hud.number(player.center, 'Odzyskane!', '#8ff0e0', true);
  }

  endHook() { if (this.hook) { this.G.fx.dispose(this.hook.m); this.hook = null; } }

  *hookshot() {
    const { fx, scene } = this.G;
    this.mouthTo = 1; play('charge');
    yield* this.wait(.75 * this.tempo, (k, dt) => { this.turn(4, dt); fx.burst(this.mouthPos(), { n: 4, color: TOXIC, speed: 6, size: .6, life: .3 }); });
    this.endHook();
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.75, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, .6, 4) }));
    m.position.copy(this.mouthPos()); scene.add(m);
    this.hook = { m, v: this.prey.center.clone().sub(m.position).setLength(17), t: 0, home: true };
    play('steal');
    this.mouthTo = 0;
    yield* this.wait(1.1, (k, dt) => this.turn(2, dt));
  }

  updateHook(dt) {
    const h = this.hook, { player, fx } = this.G;
    if (!h) return;
    h.t += dt;
    const p = h.m.position, shadow = this.G.spells.double, to = this.prey.center.clone().sub(p);
    if (shadow && !shadow.leap && p.distanceTo(shadow.center) < 1.6) { this.G.spells.absorb(); this.G.hud.number(p, 'Złapał cień!', '#c9a6ff', true); this.endHook(); return; }
    if (h.home) h.v.lerp(to.clone().setLength(17), 1 - Math.exp(-2.6 * dt)).setLength(17);
    p.addScaledVector(h.v, dt);
    h.m.rotation.x += dt * 9;
    fx.burst(p, { n: 4, color: TOXIC, speed: 1.5, size: .8, life: .4 });
    if (p.distanceTo(player.center) < 1.5) {
      const r = player.hurt(8, p, 40);
      if (r === true) this.steal();
      if (r) { this.endHook(); return; }
      h.home = false; // zryw zrywa namierzanie
    }
    if (h.t > 5 || p.y < -3) this.endHook();
  }

  *cast() {
    this.castCd = 8;
    yield* this[`cast_${this.stolen}`]();
  }

  pillar(p, net, delay) {
    const m = new THREE.Mesh(shared('slupek', () => new THREE.ConeGeometry(.42, 3.4, 5).translate(0, 1.7, 0)), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, .35, 2.3) }));
    m.position.copy(p);
    this.G.fx.mesh(m, 12, (k, dt, o, e) => {
      const t = k * 12 - delay; m.visible = t > 0; m.rotation.y += dt * 3;
      m.scale.set(1, Math.min(1, Math.max(.01, t / .12)), 1);
      if (this.net !== net && e) this.G.fx.remove(e);
    });
  }

  discharge(lines) {
    const { fx, player } = this.G, P = player.pos; let hit = false;
    for (const [m, q] of lines) {
      const dx = q.x - m.x, dz = q.z - m.z, len = Math.hypot(dx, dz), along = ((P.x - m.x) * dx + (P.z - m.z) * dz) / len, off = Math.abs((P.x - m.x) * dz - (P.z - m.z) * dx) / len;
      for (const [y, w] of [[.6, .13], [1.8, .07]]) fx.lightning(m.clone().setY(y), q.clone().setY(y), TOXIC, .4, w);
      if (off < 1.2 && along > 0 && along < len && P.y < 2) hit = true;
    }
    play('lightning'); fx.shake(.4); fx.light(this.center, 0xff55ff, 260, .3);
    if (hit) player.hurt(15, null, 16);
  }

  endNet() { if (this.net) { for (const e of this.net.marks) this.G.fx.remove(e); this.net = null; } }

  *cast_hole() {
    const { player, fx, scene } = this.G;
    this.mouthTo = 1; play('charge');
    const d = this.pos.clone().sub(this.prey.pos).setY(0).setLength(7);
    const p = new THREE.Vector3(this.prey.pos.x + d.x, 2.6, this.prey.pos.z + d.z);
    fx.telegraph(p, { r: 8, dur: 4.1, color: [1.3, .15, 1.5] });
    yield* this.wait(.7, (k, dt) => this.turn(3, dt));
    this.endVortex();
    const g = vortexMesh([1.8, .12, .9], [3, .9, 1.3]);
    g.position.copy(p); scene.add(g);
    this.vortex = { g, t: 0, eaten: 0 };
    play('hole');
    this.mouthTo = 0;
    yield* this.wait(3.8, (k, dt) => this.turn(2, dt)); // zaczyna następny atak dopiero, gdy dziura się kończy i kule odlecą
  }

  /** Dziura wciąga strzały gracza, a przy wybuchu wypluwa je na wszystkie strony. */
  updateVortex(dt) {
    const h = this.vortex, { player, fx, world, scene, orbs } = this.G;
    if (!h) return;
    const D = 3.4, p = h.g.position, disk = h.g.userData.disk;
    h.t += dt;
    disk.material.uniforms.uT.value = h.t; disk.rotation.y -= dt * 2.5;
    const s = Math.min(1, h.t / .3) * Math.min(1, Math.max(.01, (D - h.t) / .2)) * .85 * (1 + h.eaten * .035);
    h.g.scale.setScalar(Math.max(.01, s));
    world.setLens(p, 1.5 * s, .4);
    if (Math.random() < dt * 60) suction(fx, p, TOXIC, 9);
    const bolts = this.G.spells.bolts;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const q = bolts[i].m.position; if (q.distanceTo(p) > 3.4) continue;
      fx.lightning(q, p, TOXIC, .2, .05); fx.burst(q, { n: 8, color: TOXIC, speed: 6, size: .4, life: .3 });
      scene.remove(bolts[i].m); bolts.splice(i, 1);
      if (h.eaten < 8 && ++h.eaten === 1) this.G.hud.number(p, 'Pożarty strzał!', '#ff8adf', true);
    }
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d < 18 && player.dashT <= 0) { player.pos.x += dx / d * 4.8 * dt; player.pos.z += dz / d * 4.8 * dt; }
    if (d < 1.6 && player.pos.y < 3) player.hurt(14, p);
    if (h.t < D) return;
    fx.sphere(p, TOXIC, 8, .45); fx.ring(p, TOXIC, 12, .6);
    fx.burst(p, { n: 130, color: TOXIC, speed: 24, size: .5, life: .8 });
    fx.light(p, 0xff44cc, 500, .5); fx.shake(.5); play('boom');
    if (d < 8) player.hurt(24, p, 22);
    if (this.vortex !== h) return; // odbicie mogło go właśnie ogłuszyć
    const n = 8 + h.eaten, a0 = Math.random() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; orbs.spawn(p.x + Math.sin(a) * 2, p.y, p.z + Math.cos(a) * 2, Math.sin(a) * 11.5, Math.cos(a) * 11.5, 10); }
    play('orb');
    this.endVortex();
  }
  endVortex() { if (this.vortex) { this.G.fx.dispose(this.vortex.g); this.vortex = null; this.G.world.setLens(null); } }

  *cast_meteor() {
    const { player, fx } = this.G;
    this.mouthTo = 1; this.hoverTo = 7; play('roar');
    const p = this.addDrop(this.prey.pos.x + this.prey.vel.x * .3, this.prey.pos.z + this.prey.vel.z * .3, 9, { kind: 'giant', dur: 2.2, dmg: 32 });
    fallingRock(fx, p, 2.2, 2.6); play('fall');
    yield* this.wait(2.25, (k, dt) => this.turn(2, dt));
    // słońce pęka: odłamki lecą łukiem, na zmianę w gracza i obok niego
    for (let i = 0; i <= this.phase; i++) {
      const a = Math.random() * TAU, r = i % 2 ? 6.5 : 0;
      this.ember(p, this.addDrop(this.prey.pos.x + this.prey.vel.x * .45 + Math.sin(a) * r, this.prey.pos.z + this.prey.vel.z * .45 + Math.cos(a) * r, 3.3, { kind: 'ember', dur: 1.15, dmg: 14 }), 1.15);
      yield* this.wait(.38, (k, dt) => this.turn(2, dt));
    }
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(1);
  }

  ember(from, to, dur, size = 1) {
    const { fx } = this.G, m = new THREE.Mesh(shared('skala', () => new THREE.DodecahedronGeometry(1)), toon({ color: 0x3a2420, emissive: 0xff5a14, emissiveIntensity: 1.6, flatShading: true }));
    m.scale.setScalar(size);
    fx.mesh(m, dur, (k, dt) => {
      m.position.lerpVectors(from, to, k); m.position.y = .8 + 13 * 4 * k * (1 - k); m.rotation.x += dt * 8;
      if (dt) fx.burst(m.position, { n: size < 1.2 && size !== 1 ? 1 : 4, color: ORANGE, speed: 2, size: .8 * size, life: .45 });
    });
  }

  // ---------- pomocnicze
  *wait(d, fn) { let t = 0; while (t < d) { const dt = yield; t += dt; fn?.(Math.min(t / d, 1), dt); } }
  /** W kogo celuje: w maga albo w jego cień. Trafienia zawsze liczą się z prawdziwym magiem. */
  get prey() { const { spells, player } = this.G, d = spells?.double; return d && !d.leap && !d.seen ? d : player; }
  toPlayer() { const p = this.prey.pos; return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  turn(rate, dt) { const d = wrap(this.toPlayer() - this.angle); this.angle += THREE.MathUtils.clamp(d, -rate * dt, rate * dt); }
  moveTo(x, z, speed, dt) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > .1) { const q = Math.min(1, speed * dt / d); this.pos.x += dx * q; this.pos.z += dz * q; }
  }
  get tempo() { return TEMPO[this.phase - 1] * (this.rage > 0 ? .85 : 1); }

  next() {
    const a = Math.random() * TAU, r = 3 + Math.random() * 7;
    this.roam = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    if (this.stolen && this.castCd <= 0) return this.start('cast');
    if (!this.stolen && this.phase > 1 && this.stealCd <= 0) { this.stealCd = 7; return this.start('hookshot'); }
    if (this.guardCd <= 0 && this.rage <= 0) { this.guardCd = [15, 12, 10][this.phase - 1] * (this.lesson === "bolt" ? .65 : 1); return this.start('guard'); }
    // czyta pozycję gracza, więc stanie w jednym miejscu przestaje się opłacać
    const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    const liked = (d > (this.lesson === "far" ? 13 : 18) ? FAR : d < 8 ? NEAR : []).filter((k) => ATTACKS[k].from <= this.phase && k !== this.prev);
    if (liked.length && Math.random() < (this.lesson === "far" ? .75 : .55)) return this.start(pick(liked));
    if (!this.bag.length) this.bag = Object.keys(ATTACKS).filter((k) => ATTACKS[k].from <= this.phase).sort(() => Math.random() - .5);
    if (this.bag[0] === this.prev && this.bag.length > 1) this.bag.push(this.bag.shift());
    this.start(this.bag.shift());
  }
  start(name) {
    this.last = this.prev = name;
    this.script = this[name]();
    const duet = DUETS[name];
    this.duet = duet && Math.random() < DUET_CHANCE[this.phase - 1] ? { kind: duet[0], t: duet[1], every: duet[2] } : null;
    if (this.feints > 0 && ATTACKS[name] && Math.random() < FEINT_CHANCE) {
      const fake = pick(FAKES.filter((k) => k !== name)), real = this.script;
      this.feints--; if (this.duet) this.duet.t += 1.15;
      this.G.hud.attack(ATTACKS[fake].text, 1);
      this.script = this.tricked(fake, name, real);
      return;
    }
    const spell = SPELLS.find((s) => s.id === this.stolen);
    this.G.hud.attack(name === 'cast' ? STOLEN[spell.id] : name === 'guard' ? 'Garda: nie strzelaj, rozbij ją spellem!' : name === 'hookshot' ? 'Kradzież: Shift albo odbij!' : ATTACKS[name].text, 2.2);
  }

  *tricked(fake, name, real) {
    yield* this.feint(fake);
    this.G.hud.attack(ATTACKS[name].text, 2.2);
    yield* real;
  }

  /** Po ataku: następny z serii niemal od razu, a po całej serii zadyszka. */
  afterScript() {
    if (["rest", "stagger", "transition"].includes(this.last)) { this.combo = COMBO[this.phase - 1]; this.idle = .4; return; }
    if (this.rage > 0) { this.idle = .05; return; } // w szale nie łapie oddechu
    if (--this.combo > 0) { this.idle = .12; return; }
    this.last = "rest"; this.script = this.rest();
  }

  /** Odpowiedź na trzymanie LPM: strzały wracają do gracza, a dowolny spell rozbija zasłonę. */
  *guard() {
    const { fx } = this.G, front = (h) => {
      const s = Math.sin(this.angle), c = Math.cos(this.angle), x = h.sx * 1.9;
      return { x: this.pos.x + s * 4.6 + c * x, y: this.center.y - .2, z: this.pos.z + c * 4.6 - s * x };
    };
    play("shield");
    for (let t = 0; t < 2.9;) {
      const dt = yield; t += dt;
      this.turn(3, dt); this.approach(10, 5, dt);
      for (const h of this.hands) h.over = front(h);
      // ręce najpierw się składają, dopiero potem garda działa
      if (t > .55 && !this.guarding) { this.guarding = true; fx.sphere(this.center, [1.6, 1.5, 2], 5.5, .35); }
    }
    this.guarding = false;
    for (const h of this.hands) h.over = null;
  }

  /** Uczciwie oznaczone uderzenie tam, gdzie kończy się zryw: zwykły krok wystarczy, kolejny zryw jeszcze się odnawia. */
  readDash(dt) {
    const { player } = this.G, fresh = player.dashT > 0 && !this.sawDash;
    this.sawDash = player.dashT > 0; this.readCd -= dt;
    if (!fresh || this.readCd > 0 || this.stunned || this.invuln || !this.script || !READS_DASH.includes(this.last)) return;
    if (this.last === 'cast' && this.stolen in stolenLoud) return;
    this.readCd = [3.5, 2.4, 1.8][this.phase - 1];
    this.addDrop(player.pos.x + player.dashDir.x * 7.5, player.pos.z + player.dashDir.z * 7.5, 3.2, { dur: .85, dmg: 13 });
  }

  deflect(at) {
    const { orbs, player, fx } = this.G, dx = player.pos.x - at.x, dz = player.pos.z - at.z, d = Math.hypot(dx, dz) || 1;
    // najwyżej jedna kula na chwilę, żeby seria pocisków nie wracała ścianą
    if (this.G.time - (this.lastDeflect ?? -1) > .25) { this.lastDeflect = this.G.time; orbs.spawn(at.x, at.y, at.z, dx / d * 17, dz / d * 17, 10); }
    fx.burst(at, { n: 12, color: [2.4, 2.4, 3], speed: 9, size: .3, life: .3 }); play("shield");
  }

  breakGuard() {
    const { fx, hud } = this.G;
    this.guarding = false;
    for (const h of this.hands) h.over = null;
    fx.sphere(this.center, [3, 2.6, 1.2], 7, .4); fx.shake(.5); play("parry");
    hud.number(this.center, "Garda rozbita!", "#ffd27a", true); this.G.shards.spawn(1);
    this.last = "rest"; this.script = this.rest();
  }

  *rest() {
    this.mouthTo = 1; this.hoverTo = 3.8;
    this.G.hud.attack("Malgor łapie oddech: atakuj!", 1.6);
    yield* this.wait(REST[this.phase - 1], (k, dt) => this.turn(.8, dt));
    this.mouthTo = 0; this.hoverTo = 5.2;
  }

  /** Uskakuje przed meteorem, jeśli nie jest zajęty. Ciężkie spelle trzeba rzucać z wyczuciem. */
  tryEvade(to) {
    if (this.hp <= 0 || this.stunned || this.invuln || this.evadeCd > 0) return;
    if (this.script && !CAN_EVADE.includes(this.last)) return;
    if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 9 || this.G.spells.holds(this.pos)) return;
    const a = this.toPlayer(), opts = [1, -1].map((q) => ({ x: to.x + Math.cos(a) * 10.5 * q, z: to.z - Math.sin(a) * 10.5 * q }));
    opts.sort((m, n) => Math.hypot(m.x, m.z) - Math.hypot(n.x, n.z));
    this.evade = { ...opts[0], t: .45 }; this.evadeCd = 6;
    this.G.hud.number(this.center, "Unik!", "#ff9d8a", true); play("dash");
  }

  /** Losuje wersję ataku, ale nigdy dwa razy z rzędu tę samą. */
  vary(key, list) {
    const left = list.filter((v) => v !== this.past[key]);
    return this.past[key] = pick(left.length ? left : list);
  }

  /** Sygnał „teraz będzie inaczej”: oczy błyskają na biało i słychać dzwon. */
  cue() {
    this.cueT = .35; play('cue');
    this.G.fx.burst(this.center, { n: 30, color: [3.5, 3.5, 4], speed: 16, size: .5, life: .35 });
  }

  /** Zmyłka: poza i napis jednego ataku, błysk oczu i dopiero prawdziwy atak. Na ziemi nie ma wtedy żadnych znaczników, bo one nie kłamią. */
  *feint(fake) {
    const { player } = this.G;
    play('charge');
    if (fake === 'slam') { this.hoverTo = 8.5; for (const h of this.hands) h.lift = 5; }
    if (fake === 'charge') { this.hoverTo = 3.7; this.mouthTo = 1; }
    if (fake === 'fists') this.mouthTo = .3;
    yield* this.wait(.75, (k, dt) => {
      this.turn(5, dt);
      if (fake === 'charge') this.tilt.x = -.35 * Math.sin(k * Math.PI);
      if (fake === 'fists') for (const h of this.hands) h.over = { x: player.pos.x + h.sx * 2, y: 9, z: player.pos.z };
    });
    this.tilt.x = 0; this.mouthTo = 0; this.hoverTo = 5.2;
    for (const h of this.hands) { h.lift = 0; h.over = null; }
    this.cue(); this.G.hud.number(this.center, 'Zmyłka!', '#ffffff', true);
    yield* this.wait(.4, (k, dt) => this.turn(4, dt));
  }

  // ---------- ataki: każdy ma kilka wersji, a początek zwykle wygląda tak samo
  /**
   * Na koniec zawsze wdech: wciąga gracza do paszczy, a potem wypluwa, co połknął.
   * Wybucha wszystko poza bezpieczną strefą: z dala od bossa, tuż przy nim albo w pierścieniu pośrodku.
   * Czas ostrzeżenia zależy od drogi do bezpiecznej strefy, więc zawsze da się zdążyć.
   */
  *breath() {
    const { fx, player } = this.G, R = 10, n = Math.max(3, 1 + this.phase), out = ARENA_R + 14;
    const SAFE = { away: [R, out], close: [0, R], band: [7.5, 13.5] };
    this.hoverTo = 4.2;
    const dist = () => Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    let zone = dist() < R ? 'away' : 'close';
    for (let i = 0; i < n; i++) {
      const [lo, hi] = SAFE[zone], need = Math.max(0, lo - dist(), dist() - hi);
      const dur = THREE.MathUtils.clamp(need / (zone === 'away' ? 5.5 : 9.5) + (zone === 'band' ? .7 : .5), .95 * this.tempo, 2.6);
      this.mouthTo = zone === 'away' ? 1 : .3; // otwarta paszcza = zaraz zacznie wciągać
      if (lo) fx.telegraph(this.pos, { r: lo, dur });
      if (hi < out) fx.telegraph(this.pos, { r: out, inner: hi / out, dur });
      play("charge");
      yield* this.wait(dur, (k, dt) => {
        this.turn(1.5, dt); if (zone !== 'away') return; // wdech: ciągnie gracza prosto do paszczy
        if (Math.random() < dt * 50) suction(fx, this.mouthPos(), HOT, 9); const d = dist() || 1; if (d > 24 || player.dashT > 0) return;
        player.pos.x += (this.pos.x - player.pos.x) / d * 3.8 * dt; player.pos.z += (this.pos.z - player.pos.z) / d * 3.8 * dt;
      });
      for (let j = 0; j < 34; j++) {
        const a = Math.random() * TAU, inside = lo && (hi === out || j % 2), r = inside ? Math.sqrt(Math.random()) * lo : hi + 1 + Math.random() * 18;
        fx.burst({ x: this.pos.x + Math.sin(a) * r, y: .2, z: this.pos.z + Math.cos(a) * r }, { n: 6, color: inside ? ORANGE : HOT, speed: 3, up: 12, size: .8, life: .6 });
      }
      fx.ring(this.pos, ORANGE, hi < out ? 32 : R, .4); fx.shake(.35); play("boom");
      const d = dist();
      if (d < lo - .4 || d > hi + .4) player.hurt(16, this.pos, 14);
      // strefa może się powtórzyć albo zmienić na pierścień, więc nie da się biegać na pamięć
      const q = Math.random();
      zone = i === n - 2 ? 'away' : q < .25 ? zone : q < .55 ? 'band' : zone === 'close' ? 'away' : 'close';
      yield* this.wait(.15);
    }
    this.volley(3 + this.phase, .3, 13); this.recoil = .6; // wypluwa, co połknął
    this.hoverTo = 5.2; this.mouthTo = 0;
    yield* this.wait(.5);
  }

  /** Ściany kul z luką: równoległe, na krzyż albo na przemian z dwóch stron. Ruszają z brzegu, więc jest czas znaleźć przejście. */
  *walls() {
    const { orbs, player, fx } = this.G, rows = this.phase + 1;
    const kind = this.vary('walls', ['równo', 'krzyż', 'strony']), speed = pick([10, 11, 12.5]);
    this.mouthTo = .7; this.hoverTo = 7; play("roar");
    yield* this.wait(.4);
    let a = Math.atan2(player.pos.x, player.pos.z) + (Math.random() - .5) * .9, gap = null;
    for (let i = 0; i < rows; i++) {
      if (i && kind !== 'równo') { a += kind === 'krzyż' ? pick([-1, 1]) * Math.PI / 2 : Math.PI; gap = null; this.cue(); }
      const s = Math.sin(a), c = Math.cos(a);
      // luka jest zawsze w zasięgu zwykłego marszu
      gap ??= player.pos.x * c - player.pos.z * s;
      const jump = (Math.random() < .5 ? 1 : -1) * (4 + Math.random() * 4);
      gap += Math.abs(gap + jump) > 17 ? -jump : jump;
      for (let t = -30; t <= 30; t += 1.5) {
        if (Math.abs(t - gap) < (kind === 'krzyż' ? 4 : 3.2)) continue;
        const along = -Math.sqrt(32 * 32 - t * t), x = s * along + c * t, z = c * along - s * t;
        orbs.spawn(x, 1.15, z, s * speed, c * speed, 11);
        fx.burst({ x, y: 1, z }, { n: 2, color: HOT, speed: 2, up: 2, life: .4 });
      }
      play("steal");
      yield* this.wait(kind === 'równo' ? 1.45 : 2, (k, dt) => this.turn(1.5, dt));
    }
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.9);
  }

  /** Fale: zwykła seria, podwójna ostatnia fala albo skok prosto na gracza. */
  *slam() {
    const n = this.phase === 1 ? 3 : 4, end = this.vary('slam', ['seria', 'podwójna', 'skok']);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (i === 1 && !last) { yield* this.leap(.35); continue; }
      if (last && end === 'skok') { this.cue(); yield* this.leap(); break; }
      this.hoverTo = 8.5;
      for (const h of this.hands) h.lift = 5;
      yield* this.wait((i ? pick([.38, .6, .95]) : .9) * this.tempo, (k, dt) => { this.turn(2, dt); this.approach(9, 7, dt); });
      yield* this.smash();
      yield* this.wait(.25);
      if (last && end === 'podwójna') { // zostaje przy ziemi i dokłada drugą falę
        this.cue(); yield* this.wait(.62);
        this.impact(); this.addWave(this.pos);
        yield* this.wait(.25);
      }
    }
    for (const h of this.hands) h.lift = 0;
    this.hoverTo = 5.2;
    yield* this.wait(.35);
  }

  *smash() {
    this.hoverTo = 3.9;
    for (const h of this.hands) h.lift = -3.2;
    yield* this.wait(.14);
    this.hover = 3.9;
    this.impact(); this.addWave(this.pos);
  }

  /** Skacze w oznaczone miejsce, a z lądowania rusza fala. */
  *leap(rest = .7) {
    const { fx, player } = this.G, R = 6, from = this.pos.clone(), to = this.prey.pos.clone().addScaledVector(this.prey.vel, pick([0, .7, 1])).setY(0).clampLength(0, ARENA_R - 6);
    fx.telegraph(to, { r: R, dur: 1.25 }); play('charge');
    for (const h of this.hands) h.lift = 5;
    this.hoverTo = 11;
    yield* this.wait(1.1, (k) => { this.pos.lerpVectors(from, to, k * k * (3 - 2 * k)); });
    this.hoverTo = 3.7;
    for (const h of this.hands) h.lift = -3.2;
    yield* this.wait(.15);
    this.hover = 3.7; this.impact();
    if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < R - .2 && player.pos.y < 3) player.hurt(17, this.pos, 20);
    this.addWave(this.pos, { r: .8, hold: .45 });
    yield* this.wait(rest);
  }

  impact() {
    const { fx } = this.G;
    fx.shake(.5); play('boom');
    fx.burst(this.pos, { n: 90, color: ORANGE, speed: 18, size: .5, life: .7, gravity: 18, up: 5, spread: 6 });
    fx.light(this.center, 0xff6622, 300, .4);
  }

  /** Spirala zawracająca raz lub dwa razy w losowej chwili albo pełne pierścienie kul z szerokimi przerwami. */
  *spiral() {
    const { orbs } = this.G, kind = this.vary('spiral', ['raz', 'dwa', 'pierścienie']);
    this.mouthTo = 1; play('charge');
    yield* this.wait(.85 * this.tempo, (k, dt) => {
      this.turn(2, dt);
      this.G.fx.burst(this.center, { n: 3, color: HOT, speed: 9, size: .5, life: .4 });
    });
    const shoot = (b) => { const s = Math.sin(b), c = Math.cos(b); orbs.spawn(this.pos.x + s * 3.5, 4, this.pos.z + c * 3.5, s * 9, c * 9, 11); };
    let a = Math.random() * TAU, next = 0, shots = 0;
    if (kind === 'pierścienie') {
      const n = 15;
      for (let i = 0; i < 3 + this.phase; i++) { // co drugi pierścień jest przesunięty o pół przerwy
        for (let j = 0; j < n; j++) shoot(a + (j + (i % 2) / 2) / n * TAU);
        play('orb'); this.recoil = .5;
        yield* this.wait(pick([.6, .8, 1.05]), (k, dt) => this.turn(2, dt));
      }
    } else {
      const arms = this.phase === 1 ? 5 : 6, at = kind === 'raz' ? [.3 + Math.random() * .4] : [.25 + Math.random() * .12, .6 + Math.random() * .12];
      let flip = Math.random() < .5 ? 1 : -1;
      yield* this.wait(3.8, (k, dt) => {
        if (k >= at[0]) { at.shift(); flip *= -1; this.cue(); }
        next -= dt;
        a += flip * dt * .75;
        this.angle += flip * dt * 2;
        if (next > 0) return;
        next = .19;
        for (let i = 0; i < arms; i++) shoot(a + i / arms * TAU);
        if (shots++ % 2) play('orb');
      });
    }
    this.mouthTo = 0;
    yield* this.wait(.4);
  }

  /**
   * Skakanka: promienie kręcą się tuż nad ziemią i nie namierzają gracza. Zawracają raz, dwa razy albo wcale,
   * w losowej chwili: najpierw błyskają oczy, potem promień wyraźnie zwalnia.
   * Startują tak, że gracz stoi pośrodku przerwy, a ostrzeżenie pokazuje kierunek obrotu.
   */
  *laser() {
    const { fx, player, scene } = this.G, n = this.phase; // 1, 2 albo 3 promienie
    const flip = Math.random() < .5 ? 1 : -1, speed = [1.5, 1.2, 1][n - 1], D = [3.9, 3.9, 3.8][n - 1];
    const turns = { 0: [], 1: [(.28 + Math.random() * .45) * D], 2: [(.26 + Math.random() * .1) * D, (.62 + Math.random() * .12) * D] }[this.vary('laser', n === 1 ? [0, 1] : [0, 1, 2])];
    const told = new Set();
    this.hoverTo = 3.4; this.mouthTo = 1; play('charge');
    let a = this.toPlayer() + Math.PI / n;
    const start = this.angle, swing = wrap(a - start);
    const warn = Array.from({ length: n }, () => fx.telegraph(this.pos, { w: 1.5, len: 60, dur: 1.2 }));
    yield* this.wait(1.2, (k, dt) => {
      a += flip * .25 * dt;
      this.angle = k < .5 ? start + swing * k * 2 : a;
      warn.forEach((w, i) => { w.obj.rotation.y = a + i / n * TAU; w.obj.position.x = this.pos.x; w.obj.position.z = this.pos.z; });
    });
    const beam = this.beam = new THREE.Group();
    for (let i = 0; i < n; i++) {
      for (const [r, color, opacity] of [[.22, [2.6, 1.5, 1.1], .9], [.6, [1.1, .1, .12], .45]]) {
        const m = new THREE.Mesh(
          shared(`promien${r}`, () => new THREE.CylinderGeometry(r, r, 60, 14, 1, true).translate(0, 30, 0).rotateX(Math.PI / 2)),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.rotation.y = i / n * TAU;
        beam.add(m);
      }
    }
    beam.position.set(this.pos.x, .65, this.pos.z);
    scene.add(beam);
    play('laser');
    yield* this.wait(D, (k, dt) => {
      const t = k * D, on = Math.min(1, t / .5) * Math.min(1, (D - t) / .3);
      let back = 1;
      for (const T of turns) {
        if (t > T - .75 && !told.has(T)) { told.add(T); this.cue(); }
        back *= THREE.MathUtils.clamp((T - t) / .45, -1, 1);
      }
      a += flip * speed * on * back * dt;
      this.angle = a;
      this.approach(9, 2.6, dt); beam.position.x = this.pos.x; beam.position.z = this.pos.z; // sunie na gracza razem z promieniem
      beam.rotation.y = a;
      beam.scale.set(1, Math.max(.01, on), 1);
      fx.shake(dt * 1.2);
      const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
      for (let i = 0; i < n; i++) {
        const b = a + i / n * TAU, s = Math.sin(b), c = Math.cos(b), q = Math.random() * 28 + 4;
        fx.burst({ x: this.pos.x + s * q, y: .2, z: this.pos.z + c * q }, { n: 2, color: ORANGE, speed: 4, size: .35, life: .4, up: 2 });
        const along = dx * s + dz * c, side = dx * c - dz * s;
        // trafia dokładnie to, co widać: wąski promień przy samej ziemi
        if (on > .9 && along > 0 && Math.abs(side) < .75 && player.pos.y < .9) player.hurt(15, null, 12);
      }
    });
    this.endBeam();
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.6);
  }

  /** Skacze po arenie, a spod łap wylatują skały; między skokami sam je wypluwa. Każda salwa układa się inaczej: rozrzut, linia albo krąg, w którym najpierw trzeba poczekać, a potem uciec. */
  *rain() {
    this.mouthTo = .6; this.hoverTo = 6.5; this.spreadTo = .5; play('roar');
    yield* this.wait(.3);
    const move = (k, dt) => { this.turn(1.5, dt); this.approach(12, 4, dt); }, mouth = () => this.mouthPos();
    for (let wave = 0; wave < (this.phase === 1 ? 3 : 4); wave++) {
      const hop = wave % 2 === 0; let from = mouth();
      if (hop) { yield* this.leap(.05); from = this.pos.clone().setY(0); for (const h of this.hands) h.lift = 0; this.hoverTo = 6.5; } else { this.mouthTo = 1; this.recoil = .6; play('orb'); }
      const toss = (x, z, r, dur = 1.1) => { if (Math.hypot(x, z) < ARENA_R - 2 || r > 3) this.ember(from, this.addDrop(x, z, r, { kind: 'ember', dur }), dur, r * .34); };
      const kind = wave ? this.vary('rain', ['rozrzut', 'linia', 'krąg', 'rozrzut']) : 'rozrzut', { x, z } = this.prey.pos, { vel } = this.prey;
      if (kind === 'linia') {
        const a = this.toPlayer(); for (let i = 0; i < 9; i++) { const r = 5 + i * 3.4; toss(this.pos.x + Math.sin(a) * r, this.pos.z + Math.cos(a) * r, 2.4, .85 + i * .07); }
      } else if (kind === 'krąg') {
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; toss(x + Math.cos(a) * 6.2, z + Math.sin(a) * 6.2, 2.4); }
        yield* this.wait(1.12, move); from = mouth();
        toss(this.prey.pos.x, this.prey.pos.z, 3.2, .9);
      } else { // jedna skała celuje tam, gdzie gracz zmierza, reszta zasypuje okolicę
        const lead = this.lesson === 'side' ? .65 : .45; toss(x + vel.x * lead, z + vel.z * lead, 3.4);
        for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, r = 5 + Math.random() * 14; toss(x + Math.cos(a) * r, z + Math.sin(a) * r, 2.8); }
      }
      this.mouthTo = .6; yield* this.wait(.8 * this.tempo, move);
    }
    this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0;
    yield* this.wait(.45);
  }

  /**
   * Seria szarż bez przerw: tor goni gracza na żywo i zamiera dopiero pół sekundy przed ruszeniem (błysk i trzask).
   * Wersje: zwykła, urwana (krótki tor i zaraz poprawka), ze złotym torem, który kończy się falą, albo rozpędzona aż do krawędzi, od której się odbija.
   * Hamując, wyrzuca spod łap gruz tam, dokąd gracz ucieka. Odbicie tarczą kończy całą serię.
   */
  *charge() {
    const runs = [2, 3, 3][this.phase - 1]; let parried = false;
    for (let i = 0; i < runs && !parried; i++) {
      const kind = this.vary('charge', this.phase === 1 ? ['zwykła', 'urwana', 'odbicie'] : ['zwykła', 'urwana', 'odbicie', 'fala']);
      parried = yield* this.rush(kind === 'urwana' ? .45 : 1, kind === 'fala', i ? pick([.85, 1, 1.1]) : undefined, kind === 'odbicie', !i);
      if (!parried && (kind === 'urwana' || kind === 'odbicie')) { this.cue(); parried = yield* this.rush(1, false, .85, false, false); }
    }
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.45);
  }

  /** Gruz spod łap: leci łukiem tam, gdzie gracz będzie za chwilę, i obok. */
  rubble(n) {
    const from = this.pos.clone().setY(0), a0 = Math.random() * TAU;
    for (let i = 0; i < n; i++) { const dur = .95 + i * .12, { aim } = this.foresee(dur * .9), r = i ? 4.5 : 0, a = a0 + i * 2.4; this.ember(from, this.addDrop(aim.x + Math.sin(a) * r, aim.z + Math.cos(a) * r, 2.3, { kind: 'ember', dur, dmg: 12 }), dur, .8); }
    this.G.fx.burst(from, { n: 40, color: ORANGE, speed: 12, size: .45, life: .6, gravity: 16, up: 6 });
  }

  /** Dokąd gracz dobiegnie za t sekund, jeśli dalej będzie biegł tak samo, także po łuku. v = kierunek biegu na końcu albo 0, gdy stoi. Wystarczy zawrócić, żeby się pomylił. */
  foresee(t) {
    const { pos, vel } = this.prey, aim = pos.clone().setY(0), s = Math.min(9.5, Math.hypot(vel.x, vel.z)); if (s < 3) return { aim, v: 0 };
    let a = Math.atan2(vel.x, vel.z); for (let q = 0; q < t; q += .05) { a += this.veer * .05; aim.x += Math.sin(a) * s * .05; aim.z += Math.cos(a) * s * .05; } return { aim, v: a || .001 };
  }

  /** Tor szarży: łuk, który zawija za uciekającym graczem. part = jaką część drogi przebiegnie, edge = nie hamuje aż do krawędzi areny. */
  course(from, { aim, v }, part, edge) {
    const R = ARENA_R - 5; aim = aim.clone().clampLength(0, R);
    const d = aim.clone().sub(from), D = Math.max(4, d.length()), h = d.lengthSq() > 1 ? Math.atan2(d.x, d.z) : this.angle, bend = v ? THREE.MathUtils.clamp(wrap(v - h), -.8, .8) || .01 : .01, arc = D * bend / Math.sin(bend);
    const total = edge ? 70 : Math.max(5, (arc + 9) * part), STEP = .9, path = [from.clone()], p = from.clone();
    for (let s = 0; s < total; s += STEP) {
      const a = h - bend + 2 * bend * Math.min(1, (s + STEP / 2) / arc), x = Math.sin(a), z = Math.cos(a); p.x += x * STEP; p.z += z * STEP;
      if (p.length() > R && p.x * x + p.z * z > 0) { if (s > arc * .8) break; p.clampLength(0, R); } path.push(p.clone()); // za krawędź nie wybiega
    }
    if (path.length < 3) path.push(p.clone().clampLength(0, R), p.clone().clampLength(0, R - .5));
    const n = path.length - 1; return { path, bend, total: n * STEP, at: (k) => { const q = k * n, i = Math.min(n - 1, Math.floor(q)); return path[i].clone().lerp(path[i + 1], q - i); } };
  }

  *rush(part, wave, windup = pick(this.lesson === 'parry' ? [1, 1.2, 1.45] : [1, 1.1, 1.25]), edge = false, first = true) {
    const { fx, player, arena } = this.G, LOCK = .5, FAST = 44;
    this.hoverTo = 3.7; this.mouthTo = 1;
    if (first) yield* this.wait(.3, (k, dt) => this.turn(9, dt));
    const from = this.pos.clone().setY(0), trust = pick([.8, 1, 1]), see = (left) => this.foresee((left + .1 + Math.hypot(this.prey.pos.x - from.x, this.prey.pos.z - from.z) / FAST) * trust);
    let goal = see(windup), run = this.course(from, goal, part, edge), locked = false; const path = [...run.path], dirOf = () => path[1].clone().sub(from).normalize(), C = wave ? GOLDEN : [1.5, .16, .1];
    const mark = fx.telegraph(new THREE.Vector3(), { w: 7, path, dur: windup, color: C }), ink = mark.obj.material.uniforms.uC.value; ink.multiplyScalar(.55);
    play('charge'); let dir = dirOf();
    yield* this.wait(windup, (k, dt) => {
      if (!locked) { // dopóki tor jest przygaszony, skręca razem z graczem
        const now = see(windup * (1 - k)), q = 1 - Math.exp(-12 * dt); goal = { aim: goal.aim.lerp(now.aim, q), v: now.v && goal.v ? goal.v + wrap(now.v - goal.v) * q || .001 : now.v };
        run = this.course(from, goal, part, edge); path.splice(0, path.length, ...run.path); mark.obj.geometry.dispose(); mark.obj.geometry = lane(path, 7); dir = dirOf();
        if (windup * (1 - k) <= LOCK) { locked = true; ink.setRGB(...C).multiplyScalar(1.5); play('snap'); fx.burst(this.center, { n: 24, color: HOT, speed: 12, size: .5, life: .3 }); }
      }
      const face = Math.atan2(dir.x, dir.z); this.angle += wrap(face - this.angle) * (1 - Math.exp(-12 * dt)); this.tilt.x = -.22 * Math.sin(k * Math.PI / 2); this.pos.copy(from).addScaledVector(dir, -k * 1.5 - Math.max(0, k - .7) * 2);
      if (k > .6 && Math.random() < dt * 40) fx.burst({ x: this.pos.x, y: .2, z: this.pos.z }, { n: 3, color: ORANGE, speed: 5, up: 3, size: .4, life: .4, spread: 3 });
    });
    const { at, total, bend } = run;
    const dur = Math.max(.15, total / FAST); mark.dur = windup + dur; let lit = false, parried = false;
    play('roar'); play('lunge');
    for (let t = 0, soaked = false; t < dur && !parried;) {
      const dt = yield; t += dt;
      const k = Math.min(1, t / dur), q = at(k), w = at(Math.min(1, k + .06)); this.pos.lerp(q, Math.min(1, .3 + k * 4)); if (k < .94) this.angle += wrap(Math.atan2(w.x - q.x, w.z - q.z) - this.angle) * Math.min(1, dt * 25);
      this.tilt.set(.16, 0, -bend * .45 * Math.sin(k * Math.PI)); this.mouthTo = Math.sin(t * 24) > -.3 ? 1 : 0; // kładzie się w zakręt i kłapie paszczą
      if (this.phase > 1 && part === 1 && k > .4 && !lit) { lit = true; arena.ignite(arena.at(this.pos.x, this.pos.z), 1.4, 3); } // pod jego ciężarem zapala się płyta
      fx.burst(this.center, { n: 8, color: HOT, speed: 6, size: .9, life: .5, spread: 5 }); fx.burst({ x: this.pos.x, y: .2, z: this.pos.z }, { n: 4, color: ORANGE, speed: 7, up: 5, size: .35, life: .5, gravity: 14, spread: 4 });
      if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < 3.4 && player.pos.y > -1.5) parried = player.hurt(22, this.pos, 48) === 'parry';
      if (!soaked && this.G.spells.double && Math.hypot(this.G.spells.double.pos.x - this.pos.x, this.G.spells.double.pos.z - this.pos.z) < 4) { soaked = true; this.G.spells.absorb(); }
    }
    this.tilt.set(0, 0, 0); this.mouthTo = 0; play('thud'); fx.remove(mark);
    if (edge && !parried) { // wpadł na krawędź: iskry, gruz i od razu zawraca
      fx.shake(.9); play('crumble'); this.recoil = 1; fx.ring(this.pos, ORANGE, 12, .5); fx.burst(this.center, { n: 90, color: ORANGE, speed: 20, size: .5, life: .7, gravity: 18, spread: 4 });
      const back = this.pos.clone(), in2 = back.clone().setLength(Math.max(0, back.length() - 3)); this.rubble(2); yield* this.wait(.35, (k) => this.pos.lerpVectors(back, in2, 1 - (1 - k) ** 2)); return false;
    }
    fx.shake(.55); fx.ring(this.pos, ORANGE, 8, .4);
    if (wave) this.addWave(this.pos, { r: .8, hold: .45 });
    if (part === 1) { arena.ignite(arena.at(this.pos.x, this.pos.z), 1.2, 4); if (!parried) this.rubble(1 + this.phase); }
    yield* this.wait(part < 1 ? .1 : .3); return parried;
  }

  /** Pięści w trzech rytmach i z trzema zakończeniami. */
  *fists() {
    const { player } = this.G, rhythm = this.vary('fists', ['losowo', 'pary', 'nagle']), end = this.vary('fistsEnd', ['razem', 'trójka', 'fala']);
    const n = (this.phase === 1 ? 6 : 8) / (rhythm === 'pary' ? 2 : 1), parry = this.lesson === "parry";
    this.mouthTo = .3;
    const hit = (hand, lead, dur) => {
      const p = this.addDrop(this.prey.pos.x + this.prey.vel.x * lead, this.prey.pos.z + this.prey.vel.z * lead, 3.3, { kind: 'fist', dur, dmg: 17, poise: 20, hand });
      hand.over = { x: p.x, y: 9, z: p.z };
    };
    const chase = (k, dt) => { this.turn(4, dt); this.approach(8, 6.5, dt); };
    for (let i = 0; i < n; i++) {
      if (rhythm === 'pary') { // jedna w gracza, druga tam, dokąd biegnie
        hit(this.hands[0], 0, .95); hit(this.hands[1], .75, .95);
        yield* this.wait(pick([1.1, 1.4]), chase);
        continue;
      }
      const dur = pick(parry ? [.64, .95, 1.25] : [.64, .74, .95]);
      hit(this.hands[i % 2], pick(this.lesson === "side" ? [.3, .5, .6] : [0, .3, .45]), dur);
      // „nagle”: trzy szybkie, długa cisza i znowu trzy szybkie
      yield* this.wait(rhythm === 'nagle' ? (i % 3 === 2 ? 1.25 : .34) : pick([.36, .5, .68]), chase);
    }
    if (end === 'trójka') {
      this.cue(); yield* this.wait(.35, chase);
      for (let i = 0; i < 3; i++) { hit(this.hands[i % 2], .35, .7); yield* this.wait(.42, chase); }
      yield* this.wait(.5);
    } else {
      // finisz obiema łapami: koło, z którego trzeba wyjść; złote oznacza falę
      const wave = end === 'fala', p = this.addDrop(this.prey.pos.x, this.prey.pos.z, 5, { kind: 'fist', dur: 1.25, dmg: 17, poise: 26, hand: this.hands[0], wave, ...(wave ? { color: GOLDEN } : {}) });
      play('charge');
      yield* this.wait(1.25, (k, dt) => { if (k < .9) for (const h of this.hands) h.over = { x: p.x + h.sx * 1.6, y: 10, z: p.z }; else this.hands[1].over = { x: p.x + 1.6, y: .7, z: p.z }; this.turn(3, dt); });
      yield* this.wait(wave ? .6 : .25);
    }
    for (const h of this.hands) h.over = null;
    this.mouthTo = 0;
    yield* this.wait(.5);
  }

  /** Łapy zgniatają pas (z boków, od przodu i tyłu albo na ukos), a po krótszej lub dłuższej chwili puszczają falę. */
  *clap() {
    const { fx, player } = this.G, W = 2.7, L = 8.5;
    this.mouthTo = .4;
    for (let i = 0; i < [2, 2, 3][this.phase - 1]; i++) {
      const dur = pick([.85, 1, 1.2]) * (i ? this.tempo + .1 : 1), lead = this.lesson === 'side' ? .35 : .15, hold = this.vary('clap', [.5, .8, 1.1]);
      const p = new THREE.Vector3(this.prey.pos.x + this.prey.vel.x * lead, 0, this.prey.pos.z + this.prey.vel.z * lead);
      const yaw = this.toPlayer() + (i ? this.vary('clapYaw', [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) : 0), ax = Math.cos(yaw), az = -Math.sin(yaw);
      const put = (q) => { for (const h of this.hands) h.over = { x: p.x + ax * h.sx * q, y: 2, z: p.z + az * h.sx * q, yaw, roll: -h.sx * Math.PI / 2 }; };
      fx.telegraph({ x: p.x - ax * L, z: p.z - az * L }, { w: W * 2, len: L * 2, angle: yaw + Math.PI / 2, dur });
      play('charge');
      yield* this.wait(dur - .1, (k, dt) => { put(L + Math.sin(k * 40) * .15); this.turn(3, dt); });
      yield* this.wait(.1, (k) => put(L * (1 - k) + .8));
      for (const h of this.hands) h.pos.set(h.over.x, h.over.y, h.over.z);
      fx.shake(.6); play('thud'); fx.light(p.clone().setY(2), 0xff7733, 260, .3);
      fx.burst(p.clone().setY(2), { n: 80, color: ORANGE, speed: 20, size: .5, life: .5 });
      const dx = player.pos.x - p.x, dz = player.pos.z - p.z;
      if (Math.abs(dx * ax + dz * az) < L && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < W - .2 && player.pos.y < 3.4) player.hurt(17, p, 26);
      this.addWave(p, { r: .8, hold });
      yield* this.wait(hold, () => fx.burst(p.clone().setY(1), { n: 3, color: ORANGE, speed: 4, up: 3, size: .6, life: .3 }));
      put(4); play('boom'); fx.ring(p, ORANGE, 5, .3);
      yield* this.wait(pick([.45, .65]));
    }
    for (const h of this.hands) h.over = null;
    this.mouthTo = 0;
    yield* this.wait(.5);
  }

  /**
   * Łapy tną arenę w równoległe pasy, po jednej na pas: dwie najbliższe graczowi są prawdziwe, reszta to widma.
   * Unoszą się przy krawędzi dokładnie nad swoim pasem, a ranią dopiero wtedy, gdy przejadą przez gracza.
   * Kolejne cięcie skręca, idzie w poprzek albo powtarza kierunek. Wolne miejsce jest krok obok.
   */
  *rake() {
    const { fx, player } = this.G, W = 3.4, SWEEP = .2, SIZE = 1.15;
    this.mouthTo = .6; this.hoverTo = 6.5; play('roar');
    let a = this.toPlayer();
    for (let i = 0; i <= this.phase; i++) {
      const s = Math.sin(a), c = Math.cos(a), mid = this.prey.pos.x * c - this.prey.pos.z * s, dur = i ? this.vary('rake', [.7, .95, 1.3]) : 1;
      const at = (u, v) => ({ x: s * v + c * u, y: 0, z: c * v - s * u }), lanes = [];
      for (let k = -9; k <= 9; k++) {
        const u = mid + k * W * 2;
        if (Math.abs(u) < ARENA_R + 1) lanes.push({ u, half: Math.max(6, Math.sqrt(Math.max(0, 33 ** 2 - u * u))) }); // od krawędzi do krawędzi
      }
      for (const l of lanes) fx.telegraph(at(l.u, -32), { w: W, len: 64, angle: a, dur: dur + SWEEP }); // znika dopiero, gdy łapy przejadą
      const near = [...lanes].sort((p, q) => Math.abs(p.u - mid) - Math.abs(q.u - mid)).slice(0, 2).sort((p, q) => p.u - q.u);
      near.forEach((l, n) => { l.hand = this.hands[n]; });
      lanes.filter((l) => !l.hand).forEach((l, n) => { l.ghost = this.ghosts[n]; });
      const put = (l, v, y, pitch, snap, grow = 1) => {
        const p = at(l.u, v);
        if (l.hand) l.hand.over = { ...p, y, yaw: a, pitch, size: SIZE, snap };
        else if (l.ghost) { l.ghost.visible = true; l.ghost.position.set(p.x, y, p.z); l.ghost.rotation.set(pitch, a, 0); l.ghost.scale.setScalar(Math.max(.01, SIZE * grow)); }
      };
      play('charge');
      // wyłażą zza krawędzi i biorą zamach
      yield* this.wait(dur, (k, dt) => {
        const up = Math.min(1, k * 2.2), e = 1 - (1 - up) ** 3, back = THREE.MathUtils.smoothstep(k, .6, 1);
        lanes.forEach((l, n) => put(l, -l.half - back * 1.5, -4 + e * 6.6 + back * 1.2 + Math.sin(this.G.time * 5 + n) * .12, -.25 - back * .55, false, e));
        this.turn(1.5, dt);
      });
      fx.shake(.5); play('slash'); play('rip');
      for (const l of lanes) {
        const m = clawMarks(W, l.half * 2), p = at(l.u, 0); m.position.set(p.x, .08, p.z); m.rotation.y = a; l.mark = m.material.uniforms; l.hit = false;
        fx.mesh(m, .55, (k) => { l.mark.uK.value = Math.max(0, (k - .4) / .6); });
      }
      yield* this.wait(SWEEP, (k, dt) => {
        const off = player.pos.x * c - player.pos.z * s, along = player.pos.x * s + player.pos.z * c;
        for (const l of lanes) {
          const v = -l.half + 2 * l.half * k, claws = v + 2.6; // pazury są z przodu dłoni
          put(l, v, 1.15, .38, true); l.mark.uF.value = Math.min(1, (claws + l.half) / (2 * l.half));
          fx.burst({ ...at(l.u, claws), y: .2 }, { n: 2, color: ORANGE, speed: 5, up: 6, gravity: 16, size: .2, life: .4, spread: 1.6 });
          if (!l.hit && claws >= along) { l.hit = true; if (player.pos.y < 2.5 && Math.abs(off - l.u) < W / 2 - .15) player.hurt(16, null, 16); }
        }
      });
      for (const g of this.ghosts) g.visible = false;
      for (const l of near) l.hand.over = { ...at(l.u, l.half), y: 4, yaw: a, size: SIZE };
      a += pick([0, Math.PI / 2, .5 + Math.random() * .7, -.5 - Math.random() * .7]);
    }
    for (const h of this.hands) h.over = null;
    this.mouthTo = 0; this.hoverTo = 5.2;
    yield* this.wait(.6);
  }

  /**
   * Dwie łapy naraz: jedna goni gracza cieniem, druga przecina mu drogę ucieczki pazurami (pas, nad którym można przeskoczyć).
   * Cień jest odrobinę wolniejszy od gracza; potem staje i łapa spada. Złoty cień puszcza falę. Złapany może się wyszarpać.
   */
  *grab() {
    const { fx, player, hud } = this.G, R = 3.4, LOCK = .55;
    for (let i = 0; i < 2; i++) {
      const HUNT = this.vary('grab', [.95, 1.3, 1.75]), wave = Math.random() < .4;
      const a = this.toPlayer(), side = player.pos.x * Math.cos(a) - player.pos.z * Math.sin(a) > 0 ? 1 : -1;
      const hand = this.hands[(i % 2 ? -side : side) > 0 ? 1 : 0];
      const p = new THREE.Vector3(this.prey.pos.x, 0, this.prey.pos.z), mark = fx.telegraph(p, { r: R, dur: HUNT + LOCK, color: wave ? GOLDEN : [1.7, .25, .9] });
      play('charge');
      const other = this.hands.find((h) => h !== hand); let cut = null;
      for (let t = 0; t < HUNT + LOCK;) {
        const dt = yield; t += dt;
        if (!cut && t > .12) cut = this.sweep(other); cut?.step(dt);
        if (t < HUNT) {
          const dx = this.prey.pos.x - p.x, dz = this.prey.pos.z - p.z, d = Math.hypot(dx, dz), q = d ? Math.min(1, 8 * dt / d) : 0;
          p.x += dx * q; p.z += dz * q;
          mark.obj.position.x = p.x; mark.obj.position.z = p.z;
        }
        hand.over = { x: p.x, y: t > HUNT + LOCK - .12 ? .9 : 7.5, z: p.z };
        this.turn(3, dt);
      }
      fx.shake(.4); play('thud'); fx.ring(p, TOXIC, R * 1.3, .3);
      fx.burst(p, { n: 45, color: ORANGE, speed: 11, gravity: 16, up: 5, life: .6 });
      const hit = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < R - .2 && player.pos.y < 3 && player.hurt(8, null, 45);
      if (hit !== true || player.hp <= 0) { // pudło: łapa na chwilę grzęźnie
        if (wave && hit !== 'parry') this.addWave(p, { r: .8, hold: .45 });
        yield* this.wait(.55); hand.over = other.over = null; continue;
      }

      cut?.stop(); const held = player.held = { hand, pulls: 0 };
      this.mouthTo = 1; hud.attack('Złapany! Szarp się: klikaj Spację!', 1.9); play('roar');
      for (let t = 0; t < 1.7 && held.pulls < 6;) {
        t += yield;
        const m = this.mouthPos();
        hand.over = { x: m.x + Math.sin(this.angle) * 3.2, y: m.y + 1.6, z: m.z + Math.cos(this.angle) * 3.2, size: 1.05 };
      }
      player.held = null; player.grounded = false;
      const s = Math.sin(this.angle), c = Math.cos(this.angle);
      if (held.pulls >= 6) { player.iframes = .8; hud.number(player.center, 'Wolny!', '#8ff0e0', true); play('parry'); player.vel.set(s * 9, 6, c * 9); }
      else { player.iframes = 0; player.hurt(12, null, 0); player.vel.set(s * 20, 7, c * 20); fx.burst(this.mouthPos(), { n: 50, color: HOT, speed: 14 }); play('boom'); }
      hand.over = other.over = null; this.mouthTo = 0;
      yield* this.wait(.8);
    }
    yield* this.wait(.3);
  }

  /** Łapa h tnie w poprzek drogi, którą ucieka gracz. step() prowadzi ją klatka po klatce, stop() przerywa. */
  sweep(h) {
    const { fx, player } = this.G, { pos, vel } = this.prey, W = 3.2, L = 15, WARN = .95, SWEEP = .22, v = Math.hypot(vel.x, vel.z), run = v > 3 ? Math.atan2(vel.x, vel.z) : this.toPlayer() + pick([-1, 1]) * Math.PI / 2, far = Math.max(4.5, v * 1.05);
    const a = run + pick([-1, 1]) * (Math.PI / 2 + (Math.random() - .5) * .5), s = Math.sin(a), c = Math.cos(a), o = new THREE.Vector3(pos.x + Math.sin(run) * far, 0, pos.z + Math.cos(run) * far).clampLength(0, ARENA_R - 3), at = (q) => ({ x: o.x + s * q, y: 0, z: o.z + c * q });
    const mark = fx.telegraph(at(-L / 2), { w: W, len: L, angle: a, dur: WARN + SWEEP }); let t = 0, cut = false, hit = false;
    return {
      step: (dt) => {
        t += dt; const k = (t - WARN) / SWEEP;
        if (k < 0) { h.over = { ...at(-L / 2 - 1.5 - 1.5 * Math.max(0, t / WARN - .6)), y: 3.4, yaw: a, pitch: -.35 - .4 * t / WARN, size: 1.25 }; return; }
        if (!cut) { cut = true; play('slash'); play('rip'); fx.shake(.4); const m = clawMarks(W, L), p = at(0), u = m.material.uniforms; m.position.set(p.x, .08, p.z); m.rotation.y = a; fx.mesh(m, .6, (q) => { u.uF.value = Math.min(1, q * .6 / SWEEP); u.uK.value = Math.max(0, (q - .4) / .6); }); }
        if (k > 1) { h.over = { ...at(L / 2 + 1), y: 4, yaw: a, size: 1.25 }; return; }
        const q = -L / 2 + L * k; h.over = { ...at(q), y: 1.15, yaw: a, pitch: .38, size: 1.25, snap: true }; fx.burst({ ...at(q + 2.6), y: .2 }, { n: 4, color: ORANGE, speed: 6, up: 6, gravity: 16, size: .25, life: .4, spread: 1.6 });
        const x = player.pos.x - o.x, z = player.pos.z - o.z, along = x * s + z * c, off = Math.abs(x * c - z * s);
        if (!hit && q + 2.6 >= along) { hit = true; if (Math.abs(along) < L / 2 && off < W / 2 - .15 && player.pos.y < 1.3) player.hurt(12, at(q), 20); }
      },
      stop: () => { fx.remove(mark); h.over = null; },
    };
  }

  /** Podchodzi do gracza, aż znajdzie się w zadanej odległości. */
  approach(dist, speed, dt) {
    const p = this.prey.pos;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > dist && Math.hypot(this.pos.x, this.pos.z) < 14) this.moveTo(p.x, p.z, speed, dt);
  }

  /** Odłamek w miejsce, do którego gracz zmierza. */
  snipe() {
    const { pos, vel } = this.prey;
    this.addDrop(pos.x + vel.x * .5, pos.z + vel.z * .5, 3, { dur: .95, dmg: 13 });
  }

  /** Presja obok głównego ataku: duet albo odłamek w spokojnej chwili. */
  press(dt) {
    if (this.stunned || this.invuln || !this.script || this.vortex) return;
    const d = this.duet;
    if (d && this.last === this.prev && (d.t -= dt) <= 0) {
      d.t = d.every;
      if (d.kind === "wave") { this.addWave(this.pos, { r: 3, hold: .5 }); play("thud"); } else if (d.kind === "volley") this.volley(3, .42, 11.5); // rzadki wachlarz: wystarczy krok w bok
      else this[d.kind]();
    }
    if (SNIPE_OK.includes(this.last) && (this.snipeT = (this.snipeT ?? .8) - dt) <= 0) { this.snipeT = 1.1; this.snipe(); }
  }

  /** Dodatkowe strzały w trakcie innych ataków: zmuszają do ruchu i dają okazje do odbicia. */
  volley(n = 2 + this.phase, gap = .2, speed = 14, from = this) {
    const { orbs } = this.G, m = this.mouthPos(from || this), { pos } = this.prey;
    const a = Math.atan2(pos.x - m.x, pos.z - m.z);
    for (let i = 0; i < n; i++) {
      const b = a + (i - (n - 1) / 2) * gap;
      orbs.spawn(m.x, m.y, m.z, Math.sin(b) * speed, Math.cos(b) * speed, 10);
    }
    play('orb');
  }

  /** hold = jak długo fala zbiera się w miejscu, zanim ruszy (gdy rodzi się blisko gracza). */
  addWave(at, { r = 3, hold = 0, far = ARENA_R + 6, low = [1.5, .16, .08], high = [3.2, 1.5, .5] } = {}) {
    const m = new THREE.Mesh(shared('fala', () => new THREE.TorusGeometry(10, .55, 8, 120).rotateX(Math.PI / 2)),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uR: { value: 3 }, uA: { value: 1 }, uLow: { value: low }, uHigh: { value: high } },
        // rośnie tylko promień, grubość fali zostaje stała
        vertexShader: `uniform float uR; varying float vH;
          void main(){ vec2 d = normalize(position.xz); float off = length(position.xz) - 10.; vH = position.y;
            vec2 q = d * (uR + off); gl_Position = projectionMatrix * modelViewMatrix * vec4(q.x, position.y, q.y, 1.); }`,
        fragmentShader: `uniform float uA; uniform vec3 uLow, uHigh; varying float vH;
          void main(){ gl_FragColor = vec4(mix(uLow, uHigh, smoothstep(0.,.55,vH)), uA * .85); }`,
      }));
    m.frustumCulled = false;
    m.position.set(at.x, .3, at.z);
    const w = { x: at.x, z: at.z, r, hold, hit: false };
    this.waves.push(w);
    this.G.fx.mesh(m, 4, (k, dt, obj, e) => {
      m.material.uniforms.uR.value = w.r;
      m.material.uniforms.uA.value = THREE.MathUtils.clamp((far - w.r) / 8, 0, 1);
      if (!this.waves.includes(w)) this.G.fx.remove(e);
    });
  }

  addDrop(x, z, r, { kind = 'rock', dur = 1.1, dmg = 15, poise = 8, color, ...rest } = {}) {
    const d = Math.hypot(x, z), lim = ARENA_R - 2;
    if (d > lim) { x *= lim / d; z *= lim / d; }
    const { fx } = this.G, p = new THREE.Vector3(x, 0, z);
    fx.telegraph(p, { r, dur, ...(kind === 'bolt' ? { color: [1.3, .2, 1.6] } : color ? { color } : {}) });
    if (kind === 'rock') {
      const m = new THREE.Mesh(shared('skala', () => new THREE.DodecahedronGeometry(1)), toon({ color: 0x55304a, emissive: 0xff3030, emissiveIntensity: .45, flatShading: true }));
      m.scale.setScalar(r * .36);
      fx.mesh(m, dur, (k, dt) => {
        m.position.set(x, 34 * (1 - k * k) + .5, z); m.rotation.x += dt * 5;
        if (dt) fx.burst(m.position, { n: 2, color: HOT, speed: 1, size: .6, life: .4 });
      });
    }
    this.drops.push({ p, r, t: dur, kind, dmg, poise, ...rest });
    return p;
  }

  updateDrops(dt) {
    const { fx, player, arena } = this.G;
    for (const d of [...this.drops]) {
      d.t -= dt;
      if (d.hand?.over && d.t < .13) Object.assign(d.hand.over, { x: d.p.x, y: .7, z: d.p.z });
      if (d.t > 0) continue;
      const i = this.drops.indexOf(d);
      if (i < 0) continue; // odbicie mogło właśnie ogłuszyć bossa i wyczyścić listę
      this.drops.splice(i, 1);
      if (d.wave) this.addWave(d.p, { r: .8, hold: .45 });
      if (d.kind === 'bolt') {
        const sky = d.p.clone().setY(30);
        fx.lightning(sky, d.p, TOXIC, .35, .12);
        if (d.prev) fx.lightning(d.prev.clone().setY(1), d.p.clone().setY(1), TOXIC, .3, .05);
        fx.light(d.p.clone().setY(2), 0xff55ff, 160, .3); play('lightning');
        fx.ring(d.p, TOXIC, d.r * 1.3, .3);
      } else if (d.kind === 'blood') { // słup krwi
        geyser(fx, d.p.x, 0, d.p.z, { color: [2.6, .06, .12], h: 9, r: d.r * .75, dur: .7 });
        fx.burst(d.p, { n: 45, color: [3.2, .12, .1], speed: 8, size: .45, life: .9, gravity: 20, up: 13 }); fx.ring(d.p, [2.6, .1, .1], d.r * 1.3, .3); fx.shake(.12); play('carve');
      } else if (d.kind === 'giant') {
        meteorImpact(this.G, d.p, 1.3);
        arena.ignite(arena.at(d.p.x, d.p.z), .8, 6);
        this.addWave(d.p, { r: .8, hold: .3 });
      } else {
        fx.burst(d.p, { n: d.kind === 'fist' ? 50 : 28, color: ORANGE, speed: 11, size: .45, life: .6, gravity: 16, up: 5 });
        fx.ring(d.p, ORANGE, d.r * 1.3, .3); fx.shake(d.kind === 'fist' ? .3 : .08); play('thud');
      }
      if (Math.hypot(player.pos.x - d.p.x, player.pos.z - d.p.z) < d.r && player.pos.y < 3 && player.pos.y > -2) player.hurt(d.dmg, d.p, d.poise);
      this.G.spells.touch(d.p, d.r);
    }
  }

  mouthPos({ center, angle } = this) { return new THREE.Vector3(center.x + Math.sin(angle) * 3, center.y - .5, center.z + Math.cos(angle) * 3); }
  endBeam() { if (this.beam) { this.G.fx.dispose(this.beam); this.beam = null; } }

  // ---------- pętla
  update(dt) {
    const { player, fx } = this.G;
    if (this.hp > 0) {
      this.castCd -= dt; this.stealCd -= dt; this.evadeCd -= dt; this.guardCd -= dt; this.toughT -= dt;
      if (this.evade) { this.moveTo(this.evade.x, this.evade.z, 30, dt); fx.burst(this.center, { n: 5, color: HOT, speed: 4, size: .8, life: .4, spread: 4 }); if ((this.evade.t -= dt) <= 0) this.evade = null; }
      if ((this.poiseT -= dt) <= 0 && !this.stunned) this.poise = Math.max(0, this.poise - 5 * dt);
      const script = this.script;
      if (script) {
        // atak mógł zostać przerwany w środku kroku (ogłuszenie, faza), wtedy nie kasujemy następcy
        if (script.next(dt).done && this.script === script) { this.script = null; this.afterScript(); }
      } else {
        this.turn(2.5, dt);
        this.moveTo(this.roam.x, this.roam.z, 8, dt);
        if ((this.idle -= dt) <= 0) this.next();
      }
      if (!this.stunned && !this.invuln && (!this.script || VOLLEY_OK.includes(this.last)) && !this.vortex && (this.harassT -= dt) <= 0) { this.harassT = HARASS[this.phase - 1]; this.volley(); }
      this.press(dt);
      for (const w of [...this.waves]) {
        if (w.hold > 0) { w.hold -= dt; w.r = .8 + Math.sin(this.G.time * 45) * .12; } else w.r += 15.5 * dt;
        const d = Math.hypot(player.pos.x - w.x, player.pos.z - w.z);
        if (!w.hit && Math.abs(d - w.r) < .65 && player.pos.y < .6 && player.pos.y > -1) w.hit = !!player.hurt(14, w, 10);
        if (w.r > ARENA_R + 30) this.waves = this.waves.filter((q) => q !== w);
      }
      if (!this.stunned && !this.invuln) this.watch(dt);
      { const { vel } = this.prey, h = Math.atan2(vel.x, vel.z), run = Math.hypot(vel.x, vel.z) > 4, turn = run && dt ? THREE.MathUtils.clamp(wrap(h - (this.heading ?? h)) / dt, -1.2, 1.2) : 0; this.heading = h; this.veer = (this.veer || 0) + (turn - (this.veer || 0)) * (1 - Math.exp(-4 * dt)); } // jak mocno gracz skręca w biegu
      this.readDash(dt);
      this.updateDrops(dt);
      this.updateHook(dt);
      this.updateVortex(dt);
      this.updateStolen(dt);
    }
    this.animate(dt);
  }

  animate(dt) {
    VEIL.value = this.G.state === 'playing' && this.hp > 0 && !this.G.ult?.active ? 1 : 0;
    const t = this.G.time, ease = (k) => 1 - Math.exp(-k * dt);
    this.hover += (this.hoverTo - this.hover) * ease(this.hoverTo < 4 ? 14 : 4);
    this.mouth += (this.mouthTo - this.mouth) * ease(7);
    this.spread += (this.spreadTo - this.spread) * ease(this.hp > 0 ? 4 : 1);
    this.flash = Math.max(0, this.flash - dt * 4); this.cueT = Math.max(0, this.cueT - dt);
    this.recoil = Math.max(0, this.recoil - dt * 3);
    const wob = this.stunned ? 1 : 0, calm = this.stunned ? .2 : 1;
    this.center.set(this.pos.x, this.hover + Math.sin(t * 1.6) * .22 * calm, this.pos.z);
    this.mesh.position.copy(this.center);
    this.mesh.position.x -= Math.sin(this.angle) * this.recoil * .9;
    this.mesh.position.z -= Math.cos(this.angle) * this.recoil * .9;
    this.mesh.rotation.set(Math.sin(t * 1.1) * .04 - this.recoil * .3 + wob * .3 + this.tilt.x, this.angle, Math.sin(t * (wob ? 5 : .9)) * (.05 + wob * .1) + this.tilt.z);
    this.lower.rotation.x = .04 + this.mouth * .5;
    this.upper.rotation.x = -this.mouth * .24;
    for (const s of this.shards) if (s.m.visible) s.m.position.copy(s.dir).multiplyScalar(s.r + this.spread + Math.sin(t * 2 + s.ph) * .06);
    for (const i of [1, 2]) { // maska pęka razem z fazami
      const piece = this.mask[i], whole = this.phase <= i;
      if (piece.visible && !whole && this.mesh.visible && this.hp > 0 && dt) { this.mesh.updateMatrixWorld(); this.dropMask(piece); }
      piece.visible = whole;
    }
    this.halo.rotation.z = -t * .12;
    for (const s of this.hoard) {
      const mine = s.id === this.stolen; s.heat += ((mine || this.trick ? 1 : 0) - s.heat) * ease(4); // skradziony spell rozżarza się w środku
      const a = s.a + t * .5, r = 1.72;
      s.m.position.set(Math.sin(a) * r, -.35 + s.y * .55 + Math.sin(t * 1.4 + s.a * 3) * .08, -.1 + Math.cos(a) * r); s.m.rotation.set(Math.sin(s.a * 5) * .5, t * .8 + s.a, Math.cos(s.a * 5) * .5);
      s.m.material.color.copy(s.color).multiplyScalar(.75 + this.mouth * .5 + s.heat * 2.4);
    }
    this.core.rotation.y = t * .6; this.core.visible = !this.trick; // w ciemnej paszczy od razu widać, kto ma kryształy
    this.core.scale.setScalar(1 + Math.sin(t * 5) * .03 + this.mouth * .08);
    this.coreMat.emissive.setHex(this.stunned ? 0xffb030 : 0xff2436);
    this.coreMat.emissiveIntensity = 1.4 + this.phase * .4 + this.mouth * 1.2 + this.flash * 3;
    if (this.cueT > 0) this.eyeMat.color.setRGB(6, 6, 7);
    else if (this.rage > 0) this.eyeMat.color.setRGB(5, .25, .12);
    else if (this.guarding) this.eyeMat.color.setRGB(1.8, 2.1, 3);
    else if (this.stunned) this.eyeMat.color.setRGB(.25, .2, .2); else this.eyeMat.color.setRGB(2.5, .95 / this.phase, .14);
    for (const m of this.rocks) m.emissive.setRGB(this.flash * .2, this.flash * .08, this.flash * .06);
    this.glow.intensity = 14 + this.mouth * 34 + this.phase * 5;

    this.loot.visible = !!this.stolen && this.mesh.visible && !this.trick;
    this.loot.position.set(this.center.x + Math.cos(t * 1.7) * 5.2, this.center.y + 3 + Math.sin(t * 2.3) * .5, this.center.z + Math.sin(t * 1.7) * 5.2);
    this.loot.rotation.y = t * 3;

    const s = Math.sin(this.angle), c = Math.cos(this.angle), k = dt ? ease(9) : 1;
    for (const h of this.hands) {
      if (h.over) {
        const q = h.over.snap ? 1 : ease(h.over.y < 2 ? 30 : 11);
        h.pos.x += (h.over.x - h.pos.x) * q; h.pos.y += (h.over.y - h.pos.y) * q; h.pos.z += (h.over.z - h.pos.z) * q;
      } else {
        const lx = h.sx * (6 + this.spread), lz = 1.6;
        const x = this.pos.x + c * lx + s * lz, z = this.pos.z - s * lx + c * lz;
        const y = this.stunned ? .8 : Math.max(.8, 3.8 + h.lift + Math.sin(t * 1.8 + h.sx) * .35);
        h.pos.x += (x - h.pos.x) * k; h.pos.y += (y - h.pos.y) * (h.lift < 0 ? ease(24) : k); h.pos.z += (z - h.pos.z) * k;
      }
      h.h.position.copy(h.pos); h.h.rotation.set(h.over?.pitch ?? 0, h.over?.yaw ?? this.angle, h.over?.roll ?? 0); h.h.scale.setScalar(h.over ? h.over.size ?? 1.5 : 1);
    }
  }
}

Object.assign(Boss.prototype, cutting, stolen);
