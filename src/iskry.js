/** Ile iskier wypuścić w tej klatce, żeby w sekundzie było ich tyle, co n na klatkę przy 60 FPS (niezależnie od prędkości komputera). */
export function perFrame(n, dt) { const x = n * 60 * dt, k = Math.floor(x + 1e-6); return k + (Math.random() < x - k ? 1 : 0); }
