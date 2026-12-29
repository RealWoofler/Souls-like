/**
 * Szkielet i skóra Króla: miednica, talia, klatka, barki, łokcie, nadgarstki, kolana i palce stóp. Jedna klasa dla wszystkich trzech postaci
 * (wymiary bierze z tablicy RIG w krol.js). Kolczuga zgina się w stawach, a każda blacha siedzi w całości na jednej kości,
 * więc metal się nie rozciąga: płyty rozsuwają się, a spod nich widać kolczugę. Rysy, odłamki i złote obrzeża jadą z tą blachą, na której leżą.
 * Skóra powstaje przy wczytaniu z dotychczasowych części. Poza wraca do tych samych części (J), dlatego smuga, pasy spódnicy, przemiana i aura działają bez zmian.
 */
import * as THREE from 'three';
const { clamp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), E = (...a) => new THREE.Euler(...a);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const DOWN = V(0, -1, 0), FRONT = V(0, 0, 1), ONE = V(1, 1, 1), THIGH = 4.2, SHIN = 4.3, LEG = THIGH + SHIN, TALIA = 1.0, KLATKA = 2.1, PALCE = V(0, -.35, 1.25), KORAL = [0, 3.2, .4]; // KORAL: punkt, wokół którego kołysze się koral na piersi Klatki
const SIDES = [['R', -1], ['L', 1]], BONES = ['miednica', 'talia', 'klatka', 'koral'], SKORA = ['torso', 'uarm', 'farm', 'thigh', 'shin', 'foot'];
for (const [s] of SIDES) BONES.push(`bark${s}`, `uarm${s}`, `lok${s}`, `farm${s}`, `thigh${s}`, `kol${s}`, `shin${s}`, `foot${s}`, `pal${s}`);
const ID = Object.fromEntries(BONES.map((k, i) => [k, i])), MIEKKIE = /^kolcz/, BLACHA = /^(stal|stalJ|zbroja)$/;

const between = (a, h, b, t) => (t < .5 ? [[a, 1 - 2 * t], [h, 2 * t]] : [[h, 2 - 2 * t], [b, 2 * t - 1]]);
/** Kolczuga: do których kości należy wierzchołek (w układzie swojej części). A to długość kości ramienia. */
const MIEKKO = {
  torso(p) {
    const lo = smooth((p.y - .1) / 1.4), hi = smooth((p.y - 1.4) / 1.5), sh = .7 * smooth((Math.abs(p.x) - .9) / .7) * smooth((p.y - 3.6) / .9) * (1 - smooth((p.y - 5.2) / .4));
    return [['miednica', 1 - lo], ['talia', lo * (1 - hi)], ['klatka', lo * hi * (1 - sh)], [p.x < 0 ? 'barkR' : 'barkL', lo * hi * sh]];
  },
  uarm: (p, s, A) => between(`uarm${s}`, `lok${s}`, `farm${s}`, smooth((-p.y - A + .7) / 1.4)), farm: (p, s) => between(`uarm${s}`, `lok${s}`, `farm${s}`, smooth((-p.y + .7) / 1.4)),
  thigh: (p, s) => between(`thigh${s}`, `kol${s}`, `shin${s}`, smooth((-p.y - THIGH + .8) / 1.6)), shin: (p, s) => between(`thigh${s}`, `kol${s}`, `shin${s}`, smooth((-p.y + .8) / 1.6)), foot: (p, s) => [[`foot${s}`, 1]],
};
/** Blacha: jedna kość dla całego kawałka, wybrana po jego środku. */
const SZTYWNO = {
  torso: (c, z) => (c.y < 1.15 ? 'miednica' : c.y < 2.25 && z.y < 1.6 ? 'talia' : 'klatka'),
  uarm: (c, z, s, A) => (-c.y > A - .45 ? `lok${s}` : `uarm${s}`), farm: (c, z, s) => (c.y > -.35 ? `lok${s}` : `farm${s}`),
  thigh: (c, z, s) => (c.y < -3.75 ? `kol${s}` : `thigh${s}`), shin: (c, z, s) => (c.y > -.3 ? `kol${s}` : `shin${s}`), foot: (c, z, s) => (c.z > 1.55 ? `pal${s}` : `foot${s}`),
};

/** Kawałki siatki, które się ze sobą nie stykają: dla każdego środek, wymiary i kilka punktów. */
const wyspy = new WeakMap(); // liczone raz na siatkę: ta sama służy lewej i prawej stronie
export function islands(geo) { let o = wyspy.get(geo); if (!o) wyspy.set(geo, o = policzWyspy(geo)); return o; }
function policzWyspy(geo) {
  const p = geo.attributes.position, n = p.count, up = Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), v = V(), out = new Map(), of = [];
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`, j = seen.get(k); if (j === undefined) seen.set(k, i); else up[find(i)] = find(j); }
  const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const a = find(ix[i]); up[find(ix[i + 1])] = a; up[find(ix[i + 2])] = a; }
  for (let i = 0; i < n; i++) { const r = find(i); let o = out.get(r); if (!o) out.set(r, o = { box: new THREE.Box3(), pts: [], n: 0 }); o.box.expandByPoint(v.fromBufferAttribute(p, i)); if (o.n++ % 17 === 0) o.pts.push(v.clone()); of.push(o); }
  for (const o of out.values()) { o.c = o.box.getCenter(V()); o.z = o.box.getSize(V()); } return { of, all: [...out.values()] };
}

/** Skleja siatki o tych samych atrybutach w jedną. */
function scal(L) {
  const g = new THREE.BufferGeometry(), ile = L.reduce((q, o) => q + o.attributes.position.count, 0), ix = []; let off = 0;
  for (const o of L) { const a = o.index?.array, c = o.attributes.position.count; if (a) for (let i = 0; i < a.length; i++) ix.push(a[i] + off); else for (let i = 0; i < c; i++) ix.push(i + off); off += c; }
  for (const k in L[0].attributes) { const A = L[0].attributes[k], T = A.array.constructor, out = new T(ile * A.itemSize); let at = 0; for (const o of L) { const b = o.attributes[k]; if (b) out.set(b.array.subarray(0, b.count * b.itemSize), at); at += o.attributes.position.count * A.itemSize; } g.setAttribute(k, new THREE.BufferAttribute(out, A.itemSize, A.normalized)); }
  g.setIndex(ix); for (const o of L) o.dispose(); return g;
}

export class Cialo {
  constructor(K, form, wym) {
    this.K = K; this.form = form; this.wym = wym; this.J = K.rigs[form].J; this.rig = K.rigs[form].rig; const { J } = this, bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.sk = new THREE.Skeleton(bones, bones.map(M4)); this.sk.update = () => {}; this.sk.computeBoneTexture(); this.group = new THREE.Group(); this.group.visible = false; this.hard = []; this.frozen = [];
    this.saved = new Map(); this.trans = {}; this.on = false; this.rece = {}; this.low = 0; this.fold = {}; this.lok = {}; this.bark = {}; for (const [s, x] of SIDES) this.bark[s] = V(x * wym.sh[0], wym.sh[1], wym.sh[2]);
    const name = (m) => K.matNames.get(m.material) ?? '', zlacz = new Map();
    for (const key of SKORA) for (const [s, x] of key === 'torso' ? [['', 0]] : SIDES) {
      const list = J[key + s].children.filter((m) => m.isMesh && K.matNames.has(m.material)), data = list.map((m) => ({ m, name: name(m), isl: islands(m.geometry) })), plates = [];
      for (const d of data) if (BLACHA.test(d.name)) for (const o of d.isl.all) { o.bone = SZTYWNO[key](o.c, o.z, s, wym.arm); plates.push(o); } // najpierw blachy, potem wszystko, co na nich leży
      for (const d of data) if (!BLACHA.test(d.name) && !MIEKKIE.test(d.name)) for (const o of d.isl.all) {
        const vote = new Map(); if (key !== 'torso' || d.name !== 'granat') for (const q of o.pts.slice(0, 9)) { let best = .55, b = null; for (const pl of plates) for (const w of pl.pts) { const l = w.distanceTo(q); if (l < best) { best = l; b = pl.bone; } } if (b) vote.set(b, (vote.get(b) ?? 0) + 1); }
        o.bone = [...vote].sort((a, b) => b[1] - a[1])[0]?.[0] ?? SZTYWNO[key](o.c, o.z, s, wym.arm); if (form === 'T' && key === 'torso' && d.name === 'koral' && o.bone === 'klatka') o.bone = 'koral'; // koral na piersi Klatki rusza się za nią z opóźnieniem
      }
      for (const { m, name: mat, isl } of data) {
        const g = m.geometry.clone(), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), o = this.origin(key, x), v = V();
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(p, i); let w = MIEKKIE.test(mat) ? MIEKKO[key](v, s, wym.arm) : [[isl.of[i].bone, 1]]; w = w.filter((q) => q[1] > .001).sort((a, q) => q[1] - a[1]).slice(0, 4);
          const sum = w.reduce((a, q) => a + q[1], 0); w.forEach(([k, q], j) => { si[i * 4 + j] = ID[k]; sw[i * 4 + j] = q / sum; }); p.setXYZ(i, v.x + o.x, v.y + o.y, v.z + o.z);
        }
        g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        const k = zlacz.get(m.material); if (k) k.g.push(g); else zlacz.set(m.material, { g: [g], mat, cien: m.castShadow }); this.hard.push(m);
      }
    }
    // jeden materiał to jedna siatka na całe ciało: kilka razy mniej rysowań, a wygląd ten sam
    for (const [m, k] of zlacz) { const q = new THREE.SkinnedMesh(scal(k.g), m); q.bindMode = THREE.DetachedBindMode; q.bind(this.sk, M4()); q.frustumCulled = false; q.castShadow = k.cien; this.group.add(q); K.rysy?.[k.mat]?.push(q); }
    this.rig.add(this.group);
  }
  /** Gdzie w pozie spoczynku leży początek części. */
  origin(key, x) { const { sh, arm } = this.wym; return { torso: V(), uarm: V(x * sh[0], sh[1], sh[2]), farm: V(x * sh[0], sh[1] - arm, sh[2]), thigh: V(x * .55, -.1, 0), shin: V(x * .55, -4.3, 0), foot: V(x * .55, -8.6, 0) }[key]; }
  /** Skóra zamiast sztywnych części. Części zostają na miejscu, tylko się nie rysują. */
  show(on) { if (this.on === on) return; this.on = on; this.group.visible = on; for (const m of this.hard) if (on) m.layers.disableAll(); else m.layers.set(0); }
  /** Kopia Króla (powidok, odbicie) dostaje własny, zatrzymany szkielet; żywa kopia zostaje przy jego szkielecie i sama powtarza ruch. */
  freeze(g) {
    if (!this.on) return; const i = this.turn = ((this.turn ?? -1) + 1) % 16; let k = this.frozen[i]; if (!k) { k = this.frozen[i] = new THREE.Skeleton(this.sk.bones, this.sk.boneInverses); k.update = () => {}; k.computeBoneTexture(); }
    k.boneMatrices.set(this.sk.boneMatrices); k.boneTexture.needsUpdate = true; g.traverse((o) => { if (o.isSkinnedMesh && o.skeleton === this.sk) o.skeleton = k; });
  }

  /** Pozę starego układu trzeba przywrócić przed jego następną klatką, bo liczy ją od poprzedniej. */
  before() { for (const [g, s] of this.saved) { g.position.copy(s[0]); g.quaternion.copy(s[1]); } }
  /** Zapisuje poprzednią klatkę starego układu: od niej, a nie od już zmienionej pozy, zaczyna się przejście do nowego ruchu. */
  odbitka() { const { J } = this, m = this.poprzednia ??= new Map(); for (const k in J) { const s = this.saved.get(J[k]); if (!s) continue; const o = m.get(k); if (o) { o[0].copy(s[0]); o[1].copy(s[1]); } else m.set(k, [s[0].clone(), s[1].clone()]); } }
  keep() { const { J } = this; for (const k in J) { let s = this.saved.get(J[k]); if (!s) this.saved.set(J[k], s = [V(), Q()]); s[0].copy(J[k].position); s[1].copy(J[k].quaternion); } }

  /** Kręgosłup: miednica i klatka skręcają się osobno, talia jest pośrodku. T: początek tułowia. */
  spine(P, Qh, Qc, n = 1) {
    const Qw = Qh.clone().slerp(Qc, .5), waist = P.clone().add(V(0, TALIA, 0).applyQuaternion(Qh)), ribs = waist.clone().add(V(0, KLATKA - TALIA, 0).applyQuaternion(Qw)), at = ribs.sub(V(0, KLATKA, 0).applyQuaternion(Qc));
    return { Qw, waist: waist.sub(V(0, TALIA, 0).applyQuaternion(Qw)), T: P.clone().lerp(at, n) };
  }
  /** Dwie kości zgięte w stawie. Zwraca [staw, koniec]. */
  joint(a, to, l1, l2, pole, m, R, dt) {
    const d = to.clone().sub(a), len = clamp(d.length(), .6, (l1 + l2) * .997), u = d.normalize(), q = (len * len + l1 * l1 - l2 * l2) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), side = pole.clone().addScaledVector(u, -pole.dot(u)), pewny = side.length(); if (pewny < 1e-3) side.set(0, 0, -1).addScaledVector(u, u.z); side.normalize(); if (m?.staw) { const w = m.staw.clone().applyQuaternion(R); if (m.os) w.applyQuaternion(Q().setFromUnitVectors(m.os.clone().applyQuaternion(R), u)); /* staw jedzie razem z ręką albo nogą: gdy dłoń szybko mija bark, łokieć nie odskakuje w bok */ w.addScaledVector(u, -w.dot(u)); if (w.lengthSq() > .01) { w.normalize(); const an = w.angleTo(side); if (an > 1e-4) { const x = V().crossVectors(w, side); if (x.lengthSq() < 1e-8) x.copy(u); side.copy(w.applyAxisAngle(x.normalize(), Math.min(an * (1 - Math.exp(-Math.max(2, 34 * pewny) * dt)), 13 * dt))); } } } if (m) { m.stawN = side.clone(); m.osN = u.clone(); } // łokieć i kolano nie przeskakują na drugą stronę: im mniej wiadomo, w którą stronę się zgiąć, tym mocniej trzymają się poprzedniej
    return [a.clone().addScaledVector(u, q).addScaledVector(side, h), a.clone().addScaledVector(u, len)];
  }
  aim(rest, dir) { return Q().setFromUnitVectors(DOWN.clone().applyQuaternion(rest), dir).multiply(rest); }
  /** Ramię: obrót idzie dalej od poprzedniej klatki, bo przy ręce nad głową jedno ułożenie z wzoru nie istnieje i ręka przekręcałaby się w miejscu. */
  ramie(m, dir, Qc) { const d = dir.clone().applyQuaternion(Qc.clone().invert()), q = m.ramD ? Q().setFromUnitVectors(m.ramD, d).multiply(m.ram) : Q().setFromUnitVectors(DOWN, d); m.ramN = [d, q]; return Qc.clone().multiply(q); }
  /** Obrót pięści na drzewcu b. Strona chwytu jest pamiętana, a zmiana strony to krótkie przełożenie dłoni po drzewcu, nie przeskok. */
  fist(farm, b, m, Qc, dt = 0) {
    const fx = V(1, 0, 0).applyQuaternion(farm), fy = V(0, 1, 0).applyQuaternion(farm); if (!m.znak) { m.znak = fx.dot(b) < 0 ? -1 : 1; m.ob = 0; m.bok = 1; }
    const x = b.clone().multiplyScalar(m.znak), y = fy.clone().addScaledVector(x, -fy.dot(x)), l = y.length(); if (l < 1e-3) y.set(0, 0, 1).addScaledVector(x, -x.z); y.normalize();
    if (m.dlon) { const w = m.dlon.clone().applyQuaternion(Qc); w.addScaledVector(x, -w.dot(x)); if (w.lengthSq() > .01) { w.normalize(); const an = w.angleTo(y); if (an > 1e-4) { const o = V().crossVectors(w, y); if (o.lengthSq() < 1e-8) o.copy(x); y.copy(w.applyAxisAngle(o.normalize(), Math.min(an * (1 - Math.exp(-Math.max(1, 45 * l * l) * dt)), 16 * dt))); } } } // przedramię mija oś drzewca: dłoń zgina się dalej w nadgarstku, zamiast w jednej klatce obrócić się tyłem
    m.dlonN = y.clone(); m.kat = Math.atan2(V().crossVectors(fx, x).dot(y), fx.dot(x)); if (m.ob) x.applyAxisAngle(y, Math.PI * m.bok * smooth(m.ob)); return Q().setFromRotationMatrix(M4().makeBasis(x, y, x.clone().cross(y)));
  }
  /** Koniec klatki: co ręka ma pamiętać do następnej. wolna: dłoń nie trzyma drzewca, więc stronę zmienia od razu. */
  pamietaj(m, Ti, wolna, dt = 0) {
    const [d, q] = m.ramN, f = (1 - Math.exp(-14 * dt)) * (1 - THREE.MathUtils.smoothstep(d.y, .35, .9)); if (f) q.slerp(Q().setFromUnitVectors(DOWN, d), f); m.ramD = d; m.ram = q.normalize(); m.staw = m.stawN.applyQuaternion(Ti); m.os = m.osN.applyQuaternion(Ti); m.dlon = m.dlonN.clone().applyQuaternion(Ti);
    m.ob = Math.max(0, (m.ob ?? 0) - dt / .34); if (Math.abs(m.kat) > 1.95 && (!m.ob || wolna)) { m.znak *= -1; m.bok = Math.sign(m.kat); m.ob = wolna ? 0 : 1; }
  }

  /**
   * Ustawia wszystko ze sterów c (układ modelu, podłoga na y = 0): P, Qh, Qc, H, w (środek prawej pięści), b (kierunek ostrza), two (gdzie na drzewcu lewa pięść), s (przesunięcie drzewca w dłoniach),
   * grip (0 lewa wolna, 1 na drzewcu), hl (wolny lewy nadgarstek), eR/eL łokcie, foot. n: 0 = stary układ, 1 = nowy.
   */
  write(c, n, dt) {
    if (dt === undefined) this.rece = {}; const { J, wym } = this, R0 = this.rece, krok = dt || 0, A = wym.arm, { P, Qh, Qc } = c, G0 = V(...wym.grip);
    { let low = 0; for (const [s, x] of SIDES) { const f = c.foot[s], hip = P.clone().add(V(x * .55, -.1, 0).applyQuaternion(Qh)), h = Math.hypot(f.p.x - hip.x, f.p.z - hip.z), most = LEG * .985; if (f.down && h < most) low = Math.max(low, hip.y - f.p.y - Math.sqrt(most * most - h * h)); } { const to = Math.min(2, low); if (dt === undefined) { this.low = to; R0.lowV = 0; } else { const x = this.low - to, v = R0.lowV ?? 0, m = (v + 36 * x) * krok, e = Math.exp(-36 * krok); this.low = to + (x + m) * e; R0.lowV = (v - 36 * m) * e; } } P.y -= this.low * n; } // gdy stopa stoi daleko, miednica schodzi niżej, zamiast odrywać stopę
    const { Qw, waist, T } = this.spine(P, Qh, Qc, n), Ti = Qc.clone().invert(); J.torso.position.copy(T); J.torso.quaternion.copy(Qc); J.torso.updateMatrix(); J.head.quaternion.copy(Ti).multiply(c.H);
    const put = (k, p, q, o) => { const m = this.trans[k] ??= M4(); m.compose(p, q, ONE); if (o) m.multiply(M4().makeTranslation(-o.x, -o.y, -o.z)); m.toArray(this.sk.boneMatrices, ID[k] * 16); }, old = (k) => this.wzor?.get(k) ?? this.saved.get(J[k]);
    put('miednica', P, Qc.clone().slerp(Qh, n)); put('talia', T.clone().lerp(waist, n), Qc.clone().slerp(Qw, n)); put('klatka', T, Qc); if (this.luz) put('koral', V(...KORAL).applyQuaternion(Qc).add(T), Qc.clone().multiply(this.luz), V(...KORAL)); else put('koral', T, Qc);
    const B = c.b.clone().normalize(), w = c.w.clone(), arm = {};
    { const obok = (s, p) => { const m = R0[s] ??= {}, d = p.clone().sub(V().copy(this.bark[s]).applyQuaternion(Qc).add(T)), r = d.length(), z = d.applyQuaternion(Ti).z; if (r >= 3.2 || !m.strona) m.strona = z >= -.4 ? 1 : -1; return V(s === 'R' ? -.4 : .4, 0, m.strona).applyQuaternion(Qc).multiplyScalar(2.6 * smooth((3.2 - r) / 3.2) * n); }, l = obok('L', c.hl.clone().lerp(w.clone().addScaledVector(B, c.two), c.grip)); w.add(obok('R', w)).addScaledVector(l, c.grip * .5); c.hl = c.hl.clone().add(l); } // dłoń obchodzi bark z tej strony, z której nadeszła, a nie przechodzi przez niego (łokieć przeskakiwał wtedy na drugą stronę)
    // barki: idą za dłońmi, w górę, do przodu i w tył
    const lf = c.hl.clone().lerp(w.clone().addScaledVector(B, c.two), c.grip); for (const [s, x] of SIDES) {
      const sh0 = this.bark[s], to = (s === 'R' ? w : lf).clone().sub(T).applyQuaternion(Ti), d = to.sub(sh0), far = d.length(); d.divideScalar(far || 1); const reach = smooth((far - 3) / 3), lift = n * (.40 * smooth((d.y + .1) / 1.1) * (.5 + .5 * reach) - .10 * smooth(-d.y)), fwd = n * .45 * d.z * reach;
      const R = Q().setFromEuler(E(0, -x * fwd, x * lift)), piv = V(x * .45, sh0.y - .2, sh0.z * .5), loc = sh0.clone().sub(piv).applyQuaternion(R).add(piv); J[`epo${s}`].position.copy(loc); put(`bark${s}`, piv.clone().applyQuaternion(Qc).add(T), Qc.clone().multiply(R), piv);
      const e = c[`e${s}`].clone().normalize(); arm[s] = { R, m: R0[s] ??= {}, a: loc.applyQuaternion(Qc).add(T), pole: e.applyQuaternion(Qc), x };
    }
    // obie pięści leżą na drzewcu; gdy ręka nie sięga, cała broń przysuwa się do niej, a nie dłoń odchodzi od drzewca
    const solve = (s, at, free, g) => {
      const o = arm[s]; o.q ??= this.ramie(o.m, V().subVectors(at, o.a).normalize(), Qc); let wr;
      for (let i = 0; i < 3; i++) { const hq = this.fist(o.q, B, o.m, Qc, krok); wr = at.clone().sub(G0.clone().applyQuaternion(hq)); if (g < 1) wr.lerp(free, 1 - g); const [el, end] = this.joint(o.a, wr, A, A, o.pole, o.m, Qc, krok); o.el = el; o.wr = end; const du = el.clone().sub(o.a).normalize(), df = end.clone().sub(el).normalize(); o.qu = this.ramie(o.m, du, Qc); o.q = this.aim(o.qu, df); o.df = df; o.du = du; o.hq = hq; }
      return wr.sub(o.wr);
    };
    let two = c.two; for (let i = 0; i < 4; i++) { const m = solve('R', w, null, 1); if (c.grip > .4) m.addScaledVector(solve('L', w.clone().addScaledVector(B, two), c.hl, c.grip), smooth((c.grip - .4) / .5)); if (m.length() < .02) break; w.addScaledVector(m, -1.05); }
    solve('R', w, null, 1); solve('L', w.clone().addScaledVector(B, two), c.hl, c.grip); for (const [s] of SIDES) this.pamietaj(arm[s].m, Ti, s === 'L' && c.grip < .1, krok);
    for (const [s, x] of SIDES) {
      const o = arm[s], os = k => old(k + s), mixP = (p, k) => p.lerp(os(k)[0], 1 - n), qu = os('uarm')[1].clone().slerp(o.qu, n), el = mixP(o.el, 'farm'), a = o.a, wr = mixP(o.wr, 'hand');
      const g = s === 'R' ? 1 : c.grip, hq = o.q.clone().slerp(o.hq, g), sk = (o.m.kat + Math.PI * o.m.bok * smooth(o.m.ob)) * .5 * g, tw = o.m.skret = o.m.skret === undefined ? sk : o.m.skret + (sk - o.m.skret) * (1 - Math.exp(-20 * krok)), qf = os('farm')[1].clone().slerp(o.q.clone().premultiply(Q().setFromAxisAngle(o.df, -tw)), n), qh = os('hand')[1].clone().slerp(hq, n); // przedramię skręca się razem z dłonią
      { const e = DOWN.clone().applyQuaternion(qu).applyQuaternion(Ti); const z = Q().setFromUnitVectors(DOWN, e).slerp(Q(), .62), m = o.m; m.epo = m.epo ? m.epo.slerp(z, 1 - Math.exp(-22 * krok)) : z; J[`epo${s}`].quaternion.copy(m.epo).premultiply(Q().slerp(o.R, .7)); }
      put(`uarm${s}`, a, qu, this.origin('uarm', x)); put(`farm${s}`, el, qf, this.origin('farm', x)); put(`lok${s}`, el, qu.clone().slerp(qf, .5), this.origin('farm', x));
      const set = (k, p, q) => { J[k + s].position.copy(p); J[k + s].quaternion.copy(q); }; set('uarm', a, qu); set('farm', el, qf); set('hand', wr, qh);
      const f = c.foot[s], hip = P.clone().add(V(x * .55, -.1, 0).applyQuaternion(Qh)), pole = V(x * .35 + Math.sin(f.yaw) * .9, .1, .4 + Math.cos(f.yaw) * .8), [kn, an] = this.joint(hip, f.p, THIGH, SHIN, pole, R0['n' + s] ??= {}, Qh, krok), dt1 = kn.clone().sub(hip).normalize(), ds = an.clone().sub(kn).normalize();
      const qt = os('thigh')[1].clone().slerp(this.aim(Qh, dt1), n), qs = os('shin')[1].clone().slerp(this.aim(Q().setFromAxisAngle(V(0, 1, 0), f.yaw * .7), ds), n), qo = Q().setFromEuler(E(f.up, f.yaw, 0, 'YXZ')); f.an = an; { const m = R0['n' + s]; const i = Qh.clone().invert(); m.staw = m.stawN.applyQuaternion(i); m.os = m.osN.applyQuaternion(i); }
      put(`thigh${s}`, hip, qt, this.origin('thigh', x)); put(`shin${s}`, kn, qs, this.origin('shin', x)); put(`kol${s}`, kn, qt.clone().slerp(qs, .5), this.origin('shin', x)); set('thigh', hip, qt); set('shin', kn, qs); set('foot', an, qo);
      put(`foot${s}`, an, qo, this.origin('foot', x)); put(`pal${s}`, PALCE.clone().applyQuaternion(qo).add(an), qo.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -(f.pal ?? 0))), PALCE.clone().add(this.origin('foot', x)));
    }
    J.bron.quaternion.copy(old('bron')[1]).slerp(Q().setFromUnitVectors(FRONT, B), n); J.bron.position.copy(old('bron')[0]).lerp(w.clone().addScaledVector(B, c.s), n);
    for (const key of ['cape', 'tail']) if (J[key]) this.cloth(key, key === 'tail' ? [P, Qh] : [T, Qc], c, n, dt);
    this.sk.boneTexture.needsUpdate = true;
  }
  /** Peleryna i pasy spódnicy: pasy trzymają się miednicy, wiszą pionowo i odsuwają się od nóg dokładnie tyle, ile trzeba. */
  cloth(key, [at, q], c, n, dt) {
    const { J, K } = this, shape = K.rigs[this.form].shape[key], hang = V(...this.wym[key]), inv = M4().compose(at, q, ONE).invert(), pts = []; let need = -9;
    for (const s of 'RL') { const h = J[`thigh${s}`].position, k = J[`shin${s}`].position, f = J[`foot${s}`]; f.updateMatrix(); pts.push(h.clone(), k.clone(), f.position.clone(), h.clone().lerp(k, .5), k.clone().lerp(f.position, .5), V(0, 0, -1.3).applyMatrix4(f.matrix)); }
    for (const p of pts) { const v = p.applyMatrix4(inv).sub(hang); if (v.y > (key === 'tail' ? .3 : -.5)) continue; const rho = Math.hypot(v.y, v.z), psi = shape.at(v.x, rho); if (psi !== null) need = Math.max(need, Math.atan2(-v.z, -v.y) - psi + K.capeGap / rho); }
    const run = clamp(K.move.length() / 16, 0, 1), tilt = E().setFromQuaternion(q, 'YXZ'), want = -tilt.x * .8 + .04 + run * (key === 'tail' ? .55 : .7) * clamp(c.wiatr ?? 1, -1, 1); // w pędzie lecą za nim
    const was = this.fold[key] ?? want, r = this.fold[key] = Math.min(1.75, Math.max(need, was + (want - was) * (dt ? 1 - Math.exp(-9 * dt) : 1))), o = this.saved.get(J[key]), Ti = J.torso.quaternion.clone().invert();
    const p = hang.applyQuaternion(q).add(at).sub(J.torso.position).applyQuaternion(Ti), z = clamp((c.bok ?? 0) * run * .5 - tilt.z * .7, -.6, .6), rot = Ti.multiply(q).multiply(Q().setFromEuler(E(r, 0, z))); J[key].position.copy(o[0]).lerp(p, n); J[key].quaternion.copy(o[1]).slerp(rot, n);
  }
  /** Stary układ na nowej skórze: każda część zostaje sztywna, wygląda więc dokładnie tak jak dotąd. */
  plain() {
    const { J } = this, put = (k, p, q, o) => { M4().compose(p, q, ONE).multiply(M4().makeTranslation(-o.x, -o.y, -o.z)).toArray(this.sk.boneMatrices, ID[k] * 16); }, all = (k, g, o) => put(k, g.position, g.quaternion, o); this.fold = {}; this.low = 0; this.rece = {};
    this.luz = null; for (const k of ['miednica', 'talia', 'klatka', 'koral', 'barkR', 'barkL']) all(k, J.torso, V());
    for (const [s, x] of SIDES) {
      for (const k of ['uarm', 'farm', 'thigh', 'shin', 'foot']) all(k + s, J[k + s], this.origin(k, x)); all(`pal${s}`, J[`foot${s}`], this.origin('foot', x));
      put(`lok${s}`, J[`farm${s}`].position, J[`uarm${s}`].quaternion.clone().slerp(J[`farm${s}`].quaternion, .5), this.origin('farm', x)); put(`kol${s}`, J[`shin${s}`].position, J[`thigh${s}`].quaternion.clone().slerp(J[`shin${s}`].quaternion, .5), this.origin('shin', x));
    }
    this.sk.boneTexture.needsUpdate = true;
  }
}
