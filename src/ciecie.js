import * as THREE from 'three';
import { play } from './audio.js?v=8f37c416';
import { toon } from './toon.js?v=8f37c416';

const HOT = [4.5, .7, .5], HORNS = ['hornL', 'hornR', 'ramL', 'ramR', 'midL', 'midR'];

/** Kopia materiału razem z kreskowaniem tuszem (samo clone() gubi zmiany w shaderze). */
export function copyInk(m) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }

function build(pos, nor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** Przecina siatkę płaszczyzną (w jej układzie). Zwraca dwie części, przekrój do zaklejenia dziury i jego środek, albo null, gdy płaszczyzna ją mija. */
export function clip(geo, plane) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = I ? I.count : P.count;
  const pos = [[], []], nor = [[], []], rim = [];
  const at = (i) => { const k = I ? I.getX(i) : i, p = new THREE.Vector3().fromBufferAttribute(P, k); return { p, n: new THREE.Vector3().fromBufferAttribute(N, k), d: plane.distanceToPoint(p) }; };
  for (let t = 0; t < n; t += 3) {
    const tri = [at(t), at(t + 1), at(t + 2)], edge = [];
    for (const side of [0, 1]) {
      const s = side ? -1 : 1, poly = [];
      for (let i = 0; i < 3; i++) {
        const a = tri[i], b = tri[(i + 1) % 3], ia = a.d * s >= 0, ib = b.d * s >= 0;
        if (ia) poly.push(a);
        if (ia === ib) continue;
        const k = a.d / (a.d - b.d), q = { p: a.p.clone().lerp(b.p, k), n: a.n.clone().lerp(b.n, k) };
        poly.push(q); if (!side) edge.push(q.p);
      }
      for (let i = 2; i < poly.length; i++) for (const v of [poly[0], poly[i - 1], poly[i]]) { pos[side].push(v.p.x, v.p.y, v.p.z); nor[side].push(v.n.x, v.n.y, v.n.z); }
    }
    if (edge.length === 2) rim.push(edge);
  }
  if (!rim.length) return null;
  const mid = new THREE.Vector3(); for (const [a, b] of rim) mid.add(a).add(b); mid.divideScalar(rim.length * 2);
  return { parts: pos.map((p, i) => (p.length ? build(p, nor[i]) : null)), cap: build(rim.flatMap(([a, b]) => [mid.x, mid.y, mid.z, a.x, a.y, a.z, b.x, b.y, b.z])), mid };
}

const marrow = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .42, .12), side: THREE.DoubleSide });

/** Metody Malgora: ucinanie rogów i piór dokładnie tam, gdzie przeszło cięcie. */
export const cutting = {
  /** plane: płaszczyzna cięcia w świecie, inside(p): czy punkt leży na narysowanym odcinku. Zwraca liczbę uciętych rogów. */
  sever(plane, inside) {
    this.mesh.updateMatrixWorld(true);
    let lost = 0;
    for (const name of HORNS) {
      if (this.lost.has(name)) continue;
      const parts = this.upper.children.filter((o) => o.isMesh && o.name.includes(name)), main = parts.find((o) => o.name === `upper_${name}`);
      if (!main) continue;
      const local = (o) => plane.clone().applyMatrix4(o.matrixWorld.clone().invert());
      const cut = clip(main.geometry, local(main));
      if (!cut || !inside(main.localToWorld(cut.mid.clone()))) continue;
      // na głowie zostaje ta strona, z której róg wyrasta
      const P = main.geometry.attributes.position, c = main.worldToLocal(this.center.clone()), q = new THREE.Vector3(), root = new THREE.Vector3(); let near = Infinity;
      for (let i = 0; i < P.count; i++) { const d = q.fromBufferAttribute(P, i).distanceToSquared(c); if (d < near) { near = d; root.copy(q); } }
      const keep = local(main).distanceToPoint(root) >= 0 ? 0 : 1, piece = new THREE.Group(), box = new THREE.Box3();
      for (const o of parts) {
        const pl = local(o), r = o === main ? cut : clip(o.geometry, pl);
        let off = null;
        if (r) {
          this.grown.set(o, o.geometry); o.geometry = r.parts[keep]; off = r.parts[1 - keep];
          const cap = new THREE.Mesh(r.cap, marrow()); cap.name = 'przekroj'; o.add(cap);
        } else { // pierścień na rogu: cały zostaje albo cały odpada
          o.geometry.computeBoundingSphere();
          if ((pl.distanceToPoint(o.geometry.boundingSphere.center) >= 0 ? 0 : 1) === keep) continue;
          off = o.geometry.clone(); o.visible = false; this.grown.set(o, o.geometry);
        }
        for (const [g, mat] of [[off], r && [r.cap.clone(), marrow()]].filter(Boolean)) {
          g.applyMatrix4(o.matrixWorld); g.computeBoundingBox(); box.union(g.boundingBox);
          const m = mat ? new THREE.Mesh(g, mat) : this.form.piece(g, o.material); m.castShadow = true; piece.add(m);
        }
      }
      const at = box.getCenter(new THREE.Vector3()); for (const m of piece.children) m.geometry.translate(-at.x, -at.y, -at.z);
      piece.position.copy(at);
      const v = at.clone().sub(this.center).setY(0).setLength(6); v.y = 10;
      this.tumble(piece, v, 6); this.lost.add(name); lost++;
      const w = main.localToWorld(cut.mid.clone());
      this.G.fx.burst(w, { n: 70, color: HOT, speed: 12, size: .4, life: .9, gravity: 16, up: 4 });
    }
    // pióra grzywy, przez które przeszło ostrze
    let n = 0; const p = new THREE.Vector3();
    for (const s of this.shards) if (s.m.visible && Math.abs(plane.distanceToPoint(s.m.getWorldPosition(p))) < .6 && inside(p)) { s.m.visible = false; if (n++ < 16) this.fling(s.m); }
    if (lost) play('crack');
    return lost;
  },

  /** Wszystkie rogi całe, np. na początku walki. */
  regrow() {
    for (const [o, geo] of this.grown) {
      if (o.geometry !== geo) { o.geometry.dispose(); o.geometry = geo; }
      o.visible = true;
      for (const c of [...o.children]) if (c.name === 'przekroj') { c.geometry.dispose(); c.material.dispose(); o.remove(c); }
    }
    this.grown.clear(); this.lost.clear();
  },

  /** Pióro grzywy odlatuje od ciała. */
  fling(m) {
    const d = new THREE.Mesh((m.geometry ? m : m.children[0]).geometry.clone(), toon({ color: 0x4a3a6a }));
    const p = m.getWorldPosition(new THREE.Vector3()), v = p.clone().sub(this.center).setLength(7 + Math.random() * 5); v.y += 4;
    this.G.fx.mesh(d, 1.6, (k, dt) => { v.y -= 24 * dt; p.addScaledVector(v, dt); d.position.copy(p); d.rotation.x += dt * 8; d.scale.setScalar(1 - k * .6); });
  },

  /** Ciężki kawałek leci łukiem, uderza o arenę i po chwili się zapada. */
  tumble(g, v, dur = 5) {
    const { fx } = this.G, spin = new THREE.Vector3(v.z, 0, -v.x).normalize(), Q = new THREE.Quaternion(); let down = false;
    fx.mesh(g, dur, (k, dt) => {
      if (!down) {
        v.y -= 24 * dt; g.position.addScaledVector(v, dt); g.quaternion.premultiply(Q.setFromAxisAngle(spin, dt * 3.2));
        if (g.position.y < .7 && v.y < 0) { down = true; g.position.y = .7; fx.burst(g.position, { n: 24, color: [.5, .45, .5], speed: 6, size: .4, life: .5, gravity: 10 }); fx.shake(.35); play('thud'); }
      } else if (k > .75) g.position.y = .7 - (k - .75) * 14;
    });
  },
};
