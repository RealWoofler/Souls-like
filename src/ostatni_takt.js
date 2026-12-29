import * as THREE from 'three';
import { play, quake } from './audio.js?v=5c2f010f';
import { Finale, along } from './finale.js?v=5c2f010f';
import { Cord, Fray, RED, Ropes, hemp } from './liny.js?v=5c2f010f';
import { DOWNBEATS, TICKS } from './music.js?v=5c2f010f';

const Q = new THREE.Quaternion();
const $ = (id) => document.getElementById(id), { clamp, lerp, smoothstep } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BLOOD = [3.2, .22, .12], EMBER = [3, .75, .2], BONE = [.94, .85, .68];
// kolejne ujęcia: początek w sekundach
const MUTE = 1.2, WAKE = 3.5, FORM = 5.2, PLAY = 7.4, HUSH = 10.2, CUT = 11.9, HIT = 12.25, LAST = 12.95, CRASH = 14.05, HEAD = 15.25, BOW = 17.95, VEIL = 21.3, END = 22.8;
const GONE = [5.25, 6.0], GRAB = 6.32, AIM = 11.05; // kostur wyparowuje, mag chwyta batutę, bierze na cel nici
const SNAPS = [10.42, 10.66, 10.9, 11.5, 11.75, HIT, HIT]; // nici, na których wisi dłoń Mistrza, pękają od szarpania, ostatnie dwie przecina batuta
const WRIST = -13.6, BIG = 1.35, LIMP = [.30, .24, .30, .36, .42], DEAD = [.10, .10, .09, .12, .15], DUST = [.10, .08, .07]; // dłoń Mistrza: gdzie ma nadgarstek, jaka jest duża, palce bezwładne i leżące
const LIES = lying(-.3, -.1, .68); // leży na krawędzi, grzbietem do widowni: widać szwy, pęknięcia i czerwone nici
/** Obrót leżącej dłoni: a w lewo lub w prawo, x podnosi nadgarstek, roll przechyla ją wokół palców. */
function lying(a, x, roll) { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + x, Math.PI / 2 + a, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), roll)), 'YXZ'); return [e.x, e.y, e.z]; }
const FALL = 1.2; // ile przed chwilą zero trwa odrzut po ostatnim ciosie
const HANG = 7, MAGE = 17, HIGH = 33, FALLS = 30.0, ROPE = [47, 50.2], STUCK = [.62, 1.12, MAGE - .72]; // HIGH: jak wysoko wisi dłoń, FALLS: ile spada; ROPE: odcinek nici, który się strzępi; STUCK: gdzie w deskach tkwi batuta

/**
 * Ruch maga rozpisany w czasie sceny. Opis pól jak w finale.js, do tego fold = przedramię w poprzek piersi, look = [głowa w górę, w bok] i z = krok w stronę sceny.
 * Klatka podaje tylko to, co się zmienia, więc każda część ciała ma własne tempo, a między klatkami ruch jest ciągły.
 */
const MOVE = [
  // kostur rozpływa się w wyciągniętej dłoni
  [5.2, { L: [.14, .16], R: [-.12, .14], z: 0, bend: .02, tilt: 0, turn: 0, twist: .08, l: [.12, -.2, .4], r: [1.0, .22, .55, -.06, -.04], look: [-.02, -.15] }],
  [5.85, { bend: .03, twist: .10, l: [.3, -.3, .5], r: [1.05, .24, .5, -.04, -.04], look: [.05, -.18] }],
  // sięga po batutę wbitą w deski, chwyta ją i wyrywa jednym ruchem w górę
  [6.2, { L: [.5, .55], R: [-.34, .4], z: 0, bend: -.34, tilt: -.05, twist: .34, l: [-.1, -.5, .5], r: [.95, .12, .12, 3.0, 0], look: [-.3, -.22] }],
  [6.42, { L: [.56, .66], R: [-.36, .46], bend: -.40, twist: .38, r: [.92, .10, .16, 3.0, 0], look: [-.34, -.22] }],
  [6.72, { L: [.2, .14], R: [-.3, .15], bend: .2, tilt: .02, twist: -.3, l: [.6, -1.15, .35], r: [2.35, .75, .2, .2, -.5], look: [.24, 0] }],
  [7.1, { L: [.14, .12], R: [-.3, .24], bend: .12, twist: -.5, l: [.9, -1.0, .6], r: [2.2, .75, .45, .35, -.5], look: [.06, 0] }],
  // znak pierwszy: zamaszyste cięcie w dół i w lewo
  [7.32, { L: [.1, .1], R: [-.32, .32], z: .05, bend: .12, tilt: -.05, twist: -.62, l: [1.1, -.9, .9], r: [2.3, .75, .5, .3, -.5], look: [0, .05] }],
  [7.6, { L: [.62, .78], R: [-.5, .45], z: -.35, bend: -.3, tilt: .1, twist: .55, l: [.2, -.9, .7], r: [.95, 0, .3, -1.45, .1], look: [-.05, 0] }],
  [7.82, { bend: -.34, twist: .8, l: [-.1, -.8, .6], r: [.65, -.35, .5, -1.65, .6] }],
  // znak drugi: odwrót, lewa dłoń podnosi chór
  [8.1, { L: [.38, .45], R: [-.36, .38], bend: -.16, tilt: .06, twist: .68, l: [.4, -.2, 1.0], r: [.85, -.4, .85, -1.2, .75], look: [-.1, .1] }],
  [8.4, { L: [.16, .12], R: [-.42, .22], z: -.45, bend: .16, tilt: -.1, twist: -.5, l: [1.9, -.75, .35], r: [1.3, 1.1, .15, -.7, -.9], look: [.15, -.05] }],
  [8.62, { twist: -.74, l: [2.3, -.7, .3], r: [1.2, 1.28, .2, -.6, -1.1] }],
  // znak trzeci: obie ręce w górę i całym ciężarem w dół
  [8.93, { L: [.05, .06], R: [-.16, .1], z: -.35, bend: .24, tilt: 0, twist: -.2, l: [2.7, -.55, .5], r: [2.7, .45, .4, .3, -.4], look: [.2, 0] }],
  [9.2, { L: [.95, 1.25], R: [-.45, .95], z: -.7, bend: -.55, twist: .15, l: [.55, -.6, .35], r: [.85, .35, .2, -1.3, -.2], look: [.1, 0] }],
  [9.42, { bend: -.62, l: [.3, -.75, .4], r: [.6, .4, .25, -1.45, -.25] }],
  [9.9, { L: [.42, .48], R: [-.4, .32], z: -.6, bend: -.1, twist: -.1, l: [1.1, -.95, .6], r: [1.2, .65, .6, -.5, -.4], look: [.1, 0] }],
  // patrzy w górę, bierze zamach jak oszczepnik i ciska batutą w linę
  [10.7, { L: [.3, .24], R: [-.34, .24], z: -.35, bend: .06, tilt: 0, turn: -.05, twist: -.25, l: [1.0, -.5, .6], r: [1.5, .6, 1.1, .1, -.2], look: [.4, 0] }],
  [11.35, { L: [.42, .3], R: [-.5, .52], bend: .22, twist: -.72, l: [2.0, -.3, .25], r: [2.25, .85, 1.45, -.22, -.05], look: [.52, .05] }],
  [11.78, { L: [.46, .34], R: [-.56, .62], z: -.28, bend: .28, twist: -.86, l: [2.15, -.3, .2], r: [2.2, .95, 1.6, -.25, -.05], look: [.56, .08] }],
  [11.95, { L: [.95, .9], R: [-.72, .36], z: -1.1, bend: -.22, tilt: .1, turn: .18, twist: .66, l: [-.3, -.8, .5], r: [2.35, .1, .06, -.35, 0], look: [.6, 0] }],
  [12.3, { L: [1.0, 1.0], R: [-.76, .4], z: -1.3, bend: -.3, twist: .8, l: [-.5, -.75, .5], r: [1.35, -.1, .2, 0, 0], look: [.66, 0] }],
  // prostuje się, a podmuch spadającej dłoni każe mu zasłonić twarz
  [13.5, { L: [.5, .6], R: [-.45, .35], z: -1.25, bend: -.02, tilt: .04, turn: .1, twist: .28, l: [.2, -.4, .7], r: [.4, .3, .5, 0, 0], look: [.4, 0] }],
  [14.21, { L: [.66, .85], R: [-.62, .42], z: -1.1, bend: -.36, tilt: -.06, turn: .05, twist: .38, l: [1.75, .3, 1.4], r: [.3, .5, .6, 0, 0], look: [-.3, .1] }],
  [14.7, { L: [.5, .6], R: [-.5, .35], z: -1.0, bend: -.24, tilt: -.03, twist: .28, l: [1.45, .15, 1.45], r: [.25, .4, .6, 0, 0], look: [-.15, .05] }],
  [15.24, { L: [.24, .22], R: [-.22, .2], z: -.9, bend: 0, tilt: 0, turn: 0, twist: -.05, l: [.4, -.3, .7], r: [.14, .2, .45, 0, 0], look: [0, 0] }],
  // głowa metronomu pod nogami: patrzy na nią, aż zgaśnie
  [15.26, { z: 0 }],
  [15.65, { bend: -.04, look: [-.3, -.32] }],
  [16.45, { L: [.2, .26], R: [-.1, .12], bend: -.09, tilt: .04, twist: -.12, l: [.16, -.2, .5], r: [.12, .16, .42, 0, 0], look: [-.4, -.42] }],
  [17.85, { L: [.2, .28], R: [-.1, .1], bend: -.11, tilt: .05, twist: -.14, l: [.14, -.18, .55], r: [.12, .16, .42, 0, 0], look: [-.42, -.42] }],
  // podnosi wzrok na widownię
  [18.7, { L: [.12, .14], R: [-.12, .14], bend: .02, tilt: 0, twist: .02, l: [.12, -.22, .45], r: [.14, .18, .4, 0, 0], fold: 0, look: [.06, 0] }],
  // wdech: prostuje się, prawa dłoń z batutą idzie na serce, a lewa otwiera się szeroko do widowni
  [19.6, { L: [.02, .03], R: [-.04, .05], z: 0, bend: .09, tilt: -.02, twist: -.10, l: [1.05, -.75, .55], r: [.5, .4, 1.3, 0, 0], fold: -1.05, look: [.05, 0] }],
  [19.95, { bend: .11, twist: -.14, l: [1.15, -1.25, .22] }],
  // ukłon: ciężar na lewą nogę, prawa cofa się, plecy proste, lewa ręka zatacza niski łuk za biodro; chwila bez ruchu i spokojny powrót
  [20.55, { L: [.20, .10], R: [-.20, .16], z: .12, bend: -.74, tilt: .02, twist: .12, l: [.10, -1.05, .20], r: [.5, .4, 1.3, 0, 0], look: [-.62, 0] }],
  [21.0, { L: [.21, .11], R: [-.22, .17], z: .13, bend: -.79, tilt: .02, twist: .14, l: [-.34, -.80, .18], r: [.5, .4, 1.3, 0, 0], look: [-.68, 0] }],
  [21.75, { L: [.03, .04], R: [-.05, .06], z: 0, bend: .03, tilt: 0, twist: 0, l: [.02, -.34, .35], r: [.5, .4, 1.3, 0, 0], fold: -1.05, look: [.04, 0] }],
  [22.55, { bend: .02, twist: -.03, l: [.08, -.2, .35], r: [.14, .16, .4, 0, 0], fold: 0, look: [.05, .05] }],
];
// o ile wcześniej ruszają poszczególne części: najpierw nogi i biodra, potem tułów, ręce, a na końcu wolna dłoń
const LEAD = { L: .07, R: .07, z: .05, turn: .09, bend: .06, tilt: .05, twist: .06, r: .035, fold: .035, l: -.01, look: .02 };
const TRACKS = Object.keys(LEAD).map((f) => [f, MOVE.filter((m) => f in m[1]).map(([t, m]) => [t, [m[f]].flat()])]);
/** Poza w chwili t; oddech i drobne drżenie nigdy nie pozwalają mu zastygnąć. */
function pose(t, strain) {
  const o = { k: 30 }; for (const [f, keys] of TRACKS) { const v = along(keys, t + LEAD[f]); o[f] = v.length > 1 ? [...v] : v[0]; }
  const s = Math.sin(t * 2.3), w = Math.sin(t * 1.1 + 1), q = strain * Math.sin(t * 47) * .02;
  o.bend += s * .018 + q; o.tilt += w * .014; o.twist += w * .02; o.l[0] += s * .035; o.l[2] += w * .05; o.r[0] += s * .025 + q; o.r[3] += w * .02 + q; o.look[1] += Math.sin(t * .7) * .03;
  o.L[1] += (1 - s) * .012; o.R[1] += (1 - s) * .012; return o;
}

/** Aksamitna połowa kurtyny; zasuwa się tuż przed kamerą. */
const velvet = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uS: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float uT, uS; varying vec2 vUv;
    void main(){ float x = vUv.x, y = vUv.y, w = x * 62. + sin(y * 3. + uT * 1.4 + x * 5.) * .55 + sin(x * 19.) * 1.1, f = sin(w) * .5 + .5;
      vec3 c = f > .68 ? vec3(.30, .018, .035) : f > .28 ? vec3(.15, .008, .02) : vec3(.045, .003, .010);
      if (f < .28 && sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * .6) > .2) c *= .45;
      float hem = uS > 0. ? 1. - x : x; if (hem < .022) c = f > .45 ? vec3(.62, .36, .09) : vec3(.26, .13, .03);
      c *= .55 + .45 * smoothstep(0., .5, y); gl_FragColor = vec4(c, 1.); }`,
});

/**
 * Ostatni takt. Dyrygent przegrał, ale próbuje prowadzić dalej i nikt go nie słucha. Orkiestra podnosi głowy i patrzy na maga.
 * Mag odkłada kostur, wyrywa z desek jego batutę i daje nią trzy znaki, a chórzyści rzucają liny: na ręce, na nogi, a na końcu przez palce martwej dłoni Mistrza, która wisi nad sceną.
 * Wciągnięty w górę Dyrygent szarpie się tak, że nici dłoni pękają jedna po drugiej. Mag ciska batutą w ostatnie i na Dyrygenta spada jego własny mistrz, a metronom dobija do końca.
 */
export class LastBeat extends Finale {
  start(done) {
    const { player, boss, hud, orbs, shards, arena, ult, fx, world, scene } = this.G;
    Object.assign(this, { on: true, done, ended: false, dir: V(0, 0, 1), right: V(1, 0, 0), look: V(), v1: V(), tick: 0, struck: 0, props: [], kick: 0, then: null, hushed: false }); // ustawienie stałe: za Dyrygentem jest chór i głębia sceny
    orbs.clear(); shards.reset(); this.G.spells.reset(); ult.chains.clear(); for (const p of arena.plates) arena.clear(p);
    this.teatr = world.teatr; this.drop = this.load = 0; world.setDark(0); this.cutLoose(boss);
    boss.J.baton.updateWorldMatrix(true, false); this.hand = boss.J.baton.getWorldPosition(V()); boss.angle += boss.spin; this.launch(FALL, MUTE, V(0, 0, MAGE), 0, Math.PI); this.kneel = 0;
    boss.hide(false); Object.assign(boss, { spin: 0, recoil: 1, flash: 1, stunned: false, rushing: false, awake: 0, section: null, disarmed: false, calm: 7 }); boss.tilt.set(0, 0, 0); boss.go('wisi', 9); boss.taniec?.zakonczenie({ FALL, MUTE, WAKE, PLAY, HUSH, HIT, LAST, CRASH, znaki: DOWNBEATS, szarpie: SNAPS.filter((x) => x < HIT) }); boss.J.baton.visible = false; boss.trail.m.visible = false;
    $('hud').classList.add('cine'); $('cine').hidden = false; $('combo').hidden = true; ult.lines.clearRect(0, 0, 9999, 9999); $('cine-title').textContent = ''; $('skip').hidden = false; hud.attack('');

    // batuta wylatuje mu z ręki i wbija się w scenę przed magiem
    const b = this.baton = boss.J.baton.clone(); b.visible = true; b.scale.setScalar(.25); b.position.copy(this.hand); this.prop(b);
    const J = boss.J, chor = boss.players.filter((p) => p.kind === 'chor'), [back, front] = [chor.filter((p) => p.m.position.z < 0), chor.filter((p) => p.m.position.z > 0)].map((l) => l.sort((a, b) => a.m.position.x - b.m.position.x)), at = DOWNBEATS.map((d) => PLAY + d), [i, ii, iii] = at;
    // pierwszy znak: ręce, drugi: nogi i pas, trzeci: dwie liny przez palce dłoni, na których pojedzie w górę
    this.ropes = new Ropes(scene, [
      { p: back[0], part: J.farmR, y: -1.05, rx: .62, rz: .62, at: i }, { p: back[4], part: J.farmL, y: -1.05, rx: .62, rz: .62, at: i + .06 },
      { p: front[0], part: J.shinR, y: -2.3, rx: .62, rz: .62, at: ii }, { p: front[4], part: J.shinL, y: -2.3, rx: .62, rz: .62, at: ii + .05 }, { p: back[2], part: J.torso, y: 1.35, rx: 1.22, rz: 1.02, at: ii + .10 },
      { p: front[1], part: J.torso, y: 3.1, rx: 1.82, rz: 1.36, turns: 2, at: iii, over: -1 }, { p: back[3], part: J.torso, y: 3.6, rx: 1.95, rz: 1.42, turns: 2, at: iii + .05, over: 1 },
    ]); this.thrower = front[4];
    this.fray = new Fray(scene, ...ROPE, SNAPS); this.red = hemp(0x1c0206); this.bridle = Array.from({ length: 5 }, () => new Cord(scene, 16, .10, this.red, 5, RED)); this.held = this.thrown = false; this.jerk = 0;
    // głowa, która potoczy się do maga
    const h = this.skull = J.head.clone(true); this.heart = h.children[J.head.children.indexOf(J.pend)]; this.eye = boss.eyeMat.clone(); h.traverse((o) => { if (o.material === boss.eyeMat) o.material = this.eye; }); h.scale.setScalar(.2); h.visible = false; h.rotation.order = 'YXZ'; this.prop(h);
    this.veil = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4), velvet()); m.material.uniforms.uS.value = -s; m.frustumCulled = false; m.renderOrder = 50; m.visible = false; m.userData.s = s; this.prop(m); return m; });
    fx.shake(.8); play('impact'); play('baton');
  }
  /** Kostur znika od dołu do kamienia, a jego brzeg rozżarza się i ulatuje iskrami. k: 0 cały, 1 nie ma go wcale, null = oddaje zwykły wygląd. */
  fade(k, dt = 0) {
    const { player, fx } = this.G, { staff } = player, LO = -1.0, HI = 1.62;
    if (k === null) { if (this.worn) for (const [o, m] of this.worn) { o.material.dispose(); o.material = m; o.visible = true; } this.worn = null; return; }
    if (!this.worn) {
      this.worn = []; this.line = { value: LO }; staff.updateMatrixWorld(true); const inv = staff.matrixWorld.clone().invert();
      staff.traverse((o) => {
        if (!o.isMesh || !o.visible) return; const m = o.material, c = m.clone(), base = m.onBeforeCompile, key = m.customProgramCacheKey(), rel = { value: inv.clone().multiply(o.matrixWorld) }; c.userData = {};
        c.onBeforeCompile = (s, r) => { base.call(m, s, r); s.uniforms.uLine = this.line; s.uniforms.uRel = rel; s.vertexShader = `varying vec3 vGone; uniform mat4 uRel;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGone = (uRel * vec4(position, 1.)).xyz;')}`;
          s.fragmentShader = `varying vec3 vGone; uniform float uLine;\n${s.fragmentShader.replace('#include <opaque_fragment>', `float gone = vGone.y - uLine + .07 * sin(vGone.x * 90. + vGone.y * 47.) + .05 * sin(vGone.z * 130. - vGone.y * 71.); if (gone < 0.) discard; outgoingLight = mix(vec3(1.2, 3.4, 4.2), outgoingLight, smoothstep(.02, .16, gone));\n#include <opaque_fragment>`)}`; };
        c.customProgramCacheKey = () => key + 'znika'; this.worn.push([o, m]); o.material = c;
      });
    }
    const y = this.line.value = lerp(LO, HI + .1, clamp(k, 0, 1)), p = staff.localToWorld(V(0, Math.min(y, 1.3), 0));
    if (Math.random() < dt * 60) fx.burst(p, { n: 3, color: [1, 3, 3.6], speed: .7, up: 1.6, size: .13, life: 1.1, drag: .6, spread: .2 });
    if (k >= 1 && this.worn[0][0].visible) { for (const [o] of this.worn) o.visible = false; fx.burst(p, { n: 46, color: [1.4, 3.6, 4.2], speed: 3.2, up: 1.2, size: .16, life: 1.3, drag: 1.6 }); play('orb'); }
  }
  prop(o) { this.G.scene.add(o); this.props.push(o); }

  stop() {
    const was = this.on; super.stop(); if (!was) return;
    for (const o of this.props) { o.removeFromParent(); } for (const m of this.veil) { m.geometry.dispose(); m.material.dispose(); } this.ropes.dispose(); this.fray.dispose(); for (const c of this.bridle) c.dispose(); this.red.dispose(); this.eye.dispose(); this.props.length = 0;
    const { boss } = this.G; Object.assign(boss, { awake: null, disarmed: false, air: 0, calm: 0 }); this.fade(null); boss.J.baton.visible = true; boss.taniec?.wolny(); this.teatr.reset();
  }

  update(dt) {
    const { boss, player, fx, input } = this.G, { teatr } = this; this.step = dt;
    const from = this.t, t = this.t += dt, at = (x) => from < x && t >= x; boss.taniec?.scena(t);
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) { const [kind, s] = this.then || []; this.then = null; this.flash(s || 0, kind); } // po białym błysku od razu czerwony
    this.kick = (this.kick || 0) * Math.exp(-4.5 * dt);
    if (!this.ended && t > 1 && input.pressed('Space', 'Enter')) { this.skip(); return; }
    if (t >= END && !this.ended) { this.ended = true; $('cine').hidden = $('skip').hidden = true; this.done(); }

    this.flyBaton(t, at);
    if (t < MUTE) this.tumble(dt, t, at);
    if (at(MUTE)) { this.place(); this.hang(); boss.pos.set(0, 0, 0); boss.air = 0; boss.tilt.set(0, 0, 0); }
    // 1. wstaje, odwraca się do orkiestry i daje znak. Nikt nie gra
    if (at(MUTE)) this.scale = 1;
    if (t > MUTE && t < WAKE) { boss.angle = Math.PI; if (at(MUTE + .35)) boss.go('dyrygent', 5); boss.beat += dt * (1.9 - (t - MUTE) * .45); if (at(MUTE + 1.75)) { boss.go('garda', 4); boss.recoil = .6; } }
    // 2. budzą się jeden po drugim, ale patrzą nie na niego
    if (t > WAKE && t < PLAY) { boss.awake = 20 * smoothstep(t, WAKE + .15, WAKE + 1.3); teatr.free = clamp((t - WAKE - .1) / 1.3, 0, 1); } // z budzących się opadają nici
    // 3. kostur wyparowuje, a mag wyrywa z desek batutę Dyrygenta
    if (at(FORM)) { play('ultcharge'); boss.angle = 0; } if (at(GONE[0])) { play('steal'); player.cast(.4); } if (t > GONE[0] && from < GONE[1] + .1) this.fade((t - GONE[0]) / (GONE[1] - GONE[0]), dt);
    if (at(GRAB)) play('ready'); if (at(GRAB + .16)) { play('draw'); play('baton'); fx.shake(.35); fx.burst(V(...STUCK).setY(.1), { n: 34, color: EMBER, speed: 6, up: 6, size: .2, life: .7, gravity: 16 }); } if (at(GRAB + .5)) { fx.ring(player.pos, EMBER, 6, .5); play('thud'); }
    // 4. trzy znaki batutą: na każdy chórzyści rzucają liny
    if (at(PLAY)) { boss.go('garda', 14); this.scale = 1; }
    DOWNBEATS.forEach((d, i) => {
      if (!at(PLAY + d)) return; const kind = boss.section = ['cello', 'chor', 'beben'][i]; for (const p of boss.players) if (p.kind === kind) p.hit = 1;
      play('baton'); play('whoosh'); play(['snap', 'sever', 'boom'][i]); fx.shake(.3 + i * .1); fx.ring(player.pos, EMBER, 7, .45);
    });
    if (t > PLAY && t < HUSH) boss.beat += dt * 1.25;
    if (t > PLAY - .6 && t < CRASH) this.ropes.update(t, HIT + .05, (side, out) => side < 0 ? this.palm.over(1, 0, out) : this.palm.over(4, 1, out), (o) => { // lina złapała: zwoje się zaciskają
      const p = o.part.localToWorld(V(0, o.y, 0)); play('chain'); play('thud'); fx.burst(p, { n: 16, color: BONE, speed: 5, size: .2, life: .4, gravity: 10 }); fx.shake(.35); boss.recoil = 1; boss.flash = .5; if (!boss.disarmed) { boss.disarmed = true; boss.go('wisi', 9); } });
    const struggle = t > HUSH - .3 && t < HIT ? 1 : 0; this.jerk = Math.max(0, this.jerk - dt * 3.2); SNAPS.forEach((x, i) => { // każde szarpnięcie kosztuje dłoń jedną nić
      if (x >= HIT || !at(x)) return; this.jerk = 1; boss.recoil = 1; play('rip'); play('snap'); fx.shake(.3 + i * .06); fx.burst(V(0, (ROPE[0] + ROPE[1]) / 2, 0), { n: 22, color: BONE, speed: 4, size: .1, life: .6, gravity: 8 }); });
    if (t > PLAY && t < LAST) {
      const up = smoothstep(t, PLAY + DOWNBEATS[2] + .42, PLAY + DOWNBEATS[2] + 1.0), w = struggle * .5 + this.jerk; boss.air = HANG * up + Math.sin(t * 5) * .15 * up - this.jerk * .5; boss.tilt.set(Math.sin(t * 19) * .05 * w, 0, Math.sin(t * 13) * .12 * w); boss.angle = Math.sin(t * 2.1) * .2 * up;
      this.load = up * (.35 + this.jerk * 1.3); if (at(PLAY + DOWNBEATS[2] + .5)) { play('chain'); play('lunge'); }
    }
    if (t > PLAY && t < CRASH) this.fray.update(t, this.drop, t < HIT ? .25 * struggle + this.jerk : 0);
    // 5. fermata: grają tylko trzeszczące nici, mag bierze je na cel
    if (at(HUSH)) { boss.section = null; boss.beat = Math.round(boss.beat); this.scale = .7; teatr.stare = 1; } if (at(HUSH + .1) || at(AIM + .05) || at(AIM + .5)) play('heart'); if (at(AIM)) { this.scale = 1; play('draw'); }
    // 6. rzut batutą: ostatnie nici pękają i nic już nie trzyma dłoni
    if (at(CUT)) { play('whoosh'); play('lunge'); fx.shake(.4); }
    if (at(HIT)) { const p = V(0, (ROPE[0] + ROPE[1]) / 2, 0); this.scale = .2; play('sever'); play('rip'); play('snap'); this.flash(.07); fx.shake(.8); fx.burst(p, { n: 90, color: EMBER, speed: 9, size: .16, life: .9, gravity: 6 }); fx.burst(p, { n: 60, color: BONE, speed: 6, size: .12, life: 1, gravity: 8 }); }
    if (at(HIT + .3)) { this.scale = .5; play('crack'); }
    // 7. spada na kolana i patrzy w górę
    if (at(LAST)) { this.scale = 1; this.body = null; boss.go('kleka', 18); boss.tilt.set(0, 0, 0); boss.angle = .25; this.load = 0; play('tear'); }
    if (t > LAST && t < CRASH) { const k = clamp((t - LAST) / .38, 0, 1); boss.air = HANG * (1 - k * k); if (at(LAST + .38)) { play('thud'); fx.shake(.4); boss.go('oslona', 9); } }
    if (t > HIT) this.drop = FALLS * clamp((t - HIT - .08) / (CRASH - HIT - .08), 0, 1) ** 2.2;
    if (at(CRASH)) this.crash(); this.master(dt, t, at);
    if (t > CRASH && t < END + 6 && Math.random() < dt * 26) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 9; fx.burst({ x: Math.cos(a) * r, y: .3 + Math.random() * 3, z: Math.sin(a) * r }, { n: 1, color: EMBER, speed: .6, up: 3, size: .22, life: 1.6, drag: .6 }); }
    // 8. głowa toczy się do maga i dobija ostatnie takty
    if (at(HEAD)) { this.scale = 1; teatr.focus = player.pos; this.turn(); }
    this.roll(t, at);
    player.gold = smoothstep(t, HEAD + 1.2, BOW); teatr.lull = smoothstep(t, HEAD + TICKS.at(-1), HEAD + TICKS.at(-1) + 1.3) * .93; // światła teatru gasną razem z metronomem
    // 9. ukłon i kurtyna
    if (at(VEIL)) play('whoosh');
    this.act(dt, t);
    this.fly(dt * this.scale);
  }

  /** Ustawia maga na chwilę t; tkaniny dostają pęd z kroków i obrotów ciała. */
  act(dt, t) {
    const { player } = this.G; if (t < FORM) { if (t > MUTE) player.pos.set(0, 0, MAGE); return; }
    const was = player.act, o = player.act = pose(t, smoothstep(t, AIM, CUT - .2) * (t < CUT ? 1 : 0)), g = 1 - Math.exp(-9 * dt); player.pos.set(0, 0, MAGE + o.z * (t < HEAD ? 1 : -1));
    if (was && dt) { player.vel.z += (clamp((o.z - was.z) / dt * 2.2, -13, 13) - player.vel.z) * g; player.vel.x += (clamp((o.twist - was.twist) / dt * 1.5, -8, 8) - player.vel.x) * g; }
  }

  /** Cięcie po upadku: mag stoi już tyłem do sceny, twarzą do widowni, a za nim leży dłoń Mistrza. */
  turn() { const { player } = this.G; this.G.yaw = Math.PI; player.face = Math.PI; player.springs.face = { x: Math.PI, v: 0 }; player.vel.set(0, 0, 0); for (const b of this.bits) { if (b.p.z > 8) b.s.setScalar(0); else if (!b.rest) b.v.z = Math.min(0, b.v.z); } } // gruz nie zasłania ani jego, ani dłoni

  /** Odrzut: leci bezwładnie tyłem, spada na kolana, sunie po deskach i odwraca się do swojej orkiestry. */
  tumble(dt, t, at) {
    const { boss, fx } = this.G, b = this.blow, k = this.soar(dt), s = t + FALL, q = clamp((s - .12) / .72, 0, 1), far = Math.min(1, Math.hypot(b.from.x, b.from.z) / 12);
    boss.air = b.hop * (1 - q * q) + 4 * (1.6 + far * 1.6) * q * (1 - q); const back = b.angle + wrap(b.away - b.angle) * far * smoothstep(q, 0, 1); boss.angle = back + wrap(Math.PI - back) * smoothstep(t, .15, MUTE); boss.tilt.set(-.5 * Math.sin(q * Math.PI) * (.4 + far * .6), 0, 0);
    if (q >= 1 && !this.kneel) { this.kneel = 1; boss.go('kleka', 10); boss.recoil = .9; play('thud'); fx.shake(.45); fx.ring(boss.pos, BONE, 6, .4); fx.burst(boss.pos, { n: 40, color: BONE, speed: 9, up: 4, size: .3, life: .6, gravity: 16 }); }
    if (q >= 1 && k < .95 && Math.random() < dt * 60 * far) fx.burst({ x: boss.pos.x, y: .1, z: boss.pos.z }, { n: 3, color: EMBER, speed: 4, up: 3, size: .2, life: .4, gravity: 14 });
  }

  /** Batuta: wypada mu z ręki i wbija się w deski, trafia do dłoni maga, a na końcu leci w nici dłoni. */
  flyBaton(t, at) {
    const b = this.baton, { player, fx, scene } = this.G, stuck = V(...STUCK), down = Q.setFromEuler(new THREE.Euler(1.36, .35, 0)).clone();
    if (t < GRAB) {
      const k = clamp((t + FALL - .1) / (MUTE + FALL + .2), 0, 1); b.position.lerpVectors(this.hand, stuck, k); b.position.y += Math.sin(Math.min(1, k * 1.02) * Math.PI) * 8;
      if (k < 1) b.rotation.set(k * 24, .5, k * 3); else { b.quaternion.copy(down); b.rotateX(Math.sin(t * 34) * .10 * Math.exp(-(t - MUTE - .3) * 4)); }
      if (at(MUTE + .3)) { play('spearin'); fx.burst(stuck.clone().setY(.1), { n: 16, color: EMBER, speed: 4, up: 4, gravity: 14, size: .25, life: .5 }); } return;
    }
    if (t < CUT) { // w dłoni: leży w układzie kostura, którego miejsce zajęła
      if (!this.held) { this.held = true; player.staff.attach(b); this.grip = [b.position.clone(), b.quaternion.clone()]; }
      const k = smoothstep(t, GRAB, GRAB + .2); b.position.lerpVectors(this.grip[0], V(0, .12, 0), k); b.quaternion.slerpQuaternions(this.grip[1], Q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), k); return;
    }
    const to = V(0, (ROPE[0] + ROPE[1]) / 2, 0); if (!this.thrown) { this.thrown = true; scene.attach(b); this.from = b.position.clone(); }
    const u = (t - CUT) / (HIT - CUT), dir = to.clone().sub(this.from).normalize(); b.position.copy(this.from).addScaledVector(dir, (this.from.distanceTo(to) - 1.6) * Math.min(1, u) + Math.max(0, u - 1) * 14); b.quaternion.setFromUnitVectors(V(0, 0, 1), dir); b.rotateZ(t * 20); b.visible = t < LAST;
    if (u < 1 && Math.random() < .9) fx.burst(b.position, { n: 2, color: EMBER, speed: 1, size: .2, life: .35 });
  }

  crash() {
    const { fx, boss, player, world } = this.G, p = V(0, 1.6, 0); this.scale = .45; boss.hide(); this.hush(); this.ropes.hide(); this.fray.hide();
    this.flash(.05, 'krach'); this.then = ['demon', .07]; this.kick = 1; quake(); // krótki biały błysk, mocne szarpnięcie kamery i niski grzmot z dysonansem
    fx.shake(1); play('impact'); play('boom'); play('crumble'); play('crack'); fx.light(p, 0xffa050, 260, .16); /* gaśnie razem z błyskiem, żeby od razu było widać szwy i pęknięcia */ fx.ring(p, EMBER, 15, .8); fx.ring(p, BLOOD, 11, .6);
    fx.burst(p, { n: 120, color: EMBER, speed: 30, size: .32, life: 1.3, drag: 1, up: 9, gravity: 12 }); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; fx.burst(V(Math.cos(a) * 9, .6, Math.sin(a) * 7), { n: 9, color: DUST, speed: 9, up: 2.5, size: 1.9, life: 2.4, drag: 1.8 }); } fx.burst(p, { n: 110, color: BONE, speed: 18, size: .4, life: 1.6, drag: 1, up: 9, gravity: 14 });
    for (let i = 0; i < 190; i++) this.bit(p.clone().add(V().randomDirection().multiplyScalar(3)), .14 + Math.random() ** 2 * .85, 19, [0x4a3228, 0x2e2024, 0x6a4a34, 0xcdbfa6, 0x8d1426][i % 5]);
    for (const q of boss.players) q.hit = 0; player.vel.set(0, 0, 7); world.setMood(.12); this.drop = FALLS; this.land(1);
  }
  /** Ostatni cios: jego nici pękają, a obie dłonie zwisają bezwładnie tam, gdzie były. */
  cutLoose() {
    const R = this.teatr.rece; R.mode = 'scena'; if (!R.broken) R.snapAll(); [this.other, this.palm] = R.hands;
    for (const h of R.hands) { Object.assign(h.want, { c: LIMP, sp: 1.1, f: 1.3, z: .45 }); h.kick(V(0, 7, 0), .5, -3); }
  }
  /** Jedna dłoń wisi martwa nad środkiem sceny, na wiązce nici pod stropem; druga w głębi, za chórem. */
  hang() {
    const { palm: p, other: o } = this; Object.assign(p, { low: false, size: BIG, bend: 1.25, armRate: 6, crumple: 1 }); p.mesh.visible = o.mesh.visible = true; p.arm.set(-66, 84, -10); Object.assign(p.want, { p: V(WRIST, HIGH, 0), r: [Math.PI / 2 + .16, Math.PI / 2, 0], c: LIMP, sp: 1.2, f: 1.6, z: .5 }); p.snap();
    Object.assign(o, { low: false, size: 1.2, bend: .8, crumple: 1 }); o.arm.set(20, 100, -56); Object.assign(o.want, { p: V(15, 25, -49), r: [2.95, .1, .12], c: LIMP, sp: .9, f: 1.1, z: .4 }); o.snap();
  }
  /** Dłoń leży na deskach. bounce = 1: właśnie uderzyła, więc palce podskakują i dopiero potem więdną. */
  land(bounce) {
    const { palm: p, other: o } = this; Object.assign(p.want, { p: V(WRIST - 1.4, HIGH - FALLS + 1.6, -4.5), r: LIES, c: DEAD, sp: 1.55, f: 2.3, z: .4 }); o.want.p.set(17, -30, -52); o.want.r = [2.6, .3, .5]; if (!bounce) { p.snap(); o.snap(); return; }
    p.kick(V(0, 15, 0), -.9, -9); p.fingers.forEach((f, i) => { f.S.v[0] -= 2.2 * (i % 2); f.sp.v[0] += 5; });
  }
  /** Prowadzi dłoń Mistrza: ugina się pod linami, spada palcami do góry, a rękaw wali się na scenę chwilę po niej. */
  master(dt, t, at) {
    const { palm: p, teatr } = this, { fx } = this.G; if (t < MUTE) return; const w = p.want, dead = t >= CRASH, fall = clamp(this.drop / FALLS, 0, 1), arm = smoothstep(t, CRASH - .28, CRASH + .36);
    if (!dead) { // pod ciężarem najmocniej uginają się palce, przez które idą liny
      const l = this.load, b = [0, .30, .03, .10, .26], up = smoothstep(t, HIT + .1, HIT + .7); w.p.set(WRIST, HIGH - this.drop - l * .9 + Math.sin(t * 1.1) * .25 * (1 - fall), Math.sin(t * .8) * .3); w.c = LIMP.map((v, i) => lerp(v + b[i] * l + Math.sin(t * 1.3 + i) * .02, -.14 - .05 * (i % 3), up)); w.r[0] = Math.PI / 2 + .16 + l * .10 + Math.sin(fall * Math.PI) * .16; w.r[2] = Math.sin(t * .9) * .03 + this.jerk * .05; w.f = up ? 4 : 2.2; w.sp = lerp(1.2, 1.7, up); w.g = lerp(1, .8, up);
      if (t > HIT) { p.P.x[1] = w.p.y; p.P.v[1] = 0; }
    } else w.g = .75;
    p.arm.set(-66 - 14 * arm, lerp(84, 1.5, arm), lerp(-10, -3, arm)); p.armRate = 12; p.crumple = lerp(1, .62, arm); p.bend = lerp(1.25, .5, arm);
    if (at(CRASH + .30)) { play('thud'); play('crumble'); fx.shake(.4); this.kick = Math.max(this.kick, .45); for (let i = 0; i < 6; i++) fx.burst(V(-16 - i * 4, .4, (i % 3 - 1) * 4), { n: 22, color: DUST, speed: 7, up: 3, size: 1.7, life: 2, drag: 2.4 }); } // rękaw
    if (at(CRASH + .75)) { play('thud'); fx.shake(.25); } // druga dłoń, gdzieś za sceną
    const s = teatr.shade; s.visible = t > HIT; s.material.opacity = .82 * smoothstep(fall, .05, .9); s.position.set(-1, .05, 0); s.scale.setScalar(lerp(9, 22, fall)); // cień rośnie pod spadającą dłonią
    // uprząż: od wiązki nici do pierścienia na nadgarstku i do kostek; po upadku leży zerwana na dłoni i deskach
    const load = t < HIT ? .03 * this.jerk : 0; this.bridle.forEach((c, i) => {
      const A = i < 4 ? p.over(i + 1, 0, V(), .9) : p.mesh.localToWorld(V(0, -3, -3.2)), B = V(0, ROPE[0] - this.drop, 0), k = smoothstep(t, CRASH - .5, CRASH + .4), a = i * 2.5 + .6; B.lerp(V(A.x + Math.cos(a) * 7, .12, A.z + Math.sin(a) * 9), k); const slack = smoothstep(t, HIT, HIT + .5);
      c.pts.forEach((q, j) => { const u = j / (c.n - 1), m = Math.sin(u * Math.PI); q.lerpVectors(A, B, u); q.x += Math.sin(u * 9 + i * 2) * m * (slack * 1.1 + load * Math.sin(t * 60)); q.z += Math.cos(u * 8 + i) * m * slack * 1.1; q.y = Math.max(.12, q.y + m * slack * (1 - k) * 2.5); if (k > 0 && u > .35) q.y = lerp(q.y, Math.max(.12, q.y * (1 - (u - .35) * 1.5)), k); }); c.draw(); });
  }
  /** Po katastrofie orkiestra znowu milknie, tym razem na dobre; nadal ją widać. */
  hush() { const { boss } = this.G; for (const p of boss.players) p.m.visible = true; boss.awake = 0; boss.section = null; }

  roll(t, at) {
    const h = this.skull, q = t - HEAD, k = clamp(q / .5, 0, 1), to = V(-.95, .07, MAGE + 2.2); h.visible = q > 0; if (q <= 0) return;
    h.position.lerpVectors(V(-3.8, 3.4, 9), to, k); h.position.y += Math.abs(Math.sin(Math.min(1, k) * Math.PI * 1.5)) * 1.5 * (1 - k); h.rotation.set((1 - k) ** 1.4 * -9 + .02, .31, (1 - k) * 5 + .13); if (at(HEAD + .3) || at(HEAD + .48)) { play('thud'); this.G.fx.shake(.15); }
    let i = TICKS.findLastIndex((x) => q >= x); const a = i < 0 ? 0 : TICKS[i], b = TICKS[i + 1]; // wahadło dobija do boku dokładnie na tyknięcie, a po ostatnim opada na środek
    const side = i % 2 ? 1 : -1, amp = .5 * (1 - Math.max(0, i) * .12); this.heart.rotation.z = i < 0 ? Math.sin(q * 9) * .3 : b ? side * amp * Math.cos(clamp((q - a) / (b - a), 0, 1) * Math.PI) : side * amp * Math.cos((q - a) * 3.4) * Math.exp(-(q - a) * 4.5);
    const live = q < TICKS.at(-1) ? .55 + .45 * Math.exp(-(q - a) * 4) : Math.exp(-(q - TICKS.at(-1)) * 3.2); this.eye.color.setRGB(4.6 * live + .03, 1.4 * live + .01, .3 * live + .02); this.G.boss.beat = Math.round(this.G.boss.beat);
  }

  skip() {
    const { ult, boss } = this.G; this.place(); this.turn(); boss.pos.set(0, 0, 0); boss.air = 0; ult.demon.show(0); this.flash(0); this.scale = 1; this.rest(); boss.hide(); this.hush(); this.ropes.hide(); this.fray.hide(); this.baton.visible = false;
    Object.assign(this.teatr, { focus: this.G.player.pos, stare: 1, lull: .93, free: 1 }); this.drop = FALLS; this.load = 0; this.t = END - .001; this.hang(); this.land(0); this.master(0, this.t, () => false); this.hushed = true; // pominięta scena: muzyka łagodnie gaśnie, zostaje dźwięk wygranej
  }

  get part() { const t = this.t; return this.hushed ? '' : t < MUTE ? 'blow' : t < WAKE ? 'niemy' : t < PLAY ? 'budza' : t < HUSH ? 'graja' : t < HIT ? 'still' : t < LAST ? 'cios' : t < CRASH ? 'lina' : t < HEAD ? 'krach' : 'kurtyna'; }

  camera(cam) {
    const { boss, player, fx, time } = this.G, { look } = this, t = Math.max(this.t, MUTE), pos = cam.position, P = player.pos, B = boss.center; let fov = 50, roll = 0;
    if (P.y < .01) player.plant(); // ciało jest już ułożone: buty stają na deskach
    if (t < WAKE) { const k = (t - MUTE) / (WAKE - MUTE); pos.set(-4.2 + k * 1.2, 1.5 + k * .5, 8.4 - k * .9); look.set(.4, 3.9, -8); fov = 50; } // zza jego pleców: ręce w górze, chór ani drgnie
    else if (t < FORM) { const k = (t - WAKE) / (FORM - WAKE); pos.set(3.5 - k * 2.5, 4.3, -21.8); look.set(.6 - k * .6, 4.1, -37); fov = 34 - k * 5; } // chór podnosi głowy
    else if (t < PLAY) { const k = (t - FORM) / (PLAY - FORM), e = k * k * (3 - 2 * k); player.glow.intensity = 1.5; pos.set(1.5 - e * 1.0, .8 + e * .3, MAGE - 4.3 - e * .5); const h = 1 - smoothstep(t, GONE[1] - .1, GRAB + .1); look.set(.18 - e * .1, 1.15 + e * .5 + h * .62, MAGE); fov = 46 + h * 12; } // batuta na pierwszym planie, za nią mag; dopóki kostur znika, kadr mieści go całego
    else if (t < PLAY + .86) { const k = (t - PLAY) / .86; player.glow.intensity = 1.4; const e = smoothstep(t, PLAY + .34, PLAY + .6); pos.set(3.5 - k * .4, 1.3 + k * .3, MAGE + 3.9 - k * .4); look.set(-2.6 + e * 2.6, 2.6 + e * .9, 0); fov = 50 - e * 25; roll = .04 - k * .03; } // zza maga: jego znak, a w głębi pierwsze liny łapią ręce
    else if (t < PLAY + 1.76) { // chórzysta bierze zamach i rzuca, a kamera leci za liną aż do jego nóg
      const q = t - PLAY - .86, m = this.thrower.m.position, r = Math.hypot(m.x, m.z), x = m.x / r, z = m.z / r, e = smoothstep(q, .27, .52); pos.set(m.x - x * 9 + z * 4.6, 4.4 - e * 1.2, m.z - z * 9 - x * 4.6); look.set(m.x, 5.1, m.z).sub(pos).normalize().lerp(this.v1.set(0, 3.4, 0).sub(pos).normalize(), e).add(pos); fov = 52 - e * 22; }
    else if (t < HUSH - .4) { const k = (t - PLAY - 1.76) / (HUSH - PLAY - 2.16); pos.set(1.6 - k * .5, .9, 14.2); look.set(0, 9.5 + boss.air * .5, 0); fov = 80; roll = -.04; } // od podłogi: liny przez palce dłoni i w górę
    else if (t < SNAPS[0] - .08) { const k = (t - HUSH + .4) / .54; pos.set(2.6, 5.2, 10.5 - k * .8); look.set(0, 12.4 + k * .6, 0); fov = 66; roll = .07; } // szarpie się, a wszystko wisi na jednej dłoni
    else if (t < AIM) { const k = (t - SNAPS[0] + .08) / (AIM - SNAPS[0] + .08); pos.set(3.5 - k * .5, 49.2, 4.1 - k * .6); look.set(0, 48.6, 0); fov = 50; roll = -.05; } // nici dłoni pękają jedna po drugiej
    else if (t < CUT + .1) { const k = (t - AIM) / (CUT + .1 - AIM); player.glow.intensity = 1.6; pos.set(1.9 - k * .3, .62, MAGE - 3.5 + k * .2); look.set(.12, 1.75, MAGE - .2); fov = 50; } // mag celuje w górę
    else if (t < LAST) { const k = clamp((t - HIT) / (LAST - HIT), 0, 1); pos.set(3.1, 47.8, 3.3); look.set(0, 48.5 - k * k * 5, 0); fov = 56 + k * 6; roll = .06; } // batuta przecina ostatnie nici
    else if (t < CRASH) { const k = (t - LAST) / (CRASH - LAST), y = HIGH - this.drop; pos.set(1.2, .8, 8.2 + k * 1.5); look.set(0, Math.max(3.4, Math.min(11, 4 + y * .28)), 0); fov = 74; roll = -.06; } // z podłogi w górę: spada na niego jego mistrz
    else if (t < HEAD) { const k = (t - CRASH) / (HEAD - CRASH); player.glow.intensity = 1.4; pos.set(-2.4, 1.5, MAGE + 5.2 + k * .6); look.set(.6, 3.2, 0); fov = 58; }
    else { const k = smoothstep(t, HEAD, BOW + .6); player.glow.intensity = 1.6; const e = smoothstep(t, BOW, BOW + 1.4); pos.set(-.35 + k * .25 + e * 1.5, .55 + k * .35 + e * .5, MAGE + 4.3 - k * .3); look.set(-.28 + k * .1 + e * .42, 1.35 + k * .1 + e * .10, MAGE); fov = 47 + e * 7; } // przy ziemi: metronom na pierwszym planie, za nim mag, a w głębi leżąca dłoń; do ukłonu kamera odsłania ją całą
    if (this.t < MUTE) fov = this.approach(pos, look, fov);
    const s = fx.trauma ** 2 * .3; look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    const kick = (this.kick || 0) ** 2, w = performance.now() / 1000; // uderzenie dłoni: szarpie w prawdziwym czasie, choć świat zwalnia
    if (kick > .001) { look.x += Math.sin(w * 97) * 1.1 * kick; look.y += Math.sin(w * 83 + 1) * 1.4 * kick; pos.y += Math.sin(w * 71 + 2) * .22 * kick; roll += Math.sin(w * 59) * .05 * kick; }
    if (cam.aspect < 1.4) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
    const c = smoothstep(t, VEIL, END), half = Math.tan(fov * Math.PI / 360); // kurtyna jest przyklejona do kamery
    for (const m of this.veil) { m.visible = c > 0; if (!m.visible) continue; const { s: q } = m.userData, w = half * Math.max(1, cam.aspect) * 1.08; m.material.uniforms.uT.value = time; m.scale.set(w / 4.4 * 1.04, half * 2.3 / 4, 1); m.quaternion.copy(cam.quaternion); m.position.set(q * (w * .5 + (1 - c) * w * 1.15), 0, -1 - q * .004).applyMatrix4(cam.matrixWorld); }
  }
}
