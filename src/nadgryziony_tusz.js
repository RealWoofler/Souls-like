import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './fx.js?v=8f37c416';
import { VEIL } from './toon.js?v=8f37c416';

/**
 * Nadgryziony tusz: wspólny wygląd wszystkiego, co Malgor pożarł. Płaska czerń, złota nitka maga, karminowy brzeg ze śladami zębów.
 * Każda część to zwykły efekt fx, który sam się pojawia, rusza i znika. `e.quit()` rozpuszcza go w 0,18 s (woła to Boss.dropTells po przerwaniu ataku).
 * Nic tu nie liczy trafień. Losowania stąd dotyczą tylko wyglądu.
 */
const TAU = Math.PI * 2, { clamp, smoothstep: sm } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const QUIT = .18;
export const PAL = { ink: [.008, 0, .018], crim: [.62, .012, .075], rose: [.98, .27, .33], gold: [.98, .46, .06], pale: [1.02, .84, .55] };
/** Gdzie na ekranie stoi mag: (x, y, głębokość, połowa wysokości okienka). Tusz, który jest przed nim albo tuż za nim, robi w tym miejscu dziurę. */
const MAGE = { value: new THREE.Vector4(0, 0, 0, 0) }, ASPECT = { value: 1.6 }, eye = V();
export function seeMage({ player, camera, state, finale }) {
  eye.copy(player.pos); eye.y += 1.1; eye.applyMatrix4(camera.matrixWorldInverse); const d = -eye.z, tan = Math.tan(camera.fov * Math.PI / 360); ASPECT.value = camera.aspect;
  if (state !== 'playing' || finale?.on || d < .5) MAGE.value.w = 0; else MAGE.value.set(eye.x / (d * tan * camera.aspect), eye.y / (d * tan), d, 1.75 / (d * tan));
}
const glsl = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;

// uGo: ile z rysunku już znikło (0 cały, 1 nic). Znika zjadany od brzegów, nie blednie. Blisko kamery przechodzi w siatkę, tak jak ciało Malgora.
const HEAD = `uniform float uGo, uNear, uT, uAsp; uniform vec4 uMage; varying vec4 vPos;
  const vec3 INK=${glsl(PAL.ink)}, CRIM=${glsl(PAL.crim)}, ROSE=${glsl(PAL.rose)}, GOLD=${glsl(PAL.gold)}, PALE=${glsl(PAL.pale)};
  float h(float n){ return fract(sin(n*127.1)*43758.5453); }
  float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
  float ring(float a, float k, float s){ float x=(a/6.28318+.5)*k; float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(mod(i,k)+s),h(mod(i+1.,k)+s),f); }
  void veil(){ vec2 q=mod(floor(gl_FragCoord.xy),4.), g=floor(q/2.), l=mod(q,2.); float a=mod(l.x*2.+l.y*3.,4.), b=mod(g.x*2.+g.y*3.,4.), o=(a*4.+b+.5)/16.;
    if(LOW<.5 && uMage.w>0. && vPos.w<uMage.z+1.5){ vec2 m=(vPos.xy/vPos.w-uMage.xy)*vec2(uAsp*1.35,1.)/uMage.w; if(o>smoothstep(.75,1.15,length(m))) discard; }
    if(uNear>.5 && o<1.-smoothstep(3.,6.2,1./gl_FragCoord.w)) discard; }`;
const FLAT = 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// zawsze przodem do kamery, skala z obiektu, uLean: o ile metrów wysunięte ku kamerze
export const FACE = 'uniform float uLean; varying vec2 vP; void main(){ vP=uv*2.-1.; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xyz-=normalize(c.xyz)*uLean; float s=length(modelMatrix[0].xyz); c.xy+=position.xy*s; gl_Position=projectionMatrix*c; }';

export function ink(body, u = {}, vertex = FLAT, { low = false, ...opts } = {}) { // low: leży na podłodze, więc maga nie zasłania
  const all = { uGo: 0, uT: 0, ...u }, names = Object.keys(u);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...opts,
    uniforms: { ...Object.fromEntries(Object.entries(all).map(([k, value]) => [k, { value }])), uNear: VEIL, uMage: MAGE, uAsp: ASPECT }, defines: { LOW: low ? '1.' : '0.' }, vertexShader: `varying vec4 vPos; ${vertex.replace(/}\s*$/, 'vPos=gl_Position; }')}`,
    fragmentShader: `${names.map((k) => `uniform float ${k};`).join('')} ${vertex.match(/varying [^;]+;/g).join('')} ${HEAD} void main(){ vec4 c=vec4(0.); ${body} if(c.a<.01) discard; veil(); gl_FragColor=c; }`,
  });
  m.userData.ink = true; return m;
}

/** Efekt fx z uczciwym końcem: step(t, k, dt, u) dostaje sekundy, a quit() rozpuszcza go tam, gdzie jest. */
export function show(fx, obj, dur, step, order = 0) {
  obj.frustumCulled = false; obj.renderOrder = order; const u = obj.material.uniforms;
  const e = fx.mesh(obj, dur, (k, dt, o, q) => {
    u.uT.value += dt; if (q?.left != null) { q.left -= dt; u.uGo.value = Math.max(u.uGo.value, 1 - Math.max(0, q.left) / QUIT); if (q.left <= 0) q.dead = true; if (q.drift) q.drift(dt); return; }
    step?.(q ? q.t : 0, k, dt, u);
  });
  e.quit = () => { if (!e.dead && e.left == null) { e.left = QUIT; e.dur = e.t + QUIT + .1; } }; return e; // zjadany do końca, potem fx sam go sprząta
}
export const quad = () => shared('tusz-kwadrat', () => new THREE.PlaneGeometry(2, 2)), ground = () => shared('tusz-podloga', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));

// ---------- wstęga
const BAND = 'attribute vec3 aDir; attribute float aS, aSide; uniform float uW; varying vec2 vP; varying float vS; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vec3 d=(modelViewMatrix*vec4(aDir,0.)).xyz, s=cross(d,p.xyz); p.xyz+=s/max(length(s),.0001)*aSide*(uW+.3); vP=vec2(0.,aSide); vS=aS; gl_Position=projectionMatrix*p; }';
/** Wstęga tuszu wzdłuż punktów, szeroka na 2*w. Widać tylko odcinek [tail, head], więc ślad jedzie bez przebudowy siatki: move(t, at) zwraca oba końce w metrach, a at(q) mówi, ile metrów jest do ułamka q punktów. */
export function band(fx, pts, w, dur, move, { seed = Math.random(), order = 0, rim = .09 } = {}) { // rim: grubość jasnego obrysu
  const n = pts.length, pos = [], dir = [], S = [], side = [], idx = [], len = []; let L = 0;
  pts.forEach((p, i) => { if (i) L += p.distanceTo(pts[i - 1]); len.push(L); const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]); if (d.lengthSq() < 1e-8) d.set(0, 0, 1); d.normalize(); for (const q of [1, -1]) { pos.push(p.x, p.y, p.z); dir.push(d.x, d.y, d.z); S.push(L); side.push(q); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); for (const [k, a, c] of [['position', pos, 3], ['aDir', dir, 3], ['aS', S, 1], ['aSide', side, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, c)); g.setIndex(idx);
  const m = ink(`if(vS<uTail||vS>uHead) discard; float u=(vS-uTail)/max(uHead-uTail,.01), y=vP.y*(uW+.3), d=abs(y), side=y>0.?1.:0., tp=pow(u,.7)*min(1.,(uHead-vS)*2.+.25)*(1.-uGo), o=min(uO,uW*.3);
    float e=uW*tp*(.72+.28*n1(vS*2.2+side*17.+uS)+.12*n1(vS*7.+side*5.))-uW*.3*tp*pow(abs(fract(vS*.55+uS)-.5)*2.,5.);
    if(tp>.02){ if(d<e+o*tp) c=vec4(CRIM,1.); if(d<e) c=vec4(ROSE,1.); if(d<e-o*.55*tp) c=vec4(INK,1.); if(abs(y-uW*.22*(n1(vS*1.3+uS)-.5))<o*.42*tp) c=vec4(GOLD,1.); }`, { uW: w, uO: rim, uS: seed, uHead: 0, uTail: 0 }, BAND);
  const at = (q) => { const x = clamp(q, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)); return len[i] + (len[i + 1] - len[i]) * (x - i); };
  return show(fx, new THREE.Mesh(g, m), dur, (t, k, dt, u) => { const [tail, head] = move(t, at); u.uTail.value = tail; u.uHead.value = head; }, order);
}

// ---------- uderzenie, ślad, odpryski
/** Kolczasta gwiazda w chwili trafienia: wyskakuje w dwóch klatkach i zapada się do środka. */
export function star(fx, p, r, { arms = 9, dur = .34, lean = .6 } = {}) {
  const o = new THREE.Mesh(quad(), ink('float r=length(vP), a=atan(vP.y,vP.x)+uS, k=a/6.28318*uN, f=abs(fract(k)-.5)*2., l=.55+.45*h(mod(floor(k)+uN,uN)+uS), e=(.18+(l-.18)*pow(1.-f,2.2)), q=smoothstep(.35,1.,uK)*.95+uGo; if(r<e) c=vec4(CRIM,1.); if(r<e*.78) c=vec4(GOLD,1.); if(r<e*.52) c=vec4(INK,1.); if(r<e*q) c=vec4(0.);', { uN: arms, uS: Math.random() * 6, uK: 0, uLean: lean }, FACE));
  o.position.copy(p); return show(fx, o, dur, (t, k, dt, u) => { u.uK.value = k; o.scale.setScalar(r * (.35 + .65 * Math.min(1, t / .05)) * (1 + k * .12)); }, 3);
}
/** Ugryziona dziura w posadzce: rozlewa się od środka, zostaje i na końcu zjada ją od brzegu. cracks: złote rysy (duży ślad) albo sam pierścień. */
export function scar(fx, p, r, dur, { cracks = r > 5 ? 1 : 0, grow = .12 } = {}) {
  const o = new THREE.Mesh(ground(), ink(`float r=length(vP), a=atan(vP.y,vP.x), t=abs(fract(a/6.28318*22.)-.5)*2., e=(.80+.10*ring(a,15.,uS)-.10*t)*uK*(1.-uGo);
    if(r<e) c=vec4(CRIM,1.); if(r<e-.035) c=vec4(ROSE,1.); if(r<e-.055) c=vec4(INK,.94);
    if(uB<.5){ if(abs(r-.45)<.05&&r<e-.06) c=vec4(GOLD,1.); } else { if(abs(r-.5)<.012&&r<e-.06) c=vec4(GOLD,1.); float k=abs(sin(a*3.5+n1(r*9.+uS))); if(r<min(.5,e-.06)&&r>.1&&k<.025/r) c=vec4(GOLD,1.); }`, { uS: Math.random() * 9, uB: cracks, uK: 0 }, FLAT, { low: true, polygonOffset: true, polygonOffsetFactor: -1 }));
  o.position.set(p.x, .045, p.z); o.scale.setScalar(r); o.rotation.y = 0;
  return show(fx, o, dur, (t, k, dt, u) => { u.uK.value = 1 - (1 - Math.min(1, t / grow)) ** 3; u.uGo.value = sm(t, dur - Math.min(.7, dur * .4), dur); }, -2);
}
const CHIP = 'attribute vec3 aC, aV; attribute float aS; uniform float uUp, uOut; uniform float uT; varying vec2 vP; varying float vS; void main(){ vP=aC.xy; vS=aS; float t=uT, q=(1.-exp(-2.2*t))/2.2; vec3 w=vec3(aV.x*uOut*q,aV.y*uUp*t-11.*t*t,aV.z*uOut*q); vec4 p=modelViewMatrix*vec4(w,1.); if((modelMatrix*vec4(w,1.)).y<.0) vS=-1.; float a=aS*40.+t*(6.+aS*9.), z=.16+.3*fract(aS*7.3), s=sin(a), k=cos(a); p.xy+=mat2(k,s,-s,k)*(aC.xy*vec2(z,z*.38)); gl_Position=projectionMatrix*p; }';
/** Czarne odpryski z karminowym brzegiem, co piąty złoty. Lot liczy karta graficzna. */
export function chips(fx, p, { out = 9, up = 9, dur = .8, size = 1 } = {}) {
  const g = shared('tusz-odpryski', () => { const b = new THREE.BufferGeometry(), pos = [], C = [], W = [], S = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, v = .35 + .65 * ((i * 7) % 26) / 26, s = i / 26; for (const [x, y] of [[-1, 0], [0, -1], [1, 0], [-1, 0], [1, 0], [0, 1]]) { pos.push(0, 0, 0); C.push(x, y, 0); W.push(Math.sin(a) * v, .45 + .55 * ((i * 11) % 26) / 26, Math.cos(a) * v); S.push(s); } } b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); b.setAttribute('aV', new THREE.Float32BufferAttribute(W, 3)); b.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); return b; });
  const o = new THREE.Mesh(g, ink('if(vS<0.) discard; float d=abs(vP.x)+abs(vP.y), e=1.-uGo; if(d<e) c=vec4(CRIM,1.); if(d<e-.3) c=vec4(mod(floor(vS*26.+.5),5.)<.5?GOLD:INK,1.);', { uUp: up, uOut: out }, CHIP));
  o.position.copy(p); o.rotation.y = Math.random() * TAU; return show(fx, o, dur, (t, k, dt, u) => { u.uGo.value = sm(k, .55, 1); }, 2);
}

// ---------- bryły: włócznie i zęby. Czerń z karminem tam, gdzie powierzchnia ucieka od oka, i złotą nitką wzdłuż osi.
const BODY = 'varying vec3 vN, vQ; varying vec2 vP; varying float vS; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vQ=-p.xyz; vP=uv; vS=position.z; gl_Position=projectionMatrix*p; }';
const solid = (len) => ink(`vec3 n=normalize(vN), q=normalize(vQ); float f=abs(dot(n,q)); if(n1(vS*3.+vP.x*9.)*.9+.05<uGo) discard;
    c=vec4(f<.34?CRIM:f<.5?ROSE:INK,1.); if(vP.y>1.5&&f>.955&&vS>${(-len).toFixed(1)}) c=vec4(GOLD,1.);`, {}, BODY, { transparent: false, depthWrite: true });
const cone = (r, h, bend = 0) => { const g = new THREE.ConeGeometry(r, h, 7, 3).translate(0, h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend * (p.getY(i) / h) ** 2); g.computeVertexNormals(); return g; };
const mark = (g, v) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, v); return g; };
export const SPEAR = { tip: 1.7, tail: -3.9 };
/** Wielka włócznia z zadziorami wzdłuż osi z, ostrzem do przodu. */
export function spear() {
  const g = shared('tusz-wlocznia', () => {
    const at = [[-3.9, .02], [-3.3, .2], [-2.95, .13], [-2.2, .26], [-1.85, .17], [-1, .32], [-.65, .2], [.1, .36], [.5, .27], [1.7, 0]], shaft = mark(new THREE.LatheGeometry(at.map(([y, r]) => new THREE.Vector2(r, y)), 9), 2);
    const barbs = [[.15, .3, 1.15], [-.75, .26, 1.0], [-1.75, .22, .8], [-2.6, .17, .55]].flatMap(([y, r, l], i) => [0, 1].map((s) => mark(cone(r * .55, l, .16).rotateZ(-2.35).rotateY(s * Math.PI + i * .9).translate(0, y, 0), 0)));
    return mergeGeometries([shaft.toNonIndexed(), ...barbs.map((b) => b.toNonIndexed())]).rotateX(Math.PI / 2);
  });
  const m = new THREE.Mesh(g, solid(9)); m.castShadow = true; return m;
}
/** Korona cierni: przebija posadzkę od środka na zewnątrz, rozchyla się i chowa. Nigdy nie wychodzi poza koło r. */
export function crown(fx, p, r, { n = 15, h = 5, dur = .8 } = {}) {
  const g = shared(`tusz-korona-${n}`, () => mergeGeometries(Array.from({ length: n }, (_, i) => { const l = i % 3 === 1 ? 1 : i % 3 ? .62 : .8; return mark(cone(.085, l, .10).rotateZ(-.30).translate(.64 + .05 * (i % 2), -.02, 0).rotateY(i / n * TAU + (i % 2) * .08), 2).toNonIndexed(); })));
  const o = new THREE.Mesh(g, solid(99)); o.position.set(p.x, 0, p.z); o.rotation.y = Math.random() * TAU;
  return show(fx, o, dur, (t, k) => { const q = 1 - (1 - Math.min(1, t / .13)) ** 3, up = q * (1 - sm(k, .45, 1)), w = r * (.45 + .55 * q); o.scale.set(w, Math.max(.001, h * up), w); });
}
/** Czarny cierń z odnogami, wysoki na 3,6 m: słup Klatki piorunów. */
export function thorn() {
  const g = shared('tusz-ciern', () => mergeGeometries([mark(cone(.46, 3.6, .3), 2), ...[[.5, 1.5, .55], [2.6, 1.2, .5], [4.5, 1.8, .6]].map(([a, l, t]) => mark(cone(.24, l, .1).rotateZ(-t).translate(.2, 0, 0).rotateY(a), 2)), ...[[1.2, 1.5], [3.6, 2.2]].map(([a, y]) => mark(cone(.13, .8, .1).rotateZ(-1.1).translate(.12, y, 0).rotateY(a), 0))].map((q) => q.toNonIndexed())));
  const m = new THREE.Mesh(g, solid(99)); m.castShadow = true; return m;
}
const ROW = 'uniform float uHead, uUp; varying vec3 vN, vQ; varying vec2 vP; varying float vS; void main(){ vec3 q=position; q.y*=clamp((uHead-q.z)*.35,0.,1.)*uUp; vec4 p=modelViewMatrix*vec4(q,1.); vN=normalMatrix*normal; vQ=-p.xyz; vP=uv; vS=position.y; gl_Position=projectionMatrix*p; }';
/** Rząd cierni wzdłuż pasa: wyrasta za czołem pęknięcia i zaraz się chowa. w: jak daleko od osi, h: skala wysokości. */
export function thorns(fx, from, yaw, len, { w = .9, h = 1, run = .1, dur = .7 } = {}) {
  const n = Math.max(3, Math.min(34, Math.round(len / 1.6))), g = shared(`tusz-rzad-${n}`, () => mergeGeometries(Array.from({ length: n }, (_, i) => mark(cone(.17 + .07 * (i % 3), .8 + .75 * ((i * 7) % 5) / 4, .15 * (i % 2 ? 1 : -1)).rotateZ((i % 2 ? -1 : 1) * .28).rotateY(i * 1.3).translate((i % 2 ? 1 : -1) * (.35 + .65 * ((i * 3) % 4) / 3), 0, (i + .5) * 1.6), 0).toNonIndexed())));
  const o = new THREE.Mesh(g, ink('vec3 n=normalize(vN), q=normalize(vQ); float f=abs(dot(n,q)); c=vec4(f<.42?CRIM:f<.68?ROSE:INK,1.);', { uHead: 0, uUp: 1 }, ROW, { transparent: false, depthWrite: true })); o.position.set(from.x, 0, from.z); o.rotation.y = yaw; o.scale.set(w, h, 1);
  return show(fx, o, dur, (t, k, dt, u) => { u.uHead.value = t / run * (len + 3); u.uUp.value = Math.max(.001, 1 - sm(k, .35, 1)); });
}
/** Wieniec zębów na okręgu r: wyskakuje z posadzki, zaciska się do środka i chowa. */
export function jaws(fx, p, r, { n = 18, h = 2.1, dur = .62 } = {}) {
  const g = shared(`tusz-zeby-${n}`, () => mergeGeometries(Array.from({ length: n }, (_, i) => mark(cone(.075, .28 * (i % 2 ? .7 : 1), -.1).rotateY(0).translate(1, 0, 0).rotateY(i / n * TAU), 0).toNonIndexed())));
  const o = new THREE.Mesh(g, solid(99)); o.position.set(p.x, 0, p.z);
  return show(fx, o, dur, (t, k) => { const up = Math.min(1, t / .07) * (1 - sm(k, .5, 1)); o.scale.set(r * (1 - .12 * sm(k, .05, .4)), Math.max(.001, h / .28 * up), r * (1 - .12 * sm(k, .05, .4))); });
}
