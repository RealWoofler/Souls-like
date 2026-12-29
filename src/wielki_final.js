import * as THREE from 'three';
import { dart, hang } from './dyrygent_ruch.js?v=cb0275b6';
import { play } from './audio.js?v=cb0275b6';
import { ARENA_R } from './world.js?v=cb0275b6';
import { finaleBeat, stab, MARSZ, SOLO, WALC } from './music.js?v=cb0275b6';
import { arc, inPale } from './batuta.js?v=cb0275b6';
import { drum, poglos } from './fale.js?v=cb0275b6';
import { Pendulum } from './wahadlo.js?v=cb0275b6';

const V = (...a) => new THREE.Vector3(...a), TAU = Math.PI * 2, { clamp } = THREE.MathUtils;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const PALE = [.45, .75, 2.1], GOLD = [2.6, 1.7, .3];
const LINE = .1;                                  // od tylu życia (cały pasek) zaczyna się finał i poniżej pasek już nie schodzi
const MARCH = 12, ALONE = 24, BAR = 40, BEATS = 8; // na których uderzeniach zaczynają się marsz, solo i ostatni takt; takt powtarza się co 8
const TEMPO = [WALC, MARSZ, SOLO, SOLO], MOOD = [.5, 1, .12, .3], HOUSE = [0, 0, 1, .5]; // część po części: tempo, barwa świateł i mrok na widowni
const DMG = 12, W = 3.4;                          // wypad jak w Walcu
const PAIRS = [[3, false], [5, true], [6, true], [8, true], [9, true], [11, false]]; // wypady: uderzenie i czy przelatuje na wylot
const DRUMS = [14, 16, 18, 20, 22, 24], EARLY = 3.2, RIM = 3.7, STEPS = 5, HALF = 3.7, GAP = 4.4; // bębny i szeregi, wymiary jak w Bębnach i Szeregach
const ROWS = [{ T: 15, seen: 12.2 }, { T: 20, seen: 16.4 }];
const PRESTO = [27, 29, 29.75, 30.5, 31.25, 33, 33.75, 34.5, 35.25, 37, 37.75], SWING = 4, SWINGS = [26, 30, 34]; // na uderzeniach 28, 32 i 36, gdy wahadło mija środek, Presto na chwilę milknie
const CUT = { sko: ['ciecieA', 'ciecieB', 1.0, -1], bek: ['bekhendA', 'bekhendB', .95, 1], gora: ['goraA', 'goraB', Math.PI / 2, 1] }, KINDS = ['sko', 'bek', 'gora'];

/**
 * Wielki finał: raz na walkę, przy 10% życia, zawsze w tej samej kolejności. Walc 12 uderzeń, Marsz 12, Solo 16 i Ostatni takt 8.
 * Pasek życia stoi. Walkę kończy odbicie siódmego ciosu, a dopóki się nie uda, ostatni takt gra się jeszcze raz.
 * Muzyka jest w music.js (FINAL), licznik uderzeń idzie od zera razem z nią. Cień rusza się na tym samym ciele co w cien.js.
 */
export class WielkiFinal {
  constructor(boss) { this.B = boss; this.reset(); }
  reset() { this.luzuj(); this.on = this.done = this.broken = false; this.act = 3; this.bars = 0; this.last = this.swing = this.drop = this.rows = this.A = this.C = null; this.numT = 0; }
  /** Przerwany z zewnątrz (trening, koniec walki): oddaje bossa takiego, jakim go zastał. */
  stop() { this.luzuj(); if (!this.on) return; const { B } = this; this.on = false; this.last = this.swing = this.drop = this.rows = this.A = this.C = null; this.act = 3; B.invuln = false; B.duo.stop(); B.G.world.setMood(B.mood); }
  get mood() { return MOOD[this.act - 1]; }
  get q() { return 60 / TEMPO[this.act - 1]; }
  get house() { return HOUSE[this.act - 1]; }

  /** Najniżej tyle życia może zostać przed finałem. */
  get floor() { return this.done ? 0 : this.B.maxHp * LINE; }
  /** Czas na finał: nie w partii cienia, nie w super ataku i nie w przemianie. */
  get due() { const { B } = this, { ult, trening, player } = B.G; return !this.on && !this.done && B.duo.seen && !B.G.spells.silence && B.phase === 3 && B.hp > 0 && B.hp <= this.floor + .01 && !(trening?.on && !trening.real) && !ult?.active && !B.duo.on && !(B.last === 'transition' && B.script) && player.hp > 0; }
  /** Pasek stoi: trafienia tylko błyskają, a „odporny” pojawia się najwyżej raz na jakiś czas. */
  shrug(at) { const { B } = this, t = B.G.time; B.flash = Math.max(B.flash, .35); if (t < this.numT) return; this.numT = t + 2.5; B.G.hud.number(at, 'odporny', '#9aa4b8'); }
  /** Licznik uderzeń przesunął się: która to część. */
  beat(b) { const act = b < MARCH ? 1 : b < ALONE ? 2 : b < BAR ? 3 : 4; finaleBeat(b); if (act === this.act) return; this.act = act; this.B.G.world.setMood(this.mood); }

  *play() {
    const { B } = this, { G, duo: D } = B, me = D.me, h = B.air; B.tumble(); const from = B.pos.clone(); B.clearAttacks(); B.pos.copy(from).clampLength(0, ARENA_R - 2); B.air = h; G.orbs.clear();
    Object.assign(B, { stunned: false, due: false, invuln: true, poise: 0, hush: 0, streak: 0, beat: 0, mouthTo: 0 }); this.on = true; this.act = 0; this.bars = 0; this.swing = this.drop = this.rows = this.A = this.C = null; this.circles = []; this.beat(0);
    D.on = D.hold = true; D.alpha = 1; D.take(); D.eye = Math.atan2(B.pos.x - G.player.pos.x, B.pos.z - G.player.pos.z); me.air = h;
    play('dzwon'); play('dash'); G.fx.shake(.6); this.moc(.2); poglos(G, B.pos, GOLD, 30, .8);
    yield* this.walc(); yield* this.marsz(); yield* this.solo(); yield* this.takt();
  }

  luzuj() { for (const o of [this.B, this.B.duo?.me]) if (o?.taniec) { o.taniec.moc = 0; o.taniec.nici.moc = 1; } }
  /** Jak mocno dłonie nim szarpią: 0 na początku finału, 1 w ostatnim takcie, a z każdym powtórzeniem jeszcze więcej. */
  moc(k) { const { B } = this; for (const o of [B, B.duo.me]) { o.taniec.moc = k; o.taniec.nici.moc = 1 + .3 * k; } }

  // ---------- wspólne: szermierz
  /** Wolne miejsca po obu stronach gracza, z których dwa pasy przecinają się w nim pod kątem 2 * s. */
  spots(p, s, r = 9) {
    const { B } = this, eye = B.duo.eye; let best = null, far = -1;
    for (const d of [0, .4, -.4, .8, -.8, 1.3, -1.3, 2, -2, Math.PI]) { const S = [1, -1].map((k) => B.inside(p.x + Math.sin(eye + d + k * s) * r, p.z + Math.cos(eye + d + k * s) * r)), m = Math.min(...S.map((q) => q.distanceTo(p))); if (m > r - 1.5) return S; if (m > far) { far = m; best = S; } }
    return best;
  }
  /** Ustawia dwa miejsca tak, żeby każdy z nich miał bliżej do swojego. */
  pair(S, a, b) { return a.distanceTo(S[0]) + b.distanceTo(S[1]) > a.distanceTo(S[1]) + b.distanceTo(S[0]) ? [S[1], S[0]] : S; }
  /** Nowy cios: z miejsca S przez punkt X na uderzenie T. past: ile metrów leci za cel (0 = staje przed nim). */
  add(L, T, S, X, past, kind, first = T) {
    const { B } = this, d = X.clone().sub(S).setY(0), far = Math.max(.5, d.length()); if (d.lengthSq() < .1) d.copy(S).negate(); if (d.lengthSq() < .1) d.set(0, 0, 1); d.normalize();
    const R = ARENA_R - 2, q = S.dot(d), edge = -q + Math.sqrt(Math.max(0, q * q - S.lengthSq() + R * R)), len = past ? Math.max(.5, Math.min(edge, far + past)) : Math.max(.5, far - 2.6);
    const l = { T, from: S.clone(), dir: d, len, a: Math.atan2(d.x, d.z), kind, cut: B.blade(S, d, far + (past ? past + .6 : 4)) }; L.push(l); l.end = S.clone().addScaledVector(d, len);
    B.mark(l.cut.from, { w: W, len: l.cut.reach, angle: l.a, ...(L.o === B ? {} : { color: PALE }) }, T, first); return l;
  }
  /** Kolejka ciosów jednego z nich. Między ciosami odskakuje na miejsce następnego, a pchnięcie trwa ostatnią trzecią uderzenia. */
  fencer(o, land, T) { return Object.assign([], { o, T, i: 0, pos: o.pos.clone().setY(0), b: land ?? this.B.beat, air: o.air, woke: 0 }); }
  fence(L, dt) {
    const { B } = this, { o } = L, b = B.beat, l = L[L.i], WIND = .34;
    if (!l) { if (L.i && b < L.b + 1) o.taniec.trwa = 'seria'; o.rushing = false; if (b > L.b + .3) o.go('garda', 9); o.face(o.toPlayer(), dt, 6); return; }
    const [up, down] = CUT[l.kind], t1 = l.T - WIND, t0 = L.b + .08, way = L.pos.distanceTo(l.from), D = o.taniec;
    if (!l.plan) { l.plan = true; const h0 = Math.max(b, t0); if (!L.i) { D.dokad = 0; D.strona = o === B ? 0 : 1; D.seria(L.T, (i) => L[i].kind, true, L.T[0] - b > 1.6); } D.tor(L.i, { ...l, was: L.pos, born: b, h0, D: Math.max(.2, Math.max(t0 + .2, Math.min(t1 - .1, Math.max(t1 - .7, t0 + Math.max(.45, way * .1)))) - h0) }, 'final'); }
    D.trwa = 'seria';
    if (b < t1) {
      const until = Math.max(t0 + .2, Math.min(t1 - .1, Math.max(t1 - .7, t0 + Math.max(.45, way * .1)))), k = clamp((b - t0) / (until - t0), 0, 1), run = way > 2.5 && k < 1, dash = way / (until - t0) / B.q > 11; o.pos.lerpVectors(L.pos, l.from, smooth(k)); o.air = L.air * (1 - smooth(k)); o.rushing = run && k > 0; if (dash && run && k > 0) dart(o, L.pos, l.from, k);
      if (run && k > 0 && k < (dash ? .7 : .4)) { o.go(dash ? 'slizg' : 'garda', dash ? 20 : 12); /* blisko idzie, daleko rzuca się w poślizgu */ if (o === B && k * 3 > L.woke) { L.woke++; B.echo(.35); } } else if (b > t0) o.ready(up, t1 - b); o.face(run && k < .5 ? o.toPlayer() : l.a, dt, 18); return;
    }
    if (b < l.T) { const k = (b - t1) / WIND; o.rushing = true; o.air = 0; if (k > .1) o.go(down, 26); o.face(l.a, dt, 24); o.pos.copy(l.from).addScaledVector(l.dir, l.len * k * k); if (!L.hot) { L.hot = true; play('whoosh'); if (o === B) B.echo(.4); } return; }
    o.pos.copy(l.end); o.air = 0; o.rushing = false; o.go(down, 30); L.pos = l.end.clone(); L.b = l.T; L.air = 0; L.i++; L.woke = 0; L.hot = false; this.slash(o, l, L.i); o.carry(l.dir, 20, b - l.T);
  }
  /** Czy gracz stoi w pasie ciosu: ta sama miara co w Dyrygent.strike. */
  inCut(c, w) { const P = this.B.G.player.pos, x = P.x - c.from.x, z = P.z - c.from.z, along = x * c.dir.x + z * c.dir.z; return along > -.5 && along < c.reach - .1 && Math.abs(x * c.dir.z - z * c.dir.x) < w / 2 - .15 && P.y < 3; }
  slash(o, l, n) {
    const { B } = this; for (const q of B.players) if ((q.n + n) % 3 === 0) q.hit = .8;
    if (o === B) { B.strike(l.cut, l.cut.reach, W, n, l.kind, false); return; }
    const [, , roll, flip] = CUT[l.kind]; play('baton'); stab(n + 3, 1); inPale(() => arc(B.G, o.pos.clone().addScaledVector(l.dir, 1), l.dir, { roll, flip, r: 3.9 }));
    if (this.inCut(l.cut, W) && B.hit(DMG, l.from, 46) === 'parry') o.recoil = 1;
  }

  // ---------- walc: wypady z dwóch stron naraz
  *walc() {
    const { B } = this, me = B.duo.me, TT = PAIRS.map((p) => p[0]), A = this.fencer(B, 0, TT), C = this.fencer(me, 0, TT); let n = 0;
    while (B.beat < MARCH) {
      const dt = yield; if (n < PAIRS.length && (!n || B.beat >= PAIRS[n][0] - 2.3)) {
        const [T, through] = PAIRS[n], X = B.foresee(T, [.4, 1, .7][n % 3]), back = n && PAIRS[n - 1][1] && PAIRS[n - 1][0] === T - 1, [s, r] = back ? [A.at(-1).end, C.at(-1).end] : this.pair(this.spots(X, .55), A.at(-1)?.end ?? B.pos, C.at(-1)?.end ?? me.pos), first = n ? Math.max(B.beat, PAIRS[n - 1][0]) : B.beat;
        this.add(A, T, s, X, through ? 6 : 0, KINDS[n % 3], first); this.add(C, T, r, X, through ? 6 : 0, KINDS[(n + 1) % 3], first); play('draw'); n++;
      }
      this.moc(.25 + .3 * B.beat / MARCH); this.fence(A, dt); this.fence(C, dt); if (B.beat > PAIRS.at(-1)[0]) this.drums();
    }
  }

  // ---------- marsz: bębny kręgami, a między nimi szeregi
  *marsz() {
    const { B } = this, { G } = B, me = B.duo.me, rows = []; B.section = 'beben';
    this.rows = rows;
    for (const [i, T] of DRUMS.entries()) {
      this.drums(); const at = this.circles[i], jump = [[B, B.stand(at[0])], at[1] ? [me, B.stand(at[1])] : null].filter(Boolean).map(([o, to]) => ({ o, to, from: o.pos.clone().setY(0), h: o.air, b: B.beat })); play('jump'); this.moc(.55 + .03 * i); for (const { o, to } of jump) { o.taniec.dokad = 0; o.taniec.bebny(T, o === B ? i : i + 1, i === DRUMS.length - 1); o.taniec.cel = to; }
      yield* B.until(T, (dt) => {
        this.drums(); this.shadowWait(jump, dt); for (const j of jump) this.leap(j, T, dt);
        for (const r of ROWS) if (B.beat >= r.seen && !rows.some((q) => q.T === r.T)) rows.push(this.row(r.T, rows.length)); this.ranks(rows);
      });
      for (const { o, to } of jump) { o.pos.copy(to); o.air = 0; o.rushing = false; o.go('werbel', 40); o.thump(34); }
      play('boom'); play('thud'); stab(i % 2 ? 2 : 0, 1.2); G.fx.shake(.4); for (const q of B.players) if (q.kind === 'beben') q.hit = 1;
      for (const [j, q] of at.entries()) drum(G, q, RIM, +(j === 1)); /* niebieski jest ten, na który skacze cień */ const under = at.find((q) => Math.hypot(G.player.pos.x - q.x, G.player.pos.z - q.z) < RIM - .2); if (under && G.player.pos.y < 3) B.hit(14, under, 46);
      this.ranks(rows);
    }
    B.section = null;
  }
  /** Zapowiada kolejne kręgi: jeden na graczu, a dookoła niego jeszcze trzy (przy ostatnim uderzeniu jeden, dla cienia). */
  drums() {
    const { B } = this, i = this.circles.length, T = DRUMS[i]; if (!T || B.beat < T - EARLY) return;
    const p = B.prey, lead = [.1, .35, .5][i % 3] * .7, X = B.inside(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, 1.6), a0 = B.duo.eye + (i % 2 ? Math.PI / 3 : 0), at = [X];
    for (let j = 0; j < (T < ALONE ? 3 : 1); j++) { const q = V(X.x + Math.sin(a0 + j / 3 * TAU) * 8.4, 0, X.z + Math.cos(a0 + j / 3 * TAU) * 8.4); if (q.length() < ARENA_R - 1.6 && !this.rows?.some((r) => T > r.T - 1 && T < r.T + 4 && Math.abs(q.dot(r.side) - r.c) < RIM + 2)) at.push(q); } // luki w szeregu bębny nie zamykają
    for (const [j, q] of at.entries()) B.mark(q, { r: RIM, ...(j === 1 ? { color: PALE } : {}) }, T, Math.max(B.beat, T - 2)); this.circles.push(at);
  }
  /** Skok na bęben: ugięcie i jeden łuk, tak jak w Bębnach. */
  leap(j, T, dt) { const { B } = this, { o } = j; o.taniec.trwa = 'bebny'; const k = clamp((B.beat - j.b - .3) / (T - j.b - .3), 0, 1), way = j.from.distanceTo(j.to); o.face(o.toPlayer(), dt, 8); if (!k) { o.go('wybicie', 24); return; } o.rushing = true; o.air = (4 + way * .2) * 4 * k * (1 - k) * (1 + .3 * k) + j.h * (1 - k); o.pos.lerpVectors(j.from, j.to, k); o.go(k > .8 ? 'werbel' : 'lot', k > .8 ? 28 : 15); if (o === B && k > (j.woke ?? 0)) { j.woke = (j.woke ?? 0) + .4; B.echo(.35); } }
  /** Cień, dla którego nie starczyło bębna, okrąża gracza. */
  shadowWait(jump, dt) { const { B } = this, D = B.duo; if (jump.some((j) => j.o === D.me) || this.swing) return; D.me.go('garda', 9); D.look(dt, 6); D.roam(dt); }
  /** Szereg idzie od krawędzi do krawędzi przez pięć uderzeń; luka jest zawsze trochę obok gracza. */
  row(T, i) {
    const { B } = this, P = B.prey.pos, R = ARENA_R, a = B.duo.eye + Math.PI + (i ? 1.2 : 0), dir = V(Math.sin(a), 0, Math.cos(a)), side = V(dir.z, 0, -dir.x), at = P.dot(side); let s = i ? -1 : 1; if (Math.abs(at + s * 6) > R - 9) s = -Math.sign(at) || 1;
    const c = at + s * 6, r = { T, dir, side, c, a, born: B.beat, was: 0, beats: 0 };
    for (const [p, q] of [[-R, c - HALF], [c + HALF, R]]) { const e = B.mark(dir.clone().multiplyScalar(-R).addScaledVector(side, (p + q) / 2), { w: q - p, len: R * 2, angle: a, color: [.62, .035, .07], clears: true }, T + STEPS - 1), old = e.step; e.passed = () => this.front(r); e.step = (...x) => { old(...x); e.obj.material.uniforms.uK.value = this.front(r); }; }
    play('draw'); stab(i, 1.1); return r;
  }
  front(r) { const u = clamp(this.B.beat - r.T + 1, 0, STEPS), k = clamp((u % 1 - .5) / .5, 0, 1); return Math.min(1, (Math.floor(u) + k * k * (3 - 2 * k)) / STEPS); }
  ranks(rows) {
    const { B } = this, P = B.G.player, R = ARENA_R; if (!rows?.length) return; B.army.clear();
    for (const r of rows) {
      const f = this.front(r), u = B.beat - r.T + 1, hop = u > 0 && u < STEPS ? u % 1 : 0, up = hop > .45, s = f * R * 2 - R - .8, rise = clamp((B.beat - r.born) / 1.2, 0, 1) * clamp(1 - (u - STEPS) / .7, 0, 1), y = up ? Math.sin((hop - .45) / .55 * Math.PI) * .9 : 0;
      for (const q of [-1, 1]) for (let j = 0; ; j++) { const x = r.c + q * (HALF + GAP * (.5 + j)); if (Math.abs(x) > R) break; B.army.put(up ? 'pchniecie' : 'zamach', r.dir.x * s + r.side.x * x, y - (1 - rise) * 2, r.dir.z * s + r.side.z * x, r.a, smooth(rise)); }
      if (f > r.was) { const d = P.pos.dot(r.dir) + R, off = Math.abs(P.pos.dot(r.side) - r.c); if (!r.hit && d > r.was * R * 2 - .6 && d < f * R * 2 + .6 && off > HALF - .1 && P.pos.y < 3.4) { r.hit = true; B.hit(14, P.pos.clone().addScaledVector(r.dir, -2), 46); } r.was = f; }
      const b = Math.floor(u); if (b > r.beats && b <= STEPS) { r.beats = b; play('thud'); play('whoosh'); stab(b, 1); B.G.fx.shake(.2); for (const q of B.players) if (q.kind === 'beben') q.hit = 1; }
    }
    B.army.show();
  }

  // ---------- solo: on gra Presto, a cień jedzie na wahadle
  *solo() {
    const { B } = this, me = B.duo.me, gen = this.presto(); this.swing = { L: [], at: me.pos.clone().setY(0), start: me.pos.clone().setY(0) }; if (this.swing.at.length() < 4) this.swing.at.set(Math.sin(B.duo.eye), 0, Math.cos(B.duo.eye)); this.swing.at.setLength(ARENA_R + 3); gen.next();
    { const P = B.G.player.pos, at = this.swing.at; if (Math.hypot(P.x, P.z) > 20 && at.distanceTo(P) < 20) { const a = Math.atan2(P.x, P.z), d = Math.atan2(at.x, at.z) - a, q = a + (Math.sin(d) < 0 ? -1.7 : 1.7); at.set(Math.sin(q), 0, Math.cos(q)).multiplyScalar(ARENA_R + 3); } } // przy ścianie waga nie rusza tuż obok gracza
    this.moc(.75); me.taniec.wahadlo(ALONE + .24, SWINGS[0], SWINGS.length, SWING); this.bar(BAR); while (true) { const dt = yield; this.ranks(this.rows); this.pendulum(dt); this.book(); this.jumpDown(dt); if (gen.next(dt).done) break; }
    B.army.clear(); this.rows = null;
  }
  *presto() { yield* this.B.hop(); yield* this.B.szal(PRESTO); }
  /** Wahadło jak w akcie III, tylko jedzie na nim cień: na uderzenia 28, 32 i 36 przechodzi przez środek toru. */
  pendulum(dt) {
    const s = this.swing; if (!s) return; const { B } = this, { G } = B, me = B.duo.me; me.taniec.trwa = 'wahadlo'; const b = B.beat, R = ARENA_R + 3, g = B.giant, i = s.L.length;
    if (i < SWINGS.length && b >= SWINGS[i] - 1.8) {
      const t0 = SWINGS[i], lane = (t) => { const d = B.ahead(t, true).setY(0).sub(s.at), l = B.chord(s.at, Math.atan2(d.x, d.z), R); l.near = clamp(d.dot(l.dir) / l.len, 0, 1); return l; }; let l = lane(t0 + SWING / 2); for (let j = 0; j < 3; j++) l = lane(t0 + SWING * Math.acos(1 - 2 * l.near) / Math.PI);
      Object.assign(l, { from: s.at.clone(), t0, was: 0, k: 0 }); s.L.push(l); s.at = s.at.clone().addScaledVector(l.dir, l.len); const e = B.mark(l.from, { w: Pendulum.W, len: l.len, angle: l.a, color: PALE }, t0 + SWING * .8), old = e.step; e.step = (...x) => { old(...x); e.obj.material.uniforms.uK.value = l.k; }; play('draw');
    }
    const perch = (p, y) => { me.pos.set(p.x, 0, p.z); me.air = y + Pendulum.TOP; }, l = s.L.findLast((q) => b >= q.t0);
    if (!l) { // waga zjeżdża z góry, a cień na nią wskakuje
      const n = s.L[0], a = n?.from ?? s.at, k = clamp((b - ALONE) / 2, 0, 1), y = 34 * (1 - Math.min(1, k * 1.5)) ** 2 + 4 * (1 - smooth((k - .7) / .3)); g.put(a, y + this.lift(a), n?.a ?? me.angle, G.camera); me.face(me.toPlayer(), dt, 8);
      const j = clamp((k - .12) / .85, 0, 1); if (j > 0) { me.rushing = true; me.go(j < .8 ? 'lot' : 'jazda', j < .8 ? 16 : 12); if (j > .35) hang(me, g, n?.dir ?? a.clone().normalize().negate(), 0); me.pos.lerpVectors(s.start, a, j); me.air = (y + this.lift(a) + Pendulum.TOP) * smooth(j) + Math.sin(j * Math.PI) * 4; } else me.go('wybicie', 18); return;
    }
    const u = clamp((b - l.t0) / SWING, 0, 1), k = l.k = (1 - Math.cos(Math.PI * u)) / 2, p = l.from.clone().addScaledVector(l.dir, l.len * k), y = this.lift(p), P = G.player.pos;
    g.put(p, y, l.a, G.camera); perch(p, y); me.face(me.toPlayer(), dt, 10); if (b > SWINGS.at(-1) + SWING - .5) me.go('wybicie', 12); else { me.go('jazda', 11); hang(me, g, l.dir, u); } if (u > .5 && !l.mid) { l.mid = true; play('whoosh'); play('thud'); stab(4, 1.2); G.fx.shake(.3); }
    const along = (P.x - l.from.x) * l.dir.x + (P.z - l.from.z) * l.dir.z; if (!l.hit && along > l.was * l.len - 1 && along < k * l.len + 1 && B.within(l, P.x, P.z, Pendulum.W / 2 - .15) && P.y < 4.5 && u < 1) { l.hit = true; B.hit(16, P.clone().addScaledVector(l.dir, -2), 46); } l.was = k;
    if (l === s.L.at(-1) && s.L.length === SWINGS.length && u >= 1 && this.C?.[0]) { this.drop = { from: me.pos.clone(), to: this.C[0].from.clone(), h: me.air, b, p: p.clone(), y, a: l.a }; this.swing = null; me.taniec.zeskok(b + 1.6); play('jump'); }
  }
  lift(p) { return Math.max(0, Math.hypot(p.x, p.z) - ARENA_R + 1.5) * .9; }
  /** Zeskok z wahadła prosto na miejsce pierwszego ciosu; waga wraca pod strop. Zwraca true, dopóki leci. */
  jumpDown(dt) {
    const d = this.drop; if (!d) return false; const { B } = this, me = B.duo.me; if (!d.down) me.taniec.trwa = 'wahadlo'; const k = clamp((B.beat - d.b) / 1.6, 0, 1), up = clamp((B.beat - d.b) / 2.4, 0, 1);
    B.giant.put(d.p, d.y + 48 * up * up, d.a, B.G.camera); if (up >= 1) { B.giant.hide(); this.drop = null; } if (d.down) return false;
    me.pos.lerpVectors(d.from, d.to, k); me.air = d.h * (1 - k * k) + Math.sin(k * Math.PI) * 1.5; me.rushing = k < 1; me.face(me.toPlayer(), dt, 9); me.go(k > .8 ? 'wybicie' : 'lot', 18);
    if (k >= 1) { d.down = true; me.air = 0; me.thump(38); play('thud'); Object.assign(this.C, { pos: d.to.clone(), b: B.beat, air: 0 }); } return true;
  }

  // ---------- ostatni takt: siedem ciosów, siódmy trzeba odbić
  /** Zaczyna takt od uderzenia T0: sześć ciosów na zmianę, on i cień. */
  bar(T0) { this.T0 = T0; this.n = 0; this.A = this.C = this.last = null; }
  /** Zapowiada kolejne ciosy taktu, najwyżej 2,4 uderzenia naprzód. */
  book() {
    const { B } = this, me = B.duo.me; while (this.n < 6 && B.beat >= this.T0 + this.n - 2.4) {
      const T = this.T0 + this.n, mine = this.n % 2 === 0, o = mine ? B : me; if (mine) this.A ??= this.fencer(B, B.beat, [0, 2, 4].map((k) => this.T0 + k)); else this.C ??= this.fencer(me, B.beat, [1, 3, 5].map((k) => this.T0 + k)); const L = mine ? this.A : this.C, X = B.foresee(T, [.5, 1, .3, 1, .7, .4][this.n]), S = this.spots(X, .5 + .15 * (this.n >> 1), 9), s = this.side ??= B.pos.distanceTo(S[0]) < B.pos.distanceTo(S[1]) ? 0 : 1;
      this.add(L, T, S[mine ? s : 1 - s], X, 0, KINDS[(this.n + this.bars) % 3], Math.max(B.beat, T - 1)); play('draw'); this.n++;
    }
  }
  *takt() {
    const { B } = this, me = B.duo.me; if (this.A) { this.A.pos = B.pos.clone().setY(0); this.A.b = B.beat; }
    while (true) {
      const T = this.T0 + 6; this.side = null; this.moc(Math.min(1.5, 1 + this.bars * .2)); let z = null;
      while (B.beat < T) {
        const dt = yield; this.pendulum(dt); this.book(); const fall = this.jumpDown(dt); if (this.A && !z) this.fence(this.A, dt); if (this.C && !fall && !this.swing) { if (B.beat < T - .9 || this.C.i < 3) this.fence(this.C, dt); } else if (!this.C && !this.swing) me.go('garda', 9);
        if (!z && B.beat >= T - 1.85) { z = this.seventh(T); B.taniec.siodmy(T, .42); } if (z) this.charge(z, T, dt);
      }
      const won = this.land(z); if (won) return; this.bars++; const way = z.dir.clone(); this.bar(this.T0 + BEATS); B.duo.alpha = 1; me.pos.copy(B.pos); me.angle = B.angle; me.air = 0; me.rushing = false; me.taniec.przejmij(B.taniec, false); B.carry(way, 26, B.beat - T); // nie odbity: takt gra się jeszcze raz, cień znów się od niego odrywa
    }
  }
  /** Siódmy cios: cień wchodzi w niego, złoty pas i złoty pierścień idą za graczem, a pierścień zamyka się dokładnie na uderzenie. */
  seventh(T) {
    const { B } = this, { G } = B, P = G.player.pos, z = { b: B.beat, from: B.pos.clone().setY(0), to: this.spots(P, 0, 11)[0], dir: V(0, 0, 1) };
    z.e = B.mark(z.from, { w: 3, len: 1, color: GOLD }, T); const m = new THREE.Mesh(new THREE.RingGeometry(.93, 1.07, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(...GOLD), transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 4;
    z.ring = G.fx.mesh(m, 4, () => { const k = clamp((B.beat - z.b) / (T - z.b), 0, 1); m.position.set(P.x, P.y + .16, P.z); m.scale.setScalar(8 - 6.6 * k); m.material.opacity = .45 + .55 * k; if (!this.on || B.beat >= T) G.fx.remove(z.ring); });
    this.last = { T }; play('charge'); play('ready'); G.fx.light(B.center, 0xffcc55, 110, .5); return z;
  }
  charge(z, T, dt) {
    const { B } = this, { G } = B, me = B.duo.me, P = G.player.pos, b = B.beat, GO = .42, k = clamp((b - T + GO) / GO, 0, 1), r = smooth((b - z.b) / (T - GO - .1 - z.b)); B.air = 0; B.taniec.trwa = 'siodmy';
    if (!k) { B.pos.lerpVectors(z.from, z.to, r); B.rushing = r > 0 && r < 1; if (B.rushing) dart(B, z.from, z.to, (b - z.b) / (T - GO - .1 - z.b)); if (r < .45) B.go('slizg', 20); else B.ready('goraA', T - GO - b); z.start = B.pos.clone(); }
    z.dir.set(P.x - z.start.x, 0, P.z - z.start.z); const far = Math.max(1, z.dir.length()); z.dir.multiplyScalar(1 / far); const a = Math.atan2(z.dir.x, z.dir.z); B.face(k ? a : r < .3 ? B.toPlayer() : a, dt, 20);
    if (k) { B.rushing = true; B.pos.copy(z.start).addScaledVector(z.dir, Math.max(0, far - 2.2) * k * k); B.go('goraB', 24); if (!z.woke) { z.woke = true; play('whoosh'); play('lunge'); } B.echo(.3); }
    const o = z.e.obj; o.position.set(B.pos.x, o.position.y, B.pos.z); o.rotation.y = a; o.scale.z = Math.max(.1, Math.hypot(P.x - B.pos.x, P.z - B.pos.z) + 1.2);
    if (b >= T - .9 && !(this.C?.i < 3) && me.pos.distanceTo(B.pos) > .05) { if (!z.me) { z.me = { p: me.pos.clone(), b }; me.taniec.hop(me.pos.clone(), B.pos.clone(), .5); } me.taniec.skacze = true; me.taniec.popraw(B.pos, B.angle); const q = clamp((b - z.me.b) / .5, 0, 1); me.pos.lerpVectors(z.me.p, B.pos, q * q); me.air = Math.sin(q * Math.PI) * 1.2; me.rushing = true; me.go('slizg', 18); me.face(a, dt, 16); if (q > .7) B.duo.alpha = 0; if (q >= 1 && !z.one) { z.one = true; B.flash = 1; G.fx.burst(B.center, { n: 40, color: PALE.map((c) => c * 2), speed: 7, life: .5 }); } } // cień wskakuje w niego
  }
  /** Chwila ciosu. Trafia zawsze tam, gdzie jest gracz, więc liczy się tylko odbicie. */
  land(z) {
    const { B } = this, { G } = B, { fx, player } = G, P = player.pos; this.last = null; B.rushing = false; B.go('goraB', 34); B.thump(36); play('baton'); play('thud'); stab(7, 1.2); fx.shake(.5); arc(G, B.pos.clone().addScaledVector(z.dir, 1), z.dir, { roll: Math.PI / 2, flip: 1, r: 5 }); for (const q of B.players) q.hit = 1;
    if (B.hit(16, B.pos.clone(), 46) !== 'parry') return false;
    this.shatter(P.clone().addScaledVector(z.dir, -1).setY(2.4), z.dir); this.done = this.broken = true; B.recoil = 1; G.hitstop(.28); B.hp = 0; B.die(); return true;
  }
  /** Batuta pęka: lewa rozpada się na drzazgi i odłamki, a prawa wylatuje mu z ręki dopiero w zakończeniu. */
  shatter(at, dir) {
    const { fx } = this.B.G, n = 28, geo = new THREE.ConeGeometry(.09, 1.1, 4), m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, .75) }), n), o = new THREE.Object3D(); m.frustumCulled = false;
    const S = Array.from({ length: n }, () => { const a = Math.random() * TAU, u = Math.random() * 1.6; return { p: at.clone(), v: V(Math.sin(a) * 9 - dir.x * 7, 3 + u * 7, Math.cos(a) * 9 - dir.z * 7), r: V(Math.random() * 6, Math.random() * 6, 0), w: V(Math.random() * 16 - 8, Math.random() * 16 - 8, 0), s: .5 + Math.random() }; });
    fx.mesh(m, 1.8, (k, dt) => { S.forEach((q, i) => { q.v.y -= 22 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .1) { q.p.y = .1; q.v.multiplyScalar(.4); q.w.multiplyScalar(.4); } q.r.addScaledVector(q.w, dt); o.position.copy(q.p); o.rotation.set(q.r.x, q.r.y, 0); o.scale.setScalar(q.s * Math.min(1, (1 - k) * 4)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; });
    play('szklo'); play('pekniecie'); play('sever'); fx.shake(1); poglos(this.B.G, at, GOLD, 26, .8); fx.burst(at, { n: 90, color: GOLD, speed: 15, size: .4, life: .8, gravity: 10 }); fx.light(at, 0xffdd88, 260, .6);
  }
}
