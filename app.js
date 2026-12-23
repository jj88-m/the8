{
/* ============ utils ============ */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dkey = d => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = d => { d = new Date(d); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const startOfWeek = d => { d = new Date(d); d.setHours(0, 0, 0, 0); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return d; };
const fmtNum = n => (Math.round(n * 10) / 10).toString();

/* ============ catalog ============ */
const EX = window.EXDATA;
const CLIPS = new Set(window.CLIPS || []);
const SLOT = Object.fromEntries(EX.slots.map(s => [s.id, s]));
const GROUPS = ['Back & biceps', 'Chest, shoulders & triceps', 'Quads, hamstrings & glutes'];
const EQUIP = { bar: 'Pull-up bar', dipbars: 'Dip bars', parallettes: 'Parallettes', dumbbell: 'Dumbbells / kettlebell', band: 'Resistance band', chair: 'Sturdy chair or bench', wall: 'Clear wall space' };
let VAR = {};
function rebuildCatalog() {
  VAR = {};
  EX.variants.forEach(v => VAR[v.id] = v);
  (S.custom || []).forEach(c => VAR[c.id] = Object.assign({ custom: true, equip: [], steps: [] }, c));
}
const ladder = slot => EX.variants.filter(v => v.slot === slot).sort((a, b) => a.level - b.level);
const hasEquip = v => (v.equip || []).every(e => S.settings.equip[e] !== false);

/* ============ state ============ */
const LS = 'the8.state.v1', LSP = 'the8.player.v1';
function defaults() {
  return {
    v: 1, updatedAt: 0, welcomed: false,
    settings: { remind: true, remindVoice: true, voice: true, vol: 0.9, beep: true, warmup: true, rest: 90, upRule: 2, unit: 'kg', inc: 2, wake: true, coach: true, tempo: 'beginner', tempoC: { ecc: 3, bot: 1, con: 2, top: 1 }, music: true, coachLvl: 'full', tips: true, breath: true, autoRest: true, big: false, q3d: 'auto', stepsOpen: true, remindAt: '18:00', cooldown: true, precheck: true,
      equip: { bar: true, dipbars: true, parallettes: true, dumbbell: true, chair: true, wall: true, band: true } },
    levels: { pullup: 'neg-pullup', row: 'bent-row', pushup: 'incline-pushup', dip: 'bench-dip', pike: 'incline-pike', squat: 'squat', split: 'supported-split', rdl: 'hip-hinge' },
    weights: {},
    routines: [
      { id: 'r8', name: 'The 8 — Full body', items: ['pullup', 'pushup', 'squat', 'row', 'dip', 'split', 'pike', 'rdl'].map(s => ({ id: uid('i'), ref: 'slot:' + s, sets: 3, rest: 90 })) },
      { id: 'rback', name: 'Back & biceps', items: ['pullup', 'row'].map(s => ({ id: uid('i'), ref: 'slot:' + s, sets: 4, rest: 90 })) },
      { id: 'rpush', name: 'Chest, shoulders & triceps', items: ['pushup', 'dip', 'pike'].map(s => ({ id: uid('i'), ref: 'slot:' + s, sets: 4, rest: 90 })) },
      { id: 'rlegs', name: 'Legs', items: ['squat', 'split', 'rdl'].map(s => ({ id: uid('i'), ref: 'slot:' + s, sets: 4, rest: 75 })) },
      ...isoRoutines(),
      lsitRoutine(),
      cxRoutine(),
      hvRoutine(),
    ],
    schedule: { 1: 'r8', 3: 'r8', 5: 'r8' },
    custom: [], sessions: [], body: [],
    profile: { name: '', age: '', sex: 'm', hcm: '', goal: '', setup: false, protLo: 1, protHi: 1.5 }, cal: {}, plan: { adj: {} }, day: {}, photos: [],
  };
}
let S;
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { }
  S = migrate(s || defaults());
}
function hvRoutine() { // Chris Hemsworth's vacation routine: bands + kettlebell, 17 moves, minimal rest
  const it = v => ({ id: uid('i'), ref: 'ex:' + v, sets: 2, rest: 15 });
  return { id: 'rhv', skill: 'hv', circuit: { roundRest: 120 }, name: 'Hemsworth vacation routine — bands & kettlebell', items: ['hv-curl', 'hv-revfly', 'hv-sidebend', 'hv-farmer', 'hv-kickback', 'hv-abduct', 'hv-chestfly', 'hv-pallof', 'hv-row', 'hv-punch', 'hv-hkpress', 'hv-chop', 'hv-pushclimb', 'hv-vup', 'hv-hyper', 'hv-extrot', 'hv-deadbug'].map(it) };
}
function cxRoutine() { // Centr reel: one piece of equipment, 7 moves × 10, all continuous; the reel does 10 rounds
  const it = v => ({ id: uid('i'), ref: 'ex:' + v, sets: 5, rest: 0 });
  return { id: 'rcx', skill: 'complex', circuit: { roundRest: 90 }, name: 'Dumbbell complex — 7 moves × 10, back to back', items: ['cx-curl', 'cx-press', 'cx-tri', 'cx-squat', 'cx-lunge', 'cx-row', 'cx-twist'].map(it) };
}
function lsitRoutine(stage) { // "How I got my L-sit in 4 months": 8 drills, then the L-sit hold at your current stage
  const it = (v, sets, rest) => ({ id: uid('i'), ref: 'ex:' + v, sets, rest });
  return { id: 'rlsit', skill: 'lsit', name: 'L-sit Path — 8 drills + L-sit (Tue & Sat)', items: [it('ls-stretch', 2, 15), it('ls-toetap', 2, 30), it('ls-hop', 3, 45), it('ls-floatback', 3, 60), it('ls-fold', 3, 60), it('ls-legraise', 3, 45), it('ls-slraise', 2, 45), it('ls-hiplift', 3, 60), it(stage || 'lsit-tuck', 3, 60)] };
}
const LSIT_STAGES = ['lsit-tuck', 'lsit-one', 'lsit-full'];
function lsitAfterSession(sess) { // every set of the current stage reached its top time → move to the next stage
  const r = S.routines.find(x => x.id === 'rlsit'); if (!r) return '';
  const it = r.items.find(i => LSIT_STAGES.includes(i.ref.slice(3))); if (!it) return '';
  const cur = it.ref.slice(3), k = LSIT_STAGES.indexOf(cur), e = (sess.ex || []).find(x => x.v === cur), v = VAR[cur];
  if (!e || !e.sets.length || k === LSIT_STAGES.length - 1 || !e.sets.every(st => (st.s || 0) >= v.max)) return '';
  const nx = LSIT_STAGES[k + 1]; it.ref = 'ex:' + nx; S.lsitStage = nx; return `L-sit level up: ${v.name} → ${VAR[nx].name}`;
}
function isoRoutines() { // from the "Top Challenger" isometrics video: 3 sessions a week, ~15 min, 4 rounds each
  const it = (v, sets, rest) => ({ id: uid('i'), ref: 'ex:' + v, sets, rest });
  return [
    { id: 'riso-a', iso: 2, name: 'Holds A (Mon & Fri) — push-up, split squat, L-sit', items: [it('pushup-hold', 4, 60), it('split-hold', 8, 30), it('lsit-chair', 4, 60)] },
    { id: 'riso-b', iso: 2, name: 'Holds B (Wed) — overcoming, hollow, handstand', items: [it('door-press', 5, 20), it('towel-pull', 5, 20), it('hollow-hold', 4, 45), it('wall-hs', 4, 60)] },
    { id: 'riso-5', iso: 2, name: '5-minute holds (busy or post-duty day)', items: [it('pushup-hold', 1, 30), it('split-hold', 2, 20), it('door-press', 5, 15)] },
    { id: 'riso-snack', iso: 2, name: '1-minute hold snack (on duty)', items: [it('pushup-hold', 1, 15), it('door-press', 3, 10)] },
  ];
}
function migrate(s) {
  const d = defaults();
  s.settings = Object.assign({}, d.settings, s.settings || {});
  s.settings.equip = Object.assign({}, d.settings.equip, (s.settings && s.settings.equip) || {});
  s.levels = Object.assign({}, d.levels, s.levels || {});
  for (const k of ['weights', 'schedule']) s[k] = s[k] || {};
  for (const k of ['routines', 'custom', 'sessions', 'body']) s[k] = Array.isArray(s[k]) ? s[k] : [];
  if (!s.routines.length) s.routines = d.routines;
  if ((s.isoV || (s.isoV1 ? 1 : 0)) < 3) { s.isoV = 3; s.routines = s.routines.filter(r => !r.iso).concat(isoRoutines()); } // v2 follows the video's narration
  if (!s.hvV) { s.hvV = 1; if (!s.routines.some(r => r.id === 'rhv')) s.routines.push(hvRoutine()); }
  if (!s.cxV) { s.cxV = 1; if (!s.routines.some(r => r.id === 'rcx')) s.routines.push(cxRoutine()); }
  if (!s.lsitV) { s.lsitV = 1; if (!s.routines.some(r => r.id === 'rlsit')) s.routines.push(lsitRoutine()); for (const day of [2, 6]) if (!s.schedule[day]) s.schedule[day] = 'rlsit'; }
  s.profile = Object.assign({}, d.profile, s.profile || {}); if (!s.profile.name && s.sessions.length) s.profile.name = 'JJ';
  s.cal = s.cal || {}; s.day = s.day || {}; s.photos = s.photos || []; s.plan = Object.assign({ adj: {} }, s.plan || {});
  return s;
}
let saveT = 0;
function save(opts = {}) {
  S.updatedAt = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { }
  clearTimeout(saveT); saveT = setTimeout(() => Sync.push(opts.months), 1500);
}

/* ============ cloud sync (Claude artifact db, when available) ============ */
const Sync = {
  db: null, uid: null, status: 'local', busy: false, again: false, dirty: new Set(),
  async init() {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      this.db = db; this.uid = id;
      const col = db.collection('data/users/' + id);
      const snap = await col.get();
      let main = null; const remoteSessions = [];
      snap.docs.forEach(d => { const x = d.data(); if (!x) return; if (d.id === 'main') main = x; else if (d.id.startsWith('s-')) remoteSessions.push(...(x.list || [])); });
      let changed = false;
      if (main && (main.updatedAt || 0) > (S.updatedAt || 0)) {
        const keep = S.sessions; Object.assign(S, main); S.sessions = keep; changed = true;
      }
      const have = new Set(S.sessions.map(x => x.id));
      remoteSessions.forEach(x => { if (!have.has(x.id)) { S.sessions.push(x); changed = true; } });
      S.sessions.sort((a, b) => a.start - b.start);
      S = migrate(S); rebuildCatalog();
      this.status = 'cloud';
      if (changed) { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { } render(); }
      // push anything only local
      const months = new Set(S.sessions.map(x => monthKey(x.start)));
      months.forEach(m => this.dirty.add(m)); this.push();
    } catch (e) { this.status = 'local'; }
  },
  async push(months) {
    if (!this.db) return;
    if (months) months.forEach(m => this.dirty.add(m));
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      const base = 'data/users/' + this.uid + '/';
      const { sessions, ...main } = S;
      await this.db.doc(base + 'main').set(JSON.parse(JSON.stringify(main)));
      for (const m of [...this.dirty]) {
        this.dirty.delete(m);
        const list = S.sessions.filter(x => monthKey(x.start) === m);
        await this.db.doc(base + 's-' + m).set({ list: JSON.parse(JSON.stringify(list)) });
      }
      this.status = 'cloud';
    } catch (e) { this.status = 'error'; }
    this.busy = false;
    if (this.again) { this.again = false; this.push(); }
  },
};
const monthKey = t => dkey(t).slice(0, 7);

/* ============ voice (Kokoro "Heart" clips) ============ */
const Voice = {
  ctx: null, gain: null, buf: {}, q: Promise.resolve(), tok: 0, cur: null,
  unlock() {
    try { if (S.settings.music && navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { }
    try {
      if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); }
      this.ctx.resume && this.ctx.resume();
      // tiny silent buffer to fully unlock iOS
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
    } catch (e) { this.ctx = null; }
  },
  async load(id) {
    if (!CLIPS.has(id) || !this.ctx) return null;
    if (this.buf[id]) return this.buf[id];
    this.buf[id] = (async () => {
      const r = await fetch('audio/' + id + '.mp3'); const ab = await r.arrayBuffer();
      return await new Promise((ok, no) => this.ctx.decodeAudioData(ab, ok, no));
    })().catch(() => null);
    return this.buf[id];
  },
  preload(ids) { ids.forEach(id => this.load(id)); },
  say(ids, { interrupt = false } = {}) {
    if (!S.settings.voice) return;
    if (interrupt) this.stop();
    const tok = this.tok;
    ids = ids.filter(id => CLIPS.has(id));
    this.q = this.q.then(async () => {
      for (const id of ids) {
        if (tok !== this.tok) return;
        const b = await this.load(id); if (!b || tok !== this.tok) continue;
        await new Promise(res => {
          try {
            this.gain.gain.value = S.settings.vol;
            const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.gain); s.onended = res; this.cur = s; s.start(0);
            setTimeout(res, b.duration * 1000 + 400);
          } catch (e) { res(); }
        });
        await new Promise(r => setTimeout(r, 120));
      }
    });
  },
  stop() { this.tok++; try { this.cur && this.cur.stop(); } catch (e) { } this.q = Promise.resolve(); },
  beep(freq = 880, dur = .12) {
    if (!S.settings.beep || !this.ctx) return;
    try {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(.0001, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(.35 * S.settings.vol, this.ctx.currentTime + .01);
      g.gain.exponentialRampToValueAtTime(.0001, this.ctx.currentTime + dur); o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + dur + .02);
    } catch (e) { }
  },
};
let wake = null;
async function wakeOn() { if (!S.settings.wake || !navigator.wakeLock) return; try { wake = await navigator.wakeLock.request('screen'); } catch (e) { } }
function wakeOff() { try { wake && wake.release(); } catch (e) { } wake = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P) wakeOn(); });

/* ============ training logic ============ */
function resolve(item) {
  if (item.ref.startsWith('slot:')) { const slot = item.ref.slice(5); return VAR[S.levels[slot]] || ladder(slot)[0]; }
  return VAR[item.ref.slice(3)] || null;
}
const unit = () => S.settings.unit;
function historyFor(vid) {
  const out = [];
  S.sessions.forEach(s => s.ex.forEach(e => { if (e.v === vid && e.sets.length) out.push({ t: s.start, sets: e.sets }); }));
  return out;
}
function lastSets(vid) { const h = historyFor(vid); return h.length ? h[h.length - 1].sets : null; }
function setVal(v, st) { return v.type === 'time' ? (st.s || 0) : (st.r || 0); }
function nextVariant(v) {
  if (v.custom || !v.slot) return null;
  return ladder(v.slot).find(x => x.level > v.level && hasEquip(x) && !(x.id === 'db-press')) || null;
}
function readiness(vid) {
  const v = VAR[vid]; if (!v) return null;
  const h = historyFor(vid).slice(-S.settings.upRule);
  if (h.length < S.settings.upRule) return null;
  const top = v.type === 'time' || !usePlan() ? v.max : Math.min(v.max, Math.max(v.min, GOALS[prof().goal].top)); // strength levels up sooner (fewer, harder reps)
  const ok = h.every(x => x.sets.length >= 2 && x.sets.every(st => setVal(v, st) >= top || (st.e === 1 && setVal(v, st) >= top - 2))); // every set rated easy counts 2 reps early
  if (!ok) return null;
  if (v.load) return { kind: 'weight', v };
  const n = nextVariant(v);
  return n ? { kind: 'level', v, next: n } : null;
}
function slotReadiness() {
  const out = [];
  EX.slots.forEach(s => { const r = readiness(S.levels[s.id]); if (r) out.push(Object.assign({ slot: s.id }, r)); });
  return out;
}
function estMinutes(r) {
  let t = S.settings.warmup ? EX.warmup.reduce((a, w) => a + w.secs, 0) : 0;
  r.items.forEach(it => { const v = resolve(it); if (!v) return; const work = v.type === 'time' ? v.max : v.max * (r.circuit ? 2.5 : 3.5) * (v.perSide ? 2 : 1); t += it.sets * (work + (r.circuit ? 5 : 15)) + (r.circuit ? 0 : (it.sets - 1) * it.rest + 30); });
  if (r.circuit) t += (Math.max(...r.items.map(i => i.sets)) - 1) * r.circuit.roundRest;
  return Math.round(t / 60);
}
function todayRoutine(d = new Date()) { if (usePlan()) { const p = planFor(d); return p && p.t === 'work' ? S.routines.find(r => r.id === p.rid) || null : null; } const id = S.schedule[d.getDay()]; return S.routines.find(r => r.id === id) || null; }
function weekCount(ws) { const we = new Date(ws); we.setDate(we.getDate() + 7); return S.sessions.filter(s => s.start >= ws.getTime() && s.start < we.getTime()).length; }
function streakWeeks() {
  const target = Math.max(1, Object.keys(S.schedule).filter(k => S.schedule[k]).length);
  let ws = startOfWeek(new Date()), n = 0;
  if (weekCount(ws) >= target) n++;
  for (let i = 0; i < 200; i++) { ws.setDate(ws.getDate() - 7); if (weekCount(ws) >= target) n++; else break; }
  return n;
}
function bestSet(vid) {
  const v = VAR[vid]; let best = null;
  historyFor(vid).forEach(h => h.sets.forEach(st => {
    const score = v.load ? (st.w || 0) * 1000 + (st.r || 0) : setVal(v, st);
    if (!best || score > best.score) best = { score, st };
  }));
  return best && best.st;
}
function setText(v, st) {
  if (!st) return '—';
  if (v.type === 'time') return st.s + 's';
  return st.r + (v.perSide ? '/side' : '') + (v.load && st.w ? ' × ' + fmtNum(st.w) + unit() : '');
}

/* ============ illustrations ============ */
const FIGS = new Set([...EXDATA.variants.filter(v => (!v.iso && !v.skill) || v.pic).map(v => v.id), ...EXDATA.warmup.filter(w => !w.nopic).map(w => w.id), ...(EXDATA.cooldown || []).map(w => w.id), ...(EXDATA.orset || []).map(w => w.id)]);
function art(vid, cls = '', anim = false) {
  // pre-rendered pictures of the 3D anatomy figure (start and end of the move); animated ones cross-fade between the two
  if (vid && FIGS.has(vid)) return `<span class="art pic ${cls}" role="img" aria-label="${esc(VAR[vid]?.name || 'Exercise')}"><img src="figs/${vid}-1.webp" alt="" decoding="async">${anim ? `<img class="pic-a" src="figs/${vid}-0.webp" alt="" decoding="async">` : ''}</span>`;
  if (vid && Art.has(vid)) { const s = Art.svg(vid, anim ? 0 : 1, cls); return anim ? s.replace('<svg ', '<svg data-anim="1" ') : s; }
  const v = VAR[vid]; const ini = v ? v.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?';
  return `<svg class="art ${cls}" viewBox="0 -16 220 172" role="img" aria-label="Custom exercise"><rect x="60" y="10" width="100" height="110" rx="22" fill="var(--card2)"/><text x="110" y="82" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="48" fill="var(--accent)">${esc(ini)}</text></svg>`;
}
const ICONS = {
  today: '<path d="M4 7h16M7 3v4m10-4v4M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/><path d="M9 14l2 2 4-4"/>',
  routines: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plan: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2"/>',
  body: '<circle cx="12" cy="4.5" r="2"/><path d="M8 9h8l-1 5h-6zM9.5 14 9 21m5.5-7 .5 7M3 12h18" />',
  progress: '<path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-6"/>',
  guide: '<circle cx="12" cy="5" r="2"/><path d="M12 7v6m0 0-4 7m4-7 4 7M7 10l5-2 5 2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.3 3h-4l-.3 2.7a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.3 2.7h4l.3-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

/* ============ routing / render ============ */
const TABS = [['today', 'Today'], ['plan', 'Plan'], ['body', 'Body'], ['progress', 'Progress'], ['guide', 'Guide'], ['settings', 'Settings']];
const UI = { guideVar: {} };
function route() { return (location.hash || '#today').slice(1) || 'today'; }
function go(h) { if (location.hash.slice(1) === h) render(); else location.hash = h; }
function render() {
  const r = route(), base = r.split('-')[0];
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button class="tab" data-act="tab" data-k="${k}" ${base === k ? 'aria-current="page"' : ''}>${ico(k)}<span>${l}</span></button>`).join('');
  autoReview();
  const views = { report: vReport, today: vToday, plan: vPlan, body: vBody, routines: vRoutines, routine: vRoutineEdit, progress: vProgress, guide: vGuide, settings: vSettings };
  $('#app').innerHTML = (views[base] || vToday)(r.slice(base.length + 1));
  Art.animate(); mount3d($('#app'));
  if (base === 'progress') drawCharts();
  loadPhotos($('#app'));
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

function vToday() {
  const now = new Date(), r = todayRoutine(now), h = now.getHours();
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const ws = startOfWeek(now), doneDays = new Set(S.sessions.map(s => dkey(s.start)));
  const doneToday = doneDays.has(dkey(now));
  const saved = getSavedPlayer();
  const pd = usePlan() ? planFor(now) : null;
  let html = `<div class="top"><div><p class="muted small">${fmtDate(now)}</p><h1>${greet}${prof().name ? ', ' + esc(prof().name) : ''}</h1></div></div>`;
  if (!prof().setup) html += `<section class="card" style="border-color:var(--accent)"><h3>Make the plan yours</h3><p class="small muted" style="margin:6px 0 10px">Your measurements, your goal (lean, bulk or strength) and a monthly calendar built around your duty days.</p><button class="btn pri sm" data-act="setup">Set up my plan</button></section>`;
  if (S.plan.lastReview && S.plan.lastReview.wk === isoWeek(now) && !S.plan.seenReview) html += `<section class="card"><div class="row between"><h3>Weekly check-in</h3><button class="btn sm ghost" data-act="seenreview">✕</button></div><p class="small" style="margin-top:6px">${esc(S.plan.lastReview.verdict)}</p><button class="btn sm" style="margin-top:8px" data-act="go" data-h="plan">Details</button></section>`;
  if (!S.welcomed) html += `<div class="card" style="border-color:var(--accent)"><h3>Your plan is set</h3><p class="small muted" style="margin:6px 0 10px">The 8 exercises from the video, full body on Mon / Wed / Fri, starting at beginner levels. Every move has a ladder of easier and harder versions, and the app tells you when to level up. Change anything in Routines or Guide.</p><button class="btn sm" data-act="welcomed">Got it</button></div>`;
  if (saved) html += `<div class="card row between"><div><h3>Workout in progress</h3><p class="small muted">${esc(saved.name)} · exercise ${Math.min(saved.i + 1, saved.plan.length)} of ${saved.plan.length}</p></div><div class="row"><button class="btn sm ghost" data-act="discard">Discard</button><button class="btn pri sm" data-act="resume">Resume</button></div></div>`;
  if (!S.testedAt && !saved) html += `<section class="card" style="border-color:var(--accent)"><div class="hero"><div class="stack"><span class="chip hot">Day 1</span><h2 style="margin:0">Max-rep test</h2><p class="muted small">One set of each move to true failure (about 20 min). The app uses your numbers to pick the right starting version of all 8.</p></div>${art('pushup', '', true)}</div><button class="btn pri big" style="margin-top:12px" data-act="starttest">Start the test</button></section>`;
  if (deloadWeek(now)) html += `<section class="card" style="border-color:var(--ok)"><span class="chip ok">Lighter week</span><p class="small" style="margin-top:6px">${S.plan.deloadWk === isoWeek(now) ? 'Your reps dipped on several moves, so' : 'Every 7th week'} this week every workout has one set less. Muscles grow back stronger when you ease off now and then.</p></section>`;
  if (pd && pd.t !== 'work' && pd.t !== 'rest' && !doneToday) html += planDayCard(pd, now);
  else if (r) {
    html += `<section class="card"><div class="hero"><div class="stack"><span class="chip ${doneToday ? 'ok' : 'hot'}">${doneToday ? 'Done today ✓' : pd && pd.lightTag ? 'Today · light' : 'Today'}</span><h2 style="margin:0">${esc(r.name)}</h2><p class="muted">${r.items.length} exercises · about ${estMinutes(r)} min</p></div>${art(resolve(r.items[0])?.id, '', true)}</div>
      ${pd && pd.lightTag ? '<p class="small muted" style="margin-top:8px">First workout after a multi-day duty: one set less on each exercise.</p>' : ''}<button class="btn pri big" style="margin-top:12px" data-act="start" data-r="${r.id}" ${pd && pd.lightTag ? 'data-light="1"' : ''}>${doneToday ? 'Train again' : 'Start workout'}</button></section>`;
  } else {
    let next = null; for (let i = 1; i <= 14; i++) { const d = new Date(now); d.setDate(d.getDate() + i); if (todayRoutine(d)) { next = d; break; } }
    html += `<section class="card"><span class="chip">Rest day</span><h2 style="margin:8px 0 4px">${pd && pd.why ? 'Rest day ' + esc(pd.why) : 'Recover and come back stronger'}</h2><p class="muted">${next ? 'Next workout: ' + DAYS[next.getDay()] + ' — ' + esc(todayRoutine(next).name) : 'No days scheduled yet.'}</p><button class="btn big" style="margin-top:12px" data-act="pickstart">Train anyway</button></section>`;
  }
  html += `<div class="week" aria-label="This week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(ws); d.setDate(d.getDate() + i); const k = dkey(d), sch = todayRoutine(d); return `<div class="day ${k === dkey(now) ? 'today' : ''} ${doneDays.has(k) ? 'done' : ''} ${sch ? '' : 'rest'}">${DAYS[d.getDay()][0]}<span class="d">${d.getDate()}</span><span class="dot"></span></div>`; }).join('')}</div>`;
  html += weekReportCard();
  html += lqPlanCard();
  if (pd && pd.t === 'duty' && S.routines.some(x => x.id === 'riso-snack')) html += `<button class="card list-btn row between" data-act="start" data-r="riso-snack" style="display:flex;width:100%;text-align:left"><div><b>⏱ 1-minute hold snack</b><p class="tiny muted">On duty: a push-up hold and 3 doorframe pushes between cases</p></div><span class="chip">▶</span></button>`;
  html += holdsCard();
  html += lqCard();
  html += dailyCard();
  html += `<button class="card list-btn row between" data-act="mobility" style="display:flex;width:100%;text-align:left"><div><b>🌙 Evening mobility</b><p class="tiny muted">5–6 min: hips, hamstrings, back, chest — good after long surgeries</p></div><span class="chip">▶</span></button>`;
  html += `<button class="card list-btn row between" data-act="orset" style="display:flex;width:100%;text-align:left"><div><b>After a long case</b><p class="tiny muted">5 min for neck, upper back and low back</p></div><span class="chip">▶</span></button>`;
  tooHard().forEach(x => { html += `<div class="card row between"><div class="row"><div class="thumb">${art(x.prev.id)}</div><div><b>${esc(SLOT[x.slot].name)} feels too hard</b><p class="small muted">You rated the last two sessions hard and missed the rep range. Try ${esc(x.prev.name)} for a while.</p></div></div><button class="btn sm" data-act="setlevel" data-slot="${x.slot}" data-v="${x.prev.id}">Switch</button></div>`; });
  const ready = slotReadiness();
  if (ready.length) html += `<h3 style="margin:22px 0 8px">Ready to level up</h3>` + ready.map(x => `<div class="card row between"><div class="row"><div class="thumb">${art(x.kind === 'level' ? x.next.id : x.v.id)}</div><div><b>${esc(SLOT[x.slot].name)}</b><p class="small muted">${x.kind === 'level' ? 'Move to ' + esc(x.next.name) : 'Add ' + S.settings.inc + unit() + ' to ' + esc(x.v.name)}</p></div></div><button class="btn pri sm" data-act="levelup" data-slot="${x.slot}">${x.kind === 'level' ? 'Level up' : 'Add weight'}</button></div>`).join('');
  const total = S.sessions.length;
  html += `<div class="stats" style="margin-top:18px"><div class="stat"><div class="num">${weekCount(ws)}</div><div class="tiny muted">this week</div></div>${usePlan() ? `<div class="stat"><div class="num">${planStreak()}</div><div class="tiny muted">planned in a row</div></div>` : `<div class="stat"><div class="num">${streakWeeks()}</div><div class="tiny muted">week streak</div></div>`}<div class="stat"><div class="num">${total}</div><div class="tiny muted">workouts</div></div></div>`;
  if (r) html += `<h3 style="margin:22px 0 8px">Today's exercises</h3><div class="card">${r.items.map(it => exRow(it)).join('')}</div>`;
  return html;
}
function exRow(it) {
  const v = resolve(it); if (!v) return '';
  const last = lastSets(v.id);
  const tgt = v.type === 'time' ? `${v.min}–${v.max}s hold` : `${v.min === v.max ? v.max : v.min + '–' + v.max} reps${v.perSide ? ' each side' : ''}`;
  return `<div class="exrow"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="small muted">${it.sets} × ${tgt}${v.load && S.weights[v.id] ? ' · ' + fmtNum(S.weights[v.id]) + unit() : ''}</p></div><span class="tiny muted">${last ? 'last ' + last.map(st => v.type === 'time' ? st.s : st.r).join('·') : 'new'}</span></div>`;
}

function vRoutines() {
  let html = `<div class="top"><h1>Routines</h1><button class="btn pri sm" data-act="newroutine">+ New</button></div>`;
  html += `<section class="card"><h3>Weekly schedule</h3><p class="small muted" style="margin:2px 0 6px">Pick a routine for each day, or leave it as a rest day.</p>${[1, 2, 3, 4, 5, 6, 0].map(d => `<div class="setrow"><b>${DAYS[d]}</b><select style="max-width:62%" data-chg="sched" data-d="${d}" aria-label="${DAYS[d]} routine"><option value="">Rest</option>${S.routines.filter(r => !r.hidden).map(r => `<option value="${r.id}" ${S.schedule[d] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>`).join('')}</section>`;
  html += S.routines.filter(r => !r.hidden).map(r => `<section class="card"><div class="row between"><div><h3>${esc(r.name)}</h3><p class="small muted">${r.circuit ? Math.max(...r.items.map(i => i.sets)) + ' rounds of ' : ''}${r.items.length} exercises · ~${estMinutes(r)} min · ${Object.keys(S.schedule).filter(k => S.schedule[k] === r.id).map(k => DAYS[k]).join(', ') || 'not scheduled'}</p></div></div>
    <div class="row wrap" style="margin:10px 0 4px;gap:4px">${r.items.map(it => `<div class="thumb" title="${esc(resolve(it)?.name)}">${art(resolve(it)?.id)}</div>`).join('')}</div>
    <div class="row wrap" style="margin-top:10px"><button class="btn pri sm" data-act="start" data-r="${r.id}">Start</button><button class="btn sm" data-act="go" data-h="routine-${r.id}">Edit</button><button class="btn sm ghost" data-act="duproutine" data-r="${r.id}">Duplicate</button>${S.routines.length > 1 ? `<button class="btn sm ghost" data-act="delroutine" data-r="${r.id}">Delete</button>` : ''}</div></section>`).join('');
  html += `<div class="top" style="margin-top:26px"><h2 style="margin:0">My exercises</h2><button class="btn sm" data-act="customform">+ Add</button></div>`;
  html += S.custom.length ? `<div class="card">${S.custom.map(c => `<div class="exrow"><div class="thumb">${art(c.id)}</div><div><b>${esc(c.name)}</b><p class="small muted">${c.type === 'time' ? c.min + '–' + c.max + 's' : c.min + '–' + c.max + ' reps'}${c.load ? ' · weighted' : ''}${c.perSide ? ' · each side' : ''}</p></div><div class="row"><button class="btn sm ghost" data-act="customform" data-id="${c.id}">Edit</button></div></div>`).join('')}</div>`
    : `<div class="card empty">Add your own moves (planks, curls, anything) and drop them into any routine.</div>`;
  return html;
}

function vRoutineEdit(id) {
  const r = S.routines.find(x => x.id === id);
  if (!r) return `<div class="empty">Routine not found. <button class="btn sm" data-act="go" data-h="routines">Back</button></div>`;
  const rests = [30, 45, 60, 75, 90, 120, 150, 180];
  return `<div class="top"><button class="btn sm ghost" data-act="go" data-h="routines">‹ Routines</button><button class="btn pri sm" data-act="start" data-r="${r.id}">Start</button></div>
  <label class="f" for="rname">Routine name</label><input id="rname" type="text" value="${esc(r.name)}" data-chg="rname" data-r="${r.id}" maxlength="60">
  <p class="small muted" style="margin:10px 0 14px">${r.items.length} exercises · about ${estMinutes(r)} min. Items marked “follows your level” use whatever version you're on in the Guide.</p>
  ${r.items.map((it, i) => { const v = resolve(it); return `<section class="card"><div class="row"><div class="thumb">${art(v?.id)}</div><div class="grow"><b>${esc(v ? v.name : 'Missing exercise')}</b><p class="tiny muted">${it.ref.startsWith('slot:') ? 'Follows your ' + esc(SLOT[it.ref.slice(5)].name) + ' level' : 'Fixed exercise'}</p></div>
    <button class="btn icon sm ghost" aria-label="Move up" data-act="mv" data-r="${r.id}" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button class="btn icon sm ghost" aria-label="Move down" data-act="mv" data-r="${r.id}" data-i="${i}" data-d="1" ${i < r.items.length - 1 ? '' : 'disabled'}>↓</button></div>
    <div class="row wrap" style="margin-top:10px;gap:14px"><div class="row"><span class="small muted">Sets</span><button class="btn icon sm" aria-label="Fewer sets" data-act="sets" data-r="${r.id}" data-i="${i}" data-d="-1">−</button><b class="num" style="font-size:24px;width:22px;text-align:center">${it.sets}</b><button class="btn icon sm" aria-label="More sets" data-act="sets" data-r="${r.id}" data-i="${i}" data-d="1">+</button></div>
    <div class="row"><span class="small muted">Rest</span><select data-chg="irest" data-r="${r.id}" data-i="${i}" style="width:100px">${rests.map(s => `<option value="${s}" ${it.rest === s ? 'selected' : ''}>${mmss(s)}</option>`).join('')}</select></div>
    <button class="btn sm ghost" data-act="rmitem" data-r="${r.id}" data-i="${i}">Remove</button></div></section>`; }).join('')}
  <button class="btn big" data-act="additem" data-r="${r.id}">+ Add exercise</button>`;
}

function vProgress() {
  const now = new Date(), month = S.sessions.filter(s => monthKey(s.start) === monthKey(now)).length;
  const reps = S.sessions.reduce((a, s) => a + s.ex.reduce((b, e) => b + e.sets.reduce((c, st) => c + (st.r || 0), 0), 0), 0);
  const done = new Set(S.sessions.map(s => dkey(s.start)));
  const start = startOfWeek(now); start.setDate(start.getDate() - 7 * 12);
  let cells = '';
  for (let i = 0; i < 91; i++) { const d = new Date(start); d.setDate(d.getDate() + i); cells += `<i class="${done.has(dkey(d)) ? 'on' : ''} ${d > now ? 'fut' : ''}" title="${fmtDate(d)}"></i>`; }
  let html = `<div class="top"><h1>Progress</h1></div>
  <div class="stats"><div class="stat"><div class="num">${S.sessions.length}</div><div class="tiny muted">workouts</div></div><div class="stat"><div class="num">${month}</div><div class="tiny muted">this month</div></div><div class="stat"><div class="num">${reps > 9999 ? Math.round(reps / 1000) + 'k' : reps}</div><div class="tiny muted">total reps</div></div></div>
  <section class="card" style="margin-top:14px"><h3>Last 13 weeks</h3><p class="tiny muted" style="margin-bottom:8px">Each column is a week, Monday at the top.</p><div class="heat" style="grid-template-rows:repeat(7,auto);grid-auto-flow:column;grid-template-columns:none">${cells}</div></section>
  <section class="card"><h3>Muscles this week</h3>${bodyMap(muscleScores(S.sessions.filter(s => s.start >= startOfWeek(now).getTime() && !s.test).flatMap(s => s.ex)))}</section>
  <h2 style="margin-top:22px">Your 8</h2>`;
  html += EX.slots.map(s => { const v = VAR[S.levels[s.id]]; const b = bestSet(v.id); const h = historyFor(v.id); return `<button class="card list-btn" data-act="progsheet" data-v="${v.id}" style="display:block;width:100%"><div class="row"><div class="thumb">${art(v.id)}</div><div class="grow"><b>${esc(s.name)}</b><p class="small muted">${esc(v.name)} · level ${v.level}</p></div><div style="text-align:right"><p class="tiny muted">best</p><b class="num" style="font-size:22px">${setText(v, b)}</b><p class="tiny muted">${h.length} session${h.length === 1 ? '' : 's'}</p></div></div></button>`; }).join('');
  const bw = S.body.slice().sort((a, b) => a.d < b.d ? -1 : 1);
  html += `<section class="card" style="margin-top:8px"><div class="row between"><h3>Body weight</h3><span class="muted small">${bw.length ? fmtNum(bw[bw.length - 1].kg) + ' ' + unit() : ''}</span></div>
    ${bw.length > 1 ? `<div class="fig" id="bwchart" style="height:150px;margin-top:8px"><svg></svg></div>` : ''}
    <div class="row" style="margin-top:10px"><input type="number" inputmode="decimal" step="0.1" id="bwin" placeholder="Today's weight (${unit()})" aria-label="Body weight"><button class="btn pri" data-act="addbw">Log</button></div></section>`;
  html += `<h2 style="margin-top:22px">History</h2>` + (S.sessions.length ? S.sessions.slice().reverse().slice(0, 30).map(s => `<details class="card"><summary><span class="row between" style="display:flex"><span>${esc(s.name)}</span><span class="small muted">${fmtDate(s.start)} · ${Math.round(s.dur / 60)} min</span></span></summary>
    ${s.ex.map(e => { const v = VAR[e.v] || { type: 'reps', name: e.n }; return `<div class="setrow" style="min-height:0;padding:8px 0"><span>${esc(v.name || e.n)}</span><span class="small muted">${e.sets.map(st => setText(v, st)).join(', ') || 'skipped'}</span></div>`; }).join('')}
    <button class="btn sm ghost" style="margin-top:8px" data-act="delsession" data-id="${s.id}">Delete this workout</button></details>`).join('') : `<div class="card empty">Finish your first workout and it shows up here.</div>`);
  return html;
}

function lineChart(el, pts, fmt) {
  if (!el) return;
  const s = el.querySelector('svg');
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight, pad = 26;
    if (!W || pts.length < 2) { s.innerHTML = ''; return; }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), yr = (y1 - y0) || 1;
    const X = x => pad + (x - x0) / ((x1 - x0) || 1) * (W - pad * 2), Y = y => H - 22 - (y - y0) / yr * (H - 44);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('');
    s.innerHTML = `<line x1="${pad}" x2="${W - pad}" y1="${H - 22}" y2="${H - 22}" stroke="var(--line)"/>
      <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4" fill="var(--accent)"/>`).join('')}
      <text x="${X(pts[pts.length - 1].x).toFixed(1)}" y="${(Y(pts[pts.length - 1].y) - 10).toFixed(1)}" text-anchor="end" font-size="13" font-weight="600" fill="var(--ink)">${esc(fmt(pts[pts.length - 1].y))}</text>
      <text x="${pad}" y="${H - 4}" font-size="12" fill="var(--muted)">${esc(fmtDate(x0))}</text><text x="${W - pad}" y="${H - 4}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(fmtDate(x1))}</text>`;
  };
  if (el._ro) el._ro.disconnect();
  el._ro = new ResizeObserver(draw); el._ro.observe(s); draw();
}
function drawCharts() {
  const bw = S.body.slice().sort((a, b) => a.d < b.d ? -1 : 1).map(b => ({ x: new Date(b.d + 'T12:00').getTime(), y: b.kg }));
  lineChart($('#bwchart'), bw, y => fmtNum(y) + ' ' + unit());
}
function progressPoints(v) {
  return historyFor(v.id).map(h => ({ x: h.t, y: v.load ? Math.max(...h.sets.map(st => st.w || 0)) : Math.max(...h.sets.map(st => setVal(v, st))) }));
}

// ---- full exercise catalogue in the Guide ----
const CAT_GROUPS = [
  ['iso', 'Isometric holds', v => v.iso],
  ['lsit', 'L-sit Path', v => v.skill === 'lsit'],
  ['complex', 'Dumbbell complex', v => v.skill === 'complex'],
  ['hv', 'Bands & kettlebell (Hemsworth)', v => v.skill === 'hv'],
  ['other', 'Other exercises', v => !v.slot && !v.iso && !['lsit', 'complex', 'hv'].includes(v.skill)],
];
function anyEx(id) { return VAR[id] || (EX.warmup || []).find(x => x.id === id) || (EX.cooldown || []).find(x => x.id === id) || (EX.orset || []).find(x => x.id === id) || null; }
function exTarget(v) {
  if (v.secs) return v.secs + ' s';
  const r = v.min === v.max ? v.max : v.min + '–' + v.max;
  return (v.type === 'time' ? r + ' s' : r + ' reps') + (v.perSide ? ' each side' : '');
}
function catRow(v, sub) {
  return `<button class="opt catrow" data-act="go" data-h="guide-v~${v.id}" data-name="${esc((v.name + ' ' + (sub || '') + ' ' + (v.equip || []).map(e => EQUIP[e] || e).join(' ') + ' ' + (v.skill === 'lsit' ? 'l-sit lsit' : '') + ' ' + (v.slot && SLOT[v.slot] ? SLOT[v.slot].name + ' ' + SLOT[v.slot].muscles : '') + ' ' + (v.cue || '')).toLowerCase())}"><div class="thumb">${art(v.id)}</div><div class="grow"><b>${esc(v.name)}</b><p class="tiny muted">${esc(sub ? sub + ' · ' : '')}${exTarget(v)}</p></div></button>`;
}
function catSection(key, title, rows, open) {
  if (!rows.length) return '';
  return `<details class="card catgrp" data-k="${key}" ${open ? 'open' : ''}><summary><b>${esc(title)}</b> <span class="chip">${rows.length}</span></summary>${rows.join('')}</details>`;
}
function exCatalogue() {
  const secs = [];
  secs.push(catSection('the8', 'The 8 — every version', EX.slots.map(s => `<p class="tiny muted" style="margin:10px 0 2px">${esc(s.name)}</p>` + ladder(s.id).map(v => catRow(v, 'L' + v.level)).join(''))));
  CAT_GROUPS.forEach(([k, t, f]) => secs.push(catSection(k, t, EX.variants.filter(f).map(v => catRow(v)))));
  secs.push(catSection('wu', 'Warm-up', (EX.warmup || []).map(v => catRow(v))));
  secs.push(catSection('cd', 'Cool-down stretches', (EX.cooldown || []).map(v => catRow(v))));
  secs.push(catSection('or', 'After a long case', (EX.orset || []).map(v => catRow(v))));
  const n = new Set([...EX.variants, ...(EX.warmup || []), ...(EX.cooldown || []), ...(EX.orset || [])].map(v => v.id)).size;
  return `<h3 id="cathead" style="margin:22px 0 8px">All exercises <span class="chip">${n}</span></h3>
  <div id="catalogue">${secs.join('')}</div><p class="tiny muted" id="catnone" hidden>No exercise matches.</p>`;
}
window.guideFilter = q => {
  q = q.trim().toLowerCase(); let any = 0;
  document.querySelectorAll('#catalogue .catgrp').forEach(d => {
    let n = 0; d.querySelectorAll('.catrow').forEach(b => { const on = !q || b.dataset.name.includes(q); b.hidden = !on; n += on; });
    d.querySelectorAll(':scope > p.tiny').forEach(p => { let nx = p.nextElementSibling, vis = false; while (nx && nx.classList.contains('catrow')) { vis = vis || !nx.hidden; nx = nx.nextElementSibling; } p.hidden = !vis; });
    d.hidden = !n; if (q) d.open = true; any += n;
  });
  const none = document.getElementById('catnone'); if (none) none.hidden = !!any || !q;
  const main = document.getElementById('guidemain'); if (main) main.hidden = !!q;
  const head = document.getElementById('cathead'); if (head) { head.firstChild.textContent = q ? (any ? any + ' found ' : '') : 'All exercises '; const ch = head.querySelector('.chip'); if (ch) ch.hidden = !!q; }
  if (!q) document.querySelectorAll('#catalogue .catgrp').forEach(d => d.open = false);
};
function vGuideVar(id) {
  const v = anyEx(id); if (!v) return vGuide('');
  if (v.slot && SLOT[v.slot]) { UI.guideVar[v.slot] = v.id; return vGuideSlot(v.slot); }
  const grp = v.iso ? 'Isometric hold' : v.skill === 'lsit' ? 'L-sit Path' : v.skill === 'complex' ? 'Dumbbell complex' : v.skill === 'hv' ? 'Bands & kettlebell' : id.startsWith('wu-') ? 'Warm-up' : id.startsWith('cd-') ? 'Cool-down' : id.startsWith('or-') ? 'After a long case' : 'Exercise';
  const mus = (window.Art3D && Art3D.musclesOf) ? Art3D.musclesOf(id) : null;
  const inR = S.routines.filter(r => r.items.some(i => i.ref === 'ex:' + id || i.ref === 'id:' + id)).map(r => r.name);
  return `<div class="top"><button class="btn sm ghost" data-act="go" data-h="guide">‹ Guide</button><span class="chip">${esc(grp)}</span></div>
  <h1>${esc(v.name)}</h1>
  <div class="row wrap" style="margin:10px 0"><span class="chip">${exTarget(v)}</span>${v.load ? '<span class="chip">Weighted</span>' : ''}${(v.equip || []).map(e => `<span class="chip">${esc(EQUIP[e] || e)}</span>`).join('')}</div>
  ${stage3d(id)}
  <section class="card"><div class="row wrap"><button class="btn sm" data-act="playcue" data-v="${id}">▶ Hear the cue</button></div>
  ${v.steps ? `<ol class="steps">${v.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : `<p class="small" style="margin-top:8px">${esc(v.cue || '')}</p>`}
  ${v.steps && v.cue ? `<p class="small muted" style="margin-top:8px">${esc(v.cue)}</p>` : ''}</section>
  ${inR.length ? `<p class="small muted" style="margin-top:8px">In your routines: ${inR.map(esc).join(' · ')}</p>` : ''}`;
}
function vGuide(slot) {
  if (slot && slot.startsWith('v~')) return vGuideVar(slot.slice(2));
  if (slot && SLOT[slot]) return vGuideSlot(slot);
  let html = `<div class="top"><div><h1>Exercise guide</h1><p class="muted small" style="margin-top:4px">The only 8 movements you need, each with a ladder from easiest to hardest.</p></div></div>
  <div class="guidesearch"><input class="catsearch" id="guideq" type="search" placeholder="🔍 Search all exercises (e.g. L-sit, band, squat)" oninput="guideFilter(this.value)" autocomplete="off" aria-label="Search all exercises"></div><div id="guidemain">
  <div class="card row between"><div><b>Max-rep test</b><p class="small muted">${S.testedAt ? 'Last taken ' + fmtDate(S.testedAt) + '. Retest every 6–8 weeks.' : 'Find your starting level for all 8 moves.'}</p></div><button class="btn sm pri" data-act="starttest">${S.testedAt ? 'Retest' : 'Start'}</button></div>`;
  html += `<p class="grp-title">Isometric holds</p><section class="card"><p class="small muted">Holding still builds strength too. Long holds: make the last 5 seconds a real fight (about 7/10). Short overcoming pushes and pulls: 10/10, reached as fast as you can, 3–5 s. Keep breathing, and hold the hard part of the move, not the easy top. Find your level with a push-up hold, counting only the seconds your body stays straight: under 15 s → easier versions · 15–30 s → run the plan · 30–60 s → add a backpack or put your feet up · over 60 s → ready for full L-sit and wall handstand. Plan: Holds A Mon & Fri, Holds B Wed (about 15 min each, on top of normal training); the 5-minute version beats skipping. Give it 12 weeks; retest every 4. Stop if a joint hurts (not just burns). If your blood pressure is already high, check with a doctor first: hard holds raise it while you hold.</p></section>`;
  GROUPS.forEach(g => {
    html += `<p class="grp-title">${esc(g)}</p>` + EX.slots.filter(s => s.group === g).map(s => { const v = VAR[S.levels[s.id]]; return `<button class="card list-btn" style="display:block;width:100%" data-act="go" data-h="guide-${s.id}"><div class="row"><div class="thumb">${art(v.id)}</div><div class="grow"><b>${esc(s.name)}</b><p class="small muted">${esc(s.muscles)}</p></div><span class="chip">L${v.level}</span></div></button>`; }).join('');
  });
  html += '</div>' + exCatalogue();
  return html;
}
function vGuideSlot(slot) {
  const s = SLOT[slot], cur = VAR[S.levels[slot]], sel = VAR[UI.guideVar[slot]] || cur;
  const lad = ladder(slot);
  return `<div class="top"><button class="btn sm ghost" data-act="go" data-h="guide">‹ Guide</button><span class="chip">${esc(s.group)}</span></div>
  <h1>${esc(sel.name)}</h1><p class="muted small" style="margin:4px 0 10px">${esc(s.muscles)}</p>
  ${(() => { const mk = (EX.mistakes || {})[slot], on = mk && UI.mk && UI.mk[slot]; return (on ? `<div class="mkbanner"><b>✕ Common mistake: ${esc(mk[1])}</b><p class="small">${esc(mk[2])}</p><p class="small"><b>Fix:</b> ${esc(mk[3])}</p></div>` + stage3d(mk[0]) : stage3d(sel.id)) + (mk ? `<button class="btn sm ${on ? 'pri' : ''}" style="margin-top:8px" data-act="mistake" data-slot="${slot}">${on ? '✓ Show the right way' : '✕ Show the common mistake'}</button>` : ''); })()}${muscleLine(sel.id)}${stepsBox(sel)}${progChart(sel.id)}
  <div class="row wrap" style="margin:10px 0"><span class="chip">${sel.type === 'time' ? sel.min + '–' + sel.max + ' s hold' : sel.min + '–' + sel.max + ' reps'}${sel.perSide ? ' each side' : ''}</span>${sel.load ? '<span class="chip">Weighted</span>' : ''}${(sel.equip || []).map(e => `<span class="chip ${hasEquip({ equip: [e] }) ? '' : 'hot'}">${esc(EQUIP[e])}</span>`).join('')}</div>
  <section class="card"><div class="row wrap"><button class="btn sm" data-act="playcue" data-v="${sel.id}">▶ Hear the cue</button>${sel.type !== 'time' && coachPlan(sel.id) ? `<button class="btn sm" data-act="cdemo" data-v="${sel.id}">▶ Coach demo (2 reps)</button>` : ''}<button class="btn sm ghost" data-act="pace">Pace: ${paceName()}</button>${sel.id !== cur.id ? `<button class="btn pri sm" data-act="setlevel" data-slot="${slot}" data-v="${sel.id}">Train this version</button>` : `<span class="chip ok">Your current level</span>`}</div></section>
  <h3 style="margin:20px 0 8px">Progression ladder</h3>
  ${lad.map(v => `<button class="opt ${v.id === sel.id ? 'sel' : ''}" data-act="guidevar" data-slot="${slot}" data-v="${v.id}"><div class="thumb">${art(v.id)}</div><div class="grow"><b>L${v.level} · ${esc(v.name)}</b><p class="tiny muted">${v.type === 'time' ? v.min + '–' + v.max + 's' : v.min + '–' + v.max + ' reps'}${v.load ? ' · weighted' : ''}${hasEquip(v) ? '' : ' · needs ' + v.equip.filter(e => !S.settings.equip[e]).map(e => EQUIP[e].toLowerCase()).join(', ')}</p></div>${v.id === cur.id ? '<span class="chip ok">Now</span>' : ''}</button>`).join('')}`;
}

function vSettings() {
  const st = S.settings;
  const sw = (k, label, sub = '') => `<div class="setrow"><div><b>${label}</b>${sub ? `<p class="tiny muted">${sub}</p>` : ''}</div><label class="switch"><input type="checkbox" data-chg="set" data-k="${k}" ${st[k] ? 'checked' : ''} aria-label="${label}"><i></i></label></div>`;
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-act="seg" data-k="${k}" data-v="${v}" aria-pressed="${String(st[k]) === String(v)}">${l}</button>`).join('')}</div>`;
  return `<div class="top"><h1>Settings</h1></div>
  <section class="card"><h3>Coach voice</h3>
    ${sw('voice', 'Voice cues', 'Kokoro “Heart” voice calls out exercises, sets, targets and rest')}
    <div class="setrow"><b>Volume</b><input type="range" min="0.2" max="1.8" step="0.1" value="${st.vol}" data-chg="vol" style="max-width:50%" aria-label="Voice volume"></div>
    ${sw('beep', 'Countdown beeps')}
    ${sw('remind', 'Reminders during exercise', 'Form and safety reminders flash on screen during every set (breathe, brace, stop if a joint hurts…).')}
    ${sw('remindVoice', 'Say reminders aloud', 'Spoken during holds and once per rest, never over your rep count.')}
    ${sw('coach', 'Coach mode', 'Talks you through every rep: “Pull… hold… slowly down, two, three… that’s four.” The figure moves at the same pace.')}
    <div class="setrow" style="display:block"><b>Rep pace</b><div style="margin-top:8px">${seg('tempo', [['beginner', 'Beginner'], ['advanced', 'Advanced'], ['pro', 'Pro'], ['custom', 'Custom']])}</div></div>
    <p class="tiny muted">${esc(paceText())}</p>
    ${st.tempo === 'custom' ? ['ecc', 'bot', 'con', 'top'].map(k => `<div class="setrow"><b>${{ ecc: 'Lowering', bot: 'Pause at the bottom', con: 'Lifting', top: 'Hold at the top' }[k]}</b><div class="row"><button class="btn icon sm" data-act="tc" data-k="${k}" data-d="-1" aria-label="Less">−</button><b class="num" style="min-width:40px;text-align:center">${st.tempoC[k]} s</b><button class="btn icon sm" data-act="tc" data-k="${k}" data-d="1" aria-label="More">+</button></div></div>`).join('') : ''}
    <div class="setrow" style="display:block"><b>How much the coach says</b><div style="margin-top:8px">${seg('coachLvl', [['full', 'Everything'], ['cues', 'Cues only'], ['reps', 'Reps only']])}</div></div>
    <p class="tiny muted">${{ full: 'Cues, counts every second, and rep numbers.', cues: 'Cues like “pull… hold… slowly down” and rep numbers — no second counts.', reps: 'Only the rep numbers and “two more… last one”.' }[st.coachLvl] || ''}</p>
    ${sw('breath', 'Breathing cues', 'First rep of each set: when to breathe in and out')}
    ${sw('tips', 'Form tip each set', 'One short tip before the set starts')}
    ${sw('autoRest', 'Log and rest automatically', 'After a coached set, logs the reps and starts your rest')}
    ${sw('music', 'Music button', 'Shows a ♫ button in workouts that opens Spotify. The coach’s voice mixes over your music.')}
    <div class="setrow"><span></span><button class="btn sm" data-act="testvoice">▶ Test voice</button></div></section>
  <section class="card"><h3>Workout</h3>
    ${sw('warmup', 'Warm-up first', '3 minutes of guided moves before each workout')}
    ${sw('precheck', 'Sleep and time check before workouts', 'Two taps: how you slept and how much time you have')}
    ${sw('cooldown', 'Cool-down stretches after', 'About 5 minutes of held stretches at the end of each workout')}
    ${sw('wake', 'Keep screen on', 'During workouts')}
    ${sw('lockctl', 'Lock-screen controls', 'Pause and skip rest from the lock screen. iPhone only allows this by playing a silent track — it will pause Spotify or other music.')}
    <div class="setrow"><div><b>Offline check</b><p class="tiny muted">Make sure every picture and voice clip is saved for workouts without signal</p></div><button class="btn sm" data-act="offline">Check</button></div>
    ${sw('big', 'Large text in workouts', 'Bigger numbers and buttons — easier to read from the floor')}
    <div class="setrow" style="display:block"><b>3D quality</b><div style="margin-top:8px">${seg('q3d', [['auto', 'Auto'], ['high', 'Sharp'], ['low', 'Battery saver']])}</div></div><p class="tiny muted">Auto lowers detail if the phone gets slow or warm.</p>
    <div class="setrow"><b>Level-up rule</b>${seg('upRule', [[1, '1'], [2, '2'], [3, '3']])}</div>
    <p class="tiny muted">Sessions in a row: hit the top of the rep range on every set this many times, and the app suggests the next version.</p>
    <div class="setrow"><b>Weight unit</b>${seg('unit', [['kg', 'kg'], ['lb', 'lb']])}</div>
    <div class="setrow"><b>Weight step</b>${seg('inc', [[1, '1'], [2, '2'], [2.5, '2.5'], [5, '5']])}</div></section>
  <section class="card"><h3>Reminders</h3><p class="tiny muted">Adds a repeating event to your phone's calendar on your workout days (${[1, 2, 3, 4, 5, 6, 0].filter(d => S.schedule[d]).map(d => 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[d]).join(', ') || 'set them in Plan'}), with an alert.</p>
    <div class="setrow"><b>Time</b><input type="time" value="${st.remindAt}" data-chg="remindAt" style="max-width:40%" aria-label="Reminder time"></div>
    <div class="setrow"><span></span><button class="btn sm" data-act="ics">Add to my calendar</button></div></section>
  <section class="card"><h3>My equipment</h3><p class="tiny muted">Moves that need something you don't have are skipped when the app suggests the next level.</p>
    ${Object.entries(EQUIP).map(([k, l]) => `<div class="setrow"><b>${l}</b><label class="switch"><input type="checkbox" data-chg="equip" data-k="${k}" ${st.equip[k] ? 'checked' : ''} aria-label="${l}"><i></i></label></div>`).join('')}</section>
  <section class="card"><h3>Your data</h3><p class="small muted" style="margin-bottom:10px">${Sync.status === 'cloud' ? 'Saved to your Claude account — the same data shows on your iPhone and your Huawei.' : 'Saved on this device. Export a backup now and then.'} ${S.sessions.length} workouts logged.</p>
    <div class="row wrap"><button class="btn sm" data-act="xcode">Copy transfer code</button><button class="btn sm" data-act="xpaste">Paste transfer code</button><button class="btn sm" data-act="export">Export backup</button><button class="btn sm" data-act="import">Import backup</button><button class="btn sm ghost" data-act="reset">Reset everything</button></div></section>
  <p class="tiny muted" style="text-align:center;margin-top:18px">Routine based on the “8 exercises” full-body method. Stop if anything hurts.</p>
  <p class="tiny muted" style="text-align:center">3D anatomy: BodyParts3D, © The Database Center for Life Science, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" style="color:inherit">CC Attribution 4.0 International</a> (simplified and rigged for this app).</p>`;
}

/* ============ 3D stage ============ */
let G3 = null;
function stage3d(vid, compact) {
  if (!Art.has(vid)) return `<div class="stage">${art(vid)}</div>`;
  return `<div class="stage3d${compact ? ' compact' : ''}" data-v3="${vid}"><span class="s3hint">${compact ? '' : 'Drag to rotate · pinch to zoom'}</span>
    <span class="s3key"><i style="background:#d33a2c"></i>Main<i style="background:#f2925a"></i>Helpers</span>
    <div class="s3scrub"><span class="tiny">Start</span><input type="range" min="0" max="1000" value="0" aria-label="Move through the exercise" data-scrub><span class="tiny">End</span></div>
    <div class="s3bar"><div class="seg" role="group" aria-label="Camera view">${[['focus', 'Muscles'], ['side', 'Side'], ['front', 'Front'], ['back', 'Back']].map(([k, l]) => `<button data-act="v3d" data-v="${k}" aria-pressed="${k === 'focus'}">${l}</button>`).join('')}</div>
    <div class="row" style="gap:6px"><button class="btn sm" data-act="s3d" aria-label="Playback speed">1×</button><button class="btn sm icon" data-act="p3d" aria-label="Pause animation">❚❚</button></div></div></div>`;
}
/* ============ body map ============ */
// score muscles from logged sets: main muscle = 1 per set, helper = 0.5 per set
function muscleScores(exList) {
  const sc = {};
  if (!window.Art3D || !Art3D.raw) return sc;
  exList.forEach(e => { const n = (e.sets || []).length; if (!n) return; const m = Art3D.raw(e.v); m.P.forEach(k => sc[k] = (sc[k] || 0) + n); m.S.forEach(k => sc[k] = (sc[k] || 0) + n * 0.5); });
  return sc;
}
function bodyMap(sc) {
  const max = Math.max(1, ...Object.values(sc));
  const col = k => { const v = sc[k] || 0; if (!v) return 'var(--bm-off)'; const t = Math.min(1, v / max); const mix = (a, b) => Math.round(a + (b - a) * t);
    return `rgb(${mix(246, 211)},${mix(170, 58)},${mix(120, 44)})`; };
  const E = (k, cx, cy, rx, ry, rot = 0) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${rot ? `transform="rotate(${rot} ${cx} ${cy})"` : ''} fill="${col(k)}"/>`;
  const both = (k, x, cy, rx, ry, rot = 0) => E(k, 60 - x, cy, rx, ry, -rot) + E(k, 60 + x, cy, rx, ry, rot);
  const base = `<g fill="var(--bm-skin)"><circle cx="60" cy="20" r="13"/><rect x="53" y="30" width="14" height="12" rx="4"/>
    <path d="M30 46 Q60 38 90 46 L88 112 Q84 128 82 134 L38 134 Q36 128 32 112 Z"/>
    <rect x="17" y="50" width="16" height="78" rx="8" transform="rotate(8 25 50)"/><rect x="87" y="50" width="16" height="78" rx="8" transform="rotate(-8 95 50)"/>
    <rect x="37" y="128" width="21" height="118" rx="10"/><rect x="62" y="128" width="21" height="118" rx="10"/></g>`;
  const front = base + both('traps', 12, 42, 8, 4, 20) + both('sdelts', 31, 56, 6, 10) + both('fdelts', 26, 54, 9, 10) + both('pecs', 13, 66, 13, 10) +
    both('biceps', 34, 80, 6.5, 13, 8) + both('forearms', 38, 108, 6, 15, 8) +
    [0, 1, 2].map(i => both('abs', 6, 86 + i * 13, 5.5, 5.5)).join('') + both('abs', 21, 104, 5, 15) +
    both('quads', 13, 162, 10, 27) + both('quads', 19, 178, 5, 12) + both('adductors', 5, 152, 3.5, 15) + both('serratus', 22, 84, 3.5, 7) + both('calves', 12, 214, 6, 17);
  const back = base + `<path d="M46 40 L74 40 L66 82 L54 82 Z" fill="${col('traps')}"/>` + both('rdelts', 27, 55, 9, 10) + both('sdelts', 31, 58, 6, 10) +
    both('lats', 17, 86, 11, 21, 10) + both('triceps', 34, 80, 7, 14, 8) + both('forearms', 38, 108, 6, 15, 8) + both('lowback', 5, 112, 4, 12) +
    both('glutes', 11, 142, 12, 13) + both('hamstrings', 12, 178, 9, 25) + both('calves', 12, 212, 8, 17);
  const names = Object.keys(sc).sort((x, y) => sc[y] - sc[x]).map(k => Art3D.names[k]);
  return `<div class="bmap"><figure><svg viewBox="0 0 120 252" role="img" aria-label="Front of body">${front}</svg><figcaption>Front</figcaption></figure>
    <figure><svg viewBox="0 0 120 252" role="img" aria-label="Back of body">${back}</svg><figcaption>Back</figcaption></figure></div>
    <p class="tiny muted" style="margin-top:6px">${names.length ? 'Most worked: ' + esc(names.slice(0, 5).join(', ')) + '. Darker red = more sets.' : 'No sets logged yet.'}</p>`;
}
function muscleLine(vid) {
  if (!window.Art3D || !Art3D.muscles) return '';
  const m = Art3D.muscles(vid); if (!m.main.length && !m.help.length) return '';
  return `<p class="mline small">${m.main.length ? `<span><i style="background:#d33a2c"></i><b>${m.main.join(', ')}</b></span>` : ''}${m.help.length ? `<span><i style="background:#f2925a"></i>${m.help.join(', ')}</span>` : ''}</p>`;
}
/* ============ coach: rep pace, voice and the figure in step ============ */
const TEMPO = { beginner: { ecc: 3, bot: 1, con: 2, top: 1 }, advanced: { ecc: 3, bot: 0, con: 1, top: 1 }, pro: { ecc: 2, bot: 0, con: 1, top: 0 } };
const NEG_ECC = { beginner: 5, advanced: 4, pro: 3 };
function paceName() { return { beginner: 'Beginner', advanced: 'Advanced', pro: 'Pro', custom: 'Custom' }[S.settings.tempo] || 'Beginner'; }
function tempoNow() { return S.settings.tempo === 'custom' ? S.settings.tempoC : TEMPO[S.settings.tempo] || TEMPO.beginner; }
function paceText() { const t = tempoNow(); return `${paceName()}: lower ${t.ecc} s · pause ${t.bot} s · lift ${t.con} s${S.settings.tempo === 'pro' ? ' (fast)' : ''} · hold ${t.top} s. Negatives lower over ${S.settings.tempo === 'custom' ? Math.max(3, t.ecc) : NEG_ECC[S.settings.tempo]} s.`; }
const COACHW = {
  pullup: { su: 'su_bar', con: 'cw_pull', top: 'cw_hold', ecc: 'cw_slowdown', bot: 'cw_relax' },
  row: { su: 'su_rows', con: 'cw_pull', top: 'cw_squeeze', ecc: 'cw_slowdown', bot: 'cw_relax' },
  pushup: { su: 'su_floor', ecc: 'cw_lower', bot: 'cw_pause', con: 'cw_push', top: 'cw_hold' },
  dip: { su: 'su_bars', ecc: 'cw_lower', bot: 'cw_pause', con: 'cw_pushup', top: 'cw_hold' },
  pike: { su: 'su_pike', ecc: 'cw_head', bot: 'cw_pause', con: 'cw_push', top: 'cw_hold' },
  squat: { su: 'su_stand', ecc: 'cw_sit', bot: 'cw_pause', con: 'cw_standup', top: 'cw_squeeze' },
  split: { su: 'su_split', ecc: 'cw_down', bot: 'cw_pause', con: 'cw_drive', top: 'cw_hold' },
  rdl: { su: 'su_stand', ecc: 'cw_hips', bot: 'cw_pause', con: 'cw_hipsfwd', top: 'cw_squeeze' },
};
const COACHV = {
  'neg-pullup': { su: 'su_jump', neg: 1 }, 'neg-dip': { su: 'su_jump', neg: 1 }, 'scap-pull': { con: 'cw_shdown', ecc: 'cw_relax' },
  'db-row': { su: 'su_weights' }, 'incline-pushup': { su: 'su_bars' }, 'bench-dip': { su: 'su_chair' }, 'db-press': { su: 'su_weights', con: 'cw_press', ecc: 'cw_lower' },
  'goblet-squat': { su: 'su_weights' }, 'db-split': { su: 'su_weights' }, 'kb-rdl': { su: 'su_weights' },
};
const _dirC = {};
function coachDir(vid) { // does the move start by lifting (pull-ups, rows, presses) or by lowering (push-ups, dips, squats)?
  if (_dirC[vid]) return _dirC[vid];
  if (!Art.has(vid)) return 'ecc';
  const a = Art.pose(vid, 0).j, b = Art.pose(vid, 1).j, y = j => j.sh[1] + j.hand[1] + j.hip[1];
  return (_dirC[vid] = y(b) < y(a) - 2 ? 'con' : 'ecc');
}
function coachPlan(vid) {
  const v = VAR[vid]; if (!v || v.custom || v.type === 'time' || !Art.has(vid) || !COACHW[v.slot]) return null;
  return Object.assign({}, COACHW[v.slot], COACHV[vid] || {}, { dir: (COACHV[vid] || {}).neg ? 'neg' : coachDir(vid) });
}
// one rep as timed segments; k0/k1 = figure position (0 = start pose, 1 = end pose)
function repSegs(vid) {
  const c = coachPlan(vid), t = tempoNow(), segs = [];
  const add = (ph, d, k0, k1, cue) => { if (d > 0) segs.push({ ph, d, k0, k1, cue }); };
  if (c.dir === 'neg') {
    const e = S.settings.tempo === 'custom' ? Math.max(3, t.ecc) : NEG_ECC[S.settings.tempo] || 5;
    add('top', 1, 0, 0, 'cw_hold'); add('ecc', e, 0, 1, 'cw_slowdown'); add('bot', 1, 1, 1, 'cw_relax'); add('reset', 2.5, 1, 0, 'cw_stepup');
  } else if (c.dir === 'con') {
    add('con', t.con, 0, 1, c.con); add('top', t.top, 1, 1, c.top); add('ecc', vid === 'tempo-squat' ? 4 : t.ecc, 1, 0, c.ecc); add('bot', t.bot, 0, 0, c.bot);
  } else {
    add('ecc', vid === 'tempo-squat' ? 4 : t.ecc, 0, 1, c.ecc); add('bot', t.bot, 1, 1, c.bot); add('con', t.con, 1, 0, c.con); add('top', t.top, 0, 0, c.top);
  }
  return segs;
}
// whole set: setup, every rep with its counts, rep calls near the end, side switch
const BREATH = { pullup: 'br_pull', row: 'br_pull', squat: 'br_stand', split: 'br_stand', rdl: 'br_stand' };
function coachTimeline(vid, reps, perSide, opt = {}) {
  const c = coachPlan(vid), segs = [], ev = []; let t = 0;
  const lvl = S.settings.coachLvl || 'full', slot = (VAR[vid] || {}).slot;
  const tip = opt.tip && S.settings.tips && lvl !== 'reps' ? 'tip_' + slot + '_' + opt.tip : null;
  if (tip && CLIPS.has(tip)) { ev.push({ t: 0, id: tip }); segs.push({ ph: 'setup', d: 3.8, k0: 0, k1: 0, t: 0, rep: 0 }); t = 3.8; }
  const say = (at, id) => { if (CLIPS.has(id)) ev.push({ t: at, id }); };
  const sides = perSide ? 2 : 1;
  for (let side = 0; side < sides; side++) {
    if (side === 1) { say(t, 'switch_side'); segs.push({ ph: 'switch', d: 4, k0: 0, k1: 0, t, rep: 0 }); t += 4; }
    say(t, c.su); say(t + 1.7, 'cw_ready'); segs.push({ ph: 'setup', d: 3.2, k0: 0, k1: 0, t, rep: 0 }); t += 3.2;
    for (let r = 1; r <= reps; r++) {
      const one = repSegs(vid);
      one.forEach((sg, i) => {
        const last = i === one.length - 1, hold = sg.ph === 'top' || sg.ph === 'bot';
        const call = r === reps ? 'rp_' + Math.min(30, r) : reps - r === 2 ? 'more_2' : reps - r === 1 ? 'last_1' : 'rp_' + Math.min(30, r);
        const br = r === 1 && S.settings.breath && lvl !== 'reps' ? (sg.ph === 'ecc' ? 'br_in' : sg.ph === 'con' ? BREATH[slot] || 'br_push' : null) : null;
        if (last && hold && sg.d >= 0.9) say(t, call); // the rep call replaces the last hold's cue
        else if (br && CLIPS.has(br)) say(t, br); // first rep: how to breathe, in place of the cue and the count
        else if (lvl !== 'reps') { say(t, sg.cue); if (lvl === 'full') for (let n = 2; n <= Math.floor(sg.d + 0.01) && n <= 8; n++) say(t + n - 1, 'n' + n); }
        segs.push(Object.assign({ t, rep: r }, sg)); t += sg.d;
        if (last && !(hold && sg.d >= 0.9)) { say(t, call); segs.push({ ph: 'ann', d: 0.9, k0: sg.k1, k1: sg.k1, t, rep: r }); t += 0.9; }
      });
    }
    if (side === sides - 1) say(t, 'set_great');
  }
  return { segs, ev, total: t };
}
function coachAt(tl, t) {
  let sg = tl.segs[tl.segs.length - 1];
  for (const x of tl.segs) if (t < x.t + x.d) { sg = x; break; }
  const u = Math.min(1, Math.max(0, (t - sg.t) / sg.d)), e = u * u * (3 - 2 * u);
  return { sg, k: sg.k0 + (sg.k1 - sg.k0) * e, inPh: Math.min(sg.d, t - sg.t) };
}
// ---- steps under the figure, the current one lit up
function stepTag(x, i, n) {
  if (i === 0 && n >= 3) return 'setup'; // the first step sets you up
  const s = x.toLowerCase(), t = [];
  if (/\b(pause|hold|squeeze)\b/.test(s)) t.push('hold');
  if (/\b(lower|down|bend|sit|hinge|descend|slowly|return)\b/.test(s)) t.push('ecc');
  if (/\b(pull|push|press|stand|drive|rise|raise|lift|up|straighten)\b/.test(s)) t.push('con');
  return t.join(' ') || 'setup';
}
function stepsBox(v) {
  const st = v.steps || []; if (!st.length) return '';
  return `<details class="stepsd" ${S.settings.stepsOpen ? 'open' : ''}><summary>How to do it · ${st.length} steps</summary><ol class="steps" data-sv="${v.id}">${st.map((x, i) => `<li data-tag="${stepTag(x, i, st.length)}">${esc(x)}</li>`).join('')}</ol></details>`;
}
function lightStep(root, vid, ph) {
  const box = root && root.querySelector(`.steps[data-sv="${vid}"]`); if (!box) return;
  const want = ph === 'top' || ph === 'bot' ? 'hold' : ph === 'reset' ? 'setup' : ph;
  const lis = [...box.children]; let hit = lis.filter(li => li.dataset.tag.split(' ').includes(want));
  if (!hit.length && (ph === 'top' || ph === 'bot' || ph === 'ann')) return; // keep the last lit step during short holds
  if (!hit.length) hit = lis.filter(li => li.dataset.tag === 'setup').slice(0, 1);
  lis.forEach(li => li.classList.toggle('on', hit.includes(li)));
}
function freePhase(vid, ph) { // free-running figure (2.6 s loop): which part of the rep is showing
  const dir = coachDir(vid), k = ph < .5 ? ph * 2 : 2 - ph * 2, moving = k > .12 && k < .88;
  const atA = k <= .12, toB = ph < .5;
  if (!moving) return atA ? (dir === 'con' ? 'setup' : 'top') : (dir === 'con' ? 'top' : 'bot');
  return toB ? (dir === 'con' ? 'con' : 'ecc') : (dir === 'con' ? 'ecc' : 'con');
}
// ---- running a coached set (or a demo in the guide)
let CO = null;
function coachRun(host, vid, reps, perSide, ui, opt) {
  coachHalt();
  const m = host && host._m, tl = coachTimeline(vid, reps, perSide, opt);
  CO = { vid, tl, t0: performance.now(), fired: 0, m, ui, root: host && host.parentElement, raf: 0, paused: null };
  Voice.preload([...new Set(tl.ev.map(e => e.id))]);
  if (m) m.play(false);
  const step = () => {
    if (!CO) return;
    if (P && P.pauseAt) { if (!CO.paused) CO.paused = performance.now(); CO.raf = requestAnimationFrame(step); return; }
    if (CO.paused) { CO.t0 += performance.now() - CO.paused; CO.paused = null; }
    const t = (performance.now() - CO.t0) / 1000;
    while (CO.fired < tl.ev.length && tl.ev[CO.fired].t <= t) { const e = tl.ev[CO.fired++]; if (t - e.t < 0.6) Voice.say([e.id], { interrupt: true }); }
    const a = coachAt(tl, t);
    if (CO.m) CO.m.setK(a.k);
    const rootNow = (CO.m && document.contains(host) ? host : document.querySelector('.stage3d')) ;
    lightStep(rootNow && rootNow.parentElement, vid, a.sg.ph);
    CO.cur = a; CO.ui && CO.ui(a, t, tl);
    if (t >= tl.total + 0.3) { const done = CO.ui; coachHalt(); done && done(null, t, tl, true); return; }
    CO.raf = requestAnimationFrame(step);
  };
  CO.raf = requestAnimationFrame(step);
}
function coachHalt() { if (CO) { cancelAnimationFrame(CO.raf); const m = CO.m; CO = null; if (m) m.play(true); } }
const PHN = { con: 'Lift', ecc: 'Lower', top: 'Hold', bot: 'Pause', setup: 'Get set', ann: 'Rep done', reset: 'Back to the top', switch: 'Switch sides' };
function coachStart() {
  const v = curV(); if (!v || !coachPlan(v.id)) return;
  P.phase = 'coach'; P.coReps = P.val; renderPlayer();
  const host = $('.player .stage3d');
  coachRun(host, v.id, P.val, v.perSide, (a, t, tl, done) => {
    if (done) { if (S.settings.autoRest) { P.val = P.coReps; logSet(P.coReps); toast(`Logged ${P.coReps} reps — change it in ••• if needed`); return; } P.phase = 'ready'; P.val = P.coReps; renderPlayer(); Voice.say(['log_set']); return; }
    P.coDone = a.sg.ph === 'ann' || a.sg.ph === 'reset' || (a.sg.rep && a.inPh >= a.sg.d - 0.05 && a.sg === tl.segs.filter(x => x.rep === a.sg.rep).slice(-1)[0]) ? a.sg.rep : Math.max(0, (a.sg.rep || 1) - 1);
    const r = $('#corep'), ph = $('#coph'), bar = $('#cobar');
    if (r) r.textContent = `${a.sg.rep || 0} / ${P.coReps}`;
    if (ph) ph.textContent = `${PHN[a.sg.ph] || ''}${a.sg.d >= 2 && a.sg.ph !== 'setup' && a.sg.ph !== 'switch' ? ' · ' + Math.min(Math.floor(a.inPh) + 1, Math.round(a.sg.d)) : ''}`;
    if (bar) bar.style.width = Math.round(100 * t / tl.total) + '%';
  }, { tip: (P.set % 2) + 1 });
}
function coachStop(log) {
  const done = P && P.coDone || 0; coachHalt(); Voice.stop();
  if (!P) return; P.phase = 'ready';
  if (log && done > 0 && S.settings.autoRest) { P.val = done; Voice.say(['co_stop']); logSet(done); return; }
  if (log) P.val = done; renderPlayer();
}
function coachDemo(el) {
  const host = el.closest('.wrapc, .sheet, main, body').querySelector('.stage3d'); if (!host) return;
  const vid = el.dataset.v;
  if (CO && CO.vid === vid) { coachHalt(); Voice.stop(); el.textContent = '▶ Coach demo (2 reps)'; return; }
  el.textContent = '■ Stop demo';
  coachRun(host, vid, 2, false, (a, t, tl, done) => { if (done) el.textContent = '▶ Coach demo (2 reps)'; });
}
// ---- music: open Spotify; the coach's voice mixes over it
function openMusic() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { }
  const t = Date.now(); location.href = 'spotify:';
  setTimeout(() => { if (Date.now() - t < 2200 && document.visibilityState === 'visible') window.open('https://open.spotify.com/', '_blank'); }, 1500);
}

/* ============ me: profile, body measurements, goal ============ */
// lengths are stored in cm; shown in inches when the unit setting is lb. Weight is stored as entered (kg or lb), like the weight log.
const MEAS = [
  ['arm', 'Biceps (flexed)', 'Flex hard; measure the biggest part.'],
  ['uarm', 'Upper arm (relaxed)', 'Arm hanging loose, halfway between shoulder and elbow.'],
  ['farm', 'Forearm', 'Arm straight, fist loosely closed; widest part below the elbow.'],
  ['chest', 'Chest', 'Across the nipples, arms down, after a normal breath out.'],
  ['waist', 'Waist (abdomen)', 'At the navel, belly relaxed, after a normal breath out.'],
  ['thigh', 'Thigh', 'Standing, just below the buttock fold.'],
  ['calf', 'Calf', 'Standing, widest part.'],
  ['neck', 'Neck', 'Just below the Adam’s apple. Used for the body-fat estimate.'],
  ['hip', 'Hips', 'Widest part of the buttocks (women only — used for the body-fat estimate).'],
];
const GOALS = {
  lean: { name: 'Lean', sub: 'Lose fat, keep muscle', type: 'full', sets: 3, rest: 60, perWeek: 4, top: 99 },
  bulk: { name: 'Bulk', sub: 'Build muscle size', type: 'ul', sets: 4, rest: 90, perWeek: 4, top: 12 },
  strength: { name: 'Strength', sub: 'Lift / pull / push harder', type: 'ab', sets: 5, rest: 150, perWeek: 3, top: 8 },
};
const lenU = () => unit() === 'lb' ? 'in' : 'cm';
const toLen = cm => lenU() === 'in' ? cm / 2.54 : cm;
const fromLen = v => lenU() === 'in' ? v * 2.54 : v;
const kgOf = v => unit() === 'lb' ? v * 0.4536 : v;
const prof = () => S.profile;
function bodyRows() { return S.body.slice().sort((a, b) => a.d < b.d ? -1 : 1); }
function latestM(key, beforeKey) { const r = bodyRows().filter(b => b[key] != null && b[key] !== '' && (!beforeKey || b.d <= beforeKey)); return r.length ? r[r.length - 1] : null; }
function avgWeight(fromKey, toKey) { const r = S.body.filter(b => b.kg && b.d >= fromKey && b.d <= toKey); return r.length ? { v: r.reduce((a, b) => a + b.kg, 0) / r.length, n: r.length } : null; }
function bodyStats() {
  const p = prof(), h = +p.hcm || 0, w = latestM('kg'), out = {};
  if (h && w) { out.bmi = kgOf(w.kg) / Math.pow(h / 100, 2); out.bmiCat = out.bmi < 18.5 ? ['Underweight', 'warn'] : out.bmi < 23 ? ['Normal', 'ok'] : out.bmi < 25 ? ['Overweight', 'warn'] : ['Obese', 'bad']; }
  const wa = latestM('waist'), ne = latestM('neck'), hi = latestM('hip');
  if (h && wa) { out.whtr = wa.waist / h; out.whtrCat = out.whtr < 0.5 ? ['Healthy', 'ok'] : out.whtr < 0.6 ? ['Raised risk', 'warn'] : ['High risk', 'bad']; }
  if (h && wa && ne) {
    // US Navy circumference method (cm)
    if (p.sex === 'f' && hi && wa.waist + hi.hip - ne.neck > 0) out.bf = 495 / (1.29579 - 0.35004 * Math.log10(wa.waist + hi.hip - ne.neck) + 0.221 * Math.log10(h)) - 450;
    else if (p.sex !== 'f' && wa.waist - ne.neck > 0) out.bf = 495 / (1.0324 - 0.19077 * Math.log10(wa.waist - ne.neck) + 0.15456 * Math.log10(h)) - 450;
  }
  return out;
}
// what the numbers suggest, in plain words
function goalAdvice() {
  const st = bodyStats(), p = prof(), why = [];
  let rec = 'strength';
  const fat = p.sex === 'f' ? 32 : 25;
  if ((st.whtr && st.whtr >= 0.5) || (st.bf && st.bf >= fat) || (st.bmi && st.bmi >= 23 && !(st.whtr && st.whtr < 0.47))) {
    rec = 'lean';
    if (st.whtr && st.whtr >= 0.5) why.push(`your waist is ${Math.round(st.whtr * 100)}% of your height (healthy is under 50%)`);
    if (st.bf && st.bf >= fat) why.push(`estimated body fat ${Math.round(st.bf)}%`);
    if (!why.length) why.push(`BMI ${st.bmi.toFixed(1)} is above the Asian cut-off of 23`);
  }
  else if ((st.bmi && st.bmi < 20) || (st.whtr && st.whtr < 0.43)) { rec = 'bulk'; why.push(st.bmi ? `BMI ${st.bmi.toFixed(1)} is on the light side` : 'you are lean'); }
  else why.push('your waist and weight are in a healthy range, so building strength first pays off most');
  return { rec, why: why.join('; ') };
}
// body areas that look behind, from proportions (rough guides for men; skipped for women)
function focusAreas() {
  const p = prof(), h = +p.hcm, f = [];
  if (!h || p.sex === 'f') return f;
  const g = k => { const r = latestM(k); return r ? r[k] : null; };
  const arm = g('arm'), thigh = g('thigh'), chest = g('chest'), waist = g('waist'), farm = g('farm');
  if (arm && arm / h < 0.2) f.push({ k: 'upper', why: `flexed arm is ${Math.round(arm / h * 100)}% of height (well-trained ≈ 21–22%)` });
  else if (chest && waist && chest / waist < 1.15) f.push({ k: 'upper', why: `chest is only ${Math.round(chest / waist * 100) / 100}× your waist (aim ≥ 1.2)` });
  if (thigh && thigh / h < 0.31) f.push({ k: 'legs', why: `thigh is ${Math.round(thigh / h * 100)}% of height (well-trained ≈ 33–35%)` });
  if (farm && arm && farm / arm < 0.75) f.push({ k: 'grip', why: 'forearms are small next to your biceps — extra hanging for grip' });
  return f;
}
const UPPER = ['pullup', 'row', 'pushup', 'dip', 'pike'], LEGS = ['squat', 'split', 'rdl'];

/* ---- the routines the plan uses (rebuilt whenever the goal, focus or weekly adjustment changes) ---- */
const PLAN_R = { full: ['The 8 — Full body', ['pullup', 'pushup', 'squat', 'row', 'dip', 'split', 'pike', 'rdl']], up: ['Upper body', ['pullup', 'pushup', 'row', 'dip', 'pike']], low: ['Lower body', ['squat', 'split', 'rdl']], a: ['Strength A', ['pullup', 'dip', 'squat', 'rdl']], b: ['Strength B', ['row', 'pushup', 'split', 'pike']] };
function planRoutines() {
  const g = GOALS[prof().goal]; if (!g) return;
  const foc = new Set(focusAreas().map(x => x.k)), adj = S.plan.adj || {};
  if (foc.has('upper') && foc.has('legs')) { foc.delete('upper'); foc.delete('legs'); } // everything is still building: no one area gets extra
  const keys = g.type === 'full' ? ['full'] : g.type === 'ul' ? ['up', 'low', 'full'] : ['a', 'b'];
  for (const k of keys) {
    const [name, slots] = PLAN_R[k], id = 'p-' + k;
    const items = slots.map(s => {
      let sets = g.sets - (k === 'full' && g.type === 'ul' ? 1 : 0) + ((foc.has('upper') && UPPER.includes(s)) || (foc.has('legs') && LEGS.includes(s)) ? 1 : 0) + (adj[s] || 0);
      return { id: 'pi-' + k + s, ref: 'slot:' + s, sets: clamp(sets, 2, 6), rest: g.rest };
    });
    const cap = k === 'full' ? 24 : 22; let tot = items.reduce((a, it) => a + it.sets, 0);
    while (tot > cap) { const mx = Math.max(...items.map(y => y.sets)), it = items.slice().reverse().find(y => y.sets === mx && y.sets > 2); if (!it) break; it.sets--; tot--; } // keep sessions under about an hour
    if (foc.has('grip') && slots.includes('pullup') && hasEquip(VAR['dead-hang'])) items.push({ id: 'pi-' + k + 'hang', ref: 'id:dead-hang', sets: 2, rest: 60 });
    const r = { id, name: name + ' · ' + g.name, items, plan: true };
    const i = S.routines.findIndex(x => x.id === id); if (i >= 0) S.routines[i] = r; else S.routines.push(r);
  }
  // duty mini set: no equipment, short rests
  const free = (slot, fb) => { const v = VAR[S.levels[slot]]; return v && !(v.equip || []).length ? v.id : fb; };
  const mini = { id: 'p-mini', name: 'Duty mini set', plan: true, items: [['pushup', 'pushup'], ['squat', 'squat'], ['split', 'split-squat']].map(([s, fb]) => ({ id: 'pi-m' + s, ref: 'id:' + free(s, fb), sets: 2, rest: 45 })) };
  const mi = S.routines.findIndex(x => x.id === 'p-mini'); if (mi >= 0) S.routines[mi] = mini; else S.routines.push(mini);
  S.routines = S.routines.filter(r => !r.plan || r.id === 'p-mini' || keys.includes(r.id.slice(2)));
}

/* ---- month planner: duty days in, workouts / recovery / rest out ---- */
const PCACHE = { k: '', m: null };
function planMonth(y, mo) {
  const g = GOALS[prof().goal]; if (!g) return {};
  const key = JSON.stringify([y, mo, S.cal, prof().goal, prof().age, S.plan.perWeek]);
  if (PCACHE.k === key) return PCACHE.m;
  const out = {}, start = new Date(y, mo, 1), end = new Date(y, mo + 1, 0);
  const from = startOfWeek(start); from.setDate(from.getDate() - 14);
  let per = S.plan.perWeek || g.perWeek; if (+prof().age >= 45) per = Math.min(per, 3);
  let run = 0, lightNext = false, last = null, consec = 0, turn = 0;
  const d = new Date(from), stop = new Date(end); stop.setDate(stop.getDate() + 7);
  let week = [], wk = dkey(startOfWeek(d));
  const flush = () => {
    // pick training days in this week: free days, spaced out
    const free = week.filter(x => x.t === 'free'), n = Math.min(per, free.length);
    let picked = 0, carry = false;
    for (const x of free) {
      if (x.light) carry = true;
      if (picked >= n) continue;
      const gap = last ? Math.round((x.date - last) / 864e5) : 9;
      const okGap = g.type === 'ul' ? (gap > 1 || consec < 2) : gap > 1;
      if (!okGap) continue;
      // leave room so later free days can still be used when the week is tight
      let typ = g.type === 'full' ? 'full' : g.type === 'ab' ? (turn % 2 ? 'b' : 'a') : (turn % 2 ? 'low' : 'up');
      if (g.type === 'ul' && n <= 2) { typ = 'full'; if (gap <= 1) continue; }
      x.t = 'work'; x.rid = 'p-' + typ; if (carry) { x.lightTag = true; carry = false; }
      consec = gap === 1 ? consec + 1 : 1; last = x.date; turn++; picked++;
    }
    if (carry) lightNext = true; // no workout left this week: the next one is the light one
    week.forEach(x => { if (x.t === 'free') x.t = 'rest'; out[x.k] = x; });
    week = [];
  };
  while (d <= stop) {
    const k = dkey(d), mark = S.cal[k];
    if (dkey(startOfWeek(d)) !== wk) { flush(); wk = dkey(startOfWeek(d)); }
    const x = { k, date: new Date(d) };
    if (mark === 'duty') { x.t = 'duty'; run++; }
    else if (mark === 'away') { x.t = 'away'; if (run) { lightNext = run >= 2 || lightNext; run = 0; } }
    else if (run) { x.t = run >= 2 ? 'rest' : 'recover'; x.why = run >= 2 ? `after ${run} days of duty` : 'after a 24-hour duty'; if (run >= 2) lightNext = true; run = 0; }
    else { x.t = 'free'; if (lightNext) { x.light = true; } }
    week.push(x);
    // the first workout after a long duty is the light one
    if (x.t === 'free' && lightNext) lightNext = false;
    d.setDate(d.getDate() + 1);
  }
  flush();
  PCACHE.k = key; PCACHE.m = out;
  return out;
}
function planFor(date) { const d = new Date(date), m = planMonth(d.getFullYear(), d.getMonth()); return m[dkey(d)] || null; }
const usePlan = () => !!(prof().setup && GOALS[prof().goal]);

/* ---- weekly check-in: measurements in, plan changes out ---- */
function isoWeek(d) { const s = startOfWeek(d); return dkey(s); }
function weeklyReview(now = new Date()) {
  const g = prof().goal, since = prof().setupAt || 0, wkStart = startOfWeek(now), w1s = new Date(wkStart), w1e = new Date(wkStart), w0s = new Date(wkStart);
  w1s.setDate(w1s.getDate() - 7); w1e.setDate(w1e.getDate() - 1); w0s.setDate(w0s.getDate() - 14);
  const w0e = new Date(w1s); w0e.setDate(w0e.getDate() - 1);
  const a1 = avgWeight(dkey(w1s), dkey(w1e)), a0 = avgWeight(dkey(w0s), dkey(w0e));
  const lines = [], adj = Object.assign({}, S.plan.adj || {});
  let dw = null;
  if (a1 && a0) { dw = (a1.v - a0.v) / a0.v * 100; lines.push(`Average weight ${fmtNum(a1.v)} ${unit()} (${dw >= 0 ? '+' : ''}${dw.toFixed(1)}% vs the week before, from ${a1.n} weigh-in${a1.n === 1 ? '' : 's'}).`); }
  else lines.push('Not enough weigh-ins in the last two weeks to compare (duty or travel is fine) — the check uses tape measures only.');
  const four = new Date(now); four.setDate(four.getDate() - 28);
  const ch = k => { const a = latestM(k), b = latestM(k, dkey(four)); return a && b && a.d > b.d ? a[k] - b[k] : null; };
  const dArm = ch('arm'), dWaist = ch('waist'), dThigh = ch('thigh'), dChest = ch('chest');
  const cm = v => `${v >= 0 ? '+' : ''}${fmtNum(toLen(v))} ${lenU()}`;
  const tape = [dArm != null && 'arm ' + cm(dArm), dChest != null && 'chest ' + cm(dChest), dWaist != null && 'waist ' + cm(dWaist), dThigh != null && 'thigh ' + cm(dThigh)].filter(Boolean);
  if (tape.length) lines.push('Last 4 weeks: ' + tape.join(', ') + '.');
  let verdict = dw == null && !tape.length ? 'Not enough measurements yet — weigh in when you can and tape-measure once a week.' : 'On track — keep going.', tone = 'ok';
  if (g === 'lean' && dw != null) {
    if (dw > -0.2) { verdict = 'Weight is not dropping. Fat loss is mostly food: trim about 250 kcal a day and walk 20–30 min on rest and recovery days.'; tone = 'warn'; }
    else if (dw < -1) { verdict = 'Losing faster than 1% a week — eat a little more and keep protein high (1.6–2.2 g per kg) so you keep your muscle.'; tone = 'warn'; }
    else verdict = `Losing ${Math.abs(dw).toFixed(1)}% a week — right in the 0.25–1% target.`;
    if (dArm != null && dArm < -0.7) { verdict += ' Arms are shrinking: one extra set on upper-body moves this week.'; UPPER.forEach(s => adj[s] = 1); }
  }
  if (g === 'bulk') {
    if (dw != null && dw < 0.1) { verdict = 'Not gaining. Add about 250 kcal a day (an extra meal or a shake).'; tone = 'warn'; }
    else if ((dw != null && dw > 0.75) || (dWaist != null && dWaist >= 1.5 && (dArm == null || dArm < 0.3))) { verdict = 'Gaining too fast or mostly around the waist — cut about 200 kcal a day.'; tone = 'warn'; }
    else if (dw != null) verdict = `Gaining ${dw.toFixed(1)}% a week — in the 0.25–0.5% target.`;
    if (dArm != null && dArm <= 0 && dw != null && dw > 0) { UPPER.forEach(s => adj[s] = 1); verdict += ' Arms haven’t grown in 4 weeks: +1 set on upper-body moves.'; }
    else UPPER.forEach(s => { if (adj[s] > 0 && dArm != null && dArm > 0.5) adj[s] = 0; });
    if (dThigh != null && dThigh <= 0 && dw != null && dw > 0) { LEGS.forEach(s => adj[s] = 1); verdict += ' Thighs haven’t grown: +1 set on leg moves.'; }
  }
  if (g === 'strength' && dw != null && dw < -0.5) { verdict = 'Weight is dropping — strength usually stalls when you lose weight. Eat a bit more.'; tone = 'warn'; }
  const wk = isoWeek(new Date(w1s)), planned = [], done = new Set(S.sessions.map(s => dkey(s.start)));
  for (let i = 0; i < 7; i++) { const d = new Date(w1s); d.setDate(d.getDate() + i); const p = planFor(d); if (p && p.t === 'work' && d.getTime() >= since - 864e5) planned.push(dkey(d)); }
  if (planned.length) { const hit = planned.filter(k => done.has(k)).length; lines.push(`Workouts last week: ${hit} of ${planned.length} planned.`); if (hit < planned.length / 2) { verdict += ' Several workouts were missed, so the sets stay the same until you’re back on track.'; Object.keys(adj).forEach(k => { if (adj[k] > (S.plan.adj || {})[k]) adj[k] = (S.plan.adj || {})[k] || 0; }); } }
  return { wk, lines, verdict, tone, adj };
}
function autoReview() {
  if (!usePlan()) return;
  const wk = isoWeek(new Date()); if (S.plan.reviewWk === wk) return;
  if ((prof().setupAt || 0) > startOfWeek(new Date()).getTime()) { S.plan.reviewWk = wk; S.plan.lastReview = null; save(); return; } // first check-in comes next Monday
  const r = weeklyReview(); const prev = JSON.stringify(S.plan.adj || {});
  if (perfDrop()) { S.plan.deloadWk = wk; r.verdict += ' Reps dipped on several moves, so this is a lighter week.'; }
  if (!(S.photos || []).some(p => isoWeek(new Date(p.d + 'T12:00')) === isoWeek(new Date(Date.now() - 7 * 864e5)))) r.lines.push('No progress photo last week — take a front and side photo in Body.');
  S.plan.adj = r.adj; S.plan.reviewWk = wk; S.plan.lastReview = { wk, lines: r.lines, verdict: r.verdict, tone: r.tone, prevAdj: JSON.parse(prev) };
  planRoutines(); save();
}

/* ---- views ---- */
function stretchList(list) { return list.map(w => `<div class="row" style="padding:6px 0;gap:10px"><div class="thumb" style="width:64px;height:52px">${art(w.id)}</div><div><b>${esc(w.name)}</b><p class="tiny muted">${w.sides ? Math.round(w.secs / 2) + ' s each side' : w.secs + ' s'} · ${esc(w.cue)}</p></div></div>`).join(''); }
function calendarHTML(y, mo) {
  const m = usePlan() ? planMonth(y, mo) : {}, first = new Date(y, mo, 1), days = new Date(y, mo + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7, done = new Set(S.sessions.map(s => dkey(s.start))), today = dkey(new Date());
  const ICON = { duty: '🩺', away: '✈️', recover: '🧘', rest: '·', work: '' };
  const LBL = { 'p-full': 'Full', 'p-up': 'Upper', 'p-low': 'Lower', 'p-a': 'A', 'p-b': 'B' };
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<i></i>';
  for (let dd = 1; dd <= days; dd++) {
    const k = dkey(new Date(y, mo, dd)), p = m[k] || { t: S.cal[k] || 'rest' };
    const lab = p.t === 'work' ? (LBL[p.rid] || 'Workout') + (p.lightTag ? '·light' : '') : ICON[p.t] || '';
    cells += `<button class="cday ${p.t} ${k === today ? 'today' : ''} ${done.has(k) ? 'done' : ''}" data-act="calday" data-k="${k}" aria-label="${fmtDate(new Date(y, mo, dd))}: ${p.t === 'work' ? lab : p.t}"><span class="n">${dd}</span><span class="l">${done.has(k) ? '✓' : lab}</span></button>`;
  }
  return `<div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<b>${x}</b>`).join('')}${cells}</div>`;
}
function vPlan() {
  if (!S.plan.view) S.plan.view = monthKey(Date.now());
  const [y, mo1] = S.plan.view.split('-').map(Number), mo = mo1 - 1, g = GOALS[prof().goal];
  let html = `<div class="top"><h1>Plan</h1><button class="btn sm ghost" data-act="go" data-h="routines">Routines</button></div>`;
  if (!usePlan()) return html + `<section class="card" style="border-color:var(--accent)"><h3>Build your plan</h3><p class="small muted" style="margin:6px 0 12px">Answer a few questions — name, height, weight, tape measurements and your goal — then mark your duty days on a calendar. The app picks your workouts, rest and recovery days around your duties.</p><button class="btn pri big" data-act="setup">Start</button></section>`;
  const mm = planMonth(y, mo), vals = Object.values(mm).filter(x => x.k.startsWith(S.plan.view));
  const cnt = t => vals.filter(x => x.t === t).length;
  html += `<section class="card"><div class="row between"><div><p class="tiny muted">Goal</p><h3>${g.name} <span class="small muted">· ${g.sub}</span></h3></div><button class="btn sm" data-act="setup">Change</button></div>
    <p class="small muted" style="margin-top:6px">${g.type === 'full' ? 'Full-body workouts' : g.type === 'ul' ? 'Upper / lower split' : 'Strength A / B'} · ${g.sets} sets · ${g.rest} s rest · up to ${Math.min(S.plan.perWeek || g.perWeek, +prof().age >= 45 ? 3 : 9)} a week${g.top < 99 ? ` · level up at ${g.top} reps` : ''}</p>
    ${(() => { const f = focusAreas(); return f.some(x => x.k === 'upper') && f.some(x => x.k === 'legs') ? '<p class="small muted" style="margin-top:6px">Your arms and legs are both still building, so every move gets the same sets for now.</p>' : ''; })()}
    ${focusAreas().filter(f => !(focusAreas().some(x => x.k === 'upper') && focusAreas().some(x => x.k === 'legs')) || f.k === 'grip').map(f => `<p class="small" style="margin-top:6px">Extra set: <b>${f.k === 'upper' ? 'upper body' : f.k === 'legs' ? 'legs' : 'grip (dead hangs)'}</b> — ${esc(f.why)}</p>`).join('')}</section>`;
  const mode = S.plan.mark || 'duty';
  html += `<section class="card"><div class="row between"><button class="btn sm ghost" data-act="calmove" data-d="-1" aria-label="Previous month">‹</button><h3>${new Date(y, mo, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><button class="btn sm ghost" data-act="calmove" data-d="1" aria-label="Next month">›</button></div>
    <p class="tiny muted" style="margin:6px 0">Tap days to mark them. Unmarked days are free.</p>
    <div class="seg" role="group" style="display:flex;margin-bottom:8px">${[['duty', '🩺 Duty'], ['away', '✈️ Away'], ['clear', 'Clear']].map(([v, l]) => `<button style="flex:1" data-act="calmode" data-v="${v}" aria-pressed="${mode === v}">${l}</button>`).join('')}</div>
    ${calendarHTML(y, mo)}
    <p class="tiny muted" style="margin-top:8px">Workout · 🧘 stretch + walk (day after a 24-h duty) · <b>·</b> rest · “light” = easier first workout after a multi-day duty. On duty days there’s an optional 10-min mini set.</p>
    <div class="stats" style="margin-top:10px"><div class="stat"><div class="num">${cnt('work')}</div><div class="tiny muted">workouts</div></div><div class="stat"><div class="num">${cnt('duty')}</div><div class="tiny muted">duty days</div></div><div class="stat"><div class="num">${cnt('recover') + cnt('rest')}</div><div class="tiny muted">rest / recovery</div></div></div>
    <div class="row wrap" style="margin-top:10px"><span class="small muted grow">Workouts a week</span>${[0, 2, 3, 4].map(n => `<button class="btn sm ${(S.plan.perWeek || 0) === n ? 'pri' : ''}" data-act="perweek" data-v="${n}">${n ? n : 'Auto'}</button>`).join('')}</div>
    <button class="btn" style="margin-top:10px;width:100%" data-act="icsmonth">Add this month’s workouts to my calendar</button></section>`;
  if (!S.plan.lastReview) html += `<section class="card"><h3>Weekly check-in</h3><p class="small muted" style="margin-top:4px">Every Monday the app compares your average weight and tape measures with the week before and adjusts the plan (extra sets for areas that aren’t growing, food tips for your goal). Your first check-in is next Monday.</p></section>`;
  if (S.plan.lastReview) { const r = S.plan.lastReview; html += `<section class="card" style="border-color:var(--${r.tone === 'ok' ? 'ok' : 'accent'})"><h3>This week’s check-in</h3>${r.lines.map(l => `<p class="small muted" style="margin-top:4px">${esc(l)}</p>`).join('')}<p class="small" style="margin-top:8px"><b>${esc(r.verdict)}</b></p></section>`; }
  html += `<h2 style="margin-top:22px">Your workouts</h2>` + S.routines.filter(r => r.plan).map(r => `<div class="card"><div class="row between"><b>${esc(r.name)}</b><span class="small muted">~${estMinutes(r)} min</span></div><p class="tiny muted" style="margin-top:4px">${r.items.map(it => { const v = resolve(it); return v ? `${esc(v.name)} ${it.sets}×` : ''; }).join(' · ')}</p></div>`).join('');
  html += `<h2 style="margin-top:22px">Warm-up (before)</h2><div class="card"><p class="small muted">About ${Math.round(EX.warmup.reduce((a, w) => a + w.secs, 0) / 60)} min of moving warm-ups: raises your temperature and loosens shoulders and hips. Don’t hold long stretches before lifting — they can make you weaker for a few minutes.${GOALS[prof().goal].type === 'ab' ? ' On strength days also do 1–2 easy sets of the first exercise before your working sets.' : ''}</p>${stretchList(EX.warmup)}</div>`;
  html += `<h2 style="margin-top:22px">Cool-down (after)</h2><div class="card"><p class="small muted">About ${Math.round(EX.cooldown.reduce((a, w) => a + w.secs, 0) / 60)} min of held stretches after every workout, and on recovery days. Ease in until you feel a stretch, never pain; breathe slowly.</p>${stretchList(EX.cooldown)}<button class="btn" style="margin-top:8px;width:100%" data-act="stretchnow">Do the cool-down now</button></div>`;
  return html;
}
function vBody() {
  const p = prof(), st = bodyStats(), rows = bodyRows();
  let html = `<div class="top"><h1>Body</h1></div>` + bodyFigCard();
  html += `<section class="card"><h3>Profile</h3>
    <div class="setrow"><b>Name</b><input type="text" data-chg="prof" data-k="name" value="${esc(p.name || '')}" style="max-width:55%" aria-label="Name"></div>
    <div class="setrow"><b>Age</b><input type="number" inputmode="numeric" data-chg="prof" data-k="age" value="${esc(String(p.age || ''))}" style="max-width:30%" aria-label="Age"></div>
    <div class="setrow"><b>Sex</b><div class="seg" role="group">${[['m', 'Male'], ['f', 'Female']].map(([v, l]) => `<button data-act="psex" data-v="${v}" aria-pressed="${(p.sex || 'm') === v}">${l}</button>`).join('')}</div></div>
    <div class="setrow"><b>Height (cm)</b><input type="number" inputmode="decimal" step="0.5" data-chg="prof" data-k="hcm" value="${esc(String(p.hcm || ''))}" style="max-width:30%" aria-label="Height in centimetres"></div></section>`;
  const tile = (n, l, cat) => `<div class="stat"><div class="num">${n}</div><div class="tiny muted">${l}</div>${cat ? `<div class="tiny" style="color:var(--${cat[1] === 'ok' ? 'ok' : 'accent'})">${cat[0]}</div>` : ''}</div>`;
  html += `<div class="stats">${tile(st.bmi ? st.bmi.toFixed(1) : '–', 'BMI', st.bmiCat)}${tile(st.whtr ? Math.round(st.whtr * 100) + '%' : '–', 'waist ÷ height', st.whtrCat)}${tile(st.bf ? Math.round(st.bf) + '%' : '–', 'body fat (est.)')}</div>
    <p class="tiny muted" style="margin:6px 2px 0">BMI uses the Asia-Pacific cut-offs (normal 18.5–22.9). BMI can’t tell muscle from fat, so waist ÷ height (under 50% is healthy) is the better guide as you build muscle. Body fat uses the US Navy tape method (needs height, waist and neck).</p>`;
  if (usePlan()) { const a = goalAdvice(); if (a.rec !== p.goal) html += `<div class="card" style="margin-top:12px"><p class="small">Your numbers point to <b>${GOALS[a.rec].name}</b>: ${esc(a.why)}. You chose ${GOALS[p.goal].name}.</p><button class="btn sm" style="margin-top:8px" data-act="setgoal" data-v="${a.rec}">Switch to ${GOALS[a.rec].name}</button></div>`; }
  const tg = targets(), dr = dayRec(), sa = stepsAvg();
  html += `<section class="card" style="margin-top:12px"><h3>Daily targets</h3>
    <div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row between"><b>Protein</b><span class="row" style="gap:6px;align-items:center"><input type="number" inputmode="decimal" step="0.1" data-chg="prof" data-k="protLo" value="${prof().protLo}" style="width:72px;text-align:center" aria-label="Protein minimum, grams per kg"><span>–</span><input type="number" inputmode="decimal" step="0.1" data-chg="prof" data-k="protHi" value="${prof().protHi}" style="width:72px;text-align:center" aria-label="Protein maximum, grams per kg"><span class="small muted">g/kg</span></span></div><p class="tiny muted" style="margin-top:6px">${tg.protLo ? `${tg.protLo}–${tg.protHi} g a day at your weight` : 'Log your weight to see grams'}. Research on people who lift suggests 1.4–2.0 g/kg for building muscle, and more while losing fat.</p></div>
    <div class="setrow"><b>Water</b><span class="small">${tg.water ? (tg.water / 1000).toFixed(1) + ' L a day' : '–'} <span class="tiny muted">(35 ml/kg, +0.5 L on workout and duty days)</span></span></div>
    <div class="setrow"><b>Food energy</b><span class="small">${tg.kcal ? 'about ' + tg.kcal.toLocaleString() + ' kcal' : 'add age and height'} <span class="tiny muted">${{ lean: '(−400 to lose fat)', bulk: '(+250 to gain)', strength: '(+100)' }[prof().goal] || ''}</span></span></div></section>
  <section class="card"><h3>Steps</h3><div class="row" style="margin-top:6px"><input type="number" inputmode="numeric" id="stepsin" placeholder="Today's steps" value="${dr.steps || ''}" aria-label="Steps today"><button class="btn pri" data-act="stepsave">Save</button></div>
    <p class="tiny muted" style="margin-top:6px">${sa ? `7-day average: ${sa.toLocaleString()} steps. ` : ''}Aim for 7,000+; about 6,000 on recovery days. <button class="btn sm ghost" data-act="shortcut">iPhone: send steps automatically</button></p></section>
  ${photosHTML()}
  ${formsCard()}
  <button class="btn" style="width:100%;margin-top:4px" data-act="go" data-h="report">Monthly report</button>`;
  const today = dkey(new Date()), tr = S.body.find(b => b.d === today) || {};
  html += `<section class="card" style="margin-top:12px"><div class="row between"><h3>Today’s measurements</h3><span class="tiny muted">${fmtDate(new Date())}</span></div>
    <p class="tiny muted" style="margin:4px 0 8px">Weigh yourself in the morning after the toilet, before eating — skip days on duty or travel, the app averages what you have. Tape-measure once a week, same day and time, tape snug but not pressing.</p>
    <div class="setrow"><b>Weight (${unit()})</b><input type="number" inputmode="decimal" step="0.1" data-chg="meas" data-k="kg" value="${tr.kg != null ? tr.kg : ''}" style="max-width:30%" aria-label="Weight"></div>
    ${MEAS.filter(([k]) => k !== 'hip' || p.sex === 'f').map(([k, l, how]) => `<div class="setrow"><div><b>${l} (${lenU()})</b><p class="tiny muted">${how}</p></div><input type="number" inputmode="decimal" step="0.1" data-chg="meas" data-k="${k}" value="${tr[k] != null ? fmtNum(toLen(tr[k])) : ''}" style="max-width:26%" aria-label="${l}"></div>`).join('')}</section>`;
  const keys = [['kg', 'Weight', unit()]].concat(MEAS.map(([k, l]) => [k, l, lenU()]));
  html += `<h2 style="margin-top:22px">Trends</h2>` + keys.map(([k, l, u]) => {
    const pts = rows.filter(b => b[k] != null && b[k] !== '').map(b => ({ d: b.d, v: k === 'kg' ? b.kg : toLen(b[k]) }));
    if (!pts.length) return '';
    const last = pts[pts.length - 1], first = pts[0], dv = last.v - first.v;
    return `<div class="card row between"><div><b>${l}</b><p class="tiny muted">${pts.length} entr${pts.length === 1 ? 'y' : 'ies'} since ${fmtDate(new Date(first.d + 'T12:00'))}</p></div>${spark(pts.map(x => x.v))}<div style="text-align:right"><b class="num" style="font-size:22px">${fmtNum(last.v)}</b><span class="tiny muted"> ${u}</span>${pts.length > 1 ? `<p class="tiny" style="color:var(--muted)">${dv >= 0 ? '+' : ''}${fmtNum(dv)}</p>` : ''}</div></div>`;
  }).join('') || '<div class="card empty">Your measurements show up here.</div>';
  return html;
}
function spark(vals) {
  if (vals.length < 2) return '<span style="width:90px"></span>';
  const W = 90, H = 30, lo = Math.min(...vals), hi = Math.max(...vals), rg = hi - lo || 1;
  const d = vals.map((v, i) => (i ? 'L' : 'M') + (i * W / (vals.length - 1)).toFixed(1) + ' ' + (H - 3 - (v - lo) / rg * (H - 6)).toFixed(1)).join(' ');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
// today card for plan days that are not workouts
function planDayCard(p, now) {
  if (!p) return '';
  if (p.t === 'duty') return `<section class="card"><span class="chip">🩺 Duty</span><h2 style="margin:8px 0 4px">On duty today</h2><p class="muted small">No workout planned. If the shift is quiet, there’s an optional 10-minute mini set (no equipment) — skipping it is fine.</p><div class="row" style="margin-top:12px"><button class="btn grow" data-act="start" data-r="p-mini">Mini set (10 min)</button><button class="btn ghost grow" data-act="orset">After a long case</button></div><p class="tiny muted" style="margin-top:8px">Drink an extra 500 ml today — duty days dry you out.</p></section>`;
  if (p.t === 'recover') return `<section class="card"><span class="chip ok">🧘 Recovery</span><h2 style="margin:8px 0 4px">Recover ${esc(p.why || '')}</h2><p class="muted small">Gentle stretches (about 5 min), then an easy 20–30 minute walk (aim for about 6,000 steps). Sleep is the priority today — catch up on what the duty took.</p><button class="btn pri big" style="margin-top:12px" data-act="stretchnow" data-rec="1">Start stretches</button></section>`;
  if (p.t === 'away') return `<section class="card"><span class="chip">✈️ Away</span><h2 style="margin:8px 0 4px">Away today</h2><p class="muted small">Nothing planned. A walk and the mini set are good if you can.</p><button class="btn" style="margin-top:12px;width:100%" data-act="start" data-r="p-mini">Mini set (10 min)</button></section>`;
  return '';
}
// setup: profile → measurements → goal → calendar
function setupSheet(step = 1) {
  const p = prof(), st = bodyStats();
  const head = `<p class="tiny muted">Step ${step} of 3</p>`;
  if (step === 1) {
    const s = sheet(`${head}<h2>About you</h2><p class="small muted">Used for your plan, BMI and recovery.</p>
      <label class="small">Name<input id="su-name" type="text" autocomplete="given-name" value="${esc(p.name || '')}"></label>
      <div class="row" style="gap:10px;margin-top:8px"><label class="small grow">Age<input id="su-age" type="number" inputmode="numeric" value="${esc(String(p.age || ''))}"></label><label class="small grow">Sex<select id="su-sex"><option value="m" ${p.sex !== 'f' ? 'selected' : ''}>Male</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Female</option></select></label></div>
      <div class="row" style="gap:10px;margin-top:8px"><label class="small grow">Height (cm)<input id="su-h" type="number" inputmode="decimal" step="0.5" value="${esc(String(p.hcm || ''))}"></label><label class="small grow">Weight (${unit()})<input id="su-w" type="number" inputmode="decimal" step="0.1" value="${(latestM('kg') || {}).kg || ''}"></label></div>
      <button class="btn pri big" style="margin-top:14px" id="su-next">Next</button><button class="btn ghost" style="margin-top:8px;width:100%" id="su-skip">Skip for now</button>`);
    s.querySelector('#su-skip').onclick = () => { const n = s.querySelector('#su-name').value.trim(); if (n) p.name = n; save(); closeSheet(); setupSheet(2); };
    s.querySelector('#su-next').onclick = () => {
      const h = +s.querySelector('#su-h').value, w = +s.querySelector('#su-w').value;
      if (h && !(h > 100 && h < 230)) { toast('Height looks off — enter it in cm, or leave it empty'); return; }
      Object.assign(p, { name: s.querySelector('#su-name').value.trim() || p.name, age: +s.querySelector('#su-age').value || p.age || '', sex: s.querySelector('#su-sex').value, hcm: h || p.hcm || '' });
      if (w > 20 && w < 400) putMeas('kg', w);
      save(); closeSheet(); setupSheet(2);
    };
  } else if (step === 2) {
    const s = sheet(`${head}<h2>Tape measurements</h2><p class="small muted">In ${lenU()}. Fill what you can now — you can add the rest later in Body.</p>
      ${MEAS.filter(([k]) => k !== 'hip' || p.sex === 'f').map(([k, l, how]) => { const r = latestM(k); return `<label class="small" style="display:block;margin-top:8px">${l} <span class="tiny muted">— ${how}</span><input data-m="${k}" type="number" inputmode="decimal" step="0.1" value="${r ? fmtNum(toLen(r[k])) : ''}"></label>`; }).join('')}
      <div class="row" style="margin-top:14px"><button class="btn grow" id="su-back">Back</button><button class="btn pri grow" id="su-next">Next</button></div><button class="btn ghost" style="margin-top:8px;width:100%" id="su-later">Add later</button>`);
    s.querySelector('#su-back').onclick = () => { closeSheet(); setupSheet(1); };
    s.querySelector('#su-later').onclick = () => { closeSheet(); setupSheet(3); };
    s.querySelector('#su-next').onclick = () => { s.querySelectorAll('[data-m]').forEach(i => { const v = parseFloat(i.value); if (v > 5 && v < 300) putMeas(i.dataset.m, fromLen(v)); }); save(); closeSheet(); setupSheet(3); };
  } else {
    const a = goalAdvice(), stt = bodyStats();
    const s = sheet(`${head}<h2>Your goal</h2>
      <div class="stats" style="margin:8px 0">${stt.bmi ? `<div class="stat"><div class="num">${stt.bmi.toFixed(1)}</div><div class="tiny muted">BMI · ${stt.bmiCat[0]}</div></div>` : ''}${stt.whtr ? `<div class="stat"><div class="num">${Math.round(stt.whtr * 100)}%</div><div class="tiny muted">waist ÷ height</div></div>` : ''}${stt.bf ? `<div class="stat"><div class="num">${Math.round(stt.bf)}%</div><div class="tiny muted">body fat (est.)</div></div>` : ''}</div>
      ${stt.bmi || stt.whtr ? `<p class="small">Suggested: <b>${GOALS[a.rec].name}</b> — ${esc(a.why)}.</p>` : '<p class="small muted">Add height, weight and waist later for a suggestion. Pick what you want most for now — you can change it any time.</p>'}
      ${Object.entries(GOALS).map(([k, g]) => `<button class="opt" data-g="${k}" style="${k === a.rec ? 'border-color:var(--accent)' : ''}"><div><b>${g.name}${k === a.rec ? ' (suggested)' : ''}</b><p class="tiny muted">${g.sub} · ${g.type === 'full' ? 'full-body' : g.type === 'ul' ? 'upper/lower' : 'A/B'} · ${g.sets} sets, ${g.rest} s rest${g.top < 99 ? `, level up at ${g.top} reps` : ''}</p></div></button>`).join('')}
      <div class="row" style="margin-top:10px"><button class="btn grow" id="su-back">Back</button><button class="btn ghost grow" id="su-dl">Decide later</button></div>`);
    s.querySelector('#su-dl').onclick = () => { closeSheet(); save(); render(); toast('Saved — finish your plan any time in Plan or Body'); };
    s.querySelector('#su-back').onclick = () => { closeSheet(); setupSheet(2); };
    s.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; setGoal(b.dataset.g); closeSheet(); go('plan'); setTimeout(() => toast('Now tap your duty days on the calendar'), 300); });
  }
}
let bfT = 0;
function putMeas(k, v) { if (k !== 'kg') { clearTimeout(bfT); bfT = setTimeout(() => bodySnapThisWeek().catch(() => { }), 1500); } const d = dkey(new Date()); let r = S.body.find(b => b.d === d); if (!r) { r = { d }; S.body.push(r); } if (v === null) delete r[k]; else r[k] = Math.round(v * 10) / 10; if (Object.keys(r).length === 1) S.body = S.body.filter(b => b !== r); }
function setGoal(g) { if (!prof().setup) prof().setupAt = Date.now(); prof().goal = g; prof().setup = true; S.plan.adj = {}; planRoutines(); PCACHE.k = ''; save(); }
function startStretch(recovery) {
  Voice.unlock();
  const plan = EX.cooldown.map(w => ({ kind: 'warm', cool: true, id: w.id, name: w.name, secs: w.secs, cue: w.cue, sides: !!w.sides }));
  P = { rid: 'stretch', name: recovery ? 'Recovery stretches' : 'Cool-down', plan, i: 0, set: 0, log: {}, started: Date.now(), phase: 'ready', side: 0, stretchOnly: true };
  Voice.preload(['cooldown_start', 'recover_start', 'switch_side', 'stretch_done', 'halfway'].concat(plan.flatMap(p => ['next_' + p.id, 'cue_' + p.id])));
  wakeOn(); openPlayer(); Voice.say([recovery ? 'recover_start' : 'cooldown_start']); setTimeout(() => P && enterWarm(), 2600);
}

/* ============ daily: food, water, steps, sleep ============ */
const today = () => dkey(new Date());
const dayRec = (k = today()) => (S.day[k] = S.day[k] || {});
function kgNow() { const w = latestM('kg'); return w ? kgOf(w.kg) : null; }
function targets(k = today()) {
  const p = prof(), kg = kgNow(), out = {};
  if (kg) {
    out.protLo = Math.round(kg * (+p.protLo || 1)); out.protHi = Math.round(kg * (+p.protHi || 1.5));
    const pd = usePlan() ? planFor(new Date(k + 'T12:00')) : null;
    out.water = Math.round((kg * 35 + (pd && (pd.t === 'duty' || pd.t === 'away') ? 500 : 0) + (pd && pd.t === 'work' ? 500 : 0)) / 50) * 50;
    if (+p.hcm && +p.age) {
      // Mifflin-St Jeor resting burn × 1.45 (light activity + 3–4 workouts a week), then the goal adjustment
      const bmr = 10 * kg + 6.25 * +p.hcm - 5 * +p.age + (p.sex === 'f' ? -161 : 5);
      out.kcal = Math.round(bmr * 1.45 / 10) * 10 + ({ lean: -400, bulk: 250, strength: 100 }[p.goal] || 0);
    }
  }
  return out;
}
// common Filipino foods, protein per usual serving (approximate)
const FOODS = [
  ['Egg', '1 large', 6], ['Chicken breast', 'palm-size, 100 g', 31], ['Chicken adobo', '1 cup, mostly meat', 28], ['Fried chicken', '1 thigh', 18],
  ['Bangus', '1 slice, 100 g', 20], ['Tilapia', '1 small, 100 g', 20], ['Galunggong', '2 pcs, 100 g', 20], ['Tuyo / dried fish', '3 pcs', 15],
  ['Canned tuna', '1 can, drained', 25], ['Sardines', '1 can (155 g)', 20], ['Pork, lean', '100 g cooked', 27], ['Beef tapa', '100 g', 25],
  ['Longganisa', '2 pcs', 10], ['Corned beef', '¼ can', 10], ['Tokwa (tofu)', '½ block', 12], ['Monggo', '1 cup cooked', 14],
  ['Milk', '1 glass', 8], ['Peanuts', '¼ cup', 9], ['Whey protein', '1 scoop', 24], ['Rice', '1 cup', 4],
];
function foodSheet() {
  const r = dayRec(), t = targets();
  const s = sheet(`<h2>Add protein</h2><p class="small muted">Today: <b>${r.prot || 0} g</b>${t.protLo ? ` of ${t.protLo}–${t.protHi} g` : ''}. Amounts are approximate — close enough is fine.</p>
    <div class="foods">${FOODS.map(([n, sv, g], i) => `<button class="food" data-f="${i}"><b>${esc(n)}</b><span class="tiny muted">${esc(sv)}</span><span class="g">${g} g</span></button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button class="btn grow" data-g="5">+5 g</button><button class="btn grow" data-g="10">+10 g</button><button class="btn grow" data-g="-5">−5 g</button></div>
    ${(r.foods || []).length ? `<p class="tiny muted" style="margin-top:10px">Today: ${(r.foods || []).map(f => esc(f[0])).join(', ')} <button class="btn sm ghost" data-undo="1">Undo last</button></p>` : ''}`);
  s.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'), g = e.target.closest('[data-g]'), u = e.target.closest('[data-undo]');
    const rr = dayRec(); rr.foods = rr.foods || [];
    if (f) { const [n, , gg] = FOODS[+f.dataset.f]; rr.prot = (rr.prot || 0) + gg; rr.foods.push([n, gg]); toast(`+${gg} g · ${rr.prot} g today`); }
    else if (g) { const gg = +g.dataset.g; rr.prot = Math.max(0, (rr.prot || 0) + gg); rr.foods.push([(gg > 0 ? '+' : '') + gg + ' g', gg]); toast(`${rr.prot} g today`); }
    else if (u && rr.foods.length) { const [, gg] = rr.foods.pop(); rr.prot = Math.max(0, (rr.prot || 0) - gg); toast('Removed'); }
    else return;
    save(); closeSheet(); render(); foodSheet();
  });
}
/* ============ Life Quest link: only workouts sent from here earn XP there ============ */
const LQ_KEY = 'the8→lifequest·v1';
function lqFnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
function lqUnsent() { const since = Date.now() - 14 * 864e5; return S.sessions.filter(x => !x.lq && x.start >= since && (x.ex || []).some(e => (e.sets || []).length)); }
function lqSend(list) {
  let box = null; try { box = JSON.parse(localStorage.getItem('lq.inbox.v1') || 'null'); } catch (e) { }
  box = box && Array.isArray(box.items) ? box : { v: 1, items: [] };
  for (const x of list) {
    const body = { id: x.id, start: x.start, dur: x.dur, name: x.name || 'Workout', test: !!x.test, ex: (x.ex || []).map(e => ({ v: e.v, sets: (e.sets || []).map(st => { const o = {}; for (const k of ['r', 's', 'w', 't']) if (st[k] != null) o[k] = st[k]; return o; }) })) };
    box.items = box.items.filter(i => i.id !== x.id).concat(Object.assign({}, body, { sig: lqFnv(LQ_KEY + JSON.stringify(body)) }));
    x.lq = Date.now();
  }
  box.items = box.items.slice(-60);
  try { localStorage.setItem('lq.inbox.v1', JSON.stringify(box)); } catch (e) { }
  save();
}
function lqCard() {
  const n = lqUnsent().length; if (!n) return '';
  return `<section class="card" style="border-color:#d4a64a;background:linear-gradient(90deg,#2a2112,var(--card,#1b1e24))"><h3>⚔ Life Quest</h3><p class="small">${n} workout${n > 1 ? 's' : ''} not sent yet. Only workouts sent from The 8 earn STR there.</p><button class="btn pri" data-act="lqsend">Send to Life Quest</button></section>`;
}
function dailyCard() {
  const r = dayRec(), t = targets(); if (!t.protLo) return '';
  const bar = (v, max, lbl) => `<div class="mbar"><i style="width:${Math.min(100, Math.round(v / max * 100))}%"></i></div>`;
  return `<section class="card"><h3>Today’s targets</h3>
    <div class="trow"><div class="grow"><b>Protein</b> <span class="small muted">${r.prot || 0} / ${t.protLo}–${t.protHi} g</span>${bar(r.prot || 0, t.protLo)}</div><button class="btn sm" data-act="food">+ Food</button></div>
    <div class="trow"><div class="grow"><b>Water</b> <span class="small muted">${((r.water || 0) / 1000).toFixed(2).replace(/0$/, '')} / ${(t.water / 1000).toFixed(1)} L</span>${bar(r.water || 0, t.water)}</div><button class="btn sm ghost" data-act="water" data-d="-250" aria-label="Remove a glass">−</button><button class="btn sm" data-act="water" data-d="250">+ Glass</button></div>
    ${t.kcal ? `<p class="tiny muted" style="margin-top:6px">Food energy for your goal: about ${t.kcal.toLocaleString()} kcal a day.</p>` : ''}</section>`;
}
/* ---- readiness + time check before a workout ---- */
function precheck(rid, light) {
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const pdY = usePlan() ? planFor(yest) : null, afterDuty = pdY && pdY.t === 'duty';
  const st = { sleep: (dayRec().sleep != null ? dayRec().sleep : 7), sore: dayRec().sore || 1, mins: 0 };
  const pick = (k, opts) => `<div class="seg" role="group" style="display:flex;margin:6px 0 12px">${opts.map(([v, l]) => `<button style="flex:1" data-k="${k}" data-v="${v}" aria-pressed="${st[k] === v}">${l}</button>`).join('')}</div>`;
  const s = sheet(`<h2>Before you start</h2>
    <b>Sleep last night</b>${pick('sleep', [[4, 'Under 5 h'], [5.5, '5–6 h'], [7, '7 h +']])}
    <b>Soreness</b>${pick('sore', [[1, 'None'], [2, 'A little'], [4, 'Very sore']])}
    <b>Time you have</b>${pick('mins', [[0, 'Full'], [45, '45 min'], [30, '30 min'], [15, '15 min']])}
    <p class="small" id="pcadv" style="min-height:40px"></p>
    <div class="row"><button class="btn grow" id="pcstr">Stretches only</button><button class="btn pri grow" id="pcgo">Start</button></div>
    ${S.routines.some(x => x.id === 'riso-5') ? '<button class="btn ghost" style="width:100%;margin-top:8px" id="pchold">⏱ 5-minute holds instead</button>' : ''}`);
  s.querySelector('#pchold')?.addEventListener('click', () => { closeSheet(); startWorkout('riso-5'); });
  const adv = () => {
    const tired = st.sleep < 5, sore = st.sore >= 4;
    let a = '';
    if (tired && afterDuty) a = 'Short sleep after duty — stretches and a walk are the better choice today. If you still train, it will be the light version.';
    else if (tired || sore) a = 'Running on little sleep or very sore: today will be the light version (one set less each).';
    else if (light) a = 'Planned light day.';
    const hr = hrInfo(); if (hr && hr.up >= 7) a = (a ? a + ' ' : '') + `Resting heart rate is ${hr.today} (usually ${hr.base}) — a sign you’re not fully recovered. Light version or 5-minute holds recommended.`;
    if (afterDuty && !tired) a = (a ? a + ' ' : '') + 'Just off duty: the 5-minute holds are a good middle ground.';
    s.querySelector('#pcadv').textContent = a;
    s.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', String(st[b.dataset.k]) === b.dataset.v));
  };
  adv();
  s.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (b) { st[b.dataset.k] = +b.dataset.v; adv(); return; }
    if (e.target.id === 'pcstr') { const d = dayRec(); d.sleep = st.sleep; d.sore = st.sore; save(); closeSheet(); startStretch(true); }
    if (e.target.id === 'pcgo') { const d = dayRec(); d.sleep = st.sleep; d.sore = st.sore; save(); closeSheet(); startWorkout(rid, light || st.sleep < 5 || st.sore >= 4, st.mins); }
  });
}
// trim a workout to fit the time available: keep the big moves first
const PRIO = ['pullup', 'pushup', 'squat', 'row', 'dip', 'split', 'rdl', 'pike'];
function trimItems(items, mins) {
  if (!mins) return items;
  const keep = mins <= 15 ? 3 : mins <= 30 ? 4 : 6, maxSets = mins <= 15 ? 2 : mins <= 30 ? 3 : 4;
  const slotOf = it => it.ref.startsWith('slot:') ? it.ref.slice(5) : (VAR[it.ref.slice(3)] || {}).slot;
  const ranked = items.slice().sort((a, b) => (PRIO.indexOf(slotOf(a)) + 99) % 99 - (PRIO.indexOf(slotOf(b)) + 99) % 99).slice(0, keep);
  return items.filter(it => ranked.includes(it)).map(it => Object.assign({}, it, { sets: Math.min(it.sets, maxSets), rest: mins <= 15 ? Math.min(it.rest, 60) : it.rest }));
}
/* ---- lighter week (deload) ---- */
function deloadWeek(d = new Date()) {
  if (!usePlan()) return false;
  if (S.plan.deloadWk === isoWeek(d)) return true;
  const since = prof().setupAt; if (!since) return false;
  const w = Math.floor((startOfWeek(d) - startOfWeek(new Date(since))) / (7 * 864e5));
  return w > 0 && w % 7 === 6; // every 7th week
}
function perfDrop() {
  // 3 or more moves where each of the last two sessions was clearly worse than the best before them
  let n = 0;
  EX.slots.forEach(s => { const v = VAR[S.levels[s.id]]; if (!v) return; const h = historyFor(v.id); if (h.length < 4) return;
    const best = h.slice(0, -2).map(x => Math.max(...x.sets.map(st => setVal(v, st)))), top = Math.max(...best);
    const last2 = h.slice(-2).map(x => Math.max(...x.sets.map(st => setVal(v, st))));
    if (last2.every(x => x < top * 0.85)) n++; });
  return n >= 3;
}
/* ---- duty-proof streak: planned workouts in a row (duty, recovery and rest days never break it) ---- */
function planStreak() {
  const done = new Set(S.sessions.map(s => dkey(s.start))); let n = 0;
  const d = new Date(); if (done.has(dkey(d))) n++;
  for (let i = 0; i < 400; i++) {
    d.setDate(d.getDate() - 1); const p = planFor(d);
    if (prof().setupAt && d.getTime() < prof().setupAt - 864e5) break;
    if (done.has(dkey(d))) { n++; continue; }
    if (p && p.t === 'work') break;
  }
  return n;
}
/* ---- effort rating: easy sets level you up sooner, hard ones suggest an easier version ---- */
function tooHard() {
  const out = [];
  EX.slots.forEach(s => { const v = VAR[S.levels[s.id]]; if (!v || v.load) return; const h = historyFor(v.id).slice(-2); if (h.length < 2) return;
    if (h.every(x => x.sets.length && x.sets.every(st => st.e === 3 && setVal(v, st) < v.min))) { const lad = ladder(s.id), i = lad.findIndex(x => x.id === v.id); const prev = lad.slice(0, i).reverse().find(x => hasEquip(x)); if (prev) out.push({ slot: s.id, v, prev }); } });
  return out;
}
/* ---- progress photos: kept only on this phone (IndexedDB), never synced ---- */
const PhotoDB = {
  db: null,
  open() { return this.db ? Promise.resolve(this.db) : new Promise((ok, no) => { const r = indexedDB.open('the8-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(this.db = r.result); r.onerror = () => no(r.error); }); },
  async put(k, blob) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('p', 'readwrite'); t.objectStore('p').put(blob, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async get(k) { const db = await this.open(); return new Promise(ok => { const q = db.transaction('p').objectStore('p').get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); },
  async del(k) { const db = await this.open(); return new Promise(ok => { const t = db.transaction('p', 'readwrite'); t.objectStore('p').delete(k); t.oncomplete = ok; }); },
};
function shrinkImage(file) {
  return new Promise((ok, no) => { const img = new Image(), u = URL.createObjectURL(file); img.onload = () => { const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('image')), 'image/jpeg', 0.82); }; img.onerror = no; img.src = u; });
}
function photosHTML() {
  const ph = (S.photos || []).slice().sort((a, b) => a.d < b.d ? -1 : 1), wk = isoWeek(new Date()), thisWeek = ph.filter(p => isoWeek(new Date(p.d + 'T12:00')) === wk);
  const first = ph.find(p => p.v === 'front'), last = ph.filter(p => p.v === 'front').pop();
  return `<section class="card"><div class="row between"><h3>Progress photos</h3><span class="tiny muted">kept only on this phone</span></div>
    <p class="tiny muted" style="margin:4px 0 8px">Once a week, same spot, same light, same time of day. Front and side.</p>
    <div class="row"><label class="btn grow">${thisWeek.some(p => p.v === 'front') ? '✓ ' : ''}Front<input type="file" accept="image/*" capture="user" data-photo="front" hidden></label><label class="btn grow">${thisWeek.some(p => p.v === 'side') ? '✓ ' : ''}Side<input type="file" accept="image/*" capture="user" data-photo="side" hidden></label></div>
    ${first && last && first !== last ? `<div class="pcomp"><figure><img data-pk="${first.k}" alt="First front photo"><figcaption class="tiny muted">${fmtDate(new Date(first.d + 'T12:00'))}</figcaption></figure><figure><img data-pk="${last.k}" alt="Latest front photo"><figcaption class="tiny muted">${fmtDate(new Date(last.d + 'T12:00'))}</figcaption></figure></div>` : ph.length ? `<div class="pcomp">${ph.slice(-2).map(p => `<figure><img data-pk="${p.k}" alt="${p.v} photo"><figcaption class="tiny muted">${p.v} · ${fmtDate(new Date(p.d + 'T12:00'))}</figcaption></figure>`).join('')}</div>` : ''}
    ${ph.length ? `<p class="tiny muted" style="margin-top:6px">${ph.length} photo${ph.length === 1 ? '' : 's'} saved. They are not included in sync or the transfer code.</p>` : ''}</section>`;
}
function loadPhotos(root) { root.querySelectorAll('img[data-pk]').forEach(async im => { const b = await PhotoDB.get(im.dataset.pk); if (b) im.src = URL.createObjectURL(b); }); }
document.addEventListener('change', async e => {
  const inp = e.target.closest && e.target.closest('[data-photo]'); if (!inp || !inp.files || !inp.files[0]) return;
  try { const b = await shrinkImage(inp.files[0]), d = today(), k = d + '-' + inp.dataset.photo; await PhotoDB.put(k, b); S.photos = (S.photos || []).filter(p => p.k !== k); S.photos.push({ k, d, v: inp.dataset.photo }); save(); render(); toast('Photo saved on this phone'); }
  catch (err) { toast('Could not save the photo'); }
});
/* ---- steps: typed in, or sent by an iPhone Shortcut as #steps=1234 ---- */
function stepsFromURL() { const m = /^#steps=(\d{1,6})/.exec(location.hash); if (!m) return; dayRec().steps = +m[1]; save(); history.replaceState(null, '', location.pathname + '#today'); setTimeout(() => toast(`${(+m[1]).toLocaleString()} steps saved`), 400); }
function stepsAvg(n = 7) { const v = []; for (let i = 0; i < n; i++) { const d = new Date(); d.setDate(d.getDate() - i); const r = S.day[dkey(d)]; if (r && r.steps) v.push(r.steps); } return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; }
/* ---- after a long case in the OR ---- */
function startORset() {
  Voice.unlock();
  const plan = EX.orset.map(w => ({ kind: 'warm', cool: true, id: w.id, name: w.name, secs: w.secs, cue: w.cue, sides: !!w.sides }));
  P = { rid: 'orset', name: 'After a long case', plan, i: 0, set: 0, log: {}, started: Date.now(), phase: 'ready', side: 0, stretchOnly: true };
  Voice.preload(['or_start', 'switch_side', 'stretch_done'].concat(plan.flatMap(p => ['next_' + p.id, 'cue_' + p.id])));
  wakeOn(); openPlayer(); Voice.say(['or_start']); setTimeout(() => P && enterWarm(), 3200);
}
/* ---- monthly report (printable) ---- */
function vReport(arg) {
  const mk = arg || monthKey(Date.now()), [y, m] = mk.split('-').map(Number), from = mk + '-01', to = dkey(new Date(y, m, 0));
  const sess = S.sessions.filter(s => monthKey(s.start) === mk && !s.test), planned = usePlan() ? Object.values(planMonth(y, m - 1)).filter(x => x.k.startsWith(mk) && x.t === 'work').length : null;
  const inM = S.body.filter(b => b.d >= from && b.d <= to).sort((a, b) => a.d < b.d ? -1 : 1);
  const delta = k => { const r = inM.filter(b => b[k] != null); return r.length > 1 ? [r[0][k], r[r.length - 1][k]] : null; };
  const days = Object.entries(S.day).filter(([k]) => k >= from && k <= to).map(([, v]) => v), t = targets();
  const protHit = t.protLo ? days.filter(d => (d.prot || 0) >= t.protLo).length : 0, sleeps = days.filter(d => d.sleep != null).map(d => d.sleep);
  let html = `<div class="top noprint"><button class="btn sm ghost" data-act="go" data-h="body">‹ Body</button><button class="btn sm" data-act="print">Save as PDF / print</button></div>
    <h1>${new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1><p class="muted small">${esc(prof().name || '')} · The 8 monthly report</p>
    <div class="stats" style="margin-top:12px"><div class="stat"><div class="num">${sess.length}${planned ? '/' + planned : ''}</div><div class="tiny muted">workouts${planned ? ' done / planned' : ''}</div></div><div class="stat"><div class="num">${Math.round(sess.reduce((a, s) => a + s.dur, 0) / 60)}</div><div class="tiny muted">minutes</div></div><div class="stat"><div class="num">${days.length ? protHit : '–'}</div><div class="tiny muted">days protein hit</div></div></div>`;
  html += `<section class="card"><h3>Body</h3>${[['kg', 'Weight', unit()]].concat(MEAS.map(([k, l]) => [k, l, lenU()])).map(([k, l, u]) => { const d = delta(k); if (!d) return ''; const f = x => k === 'kg' ? x : toLen(x); const dv = f(d[1]) - f(d[0]); return `<div class="setrow" style="min-height:0;padding:6px 0"><span>${l}</span><span>${fmtNum(f(d[0]))} → <b>${fmtNum(f(d[1]))}</b> ${u} <span class="tiny muted">(${dv >= 0 ? '+' : ''}${fmtNum(dv)})</span></span></div>`; }).join('') || '<p class="small muted">Log at least two measurements this month to see changes.</p>'}</section>`;
  html += `<section class="card"><h3>Strength</h3>${EX.slots.map(s => { const v = VAR[S.levels[s.id]]; const h = historyFor(v.id).filter(x => monthKey(x.t) === mk); if (!h.length) return ''; const b = h.map(x => Math.max(...x.sets.map(st => setVal(v, st)))); return `<div class="setrow" style="min-height:0;padding:6px 0"><span>${esc(v.name)}</span><span>${b[0]} → <b>${b[b.length - 1]}</b>${v.type === 'time' ? ' s' : ' reps'}</span></div>`; }).join('') || '<p class="small muted">No workouts logged this month.</p>'}</section>`;
  html += `<section class="card"><h3>Recovery</h3><p class="small">${sleeps.length ? `Average sleep before workouts: ${fmtNum(sleeps.reduce((a, b) => a + b, 0) / sleeps.length)} h. ` : ''}${stepsAvg(30) ? `Average steps: ${stepsAvg(30).toLocaleString()}. ` : ''}${usePlan() ? Object.values(planMonth(y, m - 1)).filter(x => x.k.startsWith(mk) && x.t === 'duty').length + ' duty days.' : ''}</p></section>`;
  const ph = (S.photos || []).filter(p => p.d >= from && p.d <= to && p.v === 'front').sort((a, b) => a.d < b.d ? -1 : 1);
  if (ph.length) html += `<section class="card"><h3>Photos</h3><div class="pcomp">${[ph[0], ph[ph.length - 1]].filter((x, i, a) => a.indexOf(x) === i).map(p => `<figure><img data-pk="${p.k}" alt="Front photo"><figcaption class="tiny muted">${fmtDate(new Date(p.d + 'T12:00'))}</figcaption></figure>`).join('')}</div></section>`;
  return html;
}

// ---- look: large text, 3D quality
function applyLook() { try { document.body.classList.toggle('bigtype', !!S.settings.big); window.Q3D = S.settings.q3d || 'auto'; } catch (e) { } }
// ---- transfer code: gzip + base64 when the browser can, plain base64 otherwise
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function packCode(txt) {
  const u = new TextEncoder().encode(txt);
  if (window.CompressionStream) { try { const z = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); return 'THE8:z:' + b64(z); } catch (e) { } }
  return 'THE8:p:' + b64(u);
}
async function unpackCode(code) {
  code = code.replace(/\s+/g, ''); if (code.startsWith('{')) return code;
  const m = /^THE8:([zp]):(.+)$/.exec(code); if (!m) throw new Error('bad');
  let u = unb64(m[2]);
  if (m[1] === 'z') u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return new TextDecoder().decode(u);
}
// ---- progress chart: best set per session for one move
function progChart(vid) {
  const v = VAR[vid]; if (!v) return '';
  const pts = historyFor(vid).map(h => ({ t: h.t, y: Math.max(...h.sets.map(st => setVal(v, st))), w: v.load ? Math.max(...h.sets.map(st => st.w || 0)) : 0 })).slice(-12);
  if (pts.length < 2) return pts.length ? `<p class="tiny muted" style="margin:8px 2px">Your progress shows here after two sessions.</p>` : '';
  const W = 300, H = 90, lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)), rg = Math.max(1, hi - lo);
  const X = i => 14 + i * (W - 28) / (pts.length - 1), Y = y => H - 16 - (y - lo) / rg * (H - 34);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' '), u = v.type === 'time' ? 's' : '';
  const first = pts[0].y, lastv = pts[pts.length - 1].y, diff = lastv - first;
  return `<section class="card prog"><div class="row between"><b>Your progress</b><span class="tiny muted">best set · last ${pts.length} sessions${diff ? ` · <b style="color:var(--${diff > 0 ? 'ok' : 'accent'})">${diff > 0 ? '+' : ''}${diff}${u}</b>` : ''}</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Best set went from ${first}${u} to ${lastv}${u}"><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.2" fill="var(--accent)"/>`).join('')}
    <text x="${X(0)}" y="${H - 2}" font-size="10" fill="currentColor" opacity=".6">${fmtDate(pts[0].t)}</text><text x="${X(pts.length - 1)}" y="${H - 2}" font-size="10" fill="currentColor" opacity=".6" text-anchor="end">${fmtDate(pts[pts.length - 1].t)}</text>
    <text x="${X(pts.length - 1)}" y="${Math.max(10, Y(lastv) - 7).toFixed(1)}" font-size="11" fill="currentColor" text-anchor="end" font-weight="700">${lastv}${u}${pts[pts.length - 1].w ? ' @' + fmtNum(pts[pts.length - 1].w) + unit() : ''}</text></svg></section>`;
}
function mount3d(root) {
  const host = root && root.querySelector('.stage3d'); if (!host || host._m) return;
  const box = document.createElement('div'); box.className = 's3canvas'; host.prepend(box);
  const m = G3 = host._m = Art3D.mount(box, host.dataset.v3);
  if (/^mk-/.test(host.dataset.v3)) { setTimeout(() => { try { m.view('side'); host.querySelectorAll('[data-act=v3d]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === 'side'))); } catch (e) { } }, 50); }
  const sc = host.querySelector('[data-scrub]'), pb = host.querySelector('[data-act=p3d]');
  let drag = false;
  m.onTick = (ph, playing) => { if (!drag) sc.value = Math.round((ph < .5 ? ph * 2 : 2 - ph * 2) * 1000); if (!CO && playing) lightStep(host.parentElement, host.dataset.v3, freePhase(host.dataset.v3, ph)); };
  const seek = () => { m.play(false); setPB(pb, false); m.seek(sc.value / 2000); };
  sc.addEventListener('input', () => { drag = true; seek(); });
  sc.addEventListener('change', () => { drag = false; });
  ['pointerdown', 'touchstart'].forEach(ev => sc.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
}
function setPB(pb, playing) { if (!pb) return; pb.textContent = playing ? '❚❚' : '▶'; pb.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation'); pb.dataset.playing = playing ? '1' : '0'; }
function ctl3(el) { const host = el.closest('.stage3d'); return host && host._m; }

/* ============ sheets / toast ============ */
function sheet(html, onclose) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg) closeSheet(); });
  $('#layer').appendChild(bg); bg._onclose = onclose;
  Art.animate();
  return bg.firstElementChild;
}
function closeSheet() { const all = document.querySelectorAll('.sheet-bg'); const bg = all[all.length - 1]; if (bg) { bg.remove(); bg._onclose && bg._onclose(); } }
function ask(title, body, okLabel, fn, danger) {
  const s = sheet(`<h2>${title}</h2><p class="muted">${body}</p><div class="row" style="margin-top:16px"><button class="btn grow" data-act="closesheet">Cancel</button><button class="btn pri grow" id="askok">${okLabel}</button></div>`);
  s.querySelector('#askok').onclick = () => { closeSheet(); fn(); };
}
let toastT;
function toast(msg) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2400); }

function pickExerciseSheet(onPick, { allowSlots = true } = {}) {
  let h = `<h2>Add exercise</h2>`;
  if (allowSlots) h += `<p class="grp-title">Follows your level</p>` + EX.slots.map(s => { const v = VAR[S.levels[s.id]]; return `<button class="opt" data-pick="slot:${s.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(s.name)}</b><p class="tiny muted">Now: ${esc(v.name)}</p></div></button>`; }).join('');
  h += `<p class="grp-title">Isometric holds</p>` + EX.variants.filter(v => v.iso).map(v => `<button class="opt" data-pick="ex:${v.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="tiny muted">${v.min}–${v.max} s hold</p></div></button>`).join('');
  h += `<p class="grp-title">L-sit drills</p>` + EX.variants.filter(v => v.skill === 'lsit').map(v => `<button class="opt" data-pick="ex:${v.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="tiny muted">${v.min}–${v.max} ${v.type === 'time' ? 's' : 'reps'}${v.perSide ? ' each side' : ''}</p></div></button>`).join('');
  h += `<p class="grp-title">Dumbbell complex</p>` + EX.variants.filter(v => v.skill === 'complex').map(v => `<button class="opt" data-pick="ex:${v.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="tiny muted">${v.min} reps</p></div></button>`).join('');
  h += `<p class="grp-title">Bands & kettlebell (Hemsworth)</p>` + EX.variants.filter(v => v.skill === 'hv').map(v => `<button class="opt" data-pick="ex:${v.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="tiny muted">${v.min === v.max ? v.max : v.min + '–' + v.max} ${v.type === 'time' ? 's' : 'reps'}${v.perSide ? ' each side' : ''}</p></div></button>`).join('');
  h += `<p class="grp-title">Specific versions</p>` + EX.variants.filter(v => !v.iso && !v.skill).map(v => `<button class="opt" data-pick="ex:${v.id}"><div class="thumb">${art(v.id)}</div><div><b>${esc(v.name)}</b><p class="tiny muted">${esc(SLOT[v.slot].name)} · L${v.level}</p></div></button>`).join('');
  if (S.custom.length) h += `<p class="grp-title">My exercises</p>` + S.custom.map(c => `<button class="opt" data-pick="ex:${c.id}"><div class="thumb">${art(c.id)}</div><div><b>${esc(c.name)}</b></div></button>`).join('');
  const s = sheet(h);
  s.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) { closeSheet(); onPick(b.dataset.pick); } });
}

function customForm(id) {
  const c = S.custom.find(x => x.id === id) || { name: '', type: 'reps', min: 8, max: 12, load: false, perSide: false, steps: [] };
  const s = sheet(`<h2>${id ? 'Edit exercise' : 'New exercise'}</h2><form id="cf" class="stack">
    <div><label class="f" for="cfn">Name</label><input id="cfn" type="text" maxlength="50" required value="${esc(c.name)}"></div>
    <div><label class="f">Measured by</label><div class="seg"><button type="button" data-t="reps" aria-pressed="${c.type === 'reps'}">Reps</button><button type="button" data-t="time" aria-pressed="${c.type === 'time'}">Seconds</button></div></div>
    <div class="row"><div class="grow"><label class="f" for="cfmin">Range low</label><input id="cfmin" type="number" min="1" max="600" value="${c.min}"></div><div class="grow"><label class="f" for="cfmax">Range high</label><input id="cfmax" type="number" min="1" max="600" value="${c.max}"></div></div>
    <div class="setrow"><b>Uses added weight</b><label class="switch"><input type="checkbox" id="cfl" ${c.load ? 'checked' : ''}><i></i></label></div>
    <div class="setrow"><b>Each side</b><label class="switch"><input type="checkbox" id="cfp" ${c.perSide ? 'checked' : ''}><i></i></label></div>
    <div><label class="f" for="cfs">How to do it (one step per line)</label><textarea id="cfs">${esc((c.steps || []).join('\n'))}</textarea></div>
    <div class="row"><button type="button" class="btn grow" data-act="closesheet">Cancel</button><button class="btn pri grow">Save</button></div>
    ${id ? `<button type="button" class="btn ghost" id="cfdel" style="width:100%">Delete exercise</button>` : ''}</form>`);
  let type = c.type;
  s.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { type = b.dataset.t; s.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  s.querySelector('#cf').onsubmit = e => {
    e.preventDefault();
    const name = s.querySelector('#cfn').value.trim(); if (!name) return;
    let mn = clamp(+s.querySelector('#cfmin').value || 1, 1, 600), mx = clamp(+s.querySelector('#cfmax').value || mn, 1, 600); if (mx < mn) [mn, mx] = [mx, mn];
    const obj = { id: id || uid('c-'), name, type, min: mn, max: mx, load: s.querySelector('#cfl').checked, perSide: s.querySelector('#cfp').checked, steps: s.querySelector('#cfs').value.split('\n').map(x => x.trim()).filter(Boolean), cue: '' };
    if (id) S.custom = S.custom.map(x => x.id === id ? obj : x); else S.custom.push(obj);
    rebuildCatalog(); save(); closeSheet(); render(); toast('Exercise saved');
  };
  const del = s.querySelector('#cfdel');
  if (del) del.onclick = () => { closeSheet(); ask('Delete exercise?', 'It will also be removed from any routine that uses it. Past workouts keep their log.', 'Delete', () => { S.custom = S.custom.filter(x => x.id !== id); S.routines.forEach(r => r.items = r.items.filter(it => it.ref !== 'ex:' + id)); rebuildCatalog(); save(); render(); }); };
}

function progSheet(vid) {
  const v = VAR[vid]; const h = historyFor(vid); const b = bestSet(vid);
  const s = sheet(`<div class="row between"><h2>${esc(v.name)}</h2><button class="btn sm ghost" data-act="closesheet">Close</button></div>
    <p class="small muted">Best: ${setText(v, b)} · ${h.length} session${h.length === 1 ? '' : 's'}</p>
    ${h.length > 1 ? `<div class="fig" id="pchart" style="margin-top:10px"><svg></svg></div><p class="tiny muted">${v.load ? 'Heaviest weight' : v.type === 'time' ? 'Longest hold' : 'Best set'} per session</p>` : `<div class="empty">Log at least two sessions to see a trend.</div>`}
    <div style="margin-top:10px">${h.slice().reverse().slice(0, 12).map(x => `<div class="setrow" style="min-height:0;padding:8px 0"><span class="small">${fmtDate(x.t)}</span><span class="small muted">${x.sets.map(st => setText(v, st)).join(', ')}</span></div>`).join('')}</div>`);
  lineChart(s.querySelector('#pchart'), progressPoints(v), y => v.load ? fmtNum(y) + unit() : v.type === 'time' ? y + 's' : y + ' reps');
}

/* ============ player ============ */
let P = null, tickT = 0, keep3 = null;
function getSavedPlayer() { try { const p = JSON.parse(localStorage.getItem(LSP) || 'null'); return p && p.plan && p.plan.length ? p : null; } catch (e) { return null; } }
function savePlayer() { try { P ? localStorage.setItem(LSP, JSON.stringify(Object.assign({}, P, { phase: P.phase === 'rest' ? 'rest' : 'ready' }))) : localStorage.removeItem(LSP); } catch (e) { } }
function buildPlan(r, light, mins) {
  const plan = [];
  if (S.settings.warmup) { const vids = r.items.map(it => (resolve(it) || {}).id); EX.warmup.filter(w => !w.for).slice(0, mins && mins <= 15 ? 3 : 99).concat(EX.warmup.filter(w => w.for && w.for.some(x => vids.includes(x)))).forEach(w => plan.push({ kind: 'warm', id: w.id, name: w.name, secs: w.secs, cue: w.cue })); }
  if (r.circuit) {
    const its = r.items.filter(it => resolve(it)); let rounds = Math.max(...its.map(it => it.sets));
    if (light) rounds = Math.max(2, rounds - 1); if (mins) rounds = Math.min(rounds, mins <= 15 ? 2 : mins <= 30 ? 3 : 4);
    for (let k = 1; k <= rounds; k++) { const row = its.filter(it => it.sets >= k || light || mins); row.forEach((it, j) => plan.push({ kind: 'ex', vid: resolve(it).id, ref: it.ref, sets: 1, rest: j === row.length - 1 ? (k < rounds ? r.circuit.roundRest : 0) : it.rest, round: k, rounds, mi: j + 1, mn: row.length })); }
  } else
  trimItems(r.items, mins).forEach(it => { const v = resolve(it); if (v) plan.push({ kind: 'ex', vid: v.id, ref: it.ref, sets: light ? Math.max(2, it.sets - 1) : it.sets, rest: it.rest }); });
  if (S.settings.cooldown !== false && r.id !== 'p-mini') EX.cooldown.slice(0, mins && mins <= 15 ? 2 : mins && mins <= 30 ? 4 : 99).forEach(w => plan.push({ kind: 'warm', cool: true, id: w.id, name: w.name, secs: w.secs, cue: w.cue, sides: !!w.sides }));
  return plan;
}
function startWorkout(rid, light, mins) {
  const r = S.routines.find(x => x.id === rid); if (!r || !r.items.length) { toast('Add exercises to this routine first'); return; }
  Voice.unlock(); LockCtl.on();
  if (deloadWeek()) light = true;
  P = { rid, name: r.name + (mins ? ` (${mins} min)` : '') + (light ? ' (light)' : ''), plan: buildPlan(r, light, mins), i: 0, set: 0, log: {}, started: Date.now(), phase: 'ready', side: 0 };
  P.plan.forEach(p => { if (isWork(p)) p.log = []; });
  const ids = ['cooldown_start', 'stretch_done', 'workout_start', 'warmup_start', 'rest', 't10', 'n3', 'n2', 'n1', 'go', 'time', 'halfway', 'ex_done', 'workout_done', 'set_last', 'each_side', 'switch_side', 'pr', 'levelup', 'add_weight', 'next_generic'];
  P.plan.forEach(p => { if (p.kind === 'warm') ids.push('next_' + p.id, 'cue_' + p.id); else { const v = VAR[p.vid]; ids.push('next_' + p.vid, 'cue_' + p.vid, v.type === 'time' ? 'hold_' + holdClip(v.max) : 'tgt_' + Math.min(30, v.max)); for (let s = 1; s <= Math.min(6, p.sets); s++) ids.push('set_' + s); } });
  Voice.preload(ids);
  wakeOn();
  openPlayer();
  if (P.plan[0].kind === 'warm') { Voice.say(['warmup_start']); enterWarm(); } else { Voice.say(['workout_start']); announceSet(); }
}
/* ---- Day 1 max-rep test ---- */
const TESTS = [
  { slot: 'pullup', vid: 'pullup' }, { slot: 'pushup', vid: 'pushup' }, { slot: 'squat', vid: 'squat' }, { slot: 'row', vid: 'inv-row' },
  { slot: 'dip', vid: 'dip' }, { slot: 'split', vid: 'split-squat' }, { slot: 'pike', vid: 'pike-pushup' }, { slot: 'rdl', vid: 'sl-rdl' },
];
// thresholds: [minReps, variantId] high to low
const TEST_MAP = {
  pushup: [[35, 'decline-pushup'], [25, 'deficit-pushup'], [8, 'pushup'], [3, 'knee-pushup'], [0, 'incline-pushup']],
  squat: [[30, 'goblet-squat'], [12, 'squat'], [0, 'box-squat']],
  row: [[15, 'fe-row'], [6, 'inv-row'], [0, 'bent-row']],
  dip: [[15, 'weighted-dip'], [5, 'dip'], [1, 'neg-dip'], [0, 'bench-dip']],
  split: [[15, 'db-split'], [6, 'split-squat'], [0, 'supported-split']],
  pike: [[15, 'elevated-pike'], [5, 'pike-pushup'], [0, 'incline-pike']],
  rdl: [[20, 'sl-rdl'], [10, 'kb-rdl'], [0, 'hip-hinge']],
};
function testLevel(slot, r, hang) {
  let id;
  if (slot === 'pullup') id = r >= 12 ? 'weighted-pullup' : r >= 3 ? 'pullup' : r >= 1 ? 'assisted-pullup' : hang == null ? 'scap-pull' : hang >= 30 ? 'neg-pullup' : hang >= 10 ? 'scap-pull' : 'dead-hang';
  else id = TEST_MAP[slot].find(([m]) => r >= m)[1];
  let v = VAR[id];
  if (!hasEquip(v)) v = ladder(slot).filter(x => x.level <= v.level && hasEquip(x) && x.id !== 'db-press').pop() || ladder(slot)[0];
  return v.id;
}
function startTest() {
  Voice.unlock();
  const plan = [];
  if (S.settings.warmup) EX.warmup.forEach(w => plan.push({ kind: 'warm', id: w.id, name: w.name, secs: w.secs, cue: w.cue }));
  TESTS.forEach(t => { const v = VAR[t.vid]; if (t.slot === 'pullup' && !S.settings.equip.bar) return; if (t.slot === 'dip' && !S.settings.equip.dipbars) return; if (t.slot === 'row' && !S.settings.equip.dipbars) return; plan.push({ kind: 'test', slot: t.slot, vid: t.slot === 'rdl' ? 'sl-rdl' : t.vid, sets: 1, rest: 120, log: [] }); });
  P = { mode: 'test', rid: null, name: 'Day 1 max-rep test', plan, i: 0, set: 0, started: Date.now(), phase: 'ready', side: 0 };
  Voice.preload(['test_start', 'test_reps', 'test_hold', 'test_done', 'rest', 't10', 'n3', 'n2', 'n1', 'go', 'paused', 'resumed', 'each_side', ...plan.map(p => 'next_' + (p.vid || p.id))]);
  wakeOn(); openPlayer();
  Voice.say(['test_start']);
  if (plan[0].kind === 'warm') enterWarm(); else announceSet();
}
function finishTest() {
  const res = {}, rows = [];
  const got = slot => { const it = P.plan.filter(p => p.kind === 'test' && p.slot === slot); return it; };
  TESTS.forEach(t => {
    const items = got(t.slot); if (!items.length || !items.some(p => p.log.length)) return;
    const main = items.find(p => p.vid !== 'dead-hang'), hangIt = items.find(p => p.vid === 'dead-hang');
    if (!main || !main.log.length) return;
    const r = main.log[0].r || 0, hang = hangIt && hangIt.log.length ? hangIt.log[0].s : null;
    const nid = testLevel(t.slot, r, hang); res[t.slot] = nid;
    rows.push({ slot: t.slot, txt: r + (VAR[main.vid].perSide ? '/side' : '') + ' reps' + (hang != null ? ' · hang ' + hang + 's' : ''), was: S.levels[t.slot], now: nid });
  });
  const ex = P.plan.filter(p => p.kind === 'test').map(p => ({ v: p.vid, n: VAR[p.vid]?.name || '', sets: p.log }));
  const sess = { id: uid('s'), start: P.started, dur: Math.round((Date.now() - P.started) / 1000), rid: null, name: P.name, test: true, ex };
  if (ex.some(e => e.sets.length)) { S.sessions.push(sess); S.testedAt = Date.now(); save({ months: [monthKey(sess.start)] }); }
  Voice.say(['test_done']);
  const el = $('.player'); P = null; savePlayer(); clearInterval(tickT); wakeOff();
  if (!el) return;
  el.innerHTML = `<div class="wrapc"><div style="text-align:center;margin-top:10px"><span class="chip ok">Test complete</span><h1 class="pname" style="margin-top:10px">Your starting levels</h1><p class="muted">Based on today's max reps. You can change any of them later in the Guide.</p></div>
    <section class="card">${rows.length ? rows.map(x => `<div class="setrow"><div class="row"><div class="thumb">${art(x.now)}</div><div><b>${esc(SLOT[x.slot].name)}</b><p class="tiny muted">You did ${esc(x.txt)}</p></div></div><div style="text-align:right"><b>${esc(VAR[x.now].name)}</b><p class="tiny muted">${x.was === x.now ? 'same as before' : 'was ' + esc(VAR[x.was]?.name || '')}</p></div></div>`).join('') : '<div class="empty">Nothing was logged.</div>'}</section>
    ${rows.length ? `<button class="btn pri big" data-act="applytest" data-res="${esc(JSON.stringify(res))}">Apply these levels</button>` : ''}
    <button class="btn big" data-act="pdone">Done</button>
    <p class="tiny muted" style="text-align:center">Retest any time from the Guide tab — every 6–8 weeks works well.</p></div>`;
}
const holdClip = n => clamp(Math.round(n / 5) * 5, 10, 60);
function resumeWorkout() {
  P = getSavedPlayer(); if (!P) return; Voice.unlock(); wakeOn(); P.flags = {};
  if (P.pauseAt) { P.started += Date.now() - P.pauseAt; P.pauseAt = null; }
  openPlayer();
  if (cur().kind === 'warm') enterWarm(); else { P.restIntoNext = false; announceSet(); }
}
function openPlayer() {
  let el = $('.player'); if (!el) { el = document.createElement('div'); el.className = 'player'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Workout'); $('#layer').appendChild(el); }
  document.body.style.overflow = 'hidden';
  renderPlayer(); clearInterval(tickT); tickT = setInterval(tick, 200);
}
function closePlayer() { clearInterval(tickT); const el = $('.player'); el && el.remove(); document.body.style.overflow = ''; wakeOff(); Voice.stop(); }
const cur = () => P.plan[P.i];
const isWork = p => p && (p.kind === 'ex' || p.kind === 'test');
const isTest = () => P && P.mode === 'test';
function curV() { const p = cur(); return isWork(p) ? VAR[p.vid] : null; }
function exIndexInfo() { const ex = P.plan.filter(isWork); const n = P.plan.slice(0, P.i + 1).filter(isWork).length; return { n, total: ex.length }; }
function defaultReps(v, i) {
  if (isTest()) return 0;
  const done = P.plan[i].log || []; if (done.length) return setVal(v, done[done.length - 1]);
  const last = lastSets(v.id); if (last && last[P.set]) return setVal(v, last[P.set]);
  return v.type === 'time' ? v.min : v.min;
}
function enterWarm() { const p = cur(), prev = P.plan[P.i - 1]; P.phase = 'warm'; P.end = Date.now() + p.secs * 1000; P.flags = {}; Voice.say([...(p.cool && prev && !prev.cool ? ['cooldown_start'] : []), 'next_' + p.id, 'cue_' + p.id]); renderPlayer(); }
function announceSet() {
  const p = cur(), v = curV(); if (!v) return;
  P.phase = 'ready'; P.val = defaultReps(v, P.i); P.w = S.weights[v.id] || 0; P.side = 0;
  const ids = [];
  if (isTest()) { Voice.say([CLIPS.has('next_' + v.id) ? 'next_' + v.id : 'next_generic', v.type === 'time' ? 'test_hold' : 'test_reps', ...(v.perSide ? ['each_side'] : [])]); savePlayer(); renderPlayer(); return; }
  if (p.round) { if (p.mi === 1) ids.push(p.round === p.rounds && p.rounds > 1 ? 'cx_last' : 'cx_round_' + Math.min(10, p.round)); ids.push(CLIPS.has('next_' + v.id) ? 'next_' + v.id : 'next_generic'); if (p.round === 1 && CLIPS.has('cue_' + v.id)) ids.push('cue_' + v.id); ids.push(v.type === 'time' ? 'hold_' + holdClip(v.max) : 'tgt_' + clamp(v.max, 1, 30)); if (v.perSide) ids.push('each_side'); Voice.say(ids); savePlayer(); renderPlayer(); return; }
  if (P.set === 0) { ids.push(CLIPS.has('next_' + v.id) ? 'next_' + v.id : 'next_generic'); if (CLIPS.has('cue_' + v.id)) ids.push('cue_' + v.id); }
  ids.push(P.set === p.sets - 1 && p.sets > 1 ? 'set_last' : 'set_' + Math.min(6, P.set + 1));
  if (P.set === p.sets - 1 && p.sets > 2) { ids.push('enc_last'); setTimeout(() => rmFlash('🔥 Last set — make it count'), 600); }
  else if (P.set > 0 && (p.log[P.set - 1] || {}).e === 3) { ids.push('enc_hard'); setTimeout(() => rmFlash('💪 Tough one. Same effort — you’ve got this'), 600); }
  ids.push(v.type === 'time' ? 'hold_' + holdClip(v.max) : 'tgt_' + clamp(v.max, 1, 30));
  if (v.perSide) ids.push('each_side');
  Voice.say(ids);
  savePlayer(); renderPlayer();
}
function startHold() { P.phase = 'count'; P.end = Date.now() + 3000; P.flags = {}; Voice.stop(); renderPlayer(); }
function logSet(value) {
  coachHalt();
  const p = cur(), v = curV();
  const st = v.type === 'time' ? { s: Math.round(value) } : { r: Math.round(value) };
  st.t = Date.now() - P.started;
  if (v.load) { st.w = P.w || 0; S.weights[v.id] = P.w || 0; }
  cur().log.push(st); P.set++; P.rate = cur().round && cur().round < cur().rounds ? null : [P.i, cur().log.length - 1];
  if (!isTest()) try { pbCheck(v, st); } catch (e) { }
  if (isTest() && v.id === 'pullup' && st.r === 0 && hasEquip(VAR['dead-hang'])) P.plan.splice(P.i + 1, 0, { kind: 'test', slot: 'pullup', vid: 'dead-hang', sets: 1, rest: 60, log: [] });
  if (P.set >= p.sets) { if (!p.round) Voice.say(['ex_done']); nextItem(true); }
  else { startRest(p.rest); }
}
function startRest(secs) { P.phase = 'rest'; P.end = Date.now() + secs * 1000; P.restTotal = secs; P.flags = {}; Voice.say(['rest']); savePlayer(); renderPlayer(); }
function nextItem(withRest) {
  const p = cur();
  if (P.i >= P.plan.length - 1) { finishWorkout(); return; }
  P.i++; P.set = 0;
  if (cur().kind === 'warm') { enterWarm(); return; }
  if (withRest && isWork(p) && !(p.round && !p.rest)) { startRest(p.rest); P.restIntoNext = true; }
  else announceSet();
}
function tick() {
  if (!P || P.pauseAt) return; const now = Date.now(); const left = (P.end - now) / 1000; try { rmTick(now); } catch (e) { }
  const t = $('#ptime'), ring = $('#pring');
  if (P.phase === 'warm') {
    if (t) t.textContent = mmss(Math.ceil(left));
    if (ring) ring.style.strokeDashoffset = 754 * (1 - clamp(left / cur().secs, 0, 1));
    if (cur().sides && left <= cur().secs / 2 && !P.flags.ws) { P.flags.ws = 1; P.flags.wh = 1; Voice.beep(880); Voice.say(['switch_side']); }
    if (S.settings.coach && !cur().cool && cur().secs >= 30 && left <= cur().secs / 2 && !P.flags.wh) { P.flags.wh = 1; Voice.say(['w_half']); }
    cueCount(left);
    if (left <= 0) { Voice.beep(1046); if (P.i >= P.plan.length - 1) finishWorkout(); else { P.i++; P.set = 0; if (cur().kind === 'warm') enterWarm(); else { if (!isTest()) Voice.say(['workout_start']); announceSet(); } } }
  } else if (P.phase === 'rest') {
    if (t) t.textContent = mmss(Math.ceil(left));
    if (ring) ring.style.strokeDashoffset = 754 * (1 - clamp(left / P.restTotal, 0, 1));
    if (left <= 10.5 && !P.flags.t10 && P.restTotal > 15) { P.flags.t10 = 1; Voice.say(['t10']); }
    cueCount(left);
    if (left <= 0) { Voice.beep(1046); P.restIntoNext = false; announceSet(); }
  } else if (P.phase === 'count') {
    const n = Math.ceil(left);
    if (t) t.textContent = n > 0 ? n : 'Go';
    if (!P.flags['c' + n] && n > 0 && n <= 3) { P.flags['c' + n] = 1; Voice.say(['n' + n], { interrupt: true }); Voice.beep(); }
    if (left <= 0) { P.phase = 'hold'; P.hs = now; P.flags = {}; P.side2 = 0; Voice.say(['go'], { interrupt: true }); Voice.beep(1046, .2); renderPlayer(); }
  } else if (P.phase === 'hold') {
    const v = curV(), el = (now - P.hs) / 1000;
    if (t) t.textContent = Math.floor(el) + 's';
    if (ring) ring.style.strokeDashoffset = 754 * (1 - clamp(el / v.max, 0, 1));
    if (isTest()) { if (ring) ring.style.strokeDashoffset = 754 * (1 - clamp(el / 60, 0, 1)); return; }
    const co = S.settings.coach && S.settings.voice, half = v.max / 2;
    if (el >= half && !P.flags.half && v.max >= 20) { P.flags.half = 1; Voice.say([co && CLIPS.has('h_half') ? 'h_half' : 'halfway']); }
    if (co) {
      const s10 = Math.floor(el / 10) * 10;
      if (s10 >= 10 && s10 <= 60 && !P.flags['h' + s10] && el < v.max - 6 && Math.abs(s10 - half) > 2.5) { P.flags['h' + s10] = 1; Voice.say(['h_' + s10]); }
      if (v.max >= 30 && el >= 15 && !P.flags.tight && S.settings.coachLvl !== 'reps') { P.flags.tight = 1; if (Math.abs(15 - half) > 3) Voice.say(['h_tight']); }
      if (v.max >= 15 && el >= v.max - 5 && !P.flags.f5) { P.flags.f5 = 1; Voice.say(['h_5more']); }
    }
    if (v.perSide && !P.side2 && el >= v.max) { P.side2 = 1; P.hs = now; P.flags = {}; Voice.beep(880); Voice.say(['switch_side'], { interrupt: true }); toast('Switch sides'); return; }
    if (el >= v.max && !P.flags.done) { P.flags.done = 1; Voice.say([co && CLIPS.has('h_target') ? 'h_target' : 'time']); Voice.beep(1046, .3); }
  }
}
/* ---- Reminders: flashed on screen during every exercise; spoken (Kokoro Heart) in holds and rests, never over rep counting ---- */
const RMD = {"all":[["rm_breathe","💨 Keep breathing: breathe out as you push"],["rm_joint","🛑 Burning is fine. Joint pain is not: stop"],["rm_brace","🧱 Brace your belly, ribs down"],["rm_quality","🎯 Quality over quantity: clean form only"],["rm_slow","🐢 Slow and controlled beats fast and sloppy"],["rm_face","😌 Relax your face and jaw"]],"hold":[["rm_last5","🔥 Last 5 seconds: make it a real fight (7/10)"],["rm_notall","⚖️ Long hold: strong, not all-out"],["rm_shake","〰️ Shaking is normal: your brain is calling in more muscle"],["rm_hard","📐 Hold the hard part, not the easy top"]],"burst":[["rm_burst","⚡ Nothing to everything, fast: 10/10, breathe out"]],"rest":[["rm_sip","💧 Sip some water"],["rm_shakeout","🤲 Shake out your arms and legs"],["rm_nose","🌬️ Slow breaths in through your nose"],["rm_next","👀 Picture the next set done perfectly"],["rm_oncall","📟 On call? Tap Pause any time: your workout waits"]],"v":{"pushup-hold":[["rm_ph1","🫸 Push the floor away the whole time"],["rm_ph2","🍑 Squeeze your glutes: no sagging hips"],["rm_ph3","💪 Elbows tucked in"]],"split-hold":[["rm_sh1","⬇️ Stay low, don’t drift up"],["rm_sh2","⬆️ Chest up, weight in the front heel"]],"hollow-hold":[["rm_hh1","🔒 Lower back glued to the floor"],["rm_hh2","👃 Breathe through your nose"],["rm_hh3","🦵 Back lifting? Bend your knees"]],"wall-hs":[["rm_hs1","🙌 Arms straight, push the floor away, grow tall"],["rm_hs2","🍑 Squeeze your glutes: don’t arch"],["rm_hs3","🩹 Wrists or shoulders hurt? Come down"]],"lsit-chair":[["rm_ls1","⬇️ Push the chairs away: shoulders down"],["rm_ls2","🚫 No shrugging"]],"dead-hang":[["rm_dh1","🤲 Relax into the hang, grip hard"]],"ls-stretch":[["rm_lst1","🙇 Fold from the hips, not your back"],["rm_lst2","🦵 Knees locked"]],"ls-toetap":[["rm_ltt1","🔺 Hips high, legs straight"]],"ls-hop":[["rm_lhp1","🪶 Land softly, hips stay high"],["rm_lhp2","🫸 Weight in your hands"]],"ls-floatback":[["rm_lfb1","➡️ Shoulders forward, past your hands"]],"ls-fold":[["rm_lfd1","⬇️ Push the handles away: shoulders down"],["rm_lfd2","🦵 Front knee locked"]],"ls-legraise":[["rm_llr1","🦵 Straight knees, point your toes"]],"ls-slraise":[["rm_lsr1","🐢 Lift high, lower slowly"]],"ls-hiplift":[["rm_lhl1","💪 Lock your arms and push down"]],"lsit-tuck":[["rm_lsk1","⬇️ Push down hard: shoulders away from your ears"],["rm_lsk2","🧲 Knees to chest"]],"lsit-one":[["rm_ls11","🦵 Straight leg: knee locked, toes pointed"],["rm_lsk1","⬇️ Push down hard: shoulders away from your ears"]],"lsit-full":[["rm_lsf1","📐 Legs level, toes pointed"],["rm_lsk1","⬇️ Push down hard: shoulders away from your ears"]],"cx-curl":[["rm_cxc1","📌 Elbows pinned to your sides"],["rm_cxc2","🐢 Lower slowly"]],"cx-press":[["rm_cxp1","🧱 Ribs down: don’t lean back"]],"cx-tri":[["rm_cxt1","☝️ Elbows point up"]],"cx-squat":[["rm_cxs1","⬆️ Chest up, elbows forward"]],"cx-lunge":[["rm_cxl1","⬇️ Straight down, back knee to the floor"]],"cx-row":[["rm_cxr1","📏 Flat back: hinge, don’t round"],["rm_cxr2","🪽 Squeeze your shoulder blades"]],"cx-twist":[["rm_cxw1","🧭 Hips face forward: turn your chest"]],"hv-curl":[["rm_hv01","📌 Elbows pinned, slow on the way down"]],"hv-revfly":[["rm_hv02","🪽 Squeeze your shoulder blades"]],"hv-sidebend":[["rm_hv03","↔️ Bend sideways, not forward"]],"hv-farmer":[["rm_hv04","⚖️ Shoulders level: don’t lean"]],"hv-kickback":[["rm_hv05","🍑 Squeeze the glute, back stays flat"]],"hv-abduct":[["rm_hv06","👣 Toes forward, lift from the hip"]],"hv-chestfly":[["rm_hv07","🫀 Soft elbow, squeeze your chest"]],"hv-pallof":[["rm_hv08","🧱 Don’t let the band twist you"]],"hv-row":[["rm_hv09","↩️ Elbow back, squeeze the shoulder blade"]],"hv-punch":[["rm_hv10","🔄 Turn from the hips"]],"hv-hkpress":[["rm_hv11","🧱 Ribs down, squeeze the back glute"]],"hv-chop":[["rm_hv12","🪓 Turn your hips, not just your arms"]],"hv-pushclimb":[["rm_hv13","📏 Straight line, hips level"]],"hv-vup":[["rm_hv14","🐢 Lower slowly"]],"hv-hyper":[["rm_hv15","👀 Neck long, eyes down"]],"hv-extrot":[["rm_hv16","🔄 Lift first, then rotate"]],"hv-deadbug":[["rm_hv17","🧷 Low back pressed down"]],"door-press":[["rm_dp1","⚡ Nothing to everything, fast"]],"towel-pull":[["rm_tp1","🧻 Rip the towel in half: elbows at 90°"]]},"slot":{"pushup":[["rm_pu1","📏 Body in one straight line"],["rm_pu2","💪 Elbows about 45°, not flared"]],"pullup":[["rm_pl1","⬇️ Full hang at the bottom"],["rm_pl2","🎯 Chin clears the bar, no kipping"]],"row":[["rm_rw1","🤏 Squeeze your shoulder blades together"],["rm_rw2","📏 Hips up, body straight"]],"dip":[["rm_dp1","⬇️ Shoulders down, away from your ears"],["rm_dp2","🛑 Only as deep as your shoulders like"]],"pike":[["rm_pk1","🔺 Hips high, head goes forward of your hands"]],"squat":[["rm_sq1","🦵 Knees follow your toes"],["rm_sq2","⬆️ Chest up, heels down"]],"split":[["rm_sp1","📏 Long stance, torso tall"],["rm_sp2","🦶 Push through the front heel"]],"rdl":[["rm_rd1","🍑 Hips back, flat back"],["rm_rd2","🦵 Soft knees, feel the hamstrings"]]}};
const RM = { key: '', at: 0, n: 0, used: {} };
function rmPool(v, kind) {
  if (kind === 'rest') return RMD.rest.concat(RMD.all.slice(0, 2));
  const own = (RMD.v[v.id] || []).concat(v.slot ? RMD.slot[v.slot] || [] : []);
  if (v.type === 'time' && v.max <= 10) return RMD.burst.concat(own);
  return own.concat(own, v.type === 'time' ? RMD.hold : [], RMD.all); // the exercise's own cues come up most
}
function rmPick(pool) { const fresh = pool.filter(x => !RM.used[x[0]]); const p = fresh.length ? fresh : (RM.used = {}, pool); const x = p[Math.floor(Math.random() * p.length)]; RM.used[x[0]] = 1; return x; }
function rmFlash(txt) {
  let el = document.getElementById('rmd');
  if (!el) { el = document.createElement('div'); el.id = 'rmd'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = txt; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
function rmTick(now) {
  if (!P || P.pauseAt || P.stretchOnly || S.settings.remind === false) return;
  const ph = P.phase, work = ph === 'hold' || ph === 'ready' || ph === 'coach', rest = ph === 'rest' && !P.restIntoNext;
  if (!work && !rest) { RM.key = ''; return; }
  const v = work ? curV() : null; if (work && !v) return;
  const key = ph + ':' + P.i + ':' + P.set + ':' + (P.side || 0);
  if (key !== RM.key) { RM.key = key; RM.n = 0; RM.at = now + (ph === 'hold' ? (v.max <= 10 ? 300 : 6000) : rest ? 4000 : 9000); }
  if (now < RM.at) return;
  const pool = rest ? rmPool(null, 'rest') : rmPool(v, 'work'), x = rmPick(pool);
  rmFlash(x[1]);
  // speak in holds (between the coach's time calls) and once per rest; rep sets get the flash only, so counting isn't drowned out
  const speak = S.settings.voice && S.settings.remindVoice !== false && (ph === 'hold' ? (v.max <= 10 ? RM.n === 0 : RM.n < 3) : rest ? RM.n === 0 && (P.end - now) > 12000 : false);
  if (speak) Voice.say([x[0]]);
  RM.n++; RM.at = now + (ph === 'hold' ? 10000 : rest ? 20000 : 15000);
}
/* ======== Holds: placement tier (#2), auto-progress (#4), retest (#1) ======== */
const ISO_TIER = { easy: { n: 'Easier versions', d: -10, tip: 'Push-up hold on your knees, hold a chair in the split squat, tuck the hollow body, feet on a chair for the handstand.' },
  std: { n: 'Standard', d: 0, tip: 'Run the plan as it is.' }, strong: { n: 'Strong', d: 10, tip: 'Add a backpack, or put your feet up for the push-up hold.' }, adv: { n: 'Advanced', d: 20, tip: 'Ready for the full L-sit and the wall handstand.' } };
const ISO_BASE = {}; EX.variants.filter(v => v.iso).forEach(v => { ISO_BASE[v.id] = [v.min, v.max]; });
function isoTierOf(sec) { return sec == null ? null : sec < 15 ? 'easy' : sec < 30 ? 'std' : sec <= 60 ? 'strong' : 'adv'; }
function isoTests() { return (S.isoTests || []).slice().sort((a, b) => a.t - b.t); }
function isoTier() { const t = isoTests(); return t.length ? isoTierOf(t[t.length - 1].s) : null; }
function applyIsoTargets() {
  const tier = isoTier(), d = tier ? ISO_TIER[tier].d : 0;
  for (const [id, [mn, mx]] of Object.entries(ISO_BASE)) {
    const v = VAR[id]; if (!v || mx <= 10) continue; // short overcoming pushes stay 3–5 s
    const add = d + ((S.isoAdj || {})[id] || 0);
    v.min = Math.max(8, mn + add); v.max = Math.max(v.min + 5, mx + add);
  }
}
function retestDue() { const t = isoTests(); return !t.length ? 'first' : Date.now() - t[t.length - 1].t > 28 * 864e5 ? 'due' : null; }
function holdBestByWeek(vid, weeks = 8) {
  const out = []; const ws = startOfWeek(new Date());
  for (let i = weeks - 1; i >= 0; i--) {
    const a = new Date(ws); a.setDate(a.getDate() - 7 * i); const b = new Date(a); b.setDate(b.getDate() + 7);
    let best = null; S.sessions.forEach(s => { if (s.start < a.getTime() || s.start >= b.getTime()) return; (s.ex || []).forEach(e => { if (e.v === vid) e.sets.forEach(st => { if (st.s != null && (best == null || st.s > best)) best = st.s; }); }); });
    out.push({ wk: dkey(a), v: best });
  }
  return out;
}
function holdsCard() {
  const hasIso = S.routines.some(r => r.iso); if (!hasIso) return '';
  const tier = isoTier(), due = retestDue(), w = holdBestByWeek('pushup-hold'), vals = w.map(x => x.v).filter(x => x != null);
  const now4 = w.slice(-1)[0].v, then4 = w[w.length - 5] && w[w.length - 5].v;
  return `<section class="card"><div class="row between"><h3>Isometric holds</h3>${tier ? `<span class="chip">${ISO_TIER[tier].n}</span>` : ''}</div>
    ${vals.length >= 2 ? `<div class="row between" style="margin-top:6px"><span class="small">Best push-up hold per week</span>${spark(w.map(x => x.v == null ? (vals[0] || 0) : x.v))}<b class="num">${vals[vals.length - 1]}s</b></div>` : '<p class="small muted" style="margin-top:6px">Your best hold each week will chart here.</p>'}
    ${now4 != null && then4 != null ? `<p class="small" style="margin-top:4px">${now4 >= then4 ? '▲' : '▼'} ${Math.abs(now4 - then4)} s vs 4 weeks ago</p>` : ''}
    ${tier ? `<p class="tiny muted" style="margin-top:6px">${esc(ISO_TIER[tier].tip)}</p>` : ''}
    ${due ? `<button class="btn ${due === 'due' ? 'pri' : ''}" style="width:100%;margin-top:10px" data-act="isotest">${due === 'first' ? '⏱ Find your level: push-up hold test' : '⏱ 4-week retest: push-up hold'}</button>` : `<p class="tiny muted" style="margin-top:6px">Next retest: ${fmtDate(new Date(isoTests().slice(-1)[0].t + 28 * 864e5))}</p>`}</section>`;
}
function startIsoTest() {
  let r = S.routines.find(x => x.id === 'riso-test');
  if (!r) { r = { id: 'riso-test', iso: 3, hidden: 1, name: 'Push-up hold test', items: [{ id: uid('i'), ref: 'ex:pushup-hold', sets: 1, rest: 30 }] }; S.routines.push(r); save(); }
  sheet(`<h2>Push-up hold test</h2><p class="small">Get into the bottom of a push-up (chest a fist above the floor, elbows tucked) and hold as long as your body stays <b>straight</b>. Tap <b>Stop</b> the moment your hips sag. Push the floor away the whole time.</p>
    <p class="tiny muted">Your time sets your level: under 15 s easier versions · 15–30 s standard · 30–60 s strong · over 60 s advanced.</p><button class="btn pri big" data-act="isotestgo">Start the test</button>`);
}
/* ---- Progression for routines without their own ladder (round routines, L-sit Path drills) ----
   Rate the whole workout at the end: Easy / Just right / Hard (session RPE, Foster et al. 2001).
   Two fully completed Easy sessions in a row → one step harder (ACSM 2009: progress once you beat the target, +2–10% load).
   Two Hard sessions in a row → one step easier. Anything else → keep. After every change the count starts again. */
const SKILL_BASE = {}; EX.variants.filter(v => v.skill === 'lsit' && !['lsit-tuck', 'lsit-one', 'lsit-full'].includes(v.id)).forEach(v => { SKILL_BASE[v.id] = [v.min, v.max]; });
function applySkillTargets() {
  for (const [id, [mn, mx]] of Object.entries(SKILL_BASE)) {
    const v = VAR[id], n = (S.skillAdj || {})[id] || 0; if (!v) continue;
    const step = v.type === 'time' ? 5 : Math.max(1, Math.round(mx * 0.1));
    v.min = Math.max(1, mn + n * step); v.max = Math.max(v.min, mx + n * step);
  }
}
const progRoutine = r => !!(r && (r.circuit || r.skill === 'lsit'));
const CIRC_CAP = { rcx: 10, rhv: 3 };
function progStep(r, dir) {
  const msgs = [];
  if (r.circuit) {
    const rounds = Math.max(...r.items.map(i => i.sets)), cap = r.circuit.maxRounds || CIRC_CAP[r.id] || 6;
    if (dir > 0) {
      if (rounds < cap) { r.items.forEach(i => i.sets = rounds + 1); msgs.push(`+1 round: ${rounds} → ${rounds + 1}`); }
      else if (r.circuit.roundRest > 60) { r.circuit.roundRest -= 15; msgs.push(`Rest between rounds ${r.circuit.roundRest + 15} → ${r.circuit.roundRest} s`); }
      else {
        let n = 0; r.items.forEach(i => { const v = resolve(i); if (v && v.load && S.weights[v.id] > 0) { S.weights[v.id] = Math.round(S.weights[v.id] * 1.05 * 2) / 2 || S.weights[v.id] + S.settings.inc; n++; } });
        msgs.push(n ? `+5% weight on ${n} weighted move${n > 1 ? 's' : ''}` : 'Use a heavier weight or a stronger band next time');
      }
    } else {
      if (rounds > 2) { r.items.forEach(i => i.sets = rounds - 1); msgs.push(`−1 round: ${rounds} → ${rounds - 1}`); }
      else { r.circuit.roundRest = Math.min(180, r.circuit.roundRest + 30); msgs.push(`More rest between rounds: ${r.circuit.roundRest} s`); }
    }
  } else {
    S.skillAdj = S.skillAdj || {}; let n = 0;
    r.items.forEach(i => { const v = resolve(i); if (!v || !SKILL_BASE[v.id]) return; const cur = S.skillAdj[v.id] || 0, nx = Math.max(-2, Math.min(4, cur + dir)); if (nx !== cur) { S.skillAdj[v.id] = nx; n++; } });
    applySkillTargets();
    if (n) msgs.push(dir > 0 ? `Drill targets up ~10% (${n} drills)` : `Drill targets down ~10% (${n} drills)`);
    else msgs.push(dir > 0 ? 'Drills are at their top targets: keep the L-sit hold progressing' : 'Drills are at their easiest targets');
  }
  r.progAt = Date.now(); r.progLog = (r.progLog || []).concat({ t: Date.now(), d: dir, m: msgs.join(' · ') }).slice(-20);
  return msgs.join(' · ');
}
function rateSession(sid, rating) {
  const sess = S.sessions.find(s => s.id === sid); if (!sess) return '';
  sess.rate = rating;
  const r = S.routines.find(x => x.id === sess.rid); if (!progRoutine(r)) { save(); return ''; }
  const recent = S.sessions.filter(s => s.rid === r.id && s.rate && s.start > (r.progAt || 0)).slice(-2);
  let out = '';
  if (recent.length === 2 && recent.every(s => s.rate === 'easy' && s.full)) out = '⬆ ' + progStep(r, +1);
  else if (recent.length === 2 && recent.every(s => s.rate === 'hard')) out = '⬇ ' + progStep(r, -1);
  else if (rating === 'easy' && sess.full) out = 'One more Easy session in a row and this routine steps up.';
  else if (rating === 'easy') out = 'Easy, but not every set was done: finish the whole routine to count toward a step up.';
  else if (rating === 'hard') out = 'Noted. If the next one is Hard too, it eases off one step.';
  else out = 'Just right: keep this level.';
  save(); return out;
}
function isoAfterSession(sess) {
  const msgs = [];
  if (sess.rid === 'riso-test') { const e = (sess.ex || []).find(x => x.v === 'pushup-hold'), s = e && e.sets.length ? Math.max(...e.sets.map(x => x.s || 0)) : 0; if (s) { S.isoTests = (S.isoTests || []).concat({ t: Date.now(), s }); S.isoAdj = {}; applyIsoTargets(); msgs.push(`Push-up hold: ${s} s → ${ISO_TIER[isoTierOf(s)].n}. Your hold targets are set.`); } }
  else (sess.ex || []).forEach(e => {
    const v = VAR[e.v]; if (!v || !v.iso || v.type !== 'time' || (ISO_BASE[v.id] || [0, 0])[1] <= 10 || !e.sets.length) return;
    if (!e.sets.every(st => (st.s || 0) >= v.max)) return;
    const prev = S.sessions.filter(x => x.id !== sess.id && (x.ex || []).some(y => y.v === v.id)).slice(-1)[0], pe = prev && prev.ex.find(y => y.v === v.id);
    if (pe && pe.sets.length && pe.sets.every(st => (st.s || 0) >= v.max)) { S.isoAdj = S.isoAdj || {}; S.isoAdj[v.id] = Math.min(60, (S.isoAdj[v.id] || 0) + 5); applyIsoTargets(); msgs.push(`${v.name}: target raised to ${v.min}–${v.max} s`); }
  });
  const lu = lsitAfterSession(sess); if (lu) { msgs.push(lu); save(); Voice.say(['lsit_up']); setTimeout(() => toast(msgs.join(' · ')), 1200); return; }
  if (msgs.length) { save(); Voice.say(['iso_up']); setTimeout(() => toast(msgs.join(' · ')), 1200); }
}
/* ======== PB alert (#3) and encouragement (#14) ======== */
function pbCheck(v, st) {
  const prev = bestSet(v.id); if (!prev) return;
  const val = v.load ? (st.w || 0) * 1000 + (st.r || 0) : setVal(v, st), pv = v.load ? (prev.w || 0) * 1000 + (prev.r || 0) : setVal(v, prev);
  const already = (cur().log || []).slice(0, -1).some(x => (v.load ? (x.w || 0) * 1000 + (x.r || 0) : setVal(v, x)) > pv);
  if (val > pv && !already) { rmFlash(`🏆 New personal best: ${v.type === 'time' ? st.s + ' s' : st.r + ' reps'}${v.load && st.w ? ' @ ' + fmtNum(st.w) + unit() : ''}`); Voice.say(['pb_new']); Voice.beep(1318, .25); }
}
/* ======== On-call resume (#7) ======== */
document.addEventListener('visibilitychange', () => {
  if (!P || P.stretchOnly) return;
  if (document.hidden) { if (P.phase === 'hold' || P.phase === 'coach' || P.phase === 'count') P.hiddenAt = Date.now(); return; }
  if (P.hiddenAt && Date.now() - P.hiddenAt > 45000 && (P.phase === 'hold' || P.phase === 'coach' || P.phase === 'count')) {
    P.hiddenAt = 0; try { coachHalt(); } catch (e) { } Voice.stop(); P.phase = 'ready'; P.flags = {}; savePlayer(); renderPlayer();
    rmFlash('📟 Welcome back: that set was interrupted, so it wasn’t logged. Redo it when ready.'); Voice.say(['rm_back']);
  } else P.hiddenAt = 0;
});
/* ======== Lock-screen controls (#9) — optional: a silent track keeps iPhone media controls alive, which pauses other music ======== */
const LockCtl = {
  a: null,
  on() {
    if (!S.settings.lockctl || this.a || !('mediaSession' in navigator)) return;
    try {
      this.a = new Audio('audio/silence.mp3'); this.a.loop = true; this.a.volume = 0.01; this.a.play().catch(() => { });
      navigator.mediaSession.metadata = new MediaMetadata({ title: P ? P.name : 'Workout', artist: 'The 8' });
      navigator.mediaSession.setActionHandler('pause', () => { if (P && !P.pauseAt) A.ppause(); navigator.mediaSession.playbackState = 'paused'; });
      navigator.mediaSession.setActionHandler('play', () => { if (P && P.pauseAt) A.presume(); this.a && this.a.play().catch(() => { }); navigator.mediaSession.playbackState = 'playing'; });
      navigator.mediaSession.setActionHandler('nexttrack', () => { if (!P) return; if (P.phase === 'rest') A.pskiprest(); else if (P.phase === 'warm') A.pnextwarm(); });
    } catch (e) { }
  },
  off() { try { if (this.a) { this.a.pause(); this.a = null; } } catch (e) { } }
};
/* ======== Resting heart rate from an iPhone Shortcut (#10): #hr=58 ======== */
function hrFromURL() { const m = /^#hr=(\d{2,3})/.exec(location.hash); if (!m) return; dayRec().hr = +m[1]; save(); history.replaceState(null, '', location.pathname + '#today'); setTimeout(() => toast(`Resting heart rate ${m[1]} saved`), 400); }
function hrInfo() {
  const v = []; for (let i = 1; i <= 14; i++) { const d = new Date(); d.setDate(d.getDate() - i); const r = S.day[dkey(d)]; if (r && r.hr) v.push(r.hr); }
  const today = dayRec().hr; if (!today || v.length < 4) return null;
  const base = v.reduce((a, b) => a + b, 0) / v.length; return { today, base: Math.round(base), up: today - base };
}
/* ======== Weekly report card (#11) ======== */
function weekReport(offset = 1) {
  const ws = startOfWeek(new Date()); ws.setDate(ws.getDate() - 7 * offset); const we = new Date(ws); we.setDate(we.getDate() + 7);
  const ss = S.sessions.filter(s => s.start >= ws.getTime() && s.start < we.getTime());
  let holdSec = 0, reps = 0; ss.forEach(s => (s.ex || []).forEach(e => e.sets.forEach(st => { holdSec += st.s || 0; reps += st.r || 0; })));
  let planned = 0; if (usePlan()) for (let i = 0; i < 7; i++) { const d = new Date(ws); d.setDate(d.getDate() + i); const p = planFor(d); if (p && p.t === 'work') planned++; }
  let str = 0; try { const L = JSON.parse(localStorage.getItem('lifequest.v1') || 'null'); const pl = L && L.players[L.active]; if (pl) pl.log.forEach(x => { if (x.t >= ws.getTime() && x.t < we.getTime() && /The 8/.test(x.src || x.n || '')) str += (x.xp && x.xp.STR) || 0; }); } catch (e) { }
  return { ws, n: ss.length, planned, mins: Math.round(ss.reduce((a, s) => a + (s.dur || 0), 0) / 60), holdSec, reps, str: Math.round(str) };
}
function weekReportCard() {
  const d = new Date().getDay(); if (d !== 0 && d !== 1) return ''; // Sunday and Monday
  const r = weekReport(d === 0 ? 0 : 1); if (!r.n && !r.planned) return '';
  const k = 'wr' + dkey(r.ws); if (S.seen && S.seen[k]) return '';
  return `<section class="card" style="border-color:var(--ok)"><div class="row between"><h3>📋 ${d === 0 ? 'This week' : 'Last week'}’s report card</h3><button class="btn sm ghost" data-act="wrseen" data-k="${k}">✕</button></div>
    <div class="stats" style="margin-top:8px"><div class="stat"><div class="num">${r.n}${r.planned ? '/' + r.planned : ''}</div><div class="tiny muted">workouts</div></div><div class="stat"><div class="num">${r.mins}</div><div class="tiny muted">minutes</div></div><div class="stat"><div class="num">${Math.round(r.holdSec / 60 * 10) / 10}</div><div class="tiny muted">hold minutes</div></div></div>
    <p class="small" style="margin-top:8px">${r.reps.toLocaleString()} reps${r.str ? ` · +${r.str} STR in Life Quest` : ''}. ${r.planned && r.n >= r.planned ? 'Every planned workout done 💪' : r.planned ? `${r.planned - r.n} planned workout${r.planned - r.n > 1 ? 's' : ''} missed — next week’s plan adjusts.` : ''}</p></section>`;
}
/* ======== Hold snack on duty days (#6) and evening mobility (#18) ======== */
function startMobility() {
  Voice.unlock();
  const pick = ['cd-hip', 'or-ext', 'cd-ham', 'cd-chest', 'cd-lat', 'cd-quad', 'or-chin'];
  const all = [...EX.cooldown, ...EX.orset], plan = pick.map(id => all.find(w => w.id === id)).filter(Boolean).map(w => ({ kind: 'warm', cool: true, id: w.id, name: w.name, secs: Math.max(40, w.secs), cue: w.cue, sides: !!w.sides }));
  P = { rid: 'mobility', name: 'Evening mobility', plan, i: 0, set: 0, log: {}, started: Date.now(), phase: 'ready', side: 0, stretchOnly: true };
  Voice.preload(['mob_start', 'switch_side', 'stretch_done'].concat(plan.flatMap(p => ['next_' + p.id, 'cue_' + p.id])));
  wakeOn(); openPlayer(); Voice.say(['mob_start']); setTimeout(() => P && enterWarm(), 3800);
}
/* ======== Camera form check (#15): record a set, keep it on the phone, share it with Claude ======== */
function fdb() { return new Promise((res, rej) => { const r = indexedDB.open('the8-form', 1); r.onupgradeneeded = () => r.result.createObjectStore('v'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function formSave(blob, name) { const db = await fdb(); const id = 'f' + Date.now(); await new Promise(ok => { const t = db.transaction('v', 'readwrite'); t.objectStore('v').put({ id, name, t: Date.now(), blob }, id); t.oncomplete = ok; }); S.forms = (S.forms || []).concat({ id, name, t: Date.now() }).slice(-10); save(); }
async function formGet(id) { const db = await fdb(); return new Promise(ok => { const r = db.transaction('v').objectStore('v').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); }
function formPick(name) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'video/*'; i.setAttribute('capture', 'environment'); i.style.display = 'none'; document.body.appendChild(i);
  i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; if (f.size > 120e6) return toast('Too long — keep it under a minute'); await formSave(f, name); toast('Saved. Share it with Claude from Body → Form checks.'); };
  i.click();
}
function formsCard() {
  const F = (S.forms || []).slice().reverse();
  return `<section class="card"><h3>🎥 Form checks</h3><p class="tiny muted" style="margin:4px 0 8px">In a workout, open ⋯ → “Record this set”. Prop the phone side-on. Videos stay on this phone; tap Share and choose the Claude app to get feedback on depth, hip sag and elbow flare.</p>
    ${F.length ? F.map(f => `<div class="setrow"><div><b>${esc(f.name)}</b><p class="tiny muted">${fmtDate(new Date(f.t))}</p></div><span class="row" style="gap:6px"><button class="btn sm" data-act="formshare" data-id="${f.id}">Share</button><button class="btn sm ghost" data-act="formdel" data-id="${f.id}">✕</button></span></div>`).join('') : '<p class="small muted">No recordings yet.</p>'}</section>`;
}
/* ======== Offline check (#20) ======== */
async function offlineCheck() {
  const s = sheet(`<h2>Offline check</h2><p class="small" id="offst">Checking…</p>`);
  try {
    const sw = await (await fetch('sw.js', { cache: 'no-store' })).text(), m = /const C='([^']+)';const F=(\[.*?\]);/.exec(sw), C = m[1], F = JSON.parse(m[2]);
    const c = await caches.open(C), have = new Set((await c.keys()).map(r => new URL(r.url).pathname.replace(/^.*\/the8\//, '').replace(/^\//, '')));
    const miss = F.filter(f => f !== './' && !have.has(f));
    const st = s.querySelector('#offst');
    if (!miss.length) { st.innerHTML = `✓ All ${F.length} files are saved on this phone — workouts, pictures and every voice clip work offline.`; return; }
    st.textContent = `Downloading ${miss.length} missing files…`; let n = 0;
    for (const f of miss) { try { await c.add(f); } catch (e) { } n++; if (n % 10 === 0) st.textContent = `Downloading… ${n}/${miss.length}`; }
    st.innerHTML = `✓ Done — ${F.length} files saved for offline use.`;
  } catch (e) { s.querySelector('#offst').textContent = 'Couldn’t check (are you online?). Open the app once on Wi-Fi and try again.'; }
}
/* ======== Body figure (one-look progress) with weekly snapshots ======== */
const BF_KEYS = [['neck', 'Neck'], ['chest', 'Chest'], ['arm', 'Biceps'], ['farm', 'Forearm'], ['waist', 'Waist'], ['hip', 'Hips'], ['thigh', 'Thigh'], ['calf', 'Calf']];
function weekMeas(ws) { // latest value of each measurement up to the end of that week (carries forward)
  const end = new Date(ws); end.setDate(end.getDate() + 6); const ek = dkey(end), o = {};
  for (const [k] of [['kg'], ...BF_KEYS, ['uarm']]) { const r = latestM(k, ek); if (r) o[k] = r[k]; }
  return o;
}
function bodyShape(m) { // front-view outline shaped by the tape measurements
  const hcm = +prof().hcm || 165, g = v => (v ? +v : null), W = (c, def) => (c ? c / Math.PI * 1.15 : def);
  const chest = W(g(m.chest), 30), waist = W(g(m.waist), 27), neck = W(g(m.neck), 12), arm = W(g(m.arm) || g(m.uarm), 10), farm = W(g(m.farm), 8.5), thigh = W(g(m.thigh), 18), calf = W(g(m.calf), 12);
  const hip = W(g(m.hip), Math.max(waist * 1.04, chest * 0.9)), sh = chest * 1.3, k = 330 / hcm, cx = 100, X = v => v * k / 2, y = f => 18 + f * 330;
  const shY = y(.18), chY = y(.27), waY = y(.42), hiY = y(.52), crY = y(.56), knY = y(.75), caY = y(.84), anY = y(.97);
  const torso = `M${cx - X(neck)} ${y(.13)} C${cx - X(neck)} ${y(.16)},${cx - X(sh)} ${y(.155)},${cx - X(sh)} ${shY + 8} L${cx - X(chest)} ${chY} C${cx - X(chest)} ${chY + 22},${cx - X(waist)} ${waY - 18},${cx - X(waist)} ${waY} C${cx - X(waist)} ${waY + 14},${cx - X(hip)} ${hiY - 10},${cx - X(hip)} ${hiY} L${cx - X(hip)} ${crY} L${cx + X(hip)} ${crY} L${cx + X(hip)} ${hiY} C${cx + X(hip)} ${hiY - 10},${cx + X(waist)} ${waY + 14},${cx + X(waist)} ${waY} C${cx + X(waist)} ${waY - 18},${cx + X(chest)} ${chY + 22},${cx + X(chest)} ${chY} L${cx + X(sh)} ${shY + 8} C${cx + X(sh)} ${y(.155)},${cx + X(neck)} ${y(.16)},${cx + X(neck)} ${y(.13)} Z`;
  const leg = s => { const o = s * (X(hip) - X(thigh) * 0.98); return `M${cx + o - X(thigh)} ${crY - 6} L${cx + o + X(thigh)} ${crY - 6} C${cx + o + X(thigh)} ${knY - 34},${cx + o + X(calf) * 0.8} ${knY - 12},${cx + o + X(calf) * 0.8} ${knY} C${cx + o + X(calf)} ${caY - 14},${cx + o + X(calf)} ${caY},${cx + o + X(calf) * 0.55} ${anY} L${cx + o - X(calf) * 0.55} ${anY} C${cx + o - X(calf)} ${caY},${cx + o - X(calf)} ${caY - 14},${cx + o - X(calf) * 0.8} ${knY} C${cx + o - X(calf) * 0.8} ${knY - 12},${cx + o - X(thigh)} ${knY - 34},${cx + o - X(thigh)} ${crY - 6} Z`; };
  const armP = s => { const x0 = cx + s * (X(sh) + X(arm) * 0.55), elY = y(.38), wrY = y(.5), d = s * 7; return `M${x0 - X(arm)} ${shY + 6} C${x0 - X(arm) * 1.15} ${shY + 44},${x0 - X(arm) + d * .5} ${elY - 12},${x0 + d * .5 - X(farm)} ${elY} L${x0 + d - X(farm) * 0.6} ${wrY} L${x0 + d + X(farm) * 0.6} ${wrY} L${x0 + d * .5 + X(farm)} ${elY} C${x0 + X(arm) + d * .5} ${elY - 12},${x0 + X(arm) * 1.15} ${shY + 44},${x0 + X(arm)} ${shY + 6} Z`; };
  return { d: [torso, leg(-1), leg(1), armP(-1), armP(1)], head: [cx, y(.065), X(16), X(22)] };
}
function bodyFigSVG(W0, W1, W2, title) { // one look: this week solid, last week dashed, 2 weeks ago dotted, plus the numbers
  const s0 = bodyShape(W0), s1 = bodyShape(W1), s2 = bodyShape(W2), hasP = o => BF_KEYS.some(([k]) => o[k] != null);
  const paths = (s, attrs) => s.d.map(d => `<path d="${d}" ${attrs}/>`).join('');
  const rows = [['kg', 'Weight', unit()], ...BF_KEYS.map(([k, n]) => [k, n, lenU()])].filter(([k]) => W0[k] != null || W1[k] != null || W2[k] != null);
  const f = (o, k) => o[k] == null || o[k] === '' ? '–' : fmtNum(k === 'kg' ? +o[k] : toLen(+o[k]));
  const good = (k, d) => k === 'waist' || k === 'hip' || k === 'kg' && prof().goal === 'lean' ? d < 0 : d > 0;
  const tr = rows.map(([k, n], i) => { const yy = 62 + i * 30, base = W2[k] != null ? W2[k] : W1[k], d = W0[k] != null && base != null ? +W0[k] - +base : null, dd = d == null ? '' : (k === 'kg' ? d : toLen(d));
    return `<text x="214" y="${yy}" font-size="11.5" fill="#cfd3dc">${n}</text><text x="292" y="${yy}" font-size="11" fill="#8d94a3" text-anchor="end">${f(W2, k)}</text><text x="334" y="${yy}" font-size="11" fill="#d4a84b" text-anchor="end">${f(W1, k)}</text><text x="378" y="${yy}" font-size="12" fill="#fff" font-weight="700" text-anchor="end">${f(W0, k)}</text>${d != null && Math.abs(dd) >= 0.05 ? `<text x="420" y="${yy}" font-size="11" font-weight="700" fill="${good(k, d) ? '#6fdc8c' : '#ff8a7a'}" text-anchor="end">${d > 0 ? '+' : '−'}${fmtNum(Math.abs(dd))}</text>` : ''}`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 380" font-family="system-ui,-apple-system,sans-serif"><rect width="430" height="380" rx="16" fill="#141823"/>
    ${hasP(W2) ? `<g fill="none" stroke="#8d94a3" stroke-width="1.2" stroke-dasharray="1.5 3">${paths(s2, '')}</g>` : ''}
    <g fill="#d9604a" fill-opacity=".8" stroke="#ffb199" stroke-width="1">${paths(s0, '')}</g><ellipse cx="${s0.head[0]}" cy="${s0.head[1]}" rx="${s0.head[2]}" ry="${s0.head[3]}" fill="#5b6273"/>
    ${hasP(W1) ? `<g fill="none" stroke="#d4a84b" stroke-width="1.4" stroke-dasharray="5 3">${paths(s1, '')}</g>` : ''}
    <text x="214" y="26" font-size="13" fill="#fff" font-weight="700">${esc(title)}</text>
    <text x="292" y="44" font-size="9.5" fill="#8d94a3" text-anchor="end">2 wk ago</text><text x="334" y="44" font-size="9.5" fill="#d4a84b" text-anchor="end">last wk</text><text x="378" y="44" font-size="9.5" fill="#fff" text-anchor="end">now</text><text x="420" y="44" font-size="9.5" fill="#8d94a3" text-anchor="end">change</text>
    ${tr}
    <g font-size="9.5" fill="#cfd3dc"><rect x="214" y="342" width="10" height="10" fill="#d9604a"/><text x="228" y="351">now</text><line x1="262" y1="347" x2="282" y2="347" stroke="#d4a84b" stroke-width="1.5" stroke-dasharray="5 3"/><text x="286" y="351">last week</text><line x1="338" y1="347" x2="358" y2="347" stroke="#8d94a3" stroke-width="1.5" stroke-dasharray="1.5 3"/><text x="362" y="351">2 wks ago</text></g></svg>`;
}
function bodyFigCard() {
  const ws = startOfWeek(new Date()), wk = i => { const d = new Date(ws); d.setDate(d.getDate() - 7 * i); return d; };
  const W0 = weekMeas(wk(0)), W1 = weekMeas(wk(1)), W2 = weekMeas(wk(2));
  if (!BF_KEYS.some(([k]) => W0[k] != null)) return `<section class="card"><h3>📏 Progress figure</h3><p class="small muted">Enter your tape measurements below once a week — a figure shaped by your numbers appears here, with last week and the week before drawn as outlines.</p></section>`;
  const snaps = S.bodySnaps || {}, saved = [1, 2].map(i => [i, snaps[dkey(wk(i))]]).filter(x => x[1]);
  return `<section class="card"><div class="row between"><h3>📏 Progress figure</h3><button class="btn sm" data-act="bfsave">Save / share</button></div>
    <p class="tiny muted" style="margin:4px 0 8px">Shaped by your tape measurements. The change column compares with 2 weeks ago — green is progress (bigger muscles, smaller waist).</p>
    <div class="bfone">${bodyFigSVG(W0, W1, W2, 'Week of ' + fmtDate(ws))}</div>
    ${saved.length ? `<p class="tiny muted" style="margin:10px 0 6px">Saved pictures</p><div class="bfgrid">${saved.map(([i, u]) => `<figure style="margin:0"><img src="${u}" alt="Week ${i} ago"><figcaption class="tiny muted" style="text-align:center">${i === 1 ? 'Last week' : '2 weeks ago'}</figcaption></figure>`).join('')}</div>` : '<p class="tiny muted" style="margin-top:8px">Each week’s picture is saved automatically when you enter measurements, so you can compare them later.</p>'}</section>`;
}
async function bodyFigPNG(svg) {
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const c = document.createElement('canvas'); c.width = 860; c.height = 760; c.getContext('2d').drawImage(img, 0, 0, 860, 760); return c.toDataURL('image/png');
}
async function bodySnapThisWeek() { // the week's picture is kept so you can compare it later, even if old numbers get edited
  const ws = startOfWeek(new Date()), k = dkey(ws), wk = i => { const d = new Date(ws); d.setDate(d.getDate() - 7 * i); return d; };
  const m = weekMeas(ws); if (!BF_KEYS.some(([x]) => m[x] != null)) return null;
  const url = await bodyFigPNG(bodyFigSVG(m, weekMeas(wk(1)), weekMeas(wk(2)), 'Week of ' + fmtDate(ws)));
  S.bodySnaps = Object.assign({}, S.bodySnaps, { [k]: url }); const ks = Object.keys(S.bodySnaps).sort(); while (ks.length > 8) delete S.bodySnaps[ks.shift()];
  save(); return url;
}
/* ======== Week plan export for Life Quest and Study Hall ======== */
function exportWeek() {
  try {
    const out = { made: Date.now(), days: [], goal: prof().goal, perWeek: S.plan.perWeek || (GOALS[prof().goal] || {}).perWeek || 3 };
    const d0 = startOfWeek(new Date()); out.wk = dkey(d0); for (let i = 0; i < 7; i++) { const d = new Date(d0); d.setDate(d.getDate() + i); const p = usePlan() ? planFor(d) : null, r = todayRoutine(d); out.days.push({ k: dkey(d), t: p ? p.t : (r ? 'work' : 'rest'), name: r ? r.name : '', light: !!(p && p.lightTag), why: p && p.why || '' }); }
    const ws = startOfWeek(new Date()); let done14 = 0, plan14 = 0; for (let i = 1; i <= 14; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (S.sessions.some(s => dkey(s.start) === dkey(d))) done14++; const p = usePlan() ? planFor(d) : null; if (p ? p.t === 'work' : todayRoutine(d)) plan14++; }
    out.done14 = done14; out.plan14 = plan14; out.ready = slotReadiness().map(x => x.kind === 'level' ? x.next.name : x.v.name);
    out.hard = tooHard().map(x => SLOT[x.slot].name); out.tier = isoTier(); out.retest = retestDue(); out.holdWeeks = holdBestByWeek('pushup-hold', 4).map(x => x.v);
    out.hasIso = S.routines.some(r => r.iso && !r.hidden);
    localStorage.setItem('the8.week.v1', JSON.stringify(out));
  } catch (e) { }
}
function lqPlanCard() { // this week's plan from Life Quest (training part)
  let w = null; try { w = JSON.parse(localStorage.getItem('lq.weekplan.v1') || 'null'); } catch (e) { }
  if (!w || !w.train || w.wk !== dkey(startOfWeek(new Date()))) return '';
  const t = dkey(new Date());
  return `<section class="card"><div class="row between"><h3>📅 This week’s plan</h3><a class="btn sm ghost" href="quest/">Life Quest</a></div>
    ${w.train.map(x => `<div class="setrow"${x.k === t ? ' style="background:var(--card2);border-radius:10px;padding:8px"' : ''}><b style="min-width:42px">${esc(x.day)}</b><span class="small" style="text-align:right">${esc(x.what)}</span></div>`).join('')}
    ${w.trainNotes && w.trainNotes.length ? `<p class="tiny muted" style="margin-top:8px">${w.trainNotes.map(esc).join(' · ')}</p>` : ''}</section>`;
}
function cueCount(left) {
  const n = Math.ceil(left);
  if (n <= 3 && n >= 1 && !P.flags['c' + n]) { P.flags['c' + n] = 1; Voice.beep(n === 1 ? 990 : 880); }
}
function renderPlayer() {
  const el = $('.player'); if (!el || !P) return;
  const p = cur(), v = curV(), info = exIndexInfo();
  const prog = (P.i + (isWork(p) ? P.set / p.sets : 0)) / P.plan.length * 100;
  const head = `<div class="row between"><button class="btn sm ${P.pauseAt ? 'pri' : ''}" data-act="${P.pauseAt ? 'presume' : 'ppause'}">${P.pauseAt ? '▶ Resume' : '❚❚ Pause'}</button><span class="small muted">${p.kind === 'warm' ? (p.cool ? 'Cool-down' : 'Warm-up') : (p.round ? `Round ${p.round}/${p.rounds} · move ${p.mi}/${p.mn}` : (isTest() ? 'Test ' : 'Exercise ') + info.n + ' of ' + info.total)} · ${mmss(((P.pauseAt || Date.now()) - P.started) / 1000)}</span><span class="row" style="gap:6px">${S.settings.music ? '<button class="btn sm ghost" data-act="music" aria-label="Open Spotify">♫</button>' : ''}<button class="btn sm ghost" data-act="pmenu" aria-label="Workout options">•••</button></span></div><div class="pbar"><i style="width:${prog.toFixed(1)}%"></i></div>`;
  const ring = (label, sub) => `<div class="ring"><svg viewBox="0 0 260 260"><circle cx="130" cy="130" r="120" fill="none" stroke="var(--card2)" stroke-width="14"/><circle id="pring" cx="130" cy="130" r="120" fill="none" stroke="var(--accent)" stroke-width="14" stroke-linecap="round" stroke-dasharray="754" stroke-dashoffset="0"/></svg><div class="t"><div><b id="ptime">${label}</b><span class="muted small">${sub}</span></div></div></div>`;
  let body = '';
  if (P.pauseAt) {
    body = `<div style="text-align:center;margin:8vh 0 10px"><span class="chip hot">Paused</span><h1 class="pname" style="margin-top:12px">Workout on hold</h1><p class="muted" style="margin-top:6px">Every timer is frozen${P.phase === 'rest' ? ' — ' + mmss((P.end - P.pauseAt) / 1000) + ' of rest left' : P.phase === 'hold' ? ' — hold at ' + Math.floor((P.pauseAt - P.hs) / 1000) + 's' : ''}. Paused ${mmss((Date.now() - P.pauseAt) / 1000)} ago.</p></div>
      <div class="card"><div class="row"><div class="thumb" style="width:84px;height:68px">${art(p.kind === 'warm' ? p.id : p.vid)}</div><div><p class="small muted">${p.kind === 'warm' ? 'Warm-up' : 'Next up'}</p><b>${esc(p.kind === 'warm' ? p.name : (VAR[p.vid]?.name || ''))}</b>${isWork(p) ? `<p class="small muted">Set ${Math.min(P.set + 1, p.sets)} of ${p.sets}</p>` : ''}</div></div></div>
      <button class="btn pri big" data-act="presume">▶ Resume workout</button>
      <button class="btn big" data-act="pclose">Save &amp; exit — finish later</button>
      <p class="tiny muted" style="text-align:center">If you close the app or exit, your workout waits on the Today screen.</p>`;
  } else if (P.phase === 'warm') {
    body = `${stage3d(p.id, true)}${muscleLine(p.id)}<p class="small muted">${p.cool ? 'Cool-down stretch' + (p.sides ? ' · switch sides halfway' : '') : 'Warm-up'}</p><h1 class="pname">${esc(p.name)}</h1><p class="muted">${esc(p.cue)}</p>${ring(mmss(p.secs), 'remaining')}
      <div class="row"><button class="btn grow" data-act="pskipwarm">${p.cool ? 'Skip stretches' : 'Skip warm-up'}</button><button class="btn pri grow" data-act="pnextwarm">Next ›</button></div>`;
  } else if (P.phase === 'rest') {
    const nv = curV(), upNext = P.restIntoNext ? 'Up next' : 'Next set';
    body = `<p class="small muted" style="text-align:center">Rest</p>${ring(mmss(P.restTotal), upNext + ': ' + (P.restIntoNext ? esc(nv.name) : 'set ' + (P.set + 1) + ' of ' + p.sets))}
      ${P.rate && P.plan[P.rate[0]] && P.plan[P.rate[0]].log[P.rate[1]] && !P.plan[P.rate[0]].log[P.rate[1]].e ? `<p class="small muted" style="text-align:center;margin-top:4px">How did that set feel?</p><div class="row" style="justify-content:center"><button class="btn sm" data-act="effort" data-e="1">Easy</button><button class="btn sm" data-act="effort" data-e="2">Just right</button><button class="btn sm" data-act="effort" data-e="3">Hard</button></div>` : ''}
      <div class="row" style="justify-content:center"><button class="btn" data-act="prest" data-d="-15">−15s</button><button class="btn" data-act="prest" data-d="15">+15s</button></div>
      <div class="row" style="margin-top:6px"><div class="thumb" style="width:84px;height:68px">${art(nv.id)}</div><div><b>${esc(nv.name)}</b><p class="small muted">${nv.type === 'time' ? nv.min + '–' + nv.max + ' s' : nv.min + '–' + nv.max + ' reps'}${nv.perSide ? ' each side' : ''}${nv.load ? ' · ' + fmtNum(S.weights[nv.id] || 0) + unit() : ''}</p></div></div>
      <button class="btn pri big" data-act="pskiprest">Skip rest</button>`;
  } else if (v) {
    const sets = Array.from({ length: p.sets }, (_, k) => { const d = p.log[k]; return `<span class="${d ? 'dn' : k === P.set ? 'cur' : ''}">${d ? setText(v, d).replace('/side', '') : 'Set ' + (k + 1)}</span>`; }).join('');
    const last = lastSets(v.id);
    const top = `${stage3d(v.id, true)}${muscleLine(v.id)}${stepsBox(v)}
      <div class="row between" style="align-items:flex-end"><div><p class="small muted">${esc(SLOT[v.slot]?.name || (v.iso ? 'Isometric hold' : v.skill === 'lsit' ? 'L-sit Path' : v.skill === 'complex' ? 'Dumbbell complex' : v.skill === 'hv' ? 'Bands & kettlebell' : 'My exercise'))}${v.level ? ' · L' + v.level : ''}</p><h1 class="pname">${esc(v.name)}</h1></div><span class="row" style="gap:6px">${isTest() ? '' : '<button class="btn sm ghost" data-act="pswap" style="white-space:nowrap">Swap</button>'}<button class="btn sm ghost" data-act="phow" style="white-space:nowrap">How to</button></span></div>
      ${isTest() ? `<div class="card" style="margin:0;padding:12px;border-color:var(--accent)"><b>${v.type === 'time' ? 'Hang until your grip fails' : 'Max reps — to failure'}${v.perSide ? ' — each side' : ''}</b><p class="small muted">${v.id === 'dead-hang' ? 'No pull-ups yet is fine — this tells us where to start.' : v.id === 'sl-rdl' ? 'Bodyweight only — no weight. Count reps on your weaker leg.' : 'Go to true failure — keep going until you can’t complete one more rep with good form. Log 0 if you can’t do one.'}</p></div>` : `<div class="sets">${sets}</div>
      <p class="muted small">Target: <b style="color:var(--ink)">${v.type === 'time' ? v.min + '–' + v.max + ' s' : (v.min === v.max ? v.max : v.min + '–' + v.max) + ' reps'}${v.perSide ? ' each side' : ''}</b>${last ? ' · last time ' + last.map(st => setText(v, st).replace('/side', '')).join(', ') : ''}</p>`}`;
    const wrow = v.load && !isTest() ? `<div class="row between card" style="margin:0;padding:10px 12px"><span class="small"><b>Weight</b> (${unit()})</span><div class="row"><button class="btn icon sm" data-act="pw" data-d="-1" aria-label="Less weight">−</button><b class="num" style="font-size:26px;min-width:56px;text-align:center" id="pwv">${fmtNum(P.w)}</b><button class="btn icon sm" data-act="pw" data-d="1" aria-label="More weight">+</button></div></div>` : '';
    if (v.type === 'time') {
      if (P.phase === 'count' || P.phase === 'hold') {
        body = top + ring(P.phase === 'count' ? '3' : '0s', P.phase === 'count' ? 'get ready' : isTest() ? 'hold on' : 'target ' + v.max + 's') + `<button class="btn pri big" data-act="pstophold">${P.phase === 'hold' ? 'Done — log time' : 'Cancel'}</button>`;
      } else {
        body = top + wrow + `<div class="counter"><button class="btn" data-act="pval" data-d="-5" aria-label="5 seconds less">−</button><div class="val num" aria-live="polite">${P.val}s</div><button class="btn" data-act="pval" data-d="5" aria-label="5 seconds more">+</button></div>
        <div class="row"><button class="btn grow" data-act="plog">Log ${P.val}s</button><button class="btn pri grow" data-act="phold">Start timer</button></div>`;
      }
    } else if (P.phase === 'coach') {
      body = top + wrow + `<div class="coachp" aria-live="polite"><div class="num" id="corep">0 / ${P.coReps}</div><div id="coph">Get set</div><div class="cobar"><i id="cobar"></i></div></div>
        <button class="btn pri big" data-act="cstop">Can’t do more — log the reps done</button><button class="btn sm ghost" data-act="pain" style="margin:0 auto;display:block">Something hurts?</button><p class="tiny muted" style="text-align:center">Pace: ${paceName()} · Pause stops the coach and the figure.</p>`;
    } else {
      const canCoach = S.settings.coach && S.settings.voice && !isTest() && coachPlan(v.id);
      body = top + wrow + (canCoach ? `<div class="row"><button class="btn pri grow big" data-act="cstart">▶ Start with coach</button></div><div class="row between" style="margin:-2px 2px 6px"><button class="btn sm ghost" data-act="pace">Pace: ${paceName()}</button><span class="tiny muted">${v.perSide ? 'both sides, ' : ''}${P.val} reps</span></div>` : '') + `<div class="counter"><button class="btn" data-act="pval" data-d="-1" aria-label="One rep less">−</button><div class="val num" aria-live="polite">${P.val}</div><button class="btn" data-act="pval" data-d="1" aria-label="One rep more">+</button></div>
        <p class="tiny muted" style="text-align:center;margin-top:-6px">${v.perSide ? (isTest() ? 'your weaker side counts' : 'reps per side — do one leg/arm, then the other') : isTest() ? 'tap + for each rep, or enter it after' : 'reps done this set'}</p>
        <button class="btn pri big" data-act="plog">${isTest() ? 'Log my max: ' : 'Done — log '}${P.val} rep${P.val === 1 ? '' : 's'}</button>${isTest() ? '' : '<button class="btn sm ghost" data-act="pain" style="margin:0 auto;display:block">Something hurts?</button>'}`;
    }
  }
  // keep the running 3D figure between re-renders of the same exercise (no flicker / restart)
  const old3 = el.querySelector('.stage3d') || keep3;
  el.innerHTML = `<div class="wrapc">${head}${body}</div>`;
  const new3 = el.querySelector('.stage3d');
  if (old3 && new3 && old3._m && old3.dataset.v3 === new3.dataset.v3) new3.replaceWith(old3); else mount3d(el);
  if (new3 || old3) keep3 = el.querySelector('.stage3d') || old3;
  Art.animate(); tick();
}
function finishWorkout() {
  if (isTest()) return finishTest();
  if (P.stretchOnly) { Voice.say(['stretch_done']); const el = $('.player'); P = null; savePlayer(); clearInterval(tickT); wakeOff(); if (el) el.innerHTML = `<div class="wrapc"><div style="text-align:center;margin-top:16vh"><span class="chip ok">Stretches done</span><h1 class="pname" style="margin-top:12px">Nice, ${esc(prof().name || 'there')}</h1><p class="muted">Drink some water. An easy walk is a great next step.</p></div><button class="btn pri big" data-act="pdone">Done</button></div>`; return; }
  let ex = P.plan.map(p => p.kind === 'ex' ? { v: p.vid, n: VAR[p.vid]?.name || '', sets: p.log || [] } : null).filter(Boolean);
  if (P.plan.some(p => p.round)) { const m = {}; ex.forEach(e => { if (m[e.v]) m[e.v].sets = m[e.v].sets.concat(e.sets); else m[e.v] = { v: e.v, n: e.n, sets: e.sets.slice() }; }); ex = Object.values(m); }
  const prs = [];
  ex.forEach(e => { const v = VAR[e.v]; if (!v || !e.sets.length) return; const prev = bestSet(e.v); const mine = e.sets.reduce((b, st) => { const sc = v.load ? (st.w || 0) * 1000 + (st.r || 0) : setVal(v, st); return !b || sc > b.sc ? { sc, st } : b; }, null); const psc = prev ? (v.load ? (prev.w || 0) * 1000 + (prev.r || 0) : setVal(v, prev)) : -1; if (prev && mine.sc > psc) prs.push({ v, st: mine.st }); });
  const full = P.plan.filter(p => p.kind === 'ex').every(p => (p.log || []).length >= p.sets);
  const sess = { id: uid('s'), start: P.started, dur: Math.round((Date.now() - P.started) / 1000), rid: P.rid, name: P.name, ex, full, ...(P.pain ? { pain: P.pain } : {}) };
  const logged = ex.some(e => e.sets.length);
  if (logged) { S.sessions.push(sess); save({ months: [monthKey(sess.start)] }); try { isoAfterSession(sess); } catch (e) { } }
  LockCtl.off();
  const ready = slotReadiness();
  const ids = ['workout_done']; if (prs.length) ids.push('pr'); if (ready.length) ids.push('levelup');
  Voice.say(ids);
  const totalReps = ex.reduce((a, e) => a + e.sets.reduce((b, st) => b + (st.r || 0), 0), 0);
  const rate = logged && progRoutine(S.routines.find(x => x.id === P.rid));
  const el = $('.player'); P = null; savePlayer(); clearInterval(tickT);
  if (!el) return;
  el.innerHTML = `<div class="wrapc"><div style="text-align:center;margin-top:10px"><span class="chip ok">Workout complete</span><h1 class="pname" style="margin-top:10px">Great job${prof().name ? ', ' + esc(prof().name) : ''}</h1><p class="muted">${esc(sess.name)} · ${fmtDate(sess.start)}</p></div>
    <div class="stats"><div class="stat"><div class="num">${Math.round(sess.dur / 60)}</div><div class="tiny muted">minutes</div></div><div class="stat"><div class="num">${ex.reduce((a, e) => a + e.sets.length, 0)}</div><div class="tiny muted">sets</div></div><div class="stat"><div class="num">${totalReps}</div><div class="tiny muted">reps</div></div></div>
    ${rate ? `<section class="card" id="srate" style="border-color:var(--accent)"><h3>How was the whole workout?</h3><p class="small muted">${full ? 'All sets done.' : 'Some sets were skipped.'} Two Easy in a row makes this routine one step harder; two Hard in a row eases it off.</p><div class="row" style="margin-top:8px"><button class="btn" data-act="srate" data-s="${sess.id}" data-r="easy">😌 Easy</button><button class="btn" data-act="srate" data-s="${sess.id}" data-r="ok">👍 Just right</button><button class="btn" data-act="srate" data-s="${sess.id}" data-r="hard">🥵 Hard</button></div></section>` : ''}
    ${logged ? `<section class="card"><h3>Muscles you trained</h3>${bodyMap(muscleScores(ex))}</section>` : ''}
    ${prs.length ? `<section class="card"><h3>New personal records</h3>${prs.map(x => `<div class="setrow" style="min-height:0;padding:8px 0"><span>${esc(x.v.name)}</span><b>${setText(x.v, x.st)}</b></div>`).join('')}</section>` : ''}
    ${ready.length ? `<section class="card" style="border-color:var(--accent)"><h3>Ready to level up</h3>${ready.map(x => `<div class="setrow"><span>${esc(SLOT[x.slot].name)}: ${x.kind === 'level' ? esc(x.next.name) : '+' + S.settings.inc + unit()}</span><button class="btn pri sm" data-act="levelup" data-slot="${x.slot}">Apply</button></div>`).join('')}</section>` : ''}
    <section class="card">${ex.map(e => { const v = VAR[e.v] || { type: 'reps' }; return `<div class="setrow" style="min-height:0;padding:8px 0"><span>${esc(e.n)}</span><span class="small muted">${e.sets.map(st => setText(v, st)).join(', ') || 'skipped'}</span></div>`; }).join('')}</section>
    ${logged ? '' : '<p class="muted small" style="text-align:center">Nothing was logged, so this one was not saved.</p>'}
    ${logged ? `<button class="btn big" style="border-color:#d4a64a;color:#f2c94c" data-act="lqsend" data-s="${sess.id}">⚔ Send to Life Quest</button><button class="btn" style="margin-top:6px" data-act="lqsend" data-s="${sess.id}" data-go="1">Send and open Life Quest</button>` : ''}
    <button class="btn pri big" data-act="pdone">Done</button></div>`;
  wakeOff();
}

/* ============ actions ============ */
const A = {
  lqsend: el => { const one = el.dataset.s; const list = one ? S.sessions.filter(x => x.id === one) : lqUnsent(); if (!list.length) return; lqSend(list); if (el.dataset.go) { location.href = 'quest/'; return; } toast(`Sent ${list.length} workout${list.length > 1 ? 's' : ''} to Life Quest`); const y = window.scrollY; render(); window.scrollTo(0, y); el.disabled = true; el.textContent = '✓ Sent to Life Quest'; },
  setup: () => setupSheet(1),
  food: () => foodSheet(),
  water: el => { const r = dayRec(); r.water = Math.max(0, (r.water || 0) + +el.dataset.d); save(); const y = window.scrollY; render(); window.scrollTo(0, y); },
  orset: () => startORset(),
  mobility: () => startMobility(),
  isotest: () => startIsoTest(),
  isotestgo: () => { closeSheet(); startWorkout('riso-test'); },
  wrseen: el => { S.seen = Object.assign({}, S.seen, { [el.dataset.k]: 1 }); save(); render(); },
  offline: () => offlineCheck(),
  bfsave: async () => { const url = await bodySnapThisWeek(); if (!url) return toast('Add measurements first'); const a = document.createElement('a'); a.href = url; a.download = 'progress-' + dkey(new Date()) + '.png'; try { const b = await (await fetch(url)).blob(), f = new File([b], a.download, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'My progress' }); return; } } catch (e) { } a.click(); toast('Saved this week’s figure'); render(); },
  formrec: () => { const v = curV(); closeSheet(); formPick((v ? v.name : 'Workout') + ' · set ' + ((P && P.set || 0) + 1)); },
  formshare: async el => { const r = await formGet(el.dataset.id); if (!r) return toast('Video not found on this phone'); const f = new File([r.blob], (r.name.replace(/[^\w ]+/g, '') || 'form') + '.mp4', { type: r.blob.type || 'video/mp4' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: 'Form check: ' + r.name + ' — please review my form (depth, hip sag, elbow flare).' }); else { const u = URL.createObjectURL(r.blob); open(u); } } catch (e) { } },
  formdel: async el => { const db = await fdb(); db.transaction('v', 'readwrite').objectStore('v').delete(el.dataset.id); S.forms = (S.forms || []).filter(x => x.id !== el.dataset.id); save(); render(); },
  print: () => window.print(),
  effort: el => { const [i, j] = P.rate || []; const st = P.plan[i] && P.plan[i].log[j]; if (st) { st.e = +el.dataset.e; savePlayer(); renderPlayer(); } },
  mistake: el => { UI.mk = UI.mk || {}; UI.mk[el.dataset.slot] = !UI.mk[el.dataset.slot]; render(); },
  stepsave: () => { const v = parseInt(($('#stepsin') || {}).value, 10); if (!(v >= 0 && v < 200000)) { toast('Enter your steps'); return; } dayRec().steps = v; save(); render(); toast('Steps saved'); },
  shortcut: () => sheet(`<h2>Steps from your iPhone</h2><p class="small">A web app can’t read Apple Health directly, but an iPhone Shortcut can send today’s steps in one tap:</p><ol class="small" style="padding-left:18px;line-height:1.6"><li>Open <b>Shortcuts</b> → <b>+</b>.</li><li>Add <b>Find Health Samples</b>: Type <i>Steps</i>, Start Date <i>is today</i>.</li><li>Add <b>Calculate Statistics</b>: <i>Sum</i>.</li><li>Add <b>Open URLs</b> with <code>${esc(location.origin + location.pathname)}#steps=</code> then tap the variable <i>Statistics</i> right after the =.</li><li>Name it “Send steps”. Run it any evening — The 8 opens and saves the number.</li></ol><p class="small muted">Huawei Health: type the number from the Health app into Body → Steps.</p>`),
  seenreview: () => { S.plan.seenReview = true; save(); render(); },
  calmode: el => { S.plan.mark = el.dataset.v; save(); render(); },
  calmove: el => { const [y, m] = S.plan.view.split('-').map(Number), d = new Date(y, m - 1 + +el.dataset.d, 1); S.plan.view = monthKey(d); save(); render(); },
  calday: el => { const k = el.dataset.k, m = S.plan.mark || 'duty'; if (m === 'clear' || S.cal[k] === m) delete S.cal[k]; else S.cal[k] = m; PCACHE.k = ''; save(); const y = window.scrollY; render(); window.scrollTo(0, y); },
  perweek: el => { S.plan.perWeek = +el.dataset.v || 0; PCACHE.k = ''; save(); const y = window.scrollY; render(); window.scrollTo(0, y); },
  psex: el => { prof().sex = el.dataset.v; save(); render(); },
  setgoal: el => { setGoal(el.dataset.v); render(); toast('Goal changed — plan rebuilt'); },
  stretchnow: el => startStretch(!!el.dataset.rec),
  icsmonth: () => {
    const [y, m] = S.plan.view.split('-').map(Number), mm = planMonth(y, m - 1), [hh, mi] = (S.settings.remindAt || '18:00').split(':').map(Number);
    const p2 = n => String(n).padStart(2, '0'), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', ev = [];
    Object.values(mm).filter(x => x.k.startsWith(S.plan.view) && (x.t === 'work' || x.t === 'recover') && new Date(x.k + 'T23:59') >= new Date()).forEach(x => {
      const r = S.routines.find(q => q.id === x.rid), d = x.k.replace(/-/g, ''), title = x.t === 'work' ? 'The 8 — ' + (r ? r.name.split(' · ')[0] : 'Workout') + (x.lightTag ? ' (light)' : '') : 'The 8 — Recovery: stretch + walk';
      const end = new Date(+x.k.slice(0, 4), +x.k.slice(5, 7) - 1, +x.k.slice(8), hh, mi + (x.t === 'work' ? 50 : 30));
      ev.push(['BEGIN:VEVENT', 'UID:the8-' + d + '@the8', 'DTSTAMP:' + stamp, `DTSTART:${d}T${p2(hh)}${p2(mi)}00`, `DTEND:${d}T${p2(end.getHours())}${p2(end.getMinutes())}00`, 'SUMMARY:' + title, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    });
    if (!ev.length) { toast('No upcoming workouts in this month'); return; }
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The 8//EN', ...ev, 'END:VCALENDAR'].join('\r\n');
    try { const a = document.createElement('a'); a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); a.download = 'the8-' + S.plan.view + '.ics'; document.body.appendChild(a); a.click(); a.remove(); toast(ev.length + ' events — open the file to add them'); } catch (e) { toast('Calendar file blocked here — try from the home-screen app'); }
  },
  tab: el => go(el.dataset.k), go: el => go(el.dataset.h), closesheet: () => closeSheet(),
  welcomed: () => { S.welcomed = true; save(); render(); },
  start: el => { const lt = !!el.dataset.light, go_ = () => (S.settings.precheck && el.dataset.r !== 'p-mini' ? precheck(el.dataset.r, lt) : startWorkout(el.dataset.r, lt)); if (getSavedPlayer()) { ask('Replace workout in progress?', 'Your unfinished workout will be discarded.', 'Start new', () => { P = null; savePlayer(); go_(); }); } else go_(); },
  resume: () => resumeWorkout(),
  discard: () => ask('Discard workout?', 'The sets you logged in it will be lost.', 'Discard', () => { P = null; savePlayer(); render(); }),
  pickstart: () => { const s = sheet(`<h2>Pick a routine</h2>${S.routines.filter(r => !r.hidden).map(r => `<button class="opt" data-r="${r.id}"><div class="thumb">${art(resolve(r.items[0] || { ref: 'slot:pushup' })?.id)}</div><div><b>${esc(r.name)}</b><p class="tiny muted">${r.items.length} exercises · ~${estMinutes(r)} min</p></div></button>`).join('')}`); s.addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) { closeSheet(); A.start(b); } }); },
  levelup: el => {
    const slot = el.dataset.slot, r = readiness(S.levels[slot]); if (!r) return;
    if (r.kind === 'level') { S.levels[slot] = r.next.id; toast(SLOT[slot].name + ': now ' + r.next.name); }
    else { S.weights[r.v.id] = (S.weights[r.v.id] || 0) + S.settings.inc; toast(r.v.name + ': ' + fmtNum(S.weights[r.v.id]) + unit() + ' next time'); }
    save(); el.closest('.setrow') ? el.replaceWith(Object.assign(document.createElement('span'), { className: 'chip ok', textContent: 'Applied' })) : render();
  },
  newroutine: () => { const r = { id: uid('r'), name: 'New routine', items: [] }; S.routines.push(r); save(); go('routine-' + r.id); },
  duproutine: el => { const r = S.routines.find(x => x.id === el.dataset.r); const c = JSON.parse(JSON.stringify(r)); c.id = uid('r'); c.name = r.name + ' (copy)'; c.items.forEach(i => i.id = uid('i')); S.routines.push(c); save(); render(); toast('Routine duplicated'); },
  delroutine: el => { const r = S.routines.find(x => x.id === el.dataset.r); ask('Delete “' + esc(r.name) + '”?', 'Days scheduled with it become rest days. Past workouts are kept.', 'Delete', () => { S.routines = S.routines.filter(x => x !== r); for (const k in S.schedule) if (S.schedule[k] === r.id) delete S.schedule[k]; save(); render(); }); },
  mv: el => { const r = S.routines.find(x => x.id === el.dataset.r), i = +el.dataset.i, j = i + +el.dataset.d; [r.items[i], r.items[j]] = [r.items[j], r.items[i]]; save(); render(); },
  sets: el => { const r = S.routines.find(x => x.id === el.dataset.r), it = r.items[+el.dataset.i]; it.sets = clamp(it.sets + +el.dataset.d, 1, 8); save(); render(); },
  rmitem: el => { const r = S.routines.find(x => x.id === el.dataset.r); r.items.splice(+el.dataset.i, 1); save(); render(); },
  additem: el => { const r = S.routines.find(x => x.id === el.dataset.r); pickExerciseSheet(ref => { r.items.push({ id: uid('i'), ref, sets: 3, rest: S.settings.rest }); save(); render(); window.scrollTo(0, document.body.scrollHeight); }); },
  customform: el => customForm(el.dataset.id),
  progsheet: el => progSheet(el.dataset.v),
  addbw: () => { const v = parseFloat($('#bwin').value); if (!(v > 20 && v < 400)) { toast('Enter a weight'); return; } const d = dkey(new Date()); S.body = S.body.filter(b => b.d !== d); S.body.push({ d, kg: v }); save(); render(); toast('Logged'); },
  delsession: el => ask('Delete this workout?', 'It will be removed from your history and progress.', 'Delete', () => { const s = S.sessions.find(x => x.id === el.dataset.id); S.sessions = S.sessions.filter(x => x !== s); save({ months: s ? [monthKey(s.start)] : [] }); render(); }),
  guidevar: el => { UI.guideVar[el.dataset.slot] = el.dataset.v; render(); },
  setlevel: el => { S.levels[el.dataset.slot] = el.dataset.v; save(); render(); toast('You now train ' + VAR[el.dataset.v].name); },
  playcue: el => { Voice.unlock(); const id = el.dataset.v; Voice.say(['next_' + id, 'cue_' + id], { interrupt: true }); },
  testvoice: () => { Voice.unlock(); Voice.say(['next_pushup', 'set_1', 'tgt_12'], { interrupt: true }); },
  seg: el => { const k = el.dataset.k; let v = el.dataset.v; if (!['unit', 'tempo', 'coachLvl', 'q3d'].includes(k)) v = +v; S.settings[k] = v; save(); applyLook(); render(); if (k === 'q3d') toast('3D quality changes on the next screen'); },
  tc: el => { const k = el.dataset.k, t = S.settings.tempoC; t[k] = clamp((t[k] || 0) + +el.dataset.d, k === 'ecc' || k === 'con' ? 1 : 0, 8); S.settings.tempo = 'custom'; save(); render(); },
  pace: () => { const o = ['beginner', 'advanced', 'pro', 'custom']; S.settings.tempo = o[(o.indexOf(S.settings.tempo) + 1) % o.length]; save(); P ? renderPlayer() : render(); },
  music: () => openMusic(),
  cstart: () => { Voice.unlock(); coachStart(); },
  cstop: () => coachStop(true),
  cdemo: el => { Voice.unlock(); coachDemo(el); },
  export: () => {
    const json = JSON.stringify(S);
    const s = sheet(`<h2>Backup</h2><p class="small muted">Copy this text and keep it somewhere safe (Notes, email to yourself). Import it later on any device.</p><textarea id="exp" readonly style="min-height:160px;font-size:12px">${esc(json)}</textarea><div class="row" style="margin-top:10px"><button class="btn grow" id="dl">Download file</button><button class="btn pri grow" id="cp">Copy</button></div>`);
    s.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(json); toast('Copied'); } catch (e) { const t = s.querySelector('#exp'); t.select(); toast('Select all and copy'); } };
    s.querySelector('#dl').onclick = () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'the8-backup-' + dkey(new Date()) + '.json'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('Download blocked here — use Copy'); } };
  },
  import: () => {
    const s = sheet(`<h2>Import backup</h2><p class="small muted">Paste backup text or choose a backup file. This replaces the data on this device.</p><input type="file" accept="application/json,.json" id="impf" style="margin:10px 0"><textarea id="impt" placeholder="Paste backup here"></textarea><div class="row" style="margin-top:10px"><button class="btn grow" data-act="closesheet">Cancel</button><button class="btn pri grow" id="impok">Import</button></div>`);
    s.querySelector('#impf').onchange = async e => { const f = e.target.files[0]; if (f) s.querySelector('#impt').value = await f.text(); };
    s.querySelector('#impok').onclick = () => { try { const d = JSON.parse(s.querySelector('#impt').value); if (!d || !d.routines) throw 0; S = migrate(d); S.updatedAt = Date.now(); rebuildCatalog(); save({ months: S.sessions.map(x => monthKey(x.start)) }); closeSheet(); render(); toast('Backup imported'); } catch (e) { toast('That doesn’t look like a backup'); } };
  },
  reset: () => ask('Reset everything?', 'All workouts, routines and settings go back to the start. Export a backup first if you might want them.', 'Reset', () => { const keep = S.sessions.map(x => monthKey(x.start)); S = defaults(); rebuildCatalog(); save({ months: keep }); render(); toast('Reset done'); }),
  // player
  pclose: () => { coachHalt(); if (!P.pauseAt) P.pauseAt = Date.now(); savePlayer(); closePlayer(); P = null; render(); toast('Saved — resume from Today'); },
  ppause: () => { P.pauseAt = Date.now(); Voice.stop(); Voice.say(['paused']); savePlayer(); renderPlayer(); },
  presume: () => { Voice.unlock(); const d = Date.now() - P.pauseAt; if (P.end) P.end += d; if (P.hs) P.hs += d; P.started += d; P.pauseAt = null; Voice.say(['resumed']); savePlayer(); renderPlayer(); },
  starttest: () => { const go2 = () => { P = null; savePlayer(); startTest(); }; if (getSavedPlayer()) ask('Replace workout in progress?', 'Your unfinished workout will be discarded.', 'Start test', go2); else go2(); },
  applytest: el => { const res = JSON.parse(el.dataset.res); Object.assign(S.levels, res); save(); el.replaceWith(Object.assign(document.createElement('span'), { className: 'chip ok', textContent: 'Levels applied ✓' })); toast('Starting levels set'); },
  pmenu: () => {
    const p = cur(), v = curV();
    const s = sheet(`<h2>Workout options</h2>
      ${v ? `<button class="opt" data-act="formrec"><div><b>🎥 Record this set</b><p class="tiny muted">For a form check — share it with Claude later from Body</p></div></button>` : ''}
      ${v && v.slot && !isTest() ? `<button class="opt" data-o="swap"><div><b>Change version</b><p class="tiny muted">Easier or harder ${esc(SLOT[v.slot].name.toLowerCase())}, just for today</p></div></button>` : ''}
      ${p.kind === 'test' ? `<button class="opt" data-o="skipex"><div><b>Skip this test</b><p class="tiny muted">Keeps your current level for this move</p></div></button>` : ''}
      ${p.kind === 'ex' ? `<button class="opt" data-o="skipset"><div><b>Skip this set</b></div></button><button class="opt" data-o="skipex"><div><b>Skip this exercise</b></div></button><button class="opt" data-o="addset"><div><b>Add one more set</b></div></button>` : ''}
      ${v && !isTest() ? `<button class="opt" data-o="pain"><div><b>Something hurts</b><p class="tiny muted">Switch to an easier version, or skip it</p></div></button>` : ''}
      ${v && p.log && p.log.length ? `<button class="opt" data-o="fixlast"><div><b>Fix the last set</b><p class="tiny muted">Logged ${setText(v, p.log[p.log.length - 1])}</p></div></button>` : ''}
      <button class="opt" data-o="pause"><div><b>Pause</b><p class="tiny muted">Freeze all timers — e.g. an emergency call</p></div></button>
      <button class="opt" data-o="exit"><div><b>Save &amp; exit</b><p class="tiny muted">Resume later from Today</p></div></button>
      <button class="opt" data-o="finish"><div><b>Finish ${isTest() ? 'test' : 'workout'} now</b><p class="tiny muted">Saves what you've logged</p></div></button>
      <button class="opt" data-o="quit"><div><b>Quit without saving</b></div></button>`);
    s.addEventListener('click', e => {
      const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return; closeSheet(); Voice.stop();
      if (o === 'skipset') { P.set++; if (P.set >= p.sets) nextItem(false); else announceSet(); }
      if (o === 'skipex') nextItem(false);
      if (o === 'addset') { p.sets++; renderPlayer(); }
      if (o === 'finish') finishWorkout();
      if (o === 'pause') A.ppause();
      if (o === 'exit') A.pclose();
      if (o === 'quit') ask('Quit workout?', 'Nothing from this workout will be saved.', 'Quit', () => { P = null; savePlayer(); closePlayer(); render(); });
      if (o === 'pain') A.pain();
      if (o === 'fixlast') { const st = p.log[p.log.length - 1], key = v.type === 'time' ? 's' : 'r'; const nv = prompt(v.type === 'time' ? 'Seconds held' : 'Reps done', st[key]); if (nv !== null && !isNaN(+nv)) { st[key] = Math.max(0, Math.round(+nv)); savePlayer(); renderPlayer(); toast('Set updated'); } }
      if (o === 'swap') { const s2 = sheet(`<h2>Change version</h2>${ladder(v.slot).map(x => `<button class="opt ${x.id === v.id ? 'sel' : ''}" data-v="${x.id}"><div class="thumb">${art(x.id)}</div><div><b>L${x.level} · ${esc(x.name)}</b><p class="tiny muted">${x.type === 'time' ? x.min + '–' + x.max + 's' : x.min + '–' + x.max + ' reps'}</p></div></button>`).join('')}<label class="row small" style="margin-top:12px"><input type="checkbox" id="keepsw" style="width:22px;height:22px"> Make this my level from now on</label>`);
        s2.addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (!b) return; const keep = s2.querySelector('#keepsw').checked; p.vid = b.dataset.v; if (keep) { S.levels[v.slot] = b.dataset.v; save(); } closeSheet(); announceSet(); }); }
    });
  },
  v3d: el => { const m = ctl3(el); if (!m) return; m.view(el.dataset.v); el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)); },
  p3d: el => { const m = ctl3(el); if (!m) return; const next = !m.isPlaying(); m.play(next); setPB(el, next); },
  s3d: el => { const m = ctl3(el); if (!m) return; const seq = { '1×': ['½×', .5], '½×': ['¼×', .25], '¼×': ['1×', 1] }[el.textContent]; el.textContent = seq[0]; m.speed(seq[1]); },
  phow: () => { const v = curV(); const sh = sheet(`<div class="row between"><h2>${esc(v.name)}</h2><button class="btn sm ghost" data-act="closesheet">Close</button></div>${stage3d(v.id)}${muscleLine(v.id)}${stepsBox(v)}${progChart(v.id)}`); mount3d(sh); },
  pval: el => { const v = curV(); P.val = clamp(P.val + +el.dataset.d, 0, v.type === 'time' ? 600 : 200); renderPlayer(); },
  pw: el => { P.w = Math.max(0, Math.round((P.w + +el.dataset.d * S.settings.inc) * 10) / 10); const w = $('#pwv'); if (w) w.textContent = fmtNum(P.w); },
  plog: () => logSet(P.val),
  phold: () => startHold(),
  pstophold: () => { if (P.phase === 'count') { P.phase = 'ready'; renderPlayer(); return; } const el = Math.round((Date.now() - P.hs) / 1000); P.val = el; logSet(el); },
  prest: el => { P.end += +el.dataset.d * 1000; P.restTotal = Math.max(P.restTotal + +el.dataset.d, 5); if (P.end < Date.now() + 1000) P.end = Date.now() + 1000; P.flags = {}; tick(); },
  pskiprest: () => { Voice.stop(); P.restIntoNext = false; announceSet(); },
  pskipwarm: () => { Voice.stop(); while (P.i < P.plan.length - 1 && cur().kind === 'warm') P.i++; P.set = 0; if (isWork(cur())) { if (!isTest()) Voice.say(['workout_start']); announceSet(); } else finishWorkout(); },
  pnextwarm: () => { Voice.stop(); P.end = Date.now(); tick(); },
  srate: el => { const d = el.dataset, m = rateSession(d.s, d.r); const c = $('#srate'); if (c) c.innerHTML = `<h3>Thanks: rated ${d.r === 'ok' ? 'Just right' : d.r === 'easy' ? 'Easy' : 'Hard'}</h3><p class="small">${esc(m)}</p>`; if (m.startsWith('⬆') || m.startsWith('⬇')) toast(m); },
  pdone: () => { closePlayer(); go('today'); },
  pswap: () => { A.pmenu(); const b = document.querySelector('.sheet [data-o="swap"]'); if (b) b.click(); },
  pain: () => {
    const p = cur(), v = curV(); if (!v) return;
    const easier = ladder(v.slot).filter(x => x.level < v.level && hasEquip(x)).reverse();
    const s = sheet(`<h2>Something hurts?</h2><p class="small muted">Sharp, stabbing or joint pain: stop this exercise. Mild muscle burn is normal. If pain lasts or keeps coming back, check with a doctor or physio.</p>
      ${easier.slice(0, 3).map(x => `<button class="opt" data-pv="${x.id}"><div class="thumb">${art(x.id)}</div><div><b>Easier: L${x.level} · ${esc(x.name)}</b><p class="tiny muted">Just for today</p></div></button>`).join('') || (v.slot ? '<p class="small">This is already the easiest version.</p>' : '<p class="small">This move has no easier version. Do fewer reps, use a lighter weight or band, or skip it today.</p>')}
      ${(() => { const H = { pushup: 'pushup-hold', dip: 'dip-hold', squat: 'split-hold', split: 'split-hold', pullup: 'dead-hang', row: 'dead-hang', rdl: 'hollow-hold', pike: 'hollow-hold' }[v.slot]; return H && VAR[H] && H !== v.id ? `<button class="opt" data-pv="${H}"><div class="thumb">${art(H)}</div><div><b>Hold it instead: ${esc(VAR[H].name)}</b><p class="tiny muted">Holding still lets you pick a pain-free angle and still train the muscle. Go only as deep as feels fine.</p></div></button>` : ''; })()}
      <p class="tiny muted" style="margin:6px 0">Wrist: use fists or parallettes. Shoulder: shorten the range. Knee: shorter stance, less depth. Lower back: tuck the pelvis, lighter version.</p>
      <button class="opt" data-pv="skip"><div><b>Skip this exercise today</b></div></button>
      <button class="opt" data-pv="go"><div><b>It's fine — carry on</b></div></button>`);
    s.addEventListener('click', e => {
      const b = e.target.closest('[data-pv]'); if (!b) return; const x = b.dataset.pv; closeSheet(); coachHalt(); Voice.stop();
      if (x === 'go') return;
      P.pain = (P.pain || []).concat(v.id); savePlayer();
      if (x === 'skip') { nextItem(false); return; }
      p.vid = x; Voice.say(['pain_easier']); announceSet();
    });
  },
  ics: () => {
    const days = [0, 1, 2, 3, 4, 5, 6].filter(d => S.schedule[d]); if (!days.length) { toast('Pick workout days in Plan first'); return; }
    const [hh, mm] = (S.settings.remindAt || '18:00').split(':').map(Number), now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
    while (!days.includes(d0.getDay()) || d0 < now) d0.setDate(d0.getDate() + 1);
    const p2 = n => String(n).padStart(2, '0'), loc = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;
    const end = new Date(d0.getTime() + 45 * 60000), BY = days.map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The 8//EN', 'BEGIN:VEVENT', 'UID:the8-' + Date.now() + '@the8', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', 'DTSTART:' + loc(d0), 'DTEND:' + loc(end),
      'RRULE:FREQ=WEEKLY;BYDAY=' + BY, 'SUMMARY:The 8 — workout', 'DESCRIPTION:Open The 8 and start today\'s workout.', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Workout time', 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    try { const a = document.createElement('a'); a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); a.download = 'the8-reminders.ics'; document.body.appendChild(a); a.click(); a.remove(); toast('Open the file to add it to your calendar'); } catch (e) { toast('Calendar file blocked here — try from the home-screen app'); }
  },
  xcode: async () => {
    const code = await packCode(JSON.stringify(S));
    const s = sheet(`<h2>Transfer code</h2><p class="small muted">Copy this, then in the other copy of The 8 (Claude app ↔ home-screen app) go to Settings → Paste transfer code. It replaces the data there.</p><textarea id="xc" readonly style="min-height:120px;font-size:11px">${esc(code)}</textarea><button class="btn pri big" id="xcp" style="margin-top:10px">Copy</button>`);
    s.querySelector('#xcp').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('Copied'); } catch (e) { s.querySelector('#xc').select(); toast('Select all and copy'); } };
  },
  xpaste: () => {
    const s = sheet(`<h2>Paste transfer code</h2><p class="small muted">This replaces the workouts and settings on this device.</p><textarea id="xp" placeholder="THE8:…"></textarea><div class="row" style="margin-top:10px"><button class="btn grow" data-act="closesheet">Cancel</button><button class="btn pri grow" id="xok">Use this data</button></div>`);
    s.querySelector('#xok').onclick = async () => { try { const d = JSON.parse(await unpackCode(s.querySelector('#xp').value.trim())); if (!d || !d.routines) throw 0; S = migrate(d); S.updatedAt = Date.now(); rebuildCatalog(); save({ months: S.sessions.map(x => monthKey(x.start)) }); closeSheet(); applyLook(); render(); toast('Data transferred'); } catch (e) { toast('That code didn’t work — copy it again in full'); } };
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && A[el.dataset.act] && !el.disabled) { A[el.dataset.act](el, e); } });
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]'); if (!el) return;
  const k = el.dataset.chg;
  if (k === 'sched') { if (el.value) S.schedule[el.dataset.d] = el.value; else delete S.schedule[el.dataset.d]; save(); }
  if (k === 'rname') { const r = S.routines.find(x => x.id === el.dataset.r); r.name = el.value.trim().slice(0, 60) || 'Routine'; save(); }
  if (k === 'irest') { const r = S.routines.find(x => x.id === el.dataset.r); r.items[+el.dataset.i].rest = +el.value; save(); render(); }
  if (k === 'set') { S.settings[el.dataset.k] = el.checked; save(); }
  if (k === 'equip') { S.settings.equip[el.dataset.k] = el.checked; save(); }
  if (k === 'vol') { S.settings.vol = +el.value; save(); }
  if (k === 'prof') { const f = el.dataset.k; let v = el.value.trim(); if ((f === 'protLo' || f === 'protHi') && !(+v > 0.5 && +v < 4)) { toast('Use grams per kg, e.g. 1.2'); return; } if (f !== 'name') v = v === '' ? '' : +v; prof()[f] = v; if (f !== 'name' && prof().setup) planRoutines(); save(); return; }
  if (k === 'meas') { const f = el.dataset.k, v = parseFloat(el.value); putMeas(f, isNaN(v) ? null : f === 'kg' ? v : fromLen(v)); save(); toast('Saved'); return; }
  if (k === 'remindAt') { S.settings.remindAt = el.value || '18:00'; save(); }
  if (k === 'set') applyLook();
});
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('stepsd')) { S.settings.stepsOpen = e.target.open; save(); } }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.sheet-bg')) closeSheet(); });

/* ============ init ============ */
load(); rebuildCatalog(); applyLook(); stepsFromURL(); hrFromURL(); applyIsoTargets(); applySkillTargets(); setTimeout(exportWeek, 500);
EX.slots.forEach(sl => { if (!VAR[S.levels[sl.id]]) S.levels[sl.id] = ladder(sl.id)[0].id; });
render();
Sync.init();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  try {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !P && !window.__rl) { window.__rl = 1; location.reload(); } });
  } catch (e) { }
}
// test hook (read-only use by the automatic checks)
window.__the8 = { get S() { return S; }, set S(v) { S = migrate(v); }, save, render, packCode, unpackCode, get P() { return P; } };
}
