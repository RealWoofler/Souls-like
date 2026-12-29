import * as THREE from 'three';
import { Sala, salaTextures, FALE, FALE_GL } from './sala.js?v=cb0275b6';

/**
 * Tafla: posadzka sali, w której od fazy II widać drugi świat. Pod wodą odbija się nie zatopiona sala, tylko ta sama sala
 * przed zatonięciem, złota i cała. Odbicie to osobna scena (drugi świat) widziana z kamery odbitej w płaszczyźnie y = 0.
 * Kto jest w drugim świecie (Król po skoku), stoi w tamtej scenie i widać go tylko w tafli.
 * W fazie I odbicia nie ma wcale: nic się nie renderuje drugi raz.
 */
/** Światło świata widzianego w tafli: złotej sali albo zatopionej (gdy gracz jest już po złotej stronie). */
const SIDE = { gold: { fog: 0x2f8f8c, dens: .0013, hemi: [0xf0e2c0, 0x4a7a70, 1.7], sun: [0xfff0c8, 2.4], tones: [[.02, .17, .22], [.03, .33, .37], [.2, .62, .55]] }, toni: { fog: 0x07282c, dens: .0026, hemi: [0x7ab4b8, 0x123436, 1.4], sun: [0xc8f4f0, 2.0], tones: [[.006, .03, .036], [.012, .085, .1], [.05, .26, .29]] } };
const NORMAL = new THREE.Vector3(0, 1, 0), BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);

export class Tafla {
  constructor(renderer, models, sunk, main) {
    this.renderer = renderer; this.sunk = sunk; this.main = main; this.here = 'toni';
    // drugi świat: złota sala we własnej scenie, z własnym, ciepłym światłem
    const S = this.scene = new THREE.Scene(); S.fog = new THREE.FogExp2(0, .0013);
    this.hemi = new THREE.HemisphereLight(); S.add(this.hemi);
    this.sun = new THREE.DirectionalLight(); this.sun.position.set(-30, 60, 25); S.add(this.sun);
    this.gold = new Sala(S, models.sala, true); this.light('gold');
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera();
    /** Wspólne dla każdej posadzki, która jest taflą: obraz odbicia, jak go nałożyć, ile go widać i do jakiego promienia już sięga. */
    this.U = { uFale: FALE, uRefl: { value: this.rt.texture }, uReflM: { value: new THREE.Matrix4() }, uReflA: { value: 0 }, uReflO: { value: new THREE.Vector2() }, uReflR: { value: 0 }, uReflT: { value: 0 },
      uHoles: { value: [new THREE.Vector4(), new THREE.Vector4()] } }; // otwory przejścia: x, z, promień, ile otwarty
    this.amount = 0; this.radius = 0; this.grow = 0; this.holes = [null, null];
  }

  /** Tafla sięga od punktu (x, z) coraz dalej, aż obejmie całą salę. */
  light(side) { const L = SIDE[side], S = this.scene; S.fog.color.set(L.fog); S.fog.density = L.dens; (side === 'gold' ? this.gold : this.sunk).tint(L.tones); this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2]; this.sun.color.set(L.sun[0]); this.sun.intensity = L.sun[1]; }
  /** Druga strona tafli, czyli scena, w której stoi to, czego gracz nie ma w swoim świecie. */
  get other() { return this.here === 'gold' ? this.sunk : this.gold; }
  /**
   * Gracz przeszedł na drugą stronę: jego świat (główna scena) i świat w tafli zamieniają się salami, światłem i posadzką.
   * here: 'gold' (sala przed zatonięciem) albo 'toni' (zatopiona).
   */
  swap(G, here) {
    if (here === this.here) return; this.here = here; const mine = here === 'gold' ? this.gold : this.sunk, far = this.other;
    this.main.add(mine.group); this.scene.add(far.group); mine.set(true); far.set(true); this.light(here === 'gold' ? 'toni' : 'gold');
    if (!G) return;
    G.world.look(here === 'gold' ? 'zloto' : this.sunk.broken ? 'pekla' : 'sala'); this.tex ??= { toni: null, gold: salaTextures(true) }; this.tex.toni ??= { map: G.arena.top.map, glow: G.arena.top.emissiveMap };
    const t = this.tex[here]; G.arena.top.map = t.map; G.arena.top.emissiveMap = t.glow; G.arena.side.color.set(here === 'gold' ? 0x6a5a44 : 0x16262a);
  }
  /** Błysk przy przejściu przez taflę: na chwilę cały ekran zalewa złote światło. */
  flash() {
    const el = this.glare ??= Object.assign(document.body.appendChild(document.createElement('div')), { id: 'tafla-blysk' });
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;background:radial-gradient(circle at 50% 55%,#fff6dc 0%,#ffd88a 40%,rgba(120,200,210,.6) 100%);opacity:1;transition:none';
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'opacity .7s ease-out'; el.style.opacity = '0'; }));
  }
  /**
   * Otwór przejścia: w tym miejscu tafla otwiera się na drugi świat (złota krawędź, kręgi dookoła), a po chwili się zamyka.
   * Ten sam otwór widać po obu stronach, bo to stan tafli, nie sceny: kto przeszedł, wychodzi z niego po drugiej stronie.
   */
  pierce(x, z, R = 3.4, dur = 1.5) {
    let i = this.holes.findIndex((h) => !h); if (i < 0) i = this.holes[0].t > this.holes[1].t ? 0 : 1;
    this.holes[i] = { x, z, R, dur, t: 0 }; return i;
  }
  /** Przesuwa otwór (np. za spadającym magiem). */
  aim(i, x, z) { const h = this.holes[i]; if (h) { h.x = x; h.z = z; } }
  open(x, z, speed = 70) { this.U.uReflO.value.set(x, z); this.radius = 0; this.grow = speed; this.amount = 1; this.gold.set(true); }
  close(G) { this.swap(G, 'toni'); this.amount = 0; this.radius = 0; this.grow = 0; this.U.uReflA.value = 0; this.gold.set(false); }
  get on() { return this.amount > 0; }

  update(dt, t) {
    if (!this.on) return;
    this.radius = Math.min(260, this.radius + this.grow * dt); this.U.uReflR.value = this.radius; this.U.uReflA.value = this.amount; this.U.uReflT.value = t;
    this.holes.forEach((h, i) => { const v = this.U.uHoles.value[i]; if (!h) { v.w = 0; return; } h.t += dt; const open = Math.min(1, h.t / .22), shut = Math.max(0, (h.t - h.dur) / .4); v.set(h.x, h.z, h.R * (.2 + .8 * (1 - (1 - open) ** 3)) * (1 - shut * .9), Math.max(0, 1 - shut)); if (shut >= 1) this.holes[i] = null; });
  }

  /** Posadzka staje się taflą: dostaje odbicie drugiego świata (ze zmarszczkami i mocniejsze pod kątem). */
  floor(m) {
    if (m.userData.tafla) return m; m.userData.tafla = true;
    const was = m.onBeforeCompile, key = m.customProgramCacheKey(), U = this.U;
    m.onBeforeCompile = function (s, r) {
      was.call(this, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = `varying vec3 vTw;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vTw = (modelMatrix * vec4(transformed, 1.)).xyz;`)}`;
      s.fragmentShader = `uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflA, uReflR, uReflT; uniform vec2 uReflO; uniform vec4 uHoles[2]; varying vec3 vTw; ${FALE_GL}\n${s.fragmentShader.replace('#include <opaque_fragment>', `
        if (uReflA > 0.) {
          float rd = length(vTw.xz - uReflO), inR = 1. - smoothstep(uReflR - 4., uReflR, rd);
          vec4 rp = uReflM * vec4(vTw.x, 0., vTw.z, 1.);
          if (inR > 0.) {
            vec2 wob = vec2(sin(vTw.z * .55 + uReflT * 1.3) + sin(vTw.x * 1.3 - uReflT * 1.7) * .5, sin(vTw.x * .5 - uReflT * 1.1) + sin(vTw.z * 1.1 + uReflT * 1.9) * .5) * .004; vec3 fl = fale(vTw.xz); wob += fl.xy * .08;
            vec3 rc = texture2D(uRefl, rp.xy / rp.w + wob).rgb;
            float fres = .55 + .4 * pow(clamp(1. - abs(normalize(vTw - cameraPosition).y), 0., 1.), 2.);
            outgoingLight = mix(outgoingLight, rc + outgoingLight * .18, inR * fres * uReflA * .85) + (vec3(.7, 1., 1.02) * min(.9, fl.z) + vec3(.34, .30, .24) * clamp((fl.x - fl.y) * .8, -.9, .5)) * inR;
          }
          for (int i = 0; i < 2; i++) { // otwór przejścia: w środku drugi świat bez posadzki, złota krawędź, kręgi rozchodzą się po tafli
            vec4 H = uHoles[i]; if (H.w <= 0.) continue;
            vec2 dv = vTw.xz - H.xy; float d = length(dv), r = max(H.z, .01), inside = (1. - smoothstep(r * .8, r, d)) * H.w;
            vec2 sw = dv / max(d, .001) * sin(d * 3.2 - uReflT * 14.) * .012 * inside;
            vec3 hc = texture2D(uRefl, rp.xy / rp.w + sw).rgb;
            outgoingLight = mix(outgoingLight, hc * 1.25 + vec3(.35, .27, .12) * (1. - d / r), inside);
            float ring = smoothstep(r * .78, r * .96, d) * (1. - smoothstep(r * .96, r * 1.14, d)), rip = smoothstep(.55, 1., sin(d * 2.4 - uReflT * 10.)) * smoothstep(r * 3.2, r, d) * step(r, d);
            outgoingLight += (vec3(2.6, 2., .9) * ring + vec3(1., .8, .4) * rip * .45) * H.w;
          }
          float edge = smoothstep(uReflR - 3., uReflR - .6, rd) * (1. - smoothstep(uReflR - .6, uReflR + .4, rd)) * (1. - smoothstep(180., 250., uReflR));
          outgoingLight += vec3(1.1, .9, .5) * edge * uReflA;
        }
        #include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => key + 'tafla'; return m;
  }

  /** Rozgrzewka: obie sale w obu światach mają shadery i siatki na karcie, zanim tafla pierwszy raz się otworzy. */
  async warm(G) {
    const { compile } = G.world, a = this.amount, vis = this.gold.group.visible; this.gold.set(true);
    this.tex ??= { toni: null, gold: salaTextures(true) }; await this.tex.gold.ready;
    await Promise.all([compile(this.scene, this.scene), compile(this.gold.group, this.main), compile(this.sunk.group, this.scene)]).catch(() => {});
    this.amount = 1; this.render(G.camera); this.amount = a; if (!this.on) this.gold.set(vis);
    // złota posadzka: dwie duże tekstury, wysłane na kartę po jednej, w osobnych klatkach, a nie w chwili pierwszego przejścia
    for (const t of [this.tex.gold.map, this.tex.gold.glow]) { await new Promise((ok) => setTimeout(ok, 30)); this.renderer.initTexture(t); }
  }

  /** To samo po kawałku, gdy menu stoi bezczynnie: lista(korzeń) dzieli obiekty na porcje, partiami(scena, rysuj) rysuje je po kilka. */
  *kroki(G, lista, partiami) {
    const { world } = G, jest = (f) => { const vis = this.gold.group.visible, a = this.amount; this.gold.set(true); f(); this.amount = a; this.gold.set(vis); }, P = [];
    this.tex ??= { toni: null, gold: salaTextures(true) }; yield this.tex.gold.ready; for (const t of [this.tex.gold.map, this.tex.gold.glow]) { this.renderer.initTexture(t); yield; }
    for (const [root, at] of [[this.scene, this.scene], [this.gold.group, this.main], [this.sunk.group, this.scene]]) for (const l of lista(root)) { jest(() => P.push(world.kompiluj(l, at))); yield; }
    yield Promise.all(P).catch(() => {});
    yield* partiami(this.scene, () => { this.amount = 1; this.render(G.camera); }, jest);
  }

  /** Renderuje drugi świat z kamery odbitej w tafli (jak Reflector z Three.js, ale innej sceny). Przed głównym renderem. */
  render(camera) {
    if (!this.on) return;
    const R = this.renderer, size = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, size.x >> 1), h = Math.max(1, size.y >> 1);
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const c = this.cam, rot = new THREE.Matrix4().extractRotation(camera.matrixWorld), eye = camera.getWorldPosition(new THREE.Vector3());
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(eye);
    c.position.copy(eye).setY(-eye.y); c.up.set(0, 1, 0).applyMatrix4(rot).reflect(NORMAL); c.lookAt(look.setY(-look.y));
    c.far = camera.far; c.near = camera.near; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.U.uReflM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // ukośna płaszczyzna przycięcia: to, co pod taflą w drugim świecie, nie wchodzi w obraz
    const plane = new THREE.Plane(NORMAL.clone(), 0).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), P = c.projectionMatrix, q = new THREE.Vector4();
    q.x = (Math.sign(cp.x) + P.elements[8]) / P.elements[0]; q.y = (Math.sign(cp.y) + P.elements[9]) / P.elements[5]; q.z = -1; q.w = (1 + P.elements[10]) / P.elements[14];
    cp.multiplyScalar(2 / cp.dot(q)); P.elements[2] = cp.x; P.elements[6] = cp.y; P.elements[10] = cp.z + 1; P.elements[14] = cp.w;
    // posadzka i woda drugiego świata leżą w samej tafli: z dołu zasłoniłyby wszystko
    const flat = [this.other.floor, this.other.water].filter(Boolean), was = R.getRenderTarget(), shadow = R.shadowMap.autoUpdate; for (const f of flat) f.visible = false; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.rt); R.clear(); R.render(this.scene, c); R.setRenderTarget(was); R.shadowMap.autoUpdate = shadow; for (const f of flat) f.visible = true;
  }
}
