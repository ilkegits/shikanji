# Findings

Things seen while working that were out of scope. Newest first.

| Date | Where | Severity | What | Suggested fix | Status |
|---|---|---|---|---|---|
| 2026-12-12 | `index.html` read-aloud (`sylLen`, `RD.cps`) | low | The story Listen marking now paces itself by kana beats, but was only run without a Japanese voice (the test browser has none). The pace on a real phone voice is unproven. | Listen to one story on a phone; tune the start speed (7.2 beats a second) from the activity log. | open |
| 2026-12-12 | `index.html:948` `.side` | low | The rule for the old side drawer (`.side{position:absolute;…transform:translateX(105%)}`) also catches `.list-btn .side`, so the small arrows at the right of menu rows are pushed off screen. Same in ShiHanzi. The Romaji switch avoids it with its own class `.sw-side`. | Rename the drawer's class, or reset position and transform for `.list-btn .side`. | open |
| 2026-12-12 | `index.html` big buttons | low | Indigo buttons still carry ShiHanzi's reddish glow underneath (seen under "Continue with email" and "I finished this story"). | Change the red shadow colour to an indigo one. | open |
| 2026-12-12 | Shi Shi pictures | low | Shi Shi has a gold mane inside the app (welcome pages, Test) but a pink one on the opening screen and the app icon. | Pick one; redraw the in-app pictures or the icon. | done in 0.3.1: pink everywhere (ilkem). `mascots/shi-shi.svg` (ink style, only in the unused map) is still gold |
| 2026-12-12 | `index.html` Plus pages, notifications, widgets | low | ShiHanzi's Plus pages, phone notifications and widget code came over in 0.3.0 but are asleep on the web and were not shown or tested. Their texts were turned Japanese, their looks not checked. | Check them when ShiKanji gets a phone app. | open |
| 2026-12-10 | `index.html` (lessons, map, comics, coins, Wrapped code) | low | ShiHanzi code that ShiKanji never shows is still in the file (about a third of it), with Chinese text inside. It makes the page heavier to load. | Cut it out feature by feature, testing after each. | open |
| 2026-12-10 | `dict/sentences.tsv` | low | Example sentences have no kana reading (last column empty), so a sentence shows no furigana. | Write `tools/build_sentence_readings.py` (janome, checked against JMdict). | open |
| 2026-12-10 | `dict/jlpt.tsv` | low | A few basic words are missing from the JLPT lists (父, 母, 顔, 野球, 失礼, 専門, 迷う), so they have no level. | Add them by hand in `tools/build_data.py`. | open |
| 2026-12-10 | `dict/ja-en.tsv` | low | One reading per dictionary entry: 四 is し only (no よん), 七 しち only, 描く えがく only. | Keep every common reading as its own row. | open |
| 2026-12-10 | `index.html` font links | low | Fonts load from Google Fonts and Fontshare. ShiHanzi serves them from its own site at publish time. | Port ShiHanzi's `tools/build-site.mjs` and `tools/fonts.mjs` and its Pages workflow. | open |
| 2026-12-10 | Supabase email templates | low | The Forgot password email is ShiHanzi's (subject "… is your ShiHanzi code"), because the two apps share one Supabase project. | Reword the template to name both apps. | done 2026-12-10: subject "… is your code for ShiHanzi and ShiKanji", body names both; test mail read, code worked. The sender name is still "ShiHanzi" (Supabase SMTP settings) |
| 2026-12-10 | `index.html` sign-in with Google | low | Google sign-in on the live ShiKanji site was not tested (it needs a real Google login). Email sign-up, sync and Delete account were tested. | ilkem signs in once with Google on the live site. | open |
| 2026-12-10 | `index.html` `ACCOUNTS` | medium | No accounts: progress lives on one device only. | New Supabase table `saves_kanji` and redirect address, then `ACCOUNTS = true`. | done in 0.2.0 |
| 2026-12-10 | `index.html` share cards (`scMount`, streak card) | low | The shareable streak picture was not restyled or tested for ShiKanji. | Restyle in indigo and test. | open |
