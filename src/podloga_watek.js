import { paintFloor } from './malowanie.js?v=376cd87d';

// Podłoga Malgora malowana poza głównym wątkiem: obrazki wracają już odwrócone, tak jak Three.js odwraca zwykłe płótno.
const images = await Promise.all(paintFloor((S) => new OffscreenCanvas(S, S)).map((cv) => createImageBitmap(cv, { imageOrientation: 'flipY', colorSpaceConversion: 'none' })));
postMessage(images, images);
