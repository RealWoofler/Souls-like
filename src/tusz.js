import * as THREE from 'three';

/**
 * Rysunek tuszem w świecie gry: wstęgi, pioruny, płomienie, gwiazdy błysku i postrzępione kręgi w trzech warstwach (obrys, jasny brzeg, czarny środek), tak jak promienie Zaćmienia.
 * Wszystko z jednego efektu to jedna siatka układana od nowa co klatkę (clear, rysowanie, done), więc kosztuje jedno rysowanie bez względu na liczbę kresek.
 */
export const INK = [.012, 0, .025];
export const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const MAX = 5200, a = new THREE.Vector3(), d = new THREE.Vector3(), to = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
const WIDE = [1, .68, .36], TAU = Math.PI * 2;

export class Ink {
  constructor(G) {
    this.G = G; this.n = this.i = 0; const g = new THREE.BufferGeometry(), attr = () => new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos = attr()); g.setAttribute('color', this.col = attr()); g.setIndex(this.idx = new THREE.BufferAttribute(new Uint16Array(MAX * 3), 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; g.setDrawRange(0, 0);
  }
  clear() { this.n = this.i = 0; }
  done() { const g = this.mesh.geometry; g.setDrawRange(0, this.i); this.pos.needsUpdate = this.col.needsUpdate = this.idx.needsUpdate = true; this.mesh.visible = this.i > 0; }
  put(v, c) { this.pos.setXYZ(this.n, v.x, v.y, v.z); this.col.setXYZ(this.n, c[0], c[1], c[2]); return this.n++; }
  tri(x, y, z) { this.idx.array[this.i++] = x; this.idx.array[this.i++] = y; this.idx.array[this.i++] = z; }

  /** Wstęga przez punkty pts zwrócona do kamery; w(t) to połowa szerokości wzdłuż drogi, near: o ile bliżej kamery niż punkty. */
  line(pts, w, cols, near = .2) {
    const cam = this.G.camera.position, N = pts.length; if (this.n + N * 6 > MAX) return;
    cols.forEach((c, L) => {
      for (let i = 0; i < N; i++) {
        const p = pts[i]; d.copy(pts[Math.min(N - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); to.copy(cam).sub(p); side.copy(d).cross(to).normalize().multiplyScalar(Math.max(.003, w(i / (N - 1)) * WIDE[L] + (L ? 0 : .05)));
        q.copy(p).addScaledVector(to.normalize(), near + L * .12); this.put(a.copy(q).add(side), c); const k = this.put(a.copy(q).sub(side), c); if (i) { this.tri(k - 3, k - 2, k - 1); this.tri(k - 2, k, k - 1); }
      }
    });
  }
  /** Piorun z ostrych odcinków i z odnogami; R to los (ten sam los rysuje ten sam piorun). */
  bolt(A, B, w, R, cols, forks = 2, near = .2) {
    const L = A.distanceTo(B), n = Math.max(4, Math.min(18, Math.round(L / 1.5))), pts = [];
    for (let i = 0; i <= n; i++) { const j = i && i < n ? L * .055 + .25 : 0; pts.push(new THREE.Vector3((R() - .5) * 2 * j, (R() - .5) * 2 * j, (R() - .5) * j).add(a.copy(A).lerp(B, i / n))); }
    this.line(pts, (t) => w * (.55 + .45 * Math.abs(Math.sin(t * n * 1.9))) * (1 - t * .25), cols, near);
    for (let f = 0; f < forks; f++) { const s = pts[1 + Math.floor(R() * (n - 2))], v = new THREE.Vector3(R() - .5, R() - .6, (R() - .5) * .4).normalize(); this.line([s, s.clone().addScaledVector(v, 1 + R()).add(a.set(.3, 0, 0)), s.clone().addScaledVector(v, 2.3 + R() * 1.5)], (t) => w * .55 * (1 - t), cols, near); }
  }
  /** Gwiazda błysku w płaszczyźnie kamery. */
  star(p, r, cols, arms = 8, R = rand(3), near = .5) {
    if (this.n + arms * 6 + 3 > MAX || r < .02) return; const { quaternion: Q, position: cam } = this.G.camera, turn = R() * TAU, len = Array.from({ length: arms * 2 }, (_, i) => i % 2 ? .28 : .65 + R() * .5);
    X.set(1, 0, 0).applyQuaternion(Q); Y.set(0, 1, 0).applyQuaternion(Q); to.copy(cam).sub(p).normalize();
    cols.forEach((c, L) => {
      q.copy(p).addScaledVector(to, near + L * .15); const o = this.put(q, c), s = r * [1, .78, .5][L];
      len.forEach((l, i) => { const f = turn + i / len.length * TAU; this.put(a.copy(q).addScaledVector(X, Math.cos(f) * l * s).addScaledVector(Y, Math.sin(f) * l * s), c); this.tri(o, o + 1 + i, o + 1 + (i + 1) % len.length); });
    });
  }
  /** Język ognia: wygięty, z ostrym końcem; faza ph kołysze nim w czasie. */
  flame(p, h, w, ph, cols, near = .3) {
    const pts = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push(new THREE.Vector3(p.x + Math.sin(t * 4 - ph) * h * .11 * t + Math.sin(ph * .37) * h * .16 * t * t, p.y + t * h, p.z)); }
    this.line(pts, (t) => w * Math.sin(Math.PI * Math.min(1, .22 + t * .78)) ** .8 * (1 - t * .55), cols, near);
  }
  /** Postrzępiony krąg na posadzce. Leży niżej niż znaczniki ataków, więc ich nie zasłania. */
  pool(p, r, cols, teeth = 30, R = rand(5), y = 0) {
    if (this.n + teeth * 6 + 3 > MAX || r < .05) return; const e = Array.from({ length: teeth * 2 }, (_, i) => i % 2 ? .84 : .92 + R() * .22);
    cols.forEach((c, L) => { const h = y + .02 + L * .014, s = r * [1, .93, .86][L], o = this.put(q.set(p.x, h, p.z), c); e.forEach((l, i) => { const f = i / e.length * TAU; this.put(a.set(p.x + Math.cos(f) * l * s, h, p.z + Math.sin(f) * l * s), c); this.tri(o, o + 1 + i, o + 1 + (i + 1) % e.length); }); });
  }
}
