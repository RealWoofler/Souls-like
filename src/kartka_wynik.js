import { play } from './audio.js?v=cb0275b6';
import { drobny, odbij } from './litery.js?v=cb0275b6';

/**
 * Koniec walki na kartce. Wygrana: ocena uderza jak stempel w portret bossa, a jego imię jest skreślone. Porażka: plakat wisi dalej cały,
 * a pod imieniem widać pas życia, który bossowi został. Obok czas, odbicia i idealne strzały; wszystkie liczby są pod jednym przyciskiem.
 * Liczy i zapisuje dalej wynik.js, tu tylko przepisuje się to, co wpisał do swojego panelu.
 */
const OBR = 'obrazy/menu/', $ = (id) => document.getElementById(id), farba = (n, cls = '') => `<b class="kt-farba ${cls}" style="--m:url(${new URL(`${OBR}${n}.webp`, document.baseURI)})"></b>`;

export class KartkaWynik {
  constructor(G, BOSSES) {
    this.G = G; this.BOSSES = BOSSES; this.zegary = [];
    const K = this.K = document.createElement('div'); K.id = 'kt-wynik'; K.className = 'kt-ekran'; K.hidden = true;
    K.innerHTML = `<div class="kt-lewa"><div class="kt-plakat"><div class="kt-arkusz"><img alt=""><div class="kt-imie"></div><b class="kw-kreska"></b><span class="kw-grzech"><img class="kt-grzech" alt=""><b class="kw-kreska kw-kreska2"></b></span><div class="kw-zostalo">${farba('farba', 'kh-slad')}${farba('farba', 'kh-hp')}</div><b class="kw-ocena"></b><p class="kw-podpis"><b></b><span></span></p></div><img class="kt-zab" alt="" src="${OBR}zab.webp"></div></div>
      <div class="kw-prawa"><h1 class="kw-tytul"></h1><p class="kw-zdanie"></p><div class="kw-liczby"></div></div>
      <div class="kw-reszta" hidden><img alt="" src="${OBR}spis.webp"><dl></dl></div>
      <div class="kt-male"><button type="button" data-co="reszta" aria-expanded="false">Wszystkie liczby</button><button type="button" data-co="menu">Zmień zaklęcia</button><button type="button" data-co="trening">Trening</button></div>
      <button type="button" class="kw-dalej"><span></span></button>`;
    K.querySelectorAll('.kt-male button').forEach((b) => drobny(b)); $('overlay').after(K); this.q = (s) => K.querySelector(s);
    const klik = (s, co) => { this.q(s).onclick = (e) => { if (e.detail) e.currentTarget.blur(); co(); }; };
    klik('.kw-dalej', () => $('menu-btn').click()); klik('[data-co=menu]', () => $('do-menu').click()); klik('[data-co=trening]', () => $('trening-btn')?.click());
    klik('[data-co=reszta]', () => this.reszta(this.q('.kw-reszta').hidden));
    K.addEventListener('click', (e) => { if (G.quiet?.()) { e.preventDefault(); e.stopPropagation(); } }, true); // ekran wyskakuje w środku klikania, więc przez chwilę klikanie nic nie robi, tak jak w starym
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !K.hidden) this.reszta(false); });
  }

  reszta(tak) {
    const r = this.q('.kw-reszta'); if (r.hidden === !tak) return; r.hidden = !tak; this.q('[data-co=reszta]').setAttribute('aria-expanded', tak);
    if (tak) { r.animate([{ transform: 'translateX(60%) rotate(4deg)', opacity: 0 }, { transform: 'translateX(-2%) rotate(-.6deg)', opacity: 1, offset: .75 }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,.8,.3,1)' }); play('kpapier', .5); }
  }

  schowaj() { if (this.K.hidden) return; this.K.hidden = true; document.body.classList.remove('kt-koniec'); this.zegary.forEach(clearTimeout); this.zegary = []; }

  pokaz(won, id) {
    const { K, q, G } = this, stare = $('wynik'), wiersze = [...stare.querySelectorAll('dl div')].map((d) => ({ co: d.querySelector('dt').textContent, ile: d.querySelector('dd').firstChild?.textContent ?? '', rekord: !!d.querySelector('em') }));
    K.hidden = false; document.body.classList.add('kt-koniec'); K.classList.toggle('przegrana', !won); this.reszta(false);
    this.q('.kt-arkusz > img').src = `${OBR}plakat_${id}.webp`; this.q('.kt-imie').innerHTML = farba(`imie_${id}`).replace(/^<b/, '<i').replace(/b>$/, 'i>') + farba(`imie_${id}`); this.q('.kt-grzech').src = `${OBR}grzech_${id}.webp`; this.q('.kt-grzech').alt = this.BOSSES[id].sin;
    odbij(this.q('.kw-tytul'), this.q('.kw-tytul').textContent = $('menu-title').textContent); this.q('.kw-zdanie').textContent = $('menu-text').textContent;
    const d = this.q('.kw-dalej span'); d.textContent = $('menu-btn').textContent; odbij(d);
    const o = stare.querySelector('.ocena'), litera = o.querySelector('b').textContent, kor = this.q('.kw-ocena'), pod = this.q('.kw-podpis'), kon = Math.min(1, Math.max(0, G.boss.hp / G.boss.maxHp)); kor.hidden = !won; if (won) odbij(kor, kor.textContent = litera, { px: 420, sucho: .1 });
    pod.firstElementChild.textContent = won ? o.querySelector('small').textContent : `Zostało mu ${Math.ceil(kon * 100)}% życia`; pod.lastElementChild.textContent = won ? o.querySelector('span').textContent : '';
    for (const k of K.querySelectorAll('.kw-kreska')) k.hidden = !won; const zo = this.q('.kw-zostalo'); zo.hidden = won; for (const b of zo.children) b.style.transform = `translateX(${(kon - 1) * 100}%)`;
    const war = (n) => wiersze.find((w) => w.co === n), ideal = war('Idealne strzały')?.ile.match(/\((\d+%)\)/)?.[1], L = [[war('Czas walki')?.ile, war('Czas walki')?.rekord ? 'czas walki, rekord' : 'czas walki'], [war('Odbicia')?.ile, 'odbicia'], ...(ideal ? [[ideal, 'idealne strzały']] : [])];
    this.q('.kw-liczby').innerHTML = L.map(() => '<p><b></b><span></span></p>').join(''); [...this.q('.kw-liczby').children].forEach((p, i) => { p.firstChild.textContent = L[i][0]; odbij(p.firstChild); p.lastChild.textContent = L[i][1]; drobny(p.lastChild); });
    this.q('.kw-reszta dl').innerHTML = stare.querySelector('dl').innerHTML; const t = $('trening-btn'); this.q('[data-co=trening]').hidden = !t || t.hidden;
    this.ruch(won);
  }

  ruch(won) {
    const u = Math.min(innerHeight / 720, innerWidth / 1280), dz = (n, sila, po) => this.zegary.push(setTimeout(() => play(n, sila), po)), a = (s, k, o) => this.q(s).animate(k, { fill: 'backwards', ...o });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    a('.kt-arkusz', won ? [{ transform: `translate(${-560 * u}px,${60 * u}px) rotate(-14deg)` }, { transform: `translate(${10 * u}px,0) rotate(1deg)`, offset: .8 }, { transform: 'none' }] : [{ transform: `translateY(${-760 * u}px) rotate(3deg)` }, { transform: `translateY(${8 * u}px) rotate(-.6deg)`, offset: .82 }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.75,.3,1)' });
    a('.kt-zab', [{ transform: `translate(${30 * u}px,${-120 * u}px) rotate(30deg)`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none' }], { delay: 170, duration: 90, easing: 'cubic-bezier(.7,0,1,.6)' });
    const uderz = (s, z, po, d = 130) => a(s, [{ transform: `scale(${z}) rotate(-6deg)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'scale(.96)', offset: .85 }, { transform: 'none' }], { delay: po, duration: d, easing: 'cubic-bezier(.6,0,1,.7)' });
    uderz('.kw-tytul', 1.7, 300); [...this.q('.kw-liczby').children].forEach((p, i) => p.animate([{ opacity: 0, transform: `translateX(${26 * u}px)` }, { opacity: 1, transform: 'none' }], { delay: 460 + i * 70, duration: 150, easing: 'ease-out', fill: 'backwards' }));
    dz('kpapier', 1, 0); dz('kzab', 1, 250); dz('kstempel', .6, 420);
    const wstrzas = (po, s) => { this.q('.kt-plakat').animate([{ transform: 'none' }, { transform: `translateY(${s * u}px) rotate(${s * .16}deg)` }, { transform: `rotate(${s * -.08}deg)` }, { transform: 'none' }], { delay: po, duration: 180, easing: 'ease-out' }); };
    if (won) { uderz('.kw-ocena', 3, 700, 150); wstrzas(840, 9); this.K.animate([{ translate: '0 0' }, { translate: '4px 6px' }, { translate: '-3px -2px' }, { translate: '0 0' }], { delay: 840, duration: 130 }); a('.kw-kreska', [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: 980, duration: 110, easing: 'ease-in' }); a('.kw-kreska2', [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: 1080, duration: 80, easing: 'ease-in' }); dz('kstempel', 1.5, 840); }
    else { wstrzas(250, 4); a('.kw-zostalo', [{ opacity: 0 }, { opacity: 1 }], { delay: 420, duration: 160 }); }
  }
}
