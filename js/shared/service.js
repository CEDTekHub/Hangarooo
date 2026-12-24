/**
 * Room service: every operation a teacher or student can request.
 *
 * `store` is the only way to touch data, so the same code runs on the Admin SDK
 * (functions/index.js) and on the in-memory store of the demonstration mode.
 *   store.get(path), store.update({path: value|null}), store.push(path, value),
 *   store.transaction(path, fn) -> {committed, value}   fn returns undefined to abort
 *
 * Each team's authoritative state, answer included, lives at
 * privateRooms/{room}/teams/{team} and only changes inside a transaction there.
 * What people may see is copied to rooms/{room}/teams/{team}/{audience}, guarded
 * by the state revision so an older copy can never overwrite a newer one.
 */
import * as E from './engine.js';
const { GameError } = E;
const fail = (code, message) => { throw new GameError(code, message); };

export const TEAM_IDS = ['team1', 'team2', 'team3', 'team4', 'team5'];
const HOUR = 3_600_000, WAGER_MS = 30_000;
const COLORS = /^#[0-9a-f]{6}$/i;
export const AVATARS = ['roo', 'koala', 'cockatoo', 'platypus', 'wombat', 'dingo', 'echidna', 'turtle'];
export const HATS = ['none', 'explorer', 'crown', 'cap', 'goggles', 'headphones', 'flower', 'wizard', 'party'];
/** Coats for the kangaroo, so several teams can choose him and still tell themselves apart. */
export const FURS = ['tan', 'red', 'grey', 'gold', 'snow'];
export const WORLDS = ['jungle', 'reef', 'crystal', 'sky', 'dunes', 'frost'];
const EMBLEMS = ['leaf', 'compass', 'sun', 'feather', 'flag', 'mountain', 'boomerang', 'star'];
const text = (v, max, fallback = '') => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || fallback;
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return v === '' || v == null || !Number.isFinite(n) ? d : Math.min(hi, Math.max(lo, n)); };
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const needId = (v, what) => (typeof v === 'string' && ID.test(v) ? v : fail('invalid-argument', `Missing or invalid ${what}.`));

export function cleanSettings(s = {}) {
  const sc = s.scoring ?? {}, D = E.DEFAULT_SCORING;
  return {
    name: text(s.name, 60, 'Classroom Arena'), subject: text(s.subject, 40), grade: text(s.grade, 30),
    mode: E.MODES.includes(s.mode) ? s.mode : 'same',
    rounds: int(s.rounds, 1, 30, 5), roundSeconds: int(s.roundSeconds, 0, 3600, 120),
    maxWrong: int(s.maxWrong, 1, 10, 6),
    difficulty: E.DIFFICULTIES.includes(s.difficulty) ? s.difficulty : 'mixed',
    scoring: { correct: int(sc.correct, 0, 1000, D.correct), wrong: int(sc.wrong, -1000, 0, D.wrong), complete: int(sc.complete, 0, 1000, D.complete),
      life: int(sc.life, 0, 1000, D.life), hint: int(sc.hint, -1000, 0, D.hint), timePer10s: int(sc.timePer10s, 0, 100, D.timePer10s) },
    autoAdvance: !!s.autoAdvance, hintsEnabled: s.hintsEnabled !== false, hintsPerWord: int(s.hintsPerWord, 0, 10, 2),
    revealOnFail: !!s.revealOnFail, sound: s.sound !== false, allowNicknames: !!s.allowNicknames, allowSpectators: !!s.allowSpectators,
    requireTeamCode: !!s.requireTeamCode, hideLetters: s.hideLetters !== false, liveRanking: s.liveRanking !== false, powerUps: !!s.powerUps, finalWager: !!s.finalWager, choices: s.choices !== false, chinese: s.chinese !== false,
    world: WORLDS.includes(s.world) || s.world === 'tour' ? s.world : 'jungle', retentionDays: int(s.retentionDays, 0, 365, 30)
  };
}

export function createService(store, { now = Date.now } = {}) {
  const cache = new Map();   // fixed room configuration, one minute per instance
  const P = id => `privateRooms/${id}`, R = id => `rooms/${id}`;

  async function config(roomId) {
    needId(roomId, 'room');
    const hit = cache.get(roomId);
    if (hit && hit.until > now()) return hit.cfg;
    const cfg = await store.get(`${P(roomId)}/config`);
    if (!cfg) fail('not-found', 'That room no longer exists.');
    cfg.bank = await store.get(`${P(roomId)}/bank`) ?? {};
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    cache.set(roomId, { cfg, until: now() + 60_000 });
    return cfg;
  }
  async function live(roomId) {
    const cfg = await config(roomId);
    if (cfg.expiresAt < now()) fail('expired', 'This room has expired.');
    return cfg;
  }
  async function owned(roomId, ctx) {
    const cfg = await config(roomId);
    if (!ctx.teacher || cfg.ownerUid !== ctx.uid) fail('permission-denied', 'Only the teacher who created this room can do that.');
    return cfg;
  }
  async function limit(key, max, windowMs) {
    const t = now();
    const { value } = await store.transaction(`limits/${key}`, c => (c && c.until > t ? { n: c.n + 1, until: c.until } : { n: 1, until: t + windowMs }));
    if (value.n > max) fail('resource-exhausted', 'Too many attempts. Please wait a minute and try again.');
  }

  /* ---- team transactions ---- */
  async function change(roomId, cfg, tid, meta, fn) {
    if (!cfg.teams[tid]) fail('invalid-argument', 'Unknown team.');
    let out, error, before;
    const { committed, value } = await store.transaction(`${P(roomId)}/teams/${tid}`, raw => {
      out = undefined; error = undefined; before = undefined;
      if (raw === null) return null;              // cold cache on the first pass; the SDK retries with real data
      const t = E.hydrate(raw);
      before = { word: t.word?.id, seq: t.seq, phase: t.phase };
      if (E.isRepeat(t, meta.actionId)) { out = { result: 'repeat' }; return undefined; }
      try { out = fn(t); } catch (e) { if (!(e instanceof GameError)) throw e; error = e; return undefined; }
      if (out === false) return undefined;
      E.remember(t, meta.actionId);
      t.rev += 1;
      return JSON.parse(JSON.stringify(t));
    });
    if (error) throw error;
    if (!committed || value === null) {
      if (out === undefined) fail('not-found', 'That team no longer exists.');
      return { out, changed: false };
    }
    const t = E.hydrate(value);
    const views = E.viewsOf(t, cfg.settings);
    const jobs = [store.transaction(`${R(roomId)}/teams/${tid}`, cur => (cur && cur.rev >= views.rev ? undefined : JSON.parse(JSON.stringify(views))))];
    if (t.word?.id !== before.word || t.seq !== before.seq) {
      const media = t.word && (t.word.hasImage || t.word.hasAudio) ? await store.get(`${P(roomId)}/media/${t.word.id}`) : null;
      jobs.push(store.update({ [`${R(roomId)}/media/${tid}`]: media ? { id: t.word.id, ...media } : null }));
    }
    const l = t.last ?? {};
    jobs.push(store.push(`${R(roomId)}/events`, JSON.parse(JSON.stringify({
      actionId: meta.actionId ?? null, roomId, teamId: tid, uid: meta.uid ?? 'server', roundId: E.roundIdOf(t), action: meta.action, result: out?.result ?? l.type,
      letter: l.letter ?? null, value: l.value ?? null, at: now(), rev: t.rev, score: t.score }))));
    await Promise.all(jobs);
    if (E.FINISHED.includes(t.phase) && !E.FINISHED.includes(before.phase)) await afterFinish(roomId, cfg);
    return { out, changed: true, team: t };
  }
  const everyTeam = (cfg, fn) => Promise.all(Object.keys(cfg.teams).map(fn));

  /** When the last playing team finishes: tell the dashboard and, if asked to, book the next round. */
  async function afterFinish(roomId, cfg) {
    const teams = Object.values(await store.get(`${P(roomId)}/teams`) ?? {});
    const inPlay = teams.filter(t => t.phase !== 'waiting');
    if (!inPlay.length || !inPlay.every(t => E.FINISHED.includes(t.phase))) return;
    const at = cfg.settings.autoAdvance && cfg.settings.mode !== 'controlled' ? now() + 7000 : null;
    const { committed, value } = await store.transaction(`${P(roomId)}/meta`, m => (m === null ? null : m.status !== 'active' || m.roundOver ? undefined : { ...m, roundOver: true, autoNextAt: at }));
    if (committed && value) await store.update({ [`${R(roomId)}/publicState/roundOver`]: true, [`${R(roomId)}/publicState/autoNextAt`]: at });
  }

  /* ---- choosing words ---- */
  /** The words in play: the whole bank, or only the ones chosen for a replay. */
  const pool = (cfg, only) => { const all = Object.keys(cfg.bank).filter(id => !cfg.bank[id].adHoc), some = Object.values(only ?? {}).filter(id => all.includes(id)); return some.length ? some : all; };
  const roundsOf = (cfg, m) => (cfg.settings.mode === 'marathon' ? 1 : m?.rounds ?? cfg.settings.rounds);
  /** Take n ids; when the bank runs dry, go round again. `alike` picks words of similar complexity. */
  function draw(m, cfg, n, alike) {
    const all = pool(cfg, m.only);
    let q = Object.values(m.queue ?? {});
    if (q.length < n) q = [...q, ...E.shuffle(all.filter(id => !q.includes(id)))];
    while (q.length < n) q = [...q, ...E.shuffle(all)];
    let taken;
    if (alike) {
      const c = id => E.complexity(cfg.bank[id]), anchor = c(q[0]);
      taken = [...q].sort((a, b) => Math.abs(c(a) - anchor) - Math.abs(c(b) - anchor)).slice(0, n);
      const left = [...q]; for (const id of taken) left.splice(left.indexOf(id), 1);
      m.queue = left; taken = E.shuffle(taken);
    } else { taken = q.slice(0, n); m.queue = q.slice(n); }
    return taken;
  }
  const entryOf = (cfg, id) => ({ id, ...cfg.bank[id] });
  const roundMs = cfg => cfg.settings.roundSeconds * 1000;

  function marathonNext(t, cfg, at) {
    if (!t.queue.length) t.queue = E.shuffle(pool(cfg, t.only));
    const id = t.queue.shift();
    if (t.word) t.previous = { answer: t.word.answer, outcome: t.outcome, seq: t.seq };
    const last = t.last;
    E.startWord(t, entryOf(cfg, id), { now: at, lives: cfg.settings.maxWrong, keepClock: true });
    if (last && t.seq > 1) t.last = last;
  }
  /** After a guess, skip or reveal: a marathon team moves straight on, and stops for good at the deadline. */
  function marathonStep(t, cfg, at) {
    if (cfg.settings.mode !== 'marathon' || !E.FINISHED.includes(t.phase) || t.phase === 'done') return;
    if (t.phase === 'timeup' || (t.remainingMs != null && t.remainingMs <= 0)) { t.phase = 'done'; return; }
    marathonNext(t, cfg, at);
  }

  async function dealRound(roomId, cfg, meta, m) {
    const at = now();
    const seats = await store.get(`${P(roomId)}/seats`) ?? {}, best = m.wager ? await bestScore(roomId) : 0;
    await everyTeam(cfg, tid => {
      if (seats[tid]?.state === 'open' || cfg.settings.mode === 'controlled') return null;
      return change(roomId, cfg, tid, { ...meta, action: 'round-start', actionId: `${meta.actionId}-${tid}` }, t => {
        if (t.round >= m.round) return false;
        if (m.wager) { E.openWager(t, wagerInfo(cfg, m, tid, best), at); return { result: 'wager' }; }
        dealTeam(t, cfg, m, tid, at);
        return { result: 'start' };
      });
    });
  }
  const bestScore = async roomId => Math.max(0, ...Object.values(await store.get(`${P(roomId)}/teams`) ?? {}).map(t => t.score ?? 0));
  const wagerInfo = (cfg, m, tid, best) => ({ round: m.round, category: cfg.bank[m.current[tid]]?.category, best });
  /** Everyone has chosen, time is up, or the teacher moves on: deal the last word with each team's wager on it. */
  async function closeWager(roomId, cfg, force) {
    if (!force) {
      const inIt = Object.values(await store.get(`${P(roomId)}/teams`) ?? {}).filter(t => t.phase === 'wager');
      if (inIt.length && inIt.every(t => t.bet != null)) force = true;
    }
    const { committed, value: m } = await store.transaction(`${P(roomId)}/meta`, m => (m === null ? null : !m.wager || m.status !== 'active' || !force && m.wager > now() ? undefined : { ...m, wager: null }));
    if (!committed || !m) return false;
    await store.update({ [`${R(roomId)}/publicState/wager`]: null });
    const at = now();
    await everyTeam(cfg, tid => change(roomId, cfg, tid, { action: 'round-start', actionId: `wager-${m.game ?? 0}-${m.round}-${tid}` }, t => {
      if (t.phase !== 'wager') return false;
      dealTeam(t, cfg, m, tid, at, t.bet ?? 0); return { result: 'start' };
    }));
    return true;
  }
  function dealTeam(t, cfg, m, tid, at, wager = null) {
    const s = cfg.settings;
    t.previous = null;
    if (s.mode === 'marathon') {
      t.word = null; t.round = m.round; t.durationMs = roundMs(cfg) || null; t.remainingMs = t.durationMs;
      t.phase = 'waiting'; t.only = m.only ?? null; t.queue = E.shuffle(pool(cfg, m.only));
      marathonNext(t, cfg, at);
    } else E.startWord(t, entryOf(cfg, m.current[tid]), { round: m.round, now: at, durationMs: roundMs(cfg), lives: s.maxWrong, wager });
  }

  async function advance(roomId, cfg, meta, expected, auto) {
    let error;
    const { committed, value: m } = await store.transaction(`${P(roomId)}/meta`, m => {
      error = undefined;
      if (m === null) return null;
      if (m.status === 'ended') { error = ['failed-precondition', 'This game has ended.']; return undefined; }
      if (expected !== undefined && m.round !== expected) { error = ['stale-round', 'That round has already moved on.']; return undefined; }
      if (auto && (!m.autoNextAt || m.autoNextAt > now())) { error = ['too-early', 'Not yet.']; return undefined; }
      const last = roundsOf(cfg, m);
      if (cfg.settings.mode !== 'controlled' && m.round >= last) { error = ['last-round', 'That was the final round. Use End Game to see the results.']; return undefined; }
      m.round += 1; m.status = 'active'; m.roundOver = false; m.autoNextAt = null;
      m.wager = cfg.settings.finalWager && ['same', 'different'].includes(cfg.settings.mode) && last > 1 && m.round === last ? now() + WAGER_MS : null;
      if (cfg.settings.mode === 'same') { const [id] = draw(m, cfg, 1); m.current = Object.fromEntries(Object.keys(cfg.teams).map(t => [t, id])); }
      if (cfg.settings.mode === 'different') { const ids = Object.keys(cfg.teams), got = draw(m, cfg, ids.length, true); m.current = Object.fromEntries(ids.map((t, i) => [t, got[i]])); }
      return m;
    });
    if (error?.[0] === 'last-round' && auto) return endGame(roomId, cfg);
    if (error) fail(...error);
    if (!committed || !m) fail('not-found', 'That room no longer exists.');
    await store.update({ [`${R(roomId)}/publicState/round`]: m.round, [`${R(roomId)}/publicState/status`]: 'active', [`${R(roomId)}/publicState/roundOver`]: false, [`${R(roomId)}/publicState/autoNextAt`]: null, [`${R(roomId)}/publicState/wager`]: m.wager ?? null });
    await dealRound(roomId, cfg, meta, m);
    return { round: m.round };
  }

  async function report(roomId, cfg) {
    const teams = Object.values(await store.get(`${P(roomId)}/teams`) ?? {}).map(E.hydrate);
    const seats = await store.get(`${P(roomId)}/seats`) ?? {};
    const looks = await store.get(`${R(roomId)}/publicState/teams`) ?? {}, dressed = Object.fromEntries(Object.entries(cfg.teams).map(([id, t]) => { const { avatar = t.avatar, hat = t.hat, fur = t.fur, outfit = null } = looks[id] ?? {}; return [id, { ...t, avatar, hat, fur, outfit }]; }));
    return E.buildReport({ ...cfg, teams: dressed }, teams.filter(t => t.log.length || t.score || seats[t.id]?.uid), now());
  }
  async function endGame(roomId, cfg) {
    const { committed, value } = await store.transaction(`${P(roomId)}/meta`, m => (m === null ? null : m.status === 'ended' ? undefined : { ...m, status: 'ended', autoNextAt: null, wager: null }));
    if (!committed || !value) return { ended: true };
    await everyTeam(cfg, tid => change(roomId, cfg, tid, { action: 'end-game' }, t => {
      t.wager = null;   // the teacher stopped the game, so nobody loses a wager
      if (['playing', 'paused'].includes(t.phase)) E.finishWord(t, 'timeup', now(), cfg.settings.scoring), t.log.at(-1).outcome = 'unfinished', t.outcome = 'unfinished';
      t.phase = 'done'; t.last = { type: 'done', at: now() };
      return { result: 'done' };
    }));
    const r = await report(roomId, cfg), first = r.teams.filter(t => t.rank === 1 && t.score > 0);
    if (r.teams.length > 1) await Promise.all(first.map(w => change(roomId, cfg, w.id, { action: 'outfit' }, t => (E.award(t, 'robe').length ? { result: 'outfit' } : false))));
    if (value.only) r.name = `${r.name} (replay)`;
    r.expiresAt = cfg.settings.retentionDays ? now() + cfg.settings.retentionDays * 24 * HOUR : cfg.expiresAt;
    await store.update({ [`results/${cfg.ownerUid}/${roomId}${value.game ? `-${value.game}` : ''}`]: JSON.parse(JSON.stringify(r)), [`${R(roomId)}/publicState/status`]: 'ended', [`${R(roomId)}/publicState/autoNextAt`]: null, [`${R(roomId)}/publicState/leaderboard`]: true, [`${R(roomId)}/publicState/wager`]: null });
    return { ended: true };
  }

  /* ---- joining ---- */
  async function findRoom(code, ctx) {
    await limit(`join/${ctx.uid}`, 30, 60_000);
    if (ctx.ip) await limit(`ip/${ctx.ip.replace(/[^A-Za-z0-9]/g, '_')}`, 300, 60_000);   // a whole class shares one address
    const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) fail('invalid-code', 'Room codes have 6 letters and numbers.');
    const roomId = await store.get(`roomCodes/${c}`);
    if (!roomId) fail('invalid-code', 'No room has that code. Check it and try again.');
    const cfg = await live(roomId);
    return { roomId, cfg };
  }
  const memberPath = (roomId, uid) => `${R(roomId)}/members/${uid}`;

  async function dismiss(roomId, tid, uid, reason) {
    if (uid) await store.update({ [memberPath(roomId, uid)]: { role: 'removed', reason }, [`${R(roomId)}/presence/${tid}/${uid}`]: null });
  }

  /* ---- the actions ---- */
  const teamOp = (action, fn) => async (p, ctx) => {
    const cfg = await owned(p.roomId, ctx);
    const r = await change(p.roomId, cfg, needId(p.teamId, 'team'), { action, uid: ctx.uid, actionId: p.actionId }, t => fn(t, p, cfg));
    if (r.changed && E.FINISHED.includes(r.team.phase) === false) await reopen(p.roomId);
    return { result: r.out?.result ?? 'ok', changed: r.changed };
  };
  async function reopen(roomId) {   // a reset or a new question can put a finished round back in play
    const { committed, value } = await store.transaction(`${P(roomId)}/meta`, m => (m === null ? null : m.roundOver ? { ...m, roundOver: false, autoNextAt: null } : undefined));
    if (committed && value) await store.update({ [`${R(roomId)}/publicState/roundOver`]: false, [`${R(roomId)}/publicState/autoNextAt`]: null });
  }
  /** Back to the lobby with a clean score. `only` limits the words to a replay. */
  async function again(p, ctx, { only = null, rounds = null } = {}) {
    const cfg = await owned(p.roomId, ctx); await live(p.roomId);
    const { value: m } = await store.transaction(`${P(p.roomId)}/meta`, m => (m === null ? null : { ...m, status: 'lobby', round: 0, roundOver: false, autoNextAt: null, current: null, game: (m.game ?? 0) + 1, wager: null, only, rounds, queue: E.shuffle(pool(cfg, only)) }));
    if (!m) fail('not-found', 'That room no longer exists.');
    await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'reset-game', uid: ctx.uid }, t => {
      const keep = { rev: t.rev, seq: t.seq, seen: t.seen, outfits: t.outfits, hideProjection: t.hideProjection };
      for (const k of Object.keys(t)) delete t[k];
      Object.assign(t, E.newTeam(tid), keep);
      return { result: 'reset' };
    }));
    await store.update({ [`${R(p.roomId)}/publicState/status`]: 'lobby', [`${R(p.roomId)}/publicState/round`]: 0, [`${R(p.roomId)}/publicState/roundOver`]: false, [`${R(p.roomId)}/publicState/autoNextAt`]: null, [`${R(p.roomId)}/publicState/wager`]: null, [`${R(p.roomId)}/publicState/game`]: m.game, [`${R(p.roomId)}/publicState/replay`]: only ? only.length : null,
      [`${R(p.roomId)}/publicState/totalRounds`]: ['marathon', 'controlled'].includes(cfg.settings.mode) ? 0 : roundsOf(cfg, m), [`${R(p.roomId)}/publicState/leaderboard`]: cfg.settings.liveRanking !== false });
    return { ok: true };
  }
  const playable = t => { if (!['playing', 'paused'].includes(t.phase)) fail('not-playing', 'This team is not playing right now.'); };

  const actions = {
    async createRoom(p, ctx) {
      if (!ctx.teacher) fail('permission-denied', 'Sign in with a teacher account to create a room.');
      await limit(`create/${ctx.uid}`, 20, HOUR);
      const settings = cleanSettings(p.settings);
      const teamsIn = Array.isArray(p.teams) ? p.teams.slice(0, 5) : [];
      if (teamsIn.length < 2) fail('invalid-argument', 'A game needs two to five teams.');
      const teams = {}, codes = {}, seats = {}, pubTeams = {}, states = {}, views = {};
      teamsIn.forEach((t, i) => {
        const id = TEAM_IDS[i];
        teams[id] = { name: text(t?.name, 28, `Team ${i + 1}`), color: COLORS.test(t?.color) ? t.color : '#1b8a5a', emblem: EMBLEMS.includes(t?.emblem) ? t.emblem : EMBLEMS[i], avatar: AVATARS.includes(t?.avatar) ? t.avatar : AVATARS[i], hat: HATS.includes(t?.hat) ? t.hat : 'none', fur: FURS.includes(t?.fur) ? t.fur : 'tan' };
        codes[id] = E.randomCode(4, '23456789'); seats[id] = { state: 'open' };
        pubTeams[id] = { ...teams[id], seat: 'open' };
        states[id] = { ...E.newTeam(id), hideProjection: settings.hideLetters };
        views[id] = E.viewsOf(states[id], settings);
      });
      const bank = {}, media = {}, seen = new Set();
      const raw = Array.isArray(p.entries) ? p.entries.slice(0, E.LIMITS.entries) : [];
      for (const r of raw) {
        const c = E.checkEntry(settings.choices ? r : { ...r, choices: null });
        if (!c.ok || (settings.difficulty !== 'mixed' && c.entry.difficulty !== settings.difficulty)) continue;
        const key = E.keyOf(c.entry); if (seen.has(key)) continue; seen.add(key);
        const id = E.randomCode(10); const { image, audio, ...e } = c.entry;
        if (image || audio) { media[id] = { ...(image && { image }), ...(audio && { audio }) }; if (image) e.hasImage = true; if (audio) e.hasAudio = true; }
        for (const k of Object.keys(e)) if (e[k] === '') delete e[k];
        bank[id] = e;
      }
      const n = Object.keys(bank).length;
      if (!n) fail('invalid-argument', settings.difficulty === 'mixed' ? 'Choose a word bank with at least one valid word.' : `The chosen word bank has no valid "${settings.difficulty}" words.`);
      if (JSON.stringify(media).length > 8_000_000) fail('invalid-argument', 'The picture and audio clues in this word bank are too large for one room. Use fewer of them.');
      if (settings.mode === 'different' && n < teamsIn.length) fail('invalid-argument', 'Different Word Challenge needs at least one word per team.');

      const roomId = E.randomCode(20, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
      let code;
      for (let i = 0; ; i++) {
        code = E.randomCode(6);
        if ((await store.transaction(`roomCodes/${code}`, c => (c ? undefined : roomId))).committed) break;
        if (i > 8) fail('unavailable', 'Could not reserve a room code. Please try again.');
      }
      const createdAt = now(), expiresAt = createdAt + 12 * HOUR, projectionKey = E.randomCode(24);
      await store.update(JSON.parse(JSON.stringify({
        [`${P(roomId)}/config`]: { ownerUid: ctx.uid, code, projectionKey, settings, teams, codes, createdAt, expiresAt },
        [`${P(roomId)}/meta`]: { status: 'lobby', round: 0, locked: false, roundOver: false, queue: E.shuffle(Object.keys(bank)) },
        [`${P(roomId)}/bank`]: bank, [`${P(roomId)}/media`]: Object.keys(media).length ? media : null,
        [`${P(roomId)}/seats`]: seats, [`${P(roomId)}/teams`]: states,
        [`${R(roomId)}/ownerUid`]: ctx.uid,
        [`${R(roomId)}/publicState`]: { code, name: settings.name, subject: settings.subject, grade: settings.grade, mode: settings.mode, status: 'lobby', round: 0,
          totalRounds: ['marathon', 'controlled'].includes(settings.mode) ? 0 : settings.rounds, locked: false, roundOver: false, leaderboard: settings.liveRanking, world: settings.world, sound: settings.sound, chinese: settings.chinese,
          projection: { layout: 'arena', spotlight: 'team1', hideLetters: settings.hideLetters }, teams: pubTeams, expiresAt },
        [`${R(roomId)}/teams`]: views,
        [`users/${ctx.uid}/rooms/${roomId}`]: { code, name: settings.name, createdAt, expiresAt }
      })));
      return { roomId, code, projectionKey, words: n, skipped: raw.length - n };
    },

    async lookupRoom(p, ctx) {
      const { roomId, cfg } = await findRoom(p.code, ctx);
      const pub = await store.get(`${R(roomId)}/publicState`);
      if (!pub) fail('invalid-code', 'No room has that code. Check it and try again.');
      if (pub.status === 'ended') fail('ended', 'That game has already ended.');
      const s = cfg.settings;
      return { roomId, name: pub.name, subject: pub.subject ?? '', status: pub.status, locked: pub.locked, teams: pub.teams, requireTeamCode: s.requireTeamCode, allowNicknames: s.allowNicknames, allowSpectators: s.allowSpectators,
        you: await store.get(memberPath(roomId, ctx.uid)) };
    },

    async joinTeam(p, ctx) {
      const { roomId, cfg } = await findRoom(p.code, ctx);
      const tid = needId(p.teamId, 'team');
      if (!cfg.teams[tid]) fail('invalid-argument', 'Unknown team.');
      const [m, me] = await Promise.all([store.get(`${P(roomId)}/meta`), store.get(memberPath(roomId, ctx.uid))]);
      if (!m || m.status === 'ended') fail('ended', 'That game has already ended.');
      const role = p.spectator ? 'spectator' : 'player';
      if (me?.role === 'player' && me.teamId === tid) return { roomId, teamId: tid, role: 'player', resumed: true };
      if (me && ['player', 'spectator'].includes(me.role) && me.teamId !== tid) fail('already-on-team', `This device already belongs to ${cfg.teams[me.teamId].name}.`);
      if (cfg.settings.requireTeamCode) {
        await limit(`teamcode/${ctx.uid}`, 10, 60_000);
        if (String(p.accessCode ?? '').trim() !== cfg.codes[tid]) fail('bad-team-code', 'That team access code is not right.');
      }
      if (role === 'spectator') {
        if (!cfg.settings.allowSpectators) fail('permission-denied', 'The teacher has not allowed spectators.');
        if (m.locked) fail('locked', 'The teacher has locked this room.');
        await store.update({ [memberPath(roomId, ctx.uid)]: { role, teamId: tid } });
        return { roomId, teamId: tid, role };
      }
      const nickname = cfg.settings.allowNicknames ? text(p.nickname, 20) : '';
      let error;
      const { committed } = await store.transaction(`${P(roomId)}/seats/${tid}`, seat => {
        error = undefined;
        if (seat === null) return null;
        if (seat.state === 'blocked') { error = ['blocked', 'The teacher has disconnected this team. Ask to be let back in.']; return undefined; }
        if (m.locked && !seat.invited) { error = ['locked', 'The teacher has locked this room.']; return undefined; }
        if (seat.state === 'taken' && seat.uid !== ctx.uid) { error = ['seat-taken', 'Another device is already playing for this team.']; return undefined; }
        return { state: 'taken', uid: ctx.uid, joinedAt: now(), ...(nickname && { nickname }) };
      });
      if (error) fail(...error);
      if (!committed) fail('unavailable', 'Please try again.');
      await store.update({ [memberPath(roomId, ctx.uid)]: { role, teamId: tid }, [`${R(roomId)}/publicState/teams/${tid}/seat`]: 'taken', [`${R(roomId)}/publicState/teams/${tid}/nickname`]: nickname || null });
      if (m.status === 'active' && cfg.settings.mode !== 'controlled') {   // a late team starts the current round with a full clock
        const best = m.wager ? await bestScore(roomId) : 0;
        const r = await change(roomId, cfg, tid, { action: 'late-start', uid: ctx.uid }, t => (t.round >= m.round || t.phase !== 'waiting' ? false : (m.wager ? E.openWager(t, wagerInfo(cfg, m, tid, best), now()) : dealTeam(t, cfg, m, tid, now()), { result: 'start' })));
        if (r.changed) await reopen(roomId);
      }
      return { roomId, teamId: tid, role };
    },

    async leaveTeam(p, ctx) {
      const cfg = await live(p.roomId);
      const me = await store.get(memberPath(p.roomId, ctx.uid));
      if (!me?.teamId) return { left: true };
      if (me.role === 'player') {
        const m = await store.get(`${P(p.roomId)}/meta`);
        if (m?.status !== 'lobby') fail('failed-precondition', 'Teams cannot be changed after the game has started.');
        await store.transaction(`${P(p.roomId)}/seats/${me.teamId}`, s => (s === null ? null : s.uid === ctx.uid ? { state: 'open' } : undefined));
        await store.update({ [`${R(p.roomId)}/publicState/teams/${me.teamId}/seat`]: 'open', [`${R(p.roomId)}/publicState/teams/${me.teamId}/nickname`]: null });
      }
      await store.update({ [memberPath(p.roomId, ctx.uid)]: null, [`${R(p.roomId)}/presence/${me.teamId}/${ctx.uid}`]: null });
      return { left: true, name: cfg.teams[me.teamId].name };
    },

    /** A team dresses its own character. Only the look changes; nothing about play or score. */
    async styleTeam(p, ctx) {
      const cfg = await live(p.roomId), me = await store.get(memberPath(p.roomId, ctx.uid));
      if (me?.role !== 'player' || !cfg.teams[me.teamId]) fail('permission-denied', 'Only the team can change its character.');
      await limit(`style/${ctx.uid}`, 60, 60_000);
      const base = `${R(p.roomId)}/publicState/teams/${me.teamId}`, up = {};
      if (AVATARS.includes(p.avatar)) up[`${base}/avatar`] = p.avatar;
      if (HATS.includes(p.hat)) up[`${base}/hat`] = p.hat;
      if (FURS.includes(p.fur)) up[`${base}/fur`] = p.fur;
      if (p.outfit === 'none') up[`${base}/outfit`] = null;
      else if (p.outfit !== undefined) {   // only what the team has earned
        if (!Object.values(await store.get(`${P(p.roomId)}/teams/${me.teamId}/outfits`) ?? {}).includes(p.outfit)) fail('not-earned', 'Your team has not earned that outfit yet.');
        up[`${base}/outfit`] = p.outfit;
      }
      if (!Object.keys(up).length) fail('invalid-argument', 'Choose a character, a hat or an outfit.');
      await store.update(up);
      return { ok: true };
    },

    async joinProjection(p, ctx) {
      const { roomId, cfg } = await findRoom(p.code, ctx);
      const key = String(p.key ?? '').toUpperCase().trim();
      if (key !== cfg.projectionKey) fail('permission-denied', 'This projection link is not valid. Open it again from the Teacher Control Center.');
      await store.update({ [memberPath(roomId, ctx.uid)]: { role: 'projection' } });
      return { roomId };
    },

    async guess(p, ctx) {
      const cfg = await live(p.roomId);
      needId(p.actionId, 'action id');
      const me = await store.get(memberPath(p.roomId, ctx.uid));
      if (me?.role !== 'player') fail('permission-denied', 'Only the team\u2019s playing device can choose letters.');
      if (p.teamId !== undefined && p.teamId !== me.teamId) fail('permission-denied', 'You can only play for your own team.');
      if (typeof p.roundId !== 'string') fail('invalid-argument', 'Missing round id.');
      const r = await change(p.roomId, cfg, me.teamId, { action: 'guess', uid: ctx.uid, actionId: p.actionId }, t => {
        const at = now(), out = E.guess(t, p, at, cfg.settings.scoring, { powerUps: cfg.settings.powerUps });
        marathonStep(t, cfg, at);
        return out;
      });
      return { ...r.out, rev: r.team?.rev ?? null };
    },
    async useHint(p, ctx) {
      const cfg = await live(p.roomId);
      needId(p.actionId, 'action id');
      const me = await store.get(memberPath(p.roomId, ctx.uid));
      if (me?.role !== 'player') fail('permission-denied', 'Only the team\u2019s playing device can ask for a hint.');
      if (!cfg.settings.hintsEnabled) fail('no-hints', 'Hints are switched off in this game.');
      if (typeof p.roundId !== 'string') fail('invalid-argument', 'Missing round id.');
      const r = await change(p.roomId, cfg, me.teamId, { action: 'hint', uid: ctx.uid, actionId: p.actionId }, t => {
        const at = now(), out = E.hint(t, { roundId: p.roundId, max: cfg.settings.hintsPerWord }, at, cfg.settings.scoring);
        marathonStep(t, cfg, at);
        return out;
      });
      return r.out;
    },

    async usePower(p, ctx) {
      const cfg = await live(p.roomId);
      needId(p.actionId, 'action id');
      const me = await store.get(memberPath(p.roomId, ctx.uid));
      if (me?.role !== 'player') fail('permission-denied', 'Only the team\u2019s playing device can use a power-up.');
      if (!cfg.settings.powerUps) fail('no-power', 'Power-ups are switched off in this game.');
      if (typeof p.roundId !== 'string') fail('invalid-argument', 'Missing round id.');
      const r = await change(p.roomId, cfg, me.teamId, { action: 'power', uid: ctx.uid, actionId: p.actionId }, t => {
        const at = now(), out = E.usePower(t, p, at, cfg.settings.scoring);
        marathonStep(t, cfg, at);
        return out;
      });
      return r.out;
    },
    async placeWager(p, ctx) {
      const cfg = await live(p.roomId);
      needId(p.actionId, 'action id');
      const me = await store.get(memberPath(p.roomId, ctx.uid));
      if (me?.role !== 'player') fail('permission-denied', 'Only the team\u2019s playing device can place the wager.');
      const r = await change(p.roomId, cfg, me.teamId, { action: 'wager', uid: ctx.uid, actionId: p.actionId }, t => E.placeBet(t, p.amount, now()));
      await closeWager(p.roomId, cfg, false);
      return r.out;
    },

    /** Any member's clock may ask; only the server's clock decides. */
    async tick(p, ctx) {
      const cfg = await live(p.roomId);
      const isOwner = ctx.teacher && cfg.ownerUid === ctx.uid;
      const me = isOwner ? null : await store.get(memberPath(p.roomId, ctx.uid));
      if (!isOwner && !['player', 'spectator', 'projection'].includes(me?.role)) fail('permission-denied', 'You are not in this room.');
      const teams = await store.get(`${P(p.roomId)}/teams`) ?? {};
      await Promise.all(Object.values(teams).filter(t => t.phase === 'playing' && t.deadline && t.deadline <= now()).map(t =>
        change(p.roomId, cfg, t.id, { action: 'time-up' }, s => {
          if (s.phase !== 'playing' || !s.deadline || s.deadline > now()) return false;
          const at = now();
          E.finishWord(s, 'timeup', at, cfg.settings.scoring);
          marathonStep(s, cfg, at);
          return { result: 'timeup' };
        })));
      const m = await store.get(`${P(p.roomId)}/meta`);
      if (m?.wager && m.wager <= now()) await closeWager(p.roomId, cfg, false);
      if (m?.autoNextAt && m.autoNextAt <= now()) {
        try { await advance(p.roomId, cfg, { uid: 'server', actionId: `auto-${m.round + 1}-${m.game ?? 0}` }, m.round, true); }
        catch (e) { if (!['stale-round', 'too-early', 'failed-precondition'].includes(e.code)) throw e; }
      }
      return { ok: true };
    },

    /* teacher: whole room */
    async startGame(p, ctx) {
      const cfg = await owned(p.roomId, ctx); await live(p.roomId);
      const seats = await store.get(`${P(p.roomId)}/seats`) ?? {};
      if (!Object.values(seats).some(s => s.state === 'taken')) fail('failed-precondition', 'Wait until at least one team has joined.');
      return advance(p.roomId, cfg, { uid: ctx.uid, actionId: needId(p.actionId, 'action id') }, 0);
    },
    async nextRound(p, ctx) {
      const cfg = await owned(p.roomId, ctx); await live(p.roomId);
      if (cfg.settings.mode === 'marathon') fail('failed-precondition', 'A Word Marathon has one long round. Use Restart Round or End Game.');
      if (cfg.settings.mode === 'controlled') fail('failed-precondition', 'In this mode, send each team its next question with Assign Word.');
      if (!Number.isInteger(p.round) || p.round < 1) fail('invalid-argument', 'Start the game first.');
      if ((await store.get(`${P(p.roomId)}/meta`))?.wager) { await closeWager(p.roomId, cfg, true); return { round: p.round }; }   // go straight to the last word
      // teams that were still working did not finish this round
      await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'round-closed', uid: ctx.uid }, t => {
        if (t.round !== p.round || !['playing', 'paused'].includes(t.phase)) return false;
        E.finishWord(t, 'timeup', now(), cfg.settings.scoring); t.log.at(-1).outcome = 'unfinished';
        return { result: 'unfinished' };
      }));
      return advance(p.roomId, cfg, { uid: ctx.uid, actionId: needId(p.actionId, 'action id') }, p.round);
    },
    async restartRound(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      const m = await store.get(`${P(p.roomId)}/meta`);
      if (m?.status !== 'active') fail('failed-precondition', 'There is no round to restart.');
      await reopen(p.roomId);
      await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'restart-round', uid: ctx.uid, actionId: `${needId(p.actionId, 'action id')}-${tid}` }, t => {
        if (!t.word) return false;
        if (cfg.settings.mode === 'marathon') {
          const keep = E.newTeam(tid);
          Object.assign(t, { score: 0, stats: keep.stats, log: [], outcome: null, streak: 0, bag: keep.bag, shield: false });
          dealTeam(t, cfg, m, tid, now());
        } else E.resetWord(t, now());
        return { result: 'reset' };
      }));
      return { ok: true };
    },
    async pauseAll(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      const r = await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'pause', uid: ctx.uid }, t => (E.pause(t, now()) ? { result: 'paused' } : false)));
      return { teams: r.filter(x => x.changed).length };
    },
    async resumeAll(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      const r = await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'resume', uid: ctx.uid }, t => (E.resume(t, now()) ? { result: 'resumed' } : false)));
      return { teams: r.filter(x => x.changed).length };
    },
    async endGame(p, ctx) { return endGame(p.roomId, await owned(p.roomId, ctx)); },
    /** The same teams play again, with only the words the teacher ticked in the report. */
    async replayWords(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      const all = pool(cfg), only = [...new Set(Array.isArray(p.ids) ? p.ids : [])].filter(id => all.includes(id));
      if (!only.length) fail('invalid-argument', 'Choose at least one word to replay.');
      const teams = Object.values(await store.get(`${P(p.roomId)}/seats`) ?? {}).filter(s => s.state === 'taken').length || Object.keys(cfg.teams).length;
      return again(p, ctx, { only, rounds: Math.min(30, cfg.settings.mode === 'different' ? Math.ceil(only.length / teams) : only.length) });
    },
    resetGame: (p, ctx) => again(p, ctx),
    async shuffleWords(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      await store.transaction(`${P(p.roomId)}/meta`, m => (m === null ? null : { ...m, queue: E.shuffle(Object.values(m.queue ?? {})) }));
      if (cfg.settings.mode === 'marathon') await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'shuffle', uid: ctx.uid }, t => (t.queue.length ? (t.queue = E.shuffle(t.queue), { result: 'shuffled' }) : false)));
      return { ok: true };
    },
    async setRoom(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      const up = {}, base = `${R(p.roomId)}/publicState`;
      if (typeof p.locked === 'boolean') { up[`${P(p.roomId)}/meta/locked`] = p.locked; up[`${base}/locked`] = p.locked; }
      if (WORLDS.includes(p.world) || p.world === 'tour') up[`${base}/world`] = p.world;
      if (typeof p.leaderboard === 'boolean') up[`${base}/leaderboard`] = p.leaderboard;
      if (['arena', 'leaderboard', 'spotlight'].includes(p.layout)) up[`${base}/projection/layout`] = p.layout;
      if (cfg.teams[p.spotlight]) up[`${base}/projection/spotlight`] = p.spotlight;
      if (typeof p.hideLetters === 'boolean') {
        await everyTeam(cfg, tid => change(p.roomId, cfg, tid, { action: 'projection', uid: ctx.uid }, t => (t.hideProjection === p.hideLetters ? false : (t.hideProjection = p.hideLetters, { result: 'projection' }))));
        up[`${base}/projection/hideLetters`] = p.hideLetters;
      }
      if (!Object.keys(up).length) fail('invalid-argument', 'Nothing to change.');
      await store.update(up);
      return { ok: true };
    },
    async deleteRoom(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      cache.delete(p.roomId);
      await store.update({ [R(p.roomId)]: null, [P(p.roomId)]: null, [`roomCodes/${cfg.code}`]: null, [`users/${cfg.ownerUid}/rooms/${p.roomId}`]: null });
      return { ok: true };
    },
    async getReport(p, ctx) { const cfg = await owned(p.roomId, ctx); return JSON.parse(JSON.stringify(await report(p.roomId, cfg))); },
    async teacherInfo(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      return { code: cfg.code, projectionKey: cfg.projectionKey, settings: cfg.settings, codes: cfg.codes, bank: Object.entries(cfg.bank).filter(([, e]) => !e.adHoc).map(([id, e]) => ({ id, ...e })) };
    },

    /* teacher: one team */
    pauseTeam: teamOp('pause', t => (E.pause(t, now()) ? { result: 'paused' } : false)),
    resumeTeam: teamOp('resume', t => (E.resume(t, now()) ? { result: 'resumed' } : false)),
    hintTeam: teamOp('teacher-hint', (t, p, cfg) => E.hint(t, { byTeacher: true }, now(), cfg.settings.scoring)),
    timeTeam: teamOp('time', (t, p) => { const s = int(p.seconds, -600, 600, 0); if (!s) fail('invalid-argument', 'Choose how many seconds.'); E.changeTime(t, s * 1000, now()); return { result: 'time' }; }),
    scoreTeam: teamOp('score', (t, p) => { const d = int(p.delta, -1000, 1000, 0); if (!d) fail('invalid-argument', 'Choose how many points.'); E.changeScore(t, d, now()); return { result: 'score' }; }),
    resetTeam: teamOp('reset', (t, p, cfg) => {
      if (cfg.settings.mode === 'marathon') playable(t);
      if (t.phase === 'done') fail('failed-precondition', 'The game is over.');
      E.resetWord(t, now(), { keepClock: cfg.settings.mode === 'marathon' });
      return { result: 'reset' };
    }),
    revealTeam: teamOp('reveal', (t, p, cfg) => {
      playable(t);
      const at = now();
      E.finishWord(t, 'revealed', at, cfg.settings.scoring);
      marathonStep(t, cfg, at);
      return { result: 'revealed' };
    }),
    async skipTeam(p, ctx) {
      const cfg = await owned(p.roomId, ctx);
      let next = null;
      if (['same', 'different'].includes(cfg.settings.mode)) {
        await store.transaction(`${P(p.roomId)}/meta`, m => { if (m === null) return null; [next] = draw(m, cfg, 1); return m; });
      }
      return teamOp('skip', t => {
        playable(t);
        const wasPaused = t.phase === 'paused', at = now(), wager = t.wager;
        E.finishWord(t, 'skipped', at, cfg.settings.scoring);
        if (next) {
          E.startWord(t, entryOf(cfg, next), { now: at, lives: cfg.settings.maxWrong, keepClock: true, wager });
          if (wasPaused) E.pause(t, at);
        } else if (cfg.settings.mode === 'marathon') marathonStep(t, cfg, at);
        else { t.phase = 'waiting'; t.word = null; t.outcome = null; }
        t.last = { type: 'skipped', at: at };
        return { result: 'skipped' };
      })(p, ctx);
    },
    async assignWord(p, ctx) {
      const cfg = await owned(p.roomId, ctx); await live(p.roomId);
      if (cfg.settings.mode !== 'controlled') fail('failed-precondition', 'Assign Word belongs to Teacher-Controlled Challenge.');
      const ids = [...new Set(Array.isArray(p.teamIds) ? p.teamIds : [])].filter(id => cfg.teams[id]);
      if (!ids.length) fail('invalid-argument', 'Choose at least one team.');
      const m = await store.get(`${P(p.roomId)}/meta`);
      if (m?.status !== 'active') fail('failed-precondition', 'Start the game first.');
      let pick;
      if (p.entry) {
        const c = E.checkEntry(cfg.settings.choices === false ? { ...p.entry, choices: null } : p.entry);
        if (!c.ok) fail('invalid-argument', c.errors[0]);
        const { image, audio, ...e } = c.entry;
        const id = E.randomCode(10);
        if (image) e.hasImage = true; if (audio) e.hasAudio = true;
        for (const k of Object.keys(e)) if (e[k] === '') delete e[k];
        await store.update({ [`${P(p.roomId)}/bank/${id}`]: { ...e, adHoc: true }, ...(image || audio ? { [`${P(p.roomId)}/media/${id}`]: { ...(image && { image }), ...(audio && { audio }) } } : {}) });
        pick = () => ({ id, ...e });
      } else if (p.entryId) {
        if (!cfg.bank[p.entryId]) fail('invalid-argument', 'That word is not in this room\u2019s word bank.');
        pick = () => entryOf(cfg, p.entryId);
      } else {
        const words = E.shuffle(pool(cfg, m.only).filter(id => (!E.DIFFICULTIES.includes(p.difficulty) || cfg.bank[id].difficulty === p.difficulty)));
        if (!words.length) fail('invalid-argument', 'The word bank has no words at that difficulty.');
        pick = i => entryOf(cfg, words[(p.sameWord ? 0 : i) % words.length]);
      }
      const seconds = int(p.seconds, 0, 3600, cfg.settings.roundSeconds), lives = int(p.lives, 1, 10, cfg.settings.maxWrong);
      await Promise.all(ids.map((tid, i) => change(p.roomId, cfg, tid, { action: 'assign', uid: ctx.uid, actionId: `${needId(p.actionId, 'action id')}-${tid}` }, t => {
        if (t.phase === 'done') fail('failed-precondition', 'The game is over.');
        if (['playing', 'paused'].includes(t.phase)) { E.finishWord(t, 'timeup', now(), cfg.settings.scoring); t.log.at(-1).outcome = 'unfinished'; }
        E.startWord(t, pick(i), { round: t.round + 1, now: now(), durationMs: seconds * 1000, lives });
        return { result: 'start' };
      })));
      await reopen(p.roomId);
      return { teams: ids.length };
    },
    async disconnectTeam(p, ctx) {
      const cfg = await owned(p.roomId, ctx), tid = needId(p.teamId, 'team');
      if (!cfg.teams[tid]) fail('invalid-argument', 'Unknown team.');
      let was = null;
      await store.transaction(`${P(p.roomId)}/seats/${tid}`, s => { if (s === null) return null; was = s.uid ?? null; return { state: 'blocked' }; });
      await dismiss(p.roomId, tid, was, 'disconnected');
      await change(p.roomId, cfg, tid, { action: 'disconnect', uid: ctx.uid }, t => (E.pause(t, now()) ? { result: 'paused' } : false));
      await store.update({ [`${R(p.roomId)}/publicState/teams/${tid}/seat`]: 'blocked', [`${R(p.roomId)}/publicState/teams/${tid}/nickname`]: null });
      return { ok: true };
    },
    /** Opens the seat for one device, even in a locked room: the same tablet coming back, or a replacement. */
    async allowTeam(p, ctx) {
      const cfg = await owned(p.roomId, ctx), tid = needId(p.teamId, 'team');
      if (!cfg.teams[tid]) fail('invalid-argument', 'Unknown team.');
      let was = null;
      await store.transaction(`${P(p.roomId)}/seats/${tid}`, s => { if (s === null) return null; was = s.uid ?? null; return { state: 'open', invited: true }; });
      await dismiss(p.roomId, tid, was, 'replaced');
      await store.update({ [`${R(p.roomId)}/publicState/teams/${tid}/seat`]: 'open', [`${R(p.roomId)}/publicState/teams/${tid}/nickname`]: null });
      return { ok: true };
    }
  };

  return {
    actions: Object.keys(actions),
    async handle(action, payload, ctx) {
      if (!Object.hasOwn(actions, action)) fail('invalid-argument', 'Unknown action.');
      if (!ctx?.uid) fail('unauthenticated', 'Please sign in again.');
      const p = payload && typeof payload === 'object' ? payload : {};
      if (p.actionId !== undefined) needId(p.actionId, 'action id');
      return actions[action](p, ctx);
    },
    /** Daily: expired rooms, results past their retention date, old rate-limit counters. */
    async cleanup() {
      const t = now(), up = { limits: null };
      for (const [id, c] of Object.entries(await store.expired('privateRooms', 'config/expiresAt', t))) {
        Object.assign(up, { [P(id)]: null, [R(id)]: null, [`roomCodes/${c.config?.code}`]: null, [`users/${c.config?.ownerUid}/rooms/${id}`]: null });
      }
      for (const [uid, list] of Object.entries(await store.get('results') ?? {})) for (const [id, r] of Object.entries(list)) if (r.expiresAt <= t) up[`results/${uid}/${id}`] = null;
      await store.update(up);
      return Object.keys(up).length - 1;
    }
  };
}
