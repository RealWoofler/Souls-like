import * as THREE from 'three';

const MAX = 48, UP = new THREE.Vector3(0, 1, 0);
const VERT = `varying vec3 vN; varying float vD, vY; varying vec3 vP;
  void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.), m = viewMatrix * w; vY = position.y; vP = -m.xyz; vD = -m.z; vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * m; }`;
const FRAG = `varying vec3 vN; varying float vD, vY; varying vec3 vP;
  void main(){
    float fade = smoothstep(3.5, 9., vD) * smoothstep(0., 1.6, vY);                              // nogi rozpływają się w mgłę, a tuż przy kamerze znika cały
    if (fract(dot(floor(gl_FragCoord.xy), vec2(.5, .25))) * .9 > fade) discard;
    float rim = 1. - abs(dot(normalize(vN), normalize(vP)));
    vec3 c = mix(vec3(.018, .008, .045), vec3(.075, .035, .17), step(.55, vN.y * .5 + .5)); c = mix(c, vec3(.62, .34, 1.35), smoothstep(.80, .93, rim));
    gl_FragColor = vec4(c, 1.);
  }`;

/** Widmowy batalion: kopie Dyrygenta zastygłe w dwóch pozach. Wszyscy żołnierze rysują się za jednym zamachem, więc może ich być wielu. */
export class Battalion {
  /** poses: gotowe bryły, np. { garda, pchniecie }. */
  constructor(scene, poses) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG }); this.sets = {}; this.group = new THREE.Group(); scene.add(this.group); this.dummy = new THREE.Object3D();
    for (const k in poses) { const m = this.sets[k] = new THREE.InstancedMesh(poses[k], this.mat, MAX); m.count = 0; m.frustumCulled = false; this.group.add(m); }
  }
  clear() { for (const k in this.sets) this.sets[k].count = 0; }
  /** rise: 0 pod ziemią, 1 stoi. Po ustawieniu wszystkich trzeba wywołać show(). */
  put(pose, x, y, z, angle, rise = 1) {
    const m = this.sets[pose], d = this.dummy; if (rise <= .01 || m.count >= MAX) return;
    d.position.set(x, y, z); d.quaternion.setFromAxisAngle(UP, angle); d.scale.set(.6 + .4 * rise, rise, .6 + .4 * rise); d.updateMatrix(); m.setMatrixAt(m.count++, d.matrix);
  }
  show() { for (const k in this.sets) this.sets[k].instanceMatrix.needsUpdate = true; }
}

/** Skleja całą postać w tej pozie, w jakiej teraz stoi, w jedną bryłę (w metrach, stopy na y = 0). */
export function bake(rig, pos, lift = 0) {
  const P = [], N = [], idx = [], v = new THREE.Vector3(), n3 = new THREE.Matrix3();
  rig.updateWorldMatrix(true, true);
  rig.traverse((o) => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, base = P.length / 3; n3.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); P.push(v.x - pos.x, v.y - lift, v.z - pos.z); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); }
    if (o.geometry.index) for (const i of o.geometry.index.array) idx.push(i + base); else for (let i = 0; i < p.count; i++) idx.push(i + base);
  });
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
