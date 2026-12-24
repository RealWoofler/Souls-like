import * as THREE from 'three';

/** Smuga ostrza: wstęga światła między nasadą a czubkiem ostrza z ostatnich klatek, gaśnie ku tyłowi. */
export function bladeTrail(lo = [1.4, .85, .25], hi = [2.8, 2.3, 1.3], N = 20) {
  const pos = new Float32Array(N * 2 * 3), age = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAge', new THREE.BufferAttribute(age, 1)); g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(N * 2).map((_, i) => i % 2), 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uLo: { value: new THREE.Color(...lo) }, uHi: { value: new THREE.Color(...hi) } },
    vertexShader: 'attribute float aAge, aSide; varying float vA, vS; void main(){ vA = aAge; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 uLo, uHi; varying float vA, vS; void main(){ float f = pow(clamp(1. - vA, 0., 1.), 1.6) * (.25 + .75 * vS); /* clamp: ujemna podstawa potęgi dałaby NaN, a poświata rozlałaby go na cały ekran */ gl_FragColor = vec4(mix(uLo, uHi, vS) * f, 1.); }' }));
  m.frustumCulled = false; m.visible = false;
  // raw: prawdziwe pozycje ostrza, najnowsza pierwsza, z czasem; na wstęgę trafia N punktów co 1/60 s, więc smuga ma tę samą długość przy każdej liczbie klatek
  let raw = [], now = 0, len = 0; const b = new THREE.Vector3(), t = new THREE.Vector3();
  return { mesh: m, color(a, c) { m.material.uniforms.uLo.value.setRGB(...a); m.material.uniforms.uHi.value.setRGB(...c); }, update(on, base, tip, dt = 1 / 60) {
    if (on) { now += dt; len = raw.length ? Math.min(N, len + dt * 60) : 1; raw.unshift({ at: now, b: base.clone(), t: tip.clone() }); } else len = Math.max(0, len - dt * 60);
    if (len < 1e-3) raw = [];
    while (raw.length > 2 && raw.at(-2).at < now - N / 60) raw.pop();
    m.visible = raw.length > 1 && len > 1.001; if (!m.visible) return;
    for (let i = 0, j = 0; i < N; i++) {
      const q = Math.min(i, len - 1), at = now - q / 60; while (j < raw.length - 2 && raw[j + 1].at > at) j++;
      const A = raw[j], B = raw[j + 1], k = Math.min(1, Math.max(0, (A.at - at) / Math.max(1e-6, A.at - B.at)));
      b.lerpVectors(A.b, B.b, k).toArray(pos, i * 6); t.lerpVectors(A.t, B.t, k).toArray(pos, i * 6 + 3); age[i * 2] = age[i * 2 + 1] = Math.min(1, i / (len - 1));
    }
    g.attributes.position.needsUpdate = g.attributes.aAge.needsUpdate = true;
  } };
}
