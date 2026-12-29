import * as THREE from 'three';
import { play } from './audio.js?v=5c2f010f';
import { cue } from './music.js?v=5c2f010f';
import { bladeTrail } from './smuga.js?v=5c2f010f';

/**
 * Koniec walki z Zatopionym Królem: „Powrót na tron”. Klatka pada na kolana i gubi płaty zbroi, wstaje i idzie nawą, wyprostowany,
 * z bronią jak laską, do prawdziwego tronu w głębi sali. Wchodzi po schodach (każda stopa na swoim stopniu) i z każdym krokiem rośnie,
 * aż tron jest na jego miarę. Na podeście odwraca się i siada tyłem między dwoma kamiennymi królami. Zastyga, sala na chwilę złocieje,
 * a potem rozbłysk: Król zostaje już tylko po drugiej stronie tafli, na złotym tronie sali sprzed zatonięcia. Mag stoi na tafli.
 * Ten sam interfejs co inne sceny końcowe (start, update, camera, stop, on, scale, part).
 */
const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { smoothstep: sm, lerp } = THREE.MathUtils;
const DROP = 1.3, LIMP = 2.4, MELT = 3.8, FLOW = 5.1, RISE = 6.7, CLIMB = 8.1, TURN = 13.1, SIT = 14.3, GOLD = 15.9, MIRROR = 17.5, END = 22.9;
// tron sali (modele/sala.py, w metrach): cztery stopnie po 1,4 m i 6 m w głąb, podest 5,6 m sięga do z = 13,5 przed tronem, siedzisko 11,8 m
const THRONE = -118, PT = 5.6, TURN_Z = THRONE + 8, SEAT_Z = THRONE - 1.45, START_Z = THRONE + 42, GIANT = 2.5;
const MUZYKA = 'organy'; // cicha muzyka sceny: 'harfa', 'szklo' albo 'organy' (nuty w music.js, odsłuch w odsluch.html)
const GOLD_C = [2.6, 1.9, .7];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Wysokość schodów tronu pod punktem (x, z); tak samo jak w modele/sala.py. */
export function throneGround(x, z) {
  const q = z - THRONE;
  for (let i = 3; i >= 0; i--) if (Math.abs(x) < 20 - 1.5 * i && q > -14 && q < 31.5 - 6 * i) return (i + 1) * 1.4;
  return 0;
}

/** Gdzie postawić stopę na schodach (idąc w stronę tronu): na środku stopnia, tak żeby palce nie wchodziły w czoło wyższego, a pięta nie zwisała. */
export function stairSnap(x, z) {
  const q = z - THRONE, E = [31.5, 25.5, 19.5, 13.5]; // czoła stopni; kostka 4,95 m za czołem niższego stopnia: palce (do 4,5 m przed kostką) i pięta mieszczą się na stopniu
  if (q > 46) return z;
  if (q >= E[0]) return THRONE + Math.max(q, E[0] + 4.9);
  for (let i = 0; i < 3; i++) if (q < E[i] && q >= E[i + 1]) return THRONE + E[i + 1] + 4.95;
  return THRONE + Math.max(Math.min(q, E[3] - 1.1), 6.4); // na podeście: pięta na podeście, palce nie sięgają siedziska
}

export class KrolKoniec {
  constructor(G) { this.G = G; this.on = false; this.scale = 1; this.part = ''; this.props = []; }

  start(done) {
    const { boss, player, hud, orbs, fx } = this.G;
    Object.assign(this, { on: true, done, ended: false, t: 0, part: '', look: V(), from: Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z), walk0: boss.pos.clone(), tired: 0 });
    if (boss.form !== 'T' || boss.morph) boss.setForm('T', true); // zakończenie gra postać z fazy III (z treningu można je włączyć w każdej fazie); tylko ona ma pozy chodu i tronu
    orbs.clear(); this.G.spells.reset(); boss.clearAttacks(); boss.script = null; if (this.G.world.tafla?.on) { this.G.world.tafla.close(this.G); boss.side = 'toni'; boss.place(); if (boss.wir) boss.wir.visible = false; } /* z treningu w fazie II: oboje w jednym świecie */ boss.invuln = true; boss.giant = 1; boss.lift = 0; boss.capeFold = 0; boss.go('kleczy', 6); boss.recoil = 1; boss.flash = 1;
    $('hud').classList.add('cine'); $('cine').hidden = false; $('cine-title').textContent = ''; $('skip').hidden = false; hud.attack('');
    fx.shake(.8); play('stagger'); this.G.hitstop(.25);
    const J = boss.J; this.shed = [J.plyty, J.helmP].filter(Boolean); // płaty i pusty hełm opadają, zostaje sam Topielec
    if (boss.form === 'T') boss.armorFall?.(); for (const o of this.shed) o.visible = false;
    boss.krolRuch?.koniecK(DROP, LIMP); boss.stately = true; // do tronu idzie długimi, powolnymi krokami
    this.calm();
  }

  /** Mag w spokojnej postawie z kosturem: bez dokańczania ciosu, gestu zaklęcia, ładowania ani odbicia, które trwały w chwili zwycięstwa. */
  calm() {
    const { player: p, melee, spells } = this.G;
    melee?.cancel?.(); if (melee) { melee.rec = null; melee.mode3 = 'staff'; melee.close3 = false; }
    if (spells) { spells.charging = false; spells.charge = 0; }
    Object.assign(p, { mPose: null, mFace: null, mSlow: null, gest: null, pose: null, castT: 0, thrust: 0, parryT: 0, dashT: 0, held: null, dive: null });
    p.vel.set(0, 0, 0);
  }

  /** Klęcząc wbija broń w posadzkę i ją zostawia; łańcuch zsuwa się z przedramienia. Do tronu idzie z pustymi rękami. */
  drop() {
    const { boss, fx, scene } = this.G, J = boss.J; boss.mesh.updateMatrixWorld(true);
    const prop = J.bron.clone(true); prop.matrixAutoUpdate = false; prop.matrix.copy(J.bron.matrixWorld); prop.traverse((o) => { o.userData.prop = true; }); scene.add(prop); this.weapon = prop;
    const tip = J.bron.localToWorld(V(0, 0, -5.4)); fx.burst(V(tip.x, .3, tip.z), { n: 30, color: [.6, .8, .8], speed: 6, up: 4, gravity: 12, life: .6 }); fx.ring(V(tip.x, .05, tip.z), [.5, 1.3, 1.4], 4, .5);
    J.bron.visible = false; boss.unarmed = true; if (J.coil) { J.coil.visible = false; fx.burst(J.handL.getWorldPosition(V()), { n: 16, color: [.5, .6, .6], speed: 3, gravity: 14, life: .6 }); }
    play('thud'); play('chain'); fx.shake(.25);
  }

  /** Linia wody na ciele Króla (ten sam efekt co w przemianie): s = 1 znika od stóp w górę, s = -1 wyłania się od stóp w górę, 0 wyłącza. */
  dissolve(s) {
    const U = this.G.boss.cut?.T; if (!U) return; this.cutOn = !!s; U.uCutOn.value = s ? 1 : 0; if (s) U.uCutS.value = s;
  }
  cutLine(k, dt) {
    const { boss, fx } = this.G, U = boss.cut?.T; if (!U || !this.cutOn) return;
    const lo = boss.pos.y + (boss.lift ?? 0) - .5, hi = boss.J.head.getWorldPosition(V()).y + 7 * boss.S + .5, /* nad koralową koroną */ y = lo + (hi - lo) * k; U.uCutY.value = y;
    if (dt && k > 0 && k < 1) for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, r = (1 + Math.random() * 1.6) * boss.S; fx.burst(V(boss.pos.x + Math.sin(a) * r, y, boss.pos.z + Math.cos(a) * r), { n: 2, color: Math.random() < .5 ? GOLD_C : [.55, 2.0, 2.2], speed: 2.5, up: 2, size: .3, gravity: 9, life: .6 }); }
  }

  /** Błysk na cały ekran: złote światło narasta, chwilę trzyma i gaśnie. */
  flash() {
    let el = document.getElementById('koniec-blysk');
    if (!el) { el = document.createElement('div'); el.id = 'koniec-blysk'; el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;opacity:0;background:radial-gradient(circle at 50% 45%, #fff8e0 0%, #ffe3a0 40%, #d9a54a 100%)'; document.body.appendChild(el); }
    el.animate([{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .32 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' });
  }
  /** Pod błyskiem: Król od razu siedzi na tronie, plecy przy oparciu, dłonie na poręczach, stopy na podeście. */
  enthrone() {
    const { boss } = this.G; boss.pos.set(0, 0, SEAT_Z); boss.angle = 0; boss.lift = PT; boss.capeFold = 1; boss.footSnap = null; boss.lockFeet = true; boss.lockRate = null;
    boss.go('tronB', 60); for (const k in boss.want) if (boss.now[k] && boss.want[k]) { boss.now[k] = [...boss.want[k]]; boss.rate[k] = boss.rate[k].map(() => 0); } // poza od razu, bez przejścia
    for (const f of boss.feet) f.free = true; this.seated = true; boss.krolRuch?.siadaK(GOLD - SIT - .14);
  }

  /** Tor strumienia: od kałuży wężem po posadzce do stóp schodów tronu. */
  flowAt(k) {
    const A = this.pool, D = V(0, 0, START_Z), B = A.clone().add(V(10, 0, (D.z - A.z) * .3)), C = D.clone().add(V(-10, 0, -(D.z - A.z) * .3)), u = 1 - k;
    return A.clone().multiplyScalar(u * u * u).addScaledVector(B, 3 * u * u * k).addScaledVector(C, 3 * u * k * k).addScaledVector(D, k * k * k);
  }

  /** Ciało idzie za stopami: wysokość to średnia wysokości stopni pod obiema stopami. */
  climbLift(dt, rate = 9) {
    const { boss } = this.G, g = boss.feet.reduce((s, f) => s + throneGround(f.at.x, f.at.z), 0) / boss.feet.length;
    boss.lift += (g - boss.lift) * (1 - Math.exp(-rate * dt));
  }

  update(dt) {
    const { boss, fx, input, world } = this.G, from = this.t, t = this.t += dt, at = (x) => from < x && t >= x, c = boss.center;
    if (!this.ended && t > 1 && input.pressed('Space', 'Enter')) { this.part = ''; this.finish(); return; } // pominięta scena: muzyka gaśnie, zostaje dźwięk wygranej
    if (!this.ended) this.part = cue(MUZYKA, t); // po końcu sceny ostatnia nuta wybrzmiewa pod ekranem wygranej
    if (at(DROP)) this.drop();
    if (t < LIMP) { // klęczy, z pękniętej piersi bucha woda i złoto
      if (Math.random() < dt * 20) fx.burst(V(c.x + (Math.random() - .5) * 2, c.y + Math.random() * 2, c.z + (Math.random() - .5) * 2), { n: 2, color: Math.random() < .5 ? GOLD_C : [.5, 1.3, 1.4], speed: 3, size: .3, gravity: 8, life: .6 });
    } else if (t < MELT) { // wstaje i robi kilka ciężkich kroków w stronę tronu
      if (at(LIMP)) { boss.go('idzie', 3); play('crumble'); this.goal = V(this.walk0.x * .7, 0, this.walk0.z - 6); }
      const k = sm((t - LIMP) / (MELT - LIMP), 0, 1), goal = this.goal;
      boss.pos.lerpVectors(this.walk0, goal, k); boss.face(Math.atan2(-this.walk0.x, THRONE - this.walk0.z), dt, 3);
    } else if (t < FLOW) { // staje, unosi głowę ku tronowi i roztapia się od korony w dół w kałużę świecącej wody
      if (at(MELT)) { boss.go('czeka', 4); boss.want = { ...boss.want, h: [-.45, 0, 0] }; this.dissolve(-1); this.cutLine(1, 0); play('drip'); play('krol'); this.pool = boss.pos.clone().setY(0); }
      const k = sm((t - MELT - .15) / (FLOW - MELT - .3), 0, 1); this.cutLine(1 - k, dt);
      if (Math.random() < dt * 7) fx.ring(V(this.pool.x, .06, this.pool.z), [.5, 1.5, 1.7], 2.5 + k * 4, .7);
      if (Math.random() < dt * 30) fx.burst(V(this.pool.x + (Math.random() - .5) * 4, .2, this.pool.z + (Math.random() - .5) * 4), { n: 1, color: [.5, 1.6, 1.8], speed: .5, up: 1, size: .3, life: .6 });
    } else if (t < RISE) { // kałuża rusza i płynie po posadzce świecącym strumieniem, wężem, aż do stóp schodów
      if (at(FLOW)) { boss.mesh.visible = false; this.dissolve(0); this.stream = bladeTrail([.2, .9, 1.1], [1.1, 2.6, 2.9], 26); this.G.scene.add(this.stream.mesh); play('strumien'); play('splash'); }
      const k = sm((t - FLOW) / (RISE - FLOW), 0, 1), h = this.flowAt(k), d = this.flowAt(Math.min(1, k + .02)).sub(h).normalize(), side = V(d.z, 0, -d.x).multiplyScalar(1.3);
      this.head = h; this.stream.update(true, h.clone().add(side).setY(.12), h.clone().sub(side).setY(.12));
      fx.burst(h.clone().setY(.3), { n: 4, color: [.5, 1.7, 1.9], speed: 3.5, up: 4, gravity: 12, size: .32, life: .5 }); if (Math.random() < dt * 14) fx.ring(V(h.x, .06, h.z), [.5, 1.4, 1.6], 2.8, .5);
      if (Math.random() < dt * 20) fx.light(h.clone().setY(1.5), 0x66ddee, 40, .15);
    } else if (t < TURN) { // u stóp schodów woda tryska słupem, z którego Król wyłania się od stóp w górę, już na miarę tronu; potem wchodzi po stopniach
      if (at(RISE)) {
        const S0 = V(0, 0, START_Z); boss.pos.copy(S0); boss.angle = Math.PI; boss.lift = 0; boss.giant = GIANT; boss.go('idzie', 8); boss.groundAt = throneGround; boss.footSnap = stairSnap; boss.footPad = .4; for (const f of boss.feet) f.free = true;
        boss.mesh.visible = true; this.dissolve(-1); this.cutLine(0, 0); boss.crossFx?.(S0, 2.2); play('splash'); play('boom'); fx.shake(.5);
        fx.burst(S0.clone().setY(1), { n: 160, color: [.5, 1.7, 1.9], speed: 12, up: 22, gravity: 16, size: .4, life: 1.3 }); fx.ring(S0.clone().setY(.06), [.5, 1.5, 1.7], 14, .9); fx.ring(S0.clone().setY(.06), [2.6, 1.9, .7], 8, .6);
      }
      if (this.stream) this.stream.update(false, this.head.clone().setY(.12), this.head.clone().setY(.12));
      if (t < CLIMB) this.cutLine(sm((t - RISE) / (CLIMB - RISE - .15), 0, 1), dt); else if (this.cutOn) this.dissolve(0);
      if (t < CLIMB && Math.random() < dt * 30) fx.burst(V((Math.random() - .5) * 6, 0, START_Z + (Math.random() - .5) * 6), { n: 2, color: [.5, 1.7, 1.9], speed: 3, up: 9, gravity: 14, size: .35, life: .8 }); // słup wody opada wokół niego
      const k = sm((t - CLIMB) / (TURN - CLIMB - .2), 0, 1);
      boss.pos.set(0, 0, lerp(START_Z, TURN_Z, k)); boss.angle = Math.PI; this.climbLift(dt);
      const g = Math.floor(throneGround(0, boss.pos.z) / 1.4); if (g > (this.stepN ?? 0)) { this.stepN = g; play('kroki'); fx.shake(.25); fx.ring(V(0, g * 1.4 + .1, boss.pos.z - 2), [.5, 1.3, 1.4], 7, .5); }
    } else if (t < SIT) { // na podeście, z dala od poręczy, odwraca się przodem do sali
      if (at(TURN)) { boss.go('idzie', 4); boss.footSnap = null; }
      const k = sm((t - TURN) / (SIT - TURN - .15), 0, 1); boss.angle = Math.PI * (1 - k); this.climbLift(dt);
    } else if (t < GOLD) { // złoty błysk: pod nim Król zasiada na tronie (cięcie, bez animowanego siadania), a gdy światło gaśnie, już siedzi
      if (at(SIT)) { this.flash(); fx.light(V(0, 18, THRONE + 6), 0xffd890, 900, .9); play('boom'); play('dzwon'); fx.shake(.4); }
      if (at(SIT + .14)) this.enthrone();
      if (t > SIT + .14) { boss.lift = PT; boss.capeFold = 1; }
    } else if (t < MIRROR) { // zastyga, oczy gasną, sala na chwilę wraca do złota
      if (at(GOLD)) { world.look('zloto'); play('cue'); fx.light(V(0, 24, THRONE + 8), 0xffcc66, 500, 1.2); boss.want = { ...boss.want, h: [.5, 0, 0] }; boss.snap = 2; }
      boss.lift = PT; boss.capeFold = 1;
      if (boss.eyes?.T) { const e = 1 - sm((t - GOLD) / 1.4, 0, 1); boss.eyes.T.color.setRGB(.8 * e, 3.2 * e, 2.8 * e); }
      if (Math.random() < dt * 40) fx.burst(V((Math.random() - .5) * 40, Math.random() * 34, THRONE + 8 + Math.random() * 20), { n: 1, color: GOLD_C, speed: .4, size: .3, life: 1.2 });
    } else { // rozbłysk: Król zostaje tylko po drugiej stronie tafli, na złotym tronie
      if (at(MIRROR)) this.mirror();
      if (Math.random() < dt * 14) fx.burst(V((Math.random() - .5) * 30, .2, -20 - Math.random() * 60), { n: 1, color: GOLD_C, speed: .3, size: .25, life: 1 });
    }
    if (t >= END && !this.ended) this.finish();
  }

  /** Słup złotego światła i szkło: Król przechodzi na drugą stronę tafli, a tafla rozlewa się od tronu na całą salę. */
  mirror() {
    const { boss, fx, world, player } = this.G, T = world.tafla;
    boss.crossFx?.(V(0, PT, THRONE + 4), 2.4); play('boom'); play('crack'); play('tear'); fx.shake(.6); fx.light(V(0, 22, THRONE), 0xffe0a0, 800, 1.2);
    world.look('sala'); world.sala.cool(); if (T) { T.open(0, THRONE + 10, 75); boss.side = 'gold'; boss.place(); }
    player.pos.set(.9, 0, -21.5); this.calm(); this.G.yaw = 0; this.G.pitch = -.2; // mag stoi na tafli przodem do tronu, zawsze w tej samej spokojnej postawie
  }

  finish() { this.ended = true; $('cine').hidden = $('skip').hidden = true; this.done?.(); }

  camera(cam) {
    const { boss, player } = this.G, t = this.t, B = boss.pos, P = cam.position, L = this.look; let fov = 52; if (player.pos.y < .01) player.plant(); // mag jest już ułożony w tej klatce: buty nie wchodzą w posadzkę
    if (t < LIMP) { const a = this.from + .5 + t * .22, r = 17 - t * 1.2; P.set(B.x + Math.sin(a) * r, 4.5 + t * .4, B.z + Math.cos(a) * r); L.set(B.x, boss.center.y * .75, B.z); }
    else if (t < FLOW) { const k = (t - LIMP) / (FLOW - LIMP); P.set(B.x + 10 - k * 2, 5.5 + k * 1.5, B.z + 11 + k * 3); L.set(B.x, 5.2 - k * 2, B.z - 4); fov = 50; this.camP = P.clone(); } // z boku za nim: kroki i roztopienie się w kałużę
    else if (t < RISE) { const h = this.head ?? B, want = h.clone().add(V(9, 4.5, 13)); this.camP.lerp(want, .12); P.copy(this.camP); L.copy(h).add(V(0, 1, -9)); fov = 55; } // za strumieniem, nisko nad posadzką
    else if (t < TURN) { const k = (t - RISE) / (TURN - RISE); P.set(18 - k * 2, 22 + k * 2, -51 - k * 11); L.set(0, 13 - k * 4 + boss.lift, B.z - 5); fov = 64 - k * 10; } // z ukosa i z góry, między kłami żuchwy: schody i rosnący Król
    else if (t < SIT + .14) { const k = sm((t - TURN) / (SIT - TURN), 0, 1); P.set(16 - k * 2, 24 + k * 2, -62 - k * 3); L.set(0, 9 + boss.lift + (7 - boss.lift) * k, B.z - 5 + k * 5); fov = 54; } // stamtąd dalej: odwraca się na podeście (cały olbrzym w kadrze)
    else if (t < GOLD) { const k = sm((t - SIT) / (GOLD - SIT), 0, 1); P.set(Math.sin(k * .5) * 6, 12 + k * 3, -76 - k * 6); L.set(0, 16 + k * 2, THRONE + 2); fov = 48 - k * 4; } // cięcie po błysku: przodem, już siedzi
    else if (t < MIRROR) { const k = (t - GOLD) / (MIRROR - GOLD); P.set(0, 16 + k * 2, -80 - k * 8); L.set(0, 19 + k, THRONE); fov = 44 - k * 4; } // najazd: zastygł na tronie
    else { const k = sm((t - MIRROR) / 3.6, 0, 1); P.set(3.0 - k * .4, 4.0 - k * .4, -12.5 - k * 2.5); L.set(-.5, -2 - k * 6, -82 - k * 12); fov = 52 - k * 10; } // za magiem: najazd na taflę, w której Król siedzi na złotym tronie
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(L);
  }

  stop() {
    if (!this.on) return; this.on = false;
    for (const p of this.props) p.dispose?.(); this.props.length = 0;
    const { boss, camera, world } = this.G; boss.mesh.visible = true; boss.giant = 1; boss.lift = 0; boss.invuln = false; boss.capeFold = 0; boss.groundAt = null; boss.stately = false; boss.unarmed = false; this.stepN = 0; this.dissolve(0); boss.footSnap = null; boss.footPad = 0; boss.lockFeet = false; boss.lockRate = null; boss.krolRuch?.clear(); if (this.stream) { this.stream.mesh.parent?.remove(this.stream.mesh); this.stream = null; }
    boss.J.bron.visible = true; if (boss.J.coil) boss.J.coil.visible = true; if (this.weapon) { this.weapon.parent?.remove(this.weapon); this.weapon = null; }
    for (const o of this.shed ?? []) o.visible = true; this.shed = []; boss.eyes?.T?.color.setRGB(.8, 3.2, 2.8);
    world.look('sala'); if (boss.side === 'gold') { boss.side = 'toni'; boss.place?.(); } world.tafla?.close(this.G);
    $('cine').hidden = $('skip').hidden = true; $('hud').classList.remove('cine'); camera.fov = 65; camera.updateProjectionMatrix();
  }
}
