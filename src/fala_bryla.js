/**
 * Bryła wody Króla: przekrój P [(z, y)] wyciągnięty na szerokość W wzdłuż x. Three.js dostaje z zewnątrz, żeby ta sama funkcja działała w grze i w osobnym wątku
 * (fala_watek.js): budowa największej fali trwa ponad 0,1 s i zatrzymywałaby menu.
 */
export const przekroj = (THREE, P) => { const s = new THREE.Shape(); s.moveTo(...P[0]); s.splineThru(P.slice(1).map(([x, y]) => new THREE.Vector2(x, y))); s.lineTo(...P[0]); return s; };
export const bryla = (THREE, shape, W, steps) => { const q = new THREE.ExtrudeGeometry(shape, { depth: W, steps, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -W / 2).rotateY(-Math.PI / 2); q.computeVertexNormals(); return q; };
/** Przekroje: ściana z Cięcia z góry (długość 1) i fala odpływu. */
export const FALE_BRYLY = {
  sciana: [[[-1.6, 0], [-.9, 1.3], [-.2, 2.7], [.5, 3.2], [1.2, 2.9], [1.45, 2.3], [1.05, 1.95], [.75, 2.15], [.5, 1.5], [.75, .45], [1.15, 0]], 1, 72],
  odplyw: [[[-10, 0], [-6.5, 2.2], [-3.5, 5.0], [-1, 7.0], [.8, 7.9], [2.4, 7.6], [3.4, 6.5], [3.3, 5.5], [2.5, 5.1], [1.6, 5.4], [1.1, 4.6], [.9, 3.0], [1.4, 1.4], [2.6, .25], [2.9, 0]], 92, 120],
};
