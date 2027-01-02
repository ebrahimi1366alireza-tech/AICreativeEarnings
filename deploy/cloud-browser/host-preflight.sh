#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="$ROOT/deploy/cloud-browser/relay.compose.yml"
ENV_FILE="$ROOT/deploy/cloud-browser/.env"
LIVE_CHECK=0

while (($#)); do
  case "$1" in
    --env-file) ENV_FILE="${2:?missing path after --env-file}"; shift 2 ;;
    --live) LIVE_CHECK=1; shift ;;
    -h|--help)
      echo "Usage: $0 [--env-file PATH] [--live]"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

fail() { echo "BLOCKED: $*" >&2; exit 1; }

assert_no_symlink_path() {
  local label="$1" path="$2" current="/" part
  [[ -n "$path" ]] || fail "$label path is empty"
  [[ "/$path/" != *"/../"* ]] || fail "$label path must not contain parent-directory traversal"
  [[ "$path" == /* ]] || path="$PWD/$path"
  local -a components=()
  IFS='/' read -r -a components <<< "${path#/}"
  for part in "${components[@]}"; do
    [[ -n "$part" && "$part" != "." ]] || continue
    current="${current%/}/$part"
    [[ ! -L "$current" ]] || fail "$label path contains a symlink component"
  done
}
value() {
  local key="$1" result
  result="$(sed -n "s/^${key}=//p" "$ENV_FILE" | tail -n 1)"
  result="${result%$'\r'}"
  result="${result#\"}"; result="${result%\"}"
  printf '%s' "$result"
}
require_file() {
  local label="$1" path="$2" mode owner group
  assert_no_symlink_path "$label" "$path"
  [[ -f "$path" ]] || fail "$label file is missing or is not a regular file"
  local parent parent_mode parent_owner parent_group
  parent="$(dirname "$path")"
  [[ -d "$parent" && ! -L "$parent" ]] || fail "$label parent directory is missing or is a symlink"
  read -r parent_mode parent_owner parent_group < <(stat -c '%a %u %g' "$parent")
  (( (8#$parent_mode & 077) == 0 )) || fail "$label parent directory must not be accessible by group or other users (use mode 0700)"
  read -r mode owner group < <(stat -c '%a %u %g' "$path")
  if [[ "$owner" == "10001" ]] && (( (8#$mode & 077) == 0 )); then
    return 0
  fi
  if [[ "$group" == "10001" ]] && (( (8#$mode & 027) == 0 )) && (( (8#$mode & 040) != 0 )); then
    return 0
  fi
  fail "$label must be readable by container GID 10001 without access for other users (use root:10001 0440 or 10001:10001 0400)"
}

assert_no_symlink_path "environment" "$ENV_FILE"
[[ -r "$ENV_FILE" && -f "$ENV_FILE" ]] || fail "environment file is not readable or is not a regular file"
[[ -f "$COMPOSE_FILE" ]] || fail "compose.yml is missing"

OWNER_IDS="$(value SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS)"
ALLOWED_HOSTS="$(value SELF_HOSTED_BROWSER_ALLOWED_HOSTS)"
RELAY_SECRET_FILE="$(value SELF_HOSTED_BROWSER_RELAY_SECRET_FILE)"
SESSION_KEY_FILE="$(value CLOUD_BROWSER_SESSION_KEY_FILE)"
TLS_CERT_FILE="$(value SELF_HOSTED_BROWSER_TLS_CERT_FILE)"
TLS_KEY_FILE="$(value SELF_HOSTED_BROWSER_TLS_KEY_FILE)"
PUBLIC_URL="$(value BROWSER_RELAY_PUBLIC_URL)"

UUID_PATTERN='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}'
[[ "$OWNER_IDS" =~ ^${UUID_PATTERN}(,${UUID_PATTERN})*$ ]] || fail "owner UUID allowlist is invalid"
[[ "$ALLOWED_HOSTS" =~ ^[A-Za-z0-9.-]+(,[A-Za-z0-9.-]+)*$ ]] || fail "allowed-host list is invalid"
[[ "$PUBLIC_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || fail "BROWSER_RELAY_PUBLIC_URL must be an HTTPS origin with an optional port"
HOSTPORT="${PUBLIC_URL#https://}"
HOSTNAME="${HOSTPORT%%:*}"
IS_IPV4=0
if [[ "$HOSTNAME" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
  IFS=. read -r o1 o2 o3 o4 <<< "$HOSTNAME"
  for octet in "$o1" "$o2" "$o3" "$o4"; do
    (( 10#$octet <= 255 )) || fail "relay IPv4 address is invalid"
  done
  IS_IPV4=1
else
  [[ "$HOSTNAME" == *.* ]] || fail "relay hostname must be a fully-qualified DNS name"
fi

require_file "relay secret" "$RELAY_SECRET_FILE"
require_file "session encryption key" "$SESSION_KEY_FILE"
assert_no_symlink_path "TLS certificate" "$TLS_CERT_FILE"
[[ -f "$TLS_CERT_FILE" ]] || fail "TLS certificate file is missing or is not a regular file"
require_file "TLS private key" "$TLS_KEY_FILE"

(( $(wc -c < "$RELAY_SECRET_FILE") >= 32 )) || fail "relay secret must contain at least 32 bytes"
SESSION_KEY_BYTES="$(base64 -d < "$SESSION_KEY_FILE" 2>/dev/null | wc -c | tr -d ' ')"
[[ "$SESSION_KEY_BYTES" == "32" ]] || fail "session key must be base64-encoded 32-byte material"

if (( IS_IPV4 )); then
  openssl x509 -in "$TLS_CERT_FILE" -noout -checkip "$HOSTNAME" >/dev/null 2>&1 || fail "TLS certificate does not cover relay IPv4 address"
  openssl x509 -in "$TLS_CERT_FILE" -noout -checkend 86400 >/dev/null 2>&1 || fail "TLS IP certificate expires within 24 hours"
else
  openssl x509 -in "$TLS_CERT_FILE" -noout -checkhost "$HOSTNAME" >/dev/null 2>&1 || fail "TLS certificate does not cover relay hostname"
  openssl x509 -in "$TLS_CERT_FILE" -noout -checkend 604800 >/dev/null 2>&1 || fail "TLS certificate expires within seven days"
fi
CERT_PUB="$(openssl x509 -in "$TLS_CERT_FILE" -pubkey -noout | openssl pkey -pubin -outform DER 2>/dev/null | sha256sum | cut -d' ' -f1)"
KEY_PUB="$(openssl pkey -in "$TLS_KEY_FILE" -pubout -outform DER 2>/dev/null | sha256sum | cut -d' ' -f1)"
[[ -n "$CERT_PUB" && "$CERT_PUB" == "$KEY_PUB" ]] || fail "TLS certificate and private key do not match"

if (( IS_IPV4 )); then
  : # IP-address certificates are validated directly against the public IPv4 SAN.
else
  getent ahosts "$HOSTNAME" >/dev/null || fail "relay hostname does not resolve in public DNS"
fi
command -v docker >/dev/null 2>&1 || fail "Docker Engine is not installed"
docker info >/dev/null 2>&1 || fail "Docker daemon is not running or current user lacks permission"
docker compose version >/dev/null 2>&1 || fail "Docker Compose plugin is not installed"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet || fail "Docker Compose configuration is invalid"

MEM_KB="$(awk '/MemTotal:/ {print $2}' /proc/meminfo)"
CPU_COUNT="$(getconf _NPROCESSORS_ONLN)"
FREE_KB="$(df -Pk "$ROOT" | awk 'NR==2 {print $4}')"
(( MEM_KB >= 8388608 )) || fail "host needs at least 8 GiB RAM for reliable Chromium operation"
(( CPU_COUNT >= 2 )) || fail "host needs at least 2 logical CPUs"
(( FREE_KB >= 15728640 )) || fail "host needs at least 15 GiB free disk space"

echo "PASS: host resources, Docker Compose, DNS, TLS, and secret-file checks"
echo "Relay URL: $PUBLIC_URL"
echo "Worker configuration still requires owner-approved secret setup and a live signed health check."

if (( LIVE_CHECK )); then
  STATUS="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --max-time 10 "$PUBLIC_URL/v1/execute")" || fail "relay HTTPS endpoint is unreachable"
  [[ "$STATUS" == "405" ]] || fail "relay endpoint returned HTTP $STATUS; expected 405 for unsigned health probe"
  echo "PASS: public HTTPS relay endpoint is reachable"
fi
