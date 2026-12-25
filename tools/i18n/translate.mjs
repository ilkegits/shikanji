/* Keeps lang/*.json complete: finds the English in the app and translates only the lines that are new.
     npm i --no-save acorn      (once)
     node tools/i18n/translate.mjs          translate what is missing
     node tools/i18n/translate.mjs --list   only write what was found to tools/i18n/found.json
   Lines in tools/i18n/fix.json ({ "English": ["es","fr","de","pt","it"] }; an empty entry leaves the machine's line) are written by hand and always win. */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(process.env.ACORN_DIR ? process.env.ACORN_DIR + '/x.js' : import.meta.url);
const acorn = req('acorn');
const LANGS = ['es', 'fr', 'de', 'pt', 'it'];
// HAN: any character of the language being learnt (and Chinese): such text is never translated
const HAN = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/, WORD = /[A-Za-z]{2}/, INLINE = 'b|i|em|strong|br';
const found = new Set();

const norm = s => s.replace(/\s+/g, ' ').trim();
const codeLike = s => /[{}]\s*[;:]|=>|===|\$\(|querySelector|var\(--|rgba?\(|^[#.\[]|^https?:|^[MmLl][\d\s.-]|\.(png|jpe?g|svg|js|json|mp3|webp)$|^[a-z0-9]+([-_:.][a-z0-9]+)+$|^[a-z]+[A-Z]\w*$|px\b.*px\b/.test(s);
function add(s, sure) {
  s = norm(s);
  if (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s) && !/\b(the|a|to|is|you|of|and)\b/i.test(s)) return;   // pinyin
  if (!s || s.length > 600 || !WORD.test(s.replace(/\{\d+\}|<[^>]*>/g, '')) || codeLike(s)) return;
  const bare = s.replace(/<[^>]*>/g, '');
  if (!sure && !(/[A-Za-z]{2,}[,.!?’']? [A-Za-z’']+/.test(bare) || /^[A-Z][a-z’']+[.!?…]?$/.test(bare))) return;
  if (!sure && /^([a-z][\w-]* )+[a-z][\w-]*$/.test(bare) && /-/.test(bare)) return;   // class lists
  // placeholders are renumbered inside each line
  let n = 0; const seen = {};
  s = s.replace(/\{(\d+)\}/g, (_, k) => `{${seen[k] ??= n++}}`);
  if (n > 9 || /^[A-Za-z]{1,2}$/.test(s)) return;   // "de" alone once came back as Delaware
  found.add(s);
  // an icon or nothing may sit where a {0} is at either end: the words alone are a line too
  const bare2 = s.replace(/^(\{\d\}\s*)+|(\s*\{\d\})+$/g, '');
  if (bare2 !== s && /[A-Za-z]{3}/.test(bare2)) add(bare2, true);
}
// a piece of HTML gives its text (with <b>, <i> kept inside the line) and its readable attributes
function html(s) {
  for (const m of s.matchAll(/(?:aria-label|placeholder|title|alt)="([^"]*)"/g)) add(m[1], true);
  s = s.replace(/<(svg|style|script)[\s\S]*?<\/\1>/g, '<x>').replace(/<[^>]*lang="(?:zh|yue)[^>]*>[^<]*<\/\w+>/g, '<x>');
  for (let part of s.split(new RegExp(`<(?!/?(?:${INLINE})\\b)[^>]*>`))) {
    part = part.replace(/^[^<>]*>/, '').replace(/<[^>]*$/, '').trim();
    let m;
    while ((m = part.match(/^<(b|i|em|strong)\b[^>]*>([^<]*)<\/\1>$/))) part = m[2].trim();
    part = part.replace(/^(<br\/?>\s*)+|(\s*<br\/?>)+$/g, '');
    if (!HAN.test(part)) add(part.replace(/&amp;/g, '&'), true);
  }
}
const take = (s, sure) => /<\/?[a-z]/i.test(s) || /(aria-label|placeholder)="/.test(s) ? html(s) : add(s, sure);

function code(src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  const text = e => e?.type === 'Literal' && typeof e.value === 'string' ? e.value : null;
  (function walk(node) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'TemplateLiteral') take(node.quasis.map((q, i) => (i ? `{${i - 1}}` : '') + (q.value.cooked ?? '')).join(''));
    if (node.type === 'Literal' && typeof node.value === 'string' && !HAN.test(node.value)) take(node.value);
    const big = node.type === 'Literal' ? text(node) : node.type === 'TemplateLiteral' && node.quasis.length === 1 ? node.quasis[0].value.cooked : null;
    if (big && HAN.test(big) && big.includes('|')) for (const bit of big.split('|')) { const m = bit.trim().match(/^[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af#\d][^\sA-Za-z=]*[ =](.+)$/s); if (m && !HAN.test(m[1])) add(m[1], true); }   // "很 very|也 also" word lists
    if (node.type === 'ArrayExpression') {   // word lists: a Chinese neighbour means the Latin ones are meanings
      const t = node.elements.map(text);
      if (t.some(x => x && HAN.test(x))) t.forEach(x => x && !HAN.test(x) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(x) && add(x, true));
    }
    if (node.type === 'Property' && ['en', 'title', 'say', 'rule', 'sub', 'name'].includes(node.key.name)) { const x = text(node.value); if (x && !HAN.test(x)) take(x, true); }
    for (const k in node) { const v = node[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
  })(ast);
}
const page = readFileSync('index.html', 'utf8');
for (const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) code(m[1]);
html(page.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ''));
// counted words: plural(n, 'card') reads "8 cards" or "1 card" on screen
for (const m of page.matchAll(/plural\([^'\n]*?, *'([a-z ]+)'\)/g)) { const w = m[1], ws = w.endsWith('y') && w !== 'day' ? w.slice(0, -1) + 'ies' : w + 's'; found.add(`{0} ${w}`); found.add(`{0} ${ws}`); }
// the first JLPT words, which the welcome pages and early decks show
for (const line of readFileSync('dict/jlpt.tsv', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).slice(0, 800)) { const c = line.trim().split('\t'); add(c[3] || '', true); }
// lines seen on screen that reading the code missed (tools/i18n/seen.json)
for (const s of existsSync('tools/i18n/seen.json') ? JSON.parse(readFileSync('tools/i18n/seen.json', 'utf8')) : []) add(s, true);
const keep = new Set(existsSync('tools/i18n/keep.json') ? JSON.parse(readFileSync('tools/i18n/keep.json', 'utf8')) : []);
const all = [...found].filter(s => !keep.has(s));
if (process.argv.includes('--list')) { writeFileSync('tools/i18n/found.json', JSON.stringify(all, null, 0)); console.log(all.length, 'lines,', all.join(' ').split(' ').length, 'words'); process.exit(); }
mkdirSync('lang', { recursive: true });

const fix = existsSync('tools/i18n/fix.json') ? JSON.parse(readFileSync('tools/i18n/fix.json', 'utf8')) : {};
const wrap = s => s.replace(/\{(\d)\}/g, '<x$1></x$1>');
const unwrap = s => s.replace(/<x(\d)>\s*(<\/x\d>)?/g, ' {$1}').replace(/<\/x\d>/g, '')
  .replace(/&#39;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/ +([.,;:!?)])(?![!?])/g, (m, p) => p).replace(/ {2,}/g, ' ').trim();
async function ask(lang, lines) {
  for (let tries = 0; ; tries++) {
    const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${lang}&format=html`, { method: 'POST', body: new URLSearchParams(lines.map(s => ['q', wrap(s)])) });
    if (r.ok) return (await r.json()).map(x => unwrap(Array.isArray(x) ? x[0] : x));
    if (tries > 4) throw new Error(`translate failed: ${r.status}`);
    await new Promise(ok => setTimeout(ok, 3000 * (tries + 1)));
  }
}
// keep the spaces a line had around its holes, and between Chinese or coloured words
function tidy(en, t) {
  for (let i = 0; i < 9; i++) {
    const h = `{${i}}`; if (!t.includes(h)) continue;
    if (en.includes(` ${h}`)) t = t.replace(new RegExp(`([^\\s(¿¡„“"])\\{${i}\\}`), `$1 ${h}`);
    if (en.includes(`${h} `)) t = t.replace(new RegExp(`\\{${i}\\}([\\p{L}<])`, 'u'), `${h} $1`);
  }
  return t;
}
const spaced = s => s.replace(/\}\{(?=\w:)/g, '} {').replace(/(\p{Script=Latin})\{(?=\w:)/gu, '$1 {').replace(/(\{\w:[^}]*\})(?=\p{Script=Latin})/gu, '$1 ')
  .replace(/([\u3400-\u9fff])(?=\p{Script=Latin})/gu, '$1 ').replace(/:ICH\}/g, ':Ich}');
// a verb's meaning is the plain verb: "to eat" came back as "in order to eat" (zu essen, per mangiare, para comer)
const VERB = { es: /^(?:para|a) (?=\p{L}+(?:[aeií]r|[aeiáéí]r(?:se|te|le|la|lo))(?:\P{L}|$))/u, pt: /^(?:para|a) (?=(?:se )?\p{L}*(?:[aeiô]r|[aeiáêí](?:r-se|-l[ao]))(?:\P{L}|$))/u,
  fr: /^(?:pour |à )(?=(?:se |s’|ne pas )?\p{L}+(?:er|ir|re|oir)(?:\P{L}|$))/u, it: /^(?:per|ad?) (?=\p{L}+(?:[aei]re|rre|[aei]r(?:si|ti|lo|la|gli))(?:\P{L}|$))/u, de: /^zu (?=[\p{L}]+n(?:\P{L}|$))/u };
const SPLIT = 'auseinander|zusammen|zurück|weiter|heraus|hinaus|vorbei|kennen|herunter|hinunter|hinein|herein|fest|statt|fern|teil|auf|aus|ein|mit|vor|weg|nach|los|her|ab|an|zu|um|frei|bei|durch|wieder|stehen|spazieren|gut';
function verb(en, t, lang) {
  if (!/^to [a-z]/.test(en) || en.length > 70 || /[·{}.!?]/.test(en)) return t;
  return t.split('; ').map((x, i) => { if (!/^to [a-z]/.test(en.split('; ')[i] || (i ? '' : en))) return x;
    if (lang === 'de') x = x.replace(/^um ((?:[^,;]* )?)(?=(?:zu \p{L}+|\p{L}+)$)/u, (m, a) => / zu \p{L}+n$|^um zu |\p{L}zu\p{L}+n$/u.test(x) ? a : m).replace(/(^|.* )zu (\p{L}+n)$/u, '$1$2').replace(new RegExp(`(^|\\P{L})(${SPLIT})zu(\\p{Ll}+n)$`, 'u'), '$1$2$3');
    return x.replace(VERB[lang], ''); }).join('; ');
}
const holes = s => (s.match(/\{\d\}/g) || []).sort().join();
for (const [li, lang] of LANGS.entries()) {
  const file = `lang/${lang}.json`, dict = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const missing = process.argv.includes('--grammar') ? [] : all.filter(s => !(s in dict));   // --grammar: only the grammar notes
  let bad = 0;
  for (let i = 0; i < missing.length;) {
    const batch = []; let size = 0;
    while (i < missing.length && batch.length < 80 && size < 4000) { batch.push(missing[i]); size += missing[i++].length; }
    (await ask(lang === 'pt' ? 'pt-BR' : lang, batch)).forEach((t, j) => { if (holes(t) === holes(batch[j])) dict[batch[j]] = t; else bad++; });
    writeFileSync(file, JSON.stringify(dict, null, 1));
    await new Promise(ok => setTimeout(ok, 250));
  }
  delete dict['péng you'];   // pinyin from the sample words, not English: translating it wrote "Péng dich" on cards
  for (const k in dict) dict[k] = verb(k, tidy(k, dict[k]), lang);
  for (const k in dict) if (/^[A-Z]/.test(k)) dict[k] = dict[k].replace(/^([¿¡«„“"]?)(\p{Ll})/u, (_, q, c) => q + c.toUpperCase());   // a heading keeps its capital
  for (const [k, v] of Object.entries(fix)) if (v[li]) dict[k] = v[li];
  writeFileSync(file, JSON.stringify(dict, null, 1));
  console.log(lang, 'added', missing.length - bad, 'skipped', bad, 'total', Object.keys(dict).length);
}

// grammar notes are whole files in each language, so coloured words and bold stay where they belong
const skipG = new Set(['id', 'sample']);
// a sentence cut into coloured pieces translates badly piece by piece, so the whole sentence is translated, uncoloured
const plain = s => (s.match(/\{\w:/g) || []).length > 1 ? s.replace(/\{\w:([^}]*)\}/g, '$1') : s;
const marks = s => { const k = []; return [s.replace(/\{(\w):([^}]*)\}/g, (_, c, t) => { k.push(c); return `<z${k.length - 1}>${t}</z${k.length - 1}>`; }), k]; };
const isEnglish = s => WORD.test(s.replace(/<[^>]*>|\{\w:/g, '')) && !(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s) && !/\b(the|a|to|is|you|of|and)\b/i.test(s)) && !(HAN.test(s) && !/[A-Za-z]{2,}/.test(s));
// the words being taught travel as codes (KX1, KX2…), which the translator leaves alone; a line that comes back without one of them, or with them in a heap, is not used
const RUN = /(?:[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u1100-\u11ff\u3130-\u318f々〜～]+(?:\[[^\]]*\])?)+/g;
const whole = (en, t) => (en.match(RUN) || []).every(w => t.split(w).length >= en.split(w).length) && (/<\/b>\s*<b>/.test(en) || !/<\/b>\s*<b>/.test(t));
const hide = s => { let i = 0; return s.replace(RUN, () => `KX${++i}`); };
const show = (en, t) => { const w = en.match(RUN) || []; return t.replace(/KX(\d+)/g, (_, n) => w[n - 1] ?? '').replace(/ +(?=[.,:;])/g, '').replace(/<\/b> +(?=[.,:;)])/g, '</b>'); };
// the translator eats the space beside a bold word
const seams = (en, t) => /[\p{L}\d]<b>|<\/b>[\p{L}\d]/u.test(en) ? t : t.replace(/([\p{L}\d.,;:!?)\]])<b>/gu, '$1 <b>').replace(/<\/b>(?=[\p{L}\d(])/gu, '</b> ');
for (const lang of LANGS) {
  mkdirSync(`lang/${lang}/grammar`, { recursive: true });
  const memoFile = `lang/${lang}/grammar/memo.json`, memo = existsSync(memoFile) ? JSON.parse(readFileSync(memoFile, 'utf8')) : {};
  const files = readdirSync('grammar').filter(f => f.endsWith('.json')).map(f => [f, JSON.parse(readFileSync('grammar/' + f, 'utf8'))]);
  const each = (v, key, fn) => typeof v === 'string' ? (!skipG.has(key) && isEnglish(v) ? fn(v) : v)
    : Array.isArray(v) ? v.map((x, i) => key === 'pattern' && i === 4 && typeof x === 'string' ? x : each(x, key, fn))   // a pattern's fifth part is how it sounds: "de" came back as Delaware
     : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, each(x, k, fn)])) : v;
  const need = new Set(); files.forEach(([, j]) => each(j, '', s => (plain(s) in memo && whole(plain(s), memo[plain(s)]) || need.add(plain(s)), s)));
  const missing = [...need];
  for (let i = 0; i < missing.length;) {
    const batch = []; let size = 0;
    while (i < missing.length && batch.length < 60 && size < 4000) { batch.push(missing[i]); size += missing[i++].length; }
    const m = batch.map(marks);
    (await ask(lang === 'pt' ? 'pt-BR' : lang, m.map(x => hide(x[0])))).forEach((t, j) => {
      const k = m[j][1], out = show(m[j][0], t).replace(/<z(\d+)>\s*([\s\S]*?)\s*<\/z\1>/g, (_, n, x) => `{${k[n]}:${x}}`);
      if ((out.match(/\{\w:/g) || []).length === k.length && !/<\/?z\d|KX\d/.test(out) && whole(batch[j], out)) memo[batch[j]] = out; else delete memo[batch[j]];   // then the English line shows
    });
    writeFileSync(memoFile, JSON.stringify(memo, null, 1));
    await new Promise(ok => setTimeout(ok, 250));
  }
  files.forEach(([f, j]) => writeFileSync(`lang/${lang}/grammar/${f}`, JSON.stringify(each(j, '', s => { const out = fix[s]?.[LANGS.indexOf(lang)] ?? seams(s, spaced(memo[plain(s)] ?? s)); return /^[A-Z]/.test(s) ? out.replace(/^([¿¡«„“"]?)(\p{Ll})/u, (_, q, c) => q + c.toUpperCase()) : out; }))));
  console.log(lang, 'grammar lines', missing.length);
}
