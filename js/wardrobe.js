/** The rows a team dresses from: animal, coat, hat and the outfits it has earned. */
import { AVATARS, FURS, HATS, crewSvg, portrait } from './characters.js';
import { live } from './zh.js';
import { OUTFITS } from './shared/engine.js';
import { icon } from './art.js';
import { $, $$ } from './core.js';

const row = (key, all, label) => `<div class="wear" role="group" aria-label="${label}" data-row="${key}">${Object.entries(all).map(([id, l]) => `<button type="button" data-${key}="${id}" title="${l}" aria-label="${l}"></button>`).join('')}</div>`;
export const wardrobe = () => `<p class="note">${live('Choose your character')}</p>${row('avatar', AVATARS, 'Character')}<div data-coats><p class="note">${live('Kangaroo color')}</p>${row('fur', FURS, 'Kangaroo color')}</div><p class="note">${live('Hat')}</p>${row('hat', HATS, 'Hat')}<p class="note">${live('Outfits you earn by playing')}</p>${row('outfit', { none: 'No outfit', ...Object.fromEntries(Object.entries(OUTFITS).map(([id, o]) => [id, `${o.name}. ${o.how}`])) }, 'Outfit')}`;

export function fillWardrobe(root, t, owned = []) {
  if (!$('.wear', root)) return;   // a spectator watches without dressing the team
  const roo = t.avatar === 'roo', set = (b, html, on) => { b.innerHTML = html; b.setAttribute('aria-pressed', on); };
  $('[data-coats]', root).hidden = !roo;
  for (const b of $$('[data-avatar]', root)) set(b, portrait({ avatar: b.dataset.avatar, fur: t.fur }), b.dataset.avatar === t.avatar);
  if (roo) for (const b of $$('[data-fur]', root)) set(b, portrait({ avatar: 'roo', fur: b.dataset.fur }), b.dataset.fur === (t.fur ?? 'tan'));
  for (const b of $$('[data-hat]', root)) set(b, portrait({ avatar: t.avatar, fur: t.fur, hat: b.dataset.hat }), b.dataset.hat === (t.hat ?? 'none'));
  for (const b of $$('[data-outfit]', root)) {
    const o = b.dataset.outfit, locked = o !== 'none' && !owned.includes(o); b.classList.toggle('locked', locked);
    set(b, `${crewSvg({ avatar: t.avatar, fur: t.fur, outfit: o })}${locked ? `<i>${icon('lock')}</i>` : ''}`, o === (t.outfit ?? 'none'));
  }
}
