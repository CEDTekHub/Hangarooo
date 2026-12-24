/** Traditional Chinese for a teacher's own questions: the browser's private translator where there is one, otherwise a list to fill in. */
import { $, esc, dialog, button, toast, plural, busy } from '../core.js';
const PAIRS = [['clue', 'clueZh'], ['definition', 'definitionZh']], todo = b => b.entries.flatMap(e => PAIRS.filter(([en, zh]) => e[en] && !e[zh]).map(([en, zh]) => ({ e, en, zh })));
export async function addChinese(bank, save) {
  const list = todo(bank); if (!list.length) return toast('Every question already has Chinese.', 'good');
  const can = 'Translator' in self && await self.Translator.availability({ sourceLanguage: 'en', targetLanguage: 'zh-Hant' }).then(a => a !== 'unavailable', () => false);
  const d = dialog({ title: 'Add Traditional Chinese', wide: true, body: `<div class="stack"><p>${plural(list.length, 'question has', 'questions have')} no Chinese yet. Answers stay in English.</p><p class="note" data-say role="status">${can ? 'This browser can translate them on this computer. Please read them before class, because automatic translations can be wrong.' : 'This browser cannot translate by itself, so type the Chinese here. Chrome on a computer can often do it for you.'}</p><div class="zhlist">${list.map((x, i) => `<label class="field"><span><b>${esc(x.e.answer)}</b> ${esc(x.e[x.en])}</span><input lang="zh-Hant" maxlength="300" data-i="${i}"></label>`).join('')}</div></div>`, actions: (can ? button('globe', 'Translate all', 'data-auto') : '') + button('check', 'Save Chinese', 'data-ok', 'go') });
  $('[data-auto]', d)?.addEventListener('click', ev => busy(ev.currentTarget, async () => {
    const say = t => { $('[data-say]', d).textContent = t; };
    try {
      const tr = await self.Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh-Hant', monitor: m => m.addEventListener('downloadprogress', e => say(`Getting the translator ready: ${Math.round(e.loaded * 100)}%`)) });
      for (const [i, x] of list.entries()) { if (!d.isConnected) return; const f = $(`[data-i="${i}"]`, d); if (!f.value) f.value = await tr.translate(x.e[x.en]); say(`${i + 1} of ${list.length} translated`); } tr.destroy?.(); say('Done. Please read them, change anything that sounds wrong, then save.');
    } catch { say('The translator stopped. Type the rest, or try again.'); }
  }));
  $('[data-ok]', d).onclick = () => { let n = 0; list.forEach((x, i) => { const v = $(`[data-i="${i}"]`, d).value.trim(); if (v) { x.e[x.zh] = v; n++; } }); d.close(); if (n) save(); };
}
