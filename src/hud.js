import * as THREE from 'three';
import { DASH_ICON, PARRY_ICON, CHARGE } from './spells.js?v=cb0275b6';
import { PARRY_CD } from './player.js?v=cb0275b6';
import { znak } from './znak.js?v=cb0275b6';
import { TECH } from './wrecz.js?v=cb0275b6';

const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

/**
 * Wygląd każdego bossa w interfejsie: kolor paska i znak w medalionie (rysunek 40×40, sama linia).
 * Rama HUD i menu jest wspólna, zmienia się tylko to.
 */
export const BOSS_LOOK = {
  malgor: { color: '#b462ff', icon: '<path d="M11.5 15.5C7.5 11 7 6.5 8.5 3c1 4.5 4 7.5 7.5 8.6M28.5 15.5c4-4.5 4.5-9 3-12.5-1 4.5-4 7.5-7.5 8.6"/><path d="M20 11c7 0 11.5 5 11.5 11.5S26.5 36 20 36 8.5 29 8.5 22.5 13 11 20 11z"/><path d="M12.5 24l2.5 3.6 2.5-3.6 2.5 3.6 2.5-3.6 2.5 3.6 2.5-3.6"/><path d="M15 18.5h2.5M22.5 18.5H25"/>' },
  dyrygent: { color: '#ec3a52', icon: '<path d="M15.5 4.5h9L31 34.5H9z"/><path d="M7 34.5h26"/><path d="M20 30.5l6-19"/><circle cx="24.4" cy="16.6" r="2.3"/><path d="M13.2 22h3M12 27h3"/>' },
  krol: { color: '#38ccb6', icon: '<path d="M8.5 29.5 6 12l8 7.5L20 7l6 12.5 8-7.5-2.5 17.5z"/><path d="M8 34.5h24"/><circle cx="20" cy="24" r="2"/><path d="M13 24h1.5M25.5 24H27"/>' },
};
/** Czteroramienna gwiazdka (fazy bossa i gwiazdy super ataku). */
const STAR = 'M0-9 2.2-2.2 9 0 2.2 2.2 0 9-2.2 2.2-9 0-2.2-2.2z';
const RING = 2 * Math.PI * 51; // obwód pierścienia życia (r = 51 w #life)

export class Hud {
  constructor(G) {
    this.G = G;
    this.nums = [];
    this.lag = { boss: 1, player: 1 };
    this.attackT = 0; this.red = 0;
    $('znak-slot').innerHTML = znak();
    this.flames = [...$('znak').querySelectorAll('[data-out]')].map((el) => ({ el, at: +el.dataset.out }));
    for (const id of ['player-hp', 'player-lag']) $(id).style.strokeDasharray = `${RING} ${RING}`;
    // siedem gwiazd super ataku na łuku nad medalionem
    this.stars = Array.from({ length: 7 }, (_, i) => {
      const el = document.createElement('i'); el.style.setProperty('--a', `${(i - 3) * 19}deg`);
      el.innerHTML = `<svg viewBox="-10 -10 20 20"><path class="off" d="${STAR}"/><path class="on" d="${STAR}"/></svg>`;
      $('stars').append(el); return el.querySelector('.on');
    });
    this.shownUlt = -1;
  }

  /** Rysuje medaliony: trzy wybrane zaklęcia po lewej, zryw i odbicie po prawej. */
  equip(hand) {
    $('skills-left').textContent = ''; $('skills-right').textContent = '';
    this.skills = [...hand, { id: 'dash', name: 'Szczelina', key: 'Shift', cd: 1.1, color: '#b48cff', icon: DASH_ICON },
      { id: 'parry', name: 'Odbicie', key: 'PPM', cd: PARRY_CD, color: '#ffe08a', icon: PARRY_ICON }].map((s, i) => {
      const el = document.createElement('div');
      el.className = 'skill'; el.title = s.name; el.style.setProperty('--c', s.color);
      el.innerHTML = `<svg viewBox="0 0 40 40">${s.icon}</svg><div class="cd"></div><div class="time"></div><kbd>${s.key}</kbd>`;
      $(i < 3 ? 'skills-left' : 'skills-right').append(el);
      return { s, el, cd: el.querySelector('.cd'), time: el.querySelector('.time'), svg: el.querySelector('svg'), shown: s };
    });
  }

  /** Nazwa, kolor i znak bossa oraz gwiazdki w miejscach, w których zaczyna się nowa faza. */
  markPhases() {
    const { boss, bossId } = this.G, look = BOSS_LOOK[bossId] || BOSS_LOOK.malgor;
    document.documentElement.style.setProperty('--bc', look.color); // kolor bossa widać też w menu
    $('boss-emblem').firstElementChild.innerHTML = look.icon;
    $('boss-name').textContent = boss.title.replace(', ', ' · ');
    const bar = $('boss-plate').querySelector('.bar.boss');
    for (const u of bar.querySelectorAll('u')) u.remove();
    this.marks = boss.limits.slice(1).map((p) => {
      const el = document.createElement('u'); el.style.left = `${p * 100}%`; el.dataset.at = p;
      el.innerHTML = `<svg viewBox="-10 -10 20 20"><path d="${STAR}"/></svg>`;
      bar.append(el); return el;
    });
  }
  perfect(streak) {
    const el = $("perfect");
    el.textContent = streak > 1 ? `Idealnie x${streak}` : "Idealnie";
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: 1, transform: "translateX(-50%) scale(1.3)" }, { opacity: 1, transform: "translateX(-50%) scale(1)", offset: .25 }, { opacity: 0, transform: "translateX(-50%) scale(1)" }], 750);
  }
  show(on) { $('hud').hidden = !on; }
  /**
   * Napis pod paskiem bossa. „Nazwa: opis” dzieli się na tytuł i mniejszy opis.
   * Duży napis z krótkim opisem („Faza II: Uczta”) pokazuje nazwę jako podpis, a opis wielkimi literami.
   */
  attack(text, dur = 2, big = false) {
    const el = $('attack-name');
    if (text) {
      const i = text.indexOf(': '), head = i > 0 ? text.slice(0, i) : text, rest = i > 0 ? text.slice(i + 2) : '';
      el.classList.toggle('big', big); el.classList.toggle('label', big && !!rest && rest.length <= 24);
      el.firstElementChild.textContent = head; el.lastElementChild.textContent = rest.charAt(0).toUpperCase() + rest.slice(1);
    }
    el.classList.toggle('on', !!text);
    this.attackT = dur;
  }
  /** Czego Malgor nauczył się o graczu (pusty tekst chowa napis). */
  lesson(text) { $('lesson').textContent = text; }
  hurt() { this.red = 1; }

  number(pos, text, color, big = false) {
    if (this.nums.length > 40) this.nums.shift().el.remove();
    const el = document.createElement('div');
    el.className = big ? 'num big' : 'num'; el.textContent = text; el.style.color = color;
    $('numbers').append(el);
    this.nums.push({ el, t: 0, p: new THREE.Vector3(pos.x + (Math.random() - .5) * 2, pos.y + 1, pos.z + (Math.random() - .5) * 2) });
  }

  menu(title, text, button) {
    $('overlay').hidden = !title;
    if (!title) return;
    $('menu-title').textContent = title; $('menu-text').textContent = text;
    $('menu-btn').textContent = button; $('menu-btn').hidden = false;
  }

  /** Pasek bossa: zwykły pasek; życie maga: pierścień wokół znaku maga. Jasny ślad pokazuje, ile właśnie ubyło. */
  bar(who, hp, max, dt) {
    const k = Math.max(0, hp / max);
    this.lag[who] = k > this.lag[who] ? k : this.lag[who] + (k - this.lag[who]) * (1 - Math.exp(-3 * dt));
    if (who === 'boss') {
      $('boss-hp').style.transform = `scaleX(${k})`;
      $('boss-lag').style.transform = `scaleX(${this.lag[who]})`;
    } else {
      $('player-hp').style.strokeDashoffset = RING * (1 - k);
      $('player-lag').style.strokeDashoffset = RING * (1 - this.lag[who]);
    }
  }

  update(dt) {
    const { player, boss, spells, camera, aim } = this.G;
    const { ult } = this.G, full = ult.charge >= 100;
    // gwiazdy super ataku: zapalają się po kolei, ostatnia rośnie razem z paskiem
    const lit = Math.min(7, ult.charge / 100 * 7);
    if (Math.abs(lit - this.shownUlt) > .01) {
      this.shownUlt = lit;
      this.stars.forEach((s, i) => { const k = Math.min(1, Math.max(0, lit - i)); s.style.opacity = k < 1 ? k * .55 : 1; });
    }
    $('medal').classList.toggle('full', full);
    for (const { el, at } of this.flames) el.style.opacity = 1 - Math.min(.86, Math.max(0, (player.broken - at) * 14));
    this.bar('boss', boss.hp, boss.maxHp, dt);
    this.bar('player', player.hp, player.maxHp, dt);
    if (spells.owed > 0) $('player-lag').style.strokeDashoffset = RING * (1 - Math.min(1, (player.hp + spells.owed) / player.maxHp)); // życie, które można jeszcze odzyskać
    $('player-hp-text').textContent = Math.ceil(Math.max(0, player.hp));
    $('medal').classList.toggle('low', player.hp < player.maxHp * .3);
    for (const el of this.marks || []) el.classList.toggle('past', boss.hp < boss.maxHp * el.dataset.at);
    if (this.attackT > 0 && (this.attackT -= dt) <= 0) $('attack-name').classList.remove('on');
    $('crosshair').classList.toggle('enemy', aim.onBoss || !!aim.onFake); $('crosshair').classList.toggle('blood', spells.pactT > 0);
    $('poise').style.transform = `scaleX(${Math.min(1, boss.poise / boss.maxPoise)})`;
    $('poise').parentElement.classList.toggle('stun', boss.stunned);
    $('poise').parentElement.classList.toggle('tough', boss.toughT > 0 && !boss.stunned);
    // pierścień kurczy się do celownika; złoty oznacza: puść teraz
    const c = spells.charge, ring = $('charge'), gold = c >= CHARGE.from && c <= CHARGE.to;
    ring.hidden = !spells.charging || c < .08;
    ring.classList.toggle('gold', gold);
    ring.classList.toggle('late', c > CHARGE.to);
    ring.style.transform = `scale(${c < CHARGE.from ? 3.4 - 2.2 * c / CHARGE.from : 1.2})`;
    $('streak').textContent = '◆'.repeat(spells.streak);
    this.red = Math.max(0, this.red - dt * 2.2);
    const low = player.hp < 30 && player.hp > 0 ? .3 + Math.sin(this.G.time * 5) * .12 : 0;
    $('vignette').style.opacity = Math.max(this.red * .8, low);

    const M = this.G.melee, inGold = !!M?.on();
    { const R = inGold ? M.styleView() : null, el = $('rytm'); el.hidden = !R; // Rytm walki
      if (R) { if (el.dataset.t !== String(R.tier)) { el.dataset.t = R.tier; $('rytm-name').textContent = R.name; $('rytm-name').animate([{ transform: 'scale(1.6)', opacity: .2 }, { transform: 'scale(1)', opacity: 1 }], 280); } $('rytm-bar').style.transform = `scaleX(${R.k})`; } }
    this.skills.forEach((k, i) => { // w złotej sali Q/E/R pokazują techniki ostrza zamiast zaklęć
      const t = inGold && i < 3 ? TECH[i] : null, show = t || k.s;
      if (k.shown !== show) { k.shown = show; k.svg.innerHTML = show.icon; k.el.title = show.name; k.el.style.setProperty('--c', show.color); }
    });
    for (const [i, { s, el, cd, time }] of this.skills.entries()) {
      if (inGold && i < 3) {
        const left = M.tcd[i], T = TECH[i]; el.classList.remove('stolen', 'active', 'hot'); el.classList.toggle('ready', left === 0);
        cd.style.setProperty('--p', `${left / T.cd * 100}%`); time.textContent = left > 0 ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : ''; continue;
      }
      const move = s.id === 'dash' || s.id === 'parry', stolen = boss.stolen === s.id;
      const left = s.id === 'dash' ? player.dashCd : s.id === 'parry' ? player.parryCd : spells.cds[s.id];
      const mark = stolen ? null : spells.mark(s.id);
      el.classList.toggle('stolen', stolen); el.classList.toggle('active', !!mark); el.classList.toggle('hot', !!mark?.hot);
      cd.style.setProperty('--p', `${mark ? (mark.czas === undefined ? 0 : (1 - mark.czas) * 100) : left / s.cd * 100}%`);
      time.textContent = stolen || mark?.wynik === 'pudlo' ? '✕' : mark ? mark.wynik || mark.okno ? '!' : mark.text : left > 0 && !move ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : '';
      el.classList.toggle('ready', left === 0 && !stolen);
    }
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.t += dt;
      if (n.t > .9) { n.el.remove(); this.nums.splice(i, 1); continue; }
      v.copy(n.p); v.y += n.t * 2.5; v.project(camera);
      n.el.hidden = v.z > 1;
      n.el.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, -50%) scale(${1 + Math.max(0, .15 - n.t) * 4})`;
      n.el.style.opacity = Math.min(1, (0.9 - n.t) * 3);
    }
  }

  clear() {
    for (const n of this.nums) n.el.remove();
    this.nums.length = 0; this.red = 0; this.lag.boss = this.lag.player = 1;
    $('vignette').style.opacity = 0;
  }
}
