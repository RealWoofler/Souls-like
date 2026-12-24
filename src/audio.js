import { initMusic, stopMusic } from './music.js?v=8f37c416';

// Efekty to nagrania z dzwieki/gra, złożone skryptem dzwieki/miksuj.py. Muzykę gra osobno music.js.
let ctx = null, bus;
const level = { music: 1, fx: 1 }, knob = {}; // głośność z ustawień; 1 to gra bez żadnej zmiany
/** Głośność muzyki ('music') albo efektów ('fx'), działa od razu. */
export function setVolume(k, v) { level[k] = v; knob[k]?.gain.setTargetAtTime(v, ctx.currentTime, .015); }

/** nazwa: [ile wersji, głośność, rozrzut wysokości] */
const SOUNDS = {
  // mag
  bolt: [3, .30, .06], hit: [3, .60, .08], jump: [1, .28, .06], dash: [1, .62, .04], ready: [1, .70], perfect: [1, .62, .03], shield: [1, .5, .03],
  parry: [1, .95, .03], hurt: [2, .85, .05], deny: [1, .4], shard: [1, .42],
  // zaklęcia
  lightning: [2, .85, .05], zap: [3, .36, .08], hole: [1, .8], fall: [1, .6, .04], boom: [3, .9, .06], ignite: [1, .6, .06], combine: [1, 1],
  silence: [1, .95], heart: [1, 1.5], spear: [3, .5, .05], spearin: [2, .6, .07], tear: [1, 1.05, .04], double: [1, .8, .05], pact: [1, 1],
  // Malgor
  roar: [3, .95, .05], charge: [3, 1.05, .05], laser: [1, .62], orb: [3, .26, .07], thud: [3, .8, .07], steal: [1, .75], stagger: [1, 1], cue: [1, .62],
  crack: [3, .6, .07], crumble: [1, .75, .05],
  // cięcie i łańcuchy
  slash: [1, .75, .06], carve: [3, .9, .05], star: [1, .7], draw: [1, .75], lunge: [1, .95], baton: [3, .85, .05], whoosh: [1, .8], sever: [1, 1.5], rip: [1, 1.25, .04], skid: [1, .7], plunge: [1, .8],
  chain: [3, .55, .07], bind: [1, .6, .06], snap: [1, .75, .05],
  // Zatopiony Król: woda, zbroja, szkło tafli, płyty, glewia, głos, dzwon wyroków; ostrze maga i odbicie
  splash: [2, .8, .05], drip: [3, .45, .08], kroki: [3, .75, .05], pancerz: [2, .4, .06], glewia: [2, .85, .05], szklo: [2, .7, .05], pekniecie: [3, .8, .07], kielich: [3, 1.1], krysztal: [1, .65],
  plyta: [3, .7, .06], swist: [2, .6, .07], krol: [2, .9, .03], dzwon: [1, .85], strumien: [1, .8], miecz: [3, .5, .06], ostrze: [3, .55, .07], zgrzyt: [2, .75, .05], tarcza: [1, .5, .03], odbicie: [1, .95, .03],
  // wielkie chwile
  ultready: [1, .75], ultcharge: [1, .9], impact: [1, 1.15], win: [1, .8], lose: [1, .85],
};
const RATES = { kielich: (i = 0) => [1, 1.06, 1.12, 1.19, 1.26, 1.33, 1.41][i] ?? 1, heart: (k = 0) => 1 + .14 * k, shard: (i = 1) => .84 + .06 * Math.min(8, i), star: (i = 0) => [.94, 1, .94, 1.12, 1.06, 1.2][i] ?? 1 }; // seria odłamków i kolejne kaźnie pną się w górę
/** Wyrównanie wersji: nagrania tego samego dźwięku różnią się głośnością do 5,6 dB, więc każde ma mnożnik do ich średniej (zmierzone filtrem słuchu, najgłośniejsze 0,1 s). */
const EVEN = {
  hit: [1.10, 1.02, .89], hurt: [.90, 1.11], lightning: [1.13, .89], zap: [.84, 1.25, .96], boom: [.90, 1.02, 1.08], charge: [.89, 1.16, .97], roar: [1.19, 1.04, .81],
  thud: [1.12, .86, 1.04], crack: [.76, 1.46, .90], chain: [.85, 1.29, .91], drip: [.92, 1.19, .91], kielich: [1.09, .90, 1.02], krol: [.90, 1.11],
};
const GAP = .035, VOICES = 4; // ten sam dźwięk nie odpala się dwa razy naraz i nie tworzy ściany hałasu

// pliki ściągają się od razu, a rozpakowują, gdy przeglądarka pozwoli na dźwięk
const files = Object.fromEntries(Object.entries(SOUNDS).map(([name, [n]]) => [name, Array.from({ length: n }, (_, i) => fetch(`./dzwieki/gra/${name}${i + 1}.ogg?v=8f37c416`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch((e) => { console.warn('Brak dźwięku', name, e); return null; }))]));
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
  limit.connect(knob.fx); initMusic(ctx, knob.music);
  for (const name in files) {
    bank[name] = []; state[name] = { last: -1, at: -1, on: [] };
    for (const [i, f] of files[name].entries()) f.then((b) => b && ctx.decodeAudioData(b)).then((b) => { if (b) { b.even = EVEN[name]?.[i] ?? 1; bank[name].push(b); } }).catch((e) => console.warn('Zły dźwięk', name, e));
  }
}

let muted = false, rumble = null; // rumble: ostatni grzmot żyrandola

/** Upadek żyrandola: niski grzmot opadający w głąb i krótki, fałszywy akord organów (małe sekundy i tryton), który gaśnie. Syntezowany na miejscu. */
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

export function play(name, arg) {
  if (muted || !ctx || ctx.state !== 'running') return;
  if (!SOUNDS[name]) { console.warn('Nie ma dźwięku', name); return; } // literówka w nazwie nie może zatrzymać gry
  const set = bank[name], s = state[name], now = ctx.currentTime, [, vol, spread = 0] = SOUNDS[name];
  if (!set.length || now - s.at < GAP) return;
  // nigdy dwa razy z rzędu ta sama wersja
  let i = Math.floor(Math.random() * set.length); if (i === s.last && set.length > 1) i = (i + 1) % set.length;
  s.last = i; s.at = now;
  if (s.on.length >= VOICES) { const old = s.on.shift(); old.g.gain.setTargetAtTime(0, now, .03); old.src.stop(now + .15); }
  const src = ctx.createBufferSource(), g = ctx.createGain(), voice = { src, g, s };
  src.buffer = set[i]; src.playbackRate.value = (RATES[name]?.(arg) ?? 1) * (1 + (Math.random() * 2 - 1) * spread); g.gain.value = vol * set[i].even;
  src.connect(g); g.connect(bus); src.start(); s.on.push(voice);
  src.onended = () => { const k = s.on.indexOf(voice); if (k >= 0) s.on.splice(k, 1); };
  return voice;
}

/** Ucisza jeden dźwięk oddany przez play: gaśnie w ok. 0,15 s, więc bez trzasku. Dźwięku, który już wybrzmiał albo został ucięty przez cutAudio, nie rusza. */
export function hush(voice, fade = .04) { const k = voice ? voice.s.on.indexOf(voice) : -1; if (k < 0) return; voice.s.on.splice(k, 1); const now = ctx.currentTime; voice.g.gain.setTargetAtTime(0, now, fade); voice.src.stop(now + fade * 7); }

/** Do testów i strony z odsłuchem. */
export const audio = { SOUNDS, bank, get ctx() { return ctx; }, get bus() { return bus; } };
