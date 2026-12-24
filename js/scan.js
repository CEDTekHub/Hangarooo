/** Joining by camera, inside the page. Only a room code is ever taken from what the camera sees; no address is opened. */
import { $, dialog, button, esc } from './core.js';
import { audio } from './audio.js';

export function codeFrom(text) {
  const t = String(text ?? '').trim(); let c = t;
  if (/^https?:/i.test(t)) { try { c = new URL(t).searchParams.get('room') ?? ''; } catch { return null; } }
  c = c.toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}
async function reader() {
  if ('BarcodeDetector' in window) { try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async src => (await d.detect(src))[0]?.rawValue; } } catch { /* fall through to our own */ } }
  const { default: jsQR } = await import('./vendor/jsqr.js'), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  return async src => { const w = src.videoWidth || src.width, h = src.videoHeight || src.height; if (!w) return null; const k = Math.min(1, 900 / Math.max(w, h)); c.width = w * k; c.height = h * k; g.drawImage(src, 0, 0, c.width, c.height); return jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data; };
}
/** Resolves with a room code, or null when closed. */
export function scan() {
  return new Promise(done => {
    let stream = null, code = null, live = true;
    const d = dialog({ title: 'Scan the picture code', body: `<div class="stack mid"><div class="cam"><video playsinline muted></video></div><p role="status">Point the camera at the code on the board.</p></div>`, actions: button('image', 'Use a photo instead', 'data-photo', 'plain') });
    const say = t => { $('[role=status]', d).textContent = t; }, found = text => { if (!live || !text) return; const c = codeFrom(text); if (!c) return say('That is a different kind of code. Look for the one on your teacher\u2019s screen.'); code = c; audio.play('connect'); d.close(); };
    d.addEventListener('close', () => { live = false; stream?.getTracks().forEach(t => t.stop()); done(code); });
    const ready = reader();
    (async () => {
      const v = $('video', d);
      if (!navigator.mediaDevices?.getUserMedia) { $('.cam', d).hidden = true; return say('This browser cannot open the camera here. Use a photo of the code, or type the code.'); }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch (e) { $('.cam', d).hidden = true; return say(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in the browser, use a photo, or type the code.' : 'No camera was found. Use a photo of the code, or type the code.'); }
      if (!live) return stream.getTracks().forEach(t => t.stop());
      v.srcObject = stream; await v.play().catch(() => {}); const read = await ready;
      while (live) { if (v.readyState >= 2) found(await read(v).catch(() => null)); await new Promise(r => setTimeout(r, 160)); }
    })();
    $('[data-photo]', d).onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { if (!i.files[0]) return; try { const b = await createImageBitmap(i.files[0]), t = await (await ready)(b); t ? found(t) : say('No code was found in that picture. Try a closer, sharper one.'); } catch { say('That picture could not be opened.'); } }; i.click(); };
  });
}
