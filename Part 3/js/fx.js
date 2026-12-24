/** Transitions, banners and bursts. All of it is decoration: nothing waits for it, and Reduce motion turns it off. */
import { audio } from './audio.js';
import { T } from './zh.js';
const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
const make = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return document.importNode(t.content.firstElementChild, true); };
const crest = 'M0 60C120 20 240 20 360 60S600 100 720 60S960 20 1080 60S1320 100 1440 60', wave = (cls, fill) => `<svg class="${cls}" viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="${crest}V121H0z" fill="${fill}"/><path d="${crest}" fill="none" stroke="#fff" stroke-width="5" vector-effect="non-scaling-stroke"/></svg>`;
const flood = () => make(`<div class="flood" aria-hidden="true"><div class="flood-back">${wave('fl-top', 'var(--b)')}</div><div class="flood-body">${wave('fl-top', 'var(--a)')}${Array.from({ length: 12 }, (_, i) => `<i style="--x:${(i * 37 + 9) % 97}%;--s:${14 + i * 29 % 46}px;--d:${(i % 5) * .05}s"></i>`).join('')}<div class="fl-end">${wave('', 'var(--c)')}</div></div></div>`);

/* The second cover: nine leaves of crystal that cross from above and below. */
const curtain = () => make(`<div class="flood curtain" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<b style="--i:${i};--o:${Math.abs(i - 4)};--s:${i % 2 ? 1 : -1}"></b>`).join('')}</div>`);
const COVERS = { 1: flood, 2: curtain }; let which = 1; const cover = () => { which = 3 - which; return COVERS[which](); };

/* Everything here leaves by itself. Timers can sleep while a tab is hidden, so whatever is overdue goes as soon as the page is seen again. */
const due = new Map();
const drop = el => { clearTimeout(due.get(el)?.timer); due.delete(el); el.remove(); };
const leave = (el, ms) => { clearTimeout(due.get(el)?.timer); due.set(el, { at: performance.now() + ms, timer: setTimeout(() => drop(el), ms) }); return el; };
const sweep = () => { const now = performance.now(); for (const [el, d] of due) if (now >= d.at) drop(el); };
for (const ev of ['visibilitychange', 'pageshow', 'focus', 'online']) (ev === 'visibilitychange' ? document : window).addEventListener(ev, sweep);
const safely = f => { try { f(); } catch (e) { console.error(e); } };

/** Liquid rises over the old screen, `swap` runs behind it, then it drains upward off the new one. */
let running = null;
export function wipe(swap) {
  if (calm() || document.hidden) return swap(); if (running) { running.after.push(swap); return; }
  const f = leave(cover(), 4000), job = running = { after: [swap] }; document.body.append(f); audio.play('whoosh');
  const turn = () => { if (running !== job) return; running = null; removeEventListener('pageshow', turn); job.after.forEach(safely); requestAnimationFrame(() => f.classList.add('drain')); leave(f, 660); };   // a screen that fails to open must not keep the cover on
  setTimeout(turn, 460); addEventListener('pageshow', turn);
}
/** The same wipe across two pages: cover here, drain there. */
export function travel(href) { if (calm()) { location.href = href; return; } const f = cover(); try { sessionStorage.setItem('hangaroo.flood', which); } catch { /* private mode */ } document.body.append(f); audio.play('whoosh'); setTimeout(() => { location.href = href; }, 470);
  setTimeout(() => { if (f.isConnected) { f.classList.add('drain'); leave(f, 660); } }, 5000); }   // slow internet: show the page again instead of a covered screen
export function arrive() { let on; try { on = sessionStorage.getItem('hangaroo.flood'); sessionStorage.removeItem('hangaroo.flood'); } catch { /* private mode */ } if (!on || calm()) return; const f = (COVERS[on] ?? flood)(); f.classList.add('drain'); document.body.append(leave(f, 700)); }
addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('.flood').forEach(drop); });   // the Back button restores a covered page
document.addEventListener('click', e => { const a = e.target.closest('a.btn[href], a[data-go]'); if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return; e.preventDefault(); travel(a.href); });

/* ---- sparkles: tiny star pictures drawn once, then only moved, so hundreds of them cost very little ---- */
const TINTS = ['#fff6d0', '#ffd06a', '#9fe8ff', '#ff9fe0'];
let stars = null;
const starArt = () => stars ??= TINTS.map(t => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, '#fff'); r.addColorStop(.14, t); r.addColorStop(.4, `${t}40`); r.addColorStop(1, `${t}00`); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? 3 : 31; g.lineTo(32 + Math.cos(a) * k, 32 + Math.sin(a) * k); } g.fill(); return c; });
/** Sparkles thrown from the edge of `box` ({x, y, width, height}), then a steady glitter along it for `ms`. */
export function sparkle(box, { ms = 1800, burst: first = 46, rate = 34 } = {}) {
  if (calm()) return; const lite = document.documentElement.classList.contains('lite'), art = starArt(), k = Math.min(1, 1600 / innerWidth), c = document.createElement('canvas'), g = c.getContext('2d'), P = []; if (lite) { first = 12; rate = 8; }
  c.className = 'burst'; c.width = innerWidth * k; c.height = innerHeight * k; document.body.append(leave(c, ms + 1400));
  const edge = () => { const w = box.width, h = box.height, d = Math.random() * 2 * (w + h); return d < w ? [box.x + d, box.y, 0, -1] : d < w + h ? [box.x + w, box.y + d - w, 1, 0] : d < 2 * w + h ? [box.x + d - w - h, box.y + h, 0, 1] : [box.x, box.y + d - 2 * w - h, -1, 0]; };
  const one = hard => { const [x, y, nx, ny] = edge(), v = hard ? 160 + Math.random() * 520 : 14 + Math.random() * 60, a = (Math.random() - .5) * 1.5; P.push({ x, y, vx: (nx * Math.cos(a) - ny * Math.sin(a)) * v, vy: (nx * Math.sin(a) + ny * Math.cos(a)) * v, r: 9 + Math.random() * (hard ? 26 : 20), t: 0, life: .5 + Math.random() * .8, i: Math.floor(Math.random() * 4), tw: 5 + Math.random() * 4 }); };
  for (let i = 0; i < first; i++) one(true); let last = performance.now(), t = 0, owed = 0;
  requestAnimationFrame(function step(now) {
    if (!c.isConnected) return; const dt = Math.min(.05, Math.max(0, now - last) / 1000); last = now; t += dt; if (t * 1000 < ms) for (owed += rate * dt; owed >= 1; owed--) one(false); if (t * 1000 > ms && !P.length) return drop(c);
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); g.globalCompositeOperation = 'lighter';
    for (let i = P.length; i--;) { const q = P[i]; q.t += dt; if (q.t > q.life) { P[i] = P.at(-1); P.pop(); continue; } q.vx *= .955; q.vy = q.vy * .955 + 90 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const f = q.t / q.life, z = q.r * (1 - f * .6) * (.72 + .28 * Math.sin(q.t * q.tw)); g.globalAlpha = Math.min(1, (1 - f) * 1.8); g.drawImage(art[q.i], q.x - z, q.y - z, z * 2, z * 2); }
    requestAnimationFrame(step);
  });
}
const later = (ms, f) => setTimeout(() => safely(f), ms);

/**
 * An announcement. The letters slam down one after another, the plate hits with a ring of light and shakes, its neon frame
 * flickers on, crystals fly off and sparkles run along the edge until it flies out. All of it moves by transform and opacity,
 * which the graphics chip does alone, so the game keeps running underneath. It never takes a tap. The light changes at most
 * twice a second and only softly, to stay safe for children who are sensitive to flashing.
 */
export function slam(title, line = '', { sound = 'start', cls = '', level = 0 } = {}) {
  for (const x of document.querySelectorAll('.slam:not(.out)')) { x.classList.add('out'); leave(x, 320); } if (sound) audio.play(sound);
  const cjk = /[\u3400-\u9fff]/.test(title), name = level ? T(['', 'Level 1: Easy', 'Level 2: Medium', 'Level 3: Hard'][level]) : '';
  const s = make(`<div class="slam ${cls}" role="status"><i class="s-rays"></i><i class="s-ring"></i><i class="s-ring two"></i><div class="s-shake">${Array.from({ length: 12 }, (_, i) => `<i class="s-shard" style="--a:${i * 30 + 8}deg;--r:${34 + i * 17 % 22};--d:${(i % 4) * .03}s"></i>`).join('')}<div class="plate"><i class="s-neon"></i><b></b><span></span><em class="s-level l${level}" ${level ? '' : 'hidden'}><u></u>${[1, 2, 3].map(n => `<i class="${n <= level ? 'on' : ''}" style="--i:${n}"></i>`).join('')}</em><i class="s-sheen"></i></div></div></div>`);
  const b = s.querySelector('b'); b.setAttribute('aria-label', title); let n = 0; for (const w of title.split(/\s+/)) { const word = document.createElement('q'); word.setAttribute('aria-hidden', 'true'); for (const ch of cjk ? [...w] : w) { const l = document.createElement('i'); l.style.setProperty('--w', n++); l.textContent = ch; word.append(l); } if (b.childNodes.length) b.append(' '); b.append(word); }
  s.style.setProperty('--n', n); s.querySelector('.plate > span').textContent = line; s.querySelector('.plate > span').hidden = !line; s.querySelector('u').textContent = name; document.body.append(s);
  if (!calm()) later(300, () => { if (!s.isConnected || s.classList.contains('out')) return; const r = s.querySelector('.plate').getBoundingClientRect(); sparkle(r, { ms: 1500 }); document.querySelector('.world')?.animate([[0, 0], [-9, 6], [8, -5], [-6, -4], [4, 3], [-2, 1], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px,${y}px) scale(1.02)` })), { duration: 460, easing: 'ease-out' }); });
  setTimeout(() => { if (due.has(s) && !s.classList.contains('out')) s.classList.add('out'); }, 2300); leave(s, 2700);
}
const HUES = ['#ffc861', '#ff6f9f', '#4fd0ff', '#5fe6a8', '#b28bff', '#ffffff'];
/** Paper and stars thrown from a point (viewport pixels). */
export function burst(x = innerWidth / 2, y = innerHeight * .4, n = 60) {
  if (calm()) return; if (document.documentElement.classList.contains('lite')) n = Math.ceil(n / 3);
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.className = 'burst'; const z = Math.min(1, 1600 / innerWidth); c.width = innerWidth * z; c.height = innerHeight * z; g.scale(z, z); document.body.append(leave(c, 2600));
  const P = Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - .5) * 2.7, v = 260 + Math.random() * 620; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 7, c: HUES[i % 6], a: Math.random() * 6, s: (Math.random() - .5) * 13, star: i % 4 === 0 }; });
  let last = performance.now(), t = 0; (function step(now) { const dt = Math.min(.05, Math.max(0, now - last) / 1000); last = now; t += dt; if (t > 2.3) return drop(c); if (!c.isConnected) return; g.clearRect(0, 0, innerWidth, innerHeight); g.globalAlpha = Math.min(1, (2.3 - t) * 1.6);
    for (const p of P) { p.vy += 980 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.s * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; if (p.star) { g.beginPath(); for (let i = 0; i < 10; i++) g.lineTo(Math.cos(i * .628) * p.r * (i % 2 ? .5 : 1.2), Math.sin(i * .628) * p.r * (i % 2 ? .5 : 1.2)); g.fill(); } else g.fillRect(-p.r, -p.r * .45 * Math.abs(Math.cos(p.a)), p.r * 2, p.r * .9 * Math.abs(Math.cos(p.a)) + 1); g.restore(); } requestAnimationFrame(step); })(last);
}
