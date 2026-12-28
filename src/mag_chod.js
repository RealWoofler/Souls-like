import * as THREE from 'three';

/**
 * Ruch postaci maga na nowym szkielecie: stanie, bieg, zwroty, skok, zryw, nurek i trafienie (pozy: modele/mag_chod.py).
 * Zasady gry są w player.js i tu się nie zmieniają: ten plik tylko patrzy na prędkość, fazę skoku albo chwilę zrywu i układa do nich pozę.
 * Każda klatka: tryb (stoi, bieg, zwrot, skok, zryw, nurek) → poza z pliku obrócona tam, dokąd mag biegnie i gdzie patrzy → dodatki z bezwładności (wychylenie, przysiad).
 * Stopy: w biegu podparcie zostaje w jednym miejscu posadzki, a po zatrzymaniu i przy obrocie mag dostawia je krokami. Składa to w całość mag_ruch.js.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QN = () => new THREE.Quaternion(), PI = Math.PI, SIDES = ['L', 'R'];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const SCALE = 1.18, TOP = 9.5, JUMP = 11.5, CYCLE = 3.33 * SCALE, STANCE = .22, GO = .2; // najszybszy bieg i wybicie (player.js), droga pełnego kroku w metrach, jaka jego część to podparcie, czas zrywu
const STAFF = 1.04, BLADE = 1.5, SPOT = V(.172, .034, -.292); // od dłoni do grotu kostura i do czubka ostrza; miejsce grotu na posadzce, gdy mag stoi
const FADE = { stoi: [.26, .12], bieg: [.17, .10], zwrot: [.12, .06], skok: [.13, .11], zryw: [.05, .05], nurek: [.10, .10], stary: [.09, .10] }; // w tyle sekund ciało wchodzi w tryb: góra, nogi

const files = {};
/** Wczytuje pozy zapisane przez mag_chod.py (save). */
export const loadPoses = (url = 'modele/mag_chod.bin') => files[url] ??= fetch(url).then((r) => { if (!r.ok) throw new Error(url + ': ' + r.status); return r.arrayBuffer(); }).then((b) => {
  const n = new Uint32Array(b, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), raw = new Int16Array(b, 4 + n), Q = head.rot.length * 4, size = Q + 12, clips = {};
  for (const [k, c] of Object.entries(head.clips)) clips[k] = { n: c.n, len: c.len, data: Float32Array.from(raw.subarray(c.at, c.at + c.n * size), (v, i) => v / (i % size < Q ? 32767 : 8192)) };
  return { rot: head.rot, clips, Q, size };
}).catch((e) => { files[url] = null; throw e; });

const A = V(), B = V(), C = V(), QA = QN(), QB = QN(), QY = QN(), yaw = (a, q = QY) => q.setFromAxisAngle(Y, a);

export class Chod {
  constructor(ruch, file) {
    this.R = ruch; this.P = ruch.P; this.f = file; this.tmp = Array.from({ length: 6 }, () => new Float32Array(file.size)); this.low = new Set(['miednica', ...SIDES.flatMap((k) => ['udo', 'golen', 'stopa', 'nosek'].map((b) => b + k))]); this.reset();
  }
  reset() {
    this.mode = 'stoi'; this.t = 0; this.time = 0; this.ph = 0; this.size = 1; this.lead = 'L'; this.u = .5; this.leap = 0; this.fight = 0; this.plant = 0; this.hop = 0; this.dive = 0; this.after = 0; this.hit = 9; this.weapon = null; this.up = this.down = null; this.v = V(); this.land = 0;
    const f = this.P.face || 0; this.move = { x: f, v: 0 }; this.chest = { x: f, v: 0 }; this.hip = { x: f, v: 0 }; this.lean = { x: 0, z: 0, vx: 0, vz: 0 }; this.arms = { x: 0, v: 0 }; this.old = f;
  }

  // ---------- pozy
  /** Poza z klipu w chwili x. */
  pose(name, x, out, file = this.f) {
    const { Q, size, clips } = file, c = clips[name], q = clamp(x / c.len, 0, 1) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(q)), k = q - i, d = c.data; if (c.n < 2 || i < 0) { out.set(d.subarray(0, size)); return out; }
    return this.mix(d.subarray(i * size, (i + 1) * size), d.subarray((i + 1) * size, (i + 2) * size), k, out, Q, size);
  }
  mix(a, b, w, out = a, Q = this.f.Q, size = this.f.size) {
    for (let i = 0; i < Q; i += 4) { const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -w : w, u = 1 - w, x = a[i] * u + b[i] * s, y = a[i + 1] * u + b[i + 1] * s, z = a[i + 2] * u + b[i + 2] * s, r = a[i + 3] * u + b[i + 3] * s, n = 1 / Math.hypot(x, y, z, r); out[i] = x * n; out[i + 1] = y * n; out[i + 2] = z * n; out[i + 3] = r * n; }
    for (let i = Q; i < size; i++) out[i] = a[i] * (1 - w) + b[i] * w; return out;
  }
  /** Lustrzane nogi i biodra: prowadzi druga stopa. */
  mirror(a) {
    const { rot, Q } = this.f, get = (k) => { const i = rot.indexOf(k) * 4; return [a[i], -a[i + 1], -a[i + 2], a[i + 3]]; }, set = (k, q) => a.set(q, rot.indexOf(k) * 4); set('miednica', get('miednica'));
    for (const b of ['udo', 'golen', 'stopa', 'nosek']) { const l = get(b + 'L'), r = get(b + 'R'); set(b + 'L', r); set(b + 'R', l); }
    a[Q] *= -1; const l = [-a[Q + 3], a[Q + 4], a[Q + 5]], r = [-a[Q + 6], a[Q + 7], a[Q + 8]]; a.set(r, Q + 3); a.set(l, Q + 6); const on = a[Q + 9]; a[Q + 9] = a[Q + 10]; a[Q + 10] = on; return a;
  }
  /**
   * Wpisuje pozę do wyniku, obróconą względem maga. leg i up: poza nóg i poza góry; base: dokąd patrzy opis ruchu, hip i chest: o ile inaczej stoją biodra i klatka, path: którędy idą stopy (wszystko w układzie świata).
   * way: 1, gdy przechył klatki ma iść za kierunkiem ruchu, a nie za jej własnym obrotem.
   */
  write(o, leg, up, base, hip, chest, path = base, ub = base) {
    const { rot, Q } = this.f, face = this.P.face, b = base - face, dh = wrap(hip - base), dc = wrap(chest - ub);
    rot.forEach((k, i) => { const L = this.low.has(k), s = L ? leg : up; o[k].fromArray(s, i * 4); });
    const turn = (k, d) => o[k].premultiply(QY).multiply(QA.setFromAxisAngle(Y, d)); yaw(ub - face); turn('piers', dc); yaw(b); turn('miednica', dh); o.bron.premultiply(QA.setFromAxisAngle(Y, ub - face + dc)); for (const s of SIDES) { turn('udo' + s, dh * .6); turn('stopa' + s, dc * .35); }
    o.kreg1.copy(o.miednica).slerp(o.piers, .30); o.kreg2.copy(o.miednica).slerp(o.piers, .66); o.pel.fromArray(leg, Q).applyAxisAngle(Y, b); SIDES.forEach((s, i) => { o.ball[s].fromArray(leg, Q + 3 + i * 3).applyAxisAngle(Y, path - face); o.on[s] = leg[Q + 9 + i]; });
    for (const k of ['piersT', 'bronT', 'wolna', 'bronC']) o[k].set(0, 0, 0); o.chw.set(up[Q + 11], 0, 0);
  }

  // ---------- sprężyny
  /** Obrót dogania cel krótszą drogą. */
  turn(s, to, speed, damp, dt) { const n = Math.ceil(dt * speed / .2) || 1, h = dt / n; for (let i = 0; i < n; i++) { s.v += (speed * speed * wrap(to - s.x) - 2 * damp * speed * s.v) * h; s.x = wrap(s.x + s.v * h); } }
  /** Wychylenie w stronę przyspieszenia: ruszając mag kładzie się w przód, hamując zostaje za nogami, w zakręcie składa się do środka. */
  sway(dt) {
    const { lean: l, v, P } = this, now = P.vel; if (!dt) return; let ax = (now.x - v.x) / dt, az = (now.z - v.z) / dt; if (this.mode === 'zryw' || this.mode === 'nurek' || this.after > 0 && this.t < .02) ax = az = 0; v.copy(now);
    const a = Math.hypot(ax, az), k = a > 1 ? Math.min(1, a / 125) * (this.mode === 'skok' ? .35 : 1) * (P.hurtT > 0 ? .6 : ax * v.x + az * v.z < 0 ? 1.6 : 1.15) / a : 0, w = 15, n = Math.ceil(dt * 60) || 1, h = dt / n;
    for (let i = 0; i < n; i++) { l.vx += (w * w * (ax * k - l.x) - 2 * .62 * w * l.vx) * h; l.vz += (w * w * (az * k - l.z) - 2 * .62 * w * l.vz) * h; l.x += l.vx * h; l.z += l.vz * h; }
  }

  // ---------- tryb
  choose() {
    const P = this.P, speed = Math.hypot(P.vel.x, P.vel.z); if (P.dive) return 'nurek'; if (P.dashT > 0 || P.warpT < GO) return 'zryw'; if (!P.grounded) return 'skok';
    if (P.wish && P.skid > .42 && (this.mode === 'bieg' || this.mode === 'zwrot')) return 'zwrot'; return P.wish && speed > 1 ? 'bieg' : 'stoi';
  }
  /** Stary ruch gra jeszcze techniki ostrza, super atak i zakończenia (a przy starych zaklęciach także strzały, zaklęcia, odbicie i chwyt); tu wiadomo, która część ciała jest jego. */
  owns() {
    const P = this.P, G = P.G, neu = !!this.R.czar?.on && !G.finale?.on, ult = !!P.act || (!!G.ult?.active || !!P.held || !!P.pose) && !neu, mp = neu && !P.mPose ? null : P.lastMp, up = ult || !!mp || !neu && (!!P.gest || P.castT > 0 || P.thrust > 0 || !!G.spells?.charging), ground = this.mode === 'stoi';
    return { up, down: ult || ground && !!mp && (mp.w ?? 1) > .3 };
  }

  /** Układa cel tej klatki w o. Zwraca, w jakim czasie ciało ma przejść do nowego trybu, albo null. */
  update(dt, o) {
    const P = this.P, G = P.G, vel = P.vel, speed = Math.hypot(vel.x, vel.z), was = this.mode, mode = this.mode = this.choose(), T = this.tmp, W = P.blade > .5 ? 'O' : 'K', look = P.mFace ?? G.yaw; this.time += dt; this.t += dt; let fade = null;
    const own = this.owns(), src = (old) => (old ? 'stary' : mode === 'zwrot' ? 'bieg' : mode), up = src(own.up), down = own.down ? 'stary' : mode; // zwrot: góra dalej biegnie, zapierają się tylko nogi
    if (mode !== was) this.enter(mode, was, speed);
    if (up !== this.up || down !== this.down || W !== this.weapon) { fade = [up !== this.up ? this.up === 'stary' ? .20 : FADE[up][0] : W !== this.weapon ? .22 : 0, down !== this.down ? down === 'stoi' && this.down !== 'stary' ? .17 : this.down === 'stary' ? .14 : FADE[down][1] : 0]; if (up === 'bieg' && this.up === 'zryw') fade[0] = .10; if (up === 'stoi' && this.up === 'zryw') fade[0] = .08; this.up = up; this.down = down; this.weapon = W; }
    if ((mode === 'bieg' || mode === 'zwrot') && (was === 'bieg' || was === 'zwrot') && P.back !== this.rear) fade = [Math.max(fade?.[0] ?? 0, .17), Math.max(fade?.[1] ?? 0, .13)]; this.rear = P.back;
    if (mode === 'bieg' && was === 'zwrot') fade = [Math.max(fade?.[0] ?? 0, .15), fade?.[1] ?? 0];
    this.sway(dt); const fight = P.engaged > 0; this.fight += ((fight ? 1 : 0) - this.fight) * (1 - Math.exp(-9 * dt)); this.after = P.warpT < 1 ? 1 - smoothstep(P.warpT, P.wish ? .24 : .29, P.wish ? .45 : .56) : 0; this.hit = P.hurtT > 0 ? 1 - P.hurtT / .4 : 9;
    const heading = speed > .8 ? Math.atan2(-vel.x, -vel.z) : this.move.x; let leg, top, base, path, wide = 0;

    if (mode === 'bieg' || mode === 'zwrot') {
      const back = P.back, m = heading + (back ? PI : 0), see = fight ? look : heading, step = Math.max(.42, Math.min(1.05, .42 + .58 * speed / TOP)), dir = back ? -1 : 1; this.size = step; this.ph += speed * dt / (CYCLE * step); this.ph -= Math.floor(this.ph);
      this.turn(this.move, m, 26, .95, dt); const off = wrap(see - this.move.x); this.turn(this.chest, this.move.x + clamp(off, -1.5, 1.5) * .92, 19, .9, dt); this.turn(this.hip, this.move.x + clamp(off * .5, -.62, .62), 20, .9, dt);
      top = this.pose((back ? 'tyl' : 'bieg') + W, this.ph, T[0]); if (W === 'K' && !back && this.fight > .01) this.mix(top, this.pose('biegWK', this.ph, T[1]), this.fight); leg = top; base = this.move.x; path = m;
      if (mode === 'zwrot') { leg = this.pose('zwrot' + W, 0, T[2]); if (this.lead === 'R') this.mirror(leg); base = path = this.old; leg[this.f.Q + 9] = leg[this.f.Q + 10] = 0; if (this.t > .04) leg[this.f.Q + (this.lead === 'L' ? 9 : 10)] = 1; }
      else { leg = T[3]; leg.set(top); const Q = this.f.Q; for (const i of [Q, Q + 2, Q + 5, Q + 8]) leg[i] *= step; for (const i of [Q + 4, Q + 7]) leg[i] *= lerp(.45, 1, step); this.dust(dir); }
      if (this.after > 0) { const d = this.dash(W, 1 - this.after, T[4]); this.mix(top, d, this.after * .85); leg[this.f.Q + 1] -= .10 * this.after; }
    } else if (mode === 'zryw') {
      if (!this.side) this.aim(); this.chest.x = this.hip.x = this.side.base; this.chest.v = this.hip.v = 0; this.move.x = this.side.base; leg = top = this.dash(W, 0, T[0]); base = path = this.side.base;
    } else if (mode === 'nurek') {
      const D = P.dive, to = D.crossed ? D.flip > .5 && vel.y > 0 ? 2 : clamp(2.6 - vel.y / 12, 2, 3) : D.go || !D.wind ? 1 : 0; this.dive += clamp(to - this.dive, -30 * dt, (to === 1 ? 11 : 6) * dt); leg = top = this.pose('nurek' + W, this.dive, T[0]); base = path = this.chest.x = this.hip.x = this.move.x = P.face;
    } else if (mode === 'skok') {
      const to = vel.y > 0 ? .5 * (1 - Math.min(1, vel.y / JUMP)) : .5 + .5 * Math.min(1, -vel.y / JUMP); this.u += clamp(to - this.u, -9 * dt, 9 * dt); this.leap += (smoothstep(speed, 2.5, 7) - this.leap) * (1 - Math.exp(-7 * dt));
      const see = fight || speed < 1.5 ? look : heading; this.turn(this.move, speed > 1.5 ? heading : see, 14, .95, dt); this.turn(this.chest, see, 13, .9, dt); this.turn(this.hip, see + clamp(wrap(this.move.x - see), -.9, .9) * .5, 13, .9, dt);
      top = this.pose('skok' + W, this.u, T[0]); leg = T[2]; leg.set(top); const s = this.pose('sus' + W, this.u, T[1]); this.mix(top, s, this.leap); if (this.lead === 'R') this.mirror(s); this.mix(leg, s, this.leap); base = this.chest.x; path = lerp(0, 1, this.leap) * wrap(this.move.x - base) + base;
      if (this.after > 0) this.mix(top, this.dash(W, 1 - this.after, T[4]), this.after * .8);
    } else {
      this.turn(this.chest, look, 11, .95, dt); this.turn(this.hip, look, 9, .95, dt); this.move.x = this.hip.x; this.move.v = 0; base = path = this.hip.x;
      top = this.pose('stoi' + W, this.time % 6, T[0]); if (this.after > 0) this.mix(top, this.dash(W, 1 - this.after, T[4]), smoothstep(this.after, 0, .85)); leg = top;
    }
    // klatka nigdy nie odkręca się od bioder dalej, niż pozwala kręgosłup
    { const d = wrap(this.chest.x - this.hip.x), m = mode === 'stoi' ? .7 : .95; if (Math.abs(d) > m) this.chest.x = wrap(this.hip.x + Math.sign(d) * m); }
    if (this.hit < 1 && mode !== 'zryw' && mode !== 'nurek') { // trafienie: ciało odlatuje tam, dokąd pcha cios
      const h = this.pose('traf' + W, this.hit, T[5]), w = (mode === 'stoi' ? 1 : .75) * (1 - smoothstep(this.hit, .6, 1)) * smoothstep(this.hit, -.05, .15); if (leg !== top || mode === 'stoi') { if (leg === top) leg = top; this.mix(top, h, w); } else { leg = T[3]; leg.set(top); this.mix(top, h, w); } wide = w;
    }
    this.write(o, leg, top, base, this.hip.x, this.chest.x, path, mode === 'zwrot' ? this.move.x : base); if (wide && this.push != null) { const d = wrap(this.push + PI - this.chest.x); if (Math.abs(d) > .3) { QA.setFromAxisAngle(Y, d * wide); QB.copy(QA).invert(); o.piers.premultiply(QA).multiply(QB); } }
    this.extras(dt, o, mode); this.tidy(dt, mode, own.up || !!this.R.czar?.cur); this.rig = own.up; return fade;
  }

  /** Wejście w tryb: od której fazy kroku zacząć, która noga prowadzi. */
  enter(mode, was, speed) {
    const P = this.P; this.t = 0; if (mode === 'zwrot') { this.old = was === 'bieg' ? this.move.x + (P.back ? PI : 0) : this.move.x; const q = (this.ph + 0) % 1; this.lead = q > .45 && q < .95 ? 'L' : 'R'; }
    if (mode === 'zryw') this.aim(); else if (mode !== 'zryw' && was === 'zryw' && !P.wish) this.move.v = 0;
    if (mode === 'skok') { this.u = P.vel.y > 0 ? .5 * (1 - Math.min(1, P.vel.y / JUMP)) : was === 'nurek' ? .8 : .5; this.leap = was === 'bieg' ? smoothstep(speed, 2.5, 7) : 0; const q = this.ph; this.lead = was === 'zryw' ? 'L' : q > .45 && q < .97 ? 'L' : 'R'; }
    if (mode === 'nurek') this.dive = P.dive.wind ? 0 : .6;
    if (mode === 'bieg') this.pick();
  }
  /** Pierwszy krok: w podparciu zostaje ta stopa, która już stoi najdalej z przodu, a druga od razu idzie. */
  pick() {
    const P = this.P, a = Math.atan2(-P.vel.x, -P.vel.z) - P.face, L = {}; for (const s of SIDES) L[s] = A.copy(this.R.foot[s].loc).applyAxisAngle(Y, -a).z * (P.back ? -1 : 1);
    const s = L.L < L.R ? 'L' : 'R', z = clamp(L[s], -.33, .16), p = (z + .35) / 3.33; this.ph = s === 'L' ? p : (p + .5) % 1; this.touch = { L: s === 'L', R: s === 'R' };
  }
  /** Kierunek zrywu względem tego, gdzie mag patrzy: w walce zostaje twarzą do bossa, poza nią zawsze leci przodem. */
  aim() {
    const P = this.P, d = P.dashDir, h = Math.atan2(-d.x, -d.z), look = P.G.yaw, near = P.engaged > 0, r = near ? wrap(h - look) : 0, c = Math.cos(r), s = Math.sin(r); this.side = { base: near ? look : h, w: { P: Math.max(0, c) ** 2, T: Math.max(0, -c) ** 2, L: Math.max(0, s) ** 2, R: Math.max(0, -s) ** 2 } };
  }
  dash(W, u, out) { let sum = 0; const w = this.side?.w ?? { P: 1 }, t = this.tmp[1]; for (const k of ['P', 'T', 'L', 'R']) { const q = w[k] ?? 0; if (q < .01) continue; sum += q; if (sum === q) this.pose('zryw' + k + W, u, out); else this.mix(out, this.pose('zryw' + k + W, u, t), q / sum); } return out; }
  /** Kurz przy każdym postawieniu stopy. */
  dust() { const P = this.P, on = { L: this.ph < STANCE, R: (this.ph + .5) % 1 < STANCE }; for (const s of SIDES) if (on[s] && !this.touch?.[s] && this.size > .8) P.G.fx.burst(A.copy(this.R.foot[s].at).setY(0), { n: 4, color: [.3, .36, .5], speed: 1.6, up: 1.2, size: .35, life: .35, spread: .3 }); this.touch = on; }

  /** Bezwładność i przysiad dochodzą do każdej pozy. */
  extras(dt, o, mode) {
    const P = this.P, l = this.lean, air = mode === 'skok' || mode === 'zryw' || mode === 'nurek', cr = air ? 0 : P.crouch * (mode === 'stoi' ? 1 : .7), n = Math.hypot(l.x, l.z);
    if (cr) { o.pel.y -= .29 * cr; yaw(this.chest.x - P.face); A.copy(X).applyQuaternion(QY); o.piers.premultiply(QA.setFromAxisAngle(A, -.42 * cr)); o.miednica.premultiply(QA.setFromAxisAngle(A, -.10 * cr)); }
    if (n > 1e-4 && mode !== 'zryw' && mode !== 'nurek') { A.set(l.z / n, 0, -l.x / n).applyAxisAngle(Y, -P.face); const a = Math.min(.62, n); o.piers.premultiply(QA.setFromAxisAngle(A, a)); o.miednica.premultiply(QA.setFromAxisAngle(A, a * .42)); if (!air) { o.pel.y -= .11 * Math.min(.5, n); o.pel.add(B.set(l.x, 0, l.z).applyAxisAngle(Y, -P.face).multiplyScalar(.16 * a / n)); } }
    o.kreg1.copy(o.miednica).slerp(o.piers, .30); o.kreg2.copy(o.miednica).slerp(o.piers, .66);
    // ręce zostają w tyle za pionowym ruchem ciała: przy lądowaniu idą na boki, przy wybiciu przylegają
    if (dt) { const s = this.arms, to = clamp((P.squash > .3 ? 1 : 0) * P.squash, 0, 1) * .55, h = dt / 2; for (let i = 0; i < 2; i++) { s.v += (400 * (to - s.x) - 2 * .55 * 20 * s.v) * h; s.x += s.v * h; } }
    if (Math.abs(this.arms.x) > .003 && !air) { o.ramL.premultiply(QA.setFromAxisAngle(Z, -this.arms.x)); if (this.plant < .1) o.ramR.premultiply(QA.setFromAxisAngle(Z, this.arms.x * .6)); }
  }
  /** Kostur w staniu opiera się o posadzkę; przy obrocie grot unosi się i idzie za magiem. */
  tidy(dt, mode, old) {
    const on = mode === 'stoi' && this.weapon === 'K' && !old && this.after < .05 && this.hit > .9 && this.t > .12; this.plant = clamp(this.plant + (on ? 4 : -9) * dt, 0, 1); const spin = Math.abs(this.chest.v); this.hop += (Math.min(1, spin / 2.5) - this.hop) * (1 - Math.exp(-14 * dt));
  }
  /** Dokąd ma sięgać prawa dłoń, żeby grot stał w miejscu (w układzie maga). */
  grip(U) { return A.copy(SPOT).applyAxisAngle(Y, this.chest.x - this.P.face).addScaledVector(U, STAFF).add(B.set(0, this.hop * .035, 0)); }

  // ---------- stopy
  /** Wyznacza dla obu stóp miejsce poduszki i ułożenie; F: pamięć stopy w mag_ruch.js. */
  feet(dt, goal, W, I, steps = false) { // steps: stopy grają kroki z klipu zaklęcia
    const R = this.R, P = this.P, mode = this.mode, out = {}; if (mode === 'stoi' && !steps) return this.stand(dt, goal, W, I);
    for (const s of SIDES) {
      // hop: zaklęcie zaczyna się w innej postawie, więc stopa robi do niej krótki krok
      const F = R.foot[s], to = V().copy(goal.ball[s]), run = mode === 'bieg' || mode === 'zwrot' || steps && mode === 'stoi', hop = steps && F.re && F.n > 1 && goal.on[s] > .5 && A.subVectors(F.loc, to).setY(0).length() > .10; if (hop) { F.lock = null; F.hop = F.re; } else if (!steps || F.re) F.hop = 0; const on = run && goal.on[s] > .5 && !(F.hop > 0); let start = F.re; F.re = 0; F.step = null; const turn = QN().copy(R.now['stopa' + s]);
      if (F.lock && !on) { F.lock = null; start ||= .11; }
      if (start && F.n > 1) { A.subVectors(F.loc, to); const x = A.length(); F.f = null; if (x > 1e-4) { A.divideScalar(x); const v = B.subVectors(F.loc, F.was).divideScalar(Math.max(R.wasDt || dt, 1e-3)).dot(A); F.dir = A.clone(); F.f = R.fade(x, clamp(v, -14 * x, Math.min(3, 6 * x)), start); F.T = start; F.t = 0; } }
      if (F.f) { F.t += dt; const x = F.f(F.t); if (F.t >= F.T || x <= 0) F.f = null; else to.addScaledVector(F.dir, x); if (F.hop > 0) { F.hop -= dt; to.y += .05 * Math.sin(Math.PI * clamp(F.t / F.T, 0, 1)); } }
      if (on) {
        const at = C.copy(to).applyMatrix4(W); if (!F.lock) { F.lock = V().copy(at); F.turn = null; } const clip = A.copy(goal.ball[s]).applyMatrix4(W), dx = F.lock.x - clip.x, dz = F.lock.z - clip.z, far = Math.hypot(dx, dz), max = .42 * SCALE; if (far > max) { F.lock.x = clip.x + dx * max / far; F.lock.z = clip.z + dz * max / far; }
        F.f = null; to.copy(F.lock).setY(clip.y).applyMatrix4(I); const y = P.face; if (F.turn == null) F.turn = y; else F.tw = clamp(wrap(F.turn - y), -.8, .8); // stojąca stopa nie obraca się razem z ciałem
      } else F.tw = (F.tw || 0) * Math.exp(-22 * dt);
      if (F.tw) turn.premultiply(QA.setFromAxisAngle(Y, F.tw));
      out[s] = { to, turn };
    }
    return out;
  }
  /** Stanie: każda stopa stoi, dopóki jej miejsce nie odjedzie; wtedy robi krok, zawsze jedna naraz. */
  stand(dt, goal, W, I) {
    const R = this.R, P = this.P, vel = P.vel, sp = Math.hypot(vel.x, vel.z), out = {}, slide = P.hurtT > .2 ? .16 : .071, L = {}; const go = Math.min(sp * slide, .75) / (sp || 1);
    for (const s of SIDES) {
      const F = R.foot[s], D = L[s] = { at: V().copy(goal.ball[s]).applyMatrix4(W) }; D.at.x += vel.x * go; D.at.z += vel.z * go; D.at.y = P.mesh.position.y + goal.ball[s].y * SCALE; D.q = QN().copy(P.mesh.quaternion).multiply(goal['stopa' + s]); F.re = 0; F.f = null; F.turn = null; F.tw = 0;
      if (!F.n) { F.lock = V().copy(D.at); F.q = D.q.clone(); } else if (!F.lock && !F.step) { F.q = QN(); if (F.show) F.q.copy(F.show); else F.q.copy(P.mesh.quaternion).multiply(R.last['stopa' + s]); const y = F.at.y - P.mesh.position.y; if (y < .06 && (this.t < .03 || R.lowT < .03)) F.lock = V().copy(F.at); else this.begin(F, D, sp); }
      else if (F.lock && !F.q) { F.q = QN(); if (F.show) F.q.copy(F.show); else F.q.copy(P.mesh.quaternion).multiply(R.last['stopa' + s]); }
      D.far = F.lock ? Math.hypot(F.lock.x - D.at.x, F.lock.z - D.at.z) : 0; D.off = F.lock ? F.q.angleTo(D.q) : 0; if (D.far > 4) { F.lock.copy(D.at); F.q.copy(D.q); D.far = D.off = 0; } else if (D.far > .85) { F.lock.lerp(D.at, 1 - .85 / D.far); D.far = .85; }
    }
    const busy = (s) => { const T = R.foot[s].step; return T && T.t / T.T < .72; }, calm = sp < .5 && !SIDES.some((s) => R.foot[s].step), want = (s) => R.foot[s].lock && (L[s].far > (calm && this.t > .2 ? .07 : .15) || L[s].off > (calm && this.t > .2 ? .22 : .5)); // za daleko albo krzywo
    const first = L.L.far + L.L.off * .3 > L.R.far + L.R.off * .3 ? 'L' : 'R'; for (const s of [first, first === 'L' ? 'R' : 'L']) if (want(s) && !busy(s === 'L' ? 'R' : 'L')) this.begin(R.foot[s], L[s], sp);
    for (const s of SIDES) {
      const F = R.foot[s], D = L[s], T = F.step; let to, q; if (T) {
        T.t += dt; const k = Math.min(1, T.t / T.T), e = k * k * (3 - 2 * k); to = V().lerpVectors(T.from, D.at, e); to.y = lerp(T.from.y, D.at.y, e) + Math.sin(PI * k) * T.h; to.addScaledVector(T.v, k * (1 - k) * (1 - k)); q = QN().copy(T.q).slerp(D.q, e); A.copy(X).applyQuaternion(q); q.premultiply(QA.setFromAxisAngle(A.setY(0).normalize(), -Math.sin(PI * Math.min(1, k * 1.25)) * T.tip)); // pięta odrywa się pierwsza
        if (k >= 1) { F.step = null; F.lock = V().copy(D.at); F.q = D.q.clone(); }
      } else { F.lock.y += (D.at.y - F.lock.y) * (1 - Math.exp(-30 * dt)); to = V().copy(F.lock); q = QN().copy(F.q).slerp(D.q, 1 - Math.exp(-3 * dt)); F.q.copy(q); }
      out[s] = { to: to.applyMatrix4(I), turn: q.premultiply(QA.copy(P.mesh.quaternion).invert()) };
    }
    return out;
  }
  begin(F, D, sp) { const far = Math.hypot(F.at.x - D.at.x, F.at.z - D.at.z), v = V(); if (F.av && !F.lock) v.copy(F.av).multiplyScalar(.18).clampLength(0, 2.4 * far); F.step = { v, t: 0, T: clamp(.12 + .16 * far - .004 * sp, .10, .24), from: F.at.clone(), q: F.q.clone(), h: .035 + Math.min(.11, far * .14), tip: Math.min(.7, .15 + far * .9) }; F.lock = null; }
  /** Broń nie wchodzi w posadzkę: kostur przesuwa się w dłoni, ostrze się unosi. */
  floor(grip, q) {
    const P = this.P, U = A.copy(Y).applyQuaternion(q); if (!P.grounded) return; if (this.weapon === 'K' ? !(P.blade > .03) : false) { const y = grip.y - U.y * STAFF; if (y < .03 && U.y > .3) grip.addScaledVector(U, Math.min(.3, (.03 - y) / U.y)); else if (y < .03) this.raise(q, U.negate(), (.03 - grip.y) / STAFF); return; }
    if (grip.y + U.y * BLADE < .05) this.raise(q, U, (.05 - grip.y) / BLADE);
  }
  raise(q, d, y) { y = clamp(y, -1, .9); const h = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - y * y) / h; B.set(d.x * k, y, d.z * k); q.premultiply(QB.setFromUnitVectors(d, B)); }
}
