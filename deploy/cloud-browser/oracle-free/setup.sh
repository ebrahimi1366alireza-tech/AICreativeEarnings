#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)}"
DEPLOY_DIR="$REPO_DIR/deploy/cloud-browser"
ENV_DIR="/etc/ai-creative-browser"
SECRET_DIR="$ENV_DIR/secrets"
ENV_FILE="$ENV_DIR/relay.env"
COMPOSE_FILE="$DEPLOY_DIR/compose.yml"
CERTBOT_BIN="$(command -v certbot || true)"

fail() { echo "BLOCKED: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "Missing command: $1"; }

[[ $EUID -ne 0 ]] || fail "Run as the Ubuntu user, not root. The script uses sudo where needed."
for c in sudo docker git curl openssl; do need "$c"; done
sudo docker info >/dev/null 2>&1 || fail "Docker is not ready. Reconnect after cloud-init and group setup, then retry."
sudo test -f "$COMPOSE_FILE" || fail "Run this from a checkout containing deploy/cloud-browser/compose.yml"
[[ -n "$CERTBOT_BIN" ]] || fail "Certbot is missing. Re-run cloud-init or install Certbot 5.4+."
CERTBOT_VERSION="$("$CERTBOT_BIN" --version 2>&1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)"
[[ -n "$CERTBOT_VERSION" ]] || fail "Cannot determine Certbot version."
if [[ "$(printf '%s\n' 5.4.0 "$CERTBOT_VERSION" | sort -V | head -1)" != "5.4.0" ]]; then
  fail "Certbot 5.4+ is required for current IP certificate support; found $CERTBOT_VERSION."
fi

PUBLIC_IP="$(curl -4fsS --max-time 10 https://api.ipify.org)"
[[ "$PUBLIC_IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || fail "Could not determine public IPv4."
IFS=. read -r a b c d <<< "$PUBLIC_IP"
for octet in "$a" "$b" "$c" "$d"; do (( 10#$octet <= 255 )) || fail "Invalid public IPv4."; done

read -r -p "Owner UUID allowed to use this relay (Supabase auth user UUID): " OWNER_UUID
[[ "$OWNER_UUID" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$ ]] || fail "Owner UUID is not valid."
read -r -p "Allowed target hostnames, comma-separated (no scheme or paths): " ALLOWED_HOSTS
[[ "$ALLOWED_HOSTS" =~ ^[A-Za-z0-9.-]+(,[A-Za-z0-9.-]+)*$ ]] || fail "Allowed-host list is invalid."
read -r -p "Email for Let's Encrypt certificate notices: " ACME_EMAIL
[[ "$ACME_EMAIL" == *@*.* ]] || fail "A valid email address is required."

echo "Requesting a short-lived Let's Encrypt certificate for $PUBLIC_IP."
echo "Port 80 must be reachable from the public internet in the OCI security list."
sudo "$CERTBOT_BIN" certonly --non-interactive --standalone --preferred-profile shortlived \
  --ip-address "$PUBLIC_IP" --cert-name "$PUBLIC_IP" --agree-tos --email "$ACME_EMAIL"

sudo install -d -m 0750 -o root -g root "$ENV_DIR"
sudo install -d -m 0750 -o root -g 10001 "$SECRET_DIR"
sudo sh -c "umask 027; openssl rand -hex 32 > '$SECRET_DIR/relay-secret'"
sudo sh -c "umask 027; openssl rand -base64 32 > '$SECRET_DIR/session-key-v1'"
sudo chown root:10001 "$SECRET_DIR/relay-secret" "$SECRET_DIR/session-key-v1"
sudo chmod 0440 "$SECRET_DIR/relay-secret" "$SECRET_DIR/session-key-v1"
LIVE_CERT_DIR="/etc/letsencrypt/live/$PUBLIC_IP"
sudo install -m 0444 "$LIVE_CERT_DIR/fullchain.pem" "$SECRET_DIR/tls-cert.pem"
sudo install -o root -g 10001 -m 0440 "$LIVE_CERT_DIR/privkey.pem" "$SECRET_DIR/tls-key.pem"

sudo tee "$ENV_FILE" >/dev/null <<EOF
BROWSER_RELAY_PUBLIC_URL=https://$PUBLIC_IP:8443
SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS=$OWNER_UUID
SELF_HOSTED_BROWSER_ALLOWED_HOSTS=$ALLOWED_HOSTS
BROWSER_RELAY_BIND_ADDRESS=0.0.0.0
SELF_HOSTED_BROWSER_RELAY_SECRET_FILE=$SECRET_DIR/relay-secret
CLOUD_BROWSER_SESSION_KEY_FILE=$SECRET_DIR/session-key-v1
SELF_HOSTED_BROWSER_TLS_CERT_FILE=$SECRET_DIR/tls-cert.pem
SELF_HOSTED_BROWSER_TLS_KEY_FILE=$SECRET_DIR/tls-key.pem
SELF_HOSTED_BROWSER_SESSION_TTL_MS=2592000000
EOF
sudo chmod 0640 "$ENV_FILE"
sudo chown root:10001 "$ENV_FILE"

HOOK="/etc/letsencrypt/renewal-hooks/deploy/ai-creative-browser-reload"
sudo install -d -m 0755 "$(dirname "$HOOK")"
sudo tee "$HOOK" >/dev/null <<EOF
#!/usr/bin/env bash
set -euo pipefail
install -m 0444 "/etc/letsencrypt/live/$PUBLIC_IP/fullchain.pem" "$SECRET_DIR/tls-cert.pem"
install -o root -g 10001 -m 0440 "/etc/letsencrypt/live/$PUBLIC_IP/privkey.pem" "$SECRET_DIR/tls-key.pem"
cd "$REPO_DIR"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --force-recreate browser-relay
EOF
sudo chmod 0755 "$HOOK"

sudo docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet
sudo docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build
sudo bash "$DEPLOY_DIR/host-preflight.sh" --env-file "$ENV_FILE" --live
sudo systemctl enable --now snap.certbot.renew.timer 2>/dev/null || true
sudo "$CERTBOT_BIN" renew --dry-run

cat <<EOF
HOST READY (local relay only)
Public URL: https://$PUBLIC_IP:8443
Owner allowlist and target-host allowlist are configured.
TLS renewal timer is enabled and the deploy hook recreates the relay container.
The relay HMAC secret and session encryption key remain on this host.
NEXT: worker production secrets/configuration are NOT changed by this script.
Do not connect the Worker until the owner separately approves that production change.
EOF
