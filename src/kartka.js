import { SPELLS, SLOTS } from './spells.js?v=cb0275b6';
import { initAudio, play } from './audio.js?v=cb0275b6';
import { drobny, pilnuj, przygotuj } from './litery.js?v=cb0275b6';
import { KartkaWalka } from './kartka_walka.js?v=cb0275b6';
import { KartkaWynik } from './kartka_wynik.js?v=cb0275b6';
import { ZmianaAreny } from './kartka_arena.js?v=cb0275b6';

/**
 * Wygląd „Jedna kartka”: menu z plakatem przybitym zębem, a spod niego wystają pozostali bossowie. Ekran walki jest w kartka_walka.js, wynik w kartka_wynik.js,
 * a pauza, ustawienia i trening to stare panele przebrane w kartka.css. Wszystko zależy od jednej klasy „kt” na body: bez niej gra wygląda po staremu.
 * Stary wygląd włączają Ustawienia albo adres z ?wyglad=stary. Menu samo niczego nie liczy: klika przyciski starego i woła jego Picker,
 * więc wczytywanie modeli, zapis i trening działają tą samą drogą. Obrazy robi modele/koncepty/ui/menu_obrazy.js.
 */
const SAVE = 'wyglad', OBR = 'obrazy/menu/', $ = (id) => document.getElementById(id), body = document.body;
const WYRWANI = ['Malgor się wyrwał!', 'Dyrygent się wyrwał!', 'Zatopiony Król się wyrwał!'];
WYRWANI.push('Czerń wychodzi z areny', 'Zapada noc', 'Bezcielesny się wyrwał!');
let on = !body.classList.contains('kt-stary'); // wybór czyta index.html, zanim cokolwiek się wczyta, żeby stara ramka nie mignęła

/** Miejsca, w których wystają rogi kartek: x, y, przechył. Każdy boss ma swój rozmiar rogu, więc nie wyglądają jak zakładki. */
const ROGI = [[404, 22, 4], [388, 186, -3.5], [408, 344, 3]], ROZMIAR = { malgor: [292, 161], dyrygent: [255, 173], krol: [300, 164] };
ROZMIAR.mgla = [280, 147];
/** Chwile ruchu przy zmianie bossa w ms: kartka dojeżdża, ząb wbity, imię odbite. Wybór na to nie czeka. */
const ZAB = 250, IMIE = 400, SCENA = 45;
const farba = (n, cls = '') => `<b class="kt-farba ${cls}" style="--m:url(${new URL(`${OBR}${n}.webp`, document.baseURI)})"></b>`;
const dwie = (n) => farba(n).replace(/b /, 'i ').replace(/<\/b>$/, '</i>') + farba(n);
/** Podpis zaklęcia: każda linijka to osobna odbitka. Na kartce jedna linia, na pasie z resztą po słowie w linii. */
const podpisz = (el, s, linie) => { el.innerHTML = (linie ? s.name.replace(/ (z) /, ' $1_').split(' ').map((w) => w.replace('_', ' ')) : [s.name]).map((w) => `<span>${w}</span>`).join(' '); for (const w of el.children) drobny(w); };
const znak = (id) => farba(`znak_${id}`, 'kt-znak kt-cien') + farba(`znak_${id}`, 'kt-znak');

export function kartka(G, { picker, settings, BOSSES }) {
  const start = $('menu-btn'), overlay = $('overlay'), stare = $('bossowie'), stary = (id) => stare.querySelector(`[data-id="${id}"]`);
  const spokoj = matchMedia('(prefers-reduced-motion: reduce)');
  let K, plakat, arkusz, zab, pas, spis, walcz, trening, rogi = {}, miejsca = [], miejsce = {}, boss = null, slot = -1, nad = null, czeka = 0, chcialem = null, widac = false, cel = 0, off = 0, krok = 0;
  const u = () => Math.min(innerHeight / 720, innerWidth / 1280), ruch = (el, klatki, o) => spokoj.matches ? null : el.animate(klatki, o);
  const arena = new ZmianaAreny(G, spokoj); arena.gotowa = () => !chcialem && !stare.querySelector('[aria-busy]') && (boss === G.bossId || !widac); let po = false; // po: „Walcz” wciśnięte, zanim arena się wczytała
  let czekaja = []; // ząb i stempel, które jeszcze nie zagrały: nowy wybór bossa je kasuje, żeby nie wpadły w środek jego gestu
  const dzwiek = (n, sila, po = 0) => { const at = performance.now() + po; czekaja.push(setTimeout(() => { if (widac && performance.now() - at < 120) play(n, sila); }, po)); };

  function buduj() {
    if (K) return;
    K = document.createElement('div'); K.id = 'kartka'; K.className = 'kt-ekran'; K.hidden = true;
    K.innerHTML = `<img class="kt-tytul" alt="CAPITAL SIN" src="${OBR}tytul.webp"><div class="kt-lewa"><div class="kt-plakat"><div class="kt-arkusz"><img alt=""><div class="kt-imie" role="heading" aria-level="1"></div><img class="kt-grzech" alt=""><p class="kt-opis" aria-live="polite"></p></div><img class="kt-zab" alt="" src="${OBR}zab.webp"></div>
      <div id="kt-pas" role="group" aria-label="Pozostałe zaklęcia" hidden><img alt="" src="${OBR}pas.webp"><p></p></div><div id="kt-spis" hidden><img alt="" src="${OBR}spis.webp"><dl></dl></div></div>
      <div class="kt-male"><button type="button" data-co="trening">Trening</button><button type="button" data-co="ustawienia">Ustawienia</button><button type="button" data-co="sterowanie" aria-expanded="false">Sterowanie</button></div>
      <button type="button" class="kt-walcz" aria-label="Walcz">${dwie('walcz')}</button>`;
    overlay.after(K); plakat = K.querySelector('.kt-plakat'); arkusz = K.querySelector('.kt-arkusz'); zab = K.querySelector('.kt-zab'); pas = K.querySelector('#kt-pas'); spis = K.querySelector('#kt-spis'); walcz = K.querySelector('.kt-walcz'); trening = K.querySelector('[data-co=trening]');
    for (const id in BOSSES) {
      const b = document.createElement('button'), [w, h] = ROZMIAR[id] ?? [290, 165]; b.type = 'button'; b.className = 'kt-rog'; b.dataset.id = id; b.setAttribute('aria-label', BOSSES[id].name); b.style.cssText = `width:calc(${w}*var(--u));height:calc(${h}*var(--u))`;
      b.innerHTML = `<img alt="" src="${OBR}rog_${id}.webp"><span hidden></span>`; b.onclick = (e) => { if (e.detail) b.blur(); wybierz(id); }; rogi[id] = b; K.querySelector('.kt-lewa').append(b);
      const im = new Image(); im.src = `${OBR}plakat_${id}.webp`; im.decode?.().catch(() => {}); const gr = new Image(); gr.src = `${OBR}grzech_${id}.webp`; (kartka.obrazy ??= []).push(im, gr); // plakaty są gotowe przed pierwszym kliknięciem
    }
    miejsca = SLOTS.map((s, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'kt-miejsce'; b.style.setProperty('--i', i); b.onclick = (e) => { if (e.detail) b.blur(); otworz(slot === i ? -1 : i); };
      b.onpointerenter = b.onfocus = () => { nad = b.dataset.id; }; b.onpointerleave = b.onblur = () => { nad = null; }; arkusz.append(b); return b;
    });
    K.querySelectorAll('.kt-male button').forEach((b) => drobny(b));
    walcz.onclick = (e) => { if (e.detail) walcz.blur(); if (chcialem) gotowe(); if (start.disabled) po = true; else start.click(); };
    trening.onclick = (e) => { if (e.detail) trening.blur(); $('trening-btn')?.click(); };
    K.querySelector('[data-co=ustawienia]').onclick = (e) => { e.currentTarget.blur(); $('opcje-btn').onclick(e); };
    K.querySelector('[data-co=sterowanie]').onclick = (e) => { if (e.detail) e.currentTarget.blur(); if (spis.hidden) { otworz(-1); pokazSpis(true); } else pokazSpis(false); };
    K.addEventListener('pointerdown', () => initAudio()); K.addEventListener('click', (e) => { if (G.quiet?.()) { e.preventDefault(); e.stopPropagation(); return; } if (!e.target.closest('button, #kt-pas, #kt-spis')) { otworz(-1); pokazSpis(false); } }, true);
    new MutationObserver(() => stan()).observe(stare, { attributes: true, childList: true, characterData: true, subtree: true, attributeFilter: ['aria-busy', 'aria-pressed'] });
    new MutationObserver(() => stan()).observe($('przyciski'), { attributes: true, subtree: true, attributeFilter: ['disabled', 'hidden'] });
  }

  // ---------- boss: stara kartka spada, nowa wjeżdża spod spodu, ząb ją przybija, a imię uderza jak stempel
  function wybierz(id) {
    if (id === boss || !BOSSES[id]) return;
    clearTimeout(czeka); po = false; chcialem = id; if (widac) arena.zaslon(); zmien(id, true);
    if (G.gotowy(id)) czeka = setTimeout(gotowe, spokoj.matches ? 0 : SCENA); else gotowe(); // scena przestawia się pod odbitką; przy szybkim klikaniu tylko dla ostatniego bossa
  }
  /** Boss naprawdę się zmienia. „Walcz” wciśnięte wcześniej robi to od razu. */
  function gotowe() { clearTimeout(czeka); const id = chcialem; chcialem = null; if (id && id !== G.bossId || id && stare.querySelector('[aria-busy]')) stary(id).click(); stan(); }
  function zmien(id, zRuchem) {
    const byl = boss, U = u(); boss = id; otworz(-1); pokazSpis(false); zRuchem &&= widac && byl && !spokoj.matches;
    if (zRuchem) { // zdarta kartka
      const s = arkusz.cloneNode(true); s.classList.add('kt-stary'); s.setAttribute('aria-hidden', 'true'); s.inert = true; plakat.querySelectorAll('.kt-stary').forEach((q) => q.remove()); arkusz.after(s);
      s.animate([{ transform: 'none' }, { transform: `translateY(${-7 * U}px) rotate(2.5deg)`, offset: .16, easing: 'cubic-bezier(.5,0,.9,.5)' }, { transform: `translate(${-190 * U}px,${900 * U}px) rotate(-24deg)` }], { duration: 420, fill: 'forwards' }).onfinish = () => s.remove();
    }
    arkusz.querySelector('img').src = `${OBR}plakat_${id}.webp`; const imie = arkusz.querySelector('.kt-imie'); imie.innerHTML = dwie(`imie_${id}`); imie.setAttribute('aria-label', BOSSES[id].name); const grzech = arkusz.querySelector('.kt-grzech'); grzech.src = `${OBR}grzech_${id}.webp`; grzech.alt = BOSSES[id].sin;
    const skad = miejsce[id] ?? 0; if (byl && miejsce[id] !== undefined) { miejsce[byl] = miejsce[id]; delete miejsce[id]; } else { miejsce = {}; Object.keys(BOSSES).filter((q) => q !== id).forEach((q, i) => { miejsce[q] = i; }); }
    for (const q in rogi) { const r = rogi[q], m = miejsce[q]; r.hidden = m === undefined; if (r.hidden) continue; const [x, y, k] = ROGI[m % 3]; r.style.left = `calc(${x}*var(--u))`; r.style.top = `calc(${y}*var(--u))`; r.style.setProperty('--r', `${k}deg`); r.style.zIndex = 3 - m; }
    stan(); if (!zRuchem) return;
    for (const a of [arkusz, zab, imie, grzech, plakat]) a.getAnimations().forEach((q) => q.cancel());
    const [x, y, k] = ROGI[skad % 3];
    arkusz.animate([{ transform: `translate(${(x - 190) * U}px,${(y - 150) * .45 * U}px) rotate(${k * 1.6}deg) scale(.93)` }, { transform: `translate(${-10 * U}px,${4 * U}px) rotate(-1.4deg) scale(1.015)`, offset: .8, easing: 'ease-out' }, { transform: 'none' }], { duration: ZAB - 10, easing: 'cubic-bezier(.2,.75,.3,1)' });
    zab.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${24 * U}px,${-70 * U}px) rotate(50deg)`, opacity: 0, offset: .3 }, { transform: `translate(${46 * U}px,${-150 * U}px) rotate(34deg)`, opacity: 0, offset: .62 }, { transform: `translate(${30 * U}px,${-100 * U}px) rotate(24deg)`, opacity: 1, offset: .7, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: `translate(0,${6 * U}px)`, offset: .94 }, { transform: 'none' }], { duration: ZAB + 20 });
    plakat.animate([{ transform: 'none' }, { transform: `translateY(${5 * U}px) rotate(1.1deg)` }, { transform: 'rotate(-.6deg)' }, { transform: 'none' }], { delay: ZAB, duration: 150, easing: 'ease-out' });
    imie.animate([{ transform: 'scale(2.5) rotate(-5deg)', opacity: 0 }, { transform: 'scale(1.9) rotate(-4deg)', opacity: 1, offset: .35 }, { transform: 'scale(.97)', offset: .85 }, { transform: 'none' }], { delay: IMIE - 110, duration: 130, easing: 'cubic-bezier(.6,0,1,.7)', fill: 'backwards' });
    grzech.animate([{ transform: 'scale(1.7) rotate(4deg)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'scale(.97)', offset: .85 }, { transform: 'none' }], { delay: IMIE + 30, duration: 110, easing: 'cubic-bezier(.6,0,1,.7)', fill: 'backwards' });
    imie.querySelector('i').animate([{ transform: 'none' }, { transform: `translate(${11 * U}px,${-8 * U}px)`, offset: .5 }, {}], { delay: IMIE, duration: 120, fill: 'backwards' });
    K.animate([{ transform: 'none' }, { transform: `translate(${3 * U}px,${4 * U}px)` }, { transform: `translate(${-2 * U}px,${-1 * U}px)` }, { transform: 'none' }], { delay: IMIE, duration: 110 });
    rogi[byl]?.animate([{ transform: `translateX(${-210 * U}px) rotate(0deg)` }, { transform: `translateX(${12 * U}px) rotate(${ROGI[miejsce[byl] % 3][2] * 1.5}deg)`, offset: .75 }, {}], { delay: 150, duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    czekaja.forEach(clearTimeout); czekaja = []; dzwiek('kpapier', 1); dzwiek('kzab', 1, ZAB); dzwiek('kstempel', 1, IMIE);
  }

  // ---------- zaklęcia
  function otworz(i) {
    const bylo = slot; slot = i; if (i < 0) nad = null; rysuj(); if (i < 0) { pas.hidden = true; return; }
    pokazSpis(false); pas.hidden = false; const U = u(); if (bylo === i) return;
    ruch(pas, bylo < 0 ? [{ transform: `translateX(${-400 * U}px) rotate(-3deg)` }, { transform: `translateX(${12 * U}px) rotate(.8deg)`, offset: .75 }, { transform: 'none' }] : [{ transform: 'none' }, { transform: `translate(${7 * U}px,${2 * U}px) rotate(.7deg)` }, { transform: 'none' }], { duration: bylo < 0 ? 210 : 120, easing: 'cubic-bezier(.2,.8,.3,1)' });
    dzwiek('kpapier', .4);
  }
  function wloz(id, i) {
    picker.put(id, i); const U = u(); // Picker zapisuje zestaw i zamienia miejscami, gdy zaklęcie leżało pod innym klawiszem
    for (const z of miejsca[i].querySelectorAll('.kt-znak')) ruch(z, [{ transform: 'scale(1.9) rotate(-9deg)' }, { transform: 'scale(.94)', offset: .75 }, {}], { duration: 120, easing: 'cubic-bezier(.6,0,1,.7)' });
    ruch(plakat, [{ transform: 'none' }, { transform: `translateY(${2.5 * U}px) rotate(.35deg)` }, { transform: 'none' }], { delay: 85, duration: 90 }); dzwiek('kstempel', .5, 80);
  }
  function rysuj() {
    if (!K) return; const { hand } = G.spells;
    miejsca.forEach((b, i) => { const s = hand[i]; if (b.dataset.id !== s.id) { b.dataset.id = s.id; b.innerHTML = `${farba(`klawisz_${s.key.toLowerCase()}`, 'kt-klawisz')}${znak(s.id)}<span class="kt-nazwa"></span>`; podpisz(b.lastElementChild, s); b.setAttribute('aria-label', `${s.key}: ${s.name}`); } b.title = s.hint; b.setAttribute('aria-expanded', i === slot); });
    if (slot < 0) return; const reszta = SPELLS.filter((s) => !hand.some((h) => h.id === s.id)), klucz = reszta.map((s) => s.id).join();
    if (pas.dataset.co !== klucz) {
      pas.dataset.co = klucz; const fokus = pas.contains(document.activeElement); pas.querySelectorAll('.kt-karta').forEach((q) => q.remove()); nad = null;
      const kol = reszta.length === 5 || reszta.length === 6 ? 3 : 4, rz = Math.ceil(reszta.length / kol); pas.style.setProperty('--kol', kol); pas.style.setProperty('--rz', rz); pas.querySelector('img').src = `${OBR}${rz > 1 ? 'spis' : 'pas'}.webp`; // wyższa kartka ma własny papier, żeby strzępy się nie rozciągały
      reszta.forEach((s, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'kt-karta'; b.dataset.id = s.id; b.style.setProperty('--x', i % kol); b.style.setProperty('--y', Math.floor(i / kol)); b.innerHTML = `${znak(s.id)}<span class="kt-nazwa"></span>`; podpisz(b.lastElementChild, s, true);
        b.onclick = (e) => { if (e.detail) b.blur(); wloz(s.id, slot); }; b.onpointerenter = b.onfocus = () => { nad = s.id; opis(); }; b.onpointerleave = b.onblur = () => { nad = null; opis(); }; pas.insertBefore(b, pas.lastElementChild);
      });
      if (fokus) pas.querySelector('.kt-karta')?.focus();
    }
    opis();
  }
  function opis() { const s = SPELLS.find((q) => q.id === nad); pas.querySelector('p').textContent = s ? s.hint : `Kliknij zaklęcie, a trafi pod ${SLOTS[Math.max(0, slot)].key}. Klawisz wciśnięty nad innym zaklęciem działa od razu.`; }

  function pokazSpis(tak) {
    if (spis.hidden === !tak) return; if (tak) { spis.querySelector('dl').innerHTML = $('controls').innerHTML.replace(/ id="[^"]*"/g, ''); }
    spis.hidden = !tak; K.querySelector('[data-co=sterowanie]').setAttribute('aria-expanded', tak); if (!tak) return; const U = u();
    ruch(spis, [{ transform: `translateX(${-460 * U}px) rotate(4deg)` }, { transform: `translateX(${12 * U}px) rotate(-1deg)`, offset: .75 }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,.8,.3,1)' }); dzwiek('kpapier', .5);
  }

  /** Przepisuje ze starego menu to, co się dzieje: wczytywanie, błąd, zablokowane przyciski, wybrany boss. */
  function stan() {
    if (!K || !boss) return; const laduje = stare.querySelector('[aria-busy]')?.dataset.id;
    if (!laduje && !chcialem && boss !== G.bossId) { po = false; zmien(G.bossId, widac); return; } // boss się nie wczytał albo zmienił go ktoś inny
    if (po && !laduje && !chcialem && !start.disabled) { po = false; start.click(); return; }
    const t = $('trening-btn'); trening.hidden = !t || t.hidden; trening.disabled = !!t?.disabled;
    arkusz.querySelector('.kt-opis').textContent = laduje === boss ? 'Wczytywanie…' : ''; arkusz.querySelector('.kt-grzech').hidden = laduje === boss; // pod imieniem stoi grzech, a na czas wczytywania ustępuje miejsca
    for (const id in rogi) { const zle = stary(id)?.querySelector('small')?.textContent.startsWith('Nie wczytał'); const s = rogi[id].querySelector('span'); s.hidden = !zle; s.textContent = zle ? 'Nie wczytał się' : ''; }
  }

  // ---------- pokazywanie: tylko główne menu; pauzę i trening przebiera styl, a wynik ma własną kartkę
  function pokaz(tak) {
    if (tak === widac) { if (tak) { rysuj(); stan(); } return; } widac = tak; body.classList.toggle('kt-on', tak); cel = tak ? -25 : 0; kamera();
    if (tak) { buduj(); K.getAnimations({ subtree: true }).forEach((a) => a.cancel()); K.classList.remove('kt-leci'); K.hidden = false; otworz(-1); pokazSpis(false); if (boss !== G.bossId) zmien(G.bossId, false); rysuj(); stan(); return; }
    if (!K) return; clearTimeout(czeka); chcialem = null; po = false; arena.walka();
    if (G.state !== 'playing' || spokoj.matches) { K.hidden = true; return; }
    const U = u(); K.classList.add('kt-leci'); pas.hidden = spis.hidden = true; // walka już trwa, a kartka zrywa się z zęba i spada
    for (const id in rogi) rogi[id].animate([{}, { transform: `translate(${-420 * U}px,${120 * U}px) rotate(-14deg)` }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
    plakat.animate([{ transform: 'none' }, { transform: `translateY(${-8 * U}px) rotate(2deg)`, offset: .15, easing: 'cubic-bezier(.5,0,.9,.5)' }, { transform: `translate(${-260 * U}px,${960 * U}px) rotate(-26deg)` }], { duration: 400, fill: 'forwards' });
    setTimeout(() => { if (!widac) { K.hidden = true; K.classList.remove('kt-leci'); } }, 420);
  }
  /** Mag stoi w menu po prawej, obok kartki; na początku walki kamera płynnie wraca na środek. */
  function kamera() {
    if (krok) return; let last = performance.now(); const c = G.camera;
    const f = (now) => { const k = 1 - Math.exp(-(now - last) / 90); last = now; off += (cel - off) * k; if (Math.abs(cel - off) < .02) off = cel; c.filmOffset = off; c.updateProjectionMatrix(); krok = off === cel ? 0 : requestAnimationFrame(f); }; krok = requestAnimationFrame(f);
  }

  const walka = new KartkaWalka(G), wynik = new KartkaWynik(G, BOSSES), show = G.score.show;
  G.score.show = function (won, id, t) { const g = show.call(this, won, id, t); if (on && !G.trening.on) wynik.pokaz(won, id); return g; };
  document.querySelector('#ustawienia h1') && pilnuj(document.querySelector('#ustawienia h1')); const naglowek = document.querySelector('#trening h2'); if (naglowek) pilnuj(naglowek);
  for (const id of ['menu-title', 'menu-btn', 'cine-title', 'rytm-name']) pilnuj($(id)); // tytuł, główny przycisk, tytuł supera i ranga w złotej sali
  for (const id of ['opcje-btn', 'trening-btn', 'opcje-ok', 'do-menu', 'od-nowa', 'wyjdz']) if ($(id)) pilnuj($(id), drobny);
  const panel = $('trening-panel'), dzialy = () => panel.querySelectorAll('h3:not([data-lit])').forEach((h) => drobny(h)); if (panel) { dzialy(); new MutationObserver(dzialy).observe(panel, { childList: true, subtree: true }); } // nagłówki zmieniają się z bossem
  przygotuj(['CAPITAL SIN', 'Kara główna', 'Pauza', 'Uczta', 'Przejedzenie', 'Marsz', 'Solo', 'Tafla', 'Pęknięta tafla', 'Rysa', 'Cięcie', 'Pęknięcie', 'Burza', 'Szał', 'Rzeź', ...WYRWANI]);
  const draw = picker.draw; picker.draw = function () { draw.call(this); rysuj(); }; // zestaw zmieniony w treningu widać i tutaj
  new MutationObserver(() => { if (overlay.hidden) { pokaz(false); wynik.schowaj(); } }).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
  for (const id of ['menu-btn', 'trening-btn']) $(id)?.addEventListener('click', () => { if (chcialem) gotowe(); }, true);
  addEventListener('keydown', (e) => {
    if (!widac || e.repeat || e.ctrlKey || e.altKey || e.metaKey || settings.shown || G.quiet?.()) return;
    const i = SLOTS.findIndex((s) => s.codes.includes(e.code));
    if (i >= 0) { initAudio(); if (nad && nad !== miejsca[i].dataset.id) wloz(nad, i); else otworz(slot === i ? -1 : i); return; }
    if (['Enter', 'NumpadEnter'].includes(e.code) && start.disabled && document.activeElement === body) { walcz.click(); return; }
    if (e.code === 'Escape') { otworz(-1); pokazSpis(false); return; }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.code]; if (d) { e.preventDefault(); initAudio(); const l = Object.keys(BOSSES); wybierz(l[(l.indexOf(boss) + d + l.length) % l.length]); }
  });

  // przełącznik starego wyglądu w ustawieniach: tylko lokalnie, działa od razu, bez odświeżania
  document.querySelectorAll('#ustawienia label > span').forEach((e) => drobny(e)); body.classList.toggle('kt', on);

  const api = {
    /** Woła to stare menu za każdym razem, gdy się pokazuje. */
    menu() { body.classList.remove('kt-czeka'); body.dataset.stan = G.state; if (G.state !== 'won' && G.state !== 'lost') wynik.schowaj(); if (on || K) pokaz(on && G.state === 'menu' && !G.trening.on && !overlay.hidden); },
  };
  return api;
}
