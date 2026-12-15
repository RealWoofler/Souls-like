import * as THREE from 'three';
import { play } from './audio.js?v=376cd87d';

const MAX = 1400, STEP = .5, LINK = 1.25;  // ile ogniw naraz, odstęp między nimi (promień pętli to boss.girth)
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Vector3(1, .02, 0);
const HOT = [3, .3, .12];

/**
 * Czarne łańcuchy, którymi mag oplata Malgora w super ataku. Są trzy rodzaje:
 * smycz (ciągnie się za magiem), lina (napięta między dwoma punktami) i pętla (zaciska się na ciele i obraca razem z nim).
 * To tylko wygląd: niczego nie blokują i nie ranią.
 */
export class Chains {
  constructor(G) {
    this.G = G; this.lines = []; this.loops = []; this.loose = []; this.tether = null; this.pinned = this.caught = false;
    const geo = new THREE.TorusGeometry(.2, .068, 6, 12); geo.scale(1.6, 1, 1);
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); geo.setAttribute('aHeat', this.heat);
    const mat = new THREE.ShaderMaterial({
      vertexShader: `attribute float aHeat; varying vec3 vN, vV; varying float vH;
        void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -p.xyz; vH = aHeat; gl_Position = projectionMatrix * p; }`,
      // kute żelazo: prawie czarne, z zimnym odblaskiem od góry i żarem na krawędzi
      fragmentShader: `varying vec3 vN, vV; varying float vH;
        void main(){ vec3 n = normalize(vN), v = normalize(vV); float rim = 1. - abs(dot(n, v));
          vec3 c = vec3(.012,.008,.016) + vec3(.16,.13,.19) * step(.8, dot(n, normalize(vec3(.3,.9,.35))));
          c = mix(c, vec3(2.1,.16,.06) * (.3 + vH), step(.62, rim) * min(1., .35 + vH));
          gl_FragColor = vec4(c + vec3(1.6,.22,.05) * vH * vH * .6, 1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.frustumCulled = false; this.mesh.count = 0;
    G.scene.add(this.mesh);
  }

  get bound() { return this.loops.length; }

  clear() { this.lines.length = this.loops.length = this.loose.length = 0; this.tether = null; this.pinned = this.caught = false; this.mesh.count = 0; }

  /** Nowy łańcuch przypięty w p, którego drugi koniec ciągnie mag. */
  trail(p) { this.hold(p); this.tether = { a: p.clone(), b: p.clone(), t: 0 }; this.lines.push(this.tether); }

  /** Smycz zostaje napięta między swoim początkiem a punktem p. */
  hold(p) { if (this.tether) { this.tether.b.copy(p); this.tether.t = 0; this.tether = null; } }

  /** Pudło: smycz pęka. */
  snap() {
    const c = this.tether; if (!c) return;
    this.lines.splice(this.lines.indexOf(c), 1); this.tether = null; this.shed(c); play('snap');
  }

  /** Pętla wzdłuż cięcia d, widziana od strony kamery; zaciska się na Malgorze. */
  bind(d, strong) {
    const { boss, camera } = this.G, inv = boss.mesh.quaternion.clone().invert();
    const u = d.clone().normalize(), w = camera.position.clone().sub(boss.center); w.addScaledVector(u, -w.dot(u)).normalize();
    const n = new THREE.Vector3().crossVectors(u, w), off = n.clone().multiplyScalar((this.loops.length % 3 - 1) * 1.1);
    this.loops.push({ u: u.clone().applyQuaternion(inv), w: w.clone().applyQuaternion(inv), c: off.applyQuaternion(inv), t: -.08, size: strong ? 1.7 : 1.2, shut: false });
  }

  /** Łańcuch wystrzelony z ziemi w Malgora; hit() w chwili wbicia. */
  spear(p, hit) {
    const { boss } = this.G, dir = p.clone().sub(boss.center).setY(1.2).normalize();
    this.lines.push({ a: p.clone(), b: p.clone(), t: 0, shot: 0, dir, hit });
  }

  /** Szarpnięcie: wszystkie łańcuchy naraz się napinają i rozżarzają. */
  yank() { for (const c of [...this.lines, ...this.loops]) c.t = Math.min(c.t, 0); play('chain'); }

  /** Upadek: końce lin wbijają się w arenę dookoła Malgora i ściągają go w dół. */
  drag() {
    if (this.tether) this.hold(this.tether.b.clone());
    this.lines.splice(0, Math.max(0, this.lines.length - 9));
    this.lines.forEach((c, i) => {
      const a = (i + .5) / this.lines.length * Math.PI * 2, r = 12.5 + (i % 2) * 2.5;
      c.a0 = c.a.clone(); c.b0 = c.b.clone(); c.ground = new THREE.Vector3(Math.cos(a) * r, .05, Math.sin(a) * r); c.dir = new THREE.Vector3(Math.cos(a), .25, Math.sin(a)).normalize();
    });
    this.pull = 0;
  }

  /** Zrywa wszystko; ogniwa rozsypują się dookoła. */
  burst() {
    if (!this.lines.length && !this.loops.length) return;
    for (const c of [...this.lines, ...this.loops]) this.shed(c);
    this.lines.length = this.loops.length = 0; this.tether = null; this.pinned = this.caught = false; play('snap');
  }

  /** Ogniwa łańcucha c zamieniają się w luźne kawałki. */
  shed(c) {
    const mid = this.G.boss.center;
    this.place(c, (p, q, s) => {
      if (Math.random() < .35) return;
      const v = p.clone().sub(mid).setLength(4 + Math.random() * 9); v.y += 3 + Math.random() * 5;
      this.loose.push({ p: p.clone(), q: q.clone(), v, s, t: 0, w: new THREE.Vector3().randomDirection(), life: .7 + Math.random() * .6 });
    });
    this.G.fx.burst(c.u ? mid : c.a.clone().lerp(c.b, .5), { n: 14, color: HOT, speed: 9, size: .4, life: .5, gravity: 12, spread: 3 });
  }

  /** Wywołuje put(pozycja, obrót, rozmiar, żar) dla każdego ogniwa. */
  place(c, put) {
    const { boss, time } = this.G, BODY = boss.girth;
    const heat = .12 + .9 * Math.exp(-3.2 * Math.max(0, c.t));
    if (c.u) { // pętla
      const k = THREE.MathUtils.clamp(c.t / .13, 0, 1), r = BODY * (1 + 1.1 * (1 - k * k) - .06 * Math.exp(-9 * Math.max(0, c.t - .13)) * Math.sin(c.t * 60)), n = Math.round(Math.PI * 2 * BODY / (STEP * c.size));
      const show = c.t < 0 ? 0 : Math.ceil(n * Math.min(1, c.t / .09));
      for (let i = 0; i < show; i++) {
        const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        P.copy(c.c).addScaledVector(c.u, ca * r).addScaledVector(c.w, sa * r); P.y *= .92;
        X.copy(c.u).multiplyScalar(-sa).addScaledVector(c.w, ca); Z.copy(c.u).multiplyScalar(ca).addScaledVector(c.w, sa); Y.crossVectors(Z, X);
        Q.setFromRotationMatrix(i % 2 ? M.makeBasis(X, Y, Z) : M.makeBasis(X, Z, Y.negate())).premultiply(boss.mesh.quaternion);
        put(P.applyQuaternion(boss.mesh.quaternion).add(boss.mesh.position), Q, c.size, heat);
      }
      return;
    }
    D.copy(c.b).sub(c.a); const len = D.length(), n = Math.min(90, Math.floor(len / (STEP * LINK)));
    if (len < .3) return;
    X.copy(D).divideScalar(len); Y.crossVectors(Math.abs(X.y) > .95 ? FLAT : UP, X).normalize(); Z.crossVectors(X, Y);
    const q0 = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, Z)), q1 = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Z, Y.clone().negate()));
    const side = Y.clone(), up = Z.clone(), own = c === this.tether, amp = own ? .35 : .55 * Math.exp(-5 * c.t) + .025;
    for (let i = 0; i <= n; i++) {
      const s = i / Math.max(1, n), w = Math.sin(s * Math.PI);
      P.copy(c.a).addScaledVector(D, s).addScaledVector(side, w * amp * Math.sin(time * 46 + s * 9)).addScaledVector(up, w * amp * Math.sin(time * 37 + s * 6));
      // po łańcuchu co chwilę przebiega żar
      put(P, i % 2 ? q1 : q0, LINK, heat + .55 * Math.max(0, Math.sin(s * 5 - time * 7)) ** 12);
    }
  }

  update(dt) {
    const { boss, player, ult, fx } = this.G;
    if (!this.lines.length && !this.loops.length && !this.loose.length) { this.mesh.count = 0; return; }
    if (this.tether) this.tether.b.copy(player.staffTip());
    for (const c of this.lines) {
      c.t += dt;
      if (c.shot !== undefined) {
        c.shot += dt; const q = Math.min(1, c.shot / .14);
        c.b.copy(boss.mesh.position).addScaledVector(c.dir, 3.2).lerp(c.a, 1 - q);
        if (q === 1 && c.hit) { const hit = c.hit; c.hit = null; c.t = 0; hit(); }
      }
      if (!c.ground) continue;
      const k = Math.min(1, this.pull) ** 2;
      c.b.lerpVectors(c.b0, c.ground, k); c.a.copy(boss.center).addScaledVector(c.dir, 3.4).lerp(c.a0, 1 - k);
    }
    for (const c of this.loops) {
      c.t += dt;
      if (!c.shut && c.t > .13) { c.shut = true; play('bind'); boss.recoil = Math.min(1, boss.recoil + .3); fx.shake(.22); }
    }
    if (this.pinned && boss.stunned) this.caught = true; // ogłuszenie zaczyna się klatkę po super ataku
    if (this.pinned && boss.hp > 0 && !ult.active && !boss.stunned && (this.caught || boss.last !== 'stagger')) this.burst(); // gdy Malgor dochodzi do siebie, zrywa łańcuchy

    let n = 0;
    const put = (p, q, s, h) => { if (n < MAX) { this.mesh.setMatrixAt(n, M.compose(p, q, S.setScalar(s))); this.heat.array[n++] = h; } };
    for (const c of this.lines) this.place(c, put);
    for (const c of this.loops) this.place(c, put);
    this.loose = this.loose.filter((o) => (o.t += dt) < o.life);
    for (const o of this.loose) {
      o.v.y -= 22 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < .1 && o.p.y > -1) { o.p.y = .1; o.v.y = Math.abs(o.v.y) * .35; }
      o.q.premultiply(Q.setFromAxisAngle(o.w, 9 * dt)); put(o.p, o.q, o.s * Math.min(1, (o.life - o.t) * 4), .5 * (1 - o.t / o.life));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = this.heat.needsUpdate = true;
  }
}