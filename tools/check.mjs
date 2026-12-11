// Automatic checks for The 8 — run on every push by GitHub Actions (node tools/check.mjs)
import fs from 'fs';
import vm from 'vm';
let bad = 0; const fail = m => { bad++; console.log('✗ ' + m); }, ok = m => console.log('✓ ' + m);
// 1. every script parses
for (const f of ['app.js', 'art.js', 'art3d.js', 'sw.js', 'data.js']) {
  try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); ok(f + ' parses'); } catch (e) { fail(f + ': ' + e.message); }
}
// 2. data: exercises and clip list
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync('data.js', 'utf8'), ctx);
const EX = ctx.window.EXDATA, CLIPS = new Set(ctx.window.CLIPS);
const ids = new Set(EX.variants.map(v => v.id));
if (ids.size !== EX.variants.length) fail('duplicate exercise ids'); else ok(ids.size + ' exercises, unique ids');
for (const v of EX.variants) {
  if (!(v.min <= v.max)) fail(v.id + ': min > max');
  if (!v.steps || !v.steps.length) fail(v.id + ': no how-to steps');
  if (!v.iso && !v.skill && !EX.slots.find(s => s.id === v.slot)) fail(v.id + ': unknown slot ' + v.slot); // isometric holds sit outside the 8 ladders
}
// 3. every clip the code names exists as a file, and every listed clip file exists
const app = fs.readFileSync('app.js', 'utf8');
const named = new Set([...app.matchAll(/'((?:cw|su|br|h|w|co|tip|rp|n)_?[a-z0-9_]+)'/g)].map(m => m[1]).filter(x => !x.endsWith('_') && (CLIPS.has(x) || /^(cw|su|br|h|w|co|tip)_/.test(x))));
for (const c of named) if (!fs.existsSync('audio/' + c + '.mp3')) fail('missing clip audio/' + c + '.mp3');
for (const c of CLIPS) if (!fs.existsSync('audio/' + c + '.mp3')) fail('listed clip has no file: ' + c);
ok(CLIPS.size + ' voice clips present');
// 4. 3D model: header matches the binary
const meta = JSON.parse(fs.readFileSync('model/anatomy.json', 'utf8')), bin = fs.statSync('model/anatomy.bin').size;
const need = meta.v * 6 + meta.v * 3 + meta.v * 2 + meta.v * 3 + meta.v * 3 + meta.v + meta.i * 4;
if (bin < need) fail(`model binary too small (${bin} < ${need})`); else ok(`3D model ${meta.v} vertices, ${meta.bones.length} bones`);
for (const b of meta.bones) if (!meta.rest[b]) fail('bone without rest pose: ' + b);
// 5. offline cache lists only files that exist
const sw = fs.readFileSync('sw.js', 'utf8'); const list = /const F=(\[[\s\S]*?\]);/.exec(sw);
if (list) { for (const f of JSON.parse(list[1])) if (f !== './' && !fs.existsSync(f)) fail('offline cache lists a missing file: ' + f); ok('offline cache list checked'); }
console.log(bad ? `\n${bad} problem(s)` : '\nAll checks passed');
process.exit(bad ? 1 : 0);
