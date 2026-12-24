/**
 * The game's speaking voice: real recorded clips in standard American English (assets/voice, made by tools/voice).
 * A teacher's own words have no recording. Those are read only when this device has a natural American voice of its own;
 * a robotic one is never used, the text is simply left on the screen.
 */
import { audio } from './audio.js';
import { PACKS, CLIPS } from './voice-list.js';

const norm = t => String(t ?? '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const key = t => { let h = 2166136261; for (const c of norm(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
const packs = {}, clips = new Map(), synth = window.speechSynthesis;
const load = n => packs[n] ??= fetch(new URL(`../assets/voice/${n}.mp3`, import.meta.url)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).catch(() => { packs[n] = null; return null; });
async function clip(text) {
  const k = key(text), at = CLIPS[k]; if (!at) return null; if (clips.has(k)) return clips.get(k);
  const all = await load(PACKS[at[0]]), ac = audio.context; if (!all || !ac) return null;
  const buf = await ac.decodeAudioData(all.slice(at[1], at[1] + at[2])).catch(() => null);
  if (buf) { clips.set(k, buf); if (clips.size > 90) clips.delete(clips.keys().next().value); } return buf;
}
/* only voices known to sound like a person, and only American ones */
const NATURAL = /natural|neural|premium|enhanced|google us english/i;
const own = () => { try { return synth?.getVoices().find(v => /^en[-_]US/i.test(v.lang) && NATURAL.test(v.name)) ?? null; } catch { return null; } };
try { synth?.getVoices(); } catch { /* no speech on this device */ }

let turn = 0, rank = -1, stopNow = null;
const quiet = () => { stopNow?.(); stopNow = null; };
const speak = buf => new Promise(done => {
  const ac = audio.context, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.connect(g).connect(audio.voiceOut); s.onended = done; s.start();
  stopNow = () => { g.gain.setTargetAtTime(0, ac.currentTime, .03); try { s.stop(ac.currentTime + .15); } catch { /* already over */ } done(); };
});
const speakOwn = text => new Promise(done => { const v = own(); if (!v) return done(); const u = new SpeechSynthesisUtterance(text.replace(/_{2,}/g, ' blank ').slice(0, 300)); u.voice = v; u.lang = 'en-US'; u.rate = .95; u.volume = audio.volumes.voice * audio.volumes.master; u.onend = u.onerror = done; stopNow = () => { synth.cancel(); done(); }; synth.speak(u); setTimeout(done, 20000); });

export const voice = {
  can: text => !!norm(text) && (key(text) in CLIPS || !!own()),
  has: text => key(text) in CLIPS,
  warm() { load('core'); load('letters'); },
  /**
   * Says one line or several in a row. A more important line replaces what is being said; a less important one waits for nobody and is dropped.
   * rank: 0 small talk, 1 letters, 2 clues, 3 announcements, 4 the end of the game or a tapped button.
   */
  async say(lines, { level = 1, after = 0, asked = false } = {}) {
    const v = audio.volumes; if (!audio.playing || v.muted || !v.voice || !audio.effectsAllowed && !asked) return;
    const list = [lines].flat().filter(Boolean); if (!list.length || level < rank) return;
    const me = ++turn; quiet(); rank = level;
    try {
      const ready = list.map(t => (CLIPS[key(t)] ? clip(t) : null)); if (after) await new Promise(r => setTimeout(r, after));
      for (let i = 0; i < list.length; i++) {
        const buf = await ready[i]; if (me !== turn || !audio.playing) return;
        audio.duck(true); if (buf) await speak(buf); else if (!ready[i]) await speakOwn(list[i]); if (me !== turn) return;
        if (i < list.length - 1) await new Promise(r => setTimeout(r, 160)); if (me !== turn) return;
      }
    } finally { if (me === turn) { rank = -1; stopNow = null; audio.duck(false); } }
  },
  hush() { turn++; rank = -1; quiet(); audio.duck(false); }
};
addEventListener('pagehide', () => { try { synth?.cancel(); } catch { /* no speech */ } });
