/**
 * Six living worlds. paint() draws the still scenery once into a canvas, with a landmark in each; Sky then animates light,
 * creatures, mist, weather and water on top, and slides the foliage in front to give depth. The page uses one Sky; each team
 * panel reuses the still picture, with its mist and weather from the style sheet.
 */
export const WORLDS = {
  jungle: { name: 'Emerald Canopy', sky: ['#052a33', '#0c6a5c', '#7ed08a', '#ffe79a'], far: '#2f9a78', mid: '#0f6a50', near: '#063d33', sun: [.74, .2, '#fff3b0'], ray: '#fff2a8', a: '#2fe0a0', b: '#ffd057', c: '#0c5a4a', deep: '#03201f', liquid: ['#22c9a0', '#04483f'], floats: 'leaf', beast: 'bird' },
  reef: { name: 'Coral Reef', sky: ['#7feaff', '#1aa6e0', '#0c55b4', '#07246e'], far: '#1670c4', mid: '#0d4a9c', near: '#082a6c', sun: [.5, -.05, '#e8ffff'], ray: '#c8fbff', a: '#3fd6ff', b: '#ff7eb6', c: '#0c4aa0', deep: '#030f33', liquid: ['#3fd6ff', '#0a3a8c'], floats: 'bubble', beast: 'fish' },
  crystal: { name: 'Crystal Cave', sky: ['#170838', '#3b1a86', '#8a3fd0', '#ff8fd8'], far: '#5b2bb0', mid: '#3a1a80', near: '#1d0b4a', sun: [.5, .5, '#ffb8f0'], ray: '#e7b8ff', a: '#b98bff', b: '#5ff0e6', c: '#4a1f9a', deep: '#0e0428', liquid: ['#d07bff', '#3a1488'], floats: 'spark', beast: 'wisp' },
  sky: { name: 'Sky Isles', sky: ['#1d3fae', '#4c8cf5', '#a9d5ff', '#ffd9c2'], far: '#8fbdf7', mid: '#5f8fe6', near: '#3457b8', sun: [.24, .22, '#fff6d6'], ray: '#ffffff', a: '#6fc0ff', b: '#ffb35c', c: '#2a57c0', deep: '#0a1a52', liquid: ['#bfe3ff', '#4f86e8'], floats: 'puff', beast: 'balloon' },
  dunes: { name: 'Starlight Dunes', sky: ['#0c0a3a', '#43227c', '#c2457c', '#ffa35c'], far: '#8a3474', mid: '#c25a4a', near: '#6a2450', sun: [.76, .24, '#fff0cf'], ray: '#ffd3a0', a: '#ff9f6b', b: '#ffe08a', c: '#6a2a78', deep: '#120829', liquid: ['#ffb35c', '#8a2f55'], floats: 'fire', beast: 'comet' },
  frost: { name: 'Aurora Peaks', sky: ['#04102e', '#0b3a68', '#1f8a9c', '#b8f5e0'], far: '#3d7fb0', mid: '#1f5288', near: '#0f2f5e', sun: [.2, .2, '#e6f6ff'], ray: '#a8ffe6', a: '#6ff0d0', b: '#a99bff', c: '#14508a', deep: '#030d24', liquid: ['#9ff5ff', '#1a5f9c'], floats: 'snow', beast: 'aurora' }
};
export const WORLD_IDS = Object.keys(WORLDS);
/** The room stores a world, or "tour" for a new one each round. */
export const worldOf = room => (room?.world === 'tour' ? WORLD_IDS[Math.max(0, (room.round || 1) - 1) % 6] : WORLDS[room?.world] ? room.world : 'jungle');

const TAU = Math.PI * 2, rng = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const mix = (p, q, k) => `#${[1, 3, 5].map(i => Math.round(parseInt(p.slice(i, i + 2), 16) * (1 - k) + parseInt(q.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const alpha = (c, a) => c + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
const grad = (g, x0, y0, x1, y1, ...c) => { const l = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => l.addColorStop(i / (c.length - 1), k)); return l; };
function glow(g, x, y, r, c, a = 1) { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, alpha(c, a)); l.addColorStop(.35, alpha(c, a * .42)); l.addColorStop(1, alpha(c, 0)); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); }
const shape = (g, fill, draw) => { g.fillStyle = fill; g.beginPath(); draw(g); g.fill(); };

/* ---------- things that grow ---------- */
function crown(g, x, y, r, c, light, R) {   // a round tree top built from lit clumps
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R(), d = r * (.35 + R() * .4), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .7, s = r * (.42 + R() * .2); const l = g.createRadialGradient(px - s * .3, py - s * .45, s * .1, px, py, s); l.addColorStop(0, mix(c, light, .5)); l.addColorStop(.6, c); l.addColorStop(1, mix(c, '#021512', .25)); g.fillStyle = l; g.beginPath(); g.arc(px, py, s, 0, TAU); g.fill(); }
}
function frond(g, x, y, len, ang, c, light) {
  g.save(); g.translate(x, y); g.rotate(ang); const n = 15;
  for (let i = 1; i <= n; i++) { const t = i / n, px = t * len, py = len * .3 * t * t, l = len * .36 * Math.sin(Math.PI * (.14 + t * .82)); for (const s of [-1, 1]) { g.save(); g.translate(px, py); g.rotate(.5 * t + s * (1.05 - t * .5)); g.fillStyle = s < 0 ? mix(c, light, .35) : c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, -l * .13, l, 0); g.quadraticCurveTo(l * .5, l * .13, 0, 0); g.fill(); g.restore(); } }
  g.strokeStyle = mix(c, light, .5); g.lineWidth = Math.max(1.5, len / 80); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .5, len * .02, len, len * .3); g.stroke(); g.restore();
}
function bigLeaf(g, x, y, s, ang, c, light) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(s / 100, s / 100); g.fillStyle = grad(g, -45, 0, 45, -80, mix(c, '#02120f', .25), c, mix(c, light, .45));
  g.fill(new Path2D('M0 0C-14-10-44-14-52-40c10-2 18 0 26 6-10-14-24-22-22-42 12 0 20 6 26 16-4-16-10-30 2-46 8 8 14 14 20 32C6-92 12-106 20-114c12 16 6 30 2 46 6-10 14-16 26-16 2 20-12 28-22 42 8-6 16-8 26-6C44-24 14-10 0 0z'));
  g.strokeStyle = alpha(mix(c, light, .7), .8); g.lineWidth = 1.8; g.lineCap = 'round'; g.stroke(new Path2D('M0 0Q2-50 10-104M2-22L-34-38M2-22L36-38M4-50L-30-70M4-50L36-74')); g.restore();
}
function coral(g, x, y, len, ang, w, c, R, d = 0) {
  if (d > 5 || len < 3) return; const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len; g.lineCap = 'round'; g.strokeStyle = mix(c, '#ffffff', d * .1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
  for (let i = 0, n = d < 1 ? 3 : 2; i < n; i++) coral(g, x2, y2, len * (.68 + R() * .14), ang + (i - (n - 1) / 2) * (.62 + R() * .25), w * .74, c, R, d + 1);
}
function kelp(g, x, y, h, c, R) { const s = R() * 6; for (let i = 0; i < 14; i++) { const t = i / 14, px = x + Math.sin(t * 5 + s) * h * .05, l = h * .13 * (1 - t * .5); g.save(); g.translate(px, y - t * h); g.rotate((i % 2 ? -.7 : -2.4)); g.fillStyle = mix(c, '#d9ff9a', t * .45); g.beginPath(); g.ellipse(l * .5, 0, l * .55, l * .17, 0, 0, TAU); g.fill(); g.restore(); } }
function crystal(g, x, y, h, w, ang, c, light) {
  g.save(); g.translate(x, y); g.rotate(ang); const tip = -h, sh = -h * .78;
  shape(g, grad(g, 0, 0, 0, tip, mix(c, '#12042c', .35), c, light), q => { q.moveTo(-w, 0); q.lineTo(-w, sh); q.lineTo(-w * .1, tip); q.lineTo(-w * .1, 0); });
  shape(g, grad(g, 0, 0, 0, tip, mix(c, '#12042c', .6), mix(c, '#12042c', .2), mix(c, light, .4)), q => { q.moveTo(-w * .1, 0); q.lineTo(-w * .1, tip); q.lineTo(w, sh); q.lineTo(w, 0); });
  g.strokeStyle = alpha(light, .85); g.lineWidth = Math.max(1, w * .09); g.beginPath(); g.moveTo(-w, sh); g.lineTo(-w * .1, tip); g.lineTo(w, sh); g.moveTo(-w * .1, tip); g.lineTo(-w * .1, -h * .2); g.stroke(); g.restore();
}
function cloud(g, x, y, s, c, top = '#ffffff') { const l = grad(g, 0, y - s * .6, 0, y + s * .35, top, c); g.fillStyle = l; g.beginPath(); for (const [dx, dy, r] of [[-.9, .1, .28], [-.5, -.1, .4], [0, -.25, .5], [.5, -.08, .4], [.92, .12, .27]]) { g.moveTo(x + dx * s + r * s, y + dy * s); g.arc(x + dx * s, y + dy * s, r * s, 0, TAU); } g.rect(x - s * .9, y, s * 1.8, s * .36); g.fill(); }
function isle(g, x, y, s, R) {
  shape(g, grad(g, 0, y, 0, y + s, '#a9774f', '#6d4a7c', '#4a3f8f'), q => { q.moveTo(x - s, y); q.quadraticCurveTo(x - s * .7, y + s * .5, x - s * .3, y + s * .62); q.lineTo(x - s * .1, y + s * 1.02); q.lineTo(x + s * .2, y + s * .58); q.quadraticCurveTo(x + s * .75, y + s * .42, x + s, y); });
  shape(g, grad(g, 0, y - s * .2, 0, y + s * .18, '#b9f27a', '#3fae62'), q => { q.moveTo(x - s * 1.04, y + s * .04); q.quadraticCurveTo(x, y - s * .3, x + s * 1.04, y + s * .04); q.quadraticCurveTo(x + s * .8, y + s * .22, x + s * .55, y + s * .1); q.quadraticCurveTo(x + s * .2, y + s * .26, x - s * .1, y + s * .11); q.quadraticCurveTo(x - s * .5, y + s * .27, x - s * 1.04, y + s * .04); });
  g.fillStyle = grad(g, 0, y, 0, y + s * 1.3, '#ffffff', '#ffffff00'); g.fillRect(x + s * .42, y + s * .02, s * .13, s * 1.2);
  for (let i = 0; i < 3; i++) { const tx = x + s * (-.6 + i * .32 + R() * .06), r = s * (.17 + R() * .07); g.fillStyle = '#7a4a34'; g.fillRect(tx - r * .12, y - r * 1.5, r * .24, r * 1.4); crown(g, tx, y - r * 1.7, r, '#3dbb72', '#eaffb0', R); }
}
function peak(g, x, y, w, h, c, R) {
  shape(g, grad(g, x - w, 0, x + w, 0, mix(c, '#ffffff', .28), c, mix(c, '#02081e', .3)), q => { q.moveTo(x - w, y); q.lineTo(x, y - h); q.lineTo(x + w, y); });
  shape(g, '#f4fbff', q => { q.moveTo(x - w * .42, y - h * .58); q.lineTo(x, y - h); q.lineTo(x + w * .06, y - h * .7); q.lineTo(x - w * .05, y - h * .52); q.lineTo(x - w * .16, y - h * .64); q.lineTo(x - w * .28, y - h * .5); });
  shape(g, '#a9cdf2', q => { q.moveTo(x, y - h); q.lineTo(x + w * .4, y - h * .6); q.lineTo(x + w * .24, y - h * .55); q.lineTo(x + w * .14, y - h * .66); q.lineTo(x + w * .06, y - h * .7); });
}
function pine(g, x, y, h, c) { for (let i = 0; i < 4; i++) { const w = h * (.34 - i * .065), yy = y - h * (.12 + i * .2); shape(g, grad(g, x - w, 0, x + w, 0, mix(c, '#c9f0ff', .35), c), q => { q.moveTo(x - w, yy); q.quadraticCurveTo(x, yy + h * .07, x + w, yy); q.lineTo(x, yy - h * .32); }); shape(g, '#eefaff', q => { q.moveTo(x - w * .5, yy - h * .15); q.lineTo(x, yy - h * .32); q.lineTo(x + w * .28, yy - h * .2); q.quadraticCurveTo(x - w * .1, yy - h * .13, x - w * .5, yy - h * .15); }); } }
function ridge(g, w, h, y, amp, n, fill, R, sharp) { g.fillStyle = fill; g.beginPath(); g.moveTo(-9, h + 9); g.lineTo(-9, y); for (let i = 1; i <= n; i++) { const X = (w + 18) * i / n - 9, py = y - amp * (R() - .35), mx = X - w / n * .5, my = y - amp * (.5 + R() * .7); sharp ? (g.lineTo(mx, my), g.lineTo(X, py)) : g.quadraticCurveTo(mx, my, X, py); } g.lineTo(w + 9, h + 9); g.fill(); }
const stars = (g, w, h, n, R) => { for (let i = 0; i < n; i++) { g.fillStyle = alpha('#ffffff', .25 + R() * .7); const s = R() < .08 ? 2.2 : .6 + R(); g.beginPath(); g.arc(R() * w, R() * h * .6, s, 0, TAU); g.fill(); } };

/** What stands closest to the viewer. The page keeps it on its own sheet, so it can slide past the scenery behind it. */
function near(g, w, h, id, framed) {
  const W = WORLDS[id], R = rng(61 + id.length * 47), u = Math.min(h, w * .62), side = i => (i % 2 ? w - R() * w * .17 : R() * w * .17);
  if (id === 'jungle') {
    if (framed) { for (let i = 0; i < 16; i++) { const s = i % 2, y = h * (i / 15); i % 3 ? bigLeaf(g, s ? w + 8 : -8, y, u * (.19 + R() * .12), s ? -1.2 + R() * .6 - .4 : 1.2 + R() * .6, mix(W.near, '#1fa05e', R() * .7), '#b9ff8a') : frond(g, s ? w + 10 : -10, y, u * (.3 + R() * .1), s ? Math.PI - .3 + R() * .5 : -.2 + R() * .5, mix(W.near, '#17885a', R()), '#9cf59a'); }
      for (let i = 0; i < 11; i++) { const x = w * (i + .5) / 11, d = Math.abs(x / w - .5); bigLeaf(g, x, -6, u * (.09 + d * .22), Math.PI + (R() - .5), mix(W.near, '#17885a', R() * .6), '#8df59a'); } }
  }
  if (id === 'reef') {
    for (let i = 0; i < (framed ? 26 : 13); i++) { const x = framed ? side(i) * 1 : R() * w, k = R(), c = ['#ff5f9e', '#ff9a4d', '#c66bff', '#ffd057', '#38e0c0'][i % 5], y = h * (.99 - R() * .06); if (k < .42) coral(g, x, y, u * (.065 + R() * .04), -1.57 + (R() - .5) * .4, u * .022, c, R); else if (k < .72) kelp(g, x, y, u * (.3 + R() * .35), '#1fb58a', R); else for (let j = 0; j < 5; j++) { const tx = x + (j - 2) * u * .032, th = u * (.07 + R() * .1), tw = u * .013; g.fillStyle = grad(g, tx - tw, 0, tx + tw, 0, mix(c, '#ffffff', .4), c, mix(c, '#20104a', .4)); g.fillRect(tx - tw, y - th, tw * 2, th); g.fillStyle = mix(c, '#20104a', .5); g.beginPath(); g.ellipse(tx, y - th, tw, tw * .45, 0, 0, TAU); g.fill(); } }
    ridge(g, w, h, h * .97, h * .03, 9, grad(g, 0, h * .92, 0, h, '#f3d9a0', '#a77f8a'), R);
  }
  if (id === 'crystal') {
    for (let i = 0; i < (framed ? 13 : 7); i++) { const x = framed ? side(i) : w * (i + R()) / 7, c = ['#8a4bff', '#ff5fc0', '#26c6e8'][i % 3], s = u * (.09 + R() * .11); glow(g, x, h * .92, s * 2.4, c, .55); for (let j = 0; j < 4; j++) crystal(g, x + (j - 1.5) * s * .34, h * 1.01, s * (1 + R() * 1.3), s * .19, (j - 1.5) * .26, c, '#ffffff'); }
  }
  if (id === 'sky') for (let i = 0; i < 9; i++) cloud(g, w * (i + R()) / 8.5, h * (1 - (framed ? .06 * Math.abs(i - 4) / 4 : 0)), u * (.12 + R() * .07), '#fff1ea');
  if (id === 'dunes') {
    for (let i = 0; i < (framed ? 7 : 4); i++) { const x = framed ? side(i) : w * (.08 + R() * .84), s = u * (.09 + R() * .09), y = h * (.9 + R() * .07); g.strokeStyle = grad(g, x - s * .4, 0, x + s * .4, 0, '#4fbf8a', '#174f55'); g.lineCap = g.lineJoin = 'round'; g.lineWidth = s * .26; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 1.5); g.stroke(); g.lineWidth = s * .19; g.beginPath(); g.moveTo(x, y - s * .55); g.lineTo(x - s * .5, y - s * .55); g.lineTo(x - s * .5, y - s * 1.05); g.moveTo(x, y - s * .8); g.lineTo(x + s * .48, y - s * .8); g.lineTo(x + s * .48, y - s * 1.3); g.stroke(); }
  }
  if (id === 'frost') {
    for (let i = 0; i < (framed ? 22 : 11); i++) { const x = framed ? side(i) * 1.02 : w * (i + R()) / 11; pine(g, x, h * (.86 + R() * .1), u * (.15 + R() * .16), mix('#12606e', W.near, R() * .6)); }
    ridge(g, w, h, h * .95, h * .04, 6, grad(g, 0, h * .88, 0, h, '#ffffff', '#9cc6ee'), R);
  }
}
/* ---------- one landmark in each world ---------- */
/** Where it stands, and how large. The moving water, smoke and light use the same place. */
const sight = (id, w, h, framed) => { const u = Math.min(h, w * .62); return { x: w * (framed ? { jungle: .2, reef: .82, crystal: .13, sky: .87, dunes: .235, frost: .795 } : { jungle: .33, reef: .66, crystal: .3, sky: .62, dunes: .36, frost: .64 })[id], y: h * (framed ? { jungle: .8, reef: .84, crystal: .9, sky: .44, dunes: .73, frost: .87 } : { jungle: .74, reef: .74, crystal: .76, sky: .44, dunes: .66, frost: .76 })[id], s: u * (framed ? .3 : .27) }; };
function landmark(g, w, h, id, framed) {
  const { x, y, s } = sight(id, w, h, framed), W = WORLDS[id]; g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.lineJoin = g.lineCap = 'round';
  const poly = (fill, ...p) => shape(g, fill, q => { p.forEach(([a, b], i) => (i ? q.lineTo(a, b) : q.moveTo(a, b))); q.closePath(); }), box = (x, y, w, h, fill, r = 0) => shape(g, fill, q => q.roundRect(x, y, w, h, r));
  if (id === 'jungle') {   // a waterfall over mossy rock, with an old stepped temple beside it
    poly(grad(g, 0, -120, 0, 20, '#8aa27c', '#2c5a4c'), [40, 20], [40, -28], [52, -28], [52, -48], [66, -48], [66, -68], [80, -68], [80, -92], [118, -92], [118, -68], [132, -68], [132, -48], [146, -48], [146, -28], [158, -28], [158, 20]);
    g.fillStyle = '#ffffff38'; for (const [a, b, c] of [[40, -28, 118], [52, -48, 94], [66, -68, 66], [80, -92, 38]]) g.fillRect(a, b, c, 4); box(90, -86, 18, 18, '#0b2f2a', 3); g.fillStyle = '#0b2f2a55'; g.fillRect(92, -64, 14, 84);
    shape(g, grad(g, -70, 0, 60, 0, '#6d8f6a', '#23493f'), q => { q.moveTo(-84, 30); q.lineTo(-76, -118); q.quadraticCurveTo(-52, -140, -26, -130); q.quadraticCurveTo(6, -146, 34, -124); q.lineTo(46, 30); }); shape(g, '#8fd46a', q => { q.moveTo(-82, -108); q.quadraticCurveTo(-54, -142, -26, -132); q.quadraticCurveTo(8, -150, 38, -114); q.quadraticCurveTo(16, -120, 10, -106); q.quadraticCurveTo(-10, -122, -28, -108); q.quadraticCurveTo(-52, -122, -82, -108); });
    shape(g, grad(g, 0, -128, 0, 24, '#ffffff', '#a8f0f4', '#e8ffff'), q => { q.moveTo(-34, -126); q.quadraticCurveTo(-18, -132, 0, -126); q.quadraticCurveTo(8, -50, 14, 24); q.lineTo(-48, 24); q.quadraticCurveTo(-42, -50, -34, -126); }); glow(g, -16, 18, 62, '#e8ffff', .85);
  }
  if (id === 'reef') {   // an old ship asleep on the sand
    g.rotate(-.13); poly('#7a5a62', [-6, -40], [-2, -150], [5, -150], [8, -40]); poly('#7a5a62', [48, -36], [51, -112], [57, -112], [60, -36]); shape(g, '#e8d9c4b8', q => { q.moveTo(8, -142); q.quadraticCurveTo(48, -116, 40, -74); q.quadraticCurveTo(28, -84, 9, -80); }); shape(g, '#e8d9c49c', q => { q.moveTo(-6, -132); q.quadraticCurveTo(-50, -108, -44, -66); q.quadraticCurveTo(-28, -78, -6, -72); });
    shape(g, grad(g, 0, -56, 0, 18, '#a87a5c', '#4a3350'), q => { q.moveTo(-104, -66); q.quadraticCurveTo(-84, -40, -30, -38); q.lineTo(78, -38); q.lineTo(82, -62); q.lineTo(108, -62); q.quadraticCurveTo(104, 2, 66, 26); q.lineTo(-52, 26); q.quadraticCurveTo(-92, -6, -104, -66); }); g.strokeStyle = '#2d1f3c80'; g.lineWidth = 3; g.beginPath(); for (const d of [-20, -2, 12]) { g.moveTo(-84 + d, d); g.lineTo(98 - d * .7, d); } g.stroke();
    for (const a of [-44, -12, 20, 52]) { g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(a, -12, 8, 0, TAU); g.fill(); g.fillStyle = '#1d2f5e'; g.beginPath(); g.arc(a, -12, 5.4, 0, TAU); g.fill(); } g.strokeStyle = '#ffffff50'; g.lineWidth = 4; g.beginPath(); g.moveTo(-100, -60); g.quadraticCurveTo(-82, -38, -30, -36); g.lineTo(78, -36); g.stroke();
  }
  if (id === 'crystal') {   // glowing mushrooms around a still pool
    glow(g, 0, -40, 130, '#ff8af0', .42); shape(g, grad(g, 0, -8, 0, 16, '#b8fff6', '#3b8fe0'), q => q.ellipse(0, 6, 92, 15, 0, 0, TAU)); g.strokeStyle = '#ffffffb0'; g.lineWidth = 2; g.beginPath(); g.ellipse(-8, 3, 62, 7, 0, 3.4, 5.6); g.stroke();
    for (const [a, b, k, c, d] of [[-58, 2, .78, '#7af5ff', '#3a63e8'], [50, 0, 1.05, '#ff9af0', '#a02ed8'], [-8, -4, 1.5, '#ffd0fb', '#c33fe0'], [86, 6, .56, '#9affda', '#1f9fb8']]) { g.save(); g.translate(a, b); g.scale(k, k); shape(g, grad(g, -8, 0, 8, 0, '#fff4ff', '#b79af0'), q => { q.moveTo(-7, 4); q.quadraticCurveTo(-3, -30, -7, -52); q.lineTo(7, -52); q.quadraticCurveTo(4, -30, 8, 4); }); glow(g, 0, -52, 52, c, .6); shape(g, grad(g, 0, -86, 0, -46, c, d), q => { q.moveTo(-36, -50); q.quadraticCurveTo(-32, -88, 0, -88); q.quadraticCurveTo(32, -88, 36, -50); q.quadraticCurveTo(0, -38, -36, -50); }); g.fillStyle = '#ffffffc0'; for (const [m, n, o] of [[-16, -68, 5], [4, -76, 4], [18, -62, 5.500]]) { g.beginPath(); g.ellipse(m, n, o, o * .8, 0, 0, TAU); g.fill(); } g.restore(); }
  }
  if (id === 'sky') {   // a castle on a cloud, under a rainbow
    ['#ff7a8a', '#ffb45c', '#ffe66b', '#7ee29a', '#6cc7ff', '#b79aff'].forEach((c, i) => { g.strokeStyle = alpha(c, .62); g.lineWidth = 9; g.beginPath(); g.arc(-70, 40, 205 - i * 9, Math.PI * 1.03, Math.PI * 1.9); g.stroke(); });
    const tower = (a, b, t, roof) => { box(a - t / 2, -b, t, b + 6, grad(g, a - t / 2, 0, a + t / 2, 0, '#ffffff', '#b9c6f2')); poly(grad(g, a - t, 0, a + t, 0, roof, mix(roof, '#3a2a80', .5)), [a - t * .74, -b], [a, -b - t * 1.6], [a + t * .74, -b]); box(a - 3.500, -b + 12, 7, 14, '#4a63b8', 3.500); poly('#ffd057', [a, -b - t * 1.6 - 12], [a + 14, -b - t * 1.6 - 7], [a, -b - t * 1.6 - 2]); };
    tower(-46, 52, 24, '#ff8a6b'); tower(48, 58, 24, '#ff8a6b'); box(-44, -42, 88, 48, grad(g, 0, -42, 0, 6, '#ffffff', '#c3cff5')); g.fillStyle = '#ffffff'; for (let i = 0; i < 7; i++) g.fillRect(-44 + i * 13.2, -50, 8, 9); tower(0, 84, 30, '#8f6bff'); box(-11, -22, 22, 28, '#5a4a9c', 11); g.restore(); g.save(); for (const [a, b, c] of [[-.5, .1, .28], [.48, .11, .3], [0, .15, .4]]) cloud(g, x + a * s, y + b * s, c * s, '#dbe7ff');
  }
  if (id === 'dunes') {   // two pyramids, a palm pool and a lamplit tent
    for (const [a, b] of [[-20, 1], [58, .66]]) { poly(grad(g, a - 90 * b, 0, a, 0, '#ffd08a', '#e88a5c'), [a - 92 * b, 16], [a, -112 * b], [a + 12 * b, 16]); poly('#7c3466', [a, -112 * b], [a + 12 * b, 16], [a + 92 * b, 16]); poly('#fff0c0', [a - 13 * b, -96 * b], [a, -112 * b], [a + 2 * b, -96 * b]); }
    glow(g, 78, 10, 46, '#ffc05c', .8); poly(grad(g, 40, 0, 116, 0, '#fff0d0', '#d0604f'), [40, 30], [78, -20], [116, 30]); poly('#8a2f55', [66, 30], [78, -6], [90, 30]); poly('#ffd98a', [70, 30], [78, 4], [86, 30]); shape(g, '#7fe0ff', q => q.ellipse(-46, 30, 44, 8, 0, 0, TAU));
    for (const [a, b] of [[-78, 1], [-16, .8]]) { g.strokeStyle = '#6a3a2c'; g.lineWidth = 6 * b; g.beginPath(); g.moveTo(a, 30); g.quadraticCurveTo(a + 8, 4, a + 4, 30 - 56 * b); g.stroke(); g.strokeStyle = '#2f9a72'; g.lineWidth = 5 * b; g.beginPath(); for (const [p, q] of [[-28, 4], [-22, -14], [0, -20], [22, -14], [28, 4]]) { g.moveTo(a + 4, 30 - 56 * b); g.quadraticCurveTo(a + 4 + p * .6 * b, 30 - 56 * b + (q - 10) * b, a + 4 + p * b, 30 - 56 * b + q * b); } g.stroke(); }
  }
  if (id === 'frost') {   // a snowed-in cabin with its windows lit
    glow(g, 0, -20, 110, '#ffc46b', .5); box(26, -92, 16, 40, '#7a5668', 2); box(23, -97, 22, 9, '#ffffff', 4); box(-52, -44, 104, 52, grad(g, 0, -44, 0, 8, '#a86f4c', '#5c3440')); g.strokeStyle = '#3a203466'; g.lineWidth = 2.500; g.beginPath(); for (const q of [-32, -20, -8]) { g.moveTo(-52, q); g.lineTo(52, q); } g.stroke();
    poly('#6b4258', [-46, -44], [0, -86], [46, -44]); shape(g, grad(g, 0, -98, 0, -36, '#ffffff', '#bcdcf8'), q => { q.moveTo(-70, -38); q.quadraticCurveTo(-30, -70, 0, -100); q.quadraticCurveTo(30, -70, 70, -38); q.quadraticCurveTo(62, -28, 54, -36); q.quadraticCurveTo(26, -58, 0, -78); q.quadraticCurveTo(-26, -58, -54, -36); q.quadraticCurveTo(-62, -28, -70, -38); });
    for (const a of [-39, 17]) { box(a, -32, 22, 22, '#ffe08a', 3); g.strokeStyle = '#5c3440'; g.lineWidth = 3; g.strokeRect(a, -32, 22, 22); g.beginPath(); g.moveTo(a + 11, -32); g.lineTo(a + 11, -10); g.moveTo(a, -21); g.lineTo(a + 22, -21); g.stroke(); } box(-10, -30, 20, 38, '#3f2436', 4); shape(g, '#ffffff', q => { q.moveTo(-86, 14); q.quadraticCurveTo(-40, -8, 0, 4); q.quadraticCurveTo(44, -8, 86, 14); q.lineTo(86, 26); q.lineTo(-86, 26); });
  }
  g.restore();
}

/** The still picture. `framed` leaves the middle calm for text; panels get the plain view. */
export function paint(g, w, h, id, { framed = false } = {}) {
  const W = WORLDS[id] ?? WORLDS.jungle, R = rng(97 + id.length * 31), u = Math.min(h, w * .62), side = i => (i % 2 ? w - R() * w * .17 : R() * w * .17);
  g.fillStyle = grad(g, 0, 0, 0, h * (framed ? 1 : .82), ...W.sky); g.fillRect(0, 0, w, h);
  const [sx, sy, sc] = W.sun;
  if (id === 'dunes' || id === 'frost') stars(g, w, h, framed ? 190 : 60, R);
  glow(g, sx * w, sy * h, u * .75, sc, id === 'crystal' ? .75 : .8);
  if (id === 'dunes' || id === 'frost') { const r = u * .085; g.fillStyle = sc; g.beginPath(); g.arc(sx * w, sy * h, r, 0, TAU); g.fill(); g.fillStyle = alpha(W.sky[1], .28); for (const [x, y, k] of [[-.3, -.2, .24], [.3, .25, .3], [.1, -.45, .15]]) { g.beginPath(); g.arc(sx * w + x * r, sy * h + y * r, k * r, 0, TAU); g.fill(); } }
  const mist = (y, k) => { g.fillStyle = grad(g, 0, y - h * .16, 0, y + h * .14, alpha(W.sky[3], 0), alpha(W.sky[3], k), alpha(W.sky[3], 0)); g.fillRect(0, y - h * .16, w, h * .3); };
  if (id === 'jungle') {
    ridge(g, w, h, h * .56, h * .22, 7, grad(g, 0, h * .3, 0, h * .7, mix(W.far, '#fff6c0', .4), W.far), R); mist(h * .56, .55);
    for (let i = 0; i < 17; i++) { const x = w * (i + R() * .7) / 16, r = u * (.07 + R() * .05), y = h * .6 - R() * h * .07; g.fillStyle = mix(W.mid, '#02201a', .35); g.fillRect(x - r * .1, y, r * .2, h * .3); crown(g, x, y, r, mix(W.mid, W.far, .45), '#eaffa0', R); }
    mist(h * .7, .35); landmark(g, w, h, id, framed); for (let i = 0; i < 13; i++) crown(g, w * (i + R() * .6) / 12, h * .82 + R() * h * .05, u * (.11 + R() * .05), W.mid, '#b6f58a', R);
    for (let i = 0; i < 9; i++) frond(g, w * i / 8, h * 1.03, u * (.2 + R() * .12), -1.57 + (R() - .5) * 1.5, W.near, '#4fd08a');
  }
  if (id === 'reef') {
    for (let i = 0; i < 4; i++) { if (i === 3) landmark(g, w, h, id, framed); ridge(g, w, h, h * (.6 + i * .1), h * .16, 6 + i, mix(W.far, W.near, i / 3), R); }
  }
  if (id === 'crystal') {
    ridge(g, w, h, h * .66, h * .2, 9, W.far, R, true); mist(h * .62, .4); ridge(g, w, h, h * .8, h * .14, 8, W.mid, R, true);
    for (let i = 0; i < 12; i++) { const x = w * (i + R()) / 12, l = u * (.1 + R() * .2) * (framed ? .5 + Math.abs(x / w - .5) * 1.8 : .8); shape(g, grad(g, 0, 0, 0, l, W.near, W.mid), q => { q.moveTo(x - l * .3, -2); q.lineTo(x + l * .05, l); q.lineTo(x + l * .34, -2); }); }
  }
  if (id === 'sky') {
    for (let i = 0; i < 6; i++) cloud(g, w * R(), h * (.3 + R() * .36), u * (.1 + R() * .1), '#b9d6ff'); landmark(g, w, h, id, framed); isle(g, w * (framed ? .1 : .16), h * (framed ? .4 : .42), u * .13, R); if (!framed) isle(g, w * .88, h * .3, u * .1, R); if (framed) { isle(g, w * .82, h * .66, u * .1, R); isle(g, w * .17, h * .72, u * .09, R); }
    for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) cloud(g, w * (i + R()) / 8.5, h * (.84 + k * .07), u * (.13 + R() * .08), ['#a5c4fb', '#c4d9ff', '#ffe6da'][k]);
  }
  if (id === 'dunes') {
    ridge(g, w, h, h * .6, h * .12, 8, grad(g, 0, h * .45, 0, h * .7, '#ff9a72', W.far), R, true); mist(h * .62, .5); landmark(g, w, h, id, framed);
    for (let k = 0; k < 4; k++) { const y = h * ((k ? .68 : .72) + k * .1), f = k * 1.7, c = mix(W.mid, W.near, k / 3); g.fillStyle = grad(g, 0, y - h * .08, 0, y + h * .2, mix(c, '#ffe0a0', .55), c, mix(c, '#1a0830', .3)); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 12) g.lineTo(x, y - Math.abs(Math.sin(x / w * (2.6 + k * .5) + f)) ** .8 * h * .09); g.lineTo(w, h); g.fill(); }
  }
  if (id === 'frost') {
    for (let i = 0; i < 6; i++) peak(g, w * (i + .3 + R() * .4) / 6, h * .72, u * (.24 + R() * .1), h * (.3 + R() * .18), W.far, R); mist(h * .68, .5);
    for (let i = 0; i < 4; i++) peak(g, w * [.02, .3, .72, .98][i], h * .86, u * .3, h * (.3 + R() * .12), W.mid, R);
  }
  if (id === 'crystal' || id === 'frost') landmark(g, w, h, id, framed);
  if (!framed) near(g, w, h, id, false);
  if (framed) {   // deepen toward the middle and floor, so glass and white text stay readable
    const l = g.createRadialGradient(w / 2, h * .52, 0, w / 2, h * .52, Math.max(w, h) * .62); const d = mix(W.deep, W.c, .45); l.addColorStop(0, alpha(d, .62)); l.addColorStop(.45, alpha(d, .4)); l.addColorStop(.85, alpha(d, 0)); g.fillStyle = l; g.fillRect(0, 0, w, h);
  }
}
const stills = new Map();
/** A picture for a team panel, shared by every panel of about the same shape. */
export function still(id, w, h) { const k = `${id}${w}x${h}`; if (!stills.has(k)) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h, id); if (stills.size > 14) stills.delete(stills.keys().next().value); stills.set(k, c.toDataURL('image/webp', .86)); } return stills.get(k); }

/* ---------- the moving page background ---------- */
const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
/** One long soft bank of mist, drawn once, whose two ends meet. */
function fogOf(id) {
  const c = document.createElement('canvas'), R = rng(23 + id.length * 13), g = c.getContext('2d'), col = { jungle: '#d9ffe6', reef: '#8fe4ff', crystal: '#e6a8ff', sky: '#ffffff', dunes: '#ffc79a', frost: '#e4f6ff' }[id]; c.width = 640; c.height = 120;
  for (let i = 0; i < 26; i++) { const x = R() * 640, r = 34 + R() * 26, y = 60 + (R() - .5) * 14; for (const o of [-640, 0, 640]) if (x + o > -r && x + o < 640 + r) glow(g, x + o, y, r, col, .13); }
  return c;
}
class Sky {
  id = null; #slow = 0; #last = 0; #prev = 0; #beat = 16; #beats = 0; bits = []; beasts = []; pop = [];
  constructor() {
    this.c = document.createElement('canvas'); this.c.className = 'world'; this.c.setAttribute('aria-hidden', 'true'); document.body.prepend(this.c); this.g = this.c.getContext('2d', { alpha: false });
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => this.size(), 120); }); this.px = 0; this.py = 0;
    addEventListener('pointermove', e => { this.tx = e.clientX / innerWidth - .5; this.ty = e.clientY / innerHeight - .5; }, { passive: true }); this.tx = this.ty = 0;
    addEventListener('pointerdown', e => { if (calm() || this.pop.length > 5) return; this.pop.push({ x: e.clientX / innerWidth, y: e.clientY / innerHeight, t: 0 }); }, { passive: true });   // the world answers a touch
  }
  size() { const k = Math.min(1, 1280 / innerWidth); this.w = this.c.width = Math.max(2, Math.round(innerWidth * k)); this.h = this.c.height = Math.max(2, Math.round(innerHeight * k)); if (this.id) { this.build(this.id); this.seed(); this.frame(performance.now(), true); } }
  /* a slow device gets the foreground painted into the still picture, and no moving mist or weather */
  build(id) { this.back = this.render(id); this.front = this.render(id, true); this.fog = fogOf(id); if (document.documentElement.classList.contains('lite')) { this.back.getContext('2d').drawImage(this.front, 0, 0); this.front = null; } }
  render(id, front) { const c = document.createElement('canvas'); c.width = Math.round(this.w * 1.04); c.height = Math.round(this.h * 1.04); front ? near(c.getContext('2d'), c.width, c.height, id, true) : paint(c.getContext('2d'), c.width, c.height, id, { framed: true }); return c; }
  set(id) {
    if (!WORLDS[id] || id === this.id) return; if (!this.w) this.size();
    this.old = this.back; this.fade = this.old ? 1 : 0; this.id = id; this.build(id); this.seed();
    const W = WORLDS[id], s = document.documentElement.style; s.setProperty('--a', W.a); s.setProperty('--b', W.b); s.setProperty('--c', W.c); s.setProperty('--deep', W.deep); s.setProperty('--tint', `${mix(W.deep, W.c, .3)}b3`); s.setProperty('--tint2', `${mix(W.deep, W.c, .34)}f0`); s.setProperty('--liq1', W.liquid[0]); s.setProperty('--liq2', W.liquid[1]); document.documentElement.dataset.world = id;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', W.deep);
    this.frame(performance.now(), true); this.run();
  }
  seed() { const n = document.documentElement.classList.contains('lite') ? 14 : 38; this.bits = Array.from({ length: n }, () => this.bit(true)); this.beasts = Array.from({ length: 3 }, (_, i) => ({ t: i / 3 + Math.random() * .2, y: .12 + Math.random() * .34, s: .7 + Math.random() * .7, d: i % 2 ? 1 : -1, v: .018 + Math.random() * .014 })); }
  bit(any) { const up = ['bubble', 'spark', 'fire'].includes(WORLDS[this.id].floats), z = .35 + Math.random() * .9; return { x: Math.random() * 1.1 - .05, y: any ? Math.random() : up ? 1.06 : -.06, z, p: Math.random() * TAU, v: (up ? -1 : 1) * (.02 + .035 * z) }; }
  lighten() { document.documentElement.classList.add('lite'); this.#slow = 0; this.build(this.id); this.seed(); }
  run() { if (this.on) return; this.on = true; const step = t => { requestAnimationFrame(step); const d = t - this.#prev; this.#prev = t; if (document.hidden || calm()) return; const lite = document.documentElement.classList.contains('lite');
    /* the whole screen is timed too: when the device cannot keep up, the scenery gives way first, then the glass becomes simpler */
    if (d > 0 && d < 250) { this.#beat = this.#beat * .97 + d * .03; if (++this.#beats > 110 && this.#beat > 40 && !lite && !document.documentElement.dataset.quality) this.lighten(); }
    const gap = lite ? 62 : this.#beat > 26 ? 48 : this.#slow < 6 ? 15 : 32; if (t - this.#last < gap) return; this.frame(t); }; requestAnimationFrame(step); }
  frame(t, still) {
    if (!this.back) return; const began = performance.now(), dt = Math.min(.1, (t - this.#last) / 1000 || .03); this.#last = t; const { g, w, h } = this, W = WORLDS[this.id], s = t / 1000, u = Math.min(w, h);
    this.px += (this.tx - this.px) * .05; this.py += (this.ty - this.py) * .05; const ox = -w * .02 - this.px * w * .018 + Math.sin(s * .13) * w * .004, oy = -h * .02 - this.py * h * .018;
    g.globalAlpha = 1; g.drawImage(this.back, ox, oy); if (this.fade > 0 && this.old) { g.globalAlpha = this.fade; g.drawImage(this.old, ox, oy, this.back.width, this.back.height); this.fade -= dt * 1.4; if (this.fade <= 0) this.old = null; g.globalAlpha = 1; }
    /* light */
    const cx = W.sun[0] * w - this.px * 30, cy = W.sun[1] * h; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy); const far = Math.hypot(w, h), l = this.rayFill?.id === this.id && this.rayFill.w === w ? this.rayFill.f : (() => { const q = g.createRadialGradient(0, 0, u * .05, 0, 0, far * .85); q.addColorStop(0, alpha(W.ray, 0)); q.addColorStop(.12, alpha(W.ray, .17)); q.addColorStop(.5, alpha(W.ray, .07)); q.addColorStop(1, alpha(W.ray, 0)); this.rayFill = { id: this.id, w, f: q }; return q; })(); g.fillStyle = l;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + s * .025, b = .07 + .035 * Math.sin(s * .4 + i * 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - b) * far, Math.sin(a - b) * far); g.lineTo(Math.cos(a + b) * far, Math.sin(a + b) * far); g.fill(); } g.restore(); if (this.id !== 'crystal') { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, cx, cy, u * (.3 + .012 * Math.sin(s * .9)), W.sun[2], .5); g.restore(); }
    const rich = !document.documentElement.classList.contains('lite'); if (rich) { this.sights(g, w, h, u, s, ox, oy); this.company(g, w, h, u, s); } this.life(g, w, h, u, W, s, dt); if (this.front) this.haze(g, w, h, s, .62, .2, 9, .55);
    if (this.front) g.globalAlpha = 1 - Math.max(0, this.fade ?? 0); this.front && this.sway(g, w, h, s, ox - this.px * w * .03, oy - this.py * h * .02 + h * .004); g.globalAlpha = 1;
    if (rich && this.front) { this.haze(g, w, h, s, .8, .24, -15, .5); this.weather(g, w, h, u, s); } this.drift(g, w, h, u, W, s, dt); this.water(g, w, h, W, s); this.touches(g, w, h, u, W, dt);
    /* a page that cannot keep up gives up detail, once, before it gives up smoothness */
    if (!still && !document.documentElement.dataset.quality) { this.#slow = this.#slow * .96 + (performance.now() - began) * .04; if (this.#slow > 15) this.lighten(); }
  }
  life(g, w, h, u, W, s, dt) {
    if (W.beast === 'aurora') { g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) { const c = ['#4dffc3', '#8a7bff', '#48d8ff'][k], y = h * (.16 + k * .07); g.fillStyle = grad(g, 0, y - h * .15, 0, y + h * .1, alpha(c, 0), alpha(c, .3), alpha(c, 0)); g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(w * i / 24, y - h * .13 + Math.sin(i * .5 + s * .35 + k * 2) * h * .06); for (let i = 24; i >= 0; i--) g.lineTo(w * i / 24, y + h * .08 + Math.sin(i * .42 + s * .28 + k) * h * .05); g.fill(); } g.restore(); return; }
    for (const b of this.beasts) {
      b.t += b.v * dt * (W.beast === 'comet' ? 9 : 1); if (b.t > 1.2) { b.t = -.2 - (W.beast === 'comet' ? Math.random() * 3 : 0); b.y = .1 + Math.random() * .34; } const x = (b.d > 0 ? b.t : 1 - b.t) * w, y = b.y * h + Math.sin(s + b.v * 900) * h * .012, k = u * .001 * b.s;
      g.save(); g.translate(x, y); g.scale(b.d * k, k);
      if (W.beast === 'bird') for (let i = 0; i < 4; i++) { const f = Math.sin(s * 7 + i) * 13; g.save(); g.translate(-i * 44, (i % 2) * 24 - 10); g.scale(.8, .8); shape(g, ['#ff5f5f', '#ffc940', '#3fb6ff', '#ff8a3d'][i], q => { q.ellipse(0, 0, 21, 8, 0, 0, TAU); q.moveTo(-16, 0); q.lineTo(-50, -7); q.lineTo(-48, 6); }); shape(g, ['#ffd057', '#38c172', '#ffe08a', '#c93f8a'][i], q => { q.moveTo(8, -2); q.quadraticCurveTo(-8, -14 - f, -30, -20 - f * 2); q.quadraticCurveTo(-18, -2, -10, 3); }); shape(g, '#2a2140', q => { q.moveTo(19, -4); q.lineTo(31, 1); q.lineTo(19, 4); }); g.restore(); }
      if (W.beast === 'fish') for (let i = 0; i < 6; i++) { const wag = Math.sin(s * 8 + i) * 6; g.save(); g.translate(-(i % 3) * 58 - (i > 2 ? 28 : 0), i > 2 ? 40 : Math.sin(i) * 14); shape(g, ['#ffb13d', '#ff6fae', '#ffe36b'][i % 3], q => { q.ellipse(0, 0, 25, 14, 0, 0, TAU); q.moveTo(-20, 0); q.lineTo(-40, -13 + wag); q.lineTo(-40, 13 + wag); }); shape(g, '#ffffffb0', q => q.ellipse(3, 0, 4, 13, 0, 0, TAU)); shape(g, '#1a1240', q => q.arc(14, -3, 3, 0, TAU)); g.restore(); }
      if (W.beast === 'balloon') { g.scale(b.d, 1); for (let i = 0; i < 7; i++) shape(g, ['#ff5f86', '#ffd057', '#ffffff', '#4fc3ff'][i % 4], q => { const a = -62 + i * 17.7; q.moveTo(0, -84); q.bezierCurveTo(a * 1.35, -76, a * 1.3, -8, a * .3, 36); q.lineTo((a + 17.7) * .3, 36); q.bezierCurveTo((a + 17.7) * 1.3, -8, (a + 17.7) * 1.35, -76, 0, -84); }); g.strokeStyle = '#6d4a3c'; g.lineWidth = 2; g.beginPath(); g.moveTo(-14, 36); g.lineTo(-9, 58); g.moveTo(14, 36); g.lineTo(9, 58); g.stroke(); shape(g, '#9a5f3c', q => q.roundRect(-12, 56, 24, 18, 5)); }
      if (W.beast === 'comet') { g.rotate(.5); g.globalCompositeOperation = 'lighter'; g.fillStyle = grad(g, -190, 0, 8, 0, '#ffd9a000', '#fff3d0'); g.beginPath(); g.moveTo(-190, 0); g.lineTo(0, -4); g.arc(0, 0, 4, -1.57, 1.57); g.fill(); glow(g, 0, 0, 34, '#fff0c0', .9); }
      if (W.beast === 'wisp') { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) glow(g, -i * 26, Math.sin(s * 2 + i) * 18, 60 - i * 8, i % 2 ? '#ff9ae8' : '#8af5ff', .55 - i * .09); }
      g.restore();
    }
  }
  drift(g, w, h, u, W, s, dt) {
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i]; b.y += b.v * dt * 1.2; if (b.y > 1.08 || b.y < -.08) { this.bits[i] = this.bit(); continue; } const x = (b.x + Math.sin(s * .6 + b.p) * .012) * w - this.px * 34 * b.z, y = b.y * h, r = u * .008 * b.z;
      switch (W.floats) {
        case 'bubble': g.strokeStyle = alpha('#d9fbff', .55); g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r * 1.7, 0, TAU); g.stroke(); g.fillStyle = '#ffffffc0'; g.beginPath(); g.arc(x - r * .6, y - r * .6, r * .4, 0, TAU); g.fill(); break;
        case 'leaf': g.save(); g.translate(x, y); g.rotate(b.p + s * .7 * b.z); g.fillStyle = ['#c9f56b', '#ffd057', '#5fe09a'][i % 3]; g.beginPath(); g.moveTo(-r * 2, 0); g.quadraticCurveTo(0, -r * 1.6, r * 2, 0); g.quadraticCurveTo(0, r * 1.6, -r * 2, 0); g.fill(); g.restore(); break;
        case 'snow': g.fillStyle = alpha('#ffffff', .4 + b.z * .4); g.beginPath(); g.arc(x, y, r * .75, 0, TAU); g.fill(); break;
        case 'puff': g.fillStyle = alpha('#ffffff', .5); g.beginPath(); g.ellipse(x, y, r * 1.1, r * .5, b.p + s * .4, 0, TAU); g.fill(); break;
        default: { const k = .45 + .55 * Math.sin(s * 2.2 + b.p * 3); g.save(); g.globalCompositeOperation = 'lighter'; glow(g, x, y, r * 3.4, W.floats === 'fire' ? '#ffb45c' : i % 2 ? '#9affff' : '#ffb0f5', .75 * Math.max(.1, k)); g.restore(); }
      }
    }
  }
  /* plants in front bend in the wind: held at the edge of the picture, freest toward the middle */
  sway(g, w, h, s, x, y) { const f = this.front, n = 20, k = f.height / n, gust = 1 + .7 * Math.sin(s * .23), deep = this.id === 'reef' ? 1.7 : 1; for (let i = 0; i < n; i++) { const c = (i + .5) / n, free = 1 - Math.abs(2 * c - 1), sx = (Math.sin(s * 1.15 + c * 5) + .4 * Math.sin(s * 2.3 + c * 9)) * free * w * .0062 * gust * deep; g.drawImage(f, 0, i * k, f.width, k + 1, x + sx, y + i * k, f.width, k + 1); } }
  /* a ring of light and little sparks where a finger lands */
  touches(g, w, h, u, W, dt) { if (!this.pop.length) return; g.save(); g.globalCompositeOperation = 'lighter'; for (const p of this.pop) { p.t += dt * 1.25; const x = p.x * w, y = p.y * h, f = Math.min(1, p.t), a = 1 - f, r = u * (.02 + .13 * (1 - a * a)); g.globalAlpha = a; g.strokeStyle = W.b; g.lineWidth = u * .006 * a + .5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); for (let i = 0; i < 9; i++) { const q = i / 9 * TAU + p.x * 9; glow(g, x + Math.cos(q) * r * 1.15, y + Math.sin(q) * r * 1.15 + f * f * u * .04, u * .022 * a + 1, i % 2 ? W.a : W.b, .9); } } g.restore(); this.pop = this.pop.filter(p => p.t < 1); }
  /* neighbors that come by now and then, each in its own world */
  company(g, w, h, u, s) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; const id = this.id;
    if (id === 'jungle') for (let i = 0; i < 5; i++) { const x = w * (.5 + .46 * Math.sin(s * .07 * (1 + i * .13) + i * 2.1)), y = h * (.56 + .16 * Math.sin(s * .19 + i * 1.7) + .02 * Math.sin(s * 2.3 + i)), z = u * (.012 + i % 3 * .003), f = .25 + .75 * Math.abs(Math.sin(s * 8 + i * 2)); g.save(); g.translate(x, y); g.rotate(Math.sin(s * .5 + i) * .5); for (const d of [-1, 1]) { g.save(); g.scale(d * f, 1); shape(g, ['#ff8a3d', '#4fc8ff', '#ff6fc0', '#ffe05c', '#a58bff'][i], q => { q.ellipse(z * .8, -z * .45, z * .9, z * .7, .5, 0, TAU); q.ellipse(z * .6, z * .5, z * .6, z * .5, -.4, 0, TAU); }); shape(g, '#ffffffb0', q => q.arc(z * 1.05, -z * .5, z * .2, 0, TAU)); g.restore(); } shape(g, '#2a2140', q => q.ellipse(0, 0, z * .15, z * .85, 0, 0, TAU)); g.restore(); }
    if (id === 'reef') { const f = (s * .016) % 1.5, x = w * (1.15 - f * 1.3), y = h * (.3 + .05 * Math.sin(s * .4)), z = u * .075, fl = Math.sin(s * 1.7); if (f < 1.12) { g.translate(x, y); g.rotate(.06 * Math.sin(s * .6)); shape(g, '#0b3f86c0', q => { q.moveTo(-z, 0); q.quadraticCurveTo(-z * .3, -z * .32, z * .1, -z * (.95 + .35 * fl)); q.quadraticCurveTo(z * .35, -z * .2, z * .8, 0); q.quadraticCurveTo(z * .35, z * .2, z * .1, z * (.72 - .3 * fl)); q.quadraticCurveTo(-z * .3, z * .24, -z, 0); }); g.strokeStyle = '#0b3f86c0'; g.lineWidth = z * .05; g.beginPath(); g.moveTo(z * .75, 0); g.quadraticCurveTo(z * 1.4, z * .12 * fl, z * 1.9, z * .1); g.stroke(); shape(g, '#bff2ff50', q => q.ellipse(-z * .25, -z * .06, z * .4, z * .1, -.1, 0, TAU)); } }
    if (id === 'crystal') for (let i = 0; i < 6; i++) { const x = w * ((i * .17 + .08) % 1), y = h * (.24 + .3 * ((i * .37) % 1)) + Math.sin(s * .7 + i * 2) * u * .02, z = u * (.016 + i % 3 * .006), t = Math.cos(s * .8 + i); g.save(); g.translate(x, y); g.rotate(Math.sin(s * .3 + i) * .25); shape(g, i % 2 ? '#8af5ffb0' : '#ff9ae8b0', q => { q.moveTo(0, -z * 1.7); q.lineTo(z * .8, 0); q.lineTo(0, z * 1.7); q.lineTo(-z * .8, 0); }); shape(g, '#ffffff90', q => { q.moveTo(0, -z * 1.7); q.lineTo(z * .8 * t, 0); q.lineTo(0, z * 1.7); }); g.restore(); }
    if (id === 'sky' || id === 'frost') { const f = (s * .021 + .2) % 1.5, X = w * (-.1 + f * 1.2), Y = h * (.2 - f * .07); if (f < 1.05) { g.strokeStyle = id === 'sky' ? '#ffffffe0' : '#0f2f5ed0'; g.lineWidth = u * .0042; for (let i = 0; i < 7; i++) { const side = i % 2 ? 1 : -1, r = Math.ceil(i / 2), x = X - r * u * .034, y = Y + side * r * u * .02, a = Math.sin(s * 5 - r * .7) * u * .009, z = u * .015; g.beginPath(); g.moveTo(x - z, y - a); g.quadraticCurveTo(x - z * .4, y - z * .35, x, y); g.quadraticCurveTo(x + z * .4, y - z * .35, x + z, y - a); g.stroke(); } } if (id === 'sky') { const r = Math.max(0, Math.sin(s * .09)) * .34; if (r > .02) { g.lineWidth = u * .013; ['#ff6f7f', '#ffb35c', '#fff08a', '#7fe8a0', '#6fc0ff', '#b79bff'].forEach((c, i) => { g.globalAlpha = r; g.strokeStyle = c; g.beginPath(); g.arc(w * .62, h * .95, u * (.78 - i * .013), Math.PI * 1.04, Math.PI * 1.96); g.stroke(); }); } } }
    if (id === 'dunes') { const f = (s * .008 + .1) % 1.25; g.fillStyle = g.strokeStyle = '#3a1240'; for (let i = 0; i < 4; i++) { const x = w * (f * 1.15 - .08) - i * u * .075, z = u * .026, y = h * .665 + Math.sin(x / w * 7) * h * .012 + Math.abs(Math.sin(s * 2.2 + i)) * -z * .06; g.save(); g.translate(x, y); g.lineWidth = z * .16; g.beginPath(); for (let j = 0; j < 4; j++) { const lx = -z * .6 + j * z * .4, st = Math.sin(s * 2.2 + j * 1.6 + i) * z * .22; g.moveTo(lx, 0); g.lineTo(lx + st, z * .95); } g.stroke(); shape(g, '#3a1240', q => { q.moveTo(-z * .85, z * .1); q.quadraticCurveTo(-z * .75, -z * .5, -z * .45, -z * .4); q.quadraticCurveTo(-z * .2, -z * 1.15, z * .1, -z * .4); q.quadraticCurveTo(z * .6, -z * .45, z * .75, -z * .1); q.quadraticCurveTo(z * .7, z * .22, -z * .85, z * .1); }); g.lineWidth = z * .2; g.beginPath(); g.moveTo(z * .7, -z * .1); g.quadraticCurveTo(z * 1.05, -z * .1, z * 1.08, -z * .8); g.lineTo(z * 1.4, -z * .74); g.stroke(); g.restore(); } }
    g.restore();
  }
  /* two banks of mist slide past each other */
  haze(g, w, h, s, at, tall, speed, a) { const W2 = w * 1.6, x = ((s * speed) % W2 + W2) % W2; g.globalAlpha = a; for (const o of [x - W2, x]) g.drawImage(this.fog, o, h * (at - tall / 2), W2, h * tall); g.globalAlpha = 1; }
  /* the landmark is alive too: falling water, smoke, lamplight, a glowing pool */
  sights(g, w, h, u, s, ox, oy) {
    const { x: X, y: Y, s: S } = sight(this.id, this.back.width, this.back.height, true), k = S / 100; g.save(); g.translate(X + ox, Y + oy); g.scale(k, k);
    if (this.id === 'jungle') { g.strokeStyle = '#ffffffd0'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const f = (s * .55 + i * .37) % 1, x = -34 + i * 4.300, spread = 1 + f * .5; g.lineWidth = 1.6; g.globalAlpha = Math.sin(f * Math.PI) * .85; g.beginPath(); g.moveTo(-17 + (x + 17) * spread, -122 + f * 128); g.lineTo(-17 + (x + 17) * (spread + .07), -100 + f * 128); g.stroke(); } g.globalAlpha = .5 + .14 * Math.sin(s * 3); glow(g, -16, 16, 56 + 6 * Math.sin(s * 2), '#f2ffff', .8); }
    if (this.id === 'reef') { g.globalAlpha = .55 + .3 * Math.sin(s * 1.3); for (const a of [-44, 20]) glow(g, a, -18, 22, '#ffe08a', .7); }
    if (this.id === 'crystal') { g.globalCompositeOperation = 'lighter'; [[-58, -40, 60, '#4fe8ff'], [50, -54, 72, '#ff6fe8'], [-8, -80, 96, '#d86bff']].forEach(([a, b, c, d], i) => { g.globalAlpha = .28 + .24 * Math.sin(s * 1.1 + i * 2); glow(g, a, b, c, d, .8); }); }
    if (this.id === 'dunes') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 + .16 * Math.sin(s * 5) + .1 * Math.sin(s * 8.300); glow(g, 78, 14, 48, '#ffb04a', .8); }
    if (this.id === 'frost') { for (let i = 0; i < 6; i++) { const f = (s * .12 + i / 6) % 1; g.globalAlpha = Math.sin(f * Math.PI) * .24; g.fillStyle = '#e8f2ff'; g.beginPath(); g.arc(34 + Math.sin(f * 5 + i) * 7 + f * 26, -100 - f * 96, 6 + f * 17, 0, TAU); g.fill(); } g.globalCompositeOperation = 'lighter'; g.globalAlpha = .4 + .1 * Math.sin(s * 4); glow(g, -28, -20, 34, '#ffb84a', .7); glow(g, 28, -20, 34, '#ffb84a', .7); }
    g.restore();
  }
  /* it comes and goes: a sun shower, light through water, falling sparks, passing clouds, blown sand, snow on the wind */
  weather(g, w, h, u, s) {
    const id = this.id, come = Math.max(0, Math.min(1, .5 + .95 * Math.sin(s * .11 + 1))); g.save();
    if (id === 'jungle') { g.strokeStyle = '#d8fff6'; g.lineWidth = Math.max(1, u * .0016); g.globalAlpha = .34 * come; g.beginPath(); for (let i = 0; i < 70; i++) { const y = ((i * .137 + s * (1.05 + i % 5 * .07)) % 1.1 - .05) * h, x = ((i * .618) % 1) * w * 1.1 - y * .1; g.moveTo(x, y); g.lineTo(x - u * .006, y + u * .045); } g.stroke(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { g.globalAlpha = Math.max(0, Math.sin(s * 1.4 + i * 1.9)) * .9; glow(g, w * ((i * .381 + Math.sin(s * .11 + i) * .03) % 1), h * (.58 + .3 * ((i * .27) % 1)) + Math.sin(s * .7 + i) * u * .02, u * .016, '#f4ff8a', 1); } }
    if (id === 'reef') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#c8fbff'; for (let k = 0; k < 5; k++) { g.globalAlpha = .1; g.lineWidth = u * (.004 + k * .0012); g.beginPath(); for (let i = 0; i <= 30; i++) { const x = w * i / 30, y = h * (.03 + k * .036) + Math.sin(i * .9 + s * .8 + k * 2) * h * .014 + Math.sin(i * .37 - s * .5 + k) * h * .012; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 3; i++) { const f = (s * .012 + i * .37) % 1, x = w * [.07, .94, .16][i] + Math.sin(s * .3 + i) * w * .012, y = h * (1.05 - f * 1.2), r = u * [.034, .028, .022][i], b = 1 + .12 * Math.sin(s * 2 + i); g.globalAlpha = .8; g.strokeStyle = ['#ffb8e8', '#c9b8ff', '#aef2ff'][i]; g.lineWidth = r * .09; g.beginPath(); for (let j = -2; j <= 2; j++) { g.moveTo(x + j * r * .34, y); g.quadraticCurveTo(x + j * r * .5 + Math.sin(s * 2 + j) * r * .3, y + r, x + j * r * .4 + Math.sin(s * 1.6 + j) * r * .4, y + r * 2.200); } g.stroke(); shape(g, grad(g, 0, y - r, 0, y + r * .2, '#ffffffd0', `${g.strokeStyle}90`), q => { q.moveTo(x - r * b, y); q.bezierCurveTo(x - r * b, y - r * 1.3, x + r * b, y - r * 1.3, x + r * b, y); q.quadraticCurveTo(x, y + r * .28, x - r * b, y); }); } }
    if (id === 'crystal') { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const f = (s * .16 + i * .23) % 1, x = w * ((i * .381 + .04) % 1), y = f * f * h * 1.02; g.globalAlpha = Math.sin(f * Math.PI) * .9; glow(g, x, y, u * .015, '#a8f6ff', 1); g.fillStyle = '#e8ffff'; g.fillRect(x - 1, y - u * .03 * f, 2, u * .03 * f); } const a = Math.sin(s * .16) * .6; g.translate(w / 2, -h * .2); g.rotate(a); g.globalAlpha = .3; g.fillStyle = grad(g, 0, 0, 0, h * 1.4, '#ffd0ff80', '#ffd0ff00'); g.beginPath(); g.moveTo(-u * .02, 0); g.lineTo(u * .02, 0); g.lineTo(u * .22, h * 1.4); g.lineTo(-u * .22, h * 1.4); g.fill(); }
    if (id === 'sky') { this.puff ??= (() => { const c = document.createElement('canvas'); c.width = 360; c.height = 180; cloud(c.getContext('2d'), 180, 118, 96, '#cfe0ff'); return c; })(); for (let i = 0; i < 4; i++) { const k = .5 + i * .16, W2 = u * .42 * k, x = ((s * (7 + i * 4) + i * w * .33) % (w + W2 * 2)) - W2; g.globalAlpha = .55; g.drawImage(this.puff, x, h * [.08, .22, .6, .73][i], W2, W2 / 2); } }
    if (id === 'dunes') { g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const f = (s * (.16 + i % 4 * .04) + i * .071) % 1, y = h * (.72 + .24 * ((i * .37) % 1)) + Math.sin(f * 9 + i) * h * .012; g.globalAlpha = Math.sin(f * Math.PI) * .5 * (.35 + come * .65); g.strokeStyle = i % 2 ? '#ffe0ac' : '#ffb98a'; g.lineWidth = u * .0024; g.beginPath(); g.moveTo(f * w * 1.1 - w * .05, y); g.lineTo(f * w * 1.1 - w * .05 + u * (.05 + .05 * come), y - u * .004); g.stroke(); } g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { g.globalAlpha = Math.max(0, Math.sin(s * 1.1 + i * 2.300)); glow(g, w * ((i * .618) % 1), h * (.05 + .4 * ((i * .33) % 1)), u * .012, '#ffffff', 1); } }
    if (id === 'frost') { g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = u * .0026; for (let i = 0; i < 44; i++) { const f = (s * (.12 + come * .13 + i % 5 * .02) + i * .089) % 1, y = ((i * .23) % 1) * h * .95 + f * h * .22; g.globalAlpha = Math.sin(f * Math.PI) * (.16 + .5 * come); g.beginPath(); g.moveTo(w * (1.05 - f * 1.1), y); g.lineTo(w * (1.05 - f * 1.1) + u * .012 * (1 + come * 2), y - u * .006); g.stroke(); } }
    g.restore();
  }
  /* the liquid along the bottom, with a bright waterline: the family mark of these games */
  water(g, w, h, W, s) {
    const wave = (x, k) => h - h * .052 - k * h * .014 + Math.sin(x / w * 9 + s * (.9 - k * .3) + k * 2) * h * .009 + Math.sin(x / w * 21 - s * 1.3 + k) * h * .004;
    for (let k = 1; k >= 0; k--) { g.fillStyle = grad(g, 0, h * .92, 0, h, alpha(W.liquid[0], k ? .3 : .62), alpha(W.liquid[1], k ? .4 : .92)); g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 48; i++) g.lineTo(w * i / 48, wave(w * i / 48, k)); g.lineTo(w, h); g.fill(); if (!k) { g.strokeStyle = alpha(mix(W.liquid[0], '#ffffff', .55), .95); g.lineWidth = Math.max(1.5, h * .0032); g.beginPath(); for (let i = 0; i <= 48; i++) g.lineTo(w * i / 48, wave(w * i / 48, 0)); g.stroke(); } }
  }
}
let sky; export function setWorld(id) { sky ??= new Sky(); sky.set(id); }
