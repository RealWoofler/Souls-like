import * as THREE from 'three';
import { shared } from './fx.js?v=cb0275b6';
import { toon } from './toon.js?v=cb0275b6';
import { play } from './audio.js?v=cb0275b6';
import { crackMesh } from './podloga.js?v=cb0275b6';
import { LivingArena, lavaMaterial, flameEdge, geyser } from './zywa_arena.js?v=cb0275b6';

const TAU = Math.PI * 2;
const FLOOR_R = 31.5; // promień całej podłogi (i skala tekstury)
const CORE_R = 10.5, MID_R = 21;
const MID_N = 10, OUT_N = 14;
const MAX_BURNING = 5;

/** Wygląd areny w kolejnych fazach: [linie na podłodze, pęknięcia, siła pęknięć, wysokość kryształów]. */
const LOOK = [
  null,
  { lines: [.08, .57, .69], cracks: [0, 0, 0], rise: 0 },
  { lines: [.55, .2, .95], cracks: [.9, .25, 1.7], rise: .6 },
  { lines: [.6, .07, .06], cracks: [1.25, .1, .07], rise: 1 },
];

/** Scena opery: bez pęknięć i szponów, złoto w marszu nabiega krwią, a w solo blednie. */
const STAGE = [null, { lines: [.50, .27, .075], cracks: [0, 0, 0], rise: 0 }, { lines: [.62, .12, .05], cracks: [0, 0, 0], rise: 0 }, { lines: [.42, .37, .33], cracks: [0, 0, 0], rise: 0 }];

function sector(r0, r1, a0, a1, depth) {
  const s = new THREE.Shape(), gap = .04;
  s.absarc(0, 0, r1 - gap, a0 + gap / r1, a1 - gap / r1, false);
  if (r0) s.absarc(0, 0, r0 + gap, a1 - gap / r0, a0 + gap / r0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: r0 ? 10 : 64 });
  g.rotateX(-Math.PI / 2).translate(0, -depth, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * FLOOR_R) + .5, -p.getZ(i) / (2 * FLOOR_R) + .5);
  return g;
}

/** Sam wierzch płyty (cały krąg, gdy r0 = 0): na nim leżą żyły i znaki, żeby ruszały się razem z podłogą. */
function topGeo(r0, r1, a0, a1) {
  const s = new THREE.Shape(), gap = .04, R = 2 * (FLOOR_R - .2); r1 = Math.min(r1, FLOOR_R - .2);
  s.absarc(0, 0, r1 - gap, a0 + (r0 ? gap / r1 : 0), a1 - (r0 ? gap / r1 : 0), false); if (r0) s.absarc(0, 0, r0 + gap, a1 - gap / r0, a0 + gap / r0, true);
  const g = new THREE.ShapeGeometry(s, r0 ? 10 : 64).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / R + .5, -p.getZ(i) / R + .5); return g;
}

/**
 * Szpon obejmujący arenę od spodu: wyrasta ze skały pod podłogą, wygina się na zewnątrz i wraca nad krawędź.
 * Oś x to kierunek od środka areny. tip = jak wysoko sięga, w = grubość u nasady. uv.y biegnie od nasady (0) do końca (1).
 */
function talonGeo(tip, w) {
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(24, -8, 0), new THREE.Vector3(37.5, -7.5, 0), new THREE.Vector3(36.6, tip * .45, 0), new THREE.Vector3(32.4 + tip * .06, tip, 0));
  const N = 26, S = 9, pos = [], uv = [], ix = [], warp = Array.from({ length: S }, () => .84 + Math.random() * .32);
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curve.getPoint(t), d = curve.getTangent(t), ridge = t < .78 ? 1 + .13 * Math.abs(Math.sin(t * 34)) : 1; // zgrubienia jak na rogu
    const r = w * (1 - t) ** .72 * ridge;
    for (let j = 0; j <= S; j++) {
      const a = j / S * TAU, k = r * warp[j % S], side = Math.cos(a) * k, out = Math.sin(a) * k * .8;
      pos.push(c.x + d.y * out, c.y - d.x * out, side); uv.push(j / S, t);
      if (i < N && j < S) { const q = i * (S + 1) + j; ix.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Ciemny kamień, który ku końcowi przechodzi w kość; w szczelinach przy nasadzie tli się kolor fazy. */
function talonMaterial() {
  const m = toon({ color: 0xffffff, hatch: true, side: THREE.DoubleSide }), base = m.onBeforeCompile, glow = { value: new THREE.Color() };
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uGlow = glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTal = uv;');
    s.fragmentShader = `uniform vec3 uGlow; varying vec2 vTal;\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        float jag = vTal.y + .035 * sin(vTal.x * 31.) + .02 * sin(vTal.x * 69. + 1.);
        float grain = step(.55, sin(vTal.x * 44. + sin(vTal.y * 19.) * 1.6));
        diffuseColor.rgb = jag < .70 ? mix(vec3(.060, .042, .085), vec3(.105, .075, .135), grain) : jag < .80 ? vec3(.30, .20, .17) : mix(vec3(.62, .50, .36), vec3(.50, .39, .28), grain);`)
      .replace('#include <opaque_fragment>', `
        float vein = abs(fract(vTal.x * 3. + .22 * sin(vTal.y * 23.) + .10 * sin(vTal.y * 57.)) - .5);
        float seam = (1. - smoothstep(.02, .07, vein)) * smoothstep(.66, .50, vTal.y);
        outgoingLight += uGlow * seam;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'szpon';
  return { m, glow: glow.value };
}

const FALL = 8.5; // tyle sekund arena pamięta upadek siódmej gwiazdy

/** Świecący siedmiokąt i stygnące szczeliny po upadku gwiazdy; uR to promień, do którego doszła fala. */
function sigilMesh(cracks) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(FLOOR_R - .2, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1,
    uniforms: { tC: { value: cracks }, uR: { value: 0 }, uA: { value: 0 }, uHeat: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vP, vUv; void main(){ vP=position.xz; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tC; uniform float uR, uA, uHeat, uT; uniform vec3 uC; varying vec2 vP, vUv;
      float seg(vec2 p, vec2 a, vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }
      float ln(float d, float w){ return 1.-smoothstep(w*.6, w, d); }
      void main(){
        float r=length(vP), s=0.;
        if (r > uR) discard;
        for (int i=0;i<7;i++) {
          float a=float(i)*.8976+uT*.12, b=a+2.6928, c=float(i)*.8976-uT*.2, e=c+1.7952;
          s=max(s, ln(seg(vP, 17.*vec2(cos(a),sin(a)), 17.*vec2(cos(b),sin(b))), .16));
          s=max(s, .7*ln(seg(vP, 26.*vec2(cos(c),sin(c)), 26.*vec2(cos(e),sin(e))), .12));
          s=max(s, ln(abs(length(vP-17.*vec2(cos(a),sin(a)))-1.3), .12));
        }
        s=max(s, max(ln(abs(r-17.), .2), max(ln(abs(r-26.), .16), ln(abs(r-7.), .14))));
        float k=texture2D(tC, vUv).r;
        vec3 heat=mix(vec3(1.2,.05,.02), vec3(4.,2.4,.9), uHeat*uHeat)*smoothstep(0.,.25,uHeat);
        float front=smoothstep(uR-2.5, uR, r)*step(uR, 31.);
        gl_FragColor=vec4(uC*s*uA*.55 + heat*k*.42 + uC*front*.6, 1.); }`,
  }));
  m.position.y = .05; m.visible = false;
  return m;
}

/** Podłoga z płyt. Nigdy nie znika: przeobraża się z fazami, a czasem płonie. */
export class Arena {
  constructor(G) {
    this.G = G;
    const { map, glow } = G.world.floorTextures; this.look = LOOK;
    const side = this.side = toon({ color: 0x2b3347, roughness: 1, flatShading: true });
    this.top = toon({ map, roughness: .82, metalness: .08, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: .9 });
    const core = new THREE.Mesh(sector(0, CORE_R, 0, TAU, 5), [this.top, side]);
    core.receiveShadow = true;
    const under = new THREE.Mesh(new THREE.ConeGeometry(FLOOR_R - 4, 30, 20, 4), side);
    under.rotation.x = Math.PI; under.position.y = -18;
    G.scene.add(core, under);

    this.cracks = crackMesh(FLOOR_R - .2);
    const coreTop = topGeo(0, CORE_R, 0, TAU), overlay = (on, geo, o) => { const m = new THREE.Mesh(geo, o.material); m.position.y = o.position.y; on.add(m); return m; }; overlay(core, coreTop, this.cracks);
    this.sigil = sigilMesh(this.cracks.material.map); this.sigils = [overlay(core, coreTop, this.sigil)];

    // od fazy II arenę chwytają od spodu szpony: w każdej grupie jeden duży i dwa mniejsze
    const { m: talon, glow: ember } = talonMaterial(); this.talonGlow = ember;
    const big = [6.4, 7.6, 8.8].map((h) => talonGeo(h, 1.75)), small = [2.6, 3.4, 4.3].map((h) => talonGeo(h, 1.05));
    this.spikes = Array.from({ length: 39 }, (_, i) => {
      const part = i % 3, a = (Math.floor(i / 3) + (Math.random() - .5) * .22) / 13 * TAU + [0, -.115, .105][part] + (Math.random() - .5) * .03;
      const m = new THREE.Mesh((part ? small : big)[Math.floor(Math.random() * 3)], talon);
      m.rotation.y = -a; m.scale.z = Math.random() < .5 ? 1 : -1;
      G.scene.add(m);
      return { m, late: Math.random() * .25, duck: 0, x: Math.cos(a) * 33, z: Math.sin(a) * 33 };
    });

    this.plates = [];
    const ring = (r0, r1, n) => {
      for (let i = 0; i < n; i++) {
        const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, mid = (a0 + a1) / 2, rm = (r0 + r1) / 2;
        const mesh = new THREE.Mesh(sector(r0, r1, a0, a1, 2 + Math.random() * 1.6), [this.top, side]);
        mesh.receiveShadow = true;
        const tint = new THREE.Mesh(sector(r0, r1, a0, a1, .01).translate(0, .05, 0), lavaMaterial());
        const x = Math.cos(mid) * rm, z = -Math.sin(mid) * rm;
        const fire = flameEdge({ a0, a1, r0, r1 }), top = topGeo(r0, r1, a0, a1); mesh.add(tint, fire); G.scene.add(mesh); overlay(mesh, top, this.cracks); this.sigils.push(overlay(mesh, top, this.sigil));
        this.plates.push({ mesh, tint, fire, flame: 0, ash: 0, x, z, a0, a1, r0, r1, state: 'ok', t: 0 });
      }
    };
    ring(CORE_R, MID_R, MID_N);
    ring(MID_R, FLOOR_R, OUT_N);
    this.buildFall(core, side); this.living = new LivingArena(G, side);
    this.lines = new THREE.Color(); this.crackColor = new THREE.Color(); this.rise = 0;
    this.reset();
  }

  /** Podłoga i dekoracje razem z przeciwnikiem: otchłań Malgora albo scena opery. */
  setStage(tex, kind) { this.look = kind === 'otchlan' ? LOOK : STAGE; this.top.map = tex.map; this.top.emissiveMap = tex.glow; this.side.color.set({ teatr: 0x2a1118, sala: 0x16262a, plac: 0x4a4c54 }[kind] ?? 0x2b3347); this.rise = 0; }

  reset() {
    this.phase = 1;
    this.lines.setRGB(...this.look[1].lines); this.crackColor.setRGB(0, 0, 0); this.rise = 0;
    this.burnT = 0; this.endFall(); this.living.reset();
    for (const p of this.plates) this.clear(p);
  }

  // ---------- ślad po super ataku: tylko wygląd, nic tu nie rani i nie blokuje drogi
  buildFall(core, side) {
    const { scene } = this.G;
    this.core = core;
    this.showSigil(false);
    const geo = new THREE.DodecahedronGeometry(.5), cone = new THREE.ConeGeometry(.5, 1, 5).translate(0, .5, 0);
    this.rocks = Array.from({ length: 54 }, () => {
      const m = new THREE.Mesh(geo, side), a = Math.random() * TAU, r = 6 + Math.random() * 25;
      m.castShadow = true; scene.add(m);
      return { m, x: Math.cos(a) * r, z: Math.sin(a) * r, r, high: 1.2 + Math.random() * 7.5, s: .35 + Math.random() ** 2 * 1.5, w: Math.random() * 6, v: .5 + Math.random() };
    });
    this.shardMat = toon({ color: 0x1b1630, emissive: 0x000000, flatShading: true });
    this.crown = [];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { // siedem promieni kryształów od miejsca uderzenia
      const a = i / 7 * TAU + (Math.random() - .5) * .16, r = 6 + j * 2.1, m = new THREE.Mesh(cone, this.shardMat), h = 5.2 - j * .85;
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); m.rotation.set(Math.sin(a) * .5, Math.random() * 6, -Math.cos(a) * .5);
      m.castShadow = true; scene.add(m); this.crown.push({ m, h, late: .03 + j * .05 });
    }
  }

  /** Siódma gwiazda uderza w arenę: płyty falują, skały tracą ciężar, a z ziemi wyrastają kryształy. */
  starfall(color, power = 1, calm = null) { // calm = miejsce, w którym podłoga ma się nie ruszyć
    const { fx } = this.G;
    this.fallT = 0; this.power = power;
    for (const p of this.plates) p.sway = calm ? THREE.MathUtils.smoothstep(Math.hypot(p.x - calm.x, p.z - calm.z), 13, 24) : 1;
    this.sigil.material.uniforms.uC.value.setRGB(...color).multiplyScalar(.4); this.showSigil(true);
    for (const o of [...this.rocks, ...this.crown]) o.m.visible = true;
    for (const s of this.rocks) { s.y = 0; s.vy = 0; s.off = false; }
    // reszta gwiazd spada daleko za areną
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, r = 38 + Math.random() * 60, m = new THREE.Mesh(shared('gwiazda', () => new THREE.CylinderGeometry(.22, .02, 13, 5)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), late = Math.random() * .8;
      m.rotation.z = .35;
      fx.mesh(m, 2.4, (k) => { const q = k * 2.4 - late * 1.6; m.visible = q > 0 && q < 1; m.position.set(Math.cos(a) * r - q * 22, 62 - q * 90, Math.sin(a) * r); });
    }
    play('crumble');
  }

  showSigil(on) { for (const m of this.sigils) m.visible = on; }

  endFall() {
    this.fallT = null; this.showSigil(false); this.core.position.y = 0;
    for (const o of [...this.rocks, ...this.crown]) o.m.visible = false;
    for (const p of this.plates) p.mesh.position.y = 0;
  }

  animateFall(dt) {
    const t = this.fallT += dt, { fx } = this.G, P = this.power;
    if (t >= FALL) return this.endFall();
    const wave = (r) => { const q = t - r / 34; return q > 0 ? Math.abs(Math.sin(q * 8)) * Math.exp(-5 * q) * 2.6 * P : 0; };
    if (t < 1.4) {
      for (const p of this.plates) if (p.state !== 'warn') p.mesh.position.y = wave((p.r0 + p.r1) / 2) * p.sway;
      this.core.position.y = -.5 * Math.exp(-2.4 * t) * P;
    } else if (t - dt < 1.4) { this.core.position.y = 0; for (const p of this.plates) p.mesh.position.y = 0; }
    const u = this.sigil.material.uniforms, fade = .75 * THREE.MathUtils.smoothstep(t, 2.3, 4) + .25 * THREE.MathUtils.smoothstep(t, 5, FALL); // przygasa, zanim Malgor znowu zaatakuje
    u.uR.value = t * 34; u.uT.value = t; u.uA.value = Math.min(1, t * 4) * (1 - fade); u.uHeat.value = Math.max(0, 1 - t / (FALL * .7)) * P;
    this.top.emissive.lerp(u.uC.value, .5 * (1 - fade)); this.top.emissiveIntensity += .5 * Math.exp(-1.5 * t);
    for (const s of this.rocks) { // unoszą się powoli, a potem ciężar wraca
      const q = t - s.r / 34;
      if (q < 0 || s.off) { s.m.visible = false; continue; }
      if (t < 4.3) s.y += (s.high * P - s.y) * (1 - Math.exp(-2.2 * s.v * dt)); else if (s.y > -2) { const was = s.y; s.vy -= 20 * dt; s.y += s.vy * dt; if (was > 0 && s.y <= 0) fx.burst({ x: s.x, y: .1, z: s.z }, { n: 5, color: [.35, .4, .55], speed: 3, up: 2, gravity: 10, size: .4, life: .5 }); }
      s.m.visible = s.y > -1; s.m.position.set(s.x, s.y + Math.sin(t * 1.5 + s.w) * .18, s.z);
      s.m.rotation.set(t * s.v * .7 + s.w, t * s.v, 0); s.m.scale.setScalar(s.s * Math.min(1, q * 6));
    }
    this.shardMat.emissive.copy(u.uC.value).multiplyScalar(.015 + Math.exp(-3.5 * t) * .8);
    for (const c of this.crown) {
      const up = Math.min(1, Math.max(0, t - c.late) / .12), down = THREE.MathUtils.smoothstep(t, .8 + c.late, 1.3 + c.late), k = (1 + .25 * Math.exp(-5 * t)) * up * (1 - down);
      c.m.visible = k > .01; c.m.scale.set(1.5 * Math.max(.01, k), Math.max(.01, c.h * k * P), 1.5 * Math.max(.01, k));
    }
  }

  clear(p) { p.state = 'ok'; p.t = p.ash = p.flame = 0; p.tint.visible = p.fire.visible = false; p.mesh.position.y = 0; }

  setPhase(n) {
    this.phase = n;
    for (const p of this.plates) if (p.state !== 'ok') this.clear(p);
    const { fx } = this.G, c = this.look[n].cracks;
    if (this.look === LOOK) for (const s of this.spikes) fx.burst({ x: s.x, y: 0, z: s.z }, { n: 8, color: c, speed: 6, up: 6, gravity: 12, life: .9 });
    play('crumble');
  }

  at(x, z) {
    const r = Math.hypot(x, z);
    if (r < CORE_R || r > FLOOR_R) return null;
    const a = (Math.atan2(-z, x) + TAU) % TAU;
    return r < MID_R ? this.plates[Math.floor(a / TAU * MID_N) % MID_N] : this.plates[MID_N + Math.floor(a / TAU * OUT_N) % OUT_N];
  }

  // ---------- ogień bossa: ostrzega, płonie kilka sekund, gaśnie
  ignite(p, delay = 1.5, burn = 5) {
    if (!p || p.state !== 'ok') return;
    if (this.plates.filter((q) => q.state !== 'ok').length >= MAX_BURNING) return;
    this.clear(p);
    Object.assign(p, { state: 'warn', t: delay, delay, burn });
    p.tint.visible = true;
  }

  igniteRandom(n, burn) {
    this.plates.filter((p) => p.state === 'ok').sort(() => Math.random() - .5).slice(0, n)
      .forEach((p, i) => this.ignite(p, 1.5 + i * .1, burn));
  }

  randomPoint(p) {
    const a = p.a0 + Math.random() * (p.a1 - p.a0), r = p.r0 + Math.random() * (p.r1 - p.r0);
    return { x: Math.cos(a) * r, y: .1, z: -Math.sin(a) * r };
  }

  /** Działa tylko w trakcie walki: odliczanie ognia. */
  update(dt) {
    const { fx, player } = this.G;
    const here = player.pos.y < .3 ? this.at(player.pos.x, player.pos.z) : null;

    for (const p of this.plates) {
      const u = p.tint.material.uniforms;
      if (p.state === 'warn') {
        p.t -= dt;
        const k = 1 - p.t / p.delay;
        u.uBurn.value = 0; u.uK.value = k; u.uA.value = 1;
        p.mesh.position.y = Math.random() * -.07 * k;
        if (Math.random() < dt * 26 * k) fx.burst(this.randomPoint(p), { n: 2, color: [3.6, 1.1, .2], speed: 1, up: 4 + k * 4, size: .3, life: .5, gravity: 6 }); // ze szczelin strzelają iskry
        if (p.t <= 0) { // płyta się topi: zapada się w lawę, a nad nią wybucha słup ognia
          p.state = 'burn'; p.t = p.burn; p.ash = 1; play('ignite'); fx.shake(.22); fx.light({ x: p.x, y: 3, z: p.z }, 0xff6a20, 150, .6);
          for (let i = 0; i < 3; i++) { const q = i ? this.randomPoint(p) : p; geyser(fx, q.x, 0, q.z, { color: [3.2, .8, .12], h: i ? 5 : 10, r: i ? .8 : 1.5, dur: i ? .7 : 1 }); } for (let i = 0; i < 14; i++) fx.burst(this.randomPoint(p), { n: 4, color: [4, 1.4, .3], speed: 3, up: 7, size: .7, life: .7 }); }
      } else if (p.state === 'burn') {
        p.t -= dt;
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) fx.burst(this.randomPoint(p), { n: 1, color: [3.6, 1.1, .2], speed: .8, up: 5, size: 1, life: .7, drag: 1 });
        if (Math.random() < dt * .9 && p.t > .8) { const q = this.randomPoint(p); geyser(fx, q.x, 0, q.z, { color: [3, .7, .1], h: 3 + Math.random() * 2.5, r: .6, dur: .6 }); } // bulgocze
        if (p.t <= 0) { p.state = 'ok'; p.t = 0; } // już nie parzy, skorupa tylko stygnie
      }
    }

    this.burnT -= dt;
    if (here?.state === 'burn' && this.burnT <= 0) { this.burnT = .6; player.burn(5); }
  }

  /** Sam wygląd: płynne przejście między fazami. */
  animate(dt) {
    const L = this.look[this.phase], k = 1 - Math.exp(-1.6 * dt), t = this.G.time;
    this.lines.lerp(new THREE.Color().setRGB(...L.lines), k);
    this.crackColor.lerp(new THREE.Color().setRGB(...L.cracks), k);
    this.rise += (L.rise - this.rise) * k;
    this.top.emissive.copy(this.lines);
    this.top.emissiveIntensity = .85 + Math.sin(t * 1.3) * .25;
    this.living.update(dt, this.phase, this.plates, this.look === LOOK);
    for (const p of this.plates) {
      const burn = p.state === 'burn'; p.flame += ((burn && p.t > .4 ? 1 : 0) - p.flame) * (1 - Math.exp(-(burn ? 9 : 5) * dt));
      p.fire.visible = p.flame > .02; p.fire.scale.y = Math.max(.01, 2.1 * p.flame);
      if (p.state === 'ok' && p.ash > 0) p.ash = Math.max(0, p.ash - dt * .9);
      if (p.state !== 'warn') { p.tint.visible = p.ash > 0; const u = p.tint.material.uniforms; if (p.ash > 0) { u.uBurn.value = 1; u.uA.value = p.ash; } }
      if (p.state !== 'warn' && this.fallT == null) p.mesh.position.y = -(p.ash * .3 + p.breath * (1 - p.ash));
    }
    if (this.fallT != null) this.animateFall(dt);
    this.cracks.material.color.copy(this.crackColor).multiplyScalar(.75 + Math.sin(t * 2.1) * .25);
    this.cracks.tick(t); this.talonGlow.copy(this.crackColor).multiplyScalar(1.1 + Math.sin(t * 2.1) * .35);
    const cam = this.G.camera.position;
    for (const s of this.spikes) {
      // szpon, w który weszłaby kamera, na ten czas chowa się pod krawędź
      const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(cam.x - s.x, cam.z - s.z), 4.5, 8);
      s.duck += (near - s.duck) * (1 - Math.exp(-9 * dt));
      s.m.visible = this.rise > .02;
      s.m.position.y = -13 * (1 - THREE.MathUtils.clamp(this.rise * (1 + s.late) - s.late * .3, 0, 1) ** .6) - 11 * s.duck;
    }
  }
}
