/**
 * Wynik po walce: liczy, co działo się w walce, wystawia ocenę i pamięta rekordy na każdego bossa.
 * Liczniki zbierają: player.hurt/burn (otrzymane), G.parried (odbicia), spells (naładowane i idealne strzały),
 * a tick() co klatkę walki łapie początki ogłuszeń, super ataków i najdłuższą serię w rytm.
 */
const $ = (id) => document.getElementById(id);

/** Czas, w którym dobra walka mieści się z zapasem (sekundy). Ustawione z walk bota, zob. testy/bot.js. */
export const PAR = { malgor: 140, dyrygent: 210, krol: 195 }; /* Król: szacunek (10 500 życia i przerwy, gdy jest po drugiej stronie tafli), bot nie umie skakać w taflę */
/** Ile punktów daje każda część oceny. */
const MAX = { tempo: 35, rany: 35, technika: 30 };
const GRADES = [['S', 88], ['A', 74], ['B', 58], ['C', 40], ['D', 0]];
const COLOR = { S: '#ffd24a', A: '#ffb08a', B: '#9fe9ff', C: '#c3cbda', D: '#8b93a5' };
const clamp = (x) => Math.min(1, Math.max(0, x));
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class Score {
  constructor(G) { this.G = G; this.reset(); }

  reset() {
    this.n = { taken: 0, hits: 0, parry: 0, perfect: 0, charged: 0, stuns: 0, supers: 0, rytm: 0 };
    this.was = { stun: false, ult: false };
  }

  /** Trening nie liczy się do wyniku. */
  get on() { return !this.G.trening?.on; }
  hit(dmg) { if (this.on && dmg > 0) { this.n.taken += dmg; this.n.hits++; } }
  burn(dmg) { if (this.on && dmg > 0) this.n.taken += dmg; }
  add(k) { if (this.on) this.n[k]++; }

  /** Co klatkę walki: początki ogłuszeń i super ataków, seria odbić w rytm u Dyrygenta. */
  tick() {
    const { boss, ult } = this.G, n = this.n;
    if (boss.stunned && !this.was.stun) n.stuns++;
    if (ult.active && !this.was.ult) n.supers++;
    this.was.stun = !!boss.stunned; this.was.ult = !!ult.active;
    if (boss.acts) n.rytm = Math.max(n.rytm, boss.streak || 0);
  }

  /** Punkty za każdą część oceny i ocena końcowa. */
  grade(boss, t) {
    const n = this.n, par = PAR[boss] ?? 150;
    const part = {
      tempo: MAX.tempo * clamp((1.8 - t / par) / 1), // do 0,8 normy pełne punkty, od 1,8 normy zero
      rany: MAX.rany * clamp(1 - n.taken / 200), // dwa pełne paski życia to zero
      technika: MAX.technika / 2 * (n.charged ? n.perfect / n.charged : 0) + MAX.technika / 2 * clamp(n.parry / 8),
    };
    const pts = Math.round(part.tempo + part.rany + part.technika);
    return { part, pts, letter: GRADES.find(([, p]) => pts >= p)[0] };
  }

  /** Zapisuje wynik, jeśli jest lepszy. Zwraca, co jest nowym rekordem. */
  save(boss, t, g) {
    let best = null; try { best = JSON.parse(localStorage.getItem(`wynik-${boss}`)); } catch { /* bez zapisu też działa */ }
    const wins = Number.isFinite(best?.wins) ? best.wins : 0;
    if (!Number.isFinite(best?.t) || !Number.isFinite(best.pts) || !GRADES.some(([l]) => l === best.letter)) best = null; // uszkodzony rekord liczy się jak brak rekordu
    const news = { time: !best || t < best.t, pts: !best || g.pts > best.pts, first: !best };
    const next = { t: news.time ? t : best.t, pts: news.pts ? g.pts : best.pts, letter: news.pts ? g.letter : best.letter, wins: wins + 1 };
    try { localStorage.setItem(`wynik-${boss}`, JSON.stringify(next)); } catch { /* jw. */ }
    return { news, best: next, before: best };
  }

  /** Panel na ekranie końcowym. won: po zwycięstwie z oceną, po porażce same liczby. */
  show(won, boss, t) {
    if (!this.on) return null;
    const box = $('wynik'), n = this.n, list = box.querySelector('dl');
    list.textContent = '';
    let rec = null, g = null;
    if (won) { g = this.grade(boss, t); rec = this.save(boss, t, g); }
    const row = (label, value, mark) => {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label; dd.textContent = value;
      if (mark) { const m = document.createElement('em'); m.textContent = mark; dd.append(m); }
      d.append(dt, dd); list.append(d);
    };
    row('Czas walki', clock(t), rec && !rec.news.first && rec.news.time ? 'rekord' : '');
    row('Obrażenia', n.hits ? `${Math.round(n.taken)} (${n.hits} ${n.hits === 1 ? 'cios' : n.hits % 10 >= 2 && n.hits % 10 <= 4 && (n.hits % 100 < 10 || n.hits % 100 >= 20) ? 'ciosy' : 'ciosów'})` : Math.round(n.taken) ? `${Math.round(n.taken)}` : 'bez draśnięcia');
    row('Odbicia', `${n.parry}`);
    row('Idealne strzały', n.charged ? `${n.perfect} z ${n.charged} (${Math.round(n.perfect / n.charged * 100)}%)` : 'brak');
    row('Ogłuszenia', `${n.stuns}`);
    row('Super atak', n.supers ? `${n.supers}×` : 'nie użyty');
    if (boss === 'dyrygent' && n.rytm > 1) row('Najdłuższa seria w rytm', `×${n.rytm}`);

    const grade = box.querySelector('.ocena');
    grade.hidden = !won;
    if (won) {
      grade.querySelector('b').textContent = g.letter; grade.style.setProperty('--c', COLOR[g.letter]);
      grade.querySelector('small').textContent = `${g.pts} / 100`;
      grade.querySelector('span').textContent = rec.news.first ? 'pierwsze zwycięstwo' : rec.news.pts ? 'nowy rekord' : `rekord: ${rec.best.letter}, ${rec.best.pts} pkt`;
      grade.classList.toggle('rekord', rec.news.pts && !rec.news.first);
    }
    box.hidden = false; $('controls').hidden = true; // sterowanie gracz już zna, a wynik ma się zmieścić
    // liczby wchodzą po kolei, ocena na końcu jak pieczęć
    [...list.children].forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 120 + i * 90, fill: 'backwards', easing: 'ease-out' }));
    if (won) grade.querySelector('b').animate([{ opacity: 0, transform: 'scale(2.6)' }, { opacity: 1, transform: 'scale(.92)', offset: .7 }, { transform: 'scale(1)' }], { duration: 420, delay: 200 + list.children.length * 90, fill: 'backwards', easing: 'cubic-bezier(.3,0,.4,1)' });
    return g;
  }

  hide() { $('wynik').hidden = true; $('controls').hidden = false; }
}
