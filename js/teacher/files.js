/** Opens any file a teacher drops in and returns word entries to review. Files are read in this browser and never uploaded as they are. */
import { importJson, parseCsv } from './csv.js';
import { fromLines, fromRows, fromProse } from './find.js';
import { sniff, picture, sound, opened } from './media.js';
import { fromQuiz, attach, PIC, BOUND } from './quiz.js';
import { liftPage, readWords, pagelike, compose } from './lift.js';
const bad = m => Object.assign(new Error(m), { code: 'file' }), txt = new TextDecoder(), PICS = 40;
const MAX = 60_000_000;
const stem = n => n.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), title = n => stem(n).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
/** A word from a file name, unless the name was made by a camera or a screenshot tool. */
const named = n => { const t = title(n).replace(/\s*\(?\d+\)?$/, '').trim(); return /^(img|image|dsc|dscn|pxl|photo|picture|screenshot|screen shot|scan|wa|whatsapp|unnamed|download|untitled|media|signal|fb|received|recording|audio|voice|slide|thumbnail)\b/i.test(t) || (t.match(/\p{L}/gu) ?? []).length < 2 ? '' : t.replace(/\b\p{L}/u, c => c.toUpperCase()); };

/** `say` tells the teacher what is happening while a long file is read. */
export async function readFile(file, depth = 0, say = () => {}) {
  if (file.size > MAX) throw bad('This file is over 60 MB. Split it into smaller parts.'); if (!file.size) throw bad('This file is empty.');
  const u = new Uint8Array(await file.arrayBuffer()), kind = sniff(u, file.name, file.type ?? '');
  if (['image', 'svg', 'tiff', 'heic'].includes(kind)) return photo(u, kind, file, say);
  if (kind === 'sound') { const s = await sound(u); return { items: [{ answer: named(file.name), audio: s.url }], notes: s.cut ? [`Only the first ${s.seconds} seconds of the sound were kept.`] : [] }; }
  const r = await ({ zip, pdf, cfb, rtf, text })[kind](u, file, depth, say); r.notes ??= []; r.items = r.items.filter(x => x.answer || x.image || x.audio || x.choices); r.items.forEach(x => { delete x.at; delete x.to; delete x.pic; });
  if (!r.items.length && r.prose) { r.items = fromProse(r.prose); if (r.items.length) r.notes.push('No word list was found, so these words were picked from its sentences. Check them before you add them.'); }
  if (!r.items.length) throw bad(r.empty ?? 'No words were found in this file.');
  return r;
}
/** A picture is a picture clue, unless it is a photo or a scan of a page: then its questions are read and its drawings lifted out. */
async function photo(u, kind, file, say) {
  const name = named(file.name), image = await picture(u, kind), plain = { items: [{ answer: name, image }], notes: [] }; let p; try { p = await opened(u, kind); } catch { return plain; }
  const W = p.naturalWidth || p.width || 0, H = p.naturalHeight || p.height || 0; if (Math.min(W, H) < 240 || kind === 'svg' || name && !pagelike(p)) return plain;
  const k = Math.min(1, 2200 / Math.max(W, H)), c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(p, 0, 0, c.width, c.height);
  try {
    say(`Reading the words in ${file.name}`); const words = await readWords(c); if (!words.length) return plain; const { lines, pics } = await liftPage(c, words), r = sorted(lines, pics), full = r.items.filter(i => i.choices || i.clue && i.answer);
    if (r.items.some(i => i.choices) || full.length > 1 || r.items.filter(i => i.image && i.answer).length > 1) return { ...r, notes: [`The questions were read from the picture ${file.name}. Check the spelling before you add them.`, ...(r.notes ?? [])] };
    const text = words.map(w => w.s).join(' ').replace(/[^\p{L}' -]/gu, '').trim(); if (words.length < 4 && text.length > 1 && pics[0]) return { items: [{ answer: name || text, image: pics[0] }], notes: [] };
  } catch (e) { console.warn('reading', e); } return plain;
}
/* ---- plain text and its relatives ---- */
function decode(u) {
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u); if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { t = new TextDecoder('windows-1252').decode(u); }
  const s = t.slice(0, 4000), odd = (s.match(/[\x00-\x08\x0e-\x1f\ufffd]/g) ?? []).length; if (odd > s.length * .02) throw bad('This kind of file holds no text or picture that can be read here. Export it as PDF, Word, a spreadsheet or a picture.'); return t;
}
/** Questions first, then word lists, in the order they stood on the page; every picture goes to its question. */
function sorted(lines, pics = []) {
  const quiz = fromQuiz(lines.map(l => l)), rest = lines.map((l, n) => (quiz.used.has(n) ? '' : l)), other = []; let rows = [];
  const flush = () => { if (rows.length) other.push(...fromRows(rows)); rows = []; };
  const loose = rest.map((l, n) => { const [s, pic] = l.split(BOUND), t = s.replace(/\t+$/, ''); if (l[0] !== PIC && t.includes('\t')) { rows.push(Object.assign(t.split('\t'), { at: n, ...(pic !== undefined && { pic: +pic }) })); return ''; } if (s.trim() && l[0] !== PIC) flush(); return l; }); flush();
  const prose = lines.filter(l => l[0] !== PIC).map(l => l.split(BOUND)[0]).join('\n'), r = both(loose), lists = [...other, ...(other.length && !r.items.some(i => i.clue) ? [] : r.items)], items = [...quiz.items, ...(quiz.items.length ? lists.filter(i => i.clue && i.answer) : lists)].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)), spare = attach(items, lines, pics);
  return { items: [...items, ...spare.map(image => ({ answer: '', image, spare: true }))], prose, notes: [] };
}
const both = (lines, base) => { const items = fromLines(lines, base), prose = (Array.isArray(lines) ? lines.filter(l => l[0] !== PIC).join('\n') : lines); return { items: items.filter(i => i.clue).length || items.length > 3 || !/[.!?](\s|$)/.test(prose) ? items : [], prose }; };
function text(u, file) {
  const t = decode(u), ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'json' || /^\s*[[{]/.test(t)) { try { const r = importJson(t); return { items: r.good, notes: r.bad, name: r.name }; } catch (e) { if (ext === 'json') throw bad(e.message); } }
  if (/^(csv|tsv|tab)$/.test(ext)) return { items: fromRows(parseCsv(t)) };
  if (/^\s*(<!doctype html|<html|<\?xml|<[a-z][^>]*>)/i.test(t)) return html(t, async s => (/^data:image\//.test(s) ? new Uint8Array(await (await fetch(s)).arrayBuffer()) : null));
  if (/^(srt|vtt)$/.test(ext)) return { items: [], prose: t.replace(/^(WEBVTT.*|\d+|.*-->.*)$/gm, '') };
  const plain = t.replace(/^[ \t]*#{1,6}[ \t]+(.*)$/gm, '$1:').replace(/^[ \t]*\|?[ \t:|-]{3,}\|?[ \t]*$/gm, '').replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, r) => r.split('|').map(x => x.trim()).join('\t')).replace(/\*\*|__|`/g, ''), rows = plain.split('\n').filter(l => l.includes('\t')).map(l => l.split('\t'));
  if (rows.length > 1 && rows.length > plain.split('\n').filter(l => l.trim()).length * .6) return { items: fromRows(rows), prose: plain }; return sorted(plain.split('\n'));
}
async function html(t, find = async () => null) {
  const d = new DOMParser().parseFromString(t, 'text/html'), items = []; d.querySelectorAll('script,style,nav,noscript,template').forEach(x => x.remove());
  const pics = []; for (const i of [...d.querySelectorAll('img[src]')].slice(0, PICS)) { let p = null; try { const b = await find(i.getAttribute('src')); p = b && b.length > 400 ? await picture(b) : null; } catch { /* not a picture */ } if (!p) { i.remove(); continue; } const tr = i.closest('tr'); if (tr) { tr.pic ??= p; i.remove(); } else { i.replaceWith(`\n${PIC}${pics.length}\n`); pics.push(p); } }
  for (const tb of d.querySelectorAll('table')) { items.push(...fromRows([...tb.rows].map(r => Object.assign([...r.cells].map(c => c.textContent), { image: r.pic })))); tb.remove(); }
  for (const dt of d.querySelectorAll('dt')) items.push({ answer: dt.textContent.trim(), clue: dt.nextElementSibling?.matches('dd') ? dt.nextElementSibling.textContent.trim() : '' });
  d.querySelectorAll('dl').forEach(x => x.remove()); d.querySelectorAll('p,div,li,br,h1,h2,h3,h4,h5,h6,section,article').forEach(x => x.append('\n')); const r = sorted((d.body?.textContent ?? d.documentElement.textContent).split('\n').map(l => l.trim()), pics); return { items: [...items, ...r.items], prose: r.prose };
}
async function rtf(u) {
  const pics = [], raw = new TextDecoder('windows-1252').decode(u), cuts = [];
  for (let i = raw.indexOf('{\\pict'); i >= 0 && pics.length < PICS; i = raw.indexOf('{\\pict', i + 1)) {   // pictures are long runs of hex, with groups of settings in between
    let deep = 0, e = i, hex = ''; do { const c = raw[e]; if (c === '{') deep++; else if (c === '}') deep--; e++; if (deep === 1 && c !== '}') { let j = e; while (j < raw.length && raw[j] !== '{' && raw[j] !== '}') j++; hex += raw.slice(e, j); e = j; } } while (deep && e < raw.length);
    if (/\\(png|jpeg)blip/.test(hex)) { hex = hex.replace(/\\([a-z]+)(-?\d+)? ?/g, (_, w) => (/blip$/.test(w) ? '\u0001' : '')).replace(/[^0-9a-f\u0001]/gi, '').split('\u0001').pop(); }
    else hex = ''; cuts.push([i, e, hex.length > 1400 ? pics.push(Uint8Array.from(hex.match(/../g), x => parseInt(x, 16))) - 1 : -1]); i = e - 1;
  }
  let src = '', end = 0; for (const [i, e, n] of cuts) { src += raw.slice(end, i) + (n < 0 ? '' : `\\par \\u${0xE000 - 65536}?${n}\\par `); end = e; } src += raw.slice(end);
  let s = src, out = '', skip = 0, uc = 1; const stack = [], re = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi, HIDE = /^(fonttbl|colortbl|stylesheet|info|pict|themedata|header|footer|headerl|headerr|footerl|footerr|generator|listtable|listoverridetable|datastore|xmlnstbl|rsidtbl|fldinst|latentstyles|mmathPr)$/; let hidden = false;
  for (let m; (m = re.exec(s));) {
    const [, w, n, hex, sym, brace, run] = m;
    if (brace === '{') stack.push([hidden, uc]); else if (brace === '}') [hidden, uc] = stack.pop() ?? [false, 1];
    else if (sym === '*') hidden = true; else if (w && HIDE.test(w)) hidden = true; else if (hidden) continue;
    else if (w === 'uc') uc = +n; else if (w === 'u') { out += String.fromCharCode(+n < 0 ? +n + 65536 : +n); skip = uc; }
    else if (/^(par|line|sect|page)$/.test(w)) out += '\n'; else if (w === 'row') out += '\n'; else if (w === 'cell' || w === 'tab') out += '\t'; else if (w === 'emdash') out += '\u2014'; else if (w === 'endash') out += '\u2013'; else if (/^[lr]quote$/.test(w ?? '')) out += '\u2019'; else if (/^[lr]dblquote$/.test(w ?? '')) out += '"'; else if (w === 'bullet') out += '\u2022';
    else if (hex) { if (skip) skip--; else out += new TextDecoder('windows-1252').decode(Uint8Array.of(parseInt(hex, 16))); } else if (sym) out += sym === '~' ? ' ' : /[\\{}]/.test(sym) ? sym : ''; else if (run) { out += run.slice(skip); skip = Math.max(0, skip - run.length); }
  }
  const ready = []; for (const p of pics) ready.push(await picture(p).catch(() => null)); return sorted(out.split('\n'), ready);
}
/** Text in which some lines are table rows. */
function tabbed(t) { const lines = t.split('\n'), items = [], rest = []; let rows = []; const flush = () => { if (rows.length) items.push(...fromRows(rows)); rows = []; }; for (const l of lines) if (l.replace(/\t+$/, '').includes('\t')) rows.push(l.replace(/\t+$/, '').split('\t')); else { if (l.trim()) flush(); rest.push(l.replace(/\t+$/, '')); } flush(); const r = sorted(rest); return { items: [...items, ...(items.length && !r.items.some(i => i.clue) ? [] : r.items)], prose: t }; }
const slides = list => list.flatMap(s => {
  const [head = '', ...rest] = s.blocks, body = rest.flatMap(b => b.split('\n')).map(x => x.trim()).filter(Boolean), pairs = fromLines(s.blocks.flatMap(b => b.split('\n'))).filter(i => i.clue), short = head.trim().split(/\s+/).length <= 4 && head.length <= 60;
  const asked = fromQuiz(s.blocks.flatMap(b => b.split('\n'))).items; if (asked.length) { if (s.image && !asked[0].image) asked[0].image = s.image; return asked; } if (s.pairs?.length) return s.pairs;
  if (s.rows?.length) return s.rows; if (pairs.length > 1 || pairs.length && !s.image) return pairs.map(p => ({ ...p, category: p.category || (short && !pairs.some(q => head.includes(q.answer)) ? head.trim() : '') }));
  if (short && head.trim() && (body.length || s.image)) return [{ answer: head.trim().replace(/[.:]$/, ''), clue: body.join(' ').slice(0, 300), image: s.image }]; return s.image ? [{ answer: '', clue: s.blocks.join(' ').slice(0, 300), image: s.image }] : [];
});
/** Old Office files keep their pictures whole: they are found by their first bytes. */
async function carve(u) {
  const out = [], at = (i, ...b) => b.every((x, j) => u[i + j] === x);
  for (let i = 0; i < u.length - 12 && out.length < PICS; i++) {
    let e = 0; if (at(i, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a)) { for (e = i + 8; e < u.length - 8 && !at(e, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82); e++); e += 8; } else if (at(i, 0xff, 0xd8, 0xff) && u[i + 3] >= 0xc0) { for (e = i + 4; e < u.length - 1 && !at(e, 0xff, 0xd9); e++); e += 2; }
    if (e - i > 700) { try { out.push({ answer: '', image: await picture(u.slice(i, e)), spare: true }); i = e - 1; } catch { /* part of something else */ } }
  } return out;
}
async function cfb(u) {
  const L = await import('./legacy.js'), f = L.openCfb(u);
  const carved = await carve(u), notes = [], match = items => { const q = items.filter(i => i.clue || i.choices); if (!carved.length || q.length !== carved.length) return [...items, ...carved]; q.forEach((i, n) => { i.image ??= carved[n].image; }); notes.push('This older kind of file does not say where its pictures belong, so they were matched in order. Check them, or save the file as .docx or .pptx.'); return items; };
  if (f.WordDocument) { const r = tabbed(L.docText(f)); return { ...r, items: match(r.items), notes }; }
  if (f.Workbook || f.Book) { const s = L.xlsSheets(f); return { items: s.flatMap(x => fromRows(x.rows, sheetBase(x.name, s.length))) }; }
  if (f['PowerPoint Document']) { const s = L.pptSlides(f).map(blocks => ({ blocks })); return { items: match(slides(s)), notes, prose: s.map(x => x.blocks.join('\n')).join('\n') }; }
  if (f.EncryptedPackage) throw bad('This file is protected by a password. Remove the password and try again.'); throw bad('This kind of file cannot be read here. Export it as PDF, Word or a spreadsheet.');
}
const sheetBase = (n, many) => (many > 1 && n && !/^(sheet|tabelle|hoja|feuil)\s*\d*$/i.test(n) ? { category: n } : {});
/* ---- pdf ---- */
async function pdf(u, file, depth, say = () => {}) {
  const P = await import('../vendor/pdf.js'); P.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.js', import.meta.url).href;
  let doc; try { doc = await P.getDocument({ data: u, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise; } catch (e) { throw bad(e.name === 'PasswordException' ? 'This PDF is protected by a password.' : 'This PDF could not be opened.'); }
  const pages = Math.min(doc.numPages, 80), lines = [], pics = [], notes = []; let scans = 0, unread = 0;
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n), S = 1.7, view = page.getViewport({ scale: S }), items = (await page.getTextContent()).items.filter(i => i.str?.trim()); say(`Opening page ${n} of ${pages}`);
    let words = items.map(i => { const [x, y] = view.convertToViewportPoint(i.transform[4], i.transform[5]), h = (i.height || 10) * S; return { s: i.str, x, y: y - h * .84, w: i.width * S, h }; }), c = null;
    if (pics.length < PICS && n <= 40 || !words.length && scans < 20) { c = document.createElement('canvas'); c.width = Math.min(3000, view.width); c.height = Math.min(4000, view.height); try { await page.render({ canvasContext: c.getContext('2d'), viewport: view }).promise; } catch { c = null; } }
    if (!words.length && c && scans < 20) { scans++; say(`Reading the words on page ${n} of ${pages}`); try { words = await readWords(c); } catch (e) { unread++; console.warn('reading', e); } }
    const got = c ? await liftPage(c, words, PICS - pics.length) : { lines: compose(words, view.width), pics: [] }, shift = l => l.replace(new RegExp(`([${PIC}${BOUND}])(\\d+)$`), (_, m, k) => m + (+k + pics.length)); lines.push(...got.lines.map(shift), ''); pics.push(...got.pics); page.cleanup();
  }
  doc.loadingTask?.destroy(); const r = sorted(lines, pics); if (scans) notes.push('These pages are scans, so the words were read from the picture. Check the spelling before you add them.'); if (doc.numPages > pages) notes.push(`Only the first ${pages} pages were read.`);
  if (!lines.some(l => l && l[0] !== PIC)) r.empty = unread ? 'This PDF is made of scanned pictures and they could not be read here. Try another browser, or type the words with Bulk paste.' : 'This PDF is made of scanned pictures, and no words could be read in them.'; return { ...r, notes };
}
/* ---- everything built on zip: Word, Excel, PowerPoint, OpenDocument, e-books, and plain archives ---- */
async function zip(u, file, depth) {
  const say = arguments[3] ?? (() => {}), { unzipSync } = await import('../vendor/unzip.js'); let sum = 0, z;
  try { z = unzipSync(u, { filter: f => { sum += f.originalSize; if (sum > 250_000_000) throw bad('This file is too large once opened.'); return !/^__MACOSX|\/$/.test(f.name); } }); } catch (e) { throw e.code === 'file' ? e : bad('This file is damaged and could not be opened.'); }
  const xml = p => z[p] && new DOMParser().parseFromString(txt.decode(z[p]), 'application/xml'), pic = async p => { const b = z[p]; if (!b || b.length < 400) return null; try { return await picture(b); } catch { return null; } };
  if (z['word/document.xml']) return docx(z, xml, pic); if (z['xl/workbook.xml']) return xlsx(z, xml, pic); if (z['ppt/presentation.xml']) return pptx(z, xml, pic);
  if (z['META-INF/container.xml']) { const names = Object.keys(z).filter(n => /\.x?html?$/i.test(n)).sort(new Intl.Collator('en', { numeric: true }).compare); let prose = '', items = []; for (const n of names.slice(0, 120)) { const r = await html(txt.decode(z[n]), async s => z[decodeURIComponent(new URL(s, `http://z/${n}`).pathname.slice(1))] ?? null); prose += `${r.prose}\n`; items.push(...r.items.filter(i => i.clue || i.choices)); } return { items: items.length > 4 || items.some(i => i.choices) ? items : [], prose }; }
  if (z['content.xml'] && z.mimetype) return odf(xml('content.xml'), pic);
  if (z['QuickLook/Preview.pdf']) return pdf(z['QuickLook/Preview.pdf']); if (Object.keys(z).some(n => /\.iwa$/.test(n))) { const cover = z['preview.jpg'] ?? z['preview-web.jpg']; if (cover) { const r = await photo(cover, 'image', { name: 'the first page' }, say); if (r.items.some(i => i.answer)) return { ...r, notes: ['Only the first page of this file can be read here. For the rest, choose Export in the app and pick PDF.', ...r.notes] }; } throw bad('Pages, Numbers and Keynote files cannot be read here. In that app, choose Export and pick Word, Excel, PowerPoint or PDF.'); }
  if (depth) throw bad('An archive inside another archive was skipped.');
  const out = { items: [], notes: [] }; for (const n of Object.keys(z).slice(0, 200)) { const short = n.split('/').pop(); if (short.startsWith('.')) continue; try { const r = await readFile(new File([z[n]], short), 1, say); out.items.push(...r.items); out.notes.push(...r.notes.map(x => `${short}: ${x}`)); } catch (e) { out.notes.push(`${short}: ${e.message}`); } } return out;
}
const kids = (n, name) => [...n.getElementsByTagName('*')].filter(e => e.localName === name), attr = (e, name) => { const l = [...e.attributes].filter(a => a.localName === name); return (l.find(a => a.prefix) ?? l[0])?.value; };   // <sldId id r:id>: the prefixed one is the link
const rels = (doc, dir) => Object.fromEntries((doc ? kids(doc, 'Relationship') : []).map(r => [r.getAttribute('Id'), new URL(r.getAttribute('Target'), `http://z/${dir}`).pathname.slice(1)]));
const para = p => { let s = ''; for (const e of p.getElementsByTagName('*')) { const n = e.localName; if (n === 't') s += e.textContent; else if (n === 'tab') s += e.parentNode.localName === 'tabs' ? '' : '\t'; else if (n === 'br' || n === 'cr') s += '\n'; } return s; };
async function docx(z, xml, pic) {
  const d = xml('word/document.xml'), R = rels(xml('word/_rels/document.xml.rels'), 'word/'), items = [], lines = [], used = new Set(), body = kids(d, 'body')[0]; let left = PICS;
  const image = async n => { const b = kids(n, 'blip')[0], p = b && R[attr(b, 'embed')]; if (!p || used.has(p) || left < 1) return null; used.add(p); left--; return pic(p); };
  const pics = []; for (const e of body?.children ?? []) {
    if (e.localName === 'tbl') {
      const grid = []; for (const tr of [...e.children].filter(x => x.localName === 'tr')) { const row = []; for (const tc of [...tr.children].filter(x => x.localName === 'tc')) row.push({ text: kids(tc, 'p').map(para).join(' ').trim(), image: await image(tc) }); grid.push(row); }
      if (grid.some(r => r.filter(c => c.image).length > 1)) grid.forEach((r, y) => r.forEach((c, x) => { if (c.image) items.push({ answer: '', ...fromLines([c.text || (!grid[y + 1]?.[x]?.image && grid[y + 1]?.[x]?.text) || (!grid[y - 1]?.[x]?.image && grid[y - 1]?.[x]?.text) || ''])[0], image: c.image }); }));
      else items.push(...fromRows(grid.map(r => Object.assign(r.map(c => c.text), { image: r.find(c => c.image)?.image }))));
    } else { lines.push(...kids(e, 'p').concat(e.localName === 'p' ? [e] : []).flatMap(p => para(p).split('\n'))); for (const b of kids(e, 'blip')) { const p = await image(b.parentNode); if (p) { lines.push(`${PIC}${pics.length}`); pics.push(p); } } }
  }
  const loose = []; for (const b of kids(d, 'blip')) { const image2 = await image(b.parentNode); if (image2) loose.push({ answer: '', image: image2, spare: true }); }
  const r = sorted(lines, pics); loose.push(...r.items.filter(i => i.spare)); r.items = r.items.filter(i => !i.spare); return { items: [...items, ...(items.length && !r.items.some(i => i.clue) ? [] : r.items), ...loose], prose: r.prose, notes: loose.length ? ['Some pictures did not stand next to a question. Move them into a frame, or leave them out.'] : [] };
}
async function xlsx(z, xml, pic) {
  const S = xml('xl/sharedStrings.xml'), sst = S ? kids(S, 'si').map(si => kids(si, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [], R = rels(xml('xl/_rels/workbook.xml.rels'), 'xl/'), list = kids(xml('xl/workbook.xml'), 'sheet').filter(s => s.getAttribute('state') !== 'hidden');
  const col = r => [...(/^[A-Z]+/.exec(r ?? '')?.[0] ?? 'A')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  let left = PICS; const over = async path => { const out = {}, dir = p => p.replace(/([^/]+)$/, '_rels/$1.rels'), own = rels(xml(dir(path)), path.replace(/[^/]+$/, '')), d = Object.values(own).find(p => /drawings\/drawing\d*\.xml$/.test(p)), D = d && xml(d); if (!D) return out; const R2 = rels(xml(dir(d)), 'xl/drawings/'); for (const a of [...kids(D, 'twoCellAnchor'), ...kids(D, 'oneCellAnchor')]) { const row = +kids(a, 'row')[0]?.textContent, b = kids(a, 'blip')[0]; if (b && left > 0 && !out[row]) { left--; out[row] = await pic(R2[attr(b, 'embed')]); } } return out; };
  const items = []; for (const s of list) { const path = R[attr(s, 'id')], x = xml(path); if (!x) continue; const seen = await over(path); let nth = 0; const rows = kids(x, 'row').slice(0, 3000).map(r => { const out = []; [...r.children].forEach((c, i) => { const v = kids(c, 'v')[0]?.textContent ?? '', t = c.getAttribute('t'), k = c.getAttribute('r') ? col(c.getAttribute('r')) : i; if (k < 40) out[k] = t === 's' ? sst[+v] : t === 'inlineStr' ? kids(c, 't').map(q => q.textContent).join('') : t === 'e' ? '' : v; }); nth = r.getAttribute('r') ? +r.getAttribute('r') : nth + 1; return Object.assign(Array.from(out, v => v ?? ''), { image: seen[nth - 1] }); }); items.push(...fromRows(rows, sheetBase(s.getAttribute('name'), list.length))); } return { items };
}
async function pptx(z, xml, pic) {
  const R = rels(xml('ppt/_rels/presentation.xml.rels'), 'ppt/'), order = kids(xml('ppt/presentation.xml'), 'sldId').map(s => R[attr(s, 'id')]).filter(p => z[p]), list = []; let left = PICS;
  for (const p of order.slice(0, 300)) {
    const d = xml(p), rel = rels(xml(p.replace(/([^/]+)$/, '_rels/$1.rels')), 'ppt/slides/'), shapes = kids(d, 'sp').map(s => ({ head: /^(ctrT|t)itle$/.test(kids(s, 'ph')[0]?.getAttribute('type') ?? ''), skip: /^(sldNum|dt|ftr)$/.test(kids(s, 'ph')[0]?.getAttribute('type') ?? ''), text: kids(s, 'p').map(para).join('\n').trim() })).filter(s => s.text && !s.skip).sort((a, b) => b.head - a.head), rows = [];
    for (const t of kids(d, 'tbl')) rows.push(...fromRows(kids(t, 'tr').map(r => kids(r, 'tc').map(c => kids(c, 'p').map(para).join(' ')))));
    const spot = e => { const o = kids(e, 'off')[0], x = kids(e, 'ext').find(q => q.getAttribute('cx')); return o && x ? { x: +o.getAttribute('x') + x.getAttribute('cx') / 2, y: +o.getAttribute('y') + x.getAttribute('cy') / 2 } : null; }, many = kids(d, 'pic'), caps = kids(d, 'sp').map(s => ({ at: spot(s), text: kids(s, 'p').map(para).join(' ').trim() })).filter(c => c.at && c.text && c.text.split(/\s+/).length < 5 && !/\?/.test(c.text)); let pairs = null;
    if (many.length > 1 && caps.length >= many.length) { pairs = []; const free = [...caps]; for (const m of many) { const at = spot(m), b = kids(m, 'blip')[0]; if (!at || !b || left < 1 || !free.length) continue; const c = free.sort((p, q) => Math.hypot(p.at.x - at.x, p.at.y - at.y) - Math.hypot(q.at.x - at.x, q.at.y - at.y))[0], img = await pic(rel[attr(b, 'embed')]); left--; if (img) { free.shift(); pairs.push({ answer: c.text.replace(/[.:]$/, ''), image: img, category: shapes[0]?.head ? shapes[0].text.slice(0, 60) : '' }); } } }
    let image = null; if (!pairs) for (const b of kids(d, 'pic').flatMap(x => kids(x, 'blip'))) if (!image && left > 0) { image = await pic(rel[attr(b, 'embed')]); if (image) left--; } list.push({ blocks: shapes.map(s => s.text), rows, image, pairs });
  }
  return { items: slides(list), prose: list.map(s => s.blocks.join('\n')).join('\n') };
}
async function odf(d, pic) {
  const items = [], tables = kids(d, 'table'), inside = (e, n) => { for (let p = e.parentNode; p; p = p.parentNode) if (p.localName === n) return true; return false; }, line = p => { let s = ''; (function go(n) { for (const c of n.childNodes) c.nodeType === 3 ? s += c.data : c.localName === 'tab' ? s += '\t' : c.localName === 's' ? s += ' ' : c.localName === 'line-break' ? s += '\n' : c.localName === 'annotation' ? 0 : go(c); })(p); return s; };
  const image = async n => { const i = kids(n, 'image')[0]; return i ? pic(attr(i, 'href')) : null; };
  for (const t of tables) { const rows = []; for (const r of kids(t, 'table-row').slice(0, 3000)) { const out = []; for (const c of [...r.children].filter(x => /table-cell$/.test(x.localName))) { const v = kids(c, 'p').map(line).join(' '); for (let i = Math.min(20, +(attr(c, 'number-columns-repeated') ?? 1)); i > 0 && out.length < 40; i--) out.push(v); } out.image = await image(r); rows.push(out); } items.push(...fromRows(rows, sheetBase(attr(t, 'name'), kids(d, 'spreadsheet').length ? tables.length : 0))); }
  const pages = kids(d, 'page'); if (pages.length) { const list = []; for (const p of pages) list.push({ blocks: kids(p, 'text-box').filter(b => !inside(b, 'notes')).map(b => kids(b, 'p').map(line).join('\n').trim()).filter(Boolean), image: await image(p) }); return { items: [...items, ...slides(list)], prose: list.map(s => s.blocks.join('\n')).join('\n') }; }
  const lines = [], pics = []; for (const p of [...d.getElementsByTagName('*')].filter(e => (e.localName === 'p' || e.localName === 'h') && !inside(e, 'table') && !inside(e, 'annotation') && !inside(e, 'text-box'))) { lines.push(...line(p).split('\n')); if (pics.length < PICS) { const i = await image(p); if (i) { lines.push(`${PIC}${pics.length}`); pics.push(i); } } }
  const r = sorted(lines, pics); return { items: [...items, ...(items.length && !r.items.some(i => i.clue) ? [] : r.items)], prose: r.prose };
}
