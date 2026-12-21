// 🔎 Before each push of the web (tools/ganxos of the app's repository runs it): Node 18+, no installs.
//   node .github/scripts/revisa.mjs [git ref to compare with, default origin/main]
// 1 the texts are up to date · 2 every script is valid · 3 a changed file of the saved copy has a new version (sw.js CACHE
// and VSP.WEB_VERSION equal) · 4 every file of the copy exists · 5 the JSON files of club/ can be read · 6 no keys or passwords.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), ref = process.argv[2] || 'origin/main';
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const read = (p) => readFileSync(root + p, 'utf8');
const errors = [];
const bad = (m) => errors.push(m);

if (spawnSync(process.execPath, [root + '.github/scripts/textos.mjs', '--check']).status) bad('els textos no estan al dia: node .github/scripts/textos.mjs');

const files = git('ls-files', '-co', '--exclude-standard').split('\n').filter((f) => f && existsSync(root + f));
for (const f of files.filter((x) => /\.js$/.test(x) && !x.startsWith('.github/'))) {
  const r = spawnSync(process.execPath, ['--check', root + f], { encoding: 'utf8' });
  if (r.status) bad('script amb errors: ' + f + '\n' + r.stderr.split('\n').slice(0, 4).join('\n'));
}
for (const f of files.filter((x) => x.startsWith('club/') && x.endsWith('.json'))) { try { JSON.parse(read(f)); } catch (e) { bad('JSON mal fet: ' + f); } }

const sw = read('sw.js'), cache = /CACHE = "([^"]+)"/.exec(sw)[1], web = /WEB_VERSION = "([^"]+)"/.exec(read('js/core.js'))[1];
const shell = eval(/const SHELL = (\[[\s\S]*?\]);/.exec(sw)[1]).filter((p) => !p.endsWith('/')).map((p) => p.slice(1));
if (cache !== web) bad(`sw.js diu ${cache} i js/core.js diu ${web}`);
shell.filter((f) => !existsSync(root + f)).forEach((f) => bad('no existeix (llista de sw.js): ' + f));
let before = null;
try { before = /CACHE = "([^"]+)"/.exec(git('show', ref + ':sw.js'))[1]; } catch (e) { /* no reference: nothing to compare */ }
if (before === cache) {
  const changed = git('diff', '--name-only', ref).split('\n').filter((f) => shell.includes(f) || f.startsWith('js/i18n/'));
  if (changed.length) bad(`cal una versió nova (sw.js i js/core.js, ara ${cache}): ha canviat ${changed.join(', ')}`);
}

// keys: private keys, GitHub / Google / AWS / Slack secrets. The web's own Firebase key (AIza…) is public by design
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[A-Za-z0-9-]{20,}|\bGOCSPX-[A-Za-z0-9_-]{20,}|\b1\/\/0[A-Za-z0-9_-]{40,}|"private_key_id"/;
for (const f of files.filter((x) => /\.(js|mjs|json|html|css|md|yml|py|txt|gs)$/.test(x) && x !== '.github/scripts/revisa.mjs')) if (SECRET.test(read(f))) bad('sembla que hi ha una clau: ' + f);

errors.forEach((e) => console.log('❌ ' + e));
console.log(errors.length ? errors.length + ' coses per arreglar abans de pujar' : '✅ web revisat (' + files.length + ' fitxers, ' + cache + ')');
process.exit(errors.length ? 1 : 0);
