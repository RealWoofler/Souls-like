import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { play } from './audio.js?v=87786119';

/**
 * Zmiana areny w tle menu: ostatni obraz starej areny staje się odbitką na cały ekran, pod nią przestawia się scena, a potem odbitka drze się i spada
 * tym samym gestem co plakat. Nowa arena jest najpierw drukiem, potem dostaje płaski kolor, a na końcu zwykły obraz.
 * Kartka to gotowe obrazki poruszane tylko przez transform, więc przeglądarka przesuwa ją płynnie nawet wtedy, gdy gra akurat coś liczy.
 */
const DRUK = {
  uniforms: { tDiffuse: { value: null }, uK: { value: 0 }, uR: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uK; uniform vec2 uR; varying vec2 vU;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float L(vec2 u){ return dot(texture2D(tDiffuse, u).rgb, vec3(.34, .5, .16)); }
    // farba jest tam, gdzie jest jaśniej niż dookoła: ciemna i jasna arena dają równie czytelną odbitkę
    float farba(vec2 u, vec2 e){ float s = L(u), a = 0.; for (int i = 0; i < 12; i++) { float q = float(i) * 2.399, r = i < 6 ? 9. : 34.; a += L(u + vec2(cos(q), sin(q)) * r * e); } a /= 12.; return smoothstep(-.004, .008, s - a * 1.08 - .014 + .05 * smoothstep(.5, .7, s)); }
    void main(){
      vec2 e = vec2(uR.y / uR.x, 1.) / 720., q = vU / e; vec3 c = texture2D(tDiffuse, vU).rgb; float z = n(q * .8) * .6 + n(q * .23) * .4, f = 0., v = 0.;
      if (uK < .9) { f = farba(vU, e); v = farba(vU - vec2(5., 4.) * e, e); }
      float sucho = step(.24, z);
      vec3 d = mix(vec3(.060, .040, .085), vec3(.42, .20, .80), v * sucho); d = mix(d, vec3(.86, .82, .74), f * sucho);
      vec2 p = vU + vec2(4., -3.) * e * (1. - smoothstep(.1, .5, uK)); vec3 g = texture2D(tDiffuse, p).rgb, plaski = floor(g * 6. + .5) / 6.; // druga płyta: płaski kolor, jeszcze trochę przesunięty
      float a = smoothstep(-.08, .08, uK * 2.3 - z - .02), b = smoothstep(-.12, .12, uK * 2.1 - .98 - z);
      vec3 o = mix(d, mix(plaski, d, f * .35), a); gl_FragColor = vec4(mix(o, c, b), 1.); }`,
};
const LEZY = 90, KOLOR = 440; // ile ms odbitka leży najkrócej; ile nowa arena nabiera kolorów

export class ZmianaAreny {
  constructor(G, spokoj) {
    this.G = G; this.spokoj = spokoj; this.stan = ''; // '' nic, 'lezy' odbitka zasłania arenę, 'spada' już się drze
    this.pass = G.world.post(new ShaderPass(DRUK), true); this.pass.enabled = false;
  }
  /** Obraz, który gracz teraz widzi, zostaje na kartce. Robi się raz na zmianę, a kolejne szybkie wybory leżą pod tą samą kartką. */
  zaslon() {
    if (this.spokoj.matches) return;
    this.od = performance.now(); this.szybko = false; if (this.stan === 'lezy') return;
    const { world } = this.G, src = world.renderer.domElement, W = src.width, H = src.height; if (!W || !H) return;
    this.stan = 'lezy'; const k = this.U.uK, was = this.pass.enabled ? k.value : 1; k.value = was > .5 ? 0 : k.value; this.pass.enabled = true; this.U.uR.value.set(W, H); world.render();
    this.box ??= this.buduj(); const [cala, lewa, prawa] = this.box.children; for (const c of [cala, lewa, prawa]) { c.getAnimations().forEach((a) => a.cancel()); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
    const g = cala.getContext('2d'); g.drawImage(src, 0, 0); k.value = 0; // teraz, póki obraz jeszcze jest w płótnie gry
    const K = rozdarcie(W, H); this.kawalek(lewa, cala, K, 0, W, H); this.kawalek(prawa, cala, K, W, W, H);
    cala.style.visibility = 'visible'; lewa.style.visibility = prawa.style.visibility = 'hidden'; this.box.hidden = false; this.petla();
  }
  get U() { return this.pass.uniforms; }
  buduj() { const b = document.createElement('div'); b.id = 'kt-odbitka'; b.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 3; i++) b.append(document.createElement('canvas')); this.G.world.renderer.domElement.after(b); return b; }
  /** Część odbitki po jednej stronie rozdarcia, z jasnym, postrzępionym brzegiem papieru. */
  kawalek(c, cala, K, brzeg, W, H) {
    const g = c.getContext('2d'), s = brzeg ? 1 : -1, u = H / 720, linia = (d) => { g.beginPath(); K.forEach(([x, y, w], i) => g[i ? 'lineTo' : 'moveTo'](x + s * d(w), y)); g.lineTo(brzeg, H + 2); g.lineTo(brzeg, -2); g.closePath(); };
    g.clearRect(0, 0, W, H); g.save(); linia(() => 0); g.fillStyle = '#e4dac6'; g.fill(); linia((w) => w * u); g.clip(); g.drawImage(cala, 0, 0); g.restore();
  }
  petla() {
    if (this.rusza) return; this.rusza = true; let znak = null, klatki = 0; const { G } = this, gl = G.world.renderer.getContext();
    const f = () => {
      const now = performance.now();
      if (this.stan === 'lezy') {
        if (!this.gotowa?.()) { klatki = 0; if (znak) { gl.deleteSync(znak); znak = null; } } // scena jeszcze się nie przestawiła
        else if (++klatki === 2) { znak = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } // nowa arena przeszła już przez całą klatkę
        else if (klatki > 2 && now - this.od >= (this.szybko ? 0 : LEZY) && (!znak || gl.getSyncParameter(znak, gl.SYNC_STATUS) === gl.SIGNALED || klatki > 60)) { if (znak) gl.deleteSync(znak); znak = null; klatki = 0; this.zedrzyj(now); }
      } else if (this.pass.enabled) { const k = this.szybko ? 1 : Math.min(1, Math.max(0, (now - this.t0 - 130) / KOLOR)); this.U.uK.value = k; if (k >= 1) { this.pass.enabled = false; } }
      if (this.stan || this.pass.enabled) requestAnimationFrame(f); else this.rusza = false;
    };
    requestAnimationFrame(f);
  }
  zedrzyj(now) {
    play('kdarcie', this.szybko ? .6 : 1); this.stan = 'spada'; this.t0 = now; this.U.uK.value = 0; const [cala, lewa, prawa] = this.box.children, T = this.szybko ? 260 : 400, W = innerWidth, H = innerHeight;
    lewa.style.visibility = prawa.style.visibility = 'visible'; cala.style.visibility = 'hidden';
    const idz = (el, k, delay) => el.animate(k, { duration: T, delay, fill: 'both' });
    const p = idz(prawa, [{ transform: 'none' }, { transform: `translate(${W * .012}px,${-H * .008}px) rotate(1.6deg)`, offset: .16, easing: 'cubic-bezier(.4,.05,.8,.6)' }, { transform: `translate(${W * .16}px,${H * 1.25}px) rotate(15deg)` }], this.szybko ? 0 : 45);
    const l = idz(lewa, [{ transform: 'none' }, { transform: `translate(${-W * .010}px,${-H * .012}px) rotate(-1.4deg)`, offset: .16, easing: 'cubic-bezier(.4,.05,.8,.6)' }, { transform: `translate(${-W * .24}px,${H * 1.4}px) rotate(-17deg)` }], 0);
    const nr = this.nr = (this.nr ?? 0) + 1; Promise.all([l.finished, p.finished]).then(() => { if (this.nr === nr && this.stan === 'spada') { this.stan = ''; this.box.hidden = true; if (this.szybko) for (const c of this.box.children) c.width = 0; } }, () => {}); // przerwana, gdy gracz już wybrał następnego; na czas walki obrazy oddają pamięć
  }
  /** Zaczyna się walka: kartka spada szybciej, a kolory są od razu zwykłe. */
  walka() { this.szybko = true; if (this.stan === 'spada') { this.U.uK.value = 1; this.pass.enabled = false; } }
}

/** Linia rozdarcia od góry do dołu, przez tę część areny, którą widać obok plakatu: [x, y, szerokość jasnego brzegu]. */
function rozdarcie(W, H) {
  let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [], u = H / 720; let x = W * .84, w = 6;
  for (let y = -4; y < H + 14 * u; y += (5 + r() * 13) * u) { const k = y / H, cel = W * (.84 - .20 * k + .035 * Math.sin(k * 7.)); x += (cel - x) * .45 + (r() - .5) * 17 * u; w += (3 + r() * 9 - w) * .5; L.push([x, y, w]); }
  L.push([x, H + 4, w]); return L;
}
