#!/usr/bin/env bash
set -euo pipefail

mkdir -p android-smoke-results

capture_runner_diagnostics() {
  local tag="$1"
  ps -eo pid,ppid,rss,comm,args | grep -Ei 'emulator|qemu|adb' | grep -v grep > "android-smoke-results/runner-processes-${tag}.txt" || true
  free -h > "android-smoke-results/runner-memory-${tag}.txt" 2>&1 || true
  df -h > "android-smoke-results/runner-disk-${tag}.txt" 2>&1 || true
  sudo dmesg -T 2>/dev/null | tail -200 > "android-smoke-results/runner-kernel-${tag}.txt" || true
  find "$HOME/.android" /tmp -maxdepth 4 -type f \( -iname "*emulator*.log" -o -iname "qemu*.log" -o -name "emulator.log" \) -print -exec tail -250 {} \; > "android-smoke-results/runner-emulator-logs-${tag}.txt" 2>&1 || true
}

set +e
timeout --signal=TERM --kill-after=30s 20m bash scripts/android-emulator-smoke.sh
android_status=$?
capture_runner_diagnostics after-android-smoke
if [[ "$android_status" -eq 124 || "$android_status" -eq 137 ]]; then
  printf 'Android emulator/WebView smoke phase exceeded its 20-minute watchdog.\n' > android-smoke-results/watchdog-timeout.txt
fi
printf 'android_webview_smoke_exit=%s\n' "$android_status" | tee android-smoke-results/combined-status.txt
exit "$android_status"
