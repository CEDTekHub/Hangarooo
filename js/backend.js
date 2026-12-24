/**
 * The one door between the interface and the shared backend.
 * connect(role) returns the same small API for Firebase, for classroom mode (no Firebase settings) and for the labelled demonstration.
 */
import { prefs } from './core.js';

export const isDemo = new URLSearchParams(location.search).has('demo');
export class BackendError extends Error { constructor(code, message) { super(message); this.code = code; } }

async function readConfig() {
  const cfg = await import('../firebase-config.js').then(m => m, () => ({}));
  const ready = cfg.firebaseConfig?.apiKey && !/YOUR_|PASTE/i.test(JSON.stringify(cfg.firebaseConfig));
  const emulate = cfg.useEmulators === true || (cfg.useEmulators !== false && !ready && location.port === '5050');
  if (emulate) return { emulate, firebase: { apiKey: 'demo-key', projectId: 'demo-hangaroo', authDomain: 'demo-hangaroo.firebaseapp.com', databaseURL: `http://${location.hostname}:9000/?ns=demo-hangaroo-default-rtdb` }, region: 'us-central1' };
  if (!ready) return null;   // no Firebase project: the teacher's page hosts the room
  return { firebase: cfg.firebaseConfig, region: cfg.functionsRegion ?? 'us-central1' };
}

let pending = {};
export const connect = role => pending[role] ??= (isDemo ? import('./demo.js').then(m => m.connectDemo(role)) : connectFirebase(role)).catch(e => { pending[role] = null; throw e; });

async function connectFirebase(role) {
  const cfg = await readConfig(); if (!cfg) return (await import('./classroom.js')).connectClassroom(role);
  const F = await import('./vendor/firebase.js');
  // A named app per role: a teacher and a student tab in one browser keep separate sign-ins.
  const app = F.initializeApp(cfg.firebase, role);
  const single = new URLSearchParams(location.search).has('newdevice');   // testing: this tab counts as its own device
  const auth = F.initializeAuth(app, { persistence: single ? [F.browserSessionPersistence, F.inMemoryPersistence] : [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence], popupRedirectResolver: F.browserPopupRedirectResolver });
  const db = F.getDatabase(app), fns = F.getFunctions(app, cfg.region);
  if (cfg.emulate) {
    F.connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    F.connectDatabaseEmulator(db, location.hostname, 9000);
    F.connectFunctionsEmulator(fns, location.hostname, 5001);
  }
  await auth.authStateReady();
  const game = F.httpsCallable(fns, 'game', { timeout: 20000 });
  let offset = 0, online = false; const watchers = new Set();
  F.onValue(F.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() ?? 0; });
  F.onValue(F.ref(db, '.info/connected'), s => { online = s.val() === true; watchers.forEach(f => f(online)); });
  const say = e => new BackendError(e.code, ({ 'auth/invalid-credential': 'That email and password do not match an account.', 'auth/email-already-in-use': 'An account with that email already exists. Sign in instead.', 'auth/weak-password': 'Choose a password with at least 6 characters.', 'auth/invalid-email': 'Enter a valid email address.', 'auth/popup-closed-by-user': 'The Google window was closed before signing in.', 'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups and try again.', 'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase console.', 'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.', 'auth/network-request-failed': 'No internet connection.' })[e.code] ?? 'Could not sign in. Please try again.');
  const wrap = p => p.then(r => r, e => { throw say(e); });

  return {
    demo: false, emulated: !!cfg.emulate,
    get uid() { return auth.currentUser?.uid; }, get user() { const u = auth.currentUser; return u && !u.isAnonymous ? { email: u.email, name: u.displayName } : null; },
    get online() { return online; },
    now: () => Date.now() + offset,
    onOnline(f) { watchers.add(f); f(online); return () => watchers.delete(f); },
    onUser: f => F.onAuthStateChanged(auth, f),
    guest: () => (auth.currentUser ? null : wrap(F.signInAnonymously(auth))),
    signIn: (email, pw) => wrap(F.signInWithEmailAndPassword(auth, email, pw)),
    signUp: (email, pw) => wrap(F.createUserWithEmailAndPassword(auth, email, pw)).then(c => { F.sendEmailVerification(c.user).catch(() => {}); }),
    google: () => wrap(F.signInWithPopup(auth, new F.GoogleAuthProvider())),
    resetPassword: email => wrap(F.sendPasswordResetEmail(auth, email)),
    signOut: () => F.signOut(auth),
    /** Retries keep the same payload, so an action that did arrive is recognised by its id and not applied twice. */
    async call(action, payload = {}) {
      for (let i = 0; ; i++) {
        try { return (await game({ action, payload })).data; } catch (e) {
          if (e.details?.code) throw new BackendError(e.details.code, e.message);
          const lost = ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal'].includes(e.code);
          if (!lost || i >= 2 || !payload.actionId) throw new BackendError(e.code, lost ? 'The game server cannot be reached. Check the internet connection.' : e.message);
          await new Promise(r => setTimeout(r, 500 * 2 ** i));
        }
      }
    },
    listen(path, cb, { last } = {}) {
      const r = F.ref(db, path);
      return F.onValue(last ? F.query(r, F.limitToLast(last)) : r, s => cb(s.val()), e => cb(null, e));
    },
    presence(roomId, teamId, memberRole) {
      const base = `rooms/${roomId}/presence/${teamId}/${auth.currentUser.uid}`, conn = F.ref(db, `${base}/on/${actionId36()}`), seen = F.ref(db, `${base}/seen`);
      let stopped = false; const beat = () => online && F.set(seen, F.serverTimestamp()).catch(() => {});
      const off = F.onValue(F.ref(db, '.info/connected'), async s => {
        if (!s.val()) return;
        try {   // the rules want a role first; the goodbye is registered before this device counts as online
          await F.update(F.ref(db, base), { role: memberRole, seen: F.serverTimestamp() });
          await F.onDisconnect(conn).remove(); await F.onDisconnect(seen).set(F.serverTimestamp());
          if (!stopped) await F.set(conn, true);
        } catch { /* removed from the team meanwhile */ }
      });
      const timer = setInterval(beat, 20000);
      return () => { stopped = true; off(); clearInterval(timer); F.onDisconnect(conn).cancel().catch(() => {}); F.onDisconnect(seen).cancel().catch(() => {}); F.remove(conn).catch(() => {}); };
    },
    read: async path => (await F.get(F.ref(db, path))).val(),
    write: (path, value) => F.set(F.ref(db, path), value),
    erase: path => F.remove(F.ref(db, path)),
    /** For tests: drop and restore the realtime socket. */
    setSocket: on => (on ? F.goOnline(db) : F.goOffline(db))
  };
}
const actionId36 = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join('');
export const remembered = { get: () => prefs.get('seat', null), set: v => prefs.set('seat', v), clear: () => prefs.drop('seat') };
