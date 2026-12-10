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

adb shell pm grant "$PACKAGE_ID" android.permission.POST_NOTIFICATIONS || true
adb shell am force-stop "$PACKAGE_ID" || true
adb shell monkey -p "$PACKAGE_ID" -c android.intent.category.LAUNCHER 1 | tee "$RESULT_DIR/launch.txt"

sleep 12

APP_PID="$(adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')"
if [[ -z "$APP_PID" ]]; then
  adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

adb shell dumpsys activity activities > "$RESULT_DIR/activities.txt"
if ! grep -Fq "$PACKAGE_ID" "$RESULT_DIR/activities.txt"; then
  echo "The app process exists but is not present in the active Android activities." >&2
  exit 1
fi

adb shell screencap -p /sdcard/creativeops-home.png
adb pull /sdcard/creativeops-home.png "$RESULT_DIR/android-home.png" >/dev/null
file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"

adb shell dumpsys package "$PACKAGE_ID" > "$RESULT_DIR/package.txt"
if ! grep -Eq 'android.permission.POST_NOTIFICATIONS: granted=true' "$RESULT_DIR/package.txt"; then
  echo "POST_NOTIFICATIONS is not declared and granted for the Android app." >&2
  exit 1
fi
printf '%s\\n' "POST_NOTIFICATIONS granted" > "$RESULT_DIR/notification-permission.txt"

adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1
adb shell dumpsys notification --noredact > "$RESULT_DIR/android-notifications.txt" 2>&1 || true

echo "Android install/launch smoke test passed; PID=$APP_PID; screenshot and device evidence saved."
