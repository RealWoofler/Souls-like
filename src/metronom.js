import * as THREE from 'three';

/**
 * Tarcza metronomu za plecami Dyrygenta: złote pierścienie, podziałka i wahadło, które dochodzi do końca dokładnie na uderzenie.
 * Sztywna i przypięta do tułowia, więc nie ma czego symulować i nic nie może w nic wejść. Tylko on ją ma: kopie (powidoki,
 * widma chóru, szeregi) powstają, zanim tarcza zostanie dodana.
 */
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `uniform float uOn, uSwing, uPulse, uSpin, uRed, uShake; varying vec2 vUv;
  float line(float d, float w) { return smoothstep(w, w * .35, abs(d)); }
  void main(){
    vec2 p = vUv * 2. - 1.; float r = length(p), a = atan(p.x, p.y), T = 6.2832; if (r > 1.) discard;
    float g = line(r - .97, .014) + line(r - .9, .009) * .9 + line(r - .55, .008) * .8 + line(r - .2, .008) * .7;
    g += step(.84, r) * step(r, .9) * smoothstep(.07, 0., abs(fract(a / T * 60.) - .5) - .43) * .75; // drobna podziałka
    g += step(.72, r) * step(r, .9) * line(fract(a / T * 12. + .5) - .5, .025);                    // godziny
    g += step(.58, r) * step(r, .68) * smoothstep(.14, 0., abs(fract(a / T * 24. + uSpin) - .5) - .36) * .55; // promienie, wolno krążą
    vec2 d = vec2(sin(uSwing), -cos(uSwing)); float along = dot(p, d), off = abs(p.x * d.y - p.y * d.x);
    float arm = step(0., along) * step(along, .84) * line(off, .03) * 1.3 + smoothstep(.1, .065, length(p - d * .7)) * 1.5 + smoothstep(.07, .045, r) * 1.2; // wahadło z ciężarkiem i oś
    float beat = line(r - .97, .03) * uPulse * 1.4; // na uderzenie zewnętrzny pierścień rozbłyska
    vec3 gold = mix(vec3(.85, .55, .2), vec3(1., .2, .12), uRed);
    float shake = 1. - uShake * step(.5, fract(sin(floor(a * 3. + uSpin * 40.) * 91.7) * 437.5)) * .7; // ogłuszony: tarcza się rwie
    float k = clamp((g * (.75 + uPulse * .5) + arm + beat) * shake, 0., 1.);
    gl_FragColor = vec4(gold * (1. + uPulse * .35), k * .9 * uOn);
  }`;

export class Metronome {
  constructor(torso) {
    this.u = { uOn: { value: 0 }, uSwing: { value: 0 }, uPulse: { value: 0 }, uSpin: { value: 0 }, uRed: { value: 0 }, uShake: { value: 0 } };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG }));
    this.m.position.set(0, 3.6, -2.6); this.m.rotation.y = Math.PI; this.m.renderOrder = 3; this.m.castShadow = false; torso.add(this.m);
    this.on = 0; this.red = 0;
  }
  /** beat: licznik uderzeń bossa; want: 0..1, jak mocno ma świecić; camera: z bliska za plecami tarcza gaśnie, żeby nie zasłaniała. */
  update(dt, beat, t, { want = 1, red = 0, shake = 0, camera }) {
    const ease = (k) => 1 - Math.exp(-k * dt), at = this.m.getWorldPosition(new THREE.Vector3()), near = camera ? THREE.MathUtils.smoothstep(at.distanceTo(camera.position), 3.5, 7) : 1;
    this.on += (want * near - this.on) * (dt ? ease(6) : 1); this.red += (red - this.red) * (dt ? ease(3) : 1);
    const f = ((beat % 1) + 1) % 1, u = this.u; u.uOn.value = this.on; u.uRed.value = this.red; u.uShake.value = shake; u.uPulse.value = (1 - f) ** 3; u.uSpin.value = shake ? t : beat * .02;
    u.uSwing.value = shake ? Math.sin(t * 17) * .3 : Math.cos(beat * Math.PI) * .55; // jak wahadło na głowie: skrajne wychylenie wypada na uderzenie
    this.m.visible = this.on > .01;
  }
}
