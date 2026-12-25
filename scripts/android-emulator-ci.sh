#!/usr/bin/env bash
set +e
mkdir -p android-smoke-results maestro-results

# Run Maestro first while the emulator is freshly booted. The WebView/CDP
# diagnostics are intentionally second: on hosted runners, the emulator can
# disappear after several minutes of diagnostics and idle time.
timeout --signal=TERM --kill-after=30s 15m bash maestro/run-smoke.sh
maestro_status=$?
if [[ "$maestro_status" -eq 124 || "$maestro_status" -eq 137 ]]; then
  printf 'Maestro phase exceeded its 15-minute watchdog.\\n' > maestro-results/watchdog-timeout.txt
fi

timeout --signal=TERM --kill-after=30s 20m bash scripts/android-emulator-smoke.sh
android_status=$?
if [[ "$android_status" -eq 124 || "$android_status" -eq 137 ]]; then
  printf 'Android emulator/WebView smoke phase exceeded its 20-minute watchdog.\\n' > android-smoke-results/watchdog-timeout.txt
fi

printf 'maestro_smoke_exit=%s\\nandroid_webview_smoke_exit=%s\\n' "$maestro_status" "$android_status" | tee android-smoke-results/combined-status.txt
if [[ "$maestro_status" -ne 0 || "$android_status" -ne 0 ]]; then
  exit 1
fi
exit 0
