"""Build ShiKanji's data files from open Japanese sources.

Sources (not stored in the repo; download them into one folder first, see tools/README-data.md):
  jmdict-examples-eng-*.json, kanjidic2-en-*.json   jmdict-simplified (EDRDG JMdict / KANJIDIC2, CC BY-SA 4.0), in <src>/x/
  n1.csv .. n5.csv        JLPT word lists by Jonathan Waller (tanos.co.uk, CC BY) with JMdict ids (stephenmk/yomitan-jlpt-vocab)
  kanji-data.json         kanji JLPT levels N5-N1 (davidluzgouveia/kanji-data, MIT; levels from Waller's lists)
  JmdictFurigana.json     which kana belongs to which kanji in a word (Doublevil/JmdictFurigana, CC BY-SA 4.0)
  graphicsJa.txt, graphicsJaKana.txt, dictionaryJa.txt   stroke shapes, stroke order and parts (animCJK, Arphic PL / LGPL)
  sentence-readings.json  optional, made by tools/build_sentence_readings.py: the kana reading of each example sentence

Usage:  python -X utf8 tools/build_data.py <src folder> [what ...]      what = dict jlpt kanji sentences parts strokes (default: all)

Output (the app keeps ShiHanzi's column order, so "word, reading, meanings" stands where "hanzi, pinyin, meanings" stood):
  dict/ja-en.tsv     word <TAB> reading in kana <TAB> meanings ("; " between them), most common first
  dict/jlpt.tsv      level (5 = N5 .. 1 = N1) <TAB> word <TAB> reading <TAB> meanings <TAB> furigana (食:た,物:もの)
  dict/kanji.tsv     kanji <TAB> JLPT level (0 = none) <TAB> school grade <TAB> strokes <TAB> newspaper rank <TAB> on readings
                     <TAB> kun readings <TAB> meanings, then one field per example word: reading it shows|word|kana|meaning
  dict/sentences.tsv kanji <TAB> japanese <TAB> english <TAB> tatoeba id <TAB> reading in kana <TAB> words for romaji
  dict/parts.tsv     kanji <TAB> layout and parts <TAB> hint groups (part and its strokes, 0-based)
  strokes/<hex code point>.json   one file per character, in Hanzi Writer's format { strokes, medians }
"""
import csv, glob, io, json, os, re, sys

src = sys.argv[1]
what = set(sys.argv[2:]) or {'dict', 'jlpt', 'kanji', 'sentences', 'parts', 'strokes'}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = lambda *p: os.path.join(ROOT, *p)
one = lambda pat: sorted(glob.glob(os.path.join(src, pat)))[-1]
rd = lambda p: json.load(io.open(p, encoding='utf-8-sig'))

KANJI = re.compile(r'[㐀-鿿豈-﫿々〆]')
is_kanji = lambda c: bool(KANJI.match(c))
has_kanji = lambda s: bool(KANJI.search(s))
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
kata = lambda s: ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in s)

MAX_GLOSS, MAX_PER_SENSE, MAX_CHARS = 5, 2, 110
BAD_K = {'sK', 'iK', 'oK', 'rK', 'io'}       # search-only, irregular, outdated and rare spellings
BAD_R = {'sk', 'ik', 'ok', 'rk'}
# usually written in kana by the dictionary's count, but learners meet the kanji early and often
KEEP_KANJI = {'分かる', '出来る', '所', '易しい', '付ける', '下さい', '美味しい', '可愛い', '綺麗', '沢山', '大丈夫', '一杯', '色々', '面白い'}

print('reading JMdict…', flush=True)
J = rd(one('x/jmdict-examples-eng-*.json'))
WORDS = J['words']
BY_ID = {w['id']: w for w in WORDS}


def clean(t):
    return re.sub(r'\s+', ' ', t.replace('\t', ' ').replace('|', '/')).strip()


def glosses(w, cap=MAX_CHARS, most=MAX_GLOSS):
    res, n = [], 0
    for s in w['sense']:
        k = 0
        for g in s['gloss']:
            t = clean(g['text'])
            if not t or t in res:
                continue
            if len(res) >= most or n + len(t) > cap and res:
                return res
            res.append(t); n += len(t) + 2; k += 1
            if k >= MAX_PER_SENSE:
                break
    return res


def forms(w):
    """(written form, reading, usually-kana) for the entry's everyday spelling, then its other spellings"""
    ks = [k for k in w['kanji'] if not (set(k['tags']) & BAD_K)]
    rs = [r for r in w['kana'] if not (set(r['tags']) & BAD_R)] or w['kana']
    uk = bool(w['sense']) and 'uk' in w['sense'][0]['misc']
    def reading(kt):
        for r in rs:
            a = r.get('appliesToKanji', ['*'])
            if '*' in a or kt in a:
                return r['text']
        return rs[0]['text']
    res = []
    if ks and (not uk or ks[0]['text'] in KEEP_KANJI):
        res.append((ks[0]['text'], reading(ks[0]['text']), 0))
        for k in ks[1:]:
            res.append((k['text'], reading(k['text']), 1 if k['common'] else 2))
        if uk:
            res.append((rs[0]['text'], rs[0]['text'], 1))
    else:
        r0 = next((r for r in rs if not ks or r.get('appliesToKanji') != []), rs[0])
        res.append((r0['text'], r0['text'], 0))
        for r in rs:
            if r is not r0 and r['common'] and not ks:
                res.append((r['text'], r['text'], 1))
        for k in ks:
            res.append((k['text'], reading(k['text']), 1 if k['common'] else 2))
    return res


# ---- JLPT lists ----
print('JLPT lists…', flush=True)
FURI = {}
for f in rd(os.path.join(src, 'JmdictFurigana.json')):
    FURI[(f['text'], f['reading'])] = f['furigana']


def furi(word, reading):
    f = FURI.get((word, reading))
    if not f:
        return ''
    return ','.join(f"{x['ruby']}:{x['rt']}" for x in f if x.get('rt'))


JL, JL_SEEN, JL_ID = [], set(), {}
for n in (5, 4, 3, 2, 1):
    for r in csv.DictReader(io.open(os.path.join(src, f'n{n}.csv'), encoding='utf-8')):
        w = BY_ID.get(r['jmdict_seq'])
        kana, kanji = r['kana'].strip(), r['kanji'].strip()
        word = kanji or kana
        if w and kanji:
            ks = {k['text']: k for k in w['kanji']}
            uk = 'uk' in w['sense'][0]['misc']
            k = ks.get(kanji)
            if '御' in kanji:      # 朝御飯 is written 朝ご飯
                for alt in (kanji.replace('御', 'ご'), kanji.replace('御', 'お')):
                    if alt in ks and ks[alt]['common']:
                        word = alt; k = ks[alt]; break
            if k is not None and (set(k['tags']) & BAD_K or not k['common']):
                better = next((x for x in w['kanji'] if x['common'] and not (set(x['tags']) & BAD_K)), None)
                if better:
                    word = better['text']       # 明い -> 明るい
            if uk and word not in KEEP_KANJI and kanji not in KEEP_KANJI:
                word = kana
        en = '; '.join(clean(x) for x in re.split(r'[,;]\s*', r['waller_definition']) if clean(x))
        if w and (not en or len(en) < 2):
            en = '; '.join(glosses(w, 60)[:3])
        if not en or (word, kana) in JL_SEEN:
            continue
        JL_SEEN.add((word, kana))
        JL.append((n, word, kana, en, furi(word, kana) if has_kanji(word) else ''))
        if w:
            JL_ID.setdefault(w['id'], (n, len(JL)))
# Everyday words Waller's lists leave out altogether, with the level given by hand (2026-12-25)
for n, word, kana, en in [(5, '父', 'ちち', 'father; dad'), (5, '母', 'はは', 'mother; mum'), (5, '顔', 'かお', 'face'), (4, '野球', 'やきゅう', 'baseball'),
                          (4, '失礼', 'しつれい', 'rude; excuse me'), (4, '専門', 'せんもん', 'specialty; field of study'), (3, '迷う', 'まよう', 'to get lost; to hesitate')]:
    if (word, kana) not in JL_SEEN:
        JL_SEEN.add((word, kana))
        JL.append((n, word, kana, en, furi(word, kana)))
if 'jlpt' in what:
    with io.open(out('dict', 'jlpt.tsv'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('# JLPT word lists N5-N1 (5 = N5, the first level): Jonathan Waller\'s lists (tanos.co.uk, CC BY) matched to JMdict by yomitan-jlpt-vocab (CC BY-SA 4.0); readings and spellings JMdict (EDRDG, CC BY-SA 4.0); furigana JmdictFurigana. There is no official JLPT word list; these are the lists most learners use. Built by tools/build_data.py\n')
        for r in JL:
            f.write('\t'.join(str(x) for x in r) + '\n')
    print('  jlpt.tsv', len(JL), {n: sum(1 for r in JL if r[0] == n) for n in (5, 4, 3, 2, 1)})

# ---- the dictionary ----
PRI1, PRI2 = {'news1', 'ichi1', 'spec1', 'gai1'}, {'news2', 'ichi2', 'spec2', 'gai2'}


def rank(w):
    if w['id'] in JL_ID:
        n, i = JL_ID[w['id']]
        return (5 - n) * 4000 + i * 0.1
    common = any(k['common'] for k in w['kanji']) or any(k['common'] for k in w['kana'])
    arch = any(set(s['misc']) & {'arch', 'obs', 'rare', 'obsc'} for s in w['sense'][:1])
    return (30000 if common else 60000) + (20000 if arch else 0)


RANKED = None
if what & {'dict', 'kanji'}:
    print('dictionary…', flush=True)
    rows = []
    for i, w in enumerate(WORDS):
        r0 = rank(w)
        if r0 >= 80000:
            continue        # old or rare words that are not common: left out, the file is for learners (and half the size)
        g = glosses(w) if r0 < 60000 else glosses(w, 64, 3)
        if not g:
            continue
        for word, reading, low in forms(w):
            if low == 2 and r0 >= 30000:
                continue    # a rare spelling of a word that is on no JLPT list
            rows.append((r0 + low * 70000, i, word, reading, '; '.join(g)))
    rows.sort(key=lambda r: (r[0], r[1]))
    RANKED = rows
    if 'dict' in what:
        seen = set()
        with io.open(out('dict', 'ja-en.tsv'), 'w', encoding='utf-8', newline='\n') as f:
            f.write('# JMdict (EDRDG, edrdg.org, CC BY-SA 4.0) via jmdict-simplified; JLPT words first (N5 to N1), then common words, then the rest. Built by tools/build_data.py\n')
            n = 0
            for _, _, word, reading, en in rows:
                if (word, reading, en) in seen:
                    continue
                seen.add((word, reading, en)); n += 1
                f.write(f'{word}\t{reading}\t{en}\n')
        print('  ja-en.tsv', n, os.path.getsize(out('dict', 'ja-en.tsv')))

# ---- kanji ----
VOICED = dict(zip('かきくけこさしすせそたちつてとはひふへほ', 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'))
PVOICED = dict(zip('はひふへほ', 'ぱぴぷぺぽ'))


def variants(r):
    """the shapes a reading takes inside words: がく -> がっ, かい -> がい, はつ -> ぱつ"""
    v = {r}
    if len(r) > 1 and r[-1] in 'つくちき':
        v.add(r[:-1] + 'っ')
    for x in list(v):
        if x[0] in VOICED:
            v.add(VOICED[x[0]] + x[1:])
        if x[0] in PVOICED:
            v.add(PVOICED[x[0]] + x[1:])
    return v


KD = None
if what & {'kanji', 'sentences', 'parts', 'strokes'}:
    KDIC = rd(one('x/kanjidic2-en-*.json'))['characters']
    KLV = rd(os.path.join(src, 'kanji-data.json'))
    KD = {}
    for c in KDIC:
        ch = c['literal']
        on, kun, mean = [], [], []
        for g in (c.get('readingMeaning') or {}).get('groups', []):
            for r in g['readings']:
                if r['type'] == 'ja_on': on.append(r['value'])
                elif r['type'] == 'ja_kun': kun.append(r['value'])
            mean += [clean(m['value']) for m in g['meanings'] if m['lang'] == 'en']
        m = c['misc']
        KD[ch] = dict(on=on, kun=kun, mean=mean, grade=m.get('grade') or 0, strokes=(m.get('strokeCounts') or [0])[0],
                      freq=m.get('frequency') or 0, n=(KLV.get(ch) or {}).get('jlpt_new') or 0)

if 'kanji' in what:
    print('kanji…', flush=True)
    # example words for each reading, from the ranked dictionary (JLPT words first)
    EX, EXR = {}, {}
    seenw = set()
    for sc, _, word, reading, en in RANKED:
        if sc >= 60000 or (word, reading) in seenw or not has_kanji(word) or len(word) > 5:
            continue
        seenw.add((word, reading))
        f = FURI.get((word, reading))
        if not f:
            continue
        for seg in f:
            rt, ruby = seg.get('rt'), seg['ruby']
            if not rt:
                continue
            for ch in ruby:
                if ch not in KD:
                    continue
                d = KD[ch]; key = None
                if len(ruby) == 1:
                    h = hira(rt)
                    for o in d['on']:
                        if h in variants(hira(o)):
                            key = o; break
                    if not key:
                        for k in d['kun']:
                            stem = k.replace('-', '').split('.')[0]
                            if h in variants(stem):
                                key = k; break
                key = key or '*'
                lst = EX.setdefault(ch, {}).setdefault(key, [])
                EXR.setdefault((ch, key), sc)       # how everyday this reading's best word is
                if len(lst) < 4 and all(x[0] != word for x in lst):
                    lst.append((word, reading, '; '.join(en.split('; ')[:2])))
    keep = [ch for ch, d in KD.items() if d['n'] or d['grade'] or d['freq'] or ch in EX]
    keep.sort(key=lambda ch: (-(KD[ch]['n'] or 0) if KD[ch]['n'] else 9, KD[ch]['freq'] or 9999, KD[ch]['grade'] or 99))
    with io.open(out('dict', 'kanji.tsv'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('# KANJIDIC2 (EDRDG, CC BY-SA 4.0) via jmdict-simplified; JLPT levels N5-N1 after Jonathan Waller\'s lists (kanji-data, MIT); example words JMdict, grouped by the reading they show (JmdictFurigana). Built by tools/build_data.py\n')
        for ch in keep:
            d = KD[ch]
            ex = []
            # the readings everyday words use come first (食: た.べる before く.う), the rest keep the dictionary's order
            byuse = lambda keys: sorted(dict.fromkeys(keys), key=lambda k: EXR.get((ch, k), 1e9))
            d['on'], d['kun'] = byuse(d['on']), byuse(d['kun'])
            order = d['on'] + d['kun'] + ['*']
            for key in order:
                for w, r, en in EX.get(ch, {}).get(key, []):
                    ex.append(f'{key}|{w}|{r}|{en}')
            f.write('\t'.join([ch, str(d['n']), str(d['grade']), str(d['strokes']), str(d['freq']), '、'.join(d['on']), '、'.join(d['kun']),
                               '; '.join(d['mean'][:6])] + ex) + '\n')
    print('  kanji.tsv', len(keep), os.path.getsize(out('dict', 'kanji.tsv')), {n: sum(1 for c in keep if KD[c]['n'] == n) for n in (5, 4, 3, 2, 1)})

# ---- example sentences ----
if 'sentences' in what:
    print('sentences…', flush=True)
    PER = 3
    sents = {}
    for w in WORDS:
        for s in w['sense']:
            for e in s.get('examples', []):
                ja = next((x['text'] for x in e['sentences'] if x['lang'] == 'jpn'), '')
                en = next((x['text'] for x in e['sentences'] if x['lang'] == 'eng'), '')
                if ja and en and 5 <= len(ja) <= 22 and len(en) <= 70:
                    sents[ja] = (en, e['source']['value'])
    lv = lambda ch: 6 - KD[ch]['n'] if ch in KD and KD[ch]['n'] else 7     # 1 = N5 .. 5 = N1, 7 = not on the lists
    try:
        READ = rd(os.path.join(src, 'sentence-readings.json'))
    except OSError:
        READ = {}
    best = {}
    for ja, (en, tid) in sents.items():
        ks = [c for c in ja if is_kanji(c) and c != '々']
        if not ks:
            continue
        need = max(lv(c) for c in ks)
        for ch in set(ks):
            best.setdefault(ch, []).append((max(need - lv(ch), 0), abs(len(ja) - 11), ja, en, tid))
    n = 0
    with io.open(out('dict', 'sentences.tsv'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('# Example sentences from Tatoeba (tatoeba.org, CC BY 2.0 FR) as linked from JMdict (the Tanaka corpus); readings by tools/build_sentence_readings.py. Built by tools/build_data.py\n')
        for ch in sorted(best, key=lambda c: (lv(c), KD[c]['freq'] or 9999)):
            if lv(ch) > 5:
                continue
            for _, _, ja, en, tid in sorted(best[ch])[:PER]:
                rb, tk = READ.get(ja) or ('', '')   # sentence-readings.json: tools/build_sentence_readings.py
                f.write(f'{ch}\t{ja}\t{clean(en)}\t{tid}\t{rb}\t{tk}\n'); n += 1
    print('  sentences.tsv', n)

# ---- parts and strokes (animCJK) ----
if what & {'parts', 'strokes'}:
    print('animCJK…', flush=True)
    AC = {}
    for line in io.open(os.path.join(src, 'dictionaryJa.txt'), encoding='utf-8'):
        line = line.strip()
        if line:
            d = json.loads(line); AC[d['character']] = d

IDC = {'⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2}


def acjk_leaves(s):
    """'呀⿰口.3牙4' -> ('⿰', [('口', 3), ('牙', 4)]): the layout and each part with its number of strokes, in writing order"""
    chars = list(s)
    if not chars:
        return None, []
    i, top, leaves = 1, None, []       # chars[0] is the character itself
    cur = None
    while i < len(chars):
        c = chars[i]
        if c in IDC:
            if top is None:
                top = c
            cur = None; i += 1
        elif c.isdigit():
            j = i
            while j < len(chars) and chars[j].isdigit():
                j += 1
            if cur is not None:
                leaves.append((cur, int(''.join(chars[i:j]))))
            cur = None; i = j
        elif c in '.:~\\':
            if c == '~':             # "similar" mark: the next character is another name for the same part
                i += 2 if i + 1 < len(chars) else 1
            else:
                i += 1
        else:
            cur = c; i += 1
    return top, leaves


if 'parts' in what:
    n = 0
    used = set()
    lines = []
    for ch, d in AC.items():
        if ch not in KD or not d.get('acjk'):
            continue
        top, leaves = acjk_leaves(d['acjk'])
        if not top or len(leaves) < 2:
            continue
        total = sum(k for _, k in leaves)
        if KD[ch]['strokes'] and total != KD[ch]['strokes']:
            continue
        groups, pos, order = {}, 0, []
        for part, k in leaves:
            rng = f'{pos}-{pos + k - 1}' if k > 1 else str(pos)
            if part not in groups:
                order.append(part); groups[part] = []
            groups[part].append(rng); pos += k
        tops = ''.join(dict.fromkeys(p for p, _ in leaves))
        lines.append(f"{ch}\t{top}{tops}\t{';'.join(p + ','.join(groups[p]) for p in order)}")
        used.update(order); n += 1
    with io.open(out('dict', 'parts.tsv'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('# Kanji parts and their strokes, from animCJK\'s decompositions (Arphic Public License / LGPL). Built by tools/build_data.py\n')
        f.write('\n'.join(lines) + '\n')
        for p in sorted(used):
            d = KD.get(p)
            if d:
                r = (d['kun'] or d['on'] or [''])[0].replace('-', '').replace('.', '')
                f.write(f"@\t{p}\t{r}\t{'; '.join(d['mean'][:2])}\n")
    print('  parts.tsv', n)

if 'strokes' in what:
    os.makedirs(out('strokes'), exist_ok=True)
    n = 0
    for name in ('graphicsJa.txt', 'graphicsJaKana.txt'):
        for line in io.open(os.path.join(src, name), encoding='utf-8'):
            line = line.strip()
            if not line:
                continue
            d = json.loads(line)
            ch = d['character']
            if len(ch) != 1:
                continue
            with io.open(out('strokes', f'{ord(ch):x}.json'), 'w', encoding='utf-8', newline='\n') as f:
                json.dump({'strokes': d['strokes'], 'medians': d['medians']}, f, ensure_ascii=False, separators=(',', ':'))
            n += 1
    print('  strokes', n)
