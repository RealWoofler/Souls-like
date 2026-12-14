import * as THREE from 'three';
import { Surroundings } from './otoczenie.js';
import { Opera, stageTextures } from './opera.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const ARENA_R = 30;

/** Wygląd świata: otchłań Malgora i opera Dyrygenta. light/fog: [spokój, gniew], hemi: [niebo, ziemia], abyss: [spokój, gniew]. */
const THEMES = {
  otchlan: { light: [0xcfe0ff, 0xff9a80], fog: [0x141a2b, 0x2c1018], hemi: [0x9db8ee, 0x35223a], abyss: [[.10, .05, .28], [.55, .05, .06]], opera: 0 },
  opera: { light: [0xffe6cc, 0xffc4a8], fog: [0x170b10, 0x1f080c], hemi: [0xb79aa6, 0x3a1a1c], abyss: [[.10, .025, .03], [.26, .02, .025]], opera: 1 },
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
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth; uniform vec2 uCenter[2], uPx;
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
      vec4 col = texture2D(tDiffuse, uv);
      // świecące efekty leżą na konturach, więc jasne piksele zostają jasne
      float lum = max(col.r, max(col.g, col.b));
      gl_FragColor = vec4(mix(col.rgb, vec3(.008,.006,.02), ink(uv) * (1. - smoothstep(.8, 1.6, lum))), 1.);
    }`,
};

function floorTextures() {
  const S = 2048, c = S / 2;
  const make = () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    return [cv, cv.getContext('2d')];
  };
  const [colorCv, g] = make();
  const [glowCv, e] = make();
  g.fillStyle = '#39445a'; g.fillRect(0, 0, S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);

  // koncentryczne kamienne plyty
  const rings = 9, step = c / rings;
  for (let i = 0; i < rings; i++) {
    const n = Math.max(1, i * 7), off = (i % 2) * Math.PI / n;
    for (let j = 0; j < n; j++) {
      const a0 = (j / n) * Math.PI * 2 + off, a1 = a0 + Math.PI * 2 / n;
      const l = 24 + Math.random() * 11;
      g.beginPath();
      g.arc(c, c, (i + 1) * step - 3, a0, a1);
      g.arc(c, c, i * step, a1, a0, true);
      g.closePath();
      g.fillStyle = `hsl(${216 + Math.random() * 14}, 20%, ${l}%)`;
      g.fill();
      g.lineWidth = 5; g.strokeStyle = '#141924'; g.stroke();
    }
  }
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(210,225,255,.05)';
    const s = 1 + Math.random() * 5;
    g.fillRect(Math.random() * S, Math.random() * S, s, s);
  }
  // pekniecia
  for (let i = 0; i < 46; i++) {
    let x = Math.random() * S, y = Math.random() * S, a = Math.random() * 7;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      a += (Math.random() - .5) * 1.3;
      x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineTo(x, y);
    }
    g.lineWidth = 2 + Math.random() * 2; g.strokeStyle = '#0c1018'; g.stroke();
  }
  // swiecacy krag i znaki
  e.strokeStyle = '#ffffff';
  const circle = (r, w) => { e.lineWidth = w; e.beginPath(); e.arc(c, c, r, 0, 7); e.stroke(); };
  circle(c * .985, 10); circle(c * .44, 5); circle(c * .53, 5);
  for (let i = 0; i < 24; i++) {
    e.save();
    e.translate(c, c); e.rotate(i / 24 * Math.PI * 2); e.translate(0, -c * .485);
    e.lineWidth = 6; e.beginPath();
    for (let k = 0; k < 4; k++) {
      e.moveTo((Math.random() - .5) * 50, (Math.random() - .5) * 60);
      e.lineTo((Math.random() - .5) * 50, (Math.random() - .5) * 60);
    }
    e.stroke(); e.restore();
  }
  e.lineWidth = 3;
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2, b = (k + 3) / 7 * Math.PI * 2;
    e.beginPath();
    e.moveTo(c + Math.cos(a) * c * .44, c + Math.sin(a) * c * .44);
    e.lineTo(c + Math.cos(b) * c * .44, c + Math.sin(b) * c * .44);
    e.stroke();
  }
  const map = new THREE.CanvasTexture(colorCv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const glow = new THREE.CanvasTexture(glowCv); glow.colorSpace = THREE.SRGBColorSpace; glow.anisotropy = 8;
  return { map, glow };
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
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
      uniforms: { uTime: { value: 0 }, uRage: { value: 0 }, uDark: { value: 0 }, uOpera: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        uniform float uTime, uRage, uDark, uOpera; varying vec3 vP;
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
          if (uOpera > .5) { // strop ginie w ciemności, a przez dziurę w kopule sączy się czerwony dym
            col = mix(vec3(.030,.010,.016), vec3(.008,.003,.008), smoothstep(-.1,.5,p.y)); col += vec3(.20,.030,.035) * smoothstep(.42,.85,f) * smoothstep(.35,.95,p.y); }
          col = mix(col, vec3(col.r*2.2+.03, col.g*.55, col.b*.6), uRage);
          col = mix(col, vec3(.95,.07,.10) * dot(col, vec3(.6,.5,.4)) * .9, uDark);
          gl_FragColor = vec4(col, 1.);
        }`,
    })
  );
  scene.add(sky);

  const { map, glow } = floorTextures();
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

  let opera = null, stage = null, theme = 'otchlan'; let around = null; // posągi, wieże i ruiny poza areną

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
    renderer, scene, camera, floorTextures: { map, glow },
    surround(model) { around = new Surroundings(scene, model); },
    /** Zmienia całe otoczenie razem z przeciwnikiem. Opera powstaje dopiero przy pierwszym użyciu. */
    get opera() { return opera; },
    setTheme(name, models) {
      const T = THEMES[name]; theme = name; if (T.opera) { opera ??= new Opera(scene, models.opera); stage ??= stageTextures(); }
      around?.set(!T.opera); opera?.set(!!T.opera); sky.material.uniforms.uOpera.value = T.opera; abyss.material.uniforms.uA.value.setRGB(...T.abyss[0]); abyss.material.uniforms.uB.value.setRGB(...T.abyss[1]);
      calmLight.set(T.light[0]); rageLight.set(T.light[1]); calmFog.set(T.fog[0]); rageFog.set(T.fog[1]); hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); return T.opera ? stage : this.floorTextures;
    },
    /** 0 = spokój, 1 = pełny gniew: niebo, światło i otchłań czerwienieją */
    setMood(k) { moodTo = k; if (!k) mood = 0; },
    /** 1 = mrok super ataku: światło gaśnie, niebo i kryształy zachodzą krwią */
    setDark(k, now) { darkTo = k; if (now) dark = k; },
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
      mood += (moodTo - mood) * (1 - Math.exp(-1.2 * dt));
      abyss.material.uniforms.uTime.value = t;
      abyss.material.uniforms.uRage.value = sky.material.uniforms.uRage.value = mood;
      moon.color.lerpColors(calmLight, rageLight, mood);
      scene.fog.color.lerpColors(calmFog, rageFog, mood);
      dark += (darkTo - dark) * (1 - Math.exp(-3 * dt));
      const house = theme === 'opera' ? (boss?.house ?? 0) * .55 : 0, dim = Math.max(dark, house); sky.material.uniforms.uDark.value = dark; // w solo gasną światła na widowni
      moon.color.lerp(darkLight, dark * .6); moon.intensity = 2.6 - dim * 1.1; hemi.intensity = 1.5 - dim * .85; scene.fog.color.lerp(darkFog, dark);
      around?.update(dt, t, mood, dark); opera?.update(dt, t, mood, dark, theme === 'opera' ? boss : null, camera.position);
    },
    render() { resize(); composer.render(); },
  };
}
