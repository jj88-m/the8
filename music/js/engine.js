// Listening engine: microphone, pitch detection, chroma, note tracking, synth, metronome, recorder.
export const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const noteName = (m, oct = true) => NOTE_NAMES[((m % 12) + 12) % 12] + (oct ? Math.floor(m / 12) - 1 : "");
export const mtof = m => 440 * 2 ** ((m - 69) / 12);
export const ftom = f => 69 + 12 * Math.log2(f / 440);

let ctx = null, stream = null, src = null, an = null, fan = null, buf = null, fbuf = null, running = false;
const listeners = new Set();
export const audio = { get ctx() { return ctx; }, get stream() { return stream; } };

export function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export async function startMic() {
  getCtx();
  if (!stream) {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    src = ctx.createMediaStreamSource(stream);
    an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0;
    fan = ctx.createAnalyser(); fan.fftSize = 8192; fan.smoothingTimeConstant = 0.5;
    src.connect(an); src.connect(fan);
    buf = new Float32Array(an.fftSize); fbuf = new Float32Array(fan.frequencyBinCount);
  }
  if (!running) { running = true; loop(); }
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch { }
}
let wakeLock = null;
export function stopMic() {
  running = false;
  try { wakeLock?.release(); } catch { } wakeLock = null;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; src = null; }
}
export function onFrame(fn) { listeners.add(fn); return () => listeners.delete(fn); }

let wantChroma = false, wantBands = false;
export function setChroma(v) { wantChroma = v; }
export function setBands(v) { wantBands = v; if (fan) fan.smoothingTimeConstant = v ? 0 : 0.5; }
// energy (dB) in kick / snare / cymbal bands
export function computeBands(db, sr, size) {
  const hz = sr / size, e = [0, 0, 0], R = [[35, 140], [180, 1500], [5000, 14000]];
  R.forEach(([a, b], k) => { for (let i = Math.floor(a / hz); i < Math.min(db.length, b / hz); i++) e[k] += 10 ** (db[i] / 10); });
  return e.map(v => 10 * Math.log10(v + 1e-12));
}

function loop() {
  if (!running) return;
  an.getFloatTimeDomainData(buf);
  const t = ctx.currentTime - an.fftSize / ctx.sampleRate / 2 - 0.015;
  const p = detectPitch(buf, ctx.sampleRate);
  let chroma = null, bands = null;
  if (wantChroma || wantBands) fan.getFloatFrequencyData(fbuf);
  if (wantChroma) chroma = computeChroma(fbuf, ctx.sampleRate, fan.fftSize);
  if (wantBands) bands = computeBands(fbuf, ctx.sampleRate, fan.fftSize);
  const fr = { t, ...p, chroma, bands };
  for (const fn of listeners) { try { fn(fr); } catch (e) { console.error(e); } }
  requestAnimationFrame(loop);
}

// McLeod pitch method on a 2x-decimated buffer.
const dec = new Float32Array(1024), nsdf = new Float32Array(512);
export function detectPitch(b, sr0) {
  const n = b.length >> 1, sr = sr0 / 2;
  let rms = 0;
  for (let i = 0; i < n; i++) { const x = (b[2 * i] + b[2 * i + 1]) * 0.5; dec[i] = x; rms += x * x; }
  rms = Math.sqrt(rms / n);
  if (rms < 0.002) return { f: 0, clarity: 0, rms };
  const maxTau = Math.min(n >> 1, Math.floor(sr / 55));
  for (let tau = 0; tau < maxTau; tau++) {
    let acf = 0, m = 0;
    for (let i = 0, L = n - tau; i < L; i++) { const a = dec[i], c = dec[i + tau]; acf += a * c; m += a * a + c * c; }
    nsdf[tau] = m > 0 ? 2 * acf / m : 0;
  }
  // key maxima after first negative-going zero crossing
  let tau = 1; while (tau < maxTau && nsdf[tau] > 0) tau++;
  const peaks = []; let best = -1, bestV = 0;
  while (tau < maxTau) {
    while (tau < maxTau && nsdf[tau] <= 0) tau++;
    best = -1; bestV = 0;
    while (tau < maxTau && nsdf[tau] > 0) { if (nsdf[tau] > bestV) { bestV = nsdf[tau]; best = tau; } tau++; }
    if (best > 0) peaks.push(best);
  }
  if (!peaks.length) return { f: 0, clarity: 0, rms };
  let maxV = 0; for (const p of peaks) maxV = Math.max(maxV, nsdf[p]);
  const pick = peaks.find(p => nsdf[p] >= 0.88 * maxV);
  const a = nsdf[pick - 1], c = nsdf[pick], d = nsdf[pick + 1] ?? c;
  const den = a - 2 * c + d, shift = den ? 0.5 * (a - d) / den : 0;
  const f = sr / (pick + shift);
  if (f < 55 || f > 1600) return { f: 0, clarity: 0, rms };
  return { f, clarity: c, rms };
}

export function computeChroma(db, sr, size) {
  const ch = new Float32Array(12), hz = sr / size;
  for (let i = Math.floor(75 / hz); i < Math.min(db.length, 1400 / hz); i++) {
    const mag = 10 ** (db[i] / 20);
    if (db[i] < db[i - 1] || db[i] < db[i + 1]) continue; // peaks only
    const m = Math.round(ftom(i * hz));
    ch[((m % 12) + 12) % 12] += mag * mag;
  }
  let mx = 0; for (const v of ch) mx = Math.max(mx, v);
  if (mx > 0) for (let i = 0; i < 12; i++) ch[i] = Math.sqrt(ch[i] / mx);
  return ch;
}

// Turns frames into note events. Emits onNote(note) at onset; note.stats fill in until note.done.
export class NoteTracker {
  constructor({ onNote, minMidi = 36, maxMidi = 90, legato = true } = {}) {
    Object.assign(this, { onNote, minMidi, maxMidi, legato });
    this.hist = []; this.floor = 0.004; this.cur = null; this.pending = null; this.diff = 0; this.lastOnset = -1; this.quietSince = 0;
  }
  frame(fr) {
    const { t, f, clarity, rms } = fr;
    this.hist.push({ t, rms }); while (this.hist.length && this.hist[0].t < t - 0.2) this.hist.shift();
    if (!this.cur && !this.pending) this.floor = 0.97 * this.floor + 0.03 * Math.max(rms, 0.001);
    const thr = Math.max(this.floor * 2.5, 0.006);
    const recentMin = Math.min(...this.hist.map(h => h.rms));
    const midi = clarity > 0.8 && f ? ftom(f) : null;
    const okMidi = midi !== null && midi >= this.minMidi - 0.5 && midi <= this.maxMidi + 0.5;
    // energy onset
    this.minSince = Math.min(this.minSince ?? 1, rms);
    if (rms > thr && rms > recentMin * 1.7 && rms > this.minSince * 1.7 && t - this.lastOnset > 0.11) {
      this.end(t); this.pending = { t, pitches: [], rms: [] }; this.lastOnset = t; this.minSince = rms;
    }
    if (this.pending) {
      if (okMidi) this.pending.pitches.push(midi);
      this.pending.rms.push(rms);
      if (t - this.pending.t > 0.07 || this.pending.pitches.length >= 4) {
        const P = this.pending; this.pending = null;
        if (P.pitches.length >= 2) this.begin(P.t, median(P.pitches), Math.max(...P.rms));
      }
      return;
    }
    if (this.cur) {
      if (rms < thr * 0.6) { if (!this.quietSince) this.quietSince = t; if (t - this.quietSince > 0.06) this.end(t); return; }
      this.quietSince = 0;
      if (okMidi) {
        const dd = Math.abs(midi - this.cur.midi), oct = Math.abs(dd - 12) < 0.6 || Math.abs(dd - 24) < 0.6;
        if (oct) { }
        else if (dd > 0.6) {
          if (this.legato && ++this.diff >= 4) { const t0 = t - 0.05; this.end(t0); this.begin(t0, midi, rms); this.lastOnset = t0; }
        } else { this.diff = 0; this.cur._p.push(midi); this.cur.peak = Math.max(this.cur.peak, rms); }
      }
    } else if (this.legato && okMidi && rms > thr) {
      if (++this.diff >= 4) { this.begin(t - 0.05, midi, rms); this.lastOnset = t; }
    }
  }
  begin(t, m, rms) {
    this.diff = 0;
    const midi = Math.round(m);
    this.cur = { t, midi, peak: rms, _p: [m], done: false, cents: 0, dur: 0 };
    this.onNote?.(this.cur);
  }
  end(t) {
    const c = this.cur; if (!c) return;
    c.dur = t - c.t; const exact = median(c._p); c.cents = (exact - c.midi) * 100; c.exact = exact;
    c.wobble = std(c._p.slice(2).map(x => x * 100)); c.done = true; this.cur = null; this.quietSince = 0;
  }
}

export const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
export const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
export const std = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

// ---------- sound ----------
export function tone(midi, when = 0, dur = 0.6, kind = "piano", vol = 0.35) {
  const c = getCtx(), t0 = Math.max(c.currentTime + 0.01, when || 0), f = mtof(midi);
  const out = c.createGain(); out.connect(c.destination); out.gain.value = vol;
  const g = c.createGain(); g.connect(out);
  if (kind === "piano") {
    [1, 2, 3, 4].forEach((h, i) => {
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * h; og.gain.value = [1, 0.45, 0.2, 0.1][i];
      o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + dur + 0.8);
    });
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.8, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + Math.min(dur, 1.2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.5);
  } else if (kind === "pluck") {
    const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.frequency.value = f * 2; const g2 = c.createGain(); g2.gain.value = 0.3;
    o.connect(g); o2.connect(g2); g2.connect(g); o.start(t0); o2.start(t0); o.stop(t0 + dur + 1); o2.stop(t0 + dur + 1);
    g.gain.setValueAtTime(0.9, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.9);
  } else { // bow / voice guide
    const o = c.createOscillator(); o.type = kind === "bow" ? "sawtooth" : "triangle"; o.frequency.value = f;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = kind === "bow" ? f * 0.004 : 0;
    lfo.connect(lg); lg.connect(o.frequency);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = kind === "bow" ? 2600 : 1800;
    o.connect(lp); lp.connect(g); o.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.3); lfo.stop(t0 + dur + 0.3);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(kind === "bow" ? 0.35 : 0.6, t0 + 0.08);
    g.gain.setValueAtTime(kind === "bow" ? 0.35 : 0.6, t0 + dur); g.gain.linearRampToValueAtTime(0, t0 + dur + 0.2);
  }
  return t0;
}
export function click(when, accent = false, vol = 0.5) {
  const c = getCtx(), o = c.createOscillator(), g = c.createGain();
  o.frequency.value = accent ? 2400 : 1900; o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.035);
  o.start(when); o.stop(when + 0.05);
}
export function strum(midis, when, dur = 1.2) { midis.forEach((m, i) => tone(m, when + i * 0.025, dur, "pluck", 0.22)); }

// Schedules count-in + metronome. Returns {start: time of beat 1, stop()}
export function metronome(bpm, { countIn = 4, beats = 999, clickOn = true, perBar = 4, vol = 0.45 } = {}) {
  const c = getCtx(), beat = 60 / bpm, start = c.currentTime + 0.3 + countIn * beat;
  let stopped = false, i = -countIn, timer = null;
  const tick = () => {
    if (stopped) return;
    while (i < beats) {
      const tt = start + i * beat; if (tt > c.currentTime + 0.25) break;
      if (i < 0 || clickOn) click(tt, ((i % perBar) + perBar) % perBar === 0, i < 0 ? vol : vol * 0.6);
      i++;
    }
    timer = setTimeout(tick, 60);
  };
  tick();
  return { start, beat, stop() { stopped = true; clearTimeout(timer); } };
}

// ---------- recorder ----------
let rec = null, chunks = [];
export function startRecording() {
  if (!stream || !window.MediaRecorder) return false;
  chunks = [];
  const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find(m => MediaRecorder.isTypeSupported?.(m)) || "";
  try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); } catch { return false; }
  rec.ondataavailable = e => e.data.size && chunks.push(e.data); rec.start(500); return true;
}
export function stopRecording() {
  return new Promise(res => {
    if (!rec || rec.state === "inactive") return res(null);
    rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || "audio/mp4" })); rec.stop();
  });
}

// ---------- speech (pre-recorded Heart voice clips) ----------
let clip = null;
export function say(name) {
  try { clip?.pause(); clip = new Audio(`audio/${name}.mp3`); clip.play().catch(() => { }); } catch { }
}
export function hush() { try { clip?.pause(); } catch { } }
