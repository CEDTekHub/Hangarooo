/** The drop zone, and the window where a teacher checks what was found before anything is saved. */
import { $, $$, node, esc, button, dialog, toast, plural } from '../core.js';
import { icon } from '../art.js';
import { checkEntry, keyOf, shuffle, LIMITS } from '../shared/engine.js';
import { readFile } from './files.js';
import { stopReader } from './lift.js';
import { picture } from './media.js';

export function pickFiles(use, { accept = '', many = true } = {}) { const i = node(`<input type="file" ${many ? 'multiple' : ''} ${accept ? `accept="${accept}"` : ''}>`); i.onchange = () => i.files.length && use([...i.files]); i.click(); }
export function dropZone(host, { title = 'Upload files', files }) {
  host.innerHTML = `<div class="zone">${icon('up')}<div><b>${esc(title)}</b><p>Word, PowerPoint, Excel, PDF, text, scans, photos, pictures or sounds. Questions, choices and pictures are filled in for you.</p></div>${button('file', 'Choose files', 'data-pick', 'go')}</div>`; const z = host.firstElementChild; let depth = 0;
  $('[data-pick]', z).onclick = () => pickFiles(files);
  z.addEventListener('dragenter', e => { e.preventDefault(); depth++; z.classList.add('over'); }); z.addEventListener('dragleave', () => { if (--depth < 1) z.classList.remove('over'); }); z.addEventListener('dragover', e => e.preventDefault());
  z.addEventListener('drop', e => { e.preventDefault(); depth = 0; z.classList.remove('over'); if (e.dataTransfer.files.length) files([...e.dataTransfer.files]); });
}
/* a file dropped beside the zone must not replace the page */
for (const t of ['dragover', 'drop']) addEventListener(t, e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });

const still = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
/** A picture travels from one place on the screen to another and becomes the picture in the frame. */
function fly(src, from, frame, delay = 0) {
  const to = frame.getBoundingClientRect(); if (still() || !from?.width || to.bottom < 0 || to.top > innerHeight) return; frame.classList.add('waiting');
  const g = Object.assign(new Image(), { src, className: 'ghost', alt: '' }); g.style.cssText = `width:${to.width}px;height:${to.height}px`; (frame.closest('dialog') ?? document.body).append(g); const home = g.getBoundingClientRect(), at = (r, x = '') => `translate(${r.x - home.x + (r.width - to.width) / 2}px,${r.y - home.y + (r.height - to.height) / 2}px) ${x}`, land = () => { if (!g.isConnected) return; g.remove(); frame.classList.remove('waiting'); frame.classList.add('land'); setTimeout(() => frame.classList.remove('land'), 520); };
  const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 40, width: (from.width + to.width) / 2, height: (from.height + to.height) / 2 };
  g.animate([{ transform: at(from, `scale(${Math.min(1, from.width / to.width)}) rotate(-7deg)`), opacity: 0 }, { opacity: 1, offset: .12 }, { transform: at(mid, 'scale(1.14) rotate(4deg)'), offset: .55 }, { transform: at(to) }], { duration: 720, delay, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }).onfinish = land; setTimeout(land, delay + 1200);
}
const LETTER = 'ABCDEF';

/** Reads the files, puts every question, its choices and its picture into a card, and resolves with {name, entries}, or null when cancelled. */
export function review(files, { have = new Set(), space = LIMITS.entries } = {}) {
  return new Promise(done => {
    const rows = [], tray = [], notes = []; let result = null, name = '', open = true, busy = true, picked = null, next = 0;
    const d = dialog({ title: 'Check your questions', wide: true, body: `<div class="lift"><div class="srcs">${files.map((f, i) => `<span class="src" data-src="${i}"><i>${esc((f.name.split('.').pop() || '?').slice(0, 4).toUpperCase())}</i><span>${esc(f.name)}<small>Waiting</small></span></span>`).join('')}</div><div class="bar1"><i></i></div><p role="status">Opening your files</p><div data-notes></div>
      <div class="rowline tools" hidden>${button('check', 'Make choices for every question', 'data-fill', 'plain')}</div><div class="tray" hidden><p><b>Pictures without a question.</b> Drag one into a frame, or tap it and then tap the frame.</p></div><div class="found qcards"></div></div>`, actions: button('', 'Cancel', 'data-close', 'plain') + button('check', 'Add questions', 'data-ok', 'go') });
    const ok = $('[data-ok]', d), box = $('.found', d), shelf = $('.tray', d), say = t => { $('[role=status]', d).textContent = t; }, bar = f => $('.bar1 i', d).style.setProperty('--at', f); ok.disabled = true;
    d.addEventListener('close', () => { open = false; stopReader(); done(result); });
    const judge = (r, seen) => { const c = checkEntry(r.e), k = keyOf(c.entry); r.why = r.e.choices && !r.e.answer ? 'Tap the letter of the right answer.' : !c.ok ? (r.e.answer || !(r.e.image || r.e.audio) ? c.errors[0] : `Type the answer for this ${r.e.image ? 'picture' : 'sound'}.`) : have.has(k) ? 'Already in this bank.' : r.on && seen.has(k) ? 'Appears twice.' : ''; if (r.on) seen.add(k); };
    const all = () => {
      const seen = new Set(); for (const r of rows) { judge(r, seen); r.el.classList.toggle('off', !r.on); r.el.classList.toggle('wrong', r.on && !!r.why); $('.why', r.el).textContent = r.on ? r.why : ''; }
      const n = rows.filter(r => r.on && !r.why).length, left = rows.filter(r => r.on && r.why).length; ok.disabled = busy || !n; $('span', ok).textContent = n ? `Add ${plural(n, 'question')}` : 'Add questions'; $('.tools', d).hidden = busy || rows.length < 3 || !rows.some(r => !r.e.choices && r.e.answer);
      if (!busy) say(rows.length ? `${plural(rows.length, 'question')} found in ${files.length === 1 ? files[0].name : plural(files.length, 'file')}.${left ? ` ${plural(left, 'ticked question needs', 'ticked questions need')} a change and will be left out until then.` : ''}` : tray.length ? 'Only pictures were found.' : files.length === 1 ? 'No questions could be taken from this file.' : 'No questions could be taken from these files.');
    };
    const inside = e => (e.choices ? `<div class="qopts">${e.choices.map((c, i) => `<div class="qopt ${c && c === e.answer ? 'right' : ''}"><button type="button" data-right="${i}" aria-label="${LETTER[i]} is the right answer" aria-pressed="${!!c && c === e.answer}">${LETTER[i]}</button><input data-c="${i}" maxlength="60" value="${esc(c)}" placeholder="Choice ${LETTER[i]}" aria-label="Choice ${LETTER[i]}"></div>`).join('')}</div>` : `<input data-f="answer" maxlength="60" value="${esc(e.answer)}" placeholder="Answer" aria-label="Answer">`);
    const face = r => { const f = $('.frame', r.el); f.classList.toggle('has', !!r.e.image); f.innerHTML = r.e.image ? '<img alt="">' : '<span>Add a picture</span>'; if (r.e.image) $('img', f).src = r.e.image; f.setAttribute('aria-label', r.e.image ? 'Picture of this question. Tap to move it.' : 'Add a picture'); };
    const body = r => { $('.how', r.el).innerHTML = inside(r.e); $('[data-mk]', r.el).textContent = r.e.choices ? 'Spell it instead' : 'Add choices'; };
    function card(e) {
      const r = { e: { ...e, answer: e.answer ?? '', clue: e.clue || e.definition || '' }, id: next++, on: !!(e.answer || e.choices) }; if (e.definition === r.e.clue) delete r.e.definition; if (r.e.choices) { r.e.choices = r.e.choices.slice(0, 6); if (r.e.answer && !r.e.choices.includes(r.e.answer)) r.e.choices[r.e.choices.length - 1] = r.e.answer; }
      r.el = node(`<article class="qcard" data-i="${r.id}"><div class="pside"><button type="button" class="frame"></button><label class="check"><input type="checkbox" ${r.on ? 'checked' : ''}><span>Use it</span></label>${r.e.audio ? button('sound', 'Play', 'data-play', 'plain') : ''}</div><div class="fields"><textarea data-f="clue" maxlength="300" rows="2" placeholder="Question or clue" aria-label="Question or clue">${esc(r.e.clue)}</textarea><div class="how"></div><button type="button" class="link" data-mk></button></div><p class="why" role="alert"></p></article>`); face(r); body(r); rows.push(r); return r;
    }
    const shelve = () => { shelf.hidden = !tray.length; $$('.frame', shelf).forEach(x => x.remove()); tray.forEach((p, i) => { const f = node(`<button type="button" class="frame has" data-t="${i}" aria-label="Picture ${i + 1}. Tap to move it."><img alt=""></button>`); $('img', f).src = p; shelf.append(f); }); };
    /* a place a picture can be: a question's frame, or a spot on the tray */
    const spot = el => { const f = el?.closest?.('.frame'); if (f?.dataset.t != null) return { f, get: () => tray[+f.dataset.t], set: v => { v ? tray.splice(+f.dataset.t, 1, v) : tray.splice(+f.dataset.t, 1); } }; const r = f && rows.find(x => x.el.contains(f)); return r ? { f, r, get: () => r.e.image, set: v => { v ? r.e.image = v : delete r.e.image; } } : el?.closest?.('.tray') ? { f: shelf, get: () => null, set: v => { if (v) tray.push(v); } } : null; };
    function move(a, b, from) { if (!a || !b || a.f === b.f || (!a.r && !b.r)) return; const x = a.get(), y = b.get(); if (!x) return; if (!b.r && b.f !== shelf) return; from ??= a.f.getBoundingClientRect(); b.set(x); a.set(y); for (const q of [a, b]) if (q.r) face(q.r); shelve(); if (b.r) { if (!b.r.on && b.r.e.answer) { b.r.on = true; $('[type=checkbox]', b.r.el).checked = true; } fly(x, from, b.f); } all(); }
    const unpick = () => { picked?.f.classList.remove('picked'); picked = null; d.classList.remove('picking'); };
    let drag = null;
    d.addEventListener('pointerdown', e => { const s = spot(e.target.closest('.frame')); if (!s?.get() || e.button) return; drag = { s, x: e.clientX, y: e.clientY, id: e.pointerId }; });
    d.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return; if (!drag.g) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return; unpick(); const r = drag.s.f.getBoundingClientRect(); drag.g = Object.assign(new Image(), { src: drag.s.get(), className: 'ghost', alt: '' }); drag.g.style.cssText = `width:${r.width}px;height:${r.height}px`; d.append(drag.g); drag.home = drag.g.getBoundingClientRect(); drag.s.f.setPointerCapture?.(drag.id); }
      const h = drag.home; drag.g.style.transform = `translate(${e.clientX - h.x - h.width / 2}px,${e.clientY - h.y - h.height / 2}px) rotate(3deg)`; const to = spot(document.elementFromPoint(e.clientX, e.clientY)); if (to?.f !== drag.hot) { drag.hot?.classList.remove('hot'); drag.hot = to?.f; drag.hot?.classList.add('hot'); } const b = $('.dlg-body', d), v = b.getBoundingClientRect(); if (e.clientY > v.bottom - 50) b.scrollTop += 14; else if (e.clientY < v.top + 50) b.scrollTop -= 14;
    });
    const drop = e => { if (!drag || e.pointerId !== drag.id) return; const g = drag; drag = null; g.hot?.classList.remove('hot'); if (!g.g) return; const r = g.g.getBoundingClientRect(); g.g.remove(); d.dataset.dragged = '1'; setTimeout(() => delete d.dataset.dragged, 60); if (e.type === 'pointerup') move(g.s, spot(document.elementFromPoint(e.clientX, e.clientY)), r); };
    d.addEventListener('pointerup', drop); d.addEventListener('pointercancel', drop);
    const of = e => rows.find(r => r.id === +e.target.closest('[data-i]')?.dataset.i);
    box.addEventListener('input', e => {
      const r = of(e), t = e.target; if (!r) return; if (t.type === 'checkbox') r.on = t.checked; else if (t.dataset.c) { const was = r.e.choices[+t.dataset.c]; r.e.choices[+t.dataset.c] = t.value; if (was && was === r.e.answer) r.e.answer = t.value; } else { r.e[t.dataset.f] = t.value; if (t.dataset.f === 'answer' && !r.on && t.value.trim()) { r.on = true; $('[type=checkbox]', r.el).checked = true; } } all();
    });
    const turn = list => { let n = 0; const pool = [...new Set(rows.filter(r => !r.e.choices && r.e.answer.trim()).map(r => r.e.answer.trim()))]; for (const r of list) { const a = r.e.answer.trim(), more = shuffle(pool.filter(x => x.toLowerCase() !== a.toLowerCase())).sort((p, q) => Math.abs(p.length - a.length) - Math.abs(q.length - a.length)).slice(0, 3); if (more.length < 3 && list.length > 1) continue; while (more.length < 3) more.push(''); r.made = shuffle([a, ...more]); n++; } for (const r of list) if (r.made) { r.e.choices = r.made; delete r.made; body(r); } return n; };
    d.addEventListener('click', e => {
      if (d.dataset.dragged) return; const t = e.target, r = of(e);
      if (t.closest('[data-play]')) return void new Audio(r.e.audio).play();
      if (t.closest('[data-fill]')) { const n = turn(rows.filter(x => !x.e.choices && x.e.answer.trim())); toast(n ? `Choices made for ${plural(n, 'question')} from your other answers` : 'Four different answers are needed to make choices.'); return all(); }
      if (t.closest('[data-mk]')) { if (r.e.choices) delete r.e.choices; else turn([r]); body(r); return all(); }
      if (t.closest('[data-right]')) { const i = +t.closest('[data-right]').dataset.right; if (!r.e.choices[i].trim()) return toast('Type this choice first.'); r.e.answer = r.e.choices[i]; if (!r.on) { r.on = true; $('[type=checkbox]', r.el).checked = true; } body(r); return all(); }
      const s = t.closest('.frame') ? spot(t.closest('.frame')) : picked && t.closest('.tray') ? spot(shelf) : null; if (!s) return;
      if (picked) { const p = picked; unpick(); return move(p, s); } if (s.get()) { picked = s; s.f.classList.add('picked'); d.classList.add('picking'); return; }
      pickFiles(async ([x]) => { try { if (x.size > 60e6) throw Object.assign(new Error('That picture is over 60 MB.'), { code: 'file' }); s.set(await picture(new Uint8Array(await x.arrayBuffer()))); face(s.r); all(); } catch (err) { toast(err.code === 'file' ? err.message : 'That picture could not be opened.', 'bad'); } }, { many: false });
    });
    ok.onclick = () => { const entries = rows.filter(r => r.on && !r.why).map(r => checkEntry(r.e).entry); if (entries.length > space) toast(`A word bank holds ${LIMITS.entries} questions. The first ${space} were used.`); result = { name: name || 'Uploaded questions', entries: entries.slice(0, space) }; d.close(); };
    (async () => {
      for (const [i, f] of files.entries()) {
        if (!open) return; const src = $(`[data-src="${i}"]`, d), tell = t => { const m = /(\d+) of (\d+)$/.exec(t); $('small', src).textContent = m ? `Page ${m[1]} of ${m[2]}` : t; say(t); bar((i + (m ? m[1] / m[2] * .95 : .4)) / files.length); }; src.classList.add('busy'); tell(`Opening ${f.name}`); $('small', src).textContent = 'Opening'; let found = 0;
        try {
          const r = await readFile(f, 0, t => open && tell(t)); if (!open) return; name ||= (r.name || (files.length > 1 && r.items.length === 1 ? '' : f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))).slice(0, 80); notes.push(...r.notes);
          const room = r.items.filter(x => !(x.spare && !x.answer)), add = room.slice(0, LIMITS.entries - rows.length); if (add.length < room.length) notes.push(`Only the first ${LIMITS.entries} questions are shown.`); tray.push(...r.items.filter(x => x.spare && !x.answer).map(x => x.image)); found = add.length;
          const from = $('i', src).getBoundingClientRect(), fresh = add.map(card); fresh.forEach((c, n) => { c.el.style.animationDelay = `${Math.min(n, 10) * .05}s`; }); box.append(...fresh.map(c => c.el)); shelve(); all(); const seen = fresh.filter(c => c.e.image && c.el.getBoundingClientRect().top < innerHeight).slice(0, 14); seen.forEach((c, n) => fly(c.e.image, from, $('.frame', c.el), 160 + n * 90));
        } catch (e) { src.classList.add('bad'); notes.push(`${f.name}: ${e.code === 'file' ? e.message : 'This file could not be read.'}`); if (e.code !== 'file') console.warn(f.name, e); }
        src.classList.remove('busy'); $('small', src).textContent = src.classList.contains('bad') ? 'Could not be read' : plural(found, 'question'); bar((i + 1) / files.length);
        $('[data-notes]', d).innerHTML = notes.length ? `<ul class="note" style="padding-left:20px">${[...new Set(notes)].slice(0, 12).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
      }
      busy = false; $('.bar1', d).hidden = true; all(); stopReader();
    })();
  });
}
