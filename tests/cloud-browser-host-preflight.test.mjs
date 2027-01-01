import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const script = "deploy/cloud-browser/host-preflight.sh";

test("persistent browser host preflight exposes safe usage help", () => {
  const result = spawnSync("bash", [script, "--help"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--env-file PATH/);
  assert.match(result.stdout, /--live/);
});

test("persistent browser host preflight rejects an incomplete environment before touching Docker", () => {
  const result = spawnSync("bash", [script, "--env-file", "/dev/null"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /owner UUID allowlist is invalid/);
  assert.doesNotMatch(result.stdout + result.stderr, /BEGIN PRIVATE KEY|relay secret contents/i);
});
