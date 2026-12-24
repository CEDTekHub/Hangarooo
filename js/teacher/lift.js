/**
 * Pages as pictures: finds the photos and drawings on a page and lifts them out, and reads the words of a scan or a photo of a worksheet.
 * Everything happens in this browser; the reader (Tesseract) is loaded from this site only when a page needs it.
 */
import { shrink } from './media.js';
import { PIC, BOUND } from './quiz.js';
const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** Everything on the page that is neither paper, text nor a ruled line. `boxes`: [{x, y, w, h}] of the text, in page pixels. */
export function regions(page, boxes) {
  const W = 360, k = W / page.width, H = Math.max(8, Math.round(page.height * k)), c = make(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(page, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H), tally = {};
  for (let i = 0; i < d.length; i += 4) { const q = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4; tally[q] = (tally[q] ?? 0) + 1; } const top = +Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0], bg = [(top >> 8) * 16 + 8, (top >> 4 & 15) * 16 + 8, (top & 15) * 16 + 8];
  for (let i = 0; i < m.length; i++) m[i] = Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) > 66 ? 1 : 0;
  const text = boxes.map(b => ({ x: Math.floor(b.x * k) - 1, y: Math.floor(b.y * k) - 1, r: Math.ceil((b.x + b.w) * k) + 1, b: Math.ceil((b.y + b.h) * k) + 1 })); for (const t of text) for (let y = Math.max(0, t.y); y < Math.min(H, t.b); y++) m.fill(0, y * W + Math.max(0, t.x), y * W + Math.min(W, Math.max(0, t.r)));
  /* ruled lines and table borders: long, straight and thin */
  const thin = (len, across, at) => { const wipe = []; for (let a = 0; a < across; a++) { let run = 0; for (let b = 0; b <= len; b++) { if (b < len && m[at(a, b)]) { run++; continue; } if (run > len * .16) { const mid = [.2, .4, .6, .8].map(f => Math.floor(b - run + run * f)), open = s => mid.filter(x => a + s < 0 || a + s >= across || !m[at(a + s, x)]).length > 2; if (open(3) && open(-3)) wipe.push([a, b - run, b]); } run = 0; } } for (const [a, s, e] of wipe) for (let b = s; b < e; b++) m[at(a, b)] = 0; };
  thin(W, H, (y, x) => y * W + x); thin(H, W, (x, y) => y * W + x);
  const S = 4, gw = Math.ceil(W / S), gh = Math.ceil(H / S), on = new Uint8Array(gw * gh); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) on[(y / S | 0) * gw + (x / S | 0)]++; const seen = new Uint8Array(gw * gh); let out = [];
  for (let s = 0; s < on.length; s++) { if (on[s] < 2 || seen[s]) continue; const q = [s], b = { x: gw, y: gh, r: 0, b: 0, n: 0 }; seen[s] = 1; while (q.length) { const p = q.pop(), x = p % gw, y = p / gw | 0; b.x = Math.min(b.x, x); b.y = Math.min(b.y, y); b.r = Math.max(b.r, x + 1); b.b = Math.max(b.b, y + 1); b.n++; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = x + i, v = y + j, z = v * gw + u; if (u >= 0 && v >= 0 && u < gw && v < gh && !seen[z] && on[z] > 1) { seen[z] = 1; q.push(z); } } } out.push(b); }
  const area = b => (b.r - b.x) * (b.b - b.y); out = out.filter(b => b.n > 5); for (let again = true; again;) { again = false; for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (Math.min(a.r, b.r) >= Math.max(a.x, b.x) && Math.min(a.b, b.b) >= Math.max(a.y, b.y)) { out[i] = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b), n: a.n + b.n }; out.splice(j, 1); again = true; j--; } } }
  return out.filter(b => b.r - b.x > 5 && b.b - b.y > 5 && area(b) < gw * gh * .82 && b.n / area(b) > .16).filter(b => { let t = 0; for (const x of text) t += Math.max(0, Math.min(b.r * S, x.r) - Math.max(b.x * S, x.x)) * Math.max(0, Math.min(b.b * S, x.b) - Math.max(b.y * S, x.y)); return t < area(b) * S * S * .22; })
    .map(b => { const x = Math.max(0, b.x * S / k - 3), y = Math.max(0, b.y * S / k - 3); return { x, y, w: Math.min(page.width - x, (b.r - b.x) * S / k + 6), h: Math.min(page.height - y, (b.b - b.y) * S / k + 6) }; });
}
export const crop = (page, r) => { const c = make(r.w, r.h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(page, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return shrink(c, c.width, c.height); };

/** Pieces of text with their places -> lines in reading order, with a mark where each picture stood. `spots`: [{x, y, w, h, n}] */
export function compose(items, width, spots = []) {
  const rowsOf = list => { const rows = []; for (const i of list) { const mid = i.y + i.h / 2, r = rows.find(q => Math.abs(q.mid - mid) < Math.max(4, Math.min(i.h, q.h) * .5)); r ? r.t.push(i) : rows.push({ mid, h: i.h, t: [i] }); } rows.forEach(r => { r.t.sort((a, b) => a.x - b.x); r.y = Math.min(...r.t.map(t => t.y)); r.b = Math.max(...r.t.map(t => t.y + t.h)); }); return rows.sort((a, b) => a.mid - b.mid); };
  const cellsOf = r => { const out = []; let end = null; for (const t of r.t) { if (!t.s.trim()) continue; const gap = end == null ? 0 : t.x - end; if (end == null || gap > t.h * 1.6) out.push({ s: t.s, x: t.x, r: t.x + t.w }); else { const c = out.at(-1); c.s += (gap > t.h * .12 && !/\s$/.test(c.s) && !/^\s/.test(t.s) ? ' ' : '') + t.s; c.r = t.x + t.w; } end = t.x + t.w; } return out; };
  /* two columns of numbered questions are read one after the other; a word beside its meaning stays together */
  const mid = width / 2, left = items.filter(i => i.x + i.w < mid * 1.04 && i.x < mid * .96), right = items.filter(i => i.x > mid * .96); const starts = l => rowsOf(l).filter(r => /^\s*\(?\d{1,3}[.)]\s*\S?/.test(cellsOf(r)[0]?.s ?? '')).length;
  if (left.length + right.length > items.length * .85 && starts(left) > 1 && starts(right) > 1) { const wide = items.filter(i => !left.includes(i) && !right.includes(i)), side = s => (s.x + s.w / 2 < mid ? 0 : 1); return [...compose(wide, Infinity), ...compose(left, Infinity, spots.filter(s => !side(s))), ...compose(right, Infinity, spots.filter(side))]; }
  const rows = rowsOf(items).map(r => ({ ...r, cells: cellsOf(r) })).filter(r => r.cells.length), marks = [], taken = new Set();
  /* a row of pictures over (or under) a row of as many words: each word gets the picture in its column */
  const short = c => c.s.trim().split(/\s+/).length < 5 && !/[?]/.test(c.s); for (const s of spots) { if (taken.has(s)) continue; const band = spots.filter(o => !taken.has(o) && Math.min(o.y + o.h, s.y + s.h) - Math.max(o.y, s.y) > Math.min(o.h, s.h) * .4).sort((a, b) => a.x - b.x); if (band.length < 2) continue; const low = Math.max(...band.map(b => b.y + b.h)), high = Math.min(...band.map(b => b.y)), tall = low - high; const fits = r => r && !r.split && r.cells.length === band.length && r.cells.every(short) && r.cells.every((c, i) => (!i || c.x > band[i - 1].x + band[i - 1].w * .7) && (!band[i + 1] || c.r < band[i + 1].x + band[i + 1].w * .3)); const row = [rows.find(r => r.mid > low - tall * .2 && r.y < low + tall * .7), [...rows].reverse().find(r => r.mid < high + tall * .2 && r.b > high - tall * .7)].find(fits); if (row) { row.split = band; band.forEach(b => taken.add(b)); } }
  for (const s of spots) { if (taken.has(s)) continue; const beside = rows.filter(r => r.mid > s.y && r.mid < s.y + s.h); if (beside.length === 1 && !beside[0].split && beside[0].bound == null) beside[0].bound = s.n; else marks.push(s); }
  const lines = rows.flatMap(r => (r.split ? r.cells.map((c, i) => ({ y: r.mid + i * .001, s: `${c.s}${BOUND}${r.split[i].n}` })) : [{ y: r.mid, s: r.cells.map(c => c.s).join('\t') + (r.bound == null ? '' : `${BOUND}${r.bound}`) }])); for (const s of marks) lines.push({ y: s.y + s.h / 2, s: `${PIC}${s.n}` });
  return lines.sort((a, b) => a.y - b.y).map(l => l.s);
}

/* ---- reading words in pictures ---- */
let reader = null;
const start = () => reader ??= import('../vendor/ocr/tesseract.js').then(m => (m.default ?? m).createWorker('eng', 1, { workerPath: new URL('../vendor/ocr/worker.js', import.meta.url).href, corePath: new URL('../vendor/ocr/core.wasm.js', import.meta.url).href, langPath: new URL('../vendor/ocr', import.meta.url).href, workerBlobURL: false, cacheMethod: 'none', gzip: true })).catch(e => { reader = null; throw e; });
export const stopReader = async () => { const r = reader; reader = null; try { (await r)?.terminate(); } catch { /* never started */ } };
/** The words on a picture with their places, best readable size. */
export async function readWords(page) {
  const k = Math.max(.4, Math.min(3, 1700 / Math.max(page.width, page.height * .77))), c = make(page.width * k, page.height * k), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(page, 0, 0, c.width, c.height);
  const w = await start(), { data } = await w.recognize(c, {}, { blocks: true, text: false }), out = [];
  const mid = a => [...a].sort((p, q) => p - q)[a.length >> 1] ?? 0, lines = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => l.words.filter(x => x.confidence > 50 && /[\p{L}\p{N}?_*]/u.test(x.text))), size = mid(lines.flat().map(x => x.bbox.y1 - x.bbox.y0));
  for (const l of lines) {
    /* a line far taller than the print is really several lines: there every word is placed by its own letters */
    const y0 = Math.min(...l.map(x => x.bbox.y0)), tall = Math.max(...l.map(x => x.bbox.y1)) - y0, odd = tall > size * 1.9;
    l.forEach((x, i) => { const gap = Math.min(x.bbox.x0 - (l[i - 1]?.bbox.x1 ?? -1e6), (l[i + 1]?.bbox.x0 ?? 1e6) - x.bbox.x1), own = (x.symbols ?? []).map(q => q.bbox).filter(q => q.y1 - q.y0 < size * 1.9), y = odd ? (own.length ? Math.min(...own.map(q => q.y0)) : x.bbox.y0) : y0, h = odd ? (own.length ? Math.max(...own.map(q => q.y1)) - y : size) : tall; out.push({ s: x.text, x: x.bbox.x0 / k, y: y / k, w: (x.bbox.x1 - x.bbox.x0) / k, h: h / k, stray: x.text.length < 3 && !/^[A-Ha-h\d][.)\]:]$/.test(x.text) && gap > size * 1.5 }); });
  }
  return out;
}
/** Whether a picture looks like a page: mostly one flat color. */
export function pagelike(p) { const c = make(80, 80), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(p, 0, 0, 80, 80); const d = g.getImageData(0, 0, 80, 80).data, t = {}; for (let i = 0; i < d.length; i += 4) { const q = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5; t[q] = (t[q] ?? 0) + 1; } return Math.max(...Object.values(t)) / 6400 > .38; }
/** A page with known text -> its lines, and its pictures ready for their frames. */
export async function liftPage(page, words, left = 40) { const spots = regions(page, words.filter(w => !w.stray)).sort((a, b) => a.y - b.y || a.x - b.x).slice(0, left), pics = spots.map(s => { try { return crop(page, s); } catch { return null; } }); words = words.filter(w => !w.stray || !spots.some(s => w.x > s.x - 6 && w.x + w.w < s.x + s.w + 6 && w.y + w.h > s.y && w.y < s.y + s.h)); return { lines: compose(words, page.width, spots.map((s, n) => ({ ...s, n }))), pics }; }
