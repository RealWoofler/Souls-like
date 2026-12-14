/**
 * Bot do sprawdzania uczciwości i trudności. W konsoli gry:
 *   const bot = await import('/testy/bot.js');
 *   bot.fair('rake', 2)   ile razy na 60 prób atak trafił kogoś, kto tylko chodzi i skacze
 *   bot.fights()          pełne walki dla graczy o różnym refleksie
 * Widzi to samo co gracz: znaczniki na ziemi, fale i kule, z opóźnieniem reakcji `react` (w sekundach).
 */
const G = window.__game, DT = 1 / 60;
let zones = [];
const telegraph = G.fx.telegraph;
G.fx.telegraph = function (p, o) {
  const e = telegraph.call(this, p, o);
  // zielone i niebieskie znaczniki należą do gracza
  if (!o.color || o.color[0] > o.color[1]) zones.push({ e, ...o, r: o.r || 0, born: G.time, end: G.time + (o.dur || 1) });
  return e;
};

const danger = (z, x, y) => {
  const m = z.e.obj.position, dx = x - m.x, dz = y - m.z;
  if (z.r) { const d = Math.hypot(dx, dz); return d < z.r + .5 && d > z.r * (z.inner || 0) - .5; }
  const a = z.e.obj.rotation.y, along = dx * Math.sin(a) + dz * Math.cos(a), side = dx * Math.cos(a) - dz * Math.sin(a);
  return along > -.5 && along < z.len + .5 && Math.abs(side) < z.w / 2 + .45;
};

const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
function steer(react, t) {
  const { player: p, boss: b, input: I, orbs } = G, now = G.time;
  zones = zones.filter((z) => z.end > now - .02);
  const seen = zones.filter((z) => now - z.born > react);
  KEYS.forEach((k) => I.held.delete(k));
  const bad = (x, z) => {
    let s = seen.some((q) => danger(q, x, z)) ? 10 : 0;
    if (Math.hypot(x, z) > 28) s += 5;
    for (const o of orbs.list) { const d = Math.hypot(o.p.x + o.v.x * .25 - x, o.p.z + o.v.z * .25 - z); if (d < 2) s += 2 - d; }
    return s;
  };
  let best = null, score = bad(p.pos.x, p.pos.z);
  if (score > .05) {
    for (let i = 0; i < 16; i++) for (const r of [1.2, 2.5, 4, 7, 11]) {
      const x = p.pos.x + Math.sin(i / 16 * 6.283) * r, z = p.pos.z + Math.cos(i / 16 * 6.283) * r, s = bad(x, z) + r * .05;
      if (s < score) { score = s; best = [x - p.pos.x, z - p.pos.z]; }
    }
  }
  const tx = b.pos.x - p.pos.x, tz = b.pos.z - p.pos.z, d = Math.hypot(tx, tz) || 1;
  if (!best) { // spokojnie: krąży wokół bossa w średniej odległości
    const q = Math.floor(t / 2.3) % 2 ? 1 : -1, pull = d > 17 ? 1 : d < 11 ? -1 : 0;
    best = [tz / d * q + tx / d * pull, -tx / d * q + tz / d * pull];
    const s = G.shards.list.find((q) => q.t > .6 && Math.hypot(q.to.x - p.pos.x, q.to.z - p.pos.z) < 9 && bad(q.to.x, q.to.z) < .05);
    if (s) best = [s.to.x - p.pos.x, s.to.z - p.pos.z]; // po drodze zbiera odłamki
    if (seen.length && bad(p.pos.x + best[0], p.pos.z + best[1]) > score) best = [0, 0];
  }
  const s = Math.sin(G.yaw), c = Math.cos(G.yaw), f = -s * best[0] - c * best[1], r = c * best[0] - s * best[1], n = Math.hypot(f, r);
  if (n > .1) { if (f / n > .38) I.held.add('KeyW'); if (f / n < -.38) I.held.add('KeyS'); if (r / n > .38) I.held.add('KeyD'); if (r / n < -.38) I.held.add('KeyA'); }
  // skok nad falą i nad promieniem; refleks decyduje, jak często wychodzi
  for (const w of b.waves) {
    const wx = p.pos.x - w.x, wz = p.pos.z - w.z, far = Math.hypot(wx, wz) || 1, gap = far - w.r;
    const eta = gap / Math.max(3, 15.5 - (p.vel.x * wx + p.vel.z * wz) / far) + Math.max(0, w.hold || 0);
    if (gap < 0 || eta > .35) continue;
    w.ok ??= Math.random() > react * .5;
    if (w.ok && eta > .08) I.fresh.add('Space');
  }
  if (b.beam) for (let i = 0; i < b.phase; i++) {
    const a = b.beam.rotation.y + i / b.phase * 6.283, diff = Math.atan2(Math.sin(Math.atan2(-tx, -tz) - a), Math.cos(Math.atan2(-tx, -tz) - a));
    if (Math.abs(diff) * d < 4.5 && p.grounded && Math.random() > react * 1.2) I.fresh.add('Space');
  }
  if (p.held && Math.random() < .12) I.fresh.add('Space');
}

function begin(phase) {
  G.reset(); G.state = 'playing'; zones = [];
  G.boss.phase = phase;
  if (phase > 1) G.arena.setPhase(phase);
}

export function fair(name, phase = 1, n = 60, react = .3) {
  let hits = 0, dmg = 0;
  for (let i = 0; i < n; i++) {
    begin(phase);
    const a = Math.random() * 7, r = 7 + Math.random() * 16, p = G.player;
    p.pos.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    G.boss.harassT = 99; G.boss.combo = 99; G.boss.start(name);
    const b = G.boss;
    for (let t = 0; t < 14 && b.last === name && b.script; t += DT) {
      G.yaw = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
      steer(react, t); G.step(DT);
    }
    if (p.hp < 100) hits++;
    dmg += 100 - p.hp;
  }
  G.reset(); G.state = 'menu';
  return `${name} f${phase}: trafiony ${hits}/${n}, śr. ${(dmg / n).toFixed(1)} obrażeń`;
}

/** Pełna walka. sloppy = jak często psuje strzały i spóźnia się z kliknięciami. */
export function fight(react, sloppy, log = {}) {
  begin(1);
  const { player: p, boss: b, input: I, spells, ult } = G, lessons = [];
  let t = 0, release = .6, clicked = 0, got = 0, row = 0;
  for (; t < 300 && p.hp > 0 && b.hp > 0; t += DT) {
    if (ult.active) {
      I.fire = false; KEYS.forEach((k) => I.held.delete(k));
      if (ult.mode === 'combo' || ult.mode === 'last') { if (ult.beat < .4) clicked = 0; else if (ult.beat > .78 && !ult.used && !clicked) { clicked = 1; if (Math.random() > sloppy) I.fresh.add(ult.red ? 'Mouse2' : 'Mouse0'); } }
      G.step(DT); continue;
    }
    const tx = b.pos.x - p.pos.x, tz = b.pos.z - p.pos.z;
    G.yaw = Math.atan2(-tx, -tz); G.pitch = Math.atan2(b.center.y - 2.9, Math.hypot(tx, tz) + 6.8);
    steer(react, t);
    if (ult.charge >= 100) I.fresh.add('KeyX');
    if (!b.guarding || Math.random() < .03) for (const k of ['KeyQ', 'KeyE', 'KeyR']) if (Math.random() < .02) I.fresh.add(k);
    if (b.guarding && Math.random() < .05) I.fresh.add('KeyQ');
    if (spells.charge >= release) { I.fire = false; release = Math.random() < sloppy ? .3 + Math.random() * .7 : .6; } else I.fire = !(b.guarding && Math.random() > sloppy);
    const hp = p.hp, last = b.last; G.step(DT); if (G.shards.row > row) got += G.shards.row - row; row = G.shards.row;
    if (p.hp < hp) log[last] = (log[last] || 0) + hp - p.hp;
    if (b.lesson && lessons.at(-1) !== b.lesson) lessons.push(b.lesson);
  }
  I.held.clear(); I.fire = false;
  return { won: b.hp <= 0, t: Math.round(t), hp: Math.round(p.hp), phase: b.phase, lessons, shards: got };
}

export function fights(n = 12, players = { słaby: [.55, .45], średni: [.38, .25], dobry: [.25, .08] }) {
  const out = {};
  for (const [name, [react, sloppy]] of Object.entries(players)) {
    const log = {}, r = Array.from({ length: n }, () => fight(react, sloppy, log));
    out[name] = {
      wygrane: `${r.filter((x) => x.won).length}/${n}`, czas: r.map((x) => x.t).join(), hp: r.map((x) => x.hp).join(),
      padł_w_fazie: r.filter((x) => !x.won).map((x) => x.phase).join(), nauki: r.flatMap((x) => x.lessons).join(),
      obrażenia: Object.entries(log).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${Math.round(v / n)}`).join(' '),
    };
  }
  G.reset(); G.state = 'menu';
  return out;
}

/** Skąd bierze się trudność: czas ataków i ogłuszeń, źródła obrażeń, trafienia i leczenie. Np. bot.measure(.25, .08, 2) */
export function measure(react, sloppy, n = 2) {
  const { player: p, boss: b, ult } = G, own = [[b, 'hurt'], [p, 'heal'], [p, 'hurt'], [ult, 'go'], [G, 'step']].map(([o, k]) => [o, k, Object.hasOwn(o, k), o[k]]);
  const [bh, heal, ph, go, step] = own.map((x) => x[3]), out = [];
  let S;
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  b.hurt = (d, at, o = {}) => { const h = b.hp, st = b.stunned; bh.call(b, d, at, o); add(S.dmg, o.source === 'ult' ? 'super' : o.bolt ? 'strzały' : o.source === 'combo' ? 'łączenia' : 'spelle', h - b.hp); if (st) add(S.dmg, 'w tym ogłuszony', h - b.hp); };
  p.heal = (x) => { const h = p.hp; heal.call(p, x); S.heal += p.hp - h; };
  p.hurt = (d, f, q) => { const r = ph.call(p, d, f, q); if (r === true) { S.hits++; add(S.by, b.last, d); } return r; };
  ult.go = (m) => { if (m === 'cut') S.supers++; return go.call(ult, m); };
  G.step = (dt) => { step(dt); const k = ult.active ? 'super' : b.stunned ? 'ogłuszony' : ['rest', 'transition', 'stagger', null].includes(b.last) || !b.script ? 'przerwy' : 'atakuje'; add(S.time, k, dt); add(S.phase, b.phase, dt); if (k === 'atakuje' && b.script !== S.was) { S.was = b.script; S.attacks++; } };
  for (let i = 0; i < n; i++) {
    S = { dmg: {}, by: {}, time: {}, phase: {}, heal: 0, hits: 0, supers: 0, attacks: 0 };
    const r = fight(react, sloppy); delete S.was;
    out.push(JSON.stringify({ ...r, ...S }, (k, v) => (typeof v === 'number' ? Math.round(v) : v)));
  }
  for (const [o, k, was, f] of own) if (was) o[k] = f; else delete o[k];
  G.reset(); G.state = 'menu';
  return out.join('\n');
}

/** Krótkie podsumowanie n walk: wynik, życie na koniec, czas. */
export function quick(react, sloppy, n = 3) {
  const o = Array.from({ length: n }, () => { const r = fight(react, sloppy); return (r.won ? 'W' : 'L' + r.phase) + r.hp + '/' + r.t + 's'; });
  G.reset(); G.state = 'menu'; return o.join(' ');
}

const DIRS = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']];
/** Czy wśród kul zawsze jest przejście: planuje marsz 2,4 s do przodu (bez zrywu i tarczy). Zwraca trafienia na wersję ataku. */
export function path(name, phase = 3, n = 10) {
  const { player: p, boss: b, input: I, orbs } = G, out = {}, hurt = p.hurt;
  let hits = 0;
  p.hurt = function (...a) { const r = hurt.apply(this, a); if (r === true) hits++; return r; };
  for (let i = 0; i < n; i++) {
    begin(phase); hits = 0;
    const a0 = Math.random() * 7, r0 = 9 + Math.random() * 12;
    p.pos.set(Math.sin(a0) * r0, 0, Math.cos(a0) * r0);
    b.harassT = 99; b.combo = 99; b.feints = 0; b.start(name); b.duet = null;
    for (let t = 0, f = 0; t < 22 && b.last === name && (b.script || orbs.list.length); t += DT, f++) {
      if (!b.script) b.idle = 9;
      G.yaw = 0;
      if (f % 4 === 0) {
        const near = orbs.list.filter((o) => Math.hypot(o.p.x - p.pos.x, o.p.z - p.pos.z) < 48);
        let best = null, score = -1e9;
        for (let d = -1; d < 8; d++) for (const hold of d < 0 ? [0] : [.15, .4, .7, 1, 1.4]) {
          const vx = d < 0 ? 0 : Math.sin(d * Math.PI / 4) * 9.5, vz = d < 0 ? 0 : -Math.cos(d * Math.PI / 4) * 9.5;
          let safe = 2.4, room = 3;
          for (let q = .05; q < 2.4 && safe === 2.4; q += .05) {
            const m = Math.min(q, hold), x = p.pos.x + vx * m, z = p.pos.z + vz * m;
            if (Math.hypot(x, z) > 28) { safe = q; break; }
            if (Math.hypot(x - b.pos.x, z - b.pos.z) < 5) { safe = q; break; }
            for (const o of near) { const c = Math.hypot(o.p.x + o.v.x * q - x, o.p.z + o.v.z * q - z); if (c < 1.05) { safe = q; break; } room = Math.min(room, c); }
          }
          const s = safe * 10 + room - hold * .3;
          if (s > score) { score = s; best = d; }
        }
        KEYS.forEach((k) => I.held.delete(k)); if (best >= 0) DIRS[best].forEach((k) => I.held.add(k));
      }
      G.step(DT);
    }
    const k = b.past[name] ?? name, o = out[k] ??= { prób: 0, trafień: 0 };
    o.prób++; o.trafień += hits;
  }
  delete p.hurt; KEYS.forEach((k) => I.held.delete(k)); G.reset(); G.state = 'menu';
  return `${name}: ${JSON.stringify(out)}`;
}
