#!/usr/bin/env bash
# Process identity helpers. A PID alone is never sufficient authority to signal.
# /proc/<pid>/stat field 22 is the process start time; strip the parenthesized
# comm field first because it may contain spaces and closing parentheses.

cloud_browser_process_starttime() {
  local pid="${1:-}" stat_line remainder
  local -a fields=()
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  [[ -r "/proc/$pid/stat" ]] || return 1
  IFS= read -r stat_line < "/proc/$pid/stat" || return 1
  remainder="${stat_line##*) }"
  [[ "$remainder" != "$stat_line" ]] || return 1
  read -r -a fields <<< "$remainder"
  (( ${#fields[@]} >= 20 )) || return 1
  [[ "${fields[19]}" =~ ^[0-9]+$ ]] || return 1
  printf '%s' "${fields[19]}"
}

cloud_browser_process_state() {
  local pid="${1:-}" stat_line remainder
  local -a fields=()
  [[ "$pid" =~ ^[1-9][0-9]*$ && -r "/proc/$pid/stat" ]] || return 1
  IFS= read -r stat_line < "/proc/$pid/stat" || return 1
  remainder="${stat_line##*) }"
  [[ "$remainder" != "$stat_line" ]] || return 1
  read -r -a fields <<< "$remainder"
  [[ "${fields[0]:-}" =~ ^[A-Z]$ ]] || return 1
  printf '%s' "${fields[0]}"
}

cloud_browser_process_matches() {
  local pid="${1:-}" expected="${2:-}" actual state
  [[ "$expected" =~ ^[0-9]+$ ]] || return 1
  actual="$(cloud_browser_process_starttime "$pid")" || return 1
  [[ "$actual" == "$expected" ]] || return 1
  state="$(cloud_browser_process_state "$pid")" || return 1
  # Zombies have exited and must be reaped, not signaled or treated as live.
  [[ "$state" != "Z" && "$state" != "X" ]]
}

cloud_browser_read_process_record() {
  local record_file="${1:-}" pid="" starttime="" extra=""
  [[ -f "$record_file" && ! -L "$record_file" ]] || return 1
  IFS=' ' read -r pid starttime extra < "$record_file" || return 1
  [[ -z "$extra" && "$pid" =~ ^[1-9][0-9]*$ && "$starttime" =~ ^[0-9]+$ ]] || return 1
  printf '%s %s' "$pid" "$starttime"
}
