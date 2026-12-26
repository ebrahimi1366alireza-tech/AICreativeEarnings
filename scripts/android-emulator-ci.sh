#!/usr/bin/env bash
set +e
mkdir -p android-smoke-results maestro-results

# Keep host-side evidence while Maestro runs. Device logcat alone cannot explain
# an emulator process that disappears from ADB.
monitor_host() {
  while true; do
    {
      printf '\n===== %s =====\n' "$(date -u +%FT%TZ)"
      adb devices -l 2>&1
      ps -eo pid,ppid,rss,stat,etime,args | grep -E '[q]emu-system|[e]mulator.*-avd' || true
      awk '/MemAvailable|MemFree|SwapFree/ {print}' /proc/meminfo
      cat /proc/pressure/memory 2>/dev/null || true
      cat /proc/pressure/cpu 2>/dev/null || true
      for metric in /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.events /sys/fs/cgroup/memory/memory.usage_in_bytes /sys/fs/cgroup/memory/memory.limit_in_bytes /sys/fs/cgroup/memory/memory.failcnt /sys/fs/cgroup/memory/memory.oom_control; do
        if [[ -r "$metric" ]]; then
          printf '%s=' "$metric"
          tr '\n' ' ' < "$metric"
          printf '\n'
        fi
      done
      find "$HOME/.android" /tmp -maxdepth 5 -type f \( -iname '*crash*' -o -iname '*emulator*.log' -o -iname '*qemu*.log' \) -mmin -10 -print 2>/dev/null | head -30
    } >> maestro-results/host-emulator-monitor.log
    sleep 10
  done
}
monitor_host &
MONITOR_PID=$!

timeout --signal=TERM --kill-after=30s 15m bash maestro/run-smoke.sh
maestro_status=$?
kill "$MONITOR_PID" 2>/dev/null || true
wait "$MONITOR_PID" 2>/dev/null || true

{
  printf '===== final host state %s =====\n' "$(date -u +%FT%TZ)"
  adb devices -l 2>&1
  ps -eo pid,ppid,rss,stat,etime,args | grep -E '[q]emu-system|[e]mulator.*-avd' || true
  awk '/MemAvailable|MemFree|SwapFree/ {print}' /proc/meminfo
  dmesg 2>&1 | tail -100
} > maestro-results/host-final-state.txt

if [[ "$maestro_status" -eq 124 || "$maestro_status" -eq 137 ]]; then
  printf 'Maestro phase exceeded its 15-minute watchdog.\n' > maestro-results/watchdog-timeout.txt
fi

# Do not let the secondary WebView phase wait 20 minutes for an emulator that
# Maestro has already lost. If ADB is alive, still run the independent smoke.
if ! timeout 10s adb get-state >/dev/null 2>&1; then
  printf 'SKIPPED: WebView smoke not run because the Android emulator was unavailable after Maestro (exit=%s).\n' "$maestro_status" > android-smoke-results/webview-skipped.txt
  android_status=125
else
  timeout --signal=TERM --kill-after=30s 20m bash scripts/android-emulator-smoke.sh
  android_status=$?
  if [[ "$android_status" -eq 124 || "$android_status" -eq 137 ]]; then
    printf 'Android emulator/WebView smoke phase exceeded its 20-minute watchdog.\n' > android-smoke-results/watchdog-timeout.txt
  fi
fi

printf 'maestro_smoke_exit=%s\nandroid_webview_smoke_exit=%s\n' "$maestro_status" "$android_status" | tee android-smoke-results/combined-status.txt
if [[ "$maestro_status" -ne 0 || "$android_status" -ne 0 ]]; then
  exit 1
fi
exit 0
