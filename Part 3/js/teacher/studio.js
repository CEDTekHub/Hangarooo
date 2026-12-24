import { $, $$, node, esc, button, iconButton, dialog, confirmBox, toast, attempt, busy, plural } from '../core.js';
import { checkEntry, keyOf, shuffle, DIFFICULTIES, LIMITS } from '../shared/engine.js';
import { drawPuzzle, watchPuzzle, blockRow } from '../panel.js';
import { maskOf } from '../shared/engine.js';
import * as B from './banks.js';
import { addChinese } from './translate.js';
import { dropZone, pickFiles, review } from './upload.js';
import { picture, sound } from './media.js';
import { importLines, toCsv, download, fileName, FIELDS } from './csv.js';

let openId = null;
export async function studio(api, root) {
  let lists = { sample: [], draft: [], cloud: [] }, bank = null, find = '', level = '';
  const ui = node(`<div class="studio"><aside class="sheet glass"><div class="rowline"><h2 class="grow">Word banks</h2>${iconButton('plus', 'New word bank', 'data-new')}</div><div class="banks"></div></aside><section class="sheet glass" data-main></section></div>`);
  root.replaceChildren(ui);
  async function reload() {
    const [s, c] = await Promise.all([B.loadSamples().catch(() => []), B.cloud(api).catch(() => [])]);
    lists = { sample: s, draft: B.drafts(), cloud: c }; const all = [...c, ...lists.draft, ...s];
    bank = all.find(b => b.id === openId) ?? all[0] ?? null; openId = bank?.id; draw();
  }
  const group = (title, list, none) => `<h3>${title}</h3>${list.map(b => `<button type="button" class="tile" data-bank="${esc(b.id)}" aria-pressed="${b === bank}"><span>${esc(b.name)}</span><small>${plural(b.entries.length, 'word')}</small></button>`).join('') || `<p class="note">${none}</p>`}`;
  function draw() {
    $('.banks', ui).innerHTML = group(api.local ? 'Saved in this browser' : 'Saved to your account', lists.cloud, 'Nothing saved yet.') + group('Drafts on this device', lists.draft, 'No drafts.') + group('Samples', lists.sample, 'Samples could not be loaded.');
    const m = $('[data-main]', ui); if (!bank) { m.innerHTML = '<p>Create a word bank to begin.</p>'; return; }
    const ro = bank.where === 'sample';
    m.innerHTML = `<div class="rowline"><h2 class="grow">${esc(bank.name)}</h2><span class="tag">${{ sample: 'Sample, read only', draft: 'Draft on this device', cloud: 'Saved to your account' }[bank.where]}</span></div>
      <div class="rowline">${ro ? button('copy', 'Make my own copy', 'data-act="copy"', 'go') : button('plus', 'Add word', 'data-act="add"', 'go') + button('edit', 'Bulk paste', 'data-act="paste"') + button('up', 'Upload files', 'data-act="import"') + (bank.where === 'draft' ? button('up', api.local ? 'Save to this browser' : 'Save to my account', 'data-act="cloud"') : '')}
      ${ro ? '' : button('globe', 'Add Chinese', 'data-act="chinese"')}${button('down', 'Export CSV', 'data-act="csv"', 'plain')}${button('down', 'Export JSON', 'data-act="json"', 'plain')}${button('check', 'Validate', 'data-act="validate"', 'plain')}${ro ? '' : button('shuffle', 'Shuffle', 'data-act="shuffle"', 'plain') + button('edit', 'Rename', 'data-act="rename"', 'plain') + button('trash', 'Delete bank', 'data-act="erase"', 'plain')}</div>
      <div data-zone></div><div class="rowline"><label class="grow"><input data-find type="search" placeholder="Search words, clues and categories" aria-label="Search" value="${esc(find)}"></label><label style="width:170px"><select data-level aria-label="Difficulty"><option value="">All levels</option>${DIFFICULTIES.map(d => `<option ${d === level ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
      <div class="words"></div>`;
    if (!ro) dropZone($('[data-zone]', m), { title: 'Add words from your files', files: upload }); rows();
  }
  function rows() {
    const ro = bank.where === 'sample', f = find.toLowerCase();
    const list = bank.entries.map((e, i) => [e, i]).filter(([e]) => (!level || e.difficulty === level) && (!f || `${e.answer} ${e.category} ${e.clue ?? ''} ${e.definition ?? ''}`.toLowerCase().includes(f)));
    $('.words', ui).innerHTML = list.length ? `<table><thead><tr><th>Word or phrase</th><th>Level</th><th>Category</th><th>Clue</th><th></th></tr></thead><tbody>${list.map(([e, i]) => `<tr data-i="${i}"><td>${e.image ? `<img class="mini" alt="" data-pic="${i}">` : ''}${esc(e.answer)}${e.choices ? ' <span class="tag">choices</span>' : ''}${e.audio ? ' <span class="tag">audio</span>' : ''}</td><td><span class="tag ${e.difficulty}">${e.difficulty}</span></td><td>${esc(e.category)}</td><td>${esc(e.clue || e.definition || '')}${e.clueZh || e.definitionZh ? `<small class="zh" lang="zh-Hant">${esc(e.clueZh || e.definitionZh)}</small>` : ''}</td><td><div class="acts">${iconButton('eye', 'Preview puzzle', 'data-row="view"')}${ro ? '' : iconButton('edit', 'Edit', 'data-row="edit"') + iconButton('copy', 'Duplicate', 'data-row="dup"') + iconButton('trash', 'Delete', 'data-row="del"')}</div></td></tr>`).join('')}</tbody></table>` : `<p class="note">${bank.entries.length ? 'No words match.' : 'This bank is empty. Add a word, paste a list, or upload a file.'}</p>`;
    for (const p of $$('[data-pic]', ui)) p.src = bank.entries[+p.dataset.pic].image;
  }
  const keep = msg => attempt(() => B.save(api, bank), msg).then(ok => { if (ok) draw(); return ok; });
  function take({ good, bad }) {
    const have = new Set(bank.entries.map(keyOf)), add = good.filter(e => !have.has(keyOf(e))), space = LIMITS.entries - bank.entries.length;
    bank.entries.push(...add.slice(0, space)); keep();
    dialog({ title: `${plural(Math.min(add.length, space), 'word')} added`, body: `<div class="stack">${good.length - add.length ? `<p>${plural(good.length - add.length, 'word')} already in this bank.</p>` : ''}${bad.length ? `<p>Not added:</p><ul style="padding-left:20px">${bad.slice(0, 30).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '<p>Every row was accepted.</p>'}</div>`, actions: button('', 'Done', 'data-close', 'go') });
  }
  async function upload(files) {
    const r = await review(files, { have: new Set(bank.entries.map(keyOf)), space: LIMITS.entries - bank.entries.length }); if (!r) return;
    bank.entries.push(...r.entries); if (!await keep(`${plural(r.entries.length, 'word')} added`)) bank.entries.splice(-r.entries.length);
  }
  const ask = (title, value, yes) => new Promise(res => { const d = dialog({ title, body: `<label class="field"><span>Name</span><input maxlength="80" value="${esc(value)}"></label>`, actions: button('', yes, 'data-ok', 'go') }); let v = null; const ok = () => { v = $('input', d).value.trim(); if (v) d.close(); }; $('[data-ok]', d).onclick = ok; $('input', d).onkeydown = e => { if (e.key === 'Enter') ok(); }; d.addEventListener('close', () => res(v)); });
  const act = {
    async copy() { bank = B.blank(`${bank.name} (my copy)`.slice(0, 80), structuredClone(bank.entries)); if (await attempt(() => B.save(api, bank), 'Copied to your drafts')) { openId = bank.id; reload(); } },
    add() { editor(api, null, e => { bank.entries.unshift(e); keep('Word added'); }); },
    paste() { const d = dialog({ title: 'Bulk paste', body: '<div class="stack"><p class="note">One word per line. Add a clue, category and level after a | if you like, or paste straight from a spreadsheet.</p><textarea rows="9" placeholder="volcano | A mountain that can erupt | Geography | medium"></textarea></div>', actions: button('', 'Add words', 'data-ok', 'go') }); $('[data-ok]', d).onclick = () => { const r = importLines($('textarea', d).value); d.close(); take(r); }; },
    import() { pickFiles(upload); },
    async cloud() { const old = { ...bank }; const next = { ...bank, where: 'cloud' }; if (await attempt(() => B.save(api, next), api.local ? 'Saved in this browser' : 'Saved to your account')) { await B.erase(api, old); reload(); } },
    csv() { download(`${fileName(bank.name)}.csv`, toCsv([FIELDS, ...bank.entries.map(e => FIELDS.map(f => (Array.isArray(e[f]) ? e[f].join(' | ') : e[f] ?? '')))]), 'text/csv'); if (bank.entries.some(e => e.image || e.audio)) toast('CSV leaves out picture and audio clues. Export JSON to keep them.'); },
    chinese: () => addChinese(bank, () => keep('Chinese questions saved')),
    json() { download(`${fileName(bank.name)}.json`, JSON.stringify({ name: bank.name, entries: bank.entries }, null, 2), 'application/json'); },
    validate() { const out = []; const seen = new Set(); for (const e of bank.entries) { const c = checkEntry(e), k = keyOf(e); [...c.errors, ...c.warnings, ...(seen.has(k) ? ['Appears twice.'] : [])].forEach(m => out.push(`<li><b>${esc(e.answer)}</b>: ${esc(m)}</li>`)); seen.add(k); } dialog({ title: out.length ? `${plural(out.length, 'thing')} to check` : 'All words are ready', body: out.length ? `<ul style="padding-left:20px;display:grid;gap:6px">${out.join('')}</ul>` : `<p>${plural(bank.entries.length, 'word')} checked.</p>` }); },
    shuffle() { bank.entries = shuffle(bank.entries); keep('Shuffled'); },
    async rename() { const n = await ask('Rename word bank', bank.name, 'Rename'); if (n) { bank.name = n; if (await keep()) reload(); } },
    async erase() { if (await confirmBox('Delete word bank?', `"${bank.name}" and its ${plural(bank.entries.length, 'word')} will be deleted.`, 'Delete')) { await attempt(() => B.erase(api, bank), 'Deleted'); openId = null; reload(); } }
  };
  ui.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('new' in b.dataset) { const n = await ask('New word bank', '', 'Create'); if (n) { bank = B.blank(n); await attempt(() => B.save(api, bank)); openId = bank.id; reload(); } return; }
    if (b.dataset.bank) { openId = b.dataset.bank; bank = [...lists.cloud, ...lists.draft, ...lists.sample].find(x => x.id === openId); find = level = ''; return draw(); }
    if (b.dataset.act) return busy(b, () => act[b.dataset.act]());
    if (b.dataset.row) {
      const i = +b.closest('tr').dataset.i, w = bank.entries[i];
      if (b.dataset.row === 'view') preview(w);
      if (b.dataset.row === 'edit') editor(api, w, n => { bank.entries[i] = n; keep('Saved'); });
      if (b.dataset.row === 'dup') editor(api, { ...w }, n => { bank.entries.splice(i + 1, 0, n); keep('Duplicated'); }, 'Duplicate word');
      if (b.dataset.row === 'del') { bank.entries.splice(i, 1); keep(`Deleted ${w.answer}`); }
    }
  });
  ui.addEventListener('input', e => { if ('find' in e.target.dataset) { find = e.target.value; rows(); } if ('level' in e.target.dataset) { level = e.target.value; rows(); } });
  await reload();
}
export function preview(w) {
  const d = dialog({ title: 'Puzzle preview', wide: true, body: `<div class="stack" style="text-align:center;justify-items:center"><span class="tag">${esc(w.category)}</span>${w.image ? '<div class="media"><img alt="Picture clue"></div>' : ''}<p style="font-size:1.25rem">${esc(w.clue || w.definition || 'Guess the word!')}</p>${w.choices ? `<div class="opts" style="width:100%" data-n="${w.choices.length}">${w.choices.map((c, i) => `<div class="opt o${i}" style="--i:${i}"><b>${'ABCDEF'[i]}</b><span>${esc(c)}</span></div>`).join('')}</div>` : '<div style="width:100%;height:150px"><div class="puzzle" data-max="72"></div></div>'}${w.parts ? blockRow(w.parts) : ''}${button('eye', 'Show answer', 'data-flip', 'go')}</div>` });
  if (w.image) $('img', d).src = w.image; const p = $('.puzzle', d), blocks = $('.blocks', d); if (p) watchPuzzle(p); let on = false; const paint = () => { if (blocks) blocks.hidden = !on; p ? drawPuzzle(p, on ? w.answer : maskOf(w.answer, ''), '', w.parts && w.parts.replaceAll('+', '') === w.answer ? w.parts.split('+').map(x => x.length) : null) : $$('.opt', d).forEach((o, i) => o.classList.toggle('yes', on && w.choices[i] === w.answer)); }; paint();
  $('[data-flip]', d).onclick = () => { on = !on; $('[data-flip] span', d).textContent = on ? 'Hide answer' : 'Show answer'; paint(); };
}
const bytes = async f => new Uint8Array(await f.arrayBuffer());

export function editor(api, entry, done, title) {
  const w = { difficulty: 'medium', ...entry }, f = (k, label, area) => `<label class="field"><span>${label}</span>${area ? `<textarea name="${k}" maxlength="300" rows="2">${esc(w[k])}</textarea>` : `<input name="${k}" maxlength="${k === 'answer' ? 60 : 300}" value="${esc(w[k])}">`}</label>`, others = (w.choices ?? []).filter(c => c.toLowerCase() !== String(w.answer).toLowerCase());
  const d = dialog({ title: title ?? (entry ? 'Edit word' : 'Add word'), wide: true, body: `<form class="stack">${f('answer', 'Word, phrase or right answer')}<div class="grid2"><label class="field"><span>Wrong choices, one per line (leave empty to spell the word)</span><textarea name="wrong" rows="3" maxlength="330">${esc(others.join('\n'))}</textarea></label>${f('parts', 'Building blocks, such as sun+flower (optional)')}</div><div class="grid2">${f('category', 'Category')}${f('subject', 'Subject')}${f('grade', 'Grade level')}<label class="field"><span>Difficulty</span><select name="difficulty">${DIFFICULTIES.map(x => `<option ${x === w.difficulty ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div><div class="grid2">${f('clue', 'Clue shown during play', 1)}${f('clueZh', 'Clue in Traditional Chinese (optional)', 1)}${f('definition', 'Definition', 1)}${f('definitionZh', 'Definition in Traditional Chinese (optional)', 1)}</div><div class="grid2">${f('example', 'Example sentence', 1)}${f('explanation', 'Explanation after the round', 1)}</div>
    <div class="grid2"><div class="field"><span>Picture clue</span><div class="rowline">${button('up', 'Choose picture', 'data-img', 'plain')}<span data-imgbox></span></div></div><div class="field"><span>Audio clue (first 25 seconds)</span><div class="rowline">${button('sound', 'Choose audio', 'data-aud', 'plain')}<span data-audbox></span></div></div></div><p class="feedback bad" role="alert"></p></form>`, actions: button('eye', 'Preview', 'data-prev', 'plain') + button('check', 'Save word', 'data-ok', 'go') });
  const read = () => { const { wrong, ...v } = Object.fromEntries(new FormData($('form', d))), list = wrong.split('\n').map(x => x.trim()).filter(Boolean); return { ...w, ...v, choices: list.length ? [v.answer, ...list] : undefined }; };
  const media = () => { $('[data-imgbox]', d).innerHTML = w.image ? `<img alt="" style="height:46px;border-radius:8px;vertical-align:middle"> ${iconButton('trash', 'Remove picture', 'data-noimg')}` : ''; if (w.image) $('[data-imgbox] img', d).src = w.image; $('[data-audbox]', d).innerHTML = w.audio ? `<span class="tag">Added</span> ${iconButton('trash', 'Remove audio', 'data-noaud')}` : ''; }; media();
  const ok = () => { const c = checkEntry(read()); if (!c.ok) { $('[role=alert]', d).textContent = c.errors[0]; return; } d.close(); done(c.entry); c.warnings.forEach(m => toast(m)); };
  $('form', d).onsubmit = e => { e.preventDefault(); ok(); };
  d.addEventListener('click', e => {
    const h = s => e.target.closest(s);
    if (h('[data-ok]')) ok();
    if (h('[data-prev]')) { const c = checkEntry(read()); c.ok ? preview(c.entry) : toast(c.errors[0], 'bad'); }
    if (h('[data-noimg]')) { delete w.image; media(); } if (h('[data-noaud]')) { delete w.audio; media(); }
    if (h('[data-img]')) pickFiles(async ([x]) => { const u = await attempt(async () => { if (x.size > 60e6) throw Object.assign(new Error('That picture is over 60 MB.'), { code: 'size' }); return picture(await bytes(x)); }); if (u) { w.image = u; media(); } }, { many: false });
    if (h('[data-aud]')) pickFiles(async ([x]) => { const u = await attempt(async () => { if (x.size > 60e6) throw Object.assign(new Error('That sound is over 60 MB.'), { code: 'size' }); return sound(await bytes(x)); }); if (u) { w.audio = u.url; media(); if (u.cut) toast(`Only the first ${u.seconds} seconds were kept.`); } }, { many: false });
  });
}
