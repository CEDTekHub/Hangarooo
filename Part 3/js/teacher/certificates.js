/**
 * Printable certificates, one per team or one per student. Student names are typed here, printed, and forgotten:
 * they are never saved on this computer or sent anywhere.
 */
import { $, $$, button, dialog, esc, node, prefs, teamVars, toast } from '../core.js';
import { crewSvg, lookOf, portrait } from '../characters.js';
import { icon } from '../art.js';
import { ordinal } from '../ranking.js';

const best = t => t.log.filter(l => l.outcome === 'solved').sort((a, b) => b.points - a.points || a.timeMs - b.timeMs)[0];
/** Everyone earns a true award: the winners first, then each remaining team gets what it did best. */
export function awards(teams) {
  const out = {}, used = new Set(), top = teams.filter(t => t.rank === 1 && t.score > 0), left = teams.filter(t => !top.includes(t)); top.forEach(t => { out[t.id] = top.length > 1 ? 'Joint Champions' : 'Champions'; });
  const most = (f, low) => { const all = teams.map(f).filter(v => v != null && Number.isFinite(v)); return all.length ? (low ? Math.min(...all) : Math.max(...all)) : null; };
  const RULES = [['Perfect Word Stars', t => t.joeys || null], ['Sharpest Spellers', t => t.accuracy], ['Word Masters', t => t.solved || null], ['Fastest Thinkers', t => t.averageMs, true], ['Independent Thinkers', t => (t.solved ? t.hints : null), true]];
  for (const [name, f, low] of RULES) { const m = most(f, low), w = m == null ? null : left.find(t => !out[t.id] && f(t) === m); if (w && !used.has(name)) { out[w.id] = name; used.add(name); } }
  left.forEach(t => { out[t.id] ??= 'Great Teamwork'; }); return out;
}
const SEAL = `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true"><path d="M34 60L24 97L41 88L50 99L59 88L76 97L66 60z" fill="var(--team)" stroke="#241a4a" stroke-opacity=".35" stroke-width="1.500"/><path d="${Array.from({ length: 32 }, (_, i) => { const a = i / 32 * Math.PI * 2, r = i % 2 ? 34 : 39; return `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)} ${(42 + Math.sin(a) * r).toFixed(1)}`; }).join('')}z" fill="#ffc940" stroke="#b3760f" stroke-width="1.500"/><circle cx="50" cy="42" r="27" fill="#fff3c9" stroke="#b3760f" stroke-width="1.500"/><path d="M50 23l5.600 12.400 13.600 1.500-10.100 9.200 2.800 13.300L50 52.700l-11.900 6.700 2.800-13.300-10.100-9.200 13.600-1.500z" fill="#e79a1d"/></svg>`;

export function certificate(r, t, award, { student = '', teacher = '', place = '' } = {}) {
  const w = best(t), name = student || t.name, day = new Date(r.endedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const facts = [['Score', t.score], ['Words completed', t.solved], t.accuracy != null && ['Accuracy', `${t.accuracy}%`], t.joeys && ['Perfect words', t.joeys]].filter(Boolean);
  return `<article class="cert" style="${teamVars(t.color)}"><div class="sheen"></div><div class="rim"></div><div class="in">
    <div class="hd"><small>${esc(place || 'Hangaroo Multiplayer Classroom Arena')}</small><h1>Certificate of Achievement</h1></div>
    <div class="who">${crewSvg(lookOf(t, t.joeys), 'happy')}</div>
    <div class="txt"><p>This certificate is proudly awarded to</p><div class="name ${name.length > 22 ? 'long' : ''}">${esc(name)}</div>${student ? `<p>of the ${esc(t.name)}</p>` : ''}<div class="award">${icon('trophy')}${esc(award)}</div>
      <p>${t.rank <= 3 && t.score > 0 && t.rank > 1 ? `for finishing in ${ordinal(t.rank)} place` : t.rank === 1 && t.score > 0 ? 'for finishing in 1st place' : 'for playing with spirit'} in \u201c${esc(r.name)}\u201d${r.subject ? `, ${esc(r.subject)}` : ''}</p>
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}${w ? `<div class="best" style="--c:${Math.max(9, w.word.length)}"><dt>Best word</dt><dd>${esc(w.word)}</dd></div>` : ''}</dl></div>
    <div class="ft"><div><b>${esc(day)}</b><span>Date</span></div>${SEAL}<div><b>${esc(teacher)}</b><span>Teacher</span></div></div></div></article>`;
}

export function certificates(r, teams) {
  const kept = prefs.get('certs', {}), award = awards(teams), names = {};
  const d = dialog({ title: 'Certificates', wide: true, body: `<div class="certpick"><div class="stack"><div class="teams">${teams.map(t => `<label style="${teamVars(t.color)}"><input type="checkbox" data-t="${t.id}" checked>${portrait(t)}<span>${esc(t.name)}<br><small class="note">${award[t.id]}</small></span></label>`).join('')}</div>
    <label>Teacher\u2019s name<input data-f="teacher" maxlength="50" value="${esc(kept.teacher ?? '')}" placeholder="Leave empty to sign by hand"></label><label>School or class<input data-f="place" maxlength="70" value="${esc(kept.place ?? r.grade ?? '')}"></label>
    <label>Paper<select data-f="paper"><option value="A4">A4</option><option value="letter" ${kept.paper === 'letter' ? 'selected' : ''}>US Letter</option></select></label>
    <details><summary>Make one for each student</summary><div class="stack"><p class="note">Type one name per line. Names are only used to print. They are not saved or sent anywhere.</p>${teams.map(t => `<label>${esc(t.name)}<textarea rows="3" data-names="${t.id}" autocomplete="off"></textarea></label>`).join('')}</div></details></div>
    <div class="preview"><div data-p></div><p class="note" data-n style="text-align:center"></p></div></div>`, actions: button('print', 'Print certificates', 'data-go', 'go') });
  const field = k => $(`[data-f=${k}]`, d).value.trim(), opts = () => ({ teacher: field('teacher'), place: field('place') });
  const pages = () => teams.filter(t => $(`[data-t="${t.id}"]`, d).checked).flatMap(t => { const list = $(`[data-names="${t.id}"]`, d).value.split('\n').map(s => s.trim().slice(0, 50)).filter(Boolean).slice(0, 40); return (list.length ? list : ['']).map(student => certificate(r, t, award[t.id], { ...opts(), student })); });
  const draw = () => { const all = pages(); $('[data-p]', d).innerHTML = all[0] ?? ''; $('[data-n]', d).textContent = all.length ? `${all.length} ${all.length === 1 ? 'page' : 'pages'}, landscape` : 'Choose at least one team.'; $('[data-go]', d).disabled = !all.length; };
  d.addEventListener('input', () => { prefs.set('certs', { teacher: field('teacher'), place: field('place'), paper: field('paper') }); draw(); }); draw();
  $('[data-go]', d).onclick = () => {
    const size = document.createElement('style'), box = node(`<div class="certs">${pages().join('')}</div>`); size.textContent = `@page cert{size:${field('paper')} landscape;margin:0}`; document.head.append(size); document.body.append(box);
    const done = () => { box.remove(); size.remove(); }; addEventListener('afterprint', done, { once: true });
    try { print(); } catch { done(); toast('This browser could not open the print window.', 'bad'); }
  };
}
