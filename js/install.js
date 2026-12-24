/** Who may keep a copy of Hangaroo: installing it as an app, or running it from another address, needs the owner's permission (js/site.js). */
import { SITE } from './site.js';
const root = new URL('..', import.meta.url), asApp = () => ['standalone', 'minimal-ui', 'window-controls-overlay'].some(m => matchMedia(`(display-mode:${m})`).matches) || navigator.standalone === true;
const home = !SITE.homes.length || location.port === '5050' || SITE.homes.includes('localhost') && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^.]+\.local$)/.test(location.hostname) || SITE.homes.some(h => location.hostname === h || location.hostname.endsWith(`.${h}`));
let offer = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });   // the browser never offers it by itself

/** Covers the page. The check runs again when the window changes, because a tab can become an app window. */
function notice(title, text, out) {
  if (document.querySelector('.permit')) return; const d = document.createElement('div'); d.className = 'permit'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', title);
  d.innerHTML = `<section class="card glass"><img src="${root}assets/characters/roo-happy.svg" alt="" width="120"><h1></h1><p></p><p class="who">Hangaroo by <b>CedTEKHub</b>. All rights reserved.</p></section>`; d.querySelector('h1').textContent = title; d.querySelector('p').textContent = text;
  const link = (t, u, c) => { const a = document.createElement('a'); a.className = `btn ${c}`; a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t; d.firstChild.append(a); };
  if (/^(https:|mailto:)/.test(SITE.contact)) link('Contact CedTEKHub', SITE.contact, 'go'); if (out) link('Open in the browser', out, SITE.contact ? 'plain' : 'go');
  document.body.append(d); for (const n of document.body.children) if (n !== d) n.inert = true;
}
export function guard() {
  if (!home) { notice('This copy needs permission', 'Hangaroo may only run on its own website. Please contact CedTEKHub to use it anywhere else.', `https://${SITE.homes[0]}/Hangarooo/`); return false; }
  if (!SITE.allowInstall && asApp()) { notice('Play Hangaroo in the browser', 'Using Hangaroo as an app needs permission from CedTEKHub. It plays the same in the browser.', location.href); return false; }
  return true;
}
if (guard()) matchMedia('(display-mode:standalone)').addEventListener?.('change', guard);

if (SITE.allowInstall) {
  document.querySelector('link[rel=manifest]')?.remove(); const add = (rel, href) => { const l = document.createElement('link'); l.rel = rel; l.href = new URL(href, root); document.head.append(l); }; add('manifest', 'manifest.webmanifest'); add('apple-touch-icon', 'assets/logos/app-touch.png');
  if ('serviceWorker' in navigator && location.port !== '5050') navigator.serviceWorker.register(new URL('sw.js', root)).catch(() => { /* not allowed here; the site works the same without it */ });
} else if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations?.().then(l => l.filter(r => r.scope.startsWith(root.href)).forEach(r => r.unregister())).catch(() => {});   // an older version may have left one
export const canInstall = () => SITE.allowInstall && !asApp();
export async function install() {
  const { dialog, toast } = await import('./core.js');
  if (offer) { const o = offer; offer = null; o.prompt(); if ((await o.userChoice).outcome === 'accepted') toast('Hangaroo is being added to this device', 'good'); return; }
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  dialog({ title: 'Install Hangaroo', body: `<div class="stack">${apple ? '<ol class="steps"><li>Open this page in Safari.</li><li>Tap the Share button, the square with an arrow pointing up.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>' : '<ol class="steps"><li>Open the browser\u2019s menu, usually three dots or lines in a corner.</li><li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li></ol>'}</div>` });
}
