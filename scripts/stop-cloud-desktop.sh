#!/usr/bin/env bash
set -Eeuo pipefail

source scripts/cloud-browser-session-env.sh
source scripts/cloud-browser-process-identity.sh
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
  read -r autosave_pid autosave_starttime < "$STATE_DIR/autosave.pid"
  if ! cloud_browser_process_matches "$autosave_pid" "$autosave_starttime" && kill -0 "$autosave_pid" 2>/dev/null; then
    echo "Autosave PID identity is missing or stale while that PID is alive; refusing to snapshot." >&2
    exit 1
  fi
  if cloud_browser_process_matches "$autosave_pid" "$autosave_starttime"; then
    kill -TERM "$autosave_pid" 2>/dev/null || true
    for attempt in {1..50}; do
      cloud_browser_process_matches "$autosave_pid" "$autosave_starttime" || break
      sleep 1
    done
    if cloud_browser_process_matches "$autosave_pid" "$autosave_starttime"; then
      kill -KILL "$autosave_pid" 2>/dev/null || true
    fi
    for attempt in {1..10}; do
      cloud_browser_process_matches "$autosave_pid" "$autosave_starttime" || break
      sleep 1
    done
    if ! cloud_browser_process_matches "$autosave_pid" "$autosave_starttime"; then wait "$autosave_pid" 2>/dev/null || true; fi
    if cloud_browser_process_matches "$autosave_pid" "$autosave_starttime"; then
      echo "Autosave helper did not stop; refusing to race a final profile save." >&2
      exit 1
    fi
  fi
fi

pids=()
while read -r pid starttime extra; do
  [[ -n "$pid" ]] || continue
  if [[ -n "$extra" || ! "$pid" =~ ^[1-9][0-9]*$ || ! "$starttime" =~ ^[0-9]+$ ]]; then
    if [[ "$pid" =~ ^[1-9][0-9]*$ ]] && kill -0 "$pid" 2>/dev/null; then
      echo "Legacy or malformed desktop PID record still references a live process; refusing shutdown snapshot." >&2
      exit 1
    fi
    continue
  fi
  if [[ -s "$STATE_DIR/chrome.pid" ]]; then
    read -r chrome_record_pid _ < "$STATE_DIR/chrome.pid"
    [[ "$pid" == "$chrome_record_pid" ]] && continue
  fi
  if [[ -s "$STATE_DIR/autosave.pid" ]]; then
    read -r autosave_record_pid _ < "$STATE_DIR/autosave.pid"
    [[ "$pid" == "$autosave_record_pid" ]] && continue
  fi
  if cloud_browser_process_matches "$pid" "$starttime"; then
    pids+=("$pid:$starttime")
    kill -TERM "$pid" 2>/dev/null || true
  fi
done < "$STATE_DIR/pids"

# Chrome is launched in its own process group, including renderer processes.
if [[ -s "$STATE_DIR/chrome.pid" ]]; then
  read -r chrome_pid chrome_starttime < "$STATE_DIR/chrome.pid"
  if cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid"; then
    cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid" && kill -TERM -- "-$chrome_pid" 2>/dev/null || true
    for attempt in {1..15}; do
      cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid" || break
      sleep 1
    done
    if cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid"; then
      cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid" && kill -KILL -- "-$chrome_pid" 2>/dev/null || true
    fi
    for attempt in {1..10}; do
      cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid" || break
      sleep 1
    done
    if ! cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid"; then wait "$chrome_pid" 2>/dev/null || true; fi
  fi
  if cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid"; then
    echo "Chrome process group remains or its recorded PID identity changed; refusing to signal a potentially reused PGID or snapshot a live profile." >&2
    exit 1
  fi
fi

for attempt in 1 2 3 4 5; do
  alive=0
  for record in "${pids[@]}"; do
    pid="${record%%:*}"
    starttime="${record#*:}"
    if cloud_browser_process_matches "$pid" "$starttime"; then alive=1; fi
  done
  [[ "$alive" -eq 0 ]] && break
  sleep 1
done

for record in "${pids[@]}"; do
  pid="${record%%:*}"
  starttime="${record#*:}"
  if cloud_browser_process_matches "$pid" "$starttime"; then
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
