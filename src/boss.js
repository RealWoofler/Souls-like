import * as THREE from 'three';
import { toon, seeThrough, VEIL } from './toon.js?v=cb0275b6';
import { ARENA_R } from './world.js?v=cb0275b6';
import { SPELLS, suction } from './spells.js?v=cb0275b6';
import { play, hush } from './audio.js?v=cb0275b6';
import { lane, shared } from './fx.js?v=cb0275b6';
import { poglos } from './fale.js?v=cb0275b6';
import { HALF, shockwave } from './fala_malgora.js?v=cb0275b6';
import { cutting } from './ciecie.js?v=cb0275b6';
import { stolen } from './kradzione.js?v=cb0275b6';
import { perFrame } from './iskry.js?v=cb0275b6';
import { Maw } from './pysk.js?v=cb0275b6';
import { RuchMalgora } from './malgor_ruch.js?v=cb0275b6';
import { Przemiana } from './przemiany.js?v=cb0275b6';
import { bolt, gulp, gush, hungryEnd, hungrySun, inkHit, post, rip, strand, sunBreak, sunFall, sunShard } from './nadgryzione.js?v=cb0275b6';
import { chips, seeMage, star } from './nadgryziony_tusz.js?v=cb0275b6';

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
export const STUN = { poise: 260, grow: 1.3, time: 3.4, dmg: 1.5 }, TOUGH = 15;
/** Co wybiera chętniej, gdy gracz trzyma się daleko albo blisko. */
const FAR = ["charge", "walls", "breath", "grab", "clap"], NEAR = ["breath", "slam", "fists", "rake"];
/** Natarcie: co ile sekund rusza na odległego gracza, zanim zacznie atak z bliska. */
const MARCH = [6, 5, 4];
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
  hole: 'Głodne zaćmienie: zjada strzały i nimi pluje!',
  meteor: 'Rozbite słońce: uważaj na odłamki!',
  cut: 'Cięcie Ciszy: zejdź z linii!',
  spears: 'Las włóczni: wyrywają się i polują na ciebie!',
  shade: 'Sobowtór: cienie oddają ciosy, bij w tego, z którego kapie złoto!',
  pact: 'Krwawy szał: krew tryska przed tobą, ale łatwiej go zranić!',
  wyrok: 'Odroczony wyrok: nacina twój ślad, zejdź z niego!',
  slowo: 'Ostatnie słowo: zamilkł. Nie strzelaj!',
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
const stolenLoud = { chain: 1, pact: 1, cut: 1, spears: 1, shade: 1, wyrok: 1, slowo: 1 };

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
    this.copies = []; this.marks = []; this.tells = []; this.rage = 0;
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
  /**
   * Rdzeń ciała do trafień: odcinek, wokół którego liczy się `radius`. Postać ze szkieletem (stopy i głowa) ma go od stóp
   * do czubka głowy, więc strzał w nogi też trafia. Bez szkieletu to sam środek, czyli zwykła kula.
   */
  hitCore() {
    const J = this.J, a = (this._coreA ??= new THREE.Vector3()), b = (this._coreB ??= new THREE.Vector3());
    if (!J?.head || !J.footL || !J.footR || !this.mesh.visible) { b.copy(a.copy(this.center)).y += this.ruch?.wyzej ?? 0; return [a, b]; } // Malgor w nowym ruchu wisi wyżej, więc pole sięga tyle samo wyżej
    const y = J.footL.getWorldPosition(a).y; J.footR.getWorldPosition(a); a.set(this.center.x, Math.min(y, a.y) + this.radius * .45, this.center.z);
    J.head.getWorldPosition(b).y += .7; return [a, b];
  }
  /** Najbliższy punkt rdzenia ciała. */
  nearest(p, out = new THREE.Vector3()) {
    const [a, b] = this.hitCore(), ab = b.clone().sub(a), L = ab.lengthSq();
    return out.copy(a).addScaledVector(ab, L > 1e-6 ? Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / L)) : 0);
  }
  /** Czy punkt jest w ciele (k: zapas względem promienia). */
  hits(p, k = 1) { return p.distanceTo(this.nearest(p)) < this.radius * k; }
  /** Promień z o w kierunku dir (jednostkowy): jak daleko wchodzi w ciało, albo -1, gdy mija. */
  rayHit(o, dir) {
    const [a, b] = this.hitCore(), v = b.clone().sub(a), w = o.clone().sub(a), bb = dir.dot(v), c = v.lengthSq(), d = dir.dot(w), e = v.dot(w), den = c - bb * bb;
    const s = c < 1e-6 ? 0 : Math.min(1, Math.max(0, den > 1e-6 ? (e - bb * d) / den : 0)), q = a.clone().addScaledVector(v, s), t = q.clone().sub(o).dot(dir);
    const miss2 = q.distanceToSquared(o.clone().addScaledVector(dir, t)), r2 = this.radius ** 2;
    return t > 0 && miss2 < r2 ? t - Math.sqrt(r2 - miss2) : -1;
  }
  hide(on = true) { for (const o of [this.mesh, this.form.group, ...this.hands.map((h) => h.h), ...this.ghosts]) o.visible = !on; }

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
    this.maw = new Maw(this); this.core = this.maw.throat;
    g.add(this.core, this.upper, this.lower);
    this.halo = new THREE.Group(); g.add(this.halo);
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

    this.ruch = new RuchMalgora(this); // nowe ruchy (malgor_ruch.js); ataki spoza listy NOWE rysuje jeszcze stary układ
    this.form = new Przemiana(this); // skradzione zaklęcie widać po całym ciele
  }

  reset() {
    this.clearAttacks(); this.regrow();
    this.hp = this.maxHp;
    this.phase = 1;
    this.poise = 0; this.maxPoise = STUN.poise; this.poiseT = 0; this.toughT = 0;
    this.stunned = false; this.invuln = false;
    this.stolen = null; this.castCd = 0; this.stealCd = 12;
    this.harassT = 4; this.duet = null; this.cueT = 0; this.feints = 0; this.tilt.set(0, 0, 0);
    this.lesson = null; this.forgetHabits(); this.G.hud.lesson("");
    this.combo = COMBO[0]; this.evade = null; this.evadeCd = 0; this.guardCd = 8; this.readCd = 0; this.marchCd = 3;
    this.pos.set(0, 0, 0); this.roam = { x: 0, z: 0 };
    this.angle = 0;
    this.lift = this.landT = this.passUntil = 0;
    this.hover = 5.2; this.hoverTo = 5.2;
    this.mouth = 0; this.mouthTo = 0;
    this.flash = 0; this.spread = 0; this.spreadTo = 0; this.recoil = 0;
    this.script = null; this.last = null; this.bag = [];
    this.idle = 1.4;
    this.mesh.visible = true; this.maw.gapeT = this.gape = 0; this.form.reset();
    for (const s of this.shards) s.m.visible = true;
    for (const h of this.hands) { h.h.visible = true; h.pos.set(h.sx * 6, 3.5, 1); }
    this.center.set(0, this.hover, 0);
    this.G.hud.attack('');
    this.G.world.setMood(0);
    this.ruch?.reset(); this.animate(0);
  }

  /** Dźwięk, który trwa razem z atakiem: przerwany atak zabiera go ze sobą, a dokończony wybrzmiewa do końca. */
  sound(name) { (this.sounds ??= {})[name] = play(name); }
  quiet() { for (const k in this.sounds) hush(this.sounds[k]); this.sounds = {}; }

  clearAttacks() {
    this.akt = null; // co robią teraz łapy: czyta to tylko obraz (malgor_ruch.js)
    this.quiet();
    this.dropTells(); this.marks.length = 0; if (this.net) this.net.marks = [];
    this.endBeam(); this.endVortex(); this.endHook(); this.endNet(); this.endStolen(); this.evade = null;
    this.waves = []; this.drops = []; this.guarding = this.leaping = false; this.G.player.held = null;
    for (const h of this.hands) { h.lift = 0; h.over = null; }
    for (const g of this.ghosts) g.visible = false;
    this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0; this.tilt.set(0, 0, 0);
  }

  // ---------- obrażenia, równowaga, fazy
  hurt(dmg, at, o = {}) {
    const { hud, fx } = this.G; let { big = false, poise = 0, bolt = false, source = 'spell' } = o;
    if (this.hp <= 0) return;
    if (this.invuln) { hud.number(at, 'odporny', '#9aa4b8'); return; }
    if (this.milczy && source !== 'ult') return this.uslyszal(at); // skradzione Ostatnie słowo
    if (this.guarding) {
      if (bolt) return this.deflect(at);
      this.breakGuard(); poise += 45;
    }
    this.habits.dmg += dmg; if (bolt) this.habits.bolt += dmg;
    dmg = this.G.spells.odrocz(dmg, o); // Odroczony wyrok: większa część ciosu czeka w karbach
    if (this.stunned) { if (!o.sad) dmg *= STUN.dmg; } // karby mają już w sobie premię z chwili trafienia, więc otwarcie jej nie dolicza drugi raz
    // otwarta paszcza to słaby punkt
    else if (this.mouth > .55) { dmg *= 1.25; poise *= 1.5; }
    if (this.rage > 0) dmg *= 1.35; // w szale nie pilnuje się wcale
    this.hp -= dmg; this.G.shards.feed(dmg, source);
    if (big && !bolt && source === 'spell') this.G.ult.gain(4);
    this.flash = big ? 1 : .35; this.ruch?.trafiony(at, big);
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
    if (big && !bolt) fx.burst(at, { n: 18, color: ORANGE, speed: 9, gravity: 12, life: .6 });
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
    if (this.last === 'transition' && this.script) return; // przemiana już czeka na swoją klatkę: ogłuszenie by ją skasowało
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
    for (const o of piece.children) o.traverse((m) => { if (m.isMesh) { const q = this.form.piece(m.geometry.clone().translate(-local.x, -local.y, -local.z), m.material); q.castShadow = true; g.add(q); } });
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
    fx.shake(.8); poglos(this.G, this.pos, [4, 3, 1], 16, .7); fx.light(this.center, 0xffcc55, 500, .6);
    hud.attack(this.lesson ? 'Ogłuszony! Zapomniał, czego się nauczył!' : 'Ogłuszony! Uderzaj!', 3.5);
    this.lesson = null; hud.lesson('');
    play('stagger'); this.G.hitstop(.16);
    if (this.stolen) this.giveBack();
    this.G.shards.spawn(3);
    const D = STUN.time; this.gra('pada', D);
    yield* this.wait(D, (k) => { this.poise = this.maxPoise * (1 - k); });
    this.stunned = false; this.poise = 0; this.maxPoise *= STUN.grow; this.toughT = TOUGH;
    // najpierw wyraźnie się podnosi, dopiero potem uderza falą: jest czas odskoczyć
    this.mouthTo = 0; this.hoverTo = 8; this.gra('zbiera', .7);
    play('roar'); hud.attack('Malgor się budzi: skacz!', 1.4);
    yield* this.wait(.7, (k, dt) => this.turn(2, dt));
    this.hoverTo = 3.9; this.gra('spada', .14);
    yield* this.wait(.14);
    this.impact(); this.addWave(this.pos); this.gra('dobija', .6);
    this.hoverTo = 5.2;
    yield* this.wait(.6);
  }

  *transition(n) {
    const { fx, hud, orbs, arena, player, world } = this.G;
    this.clearAttacks(); orbs.scatter();
    this.stunned = false; this.invuln = true; this.poise = 0;
    this.bag = []; this.feints = FEINTS[n - 1]; this.mouthTo = 1; this.hoverTo = 8; this.spreadTo = 1.3;
    hud.attack(n === 2 ? 'Faza II: Uczta' : 'Faza III: Przejedzenie', 2.6, true);
    play('roar'); fx.shake(1); world.setMood((n - 1) / 2);
    player.heal(5);
    const from = this.pos.clone(); this.gra('bol', 1.4);
    yield* this.wait(1.4, (k, dt) => {
      this.pos.lerpVectors(from, new THREE.Vector3(), k);
      this.turn(2, dt); fx.shake(dt * 1.6);
      fx.burst(this.center, { n: perFrame(6, dt), color: HOT, speed: 14, size: .6, life: .6 });
    });
    arena.setPhase(n); this.gra('wsciek', .9);
    poglos(this.G, this.pos, HOT, 30, 1); play('boom');
    yield* this.wait(.9, (k, dt) => this.turn(2, dt));
    if (!this.stolen) this.steal();
    this.learn();
    this.spreadTo = 0; this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .6);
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
    this.stolen = s.id; this.castCd = 1.5; this.ruch?.polknij();
    for (const q of spells.hand) spells.used[q.id] = 0;
    spells.lose(s.id);
    this.form.steal();
    fx.burst(player.center, { n: 50, color: TOXIC, speed: 9 });
    hud.attack(`Malgor kradnie: ${s.name}! Ogłusz go, żeby odzyskać`, 3.5);
    play('steal');
  }

  giveBack() {
    const { spells, hud, player } = this.G, id = this.stolen;
    this.stolen = null; this.stealCd = 11; this.form.back();
    spells.cds[id] = 0;
    hud.number(player.center, 'Odzyskane!', '#8ff0e0', true);
  }

  endHook() { if (this.hook) { this.G.fx.dispose(this.hook.m); this.hook = null; } }

  *hookshot() {
    const { fx, scene } = this.G;
    this.mouthTo = 1; play('charge'); this.gra('czai', .75 * this.tempo);
    yield* this.wait(.75 * this.tempo, (k, dt) => { this.turn(4, dt); fx.burst(this.mouthPos(), { n: perFrame(4, dt), color: TOXIC, speed: 6, size: .6, life: .3 }); });
    this.endHook();
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.75, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, .6, 4) }));
    m.position.copy(this.mouthPos()); scene.add(m);
    this.hook = { m, v: this.prey.center.clone().sub(m.position).setLength(17), t: 0, home: true };
    play('steal');
    this.mouthTo = 0; this.gra('rzut', 1.1);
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
    fx.burst(p, { n: perFrame(4, dt), color: TOXIC, speed: 1.5, size: .8, life: .4 });
    if (p.distanceTo(player.center) < 1.5) {
      const r = player.hurt(8, p, 40);
      if (r === true) this.steal();
      if (r) { this.endHook(); return; }
      h.home = false; // zryw zrywa namierzanie
    }
    if (h.t > 5 || p.y < -3) this.endHook();
  }

  *cast() {
    this.castCd = 8; this.form.throws();
    yield* this[`cast_${this.stolen}`]();
  }

  pillar(p, net, delay) {
    post(this.G.fx, p, delay, () => this.net === net);
  }

  discharge(lines) {
    const { fx, player } = this.G, P = player.pos; let hit = false;
    for (const [m, q] of lines) {
      const dx = q.x - m.x, dz = q.z - m.z, len = Math.hypot(dx, dz), along = ((P.x - m.x) * dx + (P.z - m.z) * dz) / len, off = Math.abs((P.x - m.x) * dz - (P.z - m.z) * dx) / len;
      const R = ARENA_R, sx = dx / len, sz = dz / len, b = m.x * sx + m.z * sz, end = m.clone().setY(0).add(new THREE.Vector3(sx, 0, sz).multiplyScalar(Math.min(len, -b + Math.sqrt(Math.max(0, b * b - m.x * m.x - m.z * m.z + R * R))))); // rysunek kończy się na krawędzi areny, trafienie liczy się jak dawniej
      rip(fx, m.clone().setY(0), end, 2.4, { dur: .6, run: .06, spikes: 0 }); bolt(fx, m.clone().setY(2.2), end.clone().setY(1), { w: .42, dur: .4 }); star(fx, m.clone().setY(2.4), 1.6, { arms: 7, dur: .24 });
      if (off < 1.2 && along > 0 && along < len && P.y < 2) hit = true;
    }
    play('lightning'); fx.shake(.4); fx.light(this.center, 0xff3366, 200, .3);
    if (hit) player.hurt(15, null, 16);
  }

  endNet() { if (this.net) { for (const e of this.net.marks) this.G.fx.remove(e); this.net = null; } }

  *cast_hole() {
    const { fx } = this.G;
    this.mouthTo = 1; play('charge');
    const d = this.pos.clone().sub(this.prey.pos).setY(0).setLength(7);
    const p = new THREE.Vector3(this.prey.pos.x + d.x, 2.6, this.prey.pos.z + d.z);
    this.tell(p, { r: 8, dur: 4.1, color: [1.3, .15, 1.5] });
    this.gra('zbiera', .7); yield* this.wait(.7, (k, dt) => this.turn(3, dt));
    this.endVortex();
    star(fx, p, 2.6, { arms: 7 }); this.vortex = { p, e: hungrySun(fx, p), t: 0, eaten: 0 };
    this.sound('hole');
    this.mouthTo = 0;
    this.gra('dziura', 3.8); yield* this.wait(3.8, (k, dt) => this.turn(2, dt)); // zaczyna następny atak dopiero, gdy dziura się kończy i kule odlecą
  }

  /** Czarne słońce wciąga strzały gracza (każdy zapala mu promień), a na koniec spada w swój krąg i wypluwa je na wszystkie strony. */
  updateVortex(dt) {
    const h = this.vortex, { player, fx, scene, orbs } = this.G;
    if (!h) return;
    const D = 3.4, p = h.p, g = h.e.obj, u = g.material.uniforms;
    h.t += dt;
    h.news = Math.max(0, (h.news ?? 0) - dt * 3); u.uLit.value = Math.min(7, h.eaten); u.uNew.value = h.news;
    // wyrasta z lekkim nadmiarem, przed końcem nabiera powietrza, spada w swój krąg i zaciska zęby
    const { smoothstep: sm } = THREE.MathUtils, rise = sm(h.t, 0, .4), gasp = sm(h.t, D - .6, D - .22), drop = sm(h.t, D - .22, D);
    u.uK.value = rise; u.uBite.value = drop; g.position.y = p.y + gasp * .7 - drop * 1.6; g.scale.setScalar(3.5 * (.05 + .95 * rise + .18 * Math.sin(Math.min(1, h.t / .55) * Math.PI)) * (1 + h.eaten * .035 + h.news * .08 + gasp * .22 - drop * .3));
    const away = this.G.camera.position.distanceTo(p), near = 1 - sm(away, 7, 17), lean = near * Math.min(6, away * .5); u.uLean.value = lean; g.scale.multiplyScalar((1 - .5 * near) * (1 - lean / away)); g.position.y += 2.4 * near * rise * (1 - drop * .6); // z bliska jest mniejsze i wisi wyżej, więc pod nim widać maga i brzeg znacznika, a uLean wysuwa je przed ciało Malgora
    for (let i = perFrame(.17, dt); i--;) if (h.t < D - .7) strand(fx, g.position.clone());
    const bolts = this.G.spells.bolts;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const q = bolts[i].m.position; if (q.distanceTo(p) > 3.4) continue;
      gulp(fx, q, g.position);
      scene.remove(bolts[i].m); bolts.splice(i, 1); h.news = 1;
      if (h.eaten < 8 && ++h.eaten === 1) this.G.hud.number(p, 'Pożarty strzał!', '#ff8adf', true);
    }
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d < 18 && player.dashT <= 0) { player.pos.x += dx / d * 4.8 * dt; player.pos.z += dz / d * 4.8 * dt; }
    if (d < 1.6 && player.pos.y < 3) player.hurt(14, p);
    if (h.t < D) return;
    hungryEnd(fx, p, 8); fx.light(p, 0xff3366, 240, .4); fx.shake(.5); play('boom');
    if (d < 8) player.hurt(24, p, 22);
    if (this.vortex !== h) return; // odbicie mogło go właśnie ogłuszyć
    const n = 8 + h.eaten, a0 = Math.random() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; orbs.spawn(p.x + Math.sin(a) * 2, p.y, p.z + Math.cos(a) * 2, Math.sin(a) * 11.5, Math.cos(a) * 11.5, 10); }
    play('orb');
    this.endVortex();
  }
  endVortex() { if (this.vortex) { this.vortex.e.quit(); this.vortex = null; } }

  *cast_meteor() {
    const { player, fx } = this.G;
    this.mouthTo = 1; this.hoverTo = 7; play('roar'); this.gra('slonce', 2.25);
    const p = this.addDrop(this.prey.pos.x + this.prey.vel.x * .3, this.prey.pos.z + this.prey.vel.z * .3, 9, { kind: 'giant', dur: 2.2, dmg: 32, ink: .38 * (this.phase + 1) + .5 });
    star(fx, this.mouthPos(), 3); for (const e of sunFall(fx, this.mouthPos(), p, 2.2)) this.keep(e); this.sound('fall');
    yield* this.wait(2.25, (k, dt) => this.turn(2, dt));
    // słońce pęka: odłamki lecą łukiem, na zmianę w gracza i obok niego
    for (let i = 0; i <= this.phase; i++) {
      const a = Math.random() * TAU, r = i % 2 ? 6.5 : 0; this.gra('odlamek', .38, { nr: i });
      const to = this.addDrop(this.prey.pos.x + this.prey.vel.x * .45 + Math.sin(a) * r, this.prey.pos.z + this.prey.vel.z * .45 + Math.cos(a) * r, 3.3, { kind: 'ember', dur: 1.15, dmg: 14, ink: 1.6 });
      for (const e of sunShard(fx, p, to, 1.15)) this.keep(e);
      yield* this.wait(.38, (k, dt) => this.turn(2, dt));
    }
    this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', 1);
    yield* this.wait(1);
  }

  ember(from, to, dur, size = 1) {
    const { fx } = this.G, m = new THREE.Mesh(shared('skala', () => new THREE.DodecahedronGeometry(1)), toon({ color: 0x3a2420, emissive: 0xff5a14, emissiveIntensity: 1.6, flatShading: true }));
    m.scale.setScalar(size);
    this.keep(fx.mesh(m, dur, (k, dt) => {
      m.position.lerpVectors(from, to, k); m.position.y = .8 + 13 * 4 * k * (1 - k); m.rotation.x += dt * 8;
      if (dt) fx.burst(m.position, { n: perFrame(size < 1.2 && size !== 1 ? 1 : 4, dt), color: ORANGE, speed: 2, size: .8 * size, life: .45 });
    }));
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
    if (this.stolen && this.castCd <= 0) return this.start('cast');
    if (!this.stolen && this.phase > 1 && this.stealCd <= 0) { this.stealCd = 7; return this.start('hookshot'); }
    if (this.guardCd <= 0 && this.rage <= 0) { this.guardCd = [15, 12, 10][this.phase - 1] * (this.lesson === "bolt" ? .65 : 1); return this.start('guard'); }
    // czyta pozycję gracza, więc stanie w jednym miejscu przestaje się opłacać
    const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    this.roam = d > 8 ? { x: p.x, z: p.z } : { x: this.pos.x, z: this.pos.z }; // w przerwach też idzie na gracza
    const near = NEAR.filter((k) => ATTACKS[k].from <= this.phase && k !== this.prev);
    const march = d > 10 && this.marchCd <= 0 && this.rage <= 0; if (march) this.marchCd = MARCH[this.phase - 1];
    if ((march || d < 10) && Math.random() < .4) return this.start(pick(near), march); // reszta idzie z worka, żeby żaden atak nie wypadł z walki
    const liked = (d > (this.lesson === "far" ? 13 : 18) ? FAR : []).filter((k) => ATTACKS[k].from <= this.phase && k !== this.prev);
    if (!march && liked.length && Math.random() < (this.lesson === "far" ? .75 : .55)) return this.start(pick(liked));
    if (!this.bag.length) this.bag = Object.keys(ATTACKS).filter((k) => ATTACKS[k].from <= this.phase).sort(() => Math.random() - .5);
    if (this.bag[0] === this.prev && this.bag.length > 1) this.bag.push(this.bag.shift());
    const name = this.bag.shift(); this.start(name, march && name !== 'charge'); // szarża sama dopada gracza
  }
  /** marching: najpierw natarcie, potem atak. */
  start(name, marching = false) {
    this.last = this.prev = name; this.akt = null;
    this.script = this[name]();
    const duet = DUETS[name];
    this.duet = duet && Math.random() < DUET_CHANCE[this.phase - 1] ? { kind: duet[0], t: duet[1], every: duet[2] } : null;
    if (marching) {
      if (this.duet) this.duet.t += 2;
      this.G.hud.attack('Natarcie: zejdź mu z drogi!', 1.6);
      this.script = this.marched(name, this.script);
      return;
    }
    if (this.feints > 0 && ATTACKS[name] && Math.random() < FEINT_CHANCE) {
      const fake = pick(FAKES.filter((k) => k !== name)), real = this.script;
      this.feints--; if (this.duet) this.duet.t += 1.15;
      this.G.hud.attack(ATTACKS[fake].text, 1);
      this.script = this.tricked(fake, name, real);
      return;
    }
    const spell = SPELLS.find((s) => s.id === this.stolen);
    this.G.hud.attack(name === 'cast' ? STOLEN[spell.id] : name === 'guard' ? 'Garda: nie strzelaj, rozbij ją zaklęciem!' : name === 'hookshot' ? 'Kradzież: Shift albo odbij!' : ATTACKS[name].text, 2.2);
  }

  *tricked(fake, name, real) {
    yield* this.feint(fake);
    this.G.hud.attack(ATTACKS[name].text, 2.2);
    yield* real;
  }

  *marched(name, real) {
    yield* this.march();
    this.G.hud.attack(ATTACKS[name].text, 2.2);
    yield* real;
  }

  /** Natarcie: ciężko idzie na gracza, a łapy na zmianę biją w ziemię tuż przed nim. Biegnący gracz mu ucieknie, stojący nie. */
  *march() {
    const { fx } = this.G, STEP = .5, LAND = .7;
    this.hoverTo = 4.2; this.mouthTo = .3; play('roar');
    let next = .15, i = 0, clock = 0, lean = 0; this.akt = { n: 'march' };
    for (let t = 0; t < 2.4 || this.drops.some((d) => d.march);) {
      const dt = yield; t += dt; clock += dt;
      const p = this.prey.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (d < 7.5) t = Math.max(t, 2.4); // doszedł: czeka tylko, aż spadną łapy
      const beat = Math.sin(clock / STEP * Math.PI); lean += ((t < 2.4 ? 1 : 0) - lean) * (1 - Math.exp(-7 * dt));
      this.turn(3, dt); this.tilt.set(.14 * lean, 0, beat * .1 * lean);
      this.approach(7, t < 2.4 ? 6.5 + 3 * Math.abs(beat) : 4, dt);
      if (t < 2.4 && (next -= dt) <= 0) {
        next = STEP;
        const h = this.hands[i++ % 2], a = this.angle, f = Math.min(d, 10), x = h.sx * 1.8;
        const q = this.addDrop(this.pos.x + Math.sin(a) * f + Math.cos(a) * x, this.pos.z + Math.cos(a) * f - Math.sin(a) * x, 2.8, { kind: 'fist', dur: LAND, dmg: 13, poise: 14, hand: h, march: true });
        h.over = { x: q.x, y: 6.5, z: q.z };
      }
      if (Math.random() < dt * 20) fx.burst({ x: this.pos.x, y: .2, z: this.pos.z }, { n: 3, color: ORANGE, speed: 5, up: 3, size: .35, life: .4, spread: 3 });
    }
    this.tilt.set(0, 0, 0); this.mouthTo = 0; this.hoverTo = 5.2; this.akt = null;
    for (const h of this.hands) h.over = null;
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
    play("shield"); this.gra('zwiera', .55);
    for (let t = 0; t < 2.9;) {
      const dt = yield; t += dt;
      this.turn(3, dt); this.approach(7, 6, dt);
      for (const h of this.hands) h.over = front(h);
      // ręce najpierw się składają, dopiero potem garda działa
      if (t > .55 && !this.guarding) { this.guarding = true; this.gra('trzyma', 2.9 - t); fx.sphere(this.center, [1.6, 1.5, 2], 5.5, .35); }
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

  /** Tylko dla obrazu (malgor_ruch.js, malgor_pysk.js): co teraz robi pysk i łapy i przez ile sekund. Walka tego nie czyta. */
  gra(faza, T, o) { const n = this.last; this.akt = Object.assign(this.akt?.n === n ? this.akt : { n, nr: 0 }, { faza, T, s: 0 }, o); }

  deflect(at) {
    this.ruch?.oberwij(at);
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
    this.last = "rest"; this.script = this.rest(); this.ruch?.rozbita();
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
    if (this.leaping || (this.script && !CAN_EVADE.includes(this.last))) return; // w skoku koło na podłodze już obiecało, gdzie spadnie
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
    const { player } = this.G; this.akt = { n: 'fake', fake };
    play('charge');
    if (fake === 'slam') { this.hoverTo = 8.5; for (const h of this.hands) h.lift = 5; }
    if (fake === 'charge') { this.hoverTo = 3.7; this.mouthTo = 1; }
    if (fake === 'fists') this.mouthTo = .3;
    yield* this.wait(.75, (k, dt) => {
      this.turn(5, dt);
      if (fake === 'charge') this.tilt.x = -.35 * Math.sin(k * Math.PI);
      if (fake === 'fists') for (const h of this.hands) h.over = { x: player.pos.x + h.sx * 2, y: 9, z: player.pos.z };
    });
    this.tilt.x = 0; this.mouthTo = 0; this.hoverTo = 5.2; this.akt = null;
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
      this.gra(zone === 'away' ? 'wdech' : 'nadyma', dur, { wal: zone !== 'away' }); this.mouthTo = zone === 'away' ? 1 : .3; // otwarta paszcza = zaraz zacznie wciągać
      if (lo) this.tell(this.pos, { r: lo, dur });
      if (hi < out) this.tell(this.pos, { r: out, inner: hi / out, dur });
      play("charge");
      yield* this.wait(dur, (k, dt) => {
        this.turn(1.5, dt); if (zone !== 'away') return; // wdech: ciągnie gracza prosto do paszczy
        for (let j = perFrame(5 / 6, dt); j--;) suction(fx, this.mouthPos(), HOT, 9); const d = dist() || 1; if (d > 24 || player.dashT > 0) return;
        player.pos.x += (this.pos.x - player.pos.x) / d * 3.8 * dt; player.pos.z += (this.pos.z - player.pos.z) / d * 3.8 * dt;
      });
      for (let j = 0; j < 34; j++) {
        const a = Math.random() * TAU, inside = lo && (hi === out || j % 2), r = inside ? Math.sqrt(Math.random()) * lo : hi + 1 + Math.random() * 18;
        fx.burst({ x: this.pos.x + Math.sin(a) * r, y: .2, z: this.pos.z + Math.cos(a) * r }, { n: 6, color: inside ? ORANGE : HOT, speed: 3, up: 12, size: .8, life: .6 });
      }
      poglos(this.G, this.pos, ORANGE, hi < out ? 32 : R, .4); fx.shake(.35); play("boom");
      const d = dist(); this.gra('wybuch', .15);
      if (d < lo - .4 || d > hi + .4) player.hurt(16, this.pos, 14);
      // strefa może się powtórzyć albo zmienić na pierścień, więc nie da się biegać na pamięć
      const q = Math.random();
      zone = i === n - 2 ? 'away' : q < .25 ? zone : q < .55 ? 'band' : zone === 'close' ? 'away' : 'close';
      yield* this.wait(.15);
    }
    this.volley(3 + this.phase, .3, 13); this.recoil = .6; this.gra('pluje', .5); // wypluwa, co połknął
    this.hoverTo = 5.2; this.mouthTo = 0;
    yield* this.wait(.5);
  }

  /** Ściany kul z luką: równoległe, na krzyż albo na przemian z dwóch stron. Ruszają z brzegu, więc jest czas znaleźć przejście. */
  *walls() {
    const { orbs, player, fx } = this.G, rows = this.phase + 1;
    const kind = this.vary('walls', ['równo', 'krzyż', 'strony']), speed = pick([10, 11, 12.5]);
    this.mouthTo = .7; this.hoverTo = 7; play("roar"); this.gra('ryk', .4);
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
      play("steal"); this.gra('sciana', kind === 'równo' ? 1.45 : 2, { kier: a });
      yield* this.wait(kind === 'równo' ? 1.45 : 2, (k, dt) => { this.turn(1.5, dt); this.approach(8, 4, dt); });
    }
    this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .9);
    yield* this.wait(.9);
  }

  /** Fale: zwykła seria, podwójna ostatnia fala albo skok prosto na gracza. */
  *slam() {
    const n = this.phase === 1 ? 3 : 4, end = this.vary('slam', ['seria', 'podwójna', 'skok']);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (i === 1 && !last) { this.gra('skok', 1.6, { nr: i }); yield* this.leap(.35); continue; }
      if (last && end === 'skok') { this.cue(); this.gra('skok', 1.95, { nr: i }); yield* this.leap(); break; }
      this.hoverTo = 8.5;
      for (const h of this.hands) h.lift = 5;
      const T = (i ? pick([.38, .6, .95]) : .9) * this.tempo; this.gra('zbiera', T, { nr: i });
      yield* this.wait(T, (k, dt) => { this.turn(2, dt); this.approach(9, 7, dt); });
      yield* this.smash();
      yield* this.wait(.25);
      if (last && end === 'podwójna') { // zostaje przy ziemi i dokłada drugą falę
        this.cue(); this.gra('druga', .62); yield* this.wait(.62);
        this.impact(); this.addWave(this.pos); this.gra('dobija', .25);
        yield* this.wait(.25);
      }
    }
    for (const h of this.hands) h.lift = 0;
    this.hoverTo = 5.2; this.gra('gasnie', .35);
    yield* this.wait(.35);
  }

  *smash() {
    this.hoverTo = 3.9; this.gra('spada', .14);
    for (const h of this.hands) h.lift = -3.2;
    yield* this.wait(.14);
    this.hover = 3.9;
    this.impact(); this.addWave(this.pos); this.gra('dobija', .25);
  }

  /** Skacze w oznaczone miejsce, a z lądowania rusza fala. */
  *leap(rest = .7) {
    const { fx, player } = this.G, R = 6, from = this.pos.clone(), to = this.prey.pos.clone().addScaledVector(this.prey.vel, pick([0, .7, 1])).setY(0).clampLength(0, ARENA_R - 6);
    this.tell(to, { r: R, dur: 1.25 }); play('charge'); this.leaping = true;
    for (const h of this.hands) h.lift = 5;
    this.hoverTo = 11;
    yield* this.wait(1.1, (k) => { this.pos.lerpVectors(from, to, k * k * (3 - 2 * k)); });
    this.hoverTo = 3.7;
    for (const h of this.hands) h.lift = -3.2;
    yield* this.wait(.15);
    this.hover = 3.7; this.leaping = false; this.impact();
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
    this.mouthTo = 1; play('charge'); this.gra('bierze', .85 * this.tempo);
    yield* this.wait(.85 * this.tempo, (k, dt) => {
      this.turn(2, dt);
      this.G.fx.burst(this.center, { n: perFrame(3, dt), color: HOT, speed: 9, size: .5, life: .4 });
    });
    const shoot = (b) => { const s = Math.sin(b), c = Math.cos(b); orbs.spawn(this.pos.x + s * 3.5, 4, this.pos.z + c * 3.5, s * 9, c * 9, 11); };
    let a = Math.random() * TAU, next = 0, shots = 0;
    if (kind === 'pierścienie') {
      const n = 15;
      for (let i = 0; i < 3 + this.phase; i++) { // co drugi pierścień jest przesunięty o pół przerwy
        for (let j = 0; j < n; j++) shoot(a + (j + (i % 2) / 2) / n * TAU);
        play('orb'); this.recoil = .5; const d = pick([.6, .8, 1.05]); this.gra('pierscien', d);
        yield* this.wait(d, (k, dt) => this.turn(2, dt));
      }
    } else {
      const arms = this.phase === 1 ? 5 : 6, at = kind === 'raz' ? [.3 + Math.random() * .4] : [.25 + Math.random() * .12, .6 + Math.random() * .12];
      let flip = Math.random() < .5 ? 1 : -1; this.gra('wir', 3.8, { obrot: flip });
      yield* this.wait(3.8, (k, dt) => {
        if (k >= at[0]) { at.shift(); flip *= -1; this.cue(); if (this.akt) { this.akt.obrot = flip; this.akt.zwrot = this.akt.s; } }
        next -= dt;
        a += flip * dt * .75;
        this.angle += flip * dt * 2;
        if (next > 0) return;
        next = .19;
        for (let i = 0; i < arms; i++) shoot(a + i / arms * TAU);
        if (shots++ % 2) play('orb');
      });
    }
    this.mouthTo = 0; this.gra('gasnie', .4, { obrot: 0 });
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
    this.hoverTo = 3.4; this.mouthTo = 1; play('charge'); this.gra('bierze', 1.2);
    let a = this.toPlayer() + Math.PI / n;
    const start = this.angle, swing = wrap(a - start);
    const warn = Array.from({ length: n }, () => this.tell(this.pos, { w: 1.5, len: 60, dur: 1.2 }));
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
    this.sound('laser'); this.gra('promien', D);
    yield* this.wait(D, (k, dt) => {
      const t = k * D, on = Math.min(1, t / .5) * Math.min(1, (D - t) / .3);
      let back = 1;
      for (const T of turns) {
        if (t > T - .75 && !told.has(T)) { told.add(T); this.cue(); }
        back *= THREE.MathUtils.clamp((T - t) / .45, -1, 1);
      }
      a += flip * speed * on * back * dt;
      this.angle = a; if (this.akt) this.akt.obrot = flip * on * back;
      this.approach(9, 2.6, dt); beam.position.x = this.pos.x; beam.position.z = this.pos.z; // sunie na gracza razem z promieniem
      beam.rotation.y = a;
      beam.scale.set(1, Math.max(.01, on), 1);
      fx.shake(dt * 1.2);
      const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
      for (let i = 0; i < n; i++) {
        const b = a + i / n * TAU, s = Math.sin(b), c = Math.cos(b), q = Math.random() * 28 + 4;
        fx.burst({ x: this.pos.x + s * q, y: .2, z: this.pos.z + c * q }, { n: perFrame(2, dt), color: ORANGE, speed: 4, size: .35, life: .4, up: 2 });
        const along = dx * s + dz * c, side = dx * c - dz * s;
        // trafia dokładnie to, co widać: wąski promień przy samej ziemi
        if (on > .9 && along > 0 && Math.abs(side) < .75 && player.pos.y < .9) player.hurt(15, null, 12);
      }
    });
    this.endBeam();
    this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .6, { obrot: 0 });
    yield* this.wait(.6);
  }

  /** Skacze po arenie, a spod łap wylatują skały; między skokami sam je wypluwa. Każda salwa układa się inaczej: rozrzut, linia albo krąg, w którym najpierw trzeba poczekać, a potem uciec. */
  *rain() {
    this.mouthTo = .6; this.hoverTo = 6.5; this.spreadTo = .5; play('roar'); this.gra('ryk', .3);
    yield* this.wait(.3);
    const move = (k, dt) => { this.turn(1.5, dt); this.approach(12, 4, dt); }, mouth = () => this.mouthPos();
    for (let wave = 0; wave < (this.phase === 1 ? 3 : 4); wave++) {
      const hop = wave % 2 === 0; let from = mouth();
      if (hop) { this.gra('skok', 1.25); yield* this.leap(.05); from = this.pos.clone().setY(0); for (const h of this.hands) h.lift = 0; this.hoverTo = 6.5; } else { this.mouthTo = 1; this.recoil = .6; play('orb'); this.gra('pluje', .8 * this.tempo); }
      const toss = (x, z, r, dur = 1.1) => { if (Math.hypot(x, z) < ARENA_R - 2 || r > 3) this.ember(from, this.addDrop(x, z, r, { kind: 'ember', dur }), dur, r * .34); };
      const kind = wave ? this.vary('rain', ['rozrzut', 'linia', 'krąg', 'rozrzut']) : 'rozrzut', { x, z } = this.prey.pos, { vel } = this.prey, dalej = wave + 1 < (this.phase === 1 ? 3 : 4); if (hop) this.gra('laduje', kind === 'krąg' ? 1.12 : .8 * this.tempo, { dalej: dalej || kind === 'krąg' });
      if (kind === 'linia') {
        const a = this.toPlayer(); for (let i = 0; i < 9; i++) { const r = 5 + i * 3.4; toss(this.pos.x + Math.sin(a) * r, this.pos.z + Math.cos(a) * r, 2.4, .85 + i * .07); }
      } else if (kind === 'krąg') {
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; toss(x + Math.cos(a) * 6.2, z + Math.sin(a) * 6.2, 2.4); }
        yield* this.wait(1.12, move); from = mouth(); this.gra('pluje', .8 * this.tempo);
        toss(this.prey.pos.x, this.prey.pos.z, 3.2, .9);
      } else { // jedna skała celuje tam, gdzie gracz zmierza, reszta zasypuje okolicę
        const lead = this.lesson === 'side' ? .65 : .45; toss(x + vel.x * lead, z + vel.z * lead, 3.4);
        for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, r = 5 + Math.random() * 14; toss(x + Math.cos(a) * r, z + Math.sin(a) * r, 2.8); }
      }
      this.mouthTo = .6; yield* this.wait(.8 * this.tempo, move);
    }
    this.mouthTo = 0; this.hoverTo = 5.2; this.spreadTo = 0; this.gra('gasnie', .45);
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
    this.mouthTo = 0; this.hoverTo = 5.2; this.gra('gasnie', .45);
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
    const { fx, player, arena } = this.G, LOCK = .5, FAST = 44, HIT = this.body + .3, LANE = HIT * 2; // trafia przy dotknięciu ciała (ciało odpycha gracza na body), pas pokazuje ten sam zasięg
    this.hoverTo = 3.7; this.mouthTo = 1; this.gra('celuje', (first ? .3 : 0) + windup, { nr: (this.akt?.nr || 0) + 1 });
    if (first) yield* this.wait(.3, (k, dt) => this.turn(9, dt));
    const from = this.pos.clone().setY(0), trust = pick([.8, 1, 1]), see = (left) => this.foresee((left + .1 + Math.hypot(this.prey.pos.x - from.x, this.prey.pos.z - from.z) / FAST) * trust);
    let goal = see(windup), run = this.course(from, goal, part, edge), locked = false; const path = [...run.path], dirOf = () => path[1].clone().sub(from).normalize(), C = wave ? GOLDEN : [1.5, .16, .1];
    const mark = this.tell(new THREE.Vector3(), { w: LANE, path, dur: windup, color: C }), ink = mark.obj.material.uniforms.uC.value; ink.multiplyScalar(.55);
    play('charge'); let dir = dirOf();
    yield* this.wait(windup, (k, dt) => {
      if (!locked) { // dopóki tor jest przygaszony, skręca razem z graczem
        const now = see(windup * (1 - k)), q = 1 - Math.exp(-12 * dt); goal = { aim: goal.aim.lerp(now.aim, q), v: now.v && goal.v ? goal.v + wrap(now.v - goal.v) * q || .001 : now.v };
        run = this.course(from, goal, part, edge); path.splice(0, path.length, ...run.path); mark.obj.geometry.dispose(); mark.obj.geometry = lane(path, LANE); dir = dirOf();
        if (windup * (1 - k) <= LOCK) { locked = true; ink.setRGB(...C).multiplyScalar(1.5); play('snap'); fx.burst(this.center, { n: 24, color: HOT, speed: 12, size: .5, life: .3 }); }
      }
      const face = Math.atan2(dir.x, dir.z); this.angle += wrap(face - this.angle) * (1 - Math.exp(-12 * dt)); this.tilt.x = -.22 * Math.sin(k * Math.PI / 2); this.pos.copy(from).addScaledVector(dir, -k * 1.5 - Math.max(0, k - .7) * 2);
      if (k > .6 && Math.random() < dt * 40) fx.burst({ x: this.pos.x, y: .2, z: this.pos.z }, { n: 3, color: ORANGE, speed: 5, up: 3, size: .4, life: .4, spread: 3 });
    });
    const { at, total, bend } = run;
    const dur = Math.max(.15, total / FAST); mark.dur = windup + dur; let lit = false, parried = false;
    play('roar'); play('lunge'); this.gra('pedzi', dur);
    for (let t = 0, soaked = false; t < dur && !parried;) {
      const dt = yield; t += dt;
      const k = Math.min(1, t / dur), q = at(k), w = at(Math.min(1, k + .06)); this.pos.lerp(q, Math.min(1, .3 + k * 4)); if (k < .94) this.angle += wrap(Math.atan2(w.x - q.x, w.z - q.z) - this.angle) * Math.min(1, dt * 25);
      this.tilt.set(.16, 0, -bend * .45 * Math.sin(k * Math.PI)); this.mouthTo = Math.sin(t * 24) > -.3 ? 1 : 0; // kładzie się w zakręt i kłapie paszczą
      if (this.phase > 1 && part === 1 && k > .4 && !lit) { lit = true; arena.ignite(arena.at(this.pos.x, this.pos.z), 1.4, 3); } // pod jego ciężarem zapala się płyta
      fx.burst(this.center, { n: perFrame(8, dt), color: HOT, speed: 6, size: .9, life: .5, spread: 5 }); fx.burst({ x: this.pos.x, y: .2, z: this.pos.z }, { n: perFrame(4, dt), color: ORANGE, speed: 7, up: 5, size: .35, life: .5, gravity: 14, spread: 4 });
      if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < HIT && player.pos.y > -1.5) parried = player.hurt(22, this.pos, 48) === 'parry';
      if (!soaked && this.G.spells.double && Math.hypot(this.G.spells.double.pos.x - this.pos.x, this.G.spells.double.pos.z - this.pos.z) < 4) { soaked = true; this.G.spells.absorb(); }
    }
    this.tilt.set(0, 0, 0); this.mouthTo = 0; play('thud'); fx.remove(mark); this.gra(parried || edge ? 'odbity' : 'hamuje', edge ? .35 : .3);
    if (edge && !parried) { // wpadł na krawędź: iskry, gruz i od razu zawraca
      fx.shake(.9); play('crumble'); this.recoil = 1; poglos(this.G, this.pos, ORANGE, 12, .5); fx.burst(this.center, { n: 90, color: ORANGE, speed: 20, size: .5, life: .7, gravity: 18, spread: 4 });
      const back = this.pos.clone(), in2 = back.clone().setLength(Math.max(0, back.length() - 3)); this.rubble(2); yield* this.wait(.35, (k) => this.pos.lerpVectors(back, in2, 1 - (1 - k) ** 2)); return false;
    }
    fx.shake(.55); poglos(this.G, this.pos, ORANGE, 8, .4);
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
      this.tell({ x: p.x - ax * L, z: p.z - az * L }, { w: W * 2, len: L * 2, angle: yaw + Math.PI / 2, dur });
      play('charge'); const akt = this.akt = { n: 'clap', p, ax, az, yaw, T: dur, t: 0, s: 0, faza: 0 };
      yield* this.wait(dur - .1, (k, dt) => { akt.t = k * (dur - .1); put(L + Math.sin(k * 40) * .15); this.turn(3, dt); });
      yield* this.wait(.1, (k) => { akt.t = dur - .1 + k * .1; put(L * (1 - k) + .8); }); akt.faza = 1;
      for (const h of this.hands) h.pos.set(h.over.x, h.over.y, h.over.z);
      fx.shake(.6); play('thud'); fx.light(p.clone().setY(2), 0xff7733, 260, .3);
      fx.burst(p.clone().setY(2), { n: 80, color: ORANGE, speed: 20, size: .5, life: .5 });
      const dx = player.pos.x - p.x, dz = player.pos.z - p.z;
      if (Math.abs(dx * ax + dz * az) < L && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < W - .2 && player.pos.y < 3.4) player.hurt(17, p, 26);
      this.addWave(p, { r: .8, hold });
      yield* this.wait(hold, (k, dt) => fx.burst(p.clone().setY(1), { n: perFrame(3, dt), color: ORANGE, speed: 4, up: 3, size: .6, life: .3 }));
      put(4); akt.faza = 2; akt.s = 0; play('boom'); poglos(this.G, p, ORANGE, 5, .3);
      yield* this.wait(pick([.45, .65]));
    }
    this.akt = null;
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
      for (const l of lanes) this.tell(at(l.u, -32), { w: W, len: 64, angle: a, dur: dur + SWEEP }); // znika dopiero, gdy łapy przejadą
      const near = [...lanes].sort((p, q) => Math.abs(p.u - mid) - Math.abs(q.u - mid)).slice(0, 2).sort((p, q) => p.u - q.u);
      near.forEach((l, n) => { l.hand = this.hands[n]; });
      lanes.filter((l) => !l.hand).forEach((l, n) => { l.ghost = this.ghosts[n]; });
      const put = (l, v, y, pitch, snap, grow = 1) => {
        const p = at(l.u, v);
        if (l.hand) l.hand.over = { ...p, y, yaw: a, pitch, size: SIZE, snap };
        else if (l.ghost) { l.ghost.visible = true; l.ghost.position.set(p.x, y, p.z); l.ghost.rotation.set(pitch, a, 0); l.ghost.scale.setScalar(Math.max(.01, SIZE * grow)); }
      };
      play('charge'); const akt = this.akt = { n: 'rake', a, near, at, T: dur, t: 0, s: 0, k: 0, faza: 0 };
      // wyłażą zza krawędzi i biorą zamach
      yield* this.wait(dur, (k, dt) => {
        akt.t = k * dur; const up = Math.min(1, k * 2.2), e = 1 - (1 - up) ** 3, back = THREE.MathUtils.smoothstep(k, .6, 1);
        lanes.forEach((l, n) => put(l, -l.half - back * 1.5, -4 + e * 6.6 + back * 1.2 + Math.sin(this.G.time * 5 + n) * .12, -.25 - back * .55, false, e));
        this.turn(1.5, dt);
      });
      fx.shake(.5); play('slash'); play('rip'); akt.faza = 1;
      for (const l of lanes) {
        const m = clawMarks(W, l.half * 2), p = at(l.u, 0); m.position.set(p.x, .08, p.z); m.rotation.y = a; l.mark = m.material.uniforms; l.hit = false;
        fx.mesh(m, .55, (k) => { l.mark.uK.value = Math.max(0, (k - .4) / .6); });
      }
      yield* this.wait(SWEEP, (k, dt) => {
        akt.k = k; const off = player.pos.x * c - player.pos.z * s, along = player.pos.x * s + player.pos.z * c;
        for (const l of lanes) {
          const v = -l.half + 2 * l.half * k, claws = v + 2.6; // pazury są z przodu dłoni
          put(l, v, 1.15, .38, true); l.mark.uF.value = Math.min(1, (claws + l.half) / (2 * l.half));
          fx.burst({ ...at(l.u, claws), y: .2 }, { n: perFrame(2, dt), color: ORANGE, speed: 5, up: 6, gravity: 16, size: .2, life: .4, spread: 1.6 });
          if (!l.hit && claws >= along) { l.hit = true; if (player.pos.y < 2.5 && Math.abs(off - l.u) < W / 2 - .15) player.hurt(16, null, 16); }
        }
      });
      for (const g of this.ghosts) g.visible = false; akt.faza = 2; akt.s = 0;
      for (const l of near) l.hand.over = { ...at(l.u, l.half), y: 4, yaw: a, size: SIZE };
      a += pick([0, Math.PI / 2, .5 + Math.random() * .7, -.5 - Math.random() * .7]);
    }
    this.akt = null;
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
      const p = new THREE.Vector3(this.prey.pos.x, 0, this.prey.pos.z), mark = this.tell(p, { r: R, dur: HUNT + LOCK, color: wave ? GOLDEN : [1.7, .25, .9] });
      play('charge'); const akt = this.akt = { n: 'grab', hand, p, H: HUNT, T: HUNT + LOCK, t: 0, s: 0, faza: 0, cut: null };
      const other = this.hands.find((h) => h !== hand); let cut = null;
      for (let t = 0; t < HUNT + LOCK;) {
        const dt = yield; t += dt; akt.t = t;
        if (!cut && t > .12) cut = this.sweep(other); cut?.step(dt);
        if (t < HUNT) {
          const dx = this.prey.pos.x - p.x, dz = this.prey.pos.z - p.z, d = Math.hypot(dx, dz), q = d ? Math.min(1, 8 * dt / d) : 0;
          p.x += dx * q; p.z += dz * q;
          mark.obj.position.x = p.x; mark.obj.position.z = p.z;
        }
        hand.over = { x: p.x, y: t > HUNT + LOCK - .12 ? .9 : 7.5, z: p.z };
        this.turn(3, dt);
      }
      akt.faza = 1; fx.shake(.4); play('thud'); poglos(this.G, p, TOXIC, R * 1.3, .3);
      fx.burst(p, { n: 45, color: ORANGE, speed: 11, gravity: 16, up: 5, life: .6 });
      const hit = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < R - .2 && player.pos.y < 3 && player.hurt(8, null, 45);
      if (hit !== true || player.hp <= 0) { // pudło: łapa na chwilę grzęźnie
        if (wave && hit !== 'parry') this.addWave(p, { r: .8, hold: .45 });
        yield* this.wait(.55); hand.over = other.over = null; this.akt = null; continue;
      }

      cut?.stop(); const held = player.held = { hand, pulls: 0 }; akt.faza = 2; akt.s = 0;
      this.mouthTo = 1; hud.attack('Złapany! Szarp się: klikaj Spację!', 1.9); play('roar');
      for (let t = 0; t < 1.7 && held.pulls < 6;) {
        t += yield;
        const m = this.mouthPos();
        hand.over = { x: m.x + Math.sin(this.angle) * 3.2, y: m.y + 1.6, z: m.z + Math.cos(this.angle) * 3.2, size: 1.05 };
      }
      player.held = null; player.grounded = false; akt.faza = 3; akt.s = 0; akt.wolny = held.pulls >= 6;
      const s = Math.sin(this.angle), c = Math.cos(this.angle);
      if (held.pulls >= 6) { player.iframes = .8; hud.number(player.center, 'Wolny!', '#8ff0e0', true); play('parry'); player.vel.set(s * 9, 6, c * 9); }
      else { player.iframes = 0; player.hurt(12, null, 0); player.vel.set(s * 20, 7, c * 20); fx.burst(this.mouthPos(), { n: 50, color: HOT, speed: 14 }); play('boom'); }
      hand.over = other.over = null; this.mouthTo = 0;
      yield* this.wait(.8); this.akt = null;
    }
    yield* this.wait(.3);
  }

  /** Łapa h tnie w poprzek drogi, którą ucieka gracz. step() prowadzi ją klatka po klatce, stop() przerywa. */
  sweep(h) {
    const { fx, player } = this.G, { pos, vel } = this.prey, W = 3.2, L = 15, WARN = .95, SWEEP = .22, v = Math.hypot(vel.x, vel.z), run = v > 3 ? Math.atan2(vel.x, vel.z) : this.toPlayer() + pick([-1, 1]) * Math.PI / 2, far = Math.max(4.5, v * 1.05);
    const a = run + pick([-1, 1]) * (Math.PI / 2 + (Math.random() - .5) * .5), s = Math.sin(a), c = Math.cos(a), o = new THREE.Vector3(pos.x + Math.sin(run) * far, 0, pos.z + Math.cos(run) * far).clampLength(0, ARENA_R - 3), at = (q) => ({ x: o.x + s * q, y: 0, z: o.z + c * q });
    const mark = this.tell(at(-L / 2), { w: W, len: L, angle: a, dur: WARN + SWEEP }), akt = { h, at, a, L, WARN, SWEEP, t: 0 }; let t = 0, cut = false, hit = false; if (this.akt) this.akt.cut = akt;
    return {
      step: (dt) => {
        akt.t = t += dt; const k = (t - WARN) / SWEEP;
        if (k < 0) { h.over = { ...at(-L / 2 - 1.5 - 1.5 * Math.max(0, t / WARN - .6)), y: 3.4, yaw: a, pitch: -.35 - .4 * t / WARN, size: 1.25 }; return; }
        if (!cut) { cut = true; play('slash'); play('rip'); fx.shake(.4); const m = clawMarks(W, L), p = at(0), u = m.material.uniforms; m.position.set(p.x, .08, p.z); m.rotation.y = a; fx.mesh(m, .6, (q) => { u.uF.value = Math.min(1, q * .6 / SWEEP); u.uK.value = Math.max(0, (q - .4) / .6); }); }
        if (k > 1) { h.over = { ...at(L / 2 + 1), y: 4, yaw: a, size: 1.25 }; return; }
        const q = -L / 2 + L * k; h.over = { ...at(q), y: 1.15, yaw: a, pitch: .38, size: 1.25, snap: true }; fx.burst({ ...at(q + 2.6), y: .2 }, { n: perFrame(4, dt), color: ORANGE, speed: 6, up: 6, gravity: 16, size: .25, life: .4, spread: 1.6 });
        const x = player.pos.x - o.x, z = player.pos.z - o.z, along = x * s + z * c, off = Math.abs(x * c - z * s);
        if (!hit && q + 2.6 >= along) { hit = true; if (Math.abs(along) < L / 2 && off < W / 2 - .15 && player.pos.y < 1.3) player.hurt(12, at(q), 20); }
      },
      stop: () => { fx.remove(mark); h.over = null; akt.t = 99; },
    };
  }

  /** Podchodzi do gracza, aż znajdzie się w zadanej odległości. */
  approach(dist, speed, dt) {
    const p = this.prey.pos, R = Math.hypot(this.pos.x, this.pos.z), inward = (p.x - this.pos.x) * this.pos.x + (p.z - this.pos.z) * this.pos.z < 0;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > dist && (inward || R < ARENA_R - 8)) this.moveTo(p.x, p.z, speed, dt);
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
    const { orbs } = this.G, m = this.mouthPos(from || this), { pos } = this.prey; if ((from || this) === this) this.ruch?.plunie();
    const a = Math.atan2(pos.x - m.x, pos.z - m.z);
    for (let i = 0; i < n; i++) {
      const b = a + (i - (n - 1) / 2) * gap;
      orbs.spawn(m.x, m.y, m.z, Math.sin(b) * speed, Math.cos(b) * speed, 10);
    }
    play('orb');
  }

  /** hold = jak długo fala zbiera się w miejscu, zanim ruszy (gdy rodzi się blisko gracza). */
  addWave(at, { r = 3, hold = 0 } = {}) {
    const w = { x: at.x, z: at.z, r, hold, hit: false }, { G } = this;
    this.waves.push(w);
    shockwave(G.fx, w, () => this.waves.includes(w) && (G.state === 'playing' || G.state === 'paused')); // po porażce świat staje: fala chowa się, zamiast zastygnąć
  }

  /** Po lądowaniu odsuwa gracza spod siebie płynnie, zamiast wyrzucić go na bok w jednej klatce. */
  makeRoom(dt) {
    if (!(this.landT > 0) || this.lift) return;
    this.landT -= dt; const { pos } = this.G.player, x = pos.x - this.pos.x, z = pos.z - this.pos.z, d = Math.hypot(x, z), s = Math.min(14 * dt, this.body - d);
    if (s > 0) { pos.x += (d ? x / d : 1) * s; pos.z += (d ? z / d : 0) * s; }
  }

  // ---------- ostrzeżenia, które gasną razem z przerwanym atakiem
  /** Znacznik na ziemi jak fx.telegraph, ale zapamiętany: clearAttacks() go wygasi. Tak samo działa u każdego bossa. */
  tell(p, o) { return this.keep(this.G.fx.telegraph(p, o)); }
  /** Dopisuje do przerywanych efektów coś, co nie jest znacznikiem, np. lecącą skałę. */
  keep(e) { this.tells = this.tells.filter((q) => !q.dead && q.t < q.dur); this.tells.push(e); return e; }
  dropTells() {
    for (const e of this.tells) {
      if (e.dead || e.t >= e.dur) continue;
      if (e.quit) { e.quit(); continue; }
      const m = e.obj.material, ink = m?.uniforms?.uC?.value; e.dur = e.t + .18;
      if (ink) m.blending = THREE.AdditiveBlending; // czerń w tym trybie niczego nie rysuje, więc wystarczy ściemnić kolor
      e.step = (k, dt, obj) => { const q = Math.exp(-18 * dt); if (ink) ink.multiplyScalar(q); else obj.scale.multiplyScalar(q); };
    }
    this.tells = [];
  }

  addDrop(x, z, r, { kind = 'rock', dur = 1.1, dmg = 15, poise = 8, color, ...rest } = {}) {
    const d = Math.hypot(x, z), lim = ARENA_R - 2;
    if (d > lim) { x *= lim / d; z *= lim / d; }
    const { fx } = this.G, p = new THREE.Vector3(x, 0, z);
    this.tell(p, { r, dur, ...(kind === 'bolt' ? { color: [1.3, .2, 1.6] } : color ? { color } : {}) });
    if (kind === 'rock') {
      const m = new THREE.Mesh(shared('skala', () => new THREE.DodecahedronGeometry(1)), toon({ color: 0x55304a, emissive: 0xff3030, emissiveIntensity: .45, flatShading: true }));
      m.scale.setScalar(r * .36);
      this.keep(fx.mesh(m, dur, (k, dt) => {
        m.position.set(x, 34 * (1 - k * k) + .5, z); m.rotation.x += dt * 5;
        if (dt) fx.burst(m.position, { n: perFrame(2, dt), color: HOT, speed: 1, size: .6, life: .4 });
      }));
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
        bolt(fx, d.p.clone().setY(26), d.p.clone().setY(.2), { w: .62, dur: .42, amp: 1.7 });
        if (d.prev) bolt(fx, d.prev.clone().setY(1.1), d.p.clone().setY(1.1), { w: .2, dur: .3, amp: .7 });
        inkHit(fx, d.p, d.r, .9); fx.light(d.p.clone().setY(2), 0xff3366, 140, .3); play('lightning');
      } else if (d.kind === 'blood') { // słup krwi
        gush(fx, d.p, d.r); chips(fx, d.p.clone().setY(.5), { out: 6, up: 12 }); fx.shake(.12); play('carve');
      } else if (d.kind === 'giant') {
        this.keep(sunBreak(fx, d.p, d.r, d.ink)); fx.light(d.p.clone().setY(3), 0xff3355, 260, .5); fx.shake(.78); play('boom');
        arena.ignite(arena.at(d.p.x, d.p.z), .8, 6);
        this.addWave(d.p, { r: .8, hold: .3 });
      } else if (d.kind === 'wyrok') { // skradziony Odroczony wyrok: kolejne nacięcie śladu
        gush(fx, d.p, d.r); chips(fx, d.p.clone().setY(.5), { out: 6, up: 11 }); fx.shake(.16); play('wyrokslad', d.nr, { zly: true });
      } else if (d.ink) { // skradzione zaklęcie: ink to czas, przez jaki zostaje ślad
        d.scar = this.keep(inkHit(fx, d.p, d.r, d.ink)); fx.shake(.08); play('thud');
      } else {
        fx.burst(d.p, { n: d.kind === 'fist' ? 50 : 28, color: ORANGE, speed: 11, size: .45, life: .6, gravity: 16, up: 5 });
        poglos(this.G, d.p, ORANGE, d.r * 1.3, .3); fx.shake(d.kind === 'fist' ? .3 : .08); play('thud');
      }
      if (Math.hypot(player.pos.x - d.p.x, player.pos.z - d.p.z) < d.r && player.pos.y < 3 && player.pos.y > -2) player.hurt(d.dmg, d.p, d.poise);
      this.G.spells.touch(d.p, d.r);
    }
  }

  mouthPos({ center, angle } = this) { return new THREE.Vector3(center.x + Math.sin(angle) * 3, center.y - .5, center.z + Math.cos(angle) * 3); }
  endBeam() { if (this.beam) { this.G.fx.dispose(this.beam); this.beam = null; } }

  // ---------- pętla
  update(dt) {
    this.ruch?.przed(); const { player, fx } = this.G;
    if (this.hp > 0) {
      this.castCd -= dt; this.stealCd -= dt; this.evadeCd -= dt; this.guardCd -= dt; this.marchCd -= dt; this.toughT -= dt;
      if (this.evade) { this.moveTo(this.evade.x, this.evade.z, 30, dt); fx.burst(this.center, { n: perFrame(5, dt), color: HOT, speed: 4, size: .8, life: .4, spread: 4 }); if ((this.evade.t -= dt) <= 0) this.evade = null; }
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
      this.makeRoom(dt); this.press(dt);
      for (const w of [...this.waves]) {
        if (w.hold > 0) { w.hold -= dt; w.r = .8 + Math.sin(this.G.time * 45) * .12; } else w.r += 15.5 * dt;
        const d = Math.hypot(player.pos.x - w.x, player.pos.z - w.z);
        if (!w.hit && Math.abs(d - w.r) < HALF && player.pos.y < .6 && player.pos.y > -1) w.hit = !!player.hurt(14, w, 10);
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

  /** Rozwarcie szczęk; gape: chwilowo szerzej, gdy ryczy, form.gulp: zaciska je na połykanym zaklęciu. */
  jaw(c) { const m = this.mouth * (1 - this.form.gulp * .85); c.lower.rotation.x = .04 + m * .5 + this.gape * .16; c.upper.rotation.x = -m * .24 - this.gape * .08; }

  animate(dt) {
    VEIL.value = this.G.state === 'playing' && this.hp > 0 && !this.G.ult?.active ? 1 : 0; seeMage(this.G);
    if (this.G.state === 'lost') { this.quiet(); this.endVortex(); this.endNet(); this.seal?.quit(); this.seal = null; for (const e of this.tells) e.quit?.(); } // po porażce atak już się nie rusza, więc tusz znika zamiast zastygać
    const t = this.G.time, ease = (k) => 1 - Math.exp(-k * dt);
    this.hover += (this.hoverTo - this.hover) * ease(this.hoverTo < 4 ? 14 : 4);
    this.lift = this.hover > 9 ? this.hover - 5.2 : 0; // wysoko nad ziemią nie zagradza graczowi drogi
    if (this.lift) { this.landT = .45; this.passUntil = this.G.time + .45; }
    this.mouth += (this.mouthTo - this.mouth) * ease(7);
    this.spread += (this.spreadTo - this.spread) * ease(this.hp > 0 ? 4 : 1);
    this.flash = Math.max(0, this.flash - dt * 4); this.cueT = Math.max(0, this.cueT - dt);
    this.recoil = Math.max(0, this.recoil - dt * 3);
    const wob = this.stunned ? 1 : 0, live = 1 - (this.limp || 0), calm = (this.stunned ? .2 : 1) * live; // limp: ile życia uszło z pustej skorupy (zakończenie), 1 = już się nie rusza
    this.center.set(this.pos.x, this.hover + Math.sin(t * 1.6) * .22 * calm, this.pos.z);
    this.mesh.position.copy(this.center);
    this.mesh.position.x -= Math.sin(this.angle) * this.recoil * .9;
    this.mesh.position.z -= Math.cos(this.angle) * this.recoil * .9;
    this.mesh.rotation.set(Math.sin(t * 1.1) * .04 * live - this.recoil * .3 + wob * .3 + this.tilt.x, this.angle, Math.sin(t * (wob ? 5 : .9)) * (.05 + wob * .1) * live + this.tilt.z);
    this.gape += ((this.maw.gapeT > 0 ? 1 : 0) - this.gape) * ease(10); this.jaw(this);
    for (const s of this.shards) if (s.m.visible) s.m.position.copy(s.dir).multiplyScalar(s.r + this.spread + Math.sin(t * 2 + s.ph) * .06);
    for (const i of [1, 2]) { // maska pęka razem z fazami
      const piece = this.mask[i], whole = this.phase <= i;
      if (piece.visible && !whole && this.mesh.visible && this.hp > 0 && dt) { this.mesh.updateMatrixWorld(); this.dropMask(piece); }
      piece.visible = whole;
    }
    this.haloA = (this.haloA || 0) - dt * .12 * live; this.halo.rotation.z = this.haloA;
    this.maw.update(dt);
    this.core.scale.setScalar(1 + Math.sin(t * 5) * .03 * live + this.mouth * .08);
    this.coreMat.emissive.setHex(this.stunned ? 0xffb030 : 0xff2436);
    this.coreMat.emissiveIntensity = 1.4 + this.phase * .4 + this.mouth * 1.2 + this.flash * 3;
    if (this.cueT > 0) this.eyeMat.color.setRGB(6, 6, 7);
    else if (this.rage > 0) this.eyeMat.color.setRGB(5, .25, .12);
    else if (this.guarding) this.eyeMat.color.setRGB(1.8, 2.1, 3);
    else if (this.stunned) this.eyeMat.color.setRGB(.25, .2, .2); else this.eyeMat.color.setRGB(2.5, .95 / this.phase, .14);
    for (const m of this.rocks) m.emissive.setRGB(this.flash * .2, this.flash * .08, this.flash * .06);
    this.glow.intensity = (14 + this.mouth * 34 + this.phase * 5) * live;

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
    this.ruch?.rusz(dt); this.form.update(dt);
  }
}

Object.assign(Boss.prototype, cutting, stolen);
