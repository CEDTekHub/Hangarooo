/** Text from the old binary Office formats (.doc, .xls, .ppt), read directly from their published layouts. Everything stays in the browser. */
const bad = m => Object.assign(new Error(m), { code: 'file' });
const latin = new TextDecoder('windows-1252'), wide = new TextDecoder('utf-16le');

/** The container all three share: a small file system inside one file. Returns {name: bytes}. */
export function openCfb(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), sec = 1 << d.getUint16(30, true), mini = 1 << d.getUint16(32, true), at = n => (n + 1) * sec, per = sec / 4, END = 0xfffffff0;
  const max = Math.ceil(u8.length / sec) + 1, u32 = p => (p + 4 <= u8.length ? d.getUint32(p, true) : 0xffffffff), difat = [];
  for (let i = 0; i < 109; i++) difat.push(u32(76 + i * 4));
  for (let s = u32(68), n = 0; s < END && n < max; n++) { for (let i = 0; i < per - 1; i++) difat.push(u32(at(s) + i * 4)); s = u32(at(s) + sec - 4); }
  const fat = []; for (const s of difat) if (s < END) for (let i = 0; i < per; i++) fat.push(u32(at(s) + i * 4));
  const read = (start, size) => { const parts = []; let got = 0; for (let s = start, n = 0; s < END && n < max && got < size; n++, s = fat[s] ?? END) { const p = u8.subarray(at(s), Math.min(at(s) + sec, u8.length)); parts.push(p); got += p.length; } const out = new Uint8Array(Math.min(size, got)); let o = 0; for (const p of parts) { const q = p.subarray(0, out.length - o); out.set(q, o); o += q.length; } return out; };
  const dir = read(u32(48), max * sec), dv = new DataView(dir.buffer), files = {}; let small = null;
  const miniFat = read(u32(60), u32(64) * sec), mf = new DataView(miniFat.buffer);
  for (let p = 0; p + 128 <= dir.length; p += 128) {
    const type = dir[p + 66], len = dv.getUint16(p + 64, true); if (!type || len < 2) continue; const name = wide.decode(dir.subarray(p, p + len - 2)), start = dv.getUint32(p + 116, true), size = dv.getUint32(p + 120, true);
    if (type === 5) { small = read(start, size); continue; } if (type !== 2) continue;
    if (size >= 4096 || !small) files[name] ??= read(start, size);
    else { const out = new Uint8Array(size); let o = 0; for (let s = start, n = 0; s < END && o < size && n < 5000; n++, s = s * 4 + 4 <= miniFat.length ? mf.getUint32(s * 4, true) : END) { const q = small.subarray(s * mini, Math.min(s * mini + mini, s * mini + size - o)); out.set(q, o); o += q.length || size; } files[name] ??= out; }
  }
  return files;
}

export function docText(files) {
  const w = files.WordDocument, d = new DataView(w.buffer), flags = d.getUint16(10, true); if (d.getUint16(2, true) < 0xc1) throw bad('This Word file is from before 1997. Open it in Word and save it as .docx.'); if (flags & 0x100) throw bad('This document is protected by a password.');
  const table = files[flags & 0x200 ? '1Table' : '0Table'], fc = d.getUint32(0x1a2, true), lcb = d.getUint32(0x1a6, true), last = d.getUint32(0x4c, true); if (!table || !lcb) throw bad('This Word file could not be read. Save it as .docx and try again.');
  const t = new DataView(table.buffer); let p = fc, text = '';
  while (p < fc + lcb && table[p] === 1) p += 3 + t.getUint16(p + 1, true);
  if (table[p] !== 2) throw bad('This Word file could not be read. Save it as .docx and try again.');
  const n = (t.getUint32(p + 1, true) - 4) / 12, cp = i => t.getUint32(p + 5 + i * 4, true), pcd = i => t.getUint32(p + 5 + (n + 1) * 4 + i * 8 + 2, true);
  for (let i = 0; i < n && cp(i) < last; i++) { const len = Math.min(cp(i + 1), last) - cp(i), f = pcd(i); text += f & 0x40000000 ? latin.decode(w.subarray((f & 0x3fffffff) / 2, (f & 0x3fffffff) / 2 + len)) : wide.decode(w.subarray(f, f + len * 2)); }
  // 7 ends a table cell, and a second one ends the row; 19-21 wrap field codes, of which only the result is kept
  return text.replace(/\x13[^\x13\x14\x15]*\x14/g, '').replace(/\x13[^\x15]*\x15|[\x14\x15]/g, '').replace(/\x07\x07/g, '\n').replace(/\x07/g, '\t').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f]/g, '');
}

export function xlsSheets(files) {
  const w = files.Workbook ?? files.Book, d = new DataView(w.buffer), names = [], sst = [], sheets = []; let rows = null, pending = null;
  if (d.getUint16(4, true) < 0x600) throw bad('This Excel file is from before 1997. Open it in Excel and save it as .xlsx.');
  const put = (r, c, v) => { if (rows && c < 40) (rows[r] ??= [])[c] = String(v); }, rk = v => { let n; if (v & 2) n = v >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); n = b.getFloat64(0, true); } return v & 1 ? n / 100 : n; };
  /* strings may run over several records, and each continuation restates how its characters are stored */
  const strings = segs => { let s = 0, o = 0; const more = () => { while (s < segs.length && o >= segs[s].length) { s++; o = 0; } return s < segs.length; }, byte = () => (more() ? segs[s][o++] : 0), u16 = () => byte() | byte() << 8, u32 = () => (u16() | u16() << 16) >>> 0;
    u32(); const total = u32();
    for (let k = 0; k < total && more(); k++) { let n = u16(), f = byte(); const runs = f & 8 ? u16() : 0, ext = f & 4 ? u32() : 0; let str = ''; while (n > 0) { if (o >= segs[s].length) { if (!more()) break; f = byte(); } str += String.fromCharCode(f & 1 ? u16() : byte()); n--; } for (let i = 0; i < runs * 4 + ext && more(); i++) byte(); sst.push(str); } };
  const str16 = p => { const n = d.getUint16(p, true), f = w[p + 2]; return f & 1 ? wide.decode(w.subarray(p + 3, p + 3 + n * 2)) : latin.decode(w.subarray(p + 3, p + 3 + n)); };
  for (let p = 0; p + 4 <= w.length;) {
    const id = d.getUint16(p, true), len = d.getUint16(p + 2, true), b = p + 4; p = b + len; if (p > w.length) break; const r = len >= 4 ? d.getUint16(b, true) : 0, c = len >= 4 ? d.getUint16(b + 2, true) : 0;
    if (id === 0x2f) throw bad('This spreadsheet is protected by a password.');
    if (id === 0x809) { rows = d.getUint16(b + 2, true) === 0x10 ? [] : null; if (rows) sheets.push({ name: names[sheets.length] ?? '', rows }); }
    else if (id === 0x85) { if (w[b + 5] === 0) { const n = w[b + 6]; names.push(w[b + 7] & 1 ? wide.decode(w.subarray(b + 8, b + 8 + n * 2)) : latin.decode(w.subarray(b + 8, b + 8 + n))); } }
    else if (id === 0xfc) { const segs = [w.subarray(b, b + len)]; while (p + 4 <= w.length && d.getUint16(p, true) === 0x3c) { const l = d.getUint16(p + 2, true); segs.push(w.subarray(p + 4, p + 4 + l)); p += 4 + l; } strings(segs); }
    else if (id === 0xfd) put(r, c, sst[d.getUint32(b + 6, true)] ?? ''); else if (id === 0x204) put(r, c, str16(b + 6)); else if (id === 0x203) put(r, c, d.getFloat64(b + 6, true)); else if (id === 0x27e) put(r, c, rk(d.getInt32(b + 6, true)));
    else if (id === 0xbd) { for (let i = 0; b + 4 + i * 6 + 6 <= b + len - 2; i++) put(r, c + i, rk(d.getInt32(b + 6 + i * 6, true))); }
    else if (id === 6) { pending = null; if (d.getUint16(b + 12, true) === 0xffff) { if (w[b + 6] === 0) pending = [r, c]; } else put(r, c, d.getFloat64(b + 6, true)); } else if (id === 0x207 && pending) { put(...pending, str16(b)); pending = null; }
  }
  return sheets.map(s => ({ name: s.name, rows: Array.from(s.rows, x => Array.from(x ?? [], v => v ?? '')) }));
}

/** Slides in order, each a list of its text blocks. Masters and speaker notes are left out. */
export function pptSlides(files) {
  const w = files['PowerPoint Document'], d = new DataView(w.buffer), listed = [], boxes = []; let cur = null;
  (function walk(p, end, inSlide) {
    while (p + 8 <= end) {
      const v = d.getUint16(p, true), id = d.getUint16(p + 2, true), len = d.getUint32(p + 4, true), b = p + 8, e = Math.min(end, b + len); p = b + len;
      if (id === 0x3f8 || id === 0x3f0 || id === 0x3f2) continue;                                   // main master, notes, document environment
      if (id === 0xff0 && v >> 4 !== 0) continue;                                                    // the lists for masters and notes
      if (id === 0x3f3) { if (!inSlide) listed.push(cur = []); continue; }                           // a slide begins in the outline
      if (id === 0xfa0 || id === 0xfa8) { const t = (id === 0xfa0 ? wide : latin).decode(w.subarray(b, e)).replace(/[\r\x0b]/g, '\n').replace(/[\x00-\x08]/g, '').trim(); if (t && cur) cur.push(t); continue; }
      if ((v & 15) === 15) { if (id === 0x3ee) { boxes.push(cur = []); walk(b, e, true); cur = null; } else walk(b, e, inSlide); }
    }
  })(0, w.length, false);
  const n = Math.max(listed.length, boxes.length); return Array.from({ length: n }, (_, i) => [...new Set([...(listed[i] ?? []), ...(boxes[i] ?? [])])]).filter(s => s.length);
}
