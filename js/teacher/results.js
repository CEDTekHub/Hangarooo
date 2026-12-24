import { certificates } from './certificates.js';
import { $, node, esc, button, iconButton, busy, confirmBox, attempt, duration, plural, teamVars } from '../core.js';
import { MODE_NAMES } from '../panel.js';
import { emblem } from '../art.js';
import { portrait } from '../characters.js';
import { toCsv, download, fileName } from './csv.js';

const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const RESULT = { solved: 'Completed', failed: 'Out of lanterns', timeup: 'Time ran out', revealed: 'Answer revealed', skipped: 'Skipped', unfinished: 'Not finished' };
export async function sessions(api, root, play) {
  const all = Object.entries(await api.read(`results/${api.uid}`) ?? {}).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.endedAt - a.endedAt);
  root.replaceChildren(node(`<section class="sheet glass"><h2>Past sessions</h2>${all.length ? `<div class="scroll"><table><thead><tr><th>Session</th><th>Finished</th><th>Mode</th><th>Winner</th><th></th></tr></thead><tbody>${all.map(r => `<tr data-id="${esc(r.id)}"><td>${esc(r.name)}</td><td>${when(r.endedAt)}</td><td>${MODE_NAMES[r.mode]}</td><td>${esc(Object.values(r.teams ?? {})[0]?.name ?? '\u2013')}</td><td><div class="acts">${button('chart', 'Open', 'data-open')}${iconButton('trash', 'Delete session record', 'data-del')}</div></td></tr>`).join('')}</tbody></table></div><p class="note">Records are removed automatically at the end of the period you chose when creating the room.</p>` : '<p>Finished games are listed here. End a game to create its first report.</p>'}</section>`));
  root.onclick = async e => {
    const id = e.target.closest('tr')?.dataset.id; if (!id) return;
    if (e.target.closest('[data-open]')) { root.onclick = null; report(root, all.find(r => r.id === id), () => sessions(api, root, play), play && { go: (b, words) => busy(b, () => play(all.find(r => r.id === id), words)) }); }
    if (e.target.closest('[data-del]') && await confirmBox('Delete this record?', 'The session results will be permanently deleted.', 'Delete')) { await attempt(() => api.erase(`results/${api.uid}/${id}`), 'Deleted'); sessions(api, root, play); }
  };
}
const bars = (o, none) => { const l = Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 8), top = l[0]?.[1] ?? 1; return l.length ? `<div class="bars">${l.map(([k, n]) => `<div><b>${esc(k)}</b><i style="width:${n / top * 100}%"></i><span>${n}</span></div>`).join('')}</div>` : `<p class="note">${none}</p>`; };
/* most-missed words first; the ones at least half the teams missed start out ticked */
function wordTable(words, replay) {
  const half = words.filter(w => w.missed && w.missed * 2 >= w.attempts), first = half.length ? half : words.filter(w => w.missed);
  return `<div class="scroll"><table class="bywords"><thead><tr>${replay ? '<th class="noprint">Replay</th>' : ''}<th>Word</th><th>Teams that finished it</th><th>Average time</th><th>Hints</th><th>Often mixed up with</th></tr></thead><tbody>${words.map((w, i) => { const off = replay?.room && w.adHoc, pc = Math.round(w.solved / w.attempts * 100); return `<tr>${replay ? `<td class="noprint"><label class="check solo"><input type="checkbox" data-w="${i}" aria-label="Replay ${esc(w.word)}" ${first.includes(w) && !off ? 'checked' : ''} ${off ? 'disabled title="Words you wrote during the game cannot be replayed here"' : ''}></label></td>` : ''}<td><b>${esc(w.word)}</b>${w.clue ? `<small>${esc(w.clue)}</small>` : ''}</td><td><div class="share"><i class="${pc < 50 ? 'low' : ''}" style="width:${pc}%"></i></div><span>${w.solved} of ${w.attempts}</span></td><td>${duration(w.averageMs)}</td><td>${w.hints}</td><td>${w.mixedUp ? [...w.mixedUp].join(', ') : '\u2013'}</td></tr>`; }).join('')}</tbody></table></div>
    ${replay ? `<div class="rowline noprint"><button type="button" class="btn go" data-replay></button><button type="button" class="btn plain" data-none>Clear all</button><button type="button" class="btn plain" data-missed>Tick every missed word</button></div>` : ''}`;
}
export function report(root, r, back, replay) {
  const teams = Object.values(r.teams ?? {}).map(t => ({ ...t, log: Object.values(t.log ?? {}) })), missed = Object.values(r.missedWords ?? {}), words = Object.values(r.words ?? {});
  const ui = node(`<div class="report stack"><section class="sheet glass"><div class="rowline"><div class="grow"><h1>${esc(r.name)}</h1><p class="note">${[r.subject, r.grade, MODE_NAMES[r.mode], when(r.endedAt)].filter(Boolean).map(esc).join(' \u00b7 ')}</p></div><div class="rowline noprint">${back ? button('back', 'Back', 'data-back', 'plain') : ''}${button('down', 'Export CSV', 'data-csv', 'go')}${button('down', 'Export JSON', 'data-json')}${button('print', 'Print report', 'data-print')}${teams.length ? button('trophy', 'Certificates', 'data-certs') : ''}</div></div>
    ${teams.length ? `<div class="scroll"><table><thead><tr><th>Place</th><th>Team</th><th>Score</th><th>Completed</th><th>Not completed</th><th>Correct</th><th>Incorrect</th><th>Accuracy</th><th>Average time</th><th>Hints</th></tr></thead><tbody>${teams.map(t => `<tr><td>${t.rank}</td><td>${esc(t.name)}</td><td>${t.score}</td><td>${t.solved}</td><td>${t.missed}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.accuracy == null ? '\u2013' : `${t.accuracy}%`}</td><td>${duration(t.averageMs)}</td><td>${t.hints}</td></tr>`).join('')}</tbody></table></div>` : '<p>No team played in this session.</p>'}</section>
    ${words.length ? `<section class="sheet glass"><h2>Results by word</h2>${wordTable(words, replay)}</section>` : ''}
    <div class="${words.length ? 'stack' : 'cols'}"><section class="sheet glass"><h2>Letters worth revisiting</h2><h3>In the word but not found</h3>${bars(r.unfoundLetters, 'Every letter was found.')}<h3>Chosen most often by mistake</h3>${bars(r.wrongLetters, 'No incorrect letters.')}</section>
    ${words.length ? '' : `<section class="sheet glass"><h2>Words worth revisiting</h2>${missed.length ? `<table><thead><tr><th>Word</th><th>Not completed</th></tr></thead><tbody>${missed.slice(0, 15).map(w => `<tr><td>${esc(w.word)}</td><td>${w.missed} of ${plural(w.attempts, 'team attempt')}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Every word was completed.</p>'}</section>`}</div>
    <section class="sheet glass"><h2>Round by round</h2>${teams.map(t => `<div style="${teamVars(t.color)}"><div class="rowline"><span style="width:36px;height:36px">${t.avatar ? portrait(t) : emblem(t.emblem, t.color)}</span><h3>${esc(t.name)}</h3></div>${t.log.length ? `<div class="scroll"><table><thead><tr><th>${r.mode === 'marathon' ? 'Word' : 'Round'}</th><th>Answer</th><th>Result</th><th>Time</th><th>Incorrect letters</th><th>Hints</th><th>Points</th></tr></thead><tbody>${t.log.map((l, i) => `<tr><td>${r.mode === 'marathon' ? i + 1 : l.round}</td><td>${esc(l.word)}</td><td>${RESULT[l.outcome] ?? esc(l.outcome)}</td><td>${duration(l.timeMs)}</td><td>${esc(l.wrong || '\u2013')}</td><td>${l.hints}</td><td>${l.points}${l.wager ? ` <span class="note">(wager ${l.wager})</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">No questions played.</p>'}</div>`).join('')}</section></div>`);
  root.replaceChildren(ui);
  const name = `${fileName(r.name)}-${new Date(r.endedAt).toISOString().slice(0, 10)}`;
  const ticks = () => [...ui.querySelectorAll('[data-w]')], chosen = () => ticks().filter(x => x.checked).map(x => words[+x.dataset.w]), label = () => { const b = $('[data-replay]', ui); if (b) { const n = chosen().length; b.disabled = !n; b.textContent = n ? `Replay ${plural(n, 'word')}` : 'Tick words to replay'; } }; label(); ui.onchange = label;
  ui.onclick = e => {
    if (e.target.closest('[data-none]')) { ticks().forEach(x => { x.checked = false; }); label(); }
    if (e.target.closest('[data-missed]')) { ticks().forEach(x => { x.checked = !x.disabled && words[+x.dataset.w].missed > 0; }); label(); }
    if (e.target.closest('[data-replay]')) replay.go(e.target.closest('[data-replay]'), chosen());
    if (e.target.closest('[data-back]')) back();
    if (e.target.closest('[data-csv]')) download(`${name}.csv`, reportCsv(r, teams, missed), 'text/csv');
    if (e.target.closest('[data-json]')) download(`${name}.json`, JSON.stringify({ ...r, teams, missedWords: missed }, null, 2), 'application/json');
    if (e.target.closest('[data-certs]')) certificates(r, teams);
    if (e.target.closest('[data-print]')) { const p = node('<div class="page printing"></div>'); p.append(ui.cloneNode(true)); document.body.append(p); print(); p.remove(); }
  };
}
export function reportCsv(r, teams, missed) {
  return toCsv([['Session', r.name], ['Subject', r.subject], ['Grade', r.grade], ['Mode', MODE_NAMES[r.mode]], ['Finished', new Date(r.endedAt).toISOString()], [],
    ['Place', 'Team', 'Score', 'Words completed', 'Words not completed', 'Correct letters', 'Incorrect letters', 'Accuracy %', 'Average time (s)', 'Hints used'], ...teams.map(t => [t.rank, t.name, t.score, t.solved, t.missed, t.correct, t.wrong, t.accuracy ?? '', t.averageMs == null ? '' : (t.averageMs / 1000).toFixed(1), t.hints]), [],
    ['Team', 'Round', 'Word', 'Category', 'Difficulty', 'Result', 'Time (s)', 'Incorrect letters', 'Letters not found', 'Hints', 'Points', 'Wager'], ...teams.flatMap(t => t.log.map(l => [t.name, l.round, l.word, l.category, l.difficulty, RESULT[l.outcome] ?? l.outcome, (l.timeMs / 1000).toFixed(1), l.wrong, l.missing, l.hints, l.points, l.wager ?? ''])), [],
    ...(r.words ? [['Word', 'Category', 'Teams that finished', 'Teams that did not', 'Average time (s)', 'Hints', 'Often mixed up with'], ...Object.values(r.words).map(w => [w.word, w.category, w.solved, w.missed, w.averageMs == null ? '' : (w.averageMs / 1000).toFixed(1), w.hints, w.mixedUp])] : [['Missed word', 'Not completed', 'Attempts'], ...missed.map(w => [w.word, w.missed, w.attempts])]), [], ['Letter', 'Chosen by mistake', 'Not found'], ...[...new Set([...Object.keys(r.wrongLetters ?? {}), ...Object.keys(r.unfoundLetters ?? {})])].sort().map(l => [l, r.wrongLetters?.[l] ?? 0, r.unfoundLetters?.[l] ?? 0])]);
}
