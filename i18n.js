/* ShiKanji in other languages.
   The app is written in English. This file swaps what is on screen for the phone's language, using lang/<code>.json:
   { "English text": "translation" }. A key may hold {0}, {1}… for the parts that change (numbers, words, names):
   "Lesson {0} of {1}": "Lección {0} de {1}". So an update only needs its new lines added to the four files, and no
   screen in index.html has to know about languages. English phones load nothing.
   Japanese text (lang="ja"), what people type and their own deck names are left alone. */
(() => {
  const LANGS = ['es', 'fr', 'de', 'pt', 'it'];
  let code = new URLSearchParams(location.search).get('lang');
  if (code) localStorage.setItem('shikanji.lang', code);
  code = localStorage.getItem('shikanji.lang') || (navigator.language || 'en').slice(0, 2).toLowerCase();
  /* Menu > Language (langSheet in index.html): what can be picked, what is on now, and changing it. The choice is kept on
     this device and wins over the phone's own language. The words are swapped once, before the app draws, so it restarts */
  window.SHI_LANG = {
    list: [['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'], ['pt', 'Português (Brasil)']],
    now: LANGS.includes(code) ? code : 'en',
    async set(c) {
      if (c !== 'en' && !(await fetch(`lang/${c}.json`)).ok) throw new Error('lang ' + c);   // offline: stay as it is instead of coming back in English
      localStorage.setItem('shikanji.lang', c);
      const u = new URL(location.href);
      if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(history.state, '', u); }   // a ?lang= link would win again
      location.reload();
    },
  };
  if (!LANGS.includes(code)) return;
  let dict = null;
  try {   // read before the app draws, so no English flashes first
    const r = new XMLHttpRequest(); r.open('GET', `lang/${code}.json`, false); r.send();
    if (r.status === 200 || r.status === 0) dict = JSON.parse(r.responseText);
  } catch { }
  if (!dict) return;
  window.SHI_DIR = `lang/${code}/`;   // whole translated files (grammar notes)
  document.documentElement.lang = code === 'pt' ? 'pt-BR' : code;

  // word meanings and example sentences (tools/i18n/words.mjs): large, so they arrive just after the first screen
  const words = {};
  window.SHI_WORDS = Promise.all(['words', 'sentences'].map(f => fetch(`lang/${code}/${f}.json`).then(r => r.ok ? r.json() : {}).then(o => Object.assign(words, o)).catch(() => {})))
    .then(() => { if (document.body) walk(document.body); });

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = Object.keys(dict).filter(k => /\{\d\}/.test(k) && k.replace(/<[^>]*>|\{\d\}|[^A-Za-z]/g, '').length >= 3 && !/\}(ing|ed|ly)\b/.test(k))   // never one that would match anything
    .sort((a, b) => b.replace(/\{\d\}/g, '').length - a.replace(/\{\d\}/g, '').length)   // the most exact one first
    .map(k => {
      const order = [];
      const re = new RegExp('^' + k.split(/\{(\d)\}/).map((p, i) => i % 2 ? (order.push(p), '(.+?)') : esc(p)).join('') + '$', 's');
      return { re, order, to: dict[k] };
    });

  const ours = new Set();   // what this file has written, so it is never looked up again
  const misses = window.SHI_MISSES = new Set();   // English still on screen: the list of what to translate next
  const part = x => x.includes(' · ') && !Object.hasOwn(dict, x) ? x.split(' · ').map(part).join(' · ') : look(x) ?? x;
  // "Friday 25 December", "DECEMBER", "1 December 2026": the app writes dates in English, so say them in the phone's words
  const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const DAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const DATE = new RegExp(`^(?:(${DAY.join('|')}),? )?(?:(\\d{1,2}) )?(${MON.join('|')})(?: (\\d{4}))?$|^(${DAY.join('|')})$`, 'i');
  function date(s) {
    const m = DATE.exec(s);
    if (!m) return null;
    const [, wd, d, mon, y, alone] = m, say = o => {
      const at = alone ? new Date(2026, 1, 1 + DAY.indexOf(alone.toLowerCase())) : new Date(+y || new Date().getFullYear(), MON.indexOf(mon.toLowerCase()), +d || 1);
      return at.toLocaleDateString(code === 'pt' ? 'pt-BR' : code, o);
    };
    const out = alone ? say({ weekday: 'long' }) : say({ weekday: wd ? 'long' : undefined, day: d ? 'numeric' : undefined, month: 'long', year: y ? 'numeric' : undefined });
    return s === s.toUpperCase() ? out.toUpperCase() : out;
  }
  let from = '';   // the translated line the last answer came from, with its {0} still in
  function look(s) {
    if (ours.has(s) || window.SHI_LANG.mine?.(s)) return null;   // mine: a card already written in this language (index.html)
    if (Object.hasOwn(dict, s)) return from = dict[s];
    const meaning = (s.length > 1 || s === 'I');   // a lone letter is a button ("Aa"), not the word "a"
    if (meaning && Object.hasOwn(words, s)) return words[s];
    if (meaning && s.includes('; ')) { const m = s.split('; '); if (m.every(x => Object.hasOwn(words, x))) return m.map(x => words[x]).join('; '); }
    const when = date(s);
    if (when) return when;
    if (/[āáǎàēěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s)) return s.includes(' · ') ? part(s) : null;   // pinyin: "péng you" is not English "you", but "tài bàng le · Great job!" is half English
    for (const p of patterns) {
      const m = p.re.exec(s);
      if (m) { const out = p.to.replace(/\{(\d)\}/g, (_, n) => part(m[p.order.indexOf(n) + 1])); from = p.to; return out; }
    }
    if (s.includes(' · ') && s.split(' · ').some(x => Object.hasOwn(dict, x))) return part(s);
    if (/[A-Za-z]{2}/.test(s)) misses.add(s);
    return null;
  }
  // readings in Latin letters (pinyin, romaji) can spell English words ("he", "made"): where they stand, nothing is translated
  const READING = '.wp,.ry,.rm,.qb-top,.py,.qb-py,.crow-py,.wr-py,.tk-py,.rpop-py,.les-py,.hkw-py,.hk-py,.hdx-wpy,.hdx-py,.fc-py,.compose-py,[class*="hdx-ro"],rt';
  function translate(s) {
    const t = s.trim().replace(/\s+/g, ' ');
    if (!t) return null;
    const out = look(t);
    if (out == null || out === t) return null;
    ours.add(out.trim().replace(/\s+/g, ' '));
    return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
  }

  window.SHI_T = s => look(s) ?? s;   // for text the app types out letter by letter
  const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
  const SKIP = 'script,style,textarea,[lang^="ja"],[lang^="zh"],[lang^="yue"],[translate="yes"],[contenteditable="true"],[role="textbox"]';
  const skipped = el => !el || !!el.closest(SKIP);
  // grammar notes come already translated: a piece between two bold words (Spanish "van", romaji "made") can spell an English one
  const notes = new Set();
  window.SHI_LANG.notes = o => {
    if (typeof o === 'string') o.split(/<[^>]+>|\{[a-z]:|\}/).forEach(x => (x = x.trim().replace(/\s+/g, ' ')) && notes.add(x));
    else if (o && typeof o === 'object') Object.values(o).forEach(window.SHI_LANG.notes);
  };
  const noted = n => notes.has(n.nodeValue.trim().replace(/\s+/g, ' ')) && !!n.parentElement.closest('[class*="gr-"],[class*="hd-gram"]');
  // the pieces of a line translated whole are done: "grátis do <em>ShiKanji Plus</em>" must not become "grátis fazer"
  const settled = new WeakMap();
  const settle = (el, to) => {   // only the pieces the translation itself wrote: what stands in for a {0} may still be English
    const own = to.split(/<[^>]+>/).filter(x => /\p{L}/u.test(x.replace(/\{\d\}/g, ''))).map(x => new RegExp('^' + x.trim().replace(/\s+/g, ' ').split(/\{\d\}/).map(esc).join('.+?') + '$', 's'));
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = n.nodeValue.trim().replace(/\s+/g, ' '); if (own.some(r => r.test(t))) settled.set(n, n.nodeValue); }
  };
  function text(n) {
    if (skipped(n.parentElement) || n.parentElement.closest(READING) || noted(n) || settled.get(n) === n.nodeValue) return;
    const out = translate(n.nodeValue);
    if (out != null) n.nodeValue = out;
  }
  function attrs(el) {   // a search box typed into in another language still has its own English hint
    if ((el.tagName === 'INPUT' ? el.parentElement : el).closest('[lang^="ja"],[lang^="zh"],[lang^="yue"]')) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a), out = v ? translate(v) : null;   // alt="" rewritten as itself looped for ever and froze the app
      if (out != null && out !== v) el.setAttribute(a, out);
    }
  }
  // a line with bold or italic in it is one sentence, so it is looked up whole
  const whole = el => el.firstElementChild && [...el.children].every(c => /^(B|I|EM|STRONG|BR)$/.test(c.tagName) && !c.attributes.length && !c.firstElementChild);
  function line(el) {
    if (!whole(el) || skipped(el) || el.closest(READING)) return;
    const html = el.innerHTML, same = dict[html.trim()] === html.trim();   // same: a name such as <b>Shi</b>Hangul
    from = '';
    const out = translate(html), to = from;
    if (out != null) el.innerHTML = out;
    if (out != null || same) settle(el, same ? html : to);
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1) return;
    attrs(root);
    line(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) n.nodeType === 3 ? text(n) : (attrs(n), line(n));
  }
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') text(m.target);
      else attrs(m.target);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener('DOMContentLoaded', () => walk(document.body));
})();
