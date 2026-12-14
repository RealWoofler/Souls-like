import * as THREE from 'three';
import { toon } from './toon.js';
import { ARENA_R } from './world.js';
import { play } from './audio.js';

const SPEED = 9.5, JUMP = 11.5, GRAVITY = 28;
const DASH_SPEED = 34, DASH_TIME = .2, DASH_CD = 1.1;
const PARRY_TIME = .26;
export const PARRY_CD = .9;
const CYAN = [.5, 2.4, 2.8];

/** Czerwony materiał ze złotą lamówką i półksiężycem. */
function capeTexture() {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 512;
  g.fillStyle = "#b52a3f"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#8f1d33"; for (const x of [90, 215, 345]) g.fillRect(x, 0, 40, 512);
  g.strokeStyle = "#e8b04a"; g.lineWidth = 44; g.strokeRect(0, -60, 512, 572);
  g.fillStyle = "#f0c060"; g.beginPath(); g.arc(256, 250, 84, 0, 7); g.arc(256, 218, 72, 0, 7, true); g.fill("evenodd");
  g.beginPath(); g.moveTo(256, 178); g.lineTo(274, 214); g.lineTo(256, 250); g.lineTo(238, 214); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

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
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 3.4, 4) });
    const mats = {
      robe: toon({ color: 0x2f6fb0 }), dark: toon({ color: 0x1e2c5c }), gold: toon({ color: 0xe8b04a }), red: toon({ color: 0xc23346 }),
      face: new THREE.MeshBasicMaterial({ color: 0x07050d }), hair: toon({ color: 0xdde6fa }), wood: toon({ color: 0x6b4a33 }), leather: toon({ color: 0x5a3a2e }), crystal: glow,
    };
    this.hat = group(body, 0, 1.88, 0);
    this.armL = group(body, -.4, 1.32, 0); this.armR = group(body, .4, 1.32, 0);
    this.armL.rotation.z = -.22; this.armR.rotation.z = .14;
    this.bootL = group(body, -.16, .66, 0); this.bootR = group(body, .16, .66, 0);
    this.staff = group(this.armR, 0, -.62, 0); this.staff.rotation.x = -.95;
    this.crystal = group(this.staff, 0, 1.44, 0);
    for (const o of [...this.G.models.mag.children]) {
      o.material = mats[o.material.name];
      o.castShadow = o.material !== glow;
      const key = o.name.split('_')[0];
      (key === 'body' ? body : this[key]).add(o);
    }

    // peleryna: tkanina liczona w animate(), dół wycięty w jaskółczy ogon
    const geo = new THREE.PlaneGeometry(1, 1.3, 8, 10).translate(0, -.65, 0), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (.8 + .5 * Math.abs(p.getX(i)) * 2 * .6));
    this.cape = new THREE.Mesh(geo, toon({ map: capeTexture(), side: THREE.DoubleSide }));
    this.cape.position.set(0, 1.4, .33); this.cape.castShadow = true;
    body.add(this.cape);
    this.capeBase = p.array.slice();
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
    this.armL.rotation.x += ((casting ? .75 : stride ? swing * .6 : .1) - this.armL.rotation.x) * (1 - Math.exp(-16 * dt));
    this.armL.rotation.z = -.22 - this.air * .9;
    this.bootL.rotation.x = -swing * .55 * stride - this.air * .5; this.bootR.rotation.x = swing * .55 * stride - this.air * .25;
    // kapelusz nie nadąża za ciałem
    this.hat.rotation.x += ((moving ? f * .1 * dash : Math.sin(t * 1.7) * .02) - this.vel.y * .012 - this.hat.rotation.x) * (1 - Math.exp(-7 * dt));
    this.hat.rotation.z += ((moving ? s * .1 * dash : 0) - this.hat.rotation.z) * (1 - Math.exp(-7 * dt));
    this.armR.rotation.x += ((this.castT > 0 ? 1.25 : .35) - this.armR.rotation.x) * (1 - Math.exp(-22 * dt));
    if (this.pose) { b.rotation.set(this.pose.x, this.pose.y || 0, this.pose.z); this.armR.rotation.x = this.pose.arm; } else b.rotation.y = 0; // akrobacje super ataku
    this.crystal.rotation.y += dt * 3;
    this.glow.intensity = this.castT > 0 ? 6 : 3;
    this.mesh.visible = !(this.iframes > 0 && this.hurtT > 0 && Math.floor(t * 22) % 2);

    const p = this.cape.geometry.attributes.position, base = this.capeBase;
    const flow = Math.min(1.3, Math.hypot(this.vel.x, this.vel.z) / 12) + Math.max(0, -this.vel.y) * .03;
    for (let i = 0; i < p.count; i++) {
      const y = -base[i * 3 + 1];
      p.array[i * 3 + 2] = y * (.24 + flow * .65) + Math.sin(t * 7 - y * 4 + base[i * 3] * 2) * .07 * y;
      p.array[i * 3] = base[i * 3] * (.52 + y * .42);
    }
    p.needsUpdate = true;
    this.cape.geometry.computeVertexNormals();
  }
}
