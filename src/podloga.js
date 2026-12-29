import * as THREE from 'three';
import { paintFloor } from './malowanie.js?v=87786119';

const TAU = Math.PI * 2;

/** Podłogi aren (rysunki w malowanie.js i malowanie_sal.js) malują się w osobnym wątku, a gra w tym czasie robi swoje; ready = gotowa. */
export const malgorFloor = () => malowana('malgor', 16);

const RYSUNKI = {
  malgor: async () => paintFloor, deski: async () => (await import('./malowanie_sal.js?v=87786119')).deski,
  sala: async () => (await import('./malowanie_sal.js?v=87786119')).sala, zlota: async () => { const { sala } = await import('./malowanie_sal.js?v=87786119'); return (c) => sala(c, true); },
};
RYSUNKI.plac = async () => (await import('./malowanie_plac.js?v=87786119')).plac;

export function malowana(co, anisotropy = 8) {
  const tex = () => { const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t; };
  const map = tex(), glow = tex();
  const fill = (images, flipped) => images.forEach((img, i) => { const t = [map, glow][i]; t.image = img; t.flipY = !flipped; t.isDataTexture = !!img.data; t.generateMipmaps = true; t.needsUpdate = true; if (img.data) t.onUpdate = () => { t.onUpdate = null; img.data = null; }; });
  const here = async () => fill((await RYSUNKI[co]())((S) => { const cv = document.createElement('canvas'); cv.width = cv.height = S; return cv; }), false);
  const ready = new Promise((done) => {
    let w, late, over = false;
    const end = async (images) => { if (over) return; over = true; clearTimeout(late); w?.terminate(); if (images) fill(images, true); else await here(); done(); }; // bez wątku maluje jak dawniej, na miejscu
    try {
      w = new Worker(new URL('./podloga_watek.js?v=87786119', import.meta.url), { type: 'module', name: co });
      w.onmessage = (e) => end(e.data); // null = wątek nie umie malować
      w.onerror = (e) => { e.preventDefault?.(); end(); };
      late = setTimeout(end, 15000); // wątek zamilkł: gra nie może czekać na niego w nieskończoność
    } catch { end(); }
  });
  return { map, glow, ready };
}

/** Pęknięcia faz II i III: gorący rdzeń w kanale R, wypalony brzeg kamienia w G, droga od środka w B (po niej płynie żar). */
export function crackMesh(radius) {
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighten';
  const walk = (x, y, a, w, n, far) => { const pts = [[x, y]], kids = []; for (let i = 0; i < n; i++) { a += (Math.random() - .5) * 1.25; const l = 16 + Math.random() * 34; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); if (w > 3 && Math.random() < .3) kids.push([x, y, a + (Math.random() < .5 ? .9 : -.9), w * .55, Math.ceil(n * .4), far + i]); }
    for (let i = 1; i < pts.length; i++) { const q = w * (1 - (i - 1) / n * .85), b = Math.min(255, (far + i) * 8); for (const [k, c] of [[3.4, `rgb(0,120,${b})`], [2.1, `rgb(0,255,${b})`], [.8, `rgb(255,255,${b})`]]) { g.lineWidth = Math.max(1, q * k); g.strokeStyle = c; g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); } } for (const k of kids) walk(...k); };
  for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + Math.random() * .3, r = 250 + Math.random() * 170; walk(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a, 6.5, 24, 0); }
  const map = new THREE.CanvasTexture(cv); map.anisotropy = 8; const color = new THREE.Color(0, 0, 0);
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { tC: { value: map }, uC: { value: color }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tC; uniform vec3 uC; uniform float uT; varying vec2 vUv;
      void main(){ vec3 c=texture2D(tC,vUv).rgb; float on=clamp(max(uC.r,max(uC.g,uC.b))*2.,0.,1.); if (c.g*on<.02) discard;
        float flow=.55+.45*sin(c.b*26.-uT*2.6), core=smoothstep(.25,.8,c.r), lip=smoothstep(.15,.9,c.g);
        vec3 hot=uC*(.35+1.25*flow)+vec3(1.,.62,.3)*max(uC.r,uC.b)*.55*flow*flow;
        gl_FragColor=vec4(hot*core+uC*.10*lip, on*max(core,lip*.82)); }`,
  }));
  m.position.y = .03; m.material.map = map; m.material.color = color; m.tick = (t) => { m.material.uniforms.uT.value = t; };
  return m;
}
