/** Finding word-and-clue pairs in ordinary lines and tables. Works the same for every kind of document. */
import { letterOf } from '../shared/engine.js';
import { ALIAS } from './csv.js';
import { fromQuizRows, PIC, BOUND } from './quiz.js';
const tidy = s => String(s ?? '').replace(/[\u00a0\u2000-\u200b\ufeff]/g, ' ').replace(/[ \r\n]+/g, ' ').trim();
const bare = s => tidy(s).replace(/^(?:[-*\u2022\u25aa\u25e6\u2013\u25cf\u25cb\u00b7\u2713]|\(?\d{1,3}[.):](?!\d)|\(?[a-zA-Z][.)](?=\s))\s*/, '').replace(/^["\u201c\u201d*_]+|["\u201c\u201d*_]+$/g, '').trim();
const words = s => s.split(/\s+/).length, letters = s => [...s].filter(letterOf).length;
const wordy = (s, w = 5) => letters(s) >= 2 && s.length <= 60 && words(s) <= w && !/[;<>{}[\]@#$%^=\\/|_]/.test(s);
const end = s => s.replace(/[.,;:]+$/, '').trim();

export function fromLines(input, base = {}) {
  const out = [], lines = (Array.isArray(input) ? input : String(input).split(/\r?\n/)).map(l => String(l).replace(/\s+$/, '')); let topic = base.category ?? '', ask = null;
  const add = (answer, clue = '', rest = {}) => out.push({ ...base, category: topic, ...rest, answer: end(bare(answer)), clue: bare(clue) });
  for (const [n, source] of lines.entries()) {
    if (source[0] === PIC) continue; const [raw, pic] = source.split(BOUND), had = out.length; read(raw); for (const o of out.slice(had)) o.at = o.to = n; if (pic !== undefined && out[had]) out[had].pic = +pic;
  }
  function read(raw) {
    const line = bare(raw); if (!line || /^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(line)) return; let m;
    if ((m = /^(?:q(?:uestion)?|clue|definition)\s*\d*\s*[:.)-]\s*(.+)/i.exec(line))) { ask = m[1]; return; }
    if ((m = /^(?:a(?:ns(?:wer)?)?|word)\s*\d*\s*[:.)-]\s*(.+)/i.exec(line)) && ask) { if (wordy(end(m[1]), 8)) add(m[1], ask); ask = null; return; }
    const cells = raw.split(raw.includes('\t') ? '\t' : '|').map(tidy); if (cells.length > 1 && cells.filter(Boolean).length > 1) { out.push(...fromRows([cells], { ...base, category: topic })); return; }
    if (/:$/.test(line) && words(line) <= 6) { topic = end(line); return; }
    if ((m = /^(.{2,60}?)\s*(?:\s[-\u2013\u2014=~]{1,2}\s|[\u2013\u2014](?=\s)|:\s|\s?(?:\u2192|=>|->)\s?)\s*(\S.*)$/.exec(line)) && wordy(end(m[1]))) { add(m[1], m[2].replace(/^\(?(?:n|v|adj|adv|noun|verb|adjective|adverb)\.?\)?\s*[.:-]?\s+(?=\S)/i, '')); return; }
    if ((m = /^(.{2,50}?)\s*\((.{4,})\)\.?$/.exec(line)) && wordy(m[1])) { add(m[1], m[2]); return; }
    const list = line.split(/\s*[,;\u2022]\s*/).map(end).filter(Boolean); if (list.length > 2 && list.every(x => wordy(x, 3))) { list.forEach(x => add(x)); return; }
    if (wordy(end(line), 4) && !/[.!?]$/.test(line)) { add(line); out.at(-1).alone = true; }
  }
  // among words that all have clues, a line without one is a heading: it becomes the category of what follows
  if (out.filter(o => o.clue).length > out.length * .6) { let head = ''; for (const o of [...out]) if (o.alone) { head = o.answer; out.splice(out.indexOf(o), 1); } else if (head) o.category ||= head; }
  out.forEach(o => delete o.alone); return out;
}
const place = r => ({ ...(r.at != null && { at: r.at, to: r.at }), ...(r.pic != null && { pic: r.pic }) });
/** Rows of a table. Named columns are used when the first row names them; otherwise the short column holds the words. */
export function fromRows(rows, base = {}) {
  const quiz = fromQuizRows(rows, base); if (quiz) return quiz;
  rows = rows.map(r => Object.assign([...r].map(tidy), { image: r.image, at: r.at, pic: r.pic })).filter(r => r.some(Boolean) || r.image); if (!rows.length) return [];
  const heads = rows[0].map(h => { const k = h.toLowerCase().replace(/[^a-z\u4e00-\u9fff ]/g, '').trim(); return ALIAS[k] ?? k; });
  if (heads.includes('answer') && rows.length > 1) return rows.slice(1).map(r => ({ ...base, ...Object.fromEntries(heads.map((h, i) => [h, (r[i] ?? '').replace(/^'(?=[=+\-@])/, '')]).filter(([h, v]) => h && v)), ...(r.image && { image: r.image }), ...place(r) })).filter(x => x.answer || x.image);
  const cols = Math.max(...rows.map(r => r.length)), stat = Array.from({ length: cols }, (_, c) => { const v = rows.map(r => r[c] ?? '').filter(Boolean); return { c, n: v.length, len: v.reduce((a, x) => a + x.length, 0) / (v.length || 1), ok: v.filter(x => wordy(end(bare(x)))).length / (v.length || 1) }; }).filter(s => s.n && s.ok + (s.len > 18 ? 1 : 0) > .4);
  if (!stat.length) return rows.filter(r => r.image).map(r => ({ ...base, answer: '', image: r.image, ...place(r) }));
  let word = stat.filter(s => s.ok > .5)[0] ?? stat[0]; const other = stat.filter(s => s !== word).sort((a, b) => b.len - a.len)[0]; if (other && other.ok > .5 && other.len < word.len * .55) word = other; const clue = stat.filter(s => s !== word).sort((a, b) => b.len - a.len)[0];
  if (!clue && !rows.some(r => r.image)) return fromLines(rows.map(r => r[word.c] ?? ''), base);
  return rows.map(r => { const lv = r.find(x => /^(easy|medium|hard)$/i.test(x)); return { ...base, answer: end(bare(r[word.c])), clue: clue && !/^(easy|medium|hard)$/i.test(r[clue.c] ?? '') ? bare(r[clue.c]) : '', ...(lv && { difficulty: lv.toLowerCase() }), ...(r.image && { image: r.image }), ...place(r) }; }).filter(x => x.image || wordy(x.answer, 8));
}
/** For a story or an article with no word list: its longer, rarer words, each with its own sentence as the clue. */
const COMMON = new Set('about above after again against almost along already also although always among another around because become became before behind being below between beyond could every everyone everything first found from further great having however inside instead itself little many might moment more most much never nothing number often other others ought outside people perhaps place quite rather really right same several shall should since small some someone something sometimes somewhat still such taken their them themselves then there therefore these they thing things think those though thought three through today together toward towards under until usually very want were what when where whether which while whole whose will with within without would years yourself called using looked looking going comes making'.split(' '));
export function fromProse(text, base = {}, most = 25) {
  const lines = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g) ?? [], count = {}, first = {};
  for (const s of lines) { const seen = new Set(); for (const w of s.match(/[\p{L}]{6,15}/gu) ?? []) { const k = w.toLowerCase(); if (COMMON.has(k) || letters(k) !== k.length) continue; count[k] = (count[k] ?? 0) + 1; if (!seen.has(k) && s.trim().length > 25 && s.trim().length < 220) first[k] ??= [w, s.trim()]; seen.add(k); } }
  const used = new Set(), out = [];
  for (const [k] of Object.entries(count).filter(([k]) => first[k]).sort((a, b) => b[1] * 3 + b[0].length - a[1] * 3 - a[0].length)) { const [w, s] = first[k]; if (used.has(s) || [...out].some(o => o.answer.toLowerCase().startsWith(k.slice(0, 6)))) continue; used.add(s); out.push({ ...base, answer: w, clue: s.replace(new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'giu'), '_____') }); if (out.length >= most) break; }
  return out;
}
