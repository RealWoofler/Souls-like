/** Klawiatura i mysz. pressed() jest prawdziwe tylko w klatce wciśnięcia. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set(); this.fresh = new Set();
    this.fire = false; this.active = false;
    this.onLook = this.onPause = this.onPress = () => {};

    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
      // bez blokady kursora przeglądarka nie zrobi pauzy za nas
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause(); return; }
      if (!e.repeat) this.fresh.add(e.code);
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (!this.active) return;
      this.fresh.add(`Mouse${e.button}`);
      if (e.button === 0) { this.fire = true; this.onPress(true); }
      if (!document.pointerLockElement) this.lock();
    });
    addEventListener('mouseup', (e) => { if (e.button !== 0) return; this.fire = false; if (this.active) this.onPress(false); });
    addEventListener('mousemove', (e) => { if (this.active) this.onLook(e.movementX, e.movementY); });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { if (this.active) this.onPause(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.active) this.onPause(); });
  }

  lock() {
    // przeglądarka może odmówić (np. tuż po Esc); gra działa dalej, a kolejny klik spróbuje znowu
    try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* jw. */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  setActive(on) { this.active = on; this.held.clear(); this.fresh.clear(); this.fire = false; }
  down(code) { return this.held.has(code); }
  pressed(...codes) { return codes.some((c) => this.fresh.has(c)); }
  endFrame() { this.fresh.clear(); }
}
