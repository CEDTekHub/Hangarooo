import { canInstall, install } from './install.js';
import { $, $$, node, button, iconButton, dialog, settingsDialog, toggleFullscreen, prefs } from './core.js';
import { crewSvg } from './characters.js';
import { WORLDS, WORLD_IDS, setWorld } from './worlds.js';
import { logo } from './logo.js';
import { maker } from './brand.js';
import { live, langTabs } from './zh.js';
import { audio } from './audio.js';
import { voice } from './voice.js';
import { travel, wipe, sparkle } from './fx.js';
import { scan } from './scan.js';

const CAST = [['koala', 'happy', 'headphones', '#2d7de0'], ['dingo', 'victory', 'explorer', '#d63a56'], ['roo', 'victory', 'crown', '#8557d6'], ['turtle', 'happy', 'none', '#dc9a06'], ['cockatoo', 'victory', 'none', '#0f98a6']];
const tide = (cls, fill) => `<svg class="tide ${cls}" viewBox="0 0 2000 200" preserveAspectRatio="none"><path d="M0 60C125 20 375 100 500 60S875 20 1000 60S1375 100 1500 60S1875 20 2000 60V200H0z" fill="${fill}"/>${cls ? '' : '<path d="M0 60C125 20 375 100 500 60S875 20 1000 60S1375 100 1500 60S1875 20 2000 60" fill="none" stroke="#fff" stroke-width="4" opacity=".85"/>'}</svg>`;
const world = WORLDS[prefs.get('world')] ? prefs.get('world') : 'reef'; setWorld(world);
const letter = () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabdeghkmnpqrty'[Math.floor(Math.random() * 40)];

$('#app').replaceChildren(node(`<div class="hero">
  <div class="top"><span class="net" role="status">Checking connection</span><div class="worldpick" role="group" aria-label="Choose a world">${WORLD_IDS.map(id => `<button type="button" data-w="${id}" style="background-image:url(assets/worlds/${id}.webp)" title="${WORLDS[id].name}" aria-label="${WORLDS[id].name}" aria-pressed="${id === world}"></button>`).join('')}</div>${langTabs()}${iconButton('gear', 'Settings', 'data-settings')}${iconButton('full', 'Full screen', 'data-full')}</div>
  <div class="beams" aria-hidden="true"><i></i><i></i><i></i></div><div class="runway" aria-hidden="true"></div>
  <div class="stage"><h1 class="marquee" aria-label="Hangaroo"><span class="crowd">${CAST.map(([k, p, h, c], i) => `<span data-star="${i}" style="--i:${i};--team:${c}"><i>${crewSvg(k, p, h)}</i></span>`).join('')}</span><span class="plaque" style="display:block"><svg width="0" height="0" style="position:absolute"><defs><linearGradient id="tidefill"><stop offset="0" stop-color="#3b2bd0"/><stop offset=".25" stop-color="#b13fd8"/><stop offset=".5" stop-color="#2a6cf0"/><stop offset=".75" stop-color="#12b6b0"/><stop offset="1" stop-color="#3b2bd0"/></linearGradient></defs></svg>${tide('b', 'url(#tidefill)')}${tide('', 'url(#tidefill)')}<i class="gloss"></i>${logo('hero')}</span>${maker}</h1>
    <p class="tagline">${live('Five teams, one hidden word. Guess the letters and race across the bridge.')}</p>
    <form class="joinbar glass"><input name="code" maxlength="8" placeholder="Room code" aria-label="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false">${button('qr', 'Scan', 'data-scan')}<button class="btn go">Join a game</button></form>
    <nav class="gates"><a class="btn" href="teacher.html">Teacher mode</a><a class="btn plain" href="projection.html">Classroom projection</a>${button('help', 'How to play', 'data-how', 'plain')}${canInstall() ? button('down', 'Install app', 'data-install', 'plain') : ''}</nav>
    <p class="foot">No class with you? <a data-go href="teacher.html?demo=1">Open the demonstration</a>, played by computer teams on this device.</p><p class="fine"><span>\u00a9 2026 CedTEKHub</span><a href="check.html">Connection check</a><a href="about.html#privacy">Privacy</a><a href="about.html#copyright">Copyright</a><a href="about.html#creator">Creator</a></p></div>
  <div class="bubbles" aria-hidden="true">${Array.from({ length: 11 }, (_, i) => `<button type="button" tabindex="-1" class="bubble" data-n="${i}" style="--x:${4 + i * 9.2}%;--y:${[12, 2, 15, 3, 5, 0, 6, 1, 8, 3, 13][i]};--s:clamp(44px,${[7, 5.4, 6.4, 5, 7, 5.6, 6.6, 5, 6.8, 5.4, 6.8][i]}vw,6rem);--d:${(i * .73).toFixed(2)}">${letter()}</button>`).join('')}</div></div>`));

const join = code => travel(`student.html${code ? `?room=${encodeURIComponent(code)}` : ''}`);
$('.joinbar').onsubmit = e => { e.preventDefault(); join(e.target.code.value.trim().toUpperCase()); };
document.addEventListener('click', async e => {
  const h = s => e.target.closest(s), w = h('[data-w]'), b = h('.bubble');
  if (h('[data-settings]')) settingsDialog(); if (h('[data-full]')) toggleFullscreen();
  if (h('[data-install]')) install();
  if (h('[data-scan]')) { const c = await scan(); if (c) join(c); }
  if (w) { const id = w.dataset.w; prefs.set('world', id); $$('[data-w]').forEach(x => x.setAttribute('aria-pressed', x === w)); wipe(() => setWorld(id)); }
  if (b && !b.classList.contains('popped')) { audio.play('bubble', +b.dataset.n); b.classList.add('popped'); setTimeout(() => { b.textContent = letter(); b.classList.remove('popped'); }, 1400); }
  if (h('[data-how]')) dialog({ title: 'How to play', wide: true, body: `${langTabs()}<ol class="steps"><li>${live('Your teacher opens a room. Scan the picture code or type the room code.')}</li><li>${live('Pick your team and dress your character. One device plays for each team.')}</li><li>${live('Read the clue, talk it over, then tap a letter. Every place it appears is filled in.')}</li><li>${live('Right letters carry you along the bridge. Wrong ones make the wind blow, and one lantern goes dim.')}</li><li>${live('Stuck? A hint fills in one letter but costs a few points.')}</li><li>${live('Finish the word to reach the flag, and watch the live ranking!')}</li></ol>` });
});
addEventListener('pointerdown', () => { audio.music(true); setTimeout(() => audio.play('welcome'), 30); setTimeout(() => voice.say('Welcome to Hangaroo!'), 900); }, { once: true });

/* ---- the show: something small happens every few seconds, never the same thing twice in a row ---- */
const still = () => document.hidden || document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches || !!document.querySelector('dialog[open],.flood');
const board = $('.marquee'), cast = $$('[data-star]'), letters = $$('.marquee .lt');
const jump = (el, high = 26, ms = 620, delay = 0) => el?.animate([{ transform: 'none' }, { transform: 'scale(1.1,.86)', offset: .16 }, { transform: `translateY(-${high}%) scale(.95,1.08)`, offset: .48 }, { transform: 'scale(1.08,.9)', offset: .82 }, { transform: 'none' }], { duration: ms, delay, easing: 'ease-in-out' });
const acts = [
  () => cast.forEach((c, i) => jump(c.firstElementChild, 30, 640, i * 110)),
  () => letters.forEach((l, i) => l.animate([{ transform: 'none' }, { transform: 'translateY(-16px) rotate(-5deg) scale(1.08)', offset: .4 }, { transform: 'none' }], { duration: 560, delay: i * 75, easing: 'ease-in-out' })),
  () => sparkle(board.querySelector('.plaque').getBoundingClientRect(), { ms: 1600, burst: 18, rate: 40 }),
  () => { const lane = $('.runway'); if (lane.children.length) return; const fam = [['roo', 'explorer', 1], ['roo', 'none', .62]]; fam.forEach(([k, h, z], i) => { const r = node(`<span style="--z:${z}"><i>${crewSvg(k, 'happy', h)}</i></span>`); lane.append(r); const ms = 8200; r.animate([{ transform: 'translateX(-30vw)' }, { transform: 'translateX(115vw)' }], { duration: ms, delay: i * 520, fill: 'both' }).onfinish = () => r.remove(); r.firstElementChild.animate([{ transform: 'scale(1.1,.86)' }, { transform: 'translateY(-46%) rotate(-5deg) scale(.95,1.07)', offset: .5 }, { transform: 'scale(1.1,.86)' }], { duration: ms / 13, delay: i * 520, iterations: 14, easing: 'cubic-bezier(.4,0,.6,1)' }); }); }
];
let turn = 0; if (!still()) setTimeout(() => sparkle(board.querySelector('.plaque').getBoundingClientRect(), { ms: 1500, burst: 60 }), 760);
setTimeout(function show() { if (!still()) acts[turn++ % acts.length](); setTimeout(show, 3600); }, 3400);
$('.crowd').addEventListener('click', e => { const c = e.target.closest('[data-star]'); if (!c) return; jump(c.firstElementChild, 42, 700); audio.play('bubble', +c.dataset.star * 2); });
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || still()) return; board.style.setProperty('--rx', `${(.5 - e.clientY / innerHeight) * 5}deg`); board.style.setProperty('--ry', `${(e.clientX / innerWidth - .5) * 7}deg`); }, { passive: true });

const net = $('.net'), show = (cls, text) => { net.className = `net ${cls}`; net.textContent = text; };
import('./backend.js').then(m => m.connect('status')).then(b => b.onOnline(on => { if (on) show('up', b.local ? 'Ready to play' : b.emulated ? 'Connected to local test server' : 'Connected'); else setTimeout(() => !b.online && show('down', 'Not connected'), 2500); }), () => show('down', 'Not connected'));
