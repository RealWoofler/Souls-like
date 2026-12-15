import * as THREE from 'three';
import { DASH_ICON, PARRY_ICON, CHARGE } from './spells.js?v=376cd87d';
import { PARRY_CD } from './player.js?v=376cd87d';
import { maskIcon } from './mask.js?v=376cd87d';

const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

export class Hud {
  constructor(G) {
    this.G = G;
    this.nums = [];
    this.lag = { boss: 1, player: 1 };
    this.attackT = 0; this.red = 0;
    $('mask-slot').innerHTML = maskIcon();
    this.cracks = [...$('mask').querySelectorAll('[data-at]')].map((el) => ({ el, at: +el.dataset.at }));
  }

  /** Rysuje ikony: trzy wybrane zaklęcia, zryw i odbicie. */
  equip(hand) {
    $('skills').textContent = '';
    this.skills = [...hand, { id: 'dash', name: 'Szczelina', key: 'Shift', cd: 1.1, color: '#8ff0e0', icon: DASH_ICON },
      { id: 'parry', name: 'Odbicie', key: 'PPM', cd: PARRY_CD, color: '#ffe08a', icon: PARRY_ICON }].map((s) => {
      const el = document.createElement('div');
      el.className = 'skill'; el.title = s.name; el.style.setProperty('--c', s.color);
      el.innerHTML = `<svg viewBox="0 0 40 40">${s.icon}</svg><div class="cd"></div><div class="time"></div><kbd>${s.key}</kbd>`;
      $('skills').append(el);
      return { s, el, cd: el.querySelector('.cd'), time: el.querySelector('.time') };
    });
  }

  /** Nazwa bossa i kreski w miejscach, w których zaczyna się nowa faza. */
  markPhases() {
    $('boss-name').textContent = this.G.boss.title; for (const u of $('boss-hp').parentElement.querySelectorAll('u')) u.remove();
    for (const p of this.G.boss.limits.slice(1)) {
      const el = document.createElement("u"); el.style.left = `${p * 100}%`;
      $("boss-hp").parentElement.append(el);
    }
  }
  perfect(streak) {
    const el = $("perfect");
    el.textContent = streak > 1 ? `Idealnie x${streak}` : "Idealnie";
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: 1, transform: "translateX(-50%) scale(1.3)" }, { opacity: 1, transform: "translateX(-50%) scale(1)", offset: .25 }, { opacity: 0, transform: "translateX(-50%) scale(1)" }], 750);
  }
  show(on) { $('hud').hidden = !on; }
  attack(text, dur = 2, big = false) {
    $('attack-name').classList.toggle('big', big);
    if (text) $('attack-name').textContent = text;
    $('attack-name').classList.toggle('on', !!text);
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

  bar(who, hp, max, dt) {
    const k = hp / max;
    this.lag[who] = k > this.lag[who] ? k : this.lag[who] + (k - this.lag[who]) * (1 - Math.exp(-3 * dt));
    $(`${who}-hp`).style.transform = `scaleX(${k})`;
    $(`${who}-lag`).style.transform = `scaleX(${this.lag[who]})`;
  }

  update(dt) {
    const { player, boss, spells, camera, aim } = this.G;
    const { ult } = this.G, full = ult.charge >= 100;
    $('ult').style.transform = `scaleX(${ult.charge / 100})`;
    $('ult').parentElement.classList.toggle('full', full);
    $('ult-text').textContent = full ? 'X: Siedem Kaźni' : '';
    for (const { el, at } of this.cracks) el.style.opacity = Math.min(1, Math.max(0, (player.broken - at) * 14));
    this.bar('boss', boss.hp, boss.maxHp, dt);
    this.bar('player', player.hp, player.maxHp, dt);
    if (spells.owed > 0) $('player-lag').style.transform = `scaleX(${Math.min(1, (player.hp + spells.owed) / player.maxHp)})`; // życie, które można jeszcze odzyskać
    $('player-hp-text').textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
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

    for (const { s, el, cd, time } of this.skills) {
      const move = s.id === 'dash' || s.id === 'parry', stolen = boss.stolen === s.id;
      const left = s.id === 'dash' ? player.dashCd : s.id === 'parry' ? player.parryCd : spells.cds[s.id];
      const mark = stolen ? null : spells.mark(s.id);
      el.classList.toggle('stolen', stolen); el.classList.toggle('active', !!mark); el.classList.toggle('hot', !!mark?.hot);
      cd.style.setProperty('--p', `${mark ? 0 : left / s.cd * 100}%`);
      time.textContent = stolen ? '✕' : mark ? mark.text : left > 0 && !move ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : '';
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
