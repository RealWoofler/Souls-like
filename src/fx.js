import * as THREE from 'three';

const MAX = 5000;
const tmp = new THREE.Vector3();
const kept = new Map();

/** Siatka wspólna dla wszystkich efektów danego rodzaju: powstaje raz i nigdy nie jest zwalniana, więc częste efekty nie tworzą co chwilę nowej. */
export function shared(key, make) {
  let g = kept.get(key);
  if (!g) { g = make(); g.userData.keep = true; kept.set(key, g); }
  return g;
}

/** Cząsteczki, fale, błyski, pioruny i znaczniki na ziemi. Kolory > 1 świecą (bloom). */
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.trauma = 0;
    this.effects = [];
    this.parts = [];

    const g = this.geo = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['aColor', 3], ['aSize', 1]]) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage));
    }
    g.setDrawRange(0, 0);
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 700 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC;
        void main(){ vC=aColor; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aSize*uScale/max(-m.z,.1),160.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(.8,.7,d)*.45+smoothstep(.45,.36,d)*.55; gl_FragColor=vec4(vC*a,a); }',
    }));
    pts.frustumCulled = false;
    scene.add(pts);

    // stała pula świateł: zmiana ich liczby wymuszałaby rekompilację shaderów
    this.lights = Array.from({ length: 4 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 45, 1.6);
      scene.add(l);
      return { l, t: 0, d: 1, i: 0 };
    });
  }

  burst(pos, { n = 20, color = [1, 1, 1], speed = 6, size = .35, life = .6, gravity = 0, drag = 2, up = 0, spread = 0 } = {}) {
    for (let i = 0; i < n && this.parts.length < MAX; i++) {
      tmp.randomDirection().multiplyScalar(speed * (.3 + Math.random() * .7));
      this.parts.push({
        x: pos.x + (Math.random() - .5) * spread, y: pos.y + (Math.random() - .5) * spread, z: pos.z + (Math.random() - .5) * spread,
        vx: tmp.x, vy: tmp.y + up, vz: tmp.z,
        c: color, s: size * (.5 + Math.random() * .8), l: life * (.5 + Math.random() * .5), t: 0, g: gravity, d: drag,
      });
    }
  }

  light(pos, color, intensity, dur = .4) {
    const s = this.lights.reduce((a, b) => (a.l.intensity <= b.l.intensity ? a : b));
    s.l.position.copy(pos); s.l.color.set(color); s.i = s.l.intensity = intensity; s.t = 0; s.d = dur;
  }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  /** Dodaje obiekt sterowany funkcją step(k 0..1, dt, obj, efekt); fx.remove(efekt) kończy go wcześniej. Sprząta geometrię (poza wspólną) i materiał. */
  mesh(obj, dur, step) {
    this.scene.add(obj);
    const e = { obj, dur, t: 0, step };
    this.effects.push(e);
    step?.(0, 0, obj, e);
    return e;
  }

  remove(e) { if (e) e.dead = true; }

  ring(pos, color, r, dur = .5, y = .12) {
    const m = new THREE.Mesh(
      shared('pierscien', () => new THREE.RingGeometry(.82, 1, 64).rotateX(-Math.PI / 2)),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    m.position.set(pos.x, y, pos.z);
    this.mesh(m, dur, (k) => { m.scale.setScalar(.1 + r * (1 - (1 - k) ** 3)); m.material.opacity = 1 - k; });
  }

  sphere(pos, color, r, dur = .35) {
    const m = new THREE.Mesh(
      shared('kula', () => new THREE.SphereGeometry(1, 24, 16)),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    m.position.copy(pos);
    this.mesh(m, dur, (k) => { m.scale.setScalar(.1 + r * (1 - (1 - k) ** 3)); m.material.opacity = (1 - k) * .8; });
  }

  lightning(a, b, color, dur = .35, width = .07, live = null) { // live: początek pioruna, który się rusza (kamień kostura)
    const from = a.clone(), to = b.clone(), len = from.distanceTo(to);
    const build = () => {
      const n = Math.max(3, Math.round(len / 1.1)), pts = [];
      for (let i = 0; i <= n; i++) {
        const p = from.clone().lerp(to, i / n);
        if (i && i < n) p.add(tmp.randomDirection().multiplyScalar(Math.min(.8, len * .07) * (.4 + Math.random())));
        pts.push(p);
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .05), n * 3, width, 4);
    };
    const m = new THREE.Mesh(build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    let next = .05;
    this.mesh(m, dur, (k) => {
      if (k * dur > next) { next += .05; live?.(from); m.geometry.dispose(); m.geometry = build(); }
      m.material.opacity = 1 - k * k;
    });
  }

  /** Znacznik ataku: wypełnia się do krawędzi w chwili uderzenia. hold = ile jeszcze trwa przelot wzdłuż pasa: wtedy pas znika dopiero za atakującym. */
  telegraph(pos, { path = null, r = 0, inner = 0, w = 0, len = 0, angle = 0, dur = 1, color = [1.5, .16, .1], clears = false, hold = 0, arc = 0 }) { // arc: połowa kąta wycinka koła (0 = całe koło)
    const geo = path ? lane(path, w) : r ? new THREE.PlaneGeometry(r * 2, r * 2) : new THREE.PlaneGeometry(w, len).translate(0, -len / 2, 0);
    const m = new THREE.Mesh(path ? geo : geo.rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: path ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: { uK: { value: 0 }, uH: { value: 0 }, uC: { value: new THREE.Color(...color) }, uCircle: { value: r ? 1 : 0 }, uI: { value: inner }, uG: { value: clears ? 1 : 0 }, uA: { value: arc || 9 } }, // clears: to, co już przeszło, znika z podłogi, bo tam jest bezpiecznie
      vertexShader: 'varying vec2 vUv, vW; void main(){ vUv=uv; vW=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uK, uH, uCircle, uI, uG, uA; uniform vec3 uC; varying vec2 vUv, vW;
        void main(){
          if (dot(vW, vW) > 912.) discard; // nie wystaje poza krawędź areny
          float d, f;
          if (uCircle > .5) { d = length(vUv-.5)*2.; float a = abs(atan(vUv.x-.5, .5-vUv.y)); if (d>1. || d<uI || a>uA) discard; f = step((d-uI)/(1.-uI), uK); d = max(max(smoothstep(.9,.97,d), uI>0. ? 1.-smoothstep(uI,uI+.02,d) : 0.), uA < 4. ? smoothstep(uA-.05, uA-.01, a) : 0.); }
          else { if (1.-vUv.y < uH) discard; f = step(1.-vUv.y, uK); if (uG * f > .5) discard; d = smoothstep(.88,.97,abs(vUv.x-.5)*2.); }
          gl_FragColor = vec4(uC, .14 + f*.24 + d*.7);
        }`,
    }));
    m.position.set(pos.x, .06 + Math.random() * .03, pos.z);
    m.rotation.y = angle;
    return this.mesh(m, dur + hold, (k, dt, o, e) => { const u = m.material.uniforms, t = e?.t || 0; u.uK.value = Math.min(1, t / dur); u.uH.value = t > dur && e.dur > dur ? (t - dur) / (e.dur - dur) : 0; });
  }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    for (const s of this.lights) { s.t += dt; s.l.intensity = s.i * Math.max(0, 1 - s.t / s.d) ** 2; }

    const fx = this.effects;
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      e.t += dt;
      if (!e.dead) e.step?.(Math.min(e.t / e.dur, 1), dt, e.obj, e);
      if (e.dead || e.t >= e.dur) { this.dispose(e.obj); fx.splice(i, 1); }
    }

    const P = this.parts, a = this.geo.attributes;
    const pos = a.position.array, col = a.aColor.array, size = a.aSize.array;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.t += dt;
      if (p.t >= p.l) { P[i] = P[P.length - 1]; P.pop(); i--; continue; }
      const f = Math.exp(-p.d * dt);
      p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.g && p.y < .05 && p.vy < 0) { p.y = .05; p.vy *= -.35; }
      const k = 1 - p.t / p.l;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = p.c[0] * k; col[i * 3 + 1] = p.c[1] * k; col[i * 3 + 2] = p.c[2] * k;
      size[i] = p.s * (.4 + .6 * k);
    }
    this.geo.setDrawRange(0, P.length);
    for (const k in a) a[k].needsUpdate = true;
  }

  dispose(obj) {
    this.scene.remove(obj);
    obj.traverse((o) => { if (o.geometry && !o.userData.shared) { if (!o.geometry.userData.keep) o.geometry.dispose(); o.material.dispose(); } });
  }

  clear() {
    for (const e of this.effects) this.dispose(e.obj);
    this.effects.length = this.parts.length = 0;
    for (const s of this.lights) s.i = s.l.intensity = 0;
    this.trauma = 0;
  }
}

/** Zakrzywiony pas na ziemi wzdłuż punktów P; uv układa się tak jak w prostym. */
export function lane(P, w) {
  const n = P.length, pos = [], uv = [], idx = [];
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = (b.z - a.z) / l * w / 2, z = -(b.x - a.x) / l * w / 2, v = 1 - i / (n - 1);
    pos.push(p.x - x, 0, p.z - z, p.x + x, 0, p.z + z); uv.push(0, v, 1, v); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
