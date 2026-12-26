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

adb install artifacts/app-debug.apk
install_status=$?
if [ "$install_status" -ne 0 ]; then
  exit "$install_status"
fi

timeout 15s adb shell pm grant com.aicreativeearnings.app android.permission.POST_NOTIFICATIONS || true

# Android 14+ gates exact local alarms behind the special SCHEDULE_EXACT_ALARM
# app-op. Capacitor's local-notification plugin can open the system settings
# page when this is denied; pre-authorize it in the disposable CI emulator.
timeout 15s adb shell appops set com.aicreativeearnings.app SCHEDULE_EXACT_ALARM allow
appops_status=$?
if [ "$appops_status" -ne 0 ]; then
  echo "Unable to grant SCHEDULE_EXACT_ALARM to the CI emulator app." >&2
  exit "$appops_status"
fi
timeout 15s adb shell appops get com.aicreativeearnings.app SCHEDULE_EXACT_ALARM > maestro-results/exact-alarm-appop.txt 2>&1
grep -qi "allow" maestro-results/exact-alarm-appop.txt
if [ "$?" -ne 0 ]; then
  echo "SCHEDULE_EXACT_ALARM app-op is not allowed in the CI emulator." >&2
  cat maestro-results/exact-alarm-appop.txt >&2
  exit 1
fi
sleep 3

"$HOME/.maestro/bin/maestro" check-syntax maestro/flows/app-launch.yaml
syntax_status=$?
if [ "$syntax_status" -ne 0 ]; then
  exit "$syntax_status"
fi

set +e
adb logcat -c || true
adb logcat -v time -b all > maestro-results/android-live-logcat.txt 2>&1 &
LOGCAT_PID=$!
timeout --signal=TERM --kill-after=30s 12m "$HOME/.maestro/bin/maestro" test --debug-output maestro-results/debug maestro/flows/app-launch.yaml 2>&1 | tee maestro-results/maestro.log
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
    echo "ERROR: Maestro UI flow passed but Android notification service did not contain the scheduled test notification."
    exit 1
  fi
  echo "Notification evidence found in Android notification service."
fi

exit "$test_status"
