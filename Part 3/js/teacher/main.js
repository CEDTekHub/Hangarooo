import { $, $$, node, esc, button, iconButton, dialog, attempt, busy, toast, prefs, settingsDialog, toggleFullscreen, teamVars, COLORS, plural } from '../core.js';
import { connect, isDemo } from '../backend.js';
import { icon, emblem, EMBLEM_IDS } from '../art.js';
import { AVATARS, FURS, HATS, crewSvg, portrait } from '../characters.js';
import { WORLDS, WORLD_IDS, setWorld } from '../worlds.js';
import { brand } from '../brand.js';
import { wipe } from '../fx.js';
import { dropZone, review } from './upload.js';
import { MODE_NAMES } from '../panel.js';
import { DEFAULT_SCORING, MODES } from '../shared/engine.js';
import * as B from './banks.js';
import { studio } from './studio.js';
import { sessions } from './results.js';
import { openRoom } from './room.js';
import { backupPage } from './backup.js';
import '../install.js';

const app = $('#app'); let api, tab = 'new';
const homeWorld = () => setWorld(WORLDS[prefs.get('world')] ? prefs.get('world') : 'reef'); homeWorld();
if (isDemo) document.body.append(node('<div class="demo-flag">Demonstration on this device, not live multiplayer</div>'));
const NAMES = [['Emerald Explorers', 'Emerald', 'leaf', 'roo', 'explorer'], ['Sapphire Rangers', 'Sapphire', 'compass', 'koala', 'cap'], ['Golden Adventurers', 'Gold', 'sun', 'cockatoo', 'none'], ['Violet Voyagers', 'Violet', 'mountain', 'platypus', 'wizard'], ['Crimson Champions', 'Crimson', 'star', 'wombat', 'goggles']];
const MODE_TEXT = { same: 'Every team solves the same word at the same time.', different: 'Each team gets its own word of similar difficulty.', marathon: 'Teams solve as many words as they can on one clock.', controlled: 'You send words to the teams you choose, when you choose.' };

function signIn(mode = 'in', message = '') {
  const up = mode === 'up', c = node(`<div class="card-page"><section class="card glass signin"><div class="greet" aria-hidden="true"><i class="halo-ring"></i><span style="--team:#8557d6">${crewSvg('roo', up ? 'victory' : 'happy', 'explorer')}</span></div><div class="stack">${brand('tm')}<h1>${up ? 'Create a teacher account' : 'Teacher sign-in'}</h1>
    <form class="stack"><label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required></label><label class="field"><span>Password</span><input type="password" name="pw" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></label><p class="feedback bad" role="alert">${esc(message)}</p><button class="btn go">${up ? 'Create account' : 'Sign in'}</button></form>
    ${button('', 'Continue with Google', 'data-google')}<div class="rowline">${button('', up ? 'I have an account' : 'Create account', 'data-swap', 'plain grow')}${up ? '' : button('', 'Forgot password', 'data-forgot', 'plain grow')}</div><a class="btn plain" href="index.html">Back to the start</a><p class="fine"><a href="about.html#privacy">Privacy</a><a href="about.html#copyright">Copyright</a><a href="about.html#creator">Creator</a></p></div></section></div>`);
  app.replaceChildren(c); const err = $('[role=alert]', c), f = $('form', c), go = fn => fn().catch(e => { err.textContent = e.message; });
  f.onsubmit = e => { e.preventDefault(); busy($('.go', f), () => go(() => api[up ? 'signUp' : 'signIn'](f.email.value.trim(), f.pw.value))); };
  $('[data-google]', c).onclick = e => busy(e.currentTarget, () => go(() => api.google())); $('[data-swap]', c).onclick = () => signIn(up ? 'in' : 'up');
  $('[data-forgot]', c)?.addEventListener('click', () => { if (!f.email.reportValidity()) return; go(async () => { await api.resetPassword(f.email.value.trim()); toast('If that account exists, a reset email is on its way.', 'good'); }); });
}

async function home() {
  history.replaceState(null, '', location.pathname + location.search); homeWorld();
  const ui = node(`<div><header class="tbar"><a href="index.html" aria-label="Back to the start">${brand('tm')}</a><nav class="tabs">${[['new', 'play', 'New game'], ['banks', 'book', 'Word banks'], ['past', 'chart', 'Past sessions'], ...(isDemo ? [] : [['backup', 'down', 'Backup']])].map(([t, i, l]) => button(i, l, `data-tab="${t}"`, tab === t ? 'on' : 'plain')).join('')}</nav><span class="note">${esc(api.user?.email)}</span>${isDemo ? '' : `<a class="ibtn" href="check.html" target="_blank" title="Connection check" aria-label="Connection check">${icon('wifi')}</a>`}${iconButton('gear', 'Settings', 'data-set')}${iconButton('full', 'Full screen', 'data-full')}${button('', isDemo ? 'Leave demonstration' : api.local ? 'Exit' : 'Sign out', 'data-out', 'plain')}</header><div class="page"><div data-open></div><div data-view></div></div></div>`);
  app.replaceChildren(ui); const view = $('[data-view]', ui);
  $('.tbar', ui).onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; wipe(home); } if ('set' in b.dataset) settingsDialog(); if ('full' in b.dataset) toggleFullscreen(); if ('out' in b.dataset) api.signOut(); };
  const rooms = Object.entries(await api.read(`users/${api.uid}/rooms`).catch(() => null) ?? {}).filter(([, r]) => r.expiresAt > api.now()).sort((a, b) => b[1].createdAt - a[1].createdAt);
  if (rooms.length && tab === 'new') { const s = node(`<section class="sheet glass"><h2>Open rooms</h2>${rooms.map(([id, r]) => `<div class="rowline"><b class="grow">${esc(r.name)}</b><span class="tag">${esc(r.code)}</span>${button('play', 'Return to room', `data-room="${id}"`)}</div>`).join('')}</section>`); s.onclick = e => { const id = e.target.closest('[data-room]')?.dataset.room; if (id) enter(id); }; $('[data-open]', ui).append(s); }
  if (tab === 'new') setup(view); if (tab === 'banks') studio(api, view); if (tab === 'backup') attempt(() => backupPage(api, view)); if (tab === 'past') attempt(() => sessions(api, view, playWords));
}

/** A new room with only the chosen words, set up like the last game on this device. */
async function playWords(r, words) {
  const { banks, teams: tt, count = 5, ...s } = prefs.get('setup', {}), n = words.length, teams = tt?.slice(0, count) ?? NAMES.map(([name, c, e, a, h]) => ({ name, color: COLORS[c], emblem: e, avatar: a, hat: h }));
  const mode = r.mode === 'different' && n < teams.length ? 'same' : r.mode, settings = { powerUps: true, finalWager: true, roundSeconds: 120, hideLetters: true, allowNicknames: true, autoAdvance: false, world: 'tour', ...s, name: `${String(r.name).replace(/ \(replay\)$/, '').slice(0, 50)} (replay)`, subject: r.subject, grade: r.grade, mode, difficulty: 'mixed', rounds: Math.min(30, mode === 'different' ? Math.ceil(n / teams.length) : n) };
  if (mode === 'marathon' && !settings.roundSeconds) settings.roundSeconds = 300;
  const made = await attempt(() => api.call('createRoom', { settings, teams, entries: words.map(w => ({ ...w, answer: w.word })) })); if (made) enter(made.roomId);
}
async function setup(root) {
  const s = { name: '', subject: '', grade: '', mode: 'same', rounds: 5, roundSeconds: 120, maxWrong: 6, difficulty: 'mixed', autoAdvance: false, hintsEnabled: true, hintsPerWord: 2, revealOnFail: false, sound: true, allowNicknames: true, allowSpectators: false, requireTeamCode: false, hideLetters: true, retentionDays: 30, liveRanking: true, powerUps: true, finalWager: true, choices: true, chinese: true, world: 'tour', banks: ['grade-2'], ...prefs.get('setup', {}) };
  s.scoring = { ...DEFAULT_SCORING, ...s.scoring }; s.teams ??= NAMES.map(([name, c, e, a, h]) => ({ name, color: COLORS[c], emblem: e, avatar: a, hat: h })); s.teams.forEach((t, i) => { t.avatar ??= NAMES[i][3]; t.hat ??= NAMES[i][4]; });
  let count = s.count ?? 5; const [samples, cloud] = await Promise.all([B.loadSamples().catch(() => []), B.cloud(api).catch(() => [])]), all = [...cloud, ...B.drafts(), ...samples]; s.banks = s.banks.filter(id => all.some(b => b.id === id));
  const num = (n, l, lo, hi, v) => `<label class="field"><span>${l}</span><input type="number" name="${n}" min="${lo}" max="${hi}" step="1" value="${v}" required></label>`, tick = (n, l) => `<label class="check"><input type="checkbox" name="${n}" ${s[n] ? 'checked' : ''}><span>${l}</span></label>`, SC = { correct: ['Correct letter', 0, 1000], wrong: ['Incorrect letter', -1000, 0], complete: ['Completed word', 0, 1000], life: ['Each unused lantern', 0, 1000], hint: ['Using a hint', -1000, 0], timePer10s: ['Speed bonus per 10 s left', 0, 100] };
  const bankRow = (b, on) => `<label class="check"><input type="checkbox" name="bank" value="${esc(b.id)}" ${on ? 'checked' : ''}><span>${esc(b.name)} <span class="note">${plural(b.entries.length, 'word')}${b.where === 'sample' ? ', sample' : ''}</span></span></label>`;
  const f = node(`<form class="stack"><div class="cols"><div class="stack"><section class="sheet glass"><h2>Game mode</h2><div class="modes">${MODES.map(m => `<button type="button" class="tile" data-mode="${m}" aria-pressed="${s.mode === m}"><span>${MODE_NAMES[m]}</span><small>${MODE_TEXT[m]}</small></button>`).join('')}</div></section>
    <section class="sheet glass"><h2>World</h2><div class="worlds"><button type="button" class="wtile tour" data-wtile="tour">${WORLD_IDS.map(w => `<i style="background-image:url(assets/worlds/${w}.webp)"></i>`).join('')}<span>World tour</span></button>${WORLD_IDS.map(w => `<button type="button" class="wtile" data-wtile="${w}" style="background-image:url(assets/worlds/${w}.webp)"><span>${WORLDS[w].name}</span></button>`).join('')}</div><p class="note">World tour moves to a new world every round.</p></section>
    <section class="sheet glass"><h2>Room</h2><label class="field"><span>Room name</span><input name="name" maxlength="60" placeholder="Classroom Arena" value="${esc(s.name)}"></label><div class="grid2"><label class="field"><span>Subject</span><input name="subject" maxlength="40" value="${esc(s.subject)}"></label><label class="field"><span>Grade level</span><input name="grade" maxlength="30" value="${esc(s.grade)}"></label></div>
      <div class="grid2"><span data-rounds>${num('rounds', 'Rounds', 1, 30, s.rounds)}</span><label class="field"><span data-tl>Seconds per round (0 for no limit)</span><input type="number" name="roundSeconds" min="0" max="3600" step="1" value="${s.roundSeconds}" required></label>${num('maxWrong', 'Lanterns (wrong guesses allowed)', 1, 10, s.maxWrong)}<label class="field"><span>Difficulty</span><select name="difficulty">${['mixed', 'easy', 'medium', 'hard'].map(d => `<option value="${d}" ${s.difficulty === d ? 'selected' : ''}>${d === 'mixed' ? 'All levels' : d}</option>`).join('')}</select></label></div></section></div>
    <div class="stack"><section class="sheet glass"><div class="rowline"><h2 class="grow">Teams</h2><label class="rowline"><span class="note">How many</span><select name="count" style="width:82px">${[2, 3, 4, 5].map(n => `<option ${n === count ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="stack" data-teams></div></section>
    <section class="sheet glass"><h2>Words</h2><div data-zone></div><div class="banks" style="max-height:270px">${all.map(b => bankRow(b, s.banks.includes(b.id))).join('')}</div></section></div></div>
    <div class="cols"><section class="sheet glass"><h2>Scoring</h2><div class="grid2">${Object.entries(SC).map(([k, [l, lo, hi]]) => num(`sc_${k}`, l, lo, hi, s.scoring[k])).join('')}</div><p class="note">Set a value to 0 to switch it off. Scores never drop below zero. The speed bonus starts switched off so that learners who need more time are not penalised.</p></section>
    <section class="sheet glass"><h2>Options</h2>${tick('powerUps', 'Power-ups: three right letters in a row earn one')}<div data-fw>${tick('finalWager', 'Final wager: teams bet points on the last word')}</div>${tick('autoAdvance', 'Start the next round automatically')}${tick('hintsEnabled', 'Teams can ask for hints')}${tick('revealOnFail', 'Show the answer when a team does not finish')}${tick('hideLetters', 'Hide letters on the classroom projection')}${tick('allowNicknames', 'Teams can add a nickname')}${tick('requireTeamCode', 'Each team needs its own access code')}${tick('allowSpectators', 'Extra devices can watch their team')}${tick('liveRanking', 'Show the live ranking to teams and on the projection')}${tick('sound', 'Sound effects on team devices')}${tick('choices', 'Answer choices, for questions that have them. Off: teams spell every answer')}${tick('chinese', 'Traditional Chinese tab for questions and directions')}<div class="grid2">${num('hintsPerWord', 'Hints per word', 0, 10, s.hintsPerWord)}${num('retentionDays', 'Days to keep results (0: until closed)', 0, 365, s.retentionDays)}</div></section></div>
    <button class="btn go" style="min-height:62px;font-size:1.25rem">Create room</button></form>`);
  root.replaceChildren(f);
  const teams = () => { $('[data-teams]', f).innerHTML = s.teams.slice(0, count).map((t, i) => `<div class="trow" style="${teamVars(t.color)}"><button type="button" class="look" data-look="${i}" aria-label="Character, color and emblem of team ${i + 1}" title="Character, color and emblem">${portrait(t)}</button><input data-name="${i}" maxlength="28" value="${esc(t.name)}" aria-label="Team ${i + 1} name"><span style="width:32px;height:37px">${emblem(t.emblem, t.color)}</span></div>`).join(''); };
  const worldUi = () => $$('[data-wtile]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.wtile === s.world)); worldUi();
  const modeUi = () => { $$('[data-mode]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === s.mode)); $('[data-rounds]', f).hidden = ['marathon', 'controlled'].includes(s.mode); $('[data-fw]', f).hidden = ['marathon', 'controlled'].includes(s.mode); $('[data-tl]', f).textContent = s.mode === 'marathon' ? 'Seconds for the whole marathon' : s.mode === 'controlled' ? 'Seconds per question (0 for no limit)' : 'Seconds per round (0 for no limit)'; }; teams(); modeUi();
  f.addEventListener('click', e => { const m = e.target.closest('[data-mode]'), l = e.target.closest('[data-look]'); if (m) { s.mode = m.dataset.mode; if (s.mode === 'marathon' && +f.roundSeconds.value < 180) f.roundSeconds.value = 300; modeUi(); } if (l) look(s.teams[+l.dataset.look], teams); const w = e.target.closest('[data-wtile]'); if (w) { s.world = w.dataset.wtile; worldUi(); if (WORLDS[s.world]) wipe(() => setWorld(s.world)); } });
  dropZone($('[data-zone]', f), { title: 'Upload your own words', files: async files => {
    const r = await review(files); if (!r) return; const b = B.blank(r.name, r.entries, 'cloud'); if (!await attempt(() => B.save(api, b), `${plural(r.entries.length, 'question')} saved and ready to play`)) return;
    all.push(b); $$('.banks input', f).forEach(x => { x.checked = false; }); $('.banks', f).prepend(node(bankRow(b, true)));
  } });
  f.addEventListener('input', e => { if (e.target.dataset.name) s.teams[+e.target.dataset.name].name = e.target.value; if (e.target.name === 'count') { count = +e.target.value; teams(); } });
  f.onsubmit = e => {
    e.preventDefault(); const x = new FormData(f);
    for (const k of ['name', 'subject', 'grade', 'difficulty']) s[k] = x.get(k); for (const k of ['rounds', 'roundSeconds', 'maxWrong', 'hintsPerWord', 'retentionDays']) s[k] = +x.get(k);
    for (const k of ['autoAdvance', 'hintsEnabled', 'revealOnFail', 'hideLetters', 'allowNicknames', 'requireTeamCode', 'allowSpectators', 'liveRanking', 'sound', 'powerUps', 'finalWager', 'choices', 'chinese']) s[k] = x.has(k); for (const k of Object.keys(SC)) s.scoring[k] = +x.get(`sc_${k}`);
    s.banks = x.getAll('bank'); s.count = count; prefs.set('setup', s);
    if (s.mode === 'marathon' && !s.roundSeconds) return toast('A marathon needs a time limit.', 'bad'); if (!s.banks.length) return toast('Choose at least one word bank.', 'bad');
    const entries = s.banks.flatMap(id => all.find(b => b.id === id).entries).slice(0, 500); if (JSON.stringify(entries).length > 8_500_000) return toast('These banks hold too many pictures and sounds for one game. Choose fewer.', 'bad');
    const { banks, teams: tt, count: _c, ...settings } = s;
    busy($('.btn.go', f), async () => { const r = await attempt(() => api.call('createRoom', { settings, teams: tt.slice(0, count), entries })); if (r) enter(r.roomId); });
  };
}
function look(t, done) {
  const d = dialog({ title: 'Team look', wide: true, body: '<div class="lookbox" data-l></div>', actions: button('check', 'Done', 'data-close', 'go') });
  const tile = (attr, on, label, inner) => `<button type="button" ${attr} aria-pressed="${on}" title="${label}" aria-label="${label}">${inner}</button>`;
  const p = () => { const y = $('.dlg-body', d).scrollTop; $('[data-l]', d).style.cssText = teamVars(t.color); $('[data-l]', d).innerHTML = `${crewSvg(t, 'victory')}<div class="stack">
    <h3>Character</h3><div class="sw-grid">${Object.entries(AVATARS).map(([a, l]) => tile(`data-a="${a}"`, a === t.avatar, l, `<span class="em">${portrait({ avatar: a, fur: t.fur })}</span>`)).join('')}</div>${t.avatar === 'roo' ? `
    <h3>Kangaroo color</h3><div class="sw-grid">${Object.entries(FURS).map(([u, l]) => tile(`data-u="${u}"`, u === (t.fur ?? 'tan'), l, `<span class="em">${portrait({ avatar: 'roo', fur: u })}</span>`)).join('')}</div>` : ''}
    <h3>Hat</h3><div class="sw-grid">${Object.entries(HATS).map(([h, l]) => tile(`data-h="${h}"`, h === t.hat, l, `<span class="em">${portrait({ avatar: t.avatar, fur: t.fur, hat: h })}</span>`)).join('')}</div>
    <h3>Color</h3><div class="sw-grid">${Object.entries(COLORS).map(([n, c]) => tile(`data-c="${c}"`, c === t.color, n, `<span class="swatch" style="${teamVars(c)}"></span>${n}`)).join('')}</div>
    <h3>Emblem on the flag</h3><div class="sw-grid">${EMBLEM_IDS.map(e => tile(`data-e="${e}"`, e === t.emblem, e, `<span class="em badge">${emblem(e, t.color)}</span>`)).join('')}</div></div>`; $('.dlg-body', d).scrollTop = y; }; p();
  d.addEventListener('click', e => { const b = e.target.closest('[data-a],[data-h],[data-c],[data-e],[data-u]'); if (!b) return; const { a, h, c, e: em, u } = b.dataset; if (u) t.fur = u; if (a) t.avatar = a; if (h) t.hat = h; if (c) t.color = c; if (em) t.emblem = em; p(); done(); });
}
async function enter(roomId) {
  location.hash = `room=${roomId}`;   // a refresh returns here; opening it still needs the owner's sign-in
  if (await attempt(() => openRoom(api, roomId, home)) === null) home();
}

(async () => {
  try { api = await connect('teacher'); } catch (e) {
    return app.replaceChildren(node(`<div class="card-page"><section class="card glass">${brand('tm')}<h1>The Control Center could not open</h1><p>${esc(e.message)}</p><a class="btn go" href="teacher.html?demo=1">Open the demonstration</a><a class="btn plain" href="index.html">Back to the start</a></section></div>`));
  }
  let was;
  api.onUser(() => { const u = api.user?.email ?? null; if (u === was) return; was = u; if (!u) return signIn(); const id = new URLSearchParams(location.hash.slice(1)).get('room'); id && !isDemo ? enter(id) : home(); });
})();
