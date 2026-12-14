/**
 * Plansza z klatkami ruchu maga. W konsoli gry:
 *   const r = await import('/testy/ruch.js');
 *   r.sheet([['bieg', ['KeyW']], ['strzał', [], { fire: 1 }]])   wiersz = jeden ruch, kolumna = kolejna chwila
 * Opcje wiersza: key (klawisz na starcie), fire, warm (klatki rozbiegu), every (klatki między ujęciami), cam [bok, góra, przód].
 */
const G = window.__game;
export function sheet(rows, cols = 8, W = 170, H = 210) {
  document.getElementById('r-sheet')?.remove();
  const c = Object.assign(document.createElement('canvas'), { id: 'r-sheet', width: cols * W, height: rows.length * H }), g = c.getContext('2d');
  c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;max-width:100vw;max-height:100vh;background:#000';
  const src = document.getElementById('game');
  rows.forEach(([name, keys, o = {}], y) => {
    G.reset(); G.state = 'playing'; G.boss.idle = 99; G.boss.harassT = 99;
    G.player.pos.set(...(o.at || [0, 0, 20])); G.yaw = 0;
    keys.forEach((k) => G.input.held.add(k)); if (o.fire) G.input.fire = true;
    const step = () => { G.boss.idle = 99; G.player.hp = 100; G.step(1 / 60); };
    for (let i = 0; i < (o.warm ?? 40); i++) step();
    if (o.key) G.input.fresh.add(o.key);
    if (o.release) G.input.fire = false;
    if (o.stop) G.input.held.clear();
    for (let x = 0; x < cols; x++) {
      for (let i = 0; i < (o.every ?? 4); i++) step();
      const p = G.player.pos, cam = G.camera, [a, b, d] = o.cam || [4, 1.3, 0];
      const pos = cam.position.clone(), rot = cam.rotation.clone(), fov = cam.fov, aspect = cam.aspect;
      cam.position.set(p.x + a, p.y * .5 + b, p.z + d); cam.fov = 40; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.lookAt(p.x, p.y * .5 + 1.15, p.z); cam.updateMatrixWorld();
      G.world.render(); g.drawImage(src, x * W, y * H, W, H);
      cam.position.copy(pos); cam.rotation.copy(rot); cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
    }
    g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(name, 6, y * H + 18);
    G.input.held.clear(); G.input.fire = false;
  });
  G.reset(); G.state = 'paused';
  document.body.append(c);
}
