/** Pictures and sounds of any kind the browser or our decoders can open, made small enough for a class of phones. */
import { LIMITS } from '../shared/engine.js';
const bad = m => Object.assign(new Error(m), { code: 'file' });
const has = (u, at, s) => [...s].every((c, i) => u[at + i] === c.charCodeAt(0));

/** What a file really is, from its first bytes, whatever its name says. */
export function sniff(u, name = '', type = '') {
  const ext = (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] ?? '').toLowerCase(), brand = has(u, 4, 'ftyp') ? String.fromCharCode(...u.subarray(8, 12)) : '';
  if (u[0] === 0x89 && has(u, 1, 'PNG') || u[0] === 0xff && u[1] === 0xd8 || has(u, 0, 'GIF8') || has(u, 0, 'BM') && ext !== 'txt' && u[6] === 0 || has(u, 0, 'RIFF') && has(u, 8, 'WEBP') || brand.startsWith('avi') || u[0] === 0 && u[1] === 0 && u[2] === 1 && u[3] === 0 && u[4] < 30) return 'image';
  if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return 'heic';
  if (has(u, 0, 'II*\0') || has(u, 0, 'MM\0*') || has(u, 0, 'IIRO') || has(u, 0, 'IIU\0')) return 'tiff';
  if (has(u, 0, 'PK\x03\x04')) return 'zip'; if (has(u, 0, '%PDF') || new TextDecoder('latin1').decode(u.subarray(0, 1024)).includes('%PDF-')) return 'pdf';
  if (u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0) return 'cfb'; if (has(u, 0, '{\\rtf')) return 'rtf';
  if (has(u, 0, 'ID3') || has(u, 0, 'OggS') || has(u, 0, 'fLaC') || has(u, 0, 'RIFF') || has(u, 0, 'FORM') || u[0] === 0xff && (u[1] & 0xe0) === 0xe0 && u[1] !== 0xfe || brand || u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf || has(u, 0, '#!AMR') || /^(audio|video)\//.test(type)) return 'sound';
  if (type === 'image/svg+xml' || ext === 'svg' || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(new TextDecoder().decode(u.subarray(0, 800)))) return 'svg';
  if (type.startsWith('image/')) return 'image'; return 'text';
}
const viaTag = blob => new Promise((ok, no) => { const i = new Image(), url = URL.createObjectURL(blob); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(url), 2000); }; i.onerror = () => { URL.revokeObjectURL(url); no(); }; i.src = url; });
const pixels = (data, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, w * h * 4), w, h), 0, 0); return c; };
async function open(u, kind) {
  if (kind === 'tiff') { const { default: U } = await import('../vendor/tiff.js'), pages = U.decode(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)), p = pages.sort((a, b) => (b.t256?.[0] ?? 0) - (a.t256?.[0] ?? 0))[0]; U.decodeImage(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), p); return pixels(U.toRGBA8(p), p.width, p.height); }
  if (kind === 'heic') {
    try { return await createImageBitmap(new Blob([u], { type: 'image/heic' })); } catch { /* only Safari opens these by itself */ }
    const lib = await (await import('../vendor/heif.js')).default(), img = new lib.HeifDecoder().decode(u)[0], w = img.get_width(), h = img.get_height(), out = new ImageData(w, h); await new Promise((ok, no) => img.display(out, r => (r ? ok() : no()))); return pixels(out.data, w, h);
  }
  const blob = new Blob([u], { type: kind === 'svg' ? 'image/svg+xml' : '' }); if (kind !== 'svg') try { return await createImageBitmap(blob); } catch { /* the image tag knows a few more formats */ }
  return viaTag(blob);
}
/** Re-encoding also strips the location and camera details from phone photos. */
export async function picture(u, kind = sniff(u)) {
  if (!['image', 'svg', 'tiff', 'heic'].includes(kind)) throw bad('That is not a picture this browser can open.');
  const p = await opened(u, kind); return shrink(p, p.naturalWidth || p.width || 800, p.naturalHeight || p.height || 600, kind === 'svg');
}
export const opened = (u, kind) => open(u, kind).catch(() => { throw bad('That picture could not be opened. Save it as JPEG or PNG and try again.'); });
/** Small enough for a class of phones, on white. */
export function shrink(p, W, H, free = false) {
  for (const [side, q] of [[640, 0.82], [560, 0.76], [440, 0.7], [320, 0.6]]) { const k = free ? side / Math.max(W, H) : Math.min(1, side / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(1, W * k); c.height = Math.max(1, H * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(p, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', q); if (d.length <= LIMITS.image) return d; }
  throw bad('That picture is too detailed. Try a simpler one.');
}
/** Any sound, or the sound of a video, as a short MP3. */
export async function sound(u, seconds = 25) {
  const rate = 24000, ctx = new OfflineAudioContext(1, rate, rate); let src;
  try { src = await ctx.decodeAudioData(u.slice().buffer); } catch { throw bad('This browser cannot play that sound file. Save it as MP3 or WAV and try again.'); }
  const len = Math.min(src.duration, seconds), off = new OfflineAudioContext(1, Math.max(1, Math.ceil(len * rate)), rate), n = off.createBufferSource(); n.buffer = src; n.connect(off.destination); n.start(); const pcm = (await off.startRendering()).getChannelData(0), { Mp3Encoder } = await import('../vendor/mp3.js'), enc = new Mp3Encoder(1, rate, 48), out = [];
  for (let i = 0; i < pcm.length; i += 1152) { const s = Int16Array.from(pcm.subarray(i, i + 1152), v => Math.max(-1, Math.min(1, v)) * 32767); out.push(new Uint8Array(enc.encodeBuffer(s))); } out.push(new Uint8Array(enc.flush()));
  const url = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob(out, { type: 'audio/mpeg' })); }); if (url.length > LIMITS.audio) throw bad('That sound is too long.');
  return { url, cut: src.duration > seconds + .5, seconds: Math.round(len) };
}
