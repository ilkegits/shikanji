"""Readings for the example sentences (dict/sentences.tsv), which build_data.py leaves empty without them.

0.4.22 (ilkem: the Kanji of the day's last page should always show romaji, and the kanji in the sentences should be blue).
Each sentence is cut into words by janome (pure Python, IPADIC; `pip install janome`), and two columns are written:

  5  reading  食[た]べ物[もの]が好[す]きです。   each run of kanji, then its kana in brackets (the app puts it over them as furigana)
  6  words    食べ物|たべもの が|が 好き|すき です|です 。|。   the sentence's words for romaji: as written | its kana, one
              space between words; は and へ as particles are written わ and え, so the app's romaji() says wa and e

The app turns column 6 into romaji with its own romaji(kana, word), so the spelling rules stay in one place.

Usage:  python -X utf8 tools/build_sentence_readings.py [src folder]
        rewrites columns 5 and 6 of dict/sentences.tsv in place; with a src folder it also saves
        <src>/sentence-readings.json, which build_data.py reads when it rebuilds the sentences
"""
import io, json, os, re, sys
from janome.tokenizer import Tokenizer

HERE = os.path.dirname(os.path.abspath(__file__))
TSV = os.path.join(HERE, '..', 'dict', 'sentences.tsv')
HAN = re.compile(r'[㐀-鿿豈-﫿々〆ヶ]')
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
DAYS = {'二日': 'ふつか', '三日': 'みっか', '四日': 'よっか', '五日': 'いつか', '六日': 'むいか', '七日': 'なのか', '八日': 'ようか',
        '九日': 'ここのか', '十日': 'とおか', '十四日': 'じゅうよっか', '二十日': 'はつか', '二十四日': 'にじゅうよっか', '一人': 'ひとり', '二人': 'ふたり',
        '一日': 'いちにち', '一月': 'いちがつ', '四月': 'しがつ', '七月': 'しちがつ', '九月': 'くがつ', '四時': 'よじ', '七時': 'しちじ', '九時': 'くじ'}
NUMK = set('〇零一二三四五六七八九十百千万')
DIG = {'〇': 'ぜろ', '零': 'ぜろ', '一': 'いち', '二': 'に', '三': 'さん', '四': 'よん', '五': 'ご', '六': 'ろく', '七': 'なな', '八': 'はち', '九': 'きゅう'}
HYAKU = {'': 'ひゃく', '一': 'ひゃく', '三': 'さんびゃく', '六': 'ろっぴゃく', '八': 'はっぴゃく'}
SEN = {'': 'せん', '一': 'せん', '三': 'さんぜん', '八': 'はっせん'}


WIDE = str.maketrans('０１２３４５６７８９', '0123456789')


def kanjinum(v):
    """5 -> 五, 2000 -> 二千, 50000 -> 五万 (so a number in digits is read the same way)"""
    if v == 0: return '〇'
    out = ''
    if v >= 10000: out += kanjinum(v // 10000) + '万'; v %= 10000
    for k, u in ((1000, '千'), (100, '百'), (10, '十')):
        d = v // k
        if d: out += ('' if d == 1 else '〇一二三四五六七八九'[d]) + u
        v %= k
    return out + ('〇一二三四五六七八九'[v] if v else '')


def numread(n):
    """a number in kanji read out: 三千五百 さんぜんごひゃく, 二十 にじゅう, 一万 いちまん"""
    if n == '何': return 'なん'
    if any(c.isdigit() for c in n):
        n = re.sub(r'[0-9０-９]+', lambda m: kanjinum(int(m.group().translate(WIDE))), n)
    if not all(c in NUMK for c in n): return ''
    if all(c in DIG for c in n): return ''.join(DIG[c] for c in n)   # 二〇〇 digit by digit
    if '万' in n:
        a, b = n.split('万', 1)
        return (numread(a) if a else 'いち') + 'まん' + numread(b)
    out, d = '', ''
    for c in n:
        if c in DIG: d = c; continue
        if c == '十': out += ('' if d in ('', '一') else DIG[d]) + 'じゅう'
        elif c == '百': out += HYAKU.get(d) or DIG[d] + 'ひゃく'
        elif c == '千': out += SEN.get(d) or DIG[d] + 'せん'
        d = ''
    return out + (DIG[d] if d else '')


# a counter after a number: (its reading, the number's last word that changes the sound -> the joined reading's start)
SMALL = lambda n: n[-1] if n[-1] in DIG or n[-1] == '十' or n == '何' else ''
def counted(n, c):
    n = re.sub(r'[0-9０-９]+', lambda m: kanjinum(int(m.group().translate(WIDE))), n)
    last, head = SMALL(n), numread(n)
    stem = head[:-len(numread(last))] if last and last != '何' and head.endswith(numread(last)) else head if last != '何' else ''
    L = {'一': 'いっ', '六': 'ろっ', '八': 'はっ', '十': 'じゅっ'}
    if last == '十' and n != '十': stem, last = head[:-3], '十'   # 二十本: に + じゅっぽん
    hard = lambda soft, p, b: (stem + L[last] + p) if last in L else (stem + numread(last) + b) if last in ('三', '何') else head + soft
    R = {'本': lambda: hard('ほん', 'ぽん', 'ぼん'), '杯': lambda: hard('はい', 'ぱい', 'ばい'), '匹': lambda: hard('ひき', 'ぴき', 'びき'),
         '分': lambda: (stem + L[last] + 'ぷん') if last in L else (stem + numread(last) + 'ぷん') if last in ('三', '四', '何') else head + 'ふん',
         '回': lambda: (stem + L[last] + 'かい') if last in L else head + 'かい', '個': lambda: (stem + L[last] + 'こ') if last in L else head + 'こ',
         '冊': lambda: (stem + L[last] + 'さつ') if last in ('一', '八', '十') else head + 'さつ', '歳': lambda: 'はたち' if n == '二十' else (stem + L[last] + 'さい') if last in ('一', '八', '十') else head + 'さい',
         '週間': lambda: (stem + L[last] + 'しゅうかん') if last in ('一', '八', '十') else head + 'しゅうかん',
         '階': lambda: (stem + numread(last) + 'がい') if last in ('三', '何') else (stem + L[last] + 'かい') if last in L else head + 'かい',
         '時': lambda: stem + {'四': 'よ', '七': 'しち', '九': 'く'}.get(last, numread(last) if last else '') + 'じ' if last else head + 'じ',
         '人': lambda: stem + 'よにん' if last == '四' else head + 'にん', '年': lambda: stem + 'よねん' if last == '四' else head + 'ねん',
         '円': lambda: stem + 'よえん' if last == '四' else head + 'えん', '時間': lambda: stem + 'よじかん' if last == '四' else head + 'じかん',
         '度': lambda: head + 'ど', '番': lambda: head + 'ばん', '枚': lambda: head + 'まい', '台': lambda: head + 'だい', 'ヶ月': lambda: (stem + L[last] + 'かげつ') if last in L else head + 'かげつ',
         'か月': lambda: (stem + L[last] + 'かげつ') if last in L else head + 'かげつ', '月': lambda: stem + {'四': 'し', '七': 'しち', '九': 'く'}.get(last, numread(last) if last else '') + 'がつ' if last else head + 'がつ'}
    return R[c]()


COUNT = {'本', '杯', '匹', '分', '回', '個', '冊', '歳', '週間', '階', '時', '人', '年', '円', '時間', '度', '番', '枚', '台', 'ヶ月', 'か月', '月'}
JU = set('日年晩世界町家体国')   # 一日中, 一年中, 世界中: 中 after these is じゅう (授業中 stays ちゅう)


def words(t, ja):
    """the tokens as (surface, kana, pos), with janome's known slips mended"""
    out = []
    for x in t.tokenize(ja):
        s, r, pos = x.surface, x.reading, x.part_of_speech.split(',')
        if r == '*' or not r:
            r = s if not HAN.search(s) else ''
        if s == '今' and r == 'コン': r = 'イマ'   # 今 alone is いま (今開催中)
        if s == '詞' and r == 'コトバ': r = 'シ'   # 感嘆詞 かんたんし
        if s.translate(WIDE).isdigit(): pos = ['名詞', '数']
        out.append([s, hira(r), pos])
    i = 0   # numbers and their counters: 三千 is さんぜん, 一本 いっぽん, 二日 ふつか (janome reads each kanji on its own)
    while i < len(out):
        j = i
        while j < len(out) and out[j][2][1] == '数' and all(c in NUMK or c.translate(WIDE).isdigit() for c in out[j][0]): j += 1
        if j == i and out[i][0] == '何' and i + 1 < len(out) and out[i + 1][0] in COUNT: j = i + 1
        if j > i:
            n = ''.join(o[0] for o in out[i:j])
            c = out[j][0] if j < len(out) else ''
            nx = out[j + 1][0] if j + 1 < len(out) else ''
            if n + c in DAYS:
                out[i:j + 1] = [[n + c, DAYS[n + c], ['名詞', '数']]]
            elif c in COUNT and not (n + c == '十分' and nx[:1] in ('な', 'に', 'だ', '。', '')):
                out[i:j + 1] = [[n + c, counted(n, c), ['名詞', '数']]]
            elif j - i > 1 or n != out[i][0]:
                out[i:j] = [[n, numread(n), ['名詞', '数']]]
            elif n in NUMK and n not in '〇零' or n.translate(WIDE).isdigit():
                out[i][1] = numread(n)
        i += 1
    for k, o in enumerate(out):
        if o[0] == '中' and o[2][:2] == ['名詞', '接尾'] and k and out[k - 1][0][-1] in JU:
            o[1] = 'じゅう'
    return out


def ruby(s, r):
    """食べ + たべ -> 食[た]べ : the kana written in the word are matched off, each run of kanji gets what is left"""
    if not HAN.search(s) or not r:
        return s
    m = re.match(r'([0-9０-９]+)(.+)', s)   # ６月 ろくがつ: the digits keep no reading, 月 gets がつ
    if m:
        d = numread(m.group(1))
        for k in (d, d[:-1] + 'っ'):
            if k and r.startswith(k) and len(r) > len(k): return m.group(1) + ruby(m.group(2), r[len(k):])
        return s
    parts = re.findall(r'[㐀-鿿豈-﫿々〆ヶ]+|[^㐀-鿿豈-﫿々〆ヶ]+', s)
    rx = ''.join('(.+?)' if HAN.match(p) else '(' + re.escape(hira(p)) + ')' for p in parts)
    m = re.fullmatch(rx, r)
    if not m:
        return f'{s}[{r}]' if all(HAN.match(c) for c in s) else s   # cannot split it: the whole word, or no furigana
    return ''.join(f'{p}[{g}]' if HAN.match(p) else p for p, g in zip(parts, m.groups()))


GLUE_AFTER = {'動詞', '助動詞', '形容詞'}


def groups(ws):
    """words for romaji: endings and helpers join the word before (tabemashita, tabete), particles stand alone (wa, o)"""
    out = []
    for s, r, pos in ws:
        p0 = pos[0]
        kana = r or s
        if p0 == '助詞' and s == 'は' and pos[1] == '係助詞': kana = 'わ'
        elif p0 == '助詞' and s == 'へ' and pos[1] == '格助詞': kana = 'え'
        prev = out[-1] if out else None
        glue = prev and (
            p0 == '記号' or s == 'ん'
            or (p0 == '助動詞' and prev['p'] in GLUE_AFTER)
            or (p0 == '助詞' and pos[1] == '接続助詞' and s in ('て', 'で', 'ば') and prev['p'] in GLUE_AFTER)
            or (pos[1] == '接尾' and prev['p'] in ('名詞', '動詞', '形容詞'))
            or (pos[1] == '数' and prev['n'])
            or (p0 == '動詞' and pos[1] == '接尾')
            or (p0 == '形容詞' and pos[1] == '接尾'))
        if glue:
            prev['s'] += s; prev['r'] += kana
            if p0 != '記号': prev['p'] = p0 if p0 in GLUE_AFTER else prev['p']
        else:
            out.append({'s': s, 'r': kana, 'p': p0, 'n': pos[1] == '数'})
    return ' '.join(f"{g['s']}|{g['r']}" for g in out if g['s'].strip())


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    t = Tokenizer()
    with io.open(TSV, encoding='utf-8') as f:
        lines = f.read().split('\n')
    cache, out = {}, []
    for l in lines:
        if not l or l[0] == '#':
            out.append(l); continue
        c = l.split('\t')
        ja = c[1]
        if ja not in cache:
            ws = words(t, ja.replace(' ', ''))
            cache[ja] = (''.join(ruby(s, r) for s, r, _ in ws), groups(ws))
        rb, tk = cache[ja]
        out.append('\t'.join(c[:4] + [rb, tk]))
    with io.open(TSV, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(out))
    if src:
        with io.open(os.path.join(src, 'sentence-readings.json'), 'w', encoding='utf-8') as f:
            json.dump(cache, f, ensure_ascii=False)
    print(len(cache), 'sentences')


if __name__ == '__main__':
    main()
