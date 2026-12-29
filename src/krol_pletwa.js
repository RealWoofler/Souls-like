/**
 * Płetwa lewiatana na plecach Króla w fazie II: sztywny wachlarz z dziesięciu szklanych klinów w złotych kolcach.
 * Gdy Król stoi, rozkłada się, a w zrywie, przez cały skok, w pochyleniu i przemianie składa się za nim. Każda połowa zamyka się osobno,
 * gdy przez jej miejsce przechodzi drzewce albo łokieć, więc nic przez nią nie przenika. Cały wachlarz to jedna siatka na materiał z dziesięcioma kośćmi.
 */
import * as THREE from 'three';
const V = (...a) => new THREE.Vector3(...a), { clamp, smoothstep } = THREE.MathUtils, M4 = () => new THREE.Matrix4();
const ILE = 10, KLIN = 23.5 * Math.PI / 180, ZAWIAS = V(0, 4, -1.55), ZASIEG = 8.6;

export class Pletwa {
  constructor(K, J) {
    this.K = K; this.J = J; const zb = new Map(); this.w = [0, 0]; this.v = [0, 0]; this.pochyl = 0; this.odchyl = 0; this.y = 0;
    for (let i = 0; J['fan' + i]; i++) { for (const m of J['fan' + i].children) { const l = zb.get(m.material) ?? { g: [], stare: [], cien: m.castShadow }; l.g.push([m.geometry, i]); l.stare.push(m); zb.set(m.material, l); } delete J['fan' + i]; }
    const kosci = Array.from({ length: ILE }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.sk = new THREE.Skeleton(kosci, kosci.map(M4)); this.sk.update = () => {}; this.sk.computeBoneTexture(); this.group = new THREE.Group(); this.group.position.copy(ZAWIAS); this.group.userData.pletwa = true; J.torso.add(this.group);
    for (const [mat, l] of zb) {
      const n = l.g.reduce((q, [g]) => q + g.attributes.position.count, 0), out = new THREE.BufferGeometry(), ix = [], si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); let at = 0;
      for (const k of ['position', 'normal']) { const a = new Float32Array(n * 3); let o = 0; for (const [g] of l.g) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
      for (const [g, i] of l.g) { for (const x of g.index.array) ix.push(x + at); const c = g.attributes.position.count; for (let j = at; j < at + c; j++) { si[j * 4] = i; sw[j * 4] = 1; } at += c; }
      out.setIndex(ix); out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      const m = new THREE.SkinnedMesh(out, mat); m.bindMode = THREE.DetachedBindMode; m.bind(this.sk, M4()); m.frustumCulled = false; m.castShadow = l.cien; this.group.add(m);
      for (const r of Object.values(K.rysy ?? {})) if (r.includes(l.stare[0])) { for (const s of l.stare) r.splice(r.indexOf(s), 1); r.push(m); } // rysy na płetwie zapalają się razem z resztą
    }
    this.uloz();
  }
  /** Kąt od pionu, pod którym punkt (układ tułowia) mija wachlarz; null, gdy go nie dotyka. */
  kat(p) { const x = p.x - ZAWIAS.x, y = p.y - ZAWIAS.y, r = Math.hypot(x, y); return r > ZASIEG + .6 ? null : r < .9 ? 0 : Math.atan2(Math.abs(x), y); }
  /** Ile może się otworzyć lewa i prawa połowa: drzewce i ręce z tyłu mają pierwszeństwo. */
  miejsce() {
    const { J } = this, Ti = J.torso.quaternion.clone().invert(), lok = (p) => p.clone().sub(J.torso.position).applyQuaternion(Ti), max = [1, 1], KON = KLIN * ILE / 2, tnij = (p, luz) => { const f = this.kat(p); if (f === null) return; const s = p.x < 0 ? 0 : 1; max[s] = Math.min(max[s], clamp((f - luz) / KON, 0, 1)); if (Math.abs(p.x) < .5) max[1 - s] = Math.min(max[1 - s], max[s]); };
    const b = V(0, 0, 1).applyQuaternion(J.bron.quaternion), o = J.bron.position, L = lok(o.clone().addScaledVector(b, -5.9)), D = lok(o.clone().addScaledVector(b, 13.6)).sub(L), gl = (y) => ZAWIAS.z - .35 - (y - ZAWIAS.y) * .12; // płaszczyzna wachlarza lekko odchylona do tyłu
    if (this.K.J === J && J.bron.visible) for (let i = 0; i <= 26; i++) { const p = L.clone().addScaledVector(D, i / 26); if (Math.abs(p.z - gl(p.y)) < .75) tnij(p, .16); }
    for (const s of 'RL') { const u = lok(J['uarm' + s].position), l = lok(J['farm' + s].position), h = lok(J['hand' + s].position); for (const [p, g] of [[l, 1.1], [u.clone().lerp(l, .55), .85], [u.clone().lerp(l, .8), 1], [l.clone().lerp(h, .3), .95], [l.clone().lerp(h, .65), .8], [h, .9]]) if (p.z < gl(p.y) + g) tnij(p, .42); }
    this.glowa = Math.max(0, ...[[1.7, -1.05], [4.3, -1.75], [3.4, -1.95], [2.3, -1.7]].map(([y, z]) => { const q = V(0, y, z).applyQuaternion(J.head.quaternion).add(J.head.position).sub(ZAWIAS), d = Math.hypot(q.y, q.z); return Math.atan2(-q.z, q.y) + .95 / d - .12; })); // głowa odchylona do tyłu odsuwa cały wachlarz
    return max;
  }
  ruch(dt) {
    const { K, J } = this; if (!K.rigs.P.rig.visible || !dt) return; const y = K.lift ?? 0, vy = (y - this.y) / dt; this.y = y;
    const v = Math.hypot(K.move.length(), Math.min(40, Math.abs(vy))), glowa = V(0, 1, 0).applyQuaternion(J.torso.quaternion).y; // glowa: 1 stoi prosto, 0 leży
    const stoi = K.morph || K.hp <= 0 ? 0 : clamp(1.12 - v / 14, 0, 1) * smoothstep(glowa, .45, .8) * (1 - smoothstep(Math.abs(y), .1, 1.2)) * (K.flip > .05 ? 0 : 1), max = this.miejsce();
    for (const s of [0, 1]) { const cel = Math.min(stoi, max[s]), om = cel < this.w[s] ? (max[s] < this.w[s] ? 70 : 34) : 11, x = this.w[s] - cel, m = (this.v[s] + om * x) * dt, e = Math.exp(-om * dt); this.v[s] = (this.v[s] - om * m) * e; this.w[s] = cel + (x + m) * e; } // zamyka się szybciej, niż otwiera
    this.odchyl += (Math.min(1.1, this.glowa) - this.odchyl) * (1 - Math.exp(-(this.glowa > this.odchyl ? 60 : 9) * dt)); this.pochyl += ((1 - stoi) - this.pochyl) * (1 - Math.exp(-12 * dt)); this.uloz();
  }
  uloz() {
    const t = this.K.G.time ?? 0, m = M4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < ILE; i++) {
      const o = i - (ILE - 1) / 2, s = o < 0 ? 0 : 1, w = this.w[s], zg = .10 + .90 * w; e.set(-.12 - Math.max(this.odchyl, .95 * this.pochyl) - .10 * (1 - w) + Math.sin(t * 1.3 + i * .5) * .014 * w, 0, -o * KLIN * zg, 'XYZ'); // oddycha razem z nim
      m.compose(V(0, 0, -.03 * Math.abs(o) * (1 - w)), q.setFromEuler(e), V(.16 + .84 * w, 1, 1)).toArray(this.sk.boneMatrices, i * 16);
    }
    this.sk.boneTexture.needsUpdate = true;
  }
}
