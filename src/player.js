import * as THREE from 'three';
import { shared } from './fx.js?v=cb0275b6';
import { toon } from './toon.js?v=cb0275b6';
import { ARENA_R } from './world.js?v=cb0275b6';
import { play } from './audio.js?v=cb0275b6';
import { gestPose, mix as gestMix, CHARGE0, CHARGE1 } from './gesty.js?v=cb0275b6';
import { raiseWard } from './odbicie.js?v=cb0275b6';
import { openRift } from './rift.js?v=cb0275b6';
import { Sciety, flames } from './sciety.js?v=cb0275b6';
import { Fabric } from './tkanina.js?v=cb0275b6';
import { Ruch } from './mag_ruch.js?v=cb0275b6';
import { perFrame } from './iskry.js?v=cb0275b6';

const SPEED = 9.5, JUMP = 11.5, GRAVITY = 28;
const DASH_SPEED = 34, DASH_TIME = .2, DASH_CD = 1.1;
const DASH_LEN = DASH_SPEED * DASH_TIME;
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
const IDLE = [-.05, -.30, .17, -.29]; // spoczynek: pochylenie kostura w przód i w bok, miejsce grotu obok maga (w prawo, w przód)
const LOW = [2.50 - Math.PI * 2, -.56]; // ostrze w spoczynku: pochylenie i wychylenie na bok
const STANCE = .27, PACE = 1.6; // jaka część kroku to podparcie i jak szybko idzie krok na metr drogi
/** Gesty zaklęć: mag obraca się przy nich dookoła. */
const ZAKLECIA = new Set(['chain', 'hole', 'meteor', 'cut', 'spears', 'shade', 'pact']);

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
    const body = this.body = group(g, 0, 1, 0), low = this.low = group(body, 0, -1, 0);
    this.hips = group(low); this.torso = group(low, 0, WAIST, 0);
    const chest = this.chest = group(this.torso, 0, -WAIST, 0);
    g.scale.setScalar(1.18); // smukły, więc trochę wyższy, żeby był czytelny z daleka
    this.head = group(chest, 0, 1.45, .02); // głowy tu nie ma: to tylko kark, z którego bucha ogień
    this.tails = group(this.hips, 0, 1.1, 0);
    this.armL = group(chest, -.172, 1.405, 0); this.armR = group(chest, .172, 1.405, 0);
    this.foreL = group(this.armL, -.035, -.27, .035); this.foreR = group(this.armR, .035, -.27, .035);
    this.bootL = group(this.hips, -.068, .93, 0); this.bootR = group(this.hips, .068, .93, 0);
    this.shinL = group(this.bootL, -.017, -.43, -.025); this.shinR = group(this.bootR, .017, -.43, -.025);
    this.staff = group(this.foreR, -.035, -.33, -.12);
    // kostur i Ostrze odbicia mają ten sam chwyt: w złotej sali kostur chowa się w dłoń, a z rękojeści wyrasta ostrze
    this.staffBody = group(this.staff); this.miecz = group(this.staff); this.bladeTip = group(this.miecz, .1, 1.5, 0);
    this.crystal = group(this.staffBody, 0, 1.16, 0); // crystal: kamień w kosturze, z niego wychodzą strzały
    this.look = new Sciety(this, this.G.models.mag);
    this.feet = ['L', 'R'].map((k) => this['shin' + k].children.filter((o) => o.isMesh).map((o) => { // stopa zgina się w kostce
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, w = new Float32Array(p.count); let any = false; for (let i = 0; i < p.count; i++) { w[i] = 1 - THREE.MathUtils.smoothstep(p.getY(i), -.44, -.35); any ||= w[i] > 0; } return any && { o, p, n, w, p0: p.array.slice(), n0: n.array.slice() };
    }).filter(Boolean));
    this.glow = new THREE.PointLight(0x9a8cff, 7, 9, 1.8);
    this.glow.position.set(.6, 1.6, -.6);
    g.add(body, this.glow); this.fabric = new Fabric(this, [this.look.lite.tails]);
    this.G.scene.add(g); if (this.G.models.ruch) this.ruch = new Ruch(this, this.G.models.ruch);
  }

  reset() {
    this.hp = this.maxHp; this.pose = this.act = null; this.broken = this.gold = 0; this.lit = 7;
    this.pos.set(0, 0, 20); this.vel.set(0, 0, 0);
    this.center.set(0, 1, 20);
    this.grounded = true; this.coyote = 0; this.leap = false;
    this.parryT = this.parryCd = 0;
    this.warpT = 9; this.body.visible = true; this.body.scale.setScalar(1); this.G.world.setLens(null, 0, 0, 1);
    this.dashT = this.dashCd = this.iframes = this.castT = this.hurtT = this.walk = 0;
    this.squash = this.crouch = this.run = this.thrust = this.engaged = this.face = 0; this.back = false; this.foot = 0;
    this.springs = {}; this.was = this.wasVy = this.soft = this.ikR = this.lastMp = this.gest = null; this.fresh = true; this.leanW = this.hopT = this.spin = this.palm = 0; this.shownHp = 1; this.look.reset(); this.skid = this.ankL = this.ankR = 0; this.fabric.reset(); this.want = { jump: 0, dash: 0, parry: 0 };
    this.L = { th: .2, kn: .3 }; this.R = { th: -.15, kn: .2 };
    this.mesh.visible = true; this.mesh.rotation.set(0, 0, 0, 'YXZ'); this.dive = null; this.blade = 0; this.slide = 0;
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 1, 0);
    this.mesh.position.copy(this.pos); this.ruch?.reset();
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
    if (dt && was < 1 && this.blade >= 1) { this.G.fx.burst(this.bladeTip.getWorldPosition(new THREE.Vector3()), { n: 26, color: [1.2, 2.6, 2.8], speed: 5, size: .25, life: .45 }); play('gotowe'); }
  }
  cast(t = .25) { this.castT = t; }
  /** Gest zaklęcia albo strzału (nazwa z gesty.js). Zaczyna się z pozy, w której mag właśnie jest. */
  gesture(name) { this.gest = { name, t: 0, from: this.lastMp }; if (ZAKLECIA.has(name)) this.spin = (this.spin || 0) - Math.PI * 2; this.ruch?.czar?.start(name); }
  /** Ruch, którego stary system nie ma: wyrwanie włóczni, wspólne cięcie z bliźniakiem, połączenie zaklęć (wait: poczeka, aż mag skończy). */
  show(name, wait = false) { const c = this.ruch?.czar; if (wait) c?.accent(name); else c?.start(name); }

  /** Zwraca false (nietykalny), true (trafiony) albo "parry" (odbite). poise = ile równowagi traci boss po odbiciu. */
  hurt(dmg, from, poise = 6) {
    if (this.hp <= 0 || this.after()) return false;
    if (this.G.spells?.odpowiedz(dmg)) return "parry"; // Ostatnie słowo (wyroki.js)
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
      this.vel.x = dx / d * 14; this.vel.z = dz / d * 14; if (this.ruch?.chod) this.ruch.chod.push = Math.atan2(-dx, -dz);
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
    const still = !!this.G.spells?.stoi; if (still) mx = mz = 0; // Ostatnie słowo: ani kroku
    const ml = Math.hypot(mx, mz); this.wish = ml > 0; // gracz trzyma kierunek (dla animacji: hamowanie zaczyna się od puszczenia klawisza)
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
    if (want.jump && !this.grounded && this.coyote <= 0 && !still && this.plunge()) { this.diving(dt); return; }
    if (input.pressed('ShiftLeft', 'ShiftRight')) want.dash = BUFFER;
    if (input.pressed('Mouse2', 'KeyF')) want.parry = BUFFER;
    if (want.parry && this.parryCd === 0 && !still) {
      want.parry = 0;
      this.parryT = PARRY_TIME; this.parryCd = PARRY_CD;
      this.mPose = null; this.gesture(this.blade > .5 ? 'gardaO' : 'garda'); this.ward = raiseWard(this.G, this, PARRY_TIME); // garda i tarcza z run (odbicie.js)
    }

    if (want.dash && this.dashCd === 0 && !still) {
      want.dash = 0;
      if (ml) this.dashDir.set(mx, 0, mz); else this.dashDir.set(-sin, 0, -cos);
      this.dashT = DASH_TIME; this.dashCd = DASH_CD;
      this.iframes = Math.max(this.iframes, DASH_TIME + .1);
      vel.y = 0; this.warpT = 0;
      this.warpFrom = pos.clone(); this.warpTo = this.landing();
      openRift(this.G, this.warpFrom, this.warpTo, DASH_TIME);
      play('zryw');
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      vel.x = this.dashDir.x * DASH_SPEED; vel.z = this.dashDir.z * DASH_SPEED;
      if (this.dashT <= 0) { vel.x = ml ? mx * SPEED : vel.x * .3; vel.z = ml ? mz * SPEED : vel.z * .3; } // zryw przechodzi prosto w bieg
    } else {
      const k = 1 - Math.exp(-(this.hurtT > .2 ? 4 : this.grounded ? 14 : 7) * dt), fast = Math.hypot(vel.x, vel.z);
      if (this.grounded && ml && fast > 6.5 && this.skid <= 0 && (vel.x * mx + vel.z * mz) / fast < -.25) { this.skid = 1; fx.burst(pos, { n: 12, color: [.34, .4, .56], speed: 3, up: 1.6, size: .45, life: .4, spread: .5 }); } // zapiera się nogą i zawraca
      const cap = SPEED * (this.mSlow ?? 1); // w ciosie kosturem mag prawie stoi, idzie go doskok
      vel.x += (mx * cap - vel.x) * k; vel.z += (mz * cap - vel.z) * k; if (still && this.hurtT <= .2) vel.x = vel.z = 0;
      vel.y -= GRAVITY * dt;
    }
    this.coyote = this.grounded ? .12 : this.coyote - dt;
    if (want.jump && this.coyote > 0 && !flying && !still) {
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

  /** W drodze maga nie widać: na starcie i na końcu zastępuje go sylwetka z ognia (rift.js), a po wyjściu jest już cały. */
  warp() {
    const t = this.warpT, b = this.body; b.visible = t <= 0 || t >= DASH_TIME - .001; b.scale.setScalar(1);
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
    this.ruch?.before(); // nowy system animacji (mag_ruch.js) oddaje grupy w takim stanie, w jakim zostawił je ten ruch
    const byRig = this.mPose?.rig, speed = still ? 0 : Math.hypot(v.x, v.z), dash = !ult && this.dashT > 0, ground = this.grounded && !dash, heading = Math.atan2(-v.x, -v.z);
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
    const look = wrap(G.yaw - this.face), swing = Math.sin(this.walk), bl = this.blade || 0;
    const hipY = this.spring('hipY', clamp(legs, -.95, .95), 20, .9, dt);
    // gest zaklęcia albo ładowanie strzału (gesty.js); walka wręcz ma pierwszeństwo
    let gp = null;
    if (this.gest) { this.gest.t += dt; gp = gestPose(this.gest); if (!gp) this.gest = null; else if (this.gest.from) { const F = this.gest.from, q = THREE.MathUtils.smoothstep(this.gest.t, 0, .11); if (q < 1) { const w = lerp(F.w ?? 1, 1, q); gp = { ...gestMix(F, gp, q), w: Math.max(gp.w, w * (1 - q) + gp.w * q), grip: gp.grip, k: gp.k }; } } }
    if (wind > 0 && !gp) { const c = G.spells.charge, k = THREE.MathUtils.smoothstep(c / .55, 0, 1), sh = c > .55 ? Math.sin(t * 60) * .03 : 0; gp = { ...gestMix(CHARGE0, CHARGE1, k), w: Math.min(1, c / .06), k: 26 }; gp.r = [gp.r[0] + sh, gp.r[1], gp.r[2], gp.r[3] + sh, gp.r[4]]; } // naciąga strzał coraz mocniej, przy pełnym kostur drży
    const mp = !act && !pose && !this.dive ? (byRig ? null : this.mPose) ?? gp : null; // cios ostrzem (wrecz.js) albo gest
    this.lastMp = mp && (mp.w ?? 1) > .12 ? mp : null;
    const mw = mp ? mp.w ?? 1 : 0, twist = (fight ? clamp(look, -.8, .8) : moving ? clamp(turn, -1.2, 1.2) * .38 : -.1) - wind * .4 + this.thrust * .5 + (act || pose)?.twist * 1 || 0; // mw: ile pozy ciosu (po ciosie gaśnie do zwykłej postawy)
    const torsoY = this.spring('torsoY', mp ? lerp(twist, mp === gp ? twist + mp.tw : mp.tw, mw) : twist, mp ? lerp(24, mp.k * .75, mw) : 24, mp ? lerp(.7, .62, mw) : .7, dt);
    const sway = Math.sin(t * .85) * .022 * (1 - run), drop = swing * .022 * run; // w miejscu ciężar przechodzi z nogi na nogę; w biegu miednica opada tylko lekko po stronie nogi w powietrzu, bez jazdy na boki
    const calm = this.calmW = (this.calmW ?? 0) + ((bl > .5 && ground && !mp && !act && !pose && !ult && !this.dive && !this.held ? (1 - run) : 0) - (this.calmW ?? 0)) * ease(9), hipX = .034 * calm, hipZ = .055 * calm; // stanie z ostrzem: ciężar na prawej nodze, lewa luźno z przodu
    this.hips.rotation.y = hipY - swing * .16 * run - .16 * calm + (mp ? mp.tw * .25 * mw : 0); this.hips.rotation.z = sway + drop + hipZ; this.hips.position.x = .95 * Math.sin(drop + hipZ) + hipX; // w cięciu biodra idą trochę za tułowiem: ciężar przechodzi w cios

    // --- krok: długość kroku zależy od prędkości, więc stopy nie ślizgają się po ziemi
    const shuffle = ground && !moving && !ult && !this.mPose ? Math.min(.3, Math.abs(step / (dt || 1)) * .08) : 0, amp = Math.max(run, shuffle, ground && !ult && !dash ? Math.min(1, speed / SPEED) : 0); /* krok od razu za prędkością, inaczej stopa na starcie jedzie razem z ciałem */
    this.walk += (this.back ? -1 : 1) * (ground ? speed * PACE + shuffle * 30 : 0) * dt;
    const foot = Math.floor(this.walk / Math.PI + .5);
    if (foot !== this.foot) { this.foot = foot; if (run > .7 && ground && !this.ruch?.moves) G.fx.burst(this.pos, { n: 4, color: [.3, .36, .5], speed: 1.6, up: 1.2, size: .35, life: .35, spread: .3 }); }
    const air = clamp(v.y / JUMP, -1, 1), spin = pose && (Math.abs(pose.x) > .8 || Math.abs(pose.y || 0) > .1);
    this.squash = Math.max(0, this.squash - dt * 4.2); this.skid = this.grounded && !dash && !ult ? Math.max(0, this.skid - dt * 5) : 0;
    this.crouch = Math.max(-.12, this.spring('crouch', this.squash, this.squash > (this.springs.crouch?.x ?? 0) ? 34 : 15, .62, dt)); // przysiad po lądowaniu: szybko w dół, miękko w górę z lekkim odbiciem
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
        const g = gait(phase), w = Math.min(1, amp * 1.25), i = phase ? [-.10, .05] : [.36, .50]; th = lerp(lerp(idle[0], i[0], calm), g[0], w); kn = lerp(lerp(idle[1], i[1], calm), g[1], w); ft = g[2] * w;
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
    const splay = hipZ + hipX / .93; this.bootL.rotation.set(L.th, .20 * calm, -.05 * (1 - run) - splay - .03 * calm); this.bootR.rotation.set(R.th, -.10 * calm, .07 * (1 - run) - splay); // stopy zostają na miejscu, gdy biodra przechodzą nad jedną nogę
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
    const bend = this.spring('bend', act ? act.bend : (dash ? -.5 : -ahead * lerp(.2, .29, run) - push * .42) - this.crouch * .42 + pain - this.thrust * .12 + wind * .07 + (mp ? mp.bend * mw : 0) + (ground ? Math.sin(t * 1.9) * .012 : -v.y * .008), act ? 26 : mp ? lerp(15, 22, mw) : 15, .55, dt);
    const tilt = this.spring('tilt', act ? act.tilt : -right * .13 - slip * .30 - clamp(turn, -1, 1) * -.12 * run, act ? 24 : 13, .55, dt);
    this.torso.rotation.set(bend + Math.cos(this.walk * 2 - 2.0) * .022 * run + (.035 + Math.sin(t * 1.5) * .014) * calm, torsoY + swing * .31 * run - .20 * calm, tilt - sway * 1.5 - hipZ * .9 - swing * .31 * run * Math.tan(clamp(bend, -.6, .6)) * .6); // barki skręcają się przeciwnie do bioder i niosą ręce, a przy każdym lądowaniu klatka lekko siada
    // pozy z super ataku dochodzą sprężyną, więc jedna przechodzi w drugą zamiast przeskakiwać
    b.rotation.set(this.swivel('rollX', pose ? pose.x : 0, 26, .72, dt) + (pose ? 0 : bend * .2), this.swivel('rollY', act ? act.turn : pose?.y || 0, act ? 20 : 34, act ? .75 : .85, dt), this.swivel('rollZ', pose ? pose.z : 0, 20, .65, dt) + (pose ? 0 : tilt * .4));
    b.position.y = 1 + this.lift;

    // --- głowa patrzy na cel, o ile kark na to pozwala
    const neck = wrap(look - torsoY - (act ? b.rotation.y : 0)), headY = Math.abs(look) > 2.1 ? 0 : clamp(neck, -1.05, 1.05);
    this.head.rotation.set(this.spring('headX', -bend * .7 + (Math.abs(look) < 1.6 ? G.pitch * .35 : 0) + (act?.look?.[0] ?? 0), 14, .7, dt), this.spring('headY', headY + .16 * calm + (act?.look?.[1] ?? 0), 13, .8, dt) - swing * .27 * run, this.spring('headZ', -tilt * .8, 10, .6, dt) + hipZ * .6); // głowa patrzy prosto, choć barki pracują

    // --- ręce: [bark w przód, bark w bok, łokieć]; kostur ma jeszcze pochylenie i obrót w poprzek
    const breathe = Math.sin(t * 1.9) * .03;
    let l = [.12 + breathe, -.2, .55], r = [.34 + breathe, .52, .72, IDLE[0], G.finale?.on ? -.06 : IDLE[1]], k = 14; // w zakończeniach kostur stoi prosto i nie zasłania sceny
    // Ostrze odbicia: w spoczynku wisi nisko w jednej ręce, sztychem ku posadzce, z boku i lekko za magiem; w biegu ciągnie się tak samo
    if (bl) { r = lerpAll(r, [-.06 + breathe * .6, .30, .42, LOW[0], LOW[1]], bl); l = lerpAll(l, [-.02 + breathe, -.17, .34], bl); }
    // w biegu kostur stoi przy prawym ramieniu, a pracują bark i lewa ręka; w walce drzewce schodzi lekko do przodu
    if (run > .02) { l = lerpAll(l, [-swing * .58 + .2, -.2, 1.1 - swing * .2], run); r = lerpAll(r, bl > .5 ? [-.10 + swing * .26, .34, fight ? .66 : .54, LOW[0] - .16 + swing * .05, LOW[1] + .14] : fight ? [.16 + swing * .20, .38, 1.5, -.36 + swing * .05, -.34] : [-.02 + swing * .28, .42, 1.66 - swing * .12, -.12 + swing * .07, -.40], run); k = lerp(k, 21, run); }
    if (!ground && !ult) { l = arc([.55, -.5, .6], [.45, -.95, .85], [.2, -1.25, .5]); r = bl > .5 ? arc([.1, .45, .55, LOW[0] + .1, -.5], [.05, .62, .7, LOW[0] - .1, -.5], [-.15, .8, .5, LOW[0] - .35, -.6]) : arc([.62, .28, .95, -.16, -.06], [.28, .42, 1.25, -.26, -.18], [.22, .5, 1.05, -.04, -.22]); k = 13; } // wybicie, szczyt, sięganie do ziemi: kostur prawie pionowo przy boku
    if (this.held) { l[0] += Math.sin(t * 21) * .5; r[0] += Math.sin(t * 19) * .4; }
    if (dash) { l = [-.9, -.4, .5]; r = bl > .5 ? [-.5, .42, .45, LOW[0] - .3, -.3] : [-.55, .35, .6, -1.25, 0]; k = 30; }
    if (wind) { l = lerpAll(l, [.95, -.12, .35], wind); r = lerpAll(r, [.15, .42, 1.75, .1, 0], wind); k = 20; }
    else if (this.castT > 0 && !ult && this.thrust <= 0 && !byRig) { l = [1.2, -.55, .4]; r = [2.2, .18, .35, -.15, 0]; k = 24; }
    if (this.thrust > 0) { l = [-.45, -.45, .7]; r = [1.4, .05, .12, -1.05, 0]; k = this.thrust > .5 ? 40 : 14; }
    if (mp && !dash) { l = lerpAll(l, mp.l, mw); r = lerpAll(r, mp.r, mw); k = lerp(k, mp.k, mw); }
    if (pose) { const drag = clamp(v.length() / 14, 0, 1); l = [.35 - drag * .45 + Math.sin(t * 2.3) * .1, -.85 - Math.sin(t * 1.7) * .12, .7 - drag * .2]; /* w locie lewa ręka ciągnie się za ciałem i pracuje jak nogi */ r = [pose.arm - .2, .2, .2, pose.arm - .95, 0]; k = 30; }
    if (this.dive && !act) { const up = !this.dive.crossed || this.dive.flip > 1.2, f = THREE.MathUtils.clamp(-this.vel.y / 15, -1, 1); l = up ? [3.0, -.12, .12] : [1.0 + .7 * f, -.95 - .35 * f, .45 - .2 * f]; r = up ? [3.0, .12, .12, .05, 0] : [.95 + .45 * f, .8 + .3 * f, .75 - .3 * f, -.55 + .3 * f, -.2]; k = up ? 32 : 13; } // nurek: ręce z bronią nad głową; po wyjściu z tafli ramiona idą w dół przy wznoszeniu i rozkładają się przy spadaniu
    if (this.hurtT > 0 && !act && !pose && !ult && !dash) { const q = Math.min(1, this.hurtT / .3); l = lerpAll(l, [.75, -.95, .7], q); r = lerpAll(r, bl > .5 ? [.35, .75, .8, LOW[0] + .5, -.7] : [.5, .55, 1.0, .22, -.25], q); k = 22; } // trafiony: ramiona idą szeroko, kostur odlatuje do tyłu
    if (act) { l = act.l; r = act.r; k = act.k; }
    // kostur jest lekki i prowadzi go dłoń: w zwykłym ruchu trzyma pion niezależnie od tułowia, przy ruszaniu na chwilę zostaje w tyle, przy hamowaniu leci dalej i szybko wraca
    const plain = !act && !pose && !ult && !dash && !this.dive && bl < .5, own = plain ? 1 - mw * .85 - (1 - mw) * Math.min(1, wind + (this.castT > 0 || this.thrust > 0 ? 1 : 0)) * .6 : 0; this.ownW = (this.ownW ?? own) + (own - (this.ownW ?? own)) * ease(18);
    const jolt = clamp(v.y - (this.wasVy ?? v.y), -15, 15); this.wasVy = v.y;
    if (own > 0 && dt && this.springs.kX) { const { kX, kZ, aRx } = this.springs; kX.v += (push * 46 * dt - jolt * .16) * own; kZ.v += (slip * 46 * dt - step * 2.2) * own; aRx.v -= (push * 9 * dt + jolt * .12) * own; if (this.springs.aLx) this.springs.aLx.v -= jolt * .10 * own; }
    const near = act || pose || dash || this.dive || this.mPose || this.gest?.t < .05 || this.fresh ? 1 : ease(mp ? 80 : 32); this.fresh = false; // cel ręki sam rusza miękko, więc zmiana ruchu nie szarpie
    if (!this.soft || near === 1) this.soft = { l, r }; else { this.soft.l = lerpAll(this.soft.l, l, near); this.soft.r = lerpAll(this.soft.r, r, near); } l = this.soft.l; r = this.soft.r;
    // ręce mają rozpęd: ruszają miękko, lekko przelatują cel i wracają, a łokieć i kostur dochodzą po barku
    const A = this.armL.rotation, B = this.armR.rotation, C = this.foreL.rotation, D = this.foreR.rotation, S = this.staff.rotation, K = k * 1.35;
    const light = bl < .5 && !this.mPose, spring = light ? .52 : .62, heavy = lerp(K * (light && mp ? 1.12 : .9), bl > .5 ? 17 : 18.5, plain || bl > .5 && !mp && !act && !pose && !dash && !this.dive ? 1 - mw : 0); // ostrze buja się wolniej niż ręka, a lekki kostur idzie zaraz za nadgarstkiem i sprężyście wraca
    A.y = B.y = 0; A.x = this.spring('aLx', l[0], K, .72, dt); A.z = this.spring('aLz', l[1], K, .72, dt); C.x = Math.max(.05, this.spring('eL', l[2], K * .85, .62, dt));
    B.x = this.spring('aRx', r[0], K, .72, dt); B.z = this.spring('aRz', r[1], K, .72, dt); D.x = Math.max(.05, this.spring('eR', r[2], K * .85, .62, dt));
    D.z = this.spring('fold', act?.fold ?? 0, K * .7, .8, dt); // przedramię w poprzek piersi: dłoń na sercu
    this.staff.position.copy(this.staffAt ||= this.staff.position.clone()); // bez przesunięcia z poprzedniej klatki w dłoni (staffFloor)
    S.y = 0; S.x = this.spring('kX', r[3], heavy, spring, dt) - bend * 1.15 * this.ownW - B.x - D.x; S.z = this.spring('kZ', r[4], heavy, spring, dt) - tilt * 1.2 * this.ownW;
    // Ostrze odbicia ma rękojeść na dwie dłonie: lewa łapie ją pod prawą, kiedy tylko sięga (w szerokich cięciach i wirze puszcza)
    const gw = (this.blade || 0) > .5 && !this.dive && !act && !pose && !this.held && !dash ? (mp ? (mp.grip ?? 1) * mw : 0) : 0;
    if (gw > .01) this.twoHands(); else { if ((this.gripW ?? 0) < .01) this.ikQ = null; this.gripReach = 1; } // zasięg liczony co klatkę, więc ręka zawsze wraca na rękojeść, gdy tylko sięga
    this.gripW = (this.gripW ?? 0) + (gw * (this.gripReach ?? 1) - (this.gripW ?? 0)) * ease(16);
    if (this.gripW > .01) this.applyGrip(this.gripW);

    // drzewce toczy się w palcach wokół własnej osi (kamień stoi w miejscu): szeroka strona głowicy jest zawsze do kamery, a zaklęcie dokłada pełny obrót
    this.palm = (this.palm || 0) + wrap((act || G.finale?.on ? 0 : look) - (this.palm || 0)); this.staffBody.rotation.y = this.spring('roll', this.palm + (this.spin || 0), 11, .78, dt);
    this.weapon(dt);
    const lean = plain && ground && !mp && !this.held && !wind && this.castT <= 0 && this.thrust <= 0 && this.hurtT <= 0 && run < .2 && bl < .01 && this.crouch < .3 ? 1 : 0; this.leanW = clamp((this.leanW || 0) + (lean ? 2.6 : dash ? -16 : mp || act || pose ? -9 : -6) * dt, 0, 1);
    if (this.leanW > 0) this.plantStaff(mp ? this.leanW ** 1.3 : THREE.MathUtils.smoothstep(this.leanW, 0, 1), step, dt, lean || !this.ikR); else this.ikR = null;
    this.staffFloor(dt); if ((this.blade || 0) > .5 && !act && !this.dive) { if (!mp) this.swordClear(); this.swordFloor(mp && mp.r[3] < -2.3 ? 1 - mw : 1); }
    this.glow.intensity = this.castT > 0 ? 4.5 : 2;
    this.mesh.visible = !(this.iframes > 0 && this.hurtT > 0 && Math.floor(t * 22) % 2);
    this.ruch?.after(dt, moving); this.G.melee?.show.frame(dt); b.scale.setScalar(1); this.mesh.updateMatrixWorld(true); this.fabric.update(dt, t); // tkanina liczy się na nieściśniętym ciele
    this.warp(); this.burnDown(dt); this.look.update(dt, t);
  }

  /** Życie to siedem języków ognia: z każdym straconym kawałkiem życia jeden gaśnie, a w górę leci kłąb iskier i dymu. */
  burnDown(dt) {
    const { fx } = this.G, hp = this.hp / this.maxHp, lost = 1 - hp; this.broken += (lost - this.broken) * (1 - Math.exp(-(lost > this.broken ? 14 : 3) * dt)); this.shownHp = 1 - this.broken;
    const lit = flames(hp); if (lit < this.lit && this.gold < .5) {
      const p = this.head.localToWorld(new THREE.Vector3(0, .28, 0)), c = this.look.fire.u.uCol.value.toArray(), n = this.lit - lit; play('crack');
      fx.burst(p, { n: 16 + 8 * n, color: c.map((x) => x * 2.2), speed: 3.4, up: 3.2, size: .16, life: .7, drag: 1.5 }); fx.burst(p, { n: 7 + 3 * n, color: [.05, .04, .08], speed: 1.4, up: 2.4, size: .7, life: .9, drag: 1.4 });
    }
    this.lit = lit;
  }

  /** Ręka, której dłoń (palm w układzie przedramienia) trafia w punkt T świata: tłumione najmniejsze kwadraty, bark w trzech osiach i łokieć. Zwraca [kąty, błąd]; samej ręki nie rusza. */
  reachArm(arm, fore, palm, T, starts) {
    const L = arm.rotation, E = fore.rotation, was = [L.x, L.z, E.x, L.y], M = new THREE.Matrix4(), g = new THREE.Vector4(), set = (q) => { L.x = q[0]; L.z = q[1]; E.x = q[2]; L.y = q[3]; };
    const err = (q) => { set(q); arm.updateWorldMatrix(false, false); fore.updateWorldMatrix(false, false); return palm.clone().applyMatrix4(fore.matrixWorld).sub(T); };
    const solve = (q) => {
      for (let it = 0; it < 8; it++) {
        const e0 = err(q); if (e0.lengthSq() < 1e-5) break;
        const c = [0, 1, 2, 3].map((j) => { const q2 = [...q]; q2[j] += .01; return err(q2).sub(e0).divideScalar(.01); });
        const m = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m.push(c[i].dot(c[j]) + (i === j ? (j === 3 ? .08 : .02) : 0));
        M.set(...m).invert(); g.set(c[0].dot(e0), c[1].dot(e0), c[2].dot(e0), c[3].dot(e0)).applyMatrix4(M);
        q = [q[0] - g.x, q[1] - g.y, clamp(q[2] - g.z, .05, 2.6), clamp(q[3] - g.w, -1.4, 1.4)];
      }
      return [q, err(q).length()];
    };
    let best = null; for (const s of starts) { const r = solve([...s]); if (!best || r[1] < best[1]) best = r; if (best[1] < .05) break; } // kolejny początek tylko wtedy, gdy poprzedni nie sięgnął
    set(was); arm.updateWorldMatrix(false, false); fore.updateWorldMatrix(false, true); return best;
  }
  /** Lewa dłoń na rękojeści pod prawą; w wadze gripW miesza się z ruchem ręki. */
  twoHands() {
    const L = this.armL.rotation, E = this.foreL.rotation; this.mesh.updateMatrixWorld(true);
    const [q, miss] = this.reachArm(this.armL, this.foreL, new THREE.Vector3(.035, -.31, -.1), this.miecz.localToWorld(new THREE.Vector3(0, -.15, 0)), [this.ikQ ?? [L.x, L.z, E.x, L.y], [1.1, -.55, 1.0, .6]]); // drugi początek: ręka przed piersią
    this.gripReach = 1 - THREE.MathUtils.smoothstep(miss, .05, .14); this.ikQ = q; // nie sięga: puszcza rękojeść
  }
  /** W staniu kostur opiera się grotem o posadzkę: grot stoi w miejscu, a ręka idzie za drzewcem, gdy ciało oddycha i przenosi ciężar. w: 0-1, live: false = puszcza, więc gaśnie z ostatniego ułożenia. */
  plantStaff(w, step, dt, live) {
    const S = this.staff, B = this.armR.rotation, D = this.foreR.rotation, { kX, kZ } = this.springs, tip = this.ends()[0], Q = new THREE.Quaternion(), M = this.mesh;
    if (!live) { const q = this.ikR; B.x = lerp(B.x, q[0], w); B.z = lerp(B.z, q[1], w); D.x = lerp(D.x, q[2], w); B.y = q[3] * w; S.quaternion.slerp(this.ikS, w); S.updateWorldMatrix(true, true); return; }
    this.hopT = Math.max(0, (this.hopT || 0) + (Math.min(1, Math.abs(step) / (dt || 1) / 2.5) - (this.hopT || 0)) * (1 - Math.exp(-14 * dt))); // przy obrocie w miejscu grot unosi się i idzie za magiem
    M.updateMatrixWorld(true); const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(kX.x, 0, kZ.x)), at = tip.clone().multiplyScalar(-1).applyQuaternion(want).add(new THREE.Vector3(this.G.finale?.on ? .34 : IDLE[2], .034 + this.hopT * .035, IDLE[3]));
    const [q] = this.reachArm(this.armR, this.foreR, S.position.clone(), M.localToWorld(at), [this.ikR ?? [B.x, B.z, D.x, 0], [.3, .2, .6, 0]]); this.ikR = q;
    B.x = lerp(B.x, q[0], w); B.z = lerp(B.z, q[1], w); D.x = lerp(D.x, q[2], w); B.y = q[3] * w; this.armR.updateMatrixWorld(true);
    this.foreR.getWorldQuaternion(Q).invert().multiply(M.getWorldQuaternion(new THREE.Quaternion())).multiply(want); this.ikS = Q.clone(); S.quaternion.slerp(Q, w); S.updateMatrixWorld(true);
  }
  /** Miecz przekładany do biegu i z powrotem omija bark i kołnierz: obraca się w dłoni na zewnątrz dokładnie tyle, ile trzeba. */
  swordClear() {
    const S = this.staff, v = new THREE.Vector3(), M = new THREE.Matrix4(), NEED = .21, gap = () => {
      S.updateMatrixWorld(true); this.miecz.updateWorldMatrix(true, false); M.copy(this.chest.matrixWorld).invert().multiply(this.miecz.matrixWorld); let m = 9;
      for (let y = .15; y < 1.06; y += .15) { v.set(0, y, 0).applyMatrix4(M); m = Math.min(m, Math.hypot(v.x, v.y - clamp(v.y, 1.0, 1.72), v.z)); } return m; };
    this.mesh.updateMatrixWorld(true); let d = gap(); const z0 = S.rotation.z;
    for (let i = 0; i < 5 && d < NEED; i++) { const z = S.rotation.z; S.rotation.z = z + .04; const g = (gap() - d) / .04; S.rotation.z = clamp(z + (g < -.05 ? (NEED - d) / g : (NEED - d) / Math.max(g, .25)), z0 - .9, z0 + .9); d = gap(); }
  }
  /** Czubek ostrza nie wchodzi w posadzkę: przy przechodzeniu dołem miecz unosi się i lekko odchyla na zewnątrz. w: 0 dla ciosów, które same biją w posadzkę. */
  swordFloor(w) {
    const S = this.staff; if (w <= 0) return; this.mesh.updateMatrixWorld(true);
    const hand = S.getWorldPosition(new THREE.Vector3()), dir = this.miecz.localToWorld(new THREE.Vector3(0, 1.5, 0)).sub(hand), len = dir.length(), deep = .06 - hand.y - dir.y; if (deep <= 0) return; dir.divideScalar(len);
    const y = clamp((.06 - hand.y) / len, -1, .9), out = Math.min(1, deep / .25) * .45, flat = new THREE.Vector3(dir.x, 0, dir.z).addScaledVector(new THREE.Vector3(Math.cos(this.face), 0, -Math.sin(this.face)), out).normalize().multiplyScalar(Math.sqrt(1 - y * y)).setY(y);
    const up = S.parent.getWorldQuaternion(new THREE.Quaternion()), turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(dir, flat), w); S.quaternion.premultiply(up).premultiply(turn).premultiply(up.invert()); S.updateMatrixWorld(true);
  }
  /** Grot i oba górne rogi głowicy w układzie kostura. */
  ends() {
    return this.staffEnds ||= (() => {
      const S = this.staff, bb = new THREE.Box3(); this.mesh.updateMatrixWorld(true); const inv = S.matrixWorld.clone().invert();
      this.staffBody.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
      const c = bb.getCenter(new THREE.Vector3()); return [[c.x, bb.min.y], [bb.min.x, bb.max.y], [bb.max.x, bb.max.y]].map(([x, y]) => new THREE.Vector3(x, y, c.z));
    })();
  }
  /** Grot i oba rogi głowicy kostura nie wchodzą w posadzkę: stojący prawie pionowo przesuwa się w dłoni w górę, pochylony obraca się dokładnie tyle, ile trzeba. */
  staffFloor(dt = 0) {
    const S = this.staff, ends = this.ends(), size = this.mesh.scale.y; this.slide = (this.slide || 0) * Math.exp(-9 * dt);
    if (!S.visible || (this.blade || 0) > .5 || this.dive) { this.slide = 0; return; }
    const floor = this.mesh.position.y - this.pos.y + .03, v = new THREE.Vector3(), low = () => { S.updateMatrixWorld(true); return Math.min(...ends.map((e) => S.localToWorld(v.copy(e)).y)); };
    this.mesh.updateMatrixWorld(true); let y = low(); const x0 = S.rotation.x, ax = v.set(0, 1, 0).applyQuaternion(S.quaternion).clone(), up = S.localToWorld(v.set(0, 1, 0)).y - S.localToWorld(v.set(0, 0, 0)).y;
    if (up > .75 * size) { this.slide = Math.max(this.slide, clamp((floor - y) / up, 0, .32)); } else if (this.slide < .002) this.slide = 0;
    if (this.slide > 0) { S.position.addScaledVector(ax, this.slide); y = low(); }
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
