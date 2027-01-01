import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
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


test("persistent browser host preflight rejects a public URL port that Compose does not publish", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "browser-host-preflight-"));
  const envFile = path.join(directory, ".env");
  try {
    await writeFile(envFile, [
      "SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS=39ff2a4a-5852-4a95-8313-984014098dd6",
      "SELF_HOSTED_BROWSER_ALLOWED_HOSTS=www.instagram.com,instagram.com",
      "BROWSER_RELAY_PUBLIC_URL=https://relay.example.net:9443"
    ].join("\\n"));
    const result = spawnSync("bash", [script, "--env-file", envFile], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /published relay port 8443/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
