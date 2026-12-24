/** The winners' ceremony: curtains, a moving spotlight, and the teams stepping up from last place to first. */
import { esc, teamVars } from './core.js';
import { crewSvg, lookOf } from './characters.js';
import { standings, ordinal } from './ranking.js';
import { audio } from './audio.js';
import { voice } from './voice.js';
import { burst } from './fx.js';

const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
const ORDER = [4, 2, 1, 3, 5], NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
const star = 'M0-13L3.800-4.400 13-4 5.800 2 8.300 11 0 6-8.300 11-5.800 2-13-4-3.800-4.400z';
export const trophy = () => `<svg class="cup" viewBox="0 0 120 140" aria-hidden="true"><defs><linearGradient id="cupg" x1="0" x2="1"><stop offset="0" stop-color="#b86f12"/><stop offset=".18" stop-color="#ffd866"/><stop offset=".34" stop-color="#fffbe0"/><stop offset=".52" stop-color="#ffc83c"/><stop offset=".8" stop-color="#d98d1a"/><stop offset="1" stop-color="#8d4f0a"/></linearGradient><linearGradient id="cupb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a43c8"/><stop offset="1" stop-color="#1f1460"/></linearGradient></defs>
  <g fill="none" stroke="#6e3f08" stroke-width="12" stroke-linecap="round"><path d="M30 24C4 18 6 58 38 60M90 24C116 18 114 58 82 60"/></g><g fill="none" stroke="url(#cupg)" stroke-width="7.500" stroke-linecap="round"><path d="M30 24C4 18 6 58 38 60M90 24C116 18 114 58 82 60"/></g>
  <path d="M26 12H94C96 52 84 76 66 82V96H54V82C36 76 24 52 26 12z" fill="url(#cupg)" stroke="#6e3f08" stroke-width="2.500" stroke-linejoin="round"/><ellipse cx="60" cy="12" rx="36" ry="7" fill="#fff0b0" stroke="#6e3f08" stroke-width="2.500"/><ellipse cx="60" cy="13" rx="29" ry="4" fill="#a8640f"/><path d="M36 26C36 46 42 60 50 68" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>
  <path d="${star}" transform="translate(62 44)" fill="#fff" stroke="#b86f12" stroke-width="1.500"/><path d="M42 96H78L84 108H36z" fill="url(#cupg)" stroke="#6e3f08" stroke-width="2.500" stroke-linejoin="round"/><path d="M30 108H90V130Q90 134 86 134H34Q30 134 30 130z" fill="url(#cupb)" stroke="#140b40" stroke-width="2.500"/><rect x="42" y="115" width="36" height="11" rx="3" fill="url(#cupg)"/></svg>`;

let open = null;
export const closeCeremony = () => open?.();
/**
 * get(): { teams, scores }, or null while the scores are still arriving.  mine: this device's team.  host: speak the places aloud.
 * Resolves with true when a winner was shown, false when there was nothing to celebrate. It never blocks the results behind it.
 */
export async function ceremony(get, { mine = null, host = false, onWinner } = {}) {
  closeCeremony(); if (calm() || document.hidden) return false;
  let data = null; for (let i = 0; i < 20 && !(data = get()); i++) await new Promise(r => setTimeout(r, 150));
  const { teams, scores } = data ?? {}, list = data ? standings(teams, scores).filter(r => teams[r.id].seat !== 'open' || r.score || r.solved).slice(0, 5) : [];
  if (list.length < 2 || !list[0].score) return false;
  const slot = ORDER.filter(n => n <= list.length).map(n => list[n - 1]), ranks = [...new Set(list.map(r => r.rank))].sort((a, b) => b - a);
  const el = document.createElement('div'); el.className = 'cere'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Winners\u2019 ceremony'); el.style.setProperty('--n', slot.length);
  el.innerHTML = `<i class="c-back"></i><i class="c-rays"></i><i class="c-beam l"></i><i class="c-beam r"></i>
    <header class="c-title" aria-live="polite"><small>And now\u2026</small><b>The winners\u2019 ceremony</b><span></span></header>
    <div class="c-stage">${slot.map(r => { const t = teams[r.id]; return `<div class="c-slot k${r.rank} ${r.id === mine ? 'mine' : ''}" data-rank="${r.rank}" data-id="${r.id}" style="${teamVars(t.color)}"><div class="c-who">${crewSvg(lookOf(t, r.joeys), r.rank === 1 ? 'victory' : 'happy')}</div><div class="c-step"><b>${ordinal(r.rank)}</b><strong>${esc(t.name)}</strong><span data-pts="${r.score}">0 points</span>${r.rank === 1 ? trophy() : ''}</div></div>`; }).join('')}</div>
    <i class="c-floor"></i><i class="c-cur l"></i><i class="c-cur r"></i><button type="button" class="btn plain c-skip">Skip</button>`;
  document.body.append(el);
  const timers = [], later = (f, ms) => timers.push(setTimeout(f, ms)), skip = el.querySelector('.c-skip'), title = el.querySelector('.c-title');
  const say = (small, big, line = '') => { title.classList.remove('in'); void title.offsetWidth; title.classList.add('in'); [small, big, line].forEach((x, i) => { title.children[i].textContent = x; }); };
  const close = open = () => { if (open !== close) return; open = null; timers.forEach(clearTimeout); removeEventListener('keydown', key); el.classList.add('bye'); setTimeout(() => el.remove(), 450); };
  const key = e => { if (e.key === 'Escape') close(); }; addEventListener('keydown', key); skip.onclick = close;
  const aim = nodes => { const w = el.clientWidth, h = el.clientHeight, x = nodes.reduce((s, q) => { const r = q.getBoundingClientRect(); return s + r.x + r.width / 2; }, 0) / nodes.length, r = Math.atan2(x - w * .04, h * .86) * 180 / Math.PI, l = Math.atan2(w * .96 - x, h * .86) * 180 / Math.PI; el.style.setProperty('--l', `${-r}deg`); el.style.setProperty('--r', `${l}deg`); el.style.setProperty('--x', `${x}px`); };
  const count = (q, ms = 800) => { const s = q.querySelector('[data-pts]'), to = +s.dataset.pts, t0 = performance.now(); (function step(now) { const k = Math.min(1, Math.max(0, now - t0) / ms); s.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}${innerWidth < 700 ? '' : ' points'}`; if (k < 1 && el.isConnected) requestAnimationFrame(step); })(t0); };
  const names = g => (g.length > 2 ? `${g.length} teams` : g.map(q => teams[q.dataset.id].name).join(' and ')), spoken = g => g.map(q => `${teams[q.dataset.id].name}!`).filter(x => voice.has(x));

  requestAnimationFrame(() => el.classList.add('on')); say('And now\u2026', 'The winners\u2019 ceremony'); audio.play('curtain'); if (host) voice.say('Welcome to the winners\u2019 ceremony!', { level: 4, after: 500 });
  let at = 2500;
  for (const k of ranks) {
    const group = [...el.querySelectorAll(`[data-rank="${k}"]`)], us = group.some(q => q.dataset.id === mine);
    if (k > 1) {
      later(() => { aim(group); group.forEach(q => { q.classList.add('up'); count(q); }); say(`${group.length > 1 ? 'Tied for ' : ''}${ordinal(k)} place`, names(group), us ? 'That is your team!' : ''); audio.play('place'); if (host) voice.say([`In ${NTH[k]} place!`, ...spoken(group)], { level: 4, after: 250 }); }, at);
      at += 2700;
    } else {
      later(() => { el.classList.add('dark'); say('And in first place\u2026', '\u00a0'); audio.play('drum'); if (host) voice.say('And in first place!', { level: 4, after: 200 }); }, at);
      at += 2300; later(() => audio.play('victory'), at - 1060);
      later(() => {
        aim(group); el.classList.remove('dark'); el.classList.add('won'); group.forEach(q => { q.classList.add('up'); count(q, 1300); });
        say(group.length > 1 ? 'It is a tie!' : 'Champions', names(group), us ? 'That is your team!' : ''); onWinner?.(); skip.textContent = 'See the full results'; skip.className = 'btn go c-skip';
        const throwAt = () => group.forEach(q => { const r = q.getBoundingClientRect(); [-.15, 1.15].forEach(k => burst(r.x + r.width * k, r.y + r.height * .45, 60)); }); throwAt(); later(throwAt, 1100); later(() => burst(innerWidth * .2, innerHeight * .4, 90), 1900); later(() => burst(innerWidth * .8, innerHeight * .4, 90), 2500);
        if (host) voice.say(group.length > 1 ? 'It\'s a tie! What a game!' : [...spoken(group), 'Great game, everyone! Thank you for playing.'], { level: 4, after: 1500 });
      }, at);
      later(close, at + 11000);
    }
  }
  return true;
}
