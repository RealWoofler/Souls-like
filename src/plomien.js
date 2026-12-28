import * as THREE from 'three';

/**
 * Ogień maga: z czego jest zrobiony. Bucha z karku (ogien.js), żyje na klindze (Aura, niżej), a w ciosach, strzałach i zrywie jest bronią (rysy.js, pociski.js, rift.js).
 * To nie jest rysunek płomienia, tylko bryła: kilkanaście warstw ustawionych do kamery przecina wirujący szum 3D, więc ogień ma prawdziwą głębię, chowa się za ciałem i obejmuje klingę.
 * Ciemne wnętrze, żar u podstawy, rwące się języki i strzępy u góry; brzeg nigdy nie jest równą kreską.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), { clamp, lerp, smoothstep: sm } = THREE.MathUtils, num = (v = 0) => ({ value: v });

// ---------- szum 3D: dwa niezależne kanały, powtarza się co 16 komórek
let NOISE = null;
export function noise() {
  if (NOISE) return NOISE; const n = 64, C = 16, data = new Uint8Array(n * n * n * 2); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const fade = Float32Array.from({ length: 4 }, (_, i) => { const f = i / 4; return f * f * f * (f * (f * 6 - 15) + 10); });
  for (let ch = 0; ch < 2; ch++) {
    const g = new Float32Array(C ** 3 * 3); for (let i = 0; i < C ** 3; i++) { const z = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - z * z); g[i * 3] = Math.cos(a) * r; g[i * 3 + 1] = Math.sin(a) * r; g[i * 3 + 2] = z; }
    const at = (x, y, z, dx, dy, dz) => { const i = ((x % C) + (y % C) * C + (z % C) * C * C) * 3; return g[i] * dx + g[i + 1] * dy + g[i + 2] * dz; };
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = x >> 2, Y = y >> 2, Z = z >> 2, a = (x & 3) / 4, b = (y & 3) / 4, c = (z & 3) / 4, u = fade[x & 3], v = fade[y & 3], w = fade[z & 3];
      const p = (j, k) => lerp(at(X, Y + j, Z + k, a, b - j, c - k), at(X + 1, Y + j, Z + k, a - 1, b - j, c - k), u);
      data[(x + (y + z * n) * n) * 2 + ch] = clamp(Math.round((lerp(lerp(p(0, 0), p(1, 0), v), lerp(p(0, 1), p(1, 1), v), w) * .72 + .5) * 255), 0, 255);
    }
  }
  const t = NOISE = new THREE.Data3DTexture(data, n, n, n); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export const GL = `precision highp sampler3D; uniform sampler3D uN; uniform float uT, uHeat, uWild; uniform vec3 uCol;
  vec2 N(vec3 p){ return (texture(uN, p * .0625).rg - .5) * 2.6; }
  float ss(float a, float b, float x){ return smoothstep(a, b, x); }
  /* próbka przesunięta w głąb o kawałek warstwy, inny w każdym pikselu: warstwy nie rysują się jak żebra */
  vec3 deeper(vec3 p, vec3 see){ return p + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * see * .55; }`;
/**
 * Barwa i gęstość w jednym punkcie ognia. f: jak głęboko w płomieniu (0 = brzeg), t: droga od źródła do czubka 0-1, n2, n3: średni i drobny szum, heat: żar źródła 0-1.
 * Brzeg nigdy nie jest równą kreską: świeci tylko tam, gdzie płomień jest cienki i akurat się rwie.
 */
export const LOOK = (hot = 'uCol * 1.05 + vec3(.50, .34, .50)') => `${hot === 'uHot' ? 'uniform vec3 uHot;' : ''}
  vec4 look(float f, float t, float n2, float n3, float heat){
    vec3 deep = vec3(.007, .002, .018), mid = uCol * vec3(.22, .09, .32), rim = uCol * vec3(1.00, .68, 1.12), hot = ${hot};
    float n = n2 * .62 + n3 * .62;
      float d = ss(.0, .11, f), thin = 1. - ss(.06, .34, f), lick = ss(.04, .62, n), vein = ss(.52, .95, lick) * (.35 + .65 * thin);
      vec3 c = mix(deep, mid, lick * .95); c = mix(c, rim * .62, thin * ss(.30, .95, lick) * (1. - .75 * ss(.20, .90, t))); c = mix(c, hot * .80, vein * vein * (.60 - .45 * t)); c = mix(c, hot, clamp(heat * (.02 + 1.05 * lick * lick), 0., 1.));
      return vec4(c * (1. + uHeat * .6), d * mix(9., 5., t));
  }`;
const OUT = 'float a = 1. - exp(-o.a * vStep); if (a < .004) discard; gl_FragColor = vec4(o.rgb * a, a); }';
/** Ogień kładzie się na obraz (barwa pomnożona przez krycie), a w alfie bufora zostawia ślad: tam soczewka (world.js) nie rysuje konturów z tła. */
export const NAKLADA = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export const bryla = (vs, fs, u) => new THREE.ShaderMaterial({ ...NAKLADA, uniforms: u, vertexShader: vs, fragmentShader: GL + LOOK() + fs });
export const layers = (n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => (i + .5) / n * 2 - 1), 1)); g.instanceCount = n; return g; };
export const free = (g, m, order = 3) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return o; };

/** Iskry: ostre drzazgi, które odrywają się od ognia i gasną; tor liczy karta graficzna. */
const SPARK_FS = 'varying vec3 vC; varying vec2 vQ; void main(){ float d = abs(vQ.x) + abs(vQ.y); if (d > 1.) discard; gl_FragColor = vec4(vC, 1.); }';
const sparks = (n) => { const g = layers(n), s = []; let k = 11; const R = () => (k = (k * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) s.push(R(), R(), R(), R()); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(s), 4)); return g; };
export const SHARD = 'vec3 t3 = normalize(q2 - p + 1e-5), e = normalize(cameraPosition - p), s3 = normalize(cross(t3, e) + 1e-5); float w = .0062 * (1. - k) * (.6 + aS.w); vQ = position.xy; p += s3 * position.x * w + t3 * position.y * w * (4. + 5. * aS.x); vC = (uCol * 1.7 + vec3(.35, .12, .35)) * (1. - .7 * k); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);';
export const drzazgi = (n, vs, u, order) => free(sparks(n), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: vs, fragmentShader: SPARK_FS }), order);
/** Gdzie stoi mag (sciety.js). Płomień, który znalazłby się między nim a kamerą, rzednie, więc postać widać w każdym ciosie. */
export const MAG = { value: V(0, -99, 0) };
/**
 * Ten sam ogień w płomieniach, które są bronią (rysy.js, pociski.js, rift.js). Każdy język to pas zwrócony do kamery, ale w środku jest bryłą: promień przechodzi przez kilka punktów w głębi.
 * plomien(r, t, len, prof, er, wild, heat, sd): r: w poprzek, liczone w grubościach, t: od korzenia do czubka 0-1, len: długość w grubościach, prof: promień w tym miejscu, er: ile już się wypaliło, sd: los.
 * oslona(p): 1, a przed magiem mniej.
 */
export const JEZYK = LOOK('uHot') + `
  uniform vec3 uMag;
  float oslona(vec3 p){ vec2 e = p.xz - cameraPosition.xz, m = uMag.xz - cameraPosition.xz; float le = length(e), lm = length(m); if (le > lm - .15) return 1.; float side = abs(e.x * m.y - e.y * m.x) / max(le, .01), y = cameraPosition.y + (p.y - cameraPosition.y) * lm / max(le, .01) - uMag.y; return 1. - .86 * (1. - ss(.30, .72, side)) * ss(-.25, .1, y) * (1. - ss(2.2, 2.7, y)); }
  vec4 plomien(float r, float t, float len, float prof, float er, float wild, float heat, float sd){
    vec4 o = vec4(0.); float y = t * len, T = uT; vec2 b = N(vec3(r * .55 + sd * 9., y * .40 - T * 2.6, sd * 14.)) * (.10 + .95 * t) * wild; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    for (int i = 0; i < KROKI; i++) {
      vec2 q = vec2(r, 1.05 - 2.1 * (float(i) + .38 + .24 * j) / float(KROKI)) + b; float n2 = N(vec3(q * 1.35 + sd * 11., y * .30 - T * 4.2)).r, n3 = N(vec3(q * 3.3 + sd * 5., y * .56 - T * 7.)).g, f = prof - length(q) + (n2 * .80 + n3 * .62) * (.26 + .80 * t) * wild - er;
      if (f > 0.) { vec4 c = look(f, t, n2, n3, heat); float a = (1. - exp(-c.a * 2.1 / float(KROKI))) * (1. - o.a); o += vec4(c.rgb * a, a); if (o.a > .96) break; }
    }
    return o; }`;
/** Światło ognia na stroju (sciety.js): [kark, ostrze], położenie w świecie i barwa. */
export const ZAR_W = [V(), V()], ZAR_C = [V(), V()];

// ============================================================ ostrze
const HIGH = .50, WIDE = .095, LAYERS = 18, A = V(), B = V();
/** Ogień wychodzi z całej klingi i idzie w stronę uF0 (rękojeść) i uF1 (sztych): w górę, a w ruchu za ostrzem. Długość tych strzałek to wysokość płomieni. */
const BLADE_VS = `attribute float aI; uniform vec3 uA, uB, uF0, uF1; uniform float uH, uW, uN2; varying vec3 vP; varying float vStep;
  void main(){ vec3 c = uB - uA, F = (length(uF0) > length(uF1) ? uF0 : uF1) * uH, m = (uA + uB) * .5 + (uF0 + uF1) * .25 * uH, e = normalize(cameraPosition - m), A = c - e * dot(c, e); if (length(A) < .1) A = F - e * dot(F, e); if (length(A) < .02) A = vec3(0., 1., 0.); A = normalize(A - e * dot(A, e)); vec3 S = cross(e, A);
    float pad = uW * 2.2 + .22, a = (abs(dot(c, A)) + abs(dot(F, A))) * .5 + pad, s = (abs(dot(c, S)) + abs(dot(F, S))) * .5 + pad, z = (abs(dot(c, e)) + abs(dot(F, e))) * .5 + uW * 1.8 + .06;
    vec3 p = m + S * position.x * s + A * position.y * a + e * aI * z; vP = p; vStep = 2. * z / uN2 / (uW * 1.6); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const BLADE_FS = `varying vec3 vP; varying float vStep; uniform vec3 uA, uB, uF0, uF1; uniform float uH, uW, uK, uFloor;
  void main(){ vec3 P = deeper(vP, normalize(vP - cameraPosition) * vStep * uW * 1.6), c = uB - uA, q = P - uA; float L = length(c); vec3 D = c / L; float al = dot(q, D), s0 = clamp(al / L, 0., 1.); vec3 F = mix(uF0, uF1, s0 * s0), Fp = F - D * dot(F, D); float fl = length(Fp); vec3 E = Fp / max(fl, 1e-3); fl = max(fl, .62); vec3 Nn = cross(D, E); float r = dot(q, E), n = dot(q, Nn);
    float up = max(r, 0.), s = (al - up * dot(F, D) / max(fl, .45)) / L, h = uH * fl * (.55 + .75 * smoothstep(-.05, .75, s)) + uW * .6; // płomień ścina się wzdłuż klingi, gdy leży ona w stronę ognia
    vec3 b = vec3(s * L, r, n); vec2 n1 = N(vec3(b.x * 2.6, r * 3.2 - uT * 2.3, n * 3.)); b.x += n1.x * .10 * up / max(h, .05) * uWild; n += n1.y * (.012 + .16 * up) * uWild; s = b.x / L;
    float n2 = N(vec3(b.x * 6.5 + 3., r * 4.2 - uT * 3.6, n * 7.)).r, n3 = N(vec3(b.x * 14. + 7., r * 8. - uT * 6.2, n * 15.)).g, t = up / h, w = uW * (1.15 - .55 * smoothstep(.1, 1., t));
    float d = 1. - length(vec2(n / w, (r > 0. ? r / h : r / (uW * .55)))), f = d * .75 + (n2 * .62 + n3 * .32) * (.35 + .75 * t) - .16 - .30 * t; f -= 3. * (smoothstep(0., .10, -s) + smoothstep(1., 1.07, s)); // poza klingą ognia nie ma
    { vec2 g = (P.xz - uB.xz) / .34; float y = P.y - uFloor, lick = N(vec3(P.xz * 9., y * 3. - uT * 3.4)).r, fg = (1. - length(g * .85 + vec2(n2, lick) * .5)) * .62 - y / .24 + lick * .60 - .10; f = max(f, min(fg, .6) * step(0., y) * smoothstep(.55, .12, uB.y - uFloor)); } // sztych liże posadzkę
    f *= uK; if (f < .012) discard; vec3 ray = normalize(P - cameraPosition), wn = cross(ray, D); float blade = abs(dot(P - uA, wn)) / max(length(wn), .05); /* jak daleko od klingi widać ten punkt na ekranie */ vec4 o = look(f, clamp(t, 0., 1.), n2, n3, exp(-t * 7.) * .42 * smoothstep(-.1, .3, n3 + .25)); o.a *= mix(.10, 1., max(smoothstep(.030, .075, blade), smoothstep(.98, 1.08, al / L))); // przed samą stalą ogień jest rzadki, więc klingę widać
    ${OUT}`;
const BLADE_SPARK = `attribute vec4 aS; uniform vec3 uA, uB, uF0, uF1, uCol; uniform float uH, uT; varying vec3 vC; varying vec2 vQ;
  vec3 at(float k){ float s = .15 + aS.x * .85; return mix(uA, uB, s) + mix(uF0, uF1, s) * uH * k * (1.4 + aS.z * 1.6) + vec3(sin(uT * 4. + aS.w * 20. + k * 9.), .5, cos(uT * 3.1 + aS.z * 20. + k * 8.)) * .09 * k; }
  void main(){ float k = fract(aS.w + uT * (.5 + aS.y * .5)); vec3 p = at(k), q2 = at(k + .02); ${SHARD} }`;

/** Ogień na klindze: w spoczynku rwie się ku górze i liże posadzkę, w biegu ciągnie się za ostrzem, w ciosie wybucha, a z rangą Rytmu walki rośnie. */
export class Aura {
  constructor() {
    this.T = 5; this.k = this.burst = this.rank = this.heat = 0; this.va = V(); this.vb = V(); this.a = V(); this.b = V(); this.fresh = true;
    const u = this.u = { uN: num(noise()), uT: num(), uHeat: num(), uWild: num(1), uCol: { value: V() }, uA: { value: V() }, uB: { value: V() }, uF0: { value: V() }, uF1: { value: V() }, uH: num(HIGH), uW: num(WIDE), uK: num(1), uFloor: num(0), uN2: num(LAYERS) };
    this.mesh = free(layers(LAYERS), bryla(BLADE_VS, BLADE_FS, u), 6); this.iskry = drzazgi(16, BLADE_SPARK, u, 6); for (const m of [this.mesh, this.iskry]) { m.userData.shared = true; m.visible = false; }
  }
  get on() { return this.mesh.visible; }
  hide() { this.mesh.visible = this.iskry.visible = false; this.fresh = true; ZAR_C[1].set(0, 0, 0); }
  /** p: mag po ułożeniu ciała w tej klatce, col: barwa ognia, tier: ranga Rytmu walki 0-6, hot: żar z ciosów (popis.js) 0-1. */
  update(dt, p, { col, tier = 0, hot = 0 }) {
    const { u } = this, scene = p.G.scene, sword = p.blade >= .4 && p.miecz.visible && p.body.visible;
    for (const m of [this.mesh, this.iskry]) if (m.parent !== scene) scene.add(m); // od razu na scenie, więc shader jest gotowy, zanim mag sięgnie po ostrze
    if (!sword || !p.mesh.visible) { if (sword) this.mesh.visible = this.iskry.visible = false; else this.hide(); return; } // w samym zrywie mag znika tylko na chwilę, więc ogień się nie rozpala od nowa
    this.mesh.visible = this.iskry.visible = true;
    const a = p.miecz.localToWorld(V(.02, .16, 0)), b = p.miecz.localToWorld(V(.02, 1.56, 0)), k = (r) => 1 - Math.exp(-r * dt);
    if (this.fresh || a.distanceTo(this.a) > 3) { this.va.set(0, 0, 0); this.vb.set(0, 0, 0); this.k = 0; this.burst = Math.max(this.burst, .6); this.fresh = false; } else if (dt) { this.va.lerp(A.copy(a).sub(this.a).divideScalar(dt).clampLength(0, 40), k(26)); this.vb.lerp(B.copy(b).sub(this.b).divideScalar(dt).clampLength(0, 60), k(26)); } this.a.copy(a); this.b.copy(b);
    const fast = sm(this.vb.length(), 7, 30), go = Math.max(fast, hot); this.burst += (go - this.burst) * k(go > this.burst ? 34 : 7.5); this.rank += (tier / 6 - this.rank) * k(4); this.k += (sm(p.blade, .45, 1) - this.k) * k(7); const q = this.burst, R = this.rank;
    this.T += dt * (1 + .5 * R + .8 * q); u.uT.value = this.T; u.uA.value.copy(a); u.uB.value.copy(b); u.uCol.value.copy(col).multiplyScalar(1 + .15 * R); u.uHeat.value = .30 * R + .55 * q; u.uWild.value = 1 + .5 * R + .4 * q; u.uW.value = WIDE * (1 + .28 * R + .45 * q); u.uH.value = HIGH * (1 + .55 * R + .75 * q) * (.92 + .08 * Math.sin(this.T * 5.3)); u.uK.value = this.k; u.uFloor.value = p.mesh.position.y > 0.05 ? -9 : 0;
    for (const [f, v] of [[u.uF0.value, this.va], [u.uF1.value, this.vb]]) { const s = Math.min(1, v.length() / 24); f.copy(v).multiplyScalar(-.085).clampLength(0, 1.55).addScaledVector(UP, lerp(1, .30, s)); }
    ZAR_W[1].lerpVectors(a, b, .55); ZAR_C[1].copy(u.uCol.value).multiplyScalar(this.k * (.45 + .5 * R + 1.1 * q)); this.heat = this.k * (.55 + .3 * R + .5 * q);
  }
}
