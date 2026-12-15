import * as THREE from 'three';

/**
 * Peleryna i poły płaszcza maga jako prawdziwa tkanina: siatka punktów z bezwładnością, oporem powietrza i kolizjami
 * z nogami, rękami, tułowiem i ze sobą nawzajem. Model (tysiące wierzchołków, podszewka, złote brzegi) tylko się jej trzyma.
 * Kształty w spoczynku są przepisane z modele/mag.py (coat i mantle).
 */
const TAU = Math.PI * 2, PI = Math.PI, SCALE = 1.18, STEP = 1 / 120;
const LEAP = 2.5, SPEED = 16; // po większym przeskoku ciała (m) tkanina od razu wraca na miejsce; największa prędkość punktu (m/s)
const { clamp, lerp } = THREE.MathUtils;
const BODY = [[1.500, .052, .050], [1.470, .085, .062], [1.445, .155, .074], [1.40, .182, .092], [1.30, .172, .108], [1.20, .142, .100], [1.12, .120, .088], [1.04, .132, .098], [.96, .150, .110], [.88, .155, .112]];
function size(y) {
  if (y >= BODY[0][0]) return BODY[0].slice(1);
  for (let i = 1; i < BODY.length; i++) if (y >= BODY[i][0]) { const [y0, a0, b0] = BODY[i - 1], [y1, a1, b1] = BODY[i]; let k = (y0 - y) / (y0 - y1); k = k * k * (3 - 2 * k); return [a0 + (a1 - a0) * k, b0 + (b1 - b0) * k]; }
  return BODY.at(-1).slice(1);
}
const opening = (y) => .36 + (y > 1.12 ? .16 * Math.max(0, (1.46 - y) / .34) : .16 + .75 * ((1.12 - Math.max(y, .2)) / .7) ** .85);

/** Każda tkanina: rozmiar siatki, punkt zaczepienia, kształt w spoczynku i odwzorowanie wierzchołka na (u, v). */
const KINDS = {
  tails: {
    nu: 19, nv: 9, pivot: 1.1, pins: 1, carry: [.7, .12], hold: [24, 1.7], drag: 3.6, reach: .62,
    end(u) { const s = u - .5; return .36 - .11 * (Math.sin(s * PI) * .5 + .5) + .10 * (Math.abs(s) * 2) ** 3; },
    surf(u, w) { const y = 1.126 + (this.end(u) - 1.126) * w, a = this.angle(u, y), low = Math.max(0, 1.12 - y), [rx, rz] = size(Math.max(y, 1.12)); return [Math.sin(a) * (rx + .011 + low * .23) + low ** 1.5 * .05, y, Math.cos(a) * (rz + .012 + low * .24) + low ** 1.4 * .06]; },
    angle(u, y) { const g = opening(y); return PI + g + u * (TAU - 2 * g); },
    uv(x, y, z) { const g = opening(y), u = clamp((Math.atan2(x, z) + TAU - PI - g) / (TAU - 2 * g), 0, 1); return [u, clamp((1.126 - y) / (1.126 - this.end(u)), 0, 1)]; },
  },
  cape: {
    nu: 13, nv: 9, pivot: 1.46, pins: 2, carry: [.4, .04], hold: [30, .7], drag: 4, reach: .62,
    len: (u) => .60 - .10 * Math.cos(u * 3.1) + .10 * u,
    surf(u, v) { const a = this.angle(u), y = 1.468 - v * this.len(u), [rx, rz] = size(Math.max(y, 1.40)), out = Math.max(0, -Math.sin(a)) ** 1.5; return [Math.sin(a) * (rx + .022 + .055 * v ** .7 + out * .118 * Math.min(1, .25 + v * 5)), y, Math.cos(a) * (rz + .026 + .105 * v ** .9) + .03 * v * v]; },
    angle: (u) => PI + .42 + u * 3.15,
    uv(x, y, z) { const u = clamp((Math.atan2(x, z) + TAU - PI - .42) / 3.15, 0, 1); return [u, clamp((1.468 - y) / this.len(u), 0, 1)]; },
  },
};

const A = new THREE.Vector3(), Bv = new THREE.Vector3(), M = new THREE.Matrix4(), INV = new THREE.Matrix4();
const put = (m, x, y, z, o, i) => { const e = m.elements; o[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; o[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; o[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };

class Sheet {
  constructor(kind, group, geos) {
    const K = this.k = KINDS[kind], { nu, nv } = K; Object.assign(this, { kind, group, fu: (nu - 1) * 3 + 1, fv: (nv - 1) * 3 + 1 });
    const n = this.n = nu * nv, rest = this.rest = new Float32Array(n * 3); this.x = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.goal = new Float32Array(n * 3); this.from = new Float32Array(n * 3); this.out = new Float32Array(n * 3); this.loc = new Float32Array(n * 3); this.side = new Float32Array(n * 2);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = i / (nu - 1), v = j / (nv - 1), q = (j * nu + i), s = K.surf(u, v), a = K.angle(u, s[1]); rest.set([s[0], s[1] - K.pivot, s[2]], q * 3); this.side.set([Math.sin(a), Math.cos(a)], q * 2); }
    // więzy: wzdłuż nitek, po skosie i co drugi punkt (sztywność na zginanie)
    this.links = []; const link = (i, j, a, b, k) => { if (i < 0 || a < 0 || i >= nu || a >= nu || b >= nv) return; const p = (j * nu + i) * 3, q = (b * nu + a) * 3; this.links.push([p, q, Math.hypot(rest[p] - rest[q], rest[p + 1] - rest[q + 1], rest[p + 2] - rest[q + 2]) * SCALE, k, j < K.pins ? 0 : 1, b < K.pins ? 0 : 1]); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { link(i, j, i + 1, j, .9); link(i, j, i, j + 1, 1); link(i, j, i + 1, j + 1, .35); link(i, j, i - 1, j + 1, .35); link(i, j, i + 2, j, .22); link(i, j, i, j + 2, .3); }
    // gęsta siatka, na której leżą wierzchołki: pozycje i układy odniesienia
    const { fu, fv } = this, F = fu * fv; this.fine = new Float32Array(F * 3); this.frame = new Float32Array(F * 9); this.tmp = new Float32Array(fu * nv * 3);
    const cubic = (N, f) => Array.from({ length: f }, (_, q) => { const t = q / 3, i = Math.min(N - 2, Math.floor(t)), k = t - i, w = [-.5 * k + k * k - .5 * k ** 3, 1 - 2.5 * k * k + 1.5 * k ** 3, .5 * k + 2 * k * k - 1.5 * k ** 3, -.5 * k * k + .5 * k ** 3], id = [i - 1, i, i + 1, i + 2]; if (id[0] < 0) { w[1] += 2 * w[0]; w[2] -= w[0]; w[0] = 0; id[0] = 0; } if (id[3] > N - 1) { w[2] += 2 * w[3]; w[1] -= w[3]; w[3] = 0; id[3] = N - 1; } return [id, w]; });
    this.wu = cubic(nu, fu); this.wv = cubic(nv, fv); this.refine(rest);
    this.skins = geos.map((geo) => this.bind(geo)); this.fresh = true; this.prev = new THREE.Matrix4();
  }

  /** Rozciąga rzadką siatkę na gęstą i liczy w każdym punkcie kierunki: wzdłuż, w dół i na zewnątrz. */
  refine(src) {
    const { fu, fv, wu, wv, tmp, fine, frame } = this, { nu, nv } = this.k;
    for (let j = 0; j < nv; j++) for (let i = 0; i < fu; i++) { const [id, w] = wu[i], o = (j * fu + i) * 3, r = j * nu; for (let c = 0; c < 3; c++) tmp[o + c] = src[(r + id[0]) * 3 + c] * w[0] + src[(r + id[1]) * 3 + c] * w[1] + src[(r + id[2]) * 3 + c] * w[2] + src[(r + id[3]) * 3 + c] * w[3]; }
    for (let j = 0; j < fv; j++) { const [id, w] = wv[j]; for (let i = 0; i < fu; i++) { const o = (j * fu + i) * 3; for (let c = 0; c < 3; c++) fine[o + c] = tmp[(id[0] * fu + i) * 3 + c] * w[0] + tmp[(id[1] * fu + i) * 3 + c] * w[1] + tmp[(id[2] * fu + i) * 3 + c] * w[2] + tmp[(id[3] * fu + i) * 3 + c] * w[3]; } }
    for (let j = 0; j < fv; j++) for (let i = 0; i < fu; i++) {
      const l = (j * fu + Math.max(0, i - 1)) * 3, r = (j * fu + Math.min(fu - 1, i + 1)) * 3, u = (Math.max(0, j - 1) * fu + i) * 3, d = (Math.min(fv - 1, j + 1) * fu + i) * 3;
      let tx = fine[r] - fine[l], ty = fine[r + 1] - fine[l + 1], tz = fine[r + 2] - fine[l + 2]; const bx = fine[d] - fine[u], by = fine[d + 1] - fine[u + 1], bz = fine[d + 2] - fine[u + 2];
      let q = 1 / (Math.hypot(tx, ty, tz) || 1); tx *= q; ty *= q; tz *= q; let nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx; q = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= q; ny *= q; nz *= q;
      const o = (j * fu + i) * 9; frame[o] = tx; frame[o + 1] = ty; frame[o + 2] = tz; frame[o + 3] = ny * tz - nz * ty; frame[o + 4] = nz * tx - nx * tz; frame[o + 5] = nx * ty - ny * tx; frame[o + 6] = nx; frame[o + 7] = ny; frame[o + 8] = nz;
    }
  }
  /** Punkt i układ w dowolnym miejscu gęstej siatki. */
  sample(id, w, P, Q) { const { fine, frame } = this; P.fill(0); Q.fill(0); for (let k = 0; k < 4; k++) { const a = id[k] * 3, b = id[k] * 9, q = w[k]; for (let c = 0; c < 3; c++) P[c] += fine[a + c] * q; for (let c = 0; c < 9; c++) Q[c] += frame[b + c] * q; } }
  spot(u, v) { const x = u * (this.fu - 1), y = v * (this.fv - 1), i = Math.min(this.fu - 2, Math.floor(x)), j = Math.min(this.fv - 2, Math.floor(y)), a = x - i, b = y - j, o = j * this.fu + i; return [[o, o + 1, o + this.fu, o + this.fu + 1], [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b]]; }

  bind(geo) {
    const p = geo.attributes.position, nm = geo.attributes.normal, N = p.count, id = new Uint32Array(N * 4), w = new Float32Array(N * 4), at = new Float32Array(N * 6), P = [0, 0, 0], Q = new Array(9);
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [u, v] = this.k.uv(x, y + this.k.pivot, z, geo, i), [I, W] = this.spot(u, v); this.sample(I, W, P, Q); id.set(I, i * 4); w.set(W, i * 4);
      const d = [x - P[0], y - P[1], z - P[2]], n = [nm.getX(i), nm.getY(i), nm.getZ(i)]; for (let c = 0; c < 3; c++) { at[i * 6 + c] = d[0] * Q[c * 3] + d[1] * Q[c * 3 + 1] + d[2] * Q[c * 3 + 2]; at[i * 6 + 3 + c] = n[0] * Q[c * 3] + n[1] * Q[c * 3 + 1] + n[2] * Q[c * 3 + 2]; }
    }
    p.setUsage(THREE.DynamicDrawUsage); nm.setUsage(THREE.DynamicDrawUsage); return { p, nm, N, id, w, at };
  }
  skin() {
    const { fine: f, frame: g } = this;
    for (const { p, nm, N, id, w, at } of this.skins) {
      const X = p.array, Y = nm.array;
      for (let i = 0; i < N; i++) {
        let px = 0, py = 0, pz = 0, a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, c0 = 0, c1 = 0, c2 = 0;
        for (let k = i * 4, e = k + 4; k < e; k++) { const q = w[k], a = id[k] * 3, b = id[k] * 9; px += f[a] * q; py += f[a + 1] * q; pz += f[a + 2] * q; a0 += g[b] * q; a1 += g[b + 1] * q; a2 += g[b + 2] * q; b0 += g[b + 3] * q; b1 += g[b + 4] * q; b2 += g[b + 5] * q; c0 += g[b + 6] * q; c1 += g[b + 7] * q; c2 += g[b + 8] * q; }
        const o = i * 6, r = i * 3, s = at[o], t = at[o + 1], n = at[o + 2], S = at[o + 3], T = at[o + 4], U = at[o + 5];
        X[r] = px + a0 * s + b0 * t + c0 * n; X[r + 1] = py + a1 * s + b1 * t + c1 * n; X[r + 2] = pz + a2 * s + b2 * t + c2 * n;
        Y[r] = a0 * S + b0 * T + c0 * U; Y[r + 1] = a1 * S + b1 * T + c1 * U; Y[r + 2] = a2 * S + b2 * T + c2 * U;
      }
      p.needsUpdate = nm.needsUpdate = true;
    }
  }

  /** balls: kule [x, y, z, r] w świecie, które wypychają materiał na zewnątrz; under: tkanina, na której ta leży. */
  step(dt, t, balls, under) {
    const { n, x, p, v, rest, goal, from, out, side, loc, k: K } = this, { nu, nv, pins } = K, W = this.group.matrixWorld;
    for (let i = 0; i < n; i++) { put(W, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], goal, i * 3); const e = W.elements, a = side[i * 2], b = side[i * 2 + 1]; let ox = e[0] * a + e[8] * b, oz = e[2] * a + e[10] * b, oy = e[1] * a + e[9] * b; const q = 1 / Math.hypot(ox, oy, oz); out[i * 3] = ox * q; out[i * 3 + 1] = oy * q; out[i * 3 + 2] = oz * q; }
    const moved = A.setFromMatrixPosition(W).distanceTo(Bv.setFromMatrixPosition(this.prev));
    if (this.fresh || moved > LEAP) { x.set(goal); v.fill(0); this.fresh = false; this.prev.copy(W); from.set(goal); }
    if (dt > 0) {
      // część ruchu ciała tkanina dostaje od razu, resztę musi dogonić; przy zrywie prawie wszystko
      M.copy(this.prev).invert().premultiply(W); const fast = Math.max(0, 1 - 11 * dt / (moved || 1e-6)), c = [0, 0, 0];

      for (let i = 0; i < n; i++) { const o = i * 3, j = Math.floor(i / nu) / (nv - 1), q = Math.max(fast, lerp(K.carry[0], K.carry[1], j)); put(M, x[o], x[o + 1], x[o + 2], c, 0); for (let a = 0; a < 3; a++) x[o + a] += (c[a] - x[o + a]) * q; }
      for (let i = 0; i < pins * nu * 3; i++) from[i] = x[i];
      const N = clamp(Math.ceil(dt / STEP), 1, 5), h = dt / N, air = Math.exp(-K.drag * h); INV.copy(W).invert();
      for (let s = 1; s <= N; s++) {
        p.set(x);
        for (let i = 0; i < n; i++) {
          const o = i * 3, j = Math.floor(i / nu) / (nv - 1);
          if (i < pins * nu) { const q = s / N; for (let a = 0; a < 3; a++) x[o + a] = from[o + a] + (goal[o + a] - from[o + a]) * q; continue; }
          const u = (i % nu) / (nu - 1), gust = (Math.sin(t * 1.9 + u * 5 - j * 2.2) + .5 * Math.sin(t * 3.7 + u * 9 - j * 4)) * 1.5 * j, keep = 1 - Math.exp(-lerp(K.hold[0], K.hold[1], Math.sqrt(j)) * h);
          v[o] = v[o] * air + out[o] * gust * h; v[o + 1] = v[o + 1] * air - 15 * h; v[o + 2] = v[o + 2] * air + out[o + 2] * gust * h;
          for (let a = 0; a < 3; a++) { x[o + a] += v[o + a] * h; x[o + a] += (goal[o + a] - x[o + a]) * keep; }
        }
        for (let it = 0; it < 4; it++) {
          for (const [a, b, len, stiff, wa, wb] of this.links) { const sum = wa + wb; if (!sum) continue; const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6, q = (d - len) / d * stiff / sum; if (wa) { x[a] += dx * q; x[a + 1] += dy * q; x[a + 2] += dz * q; } if (wb) { x[b] -= dx * q; x[b + 1] -= dy * q; x[b + 2] -= dz * q; } }
          if (it % 2) this.collide(balls, under);
        }
        for (let i = pins * nu; i < n; i++) { // nie odleci dalej niż na swoją długość i nie wejdzie pod ziemię
          const o = i * 3, j = Math.floor(i / nu) / (nv - 1); let dx = x[o] - goal[o], dy = x[o + 1] - goal[o + 1], dz = x[o + 2] - goal[o + 2]; const d = Math.hypot(dx, dy, dz), lim = (.06 + K.reach * j) * SCALE;
          if (d > lim) { const q = lim / d; x[o] = goal[o] + dx * q; x[o + 1] = goal[o + 1] + dy * q; x[o + 2] = goal[o + 2] + dz * q; } if (x[o + 1] < .04) x[o + 1] = .04;
          for (let a = 0; a < 3; a++) v[o + a] = clamp((x[o + a] - p[o + a]) / h, -SPEED, SPEED);
        }
      }
      this.prev.copy(W);
    }
    INV.copy(W).invert(); for (let i = 0; i < n; i++) put(INV, x[i * 3], x[i * 3 + 1], x[i * 3 + 2], loc, i * 3);
    this.refine(loc); this.skin();
  }

  collide(balls, under) {
    const { n, x, out, k: K } = this, e = this.group.matrixWorld, P = [0, 0, 0], Q = new Array(9), c = [0, 0, 0];
    for (let i = K.pins * K.nu; i < n; i++) {
      const o = i * 3, ox = out[o], oy = out[o + 1], oz = out[o + 2];
      // wychodzi z kuli wzdłuż swojego kierunku na zewnątrz, więc nigdy nie zostaje po złej stronie nogi
      for (const b of balls) { const dx = x[o] - b[0], dy = x[o + 1] - b[1], dz = x[o + 2] - b[2], dot = dx * ox + dy * oy + dz * oz, q = dot * dot - (dx * dx + dy * dy + dz * dz - b[3] * b[3]); if (q <= 0) continue; const s = Math.sqrt(q) - dot; if (s <= 0 || s > b[4]) continue; x[o] += ox * s; x[o + 1] += oy * s; x[o + 2] += oz * s; }
      put(INV, x[o], x[o + 1], x[o + 2], c, 0); const y = c[1] + K.pivot;
      if (y > .84) { const [rx, rz] = size(Math.max(y, .88)), a = rx + .024, b = rz + .026, q = Math.hypot(c[0] / a, c[2] / b); if (q < 1) { const s = 1 / Math.max(q, .05); put(e, c[0] * s, c[1], c[2] * s, x, o); } } // tułów i biodra
      if (!under) continue;
      put(under.inv, x[o], x[o + 1], x[o + 2], c, 0); const h = c[1] + under.k.pivot; if (h > 1.15) continue;
      const [u, w] = under.k.uv(c[0], h, c[2]); if (u <= 0 || u >= 1) continue; const [I, S] = under.spot(u, w); under.sample(I, S, P, Q);
      const s = Math.sign(Q[6] * Math.sin(under.k.angle(u, h)) + Q[8] * Math.cos(under.k.angle(u, h))) || 1, d = ((c[0] - P[0]) * Q[6] + (c[1] - P[1]) * Q[7] + (c[2] - P[2]) * Q[8]) * s, gap = .034;
      if (d < gap && d > -.3) { const g = (gap - d) * s; put(under.group.matrixWorld, c[0] + Q[6] * g, c[1] + Q[7] * g, c[2] + Q[8] * g, x, o); } // peleryna leży na płaszczu
    }
  }
}

export class Fabric {
  constructor(player) {
    this.P = player; const of = (key) => player[key].children.filter((o) => o.isMesh).map((o) => o.geometry);
    this.tails = new Sheet('tails', player.tails, of('tails')); this.cape = new Sheet('cape', player.cape, of('cape')); this.tails.inv = new THREE.Matrix4();
    this.legs = []; this.arms = [];
  }
  reset() { this.tails.fresh = this.cape.fresh = true; }
  /** Rząd kul między dwoma punktami w układach dwóch części ciała. */
  row(list, a, pa, b, pb, n, r0, r1, far) { A.set(...pa).applyMatrix4(a.matrixWorld); Bv.set(...pb).applyMatrix4(b.matrixWorld); for (let i = 0; i < n; i++) { const k = i / (n - 1 || 1); list.push([lerp(A.x, Bv.x, k), lerp(A.y, Bv.y, k), lerp(A.z, Bv.z, k), lerp(r0, r1, k) * SCALE, far * SCALE]); } }
  update(dt, t) {
    const { P, legs, arms } = this; legs.length = arms.length = 0;
    for (const k of ['L', 'R']) { const b = P['boot' + k], s = P['shin' + k]; this.row(legs, b, [0, -.04, 0], s, [0, 0, 0], 5, .098, .096, .42); this.row(legs, s, [0, -.06, 0], s, [0, -.42, .04], 5, .094, .074, .42); }
    this.row(arms, P.armL, [0, 0, 0], P.foreL, [0, 0, 0], 4, .092, .08, .34); this.row(arms, P.foreL, [.005, -.06, -.02], P.foreL, [.023, -.38, -.13], 5, .078, .062, .34); this.row(arms, P.armR, [.02, -.12, 0], P.foreR, [0, 0, 0], 3, .07, .07, .2);
    this.tails.step(dt, t, legs, null); this.tails.inv.copy(P.tails.matrixWorld).invert(); this.cape.step(dt, t, arms, this.tails);
  }
}
