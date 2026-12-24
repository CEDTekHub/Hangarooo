/** Where word banks live: read-only samples, drafts on this device, and the teacher's account. */
import { prefs } from '../core.js';
import { randomCode } from '../shared/engine.js';
export const SAMPLES = ['grade-k', 'grade-1', 'grade-2', 'grade-3', 'grade-4', 'grade-5', 'grade-6', 'english-vocabulary', 'animals', 'fruits-and-vegetables', 'food-and-drinks', 'classroom-objects', 'science', 'mathematics', 'geography', 'general-knowledge', 'english-phrases'];
let samples = null;
export const loadSamples = () => samples ??= Promise.all(SAMPLES.map(async id => ({ ...(await (await fetch(`data/sample-word-banks/${id}.json`)).json()), id, where: 'sample' })));
export const drafts = () => prefs.get('drafts', []).map(b => ({ ...b, where: 'draft' }));
export async function cloud(api) { const all = await api.read(`users/${api.uid}/wordBanks`) ?? {}; return Object.entries(all).map(([id, b]) => ({ id, name: b.name, updatedAt: b.updatedAt, entries: Object.values(b.entries ?? {}), where: 'cloud' })); }
export async function save(api, b) {
  b.updatedAt = Date.now();
  const entries = b.entries.map(e => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== '' && v != null)));
  if (b.where === 'cloud') return api.write(`users/${api.uid}/wordBanks/${b.id}`, { name: b.name, updatedAt: b.updatedAt, entries });
  const list = prefs.get('drafts', []).filter(d => d.id !== b.id); list.push({ id: b.id, name: b.name, updatedAt: b.updatedAt, entries });
  if (!prefs.set('drafts', list)) throw Object.assign(new Error('This device has no room left for drafts. Save the bank first, or remove picture and audio clues.'), { code: 'full' });
}
export async function erase(api, b) { if (b.where === 'cloud') return api.erase(`users/${api.uid}/wordBanks/${b.id}`); prefs.set('drafts', prefs.get('drafts', []).filter(d => d.id !== b.id)); }
export const blank = (name, entries = [], where = 'draft') => ({ id: randomCode(12), name, entries, where, updatedAt: Date.now() });
