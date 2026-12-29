import { SPELLS, SLOTS } from './spells.js?v=cb0275b6';

const SAVE = 'zaklecia', all = [];
/** Znak z kartki obok karty zaklęcia: nowe zaklęcie potrzebuje tylko pliku obrazy/menu/znak_<id>.webp. */
const znak = (b, id) => { b.dataset.z = id; b.style.setProperty('--z', `url(${new URL(`obrazy/menu/znak_${id}.webp`, document.baseURI)})`); };
const valid = (ids) => Array.isArray(ids) && ids.length === 3 && new Set(ids).size === 3 && ids.every((id) => SPELLS.some((s) => s.id === id));

/** Zestaw z poprzedniej gry albo trzy pierwsze zaklęcia. */
export function loadout() {
  try { const ids = JSON.parse(localStorage.getItem(SAVE)); if (valid(ids)) return ids; } catch { /* bez zapisu też działa */ }
  return SPELLS.slice(0, 3).map((s) => s.id);
}

/**
 * Wybór trzech zaklęć: klikasz kartę, a ona wchodzi na podświetlony klawisz. Zestaw zawsze jest pełny, więc nie da się wyjść z błędem.
 * Wciśnięcie Q, E albo R nad kartą przypisuje ją od razu do tego klawisza.
 */
export class Picker {
  constructor(G, box) {
    this.G = G; this.box = box; this.slot = 0; all.push(this);
    const el = (tag, cls) => { const b = document.createElement(tag); b.className = cls; if (tag === 'button') b.type = 'button'; return b; };
    const row = el('div', 'miejsca'), cards = el('div', 'karty');
    this.slots = SLOTS.map((s, i) => {
      const b = el('button', 'miejsce'); b.onclick = () => { this.slot = i; this.draw(); };
      row.append(b); return b;
    });
    this.cards = SPELLS.map((s) => {
      const b = el('button', 'karta'); b.style.setProperty('--c', s.color); b.dataset.id = s.id; znak(b, s.id);
      b.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${s.icon}</svg><b>${s.name}</b><span>${s.hint}</span><kbd></kbd>`;
      b.onclick = (e) => { this.put(s.id, this.slot); if (e.detail) { b.blur(); if (b.matches(':hover')) this.over = s.id; this.describe(); } }; // po kliknięciu myszą karta nie zostaje zaznaczona, więc klawisz działa tylko na tę pod kursorem
      b.onpointerenter = b.onfocus = () => { this.over = s.id; this.describe(); }; b.onpointerleave = b.onblur = () => { this.over = null; this.describe(); };
      cards.append(b); return b;
    });
    this.opis = el('p', 'opis'); // nazwa i opis zaklęcia pod kursorem, a bez kursora tego z wybranego klawisza
    cards.style.setProperty('--w', Math.ceil(SPELLS.length / Math.ceil(SPELLS.length / 7))); // najwyżej siedem w rzędzie, a przy większej liczbie równe rzędy
    box.append(row, cards, this.opis);
    addEventListener('keydown', (e) => {
      if (e.repeat || this.G.quiet?.()) return;
      const i = SLOTS.findIndex((s) => s.codes.includes(e.code)), id = this.over || (box.contains(document.activeElement) && document.activeElement.dataset.id);
      if (i >= 0 && id && box.offsetParent) this.put(id, i);
    });
    this.draw();
  }
  show(on) { this.box.hidden = !on; }

  /** Wkłada zaklęcie na miejsce i; jeśli leżało gdzie indziej, zamienia je miejscami. */
  put(id, i) {
    const ids = this.G.spells.hand.map((s) => s.id), was = ids.indexOf(id);
    if (was >= 0) ids[was] = ids[i];
    ids[i] = id; this.G.equip(ids); this.slot = (i + 1) % 3;
    try { localStorage.setItem(SAVE, JSON.stringify(ids)); } catch { /* jw. */ }
    for (const p of all) p.draw();
  }

  draw() {
    const { hand } = this.G.spells;
    this.slots.forEach((b, i) => {
      const s = hand[i]; b.style.setProperty('--c', s.color); b.setAttribute('aria-pressed', i === this.slot); znak(b, s.id);
      b.innerHTML = `<kbd>${s.key}</kbd><svg viewBox="0 0 40 40" aria-hidden="true">${s.icon}</svg><b>${s.name}</b>`;
    });
    for (const c of this.cards) {
      const s = hand.find((q) => q.id === c.dataset.id); c.classList.toggle('mam', !!s); c.querySelector('kbd').textContent = s ? s.key : '';
    }
    this.describe();
  }

  describe() {
    const s = SPELLS.find((q) => q.id === this.over) || this.G.spells.hand[this.slot];
    this.opis.style.setProperty('--c', s.color);
    this.opis.innerHTML = `<b>${s.name}</b>${s.hint}`;
  }
}
