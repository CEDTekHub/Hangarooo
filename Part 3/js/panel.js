/** Team panels, puzzles and status, shared by the student screen, the teacher dashboard and the projection. */
import { mountScene, icon } from './art.js';
import { lookOf, portrait } from './characters.js';
import { worldOf } from './worlds.js';
import { esc, node, $, clock, teamVars } from './core.js';
import { LETTERS, letterOf, remaining, FINISHED } from './shared/engine.js';

export const MODE_NAMES = { same: 'Same Word Challenge', different: 'Different Word Challenge', marathon: 'Word Marathon', controlled: 'Teacher-Controlled Challenge' };
export const POWER_NAMES = { shield: 'Shield', double: 'Double points', time: 'Extra time', letter: 'Free letter' };
export const POWER_ICONS = { shield: 'shield', double: 'double', time: 'clock', letter: 'tile' };
/** The level of a question, for announcements: 1 easy, 2 medium, 3 hard. */
export const LEVELS = { easy: 1, medium: 2, hard: 3 };
/** The word taken apart into its building blocks, which snap together. */
export const blockRow = parts => { const p = String(parts ?? '').split('+').map(x => x.trim()).filter(Boolean); return p.length > 1 ? `<p class="blocks" aria-label="${esc(p.join(' plus '))}">${p.map((x, i) => `<i class="k${i % 4}" style="--i:${i}">${esc(x)}</i>`).join('<b>+</b>')}</p>` : ''; };
export const timeLeft = (v, now) => remaining(v, now);

/* ---- puzzle: letters as large as the space allows, never splitting a word ---- */
export function drawPuzzle(el, mask, fresh = '', blocks = null) {
  const key = `${mask}|${fresh}|${blocks ?? ''}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    const part = blocks ? Object.values(blocks).flatMap((n, i) => Array.from({ length: n }, (_, j) => ` k${i % 4}${j || !i ? '' : ' first'}`)) : []; let at = 0;   // building blocks of one word share a color
    el.innerHTML = (mask ?? '').split(/\s+/).filter(Boolean).map(w => `<span class="word">${[...w].map(c => { const k = part[at++] ?? ''; return c === '_' ? `<i class="cell${k}"></i>` : c === '?' && mask === '?' ? '<i class="cell ask1">?</i>' : letterOf(c) || /\d/.test(c) ? `<i class="cell on${k} ${fresh && letterOf(c) === fresh ? 'new' : ''}">${esc(c)}</i>` : `<i class="mark">${esc(c)}</i>`; }).join('')}</span>`).join('');
    el.setAttribute('aria-label', (mask ?? '').replaceAll('_', ' blank '));
  }
  fitPuzzle(el, mask ?? '');
}
function fitPuzzle(el, mask) {
  const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  const words = mask.split(/\s+/).filter(Boolean).map(x => [...x].length), G = 0.13, S = 0.55, H = 1.2, R = 0.22;
  const max = (+el.dataset.max || 84) * Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16); let lo = 8, hi = max;
  const fits = c => {
    let lines = 1, x = 0;
    for (const n of words) { const len = (n + (n - 1) * G) * c; if (len > w) return false; const nx = x ? x + S * c + len : len; if (nx > w) { lines++; x = len; } else x = nx; }
    return (lines * H + (lines - 1) * R) * c <= h;
  };
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  el.style.setProperty('--c', `${(lo * 0.985).toFixed(1)}px`);
  const wide = Math.max(0, ...[...el.querySelectorAll('.word')].map(x => x.offsetWidth)); if (wide > w - 4) el.style.setProperty('--c', `${Math.max(6, lo * 0.975 * (w - 4) / wide).toFixed(1)}px`);   // building blocks add a little space between them
}
const sizes = new ResizeObserver(list => { for (const { target } of list) if (target.dataset.key) fitPuzzle(target, target.dataset.key.split('|')[0]); });
export const watchPuzzle = el => sizes.observe(el);

/* ---- connection and play status ---- */
export function connection(pres, seat, now) {
  if (seat === 'blocked') return 'disconnected';
  if (seat !== 'taken') return 'empty';
  const players = Object.values(pres ?? {}).filter(p => p.role === 'player');
  const best = players.sort((a, b) => (b.on ? 1 : 0) - (a.on ? 1 : 0) || (b.seen ?? 0) - (a.seen ?? 0))[0];
  if (!best) return 'disconnected';
  const quiet = now - (best.seen ?? 0);
  if (best.on) return quiet > 50_000 ? 'reconnecting' : 'online';     // heartbeats stopped: the socket is probably dead
  return quiet < 30_000 ? 'reconnecting' : 'disconnected';
}
export function statusOf(view, conn, room) {
  if (conn === 'empty') return ['waiting', 'Waiting'];
  if (conn === 'disconnected') return ['off', 'Disconnected'];
  if (conn === 'reconnecting') return ['re', 'Reconnecting'];
  if (!view || room.status === 'lobby') return ['on', 'Connected'];
  if (view.phase === 'wager') return view.betIn ? ['done', 'Ready'] : ['play', 'Deciding'];
  if (view.phase === 'playing') return ['play', 'Playing'];
  if (view.phase === 'paused') return ['pause', 'Paused'];
  if (FINISHED.includes(view.phase)) return ['done', 'Completed'];
  return ['waiting', 'Waiting'];
}
const OUTCOME = { solved: 'Word completed!', failed: 'Out of lanterns', timeup: 'Time is up', revealed: 'Answer revealed', skipped: 'Question skipped', unfinished: 'Not finished', done: 'Finished' };
export function lastAction(l, pick = false) {
  if (!l) return 'Ready'; if (pick && l.type === 'wrong') return l.shielded ? 'Wrong choice, shield used' : 'Wrong choice'; if (pick && l.type === 'hint') return 'Hint used';
  const L = l.letter ? ` ${l.letter}` : ' a letter';
  return ({ start: 'New question', reset: 'Round reset', correct: `Found${L}`, wrong: l.shielded ? `Tried${L}, shield used` : `Tried${L}, not in the word`, power: `${POWER_NAMES[l.value] ?? 'Power-up'}${l.letter ? `: ${l.letter}` : ' used'}`, wager: 'Choosing a wager', bet: 'Wager locked in', hint: `Hint used${l.letter ? `: ${l.letter}` : ''}`, 'teacher-hint': `Teacher hint${l.letter ? `: ${l.letter}` : ''}`, paused: 'Paused', resumed: 'Resumed',
    time: `${l.value >= 0 ? '+' : '\u2212'}${Math.abs(l.value)} seconds`, score: `${l.value >= 0 ? '+' : '\u2212'}${Math.abs(l.value)} points` })[l.type] ?? OUTCOME[l.type] ?? '';
}
export const outcomeText = v => OUTCOME[v.outcome] ?? OUTCOME[v.phase] ?? '';
export const poseOf = v => (v.outcome === 'solved' ? 'victory' : ['failed', 'timeup', 'unfinished'].includes(v.outcome) ? 'rest' : v.phase === 'paused' ? 'rest' : 'idle');

/** Keeps a scene in step with a view and plays the small reaction for whatever changed. */
export function driveScene(scene, v, prev, team, room) {
  const fresh = prev && v.last && v.last.at !== prev.last?.at, type = fresh ? v.last.type : null;
  const good = type === 'correct' || type === 'power' || type?.includes('hint'), pose = v.phase === 'playing' ? (good ? 'happy' : type === 'wrong' ? 'oops' : 'idle') : poseOf(v);
  const state = { progress: v.phase === 'waiting' ? 0 : v.progress, lives: v.lives, maxLives: v.maxLives, pose, party: v.outcome === 'solved', world: worldOf(room), look: lookOf(team, v.joeys) };
  scene.update(state); if (prev && v.joeys > (prev.joeys ?? 0)) scene.nudge('joey');
  if (good) scene.nudge('hop'); if (type === 'wrong') scene.nudge('sway');
  clearTimeout(scene.poseTimer);
  if (pose === 'happy' || pose === 'oops') scene.poseTimer = setTimeout(() => scene.update({ ...state, pose: 'idle' }), 1500);
}

/** How many perfect words this game, shown as a small badge on the scene. */
export function showJoeys(el, n = 0) { el.hidden = !n; if (el.dataset.n !== String(n)) { el.dataset.n = n; el.title = `${n} baby ${n === 1 ? 'joey' : 'joeys'}: words completed with no wrong letters`; el.innerHTML = `${icon('paw')}${n} ${n === 1 ? 'joey' : 'joeys'}`; } }
/** One live team panel. `tools` is extra HTML for the teacher's controls. */
export function createPanel(tid, { tools = '' } = {}) {
  const el = node(`<article class="panel" data-team="${tid}">
    <header><span class="em"></span><div class="who"><h3></h3><small></small></div><span class="pill"></span><div class="pts"><b>0</b><small>points</small></div></header>
    <div class="view"><div class="scene-box"></div><span class="joeys" hidden></span><span class="clue-chip"></span><div class="puz-wrap"><div class="puzzle" data-max="140"></div><p class="wait"></p></div></div>
    <div class="facts"><span class="round"></span><span class="hearts"></span><span class="found"></span><span class="time"></span></div>
    <div class="letters" aria-label="Letters chosen">${[...LETTERS].map(l => `<i data-l="${l}">${l}</i>`).join('')}</div>
    <footer><p class="last" aria-live="off"></p>${tools}</footer></article>`);
  const q = s => $(s, el), scene = mountScene(q('.scene-box'), `p${tid}`), puzzle = q('.puzzle'); watchPuzzle(puzzle);
  let prev = null, state = null;
  const set = (sel, text) => { const n = q(sel); if (n.textContent !== text) n.textContent = text; };
  function tick(now) {
    if (!state) return null;
    const { view, pres, team, room } = state, conn = connection(pres, team.seat, now), [cls, label] = statusOf(view, conn, room);
    const pill = q('.pill'); if (pill.textContent !== label) { pill.className = `pill ${cls}`; pill.textContent = label; }
    const left = view && ['playing', 'paused'].includes(view.phase) ? remaining(view, now) : view?.phase === 'wager' && room.wager ? Math.max(0, room.wager - now) : null;
    set('.time', view && ['playing', 'paused', 'wager'].includes(view.phase) ? clock(left) : view?.outcome ? outcomeText(view) : '');
    q('.time').classList.toggle('low', view?.phase === 'playing' && left != null && left < 15000);
    return left;
  }
  return {
    el, tick,
    update(next, now) {
      state = next; const { view: v, team, room, answer } = next;
      el.style.cssText = teamVars(team.color);
      const em = [team.avatar, team.hat, team.fur, team.outfit].join(); if (el.dataset.em !== em) { el.dataset.em = em; q('.em').innerHTML = portrait(team); }
      set('.who h3', team.name); set('.who small', team.nickname ?? '');
      if (v) {
        const b = q('.pts b'); if (b.textContent !== String(v.score)) { b.textContent = v.score; if (prev) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } }
        const waiting = v.phase === 'waiting' || !v.mask;
        el.classList.toggle('idle', waiting); el.classList.toggle('won', v.outcome === 'solved'); el.classList.toggle('hidden-letters', !!v.hidden);
        const chosen = v.last?.type === 'correct' || ['power', 'hint', 'teacher-hint'].includes(v.last?.type) ? v.last.letter ?? '' : '';
        const full = answer && !v.reveal ? answer : v.reveal?.answer;
        if (!waiting) drawPuzzle(puzzle, v.mask, prev && v.last?.at !== prev.last?.at ? chosen : '', v.blocks);
        set('.wait', waiting ? (team.seat === 'taken' ? (v.phase === 'wager' ? (v.betIn ? 'Wager locked in' : 'Choosing a wager') : room.status === 'active' ? 'Waiting for a question' : 'Ready to play') : team.seat === 'blocked' ? 'Disconnected by the teacher' : 'No device yet') : '');
        set('.clue-chip', waiting ? '' : full ? `Answer: ${full}` : v.category || '');
        q('.clue-chip').classList.toggle('answer', !waiting && !!full); q('.clue-chip').title = v.clue ?? '';
        set('.round', v.round ? (room.mode === 'marathon' ? `Words ${v.solved}` : room.totalRounds ? `Round ${v.round} of ${room.totalRounds}` : `Question ${v.round}`) : 'Not started');
        const hearts = `${v.lives}/${v.maxLives}`; if (q('.hearts').dataset.k !== hearts) { q('.hearts').dataset.k = hearts; q('.hearts').innerHTML = v.maxLives ? `${icon('heart')}<b>${v.lives}</b> of ${v.maxLives}` : ''; }
        set('.found', waiting ? '' : v.won != null ? `Wager ${v.won < 0 ? '\u2212' : '+'}${Math.abs(v.won)}` : v.wager != null ? `Wager ${v.wager}` : `${v.progress}% found`); el.classList.toggle('betting', v.phase === 'wager'); el.classList.toggle('locked-in', !!v.betIn); el.classList.toggle('shielded', !!v.shield); el.classList.toggle('doubled', !!v.double);
        for (const n of el.querySelectorAll('.letters i')) { const c = v.guessed?.includes(n.dataset.l) ? 'yes' : v.wrong?.includes(n.dataset.l) ? 'no' : ''; if (n.className !== c) n.className = c; }
        q('.letters').style.visibility = v.pick ? 'hidden' : '';
        set('.last', lastAction(v.last, v.pick));
        showJoeys(q('.joeys'), v.joeys); driveScene(scene, v, prev && prev.rev < v.rev ? prev : null, team, room);
        prev = v;
      }
      tick(now);
    }
  };
}
