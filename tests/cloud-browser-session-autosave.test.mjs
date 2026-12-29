import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const start = readFileSync(new URL("../scripts/start-cloud-desktop.sh", import.meta.url), "utf8");
const autosave = readFileSync(new URL("../scripts/cloud-browser-session-autosave.sh", import.meta.url), "utf8");
const stop = readFileSync(new URL("../scripts/stop-cloud-desktop.sh", import.meta.url), "utf8");
const cli = readFileSync(new URL("../scripts/cloud-browser-session.mjs", import.meta.url), "utf8");

test("Chrome runs in a dedicated process group for safe freeze-and-snapshot checkpoints", () => {
  assert.match(start, /setsid google-chrome/);
  assert.match(start, /chrome\\.pid/);
  assert.match(autosave, /ps -o pgid=/);
  assert.match(autosave, /kill -STOP -- "-\\$pgid"/);
  assert.match(autosave, /kill -CONT -- "-\\$CHROME_PID"/);
});

test("encrypted profile checkpointing requires a Codespaces secret and uses a stable default scope", () => {
  assert.match(start, /CLOUD_BROWSER_SESSION_KEY:-/);
  assert.match(start, /CLOUD_BROWSER_OWNER_ID:-\\$\\{CODESPACE_NAME:-\\}/);
  assert.match(cli, /process\\.env\\.CLOUD_BROWSER_PROVIDER \\|\\| "chrome"/);
  assert.match(cli, /process\\.env\\.CLOUD_BROWSER_ACCOUNT_ID \\|\\| "primary"/);
  assert.match(start, /cloud-browser-session-autosave\\.sh/);
  assert.match(autosave, /cloud-browser-session\\.mjs save/);
});

test("checkpoint interval is bounded and autosave always resumes Chrome on exit", () => {
  assert.match(autosave, /INTERVAL < 15 \\|\\| INTERVAL > 900/);
  assert.match(autosave, /trap resume_chrome EXIT/);
  assert.match(autosave, /trap 'exit 0' TERM INT/);
  assert.match(autosave, /resume_chrome/);
});

test("normal shutdown stops autosave before Chrome and writes a final encrypted snapshot", () => {
  assert.ok(stop.indexOf("autosave.pid") < stop.indexOf('kill -TERM -- "-$chrome_pid"'));
  assert.match(stop, /cloud-browser-session\\.mjs save/);
  assert.match(stop, /plaintext runtime profile was removed/);
});

test("private encrypted vault data is excluded from Git tracking", () => {
  const ignore = readFileSync(new URL("../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^\\.cloud-browser-sessions\\/$/m);
});

test("browser runtime does not expose CDP and keeps noVNC behind private Codespaces forwarding", () => {
  assert.match(start, /--remote-debugging-address=127\\.0\\.0\\.1/);
  assert.match(start, /WEB_PORT="6080"/);
  assert.match(start, /CODESPACES:-/);
});

test("checkpoint helper passes Bash syntax validation", () => {
  const result = spawnSync("bash", ["-n", new URL("../scripts/cloud-browser-session-autosave.sh", import.meta.url).pathname], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "bash -n failed for autosave helper");
});
