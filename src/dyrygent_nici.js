/**
 * Nici prowadzą Dyrygenta: która nić, kiedy i jak mocno go pociąga, a kiedy luzuje.
 * Z tego samego planu czyta ciało (dyrygent_taniec.js) i palce olbrzymich dłoni (rece.js); palce są o chwilę wcześniej, więc widać, kto tu kim rusza.
 * Nić na dłoń: 0 korona, 1 nadgarstek, 2 łokieć, 3 bark, 4 kolano (kolejność jak w TIED w rece.js).
 */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const KORONA = 0, DLON = 1, LOKIEC = 2, BARK = 3, KOLANO = 4;
/** Siła w aktach: subtelnie, wyraźniej, gwałtownie. */
const SILA = [.7, 1.05, 1.75], PRZED = [.24, .19, .13], PO = [.62, .5, .36];
/** Garda: co pociąga na kolejnych uderzeniach. [strona, nić, siła] */
const GARDA = [
  [[['L', DLON, .7]], [], [['L', KORONA, .5], ['R', KORONA, .5]]],
  [[['R', BARK, .8], ['L', KOLANO, .4]], [['L', BARK, .8], ['L', DLON, .7]]],
  [[['R', DLON, .8], ['R', BARK, .6]], [['L', KORONA, .8]], [['L', DLON, 1], ['L', BARK, .7]], [['R', KORONA, .7], ['R', BARK, .5]]],
];
export class Nici {
  constructor() { this.clear(); this.act = 1; this.moc = 1; }
  clear() { this.l = []; }
  /** Nowy plan od chwili b: przyszłe pociągnięcia znikają, trwające dochodzą do końca. */
  od(b) { this.l = this.l.filter((e) => e.t < b + .02 && e.t > b - 3 && !e.t1 && !e.stale); }
  /** Szarpnięcie z największą siłą w chwili t. */
  ciag(t, s, i, k = 1) { this.l.push({ t, s, i, k }); }
  /** Nić puszcza: od t przez d ćwierćnut ciało opada i zostaje podjęte. */
  luz(t, d, k = 1) { this.l.push({ t, d, k, luz: true }); }
  /** Nici zwisają bezwładnie przez cały czas od t do t1 (ogłuszenie). */
  wiotkie(t, t1, k = 1) { this.l.push({ t, d: t1 - t, k, luz: true, stale: true }); }
  /** Nić trzyma napięcie od t do t1 (fermata). */
  trzymaj(t, t1, s, i, k = 1) { this.l.push({ t, t1, s, i, k }); }
  /** Stan w chwili b: R/L napięcie pięciu nici, z luz, w kontra (ciało szarpie się z nicią; prawie tylko w akcie III). */
  at(b, garda = 0) {
    const a = clamp(this.act, 1, 3) - 1, F = SILA[a] * this.moc, pre = PRZED[a], post = PO[a], o = { R: [0, 0, 0, 0, 0], L: [0, 0, 0, 0, 0], z: 0, w: 0 };
    const pull = (t, s, i, k) => { const u = b - t; if (u < -pre || u > 1.6) return; const e = u < 0 ? smooth((u + pre) / pre) : 1 - smooth(u / post); o[s][i] = Math.max(o[s][i], e * k * F); if (a && u > 0) o.w += (s === 'R' ? -1 : 1) * k * (i === KORONA ? .4 : 1) * smooth(u / .16) * Math.sin(u * 9.4) * Math.exp(-u * 4.2) * (a === 2 ? 1 : .3); };
    for (const e of this.l) if (e.t1) o[e.s][e.i] = Math.max(o[e.s][e.i], e.k * F * smooth((b - e.t) / .5) * (1 - smooth((b - e.t1) / .12))); else if (e.stale) o.z = Math.max(o.z, e.k * smooth((b - e.t) / .35) * (1 - smooth((b - e.t - e.d + .15) / .15))); else if (!e.luz) pull(e.t, e.s, e.i, e.k); else { const u = (b - e.t) / e.d; if (u > 0 && u < 1) o.z = Math.max(o.z, e.k * (u < .4 ? smooth(u / .4) : 1 - smooth((u - .4) / .6)) * (.75 + .25 * a)); }
    if (garda > 0) { const G = GARDA[a]; for (let n = Math.floor(b) - 1; n <= Math.floor(b) + 1; n++) { const g = G[((n % G.length) + G.length) % G.length]; for (const [s, i, k] of g) pull(n, s, i, k * garda * (a === 2 ? 1.05 : .8)); if (g.length) { const u = (b - n - .3) / .55; if (u > 0 && u < 1) o.z = Math.max(o.z, .4 * garda * Math.sin(Math.PI * u) ** 2); } } }
    for (const s of ['R', 'L']) { for (let i = 0; i < 5; i++) o[s][i] = Math.min(o[s][i], i === BARK ? 1.75 : 2.3); }
    o.w = clamp(o.w, -1.2, 1.2); return o;
  }
}
