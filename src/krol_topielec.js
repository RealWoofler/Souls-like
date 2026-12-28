/**
 * Ruchy Topielca (faza I) na szkielecie ze skórą. Martwy władca: garb idzie z barków i karku, nogi stoją szeroko i mocno, a prowadzi go ciężar.
 * Każdy ruch rusza powoli od bioder, broń zostaje w tyle, potem rozpędza się sama i po ciosie ciągnie go dalej, aż zatrzyma ją całym ciałem.
 * Wyrzucona halabarda wisi na łańcuchu z lewego przedramienia: gdy łańcuch się napina, szarpie ręką i barkiem, a prawa pięść łapie go przed lewą.
 * Tory, chwile i trafienia liczy krol.js. Pozy jak w krol_ruch.js, tylko dla proporcji Topielca (długie ręce, barki nisko i z przodu).
 */
import * as THREE from 'three';
import { lukT } from './krol_klatka.js?v=9235cfbd';
import { lukA } from './krol_sceny.js?v=9235cfbd';
const { clamp, lerp } = THREE.MathUtils, V = (...a) => new THREE.Vector3(...a), TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const CIALO = ['p', 'h', 'c', 'g'];

export const Z = {
  // stanie: prawa ręka zwisa pod ciężarem halabardy, której ostrze leży na wodzie; prawy bark niżej
  stoi: { p: [-.3, 8.35, .15], h: [.06, .04, .03], c: [-.12, .32, .13], g: [0, .06, .05], w: [-4.9, 5.7, 1.7], b: [-.70, -.45, .55], m: [-2.8, 0, 0], hl: [3.8, 5.7, 2.4], er: [-.9, -.2, -.7], el: [.9, -.2, -.7] },
  // chód: wlecze broń za sobą, barki idą pierwsze
  idzie: { p: [0, 8.0, .5], h: [0, .10, 0], c: [.12, .44, .09], g: [0, .02, 0], w: [-4.7, 5.6, -.4], b: [-.50, -.46, -.73], m: [-2.8, 0, 0], hl: [3.8, 5.9, 2.8], er: [-.9, -.1, -.6], el: [.9, -.2, -.7] },
  garda: { p: [-.2, 7.8, -.1], h: [-.28, .05, 0], c: [-.50, .36, .08], g: [0, .04, 0], w: [-3.6, 7.2, 2.8], b: [-.70, -.10, .70], m: [-2.9, 0, 1], hl: [2, 8, 3], er: [-.9, -.2, -.5], el: [.9, -.4, -.2] },
  // cięcie z góry: cała waga za głową, potem spada razem z nim
  dzwiga: { p: [-.4, 7.0, -.6], h: [-.20, .16, 0], c: [-.40, .52, .10], g: [0, -.04, 0], w: [-3.2, 6.6, 2.4], b: [-.60, -.25, -.72], m: [-2.7, 0, 1], hl: [2, 8, 3], er: [-.9, .1, -.5], el: [.9, -.2, -.3] },
  nadglowa: { p: [.5, 8.95, -.9], h: [-.12, -.10, 0], c: [-.30, -.18, .06], g: [0, .04, 0], w: [-3.4, 15.4, -.2], b: [-.50, .82, -.25], m: [-3.4, .4, 1], hl: [1, 13, 2], er: [-1, .1, -.3], el: [.7, -.9, .1] },
  rozcina: { p: [0, 6.9, 1.4], h: [0, .24, 0], c: [0, .82, 0], g: [0, -.20, 0], w: [-.8, 5.6, 6.0], b: [0, -.40, .92], m: [-2.7, .4, 1], hl: [1, 6, 4], er: [-.8, -.4, -.3], el: [.8, -.4, -.3] },
  // rafa: wbija ostrze w dno prosto przed sobą i wisi na nim całym ciężarem
  kotwiczy: { p: [0, 8.1, -.4], h: [0, -.08, 0], c: [0, -.12, 0], g: [0, .28, 0], w: [-.8, 15.8, 2.0], b: [0, -1, .14], m: [4.6, -.6, 1], hl: [1, 13, 3], er: [-1, .1, -.3], el: [1, -.4, -.2] },
  wbity: { p: [0, 7.0, .3], h: [0, .20, 0], c: [0, .62, 0], g: [0, .10, 0], w: [-.6, 8.6, 4.0], b: [0, -1, .08], m: [2.4, -1.4, 1], hl: [1, 6, 4], er: [-.75, -.6, -.3], el: [.8, -.5, -.3] },
  // odpływ: sięga po wodę, ciągnie ją do siebie i wypycha całym ciałem; halabarda stoi jak maszt
  siegaW: { p: [.2, 7.6, .9], h: [.12, .16, 0], c: [.35, .58, -.05], g: [0, -.05, 0], w: [-4.3, 9.2, 1.4], b: [-.12, 1, .04], m: [-3, -3.8, 0], hl: [2.6, 5.4, 6.8], er: [-.75, -.65, -.3], el: [.9, -.1, 0] },
  ciagnieW: { p: [-.4, 7.6, -1.6], h: [-.20, -.08, 0], c: [-.75, .04, .10], g: [0, .06, 0], w: [-4.8, 11.8, -.6], b: [-.16, 1, -.06], m: [-3, -3.8, 0], hl: [4.8, 8.4, -2.4], er: [-.8, -.55, -.3], el: [.9, .1, -.5] },
  pchaW: { p: [.2, 7.3, 1.5], h: [.25, .16, 0], c: [.55, .56, -.04], g: [0, -.10, 0], w: [-3.6, 8.6, 2.6], b: [-.08, 1, .08], m: [-3, -3.2, 0], hl: [2.0, 9.6, 8.2], er: [-.75, -.65, -.3], el: [.8, -.6, 0] },
  // dwór: dłoń schodzi nad wodę i unosi się, a topielcy wstają za nią
  siegaD: { p: [0, 7.6, .6], h: [.05, .14, 0], c: [.25, .56, .02], g: [0, .10, 0], w: [-4.9, 5.7, .6], b: [-.80, -.46, .20], m: [-2.8, 0, 0], hl: [3.4, 4.4, 5.6], er: [-.9, -.1, -.6], el: [.9, .1, -.2] },
  wzywaD: { p: [-.2, 7.8, -.1], h: [-.05, .02, 0], c: [.10, .24, .14], g: [0, .02, 0], w: [-5.0, 6.0, .8], b: [-.80, -.46, .30], m: [-2.8, 0, 0], hl: [4.2, 12.6, 4.8], er: [-.9, -.1, -.6], el: [1, -.5, -.1] },
  obieD: { p: [0, 8.0, -.3], h: [0, -.02, 0], c: [0, .12, 0], g: [0, .08, 0], w: [-5.2, 11.4, 3.0], b: [-.35, .92, .10], m: [-2.8, -2.6, 0], hl: [5.2, 11.8, 3.4], er: [-1, -.5, -.1], el: [1, -.5, -.1] },
  // kotwica: ciężar na tylnej nodze, halabarda nad barkiem, lewa ręka z łańcuchem mierzy
  mierzy: { p: [-.9, 7.3, -1.5], h: [-.55, .02, .02], c: [-1.00, .06, .14], g: [0, .06, 0], w: [-4.2, 12.6, -3.2], b: [.06, .03, 1], m: [-2.8, -1.2, 0], hl: [2.0, 10.6, 6.2], er: [-1, .1, -.2], el: [.8, -.5, 0] },
  mierzyN: { p: [-1.2, 7.0, -2.0], h: [-.65, .00, .02], c: [-1.15, -.02, .18], g: [0, .10, 0], w: [-4.6, 12.9, -4.0], b: [.06, .06, 1], m: [-2.8, -1.2, 0], hl: [1.8, 11.0, 6.0], er: [-1, .1, -.2], el: [.8, -.5, 0] },
  rzuca: { p: [.2, 7.2, 1.0], h: [.30, .16, 0], c: [.40, .36, -.05], g: [0, .02, 0], w: [-1.4, 12.2, 6.4], b: [.0, -.1, 1], m: [-2.8, 0, 0], hl: [3.8, 8.8, 4.0], er: [-1, .2, 0], el: [.9, -.3, -.3] },
  przerzut: { p: [.5, 7.3, 1.9], h: [.50, .24, 0], c: [.95, .66, -.10], g: [0, -.10, 0], w: [1.8, 6.0, 6.2], b: [.3, -.5, .8], m: [-2.8, 0, 0], hl: [3.4, 8.6, 5.6], er: [-.7, -.7, -.1], el: [.6, -.7, -.2] },
  szarpie: { p: [.7, 7.4, 2.2], h: [.10, .20, 0], c: [-.30, .52, -.12], g: [0, .0, 0], w: [-2.6, 6.4, 4.2], b: [0, -.2, 1], m: [-2.8, 0, 0], hl: [2.4, 9.0, 7.6], er: [-.7, -.6, -.3], el: [.7, -.6, 0] },
  // łańcuch w obu pięściach: zapiera się i odchyla od niego
  zapiera: { p: [.2, 7.5, -2.0], h: [.25, -.06, 0], c: [.45, .06, -.06], g: [0, .08, 0], w: [-.6, 9.0, 4.2], b: [0, -.2, 1], m: [-2.8, 0, 0], hl: [2.0, 8.0, 1.6], er: [-.75, -.65, -.2], el: [.8, -.4, -.5] },
  zapieraN: { p: [.4, 7.1, -2.7], h: [.35, -.10, 0], c: [.65, -.02, -.08], g: [0, .10, 0], w: [-.6, 8.8, 3.6], b: [0, -.2, 1], m: [-2.8, 0, 0], hl: [2.2, 7.6, .6], er: [-.75, -.65, -.2], el: [.8, -.4, -.5] },
  sunie: { p: [0, 6.4, .2], h: [.05, .55, 0], c: [.10, .90, 0], g: [0, -.15, 0], w: [-.6, 8.0, 7.0], b: [0, -.2, 1], m: [-2.8, 0, 0], hl: [1.4, 7.6, 5.2], er: [-.75, -.6, -.2], el: [.8, -.55, -.3] },
  // oddech: wsparty na halabardzie, czoło przy dłoniach
  oddech: { p: [0, 7.3, -1.0], h: [0, .18, 0], c: [.05, .66, .05], g: [0, .55, .06], w: [-.7, 6.9, 4.2], b: [-.06, 1, .04], m: [2.4, -1.6, 1], hl: [1, 9, 4], er: [-.75, -.65, -.2], el: [.85, -.5, -.1] },
  // ogłuszenie: broń jako kula, ciało zwisa z niej jak mokry płaszcz
  chwieje: { p: [.9, 7.4, -1.4], h: [.20, -.05, -.05], c: [.45, .02, -.18], g: [.2, -.25, -.2], w: [-3.8, 9.6, 2.2], b: [-.35, .90, .10], m: [-2.8, -2.4, 0], hl: [5.6, 9.0, -.8], er: [-1, -.3, -.2], el: [1, .1, -.4] },
  kleka: { p: [.5, 4.2, -1.4], h: [.08, .16, .05], c: [.25, .66, -.16], g: [0, .75, -.12], w: [-1.9, 8.4, 3.6], b: [-.12, 1, .06], m: [2.4, -2.9, 0], hl: [3.6, 1.6, 3.0], er: [-1, -.1, -.3], el: [.9, .2, -.5] },
  patrzy: { p: [.1, 4.7, -.8], h: [0, .04, 0], c: [-.25, .16, .06], g: [0, -.24, 0], w: [-2.8, 7.6, 3.0], b: [-.14, 1, .04], m: [2.4, -2.1, 0], hl: [3.4, 4.0, 3.0], er: [-1, -.3, -.2], el: [.9, -.2, -.5] },
  wstaje: { p: [-.2, 6.9, .4], h: [-.10, .14, 0], c: [-.35, .42, .10], g: [0, .0, 0], w: [-3.2, 9.4, 3.0], b: [-.12, 1, .04], m: [2.4, -3.8, 0], hl: [3.8, 5.6, 2.6], er: [-1, -.4, -.2], el: [.9, -.2, -.5] },
  // przejście do fazy II: drzewcem w dno
  wznosiD: { p: [0, 8.1, -.3], h: [0, -.08, 0], c: [0, -.08, 0], g: [0, .10, 0], w: [-.9, 10.6, 4.0], b: [0, 1, .03], m: [2.5, -2.0, 1], hl: [1, 13, 3], er: [-.8, -.6, -.1], el: [.9, -.4, -.1] },
  uderzaD: { p: [0, 7.0, .8], h: [0, .18, 0], c: [0, .54, 0], g: [0, .06, 0], w: [-.9, 7.2, 4.5], b: [0, 1, .03], m: [2.5, -1.8, 1], hl: [1, 10, 4], er: [-.8, -.6, -.2], el: [.8, -.6, -.1] },
};
export const ROZSTAW_Z = { czeka: [[-1.9, -.7, -.35], [1.9, .8, .30]], garda: [[-2.6, -1.6, -.7], [2.3, 1.9, .15]] };

/** Zamach: pięć póz wzdłuż łuku, od ostrza za prawym barkiem (-2,3 rad) do ostrza za lewym (2,3 rad), względem kierunku cięcia. */
const LUK = [-2.3, -1.25, 0, 1.25, 2.3], ZAM = [
  { p: [-1.3, 7.9, -1.0], h: [-.70, .04, .02], c: [-1.45, .20, .12], w: [-4.9, 9.8, -2.6], y: .42 },
  { p: [-.8, 7.6, -.1], h: [-.35, .10, 0], c: [-1.00, .34, .08], w: [-5.9, 6.6, 1.6], y: -.10 },
  { p: [.2, 7.3, 1.2], h: [.20, .16, 0], c: [.05, .48, 0], w: [-1.4, 6.0, 6.8], y: -.16 },
  { p: [.9, 7.4, 1.5], h: [.60, .12, 0], c: [.95, .42, -.08], w: [4.2, 6.2, 4.8], y: -.10 },
  { p: [1.2, 7.7, 1.0], h: [.80, .06, 0], c: [1.42, .30, -.12], w: [5.6, 7.6, .8], y: .10 },
];
const mix = (a, b, k) => a.map((v, j) => lerp(v, b[j], k));
/** Poza na łuku: f gdzie ostrze, dir w którą stronę tnie, lead: o ile ciało wyprzedza broń. */
export function luk(f, dir, lead = 0) {
  const w = (x) => { x = clamp(x, -2.3, 2.3); let i = 1; while (i < 4 && LUK[i] < x) i++; return [ZAM[i - 1], ZAM[i], (x - LUK[i - 1]) / (LUK[i] - LUK[i - 1])]; }, [a, b, k] = w(f), [c, d, u] = w(f + dir * lead);
  const y = lerp(a.y, b.y, k), h = mix(c.h, d.h, u); h[0] += dir * .10; return { p: mix(c.p, d.p, u), h, c: mix(c.c, d.c, u), g: [0, .0, 0], w: mix(a.w, b.w, k), b: [Math.sin(f), y, Math.cos(f)], m: [-2.9, .2, 1], hl: [2, 8, 3], er: [-.9, .1, -.4], el: [.9, -.2, .1] };
}
/** Obrót o pełne koło: ciało wyprzedza ostrze, które wlecze się szeroko po prawej. th: gdzie ostrze. */
const KOLO = { p: [.3, 7.6, -.5], h: [.35, .06, 0], c: [0, .26, .14], g: [0, 0, 0], w: [-5.9, 6.6, 2.0], b: [-.90, -.08, .43], m: [-2.9, .2, 1], hl: [2, 8, 3], er: [-.9, .1, -.4], el: [.9, -.2, .1] }, ZA = 1.125;
function kolo(th) { const d = th + ZA, s = Math.sin(d), c = Math.cos(d), r = ([x, y, z]) => [c * x + s * z, y, -s * x + c * z], q = KOLO; return { ...q, p: r(q.p), w: r(q.w), b: r(q.b), hl: r(q.hl), h: [q.h[0] + d, q.h[1], q.h[2]], c: [q.c[0] + d, q.c[1], q.c[2]] }; }

export const Topielec = {
  topi(air) { return this.gotowy(air, 'Z'); },
  /** Dwie stopy w rozstawie [R, L], kolejno. */
  staje(T, a, R, L, hop = .7) { const at = this.K.pos; this.kroki(T, this.spot(at, a, R), this.spot(at, a, L), hop); },
  piety(s, t, up) { this.foot(s, t, { ...this.stay(s), up, pal: up * .8 }); },

  // ---------- zamach
  /** Zamach się zbiera. aim: kierunek cięcia (krol.js poprawia go w trakcie), pelne: obrót o całe koło. */
  zbiera(side, wind, hold, aim, pelne = false) {
    if (this.K.form === 'T') { this.zbieraT(side, wind, hold, aim); return; }
    if (!this.topi()) return; const c = this.start('zbiera', ['zamL', 'zamP'], wind + hold + .3, { frame: aim, side }), T = wind; if (c.tor.m.k[0].v[2] < .3) c.tor.m.k[0].v[0] = -2.9;
    if (pelne) { const o = this.kolo0 = Math.round((this.cur.c[0] - kolo(-Math.PI).c[0]) / TAU) * TAU, q = kolo(-Math.PI + o); this.key(T * .75, q, .8); this.key(T, q, 0); this.staje(T * .8, aim + kolo(-Math.PI).h[0], [-2.6, -1.2, -.5], [2.3, 1.4, .2]); return; }
    const f = -side * 2.3, q = luk(f, side), n = { ...q, p: [q.p[0] * 1.15, q.p[1] - .15, -1.5], c: [q.c[0] - side * .14, q.c[1] - .04, q.c[2]], w: [q.w[0], q.w[1] + .5, q.w[2]] };
    this.key(T * .30, { p: [q.p[0] * .5, 7.1, -.6], h: [q.h[0] * .7, .10, 0], c: [q.c[0] * .45, .42, q.c[2]], g: q.g }, .4, CIALO); // biodra ruszają pierwsze, broń zostaje na wodzie
    this.key(T * .80, q, 1.4); this.key(T, n, .3); if (hold) this.key(T + hold - .02, { ...n, p: [n.p[0], n.p[1] - .15, n.p[2]] }, 0);
    this.staje(T * .7, aim, side > 0 ? [-2.7, -2.0, -.9] : [-2.3, 1.7, -.1], side > 0 ? [2.3, 1.7, .1] : [2.7, -2.0, .9]);
  },
  /** Kierunek cięcia zmienia się jeszcze, gdy zamach się zbiera. */
  celuj(aim) { if (this.cue?.name === 'zbiera') this.cue.frame = aim; },
  /** Cięcie: poza zależy od tego, gdzie jest płachta wody (postep 0..1 ustawia krol.js), więc ostrze zawsze idzie z jej czołem. */
  tnieZ(side, aim, D, pelne = false) { const T = this.K.form === 'T', aud = this.K.aud, luk1 = aud ? lukA : T ? lukT : luk;
    if (!(T ? this.kl() : this.topi())) return; const K = this.K, S = this.S; this.postep = 0; this.vel = Object.fromEntries(Object.keys(this.vel).map((k) => [k, this.vel[k].map(() => 0)])); this.start('tnieZ', ['zamL', 'zamP', 'ciecie'], D + .3, { frame: aim, side, zegar: () => this.postep });
    if (pelne) {
      const o = this.kolo0 ?? 0; for (let i = 1; i <= 16; i++) this.key(i / 16, kolo(-Math.PI + o + TAU * i / 16), 0);
      const piv = this.feet.L.at.clone(), h0 = this.feet.L.yaw; for (let i = 1; i <= 8; i++) this.foot('L', i / 8, { w: piv.clone().setY(.6), yaw: h0 + TAU * i / 8, up: i < 8 ? .12 : 0 }); // zostaje na lewej nodze, prawa zatacza koło nisko nad wodą
      const r0 = this.feet.R.at.clone().sub(piv), y0 = this.feet.R.yaw; this.foot('R', .05, { ...this.stay('R'), up: .3 }); for (let i = 1; i <= 8; i++) { const a = TAU * i / 8, p = r0.clone().applyAxisAngle(V(0, 1, 0), a).add(piv); this.foot('R', .05 + .95 * i / 8, { w: p.setY(i < 8 ? 1.5 : .6), yaw: y0 + a, up: i < 8 ? .25 : 0, down: i === 8 }); } return;
    }
    for (let i = 1; i <= 10; i++) this.key(i / 10, luk1(side * (aud ? this.naLuku(i / 10) : -2.3 + 4.6 * i / 10), side, .35 * Math.sin(Math.PI * i / 10)), 0);
    const end = K.inside(K.pos.x + Math.sin(aim) * 2.4, K.pos.z + Math.cos(aim) * 2.4, 3), s = side > 0 ? 'R' : 'L', o = side > 0 ? 'L' : 'R', G = this.spot(end, aim, side > 0 ? [-2.3, 1.7, -.1] : [2.3, 1.7, .1]); // noga po stronie broni przechodzi do przodu razem z cięciem
    this.foot(s, .10, { ...this.stay(s), up: .4, down: false }); this.foot(s, .78, { ...G, hop: 1.1 }); this.foot(o, .55, this.stay(o)); this.foot(o, 1, { ...this.stay(o), yaw: this.feet[o].yaw + side * .5, up: .35, pal: .3 });
  },
  /** Po cięciu masa broni ciągnie go dalej: barki lecą za nią, biodra hamują. */
  niesie(side, pelne = false) { if (this.K.form === 'T') { this.niesieT(side); return; }
    if (!this.topi() || pelne) { if (pelne) this.unframe(); return; } const f = this.cue?.frame ?? this.K.angle; this.start('niesie', ['zamL', 'zamP'], .8, { frame: f }); const q = luk(side * 2.3, side);
    this.key(.16, { ...q, p: [q.p[0] + side * .5, q.p[1] - .5, q.p[2] + .3], h: [q.h[0] + side * .10, .10, 0], c: [q.c[0] + side * .28, .46, q.c[2] - side * .10], w: [q.w[0] - side * .6, q.w[1] - .6, q.w[2] - 1.4], b: [Math.sin(side * 2.8), -.10, Math.cos(side * 2.8)] }, .6);
    this.key(.60, { ...q, p: [q.p[0], 7.2, .2] }, .5);
  },
  /** Cięcie z góry: dźwiga ciężar z wody, przerzuca za głowę i zwala przed siebie. */
  dzwiga(T, a) { if (!this.topi()) return; const c = this.start('dzwiga', ['unosi'], T + .3, { frame: a }); if (c.tor.m.k[0].v[2] < .3) c.tor.m.k[0].v[0] = -2.7; this.key(T * .32, Z.dzwiga, .6); this.key(T * .80, Z.nadglowa, .8); this.key(T, { ...Z.nadglowa, p: [.4, 9.0, -1.4], c: [-.40, -.26, .08], b: [-.50, .64, -.58] }, 0); this.staje(T * .7, a, [-2.4, -1.5, -.5], [2.3, 1.6, .15]); },
  rozcina() { if (!this.topi()) return; const a = this.K.angle; this.start('rozcina', ['wbija'], 1.2, { frame: a }); this.key(.03, { ...Z.nadglowa, p: [0, 7.6, .6], h: [0, .10, 0], c: [0, .30, 0], w: [-.8, 12.4, 5.0], b: [0, .50, .86] }, .2); this.key(.08, Z.rozcina, .1); this.key(.17, { ...Z.rozcina, p: [0, 6.5, 1.5], c: [0, .92, 0] }, 0); this.key(.55, { ...Z.rozcina, p: [0, 7.0, 1.2], c: [0, .74, 0] }, 0); this.piety('R', .12, .5); },

  // ---------- rafa
  kotwiczy(T, a) { if (!this.topi()) return; const c = this.start('kotwiczy', ['unosi'], T + .4), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.6); this.key(T * .28, { ...Z.dzwiga, h: [-.1, .16, 0], c: [-.2, .50, .06] }, .5, CIALO); this.key(T * .82, Z.kotwiczy, .7); this.key(T, { ...Z.kotwiczy, p: [0, 8.2, -.7], c: [0, -.22, 0] }, 0); this.staje(T * .7, a, [-2.4, .1, -.4], [2.4, .3, .4]); },
  /** Wbija ostrze i wisi na nim. dlugo: ile jeszcze napiera, gdy rafa rośnie. */
  wbity(dlugo = 0) { if (!this.topi()) return; this.start('wbity', ['wbija'], 1.2 + dlugo, { frame: this.K.angle }); this.key(.08, Z.wbity, .1); this.key(.16, { ...Z.wbity, p: [0, 6.5, .3], c: [0, .74, 0], g: [0, .25, 0] }, 0); this.key(.42, Z.wbity, 0); for (let i = 0, t = .8; t < dlugo; i++, t += .5) { const x = i % 2 ? -1 : 1; this.key(t, { ...Z.wbity, p: [x * .35, 6.7, .4], h: [x * .12, .20, 0], c: [x * .26, .66, x * .05] }, 0); } },

  /** Krótkie uderzenie w dno: wyrasta zasłona. */
  stuka(T) { if (!this.topi()) return; const c = this.start('stuka', ['wbija'], T + 1.2), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.5); this.key(T * .6, { ...Z.kotwiczy, p: [0, 7.8, -.3], c: [0, .10, 0], w: [-.8, 13.4, 2.6] }, .4); this.key(T, Z.wbity, 0); this.key(T + .08, { ...Z.wbity, p: [0, 6.6, .3], c: [0, .72, 0] }, 0); this.key(T + .5, Z.wbity, 0); this.staje(T, this.K.angle, [-2.3, .1, -.4], [2.3, .3, .4], .5); },

  // ---------- odpływ
  sciaga(T, a) { if (!this.topi()) return; const c = this.start('sciaga', ['unosi'], T + .3, { frame: a }), m = c.tor.m.k[0].v; if (m[2] > .3) { this.pusc(m[0]); } this.key(T * .30, Z.siegaW, .8); this.key(T * .42, { ...Z.siegaW, p: [.2, 7.0, 1.1] }, 0); this.key(T * .88, Z.ciagnieW, .8); this.key(T, { ...Z.ciagnieW, p: [-.6, 7.4, -1.9], c: [-.88, .0, .12] }, 0); this.staje(T * .5, a, [-2.6, -1.9, -.8], [2.4, 1.7, .1]); },
  pcha() { if (!this.topi()) return; const K = this.K; this.start('pcha', ['wbija'], 1.4, { frame: K.angle }); this.key(.10, Z.pchaW, .3); this.key(.20, { ...Z.pchaW, p: [.2, 7.0, 1.8], c: [.62, .64, -.04] }, 0); this.key(.75, { ...Z.pchaW, p: [.2, 7.5, 1.2], c: [.45, .50, -.04] }, 0); this.piety('R', .14, .55); },

  // ---------- dwór topielców
  dwor(obie = false) {
    if (!this.topi()) return; const c = this.start('dwor', ['dwor'], 12, { nogi: ROZSTAW_Z.czeka, chod: true }); if (c.tor.m.k[0].v[2] > .3) this.pusc(c.tor.m.k[0].v[0]);
    if (obie) { this.key(.22, Z.siegaD, .4); this.key(.62, Z.obieD, .6); this.key(1.7, { ...Z.obieD, p: [0, 8.1, -.6], c: [0, .04, 0] }, 0); return; }
    this.key(.32, Z.siegaD, .5); this.key(.80, Z.wzywaD, .7); for (let i = 1; i < 8; i++) { const x = i % 2; this.key(.8 + i * .95, x ? { ...Z.wzywaD, p: [.1, 7.5, .3], c: [.24, .38, .06], hl: [3.8, 9.0, 6.2] } : Z.wzywaD, .4); } // co chwilę znów unosi dłoń i wyciąga następnych
  },

  // ---------- kotwica
  mierzy(T) { if (!this.topi()) return; const c = this.start('mierzy', ['zamierz'], T + 1.6), a = this.K.toPlayer(); if (c.tor.m.k[0].v[2] > .3) this.pusc(c.tor.m.k[0].v[0]); this.key(T * .30, { p: [-.8, 7.0, -.5], h: [-.40, .14, 0], c: [-.70, .46, .16], g: [0, 0, 0] }, .4, CIALO); this.key(T * .92, Z.mierzy, 1); this.staje(T * .8, a, [-2.8, -2.4, -1.0], [2.2, 2.2, .1]); },
  /** Znacznik już leży: odchyla się jeszcze dalej i zastyga. */
  napinaZ(T, a) { if (!this.topi()) return; this.start('napinaZ', ['zamierz'], T + .3, { frame: a }); this.key(T * .70, Z.mierzyN, .4); this.key(T - .11, Z.mierzyN, 0); this.key(T, { ...Z.mierzyN, p: [-.5, 7.2, -.6], h: [-.15, .10, 0], c: [-.35, .18, .05], w: [-3.4, 13.0, 1.2], b: [.02, .02, 1], hl: [3.0, 9.6, 5.0] }, .5); /* rusza z biodra tuż przed wypuszczeniem */ this.staje(T * .6, a, [-2.8, -2.6, -1.0], [2.2, 2.4, .1], .5); },
  /** Rzut: T = kiedy halabarda się wbije i łańcuch szarpnie lewą ręką. */
  rzuca(T, a) { if (!this.topi()) return; T = Math.max(T, .2); this.start('rzuca', ['rzut'], T + 1, { frame: a }); this.key(.05, Z.rzuca, .1); this.key(.13, Z.przerzut, .2); this.key(T, { ...Z.przerzut, p: [.5, 7.0, 1.7], c: [.80, .56, -.10] }, 0); this.key(T + .03, Z.szarpie, 0); this.piety('R', .10, .7); },
  /** Łańcuch w pięściach: zapiera się przed szarpnięciem. */
  zapiera(T) { if (!this.topi()) return; const a = this.K.angle; this.start('zapiera', ['ciag'], T + .4, { lina: true }); this.key(.10, Z.szarpie, 0, [...CIALO, 'hl', 'el']); this.key(T * .55, Z.zapiera, .4); this.key(T, Z.zapieraN, 0); this.staje(T * .6, a, [-2.2, 2.0, 0], [2.6, -2.2, .8], .5); },
  /** Zamiata łańcuchem: ciało kręci się z nim i odchyla się na zewnątrz, stopy dreptają dookoła. */
  zamiata(side, kat, D, a) {
    if (!this.topi()) return; this.last = {}; this.start('zamiata', ['ciag'], D + .5, { lina: true }); const q = Z.zapieraN; this.key(D * .3, { ...q, p: [-side * .8, 7.2, -2.5], h: [side * .45, -.06, 0], c: [side * .70, .04, side * .14] }, .3); this.key(D * .75, { ...q, p: [-side * .9, 7.4, -2.1], h: [side * .40, 0, 0], c: [side * .85, .10, side * .18], hl: [side * 2.6, 8.4, .8] }, 0); this.key(D, { ...Z.zapiera, p: [0, 7.1, -1.2], c: [side * .3, .24, 0] }, 0);
    const n = 4; for (let i = 0; i < n; i++) { const s = (i % 2 === 0) === side > 0 ? 'L' : 'R', t = D * i / n, g = this.spot(this.K.pos, a + side * kat * Math.min(1, (i + 1.6) / n), s === 'R' ? [-2.2, 1.4, -.1] : [2.4, -1.4, .5]); if (i < 2) this.foot(s, Math.max(.01, t), this.stay(s)); else this.foot(s, t, { ...this.last[s] }); this.foot(s, t + D * .30, { ...g, hop: .5 }); this.last[s] = g; }
  },
  /** Przyciąga się po łańcuchu: zebranie, a potem sunie po wodzie z nogami w tyle. */
  sunieZ() { if (!this.topi()) return; this.start('sunieZ', ['rzut'], 3, { lina: true, frame: this.K.angle }); this.key(.10, Z.sunie, .2); for (const [s, x] of [['R', -1], ['L', 1]]) { this.foot(s, .02, { ...this.stay(s), up: .5, down: false }); this.foot(s, .12, { l: [x * 1.5, .9, s === 'R' ? -5.6 : -4.2], up: 1.0, obrot: x * .15 }); } },
  /** Ląduje na wbitej halabardzie i wali nią w dno. */
  laduje_Z() { if (!this.topi()) return; const a = this.K.angle; this.start('laduje_Z', ['wbija'], 1.1, { frame: a }); this.pusc(2.4); this.key(.07, { ...Z.wbity, p: [0, 5.6, .6], h: [0, .26, 0], c: [0, .86, 0] }, .1); this.key(.18, { ...Z.wbity, p: [0, 5.3, .5], h: [0, .26, 0], c: [0, .90, 0], g: [0, .2, 0] }, 0); this.key(.62, { ...Z.wbity, p: [0, 6.7, .2] }, .3); const at = this.K.pos; this.foot('R', .05, this.spot(at, a, [-2.5, 1.5, -.3])); this.foot('L', .08, this.spot(at, a, [2.4, -2.3, .5])); },
  /** Obchodzi halabardę z napiętym łańcuchem: ciężar cały czas odchylony od niej. */
  obchodzi(side, D) { if (!this.topi()) return; this.start('obchodzi', ['ciag'], D + .4, { lina: true }); const [w, z] = side > 0 ? ['R', 'L'] : ['L', 'R']; /* w: noga prowadząca */ this.key(.12, Z.szarpie, 0, [...CIALO, 'hl', 'el']); const q = { ...Z.zapieraN, p: [0, 7.4, -2.3], c: [.45, .02, -side * .12], h: [.25, -.06, -side * .05] }; this.key(.45, q, .4); for (let i = 1; i < 5; i++) this.key(.45 + (D - .45) * i / 4, { ...q, p: [0, i % 2 ? 7.2 : 7.6, i % 2 ? -2.5 : -2.0], c: [i % 2 ? .62 : .40, i % 2 ? -.04 : .08, q.c[2]] }, 0);
    // przy tej prędkości nie da się iść: ciężar wlecze go bokiem po wodzie, a on odpycha się co chwilę tylną nogą
    this.foot(w, .03, { ...this.stay(w), up: .2, down: false }); this.foot(w, .22, { l: [-side * 2.6, .7, .9], obrot: -side * .75, up: .08 }); this.foot(z, .12, { ...this.stay(z), up: .3, down: false }); const n = Math.round((D - .3) / .62), T = (D - .3) / n;
    for (let i = 0; i < n; i++) { const t = .3 + i * T; this.foot(z, t, { l: [side * 1.7, .7, -1.3], obrot: -side * .5, up: .1 }); this.foot(z, t + T * .45, { l: [side * 3.9, .8, -1.7], obrot: -side * .4, up: .5 }); this.foot(z, t + T * .6, { l: [side * 3.7, 1.7, -1.8], obrot: -side * .4, up: .7 }); this.foot(w, t + T * .45, { l: [-side * 2.9, .7, 1.1], obrot: -side * .75, up: .06 }); this.foot(w, t + T, { l: [-side * 2.4, .7, .8], obrot: -side * .75, up: .1 }); }
    this.foot(z, D, { l: [side * 1.7, .7, -1.3], obrot: -side * .5, up: .1 }); },
  /** Ściąga halabardę prosto do siebie. */
  zwija(T) { if (!this.topi()) return; this.start('zwija', ['ciag'], T + 1.4, { lina: true }); this.key(.10, Z.szarpie, 0, [...CIALO, 'hl', 'el']); this.key(T, Z.zapiera, .3); this.key(T + .22, { ...Z.zapieraN, hl: [3.2, 7.4, -1.6], c: [.85, .0, -.08] }, .2); this.key(T + .7, Z.zapieraN, 0); this.staje(T * .8, this.K.angle, [-2.2, 2.0, 0], [2.6, -2.2, .8], .5); },
  /** Halabarda wróciła do ręki: jej pęd cofa go o pół kroku. */
  lapie() { if (this.nowe && this.K.form === 'Z') this.cios(1.3, 0, -1); },

  // ---------- oddech, ogłuszenie, przejście, trafienia
  oddycha(T) { if (!this.topi()) return; const c = this.start('oddycha', ['oddech'], T + 1), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.4); this.key(.5, Z.oddech, .6); for (let i = 1; .5 + i * .55 < T + .6; i++) this.key(.5 + i * .55, i % 2 ? { ...Z.oddech, p: [0, 7.6, -.9], c: [.05, .54, .05], g: [0, .42, .06] } : Z.oddech, 0); this.staje(.45, this.K.angle, [-2.2, -.6, -.4], [2.2, .4, .4], .5); },
  osuwa(T) {
    if (!this.topi()) return; const K = this.K, a = K.angle, at = K.pos; const c = this.start('osuwa', ['kleczy'], T + .5, { frame: a }), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.4); const krotko = T < 2;
    this.key(.18, { ...Z.chwieje, m: [2.4, -2.4, 0] }, .4); this.key(.62, { ...Z.kleka, p: [.4, 5.4, -1.4] }, .7); this.key(.92, { ...Z.kleka, p: [.6, 3.9, -1.4], c: [.30, .80, -.20] }, .5);
    this.foot('R', .05, this.stay('R')); this.foot('R', .34, { ...this.spot(at, a, [-2.0, 2.3, -.1]), hop: .8 }); this.foot('L', .34, this.stay('L')); const L = this.spot(at, a, [1.7, -3.4, .1]); L.w.setY(1.15); this.foot('L', .72, { ...L, up: 1.25, hop: .4 });
    if (krotko) { this.key(T, Z.kleka, 0); return; }
    this.key(1.7, Z.kleka, 0); this.key(2.05, { ...Z.kleka, p: [.4, 4.3, -1.2], g: [0, -.05, -.08] }, 0); this.key(2.45, Z.patrzy, .5); this.key(T - .5, { ...Z.patrzy, p: [0, 4.9, -.5], c: [-.25, .24, .06] }, 0); this.key(T + .1, Z.wstaje, .4);
    this.foot('L', T - .42, { ...L, up: 1.25 }); this.foot('L', T - .02, { ...this.spot(at, a, [1.9, -.6, .3]), hop: .5 });
  },
  /** Przejście do fazy II: podnosi halabardę i uderza drzewcem w dno. */
  wznosiD(T) { if (!this.topi()) return; const c = this.start('wznosiD', ['unosi'], T + .3), m = c.tor.m.k[0].v; if (m[0] < 0 || m[2] < .3) this.pusc(2.5); this.key(T * .25, { p: [-.2, 7.0, -.2], h: [0, .16, 0], c: [-.1, .50, .05], g: [0, .1, 0] }, .3, CIALO); this.key(T * .85, Z.wznosiD, .5); this.key(T, { ...Z.wznosiD, p: [0, 8.2, -.6], c: [0, -.16, 0] }, 0); this.staje(T * .7, this.K.toPlayer(), [-2.2, -.2, -.4], [2.2, .2, .4]); },
  uderzaD() { if (!this.topi()) return; this.start('uderzaD', ['wbija'], 1.4, { frame: this.K.angle }); this.key(.09, Z.uderzaD, .1); this.key(.18, { ...Z.uderzaD, p: [0, 6.6, .8], c: [0, .62, 0] }, 0); this.key(.7, { ...Z.uderzaD, p: [0, 8.3, .2], c: [0, .08, 0], g: [0, -.12, 0], w: [-.9, 8.6, 4.3], m: [2.5, -3.2, 1] }, 0); /* ciężar schodzi: plecy się prostują */ },
  /** Trafienie: krótkie szarpnięcie w stronę, w którą leci cios. Duży cios rusza barkami, drobne strzały ledwie je trącają. */
  /** Mocny cios odrzuca całe ciało. Drobne strzały tylko miękko odsuwają bark, najwyżej co półtorej sekundy, a w trakcie ataku wcale: mag strzela bez przerwy, więc ciało ciągle by podrygiwało. */
  trafiony(dmg, from) {
    if (!this.nowe || this.K.form === 'P' || this.cue?.name === 'osuwa') return; const K = this.K, now = K.G.time, a = Math.atan2(K.pos.x - (from?.x ?? K.prey.pos.x), K.pos.z - (from?.z ?? K.prey.pos.z)) - K.angle, x = Math.sin(a), z = Math.cos(a), atak = this.cue && !this.cue.nogi;
    if (dmg >= 90) { if (!(now - (this.mocny ?? -9) < .4)) { this.mocny = this.lekki = now; this.cios(clamp(dmg / 160, .6, 1.2) * (atak ? .6 : 1), x, z); } } else if (!atak && dmg >= 5 && !(now - (this.lekki ?? -9) < 1.5)) { this.lekki = now; (this.traf ??= []).push({ t: 0, k: clamp(dmg / 40, .5, 1), x, z, lekki: true, bok: x < 0 ? -1 : 1 }); }
  },
  /** Reakcje się dodają: nowa zaczyna się od zera, a poprzednia dogasa, więc ciało nigdy nie przeskakuje. */
  cios(k, x, z) { (this.traf ??= []).push({ t: 0, k, x, z, bok: this.sz?.bok ?? 1 }); if (this.traf.length > 4) this.traf.shift(); },
  /** Suma reakcji: m całe ciało, b sam bark. gasnie: jak szybko wraca po mocnym ciosie. */
  odrzut(dt, gasnie) {
    const o = { x: 0, z: 0, s: 0, bark: 0 }; if (!this.traf) return o; for (const T of this.traf) { T.t += dt; if (T.lekki) { const u = Math.min(1, T.t / .75); o.bark += T.bok * T.k * Math.sin(Math.PI * Math.sqrt(u)) ** 2; continue; } const e = T.k * smooth(T.t / .07) * Math.exp(-Math.max(0, T.t - .07) * gasnie); o.x += T.x * e; o.z += T.z * e; o.s += T.bok * e; }
    this.traf = this.traf.filter((T) => T.t < (T.lekki ? .75 : 1.6)); return o;
  },
  dodajZ(o, dt) {
    const T = this.odrzut(dt, 5.5); o.p[0] += T.x * .55; o.p[2] += T.z * .75; o.c[1] += T.z * .30; o.c[2] -= T.x * .22; o.c[0] += T.x * .20 + T.bark * .055;
    const C = this.cue, L = C?.lina && this.K.linaDo; this.lina = clamp((this.lina ?? 0) + (L ? dt : -dt) / .14, 0, 1); if (!L) { const Q = this.pusta; if (Q && this.lina > 0) { const k = smooth(this.lina); o.q = { ...o.q, w: mix(o.q.w, Q[0], k), b: mix(o.q.b, Q[1], k) }; } else this.pusta = null; return; } // puszcza łańcuch płynnie, nie w jednej klatce
    const K = this.K, S = this.S, a = K.angle, s = Math.sin(a), c = Math.cos(a), x = L.x - K.pos.x, z = L.z - K.pos.z, { T: at, Qc } = (() => { const Qc = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.c[1], o.c[0], o.c[2], 'YXZ')), Qh = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.h[1], o.h[0], o.h[2], 'YXZ')); return { T: this.cialo.spine(V(...o.p), Qh, Qc, 1).T, Qc }; })();
    const hl = V(...o.q.hl).applyQuaternion(Qc).add(at), to = V((x * c - z * s) / S, L.y / S, (x * s + z * c) / S), d = to.sub(hl), len = d.length() || 1, b = d.divideScalar(len), w = hl.clone().addScaledVector(b, 2.7); w.y -= Math.min(.9, len * S * .03) * Math.sin(Math.PI * Math.min(.5, 2.7 / len)) / S; // środek pięści leży na ogniwach, razem z ich zwisem
    const inv = Qc.invert(), k = smooth(this.lina), W = w.sub(at).applyQuaternion(inv), B = b.applyQuaternion(inv); this.pusta = [[W.x, W.y, W.z], [B.x, B.y, B.z]]; o.q = { ...o.q, w: mix(o.q.w, [W.x, W.y, W.z], k), b: mix(o.q.b, [B.x, B.y, B.z], k) };
  },
};
