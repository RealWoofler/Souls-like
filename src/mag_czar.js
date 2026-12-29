import * as THREE from 'three';

/**
 * Strzały, ładowanie, zaklęcia, odbicie i szarpanie się w łapie bossa na nowym szkielecie (pozy: modele/mag_czar.py) oraz ruchy ostrza poza combo (modele/mag_ostrze.py).
 * Zasady gry są w spells.js, nowe.js i odbicie.js; ten plik dostaje tylko nazwę ruchu (player.gesture) i układa do niej ciało.
 * W miejscu gra całe ciało, w biegu i w locie sama góra, a nogi robią swoje (mag_chod.js). Składa to w całość mag_ruch.js.
 * Lekkie strzały to cztery ruchy w pętli: koniec każdego jest zamachem następnego, więc seria płynie i się nie powtarza.
 */
const { clamp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), PI = Math.PI, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** in: w tyle sekund ciało wchodzi w ruch, free: od tej chwili może go przejąć ładowanie albo połączenie, steps: stopy grają kroki z klipu (inaczej stoją, dopóki nie trzeba kroku), aim: ile klatka idzie za celownikiem w górę i w dół. */
const MOVES = {
  wyrok: { in: .05, free: .34, steps: 1, aim: .4 }, mlot: { in: .07, free: .62, steps: 1 }, slowo: { in: .04, steps: 1 }, krzyk: { in: .03, free: .55, steps: 1 },
  s1: { in: .05, shot: 1, aim: .5 }, s2: { in: .05, shot: 1, aim: .5 }, s3: { in: .05, shot: 1, aim: .5 }, s4: { in: .05, shot: 1, aim: .5 }, pol: { in: .035, shot: 1, aim: .5 }, moc: { in: .03, shot: 1, aim: .5 }, lad: { in: .18, aim: .4 },
  chain: { in: .06, free: .5, steps: 1, aim: .45 }, hole: { in: .10, free: .80, steps: 1 }, meteor: { in: .09, free: .76, steps: 1 }, cuta: { in: .14, steps: 1 }, cutb: { in: .03, free: .46, steps: 1 }, spears: { in: .05, free: .52, steps: 1, aim: .35 },
  wyrwij: { in: .05, free: .40, steps: 1 }, shade: { in: .07, free: .56, steps: 1 }, pact: { in: .07, free: .66, steps: 1 }, zlacz: { in: .10, free: .36, steps: 0 }, garda: { in: .035, free: .28 }, odbite: { in: .03, free: .34, steps: 1 }, chwyt: { in: .14, steps: 1, loop: 1 },
};
for (const [k, t] of Object.entries({ sstart: .16, wstep: .07, slot: .06, swir: .08, szaw: .08, stnij: .03, swzn: .10, sspad: .04, sfik: .06, slad: .05, swyp: .06, smycz: .08, dyr: .10 })) MOVES[k] = { in: t, steps: 1, ult: 1 }; // super ataki
/**
 * Ruchy ostrza poza combo (pozy: modele/mag_ostrze.py). Który gra i jaka jego chwila, mówi wrecz.js (now); po ciosie klip sam dochodzi do postawy, a gdy mag ruszy, zostaje z niego tylko góra.
 * turn: obroty całego ciała [od, do, ile, oś]: beczka i świder wokół kierunku lotu (z), salto (x), piruet w miejscu (y). aim: jak w MOVES.
 */
const BLADE = {
  wzlot: { in: .055 }, lot1: { in: .06, turn: [[.07, .31, -1, 'z']] }, lot2: { in: .06, turn: [[.07, .33, -1, 'x']] }, lot3: { in: .07 }, spad: { in: .06 }, wbicie: { in: .035 }, grad: { in: .06, aim: .3 }, gradk: { in: .05, aim: .3 },
  doskok: { in: .055 }, zrywc: { in: .05 }, ostrzy: { in: .08, aim: .3 }, wybicie: { in: .03, aim: .3 }, kontra: { in: .04, turn: [[.03, .155, -.5, 'y'], [.26, .41, -.5, 'y']] }, widma: { in: .05 }, wir: { in: .06 }, wirk: { in: .035 }, przeb: { in: .07, turn: [[.30, .47, -1, 'z']] },
};
const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const THROW = [[.155, 0], [.225, 2.5], [.255, 2.7], [.365, 0]]; // Grad: ostrze wylatuje z ręki na smudze ognia i wraca [chwila, metry]
const NAME = { strzal: 'pol', mocny: 'moc', cut: 'cuta', gardaO: 'garda', odbiteO: 'odbite' }; // nazwy z gesty.js, które tu są inne
const SPIN = { shade: [.07, .37, -PI * 2] };   // obrót całego ciała w miejscu: od, do, kąt
const TWIST = 1.12;                            // dalej klatka nie odkręca się od bioder w biegu
const A = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QY = new THREE.Quaternion();
const TURNED = ['miednica', 'kreg1', 'kreg2', 'piers', 'udoL', 'udoR', 'stopaL', 'stopaR', 'bron'];

export class Czar {
  constructor(ruch, file, chod, blade = null) { this.E = blade; this.R = ruch; this.P = ruch.P; this.f = file; this.C = chod; this.on = true; this.a = new Float32Array(file.size); this.b = new Float32Array(file.size); this.reset(); }
  reset() { this.cur = null; this.t = 0; this.n = 0; this.hold = false; this.rest = 9; this.queue = null; this.swap = null; this.nr = -1; this.tail = false; this.look = { x: this.P.face || 0, v: 0 }; }

  // ---------- co zagrać
  /** Ruch o nazwie z gry: lekki, strzal, mocny, id zaklęcia, garda, odbite, wyrwij. */
  start(name) {
    if (!this.on) return; this.queue = null;
    if (name === 'lekki') { const s = 's' + (this.n + 1), ready = this.cur === s && this.hold; this.n = (this.n + 1) % 4; this.play(s, ready ? 0 : MOVES[s].in); this.rest = 0; return; }
    const s = NAME[name] ?? name; if (!MOVES[s]) return; this.play(s); this.n = 0; if (MOVES[s].shot) this.rest = 0;
  }
  /** Połączenie zaklęć: krótki ruch, który czeka, aż mag skończy to, co robi, i nie wchodzi w strzały. */
  accent(name = 'zlacz') { if (this.on) this.queue = { name, t: .9 }; }
  play(s, blend = (MOVES[s] ?? BLADE[s]).in) { const was = MOVES[this.cur], m = MOVES[s] ?? { steps: 1 }; this.keep = !!was && (!was.steps && !m.steps || s === 'cutb'); this.cur = s; this.t = 0; this.hold = false; if (blend) this.swap = [blend, m.steps ? Math.max(blend, .09) : Math.max(blend, .12)]; }
  get weapon() { return this.P.blade > .5 ? 'O' : 'K'; }
  len(s) { return this.f.clips[s + 'K'].len; }

  /** Ruch ostrza oddaje ciało (przerwany albo zaczyna się coś innego). */
  drop() { if (BLADE[this.cur]) this.cur = null; this.tail = false; }
  /** Ruch ostrza: chwilę podaje walka, a po ciosie czas płynie sam aż do postawy. Zwraca, czy ostrze ma teraz ciało. */
  chooseBlade(dt, mode) {
    const P = this.P, M = P.G.melee, N = M?.now(dt); this.queue = N ? null : this.queue;
    if (N) { let [s, t] = N; if (s === 'grad' && t > .12) t = .12 + (t - .0825) % .15; if (this.cur !== s || this.nr !== M.nr) { this.play(s); this.nr = M.nr; } this.t = t; this.hold = this.tail = false; return true; } // Grad to pętla: cios z ostrza, cios z lewej dłoni
    if (!BLADE[this.cur]) return false; const run = P.wish && P.run > .25;
    if (M.cur || M.charging || mode === 'zryw' || mode === 'nurek' || P.held || P.hurtT > .25 || P.parryT > 0 || P.blade < .5) { this.cur = null; return false; }
    if (!this.tail) { if (this.cur === 'ostrzy') { this.cur = null; return false; } /* za krótko ładowane: ciało od razu wraca do postawy */ this.tail = true; this.past = 0; if (this.cur === 'wir') { this.play('wirk'); this.t = 0; } }
    this.t += dt * (run ? 1.7 : 1); this.past += dt; if (this.t > this.E.clips[this.cur + 'O'].len - .02 || run && this.past > .28) { this.cur = null; return false; } return true;
  }
  /** Obrót całej postaci wokół bioder (układ maga). */
  whirl(o, q) { const h = this.R.J.miednica; for (const b of TURNED) o[b].premultiply(q); o.pel.applyQuaternion(q); for (const v of [o.ball.L, o.ball.R]) v.sub(h).applyQuaternion(q).add(h); o.kreg1.copy(o.miednica).slerp(o.piers, .30); o.kreg2.copy(o.miednica).slerp(o.piers, .66); }

  /** Wybiera ruch i jego chwilę. dt: czas, w którym porusza się mag (w Cięciu Ciszy płynie tylko on). */
  choose(dt, mode) {
    const P = this.P, G = P.G, S = G.spells, wind = S?.charging && !P.mPose; this.rest += dt; if (this.rest > 1.1 && !wind) this.n = 0;
    if (P.held) { if (this.cur !== 'chwyt') this.play('chwyt'); } else if (this.cur === 'chwyt') this.cur = null;
    if (mode === 'zryw' || mode === 'nurek' || P.mPose) { this.cur = null; this.queue = null; return; } // zryw, nurek i cios ostrzem przerywają od razu
    const m = MOVES[this.cur]; if (this.cur && !this.hold) this.t += dt * (this.cur === 'chwyt' ? 1 + Math.min(1, P.squash * 1.6) : 1);
    if (this.cur === 'cuta') { if (S.silence?.cut) this.play('cutb'); else if (!S.silence) this.cur = null; }
    if (wind) { // ładowanie: krótkie trzymanie to tylko zamach do następnego strzału, dłuższe zbiera moc całym ciałem
      const c = S.charge, busy = m && !m.shot && this.cur !== 'lad' && this.t < (m.free ?? 0); if (this.cur === 'lad') this.t = c < 1.2 ? c : .8 + (c - .8) % .4;
      else if (!busy && c > .16) { this.play('lad'); this.t = c; } else if (!busy && !m?.shot) { this.play('s' + (this.n + 1), .09); this.hold = true; }
    } else if (this.cur === 'lad' || this.hold) { this.cur = null; this.hold = false; }
    if (this.queue) { if ((this.queue.t -= dt) <= 0) this.queue = null; else if (!wind && this.rest > .3 && (!this.cur || this.t >= (MOVES[this.cur].free ?? 9))) { const q = this.queue.name; this.queue = null; this.play(q); } }
    if (this.cur && !this.hold && MOVES[this.cur].loop) this.t %= this.len(this.cur); else if (this.cur && this.t > this.len(this.cur)) this.cur = null;
  }

  /** Super atak: który ruch i jaka jego chwila. Czas, tory lotu i obrót całego ciała (P.pose) liczy ultimate.js, lustra.js albo przejecie.js. */
  chooseUlt(u) {
    const P = this.P, p = P.pose, now = (s, t) => { if (this.cur !== s) this.play(s); this.t = t; }, m = u.mode;
    if (m === 'cut') u.wstep ? now('wstep', u.t * 1.2 / u.wstep) : now('sstart', u.t);
    else if (u.snatch && (m === 'combo' || m === 'last' || m === 'slam') && p) { now('dyr', 0); this.lead = [clamp((p.twist || 0) / 1.5 + .5, 0, 1), clamp((p.arm - .45 - (u.kick || 0) * .6) / 1.9, 0, 1)]; } // kamień kostura prowadzi orkiestrę
    else if (m === 'launch') { if (u.snatch) now('smycz', u.t); else if (p && p.x > -.4) now('swir', u.t - .2); else now('slot', u.t); }
    else if (m === 'combo' || m === 'last') { if (u.used) now('stnij', u.dashT); else if (m === 'last') now('swzn', Math.min(1, u.beat / .8)); else now('szaw', Math.min(1, u.beat / .85)); }
    else if (m === 'fall') now('sspad', u.t);
    else if (p) now(m === 'broken' ? 'swyp' : 'sfik', m === 'broken' ? Math.min(1, u.t / .7) : clamp(p.x / (2 * PI), 0, 1));
    else if (this.cur === 'sfik' || this.cur === 'swyp') { now('slad', 0); this.from = u.t; } else if (this.cur === 'slad') this.t = Math.min(this.len('slad'), u.t - this.from);
  }

  /** Układa pozę w o. Zwraca, która część ciała jest jego: { up, low } albo null. */
  update(dt, o, old, live) {
    const { P, C, a } = this, G = P.G, mode = C.mode; this.swap = null; const ult = G.ult?.active && !P.act ? G.ult : null; if (!this.on || G.finale?.on || P.act || P.pose && !ult || live) { this.cur = null; this.queue = null; this.hold = false; return null; }
    const blade = !ult && this.E ? this.chooseBlade(dt, mode) : false; if (old && !blade) { this.cur = null; this.queue = null; this.hold = false; return null; } if (blade) return this.blade(dt, o, mode);
    if (ult) { this.queue = null; this.hold = false; this.chooseUlt(ult); this.look.x = P.face; this.look.v = 0; } else { if (MOVES[this.cur]?.ult) this.cur = null; this.choose(dt, mode); C.turn(this.look, P.mFace ?? G.yaw, 40, 1, dt); } if (!this.cur) return null;
    const m = MOVES[this.cur], W = this.f.clips[this.cur + this.weapon] ? this.weapon : 'K', low = mode === 'stoi' || !!P.held || !!ult, look = this.look.x; if (this.cur === 'dyr') this.conduct(W, a); else C.pose(this.cur + W, this.t, a, this.f);
    if (C.hit < 1 && !P.held) C.mix(a, C.pose('traf' + W, C.hit, this.b), .75 * (1 - smoothstep(C.hit, .6, 1)) * smoothstep(C.hit, -.05, .15)); // trafiony w trakcie: ciało się ugina, ruch gra dalej
    C.write(o, a, a, look, look, look); if (!P.held && !ult) C.extras(0, o, mode);
    if (ult && P.pose) { QA.copy(P.body.quaternion); const h = this.R.J.miednica; for (const b of TURNED) o[b].premultiply(QA); for (const v of [o.pel, o.ball.L, o.ball.R]) { const c = v === o.pel ? 0 : 1; if (c) v.sub(h); v.applyQuaternion(QA); if (c) v.add(h); } } // gra obraca całe ciało wokół bioder
    if (low) { const S = SPIN[this.cur]; if (S && this.t < S[1]) { const k = smoothstep(this.t, S[0], S[1]); QA.setFromAxisAngle(Y, S[2] * k); for (const b of TURNED) o[b].premultiply(QA); o.pel.applyQuaternion(QA); o.ball.L.applyQuaternion(QA); o.ball.R.applyQuaternion(QA); } } else this.carry(o, mode, look);
    this.aim = m.aim ?? 0; return { up: true, low, steps: !!m.steps };
  }

  /** Układa ruch ostrza: póki trwa cios, całe ciało jest jego, także w powietrzu. */
  blade(dt, o, mode) {
    const { P, C, a, look: L } = this, G = P.G, m = BLADE[this.cur], own = !this.tail, low = own || mode === 'stoi', t = this.t; if (low !== this.legs) { if (this.legs != null && !this.swap) this.swap = [.16, .16]; this.legs = low; } /* nogi zmieniają pana: góra też przechodzi płynnie */ if (own) { L.x = P.mFace ?? P.face; L.v = 0; } else C.turn(L, P.mFace ?? G.yaw, 16, 1, dt);
    C.pose(this.cur + 'O', t, a, this.E); if (C.hit < 1) C.mix(a, C.pose('trafO', C.hit, this.b), .6 * (1 - smoothstep(C.hit, .6, 1)) * smoothstep(C.hit, -.05, .15)); C.write(o, a, a, L.x, L.x, L.x); if (!own) C.extras(0, o, mode);
    if (low && m.turn) for (const [t0, t1, n, ax] of m.turn) if (t > t0) { const k = clamp((t - t0) / (t1 - t0), 0, 1); if (k < 1 || n % 1) this.whirl(o, QA.setFromAxisAngle(A.copy(AXIS[ax]).applyAxisAngle(Y, L.x - P.face), 2 * PI * n * k * k * (3 - 2 * k))); }
    if (this.cur === 'gradk') { let i = 0; while (i < 2 && t > THROW[i + 1][0]) i++; const [p, q] = [THROW[i], THROW[i + 1]], d = p[1] + (q[1] - p[1]) * smoothstep(t, p[0], q[0]); if (d > .001) o.bronT.set(0, 0, -d).applyAxisAngle(Y, L.x - P.face); }
    if (!low) this.carry(o, mode, L.x); this.aim = m.aim ?? 0; return { up: true, low, steps: true, blade: true };
  }

  /** Cztery skrajne ułożenia zmieszane według miejsca, które pokazuje kamień. */
  conduct(W, a) { const { C, b, f } = this, [x, y] = this.lead, c = this.c ??= new Float32Array(f.size); C.pose('dld' + W, 0, a, f); C.mix(a, C.pose('dpd' + W, 0, b, f), x); C.pose('dlg' + W, 0, c, f); C.mix(c, C.pose('dpg' + W, 0, b, f), x); C.mix(a, c, y); }

  /** W biegu góra jedzie na biegnących nogach: klatka pochyla się w stronę ruchu, pracuje w rytmie kroków i nie odkręca się za daleko od bioder. */
  carry(o, mode, look) {
    const { P, C } = this, v = P.vel, sp = Math.hypot(v.x, v.z), run = mode === 'bieg' || mode === 'zwrot' ? Math.min(1, sp / 9.5) : 0;
    A.set(0, 0, -1).applyQuaternion(o.piers); const d = wrap(Math.atan2(-A.x, -A.z) - (C.hip.x - P.face)), far = d - clamp(d, -TWIST, TWIST); if (far) o.piers.premultiply(QA.setFromAxisAngle(Y, -far));
    if (run) { const w = 2 * PI * C.ph; A.set(v.z / sp, 0, -v.x / sp).applyAxisAngle(Y, -P.face); o.piers.premultiply(QA.setFromAxisAngle(A, (.15 + .03 * Math.cos(2 * w - 2)) * run)).multiply(QB.setFromAxisAngle(Y, .07 * Math.cos(w) * run)); }
    o.kreg1.copy(o.miednica).slerp(o.piers, .30); o.kreg2.copy(o.miednica).slerp(o.piers, .66);
  }
}
