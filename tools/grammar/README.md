# Grammar notes (Read tab, Grammar half)

One file per JLPT level in `grammar/`: `n5.json`, `n4.json`, `n3.json`, `n2.json`, `n1.json`.
Check them with `node tools/grammar/check.mjs` (all levels) or `node tools/grammar/check.mjs some-file.json`
(a level file, or a bare array of notes while a part is being written). The page that draws them is `GramView()` in
`index.html`. The plan of which note sits at which level is `tools/grammar/syllabus.md`.

A level file is `{ "level": 1, "name": "First sentences", "sample": "私は学生です", "notes": [ ... ] }`
(level 1 = N5 … 5 = N1, the app's own numbering).

## What a note is for

A learner reads it once, calmly, and understands one thing. It is a note to read, not an exercise. Plain English, short
sentences, no linguistics jargon where an everyday word works ("describing word" next to "adjective" the first time,
"the thing the action is done to" for object). The names learners meet everywhere stay: て-form, ます form, particle.

## A note

```json
{
  "id": "n5-masu-form",
  "title": "The ます form: polite verbs",
  "tag": "Verbs",
  "rule": "The polite form of a verb ends in <b>ます</b>. It covers both 'do' and 'will do'. Swap the ending to say no or to talk about the past.",
  "pattern": [["w", "Topic", "who"], ["o", "Object", "what"], ["v", "Verb stem", "食[た]べ, 飲[の]み"], ["x", "Polite ending", "", "ます", "masu"]],
  "table": { "title": "How it changes", "cols": ["", "Does", "Does not"],
             "rows": [["Now", "食[た]べ<b>ます</b>", "食[た]べ<b>ません</b>"], ["Past", "食[た]べ<b>ました</b>", "食[た]べ<b>ませんでした</b>"]],
             "note": "The stem (食[た]べ) never changes. Only the ending does." },
  "examples": [
    { "p": [["私[わたし]は", ""], ["パン", "o"], ["を", ""], ["食[た]べ", "v"], ["ます", "x"], ["。", ""]],
      "ro": "Watashi wa pan o tabemasu.", "en": "I {v:eat} {o:bread}." }
  ],
  "extra": { "title": "No future form", "text": "明日[あした]行[い]きます is 'I will go tomorrow': the same ます." },
  "watch": { "no": ["食[た]べますでした。"], "yes": ["食[た]べました。"], "why": "The past is not ます plus でした. ます itself changes to ました." },
  "find": "(ます|ません|ました)[。、]"
}
```

- **id**: the syllabus id, `n5-…` to `n1-…`, lowercase with dashes.
- **title**: short, usually the Japanese form, a colon, a plain meaning (`から: because`, `The て-form`, `は and が`).
  46 characters at most.
- **tag**: the section the note sits in on the level's list (`Particles`, `Verb forms`, `Politeness`). The notes of one
  section follow each other.
- **rule**: 1 to 3 plain sentences, 340 letters at most. The first sentence is also the grey line under the title on the
  level's list, so it must make sense alone. `<b>` marks the grammar word.
- **pattern**: 2 to 5 coloured tiles, in the order the sentence is built.
  - A slot to fill in: `[kind, label, hint]`, like `["w", "Topic", "who"]`. Label 16 letters at most, hint 22.
  - A fixed grammar word: `[kind, label, "", word, romaji]`, like `["x", "Topic marker", "", "は", "wa"]`.
  - Kinds are only colours. Use them the same way in every note: `w` who or what the sentence is about (topic, subject,
    a person, the first noun); `v` the verb, action or describing word; `o` the object, the second noun, the result or
    the second half; `t` time, place, a condition or the first clause; `x` the grammar word itself (particle, ending,
    connector).
- **table** (only where a word changes its ending: verb and describing-word forms): a title (`How it changes`,
  `How to make it`), 2 to 4 short headings (the first may be `""`), 2 to 10 rows. `<b>` marks the part that changes.
  Keep cells short: with 3 columns about 6 Japanese characters a cell, with 4 about 4. An optional one-line `note`.
- **examples**: 3 to 5, usually 4. Each is `p` (the sentence cut into pieces, `[text, kind]`, kind `""` for plain
  pieces and punctuation), `ro` (the whole line in romaji) and `en` (natural English, written in full: "do not", "it
  is"; `{v:eat}` marks the English words that stand for a coloured piece). At least two coloured pieces a sentence, only
  kinds that are in the pattern. Start easy and vary the sentences: statement, negative, question, another person.
  Words of the note's own level or below.
- **extra** (optional): one more thing worth knowing, `{ title, text, ladder? }`. `ladder` is 2 to 6 short Japanese
  items shown in a row with arrows (a scale such as いつも › よく › ときどき).
- **watch**: the mistake English speakers really make. `no` 1 or 2 wrong lines, `yes` the right ones (22 characters at
  most each), `why` in one or two sentences.
- **find**: a regular expression that spots the pattern in a story's sentence (plain text, no readings), so the story
  can link to the note; or `null` when the pattern has no telltale string (は alone would match everything). It must
  match at least one of the note's own examples.

## Japanese rules

- Standard Japanese. Polite です/ます sentences until the plain form has been taught (N5: polite; from the plain-form
  note on, whichever the pattern needs).
- **Every kanji carries its reading in square brackets right after its run of kanji**: `食[た]べます`, `日本語[にほんご]`,
  `お茶[ちゃ]`, `三[さん]時[じ]`. Everywhere: rule, pattern, table, examples, extra, watch. The app shows the reading as
  furigana while the Furigana switch is on. No digits: write numbers in kanji.
- **Romaji** is Hepburn with a line over long vowels: `Tōkyō`, `kōhī`, `gakkō`; `ii` and `ei` stay (`oishii`, `sensei`);
  particles `wa`, `o`, `e`; ん is always `n` (`shinbun`), `n'` before a vowel; a verb's final う stays (`omou`, `iu`).
  The checker compares `ro` with the kana, so a wrong reading or a wrong romaji is caught.
- No spaces inside Japanese sentences. End with 。 ？ or ！.
- No long dashes anywhere.
