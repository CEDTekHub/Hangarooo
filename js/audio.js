/**
 * Sound made live, note by note: bells, thuds, air and brass share one room echo and one limiter, so big moments
 * are full but never crackle. Nothing plays before the first tap (browser autoplay rules).
 * The recipe follows the maker's own Letter Drops and Blots Live.
 */
const read = () => { try { return JSON.parse(localStorage.getItem('hangaroo.audio')) ?? {}; } catch { return {}; } };
const PEN = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], rnd = n => Math.floor(Math.random() * n);
let ac, bus, wet, noise, music, out, talk, dip, punch;

function rig(volume) {
  const lim = ac.createDynamicsCompressor(), room = ac.createConvolver(), rg = ac.createGain(), n = Math.floor(ac.sampleRate * 1.8), b = ac.createBuffer(2, n, ac.sampleRate);
  lim.threshold.value = -13; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = .0015; lim.release.value = .18;
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * (.75 - .6 * i / n); d[i] = l * (1 - i / n) ** 2.6; } }
  room.buffer = b; rg.gain.value = .5; bus = ac.createGain(); wet = ac.createGain(); music = ac.createGain(); out = ac.createGain();
  talk = ac.createGain(); dip = ac.createGain(); punch = ac.createWaveShaper();
  // the low hits go through soft saturation: small speakers cannot play a deep note, but they can play its overtones
  punch.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.6)); punch.oversample = '2x'; punch.connect(bus);
  bus.connect(dip); music.connect(dip); dip.connect(lim); wet.connect(room).connect(rg).connect(bus); lim.connect(out); talk.connect(out); out.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; volume();
}
const amp = (t, a, d, v, w = .25, to = bus) => { const g = ac.createGain(), n = ac.currentTime + t; g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(Math.max(v, .0002), n + a); g.gain.exponentialRampToValueAtTime(.0001, n + a + d); g.connect(to); if (w && to === bus) { const s = ac.createGain(); s.gain.value = w; g.connect(s).connect(wet); } return g; };
const osc = (f, t = 0, d = .2, v = .15, { to = f, type = 'sine', a = .006, w = .25, glide = d, bus: b } = {}) => { const o = ac.createOscillator(), n = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, n); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, n + glide); o.connect(amp(t, a, d, v, w, b)); o.start(n); o.stop(n + a + d + .05); };
const bell = (f, t = 0, d = .9, v = .12, r = 3.5, w = .5) => { const c = ac.createOscillator(), m = ac.createOscillator(), k = ac.createGain(), n = ac.currentTime + t; c.frequency.value = f; m.frequency.value = f * r; k.gain.setValueAtTime(f * 1.6, n); k.gain.exponentialRampToValueAtTime(f * .01, n + d * .5); m.connect(k).connect(c.frequency); c.connect(amp(t, .003, d, v, w)); for (const o of [c, m]) { o.start(n); o.stop(n + d + .05); } };
const air = (t, d, f0, f1, v, { q = 1, type = 'bandpass', a = d * .4, w = .25 } = {}) => { const o = ac.createBufferSource(), f = ac.createBiquadFilter(), n = ac.currentTime + t; o.buffer = noise; o.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + d); o.connect(f).connect(amp(t, a, d - a, v, w)); o.start(n, Math.random()); o.stop(n + d + .05); };
const plop = (t = 0, f = 340, v = .22) => osc(f, t, .09, v, { to: f * 2.6, w: .3 }), boom = (t = 0, v = .5, f = 130) => { osc(f, t, .55, v, { to: 36, glide: .3, w: .15 }); air(t, .12, 900, 120, v * .5, { type: 'lowpass', a: .002 }); };
const brass = (t, d, L, v = .06) => L.forEach(f => [.996, 1.004].forEach(k => osc(f * k, t, d, v, { type: 'sawtooth', a: .03, w: .45 }))), run = (L, t, gap, d, v, r) => L.forEach((f, i) => bell(f, t + i * gap, d, v, r));
/* a hall of hands and voices: claps thicken and thin out, two breaths of "ahh" underneath */
const cheer = (t = 0, d = 2.2, v = 1) => { const n = Math.round(d * 34); for (let i = 0; i < n; i++) { const k = i / n; air(t + .05 + (k ** .8) * d + Math.random() * .05, .035, 1000 + rnd(1900), 850, (.07 + .1 * Math.random()) * v * Math.sin(Math.PI * Math.min(1, k * .8 + .15)), { q: 1.5, a: .0015, w: .5 }); } air(t, d, 600, 1200, .13 * v, { q: .6 }); [440, 554, 659].forEach((f, i) => osc(f, t + i * .04, d * .7, .02 * v, { to: f * 1.12, type: 'sawtooth', a: .25, w: .8 })); };
/* a drum you feel: a falling sub, a beater, a short burst of skin */
const hit = (t = 0, v = .7, f = 150) => { osc(f, t, .7, v, { to: 38, glide: .22, a: .003, w: .1, bus: punch }); osc(f * 2.3, t, .09, v * .4, { to: f, type: 'triangle', a: .002 }); air(t, .16, 2400, 180, v * .55, { type: 'lowpass', a: .001, w: .5 }); };
const roll = (t, d, v = .3) => { const n = Math.round(d * 17); for (let i = 0; i < n; i++) { const k = i / n; osc(92 + rnd(7), t + k * d, .13, v * (.25 + .75 * k), { to: 58, a: .003, w: .3, bus: punch }); air(t + k * d, .05, 1600, 500, v * .3 * k, { a: .002 }); } };
const rise = (t, d, v = .2) => { air(t, d, 300, 7000, v, { q: 1.6, a: d * .92 }); osc(130, t, .06, v * .5, { to: 780, a: d * .94, glide: d, type: 'sawtooth', w: .5 }); };
const splash = (t, v = .2, d = 1.5) => { air(t, d, 9000, 4200, v, { type: 'highpass', a: .002, w: .6 }); };
const shine = (t, n = 9, v = .05) => { for (let i = 0; i < n; i++) bell(1046.5 * 2 ** (PEN[rnd(10)] / 12), t + i * .055 + Math.random() * .03, .7, v, 2.76, .9); };

const SOUND = {
  click() { plop(0, 380, .36); osc(150, 0, .06, .3, { to: 70, a: .002, w: 0 }); bell(1174.7, .03, .22, .05); },
  key() { osc(620, 0, .07, .3, { to: 1500 }); osc(180, 0, .09, .6, { to: 70, a: .002, w: .1, bus: punch }); bell(1568, .01, .18, .07, 2, .3); air(0, .04, 5200, 2600, .22, { type: 'highpass', a: .001 }); },
  connect() { plop(0, 300, .3); hit(.02, .3, 120); run([659.25, 987.77, 1318.5], .05, .08, 1.1, .12, 2); shine(.3, 4, .03); },
  /* each right letter in a row climbs the scale, and from the third the band joins in */
  correct(n = 1) { const f = 523.25 * 2 ** (PEN[Math.min(n - 1, 10)] / 12); plop(0, 300, .28); hit(.05, .32 + Math.min(n, 6) * .05, 130); bell(f, .06, .9, .19); bell(f * 1.25, .11, .8, .1); bell(f * 1.5, .16, .8, .12); bell(f * 2, .23, 1.1, .12); if (n > 2) { splash(.06, .07, .6); brass(.07, .3, [f / 2, f * .75], .035); } if (n > 4) { hit(.23, .5); shine(.25, 7, .035); } },
  /* a soft tumble and a gust of wind, never a harsh buzzer */
  wrong() { osc(247, 0, .2, .2, { to: 196, type: 'triangle' }); osc(185, .16, .4, .24, { to: 98, type: 'triangle' }); hit(.16, .3, 95); air(.05, 1.1, 260, 1500, .24, { q: .9, a: .35, w: .5 }); air(.3, .5, 5200, 1500, .05, { a: .02 }); },
  tick(left = 5) { hit(0, .42, 105); hit(.17, .26, 95); bell(left % 2 ? 880 : 988, 0, .16, .1, 2, .1); },
  warning() { [0, .16, .32].forEach(t => bell(1046.5, t, .35, .15, 2)); hit(0, .5); hit(.32, .4); },
  whoosh() { air(0, .8, 240, 3400, .42, { q: 1.3 }); osc(90, 0, .6, .2, { to: 330, a: .25, w: .2 }); hit(.42, .3, 110); [0, 1, 2, 3].forEach(i => plop(.14 + i * .07, 260 + rnd(500), .1)); },
  start() { rise(0, .42, .24); hit(.42, 1, 200); osc(52, .42, 1, .5, { to: 34, w: .1, bus: punch }); hit(.64, .45, 160); hit(.8, .6, 170); brass(.42, .2, [196, 293.7, 392], .07); brass(.8, .9, [261.6, 392, 523.3, 659.3], .06); splash(.42, .16); splash(.8, .12); run([1046.5, 1318.5, 1568, 2093], .82, .07, 1.1, .07, 2); },
  lead() { rise(0, .22, .14); [.2, .34, .48].forEach((t, i) => { brass(t, i < 2 ? .12 : .9, i < 2 ? [392, 493.9] : [392, 523.3, 659.3, 784], .06); hit(t, i < 2 ? .35 : .65); }); splash(.48, .14); shine(.52, 8, .045); },
  complete() { hit(0, .6); run([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568], 0, .055, 1.1, .13, 2); hit(.34, .8, 180); brass(.34, 1, [261.6, 392, 523.3, 659.3], .055); splash(.34, .18); shine(.45, 12, .05); cheer(.35, 2, 1); },
  victory() { roll(0, 1.05, .34); rise(.1, .95, .16); hit(1.06, 1, 200); splash(1.06, .24, 2.2); brass(1.06, .26, [261.6, 329.6, 392, 523.3], .06); brass(1.36, .2, [293.7, 392, 493.9, 587.3], .06); hit(1.36, .5); brass(1.6, 1.9, [261.6, 392, 523.3, 659.3, 784], .06); hit(1.6, .95, 190); splash(1.6, .2, 2.4); run([783.99, 1046.5, 1318.5, 1568, 2093], 1.62, .08, 1.6, .11, 2); shine(1.9, 20, .05); cheer(1.15, 3.8, 1.25); },
  /* the first tap on the welcome page: a swell, two great drums and a five-note call with the crowd behind it */
  welcome() { rise(0, .62, .24); roll(.05, .55, .26); hit(.62, 1, 210); osc(49, .62, 1.5, .55, { to: 33, w: .1, bus: punch }); splash(.62, .22, 2.2); brass(.62, .2, [196, 293.7, 392, 493.9], .06); hit(.86, .55, 170); brass(.86, .2, [220, 329.6, 440, 554.4], .06); hit(1.1, .95, 200); brass(1.1, 1.5, [261.6, 392, 523.3, 659.3, 784], .06); splash(1.1, .18, 2); run([783.99, 1046.5, 1174.7, 1568, 2093], 1.12, .085, 1.5, .11, 2); shine(1.5, 14, .05); cheer(.9, 2.4, .8); },
  timeup() { [0, .02].forEach(t => bell(196, t, 2.2, .24, 1.41, .8)); hit(0, .7, 120); osc(392, .12, .7, .08, { to: 196, type: 'triangle' }); },
  curtain() { air(0, 1.5, 300, 1500, .3, { q: .7 }); rise(.3, 1.1, .1); [523.3, 659.3, 784, 1046.5].forEach((f, i) => bell(f, 1.1 + i * .07, 1.8, .13, 2)); splash(1.3, .14, 2); },
  place() { hit(0, .8, 170); brass(.02, .16, [392, 493.9, 587.3], .06); brass(.2, .8, [523.3, 659.3, 784], .06); hit(.2, .5, 190); splash(.2, .14); shine(.3, 8, .045); cheer(.25, 1.5, .8); },
  drum() { roll(0, 1.35, .36); rise(.2, 1.1, .09); },
  joey() { [0, .16, .32].forEach((t, i) => { osc(420 + i * 130, t, .16, .5, { to: 980 + i * 240, w: .5 }); plop(t + .1, 300 + i * 60, .36); }); bell(1318.5, .5, .9, .24, 2); bell(1760, .6, 1, .2, 2); shine(.5, 8, .07); },
  earn() { plop(0, 260, .3); rise(.02, .26, .1); hit(.28, .5, 150); run([659.25, 880, 1174.7, 1760], .28, .05, .9, .11, 2); shine(.42, 9, .045); },
  power() { hit(0, .75, 170); rise(0, .3, .18); brass(.28, .5, [392, 587.3, 784], .05); splash(.28, .13); shine(.32, 8, .05); },
  block() { hit(0, .8, 130); bell(329.6, 0, 1.4, .22, 1.41, .8); bell(987.8, .03, .8, .1, 2.76); splash(.02, .08, .7); },
  wager() { roll(0, .9, .3); hit(.92, 1, 170); bell(110, .92, 2.6, .28, 1.41, .8); brass(.92, 1.4, [146.8, 220, 293.7, 349.2], .06); splash(.92, .16, 2); },
  bet() { [0, .06, .13, .19, .27].forEach((t, i) => bell(1568 + rnd(5) * 160, t, .16, .1, 2.76, .2)); hit(.3, .55, 120); },
  open() { air(0, .3, 700, 3600, .15); osc(140, 0, .12, .25, { to: 70, w: .1 }); bell(783.99, .08, .6, .07, 2); bell(1174.7, .13, .6, .05, 2); }, bubble(n = 0) { osc(420 + n * 60, 0, .08, .24, { to: 1400 + n * 90, w: .4 }); bell(523.25 * 2 ** (PEN[n % 11] / 12), .05, .9, .13, 2); }
};
const RANK = { welcome: 5, joey: 3, click: 0, key: 0, bubble: 0, open: 0, connect: 1, whoosh: 1, tick: 1, curtain: 5, place: 5, drum: 5, bet: 2, correct: 2, wrong: 2, earn: 3, block: 3, power: 3, wager: 5, lead: 3, warning: 3, timeup: 4, start: 4, complete: 5, victory: 6 }, HOLD = { welcome: 1500, joey: 600, curtain: 900, place: 900, drum: 900, earn: 500, power: 500, block: 500, wager: 1400, warning: 400, start: 900, lead: 600, timeup: 700, complete: 1000, victory: 3400 };
/* four chords, a wandering five-note tune, and now and then something from the world itself */
const LIFE = { jungle: () => [0, .16, .3].forEach(t => osc(2100 + rnd(900), t, .07, .02, { to: 3000, w: .9 })), reef: () => [0, .1, .22].forEach(t => plop(t, 220 + rnd(260), .05)), crystal: () => bell(659 * 2 ** (PEN[rnd(9)] / 12), 0, 2.2, .035, 4.2, 1), sky: () => air(0, 1.8, 500, 1300, .05, { q: .8 }), dunes: () => { const f = 3700 + rnd(500); for (let i = 0; i < 3; i++) osc(f, i * .075, .035, .014, { w: .3 }); }, frost: () => [0, 1, 2].forEach(i => bell(1046 * 2 ** (PEN[rnd(6)] / 12), i * .2, 2, .02, 2, 1)) };

class AudioManager {
  volumes = { master: .8, music: .25, sfx: .9, voice: 1, muted: false, ...read() }; effectsAllowed = true; streak = 0;
  #until = 0; #rank = -1; #want = false; #beat = 0; #next = 0; #life = 4;
  constructor() {
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => this.#unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); }); setInterval(() => this.#tune(), 200);
  }
  get context() { return ac; } get voiceOut() { return talk; }
  /* while someone speaks, everything else steps back */
  duck(on) { if (ac && dip) dip.gain.setTargetAtTime(on ? .34 : 1, ac.currentTime, on ? .05 : .28); }
  get playing() { return !!ac && ac.state === 'running'; }
  #unlock() { const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return; try { if (!ac) { ac = new C(); rig(() => this.#apply()); } if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch { ac = null; } }
  #apply() { if (!ac) return; const v = this.volumes; out.gain.value = v.muted ? 0 : v.master * 1.18; music.gain.value = v.music * 1.6; bus.gain.value = v.sfx * 1.35; talk.gain.value = v.voice * 1.15; }
  set(key, value) { this.volumes[key] = value; try { localStorage.setItem('hangaroo.audio', JSON.stringify(this.volumes)); } catch { /* private mode */ } this.#apply(); }
  play(name, x) {
    if (!ac || ac.state !== 'running' || !this.effectsAllowed || this.volumes.muted || !SOUND[name]) return;
    const now = performance.now(); if (now < this.#until && RANK[name] < this.#rank) return;   // a tap never talks over a win
    if (name === 'correct') x ??= ++this.streak; if (name === 'wrong') this.streak = 0;
    this.#rank = RANK[name]; this.#until = now + (HOLD[name] ?? 60); SOUND[name](x);
  }
  music(on) { this.#want = on; this.#next = 0; }
  #tune() {
    if (!ac || ac.state !== 'running' || !this.#want || document.hidden || this.volumes.muted || !this.volumes.music) { this.#next = 0; return; }
    const now = ac.currentTime, L = .33; this.#next ||= now + .1;
    while (this.#next < now + .6) { const w = this.#next - now, i = this.#beat, bar = Math.floor(i / 8) % 4, root = [262, 220, 175, 196][bar], sc = [1, 1.125, 1.25, 1.5, 1.667, 2], o = { bus: music, w: 0 }; if (i % 8 === 0) { osc(root / 2, w, 1.8, .14, o); osc(root * .75, w, 1.5, .06, o); } if (i % 2 === 0 || Math.random() < .35) osc([262, 262, 349, 392][bar] * sc[[0, 2, 3, 5, 4, 3, 2, 1][(i + Math.floor(i / 32) * 3) % 8]], w, .55, .09, { ...o, type: 'triangle' }); this.#beat++; this.#next += L; }
    if ((this.#life -= .2) < 0) { this.#life = 4 + Math.random() * 6; LIFE[document.documentElement.dataset.world]?.(); }
  }
}
export const audio = new AudioManager();
