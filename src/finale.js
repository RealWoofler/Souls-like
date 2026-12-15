import * as THREE from 'three';
import { play } from './audio.js?v=376cd87d';
import { gash } from './demon.js?v=376cd87d';
import { toon } from './toon.js?v=376cd87d';
import { openRift } from './rift.js?v=376cd87d';

const $ = (id) => document.getElementById(id);
const { clamp, lerp, smoothstep } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BLOOD = [3.2, .22, .12], EMBER = [3, .75, .2];
// kolejne ujęcia: początek w sekundach
const BIND = 1.1, WAKE = 3.9, COIL = 5.3, CUT = 6, SWING = 6.2, HIT = 6.52, SKID = 6.86, HOLD = 7.7, SPLIT = 8.6, BURST = 10.2, END = 13.7;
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
const FALL = 1.1; // ile przed chwilą zero trwa odrzut po ostatnim ciosie
const SPEARS = 8, BEHIND = 17; // ile łańcuchów przykuwa Malgora i jak daleko za nim staje mag

/**
 * Egzekucja: Malgor dostaje ostatni cios, łańcuchy z areny przykuwają go do ziemi, mag przemienia się i przecina go jednym cięciem.
 * Przez chwilę nic się nie dzieje, potem ciało rozjeżdża się na dwie połowy i wybucha, a mag nawet się nie ogląda.
 */
export class Finale {
  constructor(G) {
    this.G = G; this.on = false; this.scale = 1; this.halves = [];
    G.world.renderer.localClippingEnabled = true;
    // gruz i krzepnąca krew: jedna siatka na wszystkie kawałki
    this.rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.5), toon({ color: 0xffffff, flatShading: true }), 300);
    this.rubble.frustumCulled = false; this.rubble.castShadow = true; this.rubble.count = 0; this.bits = [];
    this.rubble.setColorAt(0, new THREE.Color()); // kolory muszą istnieć od początku
    G.scene.add(this.rubble);
  }

  start(done) {
    const { player, boss, hud, orbs, shards, arena, ult, fx, world } = this.G;
    this.on = true; this.done = done; this.ended = false; this.shot = 0;
    orbs.clear(); shards.reset(); this.G.spells.reset(); ult.chains.clear();
    for (const p of arena.plates) arena.clear(p);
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
    this.clearBodies(); this.bits.length = 0; this.rubble.count = 0;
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
    if (at(BURST + 1.5)) demon.molt(22); // skrzydła rozsypują się w pióra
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
      if (k < .8 && Math.random() < dt * 90) {
        fx.burst({ x: p.x, y: .08, z: p.z }, { n: 4, color: EMBER, speed: 4 * (1 - k) + 1, up: 3.5, size: .16, life: .4, gravity: 12, spread: .5 });
        this.bit(p.clone().setY(.1), .05 + Math.random() * .1, 5, 0x241b3a);
      }
    }
    if (t > COIL && t < HOLD + .4) { const b = demon.blade.rotation, e = player.act?.edge ?? Math.PI / 2; b.y += (e - b.y) * (1 - Math.exp(-14 * dt)); }
    if (at(HOLD + .1)) { player.act = null; player.squash = 1; this.body = .7; }
    if (at(BURST)) this.body = null;
    if (t > CUT) {
      const still = t > HOLD, want = t < HIT ? { open: .3, back: .9, lift: .25 } : t < SKID ? { open: .15, back: .8 } : !still ? { open: 1.1, back: .3, lift: .75 } : { open: .5, back: .62 };
      demon.fly(dt * (this.body ?? Math.max(.6, this.scale)), 1 - smoothstep(t, BURST + 1.2, BURST + 2.2), { amp: still ? .06 : 0, rate: .45, size: 1, ...want }); // po cięciu składa je za plecami
      if (still) { player.pos.copy(this.cutTo); if (!player.act) player.squash = Math.max(player.squash, .85 * (1 - smoothstep(t, BURST + .5, BURST + 1.6))); } // przyklęk po cięciu, potem powoli wstaje
    }

    // 4. cisza: tylko cienka rysa przez całe ciało
    if (at(HOLD)) {
      this.scale = .12; boss.tilt.set(0, 0, 0); boss.mouthTo = .15; boss.angle = Math.atan2(this.dir.x, this.dir.z);
      const s = this.slope, m = gash(s.clone().multiplyScalar(6.4), s.clone().multiplyScalar(-6.4), .34, BLOOD), v = m.material.uniforms;
      this.scar = fx.mesh(m, 60, () => { v.uTo.value = clamp((this.t - HOLD - .2) / .4, .02, 1); m.position.copy(boss.center).addScaledVector(this.dir, -4); m.userData.face(this.G.camera); });
    }

    // 5. rozpada się na dwie połowy
    if (at(SPLIT)) {
      this.scale = .55; fx.remove(this.scar); chains.burst(); chains.loose = chains.loose.filter((_, i) => i % 4 === 0); this.split();
      play('rip'); play('boom'); fx.shake(.7); this.flash(.08);
    }
    if (t > SPLIT && t < BURST) this.slide(t - SPLIT, dt);
    if (at(BURST)) this.burst();

    // 6. na ziemię spadają resztki, mag się nie ogląda
    if (t > BURST && t < END + 4 && Math.random() < dt * 22) {
      const a = Math.random() * 7, r = 4 + Math.random() * 20;
      fx.burst({ x: Math.cos(a) * r, y: 11, z: Math.sin(a) * r }, { n: 1, color: Math.random() < .5 ? EMBER : BLOOD, speed: .8, up: -1.6, drag: .1, size: .28, life: 5 });
    }
    if (at(BURST + 1.75)) { play('thud'); play('crack'); fx.shake(.35); }
    player.gold = smoothstep(t, BURST + 2, BURST + 3.4);
    if (at(END)) world.setDark(.55);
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

  /** Dwie kopie Malgora, każda obcięta swoją stroną płaszczyzny. W przekroju widać rozżarzone wnętrze. */
  split() {
    const { boss, scene } = this.G, C = boss.center.clone();
    boss.mesh.updateMatrixWorld();
    for (const side of [1, -1]) {
      const g = new THREE.Group(), body = boss.mesh.clone(), plane = new THREE.Plane(), done = new Map();
      const drop = []; body.traverse((o) => { if (o.isLight) drop.push(o); }); for (const o of drop) o.removeFromParent();
      body.traverse((o) => {
        if (!o.isMesh) return;
        let m = done.get(o.material);
        if (!m) {
          m = o.material.clone(); m.side = THREE.DoubleSide; m.clippingPlanes = [plane]; m.clipShadows = true;
          m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, '  if (!gl_FrontFacing) gl_FragColor = vec4(mix(vec3(.10,.004,.012), vec3(1.5,.10,.04), step(.2, sin(gl_FragCoord.x * .09 + sin(gl_FragCoord.y * .07) * 2.) * sin(gl_FragCoord.y * .11))), 1.);\n}'); };
          m.customProgramCacheKey = () => 'przekroj';
          done.set(o.material, m);
        }
        o.material = m;
      });
      body.position.sub(C); g.add(body); g.position.copy(C); scene.add(g);
      this.halves.push({ g, side, plane, mats: [...done.values()], C });
    }
    this.hide(); this.slide(0, 0);
  }

  /** Górna połowa zjeżdża po cięciu i wali się na ziemię, dolna osiada. */
  slide(t, dt) {
    const { fx } = this.G, q = t / (BURST - SPLIT);
    for (const h of this.halves) {
      const up = h.side > 0, g = h.g;
      const along = up ? 5.2 * Math.min(1, q * 1.12) ** 2.2 : -.7 * q, fall = up ? .9 * q ** 3 : 1.3 * q ** 2;
      g.position.copy(h.C).addScaledVector(this.slope, -along).addScaledVector(this.normal, h.side * .16 * Math.min(1, q * 8)).addScaledVector(this.dir, up ? -q * .6 : 0); g.position.y -= fall;
      g.quaternion.setFromAxisAngle(this.dir, (up ? 1 : -.22) * q ** 2 * .75 * (this.slope.dot(this.right) > 0 ? 1 : -1));
      h.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3().copy(this.normal).multiplyScalar(h.side).applyQuaternion(g.quaternion), g.position);
    }
    if (dt) for (let i = 0; i < 2; i++) { // z rozcięcia leje się krew i żar
      const p = this.halves[1].g.position.clone().addScaledVector(this.slope, (Math.random() - .5) * 7).addScaledVector(this.dir, (Math.random() - .5) * 5);
      fx.burst(p, { n: 1, color: Math.random() < .3 ? EMBER : BLOOD, speed: 4, up: 4, gravity: 18, size: .4, life: .9 });
      if (Math.random() < .5) this.bit(p, .12 + Math.random() * .2, 5, 0x5a0712);
    }
  }

  /** Wybuch: czarny słup z krwawą obwódką, gruz na całą arenę i fala, która rozrywa podłogę. */
  burst() {
    const { fx, world, arena, boss, player, scene } = this.G, p = new THREE.Vector3(0, 2.6, 0);
    this.scale = .5; this.clearBodies(); this.hide();
    world.setMood(.001); arena.phase = 1; arena.starfall([2.6, .16, .1], .5, this.dir.clone().multiplyScalar(-BEHIND - 3)); // pod magiem i kamerą podłoga stoi
    for (const s of arena.rocks) s.off = Math.hypot(s.x + this.dir.x * (BEHIND + 3), s.z + this.dir.z * (BEHIND + 3)) < 9; // skały przy magu zostają na ziemi
    this.flash(.16); fx.shake(1); play('impact'); play('boom'); play('crumble');
    fx.light(p, 0xff2a14, 600, 1.2); fx.ring(p, BLOOD, 38, 1.1); fx.ring(p, EMBER, 22, .7);
    fx.burst(p, { n: 260, color: BLOOD, speed: 32, size: .6, life: 1.8, drag: 1, up: 8, gravity: 12 });
    fx.burst(p, { n: 120, color: EMBER, speed: 20, size: .4, life: 2.4, drag: 1, up: 12, gravity: 6 });
    for (let i = 0; i < 210; i++) this.bit(p.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(2.5)), .25 + Math.random() ** 2 * 1.5, 22, [0x4b3565, 0x241b3a, 0x5a0712][i % 3]);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 90, 40, 1, true).translate(0, 44, 0), new THREE.ShaderMaterial({
      transparent: true, side: THREE.FrontSide, uniforms: { uK: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec3 vN, vV; varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float uK, uT; varying vec3 vN, vV; varying vec2 vUv;
        void main(){ float f = abs(dot(normalize(vN), normalize(vV))) + .13 * sin(vUv.y * 70. - uT * 30. + sin(vUv.x * 40.) * 2.);
          if (f < .16) discard;
          vec3 c = f < .34 ? vec3(3., .24, .1) : f < .42 ? vec3(.5, .02, .03) : vec3(.006, .0, .01);
          gl_FragColor = vec4(c, 1.); }`,
    }));
    fx.mesh(m, 1.15, (k, _, o, e) => { const w = 4.6 * Math.min(1, k * 9) * (1 - k ** 3); o.scale.set(Math.max(.01, w), 1, Math.max(.01, w)); o.material.uniforms.uT.value = e.t; });
    player.vel.copy(this.dir).multiplyScalar(-8); // podmuch od tyłu szarpie peleryną

    // róg wbija się w ziemię obok maga
    const bone = []; boss.upper.traverse((o) => { if (o.isMesh && o.geometry && (o.name + (o.parent?.name || '')).includes(boss.lost.has('hornR') ? 'upper_hornL' : 'upper_hornR')) bone.push(o); });
    const src = bone.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0] || null;
    if (!src) return;
    const horn = new THREE.Mesh((boss.grown.get(src) || src.geometry).clone().center(), toon({ color: 0xbfa985, hatch: true })), to = this.dir.clone().multiplyScalar(-BEHIND + 5.5).addScaledVector(this.right, 2.6).setY(1.1);
    horn.scale.setScalar(.52);
    horn.castShadow = true;
    const LAND = 1.75 * .5; // w zwolnionym czasie świata
    fx.mesh(horn, 400, (_, dt2, o, e) => {
      const k = Math.min(1, e.t / LAND); o.position.lerpVectors(p, to, k); o.position.y += Math.sin(k * Math.PI) * 11;
      o.rotation.set(.2 + (1 - k) * 14, .6, .35 + (1 - k) * 5);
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

  /** Siatki połówek są wspólne z Malgorem, więc sprząta się tylko materiały. */
  clearBodies() { for (const h of this.halves) { h.g.removeFromParent(); for (const m of h.mats) m.dispose(); } this.halves.length = 0; }

  hide() { const { boss } = this.G; boss.mesh.visible = false; for (const h of boss.hands) { h.h.visible = false; h.over = null; } }

  skip() {
    const { ult, world, arena, player } = this.G;
    if (this.scar) this.G.fx.remove(this.scar);
    this.place(); this.G.boss.pos.set(0, 0, 0); this.hide(); this.clearBodies(); ult.chains.clear(); ult.demon.show(0); this.flash(0); this.scale = 1; this.rest();
    world.setMood(.001); world.setDark(.55); arena.phase = 1;
    this.cutFrom = this.cutTo = this.dir.clone().multiplyScalar(-BEHIND); player.pos.copy(this.cutTo);
    this.t = END; player.gold = 1;
  }

  get part() { const t = this.t; return t < BIND ? 'blow' : t < WAKE ? 'bind' : t < COIL ? 'wake' : t < SPLIT ? 'still' : t < BURST ? 'split' : 'end'; }

  camera(cam) {
    const { boss, player, fx, time } = this.G, { dir, right, look } = this, t = Math.max(this.t, BIND), pos = cam.position, B = boss.center, P = player.pos;
    let fov = 50, roll = 0;
    if (t > SWING && t < SKID + .5) this.G.ult.demon.trail(this.step, t > SWING + .13 && t < HIT); // ręka i kosa są już na swoich miejscach w tej klatce
    if (t < WAKE) { // nisko, krąży wokół przykuwanego Malgora
      const k = (t - BIND) / (WAKE - BIND), a = .95 - k * 1.25, r = 16.5 - k * 3;
      pos.copy(dir).multiplyScalar(Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r).setY(1.3 + k * .6); look.copy(B).setY(B.y * .9); fov = 58; roll = .07 - k * .1;
    } else if (t < COIL) { // powolny najazd na maskę i rozkładające się skrzydła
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
    } else if (t > SPLIT && t < BURST) { // prosto w pysk: połowy zjeżdżają po cięciu
      const k = (t - SPLIT) / (BURST - SPLIT);
      pos.copy(dir).multiplyScalar(15 - k * 1.5).addScaledVector(right, -4.5 + k).setY(5.2 - k * .8); look.copy(B).setY(3 - k * .8).addScaledVector(right, -1.2 * k); fov = 54; roll = .06 - k * .04;
    } else { // mag na pierwszym planie, tyłem do tego, co zrobił; Malgor obok niego w głębi
      const z = smoothstep(t, BURST + 1.9, END + 1), H = this.cutTo, d = 5.2 - z * 1.6 - Math.max(0, t - HOLD) * .06;
      player.glow.intensity = 1.4;
      pos.copy(H).addScaledVector(dir, -d).addScaledVector(right, -4.1 + z * 3.2).setY(1 + z * .4);
      const a = this.v1.copy(H).sub(pos).setY(0).normalize(), b = this.v2.copy(pos).negate().setY(0).normalize();
      look.copy(pos).addScaledVector(a, 5 + z * 5).addScaledVector(b, 5 - z * 3).setY(2.7 + z * 1.1 - z * .9); fov = 50 - z * 10;
    }
    if (this.t < BIND) { fov = this.approach(pos, look, fov); roll *= smoothstep(this.t, 0, BIND); }
    const s = fx.trauma ** 2 * .3;
    look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.4 && t < WAKE) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
  }
}