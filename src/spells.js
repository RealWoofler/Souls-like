import * as THREE from 'three';
import { shared } from './fx.js?v=55cc4fed';
import { toon } from './toon.js?v=55cc4fed';
import { play } from './audio.js?v=55cc4fed';
import { more, PACT } from './nowe.js?v=55cc4fed';

const CYAN = [.6, 2.8, 3.4], BLUE = [1.6, 2.4, 5], VIOLET = [2.2, 1, 4], FIRE = [4.5, 1.7, .4], GOLD = [4.5, 3, .8];
const HOLE_R = 10; // zasięg czarnej dziury

const ICONS = {
  chain: '<path d="M23 3 9 22h10l-4 15 16-21H20z"/>',
  hole: '<circle cx="20" cy="20" r="6"/><path d="M3 23c2-10 14-15 24-11M37 17c-2 10-14 15-24 11"/>',
  meteor: '<circle cx="14" cy="26" r="9"/><path d="M18 14 32 3M24 20 37 9M27 27l9-7"/>',
  cut: '<path d="M3 35C12 29 28 14 37 4 30 17 15 31 3 35z" fill="currentColor"/><path d="M7 17A14 14 0 0 1 18 7M33 23a14 14 0 0 1-11 10"/>',
  spears: '<path d="M8 37 14 13M20 37V11M32 37 26 13"/><path d="M12 14 16 3l1 11zM17 12l3-10 3 10zM23 14l1-11 4 11z" fill="currentColor"/>',
  shade: '<path d="M27 5c-7 4-9 10-8 16l-4 16h22l-4-16c1-6 0-12-6-16z"/><path d="M14 5C7 9 5 15 6 21L3 37h9l4-16c-1-5 0-10 3-13-1-1-3-2-5-3z" fill="currentColor"/>',
  pact: '<path d="M20 3c7 10 11 16 11 22a11 11 0 0 1-22 0C9 19 13 13 20 3z"/><path d="M20 14c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill="currentColor"/>',
};
/** Klawisze trzech miejsc na zaklęcia. */
export const SLOTS = [{ key: 'Q', codes: ['KeyQ', 'Digit1'] }, { key: 'E', codes: ['KeyE', 'Digit2'] }, { key: 'R', codes: ['KeyR', 'Digit3'] }];
export const DASH_ICON = '<path d="M8 8l12 12L8 32M21 8l12 12-12 12"/>';
export const PARRY_ICON = '<path d="M20 4 33 9v10c0 9-6 14-13 17C13 33 7 28 7 19V9z"/>';

/** Na walkę gracz zabiera trzy z nich. Nowy spell = nowy wpis tutaj + metoda o tej samej nazwie w klasie Spells, a u bossa cast_<id> i napis w STOLEN. */
export const SPELLS = [
  { id: 'chain', name: 'Rozdarte niebo', hint: 'Piorun skacze po kulach. Trzy następne idealne strzały ściągają kolejne pioruny', cd: 5, color: '#8fb4ff', icon: ICONS.chain },
  { id: 'hole', name: 'Otchłań', hint: 'Wciąga kule. Idealne trafienia ładują jej wybuch. Wrzuć w nią inne zaklęcie', cd: 12, color: '#c39bff', icon: ICONS.hole },
  { id: 'meteor', name: 'Upadłe słońce', hint: 'Wolny i bardzo ciężki meteor. Jego odłamki same lecą w bossa', cd: 15, color: '#ffad6b', icon: ICONS.meteor },
  { id: 'cut', name: 'Cięcie Ciszy', hint: 'Czas staje. Narysuj linię: utniesz rogi albo uciszysz orkiestrę', cd: 28, color: '#ff6a5a', icon: ICONS.cut },
  { id: 'spears', name: 'Włócznie z kości', hint: 'Wbij, odczekaj i wyrwij drugim wciśnięciem', cd: 12, color: '#efe0b4', icon: ICONS.spears },
  { id: 'shade', name: 'Sobowtór', hint: 'Cień przyjmuje trzy ciosy za ciebie i od razu oddaje je bossowi', cd: 17, color: '#a78bff', icon: ICONS.shade },
  { id: 'pact', name: 'Krwawy pakt', hint: 'Oddaj życie, trzymaj LPM i odzyskaj je trafieniami', cd: 20, color: '#ff3f56', icon: ICONS.pact },
];

/** Ładowany strzał: puść w oknie PERFECT_FROM..PERFECT_TO (sekundy). */
export const CHARGE = { tap: .2, from: .5, to: .72 };

/** Wspólny wygląd czarnej dziury gracza i bossa. */
export function vortexMesh(outer = [1.2, .4, 3.2], inner = [4.5, 2.6, 1.6]) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  const disk = new THREE.Mesh(new THREE.RingGeometry(1.1, 3.4, 72, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uO: { value: new THREE.Color(...outer) }, uI: { value: new THREE.Color(...inner) } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT; uniform vec3 uO, uI; varying vec2 vP;
      void main(){
        float r=length(vP), a=atan(vP.y,vP.x);
        float k=1.-smoothstep(1.1,3.4,r);
        float s=.55+.45*sin(a*3.+uT*9.+r*5.)*sin(a*7.-r*8.+uT*13.);
        gl_FragColor=vec4(mix(uO,uI,k*k)*k*s*1.6, 1.);
      }`,
  }));
  disk.rotation.set(.35, 0, .2);
  g.add(core, disk);
  g.userData.disk = disk;
  return g;
}

/** Drobinki wciągane spiralą do punktu p. */
export function suction(fx, p, color, R = 6) {
  const a = Math.random() * 7, y = p.y + Math.random() * 3 - 1.5;
  fx.mesh(new THREE.Mesh(shared('drobina', () => new THREE.SphereGeometry(.07, 5, 4)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) })), .5,
    (k, _, m) => { const r = a + k * 2.5, q = R * (1 - k * k); m.position.set(p.x + Math.cos(r) * q, y + (p.y - y) * k, p.z + Math.sin(r) * q); });
}

export class Spells {
  constructor(G) {
    this.G = G;
    this.bolts = [];
    this.cds = {}; this.used = {}; this.equip(['chain', 'hole', 'meteor']);
    this.boltGeo = new THREE.OctahedronGeometry(.17).scale(1, 1, 3.2);
    const mat = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) });
    this.mats = { cyan: mat([1.2, 4, 5]), gold: mat([6, 4, 1]), pink: mat([5, 1.4, 3]), fire: mat([6, 2, .4]), blood: mat([6, .5, .35]) };
    this.reset();
  }

  /** Trzy zaklęcia na walkę, w kolejności klawiszy Q, E, R. */
  equip(ids) { this.hand = ids.map((id, i) => ({ ...SPELLS.find((s) => s.id === id), ...SLOTS[i] })); }

  reset() {
    for (const b of this.bolts) this.G.scene.remove(b.m);
    this.bolts.length = 0;
    this.endHole();
    this.meteors = [];
    this.boltCd = 0;
    this.charging = false; this.charge = 0; this.streak = 0; this.streakT = 0;
    for (const s of SPELLS) this.cds[s.id] = this.used[s.id] = 0;
    this.volts = 0; this.voltT = 0;
    this.resetMore();
    this.G.world.setLens(null);
  }

  /** Dobra gra (idealny strzał, odbicie) przyspiesza odnowienie spelli. */
  refund(sec) { for (const s of this.hand) this.cds[s.id] = Math.max(0, this.cds[s.id] - sec); }

  update(dt, input) {
    const { boss, hud } = this.G;
    this.boltCd -= dt;
    for (const s of this.hand) {
      this.cds[s.id] = Math.max(0, this.cds[s.id] - dt);
      if (!input.pressed(...s.codes)) continue;
      if (boss.stolen === s.id) { hud.attack('Ten spell ma Malgor. Ogłusz go, żeby go odzyskać!', 1.5); play('deny'); continue; }
      if (this.second(s.id) || this.cds[s.id] > 0) continue;
      this.cds[s.id] = s.cd; this.used[s.id]++;
      this.G.player.cast(.4);
      this[s.id]();
      if (this.silence) return; // czas właśnie stanął
    }
    this.updateCharge(dt, input);
    this.updateBolts(dt);
    this.updateHole(dt);
    this.updateMeteors(dt); this.updateVolts(dt);
    this.updateMore(dt);
  }

  // --- zwykły atak: szybki klik albo ładowanie i puszczenie w idealnym momencie
  updateCharge(dt, input) {
    const { player, fx, hud } = this.G;
    if ((this.streakT -= dt) <= 0) this.streak = 0;
    if (this.pactT > 0) { // w pakcie wystarczy trzymać przycisk, każdy strzał jest idealny
      this.charging = false; this.charge = 0;
      if (this.boltCd <= 0 && (input.fire || input.pressed('Mouse0'))) { player.cast(); this.perfectShot(true); this.boltCd = PACT.gap; }
      return;
    }
    if (!this.charging) {
      if (this.boltCd > 0 || !(input.fire || input.pressed('Mouse0'))) return;
      this.charging = true; this.charge = 0;
    }
    const before = this.charge;
    this.charge += dt;
    player.cast();
    if (before < CHARGE.from && this.charge >= CHARGE.from) { play('ready'); fx.burst(player.staffTip(), { n: 14, color: GOLD, speed: 4, size: .3, life: .3 }); }
    if (input.fire) return;

    const c = this.charge;
    this.charging = false; this.charge = 0;
    if (c < CHARGE.tap) { this.boltCd = .16; this.shoot({ dmg: 6, poise: 1 }); play('bolt'); return; }
    this.G.score.add('charged'); // od tego miejsca to strzał ładowany: idealny albo nie
    if (c >= CHARGE.from && c <= CHARGE.to) {
      this.boltCd = .1; this.perfectShot(); this.G.score.add('perfect'); return;
    }
    this.streak = 0; this.boltCd = .2;
    this.shoot({ dmg: c < CHARGE.from ? 5 + 7 * c / CHARGE.from : 12, poise: 4, size: 1.3 });
    play('bolt');
  }

  /** blood: strzał w Krwawym pakcie, oddaje życie i słabiej przyspiesza resztę. */
  perfectShot(blood = false) {
    const { player, fx, hud, ult } = this.G;
    this.streak = Math.min(3, this.streak + 1); this.streakT = 4;
    this.shoot({ dmg: 20 + this.streak * 5, poise: blood ? 6 : 6 + this.streak * 2, mat: blood ? 'blood' : 'gold', size: 1.9, color: blood ? [4.5, .4, .25] : GOLD, perfect: true, blood });
    if (!blood) for (let i = 0; i < this.streak; i++) this.shoot({ dmg: 4, poise: 1, size: .8, side: (i - (this.streak - 1) / 2) * 12 || 7, home: true });
    this.refund(blood ? .2 : .4);
    ult.gain((.8 + this.streak * .3) * (blood ? .6 : 1));
    if (!blood) hud.perfect(this.streak);
    play('perfect'); fx.shake(.1); fx.light(player.center, blood ? 0xff3322 : 0xffcc66, 60, .2);
  }

  shoot({ dmg, poise, mat = 'cyan', size = 1, color = CYAN, side = 0, home = false, from = null, perfect = false, blood = false }) {
    const { player, aim, scene } = this.G;
    if (!from && !side) player.thrust = perfect ? 1.25 : 1; // pchnięcie kosturem
    const m = new THREE.Mesh(this.boltGeo, this.mats[mat]);
    m.scale.setScalar(size);
    if (from) m.position.copy(from); else player.staffTip(m.position);
    const v = aim.point.clone().sub(m.position).normalize().multiplyScalar(home ? 34 : 70);
    if (side) { v.x += Math.cos(this.G.yaw) * side; v.z -= Math.sin(this.G.yaw) * side; v.y += 6; }
    m.lookAt(m.position.clone().add(v));
    scene.add(m);
    this.bolts.push({ m, v, life: 2, dmg, poise, color, home, perfect, blood });
  }

  /** Kula bossa odbita tarczą wraca do niego. */
  reflect(o) {
    this.shoot({ dmg: 14, poise: 4, mat: 'pink', size: 1.5, color: [4, .8, 2], home: true, from: o.p });
    this.G.orbs.kill(o);
  }

  updateBolts(dt) {
    const { fx, boss, scene } = this.G, tmp = new THREE.Vector3();
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i], p = b.m.position;
      if (b.home && boss.hp > 0) {
        tmp.copy(boss.center).sub(p).normalize().multiplyScalar(46);
        b.v.lerp(tmp, 1 - Math.exp(-7 * dt));
        b.m.lookAt(tmp.copy(p).add(b.v));
      }
      p.addScaledVector(b.v, dt);
      b.life -= dt;
      fx.burst(p, { n: b.perfect ? 3 : 1, color: b.color.map((c) => c * .5), speed: .6, size: b.perfect ? .8 : .4, life: .28 });
      const hit = boss.hp > 0 && p.distanceTo(boss.center) < boss.radius;
      if (hit && b.blood && !boss.guarding && !boss.invuln) this.repay();
      const open = hit && b.perfect && !boss.guarding && !boss.invuln;
      if (hit) { boss.hurt(b.dmg, p, { poise: b.poise, big: b.perfect, bolt: true }); play('hit'); }
      if (open && boss.hp > 0) this.follow(p);
      if (hit || (p.y < 0 && p.y > -2)) fx.burst(p, { n: b.perfect ? 40 : 10, color: b.color, speed: b.perfect ? 14 : 8, size: .35, life: .4 });
      if (hit || p.y < 0 || b.life <= 0) { scene.remove(b.m); this.bolts.splice(i, 1); }
    }
  }

  /** Dogrywka po idealnym trafieniu: naelektryzowany boss ściąga piorun, a Otchłań wciąga okruchy strzału. */
  follow(p) {
    const { boss, fx } = this.G, h = this.vortex;
    if (this.volts > 0) {
      this.volts--; const at = boss.center.clone(), sky = at.clone(); sky.x += (Math.random() - .5) * 10; sky.y += 26; sky.z += (Math.random() - .5) * 10;
      fx.lightning(sky, at, BLUE, .3, .11); fx.lightning(sky, at, VIOLET, .25, .04); fx.burst(at, { n: 18, color: BLUE, speed: 11, size: .4, life: .4 }); fx.light(at, 0x88aaff, 160, .25); play('zap');
      boss.hurt(9, at, { poise: 3, source: 'combo' });
    }
    if (h && this.vortex === h && this.holds(boss.pos)) { h.fed = Math.min(8, (h.fed || 0) + 1); for (let i = 0; i < 7; i++) suction(fx, h.g.position, GOLD, 5); fx.lightning(p, h.g.position, GOLD, .2, .04); }
  }
  /** Iskry na bossie pokazują, ile piorunów jeszcze na nim siedzi. */
  updateVolts(dt) {
    if (this.volts <= 0) return; const { boss, fx } = this.G; if ((this.voltT -= dt) <= 0 || boss.hp <= 0) { this.volts = 0; return; }
    if (Math.random() < dt * 5 * this.volts) { const a = Math.random() * 7, b = a + 1 + Math.random(), y = (Math.random() - .5) * 4, at = (q, d) => new THREE.Vector3(boss.center.x + Math.cos(q) * 3.6, boss.center.y + y + d, boss.center.z + Math.sin(q) * 3.6); fx.lightning(at(a, 0), at(b, Math.random() * 2 - 1), BLUE, .14, .035); }
  }

  // --- łańcuch błyskawic: boss oraz kule w pobliżu kolejnych trafień
  chain() {
    const { player, boss, orbs, fx, aim } = this.G;
    play('lightning');
    let from = player.staffTip(), bossDone = boss.hp <= 0, orbHits = 0;
    const toBoss = boss.center.clone().sub(from);
    const aimed = !bossDone && toBoss.length() < 45 && toBoss.normalize().dot(aim.point.clone().sub(from).normalize()) > .93;
    const zap = (to) => {
      fx.lightning(from, to, BLUE, .4, .08);
      fx.lightning(from, to, VIOLET, .3, .035);
      fx.burst(to, { n: 16, color: BLUE, speed: 10, life: .4 });
      from = to.clone();
    };
    const zapBoss = () => {
      bossDone = true;
      zap(boss.center);
      boss.hurt(50 + orbHits * 5, boss.center, { big: true, poise: 14 + orbHits });
      fx.light(boss.center, 0x88aaff, 160, .35); this.volts = 3; this.voltT = 6;
      fx.shake(.25);
    };
    if (aimed) zapBoss();
    else zap(player.center.clone().add(aim.point.clone().sub(player.center).clampLength(0, 18)));
    for (let i = 0; i < 12; i++) {
      const o = orbs.nearest(from, 13);
      if (!o) break;
      const p = o.p.clone();
      orbs.kill(o); orbHits++;
      zap(p);
    }
    if (!bossDone && from.distanceTo(boss.center) < 14) zapBoss();
    if (this.vortex && !this.vortex.storm) { // piorun wpada w dziurę i zostaje w środku
      const p = this.vortex.g.position;
      zap(p); this.vortex.storm = true; this.vortex.zapT = .25; this.combine('Burza w dziurze!', BLUE, '#8fb4ff');
    }
  }

  // --- łączenie spelli: czarna dziura łapie to, co do niej wpadnie
  /** Przytrzymany przez dziurę Malgor nie uskoczy przed meteorem. */
  holds(p) { const h = this.vortex; return !!h && Math.hypot(h.g.position.x - p.x, h.g.position.z - p.z) < HOLE_R; }

  combine(name, color, css) {
    const { fx, hud } = this.G, p = this.vortex.g.position;
    hud.number(p, name, css, true); play('combine'); fx.shake(.35);
    fx.sphere(p, color, 6, .35); fx.ring(p, color, 12, .5); fx.light(p, new THREE.Color(...color).multiplyScalar(.2), 400, .5);
  }

  /** Meteor trafił w dziurę: słup ognia wiruje jeszcze chwilę i przypala wszystko w środku. */
  ignite(h) {
    h.fire = 0; h.end = h.t + 2.8; h.tickT = .2;
    this.combine('Ognisty wir!', FIRE, '#ffad6b');
    const u = h.g.userData.disk.material.uniforms; u.uO.value.setRGB(3.4, .7, .1); u.uI.value.setRGB(5, 3, .8);
    const m = h.tornado = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 1.6, 15, 40, 24, true).translate(0, 7.5, 0), new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; uniform float uT; void main(){ vUv=uv; vec3 p=position; float s=uv.y*uv.y; p.x+=sin(uT*5.+uv.y*6.)*s*1.3; p.z+=cos(uT*4.+uv.y*6.)*s*1.3; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: `uniform float uT, uA; varying vec2 vUv;
        void main(){ // twarde języki ognia jak w rysowanej animacji
          float a=vUv.x*6.2832, s=sin(a*3.+vUv.y*9.-uT*13.)+.6*sin(a*7.+vUv.y*15.-uT*19.)+.35*sin(a*2.-vUv.y*22.+uT*7.);
          float k=s*.5+.5-vUv.y*.75; float lo=step(.28,k), hi=step(.72,k);
          gl_FragColor=vec4(mix(vec3(1.5,.22,.04),vec3(3.4,1.7,.4),hi), lo*uA*(1.-vUv.y*.5)); }`,
    }));
    m.position.set(h.g.position.x, 0, h.g.position.z); this.G.scene.add(m);
  }

  endHole() {
    const h = this.vortex;
    if (!h) return;
    this.G.fx.dispose(h.g); if (h.tornado) this.G.fx.dispose(h.tornado);
    this.vortex = null; this.G.world.setLens(null);
  }

  /** Co się dzieje w połączonej dziurze; działa na bossa tylko w jej zasięgu. */
  updateCombo(h, p, dt) {
    const { fx, boss, orbs } = this.G, near = boss.hp > 0 && this.holds(boss.pos);
    if (h.storm && (h.zapT -= dt) <= 0) {
      h.zapT = .3;
      const o = orbs.nearest(p, 16), far = p.clone().add(new THREE.Vector3(Math.random() - .5, Math.random() * .6, Math.random() - .5).setLength(6));
      const to = near ? boss.center : o ? o.p.clone() : far;
      fx.lightning(p, to, BLUE, .28, .09); fx.lightning(p, far, VIOLET, .25, .04); fx.burst(to, { n: 12, color: BLUE, speed: 9, life: .35 });
      if (o) { orbs.kill(o); h.eaten++; }
      if (near) { boss.hurt(11, boss.center, { poise: 4, source: 'combo' }); play('zap'); }
    }
    if (h.blades) this.whirl(h, p, dt, near);
    if (!h.tornado || this.vortex !== h) return;
    h.fire += dt;
    const u = h.tornado.material.uniforms, left = h.end - h.t, s = Math.min(1, h.fire / .35) * Math.min(1, Math.max(.01, left / .3));
    u.uT.value = h.fire; u.uA.value = s * .9; h.tornado.scale.set(s, .3 + s * .7, s); h.tornado.rotation.y -= dt * 4;
    for (let i = 0; i < 3; i++) { const a = h.fire * 9 + i * 2.1, y = Math.random() * 12, r = 1.6 + y * .4; fx.burst({ x: p.x + Math.cos(a) * r, y, z: p.z + Math.sin(a) * r }, { n: 1, color: FIRE, speed: 3, up: 8, size: .8, life: .5 }); }
    if ((h.tickT -= dt) <= 0) { h.tickT = .25; fx.shake(.06); if (near) boss.hurt(14, boss.center, { poise: 3, source: 'combo' }); }
  }

  // --- czarna dziura
  hole() {
    const { scene, aim } = this.G;
    this.endHole();
    const g = vortexMesh();
    // jeśli obok spada już meteor, dziura otwiera się dokładnie pod nim
    const m = this.meteors.find((q) => Math.hypot(q.to.x - aim.ground.x, q.to.z - aim.ground.z) < HOLE_R);
    g.position.copy(m ? m.to : aim.ground).setY(2.6);
    if (m) m.hole = true;
    scene.add(g);
    this.vortex = { g, t: 0, eaten: 0, end: 3.4 };
    play('hole');
  }

  updateHole(dt) {
    const h = this.vortex, { fx, boss, orbs, player, world, hud } = this.G;
    if (!h) return;
    const DUR = h.end, p = h.g.position, disk = h.g.userData.disk;
    h.t += dt;
    disk.material.uniforms.uT.value = h.t;
    disk.rotation.y += dt * 2;
    const open = Math.min(1, h.t / .35), close = Math.min(1, Math.max(0, (DUR - h.t) / .25));
    h.g.scale.setScalar(Math.max(.01, (1 - (1 - open) ** 3) * close * (1 + h.eaten * .012)));
    world.setLens(p, 1.6 * h.g.scale.x, .65 * close);

    // kule lecą do środka
    for (const o of [...orbs.list]) {
      const d = o.p.distanceTo(p);
      if (d < 15) {
        o.v.addScaledVector(p.clone().sub(o.p).normalize(), dt * 75);
        o.v.clampLength(0, 22);
        o.pulled = true;
        if (d < 1.7) { orbs.kill(o, false); h.eaten++; if (h.eaten <= 4) player.heal(1); }
      }
    }
    if (Math.random() < dt * 60) suction(fx, p, VIOLET);
    this.updateCombo(h, p, dt);
    if (this.vortex !== h) return; // porażenie mogło skończyć fazę albo walkę
    if (h.t >= DUR) {
      const C = h.tornado ? FIRE : h.storm ? BLUE : h.blades ? GOLD : VIOLET;
      fx.sphere(p, C, 9, .45); fx.ring(p, C, 14, .7);
      fx.burst(p, { n: 160, color: C, speed: 26, size: .5, life: .9 });
      fx.light(p, 0xaa66ff, 700, .6); fx.shake(.5); play('boom');
      if (boss.hp > 0 && Math.hypot(p.x - boss.pos.x, p.z - boss.pos.z) < HOLE_R) {
        const n = Math.min(h.eaten, 20);
        boss.hurt(70 + n * 5 + (h.fed || 0) * 14, boss.center, { big: true, poise: 22 + n });
      }
      if (h.eaten) hud.number(p, `${h.eaten} pożarte`, '#c39bff');
      this.endHole();
    }
  }

  // --- meteor
  meteor() {
    const to = this.G.aim.ground.clone(), h = this.vortex, hole = !!h && !h.tornado && this.holds(to);
    if (hole) { to.copy(h.g.position).setY(0); h.end = Math.max(h.end, h.t + 1.5); } // dziura ściąga meteor i czeka na niego
    this.G.fx.telegraph(to, { r: 6.5, dur: 1.25, color: [.4, 1.8, 2.2] });
    fallingRock(this.G.fx, to, 1.25, 1);
    this.meteors.push({ to, t: 1.25, hole });
    play('fall');
  }

  updateMeteors(dt) {
    const { fx, boss } = this.G;
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.t -= dt;
      if (m.t < .5 && !m.seen) { m.seen = true; boss.tryEvade(m.to); }
      if (m.t > 0) continue;
      this.meteors.splice(i, 1);
      meteorImpact(this.G, m.to, 1);
      if (boss.hp > 0 && Math.hypot(m.to.x - boss.pos.x, m.to.z - boss.pos.z) < 6.5 + 2.5) boss.hurt(170, boss.center, { big: true, poise: 34 });
      if (m.hole && this.vortex && !this.vortex.tornado) this.ignite(this.vortex);
      fx.shake(.2);
      // słońce pęka, a odłamki same szukają bossa, więc nawet uniknięty meteor coś daje
      for (let j = 0; j < 5 && boss.hp > 0; j++) { const a = j / 5 * 6.283 + Math.random(); this.shoot({ dmg: 10, poise: 3, mat: 'fire', size: 1.7, color: FIRE, home: true, from: m.to.clone().setY(1.5) }); this.bolts.at(-1).v.set(Math.cos(a) * 20, 24, Math.sin(a) * 20); }
    }
  }
}

Object.assign(Spells.prototype, more);

export function fallingRock(fx, to, dur, size) {
  const rock = new THREE.Group();
  rock.add(
    new THREE.Mesh(shared('skala', () => new THREE.DodecahedronGeometry(1)), toon({ color: 0x3a2420, emissive: 0xff5a14, emissiveIntensity: 1.6, flatShading: true })),
    new THREE.Mesh(shared('luna', () => new THREE.SphereGeometry(1, 16, 12)), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .5, .1), transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false })));
  rock.children[0].scale.setScalar(1.7 * size); rock.children[1].scale.setScalar(2.2 * size);
  const start = to.clone().add(new THREE.Vector3(-14, 46, -10));
  fx.mesh(rock, dur, (k, dt) => {
    rock.position.lerpVectors(start, to, k * k);
    rock.rotation.x += dt * 6 / size; rock.rotation.y += dt * 4 / size;
    if (dt) fx.burst(rock.position, { n: 9, color: FIRE, speed: 3, size: 1.1 * size, life: .7, spread: 2 * size });
  });
}

export function meteorImpact(G, to, size) {
  const { fx } = G, p = to.clone().setY(1);
  fx.sphere(p, FIRE, 7.5 * size, .5); fx.ring(p, FIRE, 13 * size, .7); fx.ring(p, [4, 3, 1.5], 8 * size, .45);
  fx.burst(p, { n: 190, color: FIRE, speed: 24, size: .65, life: 1.2, gravity: 16, up: 9, drag: 1 });
  fx.light(p.clone().setY(3), 0xff7722, 900, .8); fx.shake(.6 * size); play('boom');
  const scorch = new THREE.Mesh(shared('slad', () => new THREE.CircleGeometry(3.6, 40).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ color: 0x08060a, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  scorch.position.set(p.x, .03, p.z);
  fx.mesh(scorch, 6, (k) => { scorch.material.opacity = .6 * (1 - k); });
}
