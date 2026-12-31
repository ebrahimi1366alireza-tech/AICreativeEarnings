import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const setupPath = new URL("../deploy/cloud-browser/oracle-free/setup.sh", import.meta.url);
const setup = await readFile(setupPath, "utf8");

test("Oracle Always Free host setup script has valid Bash syntax", () => {
  const result = spawnSync("bash", ["-n", setupPath.pathname], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("host setup refuses root execution and validates required local tools", () => {
  assert.match(setup, /\[\[ \$EUID -ne 0 \]\]/);
  for (const command of ["sudo", "docker", "git", "curl", "openssl"]) {
    assert.match(setup, new RegExp(`need "\\${command}"`));
  }
});

test("host setup creates independent high-entropy relay and session secrets with restrictive permissions", () => {
  assert.match(setup, /openssl rand -hex 32/);
  assert.match(setup, /openssl rand -base64 32/);
  assert.match(setup, /chmod 0440/);
  assert.match(setup, /SELF_HOSTED_BROWSER_RELAY_SECRET_FILE=/);
  assert.match(setup, /CLOUD_BROWSER_SESSION_KEY_FILE=/);
});

test("host setup scopes relay access to explicit owner and target-host allowlists", () => {
  assert.match(setup, /OWNER_UUID/);
  assert.match(setup, /SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS=\$OWNER_UUID/);
  assert.match(setup, /SELF_HOSTED_BROWSER_ALLOWED_HOSTS=\$ALLOWED_HOSTS/);
});

test("host setup keeps Worker production configuration untouched and contains no paid browser service activation", () => {
  assert.match(setup, /worker production secrets\/configuration are NOT changed/i);
  assert.doesNotMatch(setup, /TINYFISH_BROWSER|TINYFISH_AGENT|CODESPACES|VERCEL_SANDBOX/i);
  assert.doesNotMatch(setup, /stripe|billing|purchase|subscription/i);
});
