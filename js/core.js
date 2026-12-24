/** Shared interface helpers: escaping, dialogs, toasts, preferences, clock text. */
import { icon } from './art.js';
import { audio } from './audio.js';
import { voice } from './voice.js';
import { installCrew } from './characters.js';
import { arrive } from './fx.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const node = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return document.importNode(t.content.firstElementChild, true); };
export const actionId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const button = (ic, label, attrs = '', cls = '') => `<button type="button" class="btn ${cls}" ${attrs}>${ic ? icon(ic) : ''}<span>${esc(label)}</span></button>`;
export const iconButton = (ic, label, attrs = '', cls = '') => `<button type="button" class="ibtn ${cls}" title="${esc(label)}" aria-label="${esc(label)}" ${attrs}>${icon(ic)}</button>`;

export function clock(ms) {
  if (ms == null) return 'No limit';
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export const duration = ms => (ms == null ? '\u2013' : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s`);

/* ---- preferences (never game state) ---- */
export const prefs = {
  get(k, d) { try { const v = localStorage.getItem(`hangaroo.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`hangaroo.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
  drop(k) { try { localStorage.removeItem(`hangaroo.${k}`); } catch { /* private mode */ } }
};
if (prefs.get('calm', false)) document.documentElement.classList.add('calm');
function quality(q) { const r = document.documentElement; if (q === 'auto') delete r.dataset.quality; else r.dataset.quality = q; r.classList.toggle('lite', q === 'light'); }
const panels = p => { document.documentElement.classList.toggle('solid', p === 'solid'); }; panels(prefs.get('panels', 'crystal')); quality(prefs.get('quality', 'auto')); installCrew(); arrive();

/* ---- toasts ---- */
let tray;
export function toast(message, kind = 'info') {
  tray ??= document.body.appendChild(node('<div class="toasts" role="status" aria-live="polite"></div>'));
  const t = node(`<div class="toast ${kind}">${esc(message)}</div>`);
  (document.querySelector('dialog[open]:not(.bye):last-of-type') ?? document.body).append(tray);
  tray.append(t); while (tray.children.length > 3) tray.firstChild.remove();
  setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 280); }, kind === 'bad' ? 6000 : 3200);
}
export async function attempt(fn, ok) {
  try { const r = await fn(); if (ok) toast(ok, 'good'); return r ?? true; } catch (e) { toast(e.message || 'Something went wrong.', 'bad'); if (!e.code) console.error(e); return null; }
}
export async function busy(btn, fn) { if (btn?.disabled) return; if (btn) btn.disabled = true; try { return await fn(); } finally { if (btn) btn.disabled = false; } }

export async function copyText(text) {   // the clipboard API is missing on plain http addresses
  try { await navigator.clipboard.writeText(text); toast('Link copied', 'good'); } catch { toast('Copying is blocked here. Select the link and copy it instead.'); }
}

/* ---- dialogs ---- */
export function dialog({ title, body = '', actions = '', wide = false, cls = '' }) {
  const d = node(`<dialog class="dlg ${wide ? 'wide' : ''} ${cls}"><header><h2>${esc(title)}</h2>${iconButton('close', 'Close', 'data-close')}</header><div class="dlg-body">${body}</div>${actions ? `<footer>${actions}</footer>` : ''}</dialog>`);
  document.body.append(d);
  const shut = d.close.bind(d); let going = false;
  /* windows fade out instead of vanishing; the timer closes them even if the animation never runs */
  d.close = () => { if (going || !d.open) return; going = true; d.classList.add('bye'); d.inert = true; setTimeout(shut, 170); }; d.addEventListener('cancel', e => { e.preventDefault(); d.close(); });
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { if (tray && d.contains(tray)) document.body.append(tray); d.remove(); });
  d.showModal(); audio.play('open');
  return d;
}
export function confirmBox(title, message, yes = 'Yes', danger = true) {
  return new Promise(resolve => {
    const d = dialog({ title, body: `<p>${esc(message)}</p>`, actions: button('', 'Cancel', 'data-close') + button('', yes, 'data-yes', danger ? 'danger' : 'go') });
    let ok = false;
    $('[data-yes]', d).onclick = () => { ok = true; d.close(); };
    d.addEventListener('close', () => resolve(ok));
  });
}
export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else (document.documentElement.requestFullscreen?.() ?? Promise.reject()).catch(() => toast('This browser does not allow full screen. Turn the device sideways for a larger view.'));
}
export function settingsDialog() {
  const v = audio.volumes, row = (k, label) => `<label class="slider"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round(v[k] * 100)}" data-vol="${k}"></label>`;
  const d = dialog({ title: 'Settings', body: `<div class="stack">${row('master', 'Master volume')}${row('music', 'Background music')}${row('sfx', 'Sound effects')}${row('voice', 'Voice')}
    <label class="check"><input type="checkbox" data-clues ${prefs.get('clues', true) ? 'checked' : ''}><span>Read clues aloud</span></label>
    <label class="check"><input type="checkbox" data-mute ${v.muted ? 'checked' : ''}><span>Mute everything</span></label>
    <label class="check"><input type="checkbox" data-calm ${prefs.get('calm', false) ? 'checked' : ''}><span>Reduce motion</span></label>
    <label class="slider"><span>Picture detail</span><select data-quality>${[['auto', 'Automatic'], ['high', 'Full'], ['light', 'Light, for slower devices']].map(([v, l]) => `<option value="${v}" ${prefs.get('quality', 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="slider"><span>Panels</span><select data-panels>${[['crystal', 'Crystal glass'], ['solid', 'Solid']].map(([v, l]) => `<option value="${v}" ${prefs.get('panels', 'crystal') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="note">These settings belong to this device only.</p><p class="fine"><a href="about.html#privacy" target="_blank">Privacy</a><a href="about.html#copyright" target="_blank">Copyright</a><a href="about.html#creator" target="_blank">Creator</a></p></div>` });
  d.addEventListener('input', e => {
    const { vol } = e.target.dataset;
    if (vol) audio.set(vol, e.target.value / 100);
    if ('mute' in e.target.dataset) audio.set('muted', e.target.checked);
    if ('clues' in e.target.dataset) prefs.set('clues', e.target.checked);
    if ('calm' in e.target.dataset) { prefs.set('calm', e.target.checked); document.documentElement.classList.toggle('calm', e.target.checked); }
  });
  d.addEventListener('change', e => { if ('panels' in e.target.dataset) { prefs.set('panels', e.target.value); panels(e.target.value); } if ('quality' in e.target.dataset) { prefs.set('quality', e.target.value); quality(e.target.value); } if (e.target.dataset.vol === 'sfx' || e.target.dataset.vol === 'master') audio.play('correct'); if (e.target.dataset.vol === 'voice') voice.say('This is the Hangaroo voice.', { level: 4, asked: true }); });
}

/* ---- team colours: a deep shade for white text and a pale one for tints ---- */
export const COLORS = { Emerald: '#1f9d63', Sapphire: '#2d7de0', Gold: '#dc9a06', Violet: '#8557d6', Crimson: '#d63a56', Teal: '#0f98a6', Orange: '#e06c1a', Rose: '#d2519b', Olive: '#7f9222', Slate: '#64788c' };
const mix = (hex, to, k) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
export function teamVars(color) { const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#1f9d63'; return `--team:${c};--team-d:${mix(c, '#0a0f2a', 0.45)};--team-n:${mix(c, '#080b1e', 0.8)};--team-l:${mix(c, '#ffffff', 0.72)}`; }

document.addEventListener('click', e => { const b = e.target.closest('button, .tile, .btn'); if (b && !b.classList.contains('bubble')) audio.play(b.classList.contains('key') ? 'key' : 'click'); });
