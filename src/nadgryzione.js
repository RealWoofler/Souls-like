import * as THREE from 'three';
import { band, chips, crown, FACE, ground, ink, jaws, quad, scar, show, spear, star, thorn, thorns } from './nadgryziony_tusz.js?v=8f37c416';

/** Skradzione zaklęcia Malgora w stylu z nadgryziony_tusz.js. Tu jest tylko wygląd: miejsca, czasy i trafienia liczą boss.js i kradzione.js. */
const TAU = Math.PI * 2, { clamp, smoothstep: sm } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Rozbite słońce
/** Słońce maga z wygryzionym bokiem. uR: ile złotych promieni zostało, uCr: jak szeroko rozchodzą się rysy. */
const sunFace = (rays, cr = 0) => new THREE.Mesh(quad(), ink(`float r=length(vP), a0=atan(vP.y,vP.x), a=mod(a0+uT*uSpin+9.42478,6.28318)-3.14159, R=.5, st=mod(floor(uT*10.),5.)*3.;
    float w=R+.05+.13*pow(ring(a,34.,uS+st),2.)+.05*ring(a,90.,uS+st+4.), g=a/6.28318*7.+3.75, f=abs(fract(g)-.5)*2., on=step(mod(floor(g),7.),uR-.5), big=R+(.38+.05*sin(uT*8.+floor(g)*2.))*pow(1.-f,2.4)*on; w=mix(w,0.,uGo); big*=1.-uGo; R*=1.-uGo;
    if(r<w) c=vec4(CRIM,1.); if(r<R+(w-R)*.45) c=vec4(ROSE,1.); if(r<big) c=vec4(GOLD,1.); if(r<R+(big-R)*.5&&on>.5) c=vec4(PALE,1.); if(r<R) c=vec4(INK,1.);
    float cr=abs(sin(a*3.5+1.6*n1(r*14.+uS))); if(r<R*.93&&r>.1&&cr<(.0126+.05*uCr)/r) c=vec4(GOLD,1.); if(r<(.1+.05*ring(a,14.,2.)+.08*uCr)*(1.-uGo)) c=vec4(PALE,1.);
    float ca=cos(uT*uSpin), sa=sin(uT*uSpin); vec2 v=mat2(ca,sa,-sa,ca)*vP, q=v-vec2(.50,-.22); float t=atan(q.y,q.x), b=.30-.07*abs(fract(t*3.2)-.5)*2.; if(length(q)<b+.035&&r<R+.03) c=vec4(CRIM,1.); if(length(q)<b) c=vec4(0.);`,
{ uS: 3, uR: rays, uCr: cr, uSpin: .55, uLean: 0 }, FACE));

/** Malgor wypluwa słońce w górę, ono zawisa bokiem i spada w punkt p dokładnie po `dur`. */
export function sunFall(fx, from, p, dur) {
  const d = p.clone().sub(from).setY(0), side = V(d.z, 0, -d.x).normalize().multiplyScalar(Math.random() < .5 ? 9 : -9), mid = from.clone().lerp(p, .45).add(side).setY(18), end = p.clone().setY(2);
  const at = (q, o = V()) => o.set(0, 0, 0).addScaledVector(from, (1 - q) ** 2).addScaledVector(mid, 2 * q * (1 - q)).addScaledVector(end, q * q);
  const go = (t) => { const k = clamp(t / dur, 0, 1); return k < .5 ? .5 * (1 - (1 - k * 2) ** 2.2) : .5 + .5 * (k * 2 - 1) ** 2.3; };
  const m = sunFace(4), made = [show(fx, m, dur, (t, k, dt, u) => { at(go(t), m.position); m.scale.setScalar(.6 + 5 * sm(t, 0, .55)); u.uCr.value = sm(k, .55, 1) * .8; }, 1)];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .85, pts = Array.from({ length: 41 }, (_, j) => { const q = j / 40, a = at(Math.max(0, q - .01)), b = at(Math.min(1, q + .01)), s = b.sub(a).cross(V(0, 1, 0)); s.lengthSq() > 1e-6 ? s.normalize() : s.set(1, 0, 0); return at(q).addScaledVector(s, x * Math.min(1, q * 5)).add(V(0, Math.sin(q * 9 + i * 2) * .35, 0)); }), L = 9 - Math.abs(i - 2) * 1.8;
    made.push(band(fx, pts, .62, dur + .22, (t, s) => { const h = s(go(t)); return [t > dur ? h - L * (1 - (t - dur) / .22) : Math.max(0, h - L * Math.min(1, t / .5)), h]; }, { seed: i * .37 }));
  }
  return made;
}
/** Słońce uderza: gwiazda, wygryziona posadzka, odpryski, a rdzeń siedzi w dziurze i maleje, aż rozejdą się wszystkie odłamki. */
export function sunBreak(fx, p, r, stay) {
  star(fx, p.clone().setY(2.2), r, { arms: 15, dur: .46 }); star(fx, p.clone().setY(1.6), r * .6, { arms: 9, dur: .7, lean: 1.2 });
  crown(fx, p, r, { h: 7.5, dur: 1 }); crown(fx, p, r * .55, { n: 9, h: 10.5, dur: .8 }); splash(fx, p, r); scar(fx, p, r, stay + 2.2, { grow: .1 }); chips(fx, p.clone().setY(1), { out: 20, up: 13, dur: 1.1 }); chips(fx, p.clone().setY(1), { out: 11, up: 17, dur: 1.2 });
  const m = sunFace(0, 1); m.position.copy(p).setY(1.1);
  return show(fx, m, stay, (t, k, dt, u) => { m.scale.setScalar(5.6 - 2.6 * Math.min(1, t / .16)); u.uGo.value = sm(k, .15, 1) * .95; }, 1);
}
/** Tusz wyrzucony uderzeniem: grube języki wylatują ze środka i opadają na brzegu pola r. */
export function splash(fx, p, r, { n = 9, h = 8, w = .62, dur = .75 } = {}) {
  const a0 = Math.random() * TAU; for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, l = r * (.7 + .26 * Math.random()), up = h * (.6 + .5 * Math.random()), pts = Array.from({ length: 19 }, (_, j) => { const k = j / 18; return V(p.x + Math.sin(a) * l * k, .3 + up * 4 * k * (1 - k), p.z + Math.cos(a) * l * k); });
    band(fx, pts, w, dur, (t, s) => { const k = t / dur; return [s(Math.max(0, k * 1.5 - .5)), s(1 - (1 - Math.min(1, k * 1.5)) ** 2)]; });
  }
}
/** Odłamek słońca leci łukiem (ten sam tor co skała żaru) i ciągnie za sobą tusz. */
export function sunShard(fx, from, to, dur) {
  const at = (k, o = V()) => o.lerpVectors(from, to, k).setY(.8 + 52 * k * (1 - k)), m = sunFace(2, .4); m.material.uniforms.uSpin.value = 5;
  const pts = Array.from({ length: 33 }, (_, j) => at(j / 32));
  return [show(fx, m, dur, (t, k) => { at(k, m.position); m.scale.setScalar(2.1 * Math.min(1, .35 + t * 5)); }, 1), band(fx, pts, .5, dur + .2, (t, s) => { const h = s(t / dur); return [t > dur ? h - 7 * (1 - (t - dur) / .2) : Math.max(0, h - 7), h]; })];
}
/** Mniejsze trafienie w koło o promieniu r. stay: jak długo zostaje ślad. */
export function inkHit(fx, p, r, stay = 1.6) { star(fx, p.clone().setY(.9), r * 1.05, { arms: 9 }); chips(fx, p.clone().setY(.4), { out: 9, up: 9 }); return scar(fx, p, r, stay); }

// ---------- Las włóczni
const Z = V(0, 0, 1), want = new THREE.Quaternion();
/** Obraca włócznię ostrzem w kierunku d; rate: jak szybko (Infinity = od razu). */
export function aimSpear(m, d, dt = 0, rate = Infinity) { if (d.lengthSq() < 1e-6) return; want.setFromUnitVectors(Z, d.clone().normalize()); m.quaternion.slerp(want, rate === Infinity ? 1 : 1 - Math.exp(-rate * dt)); }
/** Włócznia wypluta z pyska: `fly(t)` prowadzi ją łukiem, w sekundzie `dur` wbija się w `to`. e: efekt do sprzątnięcia, m: bryła. */
export function throwSpear(fx, from, to, dur) {
  const at = (k, o = V()) => { o.lerpVectors(from, to, k); o.y += Math.sin(k * Math.PI) * 7; return o; }, m = spear(), e = show(fx, m, 99);
  const pts = Array.from({ length: 25 }, (_, j) => at(j / 24)), trail = band(fx, pts, .3, dur + .25, (t, s) => { const h = s(t / dur); return [t > dur ? h - 5 * (1 - (t - dur) / .25) : Math.max(0, h - 5), h]; });
  const fly = (t) => { const k = clamp(t / dur, 0, 1); at(k, m.position); m.scale.setScalar(.25 + .75 * sm(k, 0, .45)); aimSpear(m, at(Math.min(1, k + .02)).sub(at(Math.max(0, k - .02)))); }; fly(0);
  star(fx, from, 1.6, { dur: .22 }); return { e, m, fly, trail };
}
/** Smuga za lecącą włócznią: pts to jej tor, `dur` to czas lotu. */
export const spearTrail = (fx, pts, dur, long = 14) => band(fx, pts, .42, dur + .32, (t, s) => { const h = s(t / dur); return [t > dur ? h - long * (1 - (t - dur) / .32) : Math.max(0, h - long), h]; });

// ---------- Głodne zaćmienie
/** Zaćmienie, któremu wyrosły zęby. uLit: ile złotych promieni zapaliły pożarte strzały, uNew: kłapnięcie po pożarciu, uBite: zamknięcie szczęki na końcu. */
export function hungrySun(fx, p) {
  const m = new THREE.Mesh(quad(), ink(`float r=length(vP), a=atan(vP.y,vP.x), R=.60*uK*(1.-uGo), st=mod(floor(uT*9.),5.)*3., ang=mod(1.5708-a+.4488+6.28318,6.28318), g=ang/6.28318*7., id=floor(g), f=abs(fract(g)-.5)*2., on=step(id+.5,uLit), fresh=on*step(uLit-1.5,id)*uNew;
    float w=R+(.04+.09*pow(ring(a,34.,uS+st),2.))*uK*(1.-uGo), big=R+(.24+.12*on+.03*sin(uT*7.+id*2.)+.1*fresh)*uK*(1.-uGo)*pow(1.-f,2.2);
    if(r<big) c=vec4(on>.5?GOLD:CRIM,1.); if(r<R+(big-R)*.5) c=vec4(on>.5?PALE:INK,1.); if(r<w) c=vec4(CRIM,1.); if(r<R+.02) c=vec4(PALE,1.); if(r<R) c=vec4(INK,1.);
    float k=a/6.28318*15.+uT*.35, tooth=abs(fract(k)-.5)*2., deep=clamp(.27+.03*sin(uT*6.)+.2*uNew+.6*uBite,0.,.62), in1=R-.03-deep*(1.-tooth)*(.65+.35*h(mod(floor(k),15.)+uS))*uK;
    if(r<R-.03&&r>in1) c=vec4(CRIM,1.); if(r<R-.05&&r>in1+.05) c=vec4(ROSE,1.); if(abs(r-.17*uK)<.012&&uBite<.4&&r<R) c=vec4(GOLD,1.);`, { uS: 3, uK: 0, uLit: 0, uNew: 0, uBite: 0, uLean: 0 }, FACE));
  m.material.uniforms.uNear = { value: 0 }; // z bliska Boss.updateVortex samo je zmniejsza, więc nie rozpływa się w siatkę
  m.position.copy(p); m.scale.setScalar(.01); return show(fx, m, 99, null, 1);
}
/** Nić tuszu wciągana spiralą do słońca. */
export function strand(fx, p, R = 10) {
  const a = Math.random() * TAU, y = Math.random() * 3.4 - 1.6, pts = Array.from({ length: 26 }, (_, j) => { const k = j / 25, r = R * (1 - k) ** 1.3 + .3, b = a + k * 2.4; return V(p.x + Math.cos(b) * r, Math.max(.3, p.y + y * (1 - k)), p.z + Math.sin(b) * r); });
  return band(fx, pts, .13, .8, (t, s) => { const k = t / .8; return [s(Math.max(0, k * 1.35 - .35) ** 1.4), s(Math.min(1, k * 1.35) ** 1.4)]; });
}
/** Pożarty strzał: krótkie szarpnięcie tuszu od pocisku do paszczy. */
export function gulp(fx, q, p) { star(fx, q, 1.3, { arms: 7, dur: .24 }); band(fx, [q.clone(), q.clone().lerp(p, .5).add(V(0, .5, 0)), p.clone()], .22, .24, (t, s) => [s(Math.max(0, t / .24 * 1.6 - .6)), s(Math.min(1, t / .24 * 1.6))]); }
/** Koniec: szczęka zamyka się na całym kole znacznika. */
export function hungryEnd(fx, p, r) { star(fx, p.clone().setY(1.4), r * .68, { arms: 15, dur: .32 }); jaws(fx, p, r); scar(fx, p, r, 2.6); chips(fx, p.clone().setY(1), { out: 18, up: 11, dur: 1 }); chips(fx, p.clone().setY(1), { out: 8, up: 16, dur: 1.1 }); }

// ---------- Klatka piorunów
/** Czarny piorun: łamana z a do b, uderza w dwie klatki i znika od strony, z której przyszedł. */
export function bolt(fx, a, b, { w = .4, dur = .4, amp = 1 } = {}) {
  const L = a.distanceTo(b), n = Math.max(4, Math.round(L / 1.7)), d = b.clone().sub(a).normalize(), s = d.clone().cross(Math.abs(d.y) > .7 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), u = d.clone().cross(s), pts = [a.clone()];
  for (let i = 1; i < n; i++) pts.push(a.clone().lerp(b, i / n).addScaledVector(s, (i % 2 ? 1 : -1) * (.25 + Math.random() * .6) * amp).addScaledVector(u, (Math.random() - .5) * .7 * amp)); pts.push(b.clone());
  return band(fx, pts, w, dur, (t, q) => [q(sm(t / dur, .5, 1)), q(Math.min(1, t / .05))]);
}
/** Słup klatki: czarny cierń, który przebija podłogę po `delay` i stoi, dopóki alive() jest prawdą. */
export function post(fx, p, delay, alive) {
  const m = thorn(); m.position.copy(p); m.rotation.y = Math.random() * TAU; m.visible = false; let mark = null;
  const e = show(fx, m, 14, (t) => { if (!alive()) { mark?.quit(); return e?.quit(); } const k = t - delay; m.visible = k > 0; if (k <= 0) return; if (!mark) mark = scar(fx, p, 1.5, 14); m.scale.set(1, Math.max(.01, Math.min(1, k / .1) + .25 * Math.sin(Math.min(1, k / .3) * Math.PI)), 1); }); return e;
}
/** Płot między słupami: dwie poszarpane czarne nici w jasnym obrysie i pręga na podłodze, szeroka dokładnie tak, jak płot rani. */
export function inkFence(fx, p, q, alive) {
  const L = p.distanceTo(q), H = 2.3, yaw = Math.atan2(q.x - p.x, q.z - p.z), mid = p.clone().lerp(q, .5), made = [];
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink(`float x=(vP.x*.5+.5)*uL, y=(vP.y*.5+.5)*uH, st=floor(uT*9.); for(int i=0;i<2;i++){ float f=float(i), j=x*1.15+f*3.7, id=floor(j), q=fract(j), c0=.62+f*.98, am=.30;
      float yy=c0+am*mix(h(id+f*31.+st)-.5,h(id+1.+f*31.+st)-.5,q)*2., d=abs(y-yy), e=(.105-.02*f+.05*n1(x*4.+f*9.+st))*uUp*(1.-uGo);
      if(d<e+.10*uUp*(1.-uGo)&&c.a<.5) c=vec4(CRIM*1.3,1.); if(d<e+.055*(1.-uGo)) c=vec4(ROSE*1.15,1.); if(d<e) c=vec4(INK,1.); if(d<.026*uUp*(1.-uGo)) c=vec4(GOLD*1.2,1.); }`, { uL: L, uH: H, uUp: 0 }, undefined, { low: true }));
  wall.scale.set(L / 2, H / 2, 1); wall.position.copy(mid).setY(H / 2); wall.rotation.y = yaw + Math.PI / 2;
  const floor = new THREE.Mesh(ground(), ink(`float s=vP.y*.5*uL, d=abs(vP.x)*.5, e=.5*uUp*(1.-uGo), t=abs(fract(s*.8)-.5)*2.; if(d<e) c=vec4(ROSE,1.); if(d<e-.07) c=vec4(CRIM,1.); if(d<e-.12-.12*t) c=vec4(INK,1.); if(d<.03*uUp) c=vec4(GOLD,1.);`, { uL: L, uUp: 0 }, undefined, { low: true, polygonOffset: true, polygonOffsetFactor: -3 }));
  floor.scale.set(.5, 1, L / 2); floor.position.copy(mid).setY(.07); floor.rotation.y = yaw;
  for (const [m, o] of [[wall, 1], [floor, -1]]) { const e = show(fx, m, 14, (t, k, dt, u) => { if (!alive()) return e?.quit(); u.uUp.value = Math.min(1, t / .12); }, o); made.push(e); } return made;
}

// ---------- rozprucie posadzki: Cięcie Ciszy, promienie Paktu, wyładowania Klatki
/** Pas od `from` do `to` szeroki na w (tyle samo co znacznik) pęka w jedną stronę w `run` sekund, a potem zaciska się do zera. */
export function rip(fx, from, to, w, { dur = .9, run = .1, spikes = 1 } = {}) {
  const L = from.distanceTo(to), yaw = Math.atan2(to.x - from.x, to.z - from.z);
  const m = new THREE.Mesh(ground(), ink(`float s=(.5-.5*vP.y)*uL, y=vP.x*uW, d=abs(y), sd=y>0.?1.:0., t=abs(fract(s*.42+sd*.5+uS)-.5)*2., open=clamp((uHead-s)*.5,0.,1.)*(1.-uGo), e=uW*open*(1.-.34*t*(.6+.4*h(floor(s*.42+sd*.5+uS)+sd*7.)));
    if(d<e) c=vec4(CRIM,1.); if(d<e-.08) c=vec4(ROSE,1.); if(d<e-.30) c=vec4(INK,1.); if(abs(y-uW*.3*(n1(s*.7+uS)-.5))<.10*open&&d<e) c=vec4(GOLD,1.);`, { uL: L, uW: w / 2, uS: Math.random() * 9, uHead: 0 }, undefined, { low: true, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.scale.set(w / 2, 1, L / 2); m.position.copy(from).lerp(to, .5).setY(.08); m.rotation.y = yaw;
  if (spikes) thorns(fx, from, yaw, L, { w: w * .36, h: spikes, run, dur: dur * .75 });
  return show(fx, m, dur, (t, k, dt, u) => { u.uHead.value = t / run * (L + 2); u.uGo.value = sm(k, .4, 1); }, -1);
}

// ---------- Cięcie Ciszy
/** Ostrze maga czeka nad dalszym końcem pasa, wbija się pionowo w posadzkę dokładnie po `warn` i dalej pas pęka sam. Nie kładzie się w stronę maga. Nad środkiem areny nic nie wisi. */
export function blade(fx, end, dir, warn, big) {
  const H = big ? 8.5 : 7.2, pts = Array.from({ length: 25 }, (_, j) => { const k = j / 24; return V(0, H * (1 - k) ** 1.15, -Math.sin(k * 2.6) * H * .26 + k * 1.4); });
  let o; const e = band(fx, pts, big ? 1.35 : 1.1, warn + .3, (t, s) => { if (o) { const up = 1 - sm(t, 0, .3), k = clamp((t - warn + .16) / .16, 0, 1) ** 2; o.position.set(end.x, 1.1 + up * 2 + 2.6 * sm(t, .1, warn * .7) - k * (H + 3.6), end.z); o.rotation.x = -.45 * sm(t, .1, warn * .75) + .6 * k; } return [s(sm((t - warn) / .3, .1, 1)), s(sm(t, 0, .32))]; }, { order: 1, rim: .2 });
  o = e.obj; o.rotation.order = 'YXZ'; o.rotation.y = Math.atan2(dir.x, dir.z); o.position.copy(end).setY(1.1); return e;
}

// ---------- Krwawy pakt
/** Pieczęć z tuszu za Malgorem: otwiera się, gdy rozrywa pierś, i bije jak serce, póki trwa szał. follow(): gdzie jest Malgor. */
export function seal(fx, follow) {
  const m = new THREE.Mesh(quad(), ink(`float r=length(vP), a=atan(vP.y,vP.x), g=a/6.28318*11.+uT*.10, f=abs(fract(g)-.5)*2., id=mod(floor(g),11.), pu=.03*pow(max(0.,sin(uT*7.)),6.), K=uK*(1.-uGo), e=(.62+pu+.05*ring(a,46.,floor(uT*8.))+(.14+.20*h(id+2.))*pow(1.-f,2.))*K;
    if(r<e) c=vec4(CRIM,1.); if(r<e-.022) c=vec4(ROSE,1.); if(r<e-.036) c=vec4(INK,1.); float b=a/6.28318*30.-uT*.25; if(abs(r-(.565+pu)*K)<.011&&h(mod(floor(b),30.))>.25) c=vec4(GOLD,1.);
    float v=abs(sin(a*5.5+1.4*n1(r*9.))); if(r<.54*K&&r>.2&&v<.016/r) c=vec4(CRIM*1.2,1.); if(K<.02) c=vec4(0.);`, { uK: 0, uLean: -4.2 }, FACE));
  return show(fx, m, 99, (t, k, dt, u) => { m.position.copy(follow()); m.scale.setScalar(9.2); u.uK.value = t < .22 ? 1.12 * sm(t, 0, .22) : 1.12 - .12 * sm(t, .22, .45); }, -1);
}
/** Krew zmieszana z tuszem tryska z posadzki w kole r. */
export function gush(fx, p, r) { star(fx, p.clone().setY(1), r * .95, { arms: 9, dur: .3 }); crown(fx, p, r, { n: 11, h: 3.6, dur: .7 }); splash(fx, p, r, { n: 5, h: 5, w: .3, dur: .6 }); scar(fx, p, r, 1.5); }
