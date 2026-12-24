import * as THREE from 'three';
import { shared } from './fx.js?v=8f37c416';
import { PAL } from './nadgryziony_tusz.js?v=8f37c416';

/**
 * Fala uderzeniowa Malgora: szczęki sunące pod podłogą. Dwa rzędy zębów, między nimi czarne gardło, a po obu stronach czerwony brzeg.
 * Zasada: czerwony brzeg stoi dokładnie tam, gdzie kończy się pole trafienia (HALF metrów od promienia fali), od pierwszej klatki.
 * Rysunek tylko czyta `w` (promień i czas zbierania się), niczego nie liczy i nie losuje, więc nie zmienia walki.
 * Kształty są wspólne i nigdy się nie zmieniają, ruch liczy karta graficzna: jedna fala to dwa rysunki.
 * Zęby mają stałą wielkość. Gdy krąg rośnie, w przerwach wyrastają następne, zamiast rozciągać stare.
 */
export const HALF = .65; // pół szerokości pasa, który rani
const EDGE = 912, FIRST = 12, LEVELS = 6, N = FIRST * 2 ** (LEVELS - 1), QUIT = .2; // EDGE: kwadrat promienia areny
const { clamp } = THREE.MathUtils, c3 = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;
const PRE = `uniform float uR, uT, uG, uK, uGo;
  const vec3 INK=${c3(PAL.ink)}, CRIM=${c3(PAL.crim)}, ROSE=${c3(PAL.rose)}, PALE=${c3(PAL.pale)};
  float h(float n){ return fract(sin(n*127.1)*43758.5453); }`;

const strip = () => shared('fala-malgora-pas', () => {
  const n = 256, pos = [], idx = []; for (let i = 0; i <= n; i++) { pos.push(i / n, 0, 0, i / n, 0, 1); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k, k + 1, k - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
});
/** Jeden kieł z czarnym obrysem (ta sama bryła wywrócona na drugą stronę), powielony przez kartę graficzną. position.y od 0 do 1, aT: numer, rząd, poziom. */
const jaws = () => shared('fala-malgora-zeby', () => {
  const pos = [], hull = [], tone = [], tooth = [], C = [[1, 0], [0, 1], [-1, 0], [0, -1]], L = [[0, 1], [.3, .84], [.66, .46], [1, 0]];
  for (const out of [0, 1]) for (let f = 0; f < 4; f++) for (let q = 0; q < 3; q++) {
    const P = (c, [y, w]) => [c[0] * w, y, c[1] * w], a = C[f], b = C[(f + 1) % 4], A = P(a, L[q]), B = P(b, L[q]), D = P(b, L[q + 1]), E = P(a, L[q + 1]);
    for (const t of q > 1 ? [[A, D, B]] : [[A, D, B], [A, E, D]]) for (const v of out ? t : [t[0], t[2], t[1]]) { pos.push(...v); hull.push(out); tone.push([1, .62, .2, .36][f]); }
  }
  for (let i = 0; i < N; i++) { let level = 0; while (i % (N / (FIRST * 2 ** level))) level++; for (const row of [-1, 1]) tooth.push(i, row, level); }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = N * 2; for (const [k, v, n] of [['position', pos, 3], ['aHull', hull, 1], ['aTone', tone, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(tooth), 3)); return g;
});

// za pasem zostają krótkie zadrapania: bez czerwieni, bo tam już jest bezpiecznie
const BAND_V = `${PRE} varying vec2 vP, vW; void main(){ float a=position.x*6.28318, r=mix(max(0.,uR-${HALF}-2.2),uR+${HALF},position.z); vP=vec2(cos(a),sin(a))*r; vec4 w=modelMatrix*vec4(vP.x,0.,vP.y,1.); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const BAND_F = `${PRE} varying vec2 vP, vW; void main(){ if(dot(vW,vW)>${EDGE}.) discard; vec4 c=vec4(0.); float r=length(vP), a=atan(vP.y,vP.x), d=r-uR, e=abs(d);
  if(e<${HALF}){ c=vec4(INK,1.); float s=.05*sin(a*31.+uT*9.)+.07*sin(a*12.-uT*6.); if(abs(d-s)<.045+.03*sin(a*24.+uT*17.)) c=vec4(CRIM,1.); if(e>${HALF}-.22) c=vec4(CRIM,1.); if(e>${HALF}-.11) c=vec4(ROSE*1.12,1.); if(h(floor(a*20.)+3.)*.6+e*.6<uK) c=vec4(0.); }
  else { float n=120., q=a/6.28318*n, i=floor(mod(q+n,n)), l=(.5+1.7*h(i))*smoothstep(2.,5.,uR), t=(-d-${HALF})/max(l,.01); if(t<1.&&h(i+7.)>.45&&abs(fract(q)-.5)<.24*(1.-t)*(1.-uK)) c=vec4(INK,.8); }
  if(c.a<.01) discard; gl_FragColor=c; }`;

const TEETH_V = `${PRE} attribute vec3 aT; attribute float aTone, aHull; varying float vY, vTone, vHull; flat varying float vS; void main(){
  float i=aT.x, id=i+aT.y*431., row=aT.y, own=${N}./(${FIRST}.*exp2(aT.z)), R=max(.05,uR+row*.42);
  float gap=6.28318*R/(${FIRST}.*exp2(aT.z)), g=aT.z<.5?1.:smoothstep(.36,.7,gap); if(row<0.) g*=smoothstep(1.1,2.3,uR);
  float a=(i+(h(id)-.5)*.5*own+(row<0.?.5*own:0.))/${N}.*6.28318, bite=.5+.5*sin(a*6.+uT*13.), big=aT.z<.5?1.:.55+.45*h(id+9.);
  vec2 o=vec2(cos(a),sin(a)); vec4 c=modelMatrix*vec4(o.x*R,0.,o.y*R,1.); float rim=1.-smoothstep(28.9,30.1,length(c.xz));
  float up=g*rim*uG*(1.-uK), H=mix(.48,.86,big)*up, w=min(.2*mix(.75,1.15,h(id+5.)),gap*.46+.02)*sqrt(max(up,0.)); if(up<.02){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float lean=-row*mix(.04,.44,mix(1.,bite,uGo))*position.y*position.y+(h(id+2.)-.5)*.12*position.y, side=(h(id+3.)-.5)*.5*position.y*position.y, k=aHull*.034;
  vec3 p=vec3(R*o.x,0.,R*o.y); vec2 n=vec2(-o.y,o.x); float x=position.x*(w+k)+side*H, z=position.z*(w*.8+k)+lean*H/.86; p.xz+=n*x+o*z; p.y=.1+position.y*(H-.1*up+k*1.6);
  vY=position.y; vTone=aTone; vHull=aHull; vS=id; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const TEETH_F = `${PRE} varying float vY, vTone, vHull; flat varying float vS; void main(){ vec3 c=INK; if(vHull<.5){ c=mix(vec3(.17,.06,.1),PALE*vec3(.97,.94,.9),step(.5,vTone)*.62+step(.9,vTone)*.3+.08); float gum=.3+.1*h(vS+1.); if(vY<gum) c=mix(INK,CRIM,vTone>.5?.07:.02); } gl_FragColor=vec4(c,1.); }`;

/** Rysuje falę `w`, póki `alive()`. Przerwana chowa zęby w podłogę w 0,2 s i nadal się przy tym sunie. */
export function shockwave(fx, w, alive) {
  const uniforms = { uR: { value: w.r }, uT: { value: 0 }, uG: { value: 0 }, uK: { value: 0 }, uGo: { value: 0 } }, u = uniforms, whole = w.hold, group = new THREE.Group();
  const floor = new THREE.Mesh(strip(), new THREE.ShaderMaterial({ uniforms, vertexShader: BAND_V, fragmentShader: BAND_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
  const teeth = new THREE.Mesh(jaws(), new THREE.ShaderMaterial({ uniforms, vertexShader: TEETH_V, fragmentShader: TEETH_F }));
  floor.position.y = .12; floor.renderOrder = 3; for (const m of [floor, teeth]) { m.frustumCulled = false; group.add(m); } group.position.set(w.x, 0, w.z);
  let gone = 0, run = 0, r = w.r;
  return fx.mesh(group, Infinity, (k, dt, o, e) => {
    u.uT.value += dt; if (!gone && !alive()) gone = 1e-6;
    if (gone) { gone += dt; r += 15.5 * dt; u.uR.value = r; u.uK.value = clamp(gone / QUIT, 0, 1); if (gone >= QUIT) fx.remove(e); return; }
    r = u.uR.value = w.r; if (w.hold > 0) { const q = 1 - w.hold / whole; u.uG.value = .2 + .75 * q * q; return; }
    run += dt; u.uGo.value = clamp(run / .12, 0, 1); u.uG.value = whole ? 1 + .25 * Math.sin(Math.min(1, run / .22) * Math.PI) : clamp(.35 + run / .09, 0, 1); // rusza: szczęki szarpią w górę i otwierają się
  });
}
