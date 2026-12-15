import * as THREE from 'three';
import { toon } from './toon.js?v=55cc4fed';

/** Gdzie w każdej budowli wisi kryształ i jaki jest duży. */
const GEM = { posag: [0, 11.7, 3.4, .95], iglica: [0, 24.6, 0, 1.15], wieza: [1.95, 21.4, .3, 1.1] };
const CALM = { gem: [.5, 2.2, 2.6], vein: [.35, .75, 2.1], under: [.10, .09, .34] };
const RAGE = { gem: [.5, 2.2, 2.6], vein: [2.9, .34, .12], under: [.42, .05, .07] }; // kryształy zostają zimne, żeby odcinały się od nieba
const DARK = { gem: [1.3, .1, .08], vein: [1.9, .10, .06], under: [.20, .01, .02] };

/** Każda ściana dostaje własny odcień, a spody są ciemniejsze: kamień przestaje być jednolitą plamą. */
function shade(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const h = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7) * 43758.5, r = h - Math.floor(h);
    for (let k = i; k < i + 3; k++) {
      const up = n.getY(k), v = .86 + (r - .5) * .22 + Math.max(0, up) * .5 + Math.min(0, up) * .3;
      c.set([v, v * (1 + Math.max(0, up) * .04), v * (1 + Math.max(0, -up) * .12)], k * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** Kreskowany kamień z łuną otchłani od spodu i jasną krawędzią od strony nieba. */
function stone(color, under) {
  const m = toon({ color, hatch: true, vertexColors: true }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.uUnder = under;
    s.vertexShader = `varying vec3 vW;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;`)}`;
    s.fragmentShader = `varying vec3 vW; uniform vec3 uUnder;\n${s.fragmentShader.replace('#include <opaque_fragment>', `
      float below = 1. - smoothstep(-16., 9., vW.y), rim = 1. - abs(dot(normalize(vViewPosition), normal));
      outgoingLight += uUnder * (below * (.5 + .5 * max(0., -normal.y)) + smoothstep(.62, .8, rim) * .8);
      #include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => 'otoczenie';
  return m;
}

/** Posągi, wieże i ruiny dryfujące wokół areny. */
export class Surroundings {
  constructor(scene, model) {
    const under = { value: new THREE.Color() };
    this.under = under.value;
    this.gem = new THREE.MeshBasicMaterial(); this.vein = new THREE.MeshBasicMaterial();
    const mats = { kamien: stone(0x4a5474, under), ozdoba: stone(0x8a8798, under), kosc: stone(0xa88a70, under), mrok: new THREE.MeshBasicMaterial({ color: 0x05040c }), zar: this.vein, okno: this.gem };
    const shapes = {};
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      const [group, mat] = o.name.split('_'), lit = !['mrok', 'zar', 'okno'].includes(mat);
      o.geometry.applyMatrix4(o.matrixWorld);
      (shapes[group] ||= []).push([lit ? shade(o.geometry) : o.geometry, mats[mat]]);
    });

    this.items = []; this.sets = []; this.on = true;
    const put = (kind, a, r, y, s, o = {}) => {
      const it = { kind, p: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), s: [].concat(s), q: new THREE.Euler(o.rx || 0, o.ry ?? Math.atan2(-Math.cos(a), -Math.sin(a)), o.rz || 0, 'YXZ'), amp: o.amp ?? .7, w: .25 + Math.random() * .35, t: Math.random() * 9, spin: o.spin || 0, m: new THREE.Matrix4() };
      this.items.push(it); return it;
    };
    const R = (a, b) => a + Math.random() * (b - a), tau = Math.PI * 2, kinds = ['posag', 'iglica', 'wieza'];
    for (let i = 0; i < 12; i++) { // pierwszy krąg: posągi na przemian z wieżami
      const k = kinds[i % 3];
      put(k, i / 12 * tau + .13, k === 'posag' ? 46 : 49, k === 'posag' ? R(-2.5, -.5) : R(-7, -3), k === 'posag' ? 1 : R(.95, 1.1), { rz: R(-.04, .04), rx: k === 'posag' ? .05 : 0 });
    }
    for (let i = 0; i < 9; i++) put(kinds[1 + i % 2], (i + R(.2, .8)) / 9 * tau, R(88, 118), R(-16, 2), R(1.4, 2.1), { rz: R(-.1, .1), amp: 1.2 }); // dalekie sylwetki we mgle
    for (let i = 0; i < 13; i++) put(i % 2 ? 'dlon' : 'wyspa', (i + R(.25, .75)) / 13 * tau, R(64, 84), R(-9, 15), R(.8, 1.35), { ry: R(0, tau), rz: R(-.16, .16), rx: R(-.1, .1), amp: 1.4, spin: R(-.02, .02) });
    for (let i = 0; i < 46; i++) { const s = R(1.2, 5); put(`glaz${1 + i % 3}`, R(0, tau), R(58, 135), R(-25, 34), [s, s * R(.8, 1.2), s], { ry: R(0, tau), rx: R(-.5, .5), rz: R(-.5, .5), amp: 1.6, spin: R(-.07, .07) }); }
    this.gems = this.items.filter((it) => GEM[it.kind]).map((it) => ({ it, at: GEM[it.kind], m: new THREE.Matrix4() }));

    const add = (list, parts) => {
      for (const [geo, mat] of parts) {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.frustumCulled = false; scene.add(mesh); this.sets.push({ mesh, list });
      }
    };
    for (const [kind, parts] of Object.entries(shapes)) add(kind === 'krysztal' ? this.gems : this.items.filter((it) => it.kind === kind), parts);
    this.update(0, 0, 0, 0);
  }

  set(on) { this.on = on; for (const { mesh } of this.sets) mesh.visible = on; }

  update(dt, t, mood, dark) {
    if (!this.on) return;
    for (const [c, key] of [[this.gem.color, 'gem'], [this.vein.color, 'vein'], [this.under, 'under']]) {
      const pulse = key === 'vein' ? .8 + .2 * Math.sin(t * 1.7) : 1;
      c.setRGB(...CALM[key].map((v, i) => { const k = v + (RAGE[key][i] - v) * mood; return (k + (DARK[key][i] - k) * dark) * pulse; }));
    }
    for (const it of this.items) {
      it.q.y += it.spin * dt;
      P.copy(it.p); P.y += Math.sin(t * it.w + it.t) * it.amp;
      it.m.compose(P, Q.setFromEuler(it.q), S.set(it.s[0], it.s[1] ?? it.s[0], it.s[2] ?? it.s[0]));
    }
    for (const { it, at, m } of this.gems) {
      P.set(at[0], at[1] + Math.sin(t * 1.1 + it.t) * .18, at[2]);
      m.compose(P, Q.setFromEuler(E.set(0, t * .5 + it.t, 0)), S.setScalar(at[3])).premultiply(it.m);
    }
    for (const { mesh, list } of this.sets) { list.forEach((e, i) => mesh.setMatrixAt(i, e.m)); mesh.instanceMatrix.needsUpdate = true; }
  }
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
