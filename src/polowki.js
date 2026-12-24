import * as THREE from 'three';

/**
 * Malgor przecięty na dwie prawdziwe połówki (zakończenie, oddaje.js). Każda połówka to te same siatki co ciało, narysowane drugi raz z własnym położeniem,
 * a między nimi leży przekrój policzony z kształtu ciała w chwili cięcia, więc pasuje do brzegu i zamyka paszczę i oczodoły.
 * Materiały i siatki powstają razem z grą. W scenie liczy się tylko kształt przekroju (prepare), po kawałku na klatkę, a na końcu położenia (catch).
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), TAU = Math.PI * 2, { lerp } = THREE.MathUtils;
const TILT = .55; export const N = V(-Math.sin(TILT), Math.cos(TILT), 0), U = V(Math.cos(TILT), Math.sin(TILT), 0), Z = V(0, 0, 1); // płaszczyzna ostatniego cięcia w układzie ciała (ta sama co w finale.js)
const R0 = 7, RES = 384; // przekrój: połowa boku w metrach i rozdzielczość maski
const CAVE = [.15, .9, 1.75]; // komora w środku: miejsce na przekroju i promień

// ---------- przekrój. uLive: ile w nim życia (0 = szary), uGlow: żar w komorze
const CAP = 'varying vec2 vC; varying vec3 vE; uniform vec3 uEye; void main(){ vC=position.xy; vE=uEye-position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const CAPF = `uniform sampler2D uMap; uniform float uLive, uGlow, uT; varying vec2 vC; varying vec3 vE;
  const vec3 INK=vec3(.008,0.,.018), CRIM=vec3(.62,.012,.075), ROSE=vec3(.98,.27,.33), GOLD=vec3(.98,.46,.06), PALE=vec3(1.02,.84,.55);
  float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
  float ring(float a, float k, float s){ float x=(a/6.28318+.5)*k, i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h2(vec2(mod(i,k),s)),h2(vec2(mod(i+1.,k),s)),f); }
  float cave(vec2 q, float s){ float a=atan(q.y,q.x); return length(q)-${CAVE[2].toFixed(2)}*(.72+.34*ring(a,11.,s)+.16*ring(a,37.,s+3.)); }
  void main(){ vec4 m=texture2D(uMap,vC/${(R0 * 2).toFixed(1)}+.5); float d=m.r; if(d<.0) discard; vec2 q=vC-vec2(${CAVE[0].toFixed(2)},${CAVE[1].toFixed(2)}); float r=length(q), a=atan(q.y,q.x), w=nn(vC*1.3), v=nn(vC*4.);
    vec3 e=normalize(vE); vec2 px=e.xy/max(.35,abs(e.z)); float live=uLive;
    vec3 flesh=mix(vec3(.085,.075,.10),vec3(.075,.004,.030),live), line=mix(vec3(.21,.19,.25),CRIM,live), edge=mix(vec3(.42,.38,.46),ROSE,live);
    vec3 c=flesh; float cv=cave(q,1.);
    float g=(cv*.9+w*.9), s=abs(fract(g*1.15)-.5)*2.; if(s>.80+.17*nn(vec2(a*7.,floor(g*1.15)*5.))&&d>.22) c=line; // słoje: pociągnięcia pędzla dookoła komory
    float f=ring(a+.06*sin(r*3.),64.,5.), len=ring(a,64.,8.); if(cv>0.&&cv<.5+1.5*len&&abs(fract((a/6.28318+.5)*64.)-.5)<.10+.10*(1.-cv)) c=mix(INK,line,step(.45,f)); // włókna rozchodzące się od komory
    if(m.g>.5){ c=mix(vec3(.30,.27,.33),vec3(.62,.44,.30),live); if(v>.62) c*=.62; if(m.b<.10) c=INK; }
    if(cv<.34) c=INK; if(cv<.26) c=edge; if(cv<.19) c=line; if(cv<.10) c=INK;
    if(cv<.02){ c=INK*1.5; float z1=cave(q+px*-.55,2.)+.35, z2=cave(q+px*-1.2,3.)+.75; if(z1<0.) c=mix(vec3(.05,.045,.06),CRIM*.55,uGlow); if(z1<-.10) c=mix(INK,CRIM,uGlow); if(z2<0.) c=mix(INK,GOLD,uGlow); if(z2<-.22-.12*sin(uT*3.+a*4.)*uGlow) c=mix(INK,PALE*1.25,uGlow);
      float k=ring(a+uT*.02,23.,9.), th=abs(fract((a/6.28318+.5)*23.)-.5); if(k>.52&&th<.05+.05*r) c=mix(c,INK,1.); }
    float o=d+.07*(v-.5); if(o<.30) c=INK; if(o<.22) c=mix(vec3(.24,.21,.28),CRIM,live); if(o<.15) c=mix(vec3(.50,.46,.54),GOLD*1.1,live); if(o<.07) c=mix(vec3(.74,.70,.78),PALE*1.1,live);
    gl_FragColor=vec4(c,1.); }`;
const SUM = (c) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `void main(){ gl_FragColor=vec4(${c})*(gl_FrontFacing?-1.:1.); }` });
const half = THREE.DataUtils;

export class Halves {
  constructor(boss) {
    this.b = boss; const G = this.G = boss.G, F = this.F = boss.form, n = RES; this.on = this.ready = false; this.floor = { value: .03 }; this.group = new THREE.Group(); this.group.visible = false; G.scene.add(this.group);
    this.map = new THREE.DataTexture(new Uint16Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.HalfFloatType); this.map.minFilter = this.map.magFilter = THREE.LinearFilter; this.map.needsUpdate = true;
    this.h = [0, 1].map((i) => {
      const side = i ? 1 : -1, u = F.coat({ uSide: { value: side }, uGap: { value: .03 }, uLow: this.floor, uAt: { value: V(0, 0, 2.8) }, uCut: { value: new THREE.Vector4(N.x, N.y, 0, 0) } }), mats = F.suit(u, true), ur = u.uRoot;
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); depth.onBeforeCompile = (s) => { s.uniforms.uRoot = ur; s.uniforms.uSd = { value: side }; s.vertexShader = `uniform mat4 uRoot; varying vec3 vO;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vO=(uRoot*modelMatrix*vec4(transformed,1.)).xyz;')}`; s.fragmentShader = `uniform float uSd; varying vec3 vO;\n${s.fragmentShader.replace('void main() {', `void main() { if(dot(vO,vec3(${N.x.toFixed(4)},${N.y.toFixed(4)},0.))*uSd<-.03) discard;`)}`; }; depth.customProgramCacheKey = () => 'cien-polowki';
      const meshes = F.pairs.map(([o]) => { const src = o.material, m = new THREE.Mesh(o.geometry, mats.get(src)); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.customDepthMaterial = depth; this.group.add(m); return { m, o, rel: M4(), role: F.roles.get(src) }; });
      const cap = new THREE.Mesh(new THREE.PlaneGeometry(R0 * 2, R0 * 2), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uMap: { value: this.map }, uLive: { value: 1 }, uGlow: { value: 1 }, uT: { value: 0 }, uEye: { value: V() } }, vertexShader: CAP, fragmentShader: CAPF })); cap.frustumCulled = false; cap.matrixAutoUpdate = cap.matrixWorldAutoUpdate = false; this.group.add(cap);
      return { u, meshes, cap, side, c: V(), pts: null, M: M4(), n: i ? N.clone().negate() : N.clone(), off: M4().makeBasis(U, Z.clone().negate(), N).setPosition(N.clone().multiplyScalar(-side * .05)) };
    });
    this.root = M4(); this.rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false }); this.sums = [SUM('1.,0.,0.,1.'), SUM('0.,1.,0.,1.')];
  }
  /** Czy ta część ciała jest teraz widoczna (ucięty róg, spadnięty kawałek maski). */
  seen(o) { for (let q = o; q && q !== this.b.mesh; q = q.parent) if (!q.visible) return false; return true; }

  /** Kształt przekroju dla szczęk rozwartych na mouth. Praca podzielona na klatki: work() robi jeden kawałek, finish() całą resztę. */
  prepare(mouth) { this.ready = false; this.job = this.mask(mouth); }
  work() { if (this.job?.next().done) { this.job = null; this.ready = true; } }
  finish() { while (this.job) this.work(); }
  /** Przed walką: jeden przekrój i jeden cień na próbę, żeby karta graficzna miała ich shadery gotowe przed chwilą rozdarcia. */
  warm() {
    this.prepare(.8); this.finish(); this.ready = false;
    const { group: g, rt, G } = this, r = G.world.renderer, old = r.getRenderTarget(), sh = r.shadowMap, was = [g.visible, sh.needsUpdate]; g.visible = sh.needsUpdate = true;
    try { r.setRenderTarget(rt); r.render(G.scene, G.camera); } finally { r.setRenderTarget(old); [g.visible, sh.needsUpdate] = was; }
  }
  *mask(mouth) {
    const { b, h, rt } = this, n = RES, sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-R0, R0, R0, -R0, 0, 40), was = [b.mouth, b.gape]; b.mouth = mouth; b.gape = 0; b.jaw(b); b.mesh.updateMatrixWorld(true); const inv = b.mesh.matrixWorld.clone().invert();
    // z której strony płaszczyzny ile ścianek wychodzi, a ile wchodzi: dodatnia różnica to wnętrze ciała
    for (const { o, role } of h[0].meshes) { if (role === 1 || role > 2 || !this.seen(o)) continue; const m = new THREE.Mesh(o.geometry, this.sums[role === 2 ? 1 : 0]); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); m.frustumCulled = false; sc.add(m); }
    [b.mouth, b.gape] = was; b.jaw(b); b.mesh.updateMatrixWorld(true);
    cam.matrixAutoUpdate = false; cam.matrix.makeBasis(U, Z.clone().negate(), N); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); cam.updateMatrixWorld(true);
    const r = this.G.world.renderer, old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); r.setRenderTarget(old); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = auto; yield; yield;
    const raw = this.raw ||= new Uint16Array(n * n * 4); r.readRenderTargetPixels(rt, 0, 0, n, n, raw); yield;
    const inside = new Uint8Array(n * n), bone = new Uint8Array(n * n), HALF = half.toHalfFloat(.5), more = (v) => v < 0x8000 && v > HALF; for (let i = 0; i < n * n; i++) { bone[i] = more(raw[i * 4 + 1]); inside[i] = bone[i] || more(raw[i * 4]); } yield;
    const s0 = R0 * 2 / n, q2 = Math.SQRT2, down = (M) => { const D = new Float32Array(n * n); for (let i = 0; i < n * n; i++) D[i] = M[i] ? 1e3 : 0; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; if (D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - n] + 1, D[i - n - 1] + q2, D[i - n + 1] + q2); } return D; }, up = (D) => { for (let y = n - 2; y > 0; y--) for (let x = n - 2; x > 0; x--) { const i = y * n + x; if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + n] + 1, D[i + n + 1] + q2, D[i + n - 1] + q2); } return D; };
    // paszcza i oczodoły też są w środku: od środka głowy po jej zewnętrzny brzeg wszystko jest pełne, a przez rozwartą paszczę brzeg przechodzi łukiem
    const NB = 240, rim = new Float32Array(NB), R = new Float32Array(n * n), K = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, X = (x + .5) * s0 - R0, Y = (y + .5) * s0 - R0, d = R[i] = Math.hypot(X, Y); if (d > 4.3) continue; const k = K[i] = Math.floor((Math.atan2(Y, X) / TAU + 1) * NB) % NB; if (inside[i] && d < 4.1) rim[k] = Math.max(rim[k], d); }
    for (let q = 0; q < 2; q++) { const c = rim.slice(); if (!c.some((v) => v >= 2.2)) break; for (let k = 0; k < NB; k++) if (c[k] < 2.2) { let a = 1, z = 1; while (c[(k - a + NB) % NB] < 2.2) a++; while (c[(k + z) % NB] < 2.2) z++; rim[k] = lerp(c[(k - a + NB) % NB], c[(k + z) % NB], a / (a + z)); } }
    const soft = rim.map((_, k) => { let v = 0; for (let j = -4; j <= 4; j++) v += rim[(k + j + NB) % NB]; return v / 9; }); for (let i = 0; i < n * n; i++) if (R[i] < 4.3 && R[i] < soft[K[i]] - .05) inside[i] = 1; yield;
    let D = down(inside); yield; up(D); yield; const O = down(inside.map((v) => 1 - v)); yield; up(O); yield; const E = down(bone); yield; up(E); yield;
    for (let i = 0; i < n * n; i++) D[i] = inside[i] ? D[i] * s0 : -O[i] * s0; for (let q = 0; q < 3; q++) { const A = D; D = new Float32Array(A); for (let i = n; i < n * n - n; i++) D[i] = (A[i] * 4 + A[i - 1] + A[i + 1] + A[i - n] + A[i + n]) / 8; yield; }
    const T = this.map.image.data, one = half.toHalfFloat(1); for (let part = 0; part < 4; part++) { for (let i = part * n * n / 4; i < (part + 1) * n * n / 4; i++) { T[i * 4] = half.toHalfFloat(D[i]); T[i * 4 + 1] = bone[i] ? one : 0; T[i * 4 + 2] = bone[i] ? half.toHalfFloat(E[i] * s0) : 0; T[i * 4 + 3] = one; } yield; }
    this.map.needsUpdate = true;
    // punkty, na których połówka może się oprzeć (bez futra: ono kładzie się na podłodze); położenia dolicza catch
    for (const H of h) H.size = H.meshes.reduce((v, { o, role }) => v + (role === 1 ? 0 : o.geometry.attributes.position.count), 0); for (const H of h) H.buf = H.buf?.length >= H.size * 3 ? H.buf : new Float32Array(H.size * 3);
  }

  /** Chwila rozdarcia: połówki przejmują dokładnie to ułożenie ciała, które jest teraz na ekranie. */
  catch() {
    this.finish(); const { b, root } = this, p = V(), inv = M4(); b.mesh.updateMatrixWorld(true); root.copy(b.mesh.matrixWorld); inv.copy(root).invert();
    for (const h of this.h) {
      let n = 0; const B = h.buf, c = h.c.set(0, 0, 0), S = h.side;
      for (const q of h.meshes) {
        const { m, o, rel, role } = q; q.on = m.visible = this.seen(o); m.geometry = o.geometry; rel.multiplyMatrices(inv, o.matrixWorld); if (!q.on || role === 1) continue;
        const P = o.geometry.attributes.position, e = rel.elements; if ((n + P.count) * 3 > h.buf.length) continue; for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k), X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13]; if ((X * N.x + Y * N.y) * S < -.02) continue; const W = e[2] * x + e[6] * y + e[10] * z + e[14]; B[n * 3] = X; B[n * 3 + 1] = Y; B[n * 3 + 2] = W; n++; c.x += X; c.y += Y; c.z += W; }
      }
      h.cnt = n; c.divideScalar(Math.max(1, n)); h.key = '';
    }
    this.on = true; this.group.visible = true; this.hide(true);
  }
  /** Zwykłe ciało chowa się na osobnej warstwie: światło w nim i cała reszta działają dalej. */
  hide(on) { this.b.mesh.traverse((o) => { if (o.isMesh) o.layers.set(on ? 9 : 0); }); }

  /** Ustawia połówkę. Obrót wokół jej środka, a wysokość: wolna albo dokładnie tyle, żeby najniższy punkt leżał na podłodze. fall: 0 w powietrzu, 1 leży. */
  pose(i, [slide, x, y, z, rx, ry, rz, fall]) {
    const h = this.h[i], M = h.M, key = [slide, x, y, z, rx, ry, rz, fall].join(); if (h.key === key) return; h.key = key; const c = h.c, t = U.clone().multiplyScalar(-slide).add(V(x, y, z));
    M.copy(this.root).multiply(M4().makeTranslation(c.x + t.x, c.y + t.y, c.z + t.z)).multiply(M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))).multiply(M4().makeTranslation(-c.x, -c.y, -c.z));
    const e = M.elements, B = h.buf, a = e[1], b = e[5], d = e[9]; let low = Infinity; for (let k = 0, n = h.cnt * 3; k < n; k += 3) { const v = a * B[k] + b * B[k + 1] + d * B[k + 2]; if (v < low) low = v; } low += e[13]; const rest = this.floor.value - low, up = Math.max(rest, rest * fall); M.premultiply(M4().makeTranslation(0, up, 0)); h.low = low + up;
  }
  /** S: przemiany na skórze (id, F, I, mix, gone, pale), live i glow: przekrój i żar w komorze, t: czas sceny. */
  paint(S, t, live, glow, eye) {
    for (const h of this.h) {
      const u = h.u; u.uId.value = Math.max(0, this.F.forms.indexOf(S.id)); u.uF.value = S.F; u.uI.value = S.I; u.uMix.value = S.mix; u.uGone.value = S.gone; u.uPale.value = S.pale; u.uRoot.value.copy(h.M).invert();
      for (const { m, rel, on } of h.meshes) if (on) m.matrixWorld.multiplyMatrices(h.M, rel);
      h.cap.matrixWorld.multiplyMatrices(h.M, h.off); const c = h.cap.material.uniforms; c.uLive.value = live; c.uGlow.value = glow; c.uT.value = t; c.uEye.value.copy(eye).applyMatrix4(M4().copy(h.cap.matrixWorld).invert());
    }
  }
  /** Punkt komory w świecie; up: ile metrów nad przekrojem połówki i. */
  heart(i = 0, up = 0) { return V(CAVE[0], -CAVE[1], 0).applyMatrix4(M4().makeBasis(U, Z, N)).setZ(-CAVE[1]).addScaledVector(this.h[i].n, up).applyMatrix4(this.h[i].M); }
  /** Malgor znowu w jednym kawałku. */
  drop() { this.job = null; this.ready = false; if (!this.on) return; this.on = this.group.visible = false; this.hide(false); }
}
