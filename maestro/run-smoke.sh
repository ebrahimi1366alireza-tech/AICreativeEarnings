#!/usr/bin/env bash
set -uo pipefail

mkdir -p maestro-results
adb devices -l > maestro-results/adb-before.txt 2>&1 || true

export MAESTRO_VERSION=2.12.1
curl --fail --location --retry 3 --retry-delay 5 --connect-timeout 20 --max-time 120 https://get.maestro.mobile.dev | bash
"$HOME/.maestro/bin/maestro" --version > maestro-results/maestro-version.txt
install_status=$?
if [ "$install_status" -ne 0 ]; then
  exit "$install_status"
fi

timeout --signal=TERM --kill-after=10s 90s adb install artifacts/app-debug.apk
install_status=$?
if [ "$install_status" -ne 0 ]; then
  exit "$install_status"
fi

timeout 15s adb shell pm grant com.aicreativeearnings.app android.permission.POST_NOTIFICATIONS || true
sleep 5

find maestro/flows -type f -name "*.yaml" -print0 | xargs -0 -r -n1 "$HOME/.maestro/bin/maestro" check-syntax
syntax_status=$?
if [ "$syntax_status" -ne 0 ]; then
  exit "$syntax_status"
fi

set +e
adb logcat -c || true
adb logcat -v time -b all > maestro-results/android-live-logcat.txt 2>&1 &
LOGCAT_PID=$!
timeout --signal=TERM --kill-after=30s 12m "$HOME/.maestro/bin/maestro" test --debug-output maestro-results/debug maestro/flows 2>&1 | tee maestro-results/maestro.log
test_status=${PIPESTATUS[0]}
kill "$LOGCAT_PID" 2>/dev/null || true
wait "$LOGCAT_PID" 2>/dev/null || true
set -e

# Emulator memory is intentionally capped by the workflow to reduce host pressure.
# Emulator/ADB can disappear after a Maestro assertion. Every evidence command
# is bounded so a disconnected device cannot hold the entire GitHub job open.
timeout 15s adb start-server > maestro-results/adb-recovery.txt 2>&1 || true
timeout 15s adb reconnect >> maestro-results/adb-recovery.txt 2>&1 || true
timeout 15s adb devices -l > maestro-results/adb-after.txt 2>&1 || true
timeout 20s adb logcat -d -b all > maestro-results/android-logcat.txt 2>&1 || true
timeout 15s adb shell dumpsys notification --noredact > maestro-results/android-notifications.txt 2>&1 || true
timeout 15s adb shell dumpsys meminfo com.aicreativeearnings.app > maestro-results/android-app-memory.txt 2>&1 || true
timeout 15s adb shell screencap -p /sdcard/maestro-final.png > maestro-results/screenshot-command.txt 2>&1 || true
timeout 15s adb pull /sdcard/maestro-final.png maestro-results/final-screen.png >> maestro-results/screenshot-command.txt 2>&1 || true

if [ "$test_status" -eq 0 ]; then
  if ! grep -Fq "اعلان‌های AI Creative فعال شد" maestro-results/android-notifications.txt; then
    echo "ERROR: notification evidence was not found after the Android notification smoke flow." >&2
    exit 1
  else
    echo "Notification evidence found."
  fi
fi

exit "$test_status"
