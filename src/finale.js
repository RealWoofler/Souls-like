import * as THREE from 'three';
import { play } from './audio.js?v=cb0275b6';
import { gash } from './demon.js?v=cb0275b6';
import { toon } from './toon.js?v=cb0275b6';
import { openRift } from './rift.js?v=cb0275b6';
import { perFrame } from './iskry.js?v=cb0275b6';
import { Return, BEGIN, END } from './oddaje.js?v=cb0275b6';

const $ = (id) => document.getElementById(id);
const { clamp, lerp, smoothstep } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BLOOD = [3.2, .22, .12], EMBER = [3, .75, .2];
// kolejne ujęcia: początek w sekundach
const BIND = 1.1, WAKE = 3.9, COIL = 5.3, CUT = 6, SWING = 6.2, HIT = 6.52, SKID = 6.86, HOLD = BEGIN;
/**
 * Pozy cięcia. L, R = nogi [udo, kolano], l = lewa ręka, r = prawa ręka i kostur, turn = obrót całego ciała, twist = skręt tułowia ponad biodrami,
 * edge = w którą stronę patrzy ostrze. Między pozami prowadzą sprężyny, więc najpierw ruszają biodra, potem tułów, ręka i na końcu kosa.
 */
const coil = { L: [.75, 1.0], R: [-.45, .75], bend: -.22, tilt: .12, turn: -.35, twist: -.6, l: [1.15, .3, .6], r: [.1, .75, .4, -1.2, -1.2], k: 12, edge: Math.PI };
const POSES = {
  coil, deep: { ...coil, L: [1.1, 1.65], R: [-.5, 1.35], bend: -.5, tilt: .22, turn: -.6, twist: -.95, r: [-.1, .95, .3, -1.2, -1.4], k: 16 },
  leap: { ...coil, L: [1.15, 1.3], R: [-.85, .35], bend: -.7, tilt: .25, turn: -.6, twist: -.95, r: [-.1, .95, .3, -1.2, -1.4], k: 24 },
  swing: { L: [-.35, .35], R: [.95, 1.1], bend: -.35, tilt: .3, turn: .95, twist: .85, l: [-.9, -.9, .5], r: [1.4, .05, .12, -1.28, .25], k: 26, edge: Math.PI },
  brake: { L: [.1, 1.5], R: [1.15, .75], bend: -.3, tilt: -.1, turn: .25, twist: .55, l: [-.5, -1.3, .4], r: [.95, -.3, .25, -1.75, .9], k: 16, edge: Math.PI },
};
const TURNED = 9.3; // cięcie montażowe z klęczącego maga na ujęcie zza jego pleców
const FALL = 1.1; // ile przed chwilą zero trwa odrzut po ostatnim ciosie
const SPEARS = 8, BEHIND = 17; // ile łańcuchów przykuwa Malgora i jak daleko za nim staje mag

/**
 * Egzekucja: Malgor dostaje ostatni cios, łańcuchy z areny przykuwają go do ziemi, mag przemienia się i przecina go jednym cięciem.
 * Od chwili po cięciu scenę prowadzi oddaje.js: Malgor rozpada się na dwie połówki, a siedem zaklęć wyrywa się z przekroju i wraca do maga.
 */
/** Płynne przejście przez kolejne klatki [sekunda, [liczby]]: bez przeskoków i bez przestrzelenia poza skrajne położenia. */
export function along(keys, t) {
  let i = keys.findLastIndex((k) => t >= k[0]); if (i < 0) return [...keys[0][1]]; if (i >= keys.length - 1) return [...keys.at(-1)[1]];
  const [a, A] = keys[i], [b, B] = keys[i + 1], h = b - a, u = (t - a) / h;
  return A.map((p, j) => {
    const q = B[j], d = (q - p) / h, slope = (x, y) => (x * y <= 0 ? 0 : 2 * x * y / (x + y)), P = keys[i - 1], N = keys[i + 2];
    const m = P ? slope((p - P[1][j]) / (a - P[0]), d) : 0, n = N ? slope(d, (N[1][j] - q) / (N[0] - b)) : 0;
    return p + (q - p) * u * u * (3 - 2 * u) + h * u * (1 - u) * (m * (1 - u) - n * u);
  });
}

export class Finale {
  constructor(G) {
    this.G = G; this.on = false; this.scale = 1;
    // gruz i krzepnąca krew: jedna siatka na wszystkie kawałki
    this.rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.5), toon({ color: 0xffffff, flatShading: true }), 300);
    this.rubble.frustumCulled = false; this.rubble.castShadow = true; this.rubble.count = 0; this.bits = [];
    this.rubble.setColorAt(0, new THREE.Color()); // kolory muszą istnieć od początku
    G.scene.add(this.rubble); if (new.target === Finale) this.back = new Return(this);
  }

  start(done) {
    const { player, boss, hud, orbs, shards, arena, ult, fx, world } = this.G;
    this.on = true; this.done = done; this.ended = this.hushed = false; this.shot = 0;
    orbs.clear(); shards.reset(); this.G.spells.reset(); ult.chains.clear();
    for (const p of arena.plates) { arena.clear(p); p.sway = 0; } for (const s of arena.rocks) s.off = true; // super atak, który dobił Malgora, już nie faluje podłogą i nie podnosi z niej skał: mag stoi pewnie
    // staną naprzeciw siebie na środku, z miejscem na kadr: Malgora odrzuca tam cios, a mag zmienia miejsce poza kadrem
    const d = player.pos.clone().sub(boss.pos).setY(0);
    if (d.lengthSq() < .01) d.set(0, 0, 1);
    d.normalize();
    const face = Math.atan2(d.x, d.z); this.launch(FALL, BIND, d.clone().multiplyScalar(14), face, face);
    this.dir = d; this.right = new THREE.Vector3(d.z, 0, -d.x); this.look = new THREE.Vector3(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3();
    // płaszczyzna cięcia: wzdłuż drogi maga, pochylona na bok
    this.slope = this.right.clone().multiplyScalar(Math.cos(.55)).add(new THREE.Vector3(0, Math.sin(.55), 0));
    this.normal = new THREE.Vector3().crossVectors(this.slope, d).normalize(); if (this.normal.y < 0) this.normal.negate();
    boss.hoverTo = 5; boss.recoil = 1; boss.flash = 1;
    $('hud').classList.add('cine'); $('cine').hidden = false; $('combo').hidden = true;
    ult.lines.clearRect(0, 0, 9999, 9999);
    $('cine-title').textContent = ''; $('skip').hidden = false; hud.attack('');
    world.setDark(1); fx.shake(.8); play('impact');
  }

  /**
   * Ostatni cios bez cięcia montażowego: boss leci stamtąd, gdzie go trafiło, na środek areny, a kamera płynie za nim prosto z walki do pierwszego ujęcia.
   * fall = ile trwa odrzut przed chwilą zero, end = kiedy zaczyna się pierwsze ujęcie, spot i yaw = gdzie ma stanąć mag, gdy nikt nie patrzy.
   */
  launch(fall, end, spot, yaw, turn) {
    const { boss, player, camera } = this.G, B = boss.center, fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), far = Math.max(6, camera.position.distanceTo(B));
    this.t = -fall; this.scale = .1; this.body = null;
    this.blow = { fall, end, spot, yaw, turn, cam: camera.position.clone(), look: camera.position.clone().addScaledVector(fwd, far), fov: camera.fov, from: boss.pos.clone(), angle: boss.angle, hop: boss.fell?.air || 0, away: Math.atan2(boss.pos.x, boss.pos.z), gone: false, dust: 0 };
    if (player.warpT < .2) player.pos.copy(player.warpTo); player.warpT = 9; player.body.visible = true; player.body.scale.setScalar(1);
    Object.assign(player, { dashT: 0, hurtT: 0, castT: .5, thrust: 1.25, held: null, pose: null, act: null });
  }
  /** Mag staje na swoim miejscu do sceny. */
  place() { const { player } = this.G, b = this.blow; if (!b || b.gone) return; b.gone = true; player.pos.copy(b.spot); player.vel.set(0, 0, 0); player.grounded = true; player.warpT = 9; player.body.visible = true; player.body.scale.setScalar(1); this.G.yaw = b.yaw; this.G.pitch = 0; }
  seen(p, cam) { return [.2, 1, 2.2].some((y) => { const v = new THREE.Vector3(p.x, p.y + y, p.z).project(cam); return v.z < 1 && Math.abs(v.x) < 1.25 && Math.abs(v.y) < 1.25; }); }
  /** Lot bossa i dobieg maga; wywoływane co klatkę, aż zacznie się pierwsze ujęcie. Zwraca postęp lotu 0..1. */
  soar(dt) {
    const { boss, player, camera } = this.G, b = this.blow, s = this.t + b.fall, k = clamp((s - .12) / 1.15, 0, 1);
    this.scale = s < .12 ? .1 : lerp(.45, 1, smoothstep(s, .12, .9));
    boss.pos.copy(b.from).multiplyScalar((1 - k) ** 2.4);
    if (!b.gone) { // rozpęd z walki wygasa sam, a ze skoku mag normalnie ląduje
      const w = dt * this.scale, p = player.pos, v = player.vel; v.x *= Math.exp(-5 * w); v.z *= Math.exp(-5 * w); if (p.y > 0) v.y -= 28 * w; p.addScaledVector(v, w); if (p.y <= 0) { p.y = 0; v.y = 0; player.grounded = true; }
      const r = Math.hypot(p.x, p.z); if (r > 30) { p.x *= 30 / r; p.z *= 30 / r; }
      if (b.warp !== undefined) { b.warp += dt; player.warpT = b.warp; if (b.warp > .12) { const w = b.warp; this.place(); player.warpT = w + .05; b.out = true; } }
      else if (s > .2 && !this.seen(p, camera) && !this.seen(b.spot, camera)) this.place();
      else if (this.t > b.end * .55) { b.warp = 0; openRift(this.G, p.clone(), b.spot, .17); play('dash'); } // cały czas w kadrze: przeskakuje szczeliną, jak w walce
    } else if (b.out) { player.warpT += dt; if (player.warpT > 1) b.out = false; }
    player.center.set(player.pos.x, player.pos.y + 1, player.pos.z); return k;
  }
  /** Kamera: pos i look wskazują już pierwsze ujęcie, a tu dopiero do niego płynie, okrążając bossa. */
  approach(pos, look, fov) {
    const { boss } = this.G, b = this.blow, s = this.t + b.fall, u = clamp(s / (b.end + b.fall), 0, 1), soft = (x, a, c) => { const q = clamp((x - a) / (c - a), 0, 1); return q * q * q * (q * (q * 6 - 15) + 10); };
    const x0 = b.cam.x - b.from.x, z0 = b.cam.z - b.from.z, a0 = Math.atan2(x0, z0), r0 = Math.hypot(x0, z0), a1 = Math.atan2(pos.x, pos.z), r1 = Math.hypot(pos.x, pos.z), mid = Math.min(r0, Math.max(9, Math.min(r1, 12)));
    const a = a0 + wrap(a1 - a0) * soft(u, .12, 1), r = lerp(lerp(r0, mid, soft(u, 0, .62)), r1, soft(u, .4, 1)), go = 1 - soft(u, 0, .72), y = lerp(b.cam.y, pos.y, soft(u, .1, 1));
    const L = b.look.clone().lerp(boss.center, soft(u, 0, .45)).lerp(look, soft(u, .45, 1));
    pos.set(b.from.x * go + Math.sin(a) * r, y, b.from.z * go + Math.cos(a) * r); look.copy(L); return lerp(b.fov, fov, soft(u, 0, 1));
  }

  stop() {
    this.back?.stop(); this.bits.length = 0; this.rubble.count = 0;
    if (!this.on) return;
    this.on = false; this.scale = 1; this.rest(); this.flash(0); $('impact').className = '';
    $('cine').hidden = $('skip').hidden = true; $('hud').classList.remove('cine');
    this.G.ult.demon.show(0); this.G.world.setDark(0, true);
    this.G.camera.fov = 65; this.G.camera.updateProjectionMatrix();
  }

  /** Koniec odgrywania: ciało wraca do zwykłego ruchu. */
  rest() { this.body = this.G.player.act = null; this.G.ult.demon.wipe(); }

  /** Filtr na cały ekran przez s sekund; kind to klasa z style.css (#impact.demon, .krach). */
  flash(s, kind = 'demon') { this.flashT = s; $('impact').className = kind; $('impact').hidden = s <= 0; }

  /** dt to prawdziwy czas; świat w tym ujęciu płynie z prędkością this.scale. */
  update(dt) {
    const { boss, player, fx, world, arena, input, ult } = this.G, { chains, demon } = ult;
    this.step = dt;
    const from = this.t, t = this.t += dt, at = (x) => from < x && t >= x;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash(0);
    if (!this.ended && t > 1 && input.pressed('Space', 'Enter')) { this.skip(); return; }
    if (t >= END && !this.ended) { this.ended = true; $('cine').hidden = $('skip').hidden = true; this.done(); }

    if (t < BIND) { // odrzut: koziołkuje w powietrzu i wyhamowuje nad środkiem areny
      const k = this.soar(dt), b = this.blow; boss.angle = b.angle + wrap(b.turn - b.angle) * smoothstep(k, 0, .9); boss.tilt.set(-.75 * Math.sin(Math.min(1, k * 1.15) * Math.PI) + .1 * k, 0, .4 * Math.sin(k * Math.PI * 2) * (1 - k));
      if (Math.random() < dt * 50 * (1 - k)) fx.burst(boss.center, { n: 3, color: BLOOD, speed: 6, size: .45, life: .7, gravity: 16 });
    }
    if (at(BIND)) this.place();

    // 1. łańcuchy wyskakują z areny, jeden po drugim, i ściągają go w dół
    if (at(BIND)) { this.scale = 1; boss.mouthTo = 1; boss.spreadTo = .5; play('roar'); }
    if (t > BIND && t < WAKE && this.shot < SPEARS && t > BIND + .35 + this.shot * .25 - this.shot ** 2 * .008) this.spear(this.shot++);
    if (t > BIND && t < CUT) { // szarpie się coraz słabiej
      const fight = 1 - smoothstep(t, WAKE - .4, CUT) * .7;
      boss.tilt.set((Math.sin(t * 23) * .09 + .1) * fight, 0, Math.sin(t * 17) * .16 * fight);
      boss.angle = Math.atan2(this.dir.x, this.dir.z) + Math.sin(t * 9) * .12 * fight;
      boss.hands.forEach((h, i) => {
        if (this.shot < 3 + i * 2) return; // dłonie przybite do ziemi
        const p = this.right.clone().multiplyScalar(h.sx * 7).addScaledVector(this.dir, 3); h.over = { x: p.x, y: .8 + Math.max(0, Math.sin(t * 13 + i)) * .5 * fight, z: p.z, size: 1 };
      });
    }

    // 2. mag się przemienia
    if (at(WAKE)) { play('ultcharge'); this.scale = .7; boss.mouthTo = .25; }
    if (at(WAKE + .85)) { demon.molt(16); demon.beat(1.1); fx.shake(.45); fx.ring(player.pos, BLOOD, 7, .6); play('thud'); player.vel.copy(this.dir).multiplyScalar(6); }
    if (at(HOLD + .95)) demon.molt(22); // skrzydła rozsypują się w pióra
    if (t > WAKE && t < CUT) {
      demon.fly(dt, clamp((t - WAKE - .15) / .8, 0, 1), t > COIL ? { open: 1.05, back: .45, lift: .75, amp: 0, size: 1 } : { amp: t > WAKE + 1 ? .14 : 0, rate: .5, lift: .12, size: 1 }); // powolny oddech
      if (Math.random() < dt * 40) fx.burst({ x: player.pos.x, y: .1, z: player.pos.z }, { n: 2, color: EMBER, speed: .8, up: 6, size: .09, life: 1, spread: 4 });
    }

    // 3. zamach: mag schodzi nisko i odciąga kosę za siebie
    if (at(COIL)) { this.body = 1; player.act = POSES.coil; this.cutFrom = player.pos.clone(); this.cutTo = this.dir.clone().multiplyScalar(-BEHIND); play('draw'); }
    if (at(COIL + .22)) player.act = POSES.deep;
    if (t > COIL && t < CUT) player.pos.copy(this.cutFrom).addScaledVector(this.dir, .8 * smoothstep(t, COIL + .1, CUT));

    // wybicie: rusza tak, że pęka pod nim podłoga
    if (at(CUT)) {
      player.act = POSES.leap; demon.beat(1.6); player.vel.copy(this.dir).multiplyScalar(-26); play('lunge'); fx.shake(.6);
      fx.ring(player.pos, EMBER, 8, .4); fx.burst(player.pos, { n: 70, color: EMBER, speed: 11, up: 4, size: .08, life: .6, gravity: 14 });
      for (let i = 0; i < 14; i++) this.bit(player.pos.clone().setY(.2), .12 + Math.random() * .3, 8, 0x241b3a);
    }
    if (t > CUT && t < SWING) player.pos.copy(this.dir).multiplyScalar(lerp(14.8, 5, ((t - CUT) / (SWING - CUT)) ** 1.6));

    // zwolnione tempo: cały ciężar ciała idzie w ostrze
    if (at(SWING)) { this.scale = .3; this.body = .42; player.vel.copy(this.dir).multiplyScalar(-22); }
    if (at(SWING + .13)) { player.act = POSES.swing; play('whoosh'); }
    if (t > SWING && t < HIT) player.pos.copy(this.dir).multiplyScalar(lerp(14, 10.4, (t - SWING) / (HIT - SWING))).setY(.25 + Math.sin((t - SWING) / (HIT - SWING) * Math.PI) * .25);

    // trafienie
    if (at(HIT)) {
      this.scale = .5; this.body = 1; demon.wipe(); play('sever'); fx.shake(.8); this.flash(.07); boss.recoil = 1; boss.flash = 1;
      const s = this.slope, B = boss.center, m = gash(B.clone().addScaledVector(this.dir, 19).addScaledVector(s, 3.5), B.clone().addScaledVector(this.dir, -19).addScaledVector(s, -3.5), 4.2, BLOOD), v = m.material.uniforms;
      fx.mesh(m, .3, (k) => { v.uTo.value = Math.min(1, .05 + k * 4); v.uFrom.value = Math.max(0, k * 1.6 - .7); v.uW.value = 1 - k ** 2; m.userData.face(this.G.camera); });
    }
    if (t > HIT && t < SKID) player.pos.copy(this.dir).multiplyScalar(lerp(8, -BEHIND + 7, 1 - (1 - clamp((t - HIT) / .16, 0, 1)) ** 2));

    // hamowanie: rozpęd niesie go dalej, buty i ostrze krzeszą iskry
    if (at(SKID)) { player.act = POSES.brake; player.vel.copy(this.dir).multiplyScalar(-16); demon.beat(-1.2); play('skid'); }
    if (t > SKID && t < HOLD) {
      const k = (t - SKID) / (HOLD - SKID), p = player.pos.copy(this.dir).multiplyScalar(-BEHIND + 7 * (1 - k) ** 2.6);
      for (let i = k < .8 ? perFrame(1, dt) : 0; i--;) {
        fx.burst({ x: p.x, y: .08, z: p.z }, { n: 4, color: EMBER, speed: 4 * (1 - k) + 1, up: 3.5, size: .16, life: .4, gravity: 12, spread: .5 });
        this.bit(p.clone().setY(.1), .05 + Math.random() * .1, 5, 0x241b3a);
      }
    }
    if (t > COIL && t < HOLD + .4) { const b = demon.blade.rotation, e = player.act?.edge ?? Math.PI / 2; b.y += (e - b.y) * (1 - Math.exp(-14 * dt)); }
    if (at(HOLD + .1)) this.body = .7;
    if (t > CUT) {
      const still = t > HOLD, want = t < HIT ? { open: .3, back: .9, lift: .25 } : t < SKID ? { open: .15, back: .8 } : !still ? { open: 1.1, back: .3, lift: .75 } : { open: .5, back: .62 };
      demon.fly(dt * (this.body ?? Math.max(.6, this.scale)), 1 - smoothstep(t, HOLD + .7, HOLD + 1.6), { amp: still ? .06 : 0, rate: .45, size: 1, ...want }); // po cięciu składa je za plecami
      if (still) player.pos.copy(this.cutTo); // przyklęk po cięciu i cały dalszy ruch prowadzi oddaje.js
    }

    // 4. cisza, a po niej wszystko, co pożarł, wraca do maga
    if (at(HOLD)) { this.scale = .12; boss.tilt.set(0, 0, 0); this.back.begin(this.dir); }
    if (t > HOLD) { this.scale = lerp(.12, 1, smoothstep(t, HOLD + .35, HOLD + 1)); if (t > HOLD + .1) this.body = lerp(.22, 1, smoothstep(t, HOLD + .25, HOLD + 1)); /* z cięcia wraca w przyklęk powoli */ this.back.update(dt, from, t); }
    this.fly(dt * this.scale);
  }

  /** Łańcuch wystrzeliwuje z ziemi, wbija się w Malgora i oplata go pętlą. */
  spear(i) {
    const { fx, ult, boss } = this.G, a = boss.angle + Math.PI / SPEARS + i * Math.PI * 2 * 3 / SPEARS, p = new THREE.Vector3(Math.sin(a) * 13, .05, Math.cos(a) * 13);
    fx.burst(p, { n: 18, color: BLOOD, speed: 5, up: 7, gravity: 14, size: .4, life: .6 }); fx.ring(p, BLOOD, 2.4, .35); play('chain');
    ult.chains.spear(p, () => {
      boss.recoil = .6; boss.flash = .5; fx.shake(.4);
      boss.hoverTo = lerp(5, 3.3, (i + 1) / SPEARS); if (i % 3 === 2) play('roar');
      fx.burst(boss.center, { n: 24, color: BLOOD, speed: 13, size: .45, life: .6, gravity: 16 });
      if (i < 6) ult.chains.bind(new THREE.Vector3(Math.cos(i * 2.1), Math.sin(i * 2.1) * .7, Math.sin(i * 1.3) * .5), i % 2 === 0);
    });
  }

  bit(p, size, force, color) {
    if (this.bits.length >= 300) return;
    const v = new THREE.Vector3().randomDirection().multiplyScalar(force * (.35 + Math.random() * .75)); v.y = Math.abs(v.y) * 1.1 + 2;
    if (force > 10 && v.x * this.dir.x + v.z * this.dir.z < -.3 * Math.hypot(v.x, v.z)) { v.x *= .2; v.z *= .2; } // gruz nie zasłania maga
    this.rubble.setColorAt(this.bits.length, new THREE.Color(color)); this.rubble.instanceColor.needsUpdate = true;
    this.bits.push({ p: p.clone(), v, q: new THREE.Quaternion().random(), w: new THREE.Vector3().randomDirection(), s: new THREE.Vector3(1, .6 + Math.random() * .6, .7 + Math.random() * .6).multiplyScalar(size), r: size * .3, rest: false });
  }

  fly(dt) {
    const M = this.m4 ||= new THREE.Matrix4(), Q = this.q4 ||= new THREE.Quaternion();
    this.bits.forEach((b, i) => {
      if (!b.rest) {
        b.v.y -= 24 * dt; b.p.addScaledVector(b.v, dt); b.q.premultiply(Q.setFromAxisAngle(b.w, dt * b.v.length() * .6));
        if (b.p.y < b.r && b.v.y < 0 && Math.hypot(b.p.x, b.p.z) < 32) { b.p.y = b.r; b.v.y *= -.3; b.v.x *= .55; b.v.z *= .55; if (b.v.length() < 1.2) b.rest = true; }
        if (b.p.y < -60) b.rest = true;
      }
      this.rubble.setMatrixAt(i, M.compose(b.p, b.q, b.s));
    });
    this.rubble.count = this.bits.length; this.rubble.instanceMatrix.needsUpdate = true;
  }

  skip() {
    const { ult, boss } = this.G;
    this.place(); ult.chains.clear(); ult.demon.show(0); this.flash(0); this.scale = 1; this.rest(); boss.pos.set(0, 0, 0); boss.stunned = false;
    this.cutFrom = this.cutTo = this.dir.clone().multiplyScalar(-BEHIND); this.t = END; this.hushed = true;
    if (!this.back.on) this.back.begin(this.dir); this.back.settle();
  }

  get part() { const t = this.t; return t < BIND ? 'blow' : t < WAKE ? 'bind' : t < COIL ? 'wake' : t < HOLD ? 'still' : this.hushed ? '' : this.back.part || 'still'; }

  camera(cam) {
    const { boss, player, fx, time } = this.G, { dir, right, look } = this, t = Math.max(this.t, BIND), pos = cam.position, B = boss.center, P = player.pos;
    let fov = 50, roll = 0; if (player.pos.y < .01) player.plant(t < SKID ? 0 : t < HOLD ? 1 : this.back.knelt); // ciało jest już ułożone: buty nie wchodzą w posadzkę
    if (t > SWING && t < SKID + .5) this.G.ult.demon.trail(this.step, t > SWING + .13 && t < HIT); // ręka i kosa są już na swoich miejscach w tej klatce
    if (t < WAKE) { // nisko, krąży wokół przykuwanego Malgora; mag bywa na jej drodze, więc na ten czas znika
      player.mesh.visible = this.t < BIND;
      const k = (t - BIND) / (WAKE - BIND), a = .95 - k * 1.25, r = 16.5 - k * 3;
      pos.copy(dir).multiplyScalar(Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r).setY(1.3 + k * .6); look.copy(B).setY(B.y * .9); fov = 58; roll = .07 - k * .1;
    } else if (t < COIL) { // powolny najazd na maga i rozkładające się skrzydła
      const k = (t - WAKE) / (COIL - WAKE), e = 1 - (1 - k) ** 2;
      player.glow.intensity = 1.5;
      pos.copy(P).addScaledVector(dir, -7 + e * 1.6).addScaledVector(right, 1.1 - e * .7).setY(.7 + e * .5); look.copy(P).setY(1.75 + e * .25); fov = 46 - e * 6;
    } else if (t < SWING) { // zza pleców, przy ziemi: zamach, a potem mag wystrzeliwuje w stronę Malgora
      const k = clamp((t - COIL) / (CUT - COIL), 0, 1), z = clamp((t - CUT) / (SWING - CUT), 0, 1), A = this.cutFrom;
      player.glow.intensity = 1.4;
      pos.copy(A).addScaledVector(dir, 4.6 + k * .5 - z * 2.5).addScaledVector(right, 2.7 - k * .3).setY(.75); look.copy(A).addScaledVector(dir, -2.5 - z * 5).addScaledVector(right, .35 * (1 - z)).setY(1.5 + z * .5); fov = 52 + z * 24; roll = -.05 * k;
    } else if (t < HIT) { // twarzą w twarz z ostrzem
      const k = (t - SWING) / (HIT - SWING);
      player.glow.intensity = 1.4;
      pos.copy(P).addScaledVector(dir, -4.1 + k * .5).addScaledVector(right, -1.5 + k * .3).setY(.8); look.copy(P).setY(P.y + 1.15).addScaledVector(right, .25); fov = 50 + k * 6; roll = .10 - k * .16;
    } else if (t < SKID) { // z boku: smuga przecina cały kadr
      const k = (t - HIT) / (SKID - HIT);
      pos.copy(right).multiplyScalar(-25 + k * 1.5).addScaledVector(dir, -2).setY(3.4); look.set(0, 3.6, 0); fov = 60; roll = -.05;
    } else if (t > TURNED) fov = this.back.camera(cam, look); // skok, rozdarcie, rozpętane zaklęcia i odjazd
    else { // mag na pierwszym planie, tyłem do tego, co zrobił; Malgor w głębi obraca się za nim
      const H = this.cutTo, d = 5.2 - Math.max(0, t - HOLD) * .12;
      player.glow.intensity = 1.4;
      pos.copy(H).addScaledVector(dir, -d).addScaledVector(right, -4.1).setY(1);
      const a = this.v1.copy(H).sub(pos).setY(0).normalize(), b = this.v2.copy(pos).negate().setY(0).normalize();
      look.copy(pos).addScaledVector(a, 5).addScaledVector(b, 5).setY(2.7);
    }
    if (this.t < BIND) { fov = this.approach(pos, look, fov); roll *= smoothstep(this.t, 0, BIND); }
    const s = fx.trauma ** 2 * .3;
    look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.4 && t < WAKE) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
  }
}