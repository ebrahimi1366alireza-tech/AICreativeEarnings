#!/usr/bin/env bash
# Process identity helpers. A PID alone is never sufficient authority to signal.
# /proc/<pid>/stat field 22 is the process start time; strip the parenthesized
# comm field first because it may contain spaces and closing parentheses.

cloud_browser_process_identity() {
  local pid="${1:-}" stat_line remainder
  local -a fields=()
  [[ "$pid" =~ ^[1-9][0-9]*$ && -r "/proc/$pid/stat" ]] || return 1
  IFS= read -r stat_line < "/proc/$pid/stat" || return 1
  remainder="${stat_line##*) }"
  [[ "$remainder" != "$stat_line" ]] || return 1
  read -r -a fields <<< "$remainder"
  (( ${#fields[@]} >= 20 )) || return 1
  [[ "${fields[19]}" =~ ^[0-9]+$ && "${fields[0]:-}" =~ ^[A-Za-z]$ ]] || return 1
  printf '%s %s %s %s' "${fields[19]}" "${fields[0]}" "${fields[2]}" "${fields[3]}"
}

cloud_browser_process_starttime() {
  local identity starttime state
  identity="$(cloud_browser_process_identity "${1:-}")" || return 1
  read -r starttime state <<< "$identity"
  printf '%s' "$starttime"
}

# Record the spawned PID before inspecting /proc. "pending" is deliberately
# invalid as a verified start time, so cleanup must fail closed if retries fail.
cloud_browser_record_process_identity() {
  local pid="\${1:-}" record_file="\${2:-}" attempts="\${3:-5}" delay="\${4:-0.2}"
  local starttime tmp attempt
  [[ "$pid" =~ ^[1-9][0-9]*$ && -n "$record_file" ]] || return 1
  [[ "$attempts" =~ ^[1-9][0-9]*$ && ! -L "$record_file" ]] || return 1
  tmp="\${record_file}.tmp.$$"
  ( umask 077; printf '%s pending\n' "$pid" > "$tmp" ) || return 1
  mv -f "$tmp" "$record_file" || { rm -f "$tmp"; return 1; }
  for (( attempt=1; attempt<=attempts; attempt++ )); do
    if starttime="$(cloud_browser_process_starttime "$pid")" && [[ "$starttime" =~ ^[0-9]+$ ]]; then
      ( umask 077; printf '%s %s\n' "$pid" "$starttime" > "$tmp" ) || return 1
      mv -f "$tmp" "$record_file" || { rm -f "$tmp"; return 1; }
      chmod 600 "$record_file"
      return 0
    fi
    sleep "$delay"
  done
  echo "Process identity capture failed for PID $pid; provisional record retained." >&2
  return 1
}

cloud_browser_process_state() {
  local identity starttime state
  identity="$(cloud_browser_process_identity "${1:-}")" || return 1
  read -r starttime state <<< "$identity"
  printf '%s' "$state"
}

cloud_browser_process_matches() {
  local pid="${1:-}" expected="${2:-}" identity actual state
  [[ "$expected" =~ ^[0-9]+$ ]] || return 1
  identity="$(cloud_browser_process_identity "$pid")" || return 1
  read -r actual state <<< "$identity"
  [[ "$actual" == "$expected" ]] || return 1
  # Zombies have exited and must be reaped, not signaled or treated as live.
  [[ "$state" != "Z" && "$state" != "X" && "$state" != "x" ]]
}

cloud_browser_read_process_record() {
  local record_file="${1:-}" pid="" starttime="" extra=""
  [[ -f "$record_file" && ! -L "$record_file" ]] || return 1
  IFS=' ' read -r pid starttime extra < "$record_file" || return 1
  [[ -z "$extra" && "$pid" =~ ^[1-9][0-9]*$ && "$starttime" =~ ^[0-9]+$ ]] || return 1
  printf '%s %s' "$pid" "$starttime"
}


# Validate the session leader before signaling its process group.
cloud_browser_process_group_matches() {
  local pid="${1:-}" expected="${2:-}" expected_pgid="${3:-}" identity actual state pgid sid
  [[ "$pid" =~ ^[1-9][0-9]*$ && "$expected_pgid" == "$pid" && "$expected" =~ ^[0-9]+$ ]] || return 1
  identity="$(cloud_browser_process_identity "$pid")" || return 1
  read -r actual state pgid sid <<< "$identity"
  [[ "$actual" == "$expected" && "$pgid" == "$expected_pgid" && "$sid" == "$expected_pgid" ]] || return 1
  [[ "$state" != "Z" && "$state" != "X" && "$state" != "x" ]]
}
