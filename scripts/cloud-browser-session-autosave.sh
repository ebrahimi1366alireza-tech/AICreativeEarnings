#!/usr/bin/env bash
set -Eeuo pipefail

source scripts/cloud-browser-session-env.sh
source scripts/cloud-browser-process-identity.sh
cloud_browser_capture_session_env

CHROME_PID="${1:-}"
CHROME_STARTTIME="${2:-}"
PROFILE_DIR="${CLOUD_BROWSER_PROFILE_DIR:-/tmp/ai-creative-cloud-desktop/chrome-profile}"
INTERVAL="${CLOUD_BROWSER_SESSION_CHECKPOINT_SECONDS:-60}"
if [[ "$CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED" != "true" || -z "${CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}}" ]]; then
  echo "Encrypted browser checkpointing requires an active versioned key and stable owner scope." >&2
  exit 4
fi
paused=0
save_pid=""
save_starttime=""

if [[ ! "$CHROME_PID" =~ ^[1-9][0-9]*$ ]] || [[ ! "$CHROME_STARTTIME" =~ ^[0-9]+$ ]] || ! cloud_browser_process_matches "$CHROME_PID" "$CHROME_STARTTIME" || [[ ! "$INTERVAL" =~ ^[0-9]+$ ]] || (( INTERVAL < 15 || INTERVAL > 900 )); then
  echo "Invalid browser checkpoint configuration." >&2
  exit 2
fi

resume_chrome() {
  if (( paused == 1 )); then
    if cloud_browser_process_group_matches "$CHROME_PID" "$CHROME_STARTTIME" "$CHROME_PID"; then kill -CONT -- "-$CHROME_PID" 2>/dev/null || true; fi
    paused=0
  fi
}
cleanup() {
  if [[ -n "$save_pid" ]]; then
    if cloud_browser_process_matches "$save_pid" "$save_starttime"; then
      kill -TERM "$save_pid" 2>/dev/null || true
    fi
    wait "$save_pid" 2>/dev/null || true
  fi
  resume_chrome
}
trap cleanup EXIT
trap 'exit 0' TERM INT

while cloud_browser_process_matches "$CHROME_PID" "$CHROME_STARTTIME"; do
  sleep "$INTERVAL" &
  wait "$!" || true
  cloud_browser_process_matches "$CHROME_PID" "$CHROME_STARTTIME" || break

  pgid="$(ps -o pgid= -p "$CHROME_PID" | tr -d '[:space:]')"
  if [[ "$pgid" != "$CHROME_PID" ]] || ! cloud_browser_process_group_matches "$CHROME_PID" "$CHROME_STARTTIME" "$CHROME_PID"; then
    echo "Browser checkpoint skipped: Chrome is not isolated in its own process group." >&2
    exit 3
  fi

  # Freeze the complete Chrome process group for a consistent profile snapshot.
  if ! cloud_browser_process_group_matches "$CHROME_PID" "$CHROME_STARTTIME" "$pgid" || ! kill -STOP -- "-$pgid" 2>/dev/null; then
    continue
  fi
  paused=1
  (
    cloud_browser_export_session_env
    export CLOUD_BROWSER_PROFILE_DIR="$PROFILE_DIR"
    exec timeout 45s node scripts/cloud-browser-session.mjs checkpoint
  ) &
  save_pid=$!
  save_starttime="$(cloud_browser_process_starttime "$save_pid")" || {
    echo "Cannot establish checkpoint child identity; waiting for its bounded timeout." >&2
    save_starttime=""
  }
  if wait "$save_pid"; then
    echo "Encrypted browser checkpoint saved."
  else
    echo "Encrypted browser checkpoint failed; Chrome will resume without deleting its runtime profile." >&2
  fi
  save_pid=""
  save_starttime=""
  resume_chrome
done
