/* Life Quest — JJ's life as an RPG. Vanilla JS, offline PWA. Data: localStorage 'lifequest.v1'.
   Reads The 8 (same site, key 'the8.state.v1') for workouts, body measurements, sleep/steps/protein and duty days. */
(() => {
'use strict';
const G = window.GAME, ST = G.STATS, ORDER = G.ORDER;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dkey(d); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const uid = p => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('en-US');
const KEY = 'lifequest.v1', T8 = 'the8.state.v1';
const DECAY_GRACE = 5, DECAY_RATE = 0.02, DECAY_FLOOR = 0.75;

/* ================= store ================= */
let DB, P; // DB = everything, P = active player
function newPlayer(name, world) {
  return {
    id: uid('p'), name, world, created: Date.now(), hue: world === 'jj' ? 42 : 320, linkThe8: world === 'jj',
    xp: Object.fromEntries(ORDER.map(s => [s, 0])), peak: Object.fromEntries(ORDER.map(s => [s, 0])), last: {},
    daily: {}, gold: 0, goldEarned: 0, income: [], log: [], books: world === 'jj' ? G.BOOKS.map(b => ({ id: b.id, n: b.n, ch: b.ch, done: Array(b.ch).fill(0) })) : [],
    pbs: {}, quests: {}, custom: [], lines: { mfm: false }, imported: { s: {}, d: {}, b: {} }, shield: {},
    streak: { cur: 0, best: 0, last: null }, raids: [], fortune: {}, loot: G.LOOT.map(l => ({ id: uid('l'), ...l })), claimed: [],
    ach: {}, journal: [], body: [], hcm: world === 'jj' ? 160 : '', title: '', lastTick: dkey(), settings: { voice: true, decay: true, cap: 200 },
  };
}
function load() {
  try { DB = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { DB = null; }
  if (!DB) DB = { v: 1, active: null, players: {}, cards: [] };
  P = DB.players[DB.active] || null;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Storage full — export a backup'); } }

/* ================= Cloud (Supabase: party sync + backup) =================
   No accounts: each player gets a member id + secret when they create/join a party. All access goes through
   SECURITY DEFINER functions that check the secret; tables are closed to the public. */
const SB = { url: 'https://gjpfazfglzxtajdbceao.supabase.co', key: 'sb_publishable_uCt2uNbvRxOHkz1LSoQnLw_PEK6Ptz5' };
const Cloud = {
  party: null, busy: false, lastPush: 0, lastPull: 0, err: '',
  async rpc(fn, args) {
    const r = await fetch(`${SB.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'Network error ' + r.status);
    return j;
  },
  auth() { return { p_member: P.cloud.member, p_secret: P.cloud.secret }; },
  async create() { const r = await this.rpc('lq_create_party', { p_name: P.name, p_card: cardOf(P) }); P.cloud = r; save(); await this.pull(true); return r; },
  async join(code) { const r = await this.rpc('lq_join_party', { p_code: code, p_name: P.name, p_card: cardOf(P) }); P.cloud = r; save(); await this.pull(true); return r; },
  async push(force) {
    if (!P || !P.cloud || this.busy) return; if (!force && Date.now() - this.lastPush < 60000) return;
    this.busy = true;
    try { const keep = P; await this.rpc('lq_push', Object.assign(this.auth(), { p_card: cardOf(P), p_save: P.settings.backup === false ? null : { v: 1, player: keep } })); this.lastPush = Date.now(); P.cloud.savedAt = Date.now(); this.err = ''; save(); }
    catch (e) { this.err = e.message; } finally { this.busy = false; }
  },
  async pull(force) {
    if (!P || !P.cloud) return null; if (!force && Date.now() - this.lastPull < 30000) return this.party;
    try {
      this.party = await this.rpc('lq_party', this.auth()); this.lastPull = Date.now(); this.err = '';
      // party quest rewards: each member collects their own once
      P.partyDone = P.partyDone || {};
      for (const q of this.party.quests) if (q.completed && !P.partyDone[q.id]) { P.partyDone[q.id] = 1; gain({ CHA: 60, WIS: 20 }, { a: 'pquest', n: 'Party quest: ' + q.title, g: 40 }, { nocap: true }); toast(`🤝 Party quest complete: ${esc(q.title)} (+60 CHA +20 WIS +40 G)`); say('quest_done'); }
      save();
    } catch (e) { this.err = e.message; if (/not allowed/.test(e.message)) { P.cloud = null; save(); toast('You are no longer in that party'); } }
    return this.party;
  },
  event(text) { if (P && P.cloud) this.rpc('lq_event', Object.assign(this.auth(), { p_text: text })).catch(() => { }); },
};
const recoveryKey = () => 'LQR1.' + btoa(JSON.stringify({ m: P.cloud.member, s: P.cloud.secret, c: P.cloud.code }));

/* ================= The 8 bridge ================= */
function the8() { try { return JSON.parse(localStorage.getItem(T8) || 'null'); } catch (e) { return null; } }
let EXD = null; // exercise ladder from The 8 (optional)
const LADDER = { pullup: ['dead-hang', 'scap-pull', 'neg-pullup', 'assisted-pullup', 'pullup', 'weighted-pullup'], row: ['bent-row', 'inv-row', 'fe-row', 'db-row'], pushup: ['incline-pushup', 'knee-pushup', 'pushup', 'deficit-pushup', 'decline-pushup'], dip: ['bench-dip', 'dip-hold', 'neg-dip', 'dip', 'weighted-dip'], pike: ['incline-pike', 'pike-pushup', 'elevated-pike', 'wall-hs'], squat: ['box-squat', 'squat', 'goblet-squat', 'tempo-squat'], split: ['supported-split', 'split-squat', 'db-split', 'bulgarian'], rdl: ['hip-hinge', 'kb-rdl', 'sl-rdl'] };
const ladderPos = (slot, vid) => { const l = LADDER[slot] || []; const i = l.indexOf(vid); return i < 0 ? (vid === 'db-press' ? 3 : 1) : i + 1; };

/* The 8 → Life Quest: only workouts JJ sends with "Send to Life Quest" in The 8 (signed, with set timestamps) count. */
const LQ_KEY = 'the8→lifequest·v1';
function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
function checkWorkout(w) { // plausibility: returns '' when fine, else the reason
  const sets = (w.ex || []).flatMap(e => (e.sets || []).map(x => Object.assign({ v: e.v }, x)));
  if (!sets.length) return 'no sets';
  if (w.start > Date.now() + 6e4 || w.start < Date.now() - 14 * 864e5) return 'date out of range';
  if (w.dur < sets.length * 20) return 'too short for the number of sets';
  if (sets.some(x => (x.r || 0) > 80 || (x.s || 0) > 600 || (x.w || 0) > 120)) return 'impossible numbers';
  const ts = sets.map(x => x.t).filter(t => t != null).sort((a, b) => a - b);
  for (let k = 1; k < ts.length; k++) if (ts[k] - ts[k - 1] < 8000) return 'sets logged too fast';
  return '';
}
function importThe8(quiet) {
  if (!P || !P.linkThe8) return null;
  const got = { sessions: 0, rejected: 0 };
  let inbox = null; try { inbox = JSON.parse(localStorage.getItem('lq.inbox.v1') || 'null'); } catch (e) { }
  for (const w of (inbox && inbox.items) || []) {
    if (P.imported.s[w.id]) continue;
    P.imported.s[w.id] = 1;
    const { sig, ...body } = w;
    if (sig !== fnv(LQ_KEY + JSON.stringify(body))) { got.rejected++; continue; }
    const why = checkWorkout(w); if (why) { got.rejected++; P.log.push({ id: uid('x'), t: Date.now(), a: 'reject', n: `The 8 workout not accepted (${why})`, xp: {} }); continue; }
    const sets = (w.ex || []).reduce((a, e) => a + (e.sets || []).length, 0);
    const reps = (w.ex || []).reduce((a, e) => a + (e.sets || []).reduce((b, x) => b + (x.r || 0), 0), 0);
    const xp = { STR: Math.round(15 + sets * 2 + reps * 0.1), VIT: 5 }; if (w.test) xp.STR += 20;
    gain(xp, { a: 'the8', n: `${w.name || 'Workout'} · ${sets} sets · ${Math.round(w.dur / 60)} min`, t: w.start, src: 'The 8', proof: 'the8' });
    got.sessions++;
  }
  const s = the8();
  if (s) for (const [k, t] of Object.entries(s.cal || {})) if ((t === 'duty' || t === 'away') && !P.shield[k]) P.shield[k] = t; // shield only — pay comes from the Work tab
  if (!quiet && (got.sessions || got.rejected)) setTimeout(() => toast(`From The 8: ${got.sessions} workout${got.sessions === 1 ? '' : 's'} added${got.rejected ? `, ${got.rejected} not accepted` : ''}`), 600);
  return got.sessions || got.rejected ? got : null;
}
/* Study Hall → Life Quest: chapter passes (quiz ≥80% after reading/listening), mock exams, flashcard days */
const SH_KEY = 'studyhall→lifequest·v1';
function importStudy(quiet) {
  if (!P) return null;
  let box = null; try { box = JSON.parse(localStorage.getItem('lq.study.v1') || 'null'); } catch (e) { }
  let n = 0; P.imported.sh = P.imported.sh || {}; P.examQ = P.examQ || [];
  for (const w of (box && box.items) || []) {
    if (P.imported.sh[w.id]) continue; P.imported.sh[w.id] = 1;
    const { sig, ...body } = w; if (sig !== fnv(SH_KEY + JSON.stringify(body))) continue;
    if (w.t < P.created - 864e5) continue;
    if (w.kind === 'chap') {
      let b = P.books.find(x => x.sh === w.book) || P.books.find(x => x.n.toLowerCase() === String(w.bookTitle).toLowerCase());
      if (!b && /sgop/i.test(w.bookTitle)) b = P.books.find(x => x.id === 'sgop');
      if (!b) { b = { id: 'sh-' + w.book, n: w.bookTitle, ch: w.chapters, done: Array(w.chapters).fill(0) }; P.books.push(b); }
      b.sh = w.book; if (b.ch < w.chapters) { b.done = b.done.concat(Array(w.chapters - b.ch).fill(0)); b.ch = w.chapters; }
      b.done[w.idx] = Math.max(b.done[w.idx] || 0, w.pass);
      const xp = { INT: (w.how === 'read' ? 30 : 20) + (w.score >= 90 ? 5 : 0) };
      gain(xp, { a: w.how === 'read' ? 'read' : 'listen', n: `${w.bookTitle} — ${w.chTitle} · pass ${w.pass} (${w.score}%)`, t: w.t, proof: 'study' }); n++;
    } else if (w.kind === 'cards') { gain({ INT: 8, WIS: 2 }, { a: 'cards', n: `Flashcard review · ${w.n} cards`, t: w.t, proof: 'study' }); n++; }
    else if (w.kind === 'exam') { P.examQ.push({ id: w.id, score: w.score, n: w.n, book: w.bookTitle, t: w.t }); n++; }
  }
  if (n && !quiet) setTimeout(() => toast(`📚 From Study Hall: ${n} result${n > 1 ? 's' : ''}`), 700);
  return n;
}
/* Music Studio → Life Quest: only minutes the microphone heard (signed inbox), mastered exercises and cleared units */
const MS_KEY = 'musicstudio→lifequest·v1', MS_NAMES = { piano: 'Piano', guitar: 'Guitar', uke: 'Ukulele', drums: 'Drums', violin: 'Violin', voice: 'Voice' };
const SERENE_MIN = 15;
function studio(k, dflt) { try { const v = localStorage.getItem('studio.' + k); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; } }
function musicMins(day) { return P.log.filter(x => x.src === 'Music Studio' && x.mins && dkey(new Date(x.t)) === day).reduce((t, x) => t + x.mins, 0); }
function hearthCard() {
  const m = weekFam(), g = hearthGoal();
  return `<div class="hearth"><div class="row" style="margin:0;justify-content:space-between"><b>❤ Hearth this week</b><span class="small">${Math.round(m / 6) / 10} / ${g / 60} h</span></div><div class="pbar"><i style="width:${Math.min(100, m / g * 100)}%"></i></div>
   <p class="tiny muted">Reach your weekly goal for a Hearth chest (+30 CHA +20 WIS +10 LUK +50 G). The first family moment after a duty gives a 🏠 Homecoming bonus. Your spouse confirms these as witness — no phone needed during the moment itself.</p>
   <label class="small">Weekly goal (hours) <input type="number" min="1" max="60" data-act="hearthset" value="${g / 60}" style="width:80px"></label></div>`;
}
/* ---- WORSHIP: morning devotion (World English Bible, public domain) — same passage for the whole party each day ---- */
let DV = null, DVA = null; // DV = loaded devotions; DVA = { day, audio, heardMax, dur, shown }
function dvLoad() { if (DV) return Promise.resolve(DV); return fetch('worship.json').then(r => r.json()).then(j => { DV = j; [0, 1].forEach(k => fetch('audio/dv_' + String(dvIndex(addDays(dkey(), k))).padStart(2, '0') + '.mp3').catch(() => { })); return DV; }).catch(() => null); }
setTimeout(() => { if (P) dvLoad(); }, 4000); // keep today's and tomorrow's devotion audio on the phone for offline mornings
function dvIndex(day) { const n = DV ? DV.items.length : 64, t = Math.floor(new Date(day + 'T12:00').getTime() / 864e5); return ((t % n) + n) % n; }
function dvDone(day = dkey()) { return !!(P.faith || {})[day]; }
function dvRun() { let n = 0, d = dkey(); if (!dvDone(d)) d = addDays(d, -1); while (dvDone(d)) { n++; d = addDays(d, -1); } return n; }
function dvState() { const t = dkey(); if (!DVA || DVA.day !== t) DVA = { day: t, heard: 0, dur: 0, shown: 0, since: Date.now() }; return DVA; }
function dvProven() { const s = dvState(); return (s.dur && s.heard >= s.dur * 0.9) || s.shown >= 60; }
function dvWatch() { // reading time counts only while the page is on screen
  const s = dvState(); clearInterval(dvWatch.t);
  dvWatch.t = setInterval(() => { if (TAB !== 'worship') return clearInterval(dvWatch.t); if (!document.hidden) { s.shown++; const b = $('#dv-amen'); if (b && dvProven() && b.disabled) { b.disabled = false; b.textContent = '🙏 Amen — I prayed'; } else if (b && b.disabled) b.textContent = `Read or listen first… ${Math.max(0, 60 - s.shown)} s`; } }, 1000);
}
function viewWorship() {
  if (!DV) { dvLoad().then(() => { if (TAB === 'worship') render(); }); return `<section class="card"><p class="muted">Opening today’s verse…</p></section>`; }
  const t = dkey(), x = DV.items[dvIndex(t)], done = dvDone(t), s = dvState(), playing = DVA && DVA.audio && !DVA.audio.paused, sp = (Cloud.party && P.cloud) ? Cloud.party.members.find(m => m.id !== P.cloud.member) : null;
  const run = dvRun();
  return `<section class="card worship">
   <div class="mhead"><h2>🕊 Morning devotion</h2><span class="chip">${run ? `🔥 ${run} day${run > 1 ? 's' : ''}` : 'Day 1'}</span></div>
   <p class="tiny muted">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · the same passage for everyone in your party today</p>
   <h3 class="dv-title">${esc(x.title)}</h3>
   <blockquote class="dv-verse">${esc(x.text)}<cite>${esc(x.ref)} · WEB</cite></blockquote>
   <button class="btn ${playing ? 'ghost' : ''} wide" data-act="dvplay">${playing ? '❚❚ Pause' : DVA && DVA.heard ? '▶ Continue listening' : '▶ Listen (Kokoro Heart voice)'}</button>
   <h4>Reflection</h4><p>${esc(x.reflect)}</p>
   <h4>For today</h4><p class="dv-today">${esc(x.today)}</p>
   <h4>Let’s pray</h4><p class="dv-prayer"><i>${esc(x.prayer)} Amen.</i></p>
   ${done ? `<p class="dv-done">✓ Done today${P.faith[t] && P.faith[t].early ? ' · before 9 AM' : ''}. See you tomorrow morning.</p>`
     : `<button class="btn wide" id="dv-amen" data-act="dvamen" ${dvProven() ? '' : 'disabled'}>${dvProven() ? '🙏 Amen — I prayed' : 'Read or listen first…'}</button>
        <p class="tiny muted">Counts when you’ve listened to the end or had it open for a minute of reading. +6 WIS, and +3 more before 9 AM.</p>`}
   <button class="btn ghost wide" data-act="dvtogether">🙏 We prayed together${sp ? ` (${esc(sp.name)})` : ''}</button>
   <p class="tiny muted">Your spouse confirms it on her phone (👀 witness). +4 WIS +4 CHA, and it counts as family time for the Hearth.</p>
  </section>
  <section class="card"><h3>Earlier this week</h3>${[1, 2, 3, 4, 5, 6].map(k => { const day = addDays(t, -k), y = DV.items[dvIndex(day)]; return `<details class="dv-past"><summary>${dvDone(day) ? '✓' : '·'} ${new Date(day + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })} — ${esc(y.title)} <span class="tiny muted">${esc(y.ref)}</span></summary><p class="small"><i>${esc(y.text)}</i></p><p class="small">${esc(y.reflect)}</p></details>`; }).join('')}
   <p class="tiny muted" style="margin-top:8px">Scripture: World English Bible (public domain). Reflections are plain-language and non-denominational.</p></section>`;
}
function dvPlay() {
  const s = dvState(), idx = dvIndex(s.day);
  if (s.audio && !s.audio.paused) { s.audio.pause(); return render(); }
  if (!s.audio) {
    s.audio = new Audio('audio/dv_' + String(idx).padStart(2, '0') + '.mp3');
    s.audio.addEventListener('loadedmetadata', () => { s.dur = s.audio.duration; });
    s.audio.addEventListener('timeupdate', () => { if (!document.hidden || 1) s.heard = Math.max(s.heard, s.audio.currentTime); });
    s.audio.addEventListener('ended', () => { s.heard = s.dur || s.audio.duration; render(); });
    try { if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: DV.items[idx].title, artist: DV.items[idx].ref, album: 'Morning devotion' }); } catch (e) { }
  }
  s.audio.play().catch(() => toast('Tap again to play')); setTimeout(render, 200);
}
function dvAmen() {
  const t = dkey(); if (dvDone(t) || !dvProven()) return;
  const x = DV.items[dvIndex(t)], early = new Date().getHours() < 9;
  P.faith = P.faith || {}; P.faith[t] = { i: dvIndex(t), early: early ? 1 : 0, t: Date.now() };
  gain({ WIS: 6, LUK: 1 }, { a: 'devotion', n: `🕊 Morning devotion — ${x.title} (${x.ref})`, proof: DVA && DVA.heard >= (DVA.dur || 1) * 0.9 ? 'listened' : 'read' });
  if (early) gain({ WIS: 3 }, { a: 'dvmorning', n: '🌅 Devotion before 9 AM' });
  save(); say('quest_done'); toast(`🙏 Amen. +${early ? 9 : 6} WIS · ${dvRun()} day${dvRun() > 1 ? 's' : ''} in a row`); render();
}
/* ---- Family: weekly hearth goal, homecoming after duty ---- */
function famMins(since) { return P.log.filter(x => x.fm && x.t >= since).reduce((t, x) => t + x.fm, 0); }
function weekFam() { return famMins(new Date(weekKey() + 'T00:00').getTime()); }
function hearthGoal() { return (P.settings.hearth || 7) * 60; }
function familyBonus(rec) {
  P.hearthW = P.hearthW || {}; P.homecome = P.homecome || {}; const msgs = [];
  const dk = Object.keys(P.duty || {}).find(k => { const e = P.duty[k], end = new Date(k + 'T09:00').getTime() + (e.hrs || 24) * 36e5; return !P.homecome[k] && rec.t >= end - 36e5 && rec.t <= end + 864e5; });
  if (dk) { P.homecome[dk] = 1; gain({ CHA: 10, VIT: 5, WIS: 5 }, { a: 'homecoming', n: `🏠 Homecoming — family time after duty (${dk})` }, { nocap: true }); msgs.push('🏠 Homecoming +10 CHA +5 VIT +5 WIS'); }
  const wk = weekKey(); if (!P.hearthW[wk] && weekFam() >= hearthGoal()) { P.hearthW[wk] = 1; gain({ CHA: 30, WIS: 20, LUK: 10 }, { a: 'hearth', n: `❤ Hearth chest — ${P.settings.hearth || 7} h of family time this week`, g: 50 }, { nocap: true }); msgs.push('❤ Hearth chest +30 CHA +20 WIS +10 LUK +50 G'); say('loot'); }
  if (msgs.length) { save(); render(); toast(msgs.join(' · ')); }
}
function sereneOn() { return (P.serene || 0) > Date.now(); }
function importMusic(quiet) {
  if (!P) return null;
  let box = null; try { box = JSON.parse(localStorage.getItem('lq.music.v1') || 'null'); } catch (e) { }
  let n = 0, mins = 0, msgs = []; P.imported.mu = P.imported.mu || {}; P.sereneDays = P.sereneDays || {}; P.unwound = P.unwound || {};
  for (const w of (box && box.items) || []) {
    if (P.imported.mu[w.id]) continue; P.imported.mu[w.id] = 1;
    const { sig, ...body } = w; if (sig !== fnv(MS_KEY + JSON.stringify(body))) continue;
    if (w.t < P.created - 864e5 || w.t > Date.now() + 6e4 || !MS_NAMES[w.room]) continue;
    const nm = MS_NAMES[w.room], main = w.room === 'voice' ? 'CHA' : 'DEX';
    if (w.kind === 'play') {
      const heard = Math.min(+w.heard || 0, +w.dur || 0, 3600); if (heard < 20) continue;
      const m = Math.round(heard / 6) / 10, act = G.ACTIONS.find(x => x.id === w.room), xp = {};
      for (const [s, v] of Object.entries(act.xp)) xp[s] = v * m / 10;
      xp.WIS = (xp.WIS || 0) + m / 10; // music calms the mind
      if (w.score != null && w.score >= 90) xp[main] = (xp[main] || 0) + 5;
      gain(xp, { a: w.room, n: `${nm}: ${w.title}${w.score != null ? ` · ${w.score}/100` : ''} · ${m} min heard`, t: w.t, mins: m, src: 'Music Studio', proof: 'music' });
      if (w.mastered) gain({ [main]: 15 }, { a: 'mmaster', n: `Mastered in Music Studio: ${w.title} (${w.score}/100)`, t: w.t, src: 'Music Studio', proof: 'music' });
      n++; mins += m;
      const day = dkey(new Date(w.t));
      if (!P.sereneDays[day] && musicMins(day) >= SERENE_MIN) { P.sereneDays[day] = 1; P.serene = Math.max(P.serene || 0, w.t + 864e5); gain({ WIS: 5, VIT: 3 }, { a: 'serene', n: '🎶 Serene — 15 minutes of music today (+10% DEX & INT XP for 24 h)', t: w.t }, { nocap: true }); msgs.push('🎶 Serene for 24 h'); }
      // unwind after a 24-hour duty: music within a day after the shift ends
      const dk = Object.keys(P.duty || {}).find(k => { const e = P.duty[k], end = new Date(k + 'T09:00').getTime() + (e.hrs || 24) * 36e5; return !P.unwound[k] && w.t >= end - 36e5 && w.t <= end + 864e5; });
      if (dk && P.log.filter(x => x.src === 'Music Studio' && x.mins && x.t >= new Date(dk + 'T09:00').getTime()).reduce((t, x) => t + x.mins, 0) >= 10) { P.unwound[dk] = 1; gain({ VIT: 10, WIS: 5 }, { a: 'unwind', n: `Unwound after duty (${dk}) with music`, t: w.t }, { nocap: true }); msgs.push('Unwound after duty'); }
    } else if (w.kind === 'unit') {
      gain({ [main]: 40 }, { a: 'munit', n: `${nm}: Unit ${w.unit + 1} cleared — ${w.title}`, t: w.t, src: 'Music Studio', proof: 'music' }); n++; msgs.push(`${nm} Unit ${w.unit + 1} cleared`);
    }
  }
  if (n) { save(); if (!quiet) setTimeout(() => toast(`🎵 From Music Studio: ${mins ? Math.round(mins) + ' min heard' : n + ' result' + (n > 1 ? 's' : '')}${msgs.length ? ' · ' + msgs.join(' · ') : ''}`), 800); }
  return n;
}
function examSheet() {
  const e = (P.examQ || [])[0]; if (!e) return closeSheet();
  const open = allQuests().filter(q => q.boss && qs(q.id).status !== 'done' && (q.line !== 'mfm' || P.lines.mfm));
  sheet(`<h2>⏱ Mock exam: ${e.score}%</h2><p class="small">${esc(e.book)} · ${e.n} questions · ${new Date(e.t).toLocaleString()}</p><p class="small">Which boss does this attempt attack?</p>
   ${open.map(q => `<button class="act" data-act="examboss" data-q="${q.id}" ${reqMet(q) ? '' : 'disabled'}><span>👹 ${esc(q.t.replace(/^.*Boss: /, ''))}</span><span class="tiny">${reqMet(q) ? `pass ${q.pass}%` : '🔒 locked'}</span></button>`).join('')}
   <button class="btn ghost small" data-act="examboss" data-q="">Just practice (no boss)</button>`);
}
/* Apple Health via iPhone Shortcut: opens …/quest/#health=steps=9000&sleep=7.2&date=YYYY-MM-DD */
function importHealth(q) {
  const p = Object.fromEntries(q.split('&').map(x => x.split('=')).map(([k, v]) => [k, decodeURIComponent(v || '')]));
  const day = /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : dkey(new Date(Date.now() - 864e5));
  if (daysBetween(day, dkey()) > 2 || day > dkey()) return toast('Health data must be from today or the last 2 days');
  P.health = P.health || {}; if (P.health[day]) return toast('Health data for ' + day + ' already added');
  const steps = +p.steps || 0, sleep = +p.sleep || 0, xp = {};
  if (sleep >= 7) xp.VIT = 10; if (steps >= 8000) { xp.VIT = (xp.VIT || 0) + 10; xp.AGI = 2; } if (steps >= 12000) xp.VIT += 5;
  P.health[day] = { steps, sleep };
  gain(xp, { a: 'health', n: `Apple Health ${day}: ${fmt(steps)} steps, ${sleep} h sleep`, day, proof: 'health' });
  save(); toast(`❤ Health: ${fmt(steps)} steps, ${sleep} h sleep${Object.keys(xp).length ? ' → ' + Object.entries(xp).map(([k, v]) => `+${v} ${k}`).join(' ') : ''}`);
}
const lastKg = s => { const b = (s.body || []).filter(x => x.kg).sort((a, b) => a.d < b.d ? 1 : -1)[0]; return b ? b.kg : null; };
function latestBody(k) {
  const own = P.body.filter(x => x[k] != null);
  const s = P.linkThe8 ? the8() : null;
  const t8 = s ? (s.body || []).filter(x => x[k] != null) : [];
  const all = own.concat(t8).sort((a, b) => a.d < b.d ? 1 : -1);
  return all[0] ? all[0][k] : null;
}
function heightCm() { const s = P.linkThe8 ? the8() : null; return +(P.hcm || (s && s.profile && s.profile.hcm) || 0) || null; }

/* ================= stats ================= */
function treeTier(stat, val) { return G.TIERS.filter(t => val >= t).length; }
function metric(stat) {
  let m = 0;
  if (stat === 'STR') {
    const s = P.linkThe8 ? the8() : null;
    if (s && s.levels) m += Object.entries(s.levels).reduce((a, [slot, vid]) => a + ladderPos(slot, vid), 0) - 8; // 0 at all-beginner
    let maxW = 0, maxPull = 0;
    if (s) for (const ss of s.sessions || []) for (const e of ss.ex || []) for (const x of e.sets || []) { if (x.w > maxW) maxW = x.w; if (e.v === 'pullup' && x.r > maxPull) maxPull = x.r; }
    const pbL = P.pbs.maxlift ? P.pbs.maxlift.v : 0, pbP = P.pbs.pullmax ? P.pbs.pullmax.v : 0;
    m += Math.min(12, Math.max(maxW, pbL) * 0.3) + Math.min(10, Math.max(maxPull, pbP) * 0.5);
  }
  if (stat === 'CHA') {
    const h = heightCm(), ch = latestBody('chest'), w = latestBody('waist'), arm = latestBody('arm');
    if (ch && w) m += 15 * clamp((ch / w - 1.0) / 0.35, 0, 1);
    if (arm && h) m += 12 * clamp((arm / h - 0.17) / 0.08, 0, 1);
    if (w && h) m += 13 * clamp((0.58 - w / h) / 0.13, 0, 1);
  }
  for (const t of G.TESTS) if (t.stat === stat && P.pbs[t.id]) {
    const v = P.pbs[t.id].v; const f = t.lower ? (t.worst - v) / (t.worst - t.best) : (v - t.worst) / (t.best - t.worst);
    m += t.max * clamp(f, 0, 1);
  }
  return Math.round(m);
}
G.TESTS.push(
  { id: 'maxlift', stat: 'STR', n: 'Heaviest single dumbbell / kettlebell lift', unit: 'kg', worst: 0, best: 40, max: 0, hidden: true },
  { id: 'pullmax', stat: 'STR', n: 'Most strict pull-ups in one set', unit: 'reps', worst: 0, best: 20, max: 0, hidden: true },
);
function statVal(stat) { return Math.floor(Math.sqrt(P.xp[stat] || 0)) + metric(stat); }
function stats() { return Object.fromEntries(ORDER.map(s => [s, statVal(s)])); }
function totalXp() { return ORDER.reduce((a, s) => a + (P.xp[s] || 0), 0); }
function level(xp = totalXp()) { return Math.floor(Math.sqrt(xp / 40)) + 1; }
function levelXp(l) { return (l - 1) * (l - 1) * 40; }
function heroClass(sv = stats()) {
  const top = ORDER.slice().sort((a, b) => sv[b] - sv[a]);
  return G.CLASSES[top[0] + '+' + top[1]] || ({ STR: 'Warrior', INT: 'Mage', DEX: 'Rogue', AGI: 'Ranger', CHA: 'Bard', VIT: 'Paladin', WIS: 'Monk', LUK: 'Gambler' }[top[0]]);
}

/* gain XP with daily cap, skill-tier bonus and level-up detection */
function gain(xp, entry = {}, opts = {}) {
  const day = entry.day || dkey(entry.t ? new Date(entry.t) : new Date());
  const before = level(), beforeStats = stats();
  const real = {};
  P.daily[day] = P.daily[day] || {};
  for (const [s, v0] of Object.entries(xp || {})) {
    if (!v0) continue;
    let v = v0 * (1 + 0.05 * treeTier(s, beforeStats[s])) * (v0 > 0 && (s === 'DEX' || s === 'INT') && (P.serene || 0) > (entry.t || Date.now()) && entry.a !== 'serene' ? 1.1 : 1);
    if (!opts.nocap) { const room = Math.max(0, P.settings.cap - (P.daily[day][s] || 0)); v = Math.min(v, room); }
    v = Math.round(v); if (!v) continue;
    P.daily[day][s] = (P.daily[day][s] || 0) + v;
    P.xp[s] = (P.xp[s] || 0) + v; P.peak[s] = Math.max(P.peak[s] || 0, P.xp[s]);
    if (!P.last[s] || P.last[s] < day) P.last[s] = day;
    real[s] = v;
  }
  if (entry.g) { P.gold += entry.g; P.goldEarned += entry.g; }
  const rec = Object.assign({ id: uid('x'), t: Date.now() }, entry, { xp: real });
  if (entry.a !== 'none') P.log.push(rec);
  touchStreak(day);
  // prune daily caps older than 3 days
  for (const k of Object.keys(P.daily)) if (daysBetween(k, dkey()) > 3) delete P.daily[k];
  const after = level(), afterStats = stats();
  if (!opts.silent) {
    if (after > before) { celebrate('level', `Level ${after}!`, `You are now a level ${after} ${heroClass(afterStats)}.`); Cloud.event(`${P.name} reached level ${after}`); setTimeout(() => Cloud.push(true), 500); }
    else for (const s of ORDER) if (treeTier(s, afterStats[s]) > treeTier(s, beforeStats[s])) { const t = G.TREES[s][treeTier(s, afterStats[s]) - 1]; celebrate('skill', `New title: ${t}`, `${ST[s].n} reached ${afterStats[s]}. +5% ${s} XP from now on.`); break; }
  }
  return rec;
}
function capLeft(stat) { return Math.max(0, P.settings.cap - ((P.daily[dkey()] || {})[stat] || 0)); }

/* daily tick: decay (rust) on stats not trained for a while; duty/away days shield */
function tick() {
  const today = dkey();
  if (!P.lastTick) P.lastTick = today;
  if (P.lastTick >= today) return;
  let d = addDays(P.lastTick, 1); const lost = {};
  while (d <= addDays(today, -1)) {
    if (P.settings.decay && !P.shield[d]) for (const s of ORDER) {
      if (s === 'LUK') continue;
      const last = P.last[s]; if (!last || !(P.xp[s] > 0)) continue;
      let idle = 0; for (let x = addDays(last, 1); x <= d; x = addDays(x, 1)) if (!P.shield[x]) idle++;
      if (idle <= DECAY_GRACE) continue;
      const floor = (P.peak[s] || 0) * DECAY_FLOOR, before = P.xp[s];
      P.xp[s] = Math.max(Math.floor(floor), Math.floor(before * (1 - DECAY_RATE)));
      if (before - P.xp[s] > 0) lost[s] = (lost[s] || 0) + (before - P.xp[s]);
    }
    d = addDays(d, 1);
  }
  P.lastTick = today;
  if (Object.keys(lost).length) {
    P.log.push({ id: uid('x'), t: Date.now(), a: 'rust', n: 'Rust — stats not trained', xp: Object.fromEntries(Object.entries(lost).map(([k, v]) => [k, -v])) });
    setTimeout(() => { toast('Rust: ' + Object.entries(lost).map(([k, v]) => `−${v} ${k} XP`).join(', ')); say('decay'); }, 900);
  }
  // streak breaks if yesterday had nothing (and wasn't shielded)
  if (P.streak.last && P.streak.last < addDays(today, -1)) {
    let gap = false; for (let x = addDays(P.streak.last, 1); x < today; x = addDays(x, 1)) if (!P.shield[x]) gap = true;
    if (gap) { let miss = 0; for (let x = addDays(P.streak.last, 1); x < today; x = addDays(x, 1)) if (!P.shield[x]) miss++; if ((P.freeze || 0) >= miss && P.streak.cur > 0) { P.freeze -= miss; for (let x = addDays(P.streak.last, 1); x < today; x = addDays(x, 1)) if (!P.shield[x]) P.shield[x] = 'freeze'; setTimeout(() => toast(`🧊 ${miss} streak freeze${miss > 1 ? 's' : ''} used — streak saved`), 800); } else P.streak.cur = 0; }
  }
}
function rustRisk(s) {
  if (!P.settings.decay || s === 'LUK' || !P.last[s] || !(P.xp[s] > 0)) return null;
  let idle = 0; for (let x = addDays(P.last[s], 1); x <= dkey(); x = addDays(x, 1)) if (!P.shield[x]) idle++;
  return idle >= DECAY_GRACE - 1 ? (idle > DECAY_GRACE ? 'rusting' : 'soon') : null;
}
function touchStreak(day) {
  if (day !== dkey()) return;
  if (P.streak.last === day) return;
  let cont = P.streak.last === addDays(day, -1);
  if (!cont && P.streak.last) { cont = true; for (let x = addDays(P.streak.last, 1); x < day; x = addDays(x, 1)) if (!P.shield[x]) cont = false; }
  P.streak.cur = cont ? P.streak.cur + 1 : 1; P.streak.last = day; P.streak.best = Math.max(P.streak.best, P.streak.cur);
}

/* ================= quests ================= */
function allQuests() {
  const base = P.world === 'jj' ? G.QUESTS.filter(q => q.line !== 'family' || true) : G.QUESTS.filter(q => (q.line === 'family' || q.line === 'faith') && q.id !== 'f1');
  return base.concat(P.custom);
}
function lines() {
  const L = P.world === 'jj' ? G.LINES.slice() : G.LINES.filter(l => l.id === 'family' || l.id === 'faith');
  const extra = [...new Set(P.custom.map(q => q.line))].filter(id => !L.find(l => l.id === id));
  extra.forEach(id => { const gt = id.startsWith('g:') && (P.goalTabs || []).find(t => t.id === id.slice(2)); if (gt) { L.push({ id, n: gt.ic + ' ' + gt.n + ' goals', kind: 'side', ic: gt.ic, stat: gt.st || 'WIS', d: '' }); return; } L.push({ id, n: ({ study: 'Scholar’s Path', bard: 'The Bard', coin: 'Merchant’s Road', vit: 'Vitality', career: 'Career', adv: 'Adventure', body: 'Iron Body', family: 'Hearth & Home', mine: 'My Quests' })[id] || id, kind: 'side', ic: '⚑', stat: 'INT', d: '' }); });
  return L;
}
const qs = id => (P.quests[id] = P.quests[id] || { status: 'open', steps: [], notes: '', scores: [] });
function reqMet(q, sv = stats()) { return Object.entries(q.req || {}).every(([s, v]) => sv[s] >= v); }
function bookPasses(id) { const b = P.books.find(x => x.id === id); if (!b || !b.ch) return 0; return Math.min(...b.done); }
function autoProgress(q) { // returns [cur, target] or null
  if (!q.auto) return null;
  const a = q.auto.split(':'); const s = P.linkThe8 ? the8() : null;
  switch (a[0]) {
    case 'book': { const b = P.books.find(x => x.id === a[1]); if (!b) return [0, 1]; const need = +a[2]; return [b.done.filter(v => v >= need).length, b.ch]; }
    case 'the8': {
      if (!s) return [0, 1];
      if (a[1] === 'sessions') return [(s.sessions || []).length, +a[2]];
      if (a[1] === 'level') { const cur = ladderPos(a[2], (s.levels || {})[a[2]]), need = ladderPos(a[2], a[3]); return [Math.min(cur, need), need]; }
      if (a[1] === 'hold') { const ids = a[2].split(','); let best = 0; for (const ss of s.sessions || []) for (const e of ss.ex || []) if (ids.includes(e.v)) for (const x of e.sets || []) best = Math.max(best, x.s || 0); return [Math.min(best, +a[3]), +a[3]]; }
      if (a[1] === 'sets') { let best = 0; for (const ss of s.sessions || []) for (const e of ss.ex || []) if (e.v === a[2]) best = Math.max(best, (e.sets || []).length); return [Math.min(best, +a[3]), +a[3]]; }
      if (a[1] === 'routine') return [Math.min((s.sessions || []).filter(x => x.rid === a[2]).length, +a[3]), +a[3]];
      if (a[1] === 'reps') { let best = 0; for (const ss of s.sessions || []) for (const e of ss.ex || []) if (e.v === a[2]) for (const x of e.sets || []) best = Math.max(best, x.r || 0); best = Math.max(best, a[2] === 'pullup' && P.pbs.pullmax ? P.pbs.pullmax.v : 0); return [Math.min(best, +a[3]), +a[3]]; }
      return null;
    }
    case 'body': { const h = heightCm(), w = latestBody('waist'); if (!h || !w) return [0, 1]; return [w / h < +a[2] ? 1 : 0, 1]; }
    case 'pb': { const t = G.TESTS.find(x => x.id === a[1]), pb = P.pbs[a[1]]; if (!pb) return [0, 1]; return [(t.lower ? pb.v <= +a[2] : pb.v >= +a[2]) ? 1 : 0, 1]; }
    case 'count': { const set = a[1].split(','); return [Math.min(P.log.filter(x => set.includes(x.a)).length, +a[2]), +a[2]]; }
    case 'count30': { const since = Date.now() - 30 * 864e5; return [Math.min(P.log.filter(x => x.a === a[1] && x.t >= since).length, +a[2]), +a[2]]; }
    case 'mins': { const m = P.log.filter(x => x.a === a[1]).reduce((t, x) => t + (x.mins || 0), 0); return [Math.min(Math.floor(m), +a[2]), +a[2]]; }
    case 'faithrun': { let best = 0, cur = 0; const ks = Object.keys(P.faith || {}).sort(); ks.forEach((k, i) => { cur = i && addDays(ks[i - 1], 1) === k ? cur + 1 : 1; best = Math.max(best, cur); }); return [Math.min(best, +a[1]), +a[1]]; }
    case 'hearth': { const n = Object.keys(P.hearthW || {}).length; return [Math.min(n, +a[1]), +a[1]]; }
    case 'mtotal': { const m = P.log.filter(x => x.src === 'Music Studio').reduce((t, x) => t + (x.mins || 0), 0); return [Math.min(Math.floor(m), +a[1]), +a[1]]; }
    case 'mdays': { const per = {}; P.log.filter(x => x.src === 'Music Studio' && x.mins).forEach(x => { const k = dkey(new Date(x.t)); per[k] = (per[k] || 0) + x.mins; }); const n = Object.values(per).filter(v => v >= +a[1]).length; return [Math.min(n, +a[2]), +a[2]]; }
    case 'mweek': { const L = P.log.filter(x => x.src === 'Music Studio' && x.mins).sort((p, q) => p.t - q.t); let best = 0; L.forEach(x => { best = Math.max(best, new Set(L.filter(y => y.t >= x.t && y.t < x.t + 7 * 864e5).map(y => y.a)).size); }); return [Math.min(best, +a[1]), +a[1]]; }
    case 'munit': { const u = studio('unitsDone', {})[a[1]] || {}; return [Math.min(Object.keys(u).length, +a[2]), +a[2]]; }
  }
  return null;
}
function progress(q) {
  const st = qs(q.id);
  if (st.status === 'done') return 1;
  if (st.place && st.ph > 0 && !q.boss) return clamp((st.phDone || 0) / st.ph, 0, 1);
  const ap = autoProgress(q); if (ap) return clamp(ap[0] / ap[1], 0, 1);
  if (q.boss) return (st.scores || []).length ? clamp(Math.max(...st.scores) / q.pass, 0, 0.99) : 0;
  if (q.steps && q.steps.length) return q.steps.filter((_, i) => st.steps[i]).length / q.steps.length;
  return 0;
}
function canComplete(q) { return reqMet(q) && (q.boss ? false : progress(q) >= 1 || (!q.auto && !(q.steps || []).length)); }
function complete(q, silent) {
  const st = qs(q.id); if (st.status === 'done') return;
  st.status = 'done'; st.doneAt = Date.now();
  const r = Object.assign({}, q.reward);
  gain(r, { a: 'quest', n: 'Quest: ' + q.t, g: q.g || 0, q: q.id }, { nocap: true });
  // loot drop chance grows with LUK
  const luk = statVal('LUK'); let drop = 0;
  if (Math.random() < 0.12 + luk * 0.005) { drop = 20 + Math.floor(Math.random() * 80) + luk; P.gold += drop; P.goldEarned += drop; }
  if (q.title && !P.title) P.title = q.title;
  Cloud.event(`${P.name} ${q.boss ? 'defeated' : 'completed'}: ${q.t.replace(/^(Gate )?Boss: /, '')}`);
  if (!silent) { celebrate('quest', 'Quest complete!', `${q.t}<br><span class="rw">${rewardTxt(q.reward, q.g)}${drop ? ` · <b class="gold">+${drop} Gold loot drop!</b>` : ''}</span>${q.title ? `<br>Title unlocked: <b>${esc(q.title)}</b>` : ''}`, q); }
}
function checkAuto() {
  let n = 0;
  for (const q of allQuests()) {
    if (!q.auto || qs(q.id).status === 'done') continue;
    if (q.line === 'mfm' && !P.lines.mfm) continue;
    const ap = autoProgress(q); if (ap && ap[0] >= ap[1] && reqMet(q)) { complete(q, n > 0); n++; }
  }
  for (const q of allQuests()) {
    const st = qs(q.id); if (st.status === 'done' || q.boss || !(st.place && st.ph > 0)) continue;
    if ((st.phDone || 0) >= st.ph && reqMet(q)) { complete(q, n > 0); n++; }
  }
  return n;
}
function rewardTxt(r = {}, g) { return Object.entries(r).map(([s, v]) => `<span style="color:${ST[s].c}">+${v} ${s}</span>`).concat(g ? [`<span class="gold">+${g} G</span>`] : []).join(' '); }
function nextMain() {
  const sv = stats();
  return allQuests().filter(q => q.line === 'onco' && qs(q.id).status !== 'done').sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1)[0];
}

/* ================= achievements ================= */
function checkAch() {
  const sv = stats(), done = allQuests().filter(q => qs(q.id).status === 'done').length;
  const bosses = allQuests().filter(q => q.boss && qs(q.id).status === 'done').length;
  const chapters = P.books.reduce((a, b) => a + b.done.filter(v => v > 0).length, 0);
  for (const [id, n, d, c] of G.ACH) {
    if (P.ach[id]) continue;
    const a = c.split(':'); let ok = false;
    switch (a[0]) {
      case 'actions': ok = P.log.filter(x => !['rust', 'quest'].includes(x.a)).length >= +a[1]; break;
      case 'level': ok = level() >= +a[1]; break;
      case 'streak': ok = P.streak.best >= +a[1]; break;
      case 'boss': ok = bosses >= +a[1]; break;
      case 'quests': ok = done >= +a[1]; break;
      case 'stat': ok = sv[a[1]] >= +a[2]; break;
      case 'allstats': ok = ORDER.every(s => sv[s] >= +a[1]); break;
      case 'gold': ok = P.goldEarned >= +a[1]; break;
      case 'raids': ok = P.raids.length >= +a[1]; break;
      case 'loot': ok = P.claimed.length >= +a[1]; break;
      case 'party': ok = Object.keys(DB.players).length + DB.cards.length >= 2; break;
      case 'chapters': ok = chapters >= +a[1]; break;
      case 'pbs': ok = Object.keys(P.pbs).length >= +a[1]; break;
      case 'mtotal': ok = P.log.some(x => x.src === 'Music Studio' && x.mins); break;
      case 'count': ok = (a[1] === 'famany' ? P.log.filter(x => x.fm) : P.log.filter(x => x.a === a[1])).length >= +a[2]; break;
      case 'hearthw': ok = Object.keys(P.hearthW || {}).length >= +a[1]; break;
      case 'serene': ok = Object.keys(P.sereneDays || {}).length >= +a[1]; break;
    }
    if (ok) { P.ach[id] = Date.now(); P.gold += 25; P.goldEarned += 25; setTimeout(() => { toast(`🏆 Achievement: ${n} (+25 G)`); say('achievement'); }, 400); }
  }
}

/* ================= voice (Kokoro af_heart clips) ================= */
let audioEl = null;
function say(id) {
  if (!P || !P.settings.voice) return;
  try { if (audioEl) audioEl.pause(); audioEl = new Audio('audio/' + id + '.mp3'); audioEl.volume = 0.9; audioEl.play().catch(() => { }); } catch (e) { }
}

/* ================= UI shell ================= */
let TAB = 'hero', OPEN_LINE = 'onco';
function toast(m) { const t = $('#toast'); t.innerHTML = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); }
function sheet(html, cls = '') {
  const s = $('#sheet'); s.className = 'sheet on ' + cls; s.innerHTML = `<div class="sheet-in"><button class="x" data-act="close">✕</button>${html}</div>`;
  document.body.classList.add('noscroll'); s.scrollTop = 0; return s;
}
function closeSheet() { $('#sheet').className = 'sheet'; document.body.classList.remove('noscroll'); }
function celebrate(kind, title, body, q) {
  const clip = { level: 'levelup', skill: 'title', quest: q && q.line === 'onco' && q.id === 'o12' ? 'legend' : 'quest_done', boss: 'boss_win', gate: 'gate_open' }[kind];
  say(clip);
  const s = sheet(`<div class="celebrate ${kind}"><div class="burst"></div><h2>${title}</h2><p>${body}</p>
    <div class="row"><button class="btn" data-act="close">Continue</button>${q ? `<button class="btn ghost" data-act="sharecard" data-q="${q.id}">Share card</button>` : ''}</div></div>`, 'center');
}

function render() {
  if (!P) return onboarding();
  initProfile(); tick(); initWork(); payWork(); checkAuto(); weeklyBoss(); checkAch(); save();
  if (!P.tour && !$('#sheet.on')) setTimeout(() => { if (!P.tour && !$('#sheet.on')) tourSheet(0); }, 400);
  document.documentElement.style.setProperty('--hue', P.hue);
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB));
  const v = $('#view');
  v.innerHTML = ({ hero: viewHero, quests: viewQuests, train: viewTrain, work: viewWork, party: viewParty, more: viewMore, worship: viewWorship, compass: viewCompass })[TAB]();
  if (TAB === 'worship') dvWatch();
  bindView();
  if (WK.map) { try { WK.map.remove(); } catch (e) { } WK.map = null; WK.layers = []; }
  if (TAB === 'work' && WK.sub === 'map') initMap();
}

/* ---------- avatar ---------- */
function avatarSVG(sv, lv, hue, size = 150) {
  const cls = heroClass(sv), aura = ST[ORDER.slice().sort((a, b) => sv[b] - sv[a])[0]].c;
  const cape = lv >= 5, crown = lv >= 20, wings = lv >= 35, shoulder = sv.STR >= 20, book = sv.INT >= 15, rings = sv.DEX >= 15;
  return `<svg viewBox="0 0 120 150" width="${size}" height="${size * 1.25}" class="avatar">
  <defs><radialGradient id="au${size}" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="${aura}" stop-opacity=".55"/><stop offset="1" stop-color="${aura}" stop-opacity="0"/></radialGradient>
  <linearGradient id="body${size}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2a2f3d"/><stop offset="1" stop-color="#151821"/></linearGradient></defs>
  <ellipse cx="60" cy="70" rx="58" ry="70" fill="url(#au${size})"/>
  ${wings ? `<path d="M30 60 Q-5 40 5 95 Q20 80 34 82Z M90 60 Q125 40 115 95 Q100 80 86 82Z" fill="${aura}" opacity=".35"/>` : ''}
  ${cape ? `<path d="M38 52 Q60 46 82 52 L92 135 Q60 145 28 135Z" fill="hsl(${hue},55%,28%)" stroke="hsl(${hue},60%,45%)" stroke-width="1"/>` : ''}
  <path d="M42 54 Q60 47 78 54 L84 100 Q60 108 36 100Z" fill="url(#body${size})" stroke="#c9a54a" stroke-width="1.2"/>
  <path d="M60 56 L60 100" stroke="#c9a54a" stroke-width=".8" opacity=".6"/>
  ${shoulder ? `<path d="M34 52 Q42 44 50 52 Q42 58 34 56Z M86 52 Q78 44 70 52 Q78 58 86 56Z" fill="#8a93a8" stroke="#c9a54a" stroke-width=".8"/>` : ''}
  <path d="M42 56 L30 92" stroke="#2a2f3d" stroke-width="9" stroke-linecap="round"/><path d="M78 56 L90 92" stroke="#2a2f3d" stroke-width="9" stroke-linecap="round"/>
  <path d="M48 104 L46 140" stroke="#1d212c" stroke-width="10" stroke-linecap="round"/><path d="M72 104 L74 140" stroke="#1d212c" stroke-width="10" stroke-linecap="round"/>
  <circle cx="60" cy="34" r="15" fill="#3a3f4d" stroke="#c9a54a" stroke-width="1"/>
  <path d="M46 30 Q60 14 74 30 Q66 22 60 23 Q54 22 46 30Z" fill="#11131a"/>
  ${crown ? `<path d="M48 20 L52 10 L56 18 L60 7 L64 18 L68 10 L72 20Z" fill="#f2c94c" stroke="#8a6a1c" stroke-width=".7"/>` : ''}
  ${sv.DEX >= 10 ? `<path d="M45 27 Q60 12 75 27 Q75 22 60 19 Q45 22 45 27Z" fill="#2fd3c0" opacity=".9"/><path d="M47 25 Q60 17 73 25" stroke="#1a8f82" stroke-width="1" fill="none"/>` : ''}
  ${sv.DEX >= 25 ? `<circle cx="54" cy="35" r="3.2" fill="#0b0d12" stroke="#bcd8ff" stroke-width="1.2"/><circle cx="66" cy="35" r="3.2" fill="#0b0d12" stroke="#bcd8ff" stroke-width="1.2"/><path d="M57 35h6" stroke="#bcd8ff" stroke-width="1"/>` : ''}
  ${sv.WIS >= 10 ? `<path d="M50 50 Q48 70 58 74 Q66 76 68 66" stroke="#9aa3b5" stroke-width="1.6" fill="none"/><circle cx="68" cy="64" r="3" fill="#c0c7d6"/>` : ''}
  ${sv.DEX >= 50 ? `<circle cx="30" cy="93" r="5" fill="#2fd3c0" opacity=".35"/><circle cx="90" cy="93" r="5" fill="#2fd3c0" opacity=".35"/>` : ''}
  ${book ? `<rect x="86" y="86" width="14" height="17" rx="1.5" fill="#3e9bff" stroke="#bcd8ff" stroke-width=".8" transform="rotate(-12 93 94)"/>` : ''}
  ${rings ? `<path d="M24 92 L18 112" stroke="#2fd3c0" stroke-width="2"/><circle cx="17" cy="114" r="2.5" fill="none" stroke="#2fd3c0" stroke-width="1.2"/>` : ''}
  </svg>`;
}
function radar(sv, size = 230) {
  const n = ORDER.length, c = size / 2, r = c - 30, max = Math.max(40, ...Object.values(sv)) * 1.1;
  const pt = (i, f) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * r * f, c + Math.sin(a) * r * f]; };
  const ring = f => ORDER.map((_, i) => pt(i, f).join(',')).join(' ');
  const poly = ORDER.map((s, i) => pt(i, clamp(sv[s] / max, 0.03, 1)).join(',')).join(' ');
  return `<svg viewBox="0 0 ${size} ${size}" class="radar" role="img" aria-label="Stat radar">
    ${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="#2a3040" stroke-width="1"/>`).join('')}
    ${ORDER.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="#2a3040"/>`; }).join('')}
    <polygon points="${poly}" fill="rgba(212,166,74,.22)" stroke="#d4a64a" stroke-width="2"/>
    ${ORDER.map((s, i) => { const [x, y] = pt(i, 1.17); return `<text x="${x}" y="${y}" fill="${ST[s].c}" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="middle">${s} ${sv[s]}</text>`; }).join('')}
  </svg>`;
}

/* ---------- HERO (Today) ---------- */
/* ======== WEEKLY PLAN: training (The 8 + holds) and studying (Study Hall), from real progress, duty days and the exam date ======== */
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function studyState() {
  const S = readJSON('studyhall.v1'); if (!S || !S.books) return null;
  const kv = k => (S.kv || {})[k] || null, books = [];
  for (const b of S.books) {
    const ch = (b.chapters || []).map(c => { const pr = kv(`pass:${b.id}:${c.idx}`) || {}, miss = (kv(`miss:${b.id}:${c.idx}`) || {}).q || []; return { idx: c.idx, title: c.title, ready: c.status === 'done', passes: pr.n || 0, best: pr.best || 0, miss: miss.length, read: !!(kv(`read:${b.id}:${c.idx}`) || {}).done, lis: !!(kv(`lis:${b.id}:${c.idx}`) || {}).done }; });
    books.push({ id: b.id, title: b.title, ch });
  }
  let rev7 = 0; for (let i = 0; i < 7; i++) rev7 += ((kv('rev:' + addDays(dkey(), -i)) || {}).n || 0);
  const exams = Object.keys(S.kv || {}).filter(k => k.startsWith('exam:')).length;
  return { books, rev7, exams };
}
function examDate() { return (P.settings && P.settings.examDate) || '2027-09-01'; }
function weekPlan(force) {
  const wk = weekKey(), old = readJSON('lq.weekplan.v1');
  const raw = (localStorage.getItem('studyhall.v1') || '').length + ':' + (localStorage.getItem('the8.week.v1') || '').length + ':' + JSON.stringify(P.duty || {}).length + ':' + examDate() + ':' + dkey();
  if (!force && old && old.wk === wk && old.sig === raw && old.who === P.id) return old;
  const days = [...Array(7)].map((_, i) => addDays(wk, i)), isDuty = k => !!(P.duty || {})[k], postDuty = k => isDuty(addDays(k, -1)) && !isDuty(k);
  const T8 = readJSON('the8.week.v1'), t8day = k => T8 && T8.days ? T8.days.find(d => d.k === k) : null;
  const train = [], study = [], trainNotes = [], studyNotes = [];
  // ---- training ----
  const adh = T8 && T8.plan14 ? T8.done14 / T8.plan14 : null;
  const holdsA = new Set(), holdsB = new Set(), free = days.filter(k => !isDuty(k) && !postDuty(k));
  if (T8 && T8.hasIso) { // video plan: Holds A Mon & Fri, Holds B Wed — moved to the nearest free day when on duty
    const near = (want, taken) => { for (const off of [0, 1, -1, 2, -2]) { const k = addDays(wk, want + off); if (days.includes(k) && free.includes(k) && !taken.has(k)) return k; } return null; };
    const taken = new Set(), a1 = near(0, taken); if (a1) { holdsA.add(a1); taken.add(a1); } const b1 = near(2, taken); if (b1) { holdsB.add(b1); taken.add(b1); } const a2 = near(4, taken); if (a2) holdsA.add(a2);
  }
  days.forEach((k, i) => {
    const d = t8day(k), parts = [];
    if (isDuty(k)) parts.push('🩺 Duty — 1-min hold snack between cases (optional)');
    else if (postDuty(k)) parts.push('🧘 Post-duty: stretches + 20-min walk' + (T8 && T8.hasIso ? ' · 5-min holds if you slept' : ''));
    else if (d && d.t === 'work') parts.push('💪 ' + d.name.replace(/ · .*$/, '') + (d.light ? ' (light)' : ''));
    else if (d && (d.t === 'recover' || d.t === 'rest')) parts.push(d.t === 'recover' ? '🧘 Recovery stretches + walk' : '· Rest');
    else parts.push('· Rest');
    if (holdsA.has(k)) parts.push('⏱ Holds A (~15 min)'); if (holdsB.has(k)) parts.push('⏱ Holds B (~15 min)');
    if (!isDuty(k) && !(d && d.t === 'work') && !holdsA.has(k) && !holdsB.has(k) && !postDuty(k)) parts.push('🌙 Evening mobility (5 min)');
    train.push({ k, day: WD[i], what: parts.join(' · ') });
  });
  if (adh != null) trainNotes.push(adh >= 0.9 ? `Last 2 weeks: ${T8.done14}/${T8.plan14} workouts — excellent, keep the same plan.` : adh >= 0.6 ? `Last 2 weeks: ${T8.done14}/${T8.plan14} workouts — solid. Protect the first workout of the week.` : `Last 2 weeks: ${T8.done14}/${T8.plan14} workouts. Aim for just the bolded sessions this week; the 30-minute option counts.`);
  if (T8 && T8.ready && T8.ready.length) trainNotes.push('Ready to level up: ' + T8.ready.slice(0, 3).join(', ') + '.');
  if (T8 && T8.hard && T8.hard.length) trainNotes.push('Felt too hard lately: ' + T8.hard.join(', ') + ' — take the easier version.');
  if (T8 && T8.retest) trainNotes.push(T8.retest === 'first' ? 'Do the push-up hold test once to set your hold level.' : '4-week push-up hold retest is due.');
  if (T8 && T8.holdWeeks) { const h = T8.holdWeeks.filter(x => x != null); if (h.length >= 2) trainNotes.push(`Push-up hold: ${h[0]} s → ${h[h.length - 1]} s over the last weeks.`); }
  // ---- studying ----
  const SS = studyState(), weeksLeft = Math.max(1, Math.round((new Date(examDate() + 'T12:00') - Date.now()) / (7 * 864e5)));
  if (!SS || !SS.books.length) { days.forEach((k, i) => study.push({ k, day: WD[i], what: i === 0 ? '📚 Add your first book in Study Hall' : '' })); studyNotes.push('Add the SGOP Handbook in Study Hall and the plan fills in automatically.'); }
  else {
    const all = SS.books.flatMap(b => b.ch.map(c => Object.assign({ book: b.title.replace(/ - Study Hall$/i, '').slice(0, 28) }, c)));
    const todo = all.filter(c => c.passes < 1), second = all.filter(c => c.passes === 1), weak = all.filter(c => c.passes >= 1 && (c.best < 90 || c.miss >= 3));
    const reviewWeeks = Math.min(8, Math.max(2, Math.round(weeksLeft * 0.15))), learnWeeks = Math.max(1, weeksLeft - reviewWeeks);
    const firstPerWk = Math.ceil(todo.length / learnWeeks), secondPerWk = Math.ceil(second.length / Math.max(1, weeksLeft - 1));
    const per = Math.max(todo.length ? 2 : 0, Math.min(10, firstPerWk)) + (todo.length ? 0 : Math.min(6, secondPerWk));
    let queue = (todo.length ? todo : second).slice(0, per);
    // JJ: pace one book at a time to its 2027 milestone (SGOP by Mar 31, Comprehensive benign lesions by Jun 30, Berghella by Sep 30)
    const MSB = P.world === 'jj' ? [[/sgop/i, '2027-03-31', 'SGOP'], [/comprehensive/i, '2027-06-30', 'Comprehensive Gyne'], [/berghella|maternal/i, '2027-09-30', 'Berghella MFM']] : [];
    let focus = null;
    for (const [re, due, nm] of MSB) { const b = SS.books.find(x => re.test(x.title)); if (!b || !b.ch.length) continue; const left = b.ch.filter(c => c.best < 80).map(c => Object.assign({ book: nm }, c)); if (left.length) { focus = { b, due, nm, left, mastered: b.ch.length - left.length }; break; } }
    if (focus) {
      const wks = Math.max(1, Math.round((new Date(focus.due + 'T12:00') - Date.now()) / (7 * 864e5))), rev = wks >= 4 ? 1 : 0;
      const fresh = focus.left.filter(c => c.passes < 1), retake = focus.left.filter(c => c.passes >= 1);
      focus.per = Math.max(2, Math.min(10, Math.ceil(focus.left.length / Math.max(1, wks - rev)))); focus.wks = wks; focus.rev = rev;
      queue = fresh.concat(retake).slice(0, focus.per);
      weak.splice(0, weak.length, ...SS.books.filter(b => b !== focus.b).flatMap(b => b.ch.filter(c => c.passes >= 1 && c.best < 90).map(c => Object.assign({ book: b.title.slice(0, 20) }, c))));
    }
    const slots = days.map(k => isDuty(k) ? 0 : postDuty(k) ? 1 : 2), totalSlots = slots.reduce((a, b) => a + b, 0);
    let q = 0;
    days.forEach((k, i) => {
      const parts = [];
      if (isDuty(k)) parts.push('🃏 20 flashcards in a quiet moment');
      else {
        for (let s = 0; s < slots[i] && q < queue.length && (q < Math.ceil(queue.length * (i + 1) / 6) || i >= 5); s++, q++) { const c = queue[q]; parts.push(`${postDuty(k) ? '🎧' : '📖'} ${c.book} ch ${c.idx + 1}: ${c.title.slice(0, 40)}${c.passes ? ' (2nd pass)' : ''}`); }
        parts.push('🃏 20 flashcards');
        if (i === 6 && weak.length) parts.push(`🔁 Retake quiz: ${weak.slice(0, 2).map(c => (focus ? c.book + ' ' : '') + 'ch ' + (c.idx + 1)).join(', ')}`);
        if (i === 6 && all.filter(c => c.passes >= 1).length >= 5) parts.push('⏱ Mock exam (≤40 Q)');
      }
      study.push({ k, day: WD[i], what: parts.join(' · ') });
    });
    while (q < queue.length) { const i = days.findIndex((k, j) => slots[j] > 0 && j >= 5) >= 0 ? 5 : days.findIndex(k => !isDuty(k)); if (i < 0) break; const c = queue[q++]; study[i].what = `📖 ${c.book} ch ${c.idx + 1}: ${c.title.slice(0, 40)} · ` + study[i].what; }
    const passed = all.length - todo.length;
    if (focus) { const nx = MSB.slice(MSB.findIndex(([re]) => re.test(focus.b.title)) + 1).map(([, d, n]) => `${n} by ${new Date(d + 'T12:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`); studyNotes.push(`🎯 ${focus.nm}: ${focus.mastered}/${focus.b.ch.length} chapters mastered (80%+) · milestone ${new Date(focus.due + 'T12:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}, ${focus.wks} weeks away → ${focus.per} chapters a week${focus.rev ? ', then 1 week of review' : ''}.${nx.length ? ' Next: ' + nx.join(', ') + '.' : ''}`); if (daysBetween(dkey(), focus.due) < 0) studyNotes.push(`⚠ ${focus.nm} is past its milestone date: finish it before starting the next book (Compass step 3).`); }
    else studyNotes.push(`${passed}/${all.length} chapters passed · exam about ${weeksLeft} weeks away (${examDate()}) → ${todo.length ? `${Math.max(2, firstPerWk)} new chapters a week, then ${reviewWeeks} weeks of review` : `second passes now: ${Math.min(6, secondPerWk)} a week`}.`);
    if (all.some(c => !c.ready)) studyNotes.push(`${all.filter(c => !c.ready).length} chapters still waiting for Claude's summaries — read them anyway; quizzes unlock when processed.`);
    if (SS.rev7 < 60) studyNotes.push(`Flashcards last 7 days: ${SS.rev7}. Daily 20 keeps them from piling up.`);
    if (days.some(postDuty)) studyNotes.push('🎧 Post-duty days: listen during the drive instead of reading.');
  }
  const plan = { wk, sig: raw, who: P.id, made: Date.now(), train, study, trainNotes, studyNotes, exam: examDate() };
  try { localStorage.setItem('lq.weekplan.v1', JSON.stringify(plan)); } catch (e) { }
  return plan;
}
function weekPlanCard() {
  if (P.world !== 'jj' && !readJSON('studyhall.v1') && !readJSON('the8.state.v1')) return '';
  const w = weekPlan(), t = dkey();
  return `<section class="card wplan"><div class="mhead"><h2>📅 This week’s plan</h2><button class="btn sm ghost" data-act="wpre">↻</button></div>
   <p class="tiny muted">Recommended from your progress in The 8 and Study Hall, your duty days and your exam date. Updates as you go.</p>
   ${w.train.map((x, i) => `<div class="wpday${x.k === t ? ' today' : ''}${(P.duty || {})[x.k] ? ' duty' : ''}"><b>${x.day}<span class="tiny muted"> ${x.k.slice(8)}</span></b><div><div class="small">${esc(x.what)}</div>${w.study[i] && w.study[i].what ? `<div class="small st">${esc(w.study[i].what)}</div>` : ''}</div></div>`).join('')}
   ${w.trainNotes.length ? `<h4>Training</h4><ul class="small">${w.trainNotes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
   ${w.studyNotes.length ? `<h4>Studying</h4><ul class="small">${w.studyNotes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
   <p class="tiny muted">Every morning: 🕊 devotion · free days: 🎵 15 min music for the Serene buff. Exam date for pacing: <input type="date" data-act="examdate" value="${w.exam}" style="width:auto"></p></section>`;
}
function viewHero() {
  const sv = stats(), lv = level(), tx = totalXp(), lo = levelXp(lv), hi = levelXp(lv + 1);
  const t = dkey(), fortuneDone = P.fortune.d === t, shield = P.shield[t];
  const nm = nextMain();
  const week = weekKey(), raidDone = P.raids.some(r => r.w === week), raidDay = new Date().getDay() === 0 || new Date().getDay() === 1;
  const daily = suggestions(sv);
  return `
  <section class="card hero-card">
    <div class="hero-top">
      ${avatarSVG(sv, lv, P.hue, 110)}
      <div class="hero-id">
        <div class="tiny muted">${esc(P.title || G.TREES[topStat(sv)][Math.max(0, treeTier(topStat(sv), sv[topStat(sv)]) - 1)] || 'Adventurer')}</div>
        <h1 data-act="profile">${esc(P.name)}</h1>${P.profile && P.profile.occupation ? `<div class="tiny muted">${esc(P.profile.occupation)}${ageOf(P.profile.birth) ? ' · ' + ageOf(P.profile.birth) : ''}</div>` : ''}
        <div class="cls">Lv ${lv} · ${heroClass(sv)}</div>
        <div class="xpbar"><i style="width:${clamp((tx - lo) / (hi - lo) * 100, 0, 100)}%"></i></div>
        <div class="tiny muted">${fmt(tx - lo)} / ${fmt(hi - lo)} XP to Lv ${lv + 1}</div>
        <div class="chips"><span class="chip gold">🪙 ${fmt(P.gold)} G</span><span class="chip">🔥 ${P.streak.cur}-day streak</span>${P.freeze ? `<span class="chip">🧊 ${P.freeze} freeze</span>` : ''}${sereneOn() ? `<span class="chip serene">🎶 Serene · +10% DEX/INT</span>` : ''}${shield ? `<span class="chip shield">🛡 ${shield === 'duty' ? 'Duty' : 'Away'} shield</span>` : ''}</div>
      </div>
    </div>
  </section>
  ${witnessBanner()}
  ${weekPlanCard()}
  ${(P.examQ || []).length ? `<button class="card witness" data-act="exams"><b>⏱ ${P.examQ.length} mock exam result${P.examQ.length > 1 ? 's' : ''} from Study Hall</b><span class="tiny muted">Latest ${P.examQ[0].score}% — choose the boss it attacks</span></button>` : ''}
  ${new Date().getHours() < 12 || BRIEF ? `<button class="card brief" data-act="brief"><b>${BRIEF ? '⏹ Stop briefing' : P.briefed === t ? '▶ Replay morning briefing' : '▶ Morning briefing'}</b><span class="tiny muted">${P.duty && P.duty[t] ? 'Duty day at ' + esc(placeById(P.duty[t].h)?.n || 'the hospital') : 'Narrated by Heart: duty, rust, streak, bosses'}</span></button>` : ''}
  ${!fortuneDone ? `<button class="card fortune" data-act="fortune"><b>☘ Daily fortune</b><span class="tiny muted">Roll for LUK and a little Gold</span></button>` : ''}
  ${raidDay && !raidDone ? `<button class="card raid" data-act="raid"><b>⚔ Weekly raid is open</b><span class="tiny muted">5-minute review of your week → WIS + LUK</span></button>` : ''}
  ${nm ? `<section class="card main-q" data-act="quest" data-q="${nm.id}">
    <div class="tiny gold">MAIN QUEST · Path of the Oncologist</div>
    <h3>${nm.boss ? '👹 ' : ''}${esc(nm.t)}</h3>
    <div class="pbar"><i style="width:${progress(nm) * 100}%"></i></div>
    <div class="tiny muted">${nm.due ? 'Target ' + monthName(nm.due) + ' · ' : ''}${countdown()}</div>
    ${reqChips(nm, sv)}
  </section>` : ''}
  ${P.wboss ? `<section class="card wboss ${P.wboss.done ? 'done' : ''}"><div class="tiny" style="color:${ST[P.wboss.stat].c}">WEEKLY BOSS · ${P.wboss.stat}</div><h3>👹 ${esc(P.wboss.title)}</h3><div class="hp"><i style="width:${P.wboss.done ? 0 : 100 - Math.min(P.wboss.have, P.wboss.need) / P.wboss.need * 100}%"></i><span>${P.wboss.done ? 'Defeated' : `${Math.min(P.wboss.have, P.wboss.need)} / ${P.wboss.need} hits`}</span></div><div class="tiny muted">Hit it with ${P.wboss.need} proven ${ST[P.wboss.stat].n} actions this week → +60 ${P.wboss.stat} +5 LUK +50 G</div></section>` : ''}
  <section class="card">
    <h2>Today’s quests</h2>
    ${daily.map(d => `<button class="daily ${d.done ? 'done' : ''}" data-act="${d.act}" ${d.data || ''}><span class="dic" style="color:${ST[d.stat].c}">${ST[d.stat].ic}</span><span><b>${esc(d.n)}</b><span class="tiny muted">${esc(d.why)}</span></span><span class="tiny" style="color:${ST[d.stat].c}">${d.done ? '✓' : '+' + d.xp}</span></button>`).join('')}
  </section>
  <section class="card"><h2>Stats</h2>${radar(sv)}
    <div class="stats">${ORDER.map(s => statRow(s, sv)).join('')}</div>
  </section>
  ${feed(6)}`;
}
const topStat = sv => ORDER.slice().sort((a, b) => sv[b] - sv[a])[0];
function statRow(s, sv) {
  const r = rustRisk(s), m = metric(s), base = sv[s] - m, nextT = G.TIERS.find(t => t > sv[s]);
  return `<button class="stat" data-act="stat" data-s="${s}"><span class="sic" style="background:${ST[s].c}22;color:${ST[s].c}">${ST[s].ic}</span>
   <span class="sn"><b>${s}</b> <span class="tiny muted">${ST[s].n}</span>${r ? `<span class="rust ${r}">${r === 'rusting' ? 'rusting' : 'rust soon'}</span>` : ''}</span>
   <span class="sbar"><i style="width:${clamp(sv[s] / (nextT || sv[s] || 1) * 100, 0, 100)}%;background:${ST[s].c}"></i></span>
   <b class="sv" style="color:${ST[s].c}">${sv[s]}</b></button>`;
}
function reqChips(q, sv = stats()) {
  const r = Object.entries(q.req || {}); if (!r.length) return '';
  return `<div class="reqs">${r.map(([s, v]) => `<span class="req ${sv[s] >= v ? 'ok' : ''}" style="--c:${ST[s].c}">${s} ${sv[s]}/${v}</span>`).join('')}</div>`;
}
function countdown() { const d = daysBetween(dkey(), '2027-10-01'); return d > 0 ? `${d} days to the October 2027 applications` : 'Application month!'; }
const monthName = ym => { const [y, m] = ym.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1] + ' ' + y; };
function weekKey(d = new Date()) { const x = new Date(d); x.setHours(12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dkey(x); }
function suggestions(sv) {
  const today = dkey(), did = a => P.log.some(x => x.a === a && dkey(new Date(x.t)) === today);
  const out = [];
  const shield = P.shield[today];
  if (P.world === 'jj') {
    const sg = P.books.find(b => b.id === 'sgop');
    if (sg) { const next = sg.done.findIndex(v => v < (sg.done.every(v => v >= 1) ? 2 : 1)); out.push({ n: next >= 0 ? `SGOP Handbook — chapter ${next + 1}` : 'SGOP Handbook review', why: 'Main quest · read or listen', stat: 'INT', xp: 30, act: 'book', data: `data-b="sgop"`, done: did('read') || did('listen') }); }
  }
  // the weakest trainable stat (excluding LUK)
  const weak = ORDER.filter(s => !['LUK', 'VIT'].includes(s)).sort((a, b) => sv[a] - sv[b]);
  const rust = ORDER.filter(s => rustRisk(s));
  const pick = rust[0] || weak[0];
  const map = { STR: ['the8', 'Workout in The 8', 25], DEX: ['suture', 'Suture pad drill (15 min)', 15], AGI: ['rope', 'Jump rope (10 min)', 12], CHA: ['teach', 'Teach or mentor someone', 15], WIS: ['journal', 'Journal reflection', 8], INT: ['cards', 'Flashcards (15 min)', 8] };
  if (!shield) { const m = map[pick]; if (m) out.push({ n: m[1], why: rust.includes(pick) ? `${pick} is ${rustRisk(pick) === 'rusting' ? 'rusting' : 'about to rust'}` : `${pick} is your weakest stat`, stat: pick, xp: m[2], act: m[0] === 'the8' ? 'open8' : 'log', data: `data-a="${m[0]}"`, done: m[0] === 'the8' ? P.log.some(x => x.src === 'The 8' && x.a === 'the8' && dkey(new Date(x.t)) === today) : did(m[0]) }); }
  if (P.world === 'jj') { const mm = Math.floor(musicMins(today)); out.push({ n: `Music, ${SERENE_MIN} minutes (${mm}/${SERENE_MIN})`, why: shield ? 'Unwind after duty · VIT + WIS' : 'Bard · DEX · relaxes you → 🎶 Serene buff', stat: 'DEX', xp: 10, act: 'openmusic', data: '', done: mm >= SERENE_MIN }); }
  out.push({ n: shield ? 'Sleep 7+ hours after duty' : 'Sleep 7+ h and 8,000 steps', why: 'VIT · sent from Apple Health (Shortcut)', stat: 'VIT', xp: 20, act: 'tab', data: 'data-tab="more"', done: !!(P.health && (P.health[today] || P.health[addDays(today, -1)])) });
  const dt = P.duty && P.duty[today];
  if (dt) { const hn = placeById(dt.h)?.n || 'hospital', ci = P.checkins.find(c => !c.end && c.place === dt.h) || P.checkins.some(c => c.place === dt.h && dkey(new Date(c.start)) === today); out.unshift({ n: `On duty at ${hn}`, why: ci ? 'Checked in — this shift is verified (+25% Gold)' : 'Check in there to verify the shift: +25% Gold, +5 LUK', stat: 'LUK', xp: dutyReward(dt).g, act: ci ? 'tab' : 'whereami', data: 'data-tab="work"', done: !!ci }); }
  else if (shield) out.unshift({ n: 'Away / duty day', why: 'Shield is on: no rust, streak safe', stat: 'LUK', xp: 0, act: 'tab', data: 'data-tab="work"', done: true });
  out.unshift({ n: 'Morning devotion: verse, reflection, prayer', why: 'The Morning Altar · WIS', stat: 'WIS', xp: 6, act: 'worship', data: '', done: dvDone() });
  { const fm = weekFam(), g = hearthGoal(); out.push({ n: `Family time this week (${Math.round(fm / 6) / 10}/${g / 60} h)`, why: 'Hearth · CHA + WIS · confirmed by your spouse', stat: 'CHA', xp: 15, act: 'tab', data: 'data-tab="train"', done: fm >= g }); }
  out.push({ n: 'Journal: one line about today', why: 'WIS', stat: 'WIS', xp: 8, act: 'journal', done: did('journal') });
  if (P.world === 'jj' && window.COMPASS) { const m = COMPASS.milestones.find(m => !m.b && !m.l && !((P.compass || {}).ms || {})[m.id] && daysBetween(dkey(), m.due) <= 30); if (m) out.push({ n: m.t, why: `Milestone · ${Math.max(0, daysBetween(dkey(), m.due))} days left`, stat: 'WIS', xp: 15, act: 'tab', data: 'data-tab="compass"', done: false }); }
  if (P.compass && P.compass.rev && P.compass.rev.length && !cpReviewDue()) out.push({ n: '90-day Compass review', why: 'Five questions · WIS', stat: 'WIS', xp: 25, act: 'tab', data: 'data-tab="compass"', done: false });
  return out;
}
function feed(n) {
  const L = P.log.slice(-n).reverse(); if (!L.length) return '';
  return `<section class="card"><h2>Recent</h2>${L.map(x => `<div class="feed"><span class="tiny muted">${new Date(x.t).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</span><span>${esc(x.n)}</span><span class="tiny">${Object.entries(x.xp || {}).map(([s, v]) => `<b style="color:${ST[s].c}">${v > 0 ? '+' : ''}${v} ${s}</b>`).join(' ')}${x.g ? ` <b class="gold">+${x.g}G</b>` : ''}</span></div>`).join('')}
  <button class="link" data-act="history">Full history</button></section>`;
}

/* ---------- QUESTS ---------- */
function viewQuests() {
  const sv = stats(), seg = `<div class="seg"><button class="${WK.qview !== 'goals' ? 'on' : ''}" data-act="qview" data-v="quests">📜 Quests</button><button class="${WK.qview === 'goals' ? 'on' : ''}" data-act="qview" data-v="goals">🎯 Goals</button></div>`;
  if (WK.qview === 'goals') return seg + viewGoals();
  return seg + lines().filter(l => l.kind !== 'backup' || P.lines.mfm || true).map(l => {
    const Qs = allQuests().filter(q => q.line === l.id);
    const done = Qs.filter(q => qs(q.id).status === 'done').length;
    const open = OPEN_LINE === l.id, sleeping = l.kind === 'backup' && !P.lines.mfm;
    return `<section class="card line ${l.kind} ${sleeping ? 'sleep' : ''}">
      <button class="line-h" data-act="line" data-l="${l.id}"><span class="lic">${l.ic}</span><span><span class="tiny ${l.kind === 'main' ? 'gold' : 'muted'}">${({ main: 'MAIN QUEST LINE', side: 'SIDE QUEST LINE', backup: 'BACKUP LINE', family: 'PARTY QUEST LINE' })[l.kind]}</span><b>${esc(l.n)}</b></span><span class="tiny muted">${done}/${Qs.length}</span></button>
      <div class="pbar thin"><i style="width:${Qs.length ? done / Qs.length * 100 : 0}%"></i></div>
      ${open ? `${l.d ? `<p class="small muted">${esc(l.d)}</p>` : ''}
        ${l.kind === 'backup' ? `<label class="sw"><input type="checkbox" data-act="mfm" ${P.lines.mfm ? 'checked' : ''}> Activate the backup line</label>` : ''}
        ${Qs.map(q => questRow(q, sv)).join('')}
        <button class="btn ghost small" data-act="addquest" data-l="${l.id}">+ Add a quest to this line</button>` : ''}
    </section>`;
  }).join('') + `<button class="btn" data-act="addquest" data-l="mine">+ New custom quest</button><button class="btn ghost" data-act="ics">Export quest deadlines to calendar (.ics)</button>`;
}
function questRow(q, sv) {
  const st = qs(q.id), p = progress(q), locked = !reqMet(q, sv), done = st.status === 'done';
  return `<button class="qrow ${done ? 'done' : ''} ${locked ? 'locked' : ''}" data-act="quest" data-q="${q.id}">
    <span class="qic">${done ? '✓' : q.boss ? '👹' : locked ? '🔒' : q.gate ? '⛩' : '◆'}</span>
    <span class="qt"><b>${esc(q.t)}</b><span class="tiny muted">${q.due ? monthName(st.due || q.due) : ''}${q.auto ? ' · auto-tracked' : ''}${st.place ? ` · 📍 ${esc(placeById(st.place)?.n || '')}${st.ph ? ` ${fmt((st.phDone || 0) * 10) / 10}/${st.ph} h` : ''}` : ''}</span>${locked ? reqChips(q, sv) : ''}
      <span class="pbar thin"><i style="width:${p * 100}%"></i></span></span></button>`;
}
function questSheet(id) {
  const q = allQuests().find(x => x.id === id); if (!q) return;
  const st = qs(id), sv = stats(), locked = !reqMet(q, sv), ap = autoProgress(q), done = st.status === 'done';
  const L = lines().find(l => l.id === q.line) || { n: '' };
  sheet(`<div class="tiny ${q.line === 'onco' ? 'gold' : 'muted'}">${esc(L.n)}${q.gate ? ' · GATE' : ''}${q.boss ? ' · BOSS' : ''}</div>
    <h2>${esc(q.t)}</h2>
    ${q.d ? `<p class="small">${esc(q.d)}</p>` : ''}
    ${reqChips(q, sv)}${locked ? `<p class="tiny warn">Locked until the stat requirements are met. Train those stats to open the gate.</p>` : ''}
    <div class="small">Reward: ${rewardTxt(q.reward, q.g)}${q.title ? ` · title <b>${esc(q.title)}</b>` : ''}</div>
    ${ap ? `<p class="small">Progress: <b>${fmt(ap[0])} / ${fmt(ap[1])}</b> <span class="tiny muted">(tracked automatically)</span></p><div class="pbar"><i style="width:${clamp(ap[0] / ap[1], 0, 1) * 100}%"></i></div>` : ''}
    ${(q.steps || []).length ? `<div class="steps">${q.steps.map((s, i) => `<label class="step"><input type="checkbox" data-act="step" data-q="${id}" data-i="${i}" ${st.steps[i] ? 'checked' : ''} ${done ? 'disabled' : ''}> <span>${esc(s)}</span></label>`).join('')}</div>` : ''}
    ${q.boss ? bossBox(q, st, locked) : ''}
    ${!q.boss ? `<div class="qplace"><label class="small">📍 Place for this quest<select data-act="qplace" data-q="${id}"><option value="">None</option>${(P.places || []).map(p => `<option value="${p.id}" ${st.place === p.id ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></label>
      ${st.place ? `<label class="small">Hours there to finish the quest (0 = just track) <input type="number" min="0" step="0.5" data-act="qph" data-q="${id}" value="${st.ph || 0}"></label><p class="small">Logged here: <b>${fmt((st.phDone || 0) * 10) / 10} h</b>. Each hour checked in also gives +5 ${lines().find(l => l.id === q.line)?.stat || 'WIS'}.</p><button class="btn ghost small" data-act="checkin" data-p="${st.place}">Check in there now</button>` : `<p class="tiny muted">Pin this quest to a place on the map. Hours you check in there count toward it.</p><button class="btn ghost small" data-act="qnewplace" data-q="${id}">+ New place on the map</button>`}</div>` : ''}
    <label class="small">Target month <input type="month" value="${st.due || q.due || ''}" data-act="due" data-q="${id}"></label>
    <label class="small">Notes<textarea data-act="qnote" data-q="${id}" rows="3" placeholder="What you found out, dates, contacts…">${esc(st.notes)}</textarea></label>
    <div class="row">
      ${done ? `<span class="chip ok">Completed ${new Date(st.doneAt).toLocaleDateString()}</span><button class="btn ghost small" data-act="sharecard" data-q="${id}">Share card</button><button class="btn ghost small" data-act="reopen" data-q="${id}">Reopen</button>`
      : !q.boss && !q.auto ? `<button class="btn" data-act="complete" data-q="${id}" ${canComplete(q) ? '' : 'disabled'}>${canComplete(q) ? 'Claim reward' : locked ? 'Locked' : 'Finish the steps to claim'}</button>` : ''}
      ${q.custom ? `<button class="btn ghost small danger" data-act="delquest" data-q="${id}">Delete</button>` : ''}
    </div>`);
}
function bossBox(q, st, locked) {
  const best = (st.scores || []).length ? Math.max(...st.scores) : 0, hp = st.status === 'done' ? 0 : 100 - best;
  return `<div class="boss"><div class="boss-name">👹 ${esc(q.t.replace(/^.*Boss: /, ''))}</div>
   <div class="hp"><i style="width:${hp}%"></i><span>HP ${hp}%</span></div>
   <div class="tiny muted">Pass mark ${q.pass}%. Each attempt deals damage equal to your score. Tries: ${(st.scores || []).map(s => s + '%').join(', ') || 'none yet'}</div>
   ${st.status !== 'done' ? `<div class="row"><input type="number" inputmode="numeric" min="0" max="100" placeholder="Score %" id="bossScore" ${locked ? 'disabled' : ''}><button class="btn" data-act="boss" data-q="${q.id}" ${locked ? 'disabled' : ''}>⚔ Attack</button></div>` : ''}</div>`;
}
function attackBoss(id) {
  const q = allQuests().find(x => x.id === id), v = parseFloat($('#bossScore').value);
  if (!(v >= 0 && v <= 100)) return toast('Enter your score (0–100)');
  proofSheet({ kind: 'boss', q: id, score: Math.round(v), title: `${q.t} — score ${Math.round(v)}%`, xp: v >= q.pass ? q.reward : { WIS: 10, INT: 5 }, g: v >= q.pass ? q.g || 0 : 0 });
}
function attackBossOld(id) {
  const q = allQuests().find(x => x.id === id), st = qs(id), v = parseFloat($('#bossScore').value);
  st.scores = (st.scores || []).concat(Math.round(v));
  if (v >= q.pass) { complete(q, true); celebrate('boss', 'Boss defeated!', `${esc(q.t)} — ${v}% (pass ${q.pass}%)<br>${rewardTxt(q.reward, q.g)}`, q); }
  else { gain({ WIS: 10, INT: 5 }, { a: 'bossfail', n: `Retreated from ${q.t} (${v}%)` }); save(); say('boss_lose'); questSheet(id); toast(`Boss survives with ${100 - Math.max(...st.scores)}% HP. Study the gaps and try again (+10 WIS for the lesson).`); return; }
  save(); render();
}
function addQuestSheet(line) {
  sheet(`<h2>New quest</h2>
    <label class="small">Name<input id="nq-t" placeholder="e.g. Finish the colposcopy course"></label>
    <label class="small">Details<textarea id="nq-d" rows="2"></textarea></label>
    <label class="small">Steps (one per line)<textarea id="nq-s" rows="3"></textarea></label>
    <div class="grid2"><label class="small">Main stat<select id="nq-st">${ORDER.map(s => `<option>${s}</option>`).join('')}</select></label>
    <label class="small">Reward XP<input id="nq-x" type="number" value="50"></label>
    <label class="small">Gold<input id="nq-g" type="number" value="0"></label>
    <label class="small">Target month<input id="nq-due" type="month"></label></div>
    <label class="small"><input type="checkbox" id="nq-boss"> Boss fight (needs a score) — pass mark <input id="nq-pass" type="number" value="75" style="width:70px"></label>
    <button class="btn" data-act="savequest" data-l="${line}">Create quest</button>`);
}

/* ---------- TRAIN ---------- */
function viewTrain() {
  const cats = [...new Set(G.ACTIONS.map(a => a.cat))];
  return `<section class="card"><div class="mhead"><h2>📚 Library (INT)</h2><a class="btn small" href="../study/">Open Study Hall</a></div><p class="tiny muted">Chapters count when you pass them in Study Hall (quiz ≥80% after reading or listening).</p>${P.books.map(b => {
      const one = b.done.filter(v => v >= 1).length, two = b.done.filter(v => v >= 2).length;
      return `<button class="book" data-act="book" data-b="${b.id}"><b>${esc(b.n)}</b><span class="tiny muted">1st pass ${one}/${b.ch} · 2nd pass ${two}/${b.ch}</span><span class="pbar thin"><i style="width:${one / Math.max(1, b.ch) * 100}%"></i></span></button>`;
    }).join('')}<button class="btn ghost small" data-act="addbook">+ Add a book or course</button></section>
  <section class="card"><h2>🎯 Training grounds</h2><p class="tiny muted">Personal bests raise DEX, AGI and STR directly.</p>
    ${G.TESTS.map(t => { const pb = P.pbs[t.id]; return `<button class="test" data-act="test" data-t="${t.id}"><span class="sic" style="background:${ST[t.stat].c}22;color:${ST[t.stat].c}">${ST[t.stat].ic}</span><span><b>${esc(t.n)}</b><span class="tiny muted">${pb ? `PB ${pb.v} ${t.unit}` : 'No record yet'}</span></span><span class="tiny" style="color:${ST[t.stat].c}">${t.stat}</span></button>`; }).join('')}
  </section>
  ${!P.linkThe8 ? `<section class="card"><h2>📏 Body (CHA)</h2>${bodyForm()}</section>` : `<section class="card"><h2>📏 Body (CHA)</h2><p class="small muted">Chest, arm and waist come from The 8 (Body tab). CHA from body ratios: <b>${metric('CHA')}</b> / 40. ${bodyLine()}</p><button class="btn ghost small" data-act="open8">Open The 8</button></section>`}
  ${cats.map(c => `<section class="card"><h2>${esc(c)}</h2>${c === 'Family' ? hearthCard() : ''}${c === 'Bard' ? `<button class="act musicgo" data-act="openmusic"><span>🎵 Practise in Music Studio — minutes it hears count automatically</span><span class="tiny">${Math.floor(musicMins(dkey()))}/${SERENE_MIN} min today${sereneOn() ? ' · 🎶 Serene' : ''}</span></button><p class="tiny muted">Or use the timer below for practice away from the phone.</p>` : ''}<div class="acts">${G.ACTIONS.filter(a => a.cat === c && !a.book).map(a => `<button class="act" data-act="log" data-a="${a.id}"><span>${esc(a.n)}</span><span class="tiny">${Object.entries(a.xp).filter(([, v]) => v).map(([s, v]) => `<b style="color:${ST[s].c}">+${v}${s}</b>`).join(' ')}${a.g ? ` <b class="gold">+${a.g}G</b>` : ''}</span></button>`).join('')}</div></section>`).join('')}`;
}
function bodyLine() { const h = heightCm(), c = latestBody('chest'), w = latestBody('waist'), a = latestBody('arm'); return [c && w && `chest÷waist ${(c / w).toFixed(2)}`, a && h && `arm÷height ${(a / h).toFixed(2)}`, w && h && `waist÷height ${(w / h).toFixed(2)}`].filter(Boolean).join(' · ') || 'Add tape measurements in The 8 to score it.'; }
function bodyForm() { return `<div class="grid2">${[['hcm', 'Height (cm)', P.hcm], ['chest', 'Chest (cm)', latestBody('chest')], ['waist', 'Waist (cm)', latestBody('waist')], ['arm', 'Flexed arm (cm)', latestBody('arm')]].map(([k, l, v]) => `<label class="small">${l}<input type="number" step="0.1" data-act="meas" data-k="${k}" value="${v || ''}"></label>`).join('')}</div><p class="tiny muted">CHA from body: ${metric('CHA')} / 40 · ${bodyLine()}</p>`; }
function logSheet(id) {
  const a = G.ACTIONS.find(x => x.id === id); if (!a) return;
  sheet(`<h2>${esc(a.n)}</h2><div class="small">${Object.entries(a.xp).filter(([, v]) => v).map(([s, v]) => `<b style="color:${ST[s].c}">+${v} ${s}</b>`).join(' ')}${a.g ? ` <b class="gold">+${a.g} Gold</b>` : ''}${a.min ? ' per 10 minutes' : ''}</div>
    ${a.min ? `<label class="small">Minutes<input type="number" id="lg-min" value="20" inputmode="numeric"></label>` : `<label class="small">How many times?<input type="number" id="lg-n" value="1" min="1" inputmode="numeric"></label>`}
    ${a.duty ? `<label class="small">Date<input type="date" id="lg-d" value="${dkey()}"></label><p class="tiny muted">Duty days shield your stats from rust and keep your streak alive.</p>` : ''}
    <label class="small">Note (optional)<input id="lg-note"></label>
    <p class="tiny muted">Daily cap ${P.settings.cap} XP per stat (anti-grind). Left today: ${Object.keys(a.xp).filter(s => a.xp[s]).map(s => `${s} ${capLeft(s)}`).join(', ')}</p>
    <button class="btn" data-act="dolog" data-a="${id}">Log it</button>`);
}
function doLog(id) {
  const a = G.ACTIONS.find(x => x.id === id);
  const mins = a.min ? Math.max(1, +($('#lg-min').value || 0)) : 0, n = a.min ? mins / 10 : Math.max(1, +($('#lg-n').value || 1));
  const xp = Object.fromEntries(Object.entries(a.xp).map(([s, v]) => [s, v * n]));
  const day = a.duty && $('#lg-d') ? $('#lg-d').value : dkey();
  if (a.duty) P.shield[day] = 'duty';
  const rec = gain(xp, { a: id, n: a.n + (a.min ? ` · ${mins} min` : n > 1 ? ` ×${n}` : ''), g: (a.g || 0) * (a.min ? 1 : n), mins, note: $('#lg-note').value, day, t: day === dkey() ? Date.now() : new Date(day + 'T12:00').getTime() });
  closeSheet(); save(); render();
  const got = Object.entries(rec.xp).map(([s, v]) => `+${v} ${s}`).join(' ');
  toast((got || (a.g ? '' : 'Daily cap reached — no XP')) + (rec.g ? ` +${rec.g} G` : ''));
}
function bookSheet(id) {
  const b = P.books.find(x => x.id === id); if (!b) return;
  sheet(`<h2>${esc(b.n)}</h2><p class="tiny muted">Tap a chapter, then Read (+30 INT) or Listened (+20 INT). Colours: grey = not yet · blue = 1st pass · gold = 2nd pass.</p>
   <div class="chgrid">${b.done.map((v, i) => `<button class="ch p${Math.min(v, 2)}" data-act="chap" data-b="${id}" data-i="${i}">${i + 1}</button>`).join('')}</div>
   <label class="small">Number of chapters <input type="number" value="${b.ch}" data-act="bookch" data-b="${id}" style="width:80px"></label>
   <p class="tiny muted">Set this to the real number of chapters in your copy.</p>`);
}
function chapSheet(id, i) {
  const b = P.books.find(x => x.id === id);
  sheet(`<h2>${esc(b.n)} — chapter ${i + 1}</h2><p class="small">Passes so far: ${b.done[i]}</p>
   <div class="row"><button class="btn" data-act="chapdo" data-b="${id}" data-i="${i}" data-h="read">📖 Read (+30 INT)</button><button class="btn" data-act="chapdo" data-b="${id}" data-i="${i}" data-h="listen">🎧 Listened (+20 INT)</button></div>
   ${b.done[i] ? `<button class="btn ghost small" data-act="chapundo" data-b="${id}" data-i="${i}">Undo one pass</button>` : ''}`);
}
function testSheet(id) {
  const t = G.TESTS.find(x => x.id === id), pb = P.pbs[id];
  const tool = t.tool === 'react' ? `<div id="react" class="react idle" data-act="reactgo">Tap to start</div><p class="tiny muted">Wait for green, then tap as fast as you can. 5 rounds; your best average counts.</p>`
    : t.tool === 'timer' ? `<div class="timer"><span id="tm">0.0</span> s</div><div class="row"><button class="btn" data-act="tmgo">Start / Stop</button><button class="btn ghost" data-act="tmreset">Reset</button></div>`
    : t.tool === 'counter' ? `<div class="timer"><span id="cnt">0</span> ties · <span id="cntt">60</span> s</div><div class="row"><button class="btn big" data-act="cnttap">Tap per tie</button><button class="btn ghost" data-act="cntgo">Start 60 s</button></div>` : '';
  sheet(`<h2>${esc(t.n)}</h2><p class="small">${pb ? `Personal best: <b>${pb.v} ${t.unit}</b> (${new Date(pb.t).toLocaleDateString()})` : 'No record yet.'} Worth up to <b>${t.max} ${t.stat}</b> points directly.</p>
   ${tool}
   <label class="small">Result (${t.unit})<input type="number" step="0.1" id="tres" inputmode="decimal"></label>
   <button class="btn" data-act="tsave" data-t="${id}">Save result</button>
   ${pb && pb.hist ? `<p class="tiny muted">History: ${pb.hist.slice(-8).map(h => h.v).join(' · ')}</p>` : ''}`);
}
function saveTest(id) {
  const t = G.TESTS.find(x => x.id === id), v = parseFloat($('#tres').value); if (!(v >= 0)) return toast('Enter a result');
  if (TOOLRES[id] != null && Math.abs(TOOLRES[id] - v) < 0.05) { delete TOOLRES[id]; closeSheet(); setPB(id, v, 'tool'); save(); render(); return; }
  proofSheet({ kind: 'pb', t: id, v, title: `${t.n}: ${v} ${t.unit}`, xp: { [t.stat]: 25 } });
}
function saveTestOld(id) {
  const t = G.TESTS.find(x => x.id === id), v = parseFloat($('#tres').value); if (!(v >= 0)) return toast('Enter a result');
  const pb = P.pbs[id], better = !pb || (t.lower ? v < pb.v : v > pb.v);
  const hist = (pb && pb.hist || []).concat({ v, t: Date.now() });
  P.pbs[id] = better ? { v, t: Date.now(), hist } : Object.assign(pb, { hist });
  gain({ [t.stat]: better ? 25 : 8 }, { a: 'test:' + id, n: `${t.n}: ${v} ${t.unit}${better ? ' — NEW PB' : ''}` });
  if (better) say('pb');
  closeSheet(); save(); render(); toast(better ? `🏅 New personal best! +25 ${t.stat} XP` : `Logged. +8 ${t.stat} XP`);
}

/* ---------- PROOF: no self-reported XP ----------
   Every reward needs proof: measured by an app (timer with the screen on, training-ground tools, GPS check-in, The 8, Study Hall),
   a fresh photo/video (taken in the last 24 h), or a party witness. Nearby party members are asked first. */
const PROOF_WINDOW = 24 * 3.6e6;
let TOOLRES = {}; // values measured by in-app tools this session (test id → value)
function actionSpec(id) {
  const a = G.ACTIONS.find(x => x.id === id);
  return { kind: 'xp', a: id, title: a.n, xp: a.xp, g: a.g || 0, per10: !!a.min, timer: a.notimer ? 0 : a.tm || (a.min ? 10 : 0), fam: !!a.fam };
}
function specReward(spec, mins) {
  if (spec.kind !== 'xp') return { xp: spec.xp || {}, g: spec.g || 0 };
  const n = spec.per10 ? Math.max(1, Math.floor((mins || 10) / 10)) : 1;
  return { xp: Object.fromEntries(Object.entries(spec.xp || {}).filter(([, v]) => v).map(([s, v]) => [s, v * n])), g: (spec.g || 0) * (spec.per10 ? 1 : n) };
}
const proofLabel = v => v === 'tool' ? '🎯 measured' : v === 'the8' ? '💪 The 8' : v === 'health' ? '❤ Apple Health' : v === 'study' ? '📚 Study Hall' : v === 'music' ? '🎵 heard by Music Studio' : v === 'timer' ? '⏱ timed' : v === 'photo' ? '📷 photo' : v === 'gps' ? '📍 GPS' : String(v || '').startsWith('witness') ? '👀 ' + v.replace('witness:', 'witnessed by ') : v || '';
function applyClaim(spec, via) {
  const tag = ` · ${proofLabel(via)}`;
  switch (spec.kind) {
    case 'xp': { const r = specReward(spec, spec.mins); const A = G.ACTIONS.find(x => x.id === spec.a), fm = A && A.fam ? (spec.mins || A.fm || 0) : 0; const rec = gain(r.xp, { a: spec.a, n: spec.title + (spec.mins ? ` · ${spec.mins} min` : '') + tag, g: r.g, mins: spec.mins || 0, fm, proof: via, pid: spec.pid }); toast(`${Object.entries(rec.xp).map(([s, v]) => `+${v} ${s}`).join(' ') || 'Daily cap reached'}${rec.g ? ` +${rec.g} G` : ''} (${proofLabel(via)})`); if (fm) setTimeout(() => familyBonus(rec), 900); break; }
    case 'quest': { const q = allQuests().find(x => x.id === spec.q); if (q) { qs(q.id).proof = via; complete(q); } break; }
    case 'boss': { const q = allQuests().find(x => x.id === spec.q); if (q) bossResult(q, spec.score, via); break; }
    case 'chap': { const b = P.books.find(x => x.id === spec.b); if (!b) break; b.done[spec.i]++; gain({ INT: spec.h === 'read' ? 30 : 20 }, { a: spec.h, n: `${b.n} ch ${spec.i + 1} — ${spec.h === 'read' ? 'read' : 'listened'} (pass ${b.done[spec.i]})${tag}`, proof: via }); break; }
    case 'pb': setPB(spec.t, spec.v, via); break;
    case 'income': { P.income.push({ d: dkey(), amt: spec.amt, src: spec.src, proof: via }); gain({ CHA: 5, WIS: 2 }, { a: 'income', n: `Income: ${spec.src} ₱${fmt(spec.amt)}${tag}`, g: Math.floor(spec.amt / 100), proof: via }); break; }
    case 'duty': { const e = P.duty[spec.k]; if (e && !e.paid) payDuty(spec.k, e, via); break; }
    case 'op': { const o = P.ops.find(x => x.id === spec.id); if (o && !o.paid) payOp(o, via); break; }
  }
  save(); render();
}
function proofSheet(spec) {
  const r = specReward(spec, spec.per10 ? 10 : spec.mins);
  const prev = `${Object.entries(r.xp).map(([s, v]) => `<b style="color:${ST[s].c}">+${v} ${s}</b>`).join(' ')}${r.g ? ` <b class="gold">+${r.g} G</b>` : ''}${spec.per10 ? ' per 10 min' : ''}`;
  const pend = (P.pending || []).length;
  sheet(`<h2>${esc(spec.title)}</h2><div class="small">${prev}</div>
   <p class="tiny muted">Self-reported entries don’t count. Choose a proof:</p>
   ${spec.timer ? `<button class="proof" data-act="pf-timer"><b>⏱ Do it now with the timer</b><span class="tiny muted">The app measures it. Counts only while Life Quest stays open on screen${spec.per10 ? '' : ` (at least ${spec.timer} min)`}.</span></button>` : ''}
   ${spec.per10 ? `<label class="small">Minutes (for photo or witness)<input type="number" id="pf-min" value="20" inputmode="numeric"></label>` : ''}
   ${spec.fam ? `<p class="tiny">❤ Best proof for family time: your spouse confirms it (👀 witness — she’s asked automatically when you’re together), or a family photo.</p>` : ''}
   <button class="proof" data-act="pf-photo"><b>📷 Photo or video proof</b><span class="tiny muted">Take it now (or pick one taken in the last 24 h) — e.g. ${spec.fam ? 'a photo together, the dinner table, the bedtime book' : 'your suture pad, the lap box screen, the score sheet'}.</span></button>
   <input type="file" id="pf-file" accept="image/*,video/*" capture="environment" hidden>
   <button class="proof" data-act="pf-witness" ${P.cloud ? '' : 'disabled'}><b>👀 Ask a witness</b><span class="tiny muted">${P.cloud ? 'Your party confirms it. Anyone near you right now is asked first.' : 'Join an online party first (Party tab).'}</span></button>
   ${pend ? `<p class="tiny muted">${pend} claim${pend > 1 ? 's' : ''} waiting for a witness.</p>` : ''}`);
  PF.spec = spec;
  const f = $('#pf-file'); if (f) f.onchange = () => onProofFile(f.files[0]);
}
const PF = { spec: null };
function pfMinutes() { const m = $('#pf-min'); return m ? clamp(Math.round(+m.value || 0), 1, 600) : 0; }
/* timer proof */
const TMR = { on: false, acc: 0, t0: 0, iv: 0, spec: null };
function timerSheet(spec) {
  TMR.spec = spec; TMR.acc = 0; TMR.on = false; clearInterval(TMR.iv);
  sheet(`<h2>⏱ ${esc(spec.title)}</h2><div class="timer big"><span id="tmr">00:00</span></div>
   <p class="tiny muted center" id="tmr-n">${spec.per10 ? 'Every 10 minutes counts.' : `Goal: ${spec.timer} min.`} The clock pauses if you leave the app.</p>
   <div class="row center"><button class="btn big" data-act="tmr-go" id="tmr-b">Start</button><button class="btn ghost" data-act="tmr-done">Finish</button></div>`, 'center');
}
function tmrTick() { const ms = TMR.acc + (TMR.on ? performance.now() - TMR.t0 : 0), s = Math.floor(ms / 1000), e = $('#tmr'); if (e) e.textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; else clearInterval(TMR.iv); }
function tmrToggle() { if (TMR.on) { TMR.acc += performance.now() - TMR.t0; TMR.on = false; $('#tmr-b').textContent = 'Resume'; } else { TMR.t0 = performance.now(); TMR.on = true; $('#tmr-b').textContent = 'Pause'; clearInterval(TMR.iv); TMR.iv = setInterval(tmrTick, 250); } }
document.addEventListener('visibilitychange', () => { if (document.hidden && TMR.on) { TMR.acc += performance.now() - TMR.t0; TMR.on = false; const b = $('#tmr-b'); if (b) b.textContent = 'Resume'; } });
function tmrDone() {
  if (TMR.on) tmrToggle(); clearInterval(TMR.iv);
  const mins = Math.floor(TMR.acc / 60000), sp = TMR.spec;
  if (sp.per10 ? mins < 10 : mins < sp.timer) { toast(`Only ${mins} min counted — ${sp.per10 ? 10 : sp.timer} min needed. Keep going or resume later.`); return; }
  closeSheet(); applyClaim(Object.assign({}, sp, { mins }), 'timer');
}
/* photo / video proof */
function pfPhoto() { const f = $('#pf-file'); f.value = ''; f.click(); }
async function onProofFile(file) {
  if (!file) return;
  const age = Date.now() - (file.lastModified || 0);
  if (!(age >= -5 * 60000 && age <= PROOF_WINDOW)) return toast('That photo/video is older than 24 hours. Take a new one.');
  const spec = Object.assign({}, PF.spec, PF.spec.per10 ? { mins: pfMinutes() } : {});
  const pid = uid('pf'); spec.pid = pid;
  try { const th = await makeThumb(file); await proofStore(pid, { t: Date.now(), title: spec.title, thumb: th, type: file.type }); } catch (e) { }
  closeSheet(); applyClaim(spec, 'photo');
}
function makeThumb(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), draw = (src, w, h) => { const c = document.createElement('canvas'), k = Math.min(1, 320 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.6)); };
    if (file.type.startsWith('video')) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = url; v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); }; v.onseeked = () => draw(v, v.videoWidth, v.videoHeight); v.onerror = rej; }
    else { const i = new Image(); i.onload = () => draw(i, i.naturalWidth, i.naturalHeight); i.onerror = rej; i.src = url; }
  });
}
function idb() { return new Promise((res, rej) => { const r = indexedDB.open('lifequest', 1); r.onupgradeneeded = () => r.result.createObjectStore('proofs'); r.onsuccess = () => res(r.result); r.onerror = rej; }); }
async function proofStore(k, v) { const db = await idb(); return new Promise(res => { const tx = db.transaction('proofs', 'readwrite'); tx.objectStore('proofs').put(v, k); tx.oncomplete = res; }); }
async function proofGet(k) { const db = await idb(); return new Promise(res => { const r = db.transaction('proofs').objectStore('proofs').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }
/* witness proof */
async function pfWitness() {
  const spec = Object.assign({}, PF.spec, PF.spec.per10 ? { mins: pfMinutes() } : {});
  let pos = null; if (P.settings.shareLoc !== false) { try { pos = await Promise.race([getPos(), new Promise(r => setTimeout(() => r(null), 8000))]); } catch (e) { } }
  try {
    const r = specReward(spec, spec.mins), title = spec.title + (spec.mins ? ` · ${spec.mins} min` : '') + (spec.kind === 'boss' ? ` · score ${spec.score}%` : '');
    const res = await Cloud.rpc('lq_claim', Object.assign(Cloud.auth(), { p_title: title, p_detail: { spec, xp: r.xp, g: r.g }, p_thumb: null, p_lat: pos ? pos.lat : null, p_lng: pos ? pos.lng : null }));
    P.pending = (P.pending || []).concat({ cid: res.id, spec, title, t: Date.now() }); save(); closeSheet(); render();
    toast(res.nearby ? `👀 ${res.nearby} party member${res.nearby > 1 ? 's are' : ' is'} nearby — asked first` : '👀 Sent to your party for a witness');
  } catch (e) { toast(esc(e.message)); }
}
/* poll: my claims' results + requests for me to witness (nearby ones pop up automatically) */
const WIT = { review: [], seen: {} };
async function pollClaims(force) {
  if (!P || !P.cloud || document.hidden) return;
  try {
    const r = await Cloud.rpc('lq_claims', Cloud.auth());
    for (const m of r.mine) {
      const p = (P.pending || []).find(x => x.cid === m.id); if (!p || m.status === 'pending') continue;
      P.pending = P.pending.filter(x => x !== p);
      if (m.status === 'approved') applyClaim(p.spec, 'witness:' + (m.by || 'party'));
      else toast(`✗ ${esc(m.by || 'Your party')} couldn’t confirm “${esc(p.title)}”${m.note ? ': ' + esc(m.note) : ''}`);
    }
    WIT.review = r.review; save();
    const near = r.review.find(x => x.nearby && !WIT.seen[x.id]);
    if (near && !$('#sheet.on')) { WIT.seen[near.id] = 1; reviewSheet(); say('witness_ask'); }
    if (TAB === 'hero' || TAB === 'party') { const b = $('#witbanner'); if (b) b.outerHTML = witnessBanner(); else if (r.review.length && !$('#sheet.on')) render(); }
  } catch (e) { }
}
function witnessBanner() { const n = WIT.review.length; return n ? `<button id="witbanner" class="card witness" data-act="review"><b>👀 ${n} witness request${n > 1 ? 's' : ''}</b><span class="tiny muted">${esc(WIT.review[0].by)}: ${esc(WIT.review[0].title)}${WIT.review[0].nearby ? ' · nearby' : ''}</span></button>` : '<span id="witbanner"></span>'; }
function reviewSheet() {
  if (!WIT.review.length) { closeSheet(); return; }
  sheet(`<h2>👀 Be a witness</h2><p class="tiny muted">Only confirm what you saw or know is true.</p>${WIT.review.map(c => `<div class="claim">
     <b>${esc(c.by)}</b> ${c.nearby ? '<span class="chip">near you</span>' : ''}<div>${esc(c.title)}</div>
     <div class="tiny">${Object.entries((c.detail && c.detail.xp) || {}).map(([s, v]) => `<b style="color:${ST[s] ? ST[s].c : '#fff'}">+${v} ${s}</b>`).join(' ')}${c.detail && c.detail.g ? ` <b class="gold">+${c.detail.g} G</b>` : ''} · ${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
     ${c.thumb ? `<img src="${c.thumb}" class="thumb">` : ''}
     <div class="row"><button class="btn small" data-act="rv" data-id="${c.id}" data-ok="1">✓ I confirm</button><button class="btn ghost small" data-act="rv" data-id="${c.id}" data-ok="">✗ Can’t confirm</button></div></div>`).join('')}`);
}
async function review(id, ok) {
  try { await Cloud.rpc('lq_review', Object.assign(Cloud.auth(), { p_claim: id, p_ok: ok, p_note: ok ? null : (prompt('Why? (optional)') || null) })); WIT.review = WIT.review.filter(c => c.id !== id); gain({ WIS: 2 }, { a: 'witness', n: ok ? 'Witnessed for the party' : 'Gave an honest no' }); save(); reviewSheet(); toast(ok ? 'Confirmed — thanks for keeping it honest (+2 WIS)' : 'Marked as not confirmed (+2 WIS)'); }
  catch (e) { toast(esc(e.message)); }
}
/* share approximate location with the party while the app is open (for nearby witnesses) */
async function shareLoc() {
  if (!P || !P.cloud || P.settings.shareLoc === false || document.hidden) return;
  try { const st = navigator.permissions ? await navigator.permissions.query({ name: 'geolocation' }) : null; if (st && st.state !== 'granted') return; const p = await getPos(); await Cloud.rpc('lq_loc', Object.assign(Cloud.auth(), { p_lat: p.lat, p_lng: p.lng })); } catch (e) { }
}
setInterval(() => { pollClaims(); }, 30000);
setInterval(() => { shareLoc(); }, 5 * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => { pollClaims(); shareLoc(); }, 2000); });
/* bosses with proof */
function bossResult(q, v, via) {
  const st = qs(q.id); st.scores = (st.scores || []).concat(Math.round(v));
  if (v >= q.pass) { st.proof = via; complete(q, true); celebrate('boss', 'Boss defeated!', `${esc(q.t)} — ${v}% (pass ${q.pass}%)<br>${rewardTxt(q.reward, q.g)}<br><span class="tiny">${proofLabel(via)}</span>`, q); }
  else { gain({ WIS: 10, INT: 5 }, { a: 'bossfail', n: `Retreated from ${q.t} (${v}%) · ${proofLabel(via)}` }); say('boss_lose'); toast(`Boss survives with ${100 - Math.max(...st.scores)}% HP. Study the gaps and try again (+10 WIS for the lesson).`); }
}
function setPB(id, v, via) {
  const t = G.TESTS.find(x => x.id === id), pb = P.pbs[id], better = !pb || (t.lower ? v < pb.v : v > pb.v);
  const hist = (pb && pb.hist || []).concat({ v, t: Date.now(), proof: via });
  P.pbs[id] = better ? { v, t: Date.now(), hist, proof: via } : Object.assign(pb, { hist });
  gain({ [t.stat]: better ? 25 : 8 }, { a: 'test:' + id, n: `${t.n}: ${v} ${t.unit}${better ? ' — NEW PB' : ''} · ${proofLabel(via)}`, proof: via });
  if (better) say('pb'); toast(better ? `🏅 New personal best! +25 ${t.stat} XP` : `Logged. +8 ${t.stat} XP`);
}
function payDuty(k, e, via) {
  const [s, end] = dutySpan(k, e), r = dutyReward(e); if (via === 'gps') { r.g = Math.round(r.g * 1.25); r.xp.LUK = 5; }
  e.paid = 1; e.ver = via; e.need = 0;
  gain(r.xp, { a: 'duty', n: `${(SHIFTS[e.sh] || SHIFTS.custom).n} · ${placeById(e.h)?.n || 'Hospital'} · ${e.hrs} h · ${proofLabel(via)}`, g: r.g, day: k, t: end, proof: via }, { nocap: true, silent: true });
}
function payOp(o, via) {
  const [s, end] = opSpan(o), r = opReward(o); if (via === 'gps') { r.g = Math.round(r.g * 1.25); r.xp.LUK = 5; }
  o.paid = 1; o.ver = via; o.need = 0;
  gain(r.xp, { a: 'op', opid: o.id, n: `OR: ${o.type} · ${placeById(o.h)?.n || ''} · ${o.hrs} h · ${proofLabel(via)}`, g: r.g, day: o.d, t: end, proof: via }, { nocap: true, silent: true });
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !P) return; const d = el.dataset;
  switch (d.act) {
    case 'pf-timer': timerSheet(Object.assign({}, PF.spec)); break;
    case 'pf-photo': pfPhoto(); break;
    case 'pf-witness': pfWitness(); break;
    case 'tmr-go': tmrToggle(); break;
    case 'tmr-done': tmrDone(); break;
    case 'review': reviewSheet(); break;
    case 'rv': review(d.id, !!d.ok); break;
    case 'needproof': proofSheet(d.k ? { kind: 'duty', k: d.k, title: `Duty ${d.k} · ${placeById(P.duty[d.k].h)?.n || ''}`, xp: dutyReward(P.duty[d.k]).xp, g: dutyReward(P.duty[d.k]).g } : { kind: 'op', id: d.id, title: 'OR: ' + P.ops.find(o => o.id === d.id).type, xp: opReward(P.ops.find(o => o.id === d.id)).xp, g: opReward(P.ops.find(o => o.id === d.id)).g }); break;
    case 'viewproof': proofGet(d.id).then(p => { if (p) sheet(`<h2>${esc(p.title)}</h2><img src="${p.thumb}" class="thumb big"><p class="tiny muted">Proof saved ${new Date(p.t).toLocaleString()}</p>`); else toast('Proof image not on this device'); }); break;
  }
});

/* ---------- PARTY ---------- */
// ---- Compass: how I reach my goals ----
const fmtD = t => new Date(t).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
function cpState() { P.compass = P.compass || { proj: {}, fin: [], park: [], rev: [] }; return P.compass; }
function cpJJ() { return P.world === 'jj'; }
function cpProj() { const C = cpState(); return COMPASS.projects.map(p => ({ ...p, s: C.proj[p.k] || p.s })).concat((C.extra || []).map(x => ({ k: x.k, t: x.t, s: C.proj[x.k] || 'parked', mine: 1 }))); }
function cpReviewDue() { const r = cpState().rev; if (!r.length) return 0; return Math.max(0, Math.ceil((r[r.length - 1].t + 90 * 864e5 - Date.now()) / 864e5)); }
function cpOutcomes() {
  const out = [], SS = studyState();
  if (SS) { const bs = SS.books.filter(x => /sgop|comprehensive|berghella|maternal/i.test(x.title)); (bs.length ? bs : SS.books.slice(0, 1)).forEach(b => { if (!b.ch.length) return; const m = b.ch.filter(c => c.best >= 80).length; out.push(['📖', `${m}/${b.ch.length}`, `${/sgop/i.test(b.title) ? 'SGOP' : /comprehensive/i.test(b.title) ? 'Comprehensive Gyne' : /berghella|maternal/i.test(b.title) ? 'Berghella MFM' : 'Book'} chapters mastered (quiz 80%+)`]); });
    if (cpJJ() && !SS.books.some(x => /comprehensive/i.test(x.title))) out.push(['📕', '—', 'Comprehensive Gynecology benign lesions: add the chapters in Study Hall']);
    if (cpJJ() && !SS.books.some(x => /berghella|maternal/i.test(x.title))) out.push(['📗', '—', 'Berghella MFM: add the book in Study Hall']); }
  const T = readJSON('the8.state.v1'); const ss = (T && T.sessions) || [];
  out.push(['💪', ss.filter(s => s.start > Date.now() - 28 * 864e5).length, 'workouts in the last 4 weeks (aim 12)']);
  let ls = 0, lv = ''; for (const s of ss) for (const e of s.ex || []) if (/^lsit-/.test(e.v)) for (const x of e.sets || []) if ((x.s || 0) > ls) { ls = x.s; lv = e.v; }
  if (cpJJ()) out.push(['🧘', ls ? ls + ' s' : '—', ls ? `best L-sit (${({ 'lsit-tuck': 'tuck', 'lsit-one': 'one leg', 'lsit-full': 'full', 'lsit-chair': 'chairs' })[lv] || lv})` : 'L-sit hold not logged yet']);
  const fin = cpState().fin.filter(f => f.t > Date.now() - 90 * 864e5).length; out.push(['🏁', fin, 'things finished in the last 90 days']);
  return out;
}
function cpMs(m) {
  if (m.b) { const SS = studyState(), b = SS && SS.books.find(x => new RegExp(m.b, 'i').test(x.title)); if (!b || !b.ch.length) return { done: false, p: 'add the book in Study Hall' }; const k = b.ch.filter(c => c.best >= 80).length; return { done: k === b.ch.length, p: `${k}/${b.ch.length} chapters` }; }
  if (m.l) { const T = readJSON('the8.state.v1'); let best = 0; for (const s of (T && T.sessions) || []) for (const e of s.ex || []) if (e.v === 'lsit-full') for (const x of e.sets || []) best = Math.max(best, x.s || 0); return { done: best >= 10, p: best ? `full L-sit best ${best} s` : null }; }
  return { done: !!(cpState().ms || {})[m.id] };
}
function viewCompass() {
  const C = cpState(), jj = cpJJ(), side = cpProj().filter(p => p.s === 'active' && !p.fixed && p.serves !== 'base');
  const due = cpReviewDue(), last = C.rev[C.rev.length - 1];
  const focus = jj ? COMPASS.focus.jj : (P.goals || []).slice(0, 2).map((g, i) => ({ k: 'p' + (i + 1), icon: i ? '②' : '①', t: g.t, d: g.why || '', due: g.due ? g.due + (g.due.length === 7 ? '-28' : '') : null }));
  const days = d => d ? Math.max(0, daysBetween(dkey(), d)) : null;
  return `<section class="card cp-hero"><p class="cp-k">🧭 Compass</p><h2>How I reach my goals</h2><p class="cp-q">“${esc(COMPASS.quote)}”</p>
    <button class="btn sm" data-act="cplisten" data-n="0">▶ Listen</button></section>
  <section class="card"><h3>My focus${jj ? ' for 2027' : ''}</h3>${focus.length ? focus.map(f => `<div class="cp-focus"><span class="cp-ic">${f.icon}</span><div class="grow"><b>${esc(f.t)}</b><p class="small muted">${esc(f.d)}</p></div>${f.due ? `<span class="chip">${days(f.due)} days</span>` : ''}</div>`).join('') : '<p class="small muted">Add up to two goals in Quests → 🎯 Goals and they appear here.</p>'}
    <p class="tiny muted" style="margin-top:8px">Always on: ${(jj ? COMPASS.focus.base : ['Family', 'Faith', 'Work']).map(esc).join(' · ')}</p></section>
  ${jj ? `<section class="card"><h3>2027 milestones</h3>${COMPASS.milestones.map(m => { const st = cpMs(m), d = daysBetween(dkey(), m.due); return `<div class="cp-ms${st.done ? ' done' : d < 0 ? ' late' : ''}">${m.b || m.l ? `<span class="cp-tick">${st.done ? '✅' : '◻️'}</span>` : `<button class="cp-tick" data-act="cpms" data-i="${m.id}">${st.done ? '✅' : '◻️'}</button>`}<div class="grow"><b class="small">${esc(m.t)}</b><p class="tiny muted">${new Date(m.due + 'T12:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ${st.done ? 'done' : d < 0 ? `${-d} days late` : `${d} days left`}${st.p != null && !st.done ? ` · ${st.p}` : ''}${m.b || m.l ? ' · tracked automatically' : ''}</p></div></div>`; }).join('')}</section>` : ''}
  <section class="card"><h3>Outcomes, not activity</h3><div class="cp-out">${cpOutcomes().map(([i, n, l]) => `<div><span>${i}</span><b>${n}</b><p class="tiny muted">${esc(l)}</p></div>`).join('')}</div>
    <p class="tiny muted" style="margin-top:6px">This is the scoreboard that matters. XP and streaks are only tools.</p></section>
  ${jj ? `<section class="card"><h3>Projects: active or parked</h3><p class="small muted">Rule: at most <b>one</b> side project active until October 2027. Tap to switch.</p>
    ${side.length > 1 ? `<p class="small cp-warn">⚠ ${side.length} side projects are active: ${side.map(p => esc(p.t)).join(', ')}. Park all but one (Step 3).</p>` : ''}
    <div class="cp-proj">${cpProj().map(p => `<button class="cp-pj ${p.s}" ${p.fixed ? 'disabled' : `data-act="cpproj" data-k="${p.k}"`}>${p.s === 'active' ? '▶' : '⏸'} ${esc(p.t)}${p.serves === 'p1' ? ' · #1' : p.serves === 'p2' ? ' · #2' : ''}</button>`).join('')}</div></section>` : ''}
  <h3 style="margin:18px 4px 6px">The 8 steps</h3>
  ${COMPASS.steps.map(s => `<details class="card cp-step"${s.n === 1 ? ' open' : ''}><summary><span class="cp-n">${s.n}</span><b>${s.icon} ${esc(s.t)}</b></summary>
    <ul>${(jj ? s.jj : s.any).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="cp-prevent"><b>⚠ Prevent:</b> ${esc(s.prevent)}</div><button class="btn sm ghost" data-act="cplisten" data-n="${s.n}">▶ Listen</button></details>`).join('')}
  <section class="card"><h3>The five-year path</h3><div class="cp-years">${(jj ? COMPASS.years.jj : COMPASS.years.any).map(([y, t, d], i) => `<div class="cp-yr${i === 0 ? ' now' : ''}"><b>${esc(y)} · ${esc(t)}</b><p class="small muted">${esc(d)}</p></div>`).join('')}</div></section>
  <section class="card"><h3>Fellowship requirements</h3><p class="small muted">Tap + when one is done. Official numbers from the board handbooks.</p>
    ${['onco', 'mfm'].map(k => { const R = COMPASS.req[k], got = (cpState().req || {})[k] || {}; const tot = R.items.reduce((a, [, , n]) => a + n, 0), done = R.items.reduce((a, [i, , n]) => a + Math.min(n, got[i] || 0), 0);
      return `<details class="cp-req"${k === 'onco' ? ' open' : ''}><summary><b>${esc(R.t)}</b> <span class="chip">${Math.round(done / tot * 100)}%</span></summary>
      ${R.items.map(([i, l, n]) => `<div class="cp-ri"><div class="grow small">${esc(l)}<div class="cp-bar"><i style="width:${Math.min(100, (got[i] || 0) / n * 100)}%"></i></div></div><b class="small">${got[i] || 0}/${n}</b><button class="btn ghost small" data-act="cpreq" data-k="${k}" data-i="${i}" data-d="-1">−</button><button class="btn small" data-act="cpreq" data-k="${k}" data-i="${i}" data-d="1">+</button></div>`).join('')}
      <p class="tiny muted">${esc(R.note)} Source: ${esc(R.src)}.</p></details>`; }).join('')}</section>
  <section class="card" id="cprev"><h3>The 90-day test</h3><p class="small muted">${last ? `Last review: ${fmtD(last.t)}. ${due ? `Next one in ${due} days.` : '<b>A new review is due.</b>'}` : 'Do your first review now, then every 90 days.'} Worth +25 WIS.</p>
    ${!due ? COMPASS.review.map((q, i) => `<label class="small" style="display:block;margin-top:8px">${i + 1}. ${esc(q)}<textarea class="cp-ta" id="cpq${i}" rows="2"></textarea></label>`).join('') + `<button class="btn pri" style="margin-top:8px" data-act="cprevsave">Save review</button>` : ''}
    ${C.rev.length ? `<details style="margin-top:8px"><summary class="small">Past reviews (${C.rev.length})</summary>${C.rev.slice().reverse().map(r => `<div class="cp-past"><b class="small">${fmtD(r.t)}</b>${r.a.map((a, i) => a ? `<p class="tiny"><span class="muted">${esc(COMPASS.review[i])}</span> ${esc(a)}</p>` : '').join('')}</div>`).join('')}</details>` : ''}</section>
  <section class="card"><h3>🏁 Finished</h3><p class="small muted">One line each time you finish something real: a chapter mastered, a case, a project done.</p>
    <div class="row" style="margin-top:6px"><input id="cpfin" class="cp-in" placeholder="e.g. SGOP ch. 4 quiz 85%"><button class="btn sm" data-act="cpadd" data-w="fin">Add</button></div>
    ${C.fin.slice(-8).reverse().map(f => `<div class="cp-item"><span class="small">${esc(f.x)}</span><span class="tiny muted">${fmtD(f.t)}</span><button class="btn ghost small" data-act="cpdel" data-w="fin" data-t="${f.t}">✕</button></div>`).join('')}</section>
  <section class="card"><h3>🅿 Parking lot</h3><p class="small muted">New idea? Park it here instead of starting it. You'll look at it again in the next 90-day review.</p>
    <div class="row" style="margin-top:6px"><input id="cppark" class="cp-in" placeholder="e.g. new app idea"><button class="btn sm" data-act="cpadd" data-w="park">Park</button></div>
    ${C.park.map(f => `<div class="cp-item"><span class="small">${esc(f.x)}</span><span class="tiny muted">${fmtD(f.t)}</span><button class="btn ghost small" data-act="cpdel" data-w="park" data-t="${f.t}">✕</button></div>`).join('')}</section>`;
}

function viewParty() {
  const me = P, local = Object.values(DB.players), cp = P.cloud ? Cloud.party : null;
  if (P.cloud && !cp) Cloud.pull(true).then(() => { if (TAB === 'party') render(); });
  const online = !P.cloud ? `<section class="card"><h2>🌐 Online party</h2><p class="small">Play together across phones. Start a party and send the code to your spouse — she installs Life Quest on her phone, makes her character, then joins with the code. Stats, levels, party quests and cheers stay in sync.</p>
      <div class="row"><button class="btn" data-act="pcreate">Start a party</button></div>
      <div class="row"><input id="pjoin" value="${esc(sessionStorage.getItem('lq.join') || '')}" placeholder="Party code (6 letters)" maxlength="6" style="text-transform:uppercase"><button class="btn ghost" data-act="pjoin">Join</button></div>${Cloud.err ? `<p class="tiny warn">${esc(Cloud.err)}</p>` : ''}</section>`
    : `<section class="card"><h2>🌐 Party ${esc(P.cloud.code)}</h2>
      <div class="row"><button class="btn small" data-act="pinvite">Invite (share code)</button><button class="btn ghost small" data-act="prefresh">Refresh</button></div>
      ${cp ? `<div class="party">${cp.members.map(m => partyCard(m.id === P.cloud.member ? cardOf(P) : Object.assign({ sv: {}, lv: 1, cls: '', hue: 42, streak: 0, quests: 0 }, m.card, { t: new Date(m.at).getTime() }), m.id === P.cloud.member, null, false, m.id)).join('')}</div>` : '<p class="small muted">Loading party…</p>'}
      ${Cloud.err ? `<p class="tiny warn">Offline or error: ${esc(Cloud.err)}</p>` : ''}</section>
      ${cp ? holdChallenge(cp) : ''}
      <section class="card"><h2>🤝 Shared party quests</h2><p class="tiny muted">Anyone in the party can tick steps. When every step is done, each member gets +60 CHA +20 WIS +40 G.</p>
      ${cp ? cp.quests.map(q => `<div class="pq ${q.completed ? 'done' : ''}"><b>${q.completed ? '✓ ' : ''}${esc(q.title)}</b>${q.steps.map((s, i) => `<label class="step"><input type="checkbox" data-act="pstep" data-q="${q.id}" data-i="${i}" ${q.done[i] ? 'checked' : ''}> <span>${esc(s)}</span></label>`).join('')}<button class="x small" data-act="pdel" data-q="${q.id}">Remove</button></div>`).join('') || '<p class="small muted">No shared quests yet.</p>' : ''}
      <button class="btn small" data-act="padd">+ New party quest</button></section>
      <section class="card"><h2>📣 Party feed</h2>${cp ? cp.events.map(e => `<div class="feed"><span class="tiny muted">${new Date(e.at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</span><span>${esc(e.text)}</span></div>`).join('') : ''}</section>`;
  return online + `<section class="card"><h2>Heroes on this phone</h2><p class="small muted">Several people can play on one phone — switch character below.</p>
    <div class="party">${local.map(p => partyCard(cardOf(p), p.id === me.id, p.id)).join('')}${DB.cards.map(c => partyCard(c, false, null, true)).join('')}</div>
    <div class="row"><button class="btn" data-act="newplayer">+ Add a player on this phone</button></div>
    <details class="tiny muted"><summary>Offline party cards (no internet)</summary><div class="row"><button class="btn ghost small" data-act="sharecode">Share my party card</button><button class="btn ghost small" data-act="importcode">Add a card</button></div></details></section>
  <section class="card"><h2>Hearth & Home quests</h2>${allQuests().filter(q => q.line === 'family').map(q => questRow(q, stats())).join('')}</section>
  <section class="card"><h2>Leaderboard (this week)</h2>${leaderboard()}</section>`;
}
function cardOf(p) {
  const keep = P; P = p; const sv = stats(), c = { id: p.id, name: p.name, lv: level(), cls: heroClass(sv), sv, title: p.title || '', hue: p.hue, gold: p.gold, streak: p.streak.cur, quests: allQuests().filter(q => qs(q.id).status === 'done').length, wk: weekXp(p), hold: p === P ? holdSec(0) : 0, holdPrev: p === P ? holdSec(1) : 0, holdWk: weekKey(), t: Date.now() }; P = keep; return c;
}
function holdSec(off) { // isometric hold seconds logged in The 8 this week (off = 0) or last week (off = 1)
  const s = readJSON('the8.state.v1'); if (!s || !s.sessions) return 0;
  const a = new Date(addDays(weekKey(), -7 * off) + 'T00:00').getTime(), b = a + 7 * 864e5; let t = 0;
  s.sessions.forEach(x => { if (x.start >= a && x.start < b) (x.ex || []).forEach(e => e.sets.forEach(st => { t += st.s || 0; })); });
  return t;
}
function holdChallenge(cp) {
  const rows = cp.members.map(m => { const c = m.id === P.cloud.member ? cardOf(P) : (m.card || {}); const cur = c.holdWk === weekKey(); return { id: m.id, name: c.name || m.name || 'Hero', me: m.id === P.cloud.member, now: cur ? c.hold || 0 : 0, prev: cur ? c.holdPrev || 0 : (c.holdWk === addDays(weekKey(), -7) ? c.hold || 0 : 0) }; });
  if (rows.length < 2) return '';
  const top = Math.max(...rows.map(r => r.now), 1), lastTop = Math.max(...rows.map(r => r.prev)), lastWin = rows.filter(r => r.prev === lastTop && lastTop > 0);
  const mine = rows.find(r => r.me), lw = addDays(weekKey(), -7), canClaim = mine && lastWin.some(r => r.me) && !(P.holdWon || {})[lw];
  return `<section class="card"><h2>⏱ Weekly hold challenge</h2><p class="tiny muted">Total seconds of isometric holds logged in The 8 this week (Mon–Sun). Winner gets +20 STR +10 CHA.</p>
   ${rows.sort((x, y) => y.now - x.now).map((r, i) => `<div class="hc"><span>${i === 0 && r.now ? '👑' : '·'} <b>${esc(r.name)}</b>${r.me ? ' (you)' : ''}</span><div class="hcbar"><i style="width:${r.now / top * 100}%"></i></div><span class="small">${Math.floor(r.now / 60)}:${String(r.now % 60).padStart(2, '0')}</span></div>`).join('')}
   ${lastWin.length ? `<p class="tiny muted" style="margin-top:6px">Last week: ${lastWin.map(r => esc(r.name)).join(' & ')} won with ${Math.round(lastTop / 60)} min.</p>` : ''}
   ${canClaim ? `<button class="btn small" data-act="holdclaim" data-w="${lw}">🏆 Claim last week’s win</button>` : ''}</section>`;
}
function weekXp(p) { const since = new Date(weekKey() + 'T00:00').getTime(); return p.log.filter(x => x.t >= since && x.a !== 'rust').reduce((a, x) => a + Object.values(x.xp || {}).reduce((b, v) => b + Math.max(0, v), 0), 0); }
function partyCard(c, me, pid, remote, cid) {
  c.sv = Object.assign(Object.fromEntries(ORDER.map(k => [k, 0])), c.sv || {});
  return `<div class="pcard ${me ? 'me' : ''}">${avatarSVG(c.sv, c.lv, c.hue, 64)}<div><b>${esc(c.name)}</b>${me ? ' <span class="chip tiny">you</span>' : ''}<div class="tiny">Lv ${c.lv} ${esc(c.cls)}</div><div class="tiny muted">${esc(c.title)}</div>
   <div class="tiny">${ORDER.map(s => `<span style="color:${ST[s].c}">${s} ${c.sv[s]}</span>`).join(' ')}</div>
   <div class="tiny muted">🔥${c.streak} · ✓${c.quests} quests${remote ? ' · card from ' + new Date(c.t).toLocaleDateString() : ''}</div>
   ${pid && !me ? `<button class="btn small" data-act="switch" data-p="${pid}">Play as ${esc(c.name)}</button>` : ''}${remote ? `<button class="btn ghost small" data-act="dropcard" data-id="${c.id}">Remove</button>` : ''}${cid && !me ? `<button class="btn ghost small" data-act="cheer" data-n="${esc(c.name)}">🎉 Cheer</button>` : ''}</div></div>`;
}
function leaderboard() {
  const seen = new Set(Object.values(DB.players).map(p => p.cloud && p.cloud.member).filter(Boolean)), cm = P.cloud && Cloud.party ? Cloud.party.members.filter(m => !seen.has(m.id)).map(m => ({ n: m.name + ' 🌐', x: (m.card && m.card.wk) || 0 })) : [];
  const rows = Object.values(DB.players).map(p => ({ n: p.name, x: weekXp(p) })).concat(cm, DB.cards.map(c => ({ n: c.name + ' (card)', x: c.wk || 0 }))).sort((a, b) => b.x - a.x);
  return rows.map((r, i) => `<div class="feed"><b>${['🥇', '🥈', '🥉'][i] || i + 1}</b><span>${esc(r.n)}</span><b>${fmt(r.x)} XP</b></div>`).join('');
}

/* ---------- WORK: duty schedule, OR log, places + location check-ins ---------- */
const PLACE_TYPES = {
  hospital: { n: 'Hospital', ic: '🏥', stat: 'WIS', xph: 0, gph: 0, r: 150 },
  study: { n: 'Study spot / library', ic: '📚', stat: 'INT', xph: 10, gph: 0, r: 80 },
  gym: { n: 'Gym / training rig', ic: '🏋', stat: 'STR', xph: 12, gph: 0, r: 80 },
  sport: { n: 'Court / field / track', ic: '🏃', stat: 'AGI', xph: 12, gph: 0, r: 120 },
  music: { n: 'Music room / studio', ic: '🎹', stat: 'DEX', xph: 10, gph: 0, r: 60 },
  family: { n: 'Family place / outing', ic: '👨‍👩‍👧', stat: 'CHA', xph: 8, gph: 0, r: 150 },
  clinic: { n: 'Clinic (paid work)', ic: '🩺', stat: 'CHA', xph: 3, gph: 8, r: 80 },
  other: { n: 'Other', ic: '📍', stat: 'WIS', xph: 4, gph: 0, r: 100 },
};
const SHIFTS = {
  '24': { n: '24-hour duty', s: '09:00', hrs: 24 },
  day: { n: 'Day shift', s: '08:00', hrs: 9 },
  night: { n: 'Night shift', s: '17:00', hrs: 15 },
  oncall: { n: 'On call from home', s: '08:00', hrs: 24, gm: 0.4 },
  custom: { n: 'Custom hours', s: '08:00', hrs: 12 },
};
const DUTY_GPH = 6; // Gold per duty hour (24 h = 144 G)
const OPS = [
  ['Cesarean section (primary)', 'major'], ['Cesarean section (repeat)', 'major'], ['CS + BTL', 'major'], ['Total abdominal hysterectomy (TAH)', 'major'], ['TAH-BSO', 'major'],
  ['Myomectomy', 'major'], ['Ovarian cystectomy / oophorectomy', 'major'], ['Salpingectomy (ectopic)', 'major'], ['Staging laparotomy / debulking', 'onco'], ['Radical hysterectomy', 'onco'],
  ['Vaginal hysterectomy', 'major'], ['Colporrhaphy / pelvic floor repair', 'major'], ['Cervical cerclage', 'minor'], ['BTL (interval)', 'minor'], ['D&C / D&E', 'minor'],
  ['Hysteroscopy', 'minor'], ['LEEP / cone biopsy', 'minor'], ['Perineal repair', 'minor'], ['Diagnostic laparoscopy', 'lap'], ['Laparoscopic cystectomy', 'lap'],
  ['Laparoscopic salpingectomy', 'lap'], ['Total laparoscopic hysterectomy (TLH)', 'lap'], ['LAVH', 'lap'], ['Other', 'major'],
];
// points per hour of operating, by category
const OP_RATE = { major: { DEX: 12, WIS: 3, g: 40 }, minor: { DEX: 10, WIS: 2, g: 30 }, lap: { DEX: 15, AGI: 2, WIS: 3, g: 45 }, onco: { DEX: 14, INT: 4, WIS: 4, g: 50 } };
const WK = { ym: dkey().slice(0, 7), sel: null, pos: null, map: null, pick: null, sub: 'duty' };
function initWork() {
  P.places = P.places || (P.world === 'jj' ? [
    { id: 'gmph', n: 'Garcia Memorial Provincial Hospital', type: 'hospital', r: 150 },
    { id: 'ace', n: 'ACE Medical Center Bohol', type: 'hospital', r: 150 },
  ] : []);
  P.duty = P.duty || {}; P.ops = P.ops || []; P.checkins = P.checkins || [];
}
const placeById = id => (P.places || []).find(p => p.id === id);
const hospitals = () => P.places.filter(p => p.type === 'hospital');
const HCOL = ['#3e9bff', '#e5484d', '#46c46b', '#d65db1', '#f08c2e', '#2fd3c0', '#9d7bff', '#f2c94c'];
const hColor = id => HCOL[Math.max(0, hospitals().findIndex(h => h.id === id)) % HCOL.length];
const short = n => { const w = (n || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean); if (!w.length) return '?'; if (/^[A-Z0-9]{2,5}$/.test(w[0])) return w[0]; return w.filter(x => !/^(of|the|de|and)$/i.test(x)).map(x => x[0].toUpperCase()).join('').slice(0, 5); };
const at = (k, hm) => new Date(k + 'T' + (hm || '00:00') + ':00').getTime();
function dutySpan(k, e) { const s = at(k, e.s); return [s, s + e.hrs * 3.6e6]; }
function opSpan(o) { const s = at(o.d, o.s); let e = at(o.d, o.e); if (e <= s) e += 864e5; return [s, e]; }
const hrsOf = (s, e) => { if (!s || !e) return 0; let a = at('2000-01-01', s), b = at('2000-01-01', e); if (b <= a) b += 864e5; return Math.round((b - a) / 36e5 * 100) / 100; };
function verifiedAt(placeId, s, e) {
  const need = Math.min(3.6e6, (e - s) * 0.25);
  return P.checkins.some(c => c.place === placeId && Math.min(e, c.end || c.last || Date.now()) - Math.max(s, c.start) >= need);
}
function opReward(o) { const r = OP_RATE[(OPS.find(x => x[0] === o.type) || [0, 'major'])[1]] || OP_RATE.major; const xp = {}; for (const [k, v] of Object.entries(r)) if (k !== 'g') xp[k] = Math.round(v * o.hrs); return { xp, g: Math.round(r.g * o.hrs) }; }
function dutyReward(e) { const sh = SHIFTS[e.sh] || SHIFTS.custom; return { xp: { WIS: Math.round(e.hrs * 0.5) }, g: Math.round(e.hrs * DUTY_GPH * (sh.gm || 1)) }; }
/* pay finished shifts and operations (verified by a check-in at the same hospital → +25% Gold, +5 LUK) */
function payWork() {
  initWork(); const now = Date.now(); let n = 0;
  const active = P.checkins.find(c => !c.end);
  for (const [k, e] of Object.entries(P.duty)) {
    if (e.paid) continue; const [s, end] = dutySpan(k, e); if (end > now) continue;
    if (active && active.place === e.h && active.start < end) continue; // wait for check-out
    if (e.h && verifiedAt(e.h, s, end)) { payDuty(k, e, 'gps'); n++; } else e.need = 1;
  }
  for (const o of P.ops) {
    if (o.paid) continue; const [s, end] = opSpan(o); if (end > now) continue;
    if (active && active.place === o.h && active.start < end) continue;
    if (o.h && verifiedAt(o.h, s, end)) { payOp(o, 'gps'); n++; } else o.need = 1;
  }
  for (const k of Object.keys(P.duty)) P.shield[k] = P.shield[k] || 'duty';
  return n;
}
/* mirror duty days into The 8's calendar so its recovery rules follow the same schedule */
function syncThe8Cal(k, on) {
  if (!P.linkThe8) return; const s = the8(); if (!s) return;
  s.cal = s.cal || {}; if (on) s.cal[k] = 'duty'; else if (s.cal[k] === 'duty') delete s.cal[k];
  s.updatedAt = Date.now(); P.imported.d['cal' + k] = 1;
  try { localStorage.setItem(T8, JSON.stringify(s)); } catch (e) { }
}

function needList(kind) {
  const items = kind === 'duty' ? Object.entries(P.duty).filter(([, e]) => e.need && !e.paid).sort() : P.ops.filter(o => o.need && !o.paid);
  if (!items.length) return '';
  return `<section class="card needp"><h2>! Needs proof (${items.length})</h2>${kind === 'duty' ? items.map(([k, e]) => `<div class="feed"><span>${new Date(k + 'T12:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ${esc(placeById(e.h)?.n || '')} · ${e.hrs} h</span><button class="btn small" data-act="needproof" data-k="${k}">Prove</button></div>`).join('')
    : items.map(o => `<div class="feed"><span>${esc(o.type)} · ${o.d}</span><button class="btn small" data-act="needproof" data-id="${o.id}">Prove</button></div>`).join('')}</section>`;
}
/* geolocation */
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('This phone does not share location'));
    navigator.geolocation.getCurrentPosition(p => { WK.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), t: Date.now() }; res(WK.pos); },
      e => rej(new Error(e.code === 1 ? 'Location permission is off — allow it in Settings → Privacy → Location Services → Safari Websites' : 'Could not get your location')), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  });
}
function distM(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function placeAt(pos) {
  let best = null;
  for (const p of P.places) if (p.lat != null) { const d = distM(pos, p); if (d <= (p.r || 100) + Math.min(pos.acc || 0, 100) && (!best || d < best.d)) best = { p, d }; }
  return best;
}
async function whereAmI() {
  toast('Finding your location…');
  try {
    const pos = await getPos(), hit = placeAt(pos), act = P.checkins.find(c => !c.end);
    if (WK.map) { WK.map.setView([pos.lat, pos.lng], 16); drawMap(); }
    sheet(`<h2>📍 You are here</h2><p class="small">±${pos.acc} m · ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}</p>
      ${act ? `<p class="small">Checked in at <b>${esc(placeById(act.place)?.n)}</b> since ${new Date(act.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.</p>` : ''}
      ${hit ? `<p class="small">You’re at <b>${PLACE_TYPES[hit.p.type]?.ic || '📍'} ${esc(hit.p.n)}</b> (${Math.round(hit.d)} m from its pin).</p>
         ${act && act.place === hit.p.id ? `<button class="btn" data-act="checkout">Check out</button>` : `<button class="btn" data-act="checkin" data-p="${hit.p.id}">Check in here</button>`}`
        : `<p class="small muted">You’re not at a saved place.</p><button class="btn" data-act="newplace" data-here="1">Save this spot as a place</button>${act ? '<button class="btn ghost" data-act="checkout">Check out</button>' : ''}`}
      ${pos.acc > 150 ? `<p class="tiny warn">Location is rough (±${pos.acc} m). Step outside or turn on Wi-Fi for a better fix.</p>` : ''}`);
  } catch (e) { toast(esc(e.message)); }
}
async function checkIn(pid) {
  const pl = placeById(pid); if (!pl) return;
  try {
    const pos = await getPos(); const d = pl.lat != null ? distM(pos, pl) : Infinity;
    if (d > (pl.r || 100) + Math.min(pos.acc, 100)) return toast(`You’re ${d === Infinity ? 'not near it — this place has no pin yet' : Math.round(d) + ' m away'}. Check-in needs you to be there.`);
    const open = P.checkins.find(c => !c.end); if (open) await checkOut(true);
    P.checkins.push({ id: uid('c'), place: pid, start: Date.now(), last: Date.now(), lat: pos.lat, lng: pos.lng });
    save(); closeSheet(); render(); say('quest_accept'); toast(`Checked in at ${esc(pl.n)}. Keep Life Quest open now and then — it re-checks your location.`);
  } catch (e) { toast(esc(e.message)); }
}
async function checkOut(quiet, outside) {
  const c = P.checkins.find(x => !x.end); if (!c) return;
  const pl = placeById(c.place);
  let end = c.last;
  if (!outside) { try { const pos = await getPos(); const d = distM(pos, pl); if (d <= (pl.r || 100) + Math.min(pos.acc, 100)) end = Date.now(); } catch (e) { } }
  c.end = end; c.hrs = Math.round(clamp((end - c.start) / 3.6e6, 0, 26) * 100) / 100;
  // place reward
  const t = PLACE_TYPES[pl.type] || PLACE_TYPES.other, stat = pl.stat || t.stat, xph = pl.xph != null ? pl.xph : t.xph, gph = pl.gph != null ? pl.gph : t.gph;
  const xp = xph ? { [stat]: Math.round(xph * c.hrs) } : {}, g = Math.round((gph || 0) * c.hrs);
  // place-linked quests collect the hours
  const linked = allQuests().filter(q => qs(q.id).place === c.place && qs(q.id).status !== 'done');
  linked.forEach(q => { const st = qs(q.id); st.phDone = Math.round(((st.phDone || 0) + c.hrs) * 100) / 100; if (q.boss) return; xp[lines().find(l => l.id === q.line)?.stat || 'WIS'] = (xp[lines().find(l => l.id === q.line)?.stat || 'WIS'] || 0) + Math.round(5 * c.hrs); });
  gain(xp, { a: 'place', n: `📍 ${pl.n} · ${c.hrs} h${end === c.last && end !== c.end ? '' : ''}`, g, place: pl.id, hrs: c.hrs });
  save(); if (!quiet) { closeSheet(); render(); toast(`Checked out of ${esc(pl.n)} — ${c.hrs} h${Object.keys(xp).length || g ? ': ' + Object.entries(xp).map(([s, v]) => `+${v} ${s}`).join(' ') + (g ? ` +${g} G` : '') : ''}${linked.length ? ` · ${c.hrs} h toward ${linked.length} quest${linked.length > 1 ? 's' : ''}` : ''}`); }
}
/* while a check-in is open and the app is visible, re-check every 5 minutes; leaving the area checks you out at the last time you were seen there */
async function watchCheckin() {
  const c = P && P.checkins && P.checkins.find(x => !x.end); if (!c || document.hidden) return;
  if (Date.now() - c.start > 26 * 3.6e6) { await checkOut(false, true); return; }
  try { const pos = await getPos(), pl = placeById(c.place), d = distM(pos, pl); if (d <= (pl.r || 100) + Math.min(pos.acc, 100)) { c.last = Date.now(); save(); } else if (d > (pl.r || 100) + 300) { await checkOut(false, true); toast(`You left ${esc(pl.n)} — checked out automatically`); } } catch (e) { }
}

function viewWork() {
  initWork(); const sub = WK.sub, act = P.checkins.find(c => !c.end);
  const tabs = `<div class="seg">${[['duty', '🗓 Duty'], ['or', '🔪 OR'], ['map', '🗺 Map']].map(([k, n]) => `<button class="${sub === k ? 'on' : ''}" data-act="wsub" data-s="${k}">${n}</button>`).join('')}</div>`;
  const banner = act ? `<section class="card checkin-on"><b>📍 Checked in: ${esc(placeById(act.place)?.n)}</b><span class="tiny muted">since ${new Date(act.start).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${((Date.now() - act.start) / 3.6e6).toFixed(1)} h · last seen there ${new Date(act.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><div class="row"><button class="btn small" data-act="checkout">Check out</button><button class="btn ghost small" data-act="whereami">Re-check location</button></div></section>` : '';
  return banner + tabs + (sub === 'duty' ? viewDuty() : sub === 'or' ? viewOR() : viewMap());
}
function viewDuty() {
  const [y, m] = WK.ym.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const cells = []; for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`, e = P.duty[k], sel = WK.sel && WK.sel.has(k);
    cells.push(`<button class="cal ${k === dkey() ? 'today' : ''} ${sel ? 'sel' : ''} ${e ? 'duty' : ''}" data-act="calday" data-k="${k}" style="${e ? `--hc:${hColor(e.h)}` : ''}"><b>${d}</b>${e ? `<i>${esc(short(placeById(e.h)?.n))}</i><small>${e.sh === '24' ? '24h' : e.sh === 'oncall' ? 'call' : e.hrs + 'h'}${e.paid ? ' ✓' : e.need ? ' !' : ''}</small>` : ''}</button>`);
  }
  const mine = Object.entries(P.duty).filter(([k]) => k.startsWith(WK.ym));
  const hrs = mine.reduce((a, [, e]) => a + e.hrs, 0), gold = mine.reduce((a, [, e]) => a + dutyReward(e).g, 0), earned = P.log.filter(x => x.a === 'duty' && dkey(new Date(x.t)).startsWith(WK.ym)).reduce((a, x) => a + (x.g || 0), 0);
  const byH = {}; mine.forEach(([, e]) => { byH[e.h] = byH[e.h] || { d: 0, h: 0 }; byH[e.h].d++; byH[e.h].h += e.hrs; });
  return `<section class="card"><div class="mhead"><button class="x" data-act="mon" data-d="-1">‹</button><h2>${seasonName(new Date(y, m - 1, 15))}</h2><button class="x" data-act="mon" data-d="1">›</button></div>
    <div class="calgrid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="dow">${d}</span>`).join('')}${cells.join('')}</div>
    <div class="row">${WK.sel ? `<button class="btn small" data-act="selset" ${WK.sel.size ? '' : 'disabled'}>Set ${WK.sel.size} day${WK.sel.size === 1 ? '' : 's'}…</button><button class="btn ghost small" data-act="selclear" ${WK.sel.size ? '' : 'disabled'}>Clear them</button><button class="btn ghost small" data-act="seloff">Done</button>` : `<button class="btn small" data-act="selon">Select several days</button>`}</div>
    ${needList('duty')}<p class="tiny muted">Tap a day to set the hospital and shift. ✓ = paid · ! = needs proof. A GPS check-in at that hospital during the shift pays automatically (+25% Gold, +5 LUK); otherwise add a photo or a witness. Duty days also shield your stats from rust${P.linkThe8 ? ' and are copied to The 8’s calendar' : ''}.</p></section>
  <section class="card"><h2>This month</h2><p class="small"><b>${mine.length}</b> duty days · <b>${fmt(hrs)}</b> h · ${fmt(earned)} of ${fmt(gold)} Gold paid so far</p>
    ${Object.entries(byH).map(([h, v]) => `<div class="feed"><span class="dot" style="background:${hColor(h)}"></span><span>${esc(placeById(h)?.n || 'No hospital set')}</span><b>${v.d} d · ${fmt(v.h)} h</b></div>`).join('')}
    <p class="tiny muted">Pay: ${DUTY_GPH} Gold per duty hour (24 h = ${24 * DUTY_GPH} G) + ½ WIS per hour, paid when the shift ends. On-call from home pays 40%.</p></section>
  <section class="card"><h2>🏥 Hospitals</h2>${hospitals().map(h => `<button class="act" data-act="place" data-p="${h.id}"><span><span class="dot" style="background:${hColor(h.id)}"></span> ${esc(h.n)}</span><span class="tiny muted">${h.lat != null ? '📍 pinned' : 'no map pin yet'}</span></button>`).join('')}
    <button class="btn ghost small" data-act="newplace" data-type="hospital">+ Add a hospital</button></section>`;
}
function daySheet(keys) {
  const one = keys.length === 1, e = one ? P.duty[keys[0]] : null, sh = e ? e.sh : '24', hs = hospitals();
  sheet(`<h2>${one ? new Date(keys[0] + 'T12:00').toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' }) : keys.length + ' days'}</h2>
   ${hs.length ? '' : '<p class="small warn">Add a hospital first (Work → Duty → Hospitals).</p>'}
   <label class="small">Hospital<select id="dt-h">${hs.map(h => `<option value="${h.id}" ${e && e.h === h.id ? 'selected' : ''}>${esc(h.n)}</option>`).join('')}</select></label>
   <label class="small">Shift<select id="dt-sh" data-act="shiftpick">${Object.entries(SHIFTS).map(([k, v]) => `<option value="${k}" ${sh === k ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
   <div class="grid2"><label class="small">Starts<input type="time" id="dt-s" value="${e ? e.s : SHIFTS[sh].s}"></label><label class="small">Hours<input type="number" id="dt-hrs" step="0.5" min="1" max="96" value="${e ? e.hrs : SHIFTS[sh].hrs}"></label></div>
   <label class="small">Note<input id="dt-note" value="${esc(e ? e.note || '' : '')}" placeholder="e.g. OB admitting, ward"></label>
   <p class="tiny muted" id="dt-prev"></p>
   <button class="btn" data-act="dutysave" data-k="${keys.join(',')}" ${hs.length ? '' : 'disabled'}>Save</button>${e || !one ? `<button class="btn ghost danger" data-act="dutydel" data-k="${keys.join(',')}">Remove duty</button>` : ''}
   ${e && e.paid ? '<p class="tiny muted">Already paid — changing it re-pays the difference.</p>' : ''}`);
  const prev = () => { const h = +$('#dt-hrs').value || 0, g = Math.round(h * DUTY_GPH * (SHIFTS[$('#dt-sh').value].gm || 1)); $('#dt-prev').textContent = `= ${h} h → ${g} Gold + ${Math.round(h * 0.5)} WIS (+25% if you check in there)`; };
  $('#dt-hrs').oninput = prev; $('#dt-sh').onchange = () => { const v = SHIFTS[$('#dt-sh').value]; $('#dt-s').value = v.s; $('#dt-hrs').value = v.hrs; prev(); }; prev();
}
function saveDuty(keys) {
  const h = $('#dt-h').value, sh = $('#dt-sh').value, s = $('#dt-s').value || '08:00', hrs = clamp(+$('#dt-hrs').value || 24, 0.5, 96), note = $('#dt-note').value;
  for (const k of keys) { const old = P.duty[k]; if (old && old.paid) unpay('duty', k); P.duty[k] = { h, sh, s, hrs, note }; P.shield[k] = 'duty'; syncThe8Cal(k, true); }
  WK.sel = null; closeSheet(); save(); render(); toast(`Saved ${keys.length} duty day${keys.length > 1 ? 's' : ''}`);
}
function unpay(kind, key) { // reverse an earlier payment when an entry is edited or removed
  const L = P.log.filter(x => x.a === kind && (kind === 'duty' ? x.day === key || dkey(new Date(x.t)) === key : x.opid === key));
  const x = kind === 'duty' ? P.log.slice().reverse().find(l => l.a === 'duty' && l.day === key) : P.log.find(l => l.a === 'op' && l.opid === key);
  if (!x) return; for (const [s, v] of Object.entries(x.xp || {})) P.xp[s] = Math.max(0, P.xp[s] - v); if (x.g) { P.gold -= x.g; P.goldEarned -= x.g; } P.log = P.log.filter(l => l !== x);
}
function viewOR() {
  const mine = P.ops.filter(o => o.d.startsWith(WK.ym)).sort((a, b) => a.d + a.s < b.d + b.s ? 1 : -1), hrs = mine.reduce((a, o) => a + o.hrs, 0);
  const byT = {}; mine.forEach(o => { byT[o.type] = (byT[o.type] || 0) + 1; });
  const up = P.ops.filter(o => opSpan(o)[1] > Date.now()).sort((a, b) => a.d + a.s > b.d + b.s ? 1 : -1);
  return `<section class="card"><div class="mhead"><button class="x" data-act="mon" data-d="-1">‹</button><h2>OR · ${seasonName(new Date(WK.ym + '-15'))}</h2><button class="x" data-act="mon" data-d="1">›</button></div>
    <p class="small"><b>${mine.length}</b> operations · <b>${fmt(hrs * 10) / 10}</b> h · ${fmt(mine.reduce((a, o) => a + opReward(o).g, 0))} Gold</p>
    ${Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="chip">${esc(t)} ×${n}</span>`).join('')}
    <div class="row"><button class="btn" data-act="opnew">+ Add operation</button></div></section>
  ${needList('op')}
  ${up.length ? `<section class="card"><h2>Upcoming</h2>${up.map(opRow).join('')}</section>` : ''}
  <section class="card"><h2>Log</h2>${mine.filter(o => !up.includes(o)).map(opRow).join('') || '<p class="small muted">No operations this month yet.</p>'}
   <p class="tiny muted">Per operating hour — major: 12 DEX + 3 WIS + 40 G · minor: 10 DEX + 2 WIS + 30 G · laparoscopic: 15 DEX + 2 AGI + 3 WIS + 45 G · oncologic: 14 DEX + 4 INT + 4 WIS + 50 G. Paid when the end time passes if you were checked in at that hospital (+25% Gold); otherwise add a photo (e.g. OR schedule/logbook) or a witness.</p></section>`;
}
function opRow(o) { const r = opReward(o); return `<button class="qrow" data-act="opedit" data-id="${o.id}"><span class="qic" style="color:${hColor(o.h)}">🔪</span><span class="qt"><b>${esc(o.type)}</b><span class="tiny muted">${new Date(o.d + 'T12:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ${o.s}–${o.e} · ${o.hrs} h · ${esc(placeById(o.h)?.n || '')}${o.paid ? ' · ✓ ' + proofLabel(o.ver) : o.need ? ' · ! needs proof' : ''}</span></span><span class="tiny">${Object.entries(r.xp).map(([s, v]) => `<b style="color:${ST[s].c}">+${v}${s}</b>`).join(' ')} <b class="gold">+${r.g}G</b></span></button>`; }
function opSheet(id) {
  const o = id ? P.ops.find(x => x.id === id) : { d: dkey(), h: (hospitals().find(h => h.id !== 'gmph') || hospitals()[0] || {}).id, type: OPS[0][0], s: '', e: '' };
  sheet(`<h2>${id ? 'Edit operation' : 'Add operation'}</h2>
   <label class="small">Date<input type="date" id="op-d" value="${o.d}"></label>
   <label class="small">Hospital<select id="op-h">${hospitals().map(h => `<option value="${h.id}" ${o.h === h.id ? 'selected' : ''}>${esc(h.n)}</option>`).join('')}</select></label>
   <label class="small">Operation<select id="op-t">${OPS.map(([n, c]) => `<option ${o.type === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}${o.type && !OPS.find(x => x[0] === o.type) ? `<option selected>${esc(o.type)}</option>` : ''}</select></label>
   <label class="small" id="op-other-l" style="display:none">Name the operation<input id="op-other" value=""></label>
   <div class="grid2"><label class="small">Start<input type="time" id="op-s" value="${o.s}"></label><label class="small">End<input type="time" id="op-e" value="${o.e}"></label></div>
   <div class="opcalc" id="op-calc">Enter start and end</div>
   <label class="small">Note<input id="op-note" value="${esc(o.note || '')}" placeholder="Role (surgeon/assist), findings, EBL…"></label>
   <button class="btn" data-act="opsave" data-id="${id || ''}">Save</button>${id ? `<button class="btn ghost danger" data-act="opdel" data-id="${id}">Delete</button>` : ''}`);
  const calc = () => {
    const s = $('#op-s').value, e = $('#op-e').value, h = hrsOf(s, e), t = $('#op-t').value; $('#op-other-l').style.display = t === 'Other' ? 'block' : 'none';
    if (!h) { $('#op-calc').textContent = 'Enter start and end'; return; }
    const r = opReward({ type: t, hrs: h }), hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    $('#op-calc').innerHTML = `<b>${hh} h ${mm} min</b>${at('2000-01-01', e) <= at('2000-01-01', s) ? ' <span class="tiny muted">(past midnight)</span>' : ''}<br>${Object.entries(r.xp).map(([k, v]) => `<b style="color:${ST[k].c}">+${v} ${k}</b>`).join(' ')} <b class="gold">+${r.g} G</b> <span class="tiny muted">(+25% G if checked in there)</span>`;
  };
  ['#op-s', '#op-e', '#op-t'].forEach(q => $(q).addEventListener('input', calc)); $('#op-t').addEventListener('change', calc); calc();
}
function saveOp(id) {
  const s = $('#op-s').value, e = $('#op-e').value, hrs = hrsOf(s, e); if (!hrs) return toast('Enter start and end times');
  let type = $('#op-t').value; if (type === 'Other' && $('#op-other').value.trim()) { type = $('#op-other').value.trim(); OPS.splice(OPS.length - 1, 0, [type, 'major']); }
  const o = id ? P.ops.find(x => x.id === id) : { id: uid('o') };
  if (id && o.paid) unpay('op', o.id);
  Object.assign(o, { d: $('#op-d').value, h: $('#op-h').value, type, s, e, hrs, note: $('#op-note').value, paid: 0, ver: 0 });
  if (!id) P.ops.push(o);
  closeSheet(); save(); render(); toast(`${type}: ${hrs} h saved`);
}
function viewMap() {
  const act = P.checkins.find(c => !c.end), recent = P.checkins.filter(c => c.end).slice(-8).reverse();
  return `<section class="card"><div class="row" style="margin:0 0 8px"><button class="btn small" data-act="whereami">📍 Where am I?</button><button class="btn ghost small" data-act="pickmode">${WK.pick ? 'Tap the map…' : '📌 Pin on map'}</button></div>
    <div class="msearch"><input id="msq" placeholder="Search a place (e.g. Tagbilaran City Hall)"><button class="btn small" data-act="msearch">Search</button></div><div id="msres"></div>
    ${WK.showMap ? `<div id="map" class="map"></div><button class="btn ghost small" data-act="maphide" style="margin-top:6px">Hide map</button>` : `<button class="mapfold" data-act="mapshow"><span>🗺️</span><b>Show map</b><span class="tiny muted">${P.places.filter(p => p.lat != null).length} pinned places</span></button>`}<p class="tiny muted">Map © OpenStreetMap contributors. Your location is only read when you tap, and while a check-in is open with the app on screen. Phones can’t track a web app in the background, so open Life Quest when you arrive and when you leave.</p></section>
  <section class="card"><h2>My places</h2>${P.places.map(p => { const t = PLACE_TYPES[p.type] || PLACE_TYPES.other, xph = p.xph != null ? p.xph : t.xph, gph = p.gph != null ? p.gph : t.gph, stat = p.stat || t.stat; const h = P.checkins.filter(c => c.place === p.id && c.end).reduce((a, c) => a + c.hrs, 0); return `<button class="act" data-act="place" data-p="${p.id}"><span>${t.ic} ${esc(p.n)}<span class="tiny muted"> · ${p.lat != null ? 'pinned' : 'no pin'} · ${fmt(h * 10) / 10} h total</span></span><span class="tiny">${xph ? `<b style="color:${ST[stat].c}">+${xph} ${stat}/h</b>` : ''}${gph ? ` <b class="gold">+${gph}G/h</b>` : ''}${!xph && !gph ? '<span class="muted">verifies duty/OR</span>' : ''}</span></button>`; }).join('')}
    <button class="btn ghost small" data-act="newplace">+ Add a place</button></section>
  <section class="card"><h2>Check-ins</h2>${recent.map(c => `<div class="feed"><span class="tiny muted">${new Date(c.start).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</span><span>${esc(placeById(c.place)?.n || '?')}</span><b>${c.hrs} h</b></div>`).join('') || '<p class="small muted">No check-ins yet.</p>'}</section>`;
}
function placeSheet(id, preset = {}) {
  const p = id ? placeById(id) : Object.assign({ n: '', type: preset.type || 'other' }, preset);
  const t = PLACE_TYPES[p.type] || PLACE_TYPES.other;
  const linked = id ? allQuests().filter(q => qs(q.id).place === id) : [];
  sheet(`<h2>${id ? esc(p.n) : 'New place'}</h2>
   <label class="small">Name<input id="pl-n" value="${esc(p.n)}" placeholder="e.g. Provincial library"></label>
   <label class="small">Kind<select id="pl-t">${Object.entries(PLACE_TYPES).map(([k, v]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${v.ic} ${v.n}</option>`).join('')}</select></label>
   <div class="grid2"><label class="small">Stat<select id="pl-st">${ORDER.map(s => `<option ${(p.stat || t.stat) === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
   <label class="small">XP per hour<input id="pl-x" type="number" value="${p.xph != null ? p.xph : t.xph}"></label>
   <label class="small">Gold per hour<input id="pl-g" type="number" value="${p.gph != null ? p.gph : t.gph}"></label>
   <label class="small">Radius (m)<input id="pl-r" type="number" value="${p.r || t.r}"></label></div>
   <p class="small">Pin: <b id="pl-pos">${p.lat != null ? `${(+p.lat).toFixed(5)}, ${(+p.lng).toFixed(5)}` : 'not set'}</b></p>
   <div class="row"><button class="btn ghost small" data-act="plhere">Use my current location</button><button class="btn ghost small" data-act="plpick">Pick on the map</button></div>
   <input type="hidden" id="pl-lat" value="${p.lat != null ? p.lat : ''}"><input type="hidden" id="pl-lng" value="${p.lng != null ? p.lng : ''}">
   ${p.type === 'hospital' ? '<p class="tiny muted">Hospitals give no XP for just being there — your duty and OR schedule pays. Checking in during a shift or operation verifies it for +25% Gold and +5 LUK.</p>' : ''}
   ${linked.length ? `<p class="small">Quests here: ${linked.map(q => `<b>${esc(q.t)}</b>`).join(', ')}</p>` : ''}
   <button class="btn" data-act="plsave" data-id="${id || ''}">Save place</button>${id ? `<button class="btn ghost" data-act="checkin" data-p="${id}">Check in</button><button class="btn ghost danger small" data-act="pldel" data-id="${id}">Delete</button>` : ''}`);
  $('#pl-t').onchange = () => { const v = PLACE_TYPES[$('#pl-t').value]; $('#pl-st').value = v.stat; $('#pl-x').value = v.xph; $('#pl-g').value = v.gph; $('#pl-r').value = v.r; };
}
function savePlace(id) {
  const n = $('#pl-n').value.trim(); if (!n) return toast('Give the place a name');
  const p = id ? placeById(id) : { id: uid('pl') };
  const lat = $('#pl-lat').value, lng = $('#pl-lng').value;
  Object.assign(p, { n, type: $('#pl-t').value, stat: $('#pl-st').value, xph: +$('#pl-x').value || 0, gph: +$('#pl-g').value || 0, r: clamp(+$('#pl-r').value || 100, 20, 2000), lat: lat === '' ? null : +lat, lng: lng === '' ? null : +lng });
  if (!id) P.places.push(p);
  if (!id && WK.qfor) { const q = WK.qfor; WK.qfor = null; qs(q).place = p.id; closeSheet(); save(); TAB = 'quests'; render(); questSheet(q); toast('Place saved and linked to the quest'); return; }
  closeSheet(); save(); render(); toast('Place saved');
}
/* map (Leaflet, loaded on demand from vendor/) */
let LF = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L); if (LF) return LF;
  LF = new Promise((res, rej) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'vendor/leaflet/leaflet.js'; s.onload = () => res(window.L); s.onerror = rej; document.head.appendChild(s); });
  return LF;
}
async function initMap() {
  const el = $('#map'); if (!el) { WK.map = null; return; }
  const L = await loadLeaflet(); if (!$('#map')) return;
  const pinned = P.places.filter(p => p.lat != null), c = WK.pos || pinned[0] || { lat: 9.65, lng: 123.95 };
  WK.map = L.map(el, { zoomControl: true, attributionControl: false }).setView([c.lat, c.lng], WK.pos || pinned.length ? 14 : 10);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'darktiles', attribution: '© OpenStreetMap contributors' }).addTo(WK.map); // free, no key; darkened with CSS to match the theme
  WK.map.on('click', ev => { if (!WK.pick) return; WK.pick = null; const ll = ev.latlng; if (WK.pickFor) { const f = WK.pickFor; WK.pickFor = null; placeSheet(f.id, Object.assign({}, f.preset, { lat: ll.lat, lng: ll.lng })); if (f.id) { $('#pl-lat').value = ll.lat; $('#pl-lng').value = ll.lng; $('#pl-pos').textContent = ll.lat.toFixed(5) + ', ' + ll.lng.toFixed(5); } } else placeSheet(null, { lat: ll.lat, lng: ll.lng }); });
  drawMap();
  if (pinned.length > 1 && !WK.pos) WK.map.fitBounds(pinned.map(p => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 15 });
}
function drawMap() {
  const L = window.L, m = WK.map; if (!L || !m) return;
  (WK.layers || []).forEach(l => m.removeLayer(l)); WK.layers = [];
  const act = P.checkins.find(c => !c.end);
  for (const p of P.places) if (p.lat != null) {
    const col = p.type === 'hospital' ? hColor(p.id) : ST[p.stat || (PLACE_TYPES[p.type] || PLACE_TYPES.other).stat].c;
    WK.layers.push(L.circle([p.lat, p.lng], { radius: p.r || 100, color: col, weight: act && act.place === p.id ? 3 : 1.5, fillOpacity: act && act.place === p.id ? 0.3 : 0.12 }).addTo(m));
    const mk = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'pin', html: `<span style="border-color:${col}">${(PLACE_TYPES[p.type] || PLACE_TYPES.other).ic}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(m);
    mk.on('click', () => placeSheet(p.id)); WK.layers.push(mk);
  }
  if (WK.pos) { WK.layers.push(L.circle([WK.pos.lat, WK.pos.lng], { radius: WK.pos.acc, color: '#3e9bff', weight: 1, fillOpacity: 0.1 }).addTo(m)); WK.layers.push(L.circleMarker([WK.pos.lat, WK.pos.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#3e9bff', fillOpacity: 1 }).addTo(m)); }
}
async function mapSearch() {
  const q = ($('#msq').value || '').trim(); if (!q) return;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=ph&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' } }).then(r => r.json());
    $('#msres').innerHTML = r.length ? r.map(x => `<button class="act" data-act="msgo" data-lat="${x.lat}" data-lng="${x.lon}" data-n="${esc(x.display_name.split(',')[0])}"><span class="small">${esc(x.display_name)}</span></button>`).join('') : '<p class="tiny muted">Nothing found.</p>';
  } catch (e) { toast('Search needs internet'); }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !P) return; const d = el.dataset;
  switch (d.act) {
    case 'wsub': WK.sub = d.s; WK.sel = null; render(); break;
    case 'mon': { const [y, m] = WK.ym.split('-').map(Number), x = new Date(y, m - 1 + +d.d, 1); WK.ym = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; render(); break; }
    case 'calday': if (WK.sel) { WK.sel.has(d.k) ? WK.sel.delete(d.k) : WK.sel.add(d.k); render(); } else daySheet([d.k]); break;
    case 'selon': WK.sel = new Set(); render(); break;
    case 'seloff': WK.sel = null; render(); break;
    case 'selset': daySheet([...WK.sel].sort()); break;
    case 'selclear': for (const k of WK.sel) { if (P.duty[k] && P.duty[k].paid) unpay('duty', k); delete P.duty[k]; if (P.shield[k] === 'duty') delete P.shield[k]; syncThe8Cal(k, false); } WK.sel = null; save(); render(); break;
    case 'dutysave': saveDuty(d.k.split(',')); break;
    case 'dutydel': for (const k of d.k.split(',')) { if (P.duty[k] && P.duty[k].paid) unpay('duty', k); delete P.duty[k]; if (P.shield[k] === 'duty') delete P.shield[k]; syncThe8Cal(k, false); } WK.sel = null; closeSheet(); save(); render(); break;
    case 'opnew': if (!hospitals().length) return toast('Add a hospital first'); opSheet(null); break;
    case 'opedit': opSheet(d.id); break;
    case 'opsave': saveOp(d.id); break;
    case 'opdel': { const o = P.ops.find(x => x.id === d.id); if (o && o.paid) unpay('op', o.id); P.ops = P.ops.filter(x => x.id !== d.id); closeSheet(); save(); render(); break; }
    case 'whereami': whereAmI(); break;
    case 'checkin': checkIn(d.p); break;
    case 'checkout': checkOut(); break;
    case 'mapshow': WK.showMap = true; render(); break;
    case 'maphide': WK.showMap = false; WK.pick = null; WK.map = null; render(); break;
    case 'pickmode': WK.showMap = true; WK.pick = !WK.pick; WK.pickFor = null; render(); if (WK.pick) toast('Tap the map where the place is'); break;
    case 'newplace': if (d.here && WK.pos) placeSheet(null, { lat: WK.pos.lat, lng: WK.pos.lng, type: d.type }); else placeSheet(null, { type: d.type || 'other' }); break;
    case 'place': placeSheet(d.p); break;
    case 'plsave': savePlace(d.id); break;
    case 'pldel': if (confirm('Delete this place?')) { P.places = P.places.filter(p => p.id !== d.id); closeSheet(); save(); render(); } break;
    case 'plhere': getPos().then(p => { $('#pl-lat').value = p.lat; $('#pl-lng').value = p.lng; $('#pl-pos').textContent = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} (±${p.acc} m)`; }).catch(er => toast(esc(er.message))); break;
    case 'plpick': { const id = $('[data-act=plsave]').dataset.id; WK.pickFor = { id: id || null, preset: { n: $('#pl-n').value, type: $('#pl-t').value } }; WK.pick = true; WK.showMap = true; closeSheet(); TAB = 'work'; WK.sub = 'map'; render(); toast('Tap the map where the place is'); break; }
    case 'msearch': mapSearch(); break;
    case 'msgo': { const lat = +d.lat, lng = +d.lng; if (WK.map) WK.map.setView([lat, lng], 17); placeSheet(null, { lat, lng, n: d.n }); break; }
  }
});
setInterval(() => { if (P) watchCheckin(); }, 5 * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && P) setTimeout(watchCheckin, 1500); });

/* ---------- PROFILE & GOALS ---------- */
const GOAL_TABS = [['edu', 'Education', '🎓', 'INT'], ['career', 'Career', '💼', 'WIS'], ['health', 'Health', '❤', 'VIT'], ['fit', 'Fitness', '💪', 'STR'], ['family', 'Family', '👨‍👩‍👧', 'CHA'], ['finance', 'Finance', '🪙', 'WIS'], ['skills', 'Skills', '🛠', 'DEX'], ['personal', 'Personal', '🌱', 'WIS']];
const SUGG_JJ = {
  edu: ['Pass the gyne-onco fellowship entrance exam (Oct 2027)', 'Finish the SGOP Treatment Handbook twice', 'Complete the AI-engineer course', 'Read one journal article or guideline update a week', 'Earn a colposcopy or ultrasound certificate'],
  career: ['Get accepted into gyne-onco fellowship (UP-PGH or JRRMMC)', 'Publish a case report or research paper', 'Present a paper or poster at the POGS convention', 'Build a referral network with Bohol physicians', 'Grow clinic hours and private patients'],
  health: ['Sleep 7+ hours on non-duty nights', 'Get a yearly check-up and labs', 'Bring my waist under half my height', 'Hit my protein target 5 days a week', 'Cut caffeine after 2 pm on non-duty days'],
  fit: ['Doing an L-sit', 'First strict pull-up, then 10 in a row', '3 workouts a week for 12 weeks', 'Build the backyard calisthenics rig', 'Run 5 km without stopping', '200 jump-rope skips without a miss'],
  family: ['A date with my spouse every week', '30 minutes of play with my child every day', 'A family trip every quarter', 'One phone-free family day a month', 'Help my spouse reach her own goals'],
  finance: ['Save a 6-month emergency fund', 'Monetize the YouTube channel', 'Start PBOG review tutoring as side income', 'Set up life/health insurance and retirement savings', 'Finish the roof renovation within budget'],
  skills: ['Play one full song on the piano', 'Intracorporeal knot under 2 minutes', 'Improve obstetric ultrasound skills', 'Speak confidently in lectures and interviews', 'Cook 10 healthy meals well'],
  personal: ['Journal 3 times a week', 'Learn the violin basics', 'Keep a regular spiritual or reflection practice', 'Read one book for fun a month', 'A screen-free hour before sleep'],
};
const SUGG_ANY = {
  edu: ['Finish a course or certificate', 'Read 12 books this year', 'Pass my next big exam', 'Learn a new language', 'Study 1 hour a day, 5 days a week'],
  career: ['Get a promotion or new role', 'Build a professional network', 'Start a side project', 'Update my CV and portfolio', 'Find a mentor'],
  health: ['Sleep 7+ hours a night', 'Get a yearly check-up', 'Drink enough water every day', 'Eat vegetables at 2 meals a day', 'Reach a healthy waist size'],
  fit: ['3 workouts a week', 'Doing an L-sit', 'First full push-up, then 20', 'Walk 8,000 steps a day', 'Run 5 km', 'Stretch 10 minutes daily'],
  family: ['Weekly family day', 'Call my parents every week', 'A trip together each quarter', 'Phone-free dinners', 'Celebrate small wins together'],
  finance: ['Save a 3–6 month emergency fund', 'Pay off a debt', 'Track every expense for a month', 'Start investing', 'Earn a side income'],
  skills: ['Learn an instrument', 'Learn to cook 10 dishes', 'Public speaking', 'Learn to code with AI', 'A creative hobby'],
  personal: ['Journal 3 times a week', 'Read for fun', 'A daily quiet time', 'Volunteer once a month', 'Less screen time'],
};
const STAGES = ['High school student', 'College student', 'Medical student', 'Post-graduate intern', 'Resident', 'Board-certified / graduate', 'Fellow-in-training', 'Consultant', 'Working professional', 'Other'];
function initProfile() {
  P.profile = P.profile || (P.world === 'jj' ? { name: 'Janus June A. Madrid, M.D.', occupation: 'OB-GYN physician and surgeon', stage: 'Board-certified / graduate', specialty: 'Obstetrics & Gynecology', workplace: 'Garcia Memorial Provincial Hospital', city: 'Baclayon, Bohol', birth: '', motto: '', wake: '05:30' } : { name: P.name, occupation: '', stage: '', specialty: '', workplace: '', city: '', birth: '', motto: '', wake: '06:00' });
  P.goalTabs = P.goalTabs || GOAL_TABS.map(([id, n, ic, st]) => ({ id, n, ic, st }));
  P.goals = P.goals || []; P.freeze = P.freeze || 0;
  if (P.world === 'jj' && !P.lsitGoal) { P.lsitGoal = 1; if (!P.goals.some(g => g.q === 'b13')) P.goals.push({ id: uid('g'), tab: 'fit', t: 'Doing an L-sit', why: 'From the “L-sit in 4 months” reel: core, hip flexors and pressing strength in one skill.', due: '2027-04', steps: ['Run the L-sit Path in The 8 (Tue & Sat)', 'Tuck L-sit 15 s', 'One-leg L-sit 10 s', 'Full L-sit 10 s'], q: 'b13' }); }
}
const ageOf = b => { if (!b) return ''; const d = new Date(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
function profileSheet() {
  const p = P.profile;
  sheet(`<h2>👤 Character profile</h2>
   <label class="small">Display name<input id="pr-dn" value="${esc(P.name)}"></label>
   <label class="small">Full name<input id="pr-name" value="${esc(p.name)}"></label>
   <div class="grid2"><label class="small">Birthday<input type="date" id="pr-birth" value="${p.birth || ''}"></label><label class="small">Age<input disabled value="${ageOf(p.birth)}"></label></div>
   <label class="small">Occupation<input id="pr-occ" value="${esc(p.occupation)}" placeholder="e.g. OB-GYN, nurse, engineer, student"></label>
   <label class="small">Stage<select id="pr-stage">${STAGES.map(s => `<option ${p.stage === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
   <label class="small">Specialty / course<input id="pr-spec" value="${esc(p.specialty)}"></label>
   <label class="small">Workplace / school<input id="pr-work" value="${esc(p.workplace)}"></label>
   <label class="small">City<input id="pr-city" value="${esc(p.city)}"></label>
   <label class="small">Motto<input id="pr-motto" value="${esc(p.motto)}" placeholder="What keeps you going?"></label>
   <button class="btn" data-act="prsave">Save profile</button>`);
}
function viewGoals() {
  const tab = WK.gtab || P.goalTabs[0]?.id, T = P.goalTabs.find(t => t.id === tab) || P.goalTabs[0];
  if (!T) return `<section class="card"><button class="btn" data-act="gtabadd">+ Add a goal tab</button></section>`;
  const mine = P.goals.filter(g => g.tab === T.id), sug = ((P.world === 'jj' ? SUGG_JJ : SUGG_ANY)[T.id] || []).filter(s => !mine.some(g => g.t === s));
  return `<div class="gtabs">${P.goalTabs.map(t => `<button class="${t.id === T.id ? 'on' : ''}" data-act="gtab" data-t="${t.id}">${t.ic} ${esc(t.n)}<i>${P.goals.filter(g => g.tab === t.id).length || ''}</i></button>`).join('')}<button data-act="gtabadd">＋</button></div>
   <section class="card"><div class="mhead"><h2>${T.ic} ${esc(T.n)} goals</h2><button class="x" data-act="gtabedit" data-t="${T.id}">✎</button></div>
    ${mine.map(g => { const q = g.q && allQuests().find(x => x.id === g.q), p = q ? progress(q) : 0, done = q && qs(q.id).status === 'done'; return `<button class="qrow ${done ? 'done' : ''}" data-act="goal" data-id="${g.id}"><span class="qic">${done ? '✓' : '🎯'}</span><span class="qt"><b>${esc(g.t)}</b><span class="tiny muted">${g.due ? monthName(g.due) + ' · ' : ''}${q ? 'quest ' + Math.round(p * 100) + '%' : 'not a quest yet'}</span>${q ? `<span class="pbar thin"><i style="width:${p * 100}%"></i></span>` : ''}</span></button>`; }).join('') || '<p class="small muted">No goals here yet — pick a suggestion or write your own.</p>'}
    <button class="btn small" data-act="goaladd" data-t="${T.id}">+ My own goal</button></section>
   ${sug.length ? `<section class="card"><h2>Suggested</h2>${sug.map(s => `<button class="act" data-act="goalsug" data-t="${T.id}" data-s="${esc(s)}"><span>${esc(s)}</span><span class="tiny gold">+ Add</span></button>`).join('')}</section>` : ''}`;
}
function goalSheet(id, preset) {
  const g = id ? P.goals.find(x => x.id === id) : Object.assign({ t: '', why: '', due: '', steps: [] }, preset);
  sheet(`<h2>${id ? 'Goal' : 'New goal'}</h2>
   <label class="small">Goal<input id="gl-t" value="${esc(g.t)}"></label>
   <label class="small">Why it matters<textarea id="gl-why" rows="2">${esc(g.why || '')}</textarea></label>
   <label class="small">Target month<input type="month" id="gl-due" value="${g.due || ''}"></label>
   <label class="small">Steps (one per line)<textarea id="gl-steps" rows="4" placeholder="Break it into small steps">${esc((g.steps || []).join('\n'))}</textarea></label>
   <label class="small">Tab<select id="gl-tab">${P.goalTabs.map(t => `<option value="${t.id}" ${(g.tab || preset?.tab) === t.id ? 'selected' : ''}>${t.ic} ${esc(t.n)}</option>`).join('')}</select></label>
   <button class="btn" data-act="goalsave" data-id="${id || ''}">Save goal</button>
   ${id && !g.q ? `<button class="btn ghost" data-act="goalquest" data-id="${id}">⚔ Make it a quest</button>` : ''}${id && g.q ? `<button class="btn ghost" data-act="quest" data-q="${g.q}">Open its quest</button>` : ''}
   ${id ? `<button class="btn ghost small danger" data-act="goaldel" data-id="${id}">Delete</button>` : ''}`);
}

/* ---------- MORNING BRIEFING (Kokoro Heart clips) ---------- */
const STATWORD = { STR: 'st_STR', INT: 'st_INT', DEX: 'st_DEX', AGI: 'st_AGI', CHA: 'st_CHA', VIT: 'st_VIT', WIS: 'st_WIS', LUK: 'st_LUK' };
function briefingClips() {
  const t = dkey(), d = P.duty || {}, y = addDays(t, -1), c = ['mb_morning'];
  const onDuty = d[t], post = d[y] && dutySpan(y, d[y])[1] > at(t, '06:00');
  c.push(onDuty ? 'mb_duty' : post ? 'mb_post' : 'mb_free');
  const rust = ORDER.filter(s => rustRisk(s)); if (rust.length) { c.push('mb_rust'); rust.slice(0, 3).forEach(s => c.push(STATWORD[s])); } else c.push('mb_norust');
  if (P.streak.cur > 1) { c.push('mb_streak'); c.push(P.streak.cur <= 60 ? 'n_' + P.streak.cur : 'n_many'); c.push('mb_days'); }
  if (WIT.review.length) c.push('mb_witness');
  const ym = t.slice(0, 7); if (allQuests().some(q => q.boss && qs(q.id).status !== 'done' && (qs(q.id).due || q.due) === ym)) c.push('mb_boss');
  if (P.wboss && !P.wboss.done) c.push('mb_weekly');
  if (P.world === 'jj') c.push('mb_main');
  c.push('mb_end'); if (!dvDone()) c.push('dv_' + String(dvIndex(t)).padStart(2, '0')); return c;
}
let BRIEF = null;
function playBriefing() {
  if (BRIEF) { BRIEF.stop = 1; BRIEF = null; render(); return; }
  const list = briefingClips(); BRIEF = { i: 0 }; P.briefed = dkey(); save();
  const next = () => { if (!BRIEF || BRIEF.stop || BRIEF.i >= list.length) { BRIEF = null; render(); return; } const a = new Audio('audio/' + list[BRIEF.i++] + '.mp3'); a.onended = next; a.onerror = next; a.play().catch(next); };
  next(); render();
}

/* ---------- WAKE ALARMS (free days only) ---------- */
function alarmDays(n = 30) {
  const out = [], wake = (P.profile && P.profile.wake) || '05:30';
  for (let i = 0; i < n; i++) {
    const k = addDays(dkey(), i), w = at(k, wake); if (w < Date.now()) continue;
    if (P.duty[k]) continue; // duty starts this day
    if (Object.entries(P.duty).some(([dk, e]) => { const [s, e2] = dutySpan(dk, e); return s <= w && w < e2 + 3 * 3.6e6; })) continue; // still on duty / just off duty that morning
    if (P.shield[k] === 'away') continue;
    out.push(k);
  }
  return out;
}
function alarmSheet() {
  const days = alarmDays(), wake = P.profile.wake || '05:30';
  sheet(`<h2>⏰ Wake-up alarms</h2><p class="small">Rings only on free days: never on a duty day or the morning you come off duty.</p>
   <label class="small">Wake-up time<input type="time" id="al-t" value="${wake}" data-act="waket"></label>
   <p class="small"><b>${days.length}</b> alarm days in the next 30 days:</p>
   <div class="season">${days.map(k => `<span>${new Date(k + 'T12:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</span>`).join('') || '<span class="muted">none</span>'}</div>
   <button class="btn" data-act="alics">Add these alarms to my iPhone Calendar</button>
   <p class="tiny muted">Each alarm is a calendar event at ${wake} with an alert sound. After you change your duty schedule, tap the button again — only new days are added, and days that became duty days are listed so you can delete them.${P.alarmsOut ? ` Last added: ${P.alarmsOut.length} days.` : ''}</p>
   <p class="tiny muted">Want a loud Clock alarm instead? Ask Claude for the “Life Quest alarms” iPhone Shortcut.</p>`);
}
function exportAlarms() {
  const wake = P.profile.wake || '05:30', days = alarmDays(), had = new Set(P.alarmsOut || []), add = days.filter(k => !had.has(k)), gone = [...had].filter(k => k >= dkey() && !days.includes(k));
  if (!add.length) { toast(gone.length ? `No new days. Delete these from Calendar: ${gone.join(', ')}` : 'Your calendar is already up to date'); return; }
  const [hh, mm] = wake.split(':'), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = add.map(k => { const ds = k.replace(/-/g, ''); return `BEGIN:VEVENT\r\nUID:lq-wake-${ds}@lifequest\r\nDTSTAMP:${stamp}\r\nDTSTART:${ds}T${hh}${mm}00\r\nDURATION:PT15M\r\nSUMMARY:⏰ Wake up — Life Quest training\r\nDESCRIPTION:Free day: workout in The 8 and a study block.\r\nBEGIN:VALARM\r\nACTION:AUDIO\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Wake up — training day\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT`; });
  download('life-quest-alarms.ics', `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//LifeQuest//EN\r\nX-WR-TIMEZONE:Asia/Manila\r\n${ev.join('\r\n')}\r\nEND:VCALENDAR`, 'text/calendar');
  P.alarmsOut = [...new Set([...(P.alarmsOut || []).filter(k => k >= dkey()), ...add])]; save();
  toast(`${add.length} alarm day${add.length > 1 ? 's' : ''} exported${gone.length ? ` · delete from Calendar: ${gone.join(', ')}` : ''}`);
}

/* ---------- WEEKLY BOSS, STREAK FREEZE, TOUR ---------- */
const WBOSS = { STR: 'The Iron Golem', INT: 'The Forgetting Lich', DEX: 'The Trembling Hand', AGI: 'The Sloth King', CHA: 'The Silent Wraith', VIT: 'The Fatigue Hydra', WIS: 'The Fog of Haste' };
function weeklyBoss() {
  const w = weekKey();
  if (!P.wboss || P.wboss.w !== w) { const sv = stats(), stat = ['STR', 'INT', 'DEX', 'AGI', 'CHA', 'VIT', 'WIS'].sort((a, b) => sv[a] - sv[b])[0]; P.wboss = { w, stat, need: 3, title: WBOSS[stat] }; }
  const since = new Date(w + 'T00:00').getTime(), b = P.wboss;
  b.have = P.log.filter(x => x.t >= since && x.proof && (x.xp || {})[b.stat] > 0 && x.a !== 'wboss').length;
  if (!b.done && b.have >= b.need) { b.done = 1; gain({ [b.stat]: 60, LUK: 5 }, { a: 'wboss', n: `Weekly boss defeated: ${b.title}`, g: 50 }, { nocap: true }); setTimeout(() => celebrate('boss', 'Weekly boss defeated!', `${b.title} falls. +60 ${b.stat} +5 LUK +50 G`), 300); }
  return b;
}
const TOUR = [
  ['⚜ Hero', 'Your character: level, class, stats, today’s quests and the morning briefing.'],
  ['📜 Quests & Goals', 'Main quest (gyne-onco), side quests, bosses, and your goal tabs — any goal can become a quest.'],
  ['⚔ Train', 'Drills, music, study and tests. Nothing counts on your word alone: prove it with the timer, a photo/video, or a witness.'],
  ['🏥 Work', 'Duty calendar, OR log and the map. Check in at the hospital and your shift or operation pays automatically.'],
  ['👥 Party', 'Play with your spouse online: shared quests, cheers, and witnessing each other’s progress.'],
  ['🪙 More', 'Profile, alarms, loot shop, achievements, skill trees, seasons and settings.'],
];
function tourSheet(i = 0) {
  const [t, d] = TOUR[i];
  sheet(`<div class="tiny gold">${i + 1} / ${TOUR.length}</div><h2>${t}</h2><p>${d}</p><div class="row">${i < TOUR.length - 1 ? `<button class="btn" data-act="tour" data-i="${i + 1}">Next</button><button class="btn ghost" data-act="tourend">Skip</button>` : `<button class="btn" data-act="tourend">Start playing</button>`}</div>`, 'center');
}
function healthSheet() {
  const url = location.origin + location.pathname + '#health=steps=[Steps]&sleep=[Sleep]&date=[Date]';
  sheet(`<h2>❤ Steps & sleep from Apple Health</h2><p class="small">VIT only counts data from Apple Health, sent by an iPhone Shortcut. Make it once:</p>
   <ol class="small"><li>Shortcuts app → <b>+</b> → name it <b>Life Quest Health</b>.</li>
   <li>Add <b>Find Health Samples</b>: Steps, start date is yesterday, group by day → <b>Calculate Statistics</b> Sum → that’s <i>Steps</i>.</li>
   <li>Add <b>Find Health Samples</b>: Sleep, yesterday → <b>Calculate Statistics</b> Sum (hours) → that’s <i>Sleep</i>.</li>
   <li>Add <b>Format Date</b> (yesterday, custom yyyy-MM-dd) → <i>Date</i>.</li>
   <li>Add <b>Open URL</b> with:<br><code class="tiny">${esc(url)}</code></li>
   <li>Automation tab → <b>Time of Day</b> 9:00 → run Life Quest Health.</li></ol>
   <p class="tiny muted">Or ask Claude to walk you through it on your iPhone.</p>`);
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !P) return; const d = el.dataset;
  switch (d.act) {
    case 'profile': profileSheet(); break;
    case 'prsave': { const p = P.profile; P.name = $('#pr-dn').value.trim() || P.name; Object.assign(p, { name: $('#pr-name').value, birth: $('#pr-birth').value, occupation: $('#pr-occ').value, stage: $('#pr-stage').value, specialty: $('#pr-spec').value, workplace: $('#pr-work').value, city: $('#pr-city').value, motto: $('#pr-motto').value }); save(); closeSheet(); render(); toast('Profile saved'); break; }
    case 'qview': WK.qview = d.v; render(); break;
    case 'gtab': WK.gtab = d.t; render(); break;
    case 'gtabadd': { const n = prompt('Name of the new goal tab (e.g. Spiritual, Travel, Research)'); if (!n) return; const ic = prompt('An emoji for it', '⭐') || '⭐'; const id = uid('t'); P.goalTabs.push({ id, n: n.trim(), ic, st: 'WIS' }); WK.gtab = id; save(); render(); break; }
    case 'gtabedit': { const t = P.goalTabs.find(x => x.id === d.t), n = prompt('Rename this tab (leave empty to delete it — only if it has no goals)', t.n); if (n === null) return; if (!n.trim()) { if (P.goals.some(g => g.tab === t.id)) return toast('Move or delete its goals first'); P.goalTabs = P.goalTabs.filter(x => x !== t); WK.gtab = null; } else t.n = n.trim(); save(); render(); break; }
    case 'goal': goalSheet(d.id); break;
    case 'goaladd': goalSheet(null, { tab: d.t }); break;
    case 'goalsug': goalSheet(null, { tab: d.t, t: d.s }); break;
    case 'goalsave': { const t = $('#gl-t').value.trim(); if (!t) return toast('Write the goal'); const g = d.id ? P.goals.find(x => x.id === d.id) : { id: uid('g') }; Object.assign(g, { t, why: $('#gl-why').value, due: $('#gl-due').value, steps: $('#gl-steps').value.split('\n').map(x => x.trim()).filter(Boolean), tab: $('#gl-tab').value }); if (!d.id) P.goals.push(g); if (g.q) { const q = P.custom.find(x => x.id === g.q); if (q) Object.assign(q, { t: g.t, steps: g.steps, due: g.due || undefined }); } WK.gtab = g.tab; save(); goalSheet(g.id); render(); break; }
    case 'goalquest': { const g = P.goals.find(x => x.id === d.id), T = P.goalTabs.find(t => t.id === g.tab) || { st: 'WIS' }; const q = { id: uid('q'), line: 'g:' + g.tab, t: g.t, d: g.why || '', steps: g.steps.length ? g.steps : ['Done'], reward: { [T.st || 'WIS']: 100 }, g: 50, req: {}, due: g.due || undefined, custom: true }; P.custom.push(q); g.q = q.id; save(); say('quest_accept'); toast('Quest accepted — find it under Quests'); goalSheet(g.id); render(); break; }
    case 'goaldel': if (confirm('Delete this goal?')) { P.goals = P.goals.filter(x => x.id !== d.id); save(); closeSheet(); render(); } break;
    case 'brief': playBriefing(); break;
    case 'alarms': alarmSheet(); break;
    case 'alics': exportAlarms(); break;
    case 'tour': tourSheet(+d.i); break;
    case 'tourend': P.tour = 1; save(); closeSheet(); render(); break;
    case 'healthhelp': healthSheet(); break;
    case 'exams': examSheet(); break;
    case 'examboss': { const e = P.examQ.shift(); if (d.q) { const q = allQuests().find(x => x.id === d.q); closeSheet(); bossResult(q, e.score, 'study'); } else { gain({ INT: 10 }, { a: 'exam', n: `Practice exam ${e.score}% (${e.book})`, proof: 'study' }); } save(); if (P.examQ.length) examSheet(); else render(); break; }
  }
});
document.addEventListener('change', e => { const el = e.target; if (el.dataset.act === 'waket' && P) { P.profile.wake = el.value || '05:30'; save(); setTimeout(alarmSheet, 0); } });

/* ---------- MORE ---------- */
function viewMore() {
  const pr = P.profile || {};
  return `<a class="card helpcard" href="../help/"><b>❓ Help & guides</b><span class="tiny muted">Adding books, Google Drive, sign-in codes, witness, alarms, family time, FAQ</span></a><section class="card"><div class="mhead"><h2>👤 ${esc(pr.name || P.name)}</h2><button class="btn small" data-act="profile">Edit</button></div>
   <p class="small muted">${[pr.occupation, pr.stage, ageOf(pr.birth) && ageOf(pr.birth) + ' yrs', pr.workplace, pr.city].filter(Boolean).map(esc).join(' · ') || 'Add your details'}</p>${pr.motto ? `<p class="small"><i>“${esc(pr.motto)}”</i></p>` : ''}
   <div class="row"><button class="btn ghost small" data-act="alarms">⏰ Wake alarms (${esc(pr.wake || '05:30')})</button><button class="btn ghost small" data-act="healthhelp">❤ Apple Health</button><button class="btn ghost small" data-act="tour" data-i="0">Tour</button></div></section>
  <section class="card"><h2>🪙 Loot shop — ${fmt(P.gold)} Gold</h2><p class="tiny muted">Real-life rewards you set yourself. Gold comes from duty days, clinic, surgeries, quests and loot drops.</p>
   ${P.loot.map(l => `<div class="loot"><span>${esc(l.n)}</span><b class="gold">${fmt(l.p)} G</b><button class="btn small" data-act="buy" data-id="${l.id}" ${P.gold < l.p ? 'disabled' : ''}>Claim</button><button class="x small" data-act="dropl" data-id="${l.id}">✕</button></div>`).join('')}
   <div class="row"><input id="nl-n" placeholder="New reward"><input id="nl-p" type="number" placeholder="Gold" style="width:90px"><button class="btn small" data-act="addloot">Add</button></div>
   ${P.claimed.length ? `<p class="tiny muted">Claimed: ${P.claimed.slice(-6).map(c => esc(c.n)).join(' · ')}</p>` : ''}</section>
  <section class="card"><h2>💰 Real income log</h2><p class="tiny muted">Track side income (YouTube, tutoring, consults). It adds Gold at 1 G per ₱100.</p>
   <div class="row"><input id="in-amt" type="number" placeholder="₱ amount"><input id="in-src" placeholder="Source"><button class="btn small" data-act="income">Add</button></div>
   ${incomeSummary()}</section>
  <section class="card"><h2>🏆 Achievements ${Object.keys(P.ach).length}/${G.ACH.length}</h2><div class="ach">${G.ACH.map(([id, n, d]) => `<div class="badge ${P.ach[id] ? 'on' : ''}" title="${esc(d)}"><b>${P.ach[id] ? '🏆' : '🔒'}</b><span>${esc(n)}</span><span class="tiny muted">${esc(d)}</span></div>`).join('')}</div></section>
  <section class="card"><h2>🌳 Skill trees</h2>${ORDER.map(s => { const v = statVal(s); return `<div class="tree"><b style="color:${ST[s].c}">${s}</b>${G.TREES[s].map((t, i) => `<span class="tnode ${v >= G.TIERS[i] ? 'on' : ''}" style="--c:${ST[s].c}">${esc(t)}<i>${G.TIERS[i]}</i></span>`).join('<span class="tlink"></span>')}</div>`; }).join('')}
   <label class="small">Displayed title <select data-act="title"><option value="">Automatic</option>${titles().map(t => `<option ${P.title === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></section>
  <section class="card"><h2>📜 Season ${seasonName()}</h2>${seasonRecap()}<div class="row"><button class="btn ghost small" data-act="seasons">Past seasons</button><button class="btn ghost small" data-act="seasoncard">Share season card</button></div></section>
  <section class="card"><h2>📓 Journal</h2><button class="btn small" data-act="journal">Write an entry</button>${P.journal.slice(-5).reverse().map(j => `<div class="jr"><span class="tiny muted">${new Date(j.t).toLocaleDateString()}</span><p class="small">${esc(j.text)}</p></div>`).join('')}</section>
  <section class="card"><h2>⚙ Settings</h2>
   <label class="sw"><input type="checkbox" data-act="set" data-k="voice" ${P.settings.voice ? 'checked' : ''}> Narrator voice (Kokoro “Heart”)</label>
   <label class="sw"><input type="checkbox" data-act="set" data-k="decay" ${P.settings.decay ? 'checked' : ''}> Stat rust (−2% XP a day after ${DECAY_GRACE} idle days; never below 75% of your best; duty/away days don’t count)</label>
   <label class="sw"><input type="checkbox" data-act="set" data-k="shareLoc" ${P.settings.shareLoc !== false ? 'checked' : ''}> Share my approximate location with my party while the app is open (so a nearby party member is asked to witness first)</label>
   <label class="sw"><input type="checkbox" data-act="link8" ${P.linkThe8 ? 'checked' : ''}> Link The 8 (workouts, body, sleep, steps, duty calendar)</label>
   <label class="small">Daily XP cap per stat <input type="number" data-act="cap" value="${P.settings.cap}" style="width:90px"></label>
   <label class="small">Character name <input data-act="rename" value="${esc(P.name)}"></label>
   <label class="small">Colour <input type="range" min="0" max="360" value="${P.hue}" data-act="hue"></label>
   <div class="row"><button class="btn ghost small" data-act="export">Export backup</button><button class="btn ghost small" data-act="import">Import backup</button><button class="btn ghost small" data-act="print">Print character sheet</button></div>
   <p class="tiny muted">Data lives on this phone${P.cloud ? ' and is backed up to the cloud every few minutes while the app is open' + (P.cloud.savedAt ? ` (last ${new Date(P.cloud.savedAt).toLocaleString()})` : '') : ''}.</p>
   ${P.cloud ? `<label class="sw"><input type="checkbox" data-act="set" data-k="backup" ${P.settings.backup !== false ? 'checked' : ''}> Cloud backup of my full save</label><div class="row"><button class="btn small" data-act="pair">📱 Sign in another device</button><button class="btn ghost small" data-act="reckey">Recovery key</button><button class="btn ghost small danger" data-act="pleave">Leave online party</button></div>` : '<p class="tiny muted">Join or start an online party (Party tab) to switch on cloud backup.</p>'}
   <div class="row"><button class="btn ghost small" data-act="restore">Restore from cloud</button></div></section>
  <section class="card"><h2>How XP works</h2>${howItWorks()}</section>`;
}
function titles() { const sv = stats(); const t = []; ORDER.forEach(s => G.TREES[s].forEach((n, i) => { if (sv[s] >= G.TIERS[i]) t.push(n); })); allQuests().forEach(q => { if (q.title && qs(q.id).status === 'done') t.push(q.title); }); return [...new Set(t)]; }
function incomeSummary() { if (!P.income.length) return ''; const m = new Date().toISOString().slice(0, 7); const thisM = P.income.filter(i => i.d.startsWith(m)).reduce((a, i) => a + i.amt, 0), all = P.income.reduce((a, i) => a + i.amt, 0); return `<p class="small">This month ₱${fmt(thisM)} · total ₱${fmt(all)}</p>${P.income.slice(-5).reverse().map(i => `<div class="feed"><span class="tiny muted">${i.d}</span><span>${esc(i.src)}</span><b>₱${fmt(i.amt)}</b></div>`).join('')}`; }
function seasonName(d = new Date()) { return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); }
function seasonRecap(ym = new Date().toISOString().slice(0, 7)) {
  const L = P.log.filter(x => dkey(new Date(x.t)).startsWith(ym));
  const by = {}; L.forEach(x => Object.entries(x.xp || {}).forEach(([s, v]) => by[s] = (by[s] || 0) + v));
  const q = L.filter(x => x.a === 'quest').length, g = L.reduce((a, x) => a + (x.g || 0), 0), duty = L.filter(x => x.a === 'duty24' || x.a === 'dutyday').length;
  return `<div class="season">${ORDER.map(s => `<span style="color:${ST[s].c}">${s} ${by[s] > 0 ? '+' : ''}${fmt(by[s] || 0)}</span>`).join('')}</div><p class="small">${q} quests · ${fmt(g)} Gold · ${duty} duty days · ${L.length} entries</p>`;
}
function howItWorks() {
  return `<p class="small">Each stat = √(stat XP) + a direct bonus from measurements. So early points come fast and later ones take more work, like a real RPG.</p>
  <ul class="small"><li><b>STR</b> — The 8 workouts give XP (15 + 2 per set). Bonus from your move-ladder levels, heaviest load and most pull-ups.</li>
  <li><b>INT</b> — chapter read 30, listened 20, flashcards 8, article 12, AI module 25, mock exams via bosses.</li>
  <li><b>DEX</b> — suture/knot/lap-box drills and instrument minutes; bonus from training-ground personal bests.</li>
  <li><b>AGI</b> — jump rope, ladder, sprints, sport; bonus from reaction time, shuttle and ladder PBs.</li>
  <li><b>CHA</b> — up to 40 points straight from body ratios (chest÷waist, arm÷height, waist÷height) plus teaching, talks, singing, YouTube and family time.</li>
  <li><b>VIT</b> — sleep 7h+, 8,000 steps, protein and water (auto from The 8).</li>
  <li><b>WIS</b> — journal, weekly raid, quest debriefs, lessons from lost boss fights.</li>
  <li><b>LUK</b> — daily fortune, raids and loot drops. LUK raises the loot-drop chance on quests.</li>
  <li><b>Gold</b> — 24 h duty 150, duty day 120, clinic 60, surgery 20; spend it in the Loot shop.</li></ul>
  <p class="small"><b>No self-reported XP.</b> Rewards need proof: app-measured (timer, tests, GPS check-in, The 8, Study Hall), a photo/video from the last 24 h, or a party witness.</p>
  <p class="tiny muted">Anti-grind: max ${P.settings.cap} XP per stat per day (quests and bosses are exempt). Skill-tree titles at 10/25/50 give +5% XP each for that stat.</p>`;
}

/* ---------- onboarding ---------- */
function onboarding(addMode, mode) {
  const has8 = !!the8();
  if (!addMode && !mode) {
    $('#view').innerHTML = `<section class="card onb"><div class="tiny gold">LIFE QUEST</div><h1>Welcome, hero</h1><p class="small">One account for Life Quest, Study Hall and The 8 — on every device.</p></section>
     <section class="card"><h2>🔑 I already have a hero</h2><p class="small">On a device where you’re already signed in: Life Quest → More → <b>Sign in another device</b> gives a 6-digit code. (The long recovery key works too.)</p>
      <input id="si-code" inputmode="numeric" autocomplete="one-time-code" placeholder="6-digit code or LQR1… key"><button class="btn" data-act="signin">Sign in</button></section>
     <section class="card"><h2>✨ Create a new hero</h2><p class="small muted">Only if you’ve never played before.</p><button class="btn ghost" data-act="obmode" data-m="new">Create a new hero</button></section>
     <section class="card"><h2>🤝 Join my partner’s party</h2><p class="small muted">For your spouse: make your own hero and join with the party code.</p><button class="btn ghost" data-act="obmode" data-m="join">Join a party</button></section>
     <button class="btn ghost small" data-act="import">Restore a backup file</button>`;
    bindView(); return;
  }
  if (mode === 'join') addMode = true;
  $('#view').innerHTML = `<section class="card onb"><div class="tiny gold">LIFE QUEST</div><h1>${addMode ? 'A new hero joins' : 'Create your hero'}</h1>
   <p class="small">${addMode ? 'Make a character for your party member. They pick their own goals — each goal becomes a quest line.' : 'Your goals become quests, your habits become stats, and your duty days earn Gold.'}</p>
   <label class="small">Name<input id="ob-n" value="${addMode ? '' : 'JJ'}" placeholder="Name"></label>
   ${mode === 'join' ? `<label class="small">Party code<input id="ob-party" maxlength="6" style="text-transform:uppercase" placeholder="e.g. ZJJUG9"></label>` : ''}
   ${addMode ? `<p class="small"><b>Pick goals</b> (tap to choose — you can add custom ones later):</p><div class="tpl">${G.TEMPLATES.map((t, i) => `<label class="tp"><input type="checkbox" value="${i}"><span>${esc(t.n)}</span></label>`).join('')}</div>`
      : `<label class="sw"><input type="checkbox" id="ob-world" checked> Load JJ’s world (gyne-onco main quest, The 8, Surgeon’s Hands, Bard, YouTube, AI engineer…)</label>
         <label class="sw"><input type="checkbox" id="ob-8" ${has8 ? 'checked' : ''}> Link The 8 ${has8 ? '(found on this phone ✓)' : '(not found on this phone yet)'}</label>`}
   <button class="btn" data-act="obgo" data-add="${addMode ? 1 : ''}" data-m="${mode || ''}">${mode === 'join' ? 'Create hero and join' : addMode ? 'Add to party' : 'Begin the adventure'}</button>
   <button class="btn ghost" data-act="obcancel">Back</button></section>`;
  bindView();
}
async function signIn() {
  const v = ($('#si-code').value || '').trim(); if (!v) return toast('Enter the code');
  try {
    let id;
    if (/^\d{6}$/.test(v)) id = await Cloud.rpc('lq_pair_use', { p_code: v });
    else { const o = JSON.parse(atob(v.replace(/^LQR1\./, ''))); id = { member: o.m, secret: o.s, code: o.c }; }
    const r = await Cloud.rpc('lq_get_save', { p_member: id.member, p_secret: id.secret });
    let p = r && r.save && r.save.player;
    if (!p) { p = newPlayer(id.name || 'JJ', 'jj'); }
    p.cloud = { member: id.member, secret: id.secret, code: id.code || (p.cloud && p.cloud.code) };
    for (const [k, x] of Object.entries(DB.players)) if (x.cloud && x.cloud.member === id.member) delete DB.players[k];
    DB.players[p.id] = p; DB.active = p.id; P = p; P.tour = 1; save();
    TAB = 'hero'; render(); say('welcome'); toast('Signed in as ' + esc(p.name) + ' ✓'); Cloud.pull(true);
  } catch (e) { toast(esc(e.message || 'That didn’t work')); }
}
async function pairSheet() {
  if (!P.cloud) return toast('Start your account first (Party tab)');
  try { const code = await Cloud.rpc('lq_pair_new', Cloud.auth()); sheet(`<h2>📱 Sign in another device</h2><p class="small">On the new device (or a new Life Quest icon), choose <b>I already have a hero</b> and type:</p><div class="timer big" style="letter-spacing:.15em">${code}</div><p class="tiny muted">Works once, for 10 minutes. Study Hall on a laptop or iPad accepts it too (Me → Link).</p>`, 'center'); }
  catch (e) { toast(esc(e.message)); }
}
async function obGo(add, mode) {
  const pc = mode === 'join' ? ($('#ob-party').value || '').trim().toUpperCase() : '';
  if (mode === 'join' && pc.length !== 6) return toast('Enter the 6-letter party code');
  const name = ($('#ob-n').value || '').trim() || (add ? 'Player 2' : 'JJ');
  const world = add ? 'blank' : ($('#ob-world').checked ? 'jj' : 'blank');
  const p = newPlayer(name, world);
  if (!add) p.linkThe8 = $('#ob-8').checked;
  else { p.linkThe8 = false; p.hue = 320; $$('.tpl input:checked').forEach(c => { const t = G.TEMPLATES[+c.value]; p.custom.push({ id: uid('q'), line: t.line, t: t.n, d: '', steps: t.steps, reward: { [t.stat]: 100 }, req: {}, custom: true }); }); }
  if (world === 'jj') { p.custom = []; }
  DB.players[p.id] = p; DB.active = p.id; P = p;
  if (P.linkThe8) { importThe8(true); P.log = P.log.filter(x => true); }
  save(); TAB = sessionStorage.getItem('lq.join') ? 'party' : 'hero'; render(); say(add ? 'party_join' : 'welcome');
  if (mode === 'join') { try { await Cloud.join(pc); toast('Joined the party ✓'); } catch (e) { toast(esc(e.message)); } render(); }
  else if (!add) { try { await Cloud.create(); render(); } catch (e) { P.needCloud = 1; save(); } }
}

/* ---------- misc features ---------- */
function rollFortune() {
  const v = 1 + Math.floor(Math.random() * 6), g = v * 5;
  P.fortune = { d: dkey(), v };
  gain({ LUK: v * 3 }, { a: 'fortune', n: `Daily fortune: rolled ${v}`, g });
  save(); render(); toast(`🎲 You rolled ${v}! +${v * 3} LUK XP, +${g} Gold`); say('fortune');
}
function raidSheet() {
  const since = Date.now() - 7 * 864e5, L = P.log.filter(x => x.t >= since);
  const by = {}; L.forEach(x => Object.entries(x.xp || {}).forEach(([s, v]) => by[s] = (by[s] || 0) + v));
  const best = Object.entries(by).sort((a, b) => b[1] - a[1])[0], worst = ORDER.filter(s => s !== 'LUK').sort((a, b) => (by[a] || 0) - (by[b] || 0))[0];
  sheet(`<h2>⚔ Weekly raid</h2><p class="small">This week: ${L.length} entries, ${L.filter(x => x.a === 'quest').length} quests, ${fmt(L.reduce((a, x) => a + (x.g || 0), 0))} Gold.${best ? ` Strongest: <b style="color:${ST[best[0]].c}">${best[0]}</b>.` : ''} Neglected: <b style="color:${ST[worst].c}">${worst}</b>.</p>
   <div class="season">${ORDER.map(s => `<span style="color:${ST[s].c}">${s} ${fmt(by[s] || 0)}</span>`).join('')}</div>
   <label class="small">What went well?<textarea id="rd1" rows="2"></textarea></label>
   <label class="small">What got in the way?<textarea id="rd2" rows="2"></textarea></label>
   <label class="small">Next week’s one focus<input id="rd3" placeholder="e.g. 3 SGOP chapters + 2 lap box sessions"></label>
   <button class="btn" data-act="raiddone">Finish raid (+20 WIS, +5 LUK, +30 G, +1 streak freeze)</button>`);
}
function journalSheet() { sheet(`<h2>Journal</h2><textarea id="jr" rows="5" placeholder="One line is enough. What happened, what you learned, how you feel."></textarea><button class="btn" data-act="jrsave">Save (+8 WIS)</button>`); }
function statSheet(s) {
  const v = statVal(s), m = metric(s), base = v - m, tier = treeTier(s, v);
  const recent = P.log.filter(x => x.xp && x.xp[s]).slice(-8).reverse();
  sheet(`<h2 style="color:${ST[s].c}">${ST[s].ic} ${ST[s].n} — ${v}</h2><p class="small">${esc(ST[s].d)}</p>
   <p class="small">From training XP: <b>${base}</b> (√${fmt(P.xp[s])}) · from measurements/PBs: <b>${m}</b></p>
   <p class="small">Skill tier: ${tier ? G.TREES[s][tier - 1] : 'none yet'} ${tier < 3 ? `· next “${G.TREES[s][tier]}” at ${G.TIERS[tier]}` : ''}</p>
   ${rustRisk(s) ? `<p class="small warn">Not trained since ${P.last[s]} — ${rustRisk(s) === 'rusting' ? 'losing 2% XP a day' : 'rust starts soon'}.</p>` : ''}
   <p class="tiny muted">Today’s cap left: ${capLeft(s)} XP.</p>
   <h3>Recent</h3>${recent.map(x => `<div class="feed"><span class="tiny muted">${new Date(x.t).toLocaleDateString()}</span><span>${esc(x.n)}</span><b style="color:${ST[s].c}">${x.xp[s] > 0 ? '+' : ''}${x.xp[s]}</b></div>`).join('') || '<p class="tiny muted">Nothing yet.</p>'}`);
}
function historySheet() { sheet(`<h2>History</h2>${P.log.slice(-200).reverse().map(x => `<div class="feed"><span class="tiny muted">${new Date(x.t).toLocaleDateString()}</span><span>${esc(x.n)}${x.note ? ` <i class="tiny muted">${esc(x.note)}</i>` : ''}</span><span class="tiny">${Object.entries(x.xp || {}).map(([s, v]) => `<b style="color:${ST[s].c}">${v > 0 ? '+' : ''}${v}${s}</b>`).join(' ')}${x.g ? ` <b class="gold">+${x.g}G</b>` : ''}</span>${x.a !== 'quest' && x.a !== 'rust' ? `<button class="x small" data-act="undo" data-id="${x.id}" title="Remove">✕</button>` : ''}</div>`).join('')}`); }
function undoLog(id) {
  const x = P.log.find(l => l.id === id); if (!x) return;
  for (const [s, v] of Object.entries(x.xp || {})) P.xp[s] = Math.max(0, P.xp[s] - v);
  if (x.g) { P.gold -= x.g; P.goldEarned -= x.g; }
  P.log = P.log.filter(l => l !== x); save(); historySheet(); toast('Removed');
}
function seasonsSheet() {
  const months = [...new Set(P.log.map(x => dkey(new Date(x.t)).slice(0, 7)))].sort().reverse();
  sheet(`<h2>Seasons</h2>${months.map(m => `<h3>${seasonName(new Date(m + '-15'))}</h3>${seasonRecap(m)}`).join('') || '<p class="small muted">Your first season is under way.</p>'}`);
}
function shareCard(qid, season) {
  const q = qid ? allQuests().find(x => x.id === qid) : season ? { t: seasonName() + ' season' } : null, sv = stats(), c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#11141c'); g.addColorStop(1, '#06070a'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  x.strokeStyle = '#d4a64a'; x.lineWidth = 6; x.strokeRect(40, 40, 1000, 1270); x.lineWidth = 2; x.strokeRect(60, 60, 960, 1230);
  x.fillStyle = '#d4a64a'; x.textAlign = 'center'; x.font = '600 44px Georgia, serif'; x.fillText(season ? 'SEASON RECAP' : q && q.boss ? 'BOSS DEFEATED' : 'QUEST COMPLETE', 540, 190);
  x.fillStyle = '#f4efe2'; x.font = 'bold 64px Georgia, serif'; wrap(x, q ? q.t.replace(/^LEGENDARY: /, '') : 'Achievement', 540, 330, 900, 78);
  x.font = '40px system-ui'; x.fillStyle = '#9aa3b5'; x.fillText(`${P.name} · Lv ${level()} ${heroClass(sv)}`, 540, 620);
  ORDER.forEach((s, i) => { const col = i % 4, row = Math.floor(i / 4); x.fillStyle = ST[s].c; x.font = 'bold 46px system-ui'; x.fillText(`${s} ${sv[s]}`, 220 + col * 213, 780 + row * 90); });
  x.fillStyle = '#d4a64a'; x.font = 'italic 36px Georgia, serif'; x.fillText(new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }), 540, 1080);
  x.fillStyle = '#5c6478'; x.font = '30px system-ui'; x.fillText('Life Quest', 540, 1220);
  c.toBlob(async b => {
    const f = new File([b], 'life-quest.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Life Quest' }); return; } catch (e) { } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'life-quest.png'; a.click();
  });
}
function wrap(ctx, text, x, y, w, lh) { const words = text.split(' '); let line = ''; for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); line = wd; y += lh; } else line = t; } ctx.fillText(line, x, y); }
function exportICS() {
  const ev = allQuests().filter(q => qs(q.id).status !== 'done' && (qs(q.id).due || q.due)).map(q => { const ym = (qs(q.id).due || q.due).replace('-', ''); return `BEGIN:VEVENT\r\nUID:${q.id}@lifequest\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z\r\nDTSTART;VALUE=DATE:${ym}01\r\nSUMMARY:${q.boss ? '⚔ ' : ''}${q.t.replace(/[,;]/g, ' ')}\r\nDESCRIPTION:Life Quest target month\r\nEND:VEVENT`; });
  download('life-quest-deadlines.ics', `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//LifeQuest//EN\r\n${ev.join('\r\n')}\r\nEND:VCALENDAR`, 'text/calendar');
}
function download(name, text, type = 'application/json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
const b64e = s => btoa(unescape(encodeURIComponent(s))), b64d = s => decodeURIComponent(escape(atob(s)));
function shareCode() {
  const code = 'LQ1.' + b64e(JSON.stringify(cardOf(P)));
  const url = location.origin + location.pathname + '#card=' + encodeURIComponent(code);
  sheet(`<h2>Your party card</h2><p class="small">Send this link to your party member. Opening it on their phone adds you to their party.</p><textarea rows="4" readonly onclick="this.select()">${esc(url)}</textarea>
   <div class="row"><button class="btn" data-act="sharelink" data-u="${esc(url)}">Share link</button></div>`);
}
function addCard(code) {
  try { const c = JSON.parse(b64d(decodeURIComponent(code).replace(/^LQ1\./, ''))); if (!c.name || !c.sv) throw 0; if (DB.players[c.id]) return toast('That’s a hero on this phone already'); DB.cards = DB.cards.filter(x => x.id !== c.id).concat(c).slice(-3); save(); toast(`${c.name} joined your party`); say('party_join'); return true; }
  catch (e) { toast('That card code didn’t work'); }
}

/* ================= events ================= */
function bindView() { }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, d = el.dataset;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') { if (el.type !== 'checkbox') return; }
  const R = () => { save(); render(); };
  switch (a) {
    case 'cplisten': { try { if (window._cpA) window._cpA.pause(); window._cpA = new Audio('audio/cp_' + d.n + '.mp3'); window._cpA.play(); } catch (e) { } break; }
    case 'cpproj': { const C = cpState(), p = cpProj().find(x => x.k === d.k); C.proj[d.k] = p.s === 'active' ? 'parked' : 'active'; save(); render(); break; }
    case 'cpadd': { const el = $(d.w === 'fin' ? '#cpfin' : '#cppark'), x = (el && el.value || '').trim(); if (!x) break; const C = cpState(); C[d.w].push({ t: Date.now(), x });
      if (d.w === 'fin' && !C.fin.some(f => f.t < Date.now() - 1 && dkey(new Date(f.t)) === dkey() && f.x !== x)) gain({ WIS: 5 }, { a: 'compass', n: 'Finished: ' + x }); save(); render(); break; }
    case 'cpreq': { const C = cpState(); C.req = C.req || {}; const g = C.req[d.k] = C.req[d.k] || {}; g[d.i] = Math.max(0, (g[d.i] || 0) + (+d.d)); save(); render(); break; }
    case 'cpms': { const C = cpState(); C.ms = C.ms || {}; C.ms[d.i] = !C.ms[d.i]; if (C.ms[d.i]) gain({ WIS: 15, LUK: 5 }, { a: 'compass', n: 'Milestone: ' + (COMPASS.milestones.find(m => m.id === d.i) || {}).t }); save(); render(); break; }
    case 'cpdel': { const C = cpState(); C[d.w] = C[d.w].filter(f => String(f.t) !== d.t); save(); render(); break; }
    case 'cprevsave': { const a = COMPASS.review.map((_, i) => ($('#cpq' + i) || {}).value || ''); if (!a.some(x => x.trim())) { toast('Answer at least one question'); break; } const C = cpState(); C.rev.push({ t: Date.now(), a });
      gain({ WIS: 25, LUK: 5 }, { a: 'compass', n: '90-day Compass review' }); save(); render(); toast('Review saved: next one in 90 days'); break; }
    case 'close': closeSheet(); render(); break;
    case 'tab': TAB = d.tab; closeSheet(); render(); window.scrollTo(0, 0); break;
    case 'fortune': rollFortune(); break;
    case 'raid': raidSheet(); break;
    case 'raiddone': { P.raids.push({ w: weekKey(), t: Date.now(), a: [$('#rd1').value, $('#rd2').value, $('#rd3').value] }); gain({ WIS: 20, LUK: 5 }, { a: 'raid', n: 'Weekly raid: ' + ($('#rd3').value || 'review'), g: 30 }, { nocap: true }); P.freeze = Math.min(3, (P.freeze || 0) + 1); closeSheet(); R(); say('raid'); toast('Raid cleared! +20 WIS +5 LUK +30 G +1 🧊 streak freeze'); break; }
    case 'journal': journalSheet(); break;
    case 'jrsave': { const t = $('#jr').value.trim(); if (!t) return; P.journal.push({ t: Date.now(), text: t }); gain({ WIS: 8 }, { a: 'journal', n: 'Journal entry' }); closeSheet(); R(); toast('+8 WIS'); break; }
    case 'quest': questSheet(d.q); break;
    case 'line': OPEN_LINE = OPEN_LINE === d.l ? null : d.l; render(); break;
    case 'mfm': P.lines.mfm = el.checked; R(); break;
    case 'step': { const st = qs(d.q); st.steps[+d.i] = el.checked; save(); questSheet(d.q); break; }
    case 'complete': { const q = allQuests().find(x => x.id === d.q); if (canComplete(q)) proofSheet({ kind: 'quest', q: q.id, title: 'Quest: ' + q.t, xp: q.reward, g: q.g || 0 }); break; }
    case 'reopen': { const st = qs(d.q); st.status = 'open'; save(); questSheet(d.q); break; }
    case 'boss': attackBoss(d.q); break;
    case 'addquest': addQuestSheet(d.l); break;
    case 'savequest': {
      const t = $('#nq-t').value.trim(); if (!t) return toast('Give it a name');
      const boss = $('#nq-boss').checked, q = { id: uid('q'), line: d.l, t: (boss ? 'Boss: ' : '') + t, d: $('#nq-d').value, steps: $('#nq-s').value.split('\n').map(s => s.trim()).filter(Boolean), reward: { [$('#nq-st').value]: +$('#nq-x').value || 50 }, g: +$('#nq-g').value || 0, req: {}, due: $('#nq-due').value || undefined, custom: true };
      if (boss) { q.boss = true; q.pass = +$('#nq-pass').value || 75; }
      P.custom.push(q); OPEN_LINE = d.l; closeSheet(); TAB = 'quests'; R(); say('quest_accept'); break;
    }
    case 'delquest': P.custom = P.custom.filter(q => q.id !== d.q); delete P.quests[d.q]; closeSheet(); R(); break;
    case 'ics': exportICS(); break;
    case 'log': proofSheet(actionSpec(d.a)); break;
    case 'dolog': doLog(d.a); break;
    case 'book': bookSheet(d.b); break;
    case 'chap': chapSheet(d.b, +d.i); break;
    case 'chapdo': { const b = P.books.find(x => x.id === d.b), i = +d.i, h = d.h === 'read' ? 'read' : 'listen'; proofSheet({ kind: 'chap', b: d.b, i, h, title: `${b.n} — chapter ${i + 1} (${h === 'read' ? 'read' : 'listened'})`, xp: { INT: h === 'read' ? 30 : 20 } }); break; }
    case 'chapundo': { const b = P.books.find(x => x.id === d.b); b.done[+d.i] = Math.max(0, b.done[+d.i] - 1); save(); bookSheet(d.b); break; }
    case 'addbook': { const n = prompt('Book or course name'); if (!n) return; const ch = +prompt('How many chapters / modules?', '10') || 10; P.books.push({ id: uid('b'), n, ch, done: Array(ch).fill(0) }); R(); break; }
    case 'test': testSheet(d.t); break;
    case 'tsave': saveTest(d.t); break;
    case 'reactgo': reactGo(); break;
    case 'tmgo': tmGo(); break;
    case 'tmreset': tmReset(); break;
    case 'cntgo': cntGo(); break;
    case 'cnttap': if (CNT.on) { CNT.n++; $('#cnt').textContent = CNT.n; if (navigator.vibrate) navigator.vibrate(15); } break;
    case 'stat': statSheet(d.s); break;
    case 'history': historySheet(); break;
    case 'undo': undoLog(d.id); break;
    case 'open8': location.href = '../'; break;
    case 'openmusic': location.href = '../music/'; break;
    case 'wpre': weekPlan(true); render(); toast('Plan refreshed'); break;
    case 'holdclaim': P.holdWon = Object.assign({}, P.holdWon, { [d.w]: 1 }); gain({ STR: 20, CHA: 10 }, { a: 'holdwin', n: '⏱ Won the weekly hold challenge' }, { nocap: true }); save(); render(); break;
    case 'dvplay': dvPlay(); break;
    case 'dvamen': dvAmen(); break;
    case 'dvtogether': proofSheet(actionSpec('praytogether')); break;
    case 'worship': TAB = 'worship'; closeSheet(); render(); window.scrollTo(0, 0); break;
    case 'famlog': break;
    case 'newplayer': onboarding(true, 'local'); closeSheet(); break;
    case 'obgo': obGo(!!d.add, d.m); break;
    case 'obmode': onboarding(false, d.m); break;
    case 'signin': signIn(); break;
    case 'pair': pairSheet(); break;
    case 'obcancel': if (P) render(); else onboarding(); break;
    case 'switch': DB.active = d.p; P = DB.players[d.p]; TAB = 'hero'; R(); toast('Playing as ' + P.name); break;
    case 'sharecode': shareCode(); break;
    case 'sharelink': if (navigator.share) navigator.share({ title: 'My Life Quest party card', url: d.u }).catch(() => { }); else { navigator.clipboard && navigator.clipboard.writeText(d.u).catch(() => { }); toast('Link copied'); } break;
    case 'importcode': { const c = prompt('Paste the party card link or code'); if (c) { const m = /card=([^&]+)/.exec(c); if (addCard(m ? m[1] : c.trim())) R(); } break; }
    case 'pcreate': Cloud.create().then(() => { toast('Party created — invite your spouse with the code'); say('party_join'); render(); }).catch(er => { toast('Could not create: ' + esc(er.message)); }); break;
    case 'pjoin': { const c = ($('#pjoin').value || '').trim().toUpperCase(); if (c.length !== 6) return toast('Enter the 6-letter code'); Cloud.join(c).then(() => { sessionStorage.removeItem('lq.join'); toast('Joined party ' + c); say('party_join'); render(); }).catch(er => toast(esc(er.message))); break; }
    case 'pinvite': { const u = location.origin + location.pathname + '#join=' + P.cloud.code, t = `Join my Life Quest party! Code: ${P.cloud.code}\n${u}`; if (navigator.share) navigator.share({ title: 'Life Quest party', text: t, url: u }).catch(() => { }); else { navigator.clipboard && navigator.clipboard.writeText(t).catch(() => { }); toast('Invite copied'); } break; }
    case 'prefresh': Cloud.push(true); Cloud.pull(true).then(render); break;
    case 'pstep': Cloud.rpc('lq_step', Object.assign(Cloud.auth(), { p_quest: d.q, p_idx: +d.i, p_val: el.checked })).then(() => Cloud.pull(true)).then(render).catch(er => toast(esc(er.message))); break;
    case 'pdel': if (confirm('Remove this party quest for everyone?')) Cloud.rpc('lq_del_quest', Object.assign(Cloud.auth(), { p_quest: d.q })).then(() => Cloud.pull(true)).then(render); break;
    case 'padd': sheet(`<h2>New party quest</h2><label class="small">Name<input id="pq-t" placeholder="e.g. Family beach day"></label><label class="small">Steps (one per line)<textarea id="pq-s" rows="4" placeholder="Pick a date\nPack food\nGo"></textarea></label><button class="btn" data-act="padddo">Create for the party</button>`); break;
    case 'padddo': { const t = $('#pq-t').value.trim(), st = $('#pq-s').value.split('\n').map(x => x.trim()).filter(Boolean); if (!t) return; Cloud.rpc('lq_add_quest', Object.assign(Cloud.auth(), { p_title: t, p_steps: st.length ? st : ['Done'] })).then(() => Cloud.pull(true)).then(() => { closeSheet(); render(); say('quest_accept'); }).catch(er => toast(esc(er.message))); break; }
    case 'cheer': Cloud.event(`${P.name} cheered ${d.n} 🎉`); gain({ CHA: 3 }, { a: 'cheer', n: 'Cheered ' + d.n }); toast('Cheer sent! +3 CHA'); Cloud.pull(true).then(render); break;
    case 'pleave': if (confirm('Leave the online party? This also deletes your cloud backup AND your Study Hall cloud library (books, Claude summaries, quizzes). Books saved on each device stay there.')) Cloud.rpc('lq_leave', Cloud.auth()).then(() => { P.cloud = null; Cloud.party = null; save(); render(); }); break;
    case 'reckey': navigator.clipboard && navigator.clipboard.writeText(recoveryKey()).catch(() => { }); sheet(`<h2>Recovery key</h2><p class="small">Keep this somewhere safe (e.g. Notes). On a new phone: More → Settings → Restore from cloud, and paste it. Anyone with this key can see your data.</p><textarea rows="4" readonly onclick="this.select()">${recoveryKey()}</textarea>`); break;
    case 'restore': { const k = prompt('Paste your recovery key'); if (!k) return; try { const o = JSON.parse(atob(k.trim().replace(/^LQR1\./, ''))); Cloud.rpc('lq_get_save', { p_member: o.m, p_secret: o.s }).then(r => { if (!r || !r.save || !r.save.player) return toast('No cloud backup found'); if (!confirm('Restore ' + r.save.player.name + ' from ' + new Date(r.at).toLocaleString() + '?')) return; const p = r.save.player; p.cloud = { member: o.m, secret: o.s, code: o.c }; DB.players[p.id] = p; DB.active = p.id; P = p; save(); render(); toast('Restored ' + esc(p.name)); }).catch(er => toast(esc(er.message))); } catch (e) { toast('That key is not valid'); } break; }
    case 'qnewplace': WK.qfor = d.q; closeSheet(); TAB = 'work'; WK.sub = 'map'; render(); placeSheet(null, { type: 'other' }); break;
    case 'dropcard': DB.cards = DB.cards.filter(c => c.id !== d.id); R(); break;
    case 'buy': { const l = P.loot.find(x => x.id === d.id); if (!l || P.gold < l.p) return; if (!confirm(`Spend ${l.p} Gold on “${l.n}”?`)) return; P.gold -= l.p; P.claimed.push({ n: l.n, p: l.p, t: Date.now() }); R(); say('loot'); celebrate('loot', 'Loot claimed!', `Enjoy: <b>${esc(l.n)}</b>. You earned it.`); break; }
    case 'dropl': P.loot = P.loot.filter(x => x.id !== d.id); R(); break;
    case 'addloot': { const n = $('#nl-n').value.trim(), p = +$('#nl-p').value; if (!n || !(p > 0)) return toast('Name and Gold price'); P.loot.push({ id: uid('l'), n, p }); R(); break; }
    case 'income': { const amt = +$('#in-amt').value, src = $('#in-src').value.trim() || 'Income'; if (!(amt > 0)) return; proofSheet({ kind: 'income', amt, src, title: `Income: ${src} ₱${fmt(amt)}`, xp: { CHA: 5, WIS: 2 }, g: Math.floor(amt / 100) }); break; }
    case 'seasons': seasonsSheet(); break;
    case 'sharecard': shareCard(d.q); break;
    case 'seasoncard': shareCard(null, true); break;
    case 'set': P.settings[d.k] = el.checked; R(); break;
    case 'link8': P.linkThe8 = el.checked; if (el.checked) importThe8(); R(); break;
    case 'export': download(`life-quest-backup-${dkey()}.json`, JSON.stringify(DB)); break;
    case 'import': { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json'; i.onchange = () => { const f = i.files[0]; if (!f) return; f.text().then(t => { try { const x = JSON.parse(t); if (!x.players) throw 0; if (!confirm('Replace all data on this phone with this backup?')) return; DB = x; P = DB.players[DB.active]; R(); toast('Backup restored'); } catch (e) { toast('Not a Life Quest backup'); } }); }; i.click(); break; }
    case 'print': TAB = 'hero'; render(); setTimeout(() => window.print(), 300); break;
  }
});
document.addEventListener('change', e => {
  const el = e.target, a = el.dataset.act, d = el.dataset; if (!a) return;
  if (el._busy) return; el._busy = 1; setTimeout(() => onChange(el, a, d), 0);
});
function onChange(el, a, d) {
  if (a === 'due') { qs(d.q).due = el.value; save(); }
  if (a === 'qplace') { const st = qs(d.q); st.place = el.value || null; if (!st.place) st.ph = 0; save(); questSheet(d.q); }
  if (a === 'qph') { qs(d.q).ph = Math.max(0, +el.value || 0); save(); render(); questSheet(d.q); }
  if (a === 'qnote') { qs(d.q).notes = el.value; save(); }
  if (a === 'bookch') { const b = P.books.find(x => x.id === d.b), n = clamp(+el.value || 1, 1, 300); b.done = b.done.slice(0, n).concat(Array(Math.max(0, n - b.done.length)).fill(0)); b.ch = n; save(); bookSheet(d.b); }
  if (a === 'meas') { const v = parseFloat(el.value); if (d.k === 'hcm') P.hcm = v || ''; else { const k = dkey(); let r = P.body.find(x => x.d === k); if (!r) P.body.push(r = { d: k }); r[d.k] = v; } save(); render(); }
  if (a === 'cap') { P.settings.cap = clamp(+el.value || 200, 50, 2000); save(); }
  if (a === 'examdate') { P.settings.examDate = el.value || '2027-09-01'; save(); weekPlan(true); render(); }
  if (a === 'hearthset') { P.settings.hearth = clamp(Math.round(+el.value || 7), 1, 60); save(); render(); }
  if (a === 'rename') { P.name = el.value.trim() || P.name; save(); render(); }
  if (a === 'hue') { P.hue = +el.value; save(); render(); }
  if (a === 'title') { P.title = el.value; save(); render(); }
}
$$('nav button').forEach(b => b.addEventListener('click', () => { TAB = b.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); }));

/* ---------- training tools ---------- */
const RT = { n: 0, res: [], t0: 0, to: 0, state: 'idle' };
function reactGo() {
  const el = $('#react'); if (!el) return;
  if (RT.state === 'idle' || RT.state === 'done') { RT.n = 0; RT.res = []; armRT(el); return; }
  if (RT.state === 'wait') { clearTimeout(RT.to); el.className = 'react early'; el.textContent = 'Too early! Tap to retry this round'; RT.state = 'early'; return; }
  if (RT.state === 'early') { armRT(el); return; }
  if (RT.state === 'go') {
    const ms = Math.round(performance.now() - RT.t0); RT.res.push(ms); RT.n++;
    if (RT.n >= 5) { const avg = Math.round(RT.res.reduce((a, b) => a + b, 0) / RT.res.length); el.className = 'react done'; el.textContent = `Average ${avg} ms (${RT.res.join(', ')}) — tap to go again`; $('#tres').value = avg; TOOLRES.react = avg; RT.state = 'done'; }
    else { el.className = 'react idle'; el.textContent = `${ms} ms — round ${RT.n + 1}/5, tap to continue`; RT.state = 'between'; }
    return;
  }
  if (RT.state === 'between') armRT(el);
}
function armRT(el) { el.className = 'react wait'; el.textContent = 'Wait for green…'; RT.state = 'wait'; RT.to = setTimeout(() => { el.className = 'react go'; el.textContent = 'TAP!'; RT.t0 = performance.now(); RT.state = 'go'; }, 1200 + Math.random() * 2500); }
const TM = { on: false, t0: 0, acc: 0, iv: 0 };
function tmGo() { if (TM.on) { TM.acc += performance.now() - TM.t0; TM.on = false; clearInterval(TM.iv); $('#tres').value = (TM.acc / 1000).toFixed(1); const tid = $('[data-act=tsave]') && $('[data-act=tsave]').dataset.t; if (tid) TOOLRES[tid] = +(TM.acc / 1000).toFixed(1); } else { TM.t0 = performance.now(); TM.on = true; TM.iv = setInterval(() => { const e = $('#tm'); if (!e) return clearInterval(TM.iv); e.textContent = ((TM.acc + performance.now() - TM.t0) / 1000).toFixed(1); }, 100); } }
function tmReset() { TM.on = false; TM.acc = 0; clearInterval(TM.iv); const e = $('#tm'); if (e) e.textContent = '0.0'; }
const CNT = { on: false, n: 0, iv: 0 };
function cntGo() { CNT.on = true; CNT.n = 0; $('#cnt').textContent = 0; let left = 60; $('#cntt').textContent = left; clearInterval(CNT.iv); CNT.iv = setInterval(() => { left--; const t = $('#cntt'); if (!t) { clearInterval(CNT.iv); return; } t.textContent = left; if (left <= 0) { clearInterval(CNT.iv); CNT.on = false; $('#tres').value = CNT.n; TOOLRES.ties = CNT.n; say('time_up'); } }, 1000); }

/* ---------- boot ---------- */
load();
if (location.hash.startsWith('#card=')) { const code = location.hash.slice(6); history.replaceState(null, '', location.pathname); if (P) addCard(code); else sessionStorage.setItem('lq.pendingcard', code); }
if (location.hash === '#party') { history.replaceState(null, '', location.pathname); TAB = 'party'; }
if (location.hash.startsWith('#health=')) { sessionStorage.setItem('lq.health', location.hash.slice(8)); history.replaceState(null, '', location.pathname); }
if (location.hash.startsWith('#join=')) { sessionStorage.setItem('lq.join', location.hash.slice(6).toUpperCase()); history.replaceState(null, '', location.pathname); TAB = 'party'; }
if (P) { importThe8(); importStudy(); importMusic(); const hq = sessionStorage.getItem('lq.health'); if (hq) { sessionStorage.removeItem('lq.health'); importHealth(hq); } const pc = sessionStorage.getItem('lq.pendingcard'); if (pc) { sessionStorage.removeItem('lq.pendingcard'); addCard(pc); } }
if (P && sessionStorage.getItem('lq.join') && !P.cloud) { TAB = 'party'; }
render();
{ const j = sessionStorage.getItem('lq.join'); if (j && P && !P.cloud) { const i = $('#pjoin'); if (i) i.value = j; toast('Tap Join to enter party ' + j); } }
setInterval(() => { if (!document.hidden && P && P.cloud) { Cloud.push(); if (TAB === 'party') Cloud.pull().then(() => render()); } }, 30000);
if (P && P.cloud) setTimeout(() => { Cloud.push(true); Cloud.pull(true); }, 1500);
if (P && !P.cloud && P.needCloud) setTimeout(() => Cloud.create().then(() => { P.needCloud = 0; save(); render(); }).catch(() => { }), 2000);
document.addEventListener('visibilitychange', () => { if (document.hidden && P && P.cloud) Cloud.push(true); if (!document.hidden && P) { importThe8(); importStudy(); importMusic(); render(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
window.LQ = { get P() { return P; }, get DB() { return DB; }, stats, level, gain, render, importThe8, importStudy: () => importStudy(), importMusic: () => importMusic(), holdChallenge: c => holdChallenge(c), holdSec: o => holdSec(o), weekPlan: f => weekPlan(f), tick, pollClaims: () => pollClaims(), alarmDays: n => alarmDays(n), briefingClips: () => briefingClips(), get WIT() { return WIT; } }; // for tests
})();
