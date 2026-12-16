#!/bin/bash
# simulator.sh <App.app> <result folder> [iphone|ipad]: runs the self-test build in a new simulator. Fails unless every
# check passed, the test got to its end and the system lists the app's home-screen widgets.
set -euo pipefail
APP=$1; OUT=$2; KIND=${3:-iphone}; ID=app.shikanji.ios; LOG=$OUT/console.log
mkdir -p "$OUT"; : > "$LOG"
# the newest iOS on this Mac, and the newest plain Pro iPhone or 11-inch iPad Pro it supports
read -r TYPE RUNTIME < <(xcrun simctl list runtimes -j | KIND=$KIND python3 -c "
import json, os, re, sys
name = r'iPad Pro 11-inch \(M(\d+)\).*' if os.environ['KIND'] == 'ipad' else r'iPhone (\d+) Pro'
rs = [r for r in json.load(sys.stdin)['runtimes'] if r['isAvailable'] and '.iOS-' in r['identifier']]
r = max(rs, key=lambda r: [int(n) for n in r['version'].split('.')])
ps = [(int(m[1]), d['identifier']) for d in r['supportedDeviceTypes'] if (m := re.fullmatch(name, d['name']))]
print(max(ps)[1], r['identifier'])")
echo "$TYPE on $RUNTIME"
SIM=$(xcrun simctl create "shikanji-$KIND" "$TYPE" "$RUNTIME")
xcrun simctl bootstatus "$SIM" -b > /dev/null
xcrun simctl install "$SIM" "$APP"
# the home-screen widgets: the system must know the widget part inside the app (ShiWidgets.appex)
for _ in 1 2 3 4 5; do xcrun simctl spawn "$SIM" pluginkit -m -v -p com.apple.widgetkit-extension > "$OUT/widgets.txt" 2>&1 || true
  grep -q "$ID.widgets" "$OUT/widgets.txt" && break; sleep 3; done
cat "$OUT/widgets.txt"
grep -q "$ID.widgets" "$OUT/widgets.txt" || { echo "The system does not list the widgets ($ID.widgets)"; exit 1; }
xcrun simctl launch --console-pty --terminate-running-process "$SIM" "$ID" > "$LOG" 2>&1 &
seen=0; opened=0
for _ in $(seq 1 600); do   # at most 10 minutes, plus the screenshots
  while IFS= read -r name; do
    xcrun simctl io "$SIM" screenshot "$OUT/$name.png" > /dev/null 2>&1; seen=$((seen + 1)); echo "screenshot $name"
  done < <(grep -oE 'SHOT [0-9a-z-]+' "$LOG" | awk '{print $2}' | tail -n +$((seen + 1)))
  while IFS= read -r url; do   # "SIM openurl address": as a tap on a widget does
    xcrun simctl openurl "$SIM" "$url" || echo "could not open $url"; opened=$((opened + 1)); echo "opened $url"
  done < <(grep -oE 'SIM openurl [a-z-]+://[a-z]+' "$LOG" | awk '{print $3}' | tail -n +$((opened + 1)))
  grep -q '"done":true' "$LOG" && break
  sleep 1
done
xcrun simctl io "$SIM" screenshot "$OUT/last.png" > /dev/null 2>&1 || true
xcrun simctl shutdown "$SIM" || true
grep -o 'SELFTEST {.*' "$LOG" || true
grep -q '"done":true' "$LOG" || { echo "The self-test didn't finish. Last lines:"; tail -40 "$LOG"; exit 1; }
! grep -q 'SELFTEST.*FAILED' "$LOG" || { echo "Some checks failed"; exit 1; }
