import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import pathModule from "node:path";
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
  const root = fs.mkdtempSync(pathModule.join(os.tmpdir(), "motor-preflight-empty-"));
  try {
    const envFile = pathModule.join(root, "empty.env");
    fs.writeFileSync(envFile, "", { mode: 0o600 });
    const result = spawnSync("bash", [script, "--env-file", envFile], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /owner UUID allowlist is invalid/);
    assert.doesNotMatch(result.stdout + result.stderr, /BEGIN PRIVATE KEY|relay secret contents/i);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("persistent browser host preflight rejects symlinked ancestors of secret files", () => {
  const root = fs.mkdtempSync(pathModule.join(os.tmpdir(), "motor-preflight-"));
  try {
    const real = pathModule.join(root, "real");
    const nested = pathModule.join(real, "nested");
    fs.mkdirSync(nested, { recursive: true, mode: 0o700 });
    fs.chmodSync(real, 0o700);
    fs.chmodSync(nested, 0o700);
    const secret = pathModule.join(nested, "relay.secret");
    fs.writeFileSync(secret, "x".repeat(32), { mode: 0o400 });
    const alias = pathModule.join(root, "alias");
    fs.symlinkSync(real, alias, "dir");
    const envFile = pathModule.join(root, "relay.env");
    fs.writeFileSync(envFile, [
      "SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS=123e4567-e89b-12d3-a456-426614174000",
      "SELF_HOSTED_BROWSER_ALLOWED_HOSTS=www.instagram.com",
      "BROWSER_RELAY_PUBLIC_URL=https://relay.example.com:8443",
      `SELF_HOSTED_BROWSER_RELAY_SECRET_FILE=${pathModule.join(alias, "nested", "relay.secret")}`,
      "CLOUD_BROWSER_SESSION_KEY_FILE=/missing/session.key",
      "SELF_HOSTED_BROWSER_TLS_CERT_FILE=/missing/cert.pem",
      "SELF_HOSTED_BROWSER_TLS_KEY_FILE=/missing/key.pem",
    ].join("\n"), { mode: 0o600 });
    const result = spawnSync("bash", [script, "--env-file", envFile], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /relay secret path contains a symlink component/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
