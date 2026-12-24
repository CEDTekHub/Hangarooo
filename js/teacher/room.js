/** The lobby and the five-team live dashboard. Everything shown comes from database listeners; every button is a server call. */
import { $, $$, node, esc, button, iconButton, dialog, confirmBox, toast, attempt, busy, copyText, actionId, clock, settingsDialog, toggleFullscreen, teamVars, plural } from '../core.js';
import { icon } from '../art.js';
import { portrait } from '../characters.js';
import { WORLDS, WORLD_IDS, setWorld, worldOf } from '../worlds.js';
import { ceremony } from '../ceremony.js';
import { createRanking, leaderboard, podium } from '../ranking.js';
import { wipe, slam, burst } from '../fx.js';
import { brand } from '../brand.js';
import { here, qr } from '../qr.js';
import { audio } from '../audio.js';
import { createPanel, connection, statusOf, lastAction, MODE_NAMES } from '../panel.js';
import { isDemo } from '../backend.js';
import { DIFFICULTIES } from '../shared/engine.js';
import { report } from './results.js';
import { editor } from './studio.js';

export async function openRoom(api, roomId, exit) {
  const info = await api.call('teacherInfo', { roomId }), base = `rooms/${roomId}`, app = $('#app');
  const joinUrl = here('student.html', isDemo ? '?demo=1' : `?room=${info.code}`), projUrl = here('projection.html', `${isDemo ? '?demo=1' : ''}#code=${info.code}&key=${info.projectionKey}`);
  let room = null, views = {}, pres = {}, events = {}, big = null, answers = false, screen = '', ui = null, panels = {}, conn = {}, online = true, tickAt = 0, gone = false, turning = false, ranking = null; const offs = [];
  const ids = () => Object.keys(room.teams), call = (a, p = {}) => api.call(a, { roomId, actionId: actionId(), ...p }), run = (b, a, p, ok) => busy(b, () => attempt(() => call(a, p), ok));
  const close = () => { gone = true; offs.forEach(f => f()); clearInterval(timer); document.body.classList.remove('indash'); };
  const listen = (p, cb, o) => offs.push(api.listen(p, (v, e) => { if (!gone) cb(e ? null : v); }, o));
  listen(`${base}/publicState`, v => {
    if (!v) { close(); toast('This room was closed.'); return exit(); }
    const was = room; room = v; audio.effectsAllowed = v.sound !== false; setWorld(worldOf(v));
    if (!was) for (const id of ids()) listen(`${base}/teams/${id}/teacher`, x => { const old = views[id]; views[id] = x; if (x?.outcome === 'solved' && old && old.outcome !== 'solved') audio.play('complete'); draw(); });
    if (was && was.status !== 'ended' && v.status === 'ended') { audio.play('victory'); setTimeout(() => burst(innerWidth / 2, innerHeight * .4, 120), 700); }
    if (was && v.wager && !was.wager) { audio.play('wager'); slam('Final wager!', 'Teams are choosing how much to risk', { sound: null }); } else if (was?.wager && !v.wager && v.status === 'active') slam('Final word!', 'Win the wager by finishing it');
    else if (was && v.status === 'active' && v.round > (was.status === 'active' ? was.round : 0) && !['marathon', 'controlled'].includes(v.mode)) slam(`Round ${v.round}`, MODE_NAMES[v.mode]);
    draw();
  });
  listen(`${base}/presence`, v => { pres = v ?? {}; draw(); });
  listen(`${base}/events`, v => { events = v ?? {}; paintLog(); }, { last: 80 });
  offs.push(api.onOnline(on => { online = on; draw(); }));

  function draw() {
    if (gone || !room) return;
    for (const id of ids()) { const c = connection(pres[id], room.teams[id].seat, api.now()); if (conn[id] && c === 'online' && conn[id] !== 'online') audio.play('connect'); conn[id] = c; }
    const want = { lobby: 'lobby', ended: 'ended' }[room.status] ?? 'dash';
    if (turning) return;
    if (want !== screen) { const build = () => { turning = false; if (gone) return; screen = want; document.body.classList.toggle('indash', want === 'dash'); ({ lobby: buildLobby, dash: buildDash, ended: buildEnd })[want](); draw(); }; if (!screen) return build(); turning = true; return wipe(build); }
    if (screen === 'lobby') paintLobby(); if (screen === 'dash') paintDash();
  }

  /* ---- lobby ---- */
  function buildLobby() {
    ui = node(`<div><header class="tbar">${brand('tb')}<h1 class="grow" style="font-size:1.4rem">${esc(room.name)}</h1>${button('screen', 'Project', 'data-project')}${iconButton('gear', 'Settings', 'data-set')}${iconButton('full', 'Full screen', 'data-full')}${button('back', 'Leave', 'data-exit', 'plain')}</header>
      <div class="page"><div class="lobby"><section class="sheet glass">${api.local ? '<p class="note" style="text-align:center" data-keep>This computer runs the game. Keep this page open until you finish.</p>' : ''}<p style="text-align:center">Join at <b>Join a Game</b> with code</p><div class="bigcode">${info.code}</div>${isDemo ? `<p class="note" style="text-align:center">The demonstration has no picture code, because it only runs on this device.</p><a class="btn" href="${esc(joinUrl)}" target="_blank" rel="opener">Open a student window</a>${button('users', 'Fill teams with computer players', 'data-bots', 'go')}` : `<div class="qr">${qr(joinUrl)}</div><p class="link">${esc(joinUrl)}</p>${button('copy', 'Copy join link', 'data-copy')}`}</section>
      <section class="sheet glass"><div class="rowline"><h2 class="grow">Teams</h2><span class="pill" data-count></span></div><div class="stack" data-seats></div><p class="note">${MODE_NAMES[room.mode]}. ${room.totalRounds ? `${plural(room.totalRounds, 'round')}, ` : ''}${room.replay ? 'replay of chosen words, ' : ''}${info.settings.roundSeconds ? `${clock(info.settings.roundSeconds * 1000)} on the clock` : 'no time limit'}, ${plural(info.settings.maxWrong, 'lantern')}, ${plural(room.replay || info.bank.length, 'word')} ready.${info.settings.powerUps ? ' Power-ups on.' : ''}${info.settings.finalWager && room.totalRounds > 1 ? ' Final wager on.' : ''}</p>
      <label class="field"><span>World</span><select data-world><option value="tour" ${room.world === 'tour' ? 'selected' : ''}>World tour: a new one each round</option>${WORLD_IDS.map(w => `<option value="${w}" ${room.world === w ? 'selected' : ''}>${WORLDS[w].name}</option>`).join('')}</select></label>
      <div class="rowline">${button('lock', 'Lock room', 'data-lock', 'grow')}${button('play', 'Start game', 'data-start', 'go grow')}</div>${button('trash', 'Delete this room', 'data-delete', 'plain')}</section></div></div></div>`);
    app.replaceChildren(ui); $('[data-world]', ui).onchange = e => run(null, 'setRoom', { world: e.target.value });
    ui.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('project' in d) projectDialog(); if ('set' in d) settingsDialog(); if ('full' in d) toggleFullscreen(); if ('exit' in d) { close(); exit(); }
      if ('copy' in d) copyText(joinUrl);
      if ('bots' in d) busy(b, () => api.world.fill(roomId, info.code));
      if ('lock' in d) run(b, 'setRoom', { locked: !room.locked });
      if ('start' in d) run(b, 'startGame');
      if ('delete' in d && await confirmBox('Delete this room?', 'The code stops working and joined teams are sent back to the start.', 'Delete room')) run(b, 'deleteRoom');
      if (d.kick) run(b, 'disconnectTeam', { teamId: d.kick }); if (d.allow) run(b, 'allowTeam', { teamId: d.allow }, 'The team can join again');
    };
  }
  let seatHtml = '';
  function paintLobby() {
    const html = ids().map(id => { const t = room.teams[id], [cls, label] = statusOf(views[id], conn[id], room); return `<div class="seat" style="${teamVars(t.color)}"><span class="em">${portrait(t)}</span><div><b>${esc(t.name)}</b><small>${[t.nickname && esc(t.nickname), info.settings.requireTeamCode && `Team code ${info.codes[id]}`].filter(Boolean).join(' \u00b7 ')}</small></div><span class="pill ${cls}">${label}</span>${t.seat === 'open' ? '' : t.seat === 'taken' && conn[id] === 'online' ? iconButton('unplug', `Disconnect ${t.name}`, `data-kick="${id}"`) : iconButton('plug', `Allow ${t.name} back in`, `data-allow="${id}"`)}</div>`; }).join('');
    if (html !== seatHtml || !$('[data-seats]', ui).children.length) { seatHtml = html; $('[data-seats]', ui).innerHTML = html; }
    const n = ids().filter(i => conn[i] === 'online').length; $('[data-count]', ui).textContent = `${n} of ${ids().length} connected`;
    const l = $('[data-lock]', ui); l.innerHTML = `${icon(room.locked ? 'unlock' : 'lock')}<span>${room.locked ? 'Unlock room' : 'Lock room'}</span>`; $('[data-start]', ui).disabled = !ids().some(i => room.teams[i].seat === 'taken');
  }

  /* ---- live dashboard ---- */
  const TEAM = [['big', 'full', 'Enlarge'], ['pauseTeam', 'pause', 'Pause'], ['resumeTeam', 'play', 'Resume'], ['hintTeam', 'hint', 'Give hint'], ['more', 'plus', 'Add time'], ['less', 'minus', 'Deduct time'], ['score', 'score', 'Adjust score'], ['skipTeam', 'skip', 'Skip question'], ['revealTeam', 'eye', 'Reveal answer'], ['resetTeam', 'restart', 'Reset round'], ['disconnectTeam', 'unplug', 'Disconnect'], ['allowTeam', 'plug', 'Allow back in']];
  const teamButtons = () => [...TEAM, ...(room.mode === 'controlled' ? [['assign', 'send', 'Assign word']] : [])].map(([a, i, l]) => button(i, l, `data-op="${a}"`)).join('');
  async function teamOp(b, op, id) {
    const t = room.teams[id], p = { teamId: id };
    if (op === 'big') { big = big === id ? null : id; return paintDash(); }
    if (op === 'menu') { const d = dialog({ title: t.name, wide: true, body: `<div class="allgrid">${teamButtons()}</div>` }); d.addEventListener('click', e => { const x = e.target.closest('[data-op]'); if (x) { d.close(); teamOp(null, x.dataset.op, id); } }); return; }
    if (op === 'more' || op === 'less') return run(b, 'timeTeam', { ...p, seconds: op === 'more' ? 15 : -15 });
    if (op === 'score') return scoreDialog(id); if (op === 'assign') return assignDialog([id]);
    if (op === 'resetTeam' && !await confirmBox(`Reset ${t.name}?`, 'The question starts again and its points are taken back.', 'Reset round')) return;
    if (op === 'revealTeam' && !await confirmBox(`Reveal the answer to ${t.name}?`, 'This ends the question for them without completion points.', 'Reveal answer')) return;
    if (op === 'disconnectTeam' && !await confirmBox(`Disconnect ${t.name}?`, 'Their device leaves the game and their question is paused until you allow them back.', 'Disconnect')) return;
    return run(b, op, p, op === 'allowTeam' ? `${t.name} can join again` : undefined);
  }
  function scoreDialog(id) {
    const d = dialog({ title: `Adjust score: ${room.teams[id].name}`, body: `<div class="allgrid">${[5, 10, 25, 50, -5, -10, -25, -50].map(n => button('', n > 0 ? `+${n}` : `\u2212${-n}`, `data-n="${n}"`)).join('')}</div><div class="rowline" style="margin-top:14px"><label class="field grow"><span>Another amount</span><input type="number" min="-1000" max="1000" step="1"></label>${button('check', 'Apply', 'data-own', 'go')}</div>` });
    d.addEventListener('click', e => { const n = e.target.closest('[data-n]')?.dataset.n ?? (e.target.closest('[data-own]') && $('input', d).value); if (n) { d.close(); run(null, 'scoreTeam', { teamId: id, delta: +n }); } });
  }
  function assignDialog(pre) {
    const d = dialog({ title: 'Assign a word', wide: true, body: `<form class="stack"><fieldset style="border:0;padding:0" class="rowline"><legend class="note">Send to</legend>${ids().map(id => `<label class="check"><input type="checkbox" name="t" value="${id}" ${pre.includes(id) ? 'checked' : ''}><span>${esc(room.teams[id].name)}</span></label>`).join('')}</fieldset>
      <label class="field"><span>Question</span><select name="w"><option value="">Random word, a different one for each team</option><option value="=">Random word, the same for every team</option>${info.bank.map(w => `<option value="${w.id}">${esc(w.answer)} (${w.difficulty}, ${esc(w.category)})</option>`).join('')}</select></label>
      <div class="grid2"><label class="field"><span>Difficulty of random words</span><select name="level"><option value="">Any</option>${DIFFICULTIES.map(x => `<option>${x}</option>`).join('')}</select></label><label class="field"><span>Seconds (0 for no limit)</span><input name="seconds" type="number" min="0" max="3600" value="${info.settings.roundSeconds}"></label><label class="field"><span>Lanterns</span><input name="lives" type="number" min="1" max="10" value="${info.settings.maxWrong}"></label></div></form>`, actions: button('edit', 'Write a new question', 'data-own', 'plain') + button('send', 'Send', 'data-ok', 'go') });
    const f = $('form', d), send = async entry => { const x = new FormData(f), w = x.get('w'), teamIds = x.getAll('t'); if (!teamIds.length) return toast('Choose at least one team.', 'bad'); if (await attempt(() => call('assignWord', { teamIds, seconds: +x.get('seconds'), lives: +x.get('lives'), ...(entry ? { entry } : w === '=' ? { sameWord: true, difficulty: x.get('level') } : w ? { entryId: w } : { difficulty: x.get('level') }) }), `Sent to ${plural(teamIds.length, 'team')}`)) d.close(); };
    f.onsubmit = e => { e.preventDefault(); send(); }; $('[data-ok]', d).onclick = e => busy(e.currentTarget, () => send()); $('[data-own]', d).onclick = () => editor(api, null, send, 'New question');
  }
  function projectDialog() {
    const p = room.projection, d = dialog({ title: 'Classroom projection', wide: true, body: `<div class="stack"><div class="rowline"><a class="btn go" href="${esc(projUrl)}" target="_blank" ${isDemo ? 'rel="opener"' : ''}>${icon('screen')}<span>Open projection window</span></a>${button('copy', 'Copy link', 'data-copy')}</div><p class="note">On another computer: room code <b>${info.code}</b>, projection key <b style="overflow-wrap:anywhere">${info.projectionKey}</b></p>
      <h3>Layout</h3><div class="allgrid">${[['arena', 'Five-Team Arena'], ['leaderboard', 'Leaderboard View'], ['spotlight', 'Team Spotlight']].map(([v, l]) => button('', l, `data-layout="${v}"`, p.layout === v ? 'on' : '')).join('')}</div>
      <label class="field"><span>Team in the spotlight</span><select data-spot>${ids().map(id => `<option value="${id}" ${p.spotlight === id ? 'selected' : ''}>${esc(room.teams[id].name)}</option>`).join('')}</select></label><label class="check"><input type="checkbox" data-hide ${p.hideLetters ? 'checked' : ''}><span>Hide letters and guesses on the projection, so teams cannot copy</span></label></div>` });
    d.addEventListener('click', async e => { const b = e.target.closest('[data-layout]'); if (b && await run(b, 'setRoom', { layout: b.dataset.layout })) $$('[data-layout]', d).forEach(x => x.classList.toggle('on', x === b)); if (e.target.closest('[data-copy]')) copyText(projUrl); });
    d.addEventListener('change', e => { if ('spot' in e.target.dataset) run(null, 'setRoom', { spotlight: e.target.value, layout: 'spotlight' }).then(() => $$('[data-layout]', d).forEach(x => x.classList.toggle('on', x.dataset.layout === 'spotlight'))); if ('hide' in e.target.dataset) run(null, 'setRoom', { hideLetters: e.target.checked }); });
  }
  /* for a team that arrives late or lost its page */
  function joinDialog() {
    const free = ids().filter(i => room.teams[i].seat === 'open').map(i => esc(room.teams[i].name));
    const d = dialog({ title: 'Join code', body: `<div class="stack mid">${isDemo ? '<p class="note">The demonstration only runs on this device.</p>' : `<div class="qr">${qr(joinUrl)}</div>`}<div class="bigcode">${info.code}</div><p>${room.locked ? 'The room is locked. Unlock it to let a new device in.' : free.length ? `Free teams: ${free.join(', ')}` : 'Every team has its device. To move a team to another one, disconnect it first and then allow it back in.'}</p></div>`, actions: button('copy', 'Copy join link', 'data-copy', 'plain') });
    $('[data-copy]', d).onclick = () => copyText(joinUrl);
  }
  function boardDialog() {
    const scores = () => Object.fromEntries(ids().filter(i => views[i]).map(i => [i, views[i].stats]));
    const d = dialog({ title: 'Leaderboard', wide: true, body: `<label class="check"><input type="checkbox" ${room.leaderboard ? 'checked' : ''}><span>Teams can see the leaderboard on their devices</span></label><div data-b style="margin-top:12px"></div>`, actions: button('screen', 'Show on projection', 'data-p', 'go') });
    const p = () => { const h = leaderboard(room.teams, scores()); if (h !== $('[data-b]', d).dataset.h) { $('[data-b]', d).dataset.h = h; $('[data-b]', d).innerHTML = h; } }; p(); const t = setInterval(p, 500); d.addEventListener('close', () => clearInterval(t));
    $('input', d).onchange = e => run(null, 'setRoom', { leaderboard: e.target.checked }); $('[data-p]', d).onclick = e => run(e.currentTarget, 'setRoom', { layout: 'leaderboard' }, 'The projection shows the leaderboard');
  }
  let logBox = null;
  function paintLog() { if (!logBox) return; $('.log', logBox).innerHTML = Object.entries(events).sort((a, b) => b[0].localeCompare(a[0])).map(([, e]) => `<div><span>${new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span><span>${esc(room.teams[e.teamId]?.name)}</span><span>${esc(e.letter ? lastAction({ type: e.result, letter: e.letter }) : lastAction({ type: e.result, value: e.value ?? 0 }) || e.action)}</span></div>`).join('') || '<p class="note">Nothing has happened yet.</p>'; }

  function buildDash() {
    panels = {};
    const bar = [['startGame', 'play', 'Start All'], ['pauseAll', 'pause', 'Pause All'], ['resumeAll', 'play', 'Resume All'], ['nextRound', 'next', 'Next Round'], ['restartRound', 'restart', 'Restart Round'], ...(room.mode === 'controlled' ? [['assign', 'send', 'Assign Word']] : []), ['shuffleWords', 'shuffle', 'Shuffle Words'], ['board', 'trophy', 'Leaderboard'], ['join', 'qr', 'Join Code'], ['answers', 'eye', 'Show Answers'], ['lock', 'lock', 'Lock Room'], ['project', 'screen', 'Project Mode'], ['full', 'full', 'Full Screen'], ['resetGame', 'back', 'Reset Game'], ['endGame', 'stop', 'End Game']];
    ui = node(`<div class="dash"><header class="dhead glass"><h1><span>${esc(room.name)}</span><small>${MODE_NAMES[room.mode]}</small></h1><button type="button" class="stat" data-g="join" title="Show the join code"><small>Room code</small><b>${info.code}</b></button><div class="stat"><small>Round</small><b data-round></b></div><div class="stat" data-clock><small>Time</small><b></b></div><div class="stat"><small>Connected</small><b data-on></b></div><span class="pill" data-net role="status"></span>${iconButton('clock', 'Activity log', 'data-g="log"')}${iconButton('gear', 'Settings', 'data-g="settings"')}${iconButton('back', 'Leave dashboard (the game keeps running)', 'data-g="exit"')}</header><section class="arena"></section><nav class="dbar glass" aria-label="Whole-class controls">${bar.map(([a, i, l]) => button(i, l, `data-g="${a}"`, a === 'endGame' ? 'danger' : '')).join('')}</nav></div>`);
    for (const id of ids()) {
      const p = panels[id] = createPanel(id, { tools: `<div class="tools">${iconButton('full', 'Enlarge this team', 'data-op="big"')}${iconButton('pause', 'Pause', 'data-op="toggle"')}${iconButton('hint', 'Give a hint', 'data-op="hintTeam"')}${iconButton('plus', 'Add 15 seconds', 'data-op="more"')}${iconButton('minus', 'Deduct 15 seconds', 'data-op="less"')}${iconButton('more', 'All controls', 'data-op="menu"')}</div>` });
      p.el.append(node(`<div class="alltools">${teamButtons()}</div>`)); $('.arena', ui).append(p.el);
      p.el.addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (b) teamOp(b, b.dataset.op === 'toggle' ? (views[id]?.phase === 'paused' ? 'resumeTeam' : 'pauseTeam') : b.dataset.op, id); else if (big && big !== id) { big = id; paintDash(); } });
    }
    ranking = createRanking(); $('.arena', ui).append(ranking.el); app.replaceChildren(ui);
    ui.addEventListener('click', async e => {
      const b = e.target.closest('[data-g]'); if (!b) return; const a = b.dataset.g;
      if (a === 'log') { logBox = dialog({ title: 'Activity log', wide: true, body: '<div class="log"></div>' }); logBox.addEventListener('close', () => { logBox = null; }); return paintLog(); }
      if (a === 'settings') return settingsDialog(); if (a === 'full') return toggleFullscreen(); if (a === 'project') return projectDialog(); if (a === 'board') return boardDialog(); if (a === 'join') return joinDialog(); if (a === 'assign') return assignDialog(ids()); if (a === 'exit') { close(); return exit(); }
      if (a === 'answers') { answers = !answers; return paintDash(); }
      if (a === 'lock') return run(b, 'setRoom', { locked: !room.locked }, room.locked ? 'Room unlocked' : 'Room locked');
      if (a === 'nextRound') { const busyTeams = ids().filter(i => ['playing', 'paused'].includes(views[i]?.phase)); if (busyTeams.length && !await confirmBox('Go to the next round?', `${plural(busyTeams.length, 'team is', 'teams are')} still working. Their word will count as not finished.`, 'Next round', false)) return; return run(b, 'nextRound', { round: room.round }); }
      if (a === 'restartRound' && !await confirmBox('Restart this round for every team?', 'Points from this round are taken back and the clock starts again.', 'Restart round')) return;
      if (a === 'resetGame' && !await confirmBox('Reset the whole game?', 'All scores and results go back to zero and teams return to the lobby.', 'Reset game')) return;
      if (a === 'endGame' && !await confirmBox('End the game?', 'Play stops for every team and the final report is saved.', 'End game')) return;
      run(b, a, {}, { shuffleWords: 'Upcoming words shuffled', pauseAll: 'All teams paused', resumeAll: 'All teams resumed' }[a]);
    });
  }
  function paintDash() {
    const list = ids(), q = s => $(s, ui), now = api.now(), some = ph => list.some(i => views[i]?.phase === ph); if (big && !list.includes(big)) big = null;
    const arena = q('.arena'); arena.dataset.n = list.length; arena.classList.toggle('focus', !!big); arena.style.setProperty('--m', Math.max(1, list.length - 1));
    for (const id of list) {
      const v = views[id], el = panels[id].el, live = ['playing', 'paused'].includes(v?.phase); el.classList.toggle('big', big === id);
      panels[id].update({ view: v, pres: pres[id], team: room.teams[id], room, answer: answers ? v?.answer : null }, now);
      const tg = $('[data-op=toggle]', el), paused = v?.phase === 'paused'; if (tg.dataset.p !== String(paused)) { tg.dataset.p = paused; tg.innerHTML = icon(paused ? 'play' : 'pause'); tg.title = tg.ariaLabel = paused ? 'Resume' : 'Pause'; }
      const off = { pauseTeam: v?.phase !== 'playing', resumeTeam: !paused, toggle: !live, hintTeam: v?.phase !== 'playing', more: !live || v.durationMs == null, less: !live || v.durationMs == null, skipTeam: !live, revealTeam: !live, resetTeam: !v?.mask || v.phase === 'done', disconnectTeam: room.teams[id].seat !== 'taken', allowTeam: room.teams[id].seat === 'open' };
      for (const b of $$('[data-op]', el)) if (b.dataset.op in off) b.disabled = off[b.dataset.op];
      const l = $('.alltools [data-op=big] span', el); if (l) l.textContent = big === id ? 'Show all teams' : 'Enlarge';
    }
    ranking.update(room.teams, Object.fromEntries(list.filter(i => views[i]).map(i => [i, views[i].stats])));
    q('[data-round]').textContent = room.totalRounds ? `${room.round} of ${room.totalRounds}` : room.mode === 'marathon' ? 'Marathon' : 'Open';
    q('[data-on]').textContent = `${list.filter(i => conn[i] === 'online').length} of ${list.length}`;
    const net = q('[data-net]'); net.className = `pill ${online ? 'on' : 're'}`; net.textContent = online ? 'Live' : 'Reconnecting';
    const g = (a, off) => { const b = q(`[data-g=${a}]`); if (b) b.disabled = off; }, name = (a, ic, t) => { const b = q(`[data-g=${a}]`); if (b.dataset.t !== t) { b.dataset.t = t; b.innerHTML = `${icon(ic)}<span>${t}</span>`; } };
    g('startGame', true); g('pauseAll', !some('playing')); g('resumeAll', !some('paused')); g('nextRound', !room.wager && (!room.totalRounds || room.round >= room.totalRounds)); name('nextRound', 'next', room.wager ? 'Final Word' : 'Next Round'); g('restartRound', !list.some(i => views[i]?.mask));
    name('answers', answers ? 'eyeoff' : 'eye', answers ? 'Hide Answers' : 'Show Answers'); name('lock', room.locked ? 'unlock' : 'lock', room.locked ? 'Unlock Room' : 'Lock Room'); q('[data-g=answers]').classList.toggle('on', answers); q('[data-g=lock]').classList.toggle('on', !!room.locked);
  }
  const timer = setInterval(() => {
    if (gone || !room) return; const now = api.now();
    if (screen === 'lobby') return draw(); if (screen !== 'dash') return;
    const left = Object.values(panels).map(p => p.tick(now)).filter(x => x != null), c = $('[data-clock] b', ui);
    c.textContent = room.autoNextAt ? `Next in ${Math.max(0, Math.ceil((room.autoNextAt - now) / 1000))}` : room.wager ? clock(Math.max(0, room.wager - now)) : left.length ? clock(Math.max(...left)) : room.roundOver ? 'Round over' : '\u2013';
    const due = room.wager && now >= room.wager || room.autoNextAt && now >= room.autoNextAt || Object.values(views).some(v => v?.phase === 'playing' && v.deadline && now >= v.deadline);
    if (due && Date.now() > tickAt) { tickAt = Date.now() + 1500; api.call('tick', { roomId }).catch(() => {}); }
    if (ids().some(id => connection(pres[id], room.teams[id].seat, now) !== conn[id])) draw();
  }, 250);

  /* ---- results ---- */
  const saved = () => `results/${api.uid}/${roomId}${room.game ? `-${room.game}` : ''}`, replay = { room: true, go: (b, words) => run(b, 'replayWords', { ids: words.map(w => w.id) }, `Ready to replay ${plural(words.length, 'word')}`) };
  function crown(page) { const h = podium(room.teams, Object.fromEntries(ids().filter(i => views[i]).map(i => [i, views[i].stats]))); if (!h) return; const box = node(`<div class="noprint" style="padding-top:12px">${h}<div class="rowline" style="justify-content:center;margin-top:12px">${button('trophy', 'Show the winners\u2019 ceremony', 'data-cere')}</div></div>`); page.prepend(box); $('[data-cere]', box).onclick = () => ceremony(() => ({ teams: room.teams, scores: Object.fromEntries(ids().filter(i => views[i]).map(i => [i, views[i].stats])) }), { host: true }); }
  async function buildEnd() {
    $$('dialog[open]').forEach(d => d.close());
    ui = node(`<div><header class="tbar">${brand('tb')}<h1 class="grow" style="font-size:1.4rem">Game finished</h1>${button('restart', 'Play again with these teams', 'data-again', 'go')}${button('trash', 'Close room', 'data-del')}${button('back', 'Control center', 'data-exit', 'plain')}</header><div class="page"><p>Preparing the report\u2026</p></div></div>`);
    app.replaceChildren(ui); const page = $('.page', ui);
    $('[data-exit]', ui).onclick = () => { close(); exit(); }; $('[data-again]', ui).onclick = async e => { if (await confirmBox('Play again?', 'Scores go back to zero. This report stays under Past sessions.', 'Play again', false)) run(e.target.closest('button'), 'resetGame'); };
    $('[data-del]', ui).onclick = async e => { if (await confirmBox('Close this room?', 'The code stops working. The saved report is kept.', 'Close room')) run(e.target.closest('button'), 'deleteRoom'); };
    for (let i = 0; i < 12 && !gone; i++) { const r = await api.read(saved()).catch(() => null); if (r) { report(page, r, null, replay); return crown(page); } await new Promise(f => setTimeout(f, 500)); }
    const r = await attempt(() => call('getReport')); if (r) { report(page, r, null, replay); crown(page); }
  }
}
