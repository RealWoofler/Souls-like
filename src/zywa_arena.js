import * as THREE from 'three';
import { toon } from './toon.js?v=8f37c416';

const TAU = Math.PI * 2, { clamp, smoothstep } = THREE.MathUtils;
const GLOW = [null, [0, 0, 0], [1.5, .35, 2.6], [2.6, .5, .12]]; // barwa ognia otchłani w kolejnych fazach

/** Wspólny zegar ognia i lawy. */
const clock = { value: 0 };
const TONGUES = `float tongue(vec2 uv, float t){ float s=sin(uv.x*3.+uv.y*5.-t*9.)+.6*sin(uv.x*7.3+uv.y*9.-t*14.)+.4*sin(uv.x*1.7-uv.y*13.+t*6.); return s*.28+.62-uv.y; }`;

/** Roztopiona płyta: najpierw pęka i żarzy się w szczelinach, potem płynie lawą z ciemną skorupą, a na końcu stygnie. */
export function lavaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: clock, uK: { value: 0 }, uBurn: { value: 0 }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT, uK, uBurn, uA; varying vec2 vP;
      vec2 h(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5); }
      float cells(vec2 p){ vec2 i=floor(p), f=fract(p); float a=8., b=8.;
        for(int x=-1;x<2;x++) for(int y=-1;y<2;y++){ vec2 g=vec2(float(x),float(y)), o=h(i+g); o=.5+.38*sin(uT*.9*uBurn+6.28*o); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; }
        return b-a; }
      void main(){
        float v=cells(vP*.62+vec2(0.,uT*.12*uBurn)), pulse=.5+.5*sin(uT*(9.+uK*16.));
        float seam=1.-step(.03+.15*uK*uK, v);
        vec4 warn=vec4(mix(vec3(1.7,.2,.06), vec3(1.7,.36,.06), seam), .14+.2*uK+.08*pulse+seam*(.35+.55*uK));
        vec3 hot=v<.13 ? vec3(2.3,1.05,.16) : v<.25 ? vec3(1.3,.26,.03) : v<.34 ? vec3(.5,.05,.02) : vec3(.07,.018,.022);
        gl_FragColor=mix(warn, vec4(mix(vec3(.05,.03,.04), hot, uA), .94), uBurn); gl_FragColor.a*=uBurn>.5 ? smoothstep(0.,.35,uA) : 1.; }`,
  });
}

/** Płot ognia wzdłuż brzegu płyty. */
export function flameEdge({ a0, a1, r0, r1 }) {
  const P = [], N = 12, I = .3, pos = [], uv = [], ix = [], add = (a, r) => P.push([Math.cos(a) * r, -Math.sin(a) * r]);
  for (let i = 0; i <= N; i++) add(a0 + I / r1 + (a1 - a0 - 2 * I / r1) * i / N, r1 - I);
  for (let i = 0; i <= N; i++) add(a1 - I / r0 - (a1 - a0 - 2 * I / r0) * i / N, r0 + I);
  P.push(P[0]); let l = 0;
  P.forEach(([x, z], i) => { if (i) l += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]); pos.push(x, 0, z, x, 1, z); uv.push(l, 0, l, 1); if (i) { const q = i * 2; ix.push(q - 2, q, q - 1, q - 1, q, q + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, EDGE); m.visible = false; m.frustumCulled = false; return m;
}
const EDGE = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: clock },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float uT; varying vec2 vUv; ${TONGUES}
    void main(){ float k=tongue(vUv, uT); if(k<.12) discard; gl_FragColor=vec4(k>.46 ? vec3(1.25,.58,.08) : k>.28 ? vec3(.85,.17,.02) : vec3(.34,.03,.01), 1.); }`,
});

/** Słup ognia, który wybucha, skręca się i opada. */
export function geyser(fx, x, y, z, { color, h = 14, r = 1.6, dur = 1.1 }) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.5, r * .6, 1, 14, 10, true).translate(0, .5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: clock, uA: { value: 1 }, uC: { value: new THREE.Color(...color) } },
    vertexShader: 'varying vec2 vUv; uniform float uT; void main(){ vUv=uv; vec3 p=position; p.x+=sin(uT*7.+uv.y*5.)*uv.y*.5; p.z+=cos(uT*6.+uv.y*4.)*uv.y*.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: `uniform float uT, uA; uniform vec3 uC; varying vec2 vUv; ${TONGUES}
      void main(){ float k=tongue(vec2(vUv.x*12.56, vUv.y*.9), uT*1.2)-(1.-uA)*.9; if(k<.1) discard; gl_FragColor=vec4(k>.5 ? uC*.55+vec3(.35,.3,.2) : k>.28 ? uC*.32 : uC*.11, 1.); }`,
  }));
  m.position.set(x, y, z); m.rotation.y = Math.random() * 6;
  fx.mesh(m, dur, (k) => { const up = 1 - (1 - Math.min(1, k / .3)) ** 3; m.scale.set(1 + k * .5, Math.max(.01, h * up), 1 + k * .5); m.material.uniforms.uA.value = 1 - smoothstep(k, .4, 1); });
}

/** Ogromne oko w otchłani. Otwiera się z fazami i śledzi maga. */
function eyeMesh(size) {
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size * .62), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uT: clock, uOpen: { value: 0 }, uLook: { value: new THREE.Vector2() }, uC: { value: new THREE.Color() }, uS: { value: Math.random() * 9 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT, uOpen, uS; uniform vec2 uLook; uniform vec3 uC; varying vec2 vUv;
      void main(){
        vec2 p=vUv*vec2(1.,.62); float w=max(0.,1.-p.x*p.x*1.12), lid=.50*pow(w,.75)*uOpen, low=.34*pow(w,1.15)*uOpen, y=p.y+.05*sin(p.x*9.+uS)*w;
        float in_=min(lid-y, y+low), strokes=.5+.5*sin(atan(p.y,p.x)*46.+uS*7.);
        if(in_<0.){ float g=smoothstep(-.12-.05*strokes,0.,in_)*w*min(1.,uOpen*2.); if(in_>-.018) gl_FragColor=vec4(uC*1.2,min(1.,uOpen*4.)); else gl_FragColor=vec4(uC*.10,g*.75); return; }
        vec2 q=p-uLook*vec2(.42,.12); float r=length(q), a=atan(q.y,q.x), ray=step(.1,sin(a*17.+uS)+.6*sin(a*31.-uT*.6));
        vec3 c=vec3(.030,.010,.030)+uC*.05*step(.75,strokes);                                   // ciemne białko z żyłkami
        if(r<.30) c=mix(uC*.30, uC*.75, ray*step(.15,r)); if(abs(r-.30)<.016||abs(r-.17)<.008) c=uC*1.35;
        float slit=abs(q.x)/(.028+.02*sin(uT*1.3+uS))+abs(q.y)/.245; if(slit<1.) c=vec3(0.); else if(slit<1.18) c=uC*1.7;
        if(in_<.035) c*=.25; gl_FragColor=vec4(c,.96); }`,
  }));
}

/** Otoczenie, które żyje samo: oczy w ciemności, gejzery za krawędzią, dryfujące głazy i oddychające płyty. Niczego nie rani. */
export class LivingArena {
  constructor(G, side) {
    this.G = G; this.next = 3; this.queue = []; this.open = 0;
    // [kąt, odległość, wysokość, wielkość, od której fazy]
    this.eyes = [[.5, 150, 46, 74, 2], [2.75, 160, 34, 58, 2], [4.35, 140, 58, 64, 3], [1.65, 170, 66, 50, 3], [3.6, 130, 18, 34, 3], [5.5, 155, 30, 60, 3]].map(([a, r, y, size, from], i) => {
      const m = eyeMesh(size); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.lookAt(0, 4, 0); m.visible = false; m.renderOrder = -5; G.scene.add(m);
      return { m, from, k: 0, blink: 3 + i * 1.7, late: i * .5, t: 0 };
    });
    const geo = new THREE.DodecahedronGeometry(1);
    this.drift = Array.from({ length: 34 }, () => {
      const m = new THREE.Mesh(geo, side), s = .4 + Math.random() ** 2 * 2.2; m.scale.set(s, s * (.6 + Math.random() * .7), s); m.visible = false; G.scene.add(m);
      return { m, a: Math.random() * TAU, r: 36 + Math.random() * 20, y: -5 + Math.random() * 17, v: (.015 + Math.random() * .03) * (Math.random() < .5 ? -1 : 1), w: Math.random() * 6, s: Math.random() };
    });
  }

  update(dt, phase, plates, on) {
    const { G } = this, { fx, player, boss } = G, t = clock.value += dt, alive = on && boss.hp > 0, live = alive && phase > 1, C = GLOW[phase];
    this.open += ((live ? phase - 1 : 0) - this.open) * (1 - Math.exp(-1.2 * dt));
    for (const e of this.eyes) {
      e.t = live && phase >= e.from ? e.t + dt : 0; if ((e.blink -= dt) < -.28) e.blink = 3 + Math.random() * 6;
      e.k += ((e.t > e.late ? 1 : 0) - e.k) * (1 - Math.exp(-(e.t ? 1.6 : 5) * dt)); e.m.visible = e.k > .02; if (!e.m.visible) continue;
      const u = e.m.material.uniforms, lid = e.blink < 0 ? Math.abs(e.blink + .14) / .14 : 1, look = e.look ??= new THREE.Vector2(), P = G.ult.active ? boss.pos : player.pos;
      u.uOpen.value = e.k * (.12 + .88 * lid); const f = Math.atan2(-e.m.position.x, -e.m.position.z), x = clamp((P.x * Math.cos(f) - P.z * Math.sin(f)) / 24, -1, 1);
      look.x += (x - look.x) * (1 - Math.exp(-5 * dt)); look.y = -.6; u.uLook.value.copy(look); u.uC.value.setRGB(...C);
    }
    for (const d of this.drift) {
      const k = clamp(this.open * 1.3 - d.s * .8, 0, 1); d.m.visible = k > .02; if (!d.m.visible) continue;
      d.a += d.v * dt; d.m.position.set(Math.cos(d.a) * d.r, d.y * k - 26 * (1 - k) + Math.sin(t * .7 + d.w) * .8, Math.sin(d.a) * d.r); d.m.rotation.set(t * .15 + d.w, t * .11 + d.w, 0);
      if (this.hides(d.m.position)) d.m.visible = false;
    }
    // gejzery: pojedyncze, a co jakiś czas fala ognia obiega całą arenę
    if (live && (this.next -= dt) <= 0) {
      const lap = Math.random() < .4, a0 = Math.random() * TAU, dir = Math.random() < .5 ? 1 : -1, n = lap ? 16 : phase; this.next = lap ? 4.2 : 1.3 + Math.random() * 1.2;
      for (let i = 0; i < n; i++) this.queue.push({ t: i * (lap ? .085 : .2), a: lap ? a0 + dir * i / n * TAU : a0 + Math.random() * TAU, h: lap ? 9 + Math.random() * 4 : 12 + Math.random() * 10, r: lap ? 1.5 : 2.2 });
    }
    for (const q of [...this.queue]) {
      if ((q.t -= dt) > 0) continue; this.queue.splice(this.queue.indexOf(q), 1); if (!live) continue;
      const x = Math.cos(q.a) * 37, z = Math.sin(q.a) * 37; if (this.hides({ x, y: 0, z })) continue;
      geyser(fx, x, -5, z, { color: C, h: q.h + 5, r: q.r, dur: 1.2 }); fx.burst({ x, y: 2, z }, { n: 14, color: C, speed: 5, up: 13, size: .6, life: 1.3, gravity: 9 });
    }
    // płyty oddychają z dala od walczących: zapadają się i wracają, nigdy nie wystają
    const deep = alive && phase > 1 ? (phase - 1) * .22 : 0;
    for (const p of plates) {
      const far = Math.min(Math.hypot(p.x - player.pos.x, p.z - player.pos.z), Math.hypot(p.x - boss.pos.x, p.z - boss.pos.z)), k = deep * smoothstep(far, 9, 17) * (p.r0 > 15 ? 1 : .5);
      p.breath = (p.breath || 0) + (k * (.5 + .5 * Math.sin(t * 1.5 - p.a0 * 2)) - (p.breath || 0)) * (1 - Math.exp(-4 * dt));
    }
  }
  /** Czy coś za krawędzią stanęłoby tuż przed kamerą. */
  hides(p) { const c = this.G.camera.position; return Math.hypot(p.x - c.x, p.z - c.z) < 9; }
  reset() { this.queue.length = 0; this.next = 3; this.open = 0; for (const e of this.eyes) { e.k = e.t = 0; e.m.visible = false; } for (const d of this.drift) d.m.visible = false; }
}
