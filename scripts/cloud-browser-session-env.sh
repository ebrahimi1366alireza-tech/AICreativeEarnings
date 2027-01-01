#!/usr/bin/env bash
# Keep session-encryption keys out of long-lived desktop/browser process environments.
# Call cloud_browser_capture_session_env once near script startup. The captured
# values remain shell-local and are exported only in short-lived vault subprocesses.

cloud_browser_capture_session_env() {
  local version="${CLOUD_BROWSER_SESSION_KEY_VERSION:-1}"
  local key_name=""
  local active_value=""
  local name
  local key_version

  CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED=false
  if [[ "$version" == "1" ]]; then
    if [[ -n "${CLOUD_BROWSER_SESSION_KEY_V1+x}" ]]; then
      key_name="CLOUD_BROWSER_SESSION_KEY_V1"
    else
      key_name="CLOUD_BROWSER_SESSION_KEY"
    fi
  elif [[ "$version" =~ ^[1-9][0-9]{0,2}$ ]]; then
    key_name="CLOUD_BROWSER_SESSION_KEY_V$version"
  fi

  if [[ -n "$key_name" ]]; then
    active_value="${!key_name-}"
    if [[ -n "$active_value" ]]; then CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED=true; fi
    unset active_value
  fi

  CLOUD_BROWSER_SESSION_ENV=()
  for name in CLOUD_BROWSER_SESSION_KEY CLOUD_BROWSER_SESSION_KEY_VERSION CLOUD_BROWSER_SESSION_KEY_V1; do
    if [[ -n "${!name+x}" ]]; then
      CLOUD_BROWSER_SESSION_ENV+=("$name=${!name}")
      unset "$name"
    fi
  done
  for name in ${!CLOUD_BROWSER_SESSION_KEY_V*}; do
    if [[ "$name" =~ ^CLOUD_BROWSER_SESSION_KEY_V[0-9]+$ && -n "${!name+x}" ]]; then
      CLOUD_BROWSER_SESSION_ENV+=("$name=${!name}")
      unset "$name"
    fi
  done
}

cloud_browser_export_session_env() {
  if (("${#CLOUD_BROWSER_SESSION_ENV[@]}")); then
    export "${CLOUD_BROWSER_SESSION_ENV[@]}"
  fi
}
