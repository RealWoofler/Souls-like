import { paintFloor } from './malowanie.js?v=cb0275b6';
import { deski, sala } from './malowanie_sal.js?v=cb0275b6';

// Podłogi aren malowane poza głównym wątkiem (którą, mówi nazwa wątku): obrazki wracają już odwrócone, tak jak Three.js odwraca zwykłe płótno.
const RYSUNKI = { malgor: paintFloor, deski, sala, zlota: (c) => sala(c, true) };
try {
  if (self.name === 'plac') RYSUNKI.plac = (await import('./malowanie_plac.js?v=cb0275b6')).plac;
  const cv = RYSUNKI[self.name]((S) => new OffscreenCanvas(S, S));
  if (self.name === 'malgor') { const images = await Promise.all(cv.map((c) => createImageBitmap(c, { imageOrientation: 'flipY', colorSpaceConversion: 'none' }))); postMessage(images, images); } else {
    // gołe piksele od dołu do góry: karta przyjmuje je kilka razy szybciej niż gotowy obrazek, a te podłogi idą na nią w czasie, gdy menu już działa
    const images = cv.map((c) => { const S = c.width, d = c.getContext('2d').getImageData(0, 0, S, S).data, o = new Uint8Array(d.length), r = S * 4; for (let y = 0; y < S; y++) o.set(d.subarray(y * r, y * r + r), (S - 1 - y) * r); return { data: o, width: S, height: S }; });
    postMessage(images, images.map((i) => i.data.buffer));
  }
} catch { postMessage(null); } // błąd w tym miejscu nie wywołuje onerror u rodzica, więc trzeba go zgłosić
