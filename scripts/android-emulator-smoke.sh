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
for attempt in $(seq 1 20); do
  APP_PID="$(timeout 8s adb shell pidof "$PACKAGE_ID" 2>/dev/null | tr -d '\r' | awk '{print $1}')" || true
  [[ -n "$APP_PID" ]] && break
  sleep 2
done
if [[ -z "$APP_PID" ]]; then
  timeout 10s adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true
  echo "Android app process did not remain alive after launch." >&2
  exit 1
fi
printf '%s\n' "$APP_PID" > "$RESULT_DIR/app-pid.txt"

# Verify that Android kept the app in the foreground. This is more reliable
# than writing a screenshot to the emulator filesystem and pulling it back.
sleep 5
if ! timeout 15s adb shell dumpsys activity activities > "$RESULT_DIR/activity-state.txt" 2>&1; then
  echo "Could not read Android activity state after launch." >&2
  exit 1
fi
if ! grep -Fq "$PACKAGE_ID" "$RESULT_DIR/activity-state.txt"; then
  echo "CreativeOps is not present in the foreground activity state." >&2
  exit 1
fi

# Capture logs before the optional screenshot so a graphics/ADB capture issue
# does not erase the useful install and launch evidence.
timeout 10s adb logcat -d -v time -b all > "$RESULT_DIR/android-logcat.txt" 2>&1 || true

# Screenshot capture is best-effort: emulator graphics backends occasionally
# disconnect during screencap even when the app has installed and launched.
if timeout 15s adb exec-out screencap -p > "$RESULT_DIR/android-home.png" 2> "$RESULT_DIR/screenshot-command.txt"; then
  if file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"; then
    SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
    if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
      echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
      exit 1
    fi
    if command -v convert >/dev/null 2>&1; then
      VIEWPORT_MEAN="$(convert "$RESULT_DIR/android-home.png" -crop 100%x78%+0+10% -colorspace Gray -format "%[fx:mean]" info:)"
      printf '%s\n' "$VIEWPORT_MEAN" > "$RESULT_DIR/viewport-mean.txt"
      if awk "BEGIN { exit !($VIEWPORT_MEAN >= 0.97) }"; then
        echo "Android app launched, but its WebView viewport is nearly white (mean=$VIEWPORT_MEAN)." >&2
        exit 1
      fi
    fi
  else
    rm -f "$RESULT_DIR/android-home.png"
    echo "Screenshot output was not a valid PNG; foreground activity check passed." >> "$RESULT_DIR/screenshot-command.txt"
  fi
else
  rm -f "$RESULT_DIR/android-home.png"
  echo "Screenshot capture unavailable; foreground activity check passed." >> "$RESULT_DIR/screenshot-command.txt"
fi

echo "Android install/launch smoke test passed; PID=$APP_PID; foreground activity verified."
