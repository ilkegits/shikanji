// Checks (whole stories) tools/stories/rl_ja.js (the Read tab's story frames and gap words) and prints sample stories.
//   node tools/stories/check_rl.mjs            checks, then 3 sample stories (seed 1)
//   node tools/stories/check_rl.mjs 7          the same with seed 7
//   node tools/stories/check_rl.mjs 7 --all    checks, then every frame filled in once (for a full read-through)
// No packages. Exit code 1 when a check fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const seed = Number(args.find(a => /^\d+$/.test(a)) ?? 1);
const showAll = args.includes('--all');

const src = fs.readFileSync(path.join(here, 'rl_ja.js'), 'utf8');
const fails = [];
const fail = (kind, msg) => fails.push(`[${kind}] ${msg}`);

// ---- load: the file must be one statement, const RL = (() => { ... })();
if (!/^const RL = \(\(\) => \{/.test(src.trim()) || !/\}\)\(\);$/.test(src.trim())) fail('shape', 'rl_ja.js must be exactly: const RL = (() => { ... })();');
let RL;
try { RL = new Function(src + '\nreturn RL;')(); } catch (e) { console.error('rl_ja.js does not run: ' + e.message); process.exit(1); }

const CATS = ['food', 'drink', 'place', 'person', 'animal', 'thing', 'act', 'skill', 'happy', 'low', 'time', 'weather', 'taste', 'look', 'cond', 'dish', 'fruit', 'gift', 'carry', 'town', 'pet', 'hobby'];
const MIN = { food: 25, drink: 12, place: 25, person: 15, animal: 12, thing: 30, act: 20, skill: 12, happy: 2, low: 6, time: 8, weather: 4, taste: 6, look: 6, cond: 8, dish: 10, fruit: 6, gift: 9, carry: 8, town: 8, pet: 3, hobby: 6 };
const ADJ = new Set(['happy', 'low', 'taste', 'look', 'cond', 'weather']);
const VERB = new Set(['act', 'skill', 'hobby']);
const AFTER_VERB = new Set(['の', 'こと', 'つもり', '前に', '練習']);   // what may follow a dictionary-form verb gap
const NOUN = new Set(['food', 'drink', 'place', 'person', 'animal', 'thing', 'dish', 'fruit', 'gift', 'carry', 'town', 'pet']);
const AFTER_NOUN = new Set(['」', 'です', 'だけ', 'は', 'が', 'を', 'に', 'へ', 'で', 'と', 'も', 'の', 'から', 'まで', 'や']);
const PUNCT = new Set(['、', '。', '！', '？', '「', '」']);

const hasKanji = s => /[㐀-鿿々〆ヶ]/.test(s);
const isKana = s => /^[぀-ゟ゠-ヿー]+$/.test(s);
const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the kana written in a word must show up, in order, in its reading: 買い物 → ^(.+)い(.+)$
const fitsReading = (w, r) => new RegExp('^' + [...w].map(c => hasKanji(c) ? '\u0000' : esc(hira(c))).join('').replace(/\u0000+/g, '(.+)') + '$').test(hira(r));

for (const k of ['cat', 'gloss', 'home', 'T', 'kana', 'learn', 'name']) if (!(k in RL)) fail('shape', `RL.${k} is missing`);
const { cat = {}, gloss = {}, home = {}, T = [], kana = {} } = RL;
if (Object.keys(RL).sort().join() !== ['cat', 'gloss', 'home', 'T', 'kana', 'learn', 'name'].sort().join()) fail('shape', 'RL has other keys than cat, gloss, home, T, kana, learn, name');
if (RL.name !== 'シシ') fail('shape', 'RL.name must be シシ');
if (typeof RL.learn !== 'function') fail('shape', 'RL.learn must be a function');

// ---- the dictionary: written form -> readings (in hiragana)
const dict = new Map();
for (const line of fs.readFileSync(path.join(root, 'dict', 'ja-en.tsv'), 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const p = line.split('\t'); if (p.length < 2) continue;
  (dict.get(p[0]) || dict.set(p[0], new Set()).get(p[0])).add(hira(p[1].trim()));
}
// a する verb (勉強する) is listed in the dictionary under its noun (勉強)
const inDict = (w, r) => {
  if (dict.get(w)?.has(hira(r))) return true;
  if (w.endsWith('する') && r.endsWith('する') && dict.get(w.slice(0, -2))?.has(hira(r.slice(0, -2)))) return true;
  return false;
};

// ---- categories
for (const k of Object.keys(cat)) if (!CATS.includes(k)) fail('category', `unknown category ${k}`);
for (const k of CATS) {
  const ws = cat[k];
  if (!Array.isArray(ws)) { fail('category', `${k} is missing`); continue; }
  if (ws.length < MIN[k]) fail('category', `${k} has ${ws.length} words, needs ${MIN[k]}`);
  const seen = new Set();
  for (const w of ws) {
    if (!w || /\s/.test(w)) fail('category', `${k}: bad word "${w}"`);
    if (seen.has(w)) fail('category', `${k}: ${w} is listed twice`); seen.add(w);
    if (!gloss[w]) fail('gloss', `${k}: ${w} has no meaning`);
    const r = kana[w];
    if (!r) { fail('kana', `${k}: ${w} has no reading`); continue; }
    if (!isKana(r)) fail('kana', `${k}: ${w} reading "${r}" is not kana`);
    if (!hasKanji(w) && hira(r) !== hira(w)) fail('kana', `${k}: kana word ${w} has a different reading "${r}"`);
    if (hasKanji(w) && !fitsReading(w, r)) fail('kana', `${k}: ${w} reading "${r}" does not fit its kana`);
    if (!inDict(w, r)) fail('dict', `${k}: ${w} (${r}) is not in dict/ja-en.tsv` + (dict.has(w) ? `; the dictionary reads it ${[...dict.get(w)].join(', ')}` : ''));
    if (VERB.has(k) && !/[るうくぐすつぬぶむ]$/.test(w)) fail('verb', `${k}: ${w} is not a dictionary-form verb`);
    if (VERB.has(k) && !/[るうくぐすつぬぶむ]$/.test(r)) fail('verb', `${k}: ${w} reading "${r}" is not a dictionary-form verb`);
  }
}

// ---- whole stories: [title, English, level 1-3, [[2|5|10, sentence, ...], ...]]
const gapOf = t => { const m = /^\{([a-z]+)(\d*)\}$/.exec(t); return m ? { kind: m[1], n: Number(m[2] || 1) } : null; };
const fixedTok = new Set();
const titles = new Set(), etitles = new Set();
const checkToken = (tok, where) => {
  fixedTok.add(tok);
  if (PUNCT.has(tok) || tok === RL.name) return;
  if (!(tok in home)) fail('home', `${where}: "${tok}" has no meaning`);
};
if (T.length < 12) fail('stories', `${T.length} stories, needs 12 or more`);
T.forEach((t, fi) => {
  const at = `story ${fi + 1} "${t?.[0]}"`;
  if (!Array.isArray(t) || t.length !== 4 || typeof t[0] !== 'string' || typeof t[1] !== 'string' || ![1, 2, 3].includes(t[2]) || !Array.isArray(t[3])) { fail('stories', `${at}: must be [title, English, level 1-3, paragraphs]`); return; }
  if (titles.has(t[0])) fail('stories', `${at}: title is used twice`); titles.add(t[0]);
  if (etitles.has(t[1])) fail('stories', `${at}: English title is used twice`); etitles.add(t[1]);
  const most = {};
  t[3].forEach((p, pi) => {
    if (![2, 5, 10].includes(p[0]) || p.length < 2) { fail('stories', `${at}, paragraph ${pi + 1}: must start with 2, 5 or 10 and hold a sentence`); return; }
    p.slice(1).forEach((line, li) => {
      const where = `${at}, paragraph ${pi + 1}, sentence ${li + 1}`;
      if (line !== line.trim() || / {2}/.test(line)) fail('stories', `${where}: stray spaces`);
      const toks = line.split(' ');
      let open = 0;
      toks.forEach((tok, i) => {
        const next = toks[i + 1], prev = toks[i - 1];
        if (tok === '「') open++; if (tok === '」') open--;
        if (open < 0 || open > 1) fail('stories', `${where}: quotes do not match`);
        if (tok.includes('{') || tok.includes('}')) {
          const g = gapOf(tok);
          if (!g) { fail('gap', `${where}: bad gap ${tok}`); return; }
          if (g.kind === 'any') { if (prev !== '「' || next !== '」') fail('gap', `${where}: ${tok} must stand alone inside quotes`); return; }
          if (!cat[g.kind]) { fail('gap', `${where}: ${tok} has no category`); return; }
          most[g.kind] = Math.max(most[g.kind] || 0, g.n);
          if (ADJ.has(g.kind) && next !== 'です') fail('grammar', `${where}: ${tok} (an adjective gap) must be right before です`);
          if (VERB.has(g.kind) && !AFTER_VERB.has(next)) fail('grammar', `${where}: ${tok} (a dictionary-form verb) is followed by "${next}"`);
          if (NOUN.has(g.kind) && !AFTER_NOUN.has(next)) fail('grammar', `${where}: ${tok} (a noun gap) is followed by "${next}", not a particle`);
          return;
        }
        checkToken(tok, where);
      });
      if (open !== 0) fail('stories', `${where}: quotes do not match`);
    });
  });
  for (const [k, n] of Object.entries(most)) if ((cat[k]?.length || 0) < n) fail('gap', `${at}: uses {${k}${n}} but ${k} has only ${cat[k]?.length || 0} words`);
});

// ---- the line that writes down new words
let learned = [];
try { learned = RL.learn(['山']); } catch (e) { fail('shape', 'RL.learn throws: ' + e.message); }
if (!Array.isArray(learned) || !learned.includes('山')) fail('shape', 'RL.learn(words) must return a list of tokens with the words in it');
else learned.forEach(tok => tok !== '山' && checkToken(tok, 'learn'));

// ---- fixed words: reading for everything with kanji, and the reading must fit
for (const tok of fixedTok) {
  if (PUNCT.has(tok)) { if (home[tok] !== '') fail('home', `punctuation ${tok} must map to ''`); continue; }
  if (home[tok] === '') fail('home', `"${tok}" has an empty meaning`);
  const r = kana[tok];
  if (hasKanji(tok)) {
    if (!r) { fail('kana', `fixed word ${tok} has no reading`); continue; }
    if (!isKana(r)) fail('kana', `fixed word ${tok}: reading "${r}" is not kana`);
    else if (!fitsReading(tok, r)) fail('kana', `fixed word ${tok}: reading "${r}" does not fit its kana`);
    // a fixed word that the dictionary lists as it stands (a noun, a dictionary form) must use one of its readings
    if (dict.has(tok) && !dict.get(tok).has(hira(r))) fail('dict', `fixed word ${tok}: reading "${r}" is not one the dictionary gives (${[...dict.get(tok)].join(', ')})`);
  } else if (r && hira(r) !== hira(tok)) fail('kana', `fixed kana word ${tok} has a different reading "${r}"`);
}
for (const [w, r] of Object.entries(kana)) if (!isKana(r)) fail('kana', `${w}: reading "${r}" is not kana`);
for (const w of Object.keys(home)) if (!fixedTok.has(w)) fail('home', `"${w}" is in home but no frame uses it`);

// ---- report, then every story at its three lengths with its gaps filled
console.log('Categories: ' + CATS.map(k => `${k} ${cat[k]?.length ?? 0}`).join(', '));
console.log(`Stories: ${T.length}, fixed words: ${[...fixedTok].filter(t => !PUNCT.has(t)).length}`);
if (fails.length) { console.log(`\n${fails.length} FAILURE${fails.length > 1 ? 'S' : ''}:`); for (const f of fails) console.log('  ' + f); }
else console.log('\n0 failures');
let s = seed >>> 0;
const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const anyPool = [...new Set(['food', 'place', 'thing'].flatMap(k => cat[k] || []))];
const show = toks => toks.join('');
if (showAll) for (const t of T) {
  const taken = new Set(), fill = {};
  console.log(`\n== ${t[0]} / ${t[1]} (level ${t[2]})`);
  for (const p of t[3]) console.log(`  [${p[0]}] ` + p.slice(1).map(l => show(l.split(' ').map(tok => {
    const m = /^\{(\w+)\}$/.exec(tok); if (!m) return tok;
    return fill[m[1]] ||= shuffle(m[1] === 'any' ? anyPool : cat[m[1].replace(/\d+$/, '')]).find(w => !taken.has(w) && taken.add(w));
  }))).join(''));
}
process.exitCode = fails.length ? 1 : 0;
