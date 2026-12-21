// 🌐 js/i18n/{ca,es,en}.js from .github/i18n/textos.js. Node 18+.  node .github/scripts/textos.mjs [--check]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import S from '../i18n/textos.js';

const root = new URL('../../', import.meta.url), check = process.argv.includes('--check');
let bad = 0;
['ca', 'es', 'en'].forEach((l, i) => {
  const o = {};
  for (const k of Object.keys(S)) { const t = S[k][i] || S[k][0]; if (t) o[k] = t; else { bad++; console.log('sense text: ' + k); } }
  const text = '/* Written by .github/scripts/textos.mjs: edit .github/i18n/textos.js */\n(window.VSP = window.VSP || {}).TEXTS = ' + JSON.stringify(o) + ';\n';
  const file = new URL('js/i18n/' + l + '.js', root);
  const now = existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
  if (now === text) return;
  if (check) { bad++; console.log('no està al dia: js/i18n/' + l + '.js'); } else { writeFileSync(file, text); console.log('js/i18n/' + l + '.js: ' + Object.keys(o).length + ' textos'); }
});
process.exit(bad ? 1 : 0);
