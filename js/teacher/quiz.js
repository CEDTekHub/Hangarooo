/**
 * Questions with answer choices, found in ordinary lines or in the tables that quiz sites export, and pictures given back to the
 * question they stood beside. A line that starts with PIC and a number marks where a picture was; BOUND and a number at the end
 * of a line means the picture belongs to exactly that line.
 */
export const PIC = '\uE000', BOUND = '\uE002';
const tidy = s => String(s ?? '').replace(/[\u00a0\u2000-\u200b\ufeff]/g, ' ').replace(/[ \t\r\n]+/g, ' ').trim();
const NUM = /^\s*(?:q(?:uestion)?\s*)?\(?(\d{1,3})\s*[.):\-]\s*(?=\D)(.*)$/i, ANS = /^\s*(?:the\s+)?(?:correct\s+)?(?:answer|ans)\s*(?:is)?\s*[:.=\-]\s*(.+)$/i, KEY = /^\s*(?:answer\s*key|answers|key)\s*:?\s*(.*)$/i, PAIR = /(\d{1,3})\s*[.):\-]?\s*([A-H])(?![a-z])/g;
const RIGHT = /\s*(?:\*+|[\u2713\u2714\u2705]|\((?:correct|right|answer)\)|\[x\])\s*/i;
const marked = s => { const t = tidy(s), on = /^(?:\*+|[\u2713\u2714\u2705])/.test(t) || /(?:\*+|[\u2713\u2714\u2705]|\((?:correct|right|answer)\)|\[x\])$/i.test(t); return { text: on ? t.replace(RIGHT, ' ').replace(RIGHT, ' ').trim() : t, on }; };

/** "A. dog  B. cat" -> {before, first, options}. `next` is the option letter this line may go on from. */
function optionsIn(line, next) {
  const s = line.replace(BOUND, ' \u0000'), hits = [...s.matchAll(/(^|\s)([*\u2713\u2714]\s*)?[([]?([A-Ha-h])[).\]:]\s*(?=\S)/g)]; let from = -1;
  for (const start of [next, 0]) { const i = hits.findIndex(h => h[3].toUpperCase().charCodeAt(0) - 65 === start); if (i >= 0) { from = i; break; } } if (from < 0) return null;
  const first = hits[from][3].toUpperCase().charCodeAt(0) - 65, use = [hits[from]]; for (const h of hits.slice(from + 1)) if (h[3].toUpperCase().charCodeAt(0) - 65 === first + use.length) use.push(h);
  const before = tidy(s.slice(0, use[0].index)); if (before && use.length < 2) return null;   // "Vitamin C. is" is not an option
  return { before, first, options: use.map((h, i) => marked((h[2] ? '*' : '') + s.slice(h.index + h[0].length, use[i + 1]?.index ?? s.length).replace(/\u0000.*$/, ''))) };
}
const pick = (options, a) => { const t = tidy(a).replace(/[.\s]+$/, ''), l = /^\(?([A-Ha-h])\)?(?:[).:\-\s]|$)/.exec(t); const exact = options.find(o => o.toLowerCase() === t.toLowerCase()); return exact ?? (l && options[l[1].toUpperCase().charCodeAt(0) - 65]) ?? options.find(o => t.toLowerCase().includes(o.toLowerCase())) ?? ''; };

/** Returns the questions and which lines they used up. */
export function fromQuiz(lines, base = {}) {
  const items = [], used = new Set(), key = {}; let q = null, keyed = false, blank = true;
  const finish = () => { if (q && (q.opts.length > 1 || q.ans && q.text)) { const options = q.opts.map(o => o.text), a = q.opts.find(o => o.on)?.text ?? (q.ans ? (options.length ? pick(options, q.ans) : tidy(q.ans).replace(/[.]+$/, '')) : ''), tf = !options.length && /^(true|false)$/i.test(a), clue = q.text.replace(/^\(?true\s*(?:or|\/)\s*false\)?\s*[:.\-?]*\s*|\s*\(?true\s*(?:or|\/)\s*false\)?\s*[.?]*$/gi, m => (tf ? '' : m)).trim(); items.push({ ...base, answer: tf ? a[0].toUpperCase() + a.slice(1).toLowerCase() : a, clue: clue.slice(0, 300), ...(tf ? { choices: ['True', 'False'] } : options.length > 1 && { choices: options }), num: q.num, at: q.at, to: q.to }); q.lines.forEach(n => used.add(n)); } q = null; };
  const begin = (n, text, num) => { finish(); q = { text, num, at: n, to: n, opts: [], lines: [n] }; };
  lines.forEach((raw, n) => {
    const line = tidy(raw).replace(/^\*\*|\*\*$/g, ''); if (!line) { blank = true; return; } if (raw[0] === PIC) { if (q) q.to = n; return; }
    let m; if ((m = KEY.exec(line)) && !(m[1] && q && !q.opts.length)) { const inside = [...m[1].matchAll(PAIR)]; if (inside.length || !m[1]) { finish(); keyed = true; used.add(n); inside.forEach(x => { key[x[1]] = x[2]; }); blank = false; return; } }
    const pairs = [...line.matchAll(PAIR)]; if ((keyed || pairs.length > 2) && pairs.length && line.replace(PAIR, '').replace(/[\s,;|]/g, '').length < 3) { if (!keyed) finish(); used.add(n); pairs.forEach(x => { key[x[1]] = x[2]; }); return; }
    if ((m = ANS.exec(line)) && q) { q.ans = m[1].replace(BOUND, '').replace(/\d+$/, x => (m[1].includes(BOUND) ? '' : x)); q.to = n; q.lines.push(n); finish(); blank = false; return; }
    const o = optionsIn(raw.replace(/\t/g, '  '), q?.opts.length ?? 0);
    if (o && (q || o.before)) {
      if (o.first && o.first !== q?.opts.length) { blank = false; return; }
      if (o.first === 0 && (o.before || q?.opts.length)) { const b = NUM.exec(o.before); if (o.before && (b || q?.opts.length || !q)) begin(n, b ? tidy(b[2]) : o.before, b?.[1]); else if (o.before) q.text = `${q.text} ${o.before}`.trim(); else begin(n, '', null); }
      q.opts.push(...o.options); q.to = n; if (!q.lines.includes(n)) q.lines.push(n); blank = false; return;
    }
    const text = tidy(raw.replace(new RegExp(`${BOUND}\\d+`), '')); m = NUM.exec(text);
    if (m) begin(n, tidy(m[2]), m[1]); else if (q && !q.opts.length && q.num != null && (!blank || q.text.length < 4) && q.text.length < 240) { q.text = `${q.text} ${text}`.trim(); q.to = n; q.lines.push(n); }
    else if (q && q.opts.length && !blank && /^[a-z]/.test(text) && q.opts.at(-1).text.length > 18) { q.opts.at(-1).text += ` ${text}`; q.to = n; q.lines.push(n); }
    else begin(n, text.replace(/^(?:q(?:uestion)?)\s*[:.\-]\s*/i, ''), null);
    blank = false;
  });
  finish(); for (const i of items) { if (i.num != null && key[i.num] && i.choices && !i.answer) i.answer = i.choices[key[i.num].charCodeAt(0) - 65] ?? ''; delete i.num; }
  // numbered lines with an answer but no choices count only when they read like questions
  const good = items.filter(i => i.choices || /[?_]|\.{3}/.test(i.clue) || i.clue.split(' ').length > 3); for (const i of items) if (!good.includes(i)) for (let n = i.at; n <= i.to; n++) used.delete(n);
  return { items: good, used };
}
/** Kahoot, Quizizz, Blooket, Gimkit and home-made tables: a question column, option columns, and the right one by number, letter or text. */
export function fromQuizRows(rows, base = {}) {
  const at = rows.slice(0, 15).findIndex(r => { const h = [...r].map(x => tidy(x).toLowerCase()); return h.some(x => /^(question|question text|prompt|clue)\b/.test(x)) && h.filter(x => /^(?:option|choice|answer|wrong answer|incorrect answer)\s*[a-h1-8]\b/.test(x) || /^[a-h]$/.test(x)).length > 1; }); if (at < 0) return null;
  const h = [...rows[at]].map(x => tidy(x).toLowerCase()), Q = h.findIndex(x => /^(question|question text|prompt|clue)\b/.test(x) && !/type/.test(x)), O = h.flatMap((x, i) => (/^(?:option|choice|answer|wrong answer|incorrect answer)\s*[a-h1-8]\b/.test(x) || /^[a-h]$/.test(x) ? [i] : [])), C = h.findIndex(x => /^(correct|right|answer key|key)\b/.test(x) || x === 'answer'), G = h.findIndex(x => /^(category|topic|subject|skill)\b/.test(x)), L = h.findIndex(x => /^(level|difficulty)\b/.test(x));
  return rows.slice(at + 1).map(r => {
    const cells = O.map(i => marked(r[i])), options = cells.map(c => c.text).filter(Boolean), c = tidy(r[C]), n = /^(\d)\b/.exec(c); let answer = cells.find(x => x.on && x.text)?.text ?? '';
    if (!answer && C >= 0) answer = options.find(o => o.toLowerCase() === c.toLowerCase()) ?? (n ? cells[n[1] - 1]?.text : '') ?? ''; if (!answer && c) answer = pick(cells.map(x => x.text), c) || (/wrong|incorrect/.test(h[O[0]]) ? c : '');
    return { ...base, clue: tidy(r[Q]).slice(0, 300), answer, ...(options.length + (answer && !options.includes(answer) ? 1 : 0) > 1 && { choices: options.includes(answer) || !answer ? options : [answer, ...options] }), ...(G >= 0 && tidy(r[G]) && { category: tidy(r[G]) }), ...(L >= 0 && /^(easy|medium|hard)$/i.test(tidy(r[L])) && { difficulty: tidy(r[L]).toLowerCase() }), ...(r.image && { image: r.image }), ...(r.at != null && { at: r.at, to: r.at }) };
  }).filter(x => x.clue && (x.answer || x.choices));
}
/** Puts every picture into the frame of its question; what belongs to none is returned. */
export function attach(items, lines, pics) {
  const free = new Set(pics.keys()), give = (it, n) => { if (!it || it.image || !pics[n]) return false; it.image = pics[n]; free.delete(n); return true; };
  for (const i of items) if (i.pic != null) give(i, i.pic); const placed = items.filter(i => i.at != null).sort((a, b) => a.at - b.at), marks = lines.flatMap((l, at) => (l[0] === PIC ? [{ at, n: +l.slice(1) }] : [])).filter(m => free.has(m.n));
  const before = placed.length && marks.length && (placed[0].choices ? true : marks[0].at < placed[0].at);
  for (const m of marks) { if (give(placed.find(i => i.at <= m.at && m.at <= i.to), m.n)) continue; const next = placed.find(i => i.at > m.at), prev = placed.filter(i => i.to < m.at).at(-1), near = (i, d) => i && Math.abs((d > 0 ? i.at : i.to) - m.at) < 4; const order = before ? [near(next, 1) && next, near(prev, -1) && prev] : [near(prev, -1) && prev, near(next, 1) && next]; order.some(i => i && give(i, m.n)); }
  return [...free].map(n => pics[n]).filter(Boolean);
}
