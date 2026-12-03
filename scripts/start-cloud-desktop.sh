#!/usr/bin/env bash
set -Eeuo pipefail

# Optional browser-based Linux desktop for GitHub Codespaces or Google Cloud Shell on Android.
# The forwarded 6080 port must remain PRIVATE in Codespaces.
# Chrome DevTools Protocol is bound to localhost only and is never forwarded.
# Never use this environment for passport/KYC, banking, wallet secrets, or other sensitive data.

STATE_DIR="${TMPDIR:-/tmp}/ai-creative-cloud-desktop"
DISPLAY_NUM=":1"
VNC_PORT="5901"
WEB_PORT="6080"
CDP_PORT="9222"
mkdir -p "$STATE_DIR"
chmod 700 "$STATE_DIR"
touch "$STATE_DIR/pids"
chmod 600 "$STATE_DIR/pids"

cleanup_partial_start() {
  local status=$?
  if [[ $status -ne 0 && -f "$STATE_DIR/pids" ]]; then
    while read -r pid; do
      [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true
    done < "$STATE_DIR/pids"
    rm -f "$STATE_DIR/pids" "$STATE_DIR/x11vnc.pass" "$STATE_DIR/vnc-password"
    rm -rf "$STATE_DIR"/chrome-profile.*
  fi
}
trap cleanup_partial_start EXIT

track_pid() {
  printf '%s\\n' "$1" >> "$STATE_DIR/pids"
}

if ! command -v sudo >/dev/null 2>&1; then
  echo "This script expects a supported Linux cloud shell with sudo." >&2
  exit 1
fi

if ! command -v Xvfb >/dev/null 2>&1 || ! command -v x11vnc >/dev/null 2>&1 || ! command -v websockify >/dev/null 2>&1 || ! command -v startxfce4 >/dev/null 2>&1 || ! command -v dbus-launch >/dev/null 2>&1 || ! command -v openssl >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1 || [[ ! -d /usr/share/novnc ]]; then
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
  while read -r pid; do
    [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true
  done < "$STATE_DIR/pids"
  rm -f "$STATE_DIR/pids"
fi

VNC_PASSWORD="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | cut -c1-8)"
printf "%s\\n" "$VNC_PASSWORD" > "$STATE_DIR/vnc-password"
chmod 600 "$STATE_DIR/vnc-password"
if [[ ${#VNC_PASSWORD} -ne 8 ]]; then
  echo "Could not generate the temporary VNC password." >&2
  exit 1
fi
x11vnc -storepasswd "$VNC_PASSWORD" "$STATE_DIR/x11vnc.pass" >/dev/null
chmod 600 "$STATE_DIR/x11vnc.pass"

echo "Starting virtual display and XFCE..."
Xvfb "$DISPLAY_NUM" -screen 0 1440x900x24 -nolisten tcp >"$STATE_DIR/xvfb.log" 2>&1 &
XVFB_PID=$!
track_pid "$XVFB_PID"
sleep 2
DISPLAY="$DISPLAY_NUM" dbus-launch --exit-with-session startxfce4 >"$STATE_DIR/xfce.log" 2>&1 &
XFCE_PID=$!
track_pid "$XFCE_PID"
echo "Starting local VNC server and authenticated web proxy..."
x11vnc -display "$DISPLAY_NUM" -rfbport "$VNC_PORT" -localhost \
  -forever -shared -rfbauth "$STATE_DIR/x11vnc.pass" >"$STATE_DIR/vnc.log" 2>&1 &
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

echo "Launching Google Chrome with localhost-only control..."
CHROME_PROFILE="$(mktemp -d "$STATE_DIR/chrome-profile.XXXXXX")"
DISPLAY="$DISPLAY_NUM" google-chrome --user-data-dir="$CHROME_PROFILE" --no-first-run \
  --disable-dev-shm-usage --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port="$CDP_PORT" --start-maximized about:blank \
  >"$STATE_DIR/chrome.log" 2>&1 &
CHROME_PID=$!
track_pid "$CHROME_PID"
sleep 2
if ! kill -0 "$CHROME_PID" 2>/dev/null; then
  echo "Google Chrome did not stay running. Recent Chrome log:" >&2
  tail -n 40 "$STATE_DIR/chrome.log" >&2 || true
  exit 1
fi
if ! curl --fail --silent "http://127.0.0.1:$CDP_PORT/json/version" >/dev/null; then
  echo "Chrome started but its local control endpoint is not responding." >&2
  exit 1
fi

echo
echo "Cloud desktop started."
if [[ -n "${WEB_HOST:-}" ]]; then
  echo "Google Cloud Shell preview URL: https://${WEB_PORT}-${WEB_HOST}"
else
  echo "Open the PRIVATE forwarded port $WEB_PORT in the Codespaces Ports panel."
fi
echo "noVNC password: $VNC_PASSWORD"
echo "Desktop: 1440x900; browser: Google Chrome"
echo "Local game-control endpoint: http://127.0.0.1:$CDP_PORT (do not forward this port)"
echo "Stop it with: bash scripts/stop-cloud-desktop.sh"
echo "Use only public browser games that permit automation. No payments, account sign-ins, CAPTCHA bypass, or anti-cheat evasion."
echo "The browser profile is temporary. Do not enter sensitive identity, payment, or wallet data."
