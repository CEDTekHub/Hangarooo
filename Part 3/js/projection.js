import './install.js';
import { $, node, esc, clock, iconButton, toggleFullscreen, settingsDialog, teamVars } from './core.js';
import { voice } from './voice.js';
import { connect, isDemo } from './backend.js';
import { ceremony, closeCeremony } from './ceremony.js';
import { audio } from './audio.js';
import { createPanel, connection, MODE_NAMES, LEVELS } from './panel.js';
import { createRanking, leaderboard, podium, standings } from './ranking.js';
import { crewSvg } from './characters.js';
import { setWorld, worldOf } from './worlds.js';
import { wipe, slam, burst } from './fx.js';
import { brand } from './brand.js';
import { T, live, langTabs, allowChinese } from './zh.js';
import { joinLink, qr } from './qr.js';
setWorld('jungle');

const app = $('#app'), show = html => { const n = node(html); app.replaceChildren(n); return n; };
if (isDemo) document.body.append(node('<div class="demo-flag">Demonstration on this device, not live multiplayer</div>'));
function ask(message = '') {
  const c = show(`<div class="card-page"><section class="card glass">${brand('pj')}<h1>Classroom Projection</h1><p class="note">The easiest way in is the Project button in the Teacher Control Center. On a separate computer, type both codes from that window.</p>
    <form class="stack"><label class="field"><span>Room code</span><input name="code" class="codebox" maxlength="8" autocomplete="off" required></label><label class="field"><span>Projection key</span><input name="key" autocomplete="off" required></label><p class="feedback bad" role="alert">${esc(message)}</p><button class="btn go">Show the arena</button><a class="btn plain" href="index.html">Back to the start</a></form></section></div>`);
  $('form', c).onsubmit = e => { e.preventDefault(); location.hash = `code=${encodeURIComponent(e.target.code.value.trim())}&key=${encodeURIComponent(e.target.key.value.trim())}`; start(); };
}
let api, running = false;
async function start() {
  if (running) return;
  const h = new URLSearchParams(location.hash.slice(1)); let code = h.get('code'), key = h.get('key');
  try { api ??= await connect('projection'); await api.guest(); } catch (e) { return ask(e.message); }
  if (api.quick) { await api.world.fill(api.quick.roomId, api.quick.code); await api.quick.start(); code = api.quick.code; key = api.quick.projectionKey; }
  if (!code || !key) return ask();
  try { running = true; run((await api.call('joinProjection', { code, key })).roomId); } catch (e) { running = false; ask(e.message); }
}
function run(roomId) {
  const base = `rooms/${roomId}`, ui = show(`<div class="proj"><header class="phead glass">${brand('pj')}<h1></h1><div class="stat"><small>Room code</small><b data-code></b></div><div class="stat"><small>Round</small><b data-round></b></div><div class="stat"><small>Time</small><b data-time></b></div><div class="stat"><small>Teams online</small><b data-on></b></div>${iconButton('sound', 'Sound settings', 'data-set')}${iconButton('full', 'Full screen', 'data-full')}</header><section class="pjoin" hidden></section><section class="arena" hidden></section><section class="pboard" hidden></section></div>`);
  $('[data-full]', ui).onclick = toggleFullscreen; $('[data-set]', ui).onclick = settingsDialog;
  const arena = $('.arena', ui), board = $('.pboard', ui), lobby = $('.pjoin', ui), panels = {}, views = {}, ranking = createRanking({ onLead: id => voice.say(voice.has(`${room.teams[id].name} take the lead!`) ? `${room.teams[id].name} take the lead!` : 'We have a new leader!', { level: 2, after: 900 }) }); let room = null, pres = {}, html = '', shown = '', turning = false, here = {};
  const fail = (_, e) => { if (e) location.reload(); };
  const roundLevel = () => { const l = new Set(Object.values(views).map(v => v?.difficulty).filter(Boolean)); return l.size === 1 && ['same', 'different'].includes(room?.mode) ? LEVELS[[...l][0]] : 0; };
  api.listen(`${base}/publicState`, (v, e) => {
    if (e) return fail(v, e);
    if (!v) return ask('This room has closed.');
    if (room && !room.roundOver && v.roundOver && v.status === 'active') { audio.play('complete'); voice.say('Round complete!', { level: 2, after: 1000 }); } if (room && room.status !== 'ended' && v.status === 'ended') setTimeout(async () => { if (await celebrate()) return; audio.play('victory'); setTimeout(sayWinner, 2600); [400, 1100, 1900].forEach((t, i) => setTimeout(() => burst(innerWidth * [.5, .25, .75][i], innerHeight * .4, 120), t)); }, 700); if (v.status !== 'ended') closeCeremony();
    if (v.wager && !room?.wager && room) { audio.play('wager'); voice.say('Final wager! Choose how many points to risk.', { level: 3, after: 1300 }); setTimeout(() => slam(T('Final wager!'), T('How many points will you risk?'), { sound: null }), 200); }
    if (room?.wager && !v.wager && v.status === 'active') { voice.say('Final word!', { level: 3, after: 1200 }); slam(T('Final word!'), T('Give it your best')); }
    const round = !v.wager && room && v.status === 'active' && v.round > (room.status === 'active' ? room.round : 0) || room?.status === 'lobby' && v.status === 'active';
    room = v; allowChinese(v.chinese !== false); setWorld(worldOf(v)); audio.effectsAllowed = true; if (round) voice.say(room.mode === 'marathon' ? 'Go!' : room.mode === 'controlled' ? 'Game on!' : `Round ${room.round}!`, { level: 3, after: 1300 }); if (round) setTimeout(() => slam(T(room.mode === 'marathon' ? 'Go!' : room.mode === 'controlled' ? 'New word!' : `Round ${room.round}`), T(MODE_NAMES[room.mode]), { level: roundLevel() }), turning ? 0 : 420);
    if (!Object.keys(panels).length) for (const id of Object.keys(v.teams)) { panels[id] = createPanel(id); arena.append(panels[id].el); api.listen(`${base}/teams/${id}/projection`, x => { const was = views[id]; views[id] = x; if (x?.outcome === 'solved' && was && was.outcome !== 'solved' && shown === 'arena') { const r = panels[id].el.getBoundingClientRect(); burst(r.x + r.width / 2, r.y + r.height / 2, 70); } draw(); }); }
    if (!ranking.el.isConnected) arena.append(ranking.el);
    draw();
  });
  api.listen(`${base}/presence`, v => { pres = v ?? {}; draw(); });
  function draw() {
    if (!room) return;
    const ids = Object.keys(panels), layout = room.projection.layout, want = room.status === 'ended' ? 'end' : room.status === 'lobby' ? 'lobby' : layout === 'leaderboard' ? 'board' : 'arena';
    if (turning) return; if (want !== shown) { const go = () => { turning = false; shown = want; draw(); }; if (!shown) return go(); turning = true; return wipe(go); }
    if (shown === 'lobby') paintLobby();
    $('h1', ui).textContent = room.status === 'ended' ? 'Final results' : room.name; $('[data-code]', ui).textContent = room.code;
    $('[data-round]', ui).textContent = room.totalRounds ? `${room.round}/${room.totalRounds}` : room.mode === 'marathon' ? 'Marathon' : MODE_NAMES[room.mode].split(' ')[0] === 'Teacher-Controlled' ? 'Challenge' : room.round;
    board.hidden = !['board', 'end'].includes(shown); arena.hidden = shown !== 'arena'; lobby.hidden = shown !== 'lobby';
    const stats = Object.fromEntries(ids.filter(i => views[i]).map(i => [i, views[i].stats])); ranking.el.hidden = !room.leaderboard; arena.classList.toggle('norank', !room.leaderboard); if (shown === 'arena') ranking.update(room.teams, stats);
    arena.dataset.n = ids.length; arena.classList.toggle('focus', layout === 'spotlight'); arena.style.setProperty('--m', Math.max(1, ids.length - 1));
    for (const id of ids) { panels[id].el.classList.toggle('big', layout === 'spotlight' && room.projection.spotlight === id); panels[id].update({ view: views[id], pres: pres[id], team: room.teams[id], room }, api.now()); }
    if (!board.hidden) { const next = (shown === 'end' ? podium(room.teams, stats) : '') + leaderboard(room.teams, stats) + (shown === 'end' && podium(room.teams, stats) ? '<button type="button" class="btn plain again" data-cere>Show the ceremony again</button>' : ''); if (next !== html) { html = next; board.innerHTML = next; } }
  }
  const finals = () => (Object.keys(panels).every(i => views[i]?.stats) ? { teams: room.teams, scores: Object.fromEntries(Object.keys(panels).map(i => [i, views[i].stats])) } : null), celebrate = () => ceremony(finals, { host: true });
  board.onclick = e => { if (e.target.closest('[data-cere]')) celebrate(); };
  function sayWinner() {
    const list = standings(room.teams, Object.fromEntries(Object.entries(views).map(([i, x]) => [i, x?.stats]))), tie = list[1]?.score === list[0]?.score, line = `The winners are ${list[0]?.name ?? room.teams[list[0]?.id]?.name}!`;
    voice.say([tie ? 'It\'s a tie! What a game!' : voice.has(line) ? line : 'We have a winner!', 'Great game, everyone! Thank you for playing.'], { level: 4 });
  }
  /* the waiting screen: a code to scan, and each team's character walking in as it joins */
  function paintLobby() {
    const online = Object.fromEntries(Object.keys(room.teams).map(id => [id, connection(pres[id], room.teams[id].seat, api.now()) === 'online'])), key = JSON.stringify([online, room.teams, room.code, room.locked]);
    if (lobby.dataset.key === key) return; lobby.dataset.key = key;
    lobby.innerHTML = `<div class="how glass">${langTabs()}${isDemo ? '<p class="note">The demonstration has no picture code, because it only runs on this device.</p>' : `<h2>${live(room.locked ? 'Room locked' : 'Scan to join')}</h2><div class="qr">${qr(joinLink(room.code))}</div>`}<p>${live('or type the room code')}</p><div class="bigcode">${esc(room.code)}</div></div>
      <div class="seats">${Object.entries(room.teams).map(([id, t]) => `<div style="${teamVars(t.color)}" class="${online[id] && here[id] === false ? 'in' : ''}"><div class="${online[id] ? '' : 'away'}">${crewSvg(t, online[id] ? 'happy' : 'idle')}</div><span>${esc(t.name)}</span><span class="pill ${online[id] ? 'play' : ''}">${online[id] ? 'Ready' : 'Waiting'}</span></div>`).join('')}</div>`;
    if (Object.keys(online).some(id => online[id] && here[id] === false)) { audio.play('connect'); const id = Object.keys(online).find(k => online[k] && here[k] === false), line = `${room.teams[id].name} joined the game!`; voice.say([voice.has(line) ? line : 'Another team is in!', Object.values(online).every(Boolean) && 'All teams are ready!'], { level: 2, after: 450 }); } here = online;
  }
  setInterval(() => {
    if (!room) return; if (shown === 'lobby') paintLobby();
    const now = api.now(), left = Object.values(panels).map(p => p.tick(now)).filter(x => x != null);
    $('[data-time]', ui).textContent = room.autoNextAt ? `Next in ${Math.max(0, Math.ceil((room.autoNextAt - now) / 1000))}` : room.wager ? clock(Math.max(0, room.wager - now)) : room.status === 'active' && left.length ? clock(Math.max(...left)) : '\u2013';
    $('[data-on]', ui).textContent = `${Object.keys(room.teams).filter(id => connection(pres[id], room.teams[id].seat, now) === 'online').length}/${Object.keys(room.teams).length}`;
    if (isDemo && (room.wager && now >= room.wager || room.autoNextAt && now >= room.autoNextAt || Object.values(views).some(v => v?.phase === 'playing' && v.deadline && v.deadline <= now))) api.call('tick', { roomId }).catch(() => {});
  }, 250);
}
start();
