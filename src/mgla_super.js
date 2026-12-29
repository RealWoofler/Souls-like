import * as THREE from 'three';
import { play } from './audio.js?v=87786119';
import { Ultimate } from './ultimate.js?v=87786119';
import { perFrame } from './iskry.js?v=87786119';
import { wstep, kadr, poWstepie, WYBUCH } from './wstep.js?v=87786119';

/**
 * Siedem Kaźni przeciw Bezcielesnemu: Zaćmienie. Mag porywa go wysoko przed tarczę księżyca i świat robi się teatrem cieni: obaj są czarni, a kolor ma tylko fioletowy ogień.
 * Każde cięcie zostawia w powietrzu ognisty łuk i zasłania kawałek księżyca. Siódmy cios spada pionowo w chwili pełnego zaćmienia. Księżyc jest tylko zasłonięty: po ciosie wraca cały.
 * Rytm, ocena kliknięć i obrażenia są takie same jak w innych wersjach.
 */
const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, ease = (k) => 1 - (1 - clamp(k, 0, 1)) ** 3, od = (t, a, b) => smooth((t - a) / (b - a));
const CUTS = 6, MAX_MISS = 3, CUT_DMG = 70, WEAK_DMG = 35, LAST_DMG = 230, WEAK_LAST = 120, SWING_DMG = 6, BREAK_DMG = 12;
const Y = 60, C = V(0, Y + 4.6, 2.5), R = 6.9;                           // wysokość walki, środek i promień koła, po którym lata mag
const START = 2.5, HAK = 1.64, KROK = TAU / 6, OBLOT = KROK - HAK;          // pod jakim kątem zaczyna; gdzie wylatuje (cięcie zakręca hakiem, więc sześć układa się w wir); o ile obraca się każde następne; ile przelatuje między cięciami
const CIOS = .16, OBRAZ = .95, SPADA = 1.25, UDERZA = .17, SLAM = 1.35; // siódmy cios: samo cięcie, ile stoi obraz, kiedy boss leci w dół; upadek na plac
const FIOLET = [1.3, .75, 3.2], ZIMNY = [1.1, 1.25, 1.5];
const UJECIA = [[0, .2, 19.5, 0], [-3, .8, 18.5, .05], [3, -1.2, 19, -.05], [-2.2, 1.9, 18.5, -.04], [2.6, 1.6, 19, .05], [-1.2, .9, 19.5, .03], [0, .6, 23.5, 0]]; // kamera przy kolejnych cięciach: [x, y, z, przechył]
const WSTEP = 1.25; // ile trwa początek
/** Początek zza pleców maga, na tle księżyca (klucze jak w wstep.js): drzewce wbija się w posadzkę, kamera jedzie po kręgosłupie do kołnierza, a ogień z karku wybucha i zasłania tarczę. */
const KADR = [[0, -1.30, 1.55, .18, .3, .25, .80, 54], [.16, -1.20, 1.40, .18, .35, .30, .66, 52], [.38, -1.40, .95, .75, 0, .05, 1.45, 48], [.54, -1.30, .42, 1.25, 0, 0, 1.86, 46], [.60, -1.35, .38, 1.18, 0, 0, 1.95, 47], [.72, -2.90, .20, .50, 0, 0, 2.30, 66], [.84, -2.70, .08, .62, 0, 0, 2.50, 66], [1, -2.15, 0, .80, 0, 0, 2.95, 70]]; // kończy przed skrzydłami: resztę kadru zalewa ogień (swiat)
const SZUM = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }';
const mat = (fragmentShader, uniforms, vertexShader = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader: `varying vec2 vU; ${SZUM} ${fragmentShader}`, ...o });

/** Pociągnięcie „Gęstego płomienia” po łuku A, M, B: jedna krawędź ostra i biała, z drugiej żar odrywa się włosami. */
class Kreska {
  constructor(scene) {
    const n = 90, p = [], uv = [], ix = []; for (let i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); uv.push(i / n, -1, i / n, 1); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const v = (value) => ({ value }), u = this.u = { uA: v(V()), uM: v(V()), uB: v(V()), uW: v(1), uG: v(0), uE: v(0), uJ: v(1), uS: v(Math.random() * 40), uT: v(0) };
    this.m = new THREE.Mesh(g, mat(`uniform float uG, uE, uJ, uS, uT; void main(){ float k = vU.x, y = vU.y; if (k > uG) discard; float wlos = n2(vec2(k * 3.2 + uS - uT * .5, y * 13. + uS)) * .55 + n2(vec2(k * 8. + uS - uT * 1.1, y * 34.)) * .45; float prof = pow(sin(3.1416 * clamp(k * .97 + .015, 0., 1.)), .55) * smoothstep(0., .10, uG - k + .012) * (1. - uE * (.45 + .55 * wlos)); if (prof < .02) discard;
      float ostra = y + .62 * prof, rwana = (.10 + prof * (.25 + .75 * wlos)) - y - .25, px = fwidth(y), a = smoothstep(0., px * 1.5, ostra) * smoothstep(0., .10, rwana); if (a < .01) discard; float r = smoothstep(.22 * prof, 0., abs(ostra - .14 * prof));
      vec3 c = mix(vec3(.045, .008, .15), vec3(.30, .055, .98), smoothstep(0., .75, rwana)); c = mix(c, vec3(.62, .26, 1.7), smoothstep(.62 * prof, .05, ostra) * .8); c = mix(c, vec3(2.3, 2., 2.9), r * uJ); gl_FragColor = vec4(c, a * (1. - uE * uE)); }`, u,
      'uniform vec3 uA, uM, uB; uniform float uW; varying vec2 vU; vec3 at(float k){ return uA * (1. - k) * (1. - k) + uM * 2. * k * (1. - k) + uB * k * k; } void main(){ float k = position.x; vec3 p = at(k), d = at(k + .01) - at(k - .01), s = normalize(cross(d, p - cameraPosition)); vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.y * uW, 1.); }'));
    this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m); this.t = -1;
  }
  /** Pędzi przez czas D; stoi: ile potem zostaje w powietrzu. */
  start(A, M, B, w, D, stoi = 1e9) { const u = this.u; u.uA.value.copy(A); u.uM.value.copy(M); u.uB.value.copy(B); u.uW.value = this.w = w; u.uG.value = u.uE.value = 0; u.uJ.value = 1; u.uS.value = Math.random() * 40; Object.assign(this, { t: 0, D, stoi, gas: -1 }); this.m.visible = true; }
  zgas(d = .3) { if (this.t >= 0 && this.gas < 0) { this.gas = 0; this.gD = d; } }
  koniec() { this.t = -1; this.m.visible = false; }
  update(dt) {
    if (this.t < 0) return; this.t += dt; const u = this.u, po = this.t - this.D; u.uT.value += dt; u.uG.value = 1.06 * clamp(this.t / this.D, 0, 1) ** .8; if (po > 0) { u.uJ.value = lerp(1, .55, od(po, .05, .4)); u.uW.value = this.w * lerp(1, .5, od(po, 0, .35)); }
    if (po > this.stoi) this.zgas(); if (this.gas >= 0) { this.gas += dt; u.uE.value = clamp(this.gas / this.gD, 0, 1); if (this.gas >= this.gD) this.koniec(); }
  }
}

export class Zacmienie extends Ultimate {
  constructor(G, parts) {
    super(G, parts);
    const { scene } = G; this.kreski = Array.from({ length: 16 }, () => new Kreska(scene)); this.czarne = []; this.K = this.Kto = 0;
    // zaćmienie: czarny krążek wsuwa się na tarczę, a gdy zasłoni całą, dookoła wybucha fioletowa korona
    this.zu = { uK: { value: 0 }, uT: { value: 0 }, uB: { value: 0 } };
    this.krag = new THREE.Mesh(new THREE.PlaneGeometry(720, 720), mat(`uniform float uK, uT, uB; void main(){ vec2 p = (vU - .5) * 7.2; float l = length(p), a = atan(p.x, p.y); vec2 q = p - vec2(1. - uK, .5 * (1. - uK)) * 2.2; float lq = length(q) + .012 * (n2(vec2(atan(q.y, q.x) * 9., uT * 2.)) - .5) * (1. - uK); float pelne = smoothstep(.93, 1., uK), dysk = smoothstep(1.03, .995, lq) * smoothstep(1.03, 1.005, l), brz = smoothstep(.10, 0., abs(lq - 1.01)) * smoothstep(1., .985, l) * (1. - pelne) * smoothstep(.19, .24, uK);
      float pr = pow(n2(vec2(a * 5. + 20., l * 1.1 - uT * .9)), 2.) * .9 + pow(n2(vec2(a * 17. + 60., l * 2. - uT * 1.7)), 3.) * .8 + pow(n2(vec2(a * 2.2 + 7., uT * .3)), 4.) * 1.6; float o = max(0., l - 1.), zas = mix(3.4, 1.5, uB); float kor = (exp(-o * zas) * (.16 + pr) + exp(-o * 15.) * 1.3) * step(1., l) * pelne * (1. + uB * 1.2) * smoothstep(3.6, 2.6, l);
      vec3 c = mix(vec3(.30, .07, .95), vec3(1.7, 1.35, 2.5), exp(-o * 12.)) * kor; vec3 cz = mix(vec3(-.012), vec3(-.016, -.012, -.022) - vec3(.09, .05, .15) * exp(-(1. - min(l, 1.)) * 5.), pelne); float al = max(dysk, clamp(kor * 1.05, 0., 1.)); gl_FragColor = vec4(mix(c, cz, dysk) + vec3(.55, .16, 1.6) * brz, max(al, brz)); }`, this.zu));
    this.krag.frustumCulled = false; this.krag.renderOrder = -1; this.krag.visible = false; scene.add(this.krag);
    // ogień z karku maga na tle jasnej tarczy: kryje, zamiast świecić, bo światło zniknęłoby w bieli
    this.ou = { uT: { value: 0 }, uX: { value: 0 }, uP: { value: 0 } };
    this.ogien = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.8, 1, 12).translate(0, .82, 0), mat(`uniform float uT, uP; void main(){ vec2 p = vec2((vU.x - .5) * 2., vU.y); float f = n2(vec2(p.x * 2.5 + 3., p.y * 3.6 - uT * 5.)) - .5, g = n2(vec2(p.x * 7. + 9., p.y * 8. - uT * 9.)) - .5, x = p.x + f * .9 * p.y + g * .3 * p.y, w = .60 * pow(max(0., p.y + .02), .35) * pow(max(0., 1. - p.y), .75) * 1.25, d = w - abs(x); if (d < 0.) discard; vec3 c = mix(vec3(.08, .015, .28), vec3(.42, .11, 1.25), smoothstep(.02, .15, d)); c = mix(c, vec3(1.7, 1.3, 2.7), smoothstep(.20, .44, d + g * .25) * (1. - p.y) * (.6 + uP)); gl_FragColor = vec4(c, smoothstep(0., .03, d)); }`, this.ou,
      'uniform float uX; varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.x += uX * p.y * p.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }'));
    this.ogien.frustumCulled = false; this.ogien.renderOrder = 9; this.ogien.visible = false; scene.add(this.ogien);
    // błysk na cały ekran: jedna, dwie klatki
    this.bu = { uC: { value: new THREE.Color(1, 1, 1) }, uA: { value: 0 } }; this.blysk = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat('uniform vec3 uC; uniform float uA; void main(){ gl_FragColor = vec4(uC, uA); }', this.bu, 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', { depthTest: false })); this.blysk.frustumCulled = false; this.blysk.renderOrder = 30; this.blysk.visible = false; scene.add(this.blysk);
  }

  // ---------- rzeczy wspólne
  kreska(...a) { const k = this.kreski.find((q) => q.t < 0) ?? this.kreski.reduce((x, y) => (x.t > y.t ? x : y)); k.start(...a); return k; }
  blysnij(k, c = [1.5, 1.35, 2]) { this.bl = k; this.bu.uC.value.setRGB(...c); }
  /** Klatka uderzenia: na mgnienie czerń i biel zamieniają się miejscami. */
  odwroc(s) { this.flashT = s; $('impact').className = ''; $('impact').hidden = false; }
  /** Teatr cieni: mag czarny, niebo bez posągów, gilotyn i miasta, zostaje tarcza nad morzem mgły. */
  teatr(on) {
    const { player, boss } = this.G; if (on === !!this.wTeatrze) return; this.wTeatrze = on; boss.plac?.teatr(on); boss.obraz?.teatr(0, on || this.mode ? 1 : 0); const kula = boss.plac?.kula; if (kula) { kula.snap(); if (on) { kula.leci(.15, 4, -8, 0); Object.assign(kula.s, { b: .15, x: -8 }); kula.ustaw(); } } this.ogien.visible = on;
    if (!on) { for (const [o, m, w] of this.czarne) { o.material = m; o.visible = w; } this.czarne = []; return; }
    const tusz = this.tusz ??= new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0, 0, 0), side: THREE.DoubleSide, fog: false, toneMapped: false }); // ujemna czerń: odejmuje poświatę tarczy
    for (const w of this.demon.wings) w.hinge.traverse((o) => { if (!o.isMesh) return; w.tusz ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...w.u, uCz: this.uCz ??= { value: this.tusz.color } }, vertexShader: this.skora(w), fragmentShader: 'uniform vec3 uCz; void main(){ gl_FragColor = vec4(uCz, 1.); }' }); this.czarne.push([o, o.material, o.visible]); o.material = w.tusz; }); const juz = new Set(this.czarne.map((q) => q[0]));
    player.mesh.traverse((o) => { if (!o.isMesh || juz.has(o)) return; const m = o.material; if (Array.isArray(m)) return; if (m.transparent || m.blending === THREE.AdditiveBlending) { this.czarne.push([o, m, o.visible]); o.visible = false; return; } if (m.isShaderMaterial) return; this.czarne.push([o, m, o.visible]); o.material = tusz; });
  }

  /** Ruch skrzydła liczy karta graficzna: czarna wersja bierze go z błony, razem z kośćmi i piórami. */
  skora(w) { let v; w.hinge.traverse((o) => { if (o.material?.isShaderMaterial) v ??= o.material.vertexShader; }); return v; }

  // ---------- tor lotu: koło przed tarczą, widziane z boku jak na scenie
  kat(j) { return START + KROK * j; }
  punkt(a, z = C.z, r = R) { return V(C.x + Math.cos(a) * r * 1.18, C.y + Math.sin(a) * r * .92, z); }
  /** Skąd mag tnie cięcie j, przez jaki łuk i dokąd wylatuje. */
  tor(j) { const a = this.kat(j), c = Math.cos(a), q = Math.sin(a); return { A: this.punkt(a), B: this.punkt(a + HAK), M: V(C.x + (-.46 * c + .5 * q) * R * 1.12, C.y + (-.46 * q - .5 * c) * R, C.z - 1) }; } // przez środek ciała i hakiem w górę
  luk(T, k) { return T.A.clone().multiplyScalar((1 - k) ** 2).addScaledVector(T.M, 2 * k * (1 - k)).addScaledVector(T.B, k * k); }

  tryStart() {
    const { boss, player, orbs } = this.G;
    if (this.active || this.charge < 100 || boss.hp <= 0 || player.hp <= 0) return;
    if (boss.invuln) { this.G.hud.attack(`${boss.name} jest teraz odporny`, 1); return; }
    this.charge = 0; this.settle(); this.direct = boss.stunned; if (!this.direct) { boss.clearAttacks(); boss.script = null; } orbs.clear();
    // obaj stają na wprost księżyca
    boss.pos.set(0, 0, 0); boss.angle = 0; boss.plant?.(); boss.plac.kula.snap(); this.home = V(0, 0, 12); player.pos.copy(this.home); player.vel.set(0, 0, 0); player.grounded = true; this.G.yaw = 0; this.G.pitch = 0;
    this.fwd = V(0, 0, -1); this.right = V(1, 0, 0); this.prev = player.pos.clone(); this.az = this.camA = 0; this.spin = 1; this.claw = 1;
    this.dmg = this.miss = this.golds = this.n = 0; this.swing = this.power = 0; this.K = this.Kto = .1; this.bl = 0; this.pchn = V(); this.pv = V(); this.blisko = 0; this.uj = [...UJECIA[0]];
    this.claws = this.direct ? [] : [1, 2, 3, 4, 5].sort(() => Math.random() - .5).slice(0, 2);
    $('combo-stars').innerHTML = '<i></i>'.repeat(CUTS + 1); $('hud').classList.add('cine'); $('cine').hidden = false; this.go('cut');
  }

  go(mode) {
    this.mode = mode; this.t = 0; this.red = false; this.wstep = mode === 'cut' ? WSTEP : 0; const { fx, player, boss } = this.G, title = $('cine-title');
    $('combo').hidden = mode !== 'combo' && mode !== 'last'; title.textContent = { cut: 'Siedem Kaźni', broken: `${boss.name} się wyrwał!` }[mode] || ''; title.className = mode; this.from = player.pos.clone(); this.bossFrom = boss.hover;
    if (mode === 'cut') wstep(this); else poWstepie(this);
    if (mode === 'launch') { boss.obraz?.teatr(0, 1); play('dash'); player.grounded = false; this.hit = false; }
    if (mode === 'combo') { this.period = .95; this.beatStart(); }
    if (mode === 'last') { this.period = 1.25; this.beatStart(); play('charge'); this.Kto = .90; }
    if (mode === 'fall') { this.trafil = false; play('plunge'); }
    if (mode === 'slam') { this.teatr(false); this.spadl = false; this.lift(5.2 + 34); player.pos.set(1.5, 36, 3); this.pchn.set(0, 0, 0); for (const k of this.kreski) k.koniec(); }
    if (mode === 'broken') this.breakOut();
  }

  beatStart() {
    this.beat = 0; this.used = false; this.dashT = 0; this.pending = null; this.red = this.mode === 'combo' && this.claws.includes(this.n); if (this.mode === 'combo') this.claw = this.punkt(this.kat(this.n)).x > 0 ? 1 : -1;
    $('combo-key').textContent = this.red ? 'PPM' : 'LPM'; $('combo-hint').textContent = this.red ? 'Odbij szpony: prawy przycisk' : this.mode === 'last' ? 'Pełne zaćmienie: spadnij!' : 'Tnij, gdy pierścień jest złoty';
  }

  lift(y) { const b = this.G.boss; b.hover = b.hoverTo = y; }
  /** Wysokość ciała nad placem przeliczona na hover, z którego bezcielesny.js liczy swoją. */
  wisi(y) { this.lift(5.2 + y / 1.07); }

  update(dt) {
    const { fx, player, boss, input } = this.G, t = this.t += dt, pos = player.pos; player.castT = .3; player.iframes = 1; if (this.flashT > 0 && (this.flashT -= dt) <= 0) $('impact').hidden = true;
    const grown = { cut: clamp((t / WSTEP - WYBUCH) / .2, 0, 1), launch: 1, combo: 1, last: 1, fall: 1, slam: Math.max(0, 1 - t / .5), broken: Math.max(0, 1 - t / .4) }[this.mode]; this.demon.fly(dt, grown, this.skrzydla(t)); this.swing *= Math.exp(-5 * dt); this.blisko *= Math.exp(-6 * dt); this.bl = Math.max(0, this.bl - Math.max(dt * 14, .13)); // gaśnie w kilka klatek także wtedy, gdy uderzenie zatrzymuje czas
    // szarpnięte ciało odlatuje w stronę cięcia i wraca jak na sprężynie
    this.pv.addScaledVector(this.pchn, -90 * dt).multiplyScalar(Math.exp(-9 * dt)); this.pchn.addScaledVector(this.pv, dt); const wGorze = ['combo', 'last'].includes(this.mode); boss.tilt.x *= Math.exp(-3 * dt); boss.tilt.z *= Math.exp(-3 * dt);
    if (wGorze) { boss.pos.set(this.pchn.x, 0, 0); this.wisi(Y + this.pchn.y + Math.sin(t * 1.9) * .3); }

    if (this.mode === 'cut') { // ogień z karku rośnie i spływa do kostura
      player.pose = null; wstep(this, dt); if (t > WSTEP * .88) this.blysnij(.95 * od(t, WSTEP * .88, WSTEP), [.42, .14, 1.35]); if (t > WSTEP) this.go('launch');
    } else if (this.mode === 'launch') this.launch(t, dt);
    else if (wGorze) this.combo(dt, input);
    else if (this.mode === 'fall') this.fall(t, dt);
    else if (this.mode === 'slam') this.uderza(t, dt);
    else if (this.mode === 'broken') {
      const k = clamp(t / .75, 0, 1); pos.lerpVectors(this.from, this.home, k).setY(this.from.y * (1 - k * k)); player.pose = k < 1 ? { x: 1.1, z: k * 5, arm: 1.6 } : null; player.grounded = k >= 1; this.wisi(lerp(Y, 0, ease(t / 1.0))); if (t > 1.35) { this.end(); return; }
    }
    player.center.copy(pos); player.center.y += 1; if (!player.grounded && dt) player.vel.copy(pos).sub(this.prev).multiplyScalar(.6 / dt).clampLength(3, 14); this.prev.copy(pos);
    if (this.mode === 'combo' || this.mode === 'last') this.moveHands(); else for (const h of boss.hands) h.over = null;
    for (const k of this.kreski) k.update(dt); this.swiat(dt); this.drawLines();
  }

  /** Zaćmienie, ogień z karku i błysk. */
  swiat(dt) {
    const { boss, player, camera, time } = this.G, { plac } = boss, u = this.zu; this.K += (this.Kto - this.K) * (1 - Math.exp(-(this.mode === 'fall' || this.mode === 'slam' ? 11 : 4) * dt)); u.uK.value = this.K; u.uT.value = time; u.uB.value = this.kor = (this.kor ?? 0) * Math.exp(-1.6 * dt); plac.mgly.daj(clamp((this.K - .15) / .8, 0, 1), clamp((this.K - .93) / .07, 0, 1) * (.35 + .65 * this.kor)); this.krag.visible = this.K > .12; this.krag.position.copy(plac.kula.position).add(V(0, 0, 8));
    if (this.wTeatrze) { // ile poświaty trzeba odjąć od czerni: dużo na tle odkrytej tarczy, nic poza nią i przy pełnym zaćmieniu
      const jasno = clamp(1.08 - this.K * 1.05, 0, 1), m = Math.hypot(player.pos.x, player.pos.y + 1 - C.y) / 9; boss.obraz.teatr(.8 * jasno, 1); const c = -.05 * jasno * clamp(1.5 - m, 0, 1); this.tusz.color.setRGB(c, c * 1.05, c * 1.08); }
    plac.moc = lerp(.86, .62, clamp((this.K - .19) / .8, 0, 1)); if (this.ogien.visible) { const h = player.head.getWorldPosition(this.hp ??= V()), v = player.vel; this.ogien.position.copy(h).add(V(0, -.12, 0)); this.ogien.scale.setScalar(this.mode === 'last' || this.mode === 'fall' ? 2.1 : 1.7); this.ogien.quaternion.copy(camera.quaternion); this.ou.uT.value = time; const r = V(1, 0, 0).applyQuaternion(camera.quaternion); this.ou.uX.value += (clamp(-v.dot(r) * .04, -.38, .38) - this.ou.uX.value) * (1 - Math.exp(-12 * dt)); this.ou.uP.value = this.mode === 'last' ? od(this.beat, 0, .9) * .5 : 0; }
    this.bu.uA.value = Math.min(1, this.bl * this.bl); this.blysk.visible = this.bl > .03;
  }

  skrzydla(t) {
    const zlozone = { open: .10, back: .8, amp: 0, lift: .1 }, hamuje = { open: 1.15, back: -.4, amp: 0, lift: .3 };
    if (this.mode === 'cut') return { open: .9, back: -.1, amp: 0, lift: .5 }; if (this.mode === 'launch') return t < .6 ? zlozone : hamuje; if (this.mode === 'fall') return t < CIOS ? zlozone : { open: 1.2, back: -.2, amp: .05, rate: 1, lift: .15 }; if (this.mode === 'slam') return hamuje; if (this.mode === 'broken') return { open: .6, amp: .9, rate: 3.2, lift: .5 };
    if (this.mode === 'last') return this.beat < .6 ? { amp: 1.3, rate: 2.2, lift: .2 } : { open: 1.25, back: -.1, amp: 0, lift: .75 }; if (this.used) return this.dashT < CIOS * .8 ? zlozone : hamuje; return this.beat < .5 ? { amp: .6, rate: 1.9, lift: .15 } : { open: 1.1, back: .3, amp: .1, rate: 1.2, lift: .6 };
  }

  /** Podcięcie z ziemi: mag wpada pod bossa i jednym pionowym cięciem wynosi go przed księżyc. */
  launch(t, dt) {
    const { player, boss, fx } = this.G, D = V(1.2, 0, 3.6);
    if (t < .16) { player.pos.lerpVectors(this.from, D, (t / .16) ** 1.6); player.pose = { x: -.95, z: .2, y: 0, arm: -.5, twist: -.7 }; return; }
    if (!this.hit) { this.hit = true; this.odwroc(.05); this.G.hitstop(.11); fx.shake(.9); play('carve'); play('mgciec'); boss.flash = 1; boss.recoil = 1; this.kreska(V(3.4, .4, 4.5), V(6.4, 8, 3), V(-1.5, 17, 2), 1.7, .13, .16); fx.burst(boss.center, { n: 70, color: FIOLET, speed: 15, up: 12, life: .8 }); fx.ring(boss.pos, FIOLET, 13, .5); fx.light(boss.center, 0x8a50ff, 500, .45); boss.debris?.(V(0, 0, 1), 1.4); }
    const k = clamp((t - .16) / .72, 0, 1), e = k * k * (1.6 - .6 * k); this.wisi(Y * e); boss.tilt.x = -.5 * (1 - k); player.pos.lerpVectors(D, V(2.2, Y - 3, 4), e); player.pose = { x: .1, z: 0, y: k * TAU, arm: 2.9 }; fx.burst(player.center, { n: perFrame(5, dt), color: FIOLET, speed: 2, size: .5, life: .35, spread: .6 });
    if (k >= 1) { this.demon.molt(6); this.blysnij(1); this.teatr(true); this.G.yaw = Math.PI / 2; player.pos.copy(this.punkt(START - OBLOT)); this.prev.copy(player.pos); boss.plant?.(); boss.was?.copy(boss.pos); this.go('combo'); }
  }

  combo(dt, input) {
    const { fx, player, boss } = this.G, last = this.mode === 'last', pos = player.pos;
    if (this.used) { // przelot: ciało wyciągnięte za ostrzem, po drugiej stronie hamuje i zostaje w wykończeniu cięcia
      this.dashT += dt; const T = this.T, k = clamp(this.dashT / CIOS, 0, 1), e = k * k * (3 - 2 * k), po = od(this.dashT, CIOS, .30); pos.copy(this.luk(T, e)); pos.y -= 1; if (po) pos.addScaledVector(this.wylot, 1.1 * ease(po)); const d = T.B.x - T.A.x; this.faceTo(V(d, 0, -.001));
      player.pose = { x: lerp(-1.35, -.15, po), z: lerp(-.5, .35, po) * Math.sign(d || 1), y: this.obrot * smooth(k) * TAU, arm: lerp(1.9, -.75, od(k, .25, .85)), twist: lerp(-.8, .95, od(k, .2, .8)) }; fx.burst(player.center, { n: perFrame(6, dt), color: FIOLET, speed: 1.5, size: .34, life: .35, spread: .5 });
      if (this.pending !== null && k >= .42) { this.trafia(this.pending); this.pending = null; }
      if (this.dashT >= .31) { this.n++; if (this.miss >= MAX_MISS) return this.go('broken'); this.period = Math.max(.66, this.period * .93); if (this.n === CUTS) this.go('last'); else { this.from.copy(pos); this.beatStart(); } }
    } else {
      this.beat += dt / this.period;
      if (last) { // wznosi się spiralą nad tarczę, a łuki wracają do niego
        const s = od(this.beat, 0, .62), wys = V(0, Y + 12.2, 3); pos.lerpVectors(this.from, wys, s); pos.x += Math.sin(s * Math.PI) * 5 * Math.sign(this.from.x || 1); if (this.beat > .62) pos.y += .9 * od(this.beat, .62, .95); this.G.yaw = 0; player.pose = { x: .25 - .35 * od(this.beat, .65, .95), z: 0, y: s * TAU, arm: lerp(1.2, 3.0, s), twist: -.5 * od(this.beat, .6, .95) }; fx.burst(player.staffTip(), { n: perFrame(3, dt), color: FIOLET, speed: 3, size: .4, life: .35 });
        if (this.beat > .5) for (const k of this.kreski) k.zgas(.45);
      } else { // oblatuje kawałek koła, zawisa i bierze zamach: im bliżej złotego, tym dalej się odchyla
        const T = this.tor(this.n), s = 1 - (1 - clamp(this.beat / .72, 0, 1)) ** 2, a = this.kat(this.n), P = this.punkt(a - OBLOT * (1 - s), C.z + 1.5 * Math.sin(Math.PI * s), R + .7 * Math.sin(Math.PI * s)), zam = od(this.beat, .5, .95), z0 = this.punkt(a - OBLOT); if (this.n) P.add(V().copy(this.from).add(V(0, 1, 0)).sub(z0).multiplyScalar(1 - s)); P.addScaledVector(V(Math.cos(a), Math.sin(a), 0), .9 * zam); pos.copy(P); pos.y += this.demon.bob * .28 - 1; const d = T.B.x - T.A.x; this.faceTo(V(d, 0, -.001));
        player.pose = { x: lerp(-.45, .28, s), z: .6 * (1 - s) * Math.sign(d || 1), y: 0, arm: lerp(.5, 2.7, zam), twist: -.95 * zam }; fx.burst(player.center, { n: perFrame(1.5, dt), color: FIOLET, speed: .8, size: .3, life: .5, spread: .5 });
      }
      const q = this.judge(input); if (q !== null) { if (last) { this.power = q; this.mark(6, q); if (q) this.Kto = 1; this.go('fall'); return; } this.cut(q); }
    }
    const ring = $('combo-ring'), gold = !this.used && this.beat >= .7; ring.style.transform = `scale(${this.used ? 1 : 3 - 2 * Math.min(1, this.beat / .85)})`; ring.className = this.used ? 'used' : gold ? 'gold' : this.red ? 'red' : ''; $('combo').classList.toggle('red', this.red);
  }

  /** Klik: mag rusza; samo trafienie liczy się chwilę później, gdy ostrze przechodzi przez ciało. */
  cut(q) {
    const { fx, player, hud } = this.G, T = this.T = this.tor(this.n); T.A = player.pos.clone().add(V(0, 1, 0)); this.wylot = V().copy(T.B).sub(T.M).normalize(); this.obrot = T.B.x > T.A.x ? 1 : -1; this.used = true; this.mark(this.n, q); $('combo-ring').animate([{ filter: 'brightness(3)' }, { filter: 'none' }], 180);
    if (!q) { this.miss++; play('deny'); this.obrot = 0; if (this.red) { player.hp = Math.max(1, player.hp - SWING_DMG); hud.hurt(); play('hurt'); play('mglap'); fx.shake(.6); this.blysnij(.45, [1.4, 1.5, 1.6]); fx.burst(player.center, { n: 40, color: ZIMNY, speed: 12 }); } return; }
    if (q === 2) this.golds++; this.dmg += q === 2 ? CUT_DMG : WEAK_DMG; this.pending = q; play('whoosh');
    this.kreska(T.A, T.M, T.B, q === 2 ? 1.2 : .75, CIOS * .9); if (q === 2) { const o = V(-this.wylot.y, this.wylot.x, 0).multiplyScalar(1.2); this.kreska(T.A.clone().add(o), T.M.clone().add(o), T.B.clone().add(o), .55, CIOS, .16); } // idealne cięcie ma drugi, cienki brzeg, który zaraz gaśnie
  }

  trafia(q) {
    const { fx, boss } = this.G, T = this.T, d = this.luk(T, .6).sub(this.luk(T, .4)).normalize(), at = V(this.pchn.x, Y + 4.4, 1.5), z = q === 2; play('mgciec', null, { vol: z ? 1 : .7 }); play('star', this.n);
    if (this.red) { play('parry'); boss.debris && fx.burst(at, { n: 30, color: ZIMNY, speed: 18, size: .4, life: .4 }); }
    this.Kto = Math.min(.86, Math.max(this.Kto, .19) + (z ? .115 : .075)); boss.flash = z ? 1 : .6; boss.recoil = Math.min(1, boss.recoil + .7); boss.tilt.z = -Math.sign(d.x || 1) * (z ? .75 : .4); boss.tilt.x = d.y > 0 ? -.45 : .35; this.pv.addScaledVector(V(d.x, d.y, 0), z ? 26 : 14); this.swing = Math.sign(d.x || 1) * (z ? 1 : .5); this.blisko = z ? 1 : .5;
    // z rany tryska czerń w stronę cięcia, a po niej ogień
    for (let i = 0; i < (z ? 26 : 12); i++) { const v = d.clone().multiplyScalar(2 + Math.random() * 5); fx.burst(at.clone().add(v), { n: 1, color: i % 3 ? FIOLET : [.01, .01, .015], speed: 9, up: d.y * 8, size: .5, life: .55, gravity: 14 }); } fx.shake(z ? .45 : .22); if (z) { this.G.hitstop(.07); this.odwroc(.034); }
  }

  /** Siódmy cios: spada przez całą tarczę. W tej samej chwili zaćmienie staje się pełne i obraz zamiera. */
  fall(t, dt) {
    const { player, boss, fx } = this.G, k = clamp(t / CIOS, 0, 1), dobrze = this.power > 0; player.pos.lerpVectors(this.from, V(0, Y - 4.6, 5), k * k * (2 - k)); const po = od(t, CIOS, CIOS + .16);
    player.pose = { x: lerp(-1.2, .55, po), z: 0, y: 0, arm: lerp(2.9, -.55, od(k, .2, .9)), twist: lerp(-.6, .7, k) }; this.G.yaw = 0; if (po) player.pos.y -= .8 * od(t, CIOS, OBRAZ);
    if (!this.trafil && k >= .55) {
      this.trafil = true; if (dobrze) { const w = this.power === 2 ? 1.9 : 1.3; this.kreska(V(.1, Y + 23, 4), V(.9, Y + 6, 4), V(-.2, Y - 12, 4), w, .07, OBRAZ - .35); play('mgpelz'); play('sever'); this.blysnij(this.power === 2 ? 1 : .7); this.odwroc(.05); this.kor = this.power === 2 ? 1 : .5; fx.shake(1); this.G.hitstop(.16); boss.flash = 1; boss.recoil = 1; for (let i = 0; i < 44; i++) fx.burst(V((Math.random() - .5) * 2, Y - 6 + Math.random() * 20, 3), { n: 1, color: i % 3 ? FIOLET : [.01, .01, .015], speed: 13, size: .55, life: .8, gravity: 9 }); } else play('deny');
    }
    this.wisi(Y + (t > OBRAZ ? -70 * (t - OBRAZ) ** 2 * 3 : -.6 * od(t, CIOS, OBRAZ))); boss.pos.set(0, 0, 0); boss.tilt.x = -.35 * od(t, .08, .3); if (dobrze && t > .3 && t < OBRAZ) this.kor = Math.max(this.kor, .35); if (t > SPADA) this.go('slam');
  }

  /** Na placu: boss uderza w posadzkę pod zgaszonym księżycem, a światło wraca dopiero z tym uderzeniem. */
  uderza(t, dt) {
    const { player, boss, fx } = this.G, pos = player.pos;
    if (t < UDERZA) { this.wisi(36 * (1 - (t / UDERZA) ** 1.5)); pos.set(1.5, 38 - 20 * t / UDERZA, 3.5); player.pose = { x: -.5, z: 0, y: 0, arm: -.4 }; return; }
    if (!this.spadl) {
      this.spadl = true; this.lift(5.2); this.od0 = pos.clone(); const w = this.power === 2; this.blysnij(w ? .8 : .5); this.odwroc(.05); fx.shake(1); play('impact'); play('mgogl'); this.G.hitstop(.13); this.Kto = .05; const o = V(0, .16, 0); fx.ring(o, FIOLET, 26, .55); fx.burst(V(0, 1, 0), { n: 150, color: FIOLET, speed: 26, up: 7, size: .5, life: .9, gravity: 10 }); boss.debris?.(V(), 2); fx.light(V(0, 4, 2), 0x8a50ff, 520, .6); const c = boss.stain?.(V(), { r: 7, dur: 1.6 }); if (c) { c.k = 1; boss.fade(c, .9); }
      if (this.power) for (let i = 0; i < 7; i++) { const a = .3 + i / 7 * TAU, d = V(Math.sin(a), 0, Math.cos(a)), s = V(d.z, 0, -d.x); this.kreska(d.clone().multiplyScalar(2).setY(.5), d.clone().multiplyScalar(9).addScaledVector(s, 2.2).setY(.6), d.clone().multiplyScalar(w ? 19 : 13).setY(.5), w ? .95 : .6, .13, .16); } // siedem cięć rozchodzi się po placu i zaraz gaśnie
      this.deal(this.dmg + (w ? LAST_DMG : this.power ? WEAK_LAST : 0), this.miss < 2 && this.power > 0); this.lift(5.2);
    }
    const k = clamp((t - UDERZA) / .62, 0, 1); pos.lerpVectors(this.od0, this.home, ease(k)).setY(this.od0.y * (1 - k) ** 2 + Math.sin(k * Math.PI) * 1.5); this.G.yaw = 0; player.pose = k < 1 ? { x: .35 - .2 * k, z: 0, y: 0, arm: lerp(.2, .9, k) } : t < 1.05 ? { x: -.38 * (1 - od(t, .8, 1.05)), z: 0, arm: .5 } : null; player.grounded = k >= 1; if (k >= 1 && !this.ladnie) { this.ladnie = true; play('mglap', null, { vol: .5 }); fx.ring(this.home, FIOLET, 4, .3); }
    if (t > SLAM) { this.end(); }
  }

  breakOut() {
    const { fx, player, boss, hud } = this.G; this.teatr(false); play('mgsplit'); play('hurt'); fx.shake(1); this.blysnij(1, [1.4, 1.5, 1.6]); // miasto i plac wracają pod błyskiem
    fx.burst(player.center, { n: 90, color: ZIMNY, speed: 16 }); for (const k of this.kreski) k.zgas(.2); this.Kto = .05; player.hp = Math.max(1, player.hp - BREAK_DMG); hud.hurt(); this.pchn.set(0, 0, 0); boss.pos.set(0, 0, 0); this.deal(this.dmg, false);
  }

  end() {
    const was = this.mode; this.teatr?.(false); if (this.kreski) { for (const k of this.kreski) if (was) k.zgas(.12); else k.koniec(); this.krag.visible = this.blysk.visible = this.ogien.visible = false; this.K = this.Kto = this.kor = this.bl = 0; this.ladnie = false; if (was) for (const k of this.kreski) k.koniec(); }
    super.end(); const { boss } = this.G; if (was) boss.obraz?.teatr(0); if (was && boss.plac) { boss.plac.moc = .92; boss.pos.set(0, 0, 0); boss.hover = boss.hoverTo = 4.4; boss.plant?.(); }
  }

  // ---------- kamera
  camera(cam) {
    const { player, boss, time, fx } = this.G, { look } = this, t = this.t, p = player.pos, c = cam.position; let fov = 50, roll = 0;
    if (this.mode === 'cut') { kadr(this, cam, KADR); return; }
    else if (this.mode === 'launch') { const k = clamp((t - .16) / .72, 0, 1), e = k * k; c.set(6.5 - 2.5 * k, Math.max(1.1, (boss.air ?? 0) * .88), 15.5); look.set(0, (boss.air ?? 0) + 3.6, 0); fov = 62; roll = .12 * k; }
    else if (this.mode === 'combo' || this.mode === 'last') {
      const last = this.mode === 'last', U = UJECIA[last ? 6 : this.n + (this.used ? 1 : 0)], dt = Math.min(.05, Math.max(0, time - (this.camT ?? time))); this.camT = time; if (t < .02 && this.n === 0 && !last) this.uj = [...UJECIA[0]]; const f = 1 - Math.exp(-(last ? 3.2 : 4.4) * dt); for (let i = 0; i < 4; i++) this.uj[i] += (U[i] - this.uj[i]) * f; const [x, y, z, r] = this.uj;
      c.set(x + Math.sin(time * .5) * .4, Y + 3.2 + y, z - 2 * this.blisko); look.set(x * .15, Y + 5.0 + (last ? 2.2 * od(t, .1, .9) : 0), 0).lerp(player.center, last ? .16 : .17); roll = r + this.swing * .11; fov = 54 - 5 * this.blisko + (last ? 3 : 0);
    } else if (this.mode === 'fall') { const k = od(t, CIOS, SPADA); c.set(.3 * k, Y + 2, 25 + 2.5 * k); look.set(0, Y + 5.6, 0); fov = 66 - 3 * k; roll = -.03 * (1 - k); }
    else if (this.mode === 'slam') { const k = od(t, .5, SLAM), H = this.home; c.set(-7.5, 1.2, 15.5).lerp(V(H.x + 1.25, 2.9, H.z + 6.8), k); look.set(0, t < UDERZA ? 7 : lerp(7, 4.6, od(t, UDERZA, .5)), -2).lerp(V(1.25, 2.9, 0), k); fov = lerp(66, 65, k); }
    else { const k = od(t, .1, .8); c.set(5, lerp(Y - 2, 3.4, k), 27); look.copy(boss.center).lerp(player.center, .4); fov = 60; }
    const s = fx.trauma ** 2 * .35; look.x += Math.sin(time * 61) * s; look.y += Math.sin(time * 53) * s; if (cam.aspect < 1.4 && this.mode !== 'cut') fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(look); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
  }

  /** Linie pędu: fiolet na placu, tusz w teatrze cieni, zimna biel przy szponach. */
  drawLines() {
    if (this.G.time - (this.lineT ?? -1) < .06) return; this.lineT = this.G.time; const g = this.lines, c = g.canvas, w = c.width = innerWidth, h = c.height = innerHeight, Q = Math.hypot(w, h) / 2, pedzi = this.mode === 'launch' || this.mode === 'fall' && this.t < .3 || this.used && this.dashT < .2, inner = pedzi ? .5 : this.red ? .74 : 0; if (!inner) return;
    g.fillStyle = this.red && !this.used ? 'rgba(225,238,250,.5)' : this.wTeatrze ? 'rgba(4,2,10,.75)' : 'rgba(70,28,150,.55)'; g.beginPath(); for (let i = 0; i < 64; i++) { const a = Math.random() * TAU, q = .004 + Math.random() * .011, r = Q * (inner + Math.random() * .38); g.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); g.lineTo(w / 2 + Math.cos(a - q) * Q * 1.1, h / 2 + Math.sin(a - q) * Q * 1.1); g.lineTo(w / 2 + Math.cos(a + q) * Q * 1.1, h / 2 + Math.sin(a + q) * Q * 1.1); } g.fill();
  }
}
