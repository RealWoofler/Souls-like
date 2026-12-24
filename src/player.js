import * as THREE from 'three';
import { shared } from './fx.js?v=8f37c416';
import { toon } from './toon.js?v=8f37c416';
import { ARENA_R } from './world.js?v=8f37c416';
import { play } from './audio.js?v=8f37c416';
import { gestPose, mix as gestMix, CHARGE0, CHARGE1 } from './gesty.js?v=8f37c416';
import { raiseWard } from './odbicie.js?v=8f37c416';
import { openRift } from './rift.js?v=8f37c416';
import { dressed } from './stroj.js?v=8f37c416';
import { crackable, STAGES } from './mask.js?v=8f37c416';
import { Fabric } from './tkanina.js?v=8f37c416';
import { perFrame } from './iskry.js?v=8f37c416';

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
      hair: ink(0xd9a94e), hairD: ink(0x7a5428), sash: ink(0xcc4f42), pioro: ink(0x2b2842, { side: THREE.DoubleSide }), pioroJ: ink(0x4a4568, { side: THREE.DoubleSide }), wood: ink(0x5c4032), bone: ink(0xdfe4ee, { emissive: 0x2a2c36 }), armor: ink(0x9a917f), tusz: flat(.012, .01, .02),
      tafla: ink(0x5cc4cf, { emissive: 0x0a2a30 }), taflaG: ink(0x1d6878, { emissive: 0x06161c }), taflaJ: flat(.75, 1.9, 2.05), zar: flat(3.2, .3, .16), zarJ: flat(4, 2, .9), crystal: glow,
    };
    this.head = group(chest, 0, 1.45, .02);
    this.tails = group(this.hips, 0, 1.1, 0); this.cape = group(chest, 0, 1.46, 0);
    this.armL = group(chest, -.172, 1.405, 0); this.armR = group(chest, .172, 1.405, 0);
    this.foreL = group(this.armL, -.035, -.27, .035); this.foreR = group(this.armR, .035, -.27, .035);
    this.bootL = group(this.hips, -.068, .93, 0); this.bootR = group(this.hips, .068, .93, 0);
    this.shinL = group(this.bootL, -.017, -.43, -.025); this.shinR = group(this.bootR, .017, -.43, -.025);
    this.staff = group(this.foreR, -.035, -.33, -.12);
    // kostur i Ostrze odbicia mają ten sam chwyt: w złotej sali kostur chowa się w dłoń, a z rękojeści wyrasta ostrze
    this.staffBody = group(this.staff); this.miecz = group(this.staff); this.bladeTip = group(this.miecz, .1, 1.5, 0);
    this.crystal = group(this.staffBody, 0, 1.16, 0);
    mats.mask = ink(0xdfe4ee, { emissive: 0x2a2c36 }); this.mask = crackable(mats.mask);
    for (const o of [...this.G.models.mag.children]) {
      const key = o.name.split('_')[0], name = o.material.name;
      o.material = dressed(key, name, o.geometry, mats[name], () => ink(mats[name].color, { side: mats[name].side }));
      if (key !== 'head' && name === 'bone') o.material = mats.armor; // kość na zbroi jest starsza i ciemniejsza, żeby maska była najjaśniejsza
      if (key === 'head' && o.material === mats.bone) { o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; if (q.max.x - q.min.x > .1) o.material = mats.mask; } // rogi są z tej samej kości
      o.castShadow = o.material !== glow && o.material !== mats.tusz;
      (key === 'body' ? chest : key === 'staff' ? this.staffBody : this[key]).add(o);
      if (key === 'cape' || key === 'tails') o.frustumCulled = false;
    }
this.feet = ['L', 'R'].map((k) => this['shin' + k].children.filter((o) => o.isMesh).map((o) => { // stopa zgina się w kostce
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, w = new Float32Array(p.count); let any = false; for (let i = 0; i < p.count; i++) { w[i] = 1 - THREE.MathUtils.smoothstep(p.getY(i), -.44, -.35); any ||= w[i] > 0; } return any && { o, p, n, w, p0: p.array.slice(), n0: n.array.slice() };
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
    this.grounded = true; this.coyote = 0; this.leap = false;
    this.parryT = this.parryCd = 0;
    this.warpT = 9; this.body.visible = true; this.body.scale.setScalar(1); this.G.world.setLens(null, 0, 0, 1);
    this.dashT = this.dashCd = this.iframes = this.castT = this.hurtT = this.walk = 0;
    this.squash = this.crouch = this.run = this.thrust = this.engaged = this.face = 0; this.back = false; this.foot = 0;
    this.springs = {}; this.was = null; this.skid = this.ankL = this.ankR = 0; this.fabric.reset(); this.want = { jump: 0, dash: 0, parry: 0 };
    this.L = { th: .2, kn: .3 }; this.R = { th: -.15, kn: .2 };
    this.mesh.visible = true; this.mesh.rotation.set(0, 0, 0, 'YXZ'); this.dive = null; this.blade = 0;
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 1, 0);
    this.mesh.position.copy(this.pos);
  }

  staffTip(out = new THREE.Vector3()) { return (this.blade > .5 ? this.bladeTip : this.crystal).getWorldPosition(out); }

  /** W złotej sali kostur zamienia się w Ostrze odbicia: kostur chowa się w dłoń, ostrze wyrasta z rękojeści i błyska wodą. */
  weapon(dt) {
    const T = this.G.world?.tafla, B = this.G.boss, want = B?.twoWorlds && B.phase >= 3 ? (this.G.melee?.close3 ? 1 : 0) : T?.on && T.here === 'gold' ? 1 : 0, was = this.blade; // w fazie III ostrze tylko blisko Króla
    this.blade = want ? Math.min(1, was + dt * 2.6) : Math.max(0, was - dt * 2.6);
    const k = this.blade, grow = THREE.MathUtils.smoothstep(k, .35, 1), hide = 1 - THREE.MathUtils.smoothstep(k, 0, .45);
    this.staffBody.visible = hide > .01; this.staffBody.scale.set(Math.max(.01, hide ** .5), Math.max(.01, hide), Math.max(.01, hide ** .5));
    this.miecz.visible = grow > .01; this.miecz.scale.set(Math.min(1, grow * 2.5) || .01, grow || .01, Math.min(1, grow * 2.5) || .01);
    if (dt && k > 0 && k < 1 && Math.random() < dt * 40) { const p = (k > .5 ? this.bladeTip : this.crystal).getWorldPosition(new THREE.Vector3()); this.G.fx.burst(p, { n: 2, color: [.5, 2.2, 2.5], speed: 2, size: .18, life: .35 }); }
    if (dt && was < 1 && this.blade >= 1) { this.G.fx.burst(this.bladeTip.getWorldPosition(new THREE.Vector3()), { n: 26, color: [1.2, 2.6, 2.8], speed: 5, size: .25, life: .45 }); play('ready'); }
  }
  cast(t = .25) { this.castT = t; }
  /** Gest zaklęcia albo strzału (nazwa z gesty.js). */
  gesture(name) { this.gest = { name, t: 0 }; }

  /** Zwraca false (nietykalny), true (trafiony) albo "parry" (odbite). poise = ile równowagi traci boss po odbiciu. */
  hurt(dmg, from, poise = 6) {
    if (this.hp <= 0 || this.after()) return false;
    if (this.parryT > 0) {
      this.parryT = 0; this.parryCd = .1; this.riposteT = 1; // w złotej sali otwiera kontrę (wrecz.js)
      this.iframes = Math.max(this.iframes, .45);
      this.G.parried(poise, from);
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

  /** Król już nie żyje: to, co zdążył rzucić, dolatuje, ale nie rani i nie da się odbić. */
  after() { const b = this.G.boss; return !!b.twoWorlds && b.hp <= 0; }
  /** Obrażenia z podłoża: bez odrzutu i bez nietykalności. */
  burn(n) {
    if (this.hp <= 0 || this.iframes > 0 || this.after()) return;
    const was = this.hp; this.hp = Math.max(this.immortal ? 1 : 0, this.hp - n); this.G.score.burn(was - this.hp);
    this.G.hud.hurt(); play(this.G.boss.twoWorlds ? 'splash' : 'ignite'); // zapadnięta tafla Króla to woda, wszędzie indziej parzy ogień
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
      if (input.pressed("Space")) { this.held.pulls++; this.squash = .6; fx.shake(.12); play("crack"); }
      pos.copy(this.held.hand.pos); pos.y = Math.max(0, pos.y - 1.9);
      vel.set(0, 0, 0); this.iframes = .2; this.dashT = this.hurtT = 0; this.grounded = false;
      this.center.set(pos.x, pos.y + 1, pos.z);
      this.animate(dt);
      return;
    }

    if (this.dive) { this.diving(dt); return; }
    this.parryT = Math.max(0, this.parryT - dt); this.riposteT = Math.max(0, (this.riposteT || 0) - dt);
    this.parryCd = Math.max(0, this.parryCd - dt);
    const want = this.want;
    for (const k in want) want[k] = Math.max(0, want[k] - dt);
    if (input.pressed('Space')) want.jump = BUFFER;
    const thrust = this.G.melee?.cur?.dash, flying = !!thrust && !thrust.done && this.grounded; // przelot Przebicia przy ziemi: Spacja czeka i skacze zaraz po lądowaniu
    if (flying && want.jump) want.jump = BUFFER;
    if (want.jump && !this.grounded && this.coyote <= 0 && this.plunge()) { this.diving(dt); return; }
    if (input.pressed('ShiftLeft', 'ShiftRight')) want.dash = BUFFER;
    if (input.pressed('Mouse2', 'KeyF')) want.parry = BUFFER;
    if (want.parry && this.parryCd === 0) {
      want.parry = 0;
      this.parryT = PARRY_TIME; this.parryCd = PARRY_CD;
      this.mPose = null; this.gesture(this.blade > .5 ? 'gardaO' : 'garda'); this.ward = raiseWard(this.G, this, PARRY_TIME); // garda i tarcza z run (odbicie.js)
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
      const cap = SPEED * (this.mSlow ?? 1); // w ciosie kosturem mag prawie stoi, idzie go doskok
      vel.x += (mx * cap - vel.x) * k; vel.z += (mz * cap - vel.z) * k;
      vel.y -= GRAVITY * dt;
    }
    this.coyote = this.grounded ? .12 : this.coyote - dt;
    if (want.jump && this.coyote > 0 && !flying) {
      want.jump = 0; this.leap = true; // leap: mag skoczył sam, a nie uniósł go cios (wir w tafli łapie tylko skok)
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
    if (this.grounded) { pos.y = 0; vel.y = Math.max(vel.y, 0); this.leap = false; }
    if (boss.hp > 0 && !warped && (boss.lift ?? 0) < 3) { // nad głową (w skoku) Król nie odpycha
      const dx = pos.x - boss.pos.x, dz = pos.z - boss.pos.z, d = Math.hypot(dx, dz), R = boss.body;
      if (d < R && !(boss.passUntil > this.G.time)) { const q = d || 1; /* w przelocie Król przechodzi przez gracza (krol.pass) */ pos.x = boss.pos.x + (d ? dx / q : 1) * R; pos.z = boss.pos.z + dz / q * R; }
      for (const s of boss.solids ?? []) { const x = pos.x - s.x, z = pos.z - s.z, e = Math.hypot(x, z); if (e < s.r && pos.y < s.h) { pos.x = s.x + (e ? x / e : 1) * s.r; pos.z = s.z + (e ? z / e : 0) * s.r; } } // przeszkody, które stawia boss
    }
    const r = Math.hypot(pos.x, pos.z), lim = ARENA_R - .6;
    if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; }
    this.center.set(pos.x, pos.y + 1, pos.z);
    this.animate(dt);
  }

  /**
   * Przerywa to, co mag właśnie robi (zryw, nurek, odbicie, chwyt, cios ostrza), żeby coś większego mogło zacząć się od czystego stanu.
   * full: wszystko znika bez śladu (super atak), inaczej mag dokańcza drogę przez szczelinę już w nowym ruchu (nurek).
   */
  stop(full = false) {
    const T = this.G.world?.tafla, D = this.dive;
    if (full && this.warpT < DASH_TIME) this.pos.copy(this.warpTo);
    this.dashT = this.parryT = this.riposteT = 0; this.held = null; this.want = { jump: 0, dash: 0, parry: 0 };
    if (D) {
      if (D.gate && T?.holes.includes(D.gate)) D.gate.dur = Math.min(D.gate.dur, D.gate.t); // otwór w tafli zamyka się od razu, a nie po swoim czasie
      this.dive = null; this.G.camFlip = 0; this.mesh.rotation.set(0, this.face, 0, 'YXZ');
    }
    if (full) { this.warpT = 9; this.body.visible = true; this.body.scale.setScalar(1); this.G.melee?.stop(); } else this.G.melee?.cancel();
  }

  /**
   * Skok w taflę (wir Zatopionego Króla): mag przewraca się głową w dół i wpada w posadzkę. Gdy przejdzie przez nią środkiem ciała,
   * jest już po drugiej stronie: wychodzi z posadzki głową do nieba, prostuje się i ląduje. Zamianę światów robi onCross.
   */
  /** W fazie II Zatopionego Króla: Spacja w powietrzu to nurkowanie w taflę tam, gdzie mag jest (wir to tylko jedna z dróg). */
  plunge() {
    const T = this.G.world?.tafla, B = this.G.boss;
    if (!T?.on || !B?.twoWorlds || B.phase !== 2 || B.hp <= 0 || B.last === 'transition' || this.hp <= 0) return false;
    this.stop();
    // zamach: krótkie zawiśnięcie z rękami w górze, potem nurek głową w dół; pod magiem otwiera się tafla
    this.vel.set(this.vel.x * .3, Math.max(this.vel.y, 0) * .3 + 3.5, this.vel.z * .3); play('whoosh'); this.G.fx.ring(this.pos.clone().setY(.05), [1.4, 1.1, .6], 2.6, .4);
    const hole = T.pierce(this.pos.x, this.pos.z, 2.6, 1.5);
    this.dive = { t: 0, flip: 0, wind: .17, crossed: false, hole, gate: T.holes[hole], onCross: () => { B.crossFx?.(this.pos.clone().setY(0), .4); B.cross(); } }; return true;
  }
  diving(dt) {
    const D = this.dive, { pos, vel } = this, T = this.G.world?.tafla; D.t += dt; this.iframes = Math.max(this.iframes, .3); this.dashT = 0; this.grounded = false;
    if (D.wind && D.t < D.wind) { // zawiśnięcie: ciało prostuje się, ręce idą nad głowę, lekki odchył do tyłu przed nurkiem
      vel.y *= Math.exp(-9 * dt); vel.x *= Math.exp(-6 * dt); vel.z *= Math.exp(-6 * dt); pos.addScaledVector(vel, dt); D.flip = -.35 * Math.sin(Math.PI * .5 * D.t / D.wind);
    } else {
      if (D.wind && !D.go) { D.go = true; vel.y = -24; play('dash'); this.G.fx.burst(this.center, { n: 20, color: [2.2, 1.8, .8], speed: 6, life: .4 }); }
      vel.y -= GRAVITY * dt; vel.x *= Math.exp(-2.5 * dt); vel.z *= Math.exp(-2.5 * dt); pos.addScaledVector(vel, dt);
      if (!D.crossed) this.G.fx.burst(this.center, { n: 2 * perFrame(.8, dt), color: [2.2, 1.8, .8], speed: 1, size: .25, life: .35 }); // złota smuga za nurkującym
    }
    if (!D.wind && this.warpT < DASH_TIME) this.warpT = DASH_TIME; // wir złapał maga w środku zrywu: zostaje w wirze
    this.warpT += dt; if (this.warpT < DASH_TIME) { const k = this.warpT / DASH_TIME, q = k * k * (3 - 2 * k); pos.x = lerp(this.warpFrom.x, this.warpTo.x, q); pos.z = lerp(this.warpFrom.z, this.warpTo.z, q); } // nurek ze zrywu: najpierw kończy drogę przez szczelinę
    if (!D.crossed) {
      D.flip = D.wind ? (D.go ? Math.min(Math.PI, D.flip + dt * 11) : D.flip) : Math.min(Math.PI, D.flip + dt * (D.spin ?? 6.5)); if (D.hole != null) T?.aim(D.hole, pos.x, pos.z);
      if (pos.y + 1 < 0) { D.crossed = true; pos.y = -2 - pos.y; vel.y = Math.min(-vel.y, 16); D.flip = Math.PI - D.flip; this.G.camFlip = 1; this.G.hitstop(.12); D.onCross?.(); }
    } else {
      D.flip = Math.max(0, D.flip - dt * 3.5);
      if (vel.y < 0 && pos.y <= 0) { pos.y = 0; vel.y = 0; this.grounded = true; this.squash = .8; this.dive = null; D.flip = 0; }
    }
    this.center.set(pos.x, pos.y + 1, pos.z); this.animate(dt);
    // obrót wokół środka ciała, nie stóp
    const f = D.flip, sf = Math.sin(f); this.mesh.rotation.set(-f, this.face, 0, 'YXZ'); this.mesh.position.set(pos.x + sf * Math.sin(this.face), pos.y + 1 - Math.cos(f), pos.z + sf * Math.cos(this.face));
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
    const yaw = this.mFace ?? G.yaw; // w walce wręcz mag patrzy na Króla, nie tam, gdzie kamera
    let face = yaw, legs = 0;
    if (moving && fight) {
      const rel = wrap(heading - yaw);
      this.back = Math.abs(rel) > (this.back ? 1.5 : 1.9); // do tyłu: nogi cofają się zamiast skręcać o 180 stopni
      legs = this.back ? wrap(rel + Math.PI) : rel;
      face += legs * .45; legs *= .55;
    } else { this.back = false; if (moving) face = heading; }
    const turn = wrap(face - this.face), old = this.face; this.springs.face ||= { x: old, v: 0 };
    this.face = this.swivel('face', face, dash ? 45 : ult ? 34 : this.mPose ? 30 : fight ? 26 : moving ? 21 : 9, .9, dt); const step = wrap(this.face - old); this.mesh.rotation.y = this.face;
    const look = wrap(G.yaw - this.face), swing = Math.sin(this.walk);
    const hipY = this.spring('hipY', clamp(legs, -.95, .95), 20, .9, dt);
    // gest zaklęcia albo ładowanie strzału (gesty.js); walka wręcz ma pierwszeństwo
    let gp = null;
    if (this.gest) { this.gest.t += dt; gp = gestPose(this.gest); if (!gp) this.gest = null; }
    if (wind > 0 && !gp) { const c = G.spells.charge, k = THREE.MathUtils.smoothstep(c / .55, 0, 1), sh = c > .55 ? Math.sin(t * 60) * .03 : 0; gp = { ...gestMix(CHARGE0, CHARGE1, k), w: Math.min(1, c / .06), k: 26 }; gp.r = [gp.r[0] + sh, gp.r[1], gp.r[2], gp.r[3] + sh, gp.r[4]]; } // naciąga strzał coraz mocniej, przy pełnym kostur drży
    const mp = !act && !pose && !this.dive ? this.mPose ?? gp : null; // cios ostrzem (wrecz.js) albo gest
    const mw = mp ? mp.w ?? 1 : 0, twist = (fight ? clamp(look, -.8, .8) : moving ? 0 : -.1) - wind * .4 + this.thrust * .5 + (act || pose)?.twist * 1 || 0; // mw: ile pozy ciosu (po ciosie gaśnie do zwykłej postawy)
    const torsoY = this.spring('torsoY', mp ? lerp(twist, mp === gp ? twist + mp.tw : mp.tw, mw) : twist, mp ? lerp(24, mp.k * .75, mw) : 24, mp ? lerp(.7, .62, mw) : .7, dt);
    const sway = swing * .055 * run + Math.sin(t * .85) * .022 * (1 - run); // ciężar przechodzi z nogi na nogę, w miejscu też
    this.hips.rotation.y = hipY - swing * .13 * run + (mp ? mp.tw * .25 * mw : 0); this.hips.rotation.z = sway; // w cięciu biodra idą trochę za tułowiem: ciężar przechodzi w cios

    // --- krok: długość kroku zależy od prędkości, więc stopy nie ślizgają się po ziemi
    const shuffle = ground && !moving && !ult && !this.mPose ? Math.min(.3, Math.abs(step / (dt || 1)) * .08) : 0, amp = Math.max(run, shuffle, ground && !ult && !dash ? Math.min(1, speed / SPEED) : 0); /* krok od razu za prędkością, inaczej stopa na starcie jedzie razem z ciałem */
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
      if (this.dive && !act) { [th, kn] = this.dive.crossed && this.dive.flip < 1.2 ? (phase ? [.5, .9] : [.2, .5]) : [.04, .05]; ft = .35; } // w nurku nogi razem i proste, przy wyjściu podkurczone do lądowania
      else if (act) { [th, kn] = phase ? act.R : act.L; ft = 0; }
      else if (pose) { // w locie nogi ciągną się za ciałem i lekko pracują, w obrocie podkurczone i nigdy równo
        const lazy = Math.sin(t * 2.6 + phase * .8) * .14, drag = clamp(v.length() / 14, 0, 1);
        [th, kn] = spin ? [up[0] * .55 + .55, 1.35 + up[1] * .25] : [up[0] * .38 - drag * .35 + lazy, .35 + up[1] * .4 + drag * .25 - lazy];
      }
      else if (dash) [th, kn] = lunge;
      else if (!ground && !ult) { [th, kn] = arc(push, up, down); if (this.held) th += Math.sin(t * 17 + phase) * .5; if (air < -.3 && !this.held) ft = .1; }
      else {
        const g = gait(phase), w = Math.min(1, amp * 1.25); th = lerp(idle[0], g[0], w); kn = lerp(idle[1], g[1], w); ft = g[2] * w;
        th += this.crouch * .75; kn += this.crouch * 1.5;
        if (this.skid > 0) { const s = Math.min(1, this.skid * 1.6, (1 - this.skid) * 4); th = lerp(th, slide[0], s); kn = lerp(kn, slide[1], s); ft = lerp(ft, slide[2], s); }
      }
      if (mp && ground && !ult && !dash) { // cios ostrzem: postawa nóg z pozy; w biegu nogi dalej biegną, a przy zmianie postawy stopa unosi się jak w kroku
        const s = mw * (1 - clamp((run - .2) / .5, 0, 1) * .85), [a, b] = mp.g[phase ? 1 : 0], lift = Math.min(.55, Math.abs(a - o.th) * 1.3);
        th = lerp(th, a + this.crouch * .6, s); kn = lerp(kn, b + lift + this.crouch * 1.2, s); ft = lerp(ft ?? 0, 0, s);
      }
      const k = ease(this.skid > 0 ? 34 : amp > .3 && !mp ? 70 : mp ? 26 : pose ? 12 : act ? 26 : 20);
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
    this.lift = (this.lift || 0) + (bob - (this.lift || 0)) * ease(!this.grounded && !dash ? 14 : run > .5 ? 60 : 30); /* po oderwaniu biodra prostują się w locie, a nie w jednej klatce */ this.L.fix = this.R.fix = 0; this.flex();

    // --- tułów pochyla się w stronę ruchu i przy hamowaniu leci jeszcze chwilę dalej
    const b = this.body, sn = Math.sin(this.face), cs = Math.cos(this.face);
    const ahead = ult || still ? 0 : clamp(-(v.x * sn + v.z * cs) / SPEED, -1.6, 1.6), right = ult || still ? 0 : clamp((v.x * cs - v.z * sn) / SPEED, -1.6, 1.6);
    const A0 = this.was ||= { f: 0, r: 0 }, push = dt ? clamp((ahead - A0.f) / dt / 12, -1, 1) : 0, slip = dt ? clamp((right - A0.r) / dt / 12, -1, 1) : 0; // ruszanie i hamowanie
    A0.f = ahead; A0.r = right;
    const pain = this.hurtT > 0 ? .5 * this.hurtT / .4 : 0;
    const bend = this.spring('bend', act ? act.bend : (dash ? -.5 : -ahead * .2 - push * .42) - this.crouch * .35 + pain - this.thrust * .12 + wind * .07 + (mp ? mp.bend * mw : 0) + (ground ? Math.sin(t * 1.9) * .012 : -v.y * .008), act ? 26 : mp ? lerp(15, 22, mw) : 15, .55, dt);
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
    const bl = this.blade || 0; // Ostrze odbicia: spoczynek z ostrzem nisko przed sobą, w biegu ostrze ciągnie się za magiem
    if (bl) r = lerpAll(r, [.42 + breathe, .08, 1.15, -1.1, -.1], bl); // straż środkowa: dłonie przed pasem, łokcie ugięte, ostrze skośnie w górę ku przeciwnikowi
    if (run > .2) { l = lerpAll(l, [-swing * .6 + .22, -.2, 1.15], run); r = lerpAll(r, bl > .5 ? (fight ? [.42 + swing * .14, .26, .9, -1.9, -.25] : [swing * .3, .32, .62, 2.45, .12]) : fight ? [.35 + swing * .14, .24, .85, -.5, 0] : [swing * .35, .28, .7, -.85, 0], run); k = 22; }
    if (!ground && !ult) { l = arc([.9, -.45, .5], [.35, -.9, .9], [.15, -1.4, .35]); r = arc([.95, .25, .7, -.7, 0], [.5, .55, 1, -.4, 0], [.25, .85, .6, -.1, 0]); k = 11; } // ręce zostają w górze, kiedy ciało już opada
    if (this.held) { l[0] += Math.sin(t * 21) * .5; r[0] += Math.sin(t * 19) * .4; }
    if (dash) { l = [-.9, -.4, .5]; r = [-.55, .35, .6, -1.25, 0]; k = 30; }
    if (wind) { l = lerpAll(l, [.95, -.12, .35], wind); r = lerpAll(r, [.15, .42, 1.75, .1, 0], wind); k = 20; }
    else if (this.castT > 0 && !ult && this.thrust <= 0) { l = [1.2, -.55, .4]; r = [2.2, .18, .35, -.15, 0]; k = 24; }
    if (this.thrust > 0) { l = [-.45, -.45, .7]; r = [1.4, .05, .12, -1.05, 0]; k = this.thrust > .5 ? 40 : 14; }
    if (mp && !dash) { l = lerpAll(l, mp.l, mw); r = lerpAll(r, mp.r, mw); k = lerp(k, mp.k, mw); }
    if (pose) { l = [.35, -.85, .7]; r = [pose.arm - .2, .2, .2, pose.arm - .95, 0]; k = 30; }
    if (this.dive && !act) { const up = !this.dive.crossed || this.dive.flip > 1.2; l = up ? [3.0, -.12, .12] : [1.6, -1.25, .3]; r = up ? [3.0, .12, .12, .05, 0] : [1.6, 1.25, .3, -.6, 0]; k = 32; } // nurek: ręce z bronią nad głową; po wyjściu z tafli ramiona rozłożone
    if (act) { l = act.l; r = act.r; k = act.k; }
    // ręce mają rozpęd: ruszają miękko, lekko przelatują cel i wracają, a łokieć i kostur dochodzą po barku
    const A = this.armL.rotation, B = this.armR.rotation, C = this.foreL.rotation, D = this.foreR.rotation, S = this.staff.rotation, K = k * 1.35;
    A.y = 0; A.x = this.spring('aLx', l[0], K, .72, dt); A.z = this.spring('aLz', l[1], K, .72, dt); C.x = Math.max(.05, this.spring('eL', l[2], K * .85, .62, dt));
    B.x = this.spring('aRx', r[0], K, .72, dt); B.z = this.spring('aRz', r[1], K, .72, dt); D.x = Math.max(.05, this.spring('eR', r[2], K * .85, .62, dt));
    D.z = this.spring('fold', act?.fold ?? 0, K * .7, .8, dt); // przedramię w poprzek piersi: dłoń na sercu
    S.x = this.spring('kX', r[3], K * .9, .66, dt) - B.x - D.x; S.z = this.spring('kZ', r[4], K * .9, .66, dt);
    // Ostrze odbicia ma rękojeść na dwie dłonie: lewa łapie ją pod prawą, kiedy tylko sięga (w szerokich cięciach i wirze puszcza)
    const gw = (this.blade || 0) > .5 && !this.dive && !act && !pose && !this.held && !dash ? (mp ? lerp(1 - run * .8, mp.grip ?? 1, mw) : 1 - run * .8) : 0;
    if (gw > .01) this.twoHands(); else { if ((this.gripW ?? 0) < .01) this.ikQ = null; this.gripReach = 1; } // zasięg liczony co klatkę, więc ręka zawsze wraca na rękojeść, gdy tylko sięga
    this.gripW = (this.gripW ?? 0) + (gw * (this.gripReach ?? 1) - (this.gripW ?? 0)) * ease(16);
    if (this.gripW > .01) this.applyGrip(this.gripW);

    this.crystal.rotation.y += dt * (3 + wind * 9); this.weapon(dt); this.staffFloor();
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

  /** Lewa dłoń na rękojeści: bark (dwie osie) i łokieć dobrane tak, żeby dłoń trafiła w rękojeść pod prawą; w wadze w miesza się z ruchem ręki. */
  twoHands() {
    const L = this.armL.rotation, E = this.foreL.rotation, fk = [L.x, L.z, E.x, L.y], palm = new THREE.Vector3(.035, -.31, -.1);
    this.mesh.updateMatrixWorld(true); const T = this.miecz.localToWorld(new THREE.Vector3(0, -.15, 0));
    const err = (q) => { L.x = q[0]; L.z = q[1]; E.x = q[2]; L.y = q[3]; this.armL.updateMatrixWorld(true); return this.foreL.localToWorld(palm.clone()).sub(T); };
    const solve = (q) => { // tłumione najmniejsze kwadraty: bark w trzech osiach i łokieć
      const A = new THREE.Matrix4(), g = new THREE.Vector4();
      for (let it = 0; it < 8; it++) {
        const e0 = err(q); if (e0.lengthSq() < 1e-5) break;
        const c = [0, 1, 2, 3].map((j) => { const q2 = [...q]; q2[j] += .01; return err(q2).sub(e0).divideScalar(.01); });
        const m = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m.push(c[i].dot(c[j]) + (i === j ? (j === 3 ? .08 : .02) : 0));
        A.set(...m).invert(); g.set(c[0].dot(e0), c[1].dot(e0), c[2].dot(e0), c[3].dot(e0)).applyMatrix4(A);
        q = [q[0] - g.x, q[1] - g.y, THREE.MathUtils.clamp(q[2] - g.z, .05, 2.6), THREE.MathUtils.clamp(q[3] - g.w, -1.4, 1.4)];
      }
      return [q, err(q).length()];
    };
    let [q, miss] = solve(this.ikQ ? [...this.ikQ] : [...fk]);
    if (miss > .05) { const [q2, m2] = solve([1.1, -.55, 1.0, .6]); if (m2 < miss) [q, miss] = [q2, m2]; } // drugi start: ręka przed piersią
    this.gripReach = 1 - THREE.MathUtils.smoothstep(miss, .05, .14); this.ikQ = q; // nie sięga: puszcza rękojeść
    L.x = fk[0]; L.z = fk[1]; E.x = fk[2]; L.y = fk[3];
  }
  /** Końce drzewca kostura nie wchodzą w posadzkę: kostur obraca się w dłoni dokładnie tyle, ile trzeba. */
  staffFloor() {
    if (!this.staff.visible || (this.blade || 0) > .5 || this.dive) return;
    const S = this.staff, ends = this.staffEnds ||= (() => {
      const bb = new THREE.Box3(); this.mesh.updateMatrixWorld(true); const inv = S.matrixWorld.clone().invert();
      this.staffBody.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
      const c = bb.getCenter(new THREE.Vector3()), z = bb.getSize(new THREE.Vector3()), ax = z.x > z.y && z.x > z.z ? 'x' : z.y > z.z ? 'y' : 'z', a = c.clone(), b = c.clone(); a[ax] = bb.min[ax]; b[ax] = bb.max[ax]; return [a, b];
    })();
    const floor = this.mesh.position.y - this.pos.y + .03, v = new THREE.Vector3(), low = () => { S.updateMatrixWorld(true); return Math.min(S.localToWorld(v.copy(ends[0])).y, S.localToWorld(v.copy(ends[1])).y); };
    this.mesh.updateMatrixWorld(true); let y = low(); const x0 = S.rotation.x;
    for (let i = 0; i < 4 && y < floor; i++) {
      const x = S.rotation.x; S.rotation.x = x + .05; const up = low(); S.rotation.x = x - .05; const g = (up - low()) / .1;
      S.rotation.x = THREE.MathUtils.clamp(x + (Math.abs(g) > .05 ? (floor - y) / g : 0), x0 - .6, x0 + .6); y = low();
    }
  }
  /** Miesza ruch lewej ręki z chwytem rękojeści (w: 0 wolna ręka, 1 dłoń na rękojeści). */
  applyGrip(w) {
    const L = this.armL.rotation, E = this.foreL.rotation, q = this.ikQ; if (!q) return;
    L.x = lerp(L.x, q[0], w); L.z = lerp(L.z, q[1], w); E.x = lerp(E.x, q[2], w); L.y = lerp(0, q[3], w); this.armL.updateMatrixWorld(true);
  }

  /** Kąty biodra i kolana, przy których kostka jest f przed biodrem i d pod nim. */
  reachFor(f, d) {
    const r = clamp(Math.hypot(f, d), .2, THIGH + SHIN - .004), bend = Math.acos(clamp((r * r - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1)), th = Math.atan2(f, d) + Math.atan2(SHIN * Math.sin(bend), THIGH + SHIN * Math.cos(bend));
    return [th - KNEE, Math.max(0, bend - KNEE - HEEL)];
  }
  /** Najniższy punkt stopy (0 lewa, 1 prawa) nad ziemią, liczony z prawdziwej siatki buta. */
  sole(i) {
    let low = 9; for (const { o, p } of this.feet[i]) { const e = o.matrixWorld.elements, a = p.array; for (let k = 0; k < a.length; k += 3) low = Math.min(low, e[1] * a[k] + e[5] * a[k + 1] + e[9] * a[k + 2] + e[13]); } return low;
  }
  /** Stawia pokazywane stopy na posadzce, już po ułożeniu ciała: biodra idą za wyższą stopą, a noga, która dalej wchodzi w ziemię, ugina się w kolanie. down: jak bardzo opuścić też stopę, która wisi (klęk). Pochylenie buta zostaje. */
  plant(down = 0) {
    this.mesh.updateWorldMatrix(true, true); const m = [this.sole(0), this.sole(1)], up = Math.max(0, -Math.max(...m)) - Math.max(0, Math.min(...m));
    this.body.position.y += up; this.body.updateWorldMatrix(true, true);
    for (const i of [0, 1]) { const high = this.sole(i), aim = Math.max(0, high) * (1 - down); if (Math.abs(high - aim) > .001) for (let n = 0; n < 5; n++) {
      const deep = aim - this.sole(i); if (Math.abs(deep) < .001) break; const boot = i ? this.bootR : this.bootL, shin = i ? this.shinR : this.shinL, o = i ? this.R : this.L, th = boot.rotation.x, s = th + shin.rotation.x;
      const [a, b] = this.reachFor(THIGH * Math.sin(th + KNEE) + SHIN * Math.sin(s - HEEL), THIGH * Math.cos(th + KNEE) + SHIN * Math.cos(s - HEEL) - deep); boot.rotation.x = a; shin.rotation.x = -b; o.fix = (o.fix || 0) + s - (a - b); this.flex(); boot.updateWorldMatrix(false, true);
    } }
  }
  /** Zgina stopy w kostkach: dotykają ziemi całą podeszwą i odbijają się od niej palcami. */
  flex() {
    for (const [i, a] of [this.L, this.R].map((o) => (o.ft || 0) + (o.fix || 0)).entries()) for (const { p, n, w, p0, n0 } of this.feet[i]) {
      for (let k = 0; k < w.length; k++) { if (!w[k]) continue; const o = k * 3, q = a * w[k], s = Math.sin(q), c = Math.cos(q), y = p0[o + 1] + .41, z = p0[o + 2] - .045; p.array[o + 1] = y * c - z * s - .41; p.array[o + 2] = y * s + z * c + .045; n.array[o + 1] = n0[o + 1] * c - n0[o + 2] * s; n.array[o + 2] = n0[o + 1] * s + n0[o + 2] * c; }
      p.needsUpdate = n.needsUpdate = true;
    }
  }
}
