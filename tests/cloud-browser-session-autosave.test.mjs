import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const start = readFileSync(new URL("../scripts/start-cloud-desktop.sh", import.meta.url), "utf8");
const autosave = readFileSync(new URL("../scripts/cloud-browser-session-autosave.sh", import.meta.url), "utf8");
const stop = readFileSync(new URL("../scripts/stop-cloud-desktop.sh", import.meta.url), "utf8");
const cli = readFileSync(new URL("../scripts/cloud-browser-session.mjs", import.meta.url), "utf8");
const vault = readFileSync(new URL("../lib/cloud-browser-session-vault.mjs", import.meta.url), "utf8");

test("Chrome runs in a dedicated process group for safe freeze-and-snapshot checkpoints", () => {
  assert.ok(start.includes("setsid google-chrome"));
  assert.ok(start.includes("chrome.pid"));
  assert.ok(autosave.includes("ps -o pgid="));
  assert.ok(autosave.includes('kill -STOP -- "-$pgid"'));
  assert.ok(autosave.includes('kill -CONT -- "-$CHROME_PID"'));
});

test("encrypted profile checkpointing requires a Codespaces secret and uses a stable default scope", () => {
  assert.ok(start.includes("CLOUD_BROWSER_SESSION_KEY:-"));
  assert.ok(start.includes("CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}"));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_PROVIDER || "chrome"'));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_ACCOUNT_ID || "primary"'));
  assert.ok(start.includes("cloud-browser-session-autosave.sh"));
  assert.ok(autosave.includes("cloud-browser-session.mjs checkpoint"));
  assert.ok(cli.includes('["restore", "checkpoint", "save"]'));
  assert.ok(cli.includes("Encrypted browser checkpoint saved; runtime profile retained."));
  assert.ok(cli.includes('if (mode === "save")'));
});

test("checkpoint interval is bounded and autosave always resumes Chrome on exit", () => {
  assert.ok(autosave.includes("INTERVAL < 15 || INTERVAL > 900"));
  assert.ok(autosave.includes("trap cleanup EXIT"));
  assert.ok(autosave.includes("trap 'exit 0' TERM INT"));
  assert.ok(autosave.includes("resume_chrome"));
});

test("normal shutdown stops autosave before Chrome and writes a final encrypted snapshot", () => {
  assert.ok(stop.indexOf("autosave.pid") < stop.indexOf('kill -TERM -- "-$chrome_pid"'));
  assert.ok(stop.includes("cloud-browser-session.mjs save"));
  assert.ok(stop.includes("plaintext runtime profile was removed"));
});

test("private encrypted vault data is excluded from Git tracking", () => {
  const ignore = readFileSync(new URL("../.gitignore", import.meta.url), "utf8");
  assert.ok(ignore.includes(".cloud-browser-sessions/"));
});

test("browser runtime does not expose CDP and keeps noVNC behind private Codespaces forwarding", () => {
  assert.ok(start.includes("--remote-debugging-address=127.0.0.1"));
  assert.ok(start.includes('WEB_PORT="6080"'));
  assert.ok(start.includes('CODESPACES:-'));
});

test("checkpoint helper passes Bash syntax validation", () => {
  const result = spawnSync("bash", ["-n", new URL("../scripts/cloud-browser-session-autosave.sh", import.meta.url).pathname], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "bash -n failed for autosave helper");
});


test("session encryption key is not inherited by Chrome, desktop services, or tar subprocesses", () => {
  assert.ok(start.indexOf("export -n CLOUD_BROWSER_SESSION_KEY") < start.indexOf("setsid google-chrome"));
  assert.ok(start.includes('CLOUD_BROWSER_SESSION_KEY="$SESSION_KEY" CLOUD_BROWSER_OWNER_ID='));
  assert.ok(autosave.indexOf("export -n CLOUD_BROWSER_SESSION_KEY") < autosave.indexOf("timeout 45s"));
  assert.ok(autosave.includes('env CLOUD_BROWSER_SESSION_KEY="$SESSION_KEY"'));
  assert.ok(stop.indexOf("export -n CLOUD_BROWSER_SESSION_KEY") < stop.indexOf("kill -TERM"));
  assert.ok(stop.includes('CLOUD_BROWSER_SESSION_KEY="$SESSION_KEY" CLOUD_BROWSER_OWNER_ID='));
  assert.equal((vault.match(/env: \{ PATH: process\.env\.PATH \|\| "\/usr\/bin:\/bin" \}/g) || []).length, 2);
});
