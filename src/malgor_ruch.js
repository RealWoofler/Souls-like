/**
 * Nowe ruchy Malgora: unoszenie się w miejscu, przesuwanie, reakcja na trafienie wszystkie ataki łapami (Pięści, Klaśnięcie, Rozdarcie, Chwyt, Natarcie, zmyłka na Pięści), a z malgor_pysk.js także ataki pyskiem, Garda, kradzież i kradzione zaklęcia.
 * Walka dalej liczy się w boss.js po staremu (miejsca, chwile trafień, pysk, z którego lecą kule), a tutaj powstaje tylko to, co widać.
 * Kolejność jest zawsze ta sama: oczy, potem ciężar łba, za nim żuchwa i łapy, na końcu kolce i aureola. Po ciosie wszystko dobija i osiada.
 * Fale, Szarża, ogłuszenie, zmiana fazy, zmyłki i unik są w malgor_masa.js. Stary układ rysuje już tylko korowód Sobowtóra, super atak maga, zakończenie i porażkę; waga w przechodzi do niego w ułamku sekundy. Nic tu nie używa Math.random, bo przesunęłoby losowania walki.
 */
import * as THREE from 'three';
import { pyskLapa, pyskLeb } from './malgor_pysk.js?v=a45a8ec4';
import { MASA } from './malgor_masa.js?v=a45a8ec4';
import { Cialo, Spring, Spring3, hamuj } from './malgor_cialo.js?v=a45a8ec4';
import { shared } from './fx.js?v=a45a8ec4';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a);
const sm = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), bell = (t, a, b, c) => sm(t, a, b) * (1 - sm(t, b, c));
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** Ataki i stany, które już są na nowym ruchu. */
const PYSK = new Set(['spiral', 'laser', 'breath', 'walls', 'rain', 'hookshot', 'guard', 'cast', ...MASA]), NOWE = new Set(['fists', 'rest', 'clap', 'rake', 'grab', ...PYSK]);
/** Bliżej kamery niż tyle metrów gra rysuje rzadką siatkę (toon.js, seeThrough), więc łapa trzyma się dalej, od strony Malgora. */
const OD_KAMERY = 9.8;
/** Cios obiema łapami: tyle od środka koła ląduje każda z nich, żeby mag i czerwone koło były cały czas widoczne. */
const ROZSTAW = 4.7;
/** Pięść: tyle przed trafieniem wychodzi nad cel (CELUJE), tyle przed nim rusza łeb (CIEZAR), a tyle sama spada (SPADA). */
const CELUJE = .44, CIEZAR = .32, SPADA = .15, LADUJE = .92;
/** W górę o WYZEJ metrów (tylko obraz, środek do trafień zostaje); czaszka i szczęka nigdy nie schodzą niżej niż PRZESWIT nad posadzkę. */
const WYZEJ = 1.25, PRZESWIT = .55;
/** Pęknięcie pod pięścią: łamane ramiona, zawsze te same, za każdym razem inaczej obrócone. */
const pekniecie = () => shared('malgor-pekniecie', () => {
  const P = []; for (let a = 0; a < 9; a++) { let t = a / 9 * Math.PI * 2 + (hash(a) - .5) * .5, x = 0, z = 0; const n = 4 + (a % 2) * 2; for (let i = 0; i < n; i++) { const L = .24 + .20 * hash(a * 7 + i), w = .085 * (1 - i / n), w2 = .085 * (1 - (i + 1) / n), nx = x + Math.cos(t) * L, nz = z + Math.sin(t) * L, px = -Math.sin(t), pz = Math.cos(t); P.push(x + px * w, 0, z + pz * w, nx + px * w2, 0, nz + pz * w2, x - px * w, 0, z - pz * w, nx + px * w2, 0, nz + pz * w2, nx - px * w2, 0, nz - pz * w2, x - px * w, 0, z - pz * w); x = nx; z = nz; t += (hash(a * 13 + i) - .5) * 1.1; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
});
const plama = () => shared('malgor-cien-piesci', () => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2));
const GESTY = { wech: 1.5, obliz: 1.7, mierzy: 2.4, zgrzyt: 1.2 }, KOLEJ = ['wech', 'mierzy', 'zgrzyt', 'wech', 'obliz', 'mierzy'];

export class RuchMalgora {
  constructor(b) {
    this.b = b; this.G = b.G; this.c = new Cialo(b); this.on = true; this.nz = 0; this.w = 0; this.stary = { p: V(), q: new THREE.Quaternion(), jest: false };
    this.off = new Spring3(); this.y = new Spring(); this.pitch = new Spring(); this.yaw = new Spring(); this.roll = new Spring(); this.jaw = new Spring(); this.slide = new Spring(); this.nod = new Spring(); this.look = new Spring(); this.hov = new Spring(); this.kier = new Spring(); this.tx = new Spring(); this.tz = new Spring();
    this.lapy = b.hands.map((h) => ({ h, p: V(), from: V(), to: V(), step: null, cios: null, rest: 0, size: 1, sq: new Spring(), kont: 0, lezy: false, vel: V(), pop: V(), ped: V(), pedT: 9, kop: new Spring3(), odk: V(), stan: null, stanP: null, tryb: null, yaw: 0, zad: null, fist: 0, pitch: 0, roll: 0, seen: false }));
    this.eul = new THREE.Euler(0, 0, 0, 'YXZ'); this.q = new THREE.Quaternion(); this.pos = V(); this.v = V(); this.prev = V(); this.reset();
  }
  set(on) { this.on = on; }
  reset() {
    const b = this.b; this.w = 0; this.nz = this.on ? 1 : 0; this.up = 0; this.stary.jest = false; this.prev.copy(b.pos); this.v.set(0, 0, 0); this.off.set(); for (const s of [this.y, this.pitch, this.roll, this.jaw, this.slide, this.nod, this.look]) s.set(0); this.yaw.set(b.angle);
    this.oddech = 0; this.szok = 0; this.puk = null; this.pukT = 0; this.gest = null; this.nastepny = 2.2; this.nr = 0; this.lizal = 0; this.po = 9; this.poS = 0; this.squint = [0, 0]; this.jez = 0; this.gaze = V(); this.strzal = this.polyka = this.unik = this.przed_czym = null; this.nabral = 0; this.obr = 0; this.kier.set(0); for (const l of this.lapy) { l.seen = false; l.kop.set(); l.odk.set(0, 0, 0); l.stan = l.stanP = null; l.cios = l.step = l.zad = null; } this.c.reset();
  }

  /** Przed liczeniem walki łeb wraca tam, gdzie postawiłby go stary układ: z niego czyta się pysk. */
  przed() { const s = this.stary, m = this.b.mesh; if (!s.jest) return; m.position.copy(s.p); m.quaternion.copy(s.q); s.jest = false; }

  /** O ile wyżej, niż liczy walka, wisi teraz łeb: o tyle w górę sięga pole trafień (hitCore), żeby strzał w widoczne czoło trafiał jak dawniej. */
  get wyzej() { return WYZEJ * sm(this.w) + (this.up || 0) * (1 - sm(this.w)); }
  /** Prawdziwa wysokość posadzki: płyty w fazach II i III zapadają się i oddychają. */
  podloga(x, z) { const A = this.G.arena, p = A.at?.(x, z); return p ? p.mesh.position.y : Math.hypot(x, z) < 11 ? A.core?.position.y ?? 0 : 0; }
  /** Najwyższa posadzka pod łapą: na styku dwóch płyt leży na wyższej. */
  podlapa(x, z) { const f = (a, b) => this.podloga(x + a, z + b); return Math.max(f(0, 0), f(1.5, 0), f(-1.5, 0), f(0, 1.5), f(0, -1.5)); }

  /** Trafienie z miejsca at: masa odskakuje od mocnego ciosu. Drobny strzał porusza łbem najwyżej raz na 1,4 s i miękko, a w trakcie ataku wcale. */
  trafiony(at, big) {
    if (this.w < .05) return; const b = this.b, n = V().copy(at).sub(b.center).normalize(), s = Math.sin(b.angle), c = Math.cos(b.angle), x = n.x * c - n.z * s, K = 2.6 / (1 + this.szok * 1.7), zajety = !!b.script;
    if (!big || zajety) { if (!big && zajety || this.pukT > 0) return; this.pukT = 1.4; this.puk = { t: 0, x, y: n.y, k: big ? 1 : .6, s, c }; this.mruga = Math.max(this.mruga || 0, big ? .2 : .1); return; } this.szok += K;
    this.yaw.v -= x * K * 2.4; this.roll.v += x * K * 2.2; this.pitch.v -= K * (1.5 + n.y); this.y.v += K * .9; this.off.kick(-s * K * 6 - c * x * K * 2, 0, -c * K * 6 + s * x * K * 2); this.jaw.v += K * 3.2; this.nod.v -= K * 1.2; this.mruga = Math.max(this.mruga || 0, .32); this.gest = null;
  }

  /** Kula wyszła z pyska: krótki odrzut przez łeb i łapy. */
  plunie() { if (this.w > .05) this.strzal = { t: 0 }; }
  /** Ukradł zaklęcie: połyka je chciwie i chwilę się nim delektuje. */
  polknij() { this.polyka = { t: 0 }; }
  /** Strzał trafił w Gardę: bliższa łapa dostaje i oddaje, a łeb za nią tylko drgnie. */
  oberwij(at) {
    if (this.w < .3) return; const { b } = this, S = Math.sin(this.yaw.x), C = Math.cos(this.yaw.x), x = (at.x - b.pos.x) * C - (at.z - b.pos.z) * S, l = this.lapy[x < 0 ? 0 : 1]; if (b.G.time - (l.dostal ?? -1) < .14) return; l.dostal = b.G.time;
    l.kop.kick(-S * 6.5, 1.2, -C * 6.5); l.sq.v += 3.2; this.off.kick(-S * .5, 0, -C * .5);
  }
  /** Rozbita Garda: łapy odlatują na boki, a łeb odrzuca do tyłu. */
  rozbita() { if (this.w < .3) return; const S = Math.sin(this.yaw.x), C = Math.cos(this.yaw.x); for (const l of this.lapy) { l.vel.set(C * l.h.sx * 24 - S * 6, 9, -S * l.h.sx * 24 - C * 6); l.sq.v += 5; } this.pitch.v -= 3.2; this.off.kick(-S * 8, 0, -C * 8); this.jaw.v += 4; }

  /** Ciosy pięści czyta się z tego, co już spada w walce (drops), więc przerwany atak sam puszcza łapy. */
  ciosy() {
    const L = []; for (const d of this.b.drops) if (d.kind === 'fist' && d.hand) L.push(d);
    this.lapy.forEach((l, i) => {
      const d = L.filter((q) => q.hand === l.h || q.r > 4).sort((a, q) => a.t - q.t)[0];
      if (d && l.cios?.d !== d) { l.cios = { d, T: d.t, from: l.p.clone(), top: V(), fly: null, both: d.r > 4 }; l.step = null; } else if (!d && l.cios) { // wylądowała (albo atak przerwano)
        const p = l.cios; if (p.fly) { l.to.copy(p.d.p); if (p.cel) l.to.set(p.cel.x, 0, p.cel.z); l.p.copy(l.to); l.rest = p.both ? .38 : .26; l.lezy = true; l.sq.x = .6; l.sq.v = 5; this.slad(l.p, p.both); this.uderz(l.h.sx, p.both); } l.cios = null;
      }
    });
    return L.sort((a, q) => a.t - q.t);
  }
  /** Pęknięcie i pył dokładnie tam, gdzie kostki dotknęły płyty. */
  slad(p, both) {
    const { fx } = this.G, y = this.podlapa(p.x, p.z), m = new THREE.Mesh(pekniecie(), new THREE.MeshBasicMaterial({ color: 0x07040c, transparent: true, depthWrite: false, side: THREE.DoubleSide })), R = both ? 2.5 : 2.1; m.position.set(p.x, y + .1, p.z); m.rotation.y = p.x * 3 + p.z; m.renderOrder = 4;
    fx.mesh(m, 1.5, (k) => { m.scale.setScalar(R * Math.min(1, .45 + k * 9)); m.material.opacity = 1 - sm(k, .55, 1); }); for (const [n, speed, up] of [[16, 7, 1.5], [10, 3, 4]]) fx.burst({ x: p.x, y: y + .2, z: p.z }, { n, color: [.34, .27, .40], speed, up, size: .7, life: .7, gravity: 7, spread: 1.4 });
  }
  /** Cień pod spadającą pięścią: rośnie i ciemnieje w miejscu uderzenia. */
  cien(l, c, x, z) {
    const { fx } = this.G, m = new THREE.Mesh(plama(), new THREE.MeshBasicMaterial({ color: 0x05020a, transparent: true, opacity: 0, depthWrite: false })); m.position.set(x, this.podlapa(x, z) + .14, z); m.renderOrder = 5;
    fx.mesh(m, Math.max(.05, c.d.t), (k) => { m.visible = l.cios === c && this.w > .3; m.scale.setScalar(2.5 - 1.0 * k); m.material.opacity = .62 * sm(k, 0, .8); });
  }
  uderz(sx, both) { if (this.po > .02) { this.po = 0; this.poS = both ? 0 : sx; this.poB = both; this.y.v += both ? 2.2 : 1.1; this.jaw.v += both ? 5 : 2.6; } else if (!both) this.poS = 0; }

  gesty(dt, wolny) {
    const { G } = this, magia = G.spells?.charging || G.player.castT > 0; this.lizal -= dt; this.nastepny -= dt; if (this.gest && (this.gest.t += dt) > GESTY[this.gest.n]) this.gest = null; if (!wolny) { if (this.gest) this.gest = null; this.nastepny = Math.max(this.nastepny, 1); return; }
    if (magia && this.lizal <= 0 && this.gest?.n !== 'obliz') { this.gest = { n: 'obliz', t: 0, s: this.nr % 2 ? 1 : -1 }; this.lizal = 6; this.nastepny = 3; } else if (!this.gest && this.nastepny <= 0) { this.gest = { n: KOLEJ[this.nr % KOLEJ.length], t: 0, s: hash(this.nr + 3) > .5 ? 1 : -1 }; this.nastepny = GESTY[this.gest.n] + 1.6 + hash(this.nr) * 2.2; this.nr++; }
  }

  /** Woła Boss.animate, gdy stary układ już stoi, a przed przemianami. */
  rusz(dt) {
    const { b, G, stary } = this, m = b.mesh, spokoj = !b.script, wants = this.on && b.hp > 0 && G.state !== 'lost' && !G.ult?.active && !G.finale?.on && (!b.stunned || b.last === 'stagger') && (!b.invuln || b.last === 'transition') && !b.trick && (!b.lift || b.last === 'rain' || b.last === 'slam') && (spokoj || b.akt?.n === 'fake' || b.akt?.n === 'march' || NOWE.has(b.last)) ? 1 : 0, scena = b.hp <= 0 || G.state === 'lost' || G.ult?.active || G.finale?.on || b.invuln && b.last !== 'transition';
    if (dt) this.w = clamp(this.w + (wants ? dt / .45 : -dt / (G.finale?.on || G.ult?.active ? .18 : .3)), 0, 1); if (dt) this.nz = clamp(this.nz + (this.on && !scena ? dt / .3 : -dt / .3), 0, 1); if (this.w <= 0) { this.c.czysc(); this.zimny = true; if (this.nz > 0) this.posadzka(); return; }
    const W = sm(this.w), s0 = Math.sin(b.angle), c0 = Math.cos(b.angle);
    stary.p.copy(m.position); stary.q.copy(m.quaternion); stary.jest = true;
    if (this.zimny) { this.zimny = false; this.tx.set(b.tilt.x); this.tz.set(b.tilt.z); this.hov.set(b.hover); this.yaw.set(b.angle); this.y.set(0); this.pod = 0; this.prev.copy(b.pos); this.v.set(0, 0, 0); this.jaw.set(b.lower.rotation.x); for (const l of this.lapy) l.seen = false; }

    // ---------- prędkość łba i to, jak masa na nią odpowiada
    if (dt) { const nv = V().subVectors(b.pos, this.prev).divideScalar(dt); if (nv.length() > 45) nv.copy(this.v); const dv = nv.sub(this.v).multiplyScalar(1 - Math.exp(-14 * dt)); this.v.add(dv); this.off.kick(-dv.x * .55, 0, -dv.z * .55); } this.prev.copy(b.pos);
    { const w = dt ? clamp(wrap(b.angle - (this.byl ?? b.angle)) / dt, -4, 4) : 0; this.byl = b.angle; this.obr += (w - this.obr) * (1 - Math.exp(-8 * dt)); }
    const speed = Math.hypot(this.v.x, this.v.z), fwd = clamp(this.v.x * s0 + this.v.z * c0, -11, 11), side = clamp(this.v.x * c0 - this.v.z * s0, -13, 13), L = this.ciosy(), next = L[0], tau = next?.t ?? 9; this.cios = !!next; this.po += dt; this.szok = Math.max(0, this.szok - dt * 2.4); this.mruga = Math.max(0, (this.mruga || 0) - dt); this.pukT -= dt; if (this.puk && (this.puk.t += dt) > .9) this.puk = null;
    let jest = b.script && b.akt && (b.akt.n === b.last || b.akt.n === 'fake' || b.akt.n === 'march') ? b.akt : null; if (jest?.n === 'fake' && jest.fake !== 'fists') jest = jest.w ??= { n: jest.fake, faza: jest.fake === 'slam' ? 'zbiera' : 'celuje', nr: 0, s: 0, T: jest.fake === 'slam' ? .9 * b.tempo : 1.4 }; // zmyłka zaczyna się dokładnie tak jak prawdziwy atak
    if (b.evade && b.evade !== this.przed_czym) { const e = b.evade, x = (e.x - b.pos.x) * c0 - (e.z - b.pos.z) * s0; this.unik = { n: 'unik', faza: 'szarpie', s: 0, T: .45, bok: x < 0 ? -1 : 1 }; } this.przed_czym = b.evade;
    if (this.unik) { const q = this.unik; if (!b.evade && q.faza === 'szarpie') { q.faza = 'hamuje'; q.s = 0; q.T = .5; } else if (q.faza === 'hamuje' && q.s > .5 || b.stunned || b.invuln) this.unik = null; if (this.unik) { if (jest?.faza && dt) jest.s += dt; jest = q; } }
    const akt = this.akt = jest, marsz = akt?.n === 'march', attack = (b.last === 'fists' || marsz || akt?.n === 'fake') && b.script; if (akt && dt && akt.faza) akt.s += dt; this.kier.step(akt?.obrot ?? 0, 1.5, .8, dt);
    const dyszy = b.last === 'rest' && b.script; this.gesty(dt, spokoj && speed < 9);

    // ---------- czego chce łeb
    let pitch = fwd * .026, roll = -side * .022, y = WYZEJ - Math.min(.4, speed * .05), push = 0, yaw = 0, f = 1.0, z = .55, jaw = b.lower.rotation.x, nod = 0, slide = 0, sq = .12, sqL = 0, sqR = 0, jez = 0;
    this.oddech += dt * (dyszy ? 4.6 : 1.25); const od = Math.sin(this.oddech - .45 * Math.sin(this.oddech)); y += od * (dyszy ? .16 : .10); pitch += od * -.012; jaw += dyszy ? od * .05 : Math.max(0, -od) * .03; if (dyszy) { pitch += .13; sq = .45; }
    const g = this.gest; if (g) {
      const t = g.t, s = g.s;
      if (g.n === 'wech') { const k = bell(t, 0, .5, 1.5); push += 1.1 * k; pitch += .16 * k; sq += .35 * k; jaw += .05 * k; for (const a of [.35, .60, .92]) { const p = bell(t, a, a + .09, a + .26); nod -= .15 * p; y += .16 * p; } }
      if (g.n === 'obliz') { const k = bell(t, 0, .55, 1.7); jaw += .17 * k; slide = s * .50 * Math.sin(sm(t, .25, 1.35) * Math.PI * 2) * k; pitch += .06 * k; sq += .5 * k; push += .6 * k; roll += s * .11 * Math.sin(sm(t, .2, 1.4) * Math.PI * 2) * k; }
      if (g.n === 'mierzy') { const k = bell(t, 0, .8, 2.4); roll += s * .17 * k; yaw -= s * .13 * k; push -= .3 * k; if (s > 0) sqL = .5 * k; else sqR = .5 * k; }
      if (g.n === 'zgrzyt') { const k = bell(t, 0, .4, 1.2); slide = .10 * Math.sin(t * 9) * k; nod += .03 * k; sq += .3 * k; }
    }
    if (attack) {
      const p0 = pitch, r0 = roll, y00 = y, ph0 = push, yw0 = yaw; f = 1.7; z = .5; jez = .5; sq = .38; if (akt?.n === 'fake') { const k = sm(this.fakeT = (this.fakeT || 0) + dt, 0, .5); pitch -= .34 * k; y += .8 * k; push -= 1.4 * k; jez = 1; } else this.fakeT = 0; let sx = 0, n = 0; for (const d of L) if (d.t < tau + .06) { sx += d.r > 4 ? 0 : d.hand.sx; n++; } sx = n ? sx / n : 0;
      const sila = 1 - sm(this.po, .06, .42), wolno = 1 - sila; // dobicie po ciosie gaśnie płynnie i oddaje łeb następnemu zamachowi
      if (next) { // zamach: ciężar idzie do tyłu i na drugą stronę, potem łeb rusza przed łapą
        const both = next.r > 4 || !sx, T = this.lapy.find((l) => l.cios?.d === next)?.cios.T ?? 1, wind = sm(T - tau, 0, Math.max(.16, Math.min(.5, T - CIEZAR)));
        if (tau > CIEZAR) { const k = wind * wolno * (next.r > 4 ? 1.7 : 1); pitch += -.23 * k; y += .55 * k; push -= .9 * k; yaw += sx * .30 * k; roll += sx * .17 * k; jez = .5 + .5 * k; sq = .38 + .3 * k; jaw = lerp(jaw, .05, k * .8); f = 1.9; z = .8; }
        else { const k = next.r > 4 ? 1.6 : 1; pitch += .32 * k; y -= .95 * k; push += 1.0; yaw -= sx * .30; roll -= sx * .22; f = both ? 2.3 : 2.7; z = .8; jaw = lerp(jaw, .10, .6); sq = .7; jez = 1; }
      }
      if (sila > 0 && !(next && tau <= CIEZAR)) { const k = (this.poB ? 1.6 : 1) * sila; pitch += .26 * k; y -= .8 * k; push += .8 * k; yaw -= this.poS * .24 * k; roll -= this.poS * .18 * k; f = lerp(f, 2.3, sila); z = lerp(z, .62, sila); sq = lerp(sq, .1, sila); jez = Math.max(jez, 1 - wolno * .5); }
      if (marsz) { const k = .55; pitch = lerp(p0, pitch, k) + .05; roll = lerp(r0, roll, k); y = lerp(y00, y, k) - .2; push = lerp(ph0, push, k); yaw = lerp(yw0, yaw, k); } // w natarciu łapa bije co pół sekundy, więc łeb kołysze się mniej
    }
    if (akt && akt.T) { const o = { pitch, roll, y, push, yaw, f, z, jaw, sq, jez }; this.ciezar(akt, o); ({ pitch, roll, y, push, yaw, f, z, jaw, sq, jez } = o); }
    { // ostrzał: tuż przed salwą nabiera, po niej odrzuca go do tyłu
      const d = b.duet, za = spokoj && !b.vortex ? b.harassT : d?.kind === 'volley' && b.script && b.last === b.prev ? d.t : 9, cel = za < .34 ? sm(.34 - za, 0, .28) : 0; this.nabral += (cel - this.nabral) * (1 - Math.exp(-(cel ? 22 : 16) * dt)); const k = this.nabral * (spokoj ? 1 : .45); pitch -= .15 * k; push -= .7 * k; jaw = lerp(jaw, .40, k); sq = Math.max(sq, .5 * k); jez = Math.max(jez, .6 * k);
      if (this.strzal) { const t = this.strzal.t += dt, z = (spokoj ? 1 : .5) * (akt && PYSK.has(akt.n) ? .3 : 1), p = bell(t, 0, .07, .24) * z, q = bell(t, .08, .22, .7) * z; pitch += .13 * p - .16 * q; push += .8 * p - .9 * q; jaw = lerp(jaw, .62, Math.max(p, .4 * q)); jez = Math.max(jez, p); f = Math.max(f, 2.3); if (t > .7) this.strzal = null; }
    }
    if (this.polyka) { // połyka: kłapnięcie, głowa w górę, przełyka, a potem smakuje z przymkniętymi oczami
      const t = this.polyka.t += dt, z = spokoj || b.last === 'hookshot' ? 1 : .35, a = bell(t, .12, .3, .62) * z, c = bell(t, .5, .95, 2.3) * z; pitch += .20 * bell(t, 0, .12, .3) * z - .42 * a - .10 * c; y += .5 * a; push += .9 * bell(t, 0, .12, .34) * z - .6 * a; jaw = lerp(jaw, .02, sm(t, .1, .2) * (1 - sm(t, 1.9, 2.3)) * z) + c * .07 * (.5 - .5 * Math.cos((t - .5) * 7.5)); slide += c * .22 * Math.sin((t - .5) * 7.5); nod += -.16 * bell(t, .55, .72, 1.0) * z; roll += c * .09 * Math.sin((t - .5) * 2.6); sq = Math.max(sq, .85 * c); jez = Math.max(jez, a); f = Math.max(f, 2); if (t > 2.4) this.polyka = null;
    }
    if (this.puk) { const p = this.puk, k = bell(p.t, 0, .22, .9) * p.k; pitch -= (.05 + p.y * .04) * k; yaw -= p.x * .05 * k; roll += p.x * .045 * k; push -= .22 * k; }
    push *= push > 0 ? clamp((Math.hypot(G.player.pos.x - b.pos.x, G.player.pos.z - b.pos.z) - 6) / 5, 0, 1) : 1; // z bliska nie zasłania maga łbem
    if (this.mruga > 0) sq = 1;

    // ---------- łeb: jedna wielka masa
    const a1 = [this.pitch.v, this.yaw.v, this.roll.v, this.y.v, this.off.a[0].v, this.off.a[2].v];
    this.yaw.x = b.angle + wrap(this.yaw.x - b.angle); const zywo = attack || !!akt; this.yaw.step(b.angle + yaw, akt?.faza === 'pedzi' ? 5 : zywo ? f : 1.5, zywo ? z : .72, dt); this.yaw.granica(b.angle - .6, b.angle + .6);
    this.pitch.step(pitch, f, z, dt); this.roll.step(roll, f, z, dt); this.y.step(y, f, z, dt); this.off.step(s0 * push, 0, c0 * push, zywo ? f : 1.05, zywo ? z : .5, dt); this.off.limit(1.7); this.y.granica(-1.7, 3.2);
    const vy = this.y.v - a1[3], S = Math.sin(this.yaw.x), C = Math.cos(this.yaw.x), ax = this.off.a[0].v - a1[4], az = this.off.a[2].v - a1[5];
    if (dt) this.c.szarp((this.pitch.v - a1[0]) * .9, (this.yaw.v - a1[1]) * .9, (this.roll.v - a1[2]) * .9, (ax * C - az * S) * .45, vy * .75, (ax * S + az * C) * .45);
    this.hov.step(b.hover, akt?.faza === 'skok' || akt?.faza === 'spada' || akt?.faza === 'dobija' ? 8 : b.hoverTo < 4 && akt && PYSK.has(akt.n) ? 3 : 1.9, .9, dt); this.pos.set(b.pos.x + this.off.x.x, this.hov.x + this.y.x, b.pos.z + this.off.x.z); this.tx.step(b.tilt.x, 4.5, .9, dt); this.tz.step(b.tilt.z, 4.5, .9, dt); this.eul.set(this.pitch.x + this.tx.x, this.yaw.x, this.roll.x + this.tz.x); this.q.setFromEuler(this.eul);
    m.position.lerp(this.pos, W); m.quaternion.slerp(this.q, W);

    // ---------- żuchwa wisi na łbie: przy szarpnięciu w dół zostaje, przy zatrzymaniu opada i kłapie
    this.jaw.v += vy * .16; this.jaw.step(jaw, 2.9, .42, dt); if (this.jaw.x < .02) { this.jaw.x = .02; this.jaw.v *= -.25; } this.jaw.x = Math.min(this.jaw.x, .66); this.slide.step(slide, 3, .6, dt); this.nod.step(nod, 4.5, .45, dt);
    const look = clamp(wrap(b.toPlayer() - this.yaw.x), -.6, .6); this.look.step(look, 1.6, .8, dt);
    const u = b.upper, d = b.lower, base = u.rotation.x; u.rotation.set(base + this.nod.x * W, this.look.x * .16 * W, 0); d.rotation.set(lerp(d.rotation.x, this.jaw.x, W), (this.look.x * .16 - this.slide.x * .30) * W, this.slide.x * .22 * W); d.position.set(this.slide.x * W, 0, Math.abs(this.slide.x) * .2 * W);
    { const up = this.nadZiemia(W); if (up > (this.pod || 0)) this.jaw.v += Math.min(.25, up - (this.pod || 0)) * 5; this.pod = up; } // łeb hamuje nad posadzką, a szczęka dobija
    const e = 1 - Math.exp(-(sq >= 1 ? 40 : 11) * dt); this.squint[0] += (Math.min(1, sq + sqL) - this.squint[0]) * e; this.squint[1] += (Math.min(1, sq + sqR) - this.squint[1]) * e; this.jez += (jez - this.jez) * (1 - Math.exp(-7 * dt));
    this.gaze.x += (look * .26 - this.gaze.x) * (1 - Math.exp(-16 * dt)); this.gaze.y += (-.05 - this.gaze.y) * (1 - Math.exp(-8 * dt)); this.c.reszta(W, dt, this); this.c.ugnij(Math.max(W, sm(this.nz)));

    this.lapy.forEach((l, i) => this.lapa(l, i, dt, W, speed, S, C));
  }

  /** Podnosi łeb tyle, żeby nie wszedł w posadzkę; w starych atakach wystarczy mu mniejszy prześwit. */
  nadZiemia(W) { const m = this.b.mesh, P = lerp(.12, PRZESWIT, W), low = m.position.y + this.c.nisko(m.quaternion), up = P + hamuj(low - P, .35) - low; this.up = up * Math.max(W, sm(this.nz)); m.position.y += this.up; return up; }
  /** Stary układ też nie wchodzi w podłogę: łeb staje nad nią, kolce się uginają, a łapy na niej leżą. */
  posadzka() {
    const { b, stary } = this, m = b.mesh, k = sm(this.nz); stary.p.copy(m.position); stary.q.copy(m.quaternion); stary.jest = true; this.nadZiemia(0); this.c.czyste = false; this.c.ugnij(k);
    this.lapy.forEach((l, i) => { const o = l.h.h, y = this.podlapa(o.position.x, o.position.z) + .05 - this.c.dno(i, o.quaternion, o.scale, 0); if (o.position.y < y) o.position.y += (y - o.position.y) * k; });
  }

  /** Klaśnięcie, Rozdarcie i Chwyt: co robi masa łba. Zawsze odchyla się, rusza przed łapą, a po ciosie dobija i osiada. */
  ciezar(akt, o) {
    const { b } = this, tau = akt.T - akt.t, bije = (k, F = 1, R = 0) => { o.pitch += .30 * k * F; o.y -= .85 * k; o.push += .9 * k * F; o.yaw += .26 * k * R; o.roll -= .20 * k * R; }, zamach = (k, F = 1, R = 0) => { o.pitch -= .24 * k * F; o.y += .55 * k; o.push -= .9 * k * F; o.yaw -= .22 * k * R; o.roll += .15 * k * R; };
    if (PYSK.has(akt.n)) return pyskLeb(this, akt, o);
    o.f = 1.7; o.z = .72; o.jez = .6; o.sq = .4; const rusza = akt.faza === 0 && tau < .27, po = akt.faza ? 1 - sm(akt.s, .08, .5) : 0;
    if (akt.n === 'clap') {
      if (akt.faza === 0) { if (rusza) { bije(1); o.f = 2.5; o.z = .8; o.jez = 1; o.sq = .7; o.jaw = .10; } else { const k = sm(akt.t / Math.max(.2, akt.T - .3)); zamach(k * 1.15); o.jaw = lerp(o.jaw, .34, k); o.jez = .6 + .4 * k; } }
      else if (akt.faza === 1) { bije(.45 + .5 * po); o.f = 2; o.jaw = .06; o.sq = .8; o.jez = 1; } // trzyma ściśnięte łapy całym ciężarem
      else { const k = bell(akt.s, 0, .12, .55); o.pitch -= .20 * k; o.y += .35 * k; o.push -= .7 * k; o.jaw += .22 * k; o.f = 2; }
    } else if (akt.n === 'rake') {
      const d = wrap(akt.a - b.angle), F = Math.cos(d), R = Math.sin(d); // kładzie się w tę stronę, w którą tną szpony
      if (akt.faza === 0) { if (tau < .2) { bije(1.9, F, R); o.f = 2.9; o.z = .75; o.jaw = .16; } else { const k = sm(akt.t / Math.max(.2, akt.T - .32)); zamach(k * 1.9, F, R); o.y -= .1 * k; o.roll += .10 * k * (R || 1); o.jaw = lerp(o.jaw, .52, sm(akt.t, .05, .3)); } o.sq = .55; o.jez = 1; }
      else { bije(akt.faza === 1 ? 2.0 : 2.0 * po, F, R); o.f = 2.4; o.jaw = lerp(.22, .5, po); } // wyrywa szpony całym łbem i barkami
    } else if (akt.faza === 0) {
      const sx = akt.hand.sx; if (akt.t < akt.H) { const k = sm(akt.t, 0, .4); o.pitch += .13 * k; o.y -= .25 * k; o.push += .8 * k; o.yaw += sx * .10 * k; o.roll -= sx * .07 * k; o.jaw = lerp(o.jaw, .30, k); o.sq = .6; } // pochyla się za łapą
      else if (tau > .27) { zamach(1.2 * sm(akt.t, akt.H, akt.T - .3)); o.yaw += sx * .16; o.jaw = .10; o.jez = 1; } else { bije(1.1); o.yaw -= sx * .18; o.f = 2.6; o.z = .8; o.jez = 1; }
    } else if (akt.faza === 1) { const k = bell(akt.s, .22, .42, .75); bije(po * .8); o.pitch -= .22 * k; o.push -= 1.1 * k; o.y += .3 * k; o.f = 2; } // pudło: wyrywa ugrzęźniętą łapę ciężarem łba
    else if (akt.faza === 2) { const k = bell(akt.s, 0, .14, .5), g = sm(akt.s, .25, .6); o.pitch += -.30 * k + .04 * g; o.push += -1.3 * k + .9 * g; o.y += .4 * k - 1.5 * g; o.jaw = lerp(.2, .60, g) + Math.sin(akt.s * 9) * .03 * g; o.f = 2.1; o.jez = 1; o.sq = .7; o.reka = 1; } // ciągnie zdobycz do pyska
    else { const k = bell(akt.s, 0, .1, .6); if (akt.wolny) { o.pitch -= .24 * k; o.push -= 1.1 * k; o.jaw += .2 * k; } else { o.pitch += .30 * k; o.push += 1.2 * k; o.jaw = lerp(o.jaw, .5, k); } o.f = 2.3; }
  }

  /** Gdzie w tej chwili jest łapa w Klaśnięciu, Rozdarciu, Chwycie i zmyłce; null, gdy ma po prostu stać. */
  zadanie(l, i, S, C, oparcie) {
    const { akt } = this; if (!akt || l.cios) { l.zad = null; return null; } const { h } = l, sx = h.sx, klucz = (k) => { if (l.zad?.k !== k || l.zad.akt !== akt) l.zad = { k, akt, from: l.p.clone(), p: V(), fast: 11, size: 1.5, fist: .2, pitch: 0, roll: 0, yaw: this.yaw.x, dob: 0 }; return l.zad; };
    // droga łukiem od miejsca, w którym łapa zaczęła, z ominięciem łba
    const idz = (z, x, y, zz, k, luk = 2) => { const e = sm(k), a = Math.sin(clamp(k, 0, 1) * Math.PI) ** 2; z.p.set(lerp(z.from.x, x, e), lerp(z.from.y, y, e) + luk * a, lerp(z.from.z, zz, e)); if (!z.om) { // stronę, z której minie łeb, wybiera raz na początku
        const ux = x - z.from.x, uz = zz - z.from.z, D = Math.hypot(ux, uz) || 1, q = clamp(((this.pos.x - z.from.x) * ux + (this.pos.z - z.from.z) * uz) / (D * D), 0, 1), dx = z.from.x + ux * q - this.pos.x, dz = z.from.z + uz * q - this.pos.z, d = Math.hypot(dx, dz), nx = -uz / D, nz = ux / D, w = d > .8 && q > 0 && q < 1 ? dx * nx + dz * nz : (C * nx - S * nz) * sx, U = q > 0 && q < 1 ? Math.max(0, 8 - d) * (w < 0 ? -1 : 1) : 0; z.om = { x: nx * U, z: nz * U };
      }
      z.p.x += z.om.x * a; z.p.z += z.om.z * a; z.dob = 1 - sm(k, .3, 1); return z; };
    if (akt.n === 'fake') { if (akt.fake !== 'fists') return null; const z = klucz('gora'); z.t = (z.t ?? 0) + this.dt; const q = V(); this.przyLbie(sx * 5.3, 4.8, -.8, q, S, C); return Object.assign(idz(z, q.x, q.y, q.z, z.t / .5, 1), { fist: 1, pitch: -1, roll: sx * .35 }); }
    if (akt.n === 'clap') {
      const { p, ax, az, T, t } = akt, na = (q, w = 2.3) => [p.x + ax * sx * q - Math.sin(akt.yaw) * w, p.z + az * sx * q - Math.cos(akt.yaw) * w], w = { yaw: akt.yaw, roll: -sx * Math.PI / 2, fist: .06, pitch: 0 }, A = T * .55, B = T - .15, y = 3.1;
      if (akt.faza === 0 && t < B) { const z = klucz('rozstaw'), c = sm(t, A, B), [x, zz] = na(8.5 + 1.7 * c); return Object.assign(idz(z, x, y + .5 * c, zz, t / A, 1.6), w, { pitch: -.16 * c, roll: -sx * (Math.PI / 2 - .30 * c), fast: 13 }); } // rozchyla dłonie na boki
      if (akt.faza === 0) { const z = klucz('zwiera'), k = clamp((t - B) / .15, 0, 1), [x, zz] = na(.85, 3.3); z.p.set(lerp(z.from.x, x, k ** 1.8), lerp(z.from.y, y, k), lerp(z.from.z, zz, k ** 1.8)); return Object.assign(z, w, { fast: 45, dob: 1 - k }); }
      if (akt.faza === 1) { const z = klucz('trzyma'), [x, zz] = na(.85, 3.3); if (!z.bum) { z.bum = 1; l.sq.x = .7; l.sq.v = 4; if (sx > 0) { this.y.v += 1.2; this.jaw.v += 2.6; } } z.p.set(x, y, zz); return Object.assign(z, w, { fist: .14, fast: 45 }); }
      const z = klucz('puszcza'), [x, zz] = na(7.8, 6); return Object.assign(idz(z, x, y + .7, zz, akt.s / .36, .3), w, { roll: -sx * 1.0, fist: .2, fast: 9, size: 1.2 });
    }
    if (akt.n === 'rake') {
      const L = akt.near.find((q) => q.hand === h); if (!L) return null; const q = (v) => akt.at(L.u, v), w = { yaw: akt.a, size: 1.15, roll: 0 }, { T, t } = akt, A = T * .6;
      if (akt.faza === 0 && t < T - .30) { const z = klucz('napina'), c = sm(t, T * .3, T - .34), v = V(); this.przyLbie(sx * (5.8 + .7 * c), .9 + 1.7 * c, 2.4 - 1.8 * c, v, S, C); return Object.assign(idz(z, v.x, v.y, v.z, t / Math.min(.4, T * .5), .6), { yaw: this.yaw.x + sx * .2, roll: sx * .45 * c, pitch: lerp(-.35, -1.15, c), fist: lerp(.55, 0, c), fast: 14, size: 1.6 }); } // unosi szpony po bokach łba i napina barki
      if (akt.faza === 0) { const z = klucz('brzeg'), k = clamp(1 - (T - t) / .30, 0, 1), g = q(-L.half - 1.5); return Object.assign(idz(z, g.x, this.podlapa(g.x, g.z) + 2.8, g.z, k, 1), w, { pitch: -.62, fist: .05, fast: 22, size: 1.3 }); } // bierze zamach aż za krawędź
      if (akt.faza === 1) { const z = klucz('tnie'), g = q(-L.half - 1.5 * (1 - Math.min(1, akt.k * 5)) + 2 * L.half * akt.k); z.p.set(g.x, z.from.y, g.z); return Object.assign(z, w, { pitch: .46, fist: .34, fast: 42, ziemia: sm(akt.k * 4) }); }
      const z = klucz('za'), g = q(L.half); if (!z.bum) { z.bum = 1; if (sx > 0) { this.y.v += .9; this.jaw.v += 2; } } return Object.assign(idz(z, g.x, 3.4, g.z, akt.s / .3, 0), w, { pitch: -.2, fist: .3, fast: 10, dob: 0 });
    }
    if (PYSK.has(akt.n)) return this.pysk(l, sx, S, C, oparcie, klucz, idz);
    if (akt.n !== 'grab') return null;
    if (akt.hand !== h) { // druga łapa tnie drogę ucieczki
      const c = akt.cut; if (!c || c.t > c.WARN + c.SWEEP + .22) { l.zad = null; return null; } const k = (c.t - c.WARN) / c.SWEEP, w = { yaw: c.a, size: 1.25, roll: 0 }, A = c.WARN * .6;
      if (k < 0) { const z = klucz('ciecie'), u = sm(c.t, A, c.WARN - .04), g = c.at(-c.L / 2 - 1.5 - 1.2 * u); return Object.assign(idz(z, g.x, this.podlapa(g.x, g.z) + oparcie(.30, 0, 1.25, .3) + 1.7 * u, g.z, (c.t - .12) / (A - .12), 2.4), w, { pitch: lerp(.30, -.66, u), fist: lerp(.3, .05, u), fast: 14 }); }
      if (k <= 1) { const z = klucz('tnie'), g = c.at(-c.L / 2 + c.L * k - 2.7 * (1 - Math.min(1, k * 4))); z.p.set(g.x, z.from.y, g.z); return Object.assign(z, w, { pitch: .46, fist: .34, fast: 42, ziemia: sm(k * 4) }); }
      const z = klucz('za'), g = c.at(c.L / 2 + 1.6); return Object.assign(idz(z, g.x, 2.6, g.z, (k - 1) * c.SWEEP / .22, 0), w, { pitch: -.25, fist: .2, fast: 10, dob: 0 });
    }
    const { p, t, H, T } = akt, dx = this.pos.x - p.x, dz = this.pos.z - p.z, D = Math.hypot(dx, dz) || 1, cof = Math.min(4.2, D * .36), nad = this.podlapa(p.x, p.z), DROP = .17;
    if (akt.faza === 0 && t < T - DROP) { // zachłannie sięga nad cieniem, palce się otwierają i zaciskają, a na koniec unosi się rozcapierzona
      const z = klucz('siega'), u = sm(t, H, T - DROP - .05), P = z.cel ??= [0, 1].map(() => new Spring()); if (!z.start) { z.start = 1; P[0].set(p.x); P[1].set(p.z); } P[0].step(p.x, 2.4, 1, this.dt); P[1].step(p.z, 2.4, 1, this.dt);
      return Object.assign(idz(z, P[0].x + dx / D * cof, nad + 5.6 + 1.5 * u, P[1].x + dz / D * cof, t / .5, 1.2), { fist: lerp(.10 + .26 * (.5 - .5 * Math.cos(t * 5.5)), 0, u), pitch: lerp(.34, -.62, u), roll: sx * .10, fast: 12 });
    }
    const gx = p.x + dx / D * 4, gz = p.z + dz / D * 4, y = nad + oparcie(.12, 0, 1.5, .1);
    if (akt.faza === 0) { const z = klucz('spada'), k = clamp(1 - (T - t) / DROP, 0, 1); z.p.set(lerp(z.from.x, gx, k ** 1.3), lerp(z.from.y, y, k ** 1.9), lerp(z.from.z, gz, k ** 1.3)); return Object.assign(z, { pitch: lerp(-.62, .12, Math.min(1, k * 1.2)), fist: .04, fast: 60 }); }
    if (akt.faza === 1) { const z = klucz('lezy'); if (!z.bum) { z.bum = 1; l.sq.x = .6; l.sq.v = 5; this.slad(V(gx, 0, gz), true); this.y.v += 1.6; this.jaw.v += 3.4; } const k = sm(akt.s, .28, .55), e = k * 1.6; z.p.set(gx + dx / D * e, y + k * .8, gz + dz / D * e); return Object.assign(z, { pitch: .12 + .2 * k, fist: .82 * sm(akt.s, .02, .2), fast: 24, ziemia: k <= 0 ? 1 : 0 }); } // palce zamykają się na niczym
    if (akt.faza === 2) { const z = klucz('trzyma'), k = sm(akt.s, 0, .22); if (!z.bum) { z.bum = 1; this.y.v += 1; } z.p.lerpVectors(z.from, V(h.pos.x - S * 2.5, h.pos.y - .5, h.pos.z - C * 2.5), k); return Object.assign(z, { size: 1.2, pitch: .12, roll: sx * .12, yaw: this.yaw.x - sx * .35, fist: .74 + .08 * Math.sin(akt.s * 7), fast: 16 }); }
    const z = klucz('puszcza'), q = V(); this.przyLbie(sx * 5.6, -1.2, 4.6, q, S, C); return Object.assign(idz(z, q.x, q.y, q.z, akt.s / .5, 1), { size: 1.2, fist: .02, pitch: -.35, fast: 14 });
  }
  /** Łapa w ataku pyskiem, Gardzie albo kradzionym zaklęciu: miejsce podaje malgor_pysk.js względem łba, a tu powstaje droga do niego. */
  pysk(l, sx, S, C, oparcie, klucz, idz) {
    const r = pyskLapa(this, this.akt, sx); l.stan = r?.stan || null; if (!r || r.stan) { l.zad = null; return null; }
    const z = klucz(r.k), W = { fast: 20, pitch: r.pitch ?? 0, roll: r.roll ?? 0, fist: r.fist ?? .3, size: r.size ?? 1.3, yaw: this.yaw.x + (r.wyaw || 0), ziemia: 0 }; z.t = (z.t ?? 0) + this.dt;
    const pada = r.plask ? .16 : LADUJE, piesc = r.plask ? .12 : 1; if (r.trzymaj) { z.p.copy(z.from); return Object.assign(z, W, { pitch: pada, fist: piesc, dob: 0, ziemia: 1, fast: 40 }); }
    if (r.rel) { const dx = z.from.x - this.pos.x, dz = z.from.z - this.pos.z; z.loc ??= { x: dx * C - dz * S, z: dx * S + dz * C }; z.from.x = this.pos.x + C * z.loc.x + S * z.loc.z; z.from.z = this.pos.z - S * z.loc.x + C * z.loc.z; } // początek drogi jedzie razem z łbem
    const k = clamp(z.t / r.D, 0, 1), q = V();
    if (r.wal) { // spada na posadzkę obok łba
      if (!z.cel || r.rel) this.przyLbie(sx * r.x, 0, r.z, z.cel ??= V(), S, C); const y = this.podlapa(z.cel.x, z.cel.z) + oparcie(pada, 0, r.size, piesc); z.p.set(lerp(z.from.x, z.cel.x, k ** 1.3), lerp(z.from.y, y, k ** 1.9), lerp(z.from.z, z.cel.z, k ** 1.3)); if (k >= 1 && !z.bum) { z.bum = 1; l.sq.x = .6; l.sq.v = 5; if (sx > 0) { this.y.v += 1.4; this.jaw.v += 3; } }
      return Object.assign(z, W, { pitch: lerp(W.pitch, pada, Math.min(1, k * 1.25)), fist: piesc, fast: 60, dob: 1 - k, ziemia: k >= 1 ? 1 : 0 });
    }
    this.przyLbie(sx * r.x + (r.dx || 0), r.y, r.z, q, S, C); const lx = (z.from.x - this.pos.x) * C - (z.from.z - this.pos.z) * S; if (!r.rel && (z.om || lx * sx < -1)) return Object.assign(idz(z, q.x, q.y, q.z, k, r.luk), W); // z drugiej strony łba idzie naokoło
    const e = r.ped ? k ** r.ped : sm(k); z.p.lerpVectors(z.from, q, e); z.p.y += r.luk * Math.sin(k * Math.PI) ** 2; if (r.bum && k >= 1 && !z.bum) { z.bum = 1; l.sq.v += 5; if (sx > 0) { this.pitch.v += .5; this.jaw.v += 2; } } z.dob = 1 - sm(k, .3, 1); return Object.assign(z, W);
  }
  przyLbie(x, y, z, o, S, C) { return o.set(this.pos.x + C * x + S * z, this.pos.y + y, this.pos.z - S * x + C * z); }

  /** Łapy: w spoczynku leżą na posadzce i przestawiają się krokami; w ciosie cofają się za bark, wychodzą nad cel i spadają prosto w niego. */
  lapa(l, i, dt, W, speed, S, C) {
    const { b } = this, { h } = l, o = h.h, sx = h.sx, at = (x, y, z, o) => o.set(this.pos.x + C * x + S * z, this.pos.y + y, this.pos.z - S * x + C * z), wysoko = Math.max(0, this.hov.x - 6.4) + h.lift * .8; let size = 1, fist = .34, pitch = .16, roll = -sx * .06, fast = 12, yaw = this.yaw.x - sx * .10;
    this.dt = dt; if (!l.seen) { l.seen = true; l.zad = null; l.yaw = o.rotation.y; l.p.copy(o.position); l.to.copy(l.p); l.step = null; l.rest = 0; l.size = o.scale.x; l.cios = null; l.lezy = false; l.kont = 0; l.vel.set(0, 0, 0); l.pedT = 9; l.tryb = null; l.pop.copy(l.p); l.sq.set(0); }
    const c = l.cios, want = V(), akt_ = this.akt; l.rest -= dt; l.sq.step(0, 2.8, .72, dt);
    // tyle nad posadzką musi być środek dłoni, żeby przy tej pozie najniższy punkt siatki jej dotykał
    const oparcie = (p, r, s, f) => -this.c.dno(i, this.q.setFromEuler(this.eul.set(p, yaw, r)), want.set(s, s, s), f);
    l.stan = null; const zad = this.zadanie(l, i, S, C, oparcie), P = l.stan, wys = P ? 0 : wysoko;
    if (zad) { l.step = null; l.lezy = false; l.rest = 0; l.p.copy(zad.p); ({ size, fist, pitch, roll, yaw, fast } = zad); }
    else if (c) {
      const tau = c.d.t, up = sm(c.T - tau, 0, Math.max(.16, Math.min(.5, c.T - CELUJE))), back = sm(tau, .95, CELUJE + .05); size = 1.5; fist = c.d.march ? .55 : 1; fast = 16; l.lezy = false;
      if (c.both) at(sx * (5.3 - back * .4), 4.4 + back * .6, .4 - back * 1.2, c.top); else at(sx * (6.3 + back * .5), 3.9 + back * .7, .2 - back * 1.6, c.top);
      if (tau > CELUJE) { l.p.lerpVectors(c.from, c.top, up); l.p.addScaledVector(want.set(C * sx, .3, -S * sx), Math.sin(up * Math.PI) ** 2 * 1.5); pitch = lerp(.2, -1.0, up); roll = sx * .35 * up; }
      else {
        const ku = this.pos.x - c.d.p.x, kz = this.pos.z - c.d.p.z, B = Math.min(.5, (c.both ? 3.5 : 1.1) / (Math.hypot(ku, kz) || 1)), x = c.d.p.x + ku * B + (c.both ? C * sx * ROZSTAW : 0), z = c.d.p.z + kz * B - (c.both ? S * sx * ROZSTAW : 0), dx = this.pos.x - x, dz = this.pos.z - z, D = Math.hypot(dx, dz) || 1, cof = Math.min(2.2, D * .25), bok = c.both ? 1.9 * sx : 0;
        c.cel = { x, z }; if (!c.skad) { c.skad = l.p.clone(); this.cien(l, c, x, z); } const nad = c.nad ??= V(); nad.set(x + dx / D * cof + C * bok, this.podlapa(x, z) + (c.both ? 5 : 6.1), z + dz / D * cof - S * bok); // zawisa nad celem od strony łba, więc widać ją w kadrze
        if (tau > SPADA) { const k = sm(1 - (tau - SPADA) / (CELUJE - SPADA)); l.p.lerpVectors(c.skad, nad, k); l.p.y += Math.sin(k * Math.PI) ** 2 * 1.1; pitch = lerp(-1.0, -.35, k); roll = sx * .35 * (1 - k); fast = 22; c.fly = null; }
        else { c.fly ??= l.p.clone(); const k = clamp(1 - tau / SPADA, 0, 1), y = this.podlapa(x, z) + oparcie(LADUJE, 0, 1.5, 1); l.p.set(lerp(c.fly.x, x, k ** 1.3), lerp(c.fly.y, y, k ** 1.9), lerp(c.fly.z, z, k ** 1.3)); pitch = lerp(-.35, LADUJE, Math.min(1, k * 1.25)); roll = 0; fast = 70; size = 1.5; }
      }
    } else {
      if (P) ({ size, pitch, fist } = P); at(sx * (P?.x ?? 5.7), 0, P?.z ?? 2.5, want); if (Math.abs(this.obr) > .3) { const g = this.obr * .16, X = want.x - this.pos.x, Z = want.z - this.pos.z; want.x += Z * g; want.z -= X * g; } want.addScaledVector(this.v, .30 * sm(speed, .5, 4)); { const r = Math.hypot(want.x, want.z); if (r > 29.6) { want.x *= 29.6 / r; want.z *= 29.6 / r; } } if (l.rest > 0) { size = 1.5; fist = 1; pitch = LADUJE; roll = 0; fast = 70; }
      const d = this.lapy[1 - i], far = Math.hypot(want.x - l.to.x, want.z - l.to.z), tx = want.x, tz = want.z;
      if (l.rest <= 0 && !l.step && (far > 2.1 || !l.lezy || P !== l.stanP && far > .7) && (!d.step || d.step.t > d.step.D * .6 || far > 5)) { l.from.copy(l.p); l.step = { t: 0, D: clamp(.56 - (speed + Math.abs(this.obr) * 6) * .03, .24, .56) }; l.stanP = P; l.lezy = false; }
      if (l.step && l.stanP !== P) { l.from.copy(l.p); l.step = { t: 0, D: .4 }; l.stanP = P; } // w pół kroku zmieniło się miejsce: rusza stąd od nowa, bez przeskoku
      if (l.step) { const s = l.step; s.t += dt; const k = Math.min(1, s.t / s.D), e = k < 1 ? sm(k) : 1; l.to.set(tx, this.podlapa(tx, tz) + wys + oparcie(pitch, roll, size, fist), tz); l.p.lerpVectors(l.from, l.to, e); l.p.y += Math.sin(k * Math.PI) ** 2 * 1.5; pitch = lerp(-.45, pitch, e); fist = .12 + (fist - .12) * e; if (k >= 1) { l.step = null; l.lezy = true; this.roll.v += -sx * .16 * Math.min(1, .4 + speed * .1); this.y.v -= .35; this.jaw.v += .5; } }
    }
    // nowy tor zaczyna się od zera, więc łapa dokłada resztę prędkości z poprzedniego i miękko ją wytraca
    const tryb = zad || (c ? c.skad || c : l.step), nowy = tryb && tryb !== l.tryb; l.tryb = tryb; if (nowy) { l.ped.copy(l.vel); if (l.ped.length() > 26) l.ped.setLength(26); l.pedT = 0; }
    l.pedT += dt; const dob = zad ? zad.dob : c ? sm(c.d.t, SPADA, CELUJE) : l.step ? 1 - sm(l.step.t / l.step.D, .3, 1) : 0; if (l.pedT < .6) l.p.addScaledVector(l.ped, l.pedT * Math.exp(-l.pedT * 11) * (1 - sm(l.pedT, .35, .6)) * dob);
    if (dt) l.vel.subVectors(l.p, l.pop).divideScalar(dt); l.pop.copy(l.p);
    const q = 1 - Math.exp(-fast * dt); l.size += (size - l.size) * (1 - Math.exp(-(c ? 14 : 8) * dt)); l.yaw += wrap(yaw - l.yaw) * (1 - Math.exp(-Math.max(fast, 20) * dt)); l.fist += (fist - l.fist) * q; l.pitch += (pitch - l.pitch) * q; l.roll += (roll - l.roll) * q; this.c.zacisnij(i, l.fist * W);
    l.kop.step(0, 0, 0, 2.6, .5, dt); l.kop.limit(1.1);
    { // przy maga boku łapa nie wchodzi tuż przed kamerę: odsuwa się od niej w głąb, chyba że właśnie leży albo tnie po oznaczonym pasie
      const cam = this.G.camera, F = cam.getWorldDirection(this.kam ??= V()).setY(0).normalize(), dx = l.p.x - cam.position.x, dz = l.p.z - cam.position.z, g = dx * F.x + dz * F.z, bok = Math.abs(dx * F.z - dz * F.x), blisko = zad?.k !== 'tnie' && !(akt_?.n === 'grab' && akt_.faza === 2), cel = blisko && g > -2 && bok < 12 ? Math.min(6.5, hamuj(OD_KAMERY - g, .8)) * sm(g, -2, 1) * (1 - sm(bok, 8, 12)) : 0;
      if (!(l.rest > 0 || l.lezy || zad?.ziemia >= 1)) l.odk.lerp(F.multiplyScalar(cel), 1 - Math.exp(-(zad || c ? 14 : 8) * dt));
    }
    const y0 = o.position.y, s0 = o.scale.x, ry = o.rotation.y, s = lerp(s0, l.size, W), k = l.sq.x * W; o.position.lerp(want.copy(l.p).add(l.kop.x).add(l.odk), W); o.rotation.set(lerp(o.rotation.x, l.pitch, W), ry + wrap(l.yaw - ry) * W, lerp(o.rotation.z, l.roll, W)); o.scale.set(s * (1 + k * .13), s * (1 + k * .13), s * (1 - k * .26)); // po uderzeniu spłaszcza się i dobija
    const pod = this.podlapa(o.position.x, o.position.z) + .05, kont = l.kont = pod - this.c.dno(i, o.quaternion, o.scale, l.fist * W);
    if (zad?.ziemia) { l.p.y = lerp(l.p.y, kont, zad.ziemia); o.position.y = lerp(y0, l.p.y, W); } else if (l.lezy) { l.p.y = kont + wys; o.position.y = lerp(y0, l.p.y, W); } if (o.position.y < kont) o.position.y += (kont - o.position.y) * W;
  }
}
