import * as THREE from 'three';
import { shared } from './fx.js?v=55cc4fed';
import { toon } from './toon.js?v=55cc4fed';
import { ARENA_R } from './world.js?v=55cc4fed';
import { play } from './audio.js?v=55cc4fed';
import { openRift } from './rift.js?v=55cc4fed';
import { dressed } from './stroj.js?v=55cc4fed';
import { crackable, STAGES } from './mask.js?v=55cc4fed';
import { Fabric } from './tkanina.js?v=55cc4fed';

const SPEED = 9.5, JUMP = 11.5, GRAVITY = 28;
const DASH_SPEED = 34, DASH_TIME = .2, DASH_CD = 1.1;
const DASH_LEN = DASH_SPEED * DASH_TIME, WARP_IN = .07, WARP_OUT = .05; // przez chwilę w środku zrywu maga nie ma nigdzie
const PARRY_TIME = .26;
export const PARRY_CD = .9;
const BUFFER = .14; // klawisz wciśnięty odrobinę za wcześnie i tak zadziała

const { clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAll = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const THIGH = .431, SHIN = .4125, SOLE = .09, STAND = .93, WAIST = 1.08; // proporcje nóg modelu: udo, łydka do kostki, kostka nad ziemią, biodro nad ziemią
const KNEE = .058, HEEL = .109; // o tyle model ma staw kolanowy z przodu i kostkę z tyłu względem prostej nogi
/** Droga kostki, gdy stopa jest w powietrzu: [ile za biodrem, ile nad ziemią, pochylenie stopy], od oderwania palców do postawienia. */
const SWING = [[.50, .24, -1.0], [.45, .46, -.85], [.16, .53, -.45], [-.22, .40, 0], [-.47, .23, .2], [-.42, .115, .18]];
const STANCE = .27, PACE = 1.6; // jaka część kroku to podparcie i jak szybko idzie krok na metr drogi

export class Player {
  constructor(G) {
    this.G = G;
    this.maxHp = 100;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.dashDir = new THREE.Vector3();
    this.center = new THREE.Vector3();
    this.build();
    this.reset();
  }

  /** Składa maga z części modelu; początek nazwy obiektu to ruchoma grupa (patrz modele/mag.py). */
  build() {
    const g = this.mesh = new THREE.Group();
    const group = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    // body: całe ciało, obraca się wokół środka; hips: nogi i poły; torso: reszta, zgina się w pasie
    const body = this.body = group(g, 0, 1, 0), low = group(body, 0, -1, 0);
    this.hips = group(low); this.torso = group(low, 0, WAIST, 0);
    const chest = group(this.torso, 0, -WAIST, 0);
    g.scale.setScalar(1.18); // smukły, więc trochę wyższy, żeby był czytelny z daleka
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 3.4, 4) }), flat = (r, gr, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gr, b) });
    const ink = (color, extra) => toon({ color, hatch: true, ...extra });
    const mats = {
      skin: toon({ color: 0xb98468 }), coat: ink(0x1c5064), lining: ink(0xa62c42, { side: THREE.DoubleSide }), gold: ink(0xd99a34, { side: THREE.DoubleSide }), linen: ink(0xcfc6b2), black: ink(0x3a3848), leather: ink(0x7d5234),
      hair: ink(0xd9a94e), hairD: ink(0x7a5428), sash: ink(0xcc4f42), pioro: ink(0x2b2842, { side: THREE.DoubleSide }), pioroJ: ink(0x4a4568, { side: THREE.DoubleSide }), wood: ink(0x5c4032), bone: ink(0xdfe4ee, { emissive: 0x2a2c36 }), armor: ink(0x9a917f), tusz: flat(.012, .01, .02), zar: flat(3.2, .3, .16), zarJ: flat(4, 2, .9), crystal: glow,
    };
    this.head = group(chest, 0, 1.45, .02);
    this.tails = group(this.hips, 0, 1.1, 0); this.cape = group(chest, 0, 1.46, 0);
    this.armL = group(chest, -.172, 1.405, 0); this.armR = group(chest, .172, 1.405, 0);
    this.foreL = group(this.armL, -.035, -.27, .035); this.foreR = group(this.armR, .035, -.27, .035);
    this.bootL = group(this.hips, -.068, .93, 0); this.bootR = group(this.hips, .068, .93, 0);
    this.shinL = group(this.bootL, -.017, -.43, -.025); this.shinR = group(this.bootR, .017, -.43, -.025);
    this.staff = group(this.foreR, -.035, -.33, -.12);
    this.crystal = group(this.staff, 0, 1.16, 0);
    mats.mask = ink(0xdfe4ee, { emissive: 0x2a2c36 }); this.mask = crackable(mats.mask);
    for (const o of [...this.G.models.mag.children]) {
      const key = o.name.split('_')[0], name = o.material.name;
      o.material = dressed(key, name, o.geometry, mats[name], () => ink(mats[name].color, { side: mats[name].side }));
      if (key !== 'head' && name === 'bone') o.material = mats.armor; // kość na zbroi jest starsza i ciemniejsza, żeby maska była najjaśniejsza
      if (key === 'head' && o.material === mats.bone) { o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; if (q.max.x - q.min.x > .1) o.material = mats.mask; } // rogi są z tej samej kości
      o.castShadow = o.material !== glow && o.material !== mats.tusz;
      (key === 'body' ? chest : this[key]).add(o);
      if (key === 'cape' || key === 'tails') o.frustumCulled = false;
    }
this.feet = ['L', 'R'].map((k) => this['shin' + k].children.filter((o) => o.isMesh).map((o) => { // stopa zgina się w kostce
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, w = new Float32Array(p.count); let any = false; for (let i = 0; i < p.count; i++) { w[i] = 1 - THREE.MathUtils.smoothstep(p.getY(i), -.44, -.35); any ||= w[i] > 0; } return any && { p, n, w, p0: p.array.slice(), n0: n.array.slice() };
    }).filter(Boolean));
    this.glow = new THREE.PointLight(0x66ddff, 7, 9, 1.8);
    this.glow.position.set(.6, 1.6, -.6);
    g.add(body, this.glow); this.fabric = new Fabric(this);
    this.G.scene.add(g);
  }

  reset() {
    this.hp = this.maxHp; this.pose = this.act = null; this.broken = this.gold = this.stage = 0;
    this.pos.set(0, 0, 20); this.vel.set(0, 0, 0);
    this.center.set(0, 1, 20);
    this.grounded = true; this.coyote = 0;
    this.parryT = this.parryCd = 0;
    this.warpT = 9; this.body.visible = true; this.body.scale.setScalar(1); this.G.world.setLens(null, 0, 0, 1);
    this.dashT = this.dashCd = this.iframes = this.castT = this.hurtT = this.walk = 0;
    this.squash = this.crouch = this.run = this.thrust = this.engaged = this.face = 0; this.back = false; this.foot = 0;
    this.springs = {}; this.was = null; this.skid = this.ankL = this.ankR = 0; this.fabric.reset(); this.want = { jump: 0, dash: 0, parry: 0 };
    this.L = { th: .2, kn: .3 }; this.R = { th: -.15, kn: .2 };
    this.mesh.visible = true; this.mesh.rotation.y = 0;
    this.body.rotation.set(0, 0, 0); this.body.position.y = 1;
    this.mesh.position.copy(this.pos);
  }

  staffTip(out = new THREE.Vector3()) { return this.crystal.getWorldPosition(out); }
  cast(t = .25) { this.castT = t; }

  /** Zwraca false (nietykalny), true (trafiony) albo "parry" (odbite). poise = ile równowagi traci boss po odbiciu. */
  hurt(dmg, from, poise = 6) {
    if (this.hp <= 0) return false;
    if (this.parryT > 0) {
      this.parryT = 0; this.parryCd = .1;
      this.iframes = Math.max(this.iframes, .45);
      this.G.parried(poise);
      return "parry";
    }
    if (this.iframes > 0) return false;
    const { fx, hud } = this.G;
    const was = this.hp; this.hp = Math.max(this.immortal ? 1 : 0, this.hp - dmg); // immortal: tylko w treningu
    this.G.score.hit(was - this.hp);
    this.iframes = .65; this.hurtT = .4;
    fx.shake(.35 + dmg / 60);
    fx.burst(this.center, { n: 30, color: [3, .4, .5], speed: 8 });
    fx.light(this.center, 0xff3344, 60, .3);
    if (from) {
      const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
      this.vel.x = dx / d * 14; this.vel.z = dz / d * 14;
    }
    hud.hurt(); play('hurt');
    if (this.G.boss.rage > 0) this.G.boss.eat(60); // w szale Malgor leczy się ciosami
    return true;
  }

  /** Obrażenia z podłoża: bez odrzutu i bez nietykalności. */
  burn(n) {
    if (this.hp <= 0 || this.iframes > 0) return;
    const was = this.hp; this.hp = Math.max(this.immortal ? 1 : 0, this.hp - n); this.G.score.burn(was - this.hp);
    this.G.hud.hurt(); play('hit');
    this.G.fx.burst(this.center, { n: 14, color: [4, 1.3, .3], speed: 4, up: 3, life: .5 });
  }
  heal(n) { if (this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + n); }

  update(dt, input) {
    const { fx, boss } = this.G, { pos, vel } = this;
    const yaw = this.G.yaw, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const f = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const s = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
    let mx = -sin * f + cos * s, mz = -cos * f - sin * s;
    const ml = Math.hypot(mx, mz);
    if (ml) { mx /= ml; mz /= ml; }

    this.dashCd = Math.max(0, this.dashCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.castT = Math.max(0, this.castT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);

    if (this.held) { // w łapie Malgora: można się tylko szarpać
      if (input.pressed("Space")) { this.held.pulls++; this.squash = .6; fx.shake(.12); play("hit"); }
      pos.copy(this.held.hand.pos); pos.y = Math.max(0, pos.y - 1.9);
      vel.set(0, 0, 0); this.iframes = .2; this.dashT = this.hurtT = 0; this.grounded = false;
      this.center.set(pos.x, pos.y + 1, pos.z);
      this.animate(dt);
      return;
    }

    this.parryT = Math.max(0, this.parryT - dt);
    this.parryCd = Math.max(0, this.parryCd - dt);
    const want = this.want;
    for (const k in want) want[k] = Math.max(0, want[k] - dt);
    if (input.pressed('Space')) want.jump = BUFFER;
    if (input.pressed('ShiftLeft', 'ShiftRight')) want.dash = BUFFER;
    if (input.pressed('Mouse2', 'KeyF')) want.parry = BUFFER;
    if (want.parry && this.parryCd === 0) {
      want.parry = 0;
      this.parryT = PARRY_TIME; this.parryCd = PARRY_CD;
      this.cast(.2); play("shield");
      fx.sphere(this.center, [.25, .9, 1.1], 1.9, .28);
    }

    if (want.dash && this.dashCd === 0) {
      want.dash = 0;
      if (ml) this.dashDir.set(mx, 0, mz); else this.dashDir.set(-sin, 0, -cos);
      this.dashT = DASH_TIME; this.dashCd = DASH_CD;
      this.iframes = Math.max(this.iframes, DASH_TIME + .1);
      vel.y = 0; this.warpT = 0;
      this.warpFrom = pos.clone(); this.warpTo = this.landing();
      openRift(this.G, this.warpFrom, this.warpTo, DASH_TIME);
      play('dash');
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      vel.x = this.dashDir.x * DASH_SPEED; vel.z = this.dashDir.z * DASH_SPEED;
      if (this.dashT <= 0) { vel.x = ml ? mx * SPEED : vel.x * .3; vel.z = ml ? mz * SPEED : vel.z * .3; } // zryw przechodzi prosto w bieg
    } else {
      const k = 1 - Math.exp(-(this.hurtT > .2 ? 4 : this.grounded ? 14 : 7) * dt), fast = Math.hypot(vel.x, vel.z);
      if (this.grounded && ml && fast > 6.5 && this.skid <= 0 && (vel.x * mx + vel.z * mz) / fast < -.25) { this.skid = 1; fx.burst(pos, { n: 12, color: [.34, .4, .56], speed: 3, up: 1.6, size: .45, life: .4, spread: .5 }); } // zapiera się nogą i zawraca
      vel.x += (mx * SPEED - vel.x) * k; vel.z += (mz * SPEED - vel.z) * k;
      vel.y -= GRAVITY * dt;
    }
    this.coyote = this.grounded ? .12 : this.coyote - dt;
    if (want.jump && this.coyote > 0) {
      want.jump = 0;
      vel.y = JUMP; this.grounded = false; this.coyote = 0; play('jump');
      fx.ring(pos, [.4, 1.2, 1.4], 1.6, .3);
    }

    const warped = this.warpT < DASH_TIME; // przejście przez szczelinę: liczy się tylko początek i koniec drogi
    if (warped) {
      this.warpT += dt; const k = Math.min(1, this.warpT / DASH_TIME);
      pos.lerpVectors(this.warpFrom, this.warpTo, k * k * (3 - 2 * k));
    } else { this.warpT += dt; pos.addScaledVector(vel, dt); }
    if (!this.grounded && pos.y <= 0) this.squash = Math.min(1, -vel.y / 14); // ugięcie przy lądowaniu
    this.grounded = pos.y <= 0;
    if (this.grounded) { pos.y = 0; vel.y = Math.max(vel.y, 0); }
    if (boss.hp > 0 && !warped) {
      const dx = pos.x - boss.pos.x, dz = pos.z - boss.pos.z, d = Math.hypot(dx, dz), R = boss.body;
      if (d < R) { const q = d || 1; pos.x = boss.pos.x + (d ? dx / q : 1) * R; pos.z = boss.pos.z + dz / q * R; }
    }
    const r = Math.hypot(pos.x, pos.z), lim = ARENA_R - .6;
    if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; }
    this.center.set(pos.x, pos.y + 1, pos.z);
    this.animate(dt);
  }

  /** Gdzie kończy się zryw: w granicach areny i nigdy w środku Malgora, ale przez niego można przejść na drugą stronę. */
  landing() {
    const { boss } = this.G, d = this.dashDir, to = this.pos.clone().addScaledVector(d, DASH_LEN), R = boss.body + .3, lim = ARENA_R - .6;
    if (boss.hp > 0) {
      const x = to.x - boss.pos.x, z = to.z - boss.pos.z, along = x * d.x + z * d.z, gap = x * x + z * z - R * R;
      if (gap < 0) to.addScaledVector(d, -along + Math.sqrt(along * along - gap));
    }
    const r = Math.hypot(to.x, to.z);
    if (r > lim) { to.x *= lim / r; to.z *= lim / r; }
    return to;
  }

  /** Mag kurczy się w szczelinę, znika i wyskakuje z drugiej, lekko rozciągnięty. */
  warp() {
    const t = this.warpT, b = this.body, back = t - DASH_TIME + WARP_OUT;
    if (t > 1) { b.visible = true; return; }
    b.visible = t < WARP_IN || back > 0;
    if (t < WARP_IN) { const k = t / WARP_IN; b.scale.set(1 - k * .92, 1 - k * .5 + Math.sin(k * 3) * .35, 1 - k * .92); } else if (back > 0) { const k = Math.min(1, back / .24), w = 1 - Math.exp(-k * 7) * Math.cos(k * 9); b.scale.set(Math.max(.1, w), 1 + (1 - w) * .45, Math.max(.1, w)); if (k === 1) b.scale.setScalar(1); }
  }

  /** Sprężyna: dogania cel z rozpędem; damp < 1 lekko przelatuje i wraca, stąd wrażenie ciężaru. */
  spring(name, to, speed, damp = 1, dt) {
    const s = this.springs[name] ||= { x: to, v: 0 }, n = Math.ceil(dt * speed / .25) || 1, h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (speed * speed * (to - s.x) - 2 * damp * speed * s.v) * h; s.x += s.v * h; }
    return s.x;
  }

  /** Ta sama sprężyna dla pełnych obrotów: idzie zawsze krótszą drogą. */
  swivel(name, to, speed, damp, dt) {
    const s = this.springs[name] ||= { x: 0, v: 0 }, n = Math.ceil(dt * speed / .2) || 1, h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (speed * speed * wrap(to - s.x) - 2 * damp * speed * s.v) * h; s.x = wrap(s.x + s.v * h); }
    return s.x;
  }

  /**
   * Ruch liczony na żywo. W walce tułów celuje tam, gdzie kamera, a nogi biegną w swoją stronę;
   * bez strzelania mag obraca się cały w kierunku biegu.
   */
  animate(dt, still = false) {
    const G = this.G, t = G.time, v = this.vel, pose = this.pose, act = this.act, // act: poza odgrywana w scenie końcowej
      ult = !!G.ult?.active, ease = (r) => 1 - Math.exp(-r * dt);
    const speed = still ? 0 : Math.hypot(v.x, v.z), dash = !ult && this.dashT > 0, ground = this.grounded && !dash, heading = Math.atan2(-v.x, -v.z);
    const wind = G.spells?.charging ? Math.min(1, G.spells.charge / .5) : 0;
    this.mesh.position.copy(this.pos);
    this.thrust = Math.max(0, this.thrust - dt * 4);
    this.engaged = this.castT > 0 || this.hurtT > 0 || ult ? 1.1 : Math.max(0, this.engaged - dt);
    this.run += ((ground && !ult ? Math.min(1, speed / SPEED) : 0) - this.run) * ease(18);
    const run = this.run, moving = speed > 1.5 && !ult, fight = this.engaged > 0 && !dash;

    // --- kierunki: cała postać, biodra, tułów, głowa
    let face = G.yaw, legs = 0;
    if (moving && fight) {
      const rel = wrap(heading - G.yaw);
      this.back = Math.abs(rel) > (this.back ? 1.5 : 1.9); // do tyłu: nogi cofają się zamiast skręcać o 180 stopni
      legs = this.back ? wrap(rel + Math.PI) : rel;
      face += legs * .45; legs *= .55;
    } else { this.back = false; if (moving) face = heading; }
    const turn = wrap(face - this.face), old = this.face; this.springs.face ||= { x: old, v: 0 };
    this.face = this.swivel('face', face, dash ? 45 : ult ? 34 : fight ? 26 : moving ? 21 : 9, .9, dt); const step = wrap(this.face - old); this.mesh.rotation.y = this.face;
    const look = wrap(G.yaw - this.face), swing = Math.sin(this.walk);
    const hipY = this.spring('hipY', clamp(legs, -.95, .95), 20, .9, dt);
    const torsoY = this.spring('torsoY', (fight ? clamp(look, -.8, .8) : moving ? 0 : -.1) - wind * .4 + this.thrust * .5 + (act || pose)?.twist * 1 || 0, 24, .7, dt);
    const sway = swing * .055 * run + Math.sin(t * .85) * .022 * (1 - run); // ciężar przechodzi z nogi na nogę, w miejscu też
    this.hips.rotation.y = hipY - swing * .13 * run; this.hips.rotation.z = sway;

    // --- krok: długość kroku zależy od prędkości, więc stopy nie ślizgają się po ziemi
    const shuffle = ground && !moving && !ult ? Math.min(.3, Math.abs(step / (dt || 1)) * .08) : 0, amp = Math.max(run, shuffle);
    this.walk += (this.back ? -1 : 1) * (ground ? speed * PACE + shuffle * 30 : 0) * dt;
    const foot = Math.floor(this.walk / Math.PI + .5);
    if (foot !== this.foot) { this.foot = foot; if (run > .7 && ground) G.fx.burst(this.pos, { n: 4, color: [.3, .36, .5], speed: 1.6, up: 1.2, size: .35, life: .35, spread: .3 }); }
    const air = clamp(v.y / JUMP, -1, 1), spin = pose && (Math.abs(pose.x) > .8 || Math.abs(pose.y || 0) > .1);
    this.squash = Math.max(0, this.squash - dt * 5); this.skid = this.grounded && !dash && !ult ? Math.max(0, this.skid - dt * 5) : 0;
    this.crouch += (this.squash - this.crouch) * ease(26);
    const arc = (from, top, to) => { const a = Math.max(0, air), b = Math.max(0, -air); return top.map((q, i) => q + (from[i] - q) * a * a + (to[i] - q) * Math.sqrt(b)); }; // skok: wybicie, szczyt, sięganie do ziemi
    const high = -.03 + .045 * Math.cos(this.walk * 2 - 2.6); // biodra: najniżej w środku podparcia, najwyżej w locie
    /** Bieg: w podparciu stopa jedzie po ziemi dokładnie z prędkością ciała, potem zatacza łuk; kolano i biodro wynikają z położenia kostki. */
    const gait = (phase) => {
      const c = this.walk / TAU + phase / TAU - .25, q = c - Math.floor(c), half = STANCE * TAU / PACE / 1.18 / 2, size = lerp(.35, 1, amp); let z, y, tip;
      if (q < STANCE) { const k = q / STANCE, off = THREE.MathUtils.smoothstep(k, .45, 1); z = lerp(-half, half, k) + .04; tip = lerp(.18, 0, Math.min(1, k * 5)) - off * 1.0; y = SOLE + .025 * (1 - Math.min(1, k * 5)) + Math.sin(-Math.min(0, tip)) * .15; }
      else { const t = (q - STANCE) / (1 - STANCE) * (SWING.length - 1), i = Math.min(SWING.length - 2, Math.floor(t)), k = t - i, P = (j) => SWING[clamp(j, 0, SWING.length - 1)]; [z, y, tip] = [0, 1, 2].map((a) => { const [p, b, d, e] = [P(i - 1)[a], P(i)[a], P(i + 1)[a], P(i + 2)[a]]; return .5 * (2 * b + (d - p) * k + (2 * p - 5 * b + 4 * d - e) * k * k + (3 * b - p - 3 * d + e) * k ** 3); }); }
      z *= size; y = SOLE + (y - SOLE) * size; return [...this.reachFor(-z, STAND + high * amp - y), tip * size];
    };
    const leg = (o, phase, idle, up, down, lunge, push, slide) => {
      let th, kn, ft = null; // ft: pochylenie stopy względem ziemi; null = luźna
      if (act) { [th, kn] = phase ? act.R : act.L; ft = 0; }
      else if (pose) { // w locie nogi ciągną się za ciałem i lekko pracują, w obrocie podkurczone i nigdy równo
        const lazy = Math.sin(t * 2.6 + phase * .8) * .14, drag = clamp(v.length() / 14, 0, 1);
        [th, kn] = spin ? [up[0] * .55 + .55, 1.35 + up[1] * .25] : [up[0] * .38 - drag * .35 + lazy, .35 + up[1] * .4 + drag * .25 - lazy];
      }
      else if (dash) [th, kn] = lunge;
      else if (!ground && !ult) { [th, kn] = arc(push, up, down); if (this.held) th += Math.sin(t * 17 + phase) * .5; if (air < -.3 && !this.held) ft = .1; }
      else {
        const g = gait(phase), w = Math.min(1, amp * 1.25); th = lerp(idle[0], g[0], w); kn = lerp(idle[1], g[1], w); ft = g[2] * w;
        th += this.crouch * .75; kn += this.crouch * 1.5;
        if (this.skid > 0) { const s = Math.min(1, this.skid * 1.6); th = lerp(th, slide[0], s); kn = lerp(kn, slide[1], s); ft = lerp(ft, slide[2], s); }
      }
      const k = ease(this.skid > 0 ? 34 : run > .3 ? 70 : pose ? 12 : act ? 26 : 20);
      o.th += (th - o.th) * k; o.kn += (kn - o.kn) * k; const want = clamp(ft === null ? -.45 : ft - (o.th - o.kn), -.95, .75); o.ft = (o.ft || 0) + (want - (o.ft || 0)) * ease(ft === null ? 14 : 60);
    };
    const { L, R } = this;
    leg(L, 0, [.24, .3], [1.15, 1.75], [.42, .32], [1.15, 1.05], [.95, 1.2], [.80, .28, .35]);
    leg(R, Math.PI, [-.14, .2], [.45, 1.6], [-.02, .5], [-.8, .45], [-.65, .2], [-.15, 1.15, -.5]);
    this.bootL.rotation.set(L.th, 0, -.05 * (1 - run)); this.bootR.rotation.set(R.th, 0, .07 * (1 - run));
    this.shinL.rotation.x = -L.kn; this.shinR.rotation.x = -R.kn;
    // biodra są tak nisko, żeby niższa stopa dotykała ziemi; w biegu dochodzi krótki lot między krokami
    const reach = ({ th, kn, ft }) => { const s = th - kn, tip = s + ft; return THIGH * Math.cos(th + KNEE) + SHIN * Math.cos(s - HEEL) + SOLE * Math.cos(tip) + Math.max(0, -Math.sin(tip)) * .15; };
    const planted = Math.max(reach(L), reach(R)) - STAND, hop = this.skid > 0 ? 0 : Math.min(1, amp * 1.25);
    const bob = dash ? -.16 : this.grounded || ult && !pose ? lerp(planted, high * amp, hop) : 0;
    this.lift = (this.lift || 0) + (bob - (this.lift || 0)) * ease(run > .5 ? 60 : 30); this.flex();

    // --- tułów pochyla się w stronę ruchu i przy hamowaniu leci jeszcze chwilę dalej
    const b = this.body, sn = Math.sin(this.face), cs = Math.cos(this.face);
    const ahead = ult || still ? 0 : clamp(-(v.x * sn + v.z * cs) / SPEED, -1.6, 1.6), right = ult || still ? 0 : clamp((v.x * cs - v.z * sn) / SPEED, -1.6, 1.6);
    const A0 = this.was ||= { f: 0, r: 0 }, push = dt ? clamp((ahead - A0.f) / dt / 12, -1, 1) : 0, slip = dt ? clamp((right - A0.r) / dt / 12, -1, 1) : 0; // ruszanie i hamowanie
    A0.f = ahead; A0.r = right;
    const pain = this.hurtT > 0 ? .5 * this.hurtT / .4 : 0;
    const bend = this.spring('bend', act ? act.bend : (dash ? -.5 : -ahead * .2 - push * .42) - this.crouch * .35 + pain - this.thrust * .12 + wind * .07 + (ground ? Math.sin(t * 1.9) * .012 : -v.y * .008), act ? 26 : 15, .55, dt);
    const tilt = this.spring('tilt', act ? act.tilt : -right * .13 - slip * .30 - clamp(turn, -1, 1) * -.12 * run, act ? 24 : 13, .55, dt);
    this.torso.rotation.set(bend, torsoY + swing * .17 * run, tilt - sway * 1.5);
    // pozy z super ataku dochodzą sprężyną, więc jedna przechodzi w drugą zamiast przeskakiwać
    b.rotation.set(this.swivel('rollX', pose ? pose.x : 0, 26, .72, dt) + (pose ? 0 : bend * .2), this.swivel('rollY', act ? act.turn : pose?.y || 0, act ? 20 : 34, act ? .75 : .85, dt), this.swivel('rollZ', pose ? pose.z : 0, 20, .65, dt) + (pose ? 0 : tilt * .4));
    b.position.y = 1 + this.lift;

    // --- głowa patrzy na cel, o ile kark na to pozwala
    const neck = wrap(look - torsoY - (act ? b.rotation.y : 0)), headY = Math.abs(look) > 2.1 ? 0 : clamp(neck, -1.05, 1.05);
    this.head.rotation.set(this.spring('headX', -bend * .7 + (Math.abs(look) < 1.6 ? G.pitch * .35 : 0) + (act?.look?.[0] ?? 0), 14, .7, dt), this.spring('headY', headY - swing * .12 * run + (act?.look?.[1] ?? 0), 13, .8, dt), this.spring('headZ', -tilt * .8, 10, .6, dt));

    // --- ręce: [bark w przód, bark w bok, łokieć]; kostur ma jeszcze pochylenie i obrót w poprzek
    const breathe = Math.sin(t * 1.9) * .03;
    let l = [.1 + breathe, -.15, .35], r = [.28 + breathe, .16, .6, -.32, 0], k = 15;
    if (run > .2) { l = lerpAll(l, [-swing * .6 + .22, -.2, 1.15], run); r = lerpAll(r, fight ? [.35 + swing * .14, .24, .85, -.5, 0] : [swing * .35, .28, .7, -.85, 0], run); k = 22; }
    if (!ground && !ult) { l = arc([.9, -.45, .5], [.35, -.9, .9], [.15, -1.4, .35]); r = arc([.95, .25, .7, -.7, 0], [.5, .55, 1, -.4, 0], [.25, .85, .6, -.1, 0]); k = 11; } // ręce zostają w górze, kiedy ciało już opada
    if (this.held) { l[0] += Math.sin(t * 21) * .5; r[0] += Math.sin(t * 19) * .4; }
    if (dash) { l = [-.9, -.4, .5]; r = [-.55, .35, .6, -1.25, 0]; k = 30; }
    if (wind) { l = lerpAll(l, [.95, -.12, .35], wind); r = lerpAll(r, [.15, .42, 1.75, .1, 0], wind); k = 20; }
    else if (this.castT > 0 && !ult && this.thrust <= 0) { l = [1.2, -.55, .4]; r = [2.2, .18, .35, -.15, 0]; k = 24; }
    if (this.thrust > 0) { l = [-.45, -.45, .7]; r = [1.4, .05, .12, -1.05, 0]; k = this.thrust > .5 ? 40 : 14; }
    if (this.parryT > 0) { l = [1.15, .25, 1.1]; r = [1.1, -.25, .9, -.2, 1.25]; k = 45; } // kostur w poprzek przed sobą
    if (pose) { l = [.35, -.85, .7]; r = [pose.arm - .2, .2, .2, pose.arm - .95, 0]; k = 30; }
    if (act) { l = act.l; r = act.r; k = act.k; }
    // ręce mają rozpęd: ruszają miękko, lekko przelatują cel i wracają, a łokieć i kostur dochodzą po barku
    const A = this.armL.rotation, B = this.armR.rotation, C = this.foreL.rotation, D = this.foreR.rotation, S = this.staff.rotation, K = k * 1.35;
    A.x = this.spring('aLx', l[0], K, .72, dt); A.z = this.spring('aLz', l[1], K, .72, dt); C.x = Math.max(.05, this.spring('eL', l[2], K * .85, .62, dt));
    B.x = this.spring('aRx', r[0], K, .72, dt); B.z = this.spring('aRz', r[1], K, .72, dt); D.x = Math.max(.05, this.spring('eR', r[2], K * .85, .62, dt));
    D.z = this.spring('fold', act?.fold ?? 0, K * .7, .8, dt); // przedramię w poprzek piersi: dłoń na sercu
    S.x = this.spring('kX', r[3], K * .9, .66, dt) - B.x - D.x; S.z = this.spring('kZ', r[4], K * .9, .66, dt);

    this.crystal.rotation.y += dt * (3 + wind * 9);
    this.glow.intensity = this.castT > 0 ? 4.5 : 2;
    this.mesh.visible = !(this.iframes > 0 && this.hurtT > 0 && Math.floor(t * 22) % 2);
    b.scale.setScalar(1); this.mesh.updateMatrixWorld(true); this.fabric.update(dt, t); // tkanina liczy się na nieściśniętym ciele
    this.warp();
    this.crack(t, dt);
  }

  /** Maska pęka razem z ubywającym życiem; pod nią jest ogień. */
  crack(t, dt) {
    const { fx } = this.G, u = this.mask, lost = 1 - this.hp / this.maxHp;
    this.broken += (lost - this.broken) * (1 - Math.exp(-(lost > this.broken ? 14 : 3) * dt));
    u.uBreak.value = this.broken; u.uGold.value = this.gold; u.uT.value = t;
    const stage = STAGES.filter((a) => lost > a + .02).length;
    if (stage > this.stage) { // odpryskują kawałki kości
      const p = this.head.localToWorld(new THREE.Vector3(0, .2, -.1));
      play('crack');
      for (let i = 0; i < 4 + (stage - this.stage) * 2; i++) {
        const m = new THREE.Mesh(shared('odprysk', () => new THREE.TetrahedronGeometry(1)), toon({ color: 0xdfe4ee, flatShading: true })), s = .05 + Math.random() * .06, q = p.clone(), w = new THREE.Vector3().randomDirection().multiplyScalar(3.5).add(this.vel.clone().multiplyScalar(.5)); w.y += 3;
        fx.mesh(m, .9, (k, d) => { w.y -= 16 * d; q.addScaledVector(w, d); m.position.copy(q); m.rotation.x += d * 14; m.rotation.y += d * 9; m.scale.setScalar(s * (1 - k * .7)); });
      }
    }
    this.stage = stage;
    if (this.broken > .66 && this.gold < .5 && this.hp > 0 && Math.random() < dt * 60 * (this.broken - .5)) { // iskry widać też zza pleców
      fx.burst(this.head.localToWorld(new THREE.Vector3(.04, .2, -.08)), { n: 1, color: [4, 1.2, .2], speed: .7, up: 2.2, size: .3, life: .7 });
    }
  }

  /** Kąty biodra i kolana, przy których kostka jest f przed biodrem i d pod nim. */
  reachFor(f, d) {
    const r = clamp(Math.hypot(f, d), .2, THIGH + SHIN - .004), bend = Math.acos(clamp((r * r - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1)), th = Math.atan2(f, d) + Math.atan2(SHIN * Math.sin(bend), THIGH + SHIN * Math.cos(bend));
    return [th - KNEE, Math.max(0, bend - KNEE - HEEL)];
  }
  /** Zgina stopy w kostkach: dotykają ziemi całą podeszwą i odbijają się od niej palcami. */
  flex() {
    for (const [i, a] of [this.L.ft || 0, this.R.ft || 0].entries()) for (const { p, n, w, p0, n0 } of this.feet[i]) {
      for (let k = 0; k < w.length; k++) { if (!w[k]) continue; const o = k * 3, q = a * w[k], s = Math.sin(q), c = Math.cos(q), y = p0[o + 1] + .41, z = p0[o + 2] - .045; p.array[o + 1] = y * c - z * s - .41; p.array[o + 2] = y * s + z * c + .045; n.array[o + 1] = n0[o + 1] * c - n0[o + 2] * s; n.array[o + 2] = n0[o + 1] * s + n0[o + 2] * c; }
      p.needsUpdate = n.needsUpdate = true;
    }
  }
}
