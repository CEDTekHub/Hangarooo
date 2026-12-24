/**
 * CLASSROOM MODE: real multiplayer with no Firebase project.
 * The teacher's page runs the game service and holds every answer and score. Students and the projection connect straight
 * to that page (WebRTC, through PeerJS) and are held to the same permissions as the database rules: what a device may not
 * read is never sent to it. The PeerJS server only introduces the devices to each other.
 * The teacher's page must stay open during the game. Rooms, word banks and results are saved in that browser.
 */
import { createMemoryStore } from './memory-store.js';
import { createService } from './shared/service.js';
import { GameError } from './shared/engine.js';
import { BackendError } from './backend.js';
import { prefs, toast } from './core.js';
import { peerServer } from './config-extra.js';

const NAME = 'hangaroo-arena-', idOf = code => NAME + code, clean = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''), wait = ms => new Promise(r => setTimeout(r, ms));
const rnd = (n = 28) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('');
const library = () => import('./vendor/peer.js').then(m => m.Peer), options = () => ({ debug: 0, ...peerServer });
const LINK = { reliable: true, serialization: 'binary' }, send = (c, m) => { try { if (c.open) c.send(JSON.stringify(m)); } catch { /* it closed meanwhile */ } }, open = m => { try { return typeof m === 'string' ? JSON.parse(m) : null; } catch { return null; } };
export const connectClassroom = async role => (role === 'status' ? { local: true, online: true, onOnline: f => (f(true), () => {}) } : role === 'teacher' ? host() : guest(role));

/* ---------- saved in this browser ---------- */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('hangaroo-classroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function saved() { try { const d = await db(); return await new Promise((ok, no) => { const r = d.transaction('s').objectStore('s').get('root'); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => no(r.error); }); } catch { return null; } }
function saver(store) {
  let d = null, t = 0, dirty = false; db().then(x => { d = x; }).catch(() => toast('This browser will not keep the game if the page closes. Private windows do this.', 'bad'));
  const now = () => { clearTimeout(t); t = 0; if (!d || !dirty) return; dirty = false; try { d.transaction('s', 'readwrite').objectStore('s').put(store.root(), 'root'); } catch { /* full or closing */ } };
  store.onChange(() => { dirty = true; t ||= setTimeout(now, 700); }); addEventListener('pagehide', now); document.addEventListener('visibilitychange', () => document.hidden && now());
}

/* ---------- who may read what: the same as database.rules.json ---------- */
export async function mayRead(store, uid, path) {
  const [top, room, kind, id, part, ...rest] = path.split('/'); if (top !== 'rooms' || !room || !kind || !/^[\w/-]+$/.test(path)) return false;
  const m = await store.get(`rooms/${room}/members/${uid}`), plays = ['player', 'spectator'].includes(m?.role);
  if (kind === 'members') return id === uid && !part;
  if (!m?.role) return false;
  if (kind === 'publicState') return true;
  if (kind === 'presence') return m.role === 'projection';
  if (kind === 'media') return plays && !!id && m.teamId === id;
  if (kind !== 'teams' || rest.length) return false;
  if (part === 'student') return plays && m.teamId === id;
  if (part === 'projection') return m.role === 'projection';
  if (part === 'score') return (plays || m.role === 'projection') && await store.get(`rooms/${room}/publicState/leaderboard`) === true;
  return false;
}

/* ---------- the teacher's page ---------- */
async function onlyOne() {   // two pages would each keep their own copy of the game
  if (!navigator.locks) return true;
  for (let i = 0; i < 8; i++) { const got = await new Promise(ok => { navigator.locks.request('hangaroo-classroom-host', { ifAvailable: true }, l => { ok(!!l); return l && new Promise(() => {}); }); }); if (got) return true; await wait(400); }
  return false;
}
async function host() {
  if (!await onlyOne()) throw new BackendError('busy', 'The Teacher Control Center is already open in another tab or window. Use that one, or close it and refresh this page.');
  const Peer = await library(), store = createMemoryStore(await saved()), service = createService(store), uid = 'teacher', peers = new Map(), watchers = new Set(); let online = true;
  await service.cleanup().catch(() => {});
  for (const [r, x] of Object.entries(await store.get('rooms') ?? {})) for (const [t, who] of Object.entries(x.presence ?? {})) for (const u of Object.keys(who)) await store.update({ [`rooms/${r}/presence/${t}/${u}/on`]: null });
  saver(store); navigator.storage?.persist?.().catch(() => {});   // ask the browser not to tidy the word banks away
  const tell = () => { const on = [...peers.values()].every(p => p.up); if (on !== online) { online = on; watchers.forEach(f => f(on)); } };

  /** Keep the room's address reachable for as long as this page is open. */
  function announce(code) {
    if (!code || peers.has(code)) return; const me = { up: false, stop: false, peer: null, warned: false }; peers.set(code, me);
    const start = () => {
      if (me.stop) return; const p = me.peer = new Peer(idOf(code), options()); let over = false;
      const again = ms => { if (over || me.stop) return; over = true; me.up = false; tell(); p.destroy(); setTimeout(start, ms); };
      p.on('open', () => { me.up = true; tell(); }); p.on('connection', serve);
      p.on('disconnected', () => { if (over || me.stop) return; me.up = false; tell(); setTimeout(() => { if (!over && !me.stop && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { again(1500); } }, 1500); });   // devices already connected keep playing
      p.on('error', e => { if (e.type === 'unavailable-id' || !p.open && !p.disconnected) again(2000); });
    };
    start(); setTimeout(() => { if (!me.up && !me.stop) toast('Students may not be able to join yet. This network may be blocking the connection service.', 'bad'); }, 12000);
  }
  function retire(code) { const me = peers.get(code); if (!me) return; me.stop = true; peers.delete(code); me.peer?.destroy(); tell(); }

  /** One connected device. */
  function serve(c) {
    let who = null, heard = Date.now(), here = null; const subs = new Map(), cid = rnd(12);
    const absent = () => { if (here) { store.update({ [`${here}/on/${cid}`]: null, [`${here}/seen`]: Date.now() }); here = null; } };
    const gone = () => { clearInterval(watch); absent(); subs.forEach(f => f()); subs.clear(); }, watch = setInterval(() => { if (Date.now() - heard > 16000) { gone(); c.close(); } }, 4000);
    c.on('close', gone); c.on('error', gone);
    c.on('data', async raw => {
      const m = open(raw); if (!m) return; heard = Date.now();
      if (m.t === 'hi') { if (!who && /^[a-z0-9]{20,40}$/.test(m.token)) { who = `d${m.token}`; send(c, { t: 'hi', now: Date.now() }); } return; }
      if (!who) return;
      if (m.t === 'ping') { send(c, { t: 'pong', now: Date.now(), at: m.at }); if (here && m.beat) store.update({ [`${here}/seen`]: Date.now() }); }
      if (m.t === 'bye') { gone(); c.close(); }
      if (m.t === 'call') { try { send(c, { t: 'ok', id: m.id, v: await service.handle(m.action, m.payload, { uid: who, teacher: false }) ?? null }); } catch (e) { if (!(e instanceof GameError)) console.error(e); send(c, { t: 'no', id: m.id, code: e instanceof GameError ? e.code : 'internal', message: e instanceof GameError ? e.message : 'Something went wrong. Please try again.' }); } }
      if (m.t === 'on' && typeof m.path === 'string' && !subs.has(m.id) && subs.size < 60) {
        const id = m.id, end = () => { subs.get(id)?.(); subs.delete(id); }; let queue = Promise.resolve();
        const off = store.listen(m.path, () => { queue = queue.then(async () => { if (!subs.has(id)) return; if (!await mayRead(store, who, m.path)) { end(); return send(c, { t: 'val', id, denied: true }); } send(c, { t: 'val', id, v: await store.get(m.path) }); }); }); subs.set(id, off);
      }
      if (m.t === 'off') { subs.get(m.id)?.(); subs.delete(m.id); }
      if (m.t === 'here' && [m.roomId, m.teamId].every(x => /^[\w-]{1,60}$/.test(x))) { const x = await store.get(`rooms/${m.roomId}/members/${who}`); if (['player', 'spectator'].includes(x?.role) && x.teamId === m.teamId) { absent(); here = `rooms/${m.roomId}/presence/${m.teamId}/${who}`; await store.update({ [`${here}/role`]: x.role, [`${here}/seen`]: Date.now(), [`${here}/on/${cid}`]: true }); } }
      if (m.t === 'away') absent();
    });
  }
  for (const r of Object.values(await store.get(`users/${uid}/rooms`) ?? {}).filter(r => r.expiresAt > Date.now()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 4)) announce(r.code);
  /* a sleeping computer would stop the game */
  const awake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); }; awake(); document.addEventListener('visibilitychange', awake); addEventListener('pointerdown', awake, { once: true });
  addEventListener('beforeunload', e => { if (Object.values(store.root().rooms ?? {}).some(r => r.publicState?.status === 'active')) e.preventDefault(); });   // leaving mid-game would interrupt every team

  return {
    demo: false, local: true, uid, user: { email: 'Saved on this computer' }, get online() { return online; }, now: () => Date.now(),
    onOnline(f) { watchers.add(f); f(online); return () => watchers.delete(f); }, onUser: f => { queueMicrotask(() => f({})); return () => {}; }, guest: async () => {}, signOut: async () => { location.href = 'index.html'; },
    async call(action, payload = {}) {
      const code = action === 'deleteRoom' ? (await store.get(`rooms/${payload.roomId}/publicState/code`)) : null, r = await service.handle(action, payload, { uid, teacher: true });
      if (r?.code) announce(r.code); if (code) setTimeout(() => retire(code), 3000); return r;
    },
    listen: (path, cb, { last } = {}) => store.listen(path, v => cb(v && last ? Object.fromEntries(Object.entries(v).slice(-last)) : v)),
    presence: () => () => {}, read: p => store.get(p), write: (p, v) => store.update({ [p]: v }), erase: p => store.update({ [p]: null })
  };
}

/* ---------- a student's device, or the projection ---------- */
async function guest(role) {
  const key = `class.${role}`, fresh = new URLSearchParams(location.search).has('newdevice'), token = (fresh ? null : prefs.get(key, null)) ?? rnd(); if (!fresh) prefs.set(key, token);
  const Peer = await library(), watchers = new Set(), subs = new Map(), waiting = new Map(), uid = `d${token}`;
  let code = '', peer = null, conn = null, online = false, offset = 0, heard = 0, best = Infinity, here = null, n = 0, trying = null, ever = false;
  const NOT_THERE = 'No open room has that code. Check it, and ask your teacher to keep the Hangaroo page open.', NO_WAY = 'This device could not reach the teacher\u2019s computer. Check the Wi-Fi, or ask your teacher for help.';
  const state = on => { if (on !== online) { online = on; watchers.forEach(f => f(on)); } }, sync = (now, at) => { const trip = Date.now() - at; if (trip <= best + 30) { best = Math.min(best, trip); offset = now + trip / 2 - Date.now(); } };

  const getPeer = () => new Promise((ok, no) => {
    if (peer && !peer.destroyed && !peer.disconnected && peer.open) return ok(peer); peer?.destroy(); const p = peer = new Peer(options()), t = setTimeout(() => no(new BackendError('unavailable', NO_WAY)), 12000);
    p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { p.emit('hangaroo', e); if (!p.open) { clearTimeout(t); no(new BackendError('unavailable', NO_WAY)); } });
  });
  async function dial(to) {
    const p = await getPeer();
    return new Promise((ok, no) => {
      const c = p.connect(idOf(to), LINK), began = Date.now(), over = e => { clearTimeout(t); p.off('hangaroo', bad); e ? (c.close(), no(e)) : ok(c); }, bad = e => { if (e.type === 'peer-unavailable') over(new BackendError('invalid-code', NOT_THERE)); }, t = setTimeout(() => over(new BackendError('unavailable', NO_WAY)), 14000);
      p.on('hangaroo', bad); c.on('open', () => c.send(JSON.stringify({ t: 'hi', token })));
      c.on('data', raw => { const m = open(raw); if (!m) return; heard = Date.now(); if (m.t === 'hi') { sync(m.now, began > Date.now() - 300 ? began : Date.now()); return over(); } take(m); }); c.on('close', () => { over(new BackendError('unavailable', NO_WAY)); drop(c); }); c.on('error', () => drop(c));
    });
  }
  function take(m) {
    if (m.t === 'pong') return sync(m.now, m.at);
    if (m.t === 'val') { const s = subs.get(m.id); if (!s) return; if (m.denied) { subs.delete(m.id); return s.cb(null, new BackendError('permission-denied', 'Not allowed.')); } return s.cb(s.last && m.v ? Object.fromEntries(Object.entries(m.v).slice(-s.last)) : m.v ?? null); }
    const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.t === 'ok' ? w.ok(m.v) : w.no(new BackendError(m.code, m.message));
  }
  function ready(c) { conn = c; heard = Date.now(); ever = true; send(c, { t: 'ping', at: Date.now() }); for (const [id, s] of subs) send(c, { t: 'on', id, path: s.path }); if (here) send(c, { t: 'here', ...here }); state(true); }
  function drop(c) { if (!conn || conn !== c) return; conn = null; state(false); for (const w of waiting.values()) w.no(new BackendError('lost', NO_WAY)); waiting.clear(); try { c.close(); } catch { /* already closed */ } back(); }
  /** Keep trying until the teacher's page answers again. */
  function back() { trying ??= (async () => { const to = code; for (let i = 0; !conn && code === to; i++) { try { const c = await dial(to); if (code !== to) return c.close(); ready(c); } catch { await wait(Math.min(5000, 700 + i * 700)); } } })().finally(() => { trying = null; }); return trying; }
  async function reach(to) {
    if (to.length !== 6) throw new BackendError('invalid-code', 'Room codes have 6 letters and numbers.'); if (conn && code === to) return;
    if (conn) { const c = conn; conn = null; send(c, { t: 'bye' }); setTimeout(() => c.close(), 200); subs.clear(); here = null; } code = to; await (trying ?? null);
    for (let i = 0; ; i++) { try { return ready(await dial(to)); } catch (e) { if (i >= 1) { code = ''; throw e; } await wait(1500); } }   // the teacher may just be refreshing
  }
  setInterval(() => { if (!conn) return; if (Date.now() - heard > 13000) return drop(conn); send(conn, { t: 'ping', at: Date.now(), beat: ++n % 5 === 0 }); }, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && conn) { const c = conn; send(c, { t: 'ping', at: Date.now() }); const was = heard; setTimeout(() => { if (conn === c && heard === was) drop(c); }, 3000); } });
  addEventListener('pagehide', () => conn && send(conn, { t: 'bye' })); addEventListener('pageshow', e => { if (e.persisted && conn) drop(conn); });

  return {
    demo: false, local: true, uid, user: null, get online() { return online; }, now: () => Date.now() + offset, onUser: () => () => {}, guest: async () => {}, signOut: async () => {},
    onOnline(f) { watchers.add(f); f(online || !ever); return () => watchers.delete(f); },
    async call(action, payload = {}) {
      if (payload.code) await reach(clean(payload.code));
      for (let i = 0; ; i++) {
        try {
          if (!conn) await Promise.race([back(), wait(9000)]); if (!conn) throw new BackendError('lost', NO_WAY);
          return await new Promise((ok, no) => { const id = rnd(10), t = setTimeout(() => { waiting.delete(id); no(new BackendError('lost', NO_WAY)); }, 12000), fin = f => x => { clearTimeout(t); f(x); }; waiting.set(id, { ok: fin(ok), no: fin(no) }); send(conn, { t: 'call', id, action, payload }); });
        } catch (e) { if (e.code !== 'lost' || i >= 2 || !payload.actionId && !payload.code) throw e; }   // the action id keeps a repeat from counting twice
      }
    },
    listen(path, cb, { last } = {}) { const id = rnd(8); subs.set(id, { path, cb, last }); if (conn) send(conn, { t: 'on', id, path }); return () => { subs.delete(id); if (conn) send(conn, { t: 'off', id }); }; },
    presence(roomId, teamId) { here = { roomId, teamId }; if (conn) send(conn, { t: 'here', ...here }); return () => { here = null; if (conn) send(conn, { t: 'away' }); }; },
    /** For tests: cut the connection the way a lost network does. */
    cut() { if (conn) { conn.peerConnection.close(); drop(conn); } }
  };
}
