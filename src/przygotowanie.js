import * as THREE from 'three';

/**
 * Areny i bossowie szykują się po małym kawałku, gdy menu stoi bezczynnie, więc wybór bossa nie zatrzymuje gry:
 * modele, obrazy podłogi (malowane w osobnym wątku), dekoracje, boss, shadery i wysłanie wszystkiego na kartę.
 * Kliknięty boss, który jeszcze nie jest gotowy, wskakuje na początek kolejki. W walce nic się nie szykuje.
 * D: { gotowe, wczytaj(id), zbuduj(id), bryly(id), motyw(id), naChwile(id, f), po(id), bezczynne() }: resztę o bossach wie main.js.
 */
const SPOKOJ = 5, PILNE = 13, PORCJA = 40, NOWE = 3; // ile ms na klatkę; ile obiektów i ile nowych shaderów rysuje się naraz

export class Przygotowanie {
  constructor(G, D, ids) { this.G = G; this.D = D; this.ids = ids; this.praca = {}; this.czeka = {}; this.pilny = null; this.stoi = null; this.bariera = null; }

  /** Najpierw ten boss. Obietnica kończy się, gdy można go pokazać bez zacięcia. */
  teraz(id) {
    if (this.D.gotowe.has(id)) return Promise.resolve();
    this.pilny = id; return (this.czeka[id] ??= (() => { let ok, zle; const p = new Promise((a, b) => { ok = a; zle = b; }); p.catch(() => {}); return { p, ok, zle }; })()).p;
  }

  /** Woła to pętla gry po każdej klatce. */
  krok() {
    const { gotowe, bezczynne } = this.D; if (this.pilny && gotowe.has(this.pilny)) this.pilny = null;
    const pilne = !!this.pilny; if (!pilne && !bezczynne()) return;
    const id = this.pilny ?? this.ids.find((q) => !gotowe.has(q) && !this.zly?.has(q)); if (!id) return;
    if (this.bariera) { const gl = this.G.world.renderer.getContext(); if (gl.getSyncParameter(this.bariera, gl.SYNC_STATUS) !== gl.SIGNALED) return; gl.deleteSync(this.bariera); this.bariera = null; } // karta jeszcze kończy poprzedni kawałek
    const w = this.praca[id] ??= { g: this.kroki(id), stoi: false }; if (w.stoi) return;
    const od = performance.now();
    try {
      for (let i = 0; i < (pilne ? 6 : 1) && performance.now() - od < (pilne ? PILNE : SPOKOJ); i++) {
        const { value, done } = w.g.next();
        if (done) { this.koniec(id); break; }
        if (value) { w.stoi = true; value.then(() => { w.stoi = false; }, (e) => this.koniec(id, e)); break; }
      }
    } catch (e) { this.koniec(id, e); }
    const gl = this.G.world.renderer.getContext(); this.bariera ??= gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  koniec(id, e) {
    delete this.praca[id]; const c = this.czeka[id]; delete this.czeka[id]; if (this.pilny === id) this.pilny = null;
    if (e) { if (!c) console.warn('Arena nie przygotowała się wcześniej, zrobi to po wyborze:', id, e); (this.zly ??= new Set()).add(id); c?.zle(e); return; } // sama już nie próbuje; kliknięcie bossa zaczyna od nowa
    this.D.gotowe.add(id); this.zly?.delete(id); c?.ok();
  }

  *kroki(id) {
    const { G, D } = this, { world } = G, motyw = D.motyw(id);
    yield D.wczytaj(id);
    yield* world.dekoracje(motyw, G.models);
    yield* D.bryly(id); D.zbuduj(id); yield;
    const p = world.podloga(motyw); yield p.ready; for (const t of [p.map, p.glow]) { world.renderer.initTexture(t); yield; }
    yield* D.shadery(id, porcje, (f) => D.naChwile(id, f));
    yield* this.partiami(G.scene, () => world.rysujProbe(), (f) => D.naChwile(id, f));
    D.naChwile(id, (boss) => { boss.animate(1 / 60); world.rysujProbe(); }); yield; // cała klatka tak, jak zobaczy ją gracz
    D.po?.(id);
  }

  /** Rysuje scenę po kilka obiektów: reszta chowa się na pustej warstwie, a światła zostają. */
  *partiami(scena, rysuj, jest) {
    let L = []; jest(() => scena.traverseVisible((o) => { if (rysowany(o) && o.layers.mask & 1) L.push(o); }));
    const byly = new Set(), partie = []; let p = [], nowe = 0;
    for (const o of L) { const k = klucz(o); if (!byly.has(k)) { byly.add(k); nowe++; } p.push(o); if (nowe >= NOWE || p.length >= PORCJA) { partie.push(p); p = []; nowe = 0; } } if (p.length) partie.push(p);
    for (const q of partie) {
      jest(() => {
        const maski = L.map((o) => o.layers.mask), kadr = q.map((o) => o.frustumCulled); for (const o of L) o.layers.mask = 0; for (const o of q) { o.layers.mask = 1; o.frustumCulled = false; }
        try { rysuj(); } finally { L.forEach((o, i) => { o.layers.mask = maski[i]; }); q.forEach((o, i) => { o.frustumCulled = kadr[i]; }); }
      }); yield;
    }
  }
}

const rysowany = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;
/** Obiekty o tym samym kluczu mają te same shadery. */
const klucz = (o) => { const a = o.geometry?.attributes ?? {}; return [[].concat(o.material).map((m) => m.id).join(), o.isInstancedMesh, !!o.instanceColor, o.isSkinnedMesh, o.receiveShadow, o.isPoints, !!a.color && a.color.itemSize, !!a.tangent, !!a.uv1, !!a.normal, !!o.geometry?.morphAttributes?.position].join('|'); };
/** Obiekty do kompilacji, po jednym na każdy rodzaj shadera, w porcjach. */
export function porcje(root, ile = 10) {
  const byly = new Set(), L = [[]]; root.traverse((o) => { if (!rysowany(o)) return; const k = klucz(o); if (byly.has(k)) return; byly.add(k); if (L.at(-1).length >= ile) L.push([]); L.at(-1).push(o); }); return L;
}
