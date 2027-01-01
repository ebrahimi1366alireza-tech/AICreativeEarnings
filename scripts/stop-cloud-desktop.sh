#!/usr/bin/env bash
set -Eeuo pipefail

STATE_DIR="${TMPDIR:-/tmp}/ai-creative-cloud-desktop"
SESSION_KEY="${CLOUD_BROWSER_SESSION_KEY:-}"
export -n CLOUD_BROWSER_SESSION_KEY 2>/dev/null || true
if [[ ! -f "$STATE_DIR/pids" ]]; then
  echo "No cloud desktop process list found."
  exit 0
fi

# Stop the checkpoint loop first so it cannot race with the final clean save.
if [[ -s "$STATE_DIR/autosave.pid" ]]; then
  read -r autosave_pid < "$STATE_DIR/autosave.pid"
  if [[ "$autosave_pid" =~ ^[0-9]+$ ]]; then
    kill -TERM "$autosave_pid" 2>/dev/null || true
    for attempt in {1..50}; do
      kill -0 "$autosave_pid" 2>/dev/null || break
      sleep 1
    done
    kill -KILL "$autosave_pid" 2>/dev/null || true
  fi
fi

pids=()
while read -r pid; do
  [[ "$pid" =~ ^[0-9]+$ ]] || continue
  [[ -s "$STATE_DIR/chrome.pid" && "$pid" == "$(cat "$STATE_DIR/chrome.pid")" ]] && continue
  [[ -s "$STATE_DIR/autosave.pid" && "$pid" == "$(cat "$STATE_DIR/autosave.pid")" ]] && continue
  pids+=("$pid")
  kill -TERM "$pid" 2>/dev/null || true
done < "$STATE_DIR/pids"

# Chrome is launched in its own process group, including renderer processes.
if [[ -s "$STATE_DIR/chrome.pid" ]]; then
  read -r chrome_pid < "$STATE_DIR/chrome.pid"
  if [[ "$chrome_pid" =~ ^[0-9]+$ ]]; then
    kill -TERM -- "-$chrome_pid" 2>/dev/null || true
    for attempt in 1 2 3 4 5; do
      kill -0 -- "-$chrome_pid" 2>/dev/null || break
      sleep 1
    done
    kill -KILL -- "-$chrome_pid" 2>/dev/null || true
  fi
fi

for attempt in 1 2 3 4 5; do
  alive=0
  for pid in "${pids[@]}"; do
    if kill -0 "$pid" 2>/dev/null; then alive=1; fi
  done
  [[ "$alive" -eq 0 ]] && break
  sleep 1
done

for pid in "${pids[@]}"; do
  if kill -0 "$pid" 2>/dev/null; then
    kill -KILL "$pid" 2>/dev/null || true
  fi
done

rm -f "$STATE_DIR/pids" "$STATE_DIR/x11vnc.pass" "$STATE_DIR/vnc-password" "$STATE_DIR/chrome.pid" "$STATE_DIR/autosave.pid"
if ! CLOUD_BROWSER_SESSION_KEY="$SESSION_KEY" CLOUD_BROWSER_OWNER_ID="${CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}}" CLOUD_BROWSER_PROFILE_DIR="$STATE_DIR/chrome-profile" node scripts/cloud-browser-session.mjs save; then
  rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*
  echo "Session encryption failed; plaintext runtime profile was removed." >&2
  exit 1
fi
rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*
echo "Cloud desktop processes stopped; encrypted session saved when configured and runtime profile removed."
