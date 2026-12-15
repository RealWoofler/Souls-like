import * as THREE from 'three';
import { shared } from './fx.js?v=55cc4fed';
import { toon } from './toon.js?v=55cc4fed';

/**
 * Ruch skrzydła liczony na karcie graficznej. W uv modelu jest zapisane, do którego palca należy punkt (x) i jak daleko
 * leży od nadgarstka (y), więc palce składają się jak wachlarz, a błona między nimi sama się marszczy.
 */
const FOLD = `
  uniform float uFold, uElbow, uTip, uLag, uT;
  vec2 turn(vec2 p){ float a = -uFold * uv.x * 1.25, c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec3 wing(vec3 p){
    const vec2 WRIST = vec2(.98, 1.02);
    if (uv.x > 0.) p.xy = WRIST + turn(p.xy - WRIST);
    float loose = sin(uv.x * 12.566); // 0 na palcach, najwięcej w środku błony
    // końce palców gną się z opóźnieniem, dolne palce później niż górne
    p.z += uv.y * uv.y * mix(uLag, uTip, uv.x) * step(.001, uv.x) + loose * loose * uv.y * ((.03 + .05 * max(0., uFold)) * sin(uT * 5. + uv.y * 7. + uv.x * 21.) + .22 * uTip);
    // skrzydło łamie się w łokciu
    float a = uElbow * smoothstep(.25, 1.15, p.x), c = cos(a), s = sin(a); vec2 d = p.xz - vec2(.40, .10);
    if (d.x > -.15) p.xz = vec2(.40, .10) + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
    return p;
  }`;
const { clamp, smoothstep } = THREE.MathUtils;
/** Spokojny lot; super atak i egzekucja podają tylko to, co ma być inaczej. */
const AIR = { open: 1, back: 0, lift: 0, amp: 1, rate: 1.3, size: .76 };

/** Błona: ciemna skóra z żyłami, po których pulsuje żar, z wypalonymi dziurami i poszarpanym brzegiem. */
const SKIN = `
  uniform float uT; varying vec2 vQ; varying vec3 vP;
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    float q = min(vQ.x * 4., 3.999), pane = floor(q), w = q - pane, v = vQ.y, mid = abs(w - .5) * 2.;
    // brzeg: strzępy i kilka głębokich rozdarć
    float rag = .05 * n(vec2(q * 9., 3.)) + .035 * n(vec2(q * 31., 7.)), tear = pow(abs(sin(w * 9.4 + pane * 2.3)), 22.) * .30 * (1. - mid * mid);
    float left = 1. - rag - tear - v;
    // dziury
    float hole = n(vec2(q * 3.3 + 5., v * 5.5)) * .75 + n(vec2(q * 11., v * 17.)) * .25 - (.70 + .25 * smoothstep(.55, .15, v) + .2 * mid * mid);
    if (left < 0. || hole > 0.) discard;
    // żyły: jedna przez środek płata i odnogi od kości
    float wob = .10 * sin(v * 11. + pane * 4.) + .05 * sin(v * 27.), main_ = abs(w - .5 + wob) * 14.;
    float branch = abs(fract(v * 7. - mid * 1.9 + .25 * n(vec2(q * 6., v * 6.))) - .5) * 9. + mid * .6;
    float vein = 1. - smoothstep(.35, .75, min(main_, branch + .15));
    vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); float lit = abs(N.y) * .55 + abs(N.z) * .45;
    vec3 c = mix(vec3(.30, .018, .035), vec3(.030, .005, .020), smoothstep(.0, .95, v + .18 * n(vec2(q * 5., v * 9.))));
    c *= .55 + .45 * step(.38, lit) + .35 * step(.72, lit);
    c *= 1. - .55 * smoothstep(.72, 1., mid);                                              // cień przy kościach
    float dark = smoothstep(.5, .05, lit) + .5 * smoothstep(.6, 1., v);
    c *= 1. - .45 * smoothstep(1.05 - dark * .9, 1.3 - dark * .9, sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * .6)); // kreskowanie tuszem
    float pulse = pow(max(0., sin(v * 5. - uT * 3.2 + pane)), 5.);
    c = mix(c, vec3(.42, .02, .03) + vec3(1.9, .24, .07) * pulse, vein * (.75 - .5 * v));
    float burn = max(smoothstep(.030, .0, left), smoothstep(-.035, -.004, hole));          // tlący się brzeg
    c = mix(c, vec3(2.3, .30, .07) * (.55 + .45 * sin(uT * 6. + q * 20. + v * 30.)), burn);
    gl_FragColor = vec4(c, 1.);
  }`;

/** Demoniczna postać maga na czas super ataku: skrzydła z kości, błony i piór oraz ostrze, które zamienia kostur w kosę (modele/skrzydla.py). */
export class Demon {
  constructor(G) {
    const { player, models, world } = G;
    this.G = G; this.k = 0; this.prev = new THREE.Vector3(); this.v = new THREE.Vector3();
    const glow = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .34, .14) }), ink = (color) => toon({ color, hatch: true, side: THREE.DoubleSide });
    const looks = { bone: () => ink(0xa89c86), gold: () => ink(0xd99a34), pioro: () => ink(0x2b2842), pioroJ: () => ink(0x4a4568), stal: () => ink(0x2a2436), zar: glow };
    this.blade = new THREE.Group();
    const wing = models.skrzydla.children.filter((o) => o.name.startsWith('wing'));
    for (const o of models.skrzydla.children.filter((q) => !wing.includes(q))) { o.material = looks[o.material.name](); o.frustumCulled = false; this.blade.add(o); }
    // każde skrzydło ma własne sprężyny i własne ustawienia, więc nie ruszają się jak odbicia w lustrze
    this.wings = [-1, 1].map((s) => {
      const hinge = new THREE.Group(), g = new THREE.Group(), u = { uFold: { value: 1 }, uElbow: { value: 0 }, uTip: { value: 0 }, uLag: { value: 0 }, uT: { value: 0 } };
      for (const o of wing) {
        const name = o.material.name, m = new THREE.Mesh(o.geometry, name === 'blona' ? new THREE.ShaderMaterial({
          side: THREE.DoubleSide, uniforms: u, fragmentShader: SKIN,
          vertexShader: `${FOLD} varying vec2 vQ; varying vec3 vP; void main(){ vQ = uv; vec4 p = modelViewMatrix * vec4(wing(position), 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
        }) : this.bend(looks[name](), name, u));
        m.frustumCulled = false; g.add(m);
      }
      g.scale.x = s; hinge.add(g); hinge.position.set(s * .07, .26, .17);
      player.torso.add(hinge);
      return { s, hinge, u, sweep: { x: 0, v: 0 }, lift: { x: 0, v: 0 }, fold: { x: 1, v: 0 }, elbow: { x: 0, v: 0 }, tip: { x: 0, v: 0 }, lag: { x: 0, v: 0 } };
    });
    this.blade.position.set(0, 1.0, 0); this.blade.rotation.y = Math.PI / 2; // ostrze wystaje przed kostur
    player.staff.add(this.blade);
    this.show(1); world.renderer.compile(G.scene, G.camera); // żeby pierwsza przemiana nie zacięła gry
    this.show(0);
  }

  /** Dokłada składanie skrzydła do zwykłego materiału. */
  bend(m, name, u) {
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FOLD}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  if (uv.x > 0.) objectNormal.xy = turn(objectNormal.xy);')
        .replace('#include <begin_vertex>', 'vec3 transformed = wing(position);');
    };
    m.customProgramCacheKey = () => `skrzydlo-${name === 'zar' ? 'zar' : 'tusz'}`;
    return m;
  }

  /** Pokazuje (1) albo chowa (0) skrzydła od razu, bez ruchu. */
  show(k) {
    this.k = k; this.phase = 0; this.bob = 0; this.fresh = true; this.blade.rotation.y = Math.PI / 2;
    for (const w of this.wings) {
      for (const q of [w.sweep, w.lift, w.elbow, w.tip, w.lag]) q.x = q.v = 0;
      w.sweep.x = .8; w.lift.x = -.2; w.fold.x = 1; w.fold.v = 0; w.hinge.visible = k > 0;
    }
    this.blade.visible = k > 0; this.blade.scale.setScalar(Math.max(.01, k));
  }

  /**
   * Lot. k 0..1: skrzydła wyrastają złożone i otulają maga, potem się rozkładają. Reszta to cel, do którego ciągną sprężyny:
   * open = rozłożenie, back = położenie za plecami, lift = uniesienie, amp i rate = siła i tempo machania.
   * Do tego same reagują na pęd: w szybkim locie kładą się do tyłu, w spadaniu idą w górę, w zakręcie jedno wyprzedza drugie.
   */
  fly(dt, k, want = {}) {
    const { player, time } = this.G, o = { ...AIR, ...want }, grow = smoothstep(k, 0, .4), out = smoothstep(k, .3, 1);
    this.k = k; this.blade.visible = k > .01; this.blade.scale.setScalar(Math.max(.01, grow));
    for (const w of this.wings) w.hinge.visible = k > .01;
    if (this.fresh) { this.fresh = false; this.prev.copy(player.pos); this.face = player.face; this.v.set(0, 0, 0); this.turn = 0; }
    if (!dt) return;

    // pęd maga w jego własnym układzie: do przodu, w prawo, w górę
    const e = 1 - Math.exp(-14 * dt), d = player.pos.clone().sub(this.prev).divideScalar(dt).clampLength(0, 45), dir = player.face - this.face;
    this.prev.copy(player.pos); this.face = player.face; this.v.lerp(d, e);
    this.turn += (clamp(Math.atan2(Math.sin(dir), Math.cos(dir)) / dt, -9, 9) - this.turn) * e;
    const sn = Math.sin(player.face), cs = Math.cos(player.face), ahead = -(this.v.x * sn + this.v.z * cs), side = this.v.x * cs - this.v.z * sn, up = this.v.y;

    this.phase += dt * o.rate * 6.283;
    const steps = Math.ceil(dt / .006), h = dt / steps;
    const pull = (q, to, speed, damp) => { for (let i = 0; i < steps; i++) { q.v += (speed * speed * (to - q.x) - 2 * damp * speed * q.v) * h; q.x += q.v * h; } };
    for (const w of this.wings) {
      const p = this.phase + w.s * .10, a = p + .45 * Math.sin(p), beat = Math.sin(a) * o.amp, rise = Math.max(0, Math.cos(a)) * o.amp; // w dół szybko i szeroko, w górę wolniej i z podkurczonym skrzydłem
      pull(w.sweep, -.08 - o.back + .85 * (1 - out) - clamp(ahead / 26, -.35, .75) - .46 * beat - w.s * this.turn * .05, 13, .6);
      pull(w.lift, .12 + o.lift - .32 * (1 - out) - clamp(up / 22, -.45, .6) + .34 * beat - w.s * clamp(side / 30, -.4, .4), 12, .55);
      pull(w.fold, 1 - out * o.open + .30 * rise + clamp(ahead / 70, 0, .3), 15, .7);
      pull(w.elbow, .12 + .55 * rise + .35 * (1 - o.open) + .25 * o.back, 12, .6);
      pull(w.tip, clamp(w.sweep.v * .11 - w.lift.v * .03, -.75, .75), 16, .45);
      pull(w.lag, clamp(w.sweep.v * .13, -.8, .8), 9, .4);
      const u = w.u; u.uFold.value = clamp(w.fold.x, -.14, 1.15); u.uElbow.value = clamp(w.elbow.x, -.3, 1.3); u.uTip.value = w.tip.x; u.uLag.value = w.lag.x; u.uT.value = time;
      w.hinge.scale.setScalar(Math.max(.01, grow) * o.size); w.hinge.rotation.set(clamp(-up / 60, -.2, .2), w.s * w.sweep.x, w.s * w.lift.x);
    }
    this.bob += (-Math.sin(this.phase - .9) * o.amp - this.bob) * (1 - Math.exp(-10 * dt)); // ciało unosi się po każdym uderzeniu skrzydeł
  }

  /** Jedno mocne machnięcie. */
  beat(f = 1) { for (const w of this.wings) { w.sweep.v -= 11 * f; w.lift.v += 6 * f; w.fold.v -= 6 * f; } }

  /** Smuga ciągnąca się za ostrzem: czarny środek, rozżarzony brzeg. Wołane co klatkę; on = czy ostrze właśnie tnie. */
  trail(dt, on) {
    const N = 26, SUB = 4, rows = (N - 1) * SUB + 1;
    if (!this.ribbon) {
      const g = new THREE.BufferGeometry(), uv = [], ix = [];
      for (let i = 0; i < rows; i++) { uv.push(i / (rows - 1), 0, i / (rows - 1), 1); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * 6), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      this.ribbon = new THREE.Mesh(g, new THREE.ShaderMaterial({
        side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uLen: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uLen; varying vec2 vUv;
          void main(){
            float a = vUv.x / max(.01, uLen), w = 1. - a; if (a > 1.) discard;
            float in_ = a * .9 + .05 * sin(vUv.x * 60.), v = vUv.y; // smuga zwęża się ku końcowi ostrza
            if (v < in_) discard;
            float e = (v - in_) / max(.02, 1. - in_);
            vec3 c = v > .95 - .06 * w ? vec3(3.2, 1.3, .55) : e < .10 ? vec3(2.4, .22, .10) : e > .62 ? vec3(1.1, .05, .05) : vec3(.015, .0, .012);
            gl_FragColor = vec4(c, 1.);
          }`,
      }));
      this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 4; this.G.scene.add(this.ribbon); this.path = [];
    }
    const P = this.path;
    if (on) {
      this.blade.updateWorldMatrix(true, false);
      P.unshift([this.blade.localToWorld(new THREE.Vector3(.1, .1, 0)), this.blade.localToWorld(new THREE.Vector3(1.28, -.36, 0)), 0]);
    }
    for (const p of P) p[2] += dt;
    while (P.length > N || P.length && P[P.length - 1][2] > .26) P.pop();
    this.ribbon.visible = P.length > 2;
    if (P.length < 3) return;
    const a = this.ribbon.geometry.attributes.position, last = P.length - 1;
    for (let i = 0; i < rows; i++) {
      const f = Math.min(i / SUB, last), j = Math.min(Math.floor(f), last - 1), k = f - j, q = (n) => P[clamp(n, 0, last)];
      for (let s = 0; s < 2; s++) {
        const [p0, p1, p2, p3] = [q(j - 1)[s], q(j)[s], q(j + 1)[s], q(j + 2)[s]], c = ['x', 'y', 'z'].map((o) => .5 * (2 * p1[o] + (p2[o] - p0[o]) * k + (2 * p0[o] - 5 * p1[o] + 4 * p2[o] - p3[o]) * k * k + (3 * p1[o] - p0[o] - 3 * p2[o] + p3[o]) * k ** 3));
        a.setXYZ(i * 2 + s, ...c);
      }
    }
    a.needsUpdate = true; this.ribbon.material.uniforms.uLen.value = last * SUB / (rows - 1);
  }
  /** Chowa smugę od razu. */
  wipe() { if (this.ribbon) { this.path.length = 0; this.ribbon.visible = false; } }

  /** Garść czarnych piór, które odrywają się od skrzydeł i powoli opadają. */
  molt(n = 12) {
    const { fx, player } = this.G, s = new THREE.Shape();
    s.moveTo(0, -.2); s.quadraticCurveTo(.075, -.02, .02, .2); s.lineTo(0, .17); s.quadraticCurveTo(-.06, 0, 0, -.2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(shared('pioro', () => new THREE.ShapeGeometry(s, 6)), new THREE.MeshBasicMaterial({ color: new THREE.Color(.018, .012, .035), side: THREE.DoubleSide }));
      const p = player.center.clone().add(new THREE.Vector3((Math.random() - .5) * 4.4, .4 + Math.random() * 1.8, (Math.random() - .5) * 4.4)), a = Math.random() * 6, v = new THREE.Vector3((Math.random() - .5) * 3, 1 + Math.random() * 2, (Math.random() - .5) * 3), size = .7 + Math.random() * .8;
      fx.mesh(m, 3 + Math.random() * 1.5, (k, dt, o, e) => {
        v.multiplyScalar(Math.exp(-1.6 * dt)); v.y -= 1.5 * dt; p.addScaledVector(v, dt); if (p.y < .05) p.y = .05;
        o.position.copy(p); o.position.x += Math.sin(e.t * 2.4 + a) * .25; o.rotation.set(Math.sin(e.t * 2.4 + a) * .9, a + e.t, e.t * 1.3 + a); o.scale.setScalar(size * Math.min(1, (1 - k) * 4));
      });
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();

/** Rana w powietrzu wzdłuż a→b: czarny środek, poszarpany rozżarzony brzeg. Zawsze bokiem do kamery i zawsze widoczna. */
export function gash(a, b, width, hot) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, width, 1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    uniforms: { uFrom: { value: 0 }, uTo: { value: 1 }, uW: { value: 1 }, uS: { value: Math.random() * 9 }, uC: { value: new THREE.Color(...hot) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uFrom, uTo, uW, uS; uniform vec3 uC; varying vec2 vUv;
      void main(){
        float u = (vUv.x - uFrom) / max(.001, uTo - uFrom);
        if (u < 0. || u > 1.) discard;
        float w = pow(sin(3.1416 * u), .7) * uW;
        w *= 1. + .12 * sin(vUv.x * 38. + uS) + .06 * sin(vUv.x * 97. + uS * 3.);
        float d = abs(vUv.y - .5 + .06 * (4. * (vUv.x - .5) * (vUv.x - .5) - .5)) * 2. / max(.001, w);
        if (d > 1.) discard;
        vec3 c = d < .66 ? vec3(.01,.0,.015) : d < .76 ? vec3(2.4,.7,.35) : uC * .5;
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  m.renderOrder = 5; m.frustumCulled = false;
  m.userData.face = (cam) => {
    X.copy(b).sub(a).normalize(); Z.copy(cam.position).sub(m.position); Z.addScaledVector(X, -Z.dot(X)).normalize();
    if (Z.lengthSq() < .5) Z.copy(UP);
    m.quaternion.setFromRotationMatrix(M.makeBasis(X, Y.crossVectors(Z, X), Z));
  };
  m.position.copy(a).lerp(b, .5);
  return m;
}
