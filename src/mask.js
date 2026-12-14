// Pęknięcia maski: jeden rysunek dla modelu w grze i dla ikony przy pasku życia.
// Współrzędne w tysięcznych metra na twarzy maga (x w jego prawo, y w górę); at = ile życia musi ubyć.
const CRACKS = [
  { at: .12, p: [[30, 262], [22, 240], [27, 222], [19, 205]] },
  { at: .25, p: [[27, 222], [44, 214], [52, 196], [66, 190], [78, 196]] },
  { at: .38, p: [[-66, 228], [-46, 216], [-40, 200]] },
  { at: .42, p: [[-46, 216], [-24, 228], [-8, 220], [2, 232]] },
  { at: .5, p: [[19, 205], [6, 190], [10, 170], [-2, 152], [2, 140]] },
  { at: .6, p: [[10, 170], [30, 160], [48, 172], [70, 168]] },
  { at: .66, p: [[52, 196], [48, 172], [56, 150], [46, 120]] },
  { at: .78, p: [[6, 190], [-18, 172], [-30, 155], [-42, 135], [-36, 108]] },
  { at: .86, p: [[-40, 200], [-58, 182], [-74, 188]] },
];
/** Kawałki, które odpadają i odsłaniają ogień. */
const HOLES = [
  { at: .66, p: [[10, 170], [30, 160], [48, 172], [56, 150], [46, 115], [36, 92], [18, 92], [8, 145]] },
  { at: .82, p: [[34, 296], [22, 240], [27, 222], [44, 214], [52, 196], [66, 190], [95, 205], [80, 296]] },
];
export const STAGES = [...CRACKS, ...HOLES].map((c) => c.at);

const v = ([x, y]) => `vec2(${(x / 1000).toFixed(4)}, ${(y / 1000).toFixed(4)})`;
const edges = (p) => p.map((a, i) => [a, p[(i + 1) % p.length]]);
const GLSL = `
  uniform float uBreak, uGold, uT; varying vec3 vM;
  float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
  bool cross2(vec2 p, vec2 a, vec2 b){ return (a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x; }
  vec3 cracked(vec3 col){
    vec2 p = vM.xy + .0006 * sin(vM.yx * vec2(640., 710.)) + .0004 * sin(vM.yx * vec2(1730., 1510.));
    float d = 1., hole = 0., q;
    ${CRACKS.map((c) => `q = 1.; ${c.p.slice(1).map((b, i) => `q = min(q, seg(p, ${v(c.p[i])}, ${v(b)}));`).join(' ')} d = min(d, q / max(.001, smoothstep(${c.at.toFixed(2)}, ${(c.at + .08).toFixed(2)}, uBreak)));`).join('\n    ')}
    bool c;
    ${HOLES.map((h) => `c = false; ${edges(h.p).map(([a, b]) => `if (cross2(p, ${v(a)}, ${v(b)})) c = !c;`).join(' ')} if (c && uBreak > ${h.at.toFixed(2)}) hole = 1.;`).join('\n    ')}
    float f = .5 + .5 * sin(p.x * 260. + sin(p.y * 190. - uT * 5.) * 2.) * sin(p.y * 210. - uT * 7.);
    vec3 fire = mix(vec3(.45, .02, .01), vec3(3., .95, .12), f * f);
    col = mix(col, fire, hole * (1. - uGold));
    vec3 core = mix(vec3(1.2 + uBreak * 1.6, .25 + uBreak * .4, .05), vec3(1.9, 1.2, .3), uGold);
    col = mix(col, mix(vec3(.02, .01, .02), vec3(.9, .5, .1), uGold), 1. - smoothstep(.0022, .0030, d));
    return mix(col, core, (1. - smoothstep(.0008, .0014, d)) * max(uGold, smoothstep(.2, .5, uBreak)));
  }
`;

/** Dokłada pęknięcia do materiału maski. Zwraca uniformy: uBreak 0..1, uGold 1 = sklejona złotem. */
export function crackable(m) {
  const u = { uBreak: { value: 0 }, uGold: { value: 0 }, uT: { value: 0 } }, base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = `varying vec3 vM;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vM = position;')}`;
    s.fragmentShader = GLSL + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = cracked(outgoingLight);\n  #include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'mask';
  return u;
}

// ---------- ikona przy pasku życia (widziana z przodu, więc x jest odbite)
const at = ([x, y]) => `${-x} ${-y}`, line = (p) => p.map(at).join(' L');
const SIDE = [[0, 248], [22, 262], [38, 276], [59, 264], [76, 225], [73, 190], [61, 155], [49, 130], [38, 110], [33, 124], [23, 101], [25, 150], [13, 145], [0, 143]];
export const OUTLINE = `M${line([...SIDE, ...SIDE.slice(1, -1).reverse().map(([x, y]) => [-x, y])])}Z`;
export const EYE = [[10, 182], [26, 179], [42, 184], [58, 199], [42, 200], [24, 194]];
const both = (f) => f(1) + f(-1);

export function maskIcon() {
  return `<svg id="mask" viewBox="-100 -455 200 365"><defs><clipPath id="mask-clip"><path d="${OUTLINE}"/></clipPath>
    <linearGradient id="mask-fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffd24a"/><stop offset=".5" stop-color="#ff6a1f"/><stop offset="1" stop-color="#8c1410"/></linearGradient></defs>
    ${both((s) => `<path class="bone" d="M${s * 18} -258 C${s * 66} -296 ${s * 92} -362 ${s * 60} -446 C${s * 118} -366 ${s * 92} -290 ${s * 52} -262Z"/>`)}
    <path class="bone" d="${OUTLINE}"/>
    <g clip-path="url(#mask-clip)">
      ${both((s) => `<path class="paint" d="M${s * 32} -178 L${s * 38} -112"/>`)}<path class="paint" d="M0 -246 L0 -212"/>
      ${HOLES.map((c) => `<path class="hole" data-at="${c.at}" d="M${line(c.p)}Z"/>`).join('')}
      ${CRACKS.map((c) => `<g class="crack" data-at="${c.at}"><path d="M${line(c.p)}"/><path class="hot" d="M${line(c.p)}"/></g>`).join('')}
    </g>
    ${both((s) => `<path class="eye" d="M${line(EYE.map(([x, y]) => [s * x, y]))}Z"/>`)}</svg>`;
}
