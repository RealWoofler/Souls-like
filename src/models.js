import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Modele zbudowane w Blenderze (folder modele/, każdy ma swój skrypt .py). */
const get = (name) => fetch(`modele/${name}.glb?v=8f37c416`).then((r) => { if (!r.ok) throw new Error(`modele/${name}.glb: ${r.status}`); return r.arrayBuffer(); });
const fetchGlb = (name) => get(name).catch(() => new Promise((ok) => setTimeout(ok, 800)).then(() => get(name))); // chwilowy błąd sieci: jeszcze jedna próba
const parse = async (bytes) => (await new GLTFLoader().parseAsync(await bytes, 'modele/')).scene;

export const loadModels = async () => {
  const [malgor, mag, skrzydla, otoczenie] = await Promise.all(['malgor', 'mag', 'skrzydla', 'otoczenie'].map((n) => parse(fetchGlb(n))));
  return { malgor, mag, skrzydla, otoczenie };
};

/** Modele Dyrygenta pobierają się w tle zaraz po starcie, ale rozpakowują dopiero przy jego wyborze, żeby nie przycięło walki z Malgorem. */
let bytes = null, ready = null;
export const prefetchDyrygent = () => { bytes ??= ['dyrygent', 'orkiestra', 'opera'].map((n) => { const p = fetchGlb(n); p.catch(() => {}); return p; }); };
export const loadDyrygent = () => ready ??= (prefetchDyrygent(), Promise.all(bytes.map(parse)).then(([dyrygent, orkiestra, opera]) => ({ dyrygent, orkiestra, opera })))
  .catch((e) => { ready = bytes = null; throw e; }); // po porażce następny wybór pobiera wszystko od nowa, zamiast pamiętać błąd

/** Zatopiony Król i jego sala: tak samo, pobierane w tle, rozpakowywane przy wyborze. */
let bytesK = null, readyK = null;
export const prefetchKrol = () => { bytesK ??= ['krol', 'sala', 'rafa'].map((n) => { const p = fetchGlb(n); p.catch(() => {}); return p; }); };
export const loadKrol = () => readyK ??= (prefetchKrol(), Promise.all(bytesK.map(parse)).then(([krol, sala, rafa]) => ({ krol, sala, rafa })))
  .catch((e) => { readyK = bytesK = null; throw e; });
