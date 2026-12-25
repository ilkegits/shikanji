# ShiKanji's data

The files in `dict/` and `strokes/` are built by `tools/build_data.py` from open sources. The sources are not kept
in this repo. On ilkem's computer they are in `C:\Users\ilkem\.shicards\kanji-src`.

```
python -X utf8 tools/build_data.py C:/Users/ilkem/.shicards/kanji-src            # everything
python -X utf8 tools/build_data.py C:/Users/ilkem/.shicards/kanji-src dict kanji # only some parts
```

| Source | What it gives | Licence |
|---|---|---|
| jmdict-simplified (JMdict with examples, KANJIDIC2), unzipped into `x/` | words, meanings, kanji readings, example sentences | EDRDG, CC BY-SA 4.0; sentences from Tatoeba, CC BY 2.0 FR |
| `~/.shicards/dict-src/` (JMdict German, French, Spanish; KANJIDIC2) | meanings in those languages, the rest by Google Translate (`tools/build_dict_langs.py`) | EDRDG, CC BY-SA 4.0 |
| `n1.csv` .. `n5.csv` (stephenmk/yomitan-jlpt-vocab) | JLPT level of each word | Jonathan Waller's lists, tanos.co.uk, CC BY |
| `kanji-data.json` (davidluzgouveia/kanji-data) | JLPT level of each kanji | MIT |
| `JmdictFurigana.json` (Doublevil/JmdictFurigana) | which kana belongs to which kanji | CC BY-SA 4.0 |
| `graphicsJa.txt`, `graphicsJaKana.txt`, `dictionaryJa.txt` (parsimonhi/animCJK) | stroke shapes and order, parts | Arphic Public License, LGPL |

The JLPT has no official word lists; Waller's are the ones most learners and apps use.

## Topic decks and stories

- `tools/topics/topics_ja.py` checks every topic word against the dictionary and writes `topics.json`; paste that
  into `index.html` between `/*TOPICS*/` and `/*/TOPICS*/`.
- `tools/stories/rl_ja.js` holds the Read tab's story frames (`const RL = ...`); `node tools/stories/check_rl.mjs`
  checks them. Paste the file over the `const RL = (() => { ... })();` block in `index.html`.
