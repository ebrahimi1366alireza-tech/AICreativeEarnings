#!/usr/bin/env bash
set -Eeuo pipefail

source scripts/cloud-browser-session-env.sh
cloud_browser_capture_session_env

STATE_DIR="${TMPDIR:-/tmp}/ai-creative-cloud-desktop"
if [[ -L "$STATE_DIR" ]]; then
  echo "Refusing a symlinked cloud desktop state directory." >&2
  exit 1
fi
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
    for attempt in {1..10}; do
      kill -0 "$autosave_pid" 2>/dev/null || break
      sleep 1
    done
    if ! kill -0 "$autosave_pid" 2>/dev/null; then wait "$autosave_pid" 2>/dev/null || true; fi
    if kill -0 "$autosave_pid" 2>/dev/null; then
      echo "Autosave helper did not stop; refusing to race a final profile save." >&2
      exit 1
    fi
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
    for attempt in {1..15}; do
      kill -0 -- "-$chrome_pid" 2>/dev/null || break
      sleep 1
    done
    kill -KILL -- "-$chrome_pid" 2>/dev/null || true
    for attempt in {1..10}; do
      kill -0 -- "-$chrome_pid" 2>/dev/null || break
      sleep 1
    done
    if ! kill -0 -- "-$chrome_pid" 2>/dev/null; then wait "$chrome_pid" 2>/dev/null || true; fi
    if kill -0 -- "-$chrome_pid" 2>/dev/null; then
      echo "Chrome process group did not stop; refusing to snapshot a live profile." >&2
      exit 1
    fi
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
if ! (
  cloud_browser_export_session_env
  export CLOUD_BROWSER_PROFILE_DIR="$STATE_DIR/chrome-profile"
  exec node scripts/cloud-browser-session.mjs save
); then
  rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*
  echo "Session encryption failed; plaintext runtime profile was removed." >&2
  exit 1
fi
rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*
echo "Cloud desktop processes stopped; encrypted session saved when configured and runtime profile removed."
