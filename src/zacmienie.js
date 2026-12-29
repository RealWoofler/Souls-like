import * as THREE from 'three';
import { play } from './audio.js?v=cb0275b6';
import { shared } from './fx.js?v=cb0275b6';
import { PAL } from './czar_baza.js?v=cb0275b6';
import { ZARK } from './czar_kosci.js?v=cb0275b6';
import { LACZONE } from './czar_laczone.js?v=cb0275b6';

/**
 * Zaćmienie (id `hole`): za bossem wschodzi czarne słońce i idzie za nim. Trafienia gracza zapalają siedem promieni,
 * a na koniec słońce spada na bossa słupem ciemności. Wspólny wygląd ma też wersja skradziona przez Malgora (boss.js, cast_hole).
 */
const TAU = Math.PI * 2, { clamp, smoothstep: sm } = THREE.MathUtils;
const VIOLET = [2.2, 1, 4], GOLD = [4.5, 3, .8], FIRE = [4.5, 1.7, .4], BLUE = [1.6, 2.4, 5];
const LASTS = 6.5, MORE = .5, /* tyle sekund dokłada każdy zapalony promień */ RAYS = 7;
const RAY = 12;       // tyle obrażeń zapala jeden promień: każdy naładowany strzał, a szybkie po dwa
const FALL = .34;     // od zerwania się słońca do uderzenia
const PULL = 15;      // z tylu metrów wciąga kule
const WAIT = 5;       // tyle czeka, gdy bossa nie da się zranić (przemiana, druga strona tafli)
/** Barwy: [promień zapalony, jego rdzeń, korona]. */
export const SUN = { mag: [[.96, .57, .14], [1.0, .86, .55], [.2, .06, .46]], malgor: [[1.0, .2, .5], [1.0, .7, .82], [.4, .03, .2]] };

const NOISE = `float h(float n){ return fract(sin(n*127.1)*43758.5453); }
  float ring(float a, float k, float s){ float x=(a/6.28318+.5)*k; float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(mod(i,k)+s),h(mod(i+1.,k)+s),f); }`;
const col = (c) => ({ value: new THREE.Color(...c) }), num = (v = 0) => ({ value: v });
function sheet(geo, uniforms, body) {
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT, uK, uLit, uNew, uFull, uPop; uniform vec3 uA, uB, uC; varying vec2 vP; ${NOISE} void main(){ ${body} if(gl_FragColor.a<.01) discard; }`,
  }));
}

/** Czarne słońce z siedmioma promieniami (44 m szerokości przy skali 1). uLit: ile się pali, uNew: błysk ostatniego, uK: rozwinięcie korony, uFull: pełne zaćmienie. */
export function sunMesh(kind = 'mag') {
  const [a, b, c] = SUN[kind];
  return sheet(new THREE.PlaneGeometry(44, 44), { uT: num(), uK: num(), uLit: num(), uNew: num(), uFull: num(), uPop: num(), uA: col(a), uB: col(b), uC: col(c) }, `
    float r=length(vP), a=atan(vP.y,vP.x), R=.37, step8=floor(uT*8.);
    float ang=mod(1.5708-a+.4488+6.28318,6.28318), seg=ang/6.28318*7., id=floor(seg), f=abs(fract(seg)-.5)*2.;
    float on=step(id+.5,uLit), fresh=on*step(uLit-1.5,id)*uNew;
    float big=R+.02+(.2+on*(.18+.03*sin(uT*9.+id*2.))+fresh*.14+uFull*.05+uPop*.2)*uK*pow(1.-f,2.6-fresh);
    float small=R+(.02+.13*pow(ring(a,46.,mod(step8,5.)*7.),2.2)+.05*ring(a,120.,step8))*uK;
    vec4 c=vec4(vec3(.006,0.,.015),(1.-smoothstep(R,.98,r))*.6*uK);
    if(r<small) c=vec4(r<R+(small-R)*.5 ? uC*2.2+.12 : uC,1.);
    if(r<big){ bool core=r<R+(big-R)*.55; c=vec4(core ? mix(uC*.75,uB,on) : mix(uC*.35,uA,on),1.); c.rgb+=fresh*vec3(.5); }
    if(r<R+.018+.03*uPop) c=vec4(vec3(1.02,.9,.95)*(.75+.4*uFull+.3*uNew),1.);
    if(r<R) c=vec4(0.,0.,0.,1.);
    float o=min(abs(r-.86)-.004,abs(r-.885)-.002); if(o<0.&&ang/6.28318<uK) c=vec4(mix(uA*.8,uB,uFull),.85);
    gl_FragColor=c;`);
}

/** Słup ciemności spadający z nieba w punkt p; w chwili powstania już uderza. w: szerokość rdzenia, r: zasięg plamy na ziemi. */
export function darkPillar(G, p, w, r, kind = 'mag') {
  const { fx, camera } = G, [a, b, c] = SUN[kind], u = () => ({ uT: num(Math.random() * 9), uK: num(), uA: col(a), uB: col(b), uC: col(c) });
  const beam = sheet(new THREE.PlaneGeometry(w * 3, 64).translate(0, 32, 0), u(), `
    float s=floor(uT*16.), y=(vP.y*.5+.5)*64., x=abs(vP.x), side=vP.x>0.?3.:0.;
    float thin=1.-smoothstep(.45,1.,uK), n=ring(y*.14,40.,side+mod(s,4.)*11.), m=ring(y*.31,60.,side+mod(s,6.)*5.);
    float W=(.34+.05*n+.03*m)*thin*(1.+.5*(1.-smoothstep(0.,.18,uK)));
    vec4 c=vec4(0.); if(x<W+(.08+.1*n)*thin) c=vec4(uC*1.9,.8); if(x<W+.05*thin) c=vec4(uB,1.); if(x<W) c=vec4(0.,0.,0.,1.);
    if(y<uK*uK*70.-22.) c.a=0.;
    gl_FragColor=c;`);
  const pool = sheet(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), u(), `
    float r=length(vP), a=atan(vP.y,vP.x), grow=1.-pow(1.-min(1.,uK*3.),3.), fade=1.-smoothstep(.6,1.,uK);
    float e=(.80+.16*pow(ring(a,34.,2.),2.))*grow; vec4 c=vec4(0.);
    if(r<e) c=vec4(uB,fade); if(r<e-.06) c=vec4(0.,0.,0.,.94*fade); if(abs(r-e*.6)<.012) c=vec4(uC*2.4,fade);
    gl_FragColor=c;`);
  beam.position.set(p.x, 0, p.z); pool.position.set(p.x, .1, p.z); beam.renderOrder = 2; pool.renderOrder = 1;
  fx.mesh(beam, .62, (k, dt) => { const q = beam.material.uniforms; q.uK.value = k; q.uT.value += dt; beam.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); });
  fx.mesh(pool, 1.1, (k) => { pool.material.uniforms.uK.value = k; });
}

/** Drobinki wciągane spiralą do punktu p. */
export function suction(fx, p, color, R = 6) {
  const a = Math.random() * 7, y = p.y + Math.random() * 3 - 1.5;
  fx.mesh(new THREE.Mesh(shared('drobina', () => new THREE.SphereGeometry(.07, 5, 4)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) })), .5,
    (k, _, m) => { const r = a + k * 2.5, q = R * (1 - k * k); m.position.set(p.x + Math.cos(r) * q, y + (p.y - y) * k, p.z + Math.sin(r) * q); });
}

/** Rysowana klatka uderzenia: czarno-biały kadr z kreskami zbiegającymi się w słońcu, potem jego negatyw. Czas jest prawdziwy, nie z gry, więc klatka mija także w pauzie i zwolnieniu. */
function impactFrame(sun, camera) {
  const q = sun.clone().project(camera), el = document.createElement('div'); document.getElementById('zacmienie')?.remove();
  el.id = 'zacmienie'; el.style.setProperty('--x', `${(q.x * .5 + .5) * 100}%`); el.style.setProperty('--y', `${(-q.y * .5 + .5) * 100}%`);
  el.append(document.createElement('i')); setTimeout(() => el.remove(), 260); document.getElementById('impact').before(el);
}

/** Metody zaklęcia dołączane do klasy Spells. `vortex.g.position` to zawsze środek bossa: tam krążą włócznie i wir ognia. */
export const eclipse = {
  hole() {
    const { boss, fx, camera } = this.G;
    this.endHole();
    const mesh = sunMesh(), at = new THREE.Vector3(), back = new THREE.Vector3(0, 0, -1);
    const h = this.vortex = { g: { position: boss.center.clone() }, sun: at, t: 0, eaten: 0, lit: 0, sum: 0, hp: boss.hp, end: LASTS, fall: 0, boom: 0, wait: 0, k: 1, news: 0, full: 0, pop: 0, age: 0 };
    h.g.position.y = Math.abs(h.g.position.y);
    for (const m of this.meteors) if (Math.hypot(m.to.x - boss.pos.x, m.to.z - boss.pos.z) < 10) m.hole = true; // spadający już meteor też wpadnie w słońce
    // wygląd liczy się w fx, więc działa także wtedy, gdy zaklęcia stoją (super atak, scena końcowa)
    h.e = fx.mesh(mesh, 1e9, (_, dt) => {
      const u = mesh.material.uniforms, G = this.G, c = h.g.position; h.age += dt;
      const size = clamp(boss.radius / 4, .7, 1) * (typeof boss.giant === 'number' ? Math.max(1, boss.giant) : 1);
      h.size = size; h.k += ((G.ult.active || G.finale.on ? 0 : 1) - h.k) * (1 - Math.exp(-9 * dt));
      const rise = 1 - (1 - Math.min(1, h.age / .6)) ** 3, f = clamp(h.fall / FALL, 0, 1), pull = f * f;
      at.copy(c).sub(camera.position).setY(0); if (at.lengthSq() > 1) back.lerp(at.normalize(), dt ? 1 - Math.exp(-14 * dt) : 1).normalize();
      at.copy(c).addScaledVector(back, 9 * size * (1 - pull)); at.y += 3.4 * size - (1 - rise) * 20 + pull * 13;
      mesh.position.copy(at); mesh.lookAt(camera.position); mesh.visible = h.k > .02;
      mesh.scale.setScalar(size * Math.max(.01, h.k) * (1 + h.news * .05 + h.full * .06) * (1 - pull * .55));
      h.news = Math.max(0, h.news - dt * 3.2); h.pop *= Math.exp(-5 * dt);
      u.uT.value = h.age; u.uK.value = rise * (1 - pull * .5); u.uLit.value = h.lit; u.uNew.value = h.news; u.uFull.value = h.full; u.uPop.value = h.pop;
    });
    play('hole'); fx.ring(boss.pos, VIOLET, 9, .6);
  },

  /** Czubek promienia nr i (0 u góry, dalej zgodnie z ruchem wskazówek), w świecie. */
  rayTip(h, i, r = 13) {
    const a = Math.PI / 2 - i / RAYS * TAU, { quaternion: q } = this.G.camera;
    return new THREE.Vector3(Math.cos(a) * r * h.size, Math.sin(a) * r * h.size, 0).applyQuaternion(q).add(h.sun);
  },

  /** Zapala następny promień; siódmy to pełne zaćmienie i słońce spada od razu. */
  lightRay(h) {
    if (h.lit >= RAYS || h.fall) return;
    const { fx } = this.G, tip = this.rayTip(h, h.lit++);
    h.news = 1; h.end += MORE; if (h.lit === RAYS) return this.fullSun(h);
    fx.lightning(h.g.position, tip, GOLD, .22, .06); fx.burst(tip, { n: 12, color: GOLD, speed: 7, size: .4, life: .4 }); play('ready');
  },

  /** Pełne zaćmienie: czas staje na dwie rysowane klatki, a wybuch promieni przychodzi tuż po nich (blast), żeby ich nie prześwietlił. */
  fullSun(h) {
    h.full = h.pop = 1; h.news = 0; h.boom = .04; play('impact'); play('combine'); this.G.hitstop(.24); impactFrame(h.sun, this.G.camera);
    if (!h.tornado && !h.blades && !this.meteors.some((m) => m.hole)) h.end = Math.min(h.end, h.t + .35); // połączenia dokańczają swoje
  },
  blast(h) {
    const { fx, hud, boss } = this.G; h.pop = 1; fx.shake(.6); hud.number(boss.center, 'Pełne zaćmienie!', '#ffd27a', true);
    for (let i = 0; i < RAYS; i++) { const at = this.rayTip(h, i, 17); fx.lightning(this.rayTip(h, i, 8), at, GOLD, .3, .09); fx.burst(at, { n: 14, color: i % 2 ? VIOLET : GOLD, speed: 13, size: .5, life: .6 }); }
    fx.light(h.g.position, 0xffcc77, 260, .5);
  },

  endHole() {
    const h = this.vortex; if (!h) return;
    this.G.fx.remove(h.e); h.tornado?.end(); h.kosci?.end();
    this.vortex = null;
  },

  updateHole(dt) {
    const h = this.vortex, { fx, boss, orbs, player } = this.G; if (!h) return;
    const p = h.g.position, shut = boss.invuln || boss.away;
    p.copy(boss.center); p.y = Math.abs(p.y);
    if (boss.hp <= 0) return this.endHole();
    h.t += dt;
    if (h.boom > 0 && (h.boom -= dt) <= 0) this.blast(h);

    // trafienia gracza zapalają promienie
    h.sum += Math.max(0, h.hp - boss.hp);
    if (h.sum >= RAY) { h.sum = 0; this.lightRay(h); }

    // kule lecą do słońca; pożarte leczą i też je karmią
    for (const o of [...orbs.list]) {
      const d = o.p.distanceTo(p); if (d >= PULL) continue;
      o.v.addScaledVector(p.clone().sub(o.p).normalize(), dt * 75); o.v.clampLength(0, 22); o.pulled = true;
      if (d < 2.2) { orbs.kill(o, false); h.eaten++; h.sum += 5; if (h.eaten <= 4) player.heal(1); }
    }
    if (h.age > .5 && Math.random() < dt * 40) suction(fx, h.sun, Math.random() < h.lit / RAYS ? GOLD : VIOLET, 11 * h.size);
    this.updateCombo(h, p, dt);
    if (this.vortex !== h) return; // porażenie mogło skończyć fazę albo walkę
    h.hp = boss.hp; // obrażenia samych połączeń nie zapalają promieni

    if (h.t < h.end) return;
    if (shut) { // nie ma w co uderzyć: słońce wisi i czeka
      h.fall = 0; if ((h.wait += dt) > WAIT) { this.cds.hole *= .5; this.endHole(); }
      return;
    }
    if (!h.fall) play('charge');
    if ((h.fall += dt) < FALL) return;
    const n = h.lit, full = n >= RAYS, C = h.tornado ? FIRE : h.storm ? BLUE : GOLD, c = p.clone();
    darkPillar(this.G, boss.pos, (5 + n * .55) * h.size, (8 + n) * h.size);
    fx.burst(c, { n: 70 + n * 14, color: C, speed: 18 + n, size: .5, life: .8 }); fx.burst(c.clone().setY(.5), { n: 60, color: VIOLET, speed: 16, up: 7, gravity: 14, size: .5, life: .9 });
    fx.light(c, 0xaa66ff, 700, .6); fx.shake(full ? .7 : .45); play('boom');
    this.endHole();
    const J = h.tornado ? PAL.slonce : h.storm ? PAL.niebo : h.blades ? ZARK : null; if (J) LACZONE.zlacz(this.G, c, J, 1.35); // połączone słońce spada mocniej
    if (full) this.G.hitstop(.08);
    boss.hurt(DMG.base + n * DMG.ray + (full ? DMG.full : 0), boss.center, { big: true, poise: 18 + n * 3 });
  },
};
const DMG = { base: 40, ray: 19, full: 37 };
