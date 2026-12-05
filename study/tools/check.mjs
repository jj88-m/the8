// Automatic checks for Study Hall — run from the repo root: node study/tools/check.mjs
import fs from 'fs';
import vm from 'vm';
let bad = 0; const fail = m => { bad++; console.log('✗ ' + m); }, ok = m => console.log('✓ ' + m);
for (const f of ['app.js', 'sw.js']) { try { new vm.Script(fs.readFileSync('study/' + f, 'utf8'), { filename: f }); ok(f + ' parses'); } catch (e) { fail(f + ': ' + e.message); } }
const sw = fs.readFileSync('study/sw.js', 'utf8'), list = /const F=(\[[\s\S]*?\]);/.exec(sw);
for (const f of JSON.parse(list[1])) if (f !== './' && !fs.existsSync('study/' + f)) fail('offline cache lists a missing file: ' + f);
ok('offline cache list checked');
console.log(bad ? `\n${bad} problem(s)` : '\nAll Study Hall checks passed'); process.exit(bad ? 1 : 0);
