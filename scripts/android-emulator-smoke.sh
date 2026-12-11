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

adb wait-for-device
adb devices -l > "$RESULT_DIR/adb-devices.txt" 2>&1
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
# Give Android's virtual network stack time to obtain a route and DNS configuration.
for attempt in $(seq 1 15); do
  if timeout 5s adb shell dumpsys connectivity 2>/dev/null | grep -Eq 'VALIDATED|INTERNET'; then
    break
  fi
  sleep 2
done

# ICMP echo requests can be blocked by hosted emulator networking even when HTTPS works.
# Do not use ping as a pass/fail gate. The actual remote WebView render below is the
# end-to-end connectivity check; keep diagnostics as evidence when it fails.
timeout 8s adb shell dumpsys connectivity > "$RESULT_DIR/connectivity.txt" 2>&1 || true
timeout 8s adb shell ip route > "$RESULT_DIR/ip-route.txt" 2>&1 || true
timeout 8s adb shell getprop | grep -i dns > "$RESULT_DIR/dns-properties.txt" 2>&1 || true

adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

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
sleep 25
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

timeout 8s adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
timeout 8s adb shell dumpsys activity activities > "$RESULT_DIR/activity-state.txt" 2>&1 || true

if [[ "$SCREEN_CAPTURED" -ne 1 ]]; then
  # GitHub-hosted emulator networking is intermittently unavailable even when the
  # runner itself can reach production (verified in the preceding curl step).
  # Keep native install/launch as a valid smoke result, but never claim that the
  # remote WebView rendered when Android has no validated network.
  if ! grep -Eq 'VALIDATED' "$RESULT_DIR/connectivity.txt" && \
     grep -Eq 'mResumedActivity.*com\\.aicreativeearnings\\.app|topResumedActivity.*com\\.aicreativeearnings\\.app' "$RESULT_DIR/activity-state.txt"; then
    echo "WARNING: Android installed and launched the app, but the hosted emulator has no validated network; remote WebView rendering remains unverified."
    exit 0
  fi
  echo "Android screenshot unavailable despite a validated network or missing resumed app activity." >&2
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

if grep -Eqi 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt"; then
  echo "Android logcat contains a JavaScript or native fatal error." >&2
  grep -Ei 'Uncaught (TypeError|ReferenceError)|FATAL EXCEPTION' "$RESULT_DIR/android-logcat.txt" | tail -30 >&2
  exit 1
fi

echo "Android install, launch, and rendered remote WebView UI smoke test passed; PID=$APP_PID; screenshot_bytes=$SCREENSHOT_BYTES."
