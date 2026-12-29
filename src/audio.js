import { initMusic, stopMusic } from './music.js?v=cb0275b6';

// Efekty to nagrania z dzwieki/gra, złożone skryptem dzwieki/miksuj.py. Muzykę gra osobno music.js.
let ctx = null, bus, swiat, brud; // swiat: wszystko poza dźwiękami Cięcia Ciszy, które wtedy grają same
const level = { music: 1, fx: 1 }, knob = {}; // głośność z ustawień; 1 to gra bez żadnej zmiany
/** Głośność muzyki ('music') albo efektów ('fx'), działa od razu. */
export function setVolume(k, v) { level[k] = v; knob[k]?.gain.setTargetAtTime(v, ctx.currentTime, .015); }

/** nazwa: [ile wersji, głośność, rozrzut wysokości] */
const SOUNDS = {
  // mag
  bolt: [6, .32, .06], hit: [6, .42, .07], jump: [1, .28, .06], dash: [1, .62, .04], ready: [1, .70], perfect: [1, .62, .03], shield: [1, .5, .03],
  parry: [1, .95, .03], hurt: [2, .85, .05], deny: [1, .4], shard: [1, .42],
  // ogień maga (dzwieki/ogien.py), wszystkie nagrania równie głośne: naładowane strzały, ich trafienie, pełne naładowanie, zryw
  naboj: [3, .5, .05], ciezki: [3, .95, .04], trafc: [3, .75, .05], gotowe: [2, .85], zryw: [4, .62, .04],
  // ostrze: c1 do c4 to zamachy combo, a final jego uderzenie; dalej ruchy, techniki Q/E/R i trafienia (cios, a lekkie dodatkowe to zar)
  c1: [3, .8, .03], c2: [3, .78, .03], c3: [3, .88, .03], c4: [2, .75], final: [3, 1.25, .03], wzlot: [2, .85, .03], lot1: [2, .7, .04], lot2: [2, .75, .04], lot3: [2, .5, .04], obrot: [5, .55, .06], spad: [2, .7, .04], wbicie: [3, 1.1, .04],
  pchn: [6, .38, .07], gradk: [2, .9, .03], doskok: [2, .88, .03], zrywc: [2, .85, .03], wybicie: [2, .8, .03], wybicieZ: [2, .9], idealne: [2, 1.25], kontra: [2, .95], kontrah: [2, 1.15], ostrzy: [2, .42, .04],
  widma: [2, .82, .03], widmo: [4, .5, .06], wir: [1, .6], przeb: [2, .95, .02], rozcie: [4, .65, .06], slup: [4, .6, .07], cios: [5, .75, .06], zar: [5, .36, .08],
  // zaklęcia
  lightning: [2, .85, .05], zap: [3, .36, .08], hole: [1, .8], fall: [1, .6, .04], boom: [3, .9, .06], ignite: [1, .6, .06], combine: [1, 1],
  silence: [1, .95], heart: [1, 1.5], spear: [3, .5, .05], spearin: [2, .6, .07], tear: [1, 1.05, .04], double: [1, .8, .05], pact: [1, 1],
  // zaklęcia maga i ich połączenia (dzwieki/czary.py); wersje kradzione przez Malgora grają powyższymi. Nazwy na „t” (kosct, stost ...) to pętle: trwa()
  niebo: [3, 1.45, .03], niebop: [4, .75, .04], iskra: [6, .2, .1], slonce: [2, .95, .02], sloncu: [3, 1.8, .03], ciszas: [1, .75], ciszac: [2, .95, .02], ciszau: [2, 1.55, .02], ciszaw: [1, .4],
  koscr: [4, .42, .06], koscw: [5, .68, .06], kosct: [1, 1], koscg: [1, 1], koscz: [2, 1.25, .03], kosck: [2, .4, .06], sob: [2, .95, .03], sobc: [3, .95, .03], sobl: [1, .7, .03], sobu: [2, 1.25, .03],
  burzas: [1, 1.4], burzah: [4, .55, .06], burzaf: [1, 1.6], stoss: [1, 1.35], stost: [1, 1], stosf: [1, 1.6], wirogs: [1, 1.45], wirogt: [1, .8], cburzas: [1, 1.45], cburzaz: [5, .5, .05], cburzat: [1, 1],
  wirks: [1, 1.3], wirkc: [5, .6, .05], wirkt: [1, 1], blizs: [1, 1.2], blizt: [1, 1], blizf: [1, 1.65],
  // Malgor
  roar: [3, .95, .05], charge: [3, 1.05, .05], laser: [1, .62], orb: [3, .26, .07], thud: [3, .8, .07], steal: [1, .75], stagger: [1, 1], cue: [1, .62],
  crack: [3, .6, .07], crumble: [1, .75, .05],
  // cięcie i łańcuchy
  slash: [1, .75, .06], carve: [3, .9, .05], star: [1, .7], draw: [1, .75], lunge: [1, .95], baton: [3, .85, .05], whoosh: [1, .8], sever: [1, 1.5], rip: [1, 1.25, .04], skid: [1, .7], plunge: [1, .8],
  chain: [3, .55, .07], bind: [1, .6, .06], snap: [1, .75, .05],
  // Zatopiony Król: woda, zbroja, szkło tafli, płyty, glewia, głos, dzwon wyroków; ostrze maga i odbicie
  splash: [2, .8, .05], drip: [3, .45, .08], kroki: [3, .75, .05], pancerz: [2, .4, .06], glewia: [2, .85, .05], szklo: [2, .7, .05], pekniecie: [3, .8, .07], kielich: [3, 1.1], krysztal: [1, .65],
  plyta: [3, .7, .06], swist: [2, .6, .07], krol: [2, .9, .03], dzwon: [1, .85], strumien: [1, .8], miecz: [3, .5, .06], ostrze: [3, .55, .07], zgrzyt: [2, .75, .05], tarcza: [1, .5, .03], odbicie: [1, .95, .03],
  // Bezcielesny (dzwieki/bezcielesny.py), wszystkie nagrania równie głośne
  mgwd: [4, .5], mgzam: [3, .62], mgcel: [2, .5], mggil: [3, .72], mgkal: [3, .6], mgplet: [4, .7], mgszp: [4, .85, .04], mgpch: [4, .9, .04], mgrzut: [3, .6, .05], mgdlon: [3, 1.2, .03], mglap: [3, .95, .04], mgpal: [3, .75, .04], mgwbi: [2, .85, .04], mgobr: [4, .7, .04],
  mgost: [3, 1.1, .03], mgskok: [3, 1, .03], mgtep: [4, .62, .03], mgdos: [3, .45, .05], mgzni: [3, .65, .04], mgwyr: [3, .6, .04], mgsunt: [1, .5], mgroz: [1, .85], mgzbi: [1, .75], mgwst: [2, 1.1, .03], mgprom: [2, 1.05, .03], mgwyb: [3, 1.15, .03], mgpromt: [1, 1], mgkon: [2, 1.15, .03],
  mgtwarz: [1, .95], mgpatrz: [2, 1.2, .02], mgsplit: [2, .85, .03], mgspad: [4, 1, .04], mgpus: [2, .5, .05], mghuk: [3, .55, .05], mgpek: [2, 1, .04], mgcien: [3, .75, .03], mgkont: [3, .6, .02], mgogl: [2, 1.15], mgdysz: [1, .6], mgkoniec: [1, 1.2], mgzabr: [1, 1.15], mgszarp: [3, 1, .03], mgzryw: [1, 1.15], mgolb: [1, 1.2], mgpeln: [1, 1.3], mgzac: [1, 1], mgciec: [3, 1, .03], mgpelz: [1, 1.35], mgoczy: [1, 1.1], mgost2: [1, .9],
  // Odroczony wyrok: wyroknac z numerem nacięcia (1-10, każde wyżej), wyrokmlot w chwili uderzenia o posadzkę, wyrokfinal z liczbą nacięć (tyle ran co 0,035 s, tym mocniej), wyrokslad z numerem (od 0) przy każdym pęknięciu śladu u Malgora
  // Ostatnie słowo: slowocisza na początku bezruchu, slowokrzyk gdy ogień bucha z karku, slowopudlo gdy nikt nie trafił; dwa ostatnie same ucinają ciszę
  wyroknac: [5, .42, .02], wyrokmlot: [3, 1.35, .03], wyrokfinal: [10, 1.35, .02], wyrokslad: [4, 1.1, .03], slowocisza: [2, .38], slowokrzyk: [3, 2.7, .02], slowopudlo: [2, .55, .04],
  // menu „Jedna kartka”: papier zrywany z zęba, ząb wbity w drewno, stempel z farbą; przy wyborze bossa grają po sobie jako jeden gest (0, 0,25 i 0,40 s)
  // kdarcie: odbitka starej areny drze się i spada, od chwili pęknięcia (kartka_arena.js), ok. 0,15 s po kliknięciu; leży pod zębem i stemplem
  // do walki, bardzo cicho: kstrzep to strzęp paska życia, kznak odbity znak gotowego zaklęcia
  kpapier: [4, .5, .05], kzab: [4, .55, .04], kstempel: [4, .62, .04], kdarcie: [4, .55, .04], kstrzep: [5, .09, .10], kznak: [2, .11, .05],
  // wielkie chwile
  ultready: [1, .75], ultcharge: [1, .9], impact: [1, 1.15],
  // początek super ataku (wstep.js): wbicie kostura w kamień, deski albo taflę, ogień wciągany w kark, wybuch
  swbk: [2, 1.3, .02], swbd: [2, 1.15, .02], swbw: [2, 1.15, .02], swciag: [2, .85], swybuch: [2, 1.6, .02], win: [1, .8], lose: [1, .85],
};
/** Siła uderzenia podana w play(nazwa, siła): 1 zwykłe, .5 lekkie, 1.5 mocne; zmienia i głośność, i wysokość. */
const ile10 = (n) => Math.min(10, Math.max(1, Math.round(n ?? 5))), silny = (s) => Math.min(1.6, Math.max(.3, s ?? 1)), MOC = { kstempel: silny, kzab: silny, kpapier: silny, kdarcie: silny, wyrokfinal: (n) => .62 + .042 * ile10(n) };
const WERSJA = { wyrokfinal: (n) => ile10(n) - 1 }; // nagranie wybrane wprost, a nie losowo
const RATES = { wyrokslad: (i = 0) => 1 + .03 * Math.min(8, i), wyroknac: (n) => 1 + .045 * (ile10(n ?? 1) - 1), kstempel: (s) => 1.12 - .12 * silny(s), kzab: (s) => 1.08 - .08 * silny(s), swciag: (w) => w > .3 && w < .7 ? .456 / w : 1, sobc: (n = 1) => [1, .93, .85][n - 1] ?? 1, kielich: (i = 0) => [1, 1.06, 1.12, 1.19, 1.26, 1.33, 1.41][i] ?? 1, heart: (k = 0) => 1 + .14 * k, shard: (i = 1) => .84 + .06 * Math.min(8, i), star: (i = 0) => [.94, 1, .94, 1.12, 1.06, 1.2][i] ?? 1 }; // seria odłamków i kolejne kaźnie pną się w górę
for (const [n, s] of Object.entries({ mgwd: .42, mgzam: .9, mgcel: .85, mggil: 1.1, mgkal: .86, mgplet: 1 })) RATES[n] = (w = s) => Math.min(1.8, Math.max(.6, s / w)); // zamach: tempo takie, żeby nagranie skończyło się razem z nim
/** Wyrównanie wersji: nagrania tego samego dźwięku różnią się głośnością do 5,6 dB, więc każde ma mnożnik do ich średniej (zmierzone filtrem słuchu, najgłośniejsze 0,1 s). */
const EVEN = {
  hit: [1.10, 1.02, .89], hurt: [.90, 1.11], lightning: [1.13, .89], zap: [.84, 1.25, .96], boom: [.90, 1.02, 1.08], charge: [.89, 1.16, .97], roar: [1.19, 1.04, .81],
  thud: [1.12, .86, 1.04], crack: [.76, 1.46, .90], chain: [.85, 1.29, .91], drip: [.92, 1.19, .91], kielich: [1.09, .90, 1.02], krol: [.90, 1.11],
};
const PETLA = .1, W_CISZY = new Set(['ciszas', 'ciszac', 'ciszau', 'ciszaw', 'heart']); // zapas z obu stron pętli (czary.py); dźwięki, które słychać, gdy w Cięciu Ciszy milknie świat
const GEST = ['kpapier', 'kzab', 'kstempel', 'kdarcie'], UCINA = { slowokrzyk: ['slowocisza'], slowopudlo: ['slowocisza'], kdarcie: ['kdarcie', 'kpapier'], kpapier: GEST, kzab: ['kzab'], kstempel: ['kstempel'], kstrzep: ['kstrzep'], kznak: ['kznak'] }; // nowy dźwięk menu ucina poprzedni, a nowa kartka cały poprzedni gest
const GAP = .035, VOICES = 4; // ten sam dźwięk nie odpala się dwa razy naraz i nie tworzy ściany hałasu

// Pliki ściągają się od razu, ale najwyżej LINES naraz (przy 230 naraz przeglądarce kończyło się miejsce i część przepadała), a rozpakowują, gdy przeglądarka pozwoli na dźwięk.
const LINES = 10, AGAIN = [250, 700, 1500]; // po ilu ms ponawiać nieudane pobranie; potem jeszcze raz, gdy dźwięk ma zagrać
/** Dźwięki bossów: te wybranego idą zaraz po dźwiękach maga i przycisków. */
const BOSS = {
  malgor: 'roar charge laser orb thud steal stagger cue crack crumble carve lunge rip slash snap boom lightning',
  dyrygent: 'baton charge crack dash draw lunge sever snap stagger thud whoosh boom slash carve',
  krol: 'splash drip kroki pancerz glewia szklo pekniecie krysztal plyta swist krol dzwon strumien kielich charge carve chain crumble dash draw rip skid slash snap stagger thud crack boom',
};
const MAGE = new Set('bolt hit jump ready perfect shield parry hurt deny shard naboj ciezki trafc gotowe zryw ignite odbicie tarcza zgrzyt niebo niebop iskra slonce sloncu ciszas ciszac ciszau ciszaw koscr koscw kosct koscg koscz kosck sob sobc sobl sobu burzas burzah burzaf stoss stost stosf wirogs wirogt cburzas cburzaz cburzat wirks wirkc wirkt blizs blizt blizf swbk swbd swbw swciag swybuch kpapier kzab kstempel kdarcie kstrzep kznak wyroknac wyrokmlot wyrokfinal wyrokslad slowocisza slowokrzyk slowopudlo'.split(' ')), BLADE = new Set('c1 c2 c3 c4 final wzlot lot1 lot2 lot3 obrot spad wbicie pchn gradk doskok zrywc wybicie wybicieZ idealne kontra kontrah ostrzy widma widmo wir przeb rozcie slup cios zar'.split(' '));
BOSS.mgla = Object.keys(SOUNDS).filter((n) => n.startsWith('mg')).join(' ');
for (const k in BOSS) BOSS[k] = new Set(BOSS[k].split(' '));
/** Kolejka pobrań. Działa w osobnym wątku, bo w głównym czekałaby na wczytywanie modeli; dlatego nie sięga po nic spoza siebie. send(numer, dane): udało się, bez danych: przepadło po wszystkich próbach. */
function pool(send, LINES, AGAIN) {
  const queue = []; let busy = 0;
  const load = () => {
    while (busy < LINES && queue.length) {
      const job = queue.shift(); busy++;
      fetch(job.url, { signal: AbortSignal.timeout?.(20000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((d) => send(job.id, d), () => {
        if (job.tries < AGAIN.length) setTimeout(() => { queue.unshift(job); load(); }, AGAIN[job.tries++]); else send(job.id);
      }).finally(() => { busy--; load(); });
    }
  };
  return (jobs) => { queue.push(...jobs.map((j) => ({ ...j, tries: 0 }))); load(); };
}
let id = 'malgor'; try { id = localStorage.getItem('boss') || id; } catch { /* bez zapisu też działa */ }
/** Mag i przyciski, potem wybrany boss (przy Królu także ostrze maga), na końcu reszta. */
const rank = ({ name }) => MAGE.has(name) ? 0 : BOSS[id]?.has(name) || id === 'krol' && BLADE.has(name) ? 1 : 2;
const jobs = [], lost = new Set();
const files = Object.fromEntries(Object.entries(SOUNDS).map(([name, [n]]) => [name, Array.from({ length: n }, (_, i) => new Promise((done) => jobs.push({ id: jobs.length, name, url: new URL(`./dzwieki/gra/${name}${i + 1}.ogg?v=cb0275b6`, document.baseURI).href, done })))]));
const got = (k, data) => { if (data) jobs[k].done(data); else { lost.add(k); console.warn('Brak dźwięku', jobs[k].url); } }, tell = (list) => list.map(({ id, url }) => ({ id, url }));
let ask; const here = () => { ask = pool(got, LINES, AGAIN); };
try {
  const url = URL.createObjectURL(new Blob([`const ask = (${pool})((id, data) => postMessage([id, data], data ? [data] : []), ${LINES}, ${JSON.stringify(AGAIN)}); onmessage = (e) => ask(e.data);`], { type: 'text/javascript' })), w = new Worker(url), wait = new Set(jobs.keys());
  w.onmessage = ({ data: [k, d] }) => { wait.delete(k); got(k, d); }; ask = (list) => w.postMessage(list);
  w.onerror = () => { here(); ask(tell([...wait].map((k) => jobs[k]).sort((a, b) => rank(a) - rank(b)))); wait.clear(); }; // bez wątku to samo robi strona
} catch { here(); }
ask(tell([...jobs].sort((a, b) => rank(a) - rank(b))));
/** Dźwięk miał zagrać, a jego pliku nie udało się pobrać: jeszcze jedna próba, żeby następnym razem już był. */
function retry(name) { const again = [...lost].filter((k) => jobs[k].name === name); for (const k of again) lost.delete(k); if (again.length) ask(tell(again.map((k) => jobs[k]))); }
const bank = {}, state = {};

/** Pauza: cały dźwięk staje w miejscu (także muzyka i jej rytm), a po powrocie gra dalej od tej samej chwili. */
export function pauseAudio(on) { if (!ctx) return; if (on) ctx.suspend(); else ctx.resume(); }

/** Milknie wszystko, co jeszcze wybrzmiewa, żeby nie weszło do następnej walki. fade: jak łagodnie, po pięciu takich odcinkach jest cisza. */
export function cutAudio(fade = .01) {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const s of Object.values(state)) for (const { src, g } of s.on.splice(0)) { g.gain.setTargetAtTime(0, now, fade); src.stop(now + fade * 6); }
  rumble?.gain.setTargetAtTime(0, now, fade); rumble = null; stopMusic(Math.max(.03, fade));
}

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  const vol = ctx.createGain(), limit = ctx.createDynamicsCompressor(); vol.gain.value = .45; vol.connect(ctx.destination);
  limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 5; limit.attack.value = .006; limit.release.value = .18; // początek ciosu przechodzi nietknięty
  bus = ctx.createGain(); bus.gain.value = .45; bus.connect(limit);
  for (const k in level) { knob[k] = ctx.createGain(); knob[k].gain.value = level[k]; knob[k].connect(vol); }
  limit.connect(knob.fx); initMusic(ctx, knob.music); swiat = ctx.createGain(); swiat.connect(bus);
  const ciemny = ctx.createBiquadFilter(); ciemny.type = 'lowpass'; ciemny.frequency.value = 2400; brud = ctx.createWaveShaper(); brud.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3.2) * .55); brud.connect(ciemny).connect(swiat); // zaklęcia skradzione przez Malgora
  for (const name in files) {
    bank[name] = []; state[name] = { last: -1, at: -1, on: [] };
    for (const [i, f] of files[name].entries()) f.then((b) => b && ctx.decodeAudioData(b)).then((b) => { if (b) { b.even = EVEN[name]?.[i] ?? 1; b.nr = i; bank[name].push(b); } }).catch((e) => console.warn('Zły dźwięk', name, e));
  }
}

let muted = false, rumble = null; // rumble: ostatni grzmot spadającej dłoni

/** Upadek dłoni Mistrza: niski grzmot opadający w głąb i krótki, fałszywy akord organów (małe sekundy i tryton), który gaśnie. Syntezowany na miejscu. */
export function quake() {
  if (muted || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime, out = ctx.createGain(); out.gain.value = 1; out.connect(bus); rumble = out;
  const env = (g, peak, rise, fall, at = now) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + rise); g.gain.setTargetAtTime(0, at + rise, fall); };
  // uderzenie: sinus spadający z 70 do 30 Hz, czuć go bardziej niż słychać
  const sub = ctx.createOscillator(), sg = ctx.createGain(); sub.frequency.setValueAtTime(70, now); sub.frequency.exponentialRampToValueAtTime(30, now + 1.4);
  env(sg, 1.1, .006, .55); sub.connect(sg).connect(out); sub.start(now); sub.stop(now + 3);
  // trzask deski: krótki, przytłumiony szum
  const n = ctx.createBufferSource(), buf = ctx.createBuffer(1, ctx.sampleRate * .5, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const nf = ctx.createBiquadFilter(), ng = ctx.createGain(); nf.type = 'lowpass'; nf.frequency.value = 220; n.buffer = buf; ng.gain.value = 1.6; n.connect(nf).connect(ng).connect(out); n.start(now);
  // organy: C, Cis, Fis, G w dwóch oktawach, zamykane filtrem jak piszczałki, którym ucieka powietrze
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(2400, now); lp.frequency.exponentialRampToValueAtTime(260, now + 3.2); lp.connect(out);
  for (const f of [65.41, 69.3, 92.5, 98, 130.81, 138.59]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.setValueAtTime((Math.random() - .5) * 14, now); o.detune.linearRampToValueAtTime(-60, now + 3.5); // opada, jakby organy traciły oddech
    env(g, .085, .03, 1.1); o.connect(g).connect(lp); o.start(now); o.stop(now + 5);
  }
}
/** Wycisza nowe dźwięki, np. przy przewijaniu sceny w treningu. */
export function mute(on) { muted = on; }

const NIZEJ = .74; // o tyle niżej i wolniej gra zaklęcie skradzione
/** vol: mnożnik głośności, petla: gra w kółko, aż ktoś ją uciszy (trwa), zly: wersja skradziona przez Malgora, niższa i brudniejsza. */
export function play(name, arg, { vol: k = 1, petla = false, zly = false } = {}) {
  if (muted || !ctx || ctx.state !== 'running') return;
  if (!SOUNDS[name]) { console.warn('Nie ma dźwięku', name); return; } // literówka w nazwie nie może zatrzymać gry
  if (lost.size) retry(name);
  const set = bank[name], s = state[name], now = ctx.currentTime, [, vol, spread = 0] = SOUNDS[name];
  if (!set.length || now - s.at < GAP) return;
  if (UCINA[name]) ucisz(UCINA[name], .008);
  // nigdy dwa razy z rzędu ta sama wersja
  let i = Math.floor(Math.random() * set.length); if (i === s.last && set.length > 1) i = (i + 1) % set.length; if (WERSJA[name]) i = Math.max(0, set.findIndex((b) => b.nr === WERSJA[name](arg)));
  s.last = i; s.at = now;
  if (s.on.length >= VOICES) { const old = s.on.shift(); old.g.gain.setTargetAtTime(0, now, .03); old.src.stop(now + .15); }
  const src = ctx.createBufferSource(), g = ctx.createGain(), voice = { src, g, s };
  src.buffer = set[i]; src.playbackRate.value = (RATES[name]?.(arg) ?? 1) * (1 + (Math.random() * 2 - 1) * spread) * (zly ? NIZEJ : 1); g.gain.value = petla ? 0 : vol * k * set[i].even * (MOC[name]?.(arg) ?? 1);
  src.connect(g); g.connect(zly ? brud : W_CISZY.has(name) ? bus : swiat); s.on.push(voice);
  if (petla) { const { duration: d } = src.buffer; src.loop = true; src.loopStart = PETLA; src.loopEnd = d - PETLA; src.start(0, PETLA + Math.random() * (d - 2 * PETLA)); } else src.start();
  src.onended = () => { const k = s.on.indexOf(voice); if (k >= 0) s.on.splice(k, 1); };
  return voice;
}

/** Ucisza jeden dźwięk oddany przez play: gaśnie w ok. 0,15 s, więc bez trzasku. Dźwięku, który już wybrzmiał albo został ucięty przez cutAudio, nie rusza. */
export function hush(voice, fade = .04) { const k = voice ? voice.s.on.indexOf(voice) : -1; if (k < 0) return; voice.s.on.splice(k, 1); const now = ctx.currentTime; voice.g.gain.setTargetAtTime(0, now, fade); voice.src.stop(now + fade * 7); }

const ciag = {};
/** Pętla name gra z siłą k, dopóki k > 0; wołać co klatkę. Wchodzi i gaśnie łagodnie, a po cutAudio rusza od nowa sama, jeśli nadal ma grać. */
export function trwa(name, k) {
  if (!ctx || ctx.state !== 'running') return;
  let v = ciag[name]; if (v && !v.s.on.includes(v)) v = ciag[name] = null;
  if (!(k > 0) || muted) { if (v) { hush(v, .06); ciag[name] = null; } return; }
  if (!v) { v = ciag[name] = play(name, 0, { petla: true }); if (!v) return; v.k = 0; }
  if (Math.abs(v.k - k) > .01) { v.k = k; v.g.gain.setTargetAtTime(SOUNDS[name][1] * k, ctx.currentTime, .09); }
}
/** Ucisza wszystko, co gra pod tymi nazwami. */
export function ucisz(names, fade) { for (const n of names) for (const v of [...state[n]?.on ?? []]) hush(v, fade); }
let stoi = false;
/** Cięcie Ciszy: świat milknie zupełnie, a wraca w jednej chwili, razem z ciosem. */
export function cisza(on) { if (!swiat || on === stoi) return; stoi = on; swiat.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, on ? .03 : .006); }

/** Do testów i strony z odsłuchem. */
export const audio = { SOUNDS, bank, get ctx() { return ctx; }, get bus() { return bus; } };
