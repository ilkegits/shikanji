// node mt.mjs <lang> <file.json with ["english line", ...]> ... : translates what is not in tm/<lang>.json yet; safe to stop and start
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
const [lang, ...files] = process.argv.slice(2), out = `tm/${lang}.json`;
const tm = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const all = [...new Set(files.flatMap(f => JSON.parse(readFileSync(f, 'utf8'))))].filter(s => !(s in tm));
const un = s => s.replace(/&#39;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const parts = s => s.split('; ').length;
async function ask(lines) {
  for (let t = 0; ; t++) {
    try {
      const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${lang === 'pt' ? 'pt-BR' : lang}&format=html`, { method: 'POST', body: new URLSearchParams(lines.map(s => ['q', s.replace(/&/g, '&amp;').replace(/</g, '&lt;')])) });
      if (r.ok) { const j = await r.json(); if (j.length === lines.length) return j.map(x => un(Array.isArray(x) ? x[0] : x)); }
      else console.log(lang, 'status', r.status);
    } catch (e) { console.log(lang, e.message); }
    if (t > 7) throw new Error('gave up'); await new Promise(k => setTimeout(k, 4000 * 2 ** Math.min(t, 4)));
  }
}
const batches = []; for (let i = 0; i < all.length;) { const b = []; let z = 0; while (i < all.length && b.length < 80 && z < 3800) { b.push(all[i]); z += all[i++].length; } batches.push(b); }
let n = 0, bad = []; const save = () => { writeFileSync(out + '.tmp', JSON.stringify(tm)); renameSync(out + '.tmp', out); };
const t0 = Date.now();
await Promise.all([0, 1].map(async () => { for (let b; (b = batches[n++]);) {
  (await ask(b)).forEach((x, i) => { if (parts(x) === parts(b[i])) tm[b[i]] = x; else bad.push(b[i]); });
  if (n % 40 === 0) { save(); console.log(lang, n + '/' + batches.length, Math.round((Date.now() - t0) / 1000) + 's'); }
  await new Promise(k => setTimeout(k, 150)); } }));
// lines whose number of meanings changed: each meaning by itself
const bits = [...new Set(bad.flatMap(s => s.split('; ')))], got = {};
for (let i = 0; i < bits.length; i += 80) { const b = bits.slice(i, i + 80); (await ask(b)).forEach((x, k) => got[b[k]] = x.replace(/; /g, ', ')); }
for (const s of bad) tm[s] = s.split('; ').map(x => got[x]).join('; ');
save(); console.log(lang, 'done', all.length, 'lines, one by one', bad.length, Math.round((Date.now() - t0) / 1000) + 's');
