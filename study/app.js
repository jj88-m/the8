/* Study Hall — offline reader, listening, review and exams. Claude processes books in the background (hourly).
   Same site as Life Quest and The 8: uses the Life Quest party identity for cloud sync, and sends verified results to Life Quest. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const uid = p => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const words = t => (t.match(/\S+/g) || []).length;
const SB = { url: 'https://gjpfazfglzxtajdbceao.supabase.co', key: 'sb_publishable_uCt2uNbvRxOHkz1LSoQnLw_PEK6Ptz5' };
const LQ_KEY = 'studyhall→lifequest·v1';
function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }

/* ---------- local state ---------- */
const LS = 'studyhall.v1';
let S;
function load() {
  try { S = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { S = null; }
  S = Object.assign({ device: null, kv: {}, dirty: {}, queue: [], settings: { theme: 'dark', size: 18, rate: 1, voice: '', auto: true }, books: [], answers: [], lastSync: 0 }, S || {});
  if (!S.device) S.device = { id: uid('d'), name: guessDevice(), kind: /iPhone|Android.*Mobile/.test(navigator.userAgent) ? 'phone' : /iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? 'tablet' : 'laptop' };
  if (S.device.kind === 'tablet' && /iPhone/.test(navigator.userAgent)) S.device.kind = 'phone';
}
function guessDevice() { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (navigator.maxTouchPoints > 1 && /Mac/.test(u)) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows laptop' : 'This device'; }
function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { toast('Storage is full'); } }
const kv = k => S.kv[k] || null;
function setKv(k, v) { S.kv[k] = Object.assign({}, v, { u: Date.now() }); S.dirty[k] = 1; save(); }

/* ---------- IndexedDB: chapter texts and processed content ---------- */
function idb() { return new Promise((res, rej) => { const r = indexedDB.open('studyhall', 1); r.onupgradeneeded = () => { r.result.createObjectStore('ch'); r.result.createObjectStore('audio'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function dbPut(store, k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function dbGet(store, k) { const db = await idb(); return new Promise(res => { const r = db.transaction(store).objectStore(store).get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }
async function dbDel(store, prefix) { const db = await idb(); return new Promise(res => { const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store); os.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (String(c.key).startsWith(prefix)) c.delete(); c.continue(); }; tx.oncomplete = res; }); }
const chKey = (b, i) => b + ':' + i;
async function getCh(b, i) { return (await dbGet('ch', chKey(b, i))) || {}; }
async function putCh(b, i, v) { const cur = await getCh(b, i); await dbPut('ch', chKey(b, i), Object.assign(cur, v)); }

/* ---------- identity (Life Quest party) + cloud ---------- */
function ident() {
  if (S && S.link && S.link.member) return Object.assign({ linked: 1 }, S.link);
  try { const d = JSON.parse(localStorage.getItem('lifequest.v1') || 'null'); const p = d && d.players[d.active]; return p && p.cloud ? { member: p.cloud.member, secret: p.cloud.secret, name: p.name } : (p ? { name: p.name } : null); } catch (e) { return null; }
}
const online = () => navigator.onLine !== false;
async function rpc(fn, args) {
  const id = ident(); if (!id || !id.member) throw new Error('Not connected — join or start a party in Life Quest first');
  const r = await fetch(`${SB.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ p_member: id.member, p_secret: id.secret }, args)) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
  if (!r.ok) throw new Error((j && j.message) || 'Network error ' + r.status);
  return j;
}
let SYNCING = false;
async function sync(quiet) {
  if (SYNCING || !online() || !(ident() || {}).member) return; SYNCING = true; netBadge('syncing');
  try {
    // 1. offline queue (uploads, processing requests, questions)
    for (const job of S.queue.slice()) {
      try {
        if (job.t === 'upload') await uploadBook(job.book);
        if (job.t === 'process') await rpc('sh_queue', { p_book: job.book, p_idx: job.idx || null });
        if (job.t === 'ask') await rpc('sh_ask', { p_book: job.book || null, p_idx: job.idx == null ? null : job.idx, p_q: job.q, p_ctx: job.ctx || null });
        S.queue = S.queue.filter(x => x !== job); save();
      } catch (e) { if (/no such book/.test(e.message)) { S.queue = S.queue.filter(x => x !== job); save(); } else throw e; }
    }
    // 2. progress (newer wins, merged on the server) + device registration
    const out = {}; for (const k of Object.keys(S.dirty)) if (S.kv[k]) out[k] = S.kv[k];
    const r = await rpc('sh_sync', { p_data: out, p_device: S.device.id, p_name: S.device.name, p_kind: S.device.kind });
    S.dirty = {}; for (const [k, v] of Object.entries(r.data || {})) if (!S.kv[k] || (v.u || 0) > (S.kv[k].u || 0)) S.kv[k] = v; S.devices = r.devices; mergeLQ();
    // 3. books + processed chapters
    const books = await rpc('sh_books', {});
    for (const cb of books) {
      let b = S.books.find(x => x.id === cb.id);
      if (!b) { b = { id: cb.id, title: cb.title, meta: cb.meta, chapters: [], cloud: 1 }; S.books.push(b); }
      b.cloud = 1;
      for (const c of cb.chapters) {
        const lc = b.chapters.find(x => x.idx === c.idx) || (b.chapters.push({ idx: c.idx, title: c.title, len: c.len }), b.chapters[b.chapters.length - 1]);
        const was = lc.status; lc.status = c.status; lc.title = c.title; lc.len = c.len;
        const have = await getCh(b.id, c.idx);
        if (c.status === 'done' && (!have.at || have.at !== c.at || !have.text)) { const full = await rpc('sh_chapter', { p_book: b.id, p_idx: c.idx, p_with_text: !have.text }); await putCh(b.id, c.idx, Object.assign({ summary: full.summary, keypoints: full.keypoints, cards: full.cards, quiz: full.quiz, audio: full.audio, note: full.note, at: c.at }, full.text ? { text: full.text } : {})); if (was && was !== 'done' && !quiet) toast(`✨ Claude finished: ${esc(b.title)} — ${esc(c.title)}`); }
        else if (!have.text && b.offline) { const full = await rpc('sh_chapter', { p_book: b.id, p_idx: c.idx, p_with_text: true }); await putCh(b.id, c.idx, { text: full.text }); }
      }
      b.chapters.sort((a, c) => a.idx - c.idx);
    }
    // 4. answers from Claude
    const ans = await rpc('sh_answers', {}); const before = new Set(S.answers.filter(a => a.a).map(a => a.id)); S.answers = ans;
    const fresh = ans.filter(a => a.a && !before.has(a.id)); if (fresh.length && !quiet) toast(`💬 Claude answered ${fresh.length} question${fresh.length > 1 ? 's' : ''}`);
    S.lastSync = Date.now(); save(); netBadge(); if (!$('#sheet.on') && !READ.open && TAB !== 'listen') render();
  } catch (e) { netBadge('error', e.message); } finally { SYNCING = false; }
}
function netBadge(state, msg) { const n = $('#net'); if (!n) return; const id = ident(); n.className = 'net' + (!online() || state === 'error' ? ' off' : ''); n.textContent = !online() ? 'offline' : !(id && id.member) ? 'not linked' : state === 'syncing' ? '⟳' : state === 'error' ? '⚠ sync' : S.lastSync ? '✓' : ''; n.title = msg || (S.lastSync ? 'Synced' : ''); }
addEventListener('online', () => { netBadge(); sync(); }); addEventListener('offline', () => netBadge());

/* ---------- importing a book (PDF / text) ---------- */
async function readPdf(file, prog) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), tc = await page.getTextContent();
    let lines = [], cur = '', lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : lastY;
      if (lastY != null && y != null && Math.abs(y - lastY) > 2 && cur.trim()) { lines.push(cur.trim()); cur = ''; }
      cur += it.str; if (it.hasEOL) { if (cur.trim()) lines.push(cur.trim()); cur = ''; }
      lastY = y;
    }
    if (cur.trim()) lines.push(cur.trim());
    pages.push(lines); if (prog) prog(i, doc.numPages);
  }
  let outline = [];
  try {
    const ol = await doc.getOutline();
    for (const it of ol || []) {
      try { const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest; if (!dest) continue; const pi = await doc.getPageIndex(dest[0]); outline.push({ title: it.title.trim(), page: pi }); } catch (e) { }
    }
  } catch (e) { }
  outline = outline.filter((o, i, a) => a.findIndex(x => x.page === o.page) === i).sort((a, b) => a.page - b.page);
  return { pages, outline, n: doc.numPages };
}
function cleanPages(pages) {
  // drop running headers/footers (lines repeated on many pages, ignoring numbers)
  const norm = l => l.replace(/\d+/g, '#').trim(), cnt = {};
  pages.forEach(p => [p[0], p[1], p[p.length - 1], p[p.length - 2]].filter(Boolean).forEach(l => { const n = norm(l); cnt[n] = (cnt[n] || 0) + 1; }));
  const rep = new Set(Object.entries(cnt).filter(([n, c]) => c >= Math.max(3, pages.length * 0.3) && n.length < 120).map(([n]) => n));
  return pages.map(p => p.filter(l => !rep.has(norm(l)) && !/^\s*#?\s*\d{1,4}\s*$/.test(l)));
}
function toParas(lines) {
  if (!lines.length) return [];
  const lens = lines.map(l => l.length).sort((a, b) => a - b), med = lens[Math.floor(lens.length / 2)] || 60, out = []; let cur = '';
  for (const l of lines) {
    if (!cur) { cur = l; continue; }
    if (/-$/.test(cur) && /^[a-z]/.test(l)) { cur = cur.slice(0, -1) + l; continue; }
    const endS = /[.?!:;”"]$/.test(cur), short = cur.length - cur.lastIndexOf('\n') < med * 0.75, bullet = /^([•▪●◦\-–*]|\d+[.)]|[a-z][.)])\s/.test(l), heading = l.length < 70 && /^[A-Z0-9][A-Z0-9 ,&()/'-]{4,}$/.test(l);
    if ((endS && short) || bullet || heading || (short && /^[A-Z]/.test(l) && cur.length < med * 0.6)) { out.push(cur); cur = l; } else cur += ' ' + l;
  }
  if (cur) out.push(cur);
  return out.map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p.length > 1);
}
function splitChapters(pages, outline, method, every) {
  const N = pages.length;
  if (method === 'outline' && outline.length >= 2) return outline.map((o, i) => ({ title: o.title, from: o.page, to: (outline[i + 1] ? outline[i + 1].page : N) - 1 })).filter(c => c.to >= c.from);
  if (method === 'headings') {
    const starts = []; pages.forEach((p, i) => { const h = p.slice(0, 4).find(l => /^(chapter|part|section|unit|module)\s+([0-9]+|[ivxlc]+)\b/i.test(l)); if (h) starts.push({ title: h.slice(0, 90), page: i }); });
    if (starts.length >= 2) return starts.map((s, i) => ({ title: s.title, from: s.page, to: (starts[i + 1] ? starts[i + 1].page : N) - 1 }));
  }
  const out = []; for (let i = 0; i < N; i += every) out.push({ title: `Pages ${i + 1}–${Math.min(N, i + every)}`, from: i, to: Math.min(N, i + every) - 1 }); return out;
}
async function importPack(file) {
  const j = JSON.parse(await file.text());
  if (!j || j.format !== 'studyhall-pack' || !Array.isArray(j.chapters)) throw new Error('Not a Study Hall book pack');
  const id = uid('local-'), chs = j.chapters.map((c, k) => ({ idx: k, title: String(c.title).slice(0, 300), text: String(c.text) })).filter(c => c.text.length > 20);
  for (const c of chs) await putCh(id, c.idx, { text: c.text, title: c.title });
  S.books.push({ id, title: j.title, chapters: chs.map(c => ({ idx: c.idx, title: c.title, len: c.text.length, status: 'new' })), added: Date.now(), local: 1, offline: 1 });
  S.queue.push({ t: 'upload', book: id, process: S.settings.auto }); save(); closeSheet(); render();
  toast(`Added “${esc(j.title)}” — ${chs.length} chapters`); sync();
}
async function importFile(file) {
  if (/\.json$/i.test(file.name)) { try { return await importPack(file); } catch (e) { return toast(esc(e.message)); } }
  const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
  sheet(`<h2>Reading “${esc(file.name)}”…</h2><div class="pbar"><i id="imp-p" style="width:2%"></i></div><p class="tiny muted" id="imp-t">Opening the file on this device</p>`);
  try {
    let pages, outline = [];
    if (isPdf) { const r = await readPdf(file, (i, n) => { const e = $('#imp-p'); if (e) { e.style.width = (i / n * 100) + '%'; $('#imp-t').textContent = `Page ${i} of ${n}`; } }); pages = cleanPages(r.pages); outline = r.outline; }
    else { const t = await file.text(); const chunks = t.split(/\n(?=#{1,2} |chapter\s+\d+)/i); pages = chunks.map(c => c.split('\n').map(x => x.trim()).filter(Boolean)); outline = chunks.length > 1 ? chunks.map((c, i) => ({ title: c.split('\n')[0].replace(/^#+\s*/, '').slice(0, 90), page: i })) : []; }
    IMP = { file, pages, outline, title: file.name.replace(/\.(pdf|txt|md)$/i, '').replace(/[_-]+/g, ' ').trim() };
    splitSheet(outline.length >= 2 ? 'outline' : 'headings', 15);
  } catch (e) { sheet(`<h2>Couldn’t read that file</h2><p class="small">${esc(e.message || e)}</p><p class="tiny muted">Scanned PDFs (photos of pages) have no text to read — Claude can still work from a text-based PDF.</p>`); }
}
let IMP = null;
function splitSheet(method, every) {
  const ch = splitChapters(IMP.pages, IMP.outline, method, every); IMP.ch = ch; IMP.method = method;
  sheet(`<h2>Split into chapters</h2>
   <label class="small">Book title<input id="imp-title" value="${esc(IMP.title)}"></label>
   <div class="seg">${IMP.outline.length >= 2 ? `<button class="${method === 'outline' ? 'on' : ''}" data-act="impm" data-m="outline">Bookmarks (${IMP.outline.length})</button>` : ''}<button class="${method === 'headings' ? 'on' : ''}" data-act="impm" data-m="headings">“Chapter” headings</button><button class="${method === 'pages' ? 'on' : ''}" data-act="impm" data-m="pages">Every <input id="imp-n" type="number" value="${every}" style="width:48px;padding:2px;margin:0"> pages</button></div>
   <p class="small"><b>${ch.length}</b> chapters from ${IMP.pages.length} pages. Untick front matter or the index to leave them out.</p>
   <div class="split">${ch.map((c, i) => `<label><input type="checkbox" data-i="${i}" checked><input type="text" data-t="${i}" value="${esc(c.title)}"><span class="tiny muted">p${c.from + 1}–${c.to + 1}</span></label>`).join('')}</div>
   <label class="sw"><input type="checkbox" id="imp-proc" ${S.settings.auto ? 'checked' : ''}> Ask Claude to process it (summaries, key points, flashcards, quizzes) — checked about every hour</label>
   <button class="btn" data-act="impsave">Add to my library</button>`);
}
async function saveImport() {
  const title = ($('#imp-title').value || IMP.title).trim(), keep = $$('.split [data-i]').filter(x => x.checked).map(x => +x.dataset.i);
  const chs = keep.map((i, k) => { const c = IMP.ch[i], lines = IMP.pages.slice(c.from, c.to + 1).flat(); return { idx: k, title: ($(`.split [data-t="${i}"]`).value || c.title).trim(), text: toParas(lines).join('\n\n') }; }).filter(c => c.text.length > 40);
  if (!chs.length) return toast('No text found in those chapters');
  const id = uid('local-'), b = { id, title, chapters: chs.map(c => ({ idx: c.idx, title: c.title, len: c.text.length, status: 'new' })), added: Date.now(), local: 1, offline: 1 };
  for (const c of chs) await putCh(id, c.idx, { text: c.text, title: c.title });
  S.books.push(b); S.queue.push({ t: 'upload', book: id, process: $('#imp-proc').checked }); save(); closeSheet(); render();
  toast(`Added “${esc(title)}” — ${chs.length} chapters, saved on this device`); sync();
}
async function uploadBook(localId) {
  const b = S.books.find(x => x.id === localId); if (!b) return;
  const job = S.queue.find(x => x.t === 'upload' && x.book === localId);
  const cloudId = b.cloudId || await rpc('sh_add_book', { p_title: b.title, p_meta: { chapters: b.chapters.length, from: S.device.name } }); b.cloudId = cloudId; save();
  for (const c of b.chapters) { if (c.up) continue; const ch = await getCh(localId, c.idx); await rpc('sh_put_chapter', { p_book: cloudId, p_idx: c.idx, p_title: c.title, p_text: ch.text || '' }); c.up = 1; save(); }
  // move local data to the cloud id
  for (const c of b.chapters) { const ch = await getCh(localId, c.idx); await dbPut('ch', chKey(cloudId, c.idx), ch); }
  await dbDel('ch', localId + ':');
  for (const k of Object.keys(S.kv)) if (k.includes(localId)) { S.kv[k.replace(localId, cloudId)] = S.kv[k]; S.dirty[k.replace(localId, cloudId)] = 1; delete S.kv[k]; }
  b.id = cloudId; delete b.local; delete b.cloudId; b.cloud = 1;
  if (job && job.process) { await rpc('sh_queue', { p_book: cloudId, p_idx: null }); b.chapters.forEach(c => c.status = 'pending'); }
  save();
}

/* ---------- UI shell ---------- */
let TAB = 'library';
function toast(m) { const t = $('#toast'); t.innerHTML = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3000); }
function sheet(html) { const s = $('#sheet'); s.className = 'sheet on'; s.innerHTML = `<div class="sheet-in"><button class="x" data-act="close">✕</button>${html}</div>`; document.body.classList.add('noscroll'); return s; }
function closeSheet() { $('#sheet').className = 'sheet'; document.body.classList.remove('noscroll'); }
async function render() {
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB));
  if (READ.open) return renderReader();
  const h = await ({ library: viewLibrary, review: viewReview, listen: viewListen, ask: viewAsk, me: viewMe })[TAB]();
  $('#view').innerHTML = h;
}
const stPill = s => `<span class="chip st-${s || 'new'}">${({ new: 'not sent', pending: 'waiting for Claude', working: 'Claude is working', done: 'ready', error: 'error' })[s || 'new']}</span>`;
function chMarks(b, c) {
  const pr = kv(`pass:${b.id}:${c.idx}`) || {}, rd = kv(`read:${b.id}:${c.idx}`) || {}, ls = kv(`lis:${b.id}:${c.idx}`) || {};
  return `<span class="marks"><span class="mk ${rd.done ? 'on' : ''}">📖</span><span class="mk ${ls.done ? 'on' : ''}">🎧</span><span class="mk ${(pr.n || 0) >= 1 ? 'on' : ''}">✓1</span><span class="mk ${(pr.n || 0) >= 2 ? 'on' : ''}">✓2</span></span>`;
}
async function viewLibrary() {
  if (LIB.book) return viewBook(S.books.find(b => b.id === LIB.book));
  const id = ident();
  return `${!id ? `<section class="card"><h2>Welcome</h2><p class="small">Open Life Quest once on this device and create your character, then come back.</p><a class="btn" href="../quest/">Open Life Quest</a></section>`
    : !id.member ? `<section class="card warn"><h2>Link to Life Quest</h2><p class="small">Cloud features (Claude processing, syncing your iPhone/iPad/laptop) use your Life Quest party. In Life Quest → Party → <b>Start a party</b> (it works with just you).</p><p class="tiny muted">Reading and listening work offline without it.</p><a class="btn small" href="../quest/">Open Life Quest</a></section>` : ''}
   ${planCard()}
   <section class="card"><div class="row" style="margin:0;justify-content:space-between"><h2 style="margin:0">My library</h2><button class="btn small" data-act="import">+ Add a book</button></div><p class="tiny muted" style="margin:4px 0 0">How? <a href="../help/#add-book">Adding books</a> · <a href="../help/#google-drive">Files from Google Drive</a> · <a href="../help/#book-pack">Book packs</a></p>
    ${S.books.map(b => { const n = b.chapters.length, done = b.chapters.filter(c => c.status === 'done').length, pass = b.chapters.filter(c => ((kv(`pass:${b.id}:${c.idx}`) || {}).n || 0) >= 1).length; return `<button class="book" data-act="book" data-b="${b.id}"><span class="cover">${esc(b.title[0] || '?')}</span><span class="bt"><b>${esc(b.title)}</b><span class="tiny muted">${n} chapters · ${done}/${n} processed by Claude · ${pass}/${n} passed</span><span class="pbar"><i style="width:${n ? pass / n * 100 : 0}%"></i></span></span></button>`; }).join('') || '<p class="small muted">No books yet. Add a PDF — it’s read on this device, split into chapters and saved for offline use.</p>'}
   </section>
   ${S.queue.length ? `<p class="tiny muted">${S.queue.length} change${S.queue.length > 1 ? 's' : ''} waiting to upload when you’re online.</p>` : ''}`;
}
const LIB = { book: null };
async function viewBook(b) {
  if (!b) { LIB.book = null; return viewLibrary(); }
  const pend = b.chapters.filter(c => c.status === 'pending' || c.status === 'working').length, fresh = b.chapters.filter(c => !c.status || c.status === 'new' || c.status === 'error').length;
  return `<section class="card"><button class="x" data-act="libback">‹ Library</button><h2>${esc(b.title)}</h2>
   <div class="row">${fresh ? `<button class="btn small blue" data-act="process" data-b="${b.id}">✨ Process ${fresh} chapter${fresh > 1 ? 's' : ''} with Claude</button>` : ''}<button class="btn ghost small" data-act="exam" data-b="${b.id}">⏱ Mock exam</button><button class="btn ghost small" data-act="bookmenu" data-b="${b.id}">•••</button></div>
   ${pend ? `<p class="tiny muted">${pend} chapter${pend > 1 ? 's' : ''} waiting — Claude checks about every hour. Results download automatically for offline use.</p>` : ''}
   ${b.local ? '<p class="tiny warn">Saved on this device only — uploads when you’re online and linked to Life Quest.</p>' : ''}
   ${(await Promise.all(b.chapters.map(async c => { const ch = await getCh(b.id, c.idx); return `<button class="chrow" data-act="chapter" data-b="${b.id}" data-i="${c.idx}"><span class="cn">${c.idx + 1}</span><span class="ct">${esc(c.title)}<br>${stPill(c.status)}${ch.localAudio ? ' <span class="chip">🎵 audio</span>' : ''}</span>${chMarks(b, c)}</button>`; }))).join('')}
   <p class="tiny muted">📖 read to the end · 🎧 listened ≥90% · ✓1 first pass (quiz ≥80% after reading or listening) · ✓2 second pass. Only passes count in Life Quest.</p></section>`;
}
async function chapterSheet(bid, i) {
  const b = S.books.find(x => x.id === bid), c = b.chapters.find(x => x.idx === i), ch = await getCh(bid, i), pr = kv(`pass:${bid}:${i}`) || {}, rd = kv(`read:${bid}:${i}`) || {}, ls = kv(`lis:${bid}:${i}`) || {};
  const ready = (rd.done && !rd.used) || (ls.done && !ls.used);
  sheet(`<div class="tiny muted">${esc(b.title)} · chapter ${i + 1}</div><h2>${esc(c.title)}</h2>${stPill(c.status)}
   <div class="row"><button class="btn" data-act="read" data-b="${bid}" data-i="${i}">📖 Read</button><button class="btn blue" data-act="listen" data-b="${bid}" data-i="${i}">🎧 Listen</button>${ch.summary ? `<button class="btn ghost" data-act="summary" data-b="${bid}" data-i="${i}">📝 Summary</button>` : ''}</div>
   <div class="row">${ch.quiz && ch.quiz.length ? `<button class="btn ${ready ? '' : 'ghost'}" data-act="quiz" data-b="${bid}" data-i="${i}">✍ Quiz (${ch.quiz.length})</button>` : ''}${ch.cards && ch.cards.length ? `<button class="btn ghost" data-act="cards" data-b="${bid}" data-i="${i}">🃏 Flashcards (${ch.cards.length})</button>` : ''}<button class="btn ghost" data-act="askch" data-b="${bid}" data-i="${i}">💬 Ask Claude</button></div>
   <p class="small">Progress: ${rd.done ? '📖 read' : '📖 ' + Math.round((rd.p || 0) * 100) + '%'} · ${ls.done ? '🎧 listened' : '🎧 ' + Math.round((ls.p || 0) * 100) + '%'} · passes ${pr.n || 0}${pr.best ? ` (best ${pr.best}%)` : ''}</p>
   <p class="tiny muted">${ready ? 'You can take the quiz now: score 80%+ to pass and send it to Life Quest.' : 'Read it to the end or listen to at least 90%, then pass the quiz (80%+) — that’s what counts in Life Quest.'}</p>
   ${!ch.quiz && c.status !== 'done' ? `<p class="tiny muted">Summary, flashcards and quiz appear after Claude processes this chapter.</p>${c.status === 'new' || c.status === 'error' || !c.status ? `<button class="btn small blue" data-act="process1" data-b="${bid}" data-i="${i}">✨ Process this chapter</button>` : ''}` : ''}
   ${c.status === 'done' ? `<button class="btn ghost small" data-act="process1" data-b="${bid}" data-i="${i}">Re-process with Claude</button>` : ''}`);
}

/* ---------- reader ---------- */
const READ = { open: false, b: null, i: 0, t0: 0, paras: [] };
async function openReader(bid, i) {
  const ch = await getCh(bid, i); if (!ch.text) { toast('This chapter’s text isn’t on this device yet — sync first (online)'); return; }
  closeSheet(); Object.assign(READ, { open: true, b: bid, i, paras: ch.text.split(/\n\n+/), t0: performance.now(), hl: (kv(`hl:${bid}:${i}`) || {}).list || [] });
  render(); const pos = kv(`pos:${bid}:${i}`); setTimeout(() => { const p = pos && $(`.reader p[data-p="${pos.p}"]`); if (p) p.scrollIntoView({ block: 'start' }); }, 50);
}
function renderReader() {
  const b = S.books.find(x => x.id === READ.b), c = b.chapters.find(x => x.idx === READ.i), st = S.settings;
  document.documentElement.style.setProperty('--rd', st.size + 'px');
  const mark = t => { let h = esc(t); for (const x of READ.hl) { const e = esc(x.t); if (e.length > 3 && h.includes(e)) h = h.replace(e, `<mark>${e}</mark>`); } return h; };
  $('#view').innerHTML = `<div class="rbar"><button class="x" data-act="rclose">‹</button><span class="tiny" style="flex:1">${esc(c.title)}</span><button class="x" data-act="rsize" data-d="-1">A−</button><button class="x" data-act="rsize" data-d="1">A+</button><button class="x" data-act="rtheme">◐</button><button class="x" data-act="listen" data-b="${READ.b}" data-i="${READ.i}">🎧</button></div>
   <article class="reader ${st.theme}" id="reader">${READ.paras.map((p, k) => /^[A-Z0-9][A-Z0-9 ,&()/'-]{4,70}$/.test(p) ? `<p data-p="${k}"><b>${mark(p)}</b></p>` : `<p data-p="${k}">${mark(p)}</p>`).join('')}
   <p class="tiny muted" style="text-align:center">— end of chapter —</p><div class="row" style="justify-content:center"><button class="btn" data-act="rdone">I’ve finished this chapter</button></div></article>
   <div class="selpop" id="selpop"><button data-act="shl">🖍 Highlight</button><button data-act="sask">💬 Ask Claude</button><button data-act="sexplain">❓ Explain</button></div>`;
}
let rdT = 0;
addEventListener('scroll', () => {
  if (!READ.open) return; clearTimeout(rdT);
  rdT = setTimeout(() => {
    const ps = $$('.reader p[data-p]'); if (!ps.length) return; const top = ps.find(p => p.getBoundingClientRect().bottom > 90); if (!top) return;
    const p = +top.dataset.p, frac = p / Math.max(1, READ.paras.length - 1);
    const k = `read:${READ.b}:${READ.i}`, cur = kv(k) || {};
    setKv(`pos:${READ.b}:${READ.i}`, { p }); if (frac > (cur.p || 0)) setKv(k, Object.assign({}, cur, { p: frac }));
  }, 400);
}, { passive: true });
function finishReading() {
  const k = `read:${READ.b}:${READ.i}`, cur = kv(k) || {}, secs = (performance.now() - READ.t0) / 1000 + (cur.sec || 0);
  const need = words(READ.paras.join(' ')) / 450 * 60; // reading faster than ~450 words/min is skimming
  if ((cur.p || 0) < 0.9) return toast('Scroll through the whole chapter first');
  if (secs < need * 0.8) { setKv(k, Object.assign({}, cur, { sec: secs })); return toast(`That was quick — about ${Math.ceil((need - secs) / 60)} more minute(s) of reading needed to count it as read`); }
  setKv(k, Object.assign({}, cur, { sec: secs, done: 1, used: 0, p: 1 })); toast('📖 Marked as read — take the quiz to pass it'); READ.open = false; chapterSheet(READ.b, READ.i); render();
}
document.addEventListener('selectionchange', () => {
  const pop = $('#selpop'); if (!pop) return; const s = getSelection(), t = s && String(s).trim();
  if (!t || t.length < 3 || !READ.open) { pop.classList.remove('on'); return; }
  const r = s.getRangeAt(0).getBoundingClientRect(); pop.style.left = clamp(r.left, 8, innerWidth - 260) + 'px'; pop.style.top = Math.max(60, r.top - 50) + 'px'; pop.classList.add('on'); pop.dataset.t = t.slice(0, 1500);
});

/* ---------- summary ---------- */
async function summarySheet(bid, i) {
  const ch = await getCh(bid, i), md = s => esc(s).replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[-•] (.*)$/gm, '<li>$1</li>').replace(/\n{2,}/g, '<br><br>');
  sheet(`<h2>📝 ${esc(ch.title || '')}</h2><div class="sum">${md(ch.summary || '')}</div>
   ${(ch.keypoints || []).length ? `<h3>Key points</h3><ul class="sum">${ch.keypoints.map(k => `<li>${esc(k.t || k)} ${k.src && k.src !== 'book' ? `<span class="src-g">${esc(k.src)}</span>` : ''}</li>`).join('')}</ul>` : ''}
   <div class="row"><button class="btn blue small" data-act="speaksum" data-b="${bid}" data-i="${i}">🎧 Listen to the summary</button></div>
   <p class="tiny muted">Made by Claude from your book. Blue tags mark guideline content that is not in your book.</p>`);
}

/* ---------- listening (Kokoro files when available, otherwise the device voice) ---------- */
const PL = { b: null, i: 0, paras: [], k: 0, on: false, mode: 'tts', audio: null, spoken: {}, sum: false, buckets: {}, dur: 0 };
const fmtT = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(x); };
const toks = t => String(t).toLowerCase().replace(/\.(mp3|m4a|wav|aac)$/, '').replace(/^\s*\d+\s*[-._ ]*/, '').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['and', 'the', 'of', 'chapter', 'sample'].includes(w));
const ABBR = { sil: ['squamous', 'intraepithelial', 'lesion', 'cervical'], vin: ['vulvar', 'intraepithelial', 'neoplasia'], vain: ['vaginal', 'squamous', 'intraepithelial', 'lesion'], rt: ['radiation', 'therapy'] };
function matchChapter(b, fname) {
  let t = toks(fname); t = t.flatMap(w => ABBR[w] || [w]);
  let best = null, score = 0;
  for (const c of b.chapters) { const ct = new Set(toks(c.title)); const sc = t.filter(w => ct.has(w)).length / Math.max(1, Math.min(t.length, ct.size)); if (sc > score) { score = sc; best = c; } }
  if (score >= 0.5) return best;
  const n = parseInt(fname, 10); return n ? b.chapters.find(c => c.idx === n - 1) || null : null;
}
async function addAudioFiles(bid, files) {
  const b = S.books.find(x => x.id === bid), done = [], miss = [];
  for (const f of files) {
    if (/sample/i.test(f.name)) continue;
    const c = matchChapter(b, f.name); if (!c) { miss.push(f.name); continue; }
    await dbPut('audio', `${bid}:${c.idx}`, f); await putCh(bid, c.idx, { localAudio: { name: f.name, size: f.size } }); done.push(`${c.idx + 1}. ${c.title} ← ${f.name}`);
  }
  sheet(`<h2>🎧 Audio added</h2><p class="small">${done.length} chapter${done.length === 1 ? '' : 's'} now play this audio offline, with lock-screen controls.</p><div class="tiny">${done.map(esc).join('<br>')}</div>${miss.length ? `<p class="tiny warn">Couldn’t match: ${miss.map(esc).join(', ')}</p>` : ''}<button class="btn" data-act="close">Done</button>`);
  render();
}
async function startLocal(bid, i) {
  const blob = await dbGet('audio', `${bid}:${i}`); if (!blob) return false;
  if (!PL.audio) {
    PL.audio = new Audio(); PL.audio.preload = 'auto';
    PL.audio.ontimeupdate = () => { if (PL.mode !== 'local') return; PL.dur = PL.audio.duration || PL.dur; if (!PL.audio.paused && PL.audio.playbackRate <= 2) PL.buckets[Math.floor(PL.audio.currentTime / 10)] = 1; if (Math.floor(PL.audio.currentTime) % 15 === 0) saveListen(); updPlayer(); };
    PL.audio.onended = () => { PL.on = false; saveListen(); onListenEnd(); updPlayer(); };
  }
  if (PL.url) URL.revokeObjectURL(PL.url); PL.url = URL.createObjectURL(blob); PL.audio.src = PL.url; PL.audio.playbackRate = S.settings.rate;
  const pos = kv(`lpos:${bid}:${i}`); PL.audio.onloadedmetadata = () => { PL.dur = PL.audio.duration; if (pos && pos.sec && pos.sec < PL.dur - 5) PL.audio.currentTime = pos.sec; updPlayer(); };
  const b = S.books.find(x => x.id === bid), c = b && b.chapters.find(x => x.idx === i);
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: c ? c.title : 'Chapter', artist: 'Study Hall · Kokoro Heart', album: b ? b.title : '' });
    const ms = navigator.mediaSession; ms.setActionHandler('play', () => playPause(true)); ms.setActionHandler('pause', () => playPause(false));
    ms.setActionHandler('seekbackward', () => skip(-1)); ms.setActionHandler('seekforward', () => skip(1));
    try { ms.setActionHandler('nexttrack', () => nextChapter(1)); ms.setActionHandler('previoustrack', () => nextChapter(-1)); } catch (e) { }
  }
  return true;
}
function nextChapter(d) { const b = S.books.find(x => x.id === PL.b), nx = b && b.chapters.find(c => c.idx === PL.i + d); if (nx) return startListen(PL.b, nx.idx).then(() => { if (DRIVE.on) { playPause(true); driveOn(); } }); return Promise.resolve(); }
async function startListen(bid, i, sum) {
  const ch = await getCh(bid, i); const text = sum ? (ch.summary || '') : ch.text; if (!text) return toast('Not on this device yet — sync first');
  stopListen(); closeSheet();
  const pos = !sum && kv(`lpos:${bid}:${i}`);
  Object.assign(PL, { b: bid, i, sum: !!sum, paras: text.split(/\n\n+/).map(p => p.replace(/[#*]/g, '')), k: pos ? pos.k || 0 : 0, spoken: (!sum && (kv(`lis:${bid}:${i}`) || {}).s) || {}, mode: ch.audio && ch.audio.length && !sum ? 'file' : 'tts', buckets: (!sum && (kv(`lis:${bid}:${i}`) || {}).bk) || {}, dur: 0 });
  if (!sum && ch.localAudio && await startLocal(bid, i)) PL.mode = 'local';
  TAB = 'listen'; READ.open = false; render(); playPause(true);
}
function speakPara() {
  if (!PL.on) return;
  if (PL.k >= PL.paras.length) { PL.on = false; onListenEnd(); render(); return; }
  const u = new SpeechSynthesisUtterance(PL.paras[PL.k]); u.rate = S.settings.rate; u.lang = 'en-US';
  const v = speechSynthesis.getVoices().find(x => x.name === S.settings.voice) || speechSynthesis.getVoices().find(x => /en-US/.test(x.lang) && /Enhanced|Premium|Samantha|Ava|Alex/i.test(x.name)) || null; if (v) u.voice = v;
  u.onend = () => { if (!PL.on) return; PL.spoken[PL.k] = 1; PL.k++; saveListen(); updPlayer(); speakPara(); };
  u.onerror = () => { PL.on = false; updPlayer(); };
  speechSynthesis.speak(u); updPlayer();
}
async function playFile() {
  const ch = await getCh(PL.b, PL.i), list = ch.audio || []; if (!list.length) { PL.mode = 'tts'; return speakPara(); }
  if (!PL.audio) { PL.audio = new Audio(); PL.audio.onended = () => { PL.spoken[PL.k] = 1; PL.k++; saveListen(); if (PL.k < list.length) playFile(); else { PL.on = false; onListenEnd(); render(); } }; }
  const blob = await dbGet('audio', `${PL.b}:${PL.i}:${PL.k}`); PL.audio.src = blob ? URL.createObjectURL(blob) : list[PL.k].url; PL.audio.playbackRate = S.settings.rate; PL.audio.play().catch(() => { });
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: ch.title || 'Chapter', artist: 'Study Hall', album: (S.books.find(b => b.id === PL.b) || {}).title || '' }); navigator.mediaSession.setActionHandler('pause', () => playPause(false)); navigator.mediaSession.setActionHandler('play', () => playPause(true)); navigator.mediaSession.setActionHandler('nexttrack', () => skip(1)); navigator.mediaSession.setActionHandler('previoustrack', () => skip(-1)); }
}
function playPause(on) {
  PL.on = on == null ? !PL.on : on;
  if (PL.mode === 'local') { if (PL.on) PL.audio.play().catch(() => { }); else PL.audio.pause(); updPlayer(); wake(PL.on && DRIVE.on); return; }
  if (PL.mode === 'tts') { speechSynthesis.cancel(); if (PL.on) speakPara(); }
  else { if (PL.on) { if (PL.audio && PL.audio.src && PL.audio.paused && PL.audio.currentTime > 0) PL.audio.play(); else playFile(); } else if (PL.audio) PL.audio.pause(); }
  updPlayer(); wake(PL.on);
}
function skip(d) { if (PL.mode === 'local') { PL.audio.currentTime = clamp(PL.audio.currentTime + d * 30, 0, PL.dur || 1e9); saveListen(); updPlayer(); return; } const was = PL.on; speechSynthesis.cancel(); if (PL.audio) PL.audio.pause(); PL.k = clamp(PL.k + d, 0, PL.paras.length - 1); saveListen(); if (was) { PL.on = true; PL.mode === 'tts' ? speakPara() : playFile(); } updPlayer(); }
function stopListen() { PL.on = false; try { speechSynthesis.cancel(); } catch (e) { } if (PL.audio) PL.audio.pause(); wake(false); }
function saveListen() {
  if (PL.sum || !PL.b) return;
  if (PL.mode === 'local') {
    const tot = Math.max(1, Math.ceil((PL.dur || 1) / 10)), frac = Object.keys(PL.buckets).length / tot, k = `lis:${PL.b}:${PL.i}`, cur = kv(k) || {};
    setKv(`lpos:${PL.b}:${PL.i}`, { sec: PL.audio ? PL.audio.currentTime : 0 });
    const done = cur.done || (PL.dur && frac >= 0.9 ? 1 : 0);
    setKv(k, Object.assign({}, cur, { bk: PL.buckets, p: Math.min(1, frac), done, used: cur.done ? cur.used : 0 }));
    if (done && !cur.done) toast('🎧 Listened — take the quiz to pass this chapter');
    return;
  }
  const n = Object.keys(PL.spoken).length, frac = n / Math.max(1, PL.paras.length), k = `lis:${PL.b}:${PL.i}`, cur = kv(k) || {};
  setKv(`lpos:${PL.b}:${PL.i}`, { k: PL.k });
  setKv(k, Object.assign({}, cur, { s: PL.spoken, p: frac, done: cur.done || (frac >= 0.9 && S.settings.rate <= 2 ? 1 : 0), used: cur.done ? cur.used : 0 }));
  if (frac >= 0.9 && !cur.done) toast('🎧 Listened — take the quiz to pass this chapter');
}
function onListenEnd() { saveListen(); if (DRIVE.on && PL.mode === 'local') { nextChapter(1); return; } if (DRIVE.on) { const b = S.books.find(x => x.id === PL.b), nx = b && b.chapters.find(c => c.idx === PL.i + 1); if (nx && !PL.sum) startListen(PL.b, PL.i + 1); } }
function updPlayer() {
  if (PL.mode === 'local' && PL.audio) { const ct = PL.audio.currentTime, du = PL.dur || 0, t = $('#pl-t'); if (t) t.textContent = `${fmtT(ct)} / ${fmtT(du)}`; const pg = $('#pl-pg'); if (pg) pg.style.width = (du ? ct / du * 100 : 0) + '%'; const b = $('#pl-b'); if (b) b.textContent = PL.on ? '❚❚' : '▶'; const d = $('#dr-b'); if (d) d.textContent = PL.on ? '❚❚ Pause' : '▶ Play'; const dp = $('#dr-p'); if (dp) dp.textContent = `${fmtT(ct)} of ${fmtT(du)}`; const lp = $('#pl-heard'); if (lp) lp.textContent = Math.round(Object.keys(PL.buckets).length / Math.max(1, Math.ceil(du / 10)) * 100) + '% heard'; return; }
  const t = $('#pl-t'); if (t) t.textContent = `${Math.min(PL.k + 1, PL.paras.length)} / ${PL.paras.length}`; const b = $('#pl-b'); if (b) b.textContent = PL.on ? '❚❚' : '▶'; const d = $('#dr-b'); if (d) d.textContent = PL.on ? '❚❚ Pause' : '▶ Play'; const dp = $('#dr-p'); if (dp) dp.textContent = `Part ${Math.min(PL.k + 1, PL.paras.length)} of ${PL.paras.length}`; const pg = $('#pl-pg'); if (pg) pg.style.width = (PL.k / Math.max(1, PL.paras.length) * 100) + '%'; const cur = $('#pl-txt'); if (cur) cur.textContent = PL.paras[PL.k] || ''; }
let WL = null; async function wake(on) { try { if (on && 'wakeLock' in navigator && !WL) WL = await navigator.wakeLock.request('screen'); if (!on && WL) { WL.release(); WL = null; } } catch (e) { } }
async function viewListen() {
  if (!PL.b) return `<section class="card"><h2>🎧 Listen</h2><p class="small">Pick a chapter in your library and tap <b>Listen</b>. Drive mode gives you big buttons for the car.</p>${continueList()}</section>`;
  const b = S.books.find(x => x.id === PL.b), c = b && b.chapters.find(x => x.idx === PL.i);
  return `<section class="card player"><div class="tiny muted">${esc(b ? b.title : '')}</div><h2>${PL.sum ? 'Summary: ' : ''}${esc(c ? c.title : '')}</h2>
   <div class="pbar"><i id="pl-pg" style="width:${PL.k / Math.max(1, PL.paras.length) * 100}%"></i></div><div class="tiny muted" id="pl-t">${PL.k + 1} / ${PL.paras.length}</div>
   <div><button class="ctl" data-act="pskip" data-d="-1">⏮</button><button class="big" data-act="pplay" id="pl-b">${PL.on ? '❚❚' : '▶'}</button><button class="ctl" data-act="pskip" data-d="1">⏭</button></div>
   <div class="row" style="justify-content:center"><label class="small">Speed <select data-act="rate">${[0.8, 1, 1.15, 1.25, 1.5, 1.75, 2].map(r => `<option ${S.settings.rate == r ? 'selected' : ''}>${r}</option>`).join('')}</select></label><button class="btn blue" data-act="drive">🚗 Drive mode</button></div>
   ${PL.mode === 'local' ? `<p class="small"><span id="pl-heard"></span> · ⏮ ⏭ jump 30 s</p>` : `<p class="small" id="pl-txt" style="text-align:left;opacity:.85">${esc(PL.paras[PL.k] || '')}</p>`}
   <p class="tiny muted">${PL.mode === 'local' ? 'Kokoro Heart audio saved on this device — works offline and keeps playing with the screen locked.' : PL.mode === 'file' ? 'Kokoro Heart audio.' : 'Device voice (no audio file for this chapter on this device). Keep the screen on while it reads. Add audio in Library → book → •••.'}</p></section>${continueList()}`;
}
function continueList() {
  const items = Object.entries(S.kv).filter(([k, v]) => k.startsWith('lpos:') && !(kv('lis:' + k.slice(5)) || {}).done).sort((a, b) => b[1].u - a[1].u).slice(0, 5);
  if (!items.length) return '';
  return `<h3>Continue</h3>${items.map(([k]) => { const [, b, i] = k.split(':'), bk = S.books.find(x => x.id === b), c = bk && bk.chapters.find(x => x.idx === +i); return c ? `<button class="chrow" data-act="listen" data-b="${b}" data-i="${i}"><span class="cn">🎧</span><span class="ct">${esc(c.title)}<br><span class="tiny muted">${esc(bk.title)}</span></span></button>` : ''; }).join('')}`;
}
/* drive mode: big buttons, no reading, no quizzes. Opens automatically from …/study/#drive (iPhone Shortcut when the car connects). */
const DRIVE = { on: false };
function driveOn() {
  DRIVE.on = true; let el = $('#drive'); if (!el) { el = document.createElement('div'); el.id = 'drive'; el.className = 'drive'; document.body.appendChild(el); }
  const b = S.books.find(x => x.id === PL.b), c = b && b.chapters.find(x => x.idx === PL.i);
  el.innerHTML = `<div><div class="dt">${c ? esc(c.title) : 'Nothing playing'}</div><div class="ds">${b ? esc(b.title) + ' · <span id="dr-p"></span>' : 'Pick a chapter in Listen first'}</div></div>
   <button class="dplay" data-act="pplay" id="dr-b">${PL.on ? '❚❚ Pause' : '▶ Play'}</button>
   <div class="drow"><button data-act="pskip" data-d="-1">⏪ ${PL.mode === 'local' ? '30 s' : 'Back'}</button><button data-act="pskip" data-d="1">${PL.mode === 'local' ? '30 s' : 'Next'} ⏩</button></div>${PL.mode === 'local' ? '<div class="drow"><button data-act="pchap" data-d="-1">⏮ Prev chapter</button><button data-act="pchap" data-d="1">Next chapter ⏭</button></div>' : ''}
   <button class="dexit" data-act="driveoff">Exit drive mode</button>`;
  updPlayer(); wake(true);
}
function driveOff() { DRIVE.on = false; const el = $('#drive'); if (el) el.remove(); if (!PL.on) wake(false); }

/* ---------- quiz & mock exam ---------- */
const QZ = { list: [], k: 0, right: 0, ans: [], t0: 0, timer: 0, kind: 'quiz', b: null, i: null, how: null };
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
async function startQuiz(bid, i) {
  const ch = await getCh(bid, i), pr = kv(`pass:${bid}:${i}`) || {}, rd = kv(`read:${bid}:${i}`) || {}, ls = kv(`lis:${bid}:${i}`) || {};
  const how = rd.done && !rd.used ? 'read' : ls.done && !ls.used ? 'listen' : null;
  const miss = (kv(`miss:${bid}:${i}`) || {}).q || [];
  let pool = shuffle(ch.quiz || []); if ((pr.n || 0) >= 1 && miss.length) pool = pool.sort((a, b) => (miss.includes(b.q) ? 1 : 0) - (miss.includes(a.q) ? 1 : 0)); // 2nd pass: your misses first
  Object.assign(QZ, { list: pool.slice(0, 10).map(q => { const o = shuffle(q.o.map((t, j) => ({ t, ok: j === q.a }))); return Object.assign({}, q, { opts: o }); }), k: 0, right: 0, ans: [], kind: 'quiz', b: bid, i, how });
  if (!QZ.list.length) return toast('No quiz yet — wait for Claude to process this chapter');
  if (!how) toast('Practice mode: read to the end or listen first for this to count');
  showQ();
}
async function startExam(bid) {
  const b = S.books.find(x => x.id === bid); let pool = [];
  for (const c of b.chapters) { const ch = await getCh(bid, c.idx); (ch.quiz || []).forEach(q => pool.push(Object.assign({ ch: c.title }, q))); }
  if (pool.length < 10) return toast('Not enough processed chapters for a mock exam yet (need 10+ questions)');
  const n = Math.min(40, pool.length);
  Object.assign(QZ, { list: shuffle(pool).slice(0, n).map(q => Object.assign({}, q, { opts: shuffle(q.o.map((t, j) => ({ t, ok: j === q.a }))) })), k: 0, right: 0, ans: [], kind: 'exam', b: bid, i: null, how: null });
  showQ();
}
function showQ() {
  clearInterval(QZ.timer); const q = QZ.list[QZ.k]; if (!q) return endQuiz();
  QZ.t0 = Date.now(); const lim = 60;
  sheet(`<div class="qbar"><span>${QZ.kind === 'exam' ? 'Mock exam' : 'Quiz'} · ${QZ.k + 1}/${QZ.list.length}</span><span id="qt">${lim}s</span></div>
   <h3>${esc(q.q)}</h3>${q.src && q.src !== 'book' ? `<span class="src-g">${esc(q.src)}</span>` : ''}${q.ch ? `<div class="tiny muted">${esc(q.ch)}</div>` : ''}
   ${q.opts.map((o, j) => `<button class="qopt" data-act="qans" data-j="${j}">${String.fromCharCode(65 + j)}. ${esc(o.t)}</button>`).join('')}<div id="qwhy"></div>`);
  QZ.timer = setInterval(() => { const left = lim - Math.floor((Date.now() - QZ.t0) / 1000), e = $('#qt'); if (e) e.textContent = left + 's'; if (left <= 0) answer(-1); }, 500);
}
function answer(j) {
  clearInterval(QZ.timer); const q = QZ.list[QZ.k]; if (q.done) return; q.done = 1;
  const ok = j >= 0 && q.opts[j].ok; if (ok) QZ.right++; QZ.ans.push({ q: q.q, ok });
  $$('.qopt').forEach((b, k) => { if (q.opts[k].ok) b.classList.add('right'); else if (k === j) b.classList.add('wrong'); b.disabled = true; });
  $('#qwhy').innerHTML = `<p class="small">${ok ? '✓ Correct.' : j < 0 ? '⏱ Time’s up.' : '✗ Not quite.'} ${esc(q.why || '')}</p><button class="btn" data-act="qnext">${QZ.k + 1 < QZ.list.length ? 'Next' : 'Finish'}</button>`;
}
function endQuiz() {
  const n = QZ.list.length, pct = Math.round(QZ.right / n * 100);
  if (QZ.kind === 'quiz') {
    const k = `pass:${QZ.b}:${QZ.i}`, pr = kv(k) || {}, miss = QZ.ans.filter(a => !a.ok).map(a => a.q);
    setKv(`miss:${QZ.b}:${QZ.i}`, { q: miss });
    let msg = `${pct}% — ${pct >= 80 ? 'pass' : 'not yet (80% needed)'}`;
    if (pct >= 80 && QZ.how) {
      const pass = (pr.n || 0) + 1; setKv(k, { n: pass, best: Math.max(pr.best || 0, pct), last: pct });
      const uk = `${QZ.how === 'read' ? 'read' : 'lis'}:${QZ.b}:${QZ.i}`; setKv(uk, Object.assign({}, kv(uk), { used: 1, done: 0, p: 0, s: {} })); // the next pass needs a fresh read/listen
      const b = S.books.find(x => x.id === QZ.b), c = b.chapters.find(x => x.idx === QZ.i);
      toLQ({ kind: 'chap', book: b.id, bookTitle: b.title, chapters: b.chapters.length, idx: QZ.i, chTitle: c.title, how: QZ.how, score: pct, pass });
      msg += ` · pass ${pass} sent to Life Quest ⚔`;
    } else if (pct >= 80) setKv(k, Object.assign({}, pr, { best: Math.max(pr.best || 0, pct) }));
    sheet(`<h2>${pct >= 80 ? '🎉' : '📚'} ${msg}</h2><p class="small">${QZ.right} of ${n} correct.${!QZ.how ? ' Practice round — read or listen to the chapter for it to count.' : ''}</p><button class="btn" data-act="close">Done</button>`);
  } else {
    const b = S.books.find(x => x.id === QZ.b); toLQ({ kind: 'exam', book: b.id, bookTitle: b.title, score: pct, n });
    setKv(`exam:${b.id}:${Date.now()}`, { score: pct, n });
    sheet(`<h2>⏱ Mock exam: ${pct}%</h2><p class="small">${QZ.right} of ${n} correct. Sent to Life Quest — pick which boss it attacks when you open it.</p><button class="btn" data-act="close">Done</button>`);
  }
}

/* ---------- flashcards (spaced repetition) ---------- */
function planCard() { // this week's study plan, made by Life Quest from your progress, duty days and exam date
  let w = null; try { w = JSON.parse(localStorage.getItem('lq.weekplan.v1') || 'null'); } catch (e) { }
  if (!w || !w.study) return '';
  const t = dkey(), d = new Date(), wk = (() => { const x = new Date(d); x.setHours(12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dkey(x); })(); if (w.wk !== wk) return '';
  return `<section class="card"><div class="row" style="margin:0;justify-content:space-between"><h2 style="margin:0">📅 This week</h2><a class="btn small" href="../quest/">Life Quest</a></div>
   ${w.study.filter(x => x.what).map(x => `<div class="plrow${x.k === t ? ' today' : ''}"><b>${esc(x.day)}</b><span class="small">${esc(x.what)}</span></div>`).join('')}
   ${(w.studyNotes || []).map(n => `<p class="tiny muted" style="margin:6px 0 0">${esc(n)}</p>`).join('')}</section>`;
}
async function dueCards(limit = 60) {
  const out = [], today = dkey();
  for (const b of S.books) for (const c of b.chapters) { const ch = await getCh(b.id, c.idx); (ch.cards || []).forEach((cd, n) => { const k = `srs:${b.id}:${c.idx}:${n}`, s = kv(k); if (!s || s.due <= today) out.push({ k, f: cd.f, b: cd.b, src: cd.src, ch: c.title, isNew: !s }); }); }
  const old = out.filter(x => !x.isNew), fresh = out.filter(x => x.isNew).slice(0, 20); return old.concat(fresh).slice(0, limit);
}
const CD = { list: [], k: 0, flip: false, n: 0 };
async function viewReview() {
  const due = await dueCards(500), today = (kv('rev:' + dkey()) || {}).n || 0;
  return `<section class="card"><h2>🃏 Review</h2><p class="small"><b>${due.length}</b> cards due · ${today} reviewed today${today >= 20 ? ' ✓ counted in Life Quest' : ` · ${20 - today} more to earn INT in Life Quest`}</p>
   <button class="btn" data-act="cardsall" ${due.length ? '' : 'disabled'}>Start review</button>
   <p class="tiny muted">Cards come from Claude’s processing of your chapters. Ones you miss come back sooner.</p></section>
   <section class="card"><h2>⏱ Mock exams</h2>${S.books.map(b => `<button class="chrow" data-act="exam" data-b="${b.id}"><span class="cn">⏱</span><span class="ct">${esc(b.title)}<br><span class="tiny muted">${Object.entries(S.kv).filter(([k]) => k.startsWith('exam:' + b.id)).map(([, v]) => v.score + '%').slice(-5).join(' · ') || 'no attempts yet'}</span></span></button>`).join('') || '<p class="small muted">Add a book first.</p>'}</section>`;
}
async function startCards(list) { CD.list = list; CD.k = 0; CD.flip = false; if (!list.length) return toast('No cards due'); showCard(); }
function showCard() {
  const c = CD.list[CD.k]; if (!c) { closeSheet(); render(); return toast('Review done 🎉'); }
  sheet(`<div class="qbar"><span>${CD.k + 1}/${CD.list.length}</span><span>${esc(c.ch)}</span></div><div class="flash" data-act="flip">${esc(CD.flip ? c.b : c.f)}</div>${c.src && c.src !== 'book' ? `<span class="src-g">${esc(c.src)}</span>` : ''}
   ${CD.flip ? `<div class="grades"><button data-act="grade" data-g="0">Again</button><button data-act="grade" data-g="3">Hard</button><button data-act="grade" data-g="4">Good</button><button data-act="grade" data-g="5">Easy</button></div>` : '<p class="tiny muted" style="text-align:center">Tap the card to see the answer</p>'}`);
}
function grade(g) {
  const c = CD.list[CD.k], s = kv(c.k) || { ef: 2.5, int: 0, reps: 0 };
  let { ef, int, reps } = s; ef = Math.max(1.3, ef + 0.1 - (5 - g) * (0.08 + (5 - g) * 0.02));
  if (g < 3) { reps = 0; int = 1; } else { reps++; int = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(int * ef); if (g === 3) int = Math.max(1, Math.round(int * 0.6)); }
  const due = new Date(); due.setDate(due.getDate() + int); setKv(c.k, { ef, int, reps, due: dkey(due) });
  const rk = 'rev:' + dkey(), r = kv(rk) || { n: 0 }; r.n++; setKv(rk, r);
  if (r.n === 20 && !r.sent) { setKv(rk, Object.assign({}, r, { sent: 1 })); toLQ({ kind: 'cards', n: 20, day: dkey() }); toast('20 cards today — sent to Life Quest ⚔'); }
  if (g < 3) CD.list.push(Object.assign({}, c)); CD.k++; CD.flip = false; showCard();
}

/* ---------- Ask Claude ---------- */
async function viewAsk() {
  const pend = S.queue.filter(j => j.t === 'ask');
  return `<section class="card"><h2>💬 Ask Claude</h2><textarea id="ask-q" rows="3" placeholder="e.g. Compare FIGO 2018 vs 2023 staging for cervical cancer"></textarea>
   <label class="small">About<select id="ask-b"><option value="">Anything</option>${S.books.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}</select></label>
   <div class="row"><button class="btn" data-act="askgo">Send to Claude</button><button class="btn ghost" data-act="asknow">Open in Claude now ↗</button></div>
   <p class="tiny muted">Sent questions are answered within about an hour (works offline — sends when you’re back online). “Open in Claude now” answers right away in the Claude app.</p></section>
   <section class="card"><h2>Answers</h2>${pend.map(j => `<div class="feed"><span class="tiny muted">waiting</span><span>${esc(j.q)}</span></div>`).join('')}
   ${S.answers.map(a => `<div style="padding:8px 0;border-bottom:1px solid #1c2130"><b class="small">${esc(a.q)}</b>${a.a ? `<div class="ans">${esc(a.a)}</div>` : '<div class="tiny muted">⏳ waiting for Claude</div>'}</div>`).join('') || (pend.length ? '' : '<p class="small muted">No questions yet. Tip: select text while reading → 💬 Ask Claude.</p>')}</section>`;
}
function ask(q, book, idx, ctx) {
  if (!q.trim()) return; S.queue.push({ t: 'ask', q: q.trim(), book: book && !String(book).startsWith('local-') ? book : null, idx, ctx }); save(); toast(online() ? 'Sent — Claude answers within about an hour' : 'Saved — sends when you’re back online'); sync();
}
const claudeLink = q => 'https://claude.ai/new?q=' + encodeURIComponent(q);

/* ---------- Me: devices, settings, drive shortcut ---------- */
async function viewMe() {
  const id = ident(), est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
  return `<a class="card" href="../help/" style="display:block;text-decoration:none;color:inherit"><b>❓ Help & guides</b><br><span class="tiny muted">Adding books and audio, Google Drive, linking devices, drive mode, FAQ</span></a><section class="card"><h2>👤 ${esc((id && id.name) || 'Not linked')}</h2><p class="small">${id && id.member ? (id.linked ? '✓ Linked with your recovery key.' : '✓ Linked to Life Quest on this device — verified results go there.') : 'Not linked yet.'}</p>
   ${id && !id.member && !id.linked ? `<p class="small"><b>On this phone:</b> open Life Quest → <b>Party</b> tab → <b>Start a party</b> (works with just you). Then come back here — it links by itself.</p><a class="btn small" href="../quest/#party">Open Life Quest → Party</a>` : ''}
   ${!(id && id.member) || id.linked ? `<p class="small">On a laptop or iPad: paste the <b>recovery key</b> from Life Quest (iPhone → More → Settings → Recovery key) to use the same library here — or the 6-digit code from Life Quest → More → <b>Sign in another device</b>.</p><div class="row"><input id="linkkey" placeholder="6-digit code or LQR1… key"><button class="btn small" data-act="link">Link</button>${id && id.linked ? '<button class="btn ghost small" data-act="unlink">Unlink</button>' : ''}</div>` : ''}
   <a class="btn ghost small" href="../quest/">Open Life Quest</a></section>
  <section class="card"><h2>📱 This device</h2><label class="small">Name<input data-act="devname" value="${esc(S.device.name)}"></label>
   <label class="small">Type<select data-act="devkind">${['phone', 'tablet', 'laptop'].map(k => `<option ${S.device.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
   <h3>My devices</h3>${(S.devices || []).map(d => `<div class="feed"><span>${d.kind === 'tablet' ? '📱' : d.kind === 'laptop' ? '💻' : '📱'}</span><span>${esc(d.name)}${d.id === S.device.id ? ' <span class="chip">this one</span>' : ''}</span><span class="tiny muted">${new Date(d.seen).toLocaleDateString()}</span>${d.id !== S.device.id ? `<button class="x" data-act="forget" data-id="${d.id}">✕</button>` : ''}</div>`).join('') || '<p class="tiny muted">Devices appear after the first sync.</p>'}
   <div class="row"><button class="btn small" data-act="syncnow">Sync now</button></div><p class="tiny muted">${S.lastSync ? 'Last sync ' + new Date(S.lastSync).toLocaleString() : 'Not synced yet'}${est ? ` · ${(est.usage / 1048576).toFixed(1)} MB stored here` : ''}</p></section>
  <section class="card"><h2>⚙ Reading & listening</h2>
   <label class="small">Text size <input type="range" min="14" max="28" value="${S.settings.size}" data-act="size"></label>
   <label class="small">Theme<select data-act="theme">${['dark', 'sepia', 'light'].map(t => `<option ${S.settings.theme === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
   <label class="small">Device voice (until Kokoro audio is available)<select data-act="voice"><option value="">Best available</option>${(speechSynthesis.getVoices() || []).filter(v => /^en/.test(v.lang)).map(v => `<option ${S.settings.voice === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
   <label class="sw"><input type="checkbox" data-act="auto" ${S.settings.auto ? 'checked' : ''}> Send new books to Claude automatically</label></section>
  <section class="card"><h2>🚗 Drive mode</h2><p class="small">Turns on by itself when your iPhone connects to the car, and there’s always a manual button in Listen.</p>
   <ol class="small"><li>Shortcuts → Automation → <b>+</b> → <b>Bluetooth</b> → pick your car → <b>Run immediately</b>.</li><li>Action: <b>Open URLs</b> → <code class="tiny">${esc(location.origin + location.pathname)}#drive</code></li></ol>
   <p class="tiny muted">If your wife connects her phone instead, just tap 🚗 Drive mode in Listen.</p><button class="btn blue small" data-act="drive">Try drive mode</button></section>`;
}

/* ---------- Life Quest inbox (same site) ---------- */
function toLQ(ev) {
  let box = null; try { box = JSON.parse(localStorage.getItem('lq.study.v1') || 'null'); } catch (e) { }
  box = box && Array.isArray(box.items) ? box : { v: 1, items: [] };
  const body = Object.assign({ id: uid('sh'), t: Date.now(), device: S.device.name }, ev);
  const item = Object.assign({}, body, { sig: fnv(LQ_KEY + JSON.stringify(body)) });
  box.items.push(item); box.items = box.items.slice(-200);
  try { localStorage.setItem('lq.study.v1', JSON.stringify(box)); } catch (e) { }
  setKv('lqev:' + item.id, { item }); // travels with sync, so passes made on the laptop/iPad reach Life Quest on the phone
}
function mergeLQ() { // copy results synced from other devices into this device's Life Quest inbox
  let box = null; try { box = JSON.parse(localStorage.getItem('lq.study.v1') || 'null'); } catch (e) { }
  box = box && Array.isArray(box.items) ? box : { v: 1, items: [] }; const have = new Set(box.items.map(x => x.id)); let n = 0;
  for (const [k, v] of Object.entries(S.kv)) if (k.startsWith('lqev:') && v.item && !have.has(v.item.id) && v.item.t > Date.now() - 30 * 864e5) { box.items.push(v.item); n++; }
  if (n) { box.items = box.items.slice(-200); try { localStorage.setItem('lq.study.v1', JSON.stringify(box)); } catch (e) { } }
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return; const d = el.dataset;
  switch (d.act) {
    case 'close': clearInterval(QZ.timer); closeSheet(); render(); break;
    case 'import': { const f = $('#imp-file'); f.value = ''; f.click(); break; }
    case 'impm': if (e.target.tagName === 'INPUT') return; splitSheet(d.m, +($('#imp-n') || {}).value || 15); break;
    case 'impsave': saveImport(); break;
    case 'book': LIB.book = d.b; render(); window.scrollTo(0, 0); break;
    case 'libback': LIB.book = null; render(); break;
    case 'chapter': chapterSheet(d.b, +d.i); break;
    case 'process': case 'process1': { const b = S.books.find(x => x.id === d.b); if (b.local) { const j = S.queue.find(x => x.t === 'upload' && x.book === b.id); if (j) j.process = true; save(); toast('Will be sent to Claude after it uploads'); break; } const idx = d.act === 'process1' ? [+d.i] : null; S.queue.push({ t: 'process', book: b.id, idx }); b.chapters.forEach(c => { if (!idx || idx.includes(c.idx)) c.status = 'pending'; }); save(); closeSheet(); render(); toast('Queued for Claude — usually done within the hour'); sync(); break; }
    case 'bookmenu': { const b = S.books.find(x => x.id === d.b); sheet(`<h2>${esc(b.title)}</h2><button class="btn blue" data-act="addaudio" data-b="${b.id}">🎧 Add audio files (MP3) to this book</button><p class="tiny muted">Pick all the chapter MP3s at once (e.g. your Kokoro Heart audiobook). They’re matched to chapters by name and saved on this device for offline listening. <a href="../help/#audio">Step-by-step guide</a></p><label class="sw"><input type="checkbox" data-act="offline" data-b="${b.id}" ${b.offline ? 'checked' : ''}> Keep the full text on this device (offline)</label><button class="btn ghost danger" data-act="delbook" data-b="${b.id}">Delete this book everywhere</button>`); break; }
    case 'delbook': if (!confirm('Delete this book and its processed content from all your devices?')) return; { const b = S.books.find(x => x.id === d.b); if (b.cloud) { try { await rpc('sh_del_book', { p_book: b.id }); } catch (er) { return toast(esc(er.message)); } } await dbDel('ch', b.id + ':'); S.books = S.books.filter(x => x !== b); S.queue = S.queue.filter(j => j.book !== b.id); LIB.book = null; save(); closeSheet(); render(); } break;
    case 'read': openReader(d.b, +d.i); break;
    case 'rclose': READ.open = false; render(); chapterSheet(READ.b, READ.i); break;
    case 'rsize': S.settings.size = clamp(S.settings.size + +d.d, 14, 28); save(); document.documentElement.style.setProperty('--rd', S.settings.size + 'px'); break;
    case 'rtheme': S.settings.theme = { dark: 'sepia', sepia: 'light', light: 'dark' }[S.settings.theme]; save(); $('#reader').className = 'reader ' + S.settings.theme; break;
    case 'rdone': finishReading(); break;
    case 'shl': { const t = $('#selpop').dataset.t; READ.hl.push({ t }); setKv(`hl:${READ.b}:${READ.i}`, { list: READ.hl }); getSelection().removeAllRanges(); const y = scrollY; renderReader(); scrollTo(0, y); toast('Highlighted'); break; }
    case 'sask': { const t = $('#selpop').dataset.t, q = prompt('Your question about this passage:', 'Explain this and how it applies in practice'); if (q) ask(q, READ.b, READ.i, t); getSelection().removeAllRanges(); break; }
    case 'sexplain': { const t = $('#selpop').dataset.t; ask('Explain this simply, with the key exam points and any updated guideline (label guideline content):', READ.b, READ.i, t); getSelection().removeAllRanges(); break; }
    case 'summary': summarySheet(d.b, +d.i); break;
    case 'speaksum': startListen(d.b, +d.i, true); break;
    case 'listen': startListen(d.b, +d.i); break;
    case 'pplay': playPause(); break;
    case 'pskip': skip(+d.d); break;
    case 'pchap': nextChapter(+d.d); break;
    case 'addaudio': { let f = $('#aud-file'); if (!f) { f = document.createElement('input'); f.type = 'file'; f.id = 'aud-file'; f.hidden = true; f.accept = 'audio/*,.mp3,.m4a'; f.multiple = true; document.body.appendChild(f); } f.value = ''; f.onchange = () => addAudioFiles(d.b, [...f.files]); f.click(); break; }
    case 'drive': if (!PL.b) { const last = Object.entries(S.kv).filter(([k]) => k.startsWith('lpos:')).sort((a, b) => b[1].u - a[1].u)[0]; if (last) { const [, b, i] = last[0].split(':'); await startListen(b, +i); playPause(false); } } driveOn(); break;
    case 'driveoff': driveOff(); render(); break;
    case 'quiz': startQuiz(d.b, +d.i); break;
    case 'exam': startExam(d.b); break;
    case 'qans': answer(+d.j); break;
    case 'qnext': QZ.k++; showQ(); break;
    case 'cards': { const ch = await getCh(d.b, +d.i); startCards((ch.cards || []).map((c, n) => ({ k: `srs:${d.b}:${d.i}:${n}`, f: c.f, b: c.b, src: c.src, ch: ch.title || '' }))); break; }
    case 'cardsall': startCards(await dueCards()); break;
    case 'flip': CD.flip = !CD.flip; showCard(); break;
    case 'grade': grade(+d.g); break;
    case 'askch': { closeSheet(); TAB = 'ask'; await render(); $('#ask-b').value = d.b; $('#ask-q').focus(); break; }
    case 'askgo': ask($('#ask-q').value, $('#ask-b').value || null, null, null); $('#ask-q').value = ''; render(); break;
    case 'asknow': { const q = $('#ask-q').value.trim(); if (!q) return toast('Type your question first'); const b = S.books.find(x => x.id === $('#ask-b').value); location.href = claudeLink(q + (b ? `\n\n(Context: I'm studying “${b.title}”.)` : '')); break; }
    case 'syncnow': sync(); break;
    case 'link': { try { const v = $('#linkkey').value.trim(); let o; if (/^\d{6}$/.test(v)) { const r = await fetch(`${SB.url}/rest/v1/rpc/lq_pair_use`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: v }) }); const j = await r.json(); if (!r.ok) throw new Error(j.message); o = { m: j.member, s: j.secret, c: j.code }; } else o = JSON.parse(atob(v.replace(/^LQR1\./, ''))); S.link = { member: o.m, secret: o.s, code: o.c, name: S.device.name }; save(); await rpc('sh_books', {}); toast('✓ Linked — syncing your library'); sync(); render(); } catch (er) { S.link = null; save(); toast('That key didn’t work'); } break; }
    case 'unlink': S.link = null; save(); render(); break;
    case 'forget': try { await rpc('sh_forget_device', { p_device: d.id }); S.devices = (S.devices || []).filter(x => x.id !== d.id); save(); render(); } catch (er) { toast(esc(er.message)); } break;
  }
});
document.addEventListener('change', e => {
  const el = e.target, a = el.dataset.act;
  if (el.id === 'imp-file' && el.files[0]) return importFile(el.files[0]);
  if (!a) return;
  if (a === 'rate') { S.settings.rate = +el.value; save(); if (PL.audio) PL.audio.playbackRate = S.settings.rate; }
  if (a === 'size') { S.settings.size = +el.value; save(); }
  if (a === 'theme') { S.settings.theme = el.value; save(); }
  if (a === 'voice') { S.settings.voice = el.value; save(); }
  if (a === 'auto') { S.settings.auto = el.checked; save(); }
  if (a === 'devname') { S.device.name = el.value.trim() || S.device.name; save(); sync(); }
  if (a === 'devkind') { S.device.kind = el.value; save(); sync(); }
  if (a === 'offline') { const b = S.books.find(x => x.id === el.dataset.b); b.offline = el.checked; save(); if (el.checked) { toast('Downloading for offline…'); sync(); } }
});
$$('nav button').forEach(b => b.addEventListener('click', () => { TAB = b.dataset.tab; READ.open = false; LIB.book = TAB === 'library' ? LIB.book : LIB.book; closeSheet(); render(); window.scrollTo(0, 0); }));

/* ---------- boot ---------- */
load();
{ const f = document.createElement('input'); f.type = 'file'; f.id = 'imp-file'; f.hidden = true; f.accept = 'application/pdf,.pdf,.txt,.md,text/plain,.json,application/json'; document.body.appendChild(f); }
function hashDrive() { if (location.hash !== '#drive') return; history.replaceState(null, '', location.pathname); setTimeout(() => { const last = Object.entries(S.kv).filter(([k]) => k.startsWith('lpos:')).sort((a, b) => b[1].u - a[1].u)[0]; if (!PL.b && last) { const [, b, i] = last[0].split(':'); startListen(b, +i).then(() => { playPause(false); driveOn(); }); } else driveOn(); }, 300); }
hashDrive(); addEventListener('hashchange', hashDrive);
render(); netBadge(); setTimeout(() => sync(true), 800);
setInterval(() => { if (!document.hidden) sync(true); }, 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(true); else if (S) save(); });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { if (TAB === 'me') render(); };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
window.SH = { get S() { return S; }, sync, getCh, putCh, toLQ, render };
})();
