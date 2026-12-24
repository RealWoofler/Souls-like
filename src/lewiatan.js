import * as THREE from 'three';

/**
 * Żywy lewiatan ze złotej sali (concept A z modele/koncepty/krol_arena.png): głowa patrzy przez okrągłe okno za tronem i wodzi
 * okiem za magiem, a cielsko płynie za szybami dookoła pałacu. Głowa jest z modele/sala.py, cielsko wygina shader wzdłuż stałej drogi,
 * więc ruch nic nie liczy na procesorze. W zatopionej sali leży ta sama głowa, tylko sama kość.
 */
const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, damp } = THREE.MathUtils;
/** Droga cielska: od karku za oknem w górę, prawą stroną do wejścia, nad nim na lewo i z powrotem w głębinę. */
const PATH = [[0, 78, -208], [0, 82, -240], [26, 98, -266], [78, 92, -236], [112, 70, -160], [102, 42, -84], [106, 66, -22], [100, 36, 34], [106, 62, 88], [96, 74, 146], [40, 112, 178], [-46, 116, 176], [-108, 78, 134], [-104, 42, 70], [-100, 68, 10], [-105, 38, -48], [-103, 76, -104], [-126, 44, -166], [-168, -44, -206]];
const N = 512, HEAD = V(0, -4, -64), EYE = V(30.6, 79.4, -115.4), SLIDE = 30;

/** Punkty drogi co równy odcinek, w teksturze: shader czyta je dokładnie, bez zaokrągleń. */
function road() {
  const c = new THREE.CatmullRomCurve3(PATH.map((p) => V(...p)), false, 'centripetal'); c.arcLengthDivisions = 800; const d = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) c.getPointAt(i / (N - 1)).toArray(d, i * 4);
  const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return { tex: t, len: c.getLength() };
}

/** Bryła cielska w układzie drogi: x, y w poprzek, z = metry od karku. Do tego grzebień z płetw. */
function body(len) {
  const pos = [], nor = [], uv = [], col = [], idx = [], L = len - 8, K = 20, M = 230, c = new THREE.Color(), rad = (s) => { const t = s / L; return s < 40 ? 13.5 + s * .1 : t < .7 ? 17.5 : 17.5 * Math.max(0, 1 - (t - .7) / .3) ** .8 + .6; };
  const put = (x, y, s, nx, ny, u, v, hex) => { pos.push(x, y, s); nor.push(nx, ny, 0); uv.push(u, v); c.set(hex); col.push(c.r, c.g, c.b); };
  for (let i = 0; i <= M; i++) for (let j = 0; j <= K; j++) { const s = i / M * L, a = j / K * TAU, r = rad(s), x = Math.sin(a), y = Math.cos(a), b = -y; put(x * r * .92, y * r, s, x, y, s / 7, j / K, b > .5 ? 0xf0d088 : i % 9 < 2 ? 0x1a7a7c : 0x35b0a2); }
  for (let i = 0; i < M; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j; idx.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2); }
  for (let s = 16; s < L - 10; s += 11) { const r = rad(s), h = r * (.7 + .25 * ((s / 11) % 2 < 1 ? 1 : 0)), o = pos.length / 3; for (const w of [-1, 1]) { put(w * .8, r * .9, s - 5, w, .2, -1, 0, 0xd8703c); put(w * .8, r * .9, s + 5, w, .2, -1, 0, 0xd8703c); put(0, r + h, s + 10, w, .2, -1, 0, 0xf0a058); } idx.push(o, o + 1, o + 2, o + 3, o + 5, o + 4); }
  { const o = pos.length / 3; for (const w of [-1, 1]) { put(w * .5, 0, L - 34, w, 0, -1, 0, 0xd8703c); put(0, 26, L + 4, w, 0, -1, 0, 0xf0a058); put(0, 4, L - 6, w, 0, -1, 0, 0xd8703c); put(0, -22, L + 2, w, 0, -1, 0, 0xf0a058); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 4, o + 6, o + 5, o + 4, o + 7, o + 6); }   // ogon
  const g = new THREE.BufferGeometry(); g.setIndex(idx); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g;
}
const SWIM = `uniform sampler2D uRoad; uniform float uLen, uSlide, uSwim;
  vec3 at(float s){ float q = clamp(s / uLen, 0., 1.) * ${(N - 1).toFixed(1)}, i = min(floor(q), ${(N - 2).toFixed(1)}); vec3 p = mix(texelFetch(uRoad, ivec2(int(i), 0), 0).xyz, texelFetch(uRoad, ivec2(int(i) + 1, 0), 0).xyz, q - i);
    float k = smoothstep(40., 130., s); p.y += sin(s * .034 - uSwim) * 5.5 * k; p.x += sin(s * .026 - uSwim * .8 + 1.) * 3.5 * k; return p; }
  void ride(float s, out vec3 o, out vec3 X, out vec3 Y){ o = at(s); vec3 d = normalize(at(min(s + 3., uLen)) - at(max(s - 3., 0.)) + vec3(0., 0., 1e-4)); vec3 up = abs(d.y) > .97 ? vec3(0., 0., 1.) : vec3(0., 1., 0.); X = normalize(cross(up, d)); Y = cross(d, X); }`;

/** make(opts): materiał sali (sala.js). parts: części modelu po fuse. */
export class Leviathan {
  constructor(group, parts, make) {
    const { tex, len } = road(); this.U = { uRoad: { value: tex }, uLen: { value: len }, uSlide: { value: 0 }, uSwim: { value: 0 } };
    const skin = make({ dol: [.03, .10, .09], brzeg: [.34, .6, .44], ciemno: .95, luski: true }), was = skin.onBeforeCompile, key = skin.customProgramCacheKey(), U = this.U;
    skin.onBeforeCompile = (s, r) => {
      was(s, r); Object.assign(s.uniforms, U); s.vertexShader = `${SWIM}\n${s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 rO, rX, rY; ride(clamp(position.z + uSlide, 0., uLen), rO, rX, rY); vec3 objectNormal = normalize(rX * normal.x + rY * normal.y);')
        .replace('#include <begin_vertex>', 'vec3 transformed = rO + (rX * position.x + rY * position.y) * smoothstep(0., 6., position.z + uSlide);')}`;
    };
    skin.customProgramCacheKey = () => key + 'plynie';
    this.body = new THREE.Mesh(body(len - SLIDE), skin); this.body.frustumCulled = false; group.add(this.body);
    // głowa: osobno żuchwy, oczy i powieki
    const h = this.head = new THREE.Group(), face = make({ dol: [.03, .10, .09], brzeg: [.34, .6, .44], ciemno: 1 }), add = (geo, to = h, m = face) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; to.add(q); return q; };
    h.position.copy(HEAD); group.add(h); add(parts.glowa); add(parts.uszyP); add(parts.uszyL);
    this.jaws = ['P', 'L'].map((s, i) => { const j = new THREE.Group(); j.position.set(i ? -33 : 33, 75, -152); parts['zywaZ' + s].translate(-j.position.x, -75, 152); add(parts['zywaZ' + s], j); h.add(j); return j; });
    this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, .3) }); this.dark = new THREE.MeshBasicMaterial({ color: 0x03100f });
    this.eyes = [1, -1].map((s) => { const e = new THREE.Group(), lid = new THREE.Group(); e.position.set(EYE.x * s, EYE.y, EYE.z); lid.position.copy(e.position); lid.rotation.order = 'YXZ'; add(parts.okoG, e, this.glow); add(parts.okoC, e, this.dark); add(parts.powieka, lid); h.add(e, lid); return { e, lid, yaw: 0, pitch: 0, side: s }; });
    this.blink = 4; this.shut = this.sly = this.rest = 0; this.gaze = V(0, 2, 0); this.look = V(); this.tmp = V();
  }
  /** far: gracz jest po drugiej stronie tafli, więc oczy przygasają i mrużą się: w odbiciu na posadzce nie mogą wyglądać jak znacznik. asleep: zakończenie, odpływa w głąb i zasypia. t: czas; eye: na kogo patrzy; jaw: rozwarcie i drżenie szczęki (0..1); dim: 0..1 mrok. */
  update(dt, t, eye, jaw, dim, far = false, asleep = false) {
    this.U.uSwim.value = t * .62; this.U.uSlide.value = (Math.sin(t * .13) * .72 + Math.sin(t * .071 + 1.3) * .28) * SLIDE * .5 + SLIDE * .5;
    this.rest = damp(this.rest, asleep ? 1 : 0, 1.4, dt); const h = this.head; h.position.set(HEAD.x + Math.sin(t * .23) * 2.6, HEAD.y + Math.sin(t * .31 + .7) * 1.8 + this.rest * 24, HEAD.z + Math.sin(t * .19 + 2) * 2.4 + jaw * 2 - this.rest * 30);
    h.rotation.set(Math.sin(t * .27) * .012, Math.sin(t * .23 + .5) * .02, Math.sin(t * .17) * .014); h.updateMatrixWorld(true);
    this.gaze.lerp(eye, 1 - Math.exp(-3.2 * dt));
    if ((this.blink -= dt) < 0) { this.blink = 5 + ((t * 7.3) % 5); this.shut = 1; }
    this.shut = Math.max(0, this.shut - dt / .55); const lid = Math.sin(Math.PI * this.shut) ** .8;
    for (const q of this.eyes) {
      this.tmp.copy(this.gaze); h.worldToLocal(this.tmp).sub(q.e.position); const yaw = clamp(Math.atan2(this.tmp.x, this.tmp.z), -.62, .62), pitch = clamp(Math.atan2(-this.tmp.y, Math.hypot(this.tmp.x, this.tmp.z)), -.2, .62);
      q.yaw = damp(q.yaw, yaw, 5, dt); q.pitch = damp(q.pitch, pitch, 5, dt); q.e.rotation.set(q.pitch, q.yaw, 0, 'YXZ'); q.lid.rotation.set(-2 + 2 * Math.max(lid, this.sly * .47, this.rest) + q.pitch * .5, q.side * .3, 0);
    }
    this.sly = damp(this.sly, far ? 1 : 0, 2.5, dt); const k = (1 - dim * .55) * (1 - this.sly * .62); this.glow.color.setRGB(2.6 * k, 1.6 * k, .3 * k);
    for (const j of this.jaws) j.rotation.x = -.03 - .015 * Math.sin(t * .5) - jaw * .05;
  }
}
