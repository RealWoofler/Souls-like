import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inkMaterial } from './nowe.js?v=8f37c416';

/**
 * Rozpętane zaklęcia z zakończenia Malgora (oddaje.js mówi, kiedy i gdzie są, a ten plik je rysuje): żywe słońce i Zaćmienie, piorun, krąg włóczni, cień maga, cięcie i strugi krwi.
 * Wszystko powstaje razem z grą i czeka schowane, więc w scenie nic się nie wczytuje. Nic nie losuje z Math.random: kształt wynika z czasu.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const hash = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
const PAT = `const vec3 INK=vec3(.008,0.,.018), CRIM=vec3(.62,.012,.075), GOLD=vec3(.98,.46,.06), PALE=vec3(1.02,.84,.55);
  float hh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
  float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float crack(vec3 p){ vec3 g=floor(p), f=fract(p); float a=9., b=9.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 o=vec3(x,y,z), q=g+o; float d=length(o+vec3(hh(q),hh(q+7.3),hh(q+3.9))*.9-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }`;

/** Płonąca bryła: pękająca czarna kula, a wokół niej poszarpany ogień z warkoczem w stronę, z której leci. dark: Zaćmienie, czyli gładka czerń w wąskiej, bladej koronie. */
export class Star {
  constructor(dark = false) {
    const u = this.u = { uPull: { value: V(0, 1, 0) }, uS: { value: 0 }, uTail: { value: 1 }, uD: { value: 1 }, uSpin: { value: 0 } }, geo = new THREE.IcosahedronGeometry(1, 24), g = this.group = new THREE.Group(); g.visible = false;
    const vs = (grow, spike) => `${PAT} uniform vec3 uPull; uniform float uS, uTail; varying vec3 vP, vN2, vE; void main(){ vec3 d=normalize(position), fl=d+uPull*-uS*.55; float f=n3(fl*3.2), g=n3(fl*7.+3.); float a=max(0.,dot(d,uPull)); float R=1.+${grow}+${spike}*(pow(f,2.)*1.1+pow(g,3.)*.9)+uTail*${spike}*1.6*pow(a,3.)*(1.+1.6*f+g); vP=d; vec4 q=modelViewMatrix*vec4(d*R,1.); vN2=normalMatrix*d; vE=-q.xyz; gl_Position=projectionMatrix*q; }`;
    const add = (v, f, side) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: v, fragmentShader: f, side })); m.frustumCulled = false; g.add(m); }, HEAD = `${PAT} uniform float uD, uSpin; varying vec3 vP, vN2, vE;`;
    add(vs('0.', '0.'), dark ? `${HEAD} void main(){ float f=abs(dot(normalize(vN2),normalize(vE))); vec3 c=INK; if(f<.34) c=vec3(.10,.02,.26); if(f<.20) c=PALE*1.35; gl_FragColor=vec4(c,1.); }`
      : `${HEAD} void main(){ float f=abs(dot(normalize(vN2),normalize(vE))), s=sin(uSpin), k=cos(uSpin); vec3 p=vec3(vP.x,vP.y*k-vP.z*s,vP.y*s+vP.z*k); float c0=crack(p*2.1+n3(p*4.6)*.5), w=n3(p*1.7+4.), z=.03+.16*smoothstep(.3,.75,w); vec3 c=vec3(.022,.012,.014); if(c0<z+.05) c=CRIM; if(c0<z) c=GOLD*1.2; if(c0<z*.45) c=PALE*1.25; if(f<.42) c=GOLD*1.15; if(f<.26) c=PALE*1.3; gl_FragColor=vec4(c,1.); }`, THREE.FrontSide);
    for (const [grow, spike, c] of dark ? [['.04', '.16', 'PALE*1.25'], ['.07', '.34', 'GOLD'], ['.11', '.62', 'mix(vec3(.16,.04,.42),CRIM,uD)'], ['.17', '.70', 'INK']] : [['.05', '.34', 'PALE*1.05'], ['.09', '.58', 'GOLD*1.1'], ['.13', '.74', 'mix(vec3(.75,.16,.02),CRIM,uD)'], ['.19', '.80', 'INK']]) add(vs(grow, spike), `${HEAD} void main(){ gl_FragColor=vec4(${c},1.); }`, THREE.BackSide);
  }
  /** pull: jednostkowy kierunek warkocza; dirt: ile karminu Malgora jeszcze na nim siedzi. */
  put(p, r, t, { pull, tail = 1, dirt = 0 } = {}) {
    this.group.visible = !!p && r > .02; if (!this.group.visible) return; const u = this.u; this.group.position.copy(p); this.group.scale.setScalar(r); if (pull) u.uPull.value.copy(pull); u.uS.value = t; u.uSpin.value = t * 1.5; u.uTail.value = tail; u.uD.value = dirt;
  }
}

/** Włócznie maga: czarne drzewce, długi kościany grot, złoty obrys (karminowy, póki należą do Malgora). */
export class Lances {
  constructor(n) {
    const geo = mergeGeometries([new THREE.LatheGeometry([[0, -4.6], [.05, -4.4], [.09, -2], [.10, 0], [.22, .1], [.12, .3], [.30, .75], [.20, 1.6], [0, 3.1]].map(([r, y]) => new THREE.Vector2(r, y)), 6), ...[0, 1].map((s) => new THREE.ConeGeometry(.10, 1.1, 5).translate(0, .5, 0).rotateZ(-2.5).translate(.12, .5, 0).rotateY(s * Math.PI))].map((g) => { const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }));
    this.dirt = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aD', this.dirt); this.group = new THREE.Group(); this.group.visible = false;
    const vs = (o) => `attribute float aD; varying vec3 vN2; varying float vY, vD; void main(){ vN2=mat3(modelMatrix)*mat3(instanceMatrix)*normal; vY=position.y; vD=aD; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position+normal*${o},1.); }`, add = (v, f, side) => { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: `${PAT} varying vec3 vN2; varying float vY, vD; void main(){ ${f} }`, side }), n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; };
    this.all = [add(vs('0.'), 'float l=dot(normalize(vN2),normalize(vec3(.4,.8,.45))); vec3 c=vY>.12?mix(vec3(.30,.20,.16),vec3(.95,.76,.52),step(.05,l)):INK*2.; if(vY>-.1&&vY<.12) c=GOLD; if(vY<-.2&&fract(vY*.7)<.08) c=GOLD; gl_FragColor=vec4(c,1.);', THREE.FrontSide), add(vs('.055'), 'gl_FragColor=vec4(mix(GOLD*1.15,CRIM,vD),1.);', THREE.BackSide), add(vs('.10'), 'gl_FragColor=vec4(INK,1.);', THREE.BackSide)];
    this.up = V(0, 1, 0); this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4(); this.s = V();
  }
  begin() { this.n = 0; }
  add(p, dir, k, dirt) { if (k < .02) return; this.m.compose(p, this.q.setFromUnitVectors(this.up, dir), this.s.setScalar(k)); for (const m of this.all) m.setMatrixAt(this.n, this.m); this.dirt.setX(this.n++, dirt); }
  end() { this.group.visible = this.n > 0; for (const m of this.all) { m.count = this.n; m.instanceMatrix.needsUpdate = true; } this.dirt.needsUpdate = true; }
}

/** Płaskie wstęgi zwrócone do kamery, wszystkie w jednej siatce: pioruny, ślad cięcia, krew. */
export class Strips {
  constructor(max = 5200) {
    const g = this.g = new THREE.BufferGeometry(); this.max = max; this.P = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('color', this.C); g.setIndex(new THREE.BufferAttribute(new Uint16Array(max * 3), 1)); g.index.setUsage(THREE.DynamicDrawUsage);
    this.group = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.group.frustumCulled = false; this.group.visible = false; this.a = V(); this.b = V();
  }
  begin(eye) { this.n = this.i = 0; this.eye = eye; }
  add(pts, w, col, near = 0) {
    const c = pts.length, { a, b } = this, P = this.P.array, C = this.C.array, I = this.g.index.array; if (c < 2 || this.n + c * 2 > this.max) return;
    pts.forEach((p, j) => {
      const A = pts[Math.max(0, j - 1)], B = pts[Math.min(c - 1, j + 1)], W = Math.max(0, w(j / (c - 1))); a.copy(this.eye).sub(p).normalize(); b.copy(B).sub(A).cross(a).normalize().multiplyScalar(W);
      for (const s of [1, -1]) { const k = this.n++ * 3; P[k] = p.x + a.x * near + b.x * s; P[k + 1] = p.y + a.y * near + b.y * s; P[k + 2] = p.z + a.z * near + b.z * s; C[k] = col[0]; C[k + 1] = col[1]; C[k + 2] = col[2]; }
      if (j) { const n = this.n; I[this.i++] = n - 4; I[this.i++] = n - 3; I[this.i++] = n - 2; I[this.i++] = n - 2; I[this.i++] = n - 3; I[this.i++] = n - 1; }
    });
  }
  end() { this.group.visible = this.n > 0; if (!this.n) return; this.g.setDrawRange(0, this.i); for (const [q, n] of [[this.P, this.n * 3], [this.C, this.n * 3], [this.g.index, this.i]]) { q.clearUpdateRanges(); q.addUpdateRange(0, n); q.needsUpdate = true; } }
  /** Piorun z trzech wstęg: ciemny brzeg, błękit, jasny rdzeń, z odnogami. seed: kształt; dirt: karminowy brzeg. */
  volt(a, b, w, seed, { forks = 3, amp = .16, dirt = 0 } = {}) {
    let s = seed * 131.7; const R = () => hash(s += 1.37), L = a.distanceTo(b), go = (a, b, w, amp, kids) => {
      const n = Math.max(4, Math.round(a.distanceTo(b) / 1.3)), pts = [a.clone()], end = (u) => (kids ? 1 : 1 - u); for (let i = 1; i < n; i++) { const j = L * amp * .4 + .06; pts.push(a.clone().lerp(b, i / n).add(V((R() - .5) * 2 * j, (R() - .5) * 1.6 * j, (R() - .5) * 2 * j))); } pts.push(b.clone());
      this.add(pts, (u) => w * 1.6 * end(u), dirt > .5 ? [.62, .012, .075] : [.05, .10, .55]); this.add(pts, (u) => w * end(u), [.35, .75, 1.3], .06); this.add(pts, (u) => w * .45 * end(u), [1.6, 2, 2.2], .12);
      for (let i = 0; i < kids; i++) { const q = pts[1 + Math.floor(R() * (n - 1))], d = b.clone().sub(a).normalize().multiplyScalar(L * (.12 + R() * .16)).add(V((R() - .5) * L * .3, (R() - .35) * L * .25, (R() - .5) * L * .3)); go(q, q.clone().add(d), w * .5, amp * .5, 0); }
    }; go(a, b, w, amp, forks);
  }
}

/** Sobowtór: cień maga z tuszu. Powtarza jego ruch, bo co klatkę przejmuje ułożenie całego ciała. */
export class Shade {
  constructor(player) {
    this.src = player.mesh; const m = this.group = player.mesh.clone(), mat = this.mat = inkMaterial(), junk = []; m.traverse((o) => { if (o.isLight) junk.push(o); if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } }); for (const o of junk) o.removeFromParent();
    this.pairs = []; const walk = (a, b) => { this.pairs.push([a, b]); const A = a.children.filter((o) => !o.isLight); b.children.forEach((o, i) => { if (A[i]) walk(A[i], o); }); }; walk(player.mesh, m); m.visible = false;
  }
  put(p, face, rise) {
    const m = this.group; m.visible = !!p && rise > .02; if (!m.visible) return;
    for (const [a, b] of this.pairs) { if (b === m) continue; b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible; if (a.geometry) b.geometry = a.geometry; } m.position.copy(p); m.rotation.y = face; m.scale.set(1, rise, 1);
  }
}
