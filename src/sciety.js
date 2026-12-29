import * as THREE from 'three';
import { toon } from './toon.js?v=cb0275b6';
import { cloth, stroke, folds, damask, painted, ROUND } from './stroj.js?v=cb0275b6';
import { Ogien, CALM, GOLD, flames } from './ogien.js?v=cb0275b6';
import { Aura, MAG, ZAR_W, ZAR_C } from './plomien.js?v=cb0275b6';

/**
 * Wygląd maga „Ścięty” (model: modele/mag.py). Z pustego karku bucha ogień (ogien.js), a w dłoni jest smukły kostur „Grot” z kamieniem w kolorze zaklęcia.
 * Tu są malowane materiały i wszystko, co żyje własnym życiem: łańcuchy i powróz się bujają, kamień i brzegi kostura świecą razem z ogniem.
 * Kopie maga (Sobowtór, odbicia, powidoki) i jego cień korzystają z uproszczonego ciała z tego samego pliku.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SCALE = 1.18, NECK = [0, 1.512, .010];
const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---------- kolory: prawie czarny strój z nutą śliwki, a odcinają się jasne brzegi, żebra i ogień
const C = {
  frak: 0x1f1726, satyna: 0x15111b, podszewka: 0x5a1730, brokat: 0x221a2b, kolnierz: 0x5a5160, lamowka: 0xe8e4ee, haft: 0x8f889c, haftK: 0x5b5066, haftP: 0x5f566b, zebro: 0xd9d4df, skora: 0x33282f, buty: 0x25212b,
  rekawica: 0x221f29, koronka: 0x363140, lina: 0x8c7a5a, zelazo: 0x565a6c, stal: 0xb4bccf, srebro: 0xd4d8e6, nogi: 0x1d1a25, drewno: 0x46333c, ostrze: 0xdfe5f2, lustro: 0x9fb4dc, brzeg: 0xf2eff8, skoraG: 0x3b3040,
};
const LIFT = { frak: 0x050308, satyna: 0x040306, brokat: 0x050308, srebro: 0x1c1e28, stal: 0x14161e, ostrze: 0x2a2e3c, lustro: 0x1c2844, lamowka: 0x2a2832, kolnierz: 0x08070b, zebro: 0x1b1922 }; // tyle widać nawet w cieniu
const WEAVE = '#4b3d57', INK = '#060409';
const scratch = (g, w, h, n, col, a, s = 5) => { const R = rnd(s); for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, l = 10 + R() * 46, k = R() * 6.28; stroke(g, [[x, y], [x + Math.cos(k) * l * .5 + 3, y + Math.sin(k) * l * .5], [x + Math.cos(k) * l, y + Math.sin(k) * l]], 2 + R() * 4, col, a * (.4 + R() * .6)); } };
/** Rysunki na materiałach: tkany wzór, fałdy tuszem, przetarcia i rysy. */
const DRAW = {
  frak: () => cloth(2048, 2048, .18, 1.5, (c) => {
    const { g, w: W, h: H, X, Y } = c; damask(g, W, H, 118, WEAVE, .42); folds(c, 30, .02, .98, .20, 1.06, '#5d4c6b', 7); const R = rnd(9);
    for (let i = 0; i < 70; i++) { const u = R(), y = .22 + R() ** 2 * .5; stroke(g, [[X(u), Y(y)], [X(u) + 10, Y(y + .015)], [X(u) + 4, Y(y + .04)]], 5 + R() * 9, '#cfc4e6', .10); }
    const gr = g.createLinearGradient(0, Y(.52), 0, Y(.18)); gr.addColorStop(0, 'rgba(10,6,16,0)'); gr.addColorStop(1, 'rgba(6,4,9,.55)'); g.fillStyle = gr; g.fillRect(0, Y(.52), W, H); }),
  podszewka: () => cloth(1024, 1024, .18, 1.5, ({ g, w: W, h: H }) => { damask(g, W, H, 85, '#ffffff', .09); for (let i = 0; i < 26; i++) stroke(g, [[i / 26 * W, H], [(i + .2) / 26 * W, H * .3]], 13, INK, .42); }),
  brokat: () => cloth(1024, 512, .85, 1.5, ({ g, w: W, h: H }) => { damask(g, W, H, 31, '#6f627c', .85); }),
  rekaw: () => cloth(1024, 1024, -.56, .1, ({ g, w: W, h: H, X, Y }) => { damask(g, W, H, 120, WEAVE, .44); for (let i = 0; i < 9; i++) stroke(g, [[X(i / 9), Y(-.245)], [X(i / 9 + .06), Y(-.262)], [X(i / 9 + .13), Y(-.25)]], 15, INK, .6); }),
  buty: () => cloth(1024, 1024, -.55, .12, ({ g, w: W, h: H, X, Y }) => { scratch(g, W, H, 230, '#8d8198', .20); scratch(g, W, H, 160, INK, .5, 11); for (const u of [.25, .75]) for (let k = 0; k < 40; k++) { const y = .04 - k * .013; g.fillStyle = '#9a8ea8'; g.globalAlpha = .7; g.fillRect(X(u) - 3, Y(y), 6, 9); g.globalAlpha = 1; } }),
};
/** Która część dostaje który rysunek i środek jej osi względem punktu obrotu (jak PIVOT w modele/mag.py). */
const PAINT = { body_frak: 'frak', tails_frak: 'frak', body_brokat: 'brokat', hips_brokat: 'brokat', tails_podszewka: 'podszewka', armL_frak: 'rekaw', armR_frak: 'rekaw', foreL_frak: 'rekaw', foreR_frak: 'rekaw', shinL_buty: 'buty', shinR_buty: 'buty' };
const AXIS = { tails: [0, 1.10, 0], foreL: [-.035, -.27, .035], foreR: [.035, -.27, .035] };
function rest(key, geo) { // położenie w spoczynku: wzór trzyma się materiału także wtedy, gdy poły falują; rękaw jest zgięty, więc oś wzoru idzie za łokciem
  if (geo.attributes.aRest) return; const p = geo.attributes.position, r = new Float32Array(p.count * 3), [ox, oy, oz] = AXIS[key] ?? [0, 0, 0], arm = /^(arm|fore)/.test(key), s = key.endsWith('L') ? -1 : 1;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + oy, b = arm ? Math.max(0, 1 - Math.abs(y + .27) / .27) : 0; r.set([p.getX(i) + ox - b * .035 * s, y, p.getZ(i) + oz - b * .035 + (arm ? Math.max(0, -y - .27) / .23 * .045 : 0)], i * 3); }
  geo.setAttribute('aRest', new THREE.BufferAttribute(r, 3));
}
/** Blask ognia na krawędziach ciemnego stroju: dzięki niemu sylwetka nie ginie w czarnej sali. */
const RIM = { value: new THREE.Color(0, 0, 0) };
function rimmed(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.uniforms.uRim = RIM; s.fragmentShader = `uniform vec3 uRim;\n${s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 rn = normalize(normal); float rq = 1. - abs(dot(rn, normalize(vViewPosition))); outgoingLight += uRim * smoothstep(.60, .66, rq) * (.35 + .65 * smoothstep(-.2, .5, rn.y)); }
    #include <opaque_fragment>`)}`; };
  m.customProgramCacheKey = () => key + 'brzeg'; return m;
}
/** Światło ognia z karku i z ostrza na stroju: twarde stopnie, jak reszta cieni. */
const ZW = { value: ZAR_W }, ZC = { value: ZAR_C };
function warmed(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.uniforms.uZW = ZW; s.uniforms.uZC = ZC; s.fragmentShader = `uniform vec3 uZW[2], uZC[2];\n${s.fragmentShader.replace('#include <opaque_fragment>', `for (int i = 0; i < 2; i++) if (uZC[i].b > .001) { vec3 zd = (viewMatrix * vec4(uZW[i], 1.)).xyz + vViewPosition; float zl = length(zd), zk = (.30 + .70 * dot(normalize(normal), zd / zl)) / (1. + zl * zl * 16.); zk = .45 * smoothstep(.05, .08, zk) * zk * 2. + .55 * smoothstep(.22, .26, zk) + .35 * smoothstep(.45, .5, zk); outgoingLight += uZC[i] * zk * (diffuseColor.rgb * .9 + .045); }
    #include <opaque_fragment>`)}`; };
  m.customProgramCacheKey = () => key + 'zar'; return m;
}
let MATS = null;
function materials() { // malowane raz, przy starcie
  if (MATS) return MATS; const M = MATS = {}, ink = (n) => toon({ color: C[n], hatch: true, side: THREE.DoubleSide, emissive: LIFT[n] ?? 0 }), flat = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...o });
  for (const n of Object.keys(C)) M[n] = ink(n); for (const n of ['satyna', 'buty', 'nogi', 'rekawica', 'skora', 'kolnierz', 'drewno']) rimmed(M[n]);
  for (const [n, d] of [['frak', 'frak'], ['podszewka', 'podszewka'], ['brokat', 'brokat'], ['frak', 'rekaw'], ['buty', 'buty']]) M['*' + d] = rimmed(painted(ink(n), DRAW[d](), ROUND, 'sciety'));
  for (const m of Object.values(M)) warmed(m);
  M.kontur = M.tusz = flat(.010, .007, .018); M.oczy = flat(1, 1, 1); M.slad = flat(1, 1, 1); M.shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  M.studs = Array.from({ length: 7 }, () => flat(1, 1, 1, { side: THREE.DoubleSide })); M.ribs = Array.from({ length: 7 }, () => warmed(ink('zebro'))); return M;
}
/** Siedem ćwieków jest w jednej siatce: każdy dostaje swój materiał. */
function studs(geo) {
  const p = geo.attributes.position, x = geo.index, by = Array.from({ length: 7 }, () => []); for (let i = 0; i < x.count; i += 3) { const id = [0, 1, 2].map((k) => x.getX(i + k)), y = id.reduce((s, k) => s + p.getY(k), 0) / 3; by[clamp(Math.round((1.425 - y) / .0445), 0, 6)].push(...id); }
  geo.setIndex(by.flat()); geo.clearGroups(); let s = 0; by.forEach((b, i) => { geo.addGroup(s, b.length, i); s += b.length; }); return geo;
}

const EMBER = new THREE.Color(.03, .006, .08), A = V(), B = V(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();

export class Sciety {
  constructor(player, model) {
    this.P = player; const M = this.M = materials(), chest = player.chest, groups = { body: chest, staff: player.staffBody }; this.lite = {}; this.hanging = [];
    this.fire = new Ogien(); this.fire.group.position.set(...NECK); chest.add(this.fire.group); this.aura = new Aura();
    for (const o of [...model.children]) {
      const [key, raw, nr] = o.name.split('_'), n = raw.replace(/\.?\d+$/, '');
      if (key === 'lekki') { this.lite[n] = o.geometry; continue; }
      if (n === 'zebro') o.material = M.ribs[+nr[0]]; else if (n === 'cwiek') { studs(o.geometry); o.material = M.studs; } else { const d = PAINT[`${key}_${n}`]; if (d) rest(key, o.geometry); o.material = d ? M['*' + d] : key === 'tails' && n === 'haft' ? M.haftP : M[n]; }
      if (!o.material) throw new Error('mag: brak materiału ' + o.name);
      o.castShadow = false; o.frustumCulled = key !== 'tails'; o.renderOrder = 0;
      if (key.startsWith('wisi')) this.hang(key.slice(4).replace(/\d$/, ''), o, groups); else (groups[key] ?? player[key]).add(o);
    }
    // cień rzuca uproszczone ciało, niewidoczne dla kamery: 15 tysięcy trójkątów zamiast 170
    this.shadows = Object.entries(this.lite).map(([k, g]) => { const o = new THREE.Mesh(g, M.shadow); o.name = 'cien_' + k; o.castShadow = true; o.frustumCulled = k !== 'tails'; (groups[k] ?? player[k]).add(o); return o; });
    this.bones = [player.mesh, player.body, player.low, player.hips, player.torso, chest, player.tails, player.armL, player.armR, player.foreL, player.foreR, player.bootL, player.bootR, player.shinL, player.shinR, player.staff, player.staffBody, player.miecz, player.crystal, this.fire.group];
    this.keys = ['', '', '', 'hips', '', 'body', 'tails', 'armL', 'armR', 'foreL', 'foreR', 'bootL', 'bootR', 'shinL', 'shinR', '', 'staff', 'miecz', '', '*'];
    this.reset();
  }
  reset() { this.fire.reset(); this.aura.hide(); this.fresh = true; for (const h of this.hanging) h.fresh = true; }

  /** Rzecz na zaczepie: wahadło o jednym ciężarku. */
  hang(key, o, groups) {
    const pin = new THREE.Group(); pin.position.copy(o.position); o.position.set(0, 0, 0); pin.add(o); (groups[key] ?? this.P[key]).add(pin); o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(V()), rope = key === 'body';
    this.hanging.push({ pin, dir: c.clone().normalize(), len: Math.max(.05, c.length() * 1.3) * SCALE, max: rope ? .42 : key === 'miecz' ? 1.3 : .95, damp: rope ? 5 : 2.4, p: V(), v: V(), at: V(), fresh: true });
  }
  swing(dt) {
    for (const h of this.hanging) {
      const top = h.pin.parent, m = top.matrixWorld, at = A.copy(h.pin.position).applyMatrix4(m); top.getWorldQuaternion(Q); const rest = B.copy(h.dir).applyQuaternion(Q);
      if (h.fresh || at.distanceTo(h.at) > 2) { h.p.copy(at).addScaledVector(rest, h.len); h.v.set(0, 0, 0); h.fresh = false; } h.at.copy(at);
      const n = Math.min(4, Math.ceil(dt * 120)), s = n ? Math.min(dt, .05) / n : 0;
      for (let i = 0; i < n; i++) { // ciężar, tłumienie i trochę sprężystości w stronę ułożenia z modelu, potem długość łańcucha
        h.v.y -= 16 * s; h.v.addScaledVector(rest, 5 * s); h.v.multiplyScalar(Math.exp(-h.damp * s)); const was = V().copy(h.p); h.p.addScaledVector(h.v, s); h.p.sub(at).setLength(h.len).add(at); h.v.copy(h.p).sub(was).divideScalar(s).clampLength(0, 9);
      }
      const d = V().copy(h.p).sub(at).normalize().applyQuaternion(Q2.copy(Q).invert()), a = d.angleTo(h.dir); Q.setFromUnitVectors(h.dir, d); if (a > h.max) Q.slerp(Q2.identity(), 1 - h.max / a); h.pin.quaternion.copy(Q);
    }
  }

  update(dt, t) {
    const { P, M, fire } = this, G = P.G, { spells, ult, boss } = G, hp = P.hp / P.maxHp, charge = ult?.active ? 100 : ult?.charge ?? 0, stars = Math.floor(charge / 100 * 7 + .001), wind = spells?.charging ? Math.min(1, spells.charge / .5) : 0;
    const far = boss?.pos ? Math.hypot(boss.pos.x - P.pos.x, boss.pos.z - P.pos.z) : 0, aiming = wind > 0 || spells?.pactT > 0;
    fire.update(dt, { hp: lerp(P.shownHp ?? hp, 1, P.gold), stars: P.gold > .5 ? 7 : stars, cast: Math.max(P.castT > 0 || P.thrust > 0 ? 1 : 0, wind * .5), gold: P.gold, dim: Math.max(P.fireDim ?? 0, aiming && !ult?.active && !P.act ? smoothstep(far, 11, 20) : 0), hurt: P.hurtT, lean: P.act?.look ?? P.ryk ?? null, zar: P.zar });
    this.burning(dt);
    const c = fire.u.uCol.value, set = (m, k, a = 0) => m.color.setRGB(c.x * k + a, c.y * k + a, c.z * k + a); set(M.oczy, 1.6 + fire.cast * 1.4); set(M.slad, .8 + fire.cast * .5, .2); P.crystal.scale.setScalar(1 + fire.cast * .22); M.brzeg.emissive.setRGB(.34 + c.x * .22, .33 + c.y * .22, .36 + c.z * .22); /* brzeg liści widać nawet w ciemnej sali */ RIM.value.setRGB(c.x * .16, c.y * .16, c.z * .16);
    { const k = (P.bladeFire ?? 0) * .35; for (const n of ['ostrze', 'lustro']) { M[n].color.set(C[n]).lerp(EMBER, k * .92); M[n].emissive.set(LIFT[n]); M[n].emissive.r += c.x * .16 * k; M[n].emissive.g += c.y * .10 * k; M[n].emissive.b += c.z * .26 * k; } } // płonące ostrze: ciemny środek, a świeci brzeg
    P.glow.color.setRGB(.35 + c.x * .45, .35 + c.y * .45, .35 + c.z * .45);
    M.studs.forEach((m, i) => { const on = i < stars || P.gold > .5; if (on) set(m, 1.5); else m.color.setRGB(.40, .39, .50); M.ribs[i].emissive.setRGB(...(on ? [c.x * .26, c.y * .26, c.z * .26] : [.012, .011, .016])); });
    this.swing(dt); this.fresh = false;
  }

  /** Ogień na klindze i drżące powietrze wokół niej. */
  burning(dt) {
    const { P, fire, aura } = this, M = P.G.melee, show = M?.show, k = 1 - Math.exp(-16 * dt); this.zl = (this.zl ?? 0) + ((show?.gold ? 1 : 0) - (this.zl ?? 0)) * k; A.set(...GOLD).multiplyScalar(1.7).lerp(fire.u.uCol.value, 1 - this.zl); // idealne wybicie i kontra: złoty
    aura.update(dt, P, { col: A, tier: M?.st?.tier ?? 0, hot: Math.max(show?.hot ?? 0, (show?.burnK ?? 0) * .35, this.zl * .8) }); MAG.value.copy(P.mesh.position); P.G.world.setHaze?.(aura.on ? aura.a : null, aura.b, .55, aura.heat, fire.T);
  }

  // ---------- kopie
  /**
   * Lekka kopia maga: te same stawy (nodes odpowiadają this.bones), uproszczone ciało w jednym materiale i ogień w kolorze z paint(uniforms).
   * frozen: poły zostają w ułożeniu z tej chwili, inaczej falują razem z prawdziwymi.
   */
  double(mat, paint, { frozen = false, additive = false } = {}) {
    const nodes = this.bones.map(() => new THREE.Group()), at = new Map(this.bones.map((b, i) => [b, i]));
    this.bones.forEach((b, i) => { const k = this.keys[i], n = nodes[i]; if (i) nodes[at.get(b.parent)].add(n); if (k === '*') n.add(this.fire.copy(paint, additive)); else if (k) { const g = frozen && k === 'tails' ? this.lite[k].clone() : this.lite[k], o = new THREE.Mesh(g, mat); o.userData.shared = g === this.lite[k]; o.frustumCulled = false; n.add(o); } });
    const d = { m: nodes[0], mat, nodes }; this.match(d); return d;
  }
  /** Kopia przyjmuje ułożenie maga z tej chwili. */
  match({ nodes }, root = true) { this.bones.forEach((b, i) => { if (!i && !root) return; const n = nodes[i]; n.position.copy(b.position); n.quaternion.copy(b.quaternion); n.scale.copy(b.scale); n.visible = b.visible; }); }
}
export { CALM, GOLD, flames, rest, studs };
