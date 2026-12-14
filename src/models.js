import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Modele zbudowane w Blenderze (folder modele/, każdy ma swój skrypt .py). */
const load = async (name) => (await new GLTFLoader().loadAsync(`modele/${name}.glb`)).scene;

export const loadModels = async () => {
  const [malgor, mag, skrzydla, otoczenie, dyrygent, orkiestra, opera] = await Promise.all(['malgor', 'mag', 'skrzydla', 'otoczenie', 'dyrygent', 'orkiestra', 'opera'].map(load));
  return { malgor, mag, skrzydla, otoczenie, dyrygent, orkiestra, opera };
};
