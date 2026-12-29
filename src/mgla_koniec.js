import * as THREE from 'three';
import { play, ucisz } from './audio.js?v=5c2f010f';

/**
 * Koniec walki z Bezcielesnym: „Księżyc go zabiera”, w sześciu etapach.
 * 1. Pada na kolana. 2. Księżyc go ciągnie: szpony żłobią plac, czerń trzyma go korzeniami. 3. Mag przecina korzenie i księżyc porywa go w górę.
 * 4. Z całej czerni miasta wstaje olbrzym i sięga po maga. 5. Światło księżyca przebija go na wylot i rwie na strzępy. 6. Na tarczy ostatni raz otwiera oczy, potem cisza.
 * Ten sam interfejs co inne sceny końcowe (start, update, camera, stop, on, scale, part).
 */
const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, od = (t, a, b) => smooth((t - a) / (b - a));
/** Chwile sceny w sekundach: upadek, opór w trzech szarpnięciach, zerwanie, olbrzym, światło, cisza. */
const MOON = 1.3, KOTWICA = 2.5, SZARP = [3.5, 5.0, 6.3], TNIE = 8.3, ZRYW = 8.95, LOT = 2.1, WSTAJE = 11.7, SIEGA = 14.2, SWIATLO = 16.6, RWIE = 18.0, GONE = 20.0, OPEN = 21.4, CLOSE = 23.2, HOME = 24.8, END = 27.4;
const ILE = 13, SEG = 72, GRA = ['mgkoniec', 'mgzabr', 'mgszarp', 'mgzryw', 'mgolb', 'mgpeln', 'mgoczy', 'mgost2'], WLK = 14;

/** Strugi czerni od ciała do księżyca: wstęgi zwrócone do kamery, czarne w środku, z poszarpanym białym brzegiem jak on sam. */
const KX = -40; // księżyc podchodzi bokiem, żeby środkowa gilotyna go nie zasłaniała
class Strugi {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= SEG; i++) { p.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = ILE;
    const s = new Float32Array(ILE * 4); for (let i = 0; i < ILE; i++) { const h = (n) => { const q = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return q - Math.floor(q); }; s.set([i / ILE, h(1), h(2), h(3)], i * 4); } g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    const u = this.u = { uT: { value: 0 }, uA: { value: V() }, uB: { value: V() }, uH: { value: 0 }, uE: { value: 0 }, uY: { value: 0 }, uG: { value: 1 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aS; uniform vec3 uA, uB; uniform float uT, uH, uE, uY, uG; varying vec2 vU; varying float vS, vL, vW;
        vec3 at(float u){ float a = aS.x * 6.283, roz = fract(aS.x * 5.) - .5; vec3 A = uA + vec3(sin(a) * .75, uY + .9 + aS.y * 4.6, cos(a) * .45) * uG, B = uB + vec3(roz * 150., (aS.w - .5) * 34. - abs(roz) * 46., 0.), C = A + vec3(roz * 34. + (aS.y - .5) * 6., 15. + aS.z * 7., -20.);
          vec3 p = A * (1. - u) * (1. - u) + C * 2. * u * (1. - u) + B * u * u; float k = sin(3.1416 * min(u * 1.15, 1.)); float w = u * (5. + aS.w * 5.) - uT * (1.6 + aS.y) + aS.x * 40.; return p + vec3(sin(w * .9), cos(w * .7 + 1.), 0.) * k * (.45 + 1.1 * u); }
        void main(){ float u = position.x, late = aS.z * .22, head = clamp(uH * 1.25 - late, 0., 1.02), tail = clamp(uE * 1.25 - late, 0., 1.02); float q = mix(tail, head, u); vec3 p = at(q), d = at(q + .01) - at(q - .01), s = normalize(cross(d, p - cameraPosition));
          float w = (.36 * uG + 3.6 * q) * (.6 + .8 * aS.y) * smoothstep(0., .30, 1. - u) * mix(1., smoothstep(0., .25, u), step(.001, tail)) * step(.002, head - tail); vL = q; vS = aS.x * 57.; vW = w; vU = vec2(q * length(uB - uA), position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.y * w, 1.); }`,
      fragmentShader: `uniform float uT; varying vec2 vU; varying float vS, vL, vW; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main(){ if (vW < .01) discard; float x = abs(vU.y), n = n2(vec2(vU.x * .17 - uT * 5., vS + vU.y * 1.4)) * .65 + n2(vec2(vU.x * .5 - uT * 11., vS + vU.y * 3.)) * .35, e = .42 + .56 * n, d = e - x, px = fwidth(x) * 1.4 + .004; if (d < -px) discard;
          float a = smoothstep(-px, px, d), rim = smoothstep(.13 + px * 1.5, .02, d) * (.35 + .65 * n2(vec2(vU.x * .1 - uT * 3., vS + 9.))), nit = smoothstep(.035, 0., abs(n2(vec2(vU.x * .09 - uT * 4., vU.y * 2.2 + vS)) - .5)) * .22;
          gl_FragColor = vec4(vec3(.003) + vec3(.92, .97, 1.05) * (rim * .95 + nit), a); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; scene.add(this.m);
  }
  daj(t, A, B, y, h, e) { const u = this.u; u.uT.value = t; u.uA.value.copy(A); u.uB.value.copy(B); u.uY.value = y; u.uH.value = h; u.uE.value = e; this.m.visible = h > 0 && e < 1; }
}

/** Światło księżyca, które przebija się obok niego: smugi liczone na ekranie, więc każdy palec rzuca w nich swój cień. Leży za magiem, przed niebem. */
class Blask {
  constructor(G) {
    this.G = G; const O = G.boss.obraz, u = this.u = { tD: O.u.tD, uRect: O.u.uRect, uB: { value: 0 }, uC: { value: V() }, uAs: { value: 1 }, uZ: { value: 0 }, uL: { value: 0 }, uK: { value: 0 }, uW: { value: 0 }, uT: { value: 0 }, uHo: { value: 0 } };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform float uZ; varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, uZ, 1.); }',
      fragmentShader: `uniform sampler2D tD; uniform vec4 uRect; uniform vec3 uC; uniform float uB, uAs, uL, uK, uW, uT, uHo; varying vec2 vN; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); return mix(h2(vec2(i, 3.)), h2(vec2(i + 1., 3.)), f * f * (3. - 2. * f)); }
        float cialo(vec2 n){ vec2 q = (n - uRect.xy) / uRect.zw * .5 + .5; vec2 s = step(vec2(0.), q) * step(q, vec2(1.)); return uB * s.x * s.y * smoothstep(.3, .7, texture2D(tD, q).b); }
        float dysk(vec2 n){ vec2 d = (n - uC.xy) * vec2(uAs, 1.); return smoothstep(1.02, .97, length(d) / uC.z); }
        void main(){ vec2 d = (vN - uC.xy) * vec2(uAs, 1.); float l = length(d) / uC.z, a = atan(d.x, d.y), s = 0., w = 1., sw = 0., j = h2(gl_FragCoord.xy); for (int i = 0; i < 36; i++) { vec2 p = mix(vN, uC.xy, (float(i) + j) / 36. * .80); s += dysk(p) * (1. - cialo(p)) * w; sw += w; w *= .965; }
          s /= sw; float b = cialo(vN), pas = .55 + .45 * n1(a * 9. + uT * .5) + .35 * (n1(a * 23. - uT * .8) - .5); float ziemia = smoothstep(uHo - .30, uHo + .12, vN.y), sm = s * s * (1.6 - .6 * s) * mix(pas, 1., smoothstep(1., .5, l)) * exp(-max(0., l - 1.) * .75) * mix(.12, 1., ziemia); vec3 c = mix(vec3(.62, .80, 1.05), vec3(1.25, 1.27, 1.28), smoothstep(.15, .75, sm)) * sm * uL * (1. - b);
          float al = max(uK * (1. - smoothstep(.0, .5, sm)) * (1. - b) * ziemia, 0.); gl_FragColor = vec4(c, clamp(al, 0., 1.)); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; G.scene.add(this.m);
    this.biel = new THREE.Mesh(this.m.geometry, new THREE.ShaderMaterial({ uniforms: { uW: u.uW }, transparent: true, depthWrite: false, depthTest: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float uW; void main(){ gl_FragColor = vec4(vec3(1.02, 1.05, 1.08), uW); }' })); this.biel.frustumCulled = false; this.biel.renderOrder = 30; this.biel.visible = false; G.scene.add(this.biel); // błysk na cały ekran, trwa mgnienie
  }
  /** L: siła światła, K: jak bardzo gaśnie reszta świata, W: biel na całym ekranie; z: jak daleko leży. */
  daj(cam, L, K, W, z) {
    const u = this.u, O = this.G.boss.obraz, g = this.G.boss.plac.kula.position, f = cam.projectionMatrix.elements; this.biel.visible = W > .01; u.uW.value = W * W; this.m.visible = L > .005 || K > .005; if (!this.m.visible) return;
    const p = g.clone().applyMatrix4(cam.matrixWorldInverse), d = Math.max(20, -p.z); u.uC.value.set(p.x * f[0] / d, p.y * f[5] / d, 100 * f[5] / d); u.uAs.value = cam.aspect; u.uZ.value = clamp((-z * f[10] + f[14]) / z, -1, 1); u.uB.value = O.view.visible && O.geo.instanceCount && O.diss.value < 1 ? 1 : 0; u.uL.value = L; u.uK.value = K; u.uT.value = this.G.time; const h = V(cam.position.x + (g.x - cam.position.x) * 50, 0, cam.position.z + (g.z - cam.position.z) * 50).project(cam); u.uHo.value = h.y;
  }
}

/** Cięcie maga: jedno pociągnięcie „Gęstego płomienia”, ostra krawędź z jednej strony, żar odrywający się włosami z drugiej. */
class Ciecie {
  constructor(scene) {
    const n = 80, p = [], ix = []; for (let i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const u = this.u = { uA: { value: V() }, uB: { value: V() }, uM: { value: V() }, uG: { value: 0 }, uE: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'uniform vec3 uA, uB, uM; varying vec2 vU; vec3 at(float k){ return uA * (1. - k) * (1. - k) + uM * 2. * k * (1. - k) + uB * k * k; } void main(){ float k = position.x; vec3 p = at(k), d = at(k + .01) - at(k - .01), s = normalize(cross(d, p - cameraPosition)); vU = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.y * 1.15, 1.); }',
      fragmentShader: `uniform float uG, uE; varying vec2 vU; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float k = vU.x, y = vU.y; if (k > uG) discard; float wlos = n2(vec2(k * 3.5, y * 13.)) * .55 + n2(vec2(k * 9., y * 34.)) * .45, gl = smoothstep(0., .12, uG - k + .02), prof = pow(sin(3.1416 * clamp(k * .97 + .015, 0., 1.)), .5) * gl * (1. - uE * (.5 + .5 * wlos)); if (prof < .02) discard;
          float ostra = y + .62 * prof, rwana = (.10 + prof * (.25 + .75 * wlos)) - y - .25, px = fwidth(y), a = smoothstep(0., px * 1.5, ostra) * smoothstep(0., .10, rwana); if (a < .01) discard; float r = smoothstep(.22 * prof, .0, abs(ostra - .14 * prof));
          vec3 c = mix(vec3(.045, .008, .15), vec3(.30, .055, .98), smoothstep(.0, .75, rwana)); c = mix(c, vec3(.62, .26, 1.7), smoothstep(.62 * prof, .05, ostra) * .8); c = mix(c, vec3(2.3, 2.0, 2.9), r * (1. - uE)); gl_FragColor = vec4(c, a * (1. - uE * uE)); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; scene.add(this.m);
  }
  daj(A, M, B, g, e) { const u = this.u; this.m.visible = g > 0 && e < 1; u.uA.value.copy(A); u.uM.value.copy(M); u.uB.value.copy(B); u.uG.value = g; u.uE.value = e; }
}

export class MglaKoniec {
  constructor(G) { this.G = G; this.on = false; this.scale = 1; this.part = ''; }

  start(done) {
    const { boss, player, hud, orbs, shards, arena, spells, ult, fx, camera } = this.G; this.strugi ??= new Strugi(this.G.scene); this.blask ??= new Blask(this.G); this.ciecie ??= new Ciecie(this.G.scene);
    Object.assign(this, { on: true, done, ended: false, t: 0, scale: .12, body: undefined, part: 'still', skok: false, znikl: false, obrot: null, tasma: 0, rece: null, korzen: null, ujecie: '', moc: 0 });
    orbs.clear(); shards.reset(); spells.reset(); ult.chains.clear(); boss.clearAttacks(); boss.script = null; boss.stunned = false; boss.invuln = true; for (const p of arena.plates) arena.clear(p);
    this.from = boss.pos.clone(); this.B = V(boss.pos.x, 0, boss.pos.z).clampLength(0, 5); this.D = V(KX, 0, -118).sub(this.B).setY(0).normalize(); this.R = V(-this.D.z, 0, this.D.x); this.kat = Math.atan2(-this.D.x, -this.D.z); this.M = this.przy(-9, 3.2);
    const fwd = V(0, 0, -1).applyQuaternion(camera.quaternion); this.cam0 = { p: camera.position.clone(), l: camera.position.clone().addScaledVector(fwd, Math.max(6, camera.position.distanceTo(boss.center))), fov: camera.fov };
    boss.obraz.ostro(true); this.calm(); boss.go([[.45, 'pada'], [1.1, 'kleka']]); boss.smoke = 2.4; boss.flash = 1; boss.recoil = 1; play('mgkoniec'); fx.shake(.9);
    $('hud').classList.add('cine'); $('cine').hidden = false; $('combo').hidden = true; $('cine-title').textContent = ''; $('skip').hidden = false; hud.attack('');
  }
  /** Punkt placu liczony od miejsca upadku: d metrów w stronę księżyca, r w prawo, y w górę. */
  przy(d, r = 0, y = 0) { return this.B.clone().addScaledVector(this.D, d).addScaledVector(this.R, r).setY(y); }

  /** Mag przestaje walczyć: bez dokańczania ciosu, gestu i odbicia. */
  calm() {
    const { player: p, melee, spells } = this.G; melee?.cancel?.(); if (melee) { melee.rec = null; melee.mode3 = 'staff'; melee.close3 = false; } spells.charging = false; spells.charge = 0;
    Object.assign(p, { mPose: null, mFace: null, mSlow: null, gest: null, pose: null, castT: 0, thrust: 0, parryT: 0, dashT: 0, held: null, dive: null });
  }
  /** Poza kadrem mag staje tam, skąd będzie patrzył: tyłem do kamery, przodem do księżyca. */
  stan(M = this.M) { this.skok = true; const { player } = this.G; this.calm(); player.pos.copy(M); player.vel.set(0, 0, 0); player.grounded = true; player.warpT = 9; player.mesh.visible = player.body.visible = true; player.body.scale.setScalar(1); this.G.yaw = Math.atan2(-this.D.x, -this.D.z); this.G.pitch = 0; }
  widac(p) { return [.3, 1.2, 2.4].some((y) => { const v = V(p.x, p.y + y, p.z).project(this.G.camera); return v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2; }); }

  update(dt) {
    const { boss, player, fx, input } = this.G, { plac } = boss, { kula, twarz } = plac, from = this.t, t = this.t += dt, at = (x) => from < x && t >= x;
    // tempo świata: cios, cięcie maga i chwila przed światłem płyną wolno, mag tnie w swoim tempie
    const wolno = (a, b, k) => lerp(1, k, od(t, a, a + .12) * (1 - od(t, b - .25, b))); this.scale = this.ended ? 1 : lerp(.12, 1, od(t, .1, .8)) * wolno(TNIE + .1, ZRYW + .25, .10) * wolno(SWIATLO - .35, SWIATLO + 1.1, .16); this.body = t > TNIE && t < ZRYW + .4 ? .55 : undefined;
    if (!this.ended && t > 1 && input.pressed('Space', 'Enter')) { this.pomin(); return; }
    if (!this.skok) { const p = player.pos; if (p.y > 0) { player.vel.y -= 28 * dt; p.y = Math.max(0, p.y + player.vel.y * dt); player.grounded = p.y <= 0; } if (!this.znikl && t > .5 && (t > 1.35 || !this.widac(p))) { if (this.widac(p)) { play('dash'); fx.burst(player.center, { n: 50, color: [1.3, .75, 3.2], speed: 7, life: .5 }); } this.znikl = true; } if (t > KOTWICA) this.stan(); } // zanim kamera dojedzie, zdąży przejść za jej plecy
    // 1. upadek: cios odrzuca go i pada na kolana, tyłem do księżyca
    if (t < SZARP[0]) { const k = 1 - (1 - clamp(t / 1.2, 0, 1)) ** 3; boss.pos.lerpVectors(this.from, this.B, k); } if (t > .5 && t < ZRYW) boss.face(this.kat, dt, 3.4);
    if (at(MOON)) { kula.leci(.92, 1.5, KX - 8, 0); plac.odplyw = true; }
    if (at(ZRYW - 5.3)) play('mgzabr');
    this.opor(dt, t, at); this.zryw(dt, t, at); this.olbrzym(dt, t, at);
    plac.moc = .92 - .10 * od(t, MOON, OPEN) - .10 * od(t, CLOSE, HOME) + .13 * od(t, HOME, END);
    // 6. cisza: twarz wychodzi z zamkniętymi oczami, otwiera je ostatni raz i powoli zamyka
    if (at(GONE)) { twarz.daj(1, 1.2); kula.leci(.80, 1.4, KX * .4, 0); this.stan(this.przy(-9, 0)); } if (at(OPEN)) { play('mgoczy'); fx.shake(.25); } if (at(CLOSE)) play('mgost2');
    if (t > GONE) { twarz.u.uO.value = 1.15 * od(t, OPEN, OPEN + .55) * (1 - od(t, CLOSE, CLOSE + 1.5)); twarz.u.uZ.value = 1.5 * od(t, OPEN, OPEN + .5) * (1 - od(t, CLOSE, CLOSE + 1.6)); }
    if (at(HOME)) { twarz.daj(0, 1.6); kula.dom(1.6); }
    if (t >= END && !this.ended) this.koniec();
  }

  /** Okruch lecący do księżyca; nigdy tuż przed obiektywem, bo tam robi się z niego kulka. */
  okruch(p, o) { if (p.distanceTo(this.G.camera.position) > 11) this.G.fx.burst(p, { n: 1, spread: 0, ...o }); }

  /** 2. Opór: wbija szpony w plac, czerń trzyma go korzeniami, a księżyc szarpie trzy razy, za każdym razem mocniej. */
  opor(dt, t, at) {
    const { boss, fx } = this.G, { plac } = boss; if (t < KOTWICA || t > ZRYW) return;
    if (at(KOTWICA)) {
      boss.go([[.30, OPOR.nad], [.46, OPOR.wbity]]); this.rece = [-1, 1].map((s) => ({ s, p: this.przy(-3.6 - .5 * s, -2.1 * s), od: this.przy(-3.6 - .5 * s, -2.1 * s), k: 0 })); boss.smoke = 1.6;
      this.korzen = KORZENIE.map(([d, r, c], i) => ({ A: this.przy(d, r, .05), c, i, t: 0, pada: i < 6 ? SZARP[i >> 1] + .05 + (i % 2) * .12 : 1e9, z: 0 })); boss.scena = (list) => this.korzenie(list); plac.ostrza.forEach((o, i) => { const g = plac.gory.find((q) => q.i === i); o.tnie = true; o.atak = { t: 0, wind: ZRYW - KOTWICA + .35, F: .3 + i * .05, y0: o.y, top: g?.t > 0 ? 22 : 41.5 }; }); // ostrza gilotyn też idą w górę i drżą, a spadną dopiero, gdy on się zerwie
    }
    if (at(KOTWICA + .44)) { play('mgdlon'); fx.shake(.6); for (const h of this.rece) { boss.debris(h.p, 1.1); const c = boss.stain(h.p, { r: 2.6, dur: 9 }); h.c = c; } }
    for (const h of this.rece) if (h.c) { h.c.k = Math.min(1, h.c.k + dt * 7); if (t > ZRYW - .3) h.c.out = Math.min(1, h.c.out + dt * 2); }
    // szarpnięcia: ciało jedzie w stronę księżyca, a szpony żłobią plac
    SZARP.forEach((T0, n) => { if (!at(T0)) return; play('mgszarp', null, { vol: .8 + .15 * n }); if (n === 1) { plac.runie = true; const o = plac.ostrza[0]; o.atak = null; o.down = true; o.v = 6; } // środkowa gilotyna nie wytrzymuje i wali się w stronę księżyca
      fx.shake(.5 + .12 * n); boss.jolt = 1; boss.flash = .5; const L = [2.2, 2.7, 3.2][n]; for (const h of this.rece) { h.od.copy(h.p); h.L = L; h.T = T0; for (let j = 0; j < 4; j++) { const b = (j - 1.5) * .52, A = h.p.clone().addScaledVector(this.R, b), Z = A.clone().addScaledVector(this.D, L).addScaledVector(this.R, (j - 1.5) * .05); plac.slad(A, Z, .42, .17); } } });
    for (const h of this.rece) if (h.L) { const k = clamp((t - h.T) / .42, 0, 1); h.p.copy(h.od).addScaledVector(this.D, h.L * (1 - (1 - k) ** 2)); if (k < 1 && Math.random() < dt * 60) fx.burst(V(h.p.x, .2, h.p.z), { n: 2, color: Math.random() < .5 ? [1.3, 1.5, 1.8] : [.22, .24, .28], speed: 5, up: 6, gravity: 16, size: .3, life: .6 }); }
    const c = this.ciag = SZARP.reduce((q, T0, n) => q + [.34, .33, .33][n] * (1 - (1 - clamp((t - T0) / .5, 0, 1)) ** 3), 0), dr = Math.sin(t * 23) * .06 * c, rwie = od(t, SZARP[2] + .6, TNIE + .4);
    const slizg = SZARP.reduce((q, T0, n) => q + [2.2, 2.7, 3.2][n] * (1 - (1 - clamp((t - T0) / .42, 0, 1)) ** 2), 0); if (t > SZARP[0] - .05) boss.pos.copy(this.przy(slizg + 3.4 * c + dr, .2 * Math.sin(t * 2.1) * c));
    boss.unosi = .4 * od(t, KOTWICA + .4, SZARP[0]) + 2.1 * c + .9 * rwie; boss.nogi = c * (.75 + .25 * rwie) + .05 * Math.sin(t * 9) * c; boss.smoke = 1.0 + .5 * c; if (t > KOTWICA + .46) { const g = OPOR.ciagnie, q = OPOR.wbity, m = (a, b) => a.map((x, i) => lerp(x, b[i], c)); boss.track = null; for (const k of ['p', 'c', 'h']) boss.goal[k] = m(q[k], g[k]); }
    // jedna dłoń na moment puszcza i łapie z powrotem; obie trzymają aż do cięcia
    const puszcza = od(t, SZARP[2] + .25, SZARP[2] + .45) * (1 - od(t, SZARP[2] + 1.0, SZARP[2] + 1.2)), U = (h, y) => boss.local(h.p.x + this.D.x * 3.5 * (y / 4), h.p.y + .35 + y - (boss.air ?? 0), h.p.z + this.D.z * 3.5 * (y / 4)); if (t > KOTWICA + .30) boss.over = { l: U(this.rece[1], 0), r: U(this.rece[0], 4 * puszcza), k: [1.35, 1.35] }; if (at(SZARP[2] + 1.18)) { play('mglap'); boss.debris(this.rece[0].p, .8); fx.shake(.35); }
    // plac sam się podnosi: okruchy i kurz lecą do księżyca
    if (Math.random() < dt * (12 + 70 * c)) { const a = Math.random() * 6.283, r = 2 + Math.random() * 16; this.okruch(this.przy(4 + Math.sin(a) * r, Math.cos(a) * r, .1), { color: Math.random() < .35 ? [.9, .97, 1.1] : [.10, .11, .13], speed: .5, up: 5 + 9 * c, gravity: -7, size: .2 + .35 * Math.random(), life: 1.3 }); }
    fx.shake(dt * (.4 + 1.5 * c));
  }
  /** Korzenie czerni od jego ciała do placu, z tej samej materii co on: napięte, drżą, a zerwane strzelają na obie strony. */
  korzenie(list) {
    const n = list.length, t = this.t; for (let i = 0; i < n; i++) { const q = list[i]; q[1] = Math.max(q[1], q[3] + .03); q[5] = Math.max(q[5], q[7] + .03); }
    for (const K of this.korzen ?? []) {
      const q = list[Math.min(n - 1, K.c)], S = V(q[0], q[1], q[2]), on = od(t, KOTWICA + .2 + K.i * .05, KOTWICA + .7 + K.i * .05); if (on <= 0) continue; const z = t > K.pada ? (t - K.pada) / .45 : -1; if (z >= 1) continue;
      const len = S.distanceTo(K.A), M = S.clone().lerp(K.A, .5).add(V(0, -.10 * len * (1 - (this.ciag ?? 0)), 0)), w = V(Math.sin(t * 31 + K.i * 2), Math.cos(t * 37 + K.i), Math.sin(t * 29 + K.i)).multiplyScalar(.10 * (this.ciag ?? 0)), P = (k) => K.A.clone().multiplyScalar((1 - k) ** 2).addScaledVector(M, 2 * k * (1 - k)).addScaledVector(S, k * k).addScaledVector(w, Math.sin(Math.PI * k)), r = (k) => .07 + .13 * Math.abs(k * 2 - 1) ** 1.6;
      const daj = (a, b, f = 0) => { for (let j = 0; j < 7; j++) { const k0 = lerp(a, b, j / 7), k1 = lerp(a, b, (j + 1) / 7), A = P(k0), B = P(k1); A.y = Math.max(r(k0) + .02, A.y * (1 - f * k0)); B.y = Math.max(r(k1) + .02, B.y * (1 - f * k1)); list.push([A.x, A.y, A.z, r(k0) * (z < 0 ? 1 : 1 - z * .7), B.x, B.y, B.z, r(k1) * (z < 0 ? 1 : j === 6 && f || j === 0 && !f ? .02 : 1 - z * .7)]); } };
      if (z < 0) daj(0, on); else { const c = K.gdzie ?? .5; daj(0, c * (1 - z) + .01, z); daj(lerp(c, .99, z), 1); }
    }
  }

  /** 3. Zerwanie: mag jednym cięciem przecina korzenie, a księżyc porywa go w górę. */
  zryw(dt, t, at) {
    const { boss, player, fx } = this.G, { plac } = boss; if (t < TNIE - .4 || t > WSTAJE) return;
    if (at(TNIE - .35)) { this.stan(this.przy(2.4, 10.5)); player.warpT = 9; }
    if (t > TNIE - .35 && t < ZRYW + .30) { const k = clamp((t - TNIE - .05) / .30, 0, 1), e = k * k * (3 - 2 * k), r = lerp(10.5, -8.5, e), z = od(t, TNIE - .3, TNIE), po = od(t, TNIE + .2, TNIE + .36); player.pos.copy(this.przy(2.4 - .8 * Math.sin(Math.PI * e), r, .55 * Math.sin(Math.PI * k))); player.vel.copy(this.R).multiplyScalar(k > 0 && k < 1 ? -26 : 0); player.grounded = k <= 0 || k >= 1; this.G.yaw = Math.atan2(this.R.x, this.R.z); player.pose = { x: lerp(-.25, -.95, z) * (1 - po) - .45 * po, z: lerp(0, .45, z) * (1 - po) - .3 * po, y: 0, arm: lerp(1.9 * z, -.7, po) }; if (at(TNIE)) { play('dash'); fx.burst(player.center, { n: 40, color: [1.3, .75, 3.2], speed: 8, life: .5 }); } }
    if (t > TNIE) { const A = this.przy(3.6, 10, 2.6), Z = this.przy(3.2, -10, 1.3), M = this.przy(-1.6, 0, 3.4); this.ciecie.daj(A, M, Z, clamp((t - TNIE - .10) / .26, 0, 1) * 1.1, clamp((t - ZRYW - .10) / .35, 0, 1)); }
    if (at(TNIE + .2)) { play('mgzryw'); fx.shake(.7); for (const K of this.korzen ?? []) if (K.pada > t) { K.pada = ZRYW - .12 + (K.i % 3) * .03; K.gdzie = .42; } }
    if (at(ZRYW)) {
      boss.over = null; boss.flash = 1; fx.shake(1); boss.go([[.14, OPOR.wyrwany], [.9, OPOR.lot], [1.8, OPOR.lot]]); this.start0 = boss.pos.clone(); this.unosi0 = boss.unosi; for (const h of this.rece) boss.debris(h.p, 1.5); fx.light(this.przy(6, 0, 4), 0xdfeaff, 90, .6);
      for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = Math.random() * 11; this.okruch(this.przy(4 + Math.sin(a) * r, Math.cos(a) * r, .3), { color: Math.random() < .4 ? [1.1, 1.2, 1.4] : [.08, .09, .11], speed: 3, up: 14 + Math.random() * 12, gravity: -10, size: .3 + .5 * Math.random(), life: 1.5 }); }
    }
    if (t > ZRYW && this.start0 && t < WSTAJE) { const k = clamp((t - ZRYW) / LOT, 0, 1), e = k ** 1.7, g = plac.kula.position; boss.pos.set(lerp(this.start0.x, g.x, e), 0, lerp(this.start0.z, g.z + 30, e)); boss.unosi = lerp(this.unosi0, g.y + 2, e) + 14 * Math.sin(Math.PI * k ** .8); boss.nogi = 1; boss.smoke = 3.4; boss.gone = od(k, .86, 1); if (k >= 1) boss.gone = 1; }
    if (at(ZRYW + .30)) this.stan(this.przy(-9, 0));
    if (at(ZRYW + LOT)) { fx.shake(.3); play('mglap', null, { vol: .5 }); }
  }

  /** 4. Olbrzym: cała czerń miasta zrywa się do niego i wstaje przed tarczą; sięga po maga. 5. Światło przebija go na wylot i zostają z niego strzępy. */
  olbrzym(dt, t, at) {
    const { boss, player, fx } = this.G, { plac } = boss, O = boss.obraz, g = plac.kula.position; if (t < WSTAJE - .9 || t > GONE + .2) return;
    if (at(WSTAJE - .9)) { play('mgolb'); plac.kula.leci(.46, 1.7, KX - 14, 0); plac.odplyw = false; }
    if (at(WSTAJE)) {
      plac.odplyw = true; boss.scena = null; boss.over = null; boss.unosi = boss.nogi = 0; boss.gone = 0; boss.pos.set(0, 0, 0); boss.snapTo('stoi'); for (const k of KEYS4) { boss.now[k] = [...OLB.wstaje[k]]; boss.goal[k] = [...OLB.wstaje[k]]; } boss.plant(); O.wielki(WLK); boss.dlonie = [V(-.35, -.9, .1).normalize(), this.D.clone().multiplyScalar(-.42).addScaledVector(this.R, .12).setY(-.86).normalize()]; boss.go([[2.3, OLB.stoi], [2.6, OLB.zamach], [3.5, OLB.siega], [6, OLB.siega]]);
      boss.scena = (list) => { const S = WLK, f = (v) => { const x = v.x - boss.pos.x, y = v.y, z = v.z - boss.pos.z; return v.set(this.gdzie.x + x * S, this.gdzie.y + y * S, this.gdzie.z + z * S); }, v = V(); for (const q of list) { f(v.set(q[0], q[1], q[2])); q[0] = v.x; q[1] = v.y; q[2] = v.z; q[3] *= S; f(v.set(q[4], q[5], q[6])); q[4] = v.x; q[5] = v.y; q[6] = v.z; q[7] *= S; } O.at.copy(this.gdzie); f(boss.head); f(O.eyes.at[0]); f(O.eyes.at[1]); f(O.hot.p); };
    }
    if (t >= WSTAJE) {
      const w = od(t, WSTAJE, WSTAJE + 2.4), rw = od(t, RWIE, GONE); const o = this.przy(-15, 2); (this.gdzie ??= V()).set(lerp(o.x, g.x, .62), lerp(-92, -34, w) + 1.2 * Math.sin(t * .9) * w, lerp(o.z, g.z, .62)); this.G.boss.angle = Math.atan2(this.M.x - this.gdzie.x, this.M.z - this.gdzie.z); boss.smoke = 1.1 + .5 * (1 - w) + 2.5 * od(t, SWIATLO, RWIE); boss.gone = .02 * od(t, SWIATLO, RWIE) + .98 * clamp((t - RWIE) / (GONE - RWIE - .15), 0, 1); boss.flash = Math.max(boss.flash, .9 * od(t, SWIATLO - .1, SWIATLO + .3));
      fx.shake(dt * (1.6 * (1 - w) + 1.4 * od(t, SIEGA, SWIATLO) + 1.6 * od(t, SWIATLO, SWIATLO + .4) * (1 - rw))); if (t < SWIATLO + .6 && Math.random() < dt * 50) { const a = Math.random() * 6.283, r = 3 + Math.random() * 22; this.okruch(V(Math.sin(a) * r, .1, Math.cos(a) * r), { color: Math.random() < .5 ? [.9, .97, 1.1] : [.06, .06, .08], speed: .5, up: 4, gravity: -5, size: .25, life: 1.4 }); }
      if (at(SWIATLO)) { play('mgpeln'); fx.shake(1); player.castT = .9; }
      this.strugi.u.uG.value = WLK * .8; this.strugi.daj(this.G.time, this.gdzie, V(g.x, g.y, g.z + 24), 3, od(t, RWIE - .2, RWIE + 1.0), clamp((t - RWIE - .7) / 1.4, 0, 1) ** 1.4);
      if (t > SIEGA + .3 && t < RWIE + .6) { player.pose = { x: .18 * od(t, SIEGA + .3, SIEGA + 1), z: 0, y: 0, arm: 2.5 * od(t, SWIATLO - .9, SWIATLO - .2) }; } else player.pose = null;
    }
  }
  /** Siła światła w kadrze: smugi, ciemność reszty świata, biel. */
  swiatlo() {
    const t = this.t, b1 = (a, s) => (t > a ? Math.exp(-(t - a) * s) : 0), p = od(t, SZARP[0], SZARP[2]) * lerp(1, .45, od(t, TNIE - .3, TNIE)) * (1 - od(t, ZRYW + LOT, WSTAJE)), w = od(t, WSTAJE, WSTAJE + 2), s = od(t, SWIATLO - .05, SWIATLO + .30), g = 1 - od(t, RWIE + .9, GONE + .3);
    return [.22 * p + (.22 * w + .75 * s) * g, (.35 * p + .35 * w + .55 * s) * g, .95 * b1(SWIATLO, 15) + .7 * b1(RWIE, 16) + .6 * b1(ZRYW, 16)];
  }

  koniec() { this.ended = true; $('cine').hidden = $('skip').hidden = true; this.done?.(); }
  zgas() { this.strugi.m.visible = this.blask.m.visible = this.blask.biel.visible = this.ciecie.m.visible = false; const { boss } = this.G; boss.scena = boss.dlonie = null; boss.over = null; boss.unosi = boss.nogi = 0; boss.obraz?.wielki(1); boss.obraz?.ostro(false); }
  /** Pominięta scena: od razu pusty plac i księżyc w drodze na swoje miejsce. */
  pomin() { const { boss } = this.G; ucisz(GRA, .15); this.zgas(); this.stan(); this.t = END; this.scale = 1; this.body = undefined; boss.clearAttacks(); boss.pos.copy(this.B); boss.gone = 1; boss.rise = 0; boss.plac.odplyw = true; this.koniec(); }

  /** Ujęcia: kiedy się zaczyna i skąd patrzy. Między nimi jest cięcie, w środku każdego kamera cały czas płynie. */
  kadr(t) {
    const q = (a, b) => od(t, a, b), l = (a, b, k) => a.clone().lerp(b, k), P = (...a) => this.przy(...a), S = this.G.boss.pos, g = this.G.boss.plac.kula.position;
    if (t < SZARP[0] - .15) return ['kleka', P(-8.6, 2.4 + 1.2 * q(1.9, 3.3), 1.5), P(2, -.8, 3.6), 56];
    if (t < SZARP[1] + .75) { const k = q(SZARP[0] - .15, SZARP[1] + .75); return ['szpony', P(-11.6 + 3.2 * k, 3.4 - 1.2 * k, .75 + .35 * k), P(6, -.6, 4.0 + 1.6 * k), 56 - 2 * k]; } // tuż nad posadzką, przed szponami
    if (t < TNIE - .15) { const k = q(SZARP[1] + .75, TNIE); return ['napiety', P(-3.5 + 2 * k, 15.5 - 2 * k, 2.2 + .4 * k), P(9.5, -1, 5.6 + .4 * k), 58 - 5 * k]; } // z boku: całe ciało wisi między placem a księżycem
    if (t < ZRYW + .32) { const k = q(TNIE - .15, ZRYW + .3); return ['ciecie', P(-7.2 + .6 * k, -3.2 + 1.2 * k, 1.35), P(4, .8, 3.0 + 3.4 * q(ZRYW, ZRYW + .45)), 66 - 6 * k]; } // mag przelatuje przed obiektywem
    if (t < ZRYW + 1.36) { const k = q(ZRYW + .2, ZRYW + 1.5); return ['wzlot', P(60 - 3 * k, 9, 41 + 3 * k), l(P(4, 0, 0), V(S.x, (this.G.boss.air ?? 0) + 4, S.z), .25 + .55 * k), 52 + 8 * k]; } // z góry, od strony księżyca: leci prosto na kamerę, a mag zostaje w dole
    if (t < WSTAJE - .6) { const k = q(ZRYW + 1.36, ZRYW + LOT); return ['lot', P(-15.5 - 1.5 * k, 2.6, 1.5 + .3 * k), l(V(S.x, (this.G.boss.air ?? 0) + 3, S.z), V(g.x, g.y - 12, g.z), .3 + .7 * k), 58 - 8 * k]; }
    if (t < GONE + .1) { const k = q(WSTAJE - .6, SIEGA), r = q(SIEGA, SWIATLO), s = q(SWIATLO, RWIE); return ['olbrzym', P(-15.6 + 1.2 * k - 1.2 * r - 1.6 * s, 2.2 + 1.0 * k, 1.25 + .35 * s), l(P(-15, 2, 20 + 14 * k + 4 * r), V(g.x, 20 + 14 * k + 4 * r, g.z), .62), 60 + 5 * r + 5 * s]; }
    const k = q(GONE + .1, OPEN + .5), r = q(CLOSE + .6, END - .4), M = this.przy(-9, 0); return ['cisza', P(-15.4 + 1.2 * k - 2.6 * r, 2.0 + .2 * r, 1.7 + 1.0 * r), l(V(g.x, g.y - 14, g.z), P(24, 0, 8), r), 52 - 4 * k + 13 * r];
  }

  camera(cam) {
    const { boss, time, fx } = this.G, t = this.t, c = this.cam0, dal = 5 * Math.sin(Math.min(t, 40) * .1), [nazwa, p, L, fov] = this.kadr(t); this.ujecie = nazwa;
    const s = fx.trauma ** 2 * .3; cam.position.copy(p).addScaledVector(this.R, dal * .04); let f = fov;
    if (t < 1.9) { // z walki do klęczącego: okrąża go, nigdy przez niego
      const S = boss.pos, y = p.y, g = (a, b) => { const q = clamp((t - a) / (b - a), 0, 1); return q * q * q * (q * (q * 6 - 15) + 10); }, a0 = Math.atan2(c.p.x - S.x, c.p.z - S.z), a1 = Math.atan2(cam.position.x - S.x, cam.position.z - S.z), r0 = Math.hypot(c.p.x - S.x, c.p.z - S.z), r1 = Math.hypot(cam.position.x - S.x, cam.position.z - S.z), d0 = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), d = this.obrot = this.obrot === null ? d0 : d0 + Math.PI * 2 * Math.round((this.obrot - d0) / (Math.PI * 2)), a = a0 + d * g(.05, 1.9), r = lerp(r0, r1, g(0, 1.2)), Z = L.clone();
      cam.position.set(S.x + Math.sin(a) * r, lerp(c.p.y, y, g(.1, 1.9)), S.z + Math.cos(a) * r); L.copy(c.l.clone().lerp(V(S.x, 3.4, S.z), g(0, .8)).lerp(Z, g(.8, 1.9))); f = lerp(c.fov, fov, g(0, 1.9));
    }
    this.look ??= V(); const o = cam.position.distanceTo(L) / 12; this.look.set(L.x + Math.sin(time * 61) * s * o, L.y + Math.sin(time * 53) * s * o, L.z); cam.fov = f; cam.updateProjectionMatrix(); cam.lookAt(this.look); cam.updateMatrixWorld();
    if (!this.skok) this.G.player.mesh.visible = !this.znikl && this.G.player.center.distanceTo(cam.position) > 4; else this.G.player.mesh.visible = nazwa !== 'szpony' && nazwa !== 'napiety' && nazwa !== 'kleka'; // w ujęciach na szpony i na ciało stałby przed obiektywem
    this.blask.daj(cam, ...this.swiatlo(), nazwa === 'olbrzym' ? 45 : 26);
  }

  stop() {
    if (!this.on) return; this.on = false; this.scale = 1; this.body = undefined; ucisz(GRA, .1); this.zgas(); const { boss, camera, player } = this.G; player.mesh.visible = true; boss.invuln = false; boss.whole?.(); if (boss.plac) boss.plac.odplyw = boss.plac.runie = false;
    $('cine').hidden = $('skip').hidden = true; $('hud').classList.remove('cine'); camera.fov = 65; camera.updateProjectionMatrix();
  }
}
/** Pozy: wbija szpony, wisi rozciągnięty, zostaje wyrwany, wstaje jako olbrzym i sięga dłonią. */
const Q0 = { d: [.18, -.98, .10], n: [.95, .18, .1], L: [.58], f: [.17, .12], b: [0], k: [1.3, 1.3], q: [0, 0] }, KEYS4 = ['p', 'c', 'h', 'l', 'r', 'd', 'n', 'L', 'f', 'b', 'k', 'q'];
const OPOR = {
  nad: { ...Q0, p: [0, .40, -.06], c: [-.45, 0, 0], h: [-.4, 0], l: [-.42, 1.0, .18], r: [.42, 1.02, .14] },
  wbity: { ...Q0, p: [0, .31, -.06], c: [.95, 0, .04], h: [-.35, 0], l: [-.27, .05, .45], r: [.27, .05, .45] },
  ciagnie: { ...Q0, p: [0, .40, -.16], c: [1.22, .05, -.05], h: [-1.0, .1], l: [-.27, .05, .6], r: [.27, .05, .6] },
  wyrwany: { ...Q0, p: [0, .48, 0], c: [-.9, .15, .1], h: [-.6, 0], l: [-.50, .35, .55], r: [.46, .50, .60], k: [1.5, 1.5] },
  lot: { ...Q0, p: [0, .48, 0], c: [-.35, -.3, -.2], h: [-.2, 0], l: [-.46, .62, .52], r: [.40, .84, .50], k: [1.6, 1.6] },
};
const OLB = {
  wstaje: { ...Q0, p: [0, .42, 0], c: [.75, .1, 0], h: [.6, 0], l: [-.40, .30, .10], r: [.40, .30, .10], k: [1.2, 1.2] },
  stoi: { ...Q0, p: [0, .50, 0], c: [.05, 0, 0], h: [.12, 0], l: [-.52, .46, .10], r: [.52, .50, .10], k: [1.35, 1.35] },
  zamach: { ...Q0, p: [-.02, .50, -.03], c: [-.15, .45, -.08], h: [.1, -.3], l: [-.54, .44, .12], r: [.60, .86, -.10], k: [1.35, 1.5] },
  siega: { ...Q0, p: [.02, .49, .06], c: [.32, -.35, .06], h: [.10, .2], l: [-.58, .50, .05], r: [.17, .52, .60], k: [1.4, 1.4] },
};
/** Korzenie: skąd z placu [d, r] i do której kości; pierwsze sześć pęka przy szarpnięciach, resztę tnie mag. */
const KORZENIE = [[-1.5, 4.6, 2], [-.6, -4.8, 5], [-2.6, 2.6, 7], [-2.2, -3.0, 6], [.8, 5.6, 1], [.6, -5.4, 4], [-1.2, 1.2, 2], [-1.8, -1.2, 5], [-.2, 3.2, 1], [.2, -3.4, 4], [-3.0, .2, 7]];
