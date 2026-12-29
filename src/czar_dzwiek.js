import { trwa, cisza, ucisz, hush } from './audio.js?v=cb0275b6';

/**
 * Długie dźwięki zaklęć maga. Co klatkę wynikają ze stanu zaklęć, więc cokolwiek je przerwie (super atak, koniec walki, zmiana bossa, kradzież), pętla sama gaśnie,
 * a po super ataku wraca razem z obrazem. Pojedyncze uderzenia odpalają spells.js, nowe.js i polaczenia.js; nagrania składa dzwieki/czary.py.
 */
const RIPE = 6; // włócznie dojrzewają tyle sekund (nowe.js)
/** Uderzenia z długim ogonem: na super atak milkną, bo ma własny początek. */
const DLUGIE = 'niebo niebop slonce sloncu ciszau koscz sob sobu burzas burzaf stoss stosf wirogs cburzas wirks blizs blizf wyrokmlot wyrokfinal wyrokslad slowocisza slowokrzyk slowopudlo'.split(' ');
const WSTEP = ['swbk', 'swbd', 'swbw', 'swciag', 'swybuch']; // początek super ataku (wstep.js); gdy coś go przerwie, milknie razem z nim
let loty = [], byl = false;

/** Ryk spadającego słońca: m to jego wpis w spells.meteors, voice to dźwięk z play. */
export const lot = (m, voice) => { if (voice) loty.push({ m, voice }); };

export function dzwiekZaklec(G) {
  const S = G.spells, b = G.boss, sup = G.ult.active, gra = G.state === 'playing' && !sup && !G.finale.on && b.hp > 0 && G.player.hp > 0, h = gra && S.vortex, B = gra && !b.away && S.bones, d = gra && S.double;
  cisza(G.state === 'playing' && !!S.silence);
  if (sup && !byl) ucisz(DLUGIE, .05); else if (byl && !sup) ucisz(WSTEP, .03); byl = sup;
  if (loty.length) loty = loty.filter((l) => { if (gra && S.meteors.includes(l.m)) return true; hush(l.voice, .03); return false; });
  const n = gra && S.stuck().some((l) => l.m.parent) ? Math.min(1, S.lanceT / RIPE) : -1;
  trwa('kosct', n < 0 || h && h.blades ? 0 : .12 + .88 * n ** 1.6);
  trwa('stost', B && B.fire ? 1 : 0);
  trwa('wirogt', h && h.tornado ? 1 : 0);
  trwa('cburzat', h && h.storm ? 1 : 0);
  trwa('wirkt', h && h.blades ? .6 + .08 * Math.min(5, h.blades) : 0);
  trwa('blizt', d && d.twin && !d.leap ? 1 : 0);
}
