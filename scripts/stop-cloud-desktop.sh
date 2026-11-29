#!/usr/bin/env bash
set -Eeuo pipefail
STATE_DIR="${XDG_RUNTIME_DIR:-/tmp}/ai-creative-cloud-desktop"
if [[ ! -f "$STATE_DIR/pids" ]]; then
  echo "No cloud desktop process list found."
  exit 0
fi
while read -r pid; do
  [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true
done < "$STATE_DIR/pids"
rm -f "$STATE_DIR/pids" "$STATE_DIR/x11vnc.pass"
rm -rf "$STATE_DIR"/chrome-profile.*
echo "Cloud desktop processes stopped; temporary browser profile and VNC credentials removed."
