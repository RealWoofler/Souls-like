import { parryBurst } from './odbicie.js?v=cb0275b6';
import * as THREE from 'three';
import { createWorld, ARENA_R } from './world.js?v=cb0275b6';
import { Fx } from './fx.js?v=cb0275b6';
import { Input } from './input.js?v=cb0275b6';
import { Arena } from './arena.js?v=cb0275b6';
import { Player } from './player.js?v=cb0275b6';
import { Boss } from './boss.js?v=cb0275b6';
import { Dyrygent } from './dyrygent.js?v=cb0275b6';
import { Orbs } from './orbs.js?v=cb0275b6';
import { Melee } from './wrecz.js?v=cb0275b6';
import { Spells } from './spells.js?v=cb0275b6';
import { Hud, BOSS_LOOK } from './hud.js?v=cb0275b6';
import { Ultimate } from './ultimate.js?v=cb0275b6';
import { Takeover } from './przejecie.js?v=cb0275b6';
import { Lustra } from './lustra.js?v=cb0275b6';
import { Shards } from './shards.js?v=cb0275b6';
import { Finale } from './finale.js?v=cb0275b6';
import { LastBeat } from './ostatni_takt.js?v=cb0275b6';
import { Picker, loadout } from './wybor.js?v=cb0275b6';
import { initAudio, pauseAudio, cutAudio, play } from './audio.js?v=cb0275b6';
import { loadModels, prefetchDyrygent, loadDyrygent, prefetchKrol, loadKrol } from './models.js?v=cb0275b6';
import { Krol, bryly as bryly_krola } from './krol.js?v=cb0275b6';
import { KrolKoniec } from './krol_koniec.js?v=cb0275b6';
import { updateMusic, setScore } from './music.js?v=cb0275b6';
import { dzwiekZaklec } from './czar_dzwiek.js?v=cb0275b6';
import { Settings } from './ustawienia.js?v=cb0275b6';
import { warm, rozgrzej } from './rozgrzewka.js?v=cb0275b6';
import { Przygotowanie } from './przygotowanie.js?v=cb0275b6';
import { Score } from './wynik.js?v=cb0275b6';
import { Bezcielesny as Mgielny } from './bezcielesny.js?v=cb0275b6';
import { MglaKoniec } from './mgla_koniec.js?v=cb0275b6';
import { Zacmienie } from './mgla_super.js?v=cb0275b6';
import { kartka } from './kartka.js?v=cb0275b6';

const canvas = document.getElementById('game'), overlay = document.getElementById('overlay'), startBtn = document.getElementById('menu-btn');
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
G.spells = new Spells(G); G.melee = new Melee(G);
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
G.parried = (poise, from) => {
  const { player, orbs, spells, boss, hud } = G;
  for (const o of [...orbs.list]) if (o.p.distanceTo(player.center) < 5) spells.reflect(o);
  player.heal(2); spells.refund(1); G.ult.gain(10);
  parryBurst(G, player, from, player.ward); player.ward = null; // rozbita tarcza, iskry, gwiazda starcia (odbicie.js)
  hud.number(player.center, "Odbite!", player.blade > .5 ? "#8ff0e0" : "#ffd98a", true);
  play("parry"); G.hitstop(.13);
  boss.habits.parry++; G.score.add('parry');
  boss.addPoise(poise);
};

const SENS = .0023;
G.input.onLook = (dx, dy) => {
  if (G.ult.active || G.finale.on) return;
  dx *= settings.mouse; dy *= settings.mouse;
  if (G.spells.silence) { G.spells.steer(dx, dy); return; }
  G.yaw -= dx * SENS;
  G.pitch = THREE.MathUtils.clamp(G.pitch - dy * SENS, -.95, .55);
};
G.input.onPress = (down) => G.spells.grip(down);
G.input.onPause = () => {
  if (G.state !== 'playing') return;
  setState('paused');
  pausedAt = performance.now();
  const over = G.finale.on || G.boss.hp <= 0; // scena końcowa: boss już nie czeka
  menu('Pauza', over ? 'Boss pokonany. Scena zaczeka.' : `${G.boss.name} czeka. Nie jest cierpliwy.`, G.trening.on ? 'Wróć do treningu' : over ? 'Wróć do sceny' : 'Wróć do walki');
};
/** Esc albo P w menu pauzy: powrót do gry. Esc zdejmuje też blokadę kursora, a to samo wciśnięcie może dojść drugi raz, już po pauzie, więc zaraz po niej się nie liczy. */
let pausedAt = 0;
G.input.onResume = () => { if (settings.shown) settings.close(); else if (G.state === 'paused' && !overlay.hidden && performance.now() - pausedAt > 250) startBtn.click(); };
/** Enter naciska główny przycisk menu, gdy nic innego nie jest zaznaczone. */
addEventListener('keydown', (e) => { if (['Enter', 'NumpadEnter'].includes(e.code) && !e.repeat && !overlay.hidden && !startBtn.hidden && document.activeElement === document.body) (settings.shown ? document.getElementById('opcje-ok') : startBtn).click(); });

/** Głośność, czułość myszy i klawisz M, który działa wszędzie, także w menu i scenach (ustawienia.js). */
const settings = new Settings(G);
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const music = settings.toggle();
  if (G.state === 'playing') G.hud.attack(music ? 'Muzyka włączona' : 'Muzyka wyłączona', 1);
});

/** Ekran końcowy wyskakuje w środku klikania: dopóki gracz nie przestanie klikać na chwilę, kliknięcia i klawisze nic tam nie zmieniają. */
const QUIET = 600, AGAIN = 350;
let quietTo = 0;
G.quiet = () => { const now = performance.now(); if (now >= quietTo) return false; quietTo = Math.max(quietTo, now + AGAIN); return true; };
overlay.addEventListener('click', (e) => { if (G.quiet()) { e.preventDefault(); e.stopPropagation(); } }, true);

function setState(s) {
  G.state = s; pauseAudio(s === 'paused'); // od razu: w ukrytej karcie pętla rysowania stoi, a dźwięk grałby dalej
  G.input.setActive(s === 'playing');
  if (s !== 'playing') G.input.unlock();
}

/** Wyposaża maga w trzy zaklęcia: zmienia ikony i kryształy w paszczy Malgora. */
G.equip = (ids) => { G.spells.reset(); G.spells.equip(ids); G.hud.equip(G.spells.hand); };

function menu(title, text, button) {
  G.hud.menu(title, text, button);
  if (G.state === 'won' || G.state === 'lost') quietTo = performance.now() + QUIET;
  if (G.state !== 'won' && G.state !== 'lost' || G.trening.on) G.score.hide(); // wynik widać tylko na ekranie końcowym zwykłej walki
  document.getElementById('klawisz-c').hidden = G.bossId !== 'krol';
  bosses.hidden = G.state === 'paused' || G.trening.on;
  const over = (G.state === 'won' || G.state === 'lost') && !G.trening.on; // po walce zaklęcia zmienia się w menu, żeby ekran końcowy mieścił się w niskim oknie
  picker.show(!over && (G.state !== 'paused' || G.trening.on)); toMenu.hidden = !over; settingsBtn.hidden = over; quit.show(G.state === 'paused' && !G.trening.on); // w środku walki zaklęć się nie zmienia
  G.trening.menu();
  G.kartka?.menu();
}

// ---------- wybór przeciwnika
const BOSSES = {
  malgor: { make: () => malgor, name: 'Malgor', sin: 'Gluttony', note: 'Pożera i kradnie zaklęcia', won: ['Zwycięstwo', 'Malgor oddał wszystko, co pożarł.'], lost: (f, left) => ['Pożarty', `Padłeś w fazie ${f} z 3. Malgorowi zostało ${left}% życia.`], text: 'Malgor żywi się magią i właśnie wyczuł twoją. Pokonaj go, zanim cię dopadnie.' },
  dyrygent: { make: () => new Dyrygent(G), name: 'Dyrygent', sin: 'Pride', note: 'Walczy w rytm, w trzech aktach', won: ['Kurtyna', 'Metronom stanął, a ostatni takt należał do ciebie.'], lost: (f, left) => ['Wypadłeś z rytmu', `Padłeś w ${['pierwszym', 'drugim', 'trzecim'][f - 1]} akcie. Dyrygentowi zostało ${left}% życia.`], text: 'Każdy jego cios pada w takt. Słuchaj muzyki, patrz na wahadło i odbijaj serie.' },
  krol: { make: () => new Krol(G), name: 'Zatopiony Król', sin: 'Greed', note: 'Trzy fazy: toń, tafla i pęknięta tafla', won: ['Zwycięstwo', 'Tafla pękła razem z nim.'], lost: (f, left) => ['Wciągnięty w toń', `Padłeś ${['w toni', 'na tafli', 'na pękniętej tafli'][f - 1]}, w fazie ${f} z 3. Królowi zostało ${left}% życia.`], text: 'Zatopiona sala tronowa. Król jest powolny, ale sięga daleko: łańcuchem, falą i koralem. Potem otwiera taflę i walczy z dwóch światów naraz: kiedy zniknie po drugiej stronie, skocz za nim (Spacja w powietrzu). Na koniec tafla pęka: sam wybierasz ostrze albo kostur (C).' },
};
BOSSES.mgla = { make: () => new Mgielny(G), name: 'Bezcielesny', sin: 'Envy', note: 'Wyrasta z mgły, bije z każdej strony', won: ['Zwycięstwo', 'Księżyc zabrał to, co z niego zostało.'], lost: (f, left) => ['Rozcięty', `Padłeś ${['pod księżycem', 'w czerni', 'w środku nocy'][f - 1]}, w fazie ${f} z 3. Bezcielesnemu zostało ${left}% życia.`], text: 'Rozpływa się po całej podłodze i wyrasta tam, gdzie zbiera się mgła. Patrz pod nogi, nie stój w miejscu i uważaj na księżyc, bo on też patrzy.' };
BOSS_LOOK.mgla = { color: '#dfe8f2', icon: '<path d="M20 5c5 4 7 8 7 13 0 7 4 9 5 17H8c1-8 5-10 5-17 0-5 2-9 7-13z"/><path d="M15 18l4 2M25 18l-4 2"/>' };
const malgor = G.boss, kazn = G.ult, przejecie = new Takeover(G, kazn), lustra = new Lustra(G, kazn), egzekucja = G.finale, takt = new LastBeat(G), koniecKrola = new KrolKoniec(G), made = {}, bosses = document.getElementById('bossowie'), toMenu = document.getElementById('do-menu'), settingsBtn = document.getElementById('opcje-btn');
/** Modele Dyrygenta rozpakowują się przy pierwszym wyborze; do tego czasu ich nie ma. */
const LOAD = { dyrygent: ['dyrygent', loadDyrygent], krol: ['krol', loadKrol] };
const koniecMgly = new MglaKoniec(G), zacmienie = new Zacmienie(G, kazn);
const need = async (id) => { const l = LOAD[id]; if (l && !G.models[l[0]]) Object.assign(G.models, await l[1]()); };
const THEME = (id) => ({ dyrygent: 'teatr', krol: 'sala', mgla: 'plac' }[id] ?? 'otchlan');
/** Bossowie, których można pokazać od razu, bo oni i ich areny są już na karcie graficznej (przygotowanie.js). */
const gotowe = new Set(), missing = (id) => !gotowe.has(id);
const stage = (id) => { const t = THEME(id); G.arena.setStage(world.setTheme(t, G.models), t); world.tafla?.floor(G.arena.top); };
const szykuj = new Przygotowanie(G, {
  gotowe, wczytaj: need, motyw: THEME, bryly: function* (id) { if (id === 'krol' && !made.krol) yield* bryly_krola(G.models); },
  zbuduj: (id) => { if (!made[id]) { made[id] = BOSSES[id].make(); if (made[id] !== G.boss) made[id].hide(); } },
  /** Woła f(boss) tak, jakby ten boss był już wybrany, i zaraz wszystko odkłada na miejsce. Gracz tego nie widzi, bo klatka powstaje dopiero potem. */
  naChwile: (id, f) => {
    const was = G.boss, b = made[id], theme = G.bossId, vis = []; if (was === b) { f(b); return; }
    scene.traverse((o) => { vis.push(o, o.visible); }); was.hide(); G.boss = b; b.hide(false); stage(id);
    try { f(b); } finally { b.hide(); G.boss = was; stage(theme); for (let i = 0; i < vis.length; i += 2) vis[i].visible = vis[i + 1]; }
  },
  shadery: (id, porcje, jest) => rozgrzej(G, id, made[id], porcje, jest, (...x) => szykuj.partiami(...x)),
  po: (id) => { if (id === 'malgor') egzekucja.back?.halves.warm(); },
  bezczynne: () => G.state === 'menu' && !G.trening.on && performance.now() - ruch > 900,
}, Object.keys(BOSSES));
let ruch = performance.now(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { ruch = performance.now(); }, true); // tuż po kliknięciu menu się rusza, więc szykowanie czeka
G.gotowy = (id) => !missing(id); G.szykuj = szykuj;
G.setBoss = (id) => {
  if (!BOSSES[id]) id = 'malgor';
  if (missing(id)) { szykuj.teraz(id).then(() => G.setBoss(id), (e) => console.error(`${BOSSES[id].name} się nie wczytał`, e)); return; }
  G.finale.stop(); G.boss.clearAttacks(); G.boss.hide(); made[id] ??= BOSSES[id].make(); G.ult.reset(); G.boss = made[id]; G.ult = id === 'dyrygent' ? przejecie : id === 'krol' ? lustra : kazn; G.finale = id === 'dyrygent' ? takt : id === 'krol' ? koniecKrola : egzekucja; G.bossId = id; G.boss.hide(false);
  if (id === 'mgla') { G.finale = koniecMgly; G.ult = zacmienie; }
  try { localStorage.setItem('boss', id); } catch { /* bez zapisu też działa */ }
  for (const b of bosses.children) b.setAttribute('aria-pressed', b.dataset.id === id);
  stage(id); G.hud.markPhases(); reset(); G.trening.build();
  warm(G, id); // za pierwszym razem przygotowuje shadery tego bossa, zanim zacznie się walka
};
/** Ostatnio kliknięty boss, który jeszcze się wczytuje. Dopóki się wczytuje, nie da się zacząć walki ani treningu; spóźniony boss, z którego gracz zrezygnował, niczego nie zmienia. */
let want = null;
const waitFor = (id) => { want = id; for (const b of document.querySelectorAll('#przyciski button:not(#opcje-btn)')) b.disabled = !!id; };
for (const id in BOSSES) {
  const b = document.createElement('button'), s = document.createElement('small'), look = BOSS_LOOK[id]; b.type = 'button'; b.dataset.id = id; b.style.setProperty('--bc', look.color); b.innerHTML = `<span class="herb"><svg viewBox="0 0 40 40" aria-hidden="true">${look.icon}</svg></span><b>${BOSSES[id].name}</b>`; s.textContent = BOSSES[id].note; b.append(s);
  b.onclick = async () => {
    b.blur(); waitFor(missing(id) ? id : null); if (b.getAttribute('aria-busy')) return;
    if (missing(id)) {
      b.setAttribute('aria-busy', 'true'); s.textContent = 'Wczytywanie…';
      try { await szykuj.teraz(id); } catch (e) { console.error(`${BOSSES[id].name} się nie wczytał`, e); s.textContent = 'Nie wczytał się, kliknij jeszcze raz'; b.removeAttribute('aria-busy'); if (want === id) waitFor(null); return; }
      s.textContent = BOSSES[id].note; b.removeAttribute('aria-busy');
      if (want !== id) return;
      waitFor(null);
    }
    leaveResult(); G.setBoss(id); setState('menu'); G.hud.show(false); intro();
  };
  bosses.append(b);
}
/** Wyjście z ekranu wyniku: fanfara i to, co zostało z walki, gasną w niecałe pół sekundy. */
function leaveResult() { if (G.state === 'won' || G.state === 'lost') cutAudio(.08); }
/** Z ekranu końcowego do menu z zaklęciami: to samo, co kliknięcie bossa, z którym była walka. */
const backToMenu = toMenu.onclick = () => { toMenu.blur(); bosses.querySelector('[aria-pressed="true"]').click(); };
/** „Zacznij od nowa” i „Wyjdź do menu” w pauzie. Oba stawiają bossa od zera (setBoss), więc znikają też jego powidoki i cienie. Kasują walkę, więc pierwsze kliknięcie tylko pyta, a klikanie z rozpędu i trzymany klawisz się nie liczą. */
const quit = {
  list: [['od-nowa', 'Zacznij od nowa', 'Na pewno od nowa?', () => { G.setBoss(G.bossId); enter(); }], ['wyjdz', 'Wyjdź do menu', 'Na pewno wyjść?', () => backToMenu()]].map(([id, text, ask, go]) => ({ el: document.getElementById(id), text, ask, go })),
  asked: null, at: 0,
  ask(b) { this.asked = b; for (const o of this.list) { o.el.textContent = o === b ? o.ask : o.text; o.el.classList.toggle('pewne', o === b); } },
  show(on) { this.ask(null); for (const o of this.list) o.el.hidden = !on; },
};
for (const b of quit.list) {
  b.el.onkeydown = (e) => { if (e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) e.preventDefault(); };
  b.el.onclick = (e) => {
    if (e.detail) b.el.blur(); // po myszy nic nie zostaje zaznaczone, więc Enter i spacja nie potwierdzą
    const now = performance.now(), calm = now - Math.max(quit.at, pausedAt) > AGAIN; quit.at = now;
    if (!calm) return;
    if (quit.asked !== b) { quit.ask(b); return; }
    b.el.blur(); cutAudio(); b.go();
  };
}
const intro = () => menu('CAPITAL SIN', BOSSES[G.bossId].text, 'Walcz');

function reset() {
  slowT = 0; snap = true; G.camFlip = 0;
  G.finale.stop(); G.ult.reset(); G.shards.reset(); G.fx.clear(); G.arena.reset(); G.orbs.clear(); G.hud.clear();
  G.spells.reset(); G.player.reset(); G.boss.reset();
  const own = Object.values(made).map((b) => b.trail?.mesh); // smugi (smuga.js) przerwanych rzutów i cięć nie mają już kto zdjąć; smuga broni bossa zostaje
  for (const o of [...scene.children]) if (o.material?.uniforms?.uLo && !own.includes(o)) scene.remove(o);
  camera.fov = 65; camera.updateProjectionMatrix(); G.yaw = 0; G.pitch = 0; G.endT = 0; G.fightT = 0; G.score.reset();
}

startBtn.addEventListener('click', (e) => {
  e.currentTarget.blur();
  initAudio();
  leaveResult(); if (G.state !== 'paused') { if (G.trening.on) G.trening.restart(); else reset(); }
  enter();
});
function enter() { G.hud.menu(null); G.hud.show(true); setState('playing'); G.input.lock(); }

const follow = new THREE.Vector3(); // kamera płynie za magiem, zamiast być do niego przyklejona
let snap = true, kickF = 0, kickR = 0; G.camKick = (fov, roll = 0) => { kickF = THREE.MathUtils.clamp(kickF + fov, -7, 7); kickR = THREE.MathUtils.clamp(kickR + roll, -.02, .02); }; // krótkie pchnięcie kamery przy mocnym ciosie: kąt widzenia i lekki przechył, wraca samo
let camDt = 1 / 60; // camDt: prawdziwy czas klatki, bez zwolnień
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
  const sh = G.fx.trauma ** 2, flip = G.camFlip > 0 ? (G.camFlip = Math.max(0, G.camFlip - dt / .55)) : 0; // po przejściu przez taflę świat obraca się z głowy do pionu
  camera.rotation.set(
    pitch + Math.sin(time * 61) * .022 * sh,
    yaw + Math.sin(time * 53 + 2) * .022 * sh,
    Math.sin(time * 47 + 4) * .03 * sh + kickR + Math.PI * flip * flip * (3 - 2 * flip));
  const fov = 65 + (player.dashT > 0 ? 8 : 0) + (player.dive && !player.dive.crossed && player.dive.go ? 14 : 0) + flip * 22 + kickF; kickF *= Math.exp(-9 * camDt); kickR *= Math.exp(-8 * camDt);
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * (1 - .8 ** (camDt * 60)); camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}

function updateAim() {
  const { aim, boss, player } = G, o = camera.position;
  // promień ze środka ekranu: najpierw boss, potem ziemia
  const enter = boss.hp > 0 ? boss.rayHit(o, dir) : -1, r2 = boss.radius ** 2; // ciało bossa od stóp do głowy
  aim.onBoss = enter >= 0;
  aim.onFake = boss.copies.find((c) => { toBoss.copy(c.center).sub(o); const d = toBoss.dot(dir); return d > 0 && toBoss.lengthSq() - d * d < r2; }); // podróbki wyglądają w celowniku jak on
  const tGround = dir.y < -.01 ? -o.y / dir.y : Infinity;
  if (aim.onBoss) {
    aim.point.copy(o).addScaledVector(dir, Math.max(8, enter));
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
  if (G.player.hp <= 0 && !silent && !G.ult.active && !G.finale.on) { strayShots(dt); if (G.state !== 'playing') G.orbs.draw(dt); } // po porażce odbite kule dolatują
  G.arena.animate(dt); G.ult.chains.update(dt);
  G.spells.ogien.draw(G.spells.bolts, dt, G.spells.charging ? G.spells.charge : 0);
  G.fx.update(dt);
  world.update(dt, G.time, G.boss);
  G.hud.update(dt);
  G.input.endFrame();
}

/** Mag nie żyje, a zaklęcia się nie liczą: wystrzelone pociski dolatują bez obrażeń, włócznie w locie rozpadają się. */
function strayShots(dt) {
  const { spells, boss } = G;
  for (const l of [...spells.lances]) if (l.state === 'fly' || l.state === 'back') spells.crumble(l);
  for (let i = spells.bolts.length - 1; i >= 0; i--) {
    const b = spells.bolts[i], p = b.m.position; p.addScaledVector(b.v, dt); b.life -= dt;
    const hit = p.y < 0 || boss.hits(p);
    if (hit) spells.ogien.trafienie(b, p.y < 0);
    if (hit || b.life <= 0) spells.bolts.splice(i, 1);
  }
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
    fx.burst(player.center, { n: 90, color: [1.3, .75, 3.2], speed: 12, life: 1.4 }); fx.burst(player.head.getWorldPosition(player.center.clone()), { n: 60, color: [2.4, 1.7, 3.6], speed: 4, up: 8, size: .4, life: 1.3 }); // ogień ucieka z kołnierza w górę
    play('lose'); play('crack');
  }
  if ((G.endT += dt) < 1.8) return;
  setState('lost');
  const [title, text] = BOSSES[G.bossId].lost(Math.min(3, Math.max(1, boss.phase)), Math.ceil(boss.hp / boss.maxHp * 100)); menu(title, text, 'Spróbuj ponownie');
  G.score.show(false, G.bossId, G.finalT);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.04, Math.max(0, (now - last) / 1000));
  last = now; camDt = dt;
  slowT -= dt;
  G.trening.tick(dt);
  step((slowT > 0 ? dt * .12 : dt) * (G.trening.on ? G.trening.set.speed : 1));
  const paused = G.state === 'paused'; // pauza zatrzymuje dźwięk w miejscu (setState)
  if (!paused) setScore(G.boss.score, G.boss.hush > 0 || G.boss.held);
  if (!paused) updateMusic(G.state === 'playing' && G.boss.hp > 0 && G.player.hp > 0 ? G.boss.phase : 0, G.boss.stunned && !G.ult.chains.pinned || !!G.spells.silence, G.ult, G.finale.on ? G.finale.part : '', !!G.spells.silence);
  if (!paused) dzwiekZaklec(G);
  world.render();
  szykuj.krok();
}

G.step = step; G.reset = reset;
window.__game = G; // do testów z konsoli
G.equip(loadout());
G.trening = { on: false, menu() {}, build() {}, tick() {} }; // w samej grze treningu nie ma
const picker = new Picker(G, document.getElementById('wybor'));
let saved = null; try { saved = localStorage.getItem('boss'); } catch { /* jw. */ }
if (!BOSSES[saved]) saved = 'malgor';
await need(saved).catch((e) => { console.error('Boss się nie wczytał', e); saved = 'malgor'; }); // bez jego modeli gra rusza z Malgorem
gotowe.add(saved); // pierwszy boss buduje się od razu, pod ekranem wczytywania
G.kartka = kartka(G, { picker, settings, BOSSES });
G.setBoss(saved); await world.podloga(THEME(saved)).ready; intro();
requestAnimationFrame(frame);
prefetchDyrygent(); prefetchKrol();
