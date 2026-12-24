import { setVolume, initAudio, play } from './audio.js?v=8f37c416';
import { toggleMusic } from './music.js?v=8f37c416';

const $ = (id) => document.getElementById(id), SAVE = 'ustawienia';
/** nazwa: [najmniej, najwięcej, domyślnie], w procentach. 100% to gra bez żadnej zmiany. */
const RANGE = { muzyka: [0, 100, 100], efekty: [0, 100, 100], mysz: [25, 300, 100] };
const loud = (v) => (v / 100) ** 2; // ucho słyszy głośność nieliniowo: połowa suwaka ma brzmieć jak połowa

/** Głośność muzyki i efektów, czułość myszy: suwaki w menu i w pauzie, zapis i klawisz M. */
export class Settings {
  constructor(G) {
    this.G = G; this.v = Object.fromEntries(Object.entries(RANGE).map(([k, r]) => [k, r[2]]));
    try { const old = JSON.parse(localStorage.getItem(SAVE)); for (const k in RANGE) if (Number.isFinite(old?.[k]) && old[k] >= RANGE[k][0] && old[k] <= RANGE[k][1]) this.v[k] = old[k]; } catch { /* bez zapisu też działa */ }
    if (!this.v.muzyka) this.v.muzyka = RANGE.muzyka[2]; // ciszę pamięta osobny zapis, tu jest głośność, do której wraca M
    this.music = true; try { this.music = localStorage.getItem('muzyka') !== '0'; } catch { /* jw. */ }
    toggleMusic(this.music); setVolume('music', loud(this.v.muzyka)); setVolume('fx', loud(this.v.efekty));
    for (const k in RANGE) {
      const i = $(`u-${k}`); [i.min, i.max] = RANGE[k]; i.step = 5;
      i.onpointerdown = i.onfocus = () => { this.before = this.v.muzyka; };
      i.oninput = () => this.set(k, +i.value);
      i.onchange = () => { this.save(); if (k === 'efekty' && G.state !== 'paused') { initAudio(); play('perfect'); } }; // próbka nowej głośności; w pauzie cały dźwięk stoi
    }
    $('opcje-btn').onclick = (e) => { this.open(); if (!e.detail) $('u-muzyka').focus(); };
    $('opcje-ok').onclick = () => this.close();
    this.draw();
  }

  get shown() { return $('menu').classList.contains('opcje'); }
  open() { document.activeElement?.blur(); $('menu').classList.add('opcje'); $('ustawienia').hidden = false; $('overlay').scrollTop = 0; }
  close() { document.activeElement?.blur(); $('menu').classList.remove('opcje'); $('ustawienia').hidden = true; }

  /** Mnożnik ruchu myszy. */
  get mouse() { return this.v.mysz / 100; }

  set(k, v) {
    if (k === 'muzyka') {
      this.music = v > 0; toggleMusic(this.music);
      this.v.muzyka = v || this.before || this.v.muzyka; // suwak na zerze to to samo co M: następne M wraca do głośności sprzed przesunięcia
      setVolume('music', loud(this.v.muzyka));
    } else { this.v[k] = v; if (k === 'efekty') setVolume('fx', loud(v)); }
    this.draw();
  }

  /** Klawisz M: muzyka milknie, a suwak pokazuje zero; drugie M wraca do poprzedniej głośności. */
  toggle() { this.music = toggleMusic(); this.draw(); this.save(); return this.music; }

  save() {
    try { localStorage.setItem(SAVE, JSON.stringify(this.v)); localStorage.setItem('muzyka', this.music ? '1' : '0'); } catch { /* jw. */ }
  }

  draw() {
    for (const k in RANGE) {
      const i = $(`u-${k}`), v = k === 'muzyka' && !this.music ? 0 : this.v[k], [a, b] = RANGE[k];
      i.value = v; i.style.setProperty('--v', `${(v - a) / (b - a) * 100}%`); i.setAttribute('aria-valuetext', `${v}%`); $(`u-${k}-ile`).textContent = `${v}%`;
    }
    $('muzyka').textContent = this.music ? 'muzyka: włączona' : 'muzyka: wyłączona';
  }
}
