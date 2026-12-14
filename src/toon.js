import * as THREE from 'three';

// trzy twarde stopnie światła zamiast płynnego przejścia
const ramp = new THREE.DataTexture(new Uint8Array([40, 40, 150, 150, 255, 255]), 6, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

/** Cienie kreskowane tuszem: ukośne linie, tym grubsze, im ciemniej. */
const HATCH = `
  float lit = dot(reflectedLight.directDiffuse, vec3(.333)) / max(dot(diffuseColor.rgb, vec3(.333)), .01);
  float line = sin((gl_FragCoord.x * 1.6 + gl_FragCoord.y) * uHatch);
  float dark = 1. - smoothstep(.12, .6, lit);
  outgoingLight *= 1. - .5 * smoothstep(1.05 - dark * .95, 1.35 - dark * .95, line);
  #include <opaque_fragment>`;

/** Materiał jak z kreskówki. Przyjmuje te same parametry co MeshStandardMaterial, a hatch dodaje kreskowanie. */
export function toon({ roughness, metalness, flatShading = false, hatch = false, ...params } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...params });
  m.flatShading = flatShading;
  if (hatch) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uHatch = { value: .85 / Math.min(2, devicePixelRatio) };
      s.fragmentShader = `uniform float uHatch;\n${s.fragmentShader.replace('#include <opaque_fragment>', HATCH)}`;
    };
    m.customProgramCacheKey = () => 'hatch';
  }
  return m;
}
