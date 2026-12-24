/** Word-bank import and export. Nothing here trusts the file: checkEntry() judges every row. */
import { checkEntry, keyOf, LIMITS } from '../shared/engine.js';
export const FIELDS = ['answer', 'category', 'subject', 'grade', 'difficulty', 'definition', 'clue', 'example', 'explanation', 'clueZh', 'definitionZh', 'choices', 'parts'];
export const ALIAS = { word: 'answer', phrase: 'answer', 'word or phrase': 'answer', 'target word': 'answer', hint: 'clue', 'text clue': 'clue', question: 'clue', meaning: 'definition', term: 'answer', vocabulary: 'answer', words: 'answer', name: 'answer', description: 'clue', clues: 'clue', definitions: 'definition', topic: 'category', level: 'difficulty', 'grade level': 'grade', sentence: 'example', 'example sentence': 'example', image: 'image', audio: 'audio', cluezh: 'clueZh', definitionzh: 'definitionZh', 'chinese clue': 'clueZh', 'chinese question': 'clueZh', 'chinese definition': 'definitionZh', chinese: 'clueZh', options: 'choices', 'answer choices': 'choices', 'building blocks': 'parts', 'word parts': 'parts', syllables: 'parts', '中文題目': 'clueZh', '中文提示': 'clueZh', '中文': 'clueZh', '中文定義': 'definitionZh' };

export function parseCsv(text, sep) {
  const s = text.replace(/^\ufeff/, ''); sep ??= [',', ';', '\t'].map(c => [c, s.split('\n')[0].split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
/** Leading = + - @ would run as a formula in a spreadsheet, so those cells are prefixed. */
export const toCsv = rows => '\ufeff' + rows.map(r => r.map(v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')).join('\r\n');

function judge(list) {
  const good = [], bad = [], seen = new Set();
  list.slice(0, LIMITS.entries).forEach((raw, i) => { const c = checkEntry(raw), key = keyOf(c.entry); if (!c.ok) bad.push(`Row ${i + 1}: ${c.errors[0]}`); else if (seen.has(key)) bad.push(`Row ${i + 1}: "${c.entry.answer}" appears twice.`); else { seen.add(key); good.push(c.entry); } });
  if (list.length > LIMITS.entries) bad.push(`Only the first ${LIMITS.entries} rows were read.`);
  return { good, bad };
}
export function importCsv(text) {
  const rows = parseCsv(text); if (!rows.length) throw new Error('The file is empty.');
  const heads = rows[0].map(h => { const k = h.trim().toLowerCase(); return ALIAS[k] ?? k; });
  if (!heads.includes('answer')) throw new Error('The first row must name the columns, with one called "answer" or "word".');
  return judge(rows.slice(1).map(r => Object.fromEntries(heads.map((h, i) => [h, (r[i] ?? '').replace(/^'(?=[=+\-@])/, '')]))));
}
export function importJson(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('This is not a valid JSON file.'); }
  const list = Array.isArray(d) ? d : d?.entries; if (!Array.isArray(list)) throw new Error('Expected a list of words, or an object with an "entries" list.');
  return { ...judge(list.map(x => (typeof x === 'string' ? { answer: x } : x))), name: typeof d.name === 'string' ? d.name.slice(0, 80) : '' };
}
/** "word | clue | category | difficulty" per line; tabs work too. */
export const importLines = text => judge(text.split('\n').filter(l => l.trim()).map(l => { const [answer, clue, category, difficulty] = l.split(l.includes('\t') ? '\t' : '|').map(x => x.trim()); return { answer, clue, category, difficulty }; }));
export function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const fileName = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hangaroo';
