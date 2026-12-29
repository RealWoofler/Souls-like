import * as THREE from 'three';
import { malgorFloor } from './podloga.js?v=5c2f010f';
import { Surroundings } from './otoczenie.js?v=5c2f010f';
import { Teatr, deski } from './teatr.js?v=5c2f010f';
import { Sala, salaTextures } from './sala.js?v=5c2f010f';
import { Tafla } from './tafla.js?v=5c2f010f';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const ARENA_R = 30;

/** Wygląd świata: otchłań Malgora i teatr Dyrygenta. light/fog: [spokój, gniew], hemi: [niebo, ziemia], abyss: [spokój, gniew]. */
const THEMES = {
  otchlan: { light: [0xcfe0ff, 0xff9a80], fog: [0x141a2b, 0x2c1018], hemi: [0x9db8ee, 0x35223a], abyss: [[.10, .05, .28], [.55, .05, .06]] },
  teatr: { light: [0xffe6cc, 0xffc4a8], fog: [0x0a0c18, 0x1c070b], hemi: [0xb79aa6, 0x3a1a1c], teatr: 1 },
  /** paszcza lewiatana: dens = gęstość mgły, power = moc światła [słońce, niebo], tones = woda za salą [dół, środek, góra] */
  sala: { light: [0xc8f4f0, 0xc8f4f0], fog: [0x07282c, 0x07282c], dens: .0026, hemi: [0x7ab4b8, 0x123436], power: [2.2, 1.15], tones: [[.006, .03, .036], [.012, .085, .1], [.05, .26, .29]], sala: 1 },
  /** ta sama sala w fazie III: złote światło z pęknięć */
  pekla: { light: [0xffdca0, 0xffdca0], fog: [0x1a2a22, 0x1a2a22], dens: .0026, hemi: [0x9cb49c, 0x22342a], power: [2.3, 1.15], tones: [[.006, .03, .036], [.05, .085, .07], [.26, .2, .09]], sala: 1 },
  /** ta sama sala przed zatonięciem (świat po drugiej stronie tafli): ciepłe słońce przez okna */
  zloto: { light: [0xfff0c8, 0xfff0c8], fog: [0x2f8f8c, 0x2f8f8c], dens: .0013, hemi: [0xf0e2c0, 0x4a7a70], power: [1.95, 1.0], tones: [[.02, .17, .22], [.03, .33, .37], [.2, .62, .55]], sala: 1 },
};

// Zakrzywia obraz wokol czarnej dziury
const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: [new THREE.Vector2(.5, .5), new THREE.Vector2(.5, .5)] }, // 0: czarne dziury, 1: zryw maga
    uRadius: { value: [.1, .1] },
    uStrength: { value: [0, 0] },
    uAspect: { value: 1 },
    tDepth: { value: null },
    uPx: { value: new THREE.Vector2(.001, .001) },
    uHaze: { value: new THREE.Vector4() }, uHazeK: { value: new THREE.Vector3() }, // gorące powietrze wokół ostrza: odcinek na ekranie; [promień, siła, czas]
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth; uniform vec2 uCenter[2], uPx; uniform vec4 uHaze; uniform vec3 uHazeK;
    // 1 - głębokość jest liniowa na płaszczyznach, więc druga pochodna łapie tylko krawędzie i załamania
    float z(vec2 p){ return 1. - texture2D(tDepth, p).r; }
    float ink(vec2 p){
      float c = z(p), l = z(p - vec2(uPx.x,0.)), r = z(p + vec2(uPx.x,0.)), u = z(p + vec2(0.,uPx.y)), d = z(p - vec2(0.,uPx.y));
      float m = max(c, max(max(l,r), max(u,d)));
      float e = (abs(l + r - 2.*c) + abs(u + d - 2.*c)) / max(m, 1e-6);
      return smoothstep(.035, .09, e) * smoothstep(.0012, .003, m);
    }
     uniform float uRadius[2], uStrength[2], uAspect; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      for (int i = 0; i < 2; i++) if (abs(uStrength[i]) > 0.001) {
        vec2 d = uv - uCenter[i]; d.x *= uAspect;
        float R = uRadius[i], r = max(length(d), 1e-4);
        float fall = 1. - smoothstep(R, R * 5., r);
        float k = uStrength[i] * R * R / (r + R * .3) * fall;
        float a = uStrength[i] * 1.2 * fall * fall;
        vec2 n = d / r;
        n = mat2(cos(a), -sin(a), sin(a), cos(a)) * n;
        vec2 p = n * max(r - k, 0.);
        p.x /= uAspect;
        uv = clamp(uCenter[i] + p, 0.001, 0.999);
      }
      if (uHazeK.y > 0.) {
        vec2 a = (uv - uHaze.xy) * vec2(uAspect, 1.), b = (uHaze.zw - uHaze.xy) * vec2(uAspect, 1.); float d = length(a - b * clamp(dot(a, b) / max(dot(b, b), 1e-6), 0., 1.)) / uHazeK.x;
        if (d < 1.) { vec2 q = a / uHazeK.x * 9.; float T = uHazeK.z; uv += vec2(sin(q.y * 1.7 - T * 11. + sin(q.x * 1.3 + T * 3.)), .6 * cos(q.x * 1.9 + q.y - T * 9.)) * uHazeK.x * uHazeK.y * .030 * (1. - smoothstep(.45, 1., d)) * smoothstep(.16, .42, d); }
      }
      vec4 col = texture2D(tDiffuse, uv);
      // świecące efekty leżą na konturach, więc jasne piksele zostają jasne
      float lum = max(col.r, max(col.g, col.b));
      gl_FragColor = vec4(mix(col.rgb, vec3(.008,.006,.02), ink(uv) * (1. - smoothstep(.8, 1.6, lum)) * smoothstep(.35, .95, col.a)), 1.); // ogień maga zostawia w alfie ślad: tam nie widać konturów z tła
    }`,
};

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('shadery'); // opis błędów shaderów kosztował przy zmianie areny nawet 0,3 s; przy pisaniu shaderów włącza go adres z ?shadery
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x141a2b, 0.0085);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
  camera.rotation.order = 'YXZ';

  const hemi = new THREE.HemisphereLight(0x9db8ee, 0x35223a, 1.5); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xcfe0ff, 2.6);
  moon.position.set(22, 42, 18);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 5, far: 110 });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.05;
  scene.add(moon);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uRage: { value: 0 }, uDark: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        uniform float uTime, uRage, uDark; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.71)))*43758.5); }
        float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.1; a*=.5; } return s; }
        void main(){
          vec3 p = normalize(vP);
          vec3 col = mix(vec3(.030,.040,.085), vec3(.008,.011,.030), smoothstep(-.1,.8,p.y));
          float f = fbm(p*3. + vec3(uTime*.01,0.,0.));
          col += vec3(.16,.045,.13) * smoothstep(.45,.85,f) * 1.5;
          col += vec3(.03,.13,.17) * smoothstep(.5,.9,fbm(p*4.+7.));
          float s = h(floor(p*190.));
          col += vec3(.9,.95,1.) * step(.9983, s) * (.5 + .5*sin(uTime*2. + s*9000.));
          col = mix(col, vec3(col.r*2.2+.03, col.g*.55, col.b*.6), uRage);
          col = mix(col, vec3(.95,.07,.10) * dot(col, vec3(.6,.5,.4)) * .9, uDark);
          gl_FragColor = vec4(col, 1.);
        }`,
    })
  );
  scene.add(sky);

  const { map, glow, ready: floorReady } = malgorFloor();
  // wir otchłani pod areną, widoczny przez dziury po płytach
  const abyss = new THREE.Mesh(new THREE.CircleGeometry(75, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uRage: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } },
    vertexShader: "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform float uTime, uRage; uniform vec3 uA, uB; varying vec2 vP;
      void main(){ float r=length(vP), a=atan(vP.y,vP.x);
        float s=sin(a*5.+r*.22-uTime*1.3)*.5+.5; s*=sin(a*3.-r*.35+uTime*.9)*.5+.5;
        vec3 c=mix(uA,uB,uRage);
        gl_FragColor=vec4(c*(.35+s*1.9), 1.-smoothstep(35.,75.,r)); }`,
  }));
  abyss.position.y = -32;
  scene.add(abyss);
  let mood = 0, moodTo = 0, dark = 0, darkTo = 0;
  const darkLight = new THREE.Color(0xff8a78), darkFog = new THREE.Color(0x12040a);
  const calmLight = new THREE.Color(0xcfe0ff), rageLight = new THREE.Color(0xff9a80), calmFog = new THREE.Color(0x141a2b), rageFog = new THREE.Color(0x2c1018);

  const FOG = .0085, POWER = [2.6, 1.5], power = [...POWER]; let aim = null, pace = 0; // aim: motyw, do którego światło płynnie dochodzi
  const shine = (T, k) => { const c = (a, b) => a.lerp(tint.set(b), k); c(calmLight, T.light[0]); c(rageLight, T.light[1]); c(calmFog, T.fog[0]); c(rageFog, T.fog[1]); c(hemi.color, T.hemi[0]); c(hemi.groundColor, T.hemi[1]); scene.fog.density += ((T.dens ?? FOG) - scene.fog.density) * k; (T.power ?? POWER).forEach((p, i) => { power[i] += (p - power[i]) * k; }); }, tint = new THREE.Color();
  let teatr = null, stage = null, sala = null, tafla = null, floorS = null, theme = 'otchlan'; let own = null; let around = null; // own: arena z własnego pliku (addTheme); posągi, wieże i ruiny poza areną

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const lens = new ShaderPass(LensShader);
  // głębię trzeba wziąć z bufora, do którego w tej klatce narysowano scenę
  const lensRender = lens.render.bind(lens);
  lens.render = (r, write, read, ...rest) => { lens.uniforms.tDepth.value = read.depthTexture; lensRender(r, write, read, ...rest); };
  composer.addPass(lens);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .55, 1.0));
  composer.addPass(new OutputPass());

  // skompilowany program zostaje do końca gry: następny efekt tego samego rodzaju nie kompiluje shadera od nowa (zwykle zwalnia go dispose() materiału)
  const programs = renderer.info.programs, kept = new WeakSet();
  const keepPrograms = () => { for (const p of programs) if (!kept.has(p)) { kept.add(p); p.usedTimes++; } };
  // Własny shader (ShaderMaterial) ma w Three.js numer tylko póki żyje choć jeden materiał z tym kodem. Gdy efekt znikał,
  // numer przepadał i następny taki sam efekt kompilował shader od nowa. Przy pierwszym dispose() zostaje więc jedna niewidoczna kopia.
  const spare = new THREE.Mesh(new THREE.PlaneGeometry()), copies = new Set(), dispose = THREE.ShaderMaterial.prototype.dispose;
  THREE.ShaderMaterial.prototype.dispose = function () {
    const key = this.vertexShader + '\0' + this.fragmentShader + JSON.stringify(this.defines);
    if (!copies.has(key) && renderer.properties.get(this).currentProgram) { copies.add(key); spare.material = this.clone(); compile(spare); }
    dispose.call(this);
  };

  /** Kompiluje shadery tak jak w grze: scena idzie do bufora efektów, nie prosto na ekran (inne kolory i tonowanie = inny shader). */
  const compile = (obj, at = scene) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const p = renderer.compileAsync(obj, camera, at); renderer.setRenderTarget(was); keepPrograms(); return p; };

  // Próba areny, której jeszcze nie widać: ta sama zawartość sceny, ale osobny licznik świateł, więc widoczna arena nie ustawia przez to swoich shaderów od nowa.
  const proba = new THREE.Scene(); proba.children = scene.children; proba.fog = scene.fog;
  const mamTeatr = (models) => { if (!teatr) { teatr = new Teatr(scene, models); teatr.set(false); } }, mamSale = (models) => { if (!sala) { sala = new Sala(scene, models.sala); sala.set(false); } };
  const mamTafle = (models) => { if (!tafla) { tafla = new Tafla(renderer, models, sala, scene); tafla.floor(sala.floor.material); tafla.floor(tafla.gold.floor.material); } };

  let w = 0, h = 0;
  function resize() {
    const nw = window.innerWidth, nh = window.innerHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw; h = nh;
    const pr = Math.min(window.devicePixelRatio, 1.5);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    composer.setPixelRatio(pr); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    lens.uniforms.uAspect.value = camera.aspect;
    lens.uniforms.uPx.value.set(1.25 / (w * pr), 1.25 / (h * pr)).multiplyScalar(pr);
  }
  resize();

  const v = new THREE.Vector3();
  return {
    renderer, scene, camera, floorTextures: { map, glow }, floorReady, compile,
    /** Dokłada przejście obrazu zaraz za soczewką (rozcięty obraz w Cięciu Ciszy) albo na sam koniec, już w kolorach ekranu (druk w menu); wyłączone nic nie kosztuje. */
    post(pass, koniec = false) { if (koniec) composer.addPass(pass); else composer.insertPass(pass, 2); pass.setSize(w, h); return pass; },
    surround(model) { around = new Surroundings(scene, model); },
    /** Zmienia całe otoczenie razem z przeciwnikiem. Teatr powstaje dopiero przy pierwszym użyciu. */
    get teatr() { return teatr; },
    get sala() { return sala; },
    get tafla() { return tafla; },
    /** Samo światło, mgła i niebo motywu (bez wymiany dekoracji): np. po przejściu na drugą stronę tafli. */
    look(name, time = 0) {
      const T = THEMES[name]; aim = time ? T : null; pace = time; if (!time) shine(T, 1); if (T.abyss) { abyss.material.uniforms.uA.value.setRGB(...T.abyss[0]); abyss.material.uniforms.uB.value.setRGB(...T.abyss[1]); }
      if (T.tones) (tafla?.here === 'gold' ? tafla.gold : sala).tint(T.tones, time);
    },
    get theme() { return theme; },
    /** Obrazy podłogi tego motywu, malowane w osobnym wątku (ready = gotowe). */
    podloga(name) { const T = THEMES[name]; return T.own ? T.own.floor : T.teatr ? stage ??= deski() : T.sala ? floorS ??= salaTextures() : { map, glow, ready: floorReady }; },
    /** Dekoracje motywu po kawałku (przygotowanie.js); nic z tego jeszcze nie widać. */
    *dekoracje(name, models) { const T = THEMES[name]; if (T?.teatr && !teatr) { mamTeatr(models); yield; } if (T?.sala && !tafla) { mamSale(models); yield; mamTafle(models); yield; } },
    /** Shadery kilku obiektów areny, której jeszcze nie widać. */
    kompiluj(list, at = proba) { return compile({ traverse: (f) => list.forEach(f), traverseVisible() {} }, at); },
    /** Rysuje próbę do bufora, który i tak zaraz nadpisze zwykła klatka: siatki, obrazy i shadery trafiają na kartę. */
    rysujProbe() { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(proba, camera); renderer.setRenderTarget(was); keepPrograms(); },
    /** Motyw areny, która trzyma się w osobnym pliku: own = { floor, set(on), update(dt, t, mrok, boss) }. */
    addTheme(name, T) { THEMES[name] = T; },
    setTheme(name, models) {
      const T = THEMES[name]; theme = name; if (T.teatr) { mamTeatr(models); stage ??= deski(); } if (T.sala) { mamSale(models); floorS ??= salaTextures(); mamTafle(models); }
      tafla?.close();
      around?.set(name === 'otchlan'); teatr?.set(!!T.teatr); sala?.set(!!T.sala); own?.set(false); own = T.own ?? null; own?.set(true); sky.visible = abyss.visible = !T.sala && !T.teatr && !own; // sala, teatr i własne areny mają swoje tło
      this.look(name); return own ? own.floor : T.teatr ? stage : T.sala ? floorS : this.floorTextures;
    },
    /** 0 = spokój, 1 = pełny gniew: niebo, światło i otchłań czerwienieją */
    setMood(k) { moodTo = k; if (!k) mood = 0; },
    /** 1 = mrok super ataku: światło gaśnie, niebo i kryształy zachodzą krwią */
    setDark(k, now) { darkTo = k; if (now) dark = k; },
    /** Drżące, gorące powietrze wokół odcinka a-b (świat); a = null wyłącza. */
    setHaze(a, b, radius, strength, time) {
      const u = lens.uniforms; u.uHazeK.value.y = 0; if (!a || strength < .01) return; const P = [a, b].map((p) => v.copy(p).setY(p.y + .18).applyMatrix4(camera.matrixWorldInverse).clone()); if (P.some((p) => p.z > -1)) return;
      const [p, q] = P.map((x) => { const y = x.clone().applyMatrix4(camera.projectionMatrix); return [y.x * .5 + .5, y.y * .5 + .5]; }); u.uHaze.value.set(...p, ...q); u.uHazeK.value.set(Math.min(.3, radius / (2 * Math.tan(camera.fov * Math.PI / 360) * -P[0].z)), Math.min(1.2, strength), time % 200);
    },
    /** pos = null wylacza soczewke */
    setLens(pos, radius, strength, i = 0) {
      const u = lens.uniforms;
      if (!pos) { u.uStrength.value[i] = 0; return; }
      v.copy(pos).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) { u.uStrength.value[i] = 0; return; }
      const scale = 1 / (2 * Math.tan(camera.fov * Math.PI / 360) * -v.z);
      u.uRadius.value[i] = Math.min(radius * scale, .35);
      v.copy(pos).project(camera);
      u.uCenter.value[i].set(v.x * .5 + .5, v.y * .5 + .5);
      u.uStrength.value[i] = strength;
    },
    update(dt, t, boss) {
      sky.material.uniforms.uTime.value = t;
      sky.position.copy(camera.position);
      if (aim) shine(aim, 1 - Math.exp(-3 / pace * dt));
      mood += (moodTo - mood) * (1 - Math.exp(-1.2 * dt));
      abyss.material.uniforms.uTime.value = t;
      abyss.material.uniforms.uRage.value = sky.material.uniforms.uRage.value = mood;
      moon.color.lerpColors(calmLight, rageLight, mood);
      scene.fog.color.lerpColors(calmFog, rageFog, mood);
      dark += (darkTo - dark) * (1 - Math.exp(-3 * dt));
      const house = theme === 'teatr' ? (boss?.house ?? 0) * .55 : 0, dim = Math.max(dark, house); sky.material.uniforms.uDark.value = dark; // w solo gasną światła na widowni
      moon.color.lerp(darkLight, dark * .6); moon.intensity = power[0] - dim * 1.1; hemi.intensity = power[1] - dim * .85; scene.fog.color.lerp(darkFog, dark);
      around?.update(dt, t, mood, dark); teatr?.update(dt, t, mood, dark, theme === 'teatr' ? boss : null, camera.position); sala?.update(dt, t, dark, boss?.G); tafla?.gold.update(dt, t, dark, boss?.G); tafla?.update(dt, t); own?.update(dt, t, dark, boss);
    },
    render() { resize(); tafla?.render(camera); composer.render(); keepPrograms(); },
  };
}
