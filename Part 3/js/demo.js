/**
 * DEMONSTRATION MODE. One browser, no network, computer-played teams.
 * It runs the same rules as the server on an in-memory store, and is always labelled as a demonstration.
 * A student or projection window opened from a demonstration teacher window shares that window's memory.
 */
import { createMemoryStore } from './memory-store.js';
import { createService } from './shared/service.js';
import { LETTERS, letterOf } from './shared/engine.js';
import { prefs, actionId } from './core.js';

const WORDS = [['Kangaroo', 'Animals', 'A hopping animal that carries its baby in a pouch', 'medium', '會跳躍、把寶寶放在育兒袋裡的動物'], ['Rainforest', 'Nature', 'A warm, wet place full of tall trees', 'medium', '溫暖潮溼、長滿高大樹木的地方'], ['Compass', 'Adventure', 'It always points north', 'easy', '它永遠指向北方'], ['Volcano', 'Geography', 'A mountain that can erupt', 'medium', '會噴發的山'], ['Butterfly', 'Animals', 'It was once a caterpillar', 'medium', '牠以前是一隻毛毛蟲'], ['Treasure map', 'Adventure', 'X marks the spot', 'medium', 'X 就是標記的地方'], ['Waterfall', 'Nature', 'A river that drops over a cliff', 'easy', '從懸崖上落下的河水'], ['Telescope', 'Science', 'It makes faraway stars look close', 'hard', '它讓遙遠的星星看起來很近'], ['Honeybee', 'Animals', 'A small insect that makes something sweet', 'easy', '會製造甜甜東西的小昆蟲'], ['Good morning', 'Phrases', 'A greeting before noon', 'easy', '中午以前的問候'], ['Octopus', 'Animals', 'It has eight arms', 'easy', '牠有八隻腕足'], ['Campfire', 'Adventure', 'You tell stories around it', 'easy', '大家圍著它講故事'], ['Crocodile', 'Animals', 'A long reptile with many teeth', 'medium', '牙齒很多、身體很長的爬蟲類'], ['Hide-and-seek', 'Games', 'One person counts while the others vanish', 'hard', '一個人數數，其他人躲起來']]
  .map(([answer, category, clue, difficulty, clueZh]) => ({ answer, category, clue, difficulty, clueZh }));

function createWorld() {
  const store = createMemoryStore(), service = createService(store), bots = new Map(), worn = {}; let guests = 0;
  const handle = (a, p, uid) => service.handle(a, p, { uid, teacher: uid === 'demo-teacher' });
  async function botTurn(roomId, tid) {
    const uid = bots.get(tid), t = await store.get(`privateRooms/${roomId}/teams/${tid}`);
    if (!uid || !t) return;
    if (t.phase === 'wager' && t.bet == null) await handle('placeWager', { roomId, amount: Math.round(t.betMax * [.25, .5, .5, 1][Math.floor(Math.random() * 4)]), actionId: actionId() }, uid).catch(() => {});
    const held = Object.keys(t.bag ?? {}).filter(p => t.bag[p] > 0); if (t.phase === 'playing' && held.length && Math.random() < .3) await handle('usePower', { roomId, power: held[0], actionId: actionId(), roundId: `${t.round}-${t.seq}-${t.attempt}` }, uid).catch(() => {});
    else if (t.phase === 'playing') {
      if (t.word.choices) { const all = Object.values(t.word.choices), gone = Object.values(t.tried ?? {}), left = all.map((_, i) => i).filter(i => !gone.includes(i)), choice = Math.random() < .6 ? all.indexOf(t.word.answer) : left[Math.floor(Math.random() * left.length)]; await handle('guess', { roomId, choice, actionId: actionId(), rev: t.rev, roundId: `${t.round}-${t.seq}-${t.attempt}` }, uid).catch(() => {}); return void setTimeout(() => botTurn(roomId, tid), 2600 + Math.random() * 3200); }
      const need = [...new Set([...t.word.answer].map(letterOf).filter(Boolean))].filter(l => !(t.guessed ?? '').includes(l));
      const no = [...LETTERS].filter(l => !need.includes(l) && !(t.guessed ?? '').includes(l) && !(t.wrong ?? '').includes(l));
      const from = Math.random() < 0.74 || !no.length ? need : no, letter = from[Math.floor(Math.random() * from.length)];
      if (letter) await handle('guess', { roomId, letter, actionId: actionId(), rev: t.rev, roundId: `${t.round}-${t.seq}-${t.attempt}` }, uid).catch(() => {});
    }
    const owned = Object.values(t.outfits ?? {}), newest = owned.at(-1); if (owned.length > (worn[tid] ?? 0)) { worn[tid] = owned.length; await handle('styleTeam', { roomId, outfit: newest }, uid).catch(() => {}); }
    setTimeout(() => botTurn(roomId, tid), 1400 + Math.random() * 3200);
  }
  return {
    store, handle, guest: () => `demo-player${++guests}`,
    async fill(roomId, code) {
      const cfg = await store.get(`privateRooms/${roomId}/config`), seats = await store.get(`privateRooms/${roomId}/seats`);
      for (const tid of Object.keys(cfg.teams)) if (seats[tid].state === 'open') {
        const uid = `demo-bot-${tid}`; bots.set(tid, uid);
        await handle('joinTeam', { code, teamId: tid, accessCode: cfg.codes[tid], nickname: 'Computer' }, uid);
        await store.update({ [`rooms/${roomId}/presence/${tid}/${uid}`]: { role: 'player', seen: Date.now() + 864e5, on: { bot: true } } });
        setTimeout(() => botTurn(roomId, tid), 1500 + Math.random() * 2000);
      }
    },
    async quickRoom() {
      const set = await fetch('data/sample-word-banks/grade-2.json').then(x => x.json()).then(b => b.entries).catch(() => WORDS);   // spelling and choices, with pictures
      const r = await handle('createRoom', { settings: { name: 'Demonstration', rounds: 4, roundSeconds: 90, autoAdvance: true, revealOnFail: true, hideLetters: true, world: 'tour', powerUps: true, finalWager: true }, teams: DEMO_TEAMS, entries: set }, 'demo-teacher');
      return { ...r, start: () => handle('startGame', { roomId: r.roomId, actionId: actionId() }, 'demo-teacher') };
    }
  };
}
export const DEMO_TEAMS = [{ name: 'Emerald Explorers', color: '#1f9d63', emblem: 'leaf', avatar: 'roo', hat: 'explorer' }, { name: 'Sapphire Rangers', color: '#2d7de0', emblem: 'compass', avatar: 'koala', hat: 'cap' }, { name: 'Golden Adventurers', color: '#dc9a06', emblem: 'sun', avatar: 'cockatoo', hat: 'none' }, { name: 'Violet Voyagers', color: '#8557d6', emblem: 'mountain', avatar: 'platypus', hat: 'wizard' }, { name: 'Crimson Champions', color: '#d63a56', emblem: 'star', avatar: 'wombat', hat: 'goggles' }];

export async function connectDemo(role) {
  let shared = null;
  try { shared = window.opener?.hangarooDemo ?? null; } catch { /* another site opened us */ }
  const world = window.hangarooDemo = shared ?? createWorld();
  const uid = role === 'teacher' ? 'demo-teacher' : world.guest(), { store } = world;
  let quick = null;
  if (role !== 'teacher' && !shared) quick = await world.quickRoom();
  const api = {
    demo: true, uid, user: { email: 'Demonstration' }, online: true, quick, world,
    now: () => Date.now(), onOnline(f) { f(true); return () => {}; }, onUser: f => { queueMicrotask(() => f({})); return () => {}; },
    guest: async () => {}, signOut: async () => { location.href = 'index.html'; },
    call: (a, p = {}) => world.handle(a, p, uid),
    listen: (path, cb, { last } = {}) => store.listen(path, v => cb(v && last ? Object.fromEntries(Object.entries(v).slice(-last)) : v)),
    presence(roomId, teamId, memberRole) {
      const base = `rooms/${roomId}/presence/${teamId}/${uid}`, bye = () => store.update({ [`${base}/on`]: null, [`${base}/seen`]: Date.now() });
      const beat = () => store.update({ [base]: { role: memberRole, seen: Date.now(), on: { window: true } } });
      beat(); const t = setInterval(beat, 20000); addEventListener('pagehide', bye);
      return () => { clearInterval(t); bye(); removeEventListener('pagehide', bye); };
    },
    read: p => store.get(p),
    async write(p, v) { await store.update({ [p]: v }); if (p.includes('/wordBanks/')) prefs.set('demo.banks', await store.get(`users/${uid}/wordBanks`)); },
    async erase(p) { await store.update({ [p]: null }); if (p.includes('/wordBanks/')) prefs.set('demo.banks', await store.get(`users/${uid}/wordBanks`)); }
  };
  if (role === 'teacher') await store.update({ [`users/${uid}/wordBanks`]: prefs.get('demo.banks', null) });
  return api;
}
