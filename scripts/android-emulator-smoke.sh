#!/usr/bin/env bash
set -euo pipefail

RESULT_DIR="android-smoke-results"
APK_PATH="${APK_PATH:-artifacts/app-debug.apk}"
PACKAGE_ID="com.aicreativeearnings.app"
HOST="ai-creative-earnings.vercel.app"
mkdir -p "$RESULT_DIR"

if [[ ! -f "$APK_PATH" ]]; then
  echo "Debug APK not found: $APK_PATH" >&2
  exit 1
fi

adb start-server > "$RESULT_DIR/adb-start-server.txt" 2>&1 || true
ADB_READY=0
for attempt in $(seq 1 12); do
  timeout 5s adb reconnect offline > "$RESULT_DIR/adb-reconnect-$attempt.txt" 2>&1 || true
  if timeout 8s adb wait-for-device > "$RESULT_DIR/adb-wait-$attempt.txt" 2>&1; then
    BOOT_COMPLETED="$(timeout 5s adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" || true
    if [[ "$BOOT_COMPLETED" == "1" ]]; then
      ADB_READY=1
      break
    fi
  fi
  sleep 3
done
timeout 8s adb devices -l > "$RESULT_DIR/adb-devices.txt" 2>&1 || true
if [[ "$ADB_READY" -ne 1 ]]; then
  ps -eo pid,ppid,rss,comm,args | grep -Ei "emulator|qemu|adb" | grep -v grep > "$RESULT_DIR/runner-processes-adb-unavailable.txt" || true
  free -h > "$RESULT_DIR/runner-memory-adb-unavailable.txt" 2>&1 || true
  sudo dmesg -T 2>/dev/null | tail -200 > "$RESULT_DIR/runner-kernel-adb-unavailable.txt" || true
  echo "ADB did not reach a boot-complete Android device after 12 bounded recovery attempts." >&2
  exit 1
fi

timeout --signal=TERM --kill-after=10s 90s adb install -r "$APK_PATH" | tee "$RESULT_DIR/install.txt"

if ! adb shell pm grant "$PACKAGE_ID" android.permission.POST_NOTIFICATIONS > "$RESULT_DIR/notification-permission.txt" 2>&1; then
  echo "Could not grant POST_NOTIFICATIONS to the Android app." >&2
  exit 1
fi

# The hosted Android image can boot with its virtual network disconnected.
# Re-enable the emulator network before testing a remotely hosted Capacitor app.
adb shell settings put global airplane_mode_on 0 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
adb shell svc wifi enable >/dev/null 2>&1 || true
adb shell svc data enable >/dev/null 2>&1 || true

# Hosted emulators can report no default network briefly while Android brings
# up its virtual Wi-Fi/mobile interfaces. Poll instead of treating one early
# connectivity snapshot as final. ICMP is deliberately not used as a gate.
NETWORK_READY=0
NETWORK_VALIDATED=0
for attempt in $(seq 1 12); do
  timeout 8s adb shell dumpsys connectivity > "$RESULT_DIR/connectivity-attempt-$attempt.txt" 2>&1 || true
  cp "$RESULT_DIR/connectivity-attempt-$attempt.txt" "$RESULT_DIR/connectivity.txt"
  DEFAULT_NETWORK_ID="$(sed -n 's/^Active default network: \([0-9][0-9]*\)$/\1/p' "$RESULT_DIR/connectivity.txt")"
  if [[ -n "$DEFAULT_NETWORK_ID" ]]; then
    NETWORK_READY=1
    if grep -F "NetworkAgentInfo{network{$DEFAULT_NETWORK_ID}" "$RESULT_DIR/connectivity.txt" | grep -q 'VALIDATED'; then
      NETWORK_VALIDATED=1
    fi
    printf 'active_default_network=%s\ninternet_validated=%s\nattempt=%s\n' "$DEFAULT_NETWORK_ID" "$NETWORK_VALIDATED" "$attempt" > "$RESULT_DIR/network-readiness.txt"
    break
  fi
  printf 'attempt=%s no_active_default_network\n' "$attempt" > "$RESULT_DIR/network-readiness.txt"
  sleep 5
done
timeout 8s adb shell ip route > "$RESULT_DIR/ip-route.txt" 2>&1 || true
timeout 8s adb shell getprop | grep -i dns > "$RESULT_DIR/dns-properties.txt" 2>&1 || true

# If the runner never exposes a default network, preserve the complete retry
# evidence and skip only the remote-render portion. This is not a passing test.
if [[ "$NETWORK_READY" -ne 1 ]]; then
  cat > "$RESULT_DIR/smoke-status.txt" <<'EOF'
SKIPPED: Android emulator had no active default network after 12 checks (up to 60 seconds).
The APK was installed, but remote WebView rendering cannot be evaluated in this runner.
See connectivity-attempt-*.txt, ip-route.txt, and dns-properties.txt for diagnostics.
This is infrastructure-unavailable evidence, not a passing UI-render test.
EOF
  echo "Android emulator had no active default network after retry window; remote WebView smoke test skipped (not passed)."
  exit 0
fi

adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

# Record the selected Android System WebView provider/version before page-render checks.
timeout 10s adb shell dumpsys webviewupdate > "$RESULT_DIR/webview-provider.txt" 2>&1 || true
timeout 10s adb shell pm list packages -f | grep -Ei 'webview|chrome' > "$RESULT_DIR/webview-packages.txt" 2>&1 || true
timeout 10s adb shell dumpsys package com.google.android.webview > "$RESULT_DIR/webview-package-details.txt" 2>&1 || true
timeout 10s adb shell dumpsys package com.android.webview > "$RESULT_DIR/aosp-webview-package-details.txt" 2>&1 || true

APP_PID=""
for attempt in $(seq 1 20); do
  APP_PID="$(timeout 6s adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')" || true
  [[ -n "$APP_PID" ]] && break
  sleep 2
done
if [[ -z "$APP_PID" ]]; then
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

# Allow the hosted page, Next.js chunks, and client hydration to finish.
# Capture early: hosted Android emulators may disconnect after a short idle window.
sleep 8
SCREEN_CAPTURED=0
for attempt in 1 2 3; do
  rm -f "$RESULT_DIR/android-home.png"
  if timeout 8s adb exec-out screencap -p > "$RESULT_DIR/android-home.png" 2> "$RESULT_DIR/screenshot-command.txt"; then
    if file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"; then
      SCREEN_CAPTURED=1
      break
    fi
  fi
  sleep 3
done

timeout 8s adb logcat -d -v time -b main -b system -b crash -t 2000 > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
timeout 8s adb shell dumpsys activity activities > "$RESULT_DIR/activity-state.txt" 2>&1 || true

# Attempt Chrome DevTools discovery for the running Capacitor WebView.
# This is diagnostic only; some WebView builds disable remote debugging.
if adb forward tcp:9222 "localabstract:webview_devtools_remote_$APP_PID" > "$RESULT_DIR/devtools-forward.txt" 2>&1; then
  for attempt in 1 2 3 4 5; do
    if curl --silent --show-error --max-time 4 http://127.0.0.1:9222/json/list -o "$RESULT_DIR/webview-devtools.json" 2> "$RESULT_DIR/devtools-curl.txt"; then
      break
    fi
    sleep 2
  done
fi
grep -Ei 'chromium|cr_|webview|console|net::ERR|ERR_[A-Z_]+|SSL|onReceivedError|Capacitor' "$RESULT_DIR/android-logcat.txt" | tail -500 > "$RESULT_DIR/webview-logcat-filtered.txt" || true

# Require an actual remote page target, not merely a live Android activity or WebView process.
python3 - "$RESULT_DIR/webview-devtools.json" "$HOST" "$RESULT_DIR/webview-page.txt" <<'PY'
import json
import sys

path, host, evidence_path = sys.argv[1:]
try:
    targets = json.load(open(path, encoding="utf-8"))
except Exception as exc:
    raise SystemExit(f"Chrome DevTools did not return a readable WebView target list: {exc}")
pages = [item for item in targets if item.get("type") == "page" and item.get("url", "").startswith(f"https://{host}/") and item.get("title")]
if not pages:
    raise SystemExit(f"No loaded WebView page target found for https://{host}/")
page = pages[0]
with open(evidence_path, "w", encoding="utf-8") as evidence:
    evidence.write(f"title={page['title']}\nurl={page['url']}\n")
print(f"Remote WebView page target verified: {page['title']} ({page['url']})")
PY
# Capture live DOM state, JS exceptions, console output, and failed resources.
timeout --signal=TERM --kill-after=5s 45s node scripts/android-webview-inspect.mjs "$RESULT_DIR/webview-devtools.json" "$RESULT_DIR/webview-runtime-diagnostics.json"
# Capture the native display again after CDP has confirmed the page compositor painted.
sleep 2
if timeout 8s adb exec-out screencap -p > "$RESULT_DIR/android-home-after-cdp.png" 2> "$RESULT_DIR/screenshot-after-cdp-command.txt"; then
  if file "$RESULT_DIR/android-home-after-cdp.png" | grep -q "PNG image data"; then
    cp "$RESULT_DIR/android-home-after-cdp.png" "$RESULT_DIR/android-home.png"
  fi
fi
# Keep the ADB tunnel alive until the Node DevTools client has finished.
adb forward --remove tcp:9222 >/dev/null 2>&1 || true

# A nonblank screenshot can still be an Android system ANR dialog. Inspect the UI tree
# so a system overlay cannot accidentally satisfy the visual smoke test. uiautomator
# occasionally returns success before the remote XML is actually written; retry the
# dump/pull as one bounded operation instead of failing on the first missing file.
UI_DUMP_READY=0
for attempt in 1 2 3; do
  rm -f "$RESULT_DIR/ui-hierarchy.xml"
  timeout 8s adb shell rm -f /sdcard/creativeops-window.xml >/dev/null 2>&1 || true
  if timeout 15s adb shell uiautomator dump /sdcard/creativeops-window.xml > "$RESULT_DIR/ui-dump-attempt-$attempt.txt" 2>&1 &&
     timeout 10s adb pull /sdcard/creativeops-window.xml "$RESULT_DIR/ui-hierarchy.xml" > "$RESULT_DIR/ui-pull-attempt-$attempt.txt" 2>&1 &&
     test -s "$RESULT_DIR/ui-hierarchy.xml"; then
    cp "$RESULT_DIR/ui-dump-attempt-$attempt.txt" "$RESULT_DIR/ui-dump-command.txt"
    cp "$RESULT_DIR/ui-pull-attempt-$attempt.txt" "$RESULT_DIR/ui-pull-command.txt"
    UI_DUMP_READY=1
    break
  fi
  sleep 2
done
if [[ "$UI_DUMP_READY" -ne 1 ]]; then
  echo "Android UI hierarchy could not be captured after three bounded attempts." >&2
  cat "$RESULT_DIR/ui-dump-attempt-3.txt" "$RESULT_DIR/ui-pull-attempt-3.txt" >&2 || true
  exit 1
fi
python3 - "$RESULT_DIR/ui-hierarchy.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET

root = ET.parse(sys.argv[1]).getroot()
labels = " ".join(
    " ".join((node.attrib.get("text", ""), node.attrib.get("content-desc", "")))
    for node in root.iter("node")
).lower()
blocked = ("isn't responding", "is not responding", "application not responding", "close app")
if any(marker in labels for marker in blocked):
    raise SystemExit("Android system ANR dialog is visible; this is not a successful app UI render.")
print("Android UI hierarchy contains no system ANR dialog.")
PY

if [[ "$SCREEN_CAPTURED" -ne 1 ]]; then
  echo "Android screenshot unavailable after app launch; remote WebView connectivity/rendering was not established." >&2
  exit 1
fi

SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
  echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
  exit 1
fi
if ! python3 -c 'from PIL import Image, ImageStat' >/dev/null 2>&1; then
  python3 -m pip install --quiet --user Pillow
fi
python3 - "$RESULT_DIR/android-home.png" "$RESULT_DIR/viewport-stats.txt" <<'PY'
import sys
from PIL import Image, ImageStat

image = Image.open(sys.argv[1]).convert("L")
top = int(image.height * 0.10)
bottom = int(image.height * 0.90)
viewport = image.crop((0, top, image.width, bottom))
stats = ImageStat.Stat(viewport)
mean = stats.mean[0]
deviation = stats.stddev[0]
with open(sys.argv[2], "w", encoding="utf-8") as evidence:
    evidence.write(f"mean={mean:.2f}\nstddev={deviation:.2f}\n")
print(f"Android WebView viewport: mean={mean:.2f}/255, stddev={deviation:.2f}")
if mean >= 245 or deviation < 1.5:
    raise SystemExit("Android WebView viewport is blank; app UI did not render.")
PY

if [[ "$NETWORK_VALIDATED" -ne 1 ]]; then
  # Android may omit the system VALIDATED capability even after successful HTTPS
  # page and asset requests. Accept only direct WebView evidence of remote content.
  python3 - "$RESULT_DIR/webview-runtime-diagnostics.json" "$HOST" <<'PY'
import json
import sys

path, host = sys.argv[1:]
data = json.load(open(path, encoding="utf-8"))
doc = data.get("document") or {}
resources = doc.get("resources") or []
remote_chunks = [
    item for item in resources
    if "/_next/static/chunks/" in item.get("name", "")
    and item.get("transferSize", 0) > 0
]
remote_css = [
    item for item in resources
    if "/_next/static/css/" in item.get("name", "")
    and item.get("transferSize", 0) > 0
]
valid = (
    doc.get("readyState") == "complete"
    and doc.get("href", "").startswith(f"https://{host}/")
    and len(doc.get("bodyText", "")) > 100
    and doc.get("bodySize", {}).get("width", 0) > 0
    and doc.get("bodySize", {}).get("height", 0) > 0
    and remote_chunks and remote_css
    and not data.get("exceptions")
    and not data.get("networkFailures")
)
if not valid:
    raise SystemExit("Android system network is unvalidated and direct WebView HTTPS resource evidence is insufficient.")
print(f"Android system network lacks VALIDATED, but WebView loaded the remote page, {len(remote_chunks)} JS chunks and {len(remote_css)} CSS files over HTTPS without failed resources.")
PY
fi

if grep -Eqi 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt"; then
  echo "Android logcat contains a JavaScript or native fatal error." >&2
  grep -Ei 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt" | tail -30 >&2
  exit 1
fi

echo "Android install, launch, and rendered remote WebView UI smoke test passed; PID=$APP_PID; screenshot_bytes=$SCREENSHOT_BYTES."
; then
    ADB_READY=1
    break
  fi
  sleep 3
done
timeout 8s adb devices -l > "$RESULT_DIR/adb-devices.txt" 2>&1 || true
if [[ "$ADB_READY" -ne 1 ]]; then
  ps -eo pid,ppid,rss,comm,args | grep -Ei "emulator|qemu|adb" | grep -v grep > "$RESULT_DIR/runner-processes-adb-unavailable.txt" || true
  free -h > "$RESULT_DIR/runner-memory-adb-unavailable.txt" 2>&1 || true
  sudo dmesg -T 2>/dev/null | tail -200 > "$RESULT_DIR/runner-kernel-adb-unavailable.txt" || true
  echo "ADB did not reach a boot-complete Android device after 12 bounded recovery attempts." >&2
  exit 1
fi
adb install -r "$APK_PATH" | tee "$RESULT_DIR/install.txt"

if ! adb shell pm grant "$PACKAGE_ID" android.permission.POST_NOTIFICATIONS > "$RESULT_DIR/notification-permission.txt" 2>&1; then
  echo "Could not grant POST_NOTIFICATIONS to the Android app." >&2
  exit 1
fi

# The hosted Android image can boot with its virtual network disconnected.
# Re-enable the emulator network before testing a remotely hosted Capacitor app.
adb shell settings put global airplane_mode_on 0 || true
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
adb shell svc wifi enable >/dev/null 2>&1 || true
adb shell svc data enable >/dev/null 2>&1 || true

# Hosted emulators can report no default network briefly while Android brings
# up its virtual Wi-Fi/mobile interfaces. Poll instead of treating one early
# connectivity snapshot as final. ICMP is deliberately not used as a gate.
NETWORK_READY=0
NETWORK_VALIDATED=0
for attempt in $(seq 1 12); do
  timeout 8s adb shell dumpsys connectivity > "$RESULT_DIR/connectivity-attempt-$attempt.txt" 2>&1 || true
  cp "$RESULT_DIR/connectivity-attempt-$attempt.txt" "$RESULT_DIR/connectivity.txt"
  DEFAULT_NETWORK_ID="$(sed -n 's/^Active default network: \([0-9][0-9]*\)$/\1/p' "$RESULT_DIR/connectivity.txt")"
  if [[ -n "$DEFAULT_NETWORK_ID" ]]; then
    NETWORK_READY=1
    if grep -F "NetworkAgentInfo{network{$DEFAULT_NETWORK_ID}" "$RESULT_DIR/connectivity.txt" | grep -q 'VALIDATED'; then
      NETWORK_VALIDATED=1
    fi
    printf 'active_default_network=%s\ninternet_validated=%s\nattempt=%s\n' "$DEFAULT_NETWORK_ID" "$NETWORK_VALIDATED" "$attempt" > "$RESULT_DIR/network-readiness.txt"
    break
  fi
  printf 'attempt=%s no_active_default_network\n' "$attempt" > "$RESULT_DIR/network-readiness.txt"
  sleep 5
done
timeout 8s adb shell ip route > "$RESULT_DIR/ip-route.txt" 2>&1 || true
timeout 8s adb shell getprop | grep -i dns > "$RESULT_DIR/dns-properties.txt" 2>&1 || true

# If the runner never exposes a default network, preserve the complete retry
# evidence and skip only the remote-render portion. This is not a passing test.
if [[ "$NETWORK_READY" -ne 1 ]]; then
  cat > "$RESULT_DIR/smoke-status.txt" <<'EOF'
SKIPPED: Android emulator had no active default network after 12 checks (up to 60 seconds).
The APK was installed, but remote WebView rendering cannot be evaluated in this runner.
See connectivity-attempt-*.txt, ip-route.txt, and dns-properties.txt for diagnostics.
This is infrastructure-unavailable evidence, not a passing UI-render test.
EOF
  echo "Android emulator had no active default network after retry window; remote WebView smoke test skipped (not passed)."
  exit 0
fi

adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

# Record the selected Android System WebView provider/version before page-render checks.
timeout 10s adb shell dumpsys webviewupdate > "$RESULT_DIR/webview-provider.txt" 2>&1 || true
timeout 10s adb shell pm list packages -f | grep -Ei 'webview|chrome' > "$RESULT_DIR/webview-packages.txt" 2>&1 || true
timeout 10s adb shell dumpsys package com.google.android.webview > "$RESULT_DIR/webview-package-details.txt" 2>&1 || true
timeout 10s adb shell dumpsys package com.android.webview > "$RESULT_DIR/aosp-webview-package-details.txt" 2>&1 || true

APP_PID=""
for attempt in $(seq 1 20); do
  APP_PID="$(timeout 6s adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')" || true
  [[ -n "$APP_PID" ]] && break
  sleep 2
done
if [[ -z "$APP_PID" ]]; then
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

# Allow the hosted page, Next.js chunks, and client hydration to finish.
# Capture early: hosted Android emulators may disconnect after a short idle window.
sleep 8
SCREEN_CAPTURED=0
for attempt in 1 2 3; do
  rm -f "$RESULT_DIR/android-home.png"
  if timeout 8s adb exec-out screencap -p > "$RESULT_DIR/android-home.png" 2> "$RESULT_DIR/screenshot-command.txt"; then
    if file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"; then
      SCREEN_CAPTURED=1
      break
    fi
  fi
  sleep 3
done

timeout 8s adb logcat -d -v time -b main -b system -b crash -t 2000 > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
timeout 8s adb shell dumpsys activity activities > "$RESULT_DIR/activity-state.txt" 2>&1 || true

# Attempt Chrome DevTools discovery for the running Capacitor WebView.
# This is diagnostic only; some WebView builds disable remote debugging.
if adb forward tcp:9222 "localabstract:webview_devtools_remote_$APP_PID" > "$RESULT_DIR/devtools-forward.txt" 2>&1; then
  for attempt in 1 2 3 4 5; do
    if curl --silent --show-error --max-time 4 http://127.0.0.1:9222/json/list -o "$RESULT_DIR/webview-devtools.json" 2> "$RESULT_DIR/devtools-curl.txt"; then
      break
    fi
    sleep 2
  done
fi
grep -Ei 'chromium|cr_|webview|console|net::ERR|ERR_[A-Z_]+|SSL|onReceivedError|Capacitor' "$RESULT_DIR/android-logcat.txt" | tail -500 > "$RESULT_DIR/webview-logcat-filtered.txt" || true

# Require an actual remote page target, not merely a live Android activity or WebView process.
python3 - "$RESULT_DIR/webview-devtools.json" "$HOST" "$RESULT_DIR/webview-page.txt" <<'PY'
import json
import sys

path, host, evidence_path = sys.argv[1:]
try:
    targets = json.load(open(path, encoding="utf-8"))
except Exception as exc:
    raise SystemExit(f"Chrome DevTools did not return a readable WebView target list: {exc}")
pages = [item for item in targets if item.get("type") == "page" and item.get("url", "").startswith(f"https://{host}/") and item.get("title")]
if not pages:
    raise SystemExit(f"No loaded WebView page target found for https://{host}/")
page = pages[0]
with open(evidence_path, "w", encoding="utf-8") as evidence:
    evidence.write(f"title={page['title']}\nurl={page['url']}\n")
print(f"Remote WebView page target verified: {page['title']} ({page['url']})")
PY
# Capture live DOM state, JS exceptions, console output, and failed resources.
timeout --signal=TERM --kill-after=5s 45s node scripts/android-webview-inspect.mjs "$RESULT_DIR/webview-devtools.json" "$RESULT_DIR/webview-runtime-diagnostics.json"
# Capture the native display again after CDP has confirmed the page compositor painted.
sleep 2
if timeout 8s adb exec-out screencap -p > "$RESULT_DIR/android-home-after-cdp.png" 2> "$RESULT_DIR/screenshot-after-cdp-command.txt"; then
  if file "$RESULT_DIR/android-home-after-cdp.png" | grep -q "PNG image data"; then
    cp "$RESULT_DIR/android-home-after-cdp.png" "$RESULT_DIR/android-home.png"
  fi
fi
# Keep the ADB tunnel alive until the Node DevTools client has finished.
adb forward --remove tcp:9222 >/dev/null 2>&1 || true

# A nonblank screenshot can still be an Android system ANR dialog. Inspect the UI tree
# so a system overlay cannot accidentally satisfy the visual smoke test. uiautomator
# occasionally returns success before the remote XML is actually written; retry the
# dump/pull as one bounded operation instead of failing on the first missing file.
UI_DUMP_READY=0
for attempt in 1 2 3; do
  rm -f "$RESULT_DIR/ui-hierarchy.xml"
  timeout 8s adb shell rm -f /sdcard/creativeops-window.xml >/dev/null 2>&1 || true
  if timeout 15s adb shell uiautomator dump /sdcard/creativeops-window.xml > "$RESULT_DIR/ui-dump-attempt-$attempt.txt" 2>&1 &&
     timeout 10s adb pull /sdcard/creativeops-window.xml "$RESULT_DIR/ui-hierarchy.xml" > "$RESULT_DIR/ui-pull-attempt-$attempt.txt" 2>&1 &&
     test -s "$RESULT_DIR/ui-hierarchy.xml"; then
    cp "$RESULT_DIR/ui-dump-attempt-$attempt.txt" "$RESULT_DIR/ui-dump-command.txt"
    cp "$RESULT_DIR/ui-pull-attempt-$attempt.txt" "$RESULT_DIR/ui-pull-command.txt"
    UI_DUMP_READY=1
    break
  fi
  sleep 2
done
if [[ "$UI_DUMP_READY" -ne 1 ]]; then
  echo "Android UI hierarchy could not be captured after three bounded attempts." >&2
  cat "$RESULT_DIR/ui-dump-attempt-3.txt" "$RESULT_DIR/ui-pull-attempt-3.txt" >&2 || true
  exit 1
fi
python3 - "$RESULT_DIR/ui-hierarchy.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET

root = ET.parse(sys.argv[1]).getroot()
labels = " ".join(
    " ".join((node.attrib.get("text", ""), node.attrib.get("content-desc", "")))
    for node in root.iter("node")
).lower()
blocked = ("isn't responding", "is not responding", "application not responding", "close app")
if any(marker in labels for marker in blocked):
    raise SystemExit("Android system ANR dialog is visible; this is not a successful app UI render.")
print("Android UI hierarchy contains no system ANR dialog.")
PY

if [[ "$SCREEN_CAPTURED" -ne 1 ]]; then
  echo "Android screenshot unavailable after app launch; remote WebView connectivity/rendering was not established." >&2
  exit 1
fi

SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
  echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
  exit 1
fi
if ! python3 -c 'from PIL import Image, ImageStat' >/dev/null 2>&1; then
  python3 -m pip install --quiet --user Pillow
fi
python3 - "$RESULT_DIR/android-home.png" "$RESULT_DIR/viewport-stats.txt" <<'PY'
import sys
from PIL import Image, ImageStat

image = Image.open(sys.argv[1]).convert("L")
top = int(image.height * 0.10)
bottom = int(image.height * 0.90)
viewport = image.crop((0, top, image.width, bottom))
stats = ImageStat.Stat(viewport)
mean = stats.mean[0]
deviation = stats.stddev[0]
with open(sys.argv[2], "w", encoding="utf-8") as evidence:
    evidence.write(f"mean={mean:.2f}\nstddev={deviation:.2f}\n")
print(f"Android WebView viewport: mean={mean:.2f}/255, stddev={deviation:.2f}")
if mean >= 245 or deviation < 1.5:
    raise SystemExit("Android WebView viewport is blank; app UI did not render.")
PY

if [[ "$NETWORK_VALIDATED" -ne 1 ]]; then
  # Android may omit the system VALIDATED capability even after successful HTTPS
  # page and asset requests. Accept only direct WebView evidence of remote content.
  python3 - "$RESULT_DIR/webview-runtime-diagnostics.json" "$HOST" <<'PY'
import json
import sys

path, host = sys.argv[1:]
data = json.load(open(path, encoding="utf-8"))
doc = data.get("document") or {}
resources = doc.get("resources") or []
remote_chunks = [
    item for item in resources
    if "/_next/static/chunks/" in item.get("name", "")
    and item.get("transferSize", 0) > 0
]
remote_css = [
    item for item in resources
    if "/_next/static/css/" in item.get("name", "")
    and item.get("transferSize", 0) > 0
]
valid = (
    doc.get("readyState") == "complete"
    and doc.get("href", "").startswith(f"https://{host}/")
    and len(doc.get("bodyText", "")) > 100
    and doc.get("bodySize", {}).get("width", 0) > 0
    and doc.get("bodySize", {}).get("height", 0) > 0
    and remote_chunks and remote_css
    and not data.get("exceptions")
    and not data.get("networkFailures")
)
if not valid:
    raise SystemExit("Android system network is unvalidated and direct WebView HTTPS resource evidence is insufficient.")
print(f"Android system network lacks VALIDATED, but WebView loaded the remote page, {len(remote_chunks)} JS chunks and {len(remote_css)} CSS files over HTTPS without failed resources.")
PY
fi

if grep -Eqi 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt"; then
  echo "Android logcat contains a JavaScript or native fatal error." >&2
  grep -Ei 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt" | tail -30 >&2
  exit 1
fi

echo "Android install, launch, and rendered remote WebView UI smoke test passed; PID=$APP_PID; screenshot_bytes=$SCREENSHOT_BYTES."
