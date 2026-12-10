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
PAGE_READY=0
for attempt in $(seq 1 20); do
  APP_PID="$(adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')"
  if [[ -z "$APP_PID" ]]; then sleep 3; continue; fi
  # Verify that WebView rendered actual page text, not merely that Android stayed alive.
  adb shell uiautomator dump /sdcard/creativeops-window.xml >/dev/null 2>&1 || true
  adb pull /sdcard/creativeops-window.xml "$RESULT_DIR/android-window.xml" >/dev/null 2>&1 || true
  if [[ -s "$RESULT_DIR/android-window.xml" ]] && grep -Eq "استودیوی درآمد خلاق|AI Creative|اول سفارش معتبر" "$RESULT_DIR/android-window.xml"; then
    PAGE_READY=1
    break
  fi
  sleep 3
done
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
if [[ "$PAGE_READY" -ne 1 ]]; then
  echo "Android process stayed alive, but expected page content did not render within 60 seconds." >&2
  echo "See android-window.xml, android-home.png and android-logcat.txt for diagnostics." >&2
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
