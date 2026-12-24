/** In-memory stand-in for the Realtime Database. Used by the demonstration mode and by unit tests. */
const split = p => p.split('/').filter(Boolean);
const copy = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
function prune(v) {
  if (v === null || typeof v !== 'object') return v;
  for (const k of Object.keys(v)) { v[k] = prune(v[k]); if (v[k] === null || v[k] === undefined) delete v[k]; }
  return Object.keys(v).length ? v : null;
}
export function createMemoryStore(seed = null) {
  let root = seed ?? {}; let n = seed ? Date.now() : 0; const changed = new Set();
  const listeners = new Set();
  const at = path => split(path).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), root);
  function put(path, value) {
    const keys = split(path), last = keys.pop();
    let o = root;
    for (const k of keys) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
    o[last] = copy(value);
    root = prune(root) ?? {};
  }
  const touches = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
  function notify(paths) {
    changed.forEach(f => f());
    for (const l of [...listeners]) if (paths.some(p => touches(p, l.path))) queueMicrotask(() => listeners.has(l) && l.cb(copy(at(l.path) ?? null)));
  }
  const norm = p => split(p).join('/');
  return {
    root: () => root, onChange: f => changed.add(f),
    get: async p => copy(at(p) ?? null),
    async update(values) { const ps = Object.keys(values).map(norm); for (const p of ps) put(p, Object.entries(values).find(([k]) => norm(k) === p)[1]); notify(ps); },
    async push(p, v) { const path = norm(`${p}/-${String(++n).padStart(9, '0')}`); put(path, v); notify([path]); },
    async transaction(p, fn) {
      const cur = copy(at(p) ?? null), next = fn(cur);
      if (next === undefined) return { committed: false, value: copy(at(p) ?? null) };
      put(p, next); notify([norm(p)]);
      return { committed: true, value: copy(at(p) ?? null) };
    },
    expired: async (p, child, t) => Object.fromEntries(Object.entries(copy(at(p) ?? {}) ?? {}).filter(([, v]) => split(child).reduce((o, k) => o?.[k], v) <= t)),
    listen(path, cb) { const l = { path: norm(path), cb }; listeners.add(l); queueMicrotask(() => listeners.has(l) && cb(copy(at(l.path) ?? null))); return () => listeners.delete(l); }
  };
}
