/**
 * Hangaroo rules engine: pure functions, no I/O.
 *
 * The Cloud Function is the only thing that runs this against real rooms. The
 * labelled demonstration mode runs an identical copy (js/shared) in the browser.
 * Edit functions/shared/, then run `npm run sync`.
 */

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const MODES = ['same', 'different', 'marathon', 'controlled'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];
export const FINISHED = ['solved', 'failed', 'timeup', 'revealed', 'skipped', 'done'];
export const DEFAULT_SCORING = { correct: 10, wrong: -5, complete: 50, life: 5, hint: -10, timePer10s: 0 };
export const POWERS = ['shield', 'double', 'time', 'letter'];
export const POWER = { every: 3, hold: 3, seconds: 20 };   // right letters in a row for one, how many a team can hold, what Extra Time adds
export const LIMITS = { entries: 500, answer: 60, text: 300, choices: 6, image: 90_000, audio: 220_000 };

export class GameError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new GameError(code, message); };

/* ---------- randomness ---------- */
export function randomInt(n) {
  const a = new Uint32Array(1);
  const cap = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= cap);
  return a[0] % n;
}
export function randomCode(length, alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789') {
  let s = '';
  while (s.length < length) s += alphabet[randomInt(alphabet.length)];
  return s;
}
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- words ---------- */
/** "é" -> "E"; anything that is not a letter of the A-Z keyboard -> null. */
export function letterOf(ch) {
  const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return /^[A-Z]$/.test(base) ? base : null;
}
export const chars = answer => [...String(answer).normalize('NFC')];
export const lettersIn = answer => new Set(chars(answer).map(letterOf).filter(Boolean));

export function maskOf(answer, guessed) {
  return chars(answer).map(c => { const l = letterOf(c); return l && !guessed.includes(l) ? '_' : c; }).join('');
}
export function complexity(entry) {
  const u = lettersIn(entry.answer);
  const rare = [...u].filter(l => 'JQXZVKW'.includes(l)).length;
  return u.size + chars(entry.answer).length * 0.3 + rare * 1.5 + Math.max(0, DIFFICULTIES.indexOf(entry.difficulty)) * 3;
}

const TEXT_FIELDS = ['category', 'subject', 'grade', 'definition', 'clue', 'example', 'explanation', 'clueZh', 'definitionZh', 'parts'];   // Zh: the same question in Traditional Chinese. parts: the word in building blocks, such as sun+flower
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** The options of a multiple-choice question, tidy and without repeats; "A|B|C" and lists both work. The answer is always one of them. */
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export function choiceList(v, answer) {
  const out = []; for (const x of (Array.isArray(v) ? v : typeof v === 'string' ? v.split(v.includes('|') ? '|' : ';') : v && typeof v === 'object' ? Object.values(v) : [])) { const c = clean(x, LIMITS.answer); if (c && !out.some(o => same(o, c))) out.push(c); }
  if (!out.length) return []; const at = out.findIndex(o => same(o, answer)); if (at < 0) out.push(answer); else out[at] = answer;
  while (out.length > LIMITS.choices) out.splice(out.findIndex(o => o !== answer), 1); return out.length > 1 ? out : [];
}

/** Validate and tidy one word entry. Used by the Word Bank Studio and again by the server. */
/** Two entries are the same when the word is; two multiple-choice questions may share an answer such as "True". */
export const keyOf = e => String(e.answer ?? '').toUpperCase() + (e.choices?.length ? `|${String(e.clue || e.definition || '').toUpperCase()}` : '');
export function checkEntry(raw) {
  const errors = [], warnings = [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const answer = clean(src.answer ?? src.word, 200);
  if (!answer) errors.push('The word or phrase is empty.');
  if (chars(answer).length > LIMITS.answer) errors.push(`Longer than ${LIMITS.answer} characters.`);
  const choices = answer ? choiceList(src.choices, answer) : [];   // picked from a list, so it need not be spelled with A to Z
  const bad = choices.length ? [] : [...new Set(chars(answer).filter(c => !letterOf(c) && !/[ 0-9\-\u2010-\u2014'\u2018\u2019.,!?&:]/.test(c)))];
  if (bad.length) errors.push(`Unsupported characters: ${bad.join(' ')}`);
  const unique = lettersIn(answer).size;
  if (answer && !choices.length && unique < 2) errors.push('Needs at least two different letters to guess.');
  const longest = Math.max(0, ...answer.split(/\s+/).map(w => chars(w).length));
  if (longest > 16 && !choices.length) warnings.push('One word is over 16 letters and will look small on phones.');

  const entry = { answer, difficulty: DIFFICULTIES.includes(String(src.difficulty).toLowerCase()) ? String(src.difficulty).toLowerCase() : 'medium' };
  for (const f of TEXT_FIELDS) entry[f] = clean(src[f], LIMITS.text);
  if (choices.length) entry.choices = choices;
  if (!entry.category) entry.category = 'General';
  if (!entry.clue && !entry.definition) warnings.push('No clue or definition: teams will only see the category.');
  const flat = s => ` ${chars(s).map(c => letterOf(c) ?? ' ').join('').replace(/ +/g, ' ').trim()} `;
  if (answer && !choices.length && entry.clue && flat(entry.clue).includes(flat(answer))) warnings.push('The clue contains the answer.');
  if (answer && !choices.length && [entry.clueZh, entry.clueZh ? '' : entry.definitionZh].some(z => z && ` ${z.toUpperCase().replace(/[^A-Z]+/g, ' ')} `.includes(` ${answer.toUpperCase().replace(/[^A-Z]+/g, ' ').trim()} `))) warnings.push('The Chinese clue contains the answer.');

  for (const [f, re, max] of [
    ['image', /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/, LIMITS.image],
    ['audio', /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4);base64,[A-Za-z0-9+/=]+$/, LIMITS.audio]
  ]) {
    const v = src[f];
    if (!v) continue;
    if (typeof v !== 'string' || !re.test(v)) errors.push(`The ${f} clue is not a supported file.`);
    else if (v.length > max) errors.push(`The ${f} clue is too large.`);
    else entry[f] = v;
  }
  return { ok: !errors.length, errors, warnings, entry };
}

/* ---------- team state ---------- */
const emptyStats = () => ({ correct: 0, wrong: 0, hints: 0, solved: 0, missed: 0, timeMs: 0, joeys: 0 });

/* ---------- outfits a team earns by playing ---------- */
export const OUTFITS = {
  shades: { name: 'Star glasses', how: 'Complete your first word' }, scarf: { name: 'Gold scarf', how: 'Complete a word with no wrong letters' }, pack: { name: 'Rocket pack', how: 'Find 6 right letters in a row' },
  cape: { name: 'Hero cape', how: 'Complete 3 words' }, wings: { name: 'Golden wings', how: 'Bring home 3 baby joeys' }, robe: { name: 'Champion\u2019s robe', how: 'Win a game, then wear it in the next one' }
};
const EARNED = { shades: t => t.stats.solved >= 1, scarf: t => t.stats.joeys >= 1, pack: t => t.streak >= 6, cape: t => t.stats.solved >= 3, wings: t => t.stats.joeys >= 3 };
/** Earned outfits stay with the team, also when the same room plays again. */
export function award(t, extra) {
  const got = Object.keys(EARNED).filter(id => EARNED[id](t)); if (extra) got.push(extra);
  const fresh = got.filter(id => !t.outfits.includes(id)); t.outfits = [...t.outfits, ...fresh]; return fresh;
}

const emptyBag = () => ({ shield: 0, double: 0, time: 0, letter: 0 });

export function newTeam(id) {
  return { id, rev: 1, phase: 'waiting', score: 0, round: 0, seq: 0, attempt: 0, guessed: '', wrong: '', lives: 0, maxLives: 0,
    hintsUsed: 0, tried: [], slips: 0, stats: emptyStats(), log: [], seen: [], queue: [], hideProjection: false,
    streak: 0, bag: emptyBag(), shield: false, double: false, wager: null, won: null, joey: false, outfits: [] };
}
/** The Realtime Database drops empty strings' siblings, arrays and nulls; put the defaults back. */
export function hydrate(t) {
  const d = newTeam(t.id);
  return { ...d, ...t, stats: { ...d.stats, ...t.stats }, bag: { ...d.bag, ...t.bag }, only: t.only ? Object.values(t.only) : null, log: Object.values(t.log ?? {}), tried: Object.values(t.tried ?? {}), outfits: Object.values(t.outfits ?? {}), seen: Object.values(t.seen ?? {}), queue: Object.values(t.queue ?? {}) };
}
export const roundIdOf = t => `${t.round}-${t.seq}-${t.attempt}`;

export function remaining(t, now) {
  if (t.phase === 'paused' || FINISHED.includes(t.phase)) return t.remainingMs ?? null;
  return t.deadline ? Math.max(0, t.deadline - now) : null;
}
function stopClock(t, now) {
  if (t.runningSince) t.elapsedMs = (t.elapsedMs ?? 0) + Math.max(0, Math.min(now, t.deadline ?? now) - t.runningSince);
  if (t.deadline) t.remainingMs = Math.max(0, t.deadline - now);
  t.deadline = null; t.runningSince = null;
}
const setLast = (t, now, type, extra = {}) => { t.last = { type, at: now, ...extra }; };
const addScore = (t, pts) => { const before = t.score; t.score = Math.max(0, t.score + pts); return t.score - before; };

/** Once per action id: a repeat of an accepted action must change nothing. */
export function isRepeat(t, actionId) { return !!actionId && t.seen.includes(actionId); }
export function remember(t, actionId) { if (actionId) t.seen = [...t.seen, actionId].slice(-60); }

export function startWord(t, entry, { round, now, durationMs, lives, keepClock = false, wager = null }) {
  if (round !== undefined && round !== t.round) t.round = round;
  t.seq += 1; t.attempt = 1;
  t.word = pickWord(entry);
  t.double = false; t.joey = false; t.wager = wager; t.bet = null; t.betMax = null;
  t.snap = { score: t.score, stats: { ...t.stats }, bag: { ...t.bag }, streak: t.streak, shield: t.shield, wager };
  t.durationMs = keepClock ? t.durationMs ?? null : durationMs || null;
  dealt(t, lives, now, keepClock);
}
function pickWord(e) {
  const w = { id: e.id, answer: e.answer };
  for (const f of ['category', 'difficulty', 'clue', 'definition', 'example', 'explanation', 'clueZh', 'definitionZh', 'parts']) if (e[f]) w[f] = e[f];
  const c = choiceList(e.choices, e.answer); if (c.length) w.choices = shuffle(c);
  if (e.hasImage) w.hasImage = true;
  if (e.hasAudio) w.hasAudio = true;
  return w;
}
function dealt(t, lives, now, keepClock) {
  t.guessed = ''; t.wrong = ''; t.tried = []; t.slips = 0; t.hintsUsed = 0;
  if (t.word.choices) lives = Math.min(lives, t.word.choices.length - 1);   // running out of options must never give the answer away for free
  t.outcome = null; t.elapsedMs = 0; t.won = null;
  t.maxLives = lives; t.lives = lives;
  if (!keepClock) { t.remainingMs = t.durationMs; t.deadline = t.durationMs ? now + t.durationMs : null; }
  else if (t.phase !== 'playing' && t.remainingMs != null) t.deadline = now + t.remainingMs;
  t.phase = 'playing'; t.runningSince = now;
  setLast(t, now, 'start');
}

/** Same word again, with the score and statistics it started with. */
export function resetWord(t, now, { keepClock = false } = {}) {
  if (!t.word) fail('failed-precondition', 'This team has no question to reset.');
  t.log = t.log.filter(r => r.seq !== t.seq);
  t.score = t.snap.score; t.stats = { ...emptyStats(), ...t.snap.stats };
  t.bag = { ...emptyBag(), ...t.snap.bag }; t.streak = t.snap.streak ?? 0; t.shield = !!t.snap.shield; t.double = false; t.wager = t.snap.wager ?? null;
  t.attempt += 1; t.joey = false;
  dealt(t, t.maxLives, now, keepClock);
  setLast(t, now, 'reset');
}

export function finishWord(t, outcome, now, scoring) {
  stopClock(t, now);
  if (outcome === 'solved') {
    addScore(t, (t.double ? 2 : 1) * (scoring.complete + scoring.life * t.lives + (t.remainingMs ? Math.floor(t.remainingMs / 10000) * scoring.timePer10s : 0)));
    t.stats.solved += 1; t.stats.timeMs += t.elapsedMs;
    if (!t.wrong && !t.slips) { t.joey = true; t.stats.joeys += 1; }   // a perfect word brings a baby joey
    award(t);
  } else if (outcome !== 'skipped') t.stats.missed += 1;
  // a wager is won with the word and lost without it; a skipped or teacher-revealed word gives it back
  const wager = t.wager; t.won = wager == null ? null : outcome === 'solved' ? addScore(t, wager) : ['failed', 'timeup'].includes(outcome) ? addScore(t, -wager) : 0;
  t.phase = outcome; t.outcome = outcome; t.double = false; t.wager = null;
  const missing = t.word.choices ? '' : [...lettersIn(t.word.answer)].filter(l => !t.guessed.includes(l)).join('');
  t.log.push({ seq: t.seq, round: t.round, id: t.word.id ?? null, word: t.word.answer, category: t.word.category ?? '', difficulty: t.word.difficulty ?? '', outcome,
    timeMs: t.elapsedMs, wrong: t.wrong, missing, hints: t.hintsUsed, points: t.score - t.snap.score, ...(wager != null && { wager }) });
  setLast(t, now, outcome);
}

function mustPlay(t, now, roundId, scoring) {
  if (roundId !== undefined && roundId !== roundIdOf(t)) fail('stale-round', 'That question is already over.');
  if (t.phase === 'paused') fail('paused', 'The game is paused.');
  if (t.phase !== 'playing') fail('not-playing', 'There is no question in play.');
  if (t.deadline && now >= t.deadline) { finishWord(t, 'timeup', now, scoring); return false; }
  return true;
}

/** Three right letters in a row earn one power-up, picked at random from those that make sense in this game. */
function earn(t) {
  if (t.streak % POWER.every || Object.values(t.bag).reduce((a, b) => a + b, 0) >= POWER.hold) return null;
  const pool = POWERS.filter(p => p !== 'time' || t.durationMs), p = pool[randomInt(pool.length)];
  t.bag[p] += 1; return p;
}

/** One option of a multiple-choice question. Worth more the fewer options have been ruled out. */
function choose(t, choice, now, scoring, powerUps) {
  const list = t.word.choices, text = list[choice]; if (text === undefined) fail('invalid-argument', 'Choose one of the answers.');
  if (t.tried.includes(choice)) fail('already-guessed', 'That answer has already been tried.');
  if (text === t.word.answer) {
    t.stats.correct += 1; addScore(t, scoring.correct * (list.length - t.tried.length) * (t.double ? 2 : 1)); t.streak += 1; award(t);
    const earned = powerUps ? earn(t) : null; finishWord(t, 'solved', now, scoring); t.last.choice = choice; if (earned) t.last.earned = earned; return { result: 'correct', choice };
  }
  t.tried = [...t.tried, choice]; t.slips += 1; t.stats.wrong += 1; t.streak = 0;
  if (t.shield) { t.shield = false; setLast(t, now, 'wrong', { choice, shielded: true }); return { result: 'wrong', choice, shielded: true }; }
  t.lives -= 1; addScore(t, scoring.wrong); if (t.lives <= 0) finishWord(t, 'failed', now, scoring); else setLast(t, now, 'wrong'); t.last.choice = choice; return { result: 'wrong', choice };
}
/** A hint on such a question crosses out one wrong answer, and always leaves two to think about. */
function crossOut(t) {
  const left = t.word.choices.map((c, i) => i).filter(i => !t.tried.includes(i) && t.word.choices[i] !== t.word.answer);
  if (left.length < 2) fail('last-letter', 'Only two answers are left. This one is up to the team!');
  const choice = left[randomInt(left.length)]; t.tried = [...t.tried, choice]; return choice;
}

export function guess(t, { letter, choice, roundId, rev }, now, scoring, { powerUps = false } = {}) {
  if (choice === undefined ? typeof letter !== 'string' || !/^[A-Z]$/.test(letter) : !Number.isInteger(choice)) fail('invalid-argument', 'Choose one letter from A to Z.');
  if (!Number.isInteger(rev) || rev > t.rev) fail('invalid-argument', 'Unknown state revision.');
  if (!mustPlay(t, now, roundId, scoring)) return { result: 'timeup' };
  if (!!t.word.choices !== (choice !== undefined)) fail('invalid-argument', t.word.choices ? 'Choose one of the answers.' : 'Choose one letter from A to Z.');
  if (choice === undefined && t.guessed.includes(letter) || t.wrong.includes(letter)) fail('already-guessed', `${letter} has already been chosen.`);
  const burst = t.burst && now - t.burst.at < 3000 ? t.burst : { at: now, n: 0 };
  if (burst.n >= 12) fail('resource-exhausted', 'Slow down a little!');
  t.burst = { at: burst.at, n: burst.n + 1 };

  if (choice !== undefined) return choose(t, choice, now, scoring, powerUps);
  if (lettersIn(t.word.answer).has(letter)) {
    t.guessed += letter; t.stats.correct += 1;
    addScore(t, scoring.correct * (t.double ? 2 : 1)); t.streak += 1; award(t);
    const earned = powerUps ? earn(t) : null;
    if (!maskOf(t.word.answer, t.guessed).includes('_')) finishWord(t, 'solved', now, scoring);
    else setLast(t, now, 'correct');
    t.last.letter = letter; if (earned) t.last.earned = earned;
    return { result: 'correct', letter };
  }
  t.wrong += letter; t.stats.wrong += 1; t.streak = 0;
  if (t.shield) { t.shield = false; setLast(t, now, 'wrong', { letter, shielded: true }); return { result: 'wrong', letter, shielded: true }; }
  t.lives -= 1; addScore(t, scoring.wrong);
  if (t.lives <= 0) finishWord(t, 'failed', now, scoring);
  else setLast(t, now, 'wrong');
  t.last.letter = letter;
  return { result: 'wrong', letter };
}

/** Reveal one hidden letter. Hints from the teacher are free. */
export function hint(t, { roundId, byTeacher, max }, now, scoring) {
  if (!mustPlay(t, now, roundId, scoring)) return { result: 'timeup' };
  if (!byTeacher && t.hintsUsed >= max) fail('no-hints', 'No hints left for this question.');
  if (t.word.choices) {
    const choice = crossOut(t); if (!byTeacher) { t.hintsUsed += 1; addScore(t, scoring.hint); }
    t.stats.hints += 1; setLast(t, now, byTeacher ? 'teacher-hint' : 'hint', { choice }); return { result: 'hint', choice };
  }
  const hidden = [...lettersIn(t.word.answer)].filter(l => !t.guessed.includes(l));
  if (hidden.length <= 1) fail('last-letter', 'Only one letter is left. This one is up to the team!');
  const letter = hidden[randomInt(hidden.length)];
  t.guessed += letter;
  if (!byTeacher) { t.hintsUsed += 1; addScore(t, scoring.hint); }
  t.stats.hints += 1;
  setLast(t, now, byTeacher ? 'teacher-hint' : 'hint', { letter });
  return { result: 'hint', letter };
}
/** Spend one power-up. A refused use costs nothing, because the whole change is dropped. */
export function usePower(t, { power, roundId }, now, scoring) {
  if (!POWERS.includes(power)) fail('invalid-argument', 'Unknown power-up.');
  if (!mustPlay(t, now, roundId, scoring)) return { result: 'timeup' };
  if (!(t.bag[power] > 0)) fail('no-power', 'Your team does not have that power-up.');
  const extra = { value: power };
  if (power === 'shield') { if (t.shield) fail('already-on', 'Your shield is already on.'); t.shield = true; }
  if (power === 'double') {
    if (t.wager != null) fail('not-now', 'Double Points cannot be used on the final wager.');
    if (t.double) fail('already-on', 'Double Points is already on.'); t.double = true;
  }
  if (power === 'time') { if (!t.deadline) fail('not-now', 'This game has no time limit.'); t.deadline += POWER.seconds * 1000; }
  if (power === 'letter' && t.word.choices) extra.choice = crossOut(t);
  else if (power === 'letter') {
    const hidden = [...lettersIn(t.word.answer)].filter(l => !t.guessed.includes(l));
    if (hidden.length <= 1) fail('last-letter', 'Only one letter is left. This one is up to the team!');
    extra.letter = hidden[randomInt(hidden.length)]; t.guessed += extra.letter;
  }
  t.bag[power] -= 1; setLast(t, now, 'power', extra);
  return { result: 'power', power };
}

/* ---------- the final wager ---------- */
/** A team may risk what it has. A team far behind may risk up to half the leader's score, so it can still catch up. */
export const wagerLimit = (score, best) => Math.max(50, score, Math.floor(best / 10) * 5);
export function openWager(t, { round, category, best }, now) {
  Object.assign(t, { phase: 'wager', round, word: null, outcome: null, previous: null, guessed: '', wrong: '', lives: 0, maxLives: 0, deadline: null, remainingMs: null, runningSince: null,
    bet: null, betMax: wagerLimit(t.score, best), betCategory: category || 'General', won: null });
  setLast(t, now, 'wager');
}
export function placeBet(t, amount, now) {
  if (t.phase !== 'wager') fail('not-now', 'The wager is closed.');
  if (t.bet != null) fail('already-on', 'Your wager is locked in.');
  if (!Number.isInteger(amount) || amount < 0 || amount > t.betMax) fail('invalid-argument', `Choose a wager from 0 to ${t.betMax}.`);
  t.bet = amount; setLast(t, now, 'bet');
  return { result: 'bet' };
}
export function pause(t, now) {
  if (t.phase !== 'playing') return false;
  stopClock(t, now); t.phase = 'paused'; setLast(t, now, 'paused'); return true;
}
export function resume(t, now) {
  if (t.phase !== 'paused') return false;
  t.phase = 'playing'; t.runningSince = now;
  t.deadline = t.remainingMs != null ? now + t.remainingMs : null;
  setLast(t, now, 'resumed'); return true;
}
export function changeTime(t, deltaMs, now) {
  if (!['playing', 'paused'].includes(t.phase)) fail('not-playing', 'This team is not playing right now.');
  const left = remaining(t, now);
  if (left == null) fail('failed-precondition', 'This game has no time limit.');
  const next = Math.min(3_600_000, Math.max(1000, left + deltaMs));
  if (t.phase === 'playing') t.deadline = now + next; else t.remainingMs = next;
  setLast(t, now, 'time', { value: Math.round((next - left) / 1000) });
}
export function changeScore(t, delta, now) {
  const done = addScore(t, delta);
  if (t.snap) t.snap.score = Math.max(0, t.snap.score + done);
  setLast(t, now, 'score', { value: done });
}

/* ---------- what each audience may see ---------- */
function answerVisible(t, settings) {
  return !!t.outcome && (['solved', 'revealed'].includes(t.outcome) || (['failed', 'timeup'].includes(t.outcome) && settings.revealOnFail));
}
/** What a screen may show of the word. A multiple-choice answer is one question mark until it may be seen. */
const shown = (t, open) => (t.word.choices ? (open ? t.word.answer : '?') : maskOf(t.word.answer, t.guessed));
/** How many letters each building block has, when the blocks simply join up to the word: [3, 6] for sun+flower. */
export function blocksOf(w) {
  const p = String(w.parts ?? '').split('+').map(x => x.trim()).filter(Boolean); return !w.choices && p.length > 1 && p.join('').toLowerCase() === w.answer.toLowerCase() ? p.map(x => chars(x).length) : null;
}
export function progressOf(t) {
  if (!t.word) return 0;
  if (t.word.choices) return t.outcome === 'solved' ? 100 : 0;
  const all = lettersIn(t.word.answer);
  return Math.round([...all].filter(l => t.guessed.includes(l)).length / all.size * 100);
}
export function viewsOf(t, settings) {
  const w = t.word;
  const base = { rev: t.rev, phase: t.phase, outcome: t.outcome ?? null, round: t.round, roundId: roundIdOf(t), score: t.score, lives: t.lives, maxLives: t.maxLives,
    deadline: t.deadline ?? null, remainingMs: t.remainingMs ?? null, durationMs: t.durationMs ?? null, solved: t.stats.solved, progress: progressOf(t),
    shield: t.shield, double: t.double, wager: t.wager ?? null, won: t.won ?? null, betIn: t.phase === 'wager' ? t.bet != null : null, joey: !!t.joey, joeys: t.stats.joeys, outfits: t.outfits };
  const student = { ...base, guessed: t.guessed, wrong: t.wrong, last: t.last ?? null, previous: t.previous ? { outcome: t.previous.outcome, seq: t.previous.seq } : null,
    powers: settings.powerUps ? t.bag : null, streak: t.streak, ...(t.phase === 'wager' && { bet: t.bet ?? null, betMax: t.betMax, category: t.betCategory }),
    hintsLeft: settings.hintsEnabled ? Math.max(0, settings.hintsPerWord - t.hintsUsed) : 0 };
  if (t.previous && (['solved', 'revealed'].includes(t.previous.outcome) || (t.previous.outcome !== 'skipped' && settings.revealOnFail))) student.previous.answer = t.previous.answer;
  if (w) {
    Object.assign(student, { mask: shown(t, answerVisible(t, settings)), choices: w.choices ?? null, tried: t.tried, blocks: blocksOf(w), category: w.category ?? '', clue: w.clue || w.definition || '', clueZh: (w.clue ? w.clueZh : w.definitionZh || w.clueZh) || '', difficulty: w.difficulty ?? '', media: w.hasImage || w.hasAudio ? w.id : null });
    if (answerVisible(t, settings)) student.reveal = { answer: w.answer, definition: w.definition ?? '', definitionZh: w.definitionZh ?? '', example: w.example ?? '', explanation: w.explanation ?? '', parts: w.parts ?? '' };
  }
  const score = { score: t.score, solved: t.stats.solved, missed: t.stats.missed, correct: t.stats.correct, wrong: t.stats.wrong, hints: t.stats.hints, timeMs: t.stats.timeMs, joeys: t.stats.joeys };
  const projection = { ...base, category: student.category ?? '', wrongCount: t.wrong.length, hidden: t.hideProjection, stats: score };
  if (w) { projection.mask = !t.hideProjection ? student.mask : w.choices ? '?' : maskOf(w.answer, ''); projection.difficulty = w.difficulty ?? ''; projection.blocks = student.blocks; projection.pick = !!w.choices; }
  if (t.last) projection.last = t.hideProjection ? { type: t.last.type, at: t.last.at } : t.last;
  if (!t.hideProjection) projection.guessed = t.guessed, projection.wrong = t.wrong;
  const teacher = { ...student, answer: w?.answer ?? null, stats: score, hintsUsed: t.hintsUsed };
  return { rev: t.rev, student, projection, teacher, score };
}

/* ---------- ranking and reporting ---------- */
export function accuracy(s) { const n = (s.correct ?? 0) + (s.wrong ?? 0); return n ? Math.round(s.correct / n * 100) : null; }
/** rows: [{id, score, solved, ...}] -> sorted copies with a shared rank for ties. */
export function rank(rows) {
  const sorted = [...rows].sort((a, b) => b.score - a.score || (b.solved ?? 0) - (a.solved ?? 0) || String(a.id).localeCompare(String(b.id)));
  let last = null;
  return sorted.map((r, i) => (last = { ...r, rank: last && last.score === r.score && last.solved === r.solved ? last.rank : i + 1 }));
}
export function buildReport(room, teams, now) {
  const wrongLetters = {}, unfoundLetters = {}, words = {}, bank = room.bank ?? {};
  const rows = teams.map(t => {
    for (const r of t.log) {
      for (const l of r.wrong) wrongLetters[l] = (wrongLetters[l] ?? 0) + 1;
      if (r.outcome !== 'skipped') {
        if (r.outcome !== 'solved') for (const l of r.missing) unfoundLetters[l] = (unfoundLetters[l] ?? 0) + 1;
        const w = words[r.word] ??= { id: r.id ?? null, word: r.word, category: r.category, difficulty: r.difficulty, attempts: 0, missed: 0, timeMs: 0, hints: 0, wrong: {} };
        w.attempts += 1; w.hints += r.hints; if (r.outcome !== 'solved') w.missed += 1; else w.timeMs += r.timeMs;
        for (const l of r.wrong) w.wrong[l] = (w.wrong[l] ?? 0) + 1;
      }
    }
    const info = room.teams[t.id];
    return { id: t.id, name: info.name, color: info.color, emblem: info.emblem, avatar: info.avatar ?? null, hat: info.hat ?? null, fur: info.fur ?? null, outfit: info.outfit ?? null, score: t.score, ...t.stats, accuracy: accuracy(t.stats),
      averageMs: t.stats.solved ? Math.round(t.stats.timeMs / t.stats.solved) : null, log: t.log };
  });
  const byWord = Object.values(words).map(({ wrong, timeMs, ...w }) => {
    const e = bank[w.id] ?? {}, solved = w.attempts - w.missed;
    return { ...w, solved, averageMs: solved ? Math.round(timeMs / solved) : null, mixedUp: Object.entries(wrong).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([l]) => l).join(''),
      adHoc: !!e.adHoc || !bank[w.id], ...Object.fromEntries(['clue', 'definition', 'example', 'explanation', 'clueZh', 'definitionZh'].filter(f => e[f]).map(f => [f, e[f]])) };
  }).sort((a, b) => b.missed / b.attempts - a.missed / a.attempts || b.missed - a.missed || a.word.localeCompare(b.word));
  return { name: room.settings.name, subject: room.settings.subject, grade: room.settings.grade, mode: room.settings.mode, createdAt: room.createdAt, endedAt: now,
    teams: rank(rows), wrongLetters, unfoundLetters, words: byWord, missedWords: byWord.filter(w => w.missed).map(({ word, attempts, missed }) => ({ word, attempts, missed })).sort((a, b) => b.missed - a.missed) };
}
