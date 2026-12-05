// Teaching pictures: accurate, labelled SVG diagrams. All colours follow the page theme.
import { CHORDSETS } from "./rooms.js";
const SKIN = "#e8c2a0", SKIN_D = "#b98a68", CLOTH = "#4f7396", WOOD = "#b7793e", WOOD_D = "#7a4b22";
const NN = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const nn = m => NN[((m % 12) + 12) % 12];
const svg = (w, h, body, label) => `<svg class="pic" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 12}" text-anchor="${o.anchor || "middle"}" fill="${o.color || "currentColor"}" font-weight="${o.bold ? 700 : 500}">${s}</text>`;
const arrow = (x1, y1, x2, y2, c = "var(--accent)") => { const a = Math.atan2(y2 - y1, x2 - x1), h = 7;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2"/><path d="M${x2} ${y2} L${x2 - h * Math.cos(a - .45)} ${y2 - h * Math.sin(a - .45)} L${x2 - h * Math.cos(a + .45)} ${y2 - h * Math.sin(a + .45)}Z" fill="${c}"/>`; };
const limb = (pts, w = 11, c = SKIN) => `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const head = (x, y, r = 14) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1.5"/>`;
const callout = (x, y, tx, ty, s, anchor = "start", W = 320) => {
  const w = s.length * 6.3; let lx = tx + (anchor === "start" ? 4 : -4);
  if (anchor === "start" && lx + w > W - 3) lx = W - 3 - w; if (anchor === "end" && lx - w < 3) lx = 3 + w;
  return `<line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y}" r="3" fill="var(--accent)"/><rect x="${anchor === "start" ? lx - 2 : lx - w - 2}" y="${ty - 8}" width="${w + 4}" height="15" rx="4" fill="var(--card)" opacity=".85"/>${T(lx, ty + 4, s, { anchor, color: "var(--accent)", bold: true, size: 11 })}`; };

// ---------- posture figures ----------
const FIG = {
  "piano-sit": () => svg(320, 200, `
    <rect x="40" y="128" width="80" height="10" rx="3" fill="${WOOD}"/><line x1="48" y1="138" x2="48" y2="180" stroke="${WOOD_D}" stroke-width="5"/><line x1="112" y1="138" x2="112" y2="180" stroke="${WOOD_D}" stroke-width="5"/>
    <rect x="175" y="96" width="120" height="12" rx="2" fill="currentColor" opacity=".85"/><rect x="178" y="92" width="114" height="5" fill="#fff" stroke="currentColor"/>
    <line x1="190" y1="108" x2="190" y2="180" stroke="currentColor" stroke-width="3"/><line x1="280" y1="108" x2="280" y2="180" stroke="currentColor" stroke-width="3"/>
    ${limb([[82, 124], [140, 126], [146, 176]], 13, CLOTH)}${limb([[146, 176], [162, 178]], 7, "#333")}
    ${limb([[80, 66], [82, 124]], 22, CLOTH)}${head(80, 44)}
    ${limb([[84, 72], [112, 102], [182, 98]], 9)}<circle cx="184" cy="97" r="5" fill="${SKIN}"/>
    <line x1="112" y1="88" x2="186" y2="84" stroke="var(--accent)" stroke-dasharray="4 3"/>
    ${T(150, 78, "forearms level with keys", { color: "var(--accent)", bold: true, size: 11 })}
    ${callout(80, 98, 6, 18, "sit tall", "start")}${callout(140, 126, 150, 150, "feet flat", "start")}`, "Sitting at the keyboard"),
  "drums-sit": () => svg(320, 200, `
    <ellipse cx="80" cy="132" rx="34" ry="8" fill="#555"/><line x1="80" y1="138" x2="80" y2="182" stroke="#555" stroke-width="5"/><line x1="60" y1="182" x2="100" y2="182" stroke="#555" stroke-width="4"/>
    ${limb([[82, 126], [142, 136], [150, 178]], 13, CLOTH)}<rect x="146" y="176" width="34" height="6" rx="2" fill="#444"/>
    <circle cx="208" cy="150" r="30" fill="none" stroke="currentColor" stroke-width="4"/>${T(208, 154, "kick", { size: 11 })}
    <ellipse cx="190" cy="104" rx="30" ry="8" fill="#ddd" stroke="currentColor" stroke-width="2"/><rect x="160" y="104" width="60" height="16" fill="#ccc" stroke="currentColor"/>${T(190, 92, "snare", { size: 11 })}
    <ellipse cx="262" cy="70" rx="30" ry="5" fill="#e8c547" stroke="#a88a20"/><line x1="262" y1="72" x2="262" y2="180" stroke="#888" stroke-width="3"/>${T(262, 60, "hi-hat")}
    ${limb([[80, 70], [82, 126]], 22, CLOTH)}${head(80, 48)}
    ${limb([[84, 76], [116, 104], [150, 98]], 9)}<line x1="150" y1="98" x2="196" y2="98" stroke="${WOOD}" stroke-width="5" stroke-linecap="round"/>
    ${callout(112, 132, 150, 188, "thighs slope slightly down", "start")}${callout(82, 90, 8, 22, "sit tall, relaxed", "start")}`, "Sitting at the drum kit"),
  "guitar-sit": () => svg(320, 200, `
    <rect x="96" y="150" width="88" height="10" rx="3" fill="${WOOD}"/>
    ${limb([[140, 64], [140, 128]], 40, CLOTH)}${head(140, 38)}
    ${limb([[124, 136], [110, 182]], 14, "#3c4f63")}${limb([[156, 136], [172, 182]], 14, "#3c4f63")}
    <g transform="rotate(-14 150 120)"><ellipse cx="150" cy="128" rx="34" ry="27" fill="${WOOD}" stroke="${WOOD_D}" stroke-width="2"/><ellipse cx="190" cy="124" rx="24" ry="20" fill="${WOOD}" stroke="${WOOD_D}" stroke-width="2"/>
    <circle cx="176" cy="125" r="9" fill="#3a2410"/><rect x="206" y="120" width="88" height="9" fill="${WOOD_D}"/><rect x="290" y="116" width="18" height="17" rx="3" fill="${WOOD_D}"/></g>
    ${limb([[124, 72], [118, 104], [150, 122]], 9)}${limb([[158, 70], [214, 84], [262, 92]], 9)}
    ${callout(176, 118, 222, 160, "strum over the sound hole", "start")}${callout(266, 92, 262, 40, "thumb behind the neck", "end")}${callout(140, 140, 30, 116, "waist on right thigh", "start")}`, "Holding the guitar"),
  "uke-hold": () => svg(320, 200, `
    ${limb([[140, 64], [140, 150]], 40, CLOTH)}${head(140, 38)}${limb([[126, 158], [122, 194]], 14, "#3c4f63")}${limb([[154, 158], [158, 194]], 14, "#3c4f63")}
    <g transform="rotate(-15 150 104)"><ellipse cx="146" cy="108" rx="20" ry="16" fill="#d89a4a" stroke="${WOOD_D}" stroke-width="2"/><ellipse cx="170" cy="105" rx="15" ry="12" fill="#d89a4a" stroke="${WOOD_D}" stroke-width="2"/>
    <circle cx="160" cy="106" r="5" fill="#3a2410"/><rect x="182" y="102" width="62" height="7" fill="${WOOD_D}"/><rect x="242" y="99" width="14" height="13" rx="3" fill="${WOOD_D}"/></g>
    ${limb([[124, 72], [116, 98], [156, 104]], 9)}${limb([[158, 70], [200, 82], [228, 74]], 9)}
    <path d="M196 56 A60 60 0 0 1 252 72" fill="none" stroke="var(--accent)" stroke-dasharray="3 3"/>${T(314, 56, "neck up ~15°", { color: "var(--accent)", bold: true, size: 11, anchor: "end" })}
    ${callout(116, 100, 8, 186, "right forearm holds it to the chest", "start")}${callout(170, 110, 314, 140, "strum where neck meets body", "end")}`, "Holding the ukulele"),
  "violin-hold": () => svg(320, 200, `
    ${limb([[140, 72], [140, 152]], 40, CLOTH)}${head(132, 44)}${limb([[126, 160], [120, 196]], 14, "#3c4f63")}${limb([[154, 160], [160, 196]], 14, "#3c4f63")}
    <g transform="rotate(8 150 70)"><path d="M148 60 q10-12 26-4 q8 8 14 2 q16-4 20 10 q-4 14-20 10 q-6-6-14 2 q-16 8-26-4z" fill="#9b4f1e" stroke="#5a2c0e" stroke-width="2"/>
    <rect x="206" y="64" width="78" height="7" fill="#2a1a0e"/><circle cx="290" cy="67" r="7" fill="#5a2c0e"/></g>
    <line x1="96" y1="120" x2="230" y2="44" stroke="${WOOD_D}" stroke-width="3"/><line x1="98" y1="124" x2="232" y2="48" stroke="#eee" stroke-width="1.5"/>
    ${limb([[122, 80], [104, 112], [100, 120]], 9)}${limb([[160, 78], [220, 96], [258, 80]], 9)}
    ${callout(150, 62, 60, 18, "jaw on the chin rest", "end")}${callout(256, 80, 296, 120, "fingers drop from above", "end")}${callout(100, 120, 20, 168, "bent thumb, curved pinky", "start")}`, "Holding the violin and bow"),
  "voice-stand": () => svg(320, 200, `
    ${limb([[160, 66], [160, 132]], 44, CLOTH)}${head(160, 40, 16)}
    ${limb([[148, 138], [136, 194]], 14, "#3c4f63")}${limb([[172, 138], [184, 194]], 14, "#3c4f63")}
    ${limb([[140, 72], [130, 120], [136, 150]], 9)}${limb([[180, 72], [190, 120], [184, 150]], 9)}
    <ellipse cx="160" cy="118" rx="18" ry="12" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/>
    ${arrow(178, 118, 206, 118)}${arrow(142, 118, 114, 118)}
    ${callout(160, 40, 230, 30, "chin level, jaw loose", "start")}${callout(178, 70, 236, 70, "shoulders down", "start")}${callout(205, 118, 244, 116, "belly moves out", "start")}${callout(136, 194, 60, 182, "feet hip-width, knees soft", "end")}`, "Singer's posture"),
};

// ---------- hands ----------
function handTop(kind) {
  const strings = kind === "strings";
  const one = (x, y, r, n, w, h) => `<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1.5"/><circle cx="${x}" cy="${y + 10}" r="9.5" fill="var(--accent)"/>${T(x, y + 14, n, { color: "#fff", bold: true, size: 12 })}`;
  const H = (cx, right) => {
    const xs = right ? [-36, -12, 12, 36] : [36, 12, -12, -36]; const L = [72, 82, 76, 58];
    const nums = strings ? ["1", "2", "3", "4"] : ["2", "3", "4", "5"], thumb = strings ? "T" : "1";
    let s = `<rect x="${cx - 48}" y="96" width="96" height="76" rx="30" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1.5"/>`;
    xs.forEach((dx, i) => s += one(cx + dx, 104 - L[i], 0, nums[i], 22, L[i] + 12));
    const tx = cx + (right ? -58 : 58);
    s += `<rect x="${tx - 12}" y="104" width="24" height="56" rx="12" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1.5" transform="rotate(${right ? 28 : -28} ${tx} 140)"/>`;
    s += `<circle cx="${tx + (right ? -6 : 6)}" cy="114" r="9.5" fill="${strings ? "#888" : "var(--accent)"}"/>${T(tx + (right ? -6 : 6), 118, thumb, { color: "#fff", bold: true })}`;
    return s + T(cx, 192, right ? "right hand" : "left hand", { size: 11 });
  };
  return svg(340, 200, H(80, false) + H(260, true), strings ? "Finger numbers for guitar, ukulele and violin" : "Piano finger numbers");
}
const FINGER_COMPARE = () => `<div class="pic2">${handTop("piano")}${handTop("strings")}</div><p class="cap">Left: piano (thumb = 1). Right: guitar, ukulele, violin (index = 1, thumb = T).</p>`;

// ---------- small technique diagrams ----------
const TECH = {
  curved: () => svg(320, 170, `<rect x="40" y="120" width="250" height="26" fill="#fff" stroke="currentColor"/><rect x="40" y="146" width="250" height="6" fill="currentColor" opacity=".3"/>
    ${limb([[30, 58], [130, 40], [190, 62], [212, 100], [214, 122]], 26)}
    <circle cx="145" cy="92" r="34" fill="none" stroke="var(--accent)" stroke-dasharray="4 4"/>${T(145, 96, "small ball", { color: "var(--accent)", size: 11 })}
    ${callout(214, 120, 254, 92, "fingertip on the key", "start")}${callout(130, 40, 168, 18, "knuckles arched", "start")}`, "Curved finger"),
  breath: () => svg(320, 180, `<path d="M120 20 q40-10 80 0 l10 60 q8 40-10 80 h-80 q-18-40-10-80z" fill="${CLOTH}" opacity=".35" stroke="currentColor"/>
    <ellipse cx="160" cy="118" rx="34" ry="22" fill="none" stroke="var(--accent)" stroke-width="2.5"/>${arrow(194, 118, 226, 118)}${arrow(126, 118, 94, 118)}
    ${T(160, 122, "belly", { bold: true })}${T(160, 60, "shoulders stay still", { size: 11 })}
    <g font-size="12">${T(262, 40, "in 4", { bold: true, color: "var(--accent)" })}${T(262, 64, "hold 4", { bold: true })}${T(262, 88, "out 8 on 'sss'", { bold: true, color: "var(--accent)" })}</g>`, "Belly breathing"),
  stick: () => svg(320, 170, `<line x1="30" y1="120" x2="290" y2="60" stroke="${WOOD}" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="110" cy="102" rx="30" ry="20" fill="${SKIN}" stroke="${SKIN_D}"/><circle cx="118" cy="99" r="6" fill="var(--accent)"/>
    ${callout(118, 99, 150, 140, "fulcrum: thumb + index, ⅓ up the stick", "start")}
    <path d="M250 70 q10-40 40-36" fill="none" stroke="var(--accent)" stroke-width="2"/>${arrow(286, 34, 290, 34)}${T(262, 22, "let it rebound", { color: "var(--accent)", bold: true, size: 11 })}`, "Matched grip"),
  bow: () => svg(320, 170, `<line x1="20" y1="80" x2="300" y2="80" stroke="${WOOD_D}" stroke-width="5"/><line x1="40" y1="92" x2="300" y2="86" stroke="#eee" stroke-width="3"/><rect x="40" y="76" width="34" height="18" rx="3" fill="#222"/>
    <circle cx="70" cy="96" r="7" fill="var(--accent)"/><circle cx="84" cy="72" r="6" fill="${SKIN_D}"/><circle cx="98" cy="70" r="6" fill="${SKIN_D}"/><circle cx="112" cy="72" r="6" fill="${SKIN_D}"/><circle cx="54" cy="72" r="6" fill="var(--accent)"/>
    ${callout(70, 96, 110, 140, "bent thumb under the stick, at the frog", "start")}${callout(54, 72, 30, 30, "curved pinky on top", "start")}${callout(98, 70, 160, 40, "fingers drape over", "start")}`, "Bow hold"),
  fret: () => svg(320, 160, `<rect x="20" y="60" width="280" height="50" fill="${WOOD_D}"/>${[90, 170, 250].map(x => `<rect x="${x}" y="60" width="4" height="50" fill="#ccc"/>`).join("")}
    ${[68, 80, 92, 104].map(y => `<line x1="20" y1="${y}" x2="300" y2="${y}" stroke="#ddd" stroke-width="1.5"/>`).join("")}
    <circle cx="156" cy="80" r="9" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="2"/>${limb([[156, 76], [150, 40], [120, 22]], 16)}
    ${callout(160, 80, 220, 140, "just behind the fret, on the fingertip", "start")}${callout(150, 40, 60, 30, "knuckle arched", "end")}`, "Fretting finger"),
  strum: () => svg(320, 140, [0, 1, 2, 3].map(i => `<g transform="translate(${50 + i * 70} 0)">${arrow(0, 20, 0, 90)}${T(0, 118, String(i + 1), { bold: true, size: 16 })}</g>`).join("") + T(160, 136, "down-strum on every beat", { size: 11 }), "Down strums"),
  siren: () => svg(320, 140, `<path d="M20 110 C80 110 110 20 160 20 S240 110 300 110" fill="none" stroke="var(--accent)" stroke-width="4"/>${T(40, 130, "low")}${T(160, 14, "high")}${T(280, 130, "low")}`, "Siren: smooth glide up and down"),
  hold: () => svg(320, 150, `<line x1="20" y1="45" x2="300" y2="45" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 4"/>
    <path d="M30 46 h260" stroke="var(--good, #1f9d55)" stroke-width="4"/>${T(160, 30, "steady: stays on the line", { size: 11, bold: true })}
    <line x1="20" y1="110" x2="300" y2="110" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 4"/>
    <path d="M30 110 ${Array.from({ length: 26 }, (_, i) => `L${30 + i * 10} ${110 + Math.sin(i * 1.3) * 9 + i * 0.5}`).join(" ")}" fill="none" stroke="var(--bad, #d9534f)" stroke-width="3"/>${T(160, 142, "wobbly and drooping: needs more breath support", { size: 11 })}`, "Steady versus wobbly long note"),
  match: () => svg(320, 140, `<line x1="20" y1="60" x2="300" y2="60" stroke="var(--accent)" stroke-width="10" opacity=".25"/><line x1="20" y1="60" x2="300" y2="60" stroke="var(--accent)" stroke-width="2"/>
    ${T(24, 52, "target note", { anchor: "start", size: 11, color: "var(--accent)" })}<path d="M30 96 Q70 92 100 66 T160 60 H300" fill="none" stroke="currentColor" stroke-width="3"/>
    ${T(40, 118, "slide in…", { anchor: "start", size: 11 })}${T(220, 84, "…then hold it on the line", { size: 11 })}`, "Pitch matching"),
  tuner: () => svg(320, 120, `<rect x="40" y="50" width="240" height="10" rx="5" fill="#ddd"/><rect x="156" y="40" width="8" height="30" rx="3" fill="#1f9d55"/><rect x="96" y="44" width="6" height="22" rx="3" fill="#d9534f"/>
    ${T(99, 90, "flat: tighten", { size: 11 })}${T(160, 90, "in tune", { size: 11, bold: true })}${T(222, 90, "sharp: loosen", { size: 11 })}${T(160, 26, "pluck one string, watch the needle", { size: 11 })}`, "How the tuner works"),
};

// ---------- instrument maps ----------
function keyboard(lo, hi, marks = {}, title = "") {
  const whites = []; for (let m = lo; m <= hi; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) whites.push(m);
  const W = 300 / whites.length, X = {}; let s = "";
  whites.forEach((m, i) => { X[m] = 10 + i * W; const mk = marks[m]; s += `<rect x="${X[m]}" y="20" width="${W}" height="100" fill="${mk ? "var(--accent)" : "#fff"}" fill-opacity="${mk ? .25 : 1}" stroke="#666"/>`;
    if (m % 12 === 0) s += T(X[m] + W / 2, 114, "C" + (m / 12 - 1), { size: 9 }); });
  for (let m = lo; m <= hi; m++) if (![0, 2, 4, 5, 7, 9, 11].includes(m % 12) && X[m - 1] !== undefined) { const x = X[m - 1] + W * 0.7; s += `<rect x="${x}" y="20" width="${W * 0.6}" height="60" fill="${marks[m] ? "var(--accent)" : "#222"}"/>`; X[m] = x - W * 0.2; }
  Object.entries(marks).forEach(([m, lab]) => { const x = X[m] + W / 2; s += `<circle cx="${x}" cy="${[0, 2, 4, 5, 7, 9, 11].includes(m % 12) ? 96 : 66}" r="9" fill="var(--accent)"/>${T(x, ([0, 2, 4, 5, 7, 9, 11].includes(m % 12) ? 100 : 70), lab, { color: "#fff", bold: true, size: 10 })}`; });
  return svg(320, 140, s + (title ? T(160, 136, title, { size: 11 }) : ""), "Keyboard map");
}
function fingerboard(strings, notes, { frets = 5, fretless = false, title = "" } = {}) {
  const n = strings.length, gap = 120 / (n - 1), x0 = 50, fw = 250 / frets;
  let s = `<rect x="${x0}" y="20" width="250" height="${120 + 10}" fill="${fretless ? "#2a1a0e" : WOOD}" opacity="${fretless ? .9 : .5}"/><rect x="${x0 - 4}" y="20" width="5" height="130" fill="#eee"/>`;
  if (!fretless) for (let f = 1; f <= frets; f++) s += `<line x1="${x0 + f * fw}" y1="20" x2="${x0 + f * fw}" y2="150" stroke="#ccc" stroke-width="2"/>${T(x0 + (f - .5) * fw, 14, f, { size: 9 })}`;
  strings.forEach((st, i) => { const y = 25 + i * gap; s += `<line x1="${x0}" y1="${y}" x2="300" y2="${y}" stroke="#e6e6e6" stroke-width="${1 + (fretless ? i : n - i) * 0.3}"/>${T(x0 - 14, y + 4, st.n, { bold: true })}`; });
  notes.forEach(({ s: si, f, lab }) => { const y = 25 + si * gap, x = f === 0 ? x0 - 30 : fretless ? x0 + f * 32 : x0 + (f - .5) * fw;
    s += f === 0 ? `<circle cx="${x0 - 32}" cy="${y}" r="9" fill="none" stroke="var(--accent)" stroke-width="2"/>${T(x0 - 32, y + 4, lab, { size: 9, bold: true, color: "var(--accent)" })}` : `<circle cx="${x}" cy="${y}" r="10" fill="var(--accent)"/>${T(x, y + 4, lab, { color: "#fff", bold: true, size: 10 })}`; });
  return svg(320, 170, s + (title ? T(175, 166, title, { size: 11 }) : ""), "Fingerboard map");
}
function chordRow(names, set = "uke") {
  const S = CHORDSETS[set], n = S.strings.length, gap = n > 4 ? 12 : 16, cw = gap * (n - 1) + 24;
  const per = Math.min(names.length, 4), W = per * (cw + 16) + 10;
  let s = "";
  [...new Set(names)].slice(0, 4).forEach((name, k) => {
    const C = S.chords[name], ox = 14 + k * (cw + 16);
    s += T(ox + cw / 2 - 6, 14, name, { bold: true, size: 14 }) + `<rect x="${ox}" y="22" width="${gap * (n - 1)}" height="3" fill="currentColor"/>`;
    for (let f = 0; f <= 4; f++) s += `<line x1="${ox}" y1="${24 + f * 20}" x2="${ox + gap * (n - 1)}" y2="${24 + f * 20}" stroke="currentColor" stroke-opacity=".5"/>`;
    for (let i = 0; i < n; i++) s += `<line x1="${ox + i * gap}" y1="24" x2="${ox + i * gap}" y2="104" stroke="currentColor"/>`;
    C.frets.forEach((f, i) => { const x = ox + i * gap; s += f > 0 ? `<circle cx="${x}" cy="${24 + (f - .5) * 20}" r="${n > 4 ? 5.5 : 7}" fill="var(--accent)"/>${T(x, 24 + (f - .5) * 20 + 3.5, C.fingers[i], { size: 8.5, color: "#fff", bold: true })}` : f === 0 ? `<circle cx="${x}" cy="17" r="3" fill="none" stroke="currentColor"/>` : T(x, 20, "×", { size: 10 }); });
  });
  return svg(W, 120, s, "Chord charts");
}
function kitMap() {
  return svg(320, 190, `<circle cx="160" cy="150" r="30" fill="none" stroke="currentColor" stroke-width="3"/>${T(160, 154, "kick")}${T(206, 160, "right foot", { size: 10, color: "var(--accent)", anchor: "start" })}
    <circle cx="160" cy="96" r="22" fill="#ddd" stroke="currentColor" stroke-width="2"/>${T(160, 100, "snare")}${T(160, 128, "between knees", { size: 9 })}
    <circle cx="96" cy="100" r="22" fill="#e8c547" stroke="#a88a20" stroke-width="2"/>${T(96, 104, "hi-hat")}${T(60, 140, "left foot pedal", { size: 10, color: "var(--accent)" })}
    <circle cx="130" cy="50" r="16" fill="none" stroke="currentColor" stroke-width="2"/>${T(130, 54, "tom", { size: 10 })}<circle cx="190" cy="50" r="16" fill="none" stroke="currentColor" stroke-width="2"/>${T(190, 54, "tom", { size: 10 })}
    <circle cx="236" cy="110" r="22" fill="none" stroke="currentColor" stroke-width="2"/>${T(236, 114, "floor tom", { size: 9 })}
    <circle cx="70" cy="40" r="22" fill="#e8c547" opacity=".7"/>${T(70, 44, "crash", { size: 10 })}<circle cx="260" cy="44" r="26" fill="#e8c547" opacity=".7"/>${T(260, 48, "ride", { size: 10 })}
    <rect x="148" y="176" width="24" height="0"/>${T(300, 180, "top view", { size: 9, anchor: "end" })}`, "Drum kit layout");
}
function grooveGrid(bars) {
  const ev = bars[0], cols = 8, cw = 34; let s = "";
  ["H", "S", "K"].forEach((p, r) => { s += T(16, 40 + r * 30, p === "H" ? "hat" : p === "S" ? "snare" : "kick", { size: 10, anchor: "start" }); });
  for (let c = 0; c < cols; c++) { const x = 60 + c * cw; s += T(x + cw / 2, 16, c % 2 ? "&" : String(c / 2 + 1), { bold: c % 2 === 0, size: 11 });
    ["H", "S", "K"].forEach((p, r) => { const on = ev.some(([pos, parts]) => pos * 2 === c && parts.includes(p)); s += `<rect x="${x + 3}" y="${26 + r * 30}" width="${cw - 6}" height="22" rx="5" fill="${on ? (p === "H" ? "#d08a1e" : p === "S" ? "#c0504d" : "#2f6fb0") : "none"}" stroke="currentColor" stroke-opacity=".3"/>`; }); }
  return svg(340, 120, s, "One bar of the groove");
}
function rhythmPic() {
  const note = (x, y, k) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="6.5" transform="rotate(-20 ${x} ${y})" fill="${k === "q" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.5"/>${k !== "w" ? `<line x1="${x + 8}" y1="${y}" x2="${x + 8}" y2="${y - 34}" stroke="currentColor" stroke-width="2.5"/>` : ""}`;
  const row = (y, k, n, lab) => { let s = T(20, y + 4, lab, { anchor: "start", size: 11, bold: true }); for (let i = 0; i < n; i++) { const span = 4 / n, x = 120 + i * span * 46; s += note(x, y, k) + `<rect x="${x - 12}" y="${y + 12}" width="${span * 46 - 6}" height="6" rx="3" fill="var(--accent)" opacity=".5"/>`; } return s; };
  let s = row(42, "q", 4, "quarter = 1") + row(92, "h", 2, "half = 2") + row(142, "w", 1, "whole = 4");
  [0, 1, 2, 3].forEach(i => s += T(124 + i * 46, 176, i + 1, { bold: true, size: 13 }));
  return svg(320, 186, s, "Note lengths");
}
function staircase() {
  const L = ["do", "re", "mi", "fa", "sol"], up = [0, 2, 4, 5, 7]; let s = "";
  [0, 1, 2, 3, 4, 3, 2, 1, 0].forEach((d, i) => { const x = 20 + i * 32, y = 140 - up[d] * 14; s += `<rect x="${x}" y="${y}" width="28" height="10" rx="4" fill="var(--accent)" opacity="${.45 + d * .12}"/>${T(x + 14, y - 5, L[d], { size: 11, bold: true })}`; });
  return svg(320, 160, s + T(160, 158, "small step between mi and fa (a half step)", { size: 10 }), "Five-note scale");
}
function setupKit() {
  return svg(320, 150, `<g transform="translate(24 20)"><path d="M10 40 q10-14 26-6 q8 8 14 2 q16-4 20 10 q-4 14-20 10 q-6-6-14 2 q-16 8-26-4z" fill="#9b4f1e" transform="scale(1.4)"/></g>${T(70, 128, "4/4 violin", { size: 11 })}
    <line x1="120" y1="40" x2="220" y2="40" stroke="${WOOD_D}" stroke-width="4"/><rect x="120" y="36" width="16" height="10" fill="#222"/>${T(170, 64, "bow", { size: 11 })}
    <rect x="240" y="28" width="40" height="24" rx="6" fill="#d9a441"/>${T(260, 70, "rosin", { size: 11 })}
    <path d="M130 100 q40-24 80 0" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>${T(170, 128, "shoulder rest", { size: 11 })}
    <rect x="236" y="92" width="48" height="18" rx="4" fill="none" stroke="currentColor"/>${T(260, 128, "spare strings", { size: 11 })}`, "What you need for violin");
}

// ---------- public: picture for a guide step / exercise ----------
export const STEP_PIC = {
  p_warm: ["piano-sit", "curved", "fingers-piano", null],
  v_breath: ["voice-stand", "breath", "breath", null],
  u_hold: ["uke-hold", "fret", "strum", "strum"],
  g_hold: ["guitar-sit", "fret", "fingers-strings", "strum", null],
  d_setup: ["drums-sit", "kit", null, "stick", "stick"],
  vl_setup: ["setup", "setup", "setup", "bow"],
  vl_hold: ["violin-hold", "bow", "violin-hold", null]
};
export function pic(key) {
  if (!key) return "";
  if (FIG[key]) return FIG[key]();
  if (TECH[key]) return TECH[key]();
  if (key === "fingers-piano") return handTop("piano");
  if (key === "fingers-strings") return handTop("strings");
  if (key === "fingers-compare") return FINGER_COMPARE();
  if (key === "kit") return kitMap();
  if (key === "setup") return setupKit();
  return "";
}
const UKE = [{ n: "G" }, { n: "C" }, { n: "E" }, { n: "A" }], VL = [{ n: "E" }, { n: "A" }, { n: "D" }, { n: "G" }];
export function exercisePic(ex, id) {
  switch (ex.kind) {
    case "sequence": {
      if (ex.inst === "piano") { const marks = {}; ex.notes.forEach(([m], i) => { if (!(m in marks)) marks[m] = ex.labels[i]; }); return keyboard(ex.lo + 5, ex.hi - 5, marks, id === "p_rhythm" ? "middle C, right thumb" : "numbers = fingers") + (id === "p_rhythm" ? rhythmPic() : ""); }
      if (ex.inst === "pluck") { const si = { G: 0, C: 1, E: 2, A: 3 }; const seen = new Set(), notes = []; ex.labels.forEach(l => { if (!seen.has(l)) { seen.add(l); notes.push({ s: si[l[0]], f: +l.slice(1), lab: l }); } }); return fingerboard(UKE, notes, { frets: 4, title: "tab: string + fret (0 = open)" }); }
      const si = { E: 0, A: 1, D: 2, G: 3 }; const seen = new Set(), notes = [];
      ex.labels.forEach((l, i) => { const st = l.length > 1 ? l[0] : "A", f = l.length > 1 ? +l.slice(1) : +l; const key = st + f; if (!seen.has(key)) { seen.add(key); notes.push({ s: si[st], f, lab: f === 0 ? st : String(f) }); } });
      return fingerboard(VL, notes, { fretless: true, title: "violin: finger numbers on each string (no frets)" });
    }
    case "chord": return chordRow(ex.chords, ex.set);
    case "strum": return chordRow([ex.chord], ex.set) + TECH.strum();
    case "changes": return chordRow(ex.prog.slice(0, 4), ex.set);
    case "groove": return (id === "d_map" ? kitMap() : "") + grooveGrid(ex.bars);
    case "tuner": return TECH.tuner();
    case "match": return TECH.match();
    case "scale5": return staircase();
    case "sustain": return ex.bow ? TECH.bow() : TECH.hold();
    case "range": return TECH.siren();
    case "free": return id === "v_warm" ? TECH.siren() : id === "p_map" ? keyboard(48, 72, { 48: "C", 60: "C", 72: "C", 50: "D", 62: "D", 53: "F", 65: "F" }, "C left of the 2 black keys · D between them · F left of the 3") : id === "d_free" ? kitMap() : id === "p_free" ? keyboard(43, 72, { 48: "5", 50: "4", 52: "3", 53: "2", 55: "1", 60: "1", 62: "2", 64: "3", 65: "4", 67: "5" }, "left hand and right hand C positions") : id === "v_song" ? TECH.hold() : id === "g_free" ? chordRow(["Em", "C", "G", "D"], "guitar") : id === "u_free" ? chordRow(["C", "Am", "F", "G7"], "uke") : id === "vl_free" ? fingerboard(VL, [{ s: 1, f: 0, lab: "A" }, { s: 1, f: 1, lab: "1" }, { s: 1, f: 2, lab: "2" }, { s: 1, f: 3, lab: "3" }, { s: 2, f: 0, lab: "D" }, { s: 2, f: 1, lab: "1" }, { s: 2, f: 2, lab: "2" }, { s: 2, f: 3, lab: "3" }], { fretless: true, title: "D and A strings, fingers 1-2-3 (2 and 3 touching)" }) : "";
  }
  return "";
}
export const UNIT_PIC = [() => FINGER_COMPARE(), () => "", () => rhythmPic(), () => "", () => ""];
