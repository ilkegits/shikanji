# ShiKanji as an Android app

The website (`../index.html`) inside a real Android app, made from ShiHanzi's phone project (moka2 `ios-app`,
2026-12-12) so the three apps work the same way. App ID `com.shikanji.app`, version 1.0, Android 8 and later. Not on Google Play.

## What it adds to the website
- Home-screen widgets: **Kanji of the day** (gold foil with a shine; tap it and scratch it right on the home screen, or uncover
  it in the app) and two **Streak** widgets (small and wide). They turn over at midnight by themselves, app open or not.
- The phone's Back button, the phone's own voice (Android's web view has none), the share pop-up, reminders kept by the phone.
- Everything the app loads (fonts, libraries, stroke data ) is inside it, so it opens without internet.

## Files
- `build.mjs` makes `www/` (the copy that goes inside); `native.js` is what the website can't do by itself.
- `widget-art.js` draws the widgets' pictures (the app hands them over; a widget can't use the app's fonts).
  `widget-before.mjs` redraws the gold and its shine, `widget-streak.mjs` the built-in streak pictures (Edge needed).
- `android/`: the Android project (Java in `app/src/main/java/com/shikanji/app`).
- `selftest.js` + `android.sh`: the emulator check run by `.github/workflows/android.yml` on GitHub (no Android tools on this PC).

## Build and check
Runs on every push that changes `ios-app/`, or by hand: `gh workflow run android.yml -R ilkegits/shikanji`.
The app file is kept only locked with a password (artifact `android-app-locked`): the Fontshare licence lets Satoshi
and Chillax go inside an app but not be handed out as files, and this repo is public. Unlock it as for ShiHanzi:
`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:APK_KEY -in shikanji.apk.enc -out ShiKanji-android.apk`
with `APK_KEY` from `~/.shicards/apk-key.txt`.

## Still to do
- Continue with Google inside the app: Google's answer comes back through the website's hand-over page
  (moka2 `site/auth/`), which only knows ShiHanzi's app address. It needs a ShiKanji state there and
  `com.shikanji.app://auth` in Supabase's redirect list (ask ilkem first). Email sign-in works.
- iPhone version, a Google Play account, the upload key.
