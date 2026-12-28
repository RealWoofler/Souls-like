/** Klawiatura i mysz. pressed() jest prawdziwe tylko w klatce wciśnięcia. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set(); this.fresh = new Set();
    this.fire = false; this.active = false; this.clicks = 0; // clicks: ile razy kliknięto lewym w tej klatce (przy przycięciu gry kilka kliknięć trafia w jedną)
    this.onLook = this.onPause = this.onResume = this.onPress = this.onStop = () => {}; // onStop: koniec sterowania (pauza, menu), pora anulować to, co było trzymane

    addEventListener('keydown', (e) => {
      this.held.add(e.code); // także w pauzie: klawisz trzymany do powrotu działa od razu
      const pause = e.code === 'Escape' || e.code === 'KeyP';
      if (!this.active) { if (pause && !e.repeat) this.onResume(); return; }
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
      // bez blokady kursora przeglądarka nie zrobi pauzy za nas
      if (pause) { if (!e.repeat) this.onPause(); return; }
      if (!e.repeat) { this.fresh.add(e.code); if (!document.pointerLockElement) this.lock(); } // po powrocie klawiszem Esc przeglądarka nie daje blokady kursora od razu, więc bierze ją pierwszy klawisz ruchu
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (!this.active) return;
      this.fresh.add(`Mouse${e.button}`);
      if (e.button === 0) { this.fire = true; this.clicks++; this.onPress(true); }
      if (!document.pointerLockElement) this.lock();
    });
    addEventListener('mouseup', (e) => { if (e.button !== 0) return; this.fire = false; if (this.active) this.onPress(false); });
    addEventListener('mousemove', (e) => { if (this.active) this.onLook(e.movementX, e.movementY); });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { this.held.clear(); if (this.active) this.onPause(); });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && !this.active) this.unlock(); /* spóźniona zgoda: gra jest już w menu */ if (!document.pointerLockElement && this.active) this.onPause(); });
  }

  lock() {
    // przeglądarka może odmówić (np. tuż po Esc); gra działa dalej, a kolejny klik spróbuje znowu
    try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* jw. */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  setActive(on) { this.active = on; this.fresh.clear(); this.fire = false; this.clicks = 0; if (!on) this.onStop(); }
  down(code) { return this.held.has(code); }
  pressed(...codes) { return codes.some((c) => this.fresh.has(c)); }
  endFrame() { this.fresh.clear(); this.clicks = 0; }
}
