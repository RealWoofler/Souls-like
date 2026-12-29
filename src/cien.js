import * as THREE from 'three';
import { play } from './audio.js?v=87786119';
import { ARENA_R } from './world.js?v=87786119';
import { stab } from './music.js?v=87786119';
import { arc, plunge, inPale } from './batuta.js?v=87786119';
import { poglos } from './fale.js?v=87786119';
import { toon } from './toon.js?v=87786119';
import { fresh, dart } from './dyrygent_ruch.js?v=87786119';
import { Taniec } from './dyrygent_taniec.js?v=87786119';

const V = (...a) => new THREE.Vector3(...a), TAU = Math.PI * 2, { clamp } = THREE.MathUtils;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const PALE = [.45, .75, 2.1], DMG = 12, R = 3.6; // cios cienia: obrażenia jak w Preście, koło na podłodze
const LEAD = 2.5;     // tyle uderzeń wcześniej widać znacznik: trochę dłużej niż w Preście (2,4)
const EVERY = 4;      // jeden cios na takt
const FLY = 2;        // tyle uderzeń trwa cały skok: jeden łuk, połowa w górę, połowa w dół
const WIND = .5;      // tyle uderzenia ugina przed nim nogi
const GRAV = 90;      // przerwany w locie spada z takim przyspieszeniem
const SIDE = .6;      // o tyle z boku Dyrygenta staje, widziany oczami gracza
const LINE = .18;     // od tylu życia (cały pasek) może pęknąć lustro: druga połowa aktu III
const TIMES = 2;      // ile razy w akcie
const PARTS = 3;      // na ile ataków wychodzi
const SOON = .101;    // tuż nad progiem wielkiego finału: przy tak małym życiu nie czeka już na trzeci atak, tylko od razu gra wspólny akord

/** Stojące lustro: złoty łuk i tafla, która pęka promieniście, a potem sypie się od środka. */
class Lustro {
  constructor(scene) {
    const g = this.group = new THREE.Group(), W = 3.6, H = 13, arch = [V(W, 0, 0)];
    for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; arch.push(V(Math.cos(a) * W, H - W + Math.sin(a) * W, 0)); } arch.push(V(-W, 0, 0));
    const path = new THREE.CurvePath(); arch.forEach((p, i) => { if (i) path.add(new THREE.LineCurve3(arch[i - 1], p)); });
    this.frame = new THREE.Mesh(new THREE.TubeGeometry(path, 90, .3, 8), toon({ color: 0xc08a2c, hatch: true })); g.add(this.frame);
    const s = new THREE.Shape(arch.map((p) => new THREE.Vector2(p.x, p.y)));
    this.pane = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCrack: { value: 0 }, uHole: { value: 0 }, uS: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uCrack, uHole, uS; varying vec2 vP;
        float h(float n){ return fract(sin(n * 91.7 + uS) * 4375.5); }
        void main(){
          vec2 p = vP - vec2(0., 5.6); p.y *= .72; float r = length(p), a = atan(p.y, p.x) + .16 * sin(r * 2.1 + uS) + .07 * sin(r * 5.3), x = (a / 6.2832 + 1.) * 13., cell = mod(floor(x), 13.);
          if (r < uHole * (.72 + .5 * h(cell))) discard;
          float ray = min(fract(x), 1. - fract(x)) * r * .4833, web = abs(fract(r * .42 + h(cell) * .8) - .5) * 2.38, reach = uCrack * (5.5 + 4. * h(cell + 3.));
          float line = r < reach ? max(step(ray, .075 * (1.1 - r / 11.)), step(1.13, web) * step(r, reach * .8)) : 0.;
          float gleam = smoothstep(.93, 1., sin(vP.x * .9 + vP.y * .55)) * .25;
          vec3 c = mix(vec3(.10, .13, .36) + gleam * vec3(.5, .6, .9), vec3(.95, .88, .78), line);
          gl_FragColor = vec4(c, mix(.6, 1., line));
        }` })); this.pane.renderOrder = 3; g.add(this.pane);
    const n = this.n = 26, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.3, -.45, 0, .34, -.2, 0, -.05, .6, 0], 3)); tri.setIndex([0, 1, 2]);
    this.shards = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ color: new THREE.Color(.62, .72, 1), side: THREE.DoubleSide }), n); this.shards.frustumCulled = false; g.add(this.shards);
    this.bits = Array.from({ length: n }, () => ({ p: V(), v: V(), r: V(), w: V(), s: 0 })); this.o = new THREE.Object3D(); scene.add(g); this.hide();
  }
  hide() { this.k = this.to = this.fly = 0; this.group.visible = this.shards.visible = false; this.crack = this.hole = 0; }
  /** Wyrasta z podłogi w punkcie p, zwrócone do `yaw`. */
  rise(p, yaw, broken = false) { this.hide(); this.to = 1; this.group.position.copy(p).setY(0); this.group.rotation.y = yaw; this.crack = this.hole = broken ? 1 : 0; this.pane.material.uniforms.uS.value = 1 + Math.random() * 5; this.pane.material.uniforms.uCrack.value = this.crack; this.pane.material.uniforms.uHole.value = this.hole * 7; this.group.visible = true; }
  fold() { this.to = 0; }
  /** Tafla rozpada się: odłamki lecą w stronę, w którą patrzy lustro. */
  shatter() {
    this.hole = 1; this.fly = 1.5; this.shards.visible = true;
    for (const b of this.bits) { const a = Math.random() * TAU, l = Math.random() * 3; b.p.set(Math.cos(a) * l, 5.6 + Math.sin(a) * l * 1.5, .1); b.v.set(Math.cos(a) * (3 + Math.random() * 7), 3 + Math.sin(a) * 6 + Math.random() * 4, 2 + Math.random() * 9); b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.w.set((Math.random() - .5) * 12, (Math.random() - .5) * 12, (Math.random() - .5) * 12); b.s = .7 + Math.random() * 1.3; }
  }
  update(dt) {
    if (!this.group.visible) return; const e = (r) => 1 - Math.exp(-r * dt), u = this.pane.material.uniforms;
    this.k += clamp(this.to - this.k, -dt / .45, dt / .5); const k = smooth(this.k); this.frame.scale.set(1, Math.max(.001, k), 1); this.pane.scale.set(1, Math.max(.001, k), 1);
    u.uCrack.value += (this.crack - u.uCrack.value) * e(16); u.uHole.value += (this.hole * 7 - u.uHole.value) * e(9);
    if (this.fly > 0) {
      this.fly -= dt; const f = clamp(this.fly / .5, 0, 1);
      this.bits.forEach((b, i) => { b.v.y -= 20 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < .15) { b.p.y = .15; b.v.multiplyScalar(.3); b.w.multiplyScalar(.3); } b.r.addScaledVector(b.w, dt); this.o.position.copy(b.p); this.o.rotation.set(b.r.x, b.r.y, b.r.z); this.o.scale.setScalar(b.s * f); this.o.updateMatrix(); this.shards.setMatrixAt(i, this.o.matrix); });
      this.shards.instanceMatrix.needsUpdate = true; if (this.fly <= 0) this.shards.visible = false;
    }
    if (!this.to && this.k <= 0 && this.fly <= 0) this.hide();
  }
}

/**
 * Cień, który przestał naśladować. W drugiej połowie aktu III wychodzi z pękniętego lustra i przez trzy ataki sam dokłada jeden cios na takt,
 * zawsze w innym uderzeniu niż Dyrygent. Odbity pada na kolano, a wtedy Dyrygent traci rytm dwa razy szybciej.
 * `me` to drugi zestaw stawów i sprężyn na tej samej sylwetce: rusza nim ta sama warstwa ruchu co Dyrygentem (animate), więc jest tak samo płynny.
 */
export class Cien {
  constructor(boss) {
    this.B = boss; const q = boss.twin, J = {}, none = { update() {} }; for (const k in boss.J) J[k] = q.to[q.from.indexOf(boss.J[k])];
    this.me = Object.assign(Object.create(boss), {
      J, mesh: q.e, rig: q.e.children[0], halo: none, trail: none, band() {}, fadeTwin() {}, rocks: [], echoes: [], eyeMat: new THREE.MeshBasicMaterial(), pos: V(), center: V(), tilt: V(), move: V(), was: V(), lean: V(), slip: V(), slipV: V(), shove: [],
      wave: null, flick: null, inv: null, dodge: null, point: null, held: false, stunned: false, due: false, rushing: false, air: 0, spin: 0, spinWas: 0, spinV: 0, wind: 0, windV: 0, hover: 5.2, hoverTo: 5.2, mouth: 0, mouthTo: 0, recoil: 0, flash: 0, cueT: 0, duo: null, pointL: null, ...fresh(),
    });
    this.me.taniec = new Taniec(this.me, false); this.vel = V(); this.eye = 0; this.lustro = new Lustro(boss.G.scene); this.reset();
  }
  /** Nowa walka: jeszcze ani razu nie wyszedł. */
  reset() { this.count = this.wait = this.aims = 0; this.seen = this.opening = false; this.pool = []; this.stop(); this.lustro.hide(); }
  /** Koniec partii: od tej chwili sylwetka znów należy do lustrzanego odbicia. */
  stop() { this.on = this.opening = false; this.left = 0; this.clear(); this.lustro.fold(); }
  /** Przerwany atak (ogłuszenie, super atak): niczego już nie planuje, ale zostaje na scenie. */
  clear() { this.opening = false; this.queue = []; this.cur = this.hold = this.dash = null; this.back = 1e9; this.last = -99; this.rest = this.downTo = -99; this.alpha = 1; if (this.lustro.to) this.lustro.fold(); }
  /** Dopóki klęczy, Dyrygent traci rytm dwa razy szybciej. */
  get down() { return this.on && this.B.beat < this.downTo; }

  /** W treningu bez własnych ataków bossa: czy to pora na partię cienia, która i tak ma się odegrać do końca. */
  get waits() { const { B } = this; return this.on || B.phase === 3 && !this.seen && B.hp < B.maxHp * LINE; }

  /** Co teraz zagra Dyrygent: wyjście cienia, jeden z trzech ataków z nim albo wspólny cios. null = zwykła kolejność. */
  cue() {
    const { B } = this; if (this.on) return this.left-- > 0 && !(B.hp < B.maxHp * SOON && this.left < PARTS - 1) ? this.deck.shift() : 'akord';
    return B.phase === 3 && this.count < TIMES && B.hp < B.maxHp * LINE && --this.wait <= 0 ? 'lustro' : null;
  }
  /** Zapisuje ciosy na uderzenia T. */
  book(...T) { if (this.on) for (const t of T) { this.queue.push(t); this.last = t; } }
  /** Dyrygent skończył ruch na uderzenie x i nie bije przez następne dwa: jeśli minął takt, w tę lukę wchodzi cień. */
  slot(x) { const t = Math.floor(x) + 1; if (this.on && t - this.last >= EVERY) this.book(t); }

  /** Przejmuje pozę i miejsce po lustrzanym odbiciu. */
  take() {
    const { B, me } = this; me.now = {}; me.aim = {}; me.rate = {}; for (const k in B.now) { me.now[k] = [...B.now[k]]; me.aim[k] = [...B.aim[k]]; me.rate[k] = [...B.rate[k]]; }
    Object.assign(me, { want: B.want, pose: B.pose, poseT: B.poseT, snap: B.snap, angle: B.angle + Math.PI, air: B.air, spin: 0, stunned: false, rushing: false, sag: 0, sagV: 0, jolt: 0, nod: B.nod, reel: 0, yawV: 0, recoil: 0, dodge: null, point: null, pointL: null }, fresh()); me.shove = []; me.vy = 0; this.vel.set(0, 0, 0);
    me.feet = B.feet.map((f) => ({ ...f, at: V(-f.at.x, 0, -f.at.z), from: V(-f.from.x, 0, -f.from.z), yaw: f.yaw + Math.PI, free: true }));
    for (const k in me.J) { const d = B.J[k].userData.dir; me.J[k].userData.dir = d ? d.clone() : null; } this.put(V(-B.pos.x, 0, -B.pos.z), me.angle); this.lezy = null; me.taniec.set(B.taniec.on); me.taniec.przejmij(B.taniec);
  }
  /** Stawia go od razu w innym miejscu, bez rozpędu. */
  put(p, a) { const { me } = this; me.taniec.przestaw(me.pos, me.angle, p, a); me.pos.copy(p).setY(0); me.angle = me.yaw = me.faced = a; me.yawV = me.wind = me.windV = 0; me.spinWas = me.spin; me.slip.set(0, 0, 0); me.slipV.set(0, 0, 0); me.move.set(0, 0, 0); me.lean.set(0, 0, 0); me.was.copy(me.pos); for (const f of me.feet) f.free = true; }
  look(dt, rate = 9) { this.me.face(this.me.toPlayer(), dt, rate); }

  /** Następny cios: koło tam, gdzie gracz zaraz będzie. */
  target(T) { const { B } = this, c = B.foresee(T, this.aims++ % 2 ? .5 : 1).clampLength(0, ARENA_R - 1.6); /* na zmianę: dokąd dobiegnie i w połowie drogi */ B.mark(c, { r: R, color: PALE }, T); this.cur = { T, c }; this.me.taniec.spadaj(T, FLY); play('whoosh'); }
  /** Wybicie z miejsca, w którym stoi. Ląduje tuż przed środkiem koła, od swojej strony, ale nigdy między kołem a kamerą. */
  launch(c) {
    const { B, me } = this, a = this.eye, x = me.pos.x - c.c.x, z = me.pos.z - c.c.z, q = Math.atan2(x, z) - a, off = Math.hypot(x, z) < 3 ? 0 : clamp(Math.atan2(Math.sin(q), Math.cos(q)), -1.2, 1.2);
    c.from = me.pos.clone(); c.to = c.c.clone().add(V(Math.sin(a + off) * 2.5, 0, Math.cos(a + off) * 2.5)).clampLength(0, ARENA_R - 1.5); c.b = B.beat;
    { const p = B.G.player.pos, u = Math.atan2(me.pos.x - p.x, me.pos.z - p.z) - this.eye, w = Math.atan2(Math.sin(u), Math.cos(u)), out = smooth((Math.abs(w) - .7) / .5); c.via = c.from.clone().add(c.to).multiplyScalar(.5).lerp(V(p.x + Math.sin(this.eye + Math.sign(w) * .45) * 11, 0, p.z + Math.cos(this.eye + Math.sign(w) * .45) * 11), out); } // spoza kadru skacze łukiem przez kadr
    c.h = 2.6 + c.from.distanceTo(c.to) * .1; /* niżej niż w Bębnach: cały łuk ma się mieścić w kadrze */ me.rushing = true; play('jump');
  }
  /** Jeden łuk: k od 0 (wybicie) do 1 (ziemia). Zapamiętuje prędkość w pionie, żeby przerwany skok spadał dalej, a nie stawał. */
  arc(from, to, h, k, span, dt, via = null) { const { me } = this, was = me.air, a = .14, q = (k < a ? k * k / a / 2 : k - a / 2) / (1 - a / 2); me.pos.lerpVectors(from, to, q); if (via) me.pos.addScaledVector(via, 2 * q * (1 - q)).addScaledVector(from, -q * (1 - q)).addScaledVector(to, -q * (1 - q)); this.run = from.distanceTo(to) / span / this.B.q; /* ile m/s ma w poziomie, gdy ląduje */ me.air = 4 * h * k * (1 - k); if (dt) me.vy = (me.air - was) / dt; }
  /** Bez skoku: spada pod własnym ciężarem i ląduje na ugiętych nogach. */
  drop(dt) { const { me } = this; if (me.air <= 0) { me.vy = 0; return; } me.vy -= GRAV * dt; me.air += me.vy * dt; if (me.air <= 0) { me.air = 0; me.thump(Math.min(42, -me.vy)); me.vy = 0; } }
  /** Między ciosami trzyma się z boku, w zasięgu wzroku gracza. */
  roam(dt) {
    const { B, me } = this, p = B.G.player.pos, d = Math.hypot(me.pos.x - p.x, me.pos.z - p.z), a = this.eye, off = Math.atan2(Math.sin(Math.atan2(me.pos.x - p.x, me.pos.z - p.z) - a), Math.cos(Math.atan2(me.pos.x - p.x, me.pos.z - p.z) - a));
    if (d < 9 || d > 19 || Math.abs(off) > 1.1 || Math.abs(off) < .3) this.away = true; const to = B.inside(p.x + Math.sin(a + (off < 0 ? -SIDE : SIDE)) * 13, p.z + Math.cos(a + (off < 0 ? -SIDE : SIDE)) * 13).sub(me.pos), far = to.length(); if (far < 1) this.away = false;
    this.glide(this.away ? to.multiplyScalar(Math.min(12 / Math.max(far, .01), 3)) : V(), dt, 7);
  }
  /** Miejsce, z którego gracz dobrze widzi cały skok: 13 m przed nim, trochę z boku kadru, ze strony s. */
  stage(s) { const { B } = this, p = B.G.player.pos, a = this.eye + s * SIDE; return B.inside(p.x + Math.sin(a) * 13, p.z + Math.cos(a) * 13); }
  /** Zryw taki jak doskok Dyrygenta: po ciosie w tył albo wtedy, gdy został poza kadrem. Następny skok ma się zaczynać z daleka i na oczach gracza. */
  retreat(T, dt) {
    const { B, me } = this, b = B.beat, p = B.G.player.pos;
    if (!this.dash) {
      const q = Math.atan2(me.pos.x - p.x, me.pos.z - p.z) - this.eye, lost = Math.cos(q) < .55 || Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < 7, end = Math.min(b + .9, T - FLY - .3); if (!(b >= this.back || lost && b > this.rest) || end - b < .5) return false;
      this.back = 1e9; const [s] = [-1, 1].sort((x, y) => this.stage(x).distanceTo(me.pos) - this.stage(y).distanceTo(me.pos)), to = this.stage(s); if (to.distanceTo(me.pos) < 3) return false;
      this.dash = { from: me.pos.clone(), to, s, b, end }; me.go('slizg', 14); me.rushing = true; me.taniec.hop(me.pos.clone(), to, end - b);
    }
    const d = this.dash, k = clamp((b - d.b) / (d.end - d.b), 0, 1); d.to.lerp(this.stage(d.s), (1 - Math.exp(-12 * dt)) * (1 - k)); // gracz też się rusza i obraca, więc cel płynnie idzie za nim
    me.pos.lerpVectors(d.from, d.to, smooth(k)); dart(me, d.from, d.to, k); me.taniec.skacze = true; me.taniec.popraw(d.to, me.toPlayer()); this.look(dt, 9); if (k > .8) me.go(T - b < FLY + WIND ? 'wybicie' : 'garda', 12); if (k >= 1) { this.dash = null; this.rest = b; } return true;
  }
  /** Rusza i hamuje z rozpędem, więc stopy stawiają kroki, a kierunek nie zmienia się skokiem. */
  glide(to, dt, rate) { this.vel.lerp(to, 1 - Math.exp(-rate * dt)); this.me.pos.addScaledVector(this.vel, dt); }
  /** Sam cios: spada z batutą w środek koła dokładnie na uderzenie. */
  strike({ c, T, from, to }) {
    const { B, me } = this, { fx, player } = B.G, d = V(c.x - me.pos.x, 0, c.z - me.pos.z).normalize(), way = to.clone().sub(from).setY(0); me.air = me.vy = 0; me.rushing = false; this.vel.set(0, 0, 0); me.go('goraB', 40); me.thump(42); me.carry(way.length() > 1 ? way.normalize() : d, clamp(this.run * .8, 8, 20), B.beat - T); // rozpęd z lotu jeszcze go niesie
    play('baton'); play('thud'); stab(this.hits = (this.hits ?? 0) + 1, 1.1); fx.shake(.25); inPale(() => plunge(B.G, c, R));
    this.cur = null; this.rest = T + .6; this.back = T + .5;
    const e = [[player.pos, (v) => v]].find(([P]) => Math.hypot(P.x - c.x, P.z - c.z) < R - .2 && P.y < 3); if (e && B.hit(DMG, c, 92) === 'parry') this.fall(T);
  }
  /** Odbity: pada na kolano i gubi następny cios. */
  fall(T) {
    const { B, me } = this, { fx, player } = B.G; this.downTo = T + 5; this.back = T + 5.4; this.queue = this.queue.filter((t) => t > T + 5); this.last = Math.max(T, ...this.queue);
    me.recoil = B.recoil = 1; const d = V(me.pos.x - player.pos.x, 0, me.pos.z - player.pos.z).normalize(); me.carry(d, 26); play('szklo'); fx.burst(me.center, { n: 46, color: PALE.map((c) => c * 2.2), speed: 11, size: .5, life: .7, gravity: 12 }); poglos(B.G, me.pos, PALE, 9, .5);
  }

  /** Klatka partii cienia; w tym czasie nic już nie naśladuje. */
  update(dt) {
    const { B, me } = this, q = B.twin, b = B.beat; B.twinA += clamp(this.alpha - B.twinA, -6 * dt, 6 * dt); B.twinGlow = 0;
    q.e.visible = B.twinA > .02 && B.mesh.visible; B.blask(q, .94 * B.twinA, .3); // tuż przy kamerze blednie, żeby nie zasłonił następnych znaczników
    { const p = B.G.player.pos, x = B.pos.x - p.x, z = B.pos.z - p.z, to = Math.hypot(x, z) > 7 ? Math.atan2(x, z) : B.G.yaw + Math.PI, d = Math.atan2(Math.sin(to - this.eye), Math.cos(to - this.eye)); this.eye += d * (1 - Math.exp(-10 * dt)); } // dokąd patrzy gracz: na Dyrygenta, a gdy ten jest tuż obok, tam gdzie kamera
    me.stunned = B.stunned || b < this.downTo;
    if (me.stunned) { if (me.rushing) me.tumble(); this.cur = this.dash = null; me.rushing = false; this.vel.set(0, 0, 0); me.go('kleka', 16); if (!this.lezy) { this.lezy = true; if (B.stunned) me.taniec.oglusz((3.6 - (B.daze?.t ?? 0)) / B.q); else me.taniec.pada(Math.max(2.4, this.downTo - b)); } me.taniec.trwa = 'oglusz'; me.daze ??= { t: B.stunned ? B.daze?.t ?? 0 : 0, D: B.stunned ? 3.6 : Math.max(.8, (this.downTo - b) * B.q), n: 0 }; this.drop(dt); return; }
    this.lezy = null; if (!this.dash && b < me.taniec.dokad && me.taniec.dokad < b + 9) me.taniec.trwa = 'skok'; // skok, lądowanie i wstanie to jeden ruch
    if (this.hold) return; // prowadzi go scena: wyjście z lustra albo wspólny cios
    if (!this.cur) while (this.queue.length && b >= this.queue[0] - LEAD) { const T = this.queue.shift(); if (T - b > 2.3) { this.target(T); break; } } // na spóźniony cios nie ma już uczciwego znacznika, więc przepada
    const c = this.cur, T = c?.T ?? this.queue[0] ?? 1e9;
    if (c && !c.from && b >= T - FLY) this.launch(c);
    if (!c?.from) {
      if (this.retreat(T, dt)) return;
      if (me.air > .05 && !(b < me.taniec.dokad)) { if (me.taniec.src !== 'skok') me.taniec.opada(); me.taniec.trwa = 'skok'; } me.rushing = false; this.drop(dt); const wind = T - b < FLY + WIND; this.look(dt, wind ? 9 : b < this.rest ? 3 : 7);
      if (wind) { me.go('wybicie', 15); this.glide(V(), dt, 12); } else { if (b > this.rest - .25) me.go('garda', 8); if (b > this.rest) this.roam(dt); } return; // ugina nogi, zanim się wybije
    }
    me.taniec.cel = c.to; if (b >= T) { me.pos.copy(c.to); this.strike(c); return; }
    const k = (b - c.b) / (T - c.b), left = T - b; this.arc(c.from, c.to, c.h, k, T - c.b, dt, c.via); me.face(k < .5 ? me.toPlayer() : Math.atan2(c.c.x - me.pos.x, c.c.z - me.pos.z), dt, 9);
    if (k < .34) me.go('lot', 15); else if (left > .3) me.ready('goraA', left - .3); else me.go('goraB', 24);
    if (k > .5) { if (!c.woke) { c.woke = true; play('whoosh'); } if (dt) B.G.fx.burst(me.center, { n: 2, color: PALE, speed: 1.5, size: .5, life: .35, spread: 1.5 }); }
  }

  /** Ruch jego ciała, razem z animacją Dyrygenta. */
  animate(dt, still) { this.lustro.update(dt); this.me.taniec.set(this.B.taniec.on); if (this.on && !still && this.B.twin.e.visible) this.me.animate(dt); }

  // ---------- sceny
  /** Dwa takty spokoju: dzwon, lustro wyrasta z odbiciem w środku, pęka dwa razy, a cień wychodzi przez dziurę w tafli. */
  *open() {
    const { B, me } = this, { fx, player } = B.G, b = Math.ceil(B.beat), P = player.pos, a = Math.atan2(B.pos.x - P.x, B.pos.z - P.z);
    this.clear(); this.on = this.seen = this.opening = this.hold = true; this.eye = a; this.left = PARTS; this.count++; this.alpha = 0; B.twinA ??= 0;
    if (this.pool.length < 2) this.pool.push(...['fermata', 'wahadlo', 'wiazanka'].sort(() => Math.random() - .5).filter((k) => !this.pool.includes(k))); if (this.pool[0] === B.prev) this.pool.push(this.pool.shift());
    this.deck = [this.pool.shift(), 'szal', this.pool.shift()]; this.take(); B.go('garda', 9); fx.burst(me.center, { n: 40, color: PALE.map((c) => c * 2), speed: 5, life: .8, up: 2 });
    const spot = (s, r) => B.inside(P.x + Math.sin(a + s) * r, P.z + Math.cos(a + s) * r, 5), s = spot(.36, 17).distanceTo(spot(-.26, 14)) >= spot(-.36, 17).distanceTo(spot(.26, 14)) ? 1 : -1, at = spot(.36 * s, 17), yaw = Math.atan2(P.x - at.x, P.z - at.z), out = V(Math.sin(yaw), 0, Math.cos(yaw)), in0 = at.clone().addScaledVector(out, -1.1), out1 = at.clone().addScaledVector(out, 4.2);
    play('dzwon'); this.lustro.rise(at, yaw); yield* B.hop(spot(-.26 * s, 14)); B.go('dyrygent', 9);
    const lead = (dt) => { if (B.pose === 'dyrygent') B.taniec.trwa = 'takt'; if (me.pose === 'dyrygent' && this.alpha) me.taniec.trwa = 'takt'; B.face(B.toPlayer(), dt, 5); };
    yield* B.until(b + 1.5, lead); this.take(); this.put(in0, yaw); this.alpha = 1; me.go('dyrygent', 9); // odbicie w tafli jeszcze robi to samo co on
    yield* B.until(b + 3, lead); play('pekniecie'); this.lustro.crack = .4; fx.shake(.2);
    yield* B.until(b + 4, lead); play('pekniecie'); this.lustro.crack = 1; fx.shake(.3); // teraz on dyryguje dalej, a cień już nie
    me.taniec.tnij(b + 5, 'sko'); yield* B.until(b + 5, (dt) => { lead(dt); me.taniec.trwa = 'scena'; this.look(dt, 5); me.ready('ciecieA', b + 5 - B.beat); });
    play('szklo'); play('sever'); this.lustro.shatter(); fx.shake(.5); poglos(B.G, at, PALE, 10, .6); me.go('ciecieB', 26); me.carry(out, 3); B.go('garda', 7);
    yield* B.until(b + 5.3, (dt) => { me.taniec.trwa = 'scena'; lead(dt); this.look(dt, 6); }); me.taniec.przeskok(b + 5.7, b + 6.8, out1); yield* B.until(b + 7, (dt) => { me.taniec.trwa = 'skok'; lead(dt); this.look(dt, 6); this.vault(in0, out1, b + 5.7, b + 6.8, 1.8, dt); if (B.beat > b + 6.8) this.lustro.fold(); });
    this.opening = false; yield* B.until(b + 8, (dt) => { lead(dt); this.look(dt, 6); }); this.hold = null;
  }

  /** Krótki sus od uderzenia b0 do b1: ugięcie nóg, niski łuk, lądowanie na ugiętych nogach. */
  vault(from, to, b0, b1, h, dt) {
    const { B, me } = this, b = B.beat; if (b < b0 - .4) return; if (b < b0) { me.go('wybicie', 18); return; }
    const k = clamp((b - b0) / (b1 - b0), 0, 1), up = me.air > 0; this.arc(from, to, h, k, b1 - b0, dt); if (k < .7) me.go('lot', 16); else if (k < 1) me.go('wybicie', 16); else { me.vy = 0; if (up) { me.thump(30); me.carry(to.clone().sub(from).setY(0).normalize(), Math.min(16, this.run * .7)); } if (b > b1 + .25) me.go('garda', 8); }
  }

  /** Wspólny akord: obaj tną na krzyż przez jedno miejsce, w to samo uderzenie. Potem cień wraca do lustra. */
  *chord() {
    const { B, me } = this, { fx, player } = B.G, W = 3.4, P = player.pos; if (!this.on) { this.clear(); this.on = true; this.take(); } this.queue = []; this.left = 0; // sam akord można też włączyć w treningu
    const from = B.pos.clone(), T = Math.max(Math.ceil(B.beat) + 4, this.cur ? this.cur.T + 5 : 0); B.go('garda', 9); yield* B.until(T - 4, (dt) => B.face(B.toPlayer(), dt, 5)); this.hold = true; this.cur = this.dash = null;
    const a = Math.atan2(B.pos.x - P.x, B.pos.z - P.z), was = me.pos.clone(), air = me.air, spots = [-1, 1].map((s) => B.inside(P.x + Math.sin(a + s * .4) * 11, P.z + Math.cos(a + s * .4) * 11)), flip = from.distanceTo(spots[0]) + was.distanceTo(spots[1]) > from.distanceTo(spots[1]) + was.distanceTo(spots[0]), [at, to] = flip ? spots.reverse() : spots;
    B.rushing = me.rushing = true; B.go('slizg', 20); me.go('slizg', 20); play('dash'); me.taniec.dokad = 0; B.taniec.hop(from, at, .9); me.taniec.hop(was, to, .9);
    yield* B.until(T - 3, (dt) => { B.taniec.skacze = me.taniec.skacze = true; const k = smooth((B.beat - T + 4) / .9); B.pos.lerpVectors(from, at, k); me.pos.lerpVectors(was, to, k); me.air = air * (1 - k); dart(B, from, at, (B.beat - T + 4) / .9); dart(me, was, to, (B.beat - T + 4) / .9); B.face(B.toPlayer(), dt); this.look(dt, 14); });
    B.rushing = me.rushing = false; const X = B.inside(P.x + player.vel.x * .15, P.z + player.vel.z * .15, .6), lane = (p) => { const d = X.clone().sub(p).setY(0), far = d.length(); if (far < 1) d.set(0, 0, 1); d.normalize(); return { from: p.clone().setY(0), dir: d, len: Math.max(1, far - 3), cut: B.blade(p, d, far + 7), a: Math.atan2(d.x, d.z) }; }, l = lane(at), m = lane(to);
    B.mark(l.cut.from, { w: W, len: l.cut.reach, angle: l.a }, T); B.mark(m.cut.from, { w: W, len: m.cut.reach, angle: m.a, color: PALE }, T); play('draw'); play('charge');
    for (const [o, q, kind] of [[B, l, 'sko'], [me, m, 'bek']]) { o.taniec.seria([T], () => kind, true); o.taniec.tor(0, { ...q, was: q.from, born: B.beat }); }
    yield* B.until(T, (dt) => {
      B.taniec.trwa = me.taniec.trwa = 'seria';
      const left = T - B.beat, k = clamp(1 - left / .3, 0, 1); for (const [o, q, up, cut] of [[B, l, 'ciecieA', 'ciecieB'], [me, m, 'bekhendA', 'bekhendB']]) { o.face(q.a, dt, 16); o.pos.copy(q.from).addScaledVector(q.dir, q.len * k * k); o.rushing = k > 0; if (k > .3) o.go(cut, 26); else o.ready(up, left - .2); }
    });
    B.pos.copy(l.from).addScaledVector(l.dir, l.len); me.pos.copy(m.from).addScaledVector(m.dir, m.len); B.rushing = me.rushing = false; const late = B.beat - T;
    B.strike(l.cut, l.cut.reach, W, 0, 'sko', true); B.carry(l.dir, 14, late); me.carry(m.dir, 14, late); inPale(() => arc(B.G, me.pos.clone().addScaledVector(m.dir, 1), m.dir, { roll: .95, flip: 1, r: 4.6 })); poglos(B.G, X, PALE, 9, .5);
    { const x = P.x - m.cut.from.x, z = P.z - m.cut.from.z, along = x * m.dir.x + z * m.dir.z; if (along > -.5 && along < m.cut.reach - .1 && Math.abs(x * m.dir.z - z * m.dir.x) < W / 2 - .15 && P.y < 3) B.hit(DMG, m.from, 46); } // trafia najwyżej jeden z nich: po pierwszym gracz przez chwilę jest nietykalny
    yield* B.until(T + 1, (dt) => { if (B.beat < T + .8) B.taniec.trwa = 'seria'; me.taniec.trwa = 'seria'; if (B.beat > T + .7) { B.go('garda', 8); me.go('garda', 8); } });
    const back = V(me.pos.x - P.x, 0, me.pos.z - P.z).normalize(), glass = B.inside(me.pos.x + back.x * 6, me.pos.z + back.z * 6, 2), yaw = Math.atan2(P.x - glass.x, P.z - glass.z), start = me.pos.clone(), deep = glass.clone().addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), -1.2); this.lustro.rise(glass, yaw, true); play('dzwon');
    me.taniec.przeskok(T + 1.8, T + 2.9, deep); yield* B.until(T + 4, (dt) => { me.taniec.trwa = 'skok'; // odskakuje tyłem przez dziurę, a tafla się za nim zrasta
      B.face(B.toPlayer(), dt, 5); this.look(dt, 6); this.vault(start, deep, T + 1.8, T + 2.9, 1.8, dt);
      if (B.beat > T + 2.9 && this.lustro.hole) { this.lustro.hole = 0; play('pekniecie'); } if (B.beat > T + 3.2) { this.lustro.crack = 0; this.alpha = 0; } });
    this.stop(); this.wait = 3; B.twinA = 0; B.combo = 1; // zaraz potem kłania się, a odbicie wraca na swoje miejsce i znów tylko naśladuje
  }
}
