/** Vector artwork that moves with the game: the rope-bridge scene, emblems and icons. Scenery comes from worlds.js, animals from characters.js. */
import { crew, installCrew } from './characters.js';
import { hop, popJoey, where } from './hop.js';
import { still, WORLDS } from './worlds.js';

/* ---------- the rope-bridge scene ---------- */
const W = 600, X0 = 108, X1 = 492, at = t => X0 + (X1 - X0) * t;
const unit = h => Math.min(h, 330);   // the bridge keeps its proportions when the picture gets taller
const deck = (t, h) => h * 0.72 + Math.sin(Math.PI * t) * unit(h) * 0.075;
/* [grass light, grass, rock light, rock, plank, plank dark, rope] */
const LAND = {
  jungle: ['#c8f77d', '#45b765', '#a06c45', '#4d2c22', '#e2a75f', '#b8773a', '#ffe0a0'], reef: ['#fff0c0', '#eebb78', '#9a70a8', '#3a3478', '#ffa87d', '#d96f63', '#fff3d0'],
  crystal: ['#f3c4ff', '#a55cf0', '#6a37c0', '#2a1260', '#8fe9ff', '#4aa9e8', '#ffffff'], sky: ['#d9ff9a', '#55c675', '#a4809a', '#5a4a90', '#ffffff', '#c5d8fb', '#ffdf9a'],
  dunes: ['#ffe9b0', '#f0a060', '#a9525a', '#55204f', '#ffc27a', '#cf7f4d', '#fff0c8'], frost: ['#ffffff', '#c5e6fb', '#6fa0cc', '#2f5688', '#d6f4ff', '#8fc3ea', '#ffffff']
};
/** Built once per panel and world; apply() then only moves things. */
export function sceneSvg(h = 300, id = 's', world = 'jungle') {
  const [g1, g2, r1, r2, p1, p2, rope] = LAND[world] ?? LAND.jungle, liq = (WORLDS[world] ?? WORLDS.jungle).liquid, u = unit(h), rail = u * 0.17, top = h * 0.72;
  const planks = Array.from({ length: 21 }, (_, i) => { const t = i / 20; return `<rect x="${(at(t) - 8).toFixed(1)}" y="${(deck(t, h) - 2).toFixed(1)}" width="16" height="9" rx="3" fill="${i % 2 ? p2 : p1}"/><rect x="${(at(t) - 6).toFixed(1)}" y="${(deck(t, h) - 1).toFixed(1)}" width="12" height="2" rx="1" fill="#fff" opacity=".55"/>`; }).join('');
  const line = off => Array.from({ length: 21 }, (_, i) => `${i ? 'L' : 'M'}${at(i / 20).toFixed(1)} ${(deck(i / 20, h) + off).toFixed(1)}`).join('');
  const ties = Array.from({ length: 12 }, (_, i) => `M${at(i / 11).toFixed(1)} ${(deck(i / 11, h) - rail).toFixed(1)}V${deck(i / 11, h).toFixed(1)}`).join('');
  const cliff = flip => `<g ${flip ? `transform="translate(${W} 0) scale(-1 1)"` : ''}><path d="M-10 ${h + 4}V${top}Q60 ${top - u * .03} 116 ${top}Q126 ${top + u * .08} 106 ${top + u * .15}Q112 ${top + u * .26} 90 ${h + 4}z" fill="url(#${id}r)"/><path d="M-10 ${top + u * .06}V${top - u * .015}Q50 ${top - u * .05} 119 ${top - u * .01}Q124 ${top + u * .05} 108 ${top + u * .045}Q98 ${top + u * .1} 86 ${top + u * .05}Q70 ${top + u * .11} 54 ${top + u * .05}Q30 ${top + u * .11} -10 ${top + u * .06}z" fill="url(#${id}g)"/><path d="M-6 ${top}Q50 ${top - u * .035} 108 ${top + u * .004}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/></g>`;
  const wave = (k, y) => { let d = `M-160 ${y}`; for (let i = 0; i < 10; i++) d += `q40 ${i % 2 ? k : -k} 80 0`; return d; }, wy = h - u * .105;
  return `<svg class="scene" viewBox="0 0 ${W} ${h}" preserveAspectRatio="xMidYMax slice" data-h="${h}" aria-hidden="true">
  <defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient><linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${r1}"/><stop offset="1" stop-color="${r2}"/></linearGradient><linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${liq[0]}" stop-opacity=".85"/><stop offset="1" stop-color="${liq[1]}"/></linearGradient><radialGradient id="${id}h"><stop offset="0" stop-color="#fff2b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient></defs>
  <g class="sea"><path d="${wave(u * .035, wy)}V${h + 9}H-160z" fill="url(#${id}l)"/><path d="${wave(u * .035, wy)}" fill="none" stroke="#fff" stroke-width="2.600" opacity=".9"/></g>
  ${cliff(false)}${cliff(true)}
  <g class="goal"><path d="M540 ${top - 2}V${top - u * 0.36}" stroke="#6e4417" stroke-width="7" stroke-linecap="round"/><path d="M540 ${top - 2}V${top - u * 0.36}" stroke="#ffe39a" stroke-width="4" stroke-linecap="round"/><circle cx="540" cy="${top - u * .375}" r="${(u * .018).toFixed(1)}" fill="url(#c-gold)" stroke="#6e4417" stroke-width="1.500"/><path class="goal-flag" d="M543 ${top - u * 0.36}q24-8 50 2v${u * 0.15}q-26-9-50 0z" fill="var(--team,#e9b13b)" stroke="#fff" stroke-width="2.500" stroke-linejoin="round"/><g class="goal-badge" style="--em:var(--team,#e9b13b)" transform="translate(${568 - u * .055} ${top - u * 0.345}) scale(${(u * .0022).toFixed(3)})"></g></g>
  <g class="bridge"><path d="M102 ${top + 3}V${top - u * 0.23}M498 ${top + 3}V${top - u * 0.23}" stroke="${r2}" stroke-width="12" stroke-linecap="round"/><path d="M100 ${top}V${top - u * 0.22}M496 ${top}V${top - u * 0.22}" stroke="${p1}" stroke-width="6" stroke-linecap="round"/><path d="M98.500 ${top - 4}V${top - u * 0.21}M494.500 ${top - 4}V${top - u * 0.21}" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".6"/><g fill="url(#c-gold)" stroke="#6e4417" stroke-width="1.500"><circle cx="101" cy="${top - u * .235}" r="${(u * .024).toFixed(1)}"/><circle cx="497" cy="${top - u * .235}" r="${(u * .024).toFixed(1)}"/></g>
    <path d="${ties}" stroke="${rope}" stroke-width="2.200" opacity=".8"/><path d="${line(-rail)}" fill="none" stroke="${rope}" stroke-width="4.200"/><g class="deck"><g class="lanterns"></g>${planks}</g>
    <g class="roo-at"><ellipse class="roo-shade" rx="${(u * .15).toFixed(1)}" ry="${(u * .022).toFixed(1)}" cy="2" fill="#000" opacity=".28"/><g transform="scale(${(u / 300 * 0.74).toFixed(3)}) translate(-100 -212)"><g class="roo-hop"></g></g><g class="puffs" fill="${g1}">${[7, 7, 5, 5].map((r, i) => `<circle cx="${i % 2 ? 12 : -12}" cy="0" r="${r}"/>`).join('')}</g></g></g>
  <g class="gust" fill="#fff">${Array.from({ length: 6 }, (_, i) => `<path d="M0 0q22-10 46-3q-22 1-46 3" transform="translate(${-40 - i * 40} ${h * (.28 + (i * 37 % 40) / 100)})"/>`).join('')}</g>
  <g class="confetti">${Array.from({ length: 22 }, (_, i) => `<path d="M0 0h9l-2 7h-8z" style="--x:${i * 83 % 600}px;--d:${(i * 7 % 10 / 10).toFixed(1)}s" fill="${['#ffc861', '#ff6f9f', '#4fd0ff', '#5fe6a8', '#ffffff'][i % 5]}"/>`).join('')}</g>
</svg>`;
}
const lamp = (x, y, lit, s, id) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})" class="lantern ${lit ? 'lit' : ''}">${lit ? `<circle class="halo" cy="13" r="27" fill="url(#${id}h)"/>` : ''}<path d="M0-9V-3" stroke="#e9c27a" stroke-width="2.400"/><path d="M-9 3Q0-9 9 3z" fill="url(#c-gold)" stroke="#6e4417" stroke-width="1.400"/><path d="M-9 4H9Q15 14 9 25H-9Q-15 14-9 4z" fill="url(#c-${lit ? 'glass' : 'dim'})" stroke="${lit ? '#fff3c4' : '#8b9ac0'}" stroke-width="1.600"/>${lit ? '<path d="M0 9C5 14 5 21 0 22C-5 21-5 14 0 9z" fill="#fff"/>' : ''}<path d="M-4 5Q-8 14-4 24M4 5Q8 14 4 24" fill="none" stroke="${lit ? '#a85a10' : '#0f1730'}" stroke-width="1.200" opacity=".55"/><path d="M-9 8Q-11 14-9 20" stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none" opacity="${lit ? .95 : .35}"/><rect x="-8" y="25" width="16" height="4.500" rx="2" fill="url(#c-gold)" stroke="#6e4417" stroke-width="1.200"/></g>`;

function dress(svg, look, pose) { svg.next = null; const who = [look.avatar, look.hat, look.fur, look.outfit, !!look.joey, pose].join('|'); if (svg.dataset.who !== who) { svg.dataset.who = who; svg.querySelector('.roo-hop').innerHTML = crew(look, pose); } }
/** state: progress 0-100, lives, maxLives, pose, party, and the look {avatar, hat, emblem} */
function apply(svg, id, { progress, lives, maxLives, pose = 'idle', party = false, look = {} }) {
  svg.next = null; const h = +svg.dataset.h, ground = x => (x > X0 && x < X1 ? deck((x - X0) / (X1 - X0), h) : h * 0.715), t = Math.min(1, progress / 100), x = progress <= 0 ? 58 : progress >= 100 ? 512 : 76 + 384 * t;
  const from = svg.dataset.x, now = from && x > +from ? where(svg) : -60, busy = svg.hopping?.end > performance.now(), moving = from && +from !== x, live = moving && !svg.classList.contains('still'); svg.dataset.x = x;
  if (moving) { svg.querySelector('.roo-at').style.transform = `translate(${x}px, ${ground(x)}px)`; } else if (!from) svg.querySelector('.roo-at').style.transform = `translate(${x}px, ${ground(x)}px)`;
  if (busy && !moving && svg.dataset.who?.split('|').at(-1) !== pose) { svg.next = pose; setTimeout(() => { if (svg.next === pose) dress(svg, look, pose); }, svg.hopping.end - performance.now() + 30); } else dress(svg, look, pose);
  if (live) hop(svg, now, x, ground);
  svg.jump = () => { if (!(svg.hopping?.end > performance.now())) hop(svg, x, x, ground); };
  if (svg.dataset.badge !== look.emblem) { svg.dataset.badge = look.emblem ?? ''; svg.querySelector('.goal-badge').innerHTML = EM[look.emblem] ?? ''; }
  const key = `${lives}/${maxLives}`; if (svg.dataset.lamps !== key) { svg.dataset.lamps = key; const s = Math.max(0.55, Math.min(1, unit(h) / 250)); svg.querySelector('.lanterns').innerHTML = Array.from({ length: maxLives }, (_, i) => { const p = (i + 1) / (maxLives + 1); return lamp(at(p), deck(p, h) - unit(h) * 0.17 + 8 * s, i < lives, s, id); }).join(''); }
  svg.classList.toggle('party', party);
}
/** A scene that redraws itself to the shape of its box, so the character is never cropped. */
export function mountScene(host, id) {
  installCrew(); let state = null, svg = null, shape = 200, world = '';
  const build = () => { host.innerHTML = sceneSvg(shape, id, world || 'jungle'); host.dataset.world = world || 'jungle'; host.style.backgroundImage = `url(${still(world || 'jungle', 640, Math.round(640 * shape / W))})`; svg = host.firstElementChild; svg.classList.add('still'); if (state) apply(svg, id, state); void svg.getBoundingClientRect(); svg.classList.remove('still'); };
  build();
  new ResizeObserver(() => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; const next = Math.round(Math.min(760, Math.max(96, W * h / w)) / 4) * 4; if (Math.abs(next - shape) > shape * 0.04) { shape = next; build(); } }).observe(host);
  return { update(next) { state = next; if (next.world !== world) { world = next.world; build(); } apply(svg, id, next); }, nudge(cls) { if (cls === 'hop') return svg.jump?.(); if (cls === 'joey') return void setTimeout(() => popJoey(svg), Math.max(0, (svg.hopping?.end ?? 0) - performance.now()) + 80); svg.classList.remove('sway'); void svg.getBoundingClientRect(); svg.classList.add(cls); } };
}

/* ---------- emblems ---------- */
const EM = {
  leaf: '<path d="M12 42C8 20 24 8 44 8c2 22-10 38-32 34z" fill="#fff"/><path d="M12 44C20 32 28 24 36 17M20 33l-1-9M27 26l10 1" fill="none" stroke="var(--em)" stroke-width="3" stroke-linecap="round"/>',
  compass: '<path d="M26 5l5 16 16 5-16 5-5 16-5-16-16-5 16-5z" fill="#fff"/><path d="M26 14l4 12h-8zM26 38l-4-12" fill="var(--em)"/>',
  sun: '<path d="M26 4l5 9 10-3-2 10 9 6-9 6 2 10-10-3-5 9-5-9-10 3 2-10-9-6 9-6-2-10 10 3z" fill="#fff"/><path d="M26 17l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z" fill="var(--em)"/>',
  feather: '<path d="M10 44C10 22 22 8 44 6c0 20-10 34-28 32z" fill="#fff"/><path d="M8 47L34 17M20 33V22M26 26l9 1" fill="none" stroke="var(--em)" stroke-width="3" stroke-linecap="round"/>',
  flag: '<path d="M13 47V6" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M16 8q14-6 28 2l-7 9 7 10q-14-7-28 0z" fill="#fff"/><path d="M22 16l5 5 7-8" fill="none" stroke="var(--em)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
  mountain: '<path d="M4 42L20 12l9 16 5-8 14 22z" fill="#fff"/><path d="M20 12l6 11-5 3-4-3-4 3z" fill="var(--em)"/>',
  boomerang: '<path d="M8 12c10-6 20 0 26 10 6 9 10 14 12 20-8 4-14-2-18-10C23 23 16 20 9 21c-4-1-4-7-1-9z" fill="#fff"/><path d="M15 14l3 6M36 34l6-3" stroke="var(--em)" stroke-width="3" stroke-linecap="round"/>',
  star: '<path d="M26 5l6 14 15 1-11 10 3 15-13-8-13 8 3-15L5 20l15-1z" fill="#fff"/>'
};
export const EMBLEM_IDS = Object.keys(EM);
export const emblem = (id, color = 'var(--team)') => `<svg class="emblem" viewBox="0 0 52 60" aria-hidden="true" style="--em:${color}"><path d="M4 5Q26-3 48 5V32Q46 50 26 59Q6 50 4 32z" fill="${color}" stroke="#ffffff" stroke-opacity=".85" stroke-width="3"/><g transform="translate(6.5 7) scale(.75)">${EM[id] ?? EM.leaf}</g></svg>`;

/* ---------- interface icons: one 24px stroke set ---------- */
const IC = {
  paw: '<path d="M12 12c3 0 5 2.500 5 5s-2.500 2.500-5 2.500S7 19.500 7 17s2-5 5-5z" fill="currentColor"/><path d="M5 10.500v1M9.500 6v1.500M14.500 6v1.500M19 10.500v1" stroke-width="4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>', double: '<path d="M3.500 8l6.500 9M10 8l-6.500 9M14 9.500c0-4 6.500-4 6.500-.3 0 2.800-6.500 4.800-6.500 7.800h6.800"/>', tile: '<path d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM8.500 16.500L12 7.500l3.500 9M9.800 13.500h4.400"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', next: '<path d="M5 5v14l9-7zM18 5v14" fill="currentColor"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"/>', stop: '<path d="M6 6h12v12H6z" fill="currentColor"/>', shuffle: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5M16 6h4c0 4-2 5-4 5M12 14v4M8 20h8"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M12 9.5v5M9.5 12h5"/>', eyeoff: '<path d="M4 4l16 16M9 5.6A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.6M6 7.500C3.500 9.300 2 12 2 12s4 7 10 7c1.500 0 2.800-.4 4-1"/>',
  lock: '<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3"/>', unlock: '<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 7.500-2"/>', screen: '<path d="M3 4h18v12H3zM8 21h8M12 16v5"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/>', skip: '<path d="M4 6l7 6-7 6zM12 6l7 6-7 6z"/>',
  score: '<path d="M12 3l2.700 5.900 6.300.7-4.700 4.300 1.300 6.300L12 17l-5.600 3.200 1.300-6.300L3 9.600l6.300-.7z"/>', unplug: '<path d="M4 20l4-4M7 11l6 6-1.500 1.500a4.200 4.200 0 0 1-6-6zM17 13l-6-6 1.500-1.500a4.200 4.200 0 0 1 6 6zM20 4l-3 3"/>', plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
  crown: '<path d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z" fill="currentColor"/>', clock: '<path d="M7 3h10M12 7v5l3 2M5 13a7 7 0 1 0 14 0a7 7 0 1 0-14 0"/>', book: '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6"/>', help: '<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .6-1.500 1.200-1.500 2.300M12 18.500v.01" stroke-width="2.600"/>',
  back: '<path d="M10 5l-7 7 7 7M3 12h18"/>', close: '<path d="M5 5l14 14M19 5L5 19"/>', edit: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', copy: '<path d="M8 8h12v12H8zM16 8V4H4v12h4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', down: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>', up: '<path d="M12 16V5M7 9l5-5 5 5M4 20h16"/>', print: '<path d="M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>', globe: '<path d="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3.5 9.500h17M3.5 14.500h17M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>', wifi: '<path d="M2.500 9a14 14 0 0 1 19 0M6 13a9 9 0 0 1 12 0M9.500 16.700a4 4 0 0 1 5 0M12 20.500v.01" />', users: '<path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M16 4.500a3.500 3.500 0 0 1 0 6M17.500 14.500c2.300.7 3.500 2.600 3.500 5.500"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM18 18h2v2h-2zM19 13.500v1.500M14 20h1.500"/>', camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3zM12 17a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400"/>', image: '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M16 9v.01" />', file: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"/>', world: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3.500 9.500h17M3.500 14.500h17M12 3c-5 5-5 13 0 18 5-5 5-13 0-18"/>', hat: '<path d="M2.500 17c4 3 15 3 19 0-1-2-3-2.500-4-2.500L16 7c-1-2-3-2-4-1-1-1-3-1-4 1l-1.500 7.500c-1 0-3 .5-4 2.500M7 12.500c3 1 7 1 10 0"/>',
  check: '<path d="M4 12.500l5 5L20 6.500" stroke-width="3"/>', send: '<path d="M3 11l18-8-6 18-4-7z"/>', search: '<path d="M4 10.500a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0M15.500 15.500L21 21"/>', teacher: '<path d="M3 5h18v11H3zM7 21l3-5M17 21l-3-5M7 9h6M7 12h9"/>', chart: '<path d="M4 20V4M4 20h17M9 16v-5M14 16V7M19 16v-8"/>', heart: '<path d="M12 20S3.500 14.500 3.500 8.700A4.600 4.600 0 0 1 12 6.500a4.600 4.600 0 0 1 8.500 2.200C20.500 14.500 12 20 12 20z" fill="currentColor"/>'
};
export const ICON_IDS = Object.keys(IC);
export const icon = id => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[id] ?? ''}</svg>`;
