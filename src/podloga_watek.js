import { paintFloor } from './malowanie.js?v=8f37c416';

// Podłoga Malgora malowana poza głównym wątkiem: obrazki wracają już odwrócone, tak jak Three.js odwraca zwykłe płótno.
try {
  const images = await Promise.all(paintFloor((S) => new OffscreenCanvas(S, S)).map((cv) => createImageBitmap(cv, { imageOrientation: 'flipY', colorSpaceConversion: 'none' })));
  postMessage(images, images);
} catch { postMessage(null); } // błąd w tym miejscu nie wywołuje onerror u rodzica, więc trzeba go zgłosić
