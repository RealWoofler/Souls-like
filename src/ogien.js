import * as THREE from 'three';
import { bryla, layers, free, drzazgi, noise, SHARD, ZAR_W, ZAR_C } from './plomien.js?v=5c2f010f';

/**
 * Ogień zamiast głowy maga: gęsty płomień z pustego karku. Z czego jest zrobiony, mówi plomien.js, a tu jest jego życie:
 * odchyla się za ruchem (ma bezwładność: zostaje, przelatuje i wraca), gaśnie razem z życiem, przysiada po trafieniu i rośnie, gdy ładuje się super atak.
 */
const { clamp, lerp, smoothstep: sm } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), num = (v = 0) => ({ value: v });
const SCALE = 1.18, HIGH = 1.02, WIDE = .165, LAYERS = 18, FEW = 9;
/** Kolor ognia maga: zawsze fioletowy, także po rzuceniu zaklęcia. Złoty robi się tylko w zakończeniach. */
export const CALM = [.62, .36, 1.50], GOLD = [1.18, .78, .06];

/** Warstwy ustawione do kamery wzdłuż osi ognia; oś wygina się za ruchem. */
const NECK_VS = `attribute float aI; uniform vec3 uDir, uBend; uniform float uH, uR, uN2; varying vec3 vP, vD, vB, vSee; varying float vStep, vH, vR;
  void main(){ float q = length(modelMatrix[1].xyz); vec3 o = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, D = normalize(mat3(modelMatrix) * uDir), B = mat3(modelMatrix) * uBend / q; float H = uH * q, R = uR * q; vec3 T = (D + B) * H, m = o + T * .5, e = normalize(cameraPosition - m);
    vec3 A = T - e * dot(T, e); if (length(A) < .02) A = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); A = normalize(A); vec3 S = cross(e, A); float z = abs(dot(T, e)) * .5 + R * 1.25, s = R * 2.1 + length(B) * H * .3, a = abs(dot(T, A)) * .5 + R * 1.6;
    vec3 p = m + S * position.x * s + A * position.y * a + e * aI * z; vP = p - o; vD = D; vB = B; vH = H; vR = R; vStep = 2. * z / uN2 / R; vSee = e * 2. * z / uN2; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const NECK_FS = `varying vec3 vP, vD, vB, vSee; varying float vStep, vH, vR; uniform vec3 uTint; uniform float uFade, uTop, uBig;
  void main(){ vec3 P = deeper(vP, vSee); float t = dot(P, vD) / vH, y = t * vH, yy = y / uBig; if (t < -.035 || t > 1.4) discard; float tt = max(t, 0.); vec3 q = P - vD * y - vB * vH * pow(tt, 1.6), X = normalize(cross(vD, vec3(.31, 0., .95))), Z = cross(X, vD); vec2 r = vec2(dot(q, X), dot(q, Z)) / vR;
      vec2 n1 = N(vec3(r * .55, yy * 2.4 - uT * 2.3)); r += n1 * (.12 + 1.15 * tt) * uWild; vec2 rr = r * pow(uBig, .22); float n2 = N(vec3(rr * 1.55 + 3., yy * 3.0 - uT * 3.7)).r, n3 = N(vec3(rr * 4.2 + 7., yy * 4.6 - uT * 6.2)).g, n4 = N(vec3(rr * 8.6 + 1., yy * 8.5 - uT * 9.)).r;
      float prof = mix(.55, 1., ss(-.05, .20, t)) * (1. - .66 * ss(.15, .95, t)), f = prof - length(r) + (n2 * .80 + n3 * .74 + n4 * .32) * (.30 + 1.0 * tt) - .62 * ss(.18, 1.10, t); n3 += n4 * .45;
    if (f < 0.) discard; float heat = exp(-max(t, 0.) * 9.) * uTop; vec4 o = look(f, tt, n2, n3, heat);
    #ifdef KOPIA
      float l = clamp(dot(o.rgb, vec3(.42)), 0., 1.6); o.rgb = uTint * l + vec3(.006, .003, .014);
    #endif
    float a = (1. - exp(-o.a * vStep)) * uFade; if (a < .004) discard;
    #ifdef DODAJ
      gl_FragColor = vec4(o.rgb * a, 0.); }
    #else
      gl_FragColor = vec4(o.rgb * a, a); }
    #endif`;

const NECK_SPARK = `attribute vec4 aS; uniform vec3 uDir, uBend, uCol; uniform float uH, uR, uT; varying vec3 vC; varying vec2 vQ;
  vec3 at(float k){ float a = aS.x * 6.28 + k * 3. * (aS.y - .5); return uDir * (.12 + k * (1.15 + aS.z * .5)) * uH + uBend * pow(k, 1.6) * uH * 1.3 + vec3(sin(a), 0., cos(a)) * uR * (.4 + k * 1.5) + vec3(sin(uT * 3. + aS.w * 20. + k * 9.), 0., cos(uT * 2.6 + aS.z * 20. + k * 8.)) * .05 * k; }
  void main(){ float k = fract(aS.w + uT * (.42 + aS.y * .4)); vec3 p = (modelMatrix * vec4(at(k), 1.)).xyz, q2 = (modelMatrix * vec4(at(k + .02), 1.)).xyz; ${SHARD} }`;

const A = V(), B = V(), UP = V(0, 1, 0), QI = new THREE.Quaternion();

export class Ogien {
  constructor() {
    this.group = new THREE.Group(); this.T = 3; this.shock = this.was = 0;
    const u = this.u = { uN: num(noise()), uT: num(), uHeat: num(), uWild: num(1), uCol: { value: V(...CALM) }, uDir: { value: V(0, 1, 0) }, uBend: { value: V() }, uH: num(HIGH), uR: num(WIDE), uTop: num(1), uBig: num(1), uN2: num(LAYERS), uFade: num(1), uTint: { value: V(1, 1, 1) } };
    this.mesh = free(layers(LAYERS), bryla(NECK_VS, NECK_FS, u)); this.iskry = drzazgi(14, NECK_SPARK, u, 3); this.group.add(this.mesh, this.iskry); this.few = layers(FEW); this.few.userData.keep = true;
    this.bend = V(); this.bendV = V(); this.at = V(); this.speed = V(); this.dir = V(0, 1, 0); this.dirV = V(); this.reset();
  }
  reset() { this.fresh = true; this.cast = this.dim = this.shock = this.was = 0; this.size = 1; this.zar = { h: 0, w: 0, wild: 0, heat: 0 }; this.bend.set(0, 0, 0); this.bendV.set(0, 0, 0); }

  /**
   * hp: życie 0-1, stars: naładowanie super ataku 0-7, cast: 0-1, gold: 0-1 (zakończenia), dim: 0-1 przygaszenie przy celowaniu daleko, hurt: czas od trafienia (player.hurtT),
   * lean: [w górę, w bok] dokąd „patrzy” ogień, zar: wstęp super ataku (wstep.js): ile dołożyć do wysokości, szerokości, dzikości i żaru; po nim nadmiar szybko opada.
   */
  update(dt, { hp = 1, stars = 0, cast = 0, gold = 0, dim = 0, hurt = 0, lean = null, zar = null }) {
    const { u, group } = this, k = (r) => 1 - Math.exp(-r * dt); group.updateWorldMatrix(true, false); const W = group.matrixWorld; A.setFromMatrixPosition(W); hp = clamp(hp, 0, 1);
    if (this.fresh || A.distanceTo(this.at) > 2.5 || !dt) { if (this.fresh || dt) this.speed.set(0, 0, 0); } else this.speed.lerp(B.copy(A).sub(this.at).divideScalar(dt).clampLength(0, 26), k(22)); this.at.copy(A);
    group.getWorldQuaternion(QI); const body = B.copy(UP).applyQuaternion(QI);
    // ogień idzie w górę świata, ale nigdy w głąb ciała: w nurku i w obrocie trzyma się osi karku
    const want = A.copy(body).multiplyScalar(.75).addScaledVector(UP, .65).addScaledVector(this.speed, -.040), low = want.dot(body); if (low < .45) want.addScaledVector(body, .45 - low); want.normalize(); QI.invert(); want.applyQuaternion(QI);
    if (lean) { want.z -= lean[0] * -.25; want.x -= lean[1] * .30; want.normalize(); }
    if (this.fresh) { this.dir.copy(want); this.dirV.set(0, 0, 0); }
    const n = Math.min(4, Math.ceil(dt * 90) || 1), h = Math.min(dt, .05) / n, push = B.copy(this.speed).applyQuaternion(QI).multiplyScalar(-1 / SCALE); // dwie sprężyny: kierunek całego ognia i odgięcie jego góry
    push.set(push.x * .050, push.y * .021, push.z * .050).clampLength(0, .95);
    for (let s = 0; s < n; s++) {
      this.dirV.addScaledVector(A.copy(want).sub(this.dir), 210 * h).multiplyScalar(Math.exp(-15 * h)); this.dir.addScaledVector(this.dirV, h);
      this.bendV.addScaledVector(A.copy(push).sub(this.bend), 92 * h).multiplyScalar(Math.exp(-9.5 * h)); this.bend.addScaledVector(this.bendV, h);
    }
    this.cast += (cast - this.cast) * k(cast > this.cast ? 20 : 5); this.dim += (dim - this.dim) * k(6);
    // cios: ogień przysiada, a potem wybucha; przy małym życiu dogasa i drży
    if (hurt > this.was + .05) this.shock = 1; this.was = hurt; this.shock = Math.max(0, this.shock - dt * 3.2); const hit = sm(this.shock, .55, 1), back = this.shock < .62 ? Math.sin(this.shock / .62 * Math.PI) : 0, weak = 1 - sm(hp, .12, .42), run = Math.min(1, this.speed.length() / 13);
    this.T += dt * (1 + .45 * this.cast + .30 * run + .6 * back); const t = this.T, puff = .5 + .5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1), star = stars / 7;
    const live = lerp(.40, 1, hp ** .75); this.size += (live - this.size) * (this.fresh ? 1 : k(10)); const size = this.size * (1 + .26 * this.cast + .20 * star) * (1 - .45 * this.dim) * (1 - .55 * hit + .35 * back) * (1 - weak * .34 * puff);
    const g = clamp(gold, 0, 1), c = CALM; u.uCol.value.set(lerp(c[0], GOLD[0], g), lerp(c[1], GOLD[1], g), lerp(c[2], GOLD[2], g)).multiplyScalar((1 - .25 * this.dim) * (1 - .22 * weak));
    u.uT.value = t; u.uH.value = HIGH * size * (1 + .12 * run); u.uR.value = WIDE * lerp(.72, 1, hp) * (1 + .10 * this.cast) * (1 - .25 * this.dim); u.uHeat.value = .55 * this.cast + .35 * star + .5 * back - .30 * weak; u.uTop.value = 1 - .45 * weak; u.uWild.value = 1 + .7 * hit + .25 * back + .15 * run;
    const Z = this.zar; if (zar) Object.assign(Z, zar); else for (const n in Z) Z[n] *= 1 - k(9); u.uH.value *= 1 + Z.h; u.uR.value *= 1 + Z.w; u.uBig.value = 1 + clamp(Z.w, 0, 1.2); /* wielki ogień ma wielkie języki, a nie drobną kaszę */ u.uWild.value += Z.wild; u.uHeat.value += Z.heat;
    u.uDir.value.copy(this.dir).normalize(); u.uBend.value.copy(this.bend); this.iskry.visible = hp > .02; this.fresh = false;
    ZAR_W[0].copy(group.localToWorld(A.copy(this.dir).multiplyScalar(.13))); ZAR_C[0].copy(u.uCol.value).multiplyScalar(1.1 * size * (1 + Z.heat) * (.88 + .12 * Math.sin(t * 11) * Math.sin(t * 4.3))); // światło ognia na kołnierzu i ramionach
  }

  /** Ogień kopii maga: ten sam ruch, mniej warstw i kolor kopii. paint(uniforms) ustawia uTint i uFade tuż przed rysowaniem. */
  copy(paint, additive = false) {
    const u = { ...this.u, uTint: { value: V(1, 1, 1) }, uFade: num(1), uN2: num(FEW) }, m = free(this.few, bryla(NECK_VS, NECK_FS, u)); m.material.defines = additive ? { KOPIA: 1, DODAJ: 1 } : { KOPIA: 1 }; m.userData.shared = true;
    m.onBeforeRender = () => { paint(u); m.material.uniformsNeedUpdate = true; }; return m;
  }
}
/** Ile z siedmiu płomieni znaku przy pasku życia jeszcze się pali (znak.js); gdy gaśnie kolejny, od ognia maga odrywa się strzęp. */
export const flames = (hp) => Math.max(0, Math.min(7, Math.ceil(hp * 7 - .02)));
