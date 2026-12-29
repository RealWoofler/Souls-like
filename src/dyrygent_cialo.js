/**
 * Szkielet i skóra Dyrygenta: miednica, talia, klatka, barki, łokcie, nadgarstki, kolana i palce stóp.
 * Skórę mają frak, rękawy, spodnie i buty; metronom, głowa, piszczałki, naramienniki, dłonie i batuta siedzą sztywno na kości.
 * Dzisiejsze ciało to osobne części ustawiane co klatkę wprost w układzie modelu, więc wagi liczą się przy wczytaniu, a nie w Blenderze:
 * siatki są małe, a nowy plik modelu nie jest potrzebny. Gotowa poza wraca do tych samych części (J), dlatego batuta, smuga,
 * metronom, powidoki, widma i cień działają bez zmian.
 */
import * as THREE from 'three';
import { avoid } from './dyrygent_ruch.js?v=87786119';
const { clamp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const DOWN = V(0, -1, 0), FRONT = V(0, 0, 1), ONE = V(1, 1, 1);
export const UARM = 3, FARM = 3, THIGH = 4.2, SHIN = 4.3, LEG = THIGH + SHIN;
const TALIA = 1.0, KLATKA = 2.1, BARK = V(.45, 4.55, 0), RAMIE = V(1.9, 4.75, .05), PALCE = V(0, -.35, 1.25);
const SIDES = [['R', -1], ['L', 1]], BONES = ['miednica', 'talia', 'klatka'];
for (const [s] of SIDES) BONES.push(`bark${s}`, `uarm${s}`, `lok${s}`, `farm${s}`, `thigh${s}`, `kol${s}`, `shin${s}`, `foot${s}`, `pal${s}`);
const ID = Object.fromEntries(BONES.map((k, i) => [k, i]));

/** Najkrótszy obrót z a do b jako wektor (oś razy kąt). */
export const turnOf = (q, out = V()) => { const w = q.w < 0 ? -1 : 1, s = Math.hypot(q.x, q.y, q.z); if (s < 1e-6) return out.set(0, 0, 0); return out.set(q.x, q.y, q.z).multiplyScalar(w * 2 * Math.atan2(s, Math.abs(q.w)) / s); };
export const fromTurn = (v, out = Q()) => { const a = v.length(); return a < 1e-6 ? out.identity() : out.setFromAxisAngle(v.clone().divideScalar(a), a); };

/** Wagi: gdzie wierzchołek (w układzie swojej części) należy do których kości. Zwraca [[kość, waga], ...]. */
const between = (a, h, b, t) => (t < .5 ? [[a, 1 - 2 * t], [h, 2 * t]] : [[h, 2 - 2 * t], [b, 2 * t - 1]]);
const WEIGHT = {
  torso(p, s, top) {
    if (top) return [['klatka', 1]]; // piszczałki i kołnierz
    const lo = smooth((p.y - .1) / 1.5), hi = smooth((p.y - 1.5) / 1.7), sh = .85 * smooth((Math.abs(p.x) - .85) / .75) * smooth((p.y - 3.4) / .9) * (1 - smooth((p.y - 5.2) / .5));
    return [['miednica', 1 - lo], ['talia', lo * (1 - hi)], ['klatka', lo * hi * (1 - sh)], [p.x < 0 ? 'barkR' : 'barkL', lo * hi * sh]];
  },
  uarm: (p, s) => between(`uarm${s}`, `lok${s}`, `farm${s}`, smooth((-p.y - 3 + .75) / 1.5)),
  farm: (p, s) => between(`uarm${s}`, `lok${s}`, `farm${s}`, smooth((-p.y + .75) / 1.5)),
  thigh: (p, s) => between(`thigh${s}`, `kol${s}`, `shin${s}`, smooth((-p.y - 4.2 + .8) / 1.6)),
  shin: (p, s) => between(`thigh${s}`, `kol${s}`, `shin${s}`, smooth((-p.y + .8) / 1.6)),
  foot: (p, s) => { const k = smooth((p.z - .85) / .8); return [[`foot${s}`, 1 - k], [`pal${s}`, k]]; },
};
const ORIGIN = (key, x) => ({ torso: V(), uarm: V(x * 1.9, 4.75, .05), farm: V(x * 1.9, 1.75, .05), thigh: V(x * .5, -.1, 0), shin: V(x * .5, -4.3, 0), foot: V(x * .5, -8.6, 0) })[key];

/** Kawałki siatki, które się ze sobą nie stykają (guziki, sznury, klamry): małe zostają sztywne, żeby się nie rozciągały. */
const wyspy = new WeakMap(); // liczone raz na siatkę
export function islands(geo) { let o = wyspy.get(geo); if (!o) wyspy.set(geo, o = policzWyspy(geo)); return o; }
function policzWyspy(geo) {
  const p = geo.attributes.position, n = p.count, up = Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`, j = seen.get(k); if (j === undefined) seen.set(k, i); else up[find(i)] = find(j); }
  const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const a = find(ix[i]); up[find(ix[i + 1])] = a; up[find(ix[i + 2])] = a; }
  const box = new Map(), v = V(); for (let i = 0; i < n; i++) { const r = find(i); if (!box.has(r)) box.set(r, new THREE.Box3()); box.get(r).expandByPoint(v.fromBufferAttribute(p, i)); } return (i) => box.get(find(i));
}
function skin(geo, key, s, x) {
  const g = geo.clone(), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), at = islands(geo), o = ORIGIN(key, x), v = V(), c = V(), z = V();
  for (let i = 0; i < n; i++) {
    const b = at(i); v.fromBufferAttribute(p, i); b.getSize(z); b.getCenter(c); const small = z.length() < 1.3, knee = key === 'shin' && b.max.y > .3 && z.y < 1.7; let w = knee ? [[`kol${s}`, 1]] : WEIGHT[key](small ? c : v, s, b.max.y > 5.75);
    w = w.filter((q) => q[1] > .001).sort((a, q) => q[1] - a[1]).slice(0, 4); const sum = w.reduce((a, q) => a + q[1], 0); w.forEach(([k, q], j) => { si[i * 4 + j] = ID[k]; sw[i * 4 + j] = q / sum; }); p.setXYZ(i, v.x + o.x, v.y + o.y, v.z + o.z);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}

export class Cialo {
  /** skora = false: same stawy, bez siatki (cień rysuje się z gotowych brył). */
  constructor(o, skora = true) {
    this.o = o; const { J, rig } = o, bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.sk = new THREE.Skeleton(bones, bones.map(M4)); this.sk.update = () => {}; this.sk.computeBoneTexture(); this.group = new THREE.Group(); this.group.visible = false; this.hard = [];
    if (skora) for (const key of ['torso', 'uarm', 'farm', 'thigh', 'shin', 'foot']) for (const [s, x] of key === 'torso' ? [['', 0]] : SIDES) for (const m of J[key + s].children) {
      if (!m.isMesh || m === o.halo?.m) continue; const q = new THREE.SkinnedMesh(skin(m.geometry, key, s, x), m.material); q.bindMode = THREE.DetachedBindMode; q.bind(this.sk, M4()); q.frustumCulled = false; q.castShadow = m.castShadow; this.group.add(q); this.hard.push(m);
    }
    if (skora) rig.add(this.group); this.saved = new Map(); this.on = false; this.trans = {}; this.staw = {}; this.dt = 0; for (const [s, x] of SIDES) { this[`bark${s}`] = Q(); this[`o${s}`] = V(x * RAMIE.x, RAMIE.y, RAMIE.z); }
  }
  /** Skóra zamiast sztywnych części. Części zostają na miejscu, tylko się nie rysują, bo z nich czytają kopie. */
  show(on) { if (this.on === on) return; this.on = on; this.group.visible = on; for (const m of this.hard) if (on) m.layers.disableAll(); else m.layers.set(0); }

  /** Pozę starego układu trzeba przywrócić przed jego następną klatką, bo liczy ją od poprzedniej. */
  before() { for (const [g, s] of this.saved) { g.position.copy(s[0]); g.quaternion.copy(s[1]); } }
  keep() { const { J } = this.o; for (const k in J) { let s = this.saved.get(J[k]); if (!s) this.saved.set(J[k], s = [V(), Q()]); s[0].copy(J[k].position); s[1].copy(J[k].quaternion); } }

  /** Poza starego układu w tych samych sterach, których używa nowy. */
  read() {
    const { J } = this.o, T = J.torso, inv = T.quaternion.clone().invert(), loc = (p) => p.clone().sub(T.position).applyQuaternion(inv), c = { P: T.position.clone(), Qc: T.quaternion.clone(), Qh: Q().setFromAxisAngle(V(0, 1, 0), this.o.now.r[0] * .6), H: T.quaternion.clone().multiply(J.head.quaternion), foot: {} };
    for (const [s] of SIDES) {
      c[`h${s}`] = loc(J[`hand${s}`].position); const a = J[`uarm${s}`].position, e = J[`farm${s}`].position, u = J[`hand${s}`].position.clone().sub(a).normalize(), k = e.clone().sub(a); k.addScaledVector(u, -k.dot(u)); c[`e${s}`] = (k.length() > .05 ? k.normalize() : V(0, 0, -1).applyQuaternion(T.quaternion)).applyQuaternion(inv);
      c[`b${s}`] = FRONT.clone().applyQuaternion((s === 'R' ? J.baton : J.batonL).quaternion).applyQuaternion(inv); const f = J[`foot${s}`], r = new THREE.Euler().setFromQuaternion(f.quaternion, 'YXZ'); c.foot[s] = { p: f.position.clone(), yaw: r.y, up: r.x, pal: 0 };
      const h = J[`thigh${s}`].position, kn = J[`shin${s}`].position, d = f.position.clone().sub(h).normalize(), w = kn.clone().sub(h); w.addScaledVector(d, -w.dot(d)); c[`k${s}`] = w.length() > .05 ? w.normalize() : V(0, 0, 1);
    } return c;
  }

  /** Kręgosłup: gdzie leży początek tułowia przy danej miednicy i klatce. n = 0: jak dawniej, tułów jest jedną bryłą. */
  spine(P, Qh, Qc, n = 1) {
    const Qw = Qh.clone().slerp(Qc, .5), waist = P.clone().add(V(0, TALIA, 0).applyQuaternion(Qh)), ribs = waist.clone().add(V(0, KLATKA - TALIA, 0).applyQuaternion(Qw)), at = ribs.clone().sub(V(0, KLATKA, 0).applyQuaternion(Qc));
    return { Qw, waist: waist.sub(V(0, TALIA, 0).applyQuaternion(Qw)), T: P.clone().lerp(at, n) };
  }

  /** Dwie kości zgięte w stawie. Zwraca [staw, koniec]. */
  joint(a, to, l1, l2, pole, k = null, R = null) {
    const d = to.clone().sub(a), len = clamp(d.length(), .6, (l1 + l2) * .997), u = d.normalize(), q = (len * len + l1 * l1 - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), side = pole.clone().addScaledVector(u, -pole.dot(u)); if (side.lengthSq() < 1e-6) side.set(0, 0, -1); side.normalize();
    if (k) { // staw nie przeskakuje na drugą stronę w jednej klatce: przechodzi dookoła kończyny. Pamięta się go w układzie tułowia (ręka) albo bioder (noga).
      const m = this.staw[k], inv = R.clone().invert(); if (m && this.dt) {
        const w = m.clone().applyQuaternion(R); w.addScaledVector(u, -w.dot(u)); if (w.lengthSq() > 1e-4) { w.normalize(); const kat = Math.atan2(w.clone().cross(side).dot(u), clamp(w.dot(side), -1, 1)), krok = clamp(kat * (1 - Math.exp(-60 * this.dt)), -24 * this.dt, 24 * this.dt); if (Math.abs(kat) > .02) side.copy(w).applyAxisAngle(u, krok); }
      } this.staw[k] = side.clone().applyQuaternion(inv);
    }
    return [a.clone().addScaledVector(u, q).addScaledVector(side, h), a.clone().addScaledVector(u, len)];
  }
  /** Obrót kości ze stanu spoczynku `rest` tak, żeby wskazywała `dir`; skręt idzie po rodzicu. */
  aim(rest, dir) { const now = DOWN.clone().applyQuaternion(rest); return Q().setFromUnitVectors(now, dir).multiply(rest); }

  /** Ustawia wszystko ze sterów c. n: 0 = stary układ, 1 = nowy (przejście prowadzi taniec). */
  write(c, n) {
    const { J } = this.o, { P, Qh, Qc } = c;
    { let low = 0; for (const [s, x] of SIDES) { const f = c.foot[s], hip = P.clone().add(V(x * .5, -.1, 0).applyQuaternion(Qh)), h = Math.hypot(f.p.x - hip.x, f.p.z - hip.z), most = LEG * .985; if (f.down) low = Math.max(low, Math.min(1.8, hip.y - f.p.y - Math.sqrt(Math.max(0, most * most - h * h))) * (1 - smooth((h - most) / 1.5))); } const { dt } = this, was = this.low ?? 0; if (!dt) { this.low = low; this.lowV = 0; } else { const om = low > was ? 28 : 9, ex = Math.exp(-om * dt), x = was - low, m = ((this.lowV ?? 0) + om * x) * dt; this.lowV = ((this.lowV ?? 0) - om * m) * ex; this.low = low + (x + m) * ex; } P.y -= this.low * n; } // gdy stopa stoi daleko, miednica schodzi niżej, zamiast odrywać stopę; podnosi się wolno, więc nie podskakuje przy każdym kroku
    const { Qw, waist, T } = this.spine(P, Qh, Qc, n), Ti = Qc.clone().invert(); J.torso.position.copy(T); J.torso.quaternion.copy(Qc); J.head.quaternion.copy(Ti).multiply(c.H);
    const Hq = Q().copy(Ti).multiply(c.H), spots = [[V(0, 1.4, 0), 1.9], [V(0, 3.3, 0), 1.7]].map(([v, r]) => [v.applyQuaternion(Hq).add(J.head.position).applyQuaternion(Qc).add(T), r]).concat([[V(0, 3.4, 0), 1.35], [V(0, 1.4, 0), 1.1]].map(([v, r]) => [v.applyQuaternion(Qc).add(T), r])); // batuta omija głowę i pierś
    const put = (k, p, q, o) => { const m = this.trans[k] ??= M4(); m.compose(p, q, ONE); if (o) m.multiply(M4().makeTranslation(-o.x, -o.y, -o.z)); m.toArray(this.sk.boneMatrices, ID[k] * 16); };
    put('miednica', P, Qc.clone().slerp(Qh, n)); put('talia', T.clone().lerp(waist, n), Qc.clone().slerp(Qw, n)); put('klatka', T, Qc);
    for (const [s, x] of SIDES) {
      const sh0 = this[`o${s}`], to = c[`h${s}`], d = to.clone().sub(sh0), far = d.length(); d.divideScalar(far || 1); const reach = smooth((far - 3) / 3); // bark idzie za ręką: w górę, do przodu i w tył
      const lift = n * (.42 * smooth((d.y + .1) / 1.1) * (.5 + .5 * reach) - .10 * smooth(-d.y)), fwd = n * .5 * d.z * reach, B = Q().setFromEuler(new THREE.Euler(0, -x * fwd, x * lift)), piv = V(x * BARK.x, BARK.y, BARK.z), loc = sh0.clone().sub(piv).applyQuaternion(B).add(piv), epo = J[`epo${s}`]; epo.position.copy(loc);
      put(`bark${s}`, piv.clone().applyQuaternion(Qc).add(T), Qc.clone().multiply(B), piv);
      const a = loc.clone().applyQuaternion(Qc).add(T), end = to.clone().applyQuaternion(Qc).add(T), pole = c[`e${s}`].clone().applyQuaternion(Qc), [el, wr] = this.joint(a, end, UARM, FARM, pole, `e${s}`, Qc), du = el.clone().sub(a).normalize(), df = wr.clone().sub(el).normalize();
      const old = (k, dir) => { const q = this.saved.get(J[k + s])[1]; return this.aim(q, dir); }; // skręt rękawa przechodzi płynnie ze starego
      const qu = old('uarm', du).slerp(this.aim(Qc, du), n), qf0 = old('farm', df).slerp(this.aim(this.aim(Qc, du), df), n);
      { const e = DOWN.clone().applyQuaternion(qu).applyQuaternion(Ti); epo.quaternion.setFromUnitVectors(DOWN, e).slerp(Q(), .62).premultiply(Q().slerp(B, .7)); }
      // nadgarstek: rękojeść leży w pięści, a otwarta dłoń spóźnia się za ręką
      const b = c[`b${s}`].clone().applyQuaternion(Qc).normalize(), fist = s === 'R'; let qh; if (fist) {
        const f = df.clone().addScaledVector(b, -df.dot(b) * .999), l = f.length(); const fing = l > .02 ? f.divideScalar(l) : pole.clone().addScaledVector(b, -pole.dot(b)).normalize(), X = b.clone().negate(), Y = fing.clone().negate(), Z = X.clone().cross(Y).normalize(); Y.copy(Z).cross(X); qh = Q().setFromRotationMatrix(M4().makeBasis(X, Y, Z));
        const bent = DOWN.clone().applyQuaternion(qh), a1 = bent.angleTo(df); if (a1 > .75) qh.premultiply(Q().slerp(Q().setFromUnitVectors(bent, df), 1 - .75 / a1));
      } else { const w = c.flop ?? V(), dir = df.clone().add(w).normalize(); qh = Q().setFromUnitVectors(df, dir).multiply(qf0); }
      const tw = qh.clone().premultiply(Q().setFromUnitVectors(DOWN.clone().applyQuaternion(qh), df)), qf = qf0.clone().slerp(tw, .55 * n); qh = qf0.clone().slerp(qh, n); // przedramię skręca się razem z dłonią
      put(`uarm${s}`, a, qu, ORIGIN('uarm', x)); put(`farm${s}`, el, qf, ORIGIN('farm', x)); put(`lok${s}`, el, qu.clone().slerp(qf, .5), ORIGIN('farm', x));
      const g = (k, p, q) => { J[k + s].position.copy(p); J[k + s].quaternion.copy(q); }; g('uarm', a, qu); g('farm', el, qf); g('hand', wr, qh);
      const bat = s === 'R' ? J.baton : J.batonL; bat.position.copy(DOWN).multiplyScalar(.75).applyQuaternion(qh).add(wr); avoid(bat.position, b, spots); bat.quaternion.setFromUnitVectors(FRONT, b);

      const f = c.foot[s], hip = P.clone().add(V(x * .5, -.1, 0).applyQuaternion(Qh)), [kn, an] = this.joint(hip, f.p, THIGH, SHIN, c[`k${s}`], `k${s}`, Q()), dt = kn.clone().sub(hip).normalize(), ds = an.clone().sub(kn).normalize();
      const rest = Q().setFromAxisAngle(V(0, 1, 0), f.yaw * .6), qt = old('thigh', dt).slerp(this.aim(Qh, dt), n), qs = old('shin', ds).slerp(this.aim(rest, ds), n), qo = Q().setFromEuler(new THREE.Euler(f.up, f.yaw, 0, 'YXZ'));
      put(`thigh${s}`, hip, qt, ORIGIN('thigh', x)); put(`shin${s}`, kn, qs, ORIGIN('shin', x)); put(`kol${s}`, kn, qt.clone().slerp(qs, .5), ORIGIN('shin', x)); g('thigh', hip, qt); g('shin', kn, qs); g('foot', an, qo);
      put(`foot${s}`, an, qo, ORIGIN('foot', x)); const pv = PALCE.clone().add(ORIGIN('foot', x)); put(`pal${s}`, PALCE.clone().applyQuaternion(qo).add(an), qo.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -f.pal)), pv);
    }
    this.sk.boneTexture.needsUpdate = true;
  }
  /** Stary układ na nowej skórze: każda część zostaje sztywna, wygląda więc dokładnie tak jak dotąd. */
  plain() {
    const { J } = this.o, put = (k, g, o) => { M4().compose(g.position, g.quaternion, ONE).multiply(M4().makeTranslation(-o.x, -o.y, -o.z)).toArray(this.sk.boneMatrices, ID[k] * 16); }, mid = Q(), half = { position: null, quaternion: mid };
    for (const k of ['miednica', 'talia', 'klatka', 'barkR', 'barkL']) put(k, J.torso, ORIGIN('torso', 0));
    for (const [s, x] of SIDES) {
      J[`epo${s}`].position.copy(this[`o${s}`]); for (const k of ['uarm', 'farm', 'thigh', 'shin', 'foot']) put(k + s, J[k + s], ORIGIN(k, x)); put(`pal${s}`, J[`foot${s}`], ORIGIN('foot', x));
      half.position = J[`farm${s}`].position; mid.copy(J[`uarm${s}`].quaternion).slerp(J[`farm${s}`].quaternion, .5); put(`lok${s}`, half, ORIGIN('farm', x)); half.position = J[`shin${s}`].position; mid.copy(J[`thigh${s}`].quaternion).slerp(J[`shin${s}`].quaternion, .5); put(`kol${s}`, half, ORIGIN('shin', x));
    }
    this.sk.boneTexture.needsUpdate = true;
  }
}
