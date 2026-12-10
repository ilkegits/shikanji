# ShiKanji: rules for agents

ShiKanji is ilkem's second app: ShiHanzi for Japanese kanji. It started as a copy of ShiHanzi's code
(`C:\Users\ilkem\moka2`, version 3.45.244) on 2026-12-10 and now lives on its own.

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
| `RL` | the Read tab's story frames (source: `tools/stories/rl_ja.js`) |
| `TOPICS` | the ready-made topic decks (source: `tools/topics/topics_ja.py`) |

The file still holds ShiHanzi code that ShiKanji never shows (lessons, map, comics, Wrapped). Leave it unless
asked; see `FINDINGS.md`.

Data is built by `tools/build_data.py` from open sources kept outside the repo (see `tools/README-data.md`).

## Design

Japan, not China: indigo (`--seal`) on cool white paper, the red sun (`--sun`) used sparingly, Klee One for kanji,
Shippori Mincho for Japanese captions. No lanterns in red and gold, no red envelopes, no 福. Calm and grown-up,
XP only (no coins), no badges. ilkem's design rules from ShiHanzi apply here too.

Writing: the kana of a word is printed, the learner writes only the kanji. Words with no kanji are flashcards only.
Standard Japanese; readings in kana, never romaji on cards.

## Ship without asking

When a change is finished and verified, commit it and push it live. Do not ask first.

1. Bump the version: `APP_VERSION` in `index.html`, `"version"` in `version.json` (same number, short notes), and
   `CACHE` in `sw.js` (`shikanji-vN`).
2. Commit with explicit paths, message style `v0.N.N: what changed`.
3. Push `main` through gh:
   `git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin main`
4. Wait until `gh api repos/ilkegits/shikanji/pages/builds/latest` reports `built` for the pushed commit, then
   confirm the live `version.json` shows the new version.

Still ask before force-pushes, rewriting history, Supabase changes, or publishing anywhere other than this repo.
