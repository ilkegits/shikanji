# ShiKanji for iPhone and Android

The website (`../index.html`) inside a real Android app, made from ShiHanzi's phone project (moka2 `ios-app`,
2026-12-12) so the three apps work the same way. App ID `com.shikanji.app` on Android (version 1.0, Android 8 and later; not on Google Play) and `app.shikanji.ios` on iPhone
(iOS 16 and later, widgets from iOS 17; built and checked in the simulator only, nothing is registered with Apple yet).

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
- `ios/`: the iPhone and iPad project, copied from ShiHanzi's (moka2 `ios-app/ios`, 2026-12-16) with this app's names, icon
  and colours. `ios/App/ShiWidgets` + `ios/App/Shared` + `ios/App/App/WidgetPlugin.swift` are the home-screen widgets:
  **Kanji of the day** (small; a tap on the gold uncovers it) and **Streak** (small or medium). The app draws their pictures as on
  Android (`widget-art.js`, with square corners and in the iPhone's own square and medium shapes) and the widgets read
  them from a keychain group they share with the app. An iPhone app can't offer to add a widget, so the welcome page
  says how to (`WG_HOW` in `../index.html`). `simulator.sh` runs the check in an iPhone and an iPad simulator.
- `selftest.js` + `android.sh`: the emulator check run by `.github/workflows/android.yml` on GitHub (no Android tools on this PC).
  The same `selftest.js` runs in the iPhone check, `.github/workflows/ios.yml`, on GitHub's Mac (no Mac here).

## Build and check
Runs on every push that changes `ios-app/`, or by hand: `gh workflow run android.yml -R ilkegits/shikanji` and
`gh workflow run ios.yml -R ilkegits/shikanji`. Changes to `index.html` alone don't start them.
The app file is kept only locked with a password (artifact `android-app-locked`): the Fontshare licence lets Satoshi
and Chillax go inside an app but not be handed out as files, and this repo is public. Unlock it as for ShiHanzi:
`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:APK_KEY -in shikanji.apk.enc -out ShiKanji-android.apk`
with `APK_KEY` from `~/.shicards/apk-key.txt`.

## Still to do
- Continue with Google inside the app: Google's answer comes back through the website's hand-over page
  (moka2 `site/auth/`), which only knows ShiHanzi's app address. It needs a ShiKanji state there and
  `com.shikanji.app://auth` in Supabase's redirect list (ask ilkem first). Email sign-in works.
- iPhone: `PLUS` and `APPLE` in `native.js` are off, so the iPhone app has no Plus pages, no Restore row and no Apple button,
  and everything in it is open, as on Android. To sell it: register `app.shikanji.ios` (and `.widgets`) with Apple, make the app
  and its two subscriptions in App Store Connect (`PLUS_IDS` in `../index.html`), bring over ShiHanzi's TestFlight parts
  (moka2 `asc.mjs`, `sign-project.mjs`, `testflight.yml`), then switch `PLUS` on. `APPLE` needs Sign in with Apple switched on
  for that app ID in Supabase (ask ilkem first); Apple wants it wherever Continue with Google is offered.
- A Google Play account, the upload key.
