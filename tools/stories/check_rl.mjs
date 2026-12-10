// Checks tools/stories/rl_ja.js (the Read tab's story frames and gap words) and prints sample stories.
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

const CATS = ['food', 'drink', 'place', 'person', 'animal', 'thing', 'act', 'skill', 'happy', 'low', 'time', 'weather', 'taste', 'look', 'cond'];
const MIN = { food: 25, drink: 12, place: 25, person: 15, animal: 12, thing: 30, act: 20, skill: 12, happy: 6, low: 6, time: 8, weather: 4, taste: 6, look: 6, cond: 8 };
const ADJ = new Set(['happy', 'low', 'taste', 'look', 'cond', 'weather']);
const VERB = new Set(['act', 'skill']);
const AFTER_VERB = new Set(['の', 'こと', 'つもり', '前に', '練習']);   // what may follow a dictionary-form verb gap
const NOUN = new Set(['food', 'drink', 'place', 'person', 'animal', 'thing']);
const AFTER_NOUN = new Set(['は', 'が', 'を', 'に', 'へ', 'で', 'と', 'も', 'の', 'から', 'まで', 'や']);
const PUNCT = new Set(['、', '。', '！', '？', '「', '」']);

const hasKanji = s => /[㐀-鿿々〆ヶ]/.test(s);
const isKana = s => /^[぀-ゟ゠-ヿー]+$/.test(s);
const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the kana written in a word must show up, in order, in its reading: 買い物 → ^(.+)い(.+)$
const fitsReading = (w, r) => new RegExp('^' + [...w].map(c => hasKanji(c) ? '\u0000' : esc(hira(c))).join('').replace(/\u0000+/g, '(.+)') + '$').test(hira(r));

for (const k of ['cat', 'gloss', 'home', 'T', 'kana', 'later', 'learn', 'name', 'when']) if (!(k in RL)) fail('shape', `RL.${k} is missing`);
const { cat = {}, gloss = {}, home = {}, T = [], kana = {}, later = [], when = [] } = RL;
if (Object.keys(RL).sort().join() !== ['cat', 'gloss', 'home', 'T', 'kana', 'later', 'learn', 'name', 'when'].sort().join()) fail('shape', 'RL has other keys than cat, gloss, home, T, kana, later, learn, name, when');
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

// ---- frames
const isGap = t => /^\{\w+\}$/.test(t);
const gapOf = t => { const m = /^\{([a-z]+)(\d*)\}$/.exec(t); return m ? { kind: m[1], n: Number(m[2] || 1) } : null; };
const fixedTok = new Set();
const titles = new Set();
if (T.length < 24) fail('frames', `${T.length} frames, needs 24 or more`);
T.forEach((t, fi) => {
  const at = `frame ${fi + 1} "${t?.[0]}"`;
  if (!Array.isArray(t) || t.length !== 3 || typeof t[0] !== 'string' || typeof t[1] !== 'string' || !Array.isArray(t[2])) { fail('frames', `${at}: must be [title, English title, [sentences]]`); return; }
  if (titles.has(t[0])) fail('frames', `${at}: title is used twice`); titles.add(t[0]);
  if (!t[1].trim()) fail('frames', `${at}: no English title`);
  if (t[2].length < 3 || t[2].length > 5) fail('frames', `${at}: ${t[2].length} sentences, needs 3 to 5`);
  const most = {};
  t[2].forEach((line, li) => {
    const where = `${at}, sentence ${li + 1}`;
    if (line !== line.trim() || / {2}/.test(line)) fail('frames', `${where}: stray spaces`);
    const toks = line.split(' ');
    if (!['。', '！', '？'].includes(toks.at(-1))) fail('frames', `${where}: does not end with 。 ！ or ？`);
    let open = 0;
    toks.forEach((tok, i) => {
      const next = toks[i + 1];
      if (tok === '「') open++; if (tok === '」') open--;
      if (open < 0 || open > 1) fail('frames', `${where}: quotes 「 」 do not match`);
      if (tok.includes('{') || tok.includes('}')) {
        const g = gapOf(tok);
        if (!g) { fail('gap', `${where}: bad gap ${tok}`); return; }
        if (g.kind === 'any') { most.any = Math.max(most.any || 0, g.n); if (toks[i - 1] !== '「' || next !== '」') fail('gap', `${where}: ${tok} must stand alone inside 「 」`); return; }
        if (!cat[g.kind]) { fail('gap', `${where}: ${tok} has no category`); return; }
        most[g.kind] = Math.max(most[g.kind] || 0, g.n);
        if (ADJ.has(g.kind) && next !== 'です') fail('grammar', `${where}: ${tok} (an adjective gap) must be right before です`);
        if (VERB.has(g.kind) && !AFTER_VERB.has(next)) fail('grammar', `${where}: ${tok} (a dictionary-form verb) is followed by "${next}"; allowed: ${[...AFTER_VERB].join(' ')}`);
        if (NOUN.has(g.kind) && !AFTER_NOUN.has(next)) fail('grammar', `${where}: ${tok} (a noun gap) is followed by "${next}", not a particle`);
        if (g.kind === 'time' && (i !== 0 || next !== '、')) fail('grammar', `${where}: ${tok} must start the sentence and be followed by 、`);
        return;
      }
      fixedTok.add(tok);
      if (!(tok in home)) fail('home', `${where}: "${tok}" has no meaning in home`);
    });
    if (open !== 0) fail('frames', `${where}: quotes 「 」 do not match`);
  });
  for (const [k, n] of Object.entries(most)) if (k !== 'any' && (cat[k]?.length || 0) < n) fail('gap', `${at}: uses {${k}${n}} but ${k} has only ${cat[k]?.length || 0} words`);
  const first = t[2][0].split(' ')[0];
  if (first !== '{time}' && !when.includes(first) && first !== 'シシ' && !gapOf(first)) fail('frames', `${at}: first sentence starts with "${first}": not a time word, シシ or a gap, so "その後、" may read badly before it`);
});

// ---- later, learn, when
if (!Array.isArray(later) || !later.length) fail('shape', 'RL.later must be a list of tokens');
for (const tok of later) { fixedTok.add(tok); if (!(tok in home)) fail('home', `later: "${tok}" has no meaning in home`); }
let learned = [];
try { learned = RL.learn('山'); } catch (e) { fail('shape', 'RL.learn throws: ' + e.message); }
if (!Array.isArray(learned) || !learned.includes('山')) fail('shape', 'RL.learn(w) must return a list of tokens with w in it');
else for (const tok of learned) if (tok !== '山') { fixedTok.add(tok); if (!(tok in home)) fail('home', `learn: "${tok}" has no meaning in home`); }
if (!Array.isArray(when) || !when.length) fail('shape', 'RL.when must be a list of tokens');
for (const tok of when) if (!(tok in home) && !(tok in gloss)) fail('home', `when: "${tok}" has no meaning`);
for (const tok of when) if (hasKanji(tok) && !kana[tok]) fail('kana', `when: "${tok}" has no reading`);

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

// ---- report
console.log('Categories: ' + CATS.map(k => `${k} ${cat[k]?.length ?? 0}`).join(', '));
console.log(`Frames: ${T.length} (${T.reduce((n, t) => n + t[2].length, 0)} sentences), fixed words: ${[...fixedTok].filter(t => !PUNCT.has(t)).length}, readings: ${Object.keys(kana).length}`);
if (fails.length) { console.log(`\n${fails.length} FAILURE${fails.length > 1 ? 'S' : ''}:`); for (const f of fails) console.log('  ' + f); }
else console.log('0 failures');

// ---- sample stories, filled the way the app fills them (same people and animals in every scene)
let s = seed >>> 0;
const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const anyPool = [...new Set(CATS.filter(k => NOUN.has(k)).flatMap(k => cat[k] || []))];
const fillFrame = (tpl, taken, keep) => {
  const fill = {};
  for (const line of tpl[2]) for (const m of line.matchAll(/\{(\w+)\}/g)) {
    const slot = m[1]; if (fill[slot]) continue;
    if (keep[slot]) { fill[slot] = keep[slot]; continue; }
    const kind = slot.replace(/\d+$/, ''), w = shuffle(kind === 'any' ? anyPool : cat[kind] || []).find(w => !taken.has(w));
    if (!w) return null;
    fill[slot] = w; taken.add(w);
    if (/^(person|animal)/.test(slot)) keep[slot] = w;
  }
  return fill;
};
const story = tpls => {
  const taken = new Set(), keep = {}, lines = [];
  tpls.forEach((tpl, i) => {
    const fill = fillFrame(tpl, taken, keep); if (!fill) return;
    const ls = tpl[2].map(line => line.split(' ').map(t => t.replace(/^\{(\w+)\}$/, (_, k) => fill[k])));
    if (i && !tpl[2][0].startsWith('{time}') && !when.includes(ls[0][0])) ls[0] = [...later, ...ls[0]];
    lines.push(...ls);
  });
  return lines;
};
const show = toks => toks.map(t => hasKanji(t) ? `${t}(${kana[t] || '?'})` : t).join('');
if (showAll) {
  console.log(`\nEvery frame once (seed ${seed}); a lead-in is shown where the app would add one:`);
  for (const tpl of shuffle(T)) {
    const ls = story([T[0], tpl]).slice(T[0][2].length);
    console.log(`\n-- ${tpl[0]} / ${tpl[1]}`);
    for (const l of ls) console.log('  ' + l.join(''));
  }
} else {
  console.log(`\nSample stories (seed ${seed}):`);
  for (let n = 1; n <= 3; n++) {
    const tpls = shuffle(T).slice(0, 2);
    console.log(`\nStory ${n}: ${tpls.map(t => `${t[0]} (${t[1]})`).join(' + ')}`);
    for (const l of story(tpls)) { console.log('  ' + l.join('')); console.log('    ' + show(l)); }
  }
}
process.exitCode = fails.length ? 1 : 0;
