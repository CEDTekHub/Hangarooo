/** Live ranking, full board and podium. Scores come from the server; this only orders and animates them. */
import { emblem, icon } from './art.js';
import { portrait, crewSvg, lookOf } from './characters.js';
import { esc, node, $, teamVars } from './core.js';
import { audio } from './audio.js';
import { rank, accuracy } from './shared/engine.js';

export const ordinal = n => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
export const standings = (teams, scores) => rank(Object.keys(teams).filter(id => scores[id]).map(id => ({ id, ...scores[id] })));
const seated = (teams, scores) => standings(teams, scores).filter(r => teams[r.id].seat !== 'open' || r.score || r.solved);

/** The tile beside the team panels. Rows keep their place in the page and slide, so a change of order is easy to follow. */
export function createRanking({ quiet = false, onLead } = {}) {
  const el = node(`<aside class="ranking glass" aria-label="Live ranking"><header>${icon('trophy')}<h2>Ranking</h2><span class="live">Live</span></header><ol class="lanes"></ol></aside>`), box = $('.lanes', el), rows = {}; let was = null, leader = null;
  return { el, update(teams, scores) {
    const ids = Object.keys(teams), list = standings(teams, Object.fromEntries(ids.map(id => [id, scores[id] ?? { score: 0, solved: 0, timeMs: 0, correct: 0, wrong: 0, hints: 0 }]))), top = Math.max(1, ...list.map(r => r.score));
    box.style.setProperty('--n', ids.length);
    list.forEach((r, i) => {
      const t = teams[r.id], li = rows[r.id] ??= box.appendChild(node('<li><div><i class="fill"></i><b class="place"></b><span class="em"></span><span class="nm"></span><b class="total"></b></div></li>')), look = [t.avatar, t.hat, t.fur, t.outfit, t.color].join();
      if (li.dataset.look !== look) { li.dataset.look = look; li.style.cssText = teamVars(t.color); $('.em', li).innerHTML = portrait(t); }
      li.style.setProperty('--p', i); li.style.setProperty('--w', `${r.score / top * 100}%`); $('.fill', li).hidden = !r.score; li.toggleAttribute('data-first', r.rank === 1 && r.score > 0);
      const place = $('.place', li), nm = $('.nm', li), tot = $('.total', li); if (place.textContent !== String(r.rank)) place.textContent = r.rank; if (nm.textContent !== t.name) nm.textContent = t.name; if (tot.textContent !== String(r.score)) tot.textContent = r.score;
      if (was && i < was[r.id]) { li.classList.remove('up'); void li.offsetWidth; li.classList.add('up'); }
    });
    const first = list[0]?.score > 0 && list[1]?.score !== list[0].score ? list[0].id : leader; if (first !== leader) { if (leader && !quiet) { audio.play('lead'); onLead?.(first); } leader = first; }
    was = Object.fromEntries(list.map((r, i) => [r.id, i]));
  } };
}
/** A one-line version for the student's own screen. */
export const race = (teams, scores, mine) => seated(teams, scores).map(r => `<span class="rc ${r.id === mine ? 'me' : ''}" style="${teamVars(teams[r.id].color)}" title="${esc(teams[r.id].name)}"><span class="em">${portrait(teams[r.id])}</span>${r.score}</span>`).join('');

export function leaderboard(teams, scores, { compact = false } = {}) {
  const rows = seated(teams, scores); if (!rows.length) return '<p class="note">Scores appear here once teams have joined.</p>';
  const top = Math.max(1, ...rows.map(r => r.score)), avg = r => (r.solved ? `${(r.timeMs / r.solved / 1000).toFixed(1)} s` : '\u2013');
  return `<ol class="board ${compact ? 'compact' : ''}">${rows.map((r, i) => { const t = teams[r.id], a = accuracy(r); return `<li style="${teamVars(t.color)};--i:${i}"><span class="place">${r.rank}</span><span class="em">${t.avatar ? portrait(t) : emblem(t.emblem, t.color)}</span><div class="bar"><h3>${esc(t.name)}</h3><div class="track"><i style="width:${r.score / top * 100}%"></i></div>
    ${compact ? '' : `<dl><div><dt>Words</dt><dd>${r.solved}</dd></div><div><dt>Correct</dt><dd>${r.correct}</dd></div><div><dt>Incorrect</dt><dd>${r.wrong}</dd></div><div><dt>Accuracy</dt><dd>${a == null ? '\u2013' : `${a}%`}</dd></div><div><dt>Average time</dt><dd>${avg(r)}</dd></div><div><dt>Hints</dt><dd>${r.hints}</dd></div></dl>`}</div><b class="total">${r.score}</b></li>`; }).join('')}</ol>`;
}
export function podium(teams, scores) {
  const rows = seated(teams, scores).slice(0, 3); if (rows.length < 2 || !rows[0].score) return '';
  return `<div class="podium">${rows.map((r, i) => { const t = teams[r.id]; return `<div class="p${i + 1} r${Math.min(3, r.rank)}" style="${teamVars(t.color)}">${crewSvg(lookOf(t, r.joeys), r.rank === 1 ? 'victory' : 'happy')}<div class="step"><b>${ordinal(r.rank)}</b><span>${esc(t.name)}</span><span>${r.score} points</span></div></div>`; }).join('')}</div>`;
}
