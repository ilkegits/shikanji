# ShiKanji: rules for agents

ShiKanji is ilkem's second app: ShiHanzi for Japanese kanji. It started as a copy of ShiHanzi's code
(`C:\Users\ilkem\moka2`, version 3.45.244) on 2026-12-10 and now lives on its own.

**Last brought level with ShiHanzi: 3.45.307 (moka2 commit `5196c62`), in ShiKanji 0.3.6 on 2026-12-12.** To bring
newer ShiHanzi work over, merge three copies of `index.html` with `git merge-file --diff3`: ShiHanzi at the last
synced commit (the base), ShiHanzi now, and ShiKanji now. Then settle the clashes, re-apply the Japanese rules below
to every newly arrived line, and update the commit named here.

**Brought over by hand in ShiKanji 0.4.8 (2026-12-13):** ShiHanzi 3.45.312 to 3.45.323 only, which is the Review card
leaving the daily deck and the Grammar half of the Read tab (moka2 commit `5e3227b`). The line above still names the last
full merge.

## Grammar notes

The Read tab has a Stories | Grammar switch. The notes are data: `grammar/n5.json` to `grammar/n1.json`, one file per
JLPT level, loaded when Grammar is opened. `tools/grammar/README.md` is the format (furigana in brackets, the
"How it changes" table, colours, Watch out), `tools/grammar/syllabus.md` is the researched plan, and
`node tools/grammar/check.mjs` must say `all good` before any change to the notes ships. Levels are stacked on a quiet
rail with no progress, no route and no "Your level" tag (ilkem's choice in ShiHanzi). Never bring back the Review card.

## Which app ilkem means

| App | Folder | Repo | Live at |
|---|---|---|---|
| ShiHanzi (Chinese) | `C:\Users\ilkem\moka2` | `ilkegits/moka2` | https://ilkegits.github.io/moka2/ |
| ShiHanzi2 (Chinese, old) | `C:\Users\ilkem\HANZI` | `ilkegits/moka` | https://ilkegits.github.io/moka/ |
| **ShiKanji (Japanese)** | `C:\Users\ilkem\shikanji` (this one) | `ilkegits/shikanji` | https://ilkegits.github.io/shikanji/ |

Change this folder only when ilkem says ShiKanji, kanji or the Japanese app. ilkem dictates, so "she kanji",
"shi kanji" and "the Japan one" all mean this app.

## Keep the apps apart

- ShiKanji saves under its own names (`shikanji.v1`, `shikanji.log`, `shikanji.sync`, `shikanji.cloud`, cache
  `shikanji-vN`). Never read or write ShiHanzi's (`moka.v1`, `moka2.v1`, `moka-`/`moka2-` caches): all three apps
  are on the same website address, so they share the browser's storage.
- A change ilkem asks for in ShiHanzi does not automatically go here, and the other way round. Ask if unsure.
- Continue with Google (0.3.6, as ShiHanzi 3.45.307): the app asks Google itself and Google's answer comes back through
  the website's hand-over page `https://shihanzi.app/auth/` (moka2 `site/auth/`), so Google's page names
  shihanzi.app. ShiKanji's sign-ins carry a state that starts with `k-`; the hand-over page sends those here.
  The Google client and Supabase's Google settings are ShiHanzi's; ShiKanji keeps its own `shikanji.google` note.
- Privacy and Support (0.3.6): one page each for all the apps, on the website (`shihanzi.app/privacy.html?app=kanji`,
  `support.html?app=kanji`, in moka2 `site/`). `privacy.html` and `support.html` here only forward there. The credits the
  data and font licences ask for stay on this site in `credits.html`.
- Accounts are on since 0.2.0 (`const ACCOUNTS = true` in `index.html`): the same Supabase project and logins as
  ShiHanzi, but ShiKanji's saves sit in their own table `saves_kanji` (`tools/cloud/schema-shikanji.sql`), with its own
  sign-in storage (`shikanji-auth`). Delete account removes the shared login, so ShiHanzi's online progress goes too;
  the texts say so. **Ask ilkem before any Supabase change.** Never test with ilkem's own Google login.

## How the code is laid out

One page: `index.html` (styles, then the app). Names from ShiHanzi are kept so the code stays comparable:

| In the code | In ShiKanji it holds |
|---|---|
| card `hanzi` | the Japanese word as written (食べる) |
| card `pinyin` | its reading in kana (たべる) |
| levels 1 to 5 (`HSK_NAME`) | N5 to N1 |
| `S.H` | the JLPT word lists (`dict/jlpt.tsv`) |
| `DCV.D` | the dictionary (`dict/ja-en.tsv`) |
| `S.K` | kanji: readings, meanings, example words (`dict/kanji.tsv`) |
| `RL` | the Read tab's whole stories, paragraphs tagged 2/5/10 minutes (source: `tools/stories/rl_ja.js`, checked by `check_rl.mjs`; change both copies together) |
| `TOPICS` | the ready-made topic decks (source: `tools/topics/topics_ja.py`) |

The file still holds ShiHanzi code that ShiKanji never shows (lessons, map, comics, Wrapped). Leave it unless
asked; see `FINDINGS.md`.

Data is built by `tools/build_data.py` from open sources kept outside the repo (see `tools/README-data.md`).

## Design

Japan, not China: indigo (`--seal`) on cool white paper, the red sun (`--sun`) used sparingly. Shi Shi's mane is
cherry blossom pink everywhere (`#FFB7CD`, line `#B8507A`, horn `#FF9DBB`), never ShiHanzi's gold. Since 0.3.0 Japanese
is set in Noto Sans JP everywhere (ShiHanzi's one-font look; Klee One is gone), letters in Satoshi. A new Google font
must be added to `tools/fonts.mjs` (with its licence checked) or the Website build fails. Titles are
English only, no Japanese label beside them. No lanterns in red and gold, no red envelopes, no 福. Calm and
grown-up, XP only (no coins), no badges. ilkem's design rules from ShiHanzi apply here too. Lines that arrive from
ShiHanzi carry warm beige and seal red: turn them into the cool greys, indigo and sun red used here.

Writing: the kana of a word is printed, the learner writes only the kanji. Words with no kanji are flashcards only.

Readings: standard Japanese, kana first, always. Furigana (small kana over the kanji) comes from `ruby()` /
`furi()`. Since 0.3.1 a Furigana switch (`db.prefs.furi`, `furiOn()`, on by default) sits on the Practise sheet and
in the menu: on, the kana show over the kanji on a flashcard's question side and on the Test's question and choices;
off, the plain word shows and the reading comes with the answer (the Test's cards then offer Reveal furigana). Romaji is a helper beside the kana, never instead of it: `romaji()` /
`PYR()`, switched by the Romaji row in the menu (`db.prefs.romaji`), on by default only for N5 beginners.
Read-aloud timing counts kana beats (`sylLen`), not characters.

Owner tools (backup, updates, dev menu, activity log) show only on a device opened once through
`https://ilkegits.github.io/shikanji/#owner`. ShiHanzi's Plus and paywall code is in the file but asleep here
(`store()` gives nothing on the web, so everything is free).

## Ship without asking

When a change is finished and verified, commit it and push it live. Do not ask first.

1. Bump the version: `APP_VERSION` in `index.html`, `"version"` in `version.json` (same number, short notes), and
   `CACHE` in `sw.js` (`shikanji-vN`).
2. Commit with explicit paths, message style `v0.N.N: what changed`.
3. Push `main` through gh:
   `git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin main`
4. The **Website** workflow (`.github/workflows/pages.yml`, since 0.3.6) publishes each push: it serves every font from
   the site itself (`tools/build-site.mjs`, `tools/fonts.mjs`), not from Google Fonts or Fontshare. The repo keeps the
   font links, so `index.html` still opens from a folder; Fontshare's fonts may be self-hosted but never committed (this
   repo is public). Wait until that workflow's run for the pushed commit succeeds
   (`gh api "repos/ilkegits/shikanji/actions/runs?head_sha=<sha>"`), then confirm the live `version.json` shows the new
   version. To test the published form locally: `node tools/build-site.mjs _site` and serve `_site`.

Still ask before force-pushes, rewriting history, Supabase changes, or publishing anywhere other than this repo.

    ## Other languages (since 2026-12-25)

    Spanish, French, German, Brazilian Portuguese and Italian, picked from the phone's language or in Menu > Language (`i18n.js`, `lang/`).
    New or changed text on screen: `node tools/i18n/translate.mjs` (needs `acorn`; moka2's copy works:
    `ACORN_DIR=C:/Users/ilkem/moka2/node_modules`), then commit `lang/`. Hand corrections: `tools/i18n/fix.json`.
    Romanised readings that must stay as they are: `tools/i18n/keep.json`. Longer words must still fit: check the
    screens in German and French at 320 and 390 wide before shipping.

- **Word meanings and example sentences** are translated too: after a change to `dict/`, run `node tools/i18n/words.mjs` and commit `lang/*/words.json` and `sentences.json`. Hand fixes go in `tools/i18n/words-fix.json`. Widget words live in `ios-app/widget-art.js`, `ShiWidgetViews.swift` and `res/values-*`; redraw with `node widget-before.mjs` and `node widget-streak.mjs`.
- **The Dictionary in the app's language**: `dict/<lang>/` holds the meanings of the common words, one line per row of `dict/ja-en.tsv`, found by row number. After any change to `dict/ja-en.tsv` run `python -X utf8 tools/build_dict_langs.py C:/Users/ilkem/.shicards/dict-src` (add `--todo` first to list new lines, translate them there with `node <app>/tools/dict_mt.mjs <lang> todo-*.json`). Hand fixes go in the tables at the top of that script. Rare words stay English.
