/** One file with every word bank and saved result, to keep safe or open on another computer. Nothing in a file that comes back is trusted. */
import { $, node, esc, button, toast, prefs, busy, attempt, plural } from '../core.js';
import * as B from './banks.js';
import { importJson, download } from './csv.js';
import { MODES, randomCode } from '../shared/engine.js';

const DAY = 864e5, KIND = 'hangaroo-backup', MAX = 150e6, results = async api => await api.read(`results/${api.uid}`) ?? {};
/** Reports are shown as page text, so markup characters are swapped for lookalikes and odd shapes are dropped. */
export function harmless(v, depth = 0) {
  if (typeof v === 'string') return v.slice(0, 2000).replace(/[<>"`]/g, c => ({ '<': '\u2039', '>': '\u203a', '"': '\u201d', '`': '\u2019' })[c]);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null; if (typeof v === 'boolean') return v; if (!v || typeof v !== 'object' || depth > 8) return null;
  if (Array.isArray(v)) return v.slice(0, 3000).map(x => harmless(x, depth + 1));
  return Object.fromEntries(Object.entries(v).filter(([k]) => /^[^<>"'`./#$[\]]{1,80}$/.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k)).slice(0, 3000).map(([k, x]) => [k, harmless(x, depth + 1)]));
}
const goodId = s => /^[\w-]{1,60}$/.test(s) && !['__proto__', 'constructor', 'prototype'].includes(s);
export function readBackup(text, now = Date.now()) {
  let d; try { d = JSON.parse(text); } catch { throw Object.assign(new Error('This file could not be read. Choose the file that Hangaroo saved.'), { code: 'file' }); }
  if (d?.kind !== KIND || d.version !== 1) throw Object.assign(new Error('This is not a Hangaroo backup. To add one word list, use Word banks instead.'), { code: 'file' });
  const banks = []; let skipped = 0;
  for (const b of Array.isArray(d.banks) ? d.banks.slice(0, 500) : []) {
    let r = null; try { r = importJson(JSON.stringify({ name: String(b?.name ?? ''), entries: b?.entries })); } catch { skipped++; continue; }
    skipped += r.bad.length ? 1 : 0; if (r.good.length) banks.push({ id: goodId(b.id) ? b.id : randomCode(12), name: r.name || 'Word bank', updatedAt: Math.min(now, Number(b.updatedAt) || 0), draft: b.draft === true, entries: r.good.map(e => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== '' && v != null))) });
  }
  const list = Object.entries(d.results ?? {}).filter(([id, r]) => goodId(id) && MODES.includes(r?.mode) && Number.isFinite(r.endedAt)).slice(0, 2000).map(([id, r]) => { const c = harmless(r); return [id, { ...c, name: String(c.name || 'Classroom Arena'), expiresAt: Math.max(Number(c.expiresAt) || 0, now + 30 * DAY) }]; });
  return { banks, results: list, skipped, madeAt: Number(d.madeAt) || null };
}
export async function makeBackup(api) {
  const banks = [...await B.cloud(api), ...B.drafts()].map(b => ({ id: b.id, name: b.name, updatedAt: b.updatedAt, draft: b.where === 'draft', entries: b.entries }));
  return { kind: KIND, version: 1, madeAt: Date.now(), banks, results: await results(api) };
}
/** Adds what is missing. Of two copies of one bank, the newer stays. */
export async function restore(api, b) {
  const mine = new Map([...await B.cloud(api), ...B.drafts()].map(x => [x.id, x])), have = await results(api), n = { banks: 0, results: 0 };
  for (const x of b.banks) { const old = mine.get(x.id); if (old && old.updatedAt >= x.updatedAt) continue; const where = old?.where ?? (x.draft ? 'draft' : 'cloud'); if (where === 'cloud') await api.write(`users/${api.uid}/wordBanks/${x.id}`, { name: x.name, updatedAt: x.updatedAt, entries: x.entries }); else await B.save(api, { ...x, where }); n.banks++; }
  if (api.local) for (const [id, r] of b.results) if (!have[id]) { await api.write(`results/${api.uid}/${id}`, r); n.results++; }
  return n;
}
export async function backupPage(api, root) {
  const now = await makeBackup(api), last = prefs.get('backedUp', 0), rs = Object.keys(now.results).length, day = new Date().toLocaleDateString('en-CA');
  const ui = node(`<div class="cols"><section class="sheet glass"><h2>Save a backup</h2><p>${plural(now.banks.length, 'word bank')} and ${plural(rs, 'past session')} in one file. ${api.local ? 'They are kept only in this browser, so clearing its data would erase them.' : ''}</p><p class="note" data-last>${last ? `Last backup on this computer: ${esc(new Date(last).toLocaleDateString([], { dateStyle: 'medium' }))}` : 'No backup has been made on this computer yet.'}</p>${button('down', 'Save backup file', `data-save ${now.banks.length || rs ? '' : 'disabled'}`, 'go')}<p class="note">The file holds answers and team results. Keep it where students cannot open it. A game that is still open is not included.</p></section>
    <section class="sheet glass"><h2>Open a backup</h2><p>Bring your word banks${api.local ? ' and past sessions' : ''} to this computer. What is already here stays, and the newer copy of a word bank is kept.</p>${button('up', 'Choose backup file', 'data-load')}<p class="feedback" role="status"></p></section></div>`);
  root.replaceChildren(ui); const note = t => { $('[role=status]', ui).textContent = t; };
  $('[data-save]', ui).onclick = e => busy(e.currentTarget, () => attempt(async () => { download(`hangaroo-backup-${day}.json`, JSON.stringify(await makeBackup(api)), 'application/json'); prefs.set('backedUp', Date.now()); $('[data-last]', ui).textContent = 'Last backup on this computer: just now'; toast('Backup file saved to your downloads', 'good'); }));
  $('[data-load]', ui).onclick = e => { const b = e.currentTarget, i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => i.files[0] && busy(b, async () => {
    try {
      if (i.files[0].size > MAX) throw new Error('This file is too large to be a Hangaroo backup.'); const d = readBackup(await i.files[0].text()), n = await restore(api, d);
      note([n.banks || n.results ? `Added ${plural(n.banks, 'word bank')} and ${plural(n.results, 'past session')}.` : 'Everything in this file is already here.', d.skipped ? `${plural(d.skipped, 'word bank')} had words that could not be used.` : '', !api.local && d.results.length ? 'Past sessions can only be added in classroom mode.' : ''].filter(Boolean).join(' '));
    } catch (x) { note(x.message); }
  }); i.click(); };
}
