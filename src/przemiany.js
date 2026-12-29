import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { copyInk } from './ciecie.js?v=cb0275b6';
import { FACE, ink, quad } from './nadgryziony_tusz.js?v=cb0275b6';

/**
 * Przemiany Malgora: skradzione zaklęcie zmienia mu skórę, futro i oczy, a z ciała wyrastają dodatki (łuki, dym, kolce, krople...).
 * To tylko wygląd. Co jest skradzione, wie boss.stolen, a ten plik sam za nim nadąża: fala rusza od pyska, a po odzyskaniu cofa się do niego.
 * wear(id) zakłada przemianę niezależnie od kradzieży, wear(null) ją zdejmuje, wear() znów słucha boss.stolen.
 * Wszystko powstaje razem z Malgorem i czeka schowane, więc pierwsza kradzież niczego nie wczytuje. Nic tu nie używa Math.random.
 */
const { clamp, lerp, smoothstep: sm } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const TMP = new THREE.Euler();
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const noise = (x) => { const i = Math.floor(x), f = x - i, q = f * f * (3 - 2 * f); return hash(i) + (hash(i + 1) - hash(i)) * q; };
/** Kolejność jest numerem przemiany w shaderze. */
export const FORMS = ['chain', 'meteor', 'hole', 'spears', 'shade', 'cut', 'pact'];
/** Po ilu sekundach rzutu zaklęcie opuszcza ciało i przemiana słabnie. Sobowtór i pakt trzymają ją do końca sztuczki albo szału. */
/** Dwa najnowsze zaklęcia pożyczają skórę: wyrok przecina ciało jak Cięcie Ciszy, a słowo gasi je jak Zaćmienie. */
const SKORA = { wyrok: 'cut', slowo: 'hole' };
const LEAVES = { chain: .9, meteor: .4, hole: .7, spears: 1.2, cut: .6, shade: .5, pact: .8 };
const CALM = .8, WEAK = .25, FULL = 1.35, CAST = 1.9;
const WAVE = { from: .35, run: .65, back: .55 };

// ---------- skóra. uF: jak daleko od pyska (uAt) doszła fala, uI: siła, uSide: którą połówkę rysuje przy cięciu, uGap: szczelina, uCut: płaszczyzna cięcia
// W zakończeniu pod falą: uMix budzi wszystkie naraz (każdy kawałek ciała pokazuje inną), uGone to bity tych, które już wyszły, uPale: ile z ciała to pusta skorupa
const COMMON = `uniform float uId, uF, uI, uRole, uSide, uGold, uGap, uCue, uMix, uGone, uPale; uniform vec3 uAt; uniform vec4 uCut; varying vec3 vO;
  float hh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
  float nn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float crack(vec3 p){ vec3 g=floor(p), f=fract(p); float a=9., b=9.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 o=vec3(x,y,z), q=g+o; float d=length(o+vec3(hh(q),hh(q+7.3),hh(q+3.9))*.9-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }
  const vec3 INK=vec3(.008,0.,.018), CRIM=vec3(.62,.012,.075), ROSE=vec3(.98,.27,.33), GOLD=vec3(.98,.46,.06), PALE=vec3(1.02,.84,.55), VOLT=vec3(.62,.92,1.1);`;
// role: 0 skóra, 1 futro, 2 kość, 3 żyły i żar, 4 złoto, 5 oko
const SKIN = `if(uF>-1.||uMix>-1.||uPale>0.||abs(uSide)>.5){ float id=uId, k1=min(uI*1.3,1.), fr=length(vO-uAt)+nn(vO*1.4)*1.3, w=nn(vO*.9+4.); vec3 o=outgoingLight; float lum=dot(o,vec3(.33)); bool skin=uRole<.5, fur=uRole>.5&&uRole<1.5, bone=uRole>1.5&&uRole<2.5, vein=uRole>2.5&&uRole<3.5, eye=uRole>4.5;
  float rim=1.;
  #ifdef TOON
    rim=abs(dot(normalize(normal),normalize(vViewPosition)));
  #endif
  bool on1=fr<uF; if(!on1&&fr<uMix){ float g=floor(clamp((nn(vO*.42+5.)-.22)/.56,0.,.999)*7.); if(mod(floor(uGone/exp2(g)+.01),2.)<.5){ id=g; on1=true; } }
  if(!on1){ if(uPale>0.){ vec3 e=eye||vein?INK:vec3(lum)*(bone?vec3(.72,.66,.72):vec3(.38,.32,.45)); o=mix(o,e,uPale); } }
  else if(id<.5){ float k=skin||bone?crack(vO*vec3(1.1,.75,1.1)+nn(vO*3.)*.5):9.; if(!eye) o=mix(o,bone?o*vec3(.72,.86,1.02):vec3(lum)*vec3(.2,.24,.5),.85*k1); if(k<.05*uI&&w>.46) o=k<.022*uI?VOLT:vec3(.12,.2,.6); if(vein||eye) o=VOLT*1.15; }
  else if(id<1.5){ bool on=skin||bone||fur&&length(vO)<4.2; float k=on?crack(vO*.62+nn(vO*2.2)*.42):9.; if(!eye) o=mix(o,vec3(lum)*(bone?vec3(.40,.30,.29):vec3(.15,.09,.11)),.92*k1); if(on){ float z=(.012+.085*smoothstep(.3,.75,w))*uI; if(k<z+.03) o=CRIM*.8; if(k<z) o=GOLD*1.15; if(k<z*.4) o=PALE*1.15; } if(vein) o=GOLD*1.2; if(eye) o=PALE*1.3; }
  else if(id<2.5){ if(!eye) o=mix(o,vec3(lum)*(bone?vec3(.42,.36,.46):vec3(.10,.06,.16)),.95*k1); if(rim<.30&&!fur) o=mix(o,PALE,k1); if(vein) o=mix(o,INK,k1); if(eye) o=INK; }
  else if(id<3.5){ if(fur) o=mix(o,rim<.3?CRIM:INK,k1); if(skin) o=mix(o,o*.55,k1); if(vein) o=mix(o,fur?CRIM:GOLD*.9,k1); }
  else if(id<4.5){ float a=atan(vO.x,vO.z), c=floor(a*7.), q=abs(fract(a*7.)-.5)*2., h0=hh(vec3(c,3.,1.)), lev=1.9-h0*2.6+q*q*1.6+.25*sin(a*3.)+(1.-k1)*2.2; if(fur){ o=mix(o,INK,k1); if(rim<.28) o=mix(o,CRIM,k1); } else if(!eye){ if(vO.y>lev-.24) o=CRIM; if(vO.y>lev-.17) o=uGold>.5?GOLD*1.15:INK; if(vO.y>lev-.06) o=INK; if(vO.y>lev&&rim<.22) o=CRIM; if(vO.y<lev-.24) o*=1.-.3*k1; } if(vein) o=uGold>.5&&!fur&&vO.y<lev?GOLD*1.1:fur?CRIM:INK; if(eye) o=uGold>.5?GOLD*1.5:vec3(.16,.0,.035); }
  else if(id<5.5){ if(!eye&&!vein) o=mix(o,vec3(lum)*vec3(1.05,.95,1.0),.45*k1); if(vein) o=mix(o,CRIM*.5,.6*k1); }
  else { float n=abs(nn(vO*vec3(1.5,.9,1.5)+nn(vO*2.7)*.9)-.5), t=.010+.020*nn(vO*.7+9.); if(!eye) o=mix(o,bone?o*vec3(1.05,.8,.8):vec3(lum)*vec3(.52,.10,.17),.8*k1); if((skin||bone)&&n<(t+.014)*uI) o=INK*2.; if((skin||bone)&&n<t*uI) o=vec3(.72,.01,.05); if(vein) o=vec3(.85,.015,.06); if(eye) o=vec3(1.0,.03,.05); if(fur) o=mix(o,vec3(.09,.0,.03),.7*k1); }
  if(!(eye&&uCue>.5)) outgoingLight=o; if(uMix>-1.&&uMix<20.&&abs(fr-uMix)<.14) outgoingLight=PALE*1.1; if(uF<20.&&fr<uF+.32&&fr>uF-.30) outgoingLight=CRIM*1.2; if(uF<20.&&abs(fr-uF)<.075) outgoingLight=PALE*1.1;
  if(abs(uSide)>.5){ float d=(dot(vO,uCut.xyz)-uCut.w)*uSide+uGap, z=min(1.,uGap*8.); if(!gl_FrontFacing) outgoingLight=INK; float q=1.-smoothstep(.8,1.,uPale); if(d<.38*z) outgoingLight=mix(INK,CRIM,q); if(d<.27*z) outgoingLight=mix(INK,GOLD*1.1,q); if(d<.14*z) outgoingLight=mix(INK,PALE,q); } }
  #include <opaque_fragment>`;
// Połówki przy cięciu wymagają rysowania obu stron ścianek; poza cięciem tylne ścianki odpadają od razu
const CUT = `void main() {
  if(uTwo>.5&&abs(uSide)<.5&&!gl_FrontFacing) discard;
  if(abs(uSide)>.5&&(dot(vO,uCut.xyz)-uCut.w)*uSide<-uGap) discard;`;
/** Dokłada przemianę do gotowego materiału. u: wspólne uniformy całego ciała. two: rysuje obie strony ścianek. */
function dress(m, role, u, two = false) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(), uni = { uRole: { value: role }, uTwo: { value: two ? 1 : 0 }, uLow: { value: -999 }, ...u }; // uLow: wysokość podłogi, na której kładzie się to, co by w nią weszło (polowki.js)
  if (two) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; }
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r); Object.assign(s.uniforms, uni);
    s.vertexShader = `uniform mat4 uRoot; uniform vec3 uShift; uniform float uLow; varying vec3 vO;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vO=(uRoot*modelMatrix*vec4(transformed,1.)).xyz; mvPosition.xyz+=(viewMatrix*vec4(uShift,0.)).xyz; vec4 wq=modelMatrix*vec4(transformed,1.); if(wq.y<uLow){ wq.y=uLow; mvPosition=viewMatrix*wq; } gl_Position=projectionMatrix*mvPosition;')}`;
    s.fragmentShader = `uniform float uTwo; ${COMMON}\n${s.fragmentShader.replace('#include <opaque_fragment>', SKIN).replace('void main() {', CUT)}`;
  };
  m.customProgramCacheKey = () => `${key}przemiana`; return m;
}
const SLICE = [.8, .6, 0, .9], SLASH = [-Math.sin(.55), Math.cos(.55), 0, 0]; // płaszczyzna Cięcia Ciszy i płaszczyzna ostatniego cięcia maga (finale.js), w układzie ciała
const coat = (o = {}) => ({ uId: { value: 0 }, uF: { value: -2 }, uI: { value: CALM }, uSide: { value: 0 }, uGold: { value: 1 }, uGap: { value: 0 }, uCue: { value: 0 }, uMix: { value: -2 }, uGone: { value: 0 }, uPale: { value: 0 }, uAt: { value: V(0, -1.1, 2.4) }, uCut: { value: new THREE.Vector4(...SLICE) }, uShift: { value: V() }, uRoot: { value: new THREE.Matrix4() }, ...o });

// ---------- dodatki: wszystkie wstęgi w jednej siatce i wszystkie krople w drugiej, przeliczane co klatkę
const ARC = 0, SMOKE = 1, STRAND = 2, SPIKE = 3, BLOOD = 4, INKY = 6; export const GOLD = 5;
const RIBBON = `attribute vec3 aDir; attribute vec4 aQ; attribute vec2 aS; varying vec3 vR; varying float vK, vSeed; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vec3 d=(modelViewMatrix*vec4(aDir,0.)).xyz, s=cross(d,p.xyz); float w=aQ.x<.002?0.:aQ.x+.16; p.xyz+=s/max(length(s),.0001)*aS.y*w; p.xyz-=normalize(p.xyz)*aQ.w; vR=vec3(aS.x,aS.y*w,aQ.x); vK=aQ.y; vSeed=aQ.z; gl_Position=projectionMatrix*p; }`;
const RIBBON_INK = `float s=vR.x, y=vR.y, d=abs(y), e=vR.z, side=y>0.?1.:0., z=min(1.,e*9.), k=floor(vK+.5);
  if(k<.5){ if(d<e+.075*z) c=vec4(.06,.14,.62,1.); if(d<e) c=vec4(.62,.92,1.1,1.); }
  else if(k<1.5){ e*=.6+.4*n1(s*1.4+side*11.+vSeed-uT*1.5)+.15*n1(s*5.+side*3.); if(d<e+.09*z) c=vec4(CRIM,1.); if(d<e) c=vec4(.05,.02,.045,1.); }
  else if(k<2.5){ if(d<e+.035*z) c=vec4(.12,.027,.28,1.); if(d<e) c=vec4(d<e*.45?PALE:GOLD,1.); }
  else if(k<3.5){ if(d<e+.115*z) c=vec4(CRIM,1.); if(d<e+.075*z) c=vec4(1.05,.50,.46,1.); if(d<e) c=vec4(INK,1.); if(e>.12&&abs(y-e*.25)<.03) c=vec4(GOLD,1.); }
  else if(k<4.5){ if(d<e+.045*z) c=vec4(INK,1.); if(d<e) c=vec4(.86,.015,.06,1.); if(y>e*.25&&y<e*.5) c=vec4(ROSE*.8,1.); }
  else if(k<5.5){ e*=.55+.45*n1(s*2.6+side*9.+vSeed); if(d<e+.05*z) c=vec4(CRIM,1.); if(d<e) c=vec4(GOLD,1.); if(d<e*.4) c=vec4(PALE,1.); }
  else { e*=.7+.3*n1(s*2.2+side*17.+vSeed-uT*9.); if(d<e+.11*z) c=vec4(CRIM,1.); if(d<e+.06*z) c=vec4(ROSE,1.); if(d<e) c=vec4(INK,1.); if(abs(y-e*.25)<.05*z) c=vec4(GOLD,1.); }`;
const DROP = 'attribute vec2 aC; attribute vec3 aQ; varying vec2 vP; varying float vK; void main(){ vP=aC; vK=aQ.y; vec4 p=modelViewMatrix*vec4(position,1.); p.xy+=aC*aQ.x; p.xyz-=normalize(p.xyz)*aQ.z; gl_Position=projectionMatrix*p; }';
// krople: 0 tusz, 1 złoto, 2 krew; popiół: 3 tusz, 4 złoto
const DROP_INK = `if(vK>2.5){ float d=abs(vP.x)+abs(vP.y); if(d<1.) c=vec4(CRIM,1.); if(d<.75) c=vec4(vK>3.5?GOLD:INK,1.); }
  else { float e=.36*pow(clamp((1.-vP.y)*.5,0.,1.),1.3)*sqrt(clamp((vP.y+1.)*2.2,0.,1.)), d=abs(vP.x); if(d<e+.09&&vP.y>-.98) c=vec4(vK>1.5?INK:CRIM,1.); if(d<e) c=vec4(vK>1.5?vec3(.86,.015,.06):vK>.5?GOLD:INK,1.); if(vK>.5&&vK<1.5&&d<e*.45) c=vec4(PALE,1.); }`;

class Batch {
  constructor(max, per, sizes, material) { // per: indeksów na wierzchołek
    this.g = new THREE.BufferGeometry(); this.at = {}; this.n = this.i = 0; this.max = max;
    for (const [k, size] of Object.entries(sizes)) { const a = this.at[k] = new THREE.BufferAttribute(new Float32Array(max * size), size); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, a); }
    this.g.setIndex(new THREE.BufferAttribute(new Uint16Array(max * per), 1)); this.g.index.setUsage(THREE.DynamicDrawUsage);
    this.m = new THREE.Mesh(this.g, material); this.m.frustumCulled = false; this.m.visible = false;
  }
  begin() { this.n = this.i = 0; }
  end() { this.m.visible = this.n > 0; if (!this.n) return; this.g.setDrawRange(0, this.i); for (const a of [...Object.values(this.at), this.g.index]) { a.clearUpdateRanges(); a.addUpdateRange(0, a === this.g.index ? this.i : this.n * a.itemSize); a.needsUpdate = true; } }
}
class Ribbons extends Batch {
  constructor(max, opts = {}) { super(max * 2, 3, { position: 3, aDir: 3, aQ: 4, aS: 2 }, ink(RIBBON_INK, {}, RIBBON, opts)); }
  /** width(u): połowa szerokości w metrach; u biegnie od 0 na początku do 1 na końcu. */
  add(pts, kind, width, { seed = 0, lean = 0 } = {}) {
    const c = pts.length, { position: P, aDir: D, aQ: Q, aS: S } = this.at, I = this.g.index.array; if (c < 2 || this.n + c * 2 > this.max) return; let L = 0;
    for (let j = 0; j < c; j++) {
      const p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(c - 1, j + 1)], w = Math.max(0, width(j / (c - 1))); if (j) L += p.distanceTo(a);
      for (const s of [1, -1]) { const n = this.n++; P.setXYZ(n, p.x, p.y, p.z); D.setXYZ(n, b.x - a.x, b.y - a.y, b.z - a.z); Q.setXYZW(n, w, kind, seed, lean); S.setXY(n, L, s); }
      if (j) { const n = this.n; I[this.i++] = n - 4; I[this.i++] = n - 3; I[this.i++] = n - 2; I[this.i++] = n - 2; I[this.i++] = n - 3; I[this.i++] = n - 1; }
    }
  }
}
class Drops extends Batch {
  constructor(max) { super(max * 4, 1.5, { position: 3, aC: 2, aQ: 3 }, ink(DROP_INK, {}, DROP, {})); }
  add(p, size, kind, lean = 0) {
    if (size < .01 || this.n + 4 > this.max) return; const { position: P, aC: C, aQ: Q } = this.at, I = this.g.index.array, b = this.n;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const n = this.n++; P.setXYZ(n, p.x, p.y, p.z); C.setXY(n, x, y); Q.setXYZ(n, size, kind, lean); }
    for (const q of [0, 1, 2, 0, 2, 3]) I[this.i++] = b + q;
  }
}
const SUN = 'float r=length(vP), a=atan(vP.y,vP.x), b=a+uT*.12, w=.60+.05*ring(b,40.,2.)+.10*pow(ring(b,17.,7.),3.); if(r<w+.03) c=vec4(CRIM,1.); if(r<w) c=vec4(GOLD,1.); if(r<.615) c=vec4(PALE,1.); if(r<.585) c=vec4(INK,1.); float t=abs(fract(b/6.28318*21.)-.5)*2.; if(r<.56&&r>.56-.07*(1.-t)) c=vec4(CRIM,1.);';
const RINGS = 'float r=length(vP*vec2(1.,1.45)); if(r<.92) c=vec4(INK,1.); if(abs(r-.66)<.12) c=vec4(GOLD,1.); if(abs(r-.66)<.055) c=vec4(PALE,1.);';
const HEAT = 'float r=length(vP), a=atan(vP.y,vP.x), b=a+uT*.5, e=.62+.22*ring(b,13.,2.)+.10*ring(a-uT*.9,31.,5.); if(r<e) c=vec4(CRIM,1.); if(r<e*.87) c=vec4(GOLD,1.); if(r<e*.48) c=vec4(PALE,1.);';
// Rana po cięciu: poszarpana złota obręcz w płaszczyźnie cięcia. Środek chowa się w ciele, więc z boku i z tyłu widać, że Malgor jest rozcięty
const GASH = 'float r=length(vP), a=atan(vP.y,vP.x), t=abs(fract(a/6.28318*26.)-.5)*2., out0=.86+.05*ring(a,34.,3.)+.07*pow(ring(a+uT*.05,15.,8.),2.); if(r<out0+.022) c=vec4(CRIM,1.); if(r<out0) c=vec4(GOLD,1.); if(r<out0-.045) c=vec4(PALE,1.); if(r<out0-.075) c=vec4(INK,1.); if(r<.52+.12*t) c=vec4(0.);';
/** Miejsca, z których wyrastają kolce Włóczni: kierunek w układzie ciała. */
const SPIKES = [[-1, .12], [-.95, .45], [-.8, .75], [-.52, .98], [-.2, 1.08], [.2, 1.08], [.52, .98], [.8, .75], [.95, .45], [1, .12], [-1, -.22], [1, -.22]];

export class Przemiana {
  /** b: gotowy Malgor. Podmienia mu materiały na takie, które umieją się przemienić. */
  constructor(b) {
    this.b = b; this.G = b.G; const U = this.U = coat(), roles = this.roles = new Map();
    const role = (m) => (m === b.rocks[0] ? 0 : m === b.rocks[1] ? 1 : m === b.eyeMat ? 5 : m === b.coreMat ? 3 : m.color.getHex() === 0xb87a24 ? 4 : m.isMeshToonMaterial ? 2 : 4);
    const all = []; b.mesh.traverse((o) => { if (o.isMesh && !o.material.isShaderMaterial) all.push(o); });
    const bare = new Map(); for (const o of [...all, ...b.hands.map((h) => h.h)]) o.traverse((q) => { if (q.isMesh && !bare.has(q.material)) bare.set(q.material, copyInk(q.material)); });
    const set = (u, two) => new Map([...bare].map(([m, c]) => { const q = dress(copyInk(c), role(m), u, two); if (m === b.eyeMat) q.color = m.color; if (m === b.coreMat) q.emissive = m.emissive; return [m, q]; })); // oczy i żar zmieniają się w walce, więc kolor jest wspólny
    this.bare = bare; this.suit = set; this.coat = coat; this.forms = FORMS; for (const m of bare.keys()) roles.set(m, role(m));
    // dłonie: ta sama przemiana, ale cięcie ich nie dzieli
    const hands = set({ ...U, uSide: { value: 0 }, uShift: { value: V() } }); for (const h of b.hands) h.h.traverse((o) => { if (o.isMesh) o.material = hands.get(o.material); }); b.rocks.push(...[0, 1, 2].map((i) => hands.get(b.rocks[i])).filter(Boolean));
    // druga połówka przy cięciu: te same siatki co ciało, tylko narysowane po drugiej stronie płaszczyzny
    const half = this.half = { ...U, uSide: { value: 1 }, uShift: { value: V() } }, other = set(half, true); this.other = new THREE.Group(); this.other.visible = false; b.rocks.push(...[0, 1, 2].map((i) => other.get(b.rocks[i])).filter(Boolean));
    this.pairs = all.map((o) => { const m = new THREE.Mesh(o.geometry, other.get(o.material)); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.other.add(m); return [o, m]; });
    // podróbki z Sobowtóra: bez złota
    this.fakes = [0, 1, 2].map(() => { const u = coat({ uId: { value: 4 }, uF: { value: 99 }, uI: { value: 1 }, uGold: { value: 0 }, uCue: U.uCue }); return { u, mats: set(u, true), mesh: null }; });
    b.mesh.updateMatrixWorld(true); const root = b.mesh.matrixWorld.clone().invert();
    // spóźniony cień Sobowtóra: cała sylwetka w jednej siatce
    const shape = mergeGeometries(all.filter((o) => o.visible).map((o) => { const g = new THREE.BufferGeometry(), s = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; g.setAttribute('position', s.attributes.position.clone()); return g.applyMatrix4(root.clone().multiply(o.matrixWorld)); })), flat = (c, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side });
    this.late = new THREE.Group(); this.late.rotation.order = 'YXZ'; const line = new THREE.Mesh(shape, flat([.62, .012, .075], THREE.BackSide)); line.scale.setScalar(1.05); this.late.add(new THREE.Mesh(shape, flat([.010, 0, .022])), line); for (const m of this.late.children) m.frustumCulled = false; this.lateAt = V(); this.lateW = 0;
    for (const [m] of bare) dress(m, role(m), U, all.some((o) => o.material === m));

    this.ribbons = new Ribbons(900); this.drops = new Drops(220);
    const plate = (body, vertex, opts) => { const m = new THREE.Mesh(quad(), ink(body, vertex ? { uLean: 0 } : {}, vertex, opts)); m.frustumCulled = false; m.visible = false; return m; };
    this.sun = plate(SUN, FACE); this.sun.material.uniforms.uLean.value = -5; this.sun.renderOrder = -1;
    this.heat = plate(HEAT, FACE); this.wound = plate(GASH); this.rings = [-1, 1].map((sx) => { const m = plate(RINGS); m.userData.off = new THREE.Matrix4().makeRotationY(sx * .16).setPosition(sx * 1.25, 1.3, 3.62); return m; });
    this.plane(SLICE);
    for (const m of [this.wound, ...this.rings]) m.matrixAutoUpdate = false;
    this.group = new THREE.Group(); this.group.add(this.ribbons.m, this.drops.m, this.sun, this.heat, this.wound, ...this.rings, this.late, this.other); b.G.scene.add(this.group);
    this.fur = b.shards.map((s) => [s.m, s.m.scale.clone()]); this.ash = (() => { const R = rand(8); return Array.from({ length: 50 }, () => [R() * TAU, 3.2 + R() * 2.6, R(), .05 + R() * .08, R() > .6 ? 4 : 3, .7 + R() * .6]); })();
    this.drip = Array.from({ length: 64 }, (_, i) => ({ t: -hash(i + 3) * 1.2, p: V(), v: 0 })); this.prev = V(); this.drag = V(); this.end = null; this.reset();
  }

  /** Płaszczyzna, wzdłuż której dzieli się ciało: [normalna, odległość]. */
  plane(p) { this.U.uCut.value.set(...p); const n = V(...p), y = V(-n.y, n.x, 0), z = V(0, 0, 1); if (n.x < 0) y.negate(); this.along = y; this.wound.userData.off = new THREE.Matrix4().makeBasis(y, n.x < 0 ? z.negate() : z, n).setPosition(n.clone().multiplyScalar(p[3]).addScaledVector(y, .35)); }
  /** Od zera, bez śladu poprzedniej walki. */
  reset() {
    this.id = null; this.forced = undefined; this.F = -2; this.t = 0; this.I = CALM; this.cd = 8; this.cast = -1; this.stream = null; this.biteT = 0; this.roared = true; this.lateW = this.gulp = this.hot = 0; this.fast = 1;
    this.prev.copy(this.b.mesh.position); this.drag.set(0, 0, 0); for (const f of this.fakes) f.mesh = null;
  }
  /** id: załóż tę przemianę, null: zdejmij, bez argumentu: znowu słuchaj boss.stolen. */
  wear(id) { this.forced = id; }
  /** Od razu cała, bez fali (trening). */
  settle() { this.id = this.want; this.F = this.id ? 99 : -2; this.t = 9; this.roared = true; }
  get want() { const id = this.forced !== undefined ? this.forced : this.b.stolen; return SKORA[id] ?? id; }
  /** Ile przemiany widać na ciele: 0 nic, 1 cała. */
  get shown() { return sm(this.F, 2, 12); }

  /** Zaklęcie wyrwane magowi leci do pyska. */
  steal() { this.stream = { t: 0, back: false, from: this.G.player.center.clone() }; }
  /** Czyste złoto wraca do maga i owija się wokół kostura. */
  back() { this.stream = { t: 0, back: true, from: this.b.maw.mouth() }; }
  /** Rzut: przemiana wzbiera, a gdy zaklęcie wyjdzie z ciała, słabnie. */
  throws() { this.cast = 0; }

  /** Materiał odłamanego kawałka: zostaje na nim wzór z chwili pęknięcia. Oddaje siatkę gotową do dodania na scenę. */
  piece(geometry, material) {
    const bare = this.bare.get(material); if (!bare) return new THREE.Mesh(geometry, copyInk(material));
    const u = coat({ uId: { value: this.U.uId.value }, uF: { value: this.F > 12 ? 99 : -2 }, uI: { value: this.I } }), m = new THREE.Mesh(geometry, dress(copyInk(bare), this.roles.get(material), u, true)), root = this.U.uRoot.value.clone(); let born = null;
    m.onBeforeRender = () => { born ??= root.multiply(m.matrixWorld); u.uRoot.value.copy(m.matrixWorld).invert().premultiply(born); }; return m;
  }
  /** Podróbka dostaje własny komplet materiałów w tuszu bez złota. */
  fake(mesh) { const f = this.fakes.find((q) => !q.mesh) ?? this.fakes[0]; f.mesh = mesh; mesh.traverse((o) => { if (o.isMesh && f.mats.has(o.material)) o.material = f.mats.get(o.material); }); }
  drop(mesh) { for (const f of this.fakes) if (f.mesh === mesh) f.mesh = null; }

  /** Jak mocna ma być przemiana w tej chwili. Rośnie w tempie, w jakim odnawia się rzut. */
  strength(dt) {
    const { b } = this, id = this.id;
    if (this.cast >= 0) {
      this.cast += dt; const busy = b.last === 'cast' && b.script;
      if (id === 'shade' && b.trick) return 1; if (id === 'pact' && (b.rage > 0 || busy)) return this.cast < LEAVES.pact ? CAST : 1.1;
      if (this.cast < LEAVES[id] && busy) return CAST; if (busy) return WEAK;
      this.cast = -1; this.cd = Math.max(1, b.castCd);
    }
    this.cd = Math.max(this.cd, b.castCd); if (b.castCd < .5) return FULL + .1 * Math.sin(this.G.time * 7);
    return lerp(CALM, WEAK, clamp(b.castCd / this.cd, 0, 1) * (this.cd > 1.6 ? 1 : 0));
  }

  /** Woła Boss.animate na końcu, gdy ciało i dłonie stoją już na miejscu. */
  update(dt) {
    const { b, U } = this, want = this.want, ease = (k) => 1 - Math.exp(-k * dt); this.t += dt;
    const E = this.end; if (E) { this.id = E.id; this.F = E.F; this.t = 9; } // zakończenie (oddaje.js) samo mówi, co widać na ciele
    // fala od pyska i z powrotem
    else if (want && want !== this.id && this.F <= -1) { this.id = want; this.t = 0; this.F = -1; this.I = CALM; this.roared = false; this.fast = 1; }
    if (this.id && want === this.id) {
      const k = (this.t - WAVE.from) / WAVE.run; if (this.F < 99 && k > 0) this.F = k < 1 ? Math.max(this.F, 1 + 12 * k ** 1.3) : Math.min(99, Math.max(this.F, 13) + dt * 60);
      if (!this.roared && k > .95) { this.roared = true; b.maw.gapeT = .5; }
    } else if (this.id) { this.fast = want ? 1.5 : 1; this.F = Math.min(this.F, 34); this.F -= dt * this.fast * (this.F > 14 ? 160 : 15 / WAVE.back); if (this.F <= -1) { this.F = -2; this.id = null; } this.t = 9; }
    const shut = want === this.id && this.id && this.t < .85 ? sm(this.t, .2, .38) * (1 - sm(this.t, .7, .85)) : 0; this.gulp += (shut - this.gulp) * ease(22);
    const goal = E ? E.I : this.id ? this.strength(dt) : CALM; this.I = E ? goal : this.I + (goal - this.I) * ease(goal > this.I ? 5 : 4);
    if (!!E !== this.ending) { this.ending = !!E; this.plane(E ? SLASH : SLICE); U.uAt.value.set(0, E ? 0 : -1.1, E ? 2.8 : 2.4); } U.uMix.value = E ? E.mix : -2; U.uGone.value = E ? E.gone : 0; U.uPale.value = E ? E.pale : 0;
    U.uId.value = Math.max(0, FORMS.indexOf(this.id)); U.uF.value = this.F; U.uI.value = this.I; U.uCue.value = b.cueT > 0 || b.guarding || b.stunned ? 1 : 0;

    b.mesh.updateMatrixWorld(); for (const h of b.hands) h.h.updateMatrixWorld(); U.uRoot.value.copy(b.mesh.matrixWorld).invert();
    for (const f of this.fakes) if (f.mesh) { f.mesh.updateMatrixWorld(); f.u.uRoot.value.copy(f.mesh.matrixWorld).invert(); }
    if (dt) { const v = b.mesh.position.clone().sub(this.prev).divideScalar(dt).clampLength(0, 30); this.drag.lerp(v, ease(5)); } this.prev.copy(b.mesh.position);
    const P = this.shown, seen = this.group.visible = b.mesh.visible; this.ribbons.begin(); this.drops.begin(); this.used = 0;
    const T = this.ribbons.m.material.uniforms.uT; T.value = this.G.time; for (const m of [this.sun, this.heat, this.wound]) m.material.uniforms.uT.value = this.G.time;
    { const k = this.id === 'cut' ? P * Math.min(1.15, .35 + .65 * this.I) : 0; if (E) this.split(E.gap + .16 * k, E.slide + .5 * k); else this.split(.17 * k, .9 * k); }
    const furry = this.id === 'chain' ? P * Math.min(1.3, this.I) * .34 : 0; if (furry || this.puffed) { for (const [m, s] of this.fur) m.scale.copy(s).multiplyScalar(1 + furry); this.puffed = furry; }
    const dark = this.id === 'hole' ? P : 0; b.halo.scale.setScalar(Math.max(.001, 1 - dark)); b.halo.visible = dark < .98;
    this.sun.visible = dark > .02; for (const r of this.rings) r.visible = dark > .5 && !U.uCue.value;
    if (seen && this.id) this[this.id]?.(P, this.I, dt, (x, y, z) => b.mesh.localToWorld(V(x, y, z)));
    this.shadow(this.id === 'shade' && !b.trick ? sm(P * this.I, .3, .6) : 0, ease);
    if (seen && b.trick) this.gild(dt);
    this.fire(E ? 0 : P, ease); this.flow(dt); E?.draw(this); this.ribbons.end(); this.drops.end();
  }

  /** Żar w gardle: przy połykaniu, tuż przed rzutem i u prawdziwego w Sobowtórze. */
  fire(P, ease) { const { b, heat } = this; this.hot += (Math.max(P * sm(this.I, 1.1, 1.7), b.trick && this.id === 'shade' ? 1.1 : 0) - this.hot) * ease(14); const k = Math.max(this.gulp, this.hot); heat.visible = k > .02; if (k > .02) { b.mesh.localToWorld(heat.position.set(0, -1.05, 1.35)); heat.scale.setScalar(1.95 * k * (1 + .04 * Math.sin(this.G.time * 17))); } }

  /** Cięcie: gap rozchyla połówki, a slide przesuwa je wzdłuż rany. Przesuwa się sam obraz, więc ciało do trafień stoi tam, gdzie stało. */
  split(gap, slide) {
    const { b, U, half } = this, on = gap > .0017, C = U.uCut.value, k = Math.min(1, gap / .17); U.uSide.value = on ? -1 : 0; U.uGap.value = gap; this.other.visible = on; const dim = this.end ? 1 - sm(this.end.pale, .8, .99) : 1; this.wound.visible = gap > .0034 && dim > 0;
    const s = this.along.clone().multiplyScalar(slide).add(V(C.x, C.y, 0).multiplyScalar(gap)); b.maw.throat.position.set(-s.x, -1 - s.y, .75); if (!on) { U.uShift.value.set(0, 0, 0); return; }
    const w = s.applyQuaternion(b.mesh.quaternion); U.uShift.value.copy(w).negate(); half.uShift.value.copy(w);
    this.wound.matrix.multiplyMatrices(b.mesh.matrixWorld, this.wound.userData.off).scale(V(5.5, 4.9, 1).multiplyScalar((.6 + .4 * sm(k, 0, .8)) * (.7 + .3 * dim)));
    const M = new THREE.Matrix4(), c = V();
    for (const [o, m] of this.pairs) {
      let v = o.visible; for (let q = o.parent; v && q !== b.mesh; q = q.parent) v = q.visible; m.visible = v; if (!v) continue;
      m.geometry = o.geometry; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); const S = m.geometry.boundingSphere; c.copy(S.center).applyMatrix4(M.multiplyMatrices(U.uRoot.value, o.matrixWorld));
      m.visible = c.x * C.x + c.y * C.y - C.w + S.radius * M.getMaxScaleOnAxis() > -.2; m.matrixWorld.copy(o.matrixWorld);
    }
  }
  /** Drugi cień stoi za Malgorem i nadąża z opóźnieniem. k: 0 schowany w ciele. */
  shadow(k, ease) {
    const { b, late } = this, was = this.lateW; this.lateW += (k - this.lateW) * ease(4); late.visible = this.lateW > .06; if (!late.visible) { this.lateYaw = b.angle; return; }
    const w = this.lateW, p = b.mesh.position, d0 = V().subVectors(p, this.G.camera.position).setY(0).normalize(), to = V(p.x + (d0.x * 2.9 + d0.z * 4.3) * w, p.y + .7 * w, p.z + (d0.z * 2.9 - d0.x * 4.3) * w); // zawsze po drugiej stronie Malgora niż kamera, więc go nie zasłania
    if (was <= .06) this.lateAt.copy(b.mesh.position); this.lateAt.lerp(to, ease(6)); late.position.copy(this.lateAt); this.lateDno ??= (() => { const P = late.children[0].geometry.attributes.position; let m = 0; for (let i = 0; i < P.count; i++) m = Math.min(m, P.getY(i)); return -m * 1.05 + .3; })(); late.position.y = this.nad(late.position, this.lateDno * (.9 + .1 * w)).y; // cień Sobowtóra też stoi nad posadzką
    const d = b.angle - .22 * w - this.lateYaw; this.lateYaw += Math.atan2(Math.sin(d), Math.cos(d)) * ease(3.5); late.rotation.set(b.mesh.rotation.x * .6, this.lateYaw, b.mesh.rotation.z * .6); late.scale.setScalar(.9 + .1 * w);
    const line = late.children[1]; line.position.copy(late.position).sub(this.G.camera.position).setLength(.6).applyEuler(TMP.set(-late.rotation.x, -late.rotation.y, -late.rotation.z, 'ZXY')); // obrys stoi krok dalej od kamery, więc zostaje tylko na brzegu
  }

  // ---------- co wyrasta z ciała. P: ile fali już przeszło, I: siła, L: punkt z układu ciała w świat
  claw(h, k) { return h.h.localToWorld(V([-1.1, -.35, .45, 1][k], -.8, 2.5)); }
  /** Kropla nabrzmiewa w punkcie at, odrywa się i spada. Znika nad podłogą. */
  /** Punkt ozdoby łagodnie podniesiony nad posadzkę, co najmniej o m. */
  nad(p, m) { const R = this.b.ruch; if (!R) return p; const y = R.podloga(p.x, p.z) + m, d = p.y - y; if (d > .6) return p; const q = p.clone(); q.y = y + (d + Math.sqrt(d * d + .02)) / 2; return q; }
  drop1(at, size, kind, dt, hang = .8) {
    const i = this.used++, q = this.drip[i]; if (!q || !at) return; q.t += dt;
    at = this.nad(at, .15 + size * 1.1); if (q.t < hang) { q.p.copy(at); q.v = 0; this.drops.add(at.clone().setY(at.y - size * .5), size * sm(q.t, 0, hang), kind, .25); return; }
    q.v += 17 * dt; q.p.y -= q.v * dt; const left = sm(q.p.y, .35, 1.3); this.drops.add(q.p, size * left, kind, .25); if (left <= 0) q.t = -hash(i + q.p.x) * .5;
  }
  arc(a, e, w, seed, { n = 8, amp = .5, forks = 0 } = {}) { // żywy piorun: wierzchołki drgają, ale nie przeskakują
    const t = this.G.time * 11, far = a.distanceTo(e), k = w * (1 - sm(far, 9, 13)) * (.7 + .5 * noise(t * .6 + seed * 9)), pts = [a]; if (k < .004) return; const z = Math.min(1, far / 4) * amp;
    for (let i = 1; i < n; i++) { const s = seed * 31 + i * 7.3, m = Math.sin(i / n * Math.PI); pts.push(a.clone().lerp(e, i / n).add(V((noise(t + s) - .5) * 2, (noise(t + s + 40) - .5) * 2 + m * .8, (noise(t + s + 80) - .5) * 2).multiplyScalar(z))); }
    pts.push(e); for (let i = 0; i < pts.length; i++) pts[i] = this.nad(pts[i], .12 + w * .5); // iskry przy pazurach pełzną po posadzce, zamiast w nią wchodzić
    this.ribbons.add(pts, ARC, () => k, { lean: .42, seed });
    for (let f = 0; f < forks; f++) { const q = pts[2 + f * 3]; if (!q) break; const s = seed * 17 + f * 5, g = k * .65 * sm(noise(t * .35 + s), .35, .7); if (g > .004) this.ribbons.add([q, q.clone().add(V((noise(t + s) - .5) * 1.6, .7, 0)), q.clone().add(V((noise(t + s + 9) - .5) * 3, 1.5, 0))], ARC, (u) => g * (1 - u * .9), { lean: .3 }); }
  }
  chain(P, I, dt, L) {
    const w = P * Math.min(1.35, .25 + I * .9), lost = this.b.lost, T = [lost.has('hornL') ? L(-3.6, 5.6, -.4) : L(-5.4, 8.7, -.6), lost.has('hornR') ? L(3.6, 5.6, -.4) : L(5.4, 8.7, -.6), L(-2.3, 7.2, -1), L(2.3, 7.2, -1), L(-5.2, 4.8, .2), L(5.2, 4.8, .2)];
    this.arc(T[0], T[2], .1 * w, 1, { n: 5 }); this.arc(T[2], T[3], .13 * w, 2, { n: 7, forks: 2 }); this.arc(T[3], T[1], .1 * w, 3, { n: 5 });
    this.b.hands.forEach((h, i) => { if (!h.h.visible) return; this.arc(T[4 + i], this.claw(h, i + 1), .09 * w, 4 + i, { n: 9, amp: .6, forks: 1 }); for (let k = 0; k < 3; k++) this.arc(this.claw(h, k), this.claw(h, k + 1), .055 * w, 6 + i * 3 + k, { n: 3, amp: .35 }); });
  }
  meteor(P, I, dt, L) {
    const t = this.G.time;
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 1.05, a = L(x, 3.6 - Math.abs(x) * .35, -2.4), l = (4 + hash(i) * 3.5) * (.3 + .7 * I) * P, pts = []; for (let j = 0; j <= 12; j++) { const u = j / 12; pts.push(a.clone().add(V(Math.sin(u * 6 + i * 1.7 - t * 2.4) * .55 * u, u * l, Math.cos(u * 5 + i - t * 2) * .3 * u)).addScaledVector(this.drag, -.32 * u * u)); } this.ribbons.add(pts, SMOKE, (u) => .72 * P * (1 - u) * Math.min(1, .5 + I * .5) * Math.min(1, u * 5 + .3), { seed: i * .31, lean: -.4 }); }
    const c = this.b.mesh.position, n = Math.min(50, 14 + 30 * I); for (let i = 0; i < n; i++) { const [a, r, ph, z, kind, v] = this.ash[i], u = (t * .28 * v + ph) % 1; this.drops.add(V(c.x + Math.cos(a + u) * r, c.y - 2 + u * 9.5, c.z + Math.sin(a + u) * r * .8).addScaledVector(this.drag, -.5 * u), z * Math.sin(u * Math.PI) * P * Math.min(1, n - i), kind); }
  }
  hole(P, I, dt, L) {
    const { sun, b } = this, cam = this.G.camera, t = this.G.time, c = L(0, 2.6, 0), up = V(0, 1, 0).applyQuaternion(cam.quaternion), right = V(1, 0, 0).applyQuaternion(cam.quaternion), size = 9.6 * P * (.55 + .45 * Math.min(1.12, I)) * (1 + .012 * Math.sin(t * 3)); c.y = this.nad(c, size + .1).y; sun.position.copy(c); sun.scale.setScalar(Math.max(.01, size));
    for (const r of this.rings) r.matrix.multiplyMatrices(b.upper.matrixWorld, r.userData.off).scale(V(1, 1, 1).multiplyScalar(.85 * sm(P, .5, 1)));
    for (let i = 0; i < 30; i++) { const a = (hash(i + 19) - .08) * Math.PI * 1.15 + .1, u = (t * (.35 + .25 * hash(i)) + hash(i + 50)) % 1, r0 = size * .66 + (1 - u) * 4.6, w = (.05 + .04 * hash(i + 7)) * Math.sin(u * Math.PI) * P * clamp(I * 30 - i, 0, 1); if (w < .004) continue; const l = .16 + .1 * hash(i + 3), pts = [0, .5, 1].map((q) => { const s = a + q * l, r = r0 - q * 1.1; return this.nad(c.clone().addScaledVector(right, Math.cos(s) * r).addScaledVector(up, Math.sin(s) * r), .2); }); this.ribbons.add(pts, STRAND, (q) => w * (.12 + .88 * q), { lean: -4 }); }
  }
  spears(P, I, dt, L) {
    const o = L(0, 0, 0), t = this.G.time;
    SPIKES.forEach(([x, y], i) => {
      const grow = sm(P, .15 + (i % 4) * .1, .7 + (i % 4) * .1), d = V(x, y, -.25 - (i % 2) * .2).normalize(), l = (6.6 + hash(i + 5) * 1.6 + (i % 2) * .9) * (.3 + .7 * Math.min(1.15, I)) * grow; if (l < .1) return;
      const dir = L(d.x, d.y, d.z).sub(o), a = L(d.x * 2.5, d.y * 2.5 + .7, -1.2), e = a.clone().addScaledVector(dir, l + 1.4 * grow).add(V(0, .7 * grow + .12 * Math.sin(t * 2 + i), 0)).addScaledVector(this.drag, -.05), m = a.clone().lerp(e, .5).add(V(0, -.35, 0)), pts = [0, .2, .4, .6, .8, 1].map((u) => a.clone().multiplyScalar((1 - u) ** 2).addScaledVector(m, 2 * u * (1 - u)).addScaledVector(e, u * u));
      this.ribbons.add(pts, SPIKE, (u) => .74 * (1 - u) * (.4 + .6 * grow) + .004, { seed: i }); const eye = this.G.camera.position;
      for (const [q, z] of [[3, 1], [4, -1]]) { const p = pts[q], n = dir.clone().cross(eye.clone().sub(p).normalize()).multiplyScalar(z * grow); this.ribbons.add([p, p.clone().addScaledVector(n, .8).addScaledVector(dir, -.55 * grow)], SPIKE, (u) => .2 * grow * (1 - u) + .004); }
    });
  }
  shade(P, I, dt, L) {
    const z = P * Math.min(1, .35 + I * .65); for (let i = 0; i < 9; i++) { const x = (i - 4) * .72; this.drop1(L(x, -2.6 + Math.abs(x) * .28, 1.9), (.34 + hash(i) * .3) * z, i % 2, dt, .6 + hash(i + 9) * .8); }
    for (const h of this.b.hands) for (let i = 0; i < 4; i++) this.drop1(h.h.visible ? this.claw(h, i).add(V(0, -.3, 0)) : null, (.2 + hash(i) * .12) * z, i % 2, dt, .5 + hash(i + 4) * .9);
  }
  /** Sobowtór: z prawdziwego kapie i ciągnie się za nim złoto, z podróbek leci sam tusz. */
  gild(dt) {
    const real = this.b.mesh; this.used = Math.max(this.used, 17);
    for (let i = 0; i < 16; i++) { const a = hash(i + 60) * TAU, at = real.localToWorld(V(Math.cos(a) * 2.9, -2.1 + hash(i + 20) * 2.2, Math.sin(a) * 2.6)); this.drop1(at, .42 + hash(i) * .22, 1, dt, .12 + hash(i + 30) * .3); }
    for (const f of this.fakes) for (let i = 0; i < 6; i++) this.drop1(f.mesh ? f.mesh.localToWorld(V((i - 2.5) * .9, -2.9, 1.9)) : null, .34 + hash(i) * .25, 0, dt, .5 + hash(i + 11) * .8);
  }
  pact(P, I, dt) {
    const up = this.b.upper, t = this.G.time, beat = 1 + .28 * Math.max(0, Math.sin(t * 5.2)) ** 6 + .16 * Math.max(0, Math.sin(t * 5.2 - .9)) ** 6, on = (x, y, z) => up.localToWorld(V(x, y, z)); let q = 0;
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const x = sx * (.7 + i * .5), k = i + (sx > 0 ? 3 : 0), l = (1.2 + hash(k + 9) * 1.6) * (.35 + .65 * Math.min(1.4, I)) * P, f = hash(k) * 6, pts = []; for (let j = 0; j < 12; j++) { const u = j / 11; pts.push(on(x + Math.sin(u * 4 + f) * .1, .75 - u * l, 3.45 - Math.abs(x) * .12 - u * .05)); } this.ribbons.add(pts, BLOOD, (u) => (.10 - i * .015) * P * beat * (.85 + .3 * noise(u * 5 - t * 3 + k)), { lean: .3, seed: k }); this.drop1(pts[11], .3 * P, 2, dt, .7 + hash(k) * .7); q++; }
    for (let i = 0; i < 7; i++) this.drop1(this.b.mesh.localToWorld(V((i - 3) * .7, -2.7 + Math.abs(i - 3) * .15, 1.9)), (.2 + hash(i) * .16) * P * Math.min(1, .4 + I * .6), 2, dt, .6 + hash(i + 8));
  }

  /** Zaklęcie w locie między magiem a pyskiem. */
  flow(dt) {
    const s = this.stream; if (!s || !this.b.mesh.visible) return; s.t += dt; const { player } = this.G, t = s.t, D = s.back ? .5 : .42, hand = player.staffTip(), a = s.back ? s.from : player.center.clone(), e = s.back ? hand : this.b.maw.mouth(), lift = s.back ? 2 : 2.6;
    const head = sm(t, 0, D * .85), tail = sm(t, D * .45, D * 1.25), at = (u) => a.clone().lerp(e, u).add(V(0, Math.sin(u * Math.PI) * lift * .5, 0));
    if (tail < 1) {
      const N = 18, pts = Array.from({ length: N + 1 }, (_, i) => at(lerp(tail, head, i / N))), full = Math.min(1, (head - tail) * 5), w = (u) => full * Math.sin(Math.min(1, u * .94 + .06) * Math.PI) ** .6;
      this.ribbons.add(pts, s.back ? GOLD : INKY, (u) => (s.back ? .3 : .5) * w(u), { lean: .2, seed: .4 });
      for (let i = 0; i < 3; i++) this.ribbons.add(pts.map((p, j) => p.clone().add(V(Math.sin(j * .33 + i * 2.1 - t * 9), Math.cos(j * .39 + i * 2.1 - t * 9), 0).multiplyScalar((.5 + i * .12) * full))), GOLD, (u) => .08 * w(u), { lean: .3, seed: i });
      for (let i = 0; i < 26; i++) { const u = lerp(tail, head, hash(i + 70)); this.drops.add(at(u).add(V(hash(i) - .5, hash(i + 5) - .5, hash(i + 11) - .5).multiplyScalar(1.7)), (.05 + .1 * hash(i + 2)) * full, s.back || i % 3 ? 4 : 3); }
    }
    if (s.back) { // trzy złote nitki owijają maga i wchodzą w kostur
      const h = sm(t, .38, .8), l = sm(t, .55, 1.05), P = player.pos; if (h > 0 && l < 1) for (let j = 0; j < 3; j++) { const pts = []; for (let i = 0; i <= 20; i++) { const u = lerp(l, h, i / 20), g = u * 7 + j * TAU / 3, r = 1.3 * (1 - u * .8), q = V(P.x + Math.cos(g) * r, P.y + .3 + u * (hand.y - P.y - .3), P.z + Math.sin(g) * r); pts.push(q.lerp(hand, u * u * u)); } this.ribbons.add(pts, GOLD, (u) => .06 * Math.min(1, (h - l) * 6) * Math.min(1, u * 5) * Math.min(1, (1 - u) * 5 + .2), { seed: j }); }
      if (t > 1.05) this.stream = null;
    } else if (t > D * 1.25) this.stream = null;
  }
}
