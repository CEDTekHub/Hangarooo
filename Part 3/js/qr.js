/** Join addresses and the QR codes that carry them. Kept away from the student page, which has no use for it. */
import qrcode from './vendor/qrcode.js';
export const here = (file, tail = '') => new URL(`${file}${tail}`, location.href.split(/[?#]/)[0]).href;
export const joinLink = code => here('student.html', `?room=${code}`);
export const qr = text => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ scalable: true, margin: 2 }); };
