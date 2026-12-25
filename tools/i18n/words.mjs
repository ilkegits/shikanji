/* Word meanings and example sentences in the app's other languages: lang/<code>/words.json and sentences.json,
   { "English": "translation" }, shown by i18n.js. Run after the word lists or sentences change:  node tools/i18n/words.mjs
   Only missing lines are asked for (Google machine translation), so a second run is quick. tools/i18n/words-fix.json,
   { "English": [es, fr, de, pt, it] }, puts a wrong one right. The same file is in all three apps. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const LANGS = ['es', 'fr', 'de', 'pt', 'it'];
const rows = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').map(l => l.replace(/\r$/, '')).filter(l => l && l[0] !== '#').map(l => l.split('\t')) : [];

// the meanings, easiest words first (hsk.tsv, jlpt.tsv and topik.tsv start at level 1 or N5): the first use of a sense wins
const glosses = [];
for (const c of rows('dict/gloss.tsv')) glosses.push(c[2]);
for (const c of rows('dict/hsk.tsv')) glosses.push(c[3]);
for (const c of rows('dict/jlpt.tsv')) glosses.push(c[3]);
for (const c of rows('dict/kanji.tsv')) { glosses.push(c[7]); for (let i = 8; i + 3 < c.length; i += 4) glosses.push(c[i + 3]); }
for (const c of rows('dict/topik.tsv')) glosses.push(c[3]);
const sentences = [...new Set(rows('dict/sentences.tsv').map(c => c[2]).filter(Boolean))];

// how index.html shows one sense (plainMeaning, and shortMeaning's dropping of a closing bracket)
const plain = m => m.replace(/^(\([^)]*\)\s*)+/, '').trim() || m;
const forms = m => { const p = plain(m); return [...new Set([m.trim(), p, p.replace(/\s*\([^)]*\)$/, '') || p])].filter(x => /[A-Za-z]/.test(x)); };
const senses = g => (g || '').split('; ').map(s => s.trim()).filter(Boolean);

const unesc = s => s.replace(/&#39;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function ask(lang, lines) {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${lang === 'pt' ? 'pt-BR' : lang}&format=html`, { method: 'POST', body: new URLSearchParams(lines.map(s => ['q', esc(s)])) });
      if (!r.ok) throw new Error(r.status);
      const out = (await r.json()).map(x => unesc(Array.isArray(x) ? x[0] : x));
      if (out.length !== lines.length) throw new Error('short answer');
      return out;
    } catch (e) {
      if (tries > 7) throw e;
      await new Promise(ok => setTimeout(ok, 5000 * (tries + 1)));
    }
  }
}
async function each(lang, lines, take) {
  for (let i = 0, n = 0; i < lines.length; n++) {
    const batch = []; let size = 0;
    while (i < lines.length && batch.length < 100 && size < 4500) { batch.push(lines[i]); size += lines[i++].length; }
    (await ask(lang, batch)).forEach((t, j) => take(batch[j], t));
    if (n % 40 === 39) console.log(lang, i, 'of', lines.length);
    await new Promise(ok => setTimeout(ok, 150));
  }
}
// what machine translation does to a word on its own. A verb is the plain verb ("to eat" came back as "in order to eat"):
// verb() is translate.mjs's own, kept in step with it
const VERB = { es: /^(?:para|a) (?=\p{L}+(?:[aeií]r|[aeiáéí]r(?:se|te|le|la|lo))(?:\P{L}|$))/u, pt: /^(?:para|a) (?=(?:se )?\p{L}*(?:[aeiô]r|[aeiáêí](?:r-se|-l[ao]))(?:\P{L}|$))/u,
  fr: /^(?:pour |à )(?=(?:se |s’|ne pas )?\p{L}+(?:er|ir|re|oir)(?:\P{L}|$))/u, it: /^(?:per|ad?) (?=\p{L}+(?:[aei]re|rre|[aei]r(?:si|ti|lo|la|gli))(?:\P{L}|$))/u, de: /^zu (?=[\p{L}]+n(?:\P{L}|$))/u };
const SPLIT = 'auseinander|zusammen|zurück|weiter|heraus|hinaus|vorbei|kennen|herunter|hinunter|hinein|herein|fest|statt|fern|teil|auf|aus|ein|mit|vor|weg|nach|los|her|ab|an|zu|um|frei|bei|durch|wieder|stehen|spazieren|gut';
function verb(en, t, lang) {
  if (!/^to [a-z]/.test(en) || en.length > 70 || /[·{}.!?]/.test(en)) return t;
  return t.split('; ').map((x, i) => { if (!/^to [a-z]/.test(en.split('; ')[i] || (i ? '' : en))) return x;
    if (lang === 'de') x = x.replace(/^um ((?:[^,;]* )?)(?=(?:zu \p{L}+|\p{L}+)$)/u, (m, a) => / zu \p{L}+n$|^um zu |\p{L}zu\p{L}+n$/u.test(x) ? a : m).replace(/(^|.* )zu (\p{L}+n)$/u, '$1$2').replace(new RegExp(`(^|\\P{L})(${SPLIT})zu(\\p{Ll}+n)$`, 'u'), '$1$2$3');
    return x.replace(VERB[lang], ''); }).join('; ');
}
const BOUND = { es: [/\(forma encuadernada\)/g, '(forma ligada)'], fr: [/\((forme reliée|formulaire relié)\)/g, '(forme liée)'], pt: [/\(forma encadernada\)/g, '(forma presa)'], it: [/\(forma rilegata\)/g, '(forma legata)'] };
function tidy(lang, en, t) {
  t = verb(en.replace(/\([^)]*\)/g, '').replace(/[.{}!?·].*$/, '').trim().slice(0, 70), t, lang);   // "(e.g. …)" doesn't stop it
  if (BOUND[lang]) t = t.replace(...BOUND[lang]);
  if (/\p{Ll}/u.test(en) && /^\p{Lu}{2,}\b/u.test(t) && !/\p{Lu}{2,}/u.test(en)) t = t.toLowerCase();
  if (lang !== 'de' && /^\p{Ll}/u.test(en) && /^\p{Lu}\p{Ll}/u.test(t)) t = t[0].toLowerCase() + t.slice(1);
  return t;
}
const fixes = existsSync('tools/i18n/words-fix.json') ? JSON.parse(readFileSync('tools/i18n/words-fix.json', 'utf8')) : {};
const read = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};

await Promise.all(LANGS.map(async (lang, li) => {
  const dir = `lang/${lang}`; mkdirSync(dir, { recursive: true });
  const words = read(`${dir}/words.json`), said = read(`${dir}/sentences.json`);
  const save = () => { writeFileSync(`${dir}/words.json`, JSON.stringify(words)); writeFileSync(`${dir}/sentences.json`, JSON.stringify(said)); };

  // 1. whole meanings, so that "spring; fountain" is translated as one thing, then cut back into its senses
  const whole = [...new Set(glosses.filter(g => g && senses(g).some(s => forms(s).some(f => !(f in words)))))];
  await each(lang, whole, (g, t) => {
    const from = senses(g), to = t.split(/\s*[;；]\s*/).filter(Boolean);
    if (from.length === to.length) from.forEach((s, i) => { words[s] ??= to[i]; });
  });
  save();
  // 2. whatever is still missing (a sense on its own, or without its brackets)
  const left = [...new Set(glosses.flatMap(g => senses(g).flatMap(forms)))].filter(f => !(f in words));
  await each(lang, left, (s, t) => { words[s] = t; });
  for (const k in words) words[k] = tidy(lang, k, words[k]);
  for (const [k, v] of Object.entries(fixes)) if (v[li]) words[k] = v[li];
  save();
  // 3. example sentences
  await each(lang, sentences.filter(s => !(s in said)), (s, t) => { said[s] = t; });
  save();
  console.log(lang, 'done:', Object.keys(words).length, 'meanings,', Object.keys(said).length, 'sentences');
}));
