import * as THREE from 'three';
import { shared } from './fx.js?v=8f37c416';

/**
 * Fale uderzeniowe Dyrygenta, „Żywy tusz”: papier, czarny tusz i jeden czerwony brzeg.
 * Zasada: czerwony brzeg (u cienia niebieski) stoi dokładnie tam, gdzie kończy się pole trafienia, i jest cały od pierwszej klatki, bo cios też rani od razu.
 * To, co nie rani, nie ma brzegu ani papieru: patrz poglos().
 * Kształty są wspólne i nigdy się nie zmieniają, ruch liczy karta graficzna, więc jedna fala to dwa albo trzy rysunki.
 */
const { clamp } = THREE.MathUtils, EDGE = 912; // kwadrat promienia areny: za krawędzią nic nie rysujemy
const PRE = `uniform float uR, uF, uT, uK, uPale; varying vec2 vW;
  float h(float n){ return fract(sin(n*127.1)*43758.5453); }
  float ring(float a, float k, float s){ float x=(a/6.28318+.5)*k, i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(mod(i,k)+s),h(mod(i+1.,k)+s),f); }
  float tri(float x){ return 1.-abs(fract(x)-.5)*2.; }
  #define INK vec3(.008,0.,.018)
  #define PAPER mix(vec3(.9,.74,.5),vec3(.62,.78,1.05),uPale)
  #define RED mix(vec3(.95,.05,.05),vec3(.16,.32,1.1),uPale)
  #define CORE mix(vec3(1.02,.84,.55),vec3(.9,.98,1.15),uPale)`;
const FLOOR = 'varying vec2 vP, vW; void main(){ vP=position.xz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }';
const uni = (u) => Object.fromEntries(Object.entries({ uR: 1, uF: 0, uT: 0, uK: 0, uPale: 0, ...u }).map(([k, value]) => [k, { value }]));
const wave = (u, vertexShader, body, o) => new THREE.ShaderMaterial({ uniforms: uni(u), vertexShader, fragmentShader: `${PRE}\n${body}`, ...o });

/** Rysunek na podłodze; w `body` r i a to metry i kąt od środka. */
const floor = (at, u, body, y = .13) => {
  const m = new THREE.Mesh(shared('fala-podloga', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), wave(u, FLOOR, `varying vec2 vP; void main(){ if(dot(vW,vW)>${EDGE}.) discard; vec4 c=vec4(0.); float r=length(vP)*uR, a=atan(vP.y,vP.x); if(r>uR) discard; ${body} if(c.a<.01) discard; gl_FragColor=c; }`, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.position.copy(at).setY(y); m.scale.set(u.uR, 1, u.uR); m.renderOrder = 3; return m;
};
/** Pionowe ścianki dookoła punktu, w jednej siatce: x to kąt 0..1, y wysokość 0..1, z numer ścianki. */
const walls = (n, seg) => shared(`fala-sciany-${n}`, () => {
  const pos = [], idx = []; for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) { const k = pos.length / 3; pos.push(i / seg, 0, j, i / seg, 1, j); if (i) idx.push(k - 2, k, k - 1, k, k + 1, k - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
});
const wall = (at, u, geo, place, body) => {
  const m = new THREE.Mesh(geo, wave(u, `uniform float uR, uF, uT, uK; varying float vA, hh, vI; varying vec2 vW; void main(){ vA=position.x*6.28318; hh=position.y; vI=position.z; float q=uR, H=1.; ${place} vec4 w=modelMatrix*vec4(cos(vA)*q,hh*H,sin(vA)*q,1.); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    `varying float vA, hh, vI; void main(){ if(dot(vW,vW)>${EDGE}.) discard; vec4 c=vec4(0.); float a=vA; ${body} if(c.a<.5) discard; gl_FragColor=vec4(c.rgb,1.); }`, { side: THREE.DoubleSide }));
  m.position.copy(at).setY(.05); m.frustumCulled = false; m.renderOrder = 4; return m;
};
/** Skrawki papieru: wylatują w górę, obracają się i spadają w obrębie pola trafienia. */
const scraps = (at, u, n) => {
  const m = new THREE.Mesh(shared(`fala-skrawki-${n}`, () => {
    const pos = [], seed = [], idx = []; for (let i = 0; i < n; i++) { const k = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); seed.push(i + .5); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1)); g.setIndex(idx); return g;
  }), wave(u, `attribute float seed; uniform float uR, uT, uS; varying vec2 vQ, vW; varying float vD; float h(float n){ return fract(sin(n*127.1+uS)*43758.5453); }
    void main(){ vQ=position.xy; float a=(seed+h(seed))*2.399, up=6.+7.*h(seed+3.), life=up/14., t=min(uT,life*1.0), d=uR*mix(.2,.45,h(seed+5.))+(uR*mix(.55,.95,h(seed+7.))-uR*.3)*(1.-exp(-4.*t));
      float s=(.13+.16*h(seed+9.))*smoothstep(0.,.03,uT)*(1.-smoothstep(.75,1.,uT/life)), e=seed*2.+uT*(9.+9.*h(seed+11.)); vec2 z=position.xy*(.62+.55*vec2(h(seed*3.+position.x*2.+position.y),h(seed*5.+position.x+position.y*3.))); vec3 q=vec3(z.x*s,z.y*s*.7,0.); // każdy róg wyrwany inaczej

      q.yz=mat2(cos(e),sin(e),-sin(e),cos(e))*q.yz; q.xz=mat2(cos(a+e*.4),sin(a+e*.4),-sin(a+e*.4),cos(a+e*.4))*q.xz; q+=vec3(cos(a)*d,.15+max(0.,up*t-14.*t*t),sin(a)*d); vec4 w=modelMatrix*vec4(q,1.); vW=w.xz; w=viewMatrix*w; vD=-w.z; gl_Position=projectionMatrix*w; }`,
  'varying vec2 vQ; varying float vD; void main(){ if(vD<5.) discard; vec2 q=abs(vQ); gl_FragColor=vec4(q.x>.76||q.y>.64||abs(vQ.y-.05)<.1?INK:PAPER,1.); }', { side: THREE.DoubleSide }));
  m.material.uniforms.uS = { value: at.x * 1.7 + at.z * 3.1 }; m.position.copy(at).setY(0); m.frustumCulled = false; m.renderOrder = 4; return m;
};
/** Odgrywa falę: uT to sekundy od uderzenia, uK to zanikanie od 0 do 1 między `from` a końcem. */
const run = (fx, m, dur, from) => fx.mesh(m, dur, (k) => { const u = m.material.uniforms; u.uT.value = k * dur; u.uK.value = clamp((k * dur - from) / (dur - from), 0, 1); });

const SKIN = `float rim=uR-.42, dent=1.-exp(-uT*9.); if(r<uR){ c=vec4(INK,1.); if(r<rim) c=vec4(PAPER,1.);
  if(r>rim+.08&&r<uR-.1&&fract(a/6.28318*18.+(r-uR)*.5)<.42) c=vec4(RED*.8,1.); if(r>uR-.1) c=vec4(RED,1.);
  float w=abs(fract(r*1.15-dent*1.6)-.5), n=11., q=a/6.28318*n, l=(.9+1.5*h(floor(mod(q+n,n))))*min(1.,.45+uT*10.)*(1.-.45*uK); if(r<rim&&w<.02+.075*exp(-uT*3.)) c=vec4(INK,1.);
  if(r<l*pow(tri(q),1.5)+.5) c=vec4(INK,1.); if(r<.28) c=vec4(RED,1.); if(ring(a,14.,2.)*.62+(1.-r/uR)*.36<uK) c=vec4(0.); }`;
/** Naciąg bębna: cały krąg rani w chwili uderzenia. Obręcz podskakuje, tusz rozbryzguje się po skórze, a potem papier drze się od brzegu. */
export function drum({ fx }, at, r, pale = 0) {
  const u = { uR: r, uPale: pale }; run(fx, floor(at, u, SKIN), .62, .2); run(fx, scraps(at, u, 26), .95, .5);
  run(fx, wall(at, u, walls(1, 160), 'q=uR-.06; H=.75;', 'float y=.62*abs(sin(uT*13.))*exp(-uT*6.)+.06, w=.16*(1.-uK); if(uT<.02) y=.3; if(abs(hh-y-.12)<w) c=vec4(INK,1.); if(abs(hh-y-.12)<w-.07) c=vec4(fract(a/6.28318*18.)<.42?RED:PAPER,1.); if(ring(a,14.,2.)*.62<uK) c=vec4(0.);'), .5, .16);
}

const MEMBRANE = `if(r<uF) discard; float w=(r-uF)/(uR-uF), s=abs(fract(w*5.)-.5); c=vec4(INK,.9); if(s<.05) c=vec4(PAPER*.45,.9); if(r>uR-.2||r<uF+.14) c=vec4(RED,1.); if(ring(a+.16*sin(r*1.9),26.,1.)*.96<uK) c=vec4(0.);`;
/** Drgnięcie membrany: cały pierścień rani w jednej chwili, więc pięć strun podskakuje naraz, od koła do czerwonego brzegu, i naraz opada. */
export function ripple({ fx }, at, from, to, pale = 0) {
  const u = { uR: to, uF: from, uPale: pale }; run(fx, floor(at, u, MEMBRANE, .11), .42, .14);
  run(fx, wall(at, u, walls(5, 200), 'q=uF+(uR-uF)*(vI+.5)/5.; H=.75;', `float y=.14+(.12+.42*pow(abs(sin(a*7.+vI*.35)),1.5))*exp(-uT*5.5)*abs(cos(uT*30.)), w=.14*(1.-.5*uK);
    if(abs(hh-y)<w+.07) c=vec4(INK,1.); if(abs(hh-y)<w) c=vec4(PAPER,1.); if(ring(a+.16*sin((uF+(uR-uF)*(vI+.5)/5.)*1.9),26.,1.)*.96<uK) c=vec4(0.);`), .42, .14);
}

const SPLASH = `float n=15., q=a/6.28318*n, id=floor(mod(q+n,n)), go=min(1.,.55+uT*12.), l=(uR-.13)*go*(.74+.26*h(id+2.)), e=mix(uR*.5*go,l,pow(tri(q),1.35)); c=vec4(INK,.4); if(r>uR-.13) c=vec4(RED,1.);
  if(r<e+.12&&r<uR-.13) c=vec4(INK,1.); if(r<e) c=vec4(PAPER,1.); float y=abs(fract(r*1.35)-.5); if(r<e&&r>.9&&y<.1) c=vec4(INK,1.); if(r<.62) c=vec4(RED,1.); if(r<.36) c=vec4(CORE,1.); if(ring(a,17.,4.)*.62+(r/uR)*.36<uK) c=vec4(0.);`;
/** Rozbryzg po wbiciu batuty: brzeg koła od razu, a korona papieru wyrasta szerzej niż on sam, więc widać ją z każdej strony, i opada na brzeg. */
export function splash({ fx }, at, r, pale = 0) {
  const u = { uR: r, uPale: pale }; run(fx, floor(at, u, SPLASH), .66, .22); run(fx, scraps(at, u, 34), .95, .5);
  run(fx, wall(at, u, walls(1, 220), 'float k=min(1.,uT/.46), o=1.-(1.-k)*(1.-k); q=uR*mix(.5,.8,o)+uR*.17*hh*hh; H=2.5*sin(3.14159*mix(.3,1.,k));',
    'float n=13., q=a/6.28318*n, id=floor(mod(q+n,n)), f=(.45+.55*h(id))*pow(tri(q),1.1); if(hh<f) c=vec4(INK,1.); if(hh<f-.09) c=vec4(PAPER,1.); if(hh<f-.09&&abs(fract(tri(q)*2.5)-.5)<.1) c=vec4(INK,1.); if(hh<.12) c=vec4(RED,1.);'), .46, .3);
}

/** Pogłos: ozdoba, która NIE rani. Luźne kreski rozbiegają się i cichną: bez papieru, tuszu i zamkniętego brzegu. */
export function poglos({ fx }, at, color, r, dur = .5, y = .12) {
  const m = floor(at, { uR: r }, `float k=1.-pow(1.-uT,3.), g=r-uR*(.12+.8*k), n=floor(9.+uR*.6), q=a/6.28318*n; vec2 z=vec2(abs(fract(q)-.5)*6.28318*r/n, g+.5*uR*.04*h(floor(mod(q+n,n)))); float L=min(1.1,.12*uR)*(1.-.6*uT); if(z.x<.12*(1.-uT)+.03&&abs(z.y)<L) c=vec4(uC,.85*(1.-uT));`, y);
  m.material.fragmentShader = `uniform vec3 uC; ${m.material.fragmentShader}`; m.material.uniforms.uC = { value: new THREE.Color(...color).multiplyScalar(1 / Math.max(1, ...color)) }; m.renderOrder = 2;
  return fx.mesh(m, dur, (k) => { m.material.uniforms.uT.value = k; });
}
