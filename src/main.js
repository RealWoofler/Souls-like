import * as THREE from 'three';
import { createWorld, ARENA_R } from './world.js?v=55cc4fed';
import { Fx } from './fx.js?v=55cc4fed';
import { Input } from './input.js?v=55cc4fed';
import { Arena } from './arena.js?v=55cc4fed';
import { Player } from './player.js?v=55cc4fed';
import { Boss } from './boss.js?v=55cc4fed';
import { Dyrygent } from './dyrygent.js?v=55cc4fed';
import { Orbs } from './orbs.js?v=55cc4fed';
import { Spells } from './spells.js?v=55cc4fed';
import { Hud } from './hud.js?v=55cc4fed';
import { Ultimate } from './ultimate.js?v=55cc4fed';
import { Takeover } from './przejecie.js?v=55cc4fed';
import { Shards } from './shards.js?v=55cc4fed';
import { Finale } from './finale.js?v=55cc4fed';
import { LastBeat } from './ostatni_takt.js?v=55cc4fed';
import { Picker, loadout } from './wybor.js?v=55cc4fed';
import { initAudio, play } from './audio.js?v=55cc4fed';
import { loadModels, prefetchDyrygent, loadDyrygent } from './models.js?v=55cc4fed';
import { updateMusic, toggleMusic, setScore } from './music.js?v=55cc4fed';
import { warm } from './rozgrzewka.js?v=55cc4fed';
import { Score } from './wynik.js?v=55cc4fed';

const canvas = document.getElementById('game');
const world = createWorld(canvas);
const { scene, camera } = world;

const G = {
  world, scene, camera, time: 0, yaw: 0, pitch: 0, state: 'menu', endT: 0, fightT: 0,
  aim: { point: new THREE.Vector3(), ground: new THREE.Vector3(), onBoss: false },
};
G.models = await loadModels();
await world.floorReady; // podłoga maluje się w osobnym wątku w tym samym czasie, co pobierają się modele
world.surround(G.models.otoczenie);
G.fx = new Fx(scene);
G.input = new Input(canvas);
G.hud = new Hud(G);
G.arena = new Arena(G);
G.orbs = new Orbs(G);
G.shards = new Shards(G);
G.player = new Player(G);
G.boss = new Boss(G);
G.spells = new Spells(G);
G.ult = new Ultimate(G);
G.finale = new Finale(G);
G.score = new Score(G);

// pierścień pokazujący, gdzie spadnie meteor lub czarna dziura
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(.75, .9, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, 1.8, 2), transparent: true, opacity: .6, depthWrite: false }));
scene.add(reticle);

/** Krótkie spowolnienie przy mocnych trafieniach. */
let slowT = 0;
G.hitstop = (t) => { slowT = Math.max(slowT, t); };

/** Udane odbicie: zwraca kule, wytrąca bossa z równowagi, leczy i przyspiesza spelle. */
G.parried = (poise) => {
  const { fx, player, orbs, spells, boss, hud } = G;
  for (const o of [...orbs.list]) if (o.p.distanceTo(player.center) < 5) spells.reflect(o);
  player.heal(2); spells.refund(1); G.ult.gain(10);
  fx.sphere(player.center, [1.2, 3.4, 3.8], 4, .35); fx.ring(player.pos, [1, 3.2, 3.6], 7, .4);
  fx.burst(player.center, { n: 45, color: [1, 3.4, 4], speed: 13, life: .5 });
  fx.light(player.center, 0x88ffff, 120, .3); fx.shake(.3);
  hud.number(player.center, "Odbite!", "#8ff0e0", true);
  play("parry"); G.hitstop(.1);
  boss.habits.parry++; G.score.add('parry');
  boss.addPoise(poise);
};

const SENS = .0023;
G.input.onLook = (dx, dy) => {
  if (G.ult.active || G.finale.on) return;
  if (G.spells.silence) { G.spells.steer(dx, dy); return; }
  G.yaw -= dx * SENS;
  G.pitch = THREE.MathUtils.clamp(G.pitch - dy * SENS, -.95, .55);
};
G.input.onPress = (down) => G.spells.grip(down);
G.input.onPause = () => {
  if (G.state !== 'playing') return;
  setState('paused');
  menu('Pauza', `${G.boss.name} czeka. Nie jest cierpliwy.`, G.trening.on ? 'Wróć do treningu' : 'Wróć do walki');
};

function setState(s) {
  G.state = s;
  G.input.setActive(s === 'playing');
  if (s !== 'playing') G.input.unlock();
}

/** Wyposaża maga w trzy zaklęcia: zmienia ikony i kryształy w paszczy Malgora. */
G.equip = (ids) => { G.spells.reset(); G.spells.equip(ids); G.hud.equip(G.spells.hand); G.boss.fill(G.spells.hand); };

function menu(title, text, button) {
  G.hud.menu(title, text, button);
  if (G.state !== 'won' && G.state !== 'lost') G.score.hide(); // wynik widać tylko na ekranie końcowym
  bosses.hidden = G.state === 'paused' || G.trening.on;
  picker.show(G.state !== 'paused' || G.trening.on); // w środku walki zaklęć się nie zmienia
  G.trening.menu();
}

// ---------- wybór przeciwnika
const BOSSES = {
  malgor: { make: () => malgor, name: 'Malgor', note: 'Pożera i kradnie zaklęcia', won: ['Zwycięstwo', 'Malgor oddał wszystko, co pożarł.'], text: 'Malgor żywi się magią i właśnie wyczuł twoją. Pokonaj go, zanim cię dopadnie.' },
  dyrygent: { make: () => new Dyrygent(G), name: 'Dyrygent', note: 'Walczy w rytm, w trzech aktach', won: ['Kurtyna', 'Metronom stanął, a ostatni takt należał do ciebie.'], text: 'Każdy jego cios pada w takt. Słuchaj muzyki, patrz na wahadło i odbijaj serie.' },
};
const malgor = G.boss, kazn = G.ult, przejecie = new Takeover(G, kazn), egzekucja = G.finale, takt = new LastBeat(G), made = {}, bosses = document.getElementById('bossowie');
/** Modele Dyrygenta rozpakowują się przy pierwszym wyborze; do tego czasu ich nie ma. */
const need = async (id) => { if (id === 'dyrygent' && !G.models.dyrygent) Object.assign(G.models, await loadDyrygent()); };
G.setBoss = (id) => {
  if (!BOSSES[id]) id = 'malgor';
  if (id === 'dyrygent' && !G.models.dyrygent) { need(id).then(() => G.setBoss(id), (e) => console.error('Dyrygent się nie wczytał', e)); return; }
  G.finale.stop(); G.boss.clearAttacks(); G.boss.hide(); made[id] ??= BOSSES[id].make(); G.ult.reset(); G.boss = made[id]; G.ult = id === 'dyrygent' ? przejecie : kazn; G.finale = id === 'dyrygent' ? takt : egzekucja; G.bossId = id; G.boss.hide(false);
  try { localStorage.setItem('boss', id); } catch { /* bez zapisu też działa */ }
  for (const b of bosses.children) b.setAttribute('aria-pressed', b.dataset.id === id);
  G.arena.setStage(G.world.setTheme(id === 'dyrygent' ? 'opera' : 'otchlan', G.models), id === 'dyrygent'); G.boss.fill(G.spells.hand); G.hud.markPhases(); reset(); G.trening.build();
  warm(G, id); // za pierwszym razem przygotowuje shadery tego bossa, zanim zacznie się walka
};
for (const id in BOSSES) {
  const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.dataset.id = id; b.textContent = BOSSES[id].name; s.textContent = BOSSES[id].note; b.append(s);
  b.onclick = async () => {
    b.blur(); if (b.getAttribute('aria-busy')) return;
    if (id === 'dyrygent' && !G.models.dyrygent) {
      b.setAttribute('aria-busy', 'true'); s.textContent = 'Wczytywanie…';
      try { await need(id); } catch (e) { console.error('Dyrygent się nie wczytał', e); s.textContent = 'Nie wczytał się, kliknij jeszcze raz'; b.removeAttribute('aria-busy'); return; }
      s.textContent = BOSSES[id].note; b.removeAttribute('aria-busy');
    }
    G.setBoss(id); setState('menu'); G.hud.show(false); intro();
  };
  bosses.append(b);
}
const intro = () => menu('Siedem Kaźni', BOSSES[G.bossId].text, 'Walcz');

function reset() {
  slowT = 0; snap = true;
  G.finale.stop(); G.ult.reset(); G.shards.reset(); G.fx.clear(); G.arena.reset(); G.orbs.clear(); G.hud.clear();
  G.spells.reset(); G.player.reset(); G.boss.reset();
  G.yaw = 0; G.pitch = 0; G.endT = 0; G.fightT = 0; G.score.reset();
}

document.getElementById('menu-btn').addEventListener('click', (e) => {
  e.currentTarget.blur();
  initAudio();
  if (G.state !== 'paused') { if (G.trening.on) G.trening.restart(); else reset(); }
  G.hud.menu(null); G.hud.show(true);
  setState('playing');
  G.input.lock();
});

const follow = new THREE.Vector3(); // kamera płynie za magiem, zamiast być do niego przyklejona
let snap = true;
const dir = new THREE.Vector3(), toBoss = new THREE.Vector3();
function updateCamera(dt) {
  if (G.finale.on) { snap = true; G.finale.camera(camera); reticle.visible = false; return; }
  if (G.ult.active) { snap = true; G.ult.camera(camera); reticle.visible = false; return; }
  const { yaw, pitch, player, time } = G;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch);
  dir.set(-sy * cp, Math.sin(pitch), -cy * cp);
  if (snap || follow.distanceToSquared(player.pos) > 80) { follow.copy(player.pos); snap = false; }
  const k = 1 - Math.exp(-14 * dt);
  follow.x += (player.pos.x - follow.x) * k; follow.z += (player.pos.z - follow.z) * k;
  follow.y += (player.pos.y - follow.y) * (1 - Math.exp(-11 * dt));
  const p = follow, side = 1.25;
  camera.position.set(p.x + cy * side, p.y * .6 + 2.9, p.z - sy * side).addScaledVector(dir, -6.8);
  camera.position.y = Math.max(.45, camera.position.y);
  const sh = G.fx.trauma ** 2;
  camera.rotation.set(
    pitch + Math.sin(time * 61) * .022 * sh,
    yaw + Math.sin(time * 53 + 2) * .022 * sh,
    Math.sin(time * 47 + 4) * .03 * sh);
  const fov = 65 + (player.dashT > 0 ? 8 : 0);
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * .2; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}

function updateAim() {
  const { aim, boss, player } = G, o = camera.position;
  // promień ze środka ekranu: najpierw boss, potem ziemia
  toBoss.copy(boss.center).sub(o);
  const along = toBoss.dot(dir), miss2 = toBoss.lengthSq() - along * along, r2 = boss.radius ** 2;
  aim.onBoss = boss.hp > 0 && along > 0 && miss2 < r2;
  aim.onFake = boss.copies.find((c) => { toBoss.copy(c.center).sub(o); const d = toBoss.dot(dir); return d > 0 && toBoss.lengthSq() - d * d < r2; }); // podróbki wyglądają w celowniku jak on
  const tGround = dir.y < -.01 ? -o.y / dir.y : Infinity;
  if (aim.onBoss) {
    aim.point.copy(o).addScaledVector(dir, Math.max(8, along - Math.sqrt(r2 - miss2)));
    aim.ground.copy(boss.pos);
  } else if (aim.onFake) {
    aim.point.copy(aim.onFake.center); aim.ground.copy(aim.onFake.pos);
  } else {
    aim.point.copy(o).addScaledVector(dir, Math.min(tGround, 70));
    if (tGround < 70) aim.ground.copy(aim.point);
    else aim.ground.set(player.pos.x + dir.x * 22, 0, player.pos.z + dir.z * 22);
  }
  aim.ground.y = 0;
  aim.ground.clampLength(0, ARENA_R - 1);
  reticle.position.copy(aim.ground).setY(.1);
  reticle.visible = G.state === 'playing' && !aim.onBoss && !aim.onFake;
}

function step(dt) {
  if (G.state === 'paused') return;
  if (G.finale.on) G.finale.update(dt); // scena końcowa liczy prawdziwy czas, świat może płynąć wolniej
  const body = dt * (G.finale.body ?? G.finale.scale); // w czasie cięcia ciało maga ma własne tempo, niezależne od zwolnionego świata
  dt *= G.finale.scale;
  const silent = G.state === 'playing' && !!G.spells.silence;
  if (silent) dt *= G.spells.updateSilence(dt, G.input); // Cięcie Ciszy: świat stoi, płynie tylko czas gracza
  G.time += dt;
  const alive = G.player.hp > 0;
  if (G.finale.on) {
    G.boss.animate(dt);
    G.player.vel.multiplyScalar(Math.exp(-1.5 * body)); G.player.animate(body, true);
    updateCamera(dt);
  } else if (G.state === 'playing' && G.ult.active) {
    G.ult.update(dt);
    if (G.ult.active) { G.player.animate(dt); G.boss.animate(dt); }
    updateCamera(dt);
  } else if (silent) {
    G.player.animate(dt); G.boss.animate(dt); updateCamera(dt);
  } else if (G.state === 'playing') {
    G.fightT += dt;
    if (G.input.pressed('KeyX')) G.ult.tryStart();
    if (G.input.pressed('KeyM')) G.hud.attack(toggleMusic() ? 'Muzyka włączona' : 'Muzyka wyłączona', 1);
    if (alive) G.player.update(dt, G.input);
    updateCamera(dt); updateAim();
    if (alive) G.spells.update(dt, G.input);
    G.boss.update(dt);
    G.orbs.update(dt);
    G.score.tick();
    if (G.endT > 0 || G.boss.hp <= 0 || G.player.hp <= 0) finish(dt);
  } else {
    if (G.state === 'menu') G.yaw = Math.sin(G.time * .2) * .25;
    G.boss.animate(dt);
    if (G.state === 'menu') G.player.animate(dt);
    updateCamera(dt); updateAim();
  }
  if (G.state === 'playing' && !silent && !G.ult.active && !G.finale.on) { G.arena.update(dt); G.shards.update(dt); }
  G.arena.animate(dt); G.ult.chains.update(dt);
  G.fx.update(dt);
  world.update(dt, G.time, G.boss);
  G.hud.update(dt);
  G.input.endFrame();
}

function finish(dt) {
  const { player, boss, fx, fightT } = G;
  if (boss.hp <= 0) {
    G.finale.start(() => {
      if (G.trening.on) { G.trening.finished(); return; }
      setState('won'); play('win');
      const [title, text] = BOSSES[G.bossId].won; menu(title, text, 'Walcz jeszcze raz'); G.score.show(true, G.bossId, fightT);
    });
    return;
  }
  if (G.endT === 0) {
    G.finalT = fightT; player.mesh.visible = false; G.hitstop(.35);
    fx.burst(player.center, { n: 120, color: [.6, 2.6, 3], speed: 12, life: 1.4 }); fx.burst(player.center, { n: 60, color: [4, 1.2, .2], speed: 7, up: 4, life: 1.2 });
    play('lose'); play('crack');
  }
  if ((G.endT += dt) < 1.8) return;
  setState('lost');
  menu(boss.acts ? 'Wypadłeś z rytmu' : 'Pożarty', `${boss.acts ? `Padłeś w ${['pierwszym', 'drugim', 'trzecim'][boss.phase - 1]} akcie. Dyrygentowi` : `Padłeś w fazie ${boss.phase} z 3. Malgorowi`} zostało ${Math.ceil(boss.hp / boss.maxHp * 100)}% życia.`, 'Spróbuj ponownie');
  G.score.show(false, G.bossId, G.finalT);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.04, Math.max(0, (now - last) / 1000));
  last = now;
  slowT -= dt;
  G.trening.tick(dt);
  step((slowT > 0 ? dt * .12 : dt) * (G.trening.on ? G.trening.set.speed : 1));
  setScore(G.boss.score, G.boss.hush > 0 || G.boss.held);
  updateMusic(G.state === 'playing' && G.boss.hp > 0 && G.player.hp > 0 ? G.boss.phase : 0, G.boss.stunned && !G.ult.chains.pinned || !!G.spells.silence, G.ult, G.finale.on ? G.finale.part : '', !!G.spells.silence);
  world.render();
}

G.step = step; G.reset = reset;
window.__game = G; // do testów z konsoli
G.equip(loadout());
G.trening = { on: false, menu() {}, build() {}, tick() {} }; // w samej grze treningu nie ma
const picker = new Picker(G, document.getElementById('wybor'));
let saved = null; try { saved = localStorage.getItem('boss'); } catch { /* jw. */ }
if (saved === 'dyrygent') await need(saved).catch((e) => { console.error('Dyrygent się nie wczytał', e); saved = 'malgor'; }); // bez jego modeli gra rusza z Malgorem
G.setBoss(saved); intro();
requestAnimationFrame(frame);
prefetchDyrygent();
