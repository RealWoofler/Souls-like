import * as THREE from 'three';
import { play } from './audio.js?v=cb0275b6';
import { STUN } from './boss.js?v=cb0275b6';
import { Karby, mlot, oglos } from './czar_wyrok.js?v=cb0275b6';
import { BIEG, cisza, ryk, trafiony, wdech } from './czar_slowo.js?v=cb0275b6';

/**
 * Dwa zaklęcia dołączane do klasy Spells. Wygląd: czar_wyrok.js i czar_slowo.js, wersje Malgora: kradzione.js.
 *   Odroczony wyrok  przez TIME sekund trafienia zadają tylko część obrażeń, a reszta zbiera się w karbach na ciele bossa. Drugie wciśnięcie (albo koniec czasu)
 *                    otwiera je wszystkie naraz, tym mocniej, im więcej karbów. Czas stoi, gdy bossa nie da się trafić: po drugiej stronie tafli, w przemianie, w teleporcie.
 *   Ostatnie słowo   krótki, zupełny bezruch. Cios, który wtedy trafi, nie rani, tylko wraca do bossa jako niemy krzyk. Gdy nikt nie uderzy, mag stoi jeszcze chwilę bezbronny.
 */
export const WYROK = { time: 5, most: 10, now: .2, base: 1.5, per: .05, max: 450, min: 5, none: 5, hit: .30, open: .36, gap: .035 };
export const SLOWO = { time: .45, late: .35, dmg: 260, small: 170, safe: .6, roar: .10, run: 70, wait: 1.2, pact: 1.35 };
const { clamp } = THREE.MathUtils;

export const verdicts = {
  resetVerdicts() { for (const k of this.karby ?? []) k.koniec(); this.karby = []; this.wyr = null; this.endSlowo(); this.slad = null; },
  updateVerdicts(dt) {
    const { fx } = this.G; this.karby = this.karby.filter((k) => { if (k.dead) return false; if (!fx.effects.includes(k.e)) k.zyj(); return true; }); // trening czyści efekty w locie
    if (this.slad && (this.slad.t -= dt) <= 0) this.slad = null; this.updateWyrok(dt); this.updateSlowo(dt);
  },
  markVerdict(id) {
    const W = this.wyr, S = this.slowoT; if (id === 'wyrok' && W) return { text: W.n, hot: W.n >= WYROK.most || W.t >= WYROK.time - 1, ...(W.mlot == null ? { czas: clamp(1 - W.t / WYROK.time, 0, 1) } : {}) };
    if (id !== 'slowo') return null; if (S?.faza === 'cisza') return { text: '', hot: true, okno: true, czas: clamp(1 - S.t / SLOWO.time, 0, 1) }; if (this.slad) return { text: '', wynik: this.slad.co }; return null;
  },
  /** Super atak zaczyna się od czystego stanu: bezruch przepada, a karby czekają schowane (czar_wyrok.js). */
  hush() { this.endSlowo(); if (this.wyr) this.wyr.mlot = null; },

  // ---------- Odroczony wyrok
  wyrok() { const K = new Karby(this.G); this.karby.push(K); this.wyr = { t: 0, n: 0, sum: 0, mlot: null, K }; K.mapa(); oglos(this.G); play('wyrokmlot', 0, { vol: .3 }); },
  /** Czy boss jest teraz poza zasięgiem, więc czas wyroku stoi. */
  zawieszony() { const { boss, player, melee } = this.G; return !!(boss.away || boss.invuln || boss.milczy || player.dive || player.held || boss.last === 'transition' && boss.script || boss.twoWorlds && boss.phase < 3 && melee?.on()); },
  /** Boss.hurt pyta, ile z ciosu ma zaboleć od razu; reszta idzie do karbów. Ponad limit nic nie przepada, tylko boli od razu. */
  odrocz(dmg, { source, blade, sad } = {}) {
    const W = this.wyr; if (!W || W.mlot != null || sad || blade || source === 'ult' || dmg <= 0) return dmg;
    const keep = Math.min(dmg * (1 - WYROK.now), WYROK.max - W.sum); W.sum += keep * (this.G.boss.stunned ? STUN.dmg : 1);
    if (dmg >= WYROK.min && W.n < WYROK.most) { W.n++; W.K.dodaj(); play('wyroknac', W.n); } else W.K.dolicz(); // drobne iskry i odłamki dokładają się do ostatniego karbu
    return dmg - keep;
  },
  /** Drugie wciśnięcie klawisza. */
  secondVerdict(id) { const W = this.wyr; if (id !== 'wyrok' || !W) return false; if (W.n && W.mlot == null && W.t > .25 && !this.zawieszony()) this.osadz(); return true; },
  /** Malgor kradnie zaklęcie w trakcie: pusty wyrok znika, a karby zostają i otworzą się same, już bez odnowienia. */
  loseWyrok() { const W = this.wyr; if (W) if (W.n) W.skradziony = true; else this.endWyrok(); },
  osadz() { this.wyr.mlot = 0; this.G.player.cast(.5); this.G.player.show?.('mlot'); },
  endWyrok(cd) { const W = this.wyr; if (!W) return; W.K.zgas(); this.wyr = null; if (cd != null) this.cds.wyrok = cd; },
  updateWyrok(dt) {
    const W = this.wyr, { boss } = this.G; if (!W) return; if (boss.hp <= 0) return this.endWyrok(); const stoi = this.zawieszony();
    if (W.mlot == null) { if (stoi) return; if ((W.t += dt) < WYROK.time) return; if (W.n) this.osadz(); else { this.G.hud.number(boss.center, 'Brak karbów', '#9aa4b8', true); this.endWyrok(WYROK.none); } return; }
    const was = W.mlot; W.mlot += dt; if (was < WYROK.hit && W.mlot >= WYROK.hit) { mlot(this.G); play('wyrokmlot'); }
    if (W.mlot < WYROK.open) return; if (stoi) { W.mlot = null; W.t = Math.max(W.t, WYROK.time - .2); return; } // boss zniknął w ostatniej chwili: wyrok zapadnie, gdy wróci
    this.otworz();
  },
  otworz() {
    const W = this.wyr, { boss, hud, fx } = this.G, n = W.n, R = this.inBoss().length, kolce = R >= 3, dmg = Math.round(W.sum * (WYROK.base + WYROK.per * n) + (kolce ? 12 * R : 0));
    this.wyr = null; if (!W.skradziony) this.cds.wyrok = this.hand.find((s) => s.id === 'wyrok')?.cd ?? 16; W.K.otworz(WYROK.gap, kolce ? 1.45 : 1); play('wyrokfinal', n);
    if (kolce) hud.number(boss.center.clone().setY(boss.center.y + 3), 'Kolce wyroku!', '#efe0b4', true);
    this.G.hitstop(.05 + .006 * n); fx.shake(.4 + .05 * n); boss.hurt(dmg, boss.center.clone(), { big: true, poise: 10 + 2 * n, sad: true });
  },

  // ---------- Ostatnie słowo
  /** Mag stoi jak wmurowany: bez kroku, uniku, odbicia i strzału (player.js, spells.js). */
  get stoi() { const S = this.slowoT; return !!S && S.faza !== 'krzyk' && S.on; },
  slowo() { this.charging = false; this.charge = 0; this.slad = null; this.slowoT = { faza: 'cisza', t: 0, on: false }; play('slowocisza'); },
  endSlowo() { if (this.slowoT) { this.G.player.zar = this.G.player.ryk = null; this.slowoT = null; } },
  /** Pyta o to player.hurt: czy ten cios został właśnie wysłuchany. */
  odpowiedz(dmg) {
    const S = this.slowoT, { player, fx } = this.G; if (S?.faza !== 'cisza' || !S.on || player.iframes > 0) return false;
    player.iframes = SLOWO.safe; Object.assign(S, { faza: 'krzyk', t: 0, dmg: dmg < 12 ? SLOWO.small : SLOWO.dmg, late: 0 }); this.slad = { co: 'trafil', t: .5 }; player.cast(.5); player.show?.('krzyk'); this.G.hitstop(.07); fx.shake(.3); return true;
  },
  updateSlowo(dt) {
    const S = this.slowoT, { player, boss, fx, hud } = this.G; if (!S) return;
    if (!S.on) { if (player.dashT > 0 || player.dive || player.held) return; S.on = true; } // rzucone w zrywie: bezruch zaczyna się dopiero po nim
    S.t += dt;
    if (S.faza === 'cisza') { wdech(this.G, S, dt, Math.min(1, S.t / .1)); if (S.t >= SLOWO.time) { S.faza = 'pudlo'; S.t = 0; this.slad = { co: 'pudlo', t: .5 }; play('slowopudlo'); cisza(this.G); } return; }
    if (S.faza === 'pudlo') { if (S.t > .2) player.zar = null; if (S.t >= SLOWO.late) this.endSlowo(); return; }
    if (!S.ryk && S.t >= SLOWO.roar) { S.ryk = true; const pakt = this.pactT > 0; S.moc = pakt ? 1.2 : 1; ryk(this.G, { moc: S.moc }); play('slowokrzyk'); }
    if (S.ryk && !S.bum && S.t >= SLOWO.roar + Math.max(BIEG * .6, (player.pos.distanceTo(boss.pos) - boss.radius) / SLOWO.run)) {
      if ((boss.away || boss.invuln) && S.late < SLOWO.wait && boss.hp > 0) S.late += dt; // rozpłynął się po ciosie: krzyk dopada go, gdy wróci
      else {
        S.bum = true; if (boss.hp > 0 && !boss.away) {
          let d = S.dmg; if (this.pactT > 0) { d = Math.round(d * SLOWO.pact); if (this.owed > 0) { hud.number(player.center, `+${Math.round(this.owed)}`, '#ff8a9a', true); player.heal(this.owed); this.owed = 0; } hud.number(player.center.clone().setY(player.pos.y + 3.4), 'Krwawe słowo!', '#ff5a5a', true); }
          trafiony(this.G, S.moc); boss.hurt(d, boss.center.clone(), { big: true, poise: 38 });
        }
      }
    }
    if (S.t > .42) player.zar = player.ryk = null; if (S.t > .55 && S.bum) this.endSlowo();
  },
};
