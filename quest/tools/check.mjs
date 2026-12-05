// Automatic checks for Life Quest — run from the repo root: node quest/tools/check.mjs
import fs from 'fs';
import vm from 'vm';
const D = 'quest/';
let bad = 0; const fail = m => { bad++; console.log('✗ ' + m); }, ok = m => console.log('✓ ' + m);
for (const f of ['app.js', 'data.js', 'sw.js']) { try { new vm.Script(fs.readFileSync(D + f, 'utf8'), { filename: f }); ok(f + ' parses'); } catch (e) { fail(f + ': ' + e.message); } }
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(D + 'data.js', 'utf8'), ctx); const G = ctx.window.GAME;
const stats = new Set(G.ORDER), lines = new Set(G.LINES.map(l => l.id));
const ids = new Set(); for (const q of G.QUESTS) {
  if (ids.has(q.id)) fail('duplicate quest id ' + q.id); ids.add(q.id);
  if (!lines.has(q.line)) fail(q.id + ': unknown line ' + q.line);
  for (const s of Object.keys(q.req || {}).concat(Object.keys(q.reward || {}))) if (!stats.has(s)) fail(q.id + ': unknown stat ' + s);
  if (q.boss && !(q.pass > 0)) fail(q.id + ': boss without pass mark');
  if (q.due && !/^\d{4}-\d{2}$/.test(q.due)) fail(q.id + ': bad due ' + q.due);
}
ok(G.QUESTS.length + ' quests checked');
const aids = new Set(); for (const a of G.ACTIONS) { if (aids.has(a.id)) fail('duplicate action ' + a.id); aids.add(a.id); for (const s of Object.keys(a.xp)) if (!stats.has(s)) fail(a.id + ': unknown stat ' + s); }
ok(G.ACTIONS.length + ' actions checked');
const app = fs.readFileSync(D + 'app.js', 'utf8');
const clips = new Set([...app.matchAll(/say\('([a-z_]+)'\)/g)].map(m => m[1]).concat(['levelup', 'title', 'quest_done', 'legend', 'boss_win', 'gate_open']));
for (const c of clips) if (!fs.existsSync(D + 'audio/' + c + '.mp3')) fail('missing voice clip ' + c);
ok(clips.size + ' voice clips present');
const sw = fs.readFileSync(D + 'sw.js', 'utf8'); const list = /const F=(\[[\s\S]*?\]);/.exec(sw);
for (const f of JSON.parse(list[1])) if (f !== './' && !fs.existsSync(D + f)) fail('offline cache lists a missing file: ' + f);
ok('offline cache list checked');
console.log(bad ? `\n${bad} problem(s)` : '\nAll Life Quest checks passed');
process.exit(bad ? 1 : 0);
