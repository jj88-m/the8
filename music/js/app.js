import * as E from "./engine.js";
import { pic, exercisePic, STEP_PIC, UNIT_PIC } from "./pictures.js";
import { ROOMS, EX, UKE_CHORDS, UKE_STRINGS, CHORDSETS, UNITS, ORDER, XREF, FREE } from "./rooms.js";
const { noteName, ftom, mtof, NoteTracker, median, mean, std } = E;

// ---------------- storage ----------------
const store = {
  get(k, d) { try { const v = localStorage.getItem("studio." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("studio." + k, JSON.stringify(v)); } catch { } }
};
const sessions = () => store.get("sessions", []);
function saveSession(s) { const a = sessions(); a.push(s); store.set("sessions", a.slice(-300)); }
/* ---- Life Quest link (same storage when opened inside the Life Quest icon) ----
   Only time the microphone actually heard you play counts. Results go into a signed inbox Life Quest reads. */
const LQ_KEY = "musicstudio→lifequest·v1", LQ_BOX = "lq.music.v1";
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
const ON_NETLIFY = /netlify\.app$/.test(location.hostname);
function lqBox() { try { return JSON.parse(localStorage.getItem(LQ_BOX) || "null") || { items: [] }; } catch { return { items: [] }; } }
function toLQ(item) {
  if (ON_NETLIFY) return false;
  const body = Object.assign({ id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now() }, item);
  const box = lqBox(); box.items.push(Object.assign({}, body, { sig: fnv(LQ_KEY + JSON.stringify(body)) })); box.items = box.items.slice(-300);
  try { localStorage.setItem(LQ_BOX, JSON.stringify(box)); return true; } catch { return false; }
}
let RUN = null; // { t0, heard, last, off }
function runStart() { runEnd(); RUN = { t0: Date.now(), heard: 0, last: null }; RUN.off = E.onFrame(fr => { if (!RUN) return; const t = fr.t; if (RUN.last != null && t > RUN.last && t - RUN.last < 0.5 && ((fr.f && fr.clarity > 0.7 && fr.rms > 0.004) || fr.rms > 0.03)) RUN.heard += t - RUN.last; RUN.last = t; }); }
function runEnd() { if (!RUN) return null; try { RUN.off?.(); } catch { } const r = { dur: Math.round((Date.now() - RUN.t0) / 1000), heard: Math.round(RUN.heard) }; RUN = null; return r; }
const fmtMin = s => s >= 60 ? Math.round(s / 6) / 10 + " min" : s + " s";

const roomLast = r => { const a = sessions().filter(s => s.room === r); return a.length ? a[a.length - 1].date : 0; };

const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const daysAgo = t => { if (!t) return "not started yet"; const d = Math.floor((Date.now() - t) / 864e5); return d === 0 ? "practised today" : d === 1 ? "last practised yesterday" : `last practised ${d} days ago`; };

// ---------------- routing ----------------
function go(hash) { location.hash = hash; }
window.addEventListener("hashchange", route);
function route() {
  stopCurrent();
  const h = location.hash.slice(1);
  if (h.startsWith("room-")) return roomView(h.slice(5));
  if (h.startsWith("ex-")) return exView(h.slice(3));
  if (h === "history") return historyView();
  if (h === "xref") return xrefView();
  if (h.startsWith("cmp-")) return compareView(+h.slice(4));
  if (h.startsWith("s-")) { const [, u, r] = h.split("-"); return sessionView(+u, r); }
  homeView();
}

// ---------------- curriculum progress ----------------
const has = r => store.get("has." + r, ROOMS[r].needsInstrument ? (ROOMS[r].defaultHas ?? false) : true);
const unitDone = () => store.get("unitsDone", {});
function markUnit(u, r) { const d = unitDone(); (d[u] = d[u] || {})[r] = Date.now(); store.set("unitsDone", d); }
const available = (u, r) => has(r) || (u === 0 && r === "violin") || (u === 0 && r === "guitar");
const PASS = 90;
const isScored = id => !["guide", "tuner", "free"].includes(EX[id].kind) && !["v_range"].includes(id);
const bestScore = id => { const a = sessions().filter(s => s.ex === id && s.score != null).map(s => s.score); return a.length ? Math.max(...a) : null; };
const everDone = id => sessions().some(s => s.ex === id);
const exPassed = id => isScored(id) ? (bestScore(id) ?? 0) >= PASS : everDone(id);
function level(r) { const d = unitDone(); for (let u = 0; u < UNITS.length; u++) if (!d[u]?.[r]) return u; return UNITS.length - 1; }
const canDo = r => available(level(r), r);
function currentUnit() { return Math.min(...ORDER.filter(canDo).map(level)); }
function nextSession() {
  const last = sessions().filter(s => s.ex.startsWith("unit")).at(-1);
  let i = last ? (ORDER.indexOf(last.room) + 1) % ORDER.length : 0;
  for (let k = 0; k < ORDER.length; k++, i = (i + 1) % ORDER.length) if (canDo(ORDER[i])) return { u: level(ORDER[i]), r: ORDER[i] };
  return { u: 0, r: "piano" };
}
const dots = u => { const d = unitDone()[u] || {}; return `<div class="dots">${ORDER.map(r => `<span title="${ROOMS[r].name}" class="${d[r] ? "on" : ""} ${available(u, r) ? "" : "skip"}" style="--c:${ROOMS[r].color}">${ICONS[r]}</span>`).join("")}</div>`; };

// ---------------- home ----------------
function homeView() {
  const { u, r } = nextSession(), R = ROOMS[r], U = UNITS[u];
  const streak = calcStreak();
  view.innerHTML = `${hubBar()}
  ${ON_NETLIFY ? `<section class="moved"><b>Music Studio now lives inside Life Quest</b><p class="small">Your practice there earns DEX and keeps you calm. To bring your progress: tap <b>Copy transfer code</b>, open Life Quest → 🎵 Music → Progress → <b>Paste transfer code</b>.</p><button class="ghost" id="xcopy">Copy transfer code</button></section>` : ""}
  <header class="top"><div><h1>Music Studio</h1><p class="muted">Lessons with your teacher, Claude</p></div>
    <a class="pill" href="#history">Progress</a></header>
  ${lqToday()}
  <section class="today" style="--c:${R.color}">
    <p class="eyebrow">Today · ${R.name} is on Unit ${u + 1}: ${esc(U.title)}</p>
    <h2>${R.name}</h2>
    <p>${esc(U.goal)}</p>
    ${dots(u)}
    <p class="muted small">You move on once each listening exercise scores ${PASS}+. Instruments rotate daily: piano, drums, guitar, ukulele, violin, voice.</p>
    <button class="big" data-go="#s-${u}-${r}">Start today's ${R.name} session · 45 min</button>
  </section>
  ${streak ? `<p class="streak">${streak}-day practice streak</p>` : ""}
  <div class="row two">
    <button class="tile" data-go="#cmp-${u}"><b>Compare Unit ${u + 1}</b><span class="muted small">${esc(U.title)} across all six instruments</span></button>
    <button class="tile" data-go="#xref"><b>Cross-reference chart</b><span class="muted small">Middle C, finger numbers, chords… on every instrument</span></button>
  </div>
  <h3 class="sec">Units</h3>
  <ol class="units">${UNITS.map((x, i) => `<li class="${i === u ? "cur" : ""}"><button data-go="#cmp-${i}"><span class="n">${i + 1}</span><span><b>${esc(x.title)}</b>${dots(i)}</span></button></li>`).join("")}</ol>
  <h3 class="sec">Or open an instrument</h3>
  <div class="rooms">${ORDER.map(k => { const r = ROOMS[k]; return `
    <button class="room" style="--c:${r.color}" data-go="#room-${k}">
      <span class="ico">${ICONS[k]}</span><b>${r.name}</b><span class="muted small">${has(k) ? daysAgo(roomLast(k)) : "no instrument yet"}</span>
    </button>`; }).join("")}</div>
  <p class="muted small foot">Prop your phone near the instrument in a quiet room. For drums, use the kit's speaker rather than headphones so I can hear the drums.</p>
  ${ON_NETLIFY ? "" : `<p class="small foot"><a href="../help/#music">❓ How music counts in Life Quest</a> · <a href="../help/">All guides</a></p>`}`;
  bindGo();
  $("#xcopy")?.addEventListener("click", copyTransfer);
}
function calcStreak() {
  const days = new Set(sessions().map(s => new Date(s.date).toDateString()));
  let n = 0, d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function bindGo() { view.querySelectorAll("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go)); view.querySelectorAll("[data-say]").forEach(b => b.onclick = () => E.say(b.dataset.say)); }
const lastScore = id => { const a = sessions().filter(s => s.ex === id && s.score != null); return a.length ? a[a.length - 1].score : null; };
const doneToday = id => sessions().some(s => s.ex === id && new Date(s.date).toDateString() === new Date().toDateString());
const exRow = (id, min, locked) => { const e = EX[id], sc = lastScore(id), d = doneToday(id);
  return `<li class="${d ? "done" : ""} ${locked ? "locked" : ""}"><button ${locked ? "disabled" : ""} data-go="#ex-${id}"><span class="min">${min}</span><span class="t">${esc(e.title)}</span><span class="tag ${exPassed(id) ? "pass" : ""}">${exPassed(id) ? "✓ mastered" : bestScore(id) != null ? "best " + bestScore(id) + "/" + PASS : d ? "✓ done" : KIND_LABEL[e.kind]}</span></button></li>`; };

// ---------------- instrument room ----------------
function roomView(r) {
  const R = ROOMS[r]; if (!R) return go("");
  const d = unitDone(), cu = level(r);
  view.innerHTML = `
  <header class="top"><a class="back" href="#">‹ Home</a></header>
  <section class="roomhead" style="--c:${R.color}"><span class="ico">${ICONS[r]}</span><div><h2>${R.name}</h2><p>${esc(R.blurb)} · now on Unit ${level(r) + 1}</p></div></section>
  ${R.needsInstrument ? (has(r) ? `<p class="muted small"><button class="link" id="hasNo">I don't have a ${R.name.toLowerCase()} yet</button></p>`
    : `<div class="note">No ${R.name.toLowerCase()} yet, so only Unit 1 (setup and holding) is open and this room is skipped in the rotation. <button class="ghost" id="hasYes">I have my ${R.name.toLowerCase()} now</button></div>`) : ""}
  <ol class="units">${UNITS.map((U, u) => `<li class="${u === cu ? "cur" : ""}"><button data-go="#s-${u}-${r}" ${available(u, r) ? "" : "disabled"}>
    <span class="n">${u + 1}</span><span><b>${esc(U.title)}</b><span class="muted small">${U.ex[r].map(id => esc(EX[id].title)).join(" · ")}</span></span>
    <span class="tag">${d[u]?.[r] ? "✓" : ""}</span></button></li>`).join("")}</ol>`;
  bindGo();
  $("#hasYes")?.addEventListener("click", () => { store.set("has." + r, true); roomView(r); });
  $("#hasNo")?.addEventListener("click", () => { store.set("has." + r, false); roomView(r); });
}

// ---------------- session (one unit on one instrument) ----------------
let backTo = "#";
function sessionView(u, r) {
  const U = UNITS[u], R = ROOMS[r]; if (!U || !R) return go("");
  backTo = `#s-${u}-${r}`;
  const fresh = U.ex[r];
  const review = [];
  for (let k = u - 1; k >= 0 && review.length < 2; k--) for (const id of UNITS[k].ex[r]) if (EX[id].kind !== "guide" && review.length < 2) review.push(id);
  const mins = id => EX[id].kind === "guide" ? 10 : 15;
  let used = fresh.reduce((t, id) => t + mins(id), 0) + review.length * 5 + 5;
  const extra = !fresh.includes(FREE[r]) && used < 45 ? 45 - used : 0;
  const d = unitDone()[u] || {};
  const others = ORDER.filter(x => x !== r && d[x]);
  const ai = ORDER.indexOf(r);
  const lockNew = !has(r) && u !== 0;
  const card = x => `<div class="cmpi ${x === r ? "me" : ""}"><b style="color:${ROOMS[x].color}">${ROOMS[x].name}${x === r ? " (today)" : ""}</b><dl>${U.aspects.map((a, i) => `<dt>${esc(a)}</dt><dd>${esc(U.rows[x][i])}</dd>`).join("")}</dl></div>`;
  view.innerHTML = `
  <header class="top"><a class="back" href="#">‹ Home</a><a class="pill" href="#room-${r}">${R.name} units</a></header>
  <section class="exhead" style="--c:${R.color}"><p class="muted small">Unit ${u + 1} · instrument ${ai + 1} of 6</p><h2>${R.name}: ${esc(U.title)}</h2><p>${esc(U.goal)}</p></section>
  <h3 class="sec">New this unit</h3><ol class="plan">${fresh.map(id => exRow(id, mins(id) + "′", lockNew)).join("")}</ol>
  ${review.length ? `<h3 class="sec">Review from earlier units</h3><ol class="plan">${review.map(id => exRow(id, "5′", !has(r))).join("")}</ol>` : ""}
  ${extra && (has(r) || r === "voice") ? `<h3 class="sec">Free practice</h3><ol class="plan">${exRow(FREE[r], extra + "′", false)}</ol>` : ""}
  <h3 class="sec">Compare · 5′</h3>
  <section class="card">
    ${card(r)}${others.map(card).join("")}
    <p><b>Common thread.</b> ${esc(U.common)}</p><p><b>Watch the difference.</b> ${esc(U.differ)}</p>
    ${others.length ? "" : `<p class="muted small">This is the first instrument in this unit. More comparisons appear as you take the unit on the others.</p>`}
    <div class="row"><button class="ghost" data-say="unit${u}">▶ Listen</button><button class="ghost" data-go="#cmp-${u}">See all six instruments</button><button class="ghost" data-go="#xref">Cross-reference chart</button></div>
  </section>
  <button class="big" id="finish" style="--c:${R.color}">${d[r] ? "Session completed ✓ (tap to finish again)" : "Finish session"}</button>`;
  bindGo();
  $("#finish").onclick = () => {
    const need = fresh.filter(id => !exPassed(id) && !(lockNew));
    if (need.length && !d[r]) {
      saveSession({ room: r, ex: `unit${u + 1}`, title: `Unit ${u + 1} session: ${U.title} (in progress)`, date: Date.now(), score: null, summary: `Not yet mastered: ${need.map(id => EX[id].title).join(", ")}` });
      $("#finish").outerHTML = `<section class="card"><b>Good work today. We'll stay on this unit for ${R.name}.</b><p>To move on, each of these needs ${PASS}/100 or a completed run:</p><ul>${need.map(id => `<li>${esc(EX[id].title)}: ${bestScore(id) != null ? "best " + bestScore(id) + "/100" : "not tried yet"}</li>`).join("")}</ul><p class="muted small">Next session moves to the next instrument. ${R.name} picks this unit up again when it comes round.</p><button class="big" style="--c:${R.color}" onclick="location.hash=''">Back home</button></section>`;
      return;
    }
    const first = !d[r]; markUnit(u, r); if (first) toLQ({ kind: "unit", room: r, unit: u, title: U.title }); saveSession({ room: r, ex: `unit${u + 1}`, title: `Unit ${u + 1} session: ${U.title}`, date: Date.now(), score: null, summary: "Unit mastered" }); go("#");
  };
}

function compareView(u) {
  const U = UNITS[u]; if (!U) return go("");
  const d = unitDone()[u] || {};
  view.innerHTML = `<header class="top"><a class="back" href="#">‹ Home</a><a class="pill" href="#xref">Cross-reference</a></header>
  <p class="muted small">Unit ${u + 1} across instruments</p><h2>${esc(U.title)}</h2><p>${esc(U.goal)}</p>
  ${dots(u)}<button class="ghost" data-say="unit${u}">▶ Listen to this comparison</button>
  ${UNIT_PIC[u]?.() ? `<div class="pics">${UNIT_PIC[u]()}</div>` : ""}
  <div class="cmp">${ORDER.map(r => `<section class="card" style="border-top:4px solid ${ROOMS[r].color}">
    <div class="rhead"><b>${ROOMS[r].name}</b><button class="ghost sm" data-go="#s-${u}-${r}" ${available(u, r) ? "" : "disabled"}>${d[r] ? "✓ Done · open" : "Open session"}</button></div>
    <dl>${U.aspects.map((a, i) => `<dt>${esc(a)}</dt><dd>${esc(U.rows[r][i])}</dd>`).join("")}</dl></section>`).join("")}</div>
  <section class="card"><p><b>Common thread.</b> ${esc(U.common)}</p><p><b>Watch the difference.</b> ${esc(U.differ)}</p></section>
  <div class="row">${u > 0 ? `<button class="ghost" data-go="#cmp-${u - 1}">‹ Unit ${u}</button>` : ""}${u < UNITS.length - 1 ? `<button class="ghost" data-go="#cmp-${u + 1}">Unit ${u + 2} ›</button>` : ""}</div>`;
  bindGo();
}

function xrefView() {
  const I = XREF.instruments;
  view.innerHTML = `<header class="top"><a class="back" href="#">‹ Home</a></header>
  <h2>Cross-reference chart</h2><p class="muted">The same musical idea on every instrument. Use it to carry what you learn on one into the others.</p>
  <div class="xref">${XREF.rows.map(([concept, cells]) => `<section class="card"><b>${esc(concept)}</b>
    <ul>${I.map((r, i) => cells[i] === "–" ? "" : `<li><span style="color:${ROOMS[r].color};font-weight:700">${ROOMS[r].name}</span> ${esc(cells[i])}</li>`).join("")}</ul></section>`).join("")}</div>`;
}

const KIND_LABEL = { groove: "listen", guide: "guide", free: "listen", sequence: "listen", range: "listen", match: "listen", scale5: "listen", sustain: "listen", tuner: "tuner", chord: "listen", strum: "listen", changes: "listen" };
// ---------------- exercise screen ----------------
let current = null;
function stopCurrent() { runEnd(); if (current) { try { current.stop(true); } catch { } current = null; } E.hush(); E.setChroma(false); E.setBands(false); }

function exView(id) {
  const ex = EX[id]; if (!ex) return go(""); ex.id = id;
  const R = ROOMS[ex.room];
  const hasBpm = ["sequence", "strum", "changes", "groove"].includes(ex.kind);
  const bpm = store.get("bpm." + id, ex.bpm || 72);
  view.innerHTML = `
  <header class="top"><a class="back" href="${backTo.includes("-" + ex.room) ? backTo : "#room-" + ex.room}">‹ Back to session</a></header>
  <section class="exhead" style="--c:${R.color}">
    <h2>${esc(ex.title)}</h2>
    ${ex.intro ? `<p>${esc(ex.intro)}</p>` : ""}
    <button class="ghost" id="listen">▶ Hear your teacher</button>
    ${ex.kind !== "guide" ? `<div class="pics">${exercisePic(ex, id)}</div>` : ""}
  </section>
  ${hasBpm ? `<div class="controls"><span>Tempo</span><button class="sq" id="bm">−</button><b id="bpm">${bpm}</b><button class="sq" id="bp">+</button><span class="muted">bpm</span>
     ${ex.kind === "sequence" ? `<label class="chk"><input type="checkbox" id="clk" ${store.get("click", true) ? "checked" : ""}> click while playing</label>` : ""}</div>` : ""}
  <div id="live" class="live"></div>
  <div class="status" id="status"></div>
  ${ex.kind === "guide" ? "" : `<button class="big" id="go" style="--c:${R.color}">Start</button>`}
  <div id="result"></div>`;
  $("#listen").onclick = () => E.say(id);
  let B = bpm;
  const setB = v => { B = Math.max(40, Math.min(160, v)); $("#bpm").textContent = B; store.set("bpm." + id, B); };
  if (hasBpm) { $("#bm").onclick = () => setB(B - 4); $("#bp").onclick = () => setB(B + 4); }
  if (ex.kind === "guide") return guideView(ex, id);
  prepLive(ex);
  $("#go").onclick = async () => {
    if (current) { current.stop(); return; }
    $("#result").innerHTML = "";
    try { await E.startMic(); } catch (e) { status("I couldn't use the microphone. Allow microphone access for this site in Safari settings, then try again.", "bad"); return; }
    $("#clk") && store.set("click", $("#clk").checked);
    const ui = { bpm: B, click: $("#clk") ? $("#clk").checked : true, live: $("#live"), status, done: r => finish(ex, id, r) };
    $("#go").textContent = "Stop"; $("#go").classList.add("on");
    runStart();
    current = RUNNERS[ex.kind](ex, ui);
  };
}
function status(t, cls = "") { const s = $("#status"); if (s) { s.textContent = t; s.className = "status " + cls; } }

function guideView(ex, id) {
  const sp = STEP_PIC[id] || [];
  $("#live").innerHTML = `<ol class="guide">${ex.steps.map(([h, p], i) => `<li><div class="gh"><b>${esc(h)}</b><button class="sq play" data-say="${id}_s${i}" aria-label="Listen to this step">▶</button></div><p>${esc(p)}</p>${sp[i] ? `<div class="pics">${pic(sp[i])}</div>` : ""}</li>`).join("")}</ol>
   <div class="timer"><b id="tm">0:00</b><button class="ghost" id="tgo">Start timer</button><button class="big" id="gdone" style="--c:${ROOMS[ex.room].color}">Mark as done</button></div>`;
  view.querySelectorAll("[data-say]").forEach(b => b.onclick = () => E.say(b.dataset.say));
  let t0 = 0, iv = null;
  $("#tgo").onclick = () => {
    if (iv) { clearInterval(iv); iv = null; $("#tgo").textContent = "Start timer"; return; }
    t0 = Date.now(); $("#tgo").textContent = "Stop timer";
    iv = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); const el = $("#tm"); if (!el) return clearInterval(iv); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);
  };
  $("#gdone").onclick = () => { saveSession({ room: ex.room, ex: id, title: ex.title, date: Date.now(), score: null, summary: "Guide completed" }); go(backTo.includes("-" + ex.room) ? backTo : "#room-" + ex.room); };
}

// ---------------- live widgets ----------------
function prepLive(ex) {
  const live = $("#live");
  if (ex.kind === "sequence") {
    live.innerHTML = `<div class="chips">${ex.notes.map((n, i) => `<span class="chip" data-i="${i}"><b>${ex.display === "tab" || ex.cents ? esc(ex.labels[i]) : noteName(n[0], false)}</b><small>${ex.display === "keys" ? "finger " + esc(ex.labels[i]) : noteName(n[0], false)}</small></span>`).join("")}</div>
      ${ex.display === "keys" ? keysHTML(ex.lo, ex.hi) : `<canvas class="trace"></canvas>`}<div class="heard" id="heard">–</div>`;
  } else if (ex.kind === "free") {
    live.innerHTML = (ex.display === "keys" ? keysHTML(ex.lo, ex.hi) : `<canvas class="trace"></canvas>`) + `<div class="heard" id="heard">–</div>`;
  } else if (ex.kind === "tuner") {
    live.innerHTML = `<div class="strings">${ex.strings.map((s, i) => `<span class="str" data-i="${i}" data-m="${s.m}">${s.name}<small>${noteName(s.m)}</small></span>`).join("")}</div>
      <div class="meter"><div class="scale"><i></i><i></i><i class="mid"></i><i></i><i></i></div><div class="needle" id="needle"></div></div>
      <div class="heard" id="heard">Play a string</div><div class="cents muted" id="cents"></div>
      <div class="refs">Hear a reference: ${ex.strings.map(s => `<button class="sq" data-ref="${s.m}">${s.name}</button>`).join("")}</div>`;
    live.querySelectorAll("[data-ref]").forEach(b => b.onclick = () => E.tone(+b.dataset.ref, 0, 1.6, ex.inst === "bow" ? "bow" : "pluck", 0.4));
  } else if (["chord", "strum", "changes"].includes(ex.kind)) {
    const first = ex.chords?.[0] || ex.chord || ex.prog[0];
    live.innerHTML = `<div class="chordbox"><div id="diagram">${chordSVG(first, ex.set)}</div><div><div class="chordname" id="cname">${first}</div><div class="chroma" id="chroma">${"<i></i>".repeat(12)}</div><div class="heard small" id="heard">–</div></div></div>
      ${ex.kind !== "chord" ? `<div class="beats" id="beats"></div>` : ""}`;
  } else if (ex.kind === "groove") {
    const evs = grooveEvents(ex);
    live.innerHTML = `<div class="grid">${evs.map((e, i) => `<span class="gc ${e.t % 4 === 0 ? "bar" : ""}" data-i="${i}">${["H", "S", "K"].map(p => `<i class="${e.parts.includes(p) ? "p" + p : ""}">${e.parts.includes(p) ? p : ""}</i>`).join("")}${ex.sticking ? `<small>${ex.sticking[i % ex.sticking.length]}</small>` : ""}</span>`).join("")}</div>
      <p class="muted small legend">H hi-hat · S snare · K kick</p><div class="heard" id="heard">–</div>`;
  } else if (ex.kind === "free" && ex.inst === "drums") {
    live.innerHTML = `<div class="heard" id="heard">–</div><div class="beats" id="beats"></div>`;
  } else {
    live.innerHTML = `<canvas class="trace"></canvas><div class="heard" id="heard">–</div>`;
  }
}
function grooveEvents(ex) { const ev = []; for (let r = 0; r < (ex.repeat || 1); r++) ex.bars.forEach((bar, b) => bar.forEach(([pos, parts]) => ev.push({ t: (r * ex.bars.length + b) * 4 + pos, parts, bar: r * ex.bars.length + b }))); return ev; }

function keysHTML(lo, hi) {
  const whites = []; for (let m = lo; m <= hi; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) whites.push(m);
  const w = 100 / whites.length; let h = `<div class="keys">`;
  whites.forEach((m, i) => h += `<span class="wk" data-m="${m}" style="left:${i * w}%;width:${w}%">${m % 12 === 0 ? `<em>C${m / 12 - 1}</em>` : ""}</span>`);
  whites.forEach((m, i) => { if ([0, 2, 5, 7, 9].includes(m % 12) && m + 1 <= hi) h += `<span class="bk" data-m="${m + 1}" style="left:${(i + 1) * w - w * 0.3}%;width:${w * 0.6}%"></span>`; });
  return h + `</div>`;
}
function keyMark(m, cls, on = true) {
  view.querySelectorAll(`.keys [data-m]`).forEach(k => { if (+k.dataset.m === m || (cls === "next" && false)) k.classList.toggle(cls, on); });
}
function keyClear(cls) { view.querySelectorAll(".keys ." + cls).forEach(k => k.classList.remove(cls)); }

// pitch trace canvas
function makeTrace(lo, hi, span = 7) {
  const cv = $("#live canvas.trace"); if (!cv) return null;
  const pts = []; let targets = [];
  const T = {
    lo, hi, push(t, m, ok) { pts.push({ t, m, ok }); }, setTargets(a) { targets = a; }, setRange(l, h) { T.lo = l; T.hi = h; },
    draw(now) {
      const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const y = m => H - (m - T.lo) / (T.hi - T.lo) * H, x = t => W - (now - t) / span * W;
      const css = getComputedStyle(document.documentElement);
      g.font = "11px system-ui"; g.fillStyle = css.getPropertyValue("--muted"); g.strokeStyle = css.getPropertyValue("--line");
      for (let m = Math.ceil(T.lo); m <= T.hi; m++) { if (m % 12 === 0 || T.hi - T.lo < 20) { g.globalAlpha = m % 12 === 0 ? 0.9 : 0.35; g.beginPath(); g.moveTo(0, y(m)); g.lineTo(W, y(m)); g.stroke(); g.fillText(noteName(m), 4, y(m) - 2); } }
      g.globalAlpha = 1;
      for (const tg of targets) {
        if (tg.t1 !== undefined && (tg.t1 < now - span || tg.t0 > now + 1)) continue;
        g.fillStyle = "rgba(31,138,122,.18)"; const x0 = tg.t0 !== undefined ? Math.max(0, x(tg.t0)) : 0, x1 = tg.t1 !== undefined ? Math.min(W, x(tg.t1)) : W;
        g.fillRect(x0, y(tg.m + 0.5), x1 - x0, y(tg.m - 0.5) - y(tg.m + 0.5));
        g.fillStyle = "#1f8a7a"; g.fillRect(x0, y(tg.m) - 1, x1 - x0, 2);
        if (tg.label) { g.fillStyle = css.getPropertyValue("--ink"); g.fillText(tg.label, Math.max(4, x0 + 3), y(tg.m + 0.5) - 3); }
      }
      while (pts.length && pts[0].t < now - span) pts.shift();
      for (const p of pts) { g.fillStyle = p.ok === true ? "#1f9d55" : p.ok === false ? "#d9534f" : css.getPropertyValue("--ink"); g.beginPath(); g.arc(x(p.t), y(p.m), 2.6, 0, 7); g.fill(); }
    }
  };
  return T;
}
function animate(fn) { let on = true; const f = () => { if (!on) return; fn(); requestAnimationFrame(f); }; f(); return () => on = false; }

// ---------------- onset helper (for strums) ----------------
class Onsets {
  constructor() { this.h = []; this.floor = 0.004; this.last = -1; }
  frame({ t, rms }) {
    this.h.push({ t, rms }); while (this.h[0].t < t - 0.2) this.h.shift();
    const thr = Math.max(this.floor * 2.5, 0.008), mn = Math.min(...this.h.map(x => x.rms));
    if (rms < thr) this.floor = 0.97 * this.floor + 0.03 * Math.max(rms, 0.001);
    this.ms = Math.min(this.ms ?? 1, rms);
    if (rms > thr && rms > mn * 1.8 && rms > this.ms * 1.8 && t - this.last > 0.09) { this.last = t; this.ms = rms; return true; }
    return false;
  }
}
const fold = c => c - 1200 * Math.round(c / 1200);
let cueT = 0;
function pitchCue(c) { const now = performance.now(); if (now - cueT < 150) return; cueT = now; const h = $("#heard"); if (!h) return;
  h.innerHTML = Math.abs(c) < 20 ? `<small class="g">✓ on pitch</small>` : c < 0 ? `<small class="w">▲ a little flat, go up${c < -60 ? " more" : ""}</small>` : `<small class="w">▼ a little sharp, ease down${c > 60 ? " more" : ""}</small>`; }
const pcMatch = (a, b) => ((a - b) % 12 + 12) % 12 === 0;
function getRange() { return store.get("range", null); }

// ---------------- runners ----------------
const RUNNERS = {
  sequence(ex, ui) {
    const beat = 60 / ui.bpm, notes = ex.notes;
    const starts = []; let acc = 0; for (const [, b] of notes) { starts.push(acc); acc += b; }
    const met = E.metronome(ui.bpm, { countIn: 4, beats: Math.ceil(acc) + 1, clickOn: ui.click });
    const exp = starts.map(b => met.start + b * beat), endT = met.start + acc * beat;
    const res = notes.map(() => ({ st: "pending" })); let idx = 0, strikes = 0, finishedAt = 0, stopped = false;
    const chips = [...view.querySelectorAll(".chip")];
    const markChip = (i, cls) => { chips[i]?.classList.remove("cur"); chips[i]?.classList.add(cls); chips[i + 1]?.classList.add("cur"); };
    const tr = makeTrace(Math.min(...notes.map(n => n[0])) - 4, Math.max(...notes.map(n => n[0])) + 4, 6);
    tr?.setTargets(notes.map((n, i) => ({ m: n[0], t0: exp[i], t1: exp[i] + n[1] * beat * 0.95, label: ex.labels[i] })));
    const rec = E.startRecording();
    const ok = (i, n) => { res[i] = { st: "ok", n, off: n.t - exp[i] }; markChip(i, "ok");
      const o = (n.t - exp[i]) * 1000, h = $("#heard"); if (h) h.innerHTML = `${noteName(n.midi)} <small class="${Math.abs(o) < 60 ? "g" : "w"}">${Math.abs(o) < 60 ? "✓ on time" : o > 0 ? "a bit late" : "a bit early"}</small>`; };
    const lo = Math.min(...notes.map(n => n[0])) - 14, hi = Math.max(...notes.map(n => n[0])) + 14;
    let lastKey = null;
    const tk = new NoteTracker({
      minMidi: lo, maxMidi: hi, legato: ex.inst !== "piano",
      onNote: n => {
        $("#heard") && ($("#heard").textContent = noteName(n.midi));
        if (lastKey !== null) keyMark(lastKey, "hit", false); keyMark(n.midi, "hit"); lastKey = n.midi;
        if (n.t < met.start - beat * 0.5 || idx >= notes.length) return;
        const e = notes[idx][0];
        if (ex.pc ? pcMatch(n.midi, e) : n.midi === e) { ok(idx, n); idx++; strikes = 0; }
        else if (idx + 1 < notes.length && notes[idx + 1][0] !== e && (ex.pc ? pcMatch(n.midi, notes[idx + 1][0]) : n.midi === notes[idx + 1][0])) {
          if (res[idx].st !== "wrong") res[idx] = { st: "miss" }; markChip(idx, "bad"); ok(idx + 1, n); idx += 2; strikes = 0;
        } else {
          res[idx] = { st: "wrong", heard: n.midi, n }; strikes++;
          $("#heard") && ($("#heard").innerHTML = `${noteName(n.midi)} <small class="b">✗ wanted ${noteName(e, false)}</small>`);
          chips[idx]?.classList.add("warn");
          if (strikes >= 2) { markChip(idx, "bad"); idx++; strikes = 0; }
        }
        if (idx < notes.length) { keyClear("next"); keyMark(notes[idx][0], "next"); }
      }
    });
    keyClear("next"); keyMark(notes[0][0], "next"); chips[0]?.classList.add("cur");
    const off = E.onFrame(fr => {
      tk.frame(fr);
      if (tr && fr.f && fr.clarity > 0.8) { const m = ftom(fr.f); const i = exp.findIndex((t, k) => fr.t >= t - beat * 0.3 && fr.t < t + notes[k][1] * beat); tr.push(fr.t, m, i >= 0 ? Math.abs(fold((m - notes[i][0]) * 100)) < 35 : null); }
      const now = E.getCtx().currentTime;
      if (now < met.start) ui.status(`Get ready… ${Math.ceil((met.start - now) / beat)}`); else if (!finishedAt) ui.status("Play now");
      if (idx >= notes.length && !finishedAt) finishedAt = now;
      if ((finishedAt && now - finishedAt > 1.2) || now > endT + 3 * beat) end();
    });
    const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    async function end(cancel) {
      if (stopped) return; stopped = true; off(); stopDraw(); met.stop(); tk.end(E.getCtx().currentTime);
      keyClear("next"); if (lastKey !== null) keyMark(lastKey, "hit", false);
      const blob = rec ? await E.stopRecording() : null;
      if (cancel === true) return;
      ui.done(evalSequence(ex, ui, res, notes, blob));
    }
    return { stop: end };
  },

  free(ex, ui) {
    if (ex.inst === "drums") return drumFree(ex, ui);
    const voice = ex.inst === "voice";
    const tr = makeTrace(voice ? 43 : ex.lo, voice ? 72 : ex.hi, 8);
    const played = [], wob = []; let lastKey = null, stopped = false;
    const rec = E.startRecording();
    const tk = new NoteTracker({ minMidi: (ex.lo || 40) - 2, maxMidi: (ex.hi || 84) + 2, legato: ex.inst !== "piano", onNote: n => { played.push(n); $("#heard").textContent = noteName(n.midi); if (lastKey !== null) keyMark(lastKey, "hit", false); keyMark(n.midi, "hit"); lastKey = n.midi; } });
    const t0 = E.getCtx().currentTime; let voiced = 0, total = 0;
    const off = E.onFrame(fr => {
      tk.frame(fr); total++;
      if (fr.f && fr.clarity > 0.85) { const m = ftom(fr.f); voiced++; tr?.push(fr.t, m, null); wob.push(m); if (tr && voice) { const lo = Math.min(tr.lo, m - 3), hi = Math.max(tr.hi, m + 3); tr.setRange(lo, hi); } }
      ui.status(`Listening · ${Math.round(E.getCtx().currentTime - t0)}s · tap Stop when you're done`);
    });
    const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    return {
      async stop(cancel) {
        if (stopped) return; stopped = true; off(); stopDraw(); tk.end(E.getCtx().currentTime); if (lastKey !== null) keyMark(lastKey, "hit", false);
        const blob = rec ? await E.stopRecording() : null; if (cancel === true) return;
        const dur = E.getCtx().currentTime - t0;
        const notes = played.filter(n => n.dur > 0.08);
        const lines = [];
        if (!notes.length) lines.push("I didn't hear clear notes. Move the phone a little closer and play or sing a bit louder.");
        else {
          const ms = notes.map(n => n.midi);
          lines.push(`I heard ${notes.length} notes over ${Math.round(dur)} seconds, from ${noteName(Math.min(...ms))} to ${noteName(Math.max(...ms))}.`);
          if (voice) {
            const w = median(notes.filter(n => n.dur > 0.3).map(n => n.wobble || 0));
            const off = median(notes.filter(n => n.dur > 0.3).map(n => Math.abs(n.cents)));
            if (w) lines.push(w < 18 ? "Your held notes were steady. Nice breath support." : w < 35 ? "Held notes were fairly steady with some wobble; keep the airflow even from the belly." : "Held notes wobbled quite a bit. Slow down, take bigger belly breaths and sing softer for now.");
            if (off) lines.push(off < 20 ? "You landed close to the center of your notes." : `On average your held notes sat about ${Math.round(off)} cents away from the nearest note; pitch-matching drills will tighten this.`);
            if (ex.id === "v_warm") lines.push("For sirens, aim for one smooth unbroken line. A sudden jump in the line is a 'break' between registers; glide through it lightly rather than pushing.");
          } else {
            const gaps = notes.slice(1).map((n, i) => n.t - notes[i].t).filter(g => g < 2);
            if (gaps.length > 4) { const cv = std(gaps) / mean(gaps); lines.push(cv < 0.2 ? "Your note spacing was even: good steady pulse." : cv < 0.4 ? "Your pulse was mostly steady, with some hesitations." : "The pulse was uneven. Try the metronome exercises at a slower tempo."); }
          }
        }
        ui.done({ score: null, lines, summary: lines[0], blob });
      }
    };
  },

  tuner(ex, ui) {
    const strs = ex.strings; let stopped = false; const good = new Set(); const hold = {};
    const sm = []; const off = E.onFrame(fr => {
      if (!fr.f || fr.clarity < 0.9 || fr.rms < 0.006) return;
      const m = ftom(fr.f);
      let best = strs[0]; for (const s of strs) if (Math.abs(s.m - m) < Math.abs(best.m - m)) best = s;
      if (Math.abs(best.m - m) > 3) { $("#heard").textContent = noteName(Math.round(m)); $("#cents").textContent = "That's not one of the open strings."; return; }
      sm.push(m); if (sm.length > 5) sm.shift();
      const c = (median(sm) - best.m) * 100;
      const n = $("#needle"); n.style.left = `${50 + Math.max(-50, Math.min(50, c))}%`; n.className = "needle " + (Math.abs(c) < 5 ? "ok" : Math.abs(c) < 15 ? "near" : "far");
      $("#heard").textContent = best.name + " string";
      $("#cents").textContent = Math.abs(c) < 5 ? "In tune ✓" : c > 0 ? `${Math.round(c)} cents sharp: loosen slightly` : `${Math.round(-c)} cents flat: tighten slightly`;
      view.querySelectorAll(".str").forEach(e => e.classList.toggle("cur", +e.dataset.m === best.m));
      if (Math.abs(c) < 5) { hold[best.m] = hold[best.m] || fr.t; if (fr.t - hold[best.m] > 0.8) { good.add(best.m); view.querySelector(`.str[data-m="${best.m}"]`)?.classList.add("ok"); } } else hold[best.m] = 0;
      ui.status(`${good.size} of ${strs.length} strings in tune`);
      if (good.size === strs.length) stop();
    });
    function stop(cancel) {
      if (stopped) return; stopped = true; off(); if (cancel === true) return;
      const lines = [good.size === strs.length ? "All strings are in tune. You're ready to play." : `${good.size} of ${strs.length} strings tuned. Tune the rest before playing so your ear learns the right sounds.`];
      ui.done({ score: null, lines, summary: lines[0] });
    }
    return { stop };
  },

  range(ex, ui) {
    const tr = makeTrace(36, 84, 8); let stopped = false;
    let phase = "low", t0 = E.getCtx().currentTime, lowest = 999, highest = -1; const win = [];
    const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    const off = E.onFrame(fr => {
      const now = E.getCtx().currentTime, left = Math.ceil(9 - (now - t0));
      ui.status(phase === "low" ? `Slide DOWN to your lowest comfortable note and hold it… ${left}s` : `Now slide UP to your highest comfortable note, no straining… ${left}s`);
      if (fr.f && fr.clarity > 0.9 && fr.rms > 0.008) {
        const m = ftom(fr.f); tr?.push(fr.t, m, null); win.push(m); if (win.length > 8) win.shift();
        if (win.length === 8 && std(win) < 0.35) { const v = median(win); if (phase === "low") lowest = Math.min(lowest, v); else highest = Math.max(highest, v); }
      }
      if (now - t0 > 9) { if (phase === "low") { phase = "high"; t0 = now; win.length = 0; } else stop(); }
    });
    function stop(cancel) {
      if (stopped) return; stopped = true; off(); stopDraw(); if (cancel === true) return;
      if (lowest > 200 || highest < 0 || highest - lowest < 4) { ui.done({ score: null, lines: ["I couldn't measure a steady low and high note. Try again and hold each end note for 2 seconds."], summary: "Range not measured" }); return; }
      const lo = Math.round(lowest), hi = Math.round(highest); store.set("range", { lo, hi, date: Date.now() });
      const center = (lo + hi) / 2;
      const types = [["bass", 52], ["baritone", 57], ["tenor", 60], ["alto", 65], ["mezzo-soprano", 69], ["soprano", 72]];
      const t = types.slice().sort((a, b) => Math.abs(a[1] - center) - Math.abs(b[1] - center))[0][0];
      const lines = [`Your comfortable range today: ${noteName(lo)} to ${noteName(hi)} (${hi - lo} semitones).`,
        `That range points to a ${t} voice for now. Beginner ranges grow with training, so we'll re-check every few weeks.`,
        "Your pitch-matching and scale exercises now use this range, so they'll sit where your voice is comfortable."];
      ui.done({ score: null, lines, summary: `Range ${noteName(lo)}–${noteName(hi)}, likely ${t}`, metrics: { span: hi - lo, lo, hi } });
    }
    return { stop };
  },

  match(ex, ui) {
    const R = getRange() || { lo: 48, hi: 62 }; let stopped = false;
    const tr = makeTrace(R.lo - 3, R.hi + 3, 7); const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    const rounds = []; let collecting = null;
    const off = E.onFrame(fr => {
      if (fr.f && fr.clarity > 0.85 && fr.rms > 0.006) {
        const m = ftom(fr.f);
        if (collecting && fr.t >= collecting.t0 && fr.t <= collecting.t1) { const c = fold((m - collecting.m) * 100); collecting.c.push(c); pitchCue(c); tr?.push(fr.t, collecting.m + c / 100, Math.abs(c) < 30); }
        else tr?.push(fr.t, m, null);
      }
    });
    (async () => {
      if (!getRange()) { ui.status("Tip: do 'Find your range' first. Using a typical range for now."); await sleep(1800); }
      for (let r = 0; r < ex.rounds && !stopped; r++) {
        const lo = R.lo + 3, hi = Math.max(lo, R.hi - 4); const m = lo + Math.floor(Math.random() * (hi - lo + 1));
        const c = E.getCtx(); const tt = c.currentTime + 0.2;
        E.tone(m, tt, 1.4, "voice", 0.45); tr?.setTargets([{ m, t0: tt, t1: tt + 5.2, label: noteName(m) }]);
        ui.status(`Round ${r + 1} of ${ex.rounds}: listen…`); await sleep(1700); if (stopped) break;
        ui.status(`Round ${r + 1}: sing ${noteName(m, false)} on "ah" and hold it`);
        collecting = { m, t0: c.currentTime + 0.5, t1: c.currentTime + 3.5, c: [] }; await sleep(3600);
        rounds.push(collecting); collecting = null; await sleep(500);
      }
      stop();
    })();
    function stop(cancel) {
      if (stopped && cancel !== "done") { } if (stopped) return; stopped = true; off(); stopDraw(); if (cancel === true) return;
      const done = rounds.filter(r => r.c.length > 10);
      if (!done.length) return ui.done({ score: 0, lines: ["I couldn't hear you sing. Sing a little louder and closer to the phone."], summary: "No singing detected" });
      const meds = done.map(r => median(r.c)), within = done.map(r => r.c.filter(c => Math.abs(c) < 30).length / r.c.length);
      const avgErr = mean(meds.map(Math.abs)), bias = mean(meds), hit = mean(within);
      const score = Math.round(Math.max(0, 100 - avgErr * 1.2) * 0.6 + hit * 40);
      const lines = [`You matched ${done.filter((r, i) => Math.abs(meds[i]) < 30).length} of ${done.length} notes within 30 cents (a third of a semitone).`];
      lines.push(Math.abs(bias) < 12 ? "No consistent sharp or flat tendency. Good ear." : bias < 0 ? `You tended to sing flat (about ${Math.round(-bias)} cents low). Think 'up' as you start the note and keep the breath moving.` : `You tended to sing sharp (about ${Math.round(bias)} cents high). Relax the throat and don't push the air.`);
      lines.push(hit > 0.7 ? "You held the notes steadily once you found them." : "You found the notes, but drifted while holding them. Sing softer and keep a steady stream of air.");
      done.forEach((r, i) => { if (Math.abs(meds[i]) > 50) lines.push(`${noteName(r.m)}: ${meds[i] > 0 ? "sharp" : "flat"} by ${Math.round(Math.abs(meds[i]))} cents. Hum the note first, then open to "ah".`); });
      ui.done({ score, lines, summary: `${Math.round(hit * 100)}% time on pitch, average error ${Math.round(avgErr)} cents`, metrics: { onPitch: hit, cents: avgErr } });
    }
    return { stop };
  },

  scale5(ex, ui) {
    const R = getRange() || { lo: 48, hi: 62 }; let stopped = false;
    const pat = [0, 2, 4, 5, 7, 5, 4, 2, 0], slot = 0.8; let root = R.lo + 2;
    const tr = makeTrace(R.lo - 2, R.lo + 14, 9); const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    const per = pat.map(() => []); let win = [];
    const off = E.onFrame(fr => {
      if (fr.f && fr.clarity > 0.85 && fr.rms > 0.006) {
        const m = ftom(fr.f); const w = win.find(w => fr.t >= w.t0 && fr.t <= w.t1);
        if (w) { const c = fold((m - w.m) * 100); w.c.push(c); pitchCue(c); tr?.push(fr.t, w.m + c / 100, Math.abs(c) < 35); } else tr?.push(fr.t, m, null);
      }
    });
    (async () => {
      if (!getRange()) { ui.status("Tip: do 'Find your range' first. Using a typical range for now."); await sleep(1800); }
      for (let r = 0; r < ex.reps && !stopped; r++, root++) {
        if (root + 7 > R.hi + 1) break;
        const c = E.getCtx(); let t = c.currentTime + 0.2;
        tr?.setRange(root - 3, root + 10);
        ui.status(`Round ${r + 1}: listen`);
        pat.forEach((p, i) => E.tone(root + p, t + i * slot, slot * 0.9, "voice", 0.4));
        tr?.setTargets(pat.map((p, i) => ({ m: root + p, t0: t + i * slot, t1: t + (i + 0.9) * slot, label: ["do", "re", "mi", "fa", "sol", "fa", "mi", "re", "do"][i] })));
        await sleep((pat.length * slot + 0.4) * 1000); if (stopped) break;
        t = c.currentTime + slot; E.click(t - slot * 0.0 - 0.01, true, 0.3);
        win = pat.map((p, i) => ({ i, m: root + p, t0: t + (i + 0.2) * slot, t1: t + (i + 0.85) * slot, c: [] }));
        tr?.setTargets(pat.map((p, i) => ({ m: root + p, t0: t + i * slot, t1: t + (i + 0.9) * slot, label: ["do", "re", "mi", "fa", "sol", "fa", "mi", "re", "do"][i] })));
        ui.status(`Round ${r + 1}: your turn, sing with the bars`);
        await sleep((pat.length * slot + slot + 0.3) * 1000);
        win.forEach(w => { if (w.c.length > 3) per[w.i].push(median(w.c)); }); win = [];
      }
      stop();
    })();
    function stop(cancel) {
      if (stopped) return; stopped = true; off(); stopDraw(); if (cancel === true) return;
      const all = per.flat(); if (all.length < 4) return ui.done({ score: 0, lines: ["I couldn't hear enough of the scale. Sing louder and start right after the click."], summary: "Not enough singing detected" });
      const avg = mean(all.map(Math.abs)), hit = all.filter(c => Math.abs(c) < 35).length / all.length;
      const score = Math.round(hit * 70 + Math.max(0, 30 - avg / 2));
      const names = ["do", "re", "mi", "fa", "sol"]; const deg = [0, 1, 2, 3, 4].map(d => mean([...(per[d] || []), ...(per[8 - d] || [])]));
      const lines = [`${Math.round(hit * 100)}% of your scale notes were within 35 cents, average error ${Math.round(avg)} cents.`];
      deg.forEach((v, d) => { if (Math.abs(v) > 30) lines.push(`"${names[d]}" tends to be ${v > 0 ? "sharp" : "flat"} (${Math.round(Math.abs(v))} cents).${d === 2 && v < 0 ? " Brighten 'mi' slightly; it's commonly sung flat." : d === 3 && v > 0 ? " 'Fa' is only a half step above 'mi', so keep it close." : ""}`); });
      if (lines.length === 1) lines.push("Every step of the scale was well tuned. Next time I'll add a higher round.");
      lines.push("Keep the jaw loose and the sound light as the scale goes higher.");
      ui.done({ score, lines, summary: `Scale ${Math.round(hit * 100)}% in tune`, metrics: { onPitch: hit, cents: avg } });
    }
    return { stop };
  },

  sustain(ex, ui) {
    const R = getRange() || { lo: 48, hi: 62 }; let stopped = false;
    const target = ex.target || Math.round((R.lo + R.hi) / 2 - 2);
    const tr = makeTrace(target - 4, target + 4, 10); tr?.setTargets([{ m: target, label: noteName(target) }]);
    const stopDraw = animate(() => tr?.draw(E.getCtx().currentTime));
    E.tone(target, 0, 1.6, ex.bow ? "bow" : "voice", 0.45);
    let started = 0, lastVoiced = 0; const cs = [], rs = [];
    const off = E.onFrame(fr => {
      const now = fr.t;
      const v = fr.f && fr.clarity > 0.85 && fr.rms > 0.006 && Math.abs(fold((ftom(fr.f) - target) * 100)) < 250;
      if (v) {
        const c = fold((ftom(fr.f) - target) * 100); tr?.push(fr.t, target + c / 100, Math.abs(c) < 30); if (started) pitchCue(c);
        if (!started && E.getCtx().currentTime > 1.9 + t0) started = now; if (started) { cs.push(c); rs.push(fr.rms); lastVoiced = now; }
      }
      if (started) ui.status(`Holding: ${(now - started).toFixed(1)} s`); else ui.status(`Listen, then ${ex.bow ? "play" : "sing"} ${noteName(target, false)} and hold it`);
      if (started && now - lastVoiced > 0.5) stop();
    });
    const t0 = E.getCtx().currentTime;
    function stop(cancel) {
      if (stopped) return; stopped = true; off(); stopDraw(); if (cancel === true) return;
      const dur = lastVoiced - started;
      if (!started || dur < 1) return ui.done({ score: 0, lines: ["I didn't hear a held note. Start after the reference tone and hold it steady."], summary: "No long tone detected" });
      const body = cs.slice(8), w = std(body), cv = std(rs.slice(8)) / mean(rs.slice(8)), md = median(body);
      const lines = [`You held the note for ${dur.toFixed(1)} seconds.`];
      if (ex.bow) {
        lines.push(cv < 0.25 ? "The sound stayed even through the bow: good weight and speed." : cv < 0.45 ? "The sound swelled and faded a bit. Keep bow speed and arm weight constant." : "The sound was uneven. Check the bow stays halfway between bridge and fingerboard, and slow down.");
        lines.push(Math.abs(md) < 10 ? "The open string is in tune." : `The open string is ${Math.round(Math.abs(md))} cents ${md > 0 ? "sharp" : "flat"}. Retune before playing.`);
      } else {
        lines.push(dur > 15 ? "Excellent breath control." : dur > 8 ? "Good start. Aim for 15 seconds over the next weeks." : "Short for now; that's normal. Practise the 4-4-8 breathing every day.");
        lines.push(w < 15 ? "Very steady pitch." : w < 30 ? "Mostly steady pitch with a little wobble." : "The pitch wobbled. Sing a bit softer and keep the belly engaged.");
        if (Math.abs(md) > 25) lines.push(`You sat about ${Math.round(Math.abs(md))} cents ${md > 0 ? "sharp" : "flat"} of the target.`);
      }
      const score = Math.round(Math.min(40, dur * (ex.bow ? 5 : 2.7)) + Math.max(0, 30 - (ex.bow ? cv * 60 : w)) + Math.max(0, 30 - Math.abs(md)));
      ui.done({ score, lines, summary: `Held ${dur.toFixed(1)}s`, metrics: { dur, wobble: ex.bow ? null : w, evenness: ex.bow ? cv : null, cents: Math.abs(md) } });
    }
    return { stop };
  },

  chord(ex, ui) {
    E.setChroma(true); let stopped = false, i = 0, tries = 0, listening = null; const results = [];
    const ons = new Onsets();
    const show = () => { const n = ex.chords[i]; $("#diagram").innerHTML = chordSVG(n, ex.set); $("#cname").textContent = n; ui.status(`Form ${n}, strum once and let it ring (${i + 1}/${ex.chords.length})`); };
    show();
    const off = E.onFrame(fr => {
      if (fr.chroma) $("#chroma").innerHTML = [...fr.chroma].map(v => `<i style="height:${Math.round(v * 100)}%"></i>`).join("");
      if (ons.frame(fr) && !listening) listening = { t: fr.t, acc: new Float32Array(12), n: 0 };
      if (listening && fr.chroma && fr.t > listening.t + 0.12) { for (let k = 0; k < 12; k++) listening.acc[k] += fr.chroma[k]; listening.n++; }
      if (listening && fr.t > listening.t + 1.0) {
        const ch = listening.acc.map(v => v / Math.max(1, listening.n)); listening = "wait";
        const name = ex.chords[i], v = judgeChord(ch, name, ex.set);
        $("#heard").textContent = v.pass ? `✓ ${name} sounds clean` : v.msg;
        tries++;
        if (v.pass || tries >= 3) { results.push({ name, pass: v.pass, tries, msg: v.msg }); i++; tries = 0; }
        setTimeout(() => { if (stopped) return; listening = null; if (i >= ex.chords.length) stop(); else show(); }, 1300);
      }
    });
    function stop(cancel) {
      if (stopped) return; stopped = true; off(); E.setChroma(false); if (cancel === true) return;
      const pass = results.filter(r => r.pass).length;
      const lines = [`${pass} of ${results.length} chords rang clean.`];
      results.forEach(r => lines.push(r.pass ? `${r.name}: clean${r.tries > 1 ? ` on try ${r.tries}` : " on the first try"}.` : `${r.name}: ${r.msg}`));
      lines.push("Press just behind the fret with your fingertips, and keep your knuckles arched so fingers don't touch the next string.");
      ui.done({ score: results.length ? Math.round(pass / results.length * 100 - results.reduce((a, r) => a + (r.pass ? (r.tries - 1) * 5 : 0), 0)) : 0, lines, summary: `${pass}/${results.length} chords clean`, metrics: { clean: results.length ? pass / results.length : 0 } });
    }
    return { stop };
  },

  groove(ex, ui) { return grooveRunner(ex, ui); },
  strum(ex, ui) { return strumRunner(ex, ui, ex.bars * 4, () => ex.chord); },
  changes(ex, ui) { return strumRunner(ex, ui, ex.prog.length * 4, b => ex.prog[Math.floor(b / 4)]); }
};

function strumRunner(ex, ui, nBeats, chordAt) {
  E.setChroma(true); let stopped = false;
  const met = E.metronome(ui.bpm, { countIn: 4, beats: nBeats }), beat = met.beat;
  const ons = new Onsets(), hits = []; const bars = []; let curBar = -1;
  $("#beats").innerHTML = Array.from({ length: nBeats }, (_, b) => `<i data-b="${b}" class="${b % 4 === 0 ? "bar" : ""}"></i>`).join("");
  const rec = E.startRecording();
  const off = E.onFrame(fr => {
    const now = E.getCtx().currentTime, b = Math.floor((fr.t - met.start) / beat);
    if (fr.chroma) $("#chroma").innerHTML = [...fr.chroma].map(v => `<i style="height:${Math.round(v * 100)}%"></i>`).join("");
    if (now < met.start) ui.status(`Get ready… ${Math.ceil((met.start - now) / beat)}`); else ui.status(`Strum on every beat · ${chordAt(Math.max(0, b))}`);
    if (b >= 0 && b < nBeats) {
      const ch = chordAt(b); if ($("#cname").textContent !== ch) { $("#cname").textContent = ch; $("#diagram").innerHTML = chordSVG(ch, ex.set); }
      const bar = Math.floor(b / 4); if (bar !== curBar) { curBar = bar; bars[bar] = { name: ch, early: new Float32Array(12), all: new Float32Array(12), ne: 0, na: 0 }; }
      const pos = (fr.t - met.start) / beat - bar * 4;
      if (fr.chroma && pos > 0.15) { const B = bars[bar]; for (let k = 0; k < 12; k++) { B.all[k] += fr.chroma[k]; if (pos < 0.9) B.early[k] += fr.chroma[k]; } B.na++; if (pos < 0.9) B.ne++; }
    }
    if (ons.frame(fr) && fr.t > met.start - beat / 2) {
      const nb = Math.round((fr.t - met.start) / beat); const o = fr.t - (met.start + nb * beat);
      if (nb >= 0 && nb < nBeats && Math.abs(o) < beat * 0.4) { hits[nb] = o; const el = view.querySelector(`#beats [data-b="${nb}"]`); el?.classList.add(Math.abs(o) < 0.06 ? "ok" : "late"); }
    }
    if (now > met.start + (nBeats + 1) * beat) stop();
  });
  async function stop(cancel) {
    if (stopped) return; stopped = true; off(); met.stop(); E.setChroma(false);
    const blob = rec ? await E.stopRecording() : null; if (cancel === true) return;
    const got = hits.filter(h => h !== undefined), missed = nBeats - got.length;
    const lines = [`You strummed ${got.length} of ${nBeats} beats.`];
    if (got.length > 3) {
      const m = mean(got) * 1000, s = std(got) * 1000;
      lines.push(Math.abs(m) < 35 ? "You were right on the beat on average." : m > 0 ? `You were dragging, about ${Math.round(m)} ms behind the click. Anticipate the beat a little.` : `You were rushing, about ${Math.round(-m)} ms ahead of the click. Relax and wait for it.`);
      lines.push(s < 40 ? "Very even strumming." : s < 80 ? "Fairly even strumming; keep the wrist loose and steady." : "The strums were uneven. Count out loud and slow the tempo down by 8 bpm.");
    }
    if (missed > nBeats / 4) lines.push("Several beats had no strum. Keep the hand moving down-up even when you're changing chords, and only hit the strings on the down.");
    let chordOk = 0, late = [];
    bars.forEach((B, k) => { if (!B || !B.na) return; const all = B.all.map(v => v / B.na); const v = judgeChord(all, B.name, ex.set); if (v.pass || v.close) chordOk++; if (B.ne && k > 0) { const e = judgeChord(B.early.map(v => v / B.ne), B.name, ex.set); if (!e.pass && !e.close && (v.pass || v.close)) late.push(`${B.name} (bar ${k + 1})`); } });
    if (bars.length) lines.push(`${chordOk} of ${bars.filter(Boolean).length} bars had the right chord ringing.`);
    if (late.length) lines.push(`Late changes into ${late.join(", ")}. Start moving your fingers on beat 4 of the bar before.`);
    const tScore = got.length ? Math.max(0, 1 - std(got) / 0.12) : 0;
    const score = Math.round(got.length / nBeats * 40 + tScore * 30 + (bars.length ? chordOk / bars.filter(Boolean).length * 30 : 30));
    ui.done({ score, lines, summary: `${got.length}/${nBeats} beats, ${chordOk} bars right chord`, blob, metrics: { acc: got.length / nBeats, sd: got.length > 3 ? std(got) * 1000 : null, bias: got.length > 3 ? mean(got) * 1000 : null, bpm: ui.bpm } });
  }
  return { stop };
}

// ---------------- drums ----------------
function hitDetector(onHit) {
  const ons = new Onsets(); const base = []; let pend = null;
  return fr => {
    if (fr.bands) { base.push(fr.bands); if (base.length > 12) base.shift(); }
    if (ons.frame(fr)) { const b0 = base.length > 3 ? [0, 1, 2].map(k => Math.min(...base.slice(0, -2).map(x => x[k]))) : [-120, -120, -120]; pend = { t: fr.t, b0, peak: fr.bands ? [...fr.bands] : null, rms: fr.rms, n: 0 }; }
    else if (pend) {
      if (fr.bands && pend.peak) pend.peak = pend.peak.map((v, k) => Math.max(v, fr.bands[k]));
      pend.rms = Math.max(pend.rms, fr.rms);
      if (++pend.n >= 6) {
        const [L, M, Hh] = pend.peak || [-200, -200, -200], rise = pend.peak ? pend.peak.map((v, k) => v - pend.b0[k]) : [0, 0, 0];
        const loud = Math.max(L, M, Hh) > -100 && Math.max(...rise) > 6;
        const parts = !loud ? "" : (L >= Math.max(M, Hh) - 6 ? "K" : "") + (M >= Hh - 8 && M > L - 10 ? "S" : "") + (Hh >= M - 3 ? "H" : "");
        onHit({ t: pend.t, parts, rms: pend.rms, rise }); pend = null;
      }
    }
  };
}

function grooveRunner(ex, ui) {
  E.setBands(true); let stopped = false;
  const evs = grooveEvents(ex), nBeats = Math.ceil(evs.at(-1).t / 4) * 4 + 4 - (evs.at(-1).t % 4 === 0 ? 0 : 0);
  const totalBeats = (ex.repeat || 1) * ex.bars.length * 4;
  const met = E.metronome(ui.bpm, { countIn: 4, beats: totalBeats }), beat = met.beat;
  const exp = evs.map(e => met.start + e.t * beat); const got = evs.map(() => null); const extras = [];
  const cells = [...view.querySelectorAll(".gc")]; const rec = E.startRecording();
  const det = hitDetector(h => {
    if (h.t < met.start - beat / 2) return;
    let bi = -1, bd = 1e9; exp.forEach((t, i) => { const d = Math.abs(h.t - t); if (d < bd) { bd = d; bi = i; } });
    const tol = Math.min(0.16, beat * 0.22);
    if (bi >= 0 && bd < tol && !got[bi]) { got[bi] = { ...h, off: h.t - exp[bi] }; cells[bi]?.classList.add(Math.abs(h.t - exp[bi]) < 0.04 ? "ok" : "late"); }
    else if (bi >= 0 && bd < tol && got[bi]) { got[bi].parts = [...new Set(got[bi].parts + h.parts)].join(""); got[bi].flam = true; }
    else extras.push(h);
    $("#heard").textContent = h.parts ? h.parts.split("").map(p => ({ K: "kick", S: "snare", H: "hi-hat" }[p])).join(" + ") : "hit";
  });
  const off = E.onFrame(fr => {
    det(fr); const now = E.getCtx().currentTime;
    if (now < met.start) ui.status(`Get ready… ${Math.ceil((met.start - now) / beat)}`); else ui.status("Play with the click");
    cells.forEach((c, i) => c.classList.toggle("cur", now >= exp[i] - 0.05 && now < exp[i] + beat * 0.45));
    if (now > met.start + (totalBeats + 1) * beat) stop();
  });
  async function stop(cancel) {
    if (stopped) return; stopped = true; off(); met.stop(); E.setBands(false); cells.forEach(c => c.classList.remove("cur"));
    const blob = rec ? await E.stopRecording() : null; if (cancel === true) return;
    const hits = got.filter(Boolean), n = evs.length, lines = [];
    if (!hits.length) return ui.done({ score: 0, lines: ["I didn't hear the drums. Play through the kit's speaker (not headphones) with the phone about a metre away."], summary: "No hits heard", blob });
    lines.push(`You hit ${hits.length} of ${n} notes in time.${extras.length > 2 ? ` ${extras.length} hits landed between the beats.` : ""}`);
    const offs = hits.map(h => h.off * 1000), m = median(offs), sd = std(offs);
    lines.push(Math.abs(m) < 25 ? "You were locked in with the click." : m > 0 ? `You were dragging, about ${Math.round(m)} ms behind the click.` : `You were rushing, about ${Math.round(-m)} ms ahead of the click.`);
    lines.push(sd < 25 ? "Very tight timing." : sd < 50 ? "Good, fairly even timing." : "The timing wandered. Count out loud and lower the tempo by 8 bpm.");
    const classified = hits.filter(h => h.parts).length / hits.length;
    let partScore = 1;
    if (classified < 0.3) lines.push("I could time your hits but couldn't tell the drums apart, probably because the sound went to headphones. Use the kit's speaker for full feedback.");
    else {
      const names = { K: "kick", S: "snare", H: "hi-hat" }; let okP = 0, totP = 0;
      for (const p of "KSH") {
        const want = evs.map((e, i) => ({ e, i })).filter(x => x.e.parts.includes(p)); if (!want.length) continue;
        const heard = want.filter(x => got[x.i] && got[x.i].parts.includes(p)).length; okP += heard; totP += want.length;
        if (heard / want.length < 0.7) lines.push(`The ${names[p]} came through on ${heard} of ${want.length} of its notes${p === "K" ? ". Press the pedal with a firm heel-up stroke" : p === "H" ? ". Keep the right hand going on the hi-hat even when the snare plays" : ""}.`);
      }
      partScore = totP ? okP / totP : 1;
      if (partScore >= 0.7) lines.push("Hands and feet were coordinated: the right drums sounded in the right places.");
    }
    if (ex.sticking === "RLRLRLRL" && hits.length > 8) {
      const R = got.filter((h, i) => h && i % 2 === 0).map(h => 20 * Math.log10(h.rms)), L = got.filter((h, i) => h && i % 2 === 1).map(h => 20 * Math.log10(h.rms));
      const d = mean(R) - mean(L); if (Math.abs(d) > 3) lines.push(`Your ${d > 0 ? "left" : "right"} hand was about ${Math.round(Math.abs(d))} dB quieter. Match the stick height of both hands.`); else lines.push("Both hands were evenly matched in volume.");
    }
    if (ex.id === "d_fill") { const fill = got.filter((h, i) => h && evs[i].bar === 3).map(h => h.off * 1000); const rest = got.filter((h, i) => h && evs[i].bar < 3).map(h => h.off * 1000); if (fill.length > 3 && mean(fill) < mean(rest) - 20) lines.push("You rushed the fill, which is very common. Think 'relax' as the fill starts."); }
    const score = Math.round(hits.length / n * 45 + Math.max(0, 1 - sd / 90) * 35 + partScore * 20);
    if (hits.length / n > 0.9 && sd < 35) lines.push(`Next step: try ${ui.bpm + 6} bpm.`);
    ui.done({ score, lines, summary: `${hits.length}/${n} in time, ±${Math.round(sd)} ms`, blob, metrics: { acc: hits.length / n, sd, bias: m, bpm: ui.bpm } });
  }
  return { stop };
}

function drumFree(ex, ui) {
  E.setBands(true); let stopped = false; const hits = []; const t0 = E.getCtx().currentTime; const rec = E.startRecording();
  const det = hitDetector(h => { hits.push(h); $("#heard").textContent = `${hits.length} hits`; });
  const off = E.onFrame(fr => { det(fr); ui.status(`Listening · ${Math.round(E.getCtx().currentTime - t0)}s · play about a minute, then Stop`); });
  return {
    async stop(cancel) {
      if (stopped) return; stopped = true; off(); E.setBands(false); const blob = rec ? await E.stopRecording() : null; if (cancel === true) return;
      const lines = [];
      if (hits.length < 16) { ui.done({ score: null, lines: ["Play a little longer (at least 20 seconds) so I can measure your tempo."], summary: "Too short", blob }); return; }
      const ioi = hits.slice(1).map((h, i) => h.t - hits[i].t); const md = median(ioi);
      const unit = ioi.filter(x => Math.abs(x - md) < md * 0.3);
      const bpmOf = arr => 60 / (median(arr) * (median(arr) < 0.4 ? 2 : 1));
      const half = Math.floor(hits.length / 2);
      const a = ioi.slice(0, half).filter(x => Math.abs(x - md) < md * 0.3), b = ioi.slice(half).filter(x => Math.abs(x - md) < md * 0.3);
      const b1 = bpmOf(a.length ? a : unit), b2 = bpmOf(b.length ? b : unit), ch = (b2 - b1) / b1 * 100;
      lines.push(`Your tempo was about ${Math.round(b1)} bpm at the start and ${Math.round(b2)} bpm at the end.`);
      lines.push(Math.abs(ch) < 3 ? "You held the tempo steady without a click. That's a real drummer's skill." : ch > 0 ? `You sped up by about ${Math.round(ch)}%. Common! Practise with the click, then try short stretches without it.` : `You slowed down by about ${Math.round(-ch)}%. Keep your energy up and count in your head.`);
      const cv = std(unit) / mean(unit); lines.push(cv < 0.06 ? "Your pulse was very even." : cv < 0.12 ? "Your pulse was fairly even." : "The pulse between hits was uneven. Return to the click exercises at a slower tempo.");
      ui.done({ score: null, lines, summary: `${Math.round(b1)}→${Math.round(b2)} bpm`, blob, metrics: { drift: Math.abs(ch) } });
    }
  };
}

function judgeChord(ch, name, set = "uke") {
  const S = CHORDSETS[set || "uke"], C = S.chords[name]; const pcs = C.pcs;
  const score = n => { const p = S.chords[n].pcs; const inn = mean(p.map(k => ch[k])); const out = mean([...Array(12).keys()].filter(k => !p.includes(k)).map(k => ch[k])); return inn - 0.6 * out; };
  const ranked = Object.keys(S.chords).sort((a, b) => score(b) - score(a));
  const missing = [];
  C.frets.forEach((f, s) => { if (f < 0) return; const pc = (S.strings[s].m + f) % 12; if (ch[pc] < 0.28) missing.push(`${S.strings[s].n} string${f ? ` (fret ${f})` : " (open)"}`); });
  const top = ranked[0] === name || (ranked.indexOf(name) <= 2 && score(name) >= score(ranked[0]) * 0.8);
  const pass = top && !missing.length;
  const msg = pass ? "clean" : !top ? `sounded more like ${ranked[0]}. Check the finger positions in the diagram.` : `the ${missing.join(" and ")} ${missing.length > 1 ? "were" : "was"} muted or buzzing.`;
  return { pass, close: top, msg };
}

function chordSVG(name, set = "uke") {
  const S = CHORDSETS[set || "uke"], C = S.chords[name]; if (!C) return "";
  const n = S.strings.length, gap = n > 4 ? 19 : 28, W = 44 + gap * (n - 1), H = 160, x = s => 22 + s * gap, y = f => 22 + f * 26;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="cd" role="img" aria-label="${name} chord diagram"><rect x="20" y="18" width="${x(n - 1) - 18}" height="5" fill="currentColor"/>`;
  for (let f = 0; f <= 5; f++) s += `<line x1="22" x2="${x(n - 1)}" y1="${y(f)}" y2="${y(f)}" stroke="currentColor" stroke-opacity=".5"/>`;
  for (let i = 0; i < n; i++) s += `<line x1="${x(i)}" x2="${x(i)}" y1="22" y2="${y(5)}" stroke="currentColor"/><text x="${x(i)}" y="${H - 4}" text-anchor="middle" font-size="12" fill="currentColor">${S.strings[i].n}</text>`;
  C.frets.forEach((f, i) => {
    if (f > 0) s += `<circle cx="${x(i)}" cy="${y(f) - 13}" r="${n > 4 ? 8 : 10}" fill="var(--accent)"/><text x="${x(i)}" y="${y(f) - 9}" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">${C.fingers[i]}</text>`;
    else if (f === 0) s += `<circle cx="${x(i)}" cy="10" r="5" fill="none" stroke="currentColor"/>`;
    else s += `<text x="${x(i)}" y="14" text-anchor="middle" font-size="13" fill="currentColor">×</text>`;
  });
  return s + `</svg>`;
}

// ---------------- scoring ----------------
function evalSequence(ex, ui, res, notes, blob) {
  const n = notes.length, ok = res.filter(r => r.st === "ok"), lines = [];
  const acc = ok.length / n;
  if (!ok.length && res.every(r => r.st === "pending")) return { score: 0, lines: ["I didn't hear any notes. Move the phone closer to the instrument and play a little louder."], summary: "No notes heard", blob };
  lines.push(acc === 1 ? `Every note was correct: ${n} of ${n}.` : `${ok.length} of ${n} notes were correct.`);
  res.forEach((r, i) => {
    const exp = noteName(notes[i][0], false), lab = ex.labels[i];
    if (r.st === "wrong") lines.push(`Note ${i + 1}: expected ${exp}${ex.display === "keys" ? ` (finger ${lab})` : ` (${lab})`}, I heard ${noteName(r.heard, false)}.`);
    else if (r.st === "miss") lines.push(`Note ${i + 1} (${exp}) was skipped.`);
    else if (r.st === "pending") lines.push(`Note ${i + 1} (${exp}) wasn't heard.`);
  });
  const allOffs = ok.map(r => r.off * 1000), lim = 60000 / ui.bpm * 0.5;
  const offs = allOffs.filter(o => Math.abs(o) < lim);
  let tScore = 0.5;
  if (allOffs.length >= 3 && offs.length < allOffs.length / 2) { lines.push("Your notes didn't line up with the click. Start right after the four count-in clicks and play one note per click."); tScore = 0.2; }
  else if (offs.length >= 3) {
    const m = median(offs), s = std(offs);
    tScore = Math.max(0, 1 - s / 160);
    lines.push(Math.abs(m) < 50 ? "You were on the beat." : m > 0 ? `You were dragging, about ${Math.round(m)} ms behind the beat.` : `You were rushing, about ${Math.round(-m)} ms ahead of the beat.`);
    lines.push(s < 50 ? "Your rhythm was very steady." : s < 100 ? "Rhythm fairly steady; keep counting aloud." : "The rhythm was uneven. Count 1-2-3-4 aloud and slow down a little.");
    // long notes held?
    const shortHeld = ok.filter((r, k) => { const i = res.indexOf(r); return notes[i][1] >= 2 && r.n.done && r.n.dur < notes[i][1] * 60 / ui.bpm * 0.55; });
    if (shortHeld.length && ex.inst !== "pluck") lines.push("Hold the long notes for their full count; some were released early.");
  }
  if (ex.inst === "piano" && ok.length > 4) { const p = ok.map(r => r.n.peak); const cv = std(p) / mean(p); if (cv > 0.45) lines.push("Some notes were much louder than others. Aim for an even tone from every finger, especially 4 and 5."); }
  let iScore = 1;
  if (ex.cents) {
    const cs = ok.filter(r => r.n.done).map(r => ({ c: fold(((r.n.exact ?? r.n.midi) - notes[res.indexOf(r)][0]) * 100), i: res.indexOf(r) }));
    if (cs.length) {
      const avg = mean(cs.map(x => Math.abs(x.c))); iScore = Math.max(0, 1 - avg / 60);
      const worstN = cs.filter(x => Math.abs(x.c) > 25).length;
      lines.push(avg < 15 && !worstN ? "Intonation was excellent." : avg < 15 ? "Intonation was mostly excellent, with one or two notes to fix:" : avg < 30 ? `Intonation was good, average ${Math.round(avg)} cents off.` : `Intonation needs work: average ${Math.round(avg)} cents off.`);
      const worst = cs.filter(x => Math.abs(x.c) > 25).slice(0, 3);
      worst.forEach(x => lines.push(`${noteName(notes[x.i][0], false)} (${ex.labels[x.i]}) was ${Math.round(Math.abs(x.c))} cents ${x.c > 0 ? "sharp: move that finger slightly back toward the scroll" : "flat: move that finger slightly toward the bridge"}.`));
    }
  }
  const score = Math.round(100 * (ex.cents ? acc * 0.55 + tScore * 0.2 + iScore * 0.25 : acc * 0.7 + tScore * 0.3));
  if (acc === 1 && tScore > 0.6) lines.push(`Next step: raise the tempo to ${ui.bpm + 6} bpm.`);
  else if (acc < 0.75) lines.push(`Next step: practise it slowly at ${Math.max(40, ui.bpm - 8)} bpm${ex.inst === "piano" ? "" : ", a few notes at a time"}.`);
  return { score, lines, summary: `${ok.length}/${n} notes${offs.length >= 3 ? `, timing ±${Math.round(std(offs))} ms` : ""}`, blob, metrics: { acc, sd: offs.length >= 3 ? std(offs) : null, bias: offs.length >= 3 ? median(offs) : null, cents: ex.cents ? Math.round((1 - iScore) * 60) : null, bpm: ui.bpm } };
}

// ---------------- results ----------------
function finish(ex, id, r) {
  current = null;
  const g = $("#go"); if (g) { g.textContent = "Try again"; g.classList.remove("on"); }
  status("");
  if (ex.bpm && r.score != null) {
    const cur = store.get("bpm." + id, ex.bpm); let nb = cur;
    if (r.score >= 90) nb = Math.min(ex.bpm + 40, cur + 4); else if (r.score < 55) nb = Math.max(ex.bpm - 16, 40, cur - 4);
    if (nb !== cur) { store.set("bpm." + id, nb); r.lines.push(nb > cur ? `Tempo raised to ${nb} bpm for next time.` : `Tempo lowered to ${nb} bpm for next time. Accuracy first, then speed.`); }
  }
  const prev = sessions().filter(x => x.ex === id && x.metrics).at(-1);
  const T = teacherNotes(ex, id, r, prev);
  const play = runEnd() || { dur: 0, heard: 0 };
  const wasMastered = isScored(id) && (bestScore(id) ?? 0) >= PASS;
  saveSession({ room: ex.room, ex: id, title: ex.title, date: Date.now(), score: r.score, summary: r.summary, lines: r.lines, metrics: r.metrics, notes: T, play });
  const mastered = isScored(id) && !wasMastered && r.score != null && r.score >= PASS;
  const sent = play.heard >= 20 && toLQ({ kind: "play", room: ex.room, ex: id, title: ex.title, score: r.score ?? null, heard: play.heard, dur: play.dur, mastered });
  const box = $("#result"); if (!box) return;
  const url = r.blob ? URL.createObjectURL(r.blob) : null;
  const sec = (h, a, cls = "") => a.length ? `<h4 class="${cls}">${h}</h4><ul>${a.map(l => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
  box.innerHTML = `<section class="card notes">
    <div class="rhead"><b>Teacher's notes</b>${r.score != null ? `<span class="score">${r.score}<small>/100</small></span>` : ""}</div>
    <p class="verdict">${esc(T.verdict)}</p>${T.facts?.length ? `<p class="muted">${T.facts.map(esc).join(" ")}</p>` : ""}
    ${sec("Improved since last time", T.improved, "good")}${sec("Mistakes I heard", T.mistakes, "bad")}${sec("What went well", T.well)}
    ${sec("What to work on", T.work)}${sec("Teacher's tips", T.tips, "tip")}${sec("Next step", T.next)}
    ${sent ? `<p class="lqsent">⚜ Sent to Life Quest: ${fmtMin(play.heard)} heard${mastered ? " · exercise mastered" : ""}</p>` : !ON_NETLIFY && play.heard < 20 ? `<p class="muted small">Life Quest only counts time I can hear you play (${fmtMin(play.heard)} this time).</p>` : ""}
    ${url ? `<audio controls src="${url}"></audio><div class="row"><button class="ghost" id="share">Save or send recording</button></div>` : ""}
    <div class="row"><button class="ghost" id="copy">Copy report for Claude</button></div>
    <p class="muted small">Paste the report (and the recording) into your chat with me for a full review.</p></section>`;
  $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(reportText([sessions().at(-1)])); $("#copy").textContent = "Copied ✓"; } catch { $("#copy").textContent = "Couldn't copy"; } };
  $("#share") && ($("#share").onclick = async () => {
    const ext = r.blob.type.includes("mp4") ? "m4a" : "webm";
    const file = new File([r.blob], `${id}-${new Date().toISOString().slice(0, 10)}.${ext}`, { type: r.blob.type });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: ex.title }); return; } } catch { return; }
    const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  });
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------------- teacher commentary ----------------
const BAD = /expected|wasn't heard|skipped|dragging|rushing|uneven|wandered|wobbl|muted|buzzing|late changes|quieter|much louder|didn't|couldn't|needs work|released early|between the beats|came through on|sounded more like|short for now|drifted|had no strum|sped up|slowed down|tended to sing|was \d+ cents|by \d+ cents|cents (sharp|flat)|sharp \(|flat \(|wasn't|no consistent/i;
const GOOD_OVERRIDE = /^No consistent|in tune\.|on the beat\.|locked in|very steady|very even|excellent|clean on|every note was correct|well tuned|evenly matched|coordinated/i;
const TIP_START = /^(Keep|Press|Count|Practise|Practice|Sing|Start|Hold|Aim|Think|Relax|Check|Move|Match|Return|Play|For sirens|Hum|Watch)/;
const FOCUS = [
  [/expected|skipped|wasn't heard|sounded more like/i, "Note accuracy", [
    "Slow it down until you can play it with no mistakes, then speed up by 4 bpm at a time. Accuracy first, speed second.",
    "Say each note name (or finger number) out loud just before you play it. It makes your brain plan ahead.",
    "Isolate the two notes around each mistake and loop them five times perfectly before playing the whole pattern again."]],
  [/dragging|rushing|uneven|wandered|between the beats|sped up|slowed down|had no strum/i, "Steady time", [
    "Count out loud, including the 'ands'. Your voice keeps your hands honest.",
    "Tap your foot on every click. The body keeps time better than the fingers alone.",
    "Rushing usually comes from excitement: breathe out as you play, and think 'wait for it'.",
    "Record yourself with the click and listen back. You'll hear timing problems more clearly than you feel them."]],
  [/sharp|flat|intonation|cents/i, "Intonation (pitch)", [
    "Hum or play the target note first, then match it softly. Quiet singing or playing is easier to tune.",
    "Slide into the note slowly and stop when the pitch line sits on the target. That trains your ear to recognise 'in tune'.",
    "Flat notes often come from low energy: think 'up' and keep the breath or bow moving."]],
  [/muted|buzzing/i, "Clean chord shapes", [
    "Fret just behind the metal fret, on your fingertips, with arched knuckles so no finger leans on a neighbouring string.",
    "Play the chord one string at a time to find the dead string, adjust that finger, then strum again.",
    "Trim your fretting-hand nails; long nails flatten the fingertips."]],
  [/late changes/i, "Chord changes", [
    "Practise just the change: old chord, new chord, back, for one minute without strumming.",
    "Start moving on beat 4. A slightly early change sounds far better than a late one.",
    "Find a 'pivot' finger that stays on the same string between the two chords and keep it there."]],
  [/wobbl|short for now|drifted|breath/i, "Breath and steadiness", [
    "Breathe low into the belly before each phrase, and let the air out slowly, like a slow leak.",
    "Sing softer for now. Steadiness comes before volume.",
    "Do the 4-4-8 hiss breathing daily; it builds the control singers use for long notes."]],
  [/quieter|much louder|even tone|evenly/i, "Even tone", [
    "Use the same stroke height for both hands or all fingers. Watch them in a mirror.",
    "Play the pattern deliberately soft, then deliberately loud, keeping every note equal at each level."]],
  [/came through on|coordinated/i, "Limb coordination", [
    "Learn the beat in layers: hi-hat alone, then add the kick, then add the snare.",
    "Say the parts out loud as you play: 'kick-hat, snare-hat'. Speaking the pattern sorts out the limbs."]],
  [/sound was uneven|swelled|bow/i, "Bow control", [
    "Divide the bow into four equal parts and use one part per count.",
    "Keep the contact point halfway between the bridge and the fingerboard, and let arm weight, not pressure, make the sound."]]
];
const pick = a => a[Math.floor(Math.random() * a.length)];
function teacherNotes(ex, id, r, prev) {
  const T = { verdict: "", improved: [], mistakes: [], well: [], work: [], tips: [], next: [] };
  T.facts = [];
  const tempoMsg = r.lines.some(l => /^Tempo (raised|lowered)/.test(l));
  for (const l of r.lines) {
    if (/^Next step/.test(l) && tempoMsg) continue;
    if (/^(\d+ of \d+|You (hit|strummed|matched) \d+|I heard \d+ notes|You held the note|Your (comfortable range|tempo was))/.test(l)) T.facts.push(l);
    else if (/^Next step|^Tempo (raised|lowered)/.test(l)) T.next.push(l);
    else if (TIP_START.test(l) && !/\byou\b/i.test(l.split(/[.:]/)[0])) T.tips.push(l);
    else if (BAD.test(l) && !GOOD_OVERRIDE.test(l)) T.mistakes.push(l);
    else T.well.push(l);
  }
  // focus areas and tips
  const text = T.mistakes.join(" ");
  const foci = FOCUS.filter(([re]) => re.test(text)).slice(0, 2);
  foci.forEach(([, name, tips]) => { T.work.push(name); T.tips.push(pick(tips)); });
  if (!T.mistakes.length && r.score != null && r.score < 90) T.work.push("Consistency: play it three times in a row at this level.");
  // compare with previous attempt
  const m = r.metrics || {}, p = prev?.metrics || {};
  if (prev) {
    const d = (r.score ?? 0) - (prev.score ?? 0);
    if (r.score != null && prev.score != null) {
      if (d >= 3) T.improved.push(`Your score went up from ${prev.score} to ${r.score}.`);
      else if (d <= -5) T.improved.push(`Score ${r.score}, down from ${prev.score} last time. ${m.bpm && p.bpm && m.bpm > p.bpm ? "That's normal after a tempo increase." : "Off days are normal; consistency over a week is what counts."}`);
      else T.improved.push(`About the same as last time (${prev.score}). Holding steady is fine; the next jump usually comes after a few more sessions.`);
    }
    if (m.acc != null && p.acc != null && m.acc - p.acc > 0.05) T.improved.push(`Accuracy improved from ${Math.round(p.acc * 100)}% to ${Math.round(m.acc * 100)}%.`);
    if (m.sd != null && p.sd != null && p.sd - m.sd > 8) T.improved.push(`Your timing is tighter: ±${Math.round(p.sd)} ms → ±${Math.round(m.sd)} ms.`);
    if (m.cents != null && p.cents != null && p.cents - m.cents > 4) T.improved.push(`Pitch is more accurate: about ${Math.round(p.cents)} → ${Math.round(m.cents)} cents off on average.`);
    if (m.onPitch != null && p.onPitch != null && m.onPitch - p.onPitch > 0.05) T.improved.push(`Time on pitch rose from ${Math.round(p.onPitch * 100)}% to ${Math.round(m.onPitch * 100)}%.`);
    if (m.dur != null && p.dur != null && m.dur - p.dur > 1) T.improved.push(`You held the note ${(m.dur - p.dur).toFixed(1)} seconds longer than last time.`);
    if (m.clean != null && p.clean != null && m.clean > p.clean) T.improved.push(`More chords rang clean than last time.`);
    if (m.span != null && p.span != null && m.span > p.span) T.improved.push(`Your range grew by ${m.span - p.span} semitone${m.span - p.span > 1 ? "s" : ""}.`);
    if (m.drift != null && p.drift != null && p.drift - m.drift > 1) T.improved.push(`Your tempo held steadier without the click than last time.`);
    if (m.bpm && p.bpm && m.bpm > p.bpm) T.improved.push(`You're now playing at ${m.bpm} bpm, up from ${p.bpm}.`);
  } else if (r.score != null) T.improved.push("First attempt recorded. Next time I'll compare against today.");
  // verdict
  const s = r.score;
  T.verdict = s == null ? "Logged. Here's what I noticed." :
    s >= 95 ? pick(["Outstanding. That's a performance-ready run.", "Superb control. That's exactly what I want to hear."]) :
    s >= 90 ? pick(["Excellent work. That's mastery level for this exercise.", "Very well played. You've mastered this one."]) :
    s >= 80 ? pick(["Very good. You're close to mastering this; just a couple of details left.", "Strong run. The foundation is solid; now we polish."]) :
    s >= 65 ? pick(["Solid progress. The shape is there; let's clean up the details below.", "Good effort. A few focused repetitions will lift this quickly."]) :
    s >= 50 ? pick(["A decent start. Let's slow down and fix the main issue first.", "You've got the idea; now we build accuracy."]) :
    "This one is still new, and that's completely fine. We'll break it into smaller pieces.";
  if (r.score != null && isScored(id)) T.next.push(r.score >= PASS ? `Mastered (${PASS}+). This counts toward finishing the unit.` : `Aim for ${PASS} to master this; your best so far is ${Math.max(r.score, bestScore(id) ?? 0)}.`);
  if (!T.tips.length) T.tips.push(pick(["Short, focused practice beats long, tired practice. Stop while it still feels good.", "Play it once more slowly and perfectly before you finish. The last repetition is what your hands remember."]));
  return T;
}

function reportText(list) {
  const part = (h, a) => a?.length ? `${h}:\n${a.map(l => "- " + l).join("\n")}\n` : "";
  return "Music Studio report\n" + list.filter(Boolean).map(s => `\n${new Date(s.date).toLocaleString()} · ${ROOMS[s.room].name} · ${s.title}${s.score != null ? ` · ${s.score}/100` : ""}\n` + (s.notes ? `${s.notes.verdict} ${(s.notes.facts || []).join(" ")}\n` + part("Improved", s.notes.improved) + part("Mistakes", s.notes.mistakes) + part("Went well", s.notes.well) + part("Work on", s.notes.work) + part("Tips", s.notes.tips) + part("Next", s.notes.next) : (s.lines || [s.summary]).map(l => "- " + l).join("\n"))).join("\n");
}

function historyView() {
  const all = sessions().slice().reverse();
  const week = sessions().filter(s => Date.now() - s.date < 7 * 864e5);
  const mins = r => week.filter(s => s.room === r).length;
  view.innerHTML = `<header class="top"><a class="back" href="#">‹ Home</a></header>
  <h2>Progress</h2>
  <div class="bars">${Object.entries(ROOMS).map(([k, r]) => { const n = mins(k), mx = Math.max(1, ...Object.keys(ROOMS).map(mins)); return `<div class="bar"><span>${r.name}</span><i style="width:${n / mx * 100}%;background:${r.color}"></i><b>${n}</b></div>`; }).join("")}</div>
  <p class="muted small">Exercises completed in the last 7 days.</p>
  <div class="row"><button class="ghost" id="copyw">Copy this week's report for Claude</button></div>
  <div class="row"><button class="ghost" id="xcopy">Copy transfer code</button><button class="ghost" id="xpaste">Paste transfer code</button></div>
  <p class="muted small">Moves your units, scores and tempos to another app or device. Pasting merges; nothing is lost.</p>
  <ul class="hist">${all.slice(0, 60).map(s => `<li><span class="dot" style="background:${ROOMS[s.room].color}"></span><div><b>${esc(s.title)}</b><small>${new Date(s.date).toLocaleDateString()} · ${esc(s.summary || "")}</small></div>${s.score != null ? `<span class="score sm">${s.score}</span>` : ""}</li>`).join("") || "<li class='muted'>No lessons yet. Your first one is waiting on the home screen.</li>"}</ul>`;
  $("#copyw").onclick = async () => { try { await navigator.clipboard.writeText(reportText(week)); $("#copyw").textContent = "Copied ✓"; } catch { } };
  $("#xcopy").onclick = copyTransfer; $("#xpaste").onclick = pasteTransfer;
}

// ---------------- hub, Life Quest summary, transfer ----------------
function hubBar() { return ON_NETLIFY ? "" : `<nav class="hub" aria-label="Apps"><a href="../quest/">⚜ Quest</a><a href="../study/">📚 Study</a><a href="../">💪 The 8</a></nav>`; }
function lqToday() {
  if (ON_NETLIFY) return "";
  const day = new Date().toDateString();
  const secs = sessions().filter(s => s.play && new Date(s.date).toDateString() === day).reduce((t, s) => t + (s.play.heard || 0), 0), m = Math.floor(secs / 60);
  return `<section class="lqcard"><div><b>⚜ Life Quest</b><span class="muted small">${m} of 15 min heard today${m >= 15 ? " · 🎶 Serene: +10% DEX & INT XP for 24 h" : " · reach 15 for the 🎶 Serene buff"}</span></div><div class="meter15"><i style="width:${Math.min(100, m / 15 * 100)}%"></i></div></section>`;
}
function transferData() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("studio.")) o[k] = localStorage.getItem(k); } return o; }
async function copyTransfer() {
  const code = "MS1." + btoa(unescape(encodeURIComponent(JSON.stringify(transferData()))));
  try { await navigator.clipboard.writeText(code); alertish("Transfer code copied ✓"); } catch { prompt("Copy this transfer code:", code); }
}
async function pasteTransfer() {
  let code = ""; try { code = await navigator.clipboard.readText(); } catch { }
  if (!code.startsWith("MS1.")) code = prompt("Paste the transfer code:") || "";
  if (!code.startsWith("MS1.")) return alertish("That isn't a Music Studio transfer code");
  let o; try { o = JSON.parse(decodeURIComponent(escape(atob(code.slice(4).trim())))); } catch { return alertish("The code looks damaged. Copy it again."); }
  const J = k => { try { return JSON.parse(o[k]); } catch { return null; } };
  const mine = sessions(), seen = new Set(mine.map(s => s.date + s.ex));
  const merged = mine.concat((J("studio.sessions") || []).filter(s => !seen.has(s.date + s.ex))).sort((x, y) => x.date - y.date).slice(-300);
  store.set("sessions", merged);
  const ud = unitDone(); for (const [u, m] of Object.entries(J("studio.unitsDone") || {})) for (const [r, t] of Object.entries(m)) { ud[u] = ud[u] || {}; ud[u][r] = ud[u][r] || t; } store.set("unitsDone", ud);
  for (const [k, v] of Object.entries(o)) if (!["studio.sessions", "studio.unitsDone"].includes(k) && localStorage.getItem(k) == null) localStorage.setItem(k, v);
  alertish("Progress merged ✓"); route();
}
function alertish(t) { const s = document.createElement("div"); s.className = "toast"; s.textContent = t; document.body.appendChild(s); setTimeout(() => s.remove(), 2600); }

const ICONS = {
  piano: `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 5v9M12 5v9M17 5v9" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 5h3v6h-3zM10.5 5h3v6h-3zM15.5 5h3v6h-3z" fill="currentColor"/></svg>`,
  voice: `<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  uke: `<svg viewBox="0 0 24 24"><circle cx="8" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="16" r="1.6" fill="currentColor"/><path d="M11.5 12.5 20 4M18 3l3 3" stroke="currentColor" stroke-width="1.8"/></svg>`,
  drums: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="8" ry="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 13v4.5c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2V13" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 3l4 8M17 3l-4 8" stroke="currentColor" stroke-width="1.8"/></svg>`,
  guitar: `<svg viewBox="0 0 24 24"><path d="M9.5 12.5c-2-.3-4.5.6-5.4 2.6-1 2.3.3 4.7 2.6 5.5 2.4.8 4.7-.3 5.4-2.4.5-1.3 1.5-2 2.8-2.3l-1.4-1.4c-.5-1-1.6-1.8-4-2z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 13l8-8M18.5 3.5l2 2" stroke="currentColor" stroke-width="1.8"/><circle cx="8.5" cy="16.5" r="1.3" fill="currentColor"/></svg>`,
  violin: `<svg viewBox="0 0 24 24"><path d="M9 21c-3 0-4-2-3-4l1-1-1-2c-1-2 0-4 2-5l1-1 5-5 2 2-5 5 1 1c1 2 1 4-1 5l-1 0 1 1c1 2-1 4-2 4z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 9l12 12" stroke="currentColor" stroke-width="1.2"/></svg>`
};

route();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });
new MutationObserver(() => { for (const c of document.querySelectorAll(".stack td:not([data-l])")) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest("table").rows[0].cells[i]?.textContent || ""; } }).observe(document, { childList: true, subtree: true });
