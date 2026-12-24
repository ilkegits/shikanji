#!/bin/bash
# android.sh <app.apk> <result folder>: puts the self-test build on the Android emulator that is already running, starts it,
# and does what the test asks for in the app's console: "SHOT name" = a screenshot, "ADB back" = the Back button,
# "ADB link" = the address Google's sign-in comes back to, "ADB tap x y scale" = a tap on the page; for the home-screen
# widget "ADB widget-add" = yes to the home screen's "add this widget?", "ADB home name" = a screenshot of the home screen
# and back into the app, "ADB home-record name seconds" = a screen recording of the home screen, "ADB widget-scratch" = a tap
# on the Word of the day's gold and rubbing the scratch card that opens over it (recorded), "ADB widget-tap" = a tap on the
# widget (Word of the day, or the one named after it). Fails unless every check passed and the test got to its end.
set -uo pipefail
APK=$1; OUT=$2; ID=com.shikanji.app; LOG=$OUT/console.log; ALL=$OUT/phone.log
mkdir -p "$OUT"; : > "$LOG"
tap_node() {   # tap_node <what it is> <pattern>: taps the middle of the first thing on the screen whose description matches
  local b x1 y1 x2 y2
  for _ in 1 2 3 4 5 6; do
    b=$(adb exec-out uiautomator dump /dev/tty 2>/dev/null | tr '>' '\n' | grep -iE "$2" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
    [ -n "$b" ] && break; sleep 2
  done
  [ -n "$b" ] || { echo "$1: not on the screen"; adb exec-out uiautomator dump /dev/tty 2>/dev/null | tr '>' '\n' | grep -o 'text="[^"]\+"\|content-desc="[^"]\+"' | head -30 | tr '\n' ' '; echo; return 1; }
  read -r x1 y1 x2 y2 <<< "$b"
  adb shell input tap $(( (x1 + x2) / 2 )) $(( (y1 + y2) / 2 )); echo "$1: tapped at $(( (x1 + x2) / 2 )),$(( (y1 + y2) / 2 ))"
}
node_bounds() {   # node_bounds <pattern>: "x1 y1 x2 y2" of the first thing on the screen whose description matches
  adb exec-out uiautomator dump /dev/tty 2>/dev/null | tr '>' '\n' | grep -iE "$1" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p'
}
scratch() {   # the widget's gold: tap it, then rub the card that opens over it, row by row, until the phone says it is off
  local b x1 y1 x2 y2 s cx cy y row
  adb shell input keyevent 3; sleep 3
  {   # the same, with only the home screen up, to compare
    echo "== window"; adb shell dumpsys window | grep -iE "mTopFullscreen|NavigationBar|navColor|navBar|BarColor|appearance|mFocusedWindow|mFocusedApp|SystemBars" | head -40
    echo "== systemui"; adb shell dumpsys activity service com.android.systemui/.SystemUIService 2>/dev/null | grep -iE "NavBarMode|mNavigationBarMode|TransitionMode|BarTransitions|mode=|appearance|mNavigationIconHints|mAutoDim|lightsOut|mTransientShown" | head -40
  } > "$OUT/widget-scratch-bars-home.txt" 2>&1
  for _ in 1 2 3 4 5; do b=$(node_bounds 'content-desc="Kanji of the day"'); [ -n "$b" ] && break; sleep 2; done
  [ -n "$b" ] || { echo "scratch: the widget is not on the screen"; return 1; }
  read -r x1 y1 x2 y2 <<< "$b"; s=$(( (x2 - x1) < (y2 - y1) ? (x2 - x1) : (y2 - y1) )); cx=$(( (x1 + x2) / 2 )); cy=$(( (y1 + y2) / 2 ))
  echo "scratch: widget at $b, card $s px"
  adb logcat -c
  adb shell screenrecord --time-limit 30 /sdcard/widget-scratch.mp4 & REC=$!
  sleep 2; adb shell input tap $cx $cy; sleep 3
  adb exec-out screencap -p > "$OUT/widget-scratch-1-open.png"
  {   # who decides how the phone's bars look while the card is up (the grey band behind the three buttons)
    echo "== window"; adb shell dumpsys window | grep -iE "mTopFullscreen|NavigationBar|navColor|navBar|BarColor|appearance|mFocusedWindow|mFocusedApp|ImeControl|SystemBars" | head -40
    echo "== systemui"; adb shell dumpsys activity service com.android.systemui/.SystemUIService 2>/dev/null | grep -iE "NavBarMode|mNavigationBarMode|TransitionMode|BarTransitions|mode=|appearance|mNavigationIconHints|mAutoDim|lightsOut|mTransientShown" | head -40
  } > "$OUT/widget-scratch-bars.txt" 2>&1
  adb logcat -d -s ShiWidget:I | grep 'scratch card' || echo "scratch: the card did not say where it is"
  for row in 1 2 3 4 5 6 7 8 9 10 11 12 13 14; do   # back and forth, from the top down, then again
    y=$(( cy - s * 36 / 100 + s * 72 / 100 * ((row - 1) % 7) / 6 ))
    if [ $((row % 2)) = 1 ]; then adb shell input swipe $((cx - s * 38 / 100)) $y $((cx + s * 38 / 100)) $y 420; else adb shell input swipe $((cx + s * 38 / 100)) $y $((cx - s * 38 / 100)) $y 420; fi
    adb logcat -d -s ShiWidget:I | grep -q 'scratched off' && { echo "scratch: off after $row rubs"; break; }
    [ $row = 4 ] && adb exec-out screencap -p > "$OUT/widget-scratch-2-half.png"
  done
  sleep 3; adb exec-out screencap -p > "$OUT/widget-scratch-3-after.png"
  adb logcat -d -s ShiWidget:I | grep -E 'revealed|scratched' || echo "scratch: never came off"
  sleep 2; adb shell pkill -INT screenrecord; wait $REC 2>/dev/null; sleep 2
  adb pull /sdcard/widget-scratch.mp4 "$OUT/widget-scratch.mp4" > /dev/null 2>&1 || echo "scratch: no recording"
  adb shell am start -n "$ID/.MainActivity" > /dev/null
}
adb shell settings put secure show_ime_with_hard_keyboard 1   # the emulator has a "real" keyboard and would hide the on-screen one
adb shell settings put global hide_error_dialogs 1             # a slow emulator's "Pixel Launcher isn't responding" box would cover every screenshot
for _ in $(seq 1 30); do   # let the phone finish starting up: wait until it has been calm for a moment
  [ "$(adb shell 'cut -d. -f1 /proc/loadavg' | tr -d '
')" -lt 4 ] && break; sleep 4
done
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
adb install -r "$APK" > /dev/null || { echo "The app didn't install"; exit 1; }
adb logcat -c
adb logcat -v time > "$ALL" &
adb shell am start -W -n "$ID/.MainActivity" > /dev/null
adb shell getprop ro.build.version.release | sed 's/^/Android /'
adb shell dumpsys package com.google.android.webview | grep -m1 versionName | sed 's/^ */web view /'
seen=0; size=0; still=0; BUZZ=""
declare -A BUZZES
for _ in $(seq 1 540); do   # at most 9 minutes
  grep -a 'Capacitor/Console' "$ALL" | sed 's/.*Msg: //' > "$LOG" || true
  while IFS= read -r line; do
    seen=$((seen + 1)); set -- $line
    case "$1 $2" in
      "SHOT "*) adb exec-out screencap -p > "$OUT/$2.png"; echo "screenshot $2" ;;
      "ADB back") adb shell input keyevent 4; echo "Back" ;;
      "ADB link") adb shell am start -a android.intent.action.VIEW -d "$ID://auth?code=selftest" > /dev/null; echo "sign-in return address" ;;
      "ADB tap")   # x y in page pixels and the page's scale; the page's top-left corner on the screen comes from the phone
        read -r L T < <(adb exec-out uiautomator dump /dev/tty 2>/dev/null | grep -o 'class="android.webkit.WebView"[^>]*bounds="\[[0-9]*,[0-9]*\]' | head -1 | sed 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]/\1 \2/')
        X=$(awk -v l="${L:-0}" -v x="$3" -v s="$5" 'BEGIN { printf "%d", l + x * s }'); Y=$(awk -v t="${T:-0}" -v y="$4" -v s="$5" 'BEGIN { printf "%d", t + y * s }')
        adb shell input tap "$X" "$Y"; echo "tap $X $Y (page starts at ${L:-?},${T:-?})" ;;
      "ADB silent") adb shell cmd audio set-ringer-mode SILENT; sleep 1
        RINGER=$(adb shell dumpsys audio | grep -m1 -i 'mode (external)' | tr -d '\r'); echo "ringer: $RINGER" ;;
      "ADB loud") adb shell cmd audio set-ringer-mode NORMAL ;;
      "ADB buzz-count")   # how many buzzes of this app the phone has really played so far
        adb shell dumpsys vibrator_manager > "$OUT/vibrator-$3.txt"
        BUZZES[$3]=$(grep -i "$ID" "$OUT/vibrator-$3.txt" | grep -ci 'finished'); echo "buzzes played ($3): ${BUZZES[$3]}"
        grep -i "$ID" "$OUT/vibrator-$3.txt" | tail -3 ;;
      "ADB widget-add") tap_node "the home screen's Add button" 'text="(add automatically|add to home screen)"[^/]*class="android.widget.Button"' || true ;;
      "ADB home") adb shell input keyevent 3; sleep 4; adb exec-out screencap -p > "$OUT/$3.png"; echo "home screen $3"
        adb shell am start -n "$ID/.MainActivity" > /dev/null ;;
      "ADB home-record") adb shell input keyevent 3; sleep 3; adb shell screenrecord --time-limit "$4" "/sdcard/$3.mp4"; sleep 1
        adb pull "/sdcard/$3.mp4" "$OUT/$3.mp4" > /dev/null 2>&1; echo "recorded $3"; adb shell am start -n "$ID/.MainActivity" > /dev/null ;;
      "ADB widget-scratch") scratch || true ;;
      "ADB allow-notes") adb shell pm grant "$ID" android.permission.POST_NOTIFICATIONS ;;
      "ADB widget-tap") W="${*:3}"   # the widget's name, when it is not Word of the day
        adb shell input keyevent 3; sleep 3; tap_node "the widget" "content-desc=\"${W:-Kanji of the day}\"" || true ;;
    esac
  done < <(grep -aE '^(SHOT|ADB) ' "$LOG" | tail -n +$((seen + 1)))
  grep -aq '"done":true' "$LOG" && break
  adb get-state > /dev/null 2>&1 || { sleep 5; adb get-state > /dev/null 2>&1 || { echo "The emulator went away"; break; }; }
  now=$(wc -c < "$ALL"); if [ "$now" = "$size" ]; then still=$((still + 1)); else still=0; size=$now; fi
  [ "$still" -lt 45 ] || { echo "The emulator froze: its log has been silent for 45 seconds"; break; }
  sleep 1
done
# Midnight with the app not opened: the phone's clock goes to 11 minutes before midnight and the test waits for the widgets'
# own midnight alarm (WordWidget.armMidnight), which must ring before 00:02. The test left today's word
# uncovered and "practised today" there, so after midnight the word must be gold again and the streaks waiting. Pictures:
# widgets-5-before-midnight.png and widgets-6-after-midnight.png. Last of all: becoming root restarts the link to the
# phone, which ends the log read above
if grep -aq '"streakTomorrow":true' "$LOG"; then
  adb shell input keyevent 3; sleep 2
  adb exec-out screencap -p > "$OUT/streak-5-same-day.png" || true
  adb shell settings put global auto_time 0
  if adb root 2>&1 | grep -qi 'cannot'; then echo "no root on this emulator: midnight was not tried"
  else
    sleep 4; adb wait-for-device
    NOW=$(adb shell date +%s | tr -dc '0-9'); INTO=$(adb shell date +%H:%M:%S | tr -dc '0-9:')
    IFS=: read -r hh mm ss <<< "$INTO"
    LEFT=$(( 86400 - (10#$hh * 3600 + 10#$mm * 60 + 10#$ss) ))
    adb logcat -c
    adb shell "date @$((NOW + LEFT - 660))" > /dev/null 2>&1 && echo "clock 11 minutes before midnight: $(adb shell date)"
    sleep 10   # the home screen is still showing: the phone's link was restarted, not the screen
    adb exec-out screencap -p > "$OUT/widgets-5-before-midnight.png" || true
    MID=""
    for i in $(seq 1 84); do   # up to 14 minutes
      sleep 10
      W=$(adb logcat -d -s ShiWidget:I | grep -c 'word: midnight'); K=$(adb logcat -d -s ShiWidget:I | grep -c 'streak: midnight')
      if [ "$W" -gt 0 ] && [ "$K" -gt 0 ]; then MID=true; break; fi
    done
    adb logcat -d -s ShiWidget:I | grep midnight || true
    echo "clock now: $(adb shell date)"
    sleep 3; adb exec-out screencap -p > "$OUT/widgets-6-after-midnight.png" || true
    LATE=$(adb logcat -d -s ShiWidget:I | grep midnight | grep -v ' 00:0[01]:' | head -1)
    if [ -z "$MID" ]; then MID='"FAILED the widgets were not woken at midnight"'
    elif [ -n "$LATE" ]; then MID="\"FAILED woken late: ${LATE//\"/}\""; fi
    echo "SELFTEST {\"widgetsMidnight\":$MID}" >> "$LOG"
  fi
fi
# One copy of the app, never two: Android builds the app's screen anew when something changes that the app can't take in its
# stride (new wallpaper colours, a new font size). The page of the old screen must end with it. Every page of the test
# version says "ALIVE <its own name>" every 2 seconds; the font size is changed here, and after that only one name may be heard
ONE=""
if grep -aq '"done":true' "$LOG"; then
  ALL2=$OUT/phone-restart.log
  adb logcat -c; adb logcat -v time > "$ALL2" &
  adb shell am start -n "$ID/.MainActivity" > /dev/null; sleep 8
  before=$(grep -a 'Capacitor/Console' "$ALL2" | grep -ao 'ALIVE [a-z0-9]*' | sort -u | tr '\012' ' ')
  adb shell settings put system font_scale 1.15; sleep 14
  from=$(wc -c < "$ALL2"); sleep 12
  after=$(tail -c +"$from" "$ALL2" | grep -a 'Capacitor/Console' | grep -ao 'ALIVE [a-z0-9]*' | sort -u | tr '\012' ' ')
  rebuilt=$(grep -ac 'Capacitor.*App destroyed' "$ALL2")
  adb shell settings put system font_scale 1.0
  echo "pages alive before the screen was rebuilt: ${before:-none} | screens ended: $rebuilt | pages alive after: ${after:-none}"
  if [ "$rebuilt" -lt 1 ]; then ONE="Android didn't rebuild the screen, so nothing was tested"
  elif [ "$(echo $after | wc -w)" != 2 ]; then ONE="$(( $(echo $after | wc -w) / 2 )) pages alive after the screen was rebuilt, not 1"
  elif [ "$before" = "$after" ]; then ONE="the old page is the one still alive"; fi
  [ -z "$ONE" ] && ONE=true || ONE="\"FAILED $ONE\""
  echo "SELFTEST {\"onePage\":$ONE}" >> "$LOG"
fi
# the phone on silent: a tap buzzes, none with the app's Vibration switch off, and the web view's own buzz stays mute
if grep -aq '"silentBuzz"' "$LOG"; then
  b=${BUZZES[before]:-x}; t=${BUZZES[tapped]:-x}; o=${BUZZES[switched-off]:-x}; w=${BUZZES[web-view]:-x}
  if ! echo "${RINGER:-}" | grep -qi silent; then BUZZ="\"FAILED the emulator was not put on silent: ${RINGER:-}\""
  elif ! [ "$t" -gt "$b" ] 2>/dev/null; then BUZZ="\"FAILED no buzz for a tap on silent ($b then $t)\""
  elif [ "$o" != "$t" ]; then BUZZ="\"FAILED it buzzed with Vibration off ($t then $o)\""
  else BUZZ="{\"tap\":$((t - b)),\"webViewAlone\":$((w - o))}"; fi
  echo "SELFTEST {\"buzzOnSilent\":$BUZZ}" >> "$LOG"
fi
adb exec-out screencap -p > "$OUT/last.png" || true
grep -a 'SELFTEST {' "$LOG" || true
grep -aq '"done":true' "$LOG" || { echo "The self-test didn't finish. Last lines:"; tail -40 "$LOG"; grep -a 'AndroidRuntime\|FATAL' "$ALL" | tail -20; exit 1; }
! grep -aq 'SELFTEST.*FAILED' "$LOG" || { echo "Some checks failed"; exit 1; }
