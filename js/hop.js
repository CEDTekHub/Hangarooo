/** How the crew travels: crouch, leap, land. Ears and tail trail behind the body, dust puffs up and the bridge dips under the weight. */
const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
const lite = () => document.documentElement.classList.contains('lite');
const put = (x, y) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;

/** Repeat one hop's frames n times across the whole animation. */
const times = (n, frames) => Array.from({ length: n }, (_, i) => frames.map(([o, transform, easing]) => ({ offset: Math.min(1, (i + o) / n), transform, ...(easing && { easing }) }))).flat();
const UP = 'cubic-bezier(.15,.6,.4,1)', DOWN = 'cubic-bezier(.6,0,.85,.4)';

/** Move `at` from x0 to x1 (the same place is a jump of joy). path(x) is the height of the ground. Returns the length in ms. */
export function hop(svg, x0, x1, path) {
  const at = svg.querySelector('.roo-at'), body = svg.querySelector('.roo-hop'); stopHop(svg);
  if (!at.animate || calm() || document.hidden) return 0;
  const far = Math.abs(x1 - x0), n = far < 4 ? 1 : Math.min(4, Math.max(1, Math.round(far / 78))), one = n > 2 ? 380 : 500, duration = n * one, dir = Math.sign(x1 - x0), stride = far / n;
  const h = +svg.dataset.h, room = h * .72 / (Math.min(h, 330) / 300 * .74) - 250;   // a shallow picture gets a lower leap, so the ears stay in it
  const H = Math.min(100, 46 + stride * .42, Math.max(38, room + 14)), lean = dir * Math.min(11, stride * .13), run = svg.hopping = [], go = (el, frames, o = {}) => el && run.push(el.animate(frames, { duration, ...o }));
  const X = i => x0 + (x1 - x0) * i / n;
  go(at, Array.from({ length: n }, (_, i) => [[i + .22, X(i)], [i + .52, (X(i) + X(i + 1)) / 2], [i + .82, X(i + 1)]]).flat().map(([o, x]) => ({ offset: o / n, transform: put(x, path(x)) })).concat({ offset: 1, transform: put(x1, path(x1)) }).toSpliced(0, 0, { offset: 0, transform: put(x0, path(x0)) }));
  go(body, times(n, [[0, 'none', 'ease-out'], [.2, `translateY(0) rotate(${lean * .5}deg) scale(1.13,.8)`, UP], [.34, `translateY(${-H * .62}px) rotate(${lean}deg) scale(.9,1.15)`, 'ease-out'], [.52, `translateY(${-H}px) rotate(${lean * .3}deg) scale(.98,1.04)`, DOWN], [.72, `translateY(${-H * .5}px) rotate(${-lean * .6}deg) scale(.93,1.1)`, 'linear'], [.82, `translateY(0) rotate(0) scale(1.17,.77)`, 'ease-out'], [.93, 'translateY(0) rotate(0) scale(.97,1.05)'], [1, 'none']]));
  go(svg.querySelector('.roo-shade'), times(n, [[0, 'none'], [.2, 'scale(1.1)'], [.52, 'scale(.5)'], [.82, 'scale(1.2)'], [1, 'none']]));
  if (!lite()) {
    const swing = (sel, a) => svg.querySelectorAll(sel).forEach(el => go(el, times(n, a.map(([o, d]) => [o, `rotate(${d}deg)`]))));
    swing('.roo-hop .cr-leg', [[0, 0], [.2, 0], [.36, -34], [.56, -20], [.74, 9], [.82, 0], [1, 0]]);
    swing('.roo-hop .cr-tail', [[0, 0], [.2, -9], [.36, 19], [.56, 6], [.74, -20], [.86, 11], [1, 0]]);
    svg.querySelectorAll('.roo-hop .cr-ear').forEach(el => { const s = el.classList.contains('r') ? 1 : -1; go(el, times(n, [[0, 'none'], [.2, `rotate(${-5 * s}deg)`], [.36, `rotate(${17 * s}deg)`], [.56, `rotate(${5 * s}deg)`], [.74, `rotate(${-13 * s}deg)`], [.88, `rotate(${10 * s}deg)`], [1, 'none']])); });
    svg.querySelectorAll('.puffs circle').forEach((el, i) => { const s = i % 2 ? 1 : -1, w = 16 + i * 5; go(el, Array.from({ length: n }, (_, k) => [[k + .8, 0, 0, .3], [k + .82, .85, 4 * s, .5], [k + .999, 0, w * s, 1.5]]).flat().map(([o, opacity, x, k]) => ({ offset: o / n, opacity, transform: `translate(${x}px,${-i * 1.2}px) scale(${k})` }))); });
    const dip = svg.querySelector('.deck'); go(dip, times(n, [[0, 'none'], [.8, 'none'], [.86, 'translateY(5px)'], [.94, 'translateY(-2px)'], [1, 'none']]));
  }
  run.end = performance.now() + duration; return duration;
}
export function stopHop(svg) { svg.hopping?.forEach(a => a.cancel()); svg.hopping = null; }
/** Where the character is drawn right now, even halfway through a leap. */
export const where = svg => new DOMMatrixReadOnly(getComputedStyle(svg.querySelector('.roo-at')).transform).e;

/** A new joey springs up, turns a somersault and tucks itself in again. */
export function popJoey(svg) {
  const j = svg.querySelector('.roo-hop .joey'); if (!j?.animate || calm() || document.hidden) return;
  j.animate([[0, 'translateY(70px) scale(.5)', 'ease-out'], [.2, 'translateY(-250px) rotate(-20deg) scale(1.25)', 'ease-in-out'], [.38, 'translateY(-300px) rotate(180deg) scale(1.3)', 'ease-in-out'], [.56, 'translateY(-250px) rotate(360deg) scale(1.25)', 'ease-in'], [.7, 'translateY(12px) rotate(360deg) scale(1.15,.8)', 'ease-out'], [.82, 'translateY(-40px) rotate(360deg)', 'ease-in'], [1, 'rotate(360deg)']].map(([offset, transform, easing]) => ({ offset, transform, ...(easing && { easing }) })), { duration: 1700 });
}
