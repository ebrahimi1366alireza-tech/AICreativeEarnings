#!/usr/bin/env bash
set -Eeuo pipefail

STATE_DIR="${TMPDIR:-/tmp}/ai-creative-cloud-desktop"
if [[ ! -f "$STATE_DIR/pids" ]]; then
  echo "No cloud desktop process list found."
  exit 0
fi

pids=()
while read -r pid; do
  [[ "$pid" =~ ^[0-9]+$ ]] || continue
  pids+=("$pid")
  kill -TERM "$pid" 2>/dev/null || true
done < "$STATE_DIR/pids"

# Give Chrome and the desktop services a moment to close cleanly before
# deleting their temporary profile and credentials.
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

rm -f "$STATE_DIR/pids" "$STATE_DIR/x11vnc.pass" "$STATE_DIR/vnc-password"
if ! CLOUD_BROWSER_PROFILE_DIR="$STATE_DIR/chrome-profile" node scripts/cloud-browser-session.mjs save; then\n  rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*\n  echo "Session encryption failed; plaintext runtime profile was removed." >&2\n  exit 1\nfi\nrm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*\necho "Cloud desktop processes stopped; encrypted session saved when configured and runtime profile removed."
