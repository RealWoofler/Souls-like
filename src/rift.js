import * as THREE from 'three';
import { shared } from './fx.js?v=55cc4fed';

const CYAN = [.5, 2.4, 2.9], WHITE = [2.6, 3.2, 3.4];

/** Pęknięcie przestrzeni w kształcie oka: w środku czarna pustka z wirującymi smugami, dookoła postrzępiony świecący brzeg. */
function eye() {
  return new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.9), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uOpen: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uOpen, uT; varying vec2 vP;
      void main(){
        float y = clamp(vP.y * 1.06, -1., 1.);
        float w = uOpen * .62 * pow(max(0., 1. - y * y), .8);
        float rag = .035 * sin(y * 31. + uT * 40.) + .025 * sin(y * 67. - uT * 55.);
        float d = abs(vP.x) - w * (1. + rag * 2.5);
        float rim = .022 + .07 * uOpen * (1. - abs(y));
        if (d > rim || abs(vP.y) > .94) discard;
        float a = atan(vP.y * 1.1, vP.x), r = length(vP);
        float s = step(.86, sin(a * 5. + log(r + .05) * 7. + uT * 26.));
        vec3 c = d > 0. ? mix(vec3(2.6,3.3,3.5), vec3(.25,1.5,1.9), d / rim) : mix(vec3(.004,.0,.012), vec3(.22,.12,.5), s * smoothstep(.02, .2, r));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
}

/** Smugi przestrzeni: in = wpadają do punktu, w przeciwnym razie z niego wylatują. */
function streaks(G, p, inward, n) {
  for (let i = 0; i < n; i++) {
    const d = new THREE.Vector3().randomDirection(), far = 2.2 + Math.random() * 2.4, dark = i % 3 === 0;
    const m = new THREE.Mesh(shared('smuga', () => new THREE.BoxGeometry(.05, .05, 1)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...(dark ? [.01, .005, .03] : CYAN)) }));
    m.lookAt(d);
    G.fx.mesh(m, .16 + Math.random() * .1, (k) => {
      const q = inward ? 1 - k * k : 1 - (1 - k) ** 2, len = inward ? .25 + k * 1.1 : 1.3 * (1 - k) + .05;
      m.position.copy(p).addScaledVector(d, far * q + .15); m.scale.set(1 - k * .6, 1 - k * .6, len);
    });
  }
}

/**
 * Zryw: w miejscu startu przestrzeń zapada się w punkt i wciąga maga, a na końcu drogi otwiera się szczelina, z której wychodzi.
 * Szczelina pokazuje się od razu, więc widać, gdzie mag się pojawi. time = ile trwa droga.
 */
export function openRift(G, from, to, time) {
  const { fx, world, camera } = G;
  const a = from.clone().setY(from.y + 1.15), b = to.clone().setY(to.y + 1.2);
  const face = (m) => { m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); };

  const gone = eye(); gone.position.copy(a);
  fx.mesh(gone, .3, (k, dt, m, e) => {
    const u = m.material.uniforms, grow = Math.min(1, k / .2), shut = Math.max(0, (k - .3) / .7);
    u.uT.value = e.t; u.uOpen.value = grow * (1 - shut ** 2) * 1.25;
    const s = 1 - shut * .75; m.scale.set(s, s * (1 - shut * .4), 1); face(m);
    // zassanie obrazu: najmocniejsze, gdy mag znika
    if (k < .62) world.setLens(a, .95 * (1 - k * .6), 1.5 * Math.sin(Math.PI * Math.min(1, k / .62)), 1);
  });
  streaks(G, a, true, 22);
  fx.burst(a, { n: 10, color: [.5, .25, 1.4], speed: 2, size: .6, life: .3 });

  const exit = eye(); exit.position.copy(b);
  // trochę za magiem, patrząc od kamery, żeby było widać, jak z niej wychodzi
  const away = b.clone().sub(camera.position).setY(0).normalize(); exit.position.addScaledVector(away, .55);
  let out = false;
  fx.mesh(exit, time + .26, (k, dt, m, e) => {
    const u = m.material.uniforms, q = e.t - time;
    u.uT.value = e.t + 3; face(m);
    u.uOpen.value = q < 0 ? .12 + .95 * Math.max(0, 1 + q / .09) : 1.07 * Math.max(0, 1 - q / .19) ** 1.5;
    if (q > -.07 && q < .16) world.setLens(b, .8, -.75 * (1 - Math.max(0, q) / .16), 1); // tu przestrzeń się wybrzusza
    if (k >= 1) world.setLens(null, 0, 0, 1);
    if (q > -.03 && !out) {
      out = true; streaks(G, b, false, 16);
      fx.ring(to, CYAN.map((v) => v * .5), 2.2, .25); fx.light(b, 0x77e0ff, 90, .25);
      fx.burst(b, { n: 26, color: CYAN, speed: 8, size: .4, life: .35 });
    }
  });

  // cienka rysa w powietrzu między szczelinami
  const d = b.clone().sub(a), len = d.length();
  if (len > .5) {
    const m = new THREE.Mesh(shared('rysa', () => new THREE.BoxGeometry(.035, .035, 1)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...WHITE) }));
    m.lookAt(d);
    fx.mesh(m, time + .05, (k) => { const s = Math.max(.2, k * 1.5 - .5), l = Math.max(.01, Math.min(1, k * 1.5) - s); m.position.copy(a).addScaledVector(d, s + l / 2); m.scale.set(1, 1, Math.max(.01, l * len)); });
  }
}
