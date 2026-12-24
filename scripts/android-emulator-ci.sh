#!/usr/bin/env bash
set +e
mkdir -p android-smoke-results maestro-results
bash scripts/android-emulator-smoke.sh
android_status=$?
bash maestro/run-smoke.sh
maestro_status=$?
printf 'android_webview_smoke_exit=%s\nmaestro_smoke_exit=%s\n' "$android_status" "$maestro_status" | tee android-smoke-results/combined-status.txt
if [[ "$android_status" -ne 0 || "$maestro_status" -ne 0 ]]; then
  exit 1
fi
exit 0
