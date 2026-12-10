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
sleep 25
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

# A successful process launch is not enough: verify that the dark web app actually rendered.
if ! timeout 15s adb exec-out screencap -p > "$RESULT_DIR/android-home.png" 2> "$RESULT_DIR/screenshot-command.txt"; then
  echo "Could not capture the Android screen; refusing to treat process launch as a UI pass." >&2
  exit 1
fi
file "$RESULT_DIR/android-home.png" | grep -q "PNG image data"
SCREENSHOT_BYTES="$(stat -c%s "$RESULT_DIR/android-home.png")"
if [[ "$SCREENSHOT_BYTES" -lt 10000 ]]; then
  echo "Android app screenshot is unexpectedly small ($SCREENSHOT_BYTES bytes)." >&2
  exit 1
fi

if ! python3 -c 'from PIL import Image, ImageStat' >/dev/null 2>&1; then
  python3 -m pip install --quiet --user Pillow
fi
python3 - "$RESULT_DIR/android-home.png" "$RESULT_DIR/viewport-mean.txt" <<'PY'
import sys
from PIL import Image, ImageStat

image = Image.open(sys.argv[1]).convert("L")
top = int(image.height * 0.10)
bottom = int(image.height * 0.90)
viewport = image.crop((0, top, image.width, bottom))
mean = ImageStat.Stat(viewport).mean[0]
with open(sys.argv[2], "w", encoding="utf-8") as evidence:
    evidence.write(f"{mean:.2f}\\n")
print(f"Android WebView viewport mean luminance: {mean:.2f}/255")
if mean >= 245:
    raise SystemExit("The Android WebView viewport is nearly pure white; the app content did not render.")
PY

echo "Android install/launch and rendered UI smoke test passed; PID=$APP_PID; screenshot=$SCREENSHOT_BYTES bytes."echo "Android install/launch smoke test passed; PID=$APP_PID; foreground activity verified."
