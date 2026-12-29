import * as THREE from 'three';
import { play, ucisz } from './audio.js?v=5c2f010f';
import { Ultimate } from './ultimate.js?v=5c2f010f';
import { gash } from './demon.js?v=5c2f010f';
import { perFrame } from './iskry.js?v=5c2f010f';
import { wstep, kadr, poWstepie, CISZA, WYBUCH } from './wstep.js?v=5c2f010f';

/**
 * Siedem Kaźni przeciw Zatopionemu Królowi: Siedem luster. Mag stawia siedem szklanych tafli w kręgu wokół Króla
 * i odbija się między nimi jak promień światła: każde trafione uderzenie to przelot na wylot przez Króla do następnego lustra,
 * a ślady przelotów rysują w powietrzu siedmioramienną gwiazdę. Dwa razy Król tnie glewią w lustro, w którym stoi mag (odbić).
 * Na koniec wszystkie lustra kierują światło w maga nad Królem, a on spada w dół słupem światła. Lustra pękają.
 * Ocena kliknięć i obrażenia są takie same jak w innych wersjach.
 */
const $ = (id) => document.getElementById(id);
const V = (...a) => new THREE.Vector3(...a), { clamp, smoothstep: sm } = THREE.MathUtils, ease = (k) => 1 - (1 - k) ** 3;
const TAU = Math.PI * 2, N = 7, CUTS = 6, MAX_MISS = 3;
const CUT_DMG = 70, WEAK_DMG = 35, LAST_DMG = 230, WEAK_LAST = 120, SWING_DMG = 6, BREAK_DMG = 12;
const RING = 11, STAND = 9.4, HIGH = 2.6, TOP = 15, SLAM = .9;
const LIGHT = [3.0, 2.6, 1.7], GOLD = [2.8, 2.0, .7], GLASS = [.6, 1.6, 1.9], DIM = [.9, 1.0, 1.1];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// odłamek tafli: ciemne lustro, które odbija salę i od dołu łapie złoty blask świata spod tafli; krawędzie świecą pod kątem, po powierzchni przesuwa się odblask
const SHARD_VS = 'varying vec3 vN, vW, vL; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const SHARD_FS = `uniform float uT, uLit, uCrack, uA; varying vec3 vN, vW, vL;
void main() {
  vec3 N = normalize(vN), Vd = normalize(cameraPosition - vW); float fr = pow(1. - abs(dot(N, Vd)), 2.6);
  vec3 R = reflect(-Vd, N);
  vec3 env = mix(vec3(.012, .022, .032), vec3(.06, .10, .13), smoothstep(-.1, .8, R.y)) + vec3(1.5, 1.05, .38) * (1. - smoothstep(-.7, .0, R.y)) * .03 + vec3(1.3, .9, .3) * (1. - smoothstep(.0, 3.0, vL.y)) * .09; // ciemne lustro; złoto świata spod tafli tylko u dołu
  float sheen = smoothstep(0., .05, abs(fract(vL.x * .16 + vL.y * .11 - uT * .12) - .5) - .44) + .5 * smoothstep(0., .025, abs(fract(vL.x * .16 + vL.y * .11 - uT * .12 + .13) - .5) - .47); // dwa wąskie pasy odblasku
  float crack = uCrack * smoothstep(0., .03, abs(fract(vL.x * .9 + sin(vL.y * 1.7) * .5) - .5) - .465);
  vec3 c = env + vec3(.75, .88, 1.) * sheen * .22 + vec3(.55, .8, 1.) * fr * .35 + vec3(1.8, 1.35, .6) * uLit * (.2 + fr * 1.2) + vec3(2.2, 1.7, .9) * crack;
  gl_FragColor = vec4(c, uA);
}`;
// zarys odłamka (szerokość ok. 4 m, wysokość ok. 10,5 m): postrzępiony czubek i wyłamany bok
const SHARD = [[-1.7, 0], [1.9, .2], [2.3, 3.5], [1.8, 6.8], [2.1, 8.4], [.6, 10.6], [-.4, 9.6], [-1.2, 10.1], [-2.2, 6.2], [-1.9, 3.0]];
const SEAMS = [[[-1.9, 3.2], [-.8, 4.0], [.1, 3.3], [1.0, 4.6], [2.2, 4.1]], [[-2.0, 7.0], [-.9, 6.3], [.3, 7.4], [1.9, 6.9]], [[.1, 3.3], [-.3, 5.4], [.3, 6.9]]];
const HOVER = 1.2;

export class Lustra extends Ultimate {
  constructor(G, parts) {
    super(G, parts);
    this.mirrors = []; this.beams = [];
  }

  /** Odłamek tafli: wysoki, postrzępiony kawał ciemnego lustra z fazowanymi brzegami, pęknięcia sklejone złotem jak kintsugi. Każdy trochę inny. */
  makeMirror(j) {
    let r = 17 + j * 31; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280 - .5;
    const sh = new THREE.Shape(), pts = SHARD.map(([x, y], i) => [x + (i > 1 ? rnd() * .5 : 0), y + (y > 1 ? rnd() * .6 : 0)]);
    sh.moveTo(...pts[0]); for (const q of pts.slice(1)) sh.lineTo(...q); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .34, bevelEnabled: true, bevelThickness: .1, bevelSize: .12, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -.17);
    const mat = new THREE.ShaderMaterial({ vertexShader: SHARD_VS, fragmentShader: SHARD_FS, uniforms: { uT: { value: j * 1.7 }, uLit: { value: 0 }, uCrack: { value: 0 }, uA: { value: 1 } }, transparent: true });
    const g = new THREE.Group(), body = new THREE.Mesh(geo, mat); body.castShadow = true; g.add(body);
    const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, .4), transparent: true });
    for (const line of SEAMS) for (const z of [.3, -.3]) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map(([x, y]) => V(x + rnd() * .2, y + rnd() * .3, z))), 24, .055, 5, false), seam));
    g.rotation.order = 'YXZ'; g.userData = { mat, seam, tilt: rnd() * .12, phase: j * 1.3, alpha: 1 }; this.G.scene.add(g); return g;
  }

  /** Gdzie stoi lustro j i gdzie przed nim zawisa mag. */
  angleOf(j) { return this.az + (j + .5) * TAU / N; } // po stronie maga zostaje szczelina między lustrami: tędy wlatuje do kręgu
  standAt(j) { const a = this.angleOf(j); return V(Math.sin(a) * STAND, HIGH, Math.cos(a) * STAND); }
  /** Kolejność luster: co trzecie, więc przeloty idą przez Króla i rysują gwiazdę siedmioramienną. */
  seq(n) { return (n * 3) % N; }

  tryStart() {
    const { boss, player, orbs } = this.G;
    if (this.active || this.charge < 100 || boss.hp <= 0 || player.hp <= 0) return;
    if (boss.invuln) { this.G.hud.attack(`${boss.name} jest teraz odporny`, 1); return; }
    this.charge = 0; this.settle(); this.direct = boss.stunned;
    if (!this.direct) { boss.clearAttacks(); boss.script = null; }
    orbs.clear();
    const d = player.pos.clone().sub(boss.pos).setY(0); if (d.lengthSq() < .01) d.set(0, 0, 1); d.normalize();
    boss.pos.set(0, 0, 0); boss.side = this.G.world.tafla?.here ?? boss.side; boss.place?.();
    player.pos.copy(d).multiplyScalar(14); player.vel.set(0, 0, 0); player.grounded = true;
    boss.angle = Math.atan2(d.x, d.z); this.G.yaw = boss.angle; this.G.pitch = 0;
    this.fwd = d.clone().negate(); this.right = V(-this.fwd.z, 0, this.fwd.x); this.home = player.pos.clone(); this.prev = player.pos.clone();
    this.az = Math.atan2(d.x, d.z); this.camA = this.az + 1.1; this.spin = 1;
    this.dmg = this.miss = this.golds = this.n = 0; this.swing = 0; this.power = 0;
    this.claws = this.direct ? [] : [1, 2, 3, 4, 5].sort(() => Math.random() - .5).slice(0, 2);
    for (let j = 0; j < N; j++) { const m = this.makeMirror(j), a = this.angleOf(j); m.position.set(Math.sin(a) * RING, -12, Math.cos(a) * RING); m.rotation.y = a + Math.PI; this.mirrors.push(m); } // przodem do Króla
    $('combo-stars').innerHTML = '<i></i>'.repeat(CUTS + 1);
    this.G.world.setDark(.8); $('hud').classList.add('cine'); $('cine').hidden = false;
    this.go('cut');
  }

  go(mode) {
    this.mode = mode; this.t = 0; this.red = false; this.wstep = mode === 'cut' ? 1.3 : 0;
    const { fx, player, boss } = this.G, title = $('cine-title');
    $('combo').hidden = mode !== 'combo' && mode !== 'last';
    title.textContent = { cut: 'Siedem Kaźni', broken: 'Lustra pękły!' }[mode] || ''; title.className = mode;
    this.from = player.pos.clone();
    if (mode === 'cut') { wstep(this); boss.go('garda', 8); boss.krolRuch?.lustraRosna(1.3); } else poWstepie(this);
    if (mode === 'launch') { play('dash'); player.grounded = false; }
    if (mode === 'combo') { this.period = .95; this.beatStart(); }
    if (mode === 'last') { this.period = 1.15; this.beatStart(); play('charge'); boss.go('unosi', 6); boss.krolRuch?.lustroOslona(1.15); }
    if (mode === 'fall') { play('plunge'); }
    if (mode === 'slam') this.slam();
    if (mode === 'broken') this.breakOut();
  }

  beatStart() {
    this.beat = 0; this.used = false; this.dashT = 0;
    this.red = this.mode === 'combo' && this.claws.includes(this.n);
    $('combo-key').textContent = this.red ? 'PPM' : 'LPM';
    $('combo-hint').textContent = this.red ? 'Król tnie w lustro: odbij prawym przyciskiem' : this.mode === 'last' ? 'Siódme lustro: spadnij słupem światła!' : 'Przeleć, gdy pierścień jest złoty';
    if (this.red) { this.G.boss.go('zamierz', 9); this.G.boss.krolRuch?.lustroZamach(this.period * .55); play('draw'); } else if (this.mode === 'combo') this.G.boss.go('garda', 8);
  }

  update(dt) {
    const { fx, player, boss, input } = this.G, t = this.t += dt, pos = player.pos;
    player.castT = .3; player.iframes = 1;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) $('impact').hidden = true;
    const grown = { cut: clamp((t / 1.3 - WYBUCH) / .2, 0, 1), launch: 1, combo: 1, last: 1, fall: 1, slam: Math.max(0, 1 - t / SLAM), broken: Math.max(0, 1 - t / .4) }[this.mode];
    this.demon.fly(dt, grown, this.wingsNow(t));
    this.swing += (0 - this.swing) * (1 - Math.exp(-5 * dt));
    for (const m of this.mirrors) { const u = m.userData; u.mat.uniforms.uT.value += dt; u.mat.uniforms.uLit.value *= Math.exp(-4 * dt); u.seam.color.setRGB(1.6 + u.mat.uniforms.uLit.value * 2.4, 1.15 + u.mat.uniforms.uLit.value * 1.8, .4 + u.mat.uniforms.uLit.value); const rise = u.rise ?? 0, tt = this.G.time + u.phase; m.position.y = -12 * (1 - rise) + (HOVER + Math.sin(tt * 1.3) * .18) * rise; m.rotation.z = u.tilt + Math.sin(tt * .9) * .03; m.rotation.x = Math.sin(tt * .7) * .025; const cam = this.G.camera.position, cl = Math.hypot(cam.x, cam.z) || 1, ml = Math.hypot(m.position.x, m.position.z) || 1, front = (cam.x * m.position.x + cam.z * m.position.z) / (cl * ml), want = this.mode === 'cut' ? 1 : 1 - .8 * THREE.MathUtils.smoothstep(front, .15, .6); u.alpha += (want - u.alpha) * (1 - Math.exp(-8 * dt)); u.mat.uniforms.uA.value = u.alpha; u.mat.depthWrite = u.alpha > .9; u.seam.opacity = .25 + .75 * u.alpha; // lustra między kamerą a Królem prawie znikają, żeby nie zasłaniały walki
      if (rise > .9 && Math.random() < dt * 5) fx.burst(V(m.position.x + (Math.random() - .5) * 3, .15, m.position.z + (Math.random() - .5) * 1.5), { n: 1, color: GLASS, speed: .3, gravity: -2.5, size: .22, life: 1.4 }); } // wiszą nad posadzką i lekko się kołyszą, krople płyną w górę

    if (this.mode === 'cut') { // lustra wyrastają z posadzki jedno po drugim, mag zbiera światło w kosturze
      this.mirrors.forEach((m, j) => { const k = ease(clamp((t - j * .1) / .55, 0, 1)); m.userData.rise = k; const q = k > 0 && k < 1 ? perFrame(.6, dt) : 0; if (q) { fx.burst(V(m.position.x, .3, m.position.z), { n: 4 * q, color: GLASS, speed: 5, up: 6, gravity: 14, life: .5 }); if (Math.random() < .3) this.G.boss.glassSpray?.(V(m.position.x, 0, m.position.z), 2 * q, 6); } if (k > .98 && !m.userData.rung) { m.userData.rung = true; fx.ring(V(m.position.x, .05, m.position.z), GLASS, 4, .6); } });
      if (Math.floor((t - dt) / .1) !== Math.floor(t / .1) && t < .65) play('krysztal');
      if (t >= CISZA * 1.3 && t - dt < CISZA * 1.3) ucisz(['krysztal'], .012); // cisza przed wybuchem ognia
      wstep(this, dt); if (t > 1.3) this.go('launch');
    } else if (this.mode === 'launch') { // mag wpada w pierwsze lustro jak promień
      const k = ease(Math.min(1, t / .5)), to = this.standAt(this.seq(0)), gap = V(Math.sin(this.az) * (RING + .5), HIGH + 1, Math.cos(this.az) * (RING + .5)); // przez szczelinę między lustrami, nie przez szkło
      if (k < .5) pos.lerpVectors(this.from, gap, k * 2); else pos.lerpVectors(gap, to, (k - .5) * 2); pos.y += Math.sin(k * Math.PI) * 1.2; player.pose = { x: -.8, z: 0, y: k * Math.PI * 2, arm: 1.2 };
      this.faceTo(V().sub(pos)); fx.burst(player.center, { n: perFrame(4, dt), color: LIGHT, speed: 2, size: .5, life: .4 });
      if (k >= 1) { this.lit(this.seq(0)); play('star', 0); this.go('combo'); }
    } else if (this.mode === 'combo' || this.mode === 'last') this.combo(dt, input);
    else if (this.mode === 'fall') this.fall(t, dt);
    else if (this.mode === 'slam') { // odbija się od posadzki i ląduje tam, skąd wystartował
      const k = Math.min(1, t / (SLAM * .85)); pos.lerpVectors(this.from, this.home, k).setY(this.from.y * (1 - k) + Math.sin(k * Math.PI) * 4);
      player.pose = k < 1 ? { x: k * Math.PI * 2, z: 0, arm: .3 } : null; player.grounded = k >= 1;
      if (t > SLAM) { this.end(); return; }
    } else if (this.mode === 'broken') {
      const k = Math.min(1, t / .7); pos.lerpVectors(this.from, this.home, k).setY(this.from.y * (1 - k * k)); player.pose = k < 1 ? { x: 1.1, z: k * 5, arm: 1.6 } : null; player.grounded = k >= 1;
      if (t > 1.25) { this.end(); return; }
    }
    player.center.copy(pos); player.center.y += 1;
    if (!player.grounded && dt) player.vel.copy(pos).sub(this.prev).multiplyScalar(.6 / dt).clampLength(3, 14);
    this.prev.copy(pos); this.follow(dt); this.drawLines();
  }

  wingsNow(t) {
    const tuck = { open: .12, back: .75, amp: 0, lift: .1 }, flare = { open: 1.1, back: -.35, amp: 0, lift: .25 };
    if (this.mode === 'launch' || this.mode === 'fall') return tuck;
    if (this.mode === 'slam') return flare;
    if (this.mode === 'broken') return { open: .6, amp: .9, rate: 3.2, lift: .5 };
    if (this.mode === 'last') return { amp: 1.35, rate: 2.1, lift: .2 };
    if (this.used) return this.dashT < .13 ? tuck : flare;
    return this.beat < .55 ? { amp: .55, rate: 1.7, lift: .15 } : { open: 1.05, back: .35, amp: .15, rate: 1.2, lift: .5 };
  }

  /** Lustro j rozbłyska (mag w nim ląduje albo z niego wylatuje). */
  lit(j, k = 1) { const m = this.mirrors[j]; if (m) { m.userData.mat.uniforms.uLit.value = Math.max(m.userData.mat.uniforms.uLit.value, k); this.G.fx.burst(this.standAt(j), { n: 14, color: LIGHT, speed: 4, size: .3, life: .35 }); } }

  combo(dt, input) {
    const { fx, player, boss } = this.G, last = this.mode === 'last';
    boss.tilt.x *= Math.exp(-3 * dt); boss.tilt.z *= Math.exp(-3 * dt);
    if (this.used) { // przelot na wylot przez Króla do następnego lustra
      this.dashT += dt; const k = Math.min(1, this.dashT / .15), a = this.cutFrom, b = this.cutTo;
      player.pos.lerpVectors(a, b, ease(k)); player.pos.y -= 1; this.faceTo(b.clone().sub(a));
      player.pose = { x: -1.25 * (1 - k * .5), z: -.5, y: k * Math.PI * 2, arm: 1.5 - k * 1.3, twist: .8 };
      fx.burst(player.center, { n: perFrame(6, dt), color: LIGHT, speed: 2.5, size: .6, life: .4, spread: .8 });
      if (k >= 1 && !this.landed) { this.landed = true; this.lit(this.seq(this.n + 1)); if (this.rings) play('kielich', this.n); } // lustro dzwoni, gdy mag do niego dolatuje: cięcie (carve) zdążyło już przycichnąć
      if (this.dashT >= .3) {
        this.n++; this.landed = false;
        if (this.miss >= MAX_MISS) return this.go('broken');
        this.period = Math.max(.66, this.period * .93);
        if (this.n === CUTS) this.go('last'); else this.beatStart();
      }
    } else {
      this.beat += dt / this.period;
      if (last) { // wznosi się nad Króla, a lustra kierują w niego światło
        const k = Math.min(1, this.beat / .6), s = k * k * (3 - 2 * k);
        player.pos.lerpVectors(this.from, V(0, TOP, 0).addScaledVector(this.fwd, -1), s); player.pose = { x: .25, z: 0, y: s * Math.PI * 2, arm: 2.9 };
        this.beamsTo(player.center, Math.min(1, this.beat / .85)); fx.burst(player.staffTip(), { n: perFrame(3, dt), color: LIGHT, speed: 4, size: .5, life: .4 });
      } else {
        const j = this.seq(this.n), p = this.standAt(j), hang = Math.min(1, this.beat / .85);
        player.pos.copy(p); player.pos.y += this.demon.bob * .28 - 1; this.faceTo(boss.center.clone().sub(p));
        player.pose = { x: -.35 * (1 - hang), z: .75 * (1 - hang), y: 0, arm: .6 + hang * 1.7, twist: -.75 * hang * hang };
        this.mirrors[j].userData.mat.uniforms.uLit.value = Math.max(this.mirrors[j].userData.mat.uniforms.uLit.value, hang * .6);
        const to = Math.atan2(p.x, p.z); boss.angle += wrap(to - boss.angle) * (1 - Math.exp(-(this.red ? 6 : 2.4) * dt)); // Król obraca się za magiem, przy cięciu szybciej
        if (this.red && this.beat > .55 && !this.swung) { this.swung = true; boss.go('rzut', 30); boss.krolRuch?.lustroBije(); play('glewia'); }
      }
      const q = this.judge(input);
      if (q !== null) { if (last) { this.power = q; this.mark(6, q); this.go('fall'); return; } this.swung = false; this.cut(q); }
    }
    const ring = $('combo-ring'), gold = !this.used && this.beat >= .7;
    ring.style.transform = `scale(${this.used ? 1 : 3 - 2 * Math.min(1, this.beat / .85)})`; ring.className = this.used ? 'used' : gold ? 'gold' : this.red ? 'red' : '';
    $('combo').classList.toggle('red', this.red);
  }

  /** Przelot od lustra do lustra: na wylot przez Króla. Ślad zostaje w powietrzu, gwiazda rośnie. */
  cut(q) {
    const { fx, player, boss, hud } = this.G, a = this.cutFrom = this.standAt(this.seq(this.n)), b = this.cutTo = this.standAt(this.seq(this.n + 1)), mid = a.clone().lerp(b, .5);
    this.used = true; this.rings = q > 0; this.mark(this.n, q); $('combo-ring').animate([{ filter: 'brightness(3)' }, { filter: 'none' }], 180);
    if (!q) {
      this.miss++; play('deny'); this.beam(a, b, DIM, .25);
      if (this.red) { player.hp = Math.max(1, player.hp - SWING_DMG); hud.hurt(); play('hurt'); fx.shake(.6); fx.burst(a, { n: 40, color: [3.6, .4, .35], speed: 12 }); const m = this.mirrors[this.seq(this.n)]; if (m) m.userData.mat.uniforms.uCrack.value = 1; boss.glassSpray?.(a, 10, 6); }
      return;
    }
    if (q === 2) this.golds++;
    this.dmg += q === 2 ? CUT_DMG : WEAK_DMG;
    if (this.red) { play('parry'); fx.sphere(a, GOLD, 2.6, .25); fx.burst(a, { n: 30, color: GOLD, speed: 10, life: .4 }); boss.recoil = 1; }
    const w = q === 2 ? 2.4 : 1.7, m = gash(a, b, w, LIGHT), u = m.material.uniforms;
    fx.mesh(m, .5, (k, _, o, e) => { u.uTo.value = Math.min(1, .05 + e.t / .09); u.uFrom.value = Math.max(0, k * 1.5 - .6) * .9; u.uW.value = (1 - k) ** .7; m.userData.face(this.G.camera); });
    this.beam(a, b, q === 2 ? LIGHT : GOLD, q === 2 ? 1 : .6);
    play('carve'); boss.flash = q === 2 ? .6 : .4; boss.recoil = Math.min(1, boss.recoil + .5);
    if (!boss.krolRuch?.lustroTnie(this.n, q, Math.atan2(b.x - a.x, b.z - a.z))) boss.tilt.z = (q === 2 ? .5 : .25) * (Math.random() < .5 ? 1 : -1); this.swing = q === 2 ? 1 : .5;
    fx.burst(mid, { n: q === 2 ? 80 : 40, color: LIGHT, speed: 18, size: .45, life: .6, gravity: 10 }); boss.glassSpray?.(mid, q === 2 ? 10 : 5, 9);
    fx.light(mid, q === 2 ? 0xfff0c0 : 0xffcc88, 220, .3); fx.shake(q === 2 ? .4 : .2); if (q === 2) this.G.hitstop(.05);
  }

  /** Ślad przelotu: cienki promień między lustrami, zostaje do końca super ataku. */
  beam(a, b, color, k) {
    const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(.06 * k + .03, .06 * k + .03, len, 6, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); this.G.scene.add(m); this.beams.push(m);
  }

  /** W ostatnim takcie każde lustro wypuszcza promień w punkt nad Królem. */
  beamsTo(p, k) {
    if (!this.focus) this.focus = this.mirrors.map((mm) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(...LIGHT), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.G.scene.add(m); this.beams.push(m); return m; });
    this.mirrors.forEach((mm, j) => {
      const a = mm.position.clone().setY(mm.position.y + 5.6), b = a.clone().lerp(p, k), m = this.focus[j]; m.position.copy(a).lerp(b, .5); m.scale.set(1, Math.max(.01, a.distanceTo(b)), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), p.clone().sub(a).normalize()); m.material.opacity = .4 + .5 * k; mm.userData.mat.uniforms.uLit.value = Math.max(mm.userData.mat.uniforms.uLit.value, k);
    });
  }

  /** Spada w dół razem z całym światłem luster. */
  fall(t, dt) {
    const { player, boss, fx } = this.G, k = Math.min(1, t / .5), top = boss.center.y + 3;
    player.pos.lerpVectors(this.from, V(0, top, 0).addScaledVector(this.fwd, -1.2), k * k); player.pose = { x: -.5, z: 0, y: 0, arm: -.4 };
    this.beamsTo(player.center, 1); fx.burst(player.center, { n: perFrame(10, dt), color: this.power === 2 ? LIGHT : GOLD, speed: 4, up: 10, size: .8, life: .5, spread: 2 });
    if (k >= 1) this.go('slam');
  }

  slam() {
    const { fx, boss } = this.G, great = this.power === 2, c = great ? LIGHT : GOLD, at = V(0, 1.5, 0);
    this.flash(.12); fx.shake(1); play('impact'); play('boom'); play('crack'); this.G.hitstop(.14);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 24, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    fx.mesh(col, .9, (k) => { col.scale.set(4.5 * (1 - k * .8), 1, 4.5 * (1 - k * .8)); col.material.opacity = .8 * (1 - k); });
    fx.sphere(at, c.map((v) => v * .3), 10, .4); fx.ring(at, c, 30, .9); fx.ring(at, GLASS, 18, .6);
    fx.burst(at, { n: 300, color: c.map((v) => v * .7), speed: 30, size: .55, life: 1.2, drag: 1, up: 6 }); fx.light(V(0, 6, 0), 0xfff0c0, 600, .7);
    this.shatter(); boss.go(boss.hp > 0 ? 'kleczy' : 'kleczy', 12); boss.krolRuch?.lustroPada(SLAM); boss.flash = 1; boss.recoil = 1;
    this.deal(this.dmg + (great ? LAST_DMG : this.power ? WEAK_LAST : 0), this.miss < 2 && this.power > 0);
  }

  /** Wszystkie lustra pękają naraz. */
  shatter() {
    const { boss } = this.G; play('szklo');
    for (const m of this.mirrors) { const p = m.position.clone().setY(4); boss.glassSpray?.(p, 16, 9); this.G.fx.burst(p, { n: 30, color: GLASS, speed: 9, size: .35, life: .6 }); }
    this.clearMirrors();
  }

  /** Za dużo pomyłek: Król zatacza glewią pełne koło i rozbija lustra. Obrażenia z udanych przelotów zostają. */
  breakOut() {
    const { fx, player, boss, hud } = this.G;
    boss.go('krag', 20); boss.krolRuch?.lustroKrag(.6); play('krol'); play('hurt'); fx.shake(1); fx.burst(player.center, { n: 120, color: [3.6, .4, .35], speed: 16 });
    player.hp = Math.max(1, player.hp - BREAK_DMG); hud.hurt(); this.shatter(); this.deal(this.dmg, false);
  }

  clearMirrors() {
    for (const m of this.mirrors ?? []) { m.parent?.remove(m); m.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); m.userData.mat.dispose(); m.userData.seam.dispose(); } // wołane też z konstruktora klasy bazowej (reset), zanim listy istnieją
    for (const b of this.beams ?? []) { b.parent?.remove(b); b.geometry.dispose(); b.material.dispose(); }
    this.mirrors = []; this.beams = []; this.focus = null;
  }

  /** Kamera krąży za kręgiem luster po tej stronie, po której jest mag. */
  follow(dt) {
    if (this.mode !== 'combo' && this.mode !== 'last') return;
    const { player } = this.G, a = Math.atan2(player.pos.x, player.pos.z), rel = wrap(a - this.camA), d = Math.abs(rel), s = Math.sign(rel) || 1;
    this.camA = wrap(this.camA + (this.mode === 'last' ? .35 * dt : (d > 1.5 ? d - 1.5 : d < .9 ? d - .9 : 0) * s * (1 - Math.exp(-5 * dt))));
  }

  end() {
    const was = this.mode; super.end(); this.clearMirrors(); this.swung = false; this.landed = false;
    if (was) { const { boss } = this.G; if (!boss.stunned && boss.hp > 0) boss.go('czeka', 6); }
  }

  camera(cam) {
    if (this.mode === 'cut') { kadr(this, cam, 'krol'); return; }
    const { player, boss, time, fx } = this.G, t = this.t, P = cam.position, L = this.look; let fov = 58, roll = 0;
    if (this.mode === 'launch') { P.copy(this.home).addScaledVector(this.fwd, -9).addScaledVector(this.right, 6).setY(6); L.copy(player.center).lerp(V(0, 3, 0), .5); }
    else if (this.mode === 'combo' || this.mode === 'last') {
      const last = this.mode === 'last', k = last ? ease(Math.min(1, t / .8)) : 0, D = 20 + k * 4; // nad lustrami, żeby nie zasłaniały Króla
      P.set(Math.sin(this.camA) * D, 12.5 + k * 4 + Math.sin(time * .8) * .4, Math.cos(this.camA) * D);
      L.set(0, 3 + k * 8, 0).lerp(player.center, last ? .15 : .25); roll = this.swing * .12; fov = 60 + k * 8 - Math.abs(this.swing) * 6;
    } else if (this.mode === 'fall') { P.set(0, 4 + (1 - Math.min(1, t / .5)) * 10, 0).addScaledVector(this.fwd, -22).addScaledVector(this.right, 9); L.copy(boss.center); fov = 64; }
    else if (this.mode === 'slam') {
      const k = sm(t, .15, SLAM), H = this.home; P.set(0, 1.6, 0).addScaledVector(this.fwd, -20).addScaledVector(this.right, 11).lerp(V().copy(H).addScaledVector(this.fwd, -6.8).addScaledVector(this.right, 1.25).setY(2.9), k);
      L.set(0, 3.2, 0).lerp(H.clone().addScaledVector(this.fwd, 12).addScaledVector(this.right, 1.25).setY(2.9), k); fov = 65;
    } else { P.set(0, 6, 0).addScaledVector(this.fwd, -22 - t * 2).addScaledVector(this.right, 9); L.copy(boss.center).lerp(player.center, .3); fov = 62; }
    const s = fx.trauma ** 2 * .35; L.x += Math.sin(time * 61) * s; L.y += Math.sin(time * 53) * s;
    if (cam.aspect < 1.4) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.4 / cam.aspect) * 180 / Math.PI;
    cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(L); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld();
  }

  /** Linie prędkości w kolorze światła, nie krwi. */
  drawLines() {
    if (this.G.time - (this.lineT ?? -1) < .06) return; this.lineT = this.G.time;
    const g = this.lines, c = g.canvas, w = c.width = innerWidth, h = c.height = innerHeight, R = Math.hypot(w, h) / 2, inner = { cut: .5, launch: .55, fall: .42, slam: .5 }[this.mode] ?? .8;
    g.fillStyle = this.mode === 'broken' || this.red ? 'rgba(255,90,70,.55)' : 'rgba(255,236,190,.35)'; g.beginPath();
    for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, q = .004 + Math.random() * .01, r = R * (inner + Math.random() * .35); g.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); g.lineTo(w / 2 + Math.cos(a - q) * R * 1.1, h / 2 + Math.sin(a - q) * R * 1.1); g.lineTo(w / 2 + Math.cos(a + q) * R * 1.1, h / 2 + Math.sin(a + q) * R * 1.1); }
    g.fill();
  }
}
