#!/usr/bin/env bash
set -euo pipefail

RESULT_DIR="android-smoke-results"
APK_PATH="${APK_PATH:-artifacts/app-debug.apk}"
PACKAGE_ID="com.aicreativeearnings.app"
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

adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

APP_PID=""
for attempt in $(seq 1 10); do
  APP_PID="$(timeout 8s adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')" || true
  [[ -n "$APP_PID" ]] && break
  sleep 2
done
if [[ -z "$APP_PID" ]]; then
  timeout 12s adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

# Capture logs before screen capture so emulator disconnects still leave useful evidence.
sleep 10
timeout 12s adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
timeout 15s adb shell screencap -p /sdcard/creativeops-home.png > "$RESULT_DIR/screenshot-command.txt" 2>&1 || {
  timeout 10s adb devices -l > "$RESULT_DIR/adb-after-screenshot-failure.txt" 2>&1 || true
  echo "Could not capture the Android screen; see screenshot-command.txt and android-logcat.txt." >&2
  exit 1
}
timeout 15s adb pull /sdcard/creativeops-home.png "$RESULT_DIR/android-home.png" >> "$RESULT_DIR/screenshot-command.txt" 2>&1 || {
  echo "Could not pull the Android screenshot." >&2
  exit 1
}
file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"
SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
  echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
  exit 1
fi

# The app uses a dark UI. A nearly pure-white WebView viewport indicates a blank page.
VIEWPORT_MEAN="$(convert "$RESULT_DIR/android-home.png" -crop 100%x78%+0+10% -colorspace Gray -format "%[fx:mean]" info:)"
printf '%s\n' "$VIEWPORT_MEAN" > "$RESULT_DIR/viewport-mean.txt"
if awk "BEGIN { exit !($VIEWPORT_MEAN >= 0.97) }"; then
  echo "Android app launched, but its WebView viewport is nearly white (mean=$VIEWPORT_MEAN); refusing a false-positive smoke pass." >&2
  echo "See android-home.png and android-logcat.txt for diagnostics." >&2
  exit 1
fi
echo "Android install/launch and rendered-page smoke test passed; PID=$APP_PID; screenshot=${SCREENSHOT_BYTES} bytes."#!/usr/bin/env bash
set -euo pipefail

RESULT_DIR="android-smoke-results"
APK_PATH="${APK_PATH:-artifacts/app-debug.apk}"
PACKAGE_ID="com.aicreativeearnings.app"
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

adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

sleep 8

APP_PID="$(adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')"
if [[ -z "$APP_PID" ]]; then
  adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

adb shell screencap -p /sdcard/creativeops-home.png
adb pull /sdcard/creativeops-home.png "$RESULT_DIR/android-home.png" >/dev/null
file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"
SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
  echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
  exit 1
fi

adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1
echo "Android install/launch smoke test passed; PID=$APP_PID; screenshot=${SCREENSHOT_BYTES} bytes."
