// Znak maga przy pasku życia: kark z koroną z ciętej kości widziany z tyłu i siedem płomieni. Każdy gaśnie w tej samej chwili, co język ognia na postaci (ogien.js).
const FLAMES = [ // [środek, wysokość, szerokość, przechył], od tyłu do przodu; kolejność gaśnięcia w OUT
  [-4, 118, 17, 6], [-34, 88, 14, -16], [30, 92, 14, 14], [-17, 100, 14, -10], [17, 84, 13, 2], [-46, 56, 11, -14], [44, 62, 11, 12],
];
const OUT = [5, 6, 2, 1, 4, 3, 0]; // gasną od brzegów, środkowy zostaje do końca
const tongue = ([x, h, w, l], s = 0) => { const a = w - s, y = -h + s * 2.6, f = (n) => n.toFixed(1); return `M${f(x - a)} 0C${f(x - a * 1.5)} ${f(y * .42)} ${f(x + l - a * .5)} ${f(y * .56)} ${f(x + l)} ${f(y)}C${f(x + l * .8 + a * .35)} ${f(y * .66)} ${f(x + a * 1.7)} ${f(y * .44)} ${f(x + a)} 0Z`; };
const TEETH = [[-52, 22, 30, -20], [-29, 22, 46, -9], [-3, 26, 66, -3], [24, 22, 42, 9], [50, 24, 54, 22]]; // [środek, szerokość, wysokość, wychylenie]: jak w modele/mag.py
export function znak() {
  const tooth = ([x, w, h, l]) => `M${x - w / 2} 34L${x - w * .42 + l * .4} ${34 - h * .5}L${x + l} ${34 - h}L${x + w * .30 + l * .4} ${34 - h * .42}L${x + w / 2} 34Z`, edge = ([x, w, h, l]) => `M${x - w / 2 + 3} 30L${x - w * .42 + l * .4 + 3} ${34 - h * .5}L${x + l} ${38 - h}`;
  return `<svg id="znak" viewBox="-86 -150 172 206">
    ${FLAMES.map((f, i) => `<g class="flame" data-out="${((OUT.indexOf(i) + 1) / 7 - .05).toFixed(3)}" transform="translate(0 14) scale(1 1.22)"><path class="rim" d="${tongue(f)}"/><path class="core" d="${tongue(f, 6)}"/></g>`).join('')}
    <path class="coat" d="M-40 26L-80 34L-62 50L62 50L80 34L40 26Z"/>
    ${TEETH.map((t) => `<path class="collar" d="${tooth(t)}"/><path class="pleat" d="${edge(t)}"/>`).join('')}<path class="rope" d="M-58 35Q0 44 58 35"/></svg>`;
}
