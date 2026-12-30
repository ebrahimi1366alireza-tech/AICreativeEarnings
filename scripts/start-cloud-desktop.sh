#!/usr/bin/env bash
set -Eeuo pipefail

# Browser-based Linux desktop for GitHub Codespaces on Android only.
# The forwarded 6080 port must remain PRIVATE in Codespaces.
# Never use this environment for passport/KYC, banking, wallet secrets, or other sensitive data.

STATE_DIR="${TMPDIR:-/tmp}/ai-creative-cloud-desktop"
source scripts/cloud-browser-session-env.sh
source scripts/cloud-browser-process-identity.sh
cloud_browser_capture_session_env
DISPLAY_NUM=":1"
VNC_PORT="5901"
WEB_PORT="6080"

# Passwordless VNC is safe only behind GitHub Codespaces private-port authentication.
# Fail closed everywhere else; do not assume another provider has an equivalent auth proxy.
if [[ "${CODESPACES:-}" != "true" ]]; then
  echo "This passwordless desktop is supported only inside GitHub Codespaces." >&2
  echo "Refusing to expose noVNC without verified private-port authentication." >&2
  exit 1
fi

if [[ -L "$STATE_DIR" ]]; then
  echo "Refusing a symlinked cloud desktop state directory." >&2
  exit 1
fi
mkdir -p "$STATE_DIR"
if [[ ! -d "$STATE_DIR" || -L "$STATE_DIR" ]]; then
  echo "Cloud desktop state directory is not a safe directory." >&2
  exit 1
fi
chmod 700 "$STATE_DIR"
touch "$STATE_DIR/pids"
chmod 600 "$STATE_DIR/pids"

cleanup_partial_start() {
  local status=$?
  if [[ $status -ne 0 && -f "$STATE_DIR/pids" ]]; then
    if [[ -s "$STATE_DIR/autosave.pid" ]]; then
      read -r autosave_pid autosave_starttime < "$STATE_DIR/autosave.pid"
      if cloud_browser_process_matches "$autosave_pid" "$autosave_starttime"; then
        kill -TERM "$autosave_pid" 2>/dev/null || true
        for attempt in {1..10}; do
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
      fi
    fi
    if [[ -s "$STATE_DIR/chrome.pid" ]]; then
      read -r chrome_pid chrome_starttime < "$STATE_DIR/chrome.pid"
      if cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid"; then
        cloud_browser_process_group_matches "$chrome_pid" "$chrome_starttime" "$chrome_pid" && kill -TERM -- "-$chrome_pid" 2>/dev/null || true
        for attempt in {1..10}; do
          kill -0 -- "-$chrome_pid" 2>/dev/null || break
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
    fi
    local -a cleanup_pids=()
    local cleanup_pid cleanup_starttime cleanup_extra cleanup_alive attempt
    while read -r cleanup_pid cleanup_starttime cleanup_extra; do
      [[ -n "$cleanup_pid" ]] || continue
      if [[ -n "$cleanup_extra" || ! "$cleanup_pid" =~ ^[1-9][0-9]*$ || ! "$cleanup_starttime" =~ ^[0-9]+$ ]]; then
        can_snapshot=false
        continue
      fi
      if cloud_browser_process_matches "$cleanup_pid" "$cleanup_starttime"; then
        cleanup_pids+=("$cleanup_pid:$cleanup_starttime")
        kill -TERM "$cleanup_pid" 2>/dev/null || true
      fi
    done < "$STATE_DIR/pids"
    # Wait for every tracked desktop service to exit before touching its profile.
    for attempt in {1..10}; do
      cleanup_alive=0
      for record in "${cleanup_pids[@]}"; do
        cleanup_pid="${record%%:*}"
        cleanup_starttime="${record#*:}"
        if cloud_browser_process_matches "$cleanup_pid" "$cleanup_starttime"; then cleanup_alive=1; fi
      done
      [[ "$cleanup_alive" -eq 0 ]] && break
      sleep 0.5
    done
    cleanup_alive=0
    for record in "${cleanup_pids[@]}"; do
      cleanup_pid="${record%%:*}"
      cleanup_starttime="${record#*:}"
      if cloud_browser_process_matches "$cleanup_pid" "$cleanup_starttime"; then
        kill -KILL "$cleanup_pid" 2>/dev/null || true
      fi
      for attempt in {1..10}; do
        cloud_browser_process_matches "$cleanup_pid" "$cleanup_starttime" || break
        sleep 0.25
      done
      if ! cloud_browser_process_matches "$cleanup_pid" "$cleanup_starttime"; then
        wait "$cleanup_pid" 2>/dev/null || true
      else
        cleanup_alive=1
      fi
    done
    if [[ "${CHROME_IDENTITY_UNCERTAIN:-false}" == "true" || "${PROCESS_IDENTITY_UNCERTAIN:-false}" == "true" ]]; then can_snapshot=false; fi
    if [[ "$cleanup_alive" == "1" ]]; then can_snapshot=false; fi
    # Preserve a restored or partially initialized session on startup failure.
    # Save encrypts and removes the plaintext profile; if encryption fails,
    # the fallback below removes plaintext rather than leaving it on disk.
    local can_snapshot=true
    if [[ "${CHROME_IDENTITY_UNCERTAIN:-false}" == "true" || "${PROCESS_IDENTITY_UNCERTAIN:-false}" == "true" ]]; then can_snapshot=false; fi
    if [[ -s "$STATE_DIR/autosave.pid" ]]; then
      read -r autosave_pid autosave_starttime < "$STATE_DIR/autosave.pid"
      if cloud_browser_process_matches "$autosave_pid" "$autosave_starttime" || kill -0 "$autosave_pid" 2>/dev/null; then
        can_snapshot=false
      fi
    fi
    if [[ -s "$STATE_DIR/chrome.pid" ]]; then
      read -r chrome_pid chrome_starttime < "$STATE_DIR/chrome.pid"
      if kill -0 -- "-$chrome_pid" 2>/dev/null; then
        can_snapshot=false
      fi
    fi
    if [[ "$can_snapshot" == "true" && -d "$STATE_DIR/chrome-profile" ]]; then
      (
        cloud_browser_export_session_env
        export CLOUD_BROWSER_PROFILE_DIR="$STATE_DIR/chrome-profile"
        exec node scripts/cloud-browser-session.mjs save
      ) || true
      rm -rf "$STATE_DIR/chrome-profile" "$STATE_DIR"/chrome-profile.*
    elif [[ -d "$STATE_DIR/chrome-profile" ]]; then
      echo "A desktop process may still own the profile; leaving it private and refusing snapshot or deletion." >&2
    fi
    if [[ "$can_snapshot" == "true" ]]; then
      rm -f "$STATE_DIR/pids" "$STATE_DIR/autosave.pid" "$STATE_DIR/chrome.pid"
    else
      echo "Retaining process identity records because a desktop process may still be active."
    fi
    rm -f "$STATE_DIR/x11vnc.pass" "$STATE_DIR/vnc-password"
  fi
}
trap cleanup_partial_start EXIT

cloud_browser_reap_if_exited() {
  local pid="${1:-}" state
  state="$(cloud_browser_process_state "$pid" 2>/dev/null || true)"
  if [[ -z "$state" || "$state" == "Z" || "$state" == "X" || "$state" == "x" ]]; then
    wait "$pid" 2>/dev/null || true
    return 0
  fi
  return 1
}
track_pid() {
  local pid="$1" record_file="$STATE_DIR/process-$1.pid" attempt
  if ! cloud_browser_record_process_identity "$pid" "$record_file" 8 0.25; then
    PROCESS_IDENTITY_UNCERTAIN=true
    # The PID is still our unreaped child, so it cannot have been recycled.
    # Stop it directly; cleanup will preserve the profile if identity stayed uncertain.
    if kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
      for attempt in {1..20}; do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.25
      done
      if kill -0 "$pid" 2>/dev/null; then kill -KILL "$pid" 2>/dev/null || true; fi
    fi
    cloud_browser_reap_if_exited "$pid" || true
    if [[ -f "$record_file" && ! -L "$record_file" ]]; then cat "$record_file" >> "$STATE_DIR/pids" || true; fi
    echo "Cannot establish process identity for PID $pid; stopping its child process and refusing to continue." >&2
    return 1
  fi
  if ! cat "$record_file" >> "$STATE_DIR/pids"; then
    PROCESS_IDENTITY_UNCERTAIN=true
    kill -TERM "$pid" 2>/dev/null || true
    for attempt in {1..20}; do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.25
    done
    if kill -0 "$pid" 2>/dev/null; then kill -KILL "$pid" 2>/dev/null || true; fi
    cloud_browser_reap_if_exited "$pid" || true
    echo "Cannot persist process identity for PID $pid; refusing to continue." >&2
    return 1
  fi
  rm -f "$record_file"
}

if ! command -v sudo >/dev/null 2>&1; then
  echo "This script expects a supported Linux cloud shell with sudo." >&2
  exit 1
fi

if ! command -v Xvfb >/dev/null 2>&1 || ! command -v x11vnc >/dev/null 2>&1 || ! command -v websockify >/dev/null 2>&1 || ! command -v startxfce4 >/dev/null 2>&1 || ! command -v dbus-launch >/dev/null 2>&1 || ! command -v openssl >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1 || ! command -v setsid >/dev/null 2>&1 || [[ ! -d /usr/share/novnc ]]; then
  echo "Installing XFCE, Xvfb, VNC and noVNC packages..."
  timeout 300s sudo apt-get update -o Acquire::Retries=2
  timeout 600s sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates curl gnupg openssl xvfb xfce4 xfce4-terminal dbus-x11 \
    x11vnc novnc websockify
else
  echo "Desktop packages are already installed; skipping package setup."
fi
if ! command -v google-chrome >/dev/null 2>&1; then
  sudo install -d -m 0755 /etc/apt/keyrings
  echo "Installing Google Chrome repository key..."
  curl --fail --silent --show-error --location --connect-timeout 10 --max-time 60 https://dl.google.com/linux/linux_signing_key.pub \
    | sudo gpg --dearmor --yes -o /etc/apt/keyrings/google-chrome.gpg
  echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" \
    | sudo tee /etc/apt/sources.list.d/google-chrome.list >/dev/null
  echo "Installing Google Chrome..."
  timeout 300s sudo apt-get update -o Acquire::Retries=2
  timeout 600s sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends google-chrome-stable
fi

if [[ -f "$STATE_DIR/pids" ]]; then
  if [[ -s "$STATE_DIR/autosave.pid" ]]; then
    read -r stale_autosave_pid stale_autosave_starttime < "$STATE_DIR/autosave.pid"
    if ! cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime" && kill -0 "$stale_autosave_pid" 2>/dev/null; then
      echo "Prior autosave PID identity is missing or changed; refusing startup." >&2
      exit 1
    fi
    if cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime"; then
      kill -TERM "$stale_autosave_pid" 2>/dev/null || true
      for attempt in {1..10}; do
        cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime" || break
        sleep 1
      done
      if cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime"; then
        kill -KILL "$stale_autosave_pid" 2>/dev/null || true
      fi
      if ! cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime"; then wait "$stale_autosave_pid" 2>/dev/null || true; fi
      if cloud_browser_process_matches "$stale_autosave_pid" "$stale_autosave_starttime"; then
        echo "Prior autosave helper did not stop; refusing startup." >&2
        exit 1
      fi
    fi
  fi
  if [[ -s "$STATE_DIR/chrome.pid" ]]; then
    read -r stale_chrome_pid stale_chrome_starttime < "$STATE_DIR/chrome.pid"
    if ! cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid" && kill -0 "$stale_chrome_pid" 2>/dev/null; then
      echo "Prior Chrome process-group identity is missing or changed; refusing startup." >&2
      exit 1
    fi
    if cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid"; then
      cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid" && kill -TERM -- "-$stale_chrome_pid" 2>/dev/null || true
      for attempt in {1..15}; do
        kill -0 -- "-$stale_chrome_pid" 2>/dev/null || break
        sleep 1
      done
      if cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid"; then
        cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid" && kill -KILL -- "-$stale_chrome_pid" 2>/dev/null || true
      fi
      for attempt in {1..10}; do
        cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid" || break
        sleep 1
      done
      if ! cloud_browser_process_group_matches "$stale_chrome_pid" "$stale_chrome_starttime" "$stale_chrome_pid"; then wait "$stale_chrome_pid" 2>/dev/null || true; fi
    fi
    if kill -0 -- "-$stale_chrome_pid" 2>/dev/null; then
      echo "Prior Chrome process group remains; refusing startup rather than risk a reused process-group ID." >&2
      exit 1
    fi
  fi
  while read -r pid starttime extra; do
    [[ -n "$pid" ]] || continue
    [[ -s "$STATE_DIR/chrome.pid" && "$pid" == "$(awk '{print $1}' "$STATE_DIR/chrome.pid")" ]] && continue
    [[ -s "$STATE_DIR/autosave.pid" && "$pid" == "$(awk '{print $1}' "$STATE_DIR/autosave.pid")" ]] && continue
    if [[ -n "$extra" || ! "$pid" =~ ^[1-9][0-9]*$ || ! "$starttime" =~ ^[0-9]+$ ]]; then
      if [[ "$pid" =~ ^[1-9][0-9]*$ ]] && kill -0 "$pid" 2>/dev/null; then
        echo "Legacy PID-only desktop state still references a live process; refusing startup rather than guessing its identity." >&2
        exit 1
      fi
      continue
    fi
    if cloud_browser_process_matches "$pid" "$starttime"; then
      kill -TERM "$pid" 2>/dev/null || true
      for attempt in {1..10}; do
        cloud_browser_process_matches "$pid" "$starttime" || break
        sleep 1
      done
      if cloud_browser_process_matches "$pid" "$starttime"; then
        kill -KILL "$pid" 2>/dev/null || true
      fi
      if ! cloud_browser_process_matches "$pid" "$starttime"; then wait "$pid" 2>/dev/null || true; fi
      if cloud_browser_process_matches "$pid" "$starttime"; then
        echo "A prior desktop process did not stop; refusing to start another desktop." >&2
        exit 1
      fi
    elif kill -0 "$pid" 2>/dev/null; then
      echo "A stored desktop PID now belongs to a different live process; refusing to signal it or start another desktop." >&2
      exit 1
    fi
  done < "$STATE_DIR/pids"
  rm -f "$STATE_DIR/pids"
fi

# The noVNC endpoint is exposed only through a GitHub Codespaces PRIVATE
# forwarded port (6080). GitHub authentication protects access to that port.
# VNC itself therefore uses no second password prompt, which is difficult on
# mobile touchscreens. Never change the Codespaces port visibility to public.

echo "Starting virtual display and XFCE..."
Xvfb "$DISPLAY_NUM" -screen 0 1440x900x24 -nolisten tcp >"$STATE_DIR/xvfb.log" 2>&1 &
XVFB_PID=$!
track_pid "$XVFB_PID"
sleep 2
DISPLAY="$DISPLAY_NUM" dbus-launch --exit-with-session startxfce4 >"$STATE_DIR/xfce.log" 2>&1 &
XFCE_PID=$!
track_pid "$XFCE_PID"
echo "Starting private VNC server and authenticated Codespaces tunnel..."
x11vnc -display "$DISPLAY_NUM" -rfbport "$VNC_PORT" -localhost \
  -forever -shared -nopw >"$STATE_DIR/vnc.log" 2>&1 &
VNC_PID=$!
track_pid "$VNC_PID"
websockify --web=/usr/share/novnc "0.0.0.0:$WEB_PORT" "localhost:$VNC_PORT" \
  >"$STATE_DIR/websockify.log" 2>&1 &
WEB_PID=$!
track_pid "$WEB_PID"

sleep 3
for pid in "$XVFB_PID" "$XFCE_PID" "$VNC_PID" "$WEB_PID"; do
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "A desktop service exited during startup. Check logs in $STATE_DIR." >&2
    exit 1
  fi
done

echo "Launching Google Chrome..."
CHROME_PROFILE="$STATE_DIR/chrome-profile"
(
  cloud_browser_export_session_env
  export CLOUD_BROWSER_PROFILE_DIR="$CHROME_PROFILE"
  exec node scripts/cloud-browser-session.mjs restore
)
DISPLAY="$DISPLAY_NUM" setsid google-chrome --user-data-dir="$CHROME_PROFILE" --no-first-run --restore-last-session \
  --disable-dev-shm-usage --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --start-maximized about:blank \
  >"$STATE_DIR/chrome.log" 2>&1 &
CHROME_PID=$!
CHROME_IDENTITY_UNCERTAIN=true
# Persist a provisional PID record before /proc inspection. If identity capture
# fails, cleanup sees "pending" and refuses to snapshot or delete the live profile.
cloud_browser_record_process_identity "$CHROME_PID" "$STATE_DIR/chrome.pid" 8 0.25 || {
  echo "Cannot establish Chrome process identity; stopping its owned process group and preserving its profile." >&2
  # CHROME_PID is still our unreaped child, so its setsid process-group ID cannot be reused here.
  if kill -0 "$CHROME_PID" 2>/dev/null; then
    kill -TERM -- "-$CHROME_PID" 2>/dev/null || true
    for attempt in {1..20}; do
      kill -0 -- "-$CHROME_PID" 2>/dev/null || break
      sleep 0.25
    done
    if kill -0 -- "-$CHROME_PID" 2>/dev/null; then
      kill -KILL -- "-$CHROME_PID" 2>/dev/null || true
    fi
    cloud_browser_reap_if_exited "$CHROME_PID" || true
  fi
  exit 1
}
read -r _ CHROME_STARTTIME < "$STATE_DIR/chrome.pid"
CHROME_IDENTITY_UNCERTAIN=false
track_pid "$CHROME_PID"
sleep 2
if ! kill -0 "$CHROME_PID" 2>/dev/null; then
  echo "Google Chrome did not stay running. Recent Chrome log:" >&2
  tail -n 40 "$STATE_DIR/chrome.log" >&2 || true
  exit 1
fi

echo
echo "Cloud desktop started."
echo "Open the PRIVATE forwarded port $WEB_PORT in the Codespaces Ports panel, then choose Open in Browser."
echo "Desktop: 1440x900; browser: Google Chrome"
echo "Stop it with: bash scripts/stop-cloud-desktop.sh"
echo "Access is protected by GitHub Codespaces authentication; keep port $WEB_PORT PRIVATE."
echo "Session persistence is encrypted when the active versioned Codespaces vault key and account scope are configured; otherwise the profile is ephemeral."
if [[ "$CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED" == "true" && -n "${CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}}" ]]; then
  (
    cloud_browser_export_session_env
    export CLOUD_BROWSER_PROFILE_DIR="$CHROME_PROFILE"
    exec bash scripts/cloud-browser-session-autosave.sh "$CHROME_PID" "$CHROME_STARTTIME"
  ) &
  AUTOSAVE_PID=$!
  if ! cloud_browser_record_process_identity "$AUTOSAVE_PID" "$STATE_DIR/autosave.pid" 8 0.25; then
    PROCESS_IDENTITY_UNCERTAIN=true
    echo "Cannot establish autosave process identity; stopping the child and refusing to continue." >&2
    if kill -0 "$AUTOSAVE_PID" 2>/dev/null; then
      kill -TERM "$AUTOSAVE_PID" 2>/dev/null || true
      for attempt in {1..20}; do
        kill -0 "$AUTOSAVE_PID" 2>/dev/null || break
        sleep 0.25
      done
      if kill -0 "$AUTOSAVE_PID" 2>/dev/null; then kill -KILL "$AUTOSAVE_PID" 2>/dev/null || true; fi
    fi
    cloud_browser_reap_if_exited "$AUTOSAVE_PID" || true
    exit 1
  fi
  read -r _ AUTOSAVE_STARTTIME < "$STATE_DIR/autosave.pid"
  chmod 600 "$STATE_DIR/autosave.pid"
  track_pid "$AUTOSAVE_PID"
  echo "Encrypted session checkpointing is enabled (60-second interval)."
else
  echo "Encrypted session checkpointing is disabled until Codespaces secret and account scope are configured."
fi
echo "Do not enter sensitive identity, payment, or wallet data."
