import * as THREE from 'three';
import { VEIL } from './toon.js?v=cb0275b6';

/**
 * Kulki Malgora: odłamki czarnej kości. Ciasny pęk grotów wiruje wokół osi lotu, w szparach tli się żar, a jasny brzeg oddziela każdą kulkę od podłogi i od sąsiadek.
 * Wszystkie są jedną bryłą powielaną przez kartę graficzną. Kształt wynika tylko z miejsca, prędkości i wieku kulki, więc rysunek niczego nie losuje i nie zmienia walki.
 * Zasady (ruch, trafienia, odbicia) są w orbs.js.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const rand = (s) => () => { s = s * 16807 % 2147483647; return s / 2147483647; };

// ---------- przód bryły (+z) patrzy tam, gdzie kulka leci. iD: wielkość, ziarno, 1 = odbita, wiek w sekundach; iE: rozprysk i znikanie, oba od 0 do 1
const NOISE = `float h(float n){ return fract(sin(n*127.1)*43758.5453); } float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
  float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float n=dot(i,vec3(1.,57.,113.)); return mix(mix(mix(h(n),h(n+1.),f.x),mix(h(n+57.),h(n+58.),f.x),f.y),mix(mix(h(n+113.),h(n+114.),f.x),mix(h(n+170.),h(n+171.),f.x),f.y),f.z); }`;
const VERT = (body) => `attribute vec3 iP, iV; attribute vec4 iD; attribute vec2 iE; varying vec4 vD; varying vec2 vE; varying vec3 vN, vW; ${NOISE}
  uniform float uHull; float rim(){ return uHull>0.?clamp(distance(iP,cameraPosition)*.0044,uHull,.14):0.; }
  mat3 rot(vec3 k, float a){ k=normalize(k); float c=cos(a), s=sin(a), q=1.-c; return mat3(c+k.x*k.x*q,k.x*k.y*q+k.z*s,k.x*k.z*q-k.y*s, k.x*k.y*q-k.z*s,c+k.y*k.y*q,k.y*k.z*q+k.x*s, k.x*k.z*q+k.y*s,k.y*k.z*q-k.x*s,c+k.z*k.z*q); }
  BODY_HEAD void main(){ vD=iD; vE=iE; vec3 f=normalize(iV), r=normalize(cross(vec3(0.,1.,.001),f)), u=cross(f,r), q, n; float t=iD.w, sd=iD.y*17., born=smoothstep(0.,.32,t); ${body}
  vN=r*n.x+u*n.y+f*n.z; vW=iP+(r*q.x+u*q.y+f*q.z)*iD.x; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FRAG = (head, body) => `uniform float uNear; varying vec4 vD; varying vec2 vE; varying vec3 vN, vW; ${NOISE} ${head}
  void main(){ bool me=vD.z>.5; vec3 INK=me?vec3(.010,.004,.022):vec3(.010,0.,.016), CRIM=me?vec3(.19,.035,.70):vec3(.70,.010,.060), ROSE=me?vec3(.62,.34,1.45):vec3(1.05,.17,.23), RIM=me?vec3(1.15,.62,2.9):vec3(2.15,.62,.52), GOLD=me?vec3(.95,.75,1.6):vec3(1.05,.55,.09), DARK=me?vec3(.06,.02,.20):vec3(.065,.018,.075); // odbita przez maga: jego fioletowy ogień
    { vec2 q=mod(floor(gl_FragCoord.xy),4.), g=floor(q/2.), l=mod(q,2.); float a=mod(l.x*2.+l.y*3.,4.), b=mod(g.x*2.+g.y*3.,4.); if((a*4.+b+.5)/16.<.85-.85*smoothstep(3.,6.,1./gl_FragCoord.w)&&uNear>.5) discard; } // tuż przed kamerą przechodzi w siatkę, żeby nie zasłaniać maga
    float far=smoothstep(11.,20.,1./gl_FragCoord.w); vec3 c=INK, E=normalize(cameraPosition-vW); ${body} gl_FragColor=vec4(c,1.); }`;

/** Bryła z kawałków: każdy trójkąt zna środek swojego kawałka (aC), jego numer i rodzaj (aK) oraz odległości od krawędzi w metrach (aB). */
function kawalki(parts) {
  const pos = [], C = [], K = [], B = []; for (const { tri, c, id, kind, edge } of parts) for (const [T, E] of tri.map((t, i) => [t, edge?.[i]])) {
    const A = V().subVectors(T[1], T[0]).cross(V().subVectors(T[2], T[0])).length(), H = [0, 1, 2].map((i) => A / T[(i + 1) % 3].distanceTo(T[(i + 2) % 3]));
    T.forEach((p, i) => { pos.push(p.x, p.y, p.z); C.push(c.x, c.y, c.z); K.push(id, kind); const b = E ? E[i] : [0, 1, 2].map((j) => (i === j ? H[j] : 0)); B.push(...b); });
  }
  return { pos, C, K, B };
}
const PIECE = (body) => VERT(`vec3 l=position-aC, m=aC; float id=aK.x, kind=aK.y, hv=h(id+floor(iD.y*50.)), big=1., spin=0.; vec3 ax=vec3(h(id+1.)-.5,h(id+2.)-.5,h(id+3.)-.5)+.001; ${body}
  l=rot(ax,spin)*(l*max(big,0.)+(big>.05?normalize(l)*rim():vec3(0.))); q=l+m; n=vec3(0.,0.,1.); vB=aB*max(big,.001); vK=vec3(kind,hv,big); vQ=position;`).replace('BODY_HEAD', 'attribute vec3 aC, aB; attribute vec2 aK; varying vec3 vB, vK, vQ;');
const FACET = 'vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,E)<0.) N=-N; float e=min(vB.x,min(vB.y,vB.z)), px=max(fwidth(e),.0005);';

/** B. Odłamki czarnej kości: ciasny pęk grotów wirujący wokół osi lotu, w szparach żar. */
function odlamek() {
  const R = rand(77), parts = [], shard = (c, dir, len, w, id, kind) => {
    const z = dir.clone().normalize(), x = V(0, 1, .01).cross(z).normalize(), y = z.clone().cross(x), at = (a, r, h) => c.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).addScaledVector(z, h), n = 4, ring = Array.from({ length: n }, (_, i) => at(i / n * TAU + R() * .5, w * (.75 + R() * .5), len * (-.05 + R() * .22))), nose = at(0, 0, len * .62), tail = at(R() * 6, w * .3, -len * .5), tri = [];
    ring.forEach((p, i) => { const q = ring[(i + 1) % n]; tri.push([p, q, nose], [q, p, tail]); }); parts.push({ tri, c, id, kind });
  };
  shard(V(0, 0, .02), V(.05, .03, 1), 1.28, .23, 0, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R() * .3, o = V(Math.cos(a), Math.sin(a), 0); shard(o.clone().multiplyScalar(.33).setZ(-.10 + (R() - .5) * .22), V(o.x * .34 + (R() - .5) * .3, o.y * .34 + (R() - .5) * .3, 1), .80 + R() * .4, .15 + R() * .05, i + 1, 0); }
  for (let i = 0; i < 6; i++) shard(V((R() - .5) * .5, (R() - .5) * .5, -.4), V(R() - .5, R() - .5, 1), .34, .075, i + 10, 2);
  { const g = new THREE.IcosahedronGeometry(.27, 0).attributes.position, tri = []; for (let i = 0; i < g.count; i += 3) tri.push([0, 1, 2].map((j) => V().fromBufferAttribute(g, i + j).multiply(V(1, 1, 1.5)))); parts.push({ tri, c: V(), id: 20, kind: 1 }); }
  return {
    ...kawalki(parts), side: THREE.DoubleSide, hull: .036,
    vert: PIECE(`float sp=t*7.+sd; mat3 Z=mat3(cos(sp),sin(sp),0.,-sin(sp),cos(sp),0.,0.,0.,1.);
      if(kind>1.5){ float g=fract(t*1.7+hv); m=vec3(m.xy*(1.-.5*g),-.35-g*(iD.z>.5?2.8:1.8)); big=(1.-g)*born*(1.-iE.x)*(1.-iE.y); spin=t*9.+hv*20.; }
      else { float out1=1.+.9*(1.-born)*(1.-born)+.07*sin(t*11.+id*2.); m.xy*=out1; m.xy*=1.+iE.x*(3.+3.*hv); m.z+=iE.x*(hv*2.6-.6)-iE.y*(.5+hv); m.xy+=normalize(m.xy+.001)*iE.y*.35; if(kind>.5) m=vec3(0.); big=mix(.35,1.,born)*(1.-iE.y*iE.y)*(1.-iE.x*iE.x*(kind>.5?3.:.75)); spin=(iE.x*7.+iE.y*3.)*(hv-.3); }
      m=Z*m; l=Z*l;`),
    frag: FRAG('uniform float uHull; varying vec3 vB, vK, vQ;', `if(uHull>0.){ if(gl_FrontFacing||(vK.x>.5&&vK.x<1.5)) discard; c=vK.x>1.5?CRIM:RIM; gl_FragColor=vec4(c,1.); return; } ${FACET} if(vK.x>.5&&vK.x<1.5){ { float w=n3(vQ*9.+vD.w*3.); c=w>.76?GOLD:w>.42?CRIM:INK; } } else { c=N.y>.35?DARK*1.3:INK; if(N.y<-.62) c=CRIM*.7; if(e<max(.016,px*.6)*(1.-far)&&N.y>.1) c=CRIM; if(vK.y>.72&&e<.018&&vQ.z>.22) c=GOLD; }`),
  };
}

/** Pół metra z kawałkiem w poprzek lotu (0,55 m): rani, gdy środek kulki jest bliżej niż 0,95 m od środka maga, a mag ma ok. 0,4 m w pasie. */
export class Odlamki {
  constructor(max) {
    const W = odlamek(), g = this.geo = new THREE.InstancedBufferGeometry(); this.max = max; this.group = new THREE.Group(); g.setAttribute('position', new THREE.Float32BufferAttribute(W.pos, 3));
    for (const [k, n] of [['C', 3], ['K', 2], ['B', 3]]) g.setAttribute(`a${k}`, new THREE.Float32BufferAttribute(W[k], n));
    for (const [k, n] of [['iP', 3], ['iV', 3], ['iD', 4], ['iE', 2]]) { this[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this[k]); }
    for (const hull of [0, W.hull]) { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: W.side, uniforms: { uHull: { value: hull }, uNear: VEIL }, vertexShader: W.vert, fragmentShader: W.frag })); o.frustumCulled = false; this.group.add(o); }
    this.begin(); this.end();
  }
  begin() { this.n = 0; }
  /** p, v: miejsce i prędkość; t: wiek; boom, die: rozprysk i znikanie od 0 do 1 */
  add(p, v, seed, t, back = 0, boom = 0, die = 0) {
    const i = this.n; if (i >= this.max) return; this.n++; const a = i * 3, b = i * 4, { iP, iV, iD, iE } = this;
    iP.array[a] = p.x; iP.array[a + 1] = p.y; iP.array[a + 2] = p.z; iV.array[a] = v.x; iV.array[a + 1] = v.y; iV.array[a + 2] = v.z;
    iD.array[b] = 1; iD.array[b + 1] = seed; iD.array[b + 2] = back; iD.array[b + 3] = t; iE.array[i * 2] = boom; iE.array[i * 2 + 1] = die;
  }
  /** Do karty idzie tylko zajęta część tablic. */
  end() {
    this.geo.instanceCount = this.n; this.group.visible = this.n > 0; if (!this.n) return;
    for (const k of ['iP', 'iV', 'iD', 'iE']) { const q = this[k]; q.clearUpdateRanges(); q.addUpdateRange(0, this.n * q.itemSize); q.needsUpdate = true; }
  }
}
