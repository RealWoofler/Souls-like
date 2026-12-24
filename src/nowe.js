import * as THREE from 'three';
import { toon } from './toon.js?v=8f37c416';
import { play } from './audio.js?v=8f37c416';
import { gash } from './demon.js?v=8f37c416';
import { perFrame } from './iskry.js?v=8f37c416';

const $ = (id) => document.getElementById(id), { clamp, lerp, smoothstep } = THREE.MathUtils;
const BLOOD = [3.6, .3, .2], BONE = [2.6, 2.1, 1.4], SHADE = [.7, .35, 2.6];
const DRAW = 3.5, SHORT = 80;          // ile sekund stoi czas i jaka linia jest za krótka (px)
const HOLD = .42;                      // cisza po cięciu, zanim ból dotrze
const RIPE = 6, TORN = 9;              // włócznie dojrzewają i w końcu Malgor wyrywa je sam
const FULL = 3, WIND = .16, DOUBLE = 3.6, LEAP = .3;
export const PACT = { time: 6, cost: 25, gap: .36, hits: 8 };
const UP = new THREE.Vector3(0, 1, 0);

/** Kościana włócznia wzdłuż osi z, ostrzem do przodu. Wspólna dla maga i Malgora. */
export function boneSpear(mat, glow) {
  const g = new THREE.Group(), add = (geo, y, m = mat) => { const o = new THREE.Mesh(geo.translate(0, y, 0).rotateX(Math.PI / 2), m); o.castShadow = true; g.add(o); };
  add(new THREE.CylinderGeometry(.055, .1, 2.3, 6), -.6);
  for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(.13 - i * .012, 6, 5).scale(1, .62, 1), -1.5 + i * .5);
  add(new THREE.ConeGeometry(.2, 1.3, 4).scale(1, 1, .5), 1.15);
  add(new THREE.ConeGeometry(.11, .5, 4).rotateZ(2.5).translate(.2, 0, 0), .55); add(new THREE.ConeGeometry(.11, .5, 4).rotateZ(-2.5).translate(-.2, 0, 0), .55);
  add(new THREE.CylinderGeometry(.125, .125, .16, 6), .42, glow);
  return g;
}

/** Cień postaci: czarny tusz z rozżarzonym brzegiem. uHeat = ile ciosów już w nim siedzi. */
export const inkMaterial = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { uHeat: { value: 0 }, uRed: { value: 0 }, uA: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; vY = (modelMatrix * vec4(position, 1.)).y; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform float uHeat, uRed, uA, uT; varying vec3 vN, vV; varying float vY;
    void main(){
      float f = 1. - abs(dot(normalize(vN), normalize(vV))), n = .5 + .5 * sin(vY * 9. - uT * 7. + sin(gl_FragCoord.x * .05) * 2.);
      if (n * .9 + .1 > uA * 1.2) discard;
      vec3 rim = mix(mix(vec3(.75,.35,2.6), vec3(3.2,.16,.2), uRed), vec3(4.2,1.1,.25), uHeat * (1. - uRed * .6)); // uRed: krwawy bliźniak
      gl_FragColor = vec4(f > .72 - uHeat * .12 ? rim : f > .62 - uHeat * .12 ? rim * .16 : vec3(.012,.006,.03), 1.); }`,
});

const segment = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k); };

/** Cztery zaklęcia maga dołączane do klasy Spells. Wersje Malgora są w kradzione.js. */
export const more = {
  resetMore() {
    this.endSilence(); this.endDouble(); this.endBones(); for (const l of [...this.lances || []]) this.dropLance(l); // kopia listy: dropLance z niej usuwa, więc bez kopii co druga zostawała w powietrzu
    this.lances = []; this.toThrow = 0; this.lanceT = 0; this.pactT = 0; this.owed = 0;
  },
  updateMore(dt) { this.updateLances(dt); this.updateJoins(dt); this.updateDouble(dt); this.updatePact(dt); },
  /** Napis na ikonie: stan zaklęcia, które właśnie trwa. */
  mark(id) {
    if (id === 'spears') { const n = this.stuck().length; return n ? { text: n, hot: this.lanceT >= RIPE } : null; }
    if (id === 'shade' && this.double) return { text: this.double.hits || '', hot: this.double.hits >= FULL - 1 };
    if (id === 'hole' && this.vortex) return { text: this.vortex.lit || '', hot: this.vortex.lit >= 6 };
    if (id === 'chain' && this.volts > 0) return { text: this.volts, hot: true };
    if (id === 'pact' && this.pactT > 0) return { text: Math.ceil(this.pactT), hot: true };
    return null;
  },
  /** Malgor zabrał zaklęcie: to, co po nim zostało, rozpada się. */
  lose(id) {
    if (id === 'spears') { for (const l of [...this.lances]) if (l.state !== 'hole') this.crumble(l); this.toThrow = 0; }
    if (id === 'pact') { this.pactT = this.owed = 0; this.splitTwin(); }
    if (id === 'chain') this.volts = 0;
    if (id === 'spears' || id === 'chain' || id === 'meteor') this.endBones();
  },

  // ---------- Cięcie Ciszy: czas staje, gracz rysuje linię, linia tnie świat
  cut() {
    this.charging = false; this.charge = 0;
    this.silence = { t: 0, x: innerWidth / 2, y: innerHeight / 2, from: null, cut: null, beat: .1, pulse: 0 };
    $('cisza').hidden = false; $('cisza').className = ''; play('silence'); this.drawLine();
  },
  /** Ruch myszy w trakcie ciszy prowadzi ostrze zamiast kamery. */
  steer(dx, dy) { const s = this.silence; if (s.cut || s.done) return; s.x = clamp(s.x + dx, 4, innerWidth - 4); s.y = clamp(s.y + dy, 4, innerHeight - 4); },

  /** Początek i koniec linii zapisują się w chwili kliknięcia, więc błyskawiczny ruch też się liczy. */
  grip(down) {
    const s = this.silence; if (!s || s.cut || s.done) return;
    if (down) s.from = { x: s.x, y: s.y }; else if (s.from && Math.hypot(s.x - s.from.x, s.y - s.from.y) > SHORT) s.done = true; else s.from = null;
  },

  /** Liczy prawdziwy czas; zwraca, jak szybko płynie w tym czasie świat. */
  /** Zapomina początek linii, jeśli cięcie jeszcze nie padło. */
  dropLine() { const s = this.silence; if (s && !s.cut && !s.done) s.from = null; },
  updateSilence(dt, input) {
    const s = this.silence; s.t += dt;
    if (s.cut) return this.strike(dt);
    s.pulse = Math.max(0, s.pulse - dt * 4);
    if (s.t >= s.beat) { const k = s.beat / DRAW; play('heart', k); s.pulse = 1; s.beat += lerp(.73, .36, k); } // serce przyspiesza, gdy czas się kończy
    if (!s.from && input.pressed('Mouse0')) s.from = { x: s.x, y: s.y };
    const long = s.from && Math.hypot(s.x - s.from.x, s.y - s.from.y) > SHORT;
    const again = s.t > dt * 1.5 && input.pressed('Mouse2', 'KeyF', ...(this.hand.find((q) => q.id === 'cut')?.codes || []));
    if (long && (!input.fire || s.t >= DRAW)) this.release();
    else if (again || s.t >= DRAW) { this.cds.cut = 2; if (this.shared3?.()) { const i = this.hand.findIndex((q) => q.id === 'cut'); if (i >= 0) this.G.melee.tcd[i] = Math.min(this.G.melee.tcd[i], 2); } this.endSilence(); } // rezygnacja prawie nic nie kosztuje
    else { if (!input.fire) s.from = null; this.drawLine(); }
    return 0;
  },

  drawLine() {
    const s = this.silence, c = $('cisza-linia'), g = c.getContext('2d');
    if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; } else g.clearRect(0, 0, c.width, c.height);
    if (s.from) {
      const a = s.from, dx = s.x - a.x, dy = s.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, ok = len > SHORT;
      for (const [w, color] of [[15, ok ? '#e0312a' : '#7b7f8a'], [9, '#050308']]) { // pociągnięcie pędzla: grube w środku, ostre na końcach
        g.fillStyle = color; g.beginPath(); g.moveTo(a.x, a.y);
        for (const q of [1, -1]) for (let i = 1; i <= 12; i++) { const k = q > 0 ? i / 12 : 1 - i / 12, h = Math.sin(Math.PI * k ** .8) * w * q * (1 + .16 * Math.sin(k * 31)); g.lineTo(a.x + dx * k + nx * h, a.y + dy * k + ny * h); }
        g.fill();
      }
    }
    const r = 22 + 7 * s.pulse ** 2;
    g.lineWidth = 3; g.strokeStyle = '#ffffff40'; g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.stroke();
    g.strokeStyle = s.t > DRAW - 1 ? '#ff5a46' : '#fff'; g.beginPath(); g.arc(s.x, s.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - s.t / DRAW)); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s.x, s.y - 8); g.lineTo(s.x + 4, s.y); g.lineTo(s.x, s.y + 8); g.lineTo(s.x - 4, s.y); g.fill();
    $('cisza-opis').textContent = s.from ? 'Puść, żeby ciąć' : 'Przytrzymaj LPM i przeciągnij';
  },

  release() {
    const s = this.silence, { camera, boss, scene } = this.G, b = { x: s.x, y: s.y }, a = s.from;
    s.cut = { a, b }; s.t = 0;
    const o = camera.position, fwd = camera.getWorldDirection(new THREE.Vector3()), depth = Math.max(7, boss.center.clone().sub(o).dot(fwd) - 3);
    const at = (p) => { const v = new THREE.Vector3(p.x / innerWidth * 2 - 1, 1 - p.y / innerHeight * 2, .5).unproject(camera).sub(o); return v.multiplyScalar(depth / v.dot(fwd)).add(o); };
    const A = at(a), B = at(b), d = B.clone().sub(A);
    s.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A.clone().sub(o).cross(B.clone().sub(o)).normalize(), o.clone());
    s.mesh = gash(A.addScaledVector(d, -.1), B.addScaledVector(d, .1), 2.6, BLOOD); s.mesh.userData.face(camera); scene.add(s.mesh);
    $('cisza').className = 'ciecie'; $('impact').className = 'cisza'; $('impact').hidden = false;
    play('sever');
  },

  /** Klatka uderzenia, chwila zupełnej ciszy i dopiero potem skutki. */
  strike() {
    const s = this.silence, u = s.mesh.material.uniforms;
    u.uTo.value = Math.min(1, .05 + s.t / .07); u.uW.value = s.t < .12 ? 1.25 : .5;
    if (s.t > .12) { $('impact').hidden = true; $('cisza').className = 'ciecie bol'; }
    if (s.t < HOLD) return .03;
    const { boss, orbs, fx, camera, hud, player } = this.G, { a, b } = s.cut, v = new THREE.Vector3();
    const px = (p) => { v.copy(p).project(camera); return v.z < 1 ? { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight } : { x: -1e5, y: -1e5 }; };
    const mesh = s.mesh, m = mesh.material.uniforms; s.mesh = null;
    fx.mesh(mesh, .4, (k) => { m.uTo.value = 1; m.uFrom.value = k * .8; m.uW.value = .8 * (1 - k); mesh.userData.face(camera); });
    this.endSilence(); player.iframes = Math.max(player.iframes, .5);
    for (const o of [...orbs.list]) if (segment(px(o.p), a, b) < 60) orbs.kill(o);
    const wide = (c, r) => { const q = px(c), e = px(c.clone().add(v.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(r))); return segment(q, a, b) / (Math.hypot(e.x - q.x, e.y - q.y) || 1); };
    for (const c of [...boss.copies]) if (wide(c.center, 4) < 1) boss.fool(c);
    const off = wide(boss.center, 5.2); if (boss.hp <= 0) return 1;
    const horns = boss.invuln ? 0 : boss.sever(s.plane, (p) => segment(px(p), a, b) < 12);
    if (off >= 1 && !horns) return 1; // linia go minęła
    if (horns) hud.number(boss.center.clone().setY(boss.center.y + 4), horns > 1 ? `Ucięte rogi: ${horns}!` : 'Ucięty róg!', '#ffd24a', true);
    fx.shake(.8); this.G.hitstop(.12); play('rip');
    fx.burst(boss.center, { n: 130, color: BLOOD, speed: 22, size: .5, life: .9, gravity: 14 }); fx.light(boss.center, 0xff3322, 400, .4);
    boss.hurt(Math.round(lerp(320, 190, Math.min(1, off))) + horns * 35, boss.center, { big: true, poise: 34 + horns * 8 });
    return 1;
  },
  endSilence() {
    const s = this.silence; if (!s) return;
    if (s.mesh) this.G.fx.dispose(s.mesh);
    this.silence = null; $('cisza').hidden = $('impact').hidden = true; $('impact').className = '';
  },

  // ---------- Włócznie z kości: wbij, odczekaj i wyrwij wszystkie naraz
  stuck() { return this.lances.filter((l) => l.state === 'boss' || l.state === 'ground'); },
  spears() {
    for (const l of [...this.lances]) if (l.state !== 'hole') this.crumble(l);
    this.lanceMat = toon({ color: 0xcfc3a4, hatch: true, emissive: 0xff2410, emissiveIntensity: 0 }); this.lanceGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...BLOOD) });
    this.toThrow = 5; this.throwT = 0; this.lanceT = 0;
  },
  /** Drugie wciśnięcie tego samego klawisza; zwraca true, gdy zostało zużyte. */
  second(id) {
    if (id !== 'spears' || (!this.toThrow && !this.stuck().length)) return false;
    if (!this.toThrow && this.lanceT > .25) this.ripOut();
    return true;
  },
  throwLance() {
    const { player, aim, scene, yaw } = this.G, i = 5 - this.toThrow--, side = [0, -1.6, 1.6, -3, 3][i], m = boneSpear(this.lanceMat, this.lanceGlow);
    m.position.set(player.pos.x + Math.cos(yaw) * side, player.pos.y + 3.3 - Math.abs(side) * .5, player.pos.z - Math.sin(yaw) * side);
    const v = aim.point.clone().sub(m.position).normalize().multiplyScalar(62);
    m.lookAt(m.position.clone().add(v)); m.scale.setScalar(1.5); scene.add(m); player.thrust = 1; player.cast(.3);
    this.lances.push({ m, v, side, state: 'fly', t: 0 });
    this.G.fx.burst(m.position, { n: 10, color: BONE, speed: 4, size: .3, life: .3 }); play('spear');
  },
  dropLance(l) { l.m.removeFromParent(); for (const o of l.m.children) o.geometry.dispose(); const i = this.lances.indexOf(l); if (i >= 0) this.lances.splice(i, 1); },
  crumble(l) { const p = l.m.getWorldPosition(new THREE.Vector3()); this.G.fx.burst(p, { n: 16, color: BONE, speed: 5, size: .3, life: .5, gravity: 12 }); this.dropLance(l); },

  updateLances(dt) {
    const { fx, boss, player, scene } = this.G, tmp = new THREE.Vector3();
    if (this.toThrow && (this.throwT -= dt) <= 0) { this.throwT = .075; this.throwLance(); }
    const n = this.stuck().length;
    if (n && !boss.invuln) this.lanceT += dt;
    if (this.lanceMat) { const k = clamp(this.lanceT / RIPE, 0, 1); this.lanceMat.emissiveIntensity = n ? k * k * (.45 + (k === 1 ? Math.sin(this.G.time * 18) * .25 : 0)) : 0; }
    if (n && this.lanceT >= RIPE && this.lanceT - dt < RIPE) { play('ready'); fx.sphere(boss.center, [1.6, .2, .1], 5.5, .3); }
    if (n && this.lanceT > TORN && !boss.stunned) this.ripOut(true);
    for (const l of [...this.lances]) {
      const p = l.m.position; l.t += dt;
      if (l.state === 'fly') {
        p.addScaledVector(l.v, dt);
        const h = this.vortex, c = boss.copies.find((q) => p.distanceTo(q.center) < 3.6);
        if (h && p.distanceTo(h.g.position) < 5.8) this.swallow(h, l);
        else if (c) { boss.fool(c); this.crumble(l); }
        else if (boss.hp > 0 && boss.hits(p, 1.22)) {
          // wbite rozchodzą się wachlarzem, żeby było je widać i dało się policzyć
          const { yaw } = this.G; tmp.copy(l.v).normalize().negate(); tmp.x += Math.cos(yaw) * l.side * .27; tmp.z -= Math.sin(yaw) * l.side * .27; tmp.y += .5 - Math.abs(l.side) * .25;
          const q = boss.nearest(p); p.copy(q).addScaledVector(tmp.normalize(), boss.radius * 1.25); l.m.lookAt(q); l.state = 'boss'; boss.mesh.updateMatrixWorld(); boss.mesh.attach(l.m); play('spearin');
          fx.burst(tmp.copy(p).applyMatrix4(boss.mesh.matrixWorld), { n: 14, color: BLOOD, speed: 8, size: .35, life: .5, gravity: 14 });
          boss.hurt(8, boss.center, { poise: 2 }); if (this.volts > 0) this.bindBones('storm'); // kości w naelektryzowanym bossie też łapią burzę
        } else if (p.y < .7) { l.state = 'ground'; p.y = .7; play('spearin'); fx.burst(p, { n: 10, color: BONE, speed: 5, size: .3, life: .4, gravity: 14 }); }
        else if (l.t > 1.6) this.dropLance(l);
      } else if (l.state === 'back') { // wraca do ręki, po drodze może jeszcze trafić
        const k = Math.min(1, l.t / .38); tmp.copy(p);
        p.lerpVectors(l.from, player.center, k * k).addScaledVector(UP, Math.sin(k * Math.PI) * 2.2);
        if (dt) { l.m.lookAt(tmp.multiplyScalar(2).sub(p)); fx.burst(p, { n: perFrame(3, dt), color: l.hot ? BLOOD : BONE, speed: 1.5, size: .5, life: .3 }); }
        if (l.cuts && boss.hp > 0 && boss.hits(p, 3.8 / boss.radius)) { l.cuts = false; boss.hurt(16, boss.center, { poise: 4 }); play('hit'); }
        if (k >= 1) this.dropLance(l);
      } else if (l.state === 'hole') {
        const h = this.vortex; if (!h) { this.crumble(l); continue; }
        const a = h.t * 10 + l.i * 2.4, r = 2.8 + l.i % 5 * .75, c = h.g.position, y = c.y + Math.sin(h.t * 5 + l.i * 1.7) * 1.3;
        tmp.set(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r); p.lerp(tmp, 1 - Math.exp(-14 * dt)); l.m.lookAt(p.x - Math.sin(a), p.y, p.z + Math.cos(a));
      }
    }
  },

  ripOut(torn = false) {
    const { boss, fx, scene, hud } = this.G, k = torn ? 0 : clamp(this.lanceT / RIPE, 0, 1), list = this.stuck(), inside = list.filter((l) => l.state === 'boss');
    for (const l of list) {
      scene.attach(l.m); l.cuts = l.state === 'ground' && !torn; l.state = 'back'; l.t = 0; l.hot = k > .6; l.from = l.m.position.clone();
      if (inside.includes(l)) fx.burst(l.from, { n: 20 + k * 26, color: BLOOD, speed: 9 + k * 8, size: .45, life: .8, gravity: 16 });
      if (torn) this.crumble(l);
    }
    if (inside.length && !torn) this.burstBones(k); else this.endBones();
    this.lanceT = 0; this.cds.spears = this.hand.find((s) => s.id === 'spears')?.cd ?? 12;
    if (!inside.length) return;
    if (torn) hud.number(boss.center, 'Wyrwał je sam!', '#9aa4b8', true); else { this.G.player.cast(.4); fx.shake(.25 + k * .5); play('tear'); if (k === 1) { this.G.hitstop(.1); hud.number(boss.center, 'Dojrzałe!', '#ff7a5c', true); } }
    boss.hurt(Math.round(inside.length * (13 + 27 * k)), boss.center, { big: true, poise: inside.length * (3 + 4 * k) });
  },

  /** Włócznia wpada w Zaćmienie i krąży wokół bossa jak ostrze. */
  swallow(h, l) {
    l.state = 'hole'; l.i = h.blades = (h.blades || 0) + 1; play('spearin');
    if (h.blades > 1) return;
    h.end = Math.max(h.end, h.t + 2.8); h.cutT = .3; this.combine('Wir kości!', BONE, '#ffe3b0');
  },
  whirl(h, p, dt, near) {
    if ((h.cutT -= dt) > 0) return;
    h.cutT = .3; const { fx, boss, orbs } = this.G, a = Math.random() * 7;
    for (const o of [...orbs.list]) if (o.p.distanceTo(p) < 7) { orbs.kill(o); h.eaten++; }
    if (!near) return;
    const d = new THREE.Vector3(Math.cos(a) * 3.4, Math.sin(a * 3) * 2, Math.sin(a) * 3.4), m = gash(boss.center.clone().sub(d), boss.center.clone().add(d), .9, BLOOD);
    fx.mesh(m, .25, (k) => { m.material.uniforms.uTo.value = Math.min(1, .1 + k * 3); m.material.uniforms.uW.value = 1 - k; m.userData.face(this.G.camera); });
    boss.hurt(3 * h.blades, boss.center, { poise: h.blades * .7, source: 'combo' }); play('carve');
  },

  // ---------- Sobowtór: cień zbiera ciosy za maga i oddaje je w wybuchu
  shade() {
    const { player, scene, fx } = this.G;
    this.endDouble();
    player.mesh.updateMatrixWorld(true);
    const m = player.mesh.clone(), mat = inkMaterial(), lights = [];
    m.traverse((o) => { if (o.isLight) lights.push(o); if (o.isMesh) { o.geometry = o.geometry.clone(); o.material = mat; o.castShadow = false; } }); for (const l of lights) l.removeFromParent();
    m.visible = true; m.children[0].visible = true; m.children[0].scale.setScalar(1); m.position.y = 0; scene.add(m);
    const pos = player.pos.clone().setY(0);
    this.double = { m, mat, pos, vel: new THREE.Vector3(), center: pos.clone().setY(1), t: 0, hits: 0, hot: 0, leap: false };
    player.iframes = Math.max(player.iframes, .35);
    fx.ring(pos, SHADE, 5, .5); fx.burst(this.double.center, { n: 50, color: SHADE, speed: 6, size: .5, life: .7 }); play('double'); this.bindTwin();
  },
  /** Cios trafił w cień zamiast w maga. */
  absorb() {
    const d = this.double; if (!d || d.leap || d.hits >= FULL) return;
    d.hits++; d.hot = 1; play('ready'); if (d.hits >= FULL) { d.go = d.t + (d.t < DOUBLE ? Math.min(WIND, DOUBLE - d.t) : WIND); this.G.fx.ring(d.pos, [4.2, 1.1, .3], 6, .3); } // pełny cień nie czeka: błyska i od razu leci w bossa
    this.G.fx.burst(d.center, { n: 24, color: [4, 1.2, .3], speed: 7, size: .4, life: .5 });
    if (d.hits === 1) this.G.hud.number(d.center, 'Cień zbiera ciosy!', '#c9a6ff', true);
  },
  /** Czy atak o promieniu r w punkcie p zahaczył o cień. */
  touch(p, r) { const d = this.double; if (d && Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < r) this.absorb(); },
  updateDouble(dt) {
    const d = this.double, { fx, boss, orbs } = this.G; if (!d) return;
    d.t += dt; d.hot = Math.max(0, d.hot - dt * 3);
    d.mat.uniforms.uT.value = d.t; d.mat.uniforms.uA.value = Math.min(1, d.t / .25); d.mat.uniforms.uHeat.value = Math.min(1, d.hits / FULL + d.hot * .5);
    d.m.scale.setScalar(1.18 * (1 + d.hot * .12));
    if (Math.random() < dt * 24) fx.burst(d.center, { n: 1, color: d.hits > 2 ? [4, 1.1, .3] : d.twin ? BLOOD : SHADE, speed: 1, up: 2.5, size: .4, life: .8, spread: 1.2 });
    if (!d.leap) {
      for (const o of [...orbs.list]) if (o.p.distanceTo(d.center) < 1.35) { orbs.kill(o); this.absorb(); }
      if (d.hits < FULL ? this.twinWaits(d) || d.t < DOUBLE : d.t < d.go) return; // bliźniak czeka do końca paktu, a pełny cień leci od razu
      if (boss.hp <= 0) { this.endDouble(); return; }
      d.leap = true; d.t0 = d.t; d.from = d.pos.clone(); play('dash'); return;
    }
    const k = (d.t - d.t0) / LEAP;
    if (k < 1) { d.pos.lerpVectors(d.from, boss.center, k * k); d.m.position.copy(d.pos); d.m.rotation.x = -1.1 * k; d.center.copy(d.pos); fx.burst(d.pos, { n: perFrame(8, dt), color: d.twin ? BLOOD : SHADE, speed: 3, size: .7, life: .4, spread: 1 }); return; }
    const n = d.hits, C = n > 2 ? [4.2, 1.1, .3] : d.twin ? BLOOD : SHADE, p = boss.center.clone();
    const twin = d.twin; this.endDouble();
    fx.sphere(p, C.map((c) => c * .16), 6 + n * .5, .35); fx.ring(boss.pos, C, 10 + n, .6); fx.burst(p, { n: 90 + n * 14, color: C, speed: 20 + n, size: .5, life: .9 });
    fx.light(p, n > 2 ? 0xff6622 : 0x7744ff, 400, .5); fx.shake(.35 + n * .05); play('boom'); play('double');
    if (n) this.G.hud.number(p, `Oddane ciosy: ${n}`, '#c9a6ff', true);
    if (boss.hp > 0) boss.hurt(70 + n * 30, p, { big: true, poise: 12 + n * 6 });
    if (twin) this.cross();
  },
  endDouble() { if (this.double) { if (this.double.e) this.G.fx.remove(this.double.e); this.G.fx.dispose(this.double.m); this.double = null; } },

  // ---------- Krwawy pakt: życie za serię idealnych strzałów
  pact() {
    const { player, fx, hud } = this.G, give = Math.max(0, Math.min(PACT.cost, player.hp - 1));
    player.hp -= give; this.owed = give; this.share = give / PACT.hits; this.pactT = PACT.time; this.boltCd = .25; this.charging = false; this.charge = 0;
    hud.hurt(); hud.number(player.center, `-${Math.round(give)}`, '#ff5a4a', true); play('pact'); fx.shake(.3);
    fx.ring(player.pos, BLOOD, 6, .5); fx.burst(player.center, { n: 80, color: BLOOD, speed: 9, size: .45, life: .9, gravity: 10, up: 4 }); this.bindTwin();
  },
  updatePact(dt) {
    if (this.pactT <= 0) return;
    const { player, fx } = this.G; this.pactT -= dt;
    for (let i = perFrame(2, dt); i--;) { const a = Math.random() * 7; fx.burst({ x: player.pos.x + Math.cos(a) * .9, y: player.pos.y + .1, z: player.pos.z + Math.sin(a) * .9 }, { n: 1, color: [2.6, .1, .06], speed: .5, up: 7, size: .11, life: .55 }); }
    if (this.pactT <= 0) { this.pactT = this.owed = 0; fx.ring(player.pos, [.8, .1, .08], 4, .4); }
  },
  /** Trafienie krwawym strzałem oddaje kawałek życia. */
  repay() { const g = Math.min(this.owed, this.share); if (g > 0) { this.owed -= g; this.G.player.heal(g); } },
};
