/** The game's logo with its maker's name beneath it. */
import { logo } from './logo.js';
export const maker = '<span class="by"><i></i><span>by <b>CedTEKHub</b><sup>\u2122</sup></span><i></i></span>';
export const brand = (id, cls = '') => `<span class="brand ${cls}">${logo(id)}${maker}</span>`;
