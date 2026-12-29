import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rest, studs } from './sciety.js?v=5c2f010f';
import { Chod, loadPoses } from './mag_chod.js?v=5c2f010f';
import { Czar } from './mag_czar.js?v=5c2f010f';

/**
 * System animacji maga: szkielet ze skórą i klipy z Blendera (modele/mag_szkielet.py, tory ruchów w modele/mag_ruchy.py, modele/mag_chod.py i modele/mag_czar.py).
 * Tak gra combo czterech ciosów ostrzem, cały ruch postaci (mag_chod.js) oraz strzały, zaklęcia, odbicie, super ataki i pozostałe ruchy ostrza (mag_czar.js, pozy ostrza: modele/mag_ostrze.py).
 * Kolejność w każdej klatce: stary ruch układa grupy maga, stąd bierze się poza „stara”; ciosy i ruch dają pozę „nową”; góra ciała i nogi mają zawsze po jednym celu,
 * a zmiana celu gaśnie z zachowaniem rozpędu (inercja), więc przerwać można w dowolnej chwili bez przeskoku. Na końcu IK: stopy stoją w miejscu, lewa dłoń trzyma rękojeść.
 * Gotowa poza wraca do grup maga: dzięki temu miecz, smuga, poły, ogień, cień i kopie idą za nowym ruchem bez żadnych zmian.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QN = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const SCALE = 1.18, X = V(1, 0, 0), UP = V(0, 1, 0), SIDES = ['L', 'R'], SPINE = ['miednica', 'kreg1', 'kreg2', 'piers'];
const LOWER = new Set(['miednica', 'udoL', 'udoR', 'golenL', 'golenR', 'stopaL', 'stopaR', 'nosekL', 'nosekR', 'pel']);
const ROT = [...SPINE, ...SIDES.flatMap((k) => ['oboj', 'ram', 'przed', 'udo', 'golen', 'stopa', 'nosek'].map((b) => b + k)), 'bron'], VEC = ['pel', 'piersT', 'bronT', 'chw', 'wolna', 'bronC']; // wolna: ile prawa dłoń puściła ostrze (trzyma je wtedy lewa), bronC: gdzie wisi rękojeść względem piersi
const TURN = [...SPINE, 'udoL', 'udoR', 'stopaL', 'stopaR', 'bron']; // te obroty są opisane względem całej postaci
const DRAG = [.30, .11]; // tak daleko od swojego miejsca w klipie może zostać stojąca stopa (w ruchu, przy bossie); dalej sunie za ciałem na palcach

let file = null;
export const loadRuch = () => file ??= fetch('modele/mag_ruch.glb').then((r) => { if (!r.ok) throw new Error('modele/mag_ruch.glb: ' + r.status); return r.arrayBuffer(); }).then((b) => new GLTFLoader().parseAsync(b, 'modele/')).then(async (gltf) => { [gltf.chod, gltf.czar, gltf.ostrze] = await Promise.all([loadPoses('modele/mag_chod.bin'), loadPoses('modele/mag_czar.bin'), loadPoses('modele/mag_ostrze.bin')]); return gltf; }).catch((e) => { file = null; throw e; });

/** Gasnąca różnica między tym, co było widać, a nowym celem: zaczyna z tym samym rozpędem i dochodzi do zera bez szarpnięcia. */
function fade(x0, v0, T) {
  if (v0 < 0) T = Math.min(T, -5 * x0 / v0); if (!(T > 1e-4) || x0 < 1e-6) return null;
  const a0 = v0 > 0 ? 0 : Math.max(0, (-8 * v0 * T - 20 * x0) / (T * T)), A = -(a0 * T * T + 6 * v0 * T + 12 * x0) / (2 * T ** 5), B = (3 * a0 * T * T + 16 * v0 * T + 30 * x0) / (2 * T ** 4), C = -(3 * a0 * T * T + 12 * v0 * T + 20 * x0) / (2 * T ** 3);
  return (t) => t >= T ? 0 : ((((A * t + B) * t + C) * t + a0 / 2) * t + v0) * t + x0;
}
const turnVec = (q, out) => { const s = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(s, Math.abs(q.w)) * (q.w < 0 ? -1 : 1); return s < 1e-7 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar(a / s); }; // obrót jako oś razy kąt

const T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T6 = V(), QA = QN(), QB = QN(), QC = QN(), MA = M4(), MB = M4();
/** Obrót, który niesie układ (a, b) w układ (c, d). */
function carry(a, b, c, d, out) {
  const base = (u, v, m) => { const x = T4.copy(u).normalize(), z = T5.crossVectors(u, v).normalize(), y = T6.crossVectors(z, x); return m.makeBasis(x, y, z); };
  base(a, b, MA).transpose(); base(c, d, MB); return out.setFromRotationMatrix(MB.multiply(MA));
}

export class Ruch {
  constructor(player, gltf) {
    this.P = player; this.on = true; this.go = true; this.live = null; this.t = 0; this.shown = false; const G = player.G;
    // kości z klipów: ich spoczynek nie ma obrotów, więc obrót kości to wprost obrót części ciała
    this.bones = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.J = {}; this.up = {}; for (const [k, b] of Object.entries(this.bones)) { this.J[k] = V().setFromMatrixPosition(b.matrixWorld); this.up[k] = b.parent?.isBone ? b.parent.name : null; }
    this.names = Object.keys(this.bones); this.mixer = new THREE.AnimationMixer(gltf.scene); this.acts = {};
    for (const c of gltf.animations) { const a = this.acts[c.name] = this.mixer.clipAction(c); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    // skóra: te same materiały co w grze, jeden wspólny szkielet; skeleton dostaje gotowe macierze, a siatki wiszą przy „low”
    const metal = {}; for (const g of ['hips', 'chest', ...SIDES.flatMap((k) => ['arm', 'fore', 'boot', 'shin'].map((b) => b + k))]) for (const o of player[g].children) if (o.isMesh && !o.name.startsWith('cien')) metal[o.name] = o;
    const skins = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); }); this.mats = {}; for (const k of this.names) { const b = new THREE.Bone(); b.name = k; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; this.mats[k] = b; }
    const order = skins[0].skeleton.bones.map((b) => this.mats[b.name]); this.skeleton = new THREE.Skeleton(order, order.map(M4)); this.skin = new THREE.Group(); this.skin.name = 'skora'; this.skin.visible = false; this.rigid = []; player.low.add(this.skin);
    for (const o of skins) {
      const was = metal[o.name]; if (!was) throw new Error('mag_ruch: brak części ' + o.name); const key = o.name.split('_')[0], at = this.pivot(key);
      if (o.name.includes('cwiek')) studs(o.geometry); else if (was.geometry.attributes.aRest) { o.geometry.translate(-at.x, -at.y, -at.z); rest(key, o.geometry); o.geometry.translate(at.x, at.y, at.z); }
      const m = new THREE.SkinnedMesh(o.geometry, was.material); m.name = 'skora_' + o.name; m.bindMode = THREE.DetachedBindMode; m.bind(this.skeleton, M4()); m.frustumCulled = false; m.castShadow = false; this.skin.add(m); this.rigid.push(was);
    }
    this.groups = ['hips', 'torso', ...SIDES.flatMap((k) => ['arm' + k, 'fore' + k, 'boot' + k, 'shin' + k]), 'staff'].map((k) => player[k]); this.kept = null;
    this.R = {}; this.Pt = {}; this.cR = {}; this.cP = {}; for (const k of this.names) { this.R[k] = QN(); this.Pt[k] = V(); this.cR[k] = QN(); this.cP[k] = V(); }
    const pose = () => { const o = { ball: { L: V(), R: V() }, on: { L: 0, R: 0 } }; for (const k of ROT) o[k] = QN(); for (const k of VEC) o[k] = V(); return o; };
    this.old = pose(); this.goal = pose(); this.now = pose(); this.last = pose(); this.off = {}; this.foot = { L: this.newFoot(), R: this.newFoot() }; this.fresh = true; this.collar = null; this.aimW = 0;
    // stałe chwytu: lewa dłoń (kierunek palców, bok, wierzch) i pięść prawej
    const J = this.J; this.LD = J.palce1.clone().sub(J.dlonL).normalize(); this.LS = V().crossVectors(this.LD, V(0, 0, 1)).normalize(); this.LU = V().crossVectors(this.LD, this.LS); this.WR = V(.184, .905, -.045); G.renderer?.compile?.(player.mesh, G.camera, G.scene);
    this.step = pose(); this.past = pose(); this.fade = fade; this.src = { up: 'stary', low: 'stary' }; this.chod = gltf.chod ? new Chod(this, gltf.chod) : null;
    this.spell = pose(); this.czar = this.chod && gltf.czar ? new Czar(this, gltf.czar, this.chod, gltf.ostrze) : null; this.lowT = 9; this.steps = false; // spell: poza strzału albo zaklęcia, lowT: ile czasu nogi mają ten sam cel
  }
  /** Czy ruch postaci gra na nowym systemie; w treningu można dla porównania włączyć stary. */
  get moves() { return this.go && !!this.chod; }
  reset() { this.live = null; this.fresh = true; this.out = 0; this.chod?.reset(); this.czar?.reset(); this.hush = 0; }
  newFoot() { return { f: null, t: 9, n: 0, at: V(), loc: V(), was: V(), lock: null }; }
  pivot(key) { const k = key.at(-1), g = key.slice(0, -1), J = this.J; return { arm: J['ram' + k], fore: J['przed' + k], boot: J['udo' + k], shin: J['golen' + k] }[g] ?? V(); }

  // ---------- sterowanie z walki wręcz (wrecz.js)
  /** Zaczyna cios i (0-3); czas podaje potem walka. */
  strike(i, near = false) { this.close = near; this.play('cios' + (i + 1), .085, .10); this.i = i; }
  /** Po ciosie: osobny ruch powrotu do postawy. */
  recover() { if (this.live?.startsWith('cios')) this.play('powrot' + (this.i + 1), .11, .11); }
  play(name, up, low) { for (const a of Object.values(this.acts)) a.stop(); const a = this.acts[name]; a.reset(); a.play(); a.paused = true; this.live = name; this.legs = true; this.t = 0; this.change(up, low); }
  /** Oddaje maga staremu systemowi (koniec powrotu albo przerwanie). */
  free(up = .17, low = .15) { this.czar?.drop(); if (!this.live) return; const legs = this.legs; this.live = null; this.legs = false; this.change(up, legs ? low : 0); }
  /** Zmiana celu: od następnej klatki różnica gaśnie w tyle sekund (góra ciała, nogi). 0: bez zmian. */
  change(up, low) { this.swap = { up: Math.max(this.swap?.up ?? 0, up), low: Math.max(this.swap?.low ?? 0, low) }; }

  // ---------- klatka
  /** Przed starym ruchem: grupy wracają do tego, co stary ruch zostawił, bo liczy się przyrostowo. */
  before() { if (!this.kept) return; this.groups.forEach((g, i) => { const k = this.kept[i]; g.position.copy(k.p); g.rotation.copy(k.r); }); this.kept = null; }

  /** Po starym ruchu. dt: czas gry, moving: gracz rusza się sam. */
  after(dt, moving) {
    const hush = this.P.G.spells?.silence, world = dt; if (hush && this.czar?.on) { dt = Math.min(.05, Math.max(dt, hush.t < this.hush ? hush.t : hush.t - this.hush)); this.hush = hush.t; } else this.hush = 0; // Cięcie Ciszy: świat stoi, a mag rusza się w prawdziwym czasie
    const P = this.P, scene = !!(P.act || P.pose && !(this.czar?.on && !P.G.finale?.on)), moves = this.moves; this.out = scene ? (this.out ?? 0) + dt : 0; // sceny rysuje stare ciało, ale najpierw nowe spokojnie do nich dochodzi
    const use = moves ? !scene || this.shown && this.out < .2 : this.on && (P.blade || 0) > .03 && !scene, enter = use && !this.shown; if (use !== this.shown) { this.shown = use; this.skin.visible = use; for (const o of this.rigid) o.visible = !use; if (!use) { this.live = null; this.fresh = true; } }
    if (!use) return;
    if (this.live) {
      if (P.dashT > 0 || P.dive || P.held || !P.grounded || P.hurtT > .25 || P.parryT > 0) this.free();
      else if (this.live[0] === 'c') { const C = P.G.melee?.cur; if (C) this.t = C.t + dt; } // walka liczy cios zaraz po tej klatce, więc obraz trafia razem z nią
      else { const run = moving && P.run > .25; this.t += dt * (run ? 1.7 : 1); if (run && this.legs) { this.legs = false; this.change(0, .14); } if (this.t >= (run ? .30 : this.acts[this.live].getClip().duration - .02)) this.free(.2, .16); }
    }
    { const p = P.mesh.position, q = this.was ??= p.clone(), v = dt ? Math.hypot(p.x - q.x, p.z - q.z) / dt : 0, f = this.live?.[0] === 'c' && this.close && P.grounded ? smoothstep(v, 4, 13) : 0; q.copy(p); this.fly = (this.fly ?? 0) + (f - (this.fly ?? 0)) * (1 - Math.exp(-(f > this.fly ? 45 : 22) * dt)); } // jak szybko gra dosuwa maga
    this.read(); const goal = this.goal, old = this.old, chod = this.step; if (this.live) this.sample(goal);
    let up = this.live ? 'klip' : 'stary', low = this.live && this.legs ? 'klip' : 'stary';
    if (moves) {
      if (enter && this.fresh) { this.fresh = false; this.off = {}; this.swap = null; this.collar = null; for (const k of [...ROT, ...VEC]) { this.last[k].copy(old[k]); this.past[k].copy(old[k]); this.last[k + '2']?.copy(old[k]); } this.foot = { L: this.newFoot(), R: this.newFoot() }; for (const s of SIDES) { const F = this.foot[s]; F.loc.copy(old.ball[s]); F.was.copy(F.loc); F.at.copy(F.loc).applyMatrix4(MA.compose(P.mesh.position, P.mesh.quaternion, P.mesh.scale)); F.n = 2; } this.chod.reset(); }
      const f = this.chod.update(world, chod), own = this.chod, cz = this.czar?.update(dt, this.spell, own.rig, !!this.live), new2 = this.czar?.swap; if (up !== 'klip' && own.up !== 'stary') up = cz ? 'czar' : 'ruch'; if (low !== 'klip' && own.down !== 'stary') low = cz?.low ? 'czar' : 'ruch'; if (cz?.blade) { up = 'czar'; if (cz.low) low = 'czar'; }
      const S = this.src, steps = low === 'czar' && cz.steps; let a = up !== S.up ? .2 : up === 'ruch' || up === 'stary' ? f?.[0] ?? 0 : 0, b = low !== S.low ? .13 : low === 'klip' || low === 'czar' ? 0 : f?.[1] ?? 0, keep = false;
      if (up === 'czar') { if (new2) a = new2[0]; if (low === 'czar') { if (new2) { keep = low === S.low && this.czar.keep; b = new2[1]; } else if (low !== S.low) b = .16; } } else if (S.up === 'czar' && up === 'ruch') a = own.mode === 'zryw' ? .05 : own.mode === 'stoi' ? .30 : .22;
      this.lowT = low !== S.low || steps !== this.steps ? 0 : this.lowT + dt; this.steps = steps; if (a || b) { this.change(Math.max(a, up !== S.up && up !== 'czar' ? f?.[0] ?? 0 : 0), b); this.swap.keep = keep; }
    }
    const body = this.src.up; this.src = { up, low };
    // cel: klip albo stary ruch, osobno dla nóg i góry ciała
    const of = { klip: goal, ruch: chod, stary: old, czar: this.spell }, pick = (k) => of[LOWER.has(k) ? low : up], now = this.now;
    for (const k of ROT) now[k].copy(pick(k)[k]); for (const k of VEC) now[k].copy(pick(k)[k]); if (low !== up) { now.kreg1.copy(now.miednica).slerp(now.piers, .30); now.kreg2.copy(now.miednica).slerp(now.piers, .66); }
    if (moves && !this.fresh) this.yawed();
    if (this.fresh) { this.fresh = false; this.off = {}; this.swap = null; this.foot = { L: this.newFoot(), R: this.newFoot() }; this.collar = null; } else if (this.swap) { this.begin(this.swap, dt, moves && up === 'stary' && body !== up); this.swap = null; }
    for (const [k, o] of Object.entries(this.off)) { o.t += dt; const x = o.f(o.t); if (o.t >= o.T) { delete this.off[k]; continue; } if (o.rot) now[k].premultiply(QA.setFromAxisAngle(o.dir, x)); else now[k].addScaledVector(o.dir, x); }
    this.wasDt = dt; if (moves) for (const k of [...ROT, ...VEC]) this.past[k].copy(old[k]); for (const k of ROT) { this.last[k + '2'] = (this.last[k + '2'] ??= QN()).copy(this.last[k]); this.last[k].copy(now[k]); } for (const k of VEC) { this.last[k + '2'] = (this.last[k + '2'] ??= V()).copy(this.last[k]); this.last[k].copy(now[k]); }
    this.body(dt); if (low === 'ruch' || low === 'czar') this.legsChod(dt, of[low]); else this.legsIK(dt, low === 'klip' ? goal : old); this.hands(); this.extra(dt); this.write();
  }

  /** Mag obrócił się od poprzedniej klatki: zapamiętane pozy obracają się przeciwnie, więc gaśnie tylko prawdziwa różnica ułożenia, a nie sam obrót. */
  yawed() {
    const f = this.P.face, d = Math.atan2(Math.sin((this.faced ?? f) - f), Math.cos((this.faced ?? f) - f)); this.faced = f; if (Math.abs(d) < 1e-6) return; QA.setFromAxisAngle(T1.set(0, 1, 0), d);
    for (const k of TURN) this.past[k].premultiply(QA); this.past.pel.applyQuaternion(QA); for (const o of ['', '2']) { for (const k of TURN) this.last[k + o]?.premultiply(QA); this.last['pel' + o]?.applyQuaternion(QA); } for (const s of SIDES) { this.foot[s].loc.applyQuaternion(QA); this.foot[s].was.applyQuaternion(QA); }
  }

  /** Początek zmiany: ile brakuje do nowego celu i z jakim rozpędem ciało się ruszało. */
  begin({ up, low, keep }, dt, seen = false) { // seen: góra wraca do starego ruchu, więc liczy się jego poza sprzed klatki, a to, co zrobił w tej, widać od razu (strzał i odbicie bez opóźnienia)
    const { now, last, off } = this, h = Math.max(this.wasDt || dt, 1e-3);
    for (const k of [...ROT, ...VEC]) {
      const T = LOWER.has(k) ? low : up; if (!T) continue; const l1 = last[k], l2 = last[k + '2'] ?? l1, to = seen && !LOWER.has(k) ? this.past[k] : now[k]; delete off[k]; let f;
      if (l1.isQuaternion) { turnVec(QA.copy(l1).multiply(QB.copy(to).invert()), T1); turnVec(QA.copy(l1).multiply(QB.copy(l2).invert()), T2).divideScalar(h); } else { T1.subVectors(l1, to); T2.subVectors(l1, l2).divideScalar(h); }
      const x = T1.length(); if (x < 1e-5) continue; T1.divideScalar(x); const v = clamp(T2.dot(T1), -40 * x, Math.min(6, 6 * x)); f = fade(x, v, T); if (f) off[k] = { f, t: 0, T, dir: T1.clone(), rot: !!l1.isQuaternion };
    }
    if (low && !keep) for (const s of SIDES) { this.foot[s].lock = null; this.foot[s].re = low; } // keep: stopy stoją dalej, zmienia się tylko ciało nad nimi
  }

  /** Poza z grup starego systemu, w układzie całej postaci (mesh). */
  read() {
    const P = this.P, o = this.old, J = this.J, B = this.B ??= M4(), b = P.body; MA.compose(b.position, b.quaternion, T1.set(1, 1, 1)); P.low.updateMatrix(); B.multiplyMatrices(MA, P.low.matrix); // bez ściskania ciała ze zrywu
    const m = (this.gm ??= {}), put = (k, g, up) => { g.updateMatrix(); (m[k] ??= M4()).multiplyMatrices(up, g.matrix); return m[k]; };
    put('hips', P.hips, B); put('torso', P.torso, B); put('chest', P.chest, m.torso); for (const s of SIDES) { put('arm' + s, P['arm' + s], m.chest); put('fore' + s, P['fore' + s], m['arm' + s]); put('boot' + s, P['boot' + s], m.hips); put('shin' + s, P['shin' + s], m['boot' + s]); } put('staff', P.staff, m.foreR);
    const rot = (k, q) => q.setFromRotationMatrix(m[k]), rel = (a, b, q) => rot(b, q).premultiply(rot(a, QA).invert());
    rot('hips', o.miednica); rot('chest', o.piers); o.kreg1.copy(o.miednica).slerp(o.piers, .30); o.kreg2.copy(o.miednica).slerp(o.piers, .66);
    o.pel.copy(J.miednica).applyMatrix4(m.hips).sub(J.miednica); T1.copy(J.miednica).add(o.pel); for (let i = 1; i < 4; i++) T1.add(T2.subVectors(J[SPINE[i]], J[SPINE[i - 1]]).applyQuaternion(o[SPINE[i - 1]])); o.piersT.copy(J.piers).applyMatrix4(m.chest).sub(T1);
    for (const s of SIDES) {
      o['oboj' + s].identity(); rel('chest', 'arm' + s, o['ram' + s]); rel('arm' + s, 'fore' + s, o['przed' + s]); rot('boot' + s, o['udo' + s]); rel('boot' + s, 'shin' + s, o['golen' + s]);
      const L = P[s], a = (L.ft || 0) + (L.fix || 0); rot('shin' + s, o['stopa' + s]).multiply(QA.setFromAxisAngle(X, a)); o['nosek' + s].identity(); // stopa zgina się tak jak w player.js (flex)
      const g = this.pivot('shin' + s), ank = T1.copy(J['stopa' + s]).sub(g).applyMatrix4(m['shin' + s]); o.ball[s].subVectors(J['nosek' + s], J['stopa' + s]).applyQuaternion(o['stopa' + s]).add(ank); o.on[s] = 0;
    }
    rot('staff', o.bron); o.bronT.setFromMatrixPosition(m.staff).sub(T1.subVectors(J.dlonR, J.przedR).applyMatrix4(m.foreR)); o.chw.set(P.gripW ?? 0, 0, 0); o.wolna.set(0, 0, 0); o.bronC.setFromMatrixPosition(m.staff).sub(T1.copy(J.piers).applyMatrix4(m.chest)).applyQuaternion(QA.copy(o.piers).invert());
  }

  /** Poza z klipu w chwili t. */
  sample(o) {
    const a = this.acts[this.live], { cR, cP, up, bones } = this; a.time = clamp(this.t, 0, a.getClip().duration - 1e-4); this.mixer.update(0);
    for (const k of this.names) { const b = bones[k], p = up[k]; if (p) { cR[k].copy(cR[p]).multiply(b.quaternion); cP[k].copy(b.position).applyQuaternion(cR[p]).add(cP[p]); } else { cR[k].copy(b.quaternion); cP[k].copy(b.position); } }
    for (const k of SPINE) o[k].copy(cR[k]); o.pel.subVectors(cP.miednica, this.J.miednica); o.piersT.set(0, 0, 0); o.bronT.set(0, 0, 0); o.bron.copy(cR.bron); const z = cP.znaki; o.chw.set(z.z, 0, 0); o.on.L = z.x; o.on.R = z.y; o.wolna.set(cP.droga.z, 0, 0); o.bronC.subVectors(cP.bron, cP.piers).applyQuaternion(QA.copy(cR.piers).invert());
    for (const s of SIDES) { for (const b of ['oboj', 'ram', 'przed', 'golen', 'nosek']) o[b + s].copy(bones[b + s].quaternion); o['udo' + s].copy(cR['udo' + s]); o['stopa' + s].copy(cR['stopa' + s]); o.ball[s].copy(cP['nosek' + s]); if (this.close) o.ball[s].z += s === 'L' ? cP.droga.x : cP.droga.y; } // przy bossie gra nie robi już kroku za ciosem, więc stopa ląduje bliżej
  }

  place(k) { const p = this.up[k]; return this.Pt[k].subVectors(this.J[k], this.J[p]).applyQuaternion(this.R[p]).add(this.Pt[p]); }

  /** Tułów i ręce: kręgosłup zgina się na trzech kręgach, a cios mierzy górą ciała tam, gdzie patrzy gracz. */
  body(dt) {
    const { now, R, Pt, J, P } = this; const cz = this.src.up === 'czar' ? this.czar : null, k = this.live ? .4 : cz ? cz.aim : 0; this.aimW += ((k ? 1 : 0) - this.aimW) * (1 - Math.exp(-14 * dt)); if (k) this.aimK = k; const aim = clamp((P.G.pitch || 0) * (this.aimK ?? .4), cz ? -.34 : -.16, cz ? .42 : .2) * this.aimW, AX = T6.copy(X); if (cz) AX.applyAxisAngle(UP, cz.look.x - P.face);
    Pt.miednica.copy(J.miednica).add(now.pel); SPINE.forEach((k, i) => { if (i) this.place(k); R[k].copy(now[k]); if (i) R[k].premultiply(QA.setFromAxisAngle(AX, aim * i / 3)); }); Pt.piers.add(now.piersT);
    this.place('kolnierz'); R.kolnierz.copy(R.piers);
    for (const s of SIDES) { R['oboj' + s].copy(R.piers).multiply(now['oboj' + s]); this.place('oboj' + s); this.place('ram' + s); R['ram' + s].copy(R['oboj' + s]).multiply(now['ram' + s]); this.place('przed' + s); R['przed' + s].copy(R['ram' + s]).multiply(now['przed' + s]); }
    R.bron.copy(now.bron).premultiply(QA.setFromAxisAngle(AX, aim));
  }

  /** IK jako poprawka: środek zostaje po tej samej stronie, więc przy zerowej poprawce nic się nie zmienia. a, b: kości, c: koniec, T: dokąd ma sięgnąć. */
  bend(a, b, c, T, pole = null) {
    const { R, Pt, J } = this, S = Pt[a], u0 = V().subVectors(J[b], J[a]), f0 = V().subVectors(c, J[b]), u = u0.clone().applyQuaternion(R[a]), f = f0.clone().applyQuaternion(R[b]), la = u.length(), lb = f.length(), d = V().subVectors(T, S), L = Math.min(d.length(), (la + lb) * .9985); d.normalize();
    const mid = pole ?? u.clone(), side = mid.addScaledVector(d, -mid.dot(d)); if (side.lengthSq() < 1e-8) side.set(0, 0, -1); side.normalize();
    const co = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), u2 = d.clone().multiplyScalar(la * co).addScaledVector(side, la * Math.sqrt(1 - co * co)), f2 = d.clone().multiplyScalar(L).sub(u2);
    R[a].premultiply(carry(u, f, u2, f2, QA)); R[b].premultiply(carry(f, u.negate(), f2, T1.copy(u2).negate(), QB)); Pt[b].copy(S).add(u2); return V().copy(S).addScaledVector(d, L);
  }

  /** Nogi: stopa, która stoi, zostaje w jednym miejscu posadzki, choć ciało jedzie dalej; stopa w powietrzu leci na swoje miejsce z klipu. */
  legsIK(dt, goal) {
    const { now, R, Pt, J, P } = this, W = this.W ??= M4(), I = this.I ??= M4(), clip = goal === this.goal, fly = this.fly, lead = this.i % 2 ? 'L' : 'R'; W.compose(P.mesh.position, P.mesh.quaternion, P.mesh.scale); I.copy(W).invert();
    for (const s of SIDES) {
      const F = this.foot[s], to = V().copy(goal.ball[s]).applyMatrix4(W), stand = clip && goal.on[s] > .5 && fly < .4; let start = F.re; F.re = 0; // to: gdzie stopa ma być w świecie
      let lift = !clip;
      if (stand) {
        if (!F.lock) { F.lock = V().copy(F.at.lengthSq() ? F.at : to); start ||= .10; } // staje: różnica do nowego miejsca gaśnie, zamiast skoczyć
        T1.set(F.lock.x - to.x, 0, F.lock.z - to.z); const far = T1.length(), max = DRAG[this.close ? 1 : 0] * SCALE;
        if (far > max) { if (this.close && !start) { start = .12; lift = true; } T1.multiplyScalar(this.close ? 0 : max / far); F.lock.x = to.x + T1.x; F.lock.z = to.z + T1.z; } to.x = F.lock.x; to.z = F.lock.z; // przy bossie: za daleko, więc stopa robi mały krok, a nie sunie
      } else if (F.lock) { F.lock = null; start ||= .13; } // odrywa się: różnica gaśnie w locie
      to.applyMatrix4(I); if (fly > .001 && clip) { to.z += fly * (s === lead ? -.34 : .26); to.y += fly * (s === lead ? .06 : .12); } // gra dosuwa maga do bossa: to długi sus, jedna noga z przodu, druga ciągnie się za ciałem
      if (start && F.n > 1) { // różnica liczy się względem ciała, nie świata: gdy gra szybko dosuwa maga do bossa, stopa jedzie z nim zamiast skakać
        T1.subVectors(F.loc, to); const x = T1.length(), T = start; F.f = null;
        if (x > 1e-4) { T1.divideScalar(x); const v = T2.subVectors(F.loc, F.was).divideScalar(Math.max(this.wasDt || dt, 1e-3)).dot(T1); F.dir = T1.clone(); F.f = fade(x, clamp(v, -12 * x, Math.min(2, 6 * x)), T); F.T = T; F.t = 0; F.x = lift ? x : 0; }
      }
      if (F.f) { F.t += dt; const x = F.f(F.t); if (F.t >= F.T || x <= 0) F.f = null; else { to.addScaledVector(F.dir, x); if (F.x > .06 && P.grounded) to.y += Math.sin(Math.PI * clamp(F.t / F.T, 0, 1)) ** 2 * Math.min(.07, F.x * .22); } } // przy zmianie postawy stopa robi krok zamiast sunąć
      this.leg(s, to, QN().copy(now['stopa' + s]).multiply(QB.setFromAxisAngle(X, clip && s !== lead ? -.55 * fly : 0)), clip, W);
    }
  }
  /** Nogi w ruchu postaci: miejsce każdej stopy wyznacza mag_chod.js. */
  legsChod(dt, goal) { const W = this.W ??= M4(), I = this.I ??= M4(), m = this.P.mesh; W.compose(m.position, m.quaternion, m.scale); I.copy(W).invert(); const L = this.chod.feet(dt, goal, W, I, this.steps); for (const s of SIDES) this.leg(s, L[s].to, L[s].turn, true, W, Math.max(dt, 1e-4)); } // dt bywa zerem, gdy gra stoi
  /** Jedna noga: poduszka stopy trafia w to (układ maga), stopa stoi tak jak turn, a biodro i kolano wynikają z IK. */
  leg(s, to, turn, clip, W, chod = 0) { // chod: nogi nowego ruchu, kolano zawsze zgina się do przodu uda
    const { now, R, Pt, J } = this, F = this.foot[s]; F.was.copy(F.n ? F.loc : to); F.loc.copy(to); F.n++; if (chod) { (F.av ??= V()).copy(F.at).negate(); (F.show ??= QN()).copy(this.P.mesh.quaternion).multiply(turn); } F.at.copy(to).applyMatrix4(W); if (chod) F.av.add(F.at).divideScalar(chod); const pole = () => chod ? V(0, 0, -1).applyQuaternion(R['udo' + s]) : null; {
      const f = 'stopa' + s, foot = R[f].copy(turn), ank = V().subVectors(J[f], J['nosek' + s]).applyQuaternion(foot).add(to); R['udo' + s].copy(now['udo' + s]); this.place('udo' + s); R['golen' + s].copy(now['udo' + s]).multiply(now['golen' + s]); this.place('golen' + s);
      const E = this.bend('udo' + s, 'golen' + s, J[f], ank, pole()); // za daleko: pięta idzie wyżej, a poduszka stopy zostaje na ziemi
      const miss = E.distanceTo(ank); if (miss > .002 && clip) { T1.subVectors(ank, to); T2.subVectors(E, to).normalize().multiplyScalar(T1.length()); foot.premultiply(QA.setFromUnitVectors(T3.copy(T1).normalize(), T2.clone().normalize())); T1.subVectors(J[f], J['nosek' + s]).applyQuaternion(foot).add(to); R['udo' + s].copy(now['udo' + s]); R['golen' + s].copy(now['udo' + s]).multiply(now['golen' + s]); this.place('golen' + s); E.copy(this.bend('udo' + s, 'golen' + s, J[f], T1.clone(), pole())); }
      Pt[f].copy(E); this.place('nosek' + s); R['nosek' + s].copy(foot).multiply(now['nosek' + s]);
    }
  }

  /** Dłonie: prawa pięść obejmuje rękojeść wzdłuż ostrza, lewa sięga na rękojeść pod nią, kiedy ma ją trzymać. */
  hands() {
    const { now, R, Pt, J } = this, g = clamp(now.chw.x, 0, 1); const chod = this.src.up === 'ruch' ? this.chod : null; if (chod?.plant > 0) { const T = V().copy(chod.grip(V(0, 1, 0).applyQuaternion(R.bron))), h = V().subVectors(J.dlonR, J.przedR).applyQuaternion(R.przedR).add(Pt.przedR), w = smoothstep(chod.plant, 0, 1); this.bend('ramR', 'przedR', J.dlonR, h.lerp(T, w)); }
    this.place('dlonR'); const E = Pt.dlonR; if (this.moves && !this.live) { T4.copy(E).add(now.bronT); chod?.floor(T4, R.bron); now.bronT.copy(T4).sub(E); } const U = V(0, 1, 0).applyQuaternion(R.bron), w = V().subVectors(this.WR, J.przedR).applyQuaternion(R.przedR).add(Pt.przedR).sub(E), z = w.addScaledVector(U, -w.dot(U)).normalize();
    R.dlonR.setFromRotationMatrix(MA.makeBasis(T1.crossVectors(U, z), U, z)); Pt.bron.copy(E).add(now.bronT);
    const w0 = clamp(now.wolna.x, 0, 1); if (w0 > .001) { Pt.bron.lerp(T1.copy(now.bronC).applyQuaternion(R.piers).add(Pt.piers), w0); R.dlonR.slerp(R.przedR, w0); } // ostrze w lewej ręce: prawa jest wolna
    R.skretR.copy(R.przedR); this.place('skretR');
    if (g > .001) {
      const hilt = V().copy(Pt.bron).addScaledVector(U, -.150), fd = V().subVectors(hilt, Pt.ramL); fd.addScaledVector(U, -fd.dot(U)).normalize(); const un = U.clone().negate(), sd = V().crossVectors(fd, un);
      const q = QC.setFromRotationMatrix(MB.makeBasis(fd, sd, un).multiply(MA.makeBasis(this.LD, this.LS, this.LU).transpose())), wrist = V().copy(this.LS).multiplyScalar(.034).addScaledVector(this.LD, .072).applyQuaternion(q).negate().add(hilt); const hand = q.clone();
      const free = V().subVectors(J.dlonL, J.przedL).applyQuaternion(R.przedL).add(Pt.przedL), far = Pt.ramL.distanceTo(wrist), ok = 1 - smoothstep(far, .55, .62); this.gripK = g * ok; const at = free.lerp(wrist, this.gripK); this.bend('ramL', 'przedL', J.dlonL, at); this.place('dlonL'); R.dlonL.copy(R.przedL).slerp(hand, this.gripK);
    } else { this.gripK = 0; this.place('dlonL'); R.dlonL.copy(R.przedL); }
    const k = this.gripK; R.skretL.copy(R.przedL); this.place('skretL'); this.place('palce1'); R.palce1.copy(R.dlonL).multiply(QA.setFromAxisAngle(this.LU, -lerp(.22, 1.43, k))); this.place('palce2'); R.palce2.copy(R.palce1).multiply(QA.setFromAxisAngle(this.LU, -lerp(.30, 1.54, k)));
    this.place('kciuk'); R.kciuk.copy(R.dlonL).multiply(QA.setFromAxisAngle(this.LU, -lerp(.10, .84, k))).multiply(QA.setFromAxisAngle(this.LD, -.44 * k));
  }

  /** Kości pomocnicze: pół zgięcia w łokciach i kolanach (staw nie zapada się do środka), naramiennik i kołnierz, który dogania tułów. */
  extra(dt) {
    const { R, Pt } = this, W = QC.copy(this.P.mesh.quaternion); for (const s of SIDES) { R['lok' + s].copy(R['ram' + s]).slerp(R['przed' + s], .5); Pt['lok' + s].copy(Pt['przed' + s]); R['naram' + s].copy(R['oboj' + s]).slerp(R['ram' + s], .62); Pt['naram' + s].copy(Pt['ram' + s]); R['kol' + s].copy(R['udo' + s]).slerp(R['golen' + s], .5); Pt['kol' + s].copy(Pt['golen' + s]); }
    const world = QN().copy(W).multiply(R.piers); if (!this.collar || !dt) this.collar ??= world.clone(); else this.collar.slerp(world, 1 - Math.exp(-26 * dt)); const a = this.collar.angleTo(world); if (a > .16) this.collar.slerp(world, 1 - .16 / a); R.kolnierz.copy(W).invert().multiply(this.collar);
  }

  /** Wynik: macierze dla skóry i położenie grup, za którymi idzie reszta (miecz, poły, ogień, cień, kopie). */
  write() {
    const { R, Pt, J, P, B } = this, inv = MB.copy(B).invert(), D = (k, out) => out.compose(Pt[k], R[k], T1.set(1, 1, 1)).multiply(MA.makeTranslation(-J[k].x, -J[k].y, -J[k].z)).premultiply(inv);
    for (const k of this.names) D(k, this.mats[k].matrixWorld); const w = (k) => this.mats[k].matrixWorld;
    this.kept = this.groups.map((g) => ({ p: g.position.clone(), r: g.rotation.clone() }));
    const world = this.gw ??= {}, set = (key, bone, up, at) => { const g = P[key], M = (world[key] ??= M4()).copy(w(bone)); if (at) M.multiply(MA.makeTranslation(at.x, at.y, at.z)); const L = M4().copy(up).invert().multiply(M); L.decompose(g.position, g.quaternion, T1); return M; }; // up: gdzie jest rodzic w układzie „low”
    const one = M4(); set('hips', 'miednica', one); const wa = V(0, 1.08, 0), t = set('torso', 'piers', one, wa), chest = M4().copy(t).multiply(MA.makeTranslation(0, -1.08, 0));
    for (const s of SIDES) { set('arm' + s, 'ram' + s, chest, J['ram' + s]); set('fore' + s, 'przed' + s, world['arm' + s], J['przed' + s]); set('boot' + s, 'udo' + s, world.hips, J['udo' + s]); set('shin' + s, 'golen' + s, world['boot' + s], J['golen' + s]); }
    set('staff', 'bron', world.foreR, J.bron);
  }
}
