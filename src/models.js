import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Modele zbudowane w Blenderze (folder modele/, każdy ma swój skrypt .py). */
const fetchGlb = (name) => fetch(`modele/${name}.glb`).then((r) => { if (!r.ok) throw new Error(`modele/${name}.glb: ${r.status}`); return r.arrayBuffer(); });
const parse = async (bytes) => (await new GLTFLoader().parseAsync(await bytes, 'modele/')).scene;

export const loadModels = async () => {
  const [malgor, mag, skrzydla, otoczenie] = await Promise.all(['malgor', 'mag', 'skrzydla', 'otoczenie'].map((n) => parse(fetchGlb(n))));
  return { malgor, mag, skrzydla, otoczenie };
};

/** Modele Dyrygenta pobierają się w tle zaraz po starcie, ale rozpakowują dopiero przy jego wyborze, żeby nie przycięło walki z Malgorem. */
let bytes = null, ready = null;
export const prefetchDyrygent = () => { bytes ??= ['dyrygent', 'orkiestra', 'opera'].map((n) => { const p = fetchGlb(n); p.catch(() => {}); return p; }); };
export const loadDyrygent = () => ready ??= (prefetchDyrygent(), Promise.all(bytes.map(parse)).then(([dyrygent, orkiestra, opera]) => ({ dyrygent, orkiestra, opera })));
