import * as THREE from 'three';
import { toon } from './toon.js?v=a45a8ec4';
import { play } from './audio.js?v=a45a8ec4';
import { Leviathan } from './lewiatan.js?v=a45a8ec4';

/**
 * Paszcza lewiatana: arena Zatopionego Króla (części z modele/sala.py, concept A z modele/koncepty/krol_arena.png).
 * Zatopiona sala stoi w żebrach potwora, a tron w jego otwartej paszczy. Ta sama sala przed zatonięciem (gold) to szklany pałac
 * o łukach w kształcie tych żeber; za szybami pływa żywy lewiatan. W fazie III (shatter) kości pękają złotem, trzy żebra spadają
 * i przez szkielet prześwituje duch żywego cielska. Pole walki ma promień 30; nic, co niskie, nie stoi bliżej niż 40 od środka.
 */
const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), THRONE = -118, { clamp } = THREE.MathUtils, sm = THREE.MathUtils.smoothstep;
const COLORS = { kosc: 0xd6c9a4, koscC: 0x9a9078, zab: 0xefe6c8, szpik: 0x4a3a34, kamien: 0x7d989a, ciemny: 0x3c5358, jasny: 0x9cb4b2, plotno: 0x4d6a72, zloto: 0x9c8448, koral: 0xd0604a, koral2: 0xb04a5c, wodorost: 0x1f4a3c, pakle: 0xb8b29c, skala: 0x3e565a, arras: 0x5a2030, ryba: 0xffffff };
/** Ta sama sala za życia: jasny marmur, złoto i granat, bez pąkli, koralu i wodorostów. */
const GOLD = { ...COLORS, marmur: 0xdcc8a0, kamien: 0xdcc8a0, ciemny: 0x94683c, jasny: 0xeee2c0, plotno: 0x2a509a, zloto: 0xe8a838, arras: 0x22407e, pakle: 0xdcc8a0, wodorost: 0xc8b484, zab: 0xfff4d8, szpik: 0x04100f, pletwa: 0xe08a48, koral2: 0xd8683c, skora: (x, y, z) => (y < 52 + Math.abs(x) * .1 ? 0xe8c878 : Math.abs(x) < 9 && y > 66 ? 0x1d8a86 : 0x2fa59a) };
/** Żebra i łuki: ich miejsca wzdłuż nawy. Dwa żebra są złamane od dawna, trzy pękają przy wejściu w fazę III. */
const RIBS = [92, 72, 52, 32, 12, -8, -28, -48, -68, -88], OLD = [[4, 1], [5, -1]], FALL = [{ i: 3, s: -1, at: .1, to: [-47, 3.4, 22], a: .12 }, { i: 6, s: 1, at: .45, to: [47.5, 3.4, -17.5], a: -.1 }, { i: 2, s: 1, at: .9, to: [47, 3.4, 62], a: .15 }];
const GUARDS = [82, 42, 2, -38, -76], CANDLES = [62, 22, -18, -57];

/** Fale na wodzie i posadzce po ciosach maga (wspólne dla obu sal i tafli): x, z, wiek w sekundach, siła. */
export const FALE = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
/** Wstrząs, który biegnie przez salę: porusza tkaninami, wodorostami i płomieniami świeczników. */
export const WSTRZAS = { value: new THREE.Vector4() };
let nr = 0; export const fala = (x, z, p) => { FALE.value[nr = (nr + 1) % 4].set(x, z, 0, p); };
export const wstrzas = (x, z, p) => { WSTRZAS.value.set(x, z, 0, p); };
const starzej = (dt) => { for (const f of FALE.value) if (f.w > 0) { f.z += dt; if (f.z > 2.6) f.w = 0; } const s = WSTRZAS.value; if (s.w > 0 && (s.z += dt) > 4.5) s.w = 0; };
/** GLSL: vec3 fale(vec2 miejsce) = pochylenie wody (xy) i jasny grzbiet (z). Grzbiety są poszarpane, więc nie układają się w znacznik ataku. */
export const FALE_GL = `uniform vec4 uFale[4]; vec3 fale(vec2 p){ vec3 r = vec3(0.); for (int i = 0; i < 4; i++) { vec4 F = uFale[i]; if (F.w <= 0.) continue; vec2 d = p - F.xy; float l = max(length(d), .01), a = atan(d.y, d.x), k = l - F.z * 15. + sin(a * 5. + F.x) * .35, e = exp(-abs(k) * .5) * F.w * exp(-F.z * 1.6) * step(k, 2.5), s = sin(k * 2.7); r.xy += d / l * s * e; r.z += e * smoothstep(.72, .95, s) * step(.0, sin(a * 9. + l * 1.3 + F.y)); } return r; }`;
/** GLSL: wychylenie w miejscu p, gdy wstrząs już tam dobiegł. */
const WSTRZAS_GL = 'uniform vec4 uJolt; float jolt(vec2 p){ float a = uJolt.z - length(p - uJolt.xy) / 110.; return a > 0. ? uJolt.w * exp(-1.5 * a) * sin(a * 9.) : 0.; }';

/** Skleja części jednego elementu w jedną siatkę z kolorem w wierzchołkach. */
function fuse(list, colors) {
  const n = list.reduce((a, { geometry: g }) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = []; let o = 0;
  const c = new THREE.Color();
  for (const { geometry: g, mat } of list) {
    const p = g.attributes.position, m = g.attributes.normal, k = colors[mat] ?? 0xffffff, by = typeof k === 'function'; if (!by) c.set(k);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = (o + i) * 3; if (by) c.set(k(x, y, z)); pos[q] = x; pos[q + 1] = y; pos[q + 2] = z; nor[q] = m.getX(i); nor[q + 1] = m.getY(i); nor[q + 2] = m.getZ(i); col[q] = c.r; col[q + 1] = c.g; col[q + 2] = c.b; }
    if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < p.count; i++) idx.push(i + o);
    o += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.BufferAttribute(a, 3)); return g;
}
const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s));
const NOISE = `float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

export class Sala {
  /** gold: sala sprzed zatonięcia (świat w odbiciu tafli): cała i sucha. */
  constructor(scene, model, gold = false) {
    const g = this.group = new THREE.Group(); scene.add(g); this.gold = gold; this.C = gold ? GOLD : COLORS;
    this.U = { uT: { value: 0 }, uVein: { value: 0 }, uDim: { value: 1 }, uWarm: { value: 0 } }; this.jaw = this.shakeT = this.last = 0; this.broken = false;
    this.sets = {}; for (const o of model.children) { const [part, mat] = o.name.split('_'); (this.sets[part] ??= []).push({ geometry: o.geometry, mat }); }
    this.dome = dome(this.U); g.add(this.dome); this.tones = null;
    if (gold) this.palace(); else this.wreck();
    this.set(false);
  }
  /** Siatka z części: jedna na liczbę miejsc. skip: materiały, które rysuje osobny shader. */
  part(key, mat, list = null, { only = null, skip = [], colors = this.C } = {}) {
    const src = this.sets[key].filter((p) => (only ? only.includes(p.mat) : !skip.includes(p.mat))), geo = fuse(src, colors); let m;
    if (list) { m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); } else m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; this.group.add(m); return m;
  }
  /** Kość i kamień: kreskowanie z gry, odblask od posadzki u dołu i jaśniejsza krawędź, żeby sylwetki nie ginęły w tle. */
  stone({ dol = [.05, .16, .15], brzeg = [.1, .3, .34], ciemno = .55, luski = false, zyly = false, buja = false } = {}) {
    const m = toon({ color: 0xffffff, vertexColors: true, hatch: true, side: THREE.DoubleSide }), base = m.onBeforeCompile, U = this.U, f = (a) => `vec3(${a.map((x) => x.toFixed(3)).join()})`;
    m.onBeforeCompile = (s) => {
      base(s); s.uniforms.uT = U.uT; s.uniforms.uVein = U.uVein; s.uniforms.uJolt = WSTRZAS;
      s.vertexShader = `uniform float uT; ${WSTRZAS_GL} varying vec3 vW; ${luski ? 'varying vec2 vQ;' : ''}\n${s.vertexShader.replace('#include <project_vertex>', `
        vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz; ${luski ? 'vQ = uv;' : ''}
        ${buja ? 'if (color.g > color.r * 1.6) { float k = vW.y < 14. ? clamp(vW.y / 12., 0., 1.) : .55; transformed += vec3(sin(uT * .8 + vW.z * .13 + vW.y * .11), 0., cos(uT * .66 + vW.x * .12 + vW.y * .09)) * .8 * k; }' : ''}
        if (uJolt.w > 0.) { float J = jolt(vW.xz); if (color.b > color.r * 3. && color.b > color.g * 1.5) transformed.z += J * 2.6 * clamp((27. - vW.y) / 20., 0., 1.) * (.7 + .3 * sin(vW.z * .7 + vW.y * .5)); ${buja ? 'if (color.g > color.r * 1.6) transformed.xz += normalize(vW.xz - uJolt.xy + .01) * J * 2.2 * clamp(vW.y / 10., 0., 1.);' : ''} }
        #include <project_vertex>`)}`;
      s.fragmentShader = `uniform float uT, uVein; varying vec3 vW; ${luski ? 'varying vec2 vQ;' : ''} ${NOISE}\n${s.fragmentShader.replace('#include <opaque_fragment>', `
        ${luski ? 'if (vQ.x > 0.) { vec2 q = vec2(vQ.x * 1.7, vQ.y * 22.); float row = floor(q.x); q.y += mod(row, 2.) * .5; vec2 c = vec2(fract(q.x), fract(q.y) - .5); float d = length(vec2(c.x, c.y * 1.25)); float e = smoothstep(.78, .84, d) * (1. - smoothstep(.93, .97, d)); outgoingLight *= 1. - .7 * e; outgoingLight += diffuseColor.rgb * .3 * smoothstep(.55, .8, d) * (1. - smoothstep(.8, .82, d)); }' : `{ vec3 q = vW * vec3(.34, .16, .34); float a = nn(q), c = abs(nn(q * 2.3 + 5.) - .5); outgoingLight *= 1. - .42 * (1. - smoothstep(.012, .03, c)) * smoothstep(.5, .56, a); outgoingLight *= mix(.78, 1.08, smoothstep(.38, .4, nn(q * 1.7 + 11.))); }`}
        outgoingLight += diffuseColor.rgb * ${f(dol)} * 3. * (1. - smoothstep(0., 34., vW.y));
        outgoingLight += ${f(brzeg)} * smoothstep(.35, .6, pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.));
        outgoingLight *= mix(1., ${ciemno.toFixed(2)}, smoothstep(45., 130., vW.y));
        ${zyly ? 'if (uVein > 0.) { vec3 q = vW * .13; float v = abs(nn(q) - .5) + .35 * abs(nn(q * 2.7 + 4.) - .5); outgoingLight = mix(outgoingLight, vec3(2.1, 1.4, .45), (1. - smoothstep(.022 * uVein, .022 * uVein + .012, v)) * uVein); }' : ''}
        #include <opaque_fragment>`)}`;
    };
    const key = 'sala' + JSON.stringify([dol, brzeg, ciemno, luski, zyly, buja]); m.customProgramCacheKey = () => key; return m;
  }
  glowMat(r, g, b) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide }); m.userData.rgb = [r, g, b]; (this.glows ??= []).push(m); return m; }

  // ============================================================ zatopiona sala
  wreck() {
    const g = this.group, R = rand(9), ri = (a, b) => a + R() * (b - a), bone = this.bone = this.stone({ dol: [.025, .085, .08], brzeg: [.12, .34, .36], ciemno: .7, zyly: true }), rock = this.stone(), weed = this.stone({ buja: true });
    const BONE = ['kosc', 'koscC', 'zab', 'szpik'], rib = (key, list) => { this.part(key, bone, list, { only: BONE }); if (this.sets[key].some((p) => !BONE.includes(p.mat))) this.part(key, weed, list, { skip: BONE }); };
    // żebra: całe, złamane od dawna i te, które dopiero pękną (te mają kikut osobno od reszty)
    for (const s of [1, -1]) {
      const S = s > 0 ? 'P' : 'L', late = FALL.filter((f) => f.s === s).map((f) => f.i), old = OLD.filter((f) => f[1] === s).map((f) => f[0]), z = (i) => at(0, 0, RIBS[i]);
      rib('zebro' + S, RIBS.map((_, i) => i).filter((i) => !late.includes(i) && !old.includes(i)).map(z)); rib('kikut' + S, [...late, ...old].map(z)); rib('ogryz' + S, old.map(z));
    }
    const c = new THREE.CatmullRomCurve3([[0, 98, 108], [0, 100, 50], [0, 101, 0], [0, 100, -60], [0, 100, -120], [0, 92, -160]].map((p) => V(...p)));
    this.part('krag', bone, Array.from({ length: 27 }, (_, i) => { const p = c.getPointAt(i / 26), d = c.getTangentAt(i / 26); return at(p.x, p.y, p.z, 0, 1, Math.asin(d.y)); }));
    // spadające żebra: środek leci swobodnie, dół przewraca się na zewnątrz
    this.fall = FALL.map((f) => {
      const S = f.s > 0 ? 'P' : 'L', make = (key, x, y, z) => { const h = new THREE.Group(); h.position.set(x, y, RIBS[f.i] + z); for (const [m, o] of [[bone, { only: BONE }], [weed, { skip: BONE }]]) { if (!this.sets[key + S].some((p) => BONE.includes(p.mat) === !!o.only)) continue; const q = this.part(key + S, m, null, o); q.geometry.translate(-x, -y, -z); h.add(q); } g.add(h); return h; };
      const mid = make('srod', f.s * 66.5, 70, 6), low = make('spod', f.s * 55, -3, 2); return { ...f, mid, low, m0: mid.position.clone(), q1: new THREE.Quaternion().setFromUnitVectors(V(f.s * .12, -1, 0).normalize(), V(Math.sin(f.a), .02, Math.cos(f.a)).normalize()), t: -1, th: 0, w: 0, hit: 0, landed: false };
    });
    this.part('srodP', bone, [at(16, -13, 62, 0, 1, 1.4), at(-150, -10, -52, .4, 1, 1.3)], { only: BONE });
    // czaszka i osobno żuchwy, które drżą
    this.part('czaszka', bone); const eye = this.eyeGlow = this.glowMat(.7, 2.8, 2.6);
    this.eyes = [1, -1].map((s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 12), eye); m.position.set(s * 29.5, 77.5, -113); m.userData.x = s * 29.5; g.add(m); return m; });
    this.jaws = ['P', 'L'].map((S, i) => { const j = new THREE.Group(), x = i ? -33 : 33, m = this.part('zuchwa' + S, bone); m.geometry.translate(-x, -75, 152); j.position.set(x, 75, -152); j.add(m); g.add(j); return j; });
    // omszali strażnicy: niektórym odpadł hełm i leży obok
    const guards = GUARDS.flatMap((z, i) => [at(-54, -1, z, Math.PI / 2, 1.05, 0, .05 * (i % 3 - 1)), at(54, -1, z, -Math.PI / 2, 1.05, i === 2 ? .1 : 0)]), up = at(0, 28.1, .2), off = (i) => i % 4 === 1;
    this.part('straznik', rock, guards); this.part('obrost', weed, guards);
    this.part('helm', rock, [...guards.filter((_, i) => !off(i)).map((m) => m.clone().multiply(up)), ...guards.filter((_, i) => off(i)).map((m) => m.clone().multiply(at(9.4, 2.4, -5.5, .8, 1, .5, 1.25)))]);
    this.part('tron', rock, [at(0, 0, THRONE)], { colors: { ...COLORS, kamien: 0x6f8a8c, ciemny: 0x33484d, zloto: 0xa8863e } });
    // dno: korale, gąbki, skały i kępy; nic niższego niż mag nie stoi bliżej niż 40 od środka
    const free = (x, z) => Math.hypot(x, z) > 45 && !(Math.abs(x) < 30 && z < 0 && z > -150) && !FALL.some((f) => Math.hypot(x - f.to[0], z - f.to[2]) < 13) && !GUARDS.some((q) => Math.hypot(Math.abs(x) - 54, z - q) < 11), spots = (n, r0, r1, s0, s1) => { const L = []; for (let k = 0; k < n * 30 && L.length < n; k++) { const a = ri(0, TAU), r = ri(r0, r1), x = Math.sin(a) * r, z = Math.cos(a) * r; if (free(x, z)) L.push(at(x, 0, z, ri(0, TAU), ri(s0, s1))); } return L; };
    this.part('koralA', rock, [at(-48, 0, 1, 1, 1.5), at(47, 0, 22, 2, 1.4), at(-47, 0, -21, 3, 1.3), at(-44, 0, 63, 4, 1.5), at(-70, 0, -6, 5, 2.4), ...spots(5, 60, 100, 1.2, 2.2)]);
    this.part('koralB', rock, [at(46, 0, -58, 5, 1.4), at(-41, 0, -58, 0, 1.4), at(72, 0, -48, 1, 2.6), at(26, 0, 48, 2, 1.1), ...spots(5, 60, 100, 1.2, 2.2)]);
    this.part('gabka', rock, spots(9, 46, 84, .8, 1.5)); this.part('skaly', rock, spots(16, 47, 92, .8, 1.7)); this.part('kepa', weed, spots(26, 46, 96, .8, 1.7));
    this.part('slup', rock, [at(-90, -3, 60, 0, .95, 0, .1), at(-96, -3, -20, 1, 1.1, 0, -.14), at(94, -3, 20, 2, 1, 0, -.1), at(88, -3, -62, 3, .8, 0, .16), at(-86, -3, -96, 4, 1.05, .05), at(90, -3, 88, 5, 1.2, 0, .08)]);
    this.city('ruina', this.stone({ dol: [0, .05, .05], brzeg: [.04, .12, .13] }), this.glowMat(.13, .5, .5), 21, { kamien: 0x24454a, ciemny: 0x1a3438 }, R, () => true, .12);
    // życie: ławice, meduzy, drobinki, światło z góry
    this.schools = [this.school(210, this.stone({ brzeg: [.3, .6, .6], ciemno: .8 }), (t) => V(Math.sin(t * TAU) * 46, 66 + Math.sin(t * TAU * 2) * 10, Math.cos(t * TAU) * 78 - 10), 130, 1.4, R), this.school(100, this.glowMat(.3, .85, .85), (t) => V(70 + Math.sin(t * TAU) * 22, 27 + Math.sin(t * TAU * 3) * 6, Math.cos(t * TAU) * 60), 90, .9, R)];
    this.jelly([[-42, 34, 20, 2.4], [46, 44, -24, 3], [-48, 52, -50, 2.2], [42, 30, 50, 2], [-46, 66, -88, 2.4], [50, 58, -76, 2], [-54, 24, 64, 1.7], [30, 62, 78, 2.3], [-18, 70, 40, 1.6]]);
    this.shafts([[-8, 6, 13, 120, 22], [22, -30, 8, 120, 22], [-34, 40, 9, 120, 22], [30, 50, 7, 120, 22], [-30, -74, 7, 110, 14]]); this.motes();
    this.ghost = this.phantom(c);
    this.ring(0x1c3234); this.water = water(this.U); g.add(this.water);
  }

  // ============================================================ sala za życia
  palace() {
    const g = this.group, R = rand(4), m = this.stone({ dol: [.05, .035, .015], brzeg: [.2, .14, .05], ciemno: .8 }), lamp = candle(this.glowMat(3.4, 2.2, .8)), both = (z, y = 0) => [at(-54, y, z, Math.PI / 2, 1.05), at(54, y, z, -Math.PI / 2, 1.05)], guards = GUARDS.flatMap((z) => both(z)), GLOW = ['swiatlo', 'szyba', 'witraz'];
    this.part('luk', m, RIBS.map((z) => at(0, 0, z)), { skip: GLOW }); this.part('luk', lamp, RIBS.map((z) => at(0, 0, z)), { only: GLOW });
    const bays = [...RIBS.slice(1), 92].map((z) => at(0, 0, z)); this.part('maswerk', m, bays, { skip: GLOW }); this.part('maswerk', glass(this.U), bays, { only: GLOW }).renderOrder = 4;
    this.part('mur', m, [...RIBS.slice(1), 92].flatMap((z) => [at(-67, 0, z + 10, Math.PI / 2), at(67, 0, z + 10, -Math.PI / 2)]));
    const wall = [at(0, 56, -130), at(0, 56, 113, Math.PI)]; this.part('rozeta', m, wall); this.part('filar', m, [-1, 1].flatMap((s) => [at(s * 73, 0, -130), at(s * 73, 0, 113, Math.PI)]));
    for (const [k, c] of [['A', [.05, .5, .6]], ['B', [.9, .45, .06]], ['C', [.08, .2, .75]]]) { const w = this.part('witraz' + k, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }), wall); w.renderOrder = 3; }
    this.part('straznik', m, guards); this.part('helm', m, guards.map((q) => q.clone().multiply(at(0, 28.1, .2)))); this.part('tron', m, [at(0, 0, THRONE)], { skip: ['pakle', 'wodorost'] });
    const L = CANDLES.flatMap((z) => [at(-47, 0, z), at(47, 0, z)]); this.part('swiecznik', m, L, { skip: GLOW }); this.part('swiecznik', lamp, L, { only: GLOW });
    this.city('wieza', this.stone({ dol: [.03, .10, .09], brzeg: [.1, .25, .2], ciemno: .8 }), this.glowMat(2.4, 1.6, .6), 22, { kamien: 0x9cae94, plotno: 0x2a6a8a, zloto: 0xc89a48, ciemny: 0x6a7a68 }, R, (x, z) => !(z < -120 && Math.abs(x) < 165), .0);
    const parts = {}; for (const k of ['glowa', 'uszyP', 'uszyL', 'zywaZP', 'zywaZL', 'powieka']) parts[k] = fuse(this.sets[k], GOLD); parts.okoG = fuse(this.sets.oko.filter((p) => p.mat === 'oko'), GOLD); parts.okoC = fuse(this.sets.oko.filter((p) => p.mat !== 'oko'), GOLD);
    this.beast = new Leviathan(g, parts, (o) => this.stone(o));
    this.schools = [this.school(230, this.glowMat(1.3, .9, .4), (t) => V(Math.sin(t * TAU) * 134, 58 + Math.sin(t * TAU * 3) * 22, Math.cos(t * TAU) * 150 - 6), 170, 1.6, R)];
    this.shafts([[-14, 4, 14, 120, 20], [24, -44, 9, 120, 20], [-30, 52, 10, 120, 20]]); this.ring(0xd8c8a4);
  }

  /** Miasto za salą. pick(x, z): gdzie wolno stać wieży; bow: o ile się przechylają. */
  city(key, mat, light, n, colors, R, pick, bow) {
    const list = [[], [], []]; for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU, r = 158 + R() * 56, x = Math.sin(a) * r, z = Math.cos(a) * r - 20; if (pick(x, z)) list[i % 3].push(at(x, -8, z, R() * 3, .9 + R() * .6, (R() * 2 - 1) * bow, (R() * 2 - 1) * bow)); }
    list.forEach((l, i) => { if (!l.length) return; this.part(key + i, mat, l, { skip: ['okno'], colors }); this.part(key + i, light, l, { only: ['okno'] }); });
  }
  /** Posadzka nawy poza polem walki. */
  ring(color) { const f = this.floor = new THREE.Mesh(new THREE.RingGeometry(30.6, 230, 96, 1).rotateX(-Math.PI / 2), toon({ color, hatch: true })); f.position.y = -.05; f.receiveShadow = true; this.group.add(f); }
  /** Ławica: n ryb na pętli path(0..1), jedno okrążenie trwa loop sekund. Od mocnego ciosu rozpryskuje się i powoli wraca. */
  school(n, mat, path, loop, size, R) {
    const K = 256, P = new Float32Array(K * 3); for (let i = 0; i < K; i++) path(i / K).toArray(P, i * 3);
    const mesh = this.part('ryba', mat, Array.from({ length: n }, () => at(0, 0, 0))); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const fish = Array.from({ length: n }, () => { const u = R(); return { u: (u + Math.sin(u * 40) * .02 + 1) % 1, k: .96 + R() * .08, ox: (R() * 2 - 1) * 5, oy: (R() * 2 - 1) * 4, oz: (R() * 2 - 1) * 5, ph: R() * TAU, s: size * (.7 + R() * .7), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0 }; });
    return { mesh, fish, P, K, loop };
  }
  swim(S, dt, t) {
    const { P, K } = S, M = S.mesh.instanceMatrix.array; let i = 0;
    for (const f of S.fish) {
      f.u += dt / S.loop * f.k; if (f.u >= 1) f.u -= 1; const q = f.u * K, a = Math.floor(q), b = (a + 1) % K, r = q - a, k = a * 3, l = b * 3, m = ((a + 2) % K) * 3;
      f.vx += (-f.x * .5 - f.vx * 1.1) * dt; f.vy += (-f.y * .5 - f.vy * 1.1) * dt; f.vz += (-f.z * .5 - f.vz * 1.1) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const w = t * .7 + f.ph, x = P[k] + (P[l] - P[k]) * r + f.ox + Math.sin(w) * 1.4 + f.x, y = P[k + 1] + (P[l + 1] - P[k + 1]) * r + f.oy + Math.sin(w * .83) + f.y, z = P[k + 2] + (P[l + 2] - P[k + 2]) * r + f.oz + Math.cos(w * .9) * 1.4 + f.z;
      // patrzy tam, dokąd płynie: droga ławicy, własne kołysanie i ucieczka razem
      const sp = K / S.loop, e = 1 - r; let dx = ((P[l] - P[k]) * e + (P[m] - P[l]) * r) * sp + Math.cos(w) * 1 + f.vx, dy = ((P[l + 1] - P[k + 1]) * e + (P[m + 1] - P[l + 1]) * r) * sp + Math.cos(w * .83) * .6 + f.vy, dz = ((P[l + 2] - P[k + 2]) * e + (P[m + 2] - P[l + 2]) * r) * sp - Math.sin(w * .9) * .9 + f.vz;
      let n = 1 / Math.max(.001, Math.hypot(dx, dy, dz)); dx *= n; dy *= n; dz *= n; let sx = dz, sz = -dx; n = 1 / Math.max(.05, Math.hypot(sx, sz)); sx *= n; sz *= n; const wag = Math.sin(t * 5 + f.ph * 3) * .12; dx += sx * wag; dz += sz * wag;
      const s = f.s, ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx; M[i] = sx * s; M[i + 1] = 0; M[i + 2] = sz * s; M[i + 4] = ux * s; M[i + 5] = uy * s; M[i + 6] = uz * s; M[i + 8] = dx * s; M[i + 9] = dy * s; M[i + 10] = dz * s; M[i + 12] = x; M[i + 13] = y; M[i + 14] = z; i += 16; f.px = x; f.py = y; f.pz = z;
    }
    S.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Meduzy: dzwon kurczy się i odpycha wodę, nici ciągną się za nim (shader), a ciosy odsuwają je na bok. */
  jelly(list) {
    this.bells = list.map(([x, y, z, s], i) => ({ x, y, z, s, ph: i * 1.7, dx: 0, dy: 0, dz: 0, vx: 0, vy: 0, vz: 0 })); const geo = fuse(this.sets.meduza, {}), ph = new Float32Array(list.map((_, i) => i * 1.7));
    geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); const m = this.jellies = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: true, uniforms: this.U,
      vertexShader: `uniform float uT; attribute float aPh; varying vec3 vN, vV; varying float vY; void main(){ vec3 p = position; vY = p.y; float w = uT * 1.25 + aPh, q = .5 + .5 * sin(w), low = 1. - smoothstep(-.3, 1.3, p.y);
        if (p.y > -.4 && length(p.xz) > .9) p.xz *= 1. - .22 * q * low; else if (p.y < -.05) { float k = -p.y; p.xz *= 1. - .16 * sin(w - k * .55); p.x += sin(uT * .9 + aPh + k * .7) * k * .10; p.z += cos(uT * .75 + aPh * 2. + k * .6) * k * .10; p.y *= 1. + .07 * sin(w - .8); }
        vec4 W = modelMatrix * instanceMatrix * vec4(p, 1.); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - W.xyz); gl_Position = projectionMatrix * viewMatrix * W; }`,
      fragmentShader: 'uniform float uWarm, uDim; varying vec3 vN, vV; varying float vY; void main(){ float e = 1. - abs(dot(normalize(vN), vV)); vec3 c = mix(vec3(.25, 1.1, 1.05), vec3(1.35, .92, .34), uWarm); gl_FragColor = vec4(c * (.35 + step(.5, e) * .45 + pow(e, 2.)) * uDim, .85); }',
    }), list.length); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m);
  }
  /** Snopy światła przez dziury w szkielecie albo przez szyby. */
  shafts(list) {
    const pos = [], nor = [], uv = [], idx = []; for (const [x, z, r, h, tx] of list) { const o = pos.length / 3; for (const t of [0, 1]) for (let j = 0; j <= 14; j++) { const a = j / 14 * TAU, q = r * (1.6 - t * .8); pos.push(x + tx * (1 - t) + Math.cos(a) * q, t * h, z + Math.sin(a) * q); nor.push(Math.cos(a), 0, Math.sin(a)); uv.push(t, j / 14); } for (let j = 0; j < 14; j++) idx.push(o + j, o + j + 1, o + 15 + j, o + 15 + j, o + j + 1, o + 16 + j); }
    const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...this.U, uC: { value: new THREE.Color(...(this.gold ? [.40, .28, .11] : [.12, .4, .42])) } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uT, uWarm, uDim; uniform vec3 uC; varying vec2 vU; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), vV)), 1.6), s = step(.45, fract(vU.y * 20. + uT * .03)) * .35 + .65; gl_FragColor = vec4(mix(uC, vec3(.5, .38, .15), uWarm) * e * s * smoothstep(0., .25, vU.x) * .26 * uDim, 1.); }' }));
    m.renderOrder = 6; m.frustumCulled = false; this.group.add(m);
  }
  /** Drobinki unoszące się w wodzie. */
  motes() {
    const n = 300, R = rand(3), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(R() * 2 - 1) * 60, R() * 70, (R() * 2 - 1) * 80], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.U,
      vertexShader: 'uniform float uT; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + uT * (.5 + fract(p.x) * .7), 70.); p.x += sin(uT * .3 + p.z) * 2.; p.z += cos(uT * .26 + p.x * .5) * 2.; vA = smoothstep(0., 4., p.y) * (1. - smoothstep(60., 70., p.y)); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(110. / -v.z, 1., 5.); }',
      fragmentShader: 'uniform float uWarm, uDim; varying float vA; void main(){ gl_FragColor = vec4(mix(vec3(.4, .8, .8), vec3(1.1, .85, .4), uWarm) * uDim, vA * .55); }' })); m.frustumCulled = false; this.group.add(m);
  }
  /** Duch żywego cielska na kościach, widoczny w fazie III. */
  phantom(c) {
    const pos = [], nor = [], uv = [], idx = [], M = 60, K = 22; for (let i = 0; i <= M; i++) { const t = i / M, p = c.getPointAt(1 - t * .75), r = 17 * (1 - t * .6); for (let j = 0; j <= K; j++) { const a = j / K * TAU; pos.push(p.x + Math.sin(a) * r, p.y + Math.cos(a) * r, p.z); nor.push(Math.sin(a), Math.cos(a), 0); uv.push(t * 46, j / K * 22); } }
    for (let i = 0; i < M; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j; idx.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2); }
    const tube = new THREE.BufferGeometry(), head = fuse(this.sets.glowa.filter((p) => p.mat === 'skora'), {}); tube.setIndex(idx); tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tube.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); tube.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    { const p = head.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = p.getZ(i) * .24; u[i * 2 + 1] = Math.atan2(p.getX(i), p.getY(i) - 66) / TAU * 26; } head.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
    this.uGhost = { value: 0 }; const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...this.U, uA: this.uGhost },
      vertexShader: 'varying vec2 vU; varying vec3 vW, vN, vV; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; vV = normalize(cameraPosition - vW); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uA, uDim; varying vec2 vU; varying vec3 vW, vN, vV; ${NOISE} void main(){ vec2 q = vU; q.y += mod(floor(q.x), 2.) * .5; vec2 c = vec2(fract(q.x), fract(q.y) - .5); float d = length(vec2(c.x, c.y * 1.25)), e = smoothstep(.78, .84, d) * (1. - smoothstep(.92, .98, d)), r = pow(1. - abs(dot(normalize(vN), vV)), 2.);
        float k = smoothstep(.40, .72, nn(vW * vec3(.05, .05, .035) + vec3(0., 0., uT * .16))); gl_FragColor = vec4(vec3(1.5, .95, .3) * (r * .6 + e * .4) * k * uA * uDim, 1.); }` });
    const g = new THREE.Group(); for (const q of [tube, head]) { const m = new THREE.Mesh(q, mat); m.renderOrder = 5; m.frustumCulled = false; g.add(m); } g.visible = false; this.group.add(g); return g;
  }

  set(on) { this.group.visible = on; if (!on && !this.gold) this.shatter(false); }
  /** Barwy wody za salą: [dół, środek, góra]; time: przez ile sekund się zmieniają. */
  tint(c, time = 0) { this.tones = c; this.tonePace = time; if (!time) this.mixTone(1); }
  mixTone(k) { const u = this.dome.material.uniforms; ['uL', 'uM', 'uH'].forEach((n, i) => { const v = u[n].value, c = this.tones[i]; v.set(v.x + (c[0] - v.x) * k, v.y + (c[1] - v.y) * k, v.z + (c[2] - v.z) * k); }); }

  /** Faza III: kości pękają złotem i trzy żebra spadają poza pole walki. false stawia salę z powrotem. */
  shatter(on, G = null) {
    if (this.gold || on === this.broken) return; this.broken = on; this.G = G; this.cold = false;
    for (const f of this.fall) { f.t = on ? -f.at : -1; f.th = f.w = f.hit = 0; f.landed = f.told = false; f.mid.position.copy(f.m0); f.mid.quaternion.identity(); f.low.rotation.set(0, 0, 0); }
    if (on) this.scare(V(0, 0, 0), 1); else { this.U.uVein.value = this.U.uWarm.value = this.uGhost.value = 0; this.ghost.visible = false; }
  }
  /** Złote światło w kościach gaśnie (Król wrócił na tron). */
  cool() { this.cold = true; }
  topple(dt) {
    const fx = this.G?.fx, puff = (p, n, sp) => fx?.burst(p, { n, color: [.62, .56, .42], speed: sp, up: 3, size: .5, gravity: 5, life: 1.5 });
    for (const f of this.fall) {
      if (f.landed && f.hit > 1) continue; f.t += dt; if (f.t < 0) { const q = Math.max(0, 1 + f.t / .5); f.mid.position.x = f.m0.x + Math.sin(f.t * 34) * .22 * q; f.low.rotation.z = Math.sin(f.t * 30) * .004 * q; continue; }
      if (!f.told) { f.told = true; play('pekniecie'); puff(V(f.s * 64, 78, f.m0.z), 14, 6); puff(V(f.s * 69, 52, f.m0.z), 14, 6); }
      // środek żebra: spada w wodzie ciężko i obraca się na bok; po uderzeniu raz się lekko odbija
      const H = f.m0.y - f.to[1], D = Math.sqrt(2 * H / 34), k = Math.min(1, f.t / D), e = sm(k, 0, 1), after = f.t - D;
      f.mid.position.set(f.m0.x + (f.to[0] - f.m0.x) * (.35 * k + .65 * e), f.m0.y - H * k * k, f.m0.z + (f.to[2] - f.m0.z) * (.35 * k + .65 * e)); f.mid.quaternion.identity().slerp(f.q1, e * .35 + k * k * .65);
      if (after > 0) { if (f.hit < 1) { f.hit = 1; play('boom'); fx?.shake(.28); puff(V(...f.to).setY(.8), 40, 9); } const B = .62; if (after < B) f.mid.position.y = f.to[1] + 4 * 1.3 * (after / B) * (1 - after / B); else f.hit = 2; }
      // dół: stopa zostaje w posadzce, a reszta przewraca się na zewnątrz
      if (!f.landed) { f.w += (.16 + 1.5 * Math.sin(f.th + .2)) * dt; f.th += f.w * dt; const E = 1.02; if (f.th > E) { f.th = E; if (f.w > .25) { f.w *= -.2; if (!f.slam) { f.slam = true; play('thud'); fx?.shake(.2); puff(V(f.s * 88, 2, f.m0.z), 40, 9); } } else { f.landed = true; f.slam = false; } } f.low.rotation.z = -f.s * f.th; }
    }
  }
  /** Mocny cios w miejscu o: ryby i meduzy uciekają, szczęka drży. p: siła 0..1. */
  scare(o, p) {
    this.shakeT = Math.max(this.shakeT, p); const kick = (q, x, y, z, k) => { const dx = x - o.x, dy = y - o.y - 4, dz = z - o.z, d = Math.max(6, Math.hypot(dx, dy, dz)), v = p * k * 60 / (30 + d) / d; q.vx += dx * v; q.vy += dy * v * .5; q.vz += dz * v; };
    for (const S of this.schools) for (const f of S.fish) kick(f, f.px, f.py, f.pz, 24 + 14 * Math.sin(f.ph)); for (const b of this.bells ?? []) kick(b, b.x, b.y, b.z, 11);
  }

  update(dt, t, dark, G) {
    if (!this.gold) starzej(dt); if (!this.group.visible) return; const U = this.U, boss = G?.boss, tr = G?.fx.trauma ?? 0; U.uT.value = t; U.uDim.value = 1 - dark * .7;
    if (this.tonePace) { this.mixTone(1 - Math.exp(-3 / this.tonePace * dt)); }
    for (const m of this.glows ?? []) { const [r, g, b] = m.userData.rgb, k = 1 - dark * .6; m.color.setRGB(r * k, g * k, b * k); }
    if (tr > this.last + .3 && boss) { this.scare(boss.pos, clamp((tr - this.last) * 1.15, 0, 1)); if (!this.gold && tr > .7) for (let i = 0; i < 3; i++) { const s = Math.random() < .5 ? -1 : 1; G.fx.burst(V(s * (24 + Math.random() * 34), 82, RIBS[Math.floor(Math.random() * 10)]), { n: 8, color: [.5, .5, .4], speed: 2, size: .35, gravity: 7, life: 2.4 }); } } this.last = tr;
    this.shakeT *= Math.exp(-1.7 * dt); this.jaw += (this.shakeT - this.jaw) * (1 - Math.exp(-14 * dt)); if (this.jaw < .002) this.jaw = 0;
    const tremble = this.jaw * (.55 + .28 * Math.sin(t * 21) + .17 * Math.sin(t * 33 + 1)); for (const S of this.schools) this.swim(S, dt, t);
    if (this.gold) { this.beast.update(dt, t, G?.player.pos ?? V(), tremble, dark, G?.world.tafla?.here !== 'gold', !!G?.finale.on); return; }
    this.jaws.forEach((j, i) => { j.rotation.x = -tremble * .032 * (i ? .8 : 1) - .004 * (1 + Math.sin(t * .4 + i)); });
    for (const b of this.bells) { b.vx += (-b.dx * .28 - b.vx * .9) * dt; b.vy += (-b.dy * .28 - b.vy * .9) * dt; b.vz += (-b.dz * .28 - b.vz * .9) * dt; b.dx += b.vx * dt; b.dy += b.vy * dt; b.dz += b.vz * dt; }
    this.bells.forEach((b, i) => { const w = t * .11 + b.ph; this.jellies.setMatrixAt(i, M.compose(P.set(b.x + Math.sin(w) * 5 + b.dx, Math.max(16, b.y + Math.sin(w * 1.7) * 4 - Math.cos(t * 1.25 + b.ph) * .5 * b.s * .4 + b.dy), b.z + Math.cos(w * .8) * 6 + b.dz), Q.setFromEuler(E.set(Math.sin(w * 2) * .16 - b.vz * .05, 0, Math.cos(w * 1.6) * .16 + b.vx * .05)), S3.setScalar(b.s))); }); this.jellies.instanceMatrix.needsUpdate = true;
    const e = this.eyeGlow, warm = U.uWarm.value, fl = (1 + this.jaw * .8 + .08 * Math.sin(t * 1.3)) * (1 - dark * .3), at0 = G?.player.pos; e.color.setRGB((.7 + 3.2 * warm) * fl, (2.6 - .2 * warm) * fl, (2.4 - 1.8 * warm) * fl);
    if (at0) for (const m of this.eyes) { const dx = at0.x - m.position.x, dy = at0.y - 77.5, dz = at0.z + 113, d = Math.hypot(dx, dy, dz), k = 1 - Math.exp(-3 * dt); m.position.x += (m.userData.x + dx / d * 2.6 - m.position.x) * k; m.position.y += (77.5 + dy / d * 2.2 - m.position.y) * k; }
    const on = this.broken && !this.cold ? 1 : 0, k = 1 - Math.exp(-1.6 * dt); U.uVein.value += (on - U.uVein.value) * k; U.uWarm.value += (on - U.uWarm.value) * k; this.uGhost.value += (on - this.uGhost.value) * (1 - Math.exp(-.8 * dt)); this.ghost.visible = this.uGhost.value > .01; if (!on && U.uVein.value < .01) U.uVein.value = 0;
    if (this.broken) this.topple(dt);
  }
}
const M = new THREE.Matrix4(), P = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = V();

/** Woda za salą w paru płaskich stopniach, z promieniami światła z góry. */
function dome(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(330, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uL: { value: V() }, uM: { value: V() }, uH: { value: V() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uDim; uniform vec3 uL, uM, uH; varying vec3 vW; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ return n2(p)*.55+n2(p*2.1+3.)*.28+n2(p*4.3+7.)*.17; }
      void main(){ vec3 d = normalize(vW - cameraPosition); float a = atan(d.x, -d.z), y = d.y, k = y + .05 * (fb(vec2(a * 5., y * 9.)) - .5);
        vec3 col = mix(uL, uM, smoothstep(-.04, .22, k)); col = mix(col, uH, smoothstep(.2, .75, k)); col = mix(col, floor(col * 26. + .5) / 26., .6);
        col += uH * smoothstep(.52, .66, fb(vec2(a * 9. + y * 1.6 + uT * .02, 2.))) * .3 * smoothstep(-.02, .5, y); gl_FragColor = vec4(col * uDim, 1.); }` })); m.renderOrder = -5; m.frustumCulled = false; return m;
}
/** Płomienie świeczników kładą się od wstrząsu i przygasają, a potem wracają. */
const candle = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uJolt = WSTRZAS; s.vertexShader = `${WSTRZAS_GL}\n${s.vertexShader.replace('#include <project_vertex>', `if (uJolt.w > 0.) { vec4 wq = vec4(transformed, 1.);
#ifdef USE_INSTANCING
 wq = instanceMatrix * wq;
#endif
 float J = jolt(wq.xz), hi = smoothstep(14.2, 17.6, transformed.y) * step(transformed.y, 18.5); transformed.x += J * 2.2 * hi; transformed.y -= min(1.9, abs(J) * 2.6) * hi; }
#include <project_vertex>`)}`; }; m.customProgramCacheKey = () => 'swieca'; return m; };
/** Szyby pałacu: prawie przezroczyste, jaśniejsze pod kątem. */
const glass = (U) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
  vertexShader: 'varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform float uDim; varying vec3 vW, vN; void main(){ float e = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.), s = step(.82, fract((vW.z + vW.y * .6) * .031)) * .5 + step(.93, fract((vW.z + vW.y * .6) * .031 + .3)) * .5; gl_FragColor = vec4(vec3(.75, 1., .9) * uDim, .03 + e * .12 + s * .05); }' });
/** Cienka woda na posadzce: kilka płynących błysków, bez kręgów, żeby nic nie udawało znacznika. */
function water(U) {
  return new THREE.Mesh(new THREE.CircleGeometry(230, 128).rotateX(-Math.PI / 2).translate(0, .06, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uFale: FALE },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uWarm, uDim; varying vec3 vW; ${FALE_GL} float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p = vW.xz; float r = length(p), f = pow(1. - abs(normalize(vW - cameraPosition).y), 3.), n = n2(vec2(p.x * .09 + p.y * .02 + uT * .05, p.y * .22 - uT * .08)) * .6 + n2(vec2(p.x * .21 - uT * .04, p.y * .47 + 3.)) * .4, g = smoothstep(.66, .69, n) * .35; vec3 fl = fale(p); g += min(.9, fl.z * .8 + max(0., fl.x + fl.y) * .16);
        gl_FragColor = vec4(mix(vec3(.07, .24, .26), vec3(.18, .22, .16), uWarm) * (.5 + f * .6 + g) * uDim, (.08 + f * .36 + g * .4) * (1. - smoothstep(150., 230., r))); }` }));
}

/** Posadzka pola walki: zwinięty lewiatan z łusek i cienka obręcz. Bez czerwieni i pełnych kół, żeby nic nie udawało znacznika. */
export function salaTextures(gold = false) {
  const S = 2048, c = S / 2, R = rand(77), make = () => { const cv = document.createElement('canvas'); cv.width = cv.height = S; return [cv, cv.getContext('2d')]; }, [cv, g] = make(), [ev, e] = make(), C = gold ? ['#d8c8a4', '#c4ae84', '#8fae9e', '#5e8a80', '#a8824a'] : ['#0e1a1c', '#142426', '#22403f', '#2c5250', '#4e4a34'];
  const pol = (a, r) => [c + Math.sin(a) * r, c + Math.cos(a) * r], shape = (pts, color) => { g.fillStyle = color; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); };
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S); g.fillStyle = C[0]; g.fillRect(0, 0, S, S); const q = S / 32;
  g.globalAlpha = .5; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = R() < .5 ? C[1] : C[0]; g.save(); g.translate(x * q + q / 2, y * q + q / 2); g.rotate((R() - .5) * .02); g.fillRect(-q / 2 + 2, -q / 2 + 2, q - 4, q - 4); g.restore(); } g.globalAlpha = 1;
  // spirala łusek: ogon w środku, głowa przy krawędzi od strony tronu; grzebień po zewnętrznej
  const r = (t) => 26 + t * (c * .9 - 26), an = (t) => t * 3.1 * TAU + 2.6, w = (t) => (.2 + .8 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * 96 * (t > .93 ? 1 - (t - .93) * 4 : 1);
  for (let i = 0; i < 90; i++) { const t = .08 + i / 90 * .84, a = an(t), q0 = r(t) + w(t) * .9; shape([pol(a - .02, q0), pol(a + .035, q0 + 40), pol(a + .03, q0)], C[4]); }
  for (let i = 0; i < 560; i++) { const t = i / 560, a = an(t), W = w(t); for (let k = -3; k <= 3; k++) { const [x, y] = pol(a, r(t) + k / 3.5 * W + (i % 2) * W / 7); g.beginPath(); g.ellipse(x, y, W / 5.4, W / 4.2, -a, 0, TAU); g.fillStyle = Math.abs(k) === 3 ? C[4] : (i + k) % 5 === 0 ? C[3] : C[2]; g.fill(); g.lineWidth = 3; g.strokeStyle = C[0]; g.stroke(); } }
  { const a = an(1); g.save(); g.translate(...pol(a, r(.985))); g.rotate(-a); g.fillStyle = C[3]; g.beginPath(); g.moveTo(-90, -78); g.quadraticCurveTo(60, -110, 190, -20); g.lineTo(196, 14); g.quadraticCurveTo(60, 100, -90, 78); g.fill(); g.fillStyle = C[4]; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(10, s * 58); g.quadraticCurveTo(-60, s * 110, -150, s * 92); g.quadraticCurveTo(-70, s * 80, -30, s * 44); g.fill(); } g.beginPath(); g.ellipse(46, -36, 20, 11, .3, 0, TAU); g.fill(); g.strokeStyle = C[0]; g.lineWidth = 5; g.beginPath(); g.moveTo(190, 0); g.quadraticCurveTo(110, 26, 30, 30); g.stroke(); g.restore(); }
  g.globalAlpha = .3; for (let i = 0; i < 200; i++) { let x = R() * S, y = R() * S; g.strokeStyle = gold ? '#8a7450' : '#05080a'; g.lineWidth = 1 + R() * 2.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (R() - .5) * 70; y += (R() - .5) * 70; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1;
  g.lineWidth = 26; g.strokeStyle = C[4]; g.beginPath(); g.arc(c, c, c * .972, 0, TAU); g.stroke(); e.lineWidth = 5; e.strokeStyle = '#6a6040'; e.beginPath(); e.arc(c, c, c * .972, 0, TAU); e.stroke();
  const tex = (k) => { const x = new THREE.CanvasTexture(k); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; }; return { map: tex(cv), glow: tex(ev) };
}
