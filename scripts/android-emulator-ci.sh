#!/usr/bin/env bash
set +e
mkdir -p android-smoke-results maestro-results

capture_runner_diagnostics() {
  local tag="$1"
  ps -eo pid,ppid,rss,comm,args | grep -Ei 'emulator|qemu|adb' | grep -v grep > "android-smoke-results/runner-processes-${tag}.txt" || true
  free -h > "android-smoke-results/runner-memory-${tag}.txt" 2>&1 || true
  df -h > "android-smoke-results/runner-disk-${tag}.txt" 2>&1 || true
  sudo dmesg -T 2>/dev/null | tail -200 > "android-smoke-results/runner-kernel-${tag}.txt" || true
  find "$HOME/.android" /tmp -maxdepth 4 -type f \( -iname "*emulator*.log" -o -iname "qemu*.log" -o -name "emulator.log" \) -print -exec tail -250 {} \; > "android-smoke-results/runner-emulator-logs-${tag}.txt" 2>&1 || true
}

# Run Maestro first while the emulator is freshly booted. The WebView/CDP
# diagnostics are intentionally second: on hosted runners, the emulator can
# disappear after several minutes of diagnostics and idle time.
timeout --signal=TERM --kill-after=30s 15m bash maestro/run-smoke.sh
maestro_status=$?
capture_runner_diagnostics after-maestro
if [[ "$maestro_status" -eq 124 || "$maestro_status" -eq 137 ]]; then
  printf 'Maestro phase exceeded its 15-minute watchdog.\\n' > maestro-results/watchdog-timeout.txt
fi

timeout --signal=TERM --kill-after=30s 20m bash scripts/android-emulator-smoke.sh
android_status=$?
capture_runner_diagnostics after-android-smoke
if [[ "$android_status" -eq 124 || "$android_status" -eq 137 ]]; then
  printf 'Android emulator/WebView smoke phase exceeded its 20-minute watchdog.\\n' > android-smoke-results/watchdog-timeout.txt
fi

printf 'maestro_smoke_exit=%s\\nandroid_webview_smoke_exit=%s\\n' "$maestro_status" "$android_status" | tee android-smoke-results/combined-status.txt
if [[ "$maestro_status" -ne 0 || "$android_status" -ne 0 ]]; then
  exit 1
fi
exit 0
