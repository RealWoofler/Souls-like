import { PARRY_CD } from './player.js?v=cb0275b6';
import { TECH } from './wrecz.js?v=cb0275b6';
import { play } from './audio.js?v=cb0275b6';
import { drobny, odbij } from './litery.js?v=cb0275b6';

/**
 * Ekran walki na podartym papierze. Dane czyta z gry, niczego w niej nie zmienia; stary ekran (hud.js) liczy dalej pod spodem,
 * więc liczby, napisy ataków i celownik są wspólne, a kartka.css daje im tylko inny wygląd.
 * Życie bossa to pas farby zdzierany od prawej, pięć zębów pod nim to postawa (ogłuszony: wszystkie wypadły i pasek zwisa),
 * na kartce maga siedem kawałków życia, siedem krzyżyków supera, trzy zaklęcia (fioletowa litera i kremowy znak obok niej), a za kreską zryw i odbicie. Co klatkę zmieniają się same przesunięcia, i to tylko gdy jest co zmienić.
 */
const OBR = 'obrazy/menu/', url = (n) => `--m:url(${new URL(`${OBR}${n}.webp`, document.baseURI)})`, f = (n, cls = '') => `<b class="kt-farba ${cls}" style="${url(n)}"></b>`;
const RYSUNEK = ['widma', 'wir', 'przebicie'], ZEBY = 5, BLOKI = 7;
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };

export class KartkaWalka {
  constructor(G) {
    this.G = G; this.was = {}; this.lag = { boss: 1, mag: 1 }; this.strat = 0; this.wolne = [];
    const box = this.box = el(`<div id="kt-hud" aria-hidden="true">
      <div class="kh-boss"><div class="kh-pas"><img alt="" src="${OBR}papier_boss.webp"><div class="kh-tor">${f('farba', 'kh-slad')}${f('farba', 'kh-hp')}</div><div class="kh-progi"></div><div class="kh-zeby">${`<i>${f('zab_maly')}</i>`.repeat(ZEBY)}</div></div>
        <img class="kh-glowa" alt=""><span class="kh-imie"></span><p class="kh-lekcja"></p></div>
      <div class="kh-super"><i></i><img alt="" src="${OBR}wstazka.webp"><b class="kh-iks"></b><span>Kara główna</span></div>
      <div class="kh-mag"><img alt="" src="${OBR}papier_mag.webp"><div class="kh-zycie">${f('farba', 'kh-slad')}${f('farba', 'kh-hp')}<u></u></div><b class="kh-ile"></b><div class="kh-krzyze">${`<i><s></s>${f('krzyz')}</i>`.repeat(BLOKI)}</div><div class="kh-czary"></div></div>
    </div>`);
    document.getElementById('hud').prepend(box); const q = (s) => box.querySelector(s);
    this.pas = q('.kh-pas'); this.hp = q('.kh-tor .kh-hp'); this.slad = q('.kh-tor .kh-slad'); this.zeby = [...box.querySelectorAll('.kh-zeby i')]; this.progi = q('.kh-progi'); this.glowa = q('.kh-glowa'); this.imie = q('.kh-imie'); this.lekcja = q('.kh-lekcja');
    this.mag = q('.kh-mag'); this.mhp = q('.kh-zycie .kh-hp'); this.mslad = q('.kh-zycie .kh-slad'); this.ile = q('.kh-ile'); this.krzyze = [...box.querySelectorAll('.kh-krzyze .kt-farba')]; this.super = q('.kh-super'); this.czary = q('.kh-czary');
    odbij(q('.kh-iks'), 'X'); drobny(q('.kh-super span'));
    const { hud } = G, po = (n, co) => { const stare = hud[n]; hud[n] = (...a) => { stare.apply(hud, a); co(...a); }; };
    po('update', (dt) => { if (document.body.classList.contains('kt')) this.update(dt); }); po('markPhases', () => this.boss()); po('equip', () => this.zestaw()); po('clear', () => this.czysc());
    po('lesson', (t) => { this.lekcja.textContent = t; }); po('attack', (t, dur, big) => this.napis(t, big));
    this.zestaw();
  }

  /** Pisze styl tylko wtedy, gdy wartość naprawdę się zmieniła. */
  daj(k, v, co) { if (this.was[k] === v) return; const byla = this.was[k]; this.was[k] = v; co(v, byla); }

  boss() {
    const { boss, bossId } = this.G; this.glowa.src = `${OBR}glowa_${bossId}.webp`; this.imie.textContent = boss.title; drobny(this.imie);
    this.progi.innerHTML = boss.limits.slice(1).map((p, i) => `<i style="left:${p * 100}%" data-at="${p}"><small>${['II', 'III', 'IV'][i]}</small></i>`).join(''); this.czysc();
  }
  /**
   * Trwające zaklęcie opisuje spells.mark(id): text to liczba na znaku, hot: warto działać teraz. Dodatkowo czas od 1 do 0 (farba spływa ze znaku),
   * okno: krótka chwila na reakcję, a wynik 'trafil' albo 'pudlo' pokazuje, jak się skończyła.
   */
  zestaw() {
    const { hand } = this.G.spells; this.czary.innerHTML = [...hand.map((s, i) => `<div class="kh-czar" style="--i:${i}">${f(`klawisz_${s.key.toLowerCase()}`, 'kh-lit')}`), ...['dash', 'parry'].map((id, i) => `<div class="kh-czar kh-maly" style="--i:${i}">`)]
      .map((h) => `${h}<div class="kh-pole"><b class="kt-farba kh-znak"><u></u></b>${f('krzyz', 'kh-skradzione')}<em></em></div></div>`).join('');
    this.pola = [...this.czary.children].map((d) => ({ d, pole: d.querySelector('.kh-pole'), wypel: d.querySelector('u'), znak: d.querySelector('.kh-znak'), czas: d.querySelector('em') }));
    for (const k in this.was) if (k.startsWith('c')) delete this.was[k];
  }
  czysc() { this.was = {}; this.lag.boss = this.lag.mag = 1; this.strat = 0; this.pas.classList.remove('pekl'); this.super.classList.remove('jest'); }

  /** Nazwa fazy („Faza II: Uczta”) uderza literami z klocków, zwykłe ostrzeżenie zostaje małym tekstem na pasku papieru. */
  napis(t, big) {
    const a = document.getElementById('attack-name'), b = a.firstElementChild, s = a.lastElementChild; if (!t) return;
    if (a.classList.contains('label')) { odbij(s); drobny(b); } else for (const e of [b, s]) e.removeAttribute('data-lit');
    if (big && document.body.classList.contains('kt')) a.animate([{ transform: 'scale(1.5) rotate(-2deg)', opacity: 0 }, { transform: 'scale(.97)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.6,0,1,.7)' });
  }

  /** Oderwany kawałek farby spada z końca paska. Kilka strzępów krąży w kółko, nowych się nie tworzy. */
  strzep(k, sila) {
    let s = this.wolne.shift(); if (!s) { if (this.box.querySelectorAll('.kh-strzep').length > 5) return; s = el(f('strzep', 'kh-strzep')); this.pas.append(s); }
    const w = this.pas.clientWidth, h = this.pas.clientHeight, x = w * (.138 + .838 * k), r = Math.random(), z = Math.min(1.25, .5 + sila * 7);
    s.animate([{ transform: `translate(${x}px,${h * .2}px) rotate(0deg) scale(${z})`, opacity: 1 }, { transform: `translate(${x + h * (.5 + r)}px,${-h * .15}px) rotate(${50 + r * 60}deg) scale(${z})`, opacity: 1, offset: .25, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${x + h * (1.2 + r * 1.6)}px,${h * 3.4}px) rotate(${170 + r * 180}deg) scale(${z * .8})`, opacity: 0 }], { duration: 560 + r * 160 }).onfinish = () => this.wolne.push(s);
    play('kstrzep');
  }

  update(dt) {
    const { player, boss, spells, ult, melee } = this.G, pc = (k) => `translateX(${((k - 1) * 100).toFixed(2)}%)`, gasnie = (n, k) => { this.lag[n] = k > this.lag[n] ? k : this.lag[n] + (k - this.lag[n]) * (1 - Math.exp(-3 * dt)); return this.lag[n]; };
    // boss
    const k = Math.min(1, Math.max(0, boss.hp / boss.maxHp)), byl = this.was.hp ?? k;
    if (byl > k) this.strat += byl - k; if ((this.stoi = Math.max(0, (this.stoi ?? 0) - dt)) <= 0 && this.strat > .006) { this.strzep(k, this.strat); if (this.strat > .03) this.pas.animate([{ translate: '0 0' }, { translate: '3px 2px' }, { translate: '-2px 0' }, { translate: '0 0' }], 130); this.strat = 0; this.stoi = .12; }
    this.daj('hp', k, (v) => { this.hp.style.transform = pc(v); for (const p of this.progi.children) p.classList.toggle('za', k < +p.dataset.at); }); this.daj('hps', +gasnie('boss', k).toFixed(4), (v) => { this.slad.style.transform = pc(v); });
    const post = boss.stunned ? ZEBY : Math.min(ZEBY - .01, Math.max(0, boss.poise / boss.maxPoise * ZEBY)), wypadlo = Math.floor(post);
    this.zeby.forEach((z, i) => { // zęby wypadają od prawej, a następny w kolejce wysuwa się razem z rosnącą postawą
      const n = ZEBY - 1 - i, nie = n < wypadlo; this.daj(`z${i}`, nie, (v, b) => { z.classList.toggle('nie', v); if (b === undefined) return; z.firstElementChild.animate(v ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(260%) rotate(80deg)', opacity: 0 }] : [{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'translateY(-12%)', opacity: 1, offset: .7 }, { transform: 'none' }], v ? 300 : 120); });
      this.daj(`w${i}`, n === wypadlo ? Math.round((post - wypadlo) * 12) : 0, (v) => { z.style.transform = v ? `translateY(${v * 3}%) rotate(${v * .8}deg)` : ''; });
    });
    this.daj('pekl', !!boss.stunned, (v) => this.pas.classList.toggle('pekl', v)); this.daj('twardy', boss.toughT > 0 && !boss.stunned, (v) => this.pas.classList.toggle('twardy', v));
    // mag
    const m = Math.min(1, Math.max(0, player.hp / player.maxHp)); this.daj('mhp', +m.toFixed(4), (v, b) => { this.mhp.style.transform = pc(v); if (b - v > .02) this.mag.animate([{ transform: 'none' }, { transform: 'translate(-4px,3px) rotate(-1.2deg)' }, { transform: 'translate(2px,0) rotate(.5deg)' }, { transform: 'none' }], 190); });
    gasnie('mag', m); this.daj('mhps', +(spells.owed > 0 ? Math.min(1, (player.hp + spells.owed) / player.maxHp) : this.lag.mag).toFixed(4), (v) => { this.mslad.style.transform = pc(v); }); // życie, które Krwawy pakt pozwala jeszcze odzyskać, świeci fioletem
    this.daj('ile', Math.ceil(Math.max(0, player.hp)), (v) => { this.ile.textContent = v; }); this.daj('malo', player.hp < player.maxHp * .3, (v) => this.mag.classList.toggle('malo', v));
    const lit = Math.min(BLOKI, ult.charge / 100 * BLOKI), pelny = ult.charge >= 100;
    this.krzyze.forEach((x, i) => this.daj(`x${i}`, Math.round(Math.min(1, Math.max(0, lit - i)) * 10), (v, b) => { x.style.opacity = v < 10 ? v * .05 : 1; if (v === 10 && b !== undefined) x.animate([{ transform: 'scale(2.4) rotate(20deg)' }, { transform: 'scale(.9)', offset: .75 }, { transform: 'none' }], 130); }));
    this.daj('pelny', pelny, (v) => { this.super.classList.toggle('jest', v); this.mag.classList.toggle('pelny', v); if (v) this.super.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(-14%) rotate(-2deg)', offset: .7 }, { transform: 'none' }], 240); });
    // zaklęcia, w złotej sali techniki ostrza, a obok zryw i odbicie
    const zloto = !!melee?.on(), hand = spells.hand;
    this.pola.forEach((p, i) => {
      const t = zloto && i < 3 ? TECH[i] : null, s = hand[i], cd = i === 3 ? 1.1 : i === 4 ? PARRY_CD : t ? t.cd : s.cd, left = i === 3 ? player.dashCd : i === 4 ? player.parryCd : t ? melee.tcd[i] : spells.cds[s.id];
      const zabrane = i < 3 && !t && boss.stolen === s.id, trwa = i < 3 && !t && !zabrane ? spells.mark(s.id) : null, stan = zabrane ? 'zabrane' : trwa ? trwa.wynik ?? (trwa.okno ? 'okno' : trwa.czas !== undefined ? 'liczy' : trwa.hot ? 'goracy' : 'trwa') : left > 0 ? 'wraca' : 'gotowy';
      this.daj(`cz${i}`, t ? RYSUNEK[i] : i === 3 ? 'dash' : i === 4 ? 'parry' : s.id, (v) => { p.znak.style.cssText = url(`znak_${v}`); });
      this.daj(`cs${i}`, stan, (v, b) => { p.d.dataset.stan = v; if (v === 'gotowy' && b && i < 3) { p.pole.animate([{ transform: 'scale(1.55) rotate(-7deg)' }, { transform: 'scale(.93)', offset: .7 }, { transform: 'none' }], { duration: 150, easing: 'cubic-bezier(.6,0,1,.7)' }); play('kznak'); } if (v === 'trafil') p.pole.animate([{ transform: 'scale(1.7) rotate(-8deg)' }, { transform: 'scale(.94)', offset: .6 }, { transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.6,0,1,.7)' }); if (v === 'pudlo') p.pole.animate([{ transform: 'scale(1.14)' }, { transform: 'translateY(9%) rotate(9deg)', offset: .4 }, { transform: 'rotate(-4deg)', offset: .7 }, { transform: 'none' }], 260); });
      this.daj(`cg${i}`, stan === 'liczy' && !!trwa.hot, (v) => p.d.classList.toggle('goracy', v));
      this.daj(`cw${i}`, stan === 'wraca' ? +(1 - Math.min(1, left / cd)).toFixed(3) : trwa?.czas !== undefined ? +Math.min(1, Math.max(0, trwa.czas)).toFixed(3) : 0, (v) => { p.wypel.style.transform = `scaleY(${v})`; });
      this.daj(`ct${i}`, trwa ? trwa.text : i < 3 && stan === 'wraca' ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : '', (v) => { p.czas.textContent = v; p.czas.classList.toggle('dlugi', String(v).length > 2); });
    });
  }
}
