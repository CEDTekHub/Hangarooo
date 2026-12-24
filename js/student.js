import { $, $$, node, esc, button, iconButton, attempt, busy, toast, actionId, clock, settingsDialog, confirmBox, teamVars, toggleFullscreen, prefs, dialog } from './core.js';
import { connect, isDemo, remembered } from './backend.js';
import './install.js';
import { voice } from './voice.js';
import { mountScene, icon } from './art.js';
import { crewSvg, lookOf, portrait } from './characters.js';
import { fillWardrobe, wardrobe } from './wardrobe.js';
import { setWorld, worldOf } from './worlds.js';
import { brand } from './brand.js';
import { T, cat, live, langTabs, allowChinese, chinese } from './zh.js';
import { ceremony, closeCeremony } from './ceremony.js';
import { audio } from './audio.js';
import { wipe, slam, burst } from './fx.js';
import { scan } from './scan.js';
import { drawPuzzle, watchPuzzle, blockRow, LEVELS, driveScene, showJoeys, outcomeText, MODE_NAMES, POWER_NAMES, POWER_ICONS } from './panel.js';
import { leaderboard, podium, race, standings, ordinal } from './ranking.js';
import { LETTERS, remaining, FINISHED, POWER, OUTFITS } from './shared/engine.js';

const app = $('#app'), logo = brand('card');
/* the characters that look over the top of a window */
const peek = `<div class="peek" aria-hidden="true">${[['koala', 'happy', 'headphones', '#2d7de0'], ['roo', 'victory', 'crown', '#8557d6'], ['turtle', 'happy', 'none', '#dc9a06']].map(([a, p, h, c]) => `<span style="--team:${c}">${crewSvg(a, p, h)}</span>`).join('')}</div>`;
setWorld('reef');
const show = html => { const n = node(html); app.replaceChildren(n); return n; };
const card = html => show(`<div class="card-page"><section class="card glass">${html}</section></div>`);
if (isDemo) document.body.append(node('<div class="demo-flag">Demonstration on this device, not live multiplayer</div>'));
let api;

/* ---------- 1. code ---------- */
function askCode(message = '') {
  const c = card(`${peek}${logo}${langTabs()}<h1>${live('Join a Game')}</h1><form class="stack"><label class="field">${live('Room code from your teacher')}<input class="codebox" name="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
    <p class="feedback bad" role="alert">${message ? live(message) : ''}</p><button class="btn go">Find my game</button>${button('qr', 'Scan the QR code', 'data-scan')}<a class="btn plain" href="index.html">Back to the start</a></form>`);
  $('[data-scan]', c).onclick = async () => { const code = await scan(); if (code) find(code); };
  $('form', c).onsubmit = e => { e.preventDefault(); busy($('.btn', c), () => find(e.target.code.value)); };
  if (matchMedia('(hover:hover)').matches) $('.codebox', c).focus();   // on a phone the keyboard would hide the scan button
}
async function find(code) {
  try {
    await api.guest();
    const room = await api.call('lookupRoom', { code });
    if (room.you?.role === 'player' || room.you?.role === 'spectator') return enter({ code, roomId: room.roomId, teamId: room.you.teamId, role: room.you.role });
    pickTeam(code, room);
  } catch (e) { askCode(e.message); }
}

/* ---------- 2. team ---------- */
function pickTeam(code, room, message = '') {
  allowChinese(room.chinese !== false);
  const c = card(`${langTabs()}<h1>${esc(room.name)}</h1>${room.subject ? `<p class="note" style="text-align:center">${esc(room.subject)}</p>` : ''}
    ${room.requireTeamCode ? `<label class="field">${live('Team access code from your teacher')}<input name="access" inputmode="numeric" maxlength="4" autocomplete="off"></label>` : ''}
    ${room.allowNicknames ? `<label class="field">${live('Team nickname (optional)')}<input name="nick" maxlength="20" autocomplete="off"></label>` : ''}
    <p class="feedback bad" role="alert">${message || room.locked ? live(message || 'The teacher has locked this room.') : ''}</p><p class="ask">${live('Choose your team')}</p>
    <div class="picks">${Object.entries(room.teams).map(([id, t]) => { const free = t.seat === 'open'; return `<button type="button" class="pick" data-team="${id}" style="${teamVars(t.color)}" ${free || (room.allowSpectators && t.seat === 'taken') ? '' : 'disabled'} data-watch="${free ? '' : 1}"><span class="em">${portrait(t)}</span><b>${esc(t.name)}</b><span class="pill ${free ? 'play' : ''}">${free ? 'Join' : t.seat === 'taken' ? (room.allowSpectators ? 'Watch' : 'Taken') : 'Closed'}</span></button>`; }).join('')}</div>
    <div class="rowline">${button('restart', 'Refresh', 'data-refresh', 'plain grow')}${button('back', 'Different code', 'data-back', 'plain grow')}</div>`);
  if (!message) voice.say('Choose your team.', { after: 350 });
  c.onclick = e => {
    const b = e.target.closest('[data-team]');
    if (e.target.closest('[data-back]')) return askCode();
    if (e.target.closest('[data-refresh]')) return find(code);
    if (b) busy(b, async () => {
      try {
        const r = await api.call('joinTeam', { code, teamId: b.dataset.team, spectator: !!b.dataset.watch, accessCode: $('[name=access]', c)?.value, nickname: $('[name=nick]', c)?.value });
        enter({ code, roomId: r.roomId, teamId: r.teamId, role: r.role });
      } catch (err) {
        const again = await api.call('lookupRoom', { code }).catch(() => null);
        if (again) pickTeam(code, again, err.message); else askCode(err.message);
      }
    });
  };
}

/* ---------- 3. in the room ---------- */
function enter(seat) {
  remembered.set({ code: seat.code });
  audio.play('connect');
  const base = `rooms/${seat.roomId}`, offs = [];
  let room = null, view = null, prev = null, media = null, scores = {}, online = true, pending = new Set(), ui = null, screen = '', tickAt = 0, warned = '', ticked = 0, chain = Promise.resolve(), gone = false, scoreOffs = [], turning = false, placed = 0;
  const watch = seat.role === 'spectator', team = () => room.teams[seat.teamId];
  const leave = () => { gone = true; offs.forEach(f => f()); scoreOffs.forEach(f => f()); clearInterval(timer); audio.music(false); voice.hush(); };

  offs.push(api.presence(seat.roomId, seat.teamId, seat.role));
  offs.push(api.onOnline(on => { if (online && !on) toast(T('Connection lost. Hold on, reconnecting.'), 'bad'); if (online !== on) voice.say(on ? 'You\'re back online!' : 'Connection lost. Hold on.', { level: 3, after: 300 }); online = on; draw(); }));
  offs.push(api.listen(`${base}/members/${api.uid}`, m => {
    if (gone || !m && !room) return;
    if (!m) { leave(); remembered.clear(); return askCode('This room has closed.'); }
    if (m.role === 'removed') { leave(); removed(m.reason); }
  }));
  offs.push(api.listen(`${base}/publicState`, v => {
    if (gone) return;
    if (!v) { if (room) { leave(); remembered.clear(); askCode('This room has closed.'); } return; }
    room = v; allowChinese(v.chinese !== false); audio.effectsAllowed = v.sound !== false; setWorld(worldOf(v));
    if (v.leaderboard && !scoreOffs.length) scoreOffs = Object.keys(v.teams).map(id => api.listen(`${base}/teams/${id}/score`, s => { if (s) scores[id] = s; standing(); draw(); }));
    if (!v.leaderboard && scoreOffs.length) { scoreOffs.forEach(f => f()); scoreOffs = []; scores = {}; }
    draw();
  }));
  offs.push(api.listen(`${base}/teams/${seat.teamId}/student`, v => { if (gone || !v) return; prev = view; view = v; pending.clear(); react(); draw(); }));
  offs.push(api.listen(`${base}/media/${seat.teamId}`, v => { media = v; draw(); }));

  function removed(reason) {
    const c = card(`<div class="star">${crewSvg(team(), 'rest')}</div><h1>${live(reason === 'replaced' ? 'This team was opened for a new device' : 'Your teacher disconnected this team')}</h1><p class="note" style="text-align:center">${live('Ask your teacher to press Allow back in, then tap the button.')}</p>${button('plug', 'Try to come back', 'data-again', 'go')}${button('back', 'Different game', 'data-other', 'plain')}`);
    if (room) c.style.cssText = teamVars(team().color); let done = false;
    const again = async quiet => { if (done) return; try { const r = await api.call('joinTeam', { code: seat.code, teamId: seat.teamId, spectator: watch }); done = true; off(); enter({ ...seat, ...r }); } catch (e) { if (!quiet) toast(e.message, 'bad'); if (e.code === 'bad-team-code') { done = true; off(); find(seat.code); } } };
    // the teacher's "Allow back in" reopens the seat; the first device waiting for it returns by itself
    let first = true; const off = api.listen(`${base}/publicState/teams/${seat.teamId}/seat`, s => { if (!first && s === 'open' && !done) again(true); first = false; });
    $('[data-again]', c).onclick = e => busy(e.currentTarget, () => again(false)); $('[data-other]', c).onclick = () => { done = true; off(); remembered.clear(); askCode(); };
  }

  /* where this team stands; a change is announced once, quietly enough not to cover the letters */
  function standing() {
    if (!room?.leaderboard || !room.teams) return; const list = standings(room.teams, scores), me = list.find(r => r.id === seat.teamId); if (!me || list.length < 2) return;
    const now = me.score > 0 && me.rank === 1 && list[1].score < me.score ? 1 : me.rank === 1 ? 2 : me.rank; if (placed && now === 1 && placed !== 1 && screen === 'game') { toast(T('Your team takes the lead!'), 'good'); audio.play('lead'); voice.say('Your team takes the lead!', { level: 2, after: 900 }); } placed = now;
  }
  /* what the voice says about the change that has just arrived */
  const clueLine = () => (prefs.get('clues', true) && view.phase === 'playing' ? view.clue : ''), pick = L => L[Math.floor(Math.random() * L.length)];
  const PRAISE = ['Excellent! You solved it!', 'Wonderful! You reached the flag!', 'Fantastic teamwork!', 'Brilliant! That\'s the word!'];
  function tell(old) {
    if (watch || room?.status === 'ended') return; const l = view.last, t = l.type, was = a => a && a !== 'The word was .' && voice.has(a) ? a : '';
    const done = view.outcome && view.outcome !== old.outcome, passed = view.previous && view.previous.seq !== old.previous?.seq && view.phase === 'playing';
    const out = done ? view.outcome : passed ? view.previous.outcome : '', word = was(`The word was ${(done ? view.reveal?.answer : view.previous?.answer) ?? ''}.`);
    if (out) { const head = { solved: pick(PRAISE), failed: 'Good try! You\'ll get the next one.', timeup: 'Time\'s up! Good effort.' }[out]; if (head || passed) voice.say([done && view.won > 0 ? 'You won your wager!' : done && view.won < 0 ? 'The wager is gone, but what a brave try!' : head, word, view.joeys > (old.joeys ?? 0) && 'Perfect word! A baby joey joined your team!', passed && 'Here\'s a new word.', passed && clueLine()], { level: 3, after: out === 'solved' ? 1100 : 700 }); return; }
    if (t === 'wager') return voice.say('Final wager! Choose how many points to risk.', { level: 3, after: 1300 }); if (t === 'bet') return voice.say('Your wager is locked in.', { level: 2, after: 500 });
    if (t === 'power') return voice.say({ shield: 'Shield on!', double: 'Double points!', time: 'Twenty more seconds!', letter: view.choices ? 'One wrong answer is gone.' : 'Here\'s a free letter.' }[l.value], { level: 2, after: 450 });
    if (t === 'start') return voice.say([view.wager != null ? 'Final word!' : room.mode === 'controlled' ? 'New word!' : room.mode === 'marathon' ? 'Go!' : `Round ${view.round}!`, clueLine()], { level: 3, after: 1000 });
    if (t === 'reset' || t === 'skipped') return voice.say(['Here\'s a new word.', clueLine()].slice(t === 'reset' ? 1 : 0), { level: 3, after: 700 });
    if (t === 'paused') return voice.say('The game is paused.', { level: 3 }); if (t === 'resumed') return voice.say('And we\'re back!', { level: 3 });
    if (t === 'correct') { const n = audio.streak; return voice.say([`Yes, ${l.letter}!`, n === 3 && !l.earned ? 'You\'re on a roll!' : n === 5 ? 'Amazing streak!' : '', l.earned && { shield: 'You earned a shield!', double: 'You earned double points!', time: 'You earned extra time!', letter: 'You earned a free letter!' }[l.earned]], { after: 260 }); }
    if (l.shielded) return voice.say('Your shield saved you!', { level: 2, after: 600 });
    if (t === 'wrong') return voice.say([l.letter ? `There's no ${l.letter}.` : 'Not that one. Try again!', view.maxLives > 1 && view.lives === 1 ? 'Only one lantern left. Think carefully!' : ''], { after: 420 });
    if (view.choices && t.includes('hint')) return voice.say('One wrong answer is gone.', { after: 300 }); if (t === 'hint') voice.say('Here\'s a hint.', { after: 300 }); if (t === 'teacher-hint') voice.say('Your teacher gave you a letter.', { after: 300 });
  }
  function react() {
    if (!prev || view.rev <= prev.rev || !view.last || view.last.at === prev.last?.at) return;
    const { type } = view.last;
    if (view.outcome === 'solved' && prev.outcome !== 'solved' || view.previous?.outcome === 'solved' && view.previous.seq !== prev.previous?.seq) audio.play(room?.status === 'ended' ? 'victory' : 'complete');
    else if (type === 'wager') { audio.play('wager'); slam(T('Final wager!'), T('How many points will you risk?'), { sound: null }); }
    else if (type === 'bet') audio.play('bet'); else if (type === 'power') audio.play('power'); else if (type === 'wrong' && view.last.shielded) audio.play('block');
    else if (type === 'start' && view.wager != null) slam(T('Final word!'), T(view.wager ? `${view.wager} points are on the line` : 'Give it your best'), { level: LEVELS[view.difficulty] });
    else if (type === 'start' && view.round !== prev.round && room?.mode !== 'marathon') slam(T(room?.mode === 'controlled' ? 'New word!' : `Round ${view.round}`), T(room?.mode === 'controlled' ? 'Your teacher picked this one for you' : MODE_NAMES[room?.mode] ?? ''), { level: LEVELS[view.difficulty] });
    else if (type === 'start' && prev.phase === 'waiting') slam(T('Go!'), T('Solve as many words as you can'));
    else if (type === 'start' || type === 'reset') audio.play('start');
    else if (type === 'correct' || type.includes('hint')) { audio.play('correct'); if (view.last.earned) setTimeout(() => { audio.play('earn'); const b = $(`[data-power=${view.last?.earned ?? 'none'}]`, ui ?? document)?.getBoundingClientRect(); if (b) burst(b.x + b.width / 2, b.y, 26); }, 420); }
    else if (type === 'timeup' || view.outcome === 'timeup') audio.play('timeup');
    else if (type === 'wrong' || view.outcome === 'failed') audio.play('wrong');
    earned(prev); if (view.joeys > (prev.joeys ?? 0)) setTimeout(() => audio.play('joey'), 1500); tell(prev);
    if (view.outcome === 'solved' && prev.outcome !== 'solved' || view.previous?.outcome === 'solved' && view.previous.seq !== prev.previous?.seq) { const r = $('.puzzle', ui ?? document)?.getBoundingClientRect(); if (r) burst(r.x + r.width / 2, r.y + r.height / 2, 80); }
  }

  /* one guess at a time, in the order they were tapped */
  function send(letter, choice) {
    const isChoice = choice !== undefined; if (isChoice) letter = `#${choice}`; if (!canPlay() || !!view.choices !== isChoice || pending.has(letter) || (isChoice ? pending.size || tried(view).includes(choice) : view.guessed.includes(letter) || view.wrong.includes(letter))) return;
    const p = { roomId: seat.roomId, teamId: seat.teamId, ...(isChoice ? { choice } : { letter }), roundId: view.roundId, actionId: actionId() };
    pending.add(letter); draw();
    chain = chain.then(async () => {
      if (gone || view.roundId !== p.roundId) return;
      try { await api.call('guess', { ...p, rev: view.rev }); } catch (e) { pending.delete(letter); if (!['already-guessed', 'stale-round', 'not-playing'].includes(e.code)) toast(e.message, 'bad'); draw(); }
    });
  }
  const tried = v => Object.values(v.tried ?? {});
  const canPlay = () => !watch && online && view?.phase === 'playing' && remaining(view, api.now()) !== 0;
  const hint = b => busy(b, () => attempt(() => api.call('useHint', { roomId: seat.roomId, roundId: view.roundId, actionId: actionId() })));
  const spend = b => busy(b, () => attempt(() => api.call('usePower', { roomId: seat.roomId, roundId: view.roundId, power: b.dataset.power, actionId: actionId() })));
  const lockBet = b => busy(b, () => attempt(() => api.call('placeWager', { roomId: seat.roomId, amount: +$('[data-bet]', ui).value, actionId: actionId() })));
  const onKey = e => { if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const l = e.key.toUpperCase(); if (screen !== 'game' || !view) return; if (view.choices) { const i = /^[1-6]$/.test(l) ? l - 1 : /^[A-F]$/.test(l) ? 'ABCDEF'.indexOf(l) : -1; if (i >= 0 && i < Object.values(view.choices).length) send('', i); } else if (/^[A-Z]$/.test(l)) send(l); };
  const relang = () => { if (screen === 'game' && ui) { $('.powers', ui).dataset.h = ''; painted = null; } draw(); }; document.addEventListener('hangaroo:lang', relang); offs.push(() => document.removeEventListener('hangaroo:lang', relang));
  addEventListener('keydown', onKey); offs.push(() => removeEventListener('keydown', onKey));

  function draw() {
    if (gone || !room || !view) return;
    const want = room.status === 'ended' ? 'end' : room.status === 'lobby' ? 'lobby' : 'game';
    if (turning) return;
    if (want !== screen) {
      const build = () => { turning = false; if (gone) return; const now = room.status === 'ended' ? 'end' : room.status === 'lobby' ? 'lobby' : 'game'; played = screen === 'game'; screen = now; if (now !== 'end') closeCeremony(); ui = ({ lobby, end, game })[now](); draw(); };
      if (!screen) return build(); turning = true; return wipe(build);
    }
    if (screen === 'lobby') { $('[data-net]', ui).textContent = T(online ? 'Connected. Waiting for your teacher to start.' : 'Reconnecting\u2026'); dress(); audio.music(true); }
    if (screen === 'end') { const h = room.leaderboard ? podium(room.teams, scores) + leaderboard(room.teams, scores, { compact: true }) : '', box = $('.ranks', ui); if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; $('.star', ui).hidden = !!$('.podium', box); } }
    if (screen === 'game') paint();
  }
  function lobby() {
    const t = team(), c = card(`${langTabs()}<div class="star"></div><h1 style="color:var(--team-l)">${esc(t.name)}</h1>${t.nickname ? `<p style="text-align:center">${esc(t.nickname)}</p>` : ''}<p class="feedback" data-net role="status"></p>${watch ? '' : `<div class="wardrobe">${wardrobe()}</div>`}${isDemo && api.quick ? button('play', 'Start the demonstration', 'data-start', 'go') : ''}<div class="rowline">${button('gear', 'Sound', 'data-set', 'plain grow')}${button('back', 'Leave team', 'data-leave', 'plain grow')}</div>`);
    c.style.cssText = teamVars(t.color); worn = ''; (c.matches('.card') ? c : $('.card', c)).classList.toggle('wide2', !watch);
    c.addEventListener('click', styled);
    $('[data-set]', c).onclick = settingsDialog;
    $('[data-start]', c)?.addEventListener('click', () => api.quick.start());
    $('[data-leave]', c).onclick = async () => { if (await attempt(() => api.call('leaveTeam', { roomId: seat.roomId }))) { leave(); remembered.clear(); find(seat.code); } };
    return c;
  }
  /* the room sends the look back, so every screen shows the same character */
  let worn = '';
  function dress(root = ui) {
    const t = team(), key = [t.avatar, t.hat, t.fur, t.outfit, view?.outfits].join('|'); if (worn === key) return; const first = !worn; worn = key;
    $('.star', root).innerHTML = crewSvg(lookOf(t, view?.joeys), first ? 'happy' : 'victory'); fillWardrobe(root, t, view?.outfits);
  }
  /** Shown at once here; the server checks it and sends it to every screen. */
  function wear(look) {
    const t = team(), was = { ...t }; Object.assign(t, look); if (look.outfit) fresh.clear(); if (screen === 'game') redress(); audio.play('power');
    attempt(async () => { try { await api.call('styleTeam', { roomId: seat.roomId, ...look }); } catch (e) { Object.assign(team(), was); if (screen === 'game') redress(); throw e; } });
  }
  function styled(e) {
    const b = e.target.closest('[data-avatar],[data-hat],[data-fur],[data-outfit]'); if (!b) return; const [k, v] = Object.entries(b.dataset)[0];
    if (k === 'outfit' && b.classList.contains('locked')) return toast(`${OUTFITS[v].name}: ${OUTFITS[v].how.toLowerCase()}.`); wear({ [k]: v }); dress(b.closest('.dlg-body') ?? ui);
  }
  let room3 = null, dressed = '';
  function dressingRoom() {
    fresh.clear(); redress(); worn = ''; const d = room3 = dialog({ title: 'Dressing room', wide: true, body: `<div class="dressing"><div class="star"></div><div class="wardrobe">${wardrobe()}</div></div>`, actions: button('check', 'Done', 'data-close', 'go') });
    d.style.cssText = teamVars(team().color); d.addEventListener('click', styled); dress(d); d.addEventListener('close', () => { room3 = null; });
  }
  /* the look can change in the middle of a word, so the game screen follows it separately from the view */
  function redress() {
    const t = team(), key = [t.avatar, t.hat, t.fur, t.outfit].join('|'), b = $('[data-dress]', ui); b?.classList.toggle('new', fresh.size > 0);
    if (dressed !== key) { dressed = key; $('.ghead .em', ui).innerHTML = portrait(t); if (painted) { driveScene(scene, view, view, t, room); overlay(view); } }
    if (room3) dress(room3);
  }
  /* outfits earned since the team last looked */
  const fresh = new Set();
  function earned(old) {
    const got = (view.outfits ?? []).filter(o => !(old?.outfits ?? []).includes(o)); if (!old || watch || !got.length) return;
    got.forEach(o => fresh.add(o)); setTimeout(() => audio.play('earn'), 900); if (!view.outcome) toast(`New outfit: ${OUTFITS[got[0]].name}! Tap the hat to wear it.`, 'good');
  }
  let played = false;
  function end() {
    const t = team(), say = () => !watch && sayPlace(); audio.music(false);
    (played ? ceremony(() => (Object.keys(scores).length >= Object.keys(room.teams).length ? { teams: room.teams, scores } : null), { mine: seat.teamId, onWinner: say }) : Promise.resolve(false)).then(ok => { if (ok || gone) return; audio.play('victory'); say(); burst(innerWidth / 2, innerHeight * .35, 110); });
    const c = card(`<div class="star">${crewSvg(lookOf(t, view.joeys), 'victory')}</div><h1>${live('Adventure complete!')}</h1><p style="text-align:center;font-size:1.2rem">${live(`${t.name}: ${view.score} points, ${view.solved} ${view.solved === 1 ? 'word' : 'words'} completed`)}</p><div class="ranks"></div>${button('', 'Join another game', 'data-new', 'go')}`);
    c.style.cssText = teamVars(t.color);
    $('[data-new]', c).onclick = () => { leave(); remembered.clear(); askCode(); };
    return c;
  }
  function sayPlace() { const list = standings(room.teams, scores), me = list.find(r => r.id === seat.teamId), alone = list[1]?.score !== list[0]?.score; voice.say(!room.leaderboard || !me || list.length < 2 ? 'Great game, everyone! Thank you for playing.' : me.rank === 1 ? (alone ? 'Congratulations! Your team is the champion!' : 'It\'s a tie! What a game!') : me.rank === 2 ? 'You finished in second place! Great job!' : me.rank === 3 ? 'You finished in third place! Great job!' : 'Great game, everyone! Thank you for playing.', { level: 4, after: 2400 }); }
  function game() {
    voice.warm();
    audio.music(false);
    const t = team(), g = show(`<div class="game ${watch ? 'watch' : ''}" style="${teamVars(t.color)}">
      <header class="ghead glass"><span class="em">${portrait(t)}</span><h1>${esc(t.name)}</h1><div class="stat"><small>Score</small><b data-score>0</b></div><div class="stat" data-standing hidden><small>Place</small><b></b></div><div class="stat"><small data-rl>Round</small><b data-round></b></div><div class="stat" data-clock><small>Time</small><b></b></div>
        <span class="pill" data-net role="status"></span>${watch ? '' : iconButton('hat', 'Dressing room', 'data-dress')}${iconButton('gear', 'Settings', 'data-set')}${iconButton('full', 'Full screen', 'data-full')}</header>
      <section class="gscene glass"><div class="scene-box"></div><span class="joeys" hidden></span><div class="race"></div><div class="lives" data-lives></div><div class="meter" data-meter></div></section>
      <section class="quiz glass"><div class="top"><div class="catrow"><span class="cat"></span>${iconButton('sound', 'Read the clue aloud', 'data-read hidden')}${langTabs()}</div><div class="media"></div><p class="clue"></p></div><div class="puzzle" data-max="92"></div><div class="qfoot"><p class="feedback" role="status" aria-live="polite"></p><div class="powers" hidden></div></div><div class="result" hidden></div></section>
      <section class="keys glass"><div class="kb">${[...LETTERS].map(l => `<button type="button" class="key" data-k="${l}">${l}</button>`).join('')}</div><div class="opts" role="group" aria-label="Answers" hidden></div><div class="side">${button('hint', 'Hint', 'data-hint', 'go')}</div></section></div>`);
    watchPuzzle($('.puzzle', g)); scene = mountScene($('.scene-box', g), 'g');
    g.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) send(k.dataset.k); const op = e.target.closest('[data-opt]'); if (op) send('', +op.dataset.opt); const pw = e.target.closest('[data-power]'); if (pw) spend(pw); if (e.target.closest('[data-lockbet]')) lockBet(e.target.closest('[data-lockbet]')); const part = e.target.closest('[data-part]'); if (part) { const i = $('[data-bet]', ui); i.value = Math.round(i.max * part.dataset.part); showBet(); } if (e.target.closest('[data-read]')) voice.say(view.clue, { level: 4, asked: true }); if (e.target.closest('[data-hint]')) hint(e.target.closest('[data-hint]')); if (e.target.closest('[data-set]')) settingsDialog(); if (e.target.closest('[data-dress]')) dressingRoom(); if (e.target.closest('[data-wearit]')) wear({ outfit: e.target.closest('[data-wearit]').dataset.wearit }); if (e.target.closest('[data-full]')) toggleFullscreen(); });
    g.addEventListener('input', e => { if ('bet' in e.target.dataset) showBet(); });
    ui = g; painted = null; dressed = [t.avatar, t.hat, t.fur, t.outfit].join('|'); return g;
  }
  const showBet = () => { const i = $('[data-bet]', ui); $('[data-betnow]', ui).textContent = i.value; i.style.setProperty('--at', `${i.max > 0 ? i.value / i.max * 100 : 0}%`); };
  /* power-ups the team holds, and how close the next one is */
  function powers(v, play) {
    const box = $('.powers', ui), bag = v.powers; box.hidden = !bag || !v.mask; if (box.hidden) return;
    const held = Object.keys(POWER_NAMES).filter(p => bag[p] > 0), full = held.reduce((n, p) => n + bag[p], 0) >= POWER.hold, left = POWER.every - (v.streak ?? 0) % POWER.every;
    const html = `<span class="pips" title="${full ? 'Use one to make room for more' : `${left} more right ${left === 1 ? 'letter' : 'letters'} in a row for a power-up`}">${full ? 'Full' : [0, 1, 2].map(i => `<i class="${i < POWER.every - left ? 'on' : ''}"></i>`).join('')}</span>${held.map(p => `<button type="button" class="power ${p}" data-power="${p}" title="${POWER_NAMES[p]}" aria-label="Use ${POWER_NAMES[p]}">${icon(POWER_ICONS[p])}<span>${{ shield: 'Shield', double: 'Double', time: `+${POWER.seconds} s`, letter: 'Letter' }[p]}</span>${bag[p] > 1 ? `<b>${bag[p]}</b>` : ''}</button>`).join('') || `<span class="tip">${T('3 right in a row earns a power-up')}</span>`}`;
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
    for (const b of $$('[data-power]', box)) b.disabled = !play || b.dataset.power === 'shield' && v.shield || b.dataset.power === 'double' && (v.double || v.wager != null);
  }
  let painted = null, scene = null;
  function paint() {
    const v = view, q = s => $(s, ui), changed = painted?.rev !== v.rev, play = canPlay();
    q('[data-score]').textContent = v.score;
    q('[data-rl]').textContent = room.mode === 'marathon' ? 'Words' : room.mode === 'controlled' ? 'Question' : 'Round';
    q('[data-round]').textContent = room.mode === 'marathon' ? v.solved : room.totalRounds ? `${v.round}/${room.totalRounds}` : v.round || '\u2013';
    const line = room.leaderboard ? race(room.teams, scores, seat.teamId) : '', rb = q('.race'), mine = line && standings(room.teams, scores).find(r => r.id === seat.teamId); if (rb.dataset.h !== line) { rb.dataset.h = line; rb.innerHTML = line; }
    q('[data-standing]').hidden = !mine; if (mine) q('[data-standing] b').textContent = ordinal(mine.rank);
    const net = q('[data-net]'); net.className = `pill ${online ? 'on' : 're'}`; net.textContent = online ? (watch ? 'Watching' : 'Online') : 'Offline';
    if (changed) {
      driveScene(scene, v, painted, team(), room);
      q('[data-lives]').innerHTML = v.maxLives ? `${icon('heart')}<span>${v.lives} of ${v.maxLives} lanterns</span>` : ''; q('[data-meter]').textContent = v.maxLives ? (v.wager != null ? `Wager ${v.wager}` : `${v.progress}% found`) : '';
      drawPuzzle(q('.puzzle'), v.mask ?? '', painted && v.last?.at !== painted.last?.at ? v.last?.letter ?? '' : '', v.blocks);
      q('.cat').textContent = cat(v.category) ?? ''; q('.cat').hidden = !v.category; const cl = q('.clue'), own = chinese() && v.clueZh; cl.textContent = v.mask ? own || v.clue || T('Guess the word!') : ''; cl.lang = own ? 'zh-Hant' : 'en'; if (v.mask && chinese() && v.clue && !own) cl.append(node(`<small lang="zh-Hant">${T('This question is in English only.')}</small>`)); q('[data-read]').hidden = !v.mask || !voice.can(v.clue);
      const [msg, cls] = say(v); const f = q('.feedback'); f.textContent = T(msg); f.className = `feedback ${cls}`;
      showJoeys(q('.joeys'), v.joeys); painted = v;
    }
    redress();
    const m = v.media && media?.id === v.media ? media : null, box = q('.media');
    if (box.dataset.id !== (m?.id ?? '')) { box.dataset.id = m?.id ?? ''; box.innerHTML = m ? `${m.image ? '<img alt="Picture clue">' : ''}${m.audio ? button('sound', 'Play sound clue', '', 'go') : ''}` : ''; if (m?.image) $('img', box).src = m.image; if (m?.audio) { const a = new Audio(m.audio); $('.btn', box).onclick = () => { a.currentTime = 0; a.play(); }; } }
    q('.keys').classList.toggle('locked', !play); options(v, play);
    for (const k of $$('.key', ui)) { const l = k.dataset.k, yes = v.guessed.includes(l), no = v.wrong.includes(l); k.className = `key ${yes ? 'yes' : no ? 'no' : pending.has(l) ? 'sent' : ''}`; k.disabled = !play || yes || no || pending.has(l); k.setAttribute('aria-label', yes ? `${l}, in the word` : no ? `${l}, not in the word` : l); }
    const hb = q('[data-hint]'); hb.disabled = !play || v.hintsLeft < 1; $('span', hb).textContent = v.hintsLeft ? `Hint (${v.hintsLeft})` : 'No hints';
    powers(v, play); ui.classList.toggle('shielded', !!v.shield); ui.classList.toggle('roomy', v.phase === 'wager' || v.won != null); $('.gscene', ui).classList.toggle('nolives', !v.maxLives); ui.classList.toggle('doubled', !!v.double); overlay(v); clockTick();
  }
  /* a multiple-choice question: its answers take the place of the letters */
  function options(v, play) {
    const box = $('.opts', ui), list = v.choices ? Object.values(v.choices) : null, on = !!list && !!v.mask; ui.classList.toggle('pick1', on); box.hidden = !on; $('.kb', ui).hidden = on; if (!on) { box.dataset.h = ''; return; }
    const h = `${v.roundId}|${list.join('|')}`; if (box.dataset.h !== h) { box.dataset.h = h; box.dataset.n = list.length; box.classList.toggle('long', list.some(c => c.length > 22)); box.innerHTML = list.map((c, i) => `<button type="button" class="opt o${i}" data-opt="${i}" style="--i:${i}"><b>${'ABCDEF'[i]}</b><span>${esc(c)}</span></button>`).join(''); }
    const out = tried(v), right = v.reveal?.answer; for (const b of $$('.opt', box)) { const i = +b.dataset.opt, no = out.includes(i), yes = right != null && list[i] === right; b.classList.toggle('no', no); b.classList.toggle('yes', yes); b.classList.toggle('sent', pending.has(`#${i}`) && !no && !yes); b.disabled = !play || no || yes; }
  }
  function say(v) {
    const l = v.last ?? {};
    if (v.previous && v.last && ['solved', 'failed', 'revealed'].includes(l.type) && v.phase === 'playing') return [l.type === 'solved' ? `Yes! ${v.previous.answer}. On to the next word!` : `${v.previous.answer ? `It was ${v.previous.answer}.` : 'So close!'} Here is a new word.`, l.type === 'solved' ? 'good' : ''];
    if (v.choices && (['start', 'reset', 'wrong', 'hint', 'teacher-hint'].includes(l.type) || l.type === 'power' && l.value === 'letter')) return l.type === 'wrong' ? (l.shielded ? ['Not that one, but your shield saved a lantern!', 'good'] : ['Not that one. The wind dimmed a lantern.', 'bad']) : ['start', 'reset'].includes(l.type) ? ['Choose your answer!', ''] : ['One wrong answer is gone.', 'good'];
    return ({ start: ['Choose a letter!', ''], reset: ['Fresh start! Choose a letter.', ''], correct: [l.earned ? `Yes, ${l.letter}! You earned ${POWER_NAMES[l.earned]}.` : `Yes! ${l.letter} is in the word.`, 'good'], wrong: l.shielded ? [`No ${l.letter}, but your shield saved a lantern!`, 'good'] : [`No ${l.letter} this time. The wind dimmed a lantern.`, 'bad'], power: [{ shield: 'Shield on! The next wrong letter costs nothing.', double: 'Double points until this word is over!', time: `${POWER.seconds} more seconds!`, letter: `Free letter: ${l.letter}` }[l.value], 'good'], hint: [`Your hint: the letter ${l.letter}.`, 'good'], 'teacher-hint': [`Your teacher gave you the letter ${l.letter}!`, 'good'], paused: ['Paused', ''], resumed: ['Go!', ''],
      time: [l.value >= 0 ? `Your teacher added ${l.value} seconds.` : `Your teacher took ${-l.value} seconds off the clock.`, ''], score: [`Your teacher changed your score by ${l.value}.`, ''], skipped: ['Your teacher skipped that one. Here is a new word.', ''] })[l.type] ?? ['', ''];
  }
  function overlay(v) {
    const box = $('.result', ui); let html = '';
    if (!online) html = `<h2>${T('Connection lost')}</h2><p>${T('Your letters and score are safe. This screen comes back by itself as soon as the internet returns.')}</p>`;
    else if (v.phase === 'paused') html = `<h2>${T('Paused')}</h2><p>${T('Your teacher paused the game. The clock has stopped.')}</p>`;
    else if (v.phase === 'wager') html = v.bet != null || watch ? `<h2>${T(v.bet != null ? `${v.bet} points locked in` : 'Final wager')}</h2><p>${T('The last word is about')} <b>${esc(cat(v.category))}</b></p><p>${T('It starts when every team is ready.')}</p><p class="note" data-wclock></p>`
      : `<h2>${T('Final wager')}</h2><p>${T('The last word is about')}</p><p class="answer">${esc(cat(v.category))}</p><p>${T('Finish it to win your wager. Miss it and you lose it.')}</p><div class="bet"><output data-betnow>0</output><input type="range" data-bet min="0" max="${v.betMax}" step="${v.betMax > 40 ? 5 : 1}" value="0" aria-label="Points to risk"><div class="rowline">${[[0, 'None'], [.25, 'Quarter'], [.5, 'Half'], [1, `All ${v.betMax}`]].map(([k, n]) => `<button type="button" class="btn plain" data-part="${k}">${n}</button>`).join('')}</div><button type="button" class="btn go" data-lockbet>Lock in</button></div><p class="note" data-wclock></p>`;
    else if (v.phase === 'waiting') html = `<h2>${T('Get ready')}</h2><p>${T(room.mode === 'controlled' ? 'Your teacher is choosing a question for you.' : 'You will join in as soon as a round starts.')}</p>`;
    else if (FINISHED.includes(v.phase)) {
      const r = v.reveal, head = { solved: 'You reached the flag!', failed: 'Good try! The lanterns need a rest.', timeup: 'Time is up! Good effort.', revealed: 'Here is the answer', unfinished: 'Round finished' }[v.outcome] ?? outcomeText(v);
      html = `<h2>${esc(T(room.mode === 'marathon' ? 'Marathon finished!' : head))}</h2>${room.mode === 'marathon' ? `<p class="answer">${T(`${v.solved} ${v.solved === 1 ? 'word' : 'words'} completed`)}</p>` : ''}${v.won ? `<p class="wagered ${v.won < 0 ? 'lost' : ''}">Wager ${v.won < 0 ? '\u2212' : '+'}${Math.abs(v.won)}</p>` : ''}${r ? `<p class="answer">${esc(r.answer)}</p>${blockRow(r.parts)}${r.definition ? `<p>${esc(chinese() && r.definitionZh || r.definition)}</p>` : ''}${r.example ? `<p class="note">${esc(r.example)}</p>` : ''}${r.explanation ? `<p class="note">${esc(r.explanation)}</p>` : ''}` : ''}<p class="note" data-next></p>`;
      if (v.joey) html += `<p class="perfect">${T('Perfect word! A baby joey joined you.')}</p>`;
      const gift = [...fresh].at(-1); if (gift && !watch) html += `<div class="prize">${crewSvg({ ...team(), outfit: gift }, 'happy')}<div><small>${T('New outfit')}</small><b>${OUTFITS[gift].name}</b>${button('hat', 'Wear it', `data-wearit="${gift}"`, 'go')}</div></div>`;
      if (room.leaderboard && !(gift && !watch)) html += leaderboard(room.teams, scores, { compact: true });
    }
    if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; box.hidden = !html; }
  }
  function clockTick() {
    if (gone || screen !== 'game' || !view) return;
    const now = api.now(), left = view.phase === 'wager' ? (room.wager ? Math.max(0, room.wager - now) : null) : remaining(view, now), b = $('[data-clock] b', ui), wc = $('[data-wclock]', ui); if (wc) wc.textContent = left == null ? '' : T(`Starts in ${Math.ceil(left / 1000)}`); b.textContent = view.phase === 'waiting' ? '\u2013' : left == null ? 'None' : clock(left);
    const low = view.phase === 'playing' && left != null && left <= 10000; $('[data-clock]', ui).classList.toggle('low', low);
    if (low && left > 0 && warned !== view.roundId) { warned = view.roundId; audio.play('warning'); voice.say('Ten seconds left!', { level: 2, after: 450 }); }
    const s = Math.ceil((left ?? 0) / 1000); if (low && left > 0 && s <= 5 && s !== ticked) { ticked = s; audio.play('tick', s); }
    const next = $('[data-next]', ui); if (next) next.textContent = T(room.autoNextAt ? `Next round in ${Math.max(0, Math.ceil((room.autoNextAt - now) / 1000))}` : room.roundOver ? 'Waiting for your teacher.' : 'The other teams are still playing.');
    // the server decides whether time is really up; this only asks it to look
    const due = view.phase === 'playing' && left === 0 || room.wager && now >= room.wager || room.autoNextAt && now >= room.autoNextAt;
    if (due && online && Date.now() > tickAt) { tickAt = Date.now() + 1500 + Math.random() * 1200; if (left === 0) paint(); api.call('tick', { roomId: seat.roomId }).catch(() => {}); }
  }
  const timer = setInterval(clockTick, 200);
}

/* ---------- start ---------- */
(async () => {
  try { api = await connect('student'); await api.guest(); } catch (e) {
    return card(`${logo}<h1>Not connected</h1><p>${esc(e.message)}</p><a class="btn go" href="student.html">Try again</a><a class="btn plain" href="index.html">Back to the start</a>`);
  }
  const fromUrl = new URLSearchParams(location.search).get('room');
  if (api.quick) { await api.world.fill(api.quick.roomId, api.quick.code).catch(() => {}); return demoSeat(); }
  const code = fromUrl || remembered.get()?.code;
  if (code) find(code); else askCode();
})();
async function demoSeat() {   // swap the computer out of team 1
  await api.world.handle('disconnectTeam', { roomId: api.quick.roomId, teamId: 'team1' }, 'demo-teacher'); await api.world.handle('allowTeam', { roomId: api.quick.roomId, teamId: 'team1' }, 'demo-teacher');
  await api.world.store.update({ [`rooms/${api.quick.roomId}/presence/team1`]: null });
  const r = await api.call('joinTeam', { code: api.quick.code, teamId: 'team1' }); enter({ ...r, code: api.quick.code });
}
