import * as THREE from 'three';
import { toon } from './toon.js';
import { ARENA_R } from './world.js';
import { play } from './audio.js';

const SPEED = 9.5, JUMP = 11.5, GRAVITY = 28;
const DASH_SPEED = 34, DASH_TIME = .2, DASH_CD = 1.1;
const PARRY_TIME = .26;
export const PARRY_CD = .9;
const CYAN = [.5, 2.4, 2.8];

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
    const body = this.body = group(g);
    g.scale.setScalar(1.18); // smukły, więc trochę wyższy, żeby był czytelny z daleka
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 3.4, 4) }), flat = (r, gr, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gr, b) });
    const ink = (color, extra) => toon({ color, hatch: true, ...extra });
    const mats = {
      skin: toon({ color: 0xb98468 }), coat: ink(0x1c5064), lining: ink(0xa62c42, { side: THREE.DoubleSide }), gold: ink(0xd99a34, { side: THREE.DoubleSide }), linen: ink(0xcfc6b2), black: ink(0x3a3848), leather: ink(0x7d5234),
      hair: ink(0xd9a94e), hairD: ink(0x7a5428), sash: ink(0xcc4f42), wood: ink(0x5c4032), bone: ink(0xdfe4ee, { emissive: 0x2a2c36 }), tusz: flat(.012, .01, .02), zar: flat(3.2, .3, .16), zarJ: flat(4, 2, .9), crystal: glow,
    };
    this.head = group(body, 0, 1.45, .02);
    this.tails = group(body, 0, 1.1, 0); this.cape = group(body, 0, 1.46, 0);
    this.armL = group(body, -.172, 1.405, 0); this.armR = group(body, .172, 1.405, 0);
    this.armL.rotation.z = -.14; this.armR.rotation.z = .2;
    this.bootL = group(body, -.068, .93, 0); this.bootR = group(body, .068, .93, 0);
    this.staff = group(this.armR, 0, -.6, -.085); this.staff.rotation.x = -.95;
    this.crystal = group(this.staff, 0, 1.16, 0);
    this.cloth = [];
    for (const o of [...this.G.models.mag.children]) {
      const key = o.name.split('_')[0];
      o.material = mats[o.material.name];
      o.castShadow = o.material !== glow && o.material !== mats.tusz;
      (key === 'body' ? body : this[key]).add(o);
      if (key === 'cape' || key === 'tails') { o.frustumCulled = false; this.cloth.push({ p: o.geometry.attributes.position, base: o.geometry.attributes.position.array.slice(), geo: o.geometry, k: key === 'cape' ? 1.5 : .8 }); }
    }
    this.flow = new THREE.Vector3(); // jak mocno wiatr ciągnie tkaniny: w bok, w górę, do tyłu
    this.glow = new THREE.PointLight(0x66ddff, 7, 9, 1.8);
    this.glow.position.set(.6, 1.6, -.6);
    g.add(body, this.glow);
    this.G.scene.add(g);
  }

  reset() {
    this.hp = this.maxHp; this.pose = null;
    this.pos.set(0, 0, 20); this.vel.set(0, 0, 0);
    this.center.set(0, 1, 20);
    this.grounded = true; this.coyote = 0;
    this.parryT = this.parryCd = 0;
    this.dashT = this.dashCd = this.iframes = this.castT = this.hurtT = this.walk = 0;
    this.mesh.rotation.y = 0; this.squash = 0; this.air = 0;
    this.mesh.visible = true;
    this.body.rotation.set(0, 0, 0); this.body.position.y = 0;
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
    this.hp = Math.max(0, this.hp - dmg);
    this.iframes = .65; this.hurtT = .4;
    fx.shake(.35 + dmg / 60);
    fx.burst(this.center, { n: 30, color: [3, .4, .5], speed: 8 });
    fx.light(this.center, 0xff3344, 60, .3);
    if (from) {
      const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
      this.vel.x = dx / d * 14; this.vel.z = dz / d * 14;
    }
    hud.hurt(); play('hurt');
    return true;
  }

  /** Obrażenia z podłoża: bez odrzutu i bez nietykalności. */
  burn(n) {
    if (this.hp <= 0 || this.iframes > 0) return;
    this.hp = Math.max(0, this.hp - n);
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
      this.animate(dt, 0, 0, false);
      return;
    }

    this.parryT = Math.max(0, this.parryT - dt);
    this.parryCd = Math.max(0, this.parryCd - dt);
    if (input.pressed("Mouse2", "KeyF") && this.parryCd === 0) {
      this.parryT = PARRY_TIME; this.parryCd = PARRY_CD;
      this.cast(.2); play("shield");
      fx.sphere(this.center, [.25, .9, 1.1], 1.9, .28);
    }

    if (input.pressed('ShiftLeft', 'ShiftRight') && this.dashCd === 0) {
      if (ml) this.dashDir.set(mx, 0, mz); else this.dashDir.set(-sin, 0, -cos);
      this.dashT = DASH_TIME; this.dashCd = DASH_CD;
      this.iframes = Math.max(this.iframes, DASH_TIME + .1);
      vel.y = Math.max(vel.y, 0);
      play('dash');
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      vel.x = this.dashDir.x * DASH_SPEED; vel.z = this.dashDir.z * DASH_SPEED;
      if (this.dashT <= 0) { vel.x *= .3; vel.z *= .3; }
      fx.burst(this.center, { n: 5, color: CYAN, speed: 1.5, size: .55, life: .45, spread: 1 });
    } else {
      const k = 1 - Math.exp(-(this.hurtT > .2 ? 4 : this.grounded ? 14 : 7) * dt);
      vel.x += (mx * SPEED - vel.x) * k; vel.z += (mz * SPEED - vel.z) * k;
      vel.y -= GRAVITY * dt;
    }
    this.coyote = this.grounded ? .12 : this.coyote - dt;
    if (input.pressed('Space') && this.coyote > 0) {
      vel.y = JUMP; this.grounded = false; this.coyote = 0; play('jump');
      fx.ring(pos, [.4, 1.2, 1.4], 1.6, .3);
    }

    pos.addScaledVector(vel, dt);
    if (!this.grounded && pos.y <= 0) this.squash = Math.min(1, -vel.y / 14); // ugięcie przy lądowaniu
    this.grounded = pos.y <= 0;
    if (this.grounded) { pos.y = 0; vel.y = Math.max(vel.y, 0); }
    if (boss.hp > 0) {
      const dx = pos.x - boss.pos.x, dz = pos.z - boss.pos.z, d = Math.hypot(dx, dz), R = 4;
      if (d < R) { const q = d || 1; pos.x = boss.pos.x + (d ? dx / q : 1) * R; pos.z = boss.pos.z + dz / q * R; }
    }
    const r = Math.hypot(pos.x, pos.z), lim = ARENA_R - .6;
    if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; }
    this.center.set(pos.x, pos.y + 1, pos.z);
    this.animate(dt, f, s, ml > 0);
  }

  animate(dt, f, s, moving) {
    const t = this.G.time, b = this.body;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.G.yaw;
    const k = 1 - Math.exp(-10 * dt), dash = this.dashT > 0 ? 2.4 : 1;
    b.rotation.x += ((moving ? -f * .16 * dash : 0) - b.rotation.x) * k;
    b.rotation.z += ((moving ? -s * .16 * dash : 0) - b.rotation.z) * k;
    this.walk += (moving && this.grounded ? 11 : 2) * dt;
    b.position.y = moving && this.grounded ? Math.abs(Math.sin(this.walk)) * .1 : Math.sin(t * 2) * .02;
    // w powietrzu i w zrywie ręka odlatuje w bok, przy rzucaniu pomaga prawej
    const casting = this.castT > 0, swing = Math.sin(this.walk), stride = moving && this.grounded ? 1 : 0;
    this.air += ((this.grounded && this.dashT <= 0 ? 0 : 1) - this.air) * k;
    this.squash = Math.max(0, this.squash - dt * 5);
    b.scale.set(1 + this.squash * .1, 1 - this.squash * .16, 1 + this.squash * .1);
    this.armL.rotation.x += ((casting ? .6 : stride ? swing * .5 : .05) - this.armL.rotation.x) * (1 - Math.exp(-16 * dt));
    this.armL.rotation.z = -.14 - this.air * .45;
    this.bootL.rotation.x = swing * -.5 * stride + this.air * .45; this.bootR.rotation.x = swing * .5 * stride - this.air * .35;
    // głowa lekko nie nadąża za ciałem
    this.head.rotation.x += ((moving ? f * .1 * dash : Math.sin(t * 1.7) * .02) - this.vel.y * .008 - this.head.rotation.x) * (1 - Math.exp(-7 * dt));
    this.head.rotation.z += ((moving ? s * .1 * dash : 0) - this.head.rotation.z) * (1 - Math.exp(-7 * dt));
    this.armR.rotation.x += ((this.castT > 0 ? 1.25 : .35) - this.armR.rotation.x) * (1 - Math.exp(-22 * dt));
    if (this.pose) { b.rotation.set(this.pose.x, this.pose.y || 0, this.pose.z); this.armR.rotation.x = this.pose.arm; } else b.rotation.y = 0; // akrobacje super ataku
    this.crystal.rotation.y += dt * 3;
    this.glow.intensity = this.castT > 0 ? 4.5 : 2;
    this.mesh.visible = !(this.iframes > 0 && this.hurtT > 0 && Math.floor(t * 22) % 2);

    // tkaniny: im niżej, tym bardziej odlatują przeciwnie do ruchu; przód tylko trochę, żeby nie wchodził w ciało
    const v = this.vel, yaw = this.mesh.rotation.y, sn = Math.sin(yaw), cs = Math.cos(yaw), w = 1 - Math.exp(-7 * dt), F = this.flow;
    F.x += (THREE.MathUtils.clamp((v.x * cs - v.z * sn) / -22, -.6, .6) - F.x) * w;
    F.y += (THREE.MathUtils.clamp(-v.y / 26, 0, .6) - F.y) * w;
    F.z += (THREE.MathUtils.clamp((v.x * sn + v.z * cs) / -11, 0, 1.3) - F.z) * w;
    const wild = .012 + F.length() * .035;
    for (const { p, base, geo, k: pull } of this.cloth) {
      const a = p.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = base[i], z = base[i + 2], h = Math.max(0, -base[i + 1]), q = h * h * pull, back = z > 0 ? 1 : Math.max(.12, 1 + z * 7);
        const wave = Math.sin(t * 6.5 - h * 6 + x * 7) * wild * h * 2;
        a[i] = x + q * F.x * .8 + wave * .4; a[i + 1] = base[i + 1] + q * (F.y + F.z * .28) * back; a[i + 2] = z + (q * F.z * .75 + wave) * back;
      }
      p.needsUpdate = true; geo.computeVertexNormals();
    }
  }
}