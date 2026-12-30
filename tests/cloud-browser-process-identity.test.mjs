import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const helper = new URL("../scripts/cloud-browser-process-identity.sh", import.meta.url).pathname;

test("process identity matches only the recorded PID start time", () => {
  const result = spawnSync("bash", ["-c", String.raw`
    set -euo pipefail
    source "$1"
    identity="$(cloud_browser_process_starttime "$$")"
    [[ "$identity" =~ ^[0-9]+$ ]]
    cloud_browser_process_matches "$$" "$identity"
    ! cloud_browser_process_matches "$$" "0"
    ! cloud_browser_process_matches "0" "$identity"
  `, "process-identity-test", helper], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "PID start-time identity check failed");
});

test("process record reader rejects legacy PID-only and malformed records", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-process-record-"));
  try {
    const record = path.join(root, "pid");
    await writeFile(record, "1234\n");
    const legacy = spawnSync("bash", ["-c", 'source "$1"; cloud_browser_read_process_record "$2"', "record-test", helper, record], { encoding: "utf8" });
    assert.notEqual(legacy.status, 0);
    await writeFile(record, "1234 5678\n");
    const valid = spawnSync("bash", ["-c", 'source "$1"; cloud_browser_read_process_record "$2"', "record-test", helper, record], { encoding: "utf8" });
    assert.equal(valid.status, 0, valid.stderr);
    assert.equal(valid.stdout, "1234 5678");
    await writeFile(record, "1234 5678 unexpected\n");
    const malformed = spawnSync("bash", ["-c", 'source "$1"; cloud_browser_read_process_record "$2"', "record-test", helper, record], { encoding: "utf8" });
    assert.notEqual(malformed.status, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("identity helper parses Linux proc stat with parenthesized process names", async () => {
  const result = spawnSync("bash", ["-c", String.raw`
    set -euo pipefail
    source "$1"
    identity="$(cloud_browser_process_starttime "$$")"
    [[ -n "$identity" ]]
    cloud_browser_process_matches "$$" "$identity"
  `, "proc-stat-parser-test", helper], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("zombie child processes are treated as exited so the parent can reap them", () => {
  const result = spawnSync("bash", ["-c", String.raw`
    set -euo pipefail
    source "$1"
    sleep 30 &
    child=$!
    identity="$(cloud_browser_process_starttime "$child")"
    kill -TERM "$child"
    state=""
    for attempt in {1..20}; do
      state="$(cloud_browser_process_state "$child" 2>/dev/null || true)"
      [[ "$state" == "Z" || -z "$state" ]] && break
      sleep 0.05
    done
    [[ "$state" == "Z" || -z "$state" ]]
    ! cloud_browser_process_matches "$child" "$identity"
    wait "$child" 2>/dev/null || true
  `, "zombie-process-test", helper], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "zombie child was not treated as exited");
});

test("process-group identity requires the expected session leader, PGID, and SID", () => {
  const script = 'source "$1"; identity="$(cloud_browser_process_identity "$$")"; read -r starttime state pgid sid <<< "$identity"; [[ "$pgid" == "$$" && "$sid" == "$$" ]]; cloud_browser_process_group_matches "$$" "$starttime" "$$"; ! cloud_browser_process_group_matches "$$" "$starttime" "$(( $$ + 1 ))"; ! cloud_browser_process_group_matches "$$" "0" "$$"';
  const result = spawnSync("setsid", ["bash", "-c", script, "group-test", helper], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "process-group identity check failed");
});


test("identity capture retries after a transient /proc failure", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-identity-retry-"));
  try {
    const record = path.join(root, "chrome.pid");
    const counter = path.join(root, "attempts");
    const script = [
      "source \"$1\"",
      "counter=$3",
      "cloud_browser_process_starttime() { n=$(cat \\"$counter\\" 2>/dev/null || echo 0); n=$((n + 1)); echo -n \\"$n\\" > \\"$counter\\"; if (( n < 3 )); then return 1; fi; echo -n 123456; }",
      "cloud_browser_record_process_identity \"$$\" \"$2\" 4 0",
      "grep -Eq \"^[0-9]+ 123456$\" \"$2\""
    ].join("\n");
    const result = spawnSync("bash", ["-c", script, "identity-retry-test", helper, record, counter], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || "identity retry did not finalize record");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("failed identity capture retains a provisional record", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-identity-pending-"));
  try {
    const record = path.join(root, "chrome.pid");
    const script = [
      "source \"$1\"",
      "cloud_browser_process_starttime() { return 1; }",
      "if cloud_browser_record_process_identity \"$$\" \"$2\" 2 0; then exit 9; fi",
      "grep -Eq \"^[0-9]+ pending$\" \"$2\""
    ].join("\n");
    const result = spawnSync("bash", ["-c", script, "identity-pending-test", helper, record], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || "provisional record was not retained");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
