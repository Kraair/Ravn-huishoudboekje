// Checks that every translation file has exactly the same keys and placeholders as the English one.
// Run with: npm run check-locales
const path = require('node:path');
const fs = require('node:fs');

global.HB_LOCALES = {};
const dir = path.join(__dirname, '..', 'public', 'locales');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) require(path.join(dir, f));

const flatten = (o, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix + k;
    if (v && typeof v === 'object' && !('one' in v && 'other' in v)) flatten(v, key + '.', out);
    else out[key] = v;
  }
  return out;
};
const placeholders = v => [...new Set(JSON.stringify(v).match(/\{\w+\}/g) || [])].sort().join(',');

const base = flatten(HB_LOCALES.en);
let problems = 0;
for (const [lang, dict] of Object.entries(HB_LOCALES)) {
  if (lang === 'en') continue;
  const flat = flatten(dict);
  for (const k of Object.keys(base)) {
    if (!(k in flat)) { console.log(`${lang}: missing ${k}`); problems++; }
    else if (placeholders(base[k]) !== placeholders(flat[k])) { console.log(`${lang}: placeholders differ in ${k}`); problems++; }
  }
  for (const k of Object.keys(flat)) if (!(k in base)) { console.log(`${lang}: extra key ${k}`); problems++; }
}
console.log(problems ? `${problems} problem(s) found.` : `All ${Object.keys(HB_LOCALES).length} languages complete (${Object.keys(base).length} keys).`);
process.exit(problems ? 1 : 0);
