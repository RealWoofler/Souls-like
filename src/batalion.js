import * as THREE from 'three';

const MAX = 48, UP = new THREE.Vector3(0, 1, 0);
const VERT = `varying vec3 vN; varying float vD, vY; varying vec3 vP;
  void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.), m = viewMatrix * w; vY = position.y; vP = -m.xyz; vD = -m.z; vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * m; }`;
const FRAG = `varying vec3 vN; varying float vD, vY; varying vec3 vP;
  void main(){
    float fade = smoothstep(0., 1.6, vY), blisko = smoothstep(4.5, 9., vD); // nogi rozpływają się w mgłę, a przy kamerze cały płynnie blednie
    if (blisko < .02 || fract(dot(floor(gl_FragCoord.xy), vec2(.5, .25))) * .9 > fade) discard;
    float rim = 1. - abs(dot(normalize(vN), normalize(vP)));
    vec3 c = mix(vec3(.018, .008, .045), vec3(.075, .035, .17), step(.55, vN.y * .5 + .5)); c = mix(c, vec3(.62, .34, 1.35), smoothstep(.80, .93, rim));
    gl_FragColor = vec4(c, blisko);
    gl_FragDepth = 1. - (1. - gl_FragCoord.z) * mix(.1, 1., blisko); // im bliżej kamery, tym głębiej się cofa: obrys gaśnie razem z nim, a mag i boss zostają przed nim
  }`;

/** Widmowy batalion: kopie Dyrygenta zastygłe w dwóch pozach. Wszyscy żołnierze rysują się za jednym zamachem, więc może ich być wielu. */
export class Battalion {
  /** poses: gotowe bryły, np. { garda, pchniecie }. */
  constructor(scene, poses) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true }); this.sets = {}; this.group = new THREE.Group(); scene.add(this.group); this.dummy = new THREE.Object3D();
    for (const k in poses) { const m = this.sets[k] = new THREE.InstancedMesh(poses[k], this.mat, MAX); m.count = 0; m.frustumCulled = false; m.renderOrder = -1; this.group.add(m); }
  }
  clear() { for (const k in this.sets) this.sets[k].count = 0; }
  /** rise: 0 pod ziemią, 1 stoi. Po ustawieniu wszystkich trzeba wywołać show(). */
  put(pose, x, y, z, angle, rise = 1) {
    const m = this.sets[pose], d = this.dummy; if (rise <= .01 || m.count >= MAX) return;
    d.position.set(x, y, z); d.quaternion.setFromAxisAngle(UP, angle); d.scale.set(.6 + .4 * rise, rise, .6 + .4 * rise); d.updateMatrix(); m.setMatrixAt(m.count++, d.matrix);
  }
  show() { for (const k in this.sets) this.sets[k].instanceMatrix.needsUpdate = true; }
}

/** Skleja całą postać w tej pozie, w jakiej teraz stoi, w jedną bryłę (w metrach, stopy na y = 0). parts: [układ części, jej bryły]. */
export function bake(rig, parts, pos, lift = 0) {
  const P = [], N = [], idx = [], v = new THREE.Vector3(), n3 = new THREE.Matrix3();
  rig.updateWorldMatrix(true, true);
  for (const [group, geos] of parts) for (const geo of geos) {
    const M = group.matrixWorld, p = geo.attributes.position, n = geo.attributes.normal, base = P.length / 3, flip = M.determinant() < 0; n3.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); P.push(v.x - pos.x, v.y - lift, v.z - pos.z); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); }
    const I = geo.index ? geo.index.array : Array.from({ length: p.count }, (_, i) => i); for (let i = 0; i < I.length; i += 3) idx.push(I[i] + base, I[i + (flip ? 2 : 1)] + base, I[i + (flip ? 1 : 2)] + base);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
