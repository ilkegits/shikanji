// Checks the grammar notes the Read tab's Grammar pages draw.
//   node tools/grammar/check.mjs                 every level file in grammar/
//   node tools/grammar/check.mjs <file.json>...  loose files: a level file, or a bare array of notes (a part being written)
// Every note must have the fields the pages draw, in the right shape. See tools/grammar/README.md for the format.
import fs from 'fs';
const LANG = 'ja';   // 'ja' (ShiKanji, JLPT N5-N1) or 'ko' (ShiHangul, TOPIK 1-6)
const JA = LANG === 'ja';
const FILES = JA ? ['n5', 'n4', 'n3', 'n2', 'n1'] : ['topik1', 'topik2', 'topik3', 'topik4', 'topik5', 'topik6'];
const KINDS = ['t', 'w', 'v', 'o', 'x'];
const ID = JA ? /^n[1-5]-[a-z0-9-]+$/ : /^t[1-6]-[a-z0-9-]+$/;
const HAN = /[\p{Script=Han}々〆]/u, KANA_ONLY = /^[぀-ヿー]+$/, HANGUL = /[가-힣]/, JAMO = /[ㄱ-ㆎ]/;

/* ----- Japanese: readings in brackets after each run of kanji (食[た]べます), and romaji that matches them ----- */
const RB = /([\p{Script=Han}々〆ヶ]+)\[([^\]]+)\]/gu;
const bare = s => JA ? String(s || '').replace(RB, '$1') : String(s || '');
const kanaOf = s => String(s || '').replace(RB, '$2');
function furiProblems(s) {   // every kanji needs a kana reading right after its run
  const out = []; s = String(s || '');
  for (const m of s.matchAll(RB)) if (!KANA_ONLY.test(m[2])) out.push(`reading "${m[2]}" of ${m[1]} is not kana`);
  const rest = s.replace(RB, '');
  const k = rest.match(/[\p{Script=Han}々〆]+/gu); if (k) out.push(`kanji without a reading: ${[...new Set(k)].join(' ')} (write 食[た]べる)`);
  if (/[\[\]]/.test(rest)) out.push('stray [ or ]');
  return out;
}
// the app's own romaji (index.html, romaji()), to compare a line's romaji with its kana
const ROMA_T = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ゔ: 'vu', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa' };
const ROMA_F = { ふ: 'f', ゔ: 'v', て: 't', で: 'd', う: 'w', し: 'sh', ち: 'ch', じ: 'j', と: 't', ど: 'd' };
const toHira = s => (s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
function romaPlain(kana) {   // romaji with no long marks: every kana written out (とうきょう: toukyou, コーヒー: koohii)
  const k = [...toHira(kana)]; let out = '', dbl = false;
  for (let i = 0; i < k.length; i++) {
    const c = k[i], n = k[i + 1]; let r;
    if (c === 'っ') { dbl = true; continue; }
    if (c === 'ー') { out += /[aiueo]$/.exec(out)?.[0] || ''; continue; }
    if (n && 'ゃゅょ'.includes(n) && c !== 'い' && ROMA_T[c]?.endsWith('i')) { const b = ROMA_T[c].slice(0, -1); r = /^(sh|ch|j)$/.test(b) ? b + ROMA_T[n][1] : b + ROMA_T[n]; i++; }
    else if (n && 'ぁぃぅぇぉ'.includes(n) && ROMA_F[c]) { r = ROMA_F[c] + ROMA_T[n]; i++; }
    else r = ROMA_T[c];
    if (r == null) { dbl = false; continue; }   // not kana: left out
    if (dbl) { out += r.startsWith('ch') ? 't' : r[0]; dbl = false; }
    out += r;
  }
  return out;
}
// both sides brought to one plain shape: no long marks, a long vowel counted once
const squash = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '').replace(/ou/g, 'o').replace(/([aiueo])\1+/g, '$1');
function roProblem(jp, ro) {
  const a = squash(romaPlain(kanaOf(jp))), b = squash(ro || '');
  // は said wa, へ said e, as particles: either reading passes
  const re = new RegExp('^' + a.replace(/ha/g, '(?:ha|wa)').replace(/he/g, '(?:he|e)') + '$');
  return re.test(b) ? '' : `romaji does not match the kana: "${ro}" vs "${romaPlain(kanaOf(jp))}"`;
}

const args = process.argv.slice(2);
const files = args.length ? args : FILES.map(f => new URL(`../../grammar/${f}.json`, import.meta.url));
let bad = 0, total = 0; const ids = new Set();
for (const f of files) {
  const name = String(f).split(/[\\/]/).pop();
  if (!fs.existsSync(f)) { console.log(`${name}: no file yet`); continue; }
  const err = (id, m) => { bad++; console.log(`${name} ${id}: ${m}`); };
  let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err('-', 'not valid JSON: ' + e.message); continue; }
  const part = Array.isArray(d), notes = part ? d : d.notes;
  if (!part) {
    const lv = FILES.indexOf(name.replace('.json', '')) + 1;
    if (d.level !== lv || !d.name || !d.sample || !Array.isArray(notes)) { err('-', `needs level (${lv}), name, sample, notes`); continue; }
    if (notes.length < 14 || notes.length > 36) err('-', `has ${notes.length} notes (14-36 wanted)`);
    const want = JA ? `n${6 - lv}-` : `t${lv}-`; for (const n of notes) if (!String(n.id).startsWith(want)) err(n.id, `id must start with ${want}`);
    const seen = new Set(); let prev = null;   // a section's notes follow each other
    for (const n of notes) { if (n.tag !== prev) { if (seen.has(n.tag)) err(n.id, `section "${n.tag}" comes back after another section`); seen.add(n.tag); prev = n.tag; } }
  }
  for (const n of notes) {
    total++;
    const id = n.id || '?', E = m => err(id, m), all = JSON.stringify(n);
    if (!ID.test(id)) E(`id must look like ${JA ? 'n5-some-name' : 't1-some-name'}`);
    if (ids.has(id)) E('id used twice'); ids.add(id);
    for (const k of ['title', 'tag', 'rule']) if (typeof n[k] !== 'string' || !n[k].trim()) E(`needs ${k}`);
    const fu = (s, where) => { if (JA) for (const p of furiProblems(s)) E(`${where}: ${p}`); else if (HAN.test(String(s || ''))) E(`${where}: no Hanja or kanji`); };
    if ([...bare(n.title || '')].length > 46) E('title is longer than 46 letters');
    if ((n.tag || '').length > 22) E('tag (the section name) is longer than 22 letters');
    if ((n.rule || '').length > 340) E(`rule is ${n.rule.length} letters long (340 at most): keep it to 1-3 plain sentences`);
    fu(n.title, 'title'); fu(n.rule, 'rule');
    if (/<(?!\/?[bu]>)/.test(n.rule || '')) E('rule: only <b> and <u> marks');
    // the pattern: 2-5 coloured tiles. [kind, label, hint] is a slot you fill in; [kind, label, "", word, reading] is a fixed grammar word
    const P = n.pattern;
    if (!Array.isArray(P) || P.length < 2 || P.length > 5 || P.some(p => !Array.isArray(p) || p.length < 3 || p.length > 5 || !KINDS.includes(p[0]) || !p[1] || typeof p[2] !== 'string')) E('pattern: 2-5 of [kind, label, hint] or [kind, label, "", word, reading]');
    else for (const p of P) {
      if (p[1].length > 16) E(`pattern label "${p[1]}" is longer than 16 letters (it will not fit)`);
      fu(p[1], 'pattern label'); fu(p[2], 'pattern hint');
      if (p.length === 3) { if (!p[2]) E(`slot "${p[1]}" needs a short hint`); if ([...bare(p[2])].length > 22) E(`hint "${p[2]}" is longer than 22 letters`); continue; }
      if (p[2] !== '') E(`fixed word "${p[3]}": the third item must be ""`);
      if (!p[3] || [...bare(p[3])].length > 12) E(`fixed word "${p[3]}" is missing or longer than 12 characters`);
      fu(p[3], 'pattern word');
      if (JA) { if (!p[4] || !/^[a-zāīūēō' \/().~…-]+$/i.test(p[4])) E(`fixed word "${p[3]}" needs its romaji as the fifth item`);
        else if (!/[\/(~…]/.test(p[3] + p[4]) && roProblem(p[3], p[4])) E(`pattern word ${p[3]}: ${roProblem(p[3], p[4])}`); }
      else { if (!HANGUL.test(p[3]) && !JAMO.test(p[3])) E(`fixed word "${p[3]}" has no Korean in it`);
        if (JAMO.test(p[3]) && !p[4]) E(`fixed word "${p[3]}" has a bare letter: give its romanization as the fifth item`);
        if (p[4] != null && !/^[a-z' \/().~…-]+$/i.test(p[4])) E(`fixed word "${p[3]}": the fifth item is its romanization in Latin letters`); }
    }
    const kinds = new Set((Array.isArray(P) ? P : []).map(p => p[0]));
    // the table of forms (a word changing its ending): optional
    const T = n.table;
    if (T != null) {
      if (!T.title || !Array.isArray(T.cols) || T.cols.length < 2 || T.cols.length > 4 || !Array.isArray(T.rows) || T.rows.length < 2 || T.rows.length > 10) E('table: {title, cols: 2-4 headings, rows: 2-10, note?}');
      else {
        if (T.title.length > 30) E('table title is longer than 30 letters');
        if (T.cols.some((c, i) => typeof c !== 'string' || !c && i || c.length > 18)) E('table headings: short words, 18 letters at most');
        const max = T.cols.length === 2 ? 22 : T.cols.length === 3 ? 13 : 9;
        for (const r of T.rows) { if (!Array.isArray(r) || r.length !== T.cols.length || r.some(c => typeof c !== 'string' || !c)) { E('a table row does not have one cell for each heading'); continue; }
          for (const c of r) { fu(c, 'table'); if (/<(?!\/?b>)/.test(c)) E(`table cell "${c}": only <b> marks`);
            const w = [...bare(c).replace(/<\/?b>/g, '')].reduce((a, ch) => a + (/[ᄀ-￿]/.test(ch) ? 1 : .55), 0); if (w > max) E(`table cell "${bare(c)}" is too wide for ${T.cols.length} columns (${w.toFixed(1)} of ${max})`); } }
        if (T.note != null) { if (typeof T.note !== 'string' || T.note.length > 220) E('table note: one or two short sentences'); fu(T.note, 'table note'); }
      }
    }
    if (n.extra != null) { const X = n.extra;
      if (!X.title || !X.text || X.title.length > 34 || X.text.length > 300 || X.ladder && (!Array.isArray(X.ladder) || X.ladder.length < 2 || X.ladder.length > 6)) E('extra: {title (34 letters at most), text (300 at most), ladder? (2-6)}');
      fu(X.text, 'extra'); for (const w of X.ladder || []) fu(w, 'extra ladder'); }
    // examples: 3-5 of {p: [[text, kind], ...], en} (Japanese: also ro, the line in romaji); kind "" leaves a piece plain
    const X = n.examples, sents = [];
    if (!Array.isArray(X) || X.length < 3 || X.length > 5) E('examples: 3-5 of them');
    else for (const [i, x] of X.entries()) { const W = `example ${i + 1}`;
      if (!x || !Array.isArray(x.p) || !x.p.length || !x.en || x.p.some(c => !Array.isArray(c) || c.length !== 2 || typeof c[0] !== 'string' || !c[0] || c[1] !== '' && !kinds.has(c[1]))) { E(`${W}: {p: [[text, kind from the pattern or ""]], en}`); continue; }
      const jp = x.p.map(c => c[0]).join(''); sents.push(bare(jp)); fu(jp, W);
      if (x.p.filter(c => c[1]).length < 2) E(`${W} colours fewer than two pieces of the pattern`);
      if (x.p.some(c => /[<>{}]/.test(c[0]))) E(`${W}: no markup inside the pieces`);
      if (x.p.some(c => c[1] && /^\s|\s$/.test(c[0]))) E(`${W}: a coloured piece starts or ends with a space (put the space in a plain piece)`);
      if (JA) { if (/[ 　]/.test(jp)) E(`${W}: Japanese is written without spaces`);
        if (!/[。？！」]$/.test(jp)) E(`${W}: end the sentence with 。 ？ or ！`);
        if (!x.ro) E(`${W} needs ro (the line in romaji)`);
        else { if (!/^[A-Za-zāīūēōĀĪŪĒŌ' ,.?!"“”’-]+$/.test(x.ro)) E(`${W}: ro has letters that are not romaji: ${x.ro}`); const p = roProblem(jp, x.ro); if (p) E(`${W}: ${p}`); } }
      else { if (!HANGUL.test(jp)) E(`${W} has no Korean in it`);
        if (/ {2}| [.,?!]|^ | $/.test(jp)) E(`${W}: spacing is off ("${jp}")`);
        if (!/[.?!]$/.test(jp)) E(`${W}: end the sentence with . ? or !`);
        if (/[。、？！]/.test(jp)) E(`${W}: use Korean punctuation (. , ? !)`);
        if (x.ro != null) E(`${W}: no ro for Korean (the app writes the romanization itself)`); }
      const marks = [...String(x.en).matchAll(/\{([a-z]):([^{}]+)\}/g)];
      if (marks.length < 2) E(`${W}: the English marks fewer than two slots, like {w:I} {v:drink} {o:tea}`);
      if (marks.some(m => !kinds.has(m[1]))) E(`${W}: the English marks a kind that is not in the pattern`);
      if (/[{}]/.test(String(x.en).replace(/\{([a-z]):([^{}]+)\}/g, ''))) E(`${W}: the English has a stray { or }`);
      if (/n't\b|'(m|re|ve|ll|d)\b|\b(it|that|he|she|what|there|here|who|where|how|let)'s\b/i.test(String(x.en).replace(/\{[a-z]:|\}/g, ''))) E(`${W}: English written in full: it is, do not, I am (not it's, don't, I'm)`);
    }
    const W = n.watch;
    if (!W || !Array.isArray(W.no) || !W.no.length || W.no.length > 2 || !Array.isArray(W.yes) || !W.yes.length || W.yes.length > 2 || !W.why) E('watch: {no: [1-2], yes: [1-2], why}');
    else { for (const z of [...W.no, ...W.yes]) { fu(z, 'watch'); if ([...bare(z)].length > 22) E(`watch line "${bare(z)}" is longer than 22 characters`); } fu(W.why, 'watch why'); if (W.why.length > 280) E('watch why is longer than 280 letters');
      if (W.no.some(z => W.yes.includes(z))) E('watch: the wrong and the right line are the same'); }
    if (!('find' in n)) E('needs find (a regex string, or null)');
    else if (n.find != null) { let re; try { re = new RegExp(n.find); } catch { E('find is not a valid regex'); }
      if (re && !sents.some(t => re.test(t))) E(`find (${n.find}) matches none of the note's own examples`);
      if (re && ['', 'あ', '가', 'a'].some(t => re.test(t))) E('find matches almost anything'); }
    if (/[—–]/.test(all)) E('no long dashes (— or –)');
    if (JA && /[가-힣]/.test(all)) E('Korean letters in a Japanese note');
    if (n.chips || n.blocks) E('chips and blocks are not used here');
    for (const k of Object.keys(n)) if (!['id', 'title', 'tag', 'rule', 'pattern', 'table', 'examples', 'extra', 'watch', 'find'].includes(k)) E(`unknown field "${k}"`);
  }
  console.log(`${name}: ${notes.length} notes checked`);
}
console.log(bad ? `${bad} problems in ${total} notes` : `all good (${total} notes)`); process.exit(bad ? 1 : 0);
