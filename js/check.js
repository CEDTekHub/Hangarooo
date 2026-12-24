/**
 * Will the game work on this Wi-Fi? The teacher's computer opens this page; a student device scans the code and really connects to it,
 * the same way it would in a game. Nothing is saved.
 */
import './install.js';
import { $, node, button, plural } from './core.js';
import { icon } from './art.js';
import { setWorld } from './worlds.js';
import { brand } from './brand.js';
import { audio } from './audio.js';
import { connect } from './backend.js';
import { peerServer } from './config-extra.js';
import { qr, here } from './qr.js';

setWorld('reef');
const app = $('#app'), target = new URLSearchParams(location.search).get('with'), wait = ms => new Promise(r => setTimeout(r, ms)), secs = ms => `${(ms / 1000).toFixed(1)} s`;
const say = (c, k, state, text) => { const li = $(`[data-k=${k}]`, c); li.dataset.s = state; $('i', li).innerHTML = icon({ ok: 'check', bad: 'close', warn: 'help' }[state] ?? 'clock'); $('span', li).textContent = text; };
const row = (k, title) => `<li data-k="${k}"><i>${icon('clock')}</i><div><b>${title}</b><span>Checking\u2026</span></div></li>`;
const options = () => ({ debug: 0, ...peerServer });
/** Did two devices find a direct way to each other, or does a relay on the internet carry the messages? */
async function route(c) { const s = await c.peerConnection.getStats(); let pair = null; const all = new Map(); s.forEach(r => { all.set(r.id, r); if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; }); return [pair?.localCandidateId, pair?.remoteCandidateId].some(i => all.get(i)?.candidateType === 'relay') ? 'relay' : 'direct'; }
/** Can this network reach a relay? It is only needed when devices cannot see each other directly. */
async function relay(config) {
  const list = (config?.iceServers ?? []).filter(s => [s.urls].flat().some(u => /^turns?:/.test(u))); if (!list.length) return null;
  const pc = new RTCPeerConnection({ iceServers: list, iceTransportPolicy: 'relay' }); pc.createDataChannel('x');
  const found = new Promise(r => { pc.onicecandidate = e => e.candidate?.candidate && r(true); }); await pc.setLocalDescription(await pc.createOffer()); const ok = await Promise.race([found, wait(9000).then(() => false)]); pc.close(); return ok;
}

async function host() {
  const c = node(`<div class="card-page"><section class="card glass checkcard">${brand('ck')}<h1>Connection check</h1><p class="verdict" role="status">Checking this computer\u2026</p><ul class="checks">${row('server', 'Connection service')}${row('relay', 'Backup route')}${row('device', 'A student device')}</ul><div data-code hidden></div>${button('restart', 'Check again', 'data-again')}<a class="btn plain" href="index.html">Back to the start</a></section></div>`);
  app.replaceChildren(c); $('[data-again]', c).onclick = () => location.reload(); const verdict = t => { $('.verdict', c).textContent = t; };
  const api = await connect('status').catch(() => null);
  if (!api?.local) {   // this copy uses Firebase: devices talk to it, not to each other
    $('[data-k=relay]', c).remove(); $('[data-k=device]', c).remove(); $('[data-k=server] b', c).textContent = 'Game server'; const end = Date.now() + 9000; while (!api?.online && Date.now() < end) await wait(200);
    say(c, 'server', api?.online ? 'ok' : 'bad', api?.online ? 'Reached' : 'Not reached'); return verdict(api?.online ? 'This computer can play. Open the same page on a student device to check it too.' : 'This network blocks the game server. Ask for it to be allowed, or use another network.');
  }
  const { Peer } = await import('./vendor/peer.js'), id = `hangaroo-check-${Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('')}`, t0 = Date.now(), p = new Peer(id, options());
  const up = await Promise.race([new Promise(r => { p.on('open', () => r(true)); p.on('error', () => r(false)); }), wait(12000).then(() => false)]), { host, port, config } = p.options;
  if (!up) {
    say(c, 'server', 'bad', `Blocked or not answering: ${host}`); say(c, 'relay', '', 'Not checked'); say(c, 'device', '', 'Not checked'); audio.play('wrong');
    return verdict(`This network does not let the game connect. Ask your IT person to allow ${host} on port ${port}, or try a phone hotspot.`);
  }
  say(c, 'server', 'ok', `Reached in ${secs(Date.now() - t0)}`); verdict('Now scan this with a student phone or tablet that is on the classroom Wi-Fi.');
  const link = here('check.html', `?with=${id}`), box = $('[data-code]', c); box.hidden = false; box.innerHTML = `<div class="qr"></div><p class="note"></p>`; $('.qr', box).innerHTML = qr(link); $('.note', box).textContent = link; say(c, 'device', '', 'Waiting for a scan');
  const seen = new Set(); let relayed = 0;
  relay(config).then(ok => { const none = ok === null; say(c, 'relay', ok ? 'ok' : 'warn', ok ? 'Available' : none ? 'None is set up' : 'Not available here. The game still works if the device test passes.'); }).catch(() => say(c, 'relay', 'warn', 'Could not be checked'));
  p.on('connection', d => d.on('data', async m => {
    if (m === 'ping') return d.send('pong'); if (m !== 'done' || seen.has(d.connectionId)) return; seen.add(d.connectionId); if (await route(d).catch(() => 'direct') === 'relay') relayed++;
    say(c, 'device', 'ok', `${plural(seen.size, 'device')} connected${relayed ? `, ${relayed} through the backup route` : ' directly'}`); audio.play('complete'); verdict('It works! This network is ready for Hangaroo. Scan with more devices if you like.');
  }));
  p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { /* closing */ } }, 1500); });
}

async function device() {
  const c = node(`<div class="card-page"><section class="card glass checkcard">${brand('ck')}<h1>Student device check</h1><p class="verdict" role="status">Connecting to the teacher\u2019s computer\u2026</p><ul class="checks">${row('server', 'Connection service')}${row('device', 'Teacher\u2019s computer')}</ul>${button('restart', 'Check again', 'data-again')}</section></div>`);
  app.replaceChildren(c); $('[data-again]', c).onclick = () => location.reload(); const verdict = t => { $('.verdict', c).textContent = t; }; let up = false, over = false;
  const { Peer } = await import('./vendor/peer.js'), p = new Peer(options()), t0 = Date.now();
  const fail = gone => { if (over) return; over = true; say(c, up ? 'device' : 'server', 'bad', gone ? 'That check page is closed' : 'Could not connect'); if (!up) say(c, 'device', '', 'Not checked'); verdict(gone ? 'Open the check again on the teacher\u2019s computer and scan the new code.' : up ? 'This device and the teacher\u2019s computer cannot reach each other on this network. Put both on the same Wi-Fi, or try a phone hotspot.' : 'This network blocks the connection service. Tell your teacher.'); };
  setTimeout(fail, 20000); p.on('error', e => fail(e.type === 'peer-unavailable'));
  p.on('open', () => { up = true; say(c, 'server', 'ok', `Reached in ${secs(Date.now() - t0)}`); const d = p.connect(target, { reliable: true }); let at = 0;
    d.on('open', () => { at = Date.now(); d.send('ping'); }); d.on('data', async m => { if (m !== 'pong' || over) return; over = true; d.send('done'); const how = await route(d).catch(() => 'direct'); say(c, 'device', 'ok', `Connected ${how === 'relay' ? 'through the backup route' : 'directly'}. A tap takes ${Math.max(1, Date.now() - at)} ms there and back.`); verdict('This device is ready to play!'); audio.play('complete'); }); });
}
/^hangaroo-check-[a-z0-9]{12}$/.test(target ?? '') ? device() : host();
