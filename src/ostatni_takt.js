import * as THREE from 'three';
import { play } from './audio.js';
import { Finale } from './finale.js';
import { gash } from './demon.js';
import { DOWNBEATS, TICKS } from './music.js';

const $ = (id) => document.getElementById(id), { clamp, lerp, smoothstep } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BLOOD = [3.2, .22, .12], EMBER = [3, .75, .2], BONE = [.94, .85, .68];
// kolejne ujęcia: początek w sekundach
const MUTE = 1.2, WAKE = 3.5, FORM = 5.2, PLAY = 6.8, HUSH = 9.5, CUT = 10.8, HIT = 10.98, LAST = 11.8, CRASH = 12.9, HEAD = 14.1, BOW = 16.8, VEIL = 18.4, END = 19.7;
const FALL = 1.2; // ile przed chwilą zero trwa odrzut po ostatnim ciosie
const HANG = 4.6, MAGE = 17, LAMP_FALL = 30.2;

/**
 * Ruch maga rozpisany w czasie sceny. Opis pól jak w finale.js, do tego look = [głowa w górę, w bok] i z = krok w stronę sceny.
 * Klatka podaje tylko to, co się zmienia, więc każda część ciała ma własne tempo, a między klatkami ruch jest ciągły.
 */
const MOVE = [
  // skupiony, zbiera się w sobie i otwiera razem ze skrzydłami
  [5.0, { L: [.12, .2], R: [-.12, .16], z: .9, bend: -.26, tilt: .04, turn: 0, twist: .12, l: [.35, .05, .9], r: [.35, .15, .7, -.35, -.05], look: [-.35, -.1] }],
  [5.45, { L: [.5, .75], R: [-.2, .2], z: .8, bend: -.36, twist: .36, l: [.2, -.1, 1.1], r: [.15, .5, .6, -.9, -.35], look: [-.45, -.12] }],
  [5.87, { L: [.2, .14], R: [-.3, .15], z: 0, bend: .2, tilt: -.04, twist: -.2, l: [.9, -1.35, .25], r: [1.5, 1.15, .15, .1, -.6], look: [.22, 0] }],
  [6.3, { bend: .12, twist: -.28, l: [.7, -1.2, .45], r: [1.35, 1.05, .35, .15, -.55], look: [.08, 0] }],
  // znak pierwszy: zamaszyste cięcie w dół i w lewo
  [6.72, { L: [.1, .1], R: [-.32, .32], z: .05, bend: .12, tilt: -.05, twist: -.62, l: [1.1, -.9, .9], r: [2.3, .75, .5, .3, -.5], look: [0, .05] }],
  [7.0, { L: [.62, .78], R: [-.5, .45], z: -.35, bend: -.3, tilt: .1, twist: .55, l: [.2, -.9, .7], r: [.95, 0, .3, -1.45, .1], look: [-.05, 0] }],
  [7.22, { bend: -.34, twist: .8, l: [-.1, -.8, .6], r: [.65, -.35, .5, -1.65, .6] }],
  // znak drugi: odwrót, lewa dłoń podnosi chór
  [7.5, { L: [.38, .45], R: [-.36, .38], bend: -.16, tilt: .06, twist: .68, l: [.4, -.2, 1.0], r: [.85, -.4, .85, -1.2, .75], look: [-.1, .1] }],
  [7.8, { L: [.16, .12], R: [-.42, .22], z: -.45, bend: .16, tilt: -.1, twist: -.5, l: [1.9, -.75, .35], r: [1.3, 1.1, .15, -.7, -.9], look: [.15, -.05] }],
  [8.02, { twist: -.74, l: [2.3, -.7, .3], r: [1.2, 1.28, .2, -.6, -1.1] }],
  // znak trzeci: obie ręce w górę i całym ciężarem w dół
  [8.33, { L: [.05, .06], R: [-.16, .1], z: -.35, bend: .24, tilt: 0, twist: -.2, l: [2.7, -.55, .5], r: [2.7, .45, .4, .3, -.4], look: [.2, 0] }],
  [8.6, { L: [.95, 1.25], R: [-.45, .95], z: -.7, bend: -.55, twist: .15, l: [.55, -.6, .35], r: [.85, .35, .2, -1.3, -.2], look: [.1, 0] }],
  [8.82, { bend: -.62, l: [.3, -.75, .4], r: [.6, .4, .25, -1.45, -.25] }],
  [9.3, { L: [.42, .48], R: [-.4, .32], z: -.6, bend: -.1, twist: -.1, l: [1.1, -.95, .6], r: [1.2, .65, .6, -.5, -.4], look: [.1, 0] }],
  // fermata: kosa powoli nad głowę, odchylenie, ostatni oddech
  [10.3, { L: [.28, .2], R: [-.4, .2], z: -.55, bend: .2, tilt: -.05, turn: 0, twist: -.58, l: [1.35, -1.0, .5], r: [2.85, .35, .25, .5, -.2], look: [.1, 0] }],
  [10.64, { L: [.4, .55], R: [-.5, .5], z: -.42, bend: .27, twist: -.84, l: [1.55, -.85, .65], r: [2.95, .4, .35, .95, -.2], look: [.02, 0] }],
  // cięcie z wykrokiem, broń niesie go dalej
  [10.8, { L: [.7, .8], z: -.6, bend: .18, tilt: 0, turn: -.1, twist: -.8, r: [2.8, .35, .3, .9, -.2] }],
  [10.98, { L: [1.0, 1.05], R: [-.8, .5], z: -1.5, bend: -.5, tilt: .18, turn: .3, twist: .8, l: [-.5, -.9, .5], r: [1.0, .05, .12, -1.4, .15], look: [.1, 0] }],
  [11.35, { L: [1.12, 1.3], R: [-.86, .6], z: -1.75, bend: -.62, tilt: .22, turn: .4, twist: 1.05, l: [-.85, -1.0, .5], r: [.5, -.15, .25, -1.85, .6], look: [.2, 0] }],
  [12.1, { L: [1.1, 1.34], R: [-.85, .64], z: -1.8, bend: -.56, tilt: .18, turn: .36, twist: .96, l: [-.72, -.85, .6], r: [.45, -.1, .3, -1.85, .6], look: [.25, 0] }],
  // prostuje się, a podmuch spadającego żyrandola każe mu zasłonić twarz
  [12.75, { L: [.5, .6], R: [-.45, .35], z: -1.6, bend: -.1, tilt: .04, turn: .1, twist: .28, l: [.2, -.4, .7], r: [.55, .4, .6, -.7, -.2], look: [.3, 0] }],
  [13.06, { L: [.66, .85], R: [-.62, .42], z: -1.2, bend: -.36, tilt: -.06, turn: .05, twist: .38, l: [1.75, .3, 1.4], r: [.6, .55, .6, -.5, -.3], look: [-.3, .1] }],
  [13.55, { L: [.5, .6], R: [-.5, .35], z: -1.0, bend: -.24, tilt: -.03, twist: .28, l: [1.45, .15, 1.45], r: [.5, .45, .6, -.4, -.2], look: [-.15, .05] }],
  [14.09, { L: [.24, .22], R: [-.22, .2], z: -.9, bend: 0, tilt: 0, turn: 0, twist: -.05, l: [.4, -.3, .7], r: [.3, .25, .6, -.3, -.08], look: [0, 0] }],
  // głowa metronomu pod nogami: patrzy na nią, aż zgaśnie
  [14.11, { z: 0 }],
  [14.5, { bend: -.04, look: [-.3, -.32] }],
  [15.3, { L: [.2, .26], R: [-.1, .12], bend: -.09, tilt: .04, twist: -.12, l: [.16, -.2, .5], r: [.28, .24, .62, -.3, -.08], look: [-.4, -.42] }],
  [16.5, { L: [.2, .28], R: [-.1, .1], bend: -.11, tilt: .05, twist: -.14, l: [.14, -.18, .55], r: [.28, .24, .62, -.3, -.08], look: [-.42, -.42] }],
  // wdech, spojrzenie na widownię i ukłon: laska odchodzi szeroko w bok, dłoń na serce
  [16.88, { L: [.14, .14], R: [-.16, .16], bend: .07, tilt: 0, twist: -.02, l: [.6, -.75, .8], r: [.35, .6, .5, -.25, -.4], look: [.06, 0] }],
  [17.38, { L: [.1, .12], R: [-.5, .55], bend: -.76, twist: .14, l: [.75, .45, 1.7], r: [.1, 1.05, .35, .3, -1.05], look: [-.12, 0] }],
  [17.68, { L: [.1, .14], R: [-.52, .6], bend: -.83, twist: .16, l: [.78, .48, 1.75], r: [.08, 1.08, .38, .34, -1.08], look: [-.2, 0] }],
  [18.3, { L: [.16, .16], R: [-.2, .2], bend: .04, twist: -.06, l: [.35, -.35, .65], r: [.3, .26, .6, -.28, -.1], look: [.1, 0] }],
  [19.8, { bend: .03, twist: -.12, l: [.2, -.22, .5], look: [.06, .12] }],
];
// o ile wcześniej ruszają poszczególne części: najpierw nogi i biodra, potem tułów, ręce, a na końcu wolna dłoń
const LEAD = { L: .07, R: .07, z: .05, turn: .09, bend: .06, tilt: .05, twist: .06, r: .035, l: -.01, look: .02 };
const TRACKS = Object.keys(LEAD).map((f) => [f, MOVE.filter((m) => f in m[1]).map(([t, m]) => [t, [m[f]].flat()])]);
/** Płynne przejście przez kolejne klatki: bez przeskoków i bez przestrzelenia poza skrajne położenia. */
function along(keys, t) {
  let i = keys.findLastIndex((k) => t >= k[0]); if (i < 0) return keys[0][1]; if (i >= keys.length - 1) return keys.at(-1)[1];
  const [a, A] = keys[i], [b, B] = keys[i + 1], h = b - a, u = (t - a) / h;
  return A.map((p, j) => {
    const q = B[j], d = (q - p) / h, slope = (x, y) => (x * y <= 0 ? 0 : 2 * x * y / (x + y)), P = keys[i - 1], N = keys[i + 2];
    const m = P ? slope((p - P[1][j]) / (a - P[0]), d) : 0, n = N ? slope(d, (N[1][j] - q) / (N[0] - b)) : 0;
    return p + (q - p) * u * u * (3 - 2 * u) + h * u * (1 - u) * (m * (1 - u) - n * u);
  });
}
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
 * Mag daje trzy znaki, struny wciągają Dyrygenta w górę, potem cisza i jedno cięcie. Żyrandol spada na scenę, a metronom dobija do końca.
 */
export class LastBeat extends Finale {
  start(done) {
    const { player, boss, hud, orbs, shards, arena, ult, fx, world, scene } = this.G;
    Object.assign(this, { on: true, done, ended: false, dir: V(0, 0, 1), right: V(1, 0, 0), look: V(), v1: V(), tick: 0, struck: 0, props: [] }); // ustawienie stałe: za Dyrygentem są organy i chór
    orbs.clear(); shards.reset(); this.G.spells.reset(); ult.chains.clear(); for (const p of arena.plates) arena.clear(p);
    this.opera = world.opera; this.opera.drop = 0; world.setDark(0);
    boss.J.baton.updateWorldMatrix(true, false); this.hand = boss.J.baton.getWorldPosition(V()); boss.angle += boss.spin; this.launch(FALL, MUTE, V(0, 0, MAGE), 0, Math.PI); this.kneel = 0;
    boss.hide(false); Object.assign(boss, { spin: 0, recoil: 1, flash: 1, stunned: false, rushing: false, awake: 0, section: null, disarmed: false }); boss.tilt.set(0, 0, 0); boss.go('wisi', 11); boss.J.baton.visible = false; boss.trail.m.visible = false;
    $('hud').classList.add('cine'); $('cine').hidden = false; $('combo').hidden = true; ult.lines.clearRect(0, 0, 9999, 9999); $('cine-title').textContent = ''; $('skip').hidden = false; hud.attack('');

    // batuta wylatuje mu z ręki i wbija się w scenę przed magiem
    const b = this.baton = boss.J.baton.clone(); b.visible = true; b.scale.setScalar(.32); b.position.copy(this.hand); this.prop(b);
    // struny od każdego grajka
    const J = boss.J, ends = [J.handR, J.handL, J.footR, J.footL, J.head, J.torso], geo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, .5, 0), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, .6) });
    this.strings = boss.players.map((p, i) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; this.prop(m); return { m, p, to: ends[i % 6], wave: p.kind === 'cello' ? 0 : p.kind === 'chor' ? 1 : 2, late: (i * 7 % 20) * .009, k: 0, cut: 0 }; });
    // głowa, która potoczy się do maga
    const h = this.skull = J.head.clone(true); this.heart = h.children[J.head.children.indexOf(J.pend)]; this.eye = boss.eyeMat.clone(); h.traverse((o) => { if (o.material === boss.eyeMat) o.material = this.eye; }); h.scale.setScalar(.2); h.visible = false; h.rotation.order = 'YXZ'; this.prop(h);
    this.veil = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4), velvet()); m.material.uniforms.uS.value = -s; m.frustumCulled = false; m.renderOrder = 50; m.visible = false; m.userData.s = s; this.prop(m); return m; });
    fx.shake(.8); play('impact'); play('baton');
  }
  prop(o) { this.G.scene.add(o); this.props.push(o); }

  stop() {
    const was = this.on; super.stop(); if (!was) return;
    for (const o of this.props) { o.removeFromParent(); } for (const m of this.veil) { m.geometry.dispose(); m.material.dispose(); } this.strings[0].m.geometry.dispose(); this.strings[0].m.material.dispose(); this.eye.dispose(); this.props.length = 0;
    const { boss } = this.G; Object.assign(boss, { awake: null, disarmed: false, air: 0 }); boss.J.baton.visible = true; Object.assign(this.opera, { drop: 0, broken: false, focus: null, stare: 0, lull: 0 });
  }

  update(dt) {
    const { boss, player, fx, world, input, ult } = this.G, { demon } = ult, { opera } = this; this.step = dt;
    const from = this.t, t = this.t += dt, at = (x) => from < x && t >= x;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash(0);
    if (!this.ended && t > 1 && input.pressed('Space', 'Enter')) { this.skip(); return; }
    if (t >= END && !this.ended) { this.ended = true; $('cine').hidden = $('skip').hidden = true; this.done(); }

    this.flyBaton(t, at);
    if (t < MUTE) this.tumble(dt, t, at);
    if (at(MUTE)) { this.place(); boss.pos.set(0, 0, 0); boss.air = 0; boss.tilt.set(0, 0, 0); }
    // 1. wstaje, odwraca się do orkiestry i daje znak. Nikt nie gra
    if (at(MUTE)) this.scale = 1;
    if (t > MUTE && t < WAKE) { boss.angle = Math.PI; if (at(MUTE + .35)) boss.go('dyrygent', 7); boss.beat += dt * (1.9 - (t - MUTE) * .45); if (at(MUTE + 1.75)) { boss.beat = Math.round(boss.beat); boss.go('garda', 4); boss.recoil = .6; } }
    // 2. budzą się jeden po drugim, ale patrzą nie na niego
    if (t > WAKE && t < PLAY) boss.awake = 20 * smoothstep(t, WAKE + .15, WAKE + 1.3);
    // 3. mag przyjmuje batutę: skrzydła, kosa w górę
    if (at(FORM)) { play('ultcharge'); boss.angle = 0; }
    if (at(FORM + .65)) { demon.molt(14); demon.beat(1.1); fx.shake(.4); fx.ring(player.pos, BLOOD, 7, .6); play('thud'); }
    if (t > FORM) demon.fly(dt * (t > HIT && t < LAST ? .35 : 1), smoothstep(t, FORM + .1, FORM + .9) * (1 - smoothstep(t, HEAD + .5, HEAD + 1.5)), { open: t > HUSH && t < CUT ? 1.1 : .95, back: t > HIT ? .45 : .2, lift: t > HUSH ? .55 : .25, amp: t > HUSH ? 0 : .16, rate: .6, size: 1 });
    // 4. trzy znaki: smyczki, chór, bębny. Każdy wciąga go wyżej
    if (at(PLAY)) { boss.go('garda', 14); this.scale = 1; }
    DOWNBEATS.forEach((d, i) => {
      if (!at(PLAY + d)) return;
      this.struck = i + 1; const kind = boss.section = ['cello', 'chor', 'beben'][i]; for (const p of boss.players) if (p.kind === kind) p.hit = 1;
      play('baton'); play(['snap', 'sever', 'boom'][i]); demon.beat(.6); fx.shake(.45 + i * .15); fx.ring(player.pos, EMBER, 9, .5); boss.recoil = 1; boss.flash = .8; if (!i) { boss.disarmed = true; boss.go('wisi', 9); }
    });
    if (t > PLAY && t < HUSH) boss.beat += dt * 1.25;
    if (t > PLAY && t < LAST) { const hang = DOWNBEATS.reduce((s, d, i) => s + [.4, .3, .3][i] * smoothstep(t, PLAY + d + .05, PLAY + d + .5), 0), fight = t < HUSH ? 1 : t < HIT ? .25 : 0; boss.air = HANG * hang; boss.tilt.set(Math.sin(t * 21) * .05 * fight * hang, 0, Math.sin(t * 15) * .1 * fight * hang); boss.angle = Math.sin(t * 2.1) * .22 * hang * fight; }
    this.pull(dt, t);
    // 5. fermata: wszystko staje, kosa wysoko nad głową
    if (at(HUSH)) { boss.section = null; boss.beat = Math.round(boss.beat); this.scale = .5; this.body = .8; opera.stare = .6; }
    if (at(HUSH + .5) || at(HUSH + .95)) play('heart');
    if (t > HUSH && t < CUT && Math.random() < dt * 40) fx.burst({ x: player.pos.x, y: .1, z: player.pos.z }, { n: 2, color: EMBER, speed: .8, up: 6, size: .09, life: 1, spread: 4 });
    // 6. jedno cięcie przez scenę: przez niego, przez struny i przez linę nad nim
    if (at(CUT)) { this.body = 1; play('whoosh'); play('lunge'); }
    if (at(HIT)) {
      this.scale = .12; this.body = .5; demon.wipe(); play('sever'); play('carve'); this.flash(.1); fx.shake(.9); boss.flash = boss.recoil = 1;
      const m = gash(V(0, 1.2, MAGE + 4), V(0, 15.5, -26), 2.3, BLOOD), u = m.material.uniforms; fx.mesh(m, .16, (k) => { u.uTo.value = Math.min(1, .05 + k * 5); u.uFrom.value = Math.max(0, k * 1.7 - .75); u.uW.value = 1 - k * k; m.userData.face(this.G.camera); });
    }
    if (at(HIT + .42)) { play('snap'); play('rip'); for (const s of this.strings) s.cut = .001; fx.burst(boss.center, { n: 90, color: BLOOD, speed: 16, size: .4, life: .7, gravity: 14 }); fx.burst(boss.center, { n: 60, color: BONE, speed: 10, size: .35, life: 1, gravity: 6 }); this.scale = .3; }
    // 7. spada na kolana i patrzy w górę
    if (at(LAST)) { this.scale = 1; this.body = null; boss.go('kleka', 18); boss.tilt.set(0, 0, 0); boss.angle = .25; play('tear'); }
    if (t > LAST && t < CRASH) { const k = clamp((t - LAST) / .38, 0, 1); boss.air = HANG * (1 - k * k); if (at(LAST + .38)) { play('thud'); fx.shake(.4); boss.go('oslona', 9); } }
    if (t > LAST) opera.drop = LAMP_FALL * clamp((t - LAST - .12) / (CRASH - LAST - .12), 0, 1) ** 2.2;
    if (at(CRASH)) this.crash();
    if (t > CRASH && t < END + 6 && Math.random() < dt * 26) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 9; fx.burst({ x: Math.cos(a) * r, y: .3 + Math.random() * 3, z: Math.sin(a) * r }, { n: 1, color: EMBER, speed: .6, up: 3, size: .22, life: 1.6, drag: .6 }); }
    // 8. głowa toczy się do maga i dobija ostatnie takty
    if (at(HEAD)) { this.scale = 1; opera.focus = player.pos; opera.stare = 1; }
    if (at(HEAD + .8)) demon.molt(20);
    this.roll(t, at);
    player.gold = smoothstep(t, HEAD + 1.2, BOW); opera.lull = smoothstep(t, HEAD + TICKS.at(-1), HEAD + TICKS.at(-1) + 1.3) * .93; // wielkie oko na organach gaśnie razem z małym
    // 9. ukłon i kurtyna
    if (at(VEIL)) play('whoosh');
    this.act(dt, t);
    this.fly(dt * this.scale);
  }

  /** Ustawia maga na chwilę t; tkaniny dostają pęd z kroków i obrotów ciała. */
  act(dt, t) {
    const { player, ult } = this.G, b = ult.demon.blade.rotation; if (t < FORM) { if (t > MUTE) player.pos.set(0, 0, MAGE); return; }
    const was = player.act, o = player.act = pose(t, smoothstep(t, HUSH, CUT - .2) * (t < CUT ? 1 : 0)), g = 1 - Math.exp(-9 * dt); player.pos.set(0, 0, MAGE + o.z);
    if (was && dt) { player.vel.z += (clamp((o.z - was.z) / dt * 2.2, -13, 13) - player.vel.z) * g; player.vel.x += (clamp((o.twist - was.twist) / dt * 1.5, -8, 8) - player.vel.x) * g; }
    b.y += ((t > CUT - .3 && t < CRASH + .2 ? Math.PI : Math.PI / 2) - b.y) * (1 - Math.exp(-13 * dt)); // ostrze obraca się do cięcia i z powrotem
  }

  /** Odrzut: leci bezwładnie tyłem, spada na kolana, sunie po deskach i odwraca się do swojej orkiestry. */
  tumble(dt, t, at) {
    const { boss, fx } = this.G, b = this.blow, k = this.soar(dt), s = t + FALL, q = clamp((s - .12) / .72, 0, 1), far = Math.min(1, Math.hypot(b.from.x, b.from.z) / 12);
    boss.air = b.hop * (1 - q * q) + 4 * (1.6 + far * 1.6) * q * (1 - q); const back = b.angle + wrap(b.away - b.angle) * far * smoothstep(q, 0, 1); boss.angle = back + wrap(Math.PI - back) * smoothstep(t, .15, MUTE); boss.tilt.set(-.5 * Math.sin(q * Math.PI) * (.4 + far * .6), 0, 0);
    if (q >= 1 && !this.kneel) { this.kneel = 1; boss.go('kleka', 15); boss.recoil = .9; play('thud'); fx.shake(.45); fx.ring(boss.pos, BONE, 6, .4); fx.burst(boss.pos, { n: 40, color: BONE, speed: 9, up: 4, size: .3, life: .6, gravity: 16 }); }
    if (q >= 1 && k < .95 && Math.random() < dt * 60 * far) fx.burst({ x: boss.pos.x, y: .1, z: boss.pos.z }, { n: 3, color: EMBER, speed: 4, up: 3, size: .2, life: .4, gravity: 14 });
  }

  flyBaton(t, at) {
    const b = this.baton, k = clamp((t + FALL - .1) / (MUTE + FALL + .2), 0, 1), to = V(-2.1, .7, MAGE - 1.3); b.position.lerpVectors(this.hand, to, k); b.position.y += Math.sin(Math.min(1, k * 1.02) * Math.PI) * 8;
    b.rotation.set(k < 1 ? k * 24 : 1.42, .5, k < 1 ? k * 3 : 0); if (at(MUTE + .3)) { play('spearin'); this.G.fx.burst(to.clone().setY(.1), { n: 16, color: EMBER, speed: 4, up: 4, gravity: 14, size: .25, life: .5 }); }
  }

  /** Struny: wystrzeliwują od grajków, napinają się, a po cięciu pękają i wracają tam, skąd przyszły. */
  pull(dt, t) {
    const a = V(), b = V(), d = V(); for (const s of this.strings) {
      const since = t - PLAY - DOWNBEATS[s.wave] - s.late; s.m.visible = since > -.12 && s.cut < 1 && t < CRASH; if (!s.m.visible) continue;
      if (s.cut) s.cut = Math.min(1, s.cut + dt * 2.6); const k = clamp((since + .12) / .14, 0, 1) * (1 - s.cut);
      a.copy(s.p.m.position); a.y += 3.2; s.to.getWorldPosition(b); d.copy(b).sub(a); const len = d.length(); d.divideScalar(len);
      const buzz = Math.exp(-Math.max(0, since) * 5) * .4 + s.cut * 2.5; a.y += Math.sin(t * 70 + s.late * 900) * buzz * .12;
      const w = s.cut ? .035 : .042; s.m.position.copy(a); s.m.scale.set(w, Math.max(.01, len * k), w); if (s.cut) d.applyAxisAngle(UP, Math.sin(t * 30 + s.late * 700) * s.cut * .25).setY(d.y - s.cut * .3).normalize(); s.m.quaternion.setFromUnitVectors(UP, d);
    }
  }

  crash() {
    const { fx, boss, player, world } = this.G, p = V(0, 1.6, 0); this.scale = .45; boss.hide(); this.hush(); this.flash(.14);
    fx.shake(1); play('impact'); play('boom'); play('crumble'); play('crack'); fx.light(p, 0xffa050, 600, 1.1); fx.ring(p, EMBER, 15, .8); fx.ring(p, BLOOD, 11, .6);
    fx.burst(p, { n: 260, color: EMBER, speed: 26, size: .45, life: 1.9, drag: 1, up: 9, gravity: 12 }); fx.burst(p, { n: 110, color: BONE, speed: 18, size: .4, life: 1.6, drag: 1, up: 9, gravity: 14 });
    for (let i = 0; i < 190; i++) this.bit(p.clone().add(V().randomDirection().multiplyScalar(3)), .14 + Math.random() ** 2 * .85, 19, [0xc08a2c, 0x8a5c1e, 0x2c2140, 0xd8cdb4, 0x8d1426][i % 5]);
    for (const q of boss.players) q.hit = 0; player.vel.set(0, 0, 7); world.setMood(.12); this.opera.drop = LAMP_FALL; this.opera.broken = true;
  }
  /** Po katastrofie orkiestra znowu milknie, tym razem na dobre; nadal ją widać. */
  hush() { const { boss } = this.G; for (const p of boss.players) p.m.visible = true; boss.awake = 0; boss.section = null; }

  roll(t, at) {
    const h = this.skull, q = t - HEAD, k = clamp(q / .5, 0, 1), to = V(.95, .07, MAGE - 2.2); h.visible = q > 0; if (q <= 0) return;
    h.position.lerpVectors(V(4.5, 3.4, 9), to, k); h.position.y += Math.abs(Math.sin(Math.min(1, k) * Math.PI * 1.5)) * 1.5 * (1 - k); h.rotation.set((1 - k) ** 1.4 * -9 + .02, 3.45, (1 - k) * 5 + .13); if (at(HEAD + .3) || at(HEAD + .48)) { play('thud'); this.G.fx.shake(.15); }
    let i = TICKS.findLastIndex((x) => q >= x); const a = i < 0 ? 0 : TICKS[i], b = TICKS[i + 1]; // wahadło dobija do boku dokładnie na tyknięcie, a po ostatnim opada na środek
    const side = i % 2 ? 1 : -1, amp = .5 * (1 - Math.max(0, i) * .12); this.heart.rotation.z = i < 0 ? Math.sin(q * 9) * .3 : b ? side * amp * Math.cos(clamp((q - a) / (b - a), 0, 1) * Math.PI) : side * amp * Math.cos((q - a) * 3.4) * Math.exp(-(q - a) * 4.5);
    const live = q < TICKS.at(-1) ? .55 + .45 * Math.exp(-(q - a) * 4) : Math.exp(-(q - TICKS.at(-1)) * 3.2); this.eye.color.setRGB(4.6 * live + .03, 1.4 * live + .01, .3 * live + .02); this.G.boss.beat = Math.round(this.G.boss.beat);
  }

  skip() {
    const { ult, boss } = this.G; this.place(); boss.pos.set(0, 0, 0); boss.air = 0; ult.demon.show(0); this.flash(0); this.scale = 1; this.rest(); boss.hide(); this.hush(); for (const s of this.strings) { s.cut = 1; s.m.visible = false; }
    Object.assign(this.opera, { drop: LAMP_FALL, broken: true, focus: this.G.player.pos, stare: 1, lull: .93 }); this.t = END - .001;
  }

  get part() { const t = this.t; return t < MUTE ? 'blow' : t < WAKE ? 'niemy' : t < PLAY ? 'budza' : t < HUSH ? 'graja' : t < HIT ? 'still' : t < LAST ? 'cios' : t < CRASH ? 'lina' : t < HEAD ? 'krach' : 'kurtyna'; }

  camera(cam) {
    const { boss, player, fx, time } = this.G, { look } = this, t = Math.max(this.t, MUTE), pos = cam.position, P = player.pos, B = boss.center; let fov = 50, roll = 0;
    if (t > CUT && t < HIT + .3) this.G.ult.demon.trail(this.step, t < HIT + .05);
    if (t < WAKE) { const k = (t - MUTE) / (WAKE - MUTE); pos.set(-4.2 + k * 1.2, 1.5 + k * .5, 8.4 - k * .9); look.set(.4, 3.9, -8); fov = 50; } // zza jego pleców: ręce w górze, chór ani drgnie
    else if (t < FORM) { const k = (t - WAKE) / (FORM - WAKE); pos.set(3.5 - k * 2.5, 4.3, -21.8); look.set(.6 - k * .6, 4.1, -37); fov = 34 - k * 5; } // chór podnosi głowy
    else if (t < PLAY) { const k = (t - FORM) / (PLAY - FORM), e = 1 - (1 - k) ** 2; player.glow.intensity = 1.5; pos.set(1.2 - e * .8, .7 + e * .5, MAGE - 7 + e * .9); look.set(0, 1.8 + e * .45, MAGE); fov = 46 - e * 3; }
    else if (t < HUSH) { const k = (t - PLAY) / (HUSH - PLAY), e = 1 - (1 - k) ** 2; player.glow.intensity = 1.4; pos.set(8.2 - e * 1.6, 1.1 + e * .5, MAGE + 2.6); look.set(0, 3 + boss.air * .32, MAGE - 5.6); fov = 60 - e * 4; roll = .05 - k * .08; } // z boku: on daje znaki, a w głębi struny wciągają tamtego
    else if (t < HIT) { const k = (t - HUSH) / (HIT - HUSH); player.glow.intensity = 1.4; pos.set(1.9 - k * .25, .85, MAGE + 4.6 - k * .6); look.set(.35, 4.3, 0); fov = 54 - k * 4; } // mag z kosą nad głową, w głębi on na strunach
    else if (t < LAST) { const k = (t - HIT) / (LAST - HIT); pos.set(15.5 - k * 1.2, 2.6, 7.5); look.set(0, 5.4, 4.6); fov = 64; roll = .04; }
    else if (t < CRASH) { const k = (t - LAST) / (CRASH - LAST), y = 33 - this.opera.drop; pos.set(4.6, .8, 7.4 + k * 1.5); look.set(0, Math.max(3.4, Math.min(11, 4 + y * .28)), 0); fov = 74; roll = -.06; } // z podłogi w górę: lecą na niego światła
    else if (t < HEAD) { const k = (t - CRASH) / (HEAD - CRASH); player.glow.intensity = 1.4; pos.set(-2.4, 1.5, MAGE + 5.2 + k * .6); look.set(.6, 3.2, 0); fov = 58; }
    else { const k = smoothstep(t, HEAD, BOW + .6); player.glow.intensity = 1.6; pos.set(.35 - k * .25, .55 + k * .35, MAGE - 4.3 + k * .3); look.set(.28 - k * .1, 1.35 + k * .1, MAGE); fov = 47; } // przy ziemi: metronom na pierwszym planie, za nim mag
    if (this.t < MUTE) fov = this.approach(pos, look, fov);
    const s = fx.trauma ** 2 * .3; look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.4) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
    const c = smoothstep(t, VEIL, END), half = Math.tan(fov * Math.PI / 360); // kurtyna jest przyklejona do kamery
    for (const m of this.veil) { m.visible = c > 0; if (!m.visible) continue; const { s: q } = m.userData, w = half * Math.max(1, cam.aspect) * 1.08; m.material.uniforms.uT.value = time; m.scale.set(w / 4.4 * 1.04, half * 2.3 / 4, 1); m.quaternion.copy(cam.quaternion); m.position.set(q * (w * .5 + (1 - c) * w * 1.15), 0, -1 - q * .004).applyMatrix4(cam.matrixWorld); }
  }
}
